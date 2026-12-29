/**
 * combatLoopService — the engine-driven combat turn loop (combat-loop fix,
 * 2026-11-23; brief docs/pm/combat-loop-fix/BRIEF.md; diagnosis
 * docs/pm/reports/combat-loop-diagnosis-REPORT.md).
 *
 * Before this, nothing advanced a turn in play: the DM model never wrote
 * [TURN_ADVANCE], the order stuck on its first combatant, and the engine
 * refused the player's attacks as "out of turn". The ENGINE now owns the
 * turn order and drives it; the DM still chooses every NPC's action
 * (Zach 2026-11-23: "The DM should control each and every NPC").
 *
 *   - The player's turn ends when nothing is waiting on the player's
 *     dice (no pending attack, damage, check, initiative or death save).
 *   - Then the route advances the turn and, while the current combatant
 *     is an NPC (enemy or companion), makes ONE DM call for that
 *     combatant (it picks the action and writes its marker), dispatches
 *     the marker through the normal pipeline, states the engine's result
 *     in plain words, and advances — until it is the player's turn again.
 *   - The engine never rolls for the player (Zach 2026-11-23): the
 *     player's initiative and death saves are the player's reported d20s.
 *
 * This module owns the policy and the text; dmSession.js owns the calls.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getTurnState, advanceTurn, initializeTurnOrder } from './combatTurnService.js';
import { formatTurnStateBlock } from './turnLedgerService.js';
import { fightFactsBlock, markedTurnState, readFacts } from './combatFactsService.js';
import { isAfter } from './allyCombatService.js';
import { turnNote } from './summonService.js';
import { enemyAttackSaid, refusalSaid } from './tableVoice.js';

// ---------------------------------------------------------------------------
// session_config helpers
// ---------------------------------------------------------------------------
async function readCfg(sessionId) {
  const s = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(s?.session_config, {}) || {};
}
async function writeCfg(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

/** Every pending roll that waits on the PLAYER's dice. */
export const PLAYER_ROLL_KEYS = Object.freeze([
  'pendingAttack', 'pendingDamage', 'pendingRoll', 'pendingSpellEffect',
  'pendingBacklashReduction', 'pendingWildMagicOffer', 'pendingInitiative', 'pendingDeathSave',
  'pendingConcentration', 'pendingHeal', 'pendingRecharge', 'pendingReactionDice',
]);

export async function pendingPlayerRolls(sessionId) {
  const cfg = await readCfg(sessionId);
  return PLAYER_ROLL_KEYS.filter((k) => cfg[k]);
}

// ---------------------------------------------------------------------------
// Initiative: the player's own d20 (P4)
// ---------------------------------------------------------------------------
export async function setPendingInitiative(sessionId, entry) {
  const cfg = await readCfg(sessionId);
  cfg.pendingInitiative = { ...entry, postedAt: Date.now() };
  await writeCfg(sessionId, cfg);
}

export async function getPendingInitiative(sessionId) {
  return (await readCfg(sessionId)).pendingInitiative || null;
}

/** Highest initiative first. Ties go to the higher Dexterity (Q48), then the
 *  player, then the order already held (stable: nobody is reshuffled). */
export function sortOrder(all) {
  const dexOf = (c) => c.dex ?? c.modifier ?? 0;
  const order = all.filter((c) => !c.after);
  const sorted = order
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (b.c.initiative - a.c.initiative)
      || (dexOf(b.c) - dexOf(a.c))
      || ((b.c.type === 'player') - (a.c.type === 'player'))
      || (a.i - b.i))
    .map(({ c }) => c);
  // A 2024 summon shares its summoner's count and acts right after them (Q41).
  for (const s of all.filter((c) => c.after).reverse()) {
    const at = sorted.findIndex((c) => isAfter(s, c));
    if (at < 0) sorted.push({ ...s, initiative: s.initiative ?? 0 });
    else sorted.splice(at + 1, 0, { ...s, initiative: sorted[at].initiative });
  }
  return sorted;
}

/**
 * Settle the player's reported initiative d20: the engine adds the Dex
 * modifier, slots the player into the order, and restarts round 1 at the
 * top. Returns { entry, state, math } or null when nothing is pending.
 */
export async function resolvePlayerInitiative(sessionId, d20, { extraRoll = null, swapWith = null, dice = null } = {}) {
  let die = Number(d20);
  if (!Number.isInteger(die) || die < 1 || die > 20) return null;
  const cfg = await readCfg(sessionId);
  const p = cfg.pendingInitiative;
  if (!p) return null;
  // Q3, the 2024 book: surprised means disadvantage. Two dice, and the lower one counts.
  const pair = p.surprised ? (dice || []).slice(0, 2).map(Number) : null;
  if (pair) {
    if (pair.length < 2 || pair.some((x) => !Number.isInteger(x) || x < 1 || x > 20)) return { needsTwo: true, extraDie: p.extraDie || null, name: p.name };
    die = Math.min(...pair);
    extraRoll = dice[2] ?? null;
  }
  // feat-addition-14 (Tactician): the player's own d4 joins the d20. A
  // report without it leaves the initiative pending (refused, not guessed).
  let extra = 0;
  if (p.extraDie) {
    const sides = Number(String(p.extraDie).replace(/^d/i, '')) || 4;
    const x = Number(extraRoll);
    if (!Number.isInteger(x) || x < 1 || x > sides) {
      return { needsExtraDie: p.extraDie, name: p.name };
    }
    extra = x;
  }
  delete cfg.pendingInitiative;
  await writeCfg(sessionId, cfg);
  const roller = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  await (await import('./magicFeatService.js')).featsOnInitiative(roller?.character_id).catch(() => null);
  const readied = await (await import('./arcanaSubclassService.js')).subclassInitiative(sessionId, roller?.character_id).catch((e) => { console.error('[combatLoop] subclass at initiative failed:', e.message); return null; });
  const state = await getTurnState(sessionId, p.encounterSeq);
  const npcs = (state?.turnOrder || []).filter((c) => c.type !== 'player');
  const total = die + extra + (p.modifier || 0);
  const entry = { name: p.name, type: 'player', key: p.key, roll: die, modifier: p.modifier || 0, dex: p.dexScore ?? 10 + 2 * (p.dexModifier ?? p.modifier ?? 0), initiative: total, ...(p.extraDie ? { extraDie: p.extraDie, extraRoll: extra } : {}) };
  let order = sortOrder([...npcs, entry]);
  // Alert / Tactician swap: right after rolling, before the first turn,
  // with a willing party member — once per combat (this is the one roll).
  let swap = null;
  if (swapWith) {
    if (!p.canSwap) {
      swap = { error: 'no feat lets the player swap initiative (Alert or Tactician)' };
    } else {
      const { applyInitiativeSwap } = await import('./featMechanicsService.js');
      const r = applyInitiativeSwap(order, p.key, swapWith);
      if (r.error) swap = { error: r.error };
      else {
        order = sortOrder(r.order);
        swap = { ...r.swapped, source: (p.swapSources || []).join('/') };
        entry.initiative = r.swapped.playerNow;
      }
    }
  }
  await initializeTurnOrder(sessionId, p.encounterSeq, order);
  // A sprung ambush: the player starts this fight unseen (first attack at advantage).
  try {
    const { applyAmbushReady } = await import('./defeatOutcomeService.js');
    await applyAmbushReady(sessionId, p.encounterSeq, p.key);
  } catch { /* best-effort; the fight stands either way */ }
  const fresh = await getTurnState(sessionId, p.encounterSeq);
  const dex = p.dexModifier ?? (p.modifier || 0);
  const signed = (n) => `${n >= 0 ? '+' : '−'} ${Math.abs(n)}`;
  const featPart = (p.featReasons || []).length ? ` ${(p.featReasons || []).map((r) => r.replace(/\+(\d+)/, '+ $1')).join(' ')}` : '';
  const penPart = p.penalty ? ` ${signed(p.penalty)} (${p.penaltySource})` : '';
  const math = `Initiative: d20 ${die}${pair ? ` (lower of ${pair.join(' and ')}, surprised)` : ''}${p.extraDie ? ` + ${p.extraDie} ${extra} (Tactician)` : ''} ${signed(dex)} (Dex)${featPart}${penPart} = ${total}` +
    (swap && !swap.error ? `; swapped with ${swap.with} (${swap.source}) → ${swap.playerNow}` : '');
  return { entry, state: fresh, encounterSeq: p.encounterSeq, math, swap, ...(readied ? { readied: readied.line } : {}) };
}

export function formatInitiativeFact(res) {
  if (!res?.state) return '';
  const order = res.state.turnOrder.map((c) => `${c.name} (${c.initiative})`).join(', ');
  const d4 = res.entry.extraDie ? ` + ${res.entry.extraRoll} (Tactician ${res.entry.extraDie})` : '';
  const swap = res.swap && !res.swap.error ? ` Then ${res.entry.name} swapped initiative with ${res.swap.with} (${res.swap.source}): ${res.entry.name} ${res.swap.playerNow}, ${res.swap.with} ${res.swap.allyNow}.` : '';
  const swapRefused = res.swap?.error ? ` The initiative swap was refused: ${res.swap.error}.` : '';
  return `[INITIATIVE — system fact: ${res.entry.name} rolled ${res.entry.roll}${d4} + ${res.entry.modifier} = ${res.entry.roll + (res.entry.extraRoll || 0) + res.entry.modifier}.${swap}${swapRefused} ` +
    `Turn order: ${order}. ${res.state.currentTurn?.name} acts first. The engine runs every turn from here.]`;
}

// ---------------------------------------------------------------------------
// Death saves: the player's own d20 (P4)
// ---------------------------------------------------------------------------
export async function setPendingDeathSave(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  if (cfg.pendingDeathSave) return false;
  cfg.pendingDeathSave = { characterId, postedAt: Date.now() };
  // healers-kit-stabilize (live probe): death saves resuming means the
  // stable state is gone; the Healer's Kit recovery die no longer applies.
  delete cfg.pendingRecoveryDie;
  await writeCfg(sessionId, cfg);
  return true;
}

export async function takePendingDeathSave(sessionId) {
  const cfg = await readCfg(sessionId);
  const p = cfg.pendingDeathSave || null;
  if (p) { delete cfg.pendingDeathSave; await writeCfg(sessionId, cfg); }
  return p;
}

// ---------------------------------------------------------------------------
// Concentration saves: the player's own d20 (P4)
// ---------------------------------------------------------------------------
/** Every pending player concentration check inside a turn's handler
 *  results (HP_CHANGE results carry it at the top, ENEMY_ATTACK results
 *  inside hpResult; the walk finds either). */
export function findPendingConcentration(handlerResults, characterId) {
  const found = [];
  const seen = new Set();
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || depth > 5 || seen.has(v)) return;
    seen.add(v);
    if (v.type === 'concentration_check' && v.pending === true && Number(v.characterId) === Number(characterId)) { found.push(v); return; }
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  for (const hr of handlerResults || []) walk(hr?.result, 0);
  return found;
}

/** Queue concentration saves for the player (one per damage source, as
 *  the 2024 rules ask), each asked for in turn. */
export async function queueConcentrationSaves(sessionId, checks) {
  if (!checks?.length) return null;
  const cfg = await readCfg(sessionId);
  const prior = cfg.pendingConcentration?.dcs || [];
  const first = checks[0];
  cfg.pendingConcentration = {
    characterId: first.characterId, spell: first.spell, conMod: first.conMod, penalty: first.penalty,
    ...(first.featBonus ? { featBonus: first.featBonus } : {}), ...(first.proficiency ? { proficiency: first.proficiency } : {}), ...(first.mode ? { mode: first.mode } : {}),
    dcs: [...prior, ...checks.map((c) => c.dc)], postedAt: Date.now(),
  };
  await writeCfg(sessionId, cfg);
  // A die already asked for the save that is up still belongs to it: only the count behind it grew.
  if (!prior.length) await askConcentrationBane(sessionId, first.characterId);
  return cfg.pendingConcentration;
}

/** Bane takes a d4 of the player's own off each save, asked for before its d20. */
async function askConcentrationBane(sessionId, characterId) {
  const { getConditions, isBaned } = await import('./conditionService.js');
  if (!isBaned(await getConditions('player', characterId).catch(() => []))) return;
  const { postDieWithRoll } = await import('./playerReactionDiceService.js');
  await postDieWithRoll(sessionId, { characterId, slot: 'pendingConcentration', label: 'Bane', dice: '1d4', sign: -1, rollName: 'concentration save' });
}

/** Settle the next queued save with the player's d20. Returns the check
 *  ({ roll, conMod, penalty, total, dc, success, broken, spell }) or null. */
export async function resolvePendingConcentration(sessionId, d20, second = null) {
  const cfg = await readCfg(sessionId);
  const p = cfg.pendingConcentration;
  if (!p?.dcs?.length) return null;
  if (p.mode && second == null && Number(d20) !== (p.mode === 'advantage' ? 20 : 1)) return { needsTwo: true, spell: p.spell };
  const die = p.mode && second != null ? Math[p.mode === 'advantage' ? 'max' : 'min'](Number(d20), Number(second)) : Number(d20);
  if (!Number.isInteger(die) || die < 1 || die > 20) return null;
  const { resolveConcentrationSave } = await import('./concentrationService.js');
  const res = await resolveConcentrationSave(p.characterId, die, p.dcs[0], { forcedPass: !!p.forcedPass, extra: Number(p.extra) || 0 });
  const rest = p.dcs.slice(1);
  if (res && !res.broken && rest.length) cfg.pendingConcentration = { ...p, dcs: rest, forcedPass: false, extra: 0, settled: (p.settled || 0) + 1 };
  else delete cfg.pendingConcentration;
  await writeCfg(sessionId, cfg);
  if (cfg.pendingConcentration) await askConcentrationBane(sessionId, p.characterId);
  if (!res) return null;
  const sign = (n) => `${n >= 0 ? '+' : '−'} ${Math.abs(n)}`;
  const pen = res.penalty ? ` ${sign(res.penalty)} (${res.penaltySource})` : '';
  // No DC: the engine hides a DC from the player (Zach, 2026-11-23). The
  // DM's fact block still carries it.
  res.math = `Concentration (${res.spell}): d20 ${res.roll} ${sign(res.conMod)} (CON)${res.proficiency ? ` ${sign(res.proficiency)} (proficiency)` : ''}${pen}${res.featBonus ? ` ${sign(res.featBonus)} (Conjuration Adept)` : ''}${res.extra ? ` ${sign(res.extra)} (Bane)` : ''} = ${res.total} — ${res.success ? 'kept' : 'broken'}`;
  return res;
}

// ---------------------------------------------------------------------------
// Feature heals: the player's own dice (P4) — Second Wind's 1d10
// ---------------------------------------------------------------------------
export async function setPendingHeal(sessionId, heal) {
  const cfg = await readCfg(sessionId);
  cfg.pendingHeal = { ...heal, postedAt: Date.now() };
  await writeCfg(sessionId, cfg);
}

/** Settle a pending feature heal with the player's dice total; the engine
 *  adds the flat part. Returns { feature, rolled, flat, heal, math, hp } or null. */
export async function resolvePendingHeal(sessionId, total) {
  if (!Number.isInteger(total) || total < 0) return null;
  const cfg = await readCfg(sessionId);
  const p = cfg.pendingHeal;
  if (!p) return null;
  delete cfg.pendingHeal;
  await writeCfg(sessionId, cfg);
  const heal = Math.max(Number(p.least) || 0, total + (Number(p.flat) || 0));
  const { applyHpChange } = await import('./characterHpService.js');
  const hp = await applyHpChange(p.characterId, heal, (p.feature || 'heal').toLowerCase(), { over: p.feature !== 'Healing surge' }); // a surge's excess is lost (Zach 2026-12-24)
  const math = `${p.feature}: rolled ${total} + ${Number(p.flat) || 0} = ${heal} HP`;
  return { feature: p.feature, rolled: total, flat: Number(p.flat) || 0, heal, math, hp };
}

// ---------------------------------------------------------------------------
// Reading a reported number from the player's message
// ---------------------------------------------------------------------------
/** A bare d20 ("15", "15 and 9") or the structured field. */
export function reportedD20(action, structured = null) {
  if (Number.isInteger(structured) && structured >= 1 && structured <= 20) return [structured];
  const m = String(action || '').trim().match(/^(\d{1,2})(?:(?:\s*(?:and|,|\+)\s*|\s+)(\d{1,2}))?\s*$/);
  if (!m) return null;
  const d1 = parseInt(m[1], 10);
  const d2 = m[2] ? parseInt(m[2], 10) : null;
  if (d1 < 1 || d1 > 20 || (d2 !== null && (d2 < 1 || d2 > 20))) return null;
  return d2 === null ? [d1] : [d1, d2];
}

/** A bare damage total ("9") or the structured field. */
export function reportedTotal(action, structured = null) {
  if (Number.isInteger(structured) && structured >= 0) return structured;
  const m = String(action || '').trim().match(/^(\d{1,3})\s*$/);
  return m ? parseInt(m[1], 10) : null;
}

// ---------------------------------------------------------------------------
// Turn bookkeeping
// ---------------------------------------------------------------------------
export function isPlayerEntry(entry) {
  return entry?.type === 'player';
}

/** Is this combatant still able to take a turn? (Dead or fled enemies,
 *  and downed or departed companions, are skipped by the loop.) */
export async function combatantCanAct(sessionId, entry) {
  if (!entry) return false;
  if (entry.type === 'enemy') {
    const m = String(entry.key || '').match(/:(\d+)$/);
    if (!m) return true;
    const row = await dbGet('SELECT current_hp, status FROM combat_enemies WHERE id = ? AND session_id = ?', [Number(m[1]), sessionId]).catch(() => null);
    if (!row) return true;
    return row.status === 'active' && (row.current_hp == null || row.current_hp > 0);
  }
  if (entry.type === 'companion') {
    const row = await dbGet(
      `SELECT c.companion_current_hp AS hp, c.status FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE LOWER(n.name) = LOWER(?) ORDER BY c.id DESC LIMIT 1`,
      [entry.name]).catch(() => null);
    if (!row) return true;
    // One who broke and ran is out of this fight (Q38).
    const seq = (await dbGet('SELECT MAX(encounter_seq) AS m FROM combat_turn_state WHERE session_id = ?', [sessionId]))?.m;
    if (seq && (await readFacts(sessionId, seq)).left?.[entry.name]) return false;
    return row.status === 'active' && (row.hp == null || row.hp > 0);
  }
  // class-audit gap 8: a summon acts while it is alive and still summoned.
  if (entry.type === 'ally') {
    const { allyCanAct } = await import('./allyCombatService.js');
    return allyCanAct(entry);
  }
  return true;
}

/** The id of the companion whose turn this is, when they are dying in this fight; else null. */
async function dyingTurn(sessionId, entry) {
  if (entry?.type !== 'companion') return null;
  const row = await dbGet(`SELECT c.id FROM companions c JOIN npcs n ON n.id = c.npc_id JOIN dm_sessions s ON s.character_id = c.recruited_by_character_id
    WHERE s.id = ? AND LOWER(n.name) = LOWER(?) AND c.status = 'active' AND c.companion_current_hp <= 0 AND COALESCE(c.death_save_successes, 0) < 3 AND COALESCE(c.death_save_failures, 0) < 3 ORDER BY c.id DESC LIMIT 1`, [sessionId, entry.name]);
  return row ? Number(row.id) : null;
}

export async function activeEnemyCount(sessionId, encounterSeq) {
  const row = await dbGet(
    "SELECT COUNT(*) AS n FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' AND (current_hp IS NULL OR current_hp > 0)",
    [sessionId, encounterSeq]).catch(() => null);
  return Number(row?.n || 0);
}

const NPC_ACTIONS = ['ENEMY_ATTACK', 'ENEMY_CAST', 'MULTIATTACK', 'ATTACK', 'SPELL_CAST', 'LAIR_ACTION', 'LEGENDARY_SPEND', 'HEALERS_KIT'];
/** Why nothing this NPC tried went through, or null when something did (or it tried nothing). */
export function refusedTurn(handlerResults) {
  const tried = (handlerResults || []).filter((hr) => NPC_ACTIONS.includes(hr?.schemaKey) && hr.result && !hr.result.held && !hr.result.queued);
  if (!tried.length || !tried.every((hr) => hr.result.success === false)) return null;
  return String(tried[0].result.reason || 'the engine refused it');
}
/** What the table sees when an NPC finds nothing it can do. */
export const heldBack = (entry) => (entry.type === 'enemy' ? `${entry.name} circles, looking for an opening.` : `${entry.name} holds back, watching for a chance.`);

/** The DM's instruction for one NPC's turn (Q2: the DM chooses). */
export function npcTurnDirective(entry, state, playerName, cue = null) {
  const who = entry.name;
  const player = playerName || 'Player';
  const markerHint = (entry.type === 'companion' || entry.type === 'ally')
    ? `for an attack emit [ATTACK: Attacker="${who}" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit, or with bare hands when there is none, emit [HEALERS_KIT: User="${who}" Target="<ally name>"]`
    : `for an attack emit [ENEMY_ATTACK: Enemy="${who}" Target="${player}"] (or whoever ${who} would go for as Target); for a spell, [ENEMY_CAST: …]; if ${who} runs off, [ENEMY_FLEE: Enemy="${who}"]; if ${who} gives up, [ENEMY_SURRENDER: Enemy="${who}"]; if ${who}'s side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down)`;
  return `[SYSTEM — COMBAT TURN (round ${state.round}): It is ${who}'s turn. You control ${who}: choose what ${who} does now — attack, move, cast, flee, talk, anything that fits the fight. ` +
    `Write one to three sentences describing ${who}'s action and ${markerHint}. ` +
    `Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. ` +
    `Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for ${who} only, then stop. Do not describe ${player}'s actions.` +
    (entry.type === 'ally' ? turnNote(entry, cue?.ally) : '') +
    // Q14, Q8: a companion sees the fight for themselves, and is nobody's puppet.
    (entry.type === 'companion' ? ` Open with one sentence of the fight as ${who} sees it: who is closest, what is in reach, what there is to stand behind. If ${player} called something out to ${who}, ${who} decides as themselves whether to do it, and how; ${who} may also ask ${player} what to do, if that is like them, and still acts.` : '') +
    // healers-kit-stabilize (live probe): who is dying now, and the kit's uses — an offer, the DM chooses.
    ((entry.type === 'companion' || entry.type === 'ally') && cue?.dying?.length
      ? ` Right now ${cue.dying.join(' and ')} ${cue.dying.length === 1 ? 'is' : 'are'} at 0 HP and DYING (death saves running).${cue.kitUses > 0 ? ` The party carries a Healer's Kit (${cue.kitUses} use${cue.kitUses === 1 ? '' : 's'} left): ${who} can kneel and stabilize ${cue.dying.length === 1 ? 'them' : 'one of them'} this turn with no check — [HEALERS_KIT: User="${who}" Target="${cue.dying[0]}"].` : ` There is no kit; ${who} can still kneel and try to stop the bleeding, and the engine rolls it — [HEALERS_KIT: User="${who}" Target="${cue.dying[0]}"].`}`
      : '') +
    ']';
}

// ---------------------------------------------------------------------------
// Dispatch filters (B3 double-count guard; the engine owns TURN_ADVANCE)
// ---------------------------------------------------------------------------
const TURN_ADVANCE_RE = /\[TURN_ADVANCE(?:\s*:[^\]]*)?\]\s*/gi;
const HP_CHANGE_RE = /\[HP_CHANGE:[^\]]*\]\s*/gi;
const ENEMY_ATTACK_RE = /\[ENEMY_ATTACK\s*:[^\]]*\]/i;

/**
 * The text handed to the marker pipeline during a fight. Removes
 * [TURN_ADVANCE] (the engine advances turns now) and, when the same reply
 * carries an ENEMY_ATTACK, any damaging HP_CHANGE — the engine already
 * applies the enemy's damage, so the DM's HP_CHANGE for the same blow
 * would count it twice. Healing HP_CHANGEs (positive deltas) stay.
 * The same for the party's blows: an ENEMY_DAMAGE with a number of its own, beside
 * the ATTACK or SPELL_CAST that deals it, or in the reply that tells of dice the
 * engine has just counted (`dealt`). A fall, a trap or a hazard is its own harm.
 * Returns { text, dropped: [markers removed] }. Display text is untouched.
 */
export function combatDispatchText(text, { combatActive, dealt = false } = {}) {
  const src = String(text || '');
  if (!combatActive) return { text: src, dropped: [] };
  const dropped = [];
  let out = src.replace(TURN_ADVANCE_RE, (m) => { dropped.push(m.trim()); return ''; });
  if (ENEMY_ATTACK_RE.test(out)) {
    out = out.replace(HP_CHANGE_RE, (m) => {
      const d = m.match(/delta\s*=\s*"?(-?\d+)/i);
      if (d && Number(d[1]) < 0) { dropped.push(m.trim()); return ''; }
      return m;
    });
  }
  if (dealt || /\[(?:ATTACK|SPELL_CAST)\s*:/i.test(out)) {
    out = out.replace(/\[ENEMY_DAMAGE\s*:[^\]]*\]\s*/gi, (m) => {
      if (/\b(?:Fall|Trap|Hazard)\s*=/i.test(m)) return m;
      dropped.push(m.trim());
      return '';
    });
  }
  return { text: out, dropped };
}

// ---------------------------------------------------------------------------
// Plain-words results (P2) and the math panel (item 7)
// ---------------------------------------------------------------------------
function signed(n) { return `${n >= 0 ? '+' : '−'} ${Math.abs(n)}`; }

/** An ENEMY_ATTACK handler result -> { line (player sees), note (DM), math }. */
export function enemyAttackResultText(r, playerName = null) {
  if (!r) return null;
  if (r.success === false) {
    // The player never hears of a move that did not happen (A4).
    return { line: null, note: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Enemy attack refused: ${r.reason}. It did not happen.`, math: null };
  }
  if (r.type !== 'enemy_attack' || r.attackRoll == null) return null;
  // The engine names the PC target "Player"; the player reads their own name.
  const target = (r.targetType === 'player' && playerName) ? playerName : (r.targetName || 'the target');
  const dice = Array.isArray(r.attackRolls) && r.attackRolls.length > 1 ? `d20 ${r.attackRolls.join('/')} (${r.attackMode}, took ${r.attackRoll})` : `d20 ${r.attackRoll}`;
  const bonus = Number(r.attackBonus || 0) + Number(r.penalty || 0);
  const hpAfter = r.hpResult && r.hpResult.currentHp != null ? ` ${target} is at ${r.hpResult.currentHp}${r.hpResult.maxHp ? `/${r.hpResult.maxHp}` : ''} HP.` : '';
  const math = `${r.enemyName} → ${target}: ${dice} ${signed(bonus)} = ${r.totalToHit} vs AC ${r.targetAc} — ${r.hit ? (r.isCrit ? 'CRIT' : 'HIT') : 'MISS'}` +
    (r.hit ? `; damage ${r.damageDice || ''}${Array.isArray(r.damageRolls) && r.damageRolls.length ? ` [${r.damageRolls.join(', ')}]` : ''} = ${r.damage}` : '');
  return {
    line: [enemyAttackSaid(r, playerName), r.opening].filter(Boolean).join(' ') || null,
    note: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${r.enemyName} attacked ${target}: rolled ${r.totalToHit} vs AC ${r.targetAc} — ${r.hit ? `${r.isCrit ? 'critical hit' : 'hit'} for ${r.damage} damage` : 'miss'}.${hpAfter}${r.hpResult?.knockedOut ? ` THE PLAYER IS KNOCKED OUT, stable at 0 HP, not dying: ${r.hpResult.reason}.` : ''}${r.hpResult?.relentlessEndurance ? ` Relentless Endurance: ${target} stays up at 1 HP.` : ''}${r.hpResult?.showWentOn ? ` The Show Must Go On: ${target} stays up at 1 HP and is Invisible until the end of their next turn.` : ''}${r.hpResult?.warpedFlesh ? ` Warped Flesh: ${target} gains ${r.hpResult.warpedFlesh} temporary HP, and Advantage on their next attack.` : ''}`,
    math,
  };
}

/** A party attack outcome (player or companion) -> math line. */
export function partyAttackMath(o) {
  const swing = partyAttackBaseMath(o);
  const base = swing && o.martialNotes?.length ? `${swing}; ${o.martialNotes.join('; ')}` : swing;
  if (!base || !o.revelation) return base;
  return `${base}; Celestial Revelation +${o.revelation.dealt} ${o.revelation.damageType}${o.revelation.killed ? ` (${o.target} dies)` : ''}`;
}

function partyAttackBaseMath(o) {
  if (!o || o.type !== 'party_attack' || o.takenDie == null) return null;
  const dice = (o.dice || []).length > 1 ? `d20 ${o.dice.join('/')} (took ${o.takenDie})` : `d20 ${o.takenDie}`;
  const head = `${o.attacker} → ${o.target} (${o.weapon}): ${dice} ${signed(Number(o.attackBonus || 0))} = ${o.total} — ${o.hit ? (o.critical === 'hit' ? 'CRIT' : 'HIT') : 'MISS'}`;
  if (o.awaitingDamage) return `${head}; roll ${o.damageDiceText} for damage`;
  if (!o.hit) return head;
  if (o.damageRoll != null) {
    // Everything the engine added after the player's dice: the flat
    // modifier, GWM, and settle-time flats (Divine Fury's half-level…).
    const bonus = Number(o.damage || 0) - Number(o.damageRoll || 0);
    return `${head}; damage: rolled ${o.damageRoll} ${signed(bonus)} = ${o.damage}${o.damageType ? ` ${o.damageType}` : ''}`;
  }
  return `${head}; damage ${o.damage}${Array.isArray(o.damageRolls) && o.damageRolls.length ? ` [${o.damageRolls.join(', ')}]` : ''}`;
}

/** A party attack refusal -> { line, note }. */
export function partyAttackRefusalText(r) {
  if (!r || r.type !== 'party_attack' || r.success !== false) return null;
  return {
    line: refusalSaid(r.reason),
    note: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The ATTACK marker was refused: ${r.reason}. Do not narrate it as a hit or a miss.`,
  };
}

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------
/** An enemy's own potion, at the start of their turn. */
async function drinkTurn(sessionId, encounterSeq, entry) {
  if (entry.type !== 'enemy') return null;
  try {
    const e = await dbGet("SELECT id FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND name = ? AND status = 'active'", [sessionId, encounterSeq, entry.name]);
    const { drinkIfHurt } = await import('./lootPlanService.js');
    return e ? await drinkIfHurt(e.id) : null;
  } catch (err) { console.error('[combatLoop] potion failed:', err.message); return null; }
}

/**
 * Run NPC turns until it is the player's turn again.
 *
 *   playerTurnDone — advance past the player first (their action resolved).
 *   callDm(directive, systemPrompt, combatant) -> Promise<string> (the DM's raw reply)
 *   shouldPause() -> Promise<bool>: true stops the loop where it is (a
 *     reaction offer to the player is waiting).
 *   dispatch(rawText, combatant) -> Promise<{ handlerResults }> (the normal
 *     pipeline, already wrapped with combatDispatchText by the caller)
 *   told(turn) -> Promise: the turn is settled; the caller makes its text true
 *     and keeps it for whoever acts next
 *
 * What an NPC tries and the engine refuses never reaches the player (A4): the DM
 * is told why and asked once more, and failing that the NPC holds back.
 *
 * Returns { turns: [{ combatant, directive, raw, plain?, handlerResults }], advanced: [state], state, ended, stoppedOn }.
 * Never throws: a failed DM call stops the loop where it is, so the
 * player can carry on (the next player turn retries).
 */
export async function runNpcTurns({ sessionId, encounterSeq, playerTurnDone, playerName, baseSystemPrompt, callDm, dispatch, alreadyActed = [], shouldPause = null, told = null }) {
  // NPCs whose ordinary attack already resolved in this message's main
  // reply (the DM narrated the NPC's turn itself): their turn is taken.
  const acted = new Set((alreadyActed || []).map((n) => String(n).toLowerCase()));
  const turns = [];
  const advanced = []; // every state an advance produced (lair ticks, turn-start effects)
  let state = await getTurnState(sessionId, encounterSeq).catch(() => null);
  if (!state?.turnOrder?.length) return { turns, advanced, state, ended: false, stoppedOn: 'no-turn-order' };
  if (await getPendingInitiative(sessionId)) return { turns, advanced, state, ended: false, stoppedOn: 'awaiting-initiative' };
  const { chaseTurn, chaseTurnEnds } = await import('./chaseService.js');
  const over = async () => { await chaseTurnEnds(sessionId, encounterSeq).catch((e) => console.error('[combatLoop] chase failed:', e.message)); };
  if (isPlayerEntry(state.currentTurn)) {
    if (!playerTurnDone) return { turns, advanced, state, ended: false, stoppedOn: 'player-turn' };
    // Q26: they have had their turn to stop whoever was calling for help.
    await (await import('./meetingService.js')).settleAlarm(sessionId, encounterSeq).catch((e) => console.error('[combatLoop] alarm failed:', e.message));
    await over();
    state = await advanceTurn(sessionId, encounterSeq);
    if (state) advanced.push(state);
  }
  // One full round at most per player message: a guard, never the norm.
  const maxSteps = state?.turnOrder?.length || 0;
  for (let step = 0; state && step < maxSteps && !isPlayerEntry(state.currentTurn); step++) {
    if (await activeEnemyCount(sessionId, encounterSeq) === 0) return { turns, advanced, state, ended: true, stoppedOn: 'no-enemies' };
    const entry = state.currentTurn;
    if (acted.has(String(entry.name).toLowerCase())) {
      acted.delete(String(entry.name).toLowerCase());
    } else if (await dyingTurn(sessionId, entry)) {
      // A companion at 0 hit points: their turn is the death save, and the engine's to roll.
      const { rollCompanionDeathSave, companionSaveSaid, companionSaveNote } = await import('./companionDeathService.js');
      const save = await rollCompanionDeathSave(await dyingTurn(sessionId, entry), { sessionId }).catch((e) => { console.error('[combatLoop] death save failed:', e.message); return null; });
      if (save) {
        const turn = { combatant: entry, directive: companionSaveNote(save), raw: '', plain: companionSaveSaid(save), handlerResults: [{ schemaKey: 'COMPANION_DEATH_SAVE', ok: true, result: { ...save, note: companionSaveNote(save) } }] };
        turns.push(turn);
        if (told) await told(turn);
      }
    } else if (await combatantCanAct(sessionId, entry)) {
      // HOMEBREW HB-CHASE: running is the engine's to work out. A turn it uses up needs no DM.
      const { character_id: heroId } = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
      const ran = await chaseTurn(sessionId, encounterSeq, entry, heroId).catch((e) => { console.error('[combatLoop] chase turn failed:', e.message); return null; });
      if (ran?.say) {
        const turn = { combatant: entry, directive: ran.note || '', raw: '', plain: ran.say, handlerResults: [] };
        turns.push(turn);
        if (told) await told(turn);
      }
      if (ran?.spent) {
        await over();
        state = await advanceTurn(sessionId, encounterSeq);
        if (state) advanced.push(state);
        continue;
      }
      // Built from the record as it stands now: who is up, how they look, how this one thinks.
      const now = await markedTurnState(sessionId, encounterSeq).catch(() => null) || state;
      const facts = await fightFactsBlock(sessionId, encounterSeq, entry.key).catch((e) => { console.error('[combatLoop] fight facts failed:', e.message); return ''; });
      const systemPrompt = `${baseSystemPrompt}\n\n${formatTurnStateBlock(now)}${facts ? `\n\n${facts}` : ''}`;
      let directive;
      let raw;
      try {
        let cue = null;
        if (entry.type === 'companion' || entry.type === 'ally') {
          try {
            const sess = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
            const { dyingPartyCue } = await import('./healersKitService.js');
            cue = await dyingPartyCue(sess?.character_id);
            if (entry.type === 'ally') cue = { ...(cue || {}), ally: await (await import('./entityService.js')).getFriendlyActor(Number(String(entry.key).split(':')[1])) };
          } catch { cue = null; }
        }
        directive = npcTurnDirective(entry, state, playerName, cue);
        // LQ1: whoever carries a healing draught drinks it when they need it (a bonus action, 2024).
        const drank = await drinkTurn(sessionId, encounterSeq, entry);
        if (drank) directive = `[ENGINE FACT, binding: ${drank.line} It heals ${entry.name}, on record already. Tell it, and never a number. They act as well this turn.]\n${directive}`;
        if (ran?.note) directive = `${ran.note}\n${directive}`;
        raw = String(await callDm(directive, systemPrompt, entry) || '');
      } catch (e) {
        console.error('[combatLoop] NPC turn call failed:', e.message);
        return { turns, advanced, state, ended: false, stoppedOn: 'dm-call-failed' };
      }
      const settle = async (text) => { try { return (await dispatch(text, entry))?.handlerResults || []; } catch (e) { console.error('[combatLoop] NPC dispatch failed:', e.message); return []; } };
      let handlerResults = await settle(raw);
      let plain = null;
      let refused = refusedTurn(handlerResults);
      if (refused && !(shouldPause && await shouldPause())) {
        console.warn(`[combatLoop] ${entry.name}'s move was refused (${refused}); asked once more`);
        try { raw = String(await callDm(`${directive}\n[SYSTEM: What you wrote for ${entry.name} cannot happen: ${refused}. Nobody was told of it. Choose something ${entry.name} can do now, and tell that alone.]`, systemPrompt, entry) || ''); }
        catch (e) { console.error('[combatLoop] NPC second call failed:', e.message); raw = ''; }
        const second = raw ? await settle(raw) : [];
        handlerResults = [...handlerResults, ...second];
        refused = raw ? refusedTurn(second) : 'no answer';
        if (refused) { raw = ''; plain = heldBack(entry); }
      }
      const turn = { combatant: entry, directive, raw, plain, handlerResults };
      turns.push(turn);
      // HOMEBREW HB-MORALE (Q38): the party's own nerve, when half of them are down.
      try {
        const { checkPartyMorale } = await import('./moraleService.js');
        const nerve = await checkPartyMorale(sessionId, encounterSeq);
        if (nerve) handlerResults.push({ schemaKey: 'PARTY_MORALE', ok: true, result: nerve });
      } catch (e) { console.error('[combatLoop] party morale failed:', e.message); }
      if (told) await told(turn);
      // mechanical-reactions (PM decision 2026-11-25): a reaction offer to
      // the player pauses the loop mid-turn — no advance; the next message
      // answers it and the loop resumes past this combatant.
      if (shouldPause && await shouldPause()) {
        return { turns, advanced, state, ended: false, stoppedOn: 'reaction-offer' };
      }
      // An accepted COMBAT_END or a settlement ends the fight; a COMBAT_END
      // refused while enemies stand does not (combat resolution).
      if (handlerResults.some((hr) => (hr?.schemaKey === 'COMBAT_END' && !hr.result?.refused)
          || ((hr?.schemaKey === 'COMBAT_SETTLE' || hr?.schemaKey === 'COMBAT_ESCAPE') && hr.result?.success === true))) {
        return { turns, advanced, state, ended: true, stoppedOn: 'combat-end' };
      }
    }
    await over();
    state = await advanceTurn(sessionId, encounterSeq);
    if (state) advanced.push(state);
  }
  return { turns, advanced, state, ended: false, stoppedOn: state && isPlayerEntry(state.currentTurn) ? 'player-turn' : 'max-steps' };
}

export default {
  PLAYER_ROLL_KEYS, pendingPlayerRolls, setPendingInitiative, getPendingInitiative, resolvePlayerInitiative, formatInitiativeFact,
  setPendingDeathSave, takePendingDeathSave, findPendingConcentration, queueConcentrationSaves, resolvePendingConcentration, setPendingHeal, resolvePendingHeal, reportedD20, reportedTotal, isPlayerEntry, combatantCanAct, activeEnemyCount,
  npcTurnDirective, combatDispatchText, enemyAttackResultText, partyAttackMath, partyAttackRefusalText, runNpcTurns,
};

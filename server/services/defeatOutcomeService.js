/**
 * Defeat outcomes: more ways for a fight to end than winning or dying
 * (docs/pm/campaign-play-slice, 2026-11-29). Every one is the engine's decision.
 *
 * Homebrew (Zach's design, 2026-11-29), not the 2024 book. Where the book has a
 * rule it is named at the spot that differs.
 *
 * Each enemy group rolls what it WANTS when the fight starts. The want decides
 * what that group will do with a beaten party, and only outcomes declared for
 * the place are open there:
 *
 *   kill      fights to the death           → death saves, as ever
 *   loot      takes your coin and leaves    → robbed      (sentient)
 *   capture   takes you prisoner            → captured    (sentient)
 *   talk      lets you go with a message    → spared      (sentient)
 *   drive_off wants you gone                → driven_off
 *   flee      wants a way out               → lets you run; will not finish you
 *
 * The player's own dice are the player's: running and hiding ask for a d20
 * through the ordinary pending roll, and the engine rolls only the enemies.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { roll, rollD20 } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { processResponseMarkers } from './markerPipeline.js';
import { getCurrentEncounterSeq } from './enemyCombatService.js';
import { getTurnState } from './combatTurnService.js';
import { isStanding, setEnemyStatus } from './combatResolutionService.js';
import { primaryActionFor, abilityMod } from './bestiaryLookupService.js';
import { getPcCheckModifier, requestPcRoll } from './rollRequestService.js';
import { setField, untilFor } from './actionStateService.js';
import { ledgerKeyForPlayer } from './turnLedgerService.js';
import { isSentient, monsterByKey } from './campaignBuilder/catalogs.js';
import {
  currentChapter, dangerName, declaredDefeats, evaluateChapter, isRowBuilt, markPersonDead, markPersonFled,
  moveToSafety, nextWave, openObjectives, peopleInChapter, placeById, placeDangers, recordPlaceFight, settleObjective,
} from './campaignChapterService.js';
import { addLastingCost, takeSavedEnding } from './lastChanceService.js';

export const WANTS = ['kill', 'loot', 'capture', 'drive_off', 'talk', 'flee'];
const OUTCOME_OF_WANT = { kill: 'death', loot: 'robbed', capture: 'captured', drive_off: 'driven_off', talk: 'spared' };
const WANT_TEXT = {
  kill: 'to kill', loot: 'to take what the party carries', capture: 'a prisoner',
  drive_off: 'the party gone', talk: 'to be heard', flee: 'a way out',
};
// d100 ceilings. Builder's numbers.
const SENTIENT_WANTS = [[30, 'kill'], [50, 'loot'], [65, 'capture'], [80, 'drive_off'], [90, 'talk'], [100, 'flee']];
const BEAST_WANTS = [[60, 'kill'], [85, 'drive_off'], [100, 'flee']];

/** Rounds with no damage to anyone before both sides break off. Builder's number. */
export const STALEMATE_ROUNDS = 3;
/** A fled group comes back on this or better (d20). Builder's number. */
export const REGROUP_DC = 15;
/** Help comes on this or better (d20): someone at this place, someone elsewhere in the chapter. Builder's numbers. */
export const HELP_DC = { here: 10, near: 15 };
const HELP_ROLES = ['patron', 'ally', 'mentor', 'guide', 'merchant', 'companion_candidate'];

/** Intents the player may declare with a button (message body: combatIntent). */
export const COMBAT_INTENTS = ['run', 'hide', 'call_help', 'surrender', 'ambush', 'escape_captivity', 'pay_ransom'];

const groupOf = (name) => String(name || '').replace(/\s+\d+$/, '').trim().toLowerCase();
const names = (list) => list.map((e) => e.name).join(' and ');
const refuse = (reason) => ({ success: false, reason, lines: [`⚙ ${reason}`], facts: [] });

async function readCfg(sessionId) {
  return safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
}
async function writeCfg(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}
const fightRecord = (sessionId, seq) => dbGet('SELECT * FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [sessionId, seq]);
const fullEnemies = (sessionId, seq) => dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? ORDER BY id', [sessionId, seq]);
const standingEnemies = async (sessionId, seq) => (await fullEnemies(sessionId, seq)).filter(isStanding);
const pcRow = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);

/** The running fight's number, or null. */
export async function runningFight(sessionId) {
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return null;
  return (await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, seq])) ? seq : null;
}

// ── Wants ──────────────────────────────────────────────────────────────────

/** One group's want. A creature the engine has no stat block for counts as not sentient. */
export function rollWant(sentient, die = roll(100, 1, { reason: 'enemy want' }).total) {
  return (sentient ? SENTIENT_WANTS : BEAST_WANTS).find(([ceiling]) => die <= ceiling)[1];
}

/** Record a fight's groups (new ones only) with the want each rolled. */
export async function recordFightStart({ sessionId, encounterSeq, characterId, place = null, wave = null }) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const chapter = await currentChapter(pc?.campaign_id);
  await dbRun(`INSERT OR IGNORE INTO fight_records (session_id, encounter_seq, character_id, campaign_id, chapter_id, place_id, wave)
    VALUES (?, ?, ?, ?, ?, ?, ?)`, [sessionId, encounterSeq, characterId, pc?.campaign_id ?? null, chapter?.id ?? null, place?.id ?? null, wave]);
  const wants = safeParse((await fightRecord(sessionId, encounterSeq))?.wants_json, {});
  const rolled = [];
  for (const e of await fullEnemies(sessionId, encounterSeq)) {
    const g = groupOf(e.name);
    if (wants[g]) continue;
    const sentient = isSentient(safeParse(e.stats_json, null));
    wants[g] = { want: rollWant(sentient), sentient };
    rolled.push(g);
  }
  if (rolled.length) await dbRun('UPDATE fight_records SET wants_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify(wants), sessionId, encounterSeq]);
  return { wants, rolled, note: rolled.length ? `What each side wants (rolled by the engine; play it, never state it as a number): ${rolled.map((g) => `${g}: ${WANT_TEXT[wants[g].want]}`).join('; ')}.` : '' };
}

/** What a group will really do with a beaten party: its want, if that is possible for it and open here. */
export async function effectiveWant(sessionId, encounterSeq, enemyName) {
  const rec = await fightRecord(sessionId, encounterSeq);
  const entry = safeParse(rec?.wants_json, {})[groupOf(enemyName)];
  if (!entry) return { want: 'kill', sentient: false };
  let want = entry.want;
  if (want !== 'kill' && want !== 'flee' && rec.place_id) {
    const place = await placeById(rec.place_id);
    if (place && !(await declaredDefeats(place)).has(OUTCOME_OF_WANT[want])) want = 'kill';
  }
  return { want, sentient: !!entry.sentient };
}

// ── Starting a fight in a chapter place ────────────────────────────────────

/**
 * A place's dangers decide a fight there: the engine fields the waiting wave,
 * whatever count the DM wrote. Returns { enemies, place, wave } or null when
 * the fight is not one of this place's dangers.
 */
export async function planPlaceFight(characterId, enemiesText, { running = false } = {}) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const chapter = await currentChapter(pc?.campaign_id);
  if (!chapter) return null;
  const place = await placeById(chapter.current_place_id);
  const dangers = placeDangers(place);
  if (!dangers.length) return null;
  const text = String(enemiesText || '').toLowerCase();
  const isHere = (part) => dangers.some((d) => [d.monster, dangerName(place, d.monster).toLowerCase()].some((n) => part.includes(n)));
  if (running) {
    // The place's own creatures come in their waves, not whenever they are named again.
    const parts = splitEnemies(enemiesText);
    const kept = parts.filter((p) => !isHere(p.toLowerCase()));
    return kept.length === parts.length ? null : { enemies: kept.join(', '), place, wave: null, dropped: parts.length - kept.length };
  }
  const wave = nextWave(place);
  if (!wave || !isHere(text)) return null;
  const list = wave.dangers.flatMap((d) => {
    const block = monsterByKey(d.monster);
    const name = dangerName(place, d.monster);
    if (name === block.name) return Array.from({ length: d.count }, () => name);
    // An alias has no bestiary entry of its own, so its numbers go in the marker.
    const a = primaryActionFor(block);
    return Array.from({ length: d.count }, () => `${name} (HP ${block.hp}, AC ${block.ac}, ATK +${a?.attackBonus ?? 0}, DMG ${a?.damageDice ?? '1d4'}, DEX ${abilityMod(block.abilities.dex)})`);
  });
  return { enemies: list.join(', '), place, wave: wave.number };
}

function splitEnemies(text) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of String(text || '')) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** After the fight's rows exist: link the place, snapshot aliased stat blocks, roll wants, roll who comes back. */
export async function onFightStarted({ sessionId, encounterSeq, characterId, plan = null, fresh = true }) {
  if (plan?.place) {
    const aliases = safeParse(plan.place.aliases_json, {});
    for (const [key, alias] of Object.entries(aliases)) {
      await dbRun("UPDATE combat_enemies SET stats_json = ? WHERE session_id = ? AND encounter_seq = ? AND stats_json IS NULL AND (name = ? OR name LIKE ?)",
        [JSON.stringify(monsterByKey(key)), sessionId, encounterSeq, alias, `${alias} %`]);
    }
  }
  const started = await recordFightStart({ sessionId, encounterSeq, characterId, place: plan?.wave ? plan.place : null, wave: plan?.wave ?? null });
  if (fresh) await rollRegroup(characterId);
  return started;
}

// ── At 0 HP ────────────────────────────────────────────────────────────────

/** A downed player character is left alone by a group that does not want them dead. Returns a refusal reason or null. */
export async function sparesTheDowned(sessionId, encounterSeq, enemy, target) {
  if (target?.type !== 'player') return null;
  const pc = await dbGet('SELECT current_hp, is_dead FROM characters WHERE id = ?', [target.id]);
  if (!pc || pc.current_hp > 0 || pc.is_dead) return null;
  if (!(await fightRecord(sessionId, encounterSeq))) return null;
  const { want } = await effectiveWant(sessionId, encounterSeq, enemy.name);
  return want === 'kill' ? null : `${enemy.name} leaves the fallen alone: it wants ${WANT_TEXT[want]}`;
}

/**
 * Knockout: the blow that would put the player character at 0 HP leaves them
 * stable instead, when a sentient enemy's want allows it. The 2024 book's own
 * knockout (1 HP, melee only) is not used: the brief says stable at 0 HP.
 */
export async function maybeKnockOut(sessionId, encounterSeq, enemy, characterId) {
  if (!(await fightRecord(sessionId, encounterSeq))) return null;
  const { want, sentient } = await effectiveWant(sessionId, encounterSeq, enemy.name);
  if (!sentient || want === 'kill' || want === 'flee') return null;
  await dbRun('UPDATE characters SET is_unconscious = 1, death_save_successes = 3, death_save_failures = 0 WHERE id = ? AND current_hp = 0 AND COALESCE(is_dead, 0) = 0', [characterId]);
  const { startStableRecovery } = await import('./healersKitService.js');
  await startStableRecovery({ kind: 'player', id: characterId, sessionId });
  const reason = `${enemy.name} wants ${WANT_TEXT[want]}`;
  await dbRun('UPDATE fight_records SET knockout_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify({ enemy: enemy.name, want, reason }), sessionId, encounterSeq]);
  return { knockedOut: true, want, reason };
}

/** Is anyone of the party still up (a companion or a summoned or called ally)? */
async function partyStillUp(sessionId, characterId) {
  const comp = await dbGet("SELECT 1 AS ok FROM companions WHERE recruited_by_character_id = ? AND status = 'active' AND COALESCE(companion_current_hp, 0) > 0 LIMIT 1", [characterId]);
  const ally = await dbGet("SELECT 1 AS ok FROM combat_allies WHERE session_id = ? AND status = 'active' AND current_hp > 0 LIMIT 1", [sessionId]);
  return !!(comp || ally);
}

async function takeCoin(characterId) {
  const pc = await dbGet('SELECT gold_gp, gold_sp, gold_cp FROM characters WHERE id = ?', [characterId]);
  const coin = { gp: pc?.gold_gp || 0, sp: pc?.gold_sp || 0, cp: pc?.gold_cp || 0 };
  await dbRun('UPDATE characters SET gold_gp = 0, gold_sp = 0, gold_cp = 0 WHERE id = ?', [characterId]);
  return coin;
}
const coinText = (c) => [c.gp && `${c.gp} gp`, c.sp && `${c.sp} sp`, c.cp && `${c.cp} cp`].filter(Boolean).join(', ') || 'nothing';

/** Put a beaten (or yielding) party through what the winners wanted. */
async function applyDefeat(sessionId, encounterSeq, characterId, outcome, group) {
  const rec = await fightRecord(sessionId, encounterSeq);
  if (outcome === 'robbed') {
    const coin = await takeCoin(characterId);
    return { line: `The ${group} take your coin (${coinText(coin)}) and leave you.`, detail: { coin } };
  }
  if (outcome === 'captured') {
    const place = await placeById(rec?.place_id);
    const captor = (await standingEnemies(sessionId, encounterSeq)).find((e) => groupOf(e.name) === group);
    const block = safeParse(captor?.stats_json, null);
    const passive = 10 + perceptionMod(block);
    await dbRun('UPDATE characters SET captive_json = ? WHERE id = ?',
      [JSON.stringify({ captors: group, place: place?.name || null, sessionId, escapeDc: passive, triedDay: null }), characterId]);
    return { line: `You are taken prisoner by the ${group}.`, detail: { captors: group } };
  }
  if (outcome === 'driven_off') {
    await moveToSafety(rec?.campaign_id);
    return { line: `The ${group} drive you off.`, detail: {} };
  }
  if (outcome === 'spared') return { line: `The ${group} spare you and let you go.`, detail: {} };
  return { line: '', detail: {} };
}

/**
 * The player character is down and nobody else stands: does this fight end in
 * something other than death? Returns { ending, line, detail } or null.
 */
export async function resolveDefeat(sessionId, encounterSeq, characterId) {
  const pc = await pcRow(characterId);
  if (!pc || pc.is_dead || pc.current_hp > 0 || await partyStillUp(sessionId, characterId)) return null;
  const standing = await standingEnemies(sessionId, encounterSeq);
  if (!standing.length || !(await fightRecord(sessionId, encounterSeq))) return null;
  const wants = [];
  for (const e of standing) wants.push({ group: groupOf(e.name), ...(await effectiveWant(sessionId, encounterSeq, e.name)) });
  if (wants.some((w) => w.want === 'kill')) return null; // someone still means to finish it
  const ko = safeParse((await fightRecord(sessionId, encounterSeq)).knockout_json, null);
  const lead = (ko && wants.find((w) => w.group === groupOf(ko.enemy))) || wants.find((w) => w.sentient && w.want !== 'flee') || wants[0];
  // A beast cannot rob, capture or bargain; one that wants out just goes.
  const ending = lead.want === 'flee' ? 'driven_off' : OUTCOME_OF_WANT[lead.want];
  const applied = await applyDefeat(sessionId, encounterSeq, characterId, ending, lead.group);
  return { ending, line: applied.line, detail: { group: lead.group, want: lead.want, knockout: ko?.reason || null, ...applied.detail } };
}

// ── The player's own choices ───────────────────────────────────────────────

function perceptionMod(block) {
  if (Number.isFinite(block?.skills?.perception)) return block.skills.perception;
  return block?.abilities ? abilityMod(block.abilities.wis) : 0;
}

/** The better of the named skills on this character's sheet. */
async function bestSkill(characterId, skills) {
  let best = null;
  for (const name of skills) {
    const m = await getPcCheckModifier(characterId, 'skill', name);
    if (m && (!best || m.modifier > best.modifier)) best = { name, modifier: m.modifier };
  }
  return best?.name || skills[0];
}

/** Ask the player for a skill check through the ordinary pending roll. */
async function ask(sessionId, characterId, skill, dc, intent) {
  const res = await requestPcRoll({ sessionId, characterId, kind: 'skill', name: skill, dc });
  if (!res?.success) return refuse(res?.reason || 'that check could not be asked for');
  const cfg = await readCfg(sessionId);
  const key = `intent-${intent.kind}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  cfg.pendingRoll = { ...cfg.pendingRoll, effectKey: key };
  cfg.pendingIntent = { ...intent, key, dc };
  await writeCfg(sessionId, cfg);
  return { success: true, asked: skill, lines: [], facts: [`[SYSTEM FACT: the player has chosen to ${intent.say}. The engine is asking for their ${skill} check; do not narrate its outcome.]`] };
}

/** Enemies able to give chase, with the engine's roll for each. */
function contest(enemies, modOf, reason) {
  return enemies.reduce((best, e) => {
    const die = rollD20(`${reason}: ${e.name}`);
    const total = die + modOf(e);
    return !best || total > best.total ? { name: e.name, die, total } : best;
  }, null);
}

async function canAct(sessionId, characterId, { inFight }) {
  const pc = await pcRow(characterId);
  if (!pc || pc.is_dead || pc.current_hp <= 0) return { reason: 'You cannot do that while you are down.' };
  const seq = await runningFight(sessionId);
  if (inFight && !seq) return { reason: 'No fight is running.' };
  if (!inFight && seq) return { reason: 'Not while a fight is running.' };
  if (inFight) {
    const st = await getTurnState(sessionId, seq);
    if (st?.currentTurn?.type !== 'player') return { reason: 'It is not your turn.' };
    const { pendingPlayerRolls } = await import('./combatLoopService.js');
    if ((await pendingPlayerRolls(sessionId)).length) return { reason: 'Settle the roll you have been asked for first.' };
  }
  return { pc, seq };
}

/** Run for it: the engine rolls the pursuit, the player rolls to get clear. */
export async function beginRun(sessionId, characterId) {
  const { reason, seq } = await canAct(sessionId, characterId, { inFight: true });
  if (reason) return refuse(reason);
  const standing = await standingEnemies(sessionId, seq);
  if (!standing.length) return refuse('There is nobody to run from.');
  const wants = [];
  for (const e of standing) wants.push((await effectiveWant(sessionId, seq, e.name)).want);
  if (wants.every((w) => w === 'drive_off' || w === 'flee')) {
    const ending = wants.includes('drive_off') ? 'driven_off' : 'escaped';
    const applied = ending === 'driven_off' ? await applyDefeat(sessionId, seq, characterId, 'driven_off', groupOf(standing[0].name)) : null;
    return { success: true, ending, lines: [`⚙ ${names(standing)} do not follow. ${applied?.line || 'You get away.'}`.trim()], facts: [`[SYSTEM FACT: the party left the fight and nobody gave chase.]`] };
  }
  const chase = contest(standing, (e) => Number(e.dex_mod) || 0, 'pursuit');
  const skill = await bestSkill(characterId, ['Athletics', 'Acrobatics']);
  return ask(sessionId, characterId, skill, chase.total + 1, { kind: 'run', say: 'run from the fight', encounterSeq: seq });
}

export async function beginHide(sessionId, characterId) {
  const { reason, seq } = await canAct(sessionId, characterId, { inFight: true });
  if (reason) return refuse(reason);
  const standing = await standingEnemies(sessionId, seq);
  const watch = contest(standing, (e) => perceptionMod(safeParse(e.stats_json, null)), 'perception');
  return ask(sessionId, characterId, 'Stealth', watch.total + 1, { kind: 'hide', say: 'break away and hide', encounterSeq: seq });
}

/** Spring an ambush on the enemies the party hid from. */
export async function beginAmbush(sessionId, characterId) {
  const { reason } = await canAct(sessionId, characterId, { inFight: false });
  if (reason) return refuse(reason);
  const ambush = (await readCfg(sessionId)).ambush;
  if (!ambush) return refuse('There is nobody to ambush.');
  const rows = await ambushRows(ambush);
  if (!rows.length) return refuse('There is nobody left to ambush.');
  const watch = contest(rows, (e) => perceptionMod(safeParse(e.stats_json, null)), 'perception');
  return ask(sessionId, characterId, 'Stealth', watch.total + 1, { kind: 'ambush', say: 'ambush the enemies they hid from' });
}
const ambushRows = async (ambush) => (await dbAll(`SELECT * FROM combat_enemies WHERE id IN (${ambush.enemyIds.map(() => '?').join(',')})`, ambush.enemyIds)).filter(isStanding);

/** Call for help: the engine rolls for each person who is really near. Once per fight. */
export async function callForHelp(sessionId, characterId) {
  const { reason, seq, pc } = await canAct(sessionId, characterId, { inFight: true });
  if (reason) return refuse(reason);
  const rec = await fightRecord(sessionId, seq);
  if (rec?.help_called) return refuse('You have already called for help in this fight.');
  await dbRun('UPDATE fight_records SET help_called = 1 WHERE session_id = ? AND encounter_seq = ?', [sessionId, seq]);
  const near = await whoIsNear(pc);
  if (!near.length) return { success: true, help: 'nobody', lines: ['⚙ You call for help. Nobody is near enough to hear.'], facts: ['[SYSTEM FACT: the player called for help and there is nobody near. Nobody comes.]'] };
  const came = [];
  for (const who of near) {
    if (rollD20(`help: ${who.name}`) < who.dc) continue;
    if (await joinAsHelper(sessionId, seq, characterId, who)) came.push(who.name);
  }
  const line = came.length ? `⚙ You call for help, and ${came.join(' and ')} ${came.length === 1 ? 'comes' : 'come'} to your aid.` : '⚙ You call for help. Nobody comes.';
  return { success: true, help: came.length ? 'arrived' : 'none', came, lines: [line], facts: [came.length ? `[SYSTEM FACT: ${came.join(', ')} answered the call and joined the fight on the party's side; you control them on their turns.]` : '[SYSTEM FACT: the player called for help and nobody came. Do not bring anyone in.]'] };
}

/** People the world has near this character: companions outside the fight, chapter people, the head of a faction present. */
export async function whoIsNear(pc) {
  const out = [];
  const add = (p) => { if (!out.some((o) => o.name.toLowerCase() === p.name.toLowerCase())) out.push(p); };
  const chapter = await currentChapter(pc.campaign_id);
  const place = await placeById(chapter?.current_place_id);
  if (chapter) {
    for (const p of await peopleInChapter(chapter.id)) {
      if (p.state !== 'alive' || !HELP_ROLES.includes(p.role)) continue;
      const here = Number(p.place_id) === Number(chapter.current_place_id);
      add({ name: p.name, npcId: p.npc_id, statBlock: p.stat_block, dc: here ? HELP_DC.here : HELP_DC.near, source: 'chapter' });
    }
  }
  const where = String(place?.name || pc.current_location || '').toLowerCase();
  if (where && pc.campaign_id) {
    const leaders = await dbAll(
      `SELECT f.influence_areas, n.id AS npc_id, n.name FROM factions f JOIN npcs n ON n.id = f.leader_npc_id
        WHERE f.campaign_id = ? AND f.status = 'active' AND COALESCE(n.lifecycle_status, 'alive') = 'alive'`, [pc.campaign_id]);
    for (const l of leaders) {
      if (safeParse(l.influence_areas, []).some((a) => String(a?.name ?? a).toLowerCase() === where)) add({ name: l.name, npcId: l.npc_id, statBlock: null, dc: HELP_DC.near, source: 'faction' });
    }
  }
  return out;
}

/** A helper fights with their own stat block, or the book's Commoner when they have none. */
async function joinAsHelper(sessionId, seq, characterId, who) {
  const block = monsterByKey(who.statBlock) || monsterByKey('commoner');
  const act = primaryActionFor(block);
  const { createFriendlyActor } = await import('./entityService.js');
  const { joinAlliesToFight } = await import('./allyCombatService.js');
  const made = await createFriendlyActor(sessionId, seq, {
    kind: 'helper', name: who.name, ownerKind: 'player', ownerId: characterId, maxHp: block.hp, ac: block.ac,
    attackBonus: act?.attackBonus ?? 0, damageDice: act?.damageDice ?? null, dexMod: abilityMod(block.abilities.dex),
    statsJson: block, expiresKind: 'dismissed',
  });
  if (!made?.success) return false;
  const actor = made.actor || (await dbGet('SELECT id, name, kind, dex_mod AS dexMod FROM combat_allies WHERE session_id = ? AND name = ? ORDER BY id DESC LIMIT 1', [sessionId, who.name]));
  return (await joinAlliesToFight(sessionId, seq, [actor])).joined.length > 0;
}

/** The player yields. The group that holds the field answers, by what it wants. */
export async function surrender(sessionId, characterId) {
  const { reason, seq } = await canAct(sessionId, characterId, { inFight: true });
  if (reason) return refuse(reason);
  const groups = {};
  for (const e of await standingEnemies(sessionId, seq)) (groups[groupOf(e.name)] ||= []).push(e);
  const judged = [];
  for (const [group, list] of Object.entries(groups)) judged.push({ group, count: list.length, ...(await effectiveWant(sessionId, seq, list[0].name)) });
  const lead = judged.filter((g) => g.sentient).sort((a, b) => b.count - a.count)[0];
  if (!lead) return { success: true, accepted: false, lines: ['⚙ You throw down your arms. They do not understand surrender, and come on.'], facts: ['[SYSTEM FACT: the player surrendered; these creatures cannot accept one. The fight goes on.]'] };
  if (lead.want === 'kill') return { success: true, accepted: false, lines: [`⚙ You surrender. The ${lead.group} will not have it.`], facts: [`[SYSTEM FACT: the player surrendered and the ${lead.group} refused: they want to kill. The fight goes on.]`] };
  if (lead.want === 'flee') {
    for (const e of await standingEnemies(sessionId, seq)) await setEnemyStatus(sessionId, seq, e.id, 'fled');
    return { success: true, accepted: true, ending: 'enemy_fled', lines: [`⚙ You surrender, and the ${lead.group} take the chance to run.`], facts: [`[SYSTEM FACT: the player surrendered and the ${lead.group} fled.]`] };
  }
  const outcome = OUTCOME_OF_WANT[lead.want];
  const applied = await applyDefeat(sessionId, seq, characterId, outcome, lead.group);
  return { success: true, accepted: true, ending: outcome === 'captured' ? 'surrendered_captured' : `surrendered_${outcome}`, detail: { group: lead.group, want: lead.want, ...applied.detail },
    lines: [`⚙ You surrender. ${applied.line}`], facts: [`[SYSTEM FACT: the player surrendered and the ${lead.group} accepted. ${applied.line}]`] };
}

// ── Captivity ──────────────────────────────────────────────────────────────

export async function captivity(characterId) {
  return safeParse((await dbGet('SELECT captive_json FROM characters WHERE id = ?', [characterId]))?.captive_json, null);
}

async function campaignDay(characterId) {
  const { getClock } = await import('./scheduleService.js');
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const c = await getClock(pc?.campaign_id ?? null, { characterId });
  return c.day ?? c.dayOfYear;
}

async function setFree(characterId) {
  await dbRun('UPDATE characters SET captive_json = NULL WHERE id = ?', [characterId]);
}

/** One try a day: the best of four skills against the captors' passive Perception. */
async function beginEscape(sessionId, characterId) {
  const held = await captivity(characterId);
  if (!held) return refuse('You are not a captive.');
  const { reason } = await canAct(sessionId, characterId, { inFight: false });
  if (reason) return refuse(reason);
  const day = await campaignDay(characterId);
  if (held.triedDay === day) return refuse('They are watching you closely now. Try again another day.');
  await dbRun('UPDATE characters SET captive_json = ? WHERE id = ?', [JSON.stringify({ ...held, triedDay: day }), characterId]);
  const skill = await bestSkill(characterId, ['Stealth', 'Sleight of Hand', 'Athletics', 'Acrobatics']);
  return ask(sessionId, characterId, skill, held.escapeDc, { kind: 'escape_captivity', say: 'escape their captors' });
}

/** Ransom: all the coin carried, or a living patron who pays it and is owed. */
async function payRansom(characterId) {
  const held = await captivity(characterId);
  if (!held) return refuse('You are not a captive.');
  const pc = await pcRow(characterId);
  if ((pc.gold_gp || 0) + (pc.gold_sp || 0) + (pc.gold_cp || 0) > 0) {
    const coin = await takeCoin(characterId);
    await setFree(characterId);
    return { success: true, freed: 'ransom', lines: [`⚙ The ${held.captors} take everything you carry (${coinText(coin)}) and let you go.`], facts: ['[SYSTEM FACT: the ransom is paid and the player is free.]'] };
  }
  const chapter = await currentChapter(pc.campaign_id);
  const patron = chapter ? (await peopleInChapter(chapter.id)).find((p) => p.role === 'patron' && p.state === 'alive') : null;
  if (!patron) return refuse('You have no coin, and nobody who would pay for you.');
  await setFree(characterId);
  const owed = await addLastingCost(characterId, { kind: 'debt', owedTo: patron.name, npcId: Number(patron.npc_id), reason: `${patron.name} paid your ransom` });
  return { success: true, freed: 'patron', lines: [`⚙ ${patron.name} pays for your release. ${owed}`], facts: [`[SYSTEM FACT: ${patron.name} paid the ransom; the player is free and in debt.]`] };
}

/** One declared intent. Returns { success, lines, facts, ending?, asked? }. */
export async function handleIntent(sessionId, characterId, intent) {
  if (!COMBAT_INTENTS.includes(intent)) return refuse('That is not something the engine can do.');
  const fn = {
    run: beginRun, hide: beginHide, ambush: beginAmbush, call_help: callForHelp, surrender,
    escape_captivity: beginEscape, pay_ransom: (_s, c) => payRansom(c),
  }[intent];
  return fn(sessionId, characterId);
}

/** Settle the player's reported check for an intent. Returns null when the roll is not one. */
export async function settleIntentRoll(sessionId, characterId, effectKey, outcome) {
  const cfg = await readCfg(sessionId);
  const intent = cfg.pendingIntent;
  if (!intent || intent.key !== effectKey) return null;
  delete cfg.pendingIntent;
  await writeCfg(sessionId, cfg);
  const won = outcome.outcome === 'success' || outcome.outcome === 'critical_success';
  if (intent.kind === 'run') {
    if (won) return { kind: 'run', success: true, ending: 'escaped', lines: ['⚙ You outrun them. You get away.'], facts: ['[SYSTEM FACT: the party outran its pursuers and escaped the fight.]'] };
    await exposeParty(sessionId, characterId, intent.encounterSeq);
    return { kind: 'run', success: false, lines: ['⚙ They run you down. Until the start of your next turn, attacks against your side have advantage.'], facts: ['[SYSTEM FACT: the escape failed. The fight goes on; the player has used their turn, and attacks against the party have advantage until the start of the player\'s next turn (the engine applies it). COMBAT_ESCAPE is refused until then.]'] };
  }
  if (intent.kind === 'hide') {
    if (!won) return { kind: 'hide', success: false, lines: ['⚙ They keep you in sight. The fight goes on.'], facts: ['[SYSTEM FACT: the player failed to slip away and is still in the fight; their turn is used.]'] };
    const ids = (await standingEnemies(sessionId, intent.encounterSeq)).map((e) => Number(e.id));
    const c = await readCfg(sessionId);
    c.ambush = { enemyIds: ids };
    await writeCfg(sessionId, c);
    return { kind: 'hide', success: true, ending: 'hidden', lines: ['⚙ You break away and hide. The fight is over, and they do not know where you are.'], facts: ['[SYSTEM FACT: the player slipped away and is hidden. The fight is over; the enemies are still about and have lost them.]'] };
  }
  if (intent.kind === 'ambush') {
    const c = await readCfg(sessionId);
    const rows = c.ambush ? await ambushRows(c.ambush) : [];
    delete c.ambush;
    if (won) c.ambushReady = { total: outcome.total };
    await writeCfg(sessionId, c);
    await startFightWith(sessionId, characterId, rows);
    return { kind: 'ambush', success: won, started: true, lines: [won ? '⚙ They never see you coming: your first attack has advantage.' : '⚙ They spot you. The fight is back on.'], facts: [won ? '[SYSTEM FACT: the ambush worked. A new fight has begun; the engine gives the player\'s first attack advantage.]' : '[SYSTEM FACT: the ambush was spotted. A new fight has begun on even terms.]'] };
  }
  if (intent.kind === 'escape_captivity') {
    if (!won) return { kind: intent.kind, success: false, lines: ['⚙ You are caught trying. They will watch you closely today.'], facts: ['[SYSTEM FACT: the escape from captivity failed; the player is still a captive.]'] };
    await setFree(characterId);
    return { kind: intent.kind, success: true, lines: ['⚙ You slip your captors and are free.'], facts: ['[SYSTEM FACT: the player escaped captivity and is free.]'] };
  }
  return null;
}

/** A failed run leaves the party exposed until the player's next turn starts. */
async function exposeParty(sessionId, characterId, encounterSeq) {
  const until = await untilFor(sessionId, encounterSeq, await ledgerKeyForPlayer(characterId));
  const order = (await getTurnState(sessionId, encounterSeq))?.turnOrder || [];
  for (const c of order.filter((x) => x.type !== 'enemy')) await setField(sessionId, encounterSeq, c.key, 'exposed', { until });
}

export async function isExposed(sessionId, characterId) {
  const seq = await runningFight(sessionId);
  if (!seq) return false;
  const { getEntry } = await import('./actionStateService.js');
  return !!(await getEntry(sessionId, seq, await ledgerKeyForPlayer(characterId))).exposed;
}

/** Combat start has reset the ledger by now: the ambusher's advantage goes on after initiative. */
export async function applyAmbushReady(sessionId, encounterSeq, key) {
  const cfg = await readCfg(sessionId);
  if (!cfg.ambushReady) return false;
  await setField(sessionId, encounterSeq, key, 'hidden', { total: cfg.ambushReady.total });
  delete cfg.ambushReady;
  await writeCfg(sessionId, cfg);
  return true;
}

/** Put existing enemies into a fight: a new one, or the running one (the mid-fight merge). */
async function startFightWith(sessionId, characterId, rows) {
  if (!rows.length) return null;
  const last = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS id FROM combat_enemies WHERE session_id = ?', [sessionId]))?.id || 0);
  const list = rows.map((e) => `${e.name} (HP ${e.current_hp}, AC ${e.armor_class}, ATK ${e.attack_bonus >= 0 ? '+' : ''}${e.attack_bonus}, DMG ${e.damage_dice}, DEX ${e.dex_mod})`).join(', ');
  await processResponseMarkers(`[COMBAT_START: Enemies="${list}"]`, { characterId, sessionId, engineStart: true });
  const made = await dbAll('SELECT id FROM combat_enemies WHERE session_id = ? AND id > ? ORDER BY id', [sessionId, last]);
  for (const [i, m] of made.entries()) {
    if (rows[i]) await dbRun('UPDATE combat_enemies SET max_hp = ?, stats_json = ? WHERE id = ?', [rows[i].max_hp, rows[i].stats_json, m.id]);
  }
  return made.length;
}

// ── Enemies that come back ─────────────────────────────────────────────────

/** Roll for each group that fled in this chapter: do they come back now? */
export async function rollRegroup(characterId) {
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  const chapter = await currentChapter(pc?.campaign_id);
  if (!chapter) return [];
  const away = await dbAll("SELECT * FROM fled_enemies WHERE chapter_id = ? AND character_id = ? AND status = 'away'", [chapter.id, characterId]);
  const back = [];
  for (const group of new Set(away.map((e) => groupOf(e.name)))) {
    if (rollD20(`regroup: ${group}`) < REGROUP_DC) continue;
    for (const e of away.filter((x) => groupOf(x.name) === group)) {
      await dbRun("UPDATE fled_enemies SET status = 'returning' WHERE enemy_id = ?", [e.enemy_id]);
      back.push(e.name);
    }
  }
  return back;
}

/** Bring returning enemies into play: into the running fight, or as a new one. */
export async function bringBackReturning(sessionId, characterId) {
  const pc = await pcRow(characterId);
  if (!pc || pc.is_dead || pc.current_hp <= 0 || pc.captive_json) return null;
  const chapter = await currentChapter(pc.campaign_id);
  if (!chapter) return null;
  const due = await dbAll("SELECT enemy_id FROM fled_enemies WHERE chapter_id = ? AND character_id = ? AND status = 'returning'", [chapter.id, characterId]);
  if (!due.length) return null;
  const running = await runningFight(sessionId);
  const rows = await dbAll(`SELECT * FROM combat_enemies WHERE id IN (${due.map(() => '?').join(',')})`, due.map((d) => d.enemy_id));
  for (const d of due) await dbRun("UPDATE fled_enemies SET status = 'returned' WHERE enemy_id = ?", [d.enemy_id]);
  const n = await startFightWith(sessionId, characterId, rows.filter((e) => e.current_hp > 0));
  if (!n) return null;
  return { names: rows.map((r) => r.name), joined: !!running,
    line: `⚙ ${names(rows)} ${rows.length === 1 ? 'is' : 'are'} back${running ? ' and join the fight' : ', and a new fight begins'}.`,
    fact: `[SYSTEM FACT: ${names(rows)}, who fled before, regrouped and came back${running ? ' into this fight' : ' looking for a fight: it has begun'}.]` };
}

// ── While a fight runs ─────────────────────────────────────────────────────

async function hpSnapshot(sessionId, encounterSeq, characterId) {
  const snap = {};
  const pc = await dbGet('SELECT current_hp, COALESCE(temp_hp, 0) AS t FROM characters WHERE id = ?', [characterId]);
  snap.pc = Number(pc?.current_hp || 0) + Number(pc?.t || 0);
  for (const c of await dbAll("SELECT id, COALESCE(companion_current_hp, 0) + COALESCE(companion_temp_hp, 0) AS hp FROM companions WHERE recruited_by_character_id = ? AND status = 'active'", [characterId])) snap[`c${c.id}`] = Number(c.hp);
  for (const a of await dbAll("SELECT id, current_hp + temp_hp AS hp FROM combat_allies WHERE session_id = ? AND status = 'active'", [sessionId])) snap[`a${a.id}`] = Number(a.hp);
  for (const e of await fullEnemies(sessionId, encounterSeq)) snap[`e${e.id}`] = Number(e.current_hp);
  return snap;
}

/** Both sides break off after STALEMATE_ROUNDS full rounds in which nobody on either side was hurt. */
async function checkStalemate(sessionId, encounterSeq, characterId, round) {
  const rec = await fightRecord(sessionId, encounterSeq);
  if (!rec || (await pcRow(characterId)).current_hp <= 0) return false;
  const was = safeParse(rec.quiet_json, {});
  const now = await hpSnapshot(sessionId, encounterSeq, characterId);
  const hurt = was.hp ? Object.entries(was.hp).some(([k, hp]) => now[k] !== undefined && now[k] < hp) : false;
  const quiet = hurt || was.round === undefined ? 0 : was.quiet + Math.max(0, round - was.round);
  await dbRun('UPDATE fight_records SET quiet_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify({ round, quiet, hp: now }), sessionId, encounterSeq]);
  return quiet >= STALEMATE_ROUNDS;
}

/** Enemies break when enough of them have died here (the place's own rule). */
async function checkPlaceMorale(sessionId, encounterSeq, rec) {
  const place = await placeById(rec?.place_id);
  if (!place?.flee_after_kills) return [];
  const rows = await fullEnemies(sessionId, encounterSeq);
  if (place.kills + rows.filter((e) => e.status === 'dead').length < place.flee_after_kills) return [];
  const standing = rows.filter(isStanding);
  for (const e of standing) await setEnemyStatus(sessionId, encounterSeq, e.id, 'fled');
  return standing.map((e) => e.name);
}

/** An alarm objective in this place runs out on its round. */
async function checkAlarms(sessionId, encounterSeq, rec, round) {
  if (!rec?.place_id || !rec.chapter_id) return [];
  const lines = [];
  for (const { quest, objective } of await openObjectives(rec.chapter_id)) {
    if (objective.kind !== 'alarm' || Number(objective.place) !== Number(rec.place_id) || round <= objective.deadlineRounds) continue;
    const standing = await standingEnemies(sessionId, encounterSeq);
    if (!standing.length) continue;
    await settleObjective({ campaign_id: rec.campaign_id }, quest, objective.id, 'lost');
    lines.push(`Objective lost: ${objective.description}`);
    const block = monsterByKey(objective.onLostBecomes);
    if (block) {
      const a = primaryActionFor(block);
      await dbRun('UPDATE combat_enemies SET max_hp = ?, current_hp = ?, armor_class = ?, attack_bonus = ?, damage_dice = ?, dex_mod = ?, stats_json = ? WHERE id = ?',
        [block.hp, block.hp, block.ac, a?.attackBonus ?? 0, a?.damageDice ?? '1d4', abilityMod(block.abilities.dex), JSON.stringify(block), standing[0].id]);
      lines.push(`${standing[0].name} is now a ${block.name}.`);
    }
  }
  return lines;
}

/**
 * Everything the engine checks while a fight runs, after the player's action and
 * after the NPC turns. Returns { ending, detail, lines, facts }; ending is set
 * when this fight is over.
 */
export async function checkRunningFight(sessionId, characterId) {
  const out = { ending: null, detail: {}, lines: [], facts: [] };
  const seq = await runningFight(sessionId);
  if (!seq) return out;
  const rec = await fightRecord(sessionId, seq);
  if (!rec) return out;
  const say = (line) => { out.lines.push(`⚙ ${line}`); out.facts.push(`[SYSTEM FACT: ${line}]`); };
  const round = (await getTurnState(sessionId, seq))?.round || 1;

  const broke = await checkPlaceMorale(sessionId, seq, rec);
  if (broke.length) say(`${broke.join(' and ')} ${broke.length === 1 ? 'breaks and flees' : 'break and flee'}.`);
  for (const line of await checkAlarms(sessionId, seq, rec, round)) say(line);

  const saved = await takeSavedEnding(sessionId, seq);
  if (saved) {
    out.ending = 'saved';
    out.detail = saved;
    say(`${saved.savior.name} gets you out of the fight alive. It leaves a lasting ${saved.cost}.`);
    return out;
  }
  if ((await pcRow(characterId))?.is_dead && !(await partyStillUp(sessionId, characterId))) {
    out.ending = 'death';
    return out;
  }
  const defeat = await resolveDefeat(sessionId, seq, characterId);
  if (defeat) {
    out.ending = defeat.ending;
    out.detail = defeat.detail;
    say(`${defeat.detail.knockout ? `You were knocked out: ${defeat.detail.knockout}. ` : ''}${defeat.line}`);
    return out;
  }
  if (await checkStalemate(sessionId, seq, characterId, round)) {
    out.ending = 'stalemate';
    say('Neither side can finish it. Both break off.');
  }
  return out;
}

// ── The end of a fight ─────────────────────────────────────────────────────

function endingFromEnemies(rows) {
  const has = (s) => rows.some((e) => e.status === s);
  if (rows.some(isStanding)) return 'ended';
  if (has('settled')) return 'settled';
  if (has('surrendered')) return 'enemy_surrendered';
  if (has('fled')) return 'enemy_fled';
  return 'won';
}

/** How an ending reads in the fight's record line. */
export const ENDING_TEXT = {
  escaped: 'the party escaped', hidden: 'the party slipped away and hid', driven_off: 'the party was driven off',
  spared: 'the party was spared and released', robbed: 'the party was robbed and left', captured: 'the player was taken prisoner',
  surrendered_captured: 'the player surrendered and was taken prisoner', surrendered_robbed: 'the player surrendered and was robbed',
  surrendered_driven_off: 'the player surrendered and was driven off', surrendered_spared: 'the player surrendered and was let go',
  stalemate: 'both sides broke off', saved: 'the player was saved from death', death: 'the player character died',
};

/**
 * Record how a fight ended, once, and let it act on the chapter: waves, kills,
 * objectives, people, and who may come back.
 */
export async function finishFight(sessionId, encounterSeq, { ending = null, detail = null } = {}) {
  const rec = await fightRecord(sessionId, encounterSeq);
  if (!rec || rec.ending) return { ending: rec?.ending || null, lines: [] };
  const rows = await fullEnemies(sessionId, encounterSeq);
  const pc = await pcRow(rec.character_id);
  const how = pc?.is_dead ? 'death' : (ending || endingFromEnemies(rows));
  await dbRun('UPDATE fight_records SET ending = ?, detail_json = ? WHERE session_id = ? AND encounter_seq = ?', [how, detail ? JSON.stringify(detail) : null, sessionId, encounterSeq]);
  await dbRun("UPDATE combat_allies SET status = 'dismissed' WHERE session_id = ? AND kind = 'helper'", [sessionId]);
  const { endMinuteStates } = await import('./speciesTraitService.js');
  await endMinuteStates(sessionId);
  const lines = [];
  if (!rec.chapter_id) return { ending: how, lines };
  for (const e of rows) {
    if (e.status === 'fled' && e.current_hp > 0) {
      await dbRun('INSERT OR IGNORE INTO fled_enemies (enemy_id, character_id, chapter_id, name, current_hp) VALUES (?, ?, ?, ?, ?)', [e.id, rec.character_id, rec.chapter_id, e.name, e.current_hp]);
      await markPersonFled(rec.chapter_id, e.name);
    }
    if (e.status === 'dead') await markPersonDead(rec.chapter_id, e.name);
  }
  // Getting away from a chapter's fight means being out of the place it was in.
  if (['escaped', 'saved'].includes(how)) await moveToSafety(rec.campaign_id);
  const place = await placeById(rec.place_id);
  if (place) {
    const left = rows.some(isStanding);
    const res = await recordPlaceFight(place, { kills: rows.filter((e) => e.status === 'dead').length, waveDone: !left });
    if (res.cleared && !place.cleared) lines.push(`${place.name} is clear.`);
    else if (!left && res.wavesLeft > 0) lines.push(`More are coming at ${place.name}.`);
    lines.push(...await settlePlaceObjectives(rec, rows, left, pc));
  }
  lines.push(...(await evaluateChapter(rec.campaign_id)).lines);
  return { ending: how, lines };
}

/** Objectives are judged apart from the fight: it can be won and the objective lost. */
async function settlePlaceObjectives(rec, rows, left, pc) {
  const lines = [];
  const people = await peopleInChapter(rec.chapter_id);
  const inventory = safeParse(pc?.inventory, []);
  for (const { quest, objective } of await openObjectives(rec.chapter_id)) {
    if (Number(objective.place) !== Number(rec.place_id)) continue;
    let state = null;
    if (objective.kind === 'alarm') state = left ? 'lost' : 'achieved';
    else if (objective.kind === 'person') {
      const dead = people.find((p) => p.id === objective.person)?.state === 'dead';
      state = dead || left ? 'lost' : 'achieved';
    } else if (objective.kind === 'item') {
      const held = inventory.some((i) => String(i?.name ?? i).toLowerCase() === String(objective.item).toLowerCase());
      // Carried off by whoever got away, or left with whoever still holds the place.
      state = held ? 'achieved' : (left || rows.some((e) => e.status === 'fled')) ? 'lost' : null;
    }
    if (!state) continue;
    await settleObjective({ campaign_id: rec.campaign_id }, quest, objective.id, state);
    lines.push(`Objective ${state}: ${objective.description}`);
  }
  return lines;
}

/** For the route: the DM wrote COMBAT_ESCAPE. In a row-built campaign the dice decide it. */
export async function gateCombatEscape(sessionId, characterId) {
  if (await isExposed(sessionId, characterId)) return { reason: 'the party just failed to get away; the fight goes on' };
  const cfg = await readCfg(sessionId);
  if (cfg.pendingIntent && cfg.pendingRoll?.effectKey === cfg.pendingIntent.key) return { reason: 'the engine is asking the player to roll for it' };
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [characterId]);
  if (!(await isRowBuilt(pc?.campaign_id))) return null;
  const run = await beginRun(sessionId, characterId);
  if (run.ending) return { ending: run.ending };
  return { reason: run.asked ? 'the engine is asking the player to roll to get away' : run.reason };
}

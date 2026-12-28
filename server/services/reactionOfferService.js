/**
 * Reaction offers — mechanical-reactions, PM decision 2026-11-25 (Muse):
 * "Pause and ask — when a reaction trigger fires for the player character,
 * pause the enemy turn and ask the player to use it or pass, only when the
 * reaction is actually available (reaction unused, spell known and slot
 * available). The DM no longer spends the player's reaction unasked."
 *
 * One pending offer at a time, on session_config.pendingReactionOffer:
 *   hit            — an enemy attack HIT the player; damage waits. Every
 *                    answer they hold is offered at once, with the attack's
 *                    real total (hitReactionService); an answer with a die
 *                    in it then waits for that die.
 *   harm           — the damage landed, and could be answered.
 *   counterspell   — an enemy is casting; the spell waits (its slot and
 *                    action are already spent, as the cast is under way).
 *                    The player is not told which spell: a free Arcana roll,
 *                    DC 15 + its level, places it (Q11, Q12, Q30).
 *   replay         — the DM wrote a player reaction during an NPC turn
 *                    (opportunity attack, readied action firing, a damage-
 *                    answer spell, Bend Luck, Flash of Genius): the marker
 *                    is held and runs only if the player says yes.
 * The player answers with their next message ("Shield" / "counter" /
 * "yes" / "pass"); the route resolves the offer, then the enemy turn
 * resumes where it paused (the paused combatant does not act twice).
 * Markers the same NPC wrote after the paused one (a second multiattack
 * swing, a second cast) queue on the offer and replay after it resolves.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { isPlayerRef } from '../utils/playerName.js';
import { subclassSpellsForActor } from './subclassService.js';
import { answersToHit, answersToHarm, chosen, effectOf, harmQuestion, hitQuestion, payFor } from './hitReactionService.js';

async function readCfg(sessionId) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  return safeParse(row?.session_config, {}) || {};
}
async function writeCfg(sessionId, cfg) {
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

export async function getOffer(sessionId) {
  try { return (await readCfg(sessionId)).pendingReactionOffer || null; } catch { return null; }
}
export async function clearOffer(sessionId) {
  const cfg = await readCfg(sessionId);
  delete cfg.pendingReactionOffer;
  await writeCfg(sessionId, cfg);
}
async function setOffer(sessionId, offer) {
  const cfg = await readCfg(sessionId);
  if (cfg.pendingReactionOffer) return false; // one question at a time
  cfg.pendingReactionOffer = offer;
  await writeCfg(sessionId, cfg);
  return true;
}

/** A marker the paused NPC wrote after the held one: replays later. */
export async function queueBehindOffer(sessionId, marker) {
  const cfg = await readCfg(sessionId);
  if (!cfg.pendingReactionOffer) return false;
  cfg.pendingReactionOffer.queue = [...(cfg.pendingReactionOffer.queue || []), marker];
  await writeCfg(sessionId, cfg);
  return true;
}

/** Combatants whose turn already ran before a pause (the loop skips them on resume). */
export async function takeResumeActed(sessionId) {
  const cfg = await readCfg(sessionId);
  const names = Array.isArray(cfg.reactionResumeActed) ? cfg.reactionResumeActed : [];
  if (names.length) { delete cfg.reactionResumeActed; await writeCfg(sessionId, cfg); }
  return names;
}
async function addResumeActed(sessionId, name) {
  if (!name) return;
  const cfg = await readCfg(sessionId);
  const names = Array.isArray(cfg.reactionResumeActed) ? cfg.reactionResumeActed : [];
  if (!names.includes(name)) names.push(name);
  cfg.reactionResumeActed = names;
  await writeCfg(sessionId, cfg);
}

/** Rebuild a marker string from a handler's parsed fields (for the queue). */
export function rebuildMarker(key, parsed) {
  const fields = Object.entries(parsed || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, "'")}"`);
  return `[${key}${fields.length ? `: ${fields.join(' ')}` : ''}]`;
}

// ---------------------------------------------------------------------------
// Availability: reaction unused, conscious, able to act, spell known, slot left
// ---------------------------------------------------------------------------

function listHas(json, spell) {
  const arr = safeParse(json, []);
  const want = String(spell).toLowerCase();
  return (Array.isArray(arr) ? arr : []).some((e) => String(typeof e === 'string' ? e : (e?.name || '')).toLowerCase() === want);
}

/** The player's turn-order name and whether their reaction is free. */
export async function playerReactionState(sessionId, encounterSeq, characterId) {
  const { getTurnState } = await import('./combatTurnService.js');
  const st = await getTurnState(sessionId, encounterSeq).catch(() => null);
  if (!st) return { ok: false, reason: 'no turn order' };
  const { ledgerKeyForPlayer } = await import('./turnLedgerService.js');
  const key = await ledgerKeyForPlayer(characterId);
  const entry = (st.turnOrder || []).find((e) => e && e.key === key);
  const row = await dbGet('SELECT name, current_hp FROM characters WHERE id = ?', [characterId]);
  const name = entry?.name || row?.name || 'Player';
  if (!(Number(row?.current_hp) > 0)) return { ok: false, reason: 'the player is down' };
  const { hasIncapacitatingCondition } = await import('./conditionService.js');
  if (await hasIncapacitatingCondition('player', characterId)) return { ok: false, reason: 'the player is incapacitated' };
  const { hasReactionAvailable } = await import('./reactionService.js');
  if (!(await hasReactionAvailable(sessionId, encounterSeq, name))) return { ok: false, reason: 'reaction already used' };
  return { ok: true, name, key, currentTurn: st.currentTurn?.name || null };
}

/** The spell is known/prepared and a slot of at least minLevel is left. */
export async function playerSpellReady(characterId, spell, minLevel = 1) {
  const row = await dbGet('SELECT known_spells, prepared_spells, class, subclass, level, class_levels, subclass_choices_json FROM characters WHERE id = ?', [characterId]);
  const { featKnowsSpell, featFreeCast } = await import('./magicFeatService.js');
  if (!row || !(listHas(row.known_spells, spell) || listHas(row.prepared_spells, spell) || listHas(JSON.stringify(row ? subclassSpellsForActor(row, row.subclass_choices_json) : []), spell) || await featKnowsSpell('player', characterId, spell))) return { ok: false, reason: `${spell} is not known` };
  // Never offer a reaction spell the player cannot supply the components of.
  const { checkSpellComponents } = await import('./spellComponentService.js');
  const base = Math.max(1, minLevel);
  const parts = await checkSpellComponents(characterId, spell, { level: base });
  if (!parts.ok) return { ok: false, reason: parts.reason };
  // A feat's own cast: at will always, a counted one only when the slots are gone.
  const own = await featFreeCast('player', characterId, spell, base, { slotsLeft: 0, peek: true });
  if (own.free && own.max == null) return { ok: true, level: base, free: true };
  const { peekSpellSlot } = await import('./spellCastService.js');
  for (let lvl = Math.max(1, minLevel); lvl <= 9; lvl++) {
    const p = await peekSpellSlot(characterId, null, true, null, lvl).catch(() => null);
    if (p?.ok && p.slotsMax > 0) return { ok: true, level: lvl };
  }
  if (own.free) return { ok: true, level: base, free: true };
  return { ok: false, reason: `no spell slot of level ${minLevel}+ left` };
}

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

export function offerPrompt(o) {
  if (o.kind === 'hit') {
    if (o.die) return `🎲 Roll ${o.die.dice} for ${o.die.name} and send what it shows.`;
    return `⚡ Reaction: ${hitQuestion(o.held, o.options)}`;
  }
  if (o.kind === 'harm') return `⚡ Reaction: ${harmQuestion(o.held, o.options)}`;
  if (o.kind === 'counterspell') {
    const cost = `Counterspell would take ${o.free ? '' : `a level ${o.level} slot and `}your reaction.`;
    if (o.placed === undefined) return `⚡ Reaction: ${o.enemyName} is casting something, and you do not know what yet. You may roll for Arcana first, free, to place the spell: send two d20s (the higher counts if it is a spell you know yourself, otherwise the first). ${cost} Reply "counter" or "pass".`;
    return `⚡ Reaction: ${o.placed ? `You know those words: ${o.enemyName} is casting ${o.spell}.` : `You cannot place the spell ${o.enemyName} is casting.`} ${cost} Reply "counter" or "pass".`;
  }
  return `⚡ Reaction: ${o.label}. Use your reaction? Reply "yes" or "pass".`;
}

/** 'accept' | 'pass' | a chosen option | { d20 } | { rolled } | null (not an answer — the offer stays open). */
export function parseOfferAnswer(text, offer) {
  const number = String(text || '').trim().match(/^\d{1,3}$/) ? Number(String(text).trim()) : null;
  if (offer?.kind === 'hit' && offer.die) {
    const [n, sides] = offer.die.dice.split('d').map(Number);
    return number != null && number >= n && number <= n * sides ? { rolled: number } : null;
  }
  if (offer?.kind === 'counterspell') {
    // One or two d20s: knowing the spell yourself is advantage on recognising it (Zach 2026-12-24).
    const dice = String(text || '').trim().match(/^(\d{1,2})(?:\s*(?:and|,|&|\+)?\s+(\d{1,2}))?$/)?.slice(1).filter((d) => d != null).map(Number);
    if (dice) return offer.placed === undefined && dice.every((d) => d >= 1 && d <= 20) ? { d20: dice[0], ...(dice.length > 1 ? { second: dice[1] } : {}) } : null;
    if (number != null) return null;
  }
  if (offer?.options) return chosen(text, offer.options);
  const t = String(text || '').toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || !offer) return null;
  // Only a short reply is an answer; a longer message (a question, a plan)
  // leaves the offer open and is asked again.
  if (t.split(' ').length > 8) return null;
  if (/\b(pass|no|nope|skip|decline|don't|dont|hold off|let it)\b/.test(t)) return 'pass';
  if (/\b(yes|yeah|yep|y|use it|do it|cast|take it|shield|counter|counterspell|attack|fire|go)\b/.test(t)) return 'accept';
  return null;
}

async function offerBlow(kind, find, sessionId, encounterSeq, held) {
  const sess = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  const characterId = held.target?.id;
  if (!sess || Number(sess.character_id) !== Number(characterId)) return null;
  if (await getOffer(sessionId)) return null;
  const rx = await playerReactionState(sessionId, encounterSeq, characterId);
  // A familiar's reaction is its own: it can answer when the player's is spent.
  const options = (await find(sessionId, encounterSeq, characterId, held)).filter((o) => rx.ok || o.reactor);
  if (!options.length) return null;
  const offer = { kind, encounterSeq, characterId, held, options, turnOf: rx.currentTurn || null, queue: [] };
  if (!(await setOffer(sessionId, offer))) return null;
  return { ...offer, prompt: offerPrompt(offer) };
}
/** An enemy attack hit the player: hold it while they decide. */
export const maybeOfferHit = (sessionId, encounterSeq, held) => offerBlow('hit', answersToHit, sessionId, encounterSeq, held);
/** The blow has landed: a rebuke or a blow back, if they hold one. */
export const maybeOfferHarm = (sessionId, encounterSeq, held) => offerBlow('harm', answersToHarm, sessionId, encounterSeq, held);

/** An enemy is casting: hold the spell for Counterspell when available. */
export async function maybeOfferCounterspell(sessionId, encounterSeq, characterId, data) {
  if (await getOffer(sessionId)) return null;
  const rx = await playerReactionState(sessionId, encounterSeq, characterId);
  if (!rx.ok) return null;
  const sp = await playerSpellReady(characterId, 'Counterspell', 3);
  if (!sp.ok) return null;
  const offer = { kind: 'counterspell', encounterSeq, characterId, level: sp.level, ...(sp.free ? { free: true } : {}), turnOf: rx.currentTurn, queue: [], ...data };
  if (!(await setOffer(sessionId, offer))) return null;
  return { ...offer, prompt: offerPrompt(offer) };
}

// ---------------------------------------------------------------------------
// The DM wrote a player reaction during an NPC turn: hold it as a question
// ---------------------------------------------------------------------------

const MARKER_RE = /\[(SPELL_CAST|OPPORTUNITY_ATTACK|ATTACK|DODGE|DISENGAGE|HIDE|HELP|BEND_LUCK|ARTIFICER_FLASH)\s*:([^\]]*)\]/gi;
function fieldsOf(body) {
  const out = {};
  const re = /(\w+)\s*=\s*(?:"([^"]*)"|([^\s\]]+))/g;
  let m;
  while ((m = re.exec(body))) out[m[1]] = m[2] !== undefined ? m[2] : m[3];
  return out;
}
const truthy = (v) => /^(true|yes|1)$/i.test(String(v || '').trim());

/** An enemy is slipping out of the player's reach: ask, when they can answer it. */
export async function offerOpportunity(sessionId, encounterSeq, characterId, enemyName) {
  if (await getOffer(sessionId)) return false;
  const rx = await playerReactionState(sessionId, encounterSeq, characterId);
  if (!rx.ok || rx.currentTurn === rx.name) return false;
  return setOffer(sessionId, { kind: 'replay', encounterSeq, characterId, marker: `[OPPORTUNITY_ATTACK: Attacker="Player" Target="${enemyName}"]`, label: `${enemyName} is leaving your reach: take an opportunity attack`, turnOf: rx.currentTurn, queue: [] });
}

/** Classify one marker: null (not a player reaction) or { drop|offer }. */
async function classify(key, f, pc) {
  const isPc = (v) => v === undefined || v === '' || isPlayerRef(String(v), pc?.name, pc?.nickname);
  const { isReactionOnlySpell } = await import('./enemySpellService.js');
  const K = key.toUpperCase();
  if (K === 'SPELL_CAST') {
    if (!isPc(f.Caster)) return null;
    const ready = truthy(f.Ready);
    const reaction = truthy(f.Reaction) || isReactionOnlySpell(f.Spell);
    if (!ready && !reaction) return null;
    const spell = String(f.Spell || '').trim();
    if (!ready && /^(shield|counterspell)$/i.test(spell)) return { drop: `the engine itself asks the player about ${spell} when its trigger happens` };
    return { offer: { label: ready ? `your readied ${spell} can be released now` : `cast ${spell} now`, spell: ready ? null : spell } };
  }
  if (K === 'OPPORTUNITY_ATTACK') {
    if (!isPc(f.Attacker)) return null;
    return { offer: { label: `${f.Target || 'an enemy'} is leaving your reach: take an opportunity attack` } };
  }
  if (K === 'ATTACK') {
    if (!truthy(f.Ready) || !isPc(f.Attacker)) return null;
    return { offer: { label: `your readied attack on ${f.Target || 'the target'} triggers` } };
  }
  if (['DODGE', 'DISENGAGE', 'HIDE'].includes(K)) {
    if (!truthy(f.Ready) || !isPc(f.Target)) return null;
    return { offer: { label: `your readied ${K.toLowerCase()} triggers` } };
  }
  if (K === 'HELP') {
    if (!truthy(f.Ready) || !isPc(f.Helper)) return null;
    return { offer: { label: 'your readied Help triggers' } };
  }
  if (K === 'BEND_LUCK') {
    if (!isPc(f.Target)) return null;
    return { offer: { label: `use Bend Luck (a ${f.Direction || ''} on the ${f.Roll || 'roll'})`.replace(/\s+/g, ' ') } };
  }
  if (K === 'ARTIFICER_FLASH') {
    if (!isPc(f.Target)) return null;
    return { offer: { label: 'use Flash of Genius on that failed roll' } };
  }
  return null;
}

/**
 * NPC-turn dispatch filter: remove every player reaction the DM wrote in
 * an NPC's reply. The first available one becomes the pending offer (its
 * exact marker replays on "yes"); the rest are dropped with a DM note.
 * Returns { text, notes: [], offered: offer|null }.
 */
export async function extractPlayerReactions(sessionId, encounterSeq, characterId, text) {
  const notes = [];
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [characterId]);
  let offered = null;
  const src = String(text || '');
  const found = [];
  let m;
  MARKER_RE.lastIndex = 0;
  while ((m = MARKER_RE.exec(src))) found.push({ raw: m[0], key: m[1], fields: fieldsOf(m[2]) });
  let out = src;
  for (const fm of found) {
    const c = await classify(fm.key, fm.fields, pc);
    if (!c) continue;
    out = out.replace(fm.raw, '');
    if (c.drop) { notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${fm.raw} was not run: ${c.drop}. Never spend the player's reaction for them.`); continue; }
    if (offered || (await getOffer(sessionId))) { notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${fm.raw} was not run: the player is already being asked about a reaction. Never spend the player's reaction for them.`); continue; }
    const rx = await playerReactionState(sessionId, encounterSeq, characterId);
    if (!rx.ok) { notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${fm.raw} was not run: ${rx.reason}.`); continue; }
    if (c.offer.spell) {
      const { lookupSpell } = await import('../data/spellCatalog.js');
      const sp = await playerSpellReady(characterId, c.offer.spell, lookupSpell(c.offer.spell)?.level || 1);
      if (!sp.ok) { notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${fm.raw} was not run: ${sp.reason}.`); continue; }
    }
    const offer = { kind: 'replay', encounterSeq, characterId, marker: fm.raw, label: c.offer.label, turnOf: rx.currentTurn, queue: [] };
    if (await setOffer(sessionId, offer)) {
      offered = { ...offer, prompt: offerPrompt(offer) };
      notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The player is being asked whether to use their reaction (${c.offer.label}). Do not narrate it as happening; the engine runs it only if the player says yes.`);
    }
  }
  return { text: out, notes, offered };
}

// ---------------------------------------------------------------------------
// Resolution (the player's answer)
// ---------------------------------------------------------------------------

/**
 * Resolve the pending offer. Returns
 *   { lines: [what the player reads], facts: [binding DM facts],
 *     results: [{schemaKey, ok, result}] (engine results, for the route's
 *     own result-line formatting), replay: marker text to dispatch next
 *     (the accepted marker for a replay offer, then the queue) }.
 */
export async function resolveOffer(sessionId, answer) {
  const offer = await getOffer(sessionId);
  if (!offer) return null;
  if (answer === 'accept' && offer.options) answer = offer.options[0];
  // The free Arcana roll: it costs nothing, and the question stands.
  if (offer.kind === 'counterspell' && answer?.d20) {
    const { getPcCheckModifier } = await import('./rollRequestService.js');
    const { lookupSpell } = await import('../data/spellCatalog.js');
    const m = (await getPcCheckModifier(offer.characterId, 'skill', 'Arcana'))?.modifier || 0;
    const { d20Penalty } = await import('./conditionService.js');
    const row = await dbGet('SELECT active_conditions FROM characters WHERE id = ?', [offer.characterId]);
    const worn = d20Penalty(safeParse(row?.active_conditions, []) || []);
    const known = await dbGet('SELECT known_spells, prepared_spells, class, subclass, level, class_levels, subclass_choices_json FROM characters WHERE id = ?', [offer.characterId]);
    const mine = [known?.known_spells, known?.prepared_spells, JSON.stringify(known ? subclassSpellsForActor(known, known.subclass_choices_json) : [])].some((l) => listHas(l, offer.spell));
    const die = mine ? Math.max(answer.d20, answer.second || 0) : answer.d20;
    const placed = die + m - Math.abs(Number(worn) || 0) >= 15 + (Number(lookupSpell(offer.spell)?.level) || 0);
    const cfg = await readCfg(sessionId);
    cfg.pendingReactionOffer = { ...offer, placed };
    await writeCfg(sessionId, cfg);
    return { offer, lines: [], facts: [], results: [], replay: '', stillAsking: true };
  }
  // An answer with a die in it: the player rolls that first.
  if (offer.kind === 'hit' && answer?.dice && !offer.die) {
    const cfg = await readCfg(sessionId);
    cfg.pendingReactionOffer = { ...offer, die: answer };
    await writeCfg(sessionId, cfg);
    return { offer, lines: [], facts: [], results: [], replay: '', stillAsking: true };
  }
  await clearOffer(sessionId);
  await addResumeActed(sessionId, offer.turnOf);
  const lines = [];
  const facts = [];
  const results = [];
  const replay = [];
  const accept = answer === 'accept';
  const seq = offer.encounterSeq;
  const characterId = offer.characterId;

  if (offer.kind === 'hit' || offer.kind === 'harm') {
    const option = answer?.rolled != null ? offer.die : (answer && typeof answer === 'object' ? answer : null);
    let effect = {};
    if (option) {
      const rx = option.reactor ? { ok: true, name: option.reactor } : await playerReactionState(sessionId, seq, characterId);
      const paid = rx.ok && !option.marker ? await payFor(characterId, option) : { ok: rx.ok, reason: rx.reason };
      if (!paid.ok) lines.push(`${option.name} fails you: ${paid.reason}.`);
      else if (option.marker) {
        // The spell or the blow pays for itself, reaction included.
        if (option.use) await payFor(characterId, { use: option.use, name: option.name });
        replay.push(option.marker);
      } else {
        const { useReaction } = await import('./reactionService.js');
        await useReaction(sessionId, seq, rx.name);
        effect = effectOf(option, answer?.rolled ?? null);
        if (option.shield) await (await import('./enemySpellService.js')).setShield(sessionId, seq, rx.key);
        if (effect.tempHp > 0) await (await import('./characterHpService.js')).gainTempHp(characterId, effect.tempHp);
        const S = option.charm || option.harvest ? await import('./arcanaSubclassService.js') : null;
        const own = option.charm ? await S.turnTheBlow(sessionId, seq, characterId, offer.held, { ...option.charm, said: option.said }) : option.harvest ? await S.harvest(sessionId, characterId, option.harvest) : null;
        if (own) { effect = own.effect || effect; lines.push(own.line); if (own.fact) facts.push(own.fact); }
        else lines.push(option.shield ? 'A shimmer of force snaps up in front of you: Shield, until your next turn.' : `${option.name}!`);
        if (!own) facts.push(`[REACTION — system fact: the player answered the blow with ${option.name}${option.shield ? ', which lasts until the start of their next turn' : ''}. The engine has already counted it in the result that follows; tell it as part of that blow.]`);
      }
    }
    if (offer.kind === 'hit') {
      const ecs = await import('./enemyCombatService.js');
      const landed = await ecs.resumeHeldEnemyAttack(sessionId, seq, offer.held, effect);
      results.push({ schemaKey: 'ENEMY_ATTACK', ok: true, parsed: { Enemy: offer.held.enemyName }, result: landed });
    }
  } else if (offer.kind === 'counterspell') {
    const ess = await import('./enemySpellService.js');
    const { findActiveEnemy } = await import('./enemyCombatService.js');
    const enemy = await findActiveEnemy(sessionId, seq, offer.enemyName);
    let countered = false;
    if (accept && enemy) {
      const rx = await playerReactionState(sessionId, seq, characterId);
      const { payReady } = await import('./magicFeatService.js');
      const spent = { ok: rx.ok && await payReady(characterId, 'Counterspell', offer) };
      if (rx.ok && spent.ok) {
        const { useReaction } = await import('./reactionService.js');
        await useReaction(sessionId, seq, rx.name);
        const row = await dbGet('SELECT ability_scores, level, class, subclass FROM characters WHERE id = ?', [characterId]);
        const dc = ess.partySpellProfile('player', row)?.saveDc ?? null;
        const save = dc == null ? { success: true } : await ess.rollEnemySave(sessionId, seq, enemy, 'con', dc, offer.spell, { magical: true });
        if (!save.success) {
          countered = true;
          const { restoreEnemySlot } = await import('./enemyEconomyService.js');
          await restoreEnemySlot(enemy.id, offer.castLevel ?? 0);
          lines.push(`Your Counterspell tears the magic apart: ${offer.enemyName}'s ${offer.placed ? offer.spell : 'spell'} comes to nothing.`);
          facts.push(`[COUNTERSPELL — system fact: the player countered ${offer.enemyName}'s ${offer.spell}. It has NO effect at all; ${offer.enemyName}'s action is wasted and its slot is not expended. Narrate the spell unravelling.]`);
        } else {
          lines.push(`Your Counterspell strains against it, and ${offer.enemyName} pushes through: ${offer.spell} goes off.`);
          facts.push(`[COUNTERSPELL — system fact: the player's Counterspell failed: ${offer.enemyName} made the Constitution save and ${offer.spell} takes effect as the engine resolved it.]`);
        }
      } else {
        lines.push(`Your Counterspell fails you: ${rx.ok ? 'no spell slot left' : rx.reason}.`);
      }
    }
    if (!countered && enemy) {
      const resolved = await ess.resolveEnemyCast(sessionId, seq, enemy, offer.enemyKey, offer.spell, offer.castLevel, offer.resolveOpts || {});
      results.push({ schemaKey: 'ENEMY_CAST', ok: true, parsed: { Enemy: offer.enemyName }, result: { ...resolved, enemy: offer.enemyName, spell: offer.spell } });
      if (!accept) lines.push(`You let it come: ${offer.spell}.`);
    }
  } else if (offer.kind === 'replay') {
    if (accept) replay.push(offer.marker);
    else lines.push('You let the moment pass.');
  }
  replay.push(...(offer.queue || []));
  return { offer, lines, facts, results, replay: replay.join(' ') };
}

export default {
  getOffer, clearOffer, queueBehindOffer, takeResumeActed, rebuildMarker,
  playerReactionState, playerSpellReady, offerPrompt, parseOfferAnswer,
  maybeOfferHit, maybeOfferHarm, maybeOfferCounterspell, extractPlayerReactions, resolveOffer,
};

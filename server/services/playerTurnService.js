/**
 * The player's turn belongs to the player (Q6, Q7; combat-systems-review,
 * 2026-12-23).
 *
 * It stays theirs after every result, until they end it, nothing is left to
 * spend, or they cannot act. What they declare is what they mean to do, never a
 * lock. Something that cannot be done is said plainly, before anything is
 * spent, and they choose again.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { currentSlotKey, readLedger, budgetIn, attackBudgetDecision } from './turnLedgerService.js';
import { getTurnState } from './combatTurnService.js';
import { speedFor } from './movementService.js';
import { extraAttackCount } from './classFeatureService.js';
import { combatants } from './combatFactsService.js';
import { refusalSaid, nameList } from './tableVoice.js';

const END_WORDS = /\b(?:i )?(?:end(?:s|ing)?|finish(?:es)?) (?:my|the) turn\b|\bthat(?:'|’| i)?s my turn\b|\b(?:my turn is|i(?:'|’)?m|i am) (?:over|done)(?: for (?:this|the|my) turn)?(?=\s*[.!]?\s*$)|^\s*i pass\s*[.!]?\s*$|\bi pass my turn\b/i;

/** Did the player say their turn is over? */
export const wantsToEnd = (action) => END_WORDS.test(String(action || ''));

/** Only that, and nothing the DM has to tell. */
export const onlyEnds = (action) => wantsToEnd(action) && String(action).replace(END_WORDS, '').replace(/[^a-z]/gi, '').length < 4;

/** Kept while the dice of the last thing they did are still out. */
export async function rememberEnd(sessionId, on) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  if (!!cfg.endTurnAfter === !!on) return;
  if (on) cfg.endTurnAfter = true; else delete cfg.endTurnAfter;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

const CANNOT = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'];
/** Down, or in no state to act: the turn passes by itself. */
export async function cannotAct(characterId) {
  const pc = await dbGet('SELECT current_hp, is_dead, active_conditions FROM characters WHERE id = ?', [characterId]);
  if (!pc) return false;
  return !!pc.is_dead || Number(pc.current_hp) <= 0 || (safeParse(pc.active_conditions, []) || []).some((c) => CANNOT.includes(c));
}

/** Action, bonus action and every step taken: there is nothing to hand back. */
export async function everythingSpent(sessionId, encounterSeq, characterId) {
  const slot = await currentSlotKey(sessionId, encounterSeq);
  const state = await getTurnState(sessionId, encounterSeq);
  if (!slot || state?.currentTurn?.type !== 'player') return false;
  const b = budgetIn(await readLedger(sessionId, encounterSeq), slot, state.currentTurn.key) || {};
  if (!b.bonusSpent) return false;
  const attacksGone = !!b.attackActionTaken && !attackBudgetDecision(b, { extraAttacks: await extraAttacks(characterId) }).allowed;
  if (!attacksGone && !b.spellActionTaken && !b.dashed) return false;
  const speed = Number(await speedFor(sessionId, 'player', characterId).catch(() => null)) || 30;
  return (Number(b.moveSpent) || 0) >= speed * (b.dashed ? 2 : 1);
}

async function extraAttacks(characterId) {
  const row = await dbGet('SELECT class, level FROM characters WHERE id = ?', [characterId]);
  return row ? extraAttackCount(row.class, row.level) : 0;
}

const RUN = /\b(?:(?:i|we) (?:\w+ )?(?:run (?:away|for (?:it|my life|the)|off)|flee|bolt|retreat|sprint away|leg it|make a (?:run|break) for)|make a (?:run|break) for it|turn (?:tail|and (?:run|flee))|run for (?:it|my life)|keep running|run on)\b/i;
const YIELD = /\b(?:i|we) (?:surrender|yield|give (?:up|myself up|ourselves up))\b|\b(?:throw|lay|put|drop)(?:s|ing)? down (?:my|our) (?:arms|weapons?|sword|blade)\b|\bdrop my (?:weapons?|sword|blade) and (?:raise|put up|kneel)/i;
const AFTER = /\b(?:i|we) (?:\w+ )?(?:chase|run after|go after|pursue|give chase|race after)\b|\bgive chase\b/i;
const NOT = /\b(?:don(?:'|’)?t|do not|won(?:'|’)?t|never|if i|if we|should (?:i|we)|instead of|rather than|refuse to)\b/i;
/** The player's own words for running, giving up or giving chase: the button they stand for, or null. */
export function intentInWords(action, { chasing = false } = {}) {
  const text = String(action || '').replace(/"[^"]*"|“[^”]*”/g, ' ');
  if (NOT.test(text) || /\?\s*$/.test(text)) return null;
  if (YIELD.test(text) || /["“](?:i|we) (?:surrender|yield)/i.test(String(action))) return 'surrender';
  if (AFTER.test(text)) return 'chase';
  if (chasing && /\b(?:hide|duck (?:into|behind|out)|lose them|slip (?:into|out of sight|behind))\b/i.test(text)) return 'hide';
  if (RUN.test(text) && !/\b(?:attack|strike|stab|slash|shoot|swing|cast)\b/i.test(text)) return 'run';
  if (chasing && /\b(?:run|sprint|dash|keep going)\b/i.test(text) && !/\b(?:attack|strike|stab|slash|shoot|swing|cast)\b/i.test(text)) return chasing === 'after' ? 'chase' : 'run';
  return null;
}

const HARM = /\b(?:attack|strike|swing|stab|slash|shoot|fire|hit|smite|punch|kick|lunge|cut|thrust|throw|cast|finish|kill|hew|hack|bash|loose|go for|charge|grapple|shove)/i;
const last = (n) => n.toLowerCase().replace(/\s+\d+$/, '').split(/\s+/).pop();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The player means to strike somebody who is already out of it, and nobody
 * else: { say } for the table, or null. Judged on the record, before any call.
 */
export async function impossibleTarget(sessionId, encounterSeq, action) {
  const text = String(action || '').replace(/"[^"]*"|“[^”]*”/g, ' ');
  if (!HARM.test(text)) return null;
  const enemies = (await combatants(sessionId, encounterSeq)).filter((c) => c.type === 'enemy');
  const named = (list) => {
    const full = list.filter((c) => new RegExp(`\\b${esc(c.name)}\\b(?!\\s*\\d)`, 'i').test(text));
    if (full.length) return full;
    // "the captain": a bare word, when only one of them answers to it.
    return list.filter((c) => enemies.filter((e) => last(e.name) === last(c.name)).length === 1 && new RegExp(`\\b${esc(last(c.name))}\\b`, 'i').test(text));
  };
  const hit = named(enemies);
  const gone = hit.filter((c) => c.state !== 'up');
  if (!gone.length || hit.some((c) => c.state === 'up')) return null;
  const up = enemies.filter((c) => c.state === 'up').map((c) => c.name);
  if (!up.length) return null;
  const it = gone[0];
  const why = { dead: `${it.name} is already dead`, fled: `${it.name} has already fled`, surrendered: `${it.name} has already given up`, settled: `${it.name} has already stood down`, unconscious: `${it.name} is already out cold`, captured: `${it.name} is already your prisoner` }[it.state];
  // Finishing somebody who yielded or lies senseless can be done: that is for the DM, not a mistake.
  if (['surrendered', 'settled', 'unconscious', 'captured'].includes(it.state)) return null;
  return { say: `${why}. ${nameList(up)} ${up.length === 1 ? 'is' : 'are'} still up. Nothing is spent. What do you do instead?` };
}

// Which field of each marker says who acts; the player when it is left out.
const OWN_ACTIONS = { ATTACK: 'Attacker', SPELL_CAST: 'Caster', MOVE: 'Target', DISENGAGE: 'Target', DASH: 'Target', HIDE: 'Target', SEARCH: 'Searcher', HEALING_SURGE: 'Target', FLANK: 'Attacker', UNARMED_STRIKE: 'Attacker',
  DROP_PRONE: 'Target', STAND: 'Target', IMPROVISE: 'Actor', SUMMON: 'Summoner', COMBAT_ESCAPE: 'Target' };
/**
 * Everything the player tried in this reply was refused: { reason, say }, so the
 * story that had it happen can be taken back. Null when anything went through.
 */
export function allRefused(handlerResults, isPlayer) {
  const mine = (handlerResults || []).filter((hr) => OWN_ACTIONS[hr?.schemaKey]
    && isPlayer(hr.parsed?.[OWN_ACTIONS[hr.schemaKey]] || 'Player'));
  if (!mine.length) return null;
  const refused = mine.filter((hr) => hr.ok && hr.result && hr.result.success === false);
  if (refused.length !== mine.length) return null;
  const r = refused[0].result;
  return { reason: r.reason, say: refusalSaid(r.componentRefusal && r.remedy ? `${r.reason}. ${r.remedy}` : r.reason), key: refused[0].schemaKey };
}

export default { wantsToEnd, onlyEnds, rememberEnd, cannotAct, everythingSpent, impossibleTarget, allRefused };

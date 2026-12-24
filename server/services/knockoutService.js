/**
 * Knocking somebody out (Q17, combat-systems-review, Zach 2026-12-23). Only a melee blow
 * can; nobody declares it beforehand: it is decided on the blow that drops the target.
 * Out cold is unconscious and stable, no death saves, until healed, brought round, or a
 * rest or a few hours pass. How far the damage overshoots makes no difference.
 *
 * The player says it with the damage they report: "8, knock out". They are never told
 * whether the blow is the last one, so the words count only if it is.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';

const WORDS = /[\s,;.:-]*\b(?:and\s+)?(?:i\s+)?(?:(?:to\s+)?knock(?:ing)?\s+(?:(?:him|her|it|them|the\s+[\w' -]{1,40}?)\s+)?(?:out|unconscious)(?:\s+cold)?|non-?lethal(?:ly)?|knock-?out|(?:don't|do not)\s+kill(?:\s+(?:him|her|it|them))?|(?:take|leave)\s+(?:him|her|it|them)\s+alive)\b[\s.!]*$/i;

/** "8, knock out" → { rest: '8', wanted: true }. Only after numbers: words alone are an action. */
export function parseKnockout(action) {
  const s = String(action || '');
  const rest = s.replace(WORDS, '');
  return rest !== s && /^\s*\d[\d\s,+and]*$/i.test(rest) ? { rest: rest.trim(), wanted: true } : { rest: s, wanted: false };
}

/** Mark the blow being rolled as one that would leave its target alive. Returns the bare numbers, or null. */
export async function takeKnockout(sessionId, action) {
  const { rest, wanted } = parseKnockout(action);
  if (!wanted) return null;
  const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
  const blow = cfg.pendingDamage?.pending || (cfg.pendingAttack?.attackerKind === 'player' ? cfg.pendingAttack : null);
  if (!blow) return null;
  blow.knockout = true;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  return rest;
}

/** Worth offering: a melee blow at something with a mind to question. */
export async function knockoutHint(pending) {
  if (!pending || pending.spellAttack || pending.thrown || pending.rangeType === 'ranged') return '';
  const enemy = await dbGet('SELECT * FROM combat_enemies WHERE id = ?', [pending.targetEnemyId]);
  const { mindOf } = await import('./combatFactsService.js');
  return enemy && ['average', 'high'].includes(mindOf(enemy)) ? ' Add "knock out" if you want them alive should this blow drop them.' : '';
}

export default { parseKnockout, takeKnockout, knockoutHint };

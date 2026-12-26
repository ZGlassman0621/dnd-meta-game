/**
 * Did the player send this number? (gameplay-fixes, 2026-12-26)
 *
 * A few markers can carry a die of the player's (HIDE Stealth=, SEARCH
 * Perception=, WILD_MAGIC_REPORT). The DM writes markers, so without this a
 * number the model made up was the player's roll. It counts only when it is in
 * what they typed this turn, or in one of their last two messages: a d20 sent
 * a moment ago may be reported together with the d100 that followed it.
 */
import { dbGet } from '../database.js';
import { safeParse } from './safeParse.js';

const numbersIn = (text) => new Set((String(text || '').match(/\d+/g) || []).map(Number));

export async function playerSaid(context, numbers) {
  const asked = numbers.filter((n) => Number.isFinite(n));
  if (!asked.length) return true;
  const now = numbersIn(context?.playerAction);
  if (asked.every((n) => now.has(n))) return true;
  if (!context?.sessionId) return false;
  const row = await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [context.sessionId]);
  const typed = (safeParse(row?.messages, []) || [])
    .filter((m) => m.role === 'user' && !/^\s*\[/.test(String(m.content))).slice(-2);
  const lately = new Set([...now, ...typed.flatMap((m) => [...numbersIn(m.content)])]);
  return asked.every((n) => lately.has(n));
}

export default { playerSaid };

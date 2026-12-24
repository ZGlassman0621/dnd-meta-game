/**
 * Legendary Resistance (Q40, combat-systems-review, Zach 2026-12-23): 2024 stat blocks
 * give some creatures "Legendary Resistance (3/Day)": they fail a save, and succeed
 * instead. A real counter, spent only on what would end the fight for them, and always
 * announced with how many are left.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { queueAnnouncement, statsOf } from './combatFactsService.js';

const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];
const word = (n) => COUNT[n] ?? String(n);
/** What takes a creature out of a fight, by the condition it leaves or by the spell. */
const ENDS_IT = ['paralyzed', 'stunned', 'petrified', 'unconscious', 'incapacitated', 'charmed'];
const ENDING_SPELLS = /\b(?:hold (?:person|monster)|banishment|polymorph|true polymorph|stunning strike|dominate|sleep|flesh to stone|befuddlement|feeblemind|maze|imprisonment|otiluke's resilient sphere|hypnotic pattern|power word|divine word|plane shift|slow|confusion|eyebite|contagion|forcecage)\b/i;

/** How many a day its block gives it. */
export function legendaryMax(enemy) {
  for (const t of statsOf(enemy)?.traits || []) {
    const m = /legendary resistance/i.test(t?.name || '') && String(t.name).match(/(\d+)\s*\/\s*day/i);
    if (m) return Number(m[1]);
  }
  return 0;
}
export async function legendaryLeft(enemyId) {
  const row = await dbGet('SELECT * FROM combat_enemies WHERE id = ?', [enemyId]);
  return row ? Math.max(0, legendaryMax(row) - (Number((safeParse(row.spent_json, {}) || {}).legendaryResistance) || 0)) : 0;
}

export const fightEnding = ({ spell, condition } = {}) => ENDS_IT.includes(String(condition || '').toLowerCase()) || ENDING_SPELLS.test(String(spell || ''));

/** A failed save, about to land. True when the creature burns a use and shrugs it off. */
export async function shrugsOff(sessionId, encounterSeq, enemy, { spell = null, condition = null } = {}) {
  const max = legendaryMax(enemy);
  if (!max || !fightEnding({ spell, condition })) return false;
  const row = await dbGet('SELECT spent_json, status FROM combat_enemies WHERE id = ?', [enemy.id]);
  const spent = safeParse(row?.spent_json, {}) || {};
  const used = Number(spent.legendaryResistance) || 0;
  if (row?.status !== 'active' || used >= max) return false;
  await dbRun('UPDATE combat_enemies SET spent_json = ? WHERE id = ?', [JSON.stringify({ ...spent, legendaryResistance: used + 1 }), enemy.id]);
  const left = max - used - 1;
  await queueAnnouncement(sessionId, encounterSeq, {
    key: `legendary:${enemy.id}:${used + 1}`, need: [word(left) === 'none' ? 'no' : word(left)],
    say: `${enemy.name} fails its save${spell ? ` against ${spell}` : ''}: for a heartbeat it takes hold. Then ${enemy.name} burns one of its ${word(max)} Legendary Resistances and breaks free. It has ${left ? word(left) : 'no more'} left.`,
  });
  return true;
}

export default { legendaryMax, legendaryLeft, fightEnding, shrugsOff };

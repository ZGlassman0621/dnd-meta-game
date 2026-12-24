/**
 * What is on whom, and for how much longer (Q27, Q28; combat-systems-review,
 * 2026-12-23): every condition and every concentration in a fight, with its
 * countdown, for the turn strip. The clock is the round count; one round is six
 * seconds. A concentration spell of a minute or less really ends when its rounds
 * are up. A condition with no clock says what ends it instead.
 */
import { dbAll, dbGet } from '../database.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { changeFacts, readFacts } from './combatFactsService.js';

const WHAT_ENDS_IT = { prone: 'until they stand', grappled: 'until they break free', restrained: 'until freed', unconscious: 'until they come round', charmed: null };
const TABLE = { player: 'characters', companion: 'companions', enemy: 'combat_enemies' };
const rounds = (n) => `${n} round${n === 1 ? '' : 's'}`;

/** Rounds a spell can be held, from its duration; null for an hour or more, or none given. */
export function roundsHeld(spell) {
  const m = String(lookupSpell(spell)?.duration || '').match(/(\d+)\s*(round|minute)/i);
  if (!m) return null;
  return /round/i.test(m[2]) ? Number(m[1]) : Number(m[1]) * 10;
}
const longer = (spell) => String(lookupSpell(spell)?.duration || '').replace(/^concentration,?\s*/i, '').replace(/^up to /i, 'up to ') || null;

async function heldBy(c) {
  if (!TABLE[c.type] || !c.id) return null;
  return (await dbGet(`SELECT concentrating_on FROM ${TABLE[c.type]} WHERE id = ?`, [c.id]))?.concentrating_on || null;
}

/**
 * Start a clock on every spell newly held, and end those whose rounds are up.
 * Called as each round turns. Returns what ended: [{ name, spell }].
 */
export async function windClocks(sessionId, encounterSeq, round, all) {
  const facts = await readFacts(sessionId, encounterSeq);
  const held = { ...(facts.held || {}) };
  const ended = [];
  let changed = false;
  for (const c of all) {
    const spell = await heldBy(c);
    if (!spell) { if (held[c.key]) { delete held[c.key]; changed = true; } continue; }
    if (held[c.key]?.spell !== spell) { held[c.key] = { spell, since: round }; changed = true; continue; }
    const max = roundsHeld(spell);
    if (max == null || round - held[c.key].since < max) continue;
    const con = await import('./concentrationService.js');
    if (c.type === 'player') await con.breakConcentration(c.id, 'duration');
    else if (c.type === 'companion') await con.breakCompanionConcentration(c.id, 'duration');
    else await con.breakEnemyConcentration(sessionId, encounterSeq, c.id, 'duration');
    delete held[c.key]; changed = true;
    ended.push({ name: c.name, type: c.type, spell });
  }
  if (changed) await changeFacts(sessionId, encounterSeq, (f) => { f.held = held; });
  return ended;
}

/** For each combatant key: { conditions: [{ name, left }], holding: { spell, left } | null }. An enemy's spell is not named. */
export async function timersFor(sessionId, encounterSeq, round, all) {
  const facts = await readFacts(sessionId, encounterSeq);
  const effects = await dbAll('SELECT * FROM spell_effects WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]).catch(() => []);
  const byKey = new Map(all.map((c) => [c.key, c]));
  const heldLeft = (key, spell) => {
    const max = roundsHeld(spell);
    return max == null ? longer(spell) : `${rounds(Math.max(1, max - (round - (facts.held?.[key]?.since ?? round))))} left`;
  };
  const out = {};
  for (const c of all) {
    const conditions = (c.conditions || []).filter((name) => !/^ordeal/.test(name)).map((name) => {
      const key = String(name).replace(/ /g, '_').toLowerCase();
      const e = effects.find((x) => x.target_kind === c.type && Number(x.target_id) === Number(c.id) && String(x.condition_name || '').toLowerCase().replace(/ /g, '_') === key);
      const exhausted = /^exhaustion[ _](\d)/.exec(name);
      if (exhausted) return { name: `exhaustion ${exhausted[1]}`, left: 'one level goes with each long rest' };
      let left = WHAT_ENDS_IT[key] || null;
      if (e?.rounds_remaining != null) left = `${rounds(e.rounds_remaining)} left`;
      else if (e?.concentration && byKey.has(e.caster_key)) left = byKey.get(e.caster_key).type === 'enemy' ? 'while the caster holds it' : heldLeft(e.caster_key, e.spell);
      if (e?.repeat_save === 'end_of_turn') left = `${left ? `${left}, ` : ''}a save each turn`;
      return { name, left: left || 'until something ends it' };
    });
    const spell = await heldBy(c);
    out[c.key] = { conditions, holding: spell ? (c.type === 'enemy' ? { spell: null, left: null } : { spell, left: heldLeft(c.key, spell) }) : null };
  }
  return out;
}

export default { roundsHeld, windClocks, timersFor };

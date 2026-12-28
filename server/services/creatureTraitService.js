/**
 * creatureTraitService.js — what a creature's own traits and reactions do to a roll or a blow
 * (Arcana Unleashed, Chapter 6; Magic Resistance for every creature that has it).
 *
 *   Magic Resistance         Advantage on saves against spells and magical effects.
 *   Superior (Spellguard)    that, and spell attacks against it have Disadvantage.
 *   Marshal Undead           the Undead on its side have Advantage on attacks and saves.
 *   Go to Ground             a hit does half damage, for its Reaction.
 *   Defensive Divination     its d20 in place of one that hit, or failed, beside it.
 *   Recharge                 the d6 at the start of the creature's turn.
 *   Spell Imprint            a stored spell cast through a darkenbeast, which then dies.
 *
 * A foe's reactions are taken by the engine the first time they would help, while the Reaction
 * is free. The dice here are all the creatures' own: nothing is rolled for the player.
 */
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll, rollD20 } from '../utils/rng.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { getConditions, hasIncapacitatingCondition } from './conditionService.js';
import { hasReactionAvailable, useReaction } from './reactionService.js';
import { combatFallbackId } from './worldIdService.js';

const blockOf = (enemy) => safeParse(enemy?.stats_json, null) || {};
const has = (block, name, list = 'traits') => (Array.isArray(block?.[list]) ? block[list] : []).some((t) => String(t?.name || '').toLowerCase().startsWith(name));

/** "Magic Resistance" or "Superior Magic Resistance", on a stat block. */
export const resistsMagic = (block) => has(block, 'magic resistance') || has(block, 'superior magic resistance');
/** Spell attacks against it have Disadvantage. */
export const shrugsSpellAttacks = (enemy) => has(blockOf(enemy), 'superior magic resistance');

async function feetApart(sessionId, seq, a, b) {
  const { distanceBetween } = await import('./movementService.js');
  return (await distanceBetween(sessionId, seq, combatFallbackId(sessionId, seq, a.id), combatFallbackId(sessionId, seq, b.id)))?.feet ?? null;
}
/** The others still fighting on the enemy's side that have this trait or reaction, are able to act, and stand within `feet`. */
async function besideIt(sessionId, seq, enemy, name, list, feet) {
  const out = [];
  for (const e of await dbAll("SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' AND id != ? ORDER BY id", [sessionId, seq, enemy.id])) {
    if (!has(blockOf(e), name, list) || await hasIncapacitatingCondition('enemy', e.id)) continue;
    const far = await feetApart(sessionId, seq, e, enemy);
    if (far != null && far <= feet) out.push(e);
  }
  return out;
}

/** Marshal Undead: the name of whoever drives this one on, or null. */
export async function marshalledBy(sessionId, seq, enemy) {
  if (!/undead/i.test(String(blockOf(enemy).type || ''))) return null;
  return (await besideIt(sessionId, seq, enemy, 'marshal undead', 'traits', 60))[0]?.name || null;
}

/** What a creature's traits give a save it makes: the reason for Advantage, or null. */
export async function saveEdge(sessionId, seq, enemy, { magical = false } = {}) {
  if (magical && resistsMagic(blockOf(enemy))) return 'Magic Resistance';
  return await marshalledBy(sessionId, seq, enemy) ? 'Marshal Undead' : null;
}

/** Go to Ground, on a hit: true when it was used, and the Reaction is spent. */
export async function goesToGround(sessionId, seq, enemy) {
  if (!has(blockOf(enemy), 'go to ground', 'reactions') || await hasIncapacitatingCondition('enemy', enemy.id)) return false;
  return (await useReaction(sessionId, seq, enemy.name)).success === true;
}

/**
 * Defensive Divination: an ally within 5 feet of a Spellguard was hit, or failed a save against
 * magic. The Spellguard rolls a d20: { by, die }, its Reaction spent, or null when nobody can.
 * `attacker` { kind, id }: it answers only a blow it can see coming.
 */
export async function defensiveDivination(sessionId, seq, enemy, { attacker = null } = {}) {
  if (attacker && (await getConditions(attacker.kind, attacker.id).catch(() => [])).includes('invisible')) return null;
  for (const e of await besideIt(sessionId, seq, enemy, 'defensive divination', 'reactions', 5)) {
    if ((await getConditions('enemy', e.id).catch(() => [])).includes('blinded') || !(await hasReactionAvailable(sessionId, seq, e.name))) continue;
    await useReaction(sessionId, seq, e.name);
    return { by: e.name, die: rollD20(`Defensive Divination: ${e.name}`) };
  }
  return null;
}
/** The line for a blow a Spellguard looked into: turned, softened, or not helped. */
export const divinationLine = (guard, before, after) => `${guard.by} throws out a hand beside ${guard.ally}, and ${before.hit && !after.hit ? 'the blow that was sure to land goes wide' : before.critical === 'hit' && after.critical !== 'hit' ? 'the blow lands, but not where it would have' : 'it is not enough: the blow lands'}`;

/** An attack that hit, looked into: the roll that counts now. `judge(die)` judges one. { judged, die, line } */
export async function lookedInto(sessionId, seq, enemy, judged, die, judge, attacker = null) {
  if (!judged.hit) return { judged, die, line: null };
  const guard = await defensiveDivination(sessionId, seq, enemy, { attacker });
  if (!guard) return { judged, die, line: null };
  const other = judge(guard.die);
  const better = !other.hit || (judged.critical === 'hit' && other.critical !== 'hit');
  const now = better ? other : judged;
  return { judged: now, die: better ? guard.die : die, line: divinationLine({ ...guard, ally: enemy.name }, judged, now) };
}

/** The start of a creature's turn: each spent power that recharges is rolled for (a d6). */
export async function rechargeAtTurnStart(sessionId, who) {
  if (who?.kind !== 'enemy') return [];
  const { getEnemySlots, setEnemySlots, dayKey, dailyGroups } = await import('./enemyEconomyService.js');
  const row = await dbGet("SELECT id, name FROM combat_enemies WHERE id = ? AND status = 'active'", [who.id]);
  if (!row) return [];
  const out = [];
  const slots = await getEnemySlots(row.id);
  for (const g of (await dailyGroups(row.name)).filter((x) => x.recharge)) for (const spell of g.shared ? [g.spells[0]] : g.spells) {
    const key = dayKey(g, spell);
    if (!(Number(slots[key]) > 0)) continue;
    const die = g.recharge > 1 ? roll(6, 1, { reason: `recharge: ${row.name}` }).total : 1;
    if (die >= g.recharge) slots[key] = 0;
    out.push({ power: g.shared ? g.spells.join(', ') : spell, die, back: die >= g.recharge, silent: g.recharge <= 1 });
  }
  if (!out.length) return out;
  await setEnemySlots(row.id, slots);
  const { pushDmNotice } = await import('./enemySpellService.js');
  for (const r of out.filter((x) => !x.silent)) await pushDmNotice(sessionId, `${row.name}: ${r.power} ${r.back ? 'has recharged and can be used this turn' : 'has not recharged; it does something else this turn'}.`);
  return out;
}

/**
 * [ENEMY_CAST: … Via="Darkenbeast"]: may the stored spell be cast through it? { beast, level }, or
 * { refuse, remedy }. The caster is its creator, whose DC and action it uses.
 */
export async function imprintReady(sessionId, seq, caster, via, spell, said = null) {
  const { findActiveEnemy } = await import('./enemyCombatService.js');
  const beast = await findActiveEnemy(sessionId, seq, via);
  if (!beast) return { refuse: `there is no ${via} in this fight to cast through` };
  if (!has(blockOf(beast), 'spell imprint')) return { refuse: `${beast.name} has no spell stored in it`, remedy: 'Via= names a darkenbeast.' };
  if (beast.id === caster.id) return { refuse: `${beast.name} cannot let the spell go itself: its creator casts it`, remedy: 'Enemy= is the creator, Via= the darkenbeast.' };
  const info = lookupSpell(spell);
  if (!info) return { refuse: `${spell} is not in the spell list` };
  const level = Math.max(Number(info.level) || 0, Math.trunc(Number(said)) || 0);
  if (level > 5) return { refuse: `a darkenbeast holds a spell of level 5 or lower, and this is level ${level}` };
  if (!/^(1 )?action/i.test(String(info.castTime || ''))) return { refuse: `a darkenbeast holds a spell cast as an action, and ${spell} takes ${info.castTime}` };
  const far = await feetApart(sessionId, seq, caster, beast);
  if (far != null && far > 30) return { refuse: `${caster.name} is ${far} feet from ${beast.name}, and must be within 30`, remedy: 'Move one of them first.' };
  return { beast, level };
}
/** The spell has left it: it dies, whatever became of the spell. The line to tell. */
export async function imprintSpent(sessionId, seq, caster, beast) {
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  await applyPartyDamageToEnemy(sessionId, seq, beast.name, beast.current_hp, null, { attacker: { kind: 'enemy', id: caster.id, name: caster.name } });
  const line = `Purple flame takes ${beast.name} from the inside as the magic tears out of it. It is dead.`;
  await (await import('./enemySpellService.js')).pushDmNotice(sessionId, `${beast.name} died giving up the spell stored in it; the spell came from where it was.`);
  return line;
}

export default { resistsMagic, shrugsSpellAttacks, marshalledBy, saveEdge, goesToGround, defensiveDivination, divinationLine, lookedInto, rechargeAtTurnStart, imprintReady, imprintSpent };

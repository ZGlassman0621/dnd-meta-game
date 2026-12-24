/**
 * HOMEBREW combat rules (docs/pm/combat-systems-review/BRIEF.md, Zach 2026-12-23).
 *
 * The numbers and the pure decisions of the house rules, one marked section
 * each, one flag each. The book's own tables are untouched: every caller asks
 * here first and falls back to the 2024 rule when the flag is off. Nothing in
 * this file reads or writes a record.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { roll } from '../utils/rng.js';

// ---------------------------------------------------------------------------
// HOMEBREW HB-SAVE-NATURALS (Q35): a natural 20 always saves, a natural 1 never
// does. On a save for half damage a natural 20 takes none ("cinematic 20").
// ---------------------------------------------------------------------------

/** Did this save succeed? The taken die decides first, then the total. */
export function saveMade(takenDie, total, dc) {
  if (FEATURE_FLAGS.HOMEBREW_SAVE_NATURALS) {
    if (Number(takenDie) === 20) return true;
    if (Number(takenDie) === 1) return false;
  }
  return Number(total) >= Number(dc);
}

/** The same question of a settled player roll ({ takenDie, total, dc, outcome }). */
export function rolledSaveMade(r) {
  if (r?.forcedPass) return true; // HB-EXHAUSTION-COIN: a level of exhaustion bought the pass
  if (typeof r?.total === 'number' && typeof r?.dc === 'number') return saveMade(r.takenDie, r.total, r.dc);
  return r?.outcome === 'success' || r?.outcome === 'critical_success';
}

/** What a save leaves of the damage. onSave: 'half' (the default) or 'none'. */
export function damageAfterSave(total, { success, takenDie = null } = {}, onSave = 'half') {
  if (!success) return total;
  if (onSave === 'none') return 0;
  return FEATURE_FLAGS.HOMEBREW_SAVE_NATURALS && Number(takenDie) === 20 ? 0 : Math.floor(total / 2);
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-PERKINS-CRIT (Q33): roll every damage die twice, the modifiers
// once, then turn one die to its highest face. Both sides.
// ---------------------------------------------------------------------------

/** What turning the best die to its highest face adds. dice: [{ sides, value }]. */
export function turnOneDie(dice) {
  if (!FEATURE_FLAGS.HOMEBREW_PERKINS_CRIT || !dice?.length) return { gain: 0, index: -1 };
  let index = 0;
  dice.forEach((d, i) => { if (d.sides - d.value > dice[index].sides - dice[index].value) index = i; });
  return { gain: dice[index].sides - dice[index].value, index };
}

/** Roll a critical's dice for somebody the engine rolls for. terms: [{ count, sides }], already doubled. */
export function rollCritical(terms, reason) {
  const dice = [];
  for (const t of terms) for (const value of roll(t.sides, t.count, { reason }).rolls) dice.push({ sides: t.sides, value });
  const { index } = turnOneDie(dice);
  if (index >= 0) dice[index].value = dice[index].sides;
  return { total: dice.reduce((n, d) => n + d.value, 0), rolls: dice.map((d) => d.value) };
}

/** What the player does with the dice they roll for a critical, or ''. */
export function critInstruction(diceText) {
  if (!FEATURE_FLAGS.HOMEBREW_PERKINS_CRIT) return '';
  const sides = [...new Set([...String(diceText || '').matchAll(/d(\d+)/g)].map((m) => Number(m[1])))];
  if (!sides.length) return '';
  return sides.length === 1 ? `then turn one of them to its highest face (${sides[0]})` : 'then turn one of them to its highest face';
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-FLANKING (Q34): +2 to attack rolls for two able allies on opposite
// sides of an enemy. Declared, not measured: there is no grid.
// ---------------------------------------------------------------------------
export const FLANKING_BONUS = 2;

// ---------------------------------------------------------------------------
// HOMEBREW HB-MORALE (A6, Q38, Q50): half a side down, or its leader, tests
// everybody on it; when a side breaks the other gains +1 to attack rolls.
// ---------------------------------------------------------------------------
export const MORALE = Object.freeze({ breakDc: 10, bonus: 1, casualties: 0.5 });

// ---------------------------------------------------------------------------
// HOMEBREW HB-USAGE-DIE (Q37): a full quiver is a d10. After a fight the die is
// rolled; on 1 or 2 it shrinks a size, and past the smallest it is dry.
// ---------------------------------------------------------------------------
export const USAGE_DICE = Object.freeze([10, 8, 6, 4]);
/** The die after this roll: a smaller size, 0 when dry, the same when it holds. */
export function usageDieAfter(sides, rolled) {
  if (rolled > 2) return sides;
  return USAGE_DICE[USAGE_DICE.indexOf(sides) + 1] || 0;
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-REACTION-ROLL (Q32): 2d6 for how somebody takes to the party.
// ---------------------------------------------------------------------------
export function attitudeFor(total) {
  if (total <= 5) return 'hostile';
  return total <= 8 ? 'unsure' : 'peaceful';
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-CHASE (Q18, Q19)
// ---------------------------------------------------------------------------
export const CHASE = Object.freeze({ freeDashes: 3, dashDc: 10, obstacleUpTo: 10, caughtAt: 5 });

// ---------------------------------------------------------------------------
// HOMEBREW HB-OVERHEAL (Q46; Zach 2026-12-24): healing past a real wound becomes
// temporary hit points, up to the target's level, until a rest. Never stacks. The
// player character only, and not from a healing surge.
// ---------------------------------------------------------------------------
/** hpBefore / hpMax / healed: the raw amount healed. Returns the temporary hit points it leaves. */
export function overheal({ hpBefore, hpMax, healed, level }) {
  if (!FEATURE_FLAGS.HOMEBREW_OVERHEAL || !(hpBefore < hpMax)) return 0;
  return Math.max(0, Math.min(Number(level) || 1, hpBefore + healed - hpMax));
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-LAST-CHANCE (Q25): the percentile that a third party steps in.
// ---------------------------------------------------------------------------
export const LAST_CHANCE = 10;

/** 2024 Dungeon Master's Guide improvised damage, by how big the thing is (Zach 2026-12-24):
 *  a lantern, a brazier or falling bookcase, a lightning rod, a vat of acid, closing walls. */
export const IMPROVISED_DAMAGE = Object.freeze({ small: '1d4', minor: '1d10', moderate: '2d10', major: '4d10', massive: '10d10' });

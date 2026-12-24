/**
 * How hurt an enemy looks (combat-systems-review Q10, Zach 2026-12-23).
 *
 * The one place an enemy's hit points become words. Everything outside the
 * engine (the DM's prompt, the page) gets the band and never the number.
 *
 *   100-76%   unscathed        75-51%  winded
 *   50-26%    bloodied         25% or less  on death's door
 *
 * A creature that does not bleed (a skeleton, a construct, an elemental) keeps
 * its band and swaps the wording: cracked, sparking, dimming.
 */
import { safeParse } from '../utils/safeParse.js';

export const WOUND_BANDS = Object.freeze([
  { key: 'unscathed', above: 0.75, signs: 'dodging, parrying, glancing blows off shield or armor, barely winded' },
  { key: 'winded', above: 0.5, signs: 'scratches, dented armor, sweating, breathing hard, losing its footing' },
  { key: 'bloodied', above: 0.25, signs: 'bleeding openly, limping, armor broken, snarling in pain, clearly weakened' },
  { key: "on death's door", above: -1, signs: 'staggering, barely holding its weapon, coughing blood, desperate' },
]);

const BLOODLESS = {
  skeleton: ['whole', 'chipped', 'cracked', 'falling to pieces'],
  construct: ['undamaged', 'dented', 'cracked and sparking', 'grinding to a halt'],
  elemental: ['burning bright', 'wavering', 'dimming', 'guttering out'],
};

/** Which bloodless wording fits, or null for anything that bleeds. */
export function bloodlessKind(enemy) {
  const block = typeof enemy?.stats_json === 'string' ? safeParse(enemy.stats_json, null) : (enemy?.stats || null);
  const type = String(block?.type || block?.creatureType || '').toLowerCase();
  if (type.includes('construct')) return 'construct';
  if (type.includes('elemental')) return 'elemental';
  if (/skelet/i.test(`${enemy?.name || ''} ${block?.name || ''}`)) return 'skeleton';
  return null;
}

/** The band for an enemy row ({ current_hp, max_hp } or { currentHp, maxHp }); null when it is down or unknown. */
export function woundOf(enemy) {
  const hp = Number(enemy?.current_hp ?? enemy?.currentHp);
  const max = Number(enemy?.max_hp ?? enemy?.maxHp);
  if (!Number.isFinite(hp) || !(max > 0) || hp <= 0) return null;
  const i = WOUND_BANDS.findIndex((b) => hp / max > b.above);
  const kind = bloodlessKind(enemy);
  return { band: WOUND_BANDS[i].key, word: kind ? BLOODLESS[kind][i] : WOUND_BANDS[i].key, signs: kind ? null : WOUND_BANDS[i].signs, bloodless: !!kind };
}

/** "winded (scratches, ...)" for the DM; a bloodless creature's own word and a warning not to make it bleed. */
export function woundFact(enemy) {
  const w = woundOf(enemy);
  if (!w) return '';
  return w.bloodless ? `${w.word} (it does not bleed)` : `${w.word} (${w.signs})`;
}

export default { WOUND_BANDS, bloodlessKind, woundOf, woundFact };

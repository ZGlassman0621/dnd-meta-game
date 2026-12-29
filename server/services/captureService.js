/**
 * Giving up, and being taken (Q24; combat-systems-review, 2026-12-23).
 *
 * Who will take a surrender is decided by what they are, never by a roll:
 * ordinary bandits, guards and soldiers would rather have prisoners than wounds;
 * cultists and slavers take them for something worse; beasts and the mindless do
 * not know what it means; sworn enemies and fanatics do not care. Word of a
 * surrender that was a trick gets about.
 *
 * What the captors take is written down with where they keep it, so it can be
 * got back. And there is a way out from the first moment.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick } from '../utils/rng.js';
import { registerHandler } from './markerPipeline.js';
import { lookupWeaponData } from './combatStatsService.js';
import { isFocusOrPouch } from './spellComponentService.js';
import { absoluteHour, clockFor } from './healersKitService.js';
import { mindOf, statsOf } from './combatFactsService.js';
import { nameList } from './tableVoice.js';

const WORSE = /cultist|slaver|necromancer|warlock|acolyte|priest|hag\b/i;
const FANATIC = /fanatic|zealot|berserker/i;
const label = (e) => `${e?.name || ''} ${statsOf(e)?.name || ''}`;

/** How a group answers a surrender: { takes, worse, why }. enemies: standing rows of it. */
export function answerTo(enemies, { sworn = [], falseSurrenders = 0, sentient = true } = {}) {
  if (!sentient || enemies.every((e) => mindOf(e) === 'low')) return { takes: false, why: 'mindless' };
  if (enemies.some((e) => sworn.includes(e.id))) return { takes: false, why: 'sworn' };
  if (enemies.some((e) => FANATIC.test(label(e)))) return { takes: false, why: 'fanatic' };
  if (falseSurrenders > 0) return { takes: false, why: 'known liar' };
  return { takes: true, worse: enemies.some((e) => WORSE.test(label(e))) };
}
export const REFUSES = {
  mindless: { line: 'They do not know what surrender means. A dropped weapon only makes you an easier meal, and they come on.', fact: 'these creatures cannot take a surrender; food thrown to a hungry one might hold it while the party backs off (IMPROVISE, Effect="distract")' },
  sworn: { line: 'There is too much blood between you. They will not have your surrender.', fact: 'they are sworn enemies and refuse; the fight goes on' },
  fanatic: { line: 'Your surrender means nothing to them. They come on.', fact: 'they are fanatics and refuse; the fight goes on' },
  'known liar': { line: 'They have heard how you surrender. Nobody lowers a weapon.', fact: 'word of a false surrender has gone round, and they refuse to trust this one; the fight goes on' },
};

// ---------------------------------------------------------------------------
// What is taken, and where it is
// ---------------------------------------------------------------------------
const VALUABLE = /\b(?:gem|jewel|ruby|sapphire|emerald|diamond|pearl|ring|amulet|necklace|circlet|gold|silver|platinum|thieves|spellbook|arrows?|bolts?|bullets?|needles?|lockpick)/i;
const nameOf = (i) => String(i?.name ?? i ?? '');
/** What somebody would call it who does not yet know what it is. */
const shown = (i) => (i && typeof i === 'object' && i.identified === false ? 'something still unidentified' : nameOf(i));
const magical = (i) => !!(i && typeof i === 'object' && (i.magic || i.magical || i.is_magic || (i.rarity && !/^(?:common|mundane|none)$/i.test(i.rarity)) || i.unidentified || i.identified === false));
const isWeapon = (i) => !!lookupWeaponData(nameOf(i)) || i?.type === 'weapon';
/** Weapons, focuses, pouches, magic and valuables go. Clothes, food and worn armor stay. */
export const isTaken = (i, cls) => isWeapon(i) || magical(i) || isFocusOrPouch(i, cls) || VALUABLE.test(nameOf(i));

const HANDS = ['mainHand', 'offHand', 'ranged'];

/** Strip a captive. keepBlade: the pat-down misses one small knife. */
export async function takeGear(characterId, captors, { leader = null, keepBlade = false, them = `${captors}s`, keptAt: at = null } = {}) {
  const pc = await dbGet('SELECT campaign_id, class, inventory, equipment, gold_gp, gold_sp, gold_cp FROM characters WHERE id = ?', [characterId]);
  const inventory = safeParse(pc.inventory, []) || [];
  const equipment = safeParse(pc.equipment, {}) || {};
  const taken = []; const left = []; const worn = {};
  let blade = null;
  for (const i of inventory) {
    if (keepBlade && !blade && /dagger|knife/i.test(nameOf(i))) {
      blade = nameOf(i);
      const n = Number(i?.quantity) || 1;
      left.push(typeof i === 'object' ? { ...i, quantity: 1 } : i);
      if (n > 1) taken.push({ ...i, quantity: n - 1 });
    } else (isTaken(i, pc.class) ? taken : left).push(i);
  }
  for (const [slot, item] of Object.entries(equipment)) {
    if (item && nameOf(item) && (HANDS.includes(slot) || (slot !== 'armor' && isTaken(item, pc.class)))) { worn[slot] = item; equipment[slot] = null; }
  }
  const coin = { gp: pc.gold_gp || 0, sp: pc.gold_sp || 0, cp: pc.gold_cp || 0 };
  const keptAt = at || pick([`a supply crate kept by the ${them}`, `a locked box in the quarters of the ${them}`, leader ? `${leader}'s own person` : `a pile of spoils guarded by the ${them}`], 'where confiscated gear is kept');
  await dbRun('UPDATE characters SET inventory = ?, equipment = ?, gold_gp = 0, gold_sp = 0, gold_cp = 0 WHERE id = ?', [JSON.stringify(left), JSON.stringify(equipment), characterId]);
  await dbRun('INSERT INTO confiscated_gear (character_id, campaign_id, captors, kept_at, items_json, equipment_json, coin_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [characterId, pc.campaign_id ?? null, captors, keptAt, JSON.stringify(taken), JSON.stringify(worn), JSON.stringify(coin)]);
  return { names: [...Object.values(worn), ...taken].map(shown), coin, keptAt, blade };
}

/** The player has got to where it is kept: everything goes back where it was. */
export async function recoverGear(characterId) {
  const rows = await dbAll('SELECT * FROM confiscated_gear WHERE character_id = ? AND recovered = 0', [characterId]);
  if (!rows.length) return null;
  const pc = await dbGet('SELECT inventory, equipment FROM characters WHERE id = ?', [characterId]);
  const inventory = safeParse(pc.inventory, []) || [];
  const equipment = safeParse(pc.equipment, {}) || {};
  const coin = { gp: 0, sp: 0, cp: 0 };
  const names = [];
  for (const r of rows) {
    for (const i of safeParse(r.items_json, []) || []) { inventory.push(i); names.push(shown(i)); }
    for (const [slot, item] of Object.entries(safeParse(r.equipment_json, {}) || {})) {
      if (nameOf(equipment[slot])) inventory.push(item); else equipment[slot] = item;
      names.push(shown(item));
    }
    const c = safeParse(r.coin_json, {}) || {};
    for (const k of ['gp', 'sp', 'cp']) coin[k] += Number(c[k]) || 0;
  }
  await dbRun('UPDATE characters SET inventory = ?, equipment = ?, gold_gp = gold_gp + ?, gold_sp = gold_sp + ?, gold_cp = gold_cp + ? WHERE id = ?', [JSON.stringify(inventory), JSON.stringify(equipment), coin.gp, coin.sp, coin.cp, characterId]);
  await dbRun('UPDATE confiscated_gear SET recovered = 1 WHERE character_id = ?', [characterId]);
  return { names, coin };
}

registerHandler('GEAR_RECOVERED', async (parsed, context) => {
  if (!context?.characterId) return null;
  const held = await dbGet('SELECT captive_json FROM characters WHERE id = ?', [context.characterId]);
  if (held?.captive_json) return { type: 'gear', success: false, house: true, reason: 'the player is still a captive' };
  const theirs = await (await import('./companionBodyService.js')).recoverLeftBehind(context.characterId);
  const got = await recoverGear(context.characterId) || (theirs.length ? { names: [], coin: {} } : null);
  if (!got) return { type: 'gear', success: false, house: true, reason: 'nothing of theirs is being kept anywhere' };
  if (!got.names.length && theirs.length) return { type: 'gear', success: true, house: true, line: `What was left behind is found: ${nameList(theirs)}.`, fact: `the companions have back what they left where they fell: ${theirs.join(', ')}` };
  const line = `You have your things back: ${nameList([...got.names, ...theirs]) || 'your coin'}.`;
  return { type: 'gear', success: true, house: true, line, fact: `the player has recovered everything that was taken: ${got.names.join(', ') || 'their coin'}` };
});

// ---------------------------------------------------------------------------
// The way out, from the first moment
// ---------------------------------------------------------------------------
const OPENINGS = {
  lock: 'the lock on what holds them is old and rusted through in one place',
  guard: 'one guard is on watch, bored and half asleep, and keeps looking away',
  blade: 'the pat-down missed a small blade still hidden on them',
  prisoner: 'another prisoner is already here, and has a plan that wants one more pair of hands',
};
/** Something to work with right now. A blade is only missed when they carry one. */
export function pickOpening(inventory) {
  const has = (inventory || []).some((i) => /dagger|knife/i.test(nameOf(i)));
  const key = pick(Object.keys(OPENINGS).filter((k) => k !== 'blade' || has), 'the way out of captivity');
  return { key, what: OPENINGS[key] };
}
/** The next midnight, for those who are kept for something worse. */
export async function midnightFrom(characterId) {
  try { const h = absoluteHour(await clockFor(characterId)); return h + (24 - (h % 24)); } catch { return null; }
}

/** A captive's facts for the DM, every turn, while they are held. */
export async function captiveLine(characterId, held) {
  if (!held) return '';
  const bits = [`The player character is a CAPTIVE of the ${held.captors}${held.place ? ` at ${held.place}` : ''}`];
  if (held.companions?.length) bits.push(`${nameList(held.companions)} ${held.companions.length === 1 ? 'is' : 'are'} held with them`);
  if (held.away?.length) bits.push(`${nameList(held.away)} got away and ${held.away.length === 1 ? 'is' : 'are'} free: they hide, watch and look for a way to get the captives out`);
  if (held.keptAt) bits.push(`what was taken from them is in ${held.keptAt}; when they really get to it, write [GEAR_RECOVERED: From="where"]`);
  if (held.opening && !held.triedDay) bits.push(`there is a way out right now: ${held.opening.what}. Put it in front of the player early and ask what they do`);
  if (held.deadline != null) {
    const now = await clockFor(characterId).then(absoluteHour).catch(() => null);
    const left = now == null ? null : held.deadline - now;
    bits.push(left == null || left > 0 ? `they are to be given up in a rite at midnight${left ? `, ${left} hour${left === 1 ? '' : 's'} from now` : ''}: let the player feel the time go` : 'midnight has come, and the rite is beginning: it is now or not at all');
  }
  return `${bits.join('. ')}.`;
}

export default { answerTo, REFUSES, takeGear, recoverGear, isTaken, pickOpening, midnightFrom, captiveLine };

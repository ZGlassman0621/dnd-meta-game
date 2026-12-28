/**
 * What a service costs, what a healer's hands can do, and what a place of each size has for
 * sale (docs/pm/engine-gaps and docs/pm/economy-basis, 2026-12-22).
 * Pure: no database, no model. The dice go through utils/rng.js.
 *
 * A price rests on the first of these that has it: a sourcebook, the 2024 one first
 * (data/equipment2024.js, data/priceBasis.js); Aurora's catalogue (data/aurorasCatalogue.js), a
 * guide for what no sourcebook covers; a wage for the hours worked; and only then on
 * what the DM names, which is logged as `unbased`. Whatever is marked "Proposal" has no
 * source, and is for play and Zach to tune.
 */
import { catalogueEntry, catalogueSource, nameWords } from '../../data/aurorasCatalogue.js';
import { chapterEntry, olderBookName, poisonPrice, tradeGood } from '../../data/priceBasis.js';
import { DRAWN_VEHICLES, FOCUSES, MOUNTS, SERVICES, SHIPS, TACK } from '../../data/equipment2024.js';
import { componentsOf, lookupItemByName } from '../../data/merchantLootTables.js';
import { lookupSpell } from '../../data/spellCatalog.js';
import { roll } from '../../utils/rng.js';

export const QUALITIES = ['squalid', 'poor', 'modest', 'comfortable', 'wealthy', 'aristocratic'];
export const SERVICE_KINDS = ['bed', 'meal', 'ale', 'wine', 'stabling', 'coach', 'ship', 'toll', 'messenger', 'skilled work', 'unskilled work', 'tending', 'spell', 'goods', 'other', 'debt'];

const cp = (list, name) => {
  const row = list.find((r) => r.name === name);
  if (!row) throw new Error(`service price not in the book's table: ${name}`);
  return row.costCp ?? row.rateCpPerMile ?? row.costPerDayCp;
};
const cap = (q) => q[0].toUpperCase() + q.slice(1);
const food = SERVICES.foodDrinkLodging;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const BOOK = "2024 Player's Handbook ch. 6";
/**
 * Work, by the hour. Skilled: 2 gp an hour, for a day's hire too (Zach, 2026-12-22), over the
 * book's 2 gp a day; a day is the book's eight hours of work. Untrained: the book's
 * 2 sp a day over a day's eight hours. An expert costs more (book), and it gives no figure:
 * the DM may name one, never under the skilled wage.
 */
export const WORK = ['skilled', 'untrained', 'expert'];
const SKILLED_HOUR_CP = 200;
const WORKDAY_HOURS = 8;
const UNTRAINED_DAY_CP = cp(SERVICES.hirelings, 'Untrained hireling');
export function wagePrice(work, hours, askedCp = 0) {
  if (!WORK.includes(work) || !(hours > 0)) return null;
  const unitCp = work === 'untrained' ? Math.ceil((UNTRAINED_DAY_CP * hours) / WORKDAY_HOURS) : SKILLED_HOUR_CP * hours;
  if (work === 'expert' && askedCp > unitCp) return { unitCp: askedCp, basis: 'unbased', source: `an expert's fee named by the DM, over the wage of ${coinWords(unitCp)}` };
  return { unitCp, basis: 'wage', source: `${plural(hours, 'hour')} of ${work === 'untrained' ? 'untrained' : 'skilled'} work` };
}

/** An ordinary healer's hour: an hour's skilled wage. What it mends is a proposal, kept by Zach 2026-12-22. */
export const TENDING = { costCp: SKILLED_HOUR_CP, die: 6, dice: 1, bonus: 2 };
/**
 * The spellcasting modifier of somebody who casts a spell of this level for pay, from the least
 * caster who could: a full caster has level N spells at class level 2N - 1. The standard array's
 * 15 with a background's +2 is 17, and each Ability Score Improvement (class levels 4 and 8) adds
 * 2, to 20 at most: +3 to 2nd level, +4 for 3rd and 4th, +5 from 5th.
 */
export function hiredCasterMod(spellLevel) {
  const casterLevel = Math.max(1, 2 * spellLevel - 1);
  const score = Math.min(20, 17 + (casterLevel >= 4 ? 2 : 0) + (casterLevel >= 8 ? 2 : 0));
  return Math.floor((score - 10) / 2);
}

const PRICED = {
  bed: (n, q) => ({ unitCp: cp(food, `Inn Stay per Day — ${cap(q)}`), label: `a ${q} bed${n > 1 ? `, ${n} nights` : ' for the night'}` }),
  meal: (n, q) => ({ unitCp: cp(food, `Meal — ${cap(q)}`), label: n > 1 ? `${n} ${q} meals` : `a ${q} meal` }),
  ale: (n) => ({ unitCp: cp(food, 'Ale (mug)'), label: plural(n, 'mug of ale', 'mugs of ale') }),
  wine: (n, q) => (['wealthy', 'aristocratic'].includes(q)
    ? { unitCp: cp(food, 'Wine (bottle) — Fine'), label: plural(n, 'bottle of fine wine', 'bottles of fine wine') }
    : { unitCp: cp(food, 'Wine (bottle) — Common'), label: plural(n, 'bottle of common wine', 'bottles of common wine') }),
  stabling: (n) => ({ unitCp: cp(TACK, 'Stabling (per day)'), label: `stabling, ${plural(n, 'day')}` }),
  coach: (n) => ({ unitCp: cp(SERVICES.travel, 'Coach ride between towns'), label: `a coach ride of ${plural(n, 'mile')}` }),
  ship: (n) => ({ unitCp: cp(SERVICES.travel, "Ship's passage"), label: `passage by ship, ${plural(n, 'mile')}` }),
  toll: (n) => ({ unitCp: cp(SERVICES.travel, 'Road or gate toll'), label: n > 1 ? `${n} tolls` : 'the toll' }),
  messenger: (n) => ({ unitCp: cp(SERVICES.hirelings, 'Messenger'), label: `a messenger, ${plural(n, 'mile')}` }),
  'skilled work': (n) => ({ unitCp: SKILLED_HOUR_CP * WORKDAY_HOURS, label: `skilled work, ${plural(n, 'day')}` }),
  'unskilled work': (n) => ({ unitCp: cp(SERVICES.hirelings, 'Untrained hireling'), label: `unskilled work, ${plural(n, 'day')}` }),
  tending: () => ({ unitCp: TENDING.costCp, label: "a healer's tending" }),
};

/** Those of them that rest on the wage and not on the book's table. */
const BY_WAGE = { tending: '1 hour of skilled work', 'skilled work': `${WORKDAY_HOURS} hours of skilled work a day` };

const SPELL_ROW = (level) => ['Cantrip', 'Level 1', 'Level 2', 'Level 3', 'Levels 4–5', 'Levels 4–5', 'Levels 6–8', 'Levels 6–8', 'Levels 6–8', 'Level 9'][level];

/** The price of one of these, with its name in plain words and what it rests on; null when nothing settles it. */
export function bookPrice(service, { count = 1, quality = 'modest', spell = null } = {}) {
  if (service === 'spell') {
    const known = lookupSpell(spell);
    if (!known) return null;
    // "If a spell has expensive components, add the cost of those components."
    const partsCp = (Number(known.material?.costGp) || 0) * 100;
    return { unitCp: cp(SERVICES.spellcasting, SPELL_ROW(known.level)) + partsCp, label: `a casting of ${String(spell).trim()}${partsCp ? `, its ${coinWords(partsCp)} of components included` : ''}`, level: known.level, basis: 'book', source: `${BOOK}, Spellcasting Services` };
  }
  if (!PRICED[service]) return null;
  return { ...PRICED[service](count, QUALITIES.includes(quality) ? quality : 'modest'), ...(BY_WAGE[service] ? { basis: 'wage', source: BY_WAGE[service] } : { basis: 'book', source: BOOK }) };
}

const PLAIN = new Map([...food, ...MOUNTS, ...TACK, ...DRAWN_VEHICLES, ...SHIPS, ...Object.values(FOCUSES).flat()].map((r) => [r.name.toLowerCase(), r.costCp]));
const PLAIN_WORDS = new Map([...PLAIN].map(([name, costCp]) => [nameWords(name), costCp]));
/** Something the DM calls a service that has a price of its own: { unitCp, basis, source, goods }, or null. */
export function listedPrice(what) {
  const key = String(what || '').toLowerCase().trim().replace(/^(?:an?|the|some) /, '');
  const plain = PLAIN.get(key) ?? PLAIN_WORDS.get(nameWords(key)) ?? { bread: 2, 'loaf of bread': 2, cheese: 10, 'wedge of cheese': 10 }[key];
  if (plain != null) return { unitCp: plain, basis: 'book', source: BOOK, goods: true };
  const chapter = chapterEntry(key);
  const item = lookupItemByName(key) ?? lookupItemByName(chapter?.name) ?? lookupItemByName(olderBookName(key));
  if (item && item.basis !== 'unbased') return { unitCp: itemCp(item), basis: item.basis, source: item.source, goods: true, shelved: true };
  if (chapter) return { unitCp: chapter.costCp, basis: 'book', source: BOOK, goods: true };
  const trade = tradeGood(key) ?? poisonPrice(key);
  if (trade) return { unitCp: trade.costCp, basis: 'book', source: trade.source, goods: true };
  const row = catalogueEntry(key);
  return row ? { unitCp: row.costCp, basis: 'catalogue', source: catalogueSource(row), goods: row.kind !== 'service' } : null;
}

// ── What a place of this size has ──────────────────────────────────────────

/**
 * The 2024 Dungeon Master's Guide, Settlements by Size: a village (to 500 people), a town (to
 * 5,000), a city; and the dearest thing likely to be for sale there. Spells: the highest cast for
 * pay (Player's Handbook). Magic: common in a town or city, uncommon and rare in a city, rarer
 * in no ordinary shop (2024 rules, Magic Item Values by Rarity).
 */
const SETTLEMENT = {
  village: { maxCp: 20 * 100, spell: 2, magicUpTo: null },
  town: { maxCp: 2000 * 100, spell: 5, magicUpTo: 'common' },
  city: { maxCp: 200000 * 100, spell: 9, magicUpTo: 'rare' },
};
/** A hamlet, and a lone inn or shop on the road, are the book's village; a small town is its town. */
const settlementOf = (size) => SETTLEMENT[size === 'city' ? 'city' : ['town', 'small town'].includes(size) ? 'town' : 'village'];
export const maxItemCp = (size) => settlementOf(size).maxCp;
/** Over its limit, a village's apothecary still sells this one thing (Zach, 2026-12-22). */
export const HERBALIST_SELLS = 'Potion of Healing';
/** What a shop of this kind may stock there: `also` is let past the two limits, and one of each of `keeps` is always on the shelf where the limit allows it. */
export const stockLimits = (size, shopType) => { const { maxCp, magicUpTo } = settlementOf(size); return { maxCp, magicUpTo, also: shopType === 'alchemist' ? [HERBALIST_SELLS] : [], keeps: componentsOf(shopType) }; };

/** The highest spell anybody casts for pay in a place of this size. */
export const highestSpell = (rank) => settlementOf(rank).spell;

// ── Healing ────────────────────────────────────────────────────────────────

/** An ordinary healer's hour, rolled: { amount, dice }. */
export function rollTending() {
  const r = roll(TENDING.die, TENDING.dice, { reason: "a healer's tending" });
  return { amount: r.total + TENDING.bonus, dice: `${TENDING.dice}d${TENDING.die}+${TENDING.bonus}` };
}

/** What a spell cast for pay heals, by its own words in the spell catalog: { amount, dice }, or null when it heals nothing. */
export function rollHiredSpell(spell) {
  const known = lookupSpell(spell);
  const text = known?.description || '';
  const m = text.match(/\bregains? (\d+)d(\d+)(?: hit points)?( (?:plus|\+) your spell\w* (?:ability )?modifier)?/i);
  if (m) {
    const r = roll(Number(m[2]), Number(m[1]), { reason: `${spell} cast for pay` });
    const mod = m[3] ? hiredCasterMod(known.level) : 0;
    return { amount: r.total + mod, dice: `${m[1]}d${m[2]}${mod ? `+${mod}` : ''}` };
  }
  const flat = text.match(/\b(?:regains?|restoring|restores?) (\d+) hit points/i);
  return flat ? { amount: Number(flat[1]), dice: flat[1] } : null;
}

/** The most each potion can give back (2024 book). A plain "potion" is a Potion of Healing. */
const POTIONS = [[/supreme/i, 60], [/superior/i, 40], [/greater/i, 28], [/potion|elixir/i, 10], [/goodberr/i, 10]];
/** The most a healing named by this reason may give, or null when it is no potion. */
export const potionCeiling = (reason) => (/potion|elixir|goodberr/i.test(String(reason || '')) ? POTIONS.find(([re]) => re.test(reason))[1] : null);

// ── Shops ──────────────────────────────────────────────────────────────────

/** What every general shop keeps, by the size of the place: how many of each. Proposal. */
const BASICS = {
  site: { Rations: 5, Torch: 10, Rope: 1, Waterskin: 1 },
  hamlet: { Rations: 5, Torch: 10, Rope: 1, Waterskin: 1 },
  village: { Rations: 10, Torch: 20, Rope: 2, Waterskin: 2, Tinderbox: 2 },
  'small town': { Rations: 20, Torch: 40, Rope: 4, Waterskin: 4, Tinderbox: 4, Oil: 10 },
  town: { Rations: 40, Torch: 80, Rope: 8, Waterskin: 8, Tinderbox: 8, Oil: 20 },
  city: { Rations: 100, Torch: 200, Rope: 20, Waterskin: 20, Tinderbox: 20, Oil: 50 },
};
export const basicsFor = (size) => BASICS[size] || BASICS.site;

/** How well stocked a place's shops are. Proposal. */
export const PROSPERITY_BY_SIZE = { site: 'poor', hamlet: 'poor', village: 'modest', 'small town': 'comfortable', town: 'comfortable', city: 'wealthy' };

/** The 2024 Dungeon Master's Guide, Random Shops, 1d20 in its order. */
export const RANDOM_SHOPS = ['pawnshop', 'apothecary', 'grocer', 'delicatessen', 'potter', 'undertaker', 'bookstore', 'moneylender', 'armorer', 'chandler',
  'smithy', 'carpenter', 'weaver', 'jeweler', 'baker', 'mapmaker', 'tailor', 'ropemaker', 'mason', 'scribe'];
/** Those that keep a shelf the game can open; the rest are trades. A tanner and a magic shop are not on the table, so none is rolled. */
const SHELF = { apothecary: 'alchemist', armorer: 'blacksmith', smithy: 'blacksmith', jeweler: 'jeweler', tailor: 'tailor' };
/** How many times the table is rolled. The book does not say: proposal. A city has every row. */
const SHOP_ROLLS = { hamlet: 1, village: 3, 'small town': 8, town: 20 };
/** Which shops stand in a place that has any, beside its general shop, rolled once: { types, trades }. */
export function rollShops(size) {
  const rows = new Set(size === 'city' ? RANDOM_SHOPS : Array.from({ length: SHOP_ROLLS[size] || 0 }, () => RANDOM_SHOPS[roll(20, 1, { reason: 'which shop the place has' }).total - 1]));
  // A great city has a shop for magic besides (Zach, LQ10 and LQ21).
  return { types: [...new Set(['general', ...[...rows].filter((r) => SHELF[r]).map((r) => SHELF[r]), ...(size === 'city' ? ['magic'] : [])])], trades: [...rows].filter((r) => !SHELF[r]) };
}

// ── Coins ──────────────────────────────────────────────────────────────────

/** Copper in words: "2 gp, 5 sp". */
export function coinWords(totalCp) {
  const n = Math.max(0, Math.round(Number(totalCp) || 0));
  const parts = [[Math.floor(n / 100), 'gp'], [Math.floor((n % 100) / 10), 'sp'], [n % 10, 'cp']].filter(([x]) => x > 0).map(([x, u]) => `${x} ${u}`);
  return parts.join(', ') || 'nothing';
}
/** What an item costs, in copper. */
export const itemCp = (i) => Math.round((Number(i?.price_gp) || 0) * 100 + (Number(i?.price_sp) || 0) * 10 + (Number(i?.price_cp) || 0));

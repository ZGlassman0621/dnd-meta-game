/**
 * What a service costs and what a healer's hands can do (docs/pm/engine-gaps, 2026-12-22).
 * Pure: no database, no model. The dice go through utils/rng.js.
 *
 * Prices are the 2024 book's (data/equipment2024.js SERVICES). The book has no price and no
 * amount for an ordinary healer, nor a list of what shops a place has: those numbers are
 * starting proposals, marked so, for play and Zach to tune.
 */
import { SERVICES, TACK } from '../../data/equipment2024.js';
import { lookupSpell } from '../../data/spellCatalog.js';
import { roll } from '../../utils/rng.js';

export const QUALITIES = ['squalid', 'poor', 'modest', 'comfortable', 'wealthy', 'aristocratic'];
export const SERVICE_KINDS = ['bed', 'meal', 'ale', 'wine', 'stabling', 'coach', 'ship', 'toll', 'messenger', 'skilled work', 'unskilled work', 'tending', 'spell', 'other', 'debt'];

const cp = (list, name) => {
  const row = list.find((r) => r.name === name);
  if (!row) throw new Error(`service price not in the book's table: ${name}`);
  return row.costCp ?? row.rateCpPerMile ?? row.costPerDayCp;
};
const cap = (q) => q[0].toUpperCase() + q.slice(1);
const food = SERVICES.foodDrinkLodging;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** An ordinary healer's hour: a skilled hireling's pay (book), as no price of its own is given. Proposal. */
export const TENDING = { costCp: cp(SERVICES.hirelings, 'Skilled hireling'), die: 6, dice: 1, bonus: 2 };
/** The spellcasting modifier of somebody who casts for pay. Proposal. */
export const HIRED_CASTER_MOD = 3;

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
  'skilled work': (n) => ({ unitCp: cp(SERVICES.hirelings, 'Skilled hireling'), label: `skilled work, ${plural(n, 'day')}` }),
  'unskilled work': (n) => ({ unitCp: cp(SERVICES.hirelings, 'Untrained hireling'), label: `unskilled work, ${plural(n, 'day')}` }),
  tending: () => ({ unitCp: TENDING.costCp, label: "a healer's tending" }),
};

const SPELL_ROW = (level) => ['Cantrip', 'Level 1', 'Level 2', 'Level 3', 'Levels 4–5', 'Levels 4–5', 'Levels 6–8', 'Levels 6–8', 'Levels 6–8', 'Level 9'][level];

/** The book's price of one of these, with its name in plain words; null when the book has none. */
export function bookPrice(service, { count = 1, quality = 'modest', spell = null } = {}) {
  if (service === 'spell') {
    const known = lookupSpell(spell);
    return known ? { unitCp: cp(SERVICES.spellcasting, SPELL_ROW(known.level)), label: `a casting of ${String(spell).trim()}`, level: known.level } : null;
  }
  return PRICED[service] ? PRICED[service](count, QUALITIES.includes(quality) ? quality : 'modest') : null;
}

/** The highest spell anybody casts for pay in a place of this size (book: villages to 2nd, towns to 5th, a city to 9th). */
export const highestSpell = (rank) => (rank === 'city' ? 9 : ['town', 'small town'].includes(rank) ? 5 : ['village', 'site'].includes(rank) ? 2 : 0);

// ── Healing ────────────────────────────────────────────────────────────────

/** An ordinary healer's hour, rolled: { amount, dice }. */
export function rollTending() {
  const r = roll(TENDING.die, TENDING.dice, { reason: "a healer's tending" });
  return { amount: r.total + TENDING.bonus, dice: `${TENDING.dice}d${TENDING.die}+${TENDING.bonus}` };
}

/** What a spell cast for pay heals, by its own words in the spell catalog: { amount, dice }, or null when it heals nothing. */
export function rollHiredSpell(spell) {
  const text = lookupSpell(spell)?.description || '';
  const m = text.match(/\bregains? (\d+)d(\d+)(?: hit points)?( (?:plus|\+) your spell\w* (?:ability )?modifier)?/i);
  if (m) {
    const r = roll(Number(m[2]), Number(m[1]), { reason: `${spell} cast for pay` });
    const mod = m[3] ? HIRED_CASTER_MOD : 0;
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

/** Beside its general shop, the chance in 100 that a place has each other kind. Proposal. */
const OTHER_SHOPS = {
  village: { blacksmith: 30 },
  'small town': { blacksmith: 70, tailor: 30, tanner: 30, alchemist: 20 },
  town: { blacksmith: 100, tailor: 70, tanner: 70, alchemist: 60, jeweler: 30, magic: 5 },
  city: { blacksmith: 100, tailor: 100, tanner: 100, alchemist: 100, jeweler: 90, magic: 60 },
};
/** Which shops stand in a place that has any: rolled once. */
export function rollShops(size) {
  const others = Object.entries(OTHER_SHOPS[size] || {}).filter(([type, share]) => roll(100, 1, { reason: `does the place have: ${type}` }).total <= share);
  return ['general', ...others.map(([type]) => type)];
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

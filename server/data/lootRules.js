/**
 * The numbers of loot (loot-systems-review, Zach's rulings LQ1-LQ23, 2026-12-24).
 * Pure data and pure functions. A line marked PROPOSAL is a default that waits for Zach;
 * everything else is his ruling or the 2024 book. HOUSE marks a table rule of his that the
 * 2024 books do not have (docs/pm/loot-systems-review/BRIEF.md).
 */
import { MAGIC_VALUE_GP } from './priceBasis.js';

export const HOUSE = { floating: 'house rule LQ2', scroll: 'house rule LQ10b', durability: 'house rule LQ22', vestige: 'house rule LQ12', theft: 'house rule LQ23' };

// ── Tiers of treasure (section A3) ─────────────────────────────────────────
export const TIERS = {
  1: { levels: [1, 4], maxCr: 4, gems: [10, 50], art: [25, 25], magic: ['common', 'uncommon'] },
  2: { levels: [5, 10], maxCr: 10, gems: [50, 100], art: [25, 250], magic: ['uncommon', 'rare'] },
  3: { levels: [11, 16], maxCr: 16, gems: [500, 1000], art: [250, 750], magic: ['rare', 'very_rare'] },
  4: { levels: [17, 20], maxCr: 30, gems: [1000, 5000], art: [2500, 7500], magic: ['very_rare', 'legendary'] },
};
export const tierOf = (level) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
export const tierOfCr = (cr) => (cr >= 17 ? 4 : cr >= 11 ? 3 : cr >= 5 ? 2 : 1);
export const RARITIES = ['common', 'uncommon', 'rare', 'very_rare', 'legendary'];
/** Zach's rarity chart: the first level each is dealt at. */
export const RARITY_FROM = { common: 1, uncommon: 1, rare: 5, very_rare: 11, legendary: 17 };
/** How often each rarity is dealt, by tier: commons heaviest low down and never gone. PROPOSAL (the weights). */
export const RARITY_WEIGHT = {
  1: { common: 70, uncommon: 30 },
  2: { common: 30, uncommon: 50, rare: 20 },
  3: { common: 15, uncommon: 25, rare: 45, very_rare: 15 },
  4: { common: 10, uncommon: 15, rare: 20, very_rare: 40, legendary: 15 },
};
/** Coin, gems, art and magic in a planned find. PROPOSAL (the dice; the kinds and values are ruled). */
export const PLANNED = {
  chest: { coin: { 1: ['4d6', 'sp', '2d6', 'gp'], 2: ['4d6', 'gp', '2d10', 'sp'], 3: ['4d6x10', 'gp', '1d10', 'pp'], 4: ['4d6x100', 'gp', '2d10', 'pp'] }, gems: 0.35, art: 0.2, magic: 0.35 },
  boss: { coin: { 1: ['3d6', 'gp', '2d10', 'sp'], 2: ['4d6x10', 'gp', '2d10', 'sp'], 3: ['2d6x100', 'gp', '2d10', 'pp'], 4: ['2d6x1000', 'gp', '1d10x10', 'pp'] }, gems: 0.5, art: 0.35, magic: 1 },
  hoard: { coin: { 1: ['6d6x100', 'cp', '3d6x10', 'gp'], 2: ['2d6x1000', 'sp', '6d6x100', 'gp'], 3: ['4d6x1000', 'gp', '5d6x100', 'pp'], 4: ['12d6x1000', 'gp', '8d6x1000', 'pp'] }, gems: 1, art: 1, magic: 3 },
};
/** One container in this many is trapped, one in this many locked. PROPOSAL (LQ15 says "somewhat rare"). */
export const TRAPPED = 0.12;
export const LOCKED = 0.3;
/** A magic find is cursed this often. PROPOSAL (LQ4 says rare). */
export const CURSED = 0.03;
/** The books that name firearms call them renaissance arms: dealt this often against anything else. */
export const FIREARM = /\b(?:pistol|musket|firearm|rifle|gun)\b/i;
export const FIREARM_WEIGHT = 0.05;

// ── Pockets (LQ1) ──────────────────────────────────────────────────────────
export const POCKETS = {
  commoner: { coin: [['1d6', 'cp']], maybe: { chance: 0.33, coin: ['1d2', 'sp'] }, things: ['Pocketknife', 'Bread Crusts', 'Lucky Charm'] },
  guard: { coin: [['2d6', 'sp'], ['1d4', 'gp']], things: ['Waterskin', 'Dice Set', 'Rations'] },
  merchant: { coin: [['2d10', 'gp']], things: ['Signet Ring', 'Fine Cloak'], hook: 0.35 },
};
const MERCHANT = /\b(?:merchant|noble|lord|lady|baron|count(?:ess)?|duke|duchess|guild|agent|banker|trader|factor|courtier|spy|envoy|magistrate|steward|jeweler|moneylender)/i;
const GUARD = /\b(?:guard|bandit|soldier|thug|scout|veteran|knight|captain|mercenary|cultist|raider|brigand|pirate|warrior|sergeant|archer|watch(?:man|woman)?|assassin|mage|priest|acolyte|hobgoblin|goblin|orc|kobold|bugbear|gnoll|gladiator|berserker|fanatic|tribal)/i;
/** The social tier of somebody by what they are: their name, block and trade. */
export const socialTier = (words) => (MERCHANT.test(words) ? 'merchant' : GUARD.test(words) ? 'guard' : 'commoner');
/** Creatures that carry no pockets: what they yield is on the body. */
export const NO_POCKETS = /\b(?:beast|swarm|ooze|plant|elemental|monstrosity|dragon|construct|aberration)\b/i;
/** Something is hidden on one body in this many, and only Investigation finds it. PROPOSAL (chance and DC). */
export const HIDDEN = { chance: 0.15, dc: 13, where: ['a false boot heel', 'the lining of the coat', 'a slit in the belt', 'the hollow pommel of a knife'] };

// ── Time (LQ14). PROPOSAL: nobody has ruled the minutes; seconds for pockets are ruled ──
export const MINUTES = { pockets: 0, room: 10, hoard: 30, harvest: 20, lock: 1, identify: 10 };

// ── Handling, identifying (LQ3), notches (LQ22), scrolls (LQ10b) ───────────
export const NOTCHES = { mundane: 3, magic: 5, worn: 2, penalty: 1, repairShare: 0.1 };
export const CORROSIVE = /\b(?:acid|fire|corros|rust)/i;
export const CORRODERS = /\b(?:rust monster|black pudding|gray ooze|grey ooze)\b/i;
export const scrollDc = (level) => 10 + (Number(level) || 0);

// ── Harvest (LQ19) ─────────────────────────────────────────────────────────
/** What a body gives. `dc` by how delicate it is, inside the ruled 10-15. */
export const HARVEST = [
  { match: /\brats?\b|\bweasel|\bbat\b/i, parts: [{ name: 'Rat Meat', dc: 10, meat: 1, cp: 1 }, { name: 'Rat Fur', dc: 10, cp: 5 }, { name: 'Small Bones', dc: 10, cp: 1 }] },
  { match: /giant eagle|\beagle|\bhawk|\bowl|\braven|griffon|hippogriff|roc\b/i, parts: [{ name: 'Great Feathers', dc: 12, cp: 500, use: 'arrows, cloaks and things of the air' }, { name: 'Talons', dc: 12, cp: 200 }, { name: 'Raw Meat', dc: 10, meat: 3, cp: 30 }] },
  { match: /snake|spider|scorpion|wasp|centipede|wyvern|serpent/i, parts: [{ name: 'Venom Gland', dc: 15, cp: 2500, use: 'poisons and antitoxin' }, { name: 'Shed Skin', dc: 12, cp: 100 }] },
  { match: /dragon|drake/i, parts: [{ name: "Dragon's Blood", dc: 15, cp: 25000, use: 'quenching a blade' }, { name: 'Dragon Scales', dc: 15, cp: 50000, use: 'armor' }, { name: 'Dragon Teeth', dc: 13, cp: 10000 }] },
  { match: /bear|owlbear|boar|bull|rhino|elephant|mammoth|crocodile|ankheg|bulette/i, parts: [{ name: 'Thick Hide', dc: 13, cp: 1000, use: 'armor' }, { name: 'Claws and Teeth', dc: 11, cp: 200 }, { name: 'Raw Meat', dc: 10, meat: 10, cp: 100 }] },
  { match: /deer|elk|stag|goat|moose/i, parts: [{ name: 'Antlers', dc: 11, cp: 200 }, { name: 'Pelt', dc: 12, cp: 200 }, { name: 'Raw Meat', dc: 10, meat: 8, cp: 80 }] },
  { match: /wolf|worg|panther|lion|tiger|cat|dog|hyena|jackal|fox|dire/i, parts: [{ name: 'Pelt', dc: 12, cp: 200 }, { name: 'Claws and Teeth', dc: 11, cp: 100 }, { name: 'Raw Meat', dc: 10, meat: 4, cp: 40 }] },
];
export const HARVEST_ANY = [{ name: 'Hide', dc: 12, cp: 100 }, { name: 'Raw Meat', dc: 10, meat: 3, cp: 30 }, { name: 'Bones', dc: 10, cp: 10 }];
export const partsOf = (words) => HARVEST.find((h) => h.match.test(words))?.parts || HARVEST_ANY;
/** What a natural 1 costs, by what was being cut. PROPOSAL. */
export const HARVEST_BOTCH = {
  venom: { dice: '1d6', type: 'poison', says: 'the gland bursts over the hands' },
  other: { dice: '1d4', type: 'slashing', says: 'the knife slips into the hand' },
};

// ── Craftsmen (LQ11) and upgrades (LQ12). Workweek: five days, 2024 ────────
export const WORKWEEK = 5;
export const CRAFT = {
  common: { gp: 50, weeks: 1, cr: [1, 3] }, uncommon: { gp: 200, weeks: 2, cr: [4, 8] }, rare: { gp: 2000, weeks: 10, cr: [9, 12] },
  very_rare: { gp: 20000, weeks: 25, cr: [13, 18] }, legendary: { gp: 100000, weeks: 50, cr: [19, 30] },
};
export const craftOf = (rarity, consumable = false) => { const c = CRAFT[rarity]; return c && { gp: consumable ? c.gp / 2 : c.gp, days: Math.ceil((consumable ? c.weeks / 2 : c.weeks) * WORKWEEK), cr: c.cr }; };
/** +1 is Uncommon, +2 Rare, +3 Very Rare: what stands between two of them. */
export const PLUS_RARITY = { 1: 'uncommon', 2: 'rare', 3: 'very_rare' };
export function upgradeCost(from, to) {
  const a = CRAFT[PLUS_RARITY[from]] || { gp: 0, weeks: 0 }; const b = CRAFT[PLUS_RARITY[to]];
  return b ? { gp: b.gp - a.gp, days: (b.weeks - a.weeks) * WORKWEEK, rarity: PLUS_RARITY[to] } : null;
}
/** How it was made better leaves a mark on it. */
export const PERKS = {
  dragonfire: { ingredient: /dragon|fire|flame|ember|elemental forge/i, says: 'dim light on command, or once a turn 1d4 more fire damage on a hit', dice: '1d4', type: 'fire' },
  temple: { ingredient: /bless|temple|holy|sacred|consecrat/i, says: 'counts as silvered, and glows near undead and fiends', silvered: true },
  storm: { ingredient: /storm|thunder|lightning|star/i, says: 'Thunderwave or Misty Step, once per long rest', spells: ['Thunderwave', 'Misty Step'] },
};
export const perkFor = (ingredient) => Object.keys(PERKS).find((k) => PERKS[k].ingredient.test(String(ingredient || ''))) || null;
export const VESTIGE = { dormant: { plus: 1, next: 'awakened' }, awakened: { plus: 2, next: 'exalted' }, exalted: { plus: 3, next: null } };

// ── Selling (LQ6), hauling (LQ7) ───────────────────────────────────────────
export const BROKER_SHARE = 0.5;
export const SALE = { gp: 25, days: WORKWEEK };
/** Xanathar's shape: the check sets the offer, 50 to 150 percent. PROPOSAL (where the bands fall). */
export const saleOffer = (total) => (total >= 21 ? 1.5 : total >= 16 ? 1.25 : total >= 11 ? 1 : total >= 6 ? 0.75 : 0.5);
export const SHADY_AT = 5;
/**
 * The death fee (Zach, 2026-12-24): a tenth of banked gold, deeds and official accounts as they pass to an heir. What is
 * carried off the body is not taxed. The rate is Zach's. The two difficulties and the cut for talking it down are
 * PROPOSALS awaiting him.
 */
export const DEATH_FEE = { rate: 0.1, negotiateDc: 15, negotiateCut: 0.5, smuggleDc: 15 };
export const COIN_FREE = 1000;
export const COINS_PER_LB = 50;
export const BAG = { name: 'Bag of Holding', lb: 500, own: 15, levels: [3, 4] };
/** What buyers have in hand, by the size of the place, in gold. PROPOSAL beyond "a small-town smith does not have 500 gp". */
export const PURSES = { broker: 2500, collector: 5000, fence: 1500, planar: 20000, temple: 3000, academy: 5000, faction: 3000 };

/** Sessions before somebody thinks to talk over the terms again. PROPOSAL (LQ9 says every few). */
export const AGREE_EVERY = 4;
/** As far as anybody can be talked up from what they first offered. PROPOSAL. */
export const HAGGLE_MOST = 2;

/** As much as an ordinary thing handed over in play may be worth: 50 gp. PROPOSAL. */
export const GIFT_CP = 5000;

/** An item's worth in copper: its own price, else the chart's for its rarity. */
export const worthCp = (item) => Math.round((Number(item?.price_gp) || 0) * 100 + (Number(item?.price_sp) || 0) * 10 + (Number(item?.price_cp) || 0)) || (item?.magic ? (MAGIC_VALUE_GP[item.rarity] || 0) * 100 : 0);

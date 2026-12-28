/**
 * Where an item's price comes from (docs/pm/economy-basis, 2026-12-22). In order:
 *   book       the 2024 books: the equipment chapter, the magic item values, the gem tables;
 *              then an earlier book, named as such, for a thing the 2024 books dropped
 *   catalogue  Aurora's Whole Realms Catalogue (aurorasCatalogue.js): from an old edition, so only a
 *              guide for what no sourcebook covers (Zach, 2026-12-22)
 *   wage       hours of work (services only: campaignBuilder/serviceRules.js)
 *   unbased    none of these has it: the number is the game's or the DM's own, and says so
 */
import { ADVENTURING_GEAR, AMMUNITION, ARMOR, CRAFTING, SHIELD, TOOLS, WEAPONS } from './equipment2024.js';
import { catalogueEntry, catalogueSource, nameWords } from './aurorasCatalogue.js';

export const BASES = ['book', 'catalogue', 'wage', 'unbased'];

const CHAPTER = new Map([...WEAPONS, ...ARMOR, SHIELD, ...TOOLS, ...ADVENTURING_GEAR, ...AMMUNITION].map((r) => [r.name.toLowerCase(), r.costCp]));
/** Three weapons in that module come from setting books. */
const SETTING = { yklwa: 'Tomb of Annihilation', 'double-bladed scimitar': 'Eberron: Rising from the Last War', hoopak: 'Dragonlance: Shadow of the Dragon Queen' };
/** The same thing under the shop tables' own name. */
const SAME_AS = {
  "traveler's clothes": "clothes, traveler's", 'fine clothes': 'clothes, fine', 'costume clothes': 'costume', 'winter blanket': 'blanket',
  'belt pouch': 'pouch', 'scroll case (leather)': 'case, map or scroll', 'acid (vial)': 'acid', "alchemist's fire (flask)": "alchemist's fire",
  'holy water (flask)': 'holy water', 'basic poison (vial)': 'poison, basic',
};
const PACKS = new Set(["burglar's pack", "diplomat's pack", "dungeoneer's pack", "entertainer's pack", "explorer's pack", "priest's pack", "scholar's pack"]);
const CHAPTER_WORDS = new Map([...CHAPTER.keys()].map((k) => [nameWords(k), k]));
/** The equipment chapter's row for a thing, its words in any order ("hooded lantern"), whether or not a shop stocks it: { name, costCp }, or null. */
export function chapterEntry(name) {
  const key = CHAPTER_WORDS.get(nameWords(name));
  return key && !SETTING[key] ? { name: key, costCp: CHAPTER.get(key) } : null;
}
/** The 2024 Dungeon Master's Guide, Trade Goods: what each measure is worth. */
const TRADE_GOODS = [
  [1, '1 lb', 'wheat'], [2, '2 lb', 'flour', 'wheat flour'], [2, null, 'chicken'], [5, '1 lb', 'salt'], [10, '1 lb', 'iron', 'iron bar', 'iron ingot'], [10, 'sq yd', 'canvas', 'canvas cloth'],
  [50, '1 lb', 'copper', 'copper bar', 'copper ingot'], [50, 'sq yd', 'cotton', 'cotton cloth'], [100, '1 lb', 'ginger'], [100, null, 'goat'], [200, '1 lb', 'cinnamon'], [200, '1 lb', 'pepper', 'black pepper'], [200, null, 'sheep'],
  [300, '1 lb', 'cloves'], [300, null, 'pig'], [500, '1 lb', 'silver', 'silver bar', 'silver ingot'], [500, 'sq yd', 'linen', 'linen cloth'], [1000, '1 lb', 'silk', 'silk cloth'], [1000, null, 'cow'],
  [1500, '1 lb', 'saffron'], [1500, null, 'ox'], [5000, '1 lb', 'gold', 'gold bar', 'gold ingot'], [50000, '1 lb', 'platinum', 'platinum bar', 'platinum ingot'],
];
const TRADE_WORDS = new Map(TRADE_GOODS.flatMap(([costCp, unit, ...names]) => names.map((n) => [nameWords(n), { costCp, unit }])));
/** That table's row for a thing: { costCp, source }, or null. */
export function tradeGood(name) {
  const row = TRADE_WORDS.get(nameWords(name));
  return row ? { costCp: row.costCp, source: `2024 Dungeon Master's Guide trade goods${row.unit ? ` (per ${row.unit})` : ''}` } : null;
}
/** The 2024 rules' sample poisons (SRD 5.2.1 p. 197-198), in gold a dose. */
const POISONS_GP = {
  "assassin's blood": 150, 'burnt othur fumes': 500, 'crawler mucus': 200, 'carrion crawler mucus': 200, 'essence of ether': 300, malice: 250, 'midnight tears': 1500, 'oil of taggit': 400,
  'pale tincture': 250, 'purple worm poison': 2000, "spider's sting": 200, "lolth's sting": 200, 'serpent venom': 200, torpor: 600, 'truth serum': 150, 'wyvern poison': 1200,
};
const POISON_WORDS = new Map(Object.entries(POISONS_GP).map(([n, gp]) => [nameWords(n), gp]));
/** A poison's price from that list: { costCp, source }, or null. A gas that puts people to sleep is its Essence of Ether, whatever the catalogue asks. */
export function poisonPrice(name) {
  const gas = /\bsleep(?:ing)? gas\b/i.test(String(name));
  const gp = POISON_WORDS.get(nameWords(gas ? 'essence of ether' : name));
  return gp ? { costCp: gp * 100, source: `2024 rules, sample poisons${gas ? ': Essence of Ether' : ''} (per dose)` } : null;
}
/** What the shop tables sell under a name the catalogue does not use: its row for the same thing. */
const IN_CATALOGUE = {
  'leather satchel': 'rucksack, leather', 'leather gloves': 'gloves, working', 'leather boots': 'low boots, hard', 'silk robes': 'robe, silk',
  "scholar's robes": 'robe, wool', 'hat, wide-brimmed': 'hat', 'scarf, wool': 'scarf',
};
/** Printed in the 2014 Player's Handbook and not in the 2024 one (equipment.json _meta.extras_2014). */
const FROM_2014 = new Set(['abacus', 'chalk (1 piece)', 'clothes, common', 'common clothes', 'fishing tackle', 'hammer', 'hammer, sledge', 'hourglass', 'mess kit',
  "pick, miner's", 'piton', 'rope, silk (50 feet)', "scale, merchant's", 'sealing wax', 'signet ring', 'soap', 'spellbook', 'whetstone', 'wooden shield', 'saddlebags']);
const OLDER_WORDS = new Map([...FROM_2014].map((n) => [nameWords(n.replace(/ \(.*\)/, '')), n]));
/** The 2014 thing meant by these words in any order ("miner's pick", "a bar of soap"), under its shop name, or null. */
export const olderBookName = (name) => OLDER_WORDS.get(nameWords(String(name).toLowerCase().replace(/\b(?:bars?|pieces?|sticks?|coils?) of |\b50 (?:feet|ft\.?) of /g, '').replace(/\bsledgehammer/, 'sledge hammer'))) ?? null;

/** 2024 magic item values, in gold (SRD 5.2.1 p. 205-206). A consumable other than a scroll is half. */
export const MAGIC_VALUE_GP = { common: 100, uncommon: 400, rare: 4000, very_rare: 40000, legendary: 200000 };
const USED_UP = new Set(['walloping ammunition', 'candle of the deep', 'mystery key', 'perfume of bewitching', 'bead of nourishment', 'bead of refreshment', 'dust of disappearance',
  'dispelling ammunition', 'goading ammunition', 'lucky foot', 'evergreen fertilizer']);
/** "If a magic item incorporates an item that has a purchase cost, add that item's cost": the ones whose entry names it. */
const BUILT_ON = {
  'dagger of venom': 'dagger', 'javelin of lightning': 'javelin', 'trident of fish command': 'trident', 'mace of disruption': 'mace', 'mace of smiting': 'mace', 'mace of terror': 'mace',
  oathbow: 'longbow', 'scimitar of speed': 'scimitar', 'elven chain': 'chain shirt', 'glamoured studded leather': 'studded leather', 'plate armor of etherealness': 'plate', 'armor of invulnerability': 'plate',
  '+1 shield': 'shield', '+2 shield': 'shield', '+3 shield': 'shield', 'animated shield': 'shield', 'spellguard shield': 'shield', 'shield of expression': 'shield',
  '+1 greataxe': 'greataxe', '+1 longsword': 'longsword',
  "martialist's quarterstaff": 'quarterstaff', dissuader: 'quarterstaff', 'staff of the lost': 'quarterstaff', 'diamond staff': 'quarterstaff', 'grave reaper': 'sickle', 'mage breaker': 'dagger', "namer's needle": 'dagger',
};
/** What a cursed thing passes for, where that is not on the shelves under its own name. */
const PASSES_AS = { '+1 greataxe': 'uncommon', '+1 longsword': 'uncommon', 'scarab of protection': 'legendary', 'deck of many things': 'legendary',
  '+2 shield': 'rare', 'armor of resistance': 'rare', 'ring of free action': 'rare' };

/** The 2024 Dungeon Master's Guide gem tables, for the stones the shops carry. */
const GEMS_GP = {
  agate: 10, turquoise: 10, 'lapis lazuli': 10, moonstone: 50, onyx: 50, citrine: 50, quartz: 50, jade: 100, pearl: 100, garnet: 100, amber: 100,
  topaz: 500, 'star ruby': 1000, sapphire: 1000, 'star sapphire': 1000, 'black opal': 1000, jacinth: 5000, 'black star sapphire': 5000, 'flawless diamond': 5000,
};

const SPELL_NEEDS = {
  'silk flag': { gp: 100, spell: 'Dueling Ground' }, 'tiny hourglass': { gp: 500, spell: 'Hindsight' },
  'piece of adamantine': { gp: 500, spell: 'Invulnerability' }, 'polished scale': { gp: 600, spell: 'Summon Dinosaur' },
};

const scrollLevel = (key) => { const m = key.match(/^spell scroll \((?:(cantrip)|(?:level )?(\d)(?:st|nd|rd|th)?(?: level)?)\)$/); return m && (m[1] ? 'Cantrip' : Number(m[2])); };

function find(item) {
  const key = String(item.name).toLowerCase();
  const chapter = CHAPTER.get(key) ?? CHAPTER.get(SAME_AS[key]);
  if (chapter != null) return { cp: chapter, basis: 'book', source: SETTING[key] || "2024 Player's Handbook ch. 6" };
  const level = scrollLevel(key);
  if (level) return { cp: CRAFTING.scrollScribing.find((r) => r.level === level).costCp * 2, basis: 'book', source: '2024 rules: a scroll is worth twice its scribing' };
  // The Resurrection spell names a diamond worth this much; the gem table's own is the flawless one.
  if (key === 'diamond') return { cp: 100000, basis: 'book', source: "2024 Player's Handbook: the diamond Resurrection asks for" };
  // Arcana Unleashed names four things a spell needs and the least each is worth.
  if (SPELL_NEEDS[key]) return { cp: SPELL_NEEDS[key].gp * 100, basis: 'book', source: `Arcana Unleashed (2026): the ${key} ${SPELL_NEEDS[key].spell} asks for` };
  if (GEMS_GP[key]) return { cp: GEMS_GP[key] * 100, basis: 'book', source: "2024 Dungeon Master's Guide gemstones" };
  if (key === 'gem-studded bracelet') return { cp: 25000, basis: 'book', source: "2024 Dungeon Master's Guide art objects: a bejeweled gold bracelet" };
  if (PACKS.has(key)) return { basis: 'book', source: "2024 Player's Handbook ch. 6" };
  if (FROM_2014.has(key)) return { basis: 'book', source: "2014 Player's Handbook (not in the 2024 book)" };
  const row = catalogueEntry(IN_CATALOGUE[key] ?? item.name);
  return row ? { cp: row.costCp, basis: 'catalogue', source: catalogueSource(row) } : null;
}

const coins = (cp) => ({ price_gp: Math.floor(cp / 100), price_sp: Math.floor((cp % 100) / 10), price_cp: cp % 10 });

/** A shop-table item with its price settled by the order above, and the basis named. */
export function priced(item) {
  const hit = find(item);
  if (hit) return { ...item, ...(hit.cp == null ? {} : coins(hit.cp)), basis: hit.basis, source: hit.source };
  return { ...item, basis: 'unbased', source: 'no book or catalogue price' };
}

/** The same for magic: its value goes by its rarity. A cursed thing is sold as what it passes for. */
export function pricedMagic(item) {
  const magic = { ...item, magic: true };
  const as = String(item.cursed ? item.appears_as : item.name);
  const hit = find({ name: as });
  if (hit?.cp != null) return { ...magic, ...coins(hit.cp), basis: hit.basis, source: hit.source };
  const key = as.toLowerCase();
  const rarity = (item.cursed && PASSES_AS[key]) || item.rarity;
  const half = item.category === 'potion' || USED_UP.has(key);
  const cp = MAGIC_VALUE_GP[rarity] * (half ? 50 : 100) + (CHAPTER.get(BUILT_ON[key]) || 0);
  return { ...magic, ...coins(cp), basis: 'book', source: `2024 magic item values: ${rarity.replace('_', ' ')}${half ? ', used up' : ''}${BUILT_ON[key] ? `, with its ${BUILT_ON[key]}` : ''}` };
}

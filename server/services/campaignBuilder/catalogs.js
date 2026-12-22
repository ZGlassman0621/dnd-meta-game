/**
 * Closed lists, budgets and catalog lookups the campaign builder checks against.
 *
 * Every number here is either reused from a live module or mirrored from one
 * that does not export it. Each mirror names its source, and a test in
 * tests/campaign-builder-skeleton.test.js fails if the source drifts.
 */
import { budgetForRole, generateSkeleton } from '../dungeonSkeletonService.js';
import { catalogFromEntries, trapTierForLevel } from '../dungeonContentService.js';
import { BESTIARY_ENTRIES } from '../../data/bestiaryData.js';
import { SPELL_CATALOG } from '../../data/spellCatalog.js';
import { lookupItemByName } from '../../data/merchantLootTables.js';

// ── Agenda tiers ───────────────────────────────────────────────────────────
// Mirrors npcComplexityService.rollComplexityTier (d100: 1-20 / 21-80 /
// 81-100). Mirrored, not imported, because that roller is unseeded and its
// module opens the database. Live names kept: 'minor' is the personal motive,
// 'surface' is nothing hidden.
export const AGENDA_TIERS = ['significant', 'minor', 'surface'];

export function agendaTierForRoll(d100) {
  if (d100 <= 20) return 'significant';
  if (d100 <= 80) return 'minor';
  return 'surface';
}

// ── People ─────────────────────────────────────────────────────────────────
// The brief's roles, plus the roles the existing campaign plan already uses.
export const PERSON_ROLES = [
  'patron', 'rival', 'merchant', 'guide', 'companion_candidate',
  'ally', 'enemy', 'mentor', 'neutral',
];

/** Roles whose stat block is something the party may have to fight. */
export const HOSTILE_ROLES = ['rival', 'enemy'];

/** The nine alignments, spelled as the character creator spells them. */
export const ALIGNMENTS = [
  'Lawful Good', 'Neutral Good', 'Chaotic Good',
  'Lawful Neutral', 'True Neutral', 'Chaotic Neutral',
  'Lawful Evil', 'Neutral Evil', 'Chaotic Evil',
];

// ── Places ─────────────────────────────────────────────────────────────────
// The database column is free text. This is the union of the two lists the app
// already offers: locationGenerator.js's prompt and LocationsPage.jsx.
export const PLACE_TYPES = [
  'city', 'town', 'village', 'dungeon', 'ruins', 'temple', 'inn', 'landmark',
  'cave', 'forest', 'mountain', 'wilderness', 'fortress', 'other',
];
export const SETTLEMENT_TYPES = ['city', 'town', 'village'];
export const DANGER_SITE_TYPES = ['dungeon', 'ruins', 'cave', 'fortress'];

// ── Defeat (Zach, 2026-11-29) ──────────────────────────────────────────────
// What may happen to a party that loses a fight here. Every dangerous place
// and quest declares its own; the engine picks among them from what the
// winning enemies want. Death needs no declaring: it is always possible.
export const DEFEAT_OUTCOMES = ['death', 'captured', 'robbed', 'driven_off', 'spared'];

/** A creature that can bargain, take prisoners and accept a surrender. */
export const SENTIENT_MIN_INT = 6;
export function isSentient(block) {
  return Number(block?.abilities?.int) >= SENTIENT_MIN_INT;
}

// ── Approaches ─────────────────────────────────────────────────────────────
// How a way of bringing a quest to the player goes about it (campaign-fill
// brief, 2026-11-30). No two approaches of one quest share a method.
export const APPROACH_METHODS = ['violence', 'deceit', 'stealth', 'negotiation', 'trade', 'investigation', 'magic', 'aid'];

// ── Content tags (campaign-seed-ingestion brief, 2026-11-30) ────────────────
// What a quest asks the player to DO, however it is asked. 'kill' is people
// (anything that can bargain); 'hunt' is beasts and monsters.
export const CONTENT_TAGS = [
  'kill', 'hunt', 'capture', 'threaten', 'deceive', 'steal', 'betray', 'spy', 'sabotage',
  'aid', 'protect', 'escort', 'retrieve', 'deliver', 'investigate', 'negotiate',
];

/**
 * The tags of a moral kind (PM decision, campaign-secrets-knowledge brief). Refusing
 * a quest for good records these as lines, and later quests may not ask for one.
 * Refusing any other tag records nothing: the rest never close.
 */
export const MORAL_TAGS = ['kill', 'threaten', 'deceive', 'steal', 'betray', 'spy', 'sabotage'];

/** Plainest first: what a template quest is tagged with when nothing else says. */
const PLAINEST_TAGS = ['aid', 'investigate', 'retrieve', 'deliver', 'protect', 'escort', 'negotiate', 'hunt', 'spy', 'capture', 'sabotage', 'threaten', 'deceive', 'steal', 'betray', 'kill'];

/** Tags a job may still ask for, plainest first. Never empty: only a moral tag can be refused. */
export function openTags(refusedLines = []) {
  return PLAINEST_TAGS.filter((t) => !MORAL_TAGS.includes(t) || !(refusedLines || []).includes(t));
}

/** What clearing a place of these dangers asks of the player. */
export function fightTag(dangers) {
  return (dangers || []).some((d) => isSentient(monsterByKey(d?.monster))) ? 'kill' : 'hunt';
}

// ── Situation clock (Zach, 2026-11-29) ─────────────────────────────────────
// What a step of the clock shows the player. The kinds and counts are this
// module's own call.
export const CLOCK_KINDS = ['rumor', 'spoiled_goods', 'price_change', 'people_leave', 'closed_door', 'sign_of_trouble'];
export const CLOCK_MIN_STEPS = 4;
export const CLOCK_STEP_DIE = 3;

// ── Checks ─────────────────────────────────────────────────────────────────
// Skills mirror rollRequestService.SKILL_ABILITY_MAP (that module opens the
// database); the rest are the six ability checks.
export const CHECK_NAMES = [
  'Acrobatics', 'Animal Handling', 'Arcana', 'Athletics', 'Deception',
  'History', 'Insight', 'Intimidation', 'Investigation', 'Medicine', 'Nature',
  'Perception', 'Performance', 'Persuasion', 'Religion', 'Sleight of Hand',
  'Stealth', 'Survival',
  'Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma',
];

// Difficulty numbers are the rungs of the live DM prompt's ladder
// (dmPromptBuilder.js, ROLL_REQUEST: 5 barely an obstacle, 15 difficult, 20
// very difficult, 25 nearly impossible; 30 is reserved for the legendary and is
// never in band here). Level tiers are dungeonContentService.trapTierForLevel
// (1-4 / 5-10 / 11+). Pairing a rung with a tier is this module's own call.
export const CHECK_DC_FLOOR = 5;
export const CHECK_DC_CEILING = { setback: 15, dangerous: 20, deadly: 25 };

export function checkBandForLevel(level) {
  const tier = trapTierForLevel(level);
  return { min: CHECK_DC_FLOOR, max: CHECK_DC_CEILING[tier], tier };
}

// ── Loot ───────────────────────────────────────────────────────────────────
// Rarity order, the level each rarity opens at, and the pick weights mirror
// RARITY_ORDER, filterByLevel and weightedRandomSelect in merchantLootTables.js
// (none exported). Commons are heaviest (Zach, 2026-11-08).
export const LOOT_TIERS = ['common', 'uncommon', 'rare', 'very_rare', 'legendary'];
export const LOOT_TIER_MIN_LEVEL = { common: 1, uncommon: 3, rare: 5, very_rare: 9, legendary: 13 };
export const LOOT_TIER_WEIGHT = { common: 6, uncommon: 3, rare: 1, very_rare: 0.5, legendary: 0.25 };

/** Rarity weights open at a level. */
export function lootWeightsForLevel(level) {
  return Object.fromEntries(
    LOOT_TIERS.filter((t) => level >= LOOT_TIER_MIN_LEVEL[t]).map((t) => [t, LOOT_TIER_WEIGHT[t]])
  );
}

// ── Encounter budget ───────────────────────────────────────────────────────
/** A picker that always takes the first option: pins the dungeon skeleton. */
const firstOption = (list) => list[0];

/**
 * The whole fight budget of one default dungeon at this level, in party XP.
 * It is summed from the dungeon skeleton itself, so the room count and the
 * per-room numbers stay that module's. The total does not depend on the picks:
 * every default dungeon has one entrance, one boss and one treasure room, and
 * corridors and chambers carry the same budget.
 */
export function dungeonBudgetXp(level, partySize) {
  const { rooms } = generateSkeleton({ party: { level, size: partySize } }, { pickFn: firstOption });
  return rooms.reduce((sum, room) => sum + room.encounterBudgetXp, 0);
}

/** A chapter's budget: one default dungeon for each level in its band. */
export function chapterBudgetXp(band, partySize) {
  let total = 0;
  for (let level = band.min; level <= band.max; level++) total += dungeonBudgetXp(level, partySize);
  return total;
}

/** The largest single fight in a chapter: the boss-room budget at its top level. */
export function encounterCapXp(band, partySize) {
  return budgetForRole('boss', band.max, partySize);
}

// ── Catalog lookups: exact matches only, never a nearest guess ─────────────
/** Bestiary as { key, name, cr, xp }. */
export const MONSTERS = catalogFromEntries(BESTIARY_ENTRIES);

/** Every bestiary key, for a closed list. */
export const BESTIARY_KEYS = Object.keys(BESTIARY_ENTRIES);

/** The stat block for an exact bestiary key, or null. */
export function monsterByKey(key) {
  return typeof key === 'string' && Object.hasOwn(BESTIARY_ENTRIES, key) ? BESTIARY_ENTRIES[key] : null;
}

export function isSpell(name) {
  return typeof name === 'string' && Object.hasOwn(SPELL_CATALOG, name.trim().toLowerCase());
}

/** The loot-bank item with exactly this name, or null (the lookup itself also ignores a leading article). */
export function lootItem(name) {
  if (typeof name !== 'string') return null;
  const item = lookupItemByName(name.trim());
  return item?.name?.toLowerCase() === name.trim().toLowerCase() ? item : null;
}

// ── Required encounters an outline may ask for ─────────────────────────────
export const ENCOUNTER_KINDS = ['enemy_caster', 'monster'];

/** Does this bestiary entry satisfy a required encounter? */
export function satisfiesEncounter(required, key) {
  const entry = monsterByKey(key);
  if (!entry) return false;
  if (required.kind === 'enemy_caster') return !!entry.spellcasting;
  return key === required.monster;
}

/** Monsters that satisfy a required encounter inside the single-fight cap, cheapest first. */
export function encounterCandidates(required, capXp) {
  return MONSTERS
    .filter((m) => m.xp <= capXp && satisfiesEncounter(required, m.key))
    .sort((a, b) => a.xp - b.xp || (a.key < b.key ? -1 : 1));
}

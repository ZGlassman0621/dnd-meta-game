/**
 * The campaign skeleton roller: code decides what each chapter IS before anyone
 * writes it. Pure and seeded: the same inputs always give the same skeleton. No
 * model, no database, no stored rows.
 *
 * Era and region come only from the inputs. Nothing here names a year, a
 * region or a faction.
 *
 * An outline may fix any entry. Fixed entries are not rolled, and say so:
 * `origin: 'outline'` on a slot the outline required, `fixedFields` for the
 * fields it set, and `fixed: true` on bands, budgets, counts and names.
 */
import { XANATHAR_NAME_TABLES } from '../../data/xanatharNames.js';
import { dealXanatharName } from '../xanatharNameService.js';
import { createRoller } from './seededRoller.js';
import {
  AGENDA_TIERS, PERSON_ROLES, PLACE_TYPES, SETTLEMENT_TYPES, DANGER_SITE_TYPES,
  CLOCK_KINDS, CLOCK_MIN_STEPS, CLOCK_STEP_DIE,
  LOOT_TIERS, ENCOUNTER_KINDS, agendaTierForRoll, checkBandForLevel,
  chapterBudgetXp, encounterCapXp, encounterCandidates, lootWeightsForLevel,
  monsterByKey,
} from './catalogs.js';

export const DEFAULT_LEVELS_PER_BAND = 2;

/** Every chapter gets these roles unless a fixed count leaves no room. */
export const CORE_ROLES = ['patron', 'rival'];

const NAME_SPECIES = Object.keys(XANATHAR_NAME_TABLES);
const HUMAN_CULTURES = Object.keys(XANATHAR_NAME_TABLES.human);

const isInt = (n) => Number.isInteger(n);
const isText = (s) => typeof s === 'string' && s.trim().length > 0;

function requireThat(ok, message) {
  if (!ok) throw new TypeError(`campaign skeleton: ${message}`);
}

/** An outline typo must never be ignored: unknown keys are an error. */
function onlyKeys(obj, allowed, where) {
  requireThat(obj && typeof obj === 'object' && !Array.isArray(obj), `${where} must be an object`);
  for (const key of Object.keys(obj)) {
    requireThat(allowed.includes(key), `${where} has unknown key "${key}" (allowed: ${allowed.join(', ')})`);
  }
}

function checkInputs({ levelRange, year, region, partySize, seed, usedNames }) {
  requireThat(levelRange && isInt(levelRange.min) && isInt(levelRange.max), 'levelRange needs integer min and max');
  requireThat(levelRange.min >= 1 && levelRange.max <= 20 && levelRange.min <= levelRange.max, 'levelRange must sit inside 1-20');
  requireThat(isInt(year), 'year (the campaign era) is required and must be an integer');
  requireThat(isText(region), 'region is required');
  requireThat(isInt(partySize) && partySize >= 1, 'partySize must be a positive integer');
  requireThat(isText(seed) || isInt(seed), 'seed is required (string or integer)');
  requireThat(Array.isArray(usedNames) && usedNames.every(isText), 'usedNames must be a list of names');
}

// ── Level bands ────────────────────────────────────────────────────────────

/** Split a level range into bands, or take the outline's, which must tile it. */
export function splitBands(levelRange, fixedBands = null) {
  if (fixedBands) {
    requireThat(Array.isArray(fixedBands) && fixedBands.length > 0, 'outline.bands must be a non-empty list');
    let next = levelRange.min;
    for (const band of fixedBands) {
      requireThat(Array.isArray(band) && band.length === 2 && band.every(isInt), 'each outline band must be [min, max]');
      requireThat(band[0] === next && band[1] >= band[0], `outline bands must run on from level ${next} without gaps`);
      next = band[1] + 1;
    }
    requireThat(next === levelRange.max + 1, `outline bands must end at level ${levelRange.max}`);
    return fixedBands.map(([min, max]) => ({ min, max, fixed: true }));
  }
  const bands = [];
  for (let min = levelRange.min; min <= levelRange.max; min += DEFAULT_LEVELS_PER_BAND) {
    bands.push({ min, max: Math.min(min + DEFAULT_LEVELS_PER_BAND - 1, levelRange.max), fixed: false });
  }
  return bands;
}

// ── Outline ────────────────────────────────────────────────────────────────

const CHAPTER_KEYS = ['counts', 'quests', 'people', 'places', 'encounters', 'encounterBudgetXp', 'encounterCapXp', 'lootTiers', 'clock'];

function checkChapterOutline(outline, n) {
  const where = `outline.chapters[${n}]`;
  onlyKeys(outline, CHAPTER_KEYS, where);
  for (const key of ['quests', 'people', 'places', 'encounters']) {
    if (outline[key] !== undefined) requireThat(Array.isArray(outline[key]), `${where}.${key} must be a list`);
  }
  if (outline.counts !== undefined) {
    onlyKeys(outline.counts, ['sideQuests', 'people', 'places'], `${where}.counts`);
    for (const [key, value] of Object.entries(outline.counts)) {
      const least = key === 'sideQuests' ? 0 : 1;
      requireThat(isInt(value) && value >= least, `${where}.counts.${key} must be an integer of at least ${least}`);
    }
  }
  for (const spec of outline.quests || []) {
    onlyKeys(spec, ['kind', 'refusable'], `${where}.quests[]`);
    requireThat(['main', 'side'].includes(spec.kind), `${where}.quests[].kind must be main or side`);
    if (spec.refusable !== undefined) requireThat(typeof spec.refusable === 'boolean', `${where}.quests[].refusable must be true or false`);
  }
  requireThat((outline.quests || []).filter((q) => q.kind === 'main').length <= 1, `${where} may fix only one main quest`);
  for (const spec of outline.people || []) {
    onlyKeys(spec, ['role', 'agendaTier', 'recruitable', 'name', 'earliestChapter'], `${where}.people[]`);
    if (spec.role !== undefined) requireThat(PERSON_ROLES.includes(spec.role), `${where}.people[].role "${spec.role}" is not a role`);
    if (spec.agendaTier !== undefined) requireThat(AGENDA_TIERS.includes(spec.agendaTier), `${where}.people[].agendaTier "${spec.agendaTier}" is not a tier`);
    if (spec.recruitable !== undefined) requireThat(typeof spec.recruitable === 'boolean', `${where}.people[].recruitable must be true or false`);
    if (spec.name !== undefined) requireThat(isText(spec.name), `${where}.people[].name must be text`);
    if (spec.earliestChapter !== undefined) {
      requireThat(isInt(spec.earliestChapter) && spec.earliestChapter >= n, `${where}.people[].earliestChapter must be chapter ${n} or later`);
      requireThat(spec.agendaTier !== undefined && spec.agendaTier !== 'surface', `${where}.people[].earliestChapter needs a fixed agendaTier that carries a secret`);
    }
  }
  for (const spec of outline.places || []) {
    onlyKeys(spec, ['type', 'name'], `${where}.places[]`);
    if (spec.type !== undefined) requireThat(PLACE_TYPES.includes(spec.type), `${where}.places[].type "${spec.type}" is not a place type`);
    if (spec.name !== undefined) requireThat(isText(spec.name), `${where}.places[].name must be text`);
  }
  for (const spec of outline.encounters || []) {
    onlyKeys(spec, ['kind', 'monster'], `${where}.encounters[]`);
    requireThat(ENCOUNTER_KINDS.includes(spec.kind), `${where}.encounters[].kind "${spec.kind}" is not a kind`);
    if (spec.kind === 'monster') requireThat(monsterByKey(spec.monster), `${where}.encounters[].monster "${spec.monster}" is not in the bestiary`);
    else requireThat(spec.monster === undefined, `${where}.encounters[].monster only goes with kind monster`);
  }
  if (outline.clock !== undefined) {
    onlyKeys(outline.clock, ['steps'], `${where}.clock`);
    requireThat(isInt(outline.clock.steps) && outline.clock.steps >= 1, `${where}.clock.steps must be a positive integer`);
  }
  for (const key of ['encounterBudgetXp', 'encounterCapXp']) {
    if (outline[key] !== undefined) requireThat(isInt(outline[key]) && outline[key] >= 0, `${where}.${key} must be a non-negative integer`);
  }
  if (outline.lootTiers !== undefined) {
    onlyKeys(outline.lootTiers, LOOT_TIERS, `${where}.lootTiers`);
    for (const value of Object.values(outline.lootTiers)) requireThat(isInt(value) && value >= 0, `${where}.lootTiers counts must be non-negative integers`);
  }
}

function checkOutline(outline, chapterCount) {
  onlyKeys(outline, ['bands', 'chapters'], 'outline');
  if (outline.chapters === undefined) return;
  requireThat(outline.chapters && typeof outline.chapters === 'object' && !Array.isArray(outline.chapters), 'outline.chapters must be keyed by chapter number');
  for (const key of Object.keys(outline.chapters)) {
    const n = Number(key);
    requireThat(isInt(n) && n >= 1 && n <= chapterCount, `outline.chapters has "${key}", but the campaign has chapters 1-${chapterCount}`);
    checkChapterOutline(outline.chapters[key], n);
  }
}

/** Names an outline fixes, so the dealer never gives one to someone else. */
function outlineNames(outline) {
  return Object.values(outline.chapters || {})
    .flatMap((c) => [...(c.people || []), ...(c.places || [])])
    .map((s) => s.name)
    .filter(Boolean);
}

// ── Names ──────────────────────────────────────────────────────────────────

/**
 * Deals names through the existing Xanathar dealer. A place takes a dealt
 * family or clan name (or a personal name where the table has none) on its
 * own: the repo has no bank of place names, and none is invented here.
 */
export function createNameDealer(roller, usedNames) {
  const usedFirst = new Set();
  const usedFull = new Set();
  const use = (name) => {
    const full = name.toLowerCase().trim();
    usedFull.add(full);
    usedFirst.add(full.split(/\s+/)[0]);
  };
  usedNames.forEach(use);

  return (label, kind) => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const at = `${label}|name${attempt}`;
      const species = roller.pick(`${at}|species`, NAME_SPECIES);
      const gender = roller.pick(`${at}|gender`, ['female', 'male']);
      const humanCulture = species === 'human' ? roller.pick(`${at}|culture`, HUMAN_CULTURES) : null;
      const dealt = dealXanatharName({ species, gender, humanCulture, usedFirst, usedFull, rng: roller.rng(`${at}|deal`) });
      if (!dealt) continue;
      const name = kind === 'place' ? (dealt.suffix || dealt.personal) : dealt.fullName;
      if (usedFull.has(name.toLowerCase())) continue;
      use(name);
      return { name, table: dealt.table, species: kind === 'place' ? null : species, gender: kind === 'place' ? null : gender };
    }
    throw new Error('campaign skeleton: the name bank has no unused name left to deal');
  };
}

// ── Slots ──────────────────────────────────────────────────────────────────

/**
 * Lay out a list of slots: the outline's first, then rolled choices up to the
 * count. Each slot gets a label built from its choice rather than its position,
 * so fixing one slot leaves the rolls of the others alone.
 */
function layOut(specs, rolledChoices, choiceKey, count, fallback) {
  const open = [...rolledChoices];
  for (const spec of specs) {
    const i = open.indexOf(spec[choiceKey]);
    if (i >= 0) open.splice(i, 1);
  }
  const slots = specs.map((spec, i) => ({ spec, choice: spec[choiceKey] ?? open.shift() ?? fallback(`spec${i}`) }));
  while (slots.length < count) slots.push({ spec: null, choice: open.shift() ?? fallback(`extra${slots.length}`) });
  const seen = {};
  return slots.map(({ spec, choice }) => {
    seen[choice] = (seen[choice] || 0) + 1;
    return { spec, choice, label: `${choice}#${seen[choice]}` };
  });
}

function countFor(fixedCount, rolled, specCount, where) {
  if (fixedCount !== undefined) {
    requireThat(fixedCount >= specCount, `${where}: ${specCount} required entries do not fit a fixed count of ${fixedCount}`);
    return { value: fixedCount, fixed: true };
  }
  return { value: Math.max(rolled, specCount), fixed: false };
}

const fixedFieldsOf = (spec, fields) => (spec ? fields.filter((f) => spec[f] !== undefined) : []);

/** Quest slots: one main step, then side quests. */
function rollQuests({ id, band, outline, roller, at, where }) {
  const specs = outline.quests || [];
  const mainSpec = specs.find((q) => q.kind === 'main') || null;
  const sideSpecs = specs.filter((q) => q.kind === 'side');
  const sideCount = countFor(outline.counts?.sideQuests, roller.die(at('sideQuests'), 3), sideSpecs.length, `${where}.quests`);
  const weights = lootWeightsForLevel(band.min);
  const slot = (n, kind, spec) => ({
    id: `${id}-q${n}`,
    kind,
    refusable: spec?.refusable ?? (kind === 'side'),
    lootTier: roller.weighted(at(rewardLabel(n)), weights),
    origin: spec ? 'outline' : 'rolled',
    fixedFields: fixedFieldsOf(spec, ['kind', 'refusable']),
  });
  const quests = [slot(1, 'main', mainSpec)];
  for (let i = 0; i < sideCount.value; i++) quests.push(slot(i + 2, 'side', sideSpecs[i] || null));
  return { quests, sideCount };
}

/** The roll that picks quest n's reward tier. */
export const rewardLabel = (n) => `loot|q${n}`;

/** Loot budget: one pick per quest, plus enough commons that commons stay heaviest. */
function lootBudgetFor(quests, outline, where) {
  if (outline.lootTiers) {
    // A fixed budget decides what the quest slots hold: hand it out, best first.
    const tiers = Object.fromEntries(LOOT_TIERS.map((t) => [t, outline.lootTiers[t] ?? 0]));
    const purse = { ...tiers };
    for (const quest of quests) {
      const tier = [...LOOT_TIERS].reverse().find((t) => purse[t] > 0);
      requireThat(tier, `${where}.lootTiers holds fewer rewards than the chapter has quests (${quests.length})`);
      purse[tier]--;
      quest.lootTier = tier;
    }
    return { tiers, fixed: true };
  }
  const tiers = Object.fromEntries(LOOT_TIERS.map((t) => [t, quests.filter((q) => q.lootTier === t).length]));
  const most = Math.max(...LOOT_TIERS.filter((t) => t !== 'common').map((t) => tiers[t]));
  if (most > 0) tiers.common = Math.max(tiers.common, most + 1);
  return { tiers, fixed: false };
}

/** People slots, and one secret slot for each person whose tier demands one. */
function rollPeople({ id, number, totalChapters, outline, roller, at, addName, where }) {
  const specs = outline.people || [];
  const extraRoles = roller.shuffle(at('roles'), PERSON_ROLES.filter((r) => !CORE_ROLES.includes(r)));
  const count = countFor(outline.counts?.people, CORE_ROLES.length + 1 + roller.die(at('people'), 3), specs.length, `${where}.people`);
  const laidOut = layOut(specs, [...CORE_ROLES, ...extraRoles], 'role', count.value, (l) => roller.pick(at(`role|${l}`), PERSON_ROLES));
  const secrets = [];
  const people = laidOut.map(({ spec, choice: role, label }, i) => {
    const name = addName(`person|${label}`, 'person', spec?.name);
    const person = {
      id: `${id}-p${i + 1}`,
      role,
      recruitable: spec?.recruitable ?? (role === 'companion_candidate'),
      agendaTier: spec?.agendaTier ?? agendaTierForRoll(roller.die(at(`agenda|${label}`), 100)),
      secretSlotId: null,
      nameId: name.id,
      species: name.species,
      gender: name.gender,
      origin: spec ? 'outline' : 'rolled',
      fixedFields: fixedFieldsOf(spec, ['role', 'recruitable', 'agendaTier', 'name', 'earliestChapter']),
    };
    if (person.agendaTier !== 'surface') {
      requireThat((spec?.earliestChapter ?? number) <= totalChapters, `${where}.people[].earliestChapter is past the last chapter (${totalChapters})`);
      // A significant secret may be held back; a personal motive may come out now.
      const span = totalChapters - number + 1;
      const rolledChapter = person.agendaTier === 'significant' ? number - 1 + roller.die(at(`reveal|${label}`), span) : number;
      const secret = {
        id: `${id}-s${secrets.length + 1}`,
        holderId: person.id,
        tier: person.agendaTier,
        earliestChapter: spec?.earliestChapter ?? rolledChapter,
        fixed: spec?.earliestChapter !== undefined,
      };
      person.secretSlotId = secret.id;
      secrets.push(secret);
    }
    return person;
  });
  return { people, secrets, count };
}

/** Places: a settlement, a dangerous site, then one or two more of any type. */
function rollPlaces({ id, outline, roller, at, addName, where }) {
  const specs = outline.places || [];
  const count = countFor(outline.counts?.places, 2 + roller.die(at('places'), 2), specs.length, `${where}.places`);
  const settlement = roller.pick(at('settlement'), SETTLEMENT_TYPES);
  const site = roller.pick(at('site'), DANGER_SITE_TYPES);
  const others = roller.shuffle(at('placeTypes'), PLACE_TYPES.filter((t) => t !== settlement && t !== site));
  const places = layOut(specs, [settlement, site, ...others], 'type', count.value, (l) => roller.pick(at(`place|${l}`), PLACE_TYPES))
    .map(({ spec, choice: type, label }, i) => ({
      id: `${id}-l${i + 1}`,
      type,
      nameId: addName(`place|${label}`, 'place', spec?.name).id,
      origin: spec ? 'outline' : 'rolled',
      fixedFields: fixedFieldsOf(spec, ['type', 'name']),
    }));
  return { places, count };
}

/** Required encounters, each given a place, all possible inside the budget. */
function placeEncounters({ id, outline, places, budget, where }) {
  const sites = places.filter((p) => DANGER_SITE_TYPES.includes(p.type));
  const homes = sites.length ? sites : places;
  let cheapest = 0;
  const encounters = (outline.encounters || []).map((spec, i) => {
    const [first] = encounterCandidates(spec, budget.perEncounterCapXp);
    requireThat(first, `${where}.encounters[${i}] (${spec.monster || spec.kind}) cannot fit the single-fight cap of ${budget.perEncounterCapXp} XP`);
    cheapest += first.xp;
    return { id: `${id}-e${i + 1}`, kind: spec.kind, monster: spec.monster ?? null, placeId: homes[i % homes.length].id, fixed: true };
  });
  requireThat(cheapest <= budget.xp, `${where}.encounters cannot all fit the chapter budget of ${budget.xp} XP`);
  return encounters;
}

/** The situation clock: how many steps, and what each one shows. */
function rollClock({ outline, roller, at }) {
  const count = outline.clock?.steps ?? CLOCK_MIN_STEPS - 1 + roller.die(at('clock'), CLOCK_STEP_DIE);
  return {
    steps: Array.from({ length: count }, (_, i) => ({ number: i + 1, kind: roller.pick(at(`clock|${i + 1}`), CLOCK_KINDS) })),
    fixed: outline.clock?.steps !== undefined,
  };
}

function rollChapter({ number, band, totalChapters, outline, roller, dealName, year, region, partySize }) {
  const id = `c${number}`;
  const at = (label) => `${id}|${label}`;
  const where = `outline.chapters[${number}]`;
  const names = [];
  const addName = (label, kind, fixedName) => {
    const nameId = `${id}-n${names.length + 1}`;
    const entry = fixedName !== undefined
      ? { id: nameId, kind, source: 'outline', fixed: true, name: fixedName, table: null, species: null, gender: null }
      : { id: nameId, kind, source: 'xanathar', fixed: false, ...dealName(at(label), kind) };
    names.push(entry);
    return entry;
  };
  const encounterBudget = {
    xp: outline.encounterBudgetXp ?? chapterBudgetXp(band, partySize),
    fixed: outline.encounterBudgetXp !== undefined,
    perEncounterCapXp: outline.encounterCapXp ?? encounterCapXp(band, partySize),
    capFixed: outline.encounterCapXp !== undefined,
  };
  const shared = { id, number, band, totalChapters, outline, roller, at, addName, where };
  const { quests, sideCount } = rollQuests(shared);
  const lootBudget = lootBudgetFor(quests, outline, where);
  const { people, secrets, count: peopleCount } = rollPeople(shared);
  const { places, count: placeCount } = rollPlaces(shared);
  const requiredEncounters = placeEncounters({ ...shared, places, budget: encounterBudget });
  return {
    id, number, year, region,
    levelBand: band,
    encounterBudget,
    checkBand: checkBandForLevel(band.max),
    lootBudget,
    counts: { sideQuests: sideCount, people: peopleCount, places: placeCount },
    quests, people, secrets, places, requiredEncounters, names,
    clock: rollClock(shared),
  };
}

/**
 * Roll a campaign skeleton.
 *
 * @param {object} input
 * @param {{min:number,max:number}} input.levelRange
 * @param {number} input.year       the campaign's era, as a year
 * @param {string} input.region
 * @param {string|number} input.seed
 * @param {number} [input.partySize=1]  1 + active companions, the rule dungeon generation uses
 * @param {object} [input.outline]  { bands: [[min,max]...], chapters: { 1: { counts, quests,
 *        people, places, encounters, encounterBudgetXp, encounterCapXp, lootTiers, clock } } }
 * @param {string[]} [input.usedNames]  names that already belong to someone
 */
export function rollCampaignSkeleton({ levelRange, year, region, seed, partySize = 1, outline = {}, usedNames = [] }) {
  checkInputs({ levelRange, year, region, partySize, seed, usedNames });
  onlyKeys(outline, ['bands', 'chapters'], 'outline');
  const bands = splitBands(levelRange, outline.bands);
  checkOutline(outline, bands.length);
  const roller = createRoller(seed);
  const dealName = createNameDealer(roller, [...usedNames, ...outlineNames(outline)]);
  return {
    version: 1,
    seed, year, region, partySize,
    levelRange: { min: levelRange.min, max: levelRange.max },
    chapters: bands.map((band, i) => rollChapter({
      number: i + 1, band, totalChapters: bands.length,
      outline: outline.chapters?.[i + 1] || {},
      roller, dealName, year, region, partySize,
    })),
  };
}

/**
 * Roll one chapter of a skeleton again, whole, with a seed of its own. The other
 * chapters and every name in them stand.
 */
export function rollChapterAgain(skeleton, number, { seed, outline = {}, usedNames = [] }) {
  const old = chapterOf(skeleton, number);
  requireThat(old, `there is no chapter ${number} to roll again`);
  const roller = createRoller(seed);
  const taken = skeleton.chapters.filter((c) => c.number !== number).flatMap((c) => c.names.map((n) => n.name));
  return rollChapter({
    number, band: old.levelBand, totalChapters: skeleton.chapters.length, outline, roller,
    dealName: createNameDealer(roller, [...usedNames, ...taken]), year: skeleton.year, region: skeleton.region, partySize: skeleton.partySize,
  });
}

/**
 * The same chapter at another level band: budgets, check band and reward tiers
 * are worked out again, and nothing else moves (every roll has its own label).
 * What an outline fixed stays fixed.
 */
export function rebaseChapter(chapter, { band, partySize, seed }) {
  const out = JSON.parse(JSON.stringify(chapter));
  out.levelBand = band;
  if (!out.encounterBudget.fixed) out.encounterBudget.xp = chapterBudgetXp(band, partySize);
  if (!out.encounterBudget.capFixed) out.encounterBudget.perEncounterCapXp = encounterCapXp(band, partySize);
  out.checkBand = checkBandForLevel(band.max);
  if (!out.lootBudget.fixed) {
    const roller = createRoller(seed);
    const weights = lootWeightsForLevel(band.min);
    out.quests.forEach((q, i) => { q.lootTier = roller.weighted(`${out.id}|${rewardLabel(i + 1)}`, weights); });
    out.lootBudget = lootBudgetFor(out.quests, {}, out.id);
  }
  return out;
}

/** A chapter of a skeleton by number, or null. */
export function chapterOf(skeleton, number) {
  return skeleton?.chapters?.find((c) => c.number === number) || null;
}

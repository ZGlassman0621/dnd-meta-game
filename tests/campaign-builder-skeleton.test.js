/**
 * Campaign skeleton roller (campaign-skeleton-validators): what code decides
 * about a chapter before anyone writes it. No database writes, no model.
 *
 * Run: npm test campaign-builder-skeleton   (never with plain node: only
 *      run-tests.js redirects the database to a throwaway file.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rollCampaignSkeleton, splitBands, chapterOf } from '../server/services/campaignBuilder/skeleton.js';
import { createRoller } from '../server/services/campaignBuilder/seededRoller.js';
import * as C from '../server/services/campaignBuilder/catalogs.js';
import { generateSkeleton, budgetForRole } from '../server/services/dungeonSkeletonService.js';
import { TRAP_TIERS, trapTierForLevel } from '../server/services/dungeonContentService.js';
import { rollComplexityTier } from '../server/services/npcComplexityService.js';
import { SKILL_ABILITY_MAP } from '../server/services/rollRequestService.js';
import { generateInventory } from '../server/data/merchantLootTables.js';
import { XANATHAR_NAME_TABLES } from '../server/data/xanatharNames.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8').replace(/\r/g, '');

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log(`  ✗ FAIL: ${msg}`); }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function throws(fn, pattern, msg) {
  try { fn(); } catch (e) { assert(pattern.test(e.message), `${msg} (got: ${e.message})`); return; }
  assert(false, `${msg} (did not throw)`);
}

const base = { levelRange: { min: 1, max: 6 }, year: 777, region: 'Test Vale', seed: 'alpha' };
const roll = (extra = {}) => rollCampaignSkeleton({ ...base, ...extra });

console.log('1. Level bands');
const pairs = (bands) => bands.map((b) => [b.min, b.max]);
assert(same(pairs(splitBands({ min: 1, max: 6 })), [[1, 2], [3, 4], [5, 6]]), '1-6 splits into pairs');
assert(same(pairs(splitBands({ min: 1, max: 5 })), [[1, 2], [3, 4], [5, 5]]), 'an odd range ends on a one-level band');
assert(same(pairs(splitBands({ min: 3, max: 3 })), [[3, 3]]), 'a one-level range is one band');
assert(splitBands({ min: 1, max: 20 }).length === 10, '1-20 is ten chapters');
assert(splitBands({ min: 1, max: 6 }).every((b) => b.fixed === false), 'default bands are not fixed');
assert(same(splitBands({ min: 1, max: 6 }, [[1, 1], [2, 6]]), [{ min: 1, max: 1, fixed: true }, { min: 2, max: 6, fixed: true }]), 'outline bands come back as given and fixed');
throws(() => splitBands({ min: 1, max: 6 }, [[1, 2], [4, 6]]), /without gaps/, 'a gap in outline bands is an error');
throws(() => splitBands({ min: 1, max: 6 }, [[1, 4]]), /must end at level 6/, 'short outline bands are an error');
throws(() => splitBands({ min: 1, max: 6 }, [[1, 7]]), /must end at level 6/, 'overlong outline bands are an error');
throws(() => splitBands({ min: 1, max: 6 }, []), /non-empty/, 'empty outline bands are an error');

console.log('2. Era and region pass through unchanged');
for (const year of [1, 777, 1492, -340]) {
  for (const region of ['Test Vale', 'Somewhere Else']) {
    const sk = roll({ year, region });
    assert(sk.year === year && sk.region === region, `skeleton carries year ${year} and "${region}"`);
    assert(sk.chapters.every((c) => c.year === year && c.region === region), `every chapter carries year ${year} and "${region}"`);
  }
}
const timeless = (sk) => ({ ...sk, year: 0, chapters: sk.chapters.map((c) => ({ ...c, year: 0 })) });
assert(same(timeless(roll({ year: 5 })), timeless(roll({ year: 9 }))), 'the year changes nothing but the year');

console.log("3. Encounter budgets are the dungeon skeleton's numbers");
for (const size of [1, 2, 4]) {
  for (let level = 1; level <= 20; level++) {
    const total = generateSkeleton({ party: { level, size } }).rooms.reduce((s, r) => s + r.encounterBudgetXp, 0);
    assert(C.dungeonBudgetXp(level, size) === total, `level ${level}, party ${size}: budget equals a randomly rolled dungeon's total (${total})`);
    assert(C.encounterCapXp({ min: level, max: level }, size) === budgetForRole('boss', level, size), `level ${level}, party ${size}: cap equals the boss budget`);
  }
}
assert(C.chapterBudgetXp({ min: 1, max: 2 }, 1) === C.dungeonBudgetXp(1, 1) + C.dungeonBudgetXp(2, 1), 'a chapter is one dungeon per level');
for (const c of roll({ partySize: 2 }).chapters) {
  assert(c.encounterBudget.xp === C.chapterBudgetXp(c.levelBand, 2) && c.encounterBudget.fixed === false, `${c.id} budget`);
  assert(c.encounterBudget.perEncounterCapXp === budgetForRole('boss', c.levelBand.max, 2) && c.encounterBudget.capFixed === false, `${c.id} cap`);
}

console.log('4. Mirrored numbers match their live sources');
{
  // Drive the live roller through every face of its d100.
  const realRandom = Math.random;
  const live = [];
  try {
    for (let face = 1; face <= 100; face++) {
      Math.random = () => (face - 0.5) / 100;
      live[face] = rollComplexityTier();
    }
  } finally { Math.random = realRandom; }
  for (let face = 1; face <= 100; face++) assert(live[face] === C.agendaTierForRoll(face), `d100 = ${face}: ${live[face]}`);
}
assert(same([...C.CHECK_NAMES.slice(0, 18)].sort(), Object.keys(SKILL_ABILITY_MAP).sort()), 'skills match rollRequestService');
assert(same(C.CHECK_NAMES.slice(18), ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma']), 'then the six abilities');
{
  const client = read('client/src/components/LocationsPage.jsx').match(/const LOCATION_TYPES = \[([^\]]+)\]/)[1].match(/[a-z]+/g);
  const server = read('server/services/locationGenerator.js').match(/"location_type": "([a-z|]+)"/)[1].split('|');
  assert(same([...C.PLACE_TYPES].sort(), [...new Set([...client, ...server])].sort()), 'place types are the union of the two live lists');
  assert([...C.SETTLEMENT_TYPES, ...C.DANGER_SITE_TYPES].every((t) => C.PLACE_TYPES.includes(t)), 'settlement and danger types are place types');
}
{
  const stage5 = read('client/src/components/creator-next/Stage5GearStory.jsx').match(/const ALIGNMENTS = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
  assert(same(C.ALIGNMENTS, stage5.filter((a) => a !== 'Unaligned')), 'alignments match the creator, less Unaligned');
}
{
  const prompt = read('server/services/dmPromptBuilder.js');
  for (const dc of [C.CHECK_DC_FLOOR, ...Object.values(C.CHECK_DC_CEILING)]) assert(new RegExp(`\\n  DC ${dc} — `).test(prompt), `DC ${dc} is a rung of the live ladder`);
  assert(same(Object.keys(C.CHECK_DC_CEILING), Object.keys(TRAP_TIERS)), 'check tiers are the live trap tiers');
  for (let level = 1; level <= 20; level++) {
    const band = C.checkBandForLevel(level);
    assert(band.tier === trapTierForLevel(level) && band.min === 5 && band.max === C.CHECK_DC_CEILING[band.tier], `level ${level} check band`);
  }
  assert(Object.entries(TRAP_TIERS).every(([tier, t]) => Math.max(t.detectDc, t.disarmDc, t.saveDc) <= C.CHECK_DC_CEILING[tier]), 'every live trap is inside its own tier band');
}
{
  const src = read('server/data/merchantLootTables.js');
  assert(same(src.match(/const RARITY_ORDER = \{([^}]+)\}/)[1].match(/[a-z_]+/g), C.LOOT_TIERS), 'rarity order matches the loot banks');
  for (const tier of C.LOOT_TIERS.slice(1)) {
    assert(src.includes(`item.rarity === '${tier}' && characterLevel < ${C.LOOT_TIER_MIN_LEVEL[tier]})`), `${tier} opens at level ${C.LOOT_TIER_MIN_LEVEL[tier]}`);
    assert(src.includes(`item.rarity === '${tier}') return ${C.LOOT_TIER_WEIGHT[tier]};`), `${tier} weight ${C.LOOT_TIER_WEIGHT[tier]}`);
  }
  assert(src.includes(`return ${C.LOOT_TIER_WEIGHT.common}; // common`), 'common weight');
  for (const level of [1, 2, 3, 4, 5, 8, 9, 12, 13, 20]) {
    const open = Object.keys(C.lootWeightsForLevel(level));
    for (let i = 0; i < 5; i++) assert(generateInventory('magic', 'aristocratic', level).every((it) => open.includes(it.rarity)), `level ${level} stock stays inside ${open}`);
  }
}

console.log('5. Determinism');
assert(same(roll(), roll()), 'same seed, same skeleton');
assert(!same(roll(), roll({ seed: 'beta' })), 'a different seed gives a different skeleton');
{
  const before = Math.random;
  Math.random = () => { throw new Error('unseeded roll'); };
  let ok = true;
  try { roll(); } catch { ok = false; } finally { Math.random = before; }
  assert(ok, 'the roller never uses unseeded randomness');
}
{
  const outline = { chapters: { 1: { people: [{ role: 'patron', agendaTier: 'surface' }] } } };
  const copy = JSON.stringify(outline);
  roll({ outline });
  assert(JSON.stringify(outline) === copy, 'inputs are not changed');
  assert(same(JSON.parse(JSON.stringify(roll())), roll()), 'a skeleton survives JSON unchanged');
}
{
  const r = createRoller('x');
  const faces = Array.from({ length: 6000 }, (_, i) => r.die(`d|${i}`, 6));
  const even = [1, 2, 3, 4, 5, 6].every((f) => { const n = faces.filter((x) => x === f).length; return n > 850 && n < 1150; });
  assert(faces.every((f) => f >= 1 && f <= 6) && even, 'seeded d6 is in range and even');
  assert(r.pick('p', []) === undefined, 'picking from nothing gives nothing');
  assert(same(r.shuffle('s', [1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]), 'a shuffle keeps every element');
}

console.log('6. Agenda odds and structure over 400 seeded campaigns');
{
  const tiers = { significant: 0, minor: 0, surface: 0 };
  let people = 0;
  let chapters = 0;
  let commonsHeaviest = 0;
  const seen = { side: new Set(), people: new Set(), places: new Set(), reveal: new Set(), loot: {} };
  const ok = { ids: true, secrets: true, reveal: true, names: true, loot: true, quests: true, places: true, roles: true, recruit: true };
  for (let s = 0; s < 400; s++) {
    const sk = roll({ seed: `run${s}`, levelRange: { min: 1, max: 2 + (s % 19) } });
    const allNames = sk.chapters.flatMap((c) => c.names.map((n) => n.name.toLowerCase()));
    if (new Set(allNames).size !== allNames.length) ok.names = false;
    for (const c of sk.chapters) {
      chapters++;
      const ids = [c.quests, c.people, c.places, c.secrets, c.names].flat().map((x) => x.id);
      if (new Set(ids).size !== ids.length || !ids.every((id) => id.startsWith(`${c.id}-`))) ok.ids = false;
      seen.side.add(c.counts.sideQuests.value);
      seen.people.add(c.people.length);
      seen.places.add(c.places.length);
      if (c.quests.filter((q) => q.kind === 'main').length !== 1 || c.quests.length !== 1 + c.counts.sideQuests.value) ok.quests = false;
      if (!c.quests.every((q) => q.refusable === (q.kind === 'side') && q.origin === 'rolled' && q.fixedFields.length === 0)) ok.quests = false;
      if (!c.people.some((p) => p.role === 'patron') || !c.people.some((p) => p.role === 'rival') || !c.people.every((p) => C.PERSON_ROLES.includes(p.role))) ok.roles = false;
      if (!c.people.every((p) => p.recruitable === (p.role === 'companion_candidate'))) ok.recruit = false;
      if (!c.places.some((p) => C.SETTLEMENT_TYPES.includes(p.type)) || !c.places.some((p) => C.DANGER_SITE_TYPES.includes(p.type))) ok.places = false;
      for (const p of c.people) {
        people++;
        tiers[p.agendaTier]++;
        const held = c.secrets.filter((x) => x.holderId === p.id);
        if (held.length !== (p.agendaTier === 'surface' ? 0 : 1) || (held[0]?.id ?? null) !== p.secretSlotId) ok.secrets = false;
        if (held[0] && held[0].tier !== p.agendaTier) ok.secrets = false;
        if (held[0] && (held[0].earliestChapter < c.number || held[0].earliestChapter > sk.chapters.length)) ok.reveal = false;
        if (held[0]?.tier === 'minor' && held[0].earliestChapter !== c.number) ok.reveal = false;
        if (held[0]?.tier === 'significant') seen.reveal.add(held[0].earliestChapter - c.number);
        const name = c.names.find((n) => n.id === p.nameId);
        if (!name || name.kind !== 'person' || name.source !== 'xanathar') ok.names = false;
      }
      const open = Object.keys(C.lootWeightsForLevel(c.levelBand.min));
      const t = c.lootBudget.tiers;
      if (!C.LOOT_TIERS.every((x) => Number.isInteger(t[x]) && (t[x] === 0 || open.includes(x)))) ok.loot = false;
      if (!C.LOOT_TIERS.every((x) => c.quests.filter((q) => q.lootTier === x).length <= t[x])) ok.loot = false;
      if (C.LOOT_TIERS.slice(1).every((x) => t.common > t[x])) commonsHeaviest++;
      for (const q of c.quests) seen.loot[q.lootTier] = (seen.loot[q.lootTier] || 0) + 1;
    }
  }
  const pct = (n) => (100 * n) / people;
  console.log(`   ${people} people: ${pct(tiers.significant).toFixed(1)} / ${pct(tiers.minor).toFixed(1)} / ${pct(tiers.surface).toFixed(1)}`);
  assert(people > 5000, `enough people rolled (${people})`);
  assert(Math.abs(pct(tiers.significant) - 20) < 2, 'about 20% significant');
  assert(Math.abs(pct(tiers.minor) - 60) < 2, 'about 60% minor');
  assert(Math.abs(pct(tiers.surface) - 20) < 2, 'about 20% surface');
  for (const [what, good] of Object.entries(ok)) assert(good, `holds in every rolled chapter: ${what}`);
  assert(commonsHeaviest === chapters, 'commons are the heaviest tier in every chapter');
  assert(C.LOOT_TIERS.every((t, i) => i === 0 || seen.loot[C.LOOT_TIERS[i - 1]] > seen.loot[t]), 'quest loot thins out by rarity');
  assert(same([...seen.side].sort(), [1, 2, 3]), 'one to three side quests, all seen');
  assert(same([...seen.people].sort(), [4, 5, 6]), 'four to six people, all seen');
  assert(same([...seen.places].sort(), [3, 4]), 'three or four places, all seen');
  assert(seen.reveal.has(0) && Math.max(...seen.reveal) > 1, 'significant secrets surface now or later');
}

console.log('7. Names come from the dealer');
{
  const bank = new Set();
  const walk = (v) => (Array.isArray(v) ? v.forEach((n) => bank.add(n)) : Object.values(v).forEach(walk));
  walk(XANATHAR_NAME_TABLES);
  const names = roll({ levelRange: { min: 1, max: 20 } }).chapters.flatMap((c) => c.names);
  const twoPart = (n) => [...bank].some((first) => n.startsWith(`${first} `) && bank.has(n.slice(first.length + 1)));
  assert(names.filter((n) => n.kind === 'place').every((n) => bank.has(n.name) && n.table), 'every place name is a bank name');
  assert(names.filter((n) => n.kind === 'person').every((n) => bank.has(n.name) || twoPart(n.name)), 'every person name is built from bank names');
  const first = roll().chapters[0].names[0].name;
  const again = roll({ usedNames: [first] }).chapters.flatMap((c) => c.names.map((n) => n.name));
  assert(!again.includes(first), 'a used name is never dealt');
}

console.log('8. Outline: fixed entries come back marked and unrolled');
{
  const outline = {
    bands: [[1, 2], [3, 6]],
    chapters: {
      1: {
        counts: { sideQuests: 1, people: 5 },
        quests: [{ kind: 'side', refusable: true }],
        people: [
          { role: 'enemy', agendaTier: 'significant', name: 'A Seed Name', earliestChapter: 2 },
          { role: 'guide', recruitable: true },
        ],
        places: [{ type: 'inn', name: 'A Seed Place' }],
        encounters: [{ kind: 'enemy_caster' }, { kind: 'monster', monster: 'giant rat' }],
      },
      2: {
        encounterBudgetXp: 5000, encounterCapXp: 900, lootTiers: { common: 3, rare: 1 },
        counts: { sideQuests: 2, places: 1 },
        quests: [{ kind: 'main', refusable: true }, { kind: 'side', refusable: false }],
      },
    },
  };
  for (const seed of ['a', 'b', 'c', 'd', 'e']) {
    const sk = roll({ seed, outline });
    const [c1, c2] = sk.chapters;
    assert(sk.chapters.length === 2 && same(c1.levelBand, { min: 1, max: 2, fixed: true }) && c2.levelBand.fixed, 'bands fixed');
    assert(same(c1.counts.sideQuests, { value: 1, fixed: true }) && same(c1.counts.people, { value: 5, fixed: true }) && c1.counts.places.fixed === false, 'counts fixed where set');
    assert(c1.people.length === 5 && c1.quests.length === 2, 'counts obeyed');
    const [enemy, guide] = c1.people;
    assert(enemy.origin === 'outline' && enemy.role === 'enemy' && enemy.agendaTier === 'significant' && same(enemy.fixedFields, ['role', 'agendaTier', 'name', 'earliestChapter']), 'required person is first and says what is fixed');
    assert(guide.origin === 'outline' && guide.recruitable === true && same(guide.fixedFields, ['role', 'recruitable']), 'a half-fixed person marks only what was fixed');
    assert(c1.people.slice(2).every((p) => p.origin === 'rolled' && p.fixedFields.length === 0), 'the rest are rolled');
    const name = c1.names.find((n) => n.id === enemy.nameId);
    assert(name.name === 'A Seed Name' && name.source === 'outline' && name.fixed === true, 'a seed name is kept and marked');
    const secret = c1.secrets.find((x) => x.holderId === enemy.id);
    assert(secret.earliestChapter === 2 && secret.fixed === true, 'a fixed reveal chapter is kept and marked');
    assert(c1.secrets.filter((x) => x !== secret).every((x) => x.fixed === false), 'other reveals are rolled');
    const inn = c1.places[0];
    assert(inn.type === 'inn' && inn.origin === 'outline' && c1.names.find((n) => n.id === inn.nameId).name === 'A Seed Place', 'a seed place is kept');
    assert(c1.quests[1].refusable === true && c1.quests[1].origin === 'outline' && same(c1.quests[1].fixedFields, ['kind', 'refusable']), 'a refusable side quest is required');
    assert(c1.quests[0].origin === 'rolled', 'the main quest is not marked');
    assert(c1.requiredEncounters.length === 2 && c1.requiredEncounters.every((e) => e.fixed && c1.places.some((p) => p.id === e.placeId)), 'required encounters are placed');
    assert(same(c2.encounterBudget, { xp: 5000, fixed: true, perEncounterCapXp: 900, capFixed: true }), 'budget and cap fixed');
    assert(same(c2.lootBudget, { tiers: { common: 3, uncommon: 0, rare: 1, very_rare: 0, legendary: 0 }, fixed: true }), 'loot fixed');
    assert(same(c2.quests.map((q) => q.lootTier), ['rare', 'common', 'common']), 'a fixed loot budget is handed out best first');
    assert(c2.quests[0].refusable === true && c2.quests[1].refusable === false && c2.quests[2].refusable === true, 'fixed refusals hold, the rest default');
    assert(c2.places.length === 1, 'a fixed count may be smaller than the default');
  }
  const plain = roll().chapters[0];
  const fixed = roll({ outline: { chapters: { 1: { people: [{ role: 'rival', agendaTier: 'surface' }] } } } }).chapters[0];
  const byRole = (c) => Object.fromEntries(c.people.map((p) => [p.role, p.agendaTier]));
  const a = byRole(plain);
  const b = byRole(fixed);
  assert(same(Object.keys(a).sort(), Object.keys(b).sort()), 'same cast of roles');
  assert(b.rival === 'surface' && Object.keys(a).filter((r) => r !== 'rival').every((r) => a[r] === b[r]), 'only the fixed tier changed');
  assert(same(plain.quests, fixed.quests) && same(plain.places.map((p) => p.type), fixed.places.map((p) => p.type)), 'places and quests are untouched');
  const crowd = roll({ outline: { chapters: { 1: { people: C.PERSON_ROLES.map((role) => ({ role })) } } } }).chapters[0];
  assert(crowd.people.length === C.PERSON_ROLES.length, 'required people are never dropped');
  const big = roll({ outline: { chapters: { 1: { counts: { people: 12, places: 16 } } } } }).chapters[0];
  assert(big.people.length === 12 && big.places.length === 16 && big.people.every((p) => C.PERSON_ROLES.includes(p.role)) && big.places.every((p) => C.PLACE_TYPES.includes(p.type)), 'counts past the closed lists repeat types');
  const loose = roll({ outline: { chapters: { 1: { people: [{ agendaTier: 'significant' }], places: [{ name: 'Loose Place' }] } } } }).chapters[0];
  assert(loose.people[0].role === 'patron' && same(loose.people[0].fixedFields, ['agendaTier']) && same(loose.places[0].fixedFields, ['name']), 'unfixed fields are rolled');
}

console.log('9. Bad inputs are errors, never quiet defaults');
for (const [extra, pattern] of [
  [{ year: undefined }, /year/], [{ year: '777' }, /year/], [{ region: '' }, /region/], [{ region: undefined }, /region/],
  [{ seed: undefined }, /seed/], [{ partySize: 0 }, /partySize/], [{ usedNames: 'Bob' }, /usedNames/],
  [{ levelRange: { min: 0, max: 3 } }, /1-20/], [{ levelRange: { min: 1, max: 21 } }, /1-20/],
  [{ levelRange: { min: 5, max: 3 } }, /1-20/], [{ levelRange: undefined }, /levelRange/],
  [{ outline: [] }, /outline must be an object/], [{ outline: { band: [] } }, /unknown key "band"/],
  [{ outline: { chapters: [] } }, /keyed by chapter/], [{ outline: { chapters: { 4: {} } } }, /chapters 1-3/],
  [{ outline: { chapters: { x: {} } } }, /chapters 1-3/],
]) throws(() => roll(extra), pattern, `rejects ${JSON.stringify(extra)}`);
for (const [chapter, pattern] of [
  [{ villains: [] }, /unknown key "villains"/], [{ people: 'a patron' }, /must be a list/],
  [{ counts: { quests: 2 } }, /unknown key "quests"/], [{ counts: { people: 0 } }, /at least 1/],
  [{ counts: { sideQuests: -1 } }, /at least 0/],
  [{ counts: { people: 1 }, people: [{ role: 'ally' }, { role: 'enemy' }] }, /do not fit/],
  [{ quests: [{ kind: 'epic' }] }, /main or side/], [{ quests: [{ kind: 'main' }, { kind: 'main' }] }, /only one main/],
  [{ quests: [{ kind: 'side', refusable: 'yes' }] }, /true or false/],
  [{ people: [{ role: 'wizard' }] }, /not a role/], [{ people: [{ role: 'ally', agendaTier: 'huge' }] }, /not a tier/],
  [{ people: [{ role: 'ally', recruitable: 1 }] }, /true or false/], [{ people: [{ role: 'ally', name: ' ' }] }, /must be text/],
  [{ people: [{ role: 'ally', earliestChapter: 2 }] }, /needs a fixed agendaTier/],
  [{ people: [{ role: 'ally', agendaTier: 'surface', earliestChapter: 2 }] }, /carries a secret/],
  [{ people: [{ role: 'ally', agendaTier: 'minor', earliestChapter: 9 }] }, /past the last chapter/],
  [{ people: [{ role: 'ally', agendaTier: 'minor', earliestChapter: 0 }] }, /chapter 1 or later/],
  [{ places: [{ type: 'moon' }] }, /not a place type/], [{ places: [{ name: '' }] }, /must be text/],
  [{ encounters: [{ kind: 'party' }] }, /not a kind/],
  [{ encounters: [{ kind: 'monster', monster: 'constructor' }] }, /not in the bestiary/],
  [{ encounters: [{ kind: 'enemy_caster', monster: 'wolf' }] }, /only goes with/],
  [{ encounters: [{ kind: 'monster', monster: 'tyrannosaurus rex' }] }, /single-fight cap/],
  [{ encounters: Array.from({ length: 40 }, () => ({ kind: 'enemy_caster' })) }, /cannot all fit/],
  [{ encounterBudgetXp: -1 }, /non-negative/], [{ lootTiers: { epic: 1 } }, /unknown key "epic"/],
  [{ lootTiers: { common: 1.5 } }, /non-negative integers/],
  [{ lootTiers: { common: 1 }, counts: { sideQuests: 2 } }, /fewer rewards/],
]) throws(() => roll({ outline: { chapters: { 1: chapter } } }), pattern, `rejects chapter outline ${JSON.stringify(chapter).slice(0, 70)}`);
assert(chapterOf(roll(), 2).number === 2 && chapterOf(roll(), 9) === null && chapterOf(null, 1) === null, 'chapterOf finds a chapter or null');

console.log('10. Nothing hardcoded; no database, model or unseeded roll in the modules');
{
  const dir = path.join(REPO, 'server/services/campaignBuilder');
  const banned = /\b\d{3,4}\s*DR\b|\b1[0-9]{3}\b|Forgotten Realms|Faer[uû]n|Sword Coast|Moonsea|Waterdeep|Baldur|Cormyr|Dalelands|Thay\b|Zhent|Harper|Red Wizard|Cult of|Alliance|Enclave|Embervale|Potent Brew/i;
  const impure = /database\.js|Math\.random|llm\.js|loggedChat|fetch\(/;
  const files = fs.readdirSync(dir);
  assert(files.length === 19, `nineteen modules (${files.length})`); // engine-gaps added playerAction and serviceRules, gameplay-fixes requests, roleplaying-systems-review secretKeys
  for (const f of files) {
    // A ruling's date is provenance, not an era.
    const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/Zach, \d{4}-\d{2}-\d{2}/g, 'Zach');
    assert(!banned.test(src), `${f} names no year, region, faction or campaign (${src.match(banned)?.[0]})`);
    assert(!impure.test(src), `${f} touches no database, model or unseeded roll (${src.match(impure)?.[0]})`);
  }
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

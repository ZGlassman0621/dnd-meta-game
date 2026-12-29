// The class table, the options a level offers and what a second class grants. The ability prerequisites were
// removed on 2026-11-08 and put back on 2026-12-29 (Zach, level-up-systems-review): section 2 is that reversal.
// Who may take a class, and why, is played through the route in level-up-systems.test.js.
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const svc = (rel) => pathToFileURL(path.join(REPO, rel)).href;

const F = await import(svc('server/config/levelProgression.js'));
const magus = await import(svc('server/services/magusService.js'));
const pugilist = await import(svc('server/services/pugilistService.js'));
const scholar = await import(svc('server/services/scholarService.js'));
const rules = await import(svc('server/config/multiclassRules.js'));

const ALL_23 = Object.keys(F.CLASS_FEATURES);
assert.equal(ALL_23.length, 23, `CLASS_FEATURES must hold all 23 classes (got ${ALL_23.length})`);

// --- 1. The option list offers every class, minus held ones ---
{
  const fighterHeld = F.getAvailableMulticlassOptions([{ class: 'fighter', level: 2 }]);
  assert.equal(fighterHeld.length, 22, 'all 23 minus the held fighter');
  assert.ok(!fighterHeld.includes('fighter'), 'held class excluded');
  for (const cls of ['spellshot', 'warden', 'duelist', 'blackguard']) {
    assert.ok(fighterHeld.includes(cls), `${cls} is offered now (no requirements key hid it)`);
  }
  for (const cls of ['magus', 'blackguard', 'scholar']) {
    assert.ok(fighterHeld.includes(cls), `${cls} stays offered server-side (flagged, not removed — POST guard enforces)`);
  }
  const twoHeld = F.getAvailableMulticlassOptions([
    { class: 'fighter', level: 2 }, { class: 'rogue', level: 1 },
  ]);
  assert.equal(twoHeld.length, 21, 'two held classes excluded');
  assert.deepEqual([...fighterHeld].sort(), [...ALL_23.filter((c) => c !== 'fighter')].sort(),
    'options are exactly CLASS_FEATURES minus held');
  assert.equal(F.getAvailableMulticlassOptions([]).length, 23, 'a fresh character is offered all 23');
}

// --- 2. Every class asks for 13, and the one table is the only place that says so ---
for (const cls of ALL_23.filter((c) => c !== 'keeper')) {
  const needs = rules.MULTICLASS_PREREQUISITES[cls];
  assert.ok(needs?.length, `${cls} has its prerequisite`);
  const strong = Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => [a, 13]));
  assert.deepEqual(rules.prerequisiteGaps({ scores: strong, held: ['fighter'], newClass: cls }), [], `${cls} is open at 13`);
  assert.ok(rules.prerequisiteGaps({ scores: Object.fromEntries(Object.keys(strong).map((a) => [a, 12])), held: [], newClass: cls }).length, `${cls} is shut at 12`);
}
assert.ok(rules.prerequisiteGaps({ scores: { str: 8, dex: 8, con: 14, int: 16, wis: 10, cha: 10 }, held: ['fighter'], newClass: 'wizard' }).length, 'the class they have is asked about too');
// What stays: the casting ability per society (a different thing) and
// every grant.
assert.equal(magus.SOCIETY_SPELLCASTING_ABILITY.arcane_order, 'int');
assert.equal(magus.SOCIETY_SPELLCASTING_ABILITY.sylvan_circle, 'wis');
assert.deepEqual(magus.MULTICLASS_GRANT,
  { hitDie: 8, armor: ['light', 'medium', 'shields'], weapons: ['simple', 'martial'] });
assert.deepEqual(F.BLOOD_HUNTER_MULTICLASS_GRANT,
  { hitDie: 10, armor: ['light', 'medium', 'shields'], weapons: ['simple', 'martial'], tools: ["Alchemist's Supplies"] });

// --- 3. Grants: scholar + pugilist surfaced, warlord built ---
assert.deepEqual(F.WARLORD_MULTICLASS_GRANT, { hitDie: 8, armor: ['light', 'medium'] });
assert.equal(scholar.MULTICLASS_GRANT.hitDie, 6);
assert.deepEqual(scholar.MULTICLASS_GRANT.armor, ['light']);
assert.equal(scholar.MULTICLASS_GRANT.skillChoices, 1);
assert.equal(scholar.MULTICLASS_GRANT.skillOptions.length, 12);
assert.deepEqual(pugilist.MULTICLASS_GRANT,
  { hitDie: 8, armor: ['light'], weapons: ['improvised'] });

// --- 4. Slot math untouched (the rule covers prerequisites, not slots) ---
assert.deepEqual(F.getMulticlassSpellSlots([{ class: 'magus', level: 3 }]).spellSlots, {},
  'Magus still contributes 0 multiclass spell slots (source states no slot rule)');
assert.deepEqual(F.getMulticlassSpellSlots([{ class: 'fighter', level: 5 }]).spellSlots, {},
  'a non-caster still contributes 0');
assert.equal(F.CASTER_TYPE.blackguard, 'half', 'Blackguard half-caster table-shape fact unchanged');

// --- 5. Subclass-level gates still fire (separate machinery, untouched) ---
assert.equal(F.needsSubclassSelection('fighter', 3), true);
assert.equal(F.needsSubclassSelection('cleric', 1), false);
assert.equal(F.needsSubclassSelection('magus', 1), true);
assert.equal(F.needsSubclassSelection('scholar', 1), true);
assert.equal(F.needsSubclassSelection('wizard', 1), false);

console.log('multiclass-rules: all assertions passed');

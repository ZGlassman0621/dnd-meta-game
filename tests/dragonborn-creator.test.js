/**
 * dragonborn-creator: one description per dragon type, one trait order, traits
 * that read as the picked type, one dragon-type picker, and Heritage's Gift
 * giving a language of the player's choice.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = (rel) => pathToFileURL(path.join(REPO, rel)).href;
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
let passed = 0;
let failed = 0;
function ok(cond, msg) { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } }

const { SPECIES, resolveSpecies } = await import(url('server/services/speciesService.js'));
const { DRAGON_TYPES } = await import(url('client/src/data/speciesChoices.js'));
const { DRAGON_LORE, dragonTraitText, mixedTraitText } = await import(url('client/src/data/traitDetails.js'));
const { ANCESTRY_FEATS } = await import(url('server/data/ancestryFeats.js'));
const races = JSON.parse(read('client/src/data/races.json'));

console.log('\n=== A description for every dragon type ===\n');
ok(DRAGON_TYPES.every((d) => (DRAGON_LORE[d.key] || '').length > 100), 'all ten types have one');
ok(new Set(Object.values(DRAGON_LORE)).size === DRAGON_TYPES.length, 'no two are the same');
const outOfWorld = /D&D|Dungeons|sourcebook|Player.s Handbook|campaign|player|character|setting|fantasy|edition|\bgame\b/i;
ok(Object.values(DRAGON_LORE).every((t) => !outOfWorld.test(t)), 'none steps outside the world');

console.log('\n=== One trait order ===\n');
const lists = [];
const entries = Array.isArray(SPECIES) ? SPECIES : Object.values(SPECIES);
for (const s of entries) {
  const e = resolveSpecies(s.id)?.entry || s;
  lists.push([e.name, e.traits || []]);
  for (const v of e.variants || []) lists.push([`${e.name} / ${v.name}`, v.traits || []]);
}
for (const [id, r] of Object.entries(races)) {
  lists.push([`races.json ${id}`, r.traits || []]);
  for (const v of r.subraces || []) lists.push([`races.json ${id} / ${v.name}`, v.traits || []]);
}
const late = lists.filter(([, t]) => t.findIndex((x) => String(x).startsWith('Darkvision')) > 0);
ok(lists.length > 40, `checked ${lists.length} trait lists`);
ok(late.length === 0, `Darkvision is first wherever a species has it (${late.map(([n]) => n).join(', ') || 'none late'})`);

console.log('\n=== Traits read as the picked type ===\n');
const base = resolveSpecies('dragonborn').entry.traits;
const line = (traits, name) => traits.find((t) => t.startsWith(name));
for (const d of DRAGON_TYPES) {
  const shown = base.map((t) => dragonTraitText(t, d.key));
  ok(['Draconic Ancestry', 'Breath Weapon', 'Damage Resistance'].every((n) => line(shown, n).includes(`${d.damage} damage`))
    && line(shown, 'Draconic Ancestry').includes(`${d.name} dragon`)
    && line(shown, 'Breath Weapon').includes('15-foot Cone or a 30-foot Line') && line(shown, 'Breath Weapon').includes('Dexterity save'),
  `${d.name}: ancestry, breath and resistance name ${d.damage}`);
}
ok(base.every((t) => dragonTraitText(t, '') === t), 'with no type picked the text is unchanged');
ok(!dragonTraitText(line(base, 'Draconic Ancestry'), 'red', { noResistance: true }).includes('Resistance'), 'a variant without Damage Resistance is not promised it');
ok(mixedTraitText('dragonborn', 'Breath Weapon', '', 'white').includes('It deals Cold damage.'), 'Mixed Ancestry breath names the type');
ok(mixedTraitText('dragonborn', 'Damage Resistance', '', 'green').includes('Resistance to Poison damage'), 'Mixed Ancestry resistance names the type');

console.log('\n=== One dragon-type picker ===\n');
const stage1 = read('client/src/components/creator-next/Stage1OriginIdentity.jsx');
ok(stage1.includes("view === 'variant' ? choiceSlots.filter(s => s.kind !== 'dragon')"), 'the Variant view leaves the dragon type out');
ok(stage1.includes('speciesChoices: keptOnVariantChange()'), 'picking a variant keeps the dragon type');

console.log("\n=== Heritage's Gift ===\n");
const gift = ANCESTRY_FEATS.find((f) => f.feat_name === "Heritage's Gift");
const language = gift.choices.find((c) => c.type === 'language');
ok(language?.options === 'any_language' && language.count === 1, 'it asks for one language, any of them');
ok(gift.choices.some((c) => c.type === 'skill'), 'it still asks for its skill');
ok(!/Draconic/.test(`${gift.description} ${gift.mechanics}`), 'it no longer names Draconic');

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);

/**
 * aasimar-and-gender: the Light cantrip shows once, trait tooltips run on from
 * their text, a picked ancestry feat is not repeated, and gender is one list.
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

const { resolveSpecies } = await import(url('server/services/speciesService.js'));
const { traitSpells, innateFor } = await import(url('client/src/data/traitDetails.js'));
const { GENDERS, normalizeGender, genderOptions } = await import(url('client/src/data/genders.js'));

console.log('\n=== Aasimar: Light shows once ===\n');
const aasimar = resolveSpecies('aasimar').entry;
const innate = innateFor(aasimar, null);
const showing = aasimar.traits.filter((t) => traitSpells(t, innate).some((s) => s.name === 'Light'));
ok(showing.length === 1 && /^Light Bearer/.test(showing[0]), `only Light Bearer shows the cantrip (${showing.map((t) => t.split(' - ')[0]).join(', ')})`);
ok(traitSpells('X - you shed Bright Light 10 feet and Dim Light 10 feet more', innate).length === 0, 'shedding light is not the cantrip');

console.log('\n=== Tooltips and the picked feat ===\n');
const stage1 = read('client/src/components/creator-next/Stage1OriginIdentity.jsx');
ok(stage1.includes('<div>{full.slice(cut + 3)}{tip}</div>') && stage1.includes('<span>{full}{tip}</span>'), "a trait's tooltip sits inside the trait's own text");
ok(!stage1.includes('{spellOut(selectedFeat.description || selectedFeat.desc)}'), 'the picked feat is not described a second time under the list');

console.log('\n=== Gender is one list ===\n');
ok(GENDERS.join('|') === 'Male|Female|Non-Binary', 'Male, Female, Non-Binary');
ok(normalizeGender('female') === 'Female' && normalizeGender('MALE') === 'Male' && normalizeGender('Non-binary') === 'Non-Binary' && normalizeGender('nonbinary') === 'Non-Binary', 'old spellings read as the listed ones');
ok(normalizeGender('') === '' && normalizeGender(null) === '', 'no gender stays empty');
ok(normalizeGender('Other') === 'Other' && genderOptions('Other').join('|') === 'Male|Female|Non-Binary|Other', 'a saved value outside the list is kept');
ok(genderOptions('female').length === 3 && genderOptions('').length === 3, 'otherwise exactly three options');
for (const f of ['creator-next/Stage1OriginIdentity', 'PartyBuilder', 'NPCGenerator']) {
  ok(read(`client/src/components/${f}.jsx`).includes('genderOptions('), `${f} offers the shared list`);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);

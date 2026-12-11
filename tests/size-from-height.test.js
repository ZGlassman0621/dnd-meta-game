// tests/size-from-height.test.js — size is derived from height, never
// asked (Zach, 2026-12-10): 4'0" or shorter is Small, 4'1" or taller is
// Medium; a one-size species keeps its size. Real species registry, the
// real client helpers, and the real save-body builder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);
const species = await imp('server/services/speciesService.js');
const { parseHeightInches, deriveSize, withDerivedSize } = await imp('client/src/components/creator-next/sizeFromHeight.js');
const { buildStage1ProgressBody, blankStage1State } = await imp('client/src/components/creator-next/stage1Persistence.js');
const { storyStarterOptions } = await imp('client/src/components/creator-next/storyStarters.js');

let passed = 0, failed = 0;
function check(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}

const ALL = species.listSpecies().map((e) => species.toClientShape(e));
const entry = (id) => ALL.find((e) => e.id === id);
const sizeFor = (race, height) => deriveSize({ ...blankStage1State(), race, height }, entry(race), ALL);

console.log('== reading heights ==');
for (const [text, inches] of [
  [`4'0"`, 48], [`4'1"`, 49], [`4'`, 48], [`4’1”`, 49], [`4′1″`, 49], [`4'1`, 49], [`4' 1"`, 49],
  ['4 ft 1 in', 49], ['4ft1in', 49], ['4 feet 1 inch', 49], ['4 Feet, 0 Inches', 48], ['4 foot', 48],
  [`4'1" (124 cm)`, 49], ['4 feet tall', 48], ['48 inches', 48], ['49"', 49], ['4.5 ft', 54],
]) check(parseHeightInches(text) === inches, `${text} reads as ${inches} inches (got ${parseHeightInches(text)})`);
for (const text of ['', 'short', 'about as tall as a barrel', '124 cm', '4', `4'13"`, 'four feet']) {
  check(parseHeightInches(text) === null, `${JSON.stringify(text)} is not read as a height (got ${parseHeightInches(text)})`);
}

console.log('== the boundary, on a Human ==');
check(sizeFor('human', `4'0"`) === 'Small', `Human at 4'0" is Small`);
check(sizeFor('human', `4'1"`) === 'Medium', `Human at 4'1" is Medium`);
check(sizeFor('human', `3'2"`) === 'Small', 'a shorter Human is Small');
check(sizeFor('human', `6'0"`) === 'Medium', 'a taller Human is Medium');
check(sizeFor('human', '') === '', 'a Human with no height has no size yet');
check(sizeFor('human', 'short and wiry') === 'Medium', 'an unreadable height gives the usual size');
for (const id of ['aasimar', 'tiefling']) {
  check(sizeFor(id, `4'0"`) === 'Small' && sizeFor(id, `4'1"`) === 'Medium', `${id} has both sizes: height decides`);
}

console.log('== one-size species keep their size ==');
check(sizeFor('dwarf', `4'0"`) === 'Medium', `a 4'0" Dwarf (a listed height) stays Medium`);
check(sizeFor('halfling', `4'5"`) === 'Small', 'a tall typed Halfling stays Small');
check(sizeFor('gnome', '') === 'Small', 'a Gnome is Small before any height');
check(sizeFor('elf', 'very tall') === 'Medium', 'an Elf is Medium whatever is typed');

console.log('== mixed ancestry ==');
const mixed = (parents, height) => ({ ...blankStage1State(), height, mixedAncestry: { parents, traits: [], size: '', speed: 30 } });
check(deriveSize(mixed(['human', 'elf'], `4'0"`), null, ALL) === 'Small', `Human/Elf at 4'0" is Small`);
check(deriveSize(mixed(['human', 'elf'], `4'1"`), null, ALL) === 'Medium', `Human/Elf at 4'1" is Medium`);
check(deriveSize(mixed(['elf', 'dwarf'], `3'0"`), null, ALL) === 'Medium', 'two Medium-only parents give Medium');
check(deriveSize(mixed(['halfling', 'gnome'], `5'0"`), null, ALL) === 'Small', 'two Small-only parents give Small');
check(deriveSize(mixed(['halfling', 'elf'], 'unsure'), null, ALL) === 'Medium', 'unreadable height with both sizes open gives Medium');
check(deriveSize(mixed(['human'], `4'0"`), null, ALL) === '', 'one parent picked: no size yet');

console.log('== it follows the height, and is saved ==');
let state = { ...blankStage1State(), race: 'human', height: `4'0"` };
state = withDerivedSize(state, entry('human'), ALL);
check(state.size === 'Small' && buildStage1ProgressBody(state).size === 'Small', 'Small is saved on the character');
state = withDerivedSize({ ...state, height: `4'1"` }, entry('human'), ALL);
check(state.size === 'Medium' && buildStage1ProgressBody(state).size === 'Medium', 'changing the height changes the saved size');
check(withDerivedSize(state, entry('human'), ALL) === state, 'no change returns the same object');
check(withDerivedSize(state, null, ALL) === state, 'an unloaded species list changes nothing');
const m = withDerivedSize(mixed(['human', 'elf'], `4'0"`), null, ALL);
check(m.mixedAncestry.size === 'Small', 'a mixed record gets its size from height');

console.log('== the height list stays with the species ==');
const listed = storyStarterOptions('height', { race: 'human', size: 'Small' }, entry('human'));
check(listed?.options?.length > 0, 'a Small Human still gets the Human height list');

console.log('== listed heights reach Small for the three choice species only ==');
const listFor = (id) => storyStarterOptions('height', { race: id }, entry(id)).options.map((o) => o.value);
for (const [id, floor] of [['human', `2'0"`], ['aasimar', `2'0"`], ['tiefling', `3'0"`]]) {
  const list = listFor(id);
  check(list[0] === floor && list.at(-1) === `6'7"`, `${id} list runs ${floor} to 6'7" (got ${list[0]} to ${list.at(-1)})`);
  check(sizeFor(id, `4'0"`) === 'Small' && list.includes(`4'0"`) && list.includes(`4'1"`), `${id} can pick either side of the boundary from the list`);
}
for (const [id, floor] of [['dwarf', `4'0"`], ['elf', `4'8"`], ['half-elf', `4'7"`], ['half-orc', `5'0"`], ['halfling', `2'7"`], ['dragonborn', `5'8"`], ['warforged', `5'10"`]]) {
  check(listFor(id)[0] === floor, `${id} list still starts at ${floor} (got ${listFor(id)[0]})`);
}

console.log('== no size is asked ==');
const stage1 = fs.readFileSync(path.join(REPO, 'client/src/components/creator-next/Stage1OriginIdentity.jsx'), 'utf8');
check(!/label="Size"/.test(stage1) && !/set\(\{ \.\.\.state, size:/.test(stage1) && !/setMixed\(\{ size/.test(stage1), 'Origin has no size control');
const shell = fs.readFileSync(path.join(REPO, 'client/src/components/creator-next/CreatorNextShell.jsx'), 'utf8');
check(/if \(mode === 'edit'\) return\s+setState\(prev => withDerivedSize/.test(shell), 'the shell derives size during creation only');

console.log(`=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

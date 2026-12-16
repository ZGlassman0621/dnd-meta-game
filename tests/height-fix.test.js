// tests/height-fix.test.js — Gnome height list and Mixed Ancestry height
// spans (Zach, 2026-12-16). Real species registry, real trait tables, the
// real client helpers, and a real save → resume round trip.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);
const species = await imp('server/services/speciesService.js');
const { traitTablesForAllParents } = await imp('server/services/mixedAncestryService.js');
const { RACE_DEMOGRAPHICS } = await imp('client/src/data/raceDemographics.js');
const { storyStarterOptions, pickerState } = await imp('client/src/components/creator-next/storyStarters.js');
const { deriveSize, withDerivedSize, unreadHeightNote, UNREAD_HEIGHT_NOTE } = await imp('client/src/components/creator-next/sizeFromHeight.js');
const P = await imp('client/src/components/creator-next/stage1Persistence.js');

let passed = 0, failed = 0;
function check(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}

const ALL = species.listSpecies().map((e) => species.toClientShape(e));
const entry = (id) => ALL.find((e) => e.id === id);
const h = (inches) => `${Math.floor(inches / 12)}'${inches % 12}"`;
const span = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => h(lo + i));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mixedState = (parents, height = '') => ({ ...P.blankStage1State(), height, mixedAncestry: { parents, traits: [], size: '', speed: 30 } });
const listFor = (state, e = null) => storyStarterOptions('height', state, e)?.options.map((o) => o.value) || null;
const size = (parents, height) => deriveSize(mixedState(parents, height), null, ALL);

console.log('== Gnome ==');
const gnome = listFor({ race: 'gnome' }, entry('gnome'));
check(same(gnome, span(36, 48)), `Gnome lists 3'0" to 4'0" (got ${gnome})`);
check(new Set(gnome).size === 13, 'thirteen heights, none twice');
for (const v of span(36, 48)) check(deriveSize({ ...P.blankStage1State(), race: 'gnome', height: v }, entry('gnome'), ALL) === 'Small', `Gnome at ${v} is Small`);
check(same(Object.keys(RACE_DEMOGRAPHICS.gnome), ['height']), 'Gnome carries height and nothing else');
for (const f of ['age', 'weight', 'eye_color', 'hair_color', 'skin_color', 'physical_build']) check(storyStarterOptions(f, { race: 'gnome' }, entry('gnome')) === null, `Gnome ${f} stays free text`);

console.log('== all offered pairs ==');
// The live parent ranges in inches, written out so a changed list is caught.
const RANGES = { aasimar: [24, 79], dragonborn: [68, 88], dwarf: [48, 60], elf: [56, 79], gnome: [36, 48], halfling: [31, 43], human: [24, 79], tiefling: [36, 79] };
const offered = traitTablesForAllParents().filter((t) => t.available !== false).map((t) => t.speciesId).sort();
check(same(offered, Object.keys(RANGES)), `the offered parents are the eight (got ${offered})`);
for (const [id, [lo, hi]] of Object.entries(RANGES)) check(same(listFor({ race: id }, entry(id)), span(lo, hi)), `${id} on its own is ${h(lo)} to ${h(hi)}`);
let pairs = 0, gnomePairs = 0;
for (let i = 0; i < offered.length; i++) {
  for (let j = i + 1; j < offered.length; j++) {
    const [a, b] = [offered[i], offered[j]];
    const lo = Math.min(RANGES[a]?.[0], RANGES[b]?.[0]);
    const hi = Math.max(RANGES[a]?.[1], RANGES[b]?.[1]);
    const got = listFor(mixedState([a, b]));
    pairs++;
    if (a === 'gnome' || b === 'gnome') gnomePairs++;
    check(same(got, span(lo, hi)), `${a}/${b} lists every height ${h(lo)} to ${h(hi)} once (got ${got?.[0]} to ${got?.at(-1)}, ${got?.length})`);
    check(same(got, listFor(mixedState([b, a]))), `${a}/${b} is the same reversed`);
    console.log(`  ${a}/${b}: ${got?.[0]} to ${got?.at(-1)} (${got?.length})`);
  }
}
check(pairs === 28 && gnomePairs === 7, `28 pairs, 7 with a Gnome (got ${pairs}, ${gnomePairs})`);

console.log('== gaps are filled ==');
for (const [a, b, lo, hi] of [['dwarf', 'halfling', 44, 47], ['dragonborn', 'dwarf', 61, 67], ['dragonborn', 'halfling', 44, 67], ['elf', 'halfling', 44, 55], ['dragonborn', 'gnome', 49, 67], ['elf', 'gnome', 49, 55]]) {
  const got = listFor(mixedState([a, b]));
  check(span(lo, hi).every((v) => got.includes(v)), `${a}/${b} includes ${h(lo)} to ${h(hi)}`);
}

console.log('== size is unchanged ==');
check(size(['dwarf', 'halfling'], `4'0"`) === 'Small', `Dwarf/Halfling 4'0" is Small`);
check(size(['dwarf', 'halfling'], `4'1"`) === 'Medium', `Dwarf/Halfling 4'1" is Medium`);
check(size(['dwarf', 'dragonborn'], `4'0"`) === 'Medium', `Dwarf/Dragonborn 4'0" stays Medium`);
check(listFor(mixedState(['gnome', 'halfling'])).every((v) => size(['gnome', 'halfling'], v) === 'Small'), 'Gnome/Halfling is Small at every listed height');
check(listFor(mixedState(['dragonborn', 'elf'])).every((v) => size(['dragonborn', 'elf'], v) === 'Medium'), 'Dragonborn/Elf never claims Small');
for (const id of ['human', 'aasimar', 'tiefling']) {
  const at = (v) => deriveSize({ ...P.blankStage1State(), race: id, height: v }, entry(id), ALL);
  check(at(`4'0"`) === 'Small' && at(`4'1"`) === 'Medium', `${id} boundary unchanged`);
}

console.log('== changing a parent refreshes the list ==');
check(same(listFor(mixedState(['dwarf', 'halfling'])), span(31, 60)), `Dwarf/Halfling is 2'7" to 5'0"`);
check(same(listFor(mixedState(['dwarf', 'dragonborn'])), span(48, 88)), 'swapping one parent gives the new span');
check(listFor(mixedState([])) === null && listFor(mixedState(['dwarf', ''])) === null && listFor(mixedState(['', 'elf'])) === null, 'fewer than two parents: no list');
check(listFor({ ...mixedState(['dwarf', 'elf']), race: 'gnome' })[0] === h(48), 'a mixed record never takes a single species list');
for (const f of ['age', 'weight', 'eye_color', 'hair_color', 'skin_color', 'physical_build']) check(storyStarterOptions(f, mixedState(['human', 'elf'])) === null, `mixed ${f} stays free text`);

console.log('== typed heights ==');
const typed = (parents, height) => unreadHeightNote(mixedState(parents, height), null, ALL);
const one = (race, height) => unreadHeightNote({ ...P.blankStage1State(), race, height }, entry(race), ALL);
check(size(['human', 'elf'], '3 ft 11 in') === 'Small' && typed(['human', 'elf'], '3 ft 11 in') === '', 'a readable typed height sets size, no note');
const own = 'about as tall as a barrel';
let st = withDerivedSize(mixedState(['dwarf', 'halfling'], own), null, ALL);
check(st.height === own && st.mixedAncestry.size === 'Medium', 'unreadable: the exact words are kept, usual size used');
check(typed(['dwarf', 'halfling'], own) === UNREAD_HEIGHT_NOTE, 'unreadable mixed height shows the note');
for (const id of ['human', 'aasimar', 'tiefling']) check(one(id, own) === UNREAD_HEIGHT_NOTE, `unreadable ${id} height shows the note`);
for (const id of ['gnome', 'dwarf', 'elf']) check(one(id, own) === '', `${id} has one size: no note`);
check(typed(['dwarf', 'dragonborn'], own) === '' && one('human', '') === '' && one('human', `5'2"`) === '' && one('', own) === '', 'no note when the size is not affected');
check(!/[_{}]|size:|parse|invalid|field|error/i.test(UNREAD_HEIGHT_NOTE) && /could not be read/.test(UNREAD_HEIGHT_NOTE) && /usual size/.test(UNREAD_HEIGHT_NOTE), 'the note is in plain words');
const stage5 = fs.readFileSync(path.join(REPO, 'client/src/components/creator-next/Stage5GearStory.jsx'), 'utf8');
const shell = fs.readFileSync(path.join(REPO, 'client/src/components/creator-next/CreatorNextShell.jsx'), 'utf8');
check(/import \{ unreadHeightNote \} from '\.\/sizeFromHeight\.js'/.test(stage5) && stage5.includes('{heightNote}') && stage5.includes("isEdit ? '' : unreadHeightNote("), 'Gear & Story shows the note during creation');
check(shell.includes("speciesEntries={species} isEdit={mode === 'edit'} />"), 'the shell passes the species list to Gear & Story');

console.log('== save → resume ==');
const db = await imp('server/database.js');
await db.initDatabase();
const app = express();
app.use(express.json());
app.use('/api/character', (await imp('server/routes/character.js')).default);
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
try {
  for (const [label, seed, wantSize] of [
    ['Gnome', { race: 'gnome', height: `3'4"` }, 'Small'],
    ['Dwarf/Halfling', { ...mixedState(['dwarf', 'halfling'], `3'9"`) }, 'Small'],
    ['Dwarf/Halfling typed', { ...mixedState(['dwarf', 'halfling'], own) }, 'Medium'],
  ]) {
    const start = { ...P.blankStage1State(), ...seed };
    const state = withDerivedSize(start, entry(start.race) || null, ALL);
    const res = await fetch(`${base}/api/character`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `TEST_HeightFix ${label}`, race: state.race || 'human', class: 'cleric', ...P.buildStage1ProgressBody(state) }),
    });
    const created = await res.json();
    check(res.status === 201, `${label}: draft saves (got ${res.status} ${created.error || ''})`);
    const row = await (await fetch(`${base}/api/character/${created.id}`)).json();
    const back = P.mergeRehydratedPatch(P.blankStage1State(), P.rehydrateStateFromServerRow(row, null, null));
    check(back.height === seed.height, `${label}: height resumes exactly (got ${back.height})`);
    const backSize = back.mixedAncestry ? back.mixedAncestry.size : back.size;
    check(backSize === wantSize, `${label}: size resumes as ${wantSize} (got ${backSize})`);
    const starters = storyStarterOptions('height', back, entry(back.race) || null);
    check(pickerState(back.height, starters).mode === (seed.height === own ? 'other' : 'pick'), `${label}: the height shows as it was entered`);
    await db.dbRun('DELETE FROM characters WHERE id = ?', [created.id]);
  }
} finally {
  await new Promise((r) => server.close(r));
}

console.log(`=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

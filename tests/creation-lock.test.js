// tests/creation-lock.test.js — species, class and subclass are settled
// once a character is created (Zach, 2026-11-29;
// docs/pm/creator-lock-tooltips-merged/BRIEF.md item 1).
//
// Behaviour over the real character router and a throwaway database: a
// character is committed through POST /:id/commit, then both save paths
// are tried. A refusal must save nothing at all.
import assert from 'node:assert';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) { passed++; }
  else { failed++; console.error('  ✗', message); }
}
function group(name) { console.log('\n==', name); }

const origCwd = process.cwd();
const fromRepo = (rel) => pathToFileURL(path.join(origCwd, rel)).href;
const readRepo = (rel) => fs.readFileSync(path.join(origCwd, rel), 'utf-8');
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'creation-lock-test-')));
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;

const db = await import(fromRepo('server/database.js'));
await db.initDatabase();
const { buildStage1ProgressBody, blankStage1State } = await import(fromRepo('client/src/components/creator-next/stage1Persistence.js'));
const { creationLockRefusal } = await import(fromRepo('server/services/creationLockService.js'));
const app = express();
app.use(express.json());
app.use('/api/character', (await import(fromRepo('server/routes/character.js'))).default);
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const base = `http://127.0.0.1:${server.address().port}`;

async function req(method, url, body) {
  const res = await fetch(`${base}${url}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
const row = (id) => db.dbGet('SELECT * FROM characters WHERE id = ?', [id]);
// Everything the save paths could touch, side tables included.
async function snapshot(id) {
  const r = await row(id);
  delete r.updated_at;
  const side = {};
  for (const t of ['character_themes', 'character_origin_feats', 'character_ancestry_feats']) {
    side[t] = await db.dbAll(`SELECT * FROM ${t} WHERE character_id = ? ORDER BY rowid`, [id]);
  }
  return JSON.stringify([r, side]);
}

const ancestry = await db.dbGet("SELECT id FROM ancestry_feats WHERE list_id = 'dwarf' AND tier = 1 ORDER BY id LIMIT 1");
const STATE = {
  ...blankStage1State(),
  first_name: 'Lock', last_name: 'Tester', gender: 'Female',
  race: 'dwarf', subrace: 'Mark of Warding', ancestry_feat_id: ancestry.id,
  ancestry_feat_choices: {},
  origin_setting: 'Forgotten Realms', origin_region: 'Sword Coast',
  classId: 'fighter', subclassName: '', fightingStyle: 'Defense',
  themeId: 'soldier', themePathChoice: 'sergeant', themePathData: 'veteran', originFeat: 'savage_attacker', originFeatChoices: {},
  generation_method: 'point_buy',
  base_scores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
  // Theme +2/+1 only: the Mark of Warding gives no ability scores.
  ability_scores: { str: 17, dex: 14, con: 14, int: 12, wis: 10, cha: 8 },
  skills: ['Athletics', 'Intimidation', 'Perception'],
  tool_proficiencies: ["Smith's Tools"], languages: ['Common', 'Dwarvish'],
  gear_choice: 'packages', package_id: 'A', package_picks: {},
  alignment: 'Lawful Good', faith: 'Moradin', lifestyle: 'Modest',
  age: '27', height: "5'9\"", weight: '180 lb',
  eye_color: 'Brown', hair_color: 'Black', skin_color: 'Tan', physical_build: 'Wiry',
};
// The creator's commit body (Stage6ReviewCommit.buildCommitBody).
function commitBody(state, { edit = false } = {}) {
  const body = buildStage1ProgressBody(state);
  body.creator = 'creator-next';
  if (state.classId) body.class = state.classId;
  if (state.subclassName) body.subclass = state.subclassName;
  if (edit) { delete body.gear_choice; delete body.package_id; delete body.package_picks; }
  body.creation_phase = 'active';
  return body;
}

// ===========================================================================
group('A draft stays fully editable');
const created = await req('POST', '/api/character', { name: 'Lock Tester', class: 'fighter', race: 'dwarf', subrace: 'Mark of Warding', creator: 'creator-next', creation_phase: 'creating' });
check(created.status === 201, `draft created (got ${created.status}: ${JSON.stringify(created.json?.error || '')})`);
const id = created.json.id;
check((await row(id)).creation_phase === 'creating', 'the row is a draft');
for (const [label, body, column, want] of [
  ['species', { race: 'elf', subrace: null }, 'race', 'elf'],
  ['class', { class: 'rogue' }, 'class', 'rogue'],
  ['subclass', { class: 'fighter', subclass: 'Champion' }, 'subclass', 'Champion'],
]) {
  const r = await req('PUT', `/api/character/${id}`, body);
  check(r.status === 200 && (await row(id))[column] === want, `a draft ${label} change saves (got ${r.status}: ${JSON.stringify(r.json?.error || '')})`);
}
await req('PUT', `/api/character/${id}`, { race: 'dwarf', subrace: 'Mark of Warding', class: 'fighter', subclass: null });
const committed = await req('POST', `/api/character/${id}/commit`, commitBody(STATE));
check(committed.status === 200 && committed.json?.creation_phase === 'active',
  `the draft commits (got ${committed.status}: ${JSON.stringify(committed.json?.error || '')})`);

// ===========================================================================
group('A finished character: every change refused, nothing saved');
const before = await snapshot(id);
const MIXED = { parents: ['human', 'elf'], size: 'Medium', speed: 30, traits: [] };
const attempts = [
  ['species', { race: 'elf' }, 'species'],
  ['species cleared', { race: '' }, 'species'],
  ['variant', { subrace: 'Mountain Dwarf' }, 'species'],
  ['variant cleared', { subrace: null }, 'species'],
  ['mixed ancestry turned on', { mixed_ancestry: MIXED, race: 'human', subrace: null }, 'species'],
  ['class', { class: 'rogue' }, 'class'],
  ['subclass', { subclass: 'Champion' }, 'subclass'],
  ['class_levels', { class_levels: JSON.stringify([{ class: 'wizard', level: 1, subclass: null }]) }, 'class'],
  ['turned back into a draft', { creation_phase: 'creating' }, 'unfinished'],
];
for (const [label, change, word] of attempts) {
  // Each body also carries edits that would save on their own.
  const r = await req('PUT', `/api/character/${id}`, { name: 'Changed Name', backstory: 'Changed.', theme_id: 'sage', ...change });
  check(r.status === 400 && String(r.json?.error).includes(word) && String(r.json?.error).startsWith('A finished character'),
    `PUT ${label}: refused with a plain reason (got ${r.status}: ${JSON.stringify(r.json?.error || '')})`);
  check(await snapshot(id) === before, `PUT ${label}: nothing saved`);
}
for (const [label, change, word] of [
  ['species', { race: 'elf', subrace: null }, 'species'],
  ['variant', { subrace: 'Mountain Dwarf' }, 'species'],
  ['class', { class: 'rogue' }, 'class'],
  ['class (classId spelling)', { class: undefined, classId: 'rogue' }, 'class'],
  ['subclass', { subclass: 'Champion' }, 'subclass'],
  ['subclass (subclassName spelling)', { subclassName: 'Champion' }, 'subclass'],
  ['mixed ancestry turned on', { mixed_ancestry: MIXED }, 'species'],
]) {
  const r = await req('POST', `/api/character/${id}/commit`, { ...commitBody({ ...STATE, first_name: 'Changed' }, { edit: true }), ...change });
  check(r.status === 400 && String(r.json?.error).includes(word) && String(r.json?.error).startsWith('A finished character'),
    `commit ${label}: refused with a plain reason (got ${r.status}: ${JSON.stringify(r.json?.error || '')})`);
  check(await snapshot(id) === before, `commit ${label}: nothing saved`);
}

// ===========================================================================
group('The lock does not spread: re-sent picks, scores, skills and spells');
const resend = await req('PUT', `/api/character/${id}`, { race: 'Dwarf', subrace: 'mark of warding', class: 'Fighter' });
check(resend.status === 200, `re-sending the same picks in another spelling is not a change (got ${resend.status}: ${JSON.stringify(resend.json?.error || '')})`);
await db.dbRun("UPDATE characters SET race = 'dwarf', subrace = 'Mark of Warding', class = 'fighter' WHERE id = ?", [id]);
const scores = JSON.stringify({ str: 16, dex: 15, con: 15, int: 12, wis: 11, cha: 8 });
const skills = JSON.stringify(['Athletics', 'Intimidation', 'Survival']);
const plain = await req('PUT', `/api/character/${id}`, { ability_scores: scores, skills, known_spells: JSON.stringify(['light']), known_cantrips: JSON.stringify(['light']) });
const afterPlain = await row(id);
check(plain.status === 200 && afterPlain.ability_scores === scores, `scores stay editable (got ${plain.status}: ${JSON.stringify(plain.json?.error || '')})`);
check(afterPlain.skills === skills, 'skills stay editable');
check(afterPlain.known_spells === JSON.stringify(['light']) && afterPlain.known_cantrips === JSON.stringify(['light']), 'spells stay editable');
await db.dbRun("UPDATE characters SET known_spells = '[]', known_cantrips = '[]' WHERE id = ?", [id]); // a fighter commits with none
const edited = await req('POST', `/api/character/${id}/commit`, commitBody({
  ...STATE, first_name: 'Edited', skills: ['Athletics', 'Intimidation', 'Survival'],
  base_scores: { str: 14, dex: 15, con: 13, int: 12, wis: 10, cha: 8 },
  ability_scores: { str: 16, dex: 15, con: 14, int: 12, wis: 10, cha: 8 },
}, { edit: true }));
check(edited.status === 200, `an edit-mode commit with the same species, class and subclass saves (got ${edited.status}: ${JSON.stringify(edited.json?.error || '')})`);
check((await row(id)).first_name === 'Edited' && JSON.parse((await row(id)).ability_scores).str === 16,
  'the edit-mode commit saved the new name and scores');

// ===========================================================================
group('Mixed ancestry: the parents and traits are the species');
{
  const record = { parents: ['human', 'elf'], size: 'Medium', speed: 30, traits: [{ species: 'elf', trait: 'Keen Senses', cost: 1 }] };
  const stored = { creation_phase: 'active', race: 'Mixed Ancestry (Human / Elf)', subrace: null, mixed_ancestry_json: JSON.stringify(record), class: 'fighter', subclass: null };
  check(creationLockRefusal(stored, { mixed: { ...record, size: 'Small', versatileFeat: 'alert' } }) === null, 'size and the feat pick are not the species');
  check(creationLockRefusal(stored, { mixed: { ...record, parents: ['elf', 'human'] } }) === null, 'parent order is not a change');
  check(/species/.test(creationLockRefusal(stored, { mixed: { ...record, parents: ['human', 'dwarf'] } }) || ''), 'a different parent is refused');
  check(/species/.test(creationLockRefusal(stored, { mixed: { ...record, traits: [] } }) || ''), 'different traits are refused');
  check(/species/.test(creationLockRefusal(stored, { mixed: null }) || ''), 'turning Mixed Ancestry off is refused');
  check(/species/.test(creationLockRefusal(stored, { race: 'human' }) || ''), 'a bare species beside a mixed record is refused');
  check(creationLockRefusal({ ...stored, creation_phase: 'creating' }, { mixed: null, race: 'dwarf', class: 'rogue' }) === null, 'a draft is never refused');
  check(/class/.test(creationLockRefusal({ ...stored, creation_phase: null }, { class: 'rogue' }) || ''), 'a row with no phase counts as finished');
  check(creationLockRefusal({ ...stored, class: 'blood_hunter' }, { class: 'blood-hunter' }) === null, 'id spellings of one class match');
}

// ===========================================================================
group('The edit screen does not offer the change');
{
  const s1 = readRepo('client/src/components/creator-next/Stage1OriginIdentity.jsx');
  const s2 = readRepo('client/src/components/creator-next/Stage2ClassCalling.jsx');
  check(s1.includes("const speciesSettled = isHandoff || mode === 'edit'"), 'Stage 1 settles the species in edit mode');
  check((s1.match(/disabled=\{speciesSettled\b/g) || []).length === 5 && s1.includes('const disabled = speciesSettled ||'),
    'species chips, Mixed Ancestry, parents, traits, darkvision form and variants are closed');
  check(s1.includes('Your species is settled and cannot be changed.'), 'Stage 1 says so in player words');
  check((s2.match(/disabled=\{isSettled\}/g) || []).length === 2, 'the class and subclass pickers are closed');
  check(s2.includes('Your class and subclass are settled and cannot be changed.'), 'Stage 2 says so in player words');
  check(readRepo('client/src/components/creator-next/CreatorNextShell.jsx').match(/<Stage2ClassCalling[^>]*?\bmode=\{mode\}\s*\/>/s), 'the shell passes the mode to Stage 2');
}

server.close();
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

// tests/creator-score-cap-save.test.js — level-1 score cap + creator save
// (brief: docs/pm/creator-save-and-score-cap/BRIEF.md).
//
// The pass from the brief: Aasimar Cleric, City Watch (+2 Str, +1 Wis),
// Manual scores with a base 18 Wisdom, spells prepared, a gear package.
// Driven with the client's own request builder over real HTTP against a
// throwaway DB: draft POST, draft PUT, commit. Also pins that the dev
// server script does not use --watch, and that the creator clears an
// old save error.
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) { passed++; }
  else { failed++; console.error('  ✗', message); }
}
function group(name) { console.log('\n==', name); }

const origCwd = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-score-cap-test-'));
process.chdir(tmpDir);
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
const fromRepo = (rel) => pathToFileURL(path.join(origCwd, rel)).href;

const db = await import(fromRepo('server/database.js'));
await db.initDatabase();
const { buildStage1ProgressBody, blankStage1State } = await import(fromRepo('client/src/components/creator-next/stage1Persistence.js'));
const { resolveTheme } = await import(fromRepo('server/services/themeService.js'));

// The Stage 6 helpers are JSX: bundle the real module (Stage 6 suite pattern).
const stubPath = path.join(tmpDir, 'react-stub.mjs');
fs.writeFileSync(stubPath, [
  'export const useState = (v) => [v, () => {}];',
  'export const useEffect = () => {};',
  'export const useMemo = (f) => f();',
  'export const useRef = (v) => ({ current: v });',
  'export const useCallback = (f) => f;',
  'export const useContext = () => null;',
  'export function createElement() { return null; }',
  'export default { createElement: () => null };',
  '',
].join('\n'));
function bundle(entryRel, outName) {
  const win = path.join(origCwd, 'client', 'node_modules', '@esbuild', `win32-${process.arch}`, 'esbuild.exe');
  const bin = process.platform === 'win32' && fs.existsSync(win)
    ? win : path.join(origCwd, 'client', 'node_modules', '.bin', 'esbuild');
  const out = path.join(tmpDir, outName);
  execFileSync(bin, [path.join(origCwd, entryRel), '--bundle', '--format=esm', `--outfile=${out}`, `--alias:react=${stubPath}`, '--log-level=warning'], { stdio: 'pipe' });
  return import(pathToFileURL(out).href);
}
const { deriveScoreBreakdown, buildCommitBody } = await bundle('client/src/components/creator-next/Stage6ReviewCommit.jsx', 'stage6.bundle.mjs');
const { finalForAbility } = await bundle('client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx', 'stage4.bundle.mjs');

const app = express();
app.use(express.json());
app.use('/api/character', (await import(fromRepo('server/routes/character.js'))).default);
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
async function send(method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
const readRow = (id) => db.dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const scoresOf = (row) => JSON.parse(row.ability_scores);

const feat = await db.dbGet("SELECT id FROM ancestry_feats WHERE list_id = 'aasimar_scourge' AND tier = 1 AND (choices IS NULL OR choices = '[]') ORDER BY choice_index LIMIT 1");
const BASE = { str: 13, dex: 18, con: 16, int: 15, wis: 18, cha: 3 };
const CAPPED = { str: 15, dex: 18, con: 16, int: 15, wis: 18, cha: 3 };

function creatorState(overrides = {}) {
  return {
    ...blankStage1State(),
    first_name: 'Cap', last_name: 'Tester', gender: 'Male', race: 'aasimar', size: 'Medium',
    origin_setting: 'Forgotten Realms', origin_region: 'Great Glacier', ancestry_feat_id: feat.id,
    classId: 'cleric', knownCantrips: ['light', 'sacred flame', 'word of radiance', 'spare the dying'],
    themeId: 'city_watch', themePathChoice: 'Luskan', originFeat: 'alert',
    generation_method: 'manual', base_scores: BASE, ability_scores: CAPPED,
    skills: ['Athletics', 'Insight', 'History', 'Medicine'], classSkillPicks: ['History', 'Medicine'],
    languages: ['Common', 'Celestial'], prepared_spells: ['bless', 'ceremony', 'guiding bolt', 'shield of faith'],
    gear_choice: 'packages', package_id: 'A', package_picks: { holy: { alternative: 0 } },
    alignment: 'Lawful Good', faith: 'Lathander', lifestyle: 'Poor', age: '22', height: "5'10\"", weight: '160 lb',
    eye_color: 'Pale Blue', hair_color: 'Silver', skin_color: 'Fair', physical_build: 'Lean',
    ...overrides,
  };
}
const draftBody = (state) => ({ ...buildStage1ProgressBody(state), creator: 'creator-next', class: state.classId });

group('(a) client: base 18 + modifier shows 18, modifier +4');
{
  check(finalForAbility('wis', 18, {}, {}, { wis: 1 }) === 18, 'theme +1 on 18 stays 18');
  check(finalForAbility('str', 17, { str: 2 }, {}, { str: 2 }) === 18, 'species + theme on 17 stops at 18');
  check(finalForAbility('str', 13, {}, {}, { str: 2 }) === 15, 'a sum under the cap is untouched');
  const bd = deriveScoreBreakdown(creatorState(), { id: 'aasimar' }, resolveTheme('city_watch'));
  const wis = bd.rows.find((r) => r.ab === 'wis');
  check(wis.base === 18 && wis.theme === 1 && wis.final === 18, `Review row is 18 + 1 = 18 (got ${JSON.stringify(wis)})`);
  check(wis.mod === 4 && wis.clamped === true, `modifier is +4 and the row is marked capped (got ${wis.mod}, ${wis.clamped})`);
}

group('(b) end to end: draft, save, create');
{
  const state = creatorState();
  const created = await send('POST', '/api/character', { ...draftBody(state), creation_phase: 'creating' });
  check(created.status === 201, `draft POST is 201 (got ${created.status}: ${created.json?.error})`);
  const id = created.json?.id;
  const saved = await send('PUT', `/api/character/${id}`, draftBody(state));
  check(saved.status === 200, `draft PUT is 200 (got ${saved.status}: ${saved.json?.error})`);
  const done = await send('POST', `/api/character/${id}/commit`, buildCommitBody(state));
  check(done.status === 200, `create is 200 (got ${done.status}: ${done.json?.error})`);
  const row = await readRow(id);
  check(row.creation_phase === 'active', `character is active (got ${row.creation_phase})`);
  check(scoresOf(row).wis === 18, `saved Wisdom is 18 (got ${scoresOf(row).wis})`);
  check(JSON.stringify(scoresOf(row)) === JSON.stringify(CAPPED), `all saved scores match (got ${row.ability_scores})`);
}

group('(c) a sent 19 is saved as 18 (POST, PUT, create)');
{
  const state = creatorState({ ability_scores: { ...CAPPED, wis: 19 } });
  const created = await send('POST', '/api/character', { ...draftBody(state), creation_phase: 'creating' });
  check(created.status === 201, `POST with 19 is 201 (got ${created.status}: ${created.json?.error})`);
  const id = created.json?.id;
  check(scoresOf(await readRow(id)).wis === 18, 'POST stores 18');
  const saved = await send('PUT', `/api/character/${id}`, draftBody(state));
  check(saved.status === 200, `PUT with 19 is 200 (got ${saved.status}: ${saved.json?.error})`);
  check(scoresOf(await readRow(id)).wis === 18, 'PUT stores 18');
  const done = await send('POST', `/api/character/${id}/commit`, buildCommitBody(state));
  check(done.status === 200, `create with 19 is 200 (got ${done.status}: ${done.json?.error})`);
  check(scoresOf(await readRow(id)).wis === 18, 'create stores 18');
}

group('(d) a draft already stored with 19 is created as 18');
{
  const state = creatorState();
  const created = await send('POST', '/api/character', { ...draftBody(state), creation_phase: 'creating' });
  const id = created.json?.id;
  await db.dbRun('UPDATE characters SET ability_scores = ? WHERE id = ?', [JSON.stringify({ ...CAPPED, wis: 19 }), id]);
  const body = buildCommitBody(state);
  delete body.ability_scores;
  delete body.base_scores;
  delete body.ability_choice_picks;
  delete body.generation_method;
  const done = await send('POST', `/api/character/${id}/commit`, body);
  check(done.status === 200, `create without re-sent scores is 200 (got ${done.status}: ${done.json?.error})`);
  check(scoresOf(await readRow(id)).wis === 18, 'the stored 19 becomes 18');
}

group('(e) save error: stable dev server, banner cleared');
{
  const pkg = JSON.parse(fs.readFileSync(path.join(origCwd, 'package.json'), 'utf8'));
  check(!pkg.scripts.server.includes('--watch'), `npm run server does not use --watch (got ${pkg.scripts.server})`);
  const shell = fs.readFileSync(path.join(origCwd, 'client/src/components/creator-next/CreatorNextShell.jsx'), 'utf8');
  check(/const next = async \(\) => \{\s+if \(saving\) return\s+setSaveError\(null\)/.test(shell), 'Next clears the old save error');
  check(/const jumpTo = [\s\S]{0,200}setSaveError\(null\)/.test(shell), 'moving between screens clears it too');
}

await new Promise((r) => server.close(r));
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

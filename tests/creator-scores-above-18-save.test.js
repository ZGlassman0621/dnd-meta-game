// tests/creator-scores-above-18-save.test.js — scores above 18 + creator
// save (brief: docs/pm/creator-save-and-score-cap/BRIEF.md, with Zach's
// correction of 2026-12-10: bonuses can push a score past 18, so base 18
// +1 saves as 19 and base 18 +4 saves as 22).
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
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-scores-test-'));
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
const FINAL = { str: 15, dex: 18, con: 16, int: 15, wis: 19, cha: 3 };

function creatorState(overrides = {}) {
  return {
    ...blankStage1State(),
    first_name: 'Cap', last_name: 'Tester', gender: 'Male', race: 'aasimar', subrace: 'Scourge', size: 'Medium',
    origin_setting: 'Forgotten Realms', origin_region: 'Great Glacier', ancestry_feat_id: feat.id,
    classId: 'cleric', knownCantrips: ['light', 'sacred flame', 'word of radiance', 'spare the dying'],
    themeId: 'city_watch', themePathChoice: 'Luskan', originFeat: 'alert',
    generation_method: 'manual', base_scores: BASE, ability_scores: FINAL,
    skills: ['Athletics', 'Insight', 'History', 'Medicine'], classSkillPicks: ['History', 'Medicine'],
    languages: ['Common', 'Celestial'], prepared_spells: ['bless', 'ceremony', 'guiding bolt', 'shield of faith'],
    gear_choice: 'packages', package_id: 'A', package_picks: { holy: { alternative: 0 } },
    alignment: 'Lawful Good', faith: 'Lathander', lifestyle: 'Poor', age: '22', height: "5'10\"", weight: '160 lb',
    eye_color: 'Pale Blue', hair_color: 'Silver', skin_color: 'Fair', physical_build: 'Lean',
    ...overrides,
  };
}
const draftBody = (state) => ({ ...buildStage1ProgressBody(state), creator: 'creator-next', class: state.classId });

group('(a) client: bonuses push a score past 18');
{
  check(finalForAbility('wis', 18, {}, {}, { wis: 1 }) === 19, 'base 18 + 1 is 19');
  check(finalForAbility('wis', 18, { wis: 2 }, {}, { wis: 2 }) === 22, 'base 18 + 4 is 22');
  const bd = deriveScoreBreakdown(creatorState(), { id: 'aasimar' }, resolveTheme('city_watch'));
  const wis = bd.rows.find((r) => r.ab === 'wis');
  check(wis.base === 18 && wis.theme === 1 && wis.final === 19, `Review row is 18 + 1 = 19 (got ${JSON.stringify(wis)})`);
  check(wis.mod === 4, `modifier for 19 is +4 (got ${wis.mod})`);
  const big = deriveScoreBreakdown(creatorState(), { id: 'x', abilityScoreIncrease: { wis: 3 } }, resolveTheme('city_watch'))
    .rows.find((r) => r.ab === 'wis');
  check(big.final === 22 && big.mod === 6, `Review row is 18 + 4 = 22, modifier +6 (got ${big.final}, ${big.mod})`);
}

group('(b) end to end: draft, save, create keeps 19');
{
  const state = creatorState();
  const created = await send('POST', '/api/character', { ...draftBody(state), creation_phase: 'creating' });
  check(created.status === 201, `draft POST is 201 (got ${created.status}: ${created.json?.error})`);
  const id = created.json?.id;
  check(scoresOf(await readRow(id)).wis === 19, 'POST stores 19');
  const saved = await send('PUT', `/api/character/${id}`, draftBody(state));
  check(saved.status === 200, `draft PUT is 200 (got ${saved.status}: ${saved.json?.error})`);
  check(scoresOf(await readRow(id)).wis === 19, 'PUT stores 19');
  const done = await send('POST', `/api/character/${id}/commit`, buildCommitBody(state));
  check(done.status === 200, `create is 200 (got ${done.status}: ${done.json?.error})`);
  const row = await readRow(id);
  check(row.creation_phase === 'active', `character is active (got ${row.creation_phase})`);
  check(JSON.stringify(scoresOf(row)) === JSON.stringify(FINAL), `all saved scores match (got ${row.ability_scores})`);
}

group('(c) save error: stable dev server, banner cleared');
{
  const pkg = JSON.parse(fs.readFileSync(path.join(origCwd, 'package.json'), 'utf8'));
  check(!pkg.scripts.server.includes('--watch'), `npm run server does not use --watch (got ${pkg.scripts.server})`);
  const shell = fs.readFileSync(path.join(origCwd, 'client/src/components/creator-next/CreatorNextShell.jsx'), 'utf8');
  check(/const next = async \(\) => \{\s+if \(saving\) return\s+setSaveError\(null\)/.test(shell), 'Next clears the old save error');
  check(/const jumpTo = [\s\S]{0,200}setSaveError\(null\)/.test(shell), 'moving between screens clears it too');
}

group('(d) creation blocks a base above 18');
{
  const state = creatorState({ base_scores: { ...BASE, wis: 19 }, ability_scores: { ...FINAL, wis: 20 } });
  const refused = await send('POST', '/api/character', { ...draftBody(state), creation_phase: 'creating' });
  check(refused.status === 400 && /manual wis must be 3-18/.test(refused.json?.error), `base 19 is refused (got ${refused.status}: ${refused.json?.error})`);
}

group('(e) level-up: an increase has no maximum');
{
  const { awardSessionXP } = await import(fromRepo('server/services/xpService.js'));
  const created = await send('POST', '/api/character', { name: 'Level Four', class: 'Fighter', subclass: 'Champion', race: 'human', level: 3, max_hp: 28, current_hp: 28, ability_scores: JSON.stringify({ str: 20, dex: 14, con: 14, int: 10, wis: 22, cha: 10 }) });
  const id = created.json?.id;
  await db.dbRun('UPDATE characters SET experience = ? WHERE id = ?', [2700 - 1, id]);
  await awardSessionXP(id, { combat: 6, exploration: 7, quests: 8, discovery: null, social: 5 }, { get: db.dbGet, run: db.dbRun });
  const up = await send('POST', `/api/character/level-up/${id}`, { selectedClass: 'Fighter', hpRoll: 'average', asiChoice: { type: 'asi', increases: { str: 1, wis: 1 } } });
  check(up.status === 200, `level-up is 200 (got ${up.status}: ${up.json?.error})`);
  const after = scoresOf(await readRow(id));
  check(after.str === 21, `Strength 20 + 1 is 21 (got ${after.str})`);
  check(after.wis === 23, `Wisdom 22 + 1 is 23 (got ${after.wis})`);
}

await new Promise((r) => server.close(r));
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

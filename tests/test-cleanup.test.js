/**
 * Crashed runs must not poison later files (docs/pm/test-cleanup-fix/BRIEF.md).
 * Plants what a campaign-rolling run that died partway leaves behind, shows the
 * old cleanup is refused, then runs the cleanups for real, including the two
 * files that went red, against those rows. The test characters are invented.
 *
 * Run: npm test test-cleanup
 */
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { seedTurnFixture } from './helpers/llmHarness.js';
import { purgeLeftovers, purgeTestRows } from './helpers/purgeFixtures.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}

await initDatabase();
const { buildCampaign, templateFill } = await import('../server/services/campaignBuildService.js');
const { acceptQuest } = await import('../server/services/campaignChapterService.js');

const insert = async (table, row) => Number((await dbRun(
  `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`,
  Object.values(row),
)).lastInsertRowid);
const count = async (table, where) => Number((await dbGet(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`)).n);
const MINE = "substr(name, 1, 8) IN ('TEST_CR_', 'TEST_CR ')";
const leftovers = async () => ({
  heroes: await count('characters', MINE), campaigns: await count('campaigns', MINE), npcs: await count('npcs', MINE),
});
/** The statement both red files ran. */
const oldDelete = () => dbRun("DELETE FROM characters WHERE name LIKE 'TEST_%'").then(() => null, (e) => e.message);

let planted = 0;
/** What a crash partway through campaign-rolling leaves: a built chapter, and rows linked every awkward way. */
async function plantCrash() {
  const prefix = `TEST_CR_PROOF${++planted}`;
  const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
  await dbRun('UPDATE characters SET level = 1 WHERE id = ?', [f.characterId]);
  await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [f.sessionId]);
  await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed: `${prefix}-seed`, fill: templateFill, year: 1374, region: 'Test Vale' });
  const main = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
  await acceptQuest(f.campaignId, main.id);

  const npcId = await insert('npcs', { name: 'TEST_CR Passerby', race: 'Human' });
  const companionId = await insert('companions', { npc_id: npcId, recruited_by_character_id: f.characterId, recruited_session_id: f.sessionId });
  // a table the old hand-written steps missed
  await insert('companion_activities', { companion_id: companionId, character_id: f.characterId, activity_type: 'training', start_game_day: 1, expected_duration_days: 3 });
  // link columns the older helper does not know by name
  await insert('world_events', { title: 'TEST_CR event', campaign_id: f.campaignId, triggered_by_character_id: f.characterId });
  await insert('canon_facts', { campaign_id: f.campaignId, character_id: f.characterId, category: 'npc', subject: 'TEST_CR subject', fact: 'TEST_CR fact', source_session_id: f.sessionId });
  // two links deep: queue entry -> quest -> hero
  const questId = await insert('quests', { character_id: f.characterId, campaign_id: f.campaignId, title: 'TEST_CR quest', premise: 'TEST_CR premise' });
  await insert('narrative_queue', { character_id: f.characterId, campaign_id: f.campaignId, event_type: 'test', title: 'TEST_CR note', description: 'TEST_CR', related_quest_id: questId, related_companion_id: companionId });
  return f;
}

/** Run a test file the way the runner does, on this same throwaway database. */
function runFile(name, tries = 2) {
  const path = (rel) => fileURLToPath(new URL(rel, import.meta.url));
  const preload = process.platform === 'win32' ? ['--import', pathToFileURL(path('./helpers/windowsExitSettle.mjs')).href] : [];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [...preload, path(`./${name}.test.js`)], { cwd: path('..'), env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), 60000);
    child.on('close', (code) => {
      clearTimeout(timer);
      // the random Windows native crash: one more try, as the runner does
      if (code === 3221225477 && tries > 1 && !/✗/.test(out)) resolve(runFile(name, tries - 1));
      else resolve({ code, out });
    });
  });
}

console.log('\n=== 1. The failure, reproduced ===');
// Not TEST_-named: no cleanup may delete these.
const bystander = await insert('characters', { name: 'Bystander Bram', class: 'Fighter', level: 1, current_hp: 5, max_hp: 5, current_location: 'Elsewhere', experience_to_next_level: 300 });
// combat-resolution's prefix: LIKE 'TEST_CR_%' would match it
const neighbour = await insert('characters', { name: 'TEST_CRES Hero', class: 'Fighter', level: 1, current_hp: 5, max_hp: 5, current_location: 'Elsewhere', experience_to_next_level: 300 });
const first = await plantCrash();
await plantCrash();
{
  const had = await leftovers();
  const linked = await count('campaign_chapters', `campaign_id = ${first.campaignId}`);
  check(had.heroes === 2 && had.campaigns === 2 && had.npcs === 2 && linked === 1, `a crashed run's leftovers are planted, with a built chapter (${JSON.stringify(had)})`);
  const refused = await oldDelete();
  check(/FOREIGN KEY/i.test(refused || ''), `the old delete is refused, as it was in the gate run (${refused})`);
}

console.log('\n=== 2. campaign-rolling clears its own leftovers at start ===');
{
  const left = await purgeLeftovers('TEST_CR');
  const had = await leftovers();
  check(left === 0 && had.heroes === 0 && had.campaigns === 0 && had.npcs === 0, `every TEST_CR_ hero, campaign and named NPC is gone (${JSON.stringify(had)})`);
  check(await count('campaign_chapters', `campaign_id = ${first.campaignId}`) === 0 && await count('dm_sessions', `character_id = ${first.characterId}`) === 0, 'and their chapters and sessions with them');
  check(await count('characters', `id IN (${bystander}, ${neighbour})`) === 2, 'TEST_CRES and a non-test hero are left alone');
  check(await purgeLeftovers('TEST_CR') === 0, 'with nothing to clear it does nothing, and does not fail');
}

console.log('\n=== 3. Every file with a shared sweep, run against leftovers nobody cleared ===');
// The first two went red in the gate run. living-world and npc-aging only log a
// failed cleanup, so their output is read as well as their exit code.
// campaign-import sweeps NPCs only, so only the NPC has to be gone after it.
for (const name of ['session-end', 'companion-activities', 'living-world', 'npc-aging', 'campaign-import']) {
  await plantCrash();
  check(/FOREIGN KEY/i.test((await oldDelete()) || ''), `${name}: the leftovers would block the old delete`);
  const run = await runFile(name);
  const had = await leftovers();
  const left = name === 'campaign-import' ? had.npcs : had.heroes;
  // cleanup messages only: living-world logs an expected foreign key error of its own
  const complaint = /Cleanup error|Cleanup partial|Test cleanup (refused|could not)/i.test(run.out);
  check(run.code === 0 && left === 0 && !complaint, `${name} passes with them there, and its sweep clears them (exit ${run.code}, ${left} left)`);
  const totals = [...run.out.matchAll(/\d+ passed, \d+ failed/g)].pop();
  console.log(`    ${name}'s own totals: ${totals ? totals[0] : 'none printed'}`);
  if (run.code !== 0 || complaint) console.log(run.out.split('\n').slice(-25).join('\n'));
  await purgeLeftovers('TEST_CR');
}
check(await count('characters', `id = ${bystander}`) === 1, 'the non-test hero survived all five files');

console.log('\n=== 4. The shared sweep keeps to test rows ===');
{
  const f = await plantCrash();
  // a hero outside the pattern, pointing at a doomed campaign: unlinked, never deleted
  await dbRun('UPDATE characters SET campaign_id = ? WHERE id = ?', [f.campaignId, bystander]);
  await purgeTestRows([
    { table: 'npcs', where: "name LIKE 'TEST_%'" },
    { table: 'characters', where: "name LIKE 'TEST_%'" },
    { table: 'campaigns', where: "name LIKE 'TEST_%'" },
  ]);
  const b = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [bystander]);
  check(await count('characters', "name LIKE 'TEST_%'") === 0 && await count('campaigns', "name LIKE 'TEST_%'") === 0, 'the sweep the other files use removes every TEST_ hero and campaign');
  check(!!b && b.campaign_id === null, 'a non-test hero in a test campaign is kept and only unlinked');
  check((await dbAll('PRAGMA foreign_key_check')).length === 0, 'no row is left pointing at nothing');

  const url = process.env.TURSO_DATABASE_URL;
  process.env.TURSO_DATABASE_URL = 'file:local.db';
  const no = async (run) => run().then(() => '', (e) => e.message);
  const refusals = [await no(() => purgeTestRows([{ table: 'characters', where: '1' }])), await no(() => purgeLeftovers('TEST_CR'))];
  process.env.TURSO_DATABASE_URL = url;
  check(refusals.every((m) => /not the throwaway test database/.test(m)) && await count('characters', `id = ${bystander}`) === 1, 'both refuse to run against anything but the throwaway database');
}
await dbRun('DELETE FROM characters WHERE id = ?', [bystander]);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

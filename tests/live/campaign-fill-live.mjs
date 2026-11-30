#!/usr/bin/env node
/**
 * LIVE campaign-fill check (docs/pm/campaign-fill/BRIEF.md). NOT part of `npm test`. Run on purpose:
 *
 *   npm run test:campaign-fill                 one build of each kind
 *   npm run test:campaign-fill -- 10           ten of each
 *   npm run test:campaign-fill -- 1 play       ... then play the opening turns of the brewery
 *
 * Needs Ollama running with the planner's model pulled. Uses a throwaway database
 * (fill-live.db in the OS temp folder), never the real one. Builds go through the
 * real route (POST /api/campaign/:id/build) and the real planner. Results and the
 * chapters as written go to the temp folder too; the path is printed.
 *
 * The test characters and descriptions are invented.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.env.FILL_LIVE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'fill-live-'));
const DB = path.join(OUT, 'fill-live.db');
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) { try { fs.rmSync(f); } catch { /* fresh */ } }
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
const { default: express } = await import('express');
const { once } = await import('node:events');
const { checkStatus } = await imp('server/services/llm.js');
const status = await checkStatus();
if (!status.available) { console.error(`Local AI not available: ${status.error}`); process.exit(2); }
await initDatabase();
const { fillSummary, plannerModel } = await imp('server/services/campaignFillService.js');
const { safeParse } = await imp('server/utils/safeParse.js');
const { default: campaignRoutes } = await imp('server/routes/campaign.js');
const { default: dmRoutes } = await imp('server/routes/dmSession.js');
const { default: currentPlayer } = await imp('server/middleware/currentPlayer.js');
const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(currentPlayer);
app.use('/api/campaign', campaignRoutes);
app.use('/api/dm-session', dmRoutes);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, p, body) => {
  const res = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const VISIONS = [
  { name: 'TEST_FILL The Drowned Bell', tone: 'mysterious', starting_location: 'Neverwinter', description: 'A fishing village hears a bell ringing under the lake every night, and people who follow the sound do not come back. I want a mystery with a real villain behind it.' },
  { name: 'TEST_FILL Salt and Iron', tone: 'gritty', starting_location: 'Mulmaster', description: 'A failing mining town is being bought up by someone who never shows their face. Intrigue, debts and dangerous tunnels.' },
  { name: 'TEST_FILL The Goblin Fair', tone: 'comedic', starting_location: 'Waterdeep', description: 'A traveling fair has rolled in and half its performers are missing. Lighthearted, odd, with some real fights.' },
];

async function makeHero(campaignId, name, level) {
  const r = await dbRun(
    `INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience_to_next_level, campaign_id, game_day, game_year, ability_scores, armor_class, gold_gp, inventory)
     VALUES (?, 'Fighter', 'Human', ?, 24, 24, 'x', 300, ?, 100, 1492, ?, 16, 5, '[]')`,
    [name, level, campaignId, JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 })]);
  return Number(r.lastInsertRowid);
}

/** Model-written public text of one campaign, and its secrets, for the checks below. */
async function readBuild(campaignId) {
  const q = (sql) => dbAll(sql, [campaignId]);
  return {
    chapters: await q('SELECT * FROM campaign_chapters WHERE campaign_id = ?'),
    places: await q('SELECT * FROM chapter_places WHERE campaign_id = ?'),
    people: await q('SELECT p.*, n.gender, n.race FROM chapter_people p JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ?'),
    quests: await q('SELECT * FROM chapter_quests WHERE campaign_id = ?'),
    approaches: await q('SELECT a.* FROM quest_approaches a JOIN chapter_quests c ON c.id = a.chapter_quest_id WHERE c.campaign_id = ?'),
    secrets: await q('SELECT * FROM campaign_secrets WHERE campaign_id = ?'),
  };
}

function pronouns(build) {
  let checked = 0;
  let wrong = 0;
  for (const p of build.people) {
    if (!p.gender) continue;
    const secret = build.secrets.find((s) => s.person_slot_id === p.slot_id);
    const text = secret ? JSON.parse(secret.payload_json).motivation : p.motivation || '';
    const he = /\b(he|him|his)\b/i.test(text);
    const she = /\b(she|her|hers)\b/i.test(text);
    if (he === she) continue;
    checked++;
    if ((p.gender === 'male') !== he) wrong++;
  }
  return { checked, wrong };
}

const runs = Number(process.argv[2]) || 1;
const play = process.argv.includes('play');
const model = await plannerModel();
console.log(`planner ${model.model} ${model.digest}\nresults in ${OUT}`);
const report = { model, started: new Date().toISOString(), builds: [] };
let lastBrewery = null;
for (const kind of ['brewery', 'vision']) {
  for (let i = 0; i < runs; i++) {
    const v = kind === 'vision' ? VISIONS[i % VISIONS.length] : { name: `TEST_FILL Brewery ${i}`, tone: 'heroic fantasy', description: '', starting_location: '' };
    const made = (await call('POST', '/api/campaign', { ...v, setting: 'Forgotten Realms' })).body;
    const level = kind === 'vision' ? 1 + (i % 4) : 1;
    const characterId = await makeHero(made.id, `TEST_FILL Hero ${kind} ${i}`, level);
    const t0 = Date.now();
    const r = await call('POST', `/api/campaign/${made.id}/build`, { character_id: characterId, outline: kind });
    const ms = Date.now() - t0;
    const build = await readBuild(made.id);
    const log = await dbAll('SELECT * FROM campaign_fill_log WHERE campaign_id = ? ORDER BY id', [made.id]);
    const calls = log.filter((l) => l.kind === 'call').map((l) => ({ ...l, promptTokens: l.prompt_tokens, outputTokens: l.output_tokens }));
    const fills = log.filter((l) => l.kind === 'fill').map((l) => ({ slotType: l.slot_type, slotId: l.slot_id, ...safeParse(l.detail_json, {}) }));
    const gate = (await call('GET', `/api/dm-session/campaign-context/${characterId}`)).body?.campaignPlan;
    const rerolled = new Set(log.map((l) => l.build_seed)).size > 1;
    report.builds.push({ kind, i, level, name: v.name, status: r.status, error: r.body?.error || null, state: gate?.buildState, ms, rerolled, calls, fills, pronouns: pronouns(build), build });
    const s = fillSummary(fills, calls);
    console.log(`${kind} ${i}: ${r.status} ${gate?.buildState} ${(ms / 1000).toFixed(1)}s calls ${s.calls}${rerolled ? ' REROLLED' : ''}${r.body?.error ? ` ${r.body.error}` : ''} templated: ${fills.filter((f) => f.templated.length).map((f) => `${f.slotId}:${f.templated}`).join(' ') || 'none'}`);
    if (kind === 'brewery' && r.status === 201) lastBrewery = { campaignId: made.id, characterId };
  }
}
for (const kind of ['brewery', 'vision']) {
  const of = report.builds.filter((b) => b.kind === kind);
  const ok = of.filter((b) => b.status === 201);
  const walls = of.map((b) => b.ms).sort((a, b) => a - b);
  console.log(`\n== ${kind}: ${ok.length}/${of.length} ready; mean ${(walls.reduce((a, b) => a + b, 0) / of.length / 1000).toFixed(1)}s, slowest ${(walls.at(-1) / 1000).toFixed(1)}s; re-rolled ${of.filter((b) => b.rerolled).length}; pronouns wrong ${of.reduce((n, b) => n + b.pronouns.wrong, 0)}/${of.reduce((n, b) => n + b.pronouns.checked, 0)}`);
  console.log(JSON.stringify(fillSummary(of.flatMap((b) => b.fills), of.flatMap((b) => b.calls)), null, 1));
  const prompts = {};
  for (const c of of.flatMap((b) => b.calls)) (prompts[c.purpose] ??= []).push(c);
  for (const [p, cs] of Object.entries(prompts)) console.log(`   ${p}: ${cs.length} calls, prompt tokens mean ${Math.round(cs.reduce((n, c) => n + c.prompt_tokens, 0) / cs.length)} max ${Math.max(...cs.map((c) => c.prompt_tokens))}, out mean ${Math.round(cs.reduce((n, c) => n + c.output_tokens, 0) / cs.length)}, ${(cs.reduce((n, c) => n + c.ms, 0) / cs.length / 1000).toFixed(1)}s`);
}

// No secret's text in any logged call, whatever the call was for.
const secrets = (await dbAll('SELECT payload_json FROM campaign_secrets')).map((s) => JSON.parse(s.payload_json).secret.text);
async function secretLeaks() {
  const logged = await dbAll('SELECT system_prompt, user_message, conversation_history, response_text FROM ai_call_log');
  const hay = logged.map((l) => JSON.stringify(l).toLowerCase());
  const found = secrets.filter((t) => hay.some((h) => h.includes(JSON.stringify(t).slice(1, -1).toLowerCase())));
  return { calls: logged.length, secrets: secrets.length, found };
}
report.leaksAfterBuild = await secretLeaks();
console.log(`\nsecret text in a logged call: ${report.leaksAfterBuild.found.length} of ${secrets.length} secrets, over ${report.leaksAfterBuild.calls} calls`);

if (play && lastBrewery) {
  const { campaignId, characterId } = lastBrewery;
  const log = [];
  const start = await call('POST', '/api/dm-session/start', { characterId });
  const sid = start.body?.sessionId;
  log.push({ action: '(opening)', status: start.status, text: start.body?.opening || start.body?.response || start.body?.narrative || JSON.stringify(start.body).slice(0, 1500) });
  const say = async (action) => {
    const r = await call('POST', `/api/dm-session/${sid}/message`, { action });
    log.push({ action, status: r.status, text: r.body?.narrative || r.body?.response || JSON.stringify(r.body).slice(0, 800) });
  };
  await say('I greet Glowkindle and ask what the job is.');
  await say('Who else is here? I ask each of them what brings them to the brewery.');
  await say('I ask around for what people say about the rooms below.');
  const quest = await dbGet('SELECT id FROM chapter_quests WHERE campaign_id = ?', [campaignId]);
  await call('POST', `/api/campaign/${campaignId}/quest/${quest.id}/accept`);
  await say('I take the job and go down into the Beer Cellar.');
  report.play = log;
  for (const l of log) console.log(`\n> ${l.action} [${l.status}]\n${l.text}`);
  report.leaksAfterPlay = await secretLeaks();
  console.log(`\nsecret text in a logged call after play: ${report.leaksAfterPlay.found.length} of ${secrets.length} secrets, over ${report.leaksAfterPlay.calls} calls`);
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(report, null, 1));
server.close();
process.exit(0);

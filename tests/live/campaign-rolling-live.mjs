#!/usr/bin/env node
/**
 * LIVE rolling-build check (docs/pm/campaign-rolling-build/BRIEF.md). NOT part of `npm test`. Run on purpose:
 *
 *   npm run test:campaign-rolling              one of each ending
 *   npm run test:campaign-rolling -- 4         four of each
 *   npm run test:campaign-rolling -- 1 play    ... then play the opening of one chapter 2
 *
 * Builds the brewery with the real model, plays chapter 1 to its end by engine acts
 * (no DM turns), and builds chapter 2 with the real model through the real route.
 * Needs Ollama running. Uses a throwaway database, never the real one.
 *
 * Endings: 'villain'  the rival dies and the job is done
 *          'promise'  everybody lives, the job is done, a promise is owed to Glowkindle
 *          'patron'   Glowkindle dies, so the job fails and the clock ends the chapter
 *
 * The test characters and events are invented.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.env.ROLLING_LIVE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'rolling-live-'));
const DB = path.join(OUT, 'rolling-live.db');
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
const C = await imp('server/services/campaignChapterService.js');
const Ledger = await imp('server/services/campaignLedgerService.js');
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
  const t = Date.now();
  const res = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null), ms: Date.now() - t };
};

const CHRONICLE = 'The chronicle says a purple heron crowned the mayor of Thistlewick.';
const runs = Number(process.argv[2]) || 1;
const play = process.argv.includes('play');
console.log(`planner ${JSON.stringify(await plannerModel())}\nresults in ${OUT}`);
const report = { started: new Date().toISOString(), runs: [] };
let last = null;

for (let i = 0; i < runs; i++) {
  for (const ending of ['villain', 'promise', 'patron']) {
    const level = { villain: 2, promise: 3, patron: 5 }[ending];
    const made = (await call('POST', '/api/campaign', { name: `TEST_ROLL ${ending} ${i}`, setting: 'Forgotten Realms', tone: 'heroic fantasy' })).body;
    const id = made.id;
    const heroId = Number((await dbRun(
      `INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience_to_next_level, campaign_id, game_day, game_year, ability_scores, armor_class, gold_gp, inventory)
       VALUES (?, 'Fighter', 'Human', 1, 24, 24, 'x', 300, ?, 100, 1492, ?, 16, 5, '[]')`,
      [`TEST_ROLL Hero ${ending} ${i}`, id, JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 })])).lastInsertRowid);
    const one = await call('POST', `/api/campaign/${id}/build`, { character_id: heroId, outline: 'brewery' });
    const r = { ending, i, chapter1: { status: one.status, ms: one.ms, error: one.body?.error }, approaches: [] };
    report.runs.push(r);
    if (one.status !== 201) { console.log(`${ending} ${i}: chapter 1 failed ${one.body?.error}`); continue; }

    const q = await dbGet("SELECT * FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [id]);
    for (const n of [1, 2]) {
      const d = await call('POST', `/api/campaign/${id}/quest/${q.id}/decline`);
      r.approaches.push({ n, status: d.status, ms: d.ms, text: d.body?.freshApproach });
    }
    r.methods = (await dbAll('SELECT method, status, fresh, description FROM quest_approaches WHERE chapter_quest_id = ? ORDER BY id', [q.id]));
    await call('POST', `/api/campaign/${id}/quest/${q.id}/accept`);
    const person = async (where) => dbGet(`SELECT * FROM chapter_people WHERE campaign_id = ? AND ${where}`, [id]);
    const kill = async (p) => dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [p.npc_id]);
    const glow = await person("name = 'Glowkindle'");
    const rival = await person("role IN ('rival', 'enemy')");
    const dead = [];
    await dbRun("UPDATE characters SET level = ?, inventory = ? WHERE id = ?", [level, JSON.stringify([{ name: 'Potion of Healing', quantity: 1 }]), heroId]);
    if (ending === 'promise') {
      await Ledger.askAboutPromise(id, heroId, { id: glow.npc_id, name: glow.name }, 'I will find out who let the rats into your cellar');
      const asked = (await call('GET', `/api/campaign/${id}/chapter`)).body.promisesAsked;
      await call('POST', `/api/campaign/${id}/promise/${asked[0].id}/yes`);
    }
    if (ending === 'villain') { await kill(rival); dead.push(rival.name); }
    if (ending === 'patron') { await kill(glow); dead.push(glow.name); }
    if (ending === 'patron') {
      await C.evaluateChapter(id);
      await C.tickSituationClock(id, { steps: 99 });
    } else {
      await dbRun("UPDATE chapter_places SET cleared = 1, entered = 1 WHERE campaign_id = ? AND name = 'Beer Cellar'", [id]);
      await C.enterPlace(id, "Wizard's Tower Brewing Co.");
    }
    const told = Number((await dbRun("INSERT INTO dm_sessions (character_id, title, setting, tone, model, messages, status) VALUES (?, 'x', 'x', 'x', 'x', '[]', 'completed')", [heroId]).catch(() => dbRun("INSERT INTO dm_sessions (character_id, title, status) VALUES (?, 'x', 'completed')", [heroId]))).lastInsertRowid);
    await dbRun("INSERT INTO story_chronicles (campaign_id, character_id, session_id, session_number, summary) VALUES (?, ?, ?, 1, ?)", [id, heroId, told, CHRONICLE]).catch((e) => console.log('chronicle canary not planted:', e.message));
    const two = await call('POST', `/api/campaign/${id}/chapter/advance`);
    const ch = await C.currentChapter(id);
    const log = await dbAll('SELECT * FROM campaign_fill_log WHERE campaign_id = ? AND chapter = 2 ORDER BY id', [id]);
    const calls = log.filter((l) => l.kind === 'call').map((l) => ({ ...l, promptTokens: l.prompt_tokens, outputTokens: l.output_tokens }));
    const fills = log.filter((l) => l.kind === 'fill').map((l) => ({ slotType: l.slot_type, slotId: l.slot_id, ...safeParse(l.detail_json, {}) }));
    const rows = (t) => dbAll(`SELECT * FROM ${t} WHERE chapter_id = ? ORDER BY id`, [ch.id]);
    r.chapter2 = {
      status: two.status, ms: two.ms, error: two.body?.error, number: ch.number, band: [ch.level_min, ch.level_max], title: ch.title, summary: ch.summary, situation: ch.situation,
      people: await rows('chapter_people'), places: await rows('chapter_places'), quests: await rows('chapter_quests'),
      approaches: ch.number === 2 ? await dbAll('SELECT a.method, a.description FROM quest_approaches a JOIN chapter_quests q ON q.id = a.chapter_quest_id WHERE q.chapter_id = ?', [ch.id]) : [],
      threads: await dbAll('SELECT t.slot_id, t.label, c.chapter_use, c.earliest_chapter, t.status, t.resolution FROM open_threads t LEFT JOIN chapter_threads c ON c.thread_id = t.id AND c.chapter_id = ? WHERE t.campaign_id = ?', [ch.id, id]),
      build: await dbGet('SELECT state, ms, error, detail_json FROM chapter_builds WHERE campaign_id = ? AND number = 2', [id]), calls, fills,
    };
    r.dead = dead;
    const refused = []; // a way refused is closed for its own job only (campaign-seed-ingestion)
    r.problems = [
      ...(ch.number === 2 ? [] : ['chapter 2 is not in play']),
      ...r.chapter2.people.filter((p) => dead.includes(p.name)).map((p) => `${p.name} is dead and is in chapter 2`),
      ...r.chapter2.approaches.filter((a) => refused.includes(a.method)).map((a) => `refused ${a.method} is offered again`),
      ...(ch.level_min === level ? [] : [`band starts at ${ch.level_min}, the character is ${level}`]),
      ...(r.chapter2.threads.some((t) => ['referenced', 'closes'].includes(t.chapter_use)) ? [] : ['no thread is taken up']),
    ];
    const s = fillSummary(fills, calls);
    console.log(`${ending} ${i}: chapter 1 ${(one.ms / 1000).toFixed(1)}s; declines ${r.approaches.map((a) => `${a.status} ${a.ms}ms`).join(', ')}; chapter 2 ${two.status} ${(two.ms / 1000).toFixed(1)}s, ${s.calls} calls, templated ${fills.filter((f) => f.templated.length).map((f) => `${f.slotId}:${f.templated}`).join(' ') || 'none'}; ${two.body?.error || ''} PROBLEMS: ${r.problems.join('; ') || 'none'}`);
    if (ch.number === 2) last = { id, heroId };
  }
}

const prompts = await dbAll("SELECT system_prompt, user_message, conversation_history, response_text FROM ai_call_log");
const hay = prompts.map((l) => JSON.stringify(l).toLowerCase());
const secrets = (await dbAll('SELECT payload_json FROM campaign_secrets')).map((s) => JSON.parse(s.payload_json).secret.text);
report.leaks = secrets.filter((t) => hay.some((h) => h.includes(JSON.stringify(t).slice(1, -1).toLowerCase())));
report.chronicle = hay.filter((h) => h.includes('purple heron')).length;
console.log(`\nsecret text in a logged call: ${report.leaks.length} of ${secrets.length}, over ${hay.length} calls; chronicle text in a planner call: ${report.chronicle}`);
const good = report.runs.filter((r) => r.chapter2?.number === 2);
const mean = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
console.log(`chapter 2 built ${good.length}/${report.runs.length}; ms mean ${mean(good.map((r) => r.chapter2.ms))} max ${Math.max(...good.map((r) => r.chapter2.ms))}; first refusal ms ${mean(good.map((r) => r.approaches[0].ms))}; second (live) mean ${mean(good.map((r) => r.approaches[1].ms))} max ${Math.max(...good.map((r) => r.approaches[1].ms))}`);
console.log(JSON.stringify(fillSummary(good.flatMap((r) => r.chapter2.fills), good.flatMap((r) => r.chapter2.calls)), null, 1));
const byPurpose = {};
for (const c of good.flatMap((r) => r.chapter2.calls)) (byPurpose[c.purpose] ??= []).push(c);
for (const [p, cs] of Object.entries(byPurpose)) console.log(`   ${p}: ${cs.length} calls, prompt tokens mean ${mean(cs.map((c) => c.prompt_tokens))} max ${Math.max(...cs.map((c) => c.prompt_tokens))}, out mean ${mean(cs.map((c) => c.output_tokens))}, ${mean(cs.map((c) => c.ms))}ms`);

if (play && last) {
  await dbRun("UPDATE dm_sessions SET rewards_claimed = 1 WHERE character_id = ?", [last.heroId]);
  const start = await call('POST', '/api/dm-session/start', { characterId: last.heroId });
  const say = async (action) => { const r = await call('POST', `/api/dm-session/${start.body?.sessionId}/message`, { action }); console.log(`\n> ${action} [${r.status}]\n${r.body?.narrative || JSON.stringify(r.body).slice(0, 600)}`); };
  console.log(`\n(opening) [${start.status}]\n${start.body?.opening || start.body?.narrative || JSON.stringify(start.body).slice(0, 1500)}`);
  await say('I look around and ask whoever is here what is going on.');
  await say('I ask about the people I have met before, and what became of them.');
}
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(report, null, 1));
server.close();
process.exit(0);

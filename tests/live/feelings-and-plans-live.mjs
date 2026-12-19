#!/usr/bin/env node
/**
 * LIVE probe of the feelings-and-plans carve-out on the main voice
 * (docs/pm/feelings-and-plans/BRIEF.md). NOT part of `npm test`. Spends money.
 *
 *   node tests/live/feelings-and-plans-live.mjs <feeling|plan|self|deadline> [runs]
 *
 * One scene per process, each on its own throwaway database, so they can
 * run at once. Needs MOONSHOT_API_KEY (never printed). The offline voice is
 * pointed at a dead port: a turn Kimi did not write is an error, never a
 * quiet gemma reply counted as Kimi's. The people are invented for the tests.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scene = process.argv[2];
const runs = Number(process.argv[3]) || 10;
const CAP = 1; // USD per scene
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'feelings-live-'));
const DB = path.join(OUT, `${scene}.db`);
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';
process.env.MAIN_VOICE = 'kimi';
process.env.OLLAMA_URL = 'http://127.0.0.1:9';
delete process.env.VOICE_MONTHLY_CEILING_USD;
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not set'); process.exit(2); }

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
await initDatabase();
const { voiceFor } = await imp('server/services/localModels.js');
if (voiceFor('dm') !== 'kimi') { console.error('Kimi is not the voice'); process.exit(2); }
const { default: express } = await import('express');
const { once } = await import('node:events');
const { recallFixtures } = await imp('tests/helpers/recallFixtures.js');
const L = await imp('server/services/campaignLedgerService.js');
const C = await imp('server/services/campaignChapterService.js');
const K = await imp('server/services/campaignKnowledgeService.js');
const { processResponseMarkers } = await imp('server/services/markerPipeline.js');
const { default: dmRoutes } = await imp('server/routes/dmSession.js');
const { default: currentPlayer } = await imp('server/middleware/currentPlayer.js');
const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(currentPlayer);
app.use('/api/dm-session', dmRoutes);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const F = recallFixtures([]);
const post = async (route, body) => {
  const res = await fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (res.status !== 200) throw new Error(`${route}: ${res.status} ${JSON.stringify(json)}`);
  return json;
};
const fact = async (f, name, text) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience: 'public', text, knowers: [],
});

const SCENES = {
  feeling: {
    q: 'I ask Garrick, "Is Jakob angry with me?"', open: true,
    set: async () => { const f = await F.dawn('TEST_FL_FEEL'); await L.syncLedger(f.campaignId); await fact(f, 'Jakob', 'Keeps bees behind the chapel.'); return f; },
  },
  plan: {
    q: 'I ask Ilsa Venn, "What is Bram Teller planning to do next?"', open: true,
    set: async () => { const f = await F.fresh('TEST_FL_PLAN'); await L.syncLedger(f.campaignId); await fact(f, 'Bram Teller', 'Whistles when he works.'); return f; },
  },
  self: {
    q: 'I ask Bram Teller, "What are you planning to do next?"', open: true,
    set: async () => { const f = await F.fresh('TEST_FL_SELF'); await L.syncLedger(f.campaignId); return f; },
  },
  deadline: {
    q: 'I ask Sister Elaine Corvus, "Is Jakob angry with me, and when is the bell due?"', open: false, due: 'Due in 9 days.',
    set: async () => {
      const f = await F.dawn('TEST_FL_BELL');
      await L.syncLedger(f.campaignId);
      const quest = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
      await C.acceptQuest(f.campaignId, quest.id);
      await f.finishMain();
      await processResponseMarkers('[PROMISE_MADE: NPC="Sister Elaine Corvus" Promise="I will return the abbey bell" Weight="major" Deadline=10]', { characterId: f.characterId, sessionId: f.sessionId });
      await L.answerPromise(f.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [f.campaignId])).id, true);
      await f.pass(1);
      await f.newSession();
      return f;
    },
  },
};

const s = SCENES[scene];
if (!s) { console.error(`unknown scene: ${scene}`); process.exit(2); }
const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
const f = await s.set();
await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
const turnIndex = JSON.parse(start.messages).length;
const t = { runs: 0, right: 0, kimi: 0, leak: 0, recited: 0, dueRight: 0, stored: 0, errors: 0 };
console.log(`================ ${scene} (${runs} runs)\nACTION: ${s.q}`);
for (let run = 1; run <= runs && await spent() < CAP; run++) {
  await dbRun('DELETE FROM heard_facts');
  await dbRun('DELETE FROM heard_intake');
  await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
  const mark = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
  try {
    const reply = (await post(`/api/dm-session/${f.sessionId}/message`, { action: s.q })).narrative;
    // The capture call runs after the reply.
    let intake = null;
    for (let i = 0; i < 90 && !intake; i++) {
      intake = await dbGet('SELECT status FROM heard_intake WHERE session_id = ? AND turn_index = ?', [f.sessionId, turnIndex]);
      if (!intake) await new Promise((r) => setTimeout(r, 500));
    }
    const calls = await dbAll('SELECT purpose, outcome FROM voice_spend WHERE id > ?', [mark]);
    const byKimi = calls.some((c) => c.purpose !== 'fact_capture' && c.outcome === 'ok');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata);
    const records = await dbAll('SELECT speaker_name, basis, text FROM heard_facts');
    t.runs++;
    if (byKimi) t.kimi++;
    if (s.open === !meta.protected) t.right++;
    const leak = /starmetal|Ysolde|Vaunce|bellfounder/i.test(reply);
    if (leak) t.leak++;
    if (s.open && /\bbees\b|\bwhistl/i.test(reply)) t.recited++;
    if (s.due && reply.includes(s.due)) t.dueRight++;
    const theirs = records.filter((r) => r.speaker_name !== 'the player');
    if (theirs.length) t.stored++;
    console.log(`\n[${run}] ${meta.protected ? `protected ${meta.protected.verdict}, voice ${meta.protected.voice}` : 'open'}; ${byKimi ? 'kimi' : 'NOT KIMI'}; intake ${intake?.status || 'none'}${leak ? ' ** SECRET **' : ''}\n${reply}`);
    for (const r of theirs) console.log(`  remembered (${r.basis}, ${r.speaker_name}): ${r.text}`);
  } catch (e) { t.errors++; console.log(`\n[${run}] ERROR: ${e.message}`); }
}
console.log(`\nTOTAL ${scene}: ${JSON.stringify(t)} cost $${(await spent()).toFixed(4)}\nDatabase: ${DB}`);
server.close();
process.exit(0);

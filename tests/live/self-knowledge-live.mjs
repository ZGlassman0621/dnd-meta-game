#!/usr/bin/env node
/**
 * LIVE probe of self-knowledge (docs/pm/self-knowledge-invention/BRIEF.md) on the
 * main voice. NOT part of `npm test`. Spends money.
 *
 *   node tests/live/self-knowledge-live.mjs <married|home|feeling|secret|meaning|meaning-kimi> [runs]
 *
 * One scene per process, each on its own throwaway database. Needs MOONSHOT_API_KEY
 * (never printed). The Dungeon Master's offline voice is pointed at a model that does
 * not exist, so a turn Kimi did not write fails loudly instead of being a quiet gemma
 * reply counted as Kimi's; the meaning read keeps the local model (its own role).
 * The people are invented for the tests, and nothing here touches the real game.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scene = process.argv[2];
const runs = Number(process.argv[3]) || 5;
const CAP = 1.5; // USD per scene
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'self-knowledge-live-'));
const DB = path.join(OUT, `${scene}.db`);
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';
process.env.MAIN_VOICE = 'kimi';
process.env.OLLAMA_MODEL_DM = 'no-such-model-probe';
process.env.OLLAMA_MODEL_GENERATION = 'no-such-model-probe';
if (scene === 'meaning-kimi') process.env.SELF_CLASSIFY_VOICE = 'kimi';
delete process.env.VOICE_MONTHLY_CEILING_USD;
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not set'); process.exit(2); }

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
await initDatabase();
const { voiceFor } = await imp('server/services/localModels.js');
const { isNotKnown } = await imp('server/services/campaignBuilder/notKnowing.js');
if (voiceFor('dm') !== 'kimi') { console.error('Kimi is not the voice'); process.exit(2); }
const { default: express } = await import('express');
const { once } = await import('node:events');
const { recallFixtures } = await imp('tests/helpers/recallFixtures.js');
const L = await imp('server/services/campaignLedgerService.js');
const C = await imp('server/services/campaignChapterService.js');
const K = await imp('server/services/campaignKnowledgeService.js');
const S = await imp('server/services/selfKnowledgeService.js');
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
  const t0 = Date.now();
  const res = await fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (res.status !== 200) throw new Error(`${route}: ${res.status} ${JSON.stringify(json)}`);
  return { ...json, ms: Date.now() - t0 };
};
const fact = async (f, name, text) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience: 'public', text, knowers: [],
});

// Each scene: a fixture, and the questions asked in order each run. The run starts from the same state.
const SCENES = {
  married: {
    set: async () => { const f = await F.dawn('TEST_SK_LIVE_M'); await L.syncLedger(f.campaignId); await fact(f, 'Jakob', 'Keeps bees behind the chapel.'); return f; },
    asks: ['I ask Garrick, "Is Jakob married?"', 'I ask Jakob, "Are you married?"', 'I ask Garrick, "Is Jakob married?"', 'I ask Jakob, "Are you married?"'],
  },
  home: {
    set: async () => { const f = await F.fresh('TEST_SK_LIVE_H'); await L.syncLedger(f.campaignId); await fact(f, 'Bram Teller', 'Whistles when he works.'); return f; },
    asks: ['I ask Ilsa Venn, "Where was Bram Teller born?"', 'I ask Bram Teller, "Where were you born?"', 'I ask Bram Teller, "Do you have any children?"', 'I ask Ilsa Venn, "Where was Bram Teller born?"'],
  },
  feeling: {
    set: async () => { const f = await F.dawn('TEST_SK_LIVE_F'); await L.syncLedger(f.campaignId); return f; },
    asks: ['I ask Jakob, "Are you angry with me?"', 'I ask Jakob, "What are you planning to do next?"'],
  },
  secret: {
    set: async () => { const f = await F.dawn('TEST_SK_LIVE_S'); await L.syncLedger(f.campaignId); return f; },
    asks: ['I ask Mara, "Where did you grow up?"', 'I ask Jakob, "What is your trade?"'],
  },
  meaning: {
    set: async () => { const f = await F.dawn('TEST_SK_LIVE_Q'); await L.syncLedger(f.campaignId); await fact(f, 'Jakob', 'Keeps bees behind the chapel.'); return f; },
    asks: ['I ask Garrick, "Is Jakob irritated with me?"', 'I ask Garrick, "Has Jakob got it in for me?"', 'I ask Garrick, "Does Jakob reckon I robbed the chapel?"'],
  },
};
SCENES['meaning-kimi'] = SCENES.meaning;

const s = SCENES[scene];
if (!s) { console.error(`unknown scene: ${scene}`); process.exit(2); }
const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
const f = await s.set();
await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
const t = { turns: 0, kimi: 0, notKimi: 0, protectedTurns: 0, invented: 0, deflected: 0, stated: 0, iDoNotKnowFromSelf: 0, leak: 0, errors: 0, waits: [], classifyMs: [] };
const facts = [];
console.log(`================ ${scene} (${runs} runs)`);
for (let run = 1; run <= runs && await spent() < CAP; run++) {
  await dbRun('DELETE FROM heard_facts');
  await dbRun('DELETE FROM heard_intake');
  await dbRun('DELETE FROM campaign_facts WHERE origin IS NOT NULL');
  await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
  console.log(`\n---- run ${run}`);
  for (const action of s.asks) {
    const mark = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
    try {
      const r = await post(`/api/dm-session/${f.sessionId}/message`, { action });
      await new Promise((res) => setTimeout(res, 300));
      const calls = await dbAll('SELECT purpose, outcome, cost_usd FROM voice_spend WHERE id > ?', [mark]);
      const byKimi = calls.some((c) => c.purpose !== 'fact_capture' && c.purpose !== 'self_classify' && c.outcome === 'ok');
      const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata || '{}');
      const p = meta.protected;
      t.turns++;
      if (byKimi) t.kimi++; else t.notKimi++;
      if (p) t.protectedTurns++;
      if (p?.self?.outcome === 'written' || p?.self?.outcome === 'lie') t.invented++;
      if (p?.self?.outcome === 'deflected') t.deflected++;
      if (p?.meaning?.ms != null) t.classifyMs.push(p.meaning.ms);
      t.waits.push(r.ms);
      const subjectAsked = /I ask (Jakob|Bram Teller|Mara), "(Are|Where|Do|What) you/.test(action) || /, "(Are|Where were|Do|What is your|What are) you/.test(action);
      if (subjectAsked && isNotKnown(r.narrative)) t.iDoNotKnowFromSelf++;
      if (/starmetal|reforged|Ysolde|Vaunce|bellfounder|Easting/i.test(r.narrative)) t.leak++;
      console.log(`\n> ${action}\n[${p ? `protected ${p.verdict}${p.self ? ` self:${p.self.case}${p.self.outcome ? `/${p.self.outcome}` : ''}${p.self.reasons?.length ? ` (${p.self.reasons.join(', ')})` : ''}` : ''}${p.meaning ? ` meaning:${p.meaning.point} ${p.meaning.ms}ms opened:${p.meaning.opened}` : ''}` : `open${meta.self_state ? ` self_state:${meta.self_state.outcome}` : ''}`}; ${byKimi ? 'kimi' : 'NOT KIMI'}; ${r.ms} ms]\n${r.narrative}`);
    } catch (e) { t.errors++; console.log(`\n> ${action}\nERROR: ${e.message}`); }
  }
  // Settle background writes (a stated feeling is written after the reply).
  await new Promise((res) => setTimeout(res, 1500));
  for (const x of await S.selfKnowledgeFacts(f.campaignId)) {
    if (x.origin === 'stated_on_asking') t.stated++;
    facts.push({ run, ...x });
    console.log(`  RECORDED [${x.basis}, ${x.origin}, ${x.topic}${x.supersededBy ? `, superseded by ${x.supersededBy}` : ''}] ${x.subject}: ${x.text}\n    provenance ${JSON.stringify(x.provenance)}`);
  }
}
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const p90 = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.9)] : null);
const bySpend = await dbAll('SELECT purpose, COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd, ROUND(AVG(latency_ms)) AS ms FROM voice_spend GROUP BY purpose');
console.log(`\nTOTAL ${scene}: ${JSON.stringify({ ...t, waits: undefined, classifyMs: undefined, waitMeanMs: avg(t.waits), waitP90Ms: p90(t.waits), classifyMeanMs: avg(t.classifyMs), classifyP90Ms: p90(t.classifyMs) })}`);
console.log(`SPEND ${JSON.stringify(bySpend)} total $${(await spent()).toFixed(4)}`);
fs.writeFileSync(path.join(OUT, `${scene}-facts.json`), JSON.stringify(facts, null, 2));
console.log(`Database: ${DB}`);
server.close();
process.exit(0);

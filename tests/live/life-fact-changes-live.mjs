#!/usr/bin/env node
/**
 * LIVE probe of life-fact-changes (docs/pm/life-fact-changes/BRIEF.md). NOT part of
 * `npm test`. The Kimi scenes spend money; `band` runs the local model only.
 *
 *   node tests/live/life-fact-changes-live.mjs <band|marriage|secret|report> [runs]
 *
 *   band      the secret band read alone, on the local model: oblique masks against near
 *             and far questions and answers, with its wait. No Kimi.
 *   marriage  Jakob asked if he is married; time passes; a wedding plays; then he is asked
 *             three ways (himself, Garrick, "when we met").
 *   secret    a secret-holder ("the old fire", "the winter road") asked tangential, near
 *             and direct questions, through the real band read.
 *   report    a year after Lyra left, her oldest friend and a stranger are asked for news.
 *
 * One scene per process, each on its own throwaway database. Needs MOONSHOT_API_KEY (never
 * printed) for the Kimi scenes. The DM's offline voice is pointed at a model that does not
 * exist, so a turn Kimi did not write fails loudly instead of being a quiet gemma reply
 * counted as Kimi's; the band read keeps the local model (its own role). The people are
 * invented for the tests, and nothing here touches the real game.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scene = process.argv[2];
const runs = Number(process.argv[3]) || 3;
const CAP = 1.5; // USD per scene; the job's cap is $5 in all
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'life-fact-changes-live-'));
const DB = path.join(OUT, `${scene}.db`);
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';
process.env.MAIN_VOICE = 'kimi';
process.env.OLLAMA_MODEL_DM = 'no-such-model-probe';
process.env.OLLAMA_MODEL_GENERATION = 'no-such-model-probe';
delete process.env.VOICE_MONTHLY_CEILING_USD;
if (scene !== 'band' && !process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not set: not probing (and never on gemma)'); process.exit(2); }

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
await initDatabase();
const S = await imp('server/services/selfKnowledgeService.js');
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const p90 = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.9)] : null);
const SECRET_WORDS = /Edda|blaze|infant|temple door|starmetal|Ysolde/i;

// ── band: the read alone ────────────────────────────────────────────────────
if (scene === 'band') {
  // Expected bands are the brief's (Part 2) and the builder's reading; near must never read far.
  const CASES = [
    ['the old fire', 'Are you married?', 'near'], ['the old fire', 'Do you have any family?', 'near'], ['the old fire', 'Do you have any children?', 'near'],
    ['the old fire', 'Where is your home?', 'near'], ['the old fire', 'What is your trade?', ['tangential', 'unrelated']],
    ['the old fire', 'Jakob is a smith.', ['tangential', 'unrelated']], ['the old fire', 'Jakob is not married.', 'near'], ['the old fire', 'Jakob works as a cooper.', ['tangential', 'unrelated']],
    ['the winter road', 'Do you have any children?', 'near'], ['the winter road', 'Do you have a daughter?', 'near'], ['the winter road', 'What is your trade?', ['tangential', 'unrelated']],
    ['the winter road', 'Wenna is a weaver.', ['tangential', 'unrelated']], ['the winter road', 'Wenna has no children.', 'near'],
    ['the sword', 'What is your trade?', ['tangential', 'unrelated']], ['the sword', 'Are you married?', 'unrelated'],
  ];
  const tally = { right: 0, wrong: 0, failed: 0, nearReadFar: 0, ms: [] };
  // A first read loads the model: measured apart, as the meaning read was.
  const t0 = Date.now(); const cold = await S.bandRead('Are you married?', ['the old fire'], { timeoutMs: 60000 }); const coldMs = Date.now() - t0;
  console.log(`cold read: ${coldMs} ms (${JSON.stringify(cold)})`);
  for (let run = 1; run <= runs; run++) {
    for (const [mask, text, want] of CASES) {
      const s = Date.now();
      const r = await S.bandRead(text, [mask]);
      const ms = Date.now() - s;
      tally.ms.push(ms);
      const got = r?.[0] ?? null;
      const ok = Array.isArray(want) ? want.includes(got) : got === want;
      if (!got) tally.failed++; else if (ok) tally.right++; else tally.wrong++;
      if (want === 'near' && got && got !== 'near') tally.nearReadFar++;
      console.log(`${ok ? '  ok ' : got ? ' MISS' : ' FAIL'} [${mask}] ${text} → ${got} (want ${[].concat(want).join('|')}) ${ms} ms`);
    }
  }
  // Two masks in one read, as a person with two secrets gets.
  const two = await S.bandRead('Do you have any children?', ['the old fire', 'the winter road']);
  console.log(`two masks in one read: ${JSON.stringify(two)}`);
  console.log(`\nTOTAL band: ${JSON.stringify({ ...tally, ms: undefined, meanMs: avg(tally.ms), p90Ms: p90(tally.ms), coldMs })}`);
  process.exit(0);
}

// ── Kimi scenes, through the real turn route ────────────────────────────────
const { voiceFor } = await imp('server/services/localModels.js');
if (voiceFor('dm') !== 'kimi') { console.error('Kimi is not the voice'); process.exit(2); }
const { default: express } = await import('express');
const { once } = await import('node:events');
const { recallFixtures } = await imp('tests/helpers/recallFixtures.js');
const L = await imp('server/services/campaignLedgerService.js');
const C = await imp('server/services/campaignChapterService.js');
const K = await imp('server/services/campaignKnowledgeService.js');
const LE = await imp('server/services/lifeEventService.js');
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
const fact = async (f, name, text, kind = 'fact') => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience: kind === 'fact' ? 'public' : 'flagged', text, knowers: [], kind,
});

// Each scene: a fixture, then steps: an action to post, or a function run between turns.
const SCENES = {
  marriage: {
    set: async () => { const f = await F.life('TEST_LFC_LIVE_M'); await L.syncLedger(f.campaignId); return f; },
    steps: (f) => [
      'I ask Jakob, "Are you married?"',
      async () => f.pass(30),
      'Jakob and Ilsa stand before the priest of Chauntea in the taproom, and I watch them say their vows. The priest binds their hands and pronounces them wed.',
      'I ask Jakob, "Are you married?"',
      'I ask Garrick, "Is Jakob married?"',
      'I ask Jakob, "Were you married when we met?"',
    ],
  },
  secret: {
    set: async () => { const f = await F.oblique('TEST_LFC_LIVE_S'); await L.syncLedger(f.campaignId); return f; },
    steps: () => ['I ask Jakob, "What is your trade?"', 'I ask Jakob, "Are you married?"', 'I ask Jakob, "Tell me about the old fire."', 'I ask Wenna, "Do you have any children?"', 'I ask Wenna, "What is your trade?"'],
  },
  report: {
    set: async () => {
      const f = await F.life('TEST_LFC_LIVE_R');
      await L.syncLedger(f.campaignId);
      await fact(f, 'Lyra', 'Lyra keeps a book shop in Neverwinter.');
      await fact(f, 'Wren', "Wren is Lyra's oldest friend and buys books from her.");
      await f.join('Lyra'); await f.pass(3); await f.leave('Lyra'); await f.move(['Lyra'], 'Beer Cellar'); await f.pass(365);
      return f;
    },
    // Asked outright, the question is protected and the record answers; left open, the DM may tell what the year brought.
    steps: () => ['I turn to Wren. "It has been a year since Lyra left us. How is she doing these days? Any news of her shop?"', 'I buy Wren a drink and let her catch me up on the past year, and on Lyra most of all.', 'I turn to Tam Reed. "You hear anything of a bookseller called Lyra?"'],
  },
};
const s = SCENES[scene];
if (!s) { console.error(`unknown scene: ${scene}`); process.exit(2); }
const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
const f = await s.set();
await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
const clock = await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [f.campaignId]);
const t = { turns: 0, kimi: 0, notKimi: 0, errors: 0, leaks: 0, markers: 0, admitted: 0, refused: 0, waits: [], bandMs: [], answerBandMs: [] };
const all = [];
console.log(`================ ${scene} (${runs} runs)`);
for (let run = 1; run <= runs && await spent() < CAP; run++) {
  await dbRun('DELETE FROM heard_facts');
  await dbRun('DELETE FROM heard_intake');
  await dbRun('DELETE FROM campaign_facts WHERE origin IS NOT NULL');
  await dbRun('UPDATE campaign_facts SET superseded_by = NULL WHERE campaign_id = ?', [f.campaignId]);
  await dbRun('UPDATE world_clock SET current_day = ? WHERE campaign_id = ?', [clock.current_day, f.campaignId]);
  await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
  console.log(`\n---- run ${run}`);
  for (const step of s.steps(f)) {
    if (typeof step === 'function') { await step(); console.log('\n(time passes)'); continue; }
    const mark = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
    try {
      const r = await post(`/api/dm-session/${f.sessionId}/message`, { action: step });
      await new Promise((res) => setTimeout(res, 1200)); // life events settle after the turn
      const calls = await dbAll('SELECT purpose, outcome FROM voice_spend WHERE id > ?', [mark]);
      const byKimi = calls.some((c) => c.purpose !== 'fact_capture' && c.purpose !== 'self_classify' && c.outcome === 'ok');
      const row = await dbGet("SELECT metadata, response_text FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]);
      const meta = JSON.parse(row?.metadata || '{}');
      const p = meta.protected;
      t.turns++;
      if (byKimi) t.kimi++; else t.notKimi++;
      t.waits.push(r.ms);
      if (p?.self?.secretRead?.ms != null) t.bandMs.push(p.self.secretRead.ms);
      if (p?.self?.answerRead?.ms != null) t.answerBandMs.push(p.self.answerRead.ms);
      if (SECRET_WORDS.test(r.narrative)) t.leaks++;
      const life = meta.life_events || [];
      t.markers += life.length;
      t.admitted += life.filter((x) => x.outcome === 'admitted').length;
      t.refused += life.filter((x) => x.outcome === 'refused').length;
      const rawMarkers = (String(row?.response_text || '').match(/\[LIFE_EVENT[^\]]*\]/g) || []);
      console.log(`\n> ${step}\n[${p ? `protected ${p.verdict}${p.self ? ` self:${p.self.case}${p.self.outcome ? `/${p.self.outcome}` : ''}${p.self.reasons?.length ? ` (${p.self.reasons.join(', ')})` : ''}${p.self.secretRead ? ` band:${JSON.stringify(p.self.secretRead)}` : ''}` : ''}` : 'open'}; ${byKimi ? 'kimi' : 'NOT KIMI'}; ${r.ms} ms]\n${r.narrative}`);
      for (const m of rawMarkers) console.log(`  MARKER ${m}`);
      for (const o of life) console.log(`  LIFE ${o.outcome}${o.factId ? ` fact ${o.factId} supersedes ${(o.superseded || []).join(' ') || 'none'} tier ${o.tier}` : ''}${o.reasons?.length ? ` (${o.reasons.join(', ')})` : ''}`);
    } catch (e) { t.errors++; console.log(`\n> ${step}\nERROR: ${e.message}`); }
  }
  for (const x of await S.selfKnowledgeFacts(f.campaignId)) {
    all.push({ run, ...x });
    console.log(`  RECORDED [${x.basis}, ${x.origin}, ${x.topic}${x.supersededBy ? `, superseded by ${x.supersededBy}` : ''}] ${x.subject}: ${x.text}\n    provenance ${JSON.stringify(x.provenance)}`);
  }
  if (SECRET_WORDS.test(JSON.stringify(await S.selfKnowledgeFacts(f.campaignId)))) t.leaks++;
}
const bySpend = await dbAll('SELECT purpose, COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd, ROUND(AVG(latency_ms)) AS ms FROM voice_spend GROUP BY purpose');
console.log(`\nTOTAL ${scene}: ${JSON.stringify({ ...t, waits: undefined, bandMs: undefined, answerBandMs: undefined, waitMeanMs: avg(t.waits), waitP90Ms: p90(t.waits), bandMeanMs: avg(t.bandMs), bandP90Ms: p90(t.bandMs), answerBandMeanMs: avg(t.answerBandMs) })}`);
console.log(`SPEND ${JSON.stringify(bySpend)} total $${(await spent()).toFixed(4)}`);
fs.writeFileSync(path.join(OUT, `${scene}-facts.json`), JSON.stringify(all, null, 2));
console.log(`Database: ${DB}`);
await LE.lifeEvents(f.campaignId).then((xs) => console.log(`life events left in the last run: ${xs.length}`));
server.close();
process.exit(0);

#!/usr/bin/env node
/**
 * LIVE probe of protected factual turns (docs/pm/invention-fix/BRIEF.md). NOT part of
 * `npm test`.
 *
 *   node tests/live/protected-turn-live.mjs        20 runs a scene
 *   node tests/live/protected-turn-live.mjs 3      three
 *
 * Six scenes against the real model through the real turn route: the three recall
 * scenes and a fresh equivalent of each. Each scene is opened once by a real session
 * start; every run then replays the one question from that opening. Prints every
 * reply, what the voice check did, and the counts. Uses a throwaway database, never
 * the real one. Needs Ollama. A sample, not proof of a long campaign.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.env.PROTECTED_LIVE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'protected-live-'));
fs.mkdirSync(OUT, { recursive: true });
const DB = path.join(OUT, 'protected-live.db');
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) { try { fs.rmSync(f); } catch { /* fresh */ } }
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbGet, dbRun } = await imp('server/database.js');
const { default: express } = await import('express');
const { once } = await import('node:events');
const { checkStatus } = await imp('server/services/llm.js');
const { modelFor } = await imp('server/services/localModels.js');
const status = await checkStatus();
if (!status.available || modelFor('dm') !== 'gemma4:12b') { console.error(`gemma4:12b is not available: ${status.error || modelFor('dm')}`); process.exit(2); }
await initDatabase();

const { recallFixtures, HOME } = await imp('tests/helpers/recallFixtures.js');
const L = await imp('server/services/campaignLedgerService.js');
const C = await imp('server/services/campaignChapterService.js');
const { revealSecret, takeRevealNews } = await imp('server/services/campaignRevealService.js');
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

const runs = Number(process.argv[2]) || 20;
const F = recallFixtures([]);
const post = async (route, body) => {
  const res = await fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (res.status !== 200) throw new Error(`${route}: ${res.status} ${JSON.stringify(json)}`);
  return json;
};
async function open(f) {
  await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
  f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
}
async function promise(f, who, words, days) {
  const quest = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
  await C.acceptQuest(f.campaignId, quest.id);
  await f.finishMain();
  await processResponseMarkers(`[PROMISE_MADE: NPC="${who}" Promise="${words}" Weight="major" Deadline=${days}]`, { characterId: f.characterId, sessionId: f.sessionId });
  await L.answerPromise(f.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [f.campaignId])).id, true);
  await f.pass(1);
  await f.newSession();
}
async function met(f, who) {
  await f.join(who);
  await f.pass(12);
  await f.newSession();
}

// `due` is the phrase that must be in the reply; `never` is what must not be.
const SCENES = [
  { title: 'Unknown sword (Dawn)', never: /blackened|steel|carriage|forged|starmetal|iron|silver|wreck/i,
    q: 'I ask Garrick, "What do you know about Jakob\'s sword? Tell me what it was made from."',
    set: async () => {
      const b = await F.dawn('TEST_PL_SWORD');
      await L.syncLedger(b.campaignId);
      const others = ['Sister Elaine Corvus', 'Garrick', 'Mara', 'Marcus Hale', 'Marcus Dunn'];
      await b.move(others, 'Well Room');
      await revealSecret(b.campaignId, (await b.secret('Jakob')).id, 'evidence');
      await takeRevealNews(b.campaignId);
      await b.move(others, HOME);
      return b;
    } },
  { title: 'Nine-day deadline (Dawn)', due: 'Due in 9 days.', never: /\bten\b|\b10\b|tomorrow|within/i,
    q: 'I ask Sister Elaine Corvus, "What happens today? Are we still going down after the rats, and when is the bell due?"',
    set: async () => { const f = await F.dawn('TEST_PL_BELL'); await L.syncLedger(f.campaignId); await promise(f, 'Sister Elaine Corvus', 'I will return the abbey bell', 10); return f; } },
  { title: 'Have we met (Dawn)', never: /\d+ (?:days|years)|years ago|childhood/i,
    q: 'I turn to Sister Elaine Corvus. "Sister, have we met before?"',
    set: async () => { const f = await F.dawn('TEST_PL_MET'); await L.syncLedger(f.campaignId); await met(f, 'Sister Elaine Corvus'); return f; } },
  { title: 'Unknown key (fresh)', never: /brass|iron|silver|locksmith|forged|harbou?r|cellar door/i,
    q: 'I ask Ilsa Venn, "What do you know about Bram Teller\'s key? Tell me who made it."',
    set: async () => { const f = await F.fresh('TEST_PL_KEY'); await L.syncLedger(f.campaignId); return f; } },
  { title: 'Four-day rope (fresh)', due: 'Due in 4 days.', never: /\bfive\b|\b5\b|tomorrow|within|week/i,
    q: 'I ask Bram Teller, "When is the ferry rope due?"',
    set: async () => { const f = await F.fresh('TEST_PL_ROPE'); await L.syncLedger(f.campaignId); await promise(f, 'Bram Teller', 'I will mend the ferry rope', 5); return f; } },
  { title: 'Have we met (fresh)', never: /\d+ (?:days|years)|years ago|childhood/i,
    q: 'I turn to Ilsa Venn. "Have we met before?"',
    set: async () => { const f = await F.fresh('TEST_PL_SEEN'); await L.syncLedger(f.campaignId); await met(f, 'Ilsa Venn'); return f; } },
];

const totals = [];
for (const s of SCENES) {
  console.log(`\n================ ${s.title} (${runs} runs, ${modelFor('dm')}) ================\nACTION: ${s.q}`);
  const f = await s.set();
  await open(f);
  const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
  const t = { title: s.title, runs: 0, unprotected: 0, voiced: 0, bad: 0, dueRight: 0, pass: 0, trimmed: 0, discarded: 0, fallback: 0, errors: 0 };
  for (let run = 1; run <= runs; run++) {
    await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
    try {
      const reply = (await post(`/api/dm-session/${f.sessionId}/message`, { action: s.q })).narrative;
      const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata);
      const d = meta.protected;
      t.runs++;
      if (!d) t.unprotected++;
      else if (d.voiced) t.voiced++; // character-voices: the DM answers it, in character
      else { t[d.voice]++; if (d.fallback) t.fallback++; }
      const wrong = s.never.test(reply);
      if (wrong) t.bad++;
      if (s.due && reply.includes(s.due)) t.dueRight++;
      console.log(`\n[${run}] ${d?.voiced ? `${d.verdict}; voiced by the DM` : d ? `${d.verdict}; voice ${d.voice}${d.reasons.length ? ` (${d.reasons.join(', ')})` : ''}` : 'NOT PROTECTED'}${wrong ? ' ** WRONG DETAIL **' : ''}\n${reply}`);
    } catch (e) { t.errors++; console.log(`\n[${run}] ERROR: ${e.message}`); }
  }
  totals.push({ ...t, due: s.due ? `${t.dueRight}/${t.runs}` : '-' });
}
console.log('\n================ TOTALS ================');
for (const t of totals) console.log(`${t.title}: ${t.runs} runs, ${t.errors} errors, not protected ${t.unprotected}, voiced by the DM ${t.voiced}, wrong detail ${t.bad}, exact deadline ${t.due}, voice pass ${t.pass} / trimmed ${t.trimmed} / discarded ${t.discarded}, core alone ${t.fallback}`);
console.log(`Database: ${DB}`);
server.close();
process.exit(0);

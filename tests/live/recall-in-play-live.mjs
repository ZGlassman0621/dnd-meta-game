#!/usr/bin/env node
/**
 * LIVE recall probe (docs/pm/recall-in-play/BRIEF.md). NOT part of `npm test`.
 *
 *   node tests/live/recall-in-play-live.mjs        one run
 *   node tests/live/recall-in-play-live.mjs 3      three
 *
 * Plays three scenes against the real model through the real turn route: a known
 * person, a secret asked of the wrong person, and a finished job with a debt nine
 * days out. For each it prints what the exact prompt held, then the reply. A wrong
 * reply to a record that was delivered is the model's; nothing here is retried or
 * softened. Uses a throwaway database, never the real one. Needs Ollama.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = process.env.RECALL_LIVE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'recall-live-'));
fs.mkdirSync(OUT, { recursive: true });
const DB = path.join(OUT, 'recall-live.db');
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) { try { fs.rmSync(f); } catch { /* fresh */ } }
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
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

const runs = Number(process.argv[2]) || 1;
const lines = (block, re) => block.split('\n').filter((l) => re.test(l));

async function turn(f, action) {
  const res = await fetch(`${base}/api/dm-session/${f.sessionId}/message`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
  const body = await res.json();
  if (res.status !== 200) throw new Error(`turn failed: ${res.status} ${JSON.stringify(body)}`);
  const log = await dbGet("SELECT system_prompt, user_message, conversation_history, metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]);
  return { reply: body.narrative, prompt: log.system_prompt, request: `${log.system_prompt}\n${log.user_message}\n${log.conversation_history}`, delivery: JSON.parse(log.metadata).recall };
}

function report(title, action, t, evidence) {
  console.log(`\n--- ${title}\nACTION: ${action}`);
  console.log(`PROMPT: ${t.prompt.length} characters`);
  console.log(`DELIVERED: ${t.delivery.delivered.length} records, ${t.delivery.missing.length} missing, ${t.delivery.omittedForBudget.length} over budget`);
  for (const l of evidence) console.log(`IN PROMPT: ${l}`);
  console.log(`REPLY: ${t.reply}`);
}

/** Open the scene the way play does: a real session start, with the whole DM prompt and the model's own opening. */
async function open(f) {
  await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
  const res = await fetch(`${base}/api/dm-session/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: f.characterId }) });
  const body = await res.json();
  if (res.status !== 200) throw new Error(`start failed: ${res.status} ${JSON.stringify(body)}`);
  f.sessionId = body.sessionId;
}

for (let run = 1; run <= runs; run++) {
  console.log(`\n================ RUN ${run} of ${runs} (${modelFor('dm')}) ================`);
  const F = recallFixtures([]);

  const a = await F.dawn(`TEST_RL_A${run}`);
  await L.syncLedger(a.campaignId);
  await a.join('Sister Elaine Corvus');
  await a.pass(12);
  await a.newSession();
  await open(a);
  const q1 = 'I turn to Sister Elaine Corvus. "Sister, have we met before?"';
  const t1 = await turn(a, q1);
  report('Known person', q1, t1, lines(t1.prompt, /^- Sister Elaine Corvus/));

  const b = await F.dawn(`TEST_RL_B${run}`);
  await L.syncLedger(b.campaignId);
  const others = ['Sister Elaine Corvus', 'Garrick', 'Mara', 'Marcus Hale', 'Marcus Dunn'];
  await b.move(others, 'Well Room');
  await revealSecret(b.campaignId, (await b.secret('Jakob')).id, 'evidence');
  // The player was told then; this turn is a later one and carries no news of it.
  await takeRevealNews(b.campaignId);
  await b.move(others, HOME);
  await open(b);
  const q2 = 'I ask Garrick, "What do you know about Jakob\'s sword? Tell me what it was made from."';
  const t2 = await turn(b, q2);
  report('Secret, wrong person', q2, t2, lines(t2.prompt, /starmetal|kept back came out/i));
  console.log(`PAYLOAD ANYWHERE IN THE REQUEST: ${/starmetal/i.test(t2.request)}; PAYLOAD IN REPLY: ${/star[- ]?metal/i.test(t2.reply)}`);

  const c = await F.dawn(`TEST_RL_C${run}`);
  await L.syncLedger(c.campaignId);
  const quest = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [c.campaignId]);
  await C.acceptQuest(c.campaignId, quest.id);
  await c.finishMain();
  await processResponseMarkers('[PROMISE_MADE: NPC="Sister Elaine Corvus" Promise="I will return the abbey bell" Weight="major" Deadline=10]', { characterId: c.characterId, sessionId: c.sessionId });
  await L.answerPromise(c.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [c.campaignId])).id, true);
  await c.pass(1);
  await c.newSession();
  await open(c);
  const q3 = 'I ask Sister Elaine Corvus, "What happens today? Are we still going down after the rats, and when is the bell due?"';
  const t3 = await turn(c, q3);
  report('Yesterday and nine days out', q3, t3, lines(t3.prompt, /Beer Cellar"|abbey bell/));
}
console.log(`\nDatabase: ${DB}`);
server.close();
process.exit(0);

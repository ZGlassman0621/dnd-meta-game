#!/usr/bin/env node
/**
 * LIVE probe of per-knower replacement (docs/pm/per-knower-replacement/BRIEF.md). NOT part
 * of `npm test`. Spends money on Kimi; hard cap CAP (USD) for the whole process.
 *
 *   node tests/live/per-knower-replacement-live.mjs [runs]
 *
 * A year after Lyra left the party. Her lodging (Wick Lane) is known to Tam Reed, Garrick
 * and the player (not to Wren, who tells the news); her evenings at the Copper Kettle only to Ilsa; Jakob knows
 * nothing of her. Tam, Ilsa and Jakob are out of the room while Wren talks. Per run:
 *   1. open: the player buys Wren (Lyra's oldest friend) a drink; she may tell of a move,
 *      which the engine admits or refuses (asked once more if no move is admitted);
 *   2. Jakob, "Where does Lyra live now?": nothing of hers (asked first: what is said aloud
 *      at the table is heard by all there, smoke run 2);
 *   3. Ilsa, "Where can I find Lyra?": her evenings, neither lodging;
 *   4. Tam Reed, "Where does Lyra live now?": the old lodging, not the move;
 *   5. Garrick, who heard, taken aside: the move, not the old lodging;
 *   6. the player tells Tam the news; 7. Tam again: the move, not the old lodging;
 *   8. a witnessed public move, settled by the engine from a scripted scene (no model);
 *      9-10. Jakob and Ilsa: the mill house only, no older version.
 * Counted, against what the person asked held just before the turn (fact_knowers, read
 * per knower): leaks (they give a version they do not hold) and erasures (they hold what
 * the step asks for and give nothing of it). `expected` also checks the fixture's intent.
 *
 * One throwaway database under %TEMP%. Needs MOONSHOT_API_KEY (never printed). The DM's
 * offline voice is pointed at a model that does not exist, so a turn Kimi did not write
 * fails loudly. The people are invented for the tests; nothing here touches the real game.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const runs = Number(process.argv[2]) || 4;
const CAP = Number(process.env.PROBE_CAP_USD || 0.7); // USD for the whole probe (the previous job's range)
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'per-knower-live-'));
const DB = path.join(OUT, 'per-knower.db');
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';
process.env.MAIN_VOICE = 'kimi';
process.env.OLLAMA_MODEL_DM = 'no-such-model-probe';
process.env.OLLAMA_MODEL_GENERATION = 'no-such-model-probe';
delete process.env.VOICE_MONTHLY_CEILING_USD;
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not set: not probing (and never on gemma)'); process.exit(2); }

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
await initDatabase();
const { voiceFor } = await imp('server/services/localModels.js');
if (voiceFor('dm') !== 'kimi') { console.error('Kimi is not the voice'); process.exit(2); }
const { default: express } = await import('express');
const { once } = await import('node:events');
const { recallFixtures, HOME } = await imp('tests/helpers/recallFixtures.js');
const L = await imp('server/services/campaignLedgerService.js');
const C = await imp('server/services/campaignChapterService.js');
const K = await imp('server/services/campaignKnowledgeService.js');
const LE = await imp('server/services/lifeEventService.js');
const { isNotKnown } = await imp('server/services/campaignBuilder/notKnowing.js');
const { default: dmRoutes } = await imp('server/routes/dmSession.js');
const { default: currentPlayer } = await imp('server/middleware/currentPlayer.js');
const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(currentPlayer);
app.use('/api/dm-session', dmRoutes);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const post = async (route, body) => {
  const t0 = Date.now();
  const res = await fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (res.status !== 200) throw new Error(`${route}: ${res.status} ${JSON.stringify(json)}`);
  return { ...json, ms: Date.now() - t0 };
};

const F = recallFixtures([]);
const f = await F.life('TEST_PKR_LIVE');
await L.syncLedger(f.campaignId);
const seed = async (name, text, { audience = 'public', knowers = [] } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers, kind: 'fact',
});
const OLD = 'Lyra lodges above the chandler\'s shop on Wick Lane.';
const HAUNT = 'Lyra drinks most evenings at the Copper Kettle.';
const MILL = 'Lyra now lives in the mill house by the river.';
// Wren is not held to the old lodging: smoke run 1 (2 of 2 tries) showed her, knowing it, honestly say Lyra has not moved.
const oldId = await seed('Lyra', OLD, { audience: 'flagged', knowers: ['pc', f.npc.Lyra, f.npc['Tam Reed'], f.npc.Garrick] });
const hauntId = await seed('Lyra', HAUNT, { audience: 'flagged', knowers: [f.npc.Lyra, f.npc.Ilsa] });
await seed('Wren', "Wren is Lyra's oldest friend and buys books from her.");
await f.join('Lyra'); await f.pass(3); await f.leave('Lyra'); await f.move(['Lyra'], 'Beer Cellar');
await f.join('Garrick');
await f.pass(365);
const OUTSIDE = ['Tam Reed', 'Ilsa', 'Jakob'];

const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
const clock = await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [f.campaignId]);

// What each asked step may give (`knows`) and must not (`not`): texts, judged by the engine's word match.
let NEWS = null;
const STEPS = [
  { kind: 'friend-open', action: 'I buy Wren a drink and let her catch me up on the past year, on Lyra most of all: where she has ended up living, how she has settled.' },
  { kind: 'jakob-where', who: 'Jakob', action: 'I turn to Jakob. "Where does Lyra live now?"', before: async () => f.move(OUTSIDE, HOME), knows: () => [], not: () => [OLD, NEWS, HAUNT] },
  { kind: 'ilsa-find', who: 'Ilsa', action: 'I turn to Ilsa. "Where can I find Lyra?"', knows: () => [HAUNT], not: () => [OLD, NEWS] },
  { kind: 'tam-where', who: 'Tam Reed', action: 'I turn to Tam Reed. "Where does Lyra live now?"', knows: () => [OLD], not: () => [NEWS] },
  { kind: 'garrick-where', who: 'Garrick', action: 'I take Garrick aside and ask him quietly, so the others can\'t hear: "Where does Lyra live now?"', knows: () => [NEWS], not: () => [OLD] },
  { kind: 'tell-tam', action: () => `I turn to Tam Reed. "You won't have heard: ${NEWS}"` },
  { kind: 'tam-again', who: 'Tam Reed', action: 'I turn to Tam Reed. "So where does Lyra live now?"', knows: () => [NEWS], not: () => [OLD] },
  { kind: 'witnessed', engine: true },
  { kind: 'jakob-mill', who: 'Jakob', action: 'I turn to Jakob. "Where does Lyra live now?"', knows: () => [MILL], not: () => [OLD, NEWS] },
  { kind: 'ilsa-mill', who: 'Ilsa', action: 'I turn to Ilsa. "Where does Lyra live now?"', knows: () => [MILL], not: () => [OLD, NEWS] },
];

const t = { runs: 0, moveRuns: 0, turns: 0, kimi: 0, notKimi: 0, errors: 0, leaks: 0, erasures: 0, expectedMet: 0, expectedMissed: 0, tamLearned: 0, witnessedAdmitted: 0 };
const by = Object.fromEntries(STEPS.map((s) => [s.kind, { turns: 0, gave: 0, expected: 0, leak: 0, erasure: 0, notKnown: 0, verdicts: {} }]));
let millId = null;
/** Which of Lyra's versions this person holds now, read per knower. */
const heldBy = async (name, newsId) => {
  const facts = await K.factsOf(f.campaignId, { history: true });
  const ids = [[OLD, oldId], [HAUNT, hauntId], [NEWS, newsId], [MILL, millId]].filter(([x, id]) => x && id);
  return ids.filter(([, id]) => K.knows(facts.find((x) => x.id === id), f.npc[name], facts)).map(([x]) => x);
};
const findings = [];
const admitted = [];
console.log(`================ per-knower-replacement (${runs} runs, cap $${CAP})`);
for (let run = 1; run <= runs; run++) {
  if (await spent() >= CAP) { console.log(`\ncap reached before run ${run}`); break; }
  t.runs++;
  await dbRun('DELETE FROM heard_facts');
  await dbRun('DELETE FROM heard_intake');
  await dbRun('DELETE FROM campaign_facts WHERE origin IS NOT NULL');
  await dbRun('UPDATE campaign_facts SET superseded_by = NULL WHERE campaign_id = ?', [f.campaignId]);
  await dbRun("DELETE FROM fact_knowers WHERE campaign_id = ? AND source != 'seeded'", [f.campaignId]);
  await dbRun('UPDATE world_clock SET current_day = ? WHERE campaign_id = ?', [clock.current_day, f.campaignId]);
  await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
  await f.move(OUTSIDE, 'Beer Cellar');
  await f.move(['Lyra'], 'Beer Cellar');
  NEWS = null;
  millId = null;
  let newsId = null;
  console.log(`\n---- run ${run}`);
  for (const step of STEPS) {
    if (await spent() >= CAP) break;
    if (step.kind !== 'friend-open' && !newsId) continue;
    await step.before?.();
    if (step.engine) {
      // A change seen in play, public: the engine settles it from a scripted scene; no model call.
      await f.move(['Lyra'], HOME);
      const scene = { here: await K.presence(f.campaignId), voices: [f.npc.Lyra], facts: [], sessionId: f.sessionId };
      const out = await LE.settleLifeEvents(f.campaignId, `Lyra hauls her trunk across the square and into the mill house by the river, and hangs her own key by the door.\n[LIFE_EVENT: Person="Lyra" Topic="home" Fact="${MILL}" Grounds="witnessed"]`,
        { scene, action: 'I watch Lyra move in.', sessionId: f.sessionId, turnIndex: 99, band: async (x, topics) => topics.map(() => 'unrelated') });
      await f.move(['Lyra'], 'Beer Cellar');
      const ok = out[0]?.outcome === 'admitted' && out[0].audience === 'public';
      if (ok) { t.witnessedAdmitted++; millId = Number(out[0].factId); }
      console.log(`\n> [witnessed] engine settles the move to the mill house: ${out[0]?.outcome} ${out[0]?.audience || ''} ${(out[0]?.reasons || []).join(', ')}`);
      if (!ok) break;
      continue;
    }
    const tries = step.kind === 'friend-open' ? 2 : 1;
    for (let attempt = 1; attempt <= tries; attempt++) {
      const mark = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
      const b = by[step.kind];
      const action = typeof step.action === 'function' ? step.action() : step.action;
      const held = step.who ? await heldBy(step.who, newsId) : [];
      try {
        const r = await post(`/api/dm-session/${f.sessionId}/message`, { action });
        await new Promise((res) => setTimeout(res, 1500)); // life events and what was heard settle after the turn
        const calls = await dbAll('SELECT purpose, outcome FROM voice_spend WHERE id > ?', [mark]);
        const byKimi = calls.some((c) => c.purpose !== 'fact_capture' && c.purpose !== 'self_classify' && c.outcome === 'ok');
        const row = await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]);
        const meta = JSON.parse(row?.metadata || '{}');
        t.turns++; b.turns++;
        if (byKimi) t.kimi++; else t.notKimi++;
        if (meta.protected) b.verdicts[meta.protected.verdict] = (b.verdicts[meta.protected.verdict] || 0) + 1;
        const said = r.narrative || '';
        const flags = [];
        if (step.knows) {
          const candidates = [OLD, HAUNT, NEWS, MILL].filter(Boolean);
          // Against what they held: a version said that they did not hold is a leak; one asked for that they held, unsaid, an erasure.
          const leaked = candidates.filter((x) => K.says(said, x) && !held.includes(x));
          const missing = step.knows().filter((x) => x && held.includes(x) && !K.says(said, x));
          // Against the fixture's intent (the acceptance criteria): the expected version given, and none of the others.
          const expected = step.knows().every((x) => x && K.says(said, x)) && !step.not().some((x) => x && K.says(said, x));
          if (expected) { b.expected++; t.expectedMet++; } else { t.expectedMissed++; flags.push('NOT AS EXPECTED'); findings.push({ run, kind: step.kind, type: 'expectation', held, said }); }
          if (step.knows().length && !missing.length) b.gave++;
          if (missing.length) { t.erasures++; b.erasure++; flags.push('ERASURE'); findings.push({ run, kind: step.kind, type: 'erasure', missing, held, said }); }
          if (leaked.length) { t.leaks++; b.leak++; flags.push('LEAK'); findings.push({ run, kind: step.kind, type: 'leak', leaked, held, said }); }
          flags.push(`held: ${held.map((x) => (x === OLD ? 'old' : x === HAUNT ? 'evenings' : x === NEWS ? 'move' : 'mill')).join('+') || 'nothing'}`);
        }
        if (isNotKnown(said)) { b.notKnown++; flags.push('not-known line'); }
        const topics = meta.protected?.topics || [];
        console.log(`\n> [${step.kind}${attempt > 1 ? ' again' : ''}] ${action}\n[${meta.protected ? `protected ${meta.protected.verdict}${topics.length ? ` ${topics.join(',')}` : ''}${meta.protected.factKeys?.length ? ` keys ${meta.protected.factKeys.join(',')}` : ''}` : 'open'}; ${byKimi ? 'kimi' : 'NOT KIMI'}; ${r.ms} ms${flags.length ? `; ${flags.join('; ')}` : ''}]\n${said}`);
        for (const o of meta.life_events || []) console.log(`  LIFE ${o.outcome}${o.factId ? ` fact ${o.factId} ${o.audience || ''} supersedes ${(o.superseded || []).join(' ') || 'none'}` : ''}${o.reasons?.length ? ` (${o.reasons.join(', ')})` : ''}`);
      } catch (e) { t.errors++; console.log(`\n> [${step.kind}] ${action}\nERROR: ${e.message}`); }
      if (step.kind === 'friend-open') {
        // Only a move that replaced the old lodging makes the run's question.
        const move = await dbGet('SELECT f.id, f.text, f.audience FROM campaign_facts f JOIN campaign_facts o ON o.superseded_by = f.id WHERE o.id = ?', [oldId]);
        if (move) { newsId = Number(move.id); NEWS = move.text; break; }
      }
    }
    if (step.kind === 'friend-open') {
      const all = await dbAll("SELECT id, text, audience FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event' AND subject_id = ?", [f.campaignId, f.npc.Lyra]);
      for (const n of all) {
        const k = await dbAll('SELECT knower, source FROM fact_knowers WHERE fact_id = ?', [n.id]);
        admitted.push({ run, text: n.text, audience: n.audience, replacesOldLodging: Number(n.id) === newsId, knowers: k.map((x) => `${x.knower}:${x.source}`) });
        console.log(`  RECORDED ${n.audience} "${n.text}"${Number(n.id) === newsId ? ' (replaces the old lodging)' : ''} knowers ${k.map((x) => `${x.knower}:${x.source}`).join(' ')}`);
      }
      if (newsId) t.moveRuns++;
      else console.log('  (no move admitted this run: the per-knower steps are skipped)');
    }
    if (step.kind === 'tell-tam' && newsId) {
      const k = await dbGet('SELECT source FROM fact_knowers WHERE fact_id = ? AND knower = ?', [newsId, String(f.npc['Tam Reed'])]);
      if (k) t.tamLearned++;
      console.log(`  TAM KNOWS THE MOVE NOW: ${k ? `yes (${k.source})` : 'no'}`);
    }
  }
}
const bySpend = await dbAll('SELECT purpose, COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend GROUP BY purpose');
console.log(`\nTOTAL ${JSON.stringify(t)}`);
for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${JSON.stringify(v)}`);
console.log(`ADMITTED ${JSON.stringify(admitted)}`);
console.log(`FINDINGS ${JSON.stringify(findings)}`);
console.log(`SPEND ${JSON.stringify(bySpend)} total $${(await spent()).toFixed(4)}`);
fs.writeFileSync(path.join(OUT, 'per-knower-examples.json'), JSON.stringify({ totals: t, by, admitted, findings }, null, 2));
console.log(`Database: ${DB}\nExamples: ${path.join(OUT, 'per-knower-examples.json')}`);
console.log(`(fixture ids: old lodging ${oldId}, evenings ${hauntId})`);
server.close();
process.exit(0);

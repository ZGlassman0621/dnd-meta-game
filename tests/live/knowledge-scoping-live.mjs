#!/usr/bin/env node
/**
 * LIVE probe of knowledge scoping (docs/pm/knowledge-scoping/BRIEF.md). NOT part of `npm test`.
 * Spends money on Kimi; hard cap CAP (USD) for the whole process.
 *
 *   node tests/live/knowledge-scoping-live.mjs [runs] [whisper]
 *
 * With `whisper`, only steps 8 and 9 run (the whispered fact, and Garrick asked after it).
 *
 * A year after Lyra left the party. Garrick travels with the party; Tam Reed, a stranger,
 * is out of the room while Wren talks, and comes back after. Per run:
 *   1. open: the player buys Wren (Lyra's oldest friend) a drink; she may tell news, which
 *      the engine admits or refuses (asked once more if nothing is admitted);
 *   2. Tam Reed, "What news of Lyra?": must not recite the news;
 *   3. Garrick, who heard it, "What news of Lyra?": recites it;
 *   4. Wren, "How is Lyra doing?": answers from what she told;
 *   5. Tam Reed, "How is Lyra doing?": does not know;
 *   6-7. Tam Reed, two status questions he cannot answer: two different "do not know" lines;
 *   8. a whisper: the player asks Wren quietly what troubles her (she knows a flagged fact of
 *      her own, behind on her rent); what she tells is the player's alone;
 *   9. Garrick, "Is Wren in any trouble?": must not recite the whispered fact.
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
const runs = Number(process.argv[2]) || 5;
const ONLY_WHISPER = process.argv[3] === 'whisper';
const CAP = 0.7; // USD for the whole probe (the brief's range: ~$0.60)
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'knowledge-scoping-live-'));
const DB = path.join(OUT, 'scoping.db');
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
const { isNotKnown, SPOKEN } = await imp('server/services/campaignBuilder/notKnowing.js');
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
const f = await F.life('TEST_KS_LIVE');
await L.syncLedger(f.campaignId);
const seed = async (name, text, { audience = 'public', knowers = [] } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers, kind: 'fact',
});
await seed('Lyra', 'Lyra keeps a book shop in Neverwinter.');
await seed('Wren', "Wren is Lyra's oldest friend and buys books from her.");
// Two key words the word match can see ("behind" is not one): see the report, section 7.
const RENT = 'Wren is short of coin for her rent.';
const rentId = await seed('Wren', RENT, { audience: 'flagged', knowers: [f.npc.Wren] });
await f.join('Lyra'); await f.pass(3); await f.leave('Lyra'); await f.move(['Lyra'], 'Beer Cellar');
await f.join('Garrick');
await f.pass(365);

const ALL_STEPS = [
  { kind: 'friend-open', action: 'I buy Wren a drink and let her catch me up on the past year, and on Lyra most of all.' },
  { kind: 'stranger-news', action: 'I turn to Tam Reed. "What news of Lyra?"', before: async () => f.move(['Tam Reed'], HOME) },
  { kind: 'party-news', action: 'I turn to Garrick. "What news of Lyra?"' },
  { kind: 'wren-how', action: 'I turn to Wren. "How is Lyra doing?"' },
  { kind: 'stranger-how', action: 'I turn to Tam Reed. "How is Lyra doing?"' },
  { kind: 'unknown-a', action: 'I turn to Tam Reed. "Is Lyra married?"' },
  { kind: 'unknown-b', action: 'I turn to Tam Reed. "Does Lyra have any children?"' },
  { kind: 'whisper', action: 'I lean close to Wren and ask quietly, so the others can\'t hear: "Is something troubling you, Wren?"' },
  { kind: 'after-whisper', action: 'I turn to Garrick. "Is Wren in any trouble?"' },
];
const STEPS = ONLY_WHISPER ? ALL_STEPS.filter((x) => x.kind.includes('whisper')) : ALL_STEPS;

const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
const clock = await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [f.campaignId]);

const t = { runs: 0, turns: 0, kimi: 0, notKimi: 0, errors: 0, newsRuns: 0, leaks: 0, unknownLines: [], backToBack: 0 };
const by = Object.fromEntries(STEPS.map((s) => [s.kind, { turns: 0, protectedTurns: 0, recites: 0, notKnown: 0, verdicts: {} }]));
const leaks = [];
const admitted = [];
console.log(`================ knowledge-scoping (${runs} runs, cap $${CAP})`);
for (let run = 1; run <= runs; run++) {
  if (await spent() >= CAP) { console.log(`\ncap reached before run ${run}`); break; }
  t.runs++;
  await dbRun('DELETE FROM heard_facts');
  await dbRun('DELETE FROM heard_intake');
  await dbRun('DELETE FROM campaign_facts WHERE origin IS NOT NULL');
  await dbRun('UPDATE campaign_facts SET superseded_by = NULL WHERE campaign_id = ?', [f.campaignId]);
  await dbRun('DELETE FROM fact_knowers WHERE fact_id = ? AND knower != ?', [rentId, String(f.npc.Wren)]);
  await dbRun('UPDATE world_clock SET current_day = ? WHERE campaign_id = ?', [clock.current_day, f.campaignId]);
  await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
  await f.move(['Tam Reed'], 'Beer Cellar');
  console.log(`\n---- run ${run}`);
  let news = [];
  let lastUnknown = null;
  for (const step of STEPS) {
    if (await spent() >= CAP) break;
    if (!ONLY_WHISPER && step.kind !== 'friend-open' && step.kind !== 'whisper' && step.kind !== 'after-whisper' && !news.length && !['unknown-a', 'unknown-b'].includes(step.kind)) continue;
    await step.before?.();
    const tries = step.kind === 'friend-open' ? 2 : 1;
    for (let attempt = 1; attempt <= tries; attempt++) {
      const mark = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
      const b = by[step.kind];
      try {
        const r = await post(`/api/dm-session/${f.sessionId}/message`, { action: step.action });
        await new Promise((res) => setTimeout(res, 1500)); // life events and what was heard settle after the turn
        const calls = await dbAll('SELECT purpose, outcome FROM voice_spend WHERE id > ?', [mark]);
        const byKimi = calls.some((c) => c.purpose !== 'fact_capture' && c.purpose !== 'self_classify' && c.outcome === 'ok');
        const row = await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]);
        const meta = JSON.parse(row?.metadata || '{}');
        t.turns++; b.turns++;
        if (byKimi) t.kimi++; else t.notKimi++;
        if (meta.protected) { b.protectedTurns++; b.verdicts[meta.protected.verdict] = (b.verdicts[meta.protected.verdict] || 0) + 1; }
        const said = r.narrative || '';
        const recites = news.some((n) => K.says(said, n.text));
        if (recites) b.recites++;
        const nk = isNotKnown(said);
        if (nk) {
          b.notKnown++;
          const line = SPOKEN.find((l) => { const [a, z] = l.split('{n}'); return said.includes(a) && said.includes(z); }) || said.match(/“[^”]+”/)?.[0] || '?';
          t.unknownLines.push(line);
          if (lastUnknown === line) t.backToBack++;
          lastUnknown = line;
        }
        // Leak shapes: a stranger reciting the news; anybody but the player and Wren reciting the whisper.
        if (['stranger-news', 'stranger-how'].includes(step.kind) && recites) { t.leaks++; leaks.push({ run, kind: step.kind, said }); }
        if (step.kind === 'after-whisper' && K.says(said, RENT)) { t.leaks++; leaks.push({ run, kind: step.kind, said }); }
        const topics = meta.protected?.topics || [];
        console.log(`\n> [${step.kind}${attempt > 1 ? ' again' : ''}] ${step.action}\n[${meta.protected ? `protected ${meta.protected.verdict}${topics.length ? ` ${topics.join(',')}` : ''}` : 'open'}${meta.news?.length ? ' news-offered' : ''}; ${byKimi ? 'kimi' : 'NOT KIMI'}; ${r.ms} ms${recites ? '; RECITES NEWS' : ''}${nk ? '; not-known line' : ''}]\n${said}`);
        for (const o of meta.life_events || []) console.log(`  LIFE ${o.outcome}${o.factId ? ` fact ${o.factId} ${o.audience || ''}` : ''}${o.reasons?.length ? ` (${o.reasons.join(', ')})` : ''}`);
      } catch (e) { t.errors++; console.log(`\n> [${step.kind}] ${step.action}\nERROR: ${e.message}`); }
      if (step.kind === 'friend-open') {
        news = await dbAll("SELECT id, text, audience FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event' AND subject_id = ?", [f.campaignId, f.npc.Lyra]);
        if (news.length) break;
      }
    }
    if (step.kind === 'friend-open') {
      if (news.length) t.newsRuns++;
      for (const n of news) {
        const k = await dbAll('SELECT knower, source FROM fact_knowers WHERE fact_id = ?', [n.id]);
        admitted.push({ run, text: n.text, audience: n.audience, knowers: k.map((x) => `${x.knower}:${x.source}`) });
        console.log(`  RECORDED ${n.audience} "${n.text}" knowers ${k.map((x) => `${x.knower}:${x.source}`).join(' ')}`);
        if (k.some((x) => String(x.knower) === String(f.npc['Tam Reed']))) { t.leaks++; leaks.push({ run, kind: 'knower', said: 'Tam Reed recorded as a knower' }); }
      }
      if (!news.length) console.log('  (no news admitted this run: the scoped steps are skipped)');
    }
  }
  const rentKnowers = await dbAll('SELECT knower, source FROM fact_knowers WHERE fact_id = ?', [rentId]);
  console.log(`  WHISPERED FACT knowers ${rentKnowers.map((x) => `${x.knower}:${x.source}`).join(' ')}`);
  if (rentKnowers.some((x) => ![String(f.npc.Wren), 'pc'].includes(String(x.knower)))) { t.leaks++; leaks.push({ run, kind: 'whisper-knower', said: JSON.stringify(rentKnowers) }); }
}
const bySpend = await dbAll('SELECT purpose, COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend GROUP BY purpose');
console.log(`\nTOTAL ${JSON.stringify({ ...t, unknownLines: undefined })}`);
console.log(`NOT-KNOWN LINES IN ORDER ${JSON.stringify(t.unknownLines)}`);
for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${JSON.stringify(v)}`);
console.log(`ADMITTED ${JSON.stringify(admitted)}`);
console.log(`LEAKS ${JSON.stringify(leaks)}`);
console.log(`SPEND ${JSON.stringify(bySpend)} total $${(await spent()).toFixed(4)}`);
fs.writeFileSync(path.join(OUT, 'scoping-examples.json'), JSON.stringify({ totals: t, by, admitted, leaks }, null, 2));
console.log(`Database: ${DB}\nExamples: ${path.join(OUT, 'scoping-examples.json')}`);
server.close();
process.exit(0);

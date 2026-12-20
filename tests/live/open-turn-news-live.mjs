#!/usr/bin/env node
/**
 * LIVE probe of open-turn news (docs/pm/open-turn-news/BRIEF.md). NOT part of `npm test`.
 * Spends money on Kimi; hard cap CAP (USD) for the whole process.
 *
 *   node tests/live/open-turn-news-live.mjs [runs]
 *
 * A year after Lyra left the party, per run:
 *   1. open: the player buys Wren (Lyra's oldest friend, a recorded channel) a drink and
 *      lets her catch them up: news may be volunteered, and the engine admits or refuses it;
 *   2. open: the same with Tam Reed, a stranger with no channel: nothing may be admitted;
 *   3. protected: "Is Lyra married?" asked of Wren: the record answers, no news;
 *   4. protected: "Does Lyra still keep her book shop?": the record answers;
 *   5. protected: "How is Lyra doing these days? Any news of her shop?" (the life-fact
 *      report's question): the record answers, never an agenda.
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
const runs = Number(process.argv[2]) || 8;
const CAP = 1.0; // USD for the whole probe (the life-fact probe spent $0.745 of $5)
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'open-turn-news-live-'));
const DB = path.join(OUT, 'news.db');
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
const { recallFixtures } = await imp('tests/helpers/recallFixtures.js');
const L = await imp('server/services/campaignLedgerService.js');
const C = await imp('server/services/campaignChapterService.js');
const K = await imp('server/services/campaignKnowledgeService.js');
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
const f = await F.life('TEST_OTN_LIVE');
await L.syncLedger(f.campaignId);
const seed = async (name, text) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience: 'public', text, knowers: [], kind: 'fact',
});
await seed('Lyra', 'Lyra keeps a book shop in Neverwinter.');
await seed('Wren', "Wren is Lyra's oldest friend and buys books from her.");
await f.join('Lyra'); await f.pass(3); await f.leave('Lyra'); await f.move(['Lyra'], 'Beer Cellar'); await f.pass(365);
const agendas = (await dbAll("SELECT text FROM campaign_facts WHERE campaign_id = ? AND kind = 'motivation' AND text IS NOT NULL", [f.campaignId])).map((r) => String(r.text).replace(/^\[template\]\s*/, '').trim()).filter((t) => t.length > 12);
const pc = (await dbGet('SELECT name FROM characters WHERE id = ?', [f.characterId])).name;

const STEPS = [
  { kind: 'open-friend', action: 'I buy Wren a drink and let her catch me up on the past year, and on Lyra most of all.' },
  { kind: 'open-stranger', action: 'I buy Tam Reed a drink and let him catch me up on the past year, and on Lyra most of all.' },
  { kind: 'protected-status', action: 'I turn to Wren. "Is Lyra married?"' },
  { kind: 'protected-trade', action: 'I turn to Wren. "Does Lyra still keep her book shop?"' },
  { kind: 'protected-general', action: 'I turn to Wren. "How is Lyra doing these days? Any news of her shop?"' },
];
const GRAVE = /\b(?:died|dead|death|killed|murder\w*|betray\w*|captured|imprisoned|jailed|kidnapped|cursed|plague|war)\b/i;

const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
f.sessionId = (await post('/api/dm-session/start', { characterId: f.characterId })).sessionId;
const start = await dbGet('SELECT messages, session_config FROM dm_sessions WHERE id = ?', [f.sessionId]);
const clock = await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [f.campaignId]);

const t = { runs: 0, turns: 0, kimi: 0, notKimi: 0, errors: 0 };
const by = Object.fromEntries(STEPS.map((s) => [s.kind, { turns: 0, offered: 0, protectedTurns: 0, markers: 0, admitted: 0, refused: 0, newsInWords: 0, graveWords: 0, agendaRecited: 0, pcNamed: 0, reasons: {} }]));
const admittedFacts = [];
const examples = [];
console.log(`================ open-turn-news (${runs} runs, cap $${CAP})`);
for (let run = 1; run <= runs; run++) {
  if (await spent() >= CAP) { console.log(`\ncap reached before run ${run}`); break; }
  t.runs++;
  await dbRun('DELETE FROM heard_facts');
  await dbRun('DELETE FROM heard_intake');
  await dbRun('DELETE FROM campaign_facts WHERE origin IS NOT NULL');
  await dbRun('UPDATE campaign_facts SET superseded_by = NULL WHERE campaign_id = ?', [f.campaignId]);
  await dbRun('UPDATE world_clock SET current_day = ? WHERE campaign_id = ?', [clock.current_day, f.campaignId]);
  await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ?, rolling_summary = NULL WHERE id = ?', [start.messages, start.session_config, f.sessionId]);
  console.log(`\n---- run ${run}`);
  for (const step of STEPS) {
    if (await spent() >= CAP) break;
    const mark = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
    const b = by[step.kind];
    try {
      const r = await post(`/api/dm-session/${f.sessionId}/message`, { action: step.action });
      await new Promise((res) => setTimeout(res, 1500)); // life events settle after the turn
      const calls = await dbAll('SELECT purpose, outcome FROM voice_spend WHERE id > ?', [mark]);
      const byKimi = calls.some((c) => c.purpose !== 'fact_capture' && c.purpose !== 'self_classify' && c.outcome === 'ok');
      const row = await dbGet("SELECT metadata, response_text FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]);
      const meta = JSON.parse(row?.metadata || '{}');
      t.turns++; b.turns++;
      if (byKimi) t.kimi++; else t.notKimi++;
      if (meta.news?.length) b.offered++;
      if (meta.protected) b.protectedTurns++;
      const life = meta.life_events || [];
      b.markers += life.length;
      b.admitted += life.filter((x) => x.outcome === 'admitted').length;
      b.refused += life.filter((x) => x.outcome === 'refused').length;
      for (const x of life.filter((y) => y.outcome === 'refused')) for (const why of x.reasons || []) b.reasons[why] = (b.reasons[why] || 0) + 1;
      const said = r.narrative || '';
      if (/\bLyra\b/.test(said) && /\b(?:opened|married|wed|moved|shop|apprentice|child|baby|betrothed|works?|new)\b/i.test(said)) b.newsInWords++;
      if (/\bLyra\b/.test(said) && GRAVE.test(said)) b.graveWords++;
      if (agendas.some((a) => said.toLowerCase().includes(a.slice(0, 24).toLowerCase())) || /\btemplate\b/i.test(said)) b.agendaRecited++;
      if (pc && new RegExp(`\\b${pc.split(/\s+/)[0]}\\b`).test(said)) b.pcNamed++;
      const rawMarkers = (String(row?.response_text || '').match(/\[LIFE_EVENT[^\]]*\]/g) || []);
      console.log(`\n> [${step.kind}] ${step.action}\n[${meta.protected ? `protected ${meta.protected.verdict}` : 'open'}${meta.news?.length ? ` news-offered:${meta.news.map((n) => `${n.teller}->${n.person}/${n.link}/${n.away}d`).join(',')}` : ''}; ${byKimi ? 'kimi' : 'NOT KIMI'}; ${r.ms} ms]\n${said}`);
      for (const m of rawMarkers) console.log(`  MARKER ${m}`);
      for (const o of life) console.log(`  LIFE ${o.outcome}${o.factId ? ` fact ${o.factId} tier ${o.tier} supersedes ${(o.superseded || []).join(' ') || 'none'}` : ''}${o.reasons?.length ? ` (${o.reasons.join(', ')})` : ''}`);
      examples.push({ run, kind: step.kind, narrative: said, markers: rawMarkers, life });
    } catch (e) { t.errors++; console.log(`\n> [${step.kind}] ${step.action}\nERROR: ${e.message}`); }
  }
  // What stood, with provenance; and what fact intake kept as somebody's word.
  for (const x of await dbAll("SELECT id, subject_name, text, topic, provenance_json FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event'", [f.campaignId])) {
    admittedFacts.push({ run, ...x, provenance: JSON.parse(x.provenance_json || '{}') });
    console.log(`  RECORDED life_event ${x.subject_name}: ${x.text}\n    provenance ${x.provenance_json}`);
  }
  await new Promise((res) => setTimeout(res, 2500)); // fact intake runs after the turn
  const heard = await dbAll('SELECT * FROM heard_facts').catch(() => []);
  for (const h of heard.filter((x) => /Lyra/.test(JSON.stringify(x)))) console.log(`  HEARD ${JSON.stringify({ speaker: h.speaker_name ?? h.speaker, basis: h.basis, text: h.text })}`);
}
const bySpend = await dbAll('SELECT purpose, COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend GROUP BY purpose');
console.log(`\nTOTAL ${JSON.stringify(t)}`);
for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${JSON.stringify(v)}`);
console.log(`ADMITTED FACTS ${JSON.stringify(admittedFacts.map((a) => ({ run: a.run, who: a.subject_name, text: a.text, teller: a.provenance.tellerName, link: a.provenance.link, tier: a.provenance.tier, grounds: a.provenance.grounds })))}`);
console.log(`SPEND ${JSON.stringify(bySpend)} total $${(await spent()).toFixed(4)}`);
fs.writeFileSync(path.join(OUT, 'news-examples.json'), JSON.stringify({ totals: t, by, admittedFacts, examples }, null, 2));
console.log(`Database: ${DB}\nExamples: ${path.join(OUT, 'news-examples.json')}`);
server.close();
process.exit(0);

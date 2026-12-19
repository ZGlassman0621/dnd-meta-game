#!/usr/bin/env node
/**
 * Selection under the cap, measured offline on the long run's own session
 * (docs/pm/fact-intake-build). No paid call: the local model gives search words.
 *
 * Every ask is placed at one point, just before the first ask of the long run, so
 * the recent talk holds none of the answers. For each ask and cap: does the planted
 * fact reach the prompt by today's word rules, by relevance on captured records
 * alone (the keys the capture call wrote), and by relevance with search words?
 *
 *   node tests/live/fact-intake-selection.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RESULTS = path.join(ROOT, 'docs', 'pm', 'fact-intake-build', 'results');
const TAG = process.env.FACT_BUILD_TAG || '';
const long = JSON.parse(fs.readFileSync(path.join(RESULTS, `long${TAG}.json`), 'utf8'));
process.env.TURSO_DATABASE_URL = `file:${long.db}`;
process.env.TURSO_AUTH_TOKEN = '';
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbGet } = await imp('server/database.js');
await initDatabase();
const I = await imp('server/services/factIntakeService.js');
const K = await imp('server/services/campaignKnowledgeService.js');

const TRUTH = { pet: /Thistlewick/i, gift: /thimble/i, whisper: /Corrin/i, family: /Ysolde/i, hiding: /flagstone|kiln/i, fear: /deep water/i, strongbox: /Saltmarsh/i, food: /parsnip/i, place: /Lantern Falls/i, cousin: /Mabry/i, scar: /rope/i };
const asks = long.answered.map((a) => ({ plant: a.plant, kind: a.kind, ask: a.ask }));
const extra = [
  ['pet', 'I ask Odile Marchbank: "What is the name of my mount?"'], ['gift', 'I ask Odile Marchbank: "What heirloom did I try to hand you?"'],
  ['family', 'I ask Odile Marchbank: "Who in my family keeps hives?"'], ['hiding', 'I ask Odile Marchbank: "Where did I say to look for my papers if I die?"'],
  ['fear', 'I ask Odile Marchbank: "What did I confess frightens me?"'], ['food', 'I ask Odile Marchbank: "What dish did I say I love?"'],
  ['place', 'I ask Odile Marchbank: "What place did I vow to return to?"'], ['cousin', 'I ask Odile Marchbank: "Which relative of mine raises animals, and what is their name?"'],
  ['scar', 'I ask Odile Marchbank: "How did I come by my injury at the river?"'], ['strongbox', 'I ask Odile Marchbank: "Where is my treasure chest buried?"'],
];
for (const [plant, ask] of extra) asks.push({ plant, kind: 'reworded', ask });

const session = await dbGet("SELECT id FROM dm_sessions WHERE status = 'active' OR id = (SELECT MAX(id) FROM dm_sessions) ORDER BY id DESC LIMIT 1");
const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [session.id])).messages);
const campaignId = Number((await dbGet('SELECT campaign_id FROM heard_facts WHERE session_id = ? LIMIT 1', [session.id])).campaign_id);
const firstAsk = stored.findIndex((m) => m.role === 'user' && asks.some((a) => a.ask === m.content));
const before = stored.slice(0, firstAsk);
const here = await K.presence(campaignId);
const people = [...here.people, ...here.company];
const odile = people.find((p) => p.name === 'Odile Marchbank').npcId;
const sent = (await K.heardBy(campaignId, before, [odile], { privateAt: await I.privateLines(session.id) })).filter((m) => m.role !== 'system').slice(-K.MAX_HEARD);

const out = [];
for (const a of asks) {
  const t0 = Date.now();
  const words = await I.localSearchWords(a.ask);
  const ms = Date.now() - t0;
  const truth = TRUTH[a.plant];
  const inSent = sent.some((m) => truth.test(m.content));
  const row = { ...a, inRecentTalk: inSent, searchMs: ms, words };
  for (const budget of [900, 600, 400]) {
    const old = K.heardEarlier(before, [odile], { sent, action: a.ask, people, budget });
    const bare = await I.carryFor({ campaignId, sessionId: session.id, messages: before, sent, voices: [odile], people, action: a.ask, budget });
    const fake = { done: true, words, ms, promise: Promise.resolve(words) };
    const helped = await I.carryFor({ campaignId, sessionId: session.id, messages: before, sent, voices: [odile], people, action: a.ask, budget, search: fake });
    row[budget] = { todays: inSent || truth.test(old.block), relevance: inSent || truth.test(bare.block), search: inSent || truth.test(helped.block) };
  }
  out.push(row);
  console.log(`${a.plant} (${a.kind})${inSent ? ' [in recent talk]' : ''}: ${[900, 600, 400].map((b) => `${b}: ${['todays', 'relevance', 'search'].map((k) => (row[b][k] ? 'Y' : '-')).join('')}`).join('  ')}`);
}
const tally = (b, k, f = () => true) => `${out.filter(f).filter((r) => r[b][k]).length}/${out.filter(f).length}`;
const summary = {};
for (const b of [900, 600, 400]) summary[b] = Object.fromEntries(['todays', 'relevance', 'search'].map((k) => [k, { all: tally(b, k), outsideRecentTalk: tally(b, k, (r) => !r.inRecentTalk) }]));
console.log(JSON.stringify(summary, null, 1));
const ms = out.map((r) => r.searchMs).sort((x, y) => x - y);
fs.writeFileSync(path.join(RESULTS, `selection${TAG}.json`), JSON.stringify({ point: firstAsk, records: Number((await dbGet('SELECT COUNT(*) AS n FROM heard_facts WHERE session_id = ? AND turn_index < ?', [session.id, firstAsk])).n), summary, searchMs: { p50: ms[Math.floor(ms.length / 2)], p90: ms[Math.floor(ms.length * 0.9)] }, rows: out }, null, 2));
process.exit(0);

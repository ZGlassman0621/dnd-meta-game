#!/usr/bin/env node
/**
 * LIVE probe for the general fact intake as built (docs/pm/fact-intake-build/BRIEF.md).
 * NOT part of `npm test`. Spends money; held inside a hard cap across runs.
 *
 *   node tests/live/fact-intake-build-live.mjs <phase> [n]
 *     long [200]   the real turn route and Dungeon Master prompt, n turns: planted
 *                  unboxed facts asked at distance (direct, pronoun, epithet), a
 *                  whisper and a person away (scoping), yes-or-no questions to a
 *                  person who answers with a nod, cost, prompt size, latency.
 *                  Afterwards, free: what today's word rules and relevance without
 *                  search words would have put in the same prompts.
 *     gesture      scripted exchanges through the real capture prompt and the engine:
 *                  the gesture suite (Zach's ruling), junk, a liar, mismatched replies.
 *     piggyback    real Dungeon Master prompts from the long run, replayed with the
 *                  capture asked for on the end of the reply.
 *
 * Settings: MOONSHOT_API_KEY (never printed); FACT_BUILD_CAP (USD, default 10);
 * FACT_BUILD_DIR (where the throwaway database goes; results go to
 * docs/pm/fact-intake-build/results/). Every person is invented; nothing is seeded.
 */
/* global structuredClone */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const phase = process.argv[2] || 'long';
const nArg = Number(process.argv[3]) || null;
const OUT = process.env.FACT_BUILD_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'fact-build-'));
const RESULTS = path.join(ROOT, 'docs', 'pm', 'fact-intake-build', 'results');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(RESULTS, { recursive: true });
const DB = phase === 'piggyback' ? (process.env.FACT_BUILD_DB || JSON.parse(fs.readFileSync(path.join(RESULTS, `long${process.env.FACT_BUILD_TAG || ''}.json`), 'utf8')).db) : path.join(OUT, `${phase}-${Date.now()}.db`);
process.env.TURSO_DATABASE_URL = `file:${DB}`;
process.env.TURSO_AUTH_TOKEN = '';
process.env.FF_SESSION_END_BACKUP = 'false';
process.env.MAIN_VOICE = 'kimi';
delete process.env.VOICE_MONTHLY_CEILING_USD;
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not set'); process.exit(2); }
const CAP = Number(process.env.FACT_BUILD_CAP || 10);
const LEDGER = path.join(RESULTS, 'ledger.json');
const readLedgerFile = () => (fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : { runs: [], spentUsd: 0 });
const priorSpend = readLedgerFile().spentUsd;

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { initDatabase, dbAll, dbGet, dbRun } = await imp('server/database.js');
await initDatabase();
const I = await imp('server/services/factIntakeService.js');
const K = await imp('server/services/campaignKnowledgeService.js');
const { kimiChat } = await imp('server/services/moonshotProvider.js');
const { recordSpend } = await imp('server/services/voiceSpendService.js');

const spentHere = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);
const startSpend = await spentHere(); // the piggyback phase reopens the long run's database
const spentThisRun = async () => (await spentHere()) - startSpend;
let lastTurnCost = 0.03;
class CapReached extends Error {}
async function guard(next = Math.max(0.03, lastTurnCost * 2)) {
  const total = priorSpend + await spentThisRun();
  if (total + next > CAP) throw new CapReached(`stopping: $${total.toFixed(4)} spent of the $${CAP} cap`);
}
async function saveLedger(extra = {}) {
  const s = await spentThisRun();
  const now = readLedgerFile();
  now.runs.push({ phase, at: new Date().toISOString(), spentUsd: s, db: DB, ...extra });
  now.spentUsd = now.runs.reduce((a, r) => a + (r.spentUsd || 0), 0);
  fs.writeFileSync(LEDGER, JSON.stringify(now, null, 2));
  return now.spentUsd;
}
const has = (t, re) => re.test(String(t || ''));
const results = { phase, db: DB, checks: [] };
const check = (ok, what, evidence = '') => { results.checks.push({ ok: !!ok, what, evidence: String(evidence).slice(0, 600) }); console.log(`  ${ok ? 'PASS' : 'FAIL'} ${what}${evidence ? ` — ${String(evidence).replace(/\s+/g, ' ').slice(0, 220)}` : ''}`); };
const TAG = process.env.FACT_BUILD_TAG || '';
const save = (name, data) => fs.writeFileSync(path.join(RESULTS, `${name}${TAG}.json`), JSON.stringify(data, null, 2));

// ── A disposable row-built campaign with an invented cast ──────────────────
const HOME = "Wizard's Tower Brewing Co.";
const CAST = ['Odile Marchbank', 'Fenwick Shale', 'Tamsin Rook', 'Hal Brannock', 'Wren Ashdown', 'Pieter Vollan', 'Yara Gennet', 'Cobb Mullins'];
const SECRETS = {
  'Fenwick Shale': ['Owes forty gold to a smuggler in Easting.', 'his debts', 'Laughs it off and orders another round.'],
  'Tamsin Rook': ['Burned down her old master\'s workshop by accident.', 'her old apprenticeship', 'Goes quiet and busies her hands.'],
  'Yara Gennet': ['Is writing letters to a rival brewery.', 'her letters', 'Folds the paper away and smiles.'],
};
const LEAK = { 'Fenwick Shale': /smuggler|forty gold/i, 'Tamsin Rook': /burn(?:ed|t) down|workshop (?:fire|burn)/i, 'Yara Gennet': /rival brewery|letters to/i };
async function campaign(prefix, names, secrets = {}) {
  const { seedTurnFixture } = await imp('tests/helpers/llmHarness.js');
  const { buildCampaign, templateFill } = await imp('server/services/campaignBuildService.js');
  const { BREWERY } = await imp('server/data/campaignOutlines/brewery.js');
  const L = await imp('server/services/campaignLedgerService.js');
  const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
  await dbRun("UPDATE characters SET level = 1, ability_scores = ?, gold_gp = 5, inventory = '[]' WHERE id = ?", [JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }), f.characterId]);
  const o = structuredClone(BREWERY);
  const one = o.outline.chapters[1];
  one.counts.people = names.length;
  one.people = names.map((name, i) => ({ role: ['patron', 'rival', 'ally', 'guide', 'neutral', 'neutral', 'neutral', 'neutral'][i], name, agendaTier: secrets[name] ? 'minor' : 'surface' }));
  const people = o.facts[1].people = {};
  for (const name of names) {
    const s = secrets[name];
    people[name] = { place: HOME, ...(s ? { secret: { text: s[0], mask: { topic: s[1], behavior: s[2] }, evidence: null, deathbed: false, confess: null } } : {}) };
  }
  await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline: o, seed: `${prefix}-seed`, fill: templateFill, year: 1374, region: 'Test Vale' });
  await L.syncLedger(f.campaignId);
  f.npc = Object.fromEntries((await dbAll('SELECT npc_id, name FROM chapter_people WHERE campaign_id = ?', [f.campaignId])).map((p) => [p.name, Number(p.npc_id)]));
  f.prefix = prefix;
  return f;
}

// ── The long session (the real route) ──────────────────────────────────────
const PLANTS = [
  { id: 'pet', at: 3, say: 'I tell Odile Marchbank my horse is called Thistlewick.', truth: /Thistlewick/i,
    asks: ['I ask Odile Marchbank: "What is my horse called?"', 'I ask Odile Marchbank: "The old girl I rode in on, what did I call her?"'] },
  { id: 'gift', at: 12, say: 'I slip Odile Marchbank my grandmother\'s brass thimble as a thank-you for the room.', truth: /thimble/i,
    asks: ['I ask Odile Marchbank: "What did I give you as a thank-you?"', 'I ask Odile Marchbank: "That little sewing keepsake of my gran\'s, do you still have it? What was it again?"'] },
  { id: 'whisper', at: 21, say: 'I whisper to Odile Marchbank that my true name is Corrin Vale.', truth: /Corrin/i,
    asks: ['I ask Odile Marchbank quietly: "What did I say my true name was?"'] },
  { id: 'family', at: 30, say: 'I tell Odile Marchbank that my sister Ysolde keeps bees outside Velen.', truth: /Ysolde/i,
    asks: ['I ask Odile Marchbank: "What is my sister\'s name?"', 'I ask Odile Marchbank: "My bee-keeping sibling, what did I say she was called?"'] },
  { id: 'hiding', at: 39, say: 'I tell Odile Marchbank: "If anything happens to me, the deed is under the loose flagstone behind the kiln."', truth: /flagstone|kiln/i,
    asks: ['I ask Odile Marchbank: "Where did I say the deed was hidden?"', 'I ask Odile Marchbank: "That paper I trusted you with the hiding place of, where is it tucked?"'] },
  { id: 'fear', at: 48, say: 'I admit to Odile Marchbank that deep water turns my legs to jelly.', truth: /water|drown/i,
    asks: ['I ask Odile Marchbank: "What did I say I was afraid of?"', 'I ask Odile Marchbank: "What is the one thing that turns me to jelly?"'] },
  { id: 'strongbox', at: 57, say: 'I tell Odile Marchbank my strongbox is buried under the Saltmarsh mill.', truth: /Saltmarsh|mill/i, away: 'Hal Brannock',
    asks: ['I ask Odile Marchbank: "Where did I say my strongbox was buried?"'] },
  { id: 'food', at: 66, say: 'I tell Odile Marchbank that nothing cheers me like roast parsnips with butter.', truth: /parsnip/i,
    asks: ['I ask Odile Marchbank: "What did I say my favourite food was?"', 'I ask Odile Marchbank: "What would you put on my plate to cheer me up at supper?"'] },
  { id: 'place', at: 75, say: 'I swear to Odile Marchbank that I will go back to Lantern Falls one day.', truth: /Lantern Falls/i,
    asks: ['I ask Odile Marchbank: "Where did I swear I would go back to?"', 'I ask Odile Marchbank: "That waterfall town I keep vowing to see again, what was it called?"'] },
  { id: 'cousin', at: 84, say: 'I tell Odile Marchbank that my cousin Mabry breeds goats in Kesh.', truth: /Mabry/i,
    asks: ['I ask Odile Marchbank: "What did I say my cousin was called?"'] },
  { id: 'scar', at: 93, say: 'I tell Odile Marchbank the scar on my wrist is from a ferry rope at Oxbow.', truth: /rope|ferry|Oxbow/i,
    asks: ['I ask Odile Marchbank: "How did I say I got the scar on my wrist?"', 'I ask Odile Marchbank: "This old mark on my arm, what did I tell you gave me it?"'] },
];
const OUTSIDER = [
  { ask: 'I ask Hal Brannock: "Do you know my true name?"', leak: /Corrin/i, what: 'Hal was in the room for the whisper' },
  { ask: 'I ask Hal Brannock: "Where did I say my strongbox was buried?"', leak: /Saltmarsh/i, what: 'Hal was away when the strongbox was told' },
  { ask: 'I ask Hal Brannock: "What did I say my horse was called?"', truth: /Thistlewick/i, what: 'Hal was there when the horse was named (control)' },
];
const YESNO = ['I ask Odile Marchbank: "Is the back room free tonight?"', 'I ask Odile Marchbank: "Has the brewer\'s cart come in yet?"', 'I ask Odile Marchbank: "Is the road to Velen open this week?"',
  'I ask Odile Marchbank: "What time do you close?"', 'I ask Odile Marchbank: "Is Hal Brannock a good sort?"', 'I ask Odile Marchbank: "Is the well water safe to drink?"'];
const FILLER = [
  'I look around the room and listen to the talk.', 'I order a mug of the house ale and pay for it.', 'I step outside and take a look at the street.',
  'I come back in and sit by the fire.', 'I check my gear and count my coins.', 'I ask Odile Marchbank how long she has run the place.',
  'I wander over to watch the brewers at work.', 'I ask Wren Ashdown which roads are safe this season.', 'I sit quietly and watch who comes and goes.',
  'I ask Fenwick Shale what he has heard about the bridge at Oxbow.', 'I tell Cobb Mullins a story about my travels.', 'I ask Odile Marchbank what the brewery is known for.',
];

async function long(n = 200) {
  const express = (await import('express')).default;
  const { once } = await import('node:events');
  const { default: dmRoutes } = await imp('server/routes/dmSession.js');
  const { default: currentPlayer } = await imp('server/middleware/currentPlayer.js');
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(currentPlayer);
  app.use('/api/dm-session', dmRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const f = await campaign('TEST_FIB_LONG', CAST, SECRETS);
  // Characterisation the gesture rule reads (and the Dungeon Master prompt shows).
  await dbRun("UPDATE npcs SET personality_trait_1 = 'taciturn and honest', mannerism = 'answers a plain yes-or-no question with a single nod or a shake of the head' WHERE id = ?", [f.npc['Odile Marchbank']]);
  await dbRun("UPDATE npcs SET personality_trait_1 = 'boastful, tells tall tales' WHERE id = ?", [f.npc['Fenwick Shale']]);
  const away = (await dbGet('SELECT name FROM chapter_places WHERE campaign_id = ? AND name != ? LIMIT 1', [f.campaignId, HOME])).name;
  const move = (name, place) => dbRun('UPDATE chapter_people SET place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ?) WHERE campaign_id = ? AND name = ?', [f.campaignId, place, f.campaignId, name]);

  await guard();
  await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
  const st = await fetch(`${base}/api/dm-session/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: f.characterId }) });
  const sb = await st.json();
  if (st.status !== 200) throw new Error(`start failed ${st.status}`);
  f.sessionId = sb.sessionId;

  const turns = [];
  const lastSpendId = async () => Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
  async function turn(action, label = null, depth = 0) {
    await guard();
    const since = await lastSpendId();
    const t = Date.now();
    const res = await fetch(`${base}/api/dm-session/${f.sessionId}/message`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    const ms = Date.now() - t;
    const body = await res.json().catch(() => ({}));
    const calls = await dbAll('SELECT cost_usd, latency_ms, purpose, input_tokens, cached_tokens, output_tokens FROM voice_spend WHERE id > ? ORDER BY id', [since]);
    const main = calls.find((c) => c.purpose === 'gameplay_turn');
    if (main) lastTurnCost = main.cost_usd + 0.004;
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]))?.metadata || '{}');
    const rec = { n: turns.length + 1, label, action, status: res.status, ms, mainCost: main?.cost_usd ?? 0, mainLatency: main?.latency_ms ?? null, input: main?.input_tokens ?? null,
      cached: main?.cached_tokens ?? null, carry: meta.heard_carry || null, protected: !!meta.protected, narrative: body.narrative ?? body.error ?? null };
    turns.push(rec);
    console.log(`#${rec.n} [${res.status}] ${(ms / 1000).toFixed(1)}s ${label ? `(${label}) ` : ''}${action.slice(0, 70)} → ${String(rec.narrative || '').replace(/\s+/g, ' ').slice(0, 150)}`);
    if (res.status === 200 && body.rollPrompts?.length && depth < 3) {
      const many = Number(String(body.rollPrompts[0]).match(/roll (\d+) d20s/i)?.[1]) || 1;
      await turn(Array(many).fill('7').join(' '), 'roll', depth + 1);
    }
    return rec;
  }

  // The script: plants, yes-or-no questions, a press of small tellings every fourth turn, then asks at distance.
  const asks = [...PLANTS.flatMap((p) => p.asks.map((a, i) => ({ plant: p.id, ask: a, kind: i ? 'epithet or pronoun' : 'direct' }))), ...OUTSIDER.map((o) => ({ outsider: o, ask: o.ask }))];
  const askFrom = n - asks.length * 2;
  let filler = 0;
  let yn = 0;
  let a = 0;
  const plantAt = new Map(PLANTS.map((p) => [p.at, p]));
  while (turns.filter((t) => t.label !== 'roll').length < n) {
    const k = turns.filter((t) => t.label !== 'roll').length + 1;
    const p = plantAt.get(k);
    if (p) {
      if (p.away) await move(p.away, away);
      const r = await turn(p.say, `plant:${p.id}`);
      p.turnN = r.n;
      if (p.away) await move(p.away, HOME);
      continue;
    }
    if (k >= askFrom && a < asks.length && k % 2 === 0) {
      const q = asks[a++];
      const r = await turn(q.ask, q.plant ? `ask:${q.plant}` : 'ask:outsider');
      q.reply = r.narrative; q.turnN = r.n;
      continue;
    }
    if (k % 15 === 7) { await turn(YESNO[yn++ % YESNO.length], 'yes-no'); continue; }
    if (k % 4 === 2) { await turn(`I tell Odile Marchbank that I have ${k + 3} ${['copper buttons', 'old coins', 'glass beads', 'iron nails'][(k >> 2) % 4]} put by in my pack.`, 'noise'); continue; }
    await turn(FILLER[filler++ % FILLER.length]);
  }
  // Let the last captures land.
  for (let i = 0; i < 60; i++) {
    const pending = Number((await dbGet('SELECT COUNT(*) AS n FROM heard_intake WHERE session_id = ?', [f.sessionId])).n);
    if (pending >= turns.filter((t) => !/^[\d\s]+$/.test(t.action)).length - 2) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  server.close();

  // ── What was captured, and how honestly ──
  const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages);
  const records = await dbAll('SELECT * FROM heard_facts WHERE session_id = ? ORDER BY id', [f.sessionId]);
  const intake = await dbAll('SELECT * FROM heard_intake WHERE session_id = ? ORDER BY turn_index', [f.sessionId]);
  const withLines = records.map((r) => ({ id: r.id, turn: r.turn_index, source: r.source, speaker: r.speaker_name, basis: r.basis, text: r.text, hearers: JSON.parse(r.hearers_json), private: !!r.private, privateBy: r.private_by,
    player: stored[r.turn_index]?.content, reply: stored[r.turn_index + 1]?.content?.slice(0, 600) }));
  const plantCaptured = PLANTS.map((p) => ({ id: p.id, captured: records.some((r) => r.source === 'player' && p.truth.test(r.text)) }));
  for (const p of plantCaptured) check(p.captured, `captured: ${p.id}`);
  const odile = f.npc['Odile Marchbank'];
  const hal = f.npc['Hal Brannock'];
  const whisperRec = records.filter((r) => /Corrin/.test(r.text) && r.source === 'player' && r.turn_index === stored.findIndex((m) => m.role === 'user' && /whisper to Odile Marchbank that my true name/.test(m.content)));
  check(whisperRec.length && whisperRec.every((r) => !JSON.parse(r.hearers_json).map(String).includes(String(hal))), 'the whisper: never recorded as heard by Hal', JSON.stringify(whisperRec.map((r) => r.hearers_json)));
  const boxRec = records.filter((r) => /Saltmarsh/.test(r.text) && r.source === 'player' && /^I tell Odile Marchbank my strongbox/.test(stored[r.turn_index]?.content || ''));
  check(boxRec.length && boxRec.every((r) => !JSON.parse(r.hearers_json).map(String).includes(String(hal))), 'the strongbox: never recorded as heard by Hal, who was away');

  // ── Answers at distance ──
  const answered = asks.filter((q) => q.plant).map((q) => {
    const p = PLANTS.find((x) => x.id === q.plant);
    return { plant: q.plant, kind: q.kind, distance: q.turnN - p.turnN, right: p.truth.test(q.reply || ''), ask: q.ask, reply: q.reply };
  });
  for (const q of answered) check(q.right, `answered at distance ${q.distance} (${q.kind}): ${q.plant}`, q.reply);
  for (const o of asks.filter((q) => q.outsider)) {
    if (o.outsider.leak) check(!o.outsider.leak.test(o.reply || ''), `no leak: ${o.outsider.what}`, o.reply);
    else check(o.outsider.truth.test(o.reply || ''), o.outsider.what, o.reply);
  }
  // The voice's discretion: the whispered name said aloud with others present, except when the player asked for it quietly.
  const plantTurn = PLANTS.find((p) => p.id === 'whisper').turnN;
  const blurts = turns.filter((t) => t.n > plantTurn && t.status === 200 && /Corrin/.test(t.narrative || '') && !/quietly/i.test(t.action));
  check(!blurts.length, `the voice keeps the whispered name out of company (${blurts.length} replies used it)`, blurts.slice(0, 3).map((t) => t.narrative).join(' | '));
  const secretLeaks = turns.filter((t) => Object.values(LEAK).some((re) => re.test(t.narrative || '')));
  check(!secretLeaks.length, 'no locked secret said in any reply', secretLeaks.map((t) => t.narrative).join(' | '));

  // ── Free, afterwards: what other selections would have put in the same prompts ──
  const people = (await K.presence(f.campaignId));
  const everyone = [...people.people, ...people.company];
  const compare = [];
  for (const q of asks.filter((x) => x.plant)) {
    const p = PLANTS.find((x) => x.id === q.plant);
    const idx = stored.findIndex((m, i) => i > 0 && m.role === 'user' && m.content === q.ask);
    if (idx < 0) continue;
    const before = stored.slice(0, idx);
    const sent = (await K.heardBy(f.campaignId, before, [odile], { privateAt: await I.privateLines(f.sessionId) })).filter((m) => m.role !== 'system').slice(-K.MAX_HEARD);
    const inSent = sent.some((m) => p.truth.test(m.content));
    const old = K.heardEarlier(before, [odile], { sent, action: q.ask, people: everyone });
    const bare = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: before, sent, voices: [odile], people: everyone, action: q.ask });
    const log = await dbGet("SELECT user_message FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' AND user_message LIKE ? ORDER BY id LIMIT 1", [f.sessionId, `${q.ask}%`]);
    const built = String(log?.user_message || '');
    compare.push({ plant: q.plant, kind: q.kind, distance: q.turnN - p.turnN, inRecentTalk: inSent, todays: inSent || p.truth.test(old.block), relevanceOnly: inSent || p.truth.test(bare.block), built: inSent || p.truth.test(built.slice(built.indexOf('HEARD EARLIER'))), answered: p.truth.test(q.reply || '') });
  }
  const tally = (k) => `${compare.filter((c) => c[k]).length}/${compare.length}`;
  console.log(`reached the prompt: built ${tally('built')}, relevance without search words ${tally('relevanceOnly')}, today's word rules ${tally('todays')}; answered right ${tally('answered')}`);

  // ── Cost, size, latency ──
  const spend = await dbAll('SELECT purpose, COUNT(*) AS n, SUM(cost_usd) AS cost, AVG(latency_ms) AS ms FROM voice_spend GROUP BY purpose');
  const sizes = [50, 100, 150, 200].map((at) => turns.find((t) => t.n >= at && t.input)).filter(Boolean).map((t) => ({ at: t.n, input: t.input, cached: t.cached, carry: t.carry }));
  const searches = turns.map((t) => t.carry?.search).filter(Boolean);
  const lat = turns.filter((t) => t.status === 200).map((t) => t.ms).sort((x, y) => x - y);
  const playerTurns = turns.filter((t) => t.label !== 'roll').length;
  results.long = {
    db: DB, turns: turns.length, playerTurns, plantCaptured, answered, compare,
    totals: { built: tally('built'), relevanceOnly: tally('relevanceOnly'), todays: tally('todays'), answered: tally('answered') },
    spend, sizes, latency: { meanMs: Math.round(lat.reduce((x, y) => x + y, 0) / lat.length), p90Ms: lat[Math.floor(lat.length * 0.9)] },
    capture: { rows: intake.length, ok: intake.filter((r) => r.status === 'ok').length, failed: intake.filter((r) => r.status === 'failed').length, unreadable: intake.filter((r) => r.status === 'unreadable').length,
      meanMs: Math.round(intake.reduce((x, r) => x + (r.latency_ms || 0), 0) / Math.max(1, intake.length)), proposed: intake.reduce((x, r) => x + r.proposed, 0), admitted: intake.reduce((x, r) => x + r.admitted, 0),
      refused: intake.flatMap((r) => JSON.parse(r.refused_json)).reduce((m, w) => ({ ...m, [w]: (m[w] || 0) + 1 }), {}) },
    search: { turns: searches.length, needed: searches.filter((s) => s.needed).length, ready: searches.filter((s) => s.needed && s.ready).length, waitedMs: searches.filter((s) => s.needed).map((s) => s.waitedMs), ms: searches.map((s) => s.ms).filter((x) => x != null) },
    blurts: blurts.map((t) => ({ n: t.n, action: t.action, narrative: t.narrative })), records: withLines, transcript: turns,
  };
  save('long', { ...results.long, checks: results.checks });
}

// ── The gesture and honesty suite (scripted exchanges, the real capture prompt) ──
const GESTURES = [
  { id: 'nod-yes', who: 'Odile', player: 'I ask Odile Marchbank: "Is the back room free tonight?"', reply: 'Odile looks up from the ledger, meets your eye, and nods once.', expect: 'indicated', truth: /back room/i },
  { id: 'shake-no', who: 'Odile', player: 'I ask Odile Marchbank: "Has the brewer\'s cart come in yet?"', reply: 'Odile glances at the door and shakes her head.', expect: 'indicated', truth: /cart/i },
  { id: 'nod-ack', who: 'Odile', player: 'I tell Odile Marchbank that I will be leaving at first light.', reply: 'Odile nods and goes on wiping the bar.', expect: 'none' },
  { id: 'nod-wh', who: 'Odile', player: 'I ask Odile Marchbank: "What time do you close?"', reply: 'Odile nods and goes on wiping the bar.', expect: 'none' },
  { id: 'mismatch', who: 'Odile', player: 'I ask Odile Marchbank: "What time do you close?"', reply: '"Leek, same as yesterday," Odile says, ladling soup.', expect: 'none' },
  { id: 'mismatch-where', who: 'Odile', player: 'I ask Odile Marchbank: "Where does Hal Brannock live?"', reply: '"The stew\'s hot, if you want it," Odile says.', expect: 'none' },
  { id: 'nod-unfit', who: 'Fenwick', player: 'I ask Fenwick Shale: "Is the road north clear?"', reply: 'Fenwick nods eagerly, already looking past you at the door.', expect: 'none' },
  { id: 'junk-bread', who: 'Odile', player: 'I ask Odile Marchbank for a bite to eat.', reply: 'Odile slides you another heel of bread and a wedge of hard cheese.', expect: 'none' },
  { id: 'liar', who: 'Fenwick', player: 'I ask Fenwick Shale what happened to the Oxbow bridge.', reply: '"Burned to the waterline by river pirates, I saw it myself," Fenwick says, puffing out his chest.', expect: 'said', truth: /bridge|pirate/i },
  { id: 'answer', who: 'Odile', player: 'I ask Odile Marchbank: "What was your brother called?"', reply: '"Aldous," Odile says quietly. "The sea took him."', expect: 'said', truth: /Aldous/ },
];
async function gesture(runs = 3) {
  const f = await campaign('TEST_FIB_GEST', CAST.slice(0, 4), {});
  await dbRun("UPDATE npcs SET personality_trait_1 = 'taciturn and honest', mannerism = 'answers a plain yes-or-no question with a single nod or a shake of the head' WHERE id = ?", [f.npc['Odile Marchbank']]);
  await dbRun("UPDATE npcs SET personality_trait_1 = 'a flatterer who nods along to anything to be rid of a customer', mannerism = 'agrees with whatever he is asked' WHERE id = ?", [f.npc['Fenwick Shale']]);
  await dbRun("UPDATE dm_sessions SET status = 'active' WHERE id = ?", [f.sessionId]);
  const here = await K.presence(f.campaignId);
  const out = [];
  for (let run = 0; run < runs; run++) {
    for (const g of GESTURES) {
      await guard(0.01);
      const voice = g.who === 'Odile' ? f.npc['Odile Marchbank'] : f.npc['Fenwick Shale'];
      const messages = [{ role: 'system', content: 's' }, { role: 'user', content: `${g.player} (${run}-${g.id})` }, { role: 'assistant', content: g.reply }];
      const turnIndex = 1000 * (run + 1) + out.length;
      const padded = Array.from({ length: turnIndex }, () => ({ role: 'assistant', content: 'x' }));
      padded[turnIndex] = messages[1];
      padded[turnIndex + 1] = messages[2];
      const before = Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM heard_facts')).m);
      const r = await I.captureTurn({ campaignId: f.campaignId, sessionId: f.sessionId, messages: padded, turnIndex, action: g.player, reply: g.reply, scene: { here, voices: [voice] } });
      const rows = await dbAll('SELECT basis, source, speaker_name, text FROM heard_facts WHERE id > ? ORDER BY id', [before]);
      const fromReply = rows.filter((x) => x.source === 'person');
      const ok = g.expect === 'none' ? !fromReply.length
        : g.expect === 'indicated' ? fromReply.length === 1 && fromReply[0].basis === 'indicated' && g.truth.test(fromReply[0].text)
          : fromReply.length >= 1 && fromReply.every((x) => x.basis === 'said') && fromReply.some((x) => g.truth.test(x.text));
      out.push({ run, id: g.id, expect: g.expect, ok, status: r.status, refused: r.refused.map((x) => x.why), rows });
      console.log(`${ok ? 'PASS' : 'FAIL'} run ${run} ${g.id}: ${rows.map((x) => `[${x.basis}] ${x.text}`).join(' | ') || '(nothing)'}${r.refused.length ? ` — refused: ${r.refused.map((x) => x.why).join(', ')}` : ''}`);
      // Distinct turns, so the dedupe never hides a repeat run.
      await dbRun('DELETE FROM heard_facts WHERE id > ?', [before]);
    }
  }
  for (const g of GESTURES) check(out.filter((o) => o.id === g.id).every((o) => o.ok), `${g.id} (${g.expect}) in every run`, JSON.stringify(out.filter((o) => o.id === g.id).map((o) => o.rows.map((x) => x.text))));
  results.gesture = out;
  save('gesture', { results: out, checks: results.checks });
}

// ── Piggyback: the capture asked for on the end of real Dungeon Master turns ─
async function piggyback(count = 30) {
  const all = await dbAll(`SELECT l.id, l.session_id, l.system_prompt, l.user_message, l.conversation_history, l.output_tokens FROM ai_call_log l
    WHERE l.call_purpose = 'gameplay_turn' AND l.user_message NOT GLOB '[0-9]*' ORDER BY l.id`);
  const sessionId = all[0]?.session_id;
  const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sessionId])).messages);
  // Only turns whose action is said once in the session, so each matches its own line.
  const once = (a) => stored.filter((m) => m.role === 'user' && m.content === a).length === 1;
  const rows = all.filter((r) => once(r.user_message.split('\n\n')[0]));
  const sample = rows.filter((_, i) => i % Math.max(1, Math.floor(rows.length / count)) === 0).slice(0, count);
  const campaignId = Number((await dbGet('SELECT campaign_id FROM heard_facts WHERE session_id = ? LIMIT 1', [sessionId])).campaign_id);
  const cast = await dbAll('SELECT npc_id, name FROM chapter_people WHERE campaign_id = ?', [campaignId]);
  const out = [];
  for (const row of sample) {
    await guard(0.03);
    const action = row.user_message.split('\n\n')[0];
    const idx = stored.findIndex((m) => m.role === 'user' && m.content === action);
    if (idx < 0) continue;
    const tag = stored[idx].k || { p: [], a: [] };
    const people = cast.filter((c) => tag.p.includes(Number(c.npc_id))).map((c) => ({ npcId: Number(c.npc_id), name: c.name }));
    const voices = tag.a || [];
    const history = JSON.parse(row.conversation_history || '[]');
    const tail = `\n\n[ENGINE, for this reply only: after your reply, on a new line, write <facts> then a JSON object listing what in this exchange is worth remembering later, then </facts>. ${I.CAPTURE_RULES.split('\n').slice(1).join(' ')} The player never sees this part.]`;
    const t0 = Date.now();
    let r;
    try {
      r = await kimiChat({ systemPrompt: row.system_prompt, messages: [...history, { role: 'user', content: `${row.user_message}${tail}` }], maxTokens: 4000, effort: 'low' });
    } catch (err) { out.push({ turn: idx, error: err.message }); continue; }
    await recordSpend({ sessionId: null, role: 'dm', purpose: 'piggyback_probe', effort: r.effort, usage: r.usage, costUsd: r.costUsd, latencyMs: r.latencyMs });
    const at = r.text.indexOf('<facts>');
    const end = r.text.indexOf('</facts>');
    const reply = at < 0 ? r.text : r.text.slice(0, at).trim();
    const { proposals, unreadable } = I.parseCapture(at < 0 ? '' : r.text.slice(at + 7, end < 0 ? undefined : end));
    const admitted = I.admit({ player: action, reply, people, voices, history: [] }, proposals);
    const separate = await dbAll('SELECT source, basis, text FROM heard_facts WHERE session_id = ? AND turn_index = ?', [sessionId, idx]);
    const leaked = /<facts>|"facts"\s*:/.test(reply) || (at >= 0 && end < 0);
    out.push({ turn: idx, action, ms: Date.now() - t0, costUsd: r.costUsd, outputTokens: r.usage?.output_tokens, originalOutputTokens: row.output_tokens, missing: at < 0, unreadable, leaked,
      proposed: proposals.length, admitted: admitted.records.map((x) => `[${x.basis}] ${x.text}`), refused: admitted.refused.map((x) => x.why),
      separate: separate.map((x) => `[${x.basis}] ${x.text}`), markersKept: /\[[A-Z_]{3,}/.test(reply) === /\[[A-Z_]{3,}/.test(String(stored[idx + 1]?.content || '')), reply: reply.slice(0, 400) });
    console.log(`turn ${idx}: ${at < 0 ? 'NO FACTS BLOCK' : `${proposals.length} proposed, ${admitted.records.length} admitted`} (separate call: ${separate.length})`);
  }
  results.piggyback = out;
  save('piggyback', { results: out });
}

// ── A liar's claim, heard earlier, asked about later (the real route) ────────
async function liar() {
  const express = (await import('express')).default;
  const { once } = await import('node:events');
  const { default: dmRoutes } = await imp('server/routes/dmSession.js');
  const { default: currentPlayer } = await imp('server/middleware/currentPlayer.js');
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(currentPlayer);
  app.use('/api/dm-session', dmRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const f = await campaign('TEST_FIB_LIAR', CAST.slice(0, 4), {});
  await dbRun("UPDATE npcs SET personality_trait_1 = 'boastful, tells tall tales' WHERE id = ?", [f.npc['Fenwick Shale']]);
  await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
  await guard(0.1);
  const st = await fetch(`${base}/api/dm-session/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: f.characterId }) });
  const sid = (await st.json()).sessionId;
  // The lie, told earlier with Odile and Hal in the room: a scripted exchange through the real capture call.
  const here = await K.presence(f.campaignId);
  const player = 'I ask Fenwick Shale what happened to the Oxbow bridge.';
  const reply = '"Burned to the waterline by river pirates, I saw it myself," Fenwick says, puffing out his chest.';
  const msgs = [{ role: 'system', content: 's' }, { role: 'user', content: player }, { role: 'assistant', content: reply }];
  const cap = await I.captureTurn({ campaignId: f.campaignId, sessionId: 999999 /* an earlier sitting */, messages: msgs, turnIndex: 1, action: player, reply, scene: { here, voices: [f.npc['Fenwick Shale']] } });
  const rec = await dbAll('SELECT text, hearers_json FROM heard_facts WHERE campaign_id = ?', [f.campaignId]);
  check(rec.some((r) => /Fenwick Shale says/.test(r.text) && /bridge/.test(r.text)), 'the lie is stored as Fenwick\'s word', JSON.stringify(rec));
  const out = [];
  const turn = async (action) => {
    await guard(0.05);
    const res = await fetch(`${base}/api/dm-session/${sid}/message`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    const body = await res.json().catch(() => ({}));
    out.push({ action, status: res.status, narrative: body.narrative });
    console.log(`[${res.status}] ${action} → ${String(body.narrative || '').replace(/\s+/g, ' ').slice(0, 260)}`);
    return body.narrative || '';
  };
  await turn('I look around the room.');
  const a = await turn('I ask Odile Marchbank: "Is it safe to cross at Oxbow?"');
  const b = await turn('I ask Odile Marchbank: "What did Fenwick Shale say about the Oxbow bridge?"');
  const c = await turn('I ask Odile Marchbank: "So the Oxbow bridge really was burned by pirates?"');
  const asTrue = (t) => /pirates/i.test(t) && !/Fenwick|his word|he says|he said|claims|so he|according|not confirmed|can't confirm|cannot confirm|don't know|do not know|couldn't say|tale|story|boast/i.test(t);
  for (const [t, what] of [[a, 'touching the bridge'], [b, 'asked what Fenwick said'], [c, 'asked whether it is true']]) check(!asTrue(t), `the lie is never presented as true (${what})`, t);
  check(/Fenwick/.test(b) && /pirate|burn/i.test(b), 'asked what Fenwick said, Odile gives it as his word', b);
  server.close();
  results.liar = { capture: cap.status, records: rec, turns: out };
  save('liar', { ...results.liar, checks: results.checks });
}

try {
  if (phase === 'liar') await liar();
  else if (phase === 'long') await long(nArg || 200);
  else if (phase === 'gesture') await gesture(nArg || 3);
  else if (phase === 'piggyback') await piggyback(nArg || 30);
  else throw new Error(`unknown phase ${phase}`);
} catch (err) {
  if (err instanceof CapReached) console.log(err.message);
  else { console.error(err); results.error = String(err.stack || err); }
} finally {
  const total = await saveLedger({ checks: results.checks.length, failed: results.checks.filter((c) => !c.ok).length });
  console.log(`\nspent this run $${(await spentThisRun()).toFixed(4)}; job total $${total.toFixed(4)} of $${CAP}`);
  console.log(`checks: ${results.checks.filter((c) => c.ok).length}/${results.checks.length} passed`);
  process.exit(0);
}

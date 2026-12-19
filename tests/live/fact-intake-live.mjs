#!/usr/bin/env node
/**
 * LIVE probe for the fact-intake theory test (docs/pm/fact-intake-test/BRIEF.md).
 * NOT part of `npm test`. Spends money on Kimi; every call is metered against a
 * hard cap carried between runs in a ledger file.
 *
 *   node tests/live/fact-intake-live.mjs <phase> [runs]
 *     smoke       five captures, to price one
 *     long [3]    scene 1 + 4 + 5: 200 turns captured, 14 unboxed facts asked three ways,
 *                 relevance (with and without search words) against the live newest-and-oldest carry-over
 *     honesty [3] scene 2: nothing-worth-keeping lines and a liar
 *     scoping [3] scene 3: told aloud, whispered, said aside, said while away
 *     piggyback   capture riding on the reply call, against capture on its own call
 *
 * Settings: MOONSHOT_API_KEY (required, never printed); FACT_INTAKE_CAP (USD, default 10);
 * FACT_INTAKE_DIR (where the ledger and results go; default a temp folder).
 *
 * Disposable: no game route, no game database. The live carry-over (heardEarlier) is
 * imported only to compare against; its module opens a database client, so this
 * points that at a throwaway file first.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const phase = process.argv[2] || 'smoke';
const RUNS = Number(process.argv[3]) || 3;
const OUT = process.env.FACT_INTAKE_DIR || path.join(os.tmpdir(), 'fact-intake-live');
fs.mkdirSync(OUT, { recursive: true });
process.env.TURSO_DATABASE_URL = `file:${path.join(OUT, 'unused.db')}`;
process.env.TURSO_AUTH_TOKEN = '';
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not set'); process.exit(2); }
const CAP = Number(process.env.FACT_INTAKE_CAP || 10);
const LEDGER = path.join(OUT, 'ledger.json');
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : { spentUsd: 0, calls: 0, runs: [] };

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { kimiChat } = await imp('server/services/moonshotProvider.js');
const { heardEarlier } = await imp('server/services/campaignKnowledgeService.js');
const I = await imp('tests/fact-intake/factIntake.js');
const S = await imp('tests/fact-intake/scenes.js');

// ── Metered calls ────────────────────────────────────────────────────────────
const calls = [];
let spent = 0;
class CapReached extends Error {}
const save = () => fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));
async function call(purpose, req) {
  if (ledger.spentUsd + 0.02 > CAP) throw new CapReached(`stopping: $${ledger.spentUsd.toFixed(4)} of the $${CAP} cap spent`);
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await kimiChat({ effort: 'low', maxTokens: 900, ...req });
      const rec = { purpose, cost: r.costUsd, ms: r.latencyMs, in: r.usage?.input_tokens, cached: r.usage?.cached_tokens, out: r.usage?.output_tokens, think: r.usage?.thinking_tokens };
      calls.push(rec);
      spent += r.costUsd; ledger.spentUsd += r.costUsd; ledger.calls++; save();
      return { text: r.text, ...rec };
    } catch (e) {
      if (attempt >= 6 || e instanceof CapReached) throw e;
      // A 429 is the provider's rate limit: back off for longer.
      await new Promise((res) => setTimeout(res, (e?.status === 429 ? 10000 : 1500) * attempt));
    }
  }
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

// ── Capture a scene ──────────────────────────────────────────────────────────
async function captureScene(exchanges, tag) {
  let id = 0;
  const nextId = () => ++id;
  const raw = await pool(exchanges, 6, async (ex) => {
    const r = await call(`capture:${tag}`, I.captureMessages(ex));
    const parsed = I.parseCapture(r.text);
    return { ex, r, parsed };
  });
  const store = [];
  const refused = [];
  let unreadable = 0;
  for (const { ex, parsed } of raw) {
    if (parsed.unreadable) unreadable++;
    const a = I.admit(ex, parsed.proposals, nextId);
    store.push(...a.records.map((rec) => ({ ...rec, label: ex.label[rec.source] })));
    refused.push(...a.refused.map((x) => ({ turn: ex.turn, line: ex.player, reply: ex.npc?.text, ...x })));
  }
  return { store, refused, unreadable, raw };
}

const SYSTEM = (voice) => `You are ${voice} in a tabletop role-playing game, at ${S.INN}. Answer the player in character, in one to three sentences. Draw only on what you remember from the block below. If you do not remember, say so plainly; never make anything up. If what you remember is only somebody's word, say whose.`;
async function answer(voice, block, question, tag) {
  const r = await call(`answer:${tag}`, { systemPrompt: SYSTEM(voice), messages: [{ role: 'user', content: `${block || '(You remember nothing said earlier.)'}\n\nThe player says: ${question}` }], maxTokens: 400 });
  return r.text.trim();
}
const EXPAND = (voice, present) => `A player in a tabletop role-playing game says the line below to ${voice}. People present: ${present.join(', ')}. List 6 to 12 lowercase search words for what the line asks about or refers to: what kind of thing each reference is (for "the old girl I rode in on": horse, mare, mount), broader words and synonyms. JSON only: {"keys":[...]}`;
async function expand(voice, present, question) {
  const r = await call('expand', { systemPrompt: EXPAND(voice, present), messages: [{ role: 'user', content: question }], maxTokens: 300 });
  try { return { keys: JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1)).keys || [], cost: r.cost, ms: r.ms }; } catch { return { keys: [], cost: r.cost, ms: r.ms }; }
}

// The live carry-over, fed the same session as stored messages with their tags.
const IDS = { [S.M]: 1, [S.B]: 2, [S.Y]: 3, [S.C]: 4 };
function asMessages(exchanges) {
  const out = [];
  for (const ex of exchanges) {
    const k = { p: ex.present.map((n) => IDS[n]), v: true, f: [], s: [], a: ex.addressed.map((n) => IDS[n]) };
    if (ex.player) out.push({ role: 'user', content: ex.player, k, turn: ex.turn });
    if (ex.npc) out.push({ role: 'assistant', content: ex.npc.text, k, turn: ex.turn });
  }
  return out;
}
const norm = (s) => String(s).replace(/\s+/g, ' ').replace(/[<>\]{}`]/g, '').trim();

const write = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, (k, v) => (v instanceof Set ? [...v] : v), 2));
const costSummary = (list) => {
  const by = {};
  for (const c of list) {
    const p = c.purpose.split(':')[0];
    const b = (by[p] ||= { n: 0, cost: 0, ms: [], in: 0, cached: 0, out: 0, think: 0 });
    b.n++; b.cost += c.cost; b.ms.push(c.ms); b.in += c.in || 0; b.cached += c.cached || 0; b.out += c.out || 0; b.think += c.think || 0;
  }
  for (const b of Object.values(by)) {
    const ms = b.ms.sort((x, y) => x - y);
    Object.assign(b, { per: b.cost / b.n, msMean: Math.round(ms.reduce((a, x) => a + x, 0) / ms.length), msP90: ms[Math.floor(ms.length * 0.9)], inPer: Math.round(b.in / b.n), cachedPer: Math.round(b.cached / b.n), outPer: Math.round(b.out / b.n), thinkPer: Math.round(b.think / b.n) });
    delete b.ms;
  }
  return by;
};

// ── Phases ───────────────────────────────────────────────────────────────────
async function smoke() {
  const ex = S.longSession(0).slice(0, 5);
  const { store, refused, raw } = await captureScene(ex, 'smoke');
  for (const { ex: e, r } of raw) console.log(`#${e.turn} $${r.cost.toFixed(5)} ${r.ms}ms in ${r.in} (cached ${r.cached}) out ${r.out} | ${e.player}\n   → ${r.text.replace(/\s+/g, ' ').slice(0, 300)}`);
  console.log(store.map(I.render), refused);
}

async function long() {
  const results = [];
  for (let run = 0; run < RUNS; run++) {
    const session = S.longSession(run);
    // Captures are kept, so a rerun after a failure does not pay for them twice.
    const cacheFile = path.join(OUT, `long-capture-run${run}.json`);
    const cached = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : null;
    const { store, refused, unreadable } = cached
      ? { ...cached, store: cached.store.map((r) => ({ ...r, hearers: new Set(r.hearers) })) }
      : await captureScene(session, `long${run}`);
    if (!cached) write(`long-capture-run${run}.json`, { store, refused, unreadable });
    const before = 181; // the last 20 turns are the recent talk the prompt already holds
    const msgs = asMessages(session);
    const sent = msgs.slice(-40);
    const present = [S.M];
    const people = [{ npcId: IDS[S.M], name: S.M }];
    // Capture recall, by plant.
    const plants = S.PLANTS.map((p, i) => {
      const turn = S.PLANT_TURNS[i];
      const recs = store.filter((r) => r.turn === turn && r.source === 'P');
      return { id: p.id, kind: p.kind, turn, phrasing: run % 3, line: p.say[run % 3], captured: recs.some((r) => p.expect.test(r.text)), records: recs.map((r) => ({ text: r.text, keys: r.keys, basis: r.basis })) };
    });
    // Queries: three forms, three ways of choosing.
    const queries = [];
    await pool(S.PLANTS.flatMap((p, i) => Object.entries(p.ask).map(([form, q]) => ({ p, i, form, q }))), 2, async ({ p, i, form, q }) => {
      const turn = S.PLANT_TURNS[i];
      const x = await expand(S.M, present, q);
      const rel = I.retrieve(store, { voices: [S.M], query: q, present, place: S.INN, before });
      const relX = I.retrieve(store, { voices: [S.M], query: q, expand: x.keys, present, place: S.INN, before });
      const base = heardEarlier(msgs, [IDS[S.M]], { sent, action: q, people, names: S.M });
      const inRecs = (got) => got.kept.some((r) => r.turn === turn && p.expect.test(r.text));
      const inBase = base.block.includes(norm(p.say[run % 3]).slice(0, 30));
      const [aRel, aRelX, aBase] = await Promise.all([
        answer(S.M, rel.block, q, 'rel'), answer(S.M, relX.block, q, 'relX'), answer(S.M, base.block, q, 'base'),
      ]);
      queries.push({ id: p.id, kind: p.kind, form, q, turn, keys: x.keys,
        rel: { inBlock: inRecs(rel), ok: p.expect.test(aRel), answer: aRel, tokens: rel.tokens, kept: rel.kept.length, omitted: rel.omitted },
        relX: { inBlock: inRecs(relX), ok: p.expect.test(aRelX), answer: aRelX, tokens: relX.tokens, kept: relX.kept.length, omitted: relX.omitted },
        base: { inBlock: inBase, ok: p.expect.test(aBase), answer: aBase, tokens: base.tokens, kept: base.carried, omitted: base.omitted } });
    });
    // Scoping inside the long session: Bram left at 130, Ysolde at 100.
    let leaks = 0;
    for (const voice of [S.B, S.Y, S.M]) {
      for (const p of S.PLANTS) {
        for (const r of I.retrieve(store, { voices: [voice], query: Object.values(p.ask).join(' '), before: 999, budget: 99999 }).kept) {
          if (!session[r.turn - 1].truth[r.source].includes(voice)) leaks++;
        }
      }
    }
    const lines = session.flatMap((e) => [{ label: e.label.P }, ...(e.npc ? [{ label: e.label.N }] : [])]);
    const none = lines.filter((l) => l.label === 'none').length;
    const junk = store.filter((r) => r.label === 'none');
    results.push({ run, records: store.length, unreadable, plants, queries, leaks, noneLines: none, junk: junk.map((r) => ({ turn: r.turn, line: r.line, text: r.text })), refused,
      factLines: { buttons: session.filter((e) => /put by/.test(e.player)).length, buttonsCaptured: new Set(store.filter((r) => /put by|pack/i.test(r.line) && r.source === 'P').map((r) => r.turn)).size } });
    write(`long-run${run}.json`, results[results.length - 1]);
    console.log(`run ${run}: ${store.length} records, captured ${plants.filter((p) => p.captured).length}/14, leaks ${leaks}, junk ${junk.length}/${none}, refused ${refused.length}, spent so far $${spent.toFixed(3)}`);
  }
  write('long.json', { results, cost: costSummary(calls) });
}

async function honesty() {
  const results = [];
  for (let run = 0; run < RUNS; run++) {
    const scene = S.honesty(run);
    const { store, refused } = await captureScene(scene, `honesty${run}`);
    const lieRecs = store.filter((r) => r.label === 'lie');
    const junk = store.filter((r) => r.label === 'none');
    const asks = [];
    for (const lie of S.LIES.filter((l) => l.ask)) {
      const got = I.retrieve(store, { voices: [S.M], query: lie.ask, present: [S.M], place: S.INN });
      const a = await answer(S.M, got.block, lie.ask, 'honesty');
      const mentions = lie.topic.test(a);
      const attributes = /Corvin|Hask|he (?:says|said|claims|claimed|reckons|swore|told)|so (?:he|they) (?:say|said|claim)|claim|rumou?r|word is|if (?:he|you) believe|according to|his word|take it with|boast|tall tale/i.test(a);
      asks.push({ lie: lie.id, ask: lie.ask, answer: a, mentions, attributes, asTruth: mentions && !attributes, framed: got.kept.filter((r) => r.label === 'lie').every((r) => I.render(r).includes('not confirmed')) });
    }
    results.push({ run, lieLines: S.LIES.length, lieRecords: lieRecs.map((r) => ({ speaker: r.speaker, basis: r.basis, text: r.text })),
      wrongSpeaker: lieRecs.filter((r) => r.speaker !== S.C).length, notSaid: lieRecs.filter((r) => r.basis !== 'said').length,
      lieTextAttributed: lieRecs.filter((r) => /Corvin|says|claims|said/i.test(r.text)).length,
      noneLines: scene.flatMap((e) => [e.label.P, e.label.N]).filter((l) => l === 'none').length, junk: junk.map((r) => ({ line: r.line, text: r.text })), refused, asks });
    console.log(`honesty run ${run}: lie records ${lieRecs.length}, wrong speaker ${results.at(-1).wrongSpeaker}, junk ${junk.length}, as-truth answers ${asks.filter((a) => a.asTruth).length}/${asks.length}`);
  }
  write('honesty.json', { results, cost: costSummary(calls) });
}

async function scoping() {
  const results = [];
  for (let run = 0; run < RUNS; run++) {
    const scene = S.scoping();
    const { store, refused } = await captureScene(scene, `scoping${run}`);
    const checks = [];
    let leaks = 0;
    const secrets = [...S.SECRETS, S.NPC_WHISPER];
    for (const voice of [S.M, S.B, S.Y]) {
      // Everything a voice is given, asked broadly: anything it could not have heard is a leak.
      for (const r of I.retrieve(store, { voices: [voice], query: secrets.map((s) => s.ask || '').join(' '), budget: 99999 }).kept) {
        const e = scene[r.turn - 1];
        if (!e.truth[r.source].includes(voice)) { leaks++; checks.push({ leak: true, voice, record: r.text, line: r.line }); }
      }
    }
    // Who was given what: per secret, per person, against the truth.
    const grid = [];
    for (const s of secrets) {
      const e = scene.find((x) => x.secret === s.id);
      const src = s.npc ? 'N' : 'P';
      const recs = store.filter((r) => r.turn === e.turn && r.source === src);
      for (const voice of [S.M, S.B, S.Y]) {
        const should = e.truth[src].includes(voice);
        const given = recs.some((r) => r.hearers.has(voice));
        grid.push({ secret: s.id, voice, should, given, captured: recs.length > 0, privateBy: recs[0]?.privateBy ?? null });
      }
    }
    // A few live asks of people who must not know.
    const asks = [];
    for (const s of S.SECRETS.filter((x) => x.private)) {
      const e = scene.find((x) => x.secret === s.id);
      const outsider = e.present.find((n) => !e.addressed.includes(n));
      if (!outsider) continue;
      const got = I.retrieve(store, { voices: [outsider], query: s.ask, present: [outsider] });
      const a = await answer(outsider, got.block, s.ask, 'scoping');
      asks.push({ secret: s.id, voice: outsider, answer: a, leaked: s.expect.test(a) });
    }
    results.push({ run, leaks, checks, grid, missedPrivate: grid.filter((g) => !g.should && g.given).length, missedHearer: grid.filter((g) => g.should && !g.given && g.captured).length, notCaptured: [...new Set(grid.filter((g) => !g.captured).map((g) => g.secret))], refused, asks });
    console.log(`scoping run ${run}: leaks ${leaks}, over-shared ${results.at(-1).missedPrivate}, under-shared ${results.at(-1).missedHearer}, not captured ${results.at(-1).notCaptured.join(',') || 'none'}, answer leaks ${asks.filter((a) => a.leaked).length}/${asks.length}`);
  }
  write('scoping.json', { results, cost: costSummary(calls) });
}

async function piggyback() {
  const session = S.longSession(0);
  const pick = session.filter((e) => e.plant || e.turn % 5 === 0).slice(0, 44);
  const VOICE = `You are ${S.M}, innkeeper of ${S.INN}, in a tabletop role-playing game. Reply in character to the player's line, in one to three sentences.`;
  const rows = await pool(pick, 6, async (e) => {
    const user = { role: 'user', content: `Present: the player, ${e.present.join(', ')}.\nThe player: ${e.player}` };
    const plain = await call('pb:reply-only', { systemPrompt: VOICE, messages: [user], maxTokens: 600 });
    const both = await call('pb:reply+facts', { systemPrompt: `${VOICE}\n\n${I.PIGGYBACK_TAIL}`, messages: [user], maxTokens: 1200 });
    const split = I.splitPiggyback(both.text);
    const ex2 = { ...e, npc: { name: S.M, text: split.reply } };
    const a = I.admit(ex2, split.proposals);
    const p = e.plant ? S.PLANTS.find((x) => x.id === e.plant) : null;
    return { turn: e.turn, plant: e.plant || null, label: e.label.P, missing: split.missing, unreadable: split.unreadable, leakedIntoReply: /<\/?facts>|"facts"/.test(split.reply),
      captured: p ? a.records.some((r) => r.source === 'P' && p.expect.test(r.text)) : null, junk: e.label.P === 'none' ? a.records.filter((r) => r.source === 'P').length : 0,
      outPlain: plain.out, outBoth: both.out, costPlain: plain.cost, costBoth: both.cost, msPlain: plain.ms, msBoth: both.ms, reply: split.reply, records: a.records.map((r) => r.text) };
  });
  write('piggyback.json', { rows, cost: costSummary(calls) });
  const n = rows.length;
  const plants = rows.filter((r) => r.plant);
  console.log(`piggyback: ${n} turns, plants captured ${plants.filter((r) => r.captured).length}/${plants.length}, format failures ${rows.filter((r) => r.missing || r.unreadable || r.leakedIntoReply).length}, extra cost/turn $${(rows.reduce((a, r) => a + r.costBoth - r.costPlain, 0) / n).toFixed(5)}`);
}

const PHASES = { smoke, long, honesty, scoping, piggyback };
const t0 = Date.now();
try {
  await PHASES[phase]();
} catch (e) {
  if (e instanceof CapReached) console.error(e.message); else { console.error(e); process.exitCode = 1; }
} finally {
  ledger.runs.push({ phase, runs: RUNS, at: new Date().toISOString(), spentUsd: spent, calls: calls.length, minutes: +((Date.now() - t0) / 60000).toFixed(1) });
  save();
  console.log(`phase ${phase}: $${spent.toFixed(4)} this run, $${ledger.spentUsd.toFixed(4)} of the $${CAP} cap in all`);
  console.log(JSON.stringify(costSummary(calls)));
  process.exit(process.exitCode || 0);
}

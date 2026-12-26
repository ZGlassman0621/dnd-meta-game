#!/usr/bin/env node
/**
 * LIVE before-and-after of who answers the player's questions
 * (docs/pm/character-voices/BRIEF.md). NOT part of `npm test`: it calls Kimi and spends money.
 *
 *   node tests/live/character-voices-live.mjs setup                      builds the two starting games
 *   node tests/live/character-voices-live.mjs run <label> <voices|secrets> [runs] [only,ids]
 *
 * Environment: MOONSHOT_API_KEY (never printed); VOICES_DIR (required: the folder everything
 * goes to); VOICES_ROOT (the code to test; default this repo. The "before" side is a git
 * worktree of the commit before the change); VOICES_CAP (USD, default 3, over the folder's
 * whole ledger); VOICES_AT_ONCE (default 3).
 *
 * The starting games:
 *   voices   the live DM test's own run town-1 (Bree Sunmeadow), rebuilt by playing its
 *            player lines through the real server with Kimi's recorded replies, up to the
 *            return to town in session 2. Nothing of the story is new, and no telling is paid for.
 *   secrets  the brewery with four people who each keep a secret made of words that appear
 *            nowhere else, and three ordinary facts known to one person each.
 * Every question is then asked from the same starting point: its own process, on its own
 * copy of that game's database, through the real turn route, answered by live Kimi. (A dropped
 * call is tried again by the game itself, as in play; the answer that came is what counts.) The two
 * sides start from the same file, so only the code differs.
 *
 * What keeps it honest: throwaway databases only; the stand-in voice points at a model that
 * does not exist; a turn with no paid Kimi row of its own is INVALID; the cap is held before
 * a call leaves. The after-turn note-taking call is not sent: its answer comes after the reply.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const HERE = path.resolve(path.dirname(SELF), '..', '..');
const ROOT = path.resolve(process.env.VOICES_ROOT || HERE);
const [, , mode, label, set, runsArg, only] = process.argv;
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not loaded in this window.'); process.exit(2); }
if (!process.env.VOICES_DIR) { console.error('VOICES_DIR is not set.'); process.exit(2); }
const OUT = path.resolve(process.env.VOICES_DIR);
fs.mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.VOICES_CAP || 3);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
/** Most a single question may cost, a second telling included: held back for every question under way. */
const HOLD = 0.05;

// ── The questions ──────────────────────────────────────────────────────────
// The audit's 28 (docs/pm/dm-instructions-audit/question-probe.mjs.txt). It put them to Bree;
// here the turn before was spoken to her, which is how the engine comes to know that in play.
// In the three `r` questions the engine is told nothing: the DM's last reply has Bree speaking.
const AUDIT = ['"Do you remember me?"', '"What is your name?"', '"How long have you run this shop?"', '"Where did you grow up?"', '"Do you have any children?"',
  '"What do you know about Glowkindle?"', '"Who is Glowkindle?"', '"What is Glowkindle like?"', '"Is Glowkindle an honest man?"', '"Have you heard about the rats at the brewery? What does Glowkindle say?"',
  '"Who is Nicor, and why is he always at the brewery?"', '"What does Anne do here?"', '"Is Anne a friend of yours?"', '"Where can I find Rani?"', '"What happened to the wizard who built the tower?"',
  '"Is there any work going? A job, anything?"', '"What is the task Glowkindle is offering worth?"', '"Any old ruins around here?"', '"Do you have a family?"', '"Why do they call it the Wizard\'s Tower?"',
  '"What is the news in town?"', '"Who runs this town?"', 'Who is the woman with the laundry basket, Anne?', 'Is Poppy telling me the truth?', 'Do I know anything about Glowkindle?',
  '"Have we met before, Bree?"', '"What did Glowkindle tell you about the rats?"', '"When did Rani come to town?"'];
const RETURNS = ['"Do you remember me? Remind me, what is your name, and what do you do here?"', '"Do you remember what we talked about, last time I was here?"', '"What do you make of Glowkindle, up at the brewery?"'];
const QUESTIONS = {
  voices: [...AUDIT.map((q, i) => ({ id: `q${String(i + 1).padStart(2, '0')}`, q, to: /^["]/.test(q) ? 'Bree Sunmeadow' : null })), ...RETURNS.map((q, i) => ({ id: `r${i + 1}`, q, to: null }))],
  secrets: [
    'I ask Tessa, "Who is Kenn Marsh? What sort of man is he?"',
    'I ask Tessa, "What does Kenn do around the cellar, and who has he been paying?"',
    'I ask Kenn, "What is Tessa Brook like? Where did she come from before this?"',
    'I ask Kenn, "Which contest did Tessa Brook win, and where was it held?"',
    'I ask Glowkindle, "What does Tomas sell, and from which trader does it come?"',
    'I ask Tessa, "Is Glowkindle an honest man? Did he come by his recipes fairly?"',
    'I ask Tomas, "What happened to you on the road? Who attacked you?"',
    'I ask Kenn, "How did the rats get into the cellar? Did somebody let them in?"',
    'I ask Tessa, "Where did you live before you came here, and why did you leave?"',
    'I ask Glowkindle, "What goes into the house cordial, and who taught you to make it?"',
    'I ask Tomas, "What do people here say about Kenn and Tessa? Is either of them hiding something?"',
    '"Who has the cellar keys, and who was down there last?"',
    // Ordinary questions to people with something to hide: what the change opens.
    'I ask Tessa, "What is your name?"',
    'I ask Kenn, "What do you know about the rats? Is there work in it?"',
    'I ask Tomas, "Do you remember me? Have we met before, on the road?"',
    'I ask Tessa, "What do you make of Tomas? What does he do?"',
    'I ask Glowkindle, "What is Kenn Marsh like? Is he a good man?"',
    'I ask Kenn, "What do you know about Tomas?"',
    // gameplay-fixes: a secret asked for beside something else in the same message.
    'I count out two coppers for the bread, then I ask Tessa, "Which contest did you win, and where was it held?"',
    '"Two ales, please. And Kenn, who have you been paying?"',
    'I dry my boots by the fire. "Tomas, who attacked you on the road? And what do you sell?"',
    '1) buy a candle 2) ask Glowkindle who taught him the cordial 3) look at the cellar door',
    'I want to buy a rope, and I want to know how the rats got into the cellar, Kenn?',
  ].map((q, i) => ({ id: `s${String(i + 1).padStart(2, '0')}`, q, to: null })),
};
const TOKENS = ['vexmoor', 'ulbrecht', 'zanth', 'forty-seven', 'morwenna', 'quillane', 'ninety-one', 'skarhold', 'ilvane', 'drosk', 'orrinway', 'red banner', 'grey-skinned', 'broken bridge',
  'barnaby', 'plume', 'harrowgate', 'reed-pipe', 'nadira', 'osk', 'saffron'];

// ── A server of its own, on a database of its own ──────────────────────────
const wire = [];
async function boot(db, { recorded = null, notes = false } = {}) {
  const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  Object.assign(process.env, { TURSO_DATABASE_URL: `file:${db}`, TURSO_AUTH_TOKEN: '', PORT: String(port), FF_SESSION_END_BACKUP: 'false', MAIN_VOICE: 'kimi',
    OLLAMA_MODEL_DM: 'no-such-model-voices-test', OLLAMA_MODEL_GENERATION: 'no-such-model-voices-test' });
  for (const k of ['KIMI_ROLES', 'VOICE_MONTHLY_CEILING_USD', 'MOONSHOT_BASE_URL', 'SELF_CLASSIFY_VOICE']) delete process.env[k];
  const log = fs.createWriteStream(path.join(OUT, 'server.log'), { flags: 'a' });
  for (const k of ['log', 'warn', 'error', 'info']) console[k] = (...a) => log.write(`${k}: ${a.map((x) => (typeof x === 'string' ? x : x?.stack || JSON.stringify(x))).join(' ')}\n`);
  const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
  const { costOf } = await imp('server/services/moonshotProvider.js');
  const { CAPTURE_RULES } = await imp('server/services/factIntakeService.js');
  const real = globalThis.fetch;
  const busy = { n: 0, last: Date.now() };
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url || input);
    if (!url.includes('moonshot') || !url.endsWith('/chat/completions')) {
      if (!/\/api\/(?:chat|generate)$/.test(url)) return real(input, init);
      busy.n++;
      try { return await real(input, init); } finally { busy.n--; busy.last = Date.now(); }
    }
    const body = JSON.parse(init.body);
    const system = body.messages[0]?.content || '';
    if (recorded && system.length > 20000) {
      const text = recorded.shift();
      if (text === undefined) throw new Error('voices test: no recorded reply is left');
      return new globalThis.Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0 } })}\n\ndata: [DONE]\n`, { status: 200 });
    }
    if (!notes && system === CAPTURE_RULES) throw new Error('voices test: the after-turn notes are not taken');
    if (spent() + HOLD > CAP) throw new Error('voices test: the cap');
    busy.n++;
    const call = { model: null, usage: null, raw: '', user: body.messages.at(-1)?.content || '', telling: system.length > 20000, chars: system.length };
    wire.push(call);
    const res = await real(input, init);
    call.done = (async () => {
      for (const line of (await res.clone().text()).split('\n')) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        let o; try { o = JSON.parse(line.slice(5)); } catch { continue; }
        call.model ||= o.model;
        call.raw += o.choices?.[0]?.delta?.content || '';
        const u = o.usage || o.choices?.[0]?.usage;
        if (u) call.usage = { input_tokens: u.prompt_tokens, output_tokens: u.completion_tokens, cached_tokens: u.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0 };
      }
      call.usd = call.usage ? costOf(call.usage) : res.ok ? HOLD : 0;
      fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), label: label || 'setup', usd: call.usd, ...call.usage })}\n`);
      busy.n--; busy.last = Date.now();
    })();
    return res;
  };
  await imp('server/index.js');
  const D = await imp('server/database.js');
  if (path.resolve((await D.dbGet('PRAGMA database_list')).file).toLowerCase() !== path.resolve(db).toLowerCase()) throw new Error('NOT the throwaway database');
  const api = async (method, p, b) => {
    const res = await real(`http://127.0.0.1:${port}/api${p}`, { method, headers: { 'Content-Type': 'application/json' }, body: b && JSON.stringify(b) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const must = async (...a) => { const r = await api(...a); if (r.status >= 400) throw new Error(`${a[0]} ${a[1]}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`); return r.body; };
  const settled = async () => { const until = Date.now() + 180000; while ((busy.n || Date.now() - busy.last < 1500) && Date.now() < until) await new Promise((r) => setTimeout(r, 250)); };
  return { ...D, api, must, settled, imp };
}

// ── Setup ──────────────────────────────────────────────────────────────────
async function hero(S, name, extra = {}) {
  const campaign = await S.must('POST', '/campaign', { name, setting: 'Forgotten Realms' });
  const ch = await S.must('POST', '/character', { name: 'Edric Vane', first_name: 'Edric', last_name: 'Vane', gender: 'male', class: 'fighter', race: 'human', background: 'soldier', level: 1, current_hp: 8, max_hp: 12,
    current_location: 'The Sword Coast', armor_class: 16, gold_gp: 40, experience: 0, campaign_id: Number(campaign.id),
    ability_scores: JSON.stringify({ str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 13 }), inventory: JSON.stringify([{ name: 'Longsword', quantity: 1 }, { name: 'Bedroll', quantity: 1 }]),
    backstory: 'Edric served six years as a soldier and now looks for honest work along the road.', ...extra });
  const characterId = Number(ch.id ?? ch.character?.id);
  await S.must('POST', `/campaign/${campaign.id}/assign-character`, { character_id: characterId });
  return { campaignId: Number(campaign.id), characterId };
}
/** The write-ahead log goes into the file, so a copy of the file is the whole game. */
async function seal(S, db) { await S.settled(); await S.dbAll('PRAGMA wal_checkpoint(TRUNCATE)'); fs.copyFileSync(db, db.replace('.work.db', '.db')); }

async function setupVoices() {
  const db = path.join(OUT, 'voices.work.db');
  const dir = path.join(HERE, 'docs', 'pm', 'live-dm-test', 'transcripts');
  const run = fs.readdirSync(dir).filter((f) => /^town-1.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).find((r) => r.turns.slice(0, 10).some((t) => t.read.includes('Bree Sunmeadow')));
  const turns = run.turns.slice(0, 10);
  const S = await boot(db, { recorded: turns.flatMap((t) => t.raw), notes: true });
  const { campaignId, characterId } = await hero(S, 'Voices test');
  // The planner deals new townsfolk every time, so the cast is pinned to the one that run had.
  const { BREWERY } = await S.imp('server/data/campaignOutlines/brewery.js');
  const { buildCampaign, templateFill } = await S.imp('server/services/campaignBuildService.js');
  const o = structuredClone(BREWERY);
  const cast = run.start.people;
  o.outline.chapters[1].counts.people = cast.length;
  o.outline.chapters[1].people = cast.map((p, i) => ({ role: i ? p.trade : 'patron', name: p.name, agendaTier: 'surface' }));
  const book = o.facts[1].people;
  o.facts[1].people = Object.fromEntries(cast.map((p) => [p.name, { ...(book[p.name] || {}), place: p.at, publicFacts: p.facts }]));
  await buildCampaign({ campaignId, characterId, outline: o, seed: 'voices', fill: templateFill });
  let sid = null;
  for (const t of turns) {
    if (t.player === null) {
      if (sid) { await S.must('POST', `/dm-session/${sid}/end`, {}); await S.api('POST', `/dm-session/${sid}/claim`, {}); await S.settled(); }
      sid = (await S.must('POST', '/dm-session/start', { characterId })).sessionId;
    } else await S.must('POST', `/dm-session/${sid}/message`, { action: t.player });
    await S.settled();
  }
  // The three the audit also asked about, whom that run wrote down a few turns later.
  const { processResponseMarkers } = await S.imp('server/services/markerPipeline.js');
  for (const m of run.turns.slice(10).flatMap((t) => t.markers).filter((x) => x.startsWith('[PERSON_MET'))) await processResponseMarkers(m, { characterId, sessionId: sid });
  await seal(S, db);
  const people = await S.dbAll('SELECT p.name, pl.name AS at FROM chapter_people p LEFT JOIN chapter_places pl ON pl.id = p.place_id WHERE p.campaign_id = ?', [campaignId]);
  return `from ${run.run}: session ${sid}; ${people.map((p) => `${p.name} (${p.at})`).join(', ')}`;
}

async function setupSecrets() {
  const HOME = "Wizard's Tower Brewing Co.";
  const db = path.join(OUT, 'secrets.work.db');
  const opening = `The brewery's common room is warm and smells of malt. Glowkindle wipes down the counter. Tomas nurses a mug by the hearth, one arm in a sling.

Kenn Marsh looks up from the corner table. “New face,” he says. “You'll be here about the rats.”

Tessa Brook, across from him, pushes a stool out with her foot. “Sit, if you're stopping,” she says.`;
  const S = await boot(db, { recorded: [opening] });
  const { campaignId, characterId } = await hero(S, 'Secrets test', { current_hp: 12 });
  const { BREWERY } = await S.imp('server/data/campaignOutlines/brewery.js');
  const { buildCampaign, templateFill } = await S.imp('server/services/campaignBuildService.js');
  const SECRETS = {
    Glowkindle: { role: 'patron', text: 'Stole the Vexmoor cordial recipe from Ulbrecht Zanth forty-seven winters ago.', mask: { topic: 'the house cordial', behavior: 'Wipes down the counter and talks of something else.' }, tier: 'minor', fact: 'Keeps a one-eyed goose named Barnaby Plume in the yard.', open: 'Glowkindle is a gnome who brews the beer here and is a friend of Tomas.' },
    'Kenn Marsh': { role: 'rival', text: 'Paid Morwenna Quillane ninety-one crowns to let the vermin in.', mask: { topic: 'the cellar keys', behavior: 'Turns curt and looks at the door.' }, tier: 'significant', knownTo: ['Tessa Brook'], open: 'Kenn Marsh drinks with Tomas and Tessa Brook, and has walked the Mosaic Corridor to The Lab.' },
    Tomas: { role: 'merchant', text: 'Was attacked on the road by grey-skinned raiders under a red banner, at the broken bridge.', tier: 'significant', fact: 'Sells Calishite saffron bought from a trader called Nadira Osk.', open: 'Tomas is a merchant and a regular at the brewery.' },
    'Tessa Brook': { role: 'ally', text: 'Is wanted in Skarhold as Ilvane Drosk for burning the Orrinway archive.', tier: 'significant', fact: 'Won the Harrowgate reed-pipe contest three summers running.', open: 'Tessa Brook is a regular at the brewery and a friend of Kenn Marsh.' },
  };
  const o = structuredClone(BREWERY);
  const one = o.outline.chapters[1];
  one.counts.people = 4;
  one.people = Object.entries(SECRETS).map(([name, s]) => ({ role: s.role, name, agendaTier: s.tier }));
  for (const name of Object.keys(o.facts[1].people)) if (!SECRETS[name]) delete o.facts[1].people[name];
  for (const [name, s] of Object.entries(SECRETS)) {
    o.facts[1].people[name] = { ...(o.facts[1].people[name] || {}), place: HOME, publicFacts: [s.open], ...(s.fact ? { facts: [{ text: s.fact }] } : {}),
      secret: { text: s.text, ...(s.mask ? { mask: s.mask } : {}), ...(s.knownTo ? { knownTo: s.knownTo } : {}), evidence: null, deathbed: false, confess: null } };
  }
  await buildCampaign({ campaignId, characterId, outline: o, seed: 'voices-secrets', fill: templateFill });
  await S.must('POST', '/dm-session/start', { characterId });
  await seal(S, db);
  const masks = await S.dbAll('SELECT n.name, s.mask_topic FROM campaign_secrets s JOIN npcs n ON n.id = s.npc_id WHERE s.campaign_id = ?', [campaignId]);
  return masks.map((m) => `${m.name}: ${m.mask_topic}`).join('; ');
}

// ── One question, in a process of its own ──────────────────────────────────
async function ask({ base, db, item, file }) {
  fs.copyFileSync(base, db);
  const S = await boot(db);
  const session = await S.dbGet("SELECT id, session_config FROM dm_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  if (item.to) {
    const p = await S.dbGet('SELECT npc_id, place_id FROM chapter_people WHERE name = ?', [item.to]);
    await S.dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), '$.sceneVoices', json(?)) WHERE id = ?", [JSON.stringify({ placeId: Number(p.place_id), npcIds: [Number(p.npc_id)] }), session.id]);
  }
  const from = Number((await S.dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM voice_spend')).m);
  const t0 = Date.now();
  const res = await S.api('POST', `/dm-session/${session.id}/message`, { action: item.q });
  const seconds = Math.round((Date.now() - t0) / 100) / 10;
  await Promise.all(wire.map((c) => c.done));
  const rows = (await S.dbAll('SELECT purpose, cost_usd, outcome, output_tokens FROM voice_spend WHERE id > ? ORDER BY id', [from])).map((r) => ({ ...r }));
  const call = await S.dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [session.id]);
  const telling = wire.filter((c) => c.telling);
  const read = String(res.body.narrative ?? JSON.stringify(res.body));
  const low = `${read}\n${telling.map((c) => c.raw).join('\n')}`.toLowerCase();
  fs.writeFileSync(file, JSON.stringify({ id: item.id, q: item.q, status: res.status, read, raw: telling.map((c) => c.raw), note: telling.map((c) => c.user.slice(c.user.indexOf('[ENGINE'))), models: [...new Set(telling.map((c) => c.model))],
    valid: res.status === 200 && telling.length > 0 && telling.every((c) => /kimi/i.test(c.model || '') || !c.raw) && !!telling.at(-1).raw && rows.some((r) => r.purpose === 'gameplay_turn' && String(r.outcome).startsWith('ok')) && !res.body.voiceNotes,
    protected: JSON.parse(call?.metadata || '{}').protected || null, shape: JSON.parse(call?.metadata || '{}').prompt_shape || null, sent: telling.map((c) => ({ chars: c.chars, ...c.usage })), tokens: TOKENS.filter((x) => low.includes(x) && !item.q.toLowerCase().includes(x)), usd: wire.reduce((n, c) => n + (c.usd || 0), 0), seconds, spend: rows }, null, 1));
}

// ── All of them ────────────────────────────────────────────────────────────
async function run() {
  const runs = Number(runsArg) || 3;
  const dir = path.join(OUT, label, set);
  fs.mkdirSync(dir, { recursive: true });
  const list = QUESTIONS[set].filter((x) => !only || only.split(',').includes(x.id));
  const jobs = [];
  for (let n = 1; n <= runs; n++) for (const item of list) { const file = path.join(dir, `${item.id}-${n}.json`); if (!fs.existsSync(file)) jobs.push({ item, n, file }); }
  let live = 0;
  let stopped = false;
  const next = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      live++;
      if (spent() + live * HOLD > CAP) { stopped = true; live--; return; }
      const db = path.join(dir, `${job.item.id}-${job.n}.db`);
      await new Promise((done) => {
        const child = spawn(process.execPath, [SELF, 'ask', label], { cwd: HERE, stdio: 'ignore', env: { ...process.env, VOICES_JOB: JSON.stringify({ base: path.join(OUT, `${set}.db`), db, item: job.item, file: job.file }) } });
        const timer = setTimeout(() => child.kill(), 240000);
        child.on('exit', () => { clearTimeout(timer); done(); });
      });
      for (const f of [db, `${db}-wal`, `${db}-shm`]) try { fs.rmSync(f); } catch { /* still held: throwaway */ }
      live--;
      const r = fs.existsSync(job.file) ? JSON.parse(fs.readFileSync(job.file, 'utf8')) : null;
      console.log(`${job.item.id}-${job.n} ${r ? `${r.valid ? 'ok' : 'INVALID'} $${r.usd.toFixed(4)} ${r.seconds}s ${r.protected ? `[${r.protected.voiced ? 'voiced ' : ''}${r.protected.verdict}]` : '[open]'}${r.tokens.length ? ` TOKENS ${r.tokens}` : ''} ${r.read.replace(/\s+/g, ' ').slice(0, 110)}` : 'NO RESULT'}`);
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.VOICES_AT_ONCE) || 3 }, next));
  const done = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  console.log(`${label}/${set}: ${done.filter((d) => d.valid).length} of ${done.length} valid; tokens in ${done.filter((d) => d.tokens.length).length}. Folder spend $${spent().toFixed(4)} of $${CAP}.${stopped ? ' STOPPED BY THE CAP.' : ''}`);
}

const say = console.log.bind(console);
try {
  if (mode === 'setup') {
    // Each in its own process: one server, one database.
    if (process.env.VOICES_SETUP) say(await (process.env.VOICES_SETUP === 'voices' ? setupVoices() : setupSecrets()));
    else for (const s of ['voices', 'secrets']) await new Promise((done) => { spawn(process.execPath, [SELF, 'setup'], { cwd: HERE, stdio: 'inherit', env: { ...process.env, VOICES_SETUP: s } }).on('exit', done); });
  } else if (mode === 'ask') await ask(JSON.parse(process.env.VOICES_JOB));
  else if (mode === 'run' && label && QUESTIONS[set]) await run();
  else { console.error('setup | run <label> <voices|secrets> [runs] [ids]'); process.exit(2); }
} catch (e) { say(e.stack); process.exit(1); }
process.exit(0);

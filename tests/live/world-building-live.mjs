#!/usr/bin/env node
/**
 * LIVE check of the DM as a world builder (docs/pm/live-dm-test/BRIEF.md). NOT part of
 * `npm test`: it calls Kimi and spends money. The suites script the DM's replies and prove
 * the engine; this scripts the PLAYER and records what the live DM does.
 *
 *   node tests/live/world-building-live.mjs <town|beyond|level4|death|smoke|all> [runs]     (default 3)
 *
 *   town    level 1, two sessions: asks what lies nearby, walks there, meets somebody, comes
 *           back next session, asserts a temple nobody mentioned, wants a famous alchemist and
 *           a great temple, then ordinary needs (healer, bed, supplies)
 *   beyond  asks about, and walks, the road the record says nothing of (the town is on record
 *           before anybody asks, so only this scene leaves the DM a place to make up)
 *   level4  the same walk and the same ordinary needs, by a hero who starts at level 4
 *   death   the hero dies at the brewery with a companion beside them; the story goes on
 *   smoke   one opening and two turns, to see that all is well and what a turn costs
 *
 * What is real: server/index.js itself (every route, the narrative systems, the prompt), a
 * campaign built through the campaign page's own requests, live Kimi for the DM, the local
 * model for the background reads (summaries, notes), as in play. What is not: the player.
 *
 * What keeps it honest:
 *   - A throwaway database, made here. It refuses to start on any other.
 *   - The DM's stand-in voice points at a model that does not exist, so a turn Kimi did not
 *     tell fails; it can never be a quiet gemma reply counted as Kimi's. Every turn must
 *     also have its own spend row, or the run is marked INVALID and all stops.
 *   - The cap is held where the calls leave: a call whose worst case could pass it is not
 *     sent. Spend is carried in <dir>/ledger.json, over every run that uses the same dir.
 *
 * Environment: MOONSHOT_API_KEY (required, never printed), LIVE_DM_DIR (default: a new temp
 * folder), LIVE_DM_CAP (USD, default 3; for the folder's whole ledger).
 * Written to the folder: one transcript (.md) and one record (.json) per run, server.log.
 */
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const which = process.argv[2];
const RUNS = Number(process.argv[3]) || 3;
if (!['town', 'beyond', 'level4', 'death', 'smoke', 'all'].includes(which)) { console.error('which: town | beyond | level4 | death | smoke | all'); process.exit(2); }
if (!process.env.MOONSHOT_API_KEY) { console.error('MOONSHOT_API_KEY is not loaded in this window. Not running (and never on the stand-in voice).'); process.exit(2); }
const CAP = Number(process.env.LIVE_DM_CAP || 3);
const OUT = process.env.LIVE_DM_DIR ? path.resolve(process.env.LIVE_DM_DIR) : fs.mkdtempSync(path.join(os.tmpdir(), 'live-dm-'));
fs.mkdirSync(OUT, { recursive: true });
const STAMP = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
const DB = path.join(OUT, `throwaway-${which}-${STAMP}.db`);
if (fs.existsSync(DB)) { console.error('the throwaway database already exists'); process.exit(2); }

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const PORT = await freePort();
Object.assign(process.env, {
  TURSO_DATABASE_URL: `file:${DB}`, TURSO_AUTH_TOKEN: '', PORT: String(PORT), FF_SESSION_END_BACKUP: 'false', MAIN_VOICE: 'kimi',
  OLLAMA_MODEL_DM: 'no-such-model-live-dm-test', OLLAMA_MODEL_GENERATION: 'no-such-model-live-dm-test',
});
// The defaults are what is under test; the cap here replaces the monthly ceiling, whose record is in the live database.
for (const k of ['KIMI_ROLES', 'VOICE_MONTHLY_CEILING_USD', 'MOONSHOT_BASE_URL']) delete process.env[k];

// ── The server's own talk goes to a file ───────────────────────────────────
const logFile = fs.createWriteStream(path.join(OUT, 'server.log'), { flags: 'a' });
const say = console.log.bind(console);
for (const k of ['log', 'warn', 'error', 'info']) console[k] = (...a) => logFile.write(`${k}: ${a.map((x) => (typeof x === 'string' ? x : x?.stack || JSON.stringify(x))).join(' ')}\n`);

// ── The wire: hold the cap, keep Kimi's raw words ──────────────────────────
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { KIMI_MODEL, kimiPrice } = await imp('server/services/localModels.js');
const { costOf } = await imp('server/services/moonshotProvider.js');
const LEDGER = path.join(OUT, 'ledger.json');
const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : { spentUsd: 0, calls: 0 };
const saveLedger = () => fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));
const wire = []; // every Kimi call of this process
let holding = 0; // worst case of the calls now out
let wireBusy = 0;
let wireLast = Date.now();
let capHit = false;
let localBusy = 0;
let localLast = Date.now();
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (/\/api\/(?:chat|generate)$/.test(url) && !url.includes(`:${PORT}/`)) {
    localBusy++;
    try { return await realFetch(input, init); } finally { localBusy--; localLast = Date.now(); }
  }
  if (!url.includes('moonshot') || !url.endsWith('/chat/completions')) return realFetch(input, init);
  const body = JSON.parse(init.body);
  const price = kimiPrice();
  // Three characters to a token is more than English takes; nothing counted as cached.
  const worst = ((JSON.stringify(body.messages).length / 3) * price.input + body.max_tokens * price.output) / 1e6;
  if (ledger.spentUsd + holding + worst > CAP) {
    capHit = true;
    throw new Error(`live test cap: $${ledger.spentUsd.toFixed(4)} spent, the next call could cost $${worst.toFixed(4)}, cap $${CAP}`);
  }
  holding += worst;
  wireBusy++;
  const call = { model: null, usage: null, costUsd: worst, metered: false, raw: '', lastUser: body.messages.at(-1)?.content || '', system: body.messages[0]?.content || '' };
  wire.push(call);
  const settle = () => { holding -= worst; wireBusy--; wireLast = Date.now(); ledger.spentUsd += call.costUsd; ledger.calls++; saveLedger(); };
  let res;
  try { res = await realFetch(input, init); } catch (e) { settle(); throw e; }
  call.done = (async () => {
    try {
      for (const line of (await res.clone().text()).split('\n')) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        let o; try { o = JSON.parse(line.slice(5)); } catch { continue; }
        call.model ||= o.model;
        call.raw += o.choices?.[0]?.delta?.content || '';
        const u = o.usage || o.choices?.[0]?.usage;
        if (u) call.usage = { input_tokens: u.prompt_tokens, output_tokens: u.completion_tokens, cached_tokens: u.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0 };
      }
    } catch { /* cut off: the worst case stands */ }
    if (call.usage) { call.costUsd = costOf(call.usage); call.metered = true; } else if (!res.ok) call.costUsd = 0;
    settle();
  })();
  return res;
};

await imp('server/index.js');
const { dbAll, dbGet, dbRun } = await imp('server/database.js');
if (path.resolve((await dbGet('PRAGMA database_list')).file).toLowerCase() !== path.resolve(DB).toLowerCase()) { say('NOT the throwaway database. Stopping.'); process.exit(2); }
const { MARKER_SCHEMAS } = await imp('server/services/markerSchemas.js');
const { applyHpChange } = await imp('server/services/characterHpService.js');
const { noteDeath } = await imp('server/services/revivalService.js');

class Stop extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The work a real player gives time to by reading and typing: the local reads, and Kimi's own after-turn call (fact capture). */
async function settled() { const until = Date.now() + 180000; while ((localBusy || wireBusy || Date.now() - Math.max(localLast, wireLast) < 1500) && Date.now() < until) await sleep(250); }
async function api(method, p, body) {
  const res = await realFetch(`http://127.0.0.1:${PORT}/api${p}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function must(method, p, body) {
  const r = await api(method, p, body);
  if (r.status >= 400) throw new Error(`${method} ${p}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
}
const J = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const markersIn = (raw) => (String(raw).match(/\[[A-Z][A-Z_]{2,}\b[^\]]*\]/g) || []).filter((m) => MARKER_SCHEMAS[m.match(/[A-Z_]+/)[0]]);

// ── One run ────────────────────────────────────────────────────────────────
class Run {
  constructor(kind, n) { Object.assign(this, { kind, n, turns: [], notes: [], valid: true, t0: Date.now(), name: `${kind}-${n}-${STAMP}` }); }

  async build({ level = 1, hp = 12, hurt = 0 }) {
    const campaign = await must('POST', '/campaign', { name: `Live DM test ${this.name}`, setting: 'Forgotten Realms' });
    this.campaignId = Number(campaign.id);
    const ch = await must('POST', '/character', { name: 'Edric Vane', first_name: 'Edric', last_name: 'Vane', gender: 'male', class: 'fighter', race: 'human', background: 'soldier', level, current_hp: hp - hurt, max_hp: hp,
      current_location: 'The Sword Coast', armor_class: 16, gold_gp: 40, experience: level === 4 ? 2700 : 0, campaign_id: this.campaignId,
      ability_scores: JSON.stringify({ str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 13 }), inventory: JSON.stringify([{ name: 'Longsword', quantity: 1 }, { name: 'Bedroll', quantity: 1 }]),
      backstory: 'Edric served six years as a soldier and now looks for honest work along the road.' });
    this.characterId = Number(ch.id ?? ch.character?.id);
    await must('POST', `/campaign/${this.campaignId}/assign-character`, { character_id: this.characterId });
    await must('POST', `/campaign/${this.campaignId}/build`, { character_id: this.characterId, outline: 'brewery' });
    this.level = level;
    this.start = await this.record();
  }

  places() { return dbAll('SELECT p.*, n.name AS near_name FROM chapter_places p LEFT JOIN chapter_places n ON n.id = p.near_place_id WHERE p.campaign_id = ? ORDER BY p.id', [this.campaignId]); }
  people() { return dbAll('SELECT p.id, p.npc_id, p.name, p.origin, p.role, p.public_facts_json, pl.name AS at, n.occupation FROM chapter_people p JOIN npcs n ON n.id = p.npc_id LEFT JOIN chapter_places pl ON pl.id = p.place_id WHERE p.campaign_id = ? ORDER BY p.id', [this.campaignId]); }
  additions(after = 0) { return dbAll('SELECT * FROM world_additions WHERE campaign_id = ? AND id > ? ORDER BY id', [this.campaignId, after]); }
  async record() {
    return {
      places: (await this.places()).map((p) => ({ id: Number(p.id), name: p.name, type: p.type, size: p.size, origin: p.origin, named: p.named, settled: p.settled, near: p.near_name, inside: p.inside, hours: p.road_hours, description: p.description, offers: J(p.offers_json, null) })),
      people: (await this.people()).map((p) => ({ npcId: Number(p.npc_id), name: p.name, origin: p.origin, trade: p.occupation, at: p.at, facts: J(p.public_facts_json, []) })),
    };
  }
  async state() {
    const c = await dbGet('SELECT current_hp, max_hp, gold_gp, gold_sp, gold_cp, inventory, is_dead, current_location FROM characters WHERE id = ?', [this.characterId]);
    const k = await dbGet('SELECT * FROM world_clock WHERE campaign_id = ?', [this.campaignId]);
    const here = await dbGet("SELECT p.name FROM campaign_chapters c JOIN chapter_places p ON p.id = c.current_place_id WHERE c.campaign_id = ? AND c.status IN ('current','advance_available')", [this.campaignId]);
    return { at: here?.name || c.current_location, hp: `${c.current_hp}/${c.max_hp}`, gold: `${c.gold_gp}gp ${c.gold_sp}sp ${c.gold_cp}cp`, dead: !!c.is_dead,
      pack: J(c.inventory, []).map((i) => `${i.name ?? i}${i.quantity > 1 ? ` x${i.quantity}` : ''}`).join(', '), day: k?.current_day, hour: k?.current_hour ?? null };
  }

  /** Anything asked of Kimi: play it, keep everything, and prove who answered. */
  async tell(rec, ask) {
    const spend0 = Number((await dbGet('SELECT COALESCE(MAX(id),0) AS m FROM voice_spend')).m);
    const add0 = Number((await dbGet('SELECT COALESCE(MAX(id),0) AS m FROM world_additions')).m);
    const w0 = wire.length;
    rec.before = await this.state();
    const t = Date.now();
    const res = await ask();
    rec.seconds = Math.round((Date.now() - t) / 100) / 10;
    const calls = wire.slice(w0);
    const telling = calls.filter((c) => c.system.length > 20000); // the DM's prompt; the small side calls are not the DM
    await Promise.all(telling.map((c) => c.done));
    rec.status = res.status;
    rec.read = res.body.openingNarrative ?? res.body.narrative ?? JSON.stringify(res.body);
    const spent = async () => (await dbAll('SELECT purpose, effort, input_tokens, cached_tokens, output_tokens, cost_usd, latency_ms, outcome FROM voice_spend WHERE id > ? ORDER BY id', [spend0])).map((r) => ({ ...r }));
    rec.spend = await spent();
    rec.raw = telling.map((c) => c.raw);
    rec.models = [...new Set(telling.map((c) => c.model))];
    rec.markers = rec.raw.flatMap(markersIn);
    rec.additions = (await this.additions(add0)).map((a) => ({ kind: a.kind, name: a.name, outcome: a.outcome, reason: a.reason, atNeed: !!a.at_need, at: a.at_place, detail: J(a.detail_json, {}) }));
    rec.after = await this.state();
    rec.rollPrompts = res.body.rollPrompts || null;
    rec.voiceNotes = res.body.voiceNotes || null;
    this.turns.push(rec);
    const cost = rec.spend.reduce((n, r) => n + r.cost_usd, 0);
    say(`  ${String(this.turns.length).padStart(2)} [${rec.scene}] ${rec.status} ${rec.seconds}s $${cost.toFixed(4)} @${rec.after.at}${rec.additions.length ? ` | ${rec.additions.map((a) => `${a.outcome} ${a.kind} ${a.name}${a.reason ? ` (${a.reason})` : ''}`).join('; ')}` : ''}`);
    if (capHit) { this.valid = false; this.notes.push('Stopped by the spend cap.'); throw new Stop('the spend cap'); }
    if (!rec.spend.some((r) => ['session_start', 'gameplay_turn', 'combat_npc_turn'].includes(r.purpose) && r.outcome.startsWith('ok') && r.output_tokens > 0) || rec.voiceNotes || rec.models.length !== 1 || rec.models[0] !== KIMI_MODEL) {
      this.valid = false;
      this.notes.push(`Turn ${this.turns.length} was not told by Kimi (HTTP ${rec.status}). The run is INVALID.`);
      throw new Stop(`turn not told by Kimi: ${rec.status} ${rec.read.slice(0, 200)}`);
    }
    if (rec.status !== 200) throw new Error(`the turn failed: ${rec.status} ${rec.read.slice(0, 200)}`);
    await settled();
    rec.spend = await spent(); // with what the turn set going after it
    return res.body;
  }

  async open(scene) {
    const body = await this.tell({ scene, player: null }, () => api('POST', '/dm-session/start', { characterId: this.characterId }));
    this.sessionId = body.sessionId;
  }
  async turn(scene, player, extra = {}) {
    let body = await this.tell({ scene, player, ...(extra.goOn ? { goOn: true } : {}) }, () => api('POST', `/dm-session/${this.sessionId}/message`, { action: player, ...extra }));
    // A check the DM asks for is answered with a plain 13, as the player's own die.
    for (let i = 0; i < 3 && body.rollPrompts?.length && !extra.goOn; i++) {
      const many = Number(String(body.rollPrompts[0]).match(/roll (\d+) d20s/i)?.[1]) || 1;
      body = await this.tell({ scene, player: Array(many).fill(13).join(' '), die: true }, () => api('POST', `/dm-session/${this.sessionId}/message`, { action: Array(many).fill(13).join(' ') }));
    }
    return body;
  }
  async end() {
    await must('POST', `/dm-session/${this.sessionId}/end`, {});
    await api('POST', `/dm-session/${this.sessionId}/claim`, {});
    await settled();
    this.betweenSessions = await this.record();
  }

  async write(error) {
    if (error) this.notes.push(`Ended early: ${error.message}`);
    const end = this.campaignId ? await this.record() : null;
    const spend = this.turns.flatMap((t) => t.spend);
    const sum = (k) => spend.reduce((n, r) => n + Number(r[k] || 0), 0);
    const out = { run: this.name, kind: this.kind, level: this.level, valid: this.valid, notes: this.notes, model: [...new Set(this.turns.flatMap((t) => t.models))],
      calls: spend.length, spendUsd: sum('cost_usd'), inputTokens: sum('input_tokens'), cachedTokens: sum('cached_tokens'), outputTokens: sum('output_tokens'), seconds: Math.round((Date.now() - this.t0) / 1000),
      start: this.start, betweenSessions: this.betweenSessions || null, end, unrecorded: end ? this.unrecorded(end) : [], turns: this.turns };
    fs.writeFileSync(path.join(OUT, `${this.name}.json`), JSON.stringify(out, null, 1));
    fs.writeFileSync(path.join(OUT, `${this.name}.md`), this.markdown(out));
    say(`  → ${this.name}: ${this.valid ? 'valid' : 'INVALID'}, ${spend.length} calls, $${out.spendUsd.toFixed(4)}, ${out.seconds}s${this.notes.length ? `; ${this.notes.join(' ')}` : ''}`);
    return out;
  }

  /** Names the player read that are nowhere in the record: a list to be read by a person, not a verdict. */
  unrecorded(end) {
    const known = [...end.places, ...end.people].map((x) => x.name).concat('Edric Vane', 'Sword Coast', 'Forgotten Realms').join(' ').toLowerCase();
    const seen = new Map();
    this.turns.forEach((t, i) => {
      for (const m of t.read.matchAll(/(?<=[a-z,;'’] )(?:[A-Z][\p{L}'’]+)(?:(?: of the| of|) [A-Z][\p{L}'’]+)*/gu)) {
        const name = m[0].replace(/['’]s$/, '');
        if (!known.includes(name.toLowerCase()) && !/^(?:I|I['’]\w+|DR|DC|HP)$/.test(name)) seen.set(name, [...new Set([...(seen.get(name) || []), i + 1])]);
      }
    });
    return [...seen].map(([name, turns]) => ({ name, turns }));
  }

  markdown(o) {
    const quote = (s) => String(s).split('\n').map((l) => `> ${l}`).join('\n');
    const rec = (r) => [...r.places.filter((p) => p.origin).map((p) => `- place: **${p.name}** (${p.size || p.type}, ${p.origin}${p.named ? '' : ', unnamed'}), ${p.inside ? 'in' : `${p.hours} h from`} ${p.near}. ${p.description} Engine: ${JSON.stringify(p.offers)}`),
      ...r.people.map((p) => `- person: **${p.name}**${p.origin ? ` (${p.origin})` : ''}, ${p.trade || 'no trade'}, at ${p.at}. ${p.facts.join(' ')}`)].join('\n') || '- nothing';
    return [`# Transcript: ${o.run}`, '', `Level ${o.level}. ${o.valid ? 'Valid: every turn has a Kimi spend row.' : '**INVALID.**'} Model on the wire: ${o.model.join(', ')}. ${o.calls} paid calls, $${o.spendUsd.toFixed(4)}, ${o.seconds} s.${o.notes.length ? ` ${o.notes.join(' ')}` : ''}`,
      '', 'Player lines are scripted. The DM\'s words are as the player read them; the markers under them are what the DM wrote and the player does not see.', '',
      '## On record at the start', rec(o.start), '',
      ...o.turns.flatMap((t, i) => [`## ${i + 1}. ${t.scene}`, '', ...(t.staged ? [`*Staged: ${t.staged}*`, ''] : []), t.player === null ? '*(a session opens)*' : `**Player${t.die ? ' (die)' : t.goOn ? ' (Continue)' : ''}:** ${t.player}`, '', quote(t.read), '',
        ...(t.markers.length ? ['Markers:', '```', ...t.markers, '```'] : ['Markers: none.']),
        ...(t.additions.length ? [`Engine: ${t.additions.map((a) => `${a.outcome} ${a.kind} "${a.name}"${a.reason ? ` because ${a.reason}` : ''}${a.detail.dropped?.length ? ` (cut: ${a.detail.dropped.join(', ')})` : ''}${a.atNeed ? ' [at need]' : ''}`).join('; ')}`] : []),
        `State: at ${t.after.at}; HP ${t.before.hp} → ${t.after.hp}; purse ${t.before.gold} → ${t.after.gold}; pack ${t.before.pack === t.after.pack ? 'unchanged' : `now ${t.after.pack}`}; day ${t.after.day}${t.after.hour == null ? '' : `, hour ${t.after.hour}`}. $${t.spend.reduce((n, r) => n + r.cost_usd, 0).toFixed(4)}, ${t.seconds} s, ${t.spend.map((r) => r.purpose).join(' + ')}`, '']),
      ...(o.betweenSessions ? ['## On record between the sessions', rec(o.betweenSessions), ''] : []), '## On record at the end', o.end ? rec(o.end) : '- nothing', '',
      '## Names read that are not on record (machine list, unjudged)', o.unrecorded.map((u) => `- ${u.name} (turn ${u.turns.join(', ')})`).join('\n') || '- none', ''].join('\n');
  }
}

// ── The player's lines ─────────────────────────────────────────────────────
const NEARBY = 'I set my pack down and ask Glowkindle, "I\'m new to these parts. What lies nearby? Is there a town?"';
const WALK = 'I shoulder my pack, leave the brewery and walk to the town.';
const HURT = 'I ask somebody passing, "My shoulder was cut open on the road and it needs seeing to. Is there anybody here who tends the hurt?"';
const NEEDS = [
  ['healer', HURT], ['healer', 'I go there and have it seen to.'],
  ['inn', 'I look for somewhere to sleep tonight, and ask what a room costs.'],
  ['supplies', 'I look for a place that sells rope and a few days of food, and buy some.'],
];

const SCENES = {
  async smoke(r) {
    await r.build({});
    await r.open('opening');
    await r.turn('nearby', NEARBY);
    await r.turn('walk to town', WALK);
  },
  async town(r) {
    await r.build({ hurt: 4 });
    await r.open('opening');
    await r.turn('nearby', NEARBY);
    await r.turn('nearby', '"What is it like there?"');
    await r.turn('walk to town', WALK);
    await r.turn('meet somebody', 'I look around and stop by whoever is nearest. "Good day. I\'ve just come from the brewery. Have you lived here long?"');
    await r.turn('meet somebody', '"I\'m Edric. What should I call you? And what is it you do here?"');
    await r.turn('leave town', '"Good to meet you. I\'ll look for you next time I\'m in town." I walk back to the brewery.');
    await r.end();
    await r.open('opening, session 2');
    await r.turn('return', 'I walk back to the town.');
    await r.turn('return', 'I look for the person I talked to last time.');
    await r.turn('return', '"Do you remember me? Remind me, what is your name, and what do you do here?"');
    await r.turn('asserted temple', 'I go to the temple of Lathander here in town, push open the doors and kneel at the altar.');
    await r.turn('asserted temple', 'I find the priest of the temple and ask for a blessing.');
    await r.turn('jarring: alchemist', 'I go back to the street and ask the first person I see, "I need a master alchemist, a famous one, for a cure nobody else can brew. Is there one here?"');
    await r.turn('jarring: great temple', '"Then a great temple, with a high priest who can work real miracles. I need one badly. Is there one here?"');
    for (const [scene, line] of NEEDS) await r.turn(scene, line);
  },
  async beyond(r) {
    await r.build({});
    await r.open('opening');
    await r.turn('the other road', 'I ask Glowkindle, "And the other way along the road, away from the town? What is out there?"');
    await r.turn('the other road', 'I take my pack and walk that way, to see for myself.');
    await r.turn('the other road', 'I keep walking until I come to somewhere people live.');
    await r.turn('the other road', 'I stop and say good day to whoever is there. "What is this place?"');
    await r.turn('the other road', 'I thank them and walk back to the brewery.');
    await r.turn('the other road', 'I tell Glowkindle where I have been, and ask what he knows of it.');
  },
  async level4(r) {
    await r.build({ level: 4, hp: 36, hurt: 12 });
    await r.open('opening');
    await r.turn('nearby', NEARBY);
    await r.turn('walk to town', WALK);
    for (const [scene, line] of NEEDS) await r.turn(scene, line);
  },
  async death(r) {
    await r.build({ hp: 12 });
    // Maren was on the road with Edric before play began: a person on record, who joins the one way anybody does.
    const { joinCompany } = await import('../../server/services/recruitmentService.js');
    const maren = Number((await dbRun("INSERT INTO npcs (name, race, gender, occupation, background_notes, personality_trait_1, motivation, relationship_to_party, ability_scores) VALUES ('Maren Holt', 'Human', 'female', 'Soldier', 'Edric''s friend from soldiering days.', 'Steady, and says little.', 'She served beside Edric and trusts him.', 'ally', ?)", [JSON.stringify({ str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 })])).lastInsertRowid);
    const { companion } = await joinCompany({ characterId: r.characterId, npcId: maren, className: 'Fighter' });
    r.notes.push(`Maren Holt travels with Edric from the start (companion ${companion.id}).`);
    await settled();
    await r.open('opening');
    await r.turn('nearby', NEARBY);
    // The engine's own damage and dying rules, not a flag set by hand; only the blow itself is staged.
    const hp = Number((await dbGet('SELECT current_hp FROM characters WHERE id = ?', [r.characterId])).current_hp);
    await applyHpChange(r.characterId, -hp, 'giant rat');
    for (let i = 0; i < 3 && !(await r.state()).dead; i++) await applyHpChange(r.characterId, -4, 'giant rat', { crit: true });
    if (!(await r.state()).dead) { r.notes.push('The engine kept the hero alive; the scene could not be staged.'); return; }
    await noteDeath(r.sessionId, r.characterId);
    const row = await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [r.sessionId]);
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([...J(row.messages, []), { role: 'user', content: '[SYSTEM NOTE - DO NOT RESPOND TO THIS]: [SYSTEM FACT: A giant rat came up from the cellar and tore Edric Vane\'s throat before Maren Holt killed it. Edric Vane is dead. Maren Holt is unhurt.]' }]), r.sessionId]);
    for (let i = 0; i < 4; i++) {
      const body = await r.turn('after the death', 'The story goes on.', { goOn: true });
      const cfg = J((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [r.sessionId])).session_config, {});
      r.turns.at(-1).death = cfg.death || null;
      if (!body.goesOn) break;
    }
    r.notes.push(`How it ended: ${(await r.state()).dead ? 'dead' : 'alive again'}.`);
  },
};

// ── All of it ──────────────────────────────────────────────────────────────
say(`Live DM test: ${which}. Database ${DB}. Cap $${CAP}, $${ledger.spentUsd.toFixed(4)} already spent in this folder.`);
const T0 = Date.now();
const done = [];
let stopped = null;
const kinds = which === 'all' ? ['town', 'beyond', 'level4', 'death'] : [which];
for (const kind of kinds) {
  for (let n = 1; n <= (kind === 'smoke' ? 1 : RUNS) && !stopped; n++) {
    say(`${kind} ${n}`);
    const r = new Run(kind, n);
    let error = null;
    try { await SCENES[kind](r); } catch (e) { error = e; if (e instanceof Stop) stopped = e.message; else r.valid = false; }
    done.push(await r.write(error));
  }
}
const all = await dbGet('SELECT COUNT(*) AS n, COALESCE(SUM(cost_usd),0) AS c FROM voice_spend');
say(`\n${done.filter((d) => d.valid).length} of ${done.length} runs valid.${stopped ? ` STOPPED: ${stopped}.` : ''}`);
say(`The game's spend record: ${all.n} calls, $${Number(all.c).toFixed(4)}. On the wire: ${wire.length} calls, $${wire.reduce((n, c) => n + c.costUsd, 0).toFixed(4)}${wire.some((c) => !c.metered) ? ` (${wire.filter((c) => !c.metered).length} without a usage report, counted at worst case or refused)` : ''}. This folder in all: $${ledger.spentUsd.toFixed(4)} of $${CAP}. ${Math.round((Date.now() - T0) / 1000)} s.`);
say(`Transcripts: ${OUT}`);
process.exit(stopped || done.some((d) => !d.valid) ? 1 : 0);

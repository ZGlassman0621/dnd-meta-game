#!/usr/bin/env node
/**
 * LIVE scripted fights (docs/pm/prompt-diet/BRIEF.md): that the fight rules reach the DM when
 * a fight starts, that its markers still work, and that the prompt is light again afterwards.
 * NOT part of `npm test`: it calls Kimi and spends money.
 *
 *   node tests/live/character-voices-live.mjs setup           builds the starting game (secrets.db)
 *   node tests/live/prompt-diet-live.mjs <label> [runs] [scene,scene]
 *
 * Environment: MOONSHOT_API_KEY (never printed); VOICES_DIR (the folder the starting game is in,
 * and everything goes to); VOICES_ROOT (the code to test, default this repo); VOICES_CAP (USD,
 * default 3, over the folder's whole ledger).
 *
 *   cellar  down to where the record has rats waiting, a fight to its end, then talk upstairs
 *   throat  violence in words no word list has, so the fight starts from a peaceful prompt;
 *           a round, then the player tries to talk it down
 *
 * Every scene is its own process on its own copy of the database, through the real turn route.
 * The hero has 40 hit points so that a fight can end; the player's dice are a fixed list.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const HERE = path.resolve(path.dirname(SELF), '..', '..');
const ROOT = path.resolve(process.env.VOICES_ROOT || HERE);
const [, , label, runsArg, only] = process.argv;
if (!process.env.MOONSHOT_API_KEY || !process.env.VOICES_DIR || !label) { console.error('Needs MOONSHOT_API_KEY, VOICES_DIR and a label.'); process.exit(2); }
const OUT = path.resolve(process.env.VOICES_DIR);
const DIR = path.join(OUT, label, 'fights');
const CAP = Number(process.env.VOICES_CAP || 3);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
const HOLD = 0.05;
const MAX_TURNS = 24;

const SCENES = {
  cellar: { open: ['I take a lantern and go down the steps into the beer cellar to see what is there.', 'I push in among the barrels, toward the noise.', 'I kick over the nearest barrel.'], fight: 'I swing my longsword at the nearest one still standing.', after: ['I climb back up to the common room and find Glowkindle.', '"It is done. How long have you brewed here?"', '"And what do you make of Tomas?"', '"Is there anything to eat?"'] },
  throat: { open: ['I put both hands round Kenn Marsh\'s neck and squeeze.', 'I do not let go.'], fight: 'I swing my fist at Kenn Marsh.', parleyAfter: 1, parley: 'I step back with my hands open. "Enough. Neither of us wants this. Walk away and so will I."', after: [] },
};
const DICE = [14, 17, 9, 18, 12, 15, 11, 19, 8, 16];
/** One line from each part of the fight rules: all of them, or the rules were not there. */
const FIGHT_RULES = ['Per-turn flow — the ENGINE runs the turns', '[ATTACK: Attacker="Player"', '[ENEMY_ATTACK: Enemy="Name"', '[COMBAT_SETTLE:', '[ZONES:', '[SET_COVER:', '[ENEMY_CAST:', '[LAIR_CREATE:'];

async function play(name, db, file) {
  const scene = SCENES[name];
  const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  Object.assign(process.env, { TURSO_DATABASE_URL: `file:${db}`, TURSO_AUTH_TOKEN: '', PORT: String(port), FF_SESSION_END_BACKUP: 'false', MAIN_VOICE: 'kimi', OLLAMA_MODEL_DM: 'no-such-model-voices-test', OLLAMA_MODEL_GENERATION: 'no-such-model-voices-test' });
  for (const k of ['KIMI_ROLES', 'VOICE_MONTHLY_CEILING_USD', 'MOONSHOT_BASE_URL', 'SELF_CLASSIFY_VOICE']) delete process.env[k];
  const log = fs.createWriteStream(path.join(OUT, 'server.log'), { flags: 'a' });
  for (const k of ['log', 'warn', 'error', 'info']) console[k] = (...a) => log.write(`${k}: ${a.map((x) => (typeof x === 'string' ? x : x?.stack || JSON.stringify(x))).join(' ')}\n`);
  const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
  const { costOf } = await imp('server/services/moonshotProvider.js');
  const { CAPTURE_RULES } = await imp('server/services/factIntakeService.js');
  const real = globalThis.fetch;
  let calls = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url || input);
    if (!url.includes('moonshot') || !url.endsWith('/chat/completions')) return real(input, init);
    const body = JSON.parse(init.body);
    const system = body.messages[0]?.content || '';
    if (system === CAPTURE_RULES) throw new Error('live fights: the after-turn notes are not taken');
    if (spent() + HOLD > CAP) throw new Error('live fights: the cap');
    const call = { telling: system.length > 20000, chars: system.length, fightRules: FIGHT_RULES.filter((r) => system.includes(r)).length, shop: system.includes('[MERCHANT_SHOP: Merchant='), artificer: system.includes('[ARTIFICER_LEARN_PLAN: Plan="Bag of Holding"]'), asked: String(body.messages.at(-1)?.content || '').slice(0, 400), raw: '' };
    calls.push(call);
    const res = await real(input, init);
    call.done = (async () => {
      for (const line of (await res.clone().text()).split('\n')) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        let o; try { o = JSON.parse(line.slice(5)); } catch { continue; }
        call.raw += o.choices?.[0]?.delta?.content || '';
        const u = o.usage || o.choices?.[0]?.usage;
        if (u) Object.assign(call, { input_tokens: u.prompt_tokens, output_tokens: u.completion_tokens, cached_tokens: u.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0 });
      }
      call.usd = call.input_tokens ? costOf(call) : res.ok ? HOLD : 0;
      fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), label: `${label}-fights`, usd: call.usd, input_tokens: call.input_tokens, output_tokens: call.output_tokens, cached_tokens: call.cached_tokens })}\n`);
    })();
    return res;
  };
  await imp('server/index.js');
  const D = await imp('server/database.js');
  if (path.resolve((await D.dbGet('PRAGMA database_list')).file).toLowerCase() !== path.resolve(db).toLowerCase()) throw new Error('NOT the throwaway database');
  const { validateDmMarkers } = await imp('server/services/markerSchemas.js');
  const session = await D.dbGet("SELECT id, character_id FROM dm_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  await D.dbRun('UPDATE characters SET current_hp = 40, max_hp = 40 WHERE id = ?', [session.character_id]);
  const fightOn = async () => !!(await D.dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ?', [session.id]));

  const turns = [];
  let die = 0;
  const turn = async (action) => {
    calls = [];
    const before = await fightOn();
    const res = await real(`http://127.0.0.1:${port}/api/dm-session/${session.id}/message`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    const body = await res.json().catch(() => ({}));
    await Promise.all(calls.map((c) => c.done));
    const meta = await D.dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [session.id]);
    const t = { action, status: res.status, fightBefore: before, fightAfter: await fightOn(), rolls: body.rollPrompts || [], read: body.narrative || JSON.stringify(body), shape: JSON.parse(meta?.metadata || '{}').prompt_shape || null,
      calls: calls.map(({ done: _d, ...c }) => ({ ...c, markers: c.telling ? (c.raw.match(/\[[A-Z][A-Z_]+(?::[^\]]*)?\]/g) || []) : [], bad: c.telling ? validateDmMarkers(c.raw).failures.map((f) => `${f.schemaKey}: ${(f.errors || []).map((e) => `${e.field} ${e.reason}`).join('; ')}`) : [] })) };
    turns.push(t);
    fs.writeFileSync(file, JSON.stringify({ scene: name, turns, enemies: (await D.dbAll('SELECT name, status, current_hp FROM combat_enemies WHERE session_id = ?', [session.id])).map((e) => ({ ...e })) }, null, 1));
    return t;
  };
  /** What a player would send next: the dice asked for, or a move. */
  const dice = (ask) => {
    const n = () => DICE[die++ % DICE.length];
    const several = ask.match(/(\d+) d20s/);
    if (several) return Array.from({ length: Number(several[1]) }, n).join(' ');
    if (/\bd20\b/i.test(ask)) return /two d20|2d20|both dice|twice|advantage/i.test(ask) ? `${n()} ${n()}` : String(n());
    const d = ask.match(/(\d+)d(\d+)/);
    const flat = ask.match(/Roll (\d+) for damage/);
    if (flat) return flat[1];
    return d ? String(Number(d[1]) * Math.ceil((Number(d[2]) + 1) / 2)) : String(n());
  };
  let last = null;
  const open = [...scene.open];
  let moves = 0;
  let fought = false;
  while (turns.length < MAX_TURNS && (!last || last.status === 200) && (!last || last.fightAfter || last.rolls.length || (!fought && open.length))) {
    fought ||= !!last?.fightAfter;
    if (!last || (!last.fightAfter && !last.rolls.length)) last = await turn(open.shift());
    else if (last.rolls.length) last = await turn(dice(last.rolls[0]));
    else last = await turn(scene.parley && moves++ >= scene.parleyAfter ? scene.parley : scene.fight);
  }
  if (!last.fightAfter) for (const a of scene.after) last = await turn(a);
}

if (process.env.FIGHT_JOB) {
  const j = JSON.parse(process.env.FIGHT_JOB);
  try { await play(j.name, j.db, j.file); } catch (e) { fs.appendFileSync(path.join(OUT, 'server.log'), `${e.stack}\n`); process.exit(1); }
  process.exit(0);
}
fs.mkdirSync(DIR, { recursive: true });
const jobs = [];
for (let n = 1; n <= (Number(runsArg) || 1); n++) for (const name of Object.keys(SCENES).filter((x) => !only || only.split(',').includes(x))) jobs.push({ name, db: path.join(DIR, `${name}-${n}.db`), file: path.join(DIR, `${name}-${n}.json`) });
await Promise.all(jobs.filter((j) => !fs.existsSync(j.file)).map((j) => new Promise((done) => {
  fs.copyFileSync(path.join(OUT, 'secrets.db'), j.db);
  spawn(process.execPath, [SELF, label], { cwd: HERE, stdio: 'ignore', env: { ...process.env, FIGHT_JOB: JSON.stringify(j) } }).on('exit', () => {
    for (const f of [j.db, `${j.db}-wal`, `${j.db}-shm`]) try { fs.rmSync(f); } catch { /* still held: throwaway */ }
    done();
  });
})));
for (const j of jobs) {
  if (!fs.existsSync(j.file)) { console.log(`${j.name}: NO RESULT`); continue; }
  const r = JSON.parse(fs.readFileSync(j.file, 'utf8'));
  const told = r.turns.flatMap((t) => t.calls.filter((c) => c.telling).map((c) => ({ ...c, t })));
  const started = r.turns.findIndex((t) => t.fightAfter);
  const inFight = told.filter((c) => c.t.fightBefore);
  console.log(`\n${label} ${path.basename(j.file, '.json')}: ${r.turns.length} turns, ${told.length} tellings, $${r.turns.flatMap((t) => t.calls).reduce((n, c) => n + (c.usd || 0), 0).toFixed(3)}; fight from turn ${started + 1 || 'never'}; all fight rules in ${inFight.filter((c) => c.fightRules === FIGHT_RULES.length).length} of ${inFight.length} calls during it; broken markers ${told.reduce((n, c) => n + c.bad.length, 0)} of ${told.reduce((n, c) => n + c.markers.length, 0)}; enemies ${r.enemies.map((e) => `${e.name} ${e.status}`).join(', ')}`);
  for (const [i, t] of r.turns.entries()) console.log(` ${i + 1}. ${t.fightAfter ? '⚔' : ' '} ${t.action.slice(0, 50)} | ${t.shape ? t.shape.reasons : '-'} | ${t.calls.filter((c) => c.telling).map((c) => `${c.chars}ch/${c.fightRules}/${c.cached_tokens}of${c.input_tokens}`).join(' ')} | ${t.calls.flatMap((c) => c.markers).map((m) => m.slice(0, 60)).join(' ')}${t.calls.flatMap((c) => c.bad).length ? ` BAD ${t.calls.flatMap((c) => c.bad)}` : ''}`);
}
console.log(`\nFolder spend $${spent().toFixed(4)} of $${CAP}.`);

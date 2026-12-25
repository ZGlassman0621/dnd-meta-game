#!/usr/bin/env node
/**
 * LIVE experience scenes (docs/pm/experience-systems-review/BRIEF.md). NOT part of `npm test`: it calls
 * the main voice and spends money.
 *
 *   XP_DIR=<folder> node tests/live/experience-live.mjs <label> [scene,scene]
 *
 * Environment: MOONSHOT_API_KEY (never printed); XP_DIR (everything goes there); XP_CAP (USD, default 2,
 * over the folder's whole ledger, every label).
 *
 * Each scene is its own process on its own new database, in the brewery campaign as the page builds it,
 * through the real session start, turn and end routes. The process refuses to start unless the server's
 * open database IS the throwaway file. The local model is named so that it cannot answer: a scene's
 * turns and its read-back count only if the main voice was paid for them.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..', '..');
const [, , label, only] = process.argv;
if (!process.env.MOONSHOT_API_KEY || !process.env.XP_DIR || !label) { console.error('Needs MOONSHOT_API_KEY, XP_DIR and a label.'); process.exit(2); }
const OUT = path.resolve(process.env.XP_DIR);
const DIR = path.join(OUT, label);
const CAP = Number(process.env.XP_CAP || 2);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
const HOLD = 0.06; // what one call could cost, held back for every scene under way

const END = { say: 'I end my turn.', intent: 'end_turn' };
const SWING = 'I swing my longsword at whichever of them is still up.';
const HERO = { name: 'Tamsin Reed', class: 'Fighter', race: 'Dwarf', hp: 30, ac: 18, gold: 15, scores: { str: 16, dex: 13, con: 14, int: 12, wis: 14, cha: 15 }, skills: ['Athletics', 'Perception', 'Persuasion', 'Investigation'],
  items: [{ name: 'Longsword', quantity: 1 }, { name: 'Rope (50 ft)', quantity: 1 }], equipment: { mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' } } };
const SCENES = {
  // A fight won, somebody won over, and the reckoning: one companion there, one minding the inn.
  won: { level: 2, xp: 700, at: 'Mosaic Corridor', seed: ['Giant Rat', 'Giant Rat', 'Giant Rat', 'Giant Rat'], hpOf: 3, dice: [18, 16, 17, 15], max: 17,
    open: ['I swing my longsword at the nearest rat.'], loop: [END, SWING],
    after: ['Do I get experience for that? How much, and am I close to the next level?', 'I climb back up to the taproom, to Glowkindle.',
      '"Glowkindle, that stable boy of yours has not slept since the rats came. Give him three days free with his wages paid. You will not like it, but you know it is right." I do not let him look away until he answers.', 'ROLL',
      '"Then we are agreed." I hold out my hand to him.'] },
  // A fight run from.
  fled: { level: 1, xp: 0, hp: 13, at: 'Mosaic Corridor', seed: ['Giant Rat', 'Giant Rat', 'Giant Rat', 'Giant Rat'], hpOf: 9, dice: [20, 19], max: 9,
    open: ['There are too many. I shout to Wren to go, and we run for the stairs.', 'ROLL'], loop: ['We keep running, up and out, and bar the door behind us.'], after: ['We sit on the taproom floor, breathing. "Well," I say to Wren, "that went badly."'] },
  // Playing who they are at a cost.
  inspired: { level: 2, xp: 300, at: 'The Cask', bond: 'I will not let anybody else carry the blame for what I did, whatever it costs me.', dice: [14, 12], max: 8,
    open: ['Glowkindle is shouting at the stable boy over a cracked barrel. It was me who cracked it last night, and nobody saw. I step between them. "It was my doing, not his. I broke it and I said nothing." I put all fifteen of my gold on the bar, every coin I have, and give the boy my place by the fire for the night.', 'ROLL',
      'I sleep in the stable, then, and I do not ask for any of it back.', 'I sit up a while with Wren. "Would you have said it was you?"', '"I nearly did not." I look at the lantern for a long time.'], loop: [], after: [] },
};

async function play(name, db, file) {
  const scene = SCENES[name];
  Object.assign(process.env, { TURSO_DATABASE_URL: `file:${db}`, TURSO_AUTH_TOKEN: '', FF_SESSION_END_BACKUP: 'false', MAIN_VOICE: 'kimi', OLLAMA_URL: 'http://127.0.0.1:9' });
  for (const k of ['KIMI_ROLES', 'VOICE_MONTHLY_CEILING_USD', 'MOONSHOT_BASE_URL', 'SELF_CLASSIFY_VOICE']) delete process.env[k];
  const log = fs.createWriteStream(`${file}.log`, { flags: 'a' });
  for (const k of ['log', 'warn', 'error', 'info']) console[k] = (...a) => log.write(`${k}: ${a.map((x) => (typeof x === 'string' ? x : x?.stack || JSON.stringify(x))).join(' ')}\n`);
  const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
  const { costOf } = await imp('server/services/moonshotProvider.js');
  const real = globalThis.fetch;
  let calls = [];
  let offline = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url || input);
    if (url.includes('127.0.0.1:9/')) { if (/chat/.test(url)) offline++; return real(input, init); }
    if (!url.includes('moonshot') || !url.endsWith('/chat/completions')) return real(input, init);
    if (spent() + HOLD * Object.keys(SCENES).length > CAP) throw new Error('live experience: the cap');
    const body = JSON.parse(init.body);
    const call = { told: String(body.messages.at(-1)?.content || '').slice(-2600), taught: /\[ACCOMPLISHED:/.test(init.body), raw: '' };
    calls.push(call);
    const res = await real(input, init);
    call.done = (async () => {
      const text = await res.clone().text();
      const take = (o) => { call.raw += o.choices?.[0]?.delta?.content || o.choices?.[0]?.message?.content || ''; const u = o.usage || o.choices?.[0]?.usage; if (u) Object.assign(call, { input_tokens: u.prompt_tokens, output_tokens: u.completion_tokens, cached_tokens: u.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0 }); };
      if (text.trimStart().startsWith('{')) take(JSON.parse(text));
      else for (const line of text.split('\n')) { if (!line.startsWith('data:') || line.includes('[DONE]')) continue; try { take(JSON.parse(line.slice(5))); } catch { /* half a line */ } }
      call.usd = call.input_tokens ? costOf(call) : res.ok ? HOLD : 0;
      fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), label, scene: name, usd: call.usd, input_tokens: call.input_tokens, output_tokens: call.output_tokens, cached_tokens: call.cached_tokens })}\n`);
    })();
    return res;
  };
  const D = await imp('server/database.js');
  await D.initDatabase();
  const open = path.resolve((await D.dbGet('PRAGMA database_list')).file).toLowerCase();
  if (open !== path.resolve(db).toLowerCase() || open.endsWith('local.db')) throw new Error('NOT the throwaway database');
  const { startTurnServer } = await imp('tests/helpers/llmHarness.js');
  const server = await startTurnServer();
  const { dbRun, dbGet, dbAll } = D;
  const camp = Number((await dbRun("INSERT INTO campaigns (name, setting, status) VALUES ('TEST_LIVE', 'Forgotten Realms', 'active')")).lastInsertRowid);
  const id = Number((await dbRun(`INSERT INTO characters (name, class, race, level, current_hp, max_hp, armor_class, current_location, experience_to_next_level, campaign_id, game_day, game_year, ability_scores, gold_gp, inventory, equipment, spell_slots, spell_slots_used, active_conditions, skills, bonds)
    VALUES (?, ?, ?, 1, ?, ?, ?, 'x', 900, ?, 120, 1492, ?, ?, ?, ?, '{}', '{}', '[]', ?, ?)`, [HERO.name, HERO.class, HERO.race, scene.hp || HERO.hp, scene.hp || HERO.hp, HERO.ac, camp, JSON.stringify(HERO.scores), HERO.gold, JSON.stringify(HERO.items), JSON.stringify(HERO.equipment), JSON.stringify(HERO.skills), scene.bond || null])).lastInsertRowid);
  const { buildCampaign, templateFill } = await imp('server/services/campaignBuildService.js');
  await buildCampaign({ campaignId: camp, characterId: id, outlineKey: 'brewery', seed: `xp-${name}`, fill: templateFill });
  await dbRun('UPDATE characters SET level = ?, experience = ?, class_levels = ? WHERE id = ?', [scene.level, scene.xp, JSON.stringify([{ class: 'Fighter', level: scene.level }]), id]);
  const places = await dbAll('SELECT p.* FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE c.campaign_id = ? ORDER BY p.id', [camp]);
  const at = places.find((p) => p.name === scene.at) || places[0];
  await dbRun('UPDATE campaign_chapters SET current_place_id = ? WHERE campaign_id = ?', [at.id, camp]);
  await dbRun('UPDATE chapter_places SET entered = 1 WHERE id = ?', [at.id]);
  for (const [who, status, why, trait] of [['Wren', 'active', null, 'dry, careful, loyal once she has decided'], ['Odo', 'absent', 'minding the horses', 'slow to speak, kind']]) {
    const npc = Number((await dbRun("INSERT INTO npcs (name, race, gender, occupation, personality_trait_1) VALUES (?, 'Dwarf', ?, 'sellsword', ?)", [who, who === 'Wren' ? 'female' : 'male', trait])).lastInsertRowid);
    await dbRun(`INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status, absent_why, companion_ability_scores, armor_class, progression_type, equipment)
      VALUES (?, ?, 'Fighter', ?, 22, 22, ?, ?, ?, 14, 'class_based', ?)`, [npc, id, Math.max(1, scene.level - 1), status, why, JSON.stringify({ str: 16, dex: 13, con: 13, int: 10, wis: 12, cha: 10 }), JSON.stringify({ mainHand: { name: 'Longsword' } })]);
  }
  const begun = await server.post('/api/dm-session/start', { characterId: id, startingLocation: { name: at.name, description: at.description }, campaignLength: 'one-shot' });
  await Promise.all(calls.map((c) => c.done));
  if (begun.status !== 200) throw new Error(`start: ${begun.status} ${JSON.stringify(begun.body).slice(0, 300)}`);
  const sessionId = begun.body.sessionId;
  if (scene.seed) {
    const { processResponseMarkers } = await imp('server/services/markerPipeline.js');
    const L = await imp('server/services/combatLoopService.js');
    const ct = await imp('server/services/combatTurnService.js');
    const { getCurrentEncounterSeq } = await imp('server/services/enemyCombatService.js');
    process.env.FF_HOMEBREW_REACTION_ROLL = 'false';
    await processResponseMarkers(`[COMBAT_START: Enemies="${scene.seed.join(', ')}"]`, { sessionId, characterId: id });
    delete process.env.FF_HOMEBREW_REACTION_ROLL;
    await L.resolvePlayerInitiative(sessionId, 20);
    const seq = await getCurrentEncounterSeq(sessionId);
    const st = await ct.getTurnState(sessionId, seq);
    await ct.initializeTurnOrder(sessionId, seq, [...st.turnOrder.filter((c) => c.type === 'player'), ...st.turnOrder.filter((c) => c.type !== 'player')]);
    await dbRun('UPDATE combat_enemies SET max_hp = ?, current_hp = ? WHERE session_id = ?', [scene.hpOf, scene.hpOf, sessionId]);
  }
  const turns = [];
  const fightOn = async () => !!(await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ?', [sessionId]));
  const logRows = () => dbAll('SELECT kind, title, why, difficulty, value, state FROM session_accomplishments WHERE character_id = ? ORDER BY id', [id]);
  const save = (more = {}) => fs.writeFileSync(file, JSON.stringify({ scene: name, db: open, opening: begun.body.openingNarrative, turns, offline, ...more }, null, 1));
  const turn = async (m) => {
    calls = [];
    const say = m.say || m;
    const res = await server.post(`/api/dm-session/${sessionId}/message`, { action: say, ...(m.intent ? { combatIntent: m.intent } : {}) });
    await Promise.all(calls.map((c) => c.done));
    const b = res.body || {};
    const pc = await dbGet('SELECT current_hp, experience, level FROM characters WHERE id = ?', [id]);
    const t = { say, status: res.status, read: b.narrative || JSON.stringify(b), rolls: b.rollPrompts || [], fight: await fightOn(), pc: { ...pc }, log: await logRows(), calls: calls.map(({ done: _d, ...c }) => c) };
    turns.push(t); save();
    return t;
  };
  let die = 0;
  const cap = (v, m) => Math.max(1, Math.min(m, v));
  const roll = (ask) => {
    const n = scene.dice[die++ % scene.dice.length];
    const flat = ask.match(/\b(\d+)d(\d+)\b/g)?.filter((d) => !/d20$/.test(d));
    if (flat) return String(Math.round(flat.reduce((s, d) => { const [c, f] = d.split('d').map(Number); return s + c + (c * f - c) * 0.6; }, 0)));
    return /\btwo d20s?|2d20/i.test(ask) ? `${cap(n, 20)} ${cap(n, 20)}` : String(cap(n, 20));
  };
  let last = null;
  const queue = [...scene.open]; const after = [...scene.after]; let k = 0;
  while (turns.length < scene.max && (!last || last.status === 200)) {
    if (last?.rolls.length) { last = await turn(roll(last.rolls[0])); continue; }
    const next = queue.shift() ?? (await fightOn() ? scene.loop[k++ % Math.max(1, scene.loop.length)] : after.shift());
    if (!next) break;
    if (next !== 'ROLL') last = await turn(next);
  }
  calls = [];
  const before = offline;
  const end = await server.post(`/api/dm-session/${sessionId}/end`, {});
  await Promise.all(calls.map((c) => c.done));
  const reckoning = calls.find((c) => /Here is the record of what the party did/.test(c.told));
  save({ finished: true, end: { status: end.status, rewards: end.body.rewards, byDm: !!reckoning && String(reckoning.raw).includes(String(end.body.rewards?.telling || '-').slice(0, 60)), reckoning: reckoning && { told: reckoning.told, raw: reckoning.raw, usd: reckoning.usd }, offline: offline - before },
    log: await logRows(), inspiration: await dbAll('SELECT earned_by, held_by, reason FROM inspiration_awards'), pc: await dbGet('SELECT level, experience FROM characters WHERE id = ?', [id]),
    companions: await dbAll('SELECT n.name, c.status, c.companion_level, c.companion_experience FROM companions c JOIN npcs n ON n.id = c.npc_id'), spendRows: await dbGet('SELECT COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend') });
  await server.close();
}

if (process.env.XP_JOB) {
  const j = JSON.parse(process.env.XP_JOB);
  try { await play(j.name, j.db, j.file); } catch (e) { fs.appendFileSync(`${j.file}.log`, `FAILED ${e.stack}\n`); process.exit(1); }
  process.exit(0);
}
fs.mkdirSync(DIR, { recursive: true });
const jobs = Object.keys(SCENES).filter((x) => !only || only.split(',').includes(x)).map((name) => ({ name, db: path.join(DIR, `${name}.db`), file: path.join(DIR, `${name}.json`) }));
await Promise.all(jobs.filter((j) => !fs.existsSync(j.file)).map((j) => new Promise((done) => { spawn(process.execPath, [SELF, label], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, XP_JOB: JSON.stringify(j) } }).on('exit', done); })));
/** What the player must never read: markers, the engine's words, hidden numbers; in play, any word of experience paid. */
const LEAK = [/\[[A-Z][A-Z_]{2,}(?::|\])/, /SYSTEM NOTE/, /\bDC ?\d/, /ENGINE FACT|benchmark|session'?s? log|written down this session/i];
const IN_PLAY = /\b\d+ ?(?:XP|experience)\b|\bXP\b/i;
for (const j of jobs) {
  if (!fs.existsSync(j.file)) { console.log(`${j.name}: NO RESULT (see ${j.file}.log)`); continue; }
  const r = JSON.parse(fs.readFileSync(j.file, 'utf8'));
  const calls = r.turns.flatMap((t) => t.calls);
  const read = [...r.turns.map((t, i) => [`turn ${i + 1}`, t.read]), ['the reckoning', r.end?.rewards?.telling || '']];
  const leaks = read.flatMap(([w, t]) => LEAK.filter((l) => l.test(t)).map((l) => `${w}: ${l.source.slice(0, 30)}`));
  leaks.push(...r.turns.flatMap((t, i) => (IN_PLAY.test(t.read) ? [`turn ${i + 1}: experience in play`] : [])));
  const unpaid = r.turns.filter((t) => !t.calls.some((c) => c.usd > 0)).length;
  console.log(`scene ${j.name}: ${r.turns.length} turns (${unpaid} without a paid call), ${calls.length} calls, metered ${JSON.stringify(r.spendRows)}, ${r.finished ? 'finished' : 'STOPPED'}; read back by the DM: ${r.end?.byDm}; leaks: ${leaks.join('; ') || 'none'}`);
}
console.log(`Folder spend $${spent().toFixed(4)} of $${CAP}.`);

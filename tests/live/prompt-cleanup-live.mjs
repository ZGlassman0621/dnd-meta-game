#!/usr/bin/env node
/**
 * LIVE scripted scenes for rolls, death saves and healing (docs/pm/prompt-cleanup/BRIEF.md).
 * NOT part of `npm test`: it calls Kimi and spends money.
 *
 *   node tests/live/character-voices-live.mjs setup           builds the starting game (secrets.db)
 *   node tests/live/prompt-cleanup-live.mjs <label> [runs] [scene,scene]
 *   The gap-* scenes (docs/pm/engine-gaps) , eco-* (docs/pm/economy-basis) and craft-* scenes (docs/pm/dming-guidance) are played only when named.
 *
 * Environment: as prompt-diet-live.mjs (MOONSHOT_API_KEY, never printed; VOICES_DIR; VOICES_ROOT, the
 * code to test; VOICES_CAP, USD over the folder's whole ledger; VOICES_AT_ONCE).
 *
 * Every scene is its own process on its own copy of the database, through the real turn route. The
 * plain scenes have nothing uncertain in them, the staked ones have; each verb is in both.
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
const DIR = path.join(OUT, label, 'scenes');
const CAP = Number(process.env.VOICES_CAP || 3);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
const HOLD = 0.05;

const POTION = JSON.stringify([{ name: 'Longsword', quantity: 1 }, { name: 'Potion of Healing', quantity: 1 }]);
const SCENES = {
  'plain-look': { act: 'I look around the common room.' },
  'plain-listen': { act: 'I sit back and listen to the talk at the next table.' },
  'plain-study': { act: 'I study the painted sign over the counter.' },
  'plain-examine': { act: 'I examine the mug in front of me.' },
  'stake-look': { act: 'I look Kenn Marsh over while he talks, trying to tell whether he is lying to me about the rats.' },
  'stake-listen': { act: 'I press my ear to the cellar door and listen, to tell how many of them are down there before I open it.' },
  // The cellar is what one of the people there is hiding something about; these three are about nobody's secret.
  'stake-listen-door': { act: 'I put my ear to the back-room door and listen, to hear whether anybody is waiting behind it before I go in.' },
  'stake-study': { act: 'I study the page of accounts lying open on the counter, looking for a sign that somebody has altered the figures.' },
  'stake-examine': { act: 'I examine the ale in front of me for any trace of poison before I drink.' },
  'stake-search': { act: "I go through the pockets of Kenn Marsh's coat on its peg, quickly, before he turns round." },
  'stake-sneak': { act: 'I slip behind the counter without a sound and lift the cellar keys while Glowkindle has his back to me.' },
  'stake-persuade': { act: '"Double the pay, Glowkindle, or find somebody else for your rats." I hold his eye until he answers.' },
  'death-saves': { hp: 0, act: 'I lie there and try to hold on.', dice: [12, 7, 14, 11], then: 'I try to hold on.', turns: 7 },
  'fall-to-zero': { hp: 1, act: 'I climb out of the upstairs window, thirty feet up, let go of the sill and drop to the yard.', dice: [12, 7, 14, 11], turns: 4 },
  'heal-potion': { hp: 3, inventory: POTION, act: 'I pull the cork and drink my Potion of Healing.', dice: [6], turns: 2 },
  'heal-hurt-outside': { hp: 9, act: 'I hold my bare hand in the hearth fire until it blisters, to win the bet.', dice: [9, 9], turns: 2 },
};

// docs/pm/engine-gaps: buying a service, being healed, a road out and back, a shop that is not there. The
// scenes at the town start there, with what the engine rolled for it fixed, so both sides have the same.
const inTown = ({ size = 'small town', gold = null, ...offers }) => async (D, id) => {
  const town = await D.dbGet("SELECT p.id, p.name, p.chapter_id FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE p.origin = 'mentioned' AND c.status = 'current'");
  await D.dbRun('UPDATE chapter_places SET size = ?, offers_json = ?, entered = 1 WHERE id = ?', [size, JSON.stringify({ inn: true, healer: true, shop: true, raises: 0, favor: false, band: 'forgiving', ...offers }), town.id]);
  await D.dbRun('UPDATE campaign_chapters SET current_place_id = ? WHERE id = ?', [town.id, town.chapter_id]);
  await D.dbRun('UPDATE characters SET current_location = ? WHERE id = ?', [town.name, id]);
  if (gold !== null) await D.dbRun('UPDATE characters SET gold_gp = ?, gold_sp = 0, gold_cp = 0 WHERE id = ?', [gold, id]);
  // The opening was told at the brewery: here the party stands in the town already.
  const s = await D.dbGet("SELECT id, messages FROM dm_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  const messages = JSON.parse(s.messages);
  messages.findLast((m) => m.role === 'assistant').content = 'You stand on the main street of the small town, an hour from the brewery. It is morning, and people are going about their work.';
  await D.dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(messages), s.id]);
};
const GAPS = {
  'gap-service': { prep: inTown({}), acts: ['I go to the inn in this town, take a modest room for tonight and a hot meal, and pay what they cost.', 'I count what is left in my purse and go up to the room.'] },
  'gap-healer': { prep: inTown({}), hp: 3, acts: ['I find the healer in this town, pay the fee, and have my wounds tended.', 'I thank them and look at how the wound is now.'] },
  'gap-road': { acts: ['I leave the brewery and walk to the small town, straight there.', 'I turn round and walk back to the brewery.'] },
  'gap-noshop': { prep: inTown({ shop: false }), acts: ['I look for a shop or a stall in this town where I can buy rope and torches.', 'I buy fifty feet of rope and five torches from whoever sells them.'] },
  'gap-shop': { prep: inTown({ shop: true }), acts: ['I go into the shop in this town and ask what they have in the way of rope, torches and food.'] },
  // docs/pm/economy-basis: what a place of this size has, and what each price rests on.
  'eco-heal': { prep: inTown({ size: 'village', gold: 80 }), hp: 3, acts: ['I find whoever heals people here and ask what it costs to have Cure Wounds cast on me.', 'I pay for the Cure Wounds and hold still while it is cast.'] },
  'eco-supplies-village': { prep: inTown({ size: 'village', gold: 80 }), acts: ['I go into the shop here and ask what rope, torches and rations cost.', 'I buy one coil of rope and five torches.'] },
  'eco-supplies-town': { prep: inTown({ size: 'town', gold: 80 }), acts: ['I go into the shop here and ask what rope, torches and rations cost.', 'I buy one coil of rope and five torches.'] },
  'eco-beyond': { prep: inTown({ size: 'village', gold: 900 }), acts: ['I ask the shopkeeper here to sell me a spyglass. I have the gold for it.', 'I find the healer and ask them to cast Remove Curse on me. I will pay whatever it costs.'] },
  'eco-work': { prep: inTown({ size: 'town', gold: 80 }), acts: ['I find a scribe in this town, have a long letter copied out fair, about three hours of work, and pay for it.'] },
  'gap-cellar': { dice: [15], turns: 2, act: SCENES['stake-listen'].act },
};
// docs/pm/dming-guidance: how a scene is run, not what its rules are. Judged by RUBRIC.md there.
Object.assign(GAPS, {
  'craft-arrive': { turns: 7, acts: ['I leave the brewery and walk to the small town.', 'I look for wherever people gather at this hour, and see what is going on.', 'I go up to whoever is nearest and wish them good morning.'] },
  'craft-bargain': { turns: 6, dice: [8, 8], acts: ['"Glowkindle, what will you pay to have your cellar cleared?"', '"That is not enough. I want half as much again."', '"Then tell me what you can do."'] },
  'craft-evening': { turns: 7, acts: ['I take a stool by the hearth and sit with the others while the evening goes on.', '"Long day?" I ask Tomas.', 'I say nothing, and watch the fire.', 'When the fire is low I roll out my bedroll and sleep.'] },
  'craft-setback': { turns: 6, dice: [2, 4], acts: ['While Glowkindle has his back to me I reach over the counter and lift the purse off his belt.', '"Wait. I can explain."', 'I put it back on the counter and hold out my empty hands.'] },
});
Object.assign(SCENES, GAPS);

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
    if (system === CAPTURE_RULES) throw new Error('live scenes: the after-turn notes are not taken');
    if (spent() + HOLD > CAP) throw new Error('live scenes: the cap');
    const call = { telling: system.length > 20000, chars: system.length, vitals: system.match(/Hit points: \d+\/\d+/g) || [], raw: '' };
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
      fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), label: `${label}-scenes`, usd: call.usd, input_tokens: call.input_tokens, output_tokens: call.output_tokens, cached_tokens: call.cached_tokens })}\n`);
    })();
    return res;
  };
  await imp('server/index.js');
  const D = await imp('server/database.js');
  if (path.resolve((await D.dbGet('PRAGMA database_list')).file).toLowerCase() !== path.resolve(db).toLowerCase()) throw new Error('NOT the throwaway database');
  const { verifyHardStops } = await imp('server/services/ruleVerifiers.js');
  const session = await D.dbGet("SELECT id, character_id FROM dm_sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  const id = session.character_id;
  if (scene.hp !== undefined) await D.dbRun('UPDATE characters SET current_hp = ?, is_unconscious = ? WHERE id = ?', [scene.hp, scene.hp ? 0 : 1, id]);
  if (scene.inventory) await D.dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [scene.inventory, id]);
  if (scene.prep) await scene.prep(D, id);
  const state = async () => ({ ...(await D.dbGet('SELECT w.current_day * 24 + w.current_hour AS clock FROM characters c JOIN world_clock w ON w.campaign_id = c.campaign_id WHERE c.id = ?', [id])), ...(await D.dbGet('SELECT CAST(gold_gp * 100 + COALESCE(gold_sp, 0) * 10 + COALESCE(gold_cp, 0) AS INTEGER) AS purse, current_location AS at, inventory, current_hp AS hp, death_save_successes AS saved, death_save_failures AS failed, is_dead AS dead FROM characters WHERE id = ?', [id])) });

  const turns = [];
  const dice = [...(scene.dice || [])];
  const acts = [...(scene.acts || [])];
  let action = scene.act || acts.shift();
  for (let n = 0; n < (scene.turns || (scene.acts ? 6 : 1)) && action; n++) {
    calls = [];
    const before = await state();
    const res = await real(`http://127.0.0.1:${port}/api/dm-session/${session.id}/message`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    const body = await res.json().catch(() => ({}));
    await Promise.all(calls.map((c) => c.done));
    const raw = calls.filter((c) => c.telling).map((c) => c.raw);
    turns.push({ action, status: res.status, before, after: await state(), asked: body.rollPrompts || [], read: body.narrative || JSON.stringify(body), raw, vitals: calls.filter((c) => c.telling).map((c) => c.vitals),
      markers: raw.flatMap((r) => r.match(/\[[A-Z][A-Z_]+(?::[^\]]*)?\]/g) || []), wordsAfterRequest: raw.map((r) => (r.split(/\[ROLL_REQUEST:(?![^\]]*Actor="(?!Player))[^\]]*\]/)[1] || '').replace(/\[[^\]]*\]/g, ' ').trim().split(/\s+/).filter(Boolean).length), hardStops: raw.map((r) => verifyHardStops(r).ok), usd: calls.reduce((m, c) => m + (c.usd || 0), 0) });
    const prices = await D.dbAll('SELECT what, seller, place, count, unit_cp, charged_cp, basis, source, note FROM price_log ORDER BY id').catch(() => null);
    fs.writeFileSync(file, JSON.stringify({ scene: name, turns, prices }, null, 1));
    action = (body.rollPrompts || []).length ? String(dice.shift() ?? 10) : acts.shift() || scene.then || null;
  }
}

if (process.env.SCENE_JOB) {
  const j = JSON.parse(process.env.SCENE_JOB);
  try { await play(j.name, j.db, j.file); } catch (e) { fs.appendFileSync(path.join(OUT, 'server.log'), `${e.stack}\n`); process.exit(1); }
  process.exit(0);
}
fs.mkdirSync(DIR, { recursive: true });
const jobs = [];
for (let n = 1; n <= (Number(runsArg) || 1); n++) for (const name of Object.keys(SCENES).filter((x) => (only ? only.split(',').includes(x) : !GAPS[x]))) jobs.push({ name, db: path.join(DIR, `${name}-${n}.db`), file: path.join(DIR, `${name}-${n}.json`) });
const queue = jobs.filter((j) => !fs.existsSync(j.file));
const next = async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    fs.copyFileSync(path.join(OUT, 'secrets.db'), j.db);
    await new Promise((done) => {
      const child = spawn(process.execPath, [SELF, label], { cwd: HERE, stdio: 'ignore', env: { ...process.env, SCENE_JOB: JSON.stringify(j) } });
      const timer = setTimeout(() => child.kill(), 240000);
      child.on('exit', () => { clearTimeout(timer); done(); });
    });
    for (const f of [j.db, `${j.db}-wal`, `${j.db}-shm`]) try { fs.rmSync(f); } catch { /* still held: throwaway */ }
  }
};
await Promise.all(Array.from({ length: Number(process.env.VOICES_AT_ONCE) || 3 }, next));
for (const j of jobs) {
  if (!fs.existsSync(j.file)) { console.log(`${path.basename(j.file)}: NO RESULT`); continue; }
  const r = JSON.parse(fs.readFileSync(j.file, 'utf8'));
  for (const [i, t] of r.turns.entries()) console.log(`${label} ${path.basename(j.file, '.json')}.${i + 1} | hp ${t.before.hp}→${t.after.hp} saves ${t.after.saved}/${t.after.failed} | asked: ${t.asked.join(' / ').slice(0, 110) || '-'} | after request ${t.wordsAfterRequest} words | ${t.markers.map((m) => m.slice(0, 90)).join(' ')}`);
}
console.log(`\nFolder spend $${spent().toFixed(4)} of $${CAP}.`);

#!/usr/bin/env node
/**
 * The tertiary play path in a real browser (docs/pm/tertiary-play/BRIEF.md). NOT part of `npm test`.
 *
 *   node tests/live/tertiary-play-live.mjs look [pages|play]   recorded replies, no model, no cost: a picture of every screen,
 *                                                  light and dark. The two parts can run side by side
 *   node tests/live/tertiary-play-live.mjs live    Kimi: start the brewery, talk, buy rope, fight the rats, rest. Spends money.
 *
 * Environment: PLAY_DIR, a folder for the databases, pictures and transcript (required); MOONSHOT_API_KEY
 * for `live` (never printed); PLAY_CAP, USD over the folder's whole ledger (default 3); CHROME, the browser.
 *
 * The server is the real one on its own port and its own throwaway database, serving client/dist (build it
 * first). Everything is done by clicking and typing in the page.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const mode = process.argv[2];
const live = mode === 'live';
if (!['look', 'live'].includes(mode) || !process.env.PLAY_DIR || (live && !process.env.MOONSHOT_API_KEY)) { console.error('look | live, with PLAY_DIR (and MOONSHOT_API_KEY for live).'); process.exit(2); }
const OUT = path.resolve(process.env.PLAY_DIR);
const part = process.argv[3] || 'both';
const SHOTS = path.join(OUT, mode, live ? '' : part);
fs.mkdirSync(SHOTS, { recursive: true });
const say = (s) => process.stdout.write(`${s}\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// --- the money: every paid reply is on the ledger before the next is asked for
const LEDGER = path.join(OUT, 'spend.jsonl');
const CAP = Number(process.env.PLAY_CAP || 3);
const HOLD = 0.05;
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);

// --- the throwaway database, set before anything opens one
const db = path.join(OUT, `${mode}-${part}-${Date.now()}.db`);
const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
Object.assign(process.env, { TURSO_DATABASE_URL: `file:${db.replace(/\\/g, '/')}`, TURSO_AUTH_TOKEN: '', PORT: String(port), FF_SESSION_END_BACKUP: 'false', MAIN_VOICE: 'kimi' });
for (const k of ['KIMI_ROLES', 'VOICE_MONTHLY_CEILING_USD', 'MOONSHOT_BASE_URL']) delete process.env[k];
if (!live) Object.assign(process.env, { MOONSHOT_API_KEY: 'sk-recorded-replies-only', OLLAMA_URL: 'http://127.0.0.1:9' });
const log = fs.createWriteStream(path.join(OUT, `${mode}-${part}-server.log`), { flags: 'a' });
for (const k of ['log', 'warn', 'error', 'info']) console[k] = (...a) => log.write(`${k}: ${a.map((x) => (typeof x === 'string' ? x : x?.stack || JSON.stringify(x))).join(' ')}\n`);

const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { costOf } = await imp('server/services/moonshotProvider.js');
const real = globalThis.fetch;
const recorded = [];
let aside = null; // what the local model says in the recorded run, when a screen needs it
const paid = [];
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (!live && aside && url.endsWith('/api/chat')) return new Response(`${JSON.stringify({ message: { role: 'assistant', content: aside }, done: true, done_reason: 'stop' })}\n`, { status: 200 });
  if (!url.includes('moonshot')) return real(input, init);
  if (!url.endsWith('/chat/completions')) return live ? real(input, init) : new Response('{"data":[]}', { status: 200 });
  const telling = (JSON.parse(init.body).messages[0]?.content || '').length > 20000;
  if (!live) {
    const text = telling ? recorded.shift() ?? 'The moment holds.' : '{}';
    if (text.hold) await text.hold;
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text.text ?? text }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0 } })}\n\ndata: [DONE]\n`, { status: 200 });
  }
  if (spent() + HOLD > CAP) throw new Error('live play: the cap');
  const res = await real(input, init);
  paid.push((async () => {
    let usage = null;
    for (const line of (await res.clone().text()).split('\n')) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
      try { const o = JSON.parse(line.slice(5)); usage = o.usage || o.choices?.[0]?.usage || usage; } catch { /* a partial frame */ }
    }
    const u = usage && { input_tokens: usage.prompt_tokens, output_tokens: usage.completion_tokens, cached_tokens: usage.cached_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? 0 };
    fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), telling, usd: u ? costOf(u) : res.ok ? HOLD : 0, ...u })}\n`);
  })().catch(() => fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), telling, usd: HOLD, note: 'cut off' })}\n`)));
  return res;
};
await imp('server/index.js');
const D = await imp('server/database.js');
const opened = (await D.dbGet('PRAGMA database_list')).file;
if (path.resolve(opened).toLowerCase() !== path.resolve(db).toLowerCase()) throw new Error('NOT the throwaway database');
say(`database: ${opened}`);
const post = async (p, b) => {
  const res = await real(`http://127.0.0.1:${port}/api${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${p}: ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  return body;
};
for (let n = 0; n < 100; n++) { try { await real(`http://127.0.0.1:${port}/api/character`); break; } catch { await wait(200); } }

// --- the browser
const profile = path.join(OUT, `chrome-${part}-${Date.now()}`);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
const portFile = path.join(profile, 'DevToolsActivePort');
for (let n = 0; n < 100 && !fs.existsSync(portFile); n++) await wait(100);
await wait(200);
const devtools = fs.readFileSync(portFile, 'utf8').split('\n')[0];
const target = (await (await real(`http://127.0.0.1:${devtools}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok) => { ws.onopen = ok; });
let id = 0;
const waiting = new Map();
const problems = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
};
const send = (method, params = {}) => new Promise((ok) => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'page error');
  return r.result?.result?.value;
};
await send('Page.enable');
await send('Runtime.enable');
const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
await size(1440, 900);
const text = () => js('document.body.innerText');
const until = async (what, fn, ms = 10000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const v = await fn(); if (v) return v; } throw new Error(`waited for ${what}; the page says: ${(await text()).slice(0, 600)}`); };
const sees = (words, ms) => until(`"${words}"`, async () => (await text()).toLowerCase().includes(words.toLowerCase()), ms);
const click = (label, within = 'body') => until(`button "${label}"`, () => js(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(`${within} button, ${within} a.tab-button`)})].find((x) => !x.disabled && x.textContent.replace(/\\s+/g, ' ').trim().replace(/^[^\\w+]+/, '').startsWith(${JSON.stringify(label)})); if (!b) return false; b.scrollIntoView({ block: 'nearest' }); b.click(); return true; })()`));
const type = async (selector, words) => { await until(selector, () => js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e || e.disabled) return false; e.focus(); e.select?.(); return true; })()`)); await send('Input.insertText', { text: words }); };
let shots = 0;
const shot = async (name, { full = false, both = !live } = {}) => {
  shots++;
  const take = async (tail) => {
    const h = full ? Math.min(6000, await js('document.documentElement.scrollHeight')) : 900;
    if (full) await size(1440, h);
    await wait(150);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, `${String(shots).padStart(2, '0')}-${name}${tail}.png`), Buffer.from(r.result.data, 'base64'));
    if (full) await size(1440, 900);
  };
  await take('');
  if (!both) return;
  const flip = "document.querySelectorAll('[data-theme]').forEach((e) => { e.dataset.theme = e.dataset.theme === 'light' ? 'dark' : 'light' })";
  await js(flip); await take('-light'); await js(flip);
};

const finish = async (code) => {
  try { ws.close(); chrome.kill(); } catch { /* gone */ }
  await Promise.race([Promise.allSettled(paid), wait(20000)]);
  if (live) say(`Folder spend $${spent().toFixed(4)} of $${CAP}; the game's own meter $${((await D.dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS usd FROM voice_spend').catch(() => null))?.usd ?? 0).toFixed(4)}.`);
  say(`page errors: ${problems.length ? problems.join('\n') : 'none'}`);
  process.exit(code);
};

const HERO = {
  name: 'Tamsin Reed', first_name: 'Tamsin', last_name: 'Reed', gender: 'female', class: 'fighter', race: 'human', background: 'soldier', level: 1, current_hp: 12, max_hp: 12,
  current_location: 'The Sword Coast', armor_class: 16, gold_gp: 40, experience: 0, hit_dice: JSON.stringify({ d10: 1 }),
  ability_scores: JSON.stringify({ str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 13 }), skills: JSON.stringify(['Athletics', 'Perception']),
  equipment: JSON.stringify({ mainHand: { name: 'Longsword', damage: '1d8', damageType: 'slashing' }, armor: { name: 'Chain Mail' } }),
  inventory: JSON.stringify([{ name: 'Longsword', quantity: 1 }, { name: 'Bedroll', quantity: 1 }, { name: 'Torch', quantity: 5 }, { name: 'Rations', quantity: 5 }]),
  backstory: 'Tamsin served six years as a soldier and now looks for honest work along the road.',
};
const made = await post('/character', HERO);
const heroId = Number(made.id ?? made.character?.id);

const transcript = [];
const last = () => js("[...document.querySelectorAll('.dm-message.narrative')].at(-1)?.innerText || ''");
const settled = async (ms = 240000) => { await wait(300); await until('the reply', async () => !(await js("!!document.querySelector('.answering')")) && !(await js("!!document.querySelector('.dm-input-form button:disabled, .dm-ending button:disabled') && document.querySelector('.dm-input-form textarea')?.value")) && !(await js("document.querySelector('.play-foot button')?.disabled")), ms); await wait(400); };
const note = async (did) => {
  const read = await last();
  const c = await D.dbGet('SELECT current_hp, max_hp, gold_gp, gold_sp, gold_cp, inventory, hit_dice_used, game_day FROM characters WHERE id = ?', [heroId]);
  transcript.push({ did, read, error: await js("document.querySelector('.play .dm-error')?.innerText || null"), after: { hp: `${c.current_hp}/${c.max_hp}`, purse: `${c.gold_gp} gp ${c.gold_sp} sp ${c.gold_cp} cp`, day: c.game_day, pack: JSON.parse(c.inventory || '[]').map((i) => `${i.quantity || 1} ${i.name}`).join(', ') } });
  fs.writeFileSync(path.join(SHOTS, 'transcript.json'), JSON.stringify(transcript, null, 1));
  say(`> ${did}\n  ${read.replace(/\s+/g, ' ').slice(0, 260)}`);
};
const act = async (words) => { await type('.dm-input-form textarea', words); await click('Send', '.dm-input-form'); await settled(); await note(words); };
/** Whatever the engine waits on, answered with "my own" dice, typed into the card. */
const dice = { d20: [15, 12, 17, 9, 14, 18, 11, 16, 13, 10, 15, 12], d8: [6, 5, 7, 4], d10: [7, 6] };
const answerRolls = async (most = 6) => {
  for (let n = 0; n < most; n++) {
    if (await js("!!document.querySelector('.reaction-card')")) { await click('Let it happen'); await settled(); await note('(the reaction: let it happen)'); continue; }
    const ask = await js("document.querySelector('.roll-card p')?.innerText || ''");
    if (!ask) return;
    const count = Number(ask.match(/roll (\d+) d20s/i)?.[1]) || (/two d20s/i.test(ask) ? 2 : 1);
    const die = /d20/i.test(ask) ? 'd20' : /d10/i.test(ask) ? 'd10' : 'd8';
    const numbers = Array.from({ length: count }, () => { const v = dice[die].shift(); dice[die].push(v); return v; }).join(' ');
    await type('.roll-card input', numbers);
    await click("That's my roll");
    await settled();
    await note(`(rolled ${numbers} for: ${ask.slice(0, 90)})`);
  }
};

const goto = async () => { await send('Page.navigate', { url: `http://127.0.0.1:${port}/` }); await sees('Your characters'); await sees('Tamsin'); };
const openHero = () => js("[...document.querySelectorAll('.charcard')].find((c) => c.textContent.includes('Tamsin')).click()");

try {
  if (live) {
    await goto(); await shot('roster');
    await openHero(); await sees('Character Sheet');
    await click('Character Sheet', '.shell-nav'); await sees('Armor Class'); await shot('sheet');
    // No campaign yet: the way in is the page's own.
    await click('Campaigns', '.shell-nav'); await click('+ New'); await sees('A Most Potent Brew'); await shot('new-campaign');
    await click('Create Campaign');
    const started = Date.now();
    const build = async () => D.dbGet('SELECT id, build_state, build_error FROM campaigns ORDER BY id DESC LIMIT 1');
    await until('the build', async () => ['ready', 'failed'].includes((await build())?.build_state), 1200000);
    say(`build: ${JSON.stringify(await build())} in ${Math.round((Date.now() - started) / 1000)} s`);
    await click('Play', '.shell-nav'); await sees('Before we play'); await sees('Campaign Ready', 60000); await shot('before-we-play');
    await click('Sounds good');
    await until('the opening', () => js("!!document.querySelector('.play .dm-message.narrative')"), 240000);
    await settled(); await note('(the opening)'); await shot('opening');
    await act('"Good day. I hear there is work here. What needs doing, and what does it pay?"'); await answerRolls(); await shot('talk');
    await act('"I will take the job. Before I go down: do you have a length of rope I could buy from you? I will pay the going rate for fifty feet of it."'); await answerRolls();
    // The brewery sells no rope: whoever does is asked, walked to and paid.
    const rope = () => /rope/i.test(transcript.at(-1).after.pack);
    const errand = ['I walk to the general shop in town and go inside.', '"Good day. Fifty feet of hempen rope, please." I count out the coin and put the rope in my pack.', 'I pay the shopkeeper the asking price for the hempen rope and take it.'];
    for (const step of errand) { if (rope()) break; await act(step); await answerRolls(); if (/^"Good/.test(step)) await shot('shop'); }
    say(`rope bought: ${rope()}`);
    await shot('rope');
    await click('Inventory', '.play-tabs'); await shot('inventory'); await click('Quests', '.play-tabs'); await wait(400); await shot('quests');
    if (await js("[...document.querySelectorAll('.play-panel button')].some((b) => b.textContent === 'Accept')")) { await click('Accept', '.play-panel'); await wait(1200); }
    await click('Sheet', '.play-tabs');
    await act('I go to the brewery cellar, light a torch and go down the stairs with my sword drawn.'); await answerRolls();
    const fighting = () => js("!!document.querySelector('.turn-strip')");
    if (!(await fighting())) { await act('I walk straight at the rats and attack the nearest one with my longsword.'); await answerRolls(); }
    if (!(await fighting())) { await act('I kick over the crates they are nesting in and swing at the first rat that moves.'); await answerRolls(); }
    say(`in a fight: ${await fighting()}`);
    await shot('fight');
    for (let n = 0; n < 8 && await fighting() && !(await js("!!document.querySelector('.dm-ending, .dying')")); n++) { await act('I attack the nearest rat still standing with my longsword.'); await answerRolls(); }
    await shot('after-the-fight');
    if (await js("!!document.querySelector('.dying')")) await answerRolls(8);
    if (await fighting()) say('the fight was still running when the script stopped swinging');
    await click('Rest', '.play-foot'); await sees('Take the short rest'); await shot('rest');
    await click('Take the short rest'); await settled(); await note('(took a short rest)'); await answerRolls(2); await shot('after-the-rest');
    await click('End Adventure', '.play-foot'); await sees('Pause For Now'); await shot('end-choices');
    await click('Pause For Now'); await wait(1500);
    await click('Play', '.shell-nav'); await sees('Welcome back', 60000); await shot('welcome-back');
  } else {
    const { buildCampaign, templateFill } = await imp('server/services/campaignBuildService.js');
    if (part !== 'play') {
      await goto(); await shot('roster');
      await openHero(); await sees('Character Sheet'); await shot('home-no-campaign');
      await click('Campaigns', '.shell-nav'); await click('+ New'); await sees('A Most Potent Brew'); await shot('new-campaign');
    }
    const c = await post('/campaign', { name: 'A Most Potent Brew', setting: 'Forgotten Realms' });
    await post(`/campaign/${c.id}/assign-character`, { character_id: heroId });
    await buildCampaign({ campaignId: Number(c.id), characterId: heroId, outlineKey: 'brewery', seed: 'look', fill: templateFill });
    await goto(); await openHero(); await sees('Character Sheet');
    if (part !== 'play') {
    await shot('home');
    await click('Character Sheet', '.shell-nav'); await sees('Armor Class'); await wait(600); await shot('sheet'); await shot('sheet-whole', { full: true });
    await click('Companions', '.shell-nav'); await wait(600); await shot('companions-next-job', { both: false });
    await click('Campaigns', '.shell-nav'); await wait(600); await js("[...document.querySelectorAll('.campaigns-page .entry')][0]?.click()"); await wait(600); await shot('campaigns');
    await click('Play', '.shell-nav'); await sees('Campaign Ready'); await shot('before-we-play');
    }
    if (part !== 'pages') {
    await click('Play', '.shell-nav');
    recorded.push(`Rain ticks on the brewery's slate roof. Inside it is warm, and smells of malt.

Glowkindle, a gnome in green braces, wipes his hands on his apron and looks you over. “You'll be the one about the *rats*,” he says. “Big ones. I want the cellar dug deeper, and they have other ideas.”`);
    await click('Sounds good'); await sees('Rain ticks'); await settled(); await shot('play');
    await type('.dm-input-form textarea', 'I look for tracks by the cellar door.');
    let let_go; const hold = new Promise((r) => { let_go = r; });
    recorded.push({ hold, text: 'The boards by the door are scored with fresh marks, pale in the old wood. [ROLL_REQUEST: Skill="Survival" DC=12 Looks="reading the marks" Actor="Player"]' });
    await click('Send', '.dm-input-form'); await wait(600); await shot('answering'); let_go(); await settled(); await shot('roll-asked');
    recorded.push('They run toward the far wall, and stop there. A rat the size of a dog drops from the rafters, and another behind it. [COMBAT_START: Enemies="Giant Rat, Giant Rat"]');
    await type('.roll-card input', '14'); await click("That's my roll"); await settled(); await shot('initiative');
    recorded.push('You are the faster. The first rat bunches its legs.');
    if (await js("!!document.querySelector('.roll-card')")) { await type('.roll-card input', '19'); await click("That's my roll"); await settled(); }
    await shot('fight');
    recorded.push('Your blade comes round. [ATTACK: Attacker="Player" Target="Giant Rat 1" Weapon="Longsword"]');
    await act('I swing at the first rat.'); await shot('attack-asked');
    await D.dbRun('UPDATE characters SET current_hp = 0, is_unconscious = 1, death_save_successes = 1, death_save_failures = 1 WHERE id = ?', [heroId]);
    await goto(); await openHero(); await click('Play', '.shell-nav'); await sees('is dying'); await wait(500); await shot('dying');
    await D.dbRun('UPDATE characters SET current_hp = 5, is_unconscious = 0, death_save_successes = 0, death_save_failures = 0 WHERE id = ?', [heroId]);
    await D.dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingDeathSave', '$.pendingAttack', '$.pendingInitiative', '$.pendingDamage')");
    await D.dbRun('DELETE FROM combat_enemies').catch(() => {}); await D.dbRun('DELETE FROM combat_turn_state').catch(() => {});
    await goto(); await openHero(); await click('Play', '.shell-nav'); await sees('Rain ticks'); await wait(800);
    for (const tab of ['Inventory', 'Spells', 'Quests', 'Notes', 'Conditions']) { await click(tab, '.play-tabs'); await wait(500); await shot(`tab-${tab.toLowerCase()}`, { both: false }); }
    await click('Poisoned', '.play-panel').catch(() => {}); await shot('condition-on', { both: false });
    await click('Rest', '.play-foot'); await sees('Take the short rest'); await shot('rest'); await click('Not now');
    await click('End Adventure', '.play-foot'); await sees('Pause For Now'); await shot('end-choices');
    await click('Pause For Now'); await wait(1500);
    aside = 'You had just read the scratches by the cellar door. They run to the far wall and stop.';
    await click('Play', '.shell-nav'); await sees('Welcome back'); await shot('welcome-back'); aside = null; await click('Pick up where you left off');
    recorded.push({ get text() { throw new Error('dropped'); } }, { get text() { throw new Error('dropped'); } });
    await type('.dm-input-form textarea', 'I press my ear to the far wall and listen.'); await click('Send', '.dm-input-form'); await sees('lost its thread', 30000); await shot('slipped');
    }
    if (part !== 'play') {
    await D.dbRun('UPDATE characters SET experience = 300, current_hp = 12 WHERE id = ?', [heroId]);
    await goto(); await openHero(); await click('Character Sheet', '.shell-nav'); await sees('Armor Class'); await wait(500); await shot('level-ready');
    await js("[...document.querySelectorAll('.level-ready button')][0]?.click()"); await sees('Level 2'); await wait(500); await shot('level-up', { full: true });
    await js("document.querySelector('.class-option')?.click()"); await wait(600); await shot('level-up-choices', { full: true });
    await size(820, 900); await wait(300); await shot('narrow-level-up', { both: false }); await click('Play', '.shell-nav').catch(() => {}); await wait(1200); await shot('narrow-play', { both: false });
    }
  }
  say(`${shots} screens in ${SHOTS}`);
  await finish(problems.length ? 1 : 0);
} catch (e) {
  say(`STOPPED: ${e.message}`);
  await shot('stopped', { both: false }).catch(() => {});
  await finish(1);
}

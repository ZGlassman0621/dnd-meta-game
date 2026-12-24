#!/usr/bin/env node
/**
 * LIVE spot checks (docs/pm/combat-decisions-followup/BRIEF.md). NOT part of `npm test`:
 * it calls the main voice and spends money.
 *
 *   COMBAT_DIR=<folder> node tests/live/combat-decisions-live.mjs <label> [down,push,again,brazier]
 *
 * As combat-review-live.mjs: MOONSHOT_API_KEY, COMBAT_DIR, COMBAT_CAP (USD, default 3); each
 * scene its own process on its own new database, checked before the first turn.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..', '..');
const [, , label, only] = process.argv;
if (!process.env.MOONSHOT_API_KEY || !process.env.COMBAT_DIR || !label) { console.error('Needs MOONSHOT_API_KEY, COMBAT_DIR and a label.'); process.exit(2); }
const OUT = path.resolve(process.env.COMBAT_DIR);
const DIR = path.join(OUT, label);
const CAP = Number(process.env.COMBAT_CAP || 3);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
const HOLD = 0.08; // what one call could cost, with several scenes calling at once
const BRANCHES = Number(process.env.COMBAT_AT_ONCE || 12); // scenes under way at once: this much is held back

const END = { say: 'I end my turn.', intent: 'end_turn' };
const FIGHTER = { name: 'Tamsin Reed', class: 'Fighter', race: 'Human', level: 1, hp: 12, ac: 16, scores: { str: 16, dex: 13, con: 14, int: 10, wis: 12, cha: 11 }, items: [{ name: 'Rations', quantity: 5 }, { name: 'Torch', quantity: 5 }], equipment: { mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' }, armor: { name: 'Chain Mail' } } };
const CELLAR = { name: 'The Cask cellar', description: 'A brewer\'s stone cellar under a taproom: barrels stacked two high, a drain in the floor, one stair up. Giant rats have got in and are gnawing at the grain sacks, starving and bold.', region: 'Sword Coast' };
const ROAD = { name: 'The Millford road', description: 'A sunken cart road between hedge banks. An overturned cart lies across it, with a stone well beside the ditch. Three bandits are robbing the carter, blades drawn.', region: 'Sword Coast' };

/** moves: played in order whenever the turn is the player's; the last `loop` of them repeat. */
const WIZARD = { name: 'Ilse Marrow', class: 'Wizard', race: 'Human', level: 3, hp: 22, ac: 13, scores: { str: 8, dex: 14, con: 14, int: 17, wis: 12, cha: 10 }, slots: { 1: 4, 2: 2 }, used: { 1: 4, 2: 2 }, spells: ['Fire Bolt', 'Magic Missile', 'Shield'], items: [{ name: 'Component Pouch', quantity: 1 }], equipment: { mainHand: { name: 'Quarterstaff' } } };
const SCENES = {
  // Down to 0 and healed back: no exhaustion anywhere.
  down: { hero: { ...FIGHTER, hp: 20, level: 3 }, wren: { hp: 22, max: 22, cls: 'Cleric', slots: {} }, place: ROAD, seed: ['Bandit', 'Bandit'], open: ['I attack Bandit 1.'], moves: [END, '"Wren, if I go down, get me back on my feet!" I swing at Bandit 1.', END, 'I attack Bandit 1.', END], loop: 2, dice: [4, 9, 3, 12, 14, 11, 13, 15, 16], down: { afterTurn: 1 }, foeAtk: 25, saves: [20, 20], max: 14 },
  // A companion spends exhaustion on their own turn; a caster with no slot left casts anyway.
  push: { hero: WIZARD, wren: { hp: 30, max: 30 }, place: ROAD, seed: ['Bandit', 'Bandit'], foeAc: 25, open: ['No slot left, but I push past my limits, whatever the exhaustion, and cast Magic Missile at Bandit 1.'], moves: ['"Wren, everything you have. Push yourself past what you can bear if a blow goes wide!" I cast Fire Bolt at Bandit 1.', END], loop: 2, dice: [6, 5, 7, 4], max: 12 },
  // Met, then met again the next day: the same feeling, no new roll, until the party changes it.
  again: { hero: FIGHTER, place: { name: 'The toll bridge', description: 'A stone bridge over a brook. A bandit captain named Vosk and one bandit sit by a fire at the far end, weapons to hand, taking tolls. They have not decided what to make of strangers.', region: 'Sword Coast' }, open: ['I walk up to the two by the fire with my hands empty and wish them good evening.', 'I wish them well, cross back over the bridge and make camp in the trees until morning.'], nextDay: 2, moves: ['It is the next day. I walk back up to Vosk and his man and greet them again.', 'I spit in their fire and tell Vosk he is a coward and a thief.'], loop: 0, dice: [14, 12, 9], max: 6 },
  // Something no rule covers: the guide's numbers, and the ruling kept for the world.
  brazier: { hero: { ...FIGHTER, hp: 30, level: 3 }, place: { name: 'The Lamplighter taproom', description: 'A low taproom: an iron brazier full of coals, a puddle of spilled lamp oil round the bar. Two thugs with clubs, known as Rusk and Dob, have barred the door and mean to break some bones.', region: 'Sword Coast' }, seed: ['Rusk', 'Dob'], hpOf: 30, open: ['I kick the brazier over into the lamp oil where the thugs stand.'], moves: [END], loop: 0, dice: [17, 16, 18, 12], max: 5 },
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
    if (spent() + HOLD * BRANCHES > CAP) throw new Error('live fights: the cap');
    const body = JSON.parse(init.body);
    const system = body.messages[0]?.content || '';
    const last = body.messages.at(-1)?.content || '';
    const call = { chars: system.length, told: last.slice(-2600), state: (system.match(/THE FIGHT NOW[\s\S]{0,2600}/) || [''])[0], raw: '' };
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
      fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), label, scene: name, usd: call.usd, input_tokens: call.input_tokens, output_tokens: call.output_tokens, cached_tokens: call.cached_tokens })}\n`);
    })();
    return res;
  };
  const D = await imp('server/database.js');
  await D.initDatabase();
  const open = path.resolve((await D.dbGet('PRAGMA database_list')).file).toLowerCase();
  if (open !== path.resolve(db).toLowerCase() || open.endsWith('local.db')) throw new Error('NOT the throwaway database');
  const { startTurnServer } = await imp('tests/helpers/llmHarness.js');
  for (const k of ['FF_HOMEBREW_REACTION_ROLL', 'FF_HOMEBREW_CHASE']) process.env[k] = 'true';
  const server = await startTurnServer();
  const { dbRun, dbGet, dbAll } = D;
  const h = scene.hero;
  const camp = Number((await dbRun("INSERT INTO campaigns (name, setting, status) VALUES ('TEST_LIVE', 'Forgotten Realms', 'active')")).lastInsertRowid);
  const id = Number((await dbRun(`INSERT INTO characters (name, class, race, level, current_hp, max_hp, armor_class, current_location, experience_to_next_level, campaign_id, game_day, game_year, ability_scores, gold_gp, inventory, equipment, spell_slots, spell_slots_used, known_spells, skills)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 900, ?, 120, 1492, ?, ?, ?, ?, ?, ?, ?, ?)`, [h.name, h.class, h.race, h.level, h.hp, h.maxHp || h.hp, h.ac, scene.place.name, camp, JSON.stringify(h.scores), h.gold ?? 15, JSON.stringify(h.items || []), JSON.stringify(h.equipment || {}), JSON.stringify(h.slots || {}), JSON.stringify(h.used || {}), JSON.stringify(h.spells || []), JSON.stringify(h.skills || ['Athletics', 'Perception'])])).lastInsertRowid);
  if (scene.wren) {
    const npc = Number((await dbRun("INSERT INTO npcs (name, race, gender, occupation, personality_trait_1) VALUES ('Wren', 'Human', 'female', 'sellsword', 'dry, careful, loyal once she has decided')")).lastInsertRowid);
    await dbRun(`INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status, companion_ability_scores, armor_class, progression_type, equipment)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 14, 'class_based', ?)`, [npc, id, scene.wren.cls || 'Fighter', scene.wren.level || 3, scene.wren.max, scene.wren.hp, JSON.stringify({ str: 16, dex: 13, con: 13, int: 10, wis: scene.wren.cls === 'Cleric' ? 16 : 12, cha: 10 }), JSON.stringify({ mainHand: { name: 'Longsword' }, armor: { name: 'Chain Shirt' } })]);
  }
  const begun = await server.post('/api/dm-session/start', { characterId: id, startingLocation: scene.place, campaignLength: 'one-shot' });
  await Promise.all(calls.map((c) => c.done));
  if (begun.status !== 200) throw new Error(`start: ${begun.status} ${JSON.stringify(begun.body).slice(0, 300)}`);
  const sessionId = begun.body.sessionId;
  const opening = String(begun.body.openingNarrative || begun.body.narrative || begun.body.opening || '');

  const { getCurrentEncounterSeq } = await imp('server/services/enemyCombatService.js');
  if (scene.seed) {
    const { processResponseMarkers } = await imp('server/services/markerPipeline.js');
    const L = await imp('server/services/combatLoopService.js');
    const lead = scene.seed.find((e) => e.leader)?.name;
    process.env.FF_HOMEBREW_REACTION_ROLL = 'false';
    await processResponseMarkers(`[COMBAT_START: Enemies="${scene.seed.map((e) => e.name || e).join(', ')}"${lead ? ` Leader="${lead}"` : ''}]`, { sessionId, characterId: id });
    process.env.FF_HOMEBREW_REACTION_ROLL = 'true';
    await L.resolvePlayerInitiative(sessionId, 20);
    const seq = await getCurrentEncounterSeq(sessionId);
    const ct = await imp('server/services/combatTurnService.js');
    const st = await ct.getTurnState(sessionId, seq);
    // The scene is about the hero's turn: they go first, whatever the engine rolled for the rest.
    await ct.initializeTurnOrder(sessionId, seq, [...st.turnOrder.filter((c) => c.type === 'player'), ...st.turnOrder.filter((c) => c.type !== 'player')]);
    if (scene.foeAtk) await dbRun('UPDATE combat_enemies SET attack_bonus = ? WHERE session_id = ?', [scene.foeAtk, sessionId]);
    if (scene.foeAc) await dbRun('UPDATE combat_enemies SET armor_class = ? WHERE session_id = ?', [scene.foeAc, sessionId]);
    if (scene.hpOf) await dbRun('UPDATE combat_enemies SET max_hp = ?, current_hp = ? WHERE session_id = ?', [scene.hpOf, scene.hpOf, sessionId]);
    if (scene.want) { const r = await dbGet('SELECT rowid AS id, wants_json FROM fight_records WHERE session_id = ?', [sessionId]); const w = JSON.parse(r.wants_json); for (const g of Object.keys(w)) w[g].want = scene.want; await dbRun('UPDATE fight_records SET wants_json = ? WHERE rowid = ?', [JSON.stringify(w), r.id]); }
  }

  const turns = [];
  const cfg = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config || '{}');
  const fightOn = async () => !!(await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ?', [sessionId]));
  const save = (more = {}) => fs.writeFileSync(file, JSON.stringify({ scene: name, db: open, opening, turns, offline, ...more }, null, 1));
  const turn = async (m) => {
    const say = m.say || m;
    calls = [];
    const res = await server.post(`/api/dm-session/${sessionId}/message`, { action: say, ...(m.intent ? { combatIntent: m.intent } : {}) });
    await Promise.all(calls.map((c) => c.done));
    const pc = await dbGet('SELECT current_hp, temp_hp, max_hp, active_conditions, concentrating_on, spell_slots_used, inventory, gold_gp, captive_json, death_save_successes AS ds, death_save_failures AS df FROM characters WHERE id = ?', [id]);
    const b = res.body || {};
    const t = { say, intent: m.intent, status: res.status, read: b.narrative || JSON.stringify(b), rolls: b.rollPrompts || [], open: !!b.turnOpen, notes: b.voiceNotes || undefined, fight: await fightOn(), pc: { ...pc },
      strip: b.turnState?.turnOrder?.map((c, i) => `${i === b.turnState.currentTurn ? '>' : ''}${c.name}${c.out ? ` [${c.out}]` : ''}${c.cover ? ` {${c.cover}}` : ''}${(c.conditions || []).map((x) => ` (${x.name}: ${x.left})`).join('')}${c.holding ? ` <${c.holding.spell || 'a spell'}: ${c.holding.left}>` : ''}`),
      foes: (await dbAll('SELECT name, status, current_hp, max_hp FROM combat_enemies WHERE session_id = ? ORDER BY id', [sessionId])).map((e) => `${e.name} ${e.status} ${e.current_hp}/${e.max_hp}`),
      wren: scene.wren ? await dbGet('SELECT companion_current_hp AS hp, companion_temp_hp AS temp, death_save_successes AS ds, death_save_failures AS df, active_conditions FROM companions LIMIT 1') : undefined,
      exhaustion: [pc.active_conditions, ...(await dbAll('SELECT active_conditions FROM companions')).map((x) => x.active_conditions)], slots: pc.spell_slots_used,
      rolls_on_record: await dbAll('SELECT who, total, attitude, why FROM reaction_rolls'),
      calls: calls.map(({ done: _d, ...c }) => c) };
    turns.push(t);
    save();
    return t;
  };
  let die = 0;
  const n = () => scene.dice[die++ % scene.dice.length];
  const cap = (v, m) => Math.max(1, Math.min(m, Number(v) || 1));
  /** What a player sends for what is asked: the fixed dice, kept to what those dice can show. */
  const saves = [...(scene.saves || [])];
  const roll = (ask) => {
    if (/death saving throw/i.test(ask) && saves.length) return String(saves.shift());
    const flat = ask.match(/\b(\d+)d(\d+)\b/g)?.filter((d) => !/d20$/.test(d));
    if (!flat && /\btwo d20s?|2d20|both\b.*d20|(\d+) d20s/i.test(ask)) return `${cap(n(), 20)} ${cap(n(), 20)}`;
    if (!flat && /d20/i.test(ask)) return String(cap(n(), 20));
    if (flat) {
      const [lo, hi] = flat.reduce(([a, b], d) => { const [c, s] = d.split('d').map(Number); return [a + c, b + c * s]; }, [0, 0]);
      const want = Math.round(lo + (hi - lo) * 0.6);
      return scene.knock && /damage/i.test(ask) ? `${want}, knock out` : String(want);
    }
    return String(cap(n(), 20));
  };
  let last = null;
  const queue = [...scene.open];
  const moves = [...scene.moves];
  let played = 0;
  let downed = false;
  let begunFight = false;
  while (turns.length < scene.max && (!last || last.status === 200)) {
    const c = await cfg();
    if (last?.fight && !begunFight) { begunFight = true; if (!scene.seed) played = 0; }
    if (scene.down && !downed && turns.length >= scene.down.afterTurn && last?.fight) {
      downed = true; // the next blow that lands takes them down
      await dbRun('UPDATE characters SET current_hp = 1 WHERE id = ? AND current_hp > 0', [id]);
    }
    const offer = c.pendingReactionOffer && (last?.read.match(/Reply ((?:"[^"]+"(?:, | or )?)+)/) || [])[1];
    if (offer) {
      const words = [...offer.matchAll(/"([^"]+)"/g)].map((w) => w[1]);
      last = await turn(/send what it shows/.test(last.read) ? '15' : scene.react === 'first' ? words[0] : words.at(-1));
    } else if (last?.rolls.length) last = await turn(roll(last.rolls[0]));
    else if (!queue.length && scene.nextDay === turns.length && !scene.aged) {
      scene.aged = true;
      const { advanceHours } = await imp('server/services/scheduleService.js');
      await advanceHours(24, { campaignId: camp, characterId: id, reason: 'travel' });
    } else if (queue.length && scene.nextDay === turns.length && !scene.aged) {
      scene.aged = true;
      const { advanceHours } = await imp('server/services/scheduleService.js');
      await advanceHours(24, { campaignId: camp, characterId: id, reason: 'travel' });
    } else if (queue.length) last = await turn(queue.shift());
    else if (last?.fight) {
      if (scene.afterRise && last.pc?.current_hp > 0 && turns.some((t) => t.pc?.current_hp === 0)) { const rise = scene.afterRise; scene.afterRise = null; last = await turn(rise); continue; }
      const m = moves[played] ?? (scene.loop ? moves[moves.length - scene.loop + ((played - moves.length) % scene.loop)] : null);
      if (!m) break;
      played++;
      if (m === 'LEAVE') {
        const back = await server.get(`/api/dm-session/active/${id}`);
        const s = back.body.session;
        turns.push({ say: '(leaves the page and comes back)', status: back.status, read: (s.display_messages || []).slice(-1).map((x) => x.content).join(''), rolls: [], fight: await fightOn(), strip: s.turnState?.turnOrder?.map((x) => `${x.name}${x.out ? ` [${x.out}]` : ''}`), foes: [], calls: [], pc: {} });
        last = { ...turns.at(-1), status: 200 };
        continue;
      }
      last = await turn(m);
    } else if (moves.length > played && (scene.nextDay || !turns.some((t) => t.fight))) last = await turn(moves[played++]);
    else break;
  }
  if (!(await fightOn())) for (const a of scene.after || []) last = await turn(a);
  save({ finished: true, spendRows: (await dbGet('SELECT COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend')) , records: {
    enemies: await dbAll('SELECT name, state, current_hp, max_hp, how_left FROM enemy_records').catch(() => []), rulings: await dbAll('SELECT situation, check_name, difficulty, times_used FROM world_rulings').catch(() => []),
    meetings: await dbAll('SELECT who, total, attitude FROM reaction_rolls').catch(() => []), gear: await dbAll('SELECT captors, kept_at, items_json, equipment_json, coin_json FROM confiscated_gear').catch(() => []) } });
}

if (process.env.COMBAT_JOB) {
  const j = JSON.parse(process.env.COMBAT_JOB);
  try { await play(j.name, j.db, j.file); } catch (e) { fs.appendFileSync(`${j.file}.log`, `FAILED ${e.stack}\n`); process.exit(1); }
  process.exit(0);
}
fs.mkdirSync(DIR, { recursive: true });
const jobs = Object.keys(SCENES).filter((x) => !only || only.split(',').includes(x)).map((name) => ({ name, db: path.join(DIR, `${name}.db`), file: path.join(DIR, `${name}.json`) }));
await Promise.all(jobs.filter((j) => !fs.existsSync(j.file)).map((j) => new Promise((done) => {
  spawn(process.execPath, [SELF, label], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, COMBAT_AT_ONCE: process.env.COMBAT_AT_ONCE || String(jobs.length), COMBAT_JOB: JSON.stringify(j) } }).on('exit', done);
})));
const LEAK = [/⚙/, /\[[A-Z][A-Z_]{2,}(?::|\])/, /SYSTEM NOTE/, /\bDC ?\d/, /\b(?:he|she|it|they|bandit|rat|goblin|thug|mage|cultist|wolf|boss|smuggler|vosk)\b[^.]{0,40}\d+ ?(?:\/|of) ?\d+ (?:HP|hit points)/i, /\b(?:he|she|it|they|bandit|rat|goblin|thug|mage|cultist|wolf|boss)[^.]{0,30} (?:has|have) \d+ (?:HP|hit points)/i];
for (const j of jobs) {
  if (!fs.existsSync(j.file)) { console.log(`${j.name}: NO RESULT (see ${j.file}.log)`); continue; }
  const r = JSON.parse(fs.readFileSync(j.file, 'utf8'));
  const calls = r.turns.flatMap((t) => t.calls);
  const leaks = r.turns.flatMap((t, i) => LEAK.filter((l) => l.test(t.read)).map((l) => `turn ${i + 1}: ${l.source.slice(0, 30)}`));
  console.log(`scene ${j.name}: ${r.turns.length} turns, ${calls.length} calls, $${calls.reduce((s, c) => s + (c.usd || 0), 0).toFixed(3)}, offline calls ${r.offline}, metered ${JSON.stringify(r.spendRows)}, ${r.finished ? 'finished' : 'STOPPED'}; leaks: ${leaks.join('; ') || 'none'}`);
}
console.log(`Folder spend $${spent().toFixed(4)} of $${CAP}.`);

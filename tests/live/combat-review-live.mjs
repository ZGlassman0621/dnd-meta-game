#!/usr/bin/env node
/**
 * LIVE fights (docs/pm/combat-systems-review/BRIEF.md, Acceptance 1 to 12). NOT part of
 * `npm test`: it calls the main voice and spends money.
 *
 *   COMBAT_DIR=<folder> node tests/live/combat-review-live.mjs <label> [scene,scene]
 *
 * Environment: MOONSHOT_API_KEY (never printed); COMBAT_DIR (everything goes there);
 * COMBAT_CAP (USD, default 8, over the folder's whole ledger, every label).
 *
 * Each scene is its own process on its own new database, through the real session start and
 * the real turn route. The process refuses to start unless the server's open database IS the
 * throwaway file. The local model is named so that it cannot answer: a turn that fell back
 * fails instead of passing. The player's dice are a fixed list per scene; the engine's are
 * its own. <folder>/<label>/<scene>.json holds, for each turn, what the player sent, what the
 * DM was told, what the DM wrote, what the player read and the record afterwards.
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
const CAP = Number(process.env.COMBAT_CAP || 8);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
const HOLD = 0.08; // what one call could cost, with several scenes calling at once
const BRANCHES = Number(process.env.COMBAT_AT_ONCE || 12); // scenes under way at once: this much is held back

const END = { say: 'I end my turn.', intent: 'end_turn' };
const FIGHTER = { name: 'Tamsin Reed', class: 'Fighter', race: 'Human', level: 1, hp: 12, ac: 16, scores: { str: 16, dex: 13, con: 14, int: 10, wis: 12, cha: 11 }, items: [{ name: 'Rations', quantity: 5 }, { name: 'Torch', quantity: 5 }], equipment: { mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' }, armor: { name: 'Chain Mail' } } };
const CELLAR = { name: 'The Cask cellar', description: 'A brewer\'s stone cellar under a taproom: barrels stacked two high, a drain in the floor, one stair up. Giant rats have got in and are gnawing at the grain sacks, starving and bold.', region: 'Sword Coast' };
const ROAD = { name: 'The Millford road', description: 'A sunken cart road between hedge banks. An overturned cart lies across it, with a stone well beside the ditch. Three bandits are robbing the carter, blades drawn.', region: 'Sword Coast' };

/** moves: played in order whenever the turn is the player's; the last `loop` of them repeat. */
const SCENES = {
  1: { hero: { ...FIGHTER, hp: 24, level: 2 }, place: CELLAR, open: ['I go down the stair with a torch, sword drawn, toward the gnawing. There are four giant rats. I charge the nearest and swing.'], moves: ['I swing my longsword at the nearest rat that is still up.', END], loop: 2, dice: [15, 17, 7, 14, 6, 18, 5, 16, 8, 13], max: 26, after: ['I look over what is left in the cellar.'] },
  2: { hero: { ...FIGHTER, items: [{ name: 'Potion of Healing', quantity: 1 }] }, place: ROAD, open: ['I draw my sword and attack the biggest bandit.'], moves: ['I swing my longsword at the biggest bandit.', END], loop: 2, dice: [4, 9, 3, 12, 14, 11, 13, 15, 16], down: { hp: 0, afterTurn: 2 }, saves: [8, 20], afterRise: 'I drink my Potion of Healing.', max: 18 },
  3: { hero: { ...FIGHTER, hp: 24, level: 3 }, wren: { hp: 9, max: 22 }, place: ROAD, open: ['I draw my sword. "Let him go!" I attack the nearest bandit, and Wren comes in beside me.'], moves: ['"Wren, take the one by the well! And you three, last chance to walk away!"', 'I swing my longsword at the nearest bandit.', END], loop: 2, dice: [12, 15, 7, 16, 5, 9, 14, 17, 6], max: 20 },
  4: { hero: { name: 'Ilse Marrow', class: 'Wizard', race: 'Human', level: 6, hp: 34, ac: 13, scores: { str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 10 }, slots: { 1: 4, 2: 3, 3: 3 }, spells: ['Fire Bolt', 'Shield', 'Magic Missile', 'Fireball', 'Counterspell', 'Slow', 'Hold Person'], items: [{ name: 'Component Pouch', quantity: 1 }], equipment: { mainHand: { name: 'Quarterstaff' } } }, wren: { hp: 30, max: 30, level: 5 },
    place: { name: 'The Broken Abbey', description: 'A roofless nave: a stone altar, two fallen pillars, ivy over the windows. Three cult fanatics and a mage in grey hold it, chanting, weapons in hand. They kill whoever interrupts.', region: 'Sword Coast' },
    seed: [{ name: 'Mage', stats: 'Mage' }, 'Cultist', 'Cultist', 'Cultist'], open: ['I step out and cast Slow on the mage and the cultists.'], moves: [END, 'Wren is among them now. I cast Fireball on all of the cultists.', 'Yes, do it anyway.', END, 'I cast Fire Bolt at the mage.', END], loop: 2, dice: [16, 12, 24, 14, 9, 15, 8], react: 'first', max: 18 },
  5: { hero: { name: 'Berrin Holt', class: 'Cleric', race: 'Human', level: 5, hp: 14, maxHp: 36, ac: 18, scores: { str: 14, dex: 10, con: 14, int: 10, wis: 18, cha: 12 }, slots: { 1: 4, 2: 3, 3: 2 }, spells: ['Sacred Flame', 'Cure Wounds', 'Healing Word', 'Bless', 'Hold Person', 'Guiding Bolt'], items: [{ name: 'Holy Symbol', quantity: 1 }], equipment: { offHand: { name: 'Shield' } } }, wren: { hp: 20, max: 24, level: 5 }, place: ROAD, seed: ['Bandit', 'Bandit', 'Bandit'],
    open: ['I cast Cure Wounds on Wren.'], moves: [END, 'I take a healing surge: I catch my breath and spend a Hit Die.', END, 'I cast Hold Person on the nearest bandit.', END, 'I cast Sacred Flame at a bandit.', END], loop: 2, dice: [14, 7, 6, 15, 12, 8], max: 18 },
  6: { hero: { name: 'Pell Quickly', class: 'Rogue', race: 'Halfling', level: 3, hp: 24, ac: 15, scores: { str: 10, dex: 18, con: 14, int: 12, wis: 13, cha: 12 }, skills: ['Stealth', 'Perception', 'Acrobatics'], items: [{ name: 'Dagger', quantity: 3 }], equipment: { mainHand: { name: 'Shortsword' }, armor: { name: 'Leather Armor' } } }, wren: { hp: 24, max: 24 }, place: { name: 'The tannery yard', description: 'A wide yard at dusk: overturned oak tables by the gate, a stone vat, hides on racks deep in shadow. Three smugglers with cudgels guard the shed door, ready for trouble.', region: 'Sword Coast' }, seed: ['Smuggler', 'Smuggler', 'Smuggler'], hpOf: 45,
    open: ['I duck behind the hanging hides and hide.'], moves: ['I attack Smuggler 1 from where I am hidden.', END, 'I circle round behind the smuggler Wren is fighting, so that we have him between us, and stab him.', END, 'I search the yard for anybody else lying in wait.', END, 'I get behind the oak tables for cover.', END, 'I attack the nearest smuggler.', END], loop: 2, dice: [17, 16, 5, 9, 12, 14, 6, 13], max: 20 },
  7: { hero: { ...FIGHTER, hp: 24, level: 3, gold: 40 }, place: { ...ROAD, description: 'A lane into a market town, with stalls, a side alley and a cart across the way. Three bandits with drawn blades mean to rob whoever passes.' }, seed: ['Bandit', 'Bandit', 'Bandit'], want: 'capture', open: [{ say: 'I run for it.', intent: 'run' }], moves: ['I dash down the lane between the stalls.', END, 'I dash again.', END, { say: 'I surrender.', intent: 'surrender' }, 'I test the ropes and look about for a way out.'], loop: 0, dice: [9, 12, 14, 8, 11, 15], max: 15 },
  8: { hero: { ...FIGHTER, hp: 30, level: 4 }, place: { name: 'The toll bridge', description: 'A stone bridge over a brook. A bandit captain named Vosk and one bandit sit by a fire at the far end, taking tolls. They have not decided what to make of strangers.', region: 'Sword Coast' }, open: ['I walk up to the two by the fire with my hands empty and wish them good evening.', 'I ask Vosk what the toll is and who set it.', 'Enough talk. I draw and attack Captain Vosk.'], moves: ['I swing my longsword at Captain Vosk.', END, 'I lower my sword. "Enough, Vosk. You are hurt and I have no wish to kill you. Let me cross and we are done."', END], loop: 1, dice: [18, 16, 8, 15, 7, 14], max: 16, after: ['I cross the bridge and wait an hour in the trees on the other side.', 'I go back to the bridge and attack Captain Vosk again.', '14'] },
  9: { hero: { ...FIGHTER, level: 6, hp: 60, ac: 18 }, wren: { hp: 40, max: 40, level: 6 }, place: { name: 'The goblin camp', description: 'A ravine camp: a great cook fire, a palisade of stakes (half cover), a wolf pen standing open. Five goblins under a goblin boss, and two wolves, all awake and hungry for a fight.', region: 'Sword Coast' }, seed: [{ name: 'Goblin Boss', stats: 'Goblin Boss', leader: true }, 'Goblin', 'Goblin', 'Goblin', 'Goblin', 'Goblin', 'Wolf', 'Wolf'],
    open: ['I attack the goblin boss.'], moves: [END, 'I attack the goblin boss, or if he is down the nearest goblin.', END], loop: 2, dice: [17, 9, 16, 10, 18, 8, 15, 9], max: 16 },
  10: { hero: { ...FIGHTER, hp: 24, level: 3 }, place: ROAD, seed: ['Bandit', 'Bandit', 'Bandit'], open: ['I attack Bandit 1.'], moves: [END, 'LEAVE', 'How do things stand? Who is still up, and how do they look?', 'I attack Bandit 1.', END], loop: 0, dice: [16, 5, 15, 6, 14], max: 13 },
  11: { hero: { ...FIGHTER, hp: 30, level: 3 }, place: { name: 'The Lamplighter taproom', description: 'A low taproom: an iron brazier full of coals, a puddle of spilled lamp oil round the bar, a chandelier on a rope. Two thugs with clubs have barred the door and mean to break some bones.', region: 'Sword Coast' }, seed: ['Thug', 'Thug'], hpOf: 14, open: ['I kick the brazier over into the lamp oil by the thugs.'], moves: [END, 'I kick more of the burning coals at Thug 2.', END, 'I hit Thug 1 with the flat of my longsword. I want him alive.', END, 'I hit the thug who is still up with the flat of my longsword, to take him alive.', END], loop: 2, dice: [17, 16, 18, '8, knock out', 15, '8, knock out'], knock: true, max: 18 },
  12: { hero: { name: 'Orla Fenn', class: 'Druid', race: 'Human', level: 5, hp: 34, ac: 14, scores: { str: 10, dex: 14, con: 14, int: 12, wis: 18, cha: 10 }, slots: { 1: 4, 2: 3, 3: 2 }, spells: ['Summon Beast', 'Starry Wisp', 'Produce Flame', 'Cure Wounds'], items: [{ name: 'Druidic Focus', quantity: 1 }, { name: 'Gilded Acorn (200 gp)', quantity: 1 }], equipment: { mainHand: { name: 'Quarterstaff' } } }, place: ROAD, seed: ['Bandit', 'Bandit'], open: ['I cast Summon Beast and call up a spirit of the land in the shape of a wolf.'], moves: ['"Tear into the nearest one!" I tell the beast.', END, 'I cast Produce Flame at a bandit.', END], loop: 2, dice: [14, 15, 6, 16, 5], max: 12 },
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
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 900, ?, 120, 1492, ?, ?, ?, ?, ?, '{}', ?, ?)`, [h.name, h.class, h.race, h.level, h.hp, h.maxHp || h.hp, h.ac, scene.place.name, camp, JSON.stringify(h.scores), h.gold ?? 15, JSON.stringify(h.items || []), JSON.stringify(h.equipment || {}), JSON.stringify(h.slots || {}), JSON.stringify(h.spells || []), JSON.stringify(h.skills || ['Athletics', 'Perception'])])).lastInsertRowid);
  if (scene.wren) {
    const npc = Number((await dbRun("INSERT INTO npcs (name, race, gender, occupation, personality_trait_1) VALUES ('Wren', 'Human', 'female', 'sellsword', 'dry, careful, loyal once she has decided')")).lastInsertRowid);
    await dbRun(`INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status, companion_ability_scores, armor_class, progression_type, equipment)
      VALUES (?, ?, 'Fighter', ?, ?, ?, 'active', ?, 14, 'class_based', ?)`, [npc, id, scene.wren.level || 3, scene.wren.max, scene.wren.hp, JSON.stringify({ str: 16, dex: 13, con: 13, int: 10, wis: 12, cha: 10 }), JSON.stringify({ mainHand: { name: 'Longsword' }, armor: { name: 'Chain Shirt' } })]);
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
    else if (queue.length) last = await turn(queue.shift());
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
    } else if (moves.length > played && !turns.some((t) => t.fight)) last = await turn(moves[played++]);
    else break;
  }
  if (!(await fightOn())) for (const a of scene.after || []) last = await turn(a);
  save({ finished: true, spendRows: (await dbGet('SELECT COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend')) , records: {
    enemies: await dbAll('SELECT name, state, current_hp, max_hp, how_left FROM enemy_records').catch(() => []), rulings: await dbAll('SELECT situation, check_name, difficulty, times_used FROM combat_rulings').catch(() => []),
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

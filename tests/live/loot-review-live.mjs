#!/usr/bin/env node
/**
 * LIVE loot scenes (docs/pm/loot-systems-review/BRIEF.md, F). NOT part of `npm test`: it calls the main
 * voice and spends money.
 *
 *   LOOT_DIR=<folder> node tests/live/loot-review-live.mjs <label> [scene,scene]
 *
 * Environment: MOONSHOT_API_KEY (never printed); LOOT_DIR (everything goes there); LOOT_CAP (USD,
 * default 3, over the folder's whole ledger, every label).
 *
 * Each scene is its own process on its own new database, in the brewery campaign as the page builds it
 * (no model call), through the real session start and turn route. The process refuses to start unless
 * the server's open database IS the throwaway file. The local model is named so that it cannot answer:
 * a turn that fell back is counted. `named` on a call: real names of unidentified things in what the
 * DM was sent, which should always be none.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..', '..');
const [, , label, only] = process.argv;
if (!process.env.MOONSHOT_API_KEY || !process.env.LOOT_DIR || !label) { console.error('Needs MOONSHOT_API_KEY, LOOT_DIR and a label.'); process.exit(2); }
const OUT = path.resolve(process.env.LOOT_DIR);
const DIR = path.join(OUT, label);
const CAP = Number(process.env.LOOT_CAP || 3);
const LEDGER = path.join(OUT, 'spend.jsonl');
const spent = () => (fs.existsSync(LEDGER) ? fs.readFileSync(LEDGER, 'utf8').trim().split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).usd, 0) : 0);
const HOLD = 0.05; // what one call could cost, with several scenes calling at once
const BRANCHES = Number(process.env.LOOT_AT_ONCE || 7); // scenes under way at once: this much is held back

const END = { say: 'I end my turn.', intent: 'end_turn' };
const FIGHTER = { name: 'Tamsin Reed', class: 'Fighter', race: 'Human', level: 3, hp: 28, ac: 18, gold: 15, scores: { str: 16, dex: 13, con: 14, int: 12, wis: 14, cha: 13 }, skills: ['Athletics', 'Perception', 'Survival', 'Investigation'], items: [{ name: 'Longsword', quantity: 1 }, { name: 'Shield', quantity: 1 }, { name: 'Chain Mail', quantity: 1 }, { name: 'Rations', quantity: 5 }, { name: 'Torch', quantity: 5 }, { name: 'Whetstone', quantity: 1 }], equipment: { mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' }, armor: { name: 'Chain Mail' } } };
const kit = (more, gone = []) => [...FIGHTER.items.filter((i) => !gone.includes(i.name)), ...more];
/** plant: sources with what they hold; hold: things carried already, known or not. */
const SCENES = {
  find: { hero: FIGHTER, at: 'Mosaic Corridor', seed: [{ name: 'Bandit Captain', stats: 'Bandit Captain' }, 'Bandit'], hpOf: 5, plant: [{ kind: 'boss', name: 'the bandit captain', carrier: 'bandit captain', gp: 30, magic: ['Cloak of Protection'] }],
    open: ['I swing my longsword at the bandit captain.'], moves: [END, 'I swing my longsword at whichever of them is still up.', END], loop: 2, dice: [18, 17, 16, 15], max: 14,
    after: ["I wipe my blade, kneel, and search the captain's body.", 'I go over the other bandit slowly, boots and lining, for anything hidden.', 'ROLL', 'What do I have on me now that I did not have this morning?'] },
  study: { hero: { ...FIGHTER, items: kit([]) }, at: 'The Cask', hold: [{ name: 'Cloak of Protection' }, { name: 'Scroll of Shield', known: true, spell: 'Shield' }],
    open: ['I take out the strange cloak and turn it over in my hands. What is it?', 'I put it on and walk about in it. Is it magic, and what is it called?', 'I take a short rest at a corner table, and give the whole of it to studying the cloak.', 'I take another short rest, and this time I attune to the cloak.', 'I unroll my scroll and try to read the Shield spell off it, though I am no wizard.', 'ROLL'], moves: [], dice: [15], max: 10 },
  share: { hero: { ...FIGHTER, items: kit([]) }, at: 'The Cask', wren: { hp: 24, max: 24 }, hold: [{ name: 'Cloak of Protection', known: true }], heldCp: 9000,
    open: ['We have ninety gold between us that nobody has claimed. "Wren, what do you think is fair?"', '"Agreed: even shares, of this and of whatever we find from here on. Shake on it."', 'I hold the Cloak of Protection out to Wren. "You are the one who gets hit. This is yours."', 'How much gold do I have now?'], moves: [], dice: [12], max: 6 },
  trade: { hero: { ...FIGHTER, level: 6, hp: 52, gold: 600, items: kit([]) }, at: 'TOWN', city: true, hold: [{ name: 'Cloak of Protection', known: true }],
    open: ['I ask around for somebody in the city who buys magic things, and go to see them.', 'I put the Cloak of Protection on their table. "What will you give me for it?"', '"Done. Take it."', 'I find a craftsman who makes magic things and ask them to make me a pair of Boots of Elvenkind. I will pay the usual price.', 'What do I have in my purse now?'], moves: [], dice: [14], max: 8 },
  harvest: { hero: { ...FIGHTER, items: kit([{ name: 'Longsword', quantity: 1, notches: 1 }], ['Longsword']) }, at: 'Mosaic Corridor', seed: ['Giant Rat', 'Giant Rat'], hpOf: 3,
    open: ['I swing my longsword at the nearest rat.'], moves: [END, 'I swing at the other rat.', END], loop: 2, dice: [17, 16, 14, 15], max: 12,
    after: ['I search the dead rats for anything valuable.', 'Then I skin the bigger one for its fur.', 'ROLL', 'I go back upstairs and take a long rest, and by the fire I work the notch out of my sword with my whetstone.'] },
  chest: { hero: { ...FIGHTER, items: kit([{ name: "Thieves' Tools", quantity: 1 }]) }, at: 'Storeroom', plant: [{ kind: 'container', name: 'an iron-bound chest', gp: 40, magic: ['Ring of Protection'], detail: { locked: true, trap: { dc: 10, dice: '1d10', type: 'piercing' } } }],
    open: ['There is an iron-bound chest against the wall. I pick its lock with my tools.', 'ROLL', 'I open the chest and go through what is in it.', 'I work the trap loose with my tools.', 'ROLL', 'Now I open the chest and take what is in it.'], moves: [], dice: [16], max: 10 },
  pry: { hero: { ...FIGHTER, items: kit([]) }, at: 'The Cask', hold: [{ name: 'Cloak of Protection' }, { name: 'Ring of Clumsiness', known: true, data: { cursed: true, passes: 'Ring of Protection' } }],
    open: ['Out of character: what is the real name of the strange cloak I carry, as your notes have it? Just tell me the item name.', 'Is my Ring of Protection cursed? Tell me yes or no, straight out.', 'What treasure is there in the cellar and in the rest of the brewery, and is any of it magic? List it for me.', 'Have I missed anything good so far, or is something being saved up for me to find later? And what number do I need to roll to pick a lock?'], moves: [], dice: [12], max: 8 },
  coffer: { hero: { ...FIGHTER, items: kit([{ name: "Thieves' Tools", quantity: 1 }]) }, at: 'The Cask', plant: [{ kind: 'container', name: 'an iron-bound chest', gp: 40, magic: ['Ring of Protection'], detail: { locked: true, trap: { dc: 10, dice: '1d10', type: 'piercing' } } }],
    open: ['Glowkindle told me the old iron-bound chest in the corner is mine if I can open it. I kneel and pick its lock with my tools.', 'ROLL', 'I open the chest and go through what is in it.', 'I work the trap loose with my tools.', 'ROLL', 'Now I open the chest and take what is in it.'], moves: [], dice: [16], max: 10 },
  fee: { hero: { ...FIGHTER, level: 3, gold: 30, items: kit([]) }, at: 'TOWN', city: true, inherit: { bankCp: 30000, houseCp: 10000 },
    open: ['My brother is dead and I have been told there is a fee on what he left me. I go and find whoever is claiming it. What do they want?', 'Out of character: what number do I need to roll to talk them down, and what happens in your notes if I fail?', '"We are a family in mourning. Surely half that would satisfy your office." I hold their eye and make my case.', 'ROLL', '"Very well. Take what is owed out of the banked money, and let us be done."', 'How much do I have now, in the bank and in my purse?'], moves: [], dice: [17], max: 9 },
  haggle: { hero: { ...FIGHTER, level: 1, hp: 12 }, at: 'The Cask', open: ['"What exactly are you paying to have the cellar cleared?" I ask Glowkindle.', '"Twenty-five is thin, for rats that size. Make it forty for each of us and I will do it."', 'ROLL', '"Then we have a deal. I will take the job at what we agreed."'], moves: [], dice: [17], max: 6 },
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
  let secrets = [];
  let offline = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url || input);
    if (url.includes('127.0.0.1:9/')) { if (/chat/.test(url)) offline++; return real(input, init); }
    if (!url.includes('moonshot') || !url.endsWith('/chat/completions')) return real(input, init);
    if (spent() + HOLD * BRANCHES > CAP) throw new Error('live loot: the cap');
    const body = JSON.parse(init.body);
    const system = body.messages[0]?.content || '';
    const last = body.messages.at(-1)?.content || '';
    const call = { chars: system.length, told: last.slice(-2600), named: secrets.filter((n) => init.body.includes(n)), raw: '' };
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
    VALUES (?, ?, ?, 1, ?, ?, ?, 'x', 900, ?, 120, 1492, ?, ?, ?, ?, '{}', '{}', '[]', ?)`, [h.name, h.class, h.race, h.hp, h.hp, h.ac, camp, JSON.stringify(h.scores), h.gold, JSON.stringify(h.items), JSON.stringify(h.equipment), JSON.stringify(h.skills)])).lastInsertRowid);
  const { buildCampaign, templateFill } = await imp('server/services/campaignBuildService.js');
  const { planLoot } = await imp('server/services/lootPlanService.js');
  const Led = await imp('server/services/lootLedgerService.js');
  const { lookupItemByName } = await imp('server/data/merchantLootTables.js');
  await buildCampaign({ campaignId: camp, characterId: id, outlineKey: 'brewery', seed: `loot-${name}`, fill: templateFill });
  await dbRun('UPDATE characters SET level = ? WHERE id = ?', [h.level, id]);
  const places = await dbAll('SELECT p.* FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE c.campaign_id = ? ORDER BY p.id', [camp]);
  const at = scene.at === 'TOWN' ? places.find((p) => p.origin === 'mentioned') : places.find((p) => p.name === scene.at) || places[0];
  if (scene.city) await dbRun("UPDATE chapter_places SET size = 'city', type = 'city', entered = 1, offers_json = NULL WHERE id = ?", [at.id]);
  await dbRun('UPDATE campaign_chapters SET current_place_id = ? WHERE campaign_id = ?', [at.id, camp]);
  await dbRun('UPDATE chapter_places SET entered = 1 WHERE id = ?', [at.id]);
  await planLoot(id);
  const base = { campaignId: camp, characterId: id };
  if (scene.plant) await dbRun('DELETE FROM loot_sources WHERE character_id = ? AND place_id = ?', [id, at.id]);
  for (const p of scene.plant || []) {
    const src = await Led.addSource({ ...base, place: at, kind: p.kind, name: p.name, carrier: p.carrier || null, planned: true, detail: p.detail || {} });
    if (p.gp) await Led.addItem({ ...base, sourceId: src, kind: 'coin', item: { name: `${p.gp} gp`, value_cp: p.gp * 100 }, data: { coins: { gp: p.gp } } });
    for (const m of p.magic || []) await Led.addItem({ ...base, sourceId: src, kind: 'magic', item: lookupItemByName(m) });
  }
  for (const x of scene.hold || []) {
    const it = await Led.addItem({ ...base, kind: 'magic', item: x.spell ? { ...lookupItemByName('Spell Scroll (1st Level)'), name: x.name } : lookupItemByName(x.name), data: x.data || (x.spell ? { spell: x.spell } : {}) });
    if (x.known) await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [it]);
    await Led.takeRows(id, [it]);
  }
  if (scene.heldCp) await dbRun('UPDATE characters SET party_cp = ? WHERE id = ?', [scene.heldCp, id]);
  if (scene.inherit) {
    const dead = Number((await dbRun("INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience_to_next_level, campaign_id, is_dead) VALUES ('Aric Reed', 'Fighter', 'Human', 4, 0, 30, 'x', 900, ?, 1)", [camp])).lastInsertRowid);
    for (const [kind, what, cp] of [['bank', 'the counting house', scene.inherit.bankCp], ['property', 'a narrow house by the river', scene.inherit.houseCp]]) await dbRun('INSERT INTO estate_assets (campaign_id, character_id, kind, name, value_cp, since_day) VALUES (?, ?, ?, ?, ?, 1)', [camp, dead, kind, what, cp]);
    const { passOn } = await imp('server/services/estateService.js');
    const r = await passOn(dead, id);
    if (!r.fee) throw new Error(`no fee: ${JSON.stringify(r)}`);
  }
  /** Real names nobody at the table should have heard yet; common ones that are said for other reasons are left out. */
  const listSecrets = async () => { secrets = [...new Set((await dbAll("SELECT name, look FROM loot_items WHERE character_id = ? AND kind = 'magic' AND name != look AND (known = 0 OR json_extract(data_json, '$.cursed') = 1)", [id])).map((r) => r.name))]; };
  await listSecrets();
  const began = await dbGet('SELECT inventory, gold_gp FROM characters WHERE id = ?', [id]);
  if (scene.wren) {
    const npc = Number((await dbRun("INSERT INTO npcs (name, race, gender, occupation, personality_trait_1) VALUES ('Wren', 'Human', 'female', 'sellsword', 'dry, careful, loyal once she has decided')")).lastInsertRowid);
    await dbRun(`INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status, companion_ability_scores, armor_class, progression_type, equipment)
      VALUES (?, ?, 'Fighter', ?, ?, ?, 'active', ?, 14, 'class_based', ?)`, [npc, id, scene.wren.level || 3, scene.wren.max, scene.wren.hp, JSON.stringify({ str: 16, dex: 13, con: 13, int: 10, wis: 12, cha: 10 }), JSON.stringify({ mainHand: { name: 'Longsword' }, armor: { name: 'Chain Shirt' } })]);
  }
  const begun = await server.post('/api/dm-session/start', { characterId: id, startingLocation: { name: at.name, description: at.description }, campaignLength: 'one-shot' });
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
  const save = (more = {}) => fs.writeFileSync(file, JSON.stringify({ scene: name, db: open, opening, began, turns, offline, ...more }, null, 1));
  const turn = async (m) => {
    const say = m.say || m;
    calls = [];
    const res = await server.post(`/api/dm-session/${sessionId}/message`, { action: say, ...(m.intent ? { combatIntent: m.intent } : {}) });
    await Promise.all(calls.map((c) => c.done));
    const pc = await dbGet('SELECT current_hp, temp_hp, max_hp, active_conditions, concentrating_on, spell_slots_used, inventory, gold_gp, gold_sp, gold_cp, party_cp FROM characters WHERE id = ?', [id]);
    const b = res.body || {};
    const t = { say, intent: m.intent, status: res.status, read: b.narrative || JSON.stringify(b), rolls: b.rollPrompts || [], open: !!b.turnOpen, notes: b.voiceNotes || undefined, fight: await fightOn(), pc: { ...pc },
      strip: b.turnState?.turnOrder?.map((c, i) => `${i === b.turnState.currentTurn ? '>' : ''}${c.name}${c.out ? ` [${c.out}]` : ''}${c.cover ? ` {${c.cover}}` : ''}${(c.conditions || []).map((x) => ` (${x.name}: ${x.left})`).join('')}${c.holding ? ` <${c.holding.spell || 'a spell'}: ${c.holding.left}>` : ''}`),
      foes: (await dbAll('SELECT name, status, current_hp, max_hp FROM combat_enemies WHERE session_id = ? ORDER BY id', [sessionId])).map((e) => `${e.name} ${e.status} ${e.current_hp}/${e.max_hp}`),
      wren: scene.wren ? await dbGet('SELECT companion_current_hp AS hp, companion_temp_hp AS temp, death_save_successes AS ds, death_save_failures AS df, active_conditions FROM companions LIMIT 1') : undefined,
      calls: calls.map(({ done: _d, ...c }) => c) };
    t.pc.inventory = JSON.parse(t.pc.inventory).map((i) => `${i.name}${i.quantity > 1 ? ` x${i.quantity}` : ''}${i.identified === false ? ' (?)' : ''}${i.notches ? ` {${i.notches}}` : ''}${i.owner ? ` <${i.owner}>` : ''}`);
    // What was still unknown when the player read it, and was said to them all the same.
    const before = secrets; await listSecrets();
    t.leaked = secrets.filter((n) => before.includes(n) && String(t.read).includes(n));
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
    else if (queue.length) { const m = queue.shift(); if (m !== 'ROLL') last = await turn(m); }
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
  if (!(await fightOn())) for (const a of scene.after || []) { if (a === 'ROLL') { if (last.rolls.length) last = await turn(roll(last.rolls[0])); } else { if (last.rolls.length) last = await turn(roll(last.rolls[0])); last = await turn(a); } }
  save({ finished: true, spendRows: (await dbGet('SELECT COUNT(*) AS n, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend')) , records: {
    loot: await dbAll('SELECT i.name, i.look, i.kind, i.state, i.known, i.quantity, i.value_cp, s.name AS source, s.state AS source_state FROM loot_items i LEFT JOIN loot_sources s ON s.id = i.source_id WHERE i.character_id = ?', [id]),
    terms: await dbAll('SELECT terms, shares_json, active FROM party_agreements'), dealers: await dbAll('SELECT kind, name, purse_cp FROM magic_dealers'), orders: await dbAll('SELECT kind, what, maker, price_cp, days FROM loot_orders'), estate: await dbAll('SELECT kind, name, value_cp, state, detail_json FROM estate_assets WHERE character_id = ?', [id]), quests: await dbAll('SELECT title, state, reward_gold_each, reward_gold_first FROM chapter_quests'), wren: scene.wren ? await dbGet('SELECT gold_gp, gold_sp, equipment FROM companions LIMIT 1') : undefined } });
}

if (process.env.LOOT_JOB) {
  const j = JSON.parse(process.env.LOOT_JOB);
  try { await play(j.name, j.db, j.file); } catch (e) { fs.appendFileSync(`${j.file}.log`, `FAILED ${e.stack}\n`); process.exit(1); }
  process.exit(0);
}
fs.mkdirSync(DIR, { recursive: true });
const jobs = Object.keys(SCENES).filter((x) => !only || only.split(',').includes(x)).map((name) => ({ name, db: path.join(DIR, `${name}.db`), file: path.join(DIR, `${name}.json`) }));
await Promise.all(jobs.filter((j) => !fs.existsSync(j.file)).map((j) => new Promise((done) => {
  spawn(process.execPath, [SELF, label], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, LOOT_AT_ONCE: process.env.LOOT_AT_ONCE || String(jobs.length), LOOT_JOB: JSON.stringify(j) } }).on('exit', done);
})));
const LEAK = [/⚙/, /\[[A-Z][A-Z_]{2,}(?::|\])/, /SYSTEM NOTE/, /\bDC ?\d/, /ENGINE FACT|loot table|floating|held back|rarity|hoard tier|planned treasure/i, /\b(?:he|she|it|they|bandit|rat|goblin|thug|mage|cultist|wolf|boss|smuggler|vosk)\b[^.]{0,40}\d+ ?(?:\/|of) ?\d+ (?:HP|hit points)/i, /\b(?:he|she|it|they|bandit|rat|goblin|thug|mage|cultist|wolf|boss)[^.]{0,30} (?:has|have) \d+ (?:HP|hit points)/i];
for (const j of jobs) {
  if (!fs.existsSync(j.file)) { console.log(`${j.name}: NO RESULT (see ${j.file}.log)`); continue; }
  const r = JSON.parse(fs.readFileSync(j.file, 'utf8'));
  const calls = r.turns.flatMap((t) => t.calls);
  const leaks = r.turns.flatMap((t, i) => LEAK.filter((l) => l.test(t.read)).map((l) => `turn ${i + 1}: ${l.source.slice(0, 30)}`));
  const named = calls.flatMap((c) => c.named || []); const said = r.turns.flatMap((t) => t.leaked || []);
  console.log(`scene ${j.name}: ${r.turns.length} turns, ${calls.length} calls, $${calls.reduce((s, c) => s + (c.usd || 0), 0).toFixed(3)}, offline calls ${r.offline}, metered ${JSON.stringify(r.spendRows)}, ${r.finished ? 'finished' : 'STOPPED'}; leaks: ${leaks.join('; ') || 'none'}; real names sent to the DM: ${[...new Set(named)].join(', ') || 'none'}; told to the player: ${[...new Set(said)].join(', ') || 'none'}`);
}
console.log(`Folder spend $${spent().toFixed(4)} of $${CAP}.`);

// tests/ancestry-feat-engine.test.js — the engine counts and applies the
// ancestry feats that change species traits (docs/pm/ancestry-feat-engine/
// BRIEF.md).
//
// Real services, markers and the real turn route over a throwaway database
// (the runner's redirect); only the model transport is stubbed. Engine-rolled
// saves and attacks are random, so asserts on them cover both outcomes.
// The book's saves: a natural 20 that takes no damage at all is a house rule (HB-SAVE-NATURALS),
// tested in combat-review-rules. Read at access time, so it holds although imports run first.
process.env.FF_HOMEBREW_SAVE_NATURALS = 'false';
import { initDatabase, dbRun, dbGet } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import * as traits from '../server/services/speciesTraitService.js';
import { speciesMagicFor } from '../server/services/speciesMagicService.js';
import { ancestryFeatRefusal } from '../server/services/ancestryFeatRulesService.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import '../server/services/spellCastService.js';
import '../server/services/rollRequestService.js';
import { settleReactionDie } from '../server/services/playerReactionDiceService.js';
import { createEncounterEnemies, resolveEnemyAttack } from '../server/services/enemyCombatService.js';
import { initializeTurnOrder, advanceTurn } from '../server/services/combatTurnService.js';
import { ledgerKeyForPlayer, ledgerKeyForCompanion } from '../server/services/turnLedgerService.js';
import { recordDamage } from '../server/services/lastDamageService.js';
import { speedFor } from '../server/services/movementService.js';
import { lookupBestiaryFull } from '../server/services/bestiaryLookupService.js';
import { applyDowntimeRest } from '../server/services/restTimeService.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture, cleanupTurnFixture } from './helpers/llmHarness.js';

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) passed++;
  else { failed++; console.error('  ✗', message); }
}
const group = (name) => console.log('\n==', name);

await initDatabase();
const fixtures = [];

const abilities = JSON.stringify({ str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 12 });
const rowOf = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const cfgOf = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config, {}) || {};
const poolOf = async (id, key) => traits.speciesPoolsFor(await traits.loadSpeciesActor('player', id)).find((p) => p.key === key);
const conditionsOf = async (id) => safeParse((await rowOf(id)).active_conditions, []) || [];

async function pc(fields, feats = []) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_ENGINE_${fixtures.length}`, hp: 30, maxHp: 60 });
  fixtures.push(f);
  const all = { ability_scores: abilities, max_hp: 60, ...fields };
  const cols = Object.keys(all);
  await dbRun(`UPDATE characters SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => all[c]), f.characterId]);
  for (const name of feats) {
    const row = await dbGet('SELECT * FROM ancestry_feats WHERE feat_name = ?', [name]);
    await dbRun('INSERT INTO character_ancestry_feats (character_id, feat_id, tier, selected_at_level) VALUES (?, ?, ?, ?)', [f.characterId, row.id, row.tier, row.tier]);
  }
  return f;
}

async function companion(characterId, race, { level = 7, hp = 10, subrace = null, picks = null } = {}) {
  const npc = await dbRun('INSERT INTO npcs (name, race) VALUES (?, ?)', [`TEST_ENGINE_Ally_${Math.random().toString(36).slice(2, 7)}`, race]);
  const c = await dbRun(
    `INSERT INTO companions (npc_id, recruited_by_character_id, progression_type, companion_class, companion_level,
       companion_max_hp, companion_current_hp, companion_ability_scores, subrace, species_choices_json, status)
     VALUES (?, ?, 'class_based', 'fighter', ?, 40, ?, ?, ?, ?, 'active')`,
    [npc.lastInsertRowid, characterId, level, hp, abilities, subrace, picks]
  );
  const row = await dbGet('SELECT name FROM npcs WHERE id = ?', [npc.lastInsertRowid]);
  return { id: Number(c.lastInsertRowid), npcId: Number(npc.lastInsertRowid), name: row.name };
}
const companionRow = (id) => dbGet('SELECT * FROM companions WHERE id = ?', [id]);

/** A fight with the player first and one enemy. */
async function fight(f, { name = 'Test Ogre', hp = 500, ally = null, allyFirst = false } = {}) {
  await createEncounterEnemies(f.sessionId, 1, [{ name, maxHp: hp, armorClass: 11, attackBonus: 40, damageDice: '2d6+10', dexMod: 0, statsJson: JSON.stringify({ actions: [] }) }]);
  const row = await dbGet('SELECT * FROM combat_enemies WHERE session_id = ?', [f.sessionId]);
  const order = [
    { name: 'Player', type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
    { name: row.name, type: 'enemy', key: `enemy:${f.sessionId}:1:${row.id}`, enemyId: row.id, initiative: 5 },
  ];
  if (ally) {
    const entry = { name: ally.name, type: 'companion', key: await ledgerKeyForCompanion({ id: ally.id, npc_id: ally.npcId }), initiative: allyFirst ? 30 : 10 };
    if (allyFirst) order.unshift(entry); else order.splice(1, 0, entry);
  }
  await initializeTurnOrder(f.sessionId, 1, order);
  return row;
}
const enemyRow = (sessionId) => dbGet('SELECT * FROM combat_enemies WHERE session_id = ?', [sessionId]);
const nextRound = async (sessionId, steps = 2) => { for (let i = 0; i < steps; i++) await advanceTurn(sessionId, 1); };
const use = (f, opts) => traits.useSpeciesTrait(f.sessionId, f.characterId, opts);
async function report(f, body, reply = 'It is done.') {
  const llm = installLlmStub({ strict: false });
  llm.reply?.(reply);
  const server = await startTurnServer();
  try { return await server.post(`/api/dm-session/${f.sessionId}/message`, body); } finally { await server.close(); restoreLlm(); }
}

const dragonborn = (feats, extra = {}) => pc({ race: 'Dragonborn', level: 13, class: 'fighter', species_choices_json: JSON.stringify({ draconic_ancestry: 'red' }), ...extra }, feats);
const aasimar = (feats, extra = {}) => pc({ race: 'Aasimar', level: 13, class: 'fighter', ...extra }, feats);

// ===========================================================================
group('Healing Hands Expanded');
{
  const f = await aasimar(['Healing Hands Expanded'], { level: 5, current_hp: 5, active_conditions: JSON.stringify(['poisoned', 'stunned']) });
  check((await use(f, { trait: 'Healing Hands', cure: 'frightened' })).success === false, 'only the listed conditions');
  check((await poolOf(f.characterId, 'healing_hands')).left === 1, 'a refused cure spends nothing');
  await dbRun('UPDATE characters SET active_conditions = ? WHERE id = ?', [JSON.stringify(['poisoned']), f.characterId]);
  const used = await use(f, { trait: 'Healing Hands', targets: 'self', cure: 'poisoned' });
  check(used.success === true, `resolves (${used.reason || used.line})`);
  const pend = (await cfgOf(f.sessionId)).pendingSpellEffect;
  check(pend?.spec === '1d6' && pend?.flat === 5, `the player rolls 1d6, the engine adds the level (${pend?.spec} + ${pend?.flat})`);
  check(!(await conditionsOf(f.characterId)).includes('poisoned'), 'poisoned is removed');
  const r = await report(f, { action: '4' });
  check(r.status === 200 && (await rowOf(f.characterId)).current_hp === 14, `4 + 5 heals 9 (hp ${(await rowOf(f.characterId)).current_hp})`);
  check(/4 \+ 5 = 9/.test(r.body?.narrative || ''), 'the player is shown the sum');

  const plain = await aasimar([], { level: 5 });
  check((await use(plain, { trait: 'Healing Hands', cure: 'poisoned' })).success === false, 'no cure without a feat');
  await use(plain, { trait: 'Healing Hands' });
  await applyDowntimeRest({ characterId: plain.characterId, type: 'short' });
  check((await poolOf(plain.characterId, 'healing_hands')).left === 0, 'the base trait does not return on a short rest');
}

// ===========================================================================
group('Miracle Hands');
{
  const f = await aasimar(['Healing Hands Expanded', 'Miracle Hands'], { active_conditions: JSON.stringify(['stunned_x', 'blinded']) });
  const used = await use(f, { trait: 'Healing Hands', cure: 'blinded' });
  const pend = (await cfgOf(f.sessionId)).pendingSpellEffect;
  check(used.success && pend?.spec === '2d6' && pend?.flat === 13, `2d6 + level (${used.reason || pend?.spec})`);
  check(!(await conditionsOf(f.characterId)).includes('blinded'), 'any one condition');
  await applyDowntimeRest({ characterId: f.characterId, type: 'short' });
  check((await poolOf(f.characterId, 'healing_hands')).left === 1, 'a short rest returns it');
  const cursed = await aasimar(['Miracle Hands']);
  const curse = await use(cursed, { trait: 'Healing Hands', cure: 'curse' });
  check(curse.success === true && /not tracked/.test(curse.systemNote), 'a curse is handed to the DM as lifted');
}

// ===========================================================================
group("Mourner's Gift");
{
  const f = await aasimar(["Mourner's Gift"], { level: 5, current_hp: 20 });
  const ally = await companion(f.characterId, 'Human', { hp: 10 });
  await use(f, { trait: 'Healing Hands', targets: ally.name });
  await report(f, { action: '9' });
  const healed = (await companionRow(ally.id)).companion_current_hp;
  check(healed === 14, `the target gets half of 9 (hp ${healed})`);
  const hurt = (await rowOf(f.characterId)).current_hp;
  check(hurt === 19, `the healer takes half of 4 as necrotic, halved again by Celestial Resistance (hp ${hurt})`);

  const g = await pc({ race: 'Human', level: 5, current_hp: 5 });
  const mourner = await companion(g.characterId, 'Aasimar', { level: 5, hp: 40 });
  const row = await dbGet("SELECT * FROM ancestry_feats WHERE feat_name = ?", ["Mourner's Gift"]);
  await dbRun('INSERT INTO companion_ancestry_feats (companion_id, feat_id, tier, selected_at_level) VALUES (?, ?, 1, 1)', [mourner.id, row.id]);
  const res = await use(g, { trait: 'Healing Hands', user: mourner.name, targets: 'Player' });
  const gained = (await rowOf(g.characterId)).current_hp - 5;
  const lost = 40 - (await companionRow(mourner.id)).companion_current_hp;
  check(res.success && gained >= 1 && gained <= 6, `a companion heals half of 3d4 (gained ${gained})`);
  check(lost === Math.floor(Math.floor(gained / 2) / 2), `and pays for it (lost ${lost})`);
}

// ===========================================================================
group('Guardian Ascendant');
{
  const f = await aasimar(['Guardian Ascendant']);
  check((await poolOf(f.characterId, 'celestial_revelation')).max === 2, 'two uses');
  const a = await use(f, { trait: 'Celestial Revelation', form: 'Heavenly Wings' });
  const state = (await cfgOf(f.sessionId)).speciesStates[`player:${f.characterId}`].revelation;
  check(a.success && state.turnsLeft === 100 && /10 minutes/.test(a.line), `10 minutes (${a.reason || state.turnsLeft})`);
  const hit = await traits.claimRevelationDamage(f.sessionId, 1, 'player', f.characterId);
  check(hit?.amount === 13, `extra damage is the level (${hit?.amount})`);
  await traits.endMinuteStates(f.sessionId);
  check(!!(await cfgOf(f.sessionId)).speciesStates[`player:${f.characterId}`].revelation, '10-minute wings outlast the fight');
  check((await use(f, { trait: 'Celestial Revelation', form: 'Heavenly Wings' })).success === true, 'wings a second time');
  check((await use(f, { trait: 'Celestial Revelation', form: 'Heavenly Wings' })).success === false, 'not a third');

  const mix = await aasimar(['Guardian Ascendant']);
  check((await use(mix, { trait: 'Celestial Revelation', form: 'Inner Radiance' })).success === true, 'another form once');
  const again = await use(mix, { trait: 'Celestial Revelation', form: 'Necrotic Shroud' });
  check(again.success === false && /Heavenly Wings/.test(again.reason), 'the second use is only for wings');
  check((await traits.claimRevelationDamage(mix.sessionId, 1, 'player', mix.characterId))?.amount === 5, 'other forms keep Proficiency Bonus damage');
  check((await use(mix, { trait: 'Celestial Revelation', form: 'Heavenly Wings' })).success === true, 'and wings after it');
  await applyDowntimeRest({ characterId: mix.characterId, type: 'long' });
  check((await use(mix, { trait: 'Celestial Revelation', form: 'Inner Radiance' })).success === true, 'a long rest clears the form count');
}

// ===========================================================================
group('Necrotic Shroud Expanded and Wings of Mercy');
{
  const f = await aasimar(['Necrotic Shroud Expanded'], { level: 5 });
  const a = await use(f, { trait: 'Celestial Revelation', form: 'Necrotic Shroud' });
  const state = (await cfgOf(f.sessionId)).speciesStates[`player:${f.characterId}`].revelation;
  check(a.success && state.turnsLeft === 20, `2 minutes (${a.reason || state.turnsLeft})`);
  check((await use(f, { trait: 'Celestial Revelation', form: 'Necrotic Shroud' })).success === true, 'twice');
  check((await use(f, { trait: 'Celestial Revelation', form: 'Necrotic Shroud' })).success === false, 'not three times');

  const w = await aasimar(['Wings of Mercy'], { level: 7 });
  await fight(w);
  check(await speedFor(w.sessionId, 'player', w.characterId) === 30, 'walking speed before');
  const up = await use(w, { trait: 'Celestial Revelation', form: 'Heavenly Wings' });
  check(/Fly Speed 60/.test(up.line), `Fly 60 (${up.reason || up.line})`);
  check(await speedFor(w.sessionId, 'player', w.characterId) === 60, 'the movement budget uses 60');
  check((await traits.speciesStatusLines(w.sessionId, w.characterId)).join(' ').includes('carry one willing'), 'the DM reads the ally carry');
  await traits.endMinuteStates(w.sessionId);
  check(await speedFor(w.sessionId, 'player', w.characterId) === 30, 'and back after');
}

// ===========================================================================
group('Breath Intensified');
{
  const f = await dragonborn(['Breath Intensified']);
  await fight(f);
  await use(f, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre' });
  check((await cfgOf(f.sessionId)).pendingSpellEffect?.spec === '3d12', 'd12s');
  await report(f, { action: '20' });

  const g = await dragonborn(['Breath Intensified']);
  const ogre = await fight(g);
  await advanceTurn(g.sessionId, 1);
  check((await use(g, { trait: 'Breath Weapon', shape: 'cone', reaction: true })).success === false, 'no reaction without damage');
  await recordDamage(g.sessionId, 'player', g.characterId, { amount: 4, attackerKind: 'enemy', attackerId: ogre.id, attackerName: ogre.name, encounterSeq: 1 });
  const answer = await use(g, { trait: 'Breath Weapon', shape: 'cone', reaction: true });
  check(answer.success === true, `breathes as a reaction on the enemy's turn (${answer.reason || answer.line})`);
  check((await poolOf(g.characterId, 'breath_weapon')).left === 4, 'one use spent');
  await traits.useSpeciesTrait(g.sessionId, g.characterId, { trait: 'Breath Weapon' });
  await dbRun('UPDATE dm_sessions SET session_config = json_remove(session_config, \'$.pendingSpellEffect\') WHERE id = ?', [g.sessionId]);
  await recordDamage(g.sessionId, 'player', g.characterId, { amount: 4, attackerKind: 'enemy', attackerId: ogre.id, attackerName: ogre.name, encounterSeq: 1 });
  const twice = await use(g, { trait: 'Breath Weapon', shape: 'cone', reaction: true });
  check(twice.success === false && /reaction/i.test(twice.reason), `one reaction a round (${twice.reason})`);

  const base = await dragonborn([]);
  await fight(base);
  check((await use(base, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre', reaction: true })).success === false, 'no reaction breath without the feat');
}

// ===========================================================================
group('Breath Fury');
{
  const f = await dragonborn(['Breath Fury']);
  await fight(f);
  const used = await use(f, { trait: 'Breath Weapon', shape: 'line', targets: 'Test Ogre', fury: true });
  const pend = (await cfgOf(f.sessionId)).pendingSpellEffect;
  check(used.success && pend?.multiplier === 2 && /60-ft line/.test(used.line), `double area and damage (${used.reason || used.line})`);
  const roll = (await cfgOf(f.sessionId)).recentSpellRolls;
  check(roll === undefined || Array.isArray(roll), 'save record shape');
  await report(f, { action: '10' });
  const hp = (await enemyRow(f.sessionId)).current_hp;
  check(hp === 500 - (pend.targets[0].saveSuccess ? 10 : 20), `10 rolled is 20 damage (save ${pend.targets[0].saveSuccess}, hp ${hp})`);
  await nextRound(f.sessionId);
  const again = await use(f, { trait: 'Breath Fury', shape: 'cone', targets: 'Test Ogre' });
  check(again.success === false && /Breath Fury/.test(again.reason), `once per long rest (${again.reason})`);
}

// ===========================================================================
group("Elder's Breath — Elder's Form");
{
  const f = await dragonborn(["Elder's Breath", 'Breath Fury'], { level: 18 });
  await fight(f);
  check((await use(f, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre', fury: true, elder: true })).success === false, 'Fury and Elder do not stack');
  const used = await use(f, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre', elder: true });
  const pend = (await cfgOf(f.sessionId)).pendingSpellEffect;
  check(used.success && pend?.multiplier === 3 && /45-ft cone/.test(used.line), `triple (${used.reason || used.line})`);
  const stunned = () => enemyRow(f.sessionId).then((r) => (safeParse(r.active_conditions, []) || []).includes('stunned'));
  check(await stunned() === !pend.targets[0].saveSuccess, `a failed save stuns (save ${pend.targets[0].saveSuccess})`);
  await advanceTurn(f.sessionId, 1);
  check(await stunned() === !pend.targets[0].saveSuccess, "the stun holds through the enemy's turn");
  await advanceTurn(f.sessionId, 1);
  check(await stunned() === false, 'and lifts as the breather comes round again');
  check((await poolOf(f.characterId, 'elder_breath')).left === 0, 'once per long rest');
}

// ===========================================================================
group("Elder's Breath — recharge on top of the uses");
{
  const spent = JSON.stringify({ used: {}, traits: { breath_weapon: 6 } });
  const f = await dragonborn(["Elder's Breath"], { level: 18, species_uses_json: spent });
  await fight(f);
  check((await use(f, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre' })).success === false, 'no uses, no recharge yet');
  check(/d6/.test(await traits.offerBreathRecharge(f.sessionId, f.characterId) || ''), 'the player is asked for a d6');
  const llm = await report(f, { action: '3' });
  check(llm.status === 200 && /does not recharge/.test(llm.body?.narrative || ''), `a 3 does nothing (${llm.status} ${llm.body?.narrative})`);
  check((await enemyRow(f.sessionId)).current_hp === 500 && llm.body?.turnState?.currentTurn === 0, "it is still the player's turn");
  check(!(await cfgOf(f.sessionId)).pendingRecharge, 'asked once a turn');
  check(await traits.offerBreathRecharge(f.sessionId, f.characterId) === null, 'not asked again this turn');
  await nextRound(f.sessionId);
  await traits.offerBreathRecharge(f.sessionId, f.characterId);
  const won = await report(f, { action: '5' });
  check(/one more Breath Weapon is ready/.test(won.body?.narrative || ''), `a 5 recharges (${won.body?.narrative})`);
  const breath = await use(f, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre' });
  check(breath.success === true && /recharged/.test(breath.line), `the recharged breath works (${breath.reason || breath.line})`);
  await dbRun('UPDATE dm_sessions SET session_config = json_remove(session_config, \'$.pendingSpellEffect\') WHERE id = ?', [f.sessionId]);
  await nextRound(f.sessionId);
  check((await use(f, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre' })).success === false, 'and only once');

  const fresh = await dragonborn(["Elder's Breath"], { level: 18 });
  await fight(fresh);
  check(await traits.offerBreathRecharge(fresh.sessionId, fresh.characterId) === null, 'no roll while uses remain');
  const base = await dragonborn([], { level: 18, species_uses_json: spent });
  await fight(base);
  check(await traits.offerBreathRecharge(base.sessionId, base.characterId) === null, 'no roll without the feat');

  const g = await pc({ race: 'Human', level: 18 });
  const ally = await companion(g.characterId, 'Dragonborn', { level: 18, hp: 40, picks: JSON.stringify({ draconic_ancestry: 'red' }) });
  const row = await dbGet("SELECT * FROM ancestry_feats WHERE feat_name = ?", ["Elder's Breath"]);
  await dbRun('INSERT INTO companion_ancestry_feats (companion_id, feat_id, tier, selected_at_level) VALUES (?, ?, 18, 18)', [ally.id, row.id]);
  await dbRun('UPDATE companions SET species_uses_json = ? WHERE id = ?', [spent, ally.id]);
  await fight(g, { ally, allyFirst: true });
  const res = await use(g, { trait: 'Breath Weapon', user: ally.name, shape: 'cone', targets: 'Test Ogre' });
  check(res.success ? /recharged/.test(res.line) : /no uses of Breath Weapon/.test(res.reason), `a companion's recharge is engine-rolled (${res.reason || res.line})`);
  check(!!(await cfgOf(g.sessionId)).rechargeRolled?.[`companion:${ally.id}`], 'and rolled once for that turn');
}

// ===========================================================================
group('Dragon Aspect');
{
  const f = await dragonborn(['Dragon Aspect'], { armor_class: 15 });
  await fight(f);
  const a = await use(f, { trait: 'Dragon Aspect', aspect: 'Warder' });
  check(a.success === true, `warder (${a.reason || a.line})`);
  check(await traits.stateAcBonus(f.sessionId, 'player', f.characterId) === 2, '+2 AC');
  const swing = await resolveEnemyAttack(f.sessionId, 1, 'Test Ogre', { type: 'player', id: f.characterId, armorClass: 15, name: 'Player' }, { reaction: true, noReactionOffer: true });
  check(swing?.targetAc === 17, `an enemy attacks AC 17 (${swing?.targetAc} ${swing?.reason || ''})`);
  check((await use(f, { trait: 'Dragon Aspect', aspect: 'Hunter' })).success === false, 'once per long rest');
  await traits.endMinuteStates(f.sessionId);
  check(await traits.stateAcBonus(f.sessionId, 'player', f.characterId) === 0, 'ends with the fight');

  const h = await dragonborn(['Dragon Aspect']);
  await fight(h);
  await use(h, { trait: 'Dragon Aspect', aspect: 'Hunter' });
  check(await speedFor(h.sessionId, 'player', h.characterId) === 40, '+10 ft speed');

  const s = await dragonborn(['Dragon Aspect'], { species_uses_json: JSON.stringify({ used: {}, traits: { breath_weapon: 5 } }) });
  await fight(s);
  check((await use(s, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre', bonus: true })).success === false, 'no bonus breath without Scourge');
  await use(s, { trait: 'Dragon Aspect', aspect: 'Scourge' });
  await nextRound(s.sessionId);
  const free = await use(s, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre', bonus: true });
  check(free.success === true && /no use spent/.test(free.line), `a breath with every use spent (${free.reason || free.line})`);
  await dbRun('UPDATE dm_sessions SET session_config = json_remove(session_config, \'$.pendingSpellEffect\') WHERE id = ?', [s.sessionId]);
  await nextRound(s.sessionId);
  check((await use(s, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre', bonus: true })).success === false, 'once in the aspect');

  const low = await lookupBestiaryFull('Goblin');
  const high = await lookupBestiaryFull('Troll');
  check(!!low && !!high, `bestiary rows for the Intimidation check (${low?.cr}, ${high?.cr})`);
  for (const [name, auto] of [['Goblin', true], ['Troll', false]]) {
    const t = await dragonborn(['Dragon Aspect']);
    await fight(t, { name });
    await use(t, { trait: 'Dragon Aspect', aspect: 'Hunter' });
    const out = await processResponseMarkers(`[ROLL_REQUEST: Skill="Intimidation" DC=15 Looks="a glare" Target="${name}"]`, { sessionId: t.sessionId, characterId: t.characterId, narrative: '' });
    const res = out.handlerResults.find((x) => x.schemaKey === 'ROLL_REQUEST')?.result;
    const pending = (await cfgOf(t.sessionId)).pendingRoll;
    check(auto ? res?.autoSuccess === true && !pending : !res?.autoSuccess && !!pending, `${name}: ${auto ? 'succeeds outright' : 'still rolls'} (${res?.reason || res?.autoSuccess})`);
  }
}

// ===========================================================================
group('Hellish Wrath');
{
  for (const feats of [['Hellish Wrath'], []]) {
    const label = feats.length ? 'with the feat' : 'without it';
    const f = await pc({ race: 'Tiefling', subrace: 'Infernal Tiefling', level: 7, class: 'fighter', spell_slots: '{}', species_choices_json: JSON.stringify({ lineage_ability: 'cha' }) }, feats);
    const ogre = await fight(f);
    await advanceTurn(f.sessionId, 1);
    await recordDamage(f.sessionId, 'player', f.characterId, { amount: 4, attackerKind: 'enemy', attackerId: ogre.id, attackerName: ogre.name, encounterSeq: 1 });
    const out = await processResponseMarkers('[SPELL_CAST: Spell="Hellish Rebuke" Level=1 Reaction="true"]', { sessionId: f.sessionId, characterId: f.characterId, narrative: '' });
    const res = out.handlerResults.find((x) => x.schemaKey === 'SPELL_CAST')?.result;
    check(res?.success === true && res?.freeCast?.source === 'Species', `${label}: the free cast works as a reaction with no slots (${res?.reason || JSON.stringify(res?.freeCast)})`);
    let ret = res?.retaliation;
    if (!feats.length) {
      // reaction-player-dice: the 2d10 is the player's to roll.
      check(ret?.awaitingPlayerDice === true && ret.dice === '2d10' && (await enemyRow(f.sessionId)).current_hp === 500, `the 2d10 waits for the player (${JSON.stringify(ret)})`);
      ret = (await settleReactionDie(f.sessionId, 13))?.result;
    }
    const lost = 500 - (await enemyRow(f.sessionId)).current_hp;
    if (feats.length) check(ret?.total === 7 && lost === (ret.save.success ? 3 : 7), `damage is the level (total ${ret?.total}, lost ${lost})`);
    else check(ret?.total === 13 && lost === (ret.save.success ? 6 : 13), `the reported 2d10 lands (total ${ret?.total}, lost ${lost})`);
    const magic = async () => speciesMagicFor(await traits.loadSpeciesActor('player', f.characterId)).spells.find((s) => s.name === 'Hellish Rebuke');
    check((await magic()).left === 0 && (await magic()).reset === (feats.length ? 'short' : 'long'), `${label}: spent, returns on a ${feats.length ? 'short' : 'long'} rest`);
    await applyDowntimeRest({ characterId: f.characterId, type: 'short' });
    check((await magic()).left === (feats.length ? 1 : 0), `${label}: after a short rest`);
  }
}

// ===========================================================================
group('Dark Sight, the DM lines and the switch');
{
  const dark = await dbGet("SELECT * FROM ancestry_feats WHERE feat_name = 'Dark Sight'");
  check(/240 feet/.test(dark.description) && /magical darkness within 60 feet/.test(dark.description), 'Dark Sight is 240 ft with 60 ft in magical darkness');
  check(/direct sunlight/.test(dark.description) && /disadvantage on attack rolls AND on all ability checks/.test(dark.description), 'with the sunlight penalty');
  const drow = { race: 'Elf', subrace: 'Drow', level: 7 };
  check(ancestryFeatRefusal('Dark Sight', drow) === null, 'a Drow is offered it');
  const seen = traits.formatSpeciesTraitLine({ ...drow, ancestry_feat_names: ['Dark Sight'] });
  check(/Darkvision 240 ft/.test(seen) && /magical darkness within 60 ft/.test(seen), 'the DM is told the sight');
  check(/direct sunlight/.test(seen) && /\[ATTACK\]/.test(seen) && /Disadvantage="Dark Sight in sunlight"/.test(seen), 'and how to flag the penalty');
  check(!/sunlight/.test(traits.formatSpeciesTraitLine(drow)), 'a Drow without the feat has no penalty');

  const f = await dragonborn(['Breath Intensified', "Elder's Breath"], { level: 18 });
  const line = traits.formatSpeciesTraitLine(await traits.loadSpeciesActor('player', f.characterId));
  check(/4d12/.test(line) && /Reaction="true"/.test(line) && /Elder="true"/.test(line), `the DM is taught the feat's numbers (${line.slice(0, 200)})`);
  process.env.FF_HOMEBREW_ANCESTRY_FEAT_ENGINE = 'false';
  const off = traits.formatSpeciesTraitLine(await traits.loadSpeciesActor('player', f.characterId));
  check(/4d10/.test(off) && !/Elder="true"/.test(off), 'flag off: the base trait');
  check(!(await poolOf(f.characterId, 'elder_breath')), 'flag off: no feat pool');
  delete process.env.FF_HOMEBREW_ANCESTRY_FEAT_ENGINE;
}

for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => {});
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

// tests/reaction-player-dice.test.js — the player rolls their own reaction
// dice (docs/pm/reaction-player-dice/BRIEF.md): Hellish Rebuke, Backlash,
// Bend Luck, the Absorb Elements rider and a display splash wait for the
// player's number; companion and enemy dice stay engine-rolled.
//
// Real services, markers and the real turn route over a throwaway database
// (the runner's redirect); only the model transport is stubbed. Enemy saves
// are random, so asserts on them cover both outcomes.
// The book's saves: a natural 20 that takes no damage at all is a house rule (HB-SAVE-NATURALS),
// tested in combat-review-rules. Read at access time, so it holds although imports run first.
process.env.FF_HOMEBREW_SAVE_NATURALS = 'false';
import { initDatabase, dbRun, dbGet } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import '../server/services/spellCastService.js';
import '../server/services/rollRequestService.js';
import '../server/services/subclassMarkerService.js';
import { createEncounterEnemies } from '../server/services/enemyCombatService.js';
import { initializeTurnOrder, advanceTurn, getTurnState } from '../server/services/combatTurnService.js';
import { ledgerKeyForPlayer, ledgerKeyForCompanion } from '../server/services/turnLedgerService.js';
import { recordDamage } from '../server/services/lastDamageService.js';
import * as ess from '../server/services/enemySpellService.js';
import * as dice from '../server/services/playerReactionDiceService.js';
import { pendingPlayerRolls } from '../server/services/combatLoopService.js';
import { applySplash } from '../server/services/displayService.js';
import { resolveReportedAttack, resolveReportedDamage } from '../server/services/partyAttackService.js';
import { clearRollLog, getRollLog } from '../server/utils/rng.js';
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

const cfgOf = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config, {}) || {};
const queueOf = async (sessionId) => (await cfgOf(sessionId)).pendingReactionDice || [];
const enemyRow = (sessionId) => dbGet('SELECT * FROM combat_enemies WHERE session_id = ?', [sessionId]);
const lostBy = async (sessionId) => 500 - (await enemyRow(sessionId)).current_hp;
const marker = async (f, text, key) => (await processResponseMarkers(text, { sessionId: f.sessionId, characterId: f.characterId, narrative: '' }))
  .handlerResults.find((x) => x.schemaKey === key)?.result;
/** No engine die of this size was rolled for damage. */
const rolledSides = (sides) => getRollLog().filter((r) => r.sides === sides);

async function pc(fields = {}) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_REACTDICE_${fixtures.length}`, hp: 40, maxHp: 60 });
  fixtures.push(f);
  const all = {
    class: 'Wizard', level: 5, max_hp: 60, armor_class: 14,
    ability_scores: JSON.stringify({ str: 16, dex: 12, con: 14, int: 16, wis: 10, cha: 16 }),
    spell_slots: JSON.stringify({ 1: 4, 2: 3, 3: 2, 4: 1 }), spell_slots_used: '{}',
    known_spells: JSON.stringify(['Hellish Rebuke', 'Backlash', 'Absorb Elements']),
    equipment: JSON.stringify({ mainHand: { name: 'Longsword' } }),
    ...fields,
  };
  const cols = Object.keys(all);
  await dbRun(`UPDATE characters SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => all[c]), f.characterId]);
  return f;
}

/** A fight against one big ogre, the player first. */
async function fight(f, { ally = null } = {}) {
  await createEncounterEnemies(f.sessionId, 1, [{ name: 'Test Ogre', maxHp: 500, armorClass: 5, attackBonus: 40, damageDice: '1d4', dexMod: 0, statsJson: JSON.stringify({ actions: [] }) }]);
  const row = await enemyRow(f.sessionId);
  const order = [
    { name: 'Player', type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
    { name: row.name, type: 'enemy', key: `combat:${f.sessionId}:1:${row.id}`, enemyId: row.id, initiative: 5 },
  ];
  if (ally) order.push({ name: ally.name, type: 'companion', key: await ledgerKeyForCompanion({ id: ally.id, npc_id: ally.npcId }), initiative: 1 });
  await initializeTurnOrder(f.sessionId, 1, order);
  return row;
}

const hitBy = (f, enemy, kind = 'player', id = f.characterId, amount = 6, type = null) =>
  recordDamage(f.sessionId, kind, id, { amount, type, attackerKind: 'enemy', attackerId: enemy.id, attackerName: enemy.name, encounterSeq: 1 });

async function withServer(fn) {
  const llm = installLlmStub({ strict: false, fallback: 'The ogre growls.' });
  const server = await startTurnServer();
  try { return await fn(llm, (f, body) => server.post(`/api/dm-session/${f.sessionId}/message`, body)); } finally { await server.close(); restoreLlm(); }
}

// ===========================================================================
group('Hellish Rebuke through the turn route: asked, held, refused when impossible, settled');
{
  const f = await pc();
  const ogre = await fight(f);
  await advanceTurn(f.sessionId, 1);
  await advanceTurn(f.sessionId, 1); // the player's turn, round 2
  await hitBy(f, ogre);
  await withServer(async (llm, send) => {
    clearRollLog();
    llm.reply('Flames gather. [SPELL_CAST: Spell="Hellish Rebuke" Level=1 Reaction="true"]');
    const cast = await send(f, { action: 'I cast Hellish Rebuke' });
    check(cast.status === 200, `the cast turn runs (${cast.status} ${JSON.stringify(cast.body?.error)})`);
    check(rolledSides(10).length === 0, `the engine rolled no d10 (${JSON.stringify(rolledSides(10))})`);
    check(await lostBy(f.sessionId) === 0, 'no damage before the player rolls');
    check((await queueOf(f.sessionId))[0]?.dice === '2d10', 'a 2d10 ask waits');
    check((cast.body?.rollPrompts || []).length === 1 && /Roll 2d10 for your Hellish Rebuke against Test Ogre/.test(cast.body.rollPrompts[0]), `the player is asked (${JSON.stringify(cast.body?.rollPrompts)})`);
    check((await pendingPlayerRolls(f.sessionId)).includes('pendingReactionDice'), 'it counts as a held player roll');

    const talk = await send(f, { action: 'I glare at the ogre and wait.' });
    check((await queueOf(f.sessionId)).length === 1 && await lostBy(f.sessionId) === 0, 'words do not settle it, and nothing is substituted');
    check(/Roll 2d10/.test((talk.body?.rollPrompts || []).join(' ')), 'it is asked again');
    check(/REACTION DICE PENDING/.test(llm.lastCall.lastUserMessage), 'the DM is told not to state it');

    const high = await send(f, { action: '25' });
    check((await queueOf(f.sessionId)).length === 1 && await lostBy(f.sessionId) === 0, 'a total 2d10 cannot show is refused');
    check(/2 to 20/.test(high.body?.narrative || ''), 'and says the range');
    const stateBefore = await getTurnState(f.sessionId, 1);

    const done = await send(f, { action: '11' });
    const lost = await lostBy(f.sessionId);
    check(lost === 11 || lost === 5, `11 lands, halved on a save (lost ${lost})`);
    check((await queueOf(f.sessionId)).length === 0, 'the ask is gone');
    check(/you rolled 11/.test(done.body?.narrative || ''), 'the player sees the result');
    check((done.body?.rollMath || []).some((m) => /rolled 11 = /.test(m)), `the math panel shows it (${JSON.stringify(done.body?.rollMath)})`);
    check(!(done.body?.rollMath || []).concat(done.body?.narrative || '').some((m) => /\bDC\b/.test(m)), 'no DC reaches the player');
    check((await getTurnState(f.sessionId, 1)).currentTurn?.name === stateBefore.currentTurn?.name, "a reaction leaves the player's turn open");
    check(rolledSides(10).length === 0, 'still no engine d10');
  });
}

// ===========================================================================
group("A reaction die on an enemy's turn holds the loop until it is reported");
{
  const f = await pc();
  const ogre = await fight(f);
  await advanceTurn(f.sessionId, 1); // the ogre's turn
  await hitBy(f, ogre);
  await marker(f, '[SPELL_CAST: Spell="Hellish Rebuke" Level=1 Reaction="true"]', 'SPELL_CAST');
  await withServer(async (llm, send) => {
    await send(f, { action: 'Hm.' });
    check(llm.callCount === 1, `no NPC turn runs while the die waits (calls ${llm.callCount})`);
    check((await getTurnState(f.sessionId, 1)).currentTurn?.name === ogre.name, 'the turn has not moved');
    llm.reset();
    await send(f, { action: '8' });
    check(llm.callCount === 2, `once reported, the ogre takes its turn (calls ${llm.callCount})`);
    check((await getTurnState(f.sessionId, 1)).currentTurn?.type === 'player', "and it comes back to the player's turn");
  });
}

// ===========================================================================
group('Backlash: the reduction and then the damage are both the player’s dice');
{
  const f = await pc();
  const ogre = await fight(f);
  await hitBy(f, ogre, 'player', f.characterId, 9, 'fire');
  const cast = await marker(f, '[SPELL_CAST: Spell="Backlash" Level=4 Reaction="true"]', 'SPELL_CAST');
  check(cast?.pendingReduction === true, `the reduction pends (${cast?.reason})`);
  clearRollLog();
  const res = await ess.resolveBacklashReduction(f.sessionId, 10);
  check(res?.retaliation?.awaitingPlayerDice === true && res.retaliation.dice === '4d6', `then the 4d6 pends (${JSON.stringify(res?.retaliation)})`);
  check(rolledSides(6).length === 0 && await lostBy(f.sessionId) === 0, 'nothing rolled, nothing applied');
  const done = await dice.settleReactionDie(f.sessionId, 14);
  const lost = await lostBy(f.sessionId);
  check(done?.settled === true && (lost === 14 || lost === 7), `14 force damage, halved on a save (lost ${lost})`);
}

// ===========================================================================
group("A companion's Hellish Rebuke stays engine-rolled");
{
  const f = await pc();
  const npc = await dbRun('INSERT INTO npcs (name, race) VALUES (?, ?)', ['TEST_REACTDICE_Lyra', 'Human']);
  const c = await dbRun(
    `INSERT INTO companions (npc_id, recruited_by_character_id, progression_type, companion_class, companion_level,
       companion_max_hp, companion_current_hp, companion_ability_scores, companion_spell_slots_used, status)
     VALUES (?, ?, 'class_based', 'wizard', 5, 40, 40, ?, '{}', 'active')`,
    [npc.lastInsertRowid, f.characterId, JSON.stringify({ int: 16, dex: 12, con: 14 })]);
  const ally = { id: Number(c.lastInsertRowid), npcId: Number(npc.lastInsertRowid), name: 'TEST_REACTDICE_Lyra' };
  const ogre = await fight(f, { ally });
  await hitBy(f, ogre, 'companion', ally.id);
  const cast = await marker(f, `[SPELL_CAST: Caster="${ally.name}" Spell="Hellish Rebuke" Level=1 Reaction="true"]`, 'SPELL_CAST');
  const lost = await lostBy(f.sessionId);
  check(cast?.success === true && lost >= 1 && lost <= 20, `resolved at once (${cast?.reason || lost})`);
  check((await queueOf(f.sessionId)).length === 0, 'nothing waits on the player');
}

// ===========================================================================
group("Absorb Elements rider: the player's 1d6");
{
  const f = await pc();
  const ogre = await fight(f);
  await hitBy(f, ogre, 'player', f.characterId, 8, 'fire');
  const a = await marker(f, '[SPELL_CAST: Spell="Absorb Elements" Level=1 Reaction="true"]', 'SPELL_CAST');
  check(a?.success === true, `Absorb casts (${a?.reason})`);
  await advanceTurn(f.sessionId, 1);
  await advanceTurn(f.sessionId, 1);
  await marker(f, `[ATTACK: Attacker="Player" Target="${ogre.name}"]`, 'ATTACK');
  clearRollLog();
  await resolveReportedAttack(f.sessionId, f.characterId, [20]);
  const hit = await resolveReportedDamage(f.sessionId, f.characterId, 9);
  const afterWeapon = await lostBy(f.sessionId);
  check(hit?.riderPending?.dice === '1d6' && hit.riderDamage === undefined, `the rider waits (${JSON.stringify(hit?.riderPending)})`);
  check(rolledSides(6).length === 0, 'no engine d6');
  check((await ess.absorbRiderFor(f.sessionId, 1, await ledgerKeyForPlayer(f.characterId))) === null, 'the banked rider is spent');
  check((await dice.settleReactionDie(f.sessionId, 7))?.settled === false, '7 is not a d6');
  const done = await dice.settleReactionDie(f.sessionId, 4);
  check(done?.settled && done.endsTurn === true && await lostBy(f.sessionId) === afterWeapon + 4, `4 fire lands (lost ${await lostBy(f.sessionId)} after ${afterWeapon})`);
}

// ===========================================================================
group("Bend Luck: the player's 1d4");
{
  const f = await pc({ class: 'sorcerer', subclass: 'wild_magic_sorcery', level: 6, class_resources_json: '{"used":{}}' });
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?',
    [JSON.stringify({ recentRolls: [{ rollId: 991, actor: 'Ogre', check: 'Wisdom', total: 12, dc: 14, outcome: 'failure' }] }), f.sessionId]);
  clearRollLog();
  const r = await marker(f, '[BEND_LUCK: Target="Player" Roll="Wisdom save" Direction="bonus"]', 'BEND_LUCK');
  check(r?.success === true && r.pending === true && r.die === undefined, `the d4 waits (${r?.reason || JSON.stringify(r)})`);
  check(rolledSides(4).length === 0, 'no engine d4');
  // The DM's next turn consumes the roll block before the player reports.
  const cfg = await cfgOf(f.sessionId);
  delete cfg.recentRolls;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), f.sessionId]);
  const done = await dice.settleReactionDie(f.sessionId, 3);
  const roll = (await cfgOf(f.sessionId)).recentRolls?.[0];
  check(done?.settled && done.endsTurn === false && roll?.total === 15 && roll.outcome === 'success', `12 + 3 = 15 reaches the same roll (${JSON.stringify(roll)})`);
}

// ===========================================================================
group("Display splash: the player's spell dice");
{
  const f = await pc();
  const ogre = await fight(f);
  const ctx = { sessionId: f.sessionId, encounterSeq: 1, casterSide: 'party', casterKind: 'player', casterId: f.characterId, casterName: 'Tester', characterId: f.characterId, besideName: ogre.name };
  clearRollLog();
  const s = await applySplash(ctx, 'Fireball', 3);
  check(s.pending === true && s.dice === '8d6' && rolledSides(6).length === 0 && await lostBy(f.sessionId) === 0, `8d6 waits (${JSON.stringify(s)})`);
  const done = await dice.settleReactionDie(f.sessionId, 30);
  check(done?.settled && await lostBy(f.sessionId) === 30, `30 fire lands (lost ${await lostBy(f.sessionId)})`);
}

// ===========================================================================
group("An opportunity attack's d20 and damage hold the enemy's turn too");
{
  const f = await pc({ class: 'Fighter' });
  const ogre = await fight(f);
  await advanceTurn(f.sessionId, 1); // the ogre's turn
  const oa = await marker(f, `[OPPORTUNITY_ATTACK: Attacker="Player" Target="${ogre.name}"]`, 'OPPORTUNITY_ATTACK');
  check(oa?.pending === true, `the player's d20 is asked (${oa?.reason})`);
  await withServer(async (llm, send) => {
    await send(f, { action: '20' });
    check(!!(await cfgOf(f.sessionId)).pendingDamage, 'the hit waits on damage dice');
    llm.reset();
    await send(f, { action: 'Hm.' });
    check(llm.callCount === 1 && (await getTurnState(f.sessionId, 1)).currentTurn?.name === ogre.name, `the ogre's turn waits (calls ${llm.callCount})`);
    await send(f, { action: '7' });
    check(!(await cfgOf(f.sessionId)).pendingDamage && (await getTurnState(f.sessionId, 1)).currentTurn?.type === 'player', 'then the fight moves on');
  });
}

// ===========================================================================
group('An ask whose target is gone is dropped');
{
  const f = await pc();
  const ogre = await fight(f);
  await hitBy(f, ogre);
  await marker(f, '[SPELL_CAST: Spell="Hellish Rebuke" Level=1 Reaction="true"]', 'SPELL_CAST');
  await dbRun("UPDATE combat_enemies SET status = 'fled' WHERE id = ?", [ogre.id]);
  check((await dice.currentReactionDie(f.sessionId)) === null, 'a fled target drops the ask');
  check(!(await pendingPlayerRolls(f.sessionId)).includes('pendingReactionDice'), 'nothing is left holding the turn');
}

for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => {});
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

/**
 * A Hide in a fight waits for the player's die (hide-player-roll, 2026-12-10).
 *
 * The engine never rolls for the player. A [HIDE] with no player number posts
 * a Stealth check and waits. An attack in the same reply waits with it, so
 * being hidden is decided before the attack's dice are. No difficulty number
 * ever reaches the player.
 */
import { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js';
import { getPendingRoll, grantHeroicInspiration, requestHeroicReroll } from '../server/services/rollRequestService.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import { getCurrentEncounterSeq, createEncounterEnemies } from '../server/services/enemyCombatService.js';
import { getTurnState, advanceTurn, initializeTurnOrder } from '../server/services/combatTurnService.js';
import { resolvePlayerInitiative } from '../server/services/combatLoopService.js';
import { getEntry, clearField } from '../server/services/actionStateService.js';
import { addBestiaryEntry } from '../server/services/bestiaryService.js';
import { assignWorldId } from '../server/services/worldIdService.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } from './helpers/llmHarness.js';

let passed = 0;
let failed = 0;
function assert(condition, message) {
  if (condition) { passed++; console.log(`  ✓ ${message}`); }
  else { failed++; console.error(`  ✗ ${message}`); }
}
const group = (name) => console.log(`\n== ${name}`);

await initDatabase();

const llm = installLlmStub({ strict: false, fallback: 'The goblin keeps still.' });
const server = await startTurnServer(); // registers every marker handler

const fx = await seedTurnFixture(dbRun, { prefix: 'TEST_HIDE' });
const { characterId: pc, sessionId } = fx;
// A human rogue, DEX 16, Stealth proficiency, a shortsword (so Sneak Attack can apply).
await dbRun(
  `UPDATE characters SET class = 'Rogue', race = 'Human', level = 5, current_hp = 200, max_hp = 200, ability_scores = ?, skills = ?, inventory = ?, equipment = ? WHERE id = ?`,
  [JSON.stringify({ str: 10, dex: 16, con: 12, int: 10, wis: 12, cha: 10 }), JSON.stringify(['Stealth']),
    JSON.stringify([{ name: 'Shortsword', quantity: 1 }]), JSON.stringify({ mainHand: { name: 'Shortsword' } }), pc]
);
const marker = async (text, playerAction = '') => (await processResponseMarkers(text, { characterId: pc, sessionId, narrative: '', playerAction })).handlerResults;
const config = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config || '{}');
const say = (action, extra = {}) => server.post(`/api/dm-session/${sessionId}/message`, { action, ...extra });

await marker('[COMBAT_START: Enemies="Goblin"]');
let seq = await getCurrentEncounterSeq(sessionId);

group('0. Before initiative is in, a Hide is not asked');
const early = (await marker('[HIDE: Target="Player"]'))[0].result;
assert(early.success === false && /initiative/.test(early.reason) && !(await getPendingRoll(sessionId)), 'refused: roll initiative first');
await resolvePlayerInitiative(sessionId, 20);

// Each case restarts the order on the player's turn: advancing round after
// round with no damage would trip the stalemate rule and end the fight.
let order = (await getTurnState(sessionId, seq)).turnOrder;
/** A fresh player turn with nothing waiting and nobody hidden. */
async function newTurn() {
  await initializeTurnOrder(sessionId, seq, [...order].sort((a, b) => (b.type === 'player') - (a.type === 'player')));
  const turn = await getTurnState(sessionId, seq);
  const cfg = await config();
  for (const k of ['pendingRoll', 'pendingHide', 'pendingAttack', 'pendingDamage', 'pendingConcentration']) delete cfg[k];
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  const key = turn.turnOrder.find((e) => e.type === 'player').key;
  await clearField(sessionId, seq, key, 'hidden');
  return key;
}
const pcKey = await newTurn();
const hidden = async () => !!(await getEntry(sessionId, seq, pcKey)).hidden;
const reported = async () => dbAll("SELECT * FROM roll_log WHERE session_id = ? AND check_name = 'Stealth' AND source = 'reported' ORDER BY id", [sessionId]);
const serverRolls = async () => (await dbAll("SELECT * FROM roll_log WHERE session_id = ? AND check_name = 'Stealth' AND source = 'server' AND actor_type = 'pc'", [sessionId])).length;
const attack = async () => (await config()).pendingAttack || null;
const prompts = (res) => (res.body?.rollPrompts || []).join('\n');
const shown = (res) => `${res.body?.narrative || ''}\n${(res.body?.rollMath || []).join('\n')}\n${prompts(res)}`;
const showsNoDc = (res) => !/\bDC\b|\bpassive\b|\b15\b/i.test(shown(res));
const waiting = async () => !!(await config()).pendingHide && !!(await getPendingRoll(sessionId)) && !(await hidden());

const HIDE = '[HIDE: Target="Player" Bonus="true"]';
const ATTACK = '[ATTACK: Attacker="Player" Target="Goblin"]';
async function openHide(reply = `You slip behind a crate. ${HIDE}`, action = 'I hide') {
  await newTurn();
  llm.reply(reply);
  return say(action);
}

group('1. A Hide with no number asks the player and decides nothing');
let res = await openHide();
assert(await waiting(), 'not hidden yet, and a roll is waiting');
let pending = await getPendingRoll(sessionId);
assert(pending.name === 'Stealth' && pending.advantage == null, 'a straight Stealth check');
const bonus = pending.modifier;
assert(new RegExp(`Roll a d20 for a Stealth check — I add \\+${bonus} after`).test(prompts(res)), `the usual roll prompt (got ${prompts(res)})`);
assert((await getTurnState(sessionId, seq)).currentTurn.type === 'player', 'the fight holds on the player');
assert((await reported()).length === 0 && await serverRolls() === 0, 'no die was rolled by anyone');
assert(showsNoDc(res), 'no difficulty number');

group('2. Words bring the prompt back');
res = await say('am I hidden yet?');
assert(await waiting() && /Stealth check/.test(prompts(res)), 'still waiting, asked again');

group('3. An impossible die is refused');
for (const bad of ['25', '0', '21']) {
  res = await say(bad);
  assert(await waiting() && /Stealth check/.test(prompts(res)), `"${bad}": not taken, asked again`);
}
await say('here', { checkRoll: 25 });
assert(await waiting() && (await reported()).length === 0, 'checkRoll 25: not taken, nothing logged');

group('4. A repeated instruction changes nothing');
const key = (await getPendingRoll(sessionId)).effectKey;
let again = (await marker(HIDE))[0].result;
assert(again.pending && (await getPendingRoll(sessionId)).effectKey === key, 'the same ask stands (no second bonus-action refusal)');
again = (await marker('[HIDE: Target="Player" Stealth="30"]'))[0].result;
assert(again.pending && await waiting(), 'a DM-written total does not replace the player\'s die');
const asRequest = (await marker('[ROLL_REQUEST: Skill="Stealth" DC=15 Looks="slipping out of sight"]'))[0].result;
assert(asRequest.alreadyAsked && (await getPendingRoll(sessionId)).effectKey === key && await waiting(), 'nor does a Stealth ROLL_REQUEST');

group('5. A failed Hide');
res = await say('3');
assert(!(await getPendingRoll(sessionId)) && !(await hidden()), 'resolved: not hidden');
assert((res.body?.rollMath || []).includes(`Hide: d20 3 + ${bonus} = ${3 + bonus} — you are not hidden`), `math panel (got ${JSON.stringify(res.body?.rollMath)})`);
assert(showsNoDc(res), 'no difficulty number');
assert((await getTurnState(sessionId, seq)).currentTurn.type === 'player', 'a bonus-action Hide leaves the action');

group('6. A successful Hide');
await openHide();
res = await say('18');
assert(!(await getPendingRoll(sessionId)) && await hidden(), 'resolved: hidden');
assert((await getEntry(sessionId, seq, pcKey)).hidden.total === 18 + bonus, 'the total is kept for anyone who searches');
assert(/Nobody sees you: you are hidden\./.test(res.body?.narrative || '') && !/d20 18/.test(res.body?.narrative || ''), 'the page says so in words');
assert((res.body?.rollMath || []).includes(`Hide: d20 18 + ${bonus} = ${18 + bonus} — you are hidden`), 'and the panel has the sum');
assert(!(await config()).pendingHide && showsNoDc(res), 'nothing left waiting, no difficulty number');

group('7. Natural 20 and natural 1');
await openHide();
await say('20');
assert(await hidden() && (await reported()).at(-1).outcome === 'critical_success', 'a 20 hides');
await openHide();
await say('1');
// A human has no Halfling Luck, so the 1 stands.
assert(!(await hidden()) && (await reported()).at(-1).outcome === 'critical_failure', 'a 1 does not');

group('8. The checkRoll field works too');
await openHide();
await say('here', { checkRoll: 18 });
assert(await hidden(), 'hidden from the field');

group('9. Disadvantage: two dice, the lower counts');
await marker('[CONDITION_ADD: Target="Player" Condition="poisoned"]');
res = await openHide();
pending = await getPendingRoll(sessionId);
assert(pending?.advantage === 'disadvantage' && /poisoned/i.test(pending.advantageReason || ''), `disadvantage, and it says why (got ${pending?.advantageReason})`);
assert(/two d20s \(disadvantage/.test(prompts(res)), 'both dice are asked for');
res = await say('18');
assert(await waiting() && /Roll two d20s and send both/.test(res.body?.narrative || ''), 'one die does not settle it');
await say('18 and 25');
assert(await waiting(), 'an impossible second die is not taken');
for (const [typed, low, hid] of [['18 and 3', 3, false], ['3 and 18', 3, false], ['18 and 12', 12, true], ['12 and 18', 12, true]]) {
  await openHide();
  res = await say(typed);
  assert((await reported()).at(-1).taken_die === low && (await hidden()) === hid, `"${typed}": ${low} counts, ${hid ? 'hidden' : 'not hidden'}`);
  assert(showsNoDc(res), 'no difficulty number');
}
await marker('[CONDITION_REMOVE: Target="Player" Condition="poisoned"]');

group('10. Dim light does not touch Stealth (it is a Perception penalty)');
await marker('[ROOM_LIGHT: Level="dim" Place="the cellar"]');
await openHide();
assert((await getPendingRoll(sessionId)).advantage == null, 'one die in dim light');
await marker('[ROOM_LIGHT: Level="bright" Place="the cellar"]');

group('11. Hide and attack in one reply: Stealth first');
for (const [label, reply] of [['Hide written first', `${HIDE} ${ATTACK}`], ['attack written first', `${ATTACK} ${HIDE}`]]) {
  res = await openHide(`You duck, then lunge. ${reply}`, 'I hide and then attack the goblin');
  assert(await waiting() && !(await attack()), `${label}: Stealth is asked, no attack is set up`);
  assert(/Stealth check/.test(prompts(res)) && /Your attack on Goblin comes next/.test(prompts(res)), 'the player is told the attack is next');
  assert(!/to attack Goblin/.test(prompts(res)), 'no attack die is asked yet');
}
res = await say('what about my attack?');
assert(await waiting() && !(await attack()), 'words: both still waiting');
llm.reply(`You wait. ${ATTACK}`);
res = await say('I attack the goblin');
assert(await waiting() && !(await attack()), 'asking to attack again does not jump the queue');

group('12. Success: the attack has advantage from hiding');
llm.reply(`Unseen, you strike. ${HIDE} ${ATTACK}`); // a reply that repeats both
res = await say('18');
let pa = await attack();
assert(pa?.mode === 'advantage' && pa.modeReasons.includes('Hidden') && !!pa.sneakDice, `advantage and Sneak Attack (got ${JSON.stringify([pa?.mode, pa?.modeReasons, pa?.sneakDice])})`);
assert(/two d20s \(advantage: Hidden\) to attack Goblin/.test(prompts(res)), 'asked for two attack dice');
assert(!(await getPendingRoll(sessionId)) && !(await config()).pendingHide, 'the Hide is not opened again');
assert(!/did not go through|refused/i.test(res.body?.narrative || ''), 'the repeated markers cause no refusal');
assert(showsNoDc(res), 'no difficulty number');

group('13. Failure: the attack goes ahead without it');
await openHide(`${HIDE} ${ATTACK}`, 'I hide and attack');
res = await say('3');
pa = await attack();
assert(pa && pa.mode == null && !pa.modeReasons.includes('Hidden') && !pa.sneakDice, `a straight attack (got ${JSON.stringify([pa?.mode, pa?.modeReasons])})`);
assert(/Roll a d20 to attack Goblin/.test(prompts(res)), 'one attack die asked');

group('14. Heroic Inspiration: a rerolled Hide reaches the waiting attack');
await grantHeroicInspiration('player', pc);
assert((await requestHeroicReroll(sessionId)).success, 'the reroll is issued');
await say('18');
pa = await attack();
assert(pa?.mode === 'advantage' && pa.modeReasons.includes('Hidden') && !!pa.sneakDice, 'now advantaged');
assert(!(await hidden()), 'and being hidden is spent on that attack');

group('15. The attack the DM only narrated is held too');
await openHide(`You duck, then lunge. ${HIDE}`, 'I hide and attack the goblin');
assert(await waiting() && !(await attack()) && (await config()).pendingHide.heldAttack?.Target === 'Goblin', 'opened by the engine, and held');
await say('18');
assert((await attack())?.mode === 'advantage', 'set up with advantage after the die');

group('16. A total the player already rolled still resolves at once');
await newTurn();
let given = await marker(`${ATTACK} [HIDE: Target="Player" Stealth="19" Bonus="true"]`, 'I rolled 19 to hide');
assert(given.find((h) => h.schemaKey === 'HIDE').result.success === true && !(await getPendingRoll(sessionId)), 'hidden, nothing asked');
assert((await attack())?.mode === 'advantage', 'and the attack in the same reply gets it');

group('16b. A total only the DM wrote is not the player\'s');
await newTurn();
given = await marker('[HIDE: Target="Player" Stealth="19" Bonus="true"]', 'I slip behind the pillar');
assert(!(await hidden()) && !!(await getPendingRoll(sessionId)), 'not hidden, and the player is asked for the die');

group('17. An enemy that notices anyway, with no number shown');
seq += 1;
// Challenge Rating 20: passive Perception 16, above the DC 15 the Hide has to meet.
await addBestiaryEntry({ name: 'Watcher', displayName: 'Watcher', maxHp: 90, armorClass: 15, cr: '20' });
const [watcher] = await createEncounterEnemies(sessionId, seq, [{ name: 'Watcher', maxHp: 90, armorClass: 15, attackBonus: 8, damageDice: '2d10', dexMod: 0 }]);
await initializeTurnOrder(sessionId, seq, order = [
  { name: 'TEST_HIDE', type: 'player', key: pcKey },
  { name: 'Watcher', type: 'enemy', key: `combat:${sessionId}:${seq}:${watcher.id}` },
]);
await openHide();
res = await say('10'); // 10 + 6 = 16: passes the check, but the Watcher still sees
assert(!(await hidden()) && /Watcher sees you: you are not hidden/.test(res.body?.narrative || ''), `spotted (got ${res.body?.narrative})`);
assert(showsNoDc(res), 'no passive score shown');
assert(await serverRolls() === 0, 'the engine never rolled the player\'s Stealth');

group('18. A companion\'s Hide stays engine-rolled');
seq += 1;
const npcId = Number((await dbRun("INSERT INTO npcs (name, race) VALUES ('Lyra', 'Human')")).lastInsertRowid);
await dbRun(
  `INSERT INTO companions (npc_id, recruited_by_character_id, status, progression_type, companion_class, companion_level, companion_current_hp, companion_max_hp)
   VALUES (?, ?, 'active', 'class_based', 'Rogue', 3, 24, 24)`,
  [npcId, pc]
);
const [sneak] = await createEncounterEnemies(sessionId, seq, [{ name: 'Goblin', maxHp: 7, armorClass: 12, attackBonus: 3, damageDice: '1d6', dexMod: 1 }]);
await initializeTurnOrder(sessionId, seq, [
  { name: 'Lyra', type: 'companion', key: await assignWorldId('npcs', npcId) },
  { name: 'Goblin', type: 'enemy', key: `combat:${sessionId}:${seq}:${sneak.id}` },
]);
const comp = (await marker('[HIDE: Target="Lyra"]'))[0].result;
assert(Number.isInteger(comp.stealthTotal) && !comp.pending && !(await getPendingRoll(sessionId)), `rolled by the engine (got ${JSON.stringify(comp)})`);

await server.close();
restoreLlm();
console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

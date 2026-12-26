/**
 * A Search in a fight waits for the player's die (search-player-roll, 2026-12-10).
 *
 * The engine never rolls for the player. A [SEARCH] with no player number posts
 * a Perception check and waits; the player's own d20 (two in dim light, the
 * lower counting) settles it. No Stealth total ever reaches the player.
 */
import { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js';
import { getPendingRoll, grantHeroicInspiration, requestHeroicReroll } from '../server/services/rollRequestService.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import { getCurrentEncounterSeq, createEncounterEnemies } from '../server/services/enemyCombatService.js';
import { getTurnState, advanceTurn, initializeTurnOrder } from '../server/services/combatTurnService.js';
import { resolvePlayerInitiative } from '../server/services/combatLoopService.js';
import { setField, getEntry } from '../server/services/actionStateService.js';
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

const fx = await seedTurnFixture(dbRun, { prefix: 'TEST_SEARCH' });
const { characterId: pc, sessionId } = fx;
// A human scout: no Darkvision, WIS 16 and Perception proficiency at level 5 = +6.
await dbRun(
  `UPDATE characters SET class = 'Rogue', race = 'Human', level = 5, current_hp = 40, max_hp = 40, ability_scores = ?, skills = ?, inventory = '[]', equipment = '{}' WHERE id = ?`,
  [JSON.stringify({ str: 10, dex: 16, con: 12, int: 10, wis: 16, cha: 10 }), JSON.stringify(['Perception']), pc]
);
const marker = async (text, playerAction = '') => (await processResponseMarkers(text, { characterId: pc, sessionId, narrative: '', playerAction })).handlerResults;
const config = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config || '{}');
const say = (action, extra = {}) => server.post(`/api/dm-session/${sessionId}/message`, { action, ...extra });

await marker('[COMBAT_START: Enemies="Goblin"]');
const seq = await getCurrentEncounterSeq(sessionId);
await resolvePlayerInitiative(sessionId, 20);
const toPlayerTurn = async () => {
  let turn = await getTurnState(sessionId, seq);
  for (let i = 0; i < 4 && turn?.currentTurn?.type !== 'player'; i++) turn = await advanceTurn(sessionId, seq);
  return turn;
};
const goblinKey = (await toPlayerTurn()).turnOrder.find((e) => e.type === 'enemy').key;
const hidden = async () => !!(await getEntry(sessionId, seq, goblinKey)).hidden;
const reported = async () => dbAll("SELECT * FROM roll_log WHERE session_id = ? AND check_name = 'Perception' AND source = 'reported' ORDER BY id", [sessionId]);
const serverRolls = async () => (await dbAll("SELECT * FROM roll_log WHERE session_id = ? AND check_name = 'Perception' AND source = 'server' AND actor_type = 'pc'", [sessionId])).length;

/** Hide the goblin at `stealth` and have the DM open the player's Search. */
async function openSearch(stealth) {
  await toPlayerTurn();
  const cfg = await config();
  delete cfg.pendingRoll;
  delete cfg.pendingSearch;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  await setField(sessionId, seq, goblinKey, 'hidden', { total: stealth });
  llm.reply('You scan the shadows. [SEARCH: Searcher="Player" Target="Goblin"]');
  return say('I search for the goblin');
}
const waiting = async () => !!(await getPendingRoll(sessionId)) && await hidden();
const showsNoDc = (res, stealth) => {
  const shown = `${res.body?.narrative || ''}\n${(res.body?.rollMath || []).join('\n')}\n${(res.body?.rollPrompts || []).join('\n')}`;
  return !new RegExp(`\\bDC\\b|\\bvs\\b|\\b${stealth}\\b`).test(shown);
};

group('1. A Search with no number asks the player and resolves nothing');
// Stealth 1: any engine roll would find the goblin.
let res = await openSearch(1);
assert(await waiting(), 'the goblin is still hidden and a roll is waiting');
let pending = await getPendingRoll(sessionId);
assert(pending.name === 'Perception' && pending.advantage == null, 'a straight Perception check in bright light');
assert((res.body?.rollPrompts || []).some((p) => /Roll a d20 for a Perception check — I add \+6 after/.test(p)), `the usual roll prompt (got ${JSON.stringify(res.body?.rollPrompts)})`);
assert((await getTurnState(sessionId, seq)).currentTurn.type === 'player', 'the fight holds on the player');
assert((await reported()).length === 0 && await serverRolls() === 0, 'no die was rolled by anyone');

group('2. Words bring the prompt back');
res = await say('what do I see?');
assert(await waiting(), 'still waiting after words');
assert((res.body?.rollPrompts || []).some((p) => /Perception check/.test(p)), 'asked again');

group('3. An impossible die is refused');
for (const bad of ['25', '0', '21']) {
  res = await say(bad);
  assert(await waiting() && (res.body?.rollPrompts || []).some((p) => /Perception check/.test(p)), `"${bad}": not taken, asked again`);
}
res = await say('here', { checkRoll: 25 });
assert(await waiting(), 'checkRoll 25: not taken');
assert((await reported()).length === 0, 'nothing was logged');

group('4. A repeated marker cannot settle it, with or without a number');
const waitingKey = (await getPendingRoll(sessionId)).effectKey;
let again = (await marker('[SEARCH: Searcher="Player" Target="Goblin"]'))[0].result;
assert(again.pending && (await getPendingRoll(sessionId)).effectKey === waitingKey, 'the same ask stands');
again = (await marker('[SEARCH: Searcher="Player" Target="Goblin" Perception="30"]'))[0].result;
assert(again.pending && await waiting(), 'a DM-written total does not replace the player\'s die');

group('5. A valid die that fails: still hidden, no difficulty shown');
res = await openSearch(15);
res = await say('3');
assert(!(await getPendingRoll(sessionId)) && await hidden(), 'resolved: 3 + 6 = 9, the goblin stays hidden');
assert((res.body?.rollMath || []).some((m) => /Search: d20 3 \+ 6 = 9 — Goblin stays hidden/.test(m)), `math panel (got ${JSON.stringify(res.body?.rollMath)})`);
assert(showsNoDc(res, 15), 'no difficulty number in anything the player reads');

group('6. A valid die that succeeds: found');
res = await openSearch(15);
res = await say('18');
assert(!(await getPendingRoll(sessionId)) && !(await hidden()), 'resolved: 18 + 6 = 24, the goblin is found');
assert(/You find Goblin\./.test(res.body?.narrative || '') && (res.body?.rollMath || []).some((m) => /Search: d20 18 \+ 6 = 24 — Goblin found/.test(m)), 'the page says so in words, and the panel has the sum');
assert(showsNoDc(res, 15), 'no difficulty number');
assert(!(await config()).pendingSearch, 'nothing is left waiting');

group('7. Natural 20 always finds, natural 1 never does');
await openSearch(40);
await say('20');
assert(!(await hidden()), 'a 20 finds even past the total');
await openSearch(2);
await say('1');
assert(await hidden(), 'a 1 misses even under the total');

group('8. The checkRoll field works too');
await openSearch(15);
await say('here', { checkRoll: 18 });
assert(!(await hidden()), 'found from the field');

group('9. A reply that repeats SEARCH after the die does not ask twice');
await openSearch(15);
llm.reply('Nothing. [SEARCH: Searcher="Player" Target="Goblin"]');
await say('3');
assert(!(await getPendingRoll(sessionId)), 'no second ask');

group('10. Heroic Inspiration rerolls the same Search');
await openSearch(15);
await say('3');
await grantHeroicInspiration('player', pc);
assert((await requestHeroicReroll(sessionId)).success, 'the reroll is issued');
await say('18');
assert(!(await hidden()), 'the new die finds the goblin');

group('11. Dim light: two dice, the lower counts');
await marker('[ROOM_LIGHT: Level="dim" Place="the cellar"]');
res = await openSearch(15);
pending = await getPendingRoll(sessionId);
assert(pending?.advantage === 'disadvantage' && /dim/i.test(pending.advantageReason || ''), `disadvantage, and it says why (got ${pending?.advantageReason})`);
assert((res.body?.rollPrompts || []).some((p) => /two d20s \(disadvantage/.test(p)), 'both dice are asked for');
res = await say('18');
assert(await waiting() && /Roll two d20s and send both/.test(res.body?.narrative || ''), 'one die does not settle it');
res = await say('here', { checkRoll: 18 });
assert(await waiting(), 'nor does one checkRoll');
res = await say('18 and 25');
assert(await waiting(), 'an impossible second die is not taken');
res = await say('look again');
assert(await waiting(), 'words leave it waiting');
for (const [typed, low, found] of [['18 and 3', 3, false], ['3 and 18', 3, false], ['18 and 12', 12, true], ['12 and 18', 12, true]]) {
  await openSearch(15);
  res = await say(typed);
  const row = (await reported()).at(-1);
  assert(row.taken_die === low && (await hidden()) === !found, `"${typed}": ${low} counts, ${found ? 'found' : 'still hidden'}`);
  assert(showsNoDc(res, 15), 'no difficulty number');
}
await openSearch(15);
await say('here', { checkRoll: 17, checkRoll2: 11 });
assert((await reported()).at(-1).taken_die === 11 && !(await hidden()), 'both fields: 11 counts, 17 total finds');

group('12. A total the player already rolled still resolves at once');
await openSearch(15);
const cfg = await config();
delete cfg.pendingRoll;
delete cfg.pendingSearch;
await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
await toPlayerTurn();
const invented = (await marker('[SEARCH: Searcher="Player" Target="Goblin" Perception="19"]', 'I look for the goblin'))[0].result;
assert(!invented.found && !!(await getPendingRoll(sessionId)), 'a total only the DM wrote finds nobody: the player is asked');
const cleared = await config();
delete cleared.pendingRoll;
delete cleared.pendingSearch;
await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cleared), sessionId]);
await toPlayerTurn();
const given = (await marker('[SEARCH: Searcher="Player" Target="Goblin" Perception="19"]', 'I rolled a 19'))[0].result;
assert(given.found === true && !(await getPendingRoll(sessionId)), 'found, nothing asked');

group('13. Nothing to see by: fails without a roll, as before');
await marker('[ROOM_LIGHT: Level="dark" Place="the cellar"]');
await toPlayerTurn();
await setField(sessionId, seq, goblinKey, 'hidden', { total: 1 });
const blind = (await marker('[SEARCH: Searcher="Player" Target="Goblin"]'))[0].result;
assert(blind.success === false && /cannot see/.test(blind.reason) && !(await getPendingRoll(sessionId)), 'no ask, not found');
assert(await serverRolls() === 0, 'the engine never rolled the player\'s Perception');

group('14. A companion\'s Search stays engine-rolled');
await marker('[ROOM_LIGHT: Level="bright" Place="the cellar"]');
const npcId = Number((await dbRun("INSERT INTO npcs (name, race) VALUES ('Lyra', 'Human')")).lastInsertRowid);
await dbRun(
  `INSERT INTO companions (npc_id, recruited_by_character_id, status, progression_type, companion_class, companion_level, companion_current_hp, companion_max_hp)
   VALUES (?, ?, 'active', 'class_based', 'Fighter', 3, 24, 24)`,
  [npcId, pc]
);
const [sneak] = await createEncounterEnemies(sessionId, seq + 1, [{ name: 'Sneak', maxHp: 7, armorClass: 12, attackBonus: 3, damageDice: '1d6', dexMod: 1 }]);
const sneakKey = `combat:${sessionId}:${seq + 1}:${sneak.id}`;
await initializeTurnOrder(sessionId, seq + 1, [
  { name: 'Lyra', type: 'companion', key: await assignWorldId('npcs', npcId) },
  { name: 'Sneak', type: 'enemy', key: sneakKey },
]);
await setField(sessionId, seq + 1, sneakKey, 'hidden', { total: 10 });
const comp = (await marker('[SEARCH: Searcher="Lyra" Target="Sneak"]'))[0].result;
assert(Number.isInteger(comp.die) && !comp.pending && !(await getPendingRoll(sessionId)), `rolled by the engine (got ${JSON.stringify(comp)})`);

await server.close();
restoreLlm();
console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

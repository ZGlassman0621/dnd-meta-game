/**
 * HOMEBREW HB-MORALE (Zach, 2026-12-23; Q38, Q50, A6): two things test the
 * enemy's nerve, once each; a break gives the party +1 and is announced;
 * some never break; companions can break too, the player never rolls.
 */
import { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js';
import { checkMorale, checkPartyMorale, getMoraleBuff, leaderOf } from '../server/services/moraleService.js';
import { createEncounterEnemies, applyDamageToEnemy } from '../server/services/enemyCombatService.js';
import { initializeTurnOrder } from '../server/services/combatTurnService.js';
import { changeFacts, readFacts } from '../server/services/combatFactsService.js';

let passed = 0;
let failed = 0;
const assert = (ok, m) => { if (ok) { console.log(`  ✓ ${m}`); passed++; } else { console.error(`  ✗ ${m}`); failed++; } };
const group = (n) => console.log(`\n=== ${n} ===\n`);

await initDatabase();
const camp = Number((await dbRun("INSERT INTO campaigns (name, setting, status) VALUES ('TEST_MORALE', 'FR', 'active')")).lastInsertRowid);
const pc = Number((await dbRun("INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience_to_next_level, campaign_id) VALUES ('Hero', 'Fighter', 'Human', 3, 30, 30, 'T', 900, ?)", [camp])).lastInsertRowid);
const sess = Number((await dbRun('INSERT INTO dm_sessions (character_id) VALUES (?)', [pc])).lastInsertRowid);
let seq = 0;
async function fight(names, party = [{ name: 'Hero', type: 'player' }]) {
  seq += 1;
  await createEncounterEnemies(sess, seq, names.map((name) => ({ name, maxHp: 7, armorClass: 15, attackBonus: 4, damageDice: '1d6+2', dexMod: 2 })));
  await initializeTurnOrder(sess, seq, [...party, ...names.map((name) => ({ name, type: 'enemy' }))]);
  return seq;
}
const kill = (n) => applyDamageToEnemy(sess, seq, n, 50);
const statuses = async () => Object.fromEntries((await dbAll('SELECT name, status FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [sess, seq])).map((r) => [r.name, r.status]));

group('half of them down, once');
await fight(['Goblin 1', 'Goblin 2', 'Goblin 3', 'Goblin 4']);
await kill('Goblin 1');
assert((await checkMorale(sess, seq)).triggered === false, 'a quarter down tests nobody');
await kill('Goblin 2');
const half = await checkMorale(sess, seq);
assert(half.triggered && half.why === 'half', 'half down tests the rest');
assert(half.breakChecks.length === 2 && half.breakChecks.every((c) => c.dc === 10), 'both survivors roll, DC 10');
assert((await checkMorale(sess, seq)).triggered === false, 'and the same trigger never tests twice');

group('over many fights: the break, the +1 and the announcement go together');
let broke = 0; let held = 0; let wrong = 0;
for (let i = 0; i < 40; i++) {
  await fight(['Bandit 1', 'Bandit 2']);
  await kill('Bandit 1');
  const m = await checkMorale(sess, seq);
  const buff = await getMoraleBuff(sess, seq, 'friendlies');
  const st = (await statuses())['Bandit 2'];
  if (m.breakChecks[0].outcome === 'fled') {
    broke += 1;
    if (buff !== 1 || st !== 'fled' || !/morale is broken/.test(m.announce?.[0].say || '') || !/Bandit 2 turns to flee/.test(m.announce[0].say) || !/\+1 to attack rolls/.test(m.announce[0].say)) wrong += 1;
  } else { held += 1; if (buff !== 0 || st !== 'active' || m.announce) wrong += 1; }
}
assert(broke > 0 && held > 0, `both happen (${broke} broke, ${held} held)`);
assert(wrong === 0, 'every break gave +1, wrote "fled" and was announced; no hold did');

group('the leader falling is the other trigger');
await fight(['Bandit Captain', 'Bandit 1', 'Bandit 2', 'Bandit 3', 'Bandit 4']);
await kill('Bandit Captain');
const lead = await checkMorale(sess, seq);
assert(lead.triggered && lead.why === 'leader' && lead.leader === 'Bandit Captain', 'one in five down, but it was the captain');
await fight(['Rat 1', 'Rat 2', 'Rat 3', 'Rat 4', 'Rat 5']);
assert(leaderOf(await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [sess, seq])) === null, 'five alike have no leader');
const named = await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [sess, seq]);
await changeFacts(sess, seq, (f) => { f.leader = leaderOf(named, 'Rat 3'); });
await kill('Rat 3');
assert((await checkMorale(sess, seq)).why === 'leader', 'unless the DM named one');

group('some never break (Q9)');
await fight(['Skeleton 1', 'Skeleton 2', 'Cult Fanatic 1', 'Cult Fanatic 2']);
await kill('Skeleton 1'); await kill('Cult Fanatic 1');
const never = await checkMorale(sess, seq);
assert(never.triggered && never.breakChecks.every((c) => c.outcome === 'never_breaks' && c.roll === undefined), 'mindless undead and fanatics are not even asked to roll');
assert((await getMoraleBuff(sess, seq, 'friendlies')) === 0 && !never.announce, 'no +1, nothing announced');

group('the party (Q38): companions roll, the player never does');
const comps = [];
for (const name of ['Brenna', 'Ulf', 'Tove']) {
  const npc = Number((await dbRun("INSERT INTO npcs (name, race) VALUES (?, 'Human')", [name])).lastInsertRowid);
  await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_current_hp, companion_max_hp, status) VALUES (?, ?, 'Fighter', 3, 20, 20, 'active')", [npc, pc]);
  comps.push({ name, type: 'companion' });
}
const party = [{ name: 'Hero', type: 'player' }, ...comps];
let ran = 0; let stayed = 0; let playerRolled = 0;
for (let i = 0; i < 20; i++) {
  await fight(['Ogre 1'], party);
  if (i === 0) assert((await checkPartyMorale(sess, seq)) === null, 'nobody down: nobody rolls');
  await dbRun("UPDATE companions SET companion_current_hp = 0 WHERE npc_id IN (SELECT id FROM npcs WHERE name IN ('Brenna', 'Ulf'))");
  const m = await checkPartyMorale(sess, seq);
  if (!m?.triggered || m.checks.length !== 1 || m.checks[0].name !== 'Tove') playerRolled += 1;
  if (m.fled) { ran += 1; if ((await readFacts(sess, seq)).left?.Tove !== 'fled' || !/Tove breaks and runs/.test(m.announce[0].say)) playerRolled += 1; } else stayed += 1;
  if ((await checkPartyMorale(sess, seq)) !== null) playerRolled += 1;
  await dbRun('UPDATE companions SET companion_current_hp = 20');
}
assert(playerRolled === 0, 'only the companion still up rolls, once, and a break is recorded and announced');
assert(ran > 0 && stayed > 0, `she runs sometimes and stays sometimes (${ran} / ${stayed})`);

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

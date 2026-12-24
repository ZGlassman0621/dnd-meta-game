/**
 * A kill puts nothing in anybody's pack (Zach, 2026-12-23: loot is found, not
 * awarded). Every way the party can kill an enemy goes through one function;
 * this drives it and looks at the pack, the dealt record and the death event.
 */
import { initDatabase, dbRun, dbGet } from '../server/database.js';
import { createEncounterEnemies, applyPartyDamageToEnemy } from '../server/services/enemyCombatService.js';

let passed = 0;
let failed = 0;
const assert = (ok, m) => { if (ok) { console.log(`  ✓ ${m}`); passed++; } else { console.error(`  ✗ ${m}`); failed++; } };

await initDatabase();
const camp = Number((await dbRun(`INSERT INTO campaigns (name, setting, status) VALUES ('TEST_NOLOOT', 'FR', 'active')`)).lastInsertRowid);
const pack = JSON.stringify([{ name: 'Rope', quantity: 1 }]);
const pc = Number((await dbRun(`INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience_to_next_level, campaign_id, inventory, gold_gp) VALUES ('Hero', 'Fighter', 'Human', 3, 30, 30, 'T', 900, ?, ?, 7)`, [camp, pack])).lastInsertRowid);
const session = Number((await dbRun('INSERT INTO dm_sessions (character_id) VALUES (?)', [pc])).lastInsertRowid);

console.log('\n=== A kill, by the party ===\n');
await createEncounterEnemies(session, 1, [1, 2, 3, 4].map((n) => ({ name: `Rat ${n}`, maxHp: 7, armorClass: 12, attackBonus: 4, damageDice: '1d4+2', dexMod: 2 })));
for (const n of [1, 2, 3, 4]) {
  const r = await applyPartyDamageToEnemy(session, 1, `Rat ${n}`, 20, pc);
  if (n === 1) {
    assert(r?.killed === true, 'the rat is dead');
    assert(!r.loot, 'and the result carries no loot');
  }
}
const row = await dbGet('SELECT inventory, gold_gp, class_resources_json FROM characters WHERE id = ?', [pc]);
assert(row.inventory === pack, 'four kills on, the pack is exactly as it was');
assert(row.gold_gp === 7, 'and so is the purse');
assert(!/"loot"/.test(row.class_resources_json || ''), 'nothing was marked as dealt');
const looted = await dbGet('SELECT COUNT(*) AS n FROM combat_death_events WHERE session_id = ? AND looted = 1', [session]);
assert(Number(looted.n) === 0, 'and no body counts as searched');

console.log(`\nResults: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

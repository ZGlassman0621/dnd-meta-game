// Shared by the martial-feats engine tests: a throwaway database, real marker
// handlers, and a fight to swing in. The player's dice are reported numbers;
// engine dice are fixed through Math.random (engineDice).
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-martial-')));
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
export const svc = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);
export const { initDatabase, dbAll, dbGet, dbRun } = await svc('server/database.js');
await initDatabase();
export const pas = await svc('server/services/partyAttackService.js');
export const es = await svc('server/services/enemyCombatService.js');
export const ct = await svc('server/services/combatTurnService.js');
export const tl = await svc('server/services/turnLedgerService.js');
export const mv = await svc('server/services/movementService.js');
export const fm = await svc('server/services/featMechanicsService.js');
export const dice = await svc('server/services/playerReactionDiceService.js');
export const { dispatchParsedMarker, processResponseMarkers } = await svc('server/services/markerPipeline.js');
await svc('server/services/combatMarkerService.js');
await svc('server/services/spellCastService.js');
export const { calculateCombatStats } = await svc('server/services/combatStatsService.js');
export const { FEATURES, MARTIAL_FEAT_DATA, martialPromptLines } = await svc('server/data/martialFeatMechanics.js');
export const { martialDefense } = await svc('server/services/martialFeatService.js');

let passed = 0; let failed = 0;
export const eq = (a, b, msg) => { try { assert.deepStrictEqual(a, b); passed++; } catch { failed++; console.error(`FAIL: ${msg} | got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); } };
export const ok = (c, msg) => eq(!!c, true, msg);
export async function group(name, fn) { console.log(`== ${name}`); try { await fn(); } catch (e) { failed++; console.error(`FAIL: ${name} threw: ${e.stack}`); } finally { Math.random = realRandom; } }
const realRandom = Math.random;
/** Every engine die shows its lowest face (0) or highest (0.999). */
export const engineDice = (x) => { Math.random = () => x; };

export async function insertRow(table, over = {}) {
  const cols = []; const vals = [];
  for (const c of await dbAll(`PRAGMA table_info(${table})`)) {
    if (c.name === 'id') continue;
    if (c.name in over) { cols.push(c.name); vals.push(over[c.name]); } else if (c.notnull && c.dflt_value == null) { cols.push(c.name); vals.push(/INT/i.test(c.type) ? 1 : `TEST_${c.name}`); }
  }
  return Number((await dbRun(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, vals)).lastInsertRowid);
}
export const SCORES = { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }; // +3 +2 +2
const weapon = (n) => (n ? { name: n } : null);
/** A level 4 fighter (PB 2) in a fight with enemies of 200 HP. */
export async function fight({ feats = [], main, off = null, enemies = 1, ac = 12, inventory = [], order = true, scores = SCORES, equipment = {}, level = 4, stats = null, mastered = [] } = {}) {
  const pcId = await insertRow('characters', {
    name: 'Brannoc', class: 'Fighter', level, current_hp: 40, max_hp: 40, armor_class: 12, race: 'Human', size: 'Medium',
    ability_scores: JSON.stringify(scores), skills: '[]', mastered_weapons: JSON.stringify(mastered), feats: JSON.stringify(feats.map((k) => ({ key: k, name: MARTIAL_FEAT_DATA.get(k).name }))),
    equipment: JSON.stringify({ mainHand: weapon(main), offHand: weapon(off), ...equipment }), inventory: JSON.stringify(inventory),
  });
  const sid = await insertRow('dm_sessions', { character_id: pcId, status: 'active' });
  const foes = await es.createEncounterEnemies(sid, 1, Array.from({ length: enemies }, (_, i) => ({ name: `Ogre${i + 1}`, maxHp: 200, armorClass: ac, attackBonus: 0, damageDice: '1d6', dexMod: 0 })));
  if (stats) for (const f of foes) await dbRun('UPDATE combat_enemies SET stats_json = ? WHERE id = ?', [JSON.stringify(stats), f.id]);
  const pcKey = await tl.ledgerKeyForPlayer(pcId);
  const turnOrder = [{ name: 'Brannoc', type: 'player', key: pcKey }, ...foes.map((f) => ({ name: f.name, type: 'enemy', key: `combat:${sid}:1:${f.id}` }))];
  if (order) await ct.initializeTurnOrder(sid, 1, turnOrder);
  const ctx = { sessionId: sid, characterId: pcId };
  const f = {
    pcId, sid, pcKey, foes,
    enemy: (i = 0) => dbGet('SELECT * FROM combat_enemies WHERE id = ?', [foes[i].id]),
    pc: () => dbGet('SELECT * FROM characters WHERE id = ?', [pcId]),
    lost: async (i = 0) => 200 - (await f.enemy(i)).current_hp,
    conds: async (i = 0) => JSON.parse((await f.enemy(i)).active_conditions || '[]').map((c) => c.key || c),
    mark: async (key, parsed) => (await dispatchParsedMarker(key, parsed, ctx)).result,
    attack: (o = {}) => f.mark('ATTACK', { Attacker: 'Brannoc', Target: 'Ogre1', ...o }),
    /** Declare, report the d20 and the damage dice. */
    swing: async (o = {}, d20 = 15, dmg = 5) => {
      const p = await f.attack(o);
      if (!p?.pending) return p;
      const need = p.mode && p.mode !== 'normal' ? [d20, d20] : [d20];
      const r = await pas.resolveReportedAttack(sid, pcId, need);
      return r?.awaitingDamage ? { ...(await pas.resolveReportedDamage(sid, pcId, dmg)), asked: r.damageDiceText } : r;
    },
    use: (Feat, Option, more = {}) => f.mark('FEAT_USE', { Feat, Option, ...more }),
    answer: (n) => dice.settleReactionDie(sid, n),
    nextTurn: () => ct.advanceTurn(sid, 1),
    myTurn: async () => { for (let i = 0; i < foes.length + 1; i++) await ct.advanceTurn(sid, 1); },
  };
  return f;
}

export function finish() {
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  process.exit(failed ? 1 : 0);
}

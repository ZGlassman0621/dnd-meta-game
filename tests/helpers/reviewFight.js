// Shared by the combat-review tests: a hero, companions and a fight in the runner's
// throwaway database, the real handlers, and the real route when a turn is played.
// Engine dice are fixed through Math.random (engineDice); the player's are reported.
import { dbAll, dbGet, dbRun, initDatabase } from '../../server/database.js';
import { safeParse } from '../../server/utils/safeParse.js';
import { installLlmStub, seedTurnFixture, startTurnServer } from './llmHarness.js';

await initDatabase();
export const svc = (name) => import(`../../server/services/${name}.js`);
export { dbAll, dbGet, dbRun, safeParse };
export const { processResponseMarkers, dispatchParsedMarker } = await svc('markerPipeline');
export const facts = await svc('combatFactsService');
export const ct = await svc('combatTurnService');
export const D = await svc('defeatOutcomeService');
const { assignWorldId } = await svc('worldIdService');

let passed = 0; let failed = 0;
export const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const RANDOM = Math.random;
export const engineDice = (x) => { Math.random = x == null ? RANDOM : () => x; };
export async function withDice(x, fn) { engineDice(x); try { return await fn(); } finally { engineDice(null); } }
/** The engine's dice in order, each as { sides, face }; anything after them is random. */
export async function withFaces(faces, fn) {
  const left = [...faces];
  Math.random = () => { const f = left.shift(); return f ? (f[0] - 0.5) / f[1] : RANDOM(); };
  try { return await fn(); } finally { engineDice(null); }
}
export async function group(name, fn) {
  console.log(`\n=== ${name} ===`);
  try { await fn(); } catch (e) { failed++; console.log(`  ✗ ${name} threw: ${e.stack}`); } finally { engineDice(null); }
}

let n = 0;
export async function hero({ hp = 20, maxHp = 20, level = 3, cls = 'Fighter', race = 'Human', scores = {}, items = [], equipment = null, held = false, ...cols } = {}) {
  n += 1;
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_REVIEW_${n}`, hp, maxHp });
  await dbRun('UPDATE characters SET name = ?, class = ?, race = ?, level = ?, armor_class = 12, ability_scores = ?, inventory = ?, equipment = ?, class_resources_json = ? WHERE id = ?',
    ['Tamsin', cls, race, level, JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10, ...scores }), JSON.stringify(items),
      JSON.stringify(equipment || { mainHand: { name: 'Longsword' } }), JSON.stringify({ used: { heroicInspiration: held ? 0 : 1 } }), f.characterId]);
  for (const [k, v] of Object.entries(cols)) await dbRun(`UPDATE characters SET ${k} = ? WHERE id = ?`, [v, f.characterId]);
  await assignWorldId('characters', f.characterId).catch(() => {});
  const ctx = { sessionId: f.sessionId, characterId: f.characterId };
  return Object.assign(f, {
    ctx, comps: [],
    pc: () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]),
    set: (col, v) => dbRun(`UPDATE characters SET ${col} = ? WHERE id = ?`, [v, f.characterId]),
    cfg: async () => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config, {}) || {},
    setCfg: async (o) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify({ ...await f.cfg(), ...o }), f.sessionId]),
    mark: async (key, parsed) => (await dispatchParsedMarker(key, parsed, ctx)).result,
    say: (text) => processResponseMarkers(text, ctx),
  });
}

export async function companion(f, name, { hp = 20, max = 20, level = 3, cls = 'Fighter', scores = {}, ...cols } = {}) {
  const npc = Number((await dbRun("INSERT INTO npcs (name, race) VALUES (?, 'Human')", [name])).lastInsertRowid);
  const id = Number((await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status, companion_ability_scores, armor_class) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 13)",
    [npc, f.characterId, cls, level, max, hp, JSON.stringify({ str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10, ...scores })])).lastInsertRowid);
  for (const [k, v] of Object.entries(cols)) await dbRun(`UPDATE companions SET ${k} = ? WHERE id = ?`, [v, id]);
  const c = { id, npc, name, row: () => dbGet('SELECT * FROM companions WHERE id = ?', [id]), set: (col, v) => dbRun(`UPDATE companions SET ${col} = ? WHERE id = ?`, [v, id]) };
  f.comps.push(c);
  return c;
}

export const HUMANOID = { name: 'Bandit', type: 'Humanoid', cr: '1/8', abilities: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 } };
export const BEAST = { name: 'Giant Rat', type: 'Beast', cr: '1/8', abilities: { str: 7, dex: 16, con: 11, int: 2, wis: 10, cha: 4 } };
/** A fight already running, the hero first in the order. enemies: names, or { name, hp, ac, stats }. */
export async function fight(f, enemies, { want = 'kill', first = 'player', hp = 20 } = {}) {
  const seq = Number((await dbGet('SELECT COALESCE(MAX(encounter_seq), 0) + 1 AS n FROM combat_enemies WHERE session_id = ?', [f.sessionId])).n);
  const rows = [];
  for (const e of enemies.map((x) => (typeof x === 'string' ? { name: x } : x))) {
    const id = Number((await dbRun("INSERT INTO combat_enemies (session_id, encounter_seq, name, max_hp, current_hp, armor_class, attack_bonus, damage_dice, dex_mod, status, stats_json) VALUES (?, ?, ?, ?, ?, ?, 4, '1d6', 1, 'active', ?)",
      [f.sessionId, seq, e.name, e.hp ?? hp, e.hp ?? hp, e.ac ?? 12, JSON.stringify(e.stats || HUMANOID)])).lastInsertRowid);
    rows.push({ id, name: e.name, key: `combat:${f.sessionId}:${seq}:${id}`, row: () => dbGet('SELECT * FROM combat_enemies WHERE id = ?', [id]), set: (col, v) => dbRun(`UPDATE combat_enemies SET ${col} = ? WHERE id = ?`, [v, id]) });
  }
  const { ledgerKeyForCompanion, ledgerKeyForPlayer } = await svc('turnLedgerService');
  const comps = [];
  for (const c of f.comps) comps.push({ name: c.name, type: 'companion', key: await ledgerKeyForCompanion({ id: c.id, npc_id: c.npc }), initiative: 15 });
  const mine = { name: 'Tamsin', type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 };
  const theirs = rows.map((e) => ({ name: e.name, type: 'enemy', key: e.key, initiative: 5 }));
  await ct.initializeTurnOrder(f.sessionId, seq, first === 'player' ? [mine, ...comps, ...theirs] : [...theirs, mine, ...comps]);
  await D.recordFightStart({ sessionId: f.sessionId, encounterSeq: seq, characterId: f.characterId, place: null, wave: null });
  const rec = safeParse((await dbGet('SELECT wants_json FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, seq])).wants_json, {});
  for (const g of Object.keys(rec)) rec[g].want = want;
  await dbRun('UPDATE fight_records SET wants_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify(rec), f.sessionId, seq]);
  return {
    seq, foes: rows, me: mine, comps, facts: () => facts.readFacts(f.sessionId, seq),
    next: () => ct.advanceTurn(f.sessionId, seq), turn: () => ct.getTurnState(f.sessionId, seq),
    over: () => dbRun('DELETE FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, seq]),
  };
}

let table = null;
/** The real route over the scripted DM: { llm, play(f, action, body) }. */
/** The rules that change how a fight starts and ends, off for older suites, on here. */
process.env.FF_HOMEBREW_REACTION_ROLL = 'true';
process.env.FF_HOMEBREW_CHASE = 'true';
export async function atTheTable() {
  if (table) return table;
  const llm = installLlmStub({ strict: false, fallback: 'A beat passes.' });
  const server = await startTurnServer();
  table = { llm, server, play: async (f, action, body = {}) => (await server.post(`/api/dm-session/${f.sessionId}/message`, { action, ...body })).body };
  return table;
}

export function finish() {
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  process.exit(failed ? 1 : 0);
}

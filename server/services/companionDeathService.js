/**
 * How a companion dies, and what stands between them and it (docs/pm/slower-revival, 2026-12-21;
 * companions-systems-review CQ5, Zach 2026-12-28): the same rules, and the same protections, as the hero.
 *
 *   Saves     the engine rolls a companion's death saves, on their own turn in a fight and once a message
 *             outside one. A 20 puts them on their feet with 1 hit point, a 1 counts twice, exhaustion weighs.
 *   Rescue    at the third failure, by a save or by a blow at 0, the one roll the hero has (HB-LAST-CHANCE,
 *             the same 10%): once for each of them in each fight, by somebody who could plausibly be there.
 *             When the whole party was down, the party's own roll covered them, and there is no second.
 *             It costs what it costs the hero: arms, valuables and coin left where they fell, a life owed,
 *             and a day at 0 hit points, out of the fight. No exhaustion.
 *   The end   every way a companion can die stamps the moment in companions.death_stamp (every revival spell
 *             has a window) and puts the death on record (companionBodyService). Exhaustion's last level, the
 *             cold and a word that kills give no roll: they give the hero none.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll, rollD20 } from '../utils/rng.js';
import { getCurrentEncounterSeq } from './enemyCombatService.js';
import { getTurnState } from './combatTurnService.js';
import { absoluteHour, clockFor, startStableRecovery } from './healersKitService.js';

/** Dead, on a companions row: by status, or at 0 HP with three failed saves. */
export const isDeadCompanion = (c) => ['dead', 'deceased'].includes(c?.status)
  || ((Number(c?.companion_current_hp) || 0) === 0 && (Number(c?.death_save_failures) || 0) >= 3);

/** The fight being fought now: { seq, state }, or null. */
export async function runningFight(sessionId) {
  const seq = sessionId ? await getCurrentEncounterSeq(sessionId) : null;
  const state = seq ? await getTurnState(sessionId, seq).catch(() => null) : null;
  return state ? { seq, state } : null;
}

/** This moment, as a death is stamped with it. */
export async function momentNow(sessionId, characterId) {
  const fight = await runningFight(sessionId);
  return { seq: fight?.seq ?? null, round: fight?.state.round ?? null, hour: absoluteHour(await clockFor(characterId)) };
}

const activeSession = async (characterId) => (await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [characterId]))?.id ?? null;

/** Record when this companion died, and the death itself, once. Never fails the death. */
export async function stampCompanionDeath(companionId, { cause = null } = {}) {
  try {
    const c = await dbGet('SELECT recruited_by_character_id AS hero FROM companions WHERE id = ? AND death_stamp IS NULL', [companionId]);
    if (!c) return;
    const sessionId = await activeSession(c.hero);
    await dbRun('UPDATE companions SET death_stamp = ? WHERE id = ?', [JSON.stringify(await momentNow(sessionId, c.hero)), companionId]);
    await (await import('./companionBodyService.js')).recordCompanionDeath(companionId, { cause, sessionId });
  } catch (e) { console.error('[companionDeathService] death record failed:', e.message); }
}

// ── The one roll ───────────────────────────────────────────────────────────
/** Who could reach a companion who is dying: the hero on their feet, then whoever could have reached the hero there. */
export async function saviorFor(companion) {
  const heroId = Number(companion.recruited_by_character_id);
  const hero = await dbGet('SELECT id, name, current_hp, is_dead, captive_json FROM characters WHERE id = ?', [heroId]);
  if (hero && !hero.is_dead && !hero.captive_json && Number(hero.current_hp) > 0) return { kind: 'hero', name: hero.name, npcId: null };
  const { plausibleSavior } = await import('./lastChanceService.js');
  return plausibleSavior(heroId, { companion });
}

const fightKey = async (sessionId) => Number((await dbGet('SELECT MAX(encounter_seq) AS seq FROM combat_turn_state WHERE session_id = ?', [sessionId]))?.seq || 0);
const RECOVERY_HOURS = 24;

/** The death point: null when death stands, else { roll, savior, price }. Never throws. */
export async function companionLastChance(companionId, sessionId = null) {
  try {
    const c = await dbGet('SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]);
    const sid = c && (sessionId ?? await activeSession(c.recruited_by_character_id));
    if (!sid) return null;
    const key = await fightKey(sid);
    if (await dbGet('SELECT 1 AS ok FROM companion_last_chances WHERE session_id = ? AND fight_key = ? AND companion_id = ?', [sid, key, companionId])) return null;
    const savior = await saviorFor(c);
    if (!savior) return null; // nobody could reach them
    const { LAST_CHANCE_PERCENT } = await import('./lastChanceService.js');
    const d100 = roll(100, 1, { reason: `last chance for ${c.name}: ${savior.name}` }).total;
    const saved = d100 <= LAST_CHANCE_PERCENT;
    const cost = saved ? await payForRescue(c, savior, { sid, key }) : null;
    await dbRun('INSERT INTO companion_last_chances (session_id, fight_key, companion_id, roll, saved, savior_json, cost) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [sid, key, companionId, d100, saved ? 1 : 0, JSON.stringify(savior), cost && JSON.stringify(cost)]);
    return saved ? { roll: d100, savior, price: cost.price } : null;
  } catch (e) {
    console.error('[companionDeathService] last chance failed:', e.message);
    return null;
  }
}

/** The party's own roll covered whoever was down with the hero. */
export async function coveredByPartyRoll(sessionId, companionIds, d100, saved) {
  const key = await fightKey(sessionId);
  for (const id of companionIds) {
    await dbRun("INSERT OR IGNORE INTO companion_last_chances (session_id, fight_key, companion_id, roll, saved, savior_json) VALUES (?, ?, ?, ?, ?, '{\"kind\":\"party\"}')", [sessionId, key, id, d100, saved ? 1 : 0]);
  }
}

async function payForRescue(c, savior, { sid, key }) {
  const { isTaken } = await import('./captureService.js');
  const hero = await dbGet('SELECT current_location FROM characters WHERE id = ?', [c.recruited_by_character_id]);
  const where = hero?.current_location || 'the place where they fell';
  const items = safeParse(c.inventory, []) || [];
  const worn = safeParse(c.equipment, {}) || {};
  const left = { place: where, items: [], worn: {}, cp: (Number(c.gold_gp) || 0) * 100 + (Number(c.gold_sp) || 0) * 10 + (Number(c.gold_cp) || 0), owedTo: savior.name, recovered: false };
  const kept = (Array.isArray(items) ? items : []).filter((i) => { if (!isTaken(i, c.companion_class)) return true; left.items.push(i); return false; });
  if (!Array.isArray(worn)) for (const [slot, i] of Object.entries(worn)) if (i?.name && (['mainHand', 'offHand', 'ranged'].includes(slot) || (slot !== 'armor' && isTaken(i, c.companion_class)))) { left.worn[slot] = i; worn[slot] = null; }
  await dbRun('UPDATE companions SET inventory = ?, equipment = ?, gold_gp = 0, gold_sp = 0, gold_cp = 0 WHERE id = ?', [JSON.stringify(kept), JSON.stringify(worn), c.id]);
  if (key) {
    const { changeFacts } = await import('./combatFactsService.js');
    await changeFacts(sid, key, (f) => { f.left = { ...(f.left || {}), [c.name]: 'carried clear' }; }).catch(() => {});
  }
  const names = [...Object.values(left.worn), ...left.items].map((i) => i?.name || String(i)).concat(left.cp ? ['their coin'] : []);
  left.price = `${names.length ? `Left where ${c.name} fell: ${names.join(', ')}. ` : ''}${c.name} owes ${savior.name} their life, and will be a day coming round.`;
  return left;
}

/** Stable at 0, and a day before they come round of themselves. */
async function heldFromDeath(companionId) {
  const c = await dbGet('SELECT recruited_by_character_id AS hero FROM companions WHERE id = ?', [companionId]);
  const now = absoluteHour(await clockFor(c.hero));
  await dbRun('UPDATE companions SET companion_current_hp = 0, death_save_successes = 3, death_save_failures = 0, stable_recover_at = ? WHERE id = ?', [now + RECOVERY_HOURS, companionId]);
}
/** The third failure: the roll, and then life at 0 hit points or the end of it. Returns the rescue, or null. */
export async function thirdFailure(companionId, { cause = null, sessionId = null } = {}) {
  const saved = await companionLastChance(companionId, sessionId);
  if (saved) { await heldFromDeath(companionId); return saved; }
  await stampCompanionDeath(companionId, { cause });
  return null;
}

// ── Saves ──────────────────────────────────────────────────────────────────
/**
 * One death save for a companion at 0 hit points: the engine's die, since nobody at the table plays them.
 * Null when they are not dying. `die` is for tests.
 */
export async function rollCompanionDeathSave(companionId, { sessionId = null, die = null } = {}) {
  const c = await dbGet('SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]);
  if (!c || isDeadCompanion(c) || Number(c.companion_current_hp) > 0 || Number(c.death_save_successes) >= 3) return null;
  const { getConditions, d20Penalty, d20PenaltySource } = await import('./conditionService.js');
  const { loadSpeciesActor, luckyDie } = await import('./speciesTraitService.js');
  const conditions = await getConditions('companion', companionId);
  const penalty = d20Penalty(conditions);
  // Halfling Luck: a companion's 1 is rolled again and the new die stands.
  const d20 = luckyDie(await loadSpeciesActor('companion', companionId), die ?? rollD20(`death save: ${c.name}`));
  const base = { type: 'companion_death_save', companionId: Number(companionId), name: c.name, roll: d20, penalty, penaltySource: d20PenaltySource(conditions), died: false, stabilised: false };
  if (d20 === 20) {
    await dbRun('UPDATE companions SET companion_current_hp = 1, death_save_successes = 0, death_save_failures = 0, stable_recover_at = NULL WHERE id = ?', [companionId]);
    return { ...base, outcome: 'revived', successes: 0, failures: 0, currentHp: 1 };
  }
  let successes = Number(c.death_save_successes) || 0;
  let failures = Number(c.death_save_failures) || 0;
  const outcome = d20 === 1 ? 'critical_failure' : d20 + penalty >= 10 ? 'success' : 'failure';
  if (outcome === 'success') successes += 1; else failures = Math.min(3, failures + (d20 === 1 ? 2 : 1));
  await dbRun('UPDATE companions SET death_save_successes = ?, death_save_failures = ? WHERE id = ?', [successes, successes >= 3 ? 0 : failures, companionId]);
  if (failures >= 3) {
    const saved = await thirdFailure(companionId, { cause: 'their wounds', sessionId });
    return { ...base, outcome: saved ? 'saved' : 'died', successes: saved ? 3 : successes, failures: saved ? 0 : 3, currentHp: 0, died: !saved, stabilised: !!saved, ...(saved ? { savedFromDeath: saved } : {}) };
  }
  const stabilised = successes >= 3;
  const recovery = stabilised ? await startStableRecovery({ kind: 'companion', id: Number(companionId) }) : null;
  return { ...base, outcome: stabilised ? 'stabilised' : outcome, successes, failures: stabilised ? 0 : failures, currentHp: 0, stabilised, ...(recovery ? { recovery } : {}) };
}

const many = (k, one, more) => `${k} ${k === 1 ? one : more}`;
/** As the table hears it. */
export function companionSaveSaid(r) {
  if (r.died) return `${r.name}'s breath stops, and does not come again. ${r.name} is dead.`;
  if (r.savedFromDeath) return `${r.name} should have died. ${r.savedFromDeath.savior.name === 'a stranger' ? 'A stranger' : r.savedFromDeath.savior.name} pulls them back. ${r.savedFromDeath.price}`;
  if (r.outcome === 'revived') return `${r.name}'s eyes snap open. They are awake, with 1 hit point.`;
  if (r.stabilised) return `${r.name}'s breathing steadies. They will live, though they do not wake.`;
  const how = r.outcome === 'critical_failure' ? `${r.name} is slipping away fast` : r.outcome === 'success' ? `${r.name} holds on` : `${r.name} slips further`;
  return `${how}: ${many(r.successes, 'death save made', 'death saves made')}, ${r.failures} failed.`;
}
export const companionSaveNote = (r) => `[SYSTEM FACT, binding: ${r.name}'s death save: ${r.outcome.replace(/_/g, ' ')}. ${r.died ? `${r.name.toUpperCase()} IS DEAD.` : r.savedFromDeath ? `${r.name} would have died, and ${r.savedFromDeath.savior.name}${r.savedFromDeath.savior.kind === 'stranger' ? ' (you say who)' : ''} pulls them back. ${r.savedFromDeath.price} They are stable at 0 hit points and out of the fight.` : r.outcome === 'revived' ? `${r.name} is conscious with 1 hit point.` : r.stabilised ? `${r.name} is stable at 0 hit points, unconscious.` : `${r.name} is dying: ${r.successes} made, ${r.failures} failed.`}]`;

/** The dying outside a fight: a save for each, once a message. */
export async function savesOutsideFight(characterId, sessionId) {
  if (await runningFight(sessionId)) return [];
  const out = [];
  for (const c of await dbAll("SELECT * FROM companions WHERE recruited_by_character_id = ? AND status = 'active' AND COALESCE(companion_current_hp, 1) <= 0", [characterId])) {
    const r = await rollCompanionDeathSave(c.id, { sessionId });
    if (r) out.push(r);
  }
  return out;
}

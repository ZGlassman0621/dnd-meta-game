/**
 * HOMEBREW life-and-death rules (combat-systems-review, Zach 2026-12-23). One
 * marked section and one flag each; the numbers are in combatHouseRules.js.
 *
 *   HB-OVERHEAL            healing past a real wound becomes temporary hit points
 *   HB-HEALING-SURGE       an action in a fight: spend a Hit Die and heal by it
 *   HB-EXHAUSTION-COIN     a level taken by choice buys a reroll, a pass or an end to
 *                          bleeding; two buy a spell past the slots (player and companions)
 *   HB-FAIL-FORWARD        the DM lets a failed attempt succeed for a level
 *   HB-EXHAUSTION-REST     2 Hit Dice on a short rest clear a level
 *
 * Dropping to 0 hit points costs no exhaustion (Zach, 2026-12-24, reversing
 * 2026-12-23). Exhaustion is for survival: marches, blizzards, hunger, no sleep.
 *
 * The healer's own dice stay whose they are: the player rolls theirs.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { registerHandler, registerRunsBefore } from './markerPipeline.js';
import { addCondition, removeCondition, exhaustionLevel, findCompanionIdByName, getConditions, hasIncapacitatingCondition } from './conditionService.js';
import { overheal } from './combatHouseRules.js';
import { queueAnnouncement } from './combatFactsService.js';
import { costly } from './neededCheckService.js';

const MOST = 6;

/** The fight a character is in now: { sessionId, seq }, or null. */
async function fightOf(kind, id) {
  const pcId = kind === 'player' ? id : (await dbGet('SELECT recruited_by_character_id AS pc FROM companions WHERE id = ?', [id]))?.pc;
  const s = pcId && await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [pcId]);
  const t = s && await dbGet('SELECT encounter_seq AS seq FROM combat_turn_state WHERE session_id = ? ORDER BY encounter_seq DESC LIMIT 1', [s.id]);
  return t ? { sessionId: s.id, seq: t.seq } : null;
}
async function nameOf(kind, id) {
  return (kind === 'player' ? await dbGet('SELECT name FROM characters WHERE id = ?', [id])
    : await dbGet('SELECT n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [id]))?.name || 'Somebody';
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-OVERHEAL (Q46)
// ---------------------------------------------------------------------------
// Companion rows stay listed so a rest still clears overheal left from before 2026-12-24.
const TEMP = { player: ['characters', 'temp_hp', 'level'], companion: ['companions', 'companion_temp_hp', 'companion_level'] };

/** Healing that overshot a real wound: what it leaves as temporary hit points (0 when nothing). */
export async function keepOverheal(kind, id, { hpBefore, hpMax, healed }) {
  const [table, temp, lvl] = TEMP[kind] || [];
  if (kind !== 'player') return 0;
  const row = await dbGet(`SELECT ${lvl} AS level, COALESCE(${temp}, 0) AS temp FROM ${table} WHERE id = ?`, [id]);
  const extra = row ? overheal({ hpBefore, hpMax, healed, level: row.level }) : 0;
  if (extra <= row?.temp || !extra) return 0; // never stacks: the higher stands
  await dbRun(`UPDATE ${table} SET ${temp} = ?, overheal_hp = ? WHERE id = ?`, [extra, extra, id]);
  return extra;
}

/** Any rest ends overheal, and only that: temporary hit points from elsewhere keep their own time. */
export async function endOverheal(kind, id) {
  const [table, temp] = TEMP[kind] || [];
  if (table) await dbRun(`UPDATE ${table} SET ${temp} = CASE WHEN COALESCE(${temp}, 0) <= COALESCE(overheal_hp, 0) THEN 0 ELSE ${temp} END, overheal_hp = 0 WHERE id = ? AND COALESCE(overheal_hp, 0) > 0`, [id]);
}

/**
 * Heal a companion in play. The one way a companion's hit points go up outside a
 * rest. Overheal is the player character's alone (Zach, 2026-12-24), so the excess
 * is simply lost.
 */
export async function healCompanion(id, amount) {
  const row = await dbGet('SELECT companion_current_hp AS hp, companion_max_hp AS max, status, death_save_failures AS fails FROM companions WHERE id = ?', [id]);
  const n = Math.trunc(Number(amount) || 0);
  if (!row || n <= 0 || ['dead', 'deceased'].includes(row.status) || Number(row.fails) >= 3) return { applied: 0, rose: false };
  const next = Math.min(row.max, (row.hp || 0) + n);
  const rose = !(row.hp > 0) && next > 0;
  await dbRun(`UPDATE companions SET companion_current_hp = ?${rose ? ', death_save_successes = 0, death_save_failures = 0, stable_recover_at = NULL' : ''} WHERE id = ?`, [next, id]);
  return { applied: Math.max(0, next - (row.hp || 0)), rose };
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-HEALING-SURGE (Q45)
// ---------------------------------------------------------------------------
registerHandler('HEALING_SURGE', async (parsed, context) => {
  if (!FEATURE_FLAGS.HOMEBREW_HEALING_SURGE || !context?.characterId || !context.sessionId) return null;
  const no = (reason) => ({ type: 'healing_surge', success: false, reason });
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  const { checkTurnIdentity, ledgerKeyForTarget, takeAction } = await import('./turnLedgerService.js');
  const { spendOneHitDie, conModifier, spendCompanionHitDie } = await import('./restTimeService.js');
  const raw = String(parsed?.Target || 'Player').trim();
  const pc = await dbGet('SELECT id, name, nickname, current_hp, max_hp FROM characters WHERE id = ?', [context.characterId]);
  const { isPlayerRef } = await import('../utils/playerName.js');
  const mine = isPlayerRef(raw, pc?.name) || isPlayerRef(raw, pc?.nickname);
  const compId = mine ? null : await findCompanionIdByName(context.characterId, raw);
  if (!mine && !compId) return no(`nobody in the party is called ${raw}`);
  const kind = mine ? 'player' : 'companion';
  const id = mine ? pc.id : compId;
  const who = await nameOf(kind, id);
  const seq = await getCurrentEncounterSeq(context.sessionId);
  const running = seq && await dbGet('SELECT 1 AS ok FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [context.sessionId, seq]);
  if (!running) return no('a healing surge is for a fight; outside one, a short rest spends Hit Dice');
  const hp = mine ? pc : await dbGet('SELECT companion_current_hp AS current_hp, companion_max_hp AS max_hp FROM companions WHERE id = ?', [id]);
  if (!(hp.current_hp > 0) || await hasIncapacitatingCondition(kind, id)) return no(`${who} is in no state to act`);
  if (hp.current_hp >= hp.max_hp) return no(`${who} is not hurt`);
  const key = await ledgerKeyForTarget(kind, id);
  const turn = await checkTurnIdentity(context.sessionId, seq, key);
  if (!turn.allowed) return no(turn.reason);
  const free = await takeAction(context.sessionId, seq, key, 'a healing surge', { dry: true });
  if (!free.allowed) return no(free.reason);
  const die = mine ? await spendOneHitDie(id) : await spendCompanionHitDie(id);
  if (!die) return no(`${who} has no Hit Dice left`);
  await takeAction(context.sessionId, seq, key, 'a healing surge');
  const con = await conModifier(kind, id);
  if (mine) {
    const { setPendingHeal } = await import('./combatLoopService.js');
    await setPendingHeal(context.sessionId, { characterId: id, feature: 'Healing surge', dice: `1${die}`, flat: con, least: 1 });
    return { type: 'healing_surge', success: true, pending: true, target: who, dice: `1${die}`, flat: con };
  }
  const rolled = roll(Number(die.slice(1)), 1, { reason: 'healing surge' }).total;
  const got = await healCompanion(id, Math.max(1, rolled + con));
  return { type: 'healing_surge', success: true, target: who, heal: got.applied, line: `${who} catches a second breath and gets ${got.applied} hit points back.` };
});

// ---------------------------------------------------------------------------
// A potion drunk (2024 book). The engine asks for the dice and waits for them,
// however far the scene has moved on, so a potion never silently heals nothing.
// ---------------------------------------------------------------------------
const POTION_DICE = [[/supreme/i, 10, 20], [/superior/i, 8, 8], [/greater/i, 4, 4], [/healing/i, 2, 2]];

registerHandler('POTION', async (parsed, context) => {
  if (!context?.characterId || !context.sessionId) return null;
  const no = (reason) => ({ type: 'potion', success: false, house: true, reason });
  let potion = String(parsed?.Potion || 'Potion of Healing').trim();
  // loot-systems-review: what nobody has named, or what is no healing draught, shows what it is as it goes down.
  const { doer } = await import('./lootRollService.js');
  const { drink, makeKnown } = await import('./magicItemDiscoveryService.js');
  const drinker = await doer(context, parsed?.Target);
  const other = drinker ? await drink(context, drinker, potion) : null;
  if (other && !other.healing) return other;
  if (other) {
    if (other.entry.identified === false) await makeKnown(context.characterId, other.entry);
    potion = other.healing;
  }
  const kindOfPotion = POTION_DICE.find(([re]) => re.test(potion));
  if (!kindOfPotion) return no(`${potion} is not a potion of healing`);
  const [, count, flat] = kindOfPotion;
  const raw = String(parsed?.Target || 'Player').trim();
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId]);
  const { isPlayerRef } = await import('../utils/playerName.js');
  const mine = /^(player|pc|me|you)$/i.test(raw) || isPlayerRef(raw, pc?.name) || isPlayerRef(raw, pc?.nickname);
  const compId = mine ? null : await findCompanionIdByName(context.characterId, raw);
  if (!mine && !compId) return no(`nobody in the party is called ${raw}`);
  await usePotion(context.characterId, potion);
  if (mine) {
    const { setPendingHeal } = await import('./combatLoopService.js');
    await setPendingHeal(context.sessionId, { characterId: context.characterId, feature: potion, dice: `${count}d4`, flat });
    return { type: 'potion', success: true, house: true, fact: `the engine is asking the player for ${count}d4 for the ${potion}; it takes effect when the number is in. Do not write HP_CHANGE for it` };
  }
  const rolled = roll(4, count, { reason: potion }).total + flat;
  const got = await healCompanion(compId, rolled);
  const who = await nameOf('companion', compId);
  return { type: 'potion', success: true, house: true, line: `${who} drinks the ${potion} and gets ${got.applied} hit points back.`, fact: `${who} drank the ${potion}: ${got.applied} hit points back` };
});

/** One fewer in the player's pack, when it is there. */
async function usePotion(characterId, potion) {
  const row = await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]);
  const pack = safeParse(row?.inventory, []) || [];
  const at = pack.findIndex((i) => String(i?.name ?? i).trim().toLowerCase() === potion.toLowerCase());
  if (at < 0) return;
  const left = (Number(pack[at]?.quantity) || 1) - 1;
  if (left > 0) pack[at] = { ...pack[at], quantity: left }; else pack.splice(at, 1);
  await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify(pack), characterId]);
}

// ---------------------------------------------------------------------------
// HOMEBREW HB-EXHAUSTION-COIN (Q44; Zach 2026-12-24). A reroll, a natural 1
// turned into a pass, an end to bleeding out: one level each. A spell past the
// slots: two. Player and companions. Never into the level that kills. A
// companion does one of these once between long rests; the player is not limited.
// ---------------------------------------------------------------------------
export const BEYOND_SLOTS_COST = 2;

export async function payExhaustion(kind, id, levels = 1) {
  if (!FEATURE_FLAGS.HOMEBREW_EXHAUSTION_COIN) return { paid: false, reason: 'that rule is not in play' };
  const now = exhaustionLevel(await getConditions(kind, id));
  if (now + levels >= MOST) return { paid: false, reason: `${levels > 1 ? 'that much more exhaustion' : 'another level'} would kill${kind === 'player' ? ' you' : ''}` };
  if (kind === 'companion') {
    // One statement claims the use, so two dice in one reply cannot both pay.
    const claim = await dbRun('UPDATE companions SET exhaustion_spent = 1 WHERE id = ? AND exhaustion_spent = 0', [id]);
    if (!claim.changes) return { paid: false, reason: 'they have already pushed themselves since their last long rest' };
  }
  await addCondition(kind, id, `exhaustion_${now + levels}`);
  return { paid: true, level: now + levels };
}

/** May this companion still spend exhaustion before their next long rest? */
export async function companionCanSpend(id) {
  return !(await dbGet('SELECT exhaustion_spent AS s FROM companions WHERE id = ?', [id]))?.s;
}

async function announce(kind, id, key, say) {
  const fight = await fightOf(kind, id);
  if (fight) await queueAnnouncement(fight.sessionId, fight.seq, { key, say, need: ['exhaustion'] });
}

/** Stop bleeding out: stable at 0, for a level. */
export async function buyStable(characterId, sessionId) {
  const pc = await dbGet('SELECT current_hp, is_dead, death_save_successes AS s FROM characters WHERE id = ?', [characterId]);
  if (!pc || pc.is_dead || pc.current_hp > 0 || pc.s >= 3) return { paid: false, reason: 'you are not bleeding out' };
  const paid = await payExhaustion('player', characterId);
  if (!paid.paid) return paid;
  await dbRun('UPDATE characters SET is_unconscious = 1, death_save_successes = 3, death_save_failures = 0 WHERE id = ?', [characterId]);
  const { startStableRecovery } = await import('./healersKitService.js');
  await startStableRecovery({ kind: 'player', id: characterId, sessionId });
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  if (cfg.pendingDeathSave) { delete cfg.pendingDeathSave; await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]); }
  return paid;
}

/** The same for a companion who is down and not yet dead. */
export async function stopCompanionBleeding(companionId, sessionId) {
  const c = await dbGet('SELECT companion_current_hp AS hp, death_save_successes AS s, death_save_failures AS f, status FROM companions WHERE id = ?', [companionId]);
  if (!c || c.hp > 0 || c.s >= 3 || c.f >= 3 || ['dead', 'deceased'].includes(c.status)) return { paid: false, reason: 'they are not bleeding out' };
  const paid = await payExhaustion('companion', companionId);
  if (!paid.paid) return paid;
  await dbRun('UPDATE companions SET death_save_successes = 3, death_save_failures = 0 WHERE id = ?', [companionId]);
  const { startStableRecovery } = await import('./healersKitService.js');
  await startStableRecovery({ kind: 'companion', id: companionId, sessionId });
  return paid;
}

// A companion decides on their own turn what they will push through: the
// engine rolls their dice at once, so the choice is kept until a die needs it.
const sessionOf = async (companionId) => (await dbGet(
  "SELECT s.id, s.session_config FROM companions c JOIN dm_sessions s ON s.character_id = c.recruited_by_character_id AND s.status = 'active' WHERE c.id = ? ORDER BY s.id DESC LIMIT 1", [companionId]));

export async function resolveToPush(sessionId, companionId, what) {
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  cfg.companionPush = { ...cfg.companionPush, [companionId]: { ...cfg.companionPush?.[companionId], [what]: true } };
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
}

/**
 * A companion's d20 is in. Returns 'pass' (a natural 1 becomes one), 'reroll'
 * (roll it again), or null. The level is paid here, only when it is used.
 */
export async function companionPush(companionId, { takenDie, failed }) {
  if (!FEATURE_FLAGS.HOMEBREW_EXHAUSTION_COIN || !(failed || takenDie === 1)) return null;
  const s = await sessionOf(companionId);
  const cfg = safeParse(s?.session_config, {}) || {};
  const held = cfg.companionPush?.[companionId];
  const use = takenDie === 1 && held?.pass ? 'pass' : held?.reroll ? 'reroll' : null;
  if (!use) return null;
  const paid = await payExhaustion('companion', companionId);
  if (!paid.paid) return null;
  delete cfg.companionPush[companionId][use];
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), s.id]);
  const who = await nameOf('companion', companionId);
  await announce('companion', companionId, `push:${companionId}:${paid.level}`, use === 'pass'
    ? `${who} refuses to fail: a level of exhaustion, now ${paid.level}, and that one passes.`
    : `${who} pushes past their limits: a level of exhaustion, now ${paid.level}, for a new roll.`);
  return use;
}

/** No slot of this level is left: two levels cast it anyway, at a level the caster has slots for. */
export async function castBeyondSlots(kind, id, level, { max }) {
  if (!(Number(max) > 0)) return { ok: false, reason: `there are no level ${level} slots at all to cast past` };
  const paid = await payExhaustion(kind, id, BEYOND_SLOTS_COST);
  if (!paid.paid) return { ok: false, reason: paid.reason };
  const who = await nameOf(kind, id);
  await announce(kind, id, `beyond:${kind}:${id}:${paid.level}`, `${who} casts past every level ${level} slot: two levels of exhaustion, now ${paid.level}.`);
  return { ok: true, level: paid.level };
}

registerHandler('SPEND_EXHAUSTION', async (parsed, context) => {
  if (!FEATURE_FLAGS.HOMEBREW_EXHAUSTION_COIN || !context?.characterId || !context.sessionId) return null;
  const no = (reason) => ({ type: 'spend_exhaustion', success: false, house: true, reason });
  const id = await findCompanionIdByName(context.characterId, String(parsed?.Who || ''));
  if (!id) return no('only a companion spends this way; the player says it with their own dice');
  const what = String(parsed?.For || '').toLowerCase();
  const who = await nameOf('companion', id);
  if (exhaustionLevel(await getConditions('companion', id)) + 1 >= MOST) return no(`another level would kill ${who}`);
  if (!await companionCanSpend(id)) return no(`${who} has already pushed themselves since their last long rest`);
  if (what === 'stable') {
    const got = await stopCompanionBleeding(id, context.sessionId);
    if (!got.paid) return no(got.reason);
    const line = `${who} forces the bleeding to stop, for a level of exhaustion, now ${got.level}.`;
    return { type: 'spend_exhaustion', success: true, house: true, line, fact: line };
  }
  await resolveToPush(context.sessionId, id, what);
  return { type: 'spend_exhaustion', success: true, house: true, fact: `${who} is set on pushing through: if the die calls for it, the engine spends the level and says so` };
});
registerRunsBefore('SPEND_EXHAUSTION', ['ATTACK', 'SPELL_CAST', 'ROLL_REQUEST']);

// ---------------------------------------------------------------------------
// HOMEBREW HB-FAIL-FORWARD (Zach 2026-12-24): the DM's own decision, never an
// offer. It answers a roll that failed, once, so it cannot be handed out after
// a hard fight.
// ---------------------------------------------------------------------------
registerHandler('FAIL_FORWARD', async (parsed, context) => {
  if (!context?.characterId || !context.sessionId) return null;
  const no = (reason) => ({ type: 'fail_forward', success: false, house: true, reason });
  const raw = String(parsed?.Who || 'Player').trim();
  const pc = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [context.characterId]);
  const { isPlayerRef } = await import('../utils/playerName.js');
  const mine = isPlayerRef(raw, pc?.name) || isPlayerRef(raw, pc?.nickname);
  const compId = mine ? null : await findCompanionIdByName(context.characterId, raw);
  if (!mine && !compId) return no(`nobody in the party is called ${raw}`);
  const [kind, id] = mine ? ['player', context.characterId] : ['companion', compId];
  const who = await nameOf(kind, id);
  const last = await dbGet(`SELECT id, outcome FROM roll_log WHERE session_id = ? AND check_kind != 'attack' AND ${mine ? "actor_type = 'pc'" : 'LOWER(actor_name) = LOWER(?)'} ORDER BY id DESC LIMIT 1`,
    mine ? [context.sessionId] : [context.sessionId, who]);
  if (!last || !['failure', 'critical_failure'].includes(last.outcome)) return no(`${who} has no failed attempt to turn: exhaustion here answers a failed roll, not a hard day`);
  const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [context.sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  if (cfg.failedForward === last.id) return no('that failed attempt has already been turned');
  // Something asked of a person has its own cost, on record already (roleplaying-systems-review RQ3, RQ9).
  if (mine && cfg.lastResolvedPcRoll?.social) return no('what was asked of somebody already came out at its own cost: they said what it would take, or shut the door');
  // It worked already, at its own cost (neededCheckService).
  const pcLast = cfg.lastResolvedPcRoll; const mate = cfg.lastCompanionRolls?.[raw.toLowerCase()];
  if (mine ? costly({ needed: pcLast?.needed, dc: pcLast?.dc, total: pcLast?.resolvedTotal, outcome: pcLast?.resolvedOutcome }) : mate?.costly) return no('that one worked already, at its own cost');
  const level = exhaustionLevel(await getConditions(kind, id)) + 1;
  if (level >= MOST) return no(`another level would kill ${who}`);
  await addCondition(kind, id, `exhaustion_${level}`);
  cfg.failedForward = last.id;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), context.sessionId]);
  const line = `${who} makes it after all, at the cost of a level of exhaustion, now ${level}.`;
  return { type: 'fail_forward', success: true, house: true, level, line, fact: `${line} Say what it cost, plainly, as the story of how they made it.` };
});

// ---------------------------------------------------------------------------
// HOMEBREW HB-EXHAUSTION-REST (Zach 2026-12-24): on a short rest, 2 Hit Dice
// spent clear one level.
// ---------------------------------------------------------------------------
export const REST_DICE_FOR_A_LEVEL = 2;
export async function easeByHitDice(kind, id, diceSpent) {
  const level = exhaustionLevel(await getConditions(kind, id));
  if (!level || diceSpent < REST_DICE_FOR_A_LEVEL) return null;
  await removeCondition(kind, id, `exhaustion_${level}`);
  if (level > 1) await addCondition(kind, id, `exhaustion_${level - 1}`);
  return level - 1;
}

export default { keepOverheal, endOverheal, healCompanion, payExhaustion, buyStable, companionPush, castBeyondSlots, easeByHitDice };

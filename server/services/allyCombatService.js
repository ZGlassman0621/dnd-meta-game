/**
 * Summoned allies in combat — class-audit gap 8 (docs/pm/class-audit-severe-seven).
 *
 * The Hound of Ill Omen (Shadow sorcerer 6), the Accursed Specter (Hexblade
 * warlock 6) and the Faithful Summons beasts (Shepherd druid 14) were created
 * as combat_allies rows (migration 112, entityService) that nothing in combat
 * read: they never took a turn, could not attack, and could not be targeted.
 * This module puts them in the fight:
 *   - turn order: a summon joins the running fight with its own initiative
 *     (engine-rolled d20 + its Dex modifier — an NPC die). The hound and the
 *     specter roll their own initiative (entityService's source notes); the
 *     Faithful Summons beasts, "as Conjure Animals", share ONE group roll.
 *     A summon that exists when a fight starts joins it the same way.
 *   - its turn: the DM controls it, like a companion (combatLoopService).
 *   - its attack: [ATTACK: Attacker="<summon name>" Target="<enemy>"] — the
 *     engine rolls d20 + its attack bonus against the enemy's AC and its
 *     damage dice (doubled on a natural 20), and applies the damage.
 *   - targeted: [ENEMY_ATTACK: … Target="<summon name>"] hits it
 *     (enemyCombatService), damage through entityService.applyDamageToAlly.
 *   - the hound's rule: the creature it hunts has disadvantage on saves
 *     against its sorcerer's spells while the hound is within 5 ft.
 * Q41 (summonService): 2024 summons follow their summoner, familiars roll for
 * themselves, 2014 hordes share one roll, pets act in their owner's turn.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll, rollD20 } from '../utils/rng.js';
import { rollCritical } from './combatHouseRules.js';

export const TURN_TAKING_KINDS = new Set(['hound', 'specter', 'faithful_beast', 'helper', 'summoned', 'familiar', 'horde']);
/** These act in their owner's turn and never hold a place of their own (Q41). */
export const PET_KINDS = new Set(['steel_defender', 'primal_companion', 'drake_companion', 'vestige']);

async function activeAllies(sessionId) {
  const { listActiveFriendlyActors } = await import('./entityService.js');
  return listActiveFriendlyActors(sessionId);
}

/** The active summon in this session with this name (case-insensitive), or null. */
export async function findActiveAlly(sessionId, name) {
  const want = String(name || '').trim().toLowerCase();
  if (!want) return null;
  const list = await activeAllies(sessionId);
  return list.find((a) => String(a.name).toLowerCase() === want)
    || list.find((a) => String(a.name).toLowerCase().startsWith(want + ' (')) // "Wolf" for "Wolf (Faithful Summons)"
    || null;
}

const allyKey = (a) => `ally:${a.id}`;

/** Turn-order entries for summons (one per hound/specter; the beasts share one roll). */
export function allyTurnEntries(allies) {
  const entries = [];
  const groups = {}; // one initiative count for a whole group (its first member's roll + Dex)
  for (const a of allies) {
    if (!TURN_TAKING_KINDS.has(a.kind)) continue;
    const who = { name: a.name, type: 'ally', key: allyKey(a), kind: a.kind, owner: a.ownerName };
    // 2024 summons share their summoner's count: placed right behind them (sortOrder).
    if (a.kind === 'summoned') { entries.push({ ...who, attacks: a.flags?.attacks || 1, after: { kind: a.ownerKind, name: a.ownerName } }); continue; }
    if (a.kind === 'faithful_beast' || a.kind === 'horde') {
      const g = `${a.kind}:${a.ownerKind}:${a.ownerId}`;
      if (!groups[g]) {
        const die = rollD20('initiative (a summoned group)');
        const mod = Number(a.dexMod) || 0;
        groups[g] = { roll: die, modifier: mod, initiative: die + mod };
      }
      entries.push({ ...who, ...groups[g] });
      continue;
    }
    const die = rollD20(`initiative: ${a.name}`);
    const mod = Number(a.dexMod) || 0;
    entries.push({ ...who, roll: die, modifier: mod, initiative: die + mod });
  }
  return entries;
}

/** Is `c` the summoner this entry follows? */
export const isAfter = (entry, c) => (entry.after?.kind === 'player' ? c.type === 'player' : c.type === entry.after?.kind && String(c.name).toLowerCase() === String(entry.after?.name).toLowerCase());

/** Slot summons into a running fight's order by initiative (no restart). */
export async function joinAlliesToFight(sessionId, encounterSeq, allies) {
  try {
    const { getTurnState } = await import('./combatTurnService.js');
    const state = await getTurnState(sessionId, encounterSeq);
    if (!state?.turnOrder) return { joined: [] };
    const order = [...state.turnOrder];
    let currentIndex = Number(state.currentIndex || 0);
    const already = new Set(order.map((c) => c.key));
    const joined = [];
    for (const entry of allyTurnEntries(allies.filter((a) => !already.has(allyKey(a))))) {
      const owner = entry.after ? order.findIndex((c) => isAfter(entry, c)) : -1;
      if (owner >= 0) entry.initiative = order[owner].initiative;
      let pos = owner >= 0 ? owner + 1 : order.findIndex((c) => (c.initiative ?? 0) < (entry.initiative ?? 0));
      if (pos < 0) pos = order.length;
      order.splice(pos, 0, entry);
      if (pos <= currentIndex) currentIndex += 1;
      joined.push(entry);
    }
    if (!joined.length) return { joined };
    await dbRun('UPDATE combat_turn_state SET turn_order_json = ?, current_index = ?, updated_at = CURRENT_TIMESTAMP WHERE session_id = ? AND encounter_seq = ?',
      [JSON.stringify(order), currentIndex, sessionId, encounterSeq]);
    return { joined, order };
  } catch { return { joined: [] }; }
}

/** Can this summon act (alive and still summoned)? */
export async function allyCanAct(entry) {
  const m = String(entry?.key || '').match(/^ally:(\d+)$/);
  if (!m) return true;
  const row = await dbGet('SELECT current_hp, status FROM combat_allies WHERE id = ?', [Number(m[1])]).catch(() => null);
  if (!row) return false;
  return row.status === 'active' && Number(row.current_hp) > 0;
}

/** What a spirit's hit adds: dice now, and the condition that follows. `use` "charge" is a run of 20 feet or more. */
async function riderDice(ally, enemy, use, crit, reason) {
  const on = ally.flags?.onHit;
  if (!on) return { extra: 0 };
  const { sizeIndex } = await import('./featMechanicsService.js');
  const size = sizeIndex(safeParse(enemy.stats_json, null)?.size) ?? 2;
  if (on.most && size > sizeIndex(on.most)) return { extra: 0 };
  const dice = (text) => { const [n, d] = text.split('d').map(Number); return (crit ? rollCritical([{ count: n * 2, sides: d }], reason) : roll(d, n, { reason })).total; };
  if (on.charge) return /charge/i.test(String(use || '')) ? { extra: dice(on.charge), condition: on.condition } : { extra: 0 };
  if (on.again && (safeParse(enemy.active_conditions, []) || []).includes(on.condition)) return { extra: dice(on.again) };
  return { extra: 0, condition: on.condition, restrains: !!on.restrains };
}
async function riderLands(sessionId, seq, ally, enemy, rider) {
  if (!rider.condition) return null;
  const by = { kind: 'ally', id: ally.id, key: allyKey(ally), name: ally.name };
  if (rider.condition === 'poisoned') {
    const { applySpellCondition, roundsToNextTurnEnd } = await import('./enemySpellService.js');
    const who = { kind: 'enemy', id: enemy.id, name: enemy.name };
    await applySpellCondition(sessionId, seq, who, `${ally.name}'s spores`, by, { condition: 'poisoned', rounds: await roundsToNextTurnEnd(sessionId, seq, who) });
    return (await (await import('./conditionService.js')).getConditions('enemy', enemy.id)).includes('poisoned') ? 'poisoned' : null;
  }
  const { addCondition } = await import('./conditionService.js');
  const r = await addCondition('enemy', enemy.id, rider.condition, rider.condition === 'grappled' ? { grappler: by, ...(rider.restrains ? { restrains: true } : {}) } : null);
  if (!r.success) return null;
  if (rider.restrains) await addCondition('enemy', enemy.id, 'restrained');
  return rider.restrains ? 'grappled and restrained' : rider.condition;
}

/** Infused Strikes: the drake's reaction, when somebody else's weapon hits within 30 feet of it. Nothing is rolled to hit. */
async function infusedStrike(sessionId, encounterSeq, ally, enemy, characterId) {
  const out = { type: 'party_attack', attackerKind: 'ally', attacker: ally.name, target: enemy.name };
  const { useReaction } = await import('./reactionService.js');
  const r = await useReaction(sessionId, encounterSeq, ally.name);
  if (!r.success) return { ...out, success: false, reason: `${ally.name} has already used its reaction this round` };
  const { applyPartyDamageToEnemy } = await import('./enemyCombatService.js');
  const damage = roll(6, 1, { reason: `infused strike: ${ally.name}` }).total;
  const applied = await applyPartyDamageToEnemy(sessionId, encounterSeq, enemy.name, damage, characterId, { attacker: { kind: 'ally', id: ally.id, name: ally.name }, damageType: ally.flags.essence, magical: true });
  return { ...out, success: true, weapon: 'Infused Strikes', hit: true, critical: null, source: 'server', damageType: ally.flags.essence, damage, damageRolls: [damage], damageApplied: applied?.damageDealt ?? damage, killed: !!applied?.killed, enemyKilled: !!applied?.killed, targetWound: applied?.woundFact || null };
}

/** A summon's attack: the engine rolls (an NPC's dice). Returns a party_attack outcome. */
export async function resolveAllyAttack(sessionId, encounterSeq, ally, enemy, characterId, { use = null } = {}) {
  if (ally.kind === 'drake_companion' && /infus/i.test(String(use || ''))) return infusedStrike(sessionId, encounterSeq, ally, enemy, characterId);
  const { attackGate } = await import('./summonService.js');
  const { isElsewhere } = await import('./partyAttackService.js');
  const barred = await isElsewhere(enemy) ? `${enemy.name} is gone from here for the moment` : await attackGate(sessionId, encounterSeq, ally, { use });
  if (barred) return { type: 'party_attack', success: false, attackerKind: 'ally', attacker: ally.name, target: enemy.name, reason: barred };
  const { getCoverAcBonus, applyPartyDamageToEnemy, parseDamageDice } = await import('./enemyCombatService.js');
  let die = rollD20(`attack: ${ally.name}`);
  const { flankBonus } = await import('./manoeuvreService.js');
  const { combatFallbackId } = await import('./worldIdService.js');
  const attackBonus = (Number(ally.attackBonus) || 0) + await flankBonus(sessionId, encounterSeq, allyKey(ally), combatFallbackId(sessionId, encounterSeq, enemy.id), { ranged: !!ally.flags?.ranged }).catch(() => 0);
  const targetAc = (Number(enemy.armor_class) || 10) + getCoverAcBonus(enemy.cover) + await (await import('./conditionService.js')).slowAcPenalty('enemy', enemy.id);
  const { judgeAttack } = await import('./partyAttackService.js');
  const judge = (d) => judgeAttack({ takenDie: d, attackBonus, targetAc });
  const looked = await (await import('./creatureTraitService.js')).lookedInto(sessionId, encounterSeq, enemy, judge(die), die, judge);
  die = looked.die;
  const { total, critical, hit } = looked.judged;
  const out = {
    type: 'party_attack', success: true, attackerKind: 'ally', attacker: ally.name, target: enemy.name,
    weapon: 'attack', dice: [die], takenDie: die, attackBonus, total, targetAc, hit, critical, source: 'server',
    ...(looked.line ? { traitLines: [looked.line] } : {}),
  };
  if (!hit) return out;
  const spec = parseDamageDice(String(ally.damageDice || '').replace(/\s+/g, ''));
  if (!spec) return { ...out, damage: 0, note: `${ally.name} has no damage dice on record — the DM narrates the hit` };
  const reason = `damage: ${ally.name}`;
  const r = critical === 'hit' ? rollCritical([{ count: spec.count * 2, sides: spec.sides }], reason) : roll(spec.sides, spec.count, { reason });
  const rider = await riderDice(ally, enemy, use, critical === 'hit', reason);
  const damage = Math.max(0, r.total + (spec.modifier || 0) + rider.extra);
  const applied = await applyPartyDamageToEnemy(sessionId, encounterSeq, enemy.name, damage, characterId,
    { attack: true, attacker: { kind: 'ally', id: ally.id, name: ally.name }, ...(ally.flags?.damageType ? { damageType: ally.flags.damageType, magical: true } : {}) });
  if (applied?.halved) out.traitLines = [...(out.traitLines || []), `${enemy.name} drops flat to the ground, and half the blow goes over it`];
  // Withering Strike: a Necromancer's undead leaves rot in the wound.
  const rot = applied && !applied.killed ? await (await import('./arcanaSubclassService.js')).witheringStrike(sessionId, ally) : 0;
  const rotted = rot ? await applyPartyDamageToEnemy(sessionId, encounterSeq, enemy.name, rot, characterId, { attacker: { kind: 'ally', id: ally.id, name: ally.name }, damageType: 'necrotic', magical: true }) : null;
  // A drake's bite carries its essence from its ranger's 7th level: its own type, so what resists that resists it.
  let essence = null;
  if (ally.flags?.essenceDice && applied && !applied.killed && !rotted?.killed) {
    const [n, d] = ally.flags.essenceDice.split('d').map(Number);
    const extra = (critical === 'hit' ? rollCritical([{ count: n * 2, sides: d }], reason) : roll(d, n, { reason })).total;
    const done = await applyPartyDamageToEnemy(sessionId, encounterSeq, enemy.name, extra, characterId, { attacker: { kind: 'ally', id: ally.id, name: ally.name }, damageType: ally.flags.essence, magical: true });
    essence = { damage: extra, type: ally.flags.essence, dealt: done?.damageDealt ?? extra, killed: !!done?.killed };
  }
  const fell = !!(applied?.killed || rotted?.killed || essence?.killed);
  const does = fell ? null : await riderLands(sessionId, encounterSeq, ally, enemy, rider);
  return { ...out, ...(ally.flags?.damageType ? { damageType: ally.flags.damageType } : {}), ...(does ? { rider: does, note: `${enemy.name} is ${does}` } : {}), damage, damageRolls: r.rolls, damageApplied: applied?.damageDealt ?? damage, ...(essence ? { essence } : {}), killed: fell, enemyKilled: fell, targetWound: applied?.woundFact || null };
}

/**
 * Hound of Ill Omen: does the creature `targetName` have disadvantage on a
 * save against a spell this caster casts? True when an active hound owned
 * by the caster hunts that creature and is within 5 ft of it (movement
 * zones; with no zones declared, everyone shares one area — within 5 ft).
 */
export async function houndSaveDisadvantage(sessionId, encounterSeq, casterKind, casterId, targetName) {
  try {
    const { findActiveHound } = await import('./entityService.js');
    const hound = await findActiveHound(sessionId, encounterSeq, casterKind, casterId, targetName);
    if (!hound) return false;
    const { distanceBetween, keyForEnemyName } = await import('./movementService.js');
    const enemyKey = await keyForEnemyName(sessionId, encounterSeq, targetName);
    if (!enemyKey) return true;
    const d = await distanceBetween(sessionId, encounterSeq, allyKey(hound), enemyKey);
    return d?.feet == null || d.feet <= 5;
  } catch { return false; }
}

export default { TURN_TAKING_KINDS, findActiveAlly, allyTurnEntries, joinAlliesToFight, allyCanAct, resolveAllyAttack, houndSaveDisadvantage };

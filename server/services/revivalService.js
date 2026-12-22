/**
 * Bringing a dead player character back with Revivify (Zach, 2026-12-21;
 * 2024 PHB). A companion touches a creature that died within the last minute
 * and spends a diamond worth 300+ GP; it returns to life with 1 Hit Point.
 *
 * While a companion can still do that, death is not the end: the player is
 * offered the cast. It runs through SPELL_CAST like any other, so turn order,
 * silence, hands, slots, Counterspell and the diamond are judged where every
 * cast is judged. In a fight it is the companion's own turn that casts it.
 *
 * The moment of death is session_config.death = { seq, round, hour }, written
 * by the turn the character died in. No stamp means the death was not in play
 * (or is long past), and nothing is offered.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getSpellSlots } from '../config/levelProgression.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { deadCharacter } from './characterDeathService.js';
import { getCurrentEncounterSeq } from './enemyCombatService.js';
import { getTurnState } from './combatTurnService.js';
import { PLAYER_ROLL_KEYS, combatantCanAct } from './combatLoopService.js';
import { hasIncapacitatingCondition, reduceExhaustion, removeCondition } from './conditionService.js';
import { absoluteHour, clockFor } from './healersKitService.js';
import { checkSpellComponents } from './spellComponentService.js';
import { checkSpellMaterial } from './spellMaterialService.js';
import { getSubclass } from './subclassService.js';

export const REVIVIFY = 'Revivify';
/** One minute is ten rounds; the round of the death is the first of them. */
export const REVIVIFY_ROUNDS = 10;

async function readCfg(sessionId) {
  return safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
}
const writeCfg = (sessionId, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);

/** The fight being fought now: { seq, state }, or null. */
async function runningFight(sessionId) {
  const seq = await getCurrentEncounterSeq(sessionId);
  const state = seq ? await getTurnState(sessionId, seq).catch(() => null) : null;
  return state ? { seq, state } : null;
}

/** Record when the character died, once, and drop whatever dice they were being asked for. */
export async function noteDeath(sessionId, characterId) {
  const cfg = await readCfg(sessionId);
  if (!cfg.death) {
    const fight = await runningFight(sessionId);
    cfg.death = { seq: fight?.seq ?? null, round: fight?.state.round ?? null, hour: absoluteHour(await clockFor(characterId)) };
  }
  for (const key of [...PLAYER_ROLL_KEYS, 'pendingReactionOffer']) delete cfg[key];
  await writeCfg(sessionId, cfg);
}

/** Is it still within a minute of the death? */
async function withinTheMinute(death, sessionId, characterId) {
  if (absoluteHour(await clockFor(characterId)) !== death.hour) return false;
  const fight = await runningFight(sessionId);
  if (!fight || fight.seq !== death.seq || death.round == null) return !fight || death.seq == null;
  return fight.state.round - death.round < REVIVIFY_ROUNDS;
}

/**
 * Does this companion have Revivify? A recorded spell list decides; the
 * subclass's always-prepared spells count besides. For a companion whose
 * spells were never recorded, the class's spell list does.
 */
function hasRevivify(companion) {
  const wanted = REVIVIFY.toLowerCase();
  const level = Number(companion.companion_level) || 0;
  const known = safeParse(companion.spells_known, []);
  const names = (Array.isArray(known) ? known : []).map((s) => String(s?.name ?? s).toLowerCase());
  const granted = (getSubclass(companion.companion_class, companion.companion_subclass)?.features || [])
    .flatMap((f) => Object.entries(f.mechanics?.alwaysPreparedByLevel || {}))
    .some(([at, spells]) => Number(at) <= level && [].concat(spells).some((s) => String(s).toLowerCase() === wanted));
  if (granted || names.includes(wanted)) return true;
  return names.length === 0
    && (lookupSpell(REVIVIFY)?.classes || []).some((c) => c.toLowerCase() === String(companion.companion_class).toLowerCase());
}

/** The lowest slot of 3rd level or higher the companion has left, or null. */
function slotFor(companion) {
  const max = getSpellSlots(companion.companion_class, companion.companion_level) || {};
  const used = safeParse(companion.companion_spell_slots_used, {}) || {};
  for (let level = 3; level <= 9; level++) {
    if ((Number(max[level]) || 0) > (Number(used[level]) || 0)) return level;
  }
  return null;
}

/**
 * Who can bring the character back now: { caster, level, inFight, text }, or
 * null when they are alive, it is too late, or nobody can cast it.
 */
export async function revivalOffer(sessionId, characterId) {
  const dead = await deadCharacter(characterId);
  const death = dead ? (await readCfg(sessionId)).death : null;
  if (!death || !(await withinTheMinute(death, sessionId, characterId))) return null;
  if (!(await checkSpellMaterial(characterId, REVIVIFY)).ok) return null;
  const inFight = !!(await runningFight(sessionId));
  const companions = await dbAll(
    `SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND c.progression_type = 'class_based'
        AND COALESCE(c.companion_current_hp, 0) > 0 ORDER BY c.id`, [characterId]);
  for (const c of companions) {
    const level = hasRevivify(c) ? slotFor(c) : null;
    if (!level || await hasIncapacitatingCondition('companion', c.id)) continue;
    if (!(await checkSpellComponents(characterId, REVIVIFY, { casterKind: 'companion', casterId: c.id })).ok) continue;
    if (inFight && !(await combatantCanAct(sessionId, { type: 'companion', name: c.name }))) continue;
    return {
      caster: c.name, level, inFight,
      text: `${dead.name} has died. ${c.name} can still bring them back: Revivify, cast within a minute of the death, uses up a diamond worth 300 GP or more.`,
    };
  }
  return null;
}

export const revivifyMarker = (offer) => `[SPELL_CAST: Spell="${REVIVIFY}" Level=${offer.level} Caster="${offer.caster}" Target="Player"]`;

/** Why Revivify cannot be cast on the player character, or null when it can. */
export async function revivifyRefusal(sessionId, characterId, { casterIsPlayer = false } = {}) {
  const dead = await deadCharacter(characterId);
  if (!dead) return 'the player character is not dead, and Revivify only works on the dead';
  if (casterIsPlayer) return 'the player character is dead and cannot cast';
  // No stamp yet: they died in the turn being played.
  const { death } = sessionId ? await readCfg(sessionId) : {};
  if (death && !(await withinTheMinute(death, sessionId, characterId))) return 'more than a minute has passed since the death';
  return null;
}

/**
 * Back to life with 1 Hit Point. Conditions still running stay, but a death
 * takes one level of Exhaustion with it (2024 PHB, Rules Glossary, "Dead").
 */
export async function returnToLife(sessionId, characterId) {
  await dbRun(
    `UPDATE characters SET current_hp = 1, is_dead = 0, is_unconscious = 0,
            death_save_successes = 0, death_save_failures = 0, stable_recover_at = NULL
      WHERE id = ? AND is_dead = 1`, [characterId]);
  await reduceExhaustion('player', characterId);
  await removeCondition('player', characterId, 'unconscious');
  if (!sessionId) return;
  const cfg = await readCfg(sessionId);
  delete cfg.death;
  await writeCfg(sessionId, cfg);
}

/** A Revivify result in plain words: { line, note }, or null for any other cast. */
export function revivifyResultText(r, playerName) {
  if (!r || r.type !== 'spell_cast' || String(r.spell).toLowerCase() !== REVIVIFY.toLowerCase() || !('revived' in r)) return null;
  const say = (line, note) => ({ line: `⚙ ${line}`, note: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${note}` });
  if (r.revived) {
    const spent = (r.materialSpent?.spent || []).map((s) => `${s.quantity > 1 ? `${s.quantity}x ` : ''}${s.name}`).join(', ');
    return say(`${r.caster} casts Revivify: ${playerName} returns to life with 1 HP.${spent ? ` Used up: ${spent}.` : ''}`,
      `${r.caster} cast Revivify. ${playerName} IS ALIVE AGAIN at 1 HP, conscious. The diamond is consumed.`);
  }
  const why = r.countered ? `${r.counterspeller || 'an enemy'} countered it` : r.reason;
  return say(`Revivify did not work: ${why}.`, `Revivify failed: ${why}. The player character's state is unchanged.`);
}

/**
 * When a companion died (docs/pm/slower-revival, 2026-12-21). Every revival
 * spell has a window, so each way a companion can die stamps the moment here,
 * in companions.death_stamp: the same { seq, round, hour } a hero's death has
 * in session_config.death. Being brought back clears it (revivalService.js).
 */
import { dbGet, dbRun } from '../database.js';
import { getCurrentEncounterSeq } from './enemyCombatService.js';
import { getTurnState } from './combatTurnService.js';
import { absoluteHour, clockFor } from './healersKitService.js';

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

/** Record when this companion died, once. Never fails the death itself. */
export async function stampCompanionDeath(companionId) {
  try {
    const c = await dbGet('SELECT recruited_by_character_id AS hero FROM companions WHERE id = ? AND death_stamp IS NULL', [companionId]);
    if (!c) return;
    const session = await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [c.hero]);
    await dbRun('UPDATE companions SET death_stamp = ? WHERE id = ?', [JSON.stringify(await momentNow(session?.id ?? null, c.hero)), companionId]);
  } catch (e) { console.error('[companionDeathService] death stamp failed:', e.message); }
}

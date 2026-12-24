/**
 * The dice of loot: a check somebody makes over a find, a carcass, a lock, a scroll or a
 * sale. The player rolls their own, and the engine waits; a companion's is rolled here.
 * What each roll decides is registered by the service that asked for it.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { companionsOf, norm } from './lootLedgerService.js';

const SETTLES = new Map();
export const settles = (kind, fn) => SETTLES.set(kind, fn);
export const no = (reason, extra = {}) => ({ type: 'loot', success: false, house: true, reason, ...extra });

/** Who does it: the player unless a companion is named. Null when nobody by that name travels with them. */
export async function doer(context, name) {
  const pc = await dbGet('SELECT id, name, nickname FROM characters WHERE id = ?', [context.characterId]);
  const said = norm(name);
  if (!said || ['player', 'pc', 'you', norm(pc.name), norm(pc.nickname), norm(pc.name).split(' ')[0]].includes(said)) return { player: true, id: pc.id, name: pc.name };
  const c = (await companionsOf(context.characterId)).find((x) => norm(x.name) === said || norm(x.name).split(' ')[0] === said);
  return c ? { player: false, id: c.id, name: c.name, row: c } : null;
}
const readCfg = async (id) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [id]))?.session_config, {}) || {};

/**
 * A check with something riding on it. `effect.kind` names what settles it. For the player:
 * { pending: true }. For a companion: the settled result.
 */
export async function check(context, who, { kind = 'skill', name, dc, effect, why = null, advantage = null }) {
  const full = { ...effect, by: who.name, player: who.player, characterId: context.characterId, dc, check: name };
  if (who.player) {
    const { postPendingSave } = await import('./enemySpellService.js');
    const posted = await postPendingSave(context.sessionId, context.characterId, name, dc, 'pendingLoot', full, kind, { advantage, advantageReason: why });
    if (!posted) return no('that roll could not be asked for');
    return { type: 'loot', success: true, house: true, pending: true, fact: `${why ? `${why}. ` : ''}The player is rolling ${name} for it; the engine has asked. Do not say how it comes out, and never say what number is needed.` };
  }
  const { rollForNpc } = await import('./rollRequestService.js');
  const r = await rollForNpc({ sessionId: context.sessionId, characterId: context.characterId, actorName: who.name, kind, name, dc, advantage });
  if (!r) return no(`${who.name} could not be rolled for`);
  return settle(context, full, r);
}
const settle = async (context, effect, roll) => {
  const fn = SETTLES.get(effect.kind);
  if (!fn) return no('nothing was waiting on that roll');
  const made = /success/.test(roll.outcome || '');
  return { type: 'loot', success: true, house: true, ...(await fn({ context, effect, made, die: roll.takenDie, total: roll.total })) };
};
/** The player's own number is in: { fact, tell? }, or null when the roll was for something else. */
export async function applyPendingLoot(sessionId, characterId, effectKey, rollOutcome) {
  const cfg = await readCfg(sessionId);
  const e = cfg.pendingLoot;
  if (!e || e.key !== effectKey) return null;
  delete cfg.pendingLoot;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  const r = await settle({ sessionId, characterId }, e, rollOutcome);
  return { ...r, fact: `[ENGINE FACT, binding: ${r.fact || r.reason}]` };
}
/** Minutes on the clock (LQ14): they add up, and an hour of them moves everything an hour moves. */
export async function passMinutes(context, minutes, reason) {
  if (!minutes) return null;
  const { advanceMinutesForSession } = await import('./restTimeService.js');
  return advanceMinutesForSession({ sessionId: context.sessionId ?? null, characterId: context.characterId, minutes, reason });
}
export const fighting = async (context) => {
  if (!context?.sessionId) return false;
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  const { getTurnState } = await import('./combatTurnService.js');
  const seq = await getCurrentEncounterSeq(context.sessionId).catch(() => null);
  return !!(seq && await getTurnState(context.sessionId, seq).catch(() => null));
};
/** Coin or damage in words for the DM, hurt taken where hit points are kept. */
export async function hurt(who, amount, reason) {
  if (who.player) { const { applyHpChange } = await import('./characterHpService.js'); return applyHpChange(who.id, -amount, reason); }
  const { applyCompanionDamage } = await import('./characterHpService.js');
  return applyCompanionDamage(who.id, amount, {});
}
export default { check, doer, settles, applyPendingLoot, passMinutes, fighting, hurt, no };

/**
 * HOMEBREW HB-USAGE-DIE (Q37, combat-systems-review, Zach 2026-12-23): nobody counts
 * arrows. A full quiver is a d10, rolled after each fight it was used in; on 1 or 2 it
 * shrinks a size (d8, d6, d4), and past the d4 it is dry. For the player, companions
 * and enemies. The player rolls their own.
 *
 * It covers what the engine already treated as ammunition (arrows, bolts, bullets,
 * needles). Magic ammunition is not on the die: it is counted one shot at a time.
 * More bought or scavenged fills the quiver at the next rest, not on the spot
 * (Zach 2026-12-24): a dry quiver is kept as die 0 until then.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';
import { dbAll, dbGet, dbRun } from '../database.js';
import { roll } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { USAGE_DICE, usageDieAfter } from './combatHouseRules.js';
import { changeFacts, readFacts } from './combatFactsService.js';

export const FULL = USAGE_DICE[0];
const TABLE = { player: 'characters', companion: 'companions' };
/** The die a quiver stands at: 0 when dry. */
export function dieFor(row, type, quantity) {
  const kept = (safeParse(row?.ammo_dice_json, {}) || {})[type];
  if (!(quantity > 0)) return 0;
  return kept ? Number(kept.die) || 0 : FULL;
}

/** A rest: a quiver with more in it than when it was last rolled for is full again. */
export async function refillQuivers(kind, id) {
  if (!FEATURE_FLAGS.HOMEBREW_USAGE_DIE || !TABLE[kind]) return [];
  const row = await dbGet(`SELECT inventory, ammo_dice_json FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  const dice = safeParse(row?.ammo_dice_json, {}) || {};
  const { findAmmoItem } = await import('./partyAttackService.js');
  const filled = Object.keys(dice).filter((type) =>
    Number(findAmmoItem(safeParse(row?.inventory, []) || [], type)?.quantity) > (Number(dice[type].qty) || 0));
  if (!filled.length) return [];
  for (const type of filled) delete dice[type];
  await dbRun(`UPDATE ${TABLE[kind]} SET ammo_dice_json = ? WHERE id = ?`, [JSON.stringify(dice), id]);
  return filled;
}

/** Somebody loosed at least one shot in this fight. */
export async function noteShot(sessionId, seq, kind, id, type) {
  const key = `${kind}:${id}:${type}`;
  if (!((await readFacts(sessionId, seq)).shot || []).includes(key)) await changeFacts(sessionId, seq, (f) => { f.shot = [...new Set([...(f.shot || []), key])]; });
}

async function settle(kind, id, type, die, rolled) {
  const { findAmmoItem } = await import('./partyAttackService.js');
  const row = await dbGet(`SELECT inventory, ammo_dice_json FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  const pack = safeParse(row?.inventory, []) || [];
  const item = findAmmoItem(pack, type);
  const left = usageDieAfter(die, rolled);
  const dice = safeParse(row?.ammo_dice_json, {}) || {};
  if (left) dice[type] = { die: left, qty: Number(item?.quantity) || 1 };
  else { dice[type] = { die: 0, qty: 0 }; if (item) item.quantity = 0; }
  await dbRun(`UPDATE ${TABLE[kind]} SET inventory = ?, ammo_dice_json = ? WHERE id = ?`, [JSON.stringify(pack), JSON.stringify(dice), id]);
  return left;
}
const said = (who, type, die, left) => (left === die ? `${who} still ${who === 'You' ? 'have' : 'has'} ${type} enough.` : left ? `${who === 'You' ? 'Your' : `${who}'s`} ${type} are getting low.` : `${who === 'You' ? 'You are' : `${who} is`} out of ${type}.`);

/**
 * The fight is over: whoever shot rolls. Companions at once; the player is asked.
 * Returns the lines to say.
 */
export async function rollAfterFight(sessionId, seq, characterId) {
  if (!FEATURE_FLAGS.HOMEBREW_USAGE_DIE) return [];
  const facts = await readFacts(sessionId, seq);
  if (facts.shotSettled || !facts.shot?.length) return [];
  await changeFacts(sessionId, seq, (f) => { f.shotSettled = true; });
  const { findAmmoItem } = await import('./partyAttackService.js');
  const lines = []; const mine = [];
  for (const key of facts.shot) {
    const [kind, id, type] = key.split(':');
    if (kind === 'enemy') { await enemyRolls(Number(id), type); continue; }
    const row = await dbGet(kind === 'player' ? 'SELECT name, inventory, ammo_dice_json FROM characters WHERE id = ?' : 'SELECT n.name, c.inventory, c.ammo_dice_json FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [id]);
    const die = dieFor(row, type, Number(findAmmoItem(safeParse(row?.inventory, []) || [], type)?.quantity) || 0);
    if (!die) continue;
    if (kind === 'player') { mine.push({ characterId: Number(id), type, die }); continue; }
    lines.push(said(row.name, type, die, await settle(kind, id, type, die, roll(die, 1, { reason: `ammunition: ${row.name}` }).total)));
  }
  if (mine.length) {
    const cfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
    const waiting = (cfg.pendingUsageDice || []).filter((w) => !mine.some((m) => m.type === w.type));
    cfg.pendingUsageDice = [...waiting, ...mine];
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  }
  return lines;
}

export const usagePrompt = (w) => `🎲 You used your ${w.type} in that fight. Roll a d${w.die} and send the number to see how they are holding out: on a 1 or 2 they run lower.`;

/** The player's number for the first quiver waiting: { line, fact } or { error, line }. */
export async function applyReportedUsageDie(sessionId, cfg, numbers) {
  const [w, ...rest] = cfg.pendingUsageDice;
  if (numbers.length !== 1 || numbers[0] < 1 || numbers[0] > w.die) return { error: `one number from 1 to ${w.die}`, line: `One number, from 1 to ${w.die}, for your ${w.type}.` };
  if (rest.length) cfg.pendingUsageDice = rest; else delete cfg.pendingUsageDice;
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), sessionId]);
  const line = said('You', w.type, w.die, await settle('player', w.characterId, w.type, w.die, numbers[0]));
  return { line, fact: `[AMMUNITION: engine fact, binding. ${line} Do not count arrows.]` };
}

// Enemies ------------------------------------------------------------------
const shotBy = (weapon) => (/crossbow|bolt/i.test(weapon) ? 'bolts' : /bow|arrow/i.test(weapon) ? 'arrows' : /sling|pistol|musket/i.test(weapon) ? 'bullets' : null);

/** An enemy about to shoot: { type }, { dry: reason }, or null when this attack needs no ammunition. */
export async function enemyAmmo(enemy, weapon) {
  const type = FEATURE_FLAGS.HOMEBREW_USAGE_DIE ? shotBy(String(weapon || '')) : null;
  if (!type) return null;
  const dice = safeParse((await dbGet('SELECT ammo_json FROM combat_enemies WHERE id = ?', [enemy.id]))?.ammo_json, {}) || {};
  return dice[type] === 0 ? { dry: `${enemy.name} is out of ${type}` } : { type };
}
async function enemyRolls(enemyId, type) {
  const row = (await dbAll('SELECT id, name, current_hp, status, ammo_json FROM combat_enemies WHERE id = ?', [enemyId]))[0];
  if (!row || row.status === 'dead') return;
  const dice = safeParse(row.ammo_json, {}) || {};
  const die = dice[type] ?? FULL;
  if (!die) return;
  dice[type] = usageDieAfter(die, roll(die, 1, { reason: `ammunition: ${row.name}` }).total);
  await dbRun('UPDATE combat_enemies SET ammo_json = ? WHERE id = ?', [JSON.stringify(dice), enemyId]);
}

export default { FULL, dieFor, noteShot, rollAfterFight, usagePrompt, applyReportedUsageDie, enemyAmmo };

/**
 * The low-percentage save (docs/pm/campaign-play-slice, Zach 2026-11-29).
 *
 * HOMEBREW (Zach's design; the 5% is Muse's call, vetoable): at the moment the
 * player character would die, the SYSTEM rolls d100 and on 5 or less somebody
 * saves them. Not a player die: it is nobody's roll but the world's.
 *
 *   - Only at the death point, and only for someone the world actually has.
 *     With no plausible savior the roll does not happen and death stands.
 *   - At most one roll per fight, whatever it comes to (last_chance_rolls key).
 *     Outside a fight, at most one per session.
 *   - A save always leaves a lasting cost, picked by the engine from what that
 *     savior can ask for.
 *
 * Plausible means, in this order:
 *   companion      recruited by this character, active, above 0 HP
 *   nearby ally    a chapter ally, mentor, guide or companion candidate, alive
 *                  and not fled, at the place where the party is
 *   patron         the chapter's patron, alive, when the party is at their place
 *                  or has accepted a quest of theirs
 *   patron power   a warlock's own patron (a warlock level and a chosen patron)
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { pick, roll } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { currentChapter, peopleInChapter } from './campaignChapterService.js';

export const LAST_CHANCE_PERCENT = 5;

/** What each kind of savior may ask in return. */
export const COSTS_BY_SAVIOR = {
  companion: ['scar', 'obligation'],
  ally: ['debt', 'scar', 'obligation'],
  patron: ['debt', 'scar', 'obligation'],
  power: ['bargain'],
};
const NEARBY_ROLES = ['ally', 'mentor', 'guide', 'companion_candidate'];

export async function plausibleSavior(characterId) {
  const pc = await dbGet('SELECT id, campaign_id, class, subclass, class_levels FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const companion = await dbGet(
    `SELECT n.id AS npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(c.companion_current_hp, 0) > 0
        AND COALESCE(n.lifecycle_status, 'alive') = 'alive' ORDER BY c.id LIMIT 1`, [characterId]);
  if (companion) return { kind: 'companion', name: companion.name, npcId: Number(companion.npc_id) };
  const chapter = await currentChapter(pc.campaign_id);
  if (chapter && Number(chapter.character_id) === Number(characterId)) {
    const alive = (await peopleInChapter(chapter.id)).filter((p) => p.state === 'alive');
    const here = (p) => Number(p.place_id) === Number(chapter.current_place_id);
    const ally = alive.find((p) => NEARBY_ROLES.includes(p.role) && here(p));
    if (ally) return { kind: 'ally', name: ally.name, npcId: Number(ally.npc_id) };
    for (const p of alive.filter((x) => x.role === 'patron')) {
      const job = await dbGet("SELECT 1 AS ok FROM chapter_quests WHERE chapter_id = ? AND giver_person_id = ? AND state = 'accepted'", [chapter.id, p.id]);
      if (here(p) || job) return { kind: 'patron', name: p.name, npcId: Number(p.npc_id) };
    }
  }
  const levels = safeParse(pc.class_levels, []);
  const warlock = (Array.isArray(levels) ? levels : []).find((l) => String(l?.class).toLowerCase() === 'warlock');
  const patronName = warlock ? warlock.subclass : (String(pc.class).toLowerCase() === 'warlock' ? pc.subclass : null);
  if (patronName) return { kind: 'power', name: patronName, npcId: null };
  return null;
}

/** The fight this session is in, or 0 outside one. */
async function fightKey(sessionId) {
  const row = await dbGet('SELECT MAX(encounter_seq) AS seq FROM combat_turn_state WHERE session_id = ?', [sessionId]);
  return Number(row?.seq || 0);
}

async function activeSession(characterId) {
  return (await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [characterId]))?.id ?? null;
}

/**
 * The death point: called by characterHpService instead of writing death.
 * Returns null when death stands (no session, no savior, already rolled, or the
 * roll failed), else { roll, savior, cost }.
 */
export async function rollLastChance(characterId, sessionId = null) {
  const sid = sessionId ?? await activeSession(characterId);
  if (!sid) return null;
  const savior = await plausibleSavior(characterId);
  if (!savior) return null;
  const key = await fightKey(sid);
  if (await dbGet('SELECT 1 AS ok FROM last_chance_rolls WHERE session_id = ? AND fight_key = ?', [sid, key])) return null;
  const d100 = roll(100, 1, { reason: `last chance: ${savior.name}` }).total;
  const saved = d100 <= LAST_CHANCE_PERCENT;
  const cost = saved ? pick(COSTS_BY_SAVIOR[savior.kind], 'last chance cost') : null;
  await dbRun('INSERT INTO last_chance_rolls (session_id, fight_key, character_id, roll, saved, savior_json, cost_kind) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [sid, key, characterId, d100, saved ? 1 : 0, JSON.stringify(savior), cost]);
  if (!saved) return null;
  await addLastingCost(characterId, { kind: cost, owedTo: savior.name, npcId: savior.npcId, reason: `${savior.name} saved you from death` });
  return { roll: d100, savior, cost, sessionId: sid, fightKey: key };
}

const COST_TEXT = {
  debt: (who) => `You owe ${who} a debt.`,
  bargain: (who) => `You are held to a bargain with ${who}.`,
  scar: (who) => `You carry a scar from the day ${who} pulled you back.`,
  obligation: (who) => `You are obliged to ${who}.`,
};

/** Record a cost that outlives the fight. A scar also goes on the sheet's injuries; a promise to a person joins their promises. */
export async function addLastingCost(characterId, { kind, owedTo, npcId = null, reason }) {
  const pc = await dbGet('SELECT campaign_id, injuries FROM characters WHERE id = ?', [characterId]);
  await dbRun('INSERT INTO lasting_costs (character_id, campaign_id, kind, owed_to, npc_id, reason) VALUES (?, ?, ?, ?, ?, ?)',
    [characterId, pc?.campaign_id ?? null, kind, owedTo, npcId, reason]);
  if (kind === 'scar') {
    const injuries = safeParse(pc?.injuries, []);
    await dbRun('UPDATE characters SET injuries = ? WHERE id = ?', [JSON.stringify([...(Array.isArray(injuries) ? injuries : []), `Scar: ${reason}`]), characterId]);
  } else if (npcId) {
    const { addPromise } = await import('./npcRelationshipService.js');
    await addPromise(characterId, npcId, `${kind}: ${reason}`, { weight: 'major' });
  }
  return COST_TEXT[kind](owedTo);
}

export async function lastingCostLines(characterId) {
  const rows = await dbAll('SELECT kind, owed_to FROM lasting_costs WHERE character_id = ? ORDER BY id', [characterId]);
  return rows.map((r) => COST_TEXT[r.kind](r.owed_to));
}

/** A save that has not yet ended its fight (the savior takes the character out of it). */
export async function takeSavedEnding(sessionId, encounterSeq) {
  const row = await dbGet('SELECT * FROM last_chance_rolls WHERE session_id = ? AND fight_key = ? AND saved = 1 AND ending_recorded = 0', [sessionId, encounterSeq]);
  if (!row) return null;
  await dbRun('UPDATE last_chance_rolls SET ending_recorded = 1 WHERE session_id = ? AND fight_key = ?', [sessionId, encounterSeq]);
  return { savior: safeParse(row.savior_json, {}), cost: row.cost_kind };
}

/**
 * The low-percentage save (docs/pm/campaign-play-slice, Zach 2026-11-29).
 *
 * HOMEBREW (Zach's design; 10% since 2026-12-23): at the moment the player
 * character would die, the SYSTEM rolls d100 and on 10 or less somebody saves them. Not a player die: it is nobody's roll but the world's.
 *
 *   - Only at the death point. Somebody the world has near is the savior; with
 *     nobody near it is a stranger, and the DM says who.
 *   - At most one roll per fight, whatever it comes to (last_chance_rolls key).
 *     Outside a fight, at most one per session.
 *   - A save costs the same for a lone hero and a party (Zach 2026-12-24): the
 *     coin and gear they had are left behind where they fell, they owe the savior,
 *     and a day passes while they recover. No exhaustion on waking.
 *
 * The savior is somebody who could reach the place (a wide net), in this order:
 *   companion      recruited by this character, active, above 0 HP
 *   friend here    a chapter ally, mentor, guide or companion candidate, alive
 *   patron         the chapter's patron, here or with an accepted job
 *   friend afar    any of those anywhere in the chapter, alive and not fled
 *   patron power   a warlock's own patron (a warlock level and a chosen patron)
 *   stranger       only where a stranger could plausibly be
 * A shut-off place keeps out everyone who is not already there, patron powers aside.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { roll } from '../utils/rng.js';
import { takeGear } from './captureService.js';
import { advanceHours } from './scheduleService.js';
import { safeParse } from '../utils/safeParse.js';
import { currentChapter, peopleInChapter } from './campaignChapterService.js';
import { LAST_CHANCE } from './combatHouseRules.js';

// HOMEBREW HB-LAST-CHANCE (Zach, 2026-12-23: 10%). The number lives with the other house rules.
export const LAST_CHANCE_PERCENT = LAST_CHANCE;

// Nobody on record can come: the roll decides that help comes, and the DM says who it is.
const STRANGER = { kind: 'stranger', name: 'a stranger', npcId: null };
const NEARBY_ROLES = ['ally', 'mentor', 'guide', 'companion_candidate'];
// Words on a place's record that say nobody could simply come across it.
const SHUT_OFF = /\b(?:sealed|buried|sunken|underwater|demiplane|(?:another|other) plane|pocket (?:dimension|plane)|collapsed behind)\b/i;
export const RECOVERY_HOURS = 24;

/** `companion`: the row of the companion who is dying, when it is not the hero: a hero's own patron does not come for them, and theirs may. */
export async function plausibleSavior(characterId, { companion: dying = null } = {}) {
  const pc = await dbGet('SELECT id, campaign_id, class, subclass, class_levels FROM characters WHERE id = ?', [characterId]);
  if (!pc) return null;
  const companion = await dbGet(
    `SELECT n.id AS npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(c.companion_current_hp, 0) > 0
        AND COALESCE(n.lifecycle_status, 'alive') = 'alive' ORDER BY c.id LIMIT 1`, [characterId]);
  if (companion) return { kind: 'companion', name: companion.name, npcId: Number(companion.npc_id) };
  const chapter = await currentChapter(pc.campaign_id);
  const mine = chapter && Number(chapter.character_id) === Number(characterId);
  const place = mine ? await dbGet('SELECT name, description FROM chapter_places WHERE id = ?', [chapter.current_place_id]) : null;
  const shut = SHUT_OFF.test(`${place?.name || ''} ${place?.description || ''}`);
  if (mine) {
    const alive = (await peopleInChapter(chapter.id)).filter((p) => p.state === 'alive' && !p.fled);
    const here = (p) => Number(p.place_id) === Number(chapter.current_place_id);
    const as = (kind, p) => ({ kind, name: p.name, npcId: Number(p.npc_id) });
    const ally = alive.find((p) => NEARBY_ROLES.includes(p.role) && here(p));
    if (ally) return as('ally', ally);
    for (const p of alive.filter((x) => x.role === 'patron')) {
      const job = await dbGet("SELECT 1 AS ok FROM chapter_quests WHERE chapter_id = ? AND giver_person_id = ? AND state = 'accepted'", [chapter.id, p.id]);
      if (here(p) || (job && !shut)) return as('patron', p);
    }
    const afar = shut ? null : alive.find((p) => NEARBY_ROLES.includes(p.role) || p.role === 'patron');
    if (afar) return as(afar.role === 'patron' ? 'patron' : 'ally', afar);
  }
  const levels = dying ? null : safeParse(pc.class_levels, []);
  const own = dying ? { class: dying.companion_class, subclass: dying.companion_subclass } : pc;
  const warlock = (Array.isArray(levels) ? levels : []).find((l) => String(l?.class).toLowerCase() === 'warlock');
  const patronName = warlock ? warlock.subclass : (String(own.class).toLowerCase() === 'warlock' ? own.subclass : null);
  if (patronName) return { kind: 'power', name: patronName, npcId: null };
  return shut ? null : STRANGER;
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
 * Returns null when death stands (no session, already rolled, or the roll failed), else { roll, savior, cost }.
 */
export async function rollLastChance(characterId, sessionId = null) {
  const sid = sessionId ?? await activeSession(characterId);
  if (!sid) return null;
  const savior = await plausibleSavior(characterId);
  if (!savior) return null; // nobody could reach them
  const key = await fightKey(sid);
  if (await dbGet('SELECT 1 AS ok FROM last_chance_rolls WHERE session_id = ? AND fight_key = ?', [sid, key])) return null;
  const d100 = roll(100, 1, { reason: `last chance: ${savior.name}` }).total;
  const saved = d100 <= LAST_CHANCE_PERCENT;
  const cost = saved ? (savior.kind === 'power' ? 'bargain' : 'debt') : null;
  await dbRun('INSERT INTO last_chance_rolls (session_id, fight_key, character_id, roll, saved, savior_json, cost_kind) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [sid, key, characterId, d100, saved ? 1 : 0, JSON.stringify(savior), cost]);
  if (!saved) return null;
  const owed = await addLastingCost(characterId, { kind: cost, owedTo: savior.name, npcId: savior.npcId, reason: `${savior.name} saved you from death` });
  const price = await payForRescue(characterId, owed);
  return { roll: d100, savior, cost, price, sessionId: sid, fightKey: key };
}

/** Gear and coin stay where they fell (and can be gone back for), and a day goes by. */
async function payForRescue(characterId, owed) {
  const pc = await dbGet('SELECT campaign_id, current_location FROM characters WHERE id = ?', [characterId]);
  const where = pc?.current_location || 'the place where you fell';
  const gear = await takeGear(characterId, 'left behind', { keptAt: where });
  await advanceHours(RECOVERY_HOURS, { campaignId: pc?.campaign_id ?? null, characterId, reason: 'rescued' });
  const lost = [...gear.names, ...(gear.coin.gp + gear.coin.sp + gear.coin.cp ? ['your coin'] : [])];
  return `A day passes while you recover.${lost.length ? ` Left behind at ${where}: ${lost.join(', ')}.` : ''} ${owed}`;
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
  const savior = safeParse(row.savior_json, {});
  return { savior, cost: row.cost_kind, price: COST_TEXT[row.cost_kind]?.(savior.name) || '' };
}

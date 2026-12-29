/**
 * Paid ahead for a job, and never did it (Zach, 2026-12-28): "it should result in a reputation
 * loss or relationship loss with that person, their faction, the town, etc."
 *
 * When a job ends undone with part of its pay already handed over, whoever paid thinks a named
 * step less of the player and stops trusting them, any faction they belong to marks it, and the
 * people of the place they live in think less of the player too. Once for each job, on the
 * ledger, and the DM reads it wherever it is known.
 *
 * Nobody holds it against the player when whoever paid is dead, or when the job was tried and
 * what it was about was lost. Coin handed back first is not coin kept (REWARD_SET Now=-N).
 */
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { readLedger, recordEvent } from './campaignLedgerService.js';
import { adjustDisposition, adjustTrust, getRelationship } from './npcRelationshipService.js';
import { oneStepDown } from './socialCheckService.js';

/** Defaults awaiting Zach. A leader's faction minds half as much again. */
export const TRUST_LOST = -20;
export const FACTION_LOST = -10;
export const TOWN_LOST = -5;

/** The place somebody lives in as people name it: the town, not the room. */
async function townOf(placeId) {
  const p = placeId == null ? null : await dbGet('SELECT id, name, inside, near_place_id FROM chapter_places WHERE id = ?', [placeId]);
  return p?.inside && p.near_place_id != null ? dbGet('SELECT id, name FROM chapter_places WHERE id = ?', [p.near_place_id]) : p || null;
}

/** A job has just ended undone. Returns what it cost them, or null when nothing was owed for it. */
export async function payKept(questRowId) {
  const q = await dbGet(`SELECT q.*, p.npc_id AS giver_npc, p.name AS giver, p.place_id AS giver_place, COALESCE(n.lifecycle_status, 'alive') AS giver_life, c.character_id
    FROM chapter_quests q JOIN campaign_chapters c ON c.id = q.chapter_id LEFT JOIN chapter_people p ON p.id = q.giver_person_id LEFT JOIN npcs n ON n.id = p.npc_id WHERE q.id = ?`, [questRowId]);
  const early = Number(q?.reward_gold_early) || 0;
  if (!early || !['failed', 'refused'].includes(q.state) || !q.giver_npc || q.giver_life === 'deceased') return null;
  if (safeParse(q.objectives_json, []).some((o) => o.required && o.state === 'lost')) return null;
  const npcId = Number(q.giver_npc);
  const town = await townOf(q.giver_place);
  const fresh = await recordEvent(q.campaign_id, 'pay_kept', `quest:${q.id}:pay_kept`, { subjectKind: 'quest', subjectId: q.id, subjectName: q.title, npcId, detail: { giver: q.giver, each: early, town: town?.name || null } });
  if (!fresh) return null;
  const why = `Paid ahead for "${q.title}", which was never done`;
  const rel = await getRelationship(q.character_id, npcId);
  await adjustDisposition(q.character_id, npcId, oneStepDown(Number(rel?.disposition) || 0), why);
  await adjustTrust(q.character_id, npcId, TRUST_LOST);

  const { findNpcFactions } = await import('./consequenceService.js');
  const { modifyStanding } = await import('./factionService.js');
  const factions = await findNpcFactions(q.campaign_id, npcId);
  for (const f of factions) await modifyStanding(q.character_id, f.factionId, Math.round(FACTION_LOST * (f.role === 'leader' ? 1.5 : 1)), `Took ${q.giver}'s coin and never did the job`);

  // Those who travel with the player know how it was; everybody else there has heard it told.
  const neighbors = town ? await dbAll(`SELECT DISTINCT p.npc_id FROM chapter_people p JOIN chapter_places pl ON pl.id = p.place_id LEFT JOIN npcs n ON n.id = p.npc_id
    WHERE p.chapter_id = ? AND p.npc_id IS NOT NULL AND p.npc_id != ? AND p.fled = 0 AND COALESCE(n.lifecycle_status, 'alive') != 'deceased'
      AND (pl.id = ? OR (pl.inside = 1 AND pl.near_place_id = ?))
      AND p.npc_id NOT IN (SELECT npc_id FROM companions WHERE recruited_by_character_id = ? AND status = 'active')`, [q.chapter_id, npcId, town.id, town.id, q.character_id]) : [];
  for (const n of neighbors) await adjustDisposition(q.character_id, Number(n.npc_id), TOWN_LOST, `Heard that ${q.giver} paid ahead for a job that was never done`);
  return { giver: q.giver, town: town?.name || null, factions: factions.map((f) => f.factionName), neighbors: neighbors.length };
}

/** What is known of it where the player stands, for the DM. */
export async function keptPayLines(campaignId, here) {
  const events = await readLedger(campaignId, { types: ['pay_kept'] });
  if (!events.length) return [];
  const town = await townOf(here.placeId);
  const out = [];
  for (const e of events.slice(-4)) {
    const { giver, each } = e.detail;
    if (here.ids.includes(Number(e.npc_id))) out.push(`${giver} handed over ${each} gp for each of the party ahead of "${e.subject_name}", and it was never done. They have not forgotten it.`);
    else if (town && e.detail.town === town.name) out.push(`It is known here that the player took ${giver}'s coin ahead for "${e.subject_name}" and never did the job. People may bring it up, and are slow to pay ahead themselves.`);
  }
  return out;
}

export default { payKept, keptPayLines };

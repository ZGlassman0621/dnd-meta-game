/**
 * Downtime Service — session-end downtime opt-in (Path A/B/C).
 *
 * Design: session-end-flow-design.md §3.
 *
 * Three paths:
 *   A — Clean end. Nothing scheduled, no clock change.
 *   B — Short skip. DM advances 1-2 days, narrative bridge. No task assignment.
 *   C — Full downtime. Player assigns tasks conversationally; parsed into
 *       entity_schedule rows; clock jumps; PC is protected (hard invariant).
 */

import { dbAll } from '../database.js';
import { scheduleActivity, advanceDays, getCurrentDay, isAvailable } from './scheduleService.js';

export const SKIP_PHRASES = [
  "i'll be right back", 'ill be right back', 'be right back',
  'just a short break', 'no downtime', 'skip downtime',
  'pick up where we left off', 'no time skip',
];

export function isSkipResponse(text) {
  if (!text) return true;
  const lower = text.toLowerCase().trim();
  return SKIP_PHRASES.some(p => lower.includes(p));
}

/**
 * The one reading of a session-end downtime choice, used by the /end route
 * (to refuse a bad choice before anything is touched) and by the downtime
 * stage. No choice, an empty or skip answer, or path 'clean'/'skip' is a
 * clean end: nothing is scheduled and no time passes. Throws on a choice it
 * cannot honour — an unknown path, or full downtime without a whole number
 * of days — so a malformed choice can never move the clock.
 */
export function readDowntimeChoice(choice, spanDays = 0) {
  const { path = 'clean', text = null, days = 1 } = choice || {};
  if (path === 'clean' || path === 'skip') return { path: 'clean' };
  if (path === 'short') {
    return text != null && isSkipResponse(text) ? { path: 'clean' } : { path: 'short', days: days || 1 };
  }
  if (path !== 'full') throw new Error(`Unknown downtime path: ${path}`);
  if (text != null && typeof text !== 'string') throw new Error('Downtime assignments must be text');
  if (isSkipResponse(text)) return { path: 'clean' };
  const span = spanDays || choice.spanDays;
  if (!Number.isSafeInteger(span) || span < 1) {
    throw new Error('Full downtime needs its length as a whole number of days, 1 or more');
  }
  return { path: 'full', text, spanDays: span };
}

export function promptDowntimeOptIn(stewardName = null) {
  const voice = stewardName ? `${stewardName} (your steward)` : 'Your steward';
  return (
    `${voice} asks: "What should everyone be doing while you're away?"\n\n` +
    `Assign tasks for your companions, NPCs, and yourself — in your own words. ` +
    `Tell me how long you'll be gone in game-time, and I'll see it done.\n\n` +
    `(Or say "I'll be right back" to skip downtime and pick up where we left off.)`
  );
}

/**
 * Who the player can assign at session end: this character's companions.
 * One still away on an unfinished schedule is already occupied and is left
 * out; one whose schedule has come due is free. The PC is never on it.
 */
export async function downtimeRoster(characterId, campaignId) {
  const companions = await dbAll(
    `SELECT c.id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id
     WHERE c.recruited_by_character_id = ? AND c.status IN ('active', 'away')
     ORDER BY c.id`,
    [characterId]
  );
  const roster = [];
  for (const c of companions) {
    if (await isAvailable('companion', c.id, c.name, campaignId)) {
      roster.push({ id: c.id, name: c.name, type: 'companion' });
    }
  }
  return roster;
}

export function parseDowntimeAssignments(text, roster = [], spanDays = 0, startDay = 1) {
  if (!text || isSkipResponse(text)) return [];
  const VERBS = {
    train: 'training', training: 'training',
    scout: 'scouting', scouting: 'scouting',
    fortify: 'fortifying', building: 'building', build: 'building', construct: 'building',
    research: 'researching', researching: 'researching', study: 'researching',
    guard: 'guarding', patrol: 'guarding', watch: 'guarding',
    craft: 'crafting', crafting: 'crafting', forge: 'crafting',
    rest: 'resting', resting: 'resting', recover: 'resting',
    hunt: 'hunting', hunting: 'hunting',
    trade: 'trading', trading: 'trading',
  };
  const assignments = [];
  for (const person of roster) {
    const nameLower = person.name.toLowerCase();
    const sentences = text.split(/[.!?]+/);
    for (const sent of sentences) {
      if (!sent.toLowerCase().includes(nameLower)) continue;
      const sentLower = sent.toLowerCase();
      let activity = 'downtime_task';
      for (const [verb, canonical] of Object.entries(VERBS)) {
        if (sentLower.includes(verb)) { activity = canonical; break; }
      }
      assignments.push({
        entityType: person.type || 'companion', entityId: person.id,
        entityName: person.name, activity, rawText: sent.trim(),
        durationDays: spanDays, startDay,
      });
      break;
    }
  }
  return assignments;
}

export async function scheduleDowntime(assignments, pcId) {
  const protectEntityIds = pcId != null ? [pcId] : [];
  let scheduled = 0;
  for (const a of assignments) {
    const result = await scheduleActivity({
      entityType: a.entityType, entityId: a.entityId, entityName: a.entityName,
      activity: a.activity, location: a.location || null,
      durationDays: Math.max(1, a.durationDays || 1),
      details: {
        downtime: true, raw_assignment: a.rawText || null,
        protect_entity_ids: protectEntityIds,
        _startDayOverride: a.startDay,
      },
    });
    if (result) scheduled++;
  }
  return { scheduled, protectEntityIds };
}

/**
 * Full downtime: schedule the assigned work from today, then jump the clock
 * by the span. In that order, so the work covers the days being skipped.
 */
export async function fullDowntime({ text, spanDays }, { characterId, campaignId, roster = [] }) {
  const startDay = await getCurrentDay(campaignId);
  const assignments = parseDowntimeAssignments(text, roster, spanDays, startDay);
  const { scheduled, protectEntityIds } = await scheduleDowntime(assignments, characterId);
  await advanceDays(spanDays, { campaignId, reason: 'full_downtime' });
  const newDay = await getCurrentDay(campaignId);
  return { scheduled, protectEntityIds, spanDays, daysAdvanced: spanDays, newDay };
}

export async function shortSkip(days = 1, campaignId = null) {
  const n = Math.max(1, Math.min(2, days));
  await advanceDays(n, { campaignId, reason: 'short_skip' });
  const newDay = await getCurrentDay(campaignId);
  return {
    daysAdvanced: n, newDay,
    bridgePrompt: `Narrate a brief bridge: the party wraps up loose ends, travels, rests. ${n} game-day(s) pass. Keep it to 2-3 sentences.`,
  };
}

export default { isSkipResponse, readDowntimeChoice, promptDowntimeOptIn, downtimeRoster, parseDowntimeAssignments, scheduleDowntime, fullDowntime, shortSkip };


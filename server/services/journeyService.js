/**
 * The road takes the time it takes (docs/pm/engine-gaps, 2026-12-22). Row-built campaigns.
 *
 * How long a road is comes from the record (worldAdditionService.hoursBetween: what the
 * adventure says, or what the engine rolled when the place was first told of). Where the
 * record is silent, the first journey settles it (place_roads), and every later one, the
 * way back included, takes as long. The engine moves the clock by it when the party
 * arrives; a TIME_ADVANCE the DM writes for the same road is not counted beside it.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getSeason } from '../config/harptos.js';
import { extractMarkerBodies, parseMarkerBody } from './markerSchemas.js';
import { farWords } from './campaignBuilder/worldRules.js';
import { hoursBetween, outerPlace } from './worldAdditionService.js';
import { advanceWeather } from './weatherService.js';

const NOT_ROAD = /\b(?:rest(?:s|ing)?|sleep\w*|wait\w*|tend\w*|treat\w*|heal\w*|search\w*|repair\w*|research\w*|guard|craft\w*|work\w*|eat\w*|talk\w*|meal|lost|detour|storm\w*|delay\w*)\b/i;
const ROAD = /\b(?:road|walk\w*|travel\w*|journey\w*|rid(?:e|es|ing)|trek\w*|march\w*|trip|hike\w*|way (?:to|back|home|there)|return\w*|trudge\w*|the (?:track|trail|path|lane)|on foot|by (?:cart|coach|wagon|horse))\b/i;
/** Is this passage of time a road being travelled? One with no reason is, when the party arrives in the same reply. */
export const isRoadTime = (reason, { arriving = false } = {}) => {
  const text = String(reason || '').trim();
  if (!text) return arriving;
  return ROAD.test(text) && !NOT_ROAD.test(text);
};
const hoursOf = (m) => (Number(m?.Days) || 0) * 24 + (Number(m?.Hours) || 0);
export const lengthWords = (hours) => (hours < 24 ? `${hours} hour${hours === 1 ? '' : 's'}` : farWords(hours).replace(/^about /, ''));

const chapterOf = (campaignId) => dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]);
const placesOf = (chapterId) => dbAll('SELECT * FROM chapter_places WHERE chapter_id = ? ORDER BY id', [chapterId]);
const key = (a, b) => [Number(a.location_id), Number(b.location_id)].sort((x, y) => x - y);
const clockOf = (campaignId) => dbGet('SELECT current_day AS day, current_hour AS hour FROM world_clock WHERE campaign_id = ?', [campaignId]);
const setJourney = (chapter, journey) => dbRun('UPDATE campaign_chapters SET journey_json = ? WHERE id = ?', [journey ? JSON.stringify(journey) : null, chapter.id]);

/** Hours of road between two places: 0 within one place, null where nothing has settled it. */
export async function roadHours(campaignId, from, to, places) {
  const [a, b] = [outerPlace(from, places), outerPlace(to, places)];
  if (!a || !b) return null;
  if (Number(a.id) === Number(b.id)) return 0;
  const settled = await dbGet('SELECT hours FROM place_roads WHERE campaign_id = ? AND place_a = ? AND place_b = ?', [campaignId, ...key(a, b)]);
  return settled ? Number(settled.hours) : hoursBetween(a, b, places) || null;
}

/** Replies in which the engine has counted the road: time the DM writes for it is that same time. */
const counted = new WeakSet();

async function pass(campaignId, { characterId, sessionId, hours, reason }) {
  const { advanceTimeForSession } = await import('./restTimeService.js');
  const evt = await advanceTimeForSession({ sessionId, characterId, hours, reason });
  if (!evt.flashback) await advanceWeather(campaignId, hours, evt.clock.dayOfYear, getSeason(evt.clock.dayOfYear)).catch((e) => console.error('[journey] weather failed (non-fatal):', e.message));
}

/**
 * The party has come to `to`. Moves the clock by what is left of the road and returns the
 * road's hours (0 when there is none to speak of). `context`: the DM's reply, if one brought them.
 */
export async function arrive(campaignId, { chapter, from, to, places, characterId, sessionId = null, context = null }) {
  const journey = safeParse(chapter.journey_json, null);
  const road = from ? await roadHours(campaignId, from, to, places) : 0;
  if (road === 0) return 0;
  const walked = journey?.to === Number(outerPlace(to, places).location_id) ? Number(journey.walked) || 0 : 0;
  let hours = road;
  if (hours === null) {
    const told = context && !counted.has(context)
      ? extractMarkerBodies(context.narrative || '', 'TIME_ADVANCE', { all: true }).map((b) => parseMarkerBody(b, 'TIME_ADVANCE')).filter((p) => p.ok && isRoadTime(p.data.Reason, { arriving: true })).reduce((n, p) => n + hoursOf(p.data), 0) : 0;
    hours = Math.round(told + walked);
    if (!(hours > 0)) return 0;
    await dbRun('INSERT OR IGNORE INTO place_roads (campaign_id, place_a, place_b, hours) VALUES (?, ?, ?, ?)', [campaignId, ...key(outerPlace(from, places), outerPlace(to, places)), hours]);
  }
  if (context) counted.add(context);
  const left = Math.max(0, hours - walked);
  if (left) await pass(campaignId, { characterId, sessionId, hours: left, reason: `the road from ${from.name} to ${to.name}` });
  const now = await clockOf(campaignId);
  await setJourney(chapter, { arrived: Number(outerPlace(to, places).location_id), day: now?.day, hour: now?.hour });
  return hours;
}

const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const goingTo = (text, name) => new RegExp(`\\b(?:to|toward|towards|for|into|reach(?:es|ing)?|back at|back in)\\s+(?:the\\s+)?${escape(String(name).replace(/^the\s+/i, ''))}(?![\\p{L}])`, 'iu').test(String(text || ''));

/**
 * A TIME_ADVANCE the DM wrote, before it is applied. Null: nothing to do with a road. `hours`:
 * what may pass (0 when the road is walked already), with `note` for the DM when that is not
 * what it wrote.
 */
export async function onRoadTime(context, { hours, reason }) {
  if (!context?.characterId) return null;
  const arriving = counted.has(context);
  if (!isRoadTime(reason, { arriving })) return null;
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]);
  const chapter = pc?.campaign_id && (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [pc.campaign_id]))?.build_kind === 'rows' ? await chapterOf(pc.campaign_id) : null;
  if (!chapter) return null;
  if (arriving) return { hours: 0, note: null };
  const places = await placesOf(chapter.id);
  const here = places.find((p) => Number(p.id) === Number(chapter.current_place_id));
  const journey = safeParse(chapter.journey_json, null);
  const byReason = places.filter((p) => goingTo(reason, p.name));
  const dest = byReason[0] || places.find((p) => goingTo(context.playerAction, p.name));
  if (!dest || !here) return null;
  const holder = outerPlace(dest, places);
  if (Number(holder.id) === Number(outerPlace(here, places).id)) {
    // Told a second time, once they are there.
    const now = await clockOf(pc.campaign_id);
    return journey?.arrived === Number(holder.location_id) && journey.day === now?.day && journey.hour === now?.hour
      ? { hours: 0, note: `The road to ${dest.name} is counted already.` } : null;
  }
  const walked = journey?.to === Number(holder.location_id) ? Number(journey.walked) || 0 : 0;
  const road = await roadHours(pc.campaign_id, here, dest, places);
  const pass = road === null ? hours : Math.min(hours, Math.max(0, road - walked));
  if (pass > 0) await setJourney(chapter, { to: Number(holder.location_id), walked: walked + pass });
  const note = pass < hours ? `The road from ${here.name} to ${dest.name} is ${lengthWords(road)}, no longer: ${pass > 0 ? `${lengthWords(pass)} passed` : 'no more time passed'}, and they are there. Write [PLACE_ENTERED: Place="${dest.name}"].` : null;
  return { hours: pass, note };
}

/** What the DM is told of the roads, before anybody sets out. */
export async function roadLines(campaignId, here, places, shown) {
  if (!here) return [];
  const out = [];
  for (const p of shown) {
    if (Number(p.id) === Number(here.id) || p.inside) continue;
    const hours = await roadHours(campaignId, here, p, places);
    if (hours) out.push(`${p.name}, ${lengthWords(hours)}`);
  }
  return out.length ? [`ROADS FROM HERE, and as long coming back: ${out.join('; ')}. When PLACE_ENTERED brings the party there the engine moves the clock by the road: tell the journey as that long, and write no TIME_ADVANCE for it.`] : [];
}

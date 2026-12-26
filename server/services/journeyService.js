/**
 * The road takes the time it takes (docs/pm/engine-gaps, 2026-12-22). Row-built campaigns.
 *
 * How long a road is comes from the record (worldAdditionService.hoursBetween: what the
 * adventure says, or what the engine rolled when the place was first told of). Where the
 * record is silent, the first journey settles it (place_roads), and every later one, the
 * way back included, takes as long. The engine moves the clock by it when the party
 * arrives; a TIME_ADVANCE the DM writes for the same road is not counted beside it.
 *
 * A road longer than a day is played day by day (gameplay-systems-review GQ6, Zach 2026-12-26).
 * The party leaves the place and is on the road: at no place of the chapter, with the road in
 * journey_json as { road, from, to, hours, leftHour, halted }. How far they are is the clock's
 * own count since they set out, less what they stood still. A reply moves them a day at most
 * and a night in camp ends the day, unless the player's own words ask to have it pass quicker;
 * then the days still pass one by one, and stop when something comes of one.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getSeason } from '../config/harptos.js';
import { extractMarkerBodies, parseMarkerBody } from './markerSchemas.js';
import { farWords } from './campaignBuilder/worldRules.js';
import { hoursBetween, outerPlace } from './worldAdditionService.js';
import { advanceWeather } from './weatherService.js';

/** One day of travel, camp and all. */
export const DAY = 24;
const CAMP_AT = DAY - 8; // the night's rest closes the day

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

const HURRY = /\b(?:hurry (?:past|on|through|along)|skip (?:ahead|past|to|the)|fast[- ]?forward|until (?:we|i) (?:arrive|get there|reach)|(?:the )?rest of the (?:way|road|journey|trip)|uneventful|without (?:stopping|incident)|straight (?:on )?(?:to|through)|all the way|jump (?:ahead|to))\b/i;
/** Did the player ask, in their own words, for the road to pass quickly? */
export const wantsToHurry = (action) => HURRY.test(String(action || '').replace(/"[^"]*"|“[^”]*”/g, ' '));

/** Replies in which the engine has counted the road: time the DM writes for it is that same time. */
const counted = new WeakSet();

const absNow = async (campaignId) => {
  const { absoluteHour } = await import('./healersKitService.js');
  const { getClock } = await import('./scheduleService.js');
  return absoluteHour(await getClock(campaignId));
};

// ── On the road ────────────────────────────────────────────────────────────
/** The road the party is on now: { to, from, name, fromName, hours, walked, left, day, days, today } or null. */
export async function roadState(campaignId) {
  const chapter = await chapterOf(campaignId);
  const j = safeParse(chapter?.journey_json, null);
  if (!j?.road) return null;
  const places = await placesOf(chapter.id);
  const at = (id) => places.find((p) => Number(p.id) === Number(id));
  const walked = Math.max(0, Math.min(j.hours, await absNow(campaignId) - j.leftHour - (j.halted || 0)));
  const days = Math.ceil(j.hours / DAY);
  return { chapter, places, journey: j, to: at(j.to), from: at(j.from), name: at(j.to)?.name, fromName: at(j.from)?.name, hours: j.hours, walked, left: j.hours - walked, day: Math.min(days, Math.floor(walked / DAY) + 1), days, today: walked % DAY };
}

/** They leave where they are and are on the road to `to`. The clock does not move for setting out. */
export async function setOut(campaignId, { chapter, from, to, hours }) {
  const journey = { road: true, from: Number(from.id), to: Number(to.id), hours, leftHour: await absNow(campaignId), halted: 0 };
  await dbRun('UPDATE campaign_chapters SET current_place_id = NULL, journey_json = ? WHERE id = ?', [JSON.stringify(journey), chapter.id]);
  await dbRun('UPDATE characters SET current_location = ? WHERE id = ?', [`the road from ${from.name} to ${to.name}`, chapter.character_id]);
  const { enterPlace } = await import('./lightService.js');
  await enterPlace(chapter.character_id, `the road to ${to.name}`).catch((e) => console.warn('[journey] the light was not set:', e.message));
  return journey;
}

const ROUGH = /blizzard|storm|gale|hail|heavy_|hurricane/i;
/** Days pass, one by one, until `upTo` hours of road are left. Stops where the weather turns on them or a roll is owed. */
async function passDays(campaignId, { characterId, sessionId, upTo = 0 }) {
  let days = 0;
  for (let at = await roadState(campaignId); at && at.left > upTo; at = await roadState(campaignId)) {
    const hours = Math.min(DAY - at.today, at.left);
    const { advanceTimeForSession, nightsRest } = await import('./restTimeService.js');
    const evt = await advanceTimeForSession({ sessionId, characterId, hours, reason: `day ${at.day} on the road to ${at.name}` });
    if (evt.flashback) break;
    if (at.left > hours) await nightsRest(characterId);
    days += 1;
    const sky = await advanceWeather(campaignId, hours, evt.clock.dayOfYear, getSeason(evt.clock.dayOfYear)).catch((e) => { console.error('[journey] weather failed (non-fatal):', e.message); return null; });
    if (evt.cold) return { days, stopped: 'the cold is biting, and it has to be dealt with' };
    if (sky?.changed && ROUGH.test(sky.current?.weather_type || '') && at.left - hours > upTo) return { days, stopped: `the weather has turned: ${String(sky.current.weather_type).replace(/_/g, ' ')}` };
  }
  return { days, stopped: null };
}

const daysLeft = (left) => (left <= DAY ? 'they can be there before this day is out' : `${lengthWords(left)} still to go`);
/**
 * The party means to come to `to`. Null when the road is a day or less and nobody is on one: it
 * passes as it always has. Otherwise { arrived } or { reason }, what the DM is told instead.
 * `whole`: agreed outside the story, the days pass now.
 */
export async function travel(campaignId, { to, characterId, sessionId = null, context = null, whole = false }) {
  let at = await roadState(campaignId);
  const chapter = at?.chapter || await chapterOf(campaignId);
  const places = at?.places || await placesOf(chapter.id);
  const quick = whole || wantsToHurry(context?.playerAction);
  if (!at) {
    const from = places.find((p) => Number(p.id) === Number(chapter.current_place_id));
    const hours = from ? await roadHours(campaignId, from, to, places) : 0;
    if (!hours || hours <= DAY) return null;
    await setOut(campaignId, { chapter, from: outerPlace(from, places), to, hours });
    if (!quick) {
      if (context) counted.add(context);
      return { arrived: false, setOut: true, reason: `${to.name} is ${lengthWords(hours)} away, and they are on the road to it now, on the first day. They have not come there. Tell the setting out and the beginning of that day, and leave them on the road with something they can act on` };
    }
  } else if (Number(outerPlace(at.to, places)?.id) !== Number(outerPlace(to, places)?.id)) {
    // Back the way they came, or on to somewhere else: the road already walked is walked back first.
    const onward = Number(outerPlace(to, places).id) === Number(outerPlace(at.from, places).id) ? 0 : await roadHours(campaignId, at.from, to, places) ?? 0;
    await setOut(campaignId, { chapter, from: at.to, to, hours: Math.max(1, at.walked + onward) });
  }
  at = await roadState(campaignId);
  if (context) counted.add(context);
  // The button on the page, pressed again on the road: that day goes by, and its night.
  if (!context && !quick && at.left > DAY - at.today) {
    const went = await passDays(campaignId, { characterId, sessionId, upTo: at.left - (DAY - at.today) });
    const on = await roadState(campaignId);
    return { arrived: false, reason: `on day ${on.day} of ${on.days} on the road to ${to.name}${went.stopped ? `; ${went.stopped}` : ''}` };
  }
  if (at.left > DAY - at.today && !quick) {
    return { arrived: false, reason: `they are on the road to ${to.name}, on day ${at.day} of ${at.days}, with ${daysLeft(at.left)}. They have not come there. The day is played, and a night in camp ends it` };
  }
  const went = await passDays(campaignId, { characterId, sessionId });
  if (went.stopped) return { arrived: false, reason: `${went.days} day${went.days === 1 ? '' : 's'} passed on the road to ${to.name}, and then ${went.stopped}. They are still on the road, on day ${(await roadState(campaignId)).day} of ${at.days}. Tell those days in a few sentences and stop there` };
  return { arrived: true, hours: at.left };
}

/** Lying down for the night on the road: the day is walked first. For the REST marker. */
export async function beforeCamp(campaignId, { characterId, sessionId = null }) {
  const at = await roadState(campaignId);
  if (!at) return null;
  const hours = Math.min(CAMP_AT - at.today, Math.max(0, at.left - 1));
  if (hours > 0) await pass(campaignId, { characterId, sessionId, hours, reason: `day ${at.day} on the road to ${at.name}` });
  return at;
}

const partOf = (hour) => (hour < 5 ? 'in the dead of night' : hour < 8 ? 'at first light' : hour < 12 ? 'in the morning' : hour < 17 ? 'in the afternoon' : hour < 21 ? 'in the evening' : 'after dark');
/** What the DM is told while they are on the road. */
export async function onTheRoadLines(campaignId) {
  const at = await roadState(campaignId);
  if (!at) return [];
  return [`ON THE ROAD from ${at.fromName} to ${at.name}: day ${at.day} of ${at.days}, ${daysLeft(at.left)}, and they come there ${partOf((await absNow(campaignId) + at.left) % 24)}. Each day is lived: the country and the sky, whoever else is on the road, the company's talk, and a moment or two the player can take up or pass by. Then camp, with its REST, ends the day and the engine counts it whole. Write PLACE_ENTERED for ${at.name} on the day they come there, or for ${at.fromName} if they turn back. If the player asks for the road to pass quickly, it may: write PLACE_ENTERED and the engine counts the days.`];
}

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

/** Time the DM lets pass on a road of days: the rest of this day at most, or the days, when the player asked for that. */
async function alongTheRoad(campaignId, at, context, hours) {
  if (wantsToHurry(context.playerAction) && hours > DAY - at.today) {
    const went = await passDays(campaignId, { characterId: context.characterId, sessionId: context.sessionId ?? null, upTo: Math.max(0, at.left - hours) });
    const now = await roadState(campaignId);
    return { hours: 0, note: `${went.days} day${went.days === 1 ? '' : 's'} passed on the road to ${at.name}${went.stopped ? `, and then ${went.stopped}` : ''}. ${now.left > 0 ? `They are on day ${now.day} of ${now.days}.` : `They are at the end of it: write [PLACE_ENTERED: Place="${at.name}"].`}` };
  }
  const can = Math.min(hours, DAY - at.today, at.left);
  return { hours: can, note: can < hours ? `The road to ${at.name} is walked a day at a time: ${lengthWords(can)} passed, and they are on day ${at.day} of ${at.days}. A night in camp (REST) ends the day.` : null };
}

/** Time spent standing still on the road does not bring them nearer. */
export async function standStill(campaignId, hours) {
  const at = await roadState(campaignId);
  if (at) await setJourney(at.chapter, { ...at.journey, halted: (at.journey.halted || 0) + hours });
}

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
  const road_ = await roadState(pc.campaign_id);
  if (road_) return alongTheRoad(pc.campaign_id, road_, context, hours);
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
  if (road > DAY) {
    await setOut(pc.campaign_id, { chapter, from: outerPlace(here, places), to: dest, hours: road });
    return alongTheRoad(pc.campaign_id, await roadState(pc.campaign_id), context, hours);
  }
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
    if (hours) out.push(`${p.name}, ${lengthWords(hours)}${hours > DAY ? ' (played a day at a time)' : ''}`);
  }
  return out.length ? [`ROADS FROM HERE, and as long coming back: ${out.join('; ')}. When PLACE_ENTERED brings the party there the engine moves the clock by the road: tell the journey as that long, and write no TIME_ADVANCE for it. A road of more than a day begins with PLACE_ENTERED too, written as they set out: the engine puts them on the road, and each day of it is played.`] : [];
}

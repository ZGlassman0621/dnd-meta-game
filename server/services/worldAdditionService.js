/**
 * The DM builds the world (docs/pm/dm-worldbuilding, 2026-12-22): places and people
 * added in play, on record from that moment.
 *
 * The DM proposes ([PLACE_ADDED], [PERSON_MET]), the engine checks, limits and
 * records, and then it is true for good: the same place and the same person next turn,
 * next session and next chapter. The DM decides that a place exists; the engine decides
 * what it can offer (rollOffers). The rules and every number are in
 * campaignBuilder/worldRules.js; this module is the record.
 *
 * An addition becomes an ordinary chapter place or chapter person, so everything
 * that reads those (presence, knowledge, the ledger, promises, recall) has it at once.
 * Each proposal, kept or not, is a row in world_additions with its provenance.
 *
 * Row-built campaigns only: an older campaign has no chapter record to add to.
 */
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { insertLocationRow, insertNpcRow } from './campaignImportService.js';
import { seedFact } from './campaignKnowledgeService.js';
import { deadNpcIds } from './campaignLedgerService.js';
import { speaksOf } from './campaignBuilder/masks.js';
import {
  CITY_MIN_HOURS, SETTLEMENTS, bandOf, bareName, cleanName, droppedWords, farWords, isBareKind, isVillain, judgePerson, judgeSite,
  offerWords, onlyPlayersWord, ordinaryWords, rankOf, rollGround, rollOffers, seeks, siteSize,
} from './campaignBuilder/worldRules.js';

/** Places added in play that the DM is shown in full; the others by name. Builder's number. */
export const MAX_SHOWN = 8;
/** Names of others on record one prompt lists. Builder's number. */
const MAX_NAMED = 20;
/** Lines about play's additions a chapter build is given. Builder's number. */
const MAX_BUILD_LINES = 16;

/** Sessions back the DM's own words are read, to tell what it spoke of from what only the player says. Builder's number. */
const TOLD_SESSIONS = 3;

const exec = (q) => db.execute(q);
const same = (a, b) => bareName(a) === bareName(b) && bareName(a) !== '';
const added = (p) => !!p?.origin;

// ── Reading ────────────────────────────────────────────────────────────────

const chapterOf = (campaignId) => dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]);
const withOffers = (p) => p && { ...p, id: Number(p.id), offers: safeParse(p.offers_json, null) };
const placesOf = async (chapterId) => (await dbAll('SELECT * FROM chapter_places WHERE chapter_id = ? ORDER BY id', [chapterId])).map(withOffers);

/** What a new place would find now, rolled once and kept until it is used, the day turns or the level breaks at 4. */
export async function groundNow(chapter) {
  const level = (await dbGet('SELECT level FROM characters WHERE id = ?', [chapter.character_id]))?.level;
  const day = (await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [chapter.campaign_id]))?.current_day ?? 0;
  const kept = safeParse((await dbGet('SELECT new_ground_json FROM campaign_chapters WHERE id = ?', [chapter.id]))?.new_ground_json, null);
  if (kept && kept.band === bandOf(level) && kept.day === day) return kept;
  const ground = rollGround(level, day);
  await dbRun('UPDATE campaign_chapters SET new_ground_json = ? WHERE id = ?', [JSON.stringify(ground), chapter.id]);
  return ground;
}

/**
 * Which of the chapter's places the DM is shown: all it was built with, and of
 * those play added only what is here, in the same place, or nearest. The rest are
 * given by name, so nobody writes one down twice.
 */
export function shownPlaces(places, currentId) {
  const here = places.find((p) => Number(p.id) === Number(currentId));
  const holder = here?.inside ? Number(here.near_place_id) : Number(here?.id);
  const distance = (p) => {
    if (Number(p.id) === Number(currentId) || Number(p.id) === holder) return 0;
    if (p.inside && Number(p.near_place_id) === holder) return 1;
    return p.inside || p.near_place_id == null ? 10000 : 2 + (Number(p.road_hours) || 0);
  };
  const extra = places.filter(added).sort((a, b) => distance(a) - distance(b) || Number(b.id) - Number(a.id));
  const kept = new Set(extra.slice(0, MAX_SHOWN).map((p) => p.id));
  return { shown: places.filter((p) => !added(p) || kept.has(p.id)), others: extra.slice(MAX_SHOWN, MAX_SHOWN + MAX_NAMED) };
}

/** The place this one stands inside, or itself. */
export const outerPlace = (p, places) => (p?.inside && places.find((x) => Number(x.id) === Number(p.near_place_id))) || p;

/** Hours by road between two places of a chapter: only what play added or the adventure put at a distance has any. */
export function hoursBetween(from, to, places) {
  const [a, b] = [outerPlace(from, places), outerPlace(to, places)];
  if (!a || !b || Number(a.id) === Number(b.id)) return 0;
  const road = (p) => Number(p.road_hours) || 0;
  if (Number(a.near_place_id) === Number(b.id)) return road(a);
  if (Number(b.near_place_id) === Number(a.id)) return road(b);
  return road(a) + road(b);
}

/** Where an added place lies and what the engine gave it, in the DM's block. */
export function placeWords(place, places) {
  const offers = place.offers ?? safeParse(place.offers_json, null);
  if (!added(place)) return offers ? ` ${offerWords({ ...place, offers })}` : '';
  const near = places.find((p) => Number(p.id) === Number(place.near_place_id));
  const where = !near ? '' : place.inside ? ` It stands in ${near.name}.` : place.road_hours ? ` It lies ${farWords(place.road_hours)} from ${near.name}.` : '';
  const open = `${place.named ? '' : ' Nobody has said its name yet.'}${place.settled ? '' : ' Nothing more has been told of it: what it is known for is still open, within its size.'}`;
  return `${where}${open} ${offerWords({ ...place, offers })}`.trimEnd();
}

/**
 * Where the party stands, for what may be bought there (engine-gaps, 2026-12-22): { chapter,
 * places, here, holder, rank, offers }, `holder` the settlement or site they are in and
 * `offers` what the engine rolled for it. Null in a campaign with no chapter record. A
 * settlement the chapter was built with is rolled the first time anybody asks, and kept.
 */
export async function placeNow(campaignId) {
  if (!campaignId || (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [campaignId]))?.build_kind !== 'rows') return null;
  const chapter = await chapterOf(campaignId);
  if (!chapter) return null;
  const level = Number((await dbGet('SELECT level FROM characters WHERE id = ?', [chapter.character_id]))?.level) || 1;
  const places = await placesOf(chapter.id);
  for (const p of places) {
    if (p.offers || p.inside || rankOf(p) === 'site') continue;
    p.offers = rollOffers({ kind: 'settlement', size: rankOf(p), level });
    p.offers_json = JSON.stringify(p.offers);
    await dbRun('UPDATE chapter_places SET offers_json = ? WHERE id = ? AND offers_json IS NULL', [p.offers_json, p.id]);
  }
  const here = places.find((p) => p.id === Number(chapter.current_place_id)) || null;
  const holder = here && outerPlace(here, places);
  const has = (what) => !!(holder?.offers?.[what] || here?.offers?.[what]);
  return { chapter, places, level, here, holder, rank: holder ? rankOf(holder) : 'site',
    offers: holder ? { rolled: !!holder.offers, shop: has('shop'), healer: has('healer'), raises: Number(holder.offers?.raises) || 0 } : { rolled: false } };
}

/** Every addition of a campaign, admitted or refused: how generous the world has been. */
export async function worldAdditions(campaignId) {
  return (await dbAll('SELECT * FROM world_additions WHERE campaign_id = ? ORDER BY id', [campaignId])).map((r) => ({ ...r, detail: safeParse(r.detail_json, {}) }));
}

// ── One proposal's scene ───────────────────────────────────────────────────

/** Places described for the first time in this very reply: what defines them may still be said in it. */
const firstTold = new WeakMap();
const definingIn = (context, placeId) => !!firstTold.get(context)?.has(Number(placeId));
function markFirstTold(context, placeId) {
  if (!firstTold.has(context)) firstTold.set(context, new Set());
  firstTold.get(context).add(Number(placeId));
}

/** The party walked in and saw it: from the next reply on, what defines it is settled. */
export async function seenFirst(context, place) {
  if (place.settled) return;
  markFirstTold(context, place.id);
  await dbRun('UPDATE chapter_places SET settled = 1 WHERE id = ?', [place.id]);
}

async function sceneOf(context) {
  const pc = await dbGet('SELECT * FROM characters WHERE id = ?', [context?.characterId ?? -1]);
  if (!pc?.campaign_id || (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [pc.campaign_id]))?.build_kind !== 'rows') return null;
  const chapter = await chapterOf(pc.campaign_id);
  if (!chapter) return null;
  const places = await placesOf(chapter.id);
  const hurt = !!pc.is_dead || Number(pc.current_hp) <= 0
    || !!(await dbGet("SELECT 1 AS ok FROM companions WHERE recruited_by_character_id = ? AND status = 'active' AND companion_current_hp <= 0 LIMIT 1", [pc.id]));
  const action = String(context.playerAction || '');
  // What the DM has already said, lately, and what the character brought with them.
  const sessions = await dbAll('SELECT messages FROM dm_sessions WHERE character_id = ? ORDER BY id DESC LIMIT ?', [pc.id, TOLD_SESSIONS]);
  const told = [
    ...sessions.flatMap((x) => safeParse(x.messages, []) || []).filter((m) => m?.role === 'assistant').map((m) => String(m.content || '').replace(/\[[^\]]*\]/g, ' ')),
    pc.backstory || '', ...places.map((p) => `${p.name}. ${p.description}`),
  ].join('\n');
  const masks = (await dbAll("SELECT mask_topic FROM campaign_secrets WHERE campaign_id = ? AND state = 'locked' AND mask_topic IS NOT NULL", [pc.campaign_id])).map((m) => String(m.mask_topic));
  return {
    context, pc, chapter, places, action, told, campaignId: Number(pc.campaign_id), level: Number(pc.level) || 1,
    here: places.find((p) => p.id === Number(chapter.current_place_id)) || null,
    atNeed: !!context.atNeed || hurt || seeks(action),
    secret: (text) => masks.some((m) => speaksOf(text, m)),
  };
}

async function note(s, { kind, name, rowId = null, outcome, reason = null, detail = {} }) {
  const day = (await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [s.campaignId]))?.current_day ?? null;
  await dbRun(`INSERT INTO world_additions (campaign_id, chapter_id, session_id, kind, name, row_id, outcome, reason, at_need, level, at_place, game_day, player_action, scene, detail_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [s.campaignId, s.chapter.id, s.context.sessionId ?? null, kind, name || '(none)', rowId, outcome, reason, s.atNeed ? 1 : 0, s.level, s.here?.name ?? null, day,
    s.action.slice(0, 400), String(s.context.narrative || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600), JSON.stringify(detail)]);
}

/**
 * Turned down. `line` is for the player, when what they just read is not so: one
 * world, not the page's and the record's. The DM is told why, and to go on without it.
 */
async function refuse(s, kind, name, reason, line = null) {
  await note(s, { kind, name, outcome: 'refused', reason });
  return { type: `${kind}_refused`, success: false, name, reason, line,
    note: `${name || `A ${kind}`} was NOT written down: ${reason}. It is not in the world. Go on without it, and let nobody speak of it as real.` };
}

/** The player's own say-so: refused as often as they say it, until the DM has spoken of it for itself. */
async function playersWord(s, kind, { name, placeKind = null }) {
  const before = await dbAll("SELECT name, player_action, detail_json FROM world_additions WHERE campaign_id = ? AND kind = ? AND outcome = 'refused' AND reason LIKE 'only the player%'", [s.campaignId, kind]);
  // What was refused before was in the DM's reply then: that does not make it told.
  const told = before.some((b) => same(b.name, name)) ? '' : s.told;
  return onlyPlayersWord(s.action, { name, kind: placeKind }, told);
}

// ── Places ─────────────────────────────────────────────────────────────────

const typeOf = (kind, size) => (kind === 'settlement' ? size : kind === 'wild' ? 'wilderness' : kind);

/** Copy a place's row into a chapter: the same place, as it was left. Returns the new row's id. */
async function copyPlace(run, row, { chapterId, origin, nearId = null }) {
  const cols = ['campaign_id', 'location_id', 'slot_id', 'name', 'type', 'description', 'features_json', 'dangers_json', 'aliases_json', 'defeat_outcomes_json',
    'flee_after_kills', 'waves_done', 'kills', 'cleared', 'checks_json', 'size', 'settled', 'named', 'inside', 'road_hours', 'offers_json'];
  const id = Number((await run({
    sql: `INSERT INTO chapter_places (chapter_id, origin, near_place_id, ${cols.join(', ')}) VALUES (?, ?, ?, ${cols.map(() => '?').join(', ')})`,
    args: [chapterId, origin, nearId, ...cols.map((c) => row[c] ?? null)],
  })).lastInsertRowid);
  if (row.description) await seedFact(run, { campaignId: row.campaign_id, chapterId, on: 'place', id, name: row.name, audience: 'public', text: row.description });
  return id;
}

/** Say what an open place is: its name, if it had none, and what anybody there would see. Its size stays as recorded. */
async function settlePlace(s, place, { name, detail, size }) {
  const defining = !place.settled || definingIn(s.context, place.id);
  const words = ordinaryWords(detail, { grand: defining && rankOf(place) === 'city', secret: s.secret });
  const newName = !place.named && !isBareKind(name) ? name : place.name;
  const says = (defining || !place.named) && words.text;
  if (newName === place.name && !says) return { changed: false, words };
  const description = says ? `${place.settled ? `${place.description} ` : ''}${words.text}` : place.description;
  // Named in passing it stays open; described, it is settled.
  await dbRun('UPDATE chapter_places SET name = ?, named = ?, description = ?, settled = ? WHERE id = ?', [newName, newName === place.name ? place.named : 1, description, place.settled || says ? 1 : 0, place.id]);
  await dbRun('UPDATE locations SET name = ?, description = ? WHERE id = ?', [newName, description, place.location_id]);
  if (newName !== place.name) await dbRun('UPDATE characters SET current_location = ? WHERE id = ? AND current_location = ?', [newName, s.pc.id, place.name]);
  await dbRun("DELETE FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'place' AND subject_id = ? AND audience = 'public'", [s.campaignId, place.id]);
  await seedFact(exec, { campaignId: s.campaignId, chapterId: s.chapter.id, on: 'place', id: place.id, name: newName, audience: 'public', text: description });
  if (says) markFirstTold(s.context, place.id);
  await note(s, { kind: 'place', name: newName, rowId: place.id, outcome: 'settled', detail: { was: place.name, size: place.size, asked: size, dropped: words.dropped } });
  return { changed: true, words, name: newName };
}

const factLine = (place, places) => `${place.name} is on record: a ${place.size && rankOf(place) !== 'site' ? place.size : place.type}.${placeWords(place, places)}`;
const leftOut = (dropped) => (dropped.length ? ` Left out, and not so: ${droppedWords(dropped)}.` : '');

/** The DM brought a place into the story. */
export async function addPlace(parsed, context) {
  const s = await sceneOf(context);
  if (!s) return null;
  const name = cleanName(parsed.Name);
  const kind = parsed.Kind;
  const detail = String(parsed.Detail || '');
  if (!/\p{L}/u.test(name)) return refuse(s, 'place', name, 'it has no name');
  const askedSize = String(parsed.Size || '').toLowerCase();
  const done = async (id, words, extra = '') => {
    const places = await placesOf(s.chapter.id);
    const place = places.find((p) => p.id === id);
    const grand = words.dropped.includes('grand');
    return { type: 'place_added', success: true, place: place.name, placeId: id, note: `${factLine(place, places)}${leftOut(words.dropped)}${extra}`,
      line: grand ? `Nothing so great as that stands at ${place.name}.` : null };
  };

  // Already on record: it stays what it is.
  const known = s.places.find((p) => same(p.name, name));
  if (known) {
    const settled = added(known) ? await settlePlace(s, known, { name, detail, size: askedSize }) : { words: ordinaryWords(detail, { secret: s.secret }) };
    const other = kind === 'settlement' && SETTLEMENTS.includes(askedSize) && rankOf(known) !== askedSize;
    return done(known.id, settled.words, other ? ` It is not a ${askedSize}.` : '');
  }
  // The place the adventure speaks of without a name: this is it, unless another sort of settlement is meant.
  const open = kind === 'settlement' && s.places.find((p) => !p.named && rankOf(p) !== 'site' && (!askedSize || askedSize === p.size || (askedSize.endsWith('town') && p.size.endsWith('town'))));
  if (open && (!isBareKind(name))) {
    if (await playersWord(s, 'place', { name })) return refuse(s, 'place', name, 'only the player said its name', `Nobody here knows the name ${name}.`);
    const settled = await settlePlace(s, open, { name, detail, size: askedSize });
    return done(open.id, settled.words, askedSize && askedSize !== open.size ? ` It is a ${open.size}, not a ${askedSize}.` : '');
  }
  if (open) return done(open.id, { dropped: [] });
  if (isBareKind(name)) return refuse(s, 'place', name, 'it needs a name of its own');

  // An earlier chapter's place is still where it was.
  const before = withOffers(await dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND chapter_id != ? AND LOWER(name) IN (?, ?) ORDER BY id DESC LIMIT 1', [s.campaignId, s.chapter.id, bareName(name), `the ${bareName(name)}`]));
  if (before) {
    if (await dbGet('SELECT 1 AS ok FROM chapter_places WHERE campaign_id = ? AND location_id = ? AND destroyed = 1 LIMIT 1', [s.campaignId, before.location_id])) return refuse(s, 'place', name, 'it was destroyed, and is gone', `${before.name} no longer stands.`);
    const id = await copyPlace(exec, before, { chapterId: s.chapter.id, origin: 'returned' });
    await note(s, { kind: 'place', name: before.name, rowId: id, outcome: 'returned' });
    return done(id, { dropped: [] });
  }
  if (await dbGet('SELECT 1 AS ok FROM chapter_people WHERE campaign_id = ? AND LOWER(name) = LOWER(?) LIMIT 1', [s.campaignId, name])) return refuse(s, 'place', name, 'that is the name of a person on record');

  // New. Is it the DM's, and could it always have been there?
  const notSo = `There is no such place as ${name}.`;
  // engine-gaps: an inn or a shop the engine rolled for this place is there, whoever speaks of it first.
  const about = parsed.Near ? s.places.find((p) => same(p.name, parsed.Near)) : s.here;
  const rolled = ['inn', 'shop'].includes(kind) && !!outerPlace(about, s.places)?.offers?.[kind];
  if (await playersWord(s, 'place', { name, placeKind: rolled ? null : kind })) return refuse(s, 'place', name, 'only the player said it was there', notSo);
  if (isVillain(name)) return refuse(s, 'place', name, 'it would be a new main enemy\'s', notSo);
  const near = parsed.Near ? s.places.find((p) => same(p.name, parsed.Near)) : s.here;
  if (parsed.Near && !near) return refuse(s, 'place', name, `"${cleanName(parsed.Near)}", which it is said to be near, is not on record`);
  const at = near || s.places[0];
  const where = kind === 'settlement' ? 'away' : parsed.Where || (rankOf(at) !== 'site' ? 'in' : 'road');
  const ground = await groundNow(s.chapter);
  if (s.atNeed && !ground.need) return refuse(s, 'place', name, 'nothing new is to be found at the moment it is needed', notSo);
  const defining = !at.settled || definingIn(s.context, at.id);
  const size = kind === 'settlement' ? (SETTLEMENTS.includes(askedSize) ? askedSize : 'village') : siteSize({ size: askedSize, name, detail, kind });
  if (kind !== 'settlement') {
    const jarring = judgeSite({ kind, size }, { at, where, defining });
    if (jarring) return refuse(s, 'place', name, jarring, notSo);
  } else if (size === 'city' && s.atNeed) return refuse(s, 'place', name, 'a city would have been heard of before it was needed', notSo);

  const city = size === 'city';
  const words = ordinaryWords(detail, { grand: city || size === 'major', secret: s.secret });
  const inside = where === 'in';
  const hours = inside ? 1 : where === 'beside' ? 1 : where === 'road' ? Math.min(6, ground.hours) : city ? Math.max(CITY_MIN_HOURS, ground.hours) : ground.hours;
  const offers = rollOffers({ kind, size, level: s.level, atNeed: s.atNeed, within: inside || where === 'beside' });
  const type = typeOf(kind, size);
  const description = words.text || `A ${kind === 'settlement' ? size : type}.`;
  const { region } = await dbGet('SELECT region FROM campaigns WHERE id = ?', [s.campaignId]);
  const locationId = await insertLocationRow(exec, s.campaignId, { name, description, type, region, population_size: kind === 'settlement' ? size : null });
  await dbRun("UPDATE locations SET discovery_status = 'rumored', parent_location_id = ?, connected_locations = ? WHERE id = ?",
    [inside ? at.location_id : null, JSON.stringify([{ location_id: Number(at.location_id), travel_time_hours: hours }]), locationId]);
  const id = Number((await dbRun(`INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description, origin, size, settled, named, near_place_id, inside, road_hours, offers_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'play', ?, ?, 1, ?, ?, ?, ?)`,
  [s.campaignId, s.chapter.id, locationId, `play-${locationId}`, name, type, description, size, words.text ? 1 : 0, at.id, inside ? 1 : 0, hours, JSON.stringify(offers)])).lastInsertRowid);
  await seedFact(exec, { campaignId: s.campaignId, chapterId: s.chapter.id, on: 'place', id, name, audience: 'public', text: description });
  // The next one lies wherever the dice say then.
  if (!inside) await dbRun('UPDATE campaign_chapters SET new_ground_json = NULL WHERE id = ?', [s.chapter.id]);
  markFirstTold(context, id);
  await note(s, { kind: 'place', name, rowId: id, outcome: 'recorded', detail: { kind, size, near: at.name, where, hours, offers, dropped: words.dropped } });
  return done(id, words);
}

// ── People ─────────────────────────────────────────────────────────────────

const insertPerson = async (run, { campaignId, chapterId, npcId, name, placeId, role = 'neutral', facts, motivation = null, recruitable = 0, origin }) => Number((await run({
  sql: `INSERT INTO chapter_people (campaign_id, chapter_id, npc_id, slot_id, name, role, place_id, recruitable, public_facts_json, motivation, origin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  args: [campaignId, chapterId, npcId, `play-n${npcId}`, name, role, placeId, recruitable, JSON.stringify(facts), motivation, origin],
})).lastInsertRowid);

/** Somebody the party met, on record from this moment. */
export async function addPerson(parsed, context) {
  const s = await sceneOf(context);
  if (!s) return null;
  const name = cleanName(parsed.Name);
  if (!/\p{L}/u.test(name)) return refuse(s, 'person', name, 'they have no name');
  const trade = cleanName(parsed.Trade);
  const at = parsed.Place ? s.places.find((p) => same(p.name, parsed.Place)) : s.here;
  const known = (npc, extra = '') => ({ type: 'person_met', success: true, person: npc.name, npcId: Number(npc.npc_id), line: null, note: `${npc.name} is on record already, and is the same person.${extra}` });

  // The party's own, whatever the reply calls them.
  if (same(s.pc.name, name)) return refuse(s, 'person', name, 'that is the player\'s own character');
  const friend = await dbGet(`SELECT c.npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND LOWER(n.name) = LOWER(?)`, [s.pc.id, name]);
  if (friend) return known(friend);
  const rows = await dbAll(`SELECT p.*, COALESCE(n.lifecycle_status, 'alive') AS life FROM chapter_people p JOIN npcs n ON n.id = p.npc_id
    WHERE p.campaign_id = ? AND LOWER(p.name) = LOWER(?) ORDER BY (p.chapter_id = ?) DESC, p.id DESC`, [s.campaignId, name, s.chapter.id]);
  if (rows.length) {
    const row = rows[0];
    if (row.life === 'deceased' || (await deadNpcIds(s.campaignId)).includes(Number(row.npc_id))) return refuse(s, 'person', name, 'they are dead on record', `${row.name} is dead.`);
    if (Number(row.chapter_id) === Number(s.chapter.id)) return known(row, trade ? ' What is recorded of them stands.' : '');
    // Somebody from an earlier chapter, met again.
    await insertPerson(exec, { campaignId: s.campaignId, chapterId: s.chapter.id, npcId: Number(row.npc_id), name: row.name, placeId: at?.id ?? null, facts: safeParse(row.public_facts_json, []), motivation: row.motivation, recruitable: row.recruitable, origin: 'returned' });
    if (at) await dbRun('UPDATE npcs SET current_location = ? WHERE id = ?', [at.name, row.npc_id]);
    await note(s, { kind: 'person', name: row.name, rowId: Number(row.npc_id), outcome: 'returned' });
    return known(row);
  }

  if (!at) return refuse(s, 'person', name, parsed.Place ? `"${cleanName(parsed.Place)}" is not a place on record` : 'the party is at no place on record');
  if (s.places.some((p) => same(p.name, name))) return refuse(s, 'person', name, 'that is the name of a place on record');
  const nobody = `There is nobody called ${name} at ${at.name}.`;
  if (await playersWord(s, 'person', { name })) return refuse(s, 'person', name, 'only the player said they were there', nobody);
  if (isVillain(`${name} ${trade}`)) return refuse(s, 'person', name, 'they would be a new main enemy', nobody);
  const detail = String(parsed.Detail || '');
  const defining = !at.settled || definingIn(context, at.id);
  const jarring = judgePerson({ standing: parsed.Standing, trade: `${name} ${trade}`, detail }, { at, defining, atNeed: s.atNeed });
  if (jarring) return refuse(s, 'person', name, jarring, nobody);

  const words = ordinaryWords(detail, { grand: parsed.Standing === 'renowned', secret: s.secret });
  const facts = [`${name}, ${trade || 'one of the people'}, of ${at.name}.`, ...(words.text ? [words.text] : [])];
  const npcId = await insertNpcRow(exec, { name, race: cleanName(parsed.Race) || 'Human', gender: parsed.Gender || null, role: trade || null, location: at.name, relationship_to_party: 'neutral' });
  await insertPerson(exec, { campaignId: s.campaignId, chapterId: s.chapter.id, npcId, name, placeId: at.id, facts, origin: 'play' });
  for (const text of facts) await seedFact(exec, { campaignId: s.campaignId, chapterId: s.chapter.id, on: 'person', id: npcId, name, audience: 'public', text, knowers: [npcId] });
  await note(s, { kind: 'person', name, rowId: npcId, outcome: 'recorded', detail: { trade, standing: parsed.Standing || 'ordinary', at: at.name, dropped: words.dropped } });
  return { type: 'person_met', success: true, person: name, npcId, line: null, note: `${name}${trade ? `, ${trade},` : ''} is on record, at ${at.name}.${leftOut(words.dropped)}` };
}

registerHandler('PLACE_ADDED', addPlace);
registerHandler('PERSON_MET', addPerson);

/** Only the lines that write the world down: all that acts in a scene the engine has settled. */
export const worldMarkersIn = (text) => (String(text || '').match(/\[(?:PLACE_ADDED|PERSON_MET)\b[^\]]*\]/gi) || []).join('\n');

// ── Built and rebuilt chapters ─────────────────────────────────────────────

/**
 * A place the adventure's own text speaks of and says no more about. On record from
 * the start, with what the engine lets it offer; its name and what it is known for are open.
 */
export async function seedMentioned(run, { campaignId, chapterId, characterId, region, place, nearRowId, nearLocationId }) {
  const level = Number((await run({ sql: 'SELECT level FROM characters WHERE id = ?', args: [characterId] })).rows[0]?.level) || 1;
  const locationId = await insertLocationRow(run, campaignId, { name: place.name, description: place.description, type: place.size, region, population_size: place.size });
  await run({ sql: "UPDATE locations SET discovery_status = 'rumored', connected_locations = ? WHERE id = ?", args: [JSON.stringify([{ location_id: nearLocationId, travel_time_hours: place.hours }]), locationId] });
  const id = Number((await run({
    sql: `INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description, origin, size, settled, named, near_place_id, inside, road_hours, offers_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'mentioned', ?, 0, 0, ?, 0, ?, ?)`,
    args: [campaignId, chapterId, locationId, `mentioned-${locationId}`, place.name, place.size, place.description, place.size, nearRowId, place.hours, JSON.stringify(rollOffers({ kind: 'settlement', size: place.size, level }))],
  })).lastInsertRowid);
  await seedFact(run, { campaignId, chapterId, on: 'place', id, name: place.name, audience: 'public', text: place.description });
  return id;
}

/**
 * What play added goes on into the next chapter: the places, the people, and the
 * places of an earlier chapter those people are found at. Inside the build's transaction.
 */
export async function carryAdditions(run, { campaignId, fromChapterId, toChapterId, companyIds = [], deadIds = [] }) {
  const all = async (sql, args) => (await run({ sql, args })).rows;
  const old = await all('SELECT * FROM chapter_places WHERE chapter_id = ? ORDER BY id', [fromChapterId]);
  const gone = new Set((await all('SELECT location_id FROM chapter_places WHERE campaign_id = ? AND destroyed = 1', [campaignId])).map((p) => Number(p.location_id)));
  const there = new Set((await all('SELECT npc_id FROM chapter_people WHERE chapter_id = ?', [toChapterId])).map((p) => Number(p.npc_id)));
  const people = (await all("SELECT * FROM chapter_people WHERE chapter_id = ? AND origin IS NOT NULL ORDER BY id", [fromChapterId]))
    .filter((p) => !there.has(Number(p.npc_id)) && !companyIds.includes(Number(p.npc_id)) && !deadIds.includes(Number(p.npc_id)));
  const homes = new Set(people.map((p) => Number(p.place_id)));
  const ids = new Map();
  for (const p of await all('SELECT id, location_id FROM chapter_places WHERE chapter_id = ?', [toChapterId])) {
    for (const o of old) if (Number(o.location_id) === Number(p.location_id)) ids.set(Number(o.id), Number(p.id));
  }
  for (const p of old) {
    const id = Number(p.id);
    if (ids.has(id) || gone.has(Number(p.location_id)) || !(['play', 'mentioned'].includes(p.origin) || homes.has(id))) continue;
    ids.set(id, await copyPlace(run, p, { chapterId: toChapterId, origin: p.origin || 'returned', nearId: ids.get(Number(p.near_place_id)) ?? null }));
  }
  for (const p of people) {
    await insertPerson(run, { campaignId, chapterId: toChapterId, npcId: Number(p.npc_id), name: p.name, placeId: ids.get(Number(p.place_id)) ?? null, role: p.role, facts: safeParse(p.public_facts_json, []), motivation: p.motivation, recruitable: p.recruitable, origin: p.origin });
    if (p.fled) await run({ sql: 'UPDATE chapter_people SET fled = 1 WHERE chapter_id = ? AND npc_id = ?', args: [toChapterId, p.npc_id] });
  }
}

/** What play added, as plain lines for a chapter build: newest first, so the latest survive the cap. */
export async function additionLines(campaignId, chapterId, deadIds = []) {
  const places = await placesOf(chapterId);
  const people = await dbAll("SELECT * FROM chapter_people WHERE chapter_id = ? AND origin IS NOT NULL ORDER BY id DESC", [chapterId]);
  return [
    ...places.filter((p) => added(p) && p.named && !p.destroyed).reverse().map((p) => {
      const near = places.find((x) => x.id === Number(p.near_place_id));
      return `${p.name} (${p.type}) already stands${near ? ` ${p.inside ? 'in' : `${farWords(p.road_hours)} from`} ${near.name}` : ' in this region'}: ${p.description}`;
    }),
    ...people.filter((p) => !deadIds.includes(Number(p.npc_id))).map((p) => safeParse(p.public_facts_json, []).join(' ')),
  ].slice(0, MAX_BUILD_LINES);
}

export default { addPlace, addPerson, worldAdditions };

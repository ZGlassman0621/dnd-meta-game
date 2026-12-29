/**
 * People who live in the world, and may be met (docs/pm/seeded-people, Zach 2026-12-29).
 *
 * Who they are is data (server/data/seededPeople.js). Here is their life: how old they are in a year, whether
 * they are still alive, where they may be crossed, and what they are when somebody asks them along.
 *
 *   The year    a person is as written in their own year, and older after it. Nobody is met before it, nor after
 *               the year their life ends (rolled once, when the world is seeded).
 *   Meeting     each chapter, as it is built, throws one die: TURNS_UP in 100 that one of those living in the
 *               campaign's region at that time is staying at a settlement of the chapter. Nothing says so to the
 *               player, no story needs them, and most campaigns pass most of them by.
 *   After that  they are a chapter person like any the DM brought in: the same record, the same asking and the
 *               same chart, the same death. One `npcs` row for the whole world, so whoever died has died.
 *   Hidden      what they keep back is dealt by the system and never comes from a book. It opens no story thread:
 *               a chapter may not depend on somebody nobody has to meet (campaignThreadService.syncThreads).
 *
 * Somebody whose subclass the game does not have, and who has no stand-in, lives in the world and WAITS: they
 * are not seated until it is in the registry, and then they are, with no change here.
 */
import { dbAll, dbGet } from '../database.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { DEALT_AGENDAS, seededPerson } from '../data/seededPeople.js';
import { REALMS_CITIES, placeOnceNamed } from '../../client/src/data/realmsPlaces.js';
import { maskFor } from './campaignBuilder/masks.js';
import { dealKey } from './campaignBuilder/secretKeys.js';
import { createRoller } from './campaignBuilder/seededRoller.js';
import { rankOf } from './campaignBuilder/worldRules.js';
import { insertNpcRow } from './campaignImportService.js';
import { seedFact } from './campaignKnowledgeService.js';
import { TOGETHER } from './companyRecordService.js';
import { getSubclass } from './subclassService.js';

/** Chances in 100, a chapter, that one of those living hereabouts is staying nearby. Builder's number. */
export const TURNS_UP = 20;
/** Everybody here is level 3 in their own year, as written. */
export const AS_WRITTEN = 3;
/** The share of their kind's years after which age tells on them: one level less. Builder's number. */
const OLD_AT = 0.75;

// ── Their life, by the year. Pure. ─────────────────────────────────────────

export const ageIn = (person, year) => year - (person.from - person.age);
/** The subclass they have in the game: the book's own where it is built, else the stand-in, else null. */
export function wayOf(person) {
  return [person.subclass, person.standIn].find((name) => name && getSubclass(person.className, name)) || null;
}
/** In the world, and not to be met yet: the game does not have their subclass. */
export const waits = (person) => !wayOf(person);

/** Region ids a campaign's own words name: a region, or the regions of a city. */
export function regionsOf(text) {
  const region = placeOnceNamed(text, 'region') || placeOnceNamed(String(text || '').replace(/^the\s+/i, ''), 'region');
  if (region) return [region.id];
  const city = placeOnceNamed(text, 'city');
  return city ? REALMS_CITIES.find((c) => c.id === city.id)?.regions || [] : [];
}

/**
 * Their level when they join. The shape of the heir axes (age against fighting): they trained and have fought, so
 * they stand at the ordinary joining level; past three quarters of their years, one under it. Never under level 3,
 * which is what they are as written, nor under what they had already become beside somebody else.
 */
export function levelJoining(person, { age, usual, before = 0 }) {
  const old = age >= person.span * OLD_AT ? 1 : 0;
  return Math.max(AS_WRITTEN, usual - old, Number(before) || 0);
}

// ── Who is hereabouts ──────────────────────────────────────────────────────

/** Their row in `npcs`, only while it is truly theirs: rows of play may have been emptied since. */
const LIVES = `SELECT s.*, n.id AS own_npc, COALESCE(n.lifecycle_status, 'alive') AS life
  FROM seeded_people s LEFT JOIN npcs n ON n.id = s.npc_id AND n.name = s.name`;

/** Who could be crossed in this region this year: [{ person, row }]. */
export async function livingIn(run, { year, region }) {
  const regions = regionsOf(region);
  if (!Number.isInteger(year) || !regions.length) return [];
  const rows = (await run({ sql: LIVES, args: [] })).rows;
  const taken = new Set((await run({ sql: `SELECT npc_id FROM companions WHERE status IN (${TOGETHER.map(() => '?').join(', ')})`, args: TOGETHER })).rows.map((r) => Number(r.npc_id)));
  return rows.map((row) => ({ person: seededPerson(row.key), row })).filter(({ person, row }) => person && !waits(person)
    && year >= person.from && year <= Number(row.dies_year) && [person.home, ...person.roams].some((id) => regions.includes(id))
    && row.life === 'alive' && !(row.own_npc && taken.has(Number(row.own_npc))));
}

// ── Crossing a campaign ────────────────────────────────────────────────────

/**
 * As a chapter is written, inside its transaction: perhaps somebody is staying nearby. `seed` settles it, so the
 * same build gives the same answer. Returns their name for the caller's tests, or null; nothing is shown of it.
 */
export async function seatSomebody(run, { campaignId, chapterId, number, year, region, seed }) {
  if (!FEATURE_FLAGS.SEEDED_PEOPLE) return null;
  const roller = createRoller(`${seed}|seeded-people|${number}`);
  if (roller.die('turns up', 100) > TURNS_UP) return null;
  const all = async (sql, args) => (await run({ sql, args })).rows;
  const names = new Set((await all(`SELECT LOWER(name) AS name FROM chapter_people WHERE campaign_id = ? UNION SELECT LOWER(name) FROM characters WHERE campaign_id = ?`, [campaignId, campaignId])).map((r) => r.name));
  const could = (await livingIn(run, { year, region })).filter(({ person }) => !names.has(person.name.toLowerCase()));
  const towns = (await all('SELECT * FROM chapter_places WHERE chapter_id = ? AND destroyed = 0 AND inside = 0 ORDER BY id', [chapterId])).filter((p) => rankOf(p) !== 'site');
  if (!could.length || !towns.length) return null;
  const { person, row } = roller.pick('who', could);
  const town = roller.pick('where', towns);
  const age = String(ageIn(person, year));

  let npcId = row.own_npc ? Number(row.own_npc) : null;
  if (npcId) await run({ sql: 'UPDATE npcs SET age = ?, current_location = ? WHERE id = ?', args: [age, town.name, npcId] });
  else {
    npcId = await insertNpcRow(run, { name: person.name, race: person.species, gender: person.gender, age, role: person.trade, personality_trait_1: person.nature[0], personality_trait_2: person.nature[1], location: town.name, relationship_to_party: 'neutral' });
    await run({ sql: "UPDATE npcs SET ability_scores = ?, complexity_tier = ?, agenda_status = 'hidden' WHERE id = ?", args: [JSON.stringify(person.scores), row.agenda_tier, npcId] });
    await run({ sql: 'UPDATE seeded_people SET npc_id = ? WHERE key = ?', args: [npcId, person.key] });
  }

  const people = /^[AEIOU]/.test(person.species) ? `an ${person.species.toLowerCase()}` : `a ${person.species.toLowerCase()}`;
  const seen = [`${person.name}, ${people}, ${person.trade}, is staying here for now.`, `${person.look}${person.pet ? ` ${person.pet.name}, ${person.pet.looks}, is never far away.` : ''}`];
  const slot = `play-n${npcId}`;
  await run({
    sql: `INSERT INTO chapter_people (campaign_id, chapter_id, npc_id, slot_id, name, role, place_id, recruitable, public_facts_json, motivation, origin) VALUES (?, ?, ?, ?, ?, 'neutral', ?, 0, ?, ?, 'seeded')`,
    args: [campaignId, chapterId, npcId, slot, person.name, Number(town.id), JSON.stringify(seen), person.want],
  });
  const me = { campaignId, chapterId, on: 'person', id: npcId, name: person.name };
  for (const text of seen) await seedFact(run, { ...me, audience: 'public', text, knowers: [npcId] });
  for (const text of person.life) await seedFact(run, { ...me, audience: 'flagged', text, knowers: [npcId] });
  await seedFact(run, { ...me, kind: 'motivation', audience: 'flagged', text: `${person.name} wants ${person.want}.`, knowers: [npcId] });
  await hide(run, { me, slot, roller, agenda: DEALT_AGENDAS.find((a) => a.key === row.agenda_key), chapterId, townId: Number(town.id) });
  return person.name;
}

/** What they keep back, locked like any other secret: its mask, its key, and for a grave one a trace to be found. */
async function hide(run, { me, slot, roller, agenda, chapterId, townId }) {
  if (!agenda) return;
  const { behavior } = maskFor(agenda.text, { seed: roller.die('manner', 4) });
  const key = dealKey({ role: 'neutral', tier: agenda.tier, roller, at: (what) => `seeded|${what}` });
  const elsewhere = (await run({ sql: 'SELECT id FROM chapter_places WHERE chapter_id = ? AND destroyed = 0 AND id != ? AND origin IS NULL ORDER BY id', args: [chapterId, townId] })).rows;
  const trace = agenda.tier === 'significant' && elsewhere.length ? JSON.stringify({ kind: 'place', place: Number(roller.pick('trace', elsewhere).id), dc: 15 }) : null;
  const { lockSecret } = await import('./campaignBuildService.js');
  const secretId = await lockSecret(run, {
    campaignId: me.campaignId, chapterId, slotId: slot, tier: agenda.tier, secret: { text: agenda.text }, mask: { topic: agenda.topic, behavior }, npcId: me.id,
    evidence: trace, deathbed: roller.die('deathbed', 2) === 1, key,
  });
  await seedFact(run, { ...me, secretId, kind: 'mask', audience: 'flagged', text: `Avoids the subject of ${agenda.topic}. ${behavior}`, knowers: [me.id] });
  await seedFact(run, { ...me, secretId, kind: 'secret', audience: 'locked', knowers: [me.id] });
}

// ── Joining somebody ───────────────────────────────────────────────────────

/** Which of them this npc is, or null for anybody else. */
export async function whoIs(npcId) {
  const row = await dbGet('SELECT s.key FROM seeded_people s JOIN npcs n ON n.id = s.npc_id AND n.name = s.name WHERE n.id = ?', [npcId]);
  return row ? seededPerson(row.key) : null;
}

/** What they come as when they join: their own class, way, skills, gear and level. Null for anybody else. */
export async function joinsAs(npcId, usualLevel) {
  const person = await whoIs(npcId);
  if (!person || waits(person)) return null;
  const { lookupSpell } = await import('../data/spellCatalog.js');
  const n = await dbGet('SELECT age FROM npcs WHERE id = ?', [npcId]);
  const before = await dbGet('SELECT MAX(companion_level) AS level FROM companions WHERE npc_id = ?', [npcId]);
  const known = (names) => names.filter((name) => lookupSpell(name));
  const counted = person.pack.reduce((m, name) => m.set(name, (m.get(name) || 0) + 1), new Map());
  return {
    className: person.className, subclass: wayOf(person), skills: person.skills, want: person.want,
    level: levelJoining(person, { age: Number(n?.age) || person.age, usual: usualLevel, before: before?.level }),
    equipment: Object.fromEntries(Object.entries(person.gear).map(([slot, name]) => [slot, { name }])),
    inventory: [...counted].map(([name, quantity]) => ({ name, quantity })),
    cantrips: known(person.cantrips), spells: known(person.spells),
  };
}

/** The animal bound to a companion, or null: { name, kind: 'beast' | 'drake', ... }. */
export async function petOf(companionId) {
  const c = await dbGet('SELECT npc_id FROM companions WHERE id = ?', [companionId]);
  return (c && (await whoIs(c.npc_id))?.pet) || null;
}

/** For the DM, while such a pair travels with the player: the animal is somebody, and how it comes into a fight. */
export async function petLines(characterId, { voices = null } = {}) {
  const rows = await dbAll(`SELECT c.id, c.npc_id, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'active' ORDER BY c.id`, [characterId]);
  const out = [];
  for (const c of rows.filter((r) => !voices?.length || voices.map(Number).includes(Number(r.npc_id)))) {
    const pet = (await whoIs(c.npc_id))?.pet;
    if (!pet) continue;
    const creature = pet.kind === 'drake' ? `drake, ${pet.essence}` : pet.form;
    out.push(`${pet.name}, ${pet.looks}, is bound to ${c.name} and goes where they go: play ${pet.name} as somebody, with moods and habits, who does not speak. In a fight: [SUMMON: Summoner="${c.name}" Creature="${creature}" Kind="pet" Name="${pet.name}"]; the engine has the numbers.`);
  }
  return out;
}

export default { livingIn, seatSomebody, whoIs, joinsAs, petOf, petLines };

/**
 * Campaign build: an outline becomes rows, all of them or none of them
 * (docs/pm/campaign-play-slice, 2026-11-29).
 *
 *   roll the skeleton → fill every slot from templates → lay the outline's facts
 *   over them → validate every piece → compile exits to engine predicates →
 *   seed everything and flip the campaign to 'ready' in ONE transaction.
 *
 * No model is called. The campaign reads 'building' while this runs and 'failed'
 * (with the reason) if anything goes wrong; only 'ready' opens Play.
 *
 * Secrets go to campaign_secrets and nowhere else. An NPC row carries no motive
 * and no secret; a person's public facts are the ones flagged as known to the
 * player character and due by this chapter.
 */
import db, { dbGet, dbRun } from '../database.js';
import { rollCampaignSkeleton } from './campaignBuilder/skeleton.js';
import { templateChapterPieces } from './campaignBuilder/templates.js';
import { engineFlags, validateChapter, validateSkeleton } from './campaignBuilder/validators.js';
import { EXIT_KINDS } from './campaignBuilder/slotFormats.js';
import { lootItem } from './campaignBuilder/catalogs.js';
import { insertLocationRow, insertNpcRow, insertQuestRow } from './campaignImportService.js';
import { CAMPAIGN_OUTLINES } from '../data/campaignOutlines/brewery.js';
import { getClock } from './scheduleService.js';

/** A build refused for a named reason. */
export class BuildError extends Error {
  constructor(code, message) {
    super(`${code}: ${message}`);
    this.code = code;
  }
}

const PC = 'pc';
const building = new Set();

/** A chapter exit as a predicate the engine evaluates. Throws a named BuildError when it cannot be one. */
export function compileExit(exit, chapter, quests = []) {
  const kind = exit?.kind;
  if (/refus/i.test(String(kind)) || /refus/i.test(String(exit?.state))) {
    throw new BuildError('exit_is_refusal', 'refusing is not a way out of a chapter');
  }
  const rule = Object.hasOwn(EXIT_KINDS, String(kind)) ? EXIT_KINDS[kind] : null;
  if (!rule) throw new BuildError('exit_not_compilable', `"${kind}" is not something the engine tracks`);
  const ref = exit[rule.ref];
  const known = {
    questId: () => chapter.quests.some((q) => q.id === ref),
    placeId: () => chapter.places.some((p) => p.id === ref),
    personId: () => chapter.people.some((p) => p.id === ref),
    item: () => !!lootItem(ref),
    flag: () => engineFlags(chapter, quests).includes(ref),
  }[rule.ref]();
  if (!known) throw new BuildError('exit_not_compilable', `${kind} names "${ref}", which the engine does not track`);
  if (rule.states && !rule.states.includes(exit.state)) {
    throw new BuildError('exit_not_compilable', `${kind} cannot wait for "${exit.state}"`);
  }
  return { kind, ref, ...(rule.states ? { state: exit.state } : {}) };
}

/** Lay an outline's facts over one chapter's template pieces (names become slot ids). */
function applyFacts(pieces, chapter, facts, startPlace) {
  if (!facts) return { people: {}, places: {} };
  const nameOf = (slot) => chapter.names.find((n) => n.id === slot.nameId).name;
  const placeId = (name) => {
    const slot = chapter.places.find((p) => nameOf(p) === name);
    if (!slot) throw new BuildError('outline_place_unknown', `"${name}" is not a place in this chapter`);
    return slot.id;
  };
  const swapPlace = ({ place, ...rest }) => (place ? { ...rest, placeId: placeId(place) } : rest);
  const extras = { people: {}, places: {} };

  for (const slot of chapter.places) {
    const fixed = facts.places?.[nameOf(slot)];
    if (!fixed) continue;
    const { aliases, dangers = [], ...fields } = fixed;
    const piece = pieces.places.find((p) => p.slotId === slot.id);
    delete piece.defeatOutcomes;
    Object.assign(piece, fields, { dangers });
    if (dangers.length) piece.defeatOutcomes = fields.defeatOutcomes || ['death', 'driven_off'];
    extras.places[slot.id] = { aliases: aliases || {} };
  }
  for (const slot of chapter.people) {
    const fixed = facts.people?.[nameOf(slot)];
    const piece = pieces.people.find((p) => p.slotId === slot.id);
    // Rolled people wait where the chapter starts, not in a monster room.
    if (startPlace) piece.placeId = placeId(startPlace);
    if (!fixed) continue;
    if (fixed.place) piece.placeId = placeId(fixed.place);
    piece.facts = (fixed.publicFacts || []).map((text) => ({ text, knowledgeFlags: [{ id: PC, knows: 1 }], earliestChapter: chapter.number }));
    extras.people[slot.id] = { race: fixed.race, occupation: fixed.occupation };
  }
  for (const slot of chapter.quests) {
    const fixed = slot.kind === 'main' ? facts.quests?.main : null;
    if (!fixed) continue;
    const piece = pieces.quests.find((q) => q.slotId === slot.id);
    const { place, goldEach, resolution, objectives, ...fields } = fixed;
    Object.assign(piece, fields);
    if (place) piece.placeId = placeId(place);
    if (goldEach !== undefined) piece.reward.goldEach = goldEach;
    if (resolution) piece.resolution = resolution.map(swapPlace);
    if (objectives) piece.objectives = objectives.map(swapPlace);
  }
  // A template side quest's way to resolve follows what its place really holds.
  for (const piece of pieces.quests) {
    if (chapter.quests.find((q) => q.id === piece.slotId).kind === 'main' && facts.quests?.main) continue;
    const at = pieces.places.find((p) => p.slotId === piece.placeId);
    piece.resolution = [{ kind: at.dangers.length ? 'place_cleared' : 'at_place', placeId: at.slotId }];
    if (piece.defeatOutcomes && at.defeatOutcomes) piece.defeatOutcomes = [...at.defeatOutcomes];
  }
  if (facts.chapter) {
    const { clock, ...fields } = facts.chapter;
    Object.assign(pieces.chapter, fields);
    if (clock) Object.assign(pieces.chapter.clock, clock);
  }
  return extras;
}

/** Roll, fill, validate and compile: everything short of the database. */
export function prepareCampaign({ outline, year, region, seed, partySize = 1, usedNames = [] }) {
  const campaign = { levelRange: outline.levelRange, year, region };
  const skeleton = rollCampaignSkeleton({ ...campaign, seed, partySize, outline: outline.outline || {}, usedNames });
  const whole = validateSkeleton(skeleton, campaign);
  if (!whole.pass) throw new BuildError('skeleton_invalid', whole.failures.map((f) => f.code).join(', '));
  return skeleton.chapters.map((chapter) => {
    const ctx = { skeleton, chapter: chapter.number, campaign };
    const pieces = templateChapterPieces(ctx);
    const extras = applyFacts(pieces, chapter, outline.facts?.[chapter.number], outline.startPlace);
    // An outline may set the exit outright; an exit the engine cannot check is refused by name.
    if (outline.exits?.[chapter.number]) pieces.chapter.exit = outline.exits[chapter.number];
    const exit = compileExit(pieces.chapter.exit, chapter, pieces.quests);
    const gate = validateChapter(pieces.chapter, ctx, pieces);
    if (!gate.pass) throw new BuildError('chapter_invalid', gate.failures.map((f) => `${f.code} at ${f.slotId ?? ''} ${f.path}`).join('; '));
    return { chapter, pieces, extras, exit };
  });
}

/** A fact the player character knows, due by this chapter. */
const publicFacts = (person, number) => person.facts
  .filter((f) => f.earliestChapter <= number && f.knowledgeFlags.some((k) => k.id === PC && k.knows === 1))
  .map((f) => f.text);

async function seedChapter(exec, { campaignId, characterId, region, prepared, first, startPlace }) {
  const { chapter, pieces, extras, exit } = prepared;
  const nameOf = (slot) => chapter.names.find((n) => n.id === slot.nameId).name;
  const insert = async (sql, args) => Number((await exec({ sql, args })).lastInsertRowid);
  const steps = pieces.chapter.clock.steps;

  const chapterId = await insert(
    `INSERT INTO campaign_chapters (campaign_id, character_id, number, slot_id, title, summary, level_min, level_max,
       status, exit_json, situation, consequence_exit, clock_steps_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?)`,
    [campaignId, characterId, chapter.number, chapter.id, pieces.chapter.title, pieces.chapter.summary,
      chapter.levelBand.min, chapter.levelBand.max, first ? 'current' : 'upcoming',
      pieces.chapter.clock.situation, pieces.chapter.clock.consequenceExit, JSON.stringify(steps)]);

  const placeIds = {};
  for (const slot of chapter.places) {
    const piece = pieces.places.find((p) => p.slotId === slot.id);
    const name = nameOf(slot);
    const locationId = await insertLocationRow(exec, campaignId, {
      name, description: piece.description, type: piece.type, region, tags: piece.features,
    });
    placeIds[slot.id] = await insert(
      `INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description, features_json,
         dangers_json, aliases_json, defeat_outcomes_json, flee_after_kills)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [campaignId, chapterId, locationId, slot.id, name, piece.type, piece.description, JSON.stringify(piece.features),
        JSON.stringify(piece.dangers.map((d) => ({ ...d, wave: d.wave ?? 1 }))), JSON.stringify(extras.places[slot.id]?.aliases || {}),
        JSON.stringify(piece.defeatOutcomes || []), piece.fleeAfterKills ?? null]);
  }

  const personIds = {};
  const npcIds = {};
  for (const slot of chapter.people) {
    const piece = pieces.people.find((p) => p.slotId === slot.id);
    const extra = extras.people[slot.id] || {};
    const place = chapter.places.find((p) => p.id === piece.placeId);
    const npcId = await insertNpcRow(exec, {
      name: nameOf(slot), race: extra.race || slot.species || null, gender: slot.gender || null,
      role: extra.occupation || slot.role, location: nameOf(place), relationship_to_party: slot.role,
    });
    await exec({ sql: "UPDATE npcs SET complexity_tier = ?, agenda_status = 'hidden' WHERE id = ?", args: [slot.agendaTier, npcId] });
    npcIds[slot.id] = npcId;
    personIds[slot.id] = await insert(
      `INSERT INTO chapter_people (campaign_id, chapter_id, npc_id, slot_id, name, role, place_id, stat_block, recruitable, public_facts_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [campaignId, chapterId, npcId, slot.id, nameOf(slot), slot.role, placeIds[piece.placeId], piece.statBlock || null,
        slot.recruitable ? 1 : 0, JSON.stringify(publicFacts(piece, chapter.number))]);
    if (piece.secret) {
      await exec({
        sql: 'INSERT INTO campaign_secrets (campaign_id, chapter_id, person_slot_id, tier, payload_json) VALUES (?, ?, ?, ?, ?)',
        args: [campaignId, chapterId, slot.id, slot.agendaTier, JSON.stringify({ secret: piece.secret, motivation: piece.motivation })],
      });
    }
  }

  const questIds = {};
  for (const slot of chapter.quests) {
    const piece = pieces.quests.find((q) => q.slotId === slot.id);
    const questId = await insertQuestRow(exec, {
      campaignId, characterId, type: slot.kind, title: piece.title, premise: piece.beginning, description: piece.middle,
      status: 'offered', priority: slot.kind === 'main' ? 'critical' : 'normal',
    });
    const rowId = await insert(
      `INSERT INTO chapter_quests (campaign_id, chapter_id, quest_id, slot_id, kind, title, beginning, middle, ending, refusable,
         refusal_branch, giver_person_id, place_id, resolution_json, objectives_json, defeat_outcomes_json, reward_tier,
         reward_items_json, reward_gold_each)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [campaignId, chapterId, questId, slot.id, slot.kind, piece.title, piece.beginning, piece.middle, piece.end,
        slot.refusable ? 1 : 0, piece.refusalBranch || null, personIds[piece.giverId], placeIds[piece.placeId],
        JSON.stringify(piece.resolution.map((r) => ({
          kind: r.kind,
          ...(r.placeId ? { place: placeIds[r.placeId] } : {}),
          ...(r.personId ? { person: personIds[r.personId] } : {}),
          ...(r.item ? { item: r.item } : {}),
          ...(r.objectiveId ? { objective: r.objectiveId } : {}),
        }))),
        JSON.stringify((piece.objectives || []).map((o) => ({
          ...o, place: placeIds[o.placeId], person: o.personId ? personIds[o.personId] : null, state: 'open',
        }))),
        JSON.stringify(piece.defeatOutcomes || []), piece.reward.tier, JSON.stringify(piece.reward.items || []), piece.reward.goldEach || 0]);
    questIds[slot.id] = rowId;
    for (const a of piece.approaches) {
      await exec({
        sql: 'INSERT INTO quest_approaches (chapter_quest_id, slot_id, description, status) VALUES (?, ?, ?, ?)',
        args: [rowId, a.id, a.description, a.status || 'open'],
      });
    }
  }

  // The exit's slot ids become row ids; flags become the row-id form the engine sets.
  const row = { quest_state: questIds, place_reached: placeIds, person_state: personIds }[exit.kind];
  const ref = row ? row[exit.ref]
    : exit.kind === 'flag_set' && exit.ref.startsWith('cleared:') ? `cleared:${placeIds[exit.ref.slice('cleared:'.length)]}`
      : exit.ref;
  const start = chapter.places.find((p) => nameOf(p) === startPlace) || chapter.places[0];
  await exec({
    sql: 'UPDATE campaign_chapters SET exit_json = ?, current_place_id = ? WHERE id = ?',
    args: [JSON.stringify({ ...exit, ref }), placeIds[start.id], chapterId],
  });
  if (first) await exec({ sql: 'UPDATE chapter_places SET entered = 1 WHERE id = ?', args: [placeIds[start.id]] });
  return { chapterId, startName: nameOf(start) };
}

/**
 * Build a campaign that already exists as a row. Throws BuildError on a refusal
 * and records any failure on the campaign.
 */
export async function buildCampaign({ campaignId, characterId, outlineKey = null, outline = null, year = null, region = null, seed = null }) {
  const plan = outline || CAMPAIGN_OUTLINES[outlineKey];
  if (!plan) throw new BuildError('outline_unknown', `"${outlineKey}" is not a built-in campaign`);
  const campaign = await dbGet('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  if (!campaign) throw new BuildError('campaign_missing', 'no such campaign');
  if (campaign.campaign_plan) throw new BuildError('campaign_has_plan', 'this campaign already has a written plan');
  if (campaign.build_state === 'ready') throw new BuildError('already_built', 'this campaign is already built');
  const character = await dbGet('SELECT id, campaign_id FROM characters WHERE id = ?', [characterId]);
  if (!character) throw new BuildError('character_missing', 'no such character');
  if (Number(character.campaign_id) !== Number(campaignId)) throw new BuildError('character_not_in_campaign', 'the character has to join the campaign first');
  if (building.has(Number(campaignId))) throw new BuildError('already_building', 'this campaign is being built right now');

  building.add(Number(campaignId));
  try {
    // One year source: the campaign record. With no year given it takes the
    // date the world clock already shows.
    const world = await getClock(null);
    const theYear = Number.isInteger(year) ? year : (campaign.year ?? world.year);
    const theRegion = region || campaign.region || campaign.starting_location || campaign.setting;
    const theSeed = String(seed ?? campaign.build_seed ?? `${campaignId}-${Date.now()}`);
    await dbRun("UPDATE campaigns SET build_kind = 'rows', build_state = 'building', build_error = NULL, build_seed = ?, year = ?, region = ? WHERE id = ?",
      [theSeed, theYear, theRegion, campaignId]);
    const companions = await dbGet("SELECT COUNT(*) AS n FROM companions WHERE recruited_by_character_id = ? AND status = 'active'", [characterId]);
    const prepared = prepareCampaign({ outline: plan, year: theYear, region: theRegion, seed: theSeed, partySize: 1 + Number(companions?.n || 0) });

    const tx = await db.transaction('write');
    try {
      const exec = (q) => tx.execute(q);
      let startName = null;
      for (const [i, p] of prepared.entries()) {
        const seeded = await seedChapter(exec, { campaignId, characterId, region: theRegion, prepared: p, first: i === 0, startPlace: plan.startPlace });
        if (i === 0) startName = seeded.startName;
      }
      await exec({ sql: 'DELETE FROM world_clock WHERE campaign_id = ?', args: [campaignId] });
      await exec({
        sql: 'INSERT INTO world_clock (campaign_id, current_day, current_day_of_year, current_year, current_hour) VALUES (?, ?, ?, ?, ?)',
        args: [campaignId, world.day, world.dayOfYear, theYear, world.hour],
      });
      await exec({ sql: 'UPDATE characters SET game_day = ?, game_year = ?, game_hour = ?, current_location = ? WHERE id = ?', args: [world.dayOfYear, theYear, world.hour, startName, characterId] });
      await exec({ sql: "UPDATE campaigns SET build_state = 'ready', starting_location = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", args: [startName, campaignId] });
      await tx.commit();
    } catch (e) {
      await tx.rollback();
      throw e;
    }
    return dbGet('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  } catch (e) {
    await dbRun("UPDATE campaigns SET build_state = 'failed', build_error = ? WHERE id = ?", [String(e.message).slice(0, 500), campaignId]);
    throw e;
  } finally {
    building.delete(Number(campaignId));
  }
}

export default { buildCampaign, prepareCampaign, compileExit, BuildError };

/**
 * Campaign build: an outline becomes rows, all of them or none of them
 * (docs/pm/campaign-play-slice, 2026-11-29).
 *
 *   roll the skeleton → fill every slot from templates → lay the outline's facts
 *   over them → the planner model writes what the outline left open → validate
 *   every piece, shape and sense → compile exits to engine predicates → seed
 *   everything and flip the campaign to 'ready' in ONE transaction.
 *
 * If too much of a chapter falls back to templates, or its main quest does, the
 * whole thing is rolled once more with a new seed; a second time fails the build.
 * A model that cannot be reached fails it too. The campaign reads 'building'
 * while this runs and 'failed' (with the reason) if anything goes wrong; only
 * 'ready' opens Play.
 *
 * Only chapter 1 is written here. The chapters ahead are rolled (a skeleton up to
 * level 20) and kept; each is written when the one before it ends
 * (campaignRollingService.js), with the same machinery.
 *
 * An adventure from the library is the same thing with more fixed: its facts are
 * constraints the planner writes within, never text the DM reads.
 *
 * A secret's payload goes to campaign_secrets and nowhere else, beside its public
 * mask. An NPC row carries no motive and no secret. What else there is to know goes
 * to campaign_facts with a flag for each who knows it: facts the player character is
 * flagged as knowing are public; the rest are their own people's until play gives
 * them away.
 */
import db, { dbGet, dbRun } from '../database.js';
import { rollCampaignSkeleton, splitBands } from './campaignBuilder/skeleton.js';
import { addSpine } from './campaignBuilder/spine.js';
import { settledAt, templateChapterPieces } from './campaignBuilder/templates.js';
import { engineFlags, validateChapter, validateSkeleton } from './campaignBuilder/validators.js';
import { deadAsLiving, senseCheckChapter } from './campaignBuilder/senseChecks.js';
import { EXIT_KINDS } from './campaignBuilder/slotFormats.js';
import { dealReveals, maskFor, templateMask } from './campaignBuilder/masks.js';
import { createRoller } from './campaignBuilder/seededRoller.js';
import { seedFact } from './campaignKnowledgeService.js';
import { seedMentioned } from './worldAdditionService.js';
import { lootItem, monsterByKey } from './campaignBuilder/catalogs.js';
import { insertLocationRow, insertNpcRow, insertQuestRow } from './campaignImportService.js';
import { CAMPAIGN_OUTLINES } from '../data/campaignOutlines/brewery.js';
import { VISION_KEY, visionOutline } from '../data/campaignOutlines/vision.js';
import { getClock } from './scheduleService.js';
import { syncLedger } from './campaignLedgerService.js';
import { openArcs, syncThreads } from './campaignThreadService.js';
import { BREAKER_SHARE, TEMPERATURE, fillChapter, plannerModel } from './campaignFillService.js';
import { contextWindow } from './localModels.js';
import { libraryPlan } from './adventureLibraryService.js';
import { IngestError } from './adventureExtractService.js';
import { withoutSecrets } from './campaignBuilder/outlineFormat.js';
import { startBuild, endBuild, isBuilding } from './buildsInProgress.js';
import { seatSomebody } from './seededPeopleService.js';

/** A build refused for a named reason. */
export class BuildError extends Error {
  constructor(code, message) {
    super(`${code}: ${message}`);
    this.code = code;
  }
}

const PC = 'pc';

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

/**
 * Lay an outline's facts over one chapter's template pieces (names become slot
 * ids). `pinned` says what they fixed, so the planner leaves it alone; a fact that
 * is itself template text fixes nothing.
 */
function applyFacts(pieces, chapter, facts, startPlace) {
  if (!facts) return { people: {}, places: {}, pinned: {}, reveals: {} };
  const nameOf = (slot) => chapter.names.find((n) => n.id === slot.nameId).name;
  const placeId = (name) => {
    const slot = chapter.places.find((p) => nameOf(p) === name);
    if (!slot) throw new BuildError('outline_place_unknown', `"${name}" is not a place in this chapter`);
    return slot.id;
  };
  const personId = (name) => {
    const slot = chapter.people.find((p) => nameOf(p) === name);
    if (!slot) throw new BuildError('outline_person_unknown', `"${name}" is not a person in this chapter`);
    return slot.id;
  };
  const swapNames = ({ place, person, ...rest }) => ({ ...rest, ...(place ? { placeId: placeId(place) } : {}), ...(person ? { personId: personId(person) } : {}) });
  const extras = { people: {}, places: {}, pinned: {}, reveals: {} };
  const pin = (id, ...fields) => { extras.pinned[id] = [...(extras.pinned[id] || []), ...fields]; };
  const written = (fields) => Object.keys(fields).filter((k) => !String(fields[k]).startsWith('[template]'));

  for (const slot of chapter.places) {
    const fixed = facts.places?.[nameOf(slot)];
    if (!fixed) continue;
    const { aliases, dangers = [], ...fields } = fixed;
    const piece = pieces.places.find((p) => p.slotId === slot.id);
    delete piece.defeatOutcomes;
    Object.assign(piece, fields, { dangers });
    if (dangers.length) piece.defeatOutcomes = fields.defeatOutcomes || ['death', 'driven_off'];
    extras.places[slot.id] = { aliases: aliases || {} };
    // With no description the place is only partly fixed: what is not given is written.
    if (fields.description) extras.pinned[slot.id] = true;
    else pin(slot.id, 'dangers', ...Object.keys(fields));
  }
  for (const slot of chapter.people) {
    const fixed = facts.people?.[nameOf(slot)];
    const piece = pieces.people.find((p) => p.slotId === slot.id);
    // Rolled people wait where the chapter starts, not in a monster room.
    if (startPlace) {
      piece.placeId = placeId(startPlace);
      pin(slot.id, 'placeId');
    }
    if (!fixed) continue;
    if (fixed.place) piece.placeId = placeId(fixed.place);
    if (fixed.publicFacts) {
      piece.facts = fixed.publicFacts.map((text) => ({ text, knowledgeFlags: [{ id: PC, knows: 1 }], earliestChapter: chapter.number }));
    }
    if (fixed.facts) {
      // Facts with flags of their own, by name: { text, knownTo: ['pc', names], sub? }.
      const flagged = ({ text, knownTo = [], sub }) => ({
        text, earliestChapter: chapter.number, ...(sub ? { sub: sub.map(flagged) } : {}),
        knowledgeFlags: [...new Set([slot.id, ...knownTo.map((k) => (k === PC ? PC : personId(k)))])].map((id) => ({ id, knows: 1 })).concat(knownTo.includes(PC) ? [] : [{ id: PC, knows: 0 }]),
      });
      piece.facts = [...(fixed.publicFacts ? piece.facts : []), ...fixed.facts.map(flagged)];
      if (!fixed.publicFacts) pin(slot.id, 'facts');
    }
    if (fixed.publicFacts) {
      pin(slot.id, 'facts');
    }
    if (fixed.place) pin(slot.id, 'placeId');
    if (fixed.secret) {
      // The payload came first, so its mask is made by rule: no model is shown one to write the other.
      const { text, mask, knownTo, evidence, deathbed, confess } = fixed.secret;
      piece.secret.text = text;
      if (knownTo) piece.secret.knowledgeFlags = [slot.id, ...knownTo.map(personId)].map((id) => ({ id, knows: 1 })).concat({ id: PC, knows: 0 });
      piece.mask = mask || (text.startsWith('[template]') ? templateMask() : maskFor(text, {
        names: [...chapter.places.map((s) => ({ name: nameOf(s), kind: 'place' })), ...chapter.people.filter((s) => s !== slot).map((s) => ({ name: nameOf(s), kind: 'person' }))],
        seed: chapter.people.indexOf(slot),
      }));
      pin(slot.id, 'secret', 'mask');
      extras.reveals[slot.id] = {
        ...(evidence !== undefined ? { evidence: evidence && (evidence.place ? { kind: 'place', placeId: placeId(evidence.place), dc: evidence.dc ?? 15 } : { kind: 'item', item: evidence.item }) } : {}),
        ...(deathbed !== undefined ? { deathbed } : {}), ...(confess !== undefined ? { confess } : {}),
      };
    }
    extras.people[slot.id] = { race: fixed.race, occupation: fixed.occupation };
  }
  for (const slot of chapter.quests) {
    const fixed = slot.kind === 'main' ? facts.quests?.main : null;
    if (!fixed) continue;
    const piece = pieces.quests.find((q) => q.slotId === slot.id);
    const { place, giver, goldEach, resolution, objectives, ...fields } = fixed;
    Object.assign(piece, fields);
    if (place) piece.placeId = placeId(place);
    if (giver) piece.giverId = personId(giver);
    if (goldEach !== undefined) piece.reward.goldEach = goldEach;
    if (resolution) piece.resolution = resolution.map(swapNames);
    if (objectives) piece.objectives = objectives.map(swapNames);
    // Who gives an outlined quest is part of the outline.
    pin(slot.id, 'giverId', ...(place ? ['placeId'] : []), ...written(fields));
  }
  // A template side quest's way to resolve follows what its place really holds.
  for (const piece of pieces.quests) {
    if (chapter.quests.find((q) => q.id === piece.slotId).kind === 'main' && facts.quests?.main) continue;
    const at = pieces.places.find((p) => p.slotId === piece.placeId);
    Object.assign(piece, settledAt(at.slotId, at.dangers));
    if (piece.defeatOutcomes && at.defeatOutcomes) piece.defeatOutcomes = [...at.defeatOutcomes];
  }
  if (facts.chapter) {
    const { clock, ...fields } = facts.chapter;
    Object.assign(pieces.chapter, fields);
    if (clock) Object.assign(pieces.chapter.clock, clock);
    pin(chapter.id, ...written(fields), ...written(clock || {}).map((k) => `clock.${k}`));
  }
  return extras;
}

/**
 * Lay who and what comes back over the template pieces: their motivation, stat
 * block and description stand as they were. Whatever names somebody now dead is
 * left for the planner to write again, or dropped.
 */
function applyReturning(pieces, chapter, extras, { people = {}, places = {}, dead = [] }) {
  const clean = (text) => !!text && !deadAsLiving(text, dead, chapter);
  const pin = (id, ...fields) => { extras.pinned[id] = [...(extras.pinned[id] || []), ...fields]; };
  for (const slot of chapter.people.filter((p) => p.returning)) {
    const row = people[slot.id];
    const piece = pieces.people.find((p) => p.slotId === slot.id);
    extras.people[slot.id] = { race: row.species, occupation: row.role, returning: row };
    if (clean(row.motivation) && !row.motivation.startsWith('[template]')) {
      piece.motivation = row.motivation;
      pin(slot.id, 'motivation');
    }
    const block = monsterByKey(row.statBlock);
    if (block && block.xp <= chapter.encounterBudget.perEncounterCapXp) {
      piece.statBlock = row.statBlock;
      pin(slot.id, 'statBlock');
    }
  }
  for (const slot of chapter.places.filter((p) => p.returning)) {
    const row = places[slot.id];
    const piece = pieces.places.find((p) => p.slotId === slot.id);
    delete piece.defeatOutcomes;
    piece.dangers = [];
    piece.features = row.features.filter(clean);
    pin(slot.id, 'features', 'dangers', 'checks');
    if (clean(row.description)) {
      piece.description = row.description;
      pin(slot.id, 'description');
    }
    extras.places[slot.id] = { aliases: {}, returning: row };
  }
}

/** The outline's own prose, as the planner should know it. */
const pinnedProse = (facts) => {
  if (!facts) return [];
  const { chapter = {}, quests = {}, people = {}, places = {} } = facts;
  return [
    chapter.clock?.situation, quests.main?.beginning, quests.main?.end,
    ...Object.values(people).flatMap((p) => p.publicFacts || []),
    ...Object.entries(places).filter(([, p]) => p.description).map(([name, p]) => `${name}: ${p.description}`),
  ].filter(Boolean);
};

/** Templates only: no model and no sense checks. For tests about the rows. */
export const templateFill = null;

/** Every chapter's level band: the outline's own, then on in twos to level 20. */
function bandsToTwenty(outline) {
  const own = splitBands(outline.levelRange, outline.outline?.bands || null).map((b) => [b.min, b.max]);
  if (outline.levelRange.max >= 20) return own;
  return [...own, ...splitBands({ min: outline.levelRange.max + 1, max: 20 }).map((b) => [b.min, b.max])];
}

/** The skeleton of the whole campaign, rolled before anything is written. */
export function rollAhead({ outline, year, region, seed, partySize = 1, usedNames = [] }) {
  const campaign = { levelRange: { min: outline.levelRange.min, max: 20 }, year, region };
  const skeleton = rollCampaignSkeleton({ ...campaign, seed, partySize, outline: { ...(outline.outline || {}), bands: bandsToTwenty(outline) }, usedNames });
  const whole = validateSkeleton(skeleton, campaign);
  if (!whole.pass) throw new BuildError('skeleton_invalid', whole.failures.map((f) => f.code).join(', '));
  return addSpine(skeleton, startSlot(skeleton.chapters[0], outline.startPlace).id);
}

/**
 * One chapter of a skeleton, short of the database: filled, validated, compiled.
 *
 * `fill` writes the chapter's open fields (the planner); templateFill leaves them.
 * `past` is what came before, for a chapter after the first: { people, places }
 * (the rows that come back, by slot), dead (names), gone (ids), refusedLines,
 * record and threads (lines of data for the planner), fixed (what is already known).
 */
export async function prepareChapter({ skeleton, number, outline, year, region, seed, tone = 'heroic fantasy', fill = fillChapter, campaignId = null, characterId = null, past = {} }) {
  const chapter = skeleton.chapters.find((c) => c.number === number);
  const ctx = { skeleton, chapter: number, campaign: { year, region }, refusedLines: past.refusedLines || [], gone: past.gone || null };
  const facts = outline.facts?.[number];
  const pieces = templateChapterPieces(ctx);
  const extras = applyFacts(pieces, chapter, facts, number === 1 ? outline.startPlace : null);
  if (number > 1) applyReturning(pieces, chapter, extras, past);
  // An outline may set the exit outright; an exit the engine cannot check is refused by name.
  if (outline.exits?.[number]) pieces.chapter.exit = outline.exits[number];
  const exit = compileExit(pieces.chapter.exit, chapter, pieces.quests);
  const start = startSlot(chapter, number === 1 ? outline.startPlace : null);
  const prepared = { skeleton, chapter, pieces, extras, exit, filled: null, startId: start.id, mentioned: outline.mentioned?.[number] || [] };
  if (fill) {
    const began = outline.premise || outline.description || outline.title;
    const style = number === 1
      ? { tone, premise: facts?.chapter?.summary || began, pinnedFacts: pinnedProse(facts), outline: outline.constraints || [], prose: outline.prose || [] }
      : {
        tone, record: past.record || [], threads: past.threads || [], dead: past.dead || [],
        premise: `Chapter ${number} of a campaign that began: ${began} That chapter is over. This one is new trouble that grows out of the record of play.`,
        pinnedFacts: [...(past.fixed || []), ...pinnedProse(facts)],
      };
    prepared.filled = await fill({ chapter, ctx, pieces, pinned: extras.pinned, extras, style, campaignId, characterId, startId: start.id, seed: `${seed}|fill|${number}` });
    // What the circuit breaker throws away is not judged further.
    if (tripped(prepared.filled)) return prepared;
    const sense = senseCheckChapter(pieces, { ...ctx, premise: [style.premise, ...style.pinnedFacts, ...(style.outline || [])].join(' '), dead: style.dead || [], prose: style.prose || [] });
    if (!sense.pass) throw new BuildError('chapter_senseless', sense.failures.map((f) => `${f.code} at ${f.slotId ?? ''} ${f.path}`).join('; '));
  }
  // What may bring each secret out besides being told: dealt by seed, or fixed by the outline.
  const roller = createRoller(seed);
  for (const secretSlot of chapter.secrets) {
    const slot = chapter.people.find((p) => p.id === secretSlot.holderId);
    extras.reveals[slot.id] = dealReveals({ slot, secretSlot, chapter, pieces, roller, fixed: extras.reveals[slot.id] });
  }
  const gate = validateChapter(pieces.chapter, ctx, pieces);
  if (!gate.pass) throw new BuildError('chapter_invalid', gate.failures.map((f) => `${f.code} at ${f.slotId ?? ''} ${f.path}`).join('; '));
  return prepared;
}

/** Roll the campaign and prepare its first chapter. The rest wait for play. */
export async function prepareCampaign(input) {
  const skeleton = rollAhead(input);
  return [await prepareChapter({ ...input, skeleton, number: 1 })];
}

/** Where the party starts: the outline's place, or the one they come back to, or the first. */
const startSlot = (chapter, startPlace) => chapter.places.find((p) => chapter.names.find((n) => n.id === p.nameId).name === startPlace)
  || chapter.places.find((p) => p.returning) || chapter.places[0];

/** Too bland to keep: too many slots on templates, or the main quest is. */
export const tripped = (filled) => !!filled && (filled.templatedShare > BREAKER_SHARE || filled.mainQuestTemplated);

/** Telemetry: names, counts and timings. Never text a model wrote. */
export async function logFill(campaignId, buildSeed, chapterNumber, filled) {
  const { model, digest } = await plannerModel();
  const rows = [];
  const insert = (kind, r) => rows.push({ sql:
    `INSERT INTO campaign_fill_log (campaign_id, build_seed, chapter, kind, purpose, slot_type, slot_id, field, source, attempts, detail_json,
       seed, temperature, num_ctx, model, model_digest, ms, prompt_tokens, output_tokens)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  args: [campaignId, buildSeed, chapterNumber, kind, r.purpose ?? null, r.slotType, r.slotId ?? null, r.field ?? null, r.source ?? null, r.attempts ?? null,
      JSON.stringify(r.detail || {}), r.seed ?? null, kind === 'call' ? TEMPERATURE : null, kind === 'call' ? contextWindow() : null, model, digest,
      r.ms ?? null, r.promptTokens ?? null, r.outputTokens ?? null] });
  for (const c of filled.calls) insert('call', { ...c, detail: { promptChars: c.promptChars } });
  for (const f of filled.fills) {
    const { firstFailures, failures, codeFixes, repairs, templated } = f;
    insert('fill', { ...f, detail: { firstFailures, failures, codeFixes, repairs, templated } });
  }
  if (rows.length) await db.batch(rows, 'write');
}

/**
 * The circuit breaker: `prepare(seed, fill)` once, and once more with a new seed
 * when too much of the chapter is templates; then a loud failure.
 */
export async function withBreaker({ seed, fill, campaignId, what = 'this campaign' }, prepare) {
  for (const trySeed of [seed, `${seed}-r2`]) {
    // Logged as each chapter is written, so a build that fails still leaves its telemetry.
    const logged = fill && (async (job) => {
      const filled = await fill(job);
      await logFill(campaignId, trySeed, job.chapter.number, filled).catch((e) => console.warn('[campaign build] fill log failed:', e.message));
      return filled;
    });
    const prepared = await prepare(trySeed, logged);
    if (!tripped(prepared.filled)) return { prepared, seed: trySeed };
  }
  throw new BuildError('fill_mostly_templates', `the model could not write ${what}: too much of it fell back to templates, twice`);
}

const pcKnows = (f) => f.knowledgeFlags.some((k) => k.id === PC && k.knows === 1);
const due = (person, number) => person.facts.filter((f) => f.earliestChapter <= number);
/** A fact the player character knows, due by this chapter. */
const publicFacts = (person, number) => due(person, number).filter(pcKnows).map((f) => f.text);

/** Lock one secret away and return its row id. The only place a payload is written: a chapter's own people and anybody seeded into it. */
export async function lockSecret(exec, { campaignId, chapterId, slotId, tier, secret, mask, npcId, evidence = null, confess = null, deathbed = false, key, plot = false, backup = null }) {
  return Number((await exec({
    sql: `INSERT INTO campaign_secrets (campaign_id, chapter_id, person_slot_id, tier, payload_json, mask_topic, mask_behavior, npc_id, evidence_json, confess_json, deathbed, key_kind, key_need, plot, backup_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [campaignId, chapterId, slotId, tier, JSON.stringify({ secret }), mask.topic, mask.behavior, npcId, evidence, confess, deathbed ? 1 : 0, key.kind, key.need, plot ? 1 : 0, backup],
  })).lastInsertRowid);
}

/** Write one prepared chapter as rows, in play at once. Runs inside the caller's transaction. */
export async function seedChapter(exec, { campaignId, characterId, region, prepared }) {
  const { chapter, pieces, extras, exit } = prepared;
  const nameOf = (slot) => chapter.names.find((n) => n.id === slot.nameId).name;
  const insert = async (sql, args) => Number((await exec({ sql, args })).lastInsertRowid);
  const steps = pieces.chapter.clock.steps;

  const chapterId = await insert(
    `INSERT INTO campaign_chapters (campaign_id, character_id, number, slot_id, title, summary, level_min, level_max,
       status, exit_json, situation, consequence_exit, clock_steps_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?)`,
    [campaignId, characterId, chapter.number, chapter.id, pieces.chapter.title, pieces.chapter.summary,
      chapter.levelBand.min, chapter.levelBand.max, 'current',
      pieces.chapter.clock.situation, pieces.chapter.clock.consequenceExit, JSON.stringify(steps)]);

  const placeIds = {};
  for (const slot of chapter.places) {
    const piece = pieces.places.find((p) => p.slotId === slot.id);
    const name = nameOf(slot);
    const back = extras.places[slot.id]?.returning;
    const locationId = back ? back.locationId : await insertLocationRow(exec, campaignId, {
      name, description: piece.description, type: piece.type, region, tags: piece.features,
    });
    placeIds[slot.id] = await insert(
      `INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description, features_json,
         dangers_json, aliases_json, defeat_outcomes_json, flee_after_kills, checks_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [campaignId, chapterId, locationId, slot.id, name, piece.type, piece.description, JSON.stringify(piece.features),
        JSON.stringify(piece.dangers.map((d) => ({ ...d, wave: d.wave ?? 1 }))), JSON.stringify(extras.places[slot.id]?.aliases || {}),
        JSON.stringify(piece.defeatOutcomes || []), piece.fleeAfterKills ?? null, JSON.stringify(piece.checks || [])]);
  }

  const personIds = {};
  const npcIds = {};
  for (const slot of chapter.people) {
    const piece = pieces.people.find((p) => p.slotId === slot.id);
    const extra = extras.people[slot.id] || {};
    const place = chapter.places.find((p) => p.id === piece.placeId);
    const back = extra.returning;
    let npcId = back?.npcId;
    if (back) {
      // The same person: the row they have, somewhere new. Their tier and secret stay as planted.
      await exec({ sql: 'UPDATE npcs SET current_location = ? WHERE id = ?', args: [nameOf(place), npcId] });
    } else {
      npcId = await insertNpcRow(exec, {
        name: nameOf(slot), race: extra.race || slot.species || null, gender: slot.gender || null,
        role: extra.occupation || slot.role, location: nameOf(place), relationship_to_party: slot.role,
      });
      await exec({ sql: "UPDATE npcs SET complexity_tier = ?, agenda_status = 'hidden' WHERE id = ?", args: [slot.agendaTier, npcId] });
    }
    npcIds[slot.id] = npcId;
    personIds[slot.id] = await insert(
      `INSERT INTO chapter_people (campaign_id, chapter_id, npc_id, slot_id, name, role, place_id, stat_block, recruitable, public_facts_json, motivation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [campaignId, chapterId, npcId, slot.id, nameOf(slot), slot.role, placeIds[piece.placeId], piece.statBlock || null,
        slot.recruitable ? 1 : 0, JSON.stringify([...(back?.facts || []), ...publicFacts(piece, chapter.number)]), piece.motivation]);
  }
  const knownBy = (f) => f.knowledgeFlags.filter((k) => k.knows === 1).map((k) => (k.id === PC ? PC : npcIds[k.id])).filter(Boolean);
  const basedAt = (placeSlotId) => chapter.people.filter((s) => pieces.people.find((p) => p.slotId === s.id).placeId === placeSlotId).map((s) => npcIds[s.id]);
  const base = { campaignId, chapterId };
  for (const slot of chapter.people) {
    const piece = pieces.people.find((p) => p.slotId === slot.id);
    const me = { ...base, on: 'person', id: npcIds[slot.id], name: nameOf(slot) };
    for (const text of extras.people[slot.id]?.returning?.facts || []) await seedFact(exec, { ...me, audience: 'public', text });
    for (const f of due(piece, chapter.number)) {
      const parentId = await seedFact(exec, { ...me, text: f.text, audience: pcKnows(f) ? 'public' : 'flagged', knowers: [npcIds[slot.id], ...knownBy(f)] });
      // A fact under another keeps flags of its own: it is never public with its parent.
      for (const s of f.sub || []) await seedFact(exec, { ...me, parentId, text: s.text, audience: 'flagged', knowers: [npcIds[slot.id], ...knownBy(s)] });
    }
    await seedFact(exec, { ...me, kind: 'motivation', audience: 'flagged', text: piece.motivation, knowers: [npcIds[slot.id], ...basedAt(piece.placeId)] });
  }
  for (const slot of chapter.places) {
    const piece = pieces.places.find((p) => p.slotId === slot.id);
    for (const text of piece.features) await seedFact(exec, { ...base, on: 'place', id: placeIds[slot.id], name: nameOf(slot), audience: 'flagged', text, knowers: [...basedAt(slot.id), ...(slot.id === prepared.startId ? [PC] : [])] });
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
         reward_items_json, reward_gold_each, checks_json, content_tags_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        JSON.stringify(piece.defeatOutcomes || []), piece.reward.tier, JSON.stringify(piece.reward.items || []), piece.reward.goldEach || 0, JSON.stringify(piece.checks || []), JSON.stringify(piece.contentTags)]);
    questIds[slot.id] = rowId;
    for (const a of piece.approaches) {
      await exec({
        sql: 'INSERT INTO quest_approaches (chapter_quest_id, slot_id, description, status, method, demands_json) VALUES (?, ?, ?, ?, ?, ?)',
        args: [rowId, a.id, a.description, a.status || 'open', a.method || null, JSON.stringify(a.demands || [])],
      });
    }
  }

  for (const slot of chapter.people) {
    const { secret, mask } = pieces.people.find((p) => p.slotId === slot.id);
    if (!secret) continue;
    const { evidence, deathbed, confess, backup, plot, key } = extras.reveals[slot.id];
    const inPlace = (e) => (e ? JSON.stringify(e.kind === 'place' ? { kind: 'place', place: placeIds[e.placeId], dc: e.dc } : e) : null);
    const secretId = await lockSecret(exec, {
      campaignId, chapterId, slotId: slot.id, tier: slot.agendaTier, secret, mask, npcId: npcIds[slot.id],
      evidence: inPlace(evidence), confess: confess ? JSON.stringify({ kind: confess.kind, quest: questIds[confess.questId] }) : null,
      deathbed, key, plot, backup: inPlace(backup),
    });
    const about = { ...base, on: 'person', id: npcIds[slot.id], name: nameOf(slot), secretId };
    await seedFact(exec, { ...about, kind: 'mask', audience: 'flagged', text: `Avoids the subject of ${mask.topic}. ${mask.behavior}`, knowers: [npcIds[slot.id]] });
    // Who knows it is written down here; what it is, is not.
    await seedFact(exec, { ...about, kind: 'secret', audience: 'locked', knowers: knownBy(secret) });
  }

  // The exit's slot ids become row ids; flags become the row-id form the engine sets.
  const row = { quest_state: questIds, place_reached: placeIds, person_state: personIds }[exit.kind];
  const ref = row ? row[exit.ref]
    : exit.kind === 'flag_set' && exit.ref.startsWith('cleared:') ? `cleared:${placeIds[exit.ref.slice('cleared:'.length)]}`
      : exit.ref;
  const startId = placeIds[prepared.startId];
  await exec({
    sql: 'UPDATE campaign_chapters SET exit_json = ?, current_place_id = ? WHERE id = ?',
    args: [JSON.stringify({ ...exit, ref }), startId, chapterId],
  });
  await exec({ sql: 'UPDATE chapter_places SET entered = 1 WHERE id = ?', args: [startId] });
  // Places the adventure only speaks of come last: the chapter's own are counted and pointed at before them.
  for (const place of prepared.mentioned || []) {
    const near = chapter.places.find((p) => nameOf(p) === place.near) || chapter.places.find((p) => p.id === prepared.startId);
    const nearLocationId = Number((await exec({ sql: 'SELECT location_id FROM chapter_places WHERE id = ?', args: [placeIds[near.id]] })).rows[0].location_id);
    await seedMentioned(exec, { campaignId, chapterId, characterId, region, place, nearRowId: placeIds[near.id], nearLocationId });
  }
  return { chapterId, startName: nameOf(chapter.places.find((p) => p.id === prepared.startId)) };
}

/** A library adventure's plan; null when the key is not one. A bad one is refused by its failure's name. */
async function planFromLibrary(key) {
  try {
    return await libraryPlan(key);
  } catch (e) {
    throw e instanceof IngestError ? new BuildError('outline_invalid', e.message) : e;
  }
}

/**
 * Build a campaign that already exists as a row. Throws BuildError on a refusal
 * and records any failure on the campaign.
 */
export async function buildCampaign({ campaignId, characterId, outlineKey = null, outline = null, year = null, region = null, seed = null, fill = fillChapter }) {
  const fromLibrary = outline ? null : await planFromLibrary(outlineKey);
  if (!outline && !fromLibrary && outlineKey !== VISION_KEY && !CAMPAIGN_OUTLINES[outlineKey]) throw new BuildError('outline_unknown', `"${outlineKey}" is not a built-in campaign`);
  const campaign = await dbGet('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  if (!campaign) throw new BuildError('campaign_missing', 'no such campaign');
  if (campaign.campaign_plan) throw new BuildError('campaign_has_plan', 'this campaign already has a written plan');
  if (campaign.build_state === 'ready') throw new BuildError('already_built', 'this campaign is already built');
  const character = await dbGet('SELECT id, campaign_id, name, level FROM characters WHERE id = ?', [characterId]);
  if (!character) throw new BuildError('character_missing', 'no such character');
  if (Number(character.campaign_id) !== Number(campaignId)) throw new BuildError('character_not_in_campaign', 'the character has to join the campaign first');
  if (isBuilding(campaignId)) throw new BuildError('already_building', 'this campaign is being built right now');

  const plan = outline || fromLibrary || CAMPAIGN_OUTLINES[outlineKey] || visionOutline(campaign, character);
  startBuild(campaignId);
  try {
    // One year source: the campaign record. With no year given it takes the
    // adventure's own designed year when its outline names one
    // (campaign-start-flow), else the date the world clock already shows.
    const world = await getClock(null);
    const theYear = Number.isInteger(year) ? year : (campaign.year ?? (Number.isInteger(plan.year) ? plan.year : world.year));
    // The same rule for the place: an outline that names its region sets it.
    const theRegion = region || campaign.region || plan.region || campaign.starting_location || campaign.setting;
    const theSeed = String(seed ?? campaign.build_seed ?? `${campaignId}-${Date.now()}`);
    await dbRun("UPDATE campaigns SET build_kind = 'rows', build_state = 'building', build_error = NULL, build_seed = ?, year = ?, region = ? WHERE id = ?",
      [theSeed, theYear, theRegion, campaignId]);
    const companions = await dbGet("SELECT COUNT(*) AS n FROM companions WHERE recruited_by_character_id = ? AND status = 'active'", [characterId]);
    const usedNames = plan.key === VISION_KEY ? [character.name] : [];
    const { prepared, seed: usedSeed } = await withBreaker({ seed: theSeed, fill, campaignId }, async (trySeed, logged) => (await prepareCampaign({
      outline: plan, year: theYear, region: theRegion, seed: trySeed, partySize: 1 + Number(companions?.n || 0),
      usedNames, tone: campaign.tone || undefined, fill: logged, campaignId, characterId,
    }))[0]);
    if (usedSeed !== theSeed) await dbRun('UPDATE campaigns SET build_seed = ? WHERE id = ?', [usedSeed, campaignId]);

    const tx = await db.transaction('write');
    try {
      const exec = (q) => tx.execute(q);
      const { chapterId, startName } = await seedChapter(exec, { campaignId, characterId, region: theRegion, prepared });
      await seatSomebody(exec, { campaignId, chapterId, number: 1, year: theYear, region: theRegion, seed: usedSeed });
      await exec({
        sql: 'INSERT OR REPLACE INTO campaign_skeletons (campaign_id, skeleton_json, outline_json) VALUES (?, ?, ?)',
        args: [campaignId, JSON.stringify(prepared.skeleton), JSON.stringify(withoutSecrets({ ...plan, usedNames }))],
      });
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
    // The campaign is built. Both of these catch up by themselves when chapter 1 ends.
    try {
      const total = prepared.skeleton.chapters.length;
      await syncLedger(campaignId);
      await syncThreads(campaignId, { number: 1, total, characterId });
      await openArcs(campaignId, { chapter: await dbGet('SELECT * FROM campaign_chapters WHERE campaign_id = ? AND number = 1', [campaignId]), seed: usedSeed, total });
    } catch (e) { console.error('[campaign build] opening the ledger failed:', e.message); }
    return dbGet('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  } catch (e) {
    await dbRun("UPDATE campaigns SET build_state = 'failed', build_error = ? WHERE id = ?", [String(e.message).slice(0, 500), campaignId]);
    throw e;
  } finally {
    endBuild(campaignId);
  }
}

export default { buildCampaign, prepareCampaign, compileExit, BuildError };

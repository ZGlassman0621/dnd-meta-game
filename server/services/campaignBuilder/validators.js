/**
 * Validators: the gate for every filled piece of a campaign (Zach, 2026-11-29:
 * trust the validators; there is no human review step).
 *
 * Each returns { pass, failures }. A failure is { code, slotId, path, message }.
 * Codes are stable and listed in FAILURES; emitting an unlisted code throws,
 * and the tests prove every code can be produced. Validators never throw on bad
 * input and never change what they are given.
 *
 * ctx: { skeleton, chapter, campaign?, characterIds?, refusedLines?, gone? }
 *   chapter       the chapter number
 *   campaign      { year, region }: the campaign inputs (default: the skeleton's)
 *   characterIds  ids that may carry knowledge flags besides people (default ['pc'])
 *   refusedLines  moral content tags the player has refused, in any chapter
 *   gone          { npcIds, placeRowIds }: the dead and the destroyed, by row id
 */
import {
  DANGER_SITE_TYPES, HOSTILE_ROLES, LOOT_TIERS, chapterBudgetXp, checkBandForLevel, encounterCapXp,
  isSpell, lootItem, monsterByKey, satisfiesEncounter,
} from './catalogs.js';
import { EXIT_KINDS, RESOLUTION_KINDS, SLOT_FORMATS } from './slotFormats.js';
import { maskUsable } from './masks.js';
import { chapterOf } from './skeleton.js';

const SHAPE_FAILURES = {
  not_an_object: 'the piece is not an object',
  missing_field: 'a required field is absent',
  unknown_field: 'a field the format does not have',
  wrong_type: 'a field has the wrong type',
  list_as_text: 'a list was sent as plain text',
  empty_text: 'a text field is blank',
  unknown_chapter: 'the chapter is not in the skeleton',
  slot_unknown: 'slotId is not a slot of this kind in this chapter',
  year_mismatch: 'year differs from the campaign',
  region_mismatch: 'region differs from the campaign',
};

// Only the kinds whose format has a closed list, or a minimum length, can fail these.
const VALUE = { value_not_allowed: 'a value outside its closed list or below its minimum' };
const COUNT = { too_few: 'a list has fewer entries than required' };

const OWN_FAILURES = {
  quest: {
    ...VALUE,
    ...COUNT,
    giver_unresolved: 'giverId is not a person in this chapter',
    place_unresolved: 'placeId is not a place in this chapter',
    duplicate_approach: 'two approaches share an id',
    no_open_approach: 'every approach has been refused',
    approach_refused: 'an open approach asks in a way already refused for this same quest',
    refused_line: 'the quest asks for something the player has refused to do',
    approach_refused_line: 'an approach demands something the player has refused to do',
    resolution_untagged: 'the way the quest is settled asks for something its content tags do not say',
    missing_refusal_branch: 'the slot is refusable and has no refusal branch',
    refusal_branch_not_allowed: 'the slot is not refusable but has a refusal branch',
    reward_over_budget: 'the chapter loot budget holds none of this tier',
    item_not_in_catalog: 'a reward item is not in the loot banks',
    item_over_tier: 'a reward item is rarer than the reward tier',
    band_mismatch: 'levelBand differs from the chapter',
    check_out_of_band: 'a check difficulty is outside the chapter band',
    resolution_unresolved: 'a resolution step names nothing the engine can check',
    objective_invalid: 'an objective is not one the engine can track',
    missing_defeat_outcomes: 'a quest at a dangerous place does not say what losing can mean',
    defeat_outcomes_not_allowed: 'a quest at a safe place declares defeat outcomes',
  },
  person: {
    ...VALUE,
    person_dead: 'the slot is bound to somebody who is dead',
    name_not_dealt: 'nameId is not the name dealt to this slot',
    role_mismatch: 'role differs from the skeleton',
    agenda_tier_mismatch: 'agendaTier differs from the skeleton roll',
    place_unresolved: 'placeId is not a place in this chapter',
    secret_missing: 'the rolled tier demands a secret',
    secret_forbidden: 'the rolled tier is surface, so no secret is allowed',
    secret_slot_mismatch: "secretSlotId is not this person's secret slot",
    secret_without_flags: 'the secret has no knowledge flags',
    secret_flag_malformed: 'a knowledge flag is not { id, knows: 0 or 1 }',
    secret_flag_duplicate: 'two knowledge flags name the same id',
    secret_flag_unresolved: 'a knowledge flag names nobody in this chapter',
    secret_holder_not_flagged: 'the holder is not flagged as knowing their own secret',
    secret_too_early: 'the secret may surface before its reveal budget',
    secret_past_end: 'the secret surfaces after the last chapter',
    mask_missing: 'a secret has no mask',
    mask_forbidden: 'somebody with no secret has a mask',
    mask_unusable: 'the mask names no subject the player could ask about',
    fact_without_flags: 'a fact has no knowledge flags',
    fact_flag_malformed: 'a knowledge flag is not { id, knows: 0 or 1 }',
    fact_flag_duplicate: 'two knowledge flags name the same id',
    fact_flag_unresolved: 'a knowledge flag names nobody in this chapter',
    fact_too_early: 'a fact may surface before this chapter',
    fact_past_end: 'a fact surfaces after the last chapter',
    monster_not_in_bestiary: 'statBlock is not a bestiary key',
    monster_over_encounter_cap: 'a hostile person is over the single-fight cap',
    spell_not_in_catalog: 'a spell is not in the spell catalog',
  },
  place: {
    ...VALUE,
    ...COUNT,
    place_destroyed: 'the slot is bound to a place that was destroyed',
    name_not_dealt: 'nameId is not the name dealt to this slot',
    type_mismatch: 'type differs from the skeleton',
    monster_not_in_bestiary: 'a danger is not a bestiary key',
    danger_over_encounter_cap: 'one danger is over the single-fight cap',
    danger_over_budget: 'the dangers here exceed the whole chapter budget',
    check_out_of_band: 'a check difficulty is outside the chapter band',
    missing_defeat_outcomes: 'the place has dangers and does not say what losing can mean',
    defeat_outcomes_not_allowed: 'the place has no dangers but declares defeat outcomes',
  },
  chapter: {
    ...COUNT,
    quest_unresolved: 'a quest id is not in this chapter',
    person_unresolved: 'a person id is not in this chapter',
    place_unresolved: 'a place id is not in this chapter',
    duplicate_slot: 'a slot is listed or filled twice',
    slot_missing: 'a slot the skeleton requires is not listed',
    exit_not_checkable: 'the exit is not a story fact the engine can check',
    exit_is_refusal: 'refusing is not a way out of a chapter',
    exit_unresolved: 'the exit names an id that is not in this chapter',
    clock_mismatch: 'the clock steps are not the ones the skeleton rolled',
    piece_missing: 'a slot has no filled piece',
    piece_invalid: 'a filled piece fails its own validator',
    danger_over_budget: 'all dangers together exceed the chapter budget',
    loot_over_budget: 'rewards of a tier exceed the chapter loot budget',
    required_encounter_missing: 'an encounter the outline requires is absent',
  },
};

const SKELETON_FAILURES = {
  not_an_object: 'the skeleton is not an object with whole chapters',
  year_mismatch: 'a year differs from the campaign',
  region_mismatch: 'a region differs from the campaign',
  bands_do_not_tile: 'chapter bands do not cover the level range exactly',
  budget_mismatch: 'an unfixed encounter budget is not the dungeon-skeleton number',
  check_band_mismatch: 'a check band is not the one for its levels',
};

/** Every failure a validator can return: code -> meaning. */
export const FAILURES = Object.freeze({
  ...Object.fromEntries(Object.entries(SKELETON_FAILURES).map(([k, v]) => [`skeleton.${k}`, v])),
  ...Object.fromEntries(Object.entries(OWN_FAILURES).flatMap(([kind, own]) =>
    Object.entries({ ...SHAPE_FAILURES, ...own }).map(([k, v]) => [`${kind}.${k}`, v]))),
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isAbsent = (v) => v === undefined || v === null;
const isBlank = (v) => isAbsent(v) || (typeof v === 'string' && v.trim() === '');
const asList = (v) => (Array.isArray(v) ? v : []);
const hasId = (slots, id) => slots.some((s) => s.id === id);

/** An id that is well-formed text but names nothing here. */
const dangling = (slots, id) => isText(id) && !hasId(slots, id);

function collector(kind, slotId = null) {
  const failures = [];
  return {
    failures,
    fail(name, path, message) {
      const code = `${kind}.${name}`;
      if (!Object.hasOwn(FAILURES, code)) throw new Error(`unlisted validator failure: ${code}`);
      failures.push({ code, slotId, path, message: message || FAILURES[code] });
    },
  };
}

const result = (failures) => ({ pass: failures.length === 0, failures });

// ── Shape ──────────────────────────────────────────────────────────────────

function checkValue(spec, value, path, fail) {
  switch (spec.type) {
    case 'any':
      return;
    case 'text':
      if (typeof value !== 'string') fail('wrong_type', path, `${path} must be text`);
      else if (value.trim() === '') fail('empty_text', path, `${path} is blank`);
      else if (spec.values && !spec.values.includes(value)) fail('value_not_allowed', path, `${path} "${value}" is not one of: ${spec.values.join(', ')}`);
      return;
    case 'integer':
      if (!Number.isInteger(value)) fail('wrong_type', path, `${path} must be a whole number`);
      else if (spec.min !== undefined && value < spec.min) fail('value_not_allowed', path, `${path} must be at least ${spec.min}`);
      return;
    case 'boolean':
      if (typeof value !== 'boolean') fail('wrong_type', path, `${path} must be true or false`);
      return;
    case 'list':
      if (typeof value === 'string') fail('list_as_text', path, `${path} must be a list, not text`);
      else if (!Array.isArray(value)) fail('wrong_type', path, `${path} must be a list`);
      else {
        if (spec.minItems && value.length < spec.minItems) fail('too_few', path, `${path} needs at least ${spec.minItems}`);
        for (let i = 0; i < value.length; i++) checkValue(spec.of, value[i], `${path}[${i}]`, fail);
      }
      return;
    case 'object':
      if (!isObject(value)) fail('wrong_type', path, `${path} must be an object`);
      else checkFields(spec.fields, value, `${path}.`, fail);
      return;
    default:
      throw new Error(`slot format has unknown type "${spec.type}"`);
  }
}

export function checkFields(fields, obj, prefix, fail) {
  for (const [name, spec] of Object.entries(fields)) {
    const value = Object.hasOwn(obj, name) ? obj[name] : undefined;
    if (isAbsent(value)) {
      if (spec.required) fail('missing_field', `${prefix}${name}`, `${prefix}${name} is required`);
    } else {
      checkValue(spec, value, `${prefix}${name}`, fail);
    }
  }
  for (const name of Object.keys(obj)) {
    if (!Object.hasOwn(fields, name)) fail('unknown_field', `${prefix}${name}`, `${prefix}${name} is not part of the format`);
  }
}

/** Shape, chapter, slot, year and region: the part every slot shares. */
function open(kind, piece, ctx, slotsOf) {
  const c = collector(kind, isObject(piece) && isText(piece.slotId) ? piece.slotId : null);
  if (!isObject(piece)) {
    c.fail('not_an_object', '');
    return { ...c, stop: true };
  }
  checkFields(SLOT_FORMATS[kind], piece, '', c.fail);
  const chapter = chapterOf(ctx?.skeleton, ctx?.chapter);
  if (!chapter) {
    c.fail('unknown_chapter', '', `chapter ${ctx?.chapter} is not in the skeleton`);
    return { ...c, stop: true };
  }
  const campaign = ctx.campaign || ctx.skeleton;
  if (Number.isInteger(piece.year) && piece.year !== campaign.year) c.fail('year_mismatch', 'year', `year ${piece.year} is not the campaign year ${campaign.year}`);
  if (isText(piece.region) && piece.region !== campaign.region) c.fail('region_mismatch', 'region', `region "${piece.region}" is not the campaign region "${campaign.region}"`);
  const slot = slotsOf(chapter).find((s) => s.id === piece.slotId) || null;
  if (!slot && isText(piece.slotId)) c.fail('slot_unknown', 'slotId', `"${piece.slotId}" is not a ${kind} slot in chapter ${chapter.number}`);
  return { ...c, chapter, slot, stop: false };
}

function checkDifficulties(piece, chapter, fail) {
  const { min, max } = chapter.checkBand;
  asList(piece.checks).forEach((check, i) => {
    if (Number.isInteger(check?.dc) && (check.dc < min || check.dc > max)) {
      fail('check_out_of_band', `checks[${i}].dc`, `difficulty ${check.dc} is outside ${min}-${max} for this chapter`);
    }
  });
}

// ── Quest ──────────────────────────────────────────────────────────────────

export function validateQuest(quest, ctx) {
  const { failures, fail, chapter, slot, stop } = open('quest', quest, ctx, (c) => c.quests);
  if (stop) return result(failures);

  if (dangling(chapter.people, quest.giverId)) fail('giver_unresolved', 'giverId', `"${quest.giverId}" is not a person id in this chapter`);
  if (dangling(chapter.places, quest.placeId)) fail('place_unresolved', 'placeId', `"${quest.placeId}" is not a place id in this chapter`);

  const approaches = asList(quest.approaches).filter(isObject);
  const ids = approaches.map((a) => a.id).filter(isText);
  if (new Set(ids).size !== ids.length) fail('duplicate_approach', 'approaches');
  if (approaches.length && approaches.every((a) => a.status === 'refused')) fail('no_open_approach', 'approaches', 'every approach is refused: add a new one');

  // A refused method is closed for this quest only; a refused line, everywhere.
  const closed = approaches.filter((a) => a.status === 'refused').map((a) => a.method);
  const lines = asList(ctx.refusedLines);
  approaches.forEach((a, i) => {
    if (a.status === 'refused') return;
    if (closed.includes(a.method)) fail('approach_refused', `approaches[${i}].method`, `the player has refused ${a.method} for this quest; ask in another way`);
    for (const tag of asList(a.demands).filter((t) => lines.includes(t))) fail('approach_refused_line', `approaches[${i}].demands`, `the player has refused to ${tag}; ask without it`);
  });
  for (const tag of asList(quest.contentTags).filter((t) => lines.includes(t))) fail('refused_line', 'contentTags', `the player has refused to ${tag}; this quest may not ask for it`);

  const branch = quest.refusalBranch;
  if (!isBlank(branch) && typeof branch !== 'string') fail('wrong_type', 'refusalBranch', 'refusalBranch must be text');
  else if (slot?.refusable && isBlank(branch)) fail('missing_refusal_branch', 'refusalBranch', 'this quest can be refused, so it must say what happens then');
  else if (slot && !slot.refusable && !isBlank(branch)) fail('refusal_branch_not_allowed', 'refusalBranch', 'this quest cannot be refused, so it must not have a refusal branch');

  const tier = quest.reward?.tier;
  if (LOOT_TIERS.includes(tier)) {
    if (!(chapter.lootBudget.tiers[tier] > 0)) fail('reward_over_budget', 'reward.tier', `the chapter loot budget holds no ${tier} reward`);
    asList(quest.reward.items).forEach((name, i) => {
      if (!isText(name)) return;
      const item = lootItem(name);
      if (!item) fail('item_not_in_catalog', `reward.items[${i}]`, `"${name}" is not in the loot banks`);
      else if (LOOT_TIERS.indexOf(item.rarity || 'common') > LOOT_TIERS.indexOf(tier)) fail('item_over_tier', `reward.items[${i}]`, `"${name}" is ${item.rarity}, above a ${tier} reward`);
    });
  }

  const band = quest.levelBand;
  if (isObject(band) && Number.isInteger(band.min) && Number.isInteger(band.max)
      && (band.min !== chapter.levelBand.min || band.max !== chapter.levelBand.max)) {
    fail('band_mismatch', 'levelBand', `levelBand must be ${chapter.levelBand.min}-${chapter.levelBand.max}`);
  }
  checkDifficulties(quest, chapter, fail);
  checkQuestEngine(quest, chapter, fail);
  return result(failures);
}

/** What the engine will track for this quest: its steps, objectives and defeats. */
function checkQuestEngine(quest, chapter, fail) {
  const inChapter = (slots, id) => isText(id) && hasId(slots, id);
  const seen = new Set();
  asList(quest.objectives).filter(isObject).forEach((o, i) => {
    const at = `objectives[${i}]`;
    if (!isText(o.id) || !isText(o.kind)) return; // its own shape failure names it
    if (seen.has(o.id)) fail('objective_invalid', at, `two objectives are called "${o.id}"`);
    seen.add(o.id);
    if (isText(o.placeId) && !hasId(chapter.places, o.placeId)) fail('objective_invalid', at, `"${o.placeId}" is not a place id in this chapter`);
    if (o.kind === 'item' && !lootItem(o.item)) fail('objective_invalid', at, 'an item objective needs an item from the loot banks');
    if (o.kind === 'person' && !inChapter(chapter.people, o.personId)) fail('objective_invalid', at, 'a person objective needs a person in this chapter');
    if (o.kind === 'alarm' && !Number.isInteger(o.deadlineRounds)) fail('objective_invalid', at, 'an alarm objective needs deadlineRounds');
    if (isText(o.onLostBecomes) && !monsterByKey(o.onLostBecomes)) fail('objective_invalid', at, `"${o.onLostBecomes}" is not a bestiary key`);
  });
  asList(quest.resolution).filter(isObject).forEach((step, i) => {
    const ref = Object.hasOwn(RESOLUTION_KINDS, step.kind) ? RESOLUTION_KINDS[step.kind] : null;
    if (!ref) return;
    const ok = {
      placeId: () => inChapter(chapter.places, step.placeId),
      personId: () => inChapter(chapter.people, step.personId),
      item: () => !!lootItem(step.item),
      objectiveId: () => seen.has(step.objectiveId),
    }[ref]();
    const extra = Object.values(RESOLUTION_KINDS).some((r) => r !== ref && !isAbsent(step[r]));
    if (!ok || extra) fail('resolution_unresolved', `resolution[${i}]`, `${step.kind} needs a ${ref} from this chapter, and nothing else`);
  });
  if (Array.isArray(quest.contentTags) && quest.contentTags.length && Array.isArray(quest.resolution)) {
    const demands = quest.resolution.some((s) => s?.kind === 'person_dead') ? ['kill']
      : quest.resolution.some((s) => s?.kind === 'place_cleared') ? ['hunt', 'kill'] : null;
    if (demands && !demands.some((t) => quest.contentTags.includes(t))) fail('resolution_untagged', 'contentTags', `it is settled by force, so its tags must say ${demands.join(' or ')}`);
  }
  const place = chapter.places.find((p) => p.id === quest.placeId);
  if (place) {
    const dangerous = DANGER_SITE_TYPES.includes(place.type);
    if (dangerous && isAbsent(quest.defeatOutcomes)) fail('missing_defeat_outcomes', 'defeatOutcomes', 'say what losing a fight on this quest can mean');
    if (!dangerous && !isAbsent(quest.defeatOutcomes)) fail('defeat_outcomes_not_allowed', 'defeatOutcomes');
  }
}

// ── Person ─────────────────────────────────────────────────────────────────

/** Knowledge flags and reveal chapter of a secret or a fact. */
function checkKnowledge(prefix, entry, path, { chapter, ctx, earliest, fail }) {
  const flags = entry.knowledgeFlags;
  const known = [...chapter.people.map((p) => p.id), ...(ctx.characterIds || ['pc'])];
  const at = `${path}.knowledgeFlags`;
  if (typeof flags === 'string') fail('list_as_text', at, 'knowledgeFlags must be a list, not text');
  else if (!isAbsent(flags) && !Array.isArray(flags)) fail('wrong_type', at, 'knowledgeFlags must be a list');
  else if (!flags || flags.length === 0) fail(`${prefix}_without_flags`, at);
  else {
    const seen = new Set();
    flags.forEach((flag, i) => {
      const wellFormed = isObject(flag) && isText(flag.id) && (flag.knows === 0 || flag.knows === 1) && Object.keys(flag).length === 2;
      if (!wellFormed) {
        fail(`${prefix}_flag_malformed`, `${at}[${i}]`);
        return;
      }
      if (seen.has(flag.id)) fail(`${prefix}_flag_duplicate`, `${at}[${i}]`, `"${flag.id}" is flagged twice`);
      seen.add(flag.id);
      if (!known.includes(flag.id)) fail(`${prefix}_flag_unresolved`, `${at}[${i}]`, `"${flag.id}" is nobody in this chapter`);
    });
  }
  const last = ctx.skeleton.chapters.length;
  if (Number.isInteger(entry.earliestChapter) && entry.earliestChapter >= 1) {
    if (entry.earliestChapter < earliest) fail(`${prefix}_too_early`, `${path}.earliestChapter`, `may not surface before chapter ${earliest}`);
    if (entry.earliestChapter > last) fail(`${prefix}_past_end`, `${path}.earliestChapter`, `the campaign ends at chapter ${last}`);
  }
}

export function validatePerson(person, ctx) {
  const { failures, fail, chapter, slot, stop } = open('person', person, ctx, (c) => c.people);
  if (stop) return result(failures);

  if (dangling(chapter.places, person.placeId)) fail('place_unresolved', 'placeId', `"${person.placeId}" is not a place id in this chapter`);

  if (slot) {
    if (isText(person.nameId) && person.nameId !== slot.nameId) fail('name_not_dealt', 'nameId', `this slot was dealt ${slot.nameId}`);
    if (SLOT_FORMATS.person.role.values.includes(person.role) && person.role !== slot.role) fail('role_mismatch', 'role', `this slot is a ${slot.role}`);
    if (SLOT_FORMATS.person.agendaTier.values.includes(person.agendaTier) && person.agendaTier !== slot.agendaTier) fail('agenda_tier_mismatch', 'agendaTier', `this slot rolled ${slot.agendaTier}`);

    if (slot.returning && asList(ctx.gone?.npcIds).includes(slot.returning.npcId)) fail('person_dead', 'slotId');
    const secretSlot = chapter.secrets.find((s) => s.id === slot.secretSlotId) || null;
    if (secretSlot && isAbsent(person.secret)) fail('secret_missing', 'secret', `a ${slot.agendaTier} tier needs a secret`);
    if (!secretSlot && !isAbsent(person.secret)) fail('secret_forbidden', 'secret');
    if (secretSlot && isAbsent(person.mask)) fail('mask_missing', 'mask');
    if (!secretSlot && !isAbsent(person.mask)) fail('mask_forbidden', 'mask');
    if (secretSlot && isText(person.mask?.topic) && isText(person.mask?.behavior) && !maskUsable(person.mask)) fail('mask_unusable', 'mask.topic');
    if (secretSlot && isObject(person.secret)) {
      const { secretSlotId, knowledgeFlags: flags } = person.secret;
      if (isText(secretSlotId) && secretSlotId !== secretSlot.id) fail('secret_slot_mismatch', 'secret.secretSlotId', `this person's secret slot is ${secretSlot.id}`);
      checkKnowledge('secret', person.secret, 'secret', { chapter, ctx, earliest: secretSlot.earliestChapter, fail });
      if (Array.isArray(flags) && flags.length && !flags.some((f) => f?.id === slot.id && f.knows === 1)) {
        fail('secret_holder_not_flagged', 'secret.knowledgeFlags', `flag ${slot.id} as knowing it`);
      }
    }
  }
  asList(person.facts).forEach((fact, i) => {
    if (isObject(fact)) for (const [entry, path] of [[fact, `facts[${i}]`], ...asList(fact.sub).filter(isObject).map((s, j) => [s, `facts[${i}].sub[${j}]`])]) checkKnowledge('fact', entry, path, { chapter, ctx, earliest: chapter.number, fail });
  });

  if (isText(person.statBlock)) {
    const monster = monsterByKey(person.statBlock);
    const cap = chapter.encounterBudget.perEncounterCapXp;
    if (!monster) fail('monster_not_in_bestiary', 'statBlock', `"${person.statBlock}" is not a bestiary key`);
    else if (HOSTILE_ROLES.includes(person.role) && monster.xp > cap) {
      fail('monster_over_encounter_cap', 'statBlock', `${person.statBlock} is ${monster.xp} XP; one fight here may be ${cap}`);
    }
  }
  asList(person.spells).forEach((name, i) => {
    if (isText(name) && !isSpell(name)) fail('spell_not_in_catalog', `spells[${i}]`, `"${name}" is not in the spell catalog`);
  });
  return result(failures);
}

// ── Place ──────────────────────────────────────────────────────────────────

/** XP of one danger entry; 0 when it cannot be priced (its own failure names why). */
function dangerXp(danger) {
  const monster = monsterByKey(danger?.monster);
  return monster && Number.isInteger(danger.count) && danger.count > 0 ? monster.xp * danger.count : 0;
}
const placeXp = (place) => asList(place?.dangers).reduce((sum, d) => sum + dangerXp(d), 0);

export function validatePlace(place, ctx) {
  const { failures, fail, chapter, slot, stop } = open('place', place, ctx, (c) => c.places);
  if (stop) return result(failures);

  if (slot) {
    if (isText(place.nameId) && place.nameId !== slot.nameId) fail('name_not_dealt', 'nameId', `this slot was dealt ${slot.nameId}`);
    if (SLOT_FORMATS.place.type.values.includes(place.type) && place.type !== slot.type) fail('type_mismatch', 'type', `this slot is a ${slot.type}`);
  }
  if (slot?.returning && asList(ctx.gone?.placeRowIds).includes(slot.returning.rowId)) fail('place_destroyed', 'slotId');
  const { xp, perEncounterCapXp } = chapter.encounterBudget;
  asList(place.dangers).forEach((danger, i) => {
    if (isText(danger?.monster) && !monsterByKey(danger.monster)) {
      fail('monster_not_in_bestiary', `dangers[${i}].monster`, `"${danger.monster}" is not a bestiary key`);
    }
    if (dangerXp(danger) > perEncounterCapXp) fail('danger_over_encounter_cap', `dangers[${i}]`, `${dangerXp(danger)} XP; one fight here may be ${perEncounterCapXp}`);
  });
  if (placeXp(place) > xp) fail('danger_over_budget', 'dangers', `${placeXp(place)} XP of dangers; the chapter budget is ${xp}`);
  if (Array.isArray(place.dangers)) {
    if (place.dangers.length && isAbsent(place.defeatOutcomes)) fail('missing_defeat_outcomes', 'defeatOutcomes', 'say what losing a fight here can mean');
    if (!place.dangers.length && !isAbsent(place.defeatOutcomes)) fail('defeat_outcomes_not_allowed', 'defeatOutcomes');
  }
  checkDifficulties(place, chapter, fail);
  return result(failures);
}

// ── Chapter ────────────────────────────────────────────────────────────────

/** Flags the engine sets by itself, so an exit may wait on them. */
export function engineFlags(chapter, quests) {
  return [
    ...chapter.places.map((p) => `cleared:${p.id}`),
    ...asList(quests).flatMap((q) => asList(q?.objectives).filter((o) => isText(o?.id))
      .flatMap((o) => [`objective:${o.id}:achieved`, `objective:${o.id}:lost`])),
  ];
}

function checkExit(exit, chapter, fail, quests = []) {
  if (!isObject(exit) || !isText(exit.kind)) return;
  if (/refus/i.test(exit.kind) || (isText(exit.state) && /refus/i.test(exit.state))) {
    fail('exit_is_refusal', 'exit');
    return;
  }
  const rule = Object.hasOwn(EXIT_KINDS, exit.kind) ? EXIT_KINDS[exit.kind] : null;
  if (!rule) {
    fail('exit_not_checkable', 'exit.kind', `"${exit.kind}" is not one of: ${Object.keys(EXIT_KINDS).join(', ')}`);
    return;
  }
  const id = exit[rule.ref];
  const extraRef = Object.values(EXIT_KINDS).some((r) => r.ref !== rule.ref && !isAbsent(exit[r.ref]));
  const stateOk = rule.states ? rule.states.includes(exit.state) : isAbsent(exit.state);
  if (!isText(id) || !stateOk || extraRef) {
    fail('exit_not_checkable', 'exit', `${exit.kind} needs ${rule.ref}${rule.states ? ` and a state of ${rule.states.join(' or ')}` : ' and no state'}, and nothing else`);
    return;
  }
  if (rule.ref === 'item' || rule.ref === 'flag') {
    const known = rule.ref === 'item' ? !!lootItem(id) : engineFlags(chapter, quests).includes(id);
    if (!known) fail('exit_unresolved', `exit.${rule.ref}`, `"${id}" is not ${rule.ref === 'item' ? 'in the loot banks' : 'a flag the engine sets'}`);
    return;
  }
  const slots = { questId: chapter.quests, placeId: chapter.places, personId: chapter.people }[rule.ref];
  if (!hasId(slots, id)) fail('exit_unresolved', `exit.${rule.ref}`, `"${id}" is not in this chapter`);
}

/**
 * The chapter gate: the chapter's own shape, every piece it holds, and the
 * totals no single piece can see.
 *
 * @param {object} chapterPiece
 * @param {object} ctx
 * @param {{quests?:object[], people?:object[], places?:object[]}} pieces
 */
export function validateChapter(chapterPiece, ctx, pieces = {}) {
  const { failures, fail, chapter, stop } = open('chapter', chapterPiece, ctx, (c) => [c]);
  if (stop) return result(failures);

  const quests = asList(pieces?.quests);
  const people = asList(pieces?.people);
  const places = asList(pieces?.places);
  const groups = [
    { field: 'questIds', bad: 'quest_unresolved', slots: chapter.quests, filled: quests, validate: validateQuest },
    { field: 'personIds', bad: 'person_unresolved', slots: chapter.people, filled: people, validate: validatePerson },
    { field: 'placeIds', bad: 'place_unresolved', slots: chapter.places, filled: places, validate: validatePlace },
  ];
  for (const { field, bad, slots, filled, validate } of groups) {
    const ids = asList(chapterPiece[field]).filter(isText);
    if (new Set(ids).size !== ids.length) fail('duplicate_slot', field, `${field} lists an id twice`);
    for (const id of ids) if (!hasId(slots, id)) fail(bad, field, `"${id}" is not in this chapter`);
    for (const slot of slots) {
      if (!ids.includes(slot.id)) fail('slot_missing', field, `${slot.id} is required by the skeleton`);
      const copies = filled.filter((p) => p?.slotId === slot.id).length;
      if (copies === 0) fail('piece_missing', field, `${slot.id} has not been filled`);
      if (copies > 1) fail('duplicate_slot', field, `${slot.id} was filled ${copies} times`);
    }
    for (const piece of filled) {
      const checked = validate(piece, ctx);
      if (!checked.pass) {
        fail('piece_invalid', field, `${piece?.slotId ?? 'a piece'} fails: ${checked.failures.map((f) => f.code).join(', ')}`);
        failures.push(...checked.failures);
      }
    }
  }

  checkExit(chapterPiece.exit, chapter, fail, quests);

  const steps = chapterPiece.clock?.steps;
  if (Array.isArray(steps) && steps.length) {
    const rolled = chapter.clock.steps.map((s) => s.kind).join();
    if (steps.map((s) => s?.kind).join() !== rolled) fail('clock_mismatch', 'clock.steps', `the clock was rolled as: ${rolled}`);
  }

  const hostiles = people.filter((p) => HOSTILE_ROLES.includes(p?.role) && monsterByKey(p.statBlock));
  const totalXp = places.reduce((sum, p) => sum + placeXp(p), 0)
    + hostiles.reduce((sum, p) => sum + monsterByKey(p.statBlock).xp, 0);
  if (totalXp > chapter.encounterBudget.xp) fail('danger_over_budget', '', `${totalXp} XP of dangers; the chapter budget is ${chapter.encounterBudget.xp}`);

  for (const tier of LOOT_TIERS) {
    const used = quests.filter((q) => q?.reward?.tier === tier).length;
    const held = chapter.lootBudget.tiers[tier];
    if (used > held) fail('loot_over_budget', '', `${used} ${tier} rewards; the chapter budget holds ${held}`);
  }

  // One monster may not stand in for two required encounters. Exact monsters
  // claim theirs first, so a caster requirement cannot take them.
  const present = [
    ...places.flatMap((p) => asList(p?.dangers).filter((d) => dangerXp(d) > 0).map((d) => ({ key: d.monster, left: d.count }))),
    ...hostiles.map((p) => ({ key: p.statBlock, left: 1 })),
  ];
  const required = [
    ...chapter.requiredEncounters.filter((r) => r.kind === 'monster'),
    ...chapter.requiredEncounters.filter((r) => r.kind !== 'monster'),
  ];
  for (const need of required) {
    const match = present.find((p) => p.left > 0 && satisfiesEncounter(need, p.key));
    if (match) match.left--;
    else fail('required_encounter_missing', '', `${need.id} requires ${need.monster || need.kind}`);
  }
  return result(failures);
}

// ── Skeleton ───────────────────────────────────────────────────────────────

/**
 * Recheck a skeleton against the campaign inputs; nothing it says is trusted.
 * campaign: { year, region, levelRange }
 */
export function validateSkeleton(skeleton, campaign) {
  const { failures, fail } = collector('skeleton');
  const whole = isObject(skeleton) && Array.isArray(skeleton.chapters) && skeleton.chapters.length > 0
    && skeleton.chapters.every((c) => isObject(c) && isObject(c.levelBand) && isObject(c.encounterBudget) && isObject(c.checkBand));
  if (!whole) {
    fail('not_an_object', '');
    return result(failures);
  }
  for (const [where, part] of [['', skeleton], ...skeleton.chapters.map((c) => [c.id, c])]) {
    if (part.year !== campaign.year) fail('year_mismatch', where, `${part.year} is not the campaign year ${campaign.year}`);
    if (part.region !== campaign.region) fail('region_mismatch', where, `"${part.region}" is not the campaign region`);
  }
  let next = campaign.levelRange.min;
  let tiled = true;
  for (const { levelBand } of skeleton.chapters) {
    if (levelBand.min !== next || !(levelBand.max >= levelBand.min)) tiled = false;
    next = levelBand.max + 1;
  }
  if (!tiled || next !== campaign.levelRange.max + 1) {
    fail('bands_do_not_tile', 'chapters');
    return result(failures);
  }
  for (const c of skeleton.chapters) {
    const budget = c.encounterBudget;
    const xpWrong = !budget.fixed && budget.xp !== chapterBudgetXp(c.levelBand, skeleton.partySize);
    const capWrong = !budget.capFixed && budget.perEncounterCapXp !== encounterCapXp(c.levelBand, skeleton.partySize);
    if (xpWrong || capWrong) fail('budget_mismatch', c.id);
    const band = checkBandForLevel(c.levelBand.max);
    if (c.checkBand.min !== band.min || c.checkBand.max !== band.max) fail('check_band_mismatch', c.id);
  }
  return result(failures);
}

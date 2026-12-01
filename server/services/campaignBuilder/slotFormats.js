/**
 * Slot formats: the fixed shape of each piece of a campaign, as data.
 *
 * Field spec: { type, required, values?, min?, minItems?, of?, fields? }
 *   text     a non-blank string
 *   integer  a whole number (min?)
 *   boolean
 *   list     an array of `of` (minItems?)
 *   object   nested `fields`
 *   any      the validator's own rules judge it
 * A field not listed here is rejected, so a price, a date or a stray note
 * cannot ride in unseen.
 */
import { AGENDA_TIERS, ALIGNMENTS, APPROACH_METHODS, CHECK_NAMES, CLOCK_KINDS, CONTENT_TAGS, DEFEAT_OUTCOMES, LOOT_TIERS, PERSON_ROLES, PLACE_TYPES } from './catalogs.js';

const text = (extra = {}) => ({ type: 'text', required: true, ...extra });
const integer = (extra = {}) => ({ type: 'integer', required: true, ...extra });
const list = (of, extra = {}) => ({ type: 'list', required: true, of, ...extra });
const object = (fields, extra = {}) => ({ type: 'object', required: true, fields, ...extra });

const COMMON = {
  slotId: text(),
  year: integer(),
  region: text(),
  template: { type: 'boolean', required: false },
};

const CHECKS = list(object({ check: text({ values: CHECK_NAMES }), dc: integer(), purpose: text() }), { required: false });

/** knowledgeFlags is judged by the validator, which names a missing or malformed flag precisely. */
const KNOWN = {
  text: text(),
  knowledgeFlags: { type: 'any', required: false },
  earliestChapter: integer({ min: 1 }),
};
/** A fact may carry facts of its own, each with its own flags (one level deep). */
export const FACT_FIELDS = { ...KNOWN, sub: list(object(KNOWN), { required: false }) };
export const SECRET_FIELDS = { secretSlotId: text(), ...KNOWN };
/** The public half of a secret: the subject avoided, and what is noticed when it comes up. */
export const MASK_FIELDS = { topic: text(), behavior: text() };

export const APPROACH_STATUSES = ['open', 'refused'];

/** Story facts a chapter may end on, and what each one names. */
export const EXIT_KINDS = {
  quest_state: { ref: 'questId', states: ['resolved', 'failed'] },
  place_reached: { ref: 'placeId', states: null },
  person_state: { ref: 'personId', states: ['dead', 'fled'] },
  item_held: { ref: 'item', states: null },
  flag_set: { ref: 'flag', states: null },
};

/**
 * What settles a quest, checked by the engine; every entry must hold.
 * at_place counts only while the party is there, so it can mean "go back".
 */
export const RESOLUTION_KINDS = {
  place_cleared: 'placeId',
  at_place: 'placeId',
  item_held: 'item',
  person_dead: 'personId',
  objective_achieved: 'objectiveId',
};
export const OBJECTIVE_KINDS = ['item', 'person', 'alarm'];
const DEFEATS = list(text({ values: DEFEAT_OUTCOMES }), { required: false, minItems: 1 });

export const SLOT_FORMATS = {
  quest: {
    ...COMMON,
    title: text(),
    giverId: text(),
    placeId: text(),
    beginning: text(),
    middle: text(),
    end: text(),
    // A refused approach stays on record as 'refused'; a new one is added to
    // the same quest (Zach, 2026-11-29: refusal means re-approach).
    approaches: list(object({
      id: text(),
      description: text(),
      method: text({ values: APPROACH_METHODS }),
      status: text({ required: false, values: APPROACH_STATUSES }),
      // What this way of asking demands besides the job itself.
      demands: list(text({ values: CONTENT_TAGS }), { required: false }),
    }), { minItems: 1 }),
    // What the quest asks the player to do.
    contentTags: list(text({ values: CONTENT_TAGS }), { minItems: 1 }),
    refusalBranch: { type: 'any', required: false },
    reward: object({
      tier: text({ values: LOOT_TIERS }),
      items: list(text(), { required: false }),
      goldEach: integer({ required: false, min: 0 }),
    }),
    resolution: list(object({
      kind: text({ values: Object.keys(RESOLUTION_KINDS) }),
      placeId: text({ required: false }),
      personId: text({ required: false }),
      item: text({ required: false }),
      objectiveId: text({ required: false }),
    }), { minItems: 1 }),
    // Won or lost on their own, whatever the fight's result.
    objectives: list(object({
      id: text(),
      kind: text({ values: OBJECTIVE_KINDS }),
      placeId: text(),
      description: text(),
      item: text({ required: false }),
      personId: text({ required: false }),
      deadlineRounds: integer({ required: false, min: 1 }),
      onLostBecomes: text({ required: false }),
      required: { type: 'boolean', required: false },
    }), { required: false }),
    defeatOutcomes: DEFEATS,
    levelBand: object({ min: integer(), max: integer() }),
    checks: CHECKS,
  },
  person: {
    ...COMMON,
    nameId: text(),
    role: text({ values: PERSON_ROLES }),
    alignment: text({ values: ALIGNMENTS }),
    motivation: text(),
    agendaTier: text({ values: AGENDA_TIERS }),
    secret: object(SECRET_FIELDS, { required: false }),
    mask: object(MASK_FIELDS, { required: false }),
    facts: list(object(FACT_FIELDS)),
    placeId: text(),
    statBlock: text({ required: false }),
    spells: list(text(), { required: false }),
  },
  place: {
    ...COMMON,
    nameId: text(),
    type: text({ values: PLACE_TYPES }),
    description: text(),
    dangers: list(object({ monster: text(), count: integer({ min: 1 }), wave: integer({ required: false, min: 1 }) })),
    // Once this many have died here, the rest flee.
    fleeAfterKills: integer({ required: false, min: 1 }),
    defeatOutcomes: DEFEATS,
    features: list(text()),
    checks: CHECKS,
  },
  chapter: {
    ...COMMON,
    title: text(),
    summary: text(),
    questIds: list(text(), { minItems: 1 }),
    personIds: list(text(), { minItems: 1 }),
    placeIds: list(text(), { minItems: 1 }),
    exit: object({
      kind: text(),
      questId: text({ required: false }),
      placeId: text({ required: false }),
      personId: text({ required: false }),
      item: text({ required: false }),
      flag: text({ required: false }),
      state: text({ required: false }),
    }),
    clock: object({
      situation: text(),
      steps: list(object({ kind: text({ values: CLOCK_KINDS }), consequence: text() }), { minItems: 1 }),
      consequenceExit: text(),
    }),
  },
};

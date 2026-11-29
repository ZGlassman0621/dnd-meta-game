/**
 * Template fallbacks: a plain, valid filling for any slot, from skeleton data
 * alone. The planner uses one when the model cannot fill a slot in its set
 * tries. Every template passes its own validator (tested). Text is marked
 * "[template]" and each piece carries `template: true`, so nobody mistakes it
 * for written content.
 */
import { assignEncounter } from '../dungeonContentService.js';
import { DANGER_SITE_TYPES, MONSTERS, encounterCandidates } from './catalogs.js';
import { createRoller } from './seededRoller.js';
import { chapterOf } from './skeleton.js';

const T = '[template]';

function chapterFor(ctx) {
  const chapter = chapterOf(ctx.skeleton, ctx.chapter);
  if (!chapter) throw new TypeError(`campaign template: chapter ${ctx.chapter} is not in the skeleton`);
  return chapter;
}

function slotIn(slots, slotId) {
  const slot = slots.find((s) => s.id === slotId);
  if (!slot) throw new TypeError(`campaign template: no such slot "${slotId}"`);
  return slot;
}

const nameOf = (chapter, slot) => chapter.names.find((n) => n.id === slot.nameId).name;
const common = (chapter, slotId) => ({ slotId, year: chapter.year, region: chapter.region, template: true });

export function templateQuest(ctx, slotId) {
  const chapter = chapterFor(ctx);
  const slot = slotIn(chapter.quests, slotId);
  const index = chapter.quests.indexOf(slot);
  const giver = chapter.people.find((p) => p.role === 'patron') || chapter.people[index % chapter.people.length];
  const place = chapter.places[index % chapter.places.length];
  const who = nameOf(chapter, giver);
  const at = nameOf(chapter, place);
  const quest = {
    ...common(chapter, slot.id),
    title: `${T} Trouble at ${at}`,
    giverId: giver.id,
    placeId: place.id,
    beginning: `${T} ${who} asks for help with trouble at ${at}.`,
    middle: `${T} The trouble at ${at} is found and faced.`,
    end: `${T} The trouble at ${at} is settled, one way or another.`,
    approaches: [{ id: `${slot.id}-a1`, description: `${T} ${who} asks in person.`, status: 'open' }],
    reward: { tier: slot.lootTier },
    levelBand: { min: chapter.levelBand.min, max: chapter.levelBand.max },
  };
  if (slot.refusable) quest.refusalBranch = `${T} ${who} turns elsewhere, and the trouble at ${at} goes on without help.`;
  return quest;
}

export function templatePerson(ctx, slotId) {
  const chapter = chapterFor(ctx);
  const slot = slotIn(chapter.people, slotId);
  const place = chapter.places[chapter.people.indexOf(slot) % chapter.places.length];
  const person = {
    ...common(chapter, slot.id),
    nameId: slot.nameId,
    role: slot.role,
    alignment: 'True Neutral',
    motivation: `${T} Looks after their own interests.`,
    agendaTier: slot.agendaTier,
    facts: [],
    placeId: place.id,
  };
  const secret = chapter.secrets.find((s) => s.id === slot.secretSlotId);
  if (secret) {
    person.secret = {
      secretSlotId: secret.id,
      text: secret.tier === 'significant'
        ? `${T} Hides something that would change how others see them.`
        : `${T} Has a private reason for what they do.`,
      knowledgeFlags: [{ id: slot.id, knows: 1 }, ...(ctx.characterIds || ['pc']).map((id) => ({ id, knows: 0 }))],
      earliestChapter: secret.earliestChapter,
    };
  }
  return person;
}

/**
 * Dangers for every place in a chapter, worked out together so the total stays
 * inside the chapter budget: required encounters first, then what is left is
 * shared among the dangerous sites through the dungeon's own encounter filler.
 */
function chapterDangers(ctx, chapter) {
  const { xp, perEncounterCapXp } = chapter.encounterBudget;
  const dangers = Object.fromEntries(chapter.places.map((p) => [p.id, []]));
  let left = xp;
  for (const need of chapter.requiredEncounters) {
    const [cheapest] = encounterCandidates(need, perEncounterCapXp);
    left -= cheapest.xp;
    dangers[need.placeId].push({ monster: cheapest.key, count: 1 });
  }
  const sites = chapter.places.filter((p) => DANGER_SITE_TYPES.includes(p.type));
  const roller = createRoller(ctx.skeleton.seed);
  for (const site of sites) {
    const share = Math.min(Math.floor(left / sites.length), perEncounterCapXp);
    let n = 0;
    const encounter = assignEncounter({ key: site.id, encounterBudgetXp: share }, {
      catalog: MONSTERS,
      pickFn: (list) => roller.pick(`template|${site.id}|${n++}`, list),
    });
    for (const m of encounter?.monsters || []) dangers[site.id].push({ monster: m.key, count: m.count });
  }
  return dangers;
}

export function templatePlace(ctx, slotId) {
  const chapter = chapterFor(ctx);
  const slot = slotIn(chapter.places, slotId);
  return {
    ...common(chapter, slot.id),
    nameId: slot.nameId,
    type: slot.type,
    description: `${T} A place of type ${slot.type}, called ${nameOf(chapter, slot)}.`,
    dangers: chapterDangers(ctx, chapter)[slot.id],
    features: [`${T} Nothing out of the ordinary.`],
  };
}

export function templateChapter(ctx) {
  const chapter = chapterFor(ctx);
  return {
    ...common(chapter, chapter.id),
    title: `${T} Chapter ${chapter.number}`,
    summary: `${T} Trouble around ${nameOf(chapter, chapter.places[0])} comes to a head.`,
    questIds: chapter.quests.map((q) => q.id),
    personIds: chapter.people.map((p) => p.id),
    placeIds: chapter.places.map((p) => p.id),
    exit: { kind: 'quest_state', questId: chapter.quests[0].id, state: 'resolved' },
  };
}

/** Every piece of a chapter from templates. */
export function templateChapterPieces(ctx) {
  const chapter = chapterFor(ctx);
  return {
    chapter: templateChapter(ctx),
    quests: chapter.quests.map((q) => templateQuest(ctx, q.id)),
    people: chapter.people.map((p) => templatePerson(ctx, p.id)),
    places: chapter.places.map((p) => templatePlace(ctx, p.id)),
  };
}

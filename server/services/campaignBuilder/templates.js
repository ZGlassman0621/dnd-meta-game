/**
 * Template fallbacks: a plain, valid filling for any slot, from skeleton data
 * alone. The planner uses one when the model cannot fill a slot in its set
 * tries. Every template passes its own validator (tested). Text is marked
 * "[template]" and each piece carries `template: true`, so nobody mistakes it
 * for written content.
 */
import { assignEncounter } from '../dungeonContentService.js';
import { DANGER_SITE_TYPES, MONSTERS, encounterCandidates, fightTag, isSentient, monsterByKey, openTags } from './catalogs.js';
import { templateMask } from './masks.js';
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
    approaches: [{ id: `${slot.id}-a1`, description: `${T} ${who} asks in person.`, method: PLAINEST_FIRST[0], status: 'open' }],
    reward: { tier: slot.lootTier },
    levelBand: { min: chapter.levelBand.min, max: chapter.levelBand.max },
  };
  const dangers = chapterDangers(ctx, chapter)[place.id];
  Object.assign(quest, settledAt(place.id, dangers, ctx.refusedLines));
  if (DANGER_SITE_TYPES.includes(place.type)) quest.defeatOutcomes = defeatsFor(dangers);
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
    person.mask = templateMask();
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

/** What losing to these dangers can mean: beasts kill or drive off; people also bargain. */
export function defeatsFor(dangers) {
  const people = dangers.some((d) => isSentient(monsterByKey(d.monster)));
  return people ? ['death', 'captured', 'robbed', 'driven_off', 'spared'] : ['death', 'driven_off'];
}

/**
 * How a quest at a place is settled, and what that asks: by beating what is there,
 * or, when there is nothing or the player has refused that kind of job, by going.
 */
export function settledAt(placeId, dangers, refusedLines = [], tags = null) {
  const lines = refusedLines || [];
  const tag = fightTag(dangers);
  const byForce = dangers.length > 0 && openTags(lines).includes(tag);
  const own = tags || (byForce ? [tag] : [openTags(lines)[0]]);
  return {
    resolution: [{ kind: byForce ? 'place_cleared' : 'at_place', placeId }],
    contentTags: [...new Set([...own, ...(byForce ? [tag] : [])])],
  };
}

/** Every way of asking, plainest first. */
const PLAINEST_FIRST = ['negotiation', 'trade', 'aid', 'investigation', 'magic', 'stealth', 'deceit', 'violence'];

/** Ways of asking not yet refused for a quest, plainest first. Empty when all eight have been. */
export function openMethods(refused = []) {
  return PLAINEST_FIRST.filter((m) => !(refused || []).includes(m));
}

/** A fresh way for a refused quest to come back. */
export function templateApproach(questSlotId, n, who, method) {
  return { id: `${questSlotId}-a${n}`, description: `${T} ${who} tries another way to ask.`, method, status: 'open' };
}

export function templatePlace(ctx, slotId) {
  const chapter = chapterFor(ctx);
  const slot = slotIn(chapter.places, slotId);
  const dangers = chapterDangers(ctx, chapter)[slot.id];
  return {
    ...common(chapter, slot.id),
    nameId: slot.nameId,
    type: slot.type,
    description: `${T} A place of type ${slot.type}, called ${nameOf(chapter, slot)}.`,
    dangers,
    ...(dangers.length ? { defeatOutcomes: defeatsFor(dangers) } : {}),
    features: [`${T} Nothing out of the ordinary.`],
  };
}

const CLOCK_TEXT = {
  rumor: 'a rumor goes round that the trouble is getting worse',
  spoiled_goods: 'some goods have spoiled',
  price_change: 'prices have gone up',
  people_leave: 'someone has packed up and left',
  closed_door: 'a door that stood open is now shut',
  sign_of_trouble: 'there is a fresh sign of the trouble',
};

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
    clock: {
      situation: `${T} The trouble around ${nameOf(chapter, chapter.places[0])} gets worse if nobody acts.`,
      steps: chapter.clock.steps.map((s) => ({ kind: s.kind, consequence: `${T} Around ${nameOf(chapter, chapter.places[0])}, ${CLOCK_TEXT[s.kind]}.` })),
      consequenceExit: `${T} Nobody acted in time, and the trouble runs its course.`,
    },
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

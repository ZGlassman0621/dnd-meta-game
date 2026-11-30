/**
 * The campaign's spine, and how a chapter's skeleton entry is settled against what
 * happened before it is written (docs/pm/campaign-rolling-build). Pure and seeded:
 * no model, no database.
 *
 *   wants      what the skeleton, rolled before play, expects back: the
 *              antagonist, and sometimes the place an earlier chapter started in.
 *              Somebody dead or somewhere destroyed is rolled again from the seed,
 *              so whoever writes the chapter only ever sees a consistent skeleton.
 *   threads    what later chapters owe the earlier ones. Each chapter built must
 *              take up at least one, may close one, and answers for every other by
 *              carrying it with a stated earliest chapter. One left out fails the
 *              build by its name.
 */
import { DANGER_SITE_TYPES, SETTLEMENT_TYPES } from './catalogs.js';
import { createRoller } from './seededRoller.js';
import { createNameDealer, rebaseChapter } from './skeleton.js';

export const THREAD_FAILURES = Object.freeze({
  'thread.dropped': 'an open thread is neither taken up nor carried to a chapter that exists',
  'thread.no_reference': 'the chapter takes up no open thread',
  'thread.not_open': 'the chapter answers for a thread that is not open',
  'thread.person_absent': 'the chapter takes up a thread whose person is not in it',
  'thread.closed_early': 'the chapter closes a thread before its earliest chapter',
  'thread.two_closed': 'the chapter closes more than one thread',
});

/** Threads about somebody: taking one up means they are there. */
const PERSONAL = ['antagonist', 'secret', 'debt', 'promise'];
const nameEntry = (chapter, slot) => chapter.names.find((n) => n.id === slot.nameId);

/** What chapter `number` expects back. Nothing is owed to chapter 1. */
export function wantsFor(chapter, { number, seed, homes = [] }) {
  if (number < 2) return [];
  const roller = createRoller(seed);
  const at = (label) => `c${number}|wants|${label}`;
  const wants = [];
  const rival = chapter.people.find((p) => p.role === 'rival' && p.origin === 'rolled') || chapter.people.find((p) => p.role === 'enemy' && p.origin === 'rolled');
  if (rival && (number === 2 || roller.die(at('antagonist'), 2) === 1)) wants.push({ kind: 'antagonist', slotId: rival.id });
  const spot = chapter.places.find((p) => SETTLEMENT_TYPES.includes(p.type) && p.origin === 'rolled') || chapter.places.find((p) => !DANGER_SITE_TYPES.includes(p.type) && p.origin === 'rolled');
  if (spot && homes.length && roller.die(at('home'), 2) === 1) wants.push({ kind: 'place', slotId: spot.id, was: roller.pick(at('whichHome'), homes) });
  return wants;
}

/** Give every chapter of a fresh skeleton its wants. `startId` is the place chapter 1 starts in. */
export function addSpine(skeleton, startId) {
  for (const chapter of skeleton.chapters) chapter.wants = wantsFor(chapter, { number: chapter.number, seed: skeleton.seed, homes: [startId] });
  return skeleton;
}

/** The arc threads every campaign opens with, and the earliest chapter each may close in. */
export function rollArcs(seed, total) {
  const roller = createRoller(seed);
  const capped = (n) => Math.min(total, n);
  return {
    antagonist: capped(1 + roller.die('arc|antagonist', 3)),
    situation: capped(1 + roller.die('arc|situation', 3)),
    secret: capped(1 + roller.die('arc|secret', 4)),
  };
}

// ── The skeleton, against what happened ────────────────────────────────────

/** Deal a slot again: somebody or somewhere new, from the seed. */
function dealAgain(chapter, slot, kind, { seed, usedNames }) {
  const dealt = createNameDealer(createRoller(seed), [...usedNames, ...chapter.names.map((n) => n.name)])(`c${chapter.number}|reroll|${slot.id}`, kind);
  Object.assign(nameEntry(chapter, slot), { source: 'xanathar', fixed: false, ...dealt });
  if (kind === 'person') Object.assign(slot, { species: dealt.species, gender: dealt.gender });
}

function bindPerson(chapter, slot, person) {
  chapter.secrets = chapter.secrets.filter((s) => s.holderId !== slot.id);
  Object.assign(nameEntry(chapter, slot), { source: 'returning', fixed: true, name: person.name, table: null, species: person.species, gender: person.gender });
  // Their secret, if they have one, is already planted: no second one is rolled.
  Object.assign(slot, { role: person.role, species: person.species, gender: person.gender, recruitable: !!person.recruitable, agendaTier: 'surface', secretSlotId: null, returning: { npcId: person.npcId, rowId: person.rowId } });
}

function bindPlace(chapter, slot, place) {
  Object.assign(nameEntry(chapter, slot), { source: 'returning', fixed: true, name: place.name, table: null });
  Object.assign(slot, { type: place.type, returning: { rowId: place.rowId, locationId: place.locationId } });
}

/**
 * Settle a chapter's skeleton entry: level-dependent numbers from the character's
 * actual level, wants met or rolled again, and the people its threads need.
 *
 * @param {object} input
 *   level, partySize   as they are now
 *   antagonist         { npcId, rowId, name, role, species, gender, available } or null
 *   homes              { [slotId]: { rowId, locationId, name, type, available } }
 *   cast               people the threads bring back: [{ npcId, rowId, name, ... }]
 *   usedNames          names that belong to somebody already
 */
export function settleChapter(planned, { seed, level, partySize, antagonist = null, homes = {}, cast = [], usedNames = [] }) {
  const min = Math.min(20, Math.max(1, level));
  const band = { min, max: Math.min(20, min + (planned.levelBand.max - planned.levelBand.min)), fixed: false };
  const chapter = rebaseChapter(planned, { band, partySize, seed });
  const rerolled = [];
  for (const want of chapter.wants || []) {
    if (want.kind === 'antagonist') {
      const slot = chapter.people.find((p) => p.id === want.slotId);
      if (antagonist?.available) bindPerson(chapter, slot, antagonist);
      else {
        dealAgain(chapter, slot, 'person', { seed, usedNames });
        rerolled.push({ slotId: slot.id, wanted: antagonist?.name ?? null });
      }
    } else {
      const slot = chapter.places.find((p) => p.id === want.slotId);
      const home = homes[want.was];
      if (home?.available) bindPlace(chapter, slot, home);
      else {
        dealAgain(chapter, slot, 'place', { seed, usedNames });
        rerolled.push({ slotId: slot.id, wanted: home?.name ?? want.was });
      }
    }
  }
  for (const person of cast) {
    if (chapter.people.some((p) => p.returning?.npcId === person.npcId)) continue;
    const open = chapter.people.filter((p) => !p.returning && p.origin === 'rolled' && p.role !== 'patron');
    const slot = open.find((p) => p.role === person.role) || open.at(-1);
    if (!slot) break;
    bindPerson(chapter, slot, person);
  }
  return { chapter, rerolled };
}

// ── Threads ────────────────────────────────────────────────────────────────

const isDue = (t, number) => Number.isInteger(t.earliestChapter) && t.earliestChapter <= number;

/**
 * What chapter `number` does about every open thread. Deterministic.
 * A thread with no chapter left that could take it up gets no answer here, and
 * validateThreads then fails the build by its name.
 *
 * @param {object} input
 *   open            [{ id, slotId, kind, npcId, earliestChapter }]
 *   total           chapters in the campaign
 *   company         npc ids travelling with the party (no slot needed)
 *   room            how many people may come back
 *   antagonistBound true when the skeleton already brings the antagonist
 */
export function planThreads({ open, number, total, company = [], room = 0, antagonistBound = false }) {
  const last = number >= total;
  const plan = [];
  const cast = [];
  const usable = open.filter((t) => Number.isInteger(t.earliestChapter) && t.earliestChapter <= total);
  const closing = usable.filter((t) => ['hook', 'antagonist', 'situation'].includes(t.kind) && isDue(t, number) && (t.kind !== 'antagonist' || antagonistBound))
    .sort((a, b) => ['hook', 'antagonist', 'situation'].indexOf(a.kind) - ['hook', 'antagonist', 'situation'].indexOf(b.kind) || a.id - b.id)[0] || null;
  const rank = { antagonist: 0, promise: 1, debt: 2, hook: 3, secret: 4, situation: 5 };
  for (const t of [...usable].sort((a, b) => rank[a.kind] - rank[b.kind] || a.earliestChapter - b.earliestChapter || a.id - b.id)) {
    const use = t === closing ? 'closes' : 'referenced';
    const withUs = t.npcId !== null && (company.includes(t.npcId) || cast.includes(t.npcId) || (t.kind === 'antagonist' && antagonistBound));
    const wanted = last || isDue(t, number);
    if (!PERSONAL.includes(t.kind)) plan.push({ id: t.id, use, earliestChapter: t.earliestChapter });
    else if (withUs) plan.push({ id: t.id, use, earliestChapter: t.earliestChapter });
    else if (t.npcId !== null && wanted && cast.length < room) {
      cast.push(t.npcId);
      plan.push({ id: t.id, use, earliestChapter: t.earliestChapter });
    } else if (last || (t.npcId === null && wanted)) plan.push({ id: t.id, use: 'referenced', earliestChapter: t.earliestChapter });
    else plan.push({ id: t.id, use: 'carried', earliestChapter: Math.max(t.earliestChapter, number + 1) });
  }
  // Nothing taken up, and nobody due: the thread that comes due first comes early.
  if (plan.length && plan.every((p) => p.use === 'carried') && room > 0) {
    const early = plan.map((p) => open.find((t) => t.id === p.id)).filter((t) => t.npcId !== null).sort((a, b) => a.earliestChapter - b.earliestChapter || a.id - b.id)[0];
    if (early) {
      cast.push(early.npcId);
      plan.find((p) => p.id === early.id).use = 'referenced';
    }
  }
  return { plan, cast };
}

/** Does this chapter answer for every open thread? { pass, failures: [{ code, thread, message }] } */
export function validateThreads({ open, plan, number, total, present = [], company = [] }) {
  const failures = [];
  const fail = (code, thread) => failures.push({ code, thread: thread ?? null, message: `${thread ? `${thread}: ` : ''}${THREAD_FAILURES[code]}` });
  const list = Array.isArray(plan) ? plan : [];
  const last = number >= total;
  for (const t of open) {
    const answer = list.find((p) => p?.id === t.id);
    if (!answer) { fail('thread.dropped', t.slotId); continue; }
    if (answer.use === 'carried') {
      if (!Number.isInteger(answer.earliestChapter) || answer.earliestChapter <= number || answer.earliestChapter > total) fail('thread.dropped', t.slotId);
      continue;
    }
    if (answer.use === 'closes' && !isDue(t, number)) fail('thread.closed_early', t.slotId);
    if (!last && PERSONAL.includes(t.kind) && t.npcId !== null && !present.includes(t.npcId) && !company.includes(t.npcId)) fail('thread.person_absent', t.slotId);
  }
  for (const p of list) if (!open.some((t) => t.id === p?.id)) fail('thread.not_open', String(p?.id));
  if (!list.some((p) => ['referenced', 'closes'].includes(p?.use) && open.some((t) => t.id === p.id))) fail('thread.no_reference');
  if (list.filter((p) => p?.use === 'closes').length > 1) fail('thread.two_closed');
  return { pass: failures.length === 0, failures };
}

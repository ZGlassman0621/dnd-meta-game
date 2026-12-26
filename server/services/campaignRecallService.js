/**
 * Recall in play (docs/pm/recall-in-play, 2026-12-16): the ledger's past, chosen
 * for this scene and handed to the DM inside the chapter block.
 *
 * Read only. It never writes, never asks a model, and reads no summary, so
 * nothing a summary says can change a record. The same ledger and scene always
 * give the same block.
 *
 * Every ledger event gets a verdict, in this order: may this prompt know it
 * (audience, speakers, the room), does it bear on the scene (recorded ids, never
 * a name match), and does it fit. A record is one subject's events told in order,
 * and it goes in whole or not at all.
 *
 * A campaign that is not row-built has no ledger, and so no recall.
 */
import { dbAll, dbGet } from '../database.js';
import { estimateTokens } from '../utils/contextManager.js';
import { heroReturnWords, readLedger } from './campaignLedgerService.js';
import { PC, presence } from './campaignKnowledgeService.js';
import { getClock } from './scheduleService.js';

export const RECALL_OPEN = '--- RECORDED PAST (engine record) ---';
export const RECALL_CLOSE = '--- END RECORDED PAST ---';
/** What one prompt gives the past. Builder's number, not a game rule. */
export const MAX_RECALL_TOKENS = 1200;

const RULES = 'These happened and are on record, each with when. A finished thing stays finished: never play it again as happening now. Somebody recorded as already met is not met for the first time. What is still owed is still owed. Where a summary, memory or note elsewhere disagrees with this record, this record is right. "Known to" says who knows a thing; nobody else does. A line with no such note is common knowledge. This is not everything that ever happened.';

/** Which subject an event is part of. Null when another part of the prompt carries it, or none should. */
function subjectOf(e, places) {
  if (['person_met', 'person_joined', 'person_departed', 'person_fled', 'person_died', 'person_returned'].includes(e.type)) return `person:${e.npc_id}`;
  if (e.type === 'hero_returned') return 'hero:pc';
  if (['quest_offered', 'quest_accepted', 'approach_refused', 'quest_refused', 'quest_lapsed', 'quest_resolved', 'quest_failed', 'word_reached'].includes(e.type)) return `quest:${e.subject_id}`;
  // A place keeps one identity across chapters: its location, not the chapter's row.
  if (['place_discovered', 'place_entered', 'place_cleared', 'place_destroyed'].includes(e.type)) return `place:${places.get(Number(e.subject_id))?.locationId ?? `row${e.subject_id}`}`;
  if (['item_acquired', 'item_lost'].includes(e.type)) return `item:${String(e.subject_name).toLowerCase()}`;
  if (['promise_made', 'promise_kept', 'promise_broken'].includes(e.type)) return `promise:${e.detail.promiseId}`;
  if (e.type === 'debt_incurred') return `debt:${e.detail.costId}`;
  if (['secret_surfaced', 'secret_pressed'].includes(e.type)) return `secret:${e.subject_id}`;
  if (['chapter_began', 'chapter_advanced'].includes(e.type)) return `chapter:${e.subject_id}`;
  if (e.type === 'line_refused') return `line:${e.detail.tag}`;
  return null;
}

const ELSEWHERE = { fact_told: 'delivered_elsewhere', fact_witnessed: 'delivered_elsewhere', clock_ticked: 'delivered_elsewhere', clock_step_told: 'delivered_elsewhere', session_began: 'provenance_only', session_ended: 'provenance_only' };

/** Why this prompt may not have an event, or null when it may. */
function scopeRefusal(e, { voices, opening, present }) {
  if (e.audience === 'secret') return 'scope:engine_only';
  if (e.audience === 'public') return null;
  if (voices.length) return voices.every((v) => e.knownTo.includes(v)) ? null : 'scope:speaker';
  if (!e.knownTo.includes(PC)) return 'scope:player_does_not_know';
  // Nobody is speaking. What came out about a secret, and anything a session opens
  // on, needs everybody in the room to know it already.
  if ((opening || e.type.startsWith('secret_')) && !present.every((id) => e.knownTo.includes(id))) return 'scope:room';
  return null;
}

/** The game's wording for a day gone by; null when the day is not recorded. */
export function agoWords(gameDay, today) {
  if (gameDay === null || today === null) return null;
  const ago = today - gameDay;
  return ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`;
}

/** The game's wording for a day something is owed by. */
export function dueWords(day, today) {
  if (!Number.isInteger(day) || today === null) return '';
  const left = day - today;
  return left > 1 ? ` Due in ${left} days.` : left === 1 ? ' Due tomorrow.' : left === 0 ? ' Due today.' : ` Overdue by ${-left} day${left === -1 ? '' : 's'}.`;
}

/** Words of the record as data: one line, nothing that reads as a marker or a fence. Never shortened. */
const clean = (text) => String(text ?? '').replace(/[<>[\]{}`]/g, '').replace(/---+/g, '-').replace(/\s+/g, ' ').trim();

async function sceneOf(campaignId) {
  const here = await presence(campaignId);
  const rows = await dbAll(`SELECT p.npc_id, p.name, p.role, c.number FROM chapter_people p JOIN campaign_chapters c ON c.id = p.chapter_id
    WHERE p.campaign_id = ? ORDER BY c.number, p.id`, [campaignId]);
  const people = new Map();
  for (const p of rows) people.set(Number(p.npc_id), { name: p.name, role: p.role, first: people.get(Number(p.npc_id))?.first ?? p.number });
  const places = new Map((await dbAll('SELECT id, name, location_id FROM chapter_places WHERE campaign_id = ?', [campaignId]))
    .map((p) => [Number(p.id), { name: p.name, locationId: p.location_id }]));
  const quests = new Map((await dbAll(`SELECT q.id, q.state, q.place_id, p.npc_id FROM chapter_quests q LEFT JOIN chapter_people p ON p.id = q.giver_person_id
    WHERE q.chapter_id = ?`, [here.chapter?.id ?? -1])).map((q) => [Number(q.id), q]));
  return { here, people, places, quests, today: (await getClock(campaignId)).day };
}

function teller({ people, today }, events) {
  const names = new Map();
  const nameIds = new Map();
  for (const [id, p] of people) names.set(id, p);
  for (const e of events) if (e.npc_id !== null && !names.has(Number(e.npc_id)) && e.type.startsWith('person_')) names.set(Number(e.npc_id), { name: e.subject_name, role: null, first: e.chapter_number });
  for (const [id, p] of names) {
    const key = p.name.toLowerCase();
    nameIds.set(key, [...(nameIds.get(key) || []), id]);
  }
  /** Two people of one name are told apart, never run together. */
  const person = (id, fallback) => {
    const p = names.get(Number(id));
    if (!p) return clean(fallback);
    if ((nameIds.get(p.name.toLowerCase()) || []).length < 2) return `${clean(p.name)}${p.role ? ` (${clean(p.role)})` : ''}`;
    return `${clean(p.name)} (the ${clean(p.role || 'one')} first known in chapter ${p.first}; not the other ${clean(p.name)})`;
  };
  const sessions = [...new Set(events.filter((e) => e.type === 'session_began').map((e) => e.detail.session))].sort((a, b) => a - b);
  const when = (e) => {
    const time = agoWords(e.game_day, today) ?? 'day not recorded';
    const session = sessions.indexOf(e.detail.session);
    return `${time}, chapter ${e.chapter_number ?? '?'}${session < 0 ? '' : `, session ${session + 1}`}`;
  };
  const known = (e, text) => {
    if (e.audience !== 'person') return text;
    const who = e.knownTo.map((id) => (id === PC ? 'the player' : person(id, 'somebody else')));
    return `${text} (known to: ${who.join(', ')})`;
  };

  const STEP = {
    person_met: (e) => `met the player for the first time${e.detail.at ? ` at ${clean(e.detail.at)}` : ''}`,
    person_joined: () => 'joined the player\'s company',
    person_departed: () => 'left the player\'s company',
    person_fled: () => 'fled, and is still out there',
    person_died: (e, later) => (later.some((x) => x.type === 'person_returned') ? 'DIED' : 'DIED, and stays dead'),
    person_returned: (e) => `BROUGHT BACK TO LIFE by ${clean(e.detail.by)}`,
    quest_offered: (e) => `asked of the player${e.detail.giver ? ` by ${clean(e.detail.giver)}` : ''}`,
    quest_accepted: () => 'taken by the player',
    approach_refused: (e) => `one way of asking refused${e.detail.axis ? ` (${clean(e.detail.axis)})` : ''}`,
    quest_refused: () => 'REFUSED for good',
    quest_lapsed: () => 'never answered, and closed',
    quest_resolved: () => 'DONE and finished',
    quest_failed: () => 'FAILED and closed',
    word_reached: (e) => `OVER, and the player has heard how${e.detail.from ? ` from ${clean(e.detail.from)}` : ''}: ${clean(e.detail.what)}`,
    place_discovered: () => 'learned of',
    place_entered: () => 'the party went there',
    place_cleared: () => 'cleared of its dangers',
    place_destroyed: () => 'DESTROYED',
    item_acquired: () => 'came into the player\'s hands',
    item_lost: () => 'left the player\'s hands',
    secret_surfaced: () => 'something they kept back came out',
    secret_pressed: () => 'the player pressed them about what they keep back, and got nothing',
    chapter_began: (e) => `chapter ${e.chapter_number} began`,
    chapter_advanced: (e) => `chapter ${e.chapter_number} ended`,
  };
  const steps = (list) => list.map((e, i) => `${STEP[e.type](e, list.slice(i + 1))} (${when(e)})`).join('; ');

  const standing = (e) => ({
    person_met: ' Now: they know the player.',
    person_joined: ' Now: travelling in the player\'s company, and knows them.',
    person_departed: ' Now: no longer in the company; they still know the player.',
    person_returned: ' Now: alive.',
  }[e.type] || '');

  /** One subject, told oldest first; the latest says how it stands now. */
  return function line(kind, list) {
    const first = list[0];
    const last = list.at(-1);
    switch (kind) {
      case 'person': return known(last, `${person(first.npc_id, first.subject_name)}: ${steps(list)}.${standing(last)}`);
      case 'hero': return known(last, list.map((e) => `${clean(heroReturnWords(e.detail))} (${when(e)})`).join(' '));
      case 'quest': return `The job "${clean(first.subject_name)}": ${steps(list)}.`;
      case 'place': return `${clean(last.subject_name)}: ${steps(list)}.`;
      case 'item': return known(last, `${clean(last.subject_name)}: ${steps(list)}. Now: ${last.type === 'item_acquired' ? 'the player has it' : 'the player does not have it; who does is not recorded'}.`);
      case 'promise': {
        const made = list.find((e) => e.type === 'promise_made') || first;
        const kept = list.find((e) => e.type === 'promise_kept');
        const broken = list.find((e) => e.type === 'promise_broken');
        return known(last, `The player promised ${person(made.npc_id, made.subject_name)}, in these words: "${clean(made.detail.words)}" (${when(made)}). ${kept ? `KEPT (${when(kept)}).` : broken ? `BROKEN, not kept (${when(broken)}).` : `STILL OWED.${dueWords(made.detail.due, today)}`}`);
      }
      case 'debt': return known(last, `The player is under a ${clean(first.detail.kind)} to ${person(first.npc_id, first.subject_name)} (${when(first)}). No settling of it is recorded.`);
      case 'secret': return known(last, `${person(first.npc_id, 'Somebody')}: ${steps(list)}.`);
      case 'chapter': return `"${clean(first.subject_name)}": ${steps(list)}.`;
      case 'line': return `The player will not be asked to ${clean(first.detail.tag)}: they refused "${clean(first.subject_name)}" (${when(first)}).`;
      default: return '';
    }
  };
}

/** [rank, why] when a subject bears on this scene, else null. Lower ranks go in first. */
function relevance(kind, list, scene, around) {
  const { places, quests, here } = scene;
  const last = list.at(-1);
  const near = list.some((e) => e.npc_id !== null && around.has(Number(e.npc_id)));
  if (kind === 'person' && list.some((e) => e.type === 'person_died')) return [1, 'death'];
  if (kind === 'promise' && !list.some((e) => ['promise_kept', 'promise_broken'].includes(e.type))) return [1, 'obligation'];
  if (kind === 'debt') return [1, 'obligation'];
  if (near) return [1, 'present'];
  if (kind === 'quest') {
    const q = quests.get(Number(last.subject_id));
    if (q && ['offered', 'accepted'].includes(q.state)) return [2, 'active_quest'];
    return [3, 'history'];
  }
  if (kind === 'place') {
    if (places.get(Number(here.placeId))?.locationId === places.get(Number(last.subject_id))?.locationId) return [2, 'place'];
    const job = [...quests.values()].some((q) => q.state === 'accepted' && places.get(Number(q.place_id))?.locationId === places.get(Number(last.subject_id))?.locationId);
    if (job) return [2, 'active_quest'];
    return list.some((e) => ['place_cleared', 'place_destroyed'].includes(e.type)) ? [3, 'history'] : null;
  }
  if (kind === 'hero') return list.some((e) => e.knownTo.some((id) => around.has(Number(id)))) ? [1, 'present'] : [3, 'history'];
  if (kind === 'item' || kind === 'line') return [3, 'history'];
  if (kind === 'chapter') return [4, 'chapter'];
  if (kind === 'person') return list.some((e) => ['person_joined', 'person_departed', 'person_fled'].includes(e.type)) ? [3, 'history'] : null;
  // A kept promise, or what came out about somebody who is not here.
  return kind === 'promise' ? [3, 'history'] : null;
}

/**
 * The past one prompt may carry. `voices` are the npc ids speaking; `opening` is a
 * session's first prompt. Returns { supported, block, records }, where records is
 * the diagnostic: every ledger event, in or out, and why. An excluded record
 * carries no text.
 */
export async function recall(campaignId, { voices = [], opening = false, budget = MAX_RECALL_TOKENS } = {}) {
  const none = { supported: false, block: '', records: [] };
  if (!campaignId || (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [campaignId]))?.build_kind !== 'rows') return none;
  const events = await readLedger(campaignId, { engine: true });
  const scene = await sceneOf(campaignId);
  const around = new Set([...scene.here.ids, ...voices]);
  const out = [];
  const subjects = new Map();
  for (const e of events) {
    const key = subjectOf(e, scene.places);
    const refused = scopeRefusal(e, { voices, opening, present: scene.here.ids }) || (key ? null : ELSEWHERE[e.type] || 'not_relevant');
    if (refused) out.push({ key: key ?? `event:${e.id}`, eventIds: [Number(e.id)], types: [e.type], included: false, reason: refused });
    else subjects.set(key, [...(subjects.get(key) || []), e]);
  }

  const line = teller(scene, events);
  const wanted = [];
  for (const [key, list] of subjects) {
    const kind = key.split(':')[0];
    const why = relevance(kind, list, scene, around);
    const record = { key, eventIds: list.map((e) => Number(e.id)), types: list.map((e) => e.type), npcIds: [...new Set(list.map((e) => e.npc_id).filter((id) => id !== null).map(Number))] };
    if (!why) out.push({ ...record, included: false, reason: 'not_relevant' });
    else wanted.push({ ...record, rank: why[0], reason: `relevance:${why[1]}`, text: `- ${line(kind, list)}` });
  }

  // Most pressing first, newest first among equals. A record that does not fit is left out whole.
  wanted.sort((a, b) => a.rank - b.rank || b.eventIds.at(-1) - a.eventIds.at(-1));
  let used = estimateTokens(RULES);
  const kept = [];
  for (const { rank: _rank, text, ...record } of wanted) {
    const cost = estimateTokens(text) + 1;
    if (used + cost > budget) out.push({ ...record, included: false, reason: 'budget' });
    else {
      used += cost;
      kept.push({ ...record, included: true, line: text });
    }
  }
  kept.sort((a, b) => a.eventIds[0] - b.eventIds[0]);
  const omitted = out.filter((r) => r.reason === 'budget').length;
  const block = kept.length
    ? [RECALL_OPEN, RULES, ...kept.map((r) => r.line), ...(omitted ? [`(${omitted} more record${omitted === 1 ? '' : 's'} did not fit here.)`] : []), RECALL_CLOSE].join('\n')
    : '';
  return { supported: true, block, records: [...kept, ...out] };
}

/** Did the selected records reach this exact prompt? Keys only: no record text. */
export function recallDelivery(prompt, result) {
  const text = String(prompt || '');
  const chosen = result.records.filter((r) => r.included);
  return {
    delivered: chosen.filter((r) => text.includes(r.line)).map((r) => r.key),
    missing: chosen.filter((r) => !text.includes(r.line)).map((r) => r.key),
    omittedForBudget: result.records.filter((r) => r.reason === 'budget').map((r) => r.key),
  };
}

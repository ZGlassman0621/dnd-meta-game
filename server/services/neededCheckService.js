/**
 * A check the main story cannot go on without (Zach, 2026-12-28). Outside talk, missing by one or
 * two is an ordinary failure, "except when a success is necessary for advancement": then it works,
 * and it costs something.
 *
 * Which checks those are is settled before the die is thrown, never after: the DM says so in the
 * request (Needed="the only way into the cellar"), and it stands only while the job the chapter
 * turns on is still open. What was asked for as an ordinary check stays one.
 */
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';

/** Missed by this much or less is a near miss, in talk and out of it (RQ9). */
export const NEAR = 2;
/** What a costly success costs when the DM names no price of its own: hours. Default awaiting Zach. */
export const HOURS_LOST = 1;

const clean = (s) => String(s ?? '').replace(/[<>[\]{}`"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);

/** { what, quest } when the story really does wait on this; else null, and the check is an ordinary one. */
export async function neededFor(campaignId, said) {
  const what = clean(said);
  if (!campaignId || saysNo(what)) return null;
  const quest = await turnsOn(campaignId);
  return quest ? { what, quest } : null;
}

/** "no", and "no, there is a window"; but not "no other way in", which is a yes. Pure. */
export const saysNo = (what) => String(what || '').split(' ').length < 2 || /^(?:no\s*[,;:.(\u2013\u2014-]|not\b|false\b|optional\b)/i.test(what);

/** The job the chapter turns on, while it is still open; else null. */
async function turnsOn(campaignId) {
  const chapter = await dbGet("SELECT id, exit_json FROM campaign_chapters WHERE campaign_id = ? AND status = 'current' ORDER BY number LIMIT 1", [campaignId]);
  if (!chapter) return null;
  const exit = safeParse(chapter.exit_json, {}) || {};
  const jobs = await dbAll("SELECT id, title, kind FROM chapter_quests WHERE chapter_id = ? AND state IN ('offered', 'accepted') ORDER BY id", [chapter.id]);
  const job = jobs.find((q) => exit.kind === 'quest_state' && Number(exit.ref) === Number(q.id)) || jobs.find((q) => q.kind === 'main');
  return job?.title || null;
}

/** For the DM, each turn: what the question is asked of. */
export async function neededLines(campaignId) {
  const quest = campaignId ? await turnsOn(campaignId) : null;
  return quest ? [`THE MAIN JOB IS "${quest}". If you ask for a check this turn, other than talk or a save, answer Needed= on it: "no" while there is any other way on with that job, or what it is when there is none.`] : [];
}

/** Did a needed check fall just short, and so work at a cost? A natural 1 never does. Pure. */
export function costly(o) {
  if (!o?.needed || o.autoFail || o.outcome !== 'failure') return false;
  const short = Number(o.dc) - Number(o.total);
  return short > 0 && short <= NEAR;
}

/** What the DM is told of a needed check that did not simply succeed; null for any other. Pure. */
export function neededVerdict(o) {
  if (!o?.needed) return null;
  if (costly(o)) {
    return `IT WORKS, AND IT COSTS THEM. What they tried is done (${o.needed.what}): by the end of your reply it has plainly been managed, by them and in the way they tried it. Never tell it as failing, and never make them find another way. It is not a clean success either. Tell what it costs, out of what is already here: time gone, a hurt, or somebody roused. Write the cost with the marker it has: TIME_ADVANCE, HP_CHANGE, CONDITION_ADD or COMBAT_START. Written with none of them, it takes them an hour longer, and the engine says so. Never say how close it was.`;
  }
  if (o.outcome === 'failure' || o.outcome === 'critical_failure') {
    return `FAILURE: it does not work, and what went wrong changes how things stand. The story still has to be able to go on past this (${o.needed.what}): leave another way that was there already, and do not point to it.${o.outcome === 'critical_failure' ? ' It fails completely: attach a real consequence.' : ''}`;
  }
  return null;
}

const PAYS = { TIME_ADVANCE: () => true, CONDITION_ADD: () => true, COMBAT_START: () => true, HP_CHANGE: (p) => Number(p?.delta) < 0 || !!(p?.Fall || p?.Trap || p?.Hazard) };
/** Did the reply put a price on record itself? Pure. */
export const pricePaid = (handlerResults) => (handlerResults || []).some((hr) => hr?.ok && hr.result?.success !== false && PAYS[hr.schemaKey]?.(hr.parsed));

export default { neededFor, neededLines, saysNo, costly, neededVerdict, pricePaid };

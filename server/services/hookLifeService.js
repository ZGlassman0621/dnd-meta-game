/**
 * What becomes of a job while time passes (gameplay-systems-review GQ8, Zach 2026-12-26).
 *
 * Nothing waits for the player for ever, and nothing vanishes. When somebody has told the player
 * of a job, the DM judges it once, from what the job is: how pressing, how many days before it
 * comes to a head, and what may honestly come of it, each with a consequence. There is no number
 * of days that holds for every job. When that day comes the engine draws one of the endings:
 *
 *   expired          it came to what it was going to come to
 *   done_by_others   a band, guild or faction saw to it; they were on record before they did
 *   stays open       it stands, and whoever asked thinks a little less of being kept waiting
 *
 * What came of it is a secret until word can reach the player: by whoever asked, by somebody of
 * that place, or by standing where it happened. The player is never told of a clock, and never
 * hears an ending from nowhere. The chapter's main job is ruled by the chapter's own clock.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { roll } from '../utils/rng.js';
import { loggedChat } from './aiCallLogger.js';
import { presence } from './campaignKnowledgeService.js';
import { recordEvent } from './campaignLedgerService.js';
import { adjustDisposition } from './npcRelationshipService.js';
import { groundedIn, plain } from './heroStoryService.js';
import { commandsIn } from './outOfStoryVoice.js';

/** Defaults awaiting Zach. */
export const CHANCE = { likely: 3, possible: 2, unlikely: 1 };
export const SOURING = -5; // what being kept waiting costs, each time it comes to a head and stands
const JUDGE_TRIES = 3;
const SAID = 0.4; // of the telling words of a consequence, how many a reply must have to have told it

const today = async (campaignId) => Number((await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]))?.current_day) || 0;
const chapterOf = (campaignId) => dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]);
const LIVES = `SELECT h.*, q.title, q.beginning, q.kind AS quest_kind, q.state AS quest_state, q.refusal_branch, q.place_id, q.chapter_id, q.quest_id, g.place_id AS giver_place, b.name AS band
  FROM hook_lives h JOIN chapter_quests q ON q.id = h.chapter_quest_id LEFT JOIN chapter_people g ON g.id = q.giver_person_id LEFT JOIN other_bands b ON b.id = h.band_id`;
export const livesOf = (campaignId) => dbAll(`${LIVES} WHERE h.campaign_id = ? ORDER BY h.id`, [campaignId]);

/** A life for every job the player can have heard of: whoever asks has been met, or it was taken. Written once. */
export async function noteHooks(campaignId) {
  const chapter = await chapterOf(campaignId);
  if (!chapter) return;
  const jobs = await dbAll(`SELECT q.*, p.npc_id AS giver_npc, p.name AS giver FROM chapter_quests q LEFT JOIN chapter_people p ON p.id = q.giver_person_id
    WHERE q.chapter_id = ? AND q.state IN ('offered', 'accepted', 'refused') AND q.id NOT IN (SELECT chapter_quest_id FROM hook_lives) ORDER BY q.id`, [chapter.id]);
  if (!jobs.length) return;
  const met = new Set((await dbAll("SELECT npc_id FROM campaign_events WHERE campaign_id = ? AND type = 'person_met'", [campaignId])).map((e) => Number(e.npc_id)));
  const day = await today(campaignId);
  for (const q of jobs) {
    if (q.state === 'offered' && !(q.giver_npc != null && met.has(Number(q.giver_npc)))) continue;
    await dbRun('INSERT OR IGNORE INTO hook_lives (campaign_id, chapter_quest_id, giver_npc_id, giver, offered_day, ruled_by) VALUES (?, ?, ?, ?, ?, ?)',
      [campaignId, q.id, q.giver_npc, q.giver, day, q.kind === 'main' ? 'chapter' : 'judgment']);
  }
}

// ── The judgment ───────────────────────────────────────────────────────────
function judgePrompt(life, { people, bands, factions }) {
  return `Somebody in the story has work for the player's character. Judge what will become of it if the player does nothing about it.

THE JOB: ${plain(life.title)}. ${plain(life.beginning)}${life.giver ? ` It is ${life.giver} who asks.` : ''}${life.refusal_branch ? ` If it is refused: ${plain(life.refusal_branch)}` : ''}

Judge it by what it is. A child missing in the woods comes to a head within a day or two. A village that wants its defenses seen to can wait some weeks, and may well find other hands. A petition to a lord may stand open for months. Say how many days from now this one comes to a head, and what may honestly come of it then: two or three endings, each one plain sentence of what has happened by then, true to the job, and as grave as it would really be. Leave out an ending that makes no sense here.
[HOOK: Nature="urgent|pressing|patient" Days=3]
[ENDING: Kind="expired" Chance="likely|possible|unlikely" What="what has happened, because nobody came"]
[ENDING: Kind="done_by_others" Chance="..." Band="the name of who did it" Band_Kind="band|guild|faction" Known_For="what they are known for hereabouts, in a few words" What="how they settled it"]
[ENDING: Kind="stays_open" Chance="..." What="it still stands, and how whoever asked has come to feel about waiting"]
${[...factions, ...bands].length ? `Others at work in these parts, on record; use one of them where it fits: ${[...factions, ...bands].join(', ')}.\n` : ''}These people are on record and are alive and where they are; no ending may kill, take or move any of them: ${people.join(', ') || 'nobody'}.
Write only those lines.`;
}
const HARM = 'dead|dies|died|killed|slain|murdered|taken|gone|vanished|missing|captured|fled|left(?! (?:to|with|alone|behind|holding|waiting))|moved';
const harms = (what, people) => people.some((n) => new RegExp(`\\b${n.split(' ')[0].replace(/[^\p{L}'-]/gu, '')}\\b[^.]{0,30}\\b(?:is|was|are|has been|have|has|lies|had)?\\s*(?:${HARM})\\b`, 'iu').test(what));

/** Read the judgment. Null when it does not hold together. Pure. */
export function readJudgment(reply, people = []) {
  const found = commandsIn(reply, ['HOOK', 'ENDING']);
  const head = found.find((c) => c.name === 'HOOK')?.fields;
  const days = Number(head?.days);
  if (!head || !Number.isInteger(days) || days < 1 || days > 730) return null;
  const nature = String(head.nature || '').toLowerCase();
  const endings = found.filter((c) => c.name === 'ENDING').map(({ fields: f }) => ({
    kind: String(f.kind || '').toLowerCase(), chance: CHANCE[String(f.chance || '').toLowerCase()] ? f.chance.toLowerCase() : 'possible', what: plain(f.what),
    ...(f.band ? { band: plain(f.band).slice(0, 80), bandKind: ['band', 'guild', 'faction'].includes(String(f.band_kind || '').toLowerCase()) ? f.band_kind.toLowerCase() : 'band', knownFor: plain(f.known_for) || 'work of this kind' } : {}),
  })).filter((e) => ['expired', 'done_by_others', 'stays_open'].includes(e.kind) && e.what.length >= 12 && (e.kind !== 'done_by_others' || e.band) && !harms(e.what, people));
  if (!endings.length) return null;
  return { nature: ['urgent', 'pressing', 'patient'].includes(nature) ? nature : 'pressing', days, endings };
}

/** Judge every job not yet judged. After the turn; the player never waits on it. A failure leaves the job standing open. */
const judging = new Set();
export async function judgeHooks(campaignId, { ask = null, sessionId = null } = {}) {
  if (judging.has(Number(campaignId))) return [];
  judging.add(Number(campaignId));
  const done = [];
  try {
    for (const life of (await livesOf(campaignId)).filter((l) => l.ruled_by === 'judgment' && l.fate === 'open' && !l.judged_json && l.judge_tries < JUDGE_TRIES)) {
      await dbRun('UPDATE hook_lives SET judge_tries = judge_tries + 1 WHERE id = ?', [life.id]);
      const people = (await dbAll(`SELECT p.name FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id WHERE p.chapter_id = ? AND COALESCE(n.lifecycle_status, 'alive') != 'deceased'`, [life.chapter_id])).map((p) => p.name);
      const bands = (await dbAll('SELECT name FROM other_bands WHERE campaign_id = ?', [campaignId])).map((b) => b.name);
      const factions = (await dbAll("SELECT name FROM factions WHERE campaign_id = ? AND status = 'active'", [campaignId]).catch(() => [])).map((f) => f.name);
      const system = 'You are the Dungeon Master of a long-running tabletop game, thinking ahead between turns. Nobody but you reads this.';
      const prompt = judgePrompt(life, { people, bands, factions });
      const reply = ask ? await ask(system, prompt)
        : await loggedChat({ call_purpose: 'hook_judgment', prompt_builder: 'hookLifeService', campaign_id: campaignId, session_id: sessionId ?? undefined }, system, [{ role: 'user', content: prompt }], 1, 'dm', 900, false, { sessionId, purpose: 'hook_judgment', effort: 'low' });
      const judged = readJudgment(reply, people);
      if (!judged) continue;
      // Who might do it goes on record now, days before they could have done anything.
      for (const e of judged.endings.filter((x) => x.kind === 'done_by_others')) {
        await dbRun('INSERT OR IGNORE INTO other_bands (campaign_id, name, kind, known_for, since_day) VALUES (?, ?, ?, ?, ?)', [campaignId, e.band, e.bandKind, e.knownFor, await today(campaignId)]);
        e.bandId = Number((await dbGet('SELECT id FROM other_bands WHERE campaign_id = ? AND name = ?', [campaignId, e.band])).id);
      }
      await dbRun('UPDATE hook_lives SET judged_json = ?, nature = ?, next_day = ? WHERE id = ? AND judged_json IS NULL', [JSON.stringify(judged), judged.nature, Number(life.offered_day) + judged.days, life.id]);
      done.push({ id: Number(life.id), ...judged });
    }
  } finally { judging.delete(Number(campaignId)); }
  return done;
}

// ── Time passes ────────────────────────────────────────────────────────────
const draw = (endings, pick) => {
  const total = endings.reduce((n, e) => n + CHANCE[e.chance], 0);
  let at = pick(total);
  return endings.find((e) => (at -= CHANCE[e.chance]) <= 0) || endings.at(-1);
};
const rollOf = (n) => roll(n, 1, { reason: 'what became of a job' }).total;

async function settleFate(life, ending, day) {
  const kind = ending.kind === 'done_by_others' ? 'done_by_others' : 'expired';
  const r = await dbRun("UPDATE hook_lives SET fate = ?, fate_day = ?, consequence = ?, untold = ?, band_id = ? WHERE id = ? AND fate = 'open'", [kind, day, ending.what, ending.what, ending.bandId ?? null, life.id]);
  if (!Number(r.changes)) return;
  await recordEvent(life.campaign_id, 'hook_ended', `hook:${life.id}:ended`, { day, subjectKind: 'quest', subjectId: life.chapter_quest_id, subjectName: life.title, npcId: life.giver_npc_id, detail: { fate: kind, what: ending.what, ...(ending.band ? { by: ending.band } : {}) } });
}

/** Everything that has come to a head by today, each on its own day. `pick(n)`: 1..n. */
export async function ageHooks(campaignId, { pick = rollOf } = {}) {
  const now = await today(campaignId);
  for (const life of await livesOf(campaignId)) {
    if (life.fate !== 'open' || life.next_day == null || ['resolved', 'failed'].includes(life.quest_state)) continue;
    const judged = safeParse(life.judged_json, null);
    if (!judged) continue;
    for (let day = Number(life.next_day); day <= now; day += judged.days) {
      const ending = draw(judged.endings, pick);
      if (ending.kind !== 'stays_open') { await settleFate(life, ending, day); break; }
      await dbRun('UPDATE hook_lives SET soured = soured + 1, opinion = ?, next_day = ? WHERE id = ?', [ending.what, day + judged.days, life.id]);
      if (life.giver_npc_id != null) {
        const chapter = await dbGet('SELECT character_id FROM campaign_chapters WHERE id = ?', [life.chapter_id]);
        await adjustDisposition(chapter.character_id, Number(life.giver_npc_id), SOURING, `Kept waiting over "${life.title}"`).catch((e) => console.warn('[hooks] their opinion was not written:', e.message));
      }
    }
  }
}

/** The chapter is over, and its jobs with it: each one still open comes to an end of its own, on record. */
export async function endHooks(chapterId, { pick = rollOf } = {}) {
  for (const life of await dbAll(`${LIVES} WHERE q.chapter_id = ? AND h.fate = 'open' AND h.ruled_by = 'judgment' AND q.state NOT IN ('resolved', 'failed')`, [chapterId])) {
    const endings = (safeParse(life.judged_json, null)?.endings || []).filter((e) => e.kind !== 'stays_open');
    const ending = endings.length ? draw(endings, pick) : { kind: 'expired', what: plain(life.refusal_branch) || `Nobody ever came about "${life.title}".` };
    await settleFate(life, ending, await today(life.campaign_id));
  }
}

/** What has happened to a job, whatever the player knows. For the engine only. */
export const fateOf = (questRowId) => dbGet("SELECT * FROM hook_lives WHERE chapter_quest_id = ? AND fate != 'open'", [questRowId]);

// ── Word reaches the player ────────────────────────────────────────────────
const outerId = async (placeId) => {
  const p = placeId == null ? null : await dbGet('SELECT id, inside, near_place_id FROM chapter_places WHERE id = ?', [placeId]);
  return p ? Number(p.inside && p.near_place_id != null ? p.near_place_id : p.id) : null;
};

/** Who here could tell it, or the place itself; null when nobody could. */
async function bearer(life, here, around) {
  const giver = here.people.find((p) => p.npcId === Number(life.giver_npc_id)) || here.company.find((p) => p.npcId === Number(life.giver_npc_id));
  if (giver) return { who: giver.name, how: 'it was they who asked' };
  if (around == null) return null;
  if (life.place_id != null && Number(life.place_id) === here.placeId) return { who: null, how: 'they stand where it happened, and what is there shows it' };
  if (around === await outerId(life.giver_place) || around === await outerId(life.place_id)) {
    const local = here.people[0];
    if (local) return { who: local.name, how: 'it is the talk of the place they live in' };
  }
  return null;
}

/** News about jobs that can reach the player where they stand: [{ life, who, how }]. */
export async function wordHere(campaignId) {
  const here = await presence(campaignId);
  const around = await outerId(here.placeId);
  const out = [];
  for (const life of (await livesOf(campaignId)).filter((l) => l.untold)) {
    const by = await bearer(life, here, around);
    if (by) out.push({ life, ...by });
  }
  return out;
}

/** The player has heard. The record they can read now says so, and the job is closed. */
export async function heard(life, from = null) {
  const r = await dbRun('UPDATE hook_lives SET untold = NULL, heard_day = ?, heard_from = ? WHERE id = ? AND untold IS NOT NULL', [await today(life.campaign_id), from, life.id]);
  if (!Number(r.changes)) return false;
  await recordEvent(life.campaign_id, 'word_reached', `hook:${life.id}:heard`, { subjectKind: 'quest', subjectId: life.chapter_quest_id, subjectName: life.title, npcId: life.giver_npc_id, detail: { what: life.consequence, fate: life.fate, from } });
  const { closeQuest } = await import('./campaignChapterService.js');
  await closeQuest(life.chapter_quest_id);
  return true;
}

// ── The chapter's own trouble ──────────────────────────────────────────────
/** What the chapter's clock has done that the player has not heard, and who could say it here; null when nobody could. */
export async function troubleHere(campaignId) {
  const chapter = await chapterOf(campaignId);
  if (!chapter || chapter.clock_told >= chapter.clock_done) return null;
  const here = await presence(campaignId);
  if (!here.people.length) return null;
  const steps = safeParse(chapter.clock_steps_json, []);
  const news = steps.slice(chapter.clock_told, chapter.clock_done).map((s) => s.consequence);
  if (chapter.clock_done >= steps.length && chapter.consequence_exit) news[news.length - 1] = `${news.at(-1)} ${chapter.consequence_exit}`;
  return { chapter, news, who: here.people[0].name };
}

// ── In a turn ──────────────────────────────────────────────────────────────
/** What the DM is told this turn: word that may arrive here, and how somebody kept waiting has come to feel. */
export async function hookDirective(campaignId) {
  await noteHooks(campaignId);
  const out = [];
  const say = (what, who, how) => `- ${what} ${who ? `${who} would know (${how}).` : `(${how[0].toUpperCase()}${how.slice(1)}.)`}`;
  const words = await wordHere(campaignId);
  const trouble = await troubleHere(campaignId);
  const lines = [
    ...words.map((w) => say(`About "${w.life.title}": ${w.life.consequence}${w.life.band && !w.life.consequence.includes(w.life.band) ? ` It was ${w.life.band}.` : ''}`, w.who, w.how)),
    ...(trouble ? trouble.news.map((n) => say(n, trouble.who, 'everybody here has heard')) : []),
  ];
  if (lines.length) {
    out.push(`[WORD THAT CAN REACH THEM NOW. This is so, and the player has not heard it:\n${lines.join('\n')}\nLet it come in this reply if there is any opening for it, the way it would really come: said by that person in their own words and with what they feel about it, or seen. Say plainly what has happened, all of it. No announcement, no talk of time running out, and nobody else gets to know it by magic.]`);
  }
  const here = await presence(campaignId);
  const waiting = (await livesOf(campaignId)).filter((l) => l.fate === 'open' && l.soured > 0 && here.people.some((p) => p.npcId === Number(l.giver_npc_id)) && ['offered', 'accepted'].includes(l.quest_state));
  if (waiting.length) out.push(`[KEPT WAITING: ${waiting.map((l) => `${l.giver}, over "${l.title}": ${l.opinion}`).join(' ')} It shows in how they treat the player; they need not say it.]`);
  return out.join('\n');
}

/** After the reply: what it really told is told. Returns the titles heard of. */
export async function hookHeard(campaignId, reply) {
  const out = [];
  for (const w of await wordHere(campaignId)) {
    if (groundedIn(w.life.consequence, reply) >= SAID && await heard(w.life, w.who)) out.push(w.life.title);
  }
  const trouble = await troubleHere(campaignId);
  if (trouble) {
    let told = 0;
    while (told < trouble.news.length && groundedIn(trouble.news[told], reply) >= SAID) told += 1;
    if (told) await dbRun('UPDATE campaign_chapters SET clock_told = MAX(clock_told, ?) WHERE id = ?', [Number(trouble.chapter.clock_told) + told, trouble.chapter.id]);
  }
  return out;
}

/**
 * The jobs as the player could know them: [{ id, title, stands, summary, giver, heard }]. A job that
 * is over but not heard of still stands open here: nothing on this list gives it away.
 */
export async function openHooks(campaignId) {
  await noteHooks(campaignId);
  return (await livesOf(campaignId)).filter((l) => (l.fate === 'open' || l.untold) && ['offered', 'accepted'].includes(l.quest_state)).map((l) => ({
    id: Number(l.chapter_quest_id), title: l.title, kind: l.quest_kind, stands: l.quest_state === 'accepted' ? 'taken on' : 'asked, and not answered yet', summary: l.beginning, giver: l.giver,
  }));
}
/** Jobs the player heard the end of since a day of the campaign's count. */
export const endedSince = async (campaignId, day) => (await livesOf(campaignId)).filter((l) => l.fate !== 'open' && !l.untold && Number(l.heard_day) >= Number(day)).map((l) => ({ title: l.title, what: l.consequence, by: l.band || null, from: l.heard_from }));

export default { noteHooks, judgeHooks, ageHooks, endHooks, hookDirective, hookHeard, openHooks, fateOf };

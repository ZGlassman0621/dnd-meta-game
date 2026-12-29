/**
 * The current chapter in play (docs/pm/campaign-play-slice, 2026-11-29).
 *
 * Everything here is read from rows and changed by engine events: the player's
 * explicit accept / decline / advance, a place entered, a fight ending, time
 * passing. Nothing is read out of prose.
 *
 *   Quest     offered → accepted → resolved | failed;  offered → refused
 *   Approach  a refused one stays on record and a fresh one is added, at most
 *             MAX_FRESH_APPROACHES per quest (Muse 2026-11-29, vetoable)
 *   Clock     one step per long rest, per day that otherwise passes, and per
 *             finished journey; the last step ends the chapter by consequence.
 *             The player hears of it from somebody who could know (hookLifeService),
 *             and is never shown how far it has run
 *   Chapter   current → advance_available → advanced. The player advances it.
 *             A consequence ending also advances at session end. Advancing builds
 *             the next chapter; until that is built, this one stays where it is.
 *             It never advances twice, and never because something was refused.
 *
 * Every change here goes into the event ledger (campaignLedgerService), which is
 * what later chapters are built from. A secret's payload is never read here: its mask
 * is public, and what has been revealed comes through campaignKnowledgeService.
 */
import { enterPlace as enterLitPlace } from './lightService.js';
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { monsterByKey } from './campaignBuilder/catalogs.js';
import { getClock } from './scheduleService.js';
import { arrive, lengthWords, onTheRoadLines, roadLines, roadState, travel } from './journeyService.js';
import { shopLines } from './placeShopService.js';
import { deadNpcIds, promisesAsked, refusedLines, syncLedger } from './campaignLedgerService.js';
import { PC, factsOf, knows, masksFor, presence, promptFacts, witnessPlace } from './campaignKnowledgeService.js';
import { checkReveals } from './campaignRevealService.js';
import { maskLine } from './campaignBuilder/masks.js';
import { recall } from './campaignRecallService.js';
import { withLiveBuildState } from './buildsInProgress.js';
import { groundNow, placeWords, seenFirst, shownPlaces } from './worldAdditionService.js';
import { worldRule } from './campaignBuilder/worldRules.js';
import { isTreasureLine } from './lootPlanService.js';
import { rewardWords } from './lootPartyService.js';

export const MAX_FRESH_APPROACHES = 2;

const refuse = (reason, extra = {}) => ({ success: false, reason, ...extra });

/** Campaigns whose next chapter is being written right now. */
const building = new Set();

// ── Reading ────────────────────────────────────────────────────────────────

/** The chapter in play (current or waiting to advance), or null. */
export async function currentChapter(campaignId) {
  if (!campaignId) return null;
  return dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]);
}

export async function campaignBuild(campaignId) {
  if (!campaignId) return null;
  return withLiveBuildState(await dbGet('SELECT id, build_kind, build_state, build_error, year, region FROM campaigns WHERE id = ?', [campaignId]));
}

export async function isRowBuilt(campaignId) {
  return (await campaignBuild(campaignId))?.build_kind === 'rows';
}

/**
 * May Play open on this campaign? A campaign from before this job (no build
 * state) always could and still can. Anything built since needs a finished
 * build, and a row-built one needs a chapter to play.
 */
export async function playGate(campaignId) {
  const b = await campaignBuild(campaignId);
  if (!b || b.build_state == null) return { open: true };
  // A build the server stopped in the middle of reads as failed (withLiveBuildState).
  if (b.build_state === 'failed') return { open: false, code: 'CAMPAIGN_BUILD_FAILED', message: 'This campaign could not be built, so it cannot be played. Build it again from the Campaigns page.' };
  if (b.build_state !== 'ready') return { open: false, code: 'CAMPAIGN_BUILDING', message: 'This campaign is still being built.' };
  if (b.build_kind === 'rows' && !(await dbGet('SELECT 1 AS ok FROM campaign_chapters WHERE campaign_id = ? LIMIT 1', [campaignId]))) {
    return { open: false, code: 'CAMPAIGN_BUILD_FAILED', message: 'This campaign has no chapter to play. Build it again from the Campaigns page.' };
  }
  if (building.has(Number(campaignId))) return { open: false, code: 'CHAPTER_BUILDING', message: 'The next chapter is being written. Wait for it to finish.' };
  return { open: true };
}

const placesOf = (chapterId) => dbAll('SELECT * FROM chapter_places WHERE chapter_id = ? ORDER BY id', [chapterId]);
const peopleOf = (chapterId) => dbAll(
  `SELECT p.*, COALESCE(n.lifecycle_status, 'alive') AS life FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id WHERE p.chapter_id = ? ORDER BY p.id`, [chapterId]);
const questsOf = (chapterId) => dbAll('SELECT * FROM chapter_quests WHERE chapter_id = ? ORDER BY id', [chapterId]);
const approachesOf = (questRowId) => dbAll('SELECT * FROM quest_approaches WHERE chapter_quest_id = ? ORDER BY id', [questRowId]);

const personState = (p) => (p.life === 'deceased' ? 'dead' : p.fled ? 'fled' : 'alive');

export async function peopleInChapter(chapterId) {
  return (await peopleOf(chapterId)).map((p) => ({ ...p, state: personState(p) }));
}

export async function placeById(id) {
  return id ? dbGet('SELECT * FROM chapter_places WHERE id = ?', [id]) : null;
}

export const placeDangers = (place) => safeParse(place?.dangers_json, []);

/** The next wave of dangers still waiting at a place, or null. */
export function nextWave(place) {
  if (!place || place.cleared) return null;
  const waves = [...new Set(placeDangers(place).map((d) => d.wave))].sort((a, b) => a - b);
  const number = waves[place.waves_done];
  if (number === undefined) return null;
  return { number, left: waves.length - place.waves_done, dangers: placeDangers(place).filter((d) => d.wave === number) };
}

/** What a place calls one of its monsters. */
export function dangerName(place, key) {
  return safeParse(place?.aliases_json, {})[key] || monsterByKey(key)?.name || key;
}

async function setFlag(campaignId, flag) {
  await dbRun('INSERT OR IGNORE INTO campaign_flags (campaign_id, flag) VALUES (?, ?)', [campaignId, flag]);
}
const hasFlag = async (campaignId, flag) => !!(await dbGet('SELECT 1 AS ok FROM campaign_flags WHERE campaign_id = ? AND flag = ?', [campaignId, flag]));

async function holdsItem(characterId, item) {
  const row = await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]);
  const list = safeParse(row?.inventory, []);
  const want = String(item).toLowerCase();
  return Array.isArray(list) && list.some((i) => String(i?.name ?? i).toLowerCase() === want && (i?.quantity ?? 1) > 0);
}

// ── Quests: the player's own decisions ─────────────────────────────────────

/** The quest row, only if it belongs to the chapter in play. */
async function questInPlay(campaignId, questRowId) {
  const chapter = await currentChapter(campaignId);
  if (!chapter) return {};
  const quest = await dbGet('SELECT * FROM chapter_quests WHERE id = ? AND chapter_id = ?', [questRowId, chapter.id]);
  return { chapter, quest };
}

/** Move a quest between states, once: the WHERE makes a second try a no-op. */
async function setQuestState(quest, to, from) {
  const marks = from.map(() => '?').join(', ');
  const r = await dbRun(`UPDATE chapter_quests SET state = ? WHERE id = ? AND state IN (${marks})`, [to, quest.id, ...from]);
  if (!Number(r.changes)) return false;
  const status = { offered: 'offered', accepted: 'active', refused: 'refused', resolved: 'completed', failed: 'failed' }[to];
  await dbRun('UPDATE quests SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, quest.quest_id]);
  // Paid ahead, and it ended undone: it costs the player in standing (Zach, 2026-12-28).
  if (['failed', 'refused'].includes(to)) {
    try { await (await import('./keptPayService.js')).payKept(quest.id); } catch (e) { console.error('[chapter] what a kept advance cost was not written:', e.message); }
  }
  // A job taken and brought to its end, or lost: the session's log has it once (experience-systems-review).
  if (['resolved', 'failed'].includes(to) && quest.state === 'accepted') {
    try {
      const chapter = await dbGet('SELECT character_id, exit_json FROM campaign_chapters WHERE id = ?', [quest.chapter_id]);
      const exit = safeParse(chapter?.exit_json, {}) || {};
      const { logQuest } = await import('./experienceLogService.js');
      if (chapter?.character_id) await logQuest({ characterId: chapter.character_id, id: quest.id, title: quest.title, won: to === 'resolved', finale: exit.kind === 'quest_state' && Number(exit.ref) === Number(quest.id) });
    } catch (e) { console.error('[chapter] the quest was not written in the session log:', e.message); }
  }
  return true;
}

/** A job that came to its end while nobody was looking, once the player has heard: taken, it is lost; never answered, it has lapsed. */
export async function closeQuest(questRowId) {
  const quest = await dbGet('SELECT * FROM chapter_quests WHERE id = ?', [questRowId]);
  if (quest?.state === 'accepted') await setQuestState(quest, 'failed', ['accepted']);
  else if (quest?.state === 'offered') await setQuestState(quest, 'refused', ['offered']);
}

/** The player takes the job. A refused one may still be taken up while its chapter is in play. */
export async function acceptQuest(campaignId, questRowId) {
  const { chapter, quest } = await questInPlay(campaignId, questRowId);
  if (!quest) return refuse('that quest is not in this chapter');
  if (chapter.status !== 'current') return refuse('this chapter has ended');
  // It is over, and somebody here knows it: they say so. With nobody to say it, the player sets out in good faith.
  const { heard, wordHere } = await import('./hookLifeService.js');
  const late = (await wordHere(campaignId)).find((w) => Number(w.life.chapter_quest_id) === Number(quest.id));
  if (late) {
    await heard(late.life, late.who);
    await syncLedger(campaignId);
    return refuse(`${late.who ? `${late.who} shakes their head. ` : ''}${late.life.consequence}`);
  }
  if (await dbGet("SELECT 1 AS ok FROM hook_lives WHERE chapter_quest_id = ? AND fate != 'open' AND untold IS NULL", [quest.id])) return refuse('that is over and done with');
  if (!(await setQuestState(quest, 'accepted', ['offered', 'refused']))) return refuse(`that quest is already ${quest.state}`);
  await evaluateChapter(campaignId);
  await syncLedger(campaignId);
  return { success: true, quest: quest.title, state: 'accepted' };
}

/** The player turns the open approach down. It stays on record; a fresh one is added up to the cap. */
export async function declineQuest(campaignId, questRowId, { ask } = {}) {
  const { chapter, quest } = await questInPlay(campaignId, questRowId);
  if (!quest) return refuse('that quest is not in this chapter');
  if (chapter.status !== 'current') return refuse('this chapter has ended');
  if (!quest.refusable) return refuse('that quest cannot be refused');
  if (quest.state !== 'offered') return refuse(`that quest is already ${quest.state}`);
  const approaches = await approachesOf(quest.id);
  const open = approaches.find((a) => a.status === 'open');
  if (!open) return refuse('there is no open approach to refuse');
  const refused = approaches.filter((a) => a.status === 'refused').length + 1;
  // A way refused is closed for this quest. What the player has refused to do is closed everywhere.
  const closed = approaches.filter((a) => a.status === 'refused' || a.id === open.id).map((a) => a.method);
  const lines = await refusedLines(campaignId);
  const written = refused <= MAX_FRESH_APPROACHES
    ? approaches.find((a) => a.status === 'open' && a.id !== open.id && !closed.includes(a.method) && !safeParse(a.demands_json, []).some((t) => lines.includes(t))) : null;
  // Written while they wait, and before anything changes: if the model cannot be
  // reached the refusal is not taken, rather than taken and left unanswered.
  let live = null;
  if (!written && refused <= MAX_FRESH_APPROACHES) {
    try {
      live = await askAfresh(chapter, quest, [...approaches.filter((a) => a.status === 'refused'), open], lines, { ask });
    } catch (e) {
      if (!/^LOCAL_MODEL_/.test(e.message)) throw e;
      return refuse(e.message.replace(/^LOCAL_MODEL_\w+: /, ''), { code: e.message.split(':')[0] });
    }
  }
  const r = await dbRun("UPDATE quest_approaches SET status = 'refused' WHERE id = ? AND status = 'open'", [open.id]);
  if (!Number(r.changes)) return refuse('that approach was already refused');
  // Backups that were never offered and may not be now.
  await dbRun(`DELETE FROM quest_approaches WHERE chapter_quest_id = ? AND status = 'open' AND id != ?`, [quest.id, written?.id ?? -1]);
  if (live) {
    await dbRun("INSERT INTO quest_approaches (chapter_quest_id, slot_id, description, status, fresh, method, demands_json) VALUES (?, ?, ?, 'open', 1, ?, ?)",
      [quest.id, `${quest.slot_id}-a${approaches.length + 1}`, live.description, live.method, JSON.stringify(live.demands)]);
  }
  const fresh = written || live;
  if (!fresh) await setQuestState(quest, 'refused', ['offered']);
  await syncLedger(campaignId);
  if (fresh) return { success: true, quest: quest.title, state: 'offered', freshApproach: fresh.description };
  return { success: true, quest: quest.title, state: 'refused', freshApproach: null, consequence: quest.refusal_branch };
}

/** A fresh way of asking, written by the planner now. Null when every way has been refused for this quest. */
async function askAfresh(chapter, quest, said, lines, { ask } = {}) {
  const { writeApproach } = await import('./campaignFillService.js');
  const { logFill } = await import('./campaignBuildService.js');
  const campaign = await dbGet('SELECT region, year, tone, build_seed FROM campaigns WHERE id = ?', [chapter.campaign_id]);
  const people = await peopleOf(chapter.id);
  const places = await placesOf(chapter.id);
  const giver = people.find((p) => p.id === quest.giver_person_id) || { name: 'Someone', role: 'neutral' };
  const dead = await deadNpcIds(chapter.campaign_id);
  const deadNames = dead.length ? (await dbAll(`SELECT name FROM npcs WHERE id IN (${dead.map(() => '?').join(', ')})`, dead)).map((n) => n.name) : [];
  const out = await writeApproach({
    chapter: { region: campaign.region, year: campaign.year, levelBand: { min: chapter.level_min, max: chapter.level_max }, names: [...people, ...places].map((x) => ({ name: x.name })) },
    quest: { slotId: quest.slot_id, title: quest.title, beginning: quest.beginning, middle: quest.middle, end: quest.ending, place: places.find((p) => p.id === quest.place_id)?.name || 'somewhere' },
    giver, said: said.map((a) => ({ method: a.method, description: a.description })), refusedLines: lines, dead: deadNames,
    style: { tone: campaign.tone || 'heroic fantasy', premise: chapter.summary },
    seed: `${campaign.build_seed}|approach|${quest.id}|${said.length}`, campaignId: chapter.campaign_id, characterId: chapter.character_id, ...(ask ? { ask } : {}),
  });
  if (out) {
    await logFill(chapter.campaign_id, campaign.build_seed, chapter.number, {
      calls: out.calls,
      fills: [{ slotType: 'quest', slotId: quest.slot_id, field: 'approaches', source: out.source, attempts: out.attempts, firstFailures: out.failures.slice(0, 1), failures: out.failures, codeFixes: [], repairs: [], templated: out.source === 'template' ? ['approaches'] : [] }],
    }).catch((e) => console.warn('[chapter] approach log failed:', e.message));
  }
  return out;
}

// ── Predicates ─────────────────────────────────────────────────────────────

async function exitHolds(exit, chapter) {
  switch (exit.kind) {
    case 'quest_state':
      return (await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [exit.ref]))?.state === exit.state;
    case 'place_reached':
      return !!(await placeById(exit.ref))?.entered;
    case 'person_state': {
      const p = (await peopleInChapter(chapter.id)).find((x) => x.id === exit.ref);
      return p?.state === exit.state;
    }
    case 'item_held':
      return holdsItem(chapter.character_id, exit.ref);
    case 'flag_set':
      return hasFlag(chapter.campaign_id, exit.ref);
    default:
      return false;
  }
}

async function stepHolds(step, quest, chapter) {
  switch (step.kind) {
    case 'place_cleared':
      return !!(await placeById(step.place))?.cleared;
    case 'at_place':
      return Number(chapter.current_place_id) === Number(step.place);
    case 'item_held':
      return holdsItem(chapter.character_id, step.item);
    case 'person_dead':
      return (await peopleInChapter(chapter.id)).find((x) => x.id === step.person)?.state === 'dead';
    case 'objective_achieved':
      return safeParse(quest.objectives_json, []).some((o) => o.id === step.objective && o.state === 'achieved');
    default:
      return false;
  }
}

/** Pay a resolved quest: gold for each party member, and its items. Its experience is an entry in the session log (setQuestState). */
async function payQuest(quest, chapter) {
  // loot-systems-review LQ9, LQ13: what the record said before the job was taken, shared by the party's terms.
  const { payReward } = await import('./lootPartyService.js');
  return payReward(quest, chapter);
}

/**
 * Judge every accepted quest and the chapter's exit against the engine's own
 * state. Safe to call at any time. Returns what changed, as plain lines.
 */
export async function evaluateChapter(campaignId) {
  const chapter = await currentChapter(campaignId);
  const lines = [];
  if (!chapter || chapter.status !== 'current') {
    if (chapter) {
      await checkReveals(campaignId);
      await syncLedger(campaignId);
    }
    return { lines };
  }
  for (const quest of await questsOf(chapter.id)) {
    if (quest.state !== 'accepted') continue;
    // It came to its end without the player. Nothing done now is that job any more.
    if (await dbGet("SELECT 1 AS ok FROM hook_lives WHERE chapter_quest_id = ? AND fate != 'open'", [quest.id])) continue;
    const giver = (await peopleInChapter(chapter.id)).find((p) => p.id === quest.giver_person_id);
    const lost = safeParse(quest.objectives_json, []).find((o) => o.required && o.state === 'lost');
    if (giver?.state === 'dead' || lost) {
      if (await setQuestState(quest, 'failed', ['accepted'])) lines.push(`Quest failed: ${quest.title}.`);
      continue;
    }
    let all = true;
    for (const step of safeParse(quest.resolution_json, [])) if (!(await stepHolds(step, quest, chapter))) { all = false; break; }
    if (all && await setQuestState(quest, 'resolved', ['accepted'])) {
      const paid = await payQuest(quest, chapter);
      const pay = [paid.gold ? `${paid.gold} gp` : '', ...paid.items].filter(Boolean).join(', ');
      lines.push(`Quest resolved: ${quest.title}.${pay ? ` You are paid ${pay}.` : ''}${paid.held ? ' The coin is the party\'s until you agree how to share it.' : ''}`);
    }
  }
  const exit = safeParse(chapter.exit_json, {});
  if (await exitHolds(exit, chapter)) {
    const r = await dbRun("UPDATE campaign_chapters SET status = 'advance_available', exit_reason = 'condition' WHERE id = ? AND status = 'current'", [chapter.id]);
    if (Number(r.changes)) lines.push(`Chapter ${chapter.number} can end here. Advance when you are ready.`);
  }
  await checkReveals(campaignId);
  await syncLedger(campaignId);
  return { lines };
}

// ── Chapter advance ────────────────────────────────────────────────────────

/**
 * End the chapter and build the next. Only from 'advance_available', and only
 * once. Work left unfinished is closed: accepted quests fail, offers lapse. If the
 * next chapter cannot be built, this one stays, and the player may try again.
 * by: 'player' | 'session_end' (session end moves only a consequence ending).
 */
export async function advanceChapter(campaignId, { by = 'player', fill } = {}) {
  const chapter = await currentChapter(campaignId);
  if (!chapter) return refuse('there is no chapter to advance');
  if (chapter.status !== 'advance_available') return refuse('this chapter has not reached its end');
  if (by === 'session_end' && chapter.exit_reason !== 'consequence') return refuse('the player advances this chapter');
  const key = Number(campaignId);
  if (building.has(key)) return refuse('the next chapter is being written right now');
  building.add(key);
  try {
    const { buildNextChapter } = await import('./campaignRollingService.js');
    const built = await buildNextChapter(key, chapter, { setQuestState, ...(fill !== undefined ? { fill } : {}) });
    if (built.next) {
      const next = await dbGet('SELECT * FROM campaign_chapters WHERE id = ?', [built.chapterId]);
      await movePartyTo(next, await placeById(next.current_place_id));
      await evaluateChapter(campaignId);
    }
    return { success: true, ended: chapter.number, next: built.next };
  } catch (e) {
    const unavailable = /^LOCAL_MODEL_/.test(e.message);
    if (!e.code && !unavailable) console.error('[chapter] the next chapter failed to build:', e);
    return refuse(`Chapter ${chapter.number + 1} could not be built. ${e.message.replace(/^LOCAL_MODEL_\w+: /, '')}`, { code: unavailable ? e.message.split(':')[0] : e.code || 'CHAPTER_BUILD_FAILED' });
  } finally {
    building.delete(key);
  }
}

/** How the next chapter's build stands, for the page; null when none has been tried. */
async function nextBuild(campaignId, chapter) {
  const row = await dbGet('SELECT number, state, error FROM chapter_builds WHERE campaign_id = ? AND number = ?', [campaignId, chapter.number + 1]);
  if (!row || row.state === 'ready') return null;
  if (building.has(Number(campaignId))) return { number: row.number, state: 'building', error: null };
  // Left at 'building' by a server that stopped: that build is over, and it failed.
  return { number: row.number, state: 'failed', error: row.error || 'the build was interrupted' };
}

// ── Situation clock ────────────────────────────────────────────────────────

/** Tick the situation clock. Each step's consequence waits to be told; the last one ends the chapter. */
export async function tickSituationClock(campaignId, { steps = 1 } = {}) {
  const chapter = await currentChapter(campaignId);
  if (!chapter || chapter.status !== 'current' || !(steps > 0)) return { ticked: 0, consequences: [] };
  const all = safeParse(chapter.clock_steps_json, []);
  const to = Math.min(all.length, chapter.clock_done + Math.trunc(steps));
  if (to === chapter.clock_done) return { ticked: 0, consequences: [] };
  const r = await dbRun('UPDATE campaign_chapters SET clock_done = ? WHERE id = ? AND clock_done = ?', [to, chapter.id, chapter.clock_done]);
  if (!Number(r.changes)) return { ticked: 0, consequences: [] };
  const consequences = all.slice(chapter.clock_done, to).map((s) => s.consequence);
  const exhausted = to === all.length;
  if (exhausted) {
    await dbRun("UPDATE campaign_chapters SET status = 'advance_available', exit_reason = 'consequence' WHERE id = ? AND status = 'current'", [chapter.id]);
    for (const quest of await questsOf(chapter.id)) if (quest.state === 'accepted') await setQuestState(quest, 'failed', ['accepted']);
  }
  await syncLedger(campaignId);
  return { ticked: to - chapter.clock_done, consequences, exhausted, consequenceExit: exhausted ? chapter.consequence_exit : null };
}

/** Time has passed in this campaign: the clock moves, jobs left lying come to a head, and those who fled may come back. */
export async function onTimePassed(campaignId, steps) {
  if (campaignId != null) {
    const { ageHooks } = await import('./hookLifeService.js');
    await ageHooks(campaignId).catch((e) => console.error('[chapter] the jobs did not age:', e.message));
  }
  const tick = await tickSituationClock(campaignId, { steps });
  if (tick.ticked) {
    const chapter = await currentChapter(campaignId);
    if (chapter) {
      const { rollRegroup } = await import('./defeatOutcomeService.js');
      await rollRegroup(chapter.character_id);
    }
  }
  return tick;
}

/** What the clock did that the player never heard, once: for a chapter that is being left behind. In play, word reaches them (hookLifeService). */
export async function takeClockNews(campaignId) {
  if (!campaignId) return [];
  const chapter = await currentChapter(campaignId);
  if (!chapter || chapter.clock_told >= chapter.clock_done) return [];
  const steps = safeParse(chapter.clock_steps_json, []);
  const news = steps.slice(chapter.clock_told, chapter.clock_done).map((s) => s.consequence);
  if (chapter.clock_done >= steps.length) news.push(chapter.consequence_exit);
  await dbRun('UPDATE campaign_chapters SET clock_told = ? WHERE id = ?', [chapter.clock_done, chapter.id]);
  await syncLedger(campaignId);
  return news;
}

// ── Places ─────────────────────────────────────────────────────────────────

const cleanName = (s) => String(s || '').trim().toLowerCase().replace(/^the\s+/, '');

/** The party is now at a place of this chapter. */
export async function enterPlace(campaignId, name, context = null) {
  const chapter = await currentChapter(campaignId);
  if (!chapter) return refuse('no chapter is in play');
  const pc = await dbGet('SELECT captive_json FROM characters WHERE id = ?', [chapter.character_id]);
  if (pc?.captive_json) return refuse('the player character is a captive');
  const places = await placesOf(chapter.id);
  const place = places.find((p) => cleanName(p.name) === cleanName(name));
  if (!place) return refuse(`"${name}" is not a place in this chapter (places: ${places.map((p) => p.name).join(', ')})`);
  await movePartyTo(chapter, place);
  // The DM's own reply brought them in, and tells what is there: what defines it is said in it.
  if (context) await seenFirst(context, place);
  const news = await evaluateChapter(campaignId);
  return { success: true, place: place.name, lines: news.lines };
}

/**
 * The player's own way to say where the party goes (live probe 2026-11-30: the
 * model does not always mark a return). Places already visited, and the place
 * of an accepted quest; never out of a fight. A road of days begins here and is
 * played; `whole`, agreed before play, lets its days pass now.
 */
export async function goTo(campaignId, placeId, { whole = false } = {}) {
  const chapter = await currentChapter(campaignId);
  if (!chapter) return refuse('no chapter is in play');
  const place = (await knownPlaces(chapter)).find((p) => Number(p.id) === Number(placeId));
  if (!place) return refuse('the party does not know the way there');
  const fighting = await dbGet(`SELECT 1 AS ok FROM combat_turn_state t JOIN dm_sessions s ON s.id = t.session_id
    WHERE s.character_id = ? AND s.status = 'active' LIMIT 1`, [chapter.character_id]);
  if (fighting) return refuse('not while a fight is running');
  const { from, places } = await leaving(chapter);
  // Told to the open session, so the DM knows the time that passed.
  const session = await dbGet("SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", [chapter.character_id]);
  const captive = await dbGet('SELECT captive_json FROM characters WHERE id = ?', [chapter.character_id]);
  const road = captive?.captive_json ? null : await travel(campaignId, { to: place, characterId: chapter.character_id, sessionId: session ? Number(session.id) : null, whole });
  if (road && !road.arrived) return { success: true, place: null, onTheRoad: true, lines: [road.setOut ? `You are on the road to ${place.name}.` : `You are ${road.reason}.`] };
  const went = await enterPlace(campaignId, place.name);
  if (went.success && !road) await arrive(campaignId, { chapter, from, to: place, places, characterId: chapter.character_id, sessionId: session ? Number(session.id) : null });
  return went;
}

/** Where a journey starts, read before the party is moved. */
async function leaving(chapter) {
  const places = await placesOf(chapter.id);
  return { places, from: places.find((p) => Number(p.id) === Number(chapter.current_place_id)) || null };
}

async function knownPlaces(chapter) {
  const jobs = new Set((await questsOf(chapter.id)).filter((q) => q.state === 'accepted').map((q) => Number(q.place_id)));
  // A place the DM told of in play is known as soon as it is told; one only mentioned, once somebody names it.
  return (await placesOf(chapter.id)).filter((p) => p.entered || jobs.has(Number(p.id)) || (p.origin && p.named));
}

/** Out of danger: the safe place of this chapter the party has seen. */
export async function moveToSafety(campaignId) {
  const chapter = await currentChapter(campaignId);
  if (!chapter) return null;
  const safe = await dbGet("SELECT * FROM chapter_places WHERE chapter_id = ? AND dangers_json = '[]' ORDER BY entered DESC, id LIMIT 1", [chapter.id]);
  if (safe) await movePartyTo(chapter, safe);
  return safe;
}

export async function movePartyTo(chapter, place) {
  await dbRun("UPDATE campaign_chapters SET current_place_id = ?, journey_json = CASE WHEN json_extract(journey_json, '$.road') THEN NULL ELSE journey_json END WHERE id = ?", [place.id, chapter.id]);
  await dbRun('UPDATE chapter_places SET entered = 1 WHERE id = ?', [place.id]);
  await dbRun('UPDATE characters SET current_location = ? WHERE id = ?', [place.name, chapter.character_id]);
  await dbRun("UPDATE locations SET discovery_status = 'visited', times_visited = COALESCE(times_visited, 0) + 1 WHERE id = ?", [place.location_id]);
  await witnessPlace(chapter.campaign_id, place.id, (await presence(chapter.campaign_id)).company.map((c) => c.npcId));
  // light-and-components: the light is now this place's.
  await enterLitPlace(chapter.character_id, place.name);
}

registerMarkerHandler('PLACE_ENTERED', async (parsed, context) => {
  if (!context?.characterId) return null;
  const pc = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [context.characterId]);
  if (!pc?.campaign_id || !(await isRowBuilt(pc.campaign_id))) return null;
  const chapter = await currentChapter(pc.campaign_id);
  const start = chapter && await leaving(chapter);
  // gameplay-systems-review GQ6: a road longer than a day is walked a day at a time.
  const captive = await dbGet('SELECT captive_json FROM characters WHERE id = ?', [context.characterId]);
  const dest = captive?.captive_json ? null : start?.places.find((p) => cleanName(p.name) === cleanName(parsed?.Place));
  const road = dest ? await travel(pc.campaign_id, { to: dest, characterId: context.characterId, sessionId: context.sessionId ?? null, context }) : null;
  if (road && !road.arrived) return { type: 'place_entered', success: false, onTheRoad: true, reason: road.reason };
  const went = await enterPlace(pc.campaign_id, parsed?.Place, context);
  if (went.success && road) went.road = 'The road is behind them.';
  // engine-gaps: the road takes as long as the record says, there and back.
  else if (went.success && start) {
    const to = start.places.find((p) => p.name === went.place);
    const hours = await arrive(pc.campaign_id, { chapter, ...start, to, characterId: context.characterId, sessionId: context.sessionId ?? null, context });
    if (hours) went.road = `The road took ${lengthWords(hours)}.`;
  }
  return { type: 'place_entered', ...went };
});

// ── Fights in a place (called by defeatOutcomeService) ─────────────────────

/** The place's dangers took losses: advance waves, clear it, and flag it. */
export async function recordPlaceFight(place, { kills, waveDone }) {
  const total = place.kills + kills;
  const waves = [...new Set(placeDangers(place).map((d) => d.wave))].length;
  const broken = place.flee_after_kills && total >= place.flee_after_kills;
  const done = waveDone ? Math.min(waves, place.waves_done + 1) : place.waves_done;
  const cleared = waves > 0 && (done >= waves || (waveDone && broken)) ? 1 : 0;
  await dbRun('UPDATE chapter_places SET kills = ?, waves_done = ?, cleared = MAX(cleared, ?) WHERE id = ?', [total, done, cleared, place.id]);
  if (cleared) await setFlag(place.campaign_id, `cleared:${place.id}`);
  return { cleared: !!cleared, wavesLeft: cleared ? 0 : waves - done };
}

/** Settle one objective for good; the flag lets an exit wait on it. */
export async function settleObjective(chapter, quest, objectiveId, state) {
  const list = safeParse(quest.objectives_json, []);
  const objective = list.find((o) => o.id === objectiveId);
  if (!objective || objective.state !== 'open') return false;
  objective.state = state;
  await dbRun('UPDATE chapter_quests SET objectives_json = ? WHERE id = ?', [JSON.stringify(list), quest.id]);
  await setFlag(chapter.campaign_id, `objective:${objectiveId}:${state}`);
  return true;
}

export async function openObjectives(chapterId) {
  const out = [];
  for (const quest of await questsOf(chapterId)) {
    for (const o of safeParse(quest.objectives_json, [])) if (o.state === 'open') out.push({ quest, objective: o });
  }
  return out;
}

/** Defeat outcomes declared for a fight here: the place's, and those of quests at it. */
export async function declaredDefeats(place) {
  const own = safeParse(place.defeat_outcomes_json, []);
  const quests = (await questsOf(place.chapter_id)).filter((q) => Number(q.place_id) === Number(place.id));
  return new Set([...own, ...quests.flatMap((q) => safeParse(q.defeat_outcomes_json, []))]);
}

/**
 * A place of this campaign is gone for good. Nothing in play calls this yet: no
 * engine event destroys a chapter place today.
 */
export async function markPlaceDestroyed(campaignId, placeRowId) {
  await dbRun('UPDATE chapter_places SET destroyed = 1 WHERE id = ? AND campaign_id = ?', [placeRowId, campaignId]);
  await syncLedger(campaignId);
}

export async function markPersonFled(chapterId, name) {
  await dbRun('UPDATE chapter_people SET fled = 1 WHERE chapter_id = ? AND LOWER(name) = LOWER(?)', [chapterId, name]);
}

export async function markPersonDead(chapterId, name) {
  await dbRun(`UPDATE npcs SET lifecycle_status = 'deceased' WHERE id IN
    (SELECT npc_id FROM chapter_people WHERE chapter_id = ? AND LOWER(name) = LOWER(?))`, [chapterId, name]);
}

// ── What the player and the DM see ─────────────────────────────────────────

async function exitText(chapter) {
  const exit = safeParse(chapter.exit_json, {});
  switch (exit.kind) {
    case 'quest_state': return `"${(await dbGet('SELECT title FROM chapter_quests WHERE id = ?', [exit.ref]))?.title}" is ${exit.state}`;
    case 'place_reached': return `the party reaches ${(await placeById(exit.ref))?.name}`;
    case 'person_state': return `${(await dbGet('SELECT name FROM chapter_people WHERE id = ?', [exit.ref]))?.name} is ${exit.state}`;
    case 'item_held': return `the party holds ${exit.ref}`;
    default: return 'what the chapter waits on has happened';
  }
}

/** The player's view of the chapter. Public facts only. */
export async function chapterView(campaignId) {
  const build = await campaignBuild(campaignId);
  if (!build) return null;
  const base = { campaignId: Number(campaignId), buildKind: build.build_kind, buildState: build.build_state, buildError: build.build_error, year: build.year };
  const chapter = await currentChapter(campaignId);
  const total = Number((await dbGet('SELECT COUNT(*) AS n FROM campaign_chapters WHERE campaign_id = ?', [campaignId]))?.n || 0);
  if (!chapter) return { ...base, totalChapters: total, finished: total > 0, chapter: null };
  const steps = safeParse(chapter.clock_steps_json, []);
  const quests = [];
  for (const q of await questsOf(chapter.id)) {
    const approaches = await approachesOf(q.id);
    quests.push({
      id: q.id, title: q.title, kind: q.kind, state: q.state, summary: q.beginning, refusable: !!q.refusable,
      approaches: approaches.map((a) => ({ description: a.description, status: a.status })),
      openApproach: approaches.find((a) => a.status === 'open')?.description || null,
      objectives: safeParse(q.objectives_json, []).map((o) => ({ description: o.description, state: o.state })),
    });
  }
  // What the player has been told or shown since: theirs to read.
  // per-knower-replacement: read with history; the player's page holds the newest version the player knows.
  const facts = await factsOf(campaignId, { history: true });
  const learned = facts.filter((f) => f.on === 'person' && ['fact', 'secret'].includes(f.kind) && f.audience === 'flagged' && f.text && knows(f, PC, facts));
  // self-knowledge-invention: what a person settled about their own life when asked is public, like their other facts.
  const settled = facts.filter((f) => f.on === 'person' && ['invented_on_asking', 'life_event'].includes(f.origin) && f.audience === 'public' && f.text && knows(f, PC, facts));
  // A built public fact the player knows has been replaced is history, not what is so (fix-as-you-find).
  const outdated = new Set(facts.filter((f) => f.on === 'person' && f.supersededBy != null && f.text && !knows(f, PC, facts)).map((f) => `${f.subjectId}|${String(f.text).trim()}`));
  const present = await presence(campaignId);
  return {
    ...base, totalChapters: total, finished: false,
    present: [...present.people, ...present.company].map((p) => p.name),
    promisesAsked: await promisesAsked(campaignId),
    chapter: {
      number: chapter.number, title: chapter.title, summary: chapter.summary, status: chapter.status, exitReason: chapter.exit_reason,
      here: (await placeById(chapter.current_place_id))?.name || (await dbGet('SELECT current_location FROM characters WHERE id = ?', [chapter.character_id]))?.current_location || null,
      nextBuild: await nextBuild(campaignId, chapter),
      // What the player has heard of it. How far it has run, and that anything is counted, is not shown.
      clock: { situation: chapter.situation, consequences: steps.slice(0, chapter.clock_told).map((s) => s.consequence) },
      ended: chapter.exit_reason === 'consequence' && chapter.clock_told >= chapter.clock_done ? chapter.consequence_exit : null,
      quests,
      places: (await knownPlaces(chapter)).map((p) => ({ id: p.id, name: p.name, visited: !!p.entered, cleared: !!p.cleared })),
      people: (await peopleInChapter(chapter.id)).map((p) => ({ name: p.name, role: p.role, state: p.state, facts: [...safeParse(p.public_facts_json, []).filter((t) => !outdated.has(`${Number(p.npc_id)}|${String(t).trim()}`)), ...settled.filter((f) => f.subjectId === Number(p.npc_id)).map((f) => f.text), ...learned.filter((f) => f.subjectId === Number(p.npc_id)).map((f) => f.text)] })),
    },
  };
}

export const CHAPTER_OPEN = '=== CURRENT CHAPTER (engine record) ===';
export const CHAPTER_CLOSE = '=== END CURRENT CHAPTER ===';

const checkLines = (json, where) => safeParse(json, []).map((c) => `- ${c.check}, difficulty ${c.dc}, ${where}: ${c.purpose}`);

/**
 * life-fact-changes (Zach, 2026-12-20): a life may change through play, and never has
 * to. The DM proposes; the engine decides (lifeEventService.js). Neutral on purpose:
 * nothing here invites a change that play has not shown.
 */
export const LIFE_EVENT_RULE = 'LIFE CHANGES: a person\'s life may change, and never has to. Only when this reply itself shows a change in somebody\'s marriage, family, home or trade happening before the player, or has somebody here who would know tell the player of one, add on its own line [LIFE_EVENT: Person="<their name>" Topic="marriage|family|home|trade" Fact="<one plain sentence of what is now so of them>" Grounds="witnessed|told" Teller="<who told it, when told>"]. The engine decides whether it stands. Never for hearsay, never to move a life along.';

const SHUT = 'behavior only. Why is not in this record, and is not yours to decide: show the avoidance, give no reason, invent none, and hint at none, in speech, thought or narration';

/**
 * The DM's block for the chapter in play: this chapter only, and no payload that is
 * locked. With `voices` (npc ids), it is cut to what every one of those speaking this
 * turn knows; what they do not know is not in it. A session's `opening` is remembered by everybody
 * met after it, so it leaves out what only the player has learned.
 */
export async function chapterPromptBlock(campaignId, { voices = [], opening = false } = {}) {
  if (!(await isRowBuilt(campaignId))) return '';
  const build = await campaignBuild(campaignId);
  const clock = await getClock(campaignId);
  const year = `The campaign began in ${build.year} DR and the year is now ${clock.year} DR. Never refer to anything later.`;
  const chapter = await currentChapter(campaignId);
  // recall-in-play: what the ledger holds that bears on this scene, for whoever may know it.
  const past = (await recall(campaignId, { voices, opening })).block;
  if (!chapter) {
    return [CHAPTER_OPEN, year, 'Every chapter of this campaign has ended. Play out the aftermath; start no new main story.', ...(past ? [past] : []), CHAPTER_CLOSE].join('\n');
  }
  const places = await placesOf(chapter.id);
  // dm-worldbuilding: of what play added, only what is near is told in full; the rest by name.
  const { shown, others } = shownPlaces(places, chapter.current_place_id);
  const people = await peopleInChapter(chapter.id);
  const near = (p) => !p.origin || voices.includes(Number(p.npc_id)) || shown.some((x) => Number(x.id) === Number(p.place_id));
  const placeName = (id) => places.find((p) => Number(p.id) === Number(id))?.name || 'somewhere';
  const here = await presence(campaignId);
  const { usable, learned } = await promptFacts(campaignId, { voices, here });
  const speaking = [...people.map((p) => ({ npcId: Number(p.npc_id), name: p.name })), ...here.company].filter((p, i, all) => voices.includes(p.npcId) && all.findIndex((x) => x.npcId === p.npcId) === i);
  const cut = voices.length > 0;
  const may = (kind, on, id) => usable.filter((f) => f.kind === kind && f.on === on && f.subjectId === Number(id));
  // recall-in-play: what is finished is not told as though it were still to do.
  const jobs = await questsOf(chapter.id);
  const settled = jobs.some((q) => q.kind === 'main' && q.state === 'resolved');
  const lines = [CHAPTER_OPEN, year, `CHAPTER ${chapter.number}: ${chapter.title}. ${settled ? 'Its main job is done, and that trouble is over.' : chapter.summary} (levels ${chapter.level_min}-${chapter.level_max}, ${build.region})`];
  // Carried out of the chapter's own places (slower-revival), the party is where the character's record says.
  const away = chapter.current_place_id === null ? (await dbGet('SELECT current_location FROM characters WHERE id = ?', [chapter.character_id]))?.current_location : null;
  lines.push(away ? `The party is at: ${away}, away from every place of this chapter.` : `The party is at: ${placeName(chapter.current_place_id)}.`);

  lines.push('QUESTS (the player accepts and declines with their own buttons; the engine changes every state. Never treat a quest as taken or refused because of what was said):');
  for (const q of jobs) {
    if (['resolved', 'failed'].includes(q.state)) {
      lines.push(`- ${q.title} [${q.state}]: over and finished. Nothing of it is still to be done.`);
      continue;
    }
    const open = (await approachesOf(q.id)).find((a) => a.status === 'open');
    // Whoever did not give a job knows only that it is about.
    if (cut && !people.some((p) => p.id === q.giver_person_id && voices.includes(Number(p.npc_id)))) {
      lines.push(`- ${q.title} [${q.state}]: ${q.beginning}`);
      continue;
    }
    lines.push(`- ${q.title} [${q.state}]: ${q.beginning} Then: ${q.middle} At the end: ${q.ending} At ${placeName(q.place_id)}; given by ${people.find((p) => p.id === q.giver_person_id)?.name || 'nobody'}.`
      + (['offered', 'accepted'].includes(q.state) ? ` Pays, ${q.state === 'offered' ? 'as things stand (they may be talked up: REWARD_SET, before it is taken)' : 'as was settled'}: ${rewardWords(q)}.` : '')
      + (q.state === 'offered' && open ? ` How it is offered now: ${open.description}` : '')
      + (q.state === 'refused' && q.refusal_branch ? ` Refused: ${q.refusal_branch}` : ''));
    for (const o of safeParse(q.objectives_json, [])) {
      lines.push(`  · Objective [${o.state}], at ${placeName(o.place)}: ${o.description}${o.deadlineRounds ? ` (${o.deadlineRounds} rounds)` : ''}`);
    }
  }
  lines.push('PEOPLE (what is publicly known; invent no secrets for them):');
  // self-knowledge-invention: a person's own life, settled when they were asked, is part of what is known of them.
  // life-fact-changes: a change play has established is too, and a fact it superseded is history, not news.
  const ownLife = usable.filter((f) => f.on === 'person' && ['invented_on_asking', 'life_event'].includes(f.origin) && f.audience === 'public' && f.text);
  // per-knower-replacement (Zach, 2026-12-20): a replaced fact is gone only for those who know what replaced it;
  // whoever speaking knows nothing newer still has it (with nobody speaking, as the player knows it).
  const history = await factsOf(campaignId, { history: true });
  const holders = cut ? voices : [PC];
  const gone = new Set(history.filter((f) => f.on === 'person' && f.supersededBy != null && f.text && !holders.every((v) => knows(f, v, history))).map((f) => `${f.subjectId}|${String(f.text).trim()}`));
  for (const p of people.filter(near)) lines.push(`- ${p.name}, ${p.role}, usually at ${placeName(p.place_id)}${p.state === 'alive' ? '' : ` [${p.state}]`}${safeParse(p.public_facts_json, []).filter((f) => !gone.has(`${Number(p.npc_id)}|${String(f).trim()}`)).map((f) => ` ${f}`).join('')}${ownLife.filter((f) => f.subjectId === Number(p.npc_id)).map((f) => ` ${f.text}`).join('')}${p.motivation && (!cut || may('motivation', 'person', p.npc_id).length) ? ` Wants: ${p.motivation}` : ''}`);
  const farther = people.filter((p) => !near(p)).slice(-20);
  if (farther.length) lines.push(`Also on record, elsewhere: ${farther.map((p) => `${p.name} (at ${placeName(p.place_id)})`).join(', ')}.`);
  const masks = await masksFor(campaignId, cut ? voices : [...people.filter((p) => p.state !== 'dead').map((p) => Number(p.npc_id)), ...here.company.map((c) => c.npcId)]);
  if (masks.length) lines.push(`WHAT THEY WILL NOT TALK ABOUT (${SHUT}):`, ...masks.map((m) => `- ${maskLine(m.name, { topic: m.mask_topic, behavior: m.mask_behavior }, Number(m.presses))}`));
  // life-fact-changes (Zach, 2026-12-20): lives may change through play, and never have to.
  if (!opening) lines.push(LIFE_EVENT_RULE);
  if (cut) {
    const who = speaking.map((p) => p.name).join(' and ') || 'Those speaking';
    lines.push(`SPEAKING NOW: ${who}. They know what is in this record, what they have seen and heard, and their own ordinary life and home ground. They may add a small ordinary detail of their own, and never change what is here. What they had no way to know, they do not know, and say so in their own way.`);
    if (learned.length) lines.push(`WHAT ${who.toUpperCase()} ALSO KNOW:`, ...learned.map((f) => `- ${f.subject}: ${f.text}`));
  } else if (learned.length && !opening) {
    lines.push('WHAT THE PLAYER HAS LEARNED (nobody else knows it unless they were there):', ...learned.map((f) => `- ${f.subject}: ${f.text}`));
  }
  lines.push('PLACES:');
  for (const p of shown) {
    if (cut && !p.origin && Number(p.id) !== Number(chapter.current_place_id)) {
      // Of somewhere else, only what those speaking know of it.
      lines.push(`- ${p.name} (${p.type})${may('fact', 'place', p.id).filter((f) => !isTreasureLine(f.text)).map((f) => ` ${f.text}`).join('')}`);
      continue;
    }
    const wave = nextWave(p);
    const danger = p.cleared ? ' [cleared]' : wave
      ? ` Waiting here: ${wave.dangers.map((d) => `${d.count} ${dangerName(p, d.monster)}`).join(', ')}${wave.left > 1 ? `, with more to follow (${wave.left} waves left)` : ''}. Start that fight with COMBAT_START naming them; the engine sets the numbers.`
      : '';
    lines.push(`- ${p.name} (${p.type})${p.entered ? ' [visited]' : ''}: ${p.description} ${safeParse(p.features_json, []).filter((f) => !isTreasureLine(f)).join(' ')}${placeWords(p, places)}${danger}`);
  }
  // engine-gaps: what is sold here and how long the roads are, known before the DM speaks.
  lines.push(...await onTheRoadLines(campaignId));
  if (!opening) lines.push(...await roadLines(campaignId, places.find((p) => Number(p.id) === Number(chapter.current_place_id)), places, shown));
  lines.push(...await shopLines(campaignId, shown));
  if (others.length) lines.push(`Also on record, farther off: ${others.map((p) => `${p.name} (${p.type})`).join(', ')}.`);
  const checks = [
    ...places.filter((p) => Number(p.id) === Number(chapter.current_place_id)).flatMap((p) => checkLines(p.checks_json, `at ${p.name}`)),
    ...(await questsOf(chapter.id)).filter((q) => q.state === 'accepted').flatMap((q) => checkLines(q.checks_json, `for "${q.title}"`)),
  ];
  if (checks.length) lines.push('CHECKS WRITTEN FOR THIS PLACE AND THE JOBS TAKEN (when the player tries one, ask for it with ROLL_REQUEST; the engine judges it; never tell the player the difficulty):', ...checks);
  const steps = safeParse(chapter.clock_steps_json, []);
  lines.push(`SITUATION CLOCK (${chapter.clock_done} of ${steps.length}): ${settled ? 'stopped. The trouble it counted has been dealt with.' : chapter.situation}`);
  for (const s of steps.slice(0, chapter.clock_told)) lines.push(`- Already happened, and the player has heard: ${s.consequence}`);
  const unheard = chapter.clock_told < chapter.clock_done;
  if (unheard) lines.push('- More has happened that has not reached the player. You are given it when somebody who could know is with them; until then, tell and hint at nothing.');
  lines.push(chapter.status === 'advance_available'
    ? (chapter.exit_reason === 'consequence' ? (unheard ? 'THE CHAPTER IS AT ITS END. How is not yet known to the player.' : `THE CHAPTER HAS ENDED: ${chapter.consequence_exit}`) : 'THE CHAPTER MAY END: the player decides when to move on.')
    : `The chapter ends when ${await exitText(chapter)}, or when the clock runs out.`);
  if (past) lines.push(past);
  lines.push('EVERY time the party moves to one of these places, back to one included (leaving the cellar, returning to the brewery, waking there after a rest), write [PLACE_ENTERED: Place="exact name"]. The quests here are the only ones: start no other.');
  // An opening tells where they are; what play adds comes in play.
  if (!opening) lines.push(worldRule(await groundNow(chapter)));
  lines.push(CHAPTER_CLOSE);
  return lines.join('\n');
}

/** Swap the chapter block inside a system prompt for the current one. */
export async function refreshChapterBlock(systemPrompt, campaignId, scope = {}) {
  const text = String(systemPrompt || '');
  const from = text.indexOf(CHAPTER_OPEN);
  const to = text.indexOf(CHAPTER_CLOSE);
  if (from < 0 || to < from) return text;
  return text.slice(0, from) + await chapterPromptBlock(campaignId, scope) + text.slice(to + CHAPTER_CLOSE.length);
}

/** Where a session opens in a row-built campaign, in the prompt's own shape. */
export async function startingPlace(campaignId) {
  const chapter = await currentChapter(campaignId);
  const place = await placeById(chapter?.current_place_id);
  const build = await campaignBuild(campaignId);
  if (!place) {
    const road = await roadState(campaignId);
    return road ? { id: 'on-the-road', name: `the road from ${road.fromName} to ${road.name}`, description: `Day ${road.day} of ${road.days} on the road.`, region: build.region } : null;
  }
  return { id: `chapter-place-${place.id}`, name: place.name, description: place.description, region: build.region };
}

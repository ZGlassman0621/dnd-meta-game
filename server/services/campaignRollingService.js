/**
 * The next chapter, built when the one before it ends
 * (docs/pm/campaign-rolling-build, 2026-11-30).
 *
 *   close the old chapter's work → write down what happened → settle the next
 *   skeleton entry against it → answer for every open thread → the planner writes
 *   it → every check → seed the new chapter and end the old one, in ONE transaction
 *
 * What the planner is told of the past is engine records only: ledger lines and
 * row states, fenced as data. No summary of play is read here: not the chronicle,
 * not its rollup, not the session notes.
 *
 * A build that fails leaves the old chapter where it was, ended and waiting, with
 * the reason on chapter_builds. The player tries again. It is never templated whole.
 */
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { BuildError, prepareChapter, seedChapter, withBreaker } from './campaignBuildService.js';
import { fillChapter } from './campaignFillService.js';
import { rollCampaignSkeleton, rollChapterAgain } from './campaignBuilder/skeleton.js';
import { addSpine, planThreads, settleChapter, validateThreads, wantsFor } from './campaignBuilder/spine.js';
import { deadAsLiving } from './campaignBuilder/senseChecks.js';
import { validateSkeleton } from './campaignBuilder/validators.js';
import { companyNpcIds, dataLine, deadNpcIds, ledgerSlice, recordEvent, refusedLines, syncLedger } from './campaignLedgerService.js';
import { openArcs, openThreads, syncThreads } from './campaignThreadService.js';
import { additionLines, carryAdditions } from './worldAdditionService.js';
import { getClock } from './scheduleService.js';
import { seatSomebody } from './seededPeopleService.js';

/**
 * The campaign's skeleton and outline. A campaign built before skeletons were kept
 * gets one now, from its own seed, running on from the chapter it has.
 */
async function skeletonOf(campaign, chapter) {
  const row = await dbGet('SELECT * FROM campaign_skeletons WHERE campaign_id = ?', [campaign.id]);
  if (row) return { skeleton: safeParse(row.skeleton_json, null), outline: safeParse(row.outline_json, {}) };
  const outline = { title: campaign.name, premise: campaign.description || chapter.summary, levelRange: { min: chapter.level_min, max: chapter.level_max } };
  const names = [
    ...await dbAll('SELECT name FROM chapter_people WHERE campaign_id = ?', [campaign.id]),
    ...await dbAll('SELECT name FROM chapter_places WHERE campaign_id = ?', [campaign.id]),
  ].map((r) => r.name);
  const skeleton = rollCampaignSkeleton({ levelRange: { min: chapter.level_min, max: 20 }, year: campaign.year, region: campaign.region, seed: campaign.build_seed, usedNames: names });
  const start = await dbGet('SELECT p.slot_id FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE c.campaign_id = ? AND c.number = 1 ORDER BY p.id LIMIT 1', [campaign.id]);
  addSpine(skeleton, start?.slot_id);
  await dbRun('INSERT OR IGNORE INTO campaign_skeletons (campaign_id, skeleton_json, outline_json) VALUES (?, ?, ?)', [campaign.id, JSON.stringify(skeleton), JSON.stringify(outline)]);
  return { skeleton, outline };
}

/** Everybody the campaign's chapters have held, by npc id: their latest row and whether they can come back. */
async function castOf(campaignId, dead, company, threadNpcIds) {
  const rows = await dbAll(
    `SELECT p.*, n.race, n.gender, n.name AS npc_name FROM chapter_people p JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ? ORDER BY p.id`, [campaignId]);
  const cast = new Map();
  for (const p of rows) {
    cast.set(Number(p.npc_id), {
      npcId: Number(p.npc_id), rowId: p.id, name: p.name, role: p.role, species: p.race, gender: p.gender, recruitable: p.recruitable,
      motivation: p.motivation, statBlock: p.stat_block, facts: safeParse(p.public_facts_json, []),
      available: !dead.includes(Number(p.npc_id)) && !company.includes(Number(p.npc_id)),
    });
  }
  // Somebody a thread is about who never had a chapter row: met in play, or a companion who left.
  for (const id of threadNpcIds.filter((x) => x !== null && !cast.has(x))) {
    const n = await dbGet('SELECT * FROM npcs WHERE id = ?', [id]);
    if (n) cast.set(id, { npcId: id, rowId: null, name: n.name, role: 'neutral', species: n.race, gender: n.gender, recruitable: 0, motivation: null, statBlock: null, facts: [], available: !dead.includes(id) && !company.includes(id) });
  }
  return cast;
}

/** Places a chapter may start in again, by slot id. Gone for good if any of its rows was destroyed. */
async function homesOf(campaignId) {
  const rows = await dbAll('SELECT p.* FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE p.campaign_id = ? ORDER BY c.number, p.id', [campaignId]);
  const destroyed = new Set(rows.filter((p) => p.destroyed).map((p) => Number(p.location_id)));
  const homes = {};
  for (const p of rows) {
    homes[p.slot_id] = {
      rowId: p.id, locationId: p.location_id, name: p.name, type: p.type, description: p.description, features: safeParse(p.features_json, []),
      available: !destroyed.has(Number(p.location_id)),
    };
  }
  return { homes, destroyedRowIds: rows.filter((p) => destroyed.has(Number(p.location_id))).map((p) => p.id), destroyedNames: rows.filter((p) => destroyed.has(Number(p.location_id))).map((p) => p.name) };
}

/** In front of a fact carried over from an earlier chapter. */
const EARLIER = 'Known from before: ';
/** Facts a returning person brings with them; the oldest go first. */
const MAX_CARRIED_FACTS = 6;

/** A thread in words, as it stands now. A situation says whether its own chapter answered it. */
async function threadLine(campaignId, t, use) {
  const ends = use === 'closes' ? ' This chapter may settle it.' : ' It is not settled yet.';
  if (t.kind !== 'situation') return dataLine(`${t.label}${ends}`);
  const from = await dbGet("SELECT c.title, q.state FROM campaign_chapters c JOIN chapter_quests q ON q.chapter_id = c.id AND q.kind = 'main' WHERE c.campaign_id = ? AND c.number = ?", [campaignId, t.openedChapter]);
  return dataLine(from?.state === 'resolved'
    ? `The trouble of chapter ${t.openedChapter}, "${from.title}", was dealt with and is over, but what lay behind it was never found.${ends}`
    : `The trouble of chapter ${t.openedChapter} was not dealt with and has grown: ${t.label}${ends}`);
}

/**
 * Prepare chapter `number` from what happened. Everything short of the database
 * writes; throws BuildError with a name.
 */
export async function prepareNext({ campaign, number, skeleton, outline, seed, fill, tone, characterId, skeletonSeed = null }) {
  const campaignId = campaign.id;
  const lines = await refusedLines(campaignId);
  const character = await dbGet('SELECT name, level FROM characters WHERE id = ?', [characterId]);
  const company = await companyNpcIds(characterId);
  const dead = await deadNpcIds(campaignId);
  const open = await openThreads(campaignId);
  const cast = await castOf(campaignId, dead, company, open.map((t) => t.npcId));
  // A thread about somebody the world no longer has is about nobody in particular.
  for (const t of open) if (t.npcId !== null && !cast.has(t.npcId)) t.npcId = null;
  const { homes, destroyedRowIds, destroyedNames } = await homesOf(campaignId);
  const total = skeleton.chapters.length;
  const usedNames = [...new Set([character.name, ...(outline.usedNames || []), ...[...cast.values()].map((p) => p.name), ...Object.values(homes).map((h) => h.name)])];

  let planned = skeleton.chapters.find((c) => c.number === number);
  if (skeletonSeed) {
    planned = rollChapterAgain(skeleton, number, { seed: skeletonSeed, outline: outline.outline?.chapters?.[number] || {}, usedNames });
    planned.wants = wantsFor(planned, { number, seed: skeletonSeed, homes: [...new Set(skeleton.chapters.flatMap((c) => c.wants || []).filter((w) => w.kind === 'place').map((w) => w.was))] });
  }

  // Threads first: they say who has to come back.
  const antagonist = open.find((t) => t.kind === 'antagonist');
  // With none open, the one the skeleton wanted is whoever held the thread last.
  const lastHeld = antagonist || await dbGet("SELECT npc_id AS npcId FROM open_threads WHERE campaign_id = ? AND kind = 'antagonist' ORDER BY id DESC LIMIT 1", [campaignId]);
  const heldBy = lastHeld ? cast.get(Number(lastHeld.npcId)) || null : null;
  const villain = heldBy && { ...heldBy, available: heldBy.available && !!antagonist };
  const antagonistBound = !!villain?.available && planned.wants.some((w) => w.kind === 'antagonist');
  const slots = planned.people.filter((p) => p.origin === 'rolled' && p.role !== 'patron').length - (antagonistBound ? 1 : 0);
  const room = Math.max(0, Math.min(slots, Math.max(1, Math.floor((planned.people.length - 1) / 2) - (antagonistBound ? 1 : 0))));
  const answered = planThreads({ open, number, total, company, room, antagonistBound });

  const { chapter, rerolled } = settleChapter(planned, {
    seed: skeletonSeed || skeleton.seed, level: Number(character.level) || 1, partySize: 1 + company.length,
    antagonist: villain, homes, usedNames,
    cast: answered.cast.map((id) => cast.get(id)).filter((p) => p?.available),
  });
  const present = chapter.people.filter((p) => p.returning).map((p) => p.returning.npcId);
  const threads = validateThreads({ open, plan: answered.plan, number, total, present, company });
  if (!threads.pass) throw new BuildError('thread_dropped', threads.failures.map((f) => `${f.code} (${f.message})`).join('; '));

  // The whole skeleton with this chapter settled in it, for the validators.
  const settled = { ...skeleton, chapters: skeleton.chapters.map((c) => (c.number === number ? chapter : c)) };
  const alone = validateSkeleton({ ...settled, partySize: 1 + company.length, chapters: [chapter] }, { year: skeleton.year, region: skeleton.region, levelRange: chapter.levelBand });
  if (!alone.pass) throw new BuildError('skeleton_invalid', alone.failures.map((f) => f.code).join(', '));

  const people = Object.fromEntries(chapter.people.filter((p) => p.returning).map((p) => [p.id, cast.get(p.returning.npcId)]));
  const places = Object.fromEntries(chapter.places.filter((p) => p.returning).map((p) => [p.id, Object.values(homes).find((h) => h.rowId === p.returning.rowId)]));
  const deadNames = [...new Set((await dbAll(`SELECT name FROM npcs WHERE id IN (${dead.map(() => '?').join(', ') || 'NULL'})`, dead)).map((n) => n.name))];
  const doneWith = new Set((await dbAll("SELECT p.npc_id FROM chapter_quests q JOIN chapter_people p ON p.id = q.giver_person_id WHERE q.campaign_id = ? AND q.state IN ('resolved', 'failed', 'refused')", [campaignId])).map((r) => Number(r.npc_id)));
  for (const person of Object.values(people)) {
    // What was known then may no longer be so: it is kept, and says when it was known.
    person.facts = person.facts.filter((f) => !deadAsLiving(f, deadNames, chapter)).slice(-MAX_CARRIED_FACTS).map((f) => (f.startsWith(EARLIER) ? f : `${EARLIER}${f}`));
    // Whoever's job has ended wants something else now.
    if (doneWith.has(person.npcId)) person.motivation = null;
  }
  // dm-worldbuilding: what play has added stands, and the new chapter is written around it.
  const last = await dbGet('SELECT id FROM campaign_chapters WHERE campaign_id = ? AND number = ?', [campaignId, number - 1]);
  const addedInPlay = last ? await additionLines(campaignId, last.id, dead) : [];
  const record = await ledgerSlice(campaignId, {
    chapterNumber: number, npcIds: present,
    placeRowIds: [...Object.values(places).map((p) => p.rowId), ...destroyedRowIds],
  });
  const prepared = await prepareChapter({
    skeleton: settled, number, outline, year: skeleton.year, region: skeleton.region, seed, tone, fill, campaignId, characterId,
    past: {
      people, places, dead: deadNames, record,
      gone: { npcIds: dead, placeRowIds: destroyedRowIds },
      refusedLines: lines,
      // Secret threads are taken up by who is there, and never spoken of.
      threads: await Promise.all(answered.plan.filter((p) => p.use !== 'carried').map((p) => ({ p, t: open.find((x) => x.id === p.id) }))
        .filter(({ t }) => t.audience !== 'secret').map(({ p, t }) => threadLine(campaignId, t, p.use))),
      fixed: [
        ...Object.values(people).flatMap((p) => p.facts.map((f) => dataLine(`${p.name}: ${f}`))),
        ...destroyedNames.map((n) => dataLine(`${n} no longer stands.`)),
        ...addedInPlay.map(dataLine),
      ],
    },
  });
  return { ...prepared, plan: answered.plan, open, rerolled, record, total };
}

/** Finish the ended chapter's work: accepted jobs fail, offers lapse. Once; a second try finds nothing to do. */
async function closeWork(chapter, setQuestState) {
  // What became of a job nobody saw to goes on record first; word of it may still reach the player.
  const { endHooks } = await import('./hookLifeService.js');
  await endHooks(chapter.id);
  for (const quest of await dbAll('SELECT * FROM chapter_quests WHERE chapter_id = ? ORDER BY id', [chapter.id])) {
    if (quest.state === 'accepted') await setQuestState(quest, 'failed', ['accepted']);
    else if (quest.state === 'offered') await setQuestState(quest, 'refused', ['offered']);
  }
}

const mark = (campaignId, number, state, { error = null, seed = null, ms = null, detail = {} } = {}) => dbRun(
  `INSERT INTO chapter_builds (campaign_id, number, state, error, seed, ms, detail_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(campaign_id, number) DO UPDATE SET state = excluded.state, error = excluded.error, seed = excluded.seed, ms = excluded.ms, detail_json = excluded.detail_json, updated_at = CURRENT_TIMESTAMP`,
  [campaignId, number, state, error, seed, ms, JSON.stringify(detail)]);

/**
 * End `chapter` and build the next. The caller holds the campaign's build lock.
 * Returns { next: number | null } or throws; a throw is on chapter_builds by name.
 */
export async function buildNextChapter(campaignId, chapter, { fill = fillChapter, setQuestState }) {
  const campaign = await dbGet('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  const characterId = chapter.character_id;
  const number = chapter.number + 1;
  await closeWork(chapter, setQuestState);
  const { skeleton, outline } = await skeletonOf(campaign, chapter);
  if (!skeleton.chapters.some((c) => c.number === number)) {
    await dbRun("UPDATE campaign_chapters SET status = 'advanced', advanced_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'advance_available'", [chapter.id]);
    await syncLedger(campaignId);
    return { next: null };
  }
  const started = Date.now();
  await mark(campaignId, number, 'building');
  try {
    const total = skeleton.chapters.length;
    await syncLedger(campaignId);
    await syncThreads(campaignId, { number: chapter.number, total, characterId });
    await openArcs(campaignId, { chapter, seed: skeleton.seed, total });
    let tries = 0;
    const { prepared, seed } = await withBreaker({ seed: `${campaign.build_seed}`, fill, campaignId, what: `chapter ${number}` }, (trySeed, logged) => prepareNext({
      campaign, number, skeleton, outline, seed: trySeed, fill: logged, tone: campaign.tone || undefined, characterId,
      skeletonSeed: tries++ ? trySeed : null,
    }));
    const companyIds = await companyNpcIds(characterId);
    const deadIds = await deadNpcIds(campaignId);
    const year = Number((await getClock(campaignId)).year);
    const tx = await db.transaction('write');
    let seeded;
    try {
      const exec = (q) => tx.execute(q);
      const done = await exec({ sql: "UPDATE campaign_chapters SET status = 'advanced', advanced_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'advance_available'", args: [chapter.id] });
      if (!Number(done.rowsAffected)) throw new BuildError('already_advanced', 'this chapter has already advanced');
      seeded = await seedChapter(exec, { campaignId, characterId, region: campaign.region, prepared });
      await carryAdditions(exec, { campaignId, fromChapterId: chapter.id, toChapterId: seeded.chapterId, companyIds, deadIds });
      await seatSomebody(exec, { campaignId, chapterId: seeded.chapterId, number, year, region: campaign.region, seed: campaign.build_seed });
      for (const p of prepared.plan) {
        await exec({ sql: 'INSERT INTO chapter_threads (chapter_id, thread_id, campaign_id, chapter_use, earliest_chapter) VALUES (?, ?, ?, ?, ?)', args: [seeded.chapterId, p.id, campaignId, p.use, p.earliestChapter] });
        if (p.use === 'carried') await exec({ sql: 'UPDATE open_threads SET earliest_chapter = ? WHERE id = ?', args: [p.earliestChapter, p.id] });
      }
      await exec({ sql: 'UPDATE campaign_skeletons SET skeleton_json = ? WHERE campaign_id = ?', args: [JSON.stringify(prepared.skeleton), campaignId] });
      await tx.commit();
    } catch (e) {
      await tx.rollback();
      throw e;
    }
    await mark(campaignId, number, 'ready', { seed, ms: Date.now() - started, detail: { rerolled: prepared.rerolled, recordLines: prepared.record.length, level: prepared.chapter.levelBand.min } });
    await syncLedger(campaignId);
    for (const p of prepared.plan.filter((x) => x.use === 'carried')) {
      const t = prepared.open.find((x) => x.id === p.id);
      await recordEvent(campaignId, 'thread_carried', `thread:${t.slotId}:carried:${number}`, { chapter: number, subjectKind: 'thread', subjectName: t.slotId, npcId: t.npcId, detail: { earliest: p.earliestChapter } });
    }
    await syncThreads(campaignId, { number, total, characterId });
    await openArcs(campaignId, { chapter: await dbGet('SELECT * FROM campaign_chapters WHERE id = ?', [seeded.chapterId]), seed: skeleton.seed, total });
    return { next: number, chapterId: seeded.chapterId };
  } catch (e) {
    const row = await dbGet('SELECT state FROM chapter_builds WHERE campaign_id = ? AND number = ?', [campaignId, number]);
    if (row?.state !== 'ready') await mark(campaignId, number, 'failed', { error: String(e.message).slice(0, 500), ms: Date.now() - started });
    throw e;
  }
}

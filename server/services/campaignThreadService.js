/**
 * Open threads as rows (docs/pm/campaign-rolling-build): what later chapters owe
 * the earlier ones. Opened and settled by engine facts only; the planning and the
 * checking of a chapter's answers are pure (campaignBuilder/spine.js).
 *
 *   antagonist  somebody hostile and still about. Settled by death, by joining the
 *               party, or by the chapter that closes it
 *   secret      a planted secret. Settled when it surfaces, or when nobody living
 *               knows it. Its row holds an id, never the text, and is secret
 *   situation   the escalating trouble. Settled by the chapter that closes it
 *   hook        a main quest that did not end well. Settled likewise
 *   debt        a lasting cost owed to somebody. Settled when they die
 *   promise     what the player agreed they promised. Settled when kept, or when
 *               the person dies
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { HOSTILE_ROLES } from './campaignBuilder/catalogs.js';
import { rollArcs } from './campaignBuilder/spine.js';
import { companyNpcIds, dataLine, deadNpcIds, readLedger, recordEvent } from './campaignLedgerService.js';

/** Open threads, in the shape spine.js plans with. */
export async function openThreads(campaignId) {
  return (await dbAll("SELECT * FROM open_threads WHERE campaign_id = ? AND status = 'open' ORDER BY id", [campaignId])).map((t) => ({
    id: t.id, slotId: t.slot_id, kind: t.kind, audience: t.audience, label: t.label, npcId: t.npc_id === null ? null : Number(t.npc_id),
    secretId: t.secret_id, earliestChapter: t.earliest_chapter, openedChapter: t.opened_chapter,
  }));
}

async function open(campaignId, t) {
  if (t.secretId && await dbGet('SELECT 1 AS ok FROM open_threads WHERE campaign_id = ? AND secret_id = ?', [campaignId, t.secretId])) return;
  const r = await dbRun(
    `INSERT OR IGNORE INTO open_threads (campaign_id, slot_id, kind, audience, label, npc_id, secret_id, opened_chapter, earliest_chapter)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [campaignId, t.slotId, t.kind, t.audience || 'public', dataLine(t.label), t.npcId ?? null, t.secretId ?? null, t.chapter, t.earliest]);
  if (Number(r.changes)) await recordEvent(campaignId, 'thread_opened', `thread:${t.slotId}:opened`, { chapter: t.chapter, subjectKind: 'thread', subjectName: t.slotId, npcId: t.npcId ?? null, detail: { kind: t.kind, earliest: t.earliest } });
}

export async function resolveThread(campaignId, thread, number, how) {
  const r = await dbRun("UPDATE open_threads SET status = 'resolved', resolution = ?, resolved_chapter = ? WHERE id = ? AND status = 'open'", [how, number, thread.id]);
  if (Number(r.changes)) await recordEvent(campaignId, 'thread_resolved', `thread:${thread.slotId}:resolved`, { chapter: number, subjectKind: 'thread', subjectName: thread.slotId, npcId: thread.npcId, detail: { how } });
}

/**
 * Open what engine facts opened, and settle what they settled. Call after
 * syncLedger. `number` is the chapter in play, `total` the last there is.
 */
export async function syncThreads(campaignId, { number, total, characterId }) {
  // Planted secrets: the id and its metadata, read without the text.
  for (const s of await dbAll(
    `SELECT s.id, c.number, p.npc_id, json_extract(s.payload_json, '$.secret.earliestChapter') AS earliest
       FROM campaign_secrets s JOIN campaign_chapters c ON c.id = s.chapter_id
       LEFT JOIN chapter_people p ON p.chapter_id = s.chapter_id AND p.slot_id = s.person_slot_id WHERE s.campaign_id = ? AND c.status != 'upcoming'`, [campaignId])) {
    await open(campaignId, {
      slotId: `secret-${s.id}`, kind: 'secret', audience: 'secret', label: 'A planted secret', npcId: s.npc_id, secretId: s.id,
      chapter: s.number, earliest: Math.min(total, Math.max(s.number, Number(s.earliest) || s.number)),
    });
  }
  const events = await readLedger(campaignId, { engine: true });
  for (const e of events) {
    if (e.type === 'debt_incurred') {
      await open(campaignId, { slotId: `debt-${e.detail.costId}`, kind: 'debt', audience: 'person', label: `The player is under a ${e.detail.kind} to ${e.subject_name}.`, npcId: e.npc_id, chapter: e.chapter_number, earliest: Math.min(total, e.chapter_number + 1) });
    } else if (e.type === 'promise_made') {
      await open(campaignId, { slotId: `promise-${e.detail.promiseId}`, kind: 'promise', audience: 'person', label: `The player promised ${e.subject_name}, in these words: "${e.detail.words}"`, npcId: e.npc_id, chapter: e.chapter_number, earliest: Math.min(total, e.chapter_number + 1) });
    } else if (['quest_failed', 'quest_refused', 'quest_lapsed'].includes(e.type) && e.detail.kind === 'main') {
      // A refused job may still be taken up and done while its chapter lasts.
      const state = (await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [e.subject_id]))?.state;
      if (!['failed', 'refused'].includes(state)) continue;
      const how = e.type === 'quest_failed' ? 'was taken on and failed' : e.type === 'quest_refused' ? 'was refused for good' : 'was never answered';
      await open(campaignId, { slotId: `hook-${e.subject_id}`, kind: 'hook', label: `The job "${e.subject_name}" ${how}, and nobody has put it right.`, chapter: e.chapter_number, earliest: Math.min(total, e.chapter_number + 1) });
    }
  }

  const dead = await deadNpcIds(campaignId);
  const company = await companyNpcIds(characterId);
  const closings = await dbAll(
    `SELECT t.thread_id, c.number FROM chapter_threads t JOIN campaign_chapters c ON c.id = t.chapter_id JOIN chapter_quests q ON q.chapter_id = c.id AND q.kind = 'main'
      WHERE t.campaign_id = ? AND t.chapter_use = 'closes' AND q.state = 'resolved'`, [campaignId]);
  for (const t of await openThreads(campaignId)) {
    const gone = t.npcId !== null && dead.includes(t.npcId);
    const closed = closings.find((c) => Number(c.thread_id) === Number(t.id));
    let how = null;
    if (closed) how = `settled in chapter ${closed.number}`;
    else if (t.kind === 'antagonist') how = gone ? 'they died' : company.includes(t.npcId) ? 'they joined the party' : null;
    else if (t.kind === 'secret') {
      if (events.some((e) => e.type === 'secret_surfaced' && Number(e.subject_id) === Number(t.secretId))) how = 'it surfaced';
      else if (gone) {
        // The holder is dead: it lives on with somebody else who knows it, or goes with them.
        const heir = await whoElseKnows(t.secretId, dead);
        if (heir) await dbRun('UPDATE open_threads SET npc_id = ? WHERE id = ?', [heir, t.id]);
        else how = 'nobody living knows it';
      }
    } else if (t.kind === 'promise') {
      how = events.some((e) => e.type === 'promise_kept' && `promise-${e.detail.promiseId}` === t.slotId) ? 'it was kept' : gone ? 'the person it was made to died' : null;
    } else if (t.kind === 'debt' && gone) how = 'the person it was owed to died';
    if (how) await resolveThread(campaignId, t, number, how);
  }
}

/** The npc id of somebody living who also knows this secret, or null. Reads its knowledge flags, not its text. */
async function whoElseKnows(secretId, dead) {
  const row = await dbGet("SELECT chapter_id, person_slot_id, json_extract(payload_json, '$.secret.knowledgeFlags') AS flags FROM campaign_secrets WHERE id = ?", [secretId]);
  const slots = safeParse(row?.flags, []).filter((f) => f?.knows === 1 && f.id !== 'pc' && f.id !== row.person_slot_id).map((f) => f.id);
  if (!slots.length) return null;
  const people = await dbAll(`SELECT npc_id FROM chapter_people WHERE chapter_id = ? AND slot_id IN (${slots.map(() => '?').join(', ')})`, [row.chapter_id, ...slots]);
  return people.map((p) => Number(p.npc_id)).find((id) => !dead.includes(id)) ?? null;
}

/**
 * Keep the spine whole: a campaign with chapters ahead always has an antagonist
 * and a situation open, and the first chapter's longest-held secret becomes its
 * long-lived one. A new one comes from the chapter that has just been built.
 */
export async function openArcs(campaignId, { chapter, seed, total }) {
  if (chapter.number >= total) return;
  const arcs = rollArcs(`${seed}|${chapter.number}`, total - chapter.number + 1);
  const from = (n) => Math.min(total, chapter.number - 1 + n);
  const threads = await openThreads(campaignId);
  const name = (kind) => (chapter.number === 1 ? `arc-${kind}` : `arc-${kind}-${chapter.number}`);
  if (!threads.some((t) => t.kind === 'antagonist')) {
    const dead = await deadNpcIds(campaignId);
    const company = await companyNpcIds(chapter.character_id);
    const people = (await dbAll('SELECT * FROM chapter_people WHERE chapter_id = ? ORDER BY id', [chapter.id])).filter((p) => !dead.includes(Number(p.npc_id)) && !company.includes(Number(p.npc_id)));
    const them = HOSTILE_ROLES.map((r) => people.find((p) => p.role === r)).find(Boolean);
    if (them) await open(campaignId, { slotId: name('antagonist'), kind: 'antagonist', label: `${them.name}, ${them.role}, stands against the player.`, npcId: them.npc_id, chapter: chapter.number, earliest: from(arcs.antagonist) });
  }
  if (!threads.some((t) => t.kind === 'situation')) {
    await open(campaignId, { slotId: name('situation'), kind: 'situation', label: chapter.situation, chapter: chapter.number, earliest: from(arcs.situation) });
  }
  if (chapter.number === 1 && !(await dbGet("SELECT 1 AS ok FROM open_threads WHERE campaign_id = ? AND slot_id = 'arc-secret'", [campaignId]))) {
    const secrets = threads.filter((t) => t.kind === 'secret').sort((a, b) => b.earliestChapter - a.earliestChapter || a.id - b.id);
    if (secrets[0]) {
      await dbRun("UPDATE open_threads SET slot_id = 'arc-secret', earliest_chapter = MAX(earliest_chapter, ?) WHERE id = ?", [from(arcs.secret), secrets[0].id]);
      await recordEvent(campaignId, 'thread_opened', 'thread:arc-secret:opened', { chapter: 1, subjectKind: 'thread', subjectName: 'arc-secret', npcId: secrets[0].npcId, detail: { kind: 'secret', was: secrets[0].slotId } });
    }
  }
}

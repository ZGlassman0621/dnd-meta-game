/**
 * The event ledger: what the ENGINE saw happen in a row-built campaign
 * (docs/pm/campaign-rolling-build, 2026-11-30). Later chapters are built from it
 * and from row states, never from a summary a model wrote.
 *
 * Append-only and written once: every fact has a key, and the table refuses
 * updates. syncLedger compares engine state with what is already written, so a
 * death or a lost item is recorded whichever of the many code paths caused it.
 *
 * Every event has an audience and a basis:
 *   audience  public   anyone in the campaign's world may know it
 *             person   the ids in audience_json know it ('pc' or an npc id)
 *             secret   the engine only: no prompt, no page
 *   basis     fact     it is so in engine state
 *             told     somebody was told it. That does not make it true
 *             agreed   the player's own explicit act, with a button
 *
 * No secret's text is ever written here: a secret is an id.
 */
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { MORAL_TAGS } from './campaignBuilder/catalogs.js';

const APART = ['dismissed', 'departed', 'left'];
const DEAD_COMPANION = ['dead', 'deceased'];

/** Every event type: who may know of it, and what kind of claim it is. */
export const EVENT_TYPES = Object.freeze({
  campaign_began: { audience: 'secret', basis: 'fact' }, // the starting inventory and company, for comparing
  chapter_began: { audience: 'public', basis: 'fact' },
  chapter_advanced: { audience: 'public', basis: 'fact' },
  quest_offered: { audience: 'public', basis: 'told' }, // the giver's word, not the world's
  quest_accepted: { audience: 'public', basis: 'agreed' },
  approach_refused: { audience: 'public', basis: 'agreed' },
  quest_refused: { audience: 'public', basis: 'agreed' },
  line_refused: { audience: 'public', basis: 'agreed' }, // one moral content tag of a quest refused for good
  quest_lapsed: { audience: 'public', basis: 'fact' }, // never answered before the chapter ended
  quest_resolved: { audience: 'public', basis: 'fact' },
  quest_failed: { audience: 'public', basis: 'fact' },
  pay_kept: { audience: 'public', basis: 'fact' }, // paid ahead for a job that was never done (keptPayService)
  hook_ended: { audience: 'secret', basis: 'fact' }, // what became of a job nobody saw to; the player has not heard
  record_corrected: { audience: 'person', basis: 'fact' }, // a miscount put right, with what it was; never a change to what was played
  word_reached: { audience: 'person', basis: 'told' }, // and now they have
  person_died: { audience: 'public', basis: 'fact' },
  person_returned: { audience: 'public', basis: 'fact' }, // a spell brought them back from the dead
  hero_returned: { audience: 'person', basis: 'fact' }, // the player's companions carried them to it: whoever carried them knows
  person_fled: { audience: 'public', basis: 'fact' },
  person_joined: { audience: 'public', basis: 'fact' },
  person_departed: { audience: 'public', basis: 'fact' },
  person_met: { audience: 'person', basis: 'fact' }, // the player and they have been in one place, or company
  session_began: { audience: 'public', basis: 'fact' },
  session_ended: { audience: 'public', basis: 'fact' },
  place_discovered: { audience: 'person', basis: 'told' },
  place_entered: { audience: 'public', basis: 'fact' },
  place_cleared: { audience: 'public', basis: 'fact' },
  place_destroyed: { audience: 'public', basis: 'fact' },
  item_acquired: { audience: 'person', basis: 'fact' },
  item_lost: { audience: 'person', basis: 'fact' },
  clock_ticked: { audience: 'public', basis: 'fact' },
  clock_step_told: { audience: 'person', basis: 'told' },
  debt_incurred: { audience: 'person', basis: 'fact' },
  promise_made: { audience: 'person', basis: 'agreed' },
  promise_kept: { audience: 'person', basis: 'fact' },
  promise_broken: { audience: 'person', basis: 'fact' }, // the engine gave up waiting
  secret_planted: { audience: 'secret', basis: 'fact' },
  secret_surfaced: { audience: 'person', basis: 'told' }, // to everybody present, by name in audience_json
  secret_pressed: { audience: 'person', basis: 'fact' }, // and nothing given: they know the player is asking
  fact_told: { audience: 'person', basis: 'told' },
  fact_witnessed: { audience: 'person', basis: 'fact' },
  thread_opened: { audience: 'secret', basis: 'fact' },
  thread_carried: { audience: 'secret', basis: 'fact' },
  thread_resolved: { audience: 'secret', basis: 'fact' },
});

/** The insert for one event. A key already written is left as it is. */
function eventInsert(campaignId, type, key, fields = {}) {
  const rule = Object.hasOwn(EVENT_TYPES, type) ? EVENT_TYPES[type] : null;
  if (!rule) throw new TypeError(`campaign ledger: "${type}" is not an event type`);
  const { knownTo = rule.audience === 'person' ? ['pc'] : [], chapter = null, subjectKind = null, subjectId = null, subjectName = null, npcId = null, detail = {}, day = null } = fields;
  return {
    sql: `INSERT OR IGNORE INTO campaign_events (campaign_id, chapter_number, event_key, type, audience, audience_json, basis, subject_kind, subject_id, subject_name, npc_id, detail_json, game_day)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [campaignId, chapter, key, type, rule.audience, JSON.stringify(knownTo), rule.basis, subjectKind, subjectId, subjectName, npcId, JSON.stringify(detail), day],
  };
}

const worldDay = async (campaignId) => (await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]))?.current_day ?? null;

/** The session being played in this campaign, or null between sessions. */
const sessionInPlay = async (campaignId) => (await dbGet(`SELECT s.id FROM dm_sessions s JOIN campaign_chapters c ON c.character_id = s.character_id
  WHERE c.campaign_id = ? AND s.status = 'active' ORDER BY s.id DESC LIMIT 1`, [campaignId]))?.id ?? null;

const stamped = (fields, session) => (session === null ? fields : { ...fields, detail: { ...fields.detail, session } });

/** Write one event, with the day and session it happened in. Returns true when it was new. */
export async function recordEvent(campaignId, type, key, fields = {}) {
  const day = fields.day ?? await worldDay(campaignId);
  const { sql, args } = eventInsert(campaignId, type, key, stamped({ ...fields, day }, await sessionInPlay(campaignId)));
  return Number((await dbRun(sql, args)).changes) > 0;
}

const parsed = (row) => ({ ...row, detail: safeParse(row.detail_json, {}), knownTo: safeParse(row.audience_json, []) });

/**
 * The ledger as somebody may read it, oldest first. With no reader: public facts
 * only. `reader` ('pc' or an npc id) adds what that person knows. Secret events
 * come out only with { engine: true }, which nothing that builds a prompt or a
 * page may pass.
 */
export async function readLedger(campaignId, { reader = null, engine = false, types = null } = {}) {
  const rows = (await dbAll('SELECT * FROM campaign_events WHERE campaign_id = ? ORDER BY id', [campaignId])).map(parsed);
  return rows.filter((e) => (engine || e.audience === 'public' || (e.audience === 'person' && reader !== null && e.knownTo.includes(reader)))
    && (!types || types.includes(e.type)));
}

/** Ways of asking refused for one quest, oldest first. No method is closed beyond its quest. */
export async function refusedMethods(campaignId, questRowId) {
  const events = await readLedger(campaignId, { types: ['approach_refused'] });
  return [...new Set(events.filter((e) => Number(e.subject_id) === Number(questRowId)).map((e) => e.detail.axis).filter(Boolean))];
}

/**
 * Moral content tags the player has refused in this campaign, oldest first. Nothing
 * clears one. A line of any other tag, written before only moral ones counted, stays
 * in the ledger as history and is not read.
 */
export async function refusedLines(campaignId) {
  const events = await readLedger(campaignId, { types: ['line_refused'] });
  return [...new Set(events.map((e) => e.detail.tag).filter((t) => MORAL_TAGS.includes(t)))];
}

/** npc ids the ledger says are dead: those whose death nothing has undone since. */
export async function deadNpcIds(campaignId) {
  const last = new Map();
  for (const e of await readLedger(campaignId, { types: ['person_died', 'person_returned'] })) last.set(Number(e.npc_id), e.type);
  return [...last].filter(([, type]) => type === 'person_died').map(([id]) => id);
}

/** The key a death is written under: a later one, after a return, is a new event. */
const diedKey = (npcId, returns) => `npc:${npcId}:died${returns ? `:${returns + 1}` : ''}`;

/** Somebody dead was brought back to life. The death goes on record first, if it is not there. */
export async function recordReturn(campaignId, npc, { cause }) {
  if (!campaignId || (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [campaignId]))?.build_kind !== 'rows') return;
  await syncLedger(campaignId);
  const id = Number(npc.id);
  const returns = (await readLedger(campaignId, { types: ['person_returned'] })).filter((e) => Number(e.npc_id) === id).length;
  const chapter = (await dbGet("SELECT number FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]))?.number ?? null;
  const about = { chapter, subjectKind: 'person', subjectName: npc.name, npcId: id };
  await recordEvent(campaignId, 'person_died', diedKey(id, returns), about);
  await recordEvent(campaignId, 'person_returned', `npc:${id}:returned:${returns + 1}`, { ...about, detail: { by: cause } });
}

/** npc ids now travelling with the party. */
export async function companyNpcIds(characterId) {
  const rows = await dbAll('SELECT npc_id, status FROM companions WHERE recruited_by_character_id = ?', [characterId]);
  return rows.filter((c) => !APART.includes(c.status) && !DEAD_COMPANION.includes(c.status)).map((c) => Number(c.npc_id));
}

/** Names the character holds at least one of, lower-cased name -> name as written. */
async function heldItems(characterId) {
  const inv = safeParse((await dbGet('SELECT inventory FROM characters WHERE id = ?', [characterId]))?.inventory, []);
  const held = {};
  for (const i of Array.isArray(inv) ? inv : []) {
    const name = String(i?.name ?? i ?? '').trim();
    if (name && (i?.quantity ?? 1) > 0) held[name.toLowerCase()] = name;
  }
  return held;
}

async function syncQuests(campaignId, chapter, put) {
  const quests = await dbAll(
    `SELECT q.*, p.npc_id AS giver_npc, p.name AS giver_name, COALESCE(n.lifecycle_status, 'alive') AS giver_life FROM chapter_quests q
       LEFT JOIN chapter_people p ON p.id = q.giver_person_id LEFT JOIN npcs n ON n.id = p.npc_id WHERE q.chapter_id = ? ORDER BY q.id`, [chapter.id]);
  for (const q of quests) {
    const about = { subjectKind: 'quest', subjectId: q.id, subjectName: q.title, npcId: q.giver_npc, detail: { kind: q.kind, giver: q.giver_name } };
    const approaches = await dbAll('SELECT * FROM quest_approaches WHERE chapter_quest_id = ? ORDER BY id', [q.id]);
    await put('quest_offered', `quest:${q.id}:offered`, about);
    for (const a of approaches.filter((x) => x.status === 'refused')) {
      await put('approach_refused', `approach:${a.id}:refused`, { ...about, detail: { ...about.detail, axis: a.method || null, approachId: a.id } });
    }
    if (['accepted', 'resolved', 'failed'].includes(q.state)) await put('quest_accepted', `quest:${q.id}:accepted`, about);
    if (q.state === 'refused') {
      // The player refused it for good only when no way of asking is left; otherwise the chapter ended first.
      const lapsed = approaches.some((a) => a.status === 'open');
      await put(lapsed ? 'quest_lapsed' : 'quest_refused', `quest:${q.id}:${lapsed ? 'lapsed' : 'refused'}`, about);
      if (!lapsed) for (const tag of safeParse(q.content_tags_json, []).filter((t) => MORAL_TAGS.includes(t))) await put('line_refused', `quest:${q.id}:line:${tag}`, { ...about, detail: { ...about.detail, tag } });
    }
    if (q.state === 'resolved') {
      await put('quest_resolved', `quest:${q.id}:resolved`, { ...about, detail: { ...about.detail, goldEach: q.reward_gold_each } });
      // A job done is something done for whoever asked it (secretKeyService). Written once.
      if (q.giver_npc) await (await import('./secretKeyService.js')).recordBond({ campaignId, npcId: Number(q.giver_npc), kind: 'favor', what: `Did the job they asked for: ${q.title}`, exact: true });
    }
    if (q.state === 'failed') {
      const why = q.giver_life === 'deceased' ? 'giver_died'
        : safeParse(q.objectives_json, []).some((o) => o.required && o.state === 'lost') ? 'objective_lost'
          : chapter.exit_reason === 'consequence' ? 'ran_out_of_time' : 'left_unfinished';
      await put('quest_failed', `quest:${q.id}:failed`, { ...about, detail: { ...about.detail, why } });
    }
  }
  return quests;
}

async function syncItems(campaignId, characterId, put) {
  const held = await heldItems(characterId);
  const history = await readLedger(campaignId, { engine: true, types: ['campaign_began', 'item_acquired', 'item_lost'] });
  // No baseline yet means this very sync is writing it: nothing has changed hands.
  if (!history.some((e) => e.type === 'campaign_began')) return;
  const had = {};
  const changes = {};
  for (const e of history) {
    if (e.type === 'campaign_began') for (const [key, name] of Object.entries(e.detail.items || {})) had[key] = name;
    else {
      const key = e.subject_name.toLowerCase();
      changes[key] = (changes[key] || 0) + 1;
      if (e.type === 'item_acquired') had[key] = e.subject_name;
      else delete had[key];
    }
  }
  const change = async (type, key, name) => put(type, `item:${key}:${(changes[key] || 0) + 1}`, { subjectKind: 'item', subjectName: name });
  for (const [key, name] of Object.entries(held)) if (!Object.hasOwn(had, key)) await change('item_acquired', key, name);
  for (const [key, name] of Object.entries(had)) if (!Object.hasOwn(held, key)) await change('item_lost', key, name);
}

async function syncCompany(campaignId, characterId, put, returnsOf) {
  const rows = await dbAll(`SELECT c.*, n.name, COALESCE(n.lifecycle_status, 'alive') AS life FROM companions c JOIN npcs n ON n.id = c.npc_id
    WHERE c.recruited_by_character_id = ? ORDER BY c.id`, [characterId]);
  const history = await readLedger(campaignId, { engine: true, types: ['campaign_began', 'person_joined', 'person_departed'] });
  // No baseline yet means this very sync is writing it: nobody has moved.
  const began = history.find((e) => e.type === 'campaign_began');
  if (!began) return;
  const before = new Set(began.detail.companions || []);
  const moves = {};
  for (const e of history.filter((x) => x.subject_kind === 'companion')) (moves[e.subject_id] ??= []).push(e.type);
  for (const c of rows) {
    const about = { subjectKind: 'companion', subjectId: c.id, subjectName: c.name, npcId: c.npc_id };
    const past = moves[c.id] || [];
    const wasIn = past.length ? past.at(-1) === 'person_joined' : before.has(c.id);
    const isIn = !APART.includes(c.status) && !DEAD_COMPANION.includes(c.status);
    if (DEAD_COMPANION.includes(c.status) || c.life === 'deceased') {
      // Somebody who died before this campaign never was in it.
      if (wasIn || past.length) await put('person_died', diedKey(c.npc_id, returnsOf(c.npc_id)), { subjectKind: 'person', subjectName: c.name, npcId: c.npc_id });
    } else if (isIn && !wasIn) await put('person_joined', `companion:${c.id}:${past.length + 1}`, about);
    else if (!isIn && wasIn) await put('person_departed', `companion:${c.id}:${past.length + 1}`, about);
  }
}

/** The words of a promise on one line. All of them: a player's words are never cut. */
const oneLine = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/** The relationship's own entry for a spoken promise: its deadline and how it came out. */
async function heldPromise(p) {
  const rel = await dbGet('SELECT promises_made FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [p.character_id, p.npc_id]);
  return safeParse(rel?.promises_made, []).find((x) => oneLine(x.promise) === oneLine(p.promise)) || null;
}

/**
 * The world-clock day a promise falls due, or null. The deadline is kept with the
 * relationship in the character's own day of the year; `day` counts without wrapping.
 */
async function promiseDueDay(p, day) {
  if (day === null) return null;
  const held = await heldPromise(p);
  if (!held?.deadline_game_day) return null;
  const today = (await dbGet('SELECT game_day FROM characters WHERE id = ?', [p.character_id]))?.game_day;
  if (!today) return null;
  const left = held.deadline_game_day - today;
  return day + (left > 365 ? left - 365 : left);
}

/**
 * Write everything engine state says that the ledger does not yet. Safe at any
 * time, any number of times. A campaign that is not row-built has no ledger.
 */
export async function syncLedger(campaignId) {
  const chapters = await dbAll("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status != 'upcoming' ORDER BY number", [campaignId]);
  if (!chapters.length) return;
  const characterId = chapters[0].character_id;
  const now = chapters.find((c) => c.status !== 'advanced') || chapters.at(-1);
  const day = await worldDay(campaignId);
  const session = await sessionInPlay(campaignId);
  const written = new Set((await dbAll('SELECT event_key FROM campaign_events WHERE campaign_id = ?', [campaignId])).map((e) => e.event_key));
  const returnsOf = (npcId) => [...written].filter((k) => k.startsWith(`npc:${npcId}:returned:`)).length;
  const fresh = [];
  const put = async (type, key, fields) => {
    if (written.has(key)) return;
    written.add(key);
    fresh.push(eventInsert(campaignId, type, key, stamped({ chapter: now.number, day, ...fields }, session)));
  };

  if (!(await dbGet("SELECT 1 AS ok FROM campaign_events WHERE campaign_id = ? AND event_key = 'campaign:began'", [campaignId]))) {
    const company = await dbAll('SELECT id, status FROM companions WHERE recruited_by_character_id = ?', [characterId]);
    await put('campaign_began', 'campaign:began', { detail: {
      items: await heldItems(characterId),
      companions: company.filter((c) => !APART.includes(c.status) && !DEAD_COMPANION.includes(c.status)).map((c) => c.id),
    } });
  }
  // The first sync is the build's own: whatever session the character has open then, nothing in it has happened here.
  const inPlay = session !== null && written.has('campaign:began') && !fresh.some((f) => f.args[2] === 'campaign:began');
  if (inPlay) await put('session_began', `session:${session}:began`, { detail: {} });
  for (const s of await dbAll(`SELECT id FROM dm_sessions WHERE character_id = ? AND status = 'completed'`, [characterId])) {
    if (written.has(`session:${s.id}:began`)) await put('session_ended', `session:${s.id}:ended`, { detail: { session: s.id } });
  }
  for (const chapter of chapters) {
    const here = (fields) => ({ chapter: chapter.number, ...fields });
    const aboutChapter = here({ subjectKind: 'chapter', subjectId: chapter.id, subjectName: chapter.title });
    await put('chapter_began', `chapter:${chapter.id}:began`, aboutChapter);
    for (const s of await dbAll('SELECT s.id, s.tier, p.npc_id FROM campaign_secrets s LEFT JOIN chapter_people p ON p.chapter_id = s.chapter_id AND p.slot_id = s.person_slot_id WHERE s.chapter_id = ?', [chapter.id])) {
      await put('secret_planted', `secret:${s.id}:planted`, here({ subjectKind: 'secret', subjectId: s.id, npcId: s.npc_id, detail: { tier: s.tier } }));
    }
    const quests = await syncQuests(campaignId, chapter, (type, key, fields) => put(type, key, here(fields)));
    for (const p of await dbAll('SELECT p.*, l.times_visited FROM chapter_places p LEFT JOIN locations l ON l.id = p.location_id WHERE p.chapter_id = ? ORDER BY p.id', [chapter.id])) {
      const about = { subjectKind: 'place', subjectId: p.id, subjectName: p.name };
      const job = quests.some((q) => Number(q.place_id) === Number(p.id) && ['accepted', 'resolved', 'failed'].includes(q.state));
      if (p.entered || job) await put('place_discovered', `place:${p.id}:discovered`, about);
      if (p.entered) await put('place_entered', `place:${p.id}:entered`, about);
      if (p.cleared) await put('place_cleared', `place:${p.id}:cleared`, about);
      if (p.destroyed) await put('place_destroyed', `place:${p.id}:destroyed`, about);
    }
    for (const p of await dbAll(`SELECT p.*, COALESCE(n.lifecycle_status, 'alive') AS life FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id WHERE p.chapter_id = ? ORDER BY p.id`, [chapter.id])) {
      const about = { subjectKind: 'person', subjectId: p.id, subjectName: p.name, npcId: p.npc_id, detail: { role: p.role } };
      if (p.life === 'deceased') await put('person_died', diedKey(p.npc_id, returnsOf(p.npc_id)), about);
      else if (p.fled) await put('person_fled', `person:${p.id}:fled`, about);
    }
    const steps = safeParse(chapter.clock_steps_json, []);
    for (let n = 1; n <= chapter.clock_done; n++) await put('clock_ticked', `clock:${chapter.id}:${n}`, here({ subjectKind: 'clock', subjectId: chapter.id, detail: { step: n, of: steps.length, kind: steps[n - 1]?.kind ?? null } }));
    for (let n = 1; n <= chapter.clock_told; n++) await put('clock_step_told', `clock:${chapter.id}:${n}:told`, here({ subjectKind: 'clock', subjectId: chapter.id, detail: { step: n } }));
    if (chapter.status === 'advanced') {
      const place = await dbGet('SELECT name FROM chapter_places WHERE id = ?', [chapter.current_place_id]);
      await put('chapter_advanced', `chapter:${chapter.id}:advanced`, { ...aboutChapter, detail: { exit: chapter.exit_reason, at: place?.name ?? null } });
    }
  }
  // Who the player has been with. Only in play: a build puts people in rooms before anybody has met them.
  if (inPlay) {
    const at = await dbGet('SELECT id, name FROM chapter_places WHERE id = ?', [now.current_place_id]);
    const around = await dbAll(`SELECT p.npc_id, p.name, p.role, 0 AS company FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id
        WHERE p.chapter_id = ? AND p.place_id = ? AND p.fled = 0 AND COALESCE(n.lifecycle_status, 'alive') != 'deceased'
      UNION ALL SELECT c.npc_id, n.name, NULL, 1 FROM companions c JOIN npcs n ON n.id = c.npc_id
        WHERE c.recruited_by_character_id = ? AND c.status = 'active' AND COALESCE(n.lifecycle_status, 'alive') != 'deceased'`,
      [now.id, now.current_place_id, characterId]);
    const company = around.filter((p) => p.company).map((p) => Number(p.npc_id));
    for (const p of around) {
      await put('person_met', `npc:${p.npc_id}:met`, {
        subjectKind: 'person', subjectName: p.name, npcId: p.npc_id, knownTo: ['pc', ...new Set([Number(p.npc_id), ...company])],
        detail: { role: p.role, at: p.company ? null : at?.name ?? null },
      });
    }
  }
  await syncItems(campaignId, characterId, put);
  await syncCompany(campaignId, characterId, put, returnsOf);
  for (const c of await dbAll("SELECT * FROM lasting_costs WHERE campaign_id = ? AND kind != 'scar' ORDER BY id", [campaignId])) {
    await put('debt_incurred', `cost:${c.id}`, { subjectKind: 'person', subjectName: c.owed_to, npcId: c.npc_id, knownTo: ['pc', ...(c.npc_id ? [Number(c.npc_id)] : [])], detail: { kind: c.kind, costId: c.id } });
  }
  for (const p of await dbAll("SELECT * FROM spoken_promises WHERE campaign_id = ? AND state IN ('agreed', 'kept') ORDER BY id", [campaignId])) {
    const due = await promiseDueDay(p, day);
    const about = { subjectKind: 'person', subjectId: p.id, subjectName: p.npc_name, npcId: p.npc_id, knownTo: ['pc', Number(p.npc_id)], detail: { promiseId: p.id, words: p.promise, ...(due === null ? {} : { due }) } };
    await put('promise_made', `promise:${p.id}:made`, about);
    if (p.state === 'kept') await put('promise_kept', `promise:${p.id}:kept`, about);
    else if ((await heldPromise(p))?.status === 'broken') await put('promise_broken', `promise:${p.id}:broken`, about);
  }
  // In the order found, all or none.
  if (fresh.length) await db.batch(fresh, 'write');
}

/**
 * A secret came out: to the player ('pc'), to an npc id, or to a list of them at
 * once. Recorded as an event; the secret's text is neither read nor written.
 */
export async function recordSecretSurfaced(campaignId, secretId, to, how = null) {
  const audience = Array.isArray(to) ? to : [to];
  const secret = await dbGet(`SELECT s.id, p.npc_id, p.name FROM campaign_secrets s
    LEFT JOIN chapter_people p ON p.chapter_id = s.chapter_id AND p.slot_id = s.person_slot_id WHERE s.id = ? AND s.campaign_id = ?`, [secretId, campaignId]);
  if (!secret) return { success: false, reason: 'no such secret in this campaign' };
  const chapter = await dbGet("SELECT number FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') LIMIT 1", [campaignId]);
  const recorded = await recordEvent(campaignId, 'secret_surfaced', `secret:${secret.id}:surfaced:${audience.join('+')}`, {
    chapter: chapter?.number ?? null, knownTo: audience, subjectKind: 'secret', subjectId: secret.id, npcId: secret.npc_id, detail: { to: audience, ...(how ? { how } : {}) },
  });
  return { success: true, recorded };
}

// ── Promises: only the player can make one ─────────────────────────────────

/**
 * The DM marked a promise (PROMISE_MADE). That is the DM's reading of what was
 * said, so the player is asked; only their own "yes" puts it in the ledger.
 */
export async function askAboutPromise(campaignId, characterId, npc, promise) {
  const text = oneLine(promise);
  if (!campaignId || !text) return;
  if ((await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [campaignId]))?.build_kind !== 'rows') return;
  const same = await dbGet('SELECT 1 AS ok FROM spoken_promises WHERE campaign_id = ? AND npc_id = ? AND LOWER(promise) = LOWER(?)', [campaignId, npc.id, text]);
  if (!same) await dbRun('INSERT INTO spoken_promises (campaign_id, character_id, npc_id, npc_name, promise) VALUES (?, ?, ?, ?, ?)', [campaignId, characterId, npc.id, npc.name, text]);
}

export const promisesAsked = (campaignId) => dbAll("SELECT id, npc_name, promise FROM spoken_promises WHERE campaign_id = ? AND state = 'asked' ORDER BY id", [campaignId]);

/** The player's answer, once. A denied promise is nobody's to collect. */
export async function answerPromise(campaignId, promiseId, agreed) {
  const row = await dbGet('SELECT * FROM spoken_promises WHERE id = ? AND campaign_id = ?', [promiseId, campaignId]);
  if (!row) return { success: false, reason: 'no such promise in this campaign' };
  const r = await dbRun("UPDATE spoken_promises SET state = ? WHERE id = ? AND state = 'asked'", [agreed ? 'agreed' : 'denied', row.id]);
  if (!Number(r.changes)) return { success: false, reason: 'that promise has been answered already' };
  if (!agreed) {
    const rel = await dbGet('SELECT id, promises_made FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [row.character_id, row.npc_id]);
    const list = safeParse(rel?.promises_made, []);
    const held = list.find((p) => p.status === 'pending' && oneLine(p.promise) === row.promise);
    if (held) {
      held.status = 'denied';
      await dbRun('UPDATE npc_relationships SET promises_made = ? WHERE id = ?', [JSON.stringify(list), rel.id]);
    }
    // Nor is it something the DM remembers as having happened.
    await dbRun("UPDATE canon_facts SET is_active = 0 WHERE campaign_id = ? AND character_id = ? AND category = 'promise' AND subject = ? AND instr(fact, ?) > 0", [row.campaign_id, row.character_id, row.npc_name, row.promise]);
  }
  await syncLedger(campaignId);
  return { success: true, promise: row.promise, state: agreed ? 'agreed' : 'denied' };
}

/** The engine settled a promise as kept (PROMISE_FULFILLED matched one on record). */
export async function keepPromise(campaignId, npcId, promise) {
  const words = oneLine(promise);
  if (!campaignId || !words) return;
  await dbRun("UPDATE spoken_promises SET state = 'kept' WHERE campaign_id = ? AND npc_id = ? AND promise = ? AND state = 'agreed'", [campaignId, npcId, words]);
}

// ── What a build may be told ───────────────────────────────────────────────

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
/** The player's own death and return, in one sentence. */
export const heroReturnWords = (d) => `The player died. ${listed(d.carriers)} ${d.place ? `carried the body to ${d.place}, and` : 'stayed with the body, and'} ${d.by} brought them back to life.`;

const WHY = { giver_died: 'the one who asked for it died', objective_lost: 'what it was about was lost', ran_out_of_time: 'time ran out', left_unfinished: 'it was left unfinished' };
const SAY = {
  quest_resolved: (e) => `The job "${e.subject_name}"${e.detail.giver ? `, given by ${e.detail.giver},` : ''} was done.`,
  pay_kept: (e) => `${e.detail.giver} had paid ahead for "${e.subject_name}", and it was never done.`,
  quest_failed: (e) => `The job "${e.subject_name}" failed: ${WHY[e.detail.why] || 'it went wrong'}.`,
  quest_refused: (e) => `The player refused the job "${e.subject_name}" for good.`,
  quest_lapsed: (e) => `The job "${e.subject_name}" was never answered.`,
  line_refused: (e) => (!MORAL_TAGS.includes(e.detail.tag) ? null : `The player will not be asked to ${e.detail.tag}: they refused "${e.subject_name}", which asked it.`),
  approach_refused: (e) => (e.detail.axis ? `The player refused to be drawn into "${e.subject_name}" by ${e.detail.axis}.` : null),
  person_died: (e) => `${e.subject_name} is dead.`,
  person_returned: (e) => `${e.subject_name} died, and was brought back to life by ${e.detail.by}.`,
  hero_returned: (e) => heroReturnWords(e.detail),
  person_fled: (e) => `${e.subject_name} fled and is still out there.`,
  person_joined: (e) => `${e.subject_name} joined the player's company.`,
  person_departed: (e) => `${e.subject_name} left the player's company.`,
  place_cleared: (e) => `${e.subject_name} was cleared of its dangers.`,
  place_destroyed: (e) => `${e.subject_name} was destroyed.`,
  item_acquired: (e) => `The player came to hold: ${e.subject_name}.`,
  item_lost: (e) => `The player no longer has: ${e.subject_name}.`,
  debt_incurred: (e) => `The player is under a ${e.detail.kind} to ${e.subject_name}.`,
  promise_made: (e) => `The player promised ${e.subject_name}, in these words: "${e.detail.words}"`,
  promise_kept: (e) => `The player kept a promise to ${e.subject_name}.`,
  chapter_advanced: (e) => `Chapter ${e.chapter_number} ended ${e.detail.exit === 'consequence' ? 'because nobody acted in time' : 'when what it waited for was done'}.`,
};
const ALWAYS = ['person_died', 'person_returned', 'hero_returned', 'place_destroyed', 'line_refused'];
const LAST_CHAPTER = ['quest_resolved', 'quest_failed', 'pay_kept', 'quest_refused', 'quest_lapsed', 'person_fled', 'person_joined', 'person_departed', 'place_cleared', 'chapter_advanced'];
export const MAX_RECORD_LINES = 30;
const MAX_LINE = 240;

/** One line of data: no line breaks, no markers, nothing that could close the fence it sits in. */
export const dataLine = (text) => wholeLine(text).slice(0, MAX_LINE);
const wholeLine = (text) => oneLine(String(text).replace(/[<>[\]{}`]/g, ''));

/**
 * The slice of the ledger a chapter build is given, as plain lines: what the
 * chapter's own people, places and threads were part of, every death, and how
 * the last chapter came out. Never the whole history, never a secret event.
 */
export async function ledgerSlice(campaignId, { npcIds = [], placeRowIds = [], chapterNumber }) {
  const events = await readLedger(campaignId, { reader: 'pc' });
  const dead = await deadNpcIds(campaignId);
  const wanted = events.filter((e) => Object.hasOwn(SAY, e.type) && !(e.type === 'person_died' && !dead.includes(Number(e.npc_id))) && (
    ALWAYS.includes(e.type)
    || (LAST_CHAPTER.includes(e.type) && e.chapter_number === chapterNumber - 1)
    || (e.npc_id !== null && npcIds.includes(Number(e.npc_id)))
    || (e.subject_kind === 'place' && placeRowIds.includes(Number(e.subject_id)))
    || (e.subject_kind === 'item' && e.chapter_number === chapterNumber - 1)
  ));
  const must = wanted.filter((e) => ALWAYS.includes(e.type));
  const rest = wanted.filter((e) => !ALWAYS.includes(e.type)).slice(-Math.max(0, MAX_RECORD_LINES - must.length));
  const kept = new Set([...must, ...rest]);
  // A promise carries the player's own words, so its line is never shortened.
  const say = (e) => { const s = SAY[e.type](e); return s && (e.type === 'promise_made' ? wholeLine(s) : dataLine(s)); };
  return [...new Set(wanted.filter((e) => kept.has(e)).map(say).filter(Boolean))];
}

export default { recordEvent, readLedger, syncLedger, ledgerSlice };

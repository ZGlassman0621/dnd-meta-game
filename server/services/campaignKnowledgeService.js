/**
 * Who knows what (docs/pm/campaign-secrets-knowledge, 2026-11-30).
 *
 * A fact is known to somebody when it is public, or when they are flagged as knowing
 * it; a fact under another is known only with its parent. A locked one (a secret's
 * payload) is in nobody's prompt, whoever knows it.
 *
 * How somebody comes to know:
 *   seeded     at build: your own facts; your place's; what the outline says
 *   told       the player said it to you, or somebody said it to the player
 *   witnessed  you were there when it was said, or you came to the place
 *   revealed   an engine reveal, with you present (campaignRevealService.js)
 *
 * One model call plays everybody, so a prompt is cut to who is SPEAKING this turn
 * (their voices): what any of them does not know is left out of it. Left out, not
 * marked: nobody can play round a fact they can see.
 */
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { keyWords, namesIn } from './campaignBuilder/senseChecks.js';
import { recordEvent } from './campaignLedgerService.js';
import { revealedTexts } from './campaignPayloadService.js';
import { guards, judgeReply, plainReply } from './campaignBuilder/replyGuard.js';
import { isPhysicalAction, plainAct } from './campaignBuilder/playerAction.js';
import { putAfterWords, requestsIn } from './campaignBuilder/requests.js';
import { estimateTokens } from '../utils/contextManager.js';

export const PC = 'pc';
/** Facts from play one prompt may carry; the oldest go first. Builder's number. */
export const MAX_LEARNED = 24;
/** Share of a fact's key words, and the least number of them, that count as saying it. Builder's numbers. */
export const SAID_SHARE = 0.6;
export const SAID_MIN = 2;
/** The same for a revealed payload, where a wrong yes only hides a line from a summary. */
const PAYLOAD_SHARE = 0.34;

const num = (v) => (v === PC ? PC : Number(v));

// ── Facts ──────────────────────────────────────────────────────────────────

/** Seeding one chapter's facts. `exec` is the build's transaction. Returns the new fact's id. */
export async function seedFact(exec, { campaignId, chapterId, on, id, name, kind = 'fact', audience, text = null, secretId = null, parentId = null, knowers = [] }) {
  const factId = Number((await exec({
    sql: 'INSERT INTO campaign_facts (campaign_id, chapter_id, parent_id, subject_kind, subject_id, subject_name, kind, audience, text, secret_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    args: [campaignId, chapterId, parentId, on, id, name, kind, audience, text, secretId],
  })).lastInsertRowid);
  for (const k of new Set(knowers.map(String))) {
    await exec({ sql: "INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", args: [factId, campaignId, k] });
  }
  return factId;
}

/** What a record that is not established fact may be. */
export const CLAIM_BASES = ['rumor', 'gossip', 'lie'];

/**
 * Record a rumor, a piece of gossip or a lie (invention-fix, Zach 2026-12-16). It is a
 * claim, never a fact: only a protected turn speaks it, as a claim. A rumor must hang
 * from a recorded true core, the fact it leads to; a lie may name the fact it covers.
 * `knowers` are those who tell it. Returns the new row's id.
 */
export async function recordClaim(campaignId, { chapterId, on = 'person', subjectId, subject, basis, text, knowers = [], coreFactId = null, audience = 'flagged', origin = null, topic = null, provenance = null }) {
  if (!CLAIM_BASES.includes(basis)) throw new TypeError(`"${basis}" is not a kind of claim`);
  if (!String(text || '').trim()) throw new TypeError('a claim needs its words');
  if (basis === 'rumor' && coreFactId === null) throw new TypeError('a rumor needs a recorded true core');
  if (coreFactId !== null && !(await dbGet("SELECT 1 AS ok FROM campaign_facts WHERE id = ? AND campaign_id = ? AND basis = 'fact'", [coreFactId, campaignId]))) {
    throw new TypeError('the true core must be a recorded fact of this campaign');
  }
  const id = Number((await dbRun(
    "INSERT INTO campaign_facts (campaign_id, chapter_id, subject_kind, subject_id, subject_name, kind, audience, text, basis, core_fact_id, origin, topic, provenance_json) VALUES (?, ?, ?, ?, ?, 'fact', ?, ?, ?, ?, ?, ?, ?)",
    [campaignId, chapterId, on, subjectId, subject, audience, text, basis, coreFactId, origin, topic, provenance ? JSON.stringify(provenance) : null],
  )).lastInsertRowid);
  for (const k of new Set(knowers.map(String))) {
    await dbRun("INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", [id, campaignId, k]);
  }
  return id;
}

/**
 * Every fact of a campaign with its knowers. A revealed secret comes with its text; a
 * locked one has none. Claims are left out unless asked for, so nothing that treats a
 * row as true ever meets one.
 */
export async function factsOf(campaignId, { claims = false, history = false } = {}) {
  // self-knowledge-invention: a feeling or plan stated again supersedes the older
  // statement, which stays as history and is read only when history is asked for.
  const rows = await dbAll(`SELECT * FROM campaign_facts WHERE campaign_id = ?${claims ? '' : " AND basis = 'fact'"}${history ? '' : ' AND superseded_by IS NULL'} ORDER BY id`, [campaignId]);
  const knowers = await dbAll('SELECT fact_id, knower, source FROM fact_knowers WHERE campaign_id = ? ORDER BY rowid', [campaignId]);
  const texts = await revealedTexts(campaignId, rows.filter((f) => f.kind === 'secret' && f.audience !== 'locked').map((f) => f.secret_id));
  const by = new Map(rows.map((f) => [Number(f.id), {
    id: Number(f.id), parentId: f.parent_id === null ? null : Number(f.parent_id), chapterId: Number(f.chapter_id),
    on: f.subject_kind, subjectId: Number(f.subject_id), subject: f.subject_name, kind: f.kind, audience: f.audience,
    secretId: f.secret_id === null ? null : Number(f.secret_id),
    basis: f.basis, coreFactId: f.core_fact_id === null ? null : Number(f.core_fact_id),
    origin: f.origin ?? null, topic: f.topic ?? null, provenance: f.provenance_json ? safeParse(f.provenance_json, null) : null,
    supersededBy: f.superseded_by == null ? null : Number(f.superseded_by),
    text: f.kind === 'secret' ? (f.audience === 'locked' ? null : texts[Number(f.secret_id)] ?? null) : f.text,
    knowers: new Map(),
  }]));
  for (const k of knowers) by.get(Number(k.fact_id))?.knowers.set(num(k.knower), k.source);
  return [...by.values()];
}

/** Did somebody ever come to know this fact, replaced since or not? `facts` is the whole list, for its parent. */
export function knewOf(fact, who, facts) {
  if (!fact) return false;
  if (fact.parentId !== null && !knewOf(facts.find((f) => f.id === fact.parentId), who, facts)) return false;
  return fact.audience === 'public' || fact.knowers.has(num(who));
}

const byIdOf = new WeakMap();
/** The fact that replaced this one, when the list holds it. */
function successor(fact, facts) {
  if (fact.supersededBy == null) return null;
  let by = byIdOf.get(facts);
  if (!by) { by = new Map(facts.map((f) => [f.id, f])); byIdOf.set(facts, by); }
  return by.get(fact.supersededBy) || null;
}

/**
 * Does somebody know this fact, as what is so now? `facts` is the whole list, for its
 * parent and for what replaced it. per-knower-replacement (Zach, 2026-12-20): a person
 * answers from what they actually know, even when it is out of date. A replaced fact is
 * still theirs while they know nothing that replaced it; once they know a newer one on
 * it (told, heard, witnessed, or public), the older is only history to them. A list
 * read without history holds no replaced fact, so it reads as before.
 */
export function knows(fact, who, facts) {
  if (!knewOf(fact, who, facts)) return false;
  const seen = new Set([fact.id]);
  for (let next = successor(fact, facts); next && !seen.has(next.id); next = successor(next, facts)) {
    if (knewOf(next, who, facts)) return false;
    seen.add(next.id);
  }
  return true;
}

/** May this fact be in a prompt at all? */
const open = (fact, facts) => fact.audience !== 'locked' && !!fact.text && (fact.parentId === null || open(facts.find((f) => f.id === fact.parentId), facts));

/** Flag these people as knowing a fact. Returns those who did not before. */
export async function learn(campaignId, fact, who, source, { chapter = null, by = null } = {}) {
  const fresh = [];
  for (const w of new Set(who.map(num))) {
    const r = await dbRun('INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, ?)', [fact.id, campaignId, String(w), source]);
    if (!Number(r.changes)) continue;
    fresh.push(w);
    if (source === 'told' || source === 'witnessed') {
      await recordEvent(campaignId, source === 'told' ? 'fact_told' : 'fact_witnessed', `fact:${fact.id}:${w}`, {
        chapter, knownTo: [w], subjectKind: 'fact', subjectId: fact.id, subjectName: fact.subject, npcId: fact.on === 'person' ? fact.subjectId : null, detail: { by },
      });
    }
  }
  return fresh;
}

/** What one person knows, as plain facts. A public fact is everybody's. */
export async function knownTo(campaignId, who) {
  const facts = await factsOf(campaignId, { history: true });
  return facts.filter((f) => open(f, facts) && knows(f, who, facts));
}

// ── Who is here ────────────────────────────────────────────────────────────

/** The party's place and who is in it: people of the chapter, and the player's company. */
export async function presence(campaignId) {
  const chapter = await dbGet("SELECT * FROM campaign_chapters WHERE campaign_id = ? AND status IN ('current', 'advance_available') ORDER BY number LIMIT 1", [campaignId]);
  if (!chapter) return { chapter: null, placeId: null, people: [], company: [], ids: [] };
  const company = (await dbAll(`SELECT c.npc_id, c.status, n.name, n.nickname, COALESCE(n.lifecycle_status, 'alive') AS life FROM companions c JOIN npcs n ON n.id = c.npc_id
    WHERE c.recruited_by_character_id = ? AND c.status = 'active'`, [chapter.character_id]))
    .filter((c) => c.life !== 'deceased').map((c) => ({ npcId: Number(c.npc_id), name: c.name, nickname: c.nickname }));
  // The Vestige Patron's vestige is company while it wears a body: it hears, knows and is spoken to.
  const vestige = chapter.character_id ? await (await import('./vestigeService.js')).vestigeInCompany(chapter.character_id) : null;
  if (vestige) company.push(vestige);
  const people = (await dbAll(`SELECT p.*, n.occupation, COALESCE(n.lifecycle_status, 'alive') AS life FROM chapter_people p LEFT JOIN npcs n ON n.id = p.npc_id
    WHERE p.chapter_id = ? AND p.place_id = ? ORDER BY p.id`, [chapter.id, chapter.current_place_id]))
    .filter((p) => p.life !== 'deceased' && !p.fled && !company.some((c) => c.npcId === Number(p.npc_id)))
    .map((p) => ({ npcId: Number(p.npc_id), name: p.name, rowId: Number(p.id), trade: p.occupation && p.occupation !== p.role ? p.occupation : null }));
  return { chapter, placeId: chapter.current_place_id === null ? null : Number(chapter.current_place_id), people, company, ids: [...people, ...company].map((p) => p.npcId) };
}

// ── Who is speaking ────────────────────────────────────────────────────────

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SPEAK = 'ask|tell|say to|speak to|speak with|talk to|talk with|whisper to|reply to|answer|press|question|turn to|greet|beg|warn|confront|face|show|thank|persuade|threaten|intimidate|interrogate|plead with|look at|convince|bribe';
const TALK = /["“”?]|\b(?:you|your|him|her|them|he|she|they)\b|\b(?:ask|tell|say|answer|reply|press|insist|explain|demand)/i;

const QUOTED = /["“][^"”]*["”]?/g;

/**
 * Who speaks aloud in the DM's reply, of those here (character-voices, 2026-12-22):
 * [{ npcId | null }], null for a voice that is nobody on record ("a carter calls"). Read
 * paragraph by paragraph: whoever a paragraph with speech in it names outside the speech;
 * with nobody named there, whoever the talk was plainly still with. Two named and neither
 * tied to the words is both: the engine does not guess. Pure.
 */
export function speakersIn(reply, { people = [], company = [] }) {
  const here = [...people, ...company];
  const chapter = { names: here.map((p) => ({ name: p.name })) };
  const trades = here.map((p) => String(p.trade || '').toLowerCase().split(/\s+/).at(-1));
  // What they are called in the telling: a name, or a trade only one of them follows.
  const calls = here.map((p, i) => [p.name, p.name.split(/\s+/)[0], p.nickname, trades[i].length > 3 && trades.filter((t) => t === trades[i]).length === 1 ? trades[i] : null].filter(Boolean).map(escape).join('|'));
  const out = [];
  let still = [];
  for (const para of String(reply || '').replace(/\[[^\]]*(?:\]|$)/g, ' ').split(/\n\s*\n/)) {
    if (!para.trim() || /^\s*[⚙🎲]/u.test(para)) continue;
    const told = para.replace(QUOTED, ' “” ');
    const at = here.filter((p, i) => [p.name, p.nickname].filter(Boolean).some((n) => namesIn(told, n, chapter, 'person')) || new RegExp(`\\bthe (?:${calls[i]})\\b`, 'i').test(told));
    const tied = at.filter((p) => new RegExp(`“”\\s*(?:the )?(?:${calls[here.indexOf(p)]})\\s+[a-z]+s\\b|\\b(?:${calls[here.indexOf(p)]})\\s+(?:says|asks|calls|answers|replies|adds|murmurs|mutters|tells)\\b`, 'i').test(told));
    if (at.length) still = tied.length ? tied : at;
    // Somebody not on record comes in; a line that only goes on ("She nods.") does not change who it is.
    else if (told.replace(/“”/g, '').trim() && !/^\s*(?:“”\s*)?(?:she|he|they|her|his|their)\b/i.test(told)) still = [];
    if (told.includes('“”')) out.push(...(still.length ? still.map((p) => ({ npcId: p.npcId })) : [{ npcId: null }]));
  }
  return out.filter((x, i) => out.findIndex((y) => y.npcId === x.npcId) === i);
}

/** The player does something to the world, not to anybody here (playerAction). */
export const actsAlone = (action, { people = [], company = [] }) => isPhysicalAction(action, [...people, ...company].flatMap((p) => [p.name, p.nickname]).filter(Boolean));

/** The player asks the DM what their own character knows, aloud to nobody. */
export const ASKS_THE_DM = /^\s*(?:what |who |whom |where |when )?(?:do|did|have|had|would) I (?:\w+ )?(?:know|remember|recall|recogni[sz]e|seen?|heard?|met|meet)\b/i;

/**
 * Who a turn is spoken to: { voices, unsure }. The player's own words come first; else the
 * DM's last reply says who is talking with them; else whoever they spoke to last. When more
 * than one could be meant, `unsure` is true and `voices` holds them all: the prompt is cut
 * to what every one of them knows, and nobody is picked.
 */
export function spokenTo(action, here, { last = [], reply = '', floor = [] } = {}) {
  // engine-gaps: an ear to a door is said to nobody ("how many of them are down there").
  if (actsAlone(action, here)) return { voices: [], unsure: false };
  const around = [...(here.people || []), ...(here.company || [])];
  const direct = voicesIn(action, here, []);
  if (direct.length || !TALK.test(String(action || '')) || ASKS_THE_DM.test(String(action))) return { voices: direct, unsure: false };
  // roleplaying-systems-review: a companion who took their own turn joined in on the talk; it
  // is still with whoever the player was talking to. Alone in the reply, they are the talk.
  const all = speakersIn(reply, here);
  const others = all.filter((s) => !floor.includes(s.npcId));
  const speaking = others.length ? others : all;
  const still = last.filter((id) => around.some((p) => p.npcId === id));
  if (speaking.length === 1) return { voices: speaking[0].npcId === null ? [] : [speaking[0].npcId], unsure: false };
  if (!speaking.length) return { voices: still, unsure: false };
  const could = [...new Set([...speaking.map((s) => s.npcId).filter((id) => id !== null), ...still])];
  // Said privately, words belong to one of them only: unknown which, nobody is taken to have been told.
  return PRIVATE_WORDS.test(String(action)) ? { voices: [], unsure: true } : { voices: could, unsure: true };
}

/**
 * Whose voices this turn is by the player's words: whoever they speak to, else whoever
 * they name, else the one they were speaking with, when they are plainly still talking.
 * Nobody (an empty list) is the DM narrating the world. Somebody named only inside the
 * words said aloud ("What does Anne do?") is talked about, not to.
 */
export function voicesIn(action, { people = [], company = [] }, last = []) {
  const text = String(action || '');
  const here = [...people, ...company];
  const chapter = { names: here.map((p) => ({ name: p.name })) };
  const aside = text.replace(QUOTED, ' ');
  const spoken = (p, where) => [p.name, p.nickname].filter(Boolean).some((n) => namesIn(where, n, chapter, 'person'));
  const all = here.filter((p) => spoken(p, text));
  const named = here.filter((p) => spoken(p, aside));
  const addressed = all.filter((p) => {
    const names = [p.name, p.name.split(/\s+/)[0], p.nickname].filter(Boolean).map(escape).join('|');
    return new RegExp(`\\b(?:${SPEAK})s?\\s+(?:the\\s+|to\\s+)?(?:${names})\\b`, 'i').test(text)
      || new RegExp(`(?:^|["“,.!?]\\s*)(?:${names})\\s*[,?!:]`, 'i').test(text)
      // "The cordial, Glowkindle.": a name that closes what is said aloud is who it is said to.
      || (text.match(QUOTED) || []).some((q) => new RegExp(`,\\s*(?:${names})\\s*(?:[.…]|["”]|$)`, 'i').test(q));
  });
  if (addressed.length) return addressed.map((p) => p.npcId);
  if (named.length) return named.map((p) => p.npcId);
  const still = last.filter((id) => here.some((p) => p.npcId === id));
  return still.length && TALK.test(text) ? still : [];
}

// ── What was said ──────────────────────────────────────────────────────────

/** Does this text say this fact? Judged on the fact's own key words, never on meaning. */
export function says(text, factText, share = SAID_SHARE, drop = new Set()) {
  const key = keyWords(factText, drop);
  if (key.size < SAID_MIN) return false;
  const said = keyWords(text);
  const same = [...key].filter((w) => said.has(w)).length;
  return same >= SAID_MIN && same >= Math.ceil(key.size * share);
}

const isTold = (f) => f.kind === 'fact' || f.kind === 'secret';

/** The player says what they know to whoever they are talking to: those now know it, and everybody there heard it. */
export async function playerTells(campaignId, action, voices, here) {
  if (!voices.length) return [];
  const facts = await factsOf(campaignId, { history: true });
  const told = [];
  for (const f of facts) {
    if (!isTold(f) || f.audience === 'public' || !open(f, facts) || !knows(f, PC, facts)) continue;
    if (here.ids.every((id) => knows(f, id, facts)) || !says(action, f.text, SAID_SHARE, keyWords(f.subject))) continue;
    const opts = { chapter: here.chapter?.number ?? null, by: PC };
    await learn(campaignId, f, voices, 'told', opts);
    // knowledge-scoping: a fact said privately is heard only by whoever it was said to.
    if (f.kind === 'secret' || !PRIVATE_WORDS.test(String(action || ''))) await learn(campaignId, f, here.ids, 'witnessed', opts);
    told.push(f.id);
  }
  return told;
}

/**
 * Somebody speaking says what they know: the player is told, and everybody there heard it.
 * per-knower-replacement (Zach, 2026-12-20): said aloud where others hear it, they learn it
 * even when the player knew it already (Wren tells the news again with Tam at the table).
 * Returns the facts the player was told.
 */
export async function heardInReply(campaignId, narrative, scene, here, { action = '' } = {}) {
  if (!scene.voices.length) return [];
  const facts = await factsOf(campaignId, { history: true });
  const told = [];
  const aside = PRIVATE_WORDS.test(String(action || '')) || PRIVATE_WORDS.test(String(narrative || ''));
  for (const id of scene.facts) {
    const f = facts.find((x) => x.id === id);
    if (!f || f.kind !== 'fact' || f.audience === 'public' || !says(narrative, f.text, SAID_SHARE, keyWords(f.subject))) continue;
    // What the player ever knew, an outdated version included, is not news to them.
    const fresh = !knewOf(f, PC, facts);
    if (!fresh && (aside || here.ids.every((w) => knewOf(f, w, facts)))) continue;
    const opts = { chapter: here.chapter?.number ?? null, by: scene.voices[0] };
    if (fresh) await learn(campaignId, f, [PC], 'told', opts);
    // knowledge-scoping (Zach, 2026-12-20): told to the player alone, it stays with the player and the teller.
    if (!aside) await learn(campaignId, f, here.ids, 'witnessed', opts);
    if (fresh) told.push(id);
  }
  return told;
}

/** The party comes to a place: they see what there is to see. */
export async function witnessPlace(campaignId, placeRowId, company) {
  const facts = await dbAll("SELECT id FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'place' AND subject_id = ? AND audience = 'flagged'", [campaignId, placeRowId]);
  const rows = facts.flatMap((f) => [PC, ...company].map((w) => ({
    sql: "INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'witnessed')", args: [f.id, campaignId, String(w)],
  })));
  if (rows.length) await db.batch(rows, 'write');
}

// ── What a prompt may hold ─────────────────────────────────────────────────

/**
 * The facts one prompt may carry. With voices: what ALL of them know. Without: what
 * is public and what the player knows. A revealed payload needs more: the player
 * knows it, and everybody speaking knows it, one of them here; with nobody speaking,
 * everybody here knows it (recall-in-play: one person knowing did not clear a room).
 */
export async function promptFacts(campaignId, { voices = [], here }) {
  // per-knower-replacement: read with history, so a replaced fact is still in the prompt of whoever knows nothing newer.
  const facts = await factsOf(campaignId, { history: true });
  const all = (f, who) => who.every((w) => knows(f, w, facts));
  const usable = facts.filter((f) => open(f, facts) && (
    f.kind === 'secret'
      ? knows(f, PC, facts) && (voices.length ? all(f, voices) && voices.some((v) => here.ids.includes(v)) : here.ids.length > 0 && all(f, here.ids))
      : voices.length ? all(f, voices) : knows(f, PC, facts)
  ));
  const learned = usable.filter((f) => f.audience !== 'public' && isTold(f) && f.on !== 'place');
  return { facts, usable, learned: learned.slice(-MAX_LEARNED) };
}

/** Locked secrets' masks, by npc id: what each of these people visibly avoids. */
export async function masksFor(campaignId, npcIds) {
  if (!npcIds.length) return [];
  return dbAll(`SELECT s.id, s.npc_id, s.mask_topic, s.mask_behavior, s.presses, s.tier, s.key_kind, s.key_need, n.name FROM campaign_secrets s JOIN npcs n ON n.id = s.npc_id
    WHERE s.campaign_id = ? AND s.state = 'locked' AND s.mask_topic IS NOT NULL AND s.npc_id IN (${npcIds.map(() => '?').join(', ')}) ORDER BY s.id`, [campaignId, ...npcIds]);
}

// ── One turn's scene ───────────────────────────────────────────────────────

/** Work out a turn's voices, and what the player told them, before its prompt is built. */
export async function openScene(campaignId, sessionId, action) {
  const here = await presence(campaignId);
  const row = await dbGet('SELECT session_config, messages FROM dm_sessions WHERE id = ?', [sessionId]);
  const cfg = safeParse(row?.session_config, {}) || {};
  const reply = (safeParse(row?.messages, []) || []).filter((m) => m?.role === 'assistant').at(-1)?.content || '';
  const last = cfg.sceneVoices && Number(cfg.sceneVoices.placeId) === here.placeId ? cfg.sceneVoices.npcIds : [];
  // character-voices (Zach, 2026-12-22): the DM's last reply says who is talking as well.
  const { voices, unsure } = spokenTo(action, here, { last, reply, floor: cfg.floor?.npcIds || [] });
  const keep = voices.length && !unsure ? voices : last;
  if (JSON.stringify(cfg.sceneVoices || null) !== JSON.stringify({ placeId: here.placeId, npcIds: keep })) {
    await dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), '$.sceneVoices', json(?)) WHERE id = ?", [JSON.stringify({ placeId: here.placeId, npcIds: keep }), sessionId]);
  }
  await playerTells(campaignId, action, voices, here);
  const { learned } = await promptFacts(campaignId, { voices, here });
  return { here, voices, unsure, acting: actsAlone(action, here), facts: learned.map((f) => f.id), sessionId: Number(sessionId) };
}

/**
 * What a speaker may say past the record (character-voices, Zach 2026-12-22: "Adding detail
 * is fine. Changing details about the world isn't."). It allows and never asks: whether the
 * DM adds anything is the DM's own choice (worldRule).
 */
export const ADD_NEVER_CHANGE = 'They know what the chapter record gives them, what was said in front of them, and their own ordinary life, work and home ground. What is on record is so: they may leave it out or put it in their own words, in its exact names and sums, and never change or contradict it. Where the record is silent on something ordinary they may give a small detail of their own, or not know; nothing has to be added. A person or place that is not on record is not named, unless written down as ADDING TO THE WORLD says. What they had no way to know (what somebody else privately feels, plans, has done or keeps back, or what happened out of their sight and hearing) they do not know, and say so in their own way. They tell of no death, debt or promise that is not on record.';

/**
 * The engine's word on this turn, sent beside the player's own and kept nowhere. The
 * live probe (2026-11-30): with no payload to leak, the model under pressure made one
 * up, and answered what it did not know. Rules far up a long prompt did not stop it.
 */
export async function sceneDirective(campaignId, { voices, here, unsure = false, acting = false, floor = [] }) {
  const masks = await masksFor(campaignId, voices.length ? voices : here.ids);
  const shut = 'what lies behind it is not in your record and is not yours to decide';
  if (!voices.length && acting && masks.length) {
    return `[ENGINE, for this reply: the player is doing something, not asking anybody. It goes ahead. If how it comes out is uncertain and matters, ask for its check with ROLL_REQUEST and end there; otherwise tell what they see and hear, as the record has it. Nobody present stops it by keeping quiet. Nobody's private thoughts, memories or past are told, and nothing is found or overheard that gives away what anybody keeps back: ${shut}.]`;
  }
  if (!voices.length) {
    return masks.length
      ? `[ENGINE, for this reply: show only what can be seen and heard. Nobody's private thoughts, memories or past are told, and nothing is found (no letter, note, clue or flashback) about what anybody keeps back: ${shut}. If the player asks you for it, say it is not something they can see.]`
      : '';
  }
  const { learned } = await promptFacts(campaignId, { voices, here });
  const names = [...here.people, ...here.company].filter((p) => voices.includes(p.npcId)).map((p) => p.name).join(unsure ? ' or ' : ' and ');
  if (!names) return '';
  const lines = [`[ENGINE, for this reply: ${names} may speak${floor.length ? `, and after them ${floor.map((p) => p.name).join(' and ')} on a turn of their own` : ''}${unsure ? '; whom the player means is not plain, so let the scene settle it, or have somebody ask' : ''}. ${ADD_NEVER_CHANGE}`];
  if (learned.length) lines.push(`Only if the player asks about it, they may say what they know of this, in these names: ${learned.slice(-8).map((f) => `${f.subject}: ${f.text}`).join(' ')}`);
  if (masks.length) {
    lines.push(`${masks.map((m) => `${m.name} will not talk about ${String(m.mask_topic).replace(/^\[template\]\s*/, '')}, or about anything they keep back`).join('; ')}. Asked, pressed, threatened, pitied or promised silence, they turn it aside, refuse, or leave, as their behavior in the record says. Show that; do not list what they leave unsaid. They confess nothing, not even a part or a hint: no name, number, place, deed, reason, or cause for shame or fear. You do not tell their thoughts: ${shut}.`);
    // RQ6: whether a roll is worth asking for is the key's to say, and only this much of it is said.
    const { loosened } = await import('./secretKeyService.js');
    const gives = [];
    for (const m of masks) if (here.chapter?.character_id && await loosened(campaignId, Number(here.chapter.character_id), Number(m.id))) gives.push(m);
    const names2 = (list) => list.map((m) => m.name).join(' and ');
    if (gives.length) lines.push(`${names2(gives)} ${gives.length > 1 ? 'have' : 'has'} begun to give on it, for what has passed between them and the player: let it show in how long they hesitate. If the player works on them about it, write [ROLL_REQUEST: Skill="Persuasion" Target="${gives[0].name}" DC=15 Looks="what is at stake"] (or Skill="Intimidation") and stop there.`);
    const holds = masks.filter((m) => !gives.includes(m));
    if (holds.length) lines.push(`However the player works on ${names2(holds)} about it, ask for no roll: no number would do it as things stand. Play the refusal.`);
  } else lines.push('They know nothing of what anybody else keeps back, and do not guess at it.');
  return `${lines.join(' ')}]`;
}

/**
 * The reply to a player who is working on somebody, judged: does it tell what nobody
 * gave the model? Asked for once more when it does; a second time, the mask is played
 * as it is written. `again(note)` makes the call. Returns { reply, redo, code }.
 *
 * gameplay-fixes (2026-12-26): only the request that is guarded is refused. `open` is the
 * part of the message this reply was asked to tell, when the engine answers the rest itself
 * (requestedTurn), and `shut` the words of that rest, which this reply may not bring up.
 */
export async function guardReply(campaignId, { scene, action, reply, given, strip, again, voiced = false, open: told = null, shut = [] }) {
  const masks = (await masksFor(campaignId, scene.voices.length ? scene.voices : scene.here.ids)).map((m) => ({ topic: m.mask_topic, behavior: m.mask_behavior }));
  const cast = scene.here.chapter ? await dbAll('SELECT npc_id, name FROM chapter_people WHERE chapter_id = ?', [scene.here.chapter.id]) : [];
  const around = [...scene.here.people, ...scene.here.company];
  const names = around.filter((p) => scene.voices.includes(p.npcId)).map((p) => p.name).join(' and ');
  // What was just revealed is theirs to tell: this turn is not judged.
  const speaking = scene.voices.length > 0;
  // character-voices: on an ordinary question the DM may add; somebody or somewhere new is
  // named only when the same reply writes them down, and then the name is on record.
  const written = (text) => (voiced ? [...String(text).matchAll(/\[(?:PERSON_MET|PLACE_ADDED):[^\]]*?\bName="([^"]+)"/g)].map((m) => m[1]).join(' ') : '');
  const others = cast.filter((c) => !scene.voices.includes(Number(c.npc_id))).map((c) => c.name);
  const brings = (text) => shut.some((w) => new RegExp(`(?<![\\p{L}])${escape(w)}(?![\\p{L}])`, 'iu').test(text));
  const judge = (text) => (brings(strip(text)) ? { code: 'reply.other_question' } : judgeReply({ action, reply: strip(text), given: `${given}\n${written(text)}`, masks, speaking, others }));
  const wrong = judge(reply);
  if (!wrong) return { reply, code: null, redo: 0 };
  const why = wrong.names ? `it named ${wrong.names.join(', ')}, which is in no record` : wrong.code === 'reply.tells_thoughts' ? 'it told private thoughts or memories' : wrong.code === 'reply.other_question' ? 'it spoke of what the engine answers itself' : 'it told something kept back, which you do not know and made up';
  const second = await again(`[ENGINE: your last reply to this is thrown away, because ${why}. Write it again, in at most three sentences: ${voiced ? 'the same answer in their own voice, naming nobody and nowhere that is not on record' : `only what can be seen and heard, with nothing confessed, remembered, listed or made up${speaking && !masks.length ? '; they do not know' : ''}`}.]`);
  const still = second ? judge(second) : wrong;
  // An ordinary answer that still names somebody new is an added detail, not a changed one: it stands, off the record.
  if (second && (!still || (voiced && still.code === 'reply.new_names'))) return { reply: second, code: wrong.code, redo: 1 };
  // engine-gaps: what the player does goes ahead with its check; only what people say can be refused.
  if (scene.acting) return { reply: plainAct(action), code: wrong.code, redo: 2 };
  if (told !== null) return { reply: plainAct(told), code: wrong.code, redo: 2 };
  const refusal = plainReply({ names, masks, speaking, key: campaignId });
  // Several requests in one message: the refusal answers only the one that is guarded.
  const parts = requestsIn(action, around.map((p) => p.name));
  const free = parts.filter((r) => { const g = guards(`${r.before} ${r.text}`, { masks, speaking, others }); return !g.working && !g.asked; });
  if (parts.length > 1 && free.length && free.length < parts.length) {
    const rest = free.map((r) => r.text).join(' ');
    const third = await again(`[ENGINE: your last reply to this is thrown away. The player's message asks for more than one thing. Tell only this part of it: "${rest.replace(/["“”[\]]/g, '')}". The engine answers the rest itself after your words: do not mention it, and have nobody speak of it.]`);
    return { reply: putAfterWords(third && !judge(third) ? third : plainAct(rest), refusal), code: wrong.code, redo: 2 };
  }
  return { reply: refusal, code: wrong.code, redo: 2 };
}

// ── What a prompt may remember ─────────────────────────────────────────────
// Messages carry a tag `k`: { p: npc ids there, v: was it talk, f: fact ids it may hold, s: those it says,
// a: npc ids spoken with }.

/**
 * Tag this turn's messages. `revealed`: fact ids the engine revealed in it. `claimed`:
 * claims spoken in it, which no summary may take in as though they were so.
 */
export async function tagTurn(campaignId, messages, from, scene, revealed = [], claimed = []) {
  // per-knower-replacement: an outdated version not everybody knew, said aloud, is tagged like any other.
  const facts = await factsOf(campaignId, { history: true });
  // fact-intake-build: a turn said privately (a whisper, an aside) to whoever was spoken
  // to is theirs only, in the recent talk as in the carry-over: `x` marks it.
  const turn = messages.slice(Math.max(1, from)).filter((m) => m && m.role !== 'system' && !m.k);
  const aside = scene.voices.length > 0 && turn.some((m) => !String(m.content || '').startsWith('[') && PRIVATE_WORDS.test(String(m.content || '')));
  for (let i = Math.max(1, from); i < messages.length; i++) {
    const m = messages[i];
    if (!m || m.role === 'system' || m.k) continue;
    const payloads = facts.filter((f) => f.kind === 'secret' && f.audience !== 'locked' && f.text && (revealed.includes(f.id) || says(m.content, f.text, PAYLOAD_SHARE))).map((f) => f.id);
    const said = facts.filter((f) => isTold(f) && f.audience !== 'public' && f.kind !== 'secret' && f.text && f.on !== 'place' && says(m.content, f.text, SAID_SHARE, keyWords(f.subject))).map((f) => f.id);
    const inPrompt = scene.voices.length ? scene.facts : scene.facts.filter((id) => facts.find((f) => f.id === id)?.kind === 'secret');
    m.k = { p: scene.here.ids, v: scene.voices.length > 0, f: [...new Set([...inPrompt, ...payloads, ...said])], s: [...payloads, ...said, ...(m.role === 'assistant' ? claimed : [])], ...(scene.voices.length ? { a: scene.voices } : {}), ...(aside ? { x: 1 } : {}) };
  }
}

/** Messages of their own a speaker's prompt carries. Builder's number. */
export const MAX_HEARD = 40;

/** The history as these voices lived it: talk out of their hearing is left out, and whatever else holds what they do not know. */
export async function heardBy(campaignId, messages, voices, { privateAt = new Map() } = {}) {
  if (!voices.length || !messages.some((m) => m?.k)) return messages;
  const facts = await factsOf(campaignId, { history: true });
  const known = new Set(facts.filter((f) => voices.every((v) => knows(f, v, facts))).map((f) => f.id));
  // fact-intake-build: a private line is heard only by whoever it was said to: the
  // engine's own rule (`x`), or the intake's record of who heard it (`privateAt`, by index).
  const aside = (m, i) => (m?.k?.x && !voices.every((v) => m.k.a?.includes(v)))
    || (privateAt.has(i) && !voices.every((v) => privateAt.get(i).includes(v)));
  return messages.filter((m, i) => !aside(m, i) && (!m?.k || voices.every((v) => m.k.p.includes(v)) || (!m.k.v && m.k.f.every((id) => known.has(id)))));
}

// ── What was said earlier ──────────────────────────────────────────────────
// in-session-memory (2026-12-18): a speaker's prompt holds only the newest MAX_HEARD
// messages, so what they were told before that is carried as the words themselves,
// chosen from the stored history by its tags. No model writes or sums up any of it.

export const CARRY_OPEN = '--- HEARD EARLIER (engine record) ---';
export const CARRY_CLOSE = '--- END HEARD EARLIER ---';
/** What one prompt gives to words heard before its history begins. Builder's number. */
export const MAX_CARRY_TOKENS = 900;

const CARRY_RULES = 'This is the words that were said, earlier in this sitting, not proof that what was claimed in them is so. Where the chapter record or the recorded past disagrees, the record is right. Who "he", "she", "the old man" or "it" means is as the talk shows. Draw on them as somebody who remembers would; do not recite them.';

// Telling something that lasts: a name, a tie, a promise, a debt, a hurt, a decision.
const LASTING = /\bmy (?:[\w'’-]+ ){0,3}?(?:is|was|are|were|has|had|died|lies)\b|\bmy name\b|\b(?:called|named)\b|\bI(?:['’]m| am| was|['’]ve| have| had|['’]ll| will)\b|\bI (?:carry|come from|grew up|lost|owe|serve|swear|vow|promise|hate|love|fear|killed|agree|decided?)\b|\b(?:promised?|promises|swore|sworn|owes?|owed|debt|wounded|injured|broken|hurt|agreed|remember that)\b/i;
const TELLING = /\bI (?:[\w-]+ly )?(?:tell|say|explain|mention|admit|confess|confide|warn|introduce|remind|inform|announce|whisper|answer|reply)\b|["“]/i;
const ASKS = /^["“'\s]*(?:I (?:ask|wonder)|(?:remind|tell) me)\b/i;
const OWN = /\bmy\b|\bI(?:['’]m| am|['’]ve| have|['’]ll| will)\b/i;
// fact-intake-build: widened with what the intake test found the word rules missing
// ("out of Marisol's hearing", "so the others can't catch it", "Quietly, I tell...").
export const PRIVATE_WORDS = /\b(?:whisper(?:s|ed|ing)?|privately|in private|in confidence|confidentially|between (?:you and me|us)|under my breath|low voice|so (?:that )?(?:only|no one|nobody)|quietly (?:tell|say|confide|ask)|(?:tell|say|confide)\b[^.?!]{0,40}\bquietly|out of (?:[\w'’]+ )?(?:earshot|hearing)|(?:others|anyone else|nobody else|no one else) (?:can['’]?t|cannot|won['’]t|couldn['’]t) (?:hear|catch|overhear)|(?:draw|draws|drew|take|takes|took|pull|pulls|pulled) (?:\w+ ){1,2}aside|aside to)\b|(?:^|[.!?]\s+)["“]?quietly,/i;
const PLEDGE = /\bI['’]ll\b|\bI will\b|\bI (?:promise|swear|owe)\b|\bmy word\b|\byou owe\b|\bwe['’]ll\b|\bdeal\b|\bagreed\b|\bmy name is\b|\bcall me\b/i;

const oneLine = (text) => String(text ?? '').replace(/\[[^\]]*(?:\]|$)/g, ' ').replace(/[<>\]{}`]/g, '').replace(/---+/g, '-').replace(/\s+/g, ' ').trim();

/** How much the player's words tell: 3 something lasting, 2 something told, 1 a detail, 0 nothing (asking, doing). */
function weight(text, names) {
  // "I ask Odile: '...'" is judged on what was then said.
  const spoken = text.replace(/^[^"“]*[:,]\s*(?=["“])/, '');
  let best = 0;
  for (const s of spoken.split(/(?<=[.!?…]["”']?)\s+/)) {
    if (/\?["”']?$/.test(s) || s.split(/\s+/).length < 3 || (ASKS.test(s) && !OWN.test(s))) continue;
    const bare = names.reduce((t, n) => t.replaceAll(n, 'someone'), s);
    const w = LASTING.test(s) ? 3 : TELLING.test(s) ? 2
      : !/^["“']?I\b/.test(s) || /\d/.test(s) || /\s(?!I\b)\p{Lu}\p{Ll}{2,}/u.test(bare) ? 1 : 0;
    best = Math.max(best, w);
  }
  return best;
}

/** Records of one rank, taken newest, oldest, next newest and so on: neither end is crowded out. */
export const fromBothEnds = (list) => list.map((_, i) => (i % 2 ? list[(i - 1) / 2] : list[list.length - 1 - i / 2]));

/**
 * What these voices heard in this session that the prompt no longer holds. Only
 * messages from a time every one of them was there; words said privately only to
 * whoever they were said to. The player's telling, and what was pledged aloud in
 * the talk with them; never narration. A record goes in whole or not at all.
 * `sent` is the history the prompt does hold. Returns { block, carried, omitted, tokens }.
 */
export function heardEarlier(messages, voices, { sent = [], action = '', people = [], names = '', budget = MAX_CARRY_TOKENS } = {}) {
  const none = { block: '', carried: 0, omitted: 0, tokens: 0 };
  if (!voices.length) return none;
  const called = people.flatMap((p) => [p.name, ...String(p.name).split(/\s+/), p.nickname]).filter(Boolean);
  const drop = keyWords(called.join(' '));
  const asked = keyWords(action, drop);
  const records = heardLines(messages, voices, { sent, people }).map((r) => ({
    ...r, overlap: [...keyWords(r.line.slice(r.line.indexOf(':') + 1), drop)].filter((w) => asked.has(w)).length,
  }));
  if (!records.length) return none;

  const tiers = new Map();
  for (const r of records) tiers.set(r.overlap * 10 + r.rank, [...(tiers.get(r.overlap * 10 + r.rank) || []), r]);
  let used = estimateTokens(CARRY_RULES);
  const kept = [];
  for (const key of [...tiers.keys()].sort((a, b) => b - a)) {
    for (const r of fromBothEnds(tiers.get(key))) {
      const cost = estimateTokens(r.line) + 1;
      if (used + cost <= budget) { used += cost; kept.push(r); }
    }
  }
  const omitted = records.length - kept.length;
  if (!kept.length) return { ...none, omitted };
  kept.sort((a, b) => a.at - b.at);
  // fact-intake-build: what did not fit is counted in the diagnostics only, never in the prompt.
  const block = [CARRY_OPEN, `${names || 'Those speaking'} heard this before the talk shown here. ${CARRY_RULES}`, ...kept.map((r) => r.line), CARRY_CLOSE].join('\n');
  return { block, carried: kept.length, omitted, tokens: used };
}

/**
 * The word rules' records, unranked by the question: { at, line, rank }. Lines in
 * `skip` (message indexes) are left out: the intake carries those turns instead.
 */
export function heardLines(messages, voices, { sent = [], people = [], skip = new Set() } = {}) {
  const held = new Set(sent);
  const called = people.flatMap((p) => [p.name, ...String(p.name).split(/\s+/), p.nickname]).filter(Boolean);
  const seen = new Set();
  const records = [];
  (messages || []).forEach((m, at) => {
    if (!m?.k || held.has(m) || skip.has(at) || !voices.every((v) => m.k.p.includes(v))) return;
    if (m.k.x && !voices.every((v) => m.k.a?.includes(v))) return;
    const toThem = voices.every((v) => m.k.a?.includes(v));
    let line = '';
    let rank = 0;
    if (m.role === 'user') {
      const raw = String(m.content || '');
      if (raw.startsWith('[') || (PRIVATE_WORDS.test(raw) && !toThem)) return;
      const text = oneLine(raw);
      rank = weight(text, called);
      const to = toThem ? '' : people.filter((p) => m.k.a?.includes(p.npcId)).map((p) => p.name).join(' and ');
      line = `- The player${to ? `, speaking to ${to}` : ''}: ${text}`;
    } else if (m.role === 'assistant' && toThem && m.k.a.length === 1) {
      const pledged = [...oneLine(m.content).matchAll(/["“]([^"”]+)["”]/g)].map((q) => q[1].trim()).filter((q) => PLEDGE.test(q));
      if (!pledged.length) return;
      rank = 3;
      line = `- Said aloud in answer to the player: ${pledged.map((q) => `“${q}”`).join(' ')}`;
    }
    if (!rank || seen.has(line)) return;
    seen.add(line);
    records.push({ at, line, rank });
  });
  return records;
}

const KEPT = '[Here something was said that not everybody knows. The game engine keeps what it was, and who knows it; leave it out of any record.]';

/**
 * Messages for anything that writes a lasting record. A summary is read in every later
 * scene, whoever is speaking, so what not everybody knows is the engine's to keep.
 */
export const forRecords = (messages) => (Array.isArray(messages) ? messages : []).map((m) => (m?.k?.s?.length ? { role: m.role, content: KEPT } : m));

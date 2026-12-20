/**
 * Self-knowledge (docs/pm/self-knowledge-invention, 2026-12-20).
 *
 * Zach's ruling: a person asked about themselves knows their own life. With nothing
 * recorded, the Dungeon Master decides the answer, and the engine writes it as
 * established fact, with where it came from, so every later answer agrees.
 *
 * The engine decides the case before the model speaks (protectedTurnService.js). This
 * module does the rest:
 *   - checks the model's proposal (the [SELF_ANSWER] marker on the same call, so the
 *     player waits for nothing more) before anything reaches the player or the record;
 *   - writes it: an invented life fact is public, like the person's other facts; a
 *     stated feeling or plan is flagged to whoever heard it, and a newer statement of
 *     the same feeling supersedes the older one, which is kept as history;
 *   - says whether a third person witnessed another's inner life (amendment 2026-12-20:
 *     presence is the licence);
 *   - reads a question by meaning when the feelings word list does not settle it
 *     (amendment 2026-12-20), with a small local model read.
 *
 * Nothing here reads a locked payload. A secret is guarded by its public mask topic.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { parseAllMarkers } from './markerSchemas.js';
import { PC, PRIVATE_WORDS, recordClaim } from './campaignKnowledgeService.js';
import { speaksOf } from './campaignBuilder/masks.js';
import { words } from './factIntakeService.js';
import { ollamaUrl, modelFor, contextWindow, kimiKeyPresent } from './localModels.js';
import { kimiChat } from './moonshotProvider.js';
import { recordSpend } from './voiceSpendService.js';

// ── Builder's numbers ──────────────────────────────────────────────────────
/** Longest invented fact, in words: one fact at the grain asked. */
export const MAX_FACT_WORDS = 25;
/** Share of a stated feeling's words its speaker's quoted words must hold. */
export const STATE_SHARE = 0.5;
/** How long the meaning read may hold the player's turn, at most. */
export const CLASSIFY_WAIT_MS = Number(process.env.SELF_CLASSIFY_WAIT_MS ?? 4000);

const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const has = (text, word) => new RegExp(`(?<![\\p{L}])${escape(word)}(?![\\p{L}])`, 'iu').test(String(text || ''));
export const clean = (text) => String(text ?? '').replace(/[<>[\]{}`"“”]/g, '').replace(/\s+/g, ' ').trim();

/** A date, a length of time, a sum: what the engine cannot verify. A count of kin ("two sons") is not one. */
const NUMBER = '(?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|few|several|couple|dozen|score)';
const UNIT = '(?:days?|nights?|weeks?|tendays?|months?|years?|hours?|winters?|summers?|seasons?|gold|silver|copper|platinum|coins?|crowns?|pieces?|gp|sp|cp)';
export const QUANTITY = new RegExp(`\\d|\\b${NUMBER}\\b[\\s-]+(?:\\w+\\s+)?${UNIT}\\b|\\b(?:tomorrow|yesterday|tonight|today|fortnight|midsummer|midwinter|dowry)\\b`, 'i');
/** What an invented life fact may not carry: the record's own boxes. */
export const BOXED = /\b(?:promise[sd]?|owe[sd]?|owing|debts?|due|deadline|repay|vow(?:ed|s)?|swore|sworn|quest|job)\b/i;
export const REPORTED = /\b(?:tells?|told|says?|said|claims?|claimed|admits?|admitted|insists?|replies|replied|answers?|answered)\b/i;
/** Words that frame a feeling or plan, never its content. */
const FRAMING = ['mean', 'means', 'intend', 'intends', 'plan', 'plans', 'want', 'wants', 'feel', 'feels', 'go', 'going', 'say', 'says', 'now'].map((w) => [...words(w)][0] || w);
export const NEG = /\b(?:no|not|never|none|nor|nobody|neither|nay|unwed|unmarried|single|alone)\b|n['’]t\b/i;
const YES_NO = /^\W*(?:aye|yes|yea|yeah|no|nay|nope|not|never|i am|i'm|i do|i have|i was)\b/i;
/** Capitalised words that are not first in a sentence or a quote: names. */
export const namesIn = (text) => [...String(text || '').matchAll(/(?<![.!?]\s|^|["“]\s?)\b([A-Z][a-z]{2,})\b/g)].map((m) => m[1]);
// A new sentence starts with a capital or a quote: "Co. for now" is one sentence (live probe).
export const sentences = (text) => String(text || '').split(/(?<=[.!?…])\s+(?=[A-Z"“'‘])/).map((s) => s.trim()).filter(Boolean);

// ── The marker ─────────────────────────────────────────────────────────────

/** The [SELF_ANSWER] markers a reply holds: { found, data (the one, if exactly one) }. */
export function selfAnswerIn(text) {
  const all = parseAllMarkers(String(text || ''), 'SELF_ANSWER');
  const ok = all.filter((m) => m.ok);
  return { found: all.length, data: all.length === 1 && ok.length === 1 ? ok[0].data : null };
}

/** The reply with its [SELF_ANSWER] markers taken out. */
export const withoutSelfAnswer = (text) => String(text || '').replace(/\[SELF_ANSWER(?:\s*:[^\]]*)?\]\s*/gi, '').trim();

// ── Who is named in the record ─────────────────────────────────────────────

/** Every name token of the campaign's people and the player character, by npc id ('pc' for the player). */
export async function namesOfRecord(campaignId) {
  const people = await dbAll('SELECT DISTINCT npc_id, name FROM chapter_people WHERE campaign_id = ?', [campaignId]);
  const company = await dbAll(`SELECT c.npc_id, n.name, n.nickname FROM companions c JOIN npcs n ON n.id = c.npc_id
    JOIN characters ch ON ch.id = c.recruited_by_character_id WHERE ch.campaign_id = ?`, [campaignId]).catch(() => []);
  const pc = await dbAll('SELECT name FROM characters WHERE campaign_id = ?', [campaignId]).catch(() => []);
  const out = [];
  for (const p of [...people, ...company]) {
    for (const t of [p.name, ...String(p.name).split(/\s+/), p.nickname].filter((x) => x && x.length >= 3)) out.push({ token: t.toLowerCase(), id: Number(p.npc_id) });
  }
  for (const c of pc) for (const t of [c.name, ...String(c.name).split(/\s+/)].filter((x) => x && x.length >= 3)) out.push({ token: t.toLowerCase(), id: PC });
  return out;
}

// ── Checking an invented answer ────────────────────────────────────────────

/**
 * Is a proposed answer about the person's own life fit to be said and written?
 * `ctx`: { subject: { npcId, name }, topic, record (RegExp of the topic), mayLie, masks
 * (the subject's locked mask topics), record names [{ token, id }] }. Pure.
 * Returns { ok, reasons, fact, says, lie }.
 */
export function checkInvention(data, ctx) {
  const reasons = [];
  const fact = clean(data?.Fact);
  const says = clean(data?.Says);
  const lie = data?.Lie === true;
  const first = ctx.subject.name.split(/\s+/)[0];
  if (!fact) reasons.push('no fact');
  if (!says) reasons.push('nothing said');
  if (fact && !(has(fact, ctx.subject.name) || has(fact, first))) reasons.push('not about them');
  if (fact && !ctx.record.test(fact)) reasons.push('does not answer what was asked');
  // The words answer when they speak to the topic, say yes or no, or share a word with the fact (live probe: "I fix casks" for "Jakob is a cooper who makes and repairs casks").
  const ownDrop = new Set([ctx.subject.name, ...ctx.subject.name.split(/\s+/)].map((t) => t.toLowerCase()));
  const sharesWord = [...words(fact, ownDrop)].some((w) => words(says).has(w));
  if (says && !(ctx.record.test(says) || YES_NO.test(says) || sharesWord || ctx.says?.test(says))) reasons.push('the words do not answer');
  // The fact is the thing itself, never a report of the telling (live probe: "Bram tells the player that he was born ...").
  if (fact && REPORTED.test(fact)) reasons.push('a report of words, not the fact');
  if (fact && says && NEG.test(fact) !== NEG.test(says)) reasons.push('the words and the fact disagree');
  if (sentences(fact).length > 1 || fact.split(/\s+/).length > MAX_FACT_WORDS) reasons.push('more than one fact');
  if (sentences(says).length > 3) reasons.push('too long');
  if (QUANTITY.test(fact) || QUANTITY.test(says)) reasons.push('a number the engine cannot verify');
  if (BOXED.test(fact) || BOXED.test(says)) reasons.push('a promise, debt or deadline');
  if (lie && !ctx.mayLie) reasons.push('a lie nothing recorded supports');
  if ((ctx.masks || []).some((topic) => speaksOf(`${fact} ${says}`, topic))) reasons.push('touches a secret');
  // Nobody else in the record is named: an invention about one person never writes about another.
  const own = new Set([ctx.subject.name, ...ctx.subject.name.split(/\s+/)].map((t) => t.toLowerCase()));
  const named = [...namesIn(fact), ...namesIn(says), ...(fact.match(/^[A-Z][a-z]{2,}/) || [])];
  if (named.some((n) => !own.has(n.toLowerCase()) && (ctx.names || []).some((x) => x.token === n.toLowerCase() && x.id !== ctx.subject.npcId))) reasons.push('names somebody in the record');
  // What the person says names nobody the fact does not.
  const inFact = new Set([...namesIn(fact), ...(fact.match(/^[A-Z][a-z]{2,}/) || [])].map((n) => n.toLowerCase()));
  if (namesIn(says).some((n) => !inFact.has(n.toLowerCase()) && !own.has(n.toLowerCase()) && !(ctx.names || []).some((x) => x.token === n.toLowerCase() && x.id === PC))) reasons.push('says more than the fact');
  return { ok: reasons.length === 0, reasons, fact, says, lie };
}

/** The line the engine speaks for a person: “words,” Name says. */
export function spoken(name, says) {
  const body = clean(says).replace(/^['‘]|['’]$/g, '');
  if (/[?!]$/.test(body)) return `“${body}” ${name} says.`;
  return `“${body.replace(/[.…]+$/, '')},” ${name} says.`;
}

/** A person who will not say: never "That I do not know" of their own life. */
export const deflection = (name) => `“That is my own business,” ${name} says.`;

// ── Writing ────────────────────────────────────────────────────────────────

/** Who heard a turn: everybody here and the player, or only the player and the one asked when it was private. */
export function hearersOf(scene, subjectId, action, reply = '') {
  const priv = PRIVATE_WORDS.test(String(action || '')) || PRIVATE_WORDS.test(String(reply || ''));
  return priv ? [PC, subjectId] : [...new Set([PC, subjectId, ...(scene?.here?.ids || [])])];
}

/**
 * Write a self-answer as a recorded fact with its provenance. `kind`: 'invent' (public,
 * a person's life), 'feeling' or 'plan' (flagged to who heard; supersedes the last
 * statement of the same topic). Returns the new fact's id.
 */
export async function writeSelfFact(campaignId, { chapterId, subject, kind, topic, text, hearers, provenance }) {
  const origin = kind === 'invent' ? 'invented_on_asking' : 'stated_on_asking';
  const audience = kind === 'invent' ? 'public' : 'flagged';
  // A life fact is never overwritten: one already recorded on this topic stands.
  if (kind === 'invent') {
    const there = await dbGet("SELECT id FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id = ? AND topic = ? AND origin = 'invented_on_asking' AND superseded_by IS NULL", [campaignId, subject.npcId, topic]);
    if (there) return { id: Number(there.id), fresh: false };
  }
  const id = Number((await dbRun(
    `INSERT INTO campaign_facts (campaign_id, chapter_id, subject_kind, subject_id, subject_name, kind, audience, text, basis, origin, topic, provenance_json)
     VALUES (?, ?, 'person', ?, ?, 'fact', ?, ?, 'fact', ?, ?, ?)`,
    [campaignId, chapterId, subject.npcId, subject.name, audience, text, origin, topic, JSON.stringify(provenance)],
  )).lastInsertRowid);
  await dbRun("INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", [id, campaignId, String(subject.npcId)]);
  for (const h of hearers.filter((x) => String(x) !== String(subject.npcId))) {
    await dbRun("INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'witnessed')", [id, campaignId, String(h)]);
  }
  if (kind !== 'invent') {
    // A feeling or plan is a state: the newer statement is now, and the older one stays as history.
    await dbRun("UPDATE campaign_facts SET superseded_by = ? WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id = ? AND topic = ? AND origin = 'stated_on_asking' AND superseded_by IS NULL AND id <> ?",
      [id, campaignId, subject.npcId, topic, id]);
  }
  return { id, fresh: true };
}

/** Provenance of one asking. */
async function provenanceOf(campaignId, { subject, question, sessionId, turnIndex, kind, topic }) {
  const clock = await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]).catch(() => null);
  const pc = await dbGet('SELECT id FROM characters WHERE campaign_id = ? ORDER BY id LIMIT 1', [campaignId]).catch(() => null);
  return {
    case: kind, topic, asked: subject.npcId, askedName: subject.name, asker: PC, characterId: pc ? Number(pc.id) : null,
    day: clock?.current_day == null ? null : Number(clock.current_day), question: clean(question).slice(0, 300),
    sessionId: sessionId ?? null, turnIndex: turnIndex ?? null,
  };
}

/**
 * Settle an invented answer, after the reply and before the player sees it. `fence`
 * is the protected turn with verdict 'invent'. Returns { core, narrative (the reply
 * without the marker), outcome: 'written'|'lie'|'deflected', factId, reasons }.
 * Nothing is written unless every check passes; a failure deflects in character.
 */
export async function settleInvention(campaignId, fence, narrative, { scene, action, sessionId = null, turnIndex = null, band = bandRead } = {}) {
  const self = fence.self;
  const rest = withoutSelfAnswer(narrative);
  const { found, data } = selfAnswerIn(narrative);
  const out = (outcome, core, extra = {}) => ({ outcome, core, narrative: rest, factId: null, reasons: [], ...extra });
  if (!data) return out('deflected', deflection(self.subject.name), { reasons: [found ? 'unreadable or more than one answer' : 'no answer proposed'] });
  const names = await namesOfRecord(campaignId);
  const checked = checkInvention(data, { ...self, names });
  if (!checked.ok) return out('deflected', deflection(self.subject.name), { reasons: checked.reasons });
  // life-fact-changes Part 2: a secret-holder's answer must not drift near what they keep.
  // Read by meaning against each locked mask; near, unsure or no read turns it aside.
  if (self.masks?.length) {
    const read = await secretBand(`${checked.fact} ${checked.says}`, self.masks.map((topic, i) => ({ id: self.maskIds?.[i] ?? `m${i + 1}`, topic })), { band });
    self.bandFact = read.diagnostics;
    if (read.band !== 'tangential' && read.band !== 'unrelated') return out('deflected', deflection(self.subject.name), { reasons: [read.band === 'near' ? 'drifts toward a secret' : 'secret read failed'], band: read.diagnostics });
  }
  const provenance = await provenanceOf(campaignId, { subject: self.subject, question: fence.question, sessionId, turnIndex, kind: checked.lie ? 'lie' : 'invent', topic: self.topic });
  const hearers = hearersOf(scene, self.subject.npcId, action, narrative);
  const chapterId = scene?.here?.chapter?.id;
  if (chapterId == null) return out('deflected', deflection(self.subject.name), { reasons: ['no chapter'] });
  provenance.says = checked.says;
  if (checked.lie) {
    // A lie is their word, never fact: a claim the engine marks as a lie.
    const id = await recordClaim(campaignId, { chapterId, subjectId: self.subject.npcId, subject: self.subject.name, basis: 'lie', text: checked.fact,
      knowers: hearers, origin: 'invented_on_asking', topic: self.topic, provenance });
    return out('lie', spoken(self.subject.name, checked.says), { factId: id });
  }
  const { id } = await writeSelfFact(campaignId, { chapterId, subject: self.subject, kind: 'invent', topic: self.topic, text: checked.fact, hearers, provenance });
  return out('written', spoken(self.subject.name, checked.says), { factId: id, ...(self.bandFact ? { band: self.bandFact } : {}) });
}

/**
 * Settle a stated feeling or plan on an open turn: what the person said is theirs,
 * and authoritative. `ask` comes from selfStateAsk. `classify` reads the question by
 * meaning when the word list did not. Returns { outcome, factId, reasons }.
 */
export async function settleSelfState(campaignId, ask, narrative, { scene, action, sessionId = null, turnIndex = null, classify = classifyMeaning } = {}) {
  const none = (why) => ({ outcome: 'none', factId: null, reasons: [why] });
  const { data } = selfAnswerIn(narrative);
  if (!data) return none('nothing stated');
  let kind = ask.kind;
  if (!kind) {
    const read = await classify(ask.question).catch(() => null);
    if (!read || read.subject === 'named' || read.thing) return none('not a feeling or plan by meaning');
    kind = ['feeling', 'opinion'].includes(read.point) ? 'feeling' : ['plan', 'intention', 'desire'].includes(read.point) ? 'plan' : null;
    if (!kind) return none('not a feeling or plan by meaning');
  }
  // Their statement is the feeling itself: "Jakob says he is angry" is kept as "Jakob is angry" (live probe).
  const who = `(?:${escape(ask.subject.name)}|${escape(ask.subject.name.split(/\s+/)[0])})`;
  const fact = clean(data.Fact).replace(new RegExp(`^(${who}) (?:says|said|tells (?:the player|you)|told (?:the player|you)|claims|admits)(?: that)? (?:he|she|they) `, 'i'), '$1 ');
  const spokenParts = [...String(withoutSelfAnswer(narrative)).matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]);
  const quotes = spokenParts.join(' ');
  const first = ask.subject.name.split(/\s+/)[0];
  if (!fact || !(has(fact, ask.subject.name) || has(fact, first))) return none('not about them');
  if (!quotes) return none('nothing said aloud');
  const names = await namesOfRecord(campaignId);
  // Neither the people (the player is often called by their character's name, live probe) nor
  // the words that only frame a feeling or a plan need be in what was said.
  const places = (await dbAll('SELECT name FROM chapter_places WHERE campaign_id = ?', [campaignId])).flatMap((p) => [...words(p.name)]);
  const drop = new Set(['player', ...FRAMING, ...places, ...names.filter((x) => x.id === PC || x.id === ask.subject.npcId).flatMap((x) => [...words(x.token)]),
    ...[ask.subject.name, ...ask.subject.name.split(/\s+/)].map((n) => n.toLowerCase())]);
  const fw = words(fact, drop);
  const qw = words(`${quotes} ${ask.question}`);
  const share = fw.size ? [...fw].filter((w) => qw.has(w)).length / fw.size : 0;
  if (share < STATE_SHARE) return none('not what they said');
  if (kind === 'feeling') {
    // A feeling's yes or no is in the sentences that speak of it ("Angry? No.").
    const said = sentences(spokenParts.join(' '));
    const about = said.filter((x, i) => [...fw].some((w) => words(x).has(w)) || (i > 0 && [...fw].some((w) => words(said[i - 1]).has(w))));
    const near = about.length ? about.join(' ') : said.slice(0, 2).join(' ');
    if (NEG.test(fact) ? !NEG.test(near) : NEG.test(near)) return none('the words and the fact disagree');
  }
  if (/\d/.test(fact) || BOXED.test(fact) || sentences(fact).length > 1) return none('more than a feeling');
  const own = new Set([ask.subject.name, ...ask.subject.name.split(/\s+/)].map((t) => t.toLowerCase()));
  const toward = new Set((ask.towardNames || []).map((t) => t.toLowerCase()));
  if (namesIn(fact).some((n) => !own.has(n.toLowerCase()) && !toward.has(n.toLowerCase()) && names.some((x) => x.token === n.toLowerCase() && x.id !== PC))) return none('names somebody not asked about');
  const topic = kind === 'plan' ? 'plan' : ask.topic;
  const chapterId = scene?.here?.chapter?.id;
  if (chapterId == null) return none('no chapter');
  const provenance = await provenanceOf(campaignId, { subject: ask.subject, question: ask.question, sessionId, turnIndex, kind, topic });
  const { id } = await writeSelfFact(campaignId, { chapterId, subject: ask.subject, kind, topic, text: fact, hearers: hearersOf(scene, ask.subject.npcId, action, narrative), provenance });
  return { outcome: 'written', factId: id, reasons: [], kind };
}

// ── Witnessing (amendment 2026-12-20) ──────────────────────────────────────

/**
 * Was `witness` there for anything of `subject`'s inner life? Presence is the licence:
 *   - the two are in the same place now (the witness can see their face);
 *   - in this session, an exchange `subject` took part in that `witness` heard (a
 *     private one only if the witness was spoken with);
 *   - a record of something `subject` said that `witness` heard (any session);
 *   - a feeling or plan `subject` stated in the witness's hearing.
 * Returns { witnessed, by } with `by` naming which, never any words.
 */
export async function witnessed(campaignId, { sessionId = null, witness, subject, hereIds = [] }) {
  if (hereIds.includes(witness) && hereIds.includes(subject)) return { witnessed: true, by: 'present' };
  if (sessionId != null) {
    const messages = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sessionId]))?.messages, []) || [];
    const saw = messages.some((m) => {
      const k = m?.k;
      if (!k || !Array.isArray(k.a) || !k.a.includes(subject)) return false;
      return k.x ? k.a.includes(witness) : (k.p || []).includes(witness) || k.a.includes(witness);
    });
    if (saw) return { witnessed: true, by: 'scene' };
  }
  const heard = await dbAll('SELECT hearers_json FROM heard_facts WHERE campaign_id = ? AND speaker_npc_id = ?', [campaignId, subject]);
  if (heard.some((r) => safeParse(r.hearers_json, []).map(String).includes(String(witness)))) return { witnessed: true, by: 'heard' };
  const stated = await dbGet(`SELECT 1 AS ok FROM campaign_facts f JOIN fact_knowers k ON k.fact_id = f.id
    WHERE f.campaign_id = ? AND f.subject_id = ? AND f.origin = 'stated_on_asking' AND k.knower = ? LIMIT 1`, [campaignId, subject, String(witness)]);
  if (stated) return { witnessed: true, by: 'stated' };
  return { witnessed: false, by: null };
}

// ── Reading a question by meaning (amendment 2026-12-20) ───────────────────

export const CLASSIFY_RULES = `You read one question a player asks in a role-playing game and say what its point is.
"feeling": how someone feels, their mood, or their attitude to someone ("sore at me", "got it in for me").
"opinion": what someone thinks of a person, or whether they judge the player right or wrong.
"plan" or "intention": what someone means or plans to do. "desire": what someone wants.
"fact": anything else: what happened or is so, who someone is, what they did, have, owe, know or promised.
"subject": whose feeling, opinion or plan it asks about: "addressee" (the one spoken to, "you"), "named" (a person named in it), or "none".
"thing": true when the question also names or takes for granted any object, place, event, deed, time, amount or claim beyond people and how they feel.
Reply with JSON only: {"point":"feeling|opinion|plan|intention|desire|fact","subject":"addressee|named|none","thing":true|false}`;

const POINTS = ['feeling', 'opinion', 'plan', 'intention', 'desire', 'fact'];
const readOf = (text) => {
  const s = String(text || '');
  const obj = safeParse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1), null);
  if (!obj || !POINTS.includes(obj.point)) return null;
  return { point: obj.point, subject: ['addressee', 'named', 'none'].includes(obj.subject) ? obj.subject : 'none', thing: obj.thing === true };
};

/** The last meaning read's timing, for diagnostics: { ms, via, ok }. */
export const lastRead = { ms: null, via: null, ok: null };

/**
 * Read a question by meaning. The local model by default (SELF_CLASSIFY_VOICE=kimi for
 * the main voice). Resolves to { point, subject, thing } or null on any failure or
 * past `timeoutMs`: a question not read stays protected.
 */
export async function classifyMeaning(question, { timeoutMs = CLASSIFY_WAIT_MS, via = process.env.SELF_CLASSIFY_VOICE || 'local', sessionId = null } = {}) {
  const t0 = Date.now();
  const content = clean(question).slice(0, 400);
  const done = (r, v) => { lastRead.ms = Date.now() - t0; lastRead.via = v; lastRead.ok = !!r; return r; };
  if (!content) return done(null, via);
  if (via === 'kimi' && kimiKeyPresent()) {
    try {
      const r = await Promise.race([
        kimiChat({ systemPrompt: CLASSIFY_RULES, messages: [{ role: 'user', content }], maxTokens: 300, effort: 'low', timeoutMs }),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs)),
      ]);
      await recordSpend({ sessionId, role: 'dm', purpose: 'self_classify', effort: r.effort, usage: r.usage, costUsd: r.costUsd, latencyMs: r.latencyMs, outcome: 'ok' }).catch(() => {});
      return done(readOf(r.text), 'kimi');
    } catch { return done(null, 'kimi'); }
  }
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(`${ollamaUrl()}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({
        model: modelFor('extraction'), stream: false, think: false, keep_alive: '30m',
        format: { type: 'object', properties: { point: { type: 'string', enum: POINTS }, subject: { type: 'string', enum: ['addressee', 'named', 'none'] }, thing: { type: 'boolean' } }, required: ['point', 'subject', 'thing'] },
        options: { num_ctx: contextWindow(), temperature: 0, num_predict: 60 },
        messages: [{ role: 'system', content: CLASSIFY_RULES }, { role: 'user', content }],
      }),
    });
    if (!r.ok) return done(null, 'local');
    const text = await r.text();
    const reply = text.split('\n').map((l) => { try { return JSON.parse(l)?.message?.content || ''; } catch { return ''; } }).join('');
    return done(readOf(reply), 'local');
  } catch { return done(null, 'local'); } finally { clearTimeout(timer); }
}

// ── How near a secret (life-fact-changes Part 2, Zach 2026-12-20) ─────────────
// The engine never reads a locked payload, only its public mask topic, and a mask can
// be oblique ("the old fire" for a dead wife). So nearness is read by meaning, not by
// words: near turns aside, tangential passes constrained, unrelated passes. A read that
// fails, times out or is unsure fails closed: never into invention.

// What the live probe showed (life-fact-changes report, section 9): asked to judge nearness
// outright, the local model read "Are you married?" as unrelated to "the old fire". Asked
// first to list what a phrase could hide and then to judge against that list, it does far
// better. Still an attempt: an oblique enough mask can be missed, and the report says so.
export const BAND_RULES = `A person in a role-playing game keeps one thing to themselves. It is known only by a short public phrase, often oblique, and you never learn what it really is. You are given that PHRASE and one TEXT (a question put to the person, or a statement about their own life).
First, list six different things about a person's own life the phrase could be hiding, as short plain phrases; think broadly about losses, people, places, deeds and what a person might hide (a phrase about a river could hide a drowned brother, a lost farm, a body never found).
Then judge the TEXT against that whole list:
"near": the TEXT asks about, or states, the same part of life as any of them (for example the person's marriage, spouse, children, family or home when any of them is a lost spouse, child, family member or home), so answering it could contradict or expose one of them.
"tangential": the TEXT is about the same broad area of life as one of them but can be answered plainly without touching any.
"unrelated": nothing to do with any of them.
Reply with JSON only: {"hides":["...", "..."],"band":"near|tangential|unrelated"}`;

const BANDS = ['near', 'tangential', 'unrelated'];
/** How long the band read may take, at most. */
export const BAND_WAIT_MS = Number(process.env.SECRET_BAND_WAIT_MS ?? 4000);

/** One phrase, one read: its band, or null on any failure or past the wait. */
async function readOne(text, topic, timeoutMs) {
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(`${ollamaUrl()}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({
        model: modelFor('extraction'), stream: false, think: false, keep_alive: '30m',
        format: { type: 'object', properties: { hides: { type: 'array', items: { type: 'string' } }, band: { type: 'string', enum: BANDS } }, required: ['hides', 'band'] },
        options: { num_ctx: contextWindow(), temperature: 0, num_predict: 220 },
        messages: [{ role: 'system', content: BAND_RULES }, { role: 'user', content: `PHRASE: ${clean(topic).slice(0, 120)}\nTEXT: ${clean(text).slice(0, 400)}` }],
      }),
    });
    if (!r.ok) return null;
    const raw = await r.text();
    const reply = raw.split('\n').map((l) => { try { return JSON.parse(l)?.message?.content || ''; } catch { return ''; } }).join('');
    const obj = safeParse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1), null);
    return BANDS.includes(obj?.band) ? obj.band : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

/**
 * Read a text against mask topics by meaning, on the local model: one read per topic,
 * all at once. Resolves to an array of bands, one per topic, or null if any read fails
 * or passes `timeoutMs`: no read is never a far read.
 */
export async function bandRead(text, topics, { timeoutMs = BAND_WAIT_MS } = {}) {
  if (!topics.length) return [];
  const bands = await Promise.all(topics.map((t) => readOne(text, t, timeoutMs)));
  return bands.every(Boolean) ? bands : null;
}

/**
 * The band a text falls in for a person's locked masks: the nearest of them. `masks`:
 * [{ id, topic }] or topic strings. A topic the text names in words is near without a
 * read (as shipped). Returns { band: 'near'|'tangential'|'unrelated'|null, diagnostics
 * (secret ids and bands, the read's time; never a mask's or a secret's words) }.
 */
export async function secretBand(text, masks, { band = bandRead } = {}) {
  const list = masks.map((m, i) => (typeof m === 'string' ? { id: `m${i + 1}`, topic: m } : m));
  const touched = list.filter((m) => speaksOf(text, m.topic));
  if (touched.length) return { band: 'near', diagnostics: { by: 'words', secrets: touched.map((m) => m.id), ms: 0 } };
  const t0 = Date.now();
  const read = await Promise.resolve(band(text, list.map((m) => m.topic))).catch(() => null);
  const ms = Date.now() - t0;
  lastBand.ms = ms; lastBand.ok = !!read;
  if (!read || read.length !== list.length || read.includes('unsure')) return { band: null, diagnostics: { by: 'meaning', read: read ? 'unsure' : 'failed', ms } };
  const nearest = ['near', 'tangential', 'unrelated'].find((b) => read.includes(b));
  return { band: nearest, diagnostics: { by: 'meaning', bands: list.map((m, i) => ({ secret: m.id, band: read[i] })), ms } };
}

/** The last band read's timing, for diagnostics and the live probe: { ms, ok }. */
export const lastBand = { ms: null, ok: null };

// ── Diagnostics ────────────────────────────────────────────────────────────

/** Every fact of a campaign recorded on asking, superseded ones included, with provenance. Never shown to the player. */
export async function selfKnowledgeFacts(campaignId) {
  const rows = await dbAll('SELECT id, subject_id, subject_name, basis, audience, text, origin, topic, provenance_json, superseded_by FROM campaign_facts WHERE campaign_id = ? AND origin IS NOT NULL ORDER BY id', [campaignId]);
  return rows.map((r) => ({ id: Number(r.id), subjectId: Number(r.subject_id), subject: r.subject_name, basis: r.basis, audience: r.audience, text: r.text, origin: r.origin, topic: r.topic, provenance: safeParse(r.provenance_json, null), supersededBy: r.superseded_by == null ? null : Number(r.superseded_by) }));
}

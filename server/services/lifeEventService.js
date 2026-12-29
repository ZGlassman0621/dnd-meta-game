/**
 * Life events (docs/pm/life-fact-changes, 2026-12-20).
 *
 * Zach's rulings: a life fact may change, and never has to. Jakob, recorded "not
 * married", may marry; nothing pushes him to. A change happens through an event in
 * the world: seen in play, or off-screen and later told by somebody positioned to know
 * it. The old fact is never deleted: it is superseded, kept as history, and still
 * answers a question about its own time.
 *
 * How: the Dungeon Master proposes a change on the reply that shows it,
 * [LIFE_EVENT: Person= Topic= Fact= Grounds= Teller= Tier=], and the engine admits or
 * refuses it before anything is written. A refusal writes nothing and breaks nothing:
 * the narration stands as talk, and fact intake may still keep it as somebody's word.
 *
 * Two groundings only (rulings 2026-12-20):
 *   - witnessed: the person is here, and the scene shows the change happen: the
 *     narration, the player's own action, or somebody else's words there (never the
 *     person's own say-so, and nobody's words where an agenda or lie touches it);
 *   - told: somebody here who is positioned to know says it, and it passes all six of
 *     the amendment's tests: a recorded channel, enough world time for its tier, domain
 *     fit, consistency with the record, ordinary scale, and the change budget.
 * Anything else stays talk: a claim with a true core, resolving when followed.
 *
 * Nothing here reads a locked payload; a secret is guarded by its mask topic, read by
 * meaning (selfKnowledgeService.secretBand). A life event never counts as a reveal.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { parseAllMarkers } from './markerSchemas.js';
import { masksFor } from './campaignKnowledgeService.js';
import { deadNpcIds, readLedger } from './campaignLedgerService.js';
import { words } from './factIntakeService.js';
import {
  BOXED, MAX_FACT_WORDS, NEG, QUANTITY, REPORTED, bandRead, clean, has, hearersOf, namesIn, secretBand, sentences,
} from './selfKnowledgeService.js';

// ── Builder's numbers (rulings 2026-12-20; definitions are Zach's) ──────────
/** World days a month is: Harptos months are thirty days. */
export const MONTH_DAYS = 30;
/** Least world time since the person was last seen before a told change of each tier. */
export const TIER_DAYS = { minor: 1 * MONTH_DAYS, major: 3 * MONTH_DAYS, monumental: 6 * MONTH_DAYS };
/** A newborn needs its months whatever the tier (biology applies on top). */
export const BIRTH_DAYS = 9 * MONTH_DAYS;
/** Change budget: at most one told change per person in this stretch of world time. */
export const BUDGET_DAYS = 3 * MONTH_DAYS;
/** Share of a fact's words the grounding words must hold, when no topic word does. */
export const GROUND_SHARE = 0.5;
/** Most markers one reply may settle. */
export const MAX_EVENTS = 2;

// ── Topics ─────────────────────────────────────────────────────────────────
// The topics that may be invented may change (marriage, family, home, trade). "Past"
// does not change: new past accrues. Alive or dead, age, membership and identity are
// the engine's and its events', and no life event touches them.
const KIN = /\b(?:brothers?|sisters?|siblings?|father|mother|parents?|sons?|daughters?|child(?:ren)?|babe|baby|newborn|heir|cousins?|uncle|aunt|kin|family|adopted|fostered|fosterling|orphan(?:ed)?)\b/i;
export const LIFE_TOPICS = {
  marriage: { topic: 'married', record: /\b(?:married|marries|marry|marriage|wed|wedded|wedding|wife|husband|spouse|betrothed|engaged|widow(?:ed|er)?|separated|divorced?|bachelor|unmarried|unwed|single)\b/i },
  family: { topic: 'kin', record: KIN },
  home: { topic: 'abode', record: /\b(?:lives?|lived|living|dwells?|resides?|lodges?|lodgings?|moved|moves|settled|settles|keeps house|house|home|rooms?)\b/i },
  trade: { topic: 'trade', record: /\b(?:trade|craft|apprentice(?:d|ship)?|master|works?|worked|working|shop|business|stall|workshop|forge|smithy|practice|tavern|inn|store|branch|location|post|livelihood|sideline|employ(?:er|ed)?|hired|opened|opens|closed|sold)\b/i },
};
const TOPIC_OF = Object.fromEntries(Object.entries(LIFE_TOPICS).flatMap(([k, v]) => [[k, k], [v.topic, k]]));

/** What a seeded fact (no topic of its own) must say to be the one a change supersedes. */
const OLD_FACT = {
  married: /\b(?:married|unmarried|unwed|wed|wife|husband|spouse|widow(?:ed|er)?|betrothed|bachelor|single)\b/i,
  abode: /\b(?:lives?|dwells?|resides?|lodges?|keeps house)\b/i,
  trade: /\b(?:works? as|by trade|trade|craft|apprentice(?:d)?|earns? (?:a|his|her|their) living|keeps (?:a|the) (?:shop|stall|forge|inn|tavern))\b/i,
};
const BIRTHPLACE = /\b(?:born|grew up|raised|hails?|hailed|native|comes? from|came from)\b/i;
/** Kin by relation: a change supersedes only a record of the same relation. */
const RELATION = { child: /\b(?:child(?:ren)?|sons?|daughters?|babe|baby|newborn|heir)\b/i, parent: /\b(?:father|mother|parents?)\b/i, sibling: /\b(?:brothers?|sisters?|siblings?)\b/i };
const relations = (text) => Object.keys(RELATION).filter((k) => RELATION[k].test(String(text || '')));
const DIED = /\b(?:died|dies|dead|death|passed away|passed on|perished|killed|slain|widow(?:ed|er)?|lost (?:his|her|their) (?:wife|husband|spouse|son|daughter|child|father|mother))\b/i;
const PLACES_OF_TRADE = '(?:shop|location|store|branch|workshop|stall|premises|forge|smithy|tavern|inn|bakery|practice)';
// A second shop adds to the first: an expansion supersedes nothing, and needs a first on record.
const EXPANSION = new RegExp(`\\b(?:second|another) (?:[a-z]+ )?${PLACES_OF_TRADE}\\b|\\bbranch\\b|\\bexpand(?:s|ed|ing)?\\b|\\bbought out\\b`, 'i');
const PREMISES = /\b(?:shop|business|store|workshop|stall|forge|smithy|tavern|inn|practice|premises)\b/i;
const SEPARATED = /\b(?:separated|divorced?|left (?:his|her|their) (?:wife|husband|spouse))\b/i;
/** A fact that says somebody is married now: not a betrothal, not a denial, not an ending. */
const WEDDED = /\b(?:married|wed|wedded|wife|husband|spouse)\b/i;
const wedded = (text) => WEDDED.test(text) && !NEG.test(text) && !SEPARATED.test(text) && !DIED.test(text);
/**
 * A recorded end to a marriage (Zach, 2026-12-20): widowed or separated, as a life event or
 * a recorded fact that speaks of the marriage or names the spouse, or a spouse of the record
 * whose death is in the ledger. `others`: the record's other people; `dead`: npc ids dead.
 */
function marriageEnded(now, vows, others, dead) {
  const spouses = others.filter((p) => vows.some((v) => namesPerson(v.text, p)));
  if (spouses.some((p) => dead.has(p.npcId))) return true;
  return now.some((f) => (SEPARATED.test(f.text) || DIED.test(f.text))
    && (f.topic === 'married' || LIFE_TOPICS.marriage.record.test(f.text) || spouses.some((p) => namesPerson(f.text, p))));
}
/** Whom a person of the campaign is married to now by its facts, or null. For the hero's and the companions' own ties (tieService). */
export async function marriageOnRecord(campaignId, npcId) {
  const now = await dbAll(`SELECT id, text, topic FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id = ? AND kind = 'fact' AND basis = 'fact'
    AND superseded_by IS NULL AND text IS NOT NULL`, [campaignId, npcId]);
  const vows = now.filter((f) => (f.topic === 'married' || (f.topic === null && OLD_FACT.married.test(f.text))) && wedded(f.text));
  if (!vows.length) return null;
  const others = (await dbAll('SELECT DISTINCT npc_id, name FROM chapter_people WHERE campaign_id = ? AND npc_id != ?', [campaignId, npcId])).map((p) => ({ npcId: Number(p.npc_id), name: p.name }));
  const dead = new Set((await dbAll("SELECT id FROM npcs WHERE lifecycle_status = 'deceased' AND id IN (SELECT npc_id FROM chapter_people WHERE campaign_id = ?)", [campaignId])).map((n) => Number(n.id)));
  if (marriageEnded(now, vows, others, dead)) return null;
  return others.find((p) => vows.some((v) => namesPerson(v.text, p)))?.name || 'somebody';
}
const BORN = /\b(?:born|birth|gave birth|newborn|baby|babe)\b/i;
const EXPECTING = /\b(?:expecting|with child|pregnant)\b/i;

// ── Tiers (Zach, 2026-12-20) ───────────────────────────────────────────────
// Classified by what the change costs the person in time, money and identity, and how
// hard it is to undo; where it could sit in two tiers, the higher governs. Words read
// from the fact place it; the DM's own Tier= can only raise it.
const MONUMENTAL_REST = /\b(?:born|birth|gave birth|newborn|baby|babe)\b|\bfound(?:s|ed)? (?:a|an|the|her|his|their) (?:own )?(?:school|temple|guildhall|orphanage|order|company|settlement|fortress|house of)\b|\bemigrat|\b(?:another country|distant (?:land|region|realm)|across the sea|over the sea)\b|\b(?:lordship|high priest(?:ess)?|guildmaster|lady of|lord of)\b|\bcommand(?:s|ed)? (?:a|the|her|his|their) (?:company|fleet)\b|\b(?:deposed|ruined|stripped of)\b|\b(?:fortune|destitute|wealthy)\b|\bnob(?:le|les|ility|leman|lewoman)\b|\b(?:celibacy|pilgrimage)\b|\b(?:lost|loses|lose) (?:a |an |his |her |their )?(?:leg|arm|hand|eye|sight|limb)\b|\bblind(?:ed)?\b|\b(?:famous|infamous|renowned)\b|\b(?:adopted|named) (?:an |his |her |their )?heir\b|\bdisinherit/i;
const MONUMENTAL = new RegExp(`${EXPANSION.source}|${MONUMENTAL_REST.source}`, 'i');
const MAJOR = /\b(?:married|marries|marry|wed|wedded|wedding|betrothed|engaged|separated|divorced?|widow(?:ed|er)?)\b|\bopen(?:s|ed)? (?:a|an|her|his|their|the) (?:own )?(?:shop|business|workshop|practice|store|stall|tavern|inn|forge|smithy)\b|\b(?:closed|sold|lost) (?:the|a|an|her|his|their) (?:shop|business|workshop|practice|livelihood|store|forge|smithy)\b|\bbankrupt|\b(?:became|becomes|is now|made) (?:a )?master\b|\bapprenticeship\b|\bmoved to\b|\bmoves to\b|\b(?:steward|sergeant|guild officer|ship's officer)\b|\b(?:bought|sold|buys|sells) (?:a |the |her |his |their )?(?:house|land|farm|ship share|premises)\b|\b(?:adopted|fostered)\b|\b(?:died|dies|passed away|perished)\b|\b(?:exiled|outlawed|pardoned)\b|\binherit|\b(?:holy orders|oath)\b/i;
/** Minor by Zach's list: a move within the settlement, a new post in the same trade, a sideline. */
const MINOR_MOVE = /\b(?:room|rooms|lodgings?|across (?:town|the (?:square|street|river))|another street|same (?:town|village|city))\b/i;
const MINOR_WORK = /\b(?:new (?:master|employer|post)|works? for|sideline|market pitch|stall at)\b/i;
const RANK = ['minor', 'major', 'monumental'];

/** The tier of a change: Zach's definitions, the higher where two could fit. Pure. */
export function tierOf(topicKey, fact, proposed = null) {
  let tier = 'minor';
  if (MONUMENTAL.test(fact)) tier = 'monumental';
  else if (MAJOR.test(fact)) tier = 'major';
  else if (topicKey === 'marriage') tier = 'major';
  else if (topicKey === 'trade') tier = MINOR_WORK.test(fact) ? 'minor' : 'major';
  else if (topicKey === 'home') tier = MINOR_MOVE.test(fact) ? 'minor' : 'major';
  if (RANK.includes(proposed) && RANK.indexOf(proposed) > RANK.indexOf(tier)) tier = proposed;
  return tier;
}

/**
 * Never established by a report alone (amendment: "world-shaking changes, a companion's
 * death, betrayal, or anything the off-screen risk rules govern"). No off-screen risk
 * rules exist in the code yet; these are named here instead, for veto.
 */
const NEVER_BY_REPORT = /\b(?:betray(?:s|ed|al)?|traitor|turned on|sold (?:us|you|them) out|captured|imprisoned|jailed|kidnapped|taken prisoner|enslaved|murdered|executed|hanged|cursed|possessed|undead|vampire|lycanthrope|werewolf|war|invasion|plague|dragon|cataclysm)\b/i;

// ── The marker ─────────────────────────────────────────────────────────────

/** The [LIFE_EVENT] markers a reply holds: [{ ok, data }]. */
export function lifeEventsIn(text) {
  return parseAllMarkers(String(text || ''), 'LIFE_EVENT');
}

/** The reply with its [LIFE_EVENT] markers taken out. */
export const withoutLifeEvents = (text) => String(text || '').replace(/\[LIFE_EVENT(?:\s*:[^\]]*)?\]\s*/gi, '').trim();

const quotesOf = (text) => [...String(text || '').matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]).join(' ');
const narrationOf = (text) => String(text || '').replace(/\[[^\]]*\]/g, ' ').replace(/["“][^"”]*["”]/g, ' ');
const SAY = '(?:says?|said|asks?|asked|answers?|answered|replies|replied|tells?|told|adds?|added|insists?|claims?|whispers?|mutters?|admits?|boasts?|announces?)';
/**
 * The words quoted in a reply that the person did not say themselves: an officiant's "you
 * are wed" shows a wedding; the person's own "I married a lord" is only their say-so.
 * A quote counts as theirs when their name, with a word of saying, sits beside it.
 */
function othersQuotes(text, person) {
  const s = String(text || '').replace(/\[[^\]]*\]/g, ' ');
  const names = [person.name, firstOf(person), person.nickname].filter(Boolean).map(esc).join('|');
  const theirs = new RegExp(`(?:^|[^\\p{L}])(?:${names})(?:[^\\p{L}][\\p{L}'’]+){0,2}[^\\p{L}]+${SAY}\\b|\\b${SAY}[^\\p{L}]+(?:${names})(?![\\p{L}])|(?:${names})\\s*:\\s*$`, 'iu');
  const out = [];
  for (const m of s.matchAll(/["“]([^"”]+)["”]/g)) {
    const before = s.slice(Math.max(0, m.index - 50), m.index);
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 50).split(/["“]/)[0];
    const lead = before.split(/["”]/).at(-1);
    if (theirs.test(after.split(/[.!?]/)[0]) || /:\s*$/.test(lead) && theirs.test(lead)) continue;
    out.push(m[1]);
  }
  return out.join(' ');
}

// ── Who is who ─────────────────────────────────────────────────────────────

/** Everybody of the campaign's record, with every chapter place they were at. */
async function peopleOf(campaignId) {
  const rows = await dbAll('SELECT npc_id, name, place_id FROM chapter_people WHERE campaign_id = ? ORDER BY id', [campaignId]);
  const company = await dbAll(`SELECT c.npc_id, n.name, n.nickname, c.status FROM companions c JOIN npcs n ON n.id = c.npc_id
    JOIN characters ch ON ch.id = c.recruited_by_character_id WHERE ch.campaign_id = ?`, [campaignId]).catch(() => []);
  const by = new Map();
  for (const p of rows) {
    const id = Number(p.npc_id);
    const was = by.get(id) || { npcId: id, name: p.name, places: new Set(), companion: null };
    if (p.place_id != null) was.places.add(Number(p.place_id));
    by.set(id, was);
  }
  for (const c of company) {
    const id = Number(c.npc_id);
    const was = by.get(id) || { npcId: id, name: c.name, places: new Set(), companion: null };
    was.nickname = c.nickname || was.nickname;
    was.companion = c.status;
    by.set(id, was);
  }
  return [...by.values()];
}

/** The one person a name means, or why not. A name two people answer to is never guessed. */
function resolve(name, people) {
  const said = clean(name).toLowerCase();
  if (!said) return { person: null, why: 'no person named' };
  const full = people.filter((p) => p.name.toLowerCase() === said || (p.nickname && p.nickname.toLowerCase() === said));
  if (full.length === 1) return { person: full[0] };
  if (full.length > 1) return { person: null, why: 'ambiguous person' };
  const byToken = people.filter((p) => p.name.toLowerCase().split(/\s+/).includes(said));
  if (byToken.length === 1) return { person: byToken[0] };
  return { person: null, why: byToken.length > 1 ? 'ambiguous person' : 'nobody of that name on record' };
}

const firstOf = (p) => p.name.split(/\s+/)[0];
const namesPerson = (text, p) => has(text, p.name) || has(text, firstOf(p)) || (p.nickname ? has(text, p.nickname) : false);

// ── Checking the change itself ─────────────────────────────────────────────

/**
 * Is a proposed life fact fit to be written, as words? Pure. `ctx`: { person, topicKey,
 * people (of the record) }. Returns { ok, reasons, fact, says, counterpart (a person of
 * the record the fact names: a spouse, for a marriage only) }.
 */
export function checkLifeFact(data, ctx) {
  const reasons = [];
  const fact = clean(data?.Fact);
  const says = clean(data?.Says);
  const topic = LIFE_TOPICS[ctx.topicKey];
  if (!fact) reasons.push('no fact');
  if (fact && !namesPerson(fact, ctx.person)) reasons.push('not about them');
  if (fact && topic && !topic.record.test(fact)) reasons.push('does not speak to the topic');
  if (fact && REPORTED.test(fact)) reasons.push('a report of words, not the fact');
  if (sentences(fact).length > 1 || fact.split(/\s+/).length > MAX_FACT_WORDS) reasons.push('more than one fact');
  if (QUANTITY.test(fact) || QUANTITY.test(says)) reasons.push('a number the engine cannot verify');
  if (BOXED.test(fact) || BOXED.test(says)) reasons.push('a promise, debt or deadline');
  if (says && NEG.test(fact) !== NEG.test(says)) reasons.push('the words and the fact disagree');
  // Somebody else of the record named: only a marriage's other half, and only one.
  const others = ctx.people.filter((p) => p.npcId !== ctx.person.npcId && namesIn(fact).concat(fact.match(/^[A-Z][a-z]{2,}/) || []).some((n) => [p.name, ...p.name.split(/\s+/)].some((t) => t.toLowerCase() === n.toLowerCase())));
  let counterpart = null;
  if (others.length === 1 && ctx.topicKey === 'marriage') counterpart = others[0];
  else if (others.length) reasons.push('names somebody in the record');
  return { ok: reasons.length === 0, reasons, fact, says, counterpart };
}

// ── The record around a person ─────────────────────────────────────────────

/** Current facts of a person that a change of this topic replaces. */
async function priorFacts(campaignId, npcId, topic, fact) {
  const rows = await dbAll(`SELECT id, text, topic, origin FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id = ?
    AND kind = 'fact' AND basis = 'fact' AND superseded_by IS NULL AND text IS NOT NULL ORDER BY id`, [campaignId, npcId]);
  return rows.filter((r) => {
    if (r.topic === 'home' || BIRTHPLACE.test(r.text) && topic === 'abode') return false; // a move never touches where they were born
    if (topic === 'kin') {
      if (r.topic !== 'kin' && r.topic !== null) return false;
      if (r.topic === null && !KIN.test(r.text)) return false;
      const shared = relations(r.text).filter((x) => relations(fact).includes(x));
      return shared.length > 0 && (NEG.test(r.text) || DIED.test(fact));
    }
    if (topic === 'trade' && EXPANSION.test(fact)) return false; // a second shop adds; the first still stands
    if (r.topic === topic) return true;
    return r.topic === null && r.origin === null && !!OLD_FACT[topic]?.test(r.text);
  });
}

/** The world day a fact became so, as far as the record says (null: always, as far as it knows). */
const dayOf = (row) => {
  const p = safeParse(row.provenance_json, null);
  return row.origin === 'life_event' && p?.day != null ? Number(p.day) : null;
};

/** Each session of the campaign: the world day it began, and every voice that took part in it. */
async function sessionsHeard(campaignId) {
  const rows = await dbAll(`SELECT s.messages, s.game_start_day FROM dm_sessions s JOIN characters c ON c.id = s.character_id
    WHERE c.campaign_id = ? AND s.game_start_day IS NOT NULL`, [campaignId]).catch(() => []);
  return rows.map((s) => ({
    day: Number(s.game_start_day),
    voices: new Set((safeParse(s.messages, []) || []).flatMap((m) => (Array.isArray(m?.k?.a) ? m.k.a.map(Number) : []))),
  }));
}

/** When the player last saw a person, or anything of their life was settled: the latest day the record holds. */
async function lastSeen(campaignId, npcId, { ledger = null, sessions = null } = {}) {
  const days = [];
  for (const e of ledger || await readLedger(campaignId, { engine: true, types: ['person_met', 'person_joined', 'person_departed'] })) {
    if (Number(e.npc_id) === npcId && e.game_day != null) days.push(Number(e.game_day));
  }
  for (const s of sessions || await sessionsHeard(campaignId)) {
    if (s.voices.has(npcId)) days.push(s.day);
  }
  // Asked in person, or a change seen in play: they were seen then. A change only told of is not a sighting.
  for (const f of await dbAll("SELECT provenance_json FROM campaign_facts WHERE campaign_id = ? AND subject_id = ? AND origin IS NOT NULL", [campaignId, npcId])) {
    const p = safeParse(f.provenance_json, null);
    if (p?.day != null && p.grounds !== 'told') days.push(Number(p.day));
  }
  return days.length ? Math.max(...days) : null;
}

/** The change budget: a told change of this person already stands within BUDGET_DAYS of today. */
async function overBudget(campaignId, npcId, today) {
  const told = await dbAll(`SELECT provenance_json FROM campaign_facts WHERE campaign_id = ? AND subject_id = ? AND origin = 'life_event'`, [campaignId, npcId]);
  return told.some((r) => { const p = safeParse(r.provenance_json, null); return p?.grounds === 'told' && p.day != null && today - Number(p.day) < BUDGET_DAYS; });
}

/** How the record links a teller to the person they speak of, or null. */
async function channelOf(campaignId, teller, person) {
  if (teller.npcId === person.npcId) return { kind: 'self' };
  const facts = await dbAll(`SELECT subject_id, text FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id IN (?, ?)
    AND kind = 'fact' AND basis = 'fact' AND superseded_by IS NULL AND audience != 'locked' AND text IS NOT NULL`, [campaignId, teller.npcId, person.npcId]);
  const linking = facts.filter((f) => (Number(f.subject_id) === teller.npcId ? namesPerson(f.text, person) : namesPerson(f.text, teller)));
  const CLOSE = /\b(?:friends?|kin|kinsman|kinswoman|brothers?|sisters?|cousins?|wife|husband|spouse|betrothed|partner|neighbou?rs?|mother|father|sons?|daughters?|lover|sweetheart|companions?|grew up with|drinks? with|old comrades?)\b/i;
  const TRADE = /\b(?:trades?|traded|buys?|bought|sells?|sold|suppl(?:y|ies|ier)|customer|deals? with|works? (?:with|for)|apprentice|master|employ(?:s|ed|er)?|deliver(?:s|ed)?|carts? for|merchant|partner in)\b/i;
  if (linking.some((f) => CLOSE.test(f.text))) return { kind: 'close' };
  const shared = [...teller.places].some((pl) => person.places.has(pl));
  if (shared) return { kind: 'home' };
  if (linking.some((f) => TRADE.test(f.text))) return { kind: 'trade' };
  if (linking.length) return { kind: 'acquaintance' };
  return null;
}

/** The recorded link between two people by npc id, or null (knowledge-scoping: who is positioned to know how somebody is). */
export async function linkBetween(campaignId, tellerId, personId) {
  const people = await peopleOf(campaignId);
  const teller = people.find((p) => p.npcId === Number(tellerId));
  const person = people.find((p) => p.npcId === Number(personId));
  return teller && person ? channelOf(campaignId, teller, person) : null;
}

/** What a channel lets its speaker know (builder's reading of "domain fit", for veto). */
const DOMAIN = {
  self: ['marriage', 'family', 'home', 'trade'],
  close: ['marriage', 'family', 'home', 'trade'],
  home: ['marriage', 'family', 'home', 'trade'],
  trade: ['trade', 'home'],
  acquaintance: ['marriage', 'home'],
};

// ── News on an open turn (open-turn-news, Zach 2026-12-20) ──────────────────

const LINK_WORDS = { close: 'close to them', home: 'from the same place', trade: 'deals with them in trade', acquaintance: 'knows them' };
const awayWords = (days) => (days < 60 ? `${days} days` : days < 330 ? `about ${Math.round(days / MONTH_DAYS)} months` : days < 540 ? 'about a year' : `about ${Math.round(days / 365)} years`);

/**
 * Zach's ruling on the life-fact report's finding B, option (a): on an open turn, a
 * speaker with a recorded channel to somebody absent may tell ordinary news of that
 * person's life, which the DM decides; the engine admits it under the six tests as
 * built (settleLifeEvent). This names, for each voice, only the absent people the record
 * links them to, what that link would know, and how long since the player saw them;
 * anybody else stays under "nothing else". Nobody with a link: no directive at all.
 * Not narrowed by the tests themselves beyond what could never pass (somebody seen
 * within a month, dead, with the party, or already told of within the budget).
 * Returns { text, offered: [{ teller, person, link, away }] }; text '' when none.
 */
export async function newsDirective(campaignId, scene) {
  const none = { text: '', offered: [] };
  const voices = (scene?.voices || []).map(Number).filter((v) => v > 0);
  if (!voices.length) return none;
  const people = await peopleOf(campaignId);
  const tellers = people.filter((p) => voices.includes(p.npcId));
  if (!tellers.length) return none;
  const here = new Set([...(scene.here?.ids || []).map(Number), ...voices]);
  const ledger = await readLedger(campaignId, { engine: true, types: ['person_met', 'person_joined', 'person_departed'] });
  const dead = new Set(await deadNpcIds(campaignId));
  for (const r of await dbAll("SELECT id FROM npcs WHERE lifecycle_status = 'deceased' AND id IN (SELECT npc_id FROM chapter_people WHERE campaign_id = ?)", [campaignId]).catch(() => [])) dead.add(Number(r.id));
  const away = people.filter((p) => !here.has(p.npcId) && !dead.has(p.npcId) && p.companion !== 'active');
  if (!away.length) return none;
  const today = Number((await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]).catch(() => null))?.current_day ?? 0);
  const sessions = await sessionsHeard(campaignId);
  const seenOf = new Map();
  const offered = [];
  const lines = [];
  for (const teller of tellers) {
    const of = [];
    for (const person of away) {
      const link = await channelOf(campaignId, teller, person);
      if (!link) continue;
      if (!seenOf.has(person.npcId)) seenOf.set(person.npcId, await lastSeen(campaignId, person.npcId, { ledger, sessions }));
      const seen = seenOf.get(person.npcId);
      if (seen == null || today - seen < TIER_DAYS.minor) continue;
      if (await overBudget(campaignId, person.npcId, today)) continue;
      offered.push({ teller: teller.npcId, person: person.npcId, link: link.kind, away: today - seen });
      of.push(`${person.name} (${teller.name} ${LINK_WORDS[link.kind]}; would know of their ${DOMAIN[link.kind].join(', ')}; the player last saw them ${awayWords(today - seen)} ago)`);
    }
    if (of.length) lines.push(of.join('; '));
  }
  if (!offered.length) return none;
  const names = tellers.filter((t) => offered.some((o) => o.teller === t.npcId)).map((t) => t.name).join(' and ');
  return {
    offered,
    text: `[ENGINE, news, for this reply only: away from here, with a recorded link to ${names}: ${lines.join('; ')}. `
      + `If the talk turns to one of them, ${names} may pass on what they have heard of that person's life since the player last saw them, within what their link would know. `
      + 'You decide what, if anything, has changed. A life may change, and never has to: "much the same as ever" is as good an answer as any. '
      + 'News is ordinary, the kind of change a life sees in that much time: small things in a month or two, larger ones over half a year or more. '
      + 'Never a death, injury, illness, betrayal, crime, capture, curse or danger; never news of anybody not named here, or of the player\'s own character; never to move a life along or to set up the story. '
      + `When a change is told, add the LIFE_EVENT line with Grounds="told" and Teller="<who told it>"; the engine decides whether it stands. Only for this news are they not held to "nothing else".]`,
  };
}

const esc = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The same fact said of the other person: "Jakob is married to Ilsa." becomes "Ilsa is married to Jakob." Pure. */
export function swapNames(text, a, b) {
  const marks = [[a.name, '\u0001'], [firstOf(a), '\u0002'], [b.name, '\u0003'], [firstOf(b), '\u0004']];
  let out = String(text);
  for (const [n, m] of marks) out = out.replace(new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'gu'), m);
  return out.replaceAll('\u0001', b.name).replaceAll('\u0002', firstOf(b)).replaceAll('\u0003', a.name).replaceAll('\u0004', firstOf(a));
}

// ── Settling one marker ────────────────────────────────────────────────────

/**
 * Admit or refuse one proposed life event. Nothing is written unless it is admitted.
 * Returns { outcome: 'admitted'|'refused', reasons, factId, superseded, counterpart,
 * person, topic, grounds, tier }.
 */
export async function settleLifeEvent(campaignId, data, narrative, { scene, action, sessionId = null, turnIndex = null, band = bandRead } = {}) {
  const refuse = (...reasons) => ({ outcome: 'refused', reasons, factId: null });
  const topicKey = TOPIC_OF[String(data?.Topic || '').toLowerCase()];
  if (!topicKey) return refuse('not a topic that may change');
  const people = await peopleOf(campaignId);
  const { person, why } = resolve(data?.Person, people);
  if (!person) return refuse(why);
  const topic = LIFE_TOPICS[topicKey].topic;
  const base = { person: person.npcId, topic };
  // Alive or dead is the engine's (a death is its event), never a life event's: a person's own death never stands here.
  const ownDeath = new RegExp(`(?<![\\p{L}])(?:${esc(person.name)}|${esc(firstOf(person))})(?![\\p{L}]) (?:has |had |is |was )?(?:died|dead|killed|slain|perished|passed away)\\b`, 'iu');
  if (ownDeath.test(clean(data?.Fact))) return { ...refuse(`their own death is the engine's, never a life event${person.companion ? '; a companion\'s, never by report' : ''}`), ...base };
  const checked = checkLifeFact(data, { person, topicKey, people });
  if (!checked.ok) return { ...refuse(...checked.reasons), ...base };
  const fact = checked.fact;
  const dead = new Set(await deadNpcIds(campaignId));
  if (dead.has(person.npcId)) return { ...refuse('they are dead'), ...base };
  // A death of somebody on record is the engine's, never a life event's.
  if (checked.counterpart && DIED.test(fact) && !dead.has(checked.counterpart.npcId)) return { ...refuse('a death on record is the engine\'s'), ...base };
  if (checked.counterpart && !DIED.test(fact) && dead.has(checked.counterpart.npcId)) return { ...refuse('they are dead'), ...base };
  const here = scene?.here || { ids: [] };
  const present = (id) => (here.ids || []).includes(id) || (scene?.voices || []).includes(id);
  const grounds = String(data?.Grounds || '').toLowerCase();
  const today = Number((await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]).catch(() => null))?.current_day ?? 0);
  const tier = tierOf(topicKey, fact, String(data?.Tier || '').toLowerCase());
  const factWords = words(fact, new Set([...words(person.name), ...(checked.counterpart ? words(checked.counterpart.name) : [])]));
  const speaksTo = (text) => LIFE_TOPICS[topicKey].record.test(text) || (factWords.size > 0 && [...factWords].filter((w) => words(text).has(w)).length / factWords.size >= GROUND_SHARE);

  // A recorded agenda or lie that touches it: their say-so is not enough (the marker never launders a lie).
  const motives = await dbAll(`SELECT subject_id, text, basis, kind, topic FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND text IS NOT NULL
    AND (kind = 'motivation' OR basis = 'lie')`, [campaignId]);
  const tellerFor = grounds === 'told' ? resolve(data?.Teller, people) : { person: null };
  const agenda = motives.some((m) => (Number(m.subject_id) === person.npcId && (LIFE_TOPICS[topicKey].record.test(m.text) || m.topic === topic))
    || (tellerFor.person && Number(m.subject_id) === tellerFor.person.npcId && m.kind === 'motivation' && (namesPerson(m.text, person) || LIFE_TOPICS[topicKey].record.test(m.text))));

  let teller = null;
  let link = null;
  let baseline = null;
  if (grounds === 'witnessed') {
    // Seen in play: the person is here, and the scene shows it: the narration, what the player
    // did, or words somebody else said there (an officiant's "you are wed", live probe). Never
    // the person's own say-so; and where an agenda or lie touches it, nobody's words at all.
    if (!present(person.npcId)) return { ...refuse('not here to be seen'), ...base };
    const shown = `${narrationOf(narrative)} ${clean(action)}`;
    const seen = agenda ? shown : `${shown} ${othersQuotes(narrative, person)}`;
    if (!namesPerson(shown, person) || !speaksTo(seen)) return { ...refuse('the scene does not show it'), ...base };
  } else if (grounds === 'told') {
    if (agenda) return { ...refuse('a recorded agenda or lie touches it: it needs witnessing'), ...base };
    if (!tellerFor.person) return { ...refuse(`teller: ${tellerFor.why || 'nobody named'}`), ...base };
    teller = tellerFor.person;
    if (!present(teller.npcId)) return { ...refuse('the teller is not here'), ...base };
    const quoted = quotesOf(narrative);
    if (!quoted || !speaksTo(quoted)) return { ...refuse('nobody says it aloud'), ...base };
    // The amendment's six tests, all required.
    if (NEVER_BY_REPORT.test(fact)) return { ...refuse('not of ordinary scale: never by report alone'), ...base };
    link = await channelOf(campaignId, teller, person);
    if (!link) return { ...refuse('no recorded channel between teller and person'), ...base };
    if (!DOMAIN[link.kind].includes(topicKey)) return { ...refuse(`outside what a ${link.kind} link would know`), ...base };
    if (person.companion === 'active') return { ...refuse('they are with the party: nothing happens to them off-screen'), ...base };
    baseline = await lastSeen(campaignId, person.npcId);
    if (baseline == null) return { ...refuse('no time since they were last seen is on record'), ...base };
    const kinNow = await dbAll("SELECT text FROM campaign_facts WHERE campaign_id = ? AND subject_id = ? AND superseded_by IS NULL AND basis = 'fact' AND text IS NOT NULL", [campaignId, person.npcId]);
    const need = Math.max(TIER_DAYS[tier], BORN.test(fact) && !kinNow.some((f) => EXPECTING.test(f.text)) ? BIRTH_DAYS : 0);
    if (today - baseline < need) return { ...refuse(`too soon: ${today - baseline} of ${need} days since last seen`), ...base, tier };
    if (await overBudget(campaignId, person.npcId, today)) return { ...refuse('over the change budget'), ...base, tier };
  } else return { ...refuse('no grounding: witnessed or told'), ...base };

  // Consistency with the record (both groundings): a change from what is so, and possible from it.
  const current = await dbAll(`SELECT id, text, topic FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id = ? AND kind = 'fact' AND basis = 'fact'
    AND superseded_by IS NULL AND text IS NOT NULL`, [campaignId, person.npcId]);
  const marriedNow = current.filter((f) => f.topic === 'married' || (f.topic === null && OLD_FACT.married.test(f.text)));
  if (current.some((f) => clean(f.text).toLowerCase() === fact.toLowerCase())) return { ...refuse('already so: no change'), ...base };
  if (EXPANSION.test(fact) && !current.some((f) => PREMISES.test(f.text) && (f.topic === 'trade' || f.topic === null || f.topic === 'abode'))) return { ...refuse('contradicts the record: nothing on record to expand'), ...base };
  if (topicKey === 'marriage' && (SEPARATED.test(fact) || DIED.test(fact)) && !marriedNow.some((f) => !NEG.test(f.text))) return { ...refuse('contradicts the record: not married on record'), ...base };
  // open-turn-news (Zach, 2026-12-20, life-fact report §13 C): a new marriage needs a recorded end to the first.
  if (topicKey === 'marriage' && wedded(fact)) {
    for (const who of [person, checked.counterpart].filter(Boolean)) {
      const now = who === person ? current : await dbAll(`SELECT id, text, topic FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person' AND subject_id = ? AND kind = 'fact' AND basis = 'fact'
        AND superseded_by IS NULL AND text IS NOT NULL`, [campaignId, who.npcId]);
      const other = who === person ? checked.counterpart : person;
      const vows = now.filter((f) => (f.topic === 'married' || (f.topic === null && OLD_FACT.married.test(f.text))) && wedded(f.text));
      if (!vows.length) continue;
      if (other && vows.some((f) => namesPerson(f.text, other))) return { ...refuse('already so: no change'), ...base };
      if (!marriageEnded(now, vows, people.filter((p) => p.npcId !== who.npcId), dead)) {
        return { ...refuse(`contradicts the record: ${who === person ? '' : `${who.name} is `}already married, with no end to it on record`), ...base };
      }
    }
  }

  // A secret-holder's life never moves near what they keep (Part 2's guard).
  const held = await masksFor(campaignId, [person.npcId]);
  let secretRead = null;
  if (held.length) {
    const read = await secretBand(fact, held.map((m) => ({ id: Number(m.id), topic: String(m.mask_topic) })), { band });
    secretRead = read.diagnostics;
    if (read.band !== 'tangential' && read.band !== 'unrelated') return { ...refuse(read.band === 'near' ? 'near a secret' : 'secret read failed'), ...base, secretRead };
  }

  const chapterId = here.chapter?.id ?? (await dbGet("SELECT id FROM campaign_chapters WHERE campaign_id = ? ORDER BY number DESC LIMIT 1", [campaignId]).catch(() => null))?.id;
  if (chapterId == null) return { ...refuse('no chapter'), ...base };
  const hearers = hearersOf(scene, person.npcId, action, narrative);
  // knowledge-scoping (Zach, 2026-12-20): told news is known to the person it is about,
  // the teller, and whoever heard it told (the player, 'pc', always; everybody here unless
  // it was said privately), not to the world. A change seen in play stays public.
  const audience = grounds === 'told' ? 'flagged' : 'public';
  if (teller && !hearers.map(String).includes(String(teller.npcId))) hearers.push(teller.npcId);
  const provenance = {
    case: 'life_event', grounds, topic, tier, day: today, baseline, link: link?.kind ?? null,
    teller: teller?.npcId ?? null, tellerName: teller?.name ?? null, placeId: here.placeId ?? null, present: here.ids || [],
    sessionId, turnIndex, says: checked.says || null,
  };
  const write = async (who, text, prov) => {
    const prior = await priorFacts(campaignId, who.npcId, topic, text);
    const id = Number((await dbRun(
      `INSERT INTO campaign_facts (campaign_id, chapter_id, subject_kind, subject_id, subject_name, kind, audience, text, basis, origin, topic, provenance_json)
       VALUES (?, ?, 'person', ?, ?, 'fact', ?, ?, 'fact', 'life_event', ?, ?)`,
      [campaignId, chapterId, who.npcId, who.name, audience, text, topic, JSON.stringify(prov)],
    )).lastInsertRowid);
    await dbRun("INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", [id, campaignId, String(who.npcId)]);
    // Told news: the teller and the player have it by telling; the rest who heard it, as witnesses.
    const toldBy = (h) => audience === 'flagged' && (String(h) === 'pc' || String(h) === String(teller.npcId));
    for (const h of hearers.filter((x) => String(x) !== String(who.npcId))) {
      await dbRun('INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, ?)', [id, campaignId, String(h), toldBy(h) ? 'told' : 'witnessed']);
    }
    for (const r of prior) await dbRun('UPDATE campaign_facts SET superseded_by = ? WHERE id = ? AND superseded_by IS NULL', [id, r.id]);
    return { id, superseded: prior.map((r) => Number(r.id)) };
  };
  const main = await write(person, fact, provenance);
  let other = null;
  if (checked.counterpart) {
    // Both halves of a marriage on record update; the other's words are the same fact, turned round.
    const cp = checked.counterpart;
    const swapped = swapNames(fact, person, cp);
    other = { npcId: cp.npcId, ...(await write(cp, swapped, { ...provenance, counterpartOf: person.npcId })) };
    // The other half of a told marriage is theirs to know too, and their spouse's.
    if (audience === 'flagged') {
      await dbRun("INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", [main.id, campaignId, String(cp.npcId)]);
      await dbRun("INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", [other.id, campaignId, String(person.npcId)]);
    }
  }
  return { outcome: 'admitted', reasons: [], factId: main.id, superseded: main.superseded, counterpart: other, grounds, tier, audience, ...base, ...(secretRead ? { secretRead } : {}) };
}

/**
 * Settle every [LIFE_EVENT] of a reply, after the turn and off the player's wait. A
 * protected turn proposes none (the engine spoke its answer). Returns one outcome per
 * marker, with reasons; never any secret's or mask's words.
 */
export async function settleLifeEvents(campaignId, narrative, { fenced = false, ...opts } = {}) {
  const found = lifeEventsIn(narrative);
  if (!found.length) return [];
  if (fenced) return found.map(() => ({ outcome: 'refused', reasons: ['a protected turn'], factId: null }));
  const out = [];
  for (const [i, m] of found.entries()) {
    if (!m.ok) { out.push({ outcome: 'refused', reasons: ['unreadable marker'], factId: null }); continue; }
    if (i >= MAX_EVENTS) { out.push({ outcome: 'refused', reasons: ['too many on one reply'], factId: null }); continue; }
    out.push(await settleLifeEvent(campaignId, m.data, narrative, opts).catch((err) => ({ outcome: 'refused', reasons: [`check failed: ${err.message}`], factId: null })));
  }
  return out;
}

// ── History ────────────────────────────────────────────────────────────────

/** A question about how it was then: "Were you married when we met?" */
export const PAST_ASKED = /\b(?:was|were|did|had)\b[^?]*\b(?:when (?:we|i|you) (?:first )?met|back then|at the time|in those days|before (?:the|your|his|her|their) (?:wedding|marriage|move))\b/i;

/**
 * What was so of a person on a topic at the time asked about, beside what is so now.
 * "When we met" is the day they met; otherwise, before the latest change. Null when
 * nothing on that topic has changed (the current fact is true then too). The old fact
 * must be public; with `knownBy(factId)` (did whoever is asked ever know it), it may be
 * one told to them, and both then and now are what they know: per-knower-replacement
 * (Zach, 2026-12-20), "now" is the newest version they know, not the record's.
 */
export async function lifeHistory(campaignId, npcId, topic, { question = '', knownBy = null } = {}) {
  const rows = await dbAll(`SELECT id, text, topic, origin, provenance_json, superseded_by, audience FROM campaign_facts WHERE campaign_id = ? AND subject_kind = 'person'
    AND subject_id = ? AND kind = 'fact' AND basis = 'fact' AND text IS NOT NULL ORDER BY id`, [campaignId, npcId]);
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  const known = (r) => !knownBy || knownBy(Number(r.id));
  const chain = rows.filter((r) => r.superseded_by != null && byId.get(Number(r.superseded_by))?.topic === topic
    && (r.audience === 'public' || (knownBy && r.audience === 'flagged')) && known(r));
  // What is so now, to whoever is asked: the newest later version they know.
  const nowRow = (r) => {
    let x = r;
    const seen = new Set([Number(r.id)]);
    for (let n = byId.get(Number(r.superseded_by)); n && !seen.has(Number(n.id)); n = byId.get(Number(n.superseded_by))) {
      seen.add(Number(n.id));
      if (known(n)) x = n;
    }
    return x;
  };
  // Only a version they know to have changed is history to them.
  const changed = chain.filter((r) => nowRow(r) !== r);
  if (!changed.length) return null;
  let ref = null;
  if (/\bwhen (?:we|i|you) (?:first )?met\b/i.test(question)) {
    const met = (await readLedger(campaignId, { engine: true, types: ['person_met'] })).find((e) => Number(e.npc_id) === npcId);
    ref = met?.game_day == null ? null : Number(met.game_day);
  }
  let then;
  if (ref != null) {
    // The oldest record still true on that day: its change came after it.
    then = changed.find((r) => { const d = dayOf(byId.get(Number(r.superseded_by))); return d == null || d > ref; }) || null;
    if (!then) return null;
  } else {
    then = changed.at(-1);
  }
  // knowledge-scoping (Zach, 2026-12-20): told news is known only to who heard it, so
  // history answers only from what whoever is asked knows, then and now.
  const now = nowRow(then);
  return { then: then.text, now: now.text, key: `history:${then.id}>${now.id}` };
}

/** Every life event of a campaign, with what it superseded: diagnostics, never shown to the player. */
export async function lifeEvents(campaignId) {
  const rows = await dbAll("SELECT id, subject_id, subject_name, text, topic, provenance_json, superseded_by FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event' ORDER BY id", [campaignId]);
  const out = [];
  for (const r of rows) {
    const old = await dbAll('SELECT id, text FROM campaign_facts WHERE campaign_id = ? AND superseded_by = ? ORDER BY id', [campaignId, r.id]);
    out.push({ id: Number(r.id), subjectId: Number(r.subject_id), subject: r.subject_name, text: r.text, topic: r.topic, provenance: safeParse(r.provenance_json, null),
      supersededBy: r.superseded_by == null ? null : Number(r.superseded_by), superseded: old.map((o) => ({ id: Number(o.id), text: o.text })) });
  }
  return out;
}


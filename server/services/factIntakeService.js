/**
 * General fact intake (docs/pm/fact-intake-build, 2026-12-19).
 *
 * The theory, tested 2026-12-19 (docs/pm/reports/fact-intake-test-REPORT.md) and
 * built here:
 *   - a cheap model call, after the reply and never on the player's wait, PROPOSES
 *     what in one exchange is worth remembering (captureTurn);
 *   - the ENGINE decides what matters for the fences (admit): whose words it is, who
 *     heard it, and its basis. 'said' or 'did' (as the player told it) or
 *     'indicated' (a nod that answered a yes-or-no question). Never fact: nothing
 *     said in talk becomes world-truth, and only an engine record is fact.
 *   - a person's prompt gets what they heard, chosen by relevance to this moment
 *     with search words from the local model, whole records under the carry-over
 *     cap (carryFor). The old word rules still carry any turn nobody captured.
 *
 * Zach's gesture ruling (2026-12-19): a nod counts as an affirmative only when it
 * is meant as the answer and fits the person; it is recorded as indicated, never
 * as stated. A reply that does not answer the question never becomes a record.
 *
 * Known structured types keep their boxes: a promise or a debt the markers record
 * this turn is not stored again here.
 */
import crypto from 'node:crypto';
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { estimateTokens } from '../utils/contextManager.js';
import { voiceFor, kimiKeyPresent, ollamaUrl, modelFor, contextWindow } from './localModels.js';
import { kimiChat } from './moonshotProvider.js';
import { recordSpend, ceilingReached } from './voiceSpendService.js';
import { PC, PRIVATE_WORDS, MAX_CARRY_TOKENS, CARRY_OPEN, CARRY_CLOSE, heardLines, heardEarlier, fromBothEnds, factsOf } from './campaignKnowledgeService.js';

// ── Builder's numbers ──────────────────────────────────────────────────────
/** Share of a record's words its own line must hold. The test's 0.5, kept for the player. */
export const GROUND_SHARE = 0.5;
/** For a person's words: their quoted words, with the question they answer. Tightened after the test. */
export const QUOTE_SHARE = 0.6;
/** A gesture line seen this often before in the session is a stock gesture, not an answer. */
export const STOCK_REPEATS = 2;
/** Records one turn may give. */
export const MAX_PER_TURN = 8;
/** How long the player's turn may wait for search words, at most, once they are needed. */
// Off by default (0): measured live, the local model's search words cost the player
// 0.5 to 1.5 s on the turns that need them, and the brief allows none. A positive
// value turns them on, waited for at most that long.
export const SEARCH_WAIT_MS = Number(process.env.FACT_SEARCH_WAIT_MS ?? 0);
/** How long a search-word call may run at all (a cold local model keeps loading after we stop waiting). */
const SEARCH_TIMEOUT_MS = 30000;

// ── Words ─────────────────────────────────────────────────────────────────
const STOP = new Set(`the and but for not you your yours are was were has had have him his her hers she they them their there then than
this that these those with from into onto what when where which who whom whose why how all any can could would should will shall
just very too also about over again some more most such only own same each other its it's i'm i've i'll i'd youre dont didnt does did
done doing being been get got let say said says tell told ask asked one ever still back now well yes player`.split(/\s+/));

const stem = (w) => {
  let s = w.replace(/['’]s$/, '');
  for (const end of ['ing', 'ed', 'es', 's']) {
    if (s.length - end.length >= 3 && s.endsWith(end)) { s = s.slice(0, -end.length); break; }
  }
  return s;
};

// Irregular verbs, so "where did I swear" meets "the player swore" (second live run:
// the one ask it missed). Each maps to the stem of its plain form.
const IRREGULAR = Object.fromEntries(Object.entries({
  swear: 'swore sworn', give: 'gave given', hide: 'hid hidden', leave: 'left', lose: 'lost', keep: 'kept', buy: 'bought', bring: 'brought',
  take: 'took taken', run: 'ran', ride: 'rode ridden', fall: 'fell fallen', break: 'broke broken', steal: 'stole stolen', bury: 'buried buries',
  write: 'wrote written', meet: 'met', fight: 'fought', find: 'found', sell: 'sold', send: 'sent', spend: 'spent', bite: 'bit bitten', drown: 'drowned',
  fly: 'flew flown', grow: 'grew grown', know: 'knew known', throw: 'threw thrown', wear: 'wore worn', win: 'won', hang: 'hung', dig: 'dug', sink: 'sank sunk',
  marry: 'married', carry: 'carried', die: 'died dead', born: 'bore borne', teach: 'taught', catch: 'caught', feel: 'felt', hold: 'held', lead: 'led',
}).flatMap(([plain, forms]) => forms.split(' ').map((f) => [f, plain])));

/** Content words of a text, stemmed, three letters or more. `drop`: words to leave out. */
export function words(text, drop = new Set()) {
  const list = String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[a-z][a-z'’]{2,}/g) || [];
  return new Set(list.filter((w) => !STOP.has(w)).map((w) => IRREGULAR[w] || stem(w)).filter((w) => w.length >= 3 && !drop.has(w)));
}

/** Names and numbers in a text: capitalised words not starting a sentence or a quote, and digits. */
function namesAndNumbers(text) {
  const out = new Set();
  const s = String(text || '');
  for (const m of s.matchAll(/(?<![.!?]\s|^|["“]\s?)\b([A-Z][a-z]{2,})\b/g)) out.add(m[1].toLowerCase());
  for (const m of s.matchAll(/\b\d+\b/g)) out.add(m[0]);
  return out;
}

const clean = (text) => String(text ?? '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim();
const hashOf = (text) => crypto.createHash('sha256').update(String(text ?? '')).digest('hex').slice(0, 16);
const sameText = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ── Reading an exchange ────────────────────────────────────────────────────

/** What is spoken in a reply: the words inside quotation marks. */
export function quotesOf(reply) {
  return [...String(reply || '').matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1].trim()).filter(Boolean);
}

const sentencesOf = (text) => String(text || '').split(/(?<=[.!?…]["”']?)\s+/).map((s) => s.trim()).filter(Boolean);

const AUX = /^(?:is|are|was|were|do|does|did|have|has|had|can|could|will|would|should|shall|may|might|must|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|don['’]t|doesn['’]t|didn['’]t|haven['’]t|hasn['’]t|won['’]t|wouldn['’]t|can['’]t|couldn['’]t)\b/i;

/** The yes-or-no questions the player asked: what is quoted, else the whole line. */
export function yesNoQuestions(player) {
  const quoted = quotesOf(player);
  const from = quoted.length ? quoted : [String(player || '')];
  return from.flatMap(sentencesOf)
    .map((s) => s.replace(/^["“'\s]+|["”'\s]+$/g, '').replace(/^I (?:ask|say to|whisper to) [^:,]{1,40}[:,]\s*/i, ''))
    .filter((s) => /\?$/.test(s) && AUX.test(s));
}

const NOD = /\bnod(?:s|ded|ding)?\b/i;
const SHAKE = /\b(?:shak(?:es|ing)|shook)\s+(?:his|her|their|its)\s+head\b/i;

/** The answering gesture in a reply: { answer: 'yes'|'no', sentence } , 'both', or null. */
export function gestureIn(reply) {
  const plain = String(reply || '').replace(/["“][^"”]*["”]/g, ' ');
  const yes = sentencesOf(plain).find((s) => NOD.test(s));
  const no = sentencesOf(plain).find((s) => SHAKE.test(s));
  if (yes && no) return 'both';
  if (yes) return { answer: 'yes', sentence: yes };
  if (no) return { answer: 'no', sentence: no };
  return null;
}

// A question that asks for a kind of answer, and what such an answer holds. Used
// only when a person's record borrows the question's own words: a reply about the
// soup to "what time do you close?" gives no time, and is no answer.
const NUMBER = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|dozen|score|half|few|several|handful|none|no one|nobody|nothing|many|lots?|plenty';
const ANSWER_KINDS = [
  { asks: /\bwhat time\b|\bwhen (?:do|does|will|did) (?:you|they|we|it|he|she) (?:close|open|shut|start|finish|leave|sail|ride)\b|\bhow soon\b/i,
    holds: new RegExp(`\\d|\\b(?:${NUMBER}|noon|midday|midnight|dawn|dusk|sunrise|sunset|sundown|morning|evening|night|bells?|hours?|o['’]clock|late|early|first light|last light|never|always)\\b`, 'i') },
  { asks: /\bhow (?:many|much|old|far|long)\b/i,
    holds: new RegExp(`\\d|\\b(?:${NUMBER}|miles?|leagues?|days?|weeks?|months?|years?|coins?|gold|silver|copper)\\b`, 'i') },
  { asks: /\bwhere\b/i,
    holds: /\b(?:in|at|under|beneath|behind|near|by|beside|inside|past|beyond|across|over|north|south|east|west|up|down|here|there|home|away)\b|(?<![.!?]\s|^)\b[A-Z][a-z]{2,}/ },
];

/** Does a reply's spoken part hold the kind of answer the player's question asks for? */
function answersKind(player, quotes) {
  const asked = (quotesOf(player).join(' ') || String(player || '')).split(/(?<=[.!?])\s+/).filter((s) => /\?/.test(s)).join(' ');
  const kind = ANSWER_KINDS.find((k) => k.asks.test(asked));
  return !kind || kind.holds.test(quotes);
}

// ── Capture (the model's half) ─────────────────────────────────────────────

export const CAPTURE_RULES = `You read one exchange from a tabletop role-playing game and list what in it is worth remembering later.
P is the player's line: in P, I / me / my mean the player character. R is the Dungeon Master's reply: in R, only words inside quotation marks are spoken aloud; everything else is narration.
List a fact when:
- P tells something that could matter later: a name, a family tie, a gift given or received, where something is hidden or kept, a fear, a debt, a place, a past event. Write "the player" for I / me / my. kind "said" if the player says it, "did" if the player tells something they did.
- someone listed under "May speak" says it aloud in R, inside quotation marks: kind "said". Write it as what they said ("Odile Marchbank says the bridge was burned"), never as a settled truth, using only their quoted words and, if they answer P's question, that question.
- someone listed under "May speak" answers a yes-or-no question that P asked them with only a nod or a shake of the head, when that gesture is plainly meant as the answer AND fits how that person is described: kind "indicated", with "question" (P's question, word for word), "answer" ("yes" or "no") and "fits": true.
Never list:
- anything only the narration tells: what someone does, serves or looks like, the room, an expression;
- a nod or gesture that only acknowledges, listens, greets or goes on working, that answers no yes-or-no question, or that the person's description makes unreliable;
- anything from a reply that does not answer what P asked (asked the closing time, answered about the soup): nothing from it at all;
- questions, jokes, teasing, toasts, greetings and small talk, what somebody eats, drinks or likes the taste of, passing actions (sitting, drinking, looking around, walking somewhere);
- a person only repeating what the player already told them, saying they do not know something, or turning down something offered;
- forms of address: the name or title someone is called by in a line ("…, Corrin Vale") is never part of a fact, and calling someone by a name is not a fact;
- anything neither line says. Do not add, guess or explain. Keep names, numbers and places exactly as written.
For each fact give "from" ("P" or "R"), "speaker" (for R: the name exactly as under May speak), "kind", "fact" (one plain sentence), "keys" (6 to 12 lowercase words someone might use later to ask about it without its exact words: what kind of thing it is, broader words, synonyms, nicknames), and "private": true only if the line says it was whispered, said aside or kept from others' hearing.

Five kinds of thing go in "kept" instead of "facts", and nothing else does:
- "promise": somebody gives their word to do something, or an oath or a bargain is struck ("I'll see your sister safe", splitting what is found three ways);
- "plan": what they have settled to do, that could be acted on (somewhere, somebody or some time in it: "tomorrow at midnight we go in by the docks"). Not an idea, a wish or what somebody is doing now;
- "secret_shared": somebody tells something about themselves or others that they say, or plainly mean, is not to go further;
- "backstory": a piece of the speaker's own past or true self, told to somebody (a real name, why they left home);
- "opinion": what the speaker thinks of a particular person, named. Give "about" (whom) and "leaning": "for", "against" or "mixed".
Each has "type" (one of the five) and the same "from", "speaker", "fact" and "private" as above. The same rules hold: only what the line says, a joke or a boast is none of these, and most talk has none.
Reply with JSON only, no prose: {"facts":[...],"kept":[...]}. If nothing is worth keeping: {"facts":[],"kept":[]}.`;

/**
 * The exchange as the capture call sees it. `people`: [{ name, about? }] present;
 * `speakers`: the names who may speak, with how each is described.
 */
export function exchangeText({ player, reply, people = [], addressed = [], speakers = [] }) {
  return [
    `Present: the player${people.length ? `, ${people.map((p) => p.name).join(', ')}` : ''}.`,
    `The player is speaking to: ${addressed.join(' and ') || 'nobody in particular'}.`,
    `May speak: ${speakers.length ? speakers.map((s) => `${s.name}${s.about ? ` (${s.about})` : ''}`).join('; ') : 'anyone present'}.`,
    `P: ${clean(player)}`,
    `R: ${String(reply || '').replace(/\[[^\]]*(?:\]|$)/g, ' ').replace(/\s+/g, ' ').trim()}`,
  ].join('\n');
}

/** The model's reply as proposals. Anything unreadable is no proposals. */
export function parseCapture(text) {
  const s = String(text || '');
  const at = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (at < 0 || end < at) return { proposals: [], unreadable: true };
  try {
    const obj = JSON.parse(s.slice(at, end + 1));
    const list = Array.isArray(obj?.facts) ? obj.facts : [];
    return {
      proposals: list.filter((f) => f && typeof f.fact === 'string' && f.fact.trim()).map((f) => ({
        from: f.from === 'R' || f.from === 'N' ? 'R' : 'P',
        speaker: typeof f.speaker === 'string' ? f.speaker.trim() : '',
        kind: ['said', 'did', 'indicated'].includes(f.kind) ? f.kind : 'said',
        fact: f.fact.trim().slice(0, 400),
        keys: (Array.isArray(f.keys) ? f.keys : []).map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 14),
        private: f.private === true,
        question: typeof f.question === 'string' ? f.question.trim().slice(0, 300) : '',
        answer: f.answer === 'no' ? 'no' : f.answer === 'yes' ? 'yes' : null,
        fits: f.fits === true,
      })),
      unreadable: false,
    };
  } catch {
    return { proposals: [], unreadable: true };
  }
}

// ── Admit (the engine's half) ──────────────────────────────────────────────

function grounding(fact, line, drop) {
  const fw = words(fact, drop);
  const lw = words(line);
  const hit = [...fw].filter((w) => lw.has(w)).length;
  const lineLow = String(line).toLowerCase();
  const strays = [...namesAndNumbers(fact)].filter((n) => !drop.has(n) && !lineLow.includes(n));
  return { share: fw.size ? hit / fw.size : 0, strays, size: fw.size };
}

/** Do two texts say the same thing, each holding most of the other's words? */
export function mutual(a, b) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  const both = [...x].filter((w) => y.has(w)).length;
  return both / x.size >= 0.6 && both / y.size >= 0.6;
}

const gestureKey = (sentence, names) => sameText(names.reduce((t, n) => t.replace(new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), 'x'), String(sentence || '')))
  .replace(/\b(?:she|he|they|her|his|their)\b/g, 'x');

/**
 * Turn proposals into records. `ex`:
 *   player    the player's line           reply    the reply, markers stripped
 *   people    [{ npcId, name, nickname }] present (the chapter's people here, and the company)
 *   voices    npc ids the player spoke to  fenced   the engine stated this reply's answer itself
 *   boxes     words of promises and debts the markers recorded this turn
 *   history   earlier replies of this session (for stock gestures)
 * Returns { records, refused: [{ why, from, kind }] }. Nothing here calls a model.
 */
export function admit(ex, proposals) {
  const people = ex.people || [];
  const voices = ex.voices || [];
  const names = people.flatMap((p) => [p.name, ...String(p.name).split(/\s+/), p.nickname]).filter(Boolean);
  const drop = new Set(['player', ...names.map((n) => n.toLowerCase())]);
  const player = String(ex.player || '');
  const reply = String(ex.reply || '');
  const quotes = quotesOf(reply).join(' ');
  const everyone = [PC, ...people.map((p) => p.npcId)];
  const records = [];
  const refused = [];
  const no = (p, why) => refused.push({ why, from: p.from, kind: p.kind });
  const whoIs = (said) => {
    const s = String(said || '').toLowerCase().trim();
    if (!s) return voices.length === 1 ? people.find((p) => p.npcId === voices[0]) || null : null;
    return people.find((p) => p.name.toLowerCase() === s)
      || people.find((p) => [p.name.split(/\s+/)[0], p.nickname].filter(Boolean).some((n) => n.toLowerCase() === s || s.split(/\s+/).includes(n.toLowerCase())))
      || null;
  };
  const pRule = PRIVATE_WORDS.test(player);
  const rRule = PRIVATE_WORDS.test(reply);

  for (const p of proposals) {
    if (records.length >= MAX_PER_TURN) { no(p, 'over the turn limit'); continue; }
    if ((ex.boxes || []).some((b) => mutual(p.fact, b))) { no(p, 'kept in its own box'); continue; }

    if (p.from === 'P') {
      if (!player.trim() || player.trim().startsWith('[')) { no(p, 'no player line'); continue; }
      if (p.kind === 'indicated') { no(p, 'the player says, never indicates'); continue; }
      const g = grounding(p.fact, player, drop);
      if (g.strays.length) { no(p, 'not in the line'); continue; }
      if (g.share < GROUND_SHARE) { no(p, 'ungrounded'); continue; }
      const priv = !!(pRule || p.private);
      records.push({
        source: 'player', speakerNpcId: null, speakerName: 'the player', basis: p.kind === 'did' ? 'did' : 'said',
        text: clean(p.fact), keys: p.keys, hearers: priv ? [PC, ...voices] : everyone, private: priv, privateBy: pRule ? 'rule' : (p.private ? 'model' : null),
      });
      continue;
    }

    // From the reply: somebody here, by the engine's reading, never the model's alone.
    const who = whoIs(p.speaker);
    if (!who) { no(p, 'speaker not here'); continue; }
    if (ex.fenced) { no(p, 'the engine stated it'); continue; }

    if (p.kind === 'indicated') {
      if (!voices.includes(who.npcId)) { no(p, 'not asked'); continue; }
      const asked = yesNoQuestions(player);
      if (!asked.length) { no(p, 'no yes-or-no question'); continue; }
      // A gesture with words is the words' to answer ("shakes her head: 'I couldn't tell
      // you'" is not a no). Found in the first live run of this build.
      if (quotes) { no(p, 'the spoken words answer'); continue; }
      const gesture = gestureIn(reply);
      if (!gesture) { no(p, 'no answering gesture'); continue; }
      if (gesture === 'both') { no(p, 'mixed gesture'); continue; }
      if (p.answer && p.answer !== gesture.answer) { no(p, 'gesture misread'); continue; }
      if (!p.fits) { no(p, 'gesture does not fit the person'); continue; }
      const key = gestureKey(gesture.sentence, names);
      if ((ex.history || []).filter((h) => sentencesOf(String(h).replace(/["“][^"”]*["”]/g, ' ')).some((s) => gestureKey(s, names) === key)).length >= STOCK_REPEATS) { no(p, 'stock gesture'); continue; }
      const scored = asked.map((q) => ({ q, hit: [...words(q, drop)].filter((w) => words(`${p.question} ${p.fact}`, drop).has(w)).length }));
      const best = scored.sort((a, b) => b.hit - a.hit)[0];
      if (asked.length > 1 && !best.hit) { no(p, 'which question'); continue; }
      records.push({
        source: 'person', speakerNpcId: who.npcId, speakerName: who.name, basis: 'indicated',
        text: `Asked “${clean(best.q).replace(/[“”"]/g, '\'')}”, ${who.name} ${gesture.answer === 'yes' ? 'nodded: yes' : 'shook their head: no'}.`,
        keys: p.keys, hearers: pRule || p.private ? [PC, ...voices] : everyone, private: !!(pRule || p.private), privateBy: pRule ? 'rule' : (p.private ? 'model' : null),
      });
      continue;
    }

    if (p.kind === 'did') { no(p, 'only the player tells what they did'); continue; }
    if (/\b(?:addresses|calls|called|refers to) (?:the player|you)\b/i.test(p.fact)) { no(p, 'a form of address'); continue; }
    if (!quotes) { no(p, 'narration only'); continue; }
    const fw = words(p.fact, drop);
    const qw = words(quotes);
    const pw = words(player);
    const inQuotes = [...fw].filter((w) => qw.has(w));
    const borrowed = [...fw].filter((w) => !qw.has(w) && pw.has(w));
    if (!fw.size || !inQuotes.length) { no(p, 'nothing spoken'); continue; }
    const lineLow = `${quotes} ${player}`.toLowerCase();
    if ([...namesAndNumbers(p.fact)].some((n) => !drop.has(n) && !lineLow.includes(n))) { no(p, 'not in the line'); continue; }
    if ((inQuotes.length + borrowed.length) / fw.size < QUOTE_SHARE) { no(p, 'ungrounded'); continue; }
    // A word only the narration holds is not the person's (second live run: a joke about the
    // player's pack, beside "nods toward the cellar hatch", became "the pack is down in the cellar").
    const narration = words(reply.replace(/["“][^"”]*["”]/g, ' '));
    if ([...fw].some((w) => !qw.has(w) && !pw.has(w) && narration.has(w))) { no(p, 'from the narration'); continue; }
    if (borrowed.length && !answersKind(player, quotes)) { no(p, 'does not answer what was asked'); continue; }
    const priv = !!(rRule || pRule || p.private);
    records.push({
      source: 'person', speakerNpcId: who.npcId, speakerName: who.name, basis: 'said',
      text: clean(p.fact), keys: p.keys, hearers: priv ? [...new Set([PC, ...voices, who.npcId])] : everyone, private: priv,
      privateBy: rRule || pRule ? 'rule' : (p.private ? 'model' : null),
    });
  }
  return { records, refused };
}

// ── Storing ────────────────────────────────────────────────────────────────

const parseRow = (r) => ({
  id: Number(r.id), campaignId: Number(r.campaign_id), sessionId: Number(r.session_id), turnIndex: Number(r.turn_index), lineHash: r.line_hash,
  source: r.source, speakerNpcId: r.speaker_npc_id === null ? null : Number(r.speaker_npc_id), speakerName: r.speaker_name, basis: r.basis,
  text: r.text, keys: safeParse(r.keys_json, []), hearers: safeParse(r.hearers_json, []).map((h) => (h === PC ? PC : Number(h))),
  private: !!r.private, privateBy: r.private_by, gameDay: r.game_day === null ? null : Number(r.game_day),
});

/** Store admitted records. One the campaign already holds in the same words, from the same mouth, is not stored again. */
export async function storeRecords(campaignId, sessionId, turnIndex, line, records, gameDay = null) {
  const have = await dbAll('SELECT speaker_name, text FROM heard_facts WHERE campaign_id = ?', [campaignId]);
  const mine = (who) => have.filter((h) => h.speaker_name === who).map((h) => h.text);
  const seen = new Set(have.map((h) => `${h.speaker_name}|${sameText(h.text)}`));
  let stored = 0;
  for (const r of records) {
    const key = `${r.speakerName}|${sameText(r.text)}`;
    // The same words from the same mouth, or nearly: a person saying it again is not news.
    if (seen.has(key) || (r.source === 'person' && mine(r.speakerName).some((t) => mutual(t, r.text)))) continue;
    seen.add(key);
    have.push({ speaker_name: r.speakerName, text: r.text });
    await dbRun(`INSERT INTO heard_facts (campaign_id, session_id, turn_index, line_hash, source, speaker_npc_id, speaker_name, basis, text, keys_json, hearers_json, private, private_by, game_day)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [campaignId, sessionId, turnIndex, hashOf(line), r.source, r.speakerNpcId, r.speakerName, r.basis, r.text,
      JSON.stringify(r.keys || []), JSON.stringify(r.hearers.map(String)), r.private ? 1 : 0, r.privateBy, gameDay]);
    stored++;
  }
  return stored;
}

/** Every record of a campaign that all these may have heard (the player alone when nobody is speaking). */
export async function recordsHeardBy(campaignId, voices = []) {
  const who = voices.length ? voices : [PC];
  return (await dbAll('SELECT * FROM heard_facts WHERE campaign_id = ? ORDER BY id', [campaignId])).map(parseRow)
    .filter((r) => who.every((v) => r.hearers.includes(v)));
}

/**
 * Lines of a session that are private, by message index, with who may hear them:
 * the player's line a record was taken from privately, and the reply after it.
 * For heardBy, so the recent talk keeps a whisper as the carry-over does.
 */
export async function privateLines(sessionId) {
  const rows = await dbAll('SELECT turn_index, hearers_json FROM heard_facts WHERE session_id = ? AND private = 1', [sessionId]);
  const out = new Map();
  for (const r of rows) {
    const hearers = safeParse(r.hearers_json, []).map((h) => (h === PC ? PC : Number(h)));
    for (const i of [Number(r.turn_index), Number(r.turn_index) + 1]) {
      const was = out.get(i);
      out.set(i, was ? was.filter((h) => hearers.includes(h)) : hearers);
    }
  }
  return out;
}

// ── Capturing one turn (after the reply; never on the player's wait) ───────

/** Can the intake capture now? Only with the main voice live: the offline voice keeps the old word rules. */
export async function canCapture() {
  return voiceFor('dm') === 'kimi' && kimiKeyPresent() && !(await ceilingReached());
}

async function aboutOf(npcIds) {
  if (!npcIds.length) return new Map();
  const rows = await dbAll(`SELECT id, occupation, personality_trait_1, personality_trait_2, mannerism, voice FROM npcs WHERE id IN (${npcIds.map(() => '?').join(', ')})`, npcIds);
  return new Map(rows.map((r) => [Number(r.id), [r.occupation, r.personality_trait_1, r.personality_trait_2, r.mannerism, r.voice].filter(Boolean).map(clean).join('; ').slice(0, 240)]));
}

/** Words of the promises and debts the markers recorded since `fromEventId`. */
async function boxesSince(campaignId, fromEventId) {
  if (fromEventId == null) return [];
  const rows = await dbAll("SELECT type, subject_name, detail_json FROM campaign_events WHERE campaign_id = ? AND id > ? AND type IN ('promise_made', 'debt_incurred')", [campaignId, fromEventId]);
  return rows.map((r) => { const d = safeParse(r.detail_json, {}); return clean(d.words || `${d.kind || ''} ${r.subject_name || ''}`); }).filter(Boolean);
}

/** The newest campaign event id: a turn's boxes are those written after it. */
export async function lastEventId(campaignId) {
  return Number((await dbGet('SELECT COALESCE(MAX(id), 0) AS m FROM campaign_events WHERE campaign_id = ?', [campaignId]))?.m ?? 0);
}

/**
 * Capture one turn. Called after the turn is saved, and not awaited by the route.
 * `messages`: the stored history; `turnIndex`: the player's line in it. Returns
 * { status, proposed, admitted, stored, refused, costUsd, latencyMs }.
 * `ask` replaces the model call (tests).
 */
export async function captureTurn({ campaignId, sessionId, messages, turnIndex, action, reply, scene, fenced = false, eventsFrom = null, ask = null }) {
  const nothing = (status) => ({ status, proposed: 0, admitted: 0, stored: 0, refused: [], costUsd: 0, latencyMs: 0 });
  const line = messages?.[turnIndex];
  if (!scene?.here || !line || line.role !== 'user') return nothing('no_turn');
  const player = String(action || '');
  if (!player.trim() || player.trim().startsWith('[') || /^[\d\s,+and]+$/i.test(player)) return nothing('nothing_said');
  if (!ask && !(await canCapture())) return nothing('offline');

  // A turn that tells what not everybody knows is the engine's to keep (as forRecords).
  const secretIds = new Set((await factsOf(campaignId)).filter((f) => f.kind === 'secret').map((f) => f.id));
  if (messages.slice(turnIndex).some((m) => (m?.k?.s || []).some((id) => secretIds.has(id)))) {
    await dbRun('INSERT OR IGNORE INTO heard_intake (campaign_id, session_id, turn_index, status) VALUES (?, ?, ?, ?)', [campaignId, sessionId, turnIndex, 'kept']);
    return nothing('kept');
  }

  const people = [...scene.here.people, ...scene.here.company];
  const voices = scene.voices || [];
  // Companions who took their own turn spoke as well (companionFloorService).
  const spoke = [...new Set([...voices, ...(scene.floor || []).map((p) => p.npcId)])];
  const about = await aboutOf(spoke);
  const speakers = people.filter((p) => spoke.includes(p.npcId)).map((p) => ({ name: p.name, about: about.get(p.npcId) || '' }));
  const content = exchangeText({ player, reply, people, addressed: people.filter((p) => voices.includes(p.npcId)).map((p) => p.name), speakers });
  const t0 = Date.now();
  let text = '';
  let costUsd = 0;
  try {
    if (ask) text = await ask({ systemPrompt: CAPTURE_RULES, content });
    else {
      const r = await kimiChat({ systemPrompt: CAPTURE_RULES, messages: [{ role: 'user', content }], maxTokens: 1200, effort: 'low' });
      costUsd = r.costUsd;
      await recordSpend({ sessionId, role: 'dm', purpose: 'fact_capture', effort: r.effort, usage: r.usage, costUsd: r.costUsd, latencyMs: r.latencyMs, outcome: 'ok' });
      text = r.text;
    }
  } catch (err) {
    console.warn(`[intake] capture failed for session ${sessionId} turn ${turnIndex}: ${err.message}`);
    await dbRun('INSERT OR IGNORE INTO heard_intake (campaign_id, session_id, turn_index, status, latency_ms) VALUES (?, ?, ?, ?, ?)', [campaignId, sessionId, turnIndex, 'failed', Date.now() - t0]);
    return { ...nothing('failed'), latencyMs: Date.now() - t0 };
  }
  const latencyMs = Date.now() - t0;
  const { proposals: offered, unreadable } = parseCapture(text);
  // roleplaying-systems-review: a promise, a plan, a confidence, a past, an opinion: each kept
  // once, as its own kind (conversationLogService), and not again among what was heard.
  const { parseKept, keepTalk } = await import('./conversationLogService.js');
  const talk = parseKept(text);
  const proposals = offered.filter((p) => !talk.some((k) => mutual(k.fact, p.fact)));
  const history = messages.slice(0, turnIndex).filter((m) => m?.role === 'assistant').map((m) => m.content);
  const boxes = await boxesSince(campaignId, eventsFrom);
  const { records, refused } = admit({ player, reply, people, voices, fenced, boxes, history }, proposals);
  const day = (await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [campaignId]).catch(() => null))?.current_day ?? null;
  const stored = await storeRecords(campaignId, sessionId, turnIndex, line.content, records, day);
  const keptNow = await keepTalk({ campaignId, sessionId, turnIndex, day, kept: talk, admitOne: (p) => admit({ player, reply, people, voices, fenced, boxes, history }, [p]).records[0] || null, voices, people })
    .catch((e) => { console.error('[talk] what was said was not written down:', e.message); return 0; });
  const status = unreadable ? 'unreadable' : 'ok';
  await dbRun(`INSERT OR REPLACE INTO heard_intake (campaign_id, session_id, turn_index, status, proposed, admitted, refused_json, cost_usd, latency_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [campaignId, sessionId, turnIndex, status, proposals.length, stored, JSON.stringify(refused.map((r) => r.why)), costUsd, latencyMs]);
  return { status, proposed: proposals.length, admitted: records.length, stored, refused, kept: keptNow, costUsd, latencyMs };
}

// ── Search words (the local model, started when the turn arrives) ──────────

export const SEARCH_RULES = 'You help find notes. Given what a player just said in a role-playing game, list 8 to 15 lowercase single search words that notes about what they are asking about or referring to would contain: the kind of thing, broader words, synonyms, likely names of the thing. Reply with JSON only: {"words":[...]}';

/** Ask the local model for search words. Resolves to [] on any failure; never throws. */
export async function localSearchWords(action, { timeoutMs = SEARCH_TIMEOUT_MS } = {}) {
  const controller = new globalThis.AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(`${ollamaUrl()}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
      body: JSON.stringify({
        model: modelFor('extraction'), stream: false, think: false, keep_alive: '30m',
        format: { type: 'object', properties: { words: { type: 'array', items: { type: 'string' } } }, required: ['words'] },
        // The same window as every other call to this model, so it is never reloaded for this one.
        options: { num_ctx: contextWindow(), temperature: 0, num_predict: 160 },
        messages: [{ role: 'system', content: SEARCH_RULES }, { role: 'user', content: clean(action).slice(0, 600) }],
      }),
    });
    if (!r.ok) return [];
    const text = await r.text();
    // One JSON object, or NDJSON lines (the test stub's shape).
    const content = text.split('\n').map((l) => { try { return JSON.parse(l)?.message?.content || ''; } catch { return ''; } }).join('');
    const list = safeParse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1), {})?.words;
    return Array.isArray(list) ? list.map((w) => String(w).toLowerCase().trim()).filter((w) => /^[a-z][a-z' -]{1,30}$/.test(w)).slice(0, 20) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Start search words for this turn, when there is anything they could search: a
 * speaker, and records they heard. Returns a handle or null. `ask` replaces the call.
 */
export async function startSearch(campaignId, action, voices, { ask = localSearchWords, waitMs = SEARCH_WAIT_MS } = {}) {
  if (!(waitMs > 0)) return null;
  if (!voices?.length || !String(action || '').trim() || /^[\d\s,+and]+$/i.test(action) || String(action).trim().startsWith('[')) return null;
  const any = await dbGet('SELECT 1 AS ok FROM heard_facts WHERE campaign_id = ? LIMIT 1', [campaignId]);
  if (!any) return null;
  const t0 = Date.now();
  const handle = { t0, done: false, words: [], ms: null, waitMs };
  handle.promise = Promise.resolve(ask(action)).then((w) => { handle.done = true; handle.words = w || []; handle.ms = Date.now() - t0; return handle.words; }).catch(() => { handle.done = true; handle.ms = Date.now() - t0; return []; });
  return handle;
}

/** Wait for search words, at most `waitMs`. Returns { words, waitedMs, ms, ready }. */
async function searchResult(handle, waitMs = SEARCH_WAIT_MS) {
  if (!handle) return { words: [], waitedMs: 0, ms: null, ready: false };
  const t = Date.now();
  if (!handle.done) await Promise.race([handle.promise, new Promise((r) => setTimeout(r, waitMs))]);
  return { words: handle.done ? handle.words : [], waitedMs: Date.now() - t, ms: handle.ms, ready: handle.done };
}

// ── What a prompt carries ──────────────────────────────────────────────────

export const CARRY_RULES = 'Each line is someone\'s word, not proof: a claim stays a claim, and a nod is only a nod. Where the chapter record or the recorded past disagrees, the record is right. Who "he", "she", "the old man" or "it" means is as the talk shows. Draw on them as somebody who remembers would; do not recite them.';

/** One record as a prompt line: whose word it is, always. */
/** Said in private: kept out of company (first live run: a whispered name was used aloud in front of others). */
export const PRIVATE_RULE = 'A line marked private was said only to whoever it names: with anybody else in earshot they keep it to themselves, and never call anybody by a name told in private.';

export function render(r, nameOf = () => null) {
  const to = r.private ? r.hearers.filter((h) => h !== PC && h !== r.speakerNpcId).map(nameOf).filter(Boolean) : [];
  if (r.private && r.source === 'player') return `- Said by the player, privately to ${to.join(' and ') || 'them'}: ${r.text}`;
  if (r.private) return `- Said by ${r.speakerName}, privately to the player, not confirmed: ${r.text}`;
  if (r.basis === 'did') return `- Done by the player, as they told it: ${r.text}`;
  if (r.source === 'player') return `- Said by the player: ${r.text}`;
  if (r.basis === 'indicated') return `- Indicated by ${r.speakerName}, not said aloud: ${r.text}`;
  return `- Said by ${r.speakerName}, not confirmed: ${r.text}`;
}

/**
 * What these voices heard that the prompt does not hold, chosen by relevance to
 * this moment. Captured records from the whole campaign (the current session's
 * only when their line is outside the history sent), and the old word rules for
 * any line of this session nobody captured. Whole records within `budget`; what
 * did not fit is counted for diagnostics only. Search words are waited for only
 * when there is more than fits.
 *
 * Returns { block, carried, omitted, tokens, captured, legacy, search }.
 */
export async function carryFor({ campaignId, sessionId, messages, sent = [], voices, people = [], names = '', action = '', search = null, budget = MAX_CARRY_TOKENS }) {
  const none = { block: '', carried: 0, omitted: 0, tokens: 0, captured: 0, legacy: 0, search: null };
  if (!voices?.length) return none;
  const held = new Set(sent);
  const nameOf = (id) => people.find((p) => p.npcId === id)?.name || null;
  const othersHere = people.some((p) => !voices.includes(p.npcId));
  const asideAt = await privateLines(sessionId);
  const privateRecent = sent.some((m) => m?.k?.x) || (Array.isArray(messages) ? messages : []).some((m, i) => held.has(m) && asideAt.has(i));
  const list = Array.isArray(messages) ? messages : [];
  const captured = new Set((await dbAll("SELECT turn_index FROM heard_intake WHERE session_id = ? AND status = 'ok'", [sessionId])).map((r) => Number(r.turn_index)));

  const pool = [];
  for (const r of await recordsHeardBy(campaignId, voices)) {
    if (r.sessionId === Number(sessionId)) {
      const m = list[r.turnIndex];
      if (!m || held.has(m) || hashOf(m.content) !== r.lineHash) continue;
    }
    pool.push({ at: r.sessionId === Number(sessionId) ? r.turnIndex : -1e6 + r.id, line: render(r, nameOf), private: r.private, rank: r.source === 'player' ? 3 : 2, words: words(`${r.text} ${r.keys.join(' ')}`), captured: true });
  }
  // A turn nobody captured is carried as before, by the word rules: its player line and the reply after it.
  const skip = new Set();
  let lastUser = -1;
  list.forEach((m, i) => {
    if (m?.role === 'user') lastUser = i;
    if (captured.has(m?.role === 'user' ? i : lastUser)) skip.add(i);
  });
  // Nothing captured to choose among (the offline voice, or a session from before the
  // intake): the old carry-over, exactly as it was.
  if (!pool.length) {
    const old = heardEarlier(list, voices, { sent, action, people, names, budget });
    if (othersHere && privateRecent && !old.block) return { ...none, block: [CARRY_OPEN, PRIVATE_RULE, CARRY_CLOSE].join('\n') };
    return { ...none, ...old, legacy: old.carried, block: old.block && othersHere && privateRecent ? old.block.replace(CARRY_CLOSE, `${PRIVATE_RULE}\n${CARRY_CLOSE}`) : old.block };
  }
  for (const r of heardLines(list, voices, { sent, people, skip })) {
    pool.push({ at: r.at, line: r.line, rank: r.rank, words: words(r.line.slice(r.line.indexOf(':') + 1)), captured: false });
  }

  const rulesCost = estimateTokens(CARRY_RULES) + 12;
  const total = rulesCost + pool.reduce((a, r) => a + estimateTokens(r.line) + 1, 0);
  // Search words only matter when there is a choice to make.
  const found = total > budget ? await searchResult(search, search?.waitMs ?? SEARCH_WAIT_MS) : { words: [], waitedMs: 0, ms: search?.ms ?? null, ready: !!search?.done, skipped: true };
  const drop = new Set(people.flatMap((p) => [p.name, ...String(p.name).split(/\s+/), p.nickname]).filter(Boolean).map((n) => n.toLowerCase()));
  const asked = words(`${action} ${found.words.join(' ')}`, drop);
  const tiers = new Map();
  for (const r of pool.sort((a, b) => a.at - b.at)) {
    const overlap = [...asked].filter((w) => r.words.has(w)).length;
    const key = overlap * 10 + r.rank;
    tiers.set(key, [...(tiers.get(key) || []), r]);
  }
  let used = rulesCost;
  const kept = [];
  for (const key of [...tiers.keys()].sort((a, b) => b - a)) {
    for (const r of fromBothEnds(tiers.get(key))) {
      const cost = estimateTokens(r.line) + 1;
      if (used + cost <= budget) { used += cost; kept.push(r); }
    }
  }
  const omitted = pool.length - kept.length;
  const searchInfo = search ? { ready: found.ready, waitedMs: found.waitedMs, ms: found.ms, words: found.words.length, needed: !found.skipped } : null;
  const hush = othersHere && (privateRecent || kept.some((r) => r.private));
  if (!kept.length) return { ...none, omitted, search: searchInfo, block: hush ? [CARRY_OPEN, PRIVATE_RULE, CARRY_CLOSE].join('\n') : '' };
  kept.sort((a, b) => a.at - b.at);
  const block = [CARRY_OPEN, `${names || 'Those speaking'} heard or saw this before the talk shown here. ${CARRY_RULES}${hush ? ` ${PRIVATE_RULE}` : ''}`, ...kept.map((r) => r.line), CARRY_CLOSE].join('\n');
  return { block, carried: kept.length, omitted, tokens: used, captured: kept.filter((r) => r.captured).length, legacy: kept.filter((r) => !r.captured).length, search: searchInfo };
}

// ── The fence: what the player only said in talk ────────────────────────────

const VERB_FIX = { is: 'are', was: 'were', has: 'have', does: 'do' };
/** A record about the player, told back to them: "the player owes" → "you owe". */
export function toYou(text) {
  return String(text || '')
    .replace(/\bthe player['’]s\b/gi, 'your')
    .replace(/\bthe player (is|was|has|does|[a-z]+?(?:ies|es|s))\b/gi, (_, v) => {
      const l = v.toLowerCase();
      if (VERB_FIX[l]) return `you ${VERB_FIX[l]}`;
      if (/ies$/.test(l)) return `you ${l.slice(0, -3)}y`;
      if (/(?:ss|sh|ch|x|o)es$/.test(l)) return `you ${l.slice(0, -2)}`;
      if (/s$/.test(l) && !/ss$/.test(l)) return `you ${l.slice(0, -1)}`;
      return `you ${l}`;
    })
    .replace(/\bthe player\b/gi, 'you')
    .replace(/\bthemselves\b/gi, 'yourself');
}

const sentence = (t) => (/[.!?…]["”']?$/.test(t) ? t : `${t}.`);

/**
 * Records that bear on a protected question's topic, heard by everybody speaking,
 * as the engine speaks them: always whose word it was. `terms`: the names or
 * object words the question is about. Returns [{ key, text, own }].
 */
export async function heardAbout(campaignId, { voices = [], terms = [] }) {
  if (!terms.length) return [];
  const has = (text, t) => new RegExp(`(?<![\\p{L}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(text);
  const out = [];
  for (const r of await recordsHeardBy(campaignId, voices)) {
    if (!terms.some((t) => has(r.text, t))) continue;
    const self = voices.length === 1 && r.speakerNpcId === voices[0];
    let text;
    if (r.source === 'player') text = `You told me ${sentence(toYou(r.text))}`;
    else if (r.basis === 'indicated') text = sentence(r.text.replace(/^Asked /, 'When you asked '));
    else text = sentence(toYou(self ? r.text.replace(new RegExp(`^${r.speakerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (?:says|said|claims|claimed)(?: that)?`, 'i'), 'I said') : r.text));
    out.push({ key: `heard:${r.id}`, text: clean(text), own: r.source === 'player' });
  }
  return out;
}

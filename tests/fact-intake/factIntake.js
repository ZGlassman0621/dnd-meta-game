/**
 * fact-intake-test (docs/pm/fact-intake-test/BRIEF.md, 2026-12-19): a DISPOSABLE
 * prototype of a general fact intake, built to test a theory. It is not wired into
 * the game, writes no database, and no game code imports it.
 *
 * The split the theory proposes:
 *   - the model PROPOSES candidate facts from one exchange (captureMessages / parseCapture);
 *   - the ENGINE decides everything that matters for the fences (admit): who said it
 *     (the line it is grounded in, not the model's word), who heard it (people present,
 *     narrowed to the addressee for private words; the model may only narrow), and its
 *     basis ('said' or 'did'; never 'fact': nothing said in talk becomes world-truth).
 *     A proposal whose names, numbers or most of its words are not in the exchange is
 *     refused as ungrounded.
 *   - retrieval (retrieve) gives a voice only what every voice heard, chosen by
 *     relevance to the moment, whole records within a token cap, each framed as what
 *     someone said.
 */

export const MAX_TOKENS = 900; // the same cap the live carry-over uses (MAX_CARRY_TOKENS)
export const tokens = (text) => Math.ceil(String(text || '').length / 4); // contextManager.estimateTokens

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

/** Content words of a text, stemmed, three letters or more. `drop`: words to leave out. */
export function words(text, drop = new Set()) {
  const list = String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[a-z][a-z'’]{2,}/g) || [];
  return new Set(list.filter((w) => !STOP.has(w)).map(stem).filter((w) => w.length >= 3 && !drop.has(w)));
}

/** Names and numbers in a text: capitalised words not starting a sentence, and digits. */
function namesAndNumbers(text) {
  const out = new Set();
  const s = String(text || '');
  for (const m of s.matchAll(/(?<![.!?]\s|^|["“]\s?)\b([A-Z][a-z]{2,})\b/g)) out.add(m[1].toLowerCase());
  for (const m of s.matchAll(/\b\d+\b/g)) out.add(m[0]);
  return out;
}

// ── Capture (the model's half) ──────────────────────────────────────────────

export const CAPTURE_RULES = `You read one exchange from a tabletop role-playing game and list what in it is worth remembering later.
Each line is labelled. "P" is the player character: in a P line, I / me / my mean the player character. "N" is the named person speaking.
List a fact when a line tells something that could matter later: a name, a family tie, a gift given or received, where something is hidden or kept, a fear, a liking, a vow, promise or plan, a debt, a place, a past event, something about a person or place.
Do NOT list: questions; jokes; greetings and small talk; passing actions with no lasting effect (sitting, drinking, looking around, walking somewhere); anything the line does not say.
Write each fact as one plain sentence using only what the line says. Do not add, guess or explain. Keep names, numbers and places exactly as written. Write "the player" for I / me / my in P lines. A person's claim is written as what they said ("Corvin says the bridge was burned"), never as a settled truth.
For each fact give:
  "from": "P" or "N", the line it came from
  "kind": "said" if it was spoken, "did" if it is something the player did
  "fact": the sentence
  "keys": 4 to 10 lowercase words someone might use later to ask about it without its exact words: what kind of thing it is (horse, ring, key, sister), broader words (animal, jewellery, family, food), synonyms and nicknames
  "private": true only if the line says it was whispered, said aside or said so others could not hear
Reply with JSON only, no prose: {"facts":[...]}. If nothing is worth keeping: {"facts":[]}.`;

/** The exchange as the capture call sees it: the player's line and one reply. */
export function exchangeText(ex) {
  const lines = [`Present: the player, ${ex.present.join(', ') || 'nobody else'}. The player is speaking to ${ex.addressed.join(' and ') || 'nobody in particular'}.`];
  if (ex.player) lines.push(`P: ${ex.player}`);
  if (ex.npc) lines.push(`N (${ex.npc.name}): ${ex.npc.text}`);
  return lines.join('\n');
}

export function captureMessages(ex) {
  return { systemPrompt: CAPTURE_RULES, messages: [{ role: 'user', content: exchangeText(ex) }] };
}

/** The model's reply as proposals. Anything unreadable is no proposals (and counted). */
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
        from: f.from === 'N' ? 'N' : 'P',
        kind: f.kind === 'did' ? 'did' : 'said',
        fact: f.fact.trim().slice(0, 400),
        keys: (Array.isArray(f.keys) ? f.keys : []).map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 12),
        private: f.private === true,
      })),
      unreadable: false,
    };
  } catch {
    return { proposals: [], unreadable: true };
  }
}

// ── Admit (the engine's half) ──────────────────────────────────────────────

/** Words that mark a line as private. The same idea as campaignKnowledgeService's PRIVATE_WORDS, widened. */
export const PRIVATE_WORDS = /\b(?:whisper(?:s|ed|ing)?|privately|in private|in confidence|confidentially|between (?:you and me|us)|under my breath|low voice|so (?:that )?(?:only|no one|nobody)|out of (?:\w+['’]s )?earshot|aside|quietly (?:tell|say|confide|ask))\b/i;

/** Share of a proposal's content words that must be in its line. */
export const GROUND_SHARE = 0.5;

function grounding(fact, line, drop) {
  const fw = words(fact, drop);
  const lw = words(line);
  const hit = [...fw].filter((w) => lw.has(w)).length;
  const share = fw.size ? hit / fw.size : 0;
  const lineNames = namesAndNumbers(line);
  const lineLow = String(line).toLowerCase();
  const strays = [...namesAndNumbers(fact)].filter((n) => !drop.has(n) && !lineNames.has(n) && !lineLow.includes(n));
  return { share, strays };
}

/**
 * Turn proposals into records. `ex`: { turn, place, present: [names], addressed: [names],
 * player, npc: { name, text } | null, aside?: bool (the interface marked it private) }.
 * Returns { records, refused: [{ proposal, why }] }.
 */
export function admit(ex, proposals, nextId = (() => { let n = 0; return () => ++n; })()) {
  const people = [...ex.present, ...(ex.npc ? [ex.npc.name] : [])];
  const drop = new Set(['player', ...people.flatMap((n) => n.toLowerCase().split(/\s+/))]);
  const lines = { P: ex.player || '', N: ex.npc?.text || '' };
  const records = [];
  const refused = [];
  for (const p of proposals) {
    const g = { P: grounding(p.fact, lines.P, drop), N: grounding(p.fact, lines.N, drop) };
    // The engine, not the model, says whose line it was: the one that grounds it best.
    const from = g.P.share === g.N.share ? p.from : (g.P.share > g.N.share ? 'P' : 'N');
    const best = g[from];
    if (!lines[from]) { refused.push({ proposal: p, why: 'no such line' }); continue; }
    if (best.strays.length) { refused.push({ proposal: p, why: `not in the line: ${best.strays.join(', ')}` }); continue; }
    if (best.share < GROUND_SHARE) { refused.push({ proposal: p, why: `ungrounded (${Math.round(best.share * 100)}% of its words in the line)` }); continue; }
    const speaker = from === 'P' ? 'player' : ex.npc.name;
    const ruled = PRIVATE_WORDS.test(lines[from]) || (from === 'P' && !!ex.aside);
    // The model may narrow who heard, never widen it.
    const priv = ruled || p.private;
    const hearers = priv ? new Set(['player', ...(from === 'P' ? ex.addressed : ['player'])]) : new Set(['player', ...ex.present]);
    if (from === 'N') hearers.add(ex.npc.name);
    records.push({
      id: nextId(), turn: ex.turn, place: ex.place, speaker,
      basis: from === 'P' && p.kind === 'did' ? 'did' : 'said', // never 'fact'
      text: p.fact, keys: p.keys, hearers, private: priv, privateBy: ruled ? 'rule' : (p.private ? 'model' : null),
      modelFrom: p.from, source: from, line: lines[from],
    });
  }
  return { records, refused };
}

// ── Retrieve ───────────────────────────────────────────────────────────────

export const RULES = 'What follows is what was said or done in your hearing earlier in this sitting. Each line is someone\'s word, not proof: a claim stays a claim. Where the record disagrees, the record is right. Draw on it as somebody who remembers would; do not recite it.';

export function render(r) {
  const who = r.speaker === 'player' ? 'the player' : r.speaker;
  const head = r.basis === 'did' ? `Done by the player, as they told it` : r.speaker === 'player' ? 'Said by the player' : `Said by ${who}, not confirmed`;
  return `- ${head}: ${r.text}`;
}

/** Records of one rank, newest, oldest, next newest and so on (as the live carry-over does). */
const fromBothEnds = (list) => list.map((_, i) => (i % 2 ? list[(i - 1) / 2] : list[list.length - 1 - i / 2]));

/**
 * What these voices may be given. Only records every voice heard, made before
 * `before` (what the recent talk already holds is not repeated). Chosen by
 * relevance to the moment: shared words with what was just said (and `expand`, extra
 * search words), a voice or a person present named in the record, the place.
 * `mode: 'ends'` ignores relevance and takes newest-and-oldest (for comparison).
 * Returns { block, kept: [records], omitted, tokens, scored }.
 */
export function retrieve(store, { voices, query = '', expand = [], present = [], place = '', before = Infinity, budget = MAX_TOKENS, mode = 'relevance' }) {
  const open = store.filter((r) => r.turn < before && voices.every((v) => r.hearers.has(v)));
  const q = words(`${query} ${expand.join(' ')}`, new Set([...voices, ...present].flatMap((n) => n.toLowerCase().split(/\s+/))));
  const nameWords = (list) => list.map((n) => n.toLowerCase().split(/\s+/)[0]);
  const scored = open.map((r) => {
    const rw = words(`${r.text} ${r.keys.join(' ')}`);
    const overlap = [...q].filter((w) => rw.has(w)).length;
    const low = r.text.toLowerCase();
    const scene = nameWords([...voices, ...present]).filter((n) => low.includes(n)).length + (place && low.includes(place.toLowerCase()) ? 1 : 0);
    return { r, score: mode === 'ends' ? 0 : overlap * 10 + Math.min(scene, 2) };
  });
  const tiers = new Map();
  for (const s of scored.sort((a, b) => a.r.turn - b.r.turn)) tiers.set(s.score, [...(tiers.get(s.score) || []), s]);
  let used = tokens(RULES) + 12;
  const kept = [];
  for (const key of [...tiers.keys()].sort((a, b) => b - a)) {
    for (const s of fromBothEnds(tiers.get(key))) {
      const cost = tokens(render(s.r)) + 1;
      if (used + cost <= budget) { used += cost; kept.push(s.r); }
    }
  }
  kept.sort((a, b) => a.turn - b.turn);
  const omitted = open.length - kept.length;
  const block = kept.length ? ['--- HEARD EARLIER (intake test) ---', RULES, ...kept.map(render), ...(omitted ? [`(${omitted} more not shown.)`] : []), '--- END ---'].join('\n') : '';
  return { block, kept, omitted, tokens: used, scored };
}

// ── Piggyback: capture riding on the reply call ─────────────────────────────

export const PIGGYBACK_TAIL = `After your reply, on a new line, write <facts> then the facts in the exchange (the player's line and your reply) worth remembering later, then </facts>. Use exactly this JSON form: {"facts":[{"from":"P" or "N","kind":"said" or "did","fact":"one plain sentence, only what was said","keys":["4 to 10 lowercase search words"],"private":false}]}. Not questions, jokes, small talk or passing actions. If nothing: {"facts":[]}. The player never sees this part.`;

/** Split a piggybacked reply into what the player would see and the proposals. */
export function splitPiggyback(text) {
  const s = String(text || '');
  const at = s.indexOf('<facts>');
  if (at < 0) return { reply: s.trim(), ...parseCapture(''), missing: true };
  const end = s.indexOf('</facts>', at);
  const body = s.slice(at + 7, end < 0 ? undefined : end);
  return { reply: s.slice(0, at).trim(), ...parseCapture(body), missing: false };
}

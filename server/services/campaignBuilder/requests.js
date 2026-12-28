/**
 * What one message asks for (docs/pm/gameplay-fixes, Zach 2026-12-26: "strike my sword,
 * then ask Ilsa which way he went" was read as one question, and all of it was answered
 * "That I do not know"). The guards on facts judge a question; a message may hold several
 * requests, and each is judged as though it had been sent alone. Pure words, no model.
 *
 * Every doubt leaves the message whole, and the guards then judge it as they always did:
 *   - a question that leans on the one before it ("Is he dead? Who did it?") stays with it;
 *   - how a question is put (a step closer, a look, a greeting) is part of the question.
 */
const ACT = String.raw`(?:strike|hit|draw|sheathe?|give|hand|take|put|pay|buy|drink|eat|throw|toss|cast|sharpen|grab|pick|set|place|ring|pour|attack|shoot|mend|repair|sell|drop|light|open|close|climb|creep|sneak|crawl|walk|go|head|run|move|enter|leave|follow|hide|descend|cross|squeeze|jump|force|pry|break|lift|pull|push|drag|unlock|unbar|dig|swim|wade|cut|tie|untie|search|look (?:around|for|under|behind|inside|through|over|into)|feel (?:along|around|for|under)|rummage|examine|inspect|check|study|investigate|comb|knock|listen|press (?:my|an) ear|put (?:my|an) ear|peer|scan|sniff|smell|wipe|clean|polish|write|read|order|heal|bandage|wash|stow|pack|load|aim|ready|equip|wear|don|remove|use|return|ride|travel|rest|steal|pocket|count|test|tap|fetch|gather|collect|carry|bury|burn)`;
const SAY = String.raw`(?:tell(?! me\b)|promise|offer|warn|thank|apologi[sz]e|explain|agree|refuse|accept|invite|swear|press|confront|accuse|beg|plead|threaten|persuade|convince|intimidate|interrogate)`;
const ASK = String.raw`(?:ask|question|inquire|enquire|demand|tell me|(?<=\bto\s)(?:know|learn|find out|hear))`;
const HOW = String.raw`(?:(?:then|also)\s+)?(?:\w+ly\s+)?`;
const ME = String.raw`(?:(?:I|we)(?:['’]ll|\s+will|\s+(?:want|need|would like) to|['’]d like to|\s+try to|['’]m going to)?\s+)?(?:(?:can|could|will|would) you\s+(?:please\s+)?(?=tell me\b))?`;
const LEAD = String.raw`^\W*(?:(?:and|then|so|next|first|after that|also)\b[\s,]*)*`;
const DOES = new RegExp(`${LEAD}${ME}${HOW}${ACT}\\b`, 'i');
const SAYS = new RegExp(`${LEAD}${ME}${HOW}${SAY}\\b`, 'i');
const ASKS = new RegExp(`${LEAD}${ME}${HOW}${ASK}\\b`, 'i');
/** Nothing done to the world: a look, a seat, a breath. */
const MANNER = /\b(?:give|cast|throw|shoot) (?:\w+ ){1,3}(?:look|glance|nod|smile|wave|wink|moment)\b|\btake (?:a|another|my) (?:\w+ )?(?:seat|breath|sip|step|look|moment|pause)\b/i;
const MOVES = /\b(?:walk|go|head|run|move|cross|return|climb|ride|travel|follow|leave|enter|descend)\b/i;
const QUESTION_WORD = String.raw`(?:what|where|who|whom|whose|why|when|whether|which|how|if)`;
/** Said to somebody and wanting something done, not something told. */
const WANTS = /^(?:(?:please|and|so|well|now|then|also|good)\b[\s,]*)*(?:(?:give|show|bring|come|let|hand|help|sell|fetch|get|pour|pass|take|lead|follow|wait|stay|leave|go|open|stop|put|hold|meet|teach|fix|make|send|join|draw|mend|sharpen)\b(?!\s+(?:me|us)\s+(?:ask|know|tell))(?=(?:\s+\S+){2})|(?:can|could|will|would|shall|may) (?:you|we|i)\b(?!.*\btell me\b)|i(?:['’]ll| will| want| would like|['’]d like| need)\b(?! to know))/i;
/** "Two ales, please." */
const PLEASE = /^(?=(?:\S+\s+){2})[^?]*\bplease[.!]?$/i;
/** A question typed without its mark ("who is the lord here"); "When I get there" is not one. */
const UNMARKED = /^\W*(?:(?:and|so|also)\s+)?(?:(?:who|whom|whose \w+|what|where|when|why|how(?: \w+)?|which \w+)\s+(?:is|are|was|were|do|does|did|has|have|can|could|will|would)\b|(?:is|are|was|were|do|does|did|has|have)\s+(?!not\b))/i;
/** What hangs on something else is one thing with it: "if she refuses, I walk out". */
const HANGS = /^\W*(?:(?:and|but|then)\s+)*(?:if|when|once|unless|until|after|before|while|as)\b/i;
/** "After supper I ask Mara": what is done is what comes after the when of it. */
const undated = (s) => s.replace(/^\W*(?:if|when|once|after|before|while|as|at|in|on|later|tonight)\b(?:[^,]*,\s*|[^,]*?\s+)(?=(?:I|we)\b)/i, '');
/** Leans on what was said just before it. */
const LEANS = /\b(?:he|she|they|him|her|hers|them|his|their|theirs|it|its|that|this|those|these|there|then|one|ones|same|else|so)\b/i;

/** A short question that stands by itself ("Is Jakob dead?"), unlike "And the mill?". */
const WHOLE = /\b(?:is|are|was|were|do|does|did|has|have|can|will|who|what|where|when|which|how)\b/i;

const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const count = (s) => (String(s).match(/[\p{L}\p{N}'’]+/gu) || []).length;
const sentencesOf = (s) => String(s).split(/(?<=[.!?…;])\s+|\n+/).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));

/** One spoken question that holds two whole ones: "Where does he work, and is he married?" */
function asksIn(sentence) {
  if (!sentence.endsWith('?')) return [sentence];
  const at = [...sentence.matchAll(/,?\s+and\s+/gi)].find((m) => UNMARKED.test(sentence.slice(m.index + m[0].length)) && /\S\s+\S/.test(sentence.slice(0, m.index)));
  return at ? [`${sentence.slice(0, at.index)}?`, ...asksIn(sentence.slice(at.index + at[0].length))] : [sentence];
}

/** One sentence of telling, cut where another request begins. */
function clauses(sentence) {
  const text = sentence.replace(/\b(?:while|as) (?:I(?:['’]m| am)? )?asking\b/gi, 'then ask');
  const out = [];
  let from = 0;
  const next = new RegExp(String.raw`(?:[,;]\s*|\s+)(?:(?:and|then|before|but)\s+)*(?=${ME}${HOW}(?:${ACT}|${SAY}|${ASK})\b)|\s+and\s+(?=${QUESTION_WORD}\b)`, 'gi');
  for (const m of text.matchAll(next)) {
    const before = text.slice(from, m.index);
    const rest = text.slice(m.index + m[0].length);
    if (!/[\p{L}]/u.test(before) || /^\W*(?:I|we)\W*$/i.test(before) || (HANGS.test(before) && !before.includes(',') && !/\bthen\b/i.test(m[0]))) continue;
    const joined = /[,;]|\b(?:and|then|before|but)\b/i.test(m[0]);
    if (!joined) continue;
    const asking = ASKS.test(before) || new RegExp(`\\b${QUESTION_WORD}\\b`, 'i').test(before);
    const mine = /\bthen\b/i.test(m[0]) || /^(?:I|we)\b/i.test(rest);
    if (new RegExp(`^${QUESTION_WORD}\\b`, 'i').test(rest)) {
      if (!asking) continue;
      out.push(text.trimEnd().endsWith('?') && !ASKS.test(before) ? `${before}?` : before);
      // "ask Ilsa where he went and what the job pays": both are asked of Ilsa.
      const frame = before.match(new RegExp(`${LEAD}${ME}${HOW}${ASK}\\b.*?(?=\\b${QUESTION_WORD}\\b)`, 'i'))?.[0] || '';
      return [...out, ...clauses(`${frame}${rest}`)];
    }
    // "whether she saw him run and hide" is one question; "and sharpen my sword" is not in it.
    const handed = /\btell me\b/i.test(before) && /^(?:give|hand|pour|get|bring|sell|show|fetch|pass) (?:me|us)\b/i.test(rest);
    if (asking && !mine && !handed && !(DOES.test(rest) && /\bmy\b/i.test(rest)) && !ASKS.test(rest)) continue;
    out.push(before);
    from = m.index + m[0].length;
  }
  out.push(text.slice(from));
  return out.map((x) => x.replace(/^[\s,;]+|[\s,;]+$/g, '')).filter((x) => /[\p{L}]/u.test(x));
}

/** A list typed as one ("1) buy rope 2) ask Mara", "- buy rope") has a line for each thing in it. */
function lines(action) {
  const text = String(action || '').replace(/\s&\s/g, ' and ').replace(/^\s*[-*•]\s+/gm, '');
  return /(?:^|\s)\(?1[.)]\s/.test(text) && /\s\(?2[.)]\s/.test(text) ? text.replace(/(?:^|\s+)\(?\d[.)]\s+/g, '\n').trim() : text;
}

/** Family, a spouse, or an unnamed somebody: whom "he" or "her" means after it is not plain. */
const ANOTHER = /\b(?:wife|husband|spouse|brothers?|sisters?|mother|father|parents?|sons?|daughters?|child(?:ren)?|widow(?:er)?|friends?|man|woman|somebody|someone|anybody|anyone|who(?:m|se)?)\b/i;
/**
 * A question that leans on the one before it by a "he" or a "she" alone, with the name put
 * back ("Is Garrick married? What does he do?"), so it can be judged by itself. Null when
 * it leans on anything more, or whom it means is not plain.
 */
function named(text, prior, person) {
  if (!person || ANOTHER.test(prior.replace(new RegExp(`\\bwho(?=\\s+(?:(?:is|was)\\s+)?${escape(person.name)}|\\s+(?:(?:is|was)\\s+)?${escape(person.name.split(/\s+/)[0])})`, 'i'), ''))) return null;
  const his = /\b(?:he|him|his)\b/i.test(text);
  const hers = /(?<!\bask\s)\b(?:she|her)\b/i.test(text);
  if (his === hers) return null;
  if (person.gender ? !(his ? /^m/i : /^f|^w/i).test(person.gender) : /\b(?:married|wed)\b/i.test(prior)) return null;
  const out = text.replace(/(?<!\bask\s)\b(?:he|she|him)\b/gi, person.name).replace(/\bhis\b/gi, `${person.name}'s`)
    .replace(/(?<!\bask\s)\bher\b(?=\s+(?!(?:yesterday|today|last|again|at|in|on|to|from|with|and|or|since|before|after|now|here|there)\b)[a-z])/gi, `${person.name}'s`)
    .replace(/(?<!\bask\s)\bher\b/gi, person.name);
  return LEANS.test(out.replace(/\bask\s+(?:him|her|them)\b/gi, 'ask')) ? null : out;
}

/** The telling and the talk of a message, in order: { text, spoken, leadsIn (to the words after it) }. */
function pieces(action) {
  const out = [];
  for (const bit of lines(action).split(/(["“][^"”]*["”]?)/)) {
    if (!/[\p{L}\p{N}]/u.test(bit)) continue;
    if (/^["“]/.test(bit)) { for (const s of sentencesOf(bit.replace(/["“”]/g, ''))) for (const q of asksIn(s)) out.push({ text: q, spoken: true }); }
    else {
      for (const s of sentencesOf(bit)) for (const c of clauses(s)) out.push({ text: c, spoken: false });
      if (/[,:]\s*$/.test(bit) && out.length) out[out.length - 1].leadsIn = true;
    }
  }
  return out;
}

/**
 * The requests of a message: [{ kind: 'ask' | 'act' | 'say' | 'want', text, before }].
 * `before` is what went ahead of a question that leans on it. One entry, or none, means
 * the message is to be taken whole.
 *
 * @param {string} action   the player's words
 * @param {string[]} names  who is there
 * @param {(text: string) => ({name, gender}|null)} about  the one person these words are about, when that is plain
 */
export function requestsIn(action, names = [], about = () => null) {
  const who = names.flatMap((n) => [n, String(n).split(/\s+/)[0]]).filter(Boolean).map(escape);
  const toSomebody = new RegExp(String.raw`\b(?:to|toward|towards|over to|up to|beside|after|behind)\s+(?:him|her|them${who.length ? `|${who.join('|')}` : ''})\b`, 'i');
  const called = new RegExp(`^(?:(?:${[...who, 'friend', 'sir', 'madam', 'please'].join('|')})[\\s,:!]+)+`, 'i');
  const calledLast = who.length ? new RegExp(`,\\s*(?:${who.join('|')})(?=[.!]*$)`, 'i') : /$^/;
  const one = who.length ? new RegExp(`\\bask\\s+(${who.join('|')})\\b|["“]\\W*(${who.join('|')})\\s*[,:!]`, 'i') : null;
  /** Whom a question is put to by name, or '' when that is not said. */
  const askedOf = (text) => { const m = one && String(text || '').match(one); return m ? (m[1] || m[2]).toLowerCase().split(/\s+/)[0] : ''; };
  const out = [];
  let put = []; // how the next thing is put: a greeting, a look, "I ask Ilsa,"
  let frame = '';
  const quote = (p) => (p.spoken ? `“${p.text}”` : p.text);
  const add = (kind, p) => {
    const text = [...put, p].reduce((s, x, i, all) => `${s}${i ? (!x.spoken && !all[i - 1].spoken && !/[.!?…]$/.test(all[i - 1].text) ? ' and ' : ' ') : ''}${quote(x)}`, '').replace(/” “/g, ' ');
    put = [];
    out.push({ kind, text, bare: p.text, spoken: p.spoken });
  };
  const all = pieces(action);
  for (const [n, p] of all.entries()) {
    const plain = p.spoken ? p.text.replace(called, '') : p.text;
    if (!p.spoken) {
      const did = undated(p.text);
      const asks = p.text.includes('?') || UNMARKED.test(p.text) || (ASKS.test(did) && new RegExp(`\\b${QUESTION_WORD}\\b|^[^,]*\\b(?:about|for)\\b`, 'i').test(did));
      if (asks) { frame = ''; add('ask', p); continue; }
      // “Where is he?” I ask Ilsa. — whom it was said to, after the words.
      const last = out[out.length - 1];
      if (last?.spoken && !put.length && !p.leadsIn && /\b(?:ask|say|add|tell|whisper|murmur|call|reply|answer)\b/i.test(p.text) && !DOES.test(p.text)) {
        for (const o of out) if (o.spoken && !o.framed) { o.text = `${o.text} ${p.text}`; o.framed = true; }
        continue;
      }
      const staged = MANNER.test(p.text) || (MOVES.test(p.text) && toSomebody.test(p.text));
      if (DOES.test(did) && !staged) { frame = ''; add('act', p); continue; }
      // Said, and then the words of it: that is one thing.
      if (SAYS.test(did) && count(p.text) > 3 && !all[n + 1]?.spoken) { frame = ''; add('say', p); continue; }
      if (/\b(?:ask|say|tell|whisper|turn|speak|talk|call)\b/i.test(p.text)) frame = p.text;
      put.push(p);
      continue;
    }
    const framed = frame && !put.some((x) => x.text === frame) && out.some((o) => o.spoken);
    if (framed) put.unshift({ text: frame, spoken: false });
    if (p.text.includes('?') && !WANTS.test(plain)) add('ask', p);
    else if (/\b(?:tell me|answer me)\b/i.test(plain)) add('ask', p);
    else if (WANTS.test(plain) || PLEASE.test(plain.replace(calledLast, ''))) add('want', p);
    else { if (framed) put.shift(); put.push(p); }
  }
  // Words left over belong to what they followed.
  if (put.length && out.length) out[out.length - 1].text += ` ${put.map(quote).join(' ')}`;

  // A question that leans on the question before it is one with it.
  const whole = [];
  for (const one of out) {
    let r = one;
    const prior = whole[whole.length - 1];
    // Whom it is asked of ("then I ask her") is not what it leans on.
    const point = r.bare.replace(new RegExp(`${LEAD}${ME}${HOW}${ASK}\\b(?:\\s+(?:him|her|them)\\b)?`, 'i'), '');
    const leans = r.kind === 'ask' && (LEANS.test(point) || count(r.bare) < 3 || (count(r.bare) < 4 && !WHOLE.test(r.bare)) || /^\W*(?:why|or)\b/i.test(r.bare));
    // Put to somebody else by name, it is another request, whatever it leans on (roleplaying-systems-review).
    const [him, them] = [askedOf(r.text), askedOf(prior?.text)];
    if (leans && prior?.kind === 'ask' && !(him && them && him !== them)) {
      const person = count(r.bare) > 2 && !/^\W*(?:why|or)\b/i.test(r.bare) ? about(prior.bare) : null;
      const text = named(r.text, prior.bare, person);
      if (!text) {
        prior.text = `${prior.text}${/[.!?…”]$/.test(prior.text) ? ' ' : ' and '}${r.text}`.replace(/” “/g, ' ');
        prior.bare += ` ${r.bare}`;
        continue;
      }
      r = { ...r, text, bare: named(r.bare, prior.bare, person) || r.bare };
    }
    whole.push({ ...r, before: leans ? whole.map((x) => x.text).join(' ') : '' });
  }
  return whole.map(({ kind, text, before }) => ({ kind, text, before }));
}

/** Does this take the player somewhere else, away from whoever is here? */
export const goesElsewhere = (text) => DOES.test(text) && MOVES.test(text) && /\b(?:to|into|for|back|up|down|out|outside|inside|through|leave|enter)\b/i.test(text);

/** The question asked by telling ("ask Ilsa where he went"), written as the player saying it. */
export const asAsked = (text) => String(text).replace(new RegExp(`${LEAD}${ME}${HOW}ask\\b`, 'i'), 'I ask');

/** A line put into a reply: after its words, ahead of a roll it asks for and its other markers. */
export function putAfterWords(reply, line) {
  const text = String(reply || '').trimEnd();
  const at = text.search(/(?:\s*\[[A-Z][A-Z_]{2,}(?:[:\s][^\]\n]*)?\])+$/);
  return at < 0 ? [text, line].filter(Boolean).join('\n\n') : [text.slice(0, at).trimEnd(), line, text.slice(at).trim()].filter(Boolean).join('\n\n');
}

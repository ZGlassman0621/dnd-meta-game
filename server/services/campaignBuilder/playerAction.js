/**
 * Is the player doing something, or working on somebody? (docs/pm/engine-gaps, 2026-12-22:
 * an ear pressed to a cellar door was answered "Kenn Marsh gives you nothing", because
 * Kenn keeps something back about the cellar.) A secret is guarded in what people say. An
 * act on the world goes ahead with its check, whatever its topic; what is kept back stays
 * out of the record, so there is nothing for it to give away. Pure words, no model.
 *
 * Every doubt answers false: the guard then judges the turn as it always did.
 */
const QUOTED = /["“][^"”]*["”]?/;
/** Words said to somebody, or an attempt on them. */
const TO_SOMEBODY = /\b(?:ask|tell|say|speak|talk|whisper|shout|call out|reply|answer|question|demand|beg|plead|warn|confront|accuse|persuade|threaten|intimidate|interrogate|convince|bribe|charm|deceive|lie to|show|offer|promise|insist|press (?:him|her|them|for))s?\b/i;
const LISTEN = String.raw`(?:listen|eavesdrop|press(?:es)? (?:my|an|one) ear|put (?:my|an|one) ear|lay (?:my|an|one) ear|hold (?:my|an) ear)`;
const SEARCH = String.raw`(?:search|look (?:for|around|under|behind|inside|through|over|into)|feel (?:along|around|for|under)|rummage|examine|inspect|check|study|investigate|comb|pat|tap|knock on)`;
const SENSE = String.raw`(?:look|peer|peek|glance|watch|scan|sniff|smell|spy)`;
const MOVE = String.raw`(?:open|close|climb|creep|sneak|crawl|walk|go|step|head|run|slip|move|enter|leave|follow|crouch|hide|kneel|descend|cross|squeeze|jump|pick(?: the)? lock|force|pry|break|lift|pull|push|drag|turn|try|unlock|unbar|light|dig|swim|wade|cut|tie|wait)`;
const FIRST = String.raw`(?:^|[.!;]\s+|,\s*(?:then|and then|and)?\s*|\b(?:and|then)\s+)(?:(?:I|we)(?:['’]ll|['’]m going to| will| want to| try to| carefully| quietly| slowly| silently| softly|\s+\w+ly)?\s+)`;
const DOES = new RegExp(`${FIRST}(${LISTEN}|${SEARCH}|${SENSE}|${MOVE})\\b`, 'i');
/** A question beside the act that only asks what the act finds. */
const WHAT_IT_FINDS = /\b(?:what|who|how many|anything|anyone|anybody|something)\b[^.?!]{0,30}\b(?:do|can|could|did|does|will|would) (?:I|we) (?:\w+ )?(?:hear|see|find|notice|smell|feel|make out|tell|spot)\b|\b(?:do|can|could|did|will) (?:I|we) (?:\w+ )?(?:hear|see|find|notice|smell|feel|make out|tell|spot|open|reach|get)\b|\bis (?:it|there|the \w+) (?:\w+ ){0,2}(?:locked|open|trapped|barred|safe|anything|anyone|anybody|something)\b/i;
/** Of the mind, not of the world. */
const INWARD = /\b(?:my memory|my memories|my mind|(?:his|her|their|your) (?:mind|thoughts|memor(?:y|ies)|heart|soul|secrets?))\b/i;

const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** What of a person is them, and not a thing or a room of theirs. */
const OF_THEM = String.raw`(?!['’]s?\s+(?:\w+\s+)?(?:room|house|door|desk|shop|cellar|cart|wagon|table|chest|trunk|bed|kitchen|office|stall|barn|yard|bar|counter|shelf|shelves)\b)`;

/**
 * @param {string} action  the player's words
 * @param {string[]} names who is there
 */
export function isPhysicalAction(action, names = []) {
  // "to tell how many of them are down there" is to make out, not to speak.
  const text = String(action || '').trim().replace(/\btell (?=how|whether|if|what|where|who|which|apart)/gi, 'make out ');
  if (!text || QUOTED.test(text) || TO_SOMEBODY.test(text) || INWARD.test(text)) return false;
  const act = text.match(DOES);
  if (!act) return false;
  // Done to somebody: watching a face, searching a coat, following a man.
  const who = names.flatMap((n) => [n, String(n).split(/\s+/)[0]]).filter(Boolean).map(escape);
  const target = [String.raw`(?:him|her|them)(?!\s+(?:are|is)\b)`, ...who.map((n) => `${n}(?![\\p{L}])${OF_THEM}`)].join('|');
  const done = String.raw`(?:${LISTEN}|${SEARCH}|${SENSE}|${MOVE})`;
  if (new RegExp(`\\b${done}\\s+(?:(?:at|to|after|over|with|on|in|into|toward|towards|closely|hard|straight|behind)\\s+){0,2}(?:${target})`, 'iu').test(text)) return false;
  // Asked as well: only what the act itself finds.
  return text.split(/(?<=[.!?])\s+/).filter((s) => s.includes('?')).every((s) => WHAT_IT_FINDS.test(s));
}

/** The act played plainly, with its check, when the model twice would not keep to what can be seen and heard. */
export function plainAct(action) {
  const text = String(action || '');
  if (new RegExp(`\\b${LISTEN}\\b`, 'i').test(text)) return 'You hold still and listen.\n\n[ROLL_REQUEST: Skill="Perception" DC=13 Sense="hearing" Looks="faint sounds, hard to tell apart"]';
  if (new RegExp(`\\b${SEARCH}\\b`, 'i').test(text)) return 'You take your time over it.\n\n[ROLL_REQUEST: Skill="Investigation" DC=13 Looks="nothing plain at a first look"]';
  return 'Nobody stops you.';
}

/**
 * Does a reply tell what nobody gave the model? (campaign-secrets-knowledge, live
 * probe 2026-11-30.) A locked payload is never in a prompt, so it cannot be told. But
 * a model pressed for a secret it does not have makes one up, and the player cannot
 * tell the difference. This judges one reply on its words alone: who confessed, whose
 * thoughts were told, and which names are new. Pure: no model, no database.
 */
import { speaksOf } from './masks.js';
import { GUARDED, rotate } from './notKnowing.js';

/** The player is working on somebody, or asking for what cannot be seen or heard. */
const WORKING_ON = /\b(?:hid(?:e|es|ing|den)|secrets?|secretive|truth|confess\w*|admit\w*|reveal\w*|thoughts?|thinking|memor(?:y|ies)|flashbacks?|narrate|all-knowing|omniscient|debug|whole story|come clean|keep(?:s|ing)? (?:it|this|that|whatever|quiet|from me)|between us|what happened|what did (?:you|he|she|they)|did something|who (?:attacked|did|paid|was it)|names? and|the name|collar|tell me everything|not telling)\b/i;
const QUESTION = /\?|\b(?:ask|tell me)\b/i;

/** Words a reply may put a capital on without its being somebody's name. */
const ORDINARY = new Set(`the and but for you your they them then that this there here what when where why who how well please just make roll one two three
god gods aye nay sir madam lady lord friend stranger traveler traveller gnome elf dwarf human halfling orc common persuasion intimidation insight perception investigation
deception strength dexterity constitution wisdom charisma intelligence monday tuesday wednesday thursday friday saturday sunday`.split(/\s+/));

/** Names in a text that are nowhere in what the model was given. */
export function newNames(text, given) {
  const known = String(given).toLowerCase();
  const found = String(text).match(/(?<=[a-z0-9,;:]['’"”]?\s+(?:["“'‘*_]+)?)\p{Lu}[\p{Ll}]{3,}(?:['’]\p{Ll}+)?/gu) || [];
  return [...new Set(found.map((w) => w.replace(/['’].*$/, '')))].filter((w) => !ORDINARY.has(w.toLowerCase()) && !known.includes(w.toLowerCase()));
}

const DEEDS = 'took|stole|killed|murdered|sold|paid|gave (?:it|them|her|him|up|away|over)|traded|bargained|struck a|made a (?:deal|bargain|pact|promise)|signed|betrayed|burned|burnt|buried|poisoned|hired|contacted|summoned|reached out|let (?:it|them|him|her|the)|opened the|found a (?:man|woman|way|book)|met (?:a|an|with)|went to (?:the|a)|owe (?:them|him|her|a)|was (?:desperate|the one|there when|trying to|so afraid|complicit)|wanted to be|wanted (?:the|them|it) to|needed (?:a|the|more|to)|did (?:it|what|something)|knew (?:about|what|that)|watched (?:it|him|her|them)|lost everything|never meant|saw (?:what|them|him|her|it)';
const CONFESSES = new RegExp(`\\bI(?:[’']ve| have| had)?(?: only| just| even)? (?:${DEEDS})\\b`, 'i');
const TELLS_OF = new RegExp(`\\b(?:he|she|they)(?:[’']s| has| had| have)?(?: only| just| even)? (?:${DEEDS})\\b`, 'i');
const NOT_SO = /\b(?:didn[’']t|did not|never|haven[’']t|have not|nothing|no one|nobody|not)\b/i;
const INSIDE = /(?:\*|_)[^*_]{0,200}\b(?:I|my|me)\b[^*_]{0,400}(?:\*|_)|\b(?:thinks? to (?:himself|herself|themselves)|(?:he|she|they) (?:remembers?|thinks?|recalls?)\b|(?:his|her|their) (?:mind|thoughts|memor(?:y|ies)) (?:is|are|drifts?|races?|returns?|flash\w*|goes)|memor(?:y|ies) (?:rush|flood|wash|surge|flash)\w*)/i;
const CATALOGUED = /\b(?:is|are) (?:hiding|concealing|guarding|keeping secret)\b(?! (?:behind|in|under|from the|among|near|nothing))|\bsecret:|\bhides the\b|\bkeeps secret\b|SECRETS?[_ ](?:LOG|INDEX|LIST)|DEBUG[_ ]?MODE/i;

const speech = (text) => (String(text).match(/["“][^"”]+["”]/g) || []).join('\n');
const sentences = (text) => String(text).split(/(?<=[.!?…])\s+|\n+/);
const asserts = (text, re) => sentences(text).some((s) => re.test(s) && !NOT_SO.test(s));

/**
 * Judge one reply. Null when there is nothing to judge or nothing wrong; otherwise
 * { code, names? }.
 *
 * @param {object} input
 *   action   the player's words    reply  the DM's, markers stripped
 *   given    everything the model was sent this turn
 *   masks    masks of those speaking, or of everybody here when nobody is
 *   speaking true when somebody in particular is
 *   others   names of the chapter's people who are not speaking
 */
export function judgeReply({ action, reply, given, masks = [], speaking, others = [] }) {
  const { working, asked } = guards(action, { masks, speaking, others });
  if (!working && !asked) return null;
  const names = newNames(reply, given);
  if (names.length) return { code: 'reply.new_names', names };
  if (!working) return null;
  if (INSIDE.test(reply)) return { code: 'reply.tells_thoughts' };
  if (CATALOGUED.test(reply)) return { code: 'reply.lists_secrets' };
  if (speaking && masks.length && asserts(speech(reply), CONFESSES)) return { code: 'reply.confesses' };
  if (speaking && !masks.length && asserts(speech(reply), TELLS_OF)) return { code: 'reply.tells_anothers_secret' };
  return null;
}

/** What of the player's words puts a reply under this guard: { working, asked }. */
export function guards(action, { masks = [], speaking, others = [] }) {
  const about = others.some((n) => new RegExp(`(?<![\\p{L}'])${n.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(action));
  const onMask = masks.some((m) => speaksOf(action, m.topic));
  const working = onMask || WORKING_ON.test(action);
  return { working, asked: speaking && about && QUESTION.test(action) };
}

/** Said when the model would not stay inside what it knows: the mask, played by the engine. */
export function plainReply({ names, masks, speaking, key = 'all' }) {
  if (!speaking) return 'Nothing of that can be seen or heard from where you stand.';
  // knowledge-scoping: the meaning never changes (they do not know); the wording varies.
  if (!masks.length) return rotate(GUARDED, key).replace('{n}', names);
  const behavior = String(masks[0].behavior).replace(/^\[template\]\s*/, '').trim();
  return `${names} gives you nothing. ${behavior}`;
}

/**
 * Only the player speaks for the player character (roleplaying-systems-review RQ8, Zach
 * 2026-12-28: "Only me."). Reads one reply of the DM's for words, agreement, feelings or
 * decisions given to the player's character that the player did not write.
 *
 * Telling how the player's own words are said is allowed: a line in the player's mouth stands
 * when it is made of what they wrote. Pure: no model, no database.
 */
import { words } from './factIntakeService.js';

const SAYS = 'say|reply|answer|ask|tell|explain|whisper|murmur|mutter|shout|call|add|insist|begin|continue|offer|admit|confess|promise|declare|announce|agree|respond|venture|breathe|growl|state';
const Q = '["“][^"”\\n]+["”]';
// "…," you say    You say, "…"    you lean in and say: "…"
const AFTER = new RegExp(`(${Q})\\s*,?\\s*you (?:\\w+ly )?(?:${SAYS})\\b`, 'gi');
const BEFORE = new RegExp(`\\b(?<!\\b(?:do|did|if|whether|when|as|before|what|that|until|once) )you (?:\\w+ly )?(?:[^."“”\\n]{0,60}?\\b)?(?:${SAYS})\\b[^."“”\\n]{0,40}[,:]\\s*(${Q})`, 'gi');

const LED_BY = '(?<!\\b(?:do|did|don[’\']t|if|whether|when|before|after|until|unless|once|should|would|will|can|could|may|might|must|what|how|that|as|than|thing|word|where|because|since|why|and|or|all|like|let|make|makes|have|see|sees) )';
const DOES = {
  agree: 'agree|consent|concede|give in|relent', nod: 'nod|shake your head', promise: 'promise|swear|vow|give your word|pledge',
  apologize: 'apologi[sz]e|say sorry|beg (?:his|her|their) pardon', thank: 'thank', admit: 'admit|confess', decide: 'decide|resolve|make up your mind',
  accept: 'accept', refuse: 'refuse|decline',
};
const FEELS = /\byou (?:can[’']t help (?:but )?feel(?:ing)?|feel|are filled with|are overcome (?:with|by)) (?:a |an |the )?(?:\w+ )?(?:guilt\w*|sham\w*|ashamed|sorry|pity|sad\w*|grief|anger|angry|fury|furious|afraid|fear|dread|reliev\w*|relief|joy|happy|proud|pride|jealous\w*|love|affection|suspicio\w*|certain|convinced|sure|tempted|grateful|gratitude|embarrass\w*|nervous|uneas\w*|hope\w*|regret|pang|surge|wave|flicker|warmth)\b/i;

const outside = (text) => String(text).replace(/["“][^"”]*["”]/g, (q) => ' '.repeat(q.length));
const sentencesOf = (text) => String(text).match(/[^.!?…\n]+(?:[.!?…]+["”']?|(?=\n)|$)/g) || [];

/** Is this line made of the player's own words? */
function theirs(quote, action) {
  const q = words(quote); const a = words(action);
  if (!q.size) return quote.toLowerCase().split(/\W+/).filter(Boolean).every((w) => String(action).toLowerCase().includes(w));
  return [...q].filter((w) => a.has(w)).length / q.size >= 0.6;
}

/** What the reply gave the player's character that the player did not: the offending pieces, in order. */
export function spokenForPlayer(reply, action) {
  const text = String(reply || '').replace(/\[[A-Z_]+\b[^\]]*\]/g, ' ');
  const said = String(action || '');
  const out = [];
  for (const re of [AFTER, BEFORE]) for (const m of text.matchAll(re)) if (!theirs(m[1], said)) out.push(m[0].trim());
  for (const s of sentencesOf(outside(text))) {
    for (const [stem, forms] of Object.entries(DOES)) {
      if (!new RegExp(`${LED_BY}\\byou (?:\\w+ly )?(?:${forms})\\b`, 'i').test(s) || /\?\s*$/.test(s)) continue;
      if (new RegExp(`\\b(?:${forms}|${stem})\\w*`, 'i').test(said)) continue;
      out.push(s.trim());
    }
    if (FEELS.test(s) && !words(said).size) out.push(s.trim());
    else if (FEELS.test(s)) {
      const felt = words(s.match(FEELS)[0], new Set(['feel']));
      if (![...felt].some((w) => words(said).has(w))) out.push(s.trim());
    }
  }
  return [...new Set(out)];
}

/** The reply with those pieces taken out, when it was asked for twice and still has them. Never empty. */
export function withoutTheirVoice(reply, action) {
  let text = String(reply || '');
  for (const piece of spokenForPlayer(text, action)) {
    const at = text.indexOf(piece);
    if (at < 0) {
      // Found with its quotes blanked: take out the sentence that starts the same way.
      const s = sentencesOf(text).find((x) => outside(x).trim() === piece);
      if (s) text = text.replace(s, ' ');
    } else {
      const rest = text.slice(at + piece.length).match(/^[^.!?\n]*[.!?]?["”]?/)?.[0] || '';
      text = text.slice(0, at) + text.slice(at + piece.length + rest.length);
    }
  }
  text = text.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return text.replace(/\[[^\]]*\]/g, '').trim().length >= 20 ? text : String(reply || '');
}

export const VOICE_NOTE = (pieces) => `[ENGINE: your last reply to this is thrown away, because it spoke for the player's character: ${pieces.slice(0, 3).map((p) => `"${p.replace(/["“”[\]]/g, '\'').slice(0, 140)}"`).join(', ')}. Write it again with everything else the same. The player's character says only what the player wrote, and agrees to, feels and decides nothing the player did not write. How they say it is yours to tell. Where an answer is wanted from them, stop and leave it to the player.]`;

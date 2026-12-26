/**
 * The session's reckoning, read back in the DM's voice (EQ4, Zach 2026-12-24).
 *
 * The account comes from the one payment (xpService.payExperience). The DM tells it; what the DM
 * says is shown only if every number in it is the record's, everything that paid is in it, and a
 * level is spoken of only when one is owed. Otherwise the same account is said in plain words.
 */
const num = (n) => Number(n || 0).toLocaleString('en-US');
const end = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);
const SHARE = { full: 'the full award', half: 'half', 'a fifth': 'a fifth', part: 'a part' };

/** The account as short facts, for the DM. */
export function accountFacts(a) {
  return [
    ...a.entries.map((e) => (e.value ? `${e.title}: ${num(e.value)}. Why: ${e.why}` : `${e.title}: nothing. Why: ${e.why}`)),
    ...a.missed.map((m) => `${m.title}: nothing. Why: ${m.why}`),
    ...a.unfinished.map((t) => `${t}: nothing yet. Why: it is not finished; finishing it will earn all of it.`),
    a.total ? `TOTAL for the player character: ${num(a.total)}${a.total !== a.earned ? ` (it came to ${num(a.earned)}, rounded up to a clean number)` : ''}.` : 'TOTAL for the player character: nothing this time.',
    ...a.companions.map((c) => `${c.name}: ${num(c.xp)}, ${SHARE[c.share]}. Why: ${c.why}.${c.levelOwed ? ` ${c.name} has earned level ${c.levelOwed}.` : ''}`),
    a.levelOwed ? `The player character has earned level ${a.levelOwed}. It is taken between games, not now.` : a.atCap ? 'The player character is at the highest level there is; the experience is kept.' : 'No new level for the player character yet. Do not speak of levels for them.',
  ];
}

/** The same account in plain words, for when the DM's own cannot be had. */
export function plainAccount(a) {
  if (!a.entries.length && !a.missed.length && !a.unfinished.length) return 'Nothing was won or lost this time, so there is no experience to reckon up.';
  const out = a.entries.map((e) => `${end(e.title)} ${end(e.why)} ${e.value ? `${num(e.value)} experience.` : 'No experience for that.'}`);
  out.push(...a.missed.map((m) => `${end(m.title)} ${end(m.why)}`), ...a.unfinished.map((t) => `${end(t)} It is not finished, so it earns nothing yet. Go back and finish it, and all of it counts.`));
  out.push(a.total ? `That comes to ${num(a.total)} experience for you${a.total !== a.earned ? `, rounding ${num(a.earned)} up` : ''}.` : 'That leaves nothing to add this time.');
  out.push(...a.companions.map((c) => `${c.name} takes ${num(c.xp)}, ${SHARE[c.share]}: ${end(c.why)}${c.levelOwed ? ` ${c.name} has earned level ${c.levelOwed}.` : ''}`));
  if (a.levelOwed) out.push(`You have earned level ${a.levelOwed}. Take it before we play again.`);
  else if (a.atCap && a.total) out.push('You stand as high as anybody can for now. The experience is kept.');
  return out.join('\n');
}

/**
 * No experience from a sentence: the DM's "you gain 50 XP" is taken out of a reply before anybody
 * reads it. Markers are left alone, and so is experience in its everyday sense.
 */
export function withoutAwards(text) {
  const s = String(text || '');
  if (!/\bXP\b|experience points?|level(?:led|ed)? up|\blevel \d/i.test(s)) return s;
  const awards = (x) => /\b\d[\d,]* ?(?:XP|experience points?)\b|\b(?:XP|experience points?)\b|\byou(?:'ve| have)? (?:level(?:led|ed)? up|(?:now )?reach(?:ed)? level \d+|gain(?:ed)? a level)\b/i.test(x.replace(/\[[^\]]*\]/g, ''));
  return s.split(/(?<=[.!?]["”*)]*)(?=\s)|(?=\n)/).map((x) => (awards(x) ? (x.match(/\[[^\]]*\]/g) || []).join(' ') : x)).join('').trim();
}

export const TELL_SYSTEM = 'You are the Dungeon Master of a long-running tabletop game, talking to your one player as the session ends. Warm, plain and brief. You say only what the record says.';
export function tellAccountPrompt(a) {
  return `The session is over. Here is the record of what the party did and what each thing earned. It is complete and it is settled.
${accountFacts(a).map((f) => `- ${f}`).join('\n')}

Tell it back to the player across the table, speaking to them as "you": the evening as you remember it, one or two sentences for each thing in the order given, in your own words and not the record's, with why it was worth what it was and its number in digits ("that is worth 50"). Where something earned nothing, say so honestly and why. Then the total, then each companion by name with their number and the reason for it, then the new level if the record names one.
Use every number exactly as written, and no other number. Add no deed, no reward and no secret that is not in the record. Do not speak of an engine, a log, a record, awards, difficulty, markers, dice or rules. Plain sentences: no headings, no lists, no markers.`;
}

const DIGITS = /\d[\d,]*/g;
const numbers = (s) => (String(s).match(DIGITS) || []).map((n) => Number(n.replace(/,/g, '')));
/** The DM's telling if it is fit to be shown, else null. */
export function settleAccount(reply, a, strip = (s) => s) {
  const text = String(strip(String(reply || ''))).replace(/\[[^\]]*\]/g, '').replace(/[*_#]+/g, '').trim();
  if (text.length < 40) return null;
  if (/\b(?:engine|marker|benchmark|session log|DC ?\d+|difficulty class|database|record(?:ed)? says|\w+_\w+)\b/i.test(text)) return null;
  const facts = accountFacts(a).join('\n');
  const known = new Set(numbers(facts));
  const said = numbers(text);
  if (said.some((n) => !known.has(n))) return null;
  // A sum spelled out cannot be checked against the record.
  if (/\b(?:hundred|thousand)\b/i.test(text) && !/\b(?:hundred|thousand)\b/i.test(facts)) return null;
  const must = [...a.entries.map((e) => e.value), a.total, ...a.companions.map((c) => c.xp), a.levelOwed, ...a.companions.map((c) => c.levelOwed)].filter(Boolean);
  if (must.some((n) => !said.includes(n))) return null;
  if (a.companions.some((c) => !text.includes(c.name.split(' ')[0]))) return null;
  const owed = a.levelOwed || a.companions.some((c) => c.levelOwed) || a.atCap;
  if (!owed && /\blevel(?:s|ed|ing)?\b(?! (?:head|voice|gaze|ground|look|tone))/i.test(text)) return null;
  return text;
}

/**
 * The account in the DM's voice. `ask(system, prompt)` puts it to the DM; `check(text)` takes out
 * any name the player has not learned. Never throws: the plain account stands in.
 */
export async function tellAccount(a, { ask = null, strip, check = async (t) => t } = {}) {
  const plain = plainAccount(a);
  if (!ask || !a.entries.length) return { text: plain, byDm: false };
  try {
    const text = settleAccount(await ask(TELL_SYSTEM, tellAccountPrompt(a)), a, strip);
    if (text) return { text: await check(text), byDm: true };
    console.warn('[experience] the DM\'s reckoning did not match the record; it is said plainly');
  } catch (e) { console.warn('[experience] the DM could not be asked for the reckoning:', e.message); }
  return { text: plain, byDm: false };
}

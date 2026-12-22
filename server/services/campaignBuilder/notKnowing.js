/**
 * The engine's own "they do not know" lines (knowledge-scoping, Zach 2026-12-20).
 *
 * The meaning never changes: they do not know. Only the wording varies, in voice, with
 * no talk of records, rules or the game. Lines rotate in order per key (a campaign), so
 * the same line never comes twice running there. The rotation lives in memory: a
 * server restart starts it again from the first line (a known edge, stated in the report).
 */

/** Somebody spoken to does not know. `{n}` is their name. Builder's wording, for veto. */
export const SPOKEN = [
  '“That I do not know,” {n} says.',
  '“I couldn’t tell you,” {n} says.',
  '“I wouldn’t know,” {n} says.',
  '“That’s past what I know,” {n} says.',
  '“Can’t help you there. I don’t know,” {n} says.',
];

/** Nobody spoken to: the narrator tells the player nothing they know settles it. */
export const NARRATED = [
  'Nothing you know settles that.',
  'Nothing you have seen or heard answers that.',
  'You know of nothing that answers that.',
];

/** Spoken aloud, and the engine cannot tell to whom: it says so, in nobody's name (character-voices). */
export const UNHEARD = [
  'It is not plain whom you are asking.',
  'It is not plain who that question is for.',
];

/** The reply guard's last word, when a reply told what nobody knows. `{n}`: who was asked. */
export const GUARDED = [
  '{n} cannot tell you. It is not something they know.',
  '{n} cannot say. They do not know.',
  'There is no answer from {n}: it is not something they know.',
];

const last = new Map();

/** The next line of a list for this key: never the one given last time for the same key. */
export function rotate(list, key = 'all') {
  const k = `${list === SPOKEN ? 's' : list === NARRATED ? 'n' : list === UNHEARD ? 'u' : 'g'}:${key}`;
  const i = last.has(k) ? (last.get(k) + 1) % list.length : 0;
  last.set(k, i);
  return list[i];
}

/** "They do not know", as the engine speaks it: by `name` when somebody is asked, else narrated. */
export function notKnown(name, key = 'all') {
  return name ? rotate(SPOKEN, key).replace('{n}', name) : rotate(NARRATED, key);
}

/** Does this text hold any of the engine's "do not know" lines (any variant, anybody's name)? For tests and probes. */
export function isNotKnown(text) {
  const s = String(text || '');
  return [...SPOKEN, ...GUARDED].some((l) => {
    const [a, b] = l.split('{n}');
    return s.includes(a) && s.includes(b);
  }) || [...NARRATED, ...UNHEARD].some((l) => s.includes(l));
}

/** Forget the rotation (tests). */
export function resetNotKnown() { last.clear(); }

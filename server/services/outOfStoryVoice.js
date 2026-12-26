/**
 * What the DM says outside the story, made fit to be read (gameplay-systems-review).
 *
 * Used by the talks before play, the Prelude and the after-session page. The first safeguard is
 * what they are given: only what the player was shown or knows. This is the second: commands,
 * difficulty numbers, engine talk and unlearned item names are taken out of what comes back.
 */
import { stripMarkers } from './markerStrip.js';
import { withoutGuesses } from './tellFindsService.js';

/** `[NAME: Key="value" ...]` in a reply: this service's own small commands, never MARKER_SCHEMAS'. */
export function commandsIn(text, names) {
  const out = [];
  for (const [, name, body] of String(text || '').matchAll(/\[([A-Z][A-Z_]+)(?::([^\]]*))?\]/g)) {
    if (!names.includes(name)) continue;
    const fields = {};
    for (const [, k, quoted, bare] of (body || '').matchAll(/([A-Za-z_]+)\s*=\s*(?:["“”](.*?)["“”](?=\s*,?\s*[A-Za-z_]+\s*=|\s*$)|([^\s",]+))/g)) fields[k.toLowerCase()] = (quoted ?? bare ?? '').trim();
    out.push({ name, fields });
  }
  return out;
}

const NUMBERS = /\bDCs?\b|\bdifficulty class\b|\bdifficulty\b[^.!?\n]{0,20}\d|\b(?:beat|roll|need|get|score)s?\s+(?:a|an|at least|over|above)?\s*\d+\s*(?:or (?:higher|better|more|above))/i;
const MACHINE = /\b(?:marker|markers|engine|database|system prompt|json|language model|AI model|chapter record|ledger|unidentified)\b/i;
const sentences = (text) => String(text).split(/(?<=[.!?]["”*)]*)(?=\s)|(?=\n)/);

/** The reply as the player may read it. `given`: what was said to the DM and by the player. */
export async function fit(text, { characterId = null, given = '' } = {}) {
  let out = stripMarkers(String(text || '')).replace(/\[[A-Z][A-Z_]+(?::[^\]]*)?(?:\]|$)/g, '');
  out = sentences(out).filter((s) => !NUMBERS.test(s) && !MACHINE.test(s)).join('');
  out = out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return characterId ? withoutGuesses(out, { characterId, given }).catch(() => out) : out;
}

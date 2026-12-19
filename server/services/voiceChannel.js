/**
 * What the player sees of the voice besides the finished turn
 * (kimi-integration, 2026-12-18):
 *
 *  1. The writing as it arrives. A browser subscribes to a session's stream
 *     (GET /api/dm-session/:id/stream, server-sent events); the turn route
 *     publishes the reply text as the model writes it. DISPLAY ONLY: markers
 *     are stripped from it and a half-written bracket is held back, and
 *     nothing mechanical ever reads it — markers are parsed from the finished
 *     reply, exactly as before. The finished turn's narrative replaces it.
 *
 *  2. Plain out-of-character notes, when the turn was told by the fallback
 *     voice or a paid limit was reached. Queued per session by llm.js and
 *     returned on the turn's response as `voiceNotes`. No model names,
 *     provider names or computing language (the creator immersion rule).
 */

import { stripMarkers } from './markerStrip.js';

// ── Plain notes ───────────────────────────────────────────────────────────
export const NOTE_TEXT = Object.freeze({
  no_key: 'Your usual storyteller is not set up on this computer yet, so the stand-in storyteller is telling the tale for now. Nothing is lost.',
  unreachable: 'Your usual storyteller could not be reached for that turn, so the stand-in storyteller told it. Nothing is lost.',
  ceiling: "This month's storytelling allowance is used up, so the stand-in storyteller carries on until next month.",
});

const notes = new Map(); // sessionId -> Set(reason)

export function noteVoice(sessionId, reason) {
  if (sessionId == null || !NOTE_TEXT[reason]) return;
  const key = String(sessionId);
  if (!notes.has(key)) notes.set(key, new Set());
  notes.get(key).add(reason);
}

/** The session's queued notes as player text, cleared. */
export function takeVoiceNotes(sessionId) {
  const key = String(sessionId);
  const set = notes.get(key);
  notes.delete(key);
  return set ? [...set].map((r) => NOTE_TEXT[r]) : [];
}

// ── The writing as it arrives ─────────────────────────────────────────────
const subscribers = new Map(); // sessionId -> Set(res)

export function subscribe(sessionId, res) {
  const key = String(sessionId);
  if (!subscribers.has(key)) subscribers.set(key, new Set());
  subscribers.get(key).add(res);
  return () => {
    const set = subscribers.get(key);
    if (!set) return;
    set.delete(res);
    if (!set.size) subscribers.delete(key);
  };
}

export function hasSubscribers(sessionId) {
  return (subscribers.get(String(sessionId))?.size || 0) > 0;
}

/** Text fit to show while it is still being written. */
export function displayText(raw) {
  let s = String(raw || '')
    .replace(/<think>[\s\S]*?(<\/think>|$)/gi, '')
    .replace(/<thinking>[\s\S]*?(<\/thinking>|$)/gi, '');
  s = stripMarkers(s) || '';
  // A bracket still open may be a marker being written: hold it back.
  const open = s.lastIndexOf('[');
  if (open >= 0 && s.indexOf(']', open) < 0) s = s.slice(0, open);
  return s.trimEnd();
}

function send(sessionId, event, data) {
  const set = subscribers.get(String(sessionId));
  if (!set) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of set) {
    try { res.write(frame); } catch { /* a closed tab */ }
  }
}

/**
 * A throttled publisher for one call: returns onDelta(textSoFar) for the
 * provider, and done() to send the last frame. At most one frame per 120 ms.
 */
export function streamTo(sessionId) {
  let last = 0;
  let pending = null;
  let timer = null;
  const flush = () => {
    timer = null;
    if (pending == null) return;
    send(sessionId, 'writing', { text: displayText(pending) });
    pending = null;
    last = Date.now();
  };
  return {
    onDelta(text) {
      pending = text;
      const wait = 120 - (Date.now() - last);
      if (wait <= 0) flush();
      else if (!timer) timer = setTimeout(flush, wait);
    },
    done() {
      if (timer) clearTimeout(timer);
      flush();
      send(sessionId, 'done', {});
    },
  };
}

export default { NOTE_TEXT, noteVoice, takeVoiceNotes, subscribe, hasSubscribers, displayText, streamTo };

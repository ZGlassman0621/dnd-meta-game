/**
 * What the player was shown (audit B1).
 *
 * The turn's reply on screen is not what the history stores: markers are
 * stripped, and the engine's own ⚙ and 🎲 lines are added. The history also
 * carries notes for the DM that the player must never see. So the text is kept
 * as shown, in dm_sessions.play_log, and returning to a session reads it back.
 *
 * Entries: { role: 'user' | 'assistant' | 'note', content, dice? }.
 */
import { dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { stripMarkers } from './markerStrip.js';

/**
 * Text the engine wrote for the DM and stored under the player's role. Only the
 * message history holds these; the transcript has the player's own words, which
 * may well open with a bracket.
 */
const isEngineNote = (text) => /^\s*\[(?!OOC\b)/i.test(text);

/**
 * A session from before the log: rebuilt from the transcript, or from the
 * message history when there is none. The first user message is the engine's
 * opening instruction, never the player's words.
 */
function rebuilt(session) {
  const transcript = safeParse(session.transcript, []);
  const fromTranscript = Array.isArray(transcript) && transcript.length > 0;
  const source = fromTranscript ? transcript : safeParse(session.messages, []);
  const spoken = (Array.isArray(source) ? source : []).filter((m) => m && m.role !== 'system' && typeof m.content === 'string');
  if (spoken[0]?.role === 'user') spoken.shift();
  return spoken
    .filter((m) => m.role === 'assistant' || fromTranscript || !isEngineNote(m.content))
    .map((m) => ({ role: m.role, content: m.role === 'assistant' ? stripMarkers(m.content) : m.content }))
    .filter((m) => m.content.trim());
}

/** The story so far, as the player saw it. `session` is a dm_sessions row. */
export function displayMessages(session) {
  const log = safeParse(session?.play_log, null);
  return Array.isArray(log) ? log : rebuilt(session || {});
}

/** Add entries to what the player has been shown. Never throws: the turn is already saved. */
export async function appendPlayLog(sessionId, entries) {
  const list = (entries || []).filter((e) => e && String(e.content || '').trim());
  if (!list.length) return;
  try {
    const row = await dbGet('SELECT play_log FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!row) return;
    await dbRun('UPDATE dm_sessions SET play_log = ? WHERE id = ?',
      [JSON.stringify([...(safeParse(row.play_log, null) || []), ...list]), sessionId]);
  } catch (err) {
    console.error('[play-log] append failed (non-fatal):', err.message);
  }
}

/** Start the log of an older session from its rebuilt story, before this turn is added to its history. */
export async function ensurePlayLog(session) {
  if (session.play_log) return;
  try {
    await dbRun('UPDATE dm_sessions SET play_log = ? WHERE id = ? AND play_log IS NULL', [JSON.stringify(rebuilt(session)), session.id]);
  } catch (err) {
    console.error('[play-log] start failed (non-fatal):', err.message);
  }
}

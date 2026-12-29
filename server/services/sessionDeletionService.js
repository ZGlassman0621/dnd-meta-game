/**
 * Removing a play session for good (audit B7).
 *
 * Several tables point at dm_sessions without a cascade, so a bare DELETE
 * failed after real play. Everything happens in one transaction: it all goes,
 * or nothing does. tests/audit-fixes-server.test.js reads the schema and fails
 * when a new table points at dm_sessions and is not handled here.
 */
import db from '../database.js';
import { forgetSession } from './experienceLogService.js';

/** Rows that are the session's own record, and go with it. */
export const SESSION_OWNED = ['npc_conversations', 'session_message_summaries', 'story_chronicles', 'dm_mode_chronicles'];
/** Rows that outlive the session and only forget which one it was. */
export const SESSION_LINKS = [
  ['companions', 'recruited_session_id'],
  ['canon_facts', 'source_session_id'],
  ['table_talks', 'session_id'], // the meeting it opened on still stands, for the next one
  ['errands', 'session_id'],
  ['journal_entries', 'session_id'],
  // What was asked, done and said between people stands, like the facts of it.
  ['social_attempts', 'session_id'],
  ['person_bonds', 'session_id'],
  ['conversation_log', 'session_id'],
  // companions-systems-review: who was asked, what soured, who is bound to whom: it happened between people.
  ...['recruitment_asks', 'companion_strains', 'companion_signs', 'relationship_ties', 'children', 'companion_advice', 'companion_level_choices', 'companion_deaths'].map((t) => [t, 'session_id']),
];

/** @returns {Promise<boolean>} false when there is no such session */
export async function deleteSession(sessionId) {
  const tx = await db.transaction('write');
  try {
    // News told in a session that never happened is still waiting to be told.
    await tx.execute({
      sql: "UPDATE narrative_queue SET status = 'pending', delivered_at = NULL, delivered_in_session_id = NULL WHERE delivered_in_session_id = ?",
      args: [sessionId],
    });
    for (const [table, column] of SESSION_LINKS) {
      await tx.execute({ sql: `UPDATE ${table} SET ${column} = NULL WHERE ${column} = ?`, args: [sessionId] });
    }
    for (const table of SESSION_OWNED) await tx.execute({ sql: `DELETE FROM ${table} WHERE session_id = ?`, args: [sessionId] });
    // What it earned goes with it; what it was paid stays paid.
    await forgetSession(tx, sessionId);
    const r = await tx.execute({ sql: 'DELETE FROM dm_sessions WHERE id = ?', args: [sessionId] });
    await tx.commit();
    return Number(r.rowsAffected) > 0;
  } catch (e) {
    await tx.rollback().catch(() => {});
    throw e;
  }
}

// Migration 135: audit fixes (docs/pm/audit-fixes, 2026-12-21).
//
//   dm_sessions.play_log         what the player was shown, entry by entry (JSON array
//                                of { role, content, dice? }), so returning to a session
//                                shows the same text as live play (B1). NULL on older
//                                sessions; playLogService rebuilds those from the transcript.
//   dm_sessions.history_cleared  the player cleared this adventure from Past Adventures
//                                (B7). The row stays: the chronicle and canon hang on it.
//   session_holdings_log         every change to the player's pack or purse while a session
//                                is active, written by a trigger so no writer can forget
//                                (W1). Session end reads it so nothing changes hands twice.
//                                kind 'change'    the trigger's row, before and after
//                                kind 'trade'     coin a shop deal netted off (old_cp)
//                                kind 'untracked' a session already open when this ran:
//                                                 its earlier changes are unknown
//
// NOTE for a later migration that rebuilds `characters`: dropping the table drops its
// trigger. Recreate session_holdings_watch with it.
//
// Additive. Runner convention: up(db) + db.execute only. Idempotent.
export async function up(db) {
  const cols = (await db.execute('PRAGMA table_info(dm_sessions)')).rows.map((r) => r.name ?? r[1]);
  if (!cols.includes('play_log')) await db.execute('ALTER TABLE dm_sessions ADD COLUMN play_log TEXT');
  if (!cols.includes('history_cleared')) await db.execute('ALTER TABLE dm_sessions ADD COLUMN history_cleared INTEGER NOT NULL DEFAULT 0');

  await db.execute(`
    CREATE TABLE IF NOT EXISTS session_holdings_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES dm_sessions(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'change' CHECK(kind IN ('change', 'trade', 'untracked')),
      old_inventory TEXT,
      new_inventory TEXT,
      old_cp INTEGER NOT NULL DEFAULT 0,
      new_cp INTEGER NOT NULL DEFAULT 0
    )
  `);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_session_holdings_log ON session_holdings_log(session_id)');
  await db.execute(`
    INSERT INTO session_holdings_log (session_id, kind)
    SELECT id, 'untracked' FROM dm_sessions
     WHERE status IN ('active', 'paused')
       AND id NOT IN (SELECT session_id FROM session_holdings_log)
  `);

  const cp = (row) => `(COALESCE(${row}.gold_gp, 0) * 100 + COALESCE(${row}.gold_sp, 0) * 10 + COALESCE(${row}.gold_cp, 0))`;
  await db.execute(`
    CREATE TRIGGER IF NOT EXISTS session_holdings_watch
    AFTER UPDATE OF inventory, gold_gp, gold_sp, gold_cp ON characters
    WHEN (OLD.inventory IS NOT NEW.inventory OR ${cp('OLD')} <> ${cp('NEW')})
     AND EXISTS (SELECT 1 FROM dm_sessions WHERE character_id = NEW.id AND status = 'active')
    BEGIN
      INSERT INTO session_holdings_log (session_id, old_inventory, new_inventory, old_cp, new_cp)
      SELECT MAX(id), OLD.inventory, NEW.inventory, ${cp('OLD')}, ${cp('NEW')}
        FROM dm_sessions WHERE character_id = NEW.id AND status = 'active';
    END
  `);
}

export async function down() {
  // Additive columns and a log; a rollback leaves them in place (repo convention).
}

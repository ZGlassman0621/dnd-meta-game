// Migration 144: experience is earned in play (experience-systems-review, Zach 2026-12-24).
// One row for each accomplishment, written when it happens and paid once at session end;
// one row for each Heroic Inspiration the DM awards. Additive, idempotent.
const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => (r.name ?? r[1]) === column);

export async function up(db) {
  // state: open = a fight not finished; earned = waiting for session end; paid; missed = said, worth
  // nothing; folded = a quiet entry in a session that earned more than quiet.
  await db.execute(`CREATE TABLE IF NOT EXISTS session_accomplishments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    session_id INTEGER,
    opened_session_id INTEGER,
    paid_session_id INTEGER,
    source_key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('fight', 'bypass', 'social', 'exploration', 'discovery', 'trap', 'survival', 'quest', 'quiet', 'adventure')),
    title TEXT NOT NULL,
    why TEXT NOT NULL,
    difficulty TEXT CHECK(difficulty IN ('Easy', 'Medium', 'Hard', 'Deadly')),
    raised_from TEXT,
    level INTEGER NOT NULL,
    value INTEGER NOT NULL DEFAULT 0,
    companions_json TEXT NOT NULL DEFAULT '[]',
    detail_json TEXT NOT NULL DEFAULT '{}',
    place TEXT,
    state TEXT NOT NULL DEFAULT 'earned' CHECK(state IN ('open', 'earned', 'paid', 'missed', 'folded')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(character_id, source_key)
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_accomplishments_state ON session_accomplishments(character_id, state)');
  await db.execute(`CREATE TABLE IF NOT EXISTS inspiration_awards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    session_id INTEGER,
    earned_by TEXT NOT NULL,
    held_by TEXT,
    reason TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // Why somebody in the party is not with it (status 'absent').
  if (!(await has(db, 'companions', 'absent_why'))) await db.execute('ALTER TABLE companions ADD COLUMN absent_why TEXT');
}

export async function down() {
  // Additive tables and a column; a rollback leaves them in place (repo convention).
}

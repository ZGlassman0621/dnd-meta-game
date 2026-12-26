// Migration 145: the loop itself (gameplay-systems-review, Zach 2026-12-26).
//
//   table_talks       a talk with the Dungeon Master outside the story: Session 0, and the
//                     meeting before every session. The words, the recap, where play picks up.
//   table_agreements  what was agreed there. It holds from then on and changes nothing already played.
//   hero_story        the life before the adventure: from Session 0 and from the Prelude as played.
//                     A 'thread' is a personal hook, seeded and never the main adventure.
//   played_preludes   the short opening played before the campaign.
//   errands           what somebody was sent to do: when they left, when they are back, how it went.
//   hook_lives        what becomes of a job while time passes, sealed when it was first heard of.
//   other_bands       who else is about to do such work. On record before they do any.
//   journal_entries   the player's own words about their character, kept as written.
//   last_long_rest_hour  when a long rest last ended (one in 24 hours).
//   last_played_at       when a session was last really played.
//
// Additive, idempotent. Everything cascades with its character and campaign.
const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => (r.name ?? r[1]) === column);
const OWNER = `character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE`;

export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS table_talks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ${OWNER},
    kind TEXT NOT NULL CHECK(kind IN ('session_zero', 'before_play')),
    session_id INTEGER,
    state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open', 'closed')),
    messages_json TEXT NOT NULL DEFAULT '[]',
    recap TEXT,
    proposal_json TEXT,
    agreed_json TEXT,
    closed_by TEXT,
    game_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    closed_at TEXT
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_table_talks ON table_talks(character_id, state)');
  await db.execute(`CREATE TABLE IF NOT EXISTS table_agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ${OWNER},
    talk_id INTEGER,
    kind TEXT NOT NULL CHECK(kind IN ('ruling', 'system', 'direction', 'correction')),
    words TEXT NOT NULL,
    in_story TEXT,
    state TEXT NOT NULL DEFAULT 'standing' CHECK(state IN ('standing', 'withdrawn')),
    told INTEGER NOT NULL DEFAULT 0,
    game_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS hero_story (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ${OWNER},
    kind TEXT NOT NULL CHECK(kind IN ('person', 'home', 'upbringing', 'craft', 'reason', 'keepsake', 'event', 'thread')),
    name TEXT,
    words TEXT NOT NULL,
    source TEXT NOT NULL CHECK(source IN ('session_zero', 'prelude', 'journal')),
    state TEXT NOT NULL DEFAULT 'told' CHECK(state IN ('told', 'seeded', 'surfaced', 'taken_up', 'let_lie', 'settled')),
    surfaced_session INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(character_id, campaign_id, kind, words)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS played_preludes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ${OWNER},
    state TEXT NOT NULL DEFAULT 'playing' CHECK(state IN ('playing', 'done', 'skipped')),
    messages_json TEXT NOT NULL DEFAULT '[]',
    ask_json TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    ended_at TEXT,
    UNIQUE(character_id, campaign_id)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS errands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ${OWNER},
    session_id INTEGER,
    who TEXT NOT NULL,
    companion_id INTEGER,
    task TEXT NOT NULL,
    place TEXT,
    item TEXT,
    quantity INTEGER NOT NULL DEFAULT 1,
    coin_cp INTEGER NOT NULL DEFAULT 0,
    left_hour INTEGER NOT NULL,
    due_hour INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'out' CHECK(state IN ('out', 'back', 'failed')),
    outcome TEXT,
    detail_json TEXT NOT NULL DEFAULT '{}',
    told INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_errands ON errands(campaign_id, state)');
  await db.execute(`CREATE TABLE IF NOT EXISTS other_bands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('band', 'guild', 'faction')),
    known_for TEXT NOT NULL,
    since_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(campaign_id, name)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS hook_lives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_quest_id INTEGER NOT NULL UNIQUE REFERENCES chapter_quests(id) ON DELETE CASCADE,
    giver_npc_id INTEGER,
    giver TEXT,
    promised TEXT,
    offered_day INTEGER NOT NULL,
    ruled_by TEXT NOT NULL DEFAULT 'judgment' CHECK(ruled_by IN ('judgment', 'chapter')),
    nature TEXT CHECK(nature IN ('urgent', 'pressing', 'patient')),
    judged_json TEXT,
    judge_tries INTEGER NOT NULL DEFAULT 0,
    next_day INTEGER,
    band_id INTEGER,
    fate TEXT NOT NULL DEFAULT 'open' CHECK(fate IN ('open', 'expired', 'done_by_others')),
    fate_day INTEGER,
    consequence TEXT,
    soured INTEGER NOT NULL DEFAULT 0,
    opinion TEXT,
    untold TEXT,
    heard_day INTEGER,
    heard_from TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_hook_lives ON hook_lives(campaign_id, fate)');
  await db.execute(`CREATE TABLE IF NOT EXISTS journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ${OWNER},
    session_id INTEGER,
    words TEXT NOT NULL,
    read_in_talk INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  for (const table of ['characters', 'companions']) if (!(await has(db, table, 'last_long_rest_hour'))) await db.execute(`ALTER TABLE ${table} ADD COLUMN last_long_rest_hour INTEGER`);
  if (!(await has(db, 'dm_sessions', 'last_played_at'))) await db.execute('ALTER TABLE dm_sessions ADD COLUMN last_played_at TEXT');
}

export async function down() {
  // Additive tables and columns; a rollback leaves them in place (repo convention).
}

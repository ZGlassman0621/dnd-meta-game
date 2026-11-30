// Migration 123: the rolling chapter build (docs/pm/campaign-rolling-build, 2026-11-30).
//
//   campaign_events     the ledger: what the engine saw happen. Append-only (a
//                       trigger refuses updates); a row goes only with its campaign.
//   open_threads        what later chapters owe the earlier ones, with a status
//   chapter_threads     which chapter referenced, closed or carried which thread
//   campaign_skeletons  the rolled skeleton of every chapter ahead, and the outline
//                       it came from. Never on campaigns: that row goes to the page,
//                       and the skeleton says who holds a secret.
//   chapter_builds      how each later chapter's build went
//   spoken_promises     a promise the DM says the player made, until the player
//                       says whether they did
//
// A person's motivation is public text and reaches the DM for everyone. Motivations
// stored with a secret before this job are copied out; the secret stays where it is.
//
// Runner convention: up(db) + db.execute only. Idempotent.
async function addColumn(db, table, col, ddl) {
  const cols = await db.execute(`PRAGMA table_info(${table})`);
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await addColumn(db, 'chapter_places', 'destroyed', 'destroyed INTEGER NOT NULL DEFAULT 0');

  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_number INTEGER,
    event_key TEXT NOT NULL,
    type TEXT NOT NULL,
    audience TEXT NOT NULL CHECK(audience IN ('public', 'person', 'secret')),
    audience_json TEXT NOT NULL DEFAULT '[]',
    basis TEXT NOT NULL CHECK(basis IN ('fact', 'told', 'agreed')),
    subject_kind TEXT,
    subject_id INTEGER,
    subject_name TEXT,
    npc_id INTEGER,
    detail_json TEXT NOT NULL DEFAULT '{}',
    game_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(campaign_id, event_key)
  )`);
  await db.execute(`CREATE TRIGGER IF NOT EXISTS campaign_events_append_only
    BEFORE UPDATE ON campaign_events BEGIN SELECT RAISE(ABORT, 'campaign_events is append-only'); END`);

  await db.execute(`CREATE TABLE IF NOT EXISTS open_threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    slot_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('antagonist', 'secret', 'situation', 'hook', 'debt', 'promise')),
    audience TEXT NOT NULL CHECK(audience IN ('public', 'person', 'secret')),
    label TEXT NOT NULL,
    npc_id INTEGER,
    secret_id INTEGER,
    opened_chapter INTEGER NOT NULL,
    earliest_chapter INTEGER,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved')),
    resolution TEXT,
    resolved_chapter INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(campaign_id, slot_id)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS chapter_threads (
    chapter_id INTEGER NOT NULL REFERENCES campaign_chapters(id) ON DELETE CASCADE,
    thread_id INTEGER NOT NULL REFERENCES open_threads(id) ON DELETE CASCADE,
    campaign_id INTEGER NOT NULL,
    chapter_use TEXT NOT NULL CHECK(chapter_use IN ('referenced', 'closes', 'carried')),
    earliest_chapter INTEGER,
    PRIMARY KEY (chapter_id, thread_id)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_skeletons (
    campaign_id INTEGER PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
    skeleton_json TEXT NOT NULL,
    outline_json TEXT NOT NULL
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS chapter_builds (
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('building', 'ready', 'failed')),
    error TEXT,
    seed TEXT,
    ms INTEGER,
    detail_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (campaign_id, number)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS spoken_promises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL,
    npc_id INTEGER NOT NULL,
    npc_name TEXT NOT NULL,
    promise TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'asked' CHECK(state IN ('asked', 'agreed', 'denied', 'kept')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_open_threads_open ON open_threads(campaign_id, status)');

  await db.execute(`UPDATE chapter_people SET motivation = (
      SELECT json_extract(s.payload_json, '$.motivation') FROM campaign_secrets s
       WHERE s.chapter_id = chapter_people.chapter_id AND s.person_slot_id = chapter_people.slot_id LIMIT 1)
    WHERE motivation IS NULL AND EXISTS (SELECT 1 FROM campaign_secrets s
       WHERE s.chapter_id = chapter_people.chapter_id AND s.person_slot_id = chapter_people.slot_id)`);
}

export async function down(db) {
  // Additive tables and columns; a rollback leaves them in place (repo convention).
}

// Migration 124: adventures read from documents (docs/pm/campaign-seed-ingestion, 2026-11-30).
//
//   library_outlines   one validated outline per adventure. Structured facts only:
//                      the document itself is not kept (only one-way hashes of
//                      its wording, so a build can tell when it is repeated), and no
//                      secret is in here.
//   library_secrets    the secrets a document states, apart from its outline. Read
//                      by the campaign build alone, which plants them in campaign_secrets.
//   library_ingest_log how each reading went: failure names, counts and timings.
//                      Never any text a document held or a model wrote.
//
// Nothing in a campaign refers to a library row: a campaign holds its own rows, so
// an outline can be deleted without touching the campaigns built from it.
//
// Two columns for what a quest, and a way of asking, want of the player.
//
// Runner convention: up(db) + db.execute only. Idempotent.
async function addColumn(db, table, col, ddl) {
  const cols = await db.execute(`PRAGMA table_info(${table})`);
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await addColumn(db, 'chapter_quests', 'content_tags_json', "content_tags_json TEXT NOT NULL DEFAULT '[]'");
  await addColumn(db, 'quest_approaches', 'demands_json', "demands_json TEXT NOT NULL DEFAULT '[]'");

  await db.execute(`CREATE TABLE IF NOT EXISTS library_outlines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    source TEXT NOT NULL,
    source_sha256 TEXT NOT NULL UNIQUE,
    source_chars INTEGER NOT NULL,
    era_tags_json TEXT NOT NULL DEFAULT '[]',
    region_tags_json TEXT NOT NULL DEFAULT '[]',
    level_min INTEGER NOT NULL,
    level_max INTEGER NOT NULL,
    chapter_count INTEGER NOT NULL DEFAULT 1,
    outline_json TEXT NOT NULL,
    prose_hashes_json TEXT NOT NULL DEFAULT '[]',
    ingested_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS library_secrets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    outline_id INTEGER NOT NULL REFERENCES library_outlines(id) ON DELETE CASCADE,
    holder TEXT NOT NULL,
    tier TEXT NOT NULL CHECK(tier IN ('significant', 'minor')),
    secret_text TEXT NOT NULL
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS library_ingest_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    source_sha256 TEXT,
    source_chars INTEGER,
    ok INTEGER NOT NULL,
    code TEXT,
    model TEXT,
    model_digest TEXT,
    ms INTEGER,
    detail_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
}

export async function down(db) {
  // Additive tables and columns; a rollback leaves them in place (repo convention).
}

// Migration 122: the campaign fill job (docs/pm/campaign-fill, 2026-11-30).
//
// campaign_fill_log: one row per planner call and one per filled slot, with
// failure names and timings. Never any text a model wrote.
//
// Four columns hold model-written pieces that had nowhere to go: an approach's
// method, a quest's and a place's checks, and the motivation of a person who has
// no secret. Nothing in play reads them yet (see the job's report). A
// secret-holder's motivation stays in campaign_secrets, as it was.
//
// Runner convention: up(db) + db.execute only. Idempotent.
async function addColumn(db, table, col, ddl) {
  const cols = await db.execute(`PRAGMA table_info(${table})`);
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await addColumn(db, 'quest_approaches', 'method', 'method TEXT');
  await addColumn(db, 'chapter_quests', 'checks_json', "checks_json TEXT NOT NULL DEFAULT '[]'");
  await addColumn(db, 'chapter_places', 'checks_json', "checks_json TEXT NOT NULL DEFAULT '[]'");
  await addColumn(db, 'chapter_people', 'motivation', 'motivation TEXT');
  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_fill_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    build_seed TEXT NOT NULL,
    chapter INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('call', 'fill')),
    purpose TEXT,
    slot_type TEXT NOT NULL,
    slot_id TEXT,
    field TEXT,
    source TEXT,
    attempts INTEGER,
    detail_json TEXT NOT NULL DEFAULT '{}',
    seed INTEGER,
    temperature REAL,
    num_ctx INTEGER,
    model TEXT,
    model_digest TEXT,
    ms INTEGER,
    prompt_tokens INTEGER,
    output_tokens INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
}

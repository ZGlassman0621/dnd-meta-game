// Migration 141: combat-decisions-followup (docs/pm/combat-decisions-followup, 2026-12-24).
//
//   world_rulings    improvised-action precedents, held for the world rather than one hero.
//                    combat_rulings' rows are carried over and that table is dropped.
//                    An adjustment is a new row that supersedes an older one from the next session.
//   reaction_rolls   place (where they were met) and why (what changed their feeling)
//
// Runner convention: up(db) + db.execute only. Additive apart from the carry-over, idempotent.
async function addColumn(db, table, col, ddl) {
  const names = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await addColumn(db, 'reaction_rolls', 'place', 'place TEXT');
  await addColumn(db, 'reaction_rolls', 'why', 'why TEXT');

  await db.execute(`CREATE TABLE IF NOT EXISTS world_rulings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER,
    situation TEXT NOT NULL,
    check_name TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    effect_json TEXT NOT NULL,
    times_used INTEGER NOT NULL DEFAULT 1,
    made_session_id INTEGER,
    supersedes_id INTEGER,
    adjustment TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  const old = (await db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'combat_rulings'")).rows.length;
  if (old) {
    await db.execute(`INSERT INTO world_rulings (campaign_id, situation, check_name, difficulty, effect_json, times_used, created_at)
      SELECT campaign_id, situation, check_name, difficulty, effect_json, times_used, created_at FROM combat_rulings`);
    await db.execute('DROP TABLE combat_rulings');
  }
}

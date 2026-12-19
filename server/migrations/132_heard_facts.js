// Migration 132: general fact intake (docs/pm/fact-intake-build, 2026-12-19).
//
//   heard_facts   what was said, done (as the player told it) or indicated in play,
//                 as the engine admitted it from a model's proposal: who said it,
//                 who heard it, when. Never established fact: basis is 'said',
//                 'did' or 'indicated', and nothing reads a row as true.
//   heard_intake  one row per turn the intake looked at: what it did, counts only,
//                 the refusal reasons (no words), its cost. A turn with no row was
//                 never captured, and the old word rules still carry it.
//
// Additive: two new tables. Runner convention: up(db) + db.execute only. Idempotent.
export async function up(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS heard_facts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      session_id INTEGER NOT NULL,
      turn_index INTEGER NOT NULL,
      line_hash TEXT NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('player', 'person')),
      speaker_npc_id INTEGER,
      speaker_name TEXT NOT NULL,
      basis TEXT NOT NULL CHECK(basis IN ('said', 'did', 'indicated')),
      text TEXT NOT NULL,
      keys_json TEXT NOT NULL DEFAULT '[]',
      hearers_json TEXT NOT NULL,
      private INTEGER NOT NULL DEFAULT 0,
      private_by TEXT,
      game_day INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_heard_facts_campaign ON heard_facts(campaign_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_heard_facts_session ON heard_facts(session_id, turn_index)');
  await db.execute(`
    CREATE TABLE IF NOT EXISTS heard_intake (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL,
      session_id INTEGER NOT NULL,
      turn_index INTEGER NOT NULL,
      status TEXT NOT NULL,
      proposed INTEGER NOT NULL DEFAULT 0,
      admitted INTEGER NOT NULL DEFAULT 0,
      refused_json TEXT NOT NULL DEFAULT '[]',
      cost_usd REAL NOT NULL DEFAULT 0,
      latency_ms INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(session_id, turn_index)
    )
  `);
}

export async function down(db) {
  await db.execute('DROP TABLE IF EXISTS heard_intake');
  await db.execute('DROP INDEX IF EXISTS idx_heard_facts_session');
  await db.execute('DROP INDEX IF EXISTS idx_heard_facts_campaign');
  await db.execute('DROP TABLE IF EXISTS heard_facts');
}

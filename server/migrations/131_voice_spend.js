// Migration 131: the main voice's spend meter (docs/pm/kimi-integration, 2026-12-18).
//
//   voice_spend  one row per paid call to the main voice: tokens as the provider
//                reported them, the cost priced from them, latency, thinking
//                effort, and the month it counts against. Kept apart from
//                ai_call_log, which is pruned; a month's total must not shrink.
//
// Additive: a new table. Runner convention: up(db) + db.execute only. Idempotent.
export async function up(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS voice_spend (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      month TEXT NOT NULL,
      session_id INTEGER,
      role TEXT NOT NULL,
      purpose TEXT,
      effort TEXT,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      cached_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cost_usd REAL NOT NULL DEFAULT 0,
      latency_ms INTEGER,
      outcome TEXT NOT NULL DEFAULT 'ok'
    )
  `);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_voice_spend_month ON voice_spend(month)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_voice_spend_session ON voice_spend(session_id)');
}

export async function down(db) {
  await db.execute('DROP INDEX IF EXISTS idx_voice_spend_session');
  await db.execute('DROP INDEX IF EXISTS idx_voice_spend_month');
  await db.execute('DROP TABLE IF EXISTS voice_spend');
}

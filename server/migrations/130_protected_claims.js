// Migration 130: claims beside facts (docs/pm/invention-fix, 2026-12-16).
//
//   campaign_facts.basis         'fact' (every row so far), or 'rumor', 'gossip', 'lie'
//   campaign_facts.core_fact_id  the recorded fact a rumor leads to, or a lie covers
//
// Additive: two columns, no row changed but by the column default.
//
// Runner convention: up(db) + db.execute only. Idempotent.
export async function up(db) {
  const cols = (await db.execute('PRAGMA table_info(campaign_facts)')).rows.map((r) => r.name ?? r[1]);
  if (!cols.includes('basis')) await db.execute("ALTER TABLE campaign_facts ADD COLUMN basis TEXT NOT NULL DEFAULT 'fact' CHECK(basis IN ('fact', 'rumor', 'gossip', 'lie'))");
  if (!cols.includes('core_fact_id')) await db.execute('ALTER TABLE campaign_facts ADD COLUMN core_fact_id INTEGER');
}

export async function down() {
  // Additive columns; a rollback leaves them in place (repo convention).
}

// Migration 126: species trait choices (creator-polish-round-2, 2026-12-02).
//
// A species trait that says "choose" (dragon type, artisan's tool, a skill
// from your people) needs somewhere to keep the pick. JSON, shape in
// client/src/data/speciesChoices.js. NULL means no pick stored: existing
// characters start NULL and nothing is filled in for them.
//
// Runner convention: up(db) + db.execute only, inside the runner's
// transaction. Idempotent through PRAGMA table_info.
export async function up(db) {
  const cols = await db.execute('PRAGMA table_info(characters)');
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes('species_choices_json')) {
    await db.execute('ALTER TABLE characters ADD COLUMN species_choices_json TEXT');
  }
}

export async function down(_db) {
  // Additive column; a rollback leaves it in place (repo convention).
}

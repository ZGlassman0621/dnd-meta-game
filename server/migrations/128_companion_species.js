// Migration 128: species traits on companions (species-trait-mechanics,
// 2026-12-02).
//
// companions.species_choices_json: a companion's species picks (lineage,
// ancestry, legacy), same shape as characters.species_choices_json.
// companions.species_uses_json: free casts and trait uses spent (shape in
// server/services/speciesMagicService.js).
//
// Additive. No stored HP, speed or spell list is touched.
//
// Runner convention: up(db) + db.execute only, inside the runner's
// transaction. Idempotent.
export async function up(db) {
  const cols = await db.execute('PRAGMA table_info(companions)');
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  for (const column of ['species_choices_json', 'species_uses_json']) {
    if (!names.includes(column)) await db.execute(`ALTER TABLE companions ADD COLUMN ${column} TEXT`);
  }
}

export async function down(_db) {
  // Additive columns; a rollback leaves them (repo convention).
}

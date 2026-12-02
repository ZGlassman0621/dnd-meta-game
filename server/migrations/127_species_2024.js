// Migration 127: the 2024 species rebuild (species-2024-rebuild, 2026-12-02).
//
// species_uses_json: the free casts spent from species, lineage and legacy
// spells (shape in server/services/speciesMagicService.js).
//
// Two stored picks are carried to where the rebuilt species reads them. Both
// record something the character already had, and neither removes a value:
//   - a finished tiefling with no subrace had the 2014 tiefling, whose fire
//     resistance and Thaumaturgy / Hellish Rebuke / Darkness are the 2024
//     Infernal legacy: subrace becomes 'Infernal Tiefling';
//   - a colour dragonborn ('Red Dragonborn') gets that colour as its Draconic
//     Ancestry pick when it has none. The stored subrace is left as written.
// Ability scores, hit points, skills, proficiencies and spell lists are not
// touched. Other removed 2014 subrace strings resolve to the base species
// when read.
//
// Runner convention: up(db) + db.execute only, inside the runner's
// transaction. Idempotent.
const DRAFTS = "('creating', 'prelude_setup', 'prelude', 'ready_for_primary')";
const COLOURS = ['black', 'blue', 'brass', 'bronze', 'copper', 'gold', 'green', 'red', 'silver', 'white'];

export async function up(db) {
  const cols = await db.execute('PRAGMA table_info(characters)');
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes('species_uses_json')) {
    await db.execute('ALTER TABLE characters ADD COLUMN species_uses_json TEXT');
  }

  const creationFilter = names.includes('creation_phase')
    ? `AND (creation_phase IS NULL OR creation_phase NOT IN ${DRAFTS})`
    : '';
  await db.execute(`UPDATE characters SET subrace = 'Infernal Tiefling'
    WHERE LOWER(TRIM(race)) = 'tiefling' AND TRIM(COALESCE(subrace, '')) = '' ${creationFilter}`);

  for (const colour of COLOURS) {
    const found = await db.execute({
      sql: `SELECT id, species_choices_json FROM characters
            WHERE LOWER(TRIM(race)) = ? OR (LOWER(TRIM(race)) = 'dragonborn' AND LOWER(TRIM(subrace)) IN (?, ?))`,
      args: [`${colour} dragonborn`, `${colour} dragonborn`, colour],
    });
    for (const row of found.rows || []) {
      let choices;
      try { choices = JSON.parse(row.species_choices_json ?? row[1] ?? '{}') || {}; } catch { choices = {}; }
      if (choices.draconic_ancestry) continue;
      await db.execute({
        sql: 'UPDATE characters SET species_choices_json = ? WHERE id = ?',
        args: [JSON.stringify({ ...choices, draconic_ancestry: colour }), row.id ?? row[0]],
      });
    }
  }
}

export async function down(_db) {
  // Additive column and carried picks; a rollback leaves them (repo convention).
}

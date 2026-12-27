// Migration 146: the lasting identity of a listed home (creator-era-gating,
// 2026-12-27).
//
//   characters.origin_region_place_id   the listed place origin_region names
//   character_themes.path_place_id      the listed place path_choice names
//
// The name beside each is the one the place carried when the character was made.
// The id (client/src/data/realmsPlaces.js) stays the same when the name changes:
// a character from Illusk is from 'luskan'. NULL: not a listed place, or a
// character made before this. No backfill.
const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => (r.name ?? r[1]) === column);

export async function up(db) {
  if (!(await has(db, 'characters', 'origin_region_place_id'))) await db.execute('ALTER TABLE characters ADD COLUMN origin_region_place_id TEXT');
  if (!(await has(db, 'character_themes', 'path_place_id'))) await db.execute('ALTER TABLE character_themes ADD COLUMN path_place_id TEXT');
}

export async function down() {
  // Additive columns; inert when NULL, so a rollback leaves them in place.
}

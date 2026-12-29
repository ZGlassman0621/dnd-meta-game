// Migration 152: the home city any character may name (creator-regions-cities,
// 2026-12-29).
//
//   characters.home_city            the city, listed or typed; NULL: none named
//   characters.home_city_place_id   the listed place it names (realmsPlaces.js)
//
// City Watch and Urchin still keep their own required pick in
// character_themes.path_choice. No backfill.
const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => (r.name ?? r[1]) === column);

export async function up(db) {
  if (!(await has(db, 'characters', 'home_city'))) await db.execute('ALTER TABLE characters ADD COLUMN home_city TEXT');
  if (!(await has(db, 'characters', 'home_city_place_id'))) await db.execute('ALTER TABLE characters ADD COLUMN home_city_place_id TEXT');
}

export async function down() {
  // Additive columns; inert when NULL, so a rollback leaves them in place.
}

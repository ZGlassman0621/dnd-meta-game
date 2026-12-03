/**
 * Migration 129: light (light-and-components).
 *
 *   room_lights        — the light level assigned to a room or place of a
 *                        campaign. A property of the room; no character in it.
 *   characters.light_json — where the party is for light purposes, the
 *                        carried light that is lit, and running Darkvision
 *                        spells.
 *
 * Simple rooms (SET_ROOM with Name=) never had a light assigned: their 'dark'
 * is only the column default from migration 088, so it is cleared.
 *
 * Writes only through the runner's transaction (up(db) + db.execute).
 */
export async function up(db) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS room_lights (
      campaign_id INTEGER NOT NULL,
      room_key TEXT NOT NULL,
      name TEXT NOT NULL,
      light_level TEXT NOT NULL,
      PRIMARY KEY (campaign_id, room_key)
    )
  `);
  const info = await db.execute('PRAGMA table_info(characters)');
  if (!info.rows.some((r) => r.name === 'light_json')) {
    await db.execute('ALTER TABLE characters ADD COLUMN light_json TEXT');
  }
  await db.execute("UPDATE scene_rooms SET light_level = NULL WHERE scene_id IN (SELECT id FROM scenes WHERE kind = 'room')");
}

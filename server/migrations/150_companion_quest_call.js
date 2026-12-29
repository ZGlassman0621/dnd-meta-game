/**
 * companions-followup (Zach, 2026-12-28): somebody's own quest can call them away, and nothing said turns it.
 * What calls them, and what of it the player has been shown, is kept with the goal it serves.
 */
const COLUMNS = { call_why: 'TEXT', call_day: 'INTEGER', call_signs: "TEXT NOT NULL DEFAULT '[]'" };

export async function up(db) {
  const have = (await db.execute('PRAGMA table_info(companion_goals)')).rows.map((r) => r.name);
  for (const [name, type] of Object.entries(COLUMNS)) {
    if (!have.includes(name)) await db.execute(`ALTER TABLE companion_goals ADD COLUMN ${name} ${type}`);
  }
}

export async function down(db) {
  for (const name of Object.keys(COLUMNS)) await db.execute(`ALTER TABLE companion_goals DROP COLUMN ${name}`);
}

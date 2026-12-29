/**
 * level-up-systems-review (Zach, 2026-12-29).
 *
 *   class_basis   what in somebody's story makes a new class theirs, or the opening the DM is to lay for it
 *   retrains      the builder's own trail of what was retrained. NEVER read by a prompt or a page: the choice
 *                 it replaced is gone from everything the game remembers
 *   level_picks   what was chosen on each level, so that a choice can be taken back before it was ever played
 *   companions    where somebody's way comes from, and whether the player has seen it
 *   characters    who an heir was to the one before, and the level they begin at
 *   hero_story    what a Session 0 answer about the road ahead points toward
 *
 * Everything cascades with its character. Additive, idempotent.
 */
const TABLES = {
  class_basis: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE, npc_id INTEGER,
    class_name TEXT NOT NULL, kind TEXT CHECK(kind IN ('teacher', 'practice', 'lived')), words TEXT, opening TEXT,
    state TEXT NOT NULL DEFAULT 'waiting' CHECK(state IN ('waiting', 'ready', 'taken')), session_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP, settled_at TEXT`,
  retrains: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE, npc_id INTEGER,
    kind TEXT NOT NULL, old_name TEXT NOT NULL, new_name TEXT NOT NULL, level INTEGER NOT NULL, fence TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'done' CHECK(state IN ('open', 'done')), detail_json TEXT NOT NULL DEFAULT '{}',
    surfaces_json TEXT NOT NULL DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  level_picks: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    level INTEGER NOT NULL, picks_json TEXT NOT NULL, after_session_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(character_id, level)`,
};
const COLUMNS = {
  companions: { subclass_seed: 'TEXT', subclass_shown: 'INTEGER NOT NULL DEFAULT 0' },
  characters: { heir_connection: 'TEXT', heir_npc_id: 'INTEGER', heir_level: 'INTEGER' },
  hero_story: { toward: 'TEXT' },
};

export async function up(db) {
  for (const [name, columns] of Object.entries(TABLES)) await db.execute(`CREATE TABLE IF NOT EXISTS ${name} (${columns})`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_class_basis_who ON class_basis(character_id, npc_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_retrains_who ON retrains(character_id, npc_id)');
  for (const [table, columns] of Object.entries(COLUMNS)) {
    const have = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name);
    for (const [name, type] of Object.entries(columns)) {
      if (have.includes(name)) continue;
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      // The way of anybody already in the company has been on the player's page since they joined.
      if (name === 'subclass_shown') await db.execute("UPDATE companions SET subclass_shown = 1 WHERE COALESCE(companion_subclass, '') != ''");
    }
  }
}

export async function down(db) {
  for (const name of Object.keys(TABLES)) await db.execute(`DROP TABLE IF EXISTS ${name}`);
  for (const [table, columns] of Object.entries(COLUMNS)) for (const name of Object.keys(columns)) await db.execute(`ALTER TABLE ${table} DROP COLUMN ${name}`);
}

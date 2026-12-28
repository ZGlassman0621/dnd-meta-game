// Migration 147: the Vestige Patron's vestige (arcana-subclasses, 2026-12-27).
//
//   vestiges   one per warlock: which person it is (npc_id: its name, its memories, its
//              voice), what it was the god of (domain, chosen once), the body it wears now
//              (form, appearance), where it is (state), and what it has spent since a rest.
//
// Goes with its character and its person. `mind_json`: { opinions: [{ about, thinks }] }.
export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS vestiges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL UNIQUE REFERENCES characters(id) ON DELETE CASCADE,
    npc_id INTEGER NOT NULL REFERENCES npcs(id) ON DELETE CASCADE,
    domain TEXT NOT NULL CHECK(domain IN ('Life', 'Light', 'Trickery', 'War')),
    form TEXT NOT NULL CHECK(form IN ('Celestial', 'Fiend', 'Undead')),
    appearance TEXT,
    state TEXT NOT NULL DEFAULT 'manifested' CHECK(state IN ('manifested', 'pocket', 'gone')),
    current_hp INTEGER NOT NULL,
    dice_used INTEGER NOT NULL DEFAULT 0,
    used_json TEXT NOT NULL DEFAULT '{}',
    mind_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
}

export async function down(db) {
  await db.execute('DROP TABLE IF EXISTS vestiges');
}

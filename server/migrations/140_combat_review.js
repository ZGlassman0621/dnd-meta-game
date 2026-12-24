// Migration 140: combat that tells the truth (docs/pm/combat-systems-review, 2026-12-23).
//
//   combat_turn_state   facts_json    what happened this fight, who has been healing, who flanks
//                                     whom, the leader, a running chase
//   combat_enemies      out_reason    how an enemy left alive but not by choice: unconscious, captured
//                       record_id     the creature this row is (enemy_records)
//                       ammo_json     its ammunition usage dice
//                       spent_json    what it has used up: Legendary Resistance, slots carried over
//   enemy_records       a creature met once is the same creature when met again: wounds,
//                       spent resources and the hour it was last seen
//   combat_rulings      an improvised action the engine settled, kept as precedent
//   reaction_rolls      how somebody took to the party on meeting them (2d6), once per meeting
//   confiscated_gear    what captors took, and where they keep it
//   characters          ammo_dice_json, false_surrenders     companions   ammo_dice_json
//   both                overheal_hp   how much of the temporary hit points is overheal (ends at any rest)
//
// Runner convention: up(db) + db.execute only. Additive, idempotent.
async function addColumn(db, table, col, ddl) {
  const names = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await addColumn(db, 'combat_turn_state', 'facts_json', "facts_json TEXT DEFAULT '{}'");
  await addColumn(db, 'combat_enemies', 'out_reason', 'out_reason TEXT');
  await addColumn(db, 'combat_enemies', 'record_id', 'record_id INTEGER');
  await addColumn(db, 'combat_enemies', 'ammo_json', 'ammo_json TEXT');
  await addColumn(db, 'combat_enemies', 'spent_json', 'spent_json TEXT');
  await addColumn(db, 'characters', 'ammo_dice_json', "ammo_dice_json TEXT DEFAULT '{}'");
  await addColumn(db, 'characters', 'false_surrenders', 'false_surrenders INTEGER DEFAULT 0');
  await addColumn(db, 'companions', 'ammo_dice_json', "ammo_dice_json TEXT DEFAULT '{}'");
  await addColumn(db, 'characters', 'overheal_hp', 'overheal_hp INTEGER DEFAULT 0');
  await addColumn(db, 'companions', 'overheal_hp', 'overheal_hp INTEGER DEFAULT 0');

  await db.execute(`CREATE TABLE IF NOT EXISTS enemy_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    npc_id INTEGER,
    place TEXT,
    max_hp INTEGER NOT NULL,
    current_hp INTEGER NOT NULL,
    spent_json TEXT NOT NULL DEFAULT '{}',
    state TEXT NOT NULL DEFAULT 'alive' CHECK(state IN ('alive', 'dead', 'recruited', 'gone')),
    how_left TEXT,
    seen_hour INTEGER,
    healed_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_enemy_records_who ON enemy_records(character_id, state)');

  await db.execute(`CREATE TABLE IF NOT EXISTS combat_rulings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    situation TEXT NOT NULL,
    check_name TEXT,
    difficulty TEXT,
    effect_json TEXT NOT NULL,
    times_used INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_combat_rulings_who ON combat_rulings(character_id)');

  await db.execute(`CREATE TABLE IF NOT EXISTS reaction_rolls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    session_id INTEGER,
    who TEXT NOT NULL,
    dice_json TEXT NOT NULL,
    modifier INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL,
    attitude TEXT NOT NULL CHECK(attitude IN ('hostile', 'unsure', 'peaceful')),
    hour INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await db.execute(`CREATE TABLE IF NOT EXISTS confiscated_gear (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    captors TEXT NOT NULL,
    kept_at TEXT NOT NULL,
    items_json TEXT NOT NULL DEFAULT '[]',
    equipment_json TEXT NOT NULL DEFAULT '{}',
    coin_json TEXT NOT NULL DEFAULT '{}',
    recovered INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
}

export function down() {
  // No-op by convention: columns and tables are never dropped.
}

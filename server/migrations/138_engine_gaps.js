// Migration 138: what the DM says happened, happened (docs/pm/engine-gaps, 2026-12-22).
//
//   service_records       every service bought in play, with what it cost and whether it was
//                         paid, owed, given freely or refused. A price once settled with
//                         somebody is read back from here
//   place_roads           how long the road between two places is, where the adventure did not
//                         say: settled by the first journey, the same ever after
//   campaign_chapters     journey_json   a journey under way: { to, walked }, or the last
//                         arrival { arrived, day, hour }
//   merchant_inventories  place_location_id  the settlement a rolled shop stands in
//                         place_size         its size: what the basic stock follows
//                         keeper_named       0 until play has named who keeps it
//
// Runner convention: up(db) + db.execute only. Additive, idempotent.
async function addColumn(db, table, col, ddl) {
  const names = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS service_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL,
    session_id INTEGER,
    service TEXT NOT NULL,
    label TEXT NOT NULL,
    provider TEXT NOT NULL,
    place TEXT,
    count INTEGER NOT NULL DEFAULT 1,
    unit_cp INTEGER NOT NULL DEFAULT 0,
    price_cp INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    reason TEXT,
    patient TEXT,
    healed INTEGER,
    game_day INTEGER,
    game_hour INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_service_records_character ON service_records(character_id, status)');
  await db.execute(`CREATE TABLE IF NOT EXISTS place_roads (
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    place_a INTEGER NOT NULL,
    place_b INTEGER NOT NULL,
    hours INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (campaign_id, place_a, place_b)
  )`);
  await addColumn(db, 'campaign_chapters', 'journey_json', 'journey_json TEXT');
  await addColumn(db, 'merchant_inventories', 'place_location_id', 'place_location_id INTEGER');
  await addColumn(db, 'merchant_inventories', 'place_size', 'place_size TEXT');
  await addColumn(db, 'merchant_inventories', 'keeper_named', 'keeper_named INTEGER NOT NULL DEFAULT 1');
}

export async function down() {
  // Additive columns and two tables; a rollback leaves them in place (repo convention).
}

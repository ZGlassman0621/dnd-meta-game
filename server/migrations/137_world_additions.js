// Migration 137: places and people on record (docs/pm/dm-worldbuilding, 2026-12-22).
//
//   chapter_places   origin        NULL: built with the chapter. 'play': the DM added it.
//                                  'mentioned': the adventure's own text speaks of it and
//                                  says no more. 'returned': an earlier chapter's place,
//                                  brought along or gone back to
//                    size          hamlet | village | small town | town | city, or a
//                                  site's small | ordinary | major
//                    settled       0 while only mentioned: what defines it is still open
//                    named         0 while it has no name of its own ("the small town")
//                    near_place_id, inside, road_hours   where it lies: hours from that
//                                  place, or within it
//                    offers_json   what the ENGINE decided the place has. Rolled once
//   chapter_people   origin        as above; NULL for the chapter's own
//   campaign_chapters new_ground_json   what a new place would find now, rolled before the
//                                  DM tells of one: { day, band, hours, need }
//   world_additions  every addition proposed, admitted or refused, with when, in what
//                    scene, and whether it came at a moment of need
//
// Runner convention: up(db) + db.execute only. Additive, idempotent.
async function addColumn(db, table, col, ddl) {
  const names = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await addColumn(db, 'chapter_places', 'origin', 'origin TEXT');
  await addColumn(db, 'chapter_places', 'size', 'size TEXT');
  await addColumn(db, 'chapter_places', 'settled', 'settled INTEGER NOT NULL DEFAULT 1');
  await addColumn(db, 'chapter_places', 'named', 'named INTEGER NOT NULL DEFAULT 1');
  await addColumn(db, 'chapter_places', 'near_place_id', 'near_place_id INTEGER');
  await addColumn(db, 'chapter_places', 'inside', 'inside INTEGER NOT NULL DEFAULT 0');
  await addColumn(db, 'chapter_places', 'road_hours', 'road_hours INTEGER');
  await addColumn(db, 'chapter_places', 'offers_json', 'offers_json TEXT');
  await addColumn(db, 'chapter_people', 'origin', 'origin TEXT');
  await addColumn(db, 'campaign_chapters', 'new_ground_json', 'new_ground_json TEXT');
  await db.execute(`CREATE TABLE IF NOT EXISTS world_additions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_id INTEGER,
    session_id INTEGER,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    row_id INTEGER,
    outcome TEXT NOT NULL,
    reason TEXT,
    at_need INTEGER NOT NULL DEFAULT 0,
    level INTEGER,
    at_place TEXT,
    game_day INTEGER,
    player_action TEXT,
    scene TEXT,
    detail_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_world_additions_campaign ON world_additions(campaign_id)');
}

export async function down() {
  // Additive columns and one log table; a rollback leaves them in place (repo convention).
}

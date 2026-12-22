// Migration 136: slower revival (docs/pm/slower-revival, 2026-12-21).
//
//   companions.death_stamp   when this companion died, as JSON { seq, round, hour }, the same
//                            shape as a hero's session_config.death. A revival spell has a
//                            window (a minute, ten days, a century), so it must know. NULL
//                            while they live; { "old": true } for one who was already dead
//                            when this ran, and so died nobody recorded when.
//
// Additive. Runner convention: up(db) + db.execute only. Idempotent.
export async function up(db) {
  const cols = (await db.execute('PRAGMA table_info(companions)')).rows.map((r) => r.name ?? r[1]);
  if (cols.includes('death_stamp')) return;
  await db.execute('ALTER TABLE companions ADD COLUMN death_stamp TEXT');
  await db.execute(`UPDATE companions SET death_stamp = '{"old":true}'
    WHERE status IN ('dead', 'deceased')
       OR (COALESCE(companion_current_hp, 0) = 0 AND COALESCE(death_save_failures, 0) >= 3)`);
}

export async function down() {
  // An additive column; a rollback leaves it in place (repo convention).
}

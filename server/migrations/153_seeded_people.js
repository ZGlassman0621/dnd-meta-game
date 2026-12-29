// Migration 153: the people who live in the world whether anybody meets them or not
// (docs/pm/seeded-people, Zach 2026-12-29). One row each, filled at boot by
// seededPeopleService.seedPeople from server/data/seededPeople.js.
//
//   key          theirs in the data file
//   dies_year    the year their life ends if nothing in play ends it sooner, rolled once
//   agenda_tier  what they hide, rolled once by the system: significant | minor | surface
//   agenda_key   which of DEALT_AGENDAS it is; NULL with nothing hidden
//   npc_id       their row in npcs once a campaign has crossed them. No foreign key: a purge
//                of play empties npcs and leaves this table, which is world data.
export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS seeded_people (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    dies_year INTEGER NOT NULL,
    agenda_tier TEXT NOT NULL,
    agenda_key TEXT,
    npc_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
}

export async function down() {
  // Additive table; unread without the service, so a rollback leaves it in place.
}

// Migration 148: conversation leaves a record (roleplaying-systems-review, 2026-12-28).
//
//   social_attempts   one per thing asked of somebody with Persuasion, Deception or
//                     Intimidation: what was asked and said, how it came out, and what it
//                     cost (a door closed for the day, suspicion, terms on the table).
//   person_bonds      what the party has done for, or holds over, somebody: what turns the
//                     key to a secret (campaign_secrets.key_kind). Never a word as fact.
//   conversation_log  what talk leaves behind, each as its own kind: a promise, a secret
//                     shared, a plan, a piece of somebody's past, an opinion. With who heard.
//   weather_days      the weather of each day of the calendar.
//
//   campaign_secrets  gains its key, how much of it is needed, whether the main story leans
//                     on it, and a second trace of it in the world. A secret dealt before
//                     this has none of them: secretKeyService reads one from its own row.
//
//   chapter_quests    gains what has been handed over of a job's pay before the work.
//
// Additive. No row of anybody's is changed.
const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => r.name === column);

export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS social_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    session_id INTEGER,
    npc_id INTEGER,
    person TEXT NOT NULL,
    skill TEXT NOT NULL,
    ask TEXT NOT NULL,
    words TEXT,
    because TEXT,
    dc_bare INTEGER,
    dc INTEGER,
    margin INTEGER,
    band TEXT NOT NULL,
    consequence TEXT,
    terms TEXT,
    terms_kind TEXT,
    price_gp REAL,
    why TEXT,
    state TEXT NOT NULL DEFAULT 'settled',
    disposition_change INTEGER NOT NULL DEFAULT 0,
    trust_change INTEGER NOT NULL DEFAULT 0,
    game_day INTEGER,
    until_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_social_attempts_who ON social_attempts(character_id, npc_id, id)');
  await db.execute(`CREATE TABLE IF NOT EXISTS person_bonds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    npc_id INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('favor', 'common_cause', 'evening', 'protection', 'leverage', 'watch')),
    what TEXT NOT NULL,
    game_day INTEGER,
    session_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_person_bonds_who ON person_bonds(campaign_id, npc_id)');
  await db.execute(`CREATE TABLE IF NOT EXISTS conversation_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    session_id INTEGER,
    turn_index INTEGER,
    kind TEXT NOT NULL CHECK(kind IN ('promise', 'secret_shared', 'plan', 'backstory', 'opinion')),
    speaker_npc_id INTEGER,
    speaker_name TEXT NOT NULL,
    about TEXT,
    text TEXT NOT NULL,
    leaning TEXT,
    hearers_json TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'open',
    game_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_conversation_log_campaign ON conversation_log(campaign_id, id)');
  await db.execute(`CREATE TABLE IF NOT EXISTS weather_days (
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    game_day INTEGER NOT NULL,
    weather_type TEXT NOT NULL,
    temperature_f INTEGER,
    wind_speed TEXT,
    then_type TEXT,
    PRIMARY KEY (campaign_id, game_day)
  )`);
  if (!(await has(db, 'chapter_quests', 'reward_gold_early'))) await db.execute('ALTER TABLE chapter_quests ADD COLUMN reward_gold_early INTEGER NOT NULL DEFAULT 0');
  for (const [name, type] of [['key_kind', 'TEXT'], ['key_need', 'INTEGER'], ['plot', 'INTEGER NOT NULL DEFAULT 0'], ['backup_json', 'TEXT']]) {
    if (!(await has(db, 'campaign_secrets', name))) await db.execute(`ALTER TABLE campaign_secrets ADD COLUMN ${name} ${type}`);
  }
}

export async function down(db) {
  for (const t of ['weather_days', 'conversation_log', 'person_bonds', 'social_attempts']) await db.execute(`DROP TABLE IF EXISTS ${t}`);
}

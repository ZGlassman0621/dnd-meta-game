// Migration 121: the campaign play slice (docs/pm/campaign-play-slice, 2026-11-29).
//
// A campaign built as rows: chapters, their places, people, quests, approaches
// and situation clock, plus the engine's fight records (what each enemy group
// wants, how each fight ended, the one low-percentage save per fight).
//
// Secrets live in campaign_secrets and nowhere else. No prompt builder and no
// player-facing route reads that table in this job (tests assert it).
//
// Existing campaigns: every new campaigns column stays NULL, which reads as "a
// campaign from before this job": it plays exactly as it did.
//
// Runner convention: up(db) + db.execute only, inside the runner's
// transaction. Idempotent: PRAGMA-guarded columns, IF NOT EXISTS tables.
async function addColumn(db, table, col, ddl) {
  const cols = await db.execute(`PRAGMA table_info(${table})`);
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  // build_kind: NULL (older campaign) | 'rows' | 'plan'.
  // build_state: NULL (older campaign) | building | ready | failed.
  await addColumn(db, 'campaigns', 'year', 'year INTEGER');
  await addColumn(db, 'campaigns', 'region', 'region TEXT');
  await addColumn(db, 'campaigns', 'build_kind', 'build_kind TEXT');
  await addColumn(db, 'campaigns', 'build_state', 'build_state TEXT');
  await addColumn(db, 'campaigns', 'build_error', 'build_error TEXT');
  await addColumn(db, 'campaigns', 'build_seed', 'build_seed TEXT');
  // Taken prisoner: the captors and the place, as JSON; NULL when free.
  await addColumn(db, 'characters', 'captive_json', 'captive_json TEXT');

  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL,
    number INTEGER NOT NULL,
    slot_id TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    level_min INTEGER NOT NULL,
    level_max INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming', 'current', 'advance_available', 'advanced')),
    exit_json TEXT NOT NULL,
    exit_reason TEXT,
    current_place_id INTEGER,
    situation TEXT NOT NULL,
    consequence_exit TEXT NOT NULL,
    clock_steps_json TEXT NOT NULL,
    clock_done INTEGER NOT NULL DEFAULT 0,
    clock_told INTEGER NOT NULL DEFAULT 0,
    advanced_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(campaign_id, number)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS chapter_places (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_id INTEGER NOT NULL REFERENCES campaign_chapters(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL,
    slot_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    features_json TEXT NOT NULL DEFAULT '[]',
    dangers_json TEXT NOT NULL DEFAULT '[]',
    aliases_json TEXT NOT NULL DEFAULT '{}',
    defeat_outcomes_json TEXT NOT NULL DEFAULT '[]',
    flee_after_kills INTEGER,
    waves_done INTEGER NOT NULL DEFAULT 0,
    kills INTEGER NOT NULL DEFAULT 0,
    entered INTEGER NOT NULL DEFAULT 0,
    cleared INTEGER NOT NULL DEFAULT 0
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS chapter_people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_id INTEGER NOT NULL REFERENCES campaign_chapters(id) ON DELETE CASCADE,
    npc_id INTEGER NOT NULL,
    slot_id TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    place_id INTEGER,
    stat_block TEXT,
    recruitable INTEGER NOT NULL DEFAULT 0,
    public_facts_json TEXT NOT NULL DEFAULT '[]',
    fled INTEGER NOT NULL DEFAULT 0
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS chapter_quests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_id INTEGER NOT NULL REFERENCES campaign_chapters(id) ON DELETE CASCADE,
    quest_id INTEGER NOT NULL,
    slot_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'offered' CHECK(state IN ('offered', 'accepted', 'refused', 'resolved', 'failed')),
    title TEXT NOT NULL,
    beginning TEXT NOT NULL,
    middle TEXT NOT NULL,
    ending TEXT NOT NULL,
    refusable INTEGER NOT NULL DEFAULT 0,
    refusal_branch TEXT,
    giver_person_id INTEGER,
    place_id INTEGER,
    resolution_json TEXT NOT NULL,
    objectives_json TEXT NOT NULL DEFAULT '[]',
    defeat_outcomes_json TEXT NOT NULL DEFAULT '[]',
    reward_tier TEXT,
    reward_items_json TEXT NOT NULL DEFAULT '[]',
    reward_gold_each INTEGER NOT NULL DEFAULT 0
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS quest_approaches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_quest_id INTEGER NOT NULL REFERENCES chapter_quests(id) ON DELETE CASCADE,
    slot_id TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'refused')),
    fresh INTEGER NOT NULL DEFAULT 0
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_secrets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_id INTEGER NOT NULL REFERENCES campaign_chapters(id) ON DELETE CASCADE,
    person_slot_id TEXT NOT NULL,
    tier TEXT NOT NULL,
    payload_json TEXT NOT NULL
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_flags (
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    flag TEXT NOT NULL,
    set_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (campaign_id, flag)
  )`);

  // One row per fight, in any campaign. ending is NULL while it runs.
  await db.execute(`CREATE TABLE IF NOT EXISTS fight_records (
    session_id INTEGER NOT NULL,
    encounter_seq INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    campaign_id INTEGER,
    chapter_id INTEGER,
    place_id INTEGER,
    wave INTEGER,
    wants_json TEXT NOT NULL DEFAULT '{}',
    quiet_json TEXT NOT NULL DEFAULT '{}',
    help_called INTEGER NOT NULL DEFAULT 0,
    knockout_json TEXT,
    ending TEXT,
    detail_json TEXT,
    PRIMARY KEY (session_id, encounter_seq)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS fled_enemies (
    enemy_id INTEGER PRIMARY KEY,
    character_id INTEGER NOT NULL,
    chapter_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    current_hp INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'away' CHECK(status IN ('away', 'returning', 'returned'))
  )`);
  // The low-percentage save: at most one roll per fight, by the key.
  await db.execute(`CREATE TABLE IF NOT EXISTS last_chance_rolls (
    session_id INTEGER NOT NULL,
    fight_key INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    roll INTEGER NOT NULL,
    saved INTEGER NOT NULL,
    savior_json TEXT NOT NULL,
    cost_kind TEXT,
    ending_recorded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, fight_key)
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS lasting_costs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL,
    campaign_id INTEGER,
    kind TEXT NOT NULL CHECK(kind IN ('debt', 'bargain', 'scar', 'obligation')),
    owed_to TEXT NOT NULL,
    npc_id INTEGER,
    reason TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_chapter_places_chapter ON chapter_places(chapter_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_chapter_people_chapter ON chapter_people(chapter_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_chapter_people_npc ON chapter_people(npc_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_chapter_quests_chapter ON chapter_quests(chapter_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_fled_enemies_chapter ON fled_enemies(chapter_id, status)');
}

export async function down(db) {
  // Additive tables and columns; a rollback leaves them in place (repo convention).
}

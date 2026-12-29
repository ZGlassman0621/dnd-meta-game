/**
 * companions-systems-review (Zach, 2026-12-28): what the record has to hold so that people who join,
 * stay, leave, love and die are the same people from one session to the next.
 *
 *   recruitment_asks       every asking, how it fell, why, and how things stood when it was asked
 *   companion_terms        what somebody set as a condition, on a yes or on a no
 *   companion_strains      what is wrong between them and the hero, with its cause
 *   companion_signs        what of it the player has been shown
 *   relationship_ties      who is bound to whom, how, since when, who knows, how it ended
 *   children               expected, born, taken in; whose, and who raises them
 *   companion_goals        what somebody wants for themselves, and who has learned it, how
 *   companion_advice       what the player's character has said about how somebody should grow
 *   companion_level_choices what they chose themselves, and why
 *   companion_last_chances the one roll between a companion and death, once each fight
 *   companion_deaths       the body, the gear, who it goes to, who grieves
 *
 * People are 'pc' or an npc id, as in fact_knowers. Goals companions already had are carried over;
 * the one goal every companion used to be given ("Prove themselves to the party") is not a goal of
 * anybody's and is left behind.
 */
const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => r.name === column);
const CAMPAIGN = 'campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE';
const HERO = 'character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE';

const TABLES = {
  recruitment_asks: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER NOT NULL, session_id INTEGER, game_day INTEGER,
    roll INTEGER, answer TEXT NOT NULL CHECK(answer IN ('no', 'no_unless', 'yes_if', 'yes', 'offered')),
    reason TEXT, terms TEXT, words TEXT, changed TEXT, state TEXT NOT NULL DEFAULT 'standing' CHECK(state IN ('standing', 'joined', 'past')),
    snapshot_json TEXT NOT NULL DEFAULT '{}', created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_terms: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER NOT NULL, ask_id INTEGER,
    side TEXT NOT NULL CHECK(side IN ('before', 'after')), text TEXT NOT NULL, due_day INTEGER,
    state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open', 'kept', 'broken', 'expired', 'past')), game_day INTEGER, settled_day INTEGER, how TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_strains: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER NOT NULL,
    kind TEXT NOT NULL, cause TEXT NOT NULL, weight INTEGER NOT NULL DEFAULT 1, state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open', 'eased', 'past')),
    session_id INTEGER, game_day INTEGER, eased_day INTEGER, eased_how TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_signs: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER NOT NULL,
    what TEXT NOT NULL, about TEXT NOT NULL DEFAULT 'strain' CHECK(about IN ('strain', 'agenda')), plain INTEGER NOT NULL DEFAULT 0, session_id INTEGER, turn_index INTEGER, game_day INTEGER, state TEXT NOT NULL DEFAULT 'shown', created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  relationship_ties: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, a_who TEXT NOT NULL, b_who TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('attraction', 'courting', 'partners', 'betrothed', 'married', 'kin')), detail TEXT, promise TEXT,
    state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open', 'refused', 'ended')), why TEXT, since_day INTEGER, ended_day INTEGER, ended_how TEXT,
    known_json TEXT NOT NULL DEFAULT '[]', session_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  children: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER, name TEXT, parent_a TEXT NOT NULL, parent_b TEXT,
    state TEXT NOT NULL CHECK(state IN ('expected', 'living', 'lost')), adopted INTEGER NOT NULL DEFAULT 0, since_day INTEGER, due_day INTEGER, born_day INTEGER,
    raised_by TEXT, known_json TEXT NOT NULL DEFAULT '[]', session_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_goals: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER NOT NULL, goal TEXT NOT NULL, why TEXT, shows TEXT,
    source TEXT NOT NULL DEFAULT 'rolled', state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open', 'achieved', 'blocked', 'outgrown')), moved TEXT, moved_day INTEGER,
    known_json TEXT NOT NULL DEFAULT '[]', game_day INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_advice: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, npc_id INTEGER NOT NULL, advice TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'open', session_id INTEGER, game_day INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_level_choices: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, companion_id INTEGER NOT NULL, npc_id INTEGER NOT NULL,
    from_level INTEGER NOT NULL, to_level INTEGER NOT NULL, choice_json TEXT NOT NULL, reason TEXT NOT NULL, advice TEXT, heeded INTEGER,
    told INTEGER NOT NULL DEFAULT 0, session_id INTEGER, game_day INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
  companion_last_chances: `
    session_id INTEGER NOT NULL, fight_key INTEGER NOT NULL, companion_id INTEGER NOT NULL, roll INTEGER NOT NULL, saved INTEGER NOT NULL,
    savior_json TEXT NOT NULL, cost TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (session_id, fight_key, companion_id)`,
  companion_deaths: `
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${CAMPAIGN}, ${HERO}, companion_id INTEGER NOT NULL, npc_id INTEGER NOT NULL,
    cause TEXT, place TEXT, game_day INTEGER, session_id INTEGER, body TEXT NOT NULL DEFAULT 'where they fell' CHECK(body IN ('where they fell', 'with the party', 'buried', 'left')),
    body_place TEXT, gear TEXT NOT NULL DEFAULT 'on the body' CHECK(gear IN ('on the body', 'taken', 'passed on')), gear_json TEXT NOT NULL DEFAULT '[]', heir TEXT, heir_how TEXT, grievers_json TEXT NOT NULL DEFAULT '[]',
    returned INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP`,
};

const FILLER = 'prove themselves to the party';
const readList = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch { return []; } };

export async function up(db) {
  for (const [name, columns] of Object.entries(TABLES)) await db.execute(`CREATE TABLE IF NOT EXISTS ${name} (${columns})`);
  for (const t of ['recruitment_asks', 'companion_terms', 'companion_strains', 'companion_signs', 'companion_goals', 'companion_advice', 'companion_level_choices']) {
    await db.execute(`CREATE INDEX IF NOT EXISTS idx_${t}_who ON ${t}(character_id, npc_id)`);
  }
  await db.execute('CREATE INDEX IF NOT EXISTS idx_relationship_ties_hero ON relationship_ties(character_id, state)');
  // Where somebody who left can be found again.
  if (!(await has(db, 'companions', 'whereabouts'))) await db.execute('ALTER TABLE companions ADD COLUMN whereabouts TEXT');

  if ((await db.execute('SELECT 1 FROM companion_goals LIMIT 1')).rows.length) return;
  const rows = (await db.execute(`SELECT c.npc_id, c.recruited_by_character_id AS hero, c.personal_goals, h.campaign_id
    FROM companions c JOIN characters h ON h.id = c.recruited_by_character_id WHERE c.personal_goals IS NOT NULL ORDER BY c.id`)).rows;
  const done = new Set();
  for (const r of rows) {
    if (done.has(`${r.hero}:${r.npc_id}`)) continue;
    const goals = readList(r.personal_goals);
    for (const g of goals) {
      const text = String(g?.goal ?? g ?? '').trim();
      if (!text || text.toLowerCase() === FILLER) continue;
      done.add(`${r.hero}:${r.npc_id}`);
      await db.execute({ sql: "INSERT INTO companion_goals (campaign_id, character_id, npc_id, goal, source) VALUES (?, ?, ?, ?, 'carried over')", args: [r.campaign_id ?? null, r.hero, r.npc_id, text] });
    }
  }
}

export async function down(db) {
  for (const t of Object.keys(TABLES)) await db.execute(`DROP TABLE IF EXISTS ${t}`);
}

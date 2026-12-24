// Migration 143: loot is found in the world (loot-systems-review, Zach 2026-12-24).
// One record of every find: where it lies, what it is, what it looks like, whose it is.
// Additive, idempotent. An item already in a pack under a name nobody has learned is
// moved into the record, and the pack keeps what can be seen.
import { lookOf } from '../data/lootLooks.js';

const has = async (db, table, column) => (await db.execute(`PRAGMA table_info(${table})`)).rows.some((r) => (r.name ?? r[1]) === column);

export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS loot_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER REFERENCES characters(id) ON DELETE CASCADE,
    place TEXT, place_id INTEGER,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    carrier TEXT,
    planned INTEGER NOT NULL DEFAULT 0,
    tier INTEGER NOT NULL DEFAULT 1,
    state TEXT NOT NULL DEFAULT 'unsearched' CHECK(state IN ('unsearched', 'searched', 'gone')),
    detail_json TEXT NOT NULL DEFAULT '{}',
    made_day INTEGER, searched_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_loot_sources_where ON loot_sources(campaign_id, place_id, state)');
  await db.execute(`CREATE TABLE IF NOT EXISTS loot_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER REFERENCES characters(id) ON DELETE CASCADE,
    source_id INTEGER REFERENCES loot_sources(id) ON DELETE SET NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    look TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    value_cp INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL DEFAULT 'placed' CHECK(state IN ('placed', 'floating', 'held', 'left', 'used', 'sold', 'stolen', 'lost')),
    known INTEGER NOT NULL DEFAULT 0,
    data_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_loot_items_source ON loot_items(source_id, state)');
  // One world for every campaign (Zach, 2026-12-24): a named item is dealt once, ever. No foreign key: the world outlives a campaign.
  await db.execute(`CREATE TABLE IF NOT EXISTS loot_uniques (
    name_key TEXT PRIMARY KEY, name TEXT NOT NULL, campaign_id INTEGER, how TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS loot_hooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    loot_item_id INTEGER REFERENCES loot_items(id) ON DELETE CASCADE,
    form TEXT NOT NULL, says TEXT NOT NULL,
    points_kind TEXT NOT NULL CHECK(points_kind IN ('place', 'person', 'debt', 'falsehood')),
    points_id INTEGER, points_name TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'planted' CHECK(state IN ('planted', 'found', 'resolved'))
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS party_agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    terms TEXT NOT NULL, shares_json TEXT NOT NULL DEFAULT '{}', members_json TEXT NOT NULL DEFAULT '[]',
    made_day INTEGER, session_id INTEGER, active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS loot_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('commission', 'upgrade')),
    what TEXT NOT NULL, maker TEXT NOT NULL, place TEXT,
    price_cp INTEGER NOT NULL, ingredient TEXT,
    days INTEGER NOT NULL, ready_day INTEGER,
    state TEXT NOT NULL DEFAULT 'making' CHECK(state IN ('making', 'collected')),
    data_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // The people who deal in magic, and what they will pay: they persist, with a purse of their own.
  await db.execute(`CREATE TABLE IF NOT EXISTS magic_dealers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, name TEXT NOT NULL, place TEXT, place_id INTEGER,
    purse_cp INTEGER NOT NULL DEFAULT 0, stock_json TEXT NOT NULL DEFAULT '[]', met_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // What somebody owns, owes and is that does not hang on the body.
  await db.execute(`CREATE TABLE IF NOT EXISTS estate_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('bank', 'property', 'bastion', 'title', 'debt', 'ally', 'enemy', 'body')),
    name TEXT NOT NULL, value_cp INTEGER NOT NULL DEFAULT 0, detail_json TEXT NOT NULL DEFAULT '{}',
    state TEXT NOT NULL DEFAULT 'held' CHECK(state IN ('held', 'passed', 'lost')),
    from_character_id INTEGER, since_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  for (const [table, column, sql] of [
    ['characters', 'party_cp', 'INTEGER NOT NULL DEFAULT 0'],
    ['characters', 'next_of_kin', 'TEXT'],
    ['characters', 'heir_of', 'INTEGER'],
    ['chapter_quests', 'reward_gold_first', 'INTEGER'],
    ['combat_enemies', 'gear_json', 'TEXT'],
    ['world_clock', 'current_minute', 'INTEGER NOT NULL DEFAULT 0'],
    ['campaign_chapters', 'loot_planned', 'INTEGER NOT NULL DEFAULT 0'],
  ]) if (!(await has(db, table, column))) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${sql}`);

  const rows = (await db.execute(`SELECT id, campaign_id, inventory FROM characters WHERE inventory LIKE '%"identified":false%'`)).rows;
  for (const r of rows) {
    let pack; try { pack = JSON.parse(r.inventory); } catch { continue; }
    if (!Array.isArray(pack)) continue;
    for (const i of pack) {
      if (!i || i.identified !== false || i.loot_id) continue;
      const { cursed, revealedOne, ...kept } = i;
      const look = lookOf({ name: i.name }, pack.map((x) => x?.name));
      const added = await db.execute({ sql: `INSERT INTO loot_items (campaign_id, character_id, kind, name, look, quantity, state, data_json) VALUES (?, ?, 'magic', ?, ?, ?, 'held', ?)`, args: [r.campaign_id ?? null, r.id, i.name, look, i.quantity || 1, JSON.stringify({ cursed: cursed === true })] });
      Object.keys(i).forEach((k) => delete i[k]);
      Object.assign(i, kept, { name: look, loot_id: Number(added.lastInsertRowid) });
    }
    await db.execute({ sql: 'UPDATE characters SET inventory = ? WHERE id = ?', args: [JSON.stringify(pack), r.id] });
  }
}

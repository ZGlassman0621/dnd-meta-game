// Migration 139: every price charged says what it rests on (docs/pm/economy-basis, 2026-12-22).
//
//   price_log             one row for each price charged: a service, a thing from a shop, an
//                         order. basis is book, catalogue, wage or unbased; charged_cp is what
//                         was taken, unit_cp the price before haggling and the like (note)
//   service_records       basis        the same word, so that only a price nothing else
//                                      settles is read back as "settled"
//   merchant_inventories  trades_json  on a place's general shop: the other trades rolled
//                                      there, which keep no shelf
//
// Runner convention: up(db) + db.execute only. Additive, idempotent.
async function addColumn(db, table, col, ddl) {
  const names = (await db.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export async function up(db) {
  await db.execute(`CREATE TABLE IF NOT EXISTS price_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
    character_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    what TEXT NOT NULL,
    seller TEXT,
    place TEXT,
    count INTEGER NOT NULL DEFAULT 1,
    unit_cp INTEGER NOT NULL,
    charged_cp INTEGER NOT NULL,
    basis TEXT NOT NULL CHECK (basis IN ('book', 'catalogue', 'wage', 'unbased')),
    source TEXT,
    note TEXT,
    game_day INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_price_log_campaign ON price_log(campaign_id, basis)');
  await addColumn(db, 'service_records', 'basis', 'basis TEXT');
  await addColumn(db, 'merchant_inventories', 'trades_json', 'trades_json TEXT');
}

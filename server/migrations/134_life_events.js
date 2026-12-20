// Migration 134: life events (docs/pm/life-fact-changes, 2026-12-20).
//
// A life fact may change through play: Jakob, recorded "not married", marries. The new
// fact is written with origin 'life_event' and the old one is superseded (superseded_by,
// migration 133), kept as history. Migration 133 allowed only two origins in a CHECK,
// and SQLite cannot alter a CHECK in place, so campaign_facts is rebuilt, as migration
// 115 rebuilt combat_enemies: its CURRENT definition is read from sqlite_master, only
// the origin CHECK is widened, the rows are copied, and its indexes are recreated.
//
// Unlike 115, other rows point here, and libsql enforces foreign keys:
//   - campaign_facts.parent_id references campaign_facts itself (ON DELETE CASCADE). The
//     new table's own reference names itself until the rename, so dropping the old table
//     cascades nothing into it; RENAME then rewrites the name.
//   - fact_knowers.fact_id references campaign_facts (ON DELETE CASCADE). Dropping the old
//     table deletes those rows, so they are kept aside first, rowid and all (knowers are
//     read in rowid order), and put back.
// Row counts of both tables are checked before the runner's transaction commits; any
// difference throws, and the runner rolls the whole migration back.
//
// Idempotent: a table whose CHECK already lists 'life_event' is left alone. Runner
// convention: up(db) + db.execute only, inside the runner's transaction.
const OLD_CHECK = /CHECK\s*\(\s*origin\s+IS\s+NULL\s+OR\s+origin\s+IN\s*\(\s*'invented_on_asking'\s*,\s*'stated_on_asking'\s*\)\s*\)/i;
const NEW_CHECK = "CHECK(origin IS NULL OR origin IN ('invented_on_asking', 'stated_on_asking', 'life_event'))";

const count = async (db, table) => Number((await db.execute(`SELECT COUNT(*) AS n FROM ${table}`)).rows[0].n);

export async function up(db) {
  const t = await db.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'campaign_facts'");
  const sql = t.rows?.[0]?.sql;
  if (!sql) return;
  if (/'life_event'/.test(sql)) return; // already widened
  if (!OLD_CHECK.test(sql)) throw new Error('migration 134: campaign_facts origin CHECK not in the expected form — refusing to rebuild blind');
  const indexSql = ((await db.execute("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'campaign_facts' AND sql IS NOT NULL")).rows || []).map((r) => r.sql);
  const triggerSql = ((await db.execute("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'campaign_facts' AND sql IS NOT NULL")).rows || []).map((r) => r.sql);
  const facts = await count(db, 'campaign_facts');
  const knowerCols = (await db.execute('PRAGMA table_info(fact_knowers)')).rows.map((r) => r.name ?? r[1]);
  const knowers = knowerCols.length ? await count(db, 'fact_knowers') : 0;

  const newSql = sql
    .replace(OLD_CHECK, NEW_CHECK)
    .replace(/CREATE TABLE\s+(IF NOT EXISTS\s+)?("?)campaign_facts\2/i, 'CREATE TABLE campaign_facts_new')
    .replace(/REFERENCES\s+("?)campaign_facts\1\s*\(/gi, 'REFERENCES campaign_facts_new(');
  await db.execute(newSql);
  await db.execute('INSERT INTO campaign_facts_new SELECT * FROM campaign_facts');
  if (knowerCols.length) {
    await db.execute('DROP TABLE IF EXISTS fact_knowers_keep_134');
    await db.execute(`CREATE TABLE fact_knowers_keep_134 AS SELECT rowid AS keep_rowid, ${knowerCols.join(', ')} FROM fact_knowers`);
  }
  await db.execute('DROP TABLE campaign_facts');
  await db.execute('ALTER TABLE campaign_facts_new RENAME TO campaign_facts');
  for (const s of indexSql) await db.execute(s);
  for (const s of triggerSql) await db.execute(s);
  if (knowerCols.length) {
    await db.execute('DELETE FROM fact_knowers');
    await db.execute(`INSERT INTO fact_knowers (rowid, ${knowerCols.join(', ')}) SELECT keep_rowid, ${knowerCols.join(', ')} FROM fact_knowers_keep_134 ORDER BY keep_rowid`);
    await db.execute('DROP TABLE fact_knowers_keep_134');
  }
  const after = await count(db, 'campaign_facts');
  const knowersAfter = knowerCols.length ? await count(db, 'fact_knowers') : 0;
  if (after !== facts || knowersAfter !== knowers) {
    throw new Error(`migration 134: rows changed in the rebuild (campaign_facts ${facts} → ${after}, fact_knowers ${knowers} → ${knowersAfter}) — rolled back`);
  }
}

export async function down() {
  // Widening a CHECK is inert for existing rows; a rollback leaves it.
}

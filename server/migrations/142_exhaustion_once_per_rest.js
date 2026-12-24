// Migration 142: a companion spends exhaustion once between long rests
// (Zach, 2026-12-24). Additive, idempotent.
export async function up(db) {
  const names = (await db.execute('PRAGMA table_info(companions)')).rows.map((r) => r.name ?? r[1]);
  if (!names.includes('exhaustion_spent')) await db.execute('ALTER TABLE companions ADD COLUMN exhaustion_spent INTEGER NOT NULL DEFAULT 0');
}

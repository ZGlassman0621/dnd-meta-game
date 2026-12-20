// Migration 133: self-knowledge (docs/pm/self-knowledge-invention, 2026-12-20).
//
// A person asked about themselves answers, and with nothing recorded the answer they
// give becomes established fact. The record carries where such a fact came from.
//
//   campaign_facts.origin          NULL (seeded or recorded any other way), or
//                                  'invented_on_asking'  a person's own life, decided when asked
//                                  'stated_on_asking'    a person's own feeling or plan, as they stated it
//                                  ('life_event', a change play established, was added by migration 134)
//   campaign_facts.topic           what it answers: 'married', 'kin', 'home', 'past', 'trade',
//                                  'feeling:pc', 'feeling:<npc id>', 'feeling', 'plan'
//   campaign_facts.provenance_json { asked, askedName, asker, characterId, day, question,
//                                    sessionId, turnIndex, case }
//   campaign_facts.superseded_by   a later statement of the same feeling or plan; the older
//                                  row is kept as history and read by nothing that treats it as now
//
// Additive: four columns, no row changed but by the column default.
// Runner convention: up(db) + db.execute only. Idempotent.
export async function up(db) {
  const cols = (await db.execute('PRAGMA table_info(campaign_facts)')).rows.map((r) => r.name ?? r[1]);
  if (!cols.includes('origin')) await db.execute("ALTER TABLE campaign_facts ADD COLUMN origin TEXT CHECK(origin IS NULL OR origin IN ('invented_on_asking', 'stated_on_asking'))");
  if (!cols.includes('topic')) await db.execute('ALTER TABLE campaign_facts ADD COLUMN topic TEXT');
  if (!cols.includes('provenance_json')) await db.execute('ALTER TABLE campaign_facts ADD COLUMN provenance_json TEXT');
  if (!cols.includes('superseded_by')) await db.execute('ALTER TABLE campaign_facts ADD COLUMN superseded_by INTEGER');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_campaign_facts_origin ON campaign_facts(campaign_id, origin, subject_id, topic)');
}

export async function down() {
  // Additive columns; a rollback leaves them in place (repo convention).
}

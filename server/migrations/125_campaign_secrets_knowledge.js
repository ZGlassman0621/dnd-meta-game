// Migration 125: secrets and knowledge (docs/pm/campaign-secrets-knowledge, 2026-11-30).
//
//   campaign_facts   what there is to know, one row per fact. A fact may have a
//                    parent. 'public' is known to everybody; 'flagged' only to the
//                    knowers listed; 'locked' is a secret's payload, which nothing
//                    may put in a prompt whoever knows it.
//                    A secret's row holds NO text: the payload stays in
//                    campaign_secrets, and only the reveal service reads it.
//   fact_knowers     who knows which fact ('pc' or an npc id), and how they came to
//
// campaign_secrets gains the mask (public) and what may unlock the payload.
//
// Secrets stored before this job get their mask by rule, not by a model: a call that
// wrote one would have to be shown the payload. Payloads are unchanged. Public facts,
// motivations and place features become fact rows.
//
// Runner convention: up(db) + db.execute only. Idempotent.
import { maskFor } from '../services/campaignBuilder/masks.js';

async function addColumn(db, table, col, ddl) {
  const cols = await db.execute(`PRAGMA table_info(${table})`);
  const names = (cols.rows || []).map((r) => r.name ?? r[1]);
  if (!names.includes(col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}
const parse = (text, or) => { try { return JSON.parse(text) ?? or; } catch { return or; } };

export async function up(db) {
  await addColumn(db, 'campaign_secrets', 'mask_topic', 'mask_topic TEXT');
  await addColumn(db, 'campaign_secrets', 'mask_behavior', 'mask_behavior TEXT');
  await addColumn(db, 'campaign_secrets', 'npc_id', 'npc_id INTEGER');
  await addColumn(db, 'campaign_secrets', 'state', "state TEXT NOT NULL DEFAULT 'locked'"); // locked | revealed
  await addColumn(db, 'campaign_secrets', 'evidence_json', 'evidence_json TEXT');
  await addColumn(db, 'campaign_secrets', 'confess_json', 'confess_json TEXT');
  await addColumn(db, 'campaign_secrets', 'deathbed', 'deathbed INTEGER NOT NULL DEFAULT 0');
  await addColumn(db, 'campaign_secrets', 'presses', 'presses INTEGER NOT NULL DEFAULT 0');

  await db.execute(`CREATE TABLE IF NOT EXISTS campaign_facts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    chapter_id INTEGER NOT NULL REFERENCES campaign_chapters(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES campaign_facts(id) ON DELETE CASCADE,
    subject_kind TEXT NOT NULL CHECK(subject_kind IN ('person', 'place', 'faction')),
    subject_id INTEGER NOT NULL,
    subject_name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('fact', 'motivation', 'mask', 'secret')),
    audience TEXT NOT NULL CHECK(audience IN ('public', 'flagged', 'locked')),
    text TEXT,
    secret_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS fact_knowers (
    fact_id INTEGER NOT NULL REFERENCES campaign_facts(id) ON DELETE CASCADE,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    knower TEXT NOT NULL,
    source TEXT NOT NULL CHECK(source IN ('seeded', 'told', 'witnessed', 'revealed')),
    since TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (fact_id, knower)
  )`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_campaign_facts_campaign ON campaign_facts(campaign_id, chapter_id)');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_fact_knowers_campaign ON fact_knowers(campaign_id, knower)');

  // ── Campaigns built before this job ──
  const q = async (sql, args = []) => (await db.execute({ sql, args })).rows || [];
  const add = async (f) => Number((await db.execute({
    sql: 'INSERT INTO campaign_facts (campaign_id, chapter_id, subject_kind, subject_id, subject_name, kind, audience, text, secret_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    args: [f.campaign, f.chapter, f.on, f.id, f.name, f.kind, f.audience, f.text ?? null, f.secret ?? null],
  })).lastInsertRowid);
  const know = async (fact, campaign, who) => {
    for (const k of new Set(who.map(String))) {
      await db.execute({ sql: "INSERT OR IGNORE INTO fact_knowers (fact_id, campaign_id, knower, source) VALUES (?, ?, ?, 'seeded')", args: [fact, campaign, k] });
    }
  };
  for (const ch of await q('SELECT * FROM campaign_chapters c WHERE NOT EXISTS (SELECT 1 FROM campaign_facts f WHERE f.chapter_id = c.id)')) {
    const people = await q('SELECT * FROM chapter_people WHERE chapter_id = ?', [ch.id]);
    const places = await q('SELECT * FROM chapter_places WHERE chapter_id = ?', [ch.id]);
    const at = (placeId) => people.filter((p) => Number(p.place_id) === Number(placeId)).map((p) => p.npc_id);
    const here = { campaign: ch.campaign_id, chapter: ch.id };
    for (const p of people) {
      for (const text of parse(p.public_facts_json, [])) await add({ ...here, on: 'person', id: p.npc_id, name: p.name, kind: 'fact', audience: 'public', text });
      if (p.motivation) await know(await add({ ...here, on: 'person', id: p.npc_id, name: p.name, kind: 'motivation', audience: 'flagged', text: p.motivation }), ch.campaign_id, [p.npc_id, ...at(p.place_id)]);
    }
    for (const l of places) {
      for (const text of parse(l.features_json, [])) await know(await add({ ...here, on: 'place', id: l.id, name: l.name, kind: 'fact', audience: 'flagged', text }), ch.campaign_id, [...at(l.id), ...(l.entered ? ['pc'] : [])]);
    }
    const publicText = JSON.stringify([ch.title, ch.summary, ch.situation, people.map((p) => [p.motivation, p.public_facts_json]), places.map((l) => [l.description, l.features_json])]);
    for (const s of await q('SELECT * FROM campaign_secrets WHERE chapter_id = ?', [ch.id])) {
      const holder = people.find((p) => p.slot_id === s.person_slot_id);
      const secret = parse(s.payload_json, {}).secret || {};
      const mask = maskFor(secret.text, {
        names: [...places.map((l) => ({ name: l.name, kind: 'place' })), ...people.filter((p) => p !== holder).map((p) => ({ name: p.name, kind: 'person' }))],
        publicText, seed: Number(s.id),
      });
      const knowers = [holder?.npc_id, ...(secret.knowledgeFlags || []).filter((f) => f?.knows === 1 && f.id !== 'pc').map((f) => people.find((p) => p.slot_id === f.id)?.npc_id)].filter(Boolean);
      await db.execute({ sql: 'UPDATE campaign_secrets SET mask_topic = ?, mask_behavior = ?, npc_id = ? WHERE id = ?', args: [mask.topic, mask.behavior, holder?.npc_id ?? null, s.id] });
      const on = { ...here, on: 'person', id: holder?.npc_id ?? 0, name: holder?.name ?? 'Somebody', secret: s.id };
      await know(await add({ ...on, kind: 'mask', audience: 'flagged', text: `Avoids the subject of ${mask.topic}. ${mask.behavior}` }), ch.campaign_id, holder ? [holder.npc_id] : []);
      await know(await add({ ...on, kind: 'secret', audience: 'locked' }), ch.campaign_id, knowers);
    }
  }
}

export async function down(db) {
  // Additive tables and columns; a rollback leaves them in place (repo convention).
}

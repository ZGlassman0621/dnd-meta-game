/**
 * Remove everything a test fixture made, whatever table it landed in.
 *
 * The suite shares one database, and other files clean up with
 * `DELETE FROM characters WHERE name LIKE 'TEST_%'`, so a leftover row that
 * still has children breaks THEM. This deletes by the link columns every table
 * uses, repeating until nothing more goes (foreign keys decide the order), and
 * returns the characters it could not remove.
 */
import { dbAll, dbGet, dbRun } from '../../server/database.js'

const LINKS = {
  character: ['character_id', 'recruited_by_character_id', 'owner_character_id'],
  campaign: ['campaign_id'],
  session: ['session_id', 'recruited_session_id', 'delivered_in_session_id', 'death_session_id'],
  npc: ['npc_id', 'related_npc_id', 'leader_npc_id'],
  companion: ['companion_id', 'related_companion_id'],
}

export async function purgeFixtures(fixtures) {
  const characters = fixtures.map((f) => f.characterId).filter(Boolean)
  const campaigns = fixtures.map((f) => f.campaignId).filter(Boolean)
  const list = (ids) => (ids.length ? ids.map(Number).join(',') : '-1')
  const idsOf = async (sql) => (await dbAll(sql)).map((r) => r.id)
  const sessions = await idsOf(`SELECT id FROM dm_sessions WHERE character_id IN (${list(characters)})`)
  const companions = await idsOf(`SELECT id FROM companions WHERE recruited_by_character_id IN (${list(characters)})`)
  const npcs = [...new Set([
    ...await idsOf(`SELECT npc_id AS id FROM companions WHERE recruited_by_character_id IN (${list(characters)})`),
    ...await idsOf(`SELECT npc_id AS id FROM chapter_people WHERE campaign_id IN (${list(campaigns)})`),
  ])]
  const ids = { character: characters, campaign: campaigns, session: sessions, npc: npcs, companion: companions }

  const doomed = []
  const tables = (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_migrations'")).map((t) => t.name)
  for (const table of tables) {
    const cols = (await dbAll(`PRAGMA table_info(${table})`)).map((c) => c.name)
    for (const [kind, names] of Object.entries(LINKS)) {
      for (const col of names) if (cols.includes(col)) doomed.push(`DELETE FROM ${table} WHERE ${col} IN (${list(ids[kind])})`)
    }
  }
  doomed.push(`DELETE FROM companions WHERE id IN (${list(companions)})`, `DELETE FROM npcs WHERE id IN (${list(npcs)})`,
    `DELETE FROM dm_sessions WHERE id IN (${list(sessions)})`, `DELETE FROM characters WHERE id IN (${list(characters)})`,
    `DELETE FROM campaigns WHERE id IN (${list(campaigns)})`)

  for (let pass = 0, going = true; going && pass < 8; pass++) {
    going = false
    for (const sql of doomed) {
      try { if (Number((await dbRun(sql)).changes) > 0) going = true } catch { going = true /* a child is still there: next pass */ }
    }
  }
  return Number((await dbGet(`SELECT COUNT(*) AS n FROM characters WHERE id IN (${list(characters)})`)).n)
}

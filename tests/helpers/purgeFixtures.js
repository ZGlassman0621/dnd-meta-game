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

/*
 * Crash-proof cleanup (docs/pm/test-cleanup-fix/BRIEF.md).
 *
 * A test file that dies mid-run leaves its rows in the shared database. The
 * functions below let a later cleanup get past them without a hand-written list
 * of tables: they read the foreign keys from the database itself.
 */

/** These delete by pattern, so they run on the runner's throwaway database or not at all. */
function assertThrowawayDb() {
  const url = process.env.TURSO_DATABASE_URL || ''
  if (!(url.startsWith('file:') && url.replaceAll('\\', '/').includes('/.test-tmp/'))) {
    throw new Error('Test cleanup refused: this is not the throwaway test database. Run the file with `npm test <name>`.')
  }
}

/** A hero, NPC or campaign goes only when a root names it. Anything else is unlinked from the doomed row. */
const NAMED_ONLY = new Set(['characters', 'npcs', 'campaigns'])

/**
 * Delete the rows matching each root, everything that depends on them first.
 * Throws if a root row cannot be removed, so a cleanup never fails quietly.
 *
 * @param {{table: string, where: string}[]} roots
 */
export async function purgeTestRows(roots) {
  assertThrowawayDb()
  const tables = (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name)
  const children = {}
  for (const table of tables) {
    for (const fk of await dbAll(`PRAGMA foreign_key_list(${table})`)) {
      if (['SET NULL', 'SET DEFAULT'].includes(fk.on_delete)) continue
      ;(children[fk.table] ||= []).push({ table, from: fk.from, to: fk.to || 'id' })
    }
  }

  const doomed = new Map() // table -> Set of rowids
  const unlink = []
  const queue = []
  const take = async (table, sql) => {
    const set = doomed.get(table) || doomed.set(table, new Set()).get(table)
    const fresh = (await dbAll(sql)).map((r) => Number(r.rid)).filter((id) => !set.has(id))
    for (const id of fresh) set.add(id)
    if (fresh.length) queue.push([table, fresh])
  }
  for (const { table, where } of roots) await take(table, `SELECT rowid AS rid FROM ${table} WHERE ${where}`)
  const named = new Map([...doomed].map(([table, set]) => [table, new Set(set)]))

  while (queue.length) {
    const [parent, ids] = queue.shift()
    for (const { table, from, to } of children[parent] || []) {
      const pointing = `"${from}" IN (SELECT "${to}" FROM ${parent} WHERE rowid IN (${ids.join(',')}))`
      if (NAMED_ONLY.has(table)) unlink.push({ table, from, pointing })
      else await take(table, `SELECT rowid AS rid FROM ${table} WHERE ${pointing}`)
    }
  }

  for (const { table, from, pointing } of unlink) {
    const keep = [...(named.get(table) || [])]
    await dbRun(`UPDATE ${table} SET "${from}" = NULL WHERE ${pointing}${keep.length ? ` AND rowid NOT IN (${keep.join(',')})` : ''}`)
  }

  // Foreign keys decide the order: keep passing until nothing more will go.
  let refusal = null
  for (let moved = true; moved;) {
    moved = false
    for (const [table, set] of doomed) {
      if (!set.size) continue
      try {
        await dbRun(`DELETE FROM ${table} WHERE rowid IN (${[...set].join(',')})`)
        set.clear()
        moved = true
      } catch (e) {
        refusal = `${table}: ${e.message}`
      }
    }
  }
  const stuck = [...doomed].filter(([, set]) => set.size).map(([table, set]) => `${table}(${set.size})`)
  if (stuck.length) throw new Error(`Test cleanup could not remove ${stuck.join(', ')}. Last refusal: ${refusal}`)
}

/**
 * What a crashed run of one test file left behind: every character and campaign
 * whose name starts with `<prefix>_` or `<prefix> `, then NPCs named the same
 * way. The match is on the literal text, not LIKE, where `_` matches any letter
 * (`TEST_CR_%` would also take combat-resolution's `TEST_CRES`).
 * Linked records go first, heroes after. Returns how many heroes are left.
 */
export async function purgeLeftovers(prefix) {
  assertThrowawayDb()
  if (!/^TEST_\w+$/.test(prefix)) throw new Error(`Not a test prefix: ${prefix}`)
  const mine = `substr(name, 1, ${prefix.length + 1}) IN ('${prefix}_', '${prefix} ')`
  const heroes = await dbAll(`SELECT id, campaign_id FROM characters WHERE ${mine}`)
  const campaigns = await dbAll(`SELECT id FROM campaigns WHERE ${mine}`)
  let left = 0
  if (heroes.length || campaigns.length) {
    left = await purgeFixtures([
      ...heroes.map((h) => ({ characterId: Number(h.id) })),
      ...campaigns.map((c) => ({ campaignId: Number(c.id) })),
    ])
  }
  await purgeTestRows([{ table: 'npcs', where: mine }])
  return left
}

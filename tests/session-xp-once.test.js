/**
 * A session's experience lands exactly once, whole or not at all (experience-systems-review, 2026-12-24;
 * first held by return-loop-xp-fixes, 2026-11-26). Through the real routes, on the throwaway database.
 *
 *   [once]  end pays the hero and each companion by where they were; the claim, a second claim and the
 *           next start pay nothing more; the account read back is the account paid.
 *   [held]  the payment breaks at end: the session still ends, nobody is paid anything, a retry that
 *           breaks again blocks nothing, and the next good one pays everybody once and tells the player.
 *   [race]  two retries at once pay once.
 *
 * Every test row is invented and TEST_-prefixed; all rows are removed.
 */

import { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js'
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture, cleanupTurnFixture } from './helpers/llmHarness.js'
import { logQuest } from '../server/services/experienceLogService.js'
import { retryHeldXpAwards } from '../server/services/sessionEndService.js'

let passed = 0
let failed = 0
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`) } else { failed++; console.log(`  ✗ ${msg}`) }
}
const J = JSON.stringify
const ANALYSIS = `SUMMARY: TEST_XO Hero held the bridge.
COMBAT: 6
EXPLORATION: 7
QUESTS: 8
DISCOVERY: 0
SOCIAL: 5
DANGER: 4
ITEMS_CONSUMED: [none]
GOLD_SPENT: [none]
ITEMS_GAINED: [none]`

const tellings = []
function dispatch(call) {
  const last = String(call.lastUserMessage || '')
  if (last.includes('The session is ending. Analyze what the party ACTUALLY accomplished')) return ANALYSIS
  if (last.includes('The session is over. Here is the record of what the party did')) {
    tellings.push(last)
    return 'You held the bridge when nobody else would, and you saw the job through to its end: that is worth 225, for it was hard and you finished it. Rounded up, 250 is yours. Bren stood with you for all of it and takes 250. Mira was off scouting, so half comes to her, 125. Odo kept the inn, and a fifth finds its way to him, 50. You have earned level 4, and it is yours to take before we play again.'
  }
  if (last.includes('List ALL named NPCs')) return 'NONE'
  if (last.includes('CHARACTER PERSONALITY observations')) return 'NO_NEW_MEMORIES'
  if (last.includes('Extract ONLY the important details from this session')) return 'NPCS MET:\n- None of note this session.'
  return 'You wake at dawn; the road is quiet.'
}

await initDatabase()
const llm = installLlmStub({ strict: false, fallback: 'The road is quiet.' })
const refill = () => { llm.reset(); for (let i = 0; i < 400; i++) llm.reply(dispatch) }
refill()
const server = await startTurnServer()
const fixtures = []
const npcIds = []
const companionIds = []

const BEFORE = 2699 // one point short of level 4
async function buildFixture(prefix) {
  const f = await seedTurnFixture(dbRun, { prefix, playerTurns: 2 })
  fixtures.push(f)
  await dbRun(
    `INSERT INTO world_clock (campaign_id, current_day, current_day_of_year, current_year, current_hour)
     VALUES (?, 100, 100, 1492, 8)`, [f.campaignId])
  await dbRun('UPDATE characters SET experience = ?, gold_gp = 10 WHERE id = ?', [BEFORE, f.characterId])
  f.comp = {}
  for (const [name, status, why] of [['Bren', 'active', null], ['Mira', 'away', null], ['Odo', 'absent', 'minding the inn']]) {
    const npc = Number((await dbRun('INSERT INTO npcs (name, race, occupation) VALUES (?, ?, ?)', [name, 'Dwarf', 'Guard'])).lastInsertRowid)
    npcIds.push(npc)
    const c = await dbRun(
      `INSERT INTO companions (npc_id, recruited_by_character_id, status, absent_why, progression_type, companion_class, companion_level, companion_experience)
       VALUES (?, ?, ?, ?, 'class_based', 'Fighter', 3, 900)`, [npc, f.characterId, status, why])
    f.comp[name] = Number(c.lastInsertRowid); companionIds.push(f.comp[name])
  }
  await logQuest({ characterId: f.characterId, source: `test:${prefix}`, title: 'Hold the bridge', won: true })
  return f
}
const pcXp = async (f) => (await dbGet('SELECT experience, level FROM characters WHERE id = ?', [f.characterId]))
const compXp = async (f) => { const out = {}; for (const [n, id] of Object.entries(f.comp)) out[n] = (await dbGet('SELECT companion_experience AS x FROM companions WHERE id = ?', [id])).x; return J(out) }
const UNPAID = J({ Bren: 900, Mira: 900, Odo: 900 })
const PAID = J({ Bren: 1150, Mira: 1025, Odo: 950 })
const stageOf = async (sessionId) => (await dbGet("SELECT status FROM session_end_runs WHERE session_id = ? AND stage = 'xp'", [String(sessionId)]))?.status
const breakPayment = () => dbRun("CREATE TRIGGER test_xp_down BEFORE INSERT ON session_end_runs WHEN NEW.stage = 'xp' AND NEW.status = 'complete' BEGIN SELECT RAISE(ABORT, 'payment broken for the test'); END")
const mendPayment = () => dbRun('DROP TRIGGER IF EXISTS test_xp_down')
const START_BODY = (f) => ({ characterId: f.characterId, startingLocation: { name: 'TEST_XO Bridge', description: 'A stone bridge.', region: 'Sword Coast' } })
async function startThenAbort(f) {
  const s = await server.post('/api/dm-session/start', START_BODY(f))
  if (s.status === 200) await server.post(`/api/dm-session/${s.body.sessionId}/abort`, {})
  return s
}

try {
  console.log('\n=== [once] the end pays everybody, and nothing after it pays again ===\n')
  {
    const A = await buildFixture('TEST_XO_A')
    check((await pcXp(A)).experience === BEFORE && await compXp(A) === UNPAID, '[once] while the session runs, a finished quest has paid nobody anything')
    const end = await server.post(`/api/dm-session/${A.sessionId}/end`, {})
    check(end.status === 200, `[once] the session ends (got ${end.status})`)
    const after = await pcXp(A)
    check(after.experience === BEFORE + 250, `[once] the hero is paid 225 rounded up to 250 (${BEFORE} → ${after.experience})`)
    check(after.level === 3 && end.body.rewards.account.levelOwed === 4, `[once] level 4 is recorded as owed and not given (level ${after.level})`)
    check(await compXp(A) === PAID, `[once] with the party 250, away 125, absent 50 (${await compXp(A)})`)
    const acc = end.body.rewards.account
    check(end.body.rewards.xp === 250 && acc.total === 250 && acc.earned === 225 && acc.entries.length === 1 && acc.entries[0].value === 225, '[once] the account shown is the account paid')
    check(acc.companions.map((c) => `${c.name} ${c.xp} ${c.share}`).join('; ') === 'Bren 250 full; Mira 125 half; Odo 50 a fifth', `[once] with each companion's share named (${acc.companions.map((c) => `${c.name} ${c.xp} ${c.share}: ${c.why}`).join('; ')})`)
    check(acc.companions.find((c) => c.name === 'Odo').why === 'minding the inn' && /away/.test(acc.companions.find((c) => c.name === 'Mira').why), '[once] and the reason for it')
    check(end.body.rewards.telling.startsWith('You held the bridge'), '[once] it is read back in the DM\'s own words when they match the record')
    check(tellings.length === 1 && /Finished: Hold the bridge: 225\./.test(tellings[0]), '[once] the DM is given the record to tell it from')

    const claim = await server.post(`/api/dm-session/${A.sessionId}/claim`, {})
    check(claim.status === 200 && (await pcXp(A)).experience === BEFORE + 250 && await compXp(A) === PAID, `[once] claiming pays nobody again (got ${claim.status})`)
    const again = await server.post(`/api/dm-session/${A.sessionId}/claim`, {})
    check(again.status === 400 && (await pcXp(A)).experience === BEFORE + 250, `[once] a second claim is refused and changes nothing (got ${again.status})`)
    const s = await startThenAbort(A)
    check(s.status === 200 && s.body.heldExperience.length === 0, `[once] the next session starts with nothing held (got ${s.status})`)
    check((await pcXp(A)).experience === BEFORE + 250 && await compXp(A) === PAID, '[once] and pays nobody again')
  }

  console.log('\n=== [held] a payment that breaks is held, retried at start, and lands once ===\n')
  {
    const B = await buildFixture('TEST_XO_B')
    await breakPayment()
    const end = await server.post(`/api/dm-session/${B.sessionId}/end`, {})
    check(end.status === 200 && await stageOf(B.sessionId) === 'failed', `[held] with the payment broken the session still ends (${end.status}, ${await stageOf(B.sessionId)})`)
    check((await pcXp(B)).experience === BEFORE && await compXp(B) === UNPAID, '[held] nobody is paid a part of it: not the hero, not a companion')
    check(end.body.rewards.held === true && /Nothing is lost/.test(end.body.rewards.telling), '[held] the player is told it waits')
    check(await dbGet("SELECT state FROM session_accomplishments WHERE character_id = ?", [B.characterId]).then((r) => r.state) === 'earned', '[held] the log still has it to pay')
    const claim = await server.post(`/api/dm-session/${B.sessionId}/claim`, {})
    check(claim.status === 200 && (await pcXp(B)).experience === BEFORE, `[held] the claim goes through and pays nothing (${claim.status})`)
    const s1 = await startThenAbort(B)
    check(s1.status === 200 && s1.body.heldExperience.length === 0 && await stageOf(B.sessionId) === 'failed', `[held] still broken: the next start is not blocked and it waits on (got ${s1.status})`)
    check((await pcXp(B)).experience === BEFORE && await compXp(B) === UNPAID, '[held] and still nobody is paid')

    await mendPayment()
    const s2 = await startThenAbort(B)
    check(s2.status === 200 && await stageOf(B.sessionId) === 'complete', `[held] mended: the next start pays it (${s2.status})`)
    check((await pcXp(B)).experience === BEFORE + 250 && await compXp(B) === PAID, '[held] the hero and every companion once')
    check(s2.body.heldExperience.length === 1 && /250 experience for you/.test(s2.body.heldExperience[0]) && /level 4/.test(s2.body.heldExperience[0]), '[held] and the player is told, with the level it earned')
    const pending = JSON.parse((await dbGet('SELECT level_up_pending_choices FROM characters WHERE id = ?', [B.characterId])).level_up_pending_choices || '[]')
    check(pending.some((c) => c.level === 4), '[held] the level-up choices wait with it')
    const rewards = JSON.parse((await dbGet('SELECT rewards FROM dm_sessions WHERE id = ?', [B.sessionId])).rewards)
    check(rewards.xp === 250 && rewards.held === false && rewards.account.total === 250, "[held] the session's rewards record it")
    await startThenAbort(B)
    check((await pcXp(B)).experience === BEFORE + 250 && await compXp(B) === PAID, '[held] a later start pays nothing more')
  }

  console.log('\n=== [race] two retries of one held payment at once ===\n')
  {
    const C = await buildFixture('TEST_XO_C')
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards = '{}', rewards_claimed = 1 WHERE id = ?", [C.sessionId])
    await dbRun("INSERT INTO session_end_runs (session_id, stage, status, detail_json, completed_at) VALUES (?, 'xp', 'failed', '{}', CURRENT_TIMESTAMP)", [String(C.sessionId)])
    await Promise.all([retryHeldXpAwards(C.characterId), retryHeldXpAwards(C.characterId)])
    check((await pcXp(C)).experience === BEFORE + 250 && await compXp(C) === PAID, `[race] everybody is paid once (${(await pcXp(C)).experience})`)
    check((await retryHeldXpAwards(C.characterId)).length === 0, '[race] a further retry finds nothing held')
  }
} finally {
  await mendPayment()
  await server.close()
  restoreLlm()
}

// ─── Cleanup ────────────────────────────────────────────────────────────────
console.log('\n=== Cleanup ===\n')
const quiet = (p) => p.catch((e) => console.log(`  (cleanup note: ${e.message})`))
const charIds = fixtures.map((f) => f.characterId)
const sessionIds = (await dbAll(`SELECT id FROM dm_sessions WHERE character_id IN (${charIds.map(() => '?').join(',')})`, charIds)).map((r) => r.id)
const tables = (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((r) => r.name)
const purge = async (column, ids, skip = []) => {
  if (ids.length === 0) return
  for (const t of tables) {
    if (skip.includes(t)) continue
    const cols = (await dbAll(`PRAGMA table_info(${t})`)).map((c) => c.name)
    if (!cols.includes(column)) continue
    await quiet(dbRun(`DELETE FROM ${t} WHERE ${column} IN (${ids.map(() => '?').join(',')})`, ids))
  }
}
for (const id of sessionIds) await quiet(dbRun('DELETE FROM session_end_runs WHERE session_id = ?', [String(id)]))
await purge('session_id', sessionIds, ['dm_sessions', 'session_end_runs'])
await purge('companion_id', companionIds, ['companions'])
for (const id of companionIds) await quiet(dbRun('DELETE FROM companions WHERE id = ?', [id]))
await purge('npc_id', npcIds, ['npcs', 'companions'])
for (const id of npcIds) await quiet(dbRun('DELETE FROM npcs WHERE id = ?', [id]))
await purge('character_id', charIds, ['characters'])
for (const f of fixtures) {
  await quiet(dbRun('DELETE FROM world_clock WHERE campaign_id = ?', [f.campaignId]))
  for (const t of tables) {
    if (t === 'campaigns') continue
    const cols = (await dbAll(`PRAGMA table_info(${t})`)).map((c) => c.name)
    if (cols.includes('campaign_id')) await quiet(dbRun(`DELETE FROM ${t} WHERE campaign_id = ?`, [f.campaignId]))
  }
  await quiet(cleanupTurnFixture(dbRun, f))
}
const leftover = await dbGet("SELECT COUNT(*) AS n FROM characters WHERE name LIKE 'TEST_XO_%'")
check(Number(leftover.n) === 0, 'test characters removed')

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed > 0 ? 1 : 0)

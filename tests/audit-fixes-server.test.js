// tests/audit-fixes-server.test.js — audit fixes (docs/pm/audit-fixes, 2026-12-21).
//
// The server half: real routes and services on the runner's throwaway database,
// every model call stubbed. Each group is named after its audit number.
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import db, { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js'
import { installLlmStub, restoreLlm, seedTurnFixture, startTurnServer } from './helpers/llmHarness.js'
import { purgeFixtures } from './helpers/purgeFixtures.js'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let passed = 0
let failed = 0
const check = (ok, name) => { if (ok) { passed++; console.log(`  ✓ ${name}`) } else { failed++; console.log(`  ✗ ${name}`) } }
const group = async (name, fn) => {
  console.log(`\n== ${name}`)
  try { await fn() } catch (e) { check(false, `ran to the end (${e.stack?.split('\n').slice(0, 2).join(' ')})`) }
}
const J = JSON.stringify

await initDatabase()
const campaigns = await import('../server/services/campaignService.js')
const { playGate } = await import('../server/services/campaignChapterService.js')
const { deriveCreatorNextStage5, default: characterRoutes } = await import('../server/routes/character.js')
const { default: merchantRoutes } = await import('../server/routes/merchant.js')
const { lookupItemByName } = await import('../server/data/merchantLootTables.js')
const { detectDowntime } = await import('../server/services/dmSessionService.js')
const { applyRest, applyDowntimeRest } = await import('../server/services/restTimeService.js')

const llm = installLlmStub({ strict: false, fallback: 'The road is quiet.' })
const server = await startTurnServer()
const app = express()
app.use(express.json())
app.use('/api/character', characterRoutes)
app.use('/api/merchant', merchantRoutes)
const http = app.listen(0, '127.0.0.1')
await once(http, 'listening')
const call = async (method, url, body) => {
  const r = await fetch(`http://127.0.0.1:${http.address().port}${url}`, { method, headers: { 'content-type': 'application/json', connection: 'close' }, body: body ? J(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const made = []
let n = 0
async function fixture(opts = {}, character = {}) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_AUDITFIX${++n}`, ...opts })
  made.push(f)
  const set = { ability_scores: J({ str: 14, dex: 12, con: 14, int: 10, wis: 14, cha: 10 }), inventory: '[]', gold_gp: 50, gold_sp: 0, gold_cp: 0, ...character }
  await dbRun(`UPDATE characters SET ${Object.keys(set).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...Object.values(set), f.characterId])
  f.hero = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId])
  f.session = () => dbGet('SELECT * FROM dm_sessions WHERE id = ?', [f.sessionId])
  f.say = (action, extra) => server.post(`/api/dm-session/${f.sessionId}/message`, { action, ...extra })
  f.active = async () => (await server.get(`/api/dm-session/active/${f.characterId}`)).body?.session
  return f
}
/** Every column that points at `table`, read from the schema. */
async function pointingAt(table) {
  const out = []
  for (const { name } of await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")) {
    const cols = await dbAll(`PRAGMA table_info("${name}")`)
    for (const fk of await dbAll(`PRAGMA foreign_key_list("${name}")`)) {
      if (fk.table === table) out.push({ table: name, column: fk.from, cascade: fk.on_delete === 'CASCADE', required: !!cols.find((c) => c.name === fk.from)?.notnull })
    }
  }
  return out
}
/** Insert a row with every NOT NULL column filled. */
async function insertRow(table, values) {
  const row = { ...values }
  // A required link needs a row that is there: id 1 is long gone when other files ran first on this database.
  for (const fk of await dbAll(`PRAGMA foreign_key_list("${table}")`)) {
    const col = (await dbAll(`PRAGMA table_info("${table}")`)).find((c) => c.name === fk.from)
    if (col?.notnull && !(fk.from in row)) row[fk.from] = (await dbGet(`SELECT MAX(id) AS id FROM "${fk.table}"`))?.id ?? 1
  }
  for (const c of await dbAll(`PRAGMA table_info("${table}")`)) {
    if (c.pk && c.type === 'INTEGER') continue
    if (c.notnull && c.dflt_value == null && !(c.name in row)) row[c.name] = /INT|REAL/i.test(c.type) ? 1 : `x${++n}`
  }
  return Number((await dbRun(`INSERT INTO "${table}" (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row))).lastInsertRowid)
}

try {
  await group('B1. Returning to a session shows what was shown in play', async () => {
    const f = await fixture({ playerTurns: 1 })
    llm.reply('A door blocks the way. [ROLL_REQUEST: Skill="Athletics" DC=17 Looks="forcing the door"] What now?')
    const live = await f.say('I put my shoulder to the door')
    check(live.status === 200 && live.body.narrative.includes('🎲'), 'a turn is played and asks for a roll')
    const s = await f.active()
    const texts = (s?.display_messages || []).map((m) => m.content)
    check(texts.at(-1) === live.body.narrative, 'the last entry is word for word what the turn showed, the waiting roll included')
    check(texts.at(-2) === 'I put my shoulder to the door', "and the player's own words come before it")
    check(!texts.some((t) => t.includes('Begin the adventure.')) && texts[0] === 'You stand at the gates of a ruined keep.', 'an older session starts at its opening scene, without the instruction to the DM')
    const raw = J(s)
    check(!/\bDC ?=? ?"?:? ?17|ROLL_REQUEST|You are the Dungeon Master/.test(raw), 'nothing on the wire carries the marker, the DC or the DM prompt')
    check(!('messages' in s) && !('session_config' in s) && !('transcript' in s), 'the raw history and the pending roll stay on the server')

    // An older session with no log and a fight running.
    const g = await fixture({ playerTurns: 1 })
    await dbRun('UPDATE dm_sessions SET messages = ?, session_config = ? WHERE id = ?', [J([
      { role: 'system', content: 'secret prompt' }, { role: 'user', content: 'Start.' },
      { role: 'assistant', content: 'Wolves! [COMBAT_START: Enemies="Wolf:20/20:12"]' },
      { role: 'user', content: '[SYSTEM NOTE - DO NOT RESPOND TO THIS]: the wolf has AC 12.' },
    ]), J({ pendingInitiative: { name: 'Hero', modifier: 1 } }), g.sessionId])
    await insertRow('combat_enemies', { session_id: g.sessionId, encounter_seq: 1, name: 'Wolf', status: 'active', current_hp: 20, max_hp: 20 })
    await insertRow('combat_turn_state', { session_id: g.sessionId, encounter_seq: 1, turn_order_json: J([{ key: `player:${g.characterId}`, name: 'Hero', type: 'player' }, { key: 'enemy:1', name: 'Wolf', type: 'enemy' }]), current_index: 0, round_number: 2 })
    const old = await g.active()
    check(old.display_messages[0].content.trim() === 'Wolves!' && !J(old.display_messages).includes('SYSTEM NOTE'), 'an older session is cleaned: no markers, no notes to the DM')
    check(old.display_messages.at(-1).content.includes('initiative'), 'the roll it was waiting for is shown again')
    check(old.turnState?.round === 2 && old.turnState.turnOrder.length === 2 && old.turnState.awaitingInitiative === 'Hero', 'and the fight tracker has its state back')

    const { displayMessages } = await import('../server/services/playLogService.js')
    check(displayMessages({ transcript: J([{ role: 'user', content: 'Start.' }, { role: 'assistant', content: 'A hall.' }, { role: 'user', content: '[looks around]' }]) }).at(-1).content === '[looks around]', "the player's own words are kept even when they open with a bracket")

    await server.post(`/api/dm-session/${g.sessionId}/inject-context`, { message: 'Hero bought a rope.' })
    check((await g.active()).display_messages.some((m) => m.content === '*Hero bought a rope.*'), 'a shop deal shown in the story is still there on return')
  })

  await group('B2. A new character has Hit Dice to rest with', async () => {
    const r = await call('POST', '/api/character', { name: 'TEST_AUDITFIX Dice', class: 'fighter', race: 'human', level: 1, current_hp: 3, max_hp: 13, creation_phase: 'active', ability_scores: J({ str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }) })
    made.push({ characterId: Number(r.body?.id) })
    const row = await dbGet('SELECT * FROM characters WHERE id = ?', [r.body?.id])
    check(row?.hit_dice === '{"d10":1}', `creation writes the pool (${row?.hit_dice})`)
    check(row?.experience_to_next_level === 300, 'C1: and the XP its next level takes')

    const draft = await fixture({ hp: 5, maxHp: 12 }, { class: 'cleric', level: 1, hit_dice: null, class_levels: null })
    const rest = await applyRest({ sessionId: draft.sessionId, characterId: draft.characterId, type: 'short', dice: 1 })
    const asked = J(rest) + ((await draft.session()).session_config || '')
    check(/d8/.test(asked), `an existing character with none stored rests with their class's die (${asked.slice(0, 160)})`)
    await dbRun("UPDATE characters SET hit_dice_used = '{\"d8\":1}' WHERE id = ?", [draft.characterId])
    const long = await applyDowntimeRest({ characterId: draft.characterId, type: 'long' })
    check(long.success && !/[1-9]/.test((await draft.hero()).hit_dice_used.replace('d8', '')), 'and a long rest gives a spent one back')
  })

  await group('B3. A starting package puts a weapon in hand', async () => {
    const gear = (cls, id, picks, extra = {}) => deriveCreatorNextStage5({ class: cls, race: 'human', gear_choice: 'packages', package_id: id, package_picks: J(picks || {}), ability_scores: J({ str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 }), ...extra }, {}, { isPost: true })
    const hand = (d) => JSON.parse(d.equipment || '{}').mainHand?.name
    check(hand(gear('fighter', 'A')) === 'Greatsword' && hand(gear('fighter', 'B')) === 'Scimitar' && hand(gear('rogue', 'A')) === 'Shortsword', 'the best melee weapon of the package is equipped')
    check(JSON.parse(gear('fighter', 'A').inventory).some((i) => i.name === 'Greatsword'), 'and is still listed in the pack, as it is when equipped on the sheet')
    check(hand(gear('fighter', 'A', null, { equipment: J({ mainHand: { name: 'Trident' } }) })) === 'Trident', 'a weapon the player equipped themselves is never replaced')
    const gold = deriveCreatorNextStage5({ class: 'fighter', race: 'human', gear_choice: 'gold', ability_scores: J({ str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 }), equipment: gear('fighter', 'A').equipment }, {}, {})
    check(!hand(gold), 'switching to gold takes the package weapon back out')
    const cleric = JSON.parse(gear('cleric', 'A', { holy: { alternative: 0 } }).equipment)
    check(cleric.offHand?.name === 'Shield' && !cleric.mainHand, 'a cleric with a shield keeps the other hand free to cast')

    const fight = async (action, character) => {
      const f = await fixture({ playerTurns: 1 }, character)
      await insertRow('combat_enemies', { session_id: f.sessionId, encounter_seq: 1, name: 'Wolf', status: 'active', current_hp: 20, max_hp: 20 })
      await insertRow('combat_turn_state', { session_id: f.sessionId, encounter_seq: 1, turn_order_json: J([{ key: `player:${f.characterId}`, type: 'player', name: f.name, playerId: f.characterId, initiative: 20 }, { key: 'enemy:wolf', type: 'enemy', name: 'Wolf', initiative: 5 }]), current_index: 0, round_number: 1 })
      llm.reply('You close in. [ATTACK: Attacker="Player" Target="Wolf"]')
      const r = await f.say(action)
      const cfg = JSON.parse((await f.session()).session_config || '{}')
      return { weapon: cfg.pendingAttack?.weapon, body: r.body, f }
    }
    const kit = { class: 'cleric', equipment: J({ offHand: { name: 'Shield' } }), inventory: J([{ name: 'Mace', quantity: 1 }, { name: 'Greatclub', quantity: 1 }, { name: 'Dagger', quantity: 1 }]) }
    const a = await fight('I attack the wolf', kit)
    check(a.weapon === 'Mace' && a.body.narrative.includes('with your Mace'), `an empty-handed cleric draws the mace they carry (${a.weapon})`)
    check(!JSON.parse((await a.f.hero()).equipment).mainHand, 'without changing what the sheet says is equipped')
    check((await fight('I stab the wolf with my dagger', kit)).weapon === 'Dagger', 'the weapon the player names is the one drawn')
    check((await fight('I punch the wolf', kit)).weapon === 'Unarmed Strike', 'a punch is still a punch')
  })

  await group('B4. Deleting a campaign: all of it, or none of it', async () => {
    const handled = new Set([...(campaigns.CAMPAIGN_OWNED || []), 'characters'])
    const missing = (await pointingAt('campaigns')).filter((r) => !handled.has(r.table) && !r.cascade)
    check(missing.length === 0, `every table that points at campaigns is handled (${missing.map((m) => m.table).join(', ') || 'none missing'})`)

    const f = await fixture({ playerTurns: 1 })
    const c = f.campaignId
    const other = await fixture()
    const place = await insertRow('locations', { campaign_id: c, name: 'Mill' })
    await insertRow('locations', { campaign_id: c, name: 'Cellar', parent_location_id: place })
    await dbRun('UPDATE characters SET current_location_id = ?, captive_json = ? WHERE id = ?', [place, '{"place":"Mill"}', f.characterId])
    const faction = await insertRow('factions', { campaign_id: c, name: 'Guild', headquarters_location_id: place })
    await insertRow('faction_goals', { faction_id: faction, target_faction_id: faction, target_location_id: place })
    const event = await insertRow('world_events', { campaign_id: c, triggered_by_faction_id: faction })
    await insertRow('world_events', { campaign_id: c, triggered_by_event_id: event })
    const quest = await insertRow('quests', { campaign_id: c })
    await insertRow('narrative_queue', { campaign_id: c, character_id: f.characterId, related_quest_id: quest, related_location_id: place })
    await insertRow('journeys', { campaign_id: c, character_id: f.characterId, origin_location_id: place, destination_location_id: place })
    await insertRow('story_chronicles', { campaign_id: c, character_id: f.characterId, session_id: f.sessionId })
    const fact = await insertRow('canon_facts', { campaign_id: c, character_id: f.characterId })
    await insertRow('canon_facts', { campaign_id: c, character_id: f.characterId, superseded_by: fact })
    for (const t of ['campaign_weather', 'long_term_projects', 'character_notoriety', 'campaign_chronicle_rollups', 'party_bases', 'merchant_inventories']) await insertRow(t, { campaign_id: c, ...(['campaign_weather', 'merchant_inventories'].includes(t) ? {} : { character_id: f.characterId }), ...(t === 'party_bases' ? { category: 'civilian' } : {}) })
    const scene = await insertRow('scenes', { campaign_id: c })
    await insertRow('scene_rooms', { scene_id: scene })
    const keep = await insertRow('locations', { campaign_id: other.campaignId, name: 'Elsewhere' })

    const tables = (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name)
    const counts = async () => J(await Promise.all(tables.map(async (t) => [t, Number((await dbGet(`SELECT COUNT(*) AS n FROM "${t}"`)).n)])))
    const before = await counts()
    await dbRun("CREATE TRIGGER test_refuse BEFORE DELETE ON campaigns BEGIN SELECT RAISE(ABORT, 'refused by the test'); END")
    const refused = await campaigns.deleteCampaign(c).then(() => null, (e) => e)
    await dbRun('DROP TRIGGER test_refuse')
    const hero = await f.hero()
    check(refused && await counts() === before && hero.campaign_id === c && hero.current_location_id === place && hero.captive_json, 'a delete that fails at the last step leaves every row and link where it was')

    check(await campaigns.deleteCampaign(c) === true, 'a played campaign deletes')
    const left = []
    for (const t of campaigns.CAMPAIGN_OWNED || []) if (await dbGet(`SELECT 1 AS ok FROM ${t} WHERE campaign_id = ?`, [c])) left.push(t)
    const after = await f.hero()
    check(left.length === 0 && !(await dbGet('SELECT 1 AS ok FROM scene_rooms WHERE scene_id = ?', [scene])), `nothing of it is left (${left.join(', ') || 'none'})`)
    check(after && after.campaign_id === null && after.captive_json === null && !!(await f.session()), 'the character stays, free of it, with their sessions')
    check(!!(await dbGet('SELECT 1 AS ok FROM locations WHERE id = ?', [keep])), 'another campaign is untouched')
  })

  await group('B6. A build interrupted by a restart reads as failed, not as running', async () => {
    const f = await fixture()
    await dbRun("UPDATE campaigns SET build_kind = 'rows', build_state = 'building' WHERE id = ?", [f.campaignId])
    check((await playGate(f.campaignId)).code === 'CAMPAIGN_BUILD_FAILED', 'Play says to build it again')
    check((await campaigns.getCampaignById(f.campaignId)).build_state === 'failed', 'the campaign page is told it failed, which is what offers the rebuild')
    check((await server.get(`/api/dm-session/campaign-context/${f.characterId}`)).body.campaignPlan.buildState === 'failed', 'and so is the pre-session screen')
    const live = await import('../server/services/buildsInProgress.js').catch(() => null)
    live?.startBuild(f.campaignId)
    check((await playGate(f.campaignId)).code === 'CAMPAIGN_BUILDING', 'a build that really is running still reads as building')
    live?.endBuild(f.campaignId)
  })

  await group('B7. Abort and Clear History after real play', async () => {
    const LINKED = ['companions', 'canon_facts', 'narrative_queue']
    const { SESSION_OWNED = [] } = await import('../server/services/sessionDeletionService.js').catch(() => ({}))
    const missing = (await pointingAt('dm_sessions')).filter((r) => !r.cascade && ![...SESSION_OWNED, ...LINKED].includes(r.table))
    check(missing.length === 0 && SESSION_OWNED.length > 0, `every table that points at sessions is handled (${missing.map((m) => m.table).join(', ') || 'none missing'})`)

    const played = async () => {
      const f = await fixture({ playerTurns: 1 })
      const npc = await insertRow('npcs', { name: `TEST_AUDITFIX Npc${n}` })
      await insertRow('npc_conversations', { npc_id: npc, character_id: f.characterId, session_id: f.sessionId })
      await insertRow('story_chronicles', { campaign_id: f.campaignId, character_id: f.characterId, session_id: f.sessionId })
      f.companion = await insertRow('companions', { npc_id: npc, recruited_by_character_id: f.characterId, recruited_session_id: f.sessionId })
      f.fact = await insertRow('canon_facts', { campaign_id: f.campaignId, character_id: f.characterId, source_session_id: f.sessionId })
      f.news = await insertRow('narrative_queue', { campaign_id: f.campaignId, character_id: f.characterId, status: 'delivered', delivered_in_session_id: f.sessionId })
      return f
    }
    const f = await played()
    // What was played stands (gameplay-systems-review, 2026-12-26): only a session nobody has acted in is put away.
    const refused = await server.post(`/api/dm-session/${f.sessionId}/abort`)
    check(refused.status === 409 && !!(await f.session()), `a session that was played is not taken back (got ${refused.status})`)
    const { messages, ...rest } = await f.session()
    await dbRun('UPDATE dm_sessions SET messages = ?, play_log = NULL, transcript = NULL WHERE id = ?', [J(JSON.parse(messages || '[]').filter((m) => m.role !== 'user')), rest.id])
    const r = await server.post(`/api/dm-session/${f.sessionId}/abort`)
    check(r.status === 200 && !(await f.session()), `one nobody has acted in is put away (got ${r.status})`)
    check((await dbGet('SELECT recruited_session_id AS s FROM companions WHERE id = ?', [f.companion]))?.s === null && !!(await dbGet('SELECT 1 AS ok FROM canon_facts WHERE id = ?', [f.fact])), 'the companion and what was established stay')
    check((await dbGet('SELECT status FROM narrative_queue WHERE id = ?', [f.news])).status === 'pending', 'news told in the aborted session is waiting to be told again')

    const g = await played()
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE id = ?", [g.sessionId])
    const listed = async () => (await server.get(`/api/dm-session/history/${g.characterId}`)).body.sessions.length
    check(await listed() === 1, 'a finished adventure is in the history')
    const cleared = await server.del(`/api/dm-session/character/${g.characterId}/history`)
    check(cleared.status === 200 && await listed() === 0, `Clear History empties the list (got ${cleared.status})`)
    check(!!(await dbGet('SELECT 1 AS ok FROM story_chronicles WHERE session_id = ?', [g.sessionId])), "and the DM's memory of the campaign is kept")
  })

  await group('B8. A failed backup never ends the game server', async () => {
    const script = pathToFileURL(path.join(REPO, 'server/scripts/backup.js')).href
    const dir = fs.mkdtempSync(path.join(REPO, '.test-tmp', 'backup-'))
    const env = { ...process.env, TURSO_DATABASE_URL: `file:${path.join(dir, 'missing.db').replaceAll('\\', '/')}` }
    const inGame = spawnSync(process.execPath, ['--input-type=module', '-e', `const { main } = await import(${J(script)}); await main().catch((e) => console.log('caught: ' + e.message)); console.log('still running');`], { env, encoding: 'utf8' })
    check(inGame.status === 0 && /caught: Backup FAILED/.test(inGame.stdout) && /still running/.test(inGame.stdout), `the caller is told and goes on (exit ${inGame.status})`)
    const byHand = spawnSync(process.execPath, [path.join(REPO, 'server/scripts/backup.js')], { env, encoding: 'utf8' })
    check(byHand.status === 1 && /Backup FAILED/.test(byHand.stderr), `run by hand it still reports failure (exit ${byHand.status})`)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  await group('B9. Resting is played, never a downtime box', async () => {
    const rests = ['I take a short rest', 'We take a long rest', 'I sleep', "Let's camp here", 'I take first watch', 'We bed down', 'We camp and study the map for 2 hours']
    check(rests.every((a) => detectDowntime(a) === null), `no rest opens the box (${rests.filter((a) => detectDowntime(a)).join('; ') || 'none'})`)
    check(detectDowntime('I train for 4 hours')?.type === 'training' && detectDowntime('I study the tome')?.type === 'study', 'training and study still do')
  })

  await group('W1. Nothing changes hands twice', async () => {
    const ANALYSIS = (used, spent, got) => `SUMMARY: They traded.\nCOMBAT: 0\nEXPLORATION: 1\nQUESTS: 0\nDISCOVERY: 0\nSOCIAL: 1\nDANGER: 0\nITEMS_CONSUMED: ${used}\nGOLD_SPENT: ${spent}\nITEMS_GAINED: ${got}`
    const end = async (f, analysis) => {
      llm.reset()
      llm.reply(analysis)
      const r = await server.post(`/api/dm-session/${f.sessionId}/end`, { downtimeChoice: { path: 'clean' } })
      return r.body?.analysis?.inventoryChanges
    }
    const pack = (f, inventory, gp) => dbRun('UPDATE characters SET inventory = ?, gold_gp = ? WHERE id = ?', [J(inventory), gp, f.characterId])
    const f = await fixture({ playerTurns: 1 }, { inventory: J([{ name: 'Potion of Healing', quantity: 2 }]) })
    await pack(f, [{ name: 'Potion of Healing', quantity: 1 }], 50) // drunk in play
    await pack(f, [{ name: 'Potion of Healing', quantity: 1 }, { name: 'Longsword', quantity: 1 }], 35) // bought for 15
    await pack(f, [{ name: 'Potion of Healing', quantity: 1 }, { name: 'Longsword', quantity: 1 }, { name: 'Blade of Warning', quantity: 1, identified: false }], 35) // found, unidentified
    const left = await end(f, ANALYSIS('[Healing Potion x 1, Torch x 2]', '[20 gp]', '[a longsword, strange humming blade, Silver Ring]'))
    // loot-systems-review: a find goes in when it is found, and the end of a session adds none.
    check(J(left) === J({ consumed: ['Torch x 2'], gained: [], goldSpent: { gp: 5, sp: 0, cp: 0 } }), `only what play did not already do is left (${J(left)})`)

    const g = await fixture({ playerTurns: 1 }, { inventory: J([{ name: 'String', quantity: 1 }, { name: 'Ring', quantity: 1 }]) })
    const plain = await end(g, ANALYSIS('[Ring x 1]', '[none]', '[Rope x2]'))
    check(J(plain) === J({ consumed: ['Ring x 1'], gained: [], goldSpent: { gp: 0, sp: 0, cp: 0 } }), 'what was used up is passed on, and nothing the ending says they gained')
    const done = await server.post(`/api/dm-session/${g.sessionId}/apply-inventory`, { ...plain, gained: ['Rope x2'] })
    const after = JSON.parse((await g.hero()).inventory)
    check(J(after) === J([{ name: 'String', quantity: 1 }]), `and applied by name: the ring goes, the string stays, and no rope comes of a page asking for it (${J(after)})`)
    // A miscount is put right by the engine, on record, once (gameplay-systems-review, 2026-12-26).
    check(done.status === 200 && (await server.post(`/api/dm-session/${g.sessionId}/apply-inventory`, plain)).status === 409, 'and counted once')
    const back = await server.post(`/api/table/session/${g.sessionId}/put-back`)
    check(back.status === 200 && JSON.parse((await g.hero()).inventory).some((i) => i.name === 'Ring'), 'said not to have happened, the ring is back')
    check((await server.post(`/api/table/session/${g.sessionId}/put-back`)).status === 409 && JSON.parse((await g.hero()).inventory).filter((i) => i.name === 'Ring').length === 1, 'once')
    if (g.campaignId) check(!!(await dbGet("SELECT 1 AS ok FROM campaign_events WHERE campaign_id = ? AND type = 'record_corrected'", [g.campaignId])), 'and the correction is itself on record')

    const h = await fixture({ playerTurns: 1 })
    await insertRow('session_holdings_log', { session_id: h.sessionId, kind: 'untracked' }).catch(() => {})
    check(J((await end(h, ANALYSIS('[none]', '[10 gp]', '[Longsword]')))?.gained) === '[]', 'a session already open before this fix applies nothing it cannot vouch for')

    // One shop deal that sells and buys: the purse only shows the difference.
    const k = await fixture({ playerTurns: 1 }, { inventory: J([{ name: 'Gem', quantity: 1 }]) })
    const shop = await insertRow('merchant_inventories', { campaign_id: k.campaignId, merchant_name: 'Orla', merchant_type: 'general', gold_gp: 500, inventory: J([{ name: 'Rope', price_gp: 10, price_sp: 0, price_cp: 0, quantity: 5 }]) })
    const deal = await server.post(`/api/dm-session/${k.sessionId}/merchant-transaction`, { merchantId: shop, merchantName: 'Orla', bought: [{ name: 'Rope', quantity: 1, price_gp: 10, price_sp: 0, price_cp: 0 }], sold: [{ name: 'Gem', quantity: 1, price_gp: 8, price_sp: 0, price_cp: 0 }] })
    const net = 5000 - (() => { const g2 = deal.body?.newGold || {}; return (g2.gp || 0) * 100 + (g2.sp || 0) * 10 + (g2.cp || 0) })()
    const spent = deal.body?.totalSpent
    const rest = await end(k, ANALYSIS('[none]', `[${spent?.gp} gp, ${spent?.sp} sp, ${spent?.cp} cp]`, '[none]'))
    check(deal.status === 200 && net < spent.gp * 100 && J(rest?.goldSpent) === J({ gp: 0, sp: 0, cp: 0 }), `a purchase partly paid by a sale is not charged again (${J(rest?.goldSpent)}, deal ${deal.status})`)
  })

  await group('W2. An item stays the item it was named', async () => {
    for (const name of ['Silver Locket', 'Quarterstaff of Old Marn', 'Sword', 'Potion', "Orla's longsword", 'Rope of the hanged man']) {
      const hit = lookupItemByName(name)
      check(!hit || hit.name.toLowerCase() === name.toLowerCase(), `"${name}" is not turned into ${hit?.name || 'anything else'}`)
    }
    check(lookupItemByName('longsword')?.name === 'Longsword' && lookupItemByName('  a Longsword ')?.name === 'Longsword', 'a known item is still found by its own name')
    const f = await fixture({ playerTurns: 1 })
    llm.reply('Behind the altar lies a staff. [LOOT_DROP: Item="Quarterstaff of Old Marn" Source="altar"]')
    await f.say('I search the altar')
    const inv = JSON.parse((await f.hero()).inventory)
    check(inv.length === 1 && inv[0].name === 'Quarterstaff of Old Marn', `found loot keeps its name (${J(inv.map((i) => i.name))})`)
  })

  await group('W5. The dead take no more turns', async () => {
    const f = await fixture({ playerTurns: 1, hp: 0 }, { is_unconscious: 1, death_save_failures: 2 })
    // The one-in-ten rescue is already rolled and lost: it is not what is tested here.
    for (const key of [0, 1]) await dbRun("INSERT INTO last_chance_rolls (session_id, fight_key, character_id, roll, saved, savior_json) VALUES (?, ?, ?, 99, 0, '{}')", [f.sessionId, key, f.characterId])
    llm.reply('The ogre brings the club down. [HP_CHANGE: delta=-9 reason="ogre club"]')
    const r = await f.say('I stand my ground')
    check((await f.hero()).is_dead === 1, 'the blow kills (the rules already did this)')
    check(/has died\. Their story ends here\./.test(r.body?.narrative || '') && r.body?.characterDead, 'the player is told in plain words, in the story')
    check(!r.body?.rollPrompts, 'and asked for no more rolls')
    check(/has died/.test((await f.active())?.characterDead || ''), 'coming back says the same')
    llm.reset()
    const more = await f.say('I get up')
    check(more.status === 409 && more.body.code === 'CHARACTER_DEAD' && llm.callCount === 0, `another turn is refused before any model call (got ${more.status})`)
    await dbRun("UPDATE dm_sessions SET status = 'paused' WHERE id = ?", [f.sessionId])
    const resumed = await server.post(`/api/dm-session/${f.sessionId}/resume`)
    check(resumed.status === 200 && resumed.body.characterDead === true && llm.callCount === 0, 'a paused session opens only to be ended')
    llm.reply('SUMMARY: The hero fell.\nDANGER: 9')
    const ended = await server.post(`/api/dm-session/${f.sessionId}/end`, { downtimeChoice: { path: 'clean' } })
    check(ended.status === 200 && ended.body.summary === 'The hero fell.', 'the session can still be ended and kept')
    await dbRun('UPDATE dm_sessions SET rewards_claimed = 1 WHERE id = ?', [f.sessionId])
    const again = await server.post('/api/dm-session/start', { characterId: f.characterId })
    check(again.status === 409 && again.body.code === 'CHARACTER_DEAD', `and no new one can be started (got ${again.status})`)
  })

  await group('W7. The player rolls their own haggle', async () => {
    const f = await fixture()
    const shop = await insertRow('merchant_inventories', { campaign_id: f.campaignId, merchant_name: 'Orla', merchant_type: 'general' })
    const haggle = (body) => call('POST', `/api/merchant/${shop}/haggle`, { characterId: f.characterId, skill: 'Persuasion', ...body })
    const none = await haggle({})
    check(none.status === 400 && /Roll a d20/.test(none.body.error), `without a number the engine asks for one instead of rolling (got ${none.status})`)
    check((await haggle({ rollValue: 25 })).status === 400 && (await haggle({ rollValue: 0 })).status === 400, 'a number no d20 shows is refused')
    const r = await haggle({ rollValue: 13 })
    check(r.status === 200 && r.body.roll === 13, "the player's number is the one used")
  })
} finally {
  restoreLlm()
  await server.close()
  http.close()
  await dbRun('DROP TRIGGER IF EXISTS test_refuse')
  await purgeFixtures(made)
  db.close?.()
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed ? 1 : 0)

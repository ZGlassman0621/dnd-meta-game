// tests/revivify.test.js — a companion's Revivify brings a dead player character
// back (Zach, 2026-12-21; 2024 PHB: within a minute, a 300+ GP diamond, 1 HP).
// The real turn route on the runner's throwaway database, models stubbed.
import { initDatabase, dbGet, dbRun } from '../server/database.js'
import { installLlmStub, restoreLlm, seedTurnFixture, startTurnServer } from './helpers/llmHarness.js'
import { purgeFixtures } from './helpers/purgeFixtures.js'

let passed = 0
let failed = 0
const check = (ok, name) => { if (ok) { passed++; console.log(`  ✓ ${name}`) } else { failed++; console.log(`  ✗ ${name}`) } }
const group = async (name, fn) => {
  console.log(`\n== ${name}`)
  try { await fn() } catch (e) { check(false, `ran to the end (${e.stack?.split('\n').slice(0, 2).join(' ')})`) }
}
const J = JSON.stringify
await initDatabase()
const llm = installLlmStub({ strict: false, fallback: 'The wind moves in the trees.' })
const server = await startTurnServer()
const made = []
let n = 0
const DIAMOND = { name: 'Diamond', quantity: 1, value_gp: 300 }
const FINAL = 'Their story ends here.'

/** A character one failed save from death, with a cleric at their side. */
async function party({ inventory = [DIAMOND, { name: 'Holy Symbol', quantity: 1 }], companion = {}, conditions = null } = {}) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_REVIVE${++n}`, playerTurns: 1, hp: 0, maxHp: 20 })
  made.push(f)
  await dbRun('UPDATE characters SET is_unconscious = 1, death_save_failures = 2, inventory = ?, active_conditions = COALESCE(?, active_conditions) WHERE id = ?', [J(inventory), conditions, f.characterId])
  f.ally = `Lyra${n}`
  f.npcId = Number((await dbRun("INSERT INTO npcs (name, race, gender) VALUES (?, 'human', 'female')", [f.ally])).lastInsertRowid)
  const row = { npc_id: f.npcId, recruited_by_character_id: f.characterId, status: 'active', progression_type: 'class_based', companion_class: 'Cleric', companion_level: 5, companion_current_hp: 30, companion_max_hp: 30, companion_ability_scores: J({ str: 10, dex: 10, con: 12, int: 10, wis: 16, cha: 10 }), ...companion }
  f.companionId = Number((await dbRun(`INSERT INTO companions (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row))).lastInsertRowid)
  // The 5% rescue from death has had its roll, so every death here is certain.
  for (const key of [0, 1]) await dbRun('INSERT INTO last_chance_rolls (session_id, fight_key, character_id, roll, saved, savior_json) VALUES (?, ?, ?, 99, 0, \'{}\')', [f.sessionId, key, f.characterId])
  f.hero = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId])
  f.slots = async () => (await dbGet('SELECT companion_spell_slots_used AS s FROM companions WHERE id = ?', [f.companionId])).s
  f.pack = async () => JSON.parse((await f.hero()).inventory).map((i) => i.name)
  f.cfg = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config || '{}')
  f.say = (action, extra) => server.post(`/api/dm-session/${f.sessionId}/message`, { action, ...extra })
  f.revive = () => f.say(`${f.ally} casts Revivify.`, { revive: true })
  f.die = () => { llm.reset(); llm.reply('The bleeding does not stop. [HP_CHANGE: delta=-5 reason="wounds"]'); return f.say('I hold on') }
  return f
}
/** The same party in a fight: hero, wolf, companion, in that order. */
async function fight(opts) {
  const f = await party(opts)
  f.wolf = Number((await dbRun("INSERT INTO combat_enemies (session_id, encounter_seq, name, status, current_hp, max_hp) VALUES (?, 1, 'Wolf', 'active', 40, 40)", [f.sessionId])).lastInsertRowid)
  const { ledgerKeyForPlayer, ledgerKeyForCompanion } = await import('../server/services/turnLedgerService.js')
  const { initializeTurnOrder } = await import('../server/services/combatTurnService.js')
  await initializeTurnOrder(f.sessionId, 1, [
    { name: `${f.ally}'s charge`, type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
    { name: 'Wolf', type: 'enemy', key: `enemy:${f.wolf}`, initiative: 15 },
    { name: f.ally, type: 'companion', key: await ledgerKeyForCompanion({ id: f.companionId, npc_id: f.npcId }), initiative: 10 },
  ])
  // The third failed save: the player's own d20.
  f.die = async (...replies) => {
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [J({ pendingDeathSave: { characterId: f.characterId, postedAt: 1 } }), f.sessionId])
    llm.reset()
    replies.forEach((r) => llm.reply(r))
    return f.say('3')
  }
  return f
}

try {
  await group('Outside a fight: offered, cast, alive with 1 HP', async () => {
    const f = await party()
    const r = await f.die()
    check((await f.hero()).is_dead === 1 && r.body.revival?.caster === f.ally, `death comes with an offer (${J(r.body.revival)})`)
    check(r.body.narrative.includes(`${f.ally} can still bring them back`) && !r.body.narrative.includes(FINAL), 'the story says so, and does not say it is over')
    const back = (await server.get(`/api/dm-session/active/${f.characterId}`)).body.session
    check(back.revival?.caster === f.ally && !back.characterDead.includes(FINAL), 'coming back to the session shows the same offer')
    llm.reset()
    check((await f.say('I get up')).status === 409 && llm.callCount === 0, 'the dead still take no other turn')
    llm.reply('Light floods in, and you breathe.')
    const up = await f.revive()
    const h = await f.hero()
    check(up.status === 200 && h.is_dead === 0 && h.current_hp === 1 && h.is_unconscious === 0 && h.death_save_failures === 0, `alive with 1 Hit Point (${up.status}, ${h.current_hp})`)
    check(!(await f.pack()).includes('Diamond') && (await f.pack()).includes('Holy Symbol') && await f.slots() === '{"3":1}', 'the diamond and a 3rd-level slot are spent')
    check(up.body.narrative.includes('returns to life with 1 HP') && !up.body.characterDead && !up.body.revival, 'the player is told, and play goes on')
    llm.reply('The road waits.')
    check((await f.say('I stand up')).status === 200, 'the next turn is an ordinary one')
  })

  await group('Without what the spell needs, death stands', async () => {
    const cases = [
      ['no diamond', { inventory: [] }],
      ['a diamond worth too little', { inventory: [{ ...DIAMOND, value_gp: 100 }] }],
      ['no 3rd-level slot left', { companion: { companion_spell_slots_used: '{"3":2}' } }],
      ['a cleric too low in level', { companion: { companion_level: 4 } }],
      ['a class without the spell', { companion: { companion_class: 'Wizard' } }],
      ['a recorded spell list without it', { companion: { spells_known: J(['Cure Wounds', 'Bless']) } }],
      ['the companion down', { companion: { companion_current_hp: 0 } }],
      ['the companion silenced', { companion: { active_conditions: J(['silenced']) } }],
    ]
    for (const [name, opts] of cases) {
      const f = await party(opts)
      const r = await f.die()
      check(!r.body.revival && r.body.characterDead?.includes(FINAL) && (await f.revive()).status === 409 && (await f.hero()).is_dead === 1, name)
    }
    const life = await party({ companion: { companion_subclass: 'Life Domain', spells_known: J(['Cure Wounds']) } })
    check((await life.die()).body.revival, 'a Life cleric always has it prepared, listed or not')
  })

  await group('Too late', async () => {
    const f = await party()
    await f.die()
    const cfg = await f.cfg()
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [J({ ...cfg, death: { ...cfg.death, hour: cfg.death.hour - 1 } }), f.sessionId])
    const r = await f.revive()
    check(r.status === 409 && r.body.error.includes(FINAL) && (await f.pack()).includes('Diamond'), 'once time has moved on it is refused, and the diamond is kept')
  })

  await group('In a fight: the companion casts it on their own turn', async () => {
    const f = await fight()
    const r = await f.die('You lie still.', 'The wolf sniffs the air.', `${f.ally} shouts your name.`)
    check((await f.hero()).is_dead === 1 && r.body.revival?.caster === f.ally, `the third failed save kills, with the offer (${J(r.body.revival)})`)
    const { death } = await f.cfg()
    check(death?.round === 1, `the death is stamped in the round it happened (${death?.round})`)
    llm.reset()
    llm.reply('The wolf circles the body.')
    llm.reply('The wolf snarls and backs off a step.')
    const up = await f.revive()
    const h = await f.hero()
    check(h.is_dead === 0 && h.current_hp === 1 && await f.slots() === '{"3":1}', `alive again (${up.status}, HP ${h.current_hp})`)
    const text = up.body.narrative
    check(text.indexOf('backs off a step') > -1 && text.indexOf('backs off a step') < text.indexOf('casts Revivify: '), 'after the wolf has had its turn')
    check(llm.callCount === 2 && !text.includes('SPELL_CAST'), `the cast itself is the engine's, not another DM call (${llm.callCount})`)
    check(up.body.turnState?.turnOrder?.[up.body.turnState.currentTurn]?.type === 'player', "and it is the player's turn")

    const late = await fight()
    await dbRun('UPDATE combat_turn_state SET round_number = 11 WHERE session_id = ?', [late.sessionId])
    await dbRun('UPDATE characters SET is_dead = 1 WHERE id = ?', [late.characterId])
    const at = async (round) => {
      const cfg = await late.cfg()
      const { absoluteHour, clockFor } = await import('../server/services/healersKitService.js')
      await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [J({ ...cfg, death: { seq: 1, round, hour: absoluteHour(await clockFor(late.characterId)) } }), late.sessionId])
      return !!(await server.get(`/api/dm-session/active/${late.characterId}`)).body.session.revival
    }
    check(await at(2) === true && await at(1) === false, 'ten rounds is the minute: the tenth still works, the eleventh does not')
  })

  await group('The companion falls before they can cast', async () => {
    const f = await fight()
    await f.die('You lie still.')
    check((await f.hero()).is_dead === 1, 'the hero is dead')
    llm.reset()
    llm.reply('The wolf turns.')
    await dbRun(`CREATE TRIGGER test_wolf_bites AFTER UPDATE OF current_index ON combat_turn_state WHEN NEW.session_id = ${f.sessionId}
      BEGIN UPDATE companions SET companion_current_hp = 0 WHERE id = ${f.companionId}; END`)
    const r = await f.revive()
    await dbRun('DROP TRIGGER test_wolf_bites')
    check((await f.hero()).is_dead === 1 && (await f.pack()).includes('Diamond') && !r.body.revival && r.body.characterDead?.includes(FINAL), 'no cast, nothing spent, and the ending is told')
  })

  await group('The rules around it', async () => {
    const alive = await party()
    await dbRun('UPDATE characters SET current_hp = 5, is_unconscious = 0, death_save_failures = 0 WHERE id = ?', [alive.characterId])
    llm.reset()
    llm.reply(`${alive.ally} prays. [SPELL_CAST: Spell="Revivify" Level=3 Caster="${alive.ally}" Target="Player"]`)
    const r = await alive.say('I sit by the fire')
    check((await alive.pack()).includes('Diamond') && !(await alive.slots())?.includes('3') && r.body.narrative.includes('is not dead'), 'cast on the living, it is refused and nothing is spent')

    const tired = await party({ conditions: J(['exhaustion_2', 'poisoned']) })
    await tired.die()
    await tired.revive()
    const left = JSON.parse((await tired.hero()).active_conditions)
    check(left.includes('exhaustion_1') && !left.includes('exhaustion_2') && left.includes('poisoned'), `one level of Exhaustion is gone, the poison is not (${J(left)})`)
  })
} finally {
  restoreLlm()
  await server.close()
  await dbRun('DROP TRIGGER IF EXISTS test_wolf_bites')
  for (const f of made) { await dbRun('DELETE FROM companions WHERE id = ?', [f.companionId]).catch(() => {}); await dbRun('DELETE FROM npcs WHERE id = ?', [f.npcId]).catch(() => {}) }
  await purgeFixtures(made)
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed ? 1 : 0)

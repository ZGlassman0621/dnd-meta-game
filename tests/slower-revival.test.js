// tests/slower-revival.test.js — slower revival (Zach, 2026-12-21; docs/pm/slower-revival).
// After Revivify's minute the companions decide, as themselves, whether to carry
// the body to help; and the spells that raise the dead work on companions too.
// The real turn route on the runner's throwaway database, models stubbed.
import { initDatabase, dbGet, dbRun } from '../server/database.js'
import { installLlmStub, restoreLlm, seedTurnFixture, startTurnServer } from './helpers/llmHarness.js'
import { purgeFixtures } from './helpers/purgeFixtures.js'

let passed = 0
let failed = 0
const check = (ok, name) => { if (ok) { passed++; console.log(`  ✓ ${name}`) } else { failed++; console.log(`  ✗ ${name}`) } }
const only = process.env.ONLY
const group = async (name, fn) => {
  if (only && !name.includes(only)) return
  console.log(`\n== ${name}`)
  try { await fn() } catch (e) { check(false, `ran to the end (${e.stack?.split('\n').slice(0, 3).join(' ')})`) }
  Math.random = dice
}
const J = JSON.stringify
await initDatabase()
const llm = installLlmStub({ strict: false, fallback: 'The wind moves in the trees.' })
const server = await startTurnServer({ companions: true })
const { absoluteHour, clockFor } = await import('../server/services/healersKitService.js')
const { processResponseMarkers } = await import('../server/services/markerPipeline.js')
const made = []
let n = 0
const dice = Math.random
/** Every engine die comes up at this share of its faces: 0 lowest, 0.999 highest. */
const fix = (share) => { Math.random = () => share }
const DIAMOND = { name: 'Diamond', quantity: 1, value_gp: 500 }
const FINAL = 'Their story ends here.'
const asked = (i) => J(llm.calls.at(i)?.messages ?? llm.calls.at(i)?.body?.messages)

async function addCompanion(f, name, row = {}) {
  const npcId = Number((await dbRun("INSERT INTO npcs (name, race, gender) VALUES (?, 'human', 'female')", [name])).lastInsertRowid)
  const c = { npc_id: npcId, recruited_by_character_id: f.characterId, status: 'active', progression_type: 'class_based', companion_class: 'Fighter', companion_level: 5, companion_current_hp: 40, companion_max_hp: 40, companion_ability_scores: J({ str: 16, dex: 10, con: 12, int: 10, wis: 10, cha: 10 }), ...row }
  const id = Number((await dbRun(`INSERT INTO companions (${Object.keys(c).join(', ')}) VALUES (${Object.keys(c).map(() => '?').join(', ')})`, Object.values(c))).lastInsertRowid)
  const one = { id, npcId, name, row: () => dbGet('SELECT * FROM companions WHERE id = ?', [id]) }
  f.company.push(one)
  return one
}

/** A hero one failed save from death, companions at their side, and places on record. */
async function party({ companions = [{}], places = [{}], gold = 1000, inventory = [] } = {}) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_SLOW${++n}`, playerTurns: 1, hp: 0, maxHp: 20 })
  made.push(f)
  f.name = `TEST_SLOW${n} Hero`
  f.company = []
  await dbRun('UPDATE characters SET is_unconscious = 1, death_save_failures = 2, inventory = ?, gold_gp = ?, gold_sp = 0, gold_cp = 0 WHERE id = ?', [J(inventory), gold, f.characterId])
  for (const [i, c] of companions.entries()) await addCompanion(f, `${['Bram', 'Lyra', 'Osric'][i]}${n}`, c)
  // Where they are, and what lies around it.
  const at = (p) => ({ campaign_id: f.campaignId, region: 'the Vale', danger_level: 1, connected_locations: '[]', ...p })
  const put = async (p) => Number((await dbRun(`INSERT INTO locations (${Object.keys(p).join(', ')}) VALUES (${Object.keys(p).map(() => '?').join(', ')})`, Object.values(p))).lastInsertRowid)
  f.keep = await put(at({ name: `TEST_SLOW${n}_Keep`, location_type: 'fortress' }))
  for (const p of places) f.placeId = await put(at({ name: `Dawn Temple ${n}`, location_type: 'temple', connected_locations: J([{ location_id: f.keep, travel_time_hours: 48 }]), ...p }))
  f.place = `Dawn Temple ${n}`
  for (const key of [0, 1]) await dbRun('INSERT INTO last_chance_rolls (session_id, fight_key, character_id, roll, saved, savior_json) VALUES (?, ?, ?, 99, 0, \'{}\')', [f.sessionId, key, f.characterId])
  f.hero = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId])
  f.cfg = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config || '{}')
  f.hour = async () => absoluteHour(await clockFor(f.characterId))
  f.say = (action, extra) => server.post(`/api/dm-session/${f.sessionId}/message`, { action, ...extra })
  f.active = async () => (await server.get(`/api/dm-session/active/${f.characterId}`)).body.session
  /** One Continue: the DM's scene, then what each person asked answers. */
  f.goOn = async (...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return f.say('The story goes on without me.', { goOn: true }) }
  f.die = async () => { llm.reset(); llm.reply('The bleeding does not stop. [HP_CHANGE: delta=-5 reason="wounds"]'); return f.say('I hold on') }
  f.carry = (i = 0, why = 'they carried me once') => `${f.company[i].name} lifts you. [BODY_CARRY: Companion="${f.company[i].name}" Choice="carry" Reason="${why}"]`
  f.cast = (spell, target, extra = '') => processResponseMarkers(`[SPELL_CAST: Spell="${spell}" Target="${target}"${extra}]`, { characterId: f.characterId, sessionId: f.sessionId, narrative: '' }).then((r) => r.handlerResults[0]?.result)
  return f
}
const CAST = (more = 'Payment="gold" Gold=200') => `The priest lays the stone on your brow. [REVIVAL_RITE: Choice="cast" ${more} Reason="mercy"]`
/** Conditions as stored. */
const conds = (row) => JSON.parse(row.active_conditions || '[]')
/** What the player could take as a promise. */
const PROMISE = /revivif|raise dead|resurrect|bring (you|them) back|temple/i

try {
  await group('A loyal companion, a temple in reach: carried there and raised', async () => {
    const f = await party()
    fix(0.99) // no trouble on the road
    const r = await f.die()
    check((await f.hero()).is_dead === 1 && r.body.goesOn === true && r.body.characterDead === `${f.name} has died.`, 'the page says only that they died, and Continue')
    check(!PROMISE.test(r.body.narrative + r.body.characterDead) && llm.callCount === 1, 'nothing promises rescue, and nobody has decided anything yet')
    const at = await f.hour()

    const choice = await f.goOn('Rain falls on the body.', f.carry())
    const told = asked(1)
    check(told.includes(`You control ${f.company[0].name}`) && told.includes('own choice') && told.includes('Not doing it is as good an answer'), 'the companion chooses as themselves, not by order')
    check(told.includes(f.place) && told.includes('2 days') && told.includes('500 GP') && told.includes('hold 1000 GP'), 'knowing where, how far and what it costs')
    check(choice.body.narrative.includes('lifts you') && !choice.body.narrative.includes('BODY_CARRY') && choice.body.goesOn && (await f.hero()).is_dead === 1, 'and the player reads it, with no marker in it')

    const road = await f.goOn('Two days they walk. [TIME_ADVANCE: Hours=9]')
    check(asked(0).includes('carried') && asked(0).includes('2 days') && asked(0).includes('Nothing stopped them'), 'the DM tells the road the engine decided')
    check(await f.hour() - at === 48 && road.body.narrative.includes(`carried ${f.name}'s body to ${f.place}: 2 days`), `two days pass, once (${await f.hour() - at} hours)`)

    const rite = await f.goOn('They knock.', CAST())
    const h = await f.hero()
    check(asked(1).includes('own choice') && asked(1).includes('2000 GP') && asked(1).includes('500 GP left'), 'the priest is asked, and knows the usual price and what is in the purse')
    check(h.is_dead === 0 && h.current_hp === 1 && h.is_unconscious === 0 && h.death_save_failures === 0, `alive with 1 HP (${h.current_hp})`)
    check(conds(h).includes('ordeal_4') && h.gold_gp === 300 && !h.inventory.includes('Diamond'), `-4 to every d20 roll; 500 GP of diamond and 200 GP paid (${h.active_conditions}, ${h.gold_gp})`)
    check(!rite.body.characterDead && rite.body.narrative.includes(`returns ${f.name} to life with 1 HP`) && rite.body.narrative.includes('200 GP'), 'the player is told what happened and what it cost')
    check(h.current_location === f.place && await f.hour() - at === 49, 'at the temple, an hour later')
    const fact = await dbGet("SELECT * FROM canon_facts WHERE character_id = ? AND category = 'event'", [f.characterId])
    check(fact?.fact.includes(f.company[0].name) && fact.fact.includes(f.place) && fact.is_active === 1, 'it is on record, with who carried them')
    llm.reset()
    llm.reply('The road waits.')
    check((await f.say('I stand up')).status === 200, 'and the player plays on')
  })

  await group('Refused: the ending stands, with the reason in the story', async () => {
    const f = await party({ companions: [{}, {}] })
    await f.die()
    const [bram, lyra] = f.company
    const r = await f.goOn('Rain falls.', `Bram shakes his head. [BODY_CARRY: Choice="refuse" Reason="the dead should rest"]`, `Lyra walks. [BODY_CARRY: Choice="leave" Reason="nothing holds her here"]`)
    check(r.body.narrative.includes('the dead should rest') && r.body.narrative.includes('nothing holds her here') && r.body.characterDead.includes(FINAL) && !r.body.goesOn, 'both reasons are told, and the story ends')
    check(asked(2).includes(`${bram.name} will not carry the body`), 'the second knew what the first chose')
    check((await lyra.row()).status === 'departed' && (await bram.row()).status === 'active', 'whoever left has left')
    check((await f.goOn()).status === 409 && llm.callCount === 0 && !(await f.active()).goesOn, 'there is no second attempt')
  })

  await group('No help to reach: the ending stands, and nobody is asked for the impossible', async () => {
    const cases = [
      ['nothing on record', { places: [] }],
      ['only a village', { places: [{ location_type: 'village' }] }],
      ['an abandoned temple', { places: [{ current_state: 'abandoned' }] }],
      ['a temple three weeks off', { places: [{ connected_locations: null, region: 'far', __road: 504 }] }],
    ]
    for (const [name, opts] of cases) {
      const f = await party({ places: opts.places.map(({ __road, ...p }) => p) })
      if (opts.places[0]?.__road) await dbRun('UPDATE locations SET connected_locations = ? WHERE id = ?', [J([{ location_id: f.keep, travel_time_hours: opts.places[0].__road }]), f.placeId])
      await f.die()
      const r = await f.goOn('She sits by you until morning.')
      check(llm.callCount === 1 && r.body.narrative.includes('Nobody within reach') && r.body.characterDead.includes(FINAL) && (await f.hero()).is_dead === 1, name)
    }
    const far = await party({ places: [{ location_type: 'city', connected_locations: '[]' }], gold: 30000 })
    await dbRun('UPDATE locations SET connected_locations = ? WHERE id = ?', [J([{ location_id: far.keep, travel_time_hours: 504 }]), far.placeId])
    fix(0.99)
    await far.die()
    await far.goOn('Rain.', far.carry())
    await far.goOn('Three weeks.')
    const r = await far.goOn('The city.', CAST('Payment="gold" Gold=20000'))
    const h = await far.hero()
    check(asked(1).includes('Resurrection') && h.is_dead === 0 && h.current_hp === 20 && conds(h).includes('ordeal_4') && h.gold_gp === 9000, `past ten days, a city can still cast Resurrection, for its own price (${h.current_hp} HP, ${h.gold_gp} GP, ${r.status})`)
  })

  await group('What the rite takes', async () => {
    const at = async (opts, answer) => {
      const f = await party(opts)
      fix(0.99)
      await f.die()
      await f.goOn('Rain.', f.carry())
      await f.goOn('They walk.')
      f.last = await f.goOn('They knock.', ...(answer ? [answer] : []))
      return f
    }
    const poor = await at({ gold: 100 })
    check((await poor.hero()).gold_gp === 100 && poor.last.body.narrative.includes('diamond worth 500 GP') && poor.last.body.characterDead.includes(FINAL), 'no diamond and no gold for one: nothing is spent, and it is said why')
    const shut = await at({}, 'The doors stay shut. [REVIVAL_RITE: Choice="refuse" Reason="their god does not know this one"]')
    check((await shut.hero()).gold_gp === 1000 && shut.last.body.narrative.includes('does not know this one') && shut.last.body.characterDead.includes(FINAL), 'a priest may refuse, and nothing is spent')
    const debt = await at({ gold: 0, inventory: [DIAMOND] }, CAST('Payment="debt"'))
    const owed = await dbGet('SELECT * FROM lasting_costs WHERE character_id = ?', [debt.characterId])
    check((await debt.hero()).is_dead === 0 && owed?.kind === 'debt' && owed.owed_to.includes(debt.place) && !(await debt.hero()).inventory.includes('Diamond'), 'a debt is a price like any other, and the party\'s own diamond is used')
    const serve = await at({ gold: 500 }, CAST('Payment="service"'))
    check((await dbGet('SELECT kind FROM lasting_costs WHERE character_id = ?', [serve.characterId]))?.kind === 'obligation' && (await serve.hero()).gold_gp === 0, 'so is a service')
    const short = await at({ gold: 600 }, CAST('Payment="gold" Gold=99999'))
    const rest = await dbGet('SELECT * FROM lasting_costs WHERE character_id = ?', [short.characterId])
    check((await short.hero()).gold_gp === 0 && rest?.kind === 'debt' && rest.reason.includes('1900'), `no more than the book's 2,000 GP is asked, and what is not there is owed (${rest?.reason})`)
    const shared = await at({ gold: 100, companions: [{ gold_gp: 450 }] }, CAST('Payment="gold" Gold=50'))
    check((await shared.hero()).is_dead === 0 && (await shared.hero()).gold_gp === 0 && (await shared.company[0].row()).gold_gp === 0, 'whoever carried them pays too')
  })

  await group('The road goes wrong', async () => {
    const travel = async (share, opts = {}) => {
      const f = await party({ places: [{ danger_level: 5 }], ...opts })
      await f.die()
      fix(0.01) // trouble
      const { checkForEncounter } = await import('../server/services/travelService.js')
      if (!checkForEncounter(5, 48).occurs) throw new Error('the fixture meets no trouble')
      const real = Math.random
      const rolls = share
      llm.reset()
      // Trouble is rolled when the scene opens; the carriers' check after they choose.
      const seen = []
      Math.random = () => { seen.push(1); return seen.length === 1 ? 0.01 : rolls }
      f.first = await f.goOn('Rain.', f.carry())
      Math.random = real
      f.kept = (await f.cfg()).death?.slow?.road
      f.last = await f.goOn('They walk.')
      return f
    }
    const past = await travel(0.95)
    check(past.kept.outcome === 'past' && past.last.body.goesOn === true && (await past.company[0].row()).companion_current_hp === 40, `a good roll comes through unhurt (${past.kept.outcome})`)
    const hurt = await travel(0.3)
    check(hurt.kept.outcome === 'hurt' && hurt.kept.hours > 48 && (await hurt.company[0].row()).companion_current_hp === 30 && hurt.last.body.goesOn, `a poor one costs time and blood (${J(hurt.kept)})`)
    const lost = await travel(0)
    check(lost.kept.outcome === 'lost' && lost.last.body.narrative.includes('body was lost') && lost.last.body.characterDead.includes(FINAL) && (await lost.hero()).is_dead === 1, 'the worst loses the body, and that is final')
    check(asked(0).includes('THE BODY WAS LOST'), 'and the DM tells it')
  })

  await group('A companion who can cast it themselves', async () => {
    const cleric = { companion_class: 'Cleric', companion_level: 9, companion_ability_scores: J({ str: 10, dex: 10, con: 12, int: 10, wis: 16, cha: 10 }), spells_known: J(['Raise Dead']) }
    const inventory = [DIAMOND, { name: 'Holy Symbol', quantity: 1 }]
    const f = await party({ companions: [cleric], places: [], inventory })
    await f.die()
    await f.goOn('Rain.', f.carry(0, 'faith'))
    const r = await f.goOn('She kneels.', 'Light runs through you.')
    const h = await f.hero()
    check(h.is_dead === 0 && conds(h).includes('ordeal_4') && !h.inventory.includes('Diamond') && JSON.parse((await f.company[0].row()).companion_spell_slots_used)['5'] === 1, `no temple needed: the slot and the diamond are hers (${r.body.narrative.slice(-160)})`)
    const spent = await party({ companions: [{ ...cleric, companion_spell_slots_used: '{"5":1}' }], places: [], inventory })
    await spent.die()
    const at = await spent.hour()
    await spent.goOn('Rain.', spent.carry())
    await spent.goOn('She sleeps, then kneels.', 'Light.')
    check((await spent.hero()).is_dead === 0 && await spent.hour() - at === 9, 'with no slot left she sleeps on it first')
    const no = await party({ companions: [cleric], places: [], inventory })
    await no.die()
    await no.goOn('Rain.', 'She prays for your rest. [BODY_CARRY: Choice="refuse" Reason="your time had come"]')
    check((await no.hero()).is_dead === 1 && (await no.hero()).inventory.includes('Diamond'), 'having the power is not having to use it')
  })

  await group('A reply that chooses nothing', async () => {
    const f = await party()
    fix(0.99)
    await f.die()
    const r = await f.goOn('Rain.', `${f.company[0].name} stares at the ground.`)
    check(r.body.goesOn === true && !(await f.cfg()).death.over, 'is not taken for an answer: they are asked again')
    const again = await f.goOn('Rain.', 'Still nothing.')
    check(again.body.characterDead.includes(FINAL) && !again.body.goesOn, 'once more, and then it is over')
  })

  await group('Nobody left, and a fight still running', async () => {
    const alone = await party({ companions: [] })
    check((await alone.die()).body.characterDead.includes(FINAL), 'a hero who dies alone gets the ending at once')
    // A companion at 0 hit points rolls a death save every message, and a natural 20 puts them on their feet: the die is set.
    const down = await party({ companions: [{ companion_current_hp: 0 }] })
    fix(0.5)
    check((await down.die()).body.characterDead.includes(FINAL), 'so does one whose companions are all down')
    const up = await party({ companions: [{ companion_current_hp: 0 }] })
    fix(0.999)
    const rose = await up.die()
    check(rose.body.goesOn === true && !rose.body.characterDead.includes(FINAL) && (await up.company[0].row()).companion_current_hp === 1, 'but not if one of them rolls a natural 20 and gets up in that moment')
    Math.random = dice
    const f = await party()
    const { initializeTurnOrder } = await import('../server/services/combatTurnService.js')
    const { ledgerKeyForPlayer, ledgerKeyForCompanion } = await import('../server/services/turnLedgerService.js')
    const wolf = Number((await dbRun("INSERT INTO combat_enemies (session_id, encounter_seq, name, status, current_hp, max_hp) VALUES (?, 1, 'Wolf', 'active', 40, 40)", [f.sessionId])).lastInsertRowid)
    await initializeTurnOrder(f.sessionId, 1, [
      { name: f.name, type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
      { name: 'Wolf', type: 'enemy', key: `enemy:${wolf}`, initiative: 15 },
      { name: f.company[0].name, type: 'companion', key: await ledgerKeyForCompanion({ id: f.company[0].id, npc_id: f.company[0].npcId }), initiative: 10 },
    ])
    await dbRun('UPDATE characters SET is_dead = 1 WHERE id = ?', [f.characterId])
    await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [J({ death: { seq: 1, round: 1, hour: await f.hour() } }), f.sessionId])
    check((await f.active()).goesOn === true, 'the companions fight on without them')
    const r = await f.goOn('The wolf circles.', '[ENEMY_FLEE: Enemy="Wolf"] It bolts.')
    check(r.body.combatEnd === true && r.body.goesOn === true && !(await f.cfg()).death.slow, 'and only when it is over does anybody turn to the body')
    await f.goOn('Quiet.', f.carry())
    check((await f.cfg()).death.slow?.carriers?.length === 1, 'then they choose')
  })

  await group('The penalty for having been dead', async () => {
    const cs = await import('../server/services/conditionService.js')
    const f = await party()
    await dbRun('UPDATE characters SET is_dead = 0, current_hp = 10, is_unconscious = 0, death_save_failures = 0 WHERE id = ?', [f.characterId])
    await cs.setOrdeal('player', f.characterId, 4)
    check(cs.d20Penalty(['ordeal_4', 'exhaustion_1']) === -6 && cs.conditionRollEffects(['ordeal_3'], 'save', 'Wisdom').penalty === -3 && cs.conditionAttackEffects(['ordeal_4']).penalty === -4, 'checks, saves and attacks all carry it, on top of exhaustion')
    const { resolveConcentrationSave } = await import('../server/services/concentrationService.js')
    await dbRun("UPDATE characters SET concentrating_on = 'Bless' WHERE id = ?", [f.characterId])
    check((await resolveConcentrationSave(f.characterId, 12, 5)).penalty === -4, 'so does a concentration save')
    const lift = async (type) => (await processResponseMarkers(`[${type}: Target="Player" Condition="ordeal_4"]`, { characterId: f.characterId, sessionId: f.sessionId, narrative: '' })).handlerResults[0]?.result?.success
    check(await lift('CONDITION_REMOVE') === false && conds(await f.hero()).includes('ordeal_4'), 'the DM cannot lift it')
    await cs.setOrdeal('companion', f.company[0].id, 4)
    const byHand = await server.post(`/api/companion/${f.company[0].id}/conditions/remove`, { condition: 'ordeal_4' })
    check(byHand.status === 400 && conds(await f.company[0].row()).includes('ordeal_4'), 'nor can anybody by hand')
    const { applyRest } = await import('../server/services/restTimeService.js')
    await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' })
    check(conds(await f.hero()).includes('ordeal_3') && conds(await f.company[0].row()).includes('ordeal_3'), 'a long rest takes one off, for the hero and a companion alike')
    for (let i = 0; i < 3; i++) {
      await dbRun('UPDATE characters SET last_long_rest_hour = NULL WHERE id = ?', [f.characterId]) // another night: one long rest in 24 hours
      await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' })
    }
    check(!conds(await f.hero()).some((c) => c.startsWith('ordeal')), 'and four end it')

    await cs.setOrdeal('player', f.characterId, 4)
    fix(0.5)
    await processResponseMarkers('[COMBAT_START: Enemies="Wolf"]', { characterId: f.characterId, sessionId: f.sessionId, narrative: '' })
    const { resolvePlayerInitiative } = await import('../server/services/combatLoopService.js')
    const init = await resolvePlayerInitiative(f.sessionId, 10)
    check(init?.entry.initiative === 6 && init.math.includes('back from death'), `initiative is a d20 test too (${init?.math})`)
  })

  await group('Spells that raise the dead, on a companion', async () => {
    /** The hero is a cleric with slots; the first companion has just died. */
    const mourning = async (opts = {}, hero = 9) => {
      const f = await party({ places: [], inventory: [{ name: 'Holy Symbol', quantity: 1 }, DIAMOND], ...opts })
      await dbRun("UPDATE characters SET class = 'Cleric', level = ?, spell_slots = ?, current_hp = 20, is_unconscious = 0, death_save_failures = 0 WHERE id = ?", [hero, J({ 1: 4, 3: 3, 5: 2, 7: 1 }), f.characterId])
      const { applyCompanionDamage } = await import('../server/services/characterHpService.js')
      // Their own last chance (companions-systems-review CQ5) is spent already: this suite is about after the death.
      f.kill = async (c = f.company[0]) => { await dbRun("INSERT OR IGNORE INTO companion_last_chances (session_id, fight_key, companion_id, roll, saved, savior_json) SELECT s.id, COALESCE((SELECT MAX(encounter_seq) FROM combat_turn_state t WHERE t.session_id = s.id), 0), ?, 100, 0, '{}' FROM dm_sessions s WHERE s.character_id = (SELECT recruited_by_character_id FROM companions WHERE id = ?)", [c.id, c.id]); await applyCompanionDamage(c.id, 40); for (let i = 0; i < 3; i++) await applyCompanionDamage(c.id, 1) }
      await f.kill()
      return f
    }
    const age = (f, hours) => dbRun('UPDATE companions SET death_stamp = ? WHERE id = ?', [J({ seq: null, round: null, hour: f.now - hours }), f.company[0].id])
    const slots = async (f) => JSON.parse((await f.hero()).spell_slots_used || '{}')

    const f = await mourning()
    const [bram] = f.company
    check(JSON.parse((await bram.row()).death_stamp)?.hour === await f.hour(), 'the moment they died is kept')
    llm.reset()
    llm.reply(`You press the stone to his chest. [SPELL_CAST: Spell="Revivify" Level=3 Target="${bram.name}"]`)
    const r = await f.say(`I cast Revivify on ${bram.name}`)
    const back = await bram.row()
    check(back.companion_current_hp === 1 && back.status === 'active' && back.death_save_failures === 0 && back.death_stamp === null, `Revivify brings them back with 1 HP (${back.companion_current_hp})`)
    check((await slots(f))['3'] === 1 && !(await f.hero()).inventory.includes('Diamond') && r.body.narrative.includes(`${bram.name} returns to life with 1 HP`), 'the slot and the diamond bought something, and the player is told')
    check(!conds(back).some((c) => c.startsWith('ordeal')), 'Revivify leaves no penalty')
    const alive = await mourning()
    await alive.cast('Revivify', alive.company[0].name)
    await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [J([DIAMOND]), alive.characterId])
    const no = await alive.cast('Revivify', alive.company[0].name)
    check(no.success === false && no.reason.includes('is not dead') && (await slots(alive))['3'] === 1 && (await alive.hero()).inventory.includes('Diamond'), 'cast on the living, it spends nothing')

    const late = await mourning()
    late.now = await late.hour()
    await age(late, 1)
    const gone = await late.cast('Revivify', late.company[0].name)
    check(gone.success === false && gone.reason.includes('a minute') && !(await slots(late))['3'] && (await late.hero()).inventory.includes('Diamond'), 'an hour late, Revivify is refused and nothing is spent')
    const slow = await late.cast('Raise Dead', late.company[0].name)
    const risen = await late.company[0].row()
    check(slow.revived && risen.companion_current_hp === 1 && conds(risen).includes('ordeal_4') && (await slots(late))['5'] === 1, `Raise Dead still works, with its penalty (${J(slow.reason ?? conds(risen))})`)

    const old = await mourning({ inventory: [{ name: 'Holy Symbol', quantity: 1 }, { ...DIAMOND, value_gp: 1000 }] }, 13)
    old.now = await old.hour()
    await age(old, 241)
    check((await old.cast('Raise Dead', old.company[0].name)).reason.includes('ten days') && !(await slots(old))['5'], 'Raise Dead refuses the eleventh day')
    await dbRun("UPDATE companions SET active_conditions = ? WHERE id = ?", [J(['poisoned']), old.company[0].id])
    await old.cast('Resurrection', old.company[0].name)
    const whole = await old.company[0].row()
    check(whole.companion_current_hp === 40 && conds(whole).join() === 'ordeal_4', `Resurrection does not: all their HP, the poison gone (${whole.active_conditions})`)

    const shy = await mourning()
    const turned = await shy.cast('Raise Dead', shy.company[0].name, ' Choice="unwilling"')
    check(turned.unwilling && !turned.revived && !(await shy.hero()).inventory.includes('Diamond'), 'a spirit may refuse; the spell was still cast')
    await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [J([{ ...DIAMOND, value_gp: 1000 }]), shy.characterId])
    check((await shy.cast('Raise Dead', shy.company[0].name)).reason.includes('refused to return') && (await shy.hero()).inventory.includes('Diamond'), 'and is not asked twice')

    const { castSpell } = await import('../server/services/spellCastService.js')
    const sick = await mourning()
    await castSpell(sick.characterId, 'Cure Wounds', 1, { target: sick.company[0].name, sessionId: sick.sessionId }).catch(() => null)
    const { rollCompanionDeathSave } = await import('../server/services/companionDeathService.js')
    const { useHealersKit } = await import('../server/services/healersKitService.js')
    const save = await rollCompanionDeathSave(sick.company[0].id, { die: 20 })
    const kit = await useHealersKit({ characterId: sick.characterId, sessionId: sick.sessionId, target: sick.company[0].name })
    const still = await sick.company[0].row()
    check(save === null && kit.success === false && still.companion_current_hp === 0 && still.death_save_failures === 3, 'nothing less brings them back: not healing, not a death save, not stabilizing')
  })

  await group('A companion whose death is on record comes back on record', async () => {
    const life = await import('../server/services/npcLifecycleService.js')
    const f = await party({ inventory: [{ name: 'Holy Symbol', quantity: 1 }, DIAMOND], places: [] })
    const [bram] = f.company
    await dbRun("UPDATE characters SET class = 'Cleric', level = 9, spell_slots = ?, current_hp = 20, is_unconscious = 0, death_save_failures = 0 WHERE id = ?", [J({ 5: 1 }), f.characterId])
    await dbRun(`UPDATE companions SET class_resources_json = ? WHERE id = ?`, [J({ attunement: { items: ['Cloak of Protection'] } }), bram.id])
    await life.propagateNpcDeath(bram.npcId, f.campaignId, f.characterId, { cause: 'a fall' })
    check((await bram.row()).status === 'deceased' && !!(await bram.row()).death_stamp, 'a death told by the story is stamped too')
    const r = await f.cast('Raise Dead', bram.name)
    const npc = await dbGet('SELECT lifecycle_status FROM npcs WHERE id = ?', [bram.npcId])
    check(r.revived && npc.lifecycle_status === 'alive' && (await bram.row()).status === 'active', `they are alive everywhere (${r.reason ?? ''})`)
    check(JSON.parse((await bram.row()).class_resources_json).attunement.items.length === 0, 'and attuned to nothing')
    await life.syncDeathsFromCanonFacts(f.campaignId)
    check((await dbGet('SELECT lifecycle_status AS s FROM npcs WHERE id = ?', [bram.npcId])).s === 'alive', 'the next session does not kill them again')
    check(await life.cameBack(f.sessionId, f.characterId, bram.name) === true, 'nor does the chronicle of this one')
    await dbRun('UPDATE companions SET companion_current_hp = 0, death_save_failures = 3 WHERE id = ?', [bram.id])
    check(await life.cameBack(f.sessionId, f.characterId, bram.name) === false, 'unless they died once more')
  })
  await group('In a campaign with chapters: the record, the place, and who knows', async () => {
    const L = await import('../server/services/campaignLedgerService.js')
    const C = await import('../server/services/campaignChapterService.js')
    const R = await import('../server/services/campaignRecallService.js')
    const { recallFixtures } = await import('./helpers/recallFixtures.js')
    const f = await recallFixtures(made).fresh('TEST_SLOWCH')
    f.company = []
    await f.join('Bram Teller')
    await dbRun('UPDATE companions SET companion_current_hp = 30, companion_max_hp = 30, companion_level = 5 WHERE npc_id = ?', [f.npc['Bram Teller']])
    // The first chapter has no temple, and here nobody in its small town raises the dead (the engine rolls that): a companion who would go has nowhere to go.
    await dbRun("UPDATE chapter_places SET offers_json = ? WHERE campaign_id = ? AND origin = 'mentioned'", [J({ inn: true, healer: true, shop: true, raises: 0, favor: false }), f.campaignId])
    const { openStage } = await import('../server/services/slowRevivalService.js')
    const dead = async () => {
      await dbRun('UPDATE characters SET is_dead = 1, current_hp = 0, gold_gp = 800 WHERE id = ?', [f.characterId])
      await dbRun('UPDATE dm_sessions SET session_config = ?, messages = ? WHERE id = ?', [J({ death: { seq: null, round: null, hour: absoluteHour(await clockFor(f.characterId)) - 1 } }), J([{ role: 'system', content: 'You are the DM.' }, { role: 'assistant', content: 'They fall.' }]), f.sessionId])
    }
    await dead()
    check((await openStage(f.sessionId, f.characterId, 'choice', 'the hero')).includes('there is no help'), 'with no temple, and a town that raises nobody, there is no help')
    await dbRun("INSERT INTO locations (campaign_id, name, location_type, region, danger_level, connected_locations) VALUES (?, 'TEST_SLOWCH Abbey', 'temple', 'Test Vale', 1, '[]')", [f.campaignId])
    await dead()
    fix(0.99)
    const go = (...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'on', goOn: true }) }
    await go('Dusk.', 'Bram lifts you. [BODY_CARRY: Choice="carry" Reason="a friend"]')
    await go('They walk.')
    const r = await go('They ask.', CAST('Payment="gold" Gold=100'))
    const [back] = await L.readLedger(f.campaignId, { engine: true, types: ['hero_returned'] })
    const knows = async (npcId) => (await L.readLedger(f.campaignId, { reader: npcId, types: ['hero_returned'] })).length === 1
    check(!r.body.characterDead && back?.detail.carriers.join() === 'Bram Teller' && back.detail.place === 'TEST_SLOWCH Abbey', `it is in the campaign's own record (${J(back?.detail)})`)
    check(await knows(f.npc['Bram Teller']) && !await knows(f.npc['Ilsa Venn']), 'the one who carried them knows; somebody who was not there does not')
    const { block } = await R.recall(f.campaignId, { voices: [f.npc['Bram Teller']] })
    check(/brought (you|them) back|carried the body/i.test(block), 'and it is brought up when that companion is in the scene')
    const chapter = await C.currentChapter(f.campaignId)
    check(chapter.current_place_id === null && (await C.chapterPromptBlock(f.campaignId)).includes('The party is at: TEST_SLOWCH Abbey, away from every place'), 'the DM is told where the party now is')
    await C.enterPlace(f.campaignId, "Wizard's Tower Brewing Co.")
    check((await C.currentChapter(f.campaignId)).current_place_id !== null, 'and they can go back to the chapter')

    // A companion dies, is raised, and dies again: three events, in order.
    const life = await import('../server/services/npcLifecycleService.js')
    const id = f.npc['Bram Teller']
    const events = async () => (await L.readLedger(f.campaignId, { engine: true, types: ['person_died', 'person_returned'] })).filter((e) => Number(e.npc_id) === id).map((e) => e.type).join()
    await life.propagateNpcDeath(id, f.campaignId, f.characterId, { cause: 'a fall' })
    await L.syncLedger(f.campaignId)
    check((await L.deadNpcIds(f.campaignId)).includes(id), 'a companion who died is dead on record')
    await dbRun("UPDATE characters SET class = 'Cleric', level = 9, spell_slots = ?, inventory = ? WHERE id = ?", [J({ 5: 1 }), J([DIAMOND, { name: 'Holy Symbol', quantity: 1 }]), f.characterId])
    const cast = (await processResponseMarkers('[SPELL_CAST: Spell="Raise Dead" Level=5 Target="Bram Teller"]', { characterId: f.characterId, sessionId: f.sessionId, narrative: '' })).handlerResults[0]?.result
    await L.syncLedger(f.campaignId)
    check(cast?.revived && await events() === 'person_died,person_returned' && !(await L.deadNpcIds(f.campaignId)).includes(id), `and alive again once raised (${await events()} ${cast?.reason ?? ''})`)
    await life.propagateNpcDeath(id, f.campaignId, f.characterId, { cause: 'another fall' })
    await L.syncLedger(f.campaignId)
    check(await events() === 'person_died,person_returned,person_died' && (await L.deadNpcIds(f.campaignId)).includes(id), 'a second death is a second event')
  })

  await group('What the penalty looks like to the DM, and migration 136', async () => {
    const { formatCompanionActiveConditionsLine } = await import('../server/services/dmPromptBuilder.js')
    const line = formatCompanionActiveConditionsLine(['ordeal_3', 'poisoned'])
    check(line.includes('-3 to every d20 test') && !line.includes('ordeal'), `in words (${line.trim()})`)
    const { createClient } = await import('@libsql/client')
    const { up } = await import('../server/migrations/136_slower_revival.js')
    const db = createClient({ url: ':memory:' })
    await db.execute('CREATE TABLE companions (id INTEGER PRIMARY KEY, status TEXT, companion_current_hp INTEGER, death_save_failures INTEGER)')
    await db.execute("INSERT INTO companions VALUES (1, 'active', 10, 0), (2, 'deceased', 0, 0), (3, 'active', 0, 3), (4, 'active', 0, 1)")
    await up(db)
    await up(db)
    const rows = (await db.execute('SELECT id, death_stamp FROM companions ORDER BY id')).rows
    check(rows.map((x) => (x.death_stamp ? 1 : 0)).join('') === '0110', 'companions already dead are marked as dead some unknown time ago; running it twice is safe')
    db.close()
  })
} finally {
  Math.random = dice
  restoreLlm()
  await server.close()
  for (const f of made) {
    await dbRun('DELETE FROM locations WHERE campaign_id = ?', [f.campaignId]).catch(() => {})
    for (const c of f.company) { await dbRun('DELETE FROM npc_lifecycle_history WHERE npc_id = ?', [c.npcId]).catch(() => {}); await dbRun('DELETE FROM companions WHERE id = ?', [c.id]).catch(() => {}); await dbRun('DELETE FROM npcs WHERE id = ?', [c.npcId]).catch(() => {}) }
  }
  await purgeFixtures(made)
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed ? 1 : 0)

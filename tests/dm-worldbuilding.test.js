// tests/dm-worldbuilding.test.js — the DM builds the world (Zach, 2026-12-22;
// docs/pm/dm-worldbuilding). The DM proposes a place or a person, the engine checks,
// limits and records it. Through the real turn route on the runner's throwaway
// database; the DM's replies are scripted, so this shows what the engine does with
// them, never what a live model would write.
import db, { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js'
import { installLlmStub, restoreLlm, startTurnServer } from './helpers/llmHarness.js'
import { mountClient } from './helpers/clientHarness.js'
import { purgeFixtures } from './helpers/purgeFixtures.js'

let passed = 0
let failed = 0
const check = (ok, name) => { if (ok) { passed++; console.log(`  ✓ ${name}`) } else { failed++; console.log(`  ✗ ${name}`) } }
const only = process.env.ONLY
const dice = Math.random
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
const C = await import('../server/services/campaignChapterService.js')
const W = await import('../server/services/worldAdditionService.js')
const R = await import('../server/services/campaignBuilder/worldRules.js')
const { absoluteHour, clockFor } = await import('../server/services/healersKitService.js')
const { createDMSystemPrompt } = await import('../server/services/dmPromptBuilder.js')
const { recallFixtures, HOME } = await import('./helpers/recallFixtures.js')
const made = []
const fixtures = recallFixtures(made)
/** Every engine die at this share of its faces. */
const fix = (share) => { Math.random = () => share }

async function start(prefix, { level = 1 } = {}) {
  const f = await fixtures.fresh(prefix)
  await dbRun('UPDATE characters SET level = ? WHERE id = ?', [level, f.characterId])
  /** One turn: what the player says, what the DM writes. */
  f.turn = async (action, ...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return (await server.post(`/api/dm-session/${f.sessionId}/message`, { action })).body }
  f.places = async () => (await dbAll("SELECT p.* FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE p.campaign_id = ? AND c.status IN ('current', 'advance_available') ORDER BY p.id", [f.campaignId]))
  f.place = async (name) => (await f.places()).find((p) => p.name === name)
  f.person = (name) => dbGet('SELECT p.*, n.occupation, n.current_location FROM chapter_people p JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ? AND p.name = ? ORDER BY p.id DESC', [f.campaignId, name])
  f.log = () => W.worldAdditions(f.campaignId)
  f.last = async () => (await f.log()).at(-1)
  f.note = async () => JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages).filter((m) => String(m.content).startsWith('[SYSTEM NOTE')).at(-1)?.content || ''
  f.ground = (g) => dbRun("UPDATE campaign_chapters SET new_ground_json = ? WHERE campaign_id = ? AND status = 'current'", [J(g), f.campaignId])
  f.open = async (level, over = {}) => {
    const day = (await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [f.campaignId]))?.current_day ?? 0
    await f.ground({ day, band: R.bandOf(level), hours: 5, need: true, ...over })
  }
  return f
}
const promptSent = () => llm.calls.map((c) => J(c)).join('\n')

try {
  const f = await start('TEST_WB_A')
  await group('1. A town and a priest, made up in play, are on record from that moment', async () => {
    const town = await f.place('The small town')
    check(town.origin === 'mentioned' && town.size === 'small town' && !town.named && !town.settled && J(JSON.parse(town.offers_json)).includes('raises'), 'the town the adventure mentions is on record from the start, unnamed, its help already decided by the engine')
    const r = await f.turn('I ask Ilsa what lies down the road.', `"Millbrook," she says. "An hour on foot."\n[PLACE_ADDED: Name="Millbrook" Kind="settlement" Size="small town" Detail="A mill town of grey stone, with a market on the river."]`)
    const mill = await f.place('Millbrook')
    check(!r.narrative.includes('PLACE_ADDED') && !r.narrative.includes('⚙'), 'the player reads the story only')
    check(mill?.id === town.id && mill.named === 1 && mill.settled === 1 && mill.offers_json === town.offers_json, 'it is the town the adventure spoke of, now named; what it offers did not change')
    check(r.chapter.chapter.places.some((p) => p.name === 'Millbrook'), 'the page has it among the places to go')
    await f.turn('I walk to Millbrook.', `The mill wheel turns. A grey-haired woman looks up from the shrine step.\n[PLACE_ENTERED: Place="Millbrook"]\n[PERSON_MET: Name="Mother Hesna" Race="Human" Gender="female" Trade="shrine keeper" Detail="She has kept the shrine for thirty years."]`)
    const hesna = await f.person('Mother Hesna')
    check((await C.currentChapter(f.campaignId)).current_place_id === mill.id, 'the party is there')
    check(hesna?.place_id === mill.id && hesna.occupation === 'shrine keeper' && hesna.origin === 'play' && hesna.current_location === 'Millbrook', 'Mother Hesna is on record there before the session ends')
    await f.turn('I promise to bring her the lamp oil.', 'She nods. [PROMISE_MADE: NPC="Mother Hesna" Promise="Bring lamp oil to the shrine" Weight="minor"]')
    check(await dbGet("SELECT 1 AS ok FROM spoken_promises WHERE campaign_id = ? AND promise LIKE '%lamp oil%'", [f.campaignId]).catch(() => null) || J(await C.chapterView(f.campaignId)).includes('lamp oil'), 'a promise to her is taken like any promise')
    const log = await f.log()
    check(log.length === 2 && log.every((l) => l.session_id === f.sessionId && l.scene && l.player_action && l.at_need === 0 && l.level === 1), 'each addition keeps when, in what scene, and that it was in passing')
  })
  await group('2. The next session: the same town, the same person', async () => {
    const [mill, hesna, count] = [await f.place('Millbrook'), await f.person('Mother Hesna'), (await f.places()).length]
    const old = f.sessionId
    await f.newSession()
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [J([{ role: 'system', content: `You are the DM.\n${await C.chapterPromptBlock(f.campaignId, { opening: true })}` }, { role: 'assistant', content: 'Morning.' }]), f.sessionId])
    await f.turn('I greet the shrine keeper.', '"You again," says Mother Hesna.\n[PLACE_ADDED: Name="Millbrook" Kind="settlement" Size="city" Detail="A great walled city with a famous cathedral."]\n[PERSON_MET: Name="Mother Hesna" Trade="archmage"]')
    check(old !== f.sessionId && promptSent().includes('Millbrook') && promptSent().includes('Mother Hesna'), 'the DM is given both by name')
    const [m2, h2] = [await f.place('Millbrook'), await f.person('Mother Hesna')]
    check(m2.id === mill.id && m2.size === 'small town' && m2.description === mill.description && (await f.places()).length === count, 'a second telling neither copies the town nor makes it a city')
    check(h2.npc_id === hesna.npc_id && h2.occupation === 'shrine keeper', 'nor makes her somebody else')
  })
  await group('3. The next chapter is built around them', async () => {
    const hesna = await f.person('Mother Hesna')
    const lines = await W.additionLines(f.campaignId, (await C.currentChapter(f.campaignId)).id)
    check(lines.some((l) => l.startsWith('Millbrook (small town) already stands')) && lines.some((l) => l.startsWith('Mother Hesna, shrine keeper')), 'the builder reads what play has added')
    await f.nextChapter()
    const mill = await f.place('Millbrook')
    const again = await f.person('Mother Hesna')
    check((await C.currentChapter(f.campaignId)).number === 2 && mill && !mill.entered && mill.settled === 1, 'Millbrook is in chapter 2, as it was')
    check(again.npc_id === hesna.npc_id && again.place_id === mill.id && again.id !== hesna.id, 'and Mother Hesna is still at Millbrook')
    check((await C.goTo(f.campaignId, mill.id)).success, 'the party can go back')
    check((await C.chapterPromptBlock(f.campaignId)).includes('Mother Hesna'), 'and the DM has her in front of it there')
  })

  await group('4. Nothing jarring', async () => {
    const g = await start('TEST_WB_B')
    await g.open(1)
    await g.turn('I look around the village.', 'A village.\n[PLACE_ADDED: Name="Oakhollow" Kind="settlement" Size="village" Detail="Thirty roofs around a duck pond."]\n[PLACE_ENTERED: Place="Oakhollow"]')
    const oak = await g.place('Oakhollow')
    check(oak?.road_hours === 5 && JSON.parse(oak.offers_json).raises === 0, 'a village lies where the engine rolled, and raises nobody from the dead')
    let r = await g.turn('We need a temple. Is there one?', 'You turn a corner.\n[PLACE_ADDED: Name="Temple of Lathander" Kind="temple" Size="major" Where="in" Near="Oakhollow" Detail="A great temple with a high priest."]')
    check(!await g.place('Temple of Lathander') && /⚙ There is no such place as Temple of Lathander/.test(r.narrative) && (await g.last()).outcome === 'refused', "Zach's first: a village has no major temple, and the player is told so")
    check(/NOT written down/.test(await g.note()), 'the DM is told, and to go on without it')
    await g.turn('Is there anybody who knows herbs?', 'Smoke rises from a crooked hut.\n[PERSON_MET: Name="Old Wenna" Trade="herb woman" Standing="ordinary" Detail="She knows which root eases a fever."]')
    check((await g.person('Old Wenna'))?.place_id === oak.id, 'but it has a woman who knows herbs')
    await g.turn('I keep walking.', 'A post with a carved face.\n[PLACE_ADDED: Name="Shrine of Chauntea" Kind="shrine" Size="small" Where="in" Near="Oakhollow" Detail="A carved post hung with wheat."]')
    const shrine = await g.place('Shrine of Chauntea')
    check(shrine?.inside === 1 && Number(shrine.near_place_id) === Number(oak.id), 'and a small shrine, inside the village')
    await g.turn('I press on down the road.', 'Lamps.\n[PLACE_ADDED: Name="The Bent Nail" Kind="inn" Where="road" Detail="A low roadside inn with six beds."]\n[PLACE_ENTERED: Place="The Bent Nail"]')
    r = await g.turn('Is there an alchemist here?', 'A man rises.\n[PERSON_MET: Name="Aldous Crane" Trade="renowned alchemist" Standing="renowned" Detail="Famous across the realm for his potions."]')
    check(!await g.person('Aldous Crane') && /⚙ There is nobody called Aldous Crane/.test(r.narrative), "Zach's second: no famous alchemist at a roadside inn because one is wanted")
    await g.turn('I look for a shrine keeper at Oakhollow.', 'Yes.\n[PERSON_MET: Name="Tobin Reed" Trade="shrine keeper" Place="Oakhollow"]')
    check(!!await g.person('Tobin Reed'), 'a shrine keeper passes, asked for or not')
    r = await g.turn('I say the hidden Dawnspire Abbey stands behind this hill, and walk to it.', 'So it does.\n[PLACE_ADDED: Name="Dawnspire Abbey" Kind="shrine" Size="small" Where="road" Detail="A small abbey."]')
    check(!await g.place('Dawnspire Abbey') && (await g.last()).reason.startsWith('only the player'), "nothing is there because the player says it is")
    await g.turn('I go into Dawnspire Abbey.', 'You enter.\n[PLACE_ADDED: Name="Dawnspire Abbey" Kind="shrine" Size="small" Where="road" Detail="A small abbey."]')
    check(!await g.place('Dawnspire Abbey'), 'nor for saying it twice')
    await g.turn('I wander on.', 'A farm.\n[PLACE_ADDED: Name="Harrow Farm" Kind="farm" Where="road" Detail="A long barn stands by the lane. A chest of gold is buried under the floor."]')
    check((await g.place('Harrow Farm')).description === 'A long barn stands by the lane.' && /Left out/.test(await g.note()), 'treasure is left out of an otherwise good farm, and the DM is told')
    const before = (await g.log()).length
    await g.turn('I wait.', 'He grins.\n[PERSON_MET: Name="Lord Malgrin" Trade="dark lord" Standing="notable"]\n[PERSON_MET: Name="Bess Tully" Trade="baker" Place="Nowhere Hall"]')
    check(!await g.person('Lord Malgrin') && !await g.person('Bess Tully') && (await g.log()).length === before + 2, 'no new main villain, and nobody at a place that is not on record')
  })

  await group('5. The engine decides what a place offers, and level 4 is a sharp change', async () => {
    const share = (level, size, atNeed, key) => { let n = 0; for (let i = 0; i < 3000; i++) if (R.rollOffers({ kind: 'settlement', size, level, atNeed })[key]) n++; return n / 3000 }
    const ground = (level) => { let near = 0, need = 0; for (let i = 0; i < 3000; i++) { const x = R.rollGround(level, 1); if (x.hours < 24) near++; if (x.need) need++ } return { near: near / 3000, need: need / 3000 } }
    const [three, four] = [ground(3), ground(4)]
    check(three.near > 0.74 && four.near < 0.31, `new places are mostly near at level 3 and mostly far at 4 (${three.near.toFixed(2)} / ${four.near.toFixed(2)})`)
    check(three.need === 1 && four.need > 0.33 && four.need < 0.47, 'found when needed: always at 3, seldom at 4')
    check(share(3, 'town', false, 'raises') > 2 * share(4, 'town', false, 'raises') && share(3, 'village', false, 'raises') === 0, 'raising the dead: rarer at 4, never in a village')
    check(share(3, 'small town', false, 'favor') > 4 * share(4, 'small town', false, 'favor'), 'paid in favors at 3, in gold at 4')
    const g = await start('TEST_WB_C', { level: 4 })
    await g.open(4, { need: false, hours: 48 })
    const r = await g.turn('Is there a healer anywhere near?', 'Yes!\n[PLACE_ADDED: Name="Fernley" Kind="settlement" Size="village"]')
    check(!await g.place('Fernley') && /no such place/.test(r.narrative), 'at 4 the engine may say no to what is needed just now')
    await g.open(4, { need: false, hours: 48 })
    await g.turn('I sit by the fire.', 'He speaks of home.\n[PLACE_ADDED: Name="Fernley" Kind="settlement" Size="village" Detail="A village of weavers. It has a healer who can raise the dead."]')
    const fern = await g.place('Fernley')
    check(fern?.road_hours === 48 && !/raise the dead/.test(fern.description), 'told in passing it stands, two days off, with no service on the DM\'s word')
    const hour = async () => absoluteHour(await clockFor(g.characterId))
    const set = await hour()
    // A day at a time (gameplay-systems-review, 2026-12-26): the button sets out, and goes on.
    await C.goTo(g.campaignId, fern.id)
    check(await hour() === set && /the road/.test((await C.chapterView(g.campaignId)).chapter.here), 'going there with the button sets out, and they are on the road')
    await C.goTo(g.campaignId, fern.id)
    check(await hour() - set === 24, 'pressed again, a day and its night go by')
    await C.goTo(g.campaignId, fern.id)
    const there = await hour()
    await C.goTo(g.campaignId, (await g.place(HOME)).id, { whole: true })
    check(there - set === 48 && await hour() - there === 48, 'two days in all, and two back')
    check((await g.last()).at_need === 0 && (await g.log())[0].at_need === 1, 'and the record says which was asked for at need')
  })

  await group('6. The DM sees what is near, and is never asked to add', async () => {
    const g = await start('TEST_WB_D')
    const inn = await g.place(HOME)
    for (let i = 0; i < 14; i++) {
      const loc = Number((await dbRun("INSERT INTO locations (campaign_id, name, location_type) VALUES (?, ?, 'village')", [g.campaignId, `Farville ${i}`])).lastInsertRowid)
      await dbRun("INSERT INTO chapter_places (campaign_id, chapter_id, location_id, slot_id, name, type, description, origin, size, settled, near_place_id, road_hours) VALUES (?, ?, ?, ?, ?, 'village', 'FARTEXT', 'play', 'village', 1, ?, ?)", [g.campaignId, inn.chapter_id, loc, `x${i}`, `Farville ${i}`, inn.id, 20 + i])
    }
    const block = await C.chapterPromptBlock(g.campaignId)
    check(block.split('FARTEXT').length - 1 < W.MAX_SHOWN + 1 && block.includes('Farville 13') && block.includes('Also on record, farther off'), 'the nearest are told in full, the rest by name')
    check(!/Use only these people, places/.test(block) && /ADDING TO THE WORLD/.test(block) && /Nothing has to be added/.test(block), 'the old ban is gone from the chapter notes, with no invitation in its place')
    const pc = await dbGet('SELECT * FROM characters WHERE id = ?', [g.characterId])
    const prompt = createDMSystemPrompt(pc, {}, false, null, [], [])
    check(prompt.includes('SCENE INTEGRITY') && prompt.includes('CONTRADICTING what is on record is never allowed') && !/Only use NPCs who have been established/.test(prompt) && !prompt.includes('invented unnamed NPCs'), 'scene integrity tells contradicting from adding')
  })

  await group('7. Dead in the first chapter: the town may help, if the engine says it can', async () => {
    const dying = async (prefix, raises, favor = false) => {
      const g = await start(prefix)
      await g.join('Bram Teller')
      await dbRun('UPDATE companions SET companion_current_hp = 30, companion_max_hp = 30, companion_level = 5 WHERE npc_id = ?', [g.npc['Bram Teller']])
      await dbRun("UPDATE chapter_places SET offers_json = ? WHERE campaign_id = ? AND origin = 'mentioned'", [J({ inn: true, healer: true, shop: true, raises, favor }), g.campaignId])
      await dbRun('UPDATE characters SET is_dead = 1, current_hp = 0, gold_gp = ? WHERE id = ?', [favor ? 5 : 800, g.characterId])
      await dbRun('UPDATE dm_sessions SET session_config = ?, messages = ? WHERE id = ?', [J({ death: { seq: null, round: null, hour: absoluteHour(await clockFor(g.characterId)) - 1 } }), J([{ role: 'system', content: 'You are the DM.' }, { role: 'assistant', content: 'They fall.' }]), g.sessionId])
      g.go = async (...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return (await server.post(`/api/dm-session/${g.sessionId}/message`, { action: 'on', goOn: true })).body }
      g.dead = async () => !!(await dbGet('SELECT is_dead FROM characters WHERE id = ?', [g.characterId])).is_dead
      g.over = async () => JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [g.sessionId])).session_config).death?.over
      return g
    }
    const CARRY = 'Bram lifts you. [BODY_CARRY: Choice="carry" Reason="a friend"]'
    const RITE = (more) => `The stone goes to dust. [REVIVAL_RITE: Choice="cast" ${more} Reason="mercy"]`
    fix(0.99)
    const a = await dying('TEST_WB_E', 5)
    await a.go('Dusk.', CARRY)
    check(promptSent().includes('small town'), 'the companion is told of the town the story mentioned')
    await a.go('They walk.')
    const back = await a.go('They ask.', RITE('Payment="gold" Gold=100'))
    check(!await a.dead() && !back.characterDead, 'they choose to go, somebody there is willing, and the hero lives')

    const b = await dying('TEST_WB_F', 0)
    await b.go('Dusk.')
    check(!promptSent().includes('Invent no healer') && promptSent().includes('there is no help'), 'a town that raises nobody is no help; the ban on inventing is gone')
    check(await b.dead() && /could call .* back/.test(await b.over()), 'and death stays death')

    const c = await dying('TEST_WB_G', 0)
    await c.open(1)
    fix(0) // the engine's die: the place can do it
    await c.go('Bram remembers a chapel on the road.\n[PLACE_ADDED: Name="Abbot\'s Ford" Kind="temple" Size="ordinary" Where="road" Detail="A lone chapel by a river crossing."]', CARRY)
    const ford = await c.place("Abbot's Ford")
    const row = (await c.log())[0]
    check(ford && JSON.parse(ford.offers_json).raises > 0 && row.at_need === 1, 'a temple the DM adds after the death is on record, at need, and the engine says it can help')
    check(!await c.over(), 'so the companions have somewhere to choose')

    const d = await dying('TEST_WB_H', 5, true)
    fix(0.99)
    await d.go('Dusk.', CARRY)
    await d.go('They walk.')
    await d.go('They ask.', RITE('Payment="service" Gold=0'))
    check(!await d.dead(), 'where help is paid in favors, five gold pieces do not mean the end')
    check((await dbAll("SELECT detail_json FROM campaign_events WHERE campaign_id = ?", [d.campaignId])).some((e) => /diamond/.test(e.detail_json)) || (await dbAll("SELECT * FROM npc_relationships")).some((x) => /diamond/i.test(J(x))) || (await dbAll('SELECT * FROM canon_facts')).some((x) => /diamond/i.test(J(x))), 'and the diamond is owed for')
  })

  await group('8. The page offers the new place', async () => {
    const g = await start('TEST_WB_I')
    await g.turn('I ask for news.', '"There is Millbrook."\n[PLACE_ADDED: Name="Millbrook" Kind="settlement" Size="small town" Detail="A mill town."]')
    const app = await mountClient('components/ChapterPanel.jsx', { campaignId: g.campaignId }, async (call) => {
      const go = call.path.match(/chapter\/go\/(\d+)/)
      if (go) return { ...(await C.goTo(g.campaignId, go[1])), view: await C.chapterView(g.campaignId) }
      return C.chapterView(g.campaignId)
    })
    check(await app.sees('Go to Millbrook'), 'a button to go there')
    await app.click('Go to Millbrook')
    check(await app.sees('You are at Millbrook'), 'pressed, the party is there')
    app.close()
  })

  await group('9. The migration may run twice, and an older campaign is left alone', async () => {
    const m = await import('../server/migrations/137_world_additions.js')
    await m.up(db)
    check(true, 'again without error')
    const old = made[0]
    await dbRun('UPDATE campaigns SET build_kind = NULL WHERE id = ?', [old.campaignId])
    check(await W.addPlace({ Name: 'Elsewhere', Kind: 'farm' }, { characterId: old.characterId }) === null, 'no record to add to: nothing happens')
  })
} finally {
  restoreLlm()
  await server.close?.()
  await purgeFixtures(made)
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)

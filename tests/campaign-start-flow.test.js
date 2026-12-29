/**
 * Campaign start flow (docs/pm/campaign-start-flow/BRIEF.md, 2026-12-21):
 * from a finished character to the first scene.
 *
 *   1. The main voice waits on a slow reply and gives up only on silence.
 *   2. The written-plan path parses the backstory on the server; a failed
 *      parse is logged and the plan is still written.
 *   3. An adventure's own designed year seeds its campaign (none is invented
 *      for the brewery).
 *   4. The screens on the path say what to do next (source checks).
 *   5. An idle player starts no model call (source checks on the pollers).
 *
 * The test characters are invented. No live model: every call is stubbed.
 *
 * Run: npm test campaign-start-flow
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { initDatabase, dbRun, dbGet } from '../server/database.js'
import llm from '../server/services/llm.js'
import { kimiChat } from '../server/services/moonshotProvider.js'
import { installLlmStub, restoreLlm, seedTurnFixture } from './helpers/llmHarness.js'
import { purgeFixtures } from './helpers/purgeFixtures.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(ROOT, p), 'utf8')

let passed = 0
let failed = 0
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`) } else { failed++; console.log(`  ✗ ${msg}`) }
}
const group = (t) => console.log(`\n=== ${t} ===`)

const ENV_KEYS = ['MAIN_VOICE', 'KIMI_ROLES', 'MOONSHOT_API_KEY', 'KIMI_TIMEOUT_MS', 'VOICE_MONTHLY_CEILING_USD']
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]))
const restoreEnv = () => { for (const [k, v] of Object.entries(savedEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }

await initDatabase()
const made = []

try {
  group('1. The main voice waits on a slow reply, and gives up only on silence')
  {
    process.env.MAIN_VOICE = 'kimi'
    process.env.MOONSHOT_API_KEY = 'sk-test-0123456789abcdef'
    process.env.KIMI_TIMEOUT_MS = '150'
    delete process.env.KIMI_ROLES
    delete process.env.VOICE_MONTHLY_CEILING_USD
    const stub = installLlmStub()
    try {
      // Six frames 60 ms apart: about 400 ms in all, never 150 ms silent.
      const slow = 'The brewer wrings his hands. The cellar door rattles. Something squeaks below.'
      stub.kimiReply({ text: slow, chunks: ['The brewer wrings his hands. ', 'The cellar door rattles. ', 'Something ', 'squeaks below.'], gapMs: 60 })
      const t0 = Date.now()
      const reply = await llm.chat('S', [{ role: 'user', content: 'I listen.' }], 3, 'dm', 400, false, {})
      const took = Date.now() - t0
      check(reply === slow, 'a reply still being written is received whole')
      check(took > 150, `it took longer than the timeout in all (${took} ms > 150 ms)`)
      check(stub.kimiCalls.length === 1, 'on the first attempt: nothing was cut off or paid for twice')

      // A reply that goes silent past the timeout is still given up on.
      stub.kimiReply({ text: 'Too late.', gapMs: 400 }, 'The retry answers.')
      const again = await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, {})
      check(again === 'The retry answers.' && stub.kimiCalls.length === 3, 'a stalled reply times out and the one retry answers')

      stub.kimiReply({ hang: true })
      let err = null
      try { await kimiChat({ systemPrompt: 'S', messages: [{ role: 'user', content: 'a' }] }) } catch (e) { err = e }
      check(err?.kind === 'timeout' && /nothing received for 150 ms/.test(err.message), `a connection with nothing on it times out (${err?.message})`)
    } finally {
      restoreLlm()
      restoreEnv()
    }
  }

  group('2. The written plan parses the backstory itself; a failed parse is quiet')
  {
    const { generateCampaignPlan } = await import('../server/services/campaignPlanService.js')
    const plan = { main_quest: { title: 'START-FLOW-QUEST', summary: 's', hook: 'h', stakes: 'x', acts: [{ title: 'Act', summary: 'y' }] }, npcs: [] }
    const BACKSTORY = 'Brannoch served three years in the Waterdeep city guard under Captain Ilsa Dornwright.'

    const a = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_PARSEFAIL' })
    made.push(a)
    await dbRun('UPDATE characters SET backstory = ?, parsed_backstory = NULL WHERE id = ?', [BACKSTORY, a.characterId])
    let stub = installLlmStub()
    const warned = []
    const warn = console.warn
    console.warn = (...args) => { warned.push(args.join(' ')); warn(...args) }
    try {
      stub.reply({ status: 500, error: 'the parse fell over' }).reply(JSON.stringify(plan))
      let threw = null
      try { await generateCampaignPlan(a.campaignId, a.characterId) } catch (e) { threw = e }
      const camp = await dbGet('SELECT build_state, campaign_plan FROM campaigns WHERE id = ?', [a.campaignId])
      const ch = await dbGet('SELECT parsed_backstory FROM characters WHERE id = ?', [a.characterId])
      check(!threw, `a failed parse does not fail the campaign (${threw?.message || 'no error'})`)
      check(camp.build_state === 'ready' && /START-FLOW-QUEST/.test(camp.campaign_plan || ''), 'the plan is still written and Play opens')
      check(ch.parsed_backstory == null, 'nothing is stored for the failed parse')
      check(warned.some((w) => /\[campaign-plan\] backstory parse failed for character/.test(w)), 'the failure is logged for us on the server')
      check(stub.callCount === 2, `two calls: the parse, then the plan (${stub.callCount})`)
    } finally {
      console.warn = warn
      restoreLlm()
    }

    const b = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_PARSEOK' })
    made.push(b)
    await dbRun('UPDATE characters SET backstory = ?, parsed_backstory = NULL WHERE id = ?', [BACKSTORY, b.characterId])
    stub = installLlmStub()
    try {
      stub.reply(JSON.stringify({ characters: [{ name: 'Ilsa Dornwright', relationship: 'captain' }], locations: [], factions: [], events: [], story_hooks: [] }))
        .reply(JSON.stringify(plan))
      await generateCampaignPlan(b.campaignId, b.characterId)
      const ch = await dbGet('SELECT parsed_backstory FROM characters WHERE id = ?', [b.characterId])
      check(/Ilsa Dornwright/.test(ch.parsed_backstory || ''), 'a parse that works is stored for the plan')
      check(/Ilsa Dornwright/.test(stub.calls[1]?.messages?.map((m) => m.content).join('\n') || ''), 'and the plan is written with it')
    } finally {
      restoreLlm()
    }

    const c = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_NOBACK' })
    made.push(c)
    stub = installLlmStub()
    try {
      stub.reply(JSON.stringify(plan))
      await generateCampaignPlan(c.campaignId, c.characterId)
      check(stub.callCount === 1, 'no backstory: no parse call at all')
    } finally {
      restoreLlm()
    }

    const page = read('client/src/components/CampaignsPage.jsx')
    check(!page.includes('parsed-backstory/parse'), 'the browser no longer runs the parse during campaign creation')
    check(!/Analyzing backstory/.test(page), 'and no backstory step is shown')
  }

  group('3. An adventure starts in its own designed year')
  {
    const { buildCampaign, templateFill } = await import('../server/services/campaignBuildService.js')
    const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js')
    const { getClock } = await import('../server/services/scheduleService.js')
    check(BREWERY.year === -360, `the brewery starts in -360 DR (Zach, 2026-12-21) (${BREWERY.year})`)

    const d = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_YEAR' })
    made.push(d)
    await dbRun("UPDATE characters SET level = 1 WHERE id = ?", [d.characterId])
    await buildCampaign({ campaignId: d.campaignId, characterId: d.characterId, outline: { ...BREWERY, year: 1350 }, seed: 'csf-year', fill: templateFill })
    const camp = await dbGet('SELECT year, build_state FROM campaigns WHERE id = ?', [d.campaignId])
    const clock = await dbGet('SELECT current_year FROM world_clock WHERE campaign_id = ?', [d.campaignId])
    const ch = await dbGet('SELECT game_year FROM characters WHERE id = ?', [d.characterId])
    check(camp.build_state === 'ready' && camp.year === 1350, `an outline's year becomes the campaign's (${camp.year})`)
    check(clock?.current_year === 1350 && ch.game_year === 1350, 'and its world clock and character start there')

    const e = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_NOYEAR' })
    made.push(e)
    await dbRun("UPDATE characters SET level = 1 WHERE id = ?", [e.characterId])
    const world = await getClock(null)
    await buildCampaign({ campaignId: e.campaignId, characterId: e.characterId, outline: { ...BREWERY, year: null }, seed: 'csf-noyear', fill: templateFill })
    const camp2 = await dbGet('SELECT year FROM campaigns WHERE id = ?', [e.campaignId])
    check(camp2.year === world.year, `with no designed year the build keeps the world clock's year (${camp2.year})`)

    const f = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_GIVEN' })
    made.push(f)
    await dbRun("UPDATE characters SET level = 1 WHERE id = ?", [f.characterId])
    await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline: { ...BREWERY, year: 1350 }, year: 1372, seed: 'csf-given', fill: templateFill })
    check((await dbGet('SELECT year FROM campaigns WHERE id = ?', [f.campaignId])).year === 1372, 'a year given to the build still wins over the outline')

    const g = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_BREWERY' })
    made.push(g)
    await dbRun("UPDATE characters SET level = 1 WHERE id = ?", [g.characterId])
    await buildCampaign({ campaignId: g.campaignId, characterId: g.characterId, outlineKey: 'brewery', seed: 'csf-brewery', fill: templateFill })
    const camp3 = await dbGet('SELECT year, region, build_state FROM campaigns WHERE id = ?', [g.campaignId])
    const clock3 = await dbGet('SELECT current_year FROM world_clock WHERE campaign_id = ?', [g.campaignId])
    const ch3 = await dbGet('SELECT game_year FROM characters WHERE id = ?', [g.characterId])
    check(camp3.build_state === 'ready' && camp3.year === -360 && clock3?.current_year === -360 && ch3.game_year === -360,
      `a real brewery build starts its campaign, clock and character in -360 DR (${camp3.year}, ${clock3?.current_year}, ${ch3.game_year})`)
    const { chapterPromptBlock, startingPlace } = await import('../server/services/campaignChapterService.js')
    const told = await chapterPromptBlock(g.campaignId, { opening: true })
    const opens = await startingPlace(g.campaignId)
    check(camp3.region === 'The Sword Coast' && told.includes('The Sword Coast') && opens?.region === 'The Sword Coast' && /outside a small town/.test(opens?.description || ''),
      `the brewery is set on the Sword Coast, outside a small town, and the DM is told so (${camp3.region})`)

    const h = await seedTurnFixture(dbRun, { prefix: 'TEST_CSF_REGION' })
    made.push(h)
    await dbRun('UPDATE characters SET level = 1 WHERE id = ?', [h.characterId])
    await buildCampaign({ campaignId: h.campaignId, characterId: h.characterId, outlineKey: 'brewery', region: 'The Dalelands', seed: 'csf-region', fill: templateFill })
    check((await dbGet('SELECT region FROM campaigns WHERE id = ?', [h.campaignId])).region === 'The Dalelands', 'a region given to the build still wins over the outline')
  }

  group('4. Every screen on the path says what to do next')
  {
    const flow = read('client/src/components/creator/HomeFlow.jsx')
    const committed = flow.split('const handleCommitted')[1]?.split('}, [loadCharacters')[0] || ''
    check(/!wasEdit && row\?\.id && onCharacterCreated/.test(committed) && committed.includes('onCharacterCreated(row)'),
      'a finished new character goes on to campaign setup, not back to the roster')

    const app = read('client/src/App.jsx')
    check(/setPendingCampaignSetup\(true\)\s*\n\s*setActiveView\('showCampaigns'\)/.test(app), 'which opens the New Campaign form')
    check(app.includes('data-testid="next-step"') && app.includes('Begin your first adventure')
      && app.includes('Your campaign is being prepared') && app.includes('Finish setting up your campaign'),
      'the home screen says what to do when Play is not ready (no campaign, being prepared, not prepared)')
    check(/onClick=\{openCampaignSetup\}>Begin a campaign</.test(app), 'the closed Play screen opens campaign setup directly')

    const page = read('client/src/components/CampaignsPage.jsx')
    check(/const MVP_OUTLINE = 'brewery'/.test(page) && /outline: MVP_OUTLINE/.test(page),
      'the New Campaign form builds A Most Potent Brew')
    check(!page.includes('plan/generate') && !page.includes('backstoryLocation') && !page.includes('customLocation'), 'and offers no other adventure or starting place (Zach, 2026-12-23)')
    check(page.includes('Prepare this adventure') && /const needsPreparing/.test(page),
      'a campaign left without a world can be prepared from its details')
    // The setup's order (assign, build, then refresh the character list) is run, not read,
    // in tests/audit-fixes-client.test.js (B10).

    const setup = read('client/src/components/SessionSetup.jsx')
    check(!setup.includes('No Campaign Plan Yet'), 'the pre-session meeting no longer says "No Campaign Plan Yet"')
    const { mountClient } = await import('./helpers/clientHarness.js')
    const sit = async (campaignPlan) => {
      const p = await mountClient('components/SessionSetup.jsx', { character: { id: 1, name: 'Ilse', level: 1 }, campaignContext: { hasPreviousSessions: false, campaignPlan }, sessionHistory: [], llmStatus: { available: true }, onPlay() {}, onOpenCampaigns() {}, onOpenCampaignNotes() {}, onShowHistory() {} }, async () => ({}))
      await new Promise((r) => setTimeout(r, 60))
      const waits = p.text().includes('once your adventure is ready'); p.close(); return waits
    }
    check(await sit({ buildState: 'none' }) && await sit({ buildState: 'building' }) && !(await sit({ buildState: 'ready' })),
      'a new campaign with no world cannot begin improvised in 1492; it is sent to be prepared')
    check(setup.includes('Go to Campaigns') && setup.includes('press Prepare this adventure'), 'and the screen says how, with a button')

    const dm = read('client/src/components/DMSession.jsx')
    check(/setInterval\(fetchCampaignContext, 5000\)/.test(dm) && /if \(!campaignBuilding \|\| activeSession\) return/.test(dm),
      'while the adventure is being prepared, the meeting re-reads its state and opens Begin by itself')
  }

  group('5. An idle player starts no model call')
  {
    const vite = read('client/vite.config.js')
    const t = vite.match(/timeout:\s*([^,\n]+)/)
    // eslint-disable-next-line no-new-func
    const ms = t ? Function(`return (${t[1]})`)() : 0
    check(ms >= 300000, `the dev proxy no longer drops a request after 120 s of quiet (${ms} ms)`)

    // Every timer the play screen and the home screen run, and what it calls.
    const dm = read('client/src/components/DMSession.jsx')
    const dmTimers = dm.match(/setInterval\([^)]*\)/g) || []
    check(dmTimers.length === 1 && /fetchCampaignContext/.test(dmTimers[0]), 'the play screen runs one timer, a database read while a build runs')
    const ctxRoute = read('server/routes/dmSession.js').split("router.get('/campaign-context/:characterId'")[1].split('\n});')[0]
    check(!/llm\.|loggedChat|wrapLlm|chat\(/.test(ctxRoute), 'and that read calls no model')

    const adv = read('server/routes/adventure.js')
    check(/if \(completing\.has\(adventure\.id\)\)/.test(adv) && /finally \{\s*\n\s*completing\.delete\(adventure\.id\)/.test(adv),
      "the home screen's 30-second adventure poll never starts a second narrative call for the same adventure")
  }
} finally {
  restoreEnv()
  await purgeFixtures(made)
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
if (failed > 0) process.exit(1)

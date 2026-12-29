// tests/dead-screens.test.js — dead screens (docs/pm/dead-screens, 2026-12-23).
//
// Every screen the player can reach belongs to the MVP. The whole app is
// mounted and clicked through (tests/helpers/clientHarness.js), and the
// client's import graph is read from the bundler to show that a removed screen
// cannot be loaded at all. Zach's seven rulings of 2026-12-23 on the unsure
// list are held here too (docs/pm/reports/dead-screens-followup-REPORT.md).
// No database and no model.
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { mountClient } from './helpers/clientHarness.js'

const CLIENT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'client')
let passed = 0
let failed = 0
const check = (ok, name) => { if (ok) { passed++; console.log(`  ✓ ${name}`) } else { failed++; console.log(`  ✗ ${name}`) } }
async function group(name, fn) {
  console.log(`\n== ${name}`)
  let app = null
  const mount = async (...args) => { app?.close(); app = await mountClient(...args); return app }
  try { await fn(mount) } catch (e) { check(false, `ran to the end (${e.message})`) }
  app?.close()
}

const HERO = { id: 7, name: 'Tamsin', first_name: 'Tamsin', level: 1, class: 'cleric', race: 'human', current_hp: 9, max_hp: 9, inventory: '[]', gold_gp: 20, gold_sp: 0, gold_cp: 0, experience: 0, campaign_id: 3, creation_phase: 'active', nickname: '' }
const PRELUDE_ROWS = [
  { id: 8, name: 'Oren', creation_phase: 'prelude' },
  { id: 9, name: 'Ysolde', creation_phase: 'prelude_setup' },
  { id: 10, name: 'Bram', creation_phase: 'ready_for_primary' },
]
const DRAFT = { id: 11, name: 'Perrin', creation_phase: 'creating' }
const SESSION = { id: 40, status: 'active', title: 'The Inn', display_messages: [{ role: 'assistant', content: 'Rain drums on the roof of the inn.' }] }
const COMPANION = { id: 5, name: 'Wren', status: 'active', level: 1, companion_class: 'fighter', companion_level: 1, progression_type: 'class_based', current_hp: 11, max_hp: 11 }

/** The app's server. `state` is read at each call, so a test can change it. */
const server = (state = {}) => async ({ method, path: p }) => {
  if (p === '/api/character') return [HERO, ...PRELUDE_ROWS, DRAFT]
  if (p === `/api/character/${HERO.id}` && method === 'GET') return HERO
  if (p.includes('llm-status')) return { available: true }
  if (p.includes('/adventure/status/')) return state.adventure || { status: 'none' }
  if (p.includes('/dm-session/active/')) return { session: state.session || null }
  if (p.includes('/dm-session/history/')) return { sessions: [] }
  if (p.includes('campaign-context')) return { hasPreviousSessions: false, campaignPlan: { buildState: 'ready', buildKind: 'rows', campaignName: 'Brewery' } }
  if (p === `/api/table/${HERO.id}`) return { next: 'before_play', session: null, talk: null }
  if (p === `/api/table/${HERO.id}/open`) return { next: 'before_play', talk: { id: 1, kind: 'before_play', resuming: false, messages: [{ role: 'assistant', content: 'Shall we begin at the brewery door?' }], pickUp: null, agreed: [] } }
  if (p.endsWith('/plan')) return {}
  if (p.endsWith('/chapter')) return { buildKind: 'rows', buildState: 'ready', chapter: null, present: [] }
  if (p === '/api/campaign') return [{ id: 3, name: 'Brewery', status: 'active', build_state: 'ready' }]
  if (p === '/api/campaign/outlines') return [{ key: 'brewery', title: 'A Most Potent Brew' }, { key: 'library:1', title: 'An Imported Tale', library: true, levelBand: [1, 3], source: 'tale.txt' }]
  if (p.includes('/companion/character/')) return [COMPANION]
  if (p.includes('/companion/')) return []
  return {}
}

const APP = 'App.jsx'
const buttons = (app, within = 'body') => [...app.document.querySelectorAll(`${within} button`)].map((b) => b.textContent.replace(/\s+/g, ' ').trim())
const has = (app, words) => buttons(app).some((b) => b.includes(words))
const crashed = (app) => app.text().includes('Something went wrong')
/** Pick Tamsin from the roster and wait for the character's home. */
async function open(mount, state) {
  const app = await mount(APP, {}, server(state))
  ;(await app.until(() => [...app.document.querySelectorAll('.charcard:not(.create)')].find((c) => c.textContent.includes('Tamsin')))).click()
  await app.until(() => app.$('.shell-nav'))
  return app
}
const nav = async (app, label) => (await app.until(() => [...app.document.querySelectorAll('.shell-nav button')].find((b) => b.textContent === label))).click()

await group('1. A removed screen cannot be loaded', async () => {
  const esbuild = createRequire(path.join(CLIENT, 'package.json'))('esbuild')
  const out = await esbuild.build({
    entryPoints: [path.join(CLIENT, 'src', 'main.jsx')], absWorkingDir: CLIENT, bundle: true, write: false, metafile: true,
    jsx: 'automatic', format: 'esm', loader: { '.css': 'empty' }, logLevel: 'silent',
  })
  const loaded = new Set(Object.keys(out.metafile.inputs).map((f) => f.split('/').pop()))
  for (const gone of [
    'BackstoryParserPage', 'CampaignPlanPage', 'PlayerJournalPage', 'Downtime', 'MetaGameDashboard', 'AdventureManager', 'AdventureHistory',
    'MythicProgressionPage', 'PartyBasePage', 'NPCGenerator', 'FactionsPage', 'WorldEventsPage', 'TravelPage', 'NPCRelationshipsPage',
    'LivingWorldPage', 'QuestsPage', 'LocationsPage', 'CompanionBackstoryPage', 'CompanionEditor', 'PartyBuilder', 'NarrativeQueuePage', 'CommissionsPanel',
    'NicknameManagerPanel', 'MerchantRelationshipsPanel', 'AdventureLibrary', 'PreludeSession', 'PreludeArcPreview', 'GenerationControlsPage', 'CharacterSettings',
  ]) check(!loaded.has(`${gone}.jsx`), `${gone} is not in the app`)
  for (const kept of ['HomeFlow', 'CharacterSheet', 'LevelUpPage', 'CompanionsPage', 'CampaignsPage', 'DMSession', 'SettingsOverlay', 'CharacterActions']) {
    check(loaded.has(`${kept}.jsx`), `${kept} is in the app`)
  }
})

await group('2. The roster leaves out Prelude characters', async (mount) => {
  const app = await mount(APP, {}, server())
  check(await app.sees('Tamsin') && app.text().includes('Perrin'), 'the finished character and the draft are there')
  check(!['Oren', 'Ysolde', 'Bram'].some((n) => app.text().includes(n)) && !app.text().includes('Prelude'), 'no Prelude card, and no word of the Prelude')
})

await group('3. The character home and its four screens', async (mount) => {
  const app = await open(mount)
  check(await app.sees('Continue your adventure') || await app.sees('Start your adventure'), 'home offers Play')
  check(JSON.stringify(buttons(app, '.shell-nav')) === JSON.stringify(['Character Sheet', 'Companions', 'Campaigns', 'Play']), `the nav is four screens (${buttons(app, '.shell-nav')})`)
  check(!app.text().includes('Adventure awaits'), 'no tagline under the title')
  for (const tile of ['Backstory Parser', 'Campaign Plan', 'Player Journal', 'Downtime', 'Mythic', 'Stronghold', 'Manage your companion']) {
    check(!app.text().includes(tile), `no tile: ${tile}`)
  }

  await nav(app, 'Character Sheet')
  check(await app.until(() => app.button('Overview')), 'Character opens the sheet')
  check(!has(app, 'names & nicknames') && !crashed(app), 'the sheet has no nickname manager')

  await nav(app, 'Companions')
  check(await app.sees('Wren') && !crashed(app), 'Companions lists the party')

  await nav(app, 'Campaigns')
  check(await app.until(() => app.button('+ New')) && !crashed(app), 'Campaign opens')
  check(!has(app, 'Import'), 'no campaign import')
  await app.click('+ New')
  check(await app.sees('A Most Potent Brew') && !app.text().includes('Import an adventure'), 'the New Campaign form names A Most Potent Brew and has no library upload')
  const offered = [...app.document.querySelectorAll('form option')].map((o) => o.textContent)
  check(!app.text().includes('Written for your character') && !app.text().includes('An Imported Tale') && !offered.some((o) => /Brew|Tale|Written/.test(o)), 'no other adventure is offered, and nothing to choose between')
  check(!app.text().includes('Starting Location'), 'the adventure sets its own starting place')

  await nav(app, 'Play')
  check(await app.until(() => app.button('Sounds good')), 'Play opens the pre-session screen')
  check(!app.text().includes('Where Are You Starting') && !app.text().includes('Campaign Length') && app.document.querySelectorAll('.session-setup select').length === 0, 'with no questionnaire')
  check(!app.button('Sounds good').disabled, 'and it can be begun')

  await app.click('Home')
  check(await app.sees('adventure with Tamsin'), 'Home comes back')
})

await group('4. The play screen', async (mount) => {
  const app = await open(mount, { session: SESSION })
  await nav(app, 'Play')
  check(await app.sees('Rain drums'), 'the running session is on the page')
  for (const label of ['Sheet', 'Inventory', 'Spells', 'Quests', 'Notes', 'Conditions', 'Stop for now', 'Rest']) {
    check(has(app, label), `still there: ${label}`)
  }
  check(!has(app, 'Commissions') && !has(app, 'Downtime') && !buttons(app).includes('Stats') && !has(app, 'Merchants'), 'no Commissions, Downtime, Stats or Merchants')
  await app.click('Party (')
  check(await app.until(() => app.text().includes('Wren')) && !has(app, 'Send on Mission'), 'the party panel cannot send anyone away')

  await app.click('Settings')
  check(await app.sees('Storytelling') && !app.text().includes('Delete Character'), 'Settings in play cannot delete')
})

await group('5. One Settings', async (mount) => {
  /** Nothing the rulings removed: the other actions, both dials, the planned line. */
  const trimmed = (app) => !['Clear History', 'Reset XP', 'Full Reset', 'Full Character Reset', 'Survival', 'Combat difficulty', 'Also planned', 'House rules', 'Coming soon']
    .some((w) => app.$('[role="dialog"]').textContent.includes(w)) && app.document.querySelectorAll('[role="radio"]').length === 0

  const app = await mount(APP, {}, server())
  await app.sees('Tamsin')
  await app.click('Settings')
  check(await app.sees('Storytelling') && !app.text().includes('Delete Character'), 'on the roster, which picks the character itself, nothing can be deleted')
  check(trimmed(app), 'and it has no dials or resets')

  const b = await open(mount)
  await b.click('Settings')
  check(await b.sees('Delete Character') && b.document.querySelectorAll('[role="dialog"]').length === 1, "on a character's home, the one Settings holds delete")
  check(trimmed(b), 'and delete is its only action: no resets, no dials, no planned line')
  await b.click('Delete Character')
  check(b.sent('DELETE', `/api/character/${HERO.id}`).length === 0, 'Delete asks before it deletes')
  await b.click('Delete Permanently')
  check(await b.until(() => b.sent('DELETE', `/api/character/${HERO.id}`).length), 'and then deletes')
  check(!b.calls.some((c) => /clear-history|reset-xp|full-reset/.test(c.path) || c.method === 'PUT'), 'no reset or setting route is called')
})

await group('6. An old idle adventure can still be cleared', async (mount) => {
  const app = await open(mount, { adventure: { status: 'completed', adventure: { id: 2, title: 'The Long Walk' }, results: { success: true, message: 'Home again.', rewards: { xp: 0, gold: { gp: 0, sp: 0, cp: 0 }, loot: null }, consequences: null } } })
  check(await app.sees('The Long Walk'), 'it is shown on the home screen, since Play is refused while it is unclaimed')
  const none = await open(mount)
  await none.sees('adventure with Tamsin')
  check(!none.text().includes('The Long Walk') && !has(none, 'Claim'), 'and with none, nothing of it shows')
})

await group('7. A campaign is only ever built as A Most Potent Brew', async (mount) => {
  const backstory = { ...HERO, parsed_backstory: JSON.stringify({ locations: [{ type: 'hometown', name: 'Waterdeep' }] }) }
  const answer = (campaigns) => async (call) => {
    if (call.method === 'POST' && call.path === '/api/campaign') return { id: 9, name: 'A Most Potent Brew', status: 'active' }
    if (call.path === '/api/campaign') return campaigns
    return {}
  }
  const app = await mount('components/CampaignsPage.jsx', { character: backstory, allCharacters: [backstory], autoOpenCreate: true }, answer([]))
  await app.until(() => app.$('form'))
  app.$('form').dispatchEvent(new app.window.Event('submit', { bubbles: true, cancelable: true }))
  check(await app.until(() => app.sent('POST', '/build').length), 'Create Campaign builds')
  check(app.sent('POST', '/build')[0]?.body?.outline === 'brewery' && app.sent('POST', '/plan/generate').length === 0, 'the brewery, never a written plan')
  const made = app.calls.find((c) => c.method === 'POST' && c.path === '/api/campaign').body
  check(made.name === 'A Most Potent Brew' && made.starting_location === '', `named for it, with no starting place taken from the backstory (${made.name} / "${made.starting_location}")`)

  const b = await mount('components/CampaignsPage.jsx', { character: HERO, allCharacters: [HERO] }, answer([{ id: 3, name: 'Left Half Made', status: 'active' }]))
  ;(await b.until(() => [...b.document.querySelectorAll('.list > div')].find((d) => d.textContent.includes('Left Half Made')))).click()
  await b.click('Prepare this adventure')
  check(await b.until(() => b.sent('POST', '/build').length) && b.sent('POST', '/build')[0].body.outline === 'brewery', 'Prepare this adventure builds the brewery too')
})

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
process.exit(failed > 0 ? 1 : 0)

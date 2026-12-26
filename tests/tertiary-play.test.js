// tests/tertiary-play.test.js — the tertiary play path (docs/pm/tertiary-play, 2026-12-23).
//
// The whole way a player goes, by clicking and typing in the real app:
// roster → sheet → campaign → before we play → play → a fight → death saves →
// rest → level up. The components are mounted (tests/helpers/clientHarness.js)
// against a scripted server. No database and no model.
//
// Run: npm test tertiary-play
const { mountClient } = await import('./helpers/clientHarness.js')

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

const PC = {
  id: 7, name: 'Tamsin Reed', nickname: 'Tamsin', level: 1, class: 'fighter', race: 'human', background: 'soldier', current_hp: 12, max_hp: 12, armor_class: 16,
  ability_scores: JSON.stringify({ str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 13 }), skills: '["Athletics"]', equipment: '{"mainHand":{"name":"Longsword","damage":"1d8"}}',
  inventory: '[{"name":"Torch","quantity":5}]', gold_gp: 20, gold_sp: 0, gold_cp: 0, experience: 0, hit_dice: '{"d10":1}', hit_dice_used: '{}', creation_phase: 'active',
  campaign_id: null, game_day: 40, game_year: -360, updated_at: '2026-12-20 10:00:00',
}
const chapter = (over = {}) => ({
  buildKind: 'rows', buildState: 'ready', year: -360, totalChapters: 1, present: ['Glowkindle'], promisesAsked: [],
  chapter: {
    number: 1, title: 'A Most Potent Brew', summary: 'Rats in the cellar.', status: 'current', here: 'Wizard\'s Tower Brewing Co.', nextBuild: null, ended: null,
    clock: { done: 1, total: 6, situation: 'The rats grow bold.', consequences: ['The ale is spoiling.'] },
    quests: [{ id: 5, title: 'The Beer Cellar', state: 'offered', summary: 'Clear the rats.', refusable: true, openApproach: 'Glowkindle asks for help.', objectives: [{ description: 'Clear the cellar', state: 'open' }] }],
    places: [{ id: 1, name: 'Wizard\'s Tower Brewing Co.' }, { id: 2, name: 'The Beer Cellar' }], people: [], ...over,
  },
})

/** A small world the page can change: one character, one campaign, one session. */
function world({ pc = {}, session = null, turns = [], answer = () => undefined } = {}) {
  const w = { pc: { ...PC, ...pc }, campaigns: [], session, companions: [], turns: [...turns] }
  w.server = async (c) => {
    const own = await answer(c, w)
    if (own !== undefined) return own
    const { method: m, path: p } = c
    if (p.includes('llm-status')) return { available: true }
    if (/\/api\/character(\?|$)/.test(p)) return [w.pc]
    if (p.endsWith('/progression')) return {}
    if (p.includes('/spell-slots/')) return p.endsWith('/use') ? { success: true } : { max: { 1: 2 }, used: { 1: 0 } }
    if (p.endsWith('/api/character/7')) { if (m === 'PUT') Object.assign(w.pc, c.body); return w.pc }
    if (p.endsWith('/campaign-notes')) return { notes: 'Glowkindle pays in ale.' }
    if (p === '/api/campaign') {
      if (m === 'POST') { w.campaigns.push({ id: 3, name: c.body.name, status: 'active', build_state: 'none' }); return w.campaigns[0] }
      return w.campaigns
    }
    if (p.endsWith('/assign-character')) { w.pc.campaign_id = 3; return { success: true } }
    if (p.endsWith('/build')) { Object.assign(w.campaigns[0], { build_state: 'ready', build_kind: 'rows' }); return { success: true, campaign: w.campaigns[0] } }
    if (p.endsWith('/api/campaign/3')) return w.campaigns[0]
    if (p.endsWith('/chapter')) return chapter()
    if (p.includes('/quest/5/')) return { view: chapter({ quests: [{ ...chapter().chapter.quests[0], state: p.endsWith('accept') ? 'accepted' : 'refused' }] }) }
    if (p.includes('/api/campaign/') && p.endsWith('/characters')) return [w.pc]
    if (p.includes('campaign-context')) return { hasPreviousSessions: false, campaignPlan: { buildState: w.campaigns[0]?.build_state || 'ready', buildKind: 'rows', campaignName: 'A Most Potent Brew' } }
    if (p.includes('/dm-session/active/')) return { session: w.session }
    if (p.includes('/dm-session/history/')) return { sessions: [] }
    if (p.endsWith('/dm-session/start')) { w.session = { id: 40, status: 'active' }; return { sessionId: 40, title: 'The Brewery', openingNarrative: 'Rain ticks on the slate roof.' } }
    if (p.endsWith('/message')) { const t = w.turns.shift(); const r = typeof t === 'function' ? await t(c.body, w) : t; return r ?? { narrative: 'The moment holds.' } }
    if (p.endsWith('/pause')) { w.session.status = 'paused'; return { success: true } }
    if (p.endsWith('/resume')) { w.session.status = 'active'; return { success: true, opening: null } }
    if (p.endsWith('/api/table/7')) return { next: 'before_play', session: w.session ? { id: 40, away: w.session.status === 'paused' } : null }
    if (p.endsWith('/api/table/7/open')) return { next: 'before_play', talk: { id: 1, kind: 'before_play', messages: [{ role: 'assistant', content: w.session ? 'You had read the scratches.' : 'Shall we begin at the brewery?' }], agreed: [], pickUp: null } }
    if (p.endsWith('/api/table/talk/1/close')) return { success: true, kind: 'before_play', sessionId: w.session?.id ?? null }
    if (p.includes('/api/npc/')) return []
    if (p.includes('/away')) return []
    if (p.includes('/api/companion/character/')) return w.companions
    if (p.includes('/weather/')) return { weather: { weather_type: 'light_rain', effective_temperature: 51 } }
    if (p.includes('/survival/')) return { hunger_level: 'fed', thirst_level: 'thirsty' }
    return {}
  }
  return w
}
const APP = 'App.jsx'
const nav = async (app, label) => (await app.until(() => [...app.document.querySelectorAll('.shell-nav button')].find((b) => b.textContent === label && !b.disabled))).click()
const tab = async (app, label) => (await app.until(() => [...app.document.querySelectorAll('.play-tabs button')].find((b) => b.textContent.startsWith(label)))).click()
const openHero = async (app) => (await app.until(() => [...app.document.querySelectorAll('.charcard:not(.create)')].find((c) => c.textContent.includes('Tamsin')))).click()
const say = async (app, words) => { await app.until(() => app.$('.dm-input-form textarea')); app.type('.dm-input-form textarea', words); (await app.until(() => { const b = app.$('.dm-input-form button'); return b && !b.disabled && b })).click() }
const enter = async (app, numbers) => { app.type(await app.until(() => app.$('.roll-card input')), numbers); (await app.until(() => { const b = app.$('.roll-card button'); return b && !b.disabled && b })).click() }
const sent = (app) => app.sent('POST', '/message').map((c) => c.body)
const noRollButton = (app) => ![...app.document.querySelectorAll('button')].some((b) => /roll\s*(a\s*)?(1)?d20/i.test(b.textContent))
const FIGHT = (acting) => ({ encounterSeq: 1, round: 2, currentTurn: acting, turnOrder: [{ key: 'player:7', name: 'Tamsin Reed', type: 'player', initiative: 18 }, { key: 'enemy:1', name: 'Giant Rat 1', type: 'enemy', initiative: 9 }, { key: 'enemy:2', name: 'Giant Rat 2', type: 'enemy', initiative: 4, out: 'dead' }] })

await group('The whole way: roster, sheet, campaign, before we play, play, a fight, a rest', async (mount) => {
  const w = world({ turns: [
    { narrative: 'The boards are scored.\n\n🎲 Roll a d20 for a Survival check — the engine adds +1 after.' },
    { narrative: 'They run to the far wall. A rat drops from the rafters.\n\n⚙ Survival: d20 14 + 1 = 15.', combatStart: FIGHT(0), turnState: FIGHT(0) },
    { narrative: 'You swing.\n\n🎲 Roll a d20 to attack Giant Rat 1 with your Longsword — the engine adds +5 and checks it against Giant Rat 1\'s AC.', turnState: FIGHT(0) },
    { narrative: 'It bites back.\n\n⚡ Reaction: Giant Rat 1 strikes at you. Does a 17 hit? You could use your reaction: Shield, for a level 1 slot. Reply "shield" or "pass".', turnState: FIGHT(1) },
    (b, wd) => { wd.pc.current_hp = 5; return { narrative: 'Teeth close on your arm.', turnState: FIGHT(0) } },
    { narrative: 'You break for the stairs.', turnState: FIGHT(0) },
    { narrative: 'The last rat drops.', combatEnd: true },
    (b, wd) => { wd.pc.current_hp = 11; wd.pc.game_day = 41; return { narrative: 'An hour passes.' } },
  ] })
  const app = await mount(APP, {}, w.server)
  check(await app.sees('Your characters') && !!app.$('.tt[data-theme]'), 'the roster opens in the tertiary look')
  await openHero(app)
  check(await app.until(() => app.$('.shell-nav')) && !!app.$('.tt .shell-header'), 'and so does the character')

  await nav(app, 'Character Sheet')
  check(await app.sees('Armor Class') && app.text().includes('Athletics') && app.text().includes('Quests'), 'the sheet is one page: vitals, skills, quests')
  check(['Edit Details', 'Edit in creator'].every((l) => app.button(l)), 'with its ways to edit')

  check([...app.document.querySelectorAll('.shell-nav button')].find((b) => b.textContent === 'Play').disabled, 'Play waits for a campaign')
  await nav(app, 'Campaigns')
  await app.click('+ New')
  await app.sees('A Most Potent Brew')
  app.$('form').dispatchEvent(new app.window.Event('submit', { bubbles: true, cancelable: true }))
  check(await app.until(() => app.sent('POST', '/build').length), 'Create Campaign makes the brewery')
  await app.until(() => ![...app.document.querySelectorAll('.shell-nav button')].find((b) => b.textContent === 'Play')?.disabled)

  await nav(app, 'Play')
  check(await app.sees('Before we play') && await app.sees('Tonight\'s adventure'), 'before we play')
  check(await app.sees('Shall we begin at the brewery?') && !!app.document.querySelector('.session-setup textarea'), 'a talk with the DM, and a box that is answered')
  await app.click('Sounds good')
  check(await app.sees('Rain ticks on the slate roof.'), '"Sounds good" opens the first scene')
  check(!!app.$('.tone-play'), 'on the play paper')

  const where = () => app.$('.play-left').textContent
  check(await app.until(() => where().includes('Wizard\'s Tower Brewing Co.')) && where().includes('-360 DR'), `the page shows this campaign's own place and date (${where().slice(0, 90)})`)
  check(where().includes('Light rain') && where().includes('51°F') && where().includes('thirsty') && where().includes('Glowkindle'), 'the weather, thirst and who is here')
  check(!/Waterdeep|Seren|Wren/.test(app.text()), 'and nothing of the design\'s sample text')

  await say(app, 'I look for tracks.')
  check(await app.until(() => app.$('.roll-card')) && app.$('.roll-card').textContent.includes('Survival check'), 'a check asked for brings up a box for the dice')
  check(noRollButton(app), 'and no button that rolls them')
  await enter(app, '14')
  check(await app.until(() => sent(app).length === 2) && sent(app)[1].action === '14' && sent(app)[1].attackRoll === null, 'the number typed is what is sent')

  check(await app.until(() => app.$('.turn-strip')) && app.$('.turn-strip').textContent.includes('Round 2'), 'a fight brings the turn order')
  const strip = app.$('.turn-strip')
  check(strip.querySelector('[aria-current="true"]').textContent.includes('Tamsin') && strip.textContent.includes('dead') && strip.querySelectorAll('.hp-bar').length === 1, 'whose turn it is, who is out, and hit points for the party only')
  check([...app.document.querySelectorAll('.engine-line')].some((e) => e.textContent.includes('Survival: d20 14')), 'the engine\'s lines stand apart from the story')

  await app.until(() => !app.$('.answering'))
  app.type(app.$('.dice-row input[max="100"]'), '17')
  app.type(app.$('.dice-row input[max="1000"]'), '6')
  await say(app, 'I swing at the first rat.')
  check(await app.until(() => sent(app).length === 3) && sent(app)[2].attackRoll === '17' && sent(app)[2].damage === '6', 'the attack and damage boxes still ride the action')
  await enter(app, '12')

  const reaction = await app.until(() => app.$('.reaction-card'))
  check(reaction.textContent.includes('Does a 17 hit?') && !reaction.textContent.includes('Reply'), 'a reaction stops the page and asks')
  await app.click('Shield')
  check(await app.until(() => sent(app).length === 5) && sent(app)[4].action === 'shield', 'its button sends the word the engine reads')
  check(await app.until(() => app.$('.play-strip').textContent.includes('5/12')), 'the wound shows beside the story')

  await app.until(() => app.button('Run') && !app.button('Run').disabled)
  await app.click('Run')
  check(await app.until(() => sent(app).length === 6) && sent(app)[5].combatIntent === 'run', 'Run, Hide, Call for help and Surrender are the engine\'s own choices')
  await app.until(() => !app.$('.answering'))
  await say(app, 'I finish it.')
  check(await app.until(() => !app.$('.turn-strip')), 'the fight over, the strip goes')

  await app.until(() => !app.$('.answering'))
  await app.click('Rest')
  check(await app.sees('Take the short rest') && app.$('.rest-sheet').textContent.includes('1d10') && app.button('Sleep here'), 'Rest shows both rests and the Hit Dice left')
  await app.click('Take the short rest')
  check(await app.until(() => sent(app).length === 8) && /short rest \(1 hour\)/.test(sent(app)[7].action) && !app.$('.rest-sheet'), 'and a short rest is a turn the DM tells')
  check(await app.until(() => app.$('.play-strip').textContent.includes('11/12')), 'with the healing on the page')
})

await group('Her things, beside the story', async (mount) => {
  const w = world({ pc: { campaign_id: 3 }, session: { id: 40, status: 'active', display_messages: [{ role: 'assistant', content: 'Rain ticks.' }] } })
  w.companions = [{ id: 2, name: 'Orla', companion_class: 'Cleric', companion_level: 1, companion_current_hp: 6, companion_max_hp: 9, companion_ability_scores: '{}', inventory: '[]' }]
  const app = await mount('components/DMSession.jsx', { character: w.pc, onCharacterUpdated: () => {} }, w.server)
  await app.sees('Rain ticks.')
  check(await app.until(() => app.$('.play-left').textContent.includes('6 / 9 HP')), 'the companion is here, with hit points')
  await tab(app, 'Inventory'); check(await app.sees('Torch'), 'Inventory')
  await tab(app, 'Quests')
  check(await app.sees('The Beer Cellar') && app.text().includes('The ale is spoiling.'), 'Quests, with what has come of waiting')
  await app.click('Accept')
  check(await app.until(() => app.sent('POST', '/quest/5/accept').length) && await app.until(() => app.$('.play-panel').textContent.includes('accepted')), 'a job can be accepted there')
  check(app.button('Decline') === undefined, 'and then is no longer offered')
  await tab(app, 'Notes'); await app.click('My Notes')
  check(await app.until(() => app.$('.play-panel textarea')) && app.button('Save Notes') && app.$('.dm-messages').textContent.includes('Rain ticks.'), 'Notes open beside the story, not instead of it')
  await tab(app, 'Party'); check(await app.until(() => app.$('.play-panel').textContent.includes('Orla')), 'Party')
  await tab(app, 'Spells'); check(await app.until(() => app.$('.play-panel').textContent.length > 0), 'Spells')
  await tab(app, 'Conditions'); await app.click('Poisoned')
  const chip = await app.until(() => app.$('.play-chips .chip'))
  check(chip?.textContent.includes('Poisoned'), 'a condition set shows by the hit points')
  chip.click(); check(await app.until(() => !app.$('.play-chips')), 'and is lifted there')
  app.$('.play-strip .slots').click()
  check(await app.until(() => app.sent('POST', '/use').length === 1), 'a spell slot is spent by selecting it')
  await app.click('Go to The Beer Cellar')
  check(await app.until(() => app.sent('POST', '/chapter/go/2').length === 1), 'Go to still travels')
  await app.click('Search here')
  check(await app.until(() => sent(app)[0]?.sceneIntent?.kind === 'search'), 'and Search here still searches')
})

await group('Down: the death saves', async (mount) => {
  const w = world({ pc: { campaign_id: 3, current_hp: 0, death_save_successes: 1, death_save_failures: 1 }, session: { id: 40, status: 'active', display_messages: [{ role: 'assistant', content: 'You fall.\n\n🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; the engine keeps the count.' }], turnState: FIGHT(0) } })
  const app = await mount('components/DMSession.jsx', { character: w.pc, onCharacterUpdated: () => {} }, w.server)
  check(await app.sees('Tamsin is dying'), 'the page says so')
  check([...app.document.querySelectorAll('.pips')].map((p) => p.querySelectorAll('i.on').length).join() === '1,1', 'with the engine\'s own count')
  check(noRollButton(app) && !app.button('Run') && !app.$('.dice-row'), 'nothing rolls for the player, and nothing offers a swing')
  await enter(app, '13')
  check(await app.until(() => sent(app)[0]?.action === '13'), 'their d20 is typed and sent')
  check(!!app.$('.dm-input-form textarea'), 'and the DM can still be spoken to')
})

await group('Waiting, slipping, stopping and coming back', async (mount) => {
  let release
  const held = new Promise((r) => { release = r })
  const w = world({ pc: { campaign_id: 3 }, session: { id: 40, status: 'active', display_messages: [{ role: 'assistant', content: 'Rain ticks.' }] },
    turns: [async () => { await held; return { status: 500, body: { error: 'It slipped' } } }, { narrative: 'You hear breathing.' }] })
  const app = await mount('components/DMSession.jsx', { character: w.pc, onCharacterUpdated: () => {}, onBack: () => {} }, w.server)
  await app.sees('Rain ticks.')
  await say(app, 'I listen at the wall.')
  check(await app.sees('The world is answering'), 'a turn being told says so')
  app.type('.dm-input-form textarea', 'Then I knock.')
  check(app.$('.dm-input-form textarea').value === 'Then I knock.', 'and the box stays open')
  release()
  check(await app.sees('lost its thread') && app.$('.slipped').textContent.includes('I listen at the wall.') && app.$('.dm-error').textContent.includes('It slipped'), 'a turn that fails says so, with the words kept')
  check(app.$('.dm-input-form textarea').value === 'I listen at the wall.\nThen I knock.', 'and nothing written meanwhile is lost')
  await app.click('Send it again')
  check(await app.sees('You hear breathing.') && !app.$('.slipped'), 'Send it again sends it')

  await app.until(() => !app.$('.answering'))
  await app.click('Stop for now')
  check(['Put it down for now', 'End the session', 'Keep playing'].every((l) => app.button(l)) && !app.button('Not tonight'), 'it can be put down or ended; what was played is not taken back')
  await app.click('Put it down for now')
  check(await app.until(() => app.sent('POST', '/pause').length), 'Pause pauses')
  const back = await mount('components/DMSession.jsx', { character: w.pc }, w.server)
  check(await back.sees('You had read the scratches.') && !back.text().includes('Rain ticks.'), 'coming back, the DM recalls where things stood, at the table')
  await back.click('Sounds good')
  check(await back.sees('Rain ticks.'), 'and goes on')
})

await group('Level up, finished later', async (mount) => {
  const info = { newLevel: 2, currentLevel: 1, canLevelUp: true, classLevels: [{ class: 'Fighter', level: 1 }], progression: {}, proficiencyBonus: { current: 2, new: 2, increased: false },
    classOptions: [{ type: 'existing', class: 'Fighter', currentLevel: 1, newLevel: 2, newFeatures: ['Action Surge'], choices: {}, hpGain: { hitDie: 10, average: 8, conMod: 2 } }] }
  const pc = { ...PC, experience: 300 }
  const server = async (c) => (c.path.includes('level-up-info') || c.path.includes('can-level-up') ? info : c.method === 'POST' && c.path.includes('level-up') ? { character: { ...pc, level: 2 }, levelUpSummary: {} } : {})
  let left = 0
  const app = await mount('components/LevelUpPage.jsx', { character: pc, onBack: () => { left++ }, onLevelUp: () => {} }, server)
  ;(await app.until(() => app.$('.class-option'))).click()
  check(await app.sees('Level 2') && await app.sees('of 1 chosen'), 'the page counts what is chosen')
  ;(await app.until(() => [...app.document.querySelectorAll('.hp-option')].find((b) => /Roll/.test(b.textContent)))).click()
  await app.until(() => app.$('.roll-row input'))
  app.type('.roll-row input', '11')
  check(!app.$('.hp-option-value.rolled'), 'a d10 does not show an 11')
  app.type('.roll-row input', '7')
  const rolled = await app.until(() => app.$('.hp-option-value.rolled')?.textContent)
  await app.click('Finish later')
  check(left === 1 && app.sent('POST', '').length === 0, 'Finish later leaves, and takes nothing')
  const stored = Object.fromEntries(Object.keys(app.window.localStorage).map((k) => [k, app.window.localStorage.getItem(k)]))
  check('level-up:7:2' in stored, 'the choices are kept for this level')

  // The same browser, another day.
  const again = await mount('components/LevelUpPage.jsx', { character: pc, onBack: () => {}, onLevelUp: () => {} }, server, { stored })
  check(await again.sees('Your earlier choices are still here.'), 'coming back, the page says so')
  check(await again.until(() => again.$('.hp-option-value.rolled')?.textContent === rolled), `with the same Hit Die (${rolled})`)
  await again.click('Review Level Up')
  await again.click('Become level 2')
  check(await again.until(() => again.sent('POST', '/level-up/7').length === 1), 'and the level is taken')
  check(await again.until(() => again.window.localStorage.getItem('level-up:7:2') === null), 'then nothing is kept over')

  const fresh = await mount('components/LevelUpPage.jsx', { character: pc, onBack: () => {}, onLevelUp: () => {} }, server, { stored })
  await fresh.click('Start over')
  check(await fresh.until(() => !fresh.text().includes('Your earlier choices')) && fresh.window.localStorage.getItem('level-up:7:2') === null, 'Start over forgets them')
})

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
process.exit(failed > 0 ? 1 : 0)

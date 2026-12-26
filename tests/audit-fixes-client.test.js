// tests/audit-fixes-client.test.js — audit fixes (docs/pm/audit-fixes, 2026-12-21).
//
// The player-facing half, used the way a player uses it: the real components
// are mounted, buttons clicked and boxes typed into (tests/helpers/clientHarness.js).
// No database and no model.
process.env.TZ = 'America/Chicago' // behind UTC, where the roster said "-1 days ago"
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

const HERO = { id: 7, name: 'Tamsin', level: 1, class: 'cleric', race: 'human', current_hp: 9, max_hp: 9, inventory: '[]', gold_gp: 20, gold_sp: 0, gold_cp: 0, campaign_id: 3 }
const OPENING = 'Rain drums on the roof of the inn.'
const SESSION = { id: 40, status: 'active', title: 'The Inn', display_messages: [{ role: 'assistant', content: OPENING }] }
/** The play screen's server: `answer` first, then what every screen load asks. */
const play = (session, answer = () => undefined) => async (call) => {
  const r = await answer(call)
  if (r !== undefined) return r
  if (call.path.includes('llm-status')) return { available: true }
  if (call.path.includes('/dm-session/active/')) return { session }
  if (call.path.includes('/dm-session/history/')) return { sessions: [{ id: 1, title: 'The Old Road', setting: 'Phandalin', start_time: '2026-12-01 10:00:00', summary: 'We walked.' }] }
  if (call.path.includes('/companion/')) return []
  if (call.path.includes('campaign-context')) return { hasPreviousSessions: false, campaignPlan: { buildState: 'ready' } }
  return {}
}
const screen = 'components/DMSession.jsx'
const turn = (c) => c.method === 'POST' && c.path.endsWith('/message')

await group('B1. Returning to a session shows the story, the roll it waits for and the fight', async (mount) => {
  const app = await mount(screen, { character: HERO }, play({
    ...SESSION,
    display_messages: [{ role: 'assistant', content: OPENING },
      { role: 'user', content: 'I swing at the wolf', dice: { attackRoll: 14, damage: null } },
      { role: 'note', content: 'A stand-in told this part.' },
      { role: 'assistant', content: 'The wolf circles.\n\n🎲 Roll a d20 for initiative' }],
    turnState: { encounterSeq: 1, round: 2, currentTurn: 0, turnOrder: [{ key: 'player:7', name: 'Tamsin', type: 'player' }, { key: 'enemy:1', name: 'Grey Wolf', type: 'enemy' }] },
  }))
  check(await app.sees(OPENING) && app.text().includes('🎲 Roll a d20 for initiative'), 'the story and the waiting roll are on the page')
  check(app.text().includes('Attack 14') && app.text().includes('A stand-in told this part.'), 'with the dice sent and the notes shown at the time')
  check(await app.sees('Grey Wolf'), 'the fight tracker is back')
})

for (const [label, answer, says] of [
  ['the server fails (500)', { status: 500, body: { error: 'Failed to process DM session message' } }, 'Failed to process'],
  ['the DM is not ready (503)', { status: 503, body: { error: "Your Dungeon Master isn't ready", message: 'Send them again in a moment.' } }, 'Send them again in a moment.'],
  ['a turn is already running (409)', { status: 409, body: { error: 'A turn is running' } }, 'A turn is running'],
  ['a die is refused (400)', { status: 400, body: { error: 'Attack roll must be a number' } }, 'Attack roll must be'],
  ['the connection drops', null, 'fetch failed'],
]) {
  await group(`B5. The words survive when ${label}`, async (mount) => {
    const app = await mount(screen, { character: HERO }, play(SESSION, (c) => {
      if (!turn(c)) return undefined
      if (!answer) throw new TypeError('fetch failed')
      return answer
    }))
    await app.sees(OPENING)
    app.type('.dm-input-form textarea', 'I ask the innkeeper about the bell')
    app.type('input[max="100"]', '17')
    await app.click('Send')
    check(await app.sees(says), 'the player is told')
    check(await app.until(() => app.$('.dm-input-form textarea').value === 'I ask the innkeeper about the bell') && app.$('input[max="100"]').value === '17', 'the words and the die are back in their boxes')
    check(app.text().includes(OPENING) && app.document.querySelectorAll('.dm-message.action').length === 0, "only the unsent line is gone; the DM's last reply stays")
  })
}

await group('B7. Clear History and Abort say when they fail', async (mount) => {
  let fail = true
  const app = await mount(screen, { character: HERO }, play(null, (c) => (c.method === 'DELETE' ? (fail ? { status: 500, body: { error: 'the database is busy' } } : { success: true }) : undefined)))
  await app.click('Past Adventures')
  await app.click('Clear History')
  check(await app.sees('could not be cleared: the database is busy'), 'a refused clear is shown on the history screen')
  check(app.text().includes('The Old Road'), 'and the list stays')
  fail = false
  await app.click('Clear History')
  check(await app.until(() => !app.text().includes('The Old Road')), 'a clear that works empties it')

  const b = await mount(screen, { character: HERO }, play(SESSION, (c) => (c.path.endsWith('/abort') ? { status: 500, body: { error: 'could not abort' } } : undefined)))
  await b.sees(OPENING)
  await b.click('Stop for now')
  ;(await b.until(() => b.$('.end-option-card.abort'))).click()
  check(await b.sees('could not abort') && b.text().includes(OPENING), 'a refused abort says so and the adventure is still there')

  const c = await mount(screen, { character: HERO }, play({ ...SESSION, display_messages: [...SESSION.display_messages, { role: 'user', content: 'I sit down.' }] }))
  await c.sees(OPENING)
  await c.click('Stop for now')
  check(await c.until(() => c.$('.end-option-card.complete')) && !c.$('.end-option-card.abort'), 'once a word was played it cannot be put away as if it never happened')
})

// B9 was the "Downtime Activity Detected" box. The box is gone (dead-screens,
// job 1); what is left to hold is that a reply naming downtime opens nothing.
await group('B9. A reply that names downtime opens no box', async (mount) => {
  const app = await mount(screen, { character: HERO }, play(SESSION, (c) => (turn(c) ? { narrative: 'You find a quiet yard.', downtime: { type: 'training', duration: 3 } } : undefined)))
  await app.sees(OPENING)
  app.type('.dm-input-form textarea', 'I train for 3 hours')
  await app.click('Send')
  check(await app.sees('You find a quiet yard.') && !app.button('Start Downtime') && !app.text().includes('Downtime Activity Detected'), 'the reply shows and no box asks about downtime')
  check(app.sent('POST', '/downtime/start').length === 0, 'nothing is started')
})

const GAINED = { consumed: ['Torch x 1'], gained: [], goldSpent: { gp: 0, sp: 0, cp: 0 } }
const EVENING = { title: 'The Inn', summary: 'Done.', date: '1 Hammer', experience: { account: null, telling: 'Nothing this time.', held: null, total: 0 }, loot: { found: [], gone: [], coinIn: null, coinOut: null, spentOn: [], identified: [] }, counted: null, quests: { open: [], ended: [] }, carried: [], level: { owed: null, companions: [] }, timeAway: null, journal: null }
await group('W1. Session end applies the outstanding list, and what did not happen is put back by the server', async (mount) => {
  let back = false
  const app = await mount(screen, { character: HERO, onCharacterUpdated: () => {} }, play(SESSION, (c) => {
    if (c.path.endsWith('/end')) return { summary: 'Done.', rewards: { xp: 10, gold: {} }, analysis: { inventoryChanges: GAINED } }
    if (c.path.endsWith('/apply-inventory')) return { success: true, newInventory: [{ name: 'Torch', quantity: 2 }, { name: 'Silver Ring', quantity: 1 }], newGold: { gp: 5, sp: 0, cp: 0 } }
    if (c.path.endsWith('/put-back')) { back = true; return { success: true, character: HERO } }
    if (c.path.endsWith('/account')) return { ...EVENING, counted: { changes: ['Torch x 1 used'], putBack: back } }
    return undefined
  }))
  await app.sees(OPENING)
  await app.click('Stop for now')
  ;(await app.until(() => app.$('.end-option-card.complete'))).click()
  await app.until(() => app.sent('POST', '/apply-inventory').length)
  check(JSON.stringify(app.sent('POST', '/apply-inventory').map((c) => c.body)) === JSON.stringify([GAINED]), 'the list the server returned is applied, once')
  await app.click('That did not happen. Put it back')
  check(await app.sees('Put back, as you said: Torch x 1 used.') && app.sent('POST', '/put-back').length === 1 && !app.sent('PUT', '/character/7').length, 'the page asks the server to put it back, and writes nothing over the sheet itself')
})

await group('W5. A dead character: told plainly, no more play, the session can be ended', async (mount) => {
  const words = 'Tamsin has died. Their story ends here.'
  const app = await mount(screen, { character: HERO, onCharacterUpdated: () => {} }, play(SESSION, (c) => {
    if (turn(c)) return { narrative: `The wolf does not stop.\n\n⚙ ${words}`, characterDead: words }
    if (c.path.endsWith('/end')) return { summary: 'She fell on the road.', rewards: { xp: 0, gold: {} } }
    if (c.path.endsWith('/account')) return { ...EVENING, summary: 'She fell on the road.' }
    return undefined
  }))
  await app.sees(OPENING)
  app.type('.dm-input-form textarea', 'I roll 3')
  await app.click('Send')
  check((await app.until(() => app.$('.dm-ending')))?.textContent?.includes(words), 'the ending is on the page')
  check(!app.$('.dm-input-form textarea') && !app.button('Send'), 'there is nothing left to type into')
  app.$('.dm-ending button').click()
  await app.until(() => app.sent('POST', '/end').length)
  check(app.sent('POST', '/end').length === 1 && await app.sees('She fell on the road.'), 'ending the adventure still works')
  check(!app.text().includes('Time away') && app.text().includes("Tamsin's journal"), 'no days away are asked of the dead; the last page may still be written')

  const back = await mount(screen, { character: HERO }, play({ ...SESSION, status: 'paused', characterDead: words }))
  check(await back.until(() => back.$('.dm-ending')) && !back.$('.dm-input-form'), 'coming back to the session shows the same ending')

  // Dead in a fight the companions are still in: it plays on, and nothing on
  // the page says or asks whether anybody will bring them back.
  let updated = null
  let round = 0
  const on = await mount(screen, { character: HERO, onCharacterUpdated: (c) => { updated = c } }, play({ ...SESSION, characterDead: 'Tamsin has died.', goesOn: true }, (c) => {
    if (turn(c)) return ++round === 1 ? { narrative: 'Lyra holds the wolf off.', characterDead: 'Tamsin has died.', goesOn: true } : { narrative: 'You breathe again.' }
    if (c.method === 'GET' && c.path.endsWith('/character/7')) return { ...HERO, current_hp: 1, is_dead: 0 }
    return undefined
  }))
  check(await on.sees('Tamsin has died.') && !on.$('.dm-input-form') && !/revivif/i.test(on.text()), 'the page tells of the death and offers no spell')
  await on.click('Continue')
  check(await on.sees('Lyra holds the wolf off.') && !on.$('.dm-input-form'), 'Continue plays the next round')
  await on.until(() => on.button('Continue') && !on.button('Continue').disabled)
  await on.click('Continue')
  check(await on.until(() => on.$('.dm-input-form')) && !on.$('.dm-ending') && await on.sees('You breathe again.'), 'brought back in the story, the player can type again')
  check(on.sent('POST', '/message')[0]?.body?.goOn === true && await on.until(() => updated?.current_hp === 1), 'and the sheet shows 1 HP')

  // After the fight and the minute: the companions choose, walk and ask, one
  // Continue each (slower-revival). The page never says what they are trying.
  const dead = 'Tamsin has died.'
  const told = ['Lyra lifts the body onto the mule.', 'Two days of rain.', 'The doors of the temple stay shut.']
  let step = 0
  const slow = await mount(screen, { character: HERO, onCharacterUpdated: () => {} }, play({ ...SESSION, characterDead: dead, goesOn: true }, (c) => (turn(c)
    ? { narrative: told[step], ...(++step < 3 ? { characterDead: dead, goesOn: true } : { characterDead: words }) } : undefined)))
  await slow.sees(dead)
  const buttons = () => [...slow.$('.dm-ending').querySelectorAll('button')].map((b) => b.textContent.trim())
  const before = buttons()
  const hint = /reviv|raise|resurrect|rescue|bring (her|them|you) back|temple|carry/i
  check(before.includes('Continue') && !hint.test(slow.$('.dm-ending').textContent), `the only way on is Continue, and it promises nothing (${before.join(', ')})`)
  for (const [i, line] of told.entries()) {
    await slow.until(() => slow.button('Continue') && !slow.button('Continue').disabled)
    await slow.click('Continue')
    await slow.sees(line)
    check(!slow.$('.dm-input-form') && (i === 2 || (buttons().join() === before.join() && !hint.test(slow.$('.dm-ending').textContent))), `moment ${i + 1} is read, not steered`)
  }
  check(await slow.until(() => slow.$('.dm-ending')?.textContent.includes(words)) && !slow.button('Continue') && slow.sent('POST', '/message').length === 3, 'when they fail the story ends, and there is no trying again')

  const setup = await mount(screen, { character: { ...HERO, is_dead: 1, current_hp: 0 } }, play(null))
  check(await setup.sees(words) && !setup.button('Sounds good'), 'no new adventure can be begun')
})

await group('Slower revival. A companion back from the dead: the sheet shows what it cost, and nobody can lift it', async (mount) => {
  const lyra = { id: 3, name: 'Lyra', npc_id: 9, recruited_by_character_id: 7, progression_type: 'class_based', companion_class: 'Cleric', companion_level: 5, companion_current_hp: 1, companion_max_hp: 30, companion_ability_scores: '{"str":10,"dex":10,"con":10,"int":10,"wis":16,"cha":10}', status: 'active' }
  const app = await mount('components/CompanionSheet.jsx', { companion: lyra, onClose: () => {}, onUpdate: () => {} }, (c) => {
    if (c.path.endsWith('/conditions')) return { conditions: ['ordeal_3', 'poisoned'] }
    return {}
  })
  check(await app.sees('Lately dead: −3'), 'the penalty is on the sheet, in words')
  const lifts = [...app.document.querySelectorAll('button[title="Lift this condition"]')]
  check(lifts.length === 1 && lifts[0].parentElement.textContent.includes('Poisoned'), 'poison can be lifted by hand; this cannot')
  check([...app.document.querySelectorAll('option')].every((o) => !/ordeal|lately dead/i.test(o.value + o.textContent)), 'and no menu gives it')
})

await group('W7. Haggling asks for the player\'s own d20', async (mount) => {
  const app = await mount(screen, { character: HERO, onCharacterUpdated: () => {} }, play(SESSION, (c) => {
    if (turn(c)) return { narrative: 'The smith nods.', merchantShop: { detected: true, merchantName: 'Orla', merchantType: 'blacksmith' } }
    if (c.path.endsWith('/haggle')) return { success: true, roll: 16, modifier: 3, total: 19, dc: 14, discountPercent: 10, skill: 'Persuasion', roller: { name: 'Tamsin' } }
    if (/merchant/i.test(c.path) && c.method === 'POST') return { merchantId: 5, id: 5, merchantName: 'Orla', merchantGold: 100, inventory: [{ name: 'Rope', price_gp: 1, price_sp: 0, price_cp: 0, quantity: 3, category: 'adventuring_gear', rarity: 'common' }] }
    return undefined
  }))
  await app.sees(OPENING)
  app.type('.dm-input-form textarea', 'I browse')
  await app.click('Send')
  await app.click('Open Shop')
  await app.sees('Rope')
  const buy = await app.until(() => [...app.document.querySelectorAll('button')].find((b) => /^(Buy|Add|\+)/.test(b.textContent.trim())))
  buy.click()
  const box = await app.until(() => app.$('input[aria-label="Your d20 roll"]'))
  check(box && (await app.until(() => app.button('Haggle'))).disabled, 'there is a box for the d20, and no haggling until it is filled')
  app.type(box, '16')
  await app.until(() => !app.button('Haggle').disabled)
  await app.click('Haggle')
  await app.until(() => app.sent('POST', '/haggle').length)
  check(app.sent('POST', '/haggle')[0]?.body.rollValue === 16, "the player's number is what is sent")
})

const PAGE = 'components/CampaignsPage.jsx'
const campaigns = (list, answer = () => undefined) => async (c) => {
  const r = await answer(c)
  if (r !== undefined) return r
  if (c.path === '/api/campaign' && c.method === 'GET') return list
  if (c.path.endsWith('/outlines')) return [{ key: 'brewery', title: 'A Most Potent Brew', description: 'Rats.' }]
  if (c.path.endsWith('/characters')) return []
  return {}
}
const OLD = { id: 3, name: 'The Sunless Coast', status: 'active', build_state: 'ready' }

await group('B4. A campaign delete that fails says so', async (mount) => {
  const app = await mount(PAGE, { character: HERO, allCharacters: [HERO] }, campaigns([OLD], (c) => (c.method === 'DELETE' ? { status: 500, body: { error: 'Failed to delete campaign' } } : undefined)))
  await app.sees(OLD.name)
  ;[...app.document.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim() === OLD.name)[0].click()
  await app.click('Delete')
  await app.click('Delete Forever')
  check(await app.sees('could not be deleted: Failed to delete campaign'), 'the reason is shown')
  check(app.button('Delete Forever') && app.text().includes(OLD.name), 'and the campaign is still listed')
})

await group('B6. A build the server stopped in the middle of can be started again', async (mount) => {
  const app = await mount(PAGE, { character: HERO, allCharacters: [HERO] }, campaigns([{ ...OLD, build_state: 'failed', build_error: 'The build was interrupted.' }]))
  await app.sees(OLD.name)
  ;[...app.document.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim() === OLD.name)[0].click()
  await app.click('Prepare this adventure')
  check(await app.until(() => app.sent('POST', '/build').length || app.sent('POST', '/plan/generate').length), 'the button is there and starts the build')
})

for (const step of ['create', 'assign', 'build']) {
  await group(`B10. New Campaign: Retry finishes the job when "${step}" failed`, async (mount) => {
    let broken = true
    const stepOf = (c) => (c.method !== 'POST' ? null : c.path === '/api/campaign' ? 'create' : c.path.endsWith('/assign-character') ? 'assign' : /build|generate/.test(c.path) ? 'build' : null)
    const order = []
    const app = await mount(PAGE, { character: HERO, allCharacters: [HERO], onCharacterUpdated: () => order.push('refresh') }, campaigns([], (c) => {
      if (stepOf(c)) order.push(stepOf(c))
      if (stepOf(c) === step && broken) { broken = false; return { status: 500, body: { error: `${step} failed` } } }
      return stepOf(c) === 'create' ? { id: 9, name: 'Brew', status: 'active' } : undefined
    }))
    await app.until(() => app.calls.some((c) => c.path === '/api/campaign'))
    await app.click('+')
    await app.until(() => app.$('form'))
    app.type('form input[type="text"]', 'Brew')
    app.$('form').dispatchEvent(new app.window.Event('submit', { bubbles: true, cancelable: true }))
    await app.click('Retry')
    check(await app.sees('Campaign Ready!'), 'Retry completes the setup')
    const n = (s) => app.calls.filter((c) => stepOf(c) === s).length
    check(n('create') === (step === 'create' ? 2 : 1) && n('assign') === (step === 'assign' ? 2 : 1) && n('build') === (step === 'build' ? 2 : 1), 'only the failed step is repeated: one campaign, one assignment, one build')
    check(order.slice(-2).join() === 'build,refresh' && !/create,refresh,assign|assign,refresh,build/.test(order.slice(order.lastIndexOf('refresh', order.length - 2) + 1).join()), 'the character list is refreshed only once the world is built')
  })
}

await group('C1, C2. The sheet\'s experience', async (mount) => {
  for (const [level, xp, stored, want] of [[1, 45, 0, '45/30015% to Level 2'], [2, 450, 600, '450/90050% to Level 3'], [20, 400000, 0, '400000Highest level reached']]) {
    const character = { ...HERO, level, experience: xp, experience_to_next_level: stored, ability_scores: '{"str":10,"dex":10,"con":10,"int":10,"wis":14,"cha":10}', skills: '[]', equipment: '{}', speed: 30 }
    // The sheet reads the character again as it opens.
    const again = (c) => c.method === 'GET' && c.path.endsWith('/character/7')
    const app = await mount('components/CharacterSheet.jsx', { character, onBack: () => {} }, async (c) => (again(c) ? character : {}))
    await app.until(() => app.calls.some(again))
    const block = await app.until(() => app.$('.xp-display'))
    check(block?.textContent.replace(/\s+/g, ' ').trim() === want, `level ${level} with ${xp} XP reads "${block?.textContent}"`)
    check(!app.button('+500'), 'no button hands out experience')
  }
})

await group('C3. The roster\'s dates', async (mount) => {
  const utc = (hoursAgo) => new Date(Date.now() - hoursAgo * 3600000).toISOString().slice(0, 19).replace('T', ' ')
  for (const [hours, want] of [[0, 'Today'], [30, 'Yesterday'], [24 * 4 + 1, '4 days ago']]) {
    const app = await mount('components/creator/HomeFlow.jsx', { onSelectActive: () => {} }, async (c) => (/\/api\/character(\?|$)/.test(c.path) ? [{ ...HERO, creation_phase: 'active', updated_at: utc(hours) }] : {}))
    await app.sees('Tamsin')
    check(app.text().includes(want) && !/-\d+ days/.test(app.text()), `played ${hours} hours ago reads "${want}"`)
  }
})

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
process.exit(failed ? 1 : 0)

// tests/arcana-theme-abilities.test.js — the forty homebrew abilities of the ten Arcana themes at
// levels 1/5/11/17, what the engine runs of them, and the Organizations answer following the
// campaign's year (arcana-theme-abilities, Zach 2026-12-27).
import assert from 'node:assert'
import express from 'express'
import db, { initDatabase, dbGet, dbRun, dbAll } from '../server/database.js'
import { ORGANIZATIONS, organizationNotThere, unheardOfGroup } from '../client/src/data/realmsOrganizations.js'
import { ARCANA_ABILITIES, ARCANA_ABILITY_RULES } from '../server/data/arcanaThemeAbilities.js'
import { ARCANA_THEMES } from '../server/data/arcanaThemes.js'
import { lookupSpell } from '../server/data/spellCatalog.js'
import { mountClient } from './helpers/clientHarness.js'

let passed = 0, failed = 0
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log(`  ✗ ${what}`) } }
const group = (name) => console.log(`\n== ${name} ==`)
const J = JSON.stringify
const START = -360, LATE = 1501

const NAMES = {
  ninth_quill_agent: ['Counterfeit Eye', 'Dead Drop', 'Burned Name', 'The Ninth Page'],
  bejeweled_conclave_spy: ['Salon Manners', 'Read the Room', 'Whisper Network', 'Untouchable Guest'],
  cosmic_dawn_experiment: ['Star-Touched', 'Aberrant Sense', 'Warped Flesh', 'Cosmic Vessel'],
  covenant_grave_recruit: ['Grave Manners', 'Corpse Speaker’s Ear', 'Death’s Ledger', 'Necrodemic’s Respect'],
  crucible_storm_chaser: ['Storm Sense', 'Ride the Gust', 'Living Conductor', 'Eye of the Storm'],
  familiar_trainer: ['Bonded Handler', 'Shared Senses', 'Resilient Bond', 'Two Bodies, One Will'],
  horizon_weaver_initiate: ['Portal Sense', 'Wayfinder', 'Anchor Step', 'Gatemaker’s Key'],
  phantasmic_circus_trouper: ['Stagecraft', 'Misdirection', 'Grand Illusionist’s Trick', 'The Show Must Go On'],
  seer_apprentice: ['Omen Reader', 'Truth Sense', 'Second Sight', 'Truth Twice'],
  sheltering_hands_ward: ['Sheltered', 'Aegis Training', 'Sanctuary Keeper', 'Andarin’s Mantle'],
}

group('Forty, as approved')
check(Object.keys(ARCANA_ABILITY_RULES).length === 40, 'forty rules')
for (const t of ARCANA_THEMES) {
  const list = t.abilities
  check(J(list.map(a => a.tier)) === '[1,5,11,17]' && J(list.map(a => a.name)) === J(NAMES[t.id]), `${t.id}: ${list.map(a => a.name).join(', ')}`)
  check(list.every(a => a.source === 'homebrew') && t.source === 'Arcana Unleashed (2026)', `${t.id}: homebrew, apart from the book's theme`)
  for (const a of list) {
    const words = `${a.name} ${a.description} ${a.mechanics}`
    check(!/\bDM\b|\bengine\b|\bsystem\b|\bplayer\b|\bcampaign\b|\bhomebrew\b|\bDR\b/i.test(words), `${a.name}: nothing about the game (${words.match(/\bDM\b|\bengine\b|\bsystem\b|\bplayer\b|\bcampaign\b|\bhomebrew\b|\bDR\b/i)?.[0]})`)
    const rule = ARCANA_ABILITY_RULES[`${t.id}:${a.tier}`]
    check(['engine', 'part', 'dm'].includes(rule?.engine) && (rule.engine !== 'part' || rule.gap), `${a.name}: says what runs it`)
    for (const s of Object.values(rule.spells || {})) check(lookupSpell(s.spell)?.level === s.level, `${a.name}: ${s.spell} is level ${s.level} in the catalog`)
  }
}

// Zach 2026-12-27: Eye of the Storm (17) makes its holder immune, and Living Conductor (11) has to live with that.
const conductor = ARCANA_THEMES.find(t => t.id === 'crucible_storm_chaser').abilities
check(/^When Lightning damage strikes you, even if you take none,/.test(conductor[2].mechanics) && /Immunity to Lightning/.test(conductor[3].mechanics), 'Living Conductor answers lightning that did no harm')

await initDatabase()
{
  // A game that is already running has the old words in its table: a start brings the new ones.
  const { seedProgressionData } = await import('../server/services/progressionSeedService.js')
  const words = () => dbGet("SELECT id, mechanics FROM theme_abilities WHERE theme_id = 'crucible_storm_chaser' AND tier = 11")
  const before = await words()
  await dbRun('UPDATE theme_abilities SET mechanics = ? WHERE id = ?', ['When you take Lightning damage, the old words.', before.id])
  const r = await seedProgressionData(db)
  const after = await words()
  check(after.id === before.id && after.mechanics === conductor[2].mechanics && r.theme_abilities.updated === 1, 'the next start puts the new words in place')
  check((await seedProgressionData(db)).theme_abilities.updated === 0, 'and the start after that changes nothing')
}
const app = express()
app.use(express.json())
for (const [path, file] of [['character', 'character'], ['themes', 'themes'], ['progression', 'progression'], ['species', 'species'], ['subclasses', 'subclasses'], ['starting-packages', 'startingPackages']]) {
  app.use(`/api/${path}`, (await import(`../server/routes/${file}.js`)).default)
}
const server = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)) })
const api = async (method, path, body) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && J(body) })
  return { status: res.status, json: await res.json().catch(() => null) }
}
const campaignIn = async (year) => {
  const { lastInsertRowid } = await dbRun("INSERT INTO campaigns (name, status, year, build_state) VALUES (?, 'archived', ?, 'ready')", [`TEST_abilities_${year}`, year])
  await dbRun('INSERT INTO world_clock (campaign_id, current_day, current_day_of_year, current_year, current_hour) VALUES (?, 1, 1, ?, 8)', [lastInsertRowid, year])
  return Number(lastInsertRowid)
}
const early = await campaignIn(START), late = await campaignIn(LATE)

/** A character with the theme on file, as creation leaves them. */
async function hero(themeId, level = 1) {
  const { lastInsertRowid } = await dbRun(
    "INSERT INTO characters (name, race, class, level, current_hp, max_hp, current_location, experience, experience_to_next_level, ability_scores, campaign_id) VALUES ('TEST_hero', 'dwarf', 'fighter', ?, 40, 40, 'here', 0, 300, ?, ?)",
    [level, J({ str: 14, dex: 12, con: 14, int: 12, wis: 14, cha: 12 }), late])
  const id = Number(lastInsertRowid)
  await dbRun('INSERT INTO character_themes (character_id, theme_id) VALUES (?, ?)', [id, themeId])
  return id
}
const { backfillArcanaUnlocks, heldThemeAbilities } = await import('../server/services/themeAbilityService.js')
const unlocked = async (id) => (await heldThemeAbilities('player', id)).map(a => a.tier).join()

group('Unlocked at 1, 5, 11 and 17')
for (const t of ARCANA_THEMES) {
  const id = await hero(t.id)
  const put = await api('PUT', `/api/character/${id}`, { theme_id: t.id })
  check(put.status === 200 && await unlocked(id) === '1', `${t.id}: the first at creation (${put.status} ${put.json?.error || ''} ${await unlocked(id)})`)
  for (const tier of [5, 11, 17]) {
    await dbRun('UPDATE characters SET level = ?, class_levels = NULL, experience = 999999 WHERE id = ?', [tier - 1, id])
    const info = await api('GET', `/api/character/level-up-info/${id}`)
    const got = info.json?.progression?.theme_tier_unlock
    check(got?.tier === tier && got.ability_name === ARCANA_ABILITIES[t.id].find(a => a.tier === tier).name, `${t.id}: level ${tier} brings ${got?.ability_name} (${info.status} ${info.json?.error || ''})`)
    const none = await api('GET', `/api/character/level-up-info/${id}`)
    check(none.status === 200, 'asking twice is fine')
  }
}

group('Taking the level writes it down')
for (const t of ARCANA_THEMES) {
  const id = await hero(t.id, 4)
  await dbRun('UPDATE characters SET experience = 999999 WHERE id = ?', [id])
  await backfillArcanaUnlocks(db)
  const up = await api('POST', `/api/character/level-up/${id}`, { rollValue: 4 })
  check(up.status === 200 && await unlocked(id) === '1,5', `${t.id}: level 5 taken (${up.status} ${up.json?.error || ''} ${await unlocked(id)})`)
}

group('A character who had the theme before it had abilities')
{
  const id = await hero('seer_apprentice', 12)
  check(await unlocked(id) === '', 'nothing on record yet')
  await backfillArcanaUnlocks(db)
  check(await unlocked(id) === '1,5,11', `every level passed is granted (${await unlocked(id)})`)
  check((await backfillArcanaUnlocks(db)).inserted === 0, 'and only once')
  const soldier = await hero('soldier', 12)
  await backfillArcanaUnlocks(db)
  check((await dbAll('SELECT 1 FROM character_theme_unlocks WHERE character_id = ?', [soldier])).length === 0, 'older themes are left as they were')
}

const at = async (themeId, level) => { const id = await hero(themeId, level); await backfillArcanaUnlocks(db); return id }
const magic = await import('../server/services/magicFeatService.js')

group('Spells cast without a slot')
{
  const seer = await at('seer_apprentice', 11)
  const spells = magic.featSpells(await magic.heldMagicFeats('player', seer))
  check(['Augury', 'See Invisibility', 'Locate Creature'].every(n => spells.some(s => s.name === n)), spells.map(s => s.name).join())
  check((await magic.castExemption('player', seer, 'Augury', 2, { free: true }))?.all === true, 'Augury needs no components')
  const one = await magic.featFreeCast('player', seer, 'Augury', 2, { free: true })
  const two = await magic.featFreeCast('player', seer, 'Augury', 2, { free: true })
  check(one.free && two.refused, `once a long rest (${J(two)})`)
  for (let i = 0; i < 2; i++) check((await magic.featFreeCast('player', seer, 'See Invisibility', 2, {})).free, 'See Invisibility at will')
  const young = await at('seer_apprentice', 10)
  check(!magic.featSpells(await magic.heldMagicFeats('player', young)).some(s => s.name === 'Locate Creature'), 'not before level 11')
  const sheet = await api('GET', `/api/character/${seer}`)
  check(sheet.json.feat_magic.spells.some(s => s.name === 'Augury' && s.past && s.left === 0), 'the sheet shows it spent')
}

group('Resistance and immunity')
{
  const { applyResistanceForActor } = await import('../server/services/resistanceService.js')
  const hit = async (id, type) => (await applyResistanceForActor({ kind: 'player', id }, 20, type)).amount
  const young = await at('cosmic_dawn_experiment', 1), old = await at('cosmic_dawn_experiment', 17)
  check(await hit(young, 'psychic') === 10 && await hit(old, 'psychic') === 0 && await hit(young, 'fire') === 20, 'Psychic: halved, then nothing')
  const storm = await at('crucible_storm_chaser', 5), eye = await at('crucible_storm_chaser', 17), green = await at('crucible_storm_chaser', 1)
  check(await hit(green, 'lightning') === 20 && await hit(storm, 'lightning') === 10 && await hit(eye, 'lightning') === 0, 'Lightning: from level 5, immune at 17')
}

group('The familiar, the changed flesh, and the show')
{
  const trainer = await at('familiar_trainer', 7)
  check((await magic.familiarGifts('player', trainer)).extraHp === 7, 'the familiar gains their level in hit points')

  const hp = await import('../server/services/characterHpService.js')
  const dawn = await at('cosmic_dawn_experiment', 11)
  const a = await hp.applyHpChange(dawn, -15, 'test')
  check(!a.warpedFlesh, 'not while above half')
  const b = await hp.applyHpChange(dawn, -10, 'test')
  check(b.warpedFlesh === 11 && b.tempHp === 11, `below half: ${b.tempHp} temporary`)
  const c = await hp.applyHpChange(dawn, -12, 'test')
  check(!c.warpedFlesh, 'once a long rest')

  const circus = await at('phantasmic_circus_trouper', 17)
  const { lastInsertRowid } = await dbRun("INSERT INTO dm_sessions (character_id, status, messages, session_config) VALUES (?, 'active', '[]', '{}')", [circus])
  const sid = Number(lastInsertRowid)
  const turns = await import('../server/services/combatTurnService.js')
  const { ledgerKeyForTarget } = await import('../server/services/turnLedgerService.js')
  const { getConditions } = await import('../server/services/conditionService.js')
  const { getCurrentEncounterSeq } = await import('../server/services/enemyCombatService.js')
  await dbRun("INSERT INTO combat_enemies (session_id, encounter_seq, name, max_hp, current_hp, armor_class, status) VALUES (?, 1, 'Goblin', 7, 7, 12, 'active')", [sid])
  const seq = await getCurrentEncounterSeq(sid)
  await turns.initializeTurnOrder(sid, seq, [{ name: 'Goblin', type: 'enemy', key: 'g' }, { name: 'TEST_hero', type: 'player', key: await ledgerKeyForTarget('player', circus) }])
  const down = await hp.applyHpChange(circus, -999, 'test')
  check(down.currentHp === 1 && down.showWentOn && !down.droppedToZero, `stays at 1 (${J(down)})`)
  const hidden = async () => (await getConditions('player', circus)).includes('invisible')
  check(await hidden(), 'and is invisible')
  await turns.advanceTurn(sid, seq)
  check(await hidden(), 'still, as their own turn begins')
  await turns.advanceTurn(sid, seq)
  check(!await hidden(), 'and seen again when it ends')
  const again = await hp.applyHpChange(circus, -999, 'test')
  check(again.droppedToZero && !again.showWentOn, 'once a long rest')

  const { formatProgression } = await import('../server/services/dmPromptBuilder.js')
  const { getCharacterProgression } = await import('../server/services/progressionService.js')
  const told = formatProgression(await getCharacterProgression(await at('crucible_storm_chaser', 17)))
  check(told.includes('Advantage="Storm Sense"') && told.includes('Not run by the system: nothing adds the extra 2d6'), 'the DM is told how, and what is not run')
}

group('Cast through the marker, by somebody with no spells of their own')
{
  const weaver = await at('horizon_weaver_initiate', 11)
  const { lastInsertRowid } = await dbRun("INSERT INTO dm_sessions (character_id, status, messages, session_config) VALUES (?, 'active', '[]', '{}')", [weaver])
  const ctx = { sessionId: Number(lastInsertRowid), characterId: weaver }
  const { processResponseMarkers } = await import('../server/services/markerPipeline.js')
  await import('../server/services/spellCastService.js')
  const used = async () => JSON.parse((await dbGet('SELECT class_resources_json AS j FROM characters WHERE id = ?', [weaver])).j || '{}').used?.mf_theme_horizon_weaver_initiate_11 || 0
  const out = await processResponseMarkers('[SPELL_CAST: Caster="Player" Spell="Misty Step" Level=2 Free="true"]', ctx)
  check(await used() === 1, `Misty Step is cast and counted (${J(out.messages || out.results || out).slice(0, 400)})`)
  await processResponseMarkers('[SPELL_CAST: Caster="Player" Spell="Misty Step" Level=2 Free="true"]', ctx)
  check(await used() === 1, 'and not a second time')
}

group('Organizations: the function')
const lateSix = ORGANIZATIONS.filter(o => o.founded > START), ancient = ORGANIZATIONS.filter(o => o.founded <= START)
check(lateSix.length === 6 && ancient.length === 3, 'three are ancient and six are not there yet')
for (const o of lateSix) {
  const bare = o.name.replace(/^the /, '')
  for (const said of [o.name, `member of ${o.name}`, `an agent for the ${bare.toLowerCase()}, once`]) check(organizationNotThere(said, START) === o.name, `"${said}" is refused`)
  check(!organizationNotThere(o.name, o.founded) && organizationNotThere(o.name, o.founded - 1) === o.name, `${o.name} from ${o.founded}`)
}
for (const o of ancient) check(!organizationNotThere(`sworn to ${o.name}`, START), `${o.name} is accepted`)
for (const o of ORGANIZATIONS) check(!organizationNotThere(o.name, LATE), `${o.name} at ${LATE}`)
for (const said of ['', 'the Harpers', 'a quill-makers’ guild, ninth ward', 'Ninth Quillfeather']) check(!organizationNotThere(said, START), `"${said}" is theirs to write`)

group('Organizations: the server')
{
  const draft = async (campaign_id, organizations) => api('POST', '/api/character', { creator: 'creator-next', name: 'TEST_org', first_name: 'T', race: 'dwarf', class: 'cleric', campaign_id, organizations })
  for (const o of lateSix) {
    const no = await draft(early, `I serve ${o.name}.`)
    check(no.status === 400 && no.json.error === `organizations: ${unheardOfGroup(o.name)}`, `${o.name} refused (${no.status} ${no.json?.error})`)
  }
  for (const o of ancient) check((await draft(early, `I serve ${o.name}.`)).status === 201, `${o.name} accepted`)
  const all = ORGANIZATIONS.map(o => o.name).join(', ')
  check((await draft(late, all)).status === 201, 'all nine at 1501')
  const text = `${ancient[0].name}, and the fishers of my street.  Twice sworn.`
  const made = await draft(early, text)
  const stored = async () => (await dbGet('SELECT organizations FROM characters WHERE id = ?', [made.json.id])).organizations
  check(await stored() === text, 'other words are kept to the letter')
  const put = await api('PUT', `/api/character/${made.json.id}`, { organizations: `${text} And the Ninth Quill.` })
  check(put.status === 400 && await stored() === text, `a later save is refused and nothing cut (${put.status})`)
  const commit = await api('POST', `/api/character/${made.json.id}/commit`, { creator: 'creator-next', organizations: 'the Ninth Quill' })
  check(commit.status === 400 && commit.json.error.includes(unheardOfGroup('the Ninth Quill')), `and at the finish (${commit.json?.error})`)
  await dbRun("UPDATE characters SET creation_phase = 'active', organizations = 'the Ninth Quill' WHERE id = ?", [made.json.id])
  const kept = await api('PUT', `/api/character/${made.json.id}`, { organizations: 'the Ninth Quill, still' })
  check(kept.status === 200, `what a finished character already has stays theirs (${kept.status} ${kept.json?.error})`)
}

group('Organizations: the creator on screen')
for (const [year, refused] of [[START, true], [LATE, false]]) {
  const page = await mountClient('components/creator-next/CreatorNextShell.jsx', { onExit() {} }, async ({ method, path }) => {
    if (path.startsWith('/api/character/origin-places')) return { year, held: null }
    if (method !== 'GET') return { status: 201, body: { id: 1 } }
    const r = await api('GET', path)
    return { status: r.status, body: r.json }
  }, { stored: {} })
  await page.click('Gear & Story')
  await page.click('Organizations')
  const box = await page.until(() => page.document.querySelector('textarea[aria-label="Organizations"]'))
  page.type(box, 'the Ninth Quill')
  const said = unheardOfGroup('the Ninth Quill')
  if (refused) {
    check(await page.sees(said), `at ${year} it says so`)
    await page.click('Review')
    check(await page.sees('Change your organizations.'), 'and Review names it')
  } else {
    check(!page.text().includes(said), `at ${year} nothing is said`)
  }
  page.close()
}

server.close()
db.close?.()
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
assert.ok(true)
process.exit(failed ? 1 : 0)

// tests/creator-era-gating.test.js — a character can only come from places that
// stand in the campaign's year, under the names they carry then
// (creator-era-gating, Zach 2026-12-27).
import assert from 'node:assert'
import express from 'express'
import db, { initDatabase, dbGet, dbRun } from '../server/database.js'
import { DEFAULT_CAMPAIGN_YEAR, REALMS_CITIES, REALMS_REGIONS, placeNamed, placeNotThere, placeOnceNamed, placesIn } from '../client/src/data/realmsPlaces.js'
import { regionsForSetting } from '../client/src/data/originSettings.js'
import { isStaleThemePathChoice, themeLocationOptions } from '../client/src/components/creator-next/themeLocation.js'
import { validateStage1 } from '../client/src/components/creator-next/stage1Validation.js'
import { blankStage1State } from '../client/src/components/creator-next/stage1Persistence.js'
import { BREWERY } from '../server/data/campaignOutlines/brewery.js'
import { resolveTheme, toClientShape } from '../server/services/themeService.js'
import { campaignYear, originPlacesFor } from '../server/services/originPlaceService.js'
import { mountClient } from './helpers/clientHarness.js'

let passed = 0, failed = 0
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log(`  ✗ ${what}`) } }
const group = (name) => console.log(`\n== ${name} ==`)
const names = (kind, year) => placesIn(kind, year).map(p => p.name)
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

const START = -360
const NOT_YET = ['Aglarond', 'Amn', 'Border Kingdoms', 'Cormyr', 'Dalelands', 'Damara', 'Dragon Coast', 'Great Dale', 'Halruaa', 'Icewind Dale', 'Impiltur', 'Moonsea', 'Nelanther Isles', 'Sembia', 'Silver Marches', 'Tethyr', 'Thar', 'Thay', 'Thesk', 'Vaasa']
const NO_CITY_YET = ['Waterdeep', "Baldur's Gate", 'Neverwinter', 'Luskan', 'Silverymoon', 'Candlekeep', 'Athkatla']

group('What is offered when play starts')
check(DEFAULT_CAMPAIGN_YEAR === BREWERY.year && BREWERY.year === START, 'a new campaign opens in -360, and both sides say so')
check(REALMS_REGIONS.length === 46 && REALMS_CITIES.length === 10, '46 regions and 10 cities are listed')
check(same(names('city', START), ['Calimport', 'Illusk', 'Menzoberranzan', 'Mithral Hall']), `four home cities (${names('city', START).join(', ')})`)
check(same(names('region', START), ['Calimshan', 'Chult', 'Cormanthor', 'Great Glacier', 'High Forest', 'Jhaamdath', 'Kara-Tur', 'Lake of Steam', 'Lantan', 'Maztica', 'Moonshae Isles', 'Narfell', 'Netheril', 'North', 'Rashemen', 'Raumathar', 'Ride', 'Shaar', 'Spine of the World', 'Sword Coast', 'Tashalar', 'Thinguth', 'Underdark', 'Vast', 'Western Heartlands', 'Zakhara']),
  `26 regions under the names of the time (${names('region', START).join(', ')})`)
for (const n of [...NOT_YET, ...NO_CITY_YET, 'Anauroch', 'Vilhon Reach', 'Hordelands', 'Thindol']) {
  check(!names('region', START).includes(n) && !names('city', START).includes(n) && placeNotThere(n, START) === n, `${n} is not there yet`)
}

group('As the years pass')
check(names('city', 1501).length === 10 && [...NO_CITY_YET, 'Calimport', 'Menzoberranzan', 'Mithral Hall'].every(n => names('city', 1501).includes(n)), 'all ten cities under their later names in 1501')
check(names('region', 1501).length === 46 && [...NOT_YET, 'Anauroch', 'Vilhon Reach', 'Hordelands', 'Thindol', 'Cormanthor'].every(n => names('region', 1501).includes(n)), 'all 46 regions under their later names in 1501')
check(/Myth Drannor/.test(placeNamed('Cormanthor', 1501).description) && !/Myth Drannor/.test(placeNamed('Cormanthor', START).description), 'Myth Drannor is spoken of only once it bears the name')
const at = (id, year) => { const p = [...REALMS_REGIONS, ...REALMS_CITIES].find(x => x.id === id); return [...placesIn('region', year), ...placesIn('city', year)].find(x => x.id === p.id)?.name ?? null }
for (const [id, year, name] of [
  ['anauroch', -340, 'Netheril'], ['anauroch', -339, null], ['anauroch', 9, null], ['anauroch', 10, 'Anauroch'],
  ['luskan', -2104, null], ['luskan', -2103, 'Illusk'], ['luskan', 1301, 'Illusk'], ['luskan', 1302, 'Luskan'],
  ['waterdeep', 881, null], ['waterdeep', 882, "Nimoar's Hold"], ['waterdeep', 1031, "Nimoar's Hold"], ['waterdeep', 1032, 'Waterdeep'],
  ['vilhon-reach', -256, 'Jhaamdath'], ['vilhon-reach', -255, 'Vilhon Reach'], ['hordelands', -151, 'Raumathar'], ['hordelands', -150, 'Hordelands'],
  ['dragon-coast', -350, null], ['dragon-coast', -349, 'Dragon Coast'], ['silver-marches', 1370, null], ['silver-marches', 1371, 'Silver Marches'],
]) check(at(id, year) === name, `${id} in ${year} is ${name} (got ${at(id, year)})`)

group('The data holds together')
const all = [...REALMS_REGIONS, ...REALMS_CITIES]
check(new Set(all.map(p => p.id)).size === 56, 'every place has its own identity')
const owner = new Map()
for (const p of all) {
  p.spans.forEach((s, i) => {
    const next = p.spans[i + 1]
    check(s.from == null ? i === 0 : Number.isInteger(s.from), `${p.id}: only a first span may have no known beginning`)
    check(s.to == null ? !next : Number.isInteger(s.to) && (s.from == null || s.from < s.to) && (!next || next.from >= s.to), `${p.id}: spans are in order and never overlap`)
    check(!owner.has(s.name) || owner.get(s.name) === p.id, `${s.name} belongs to one place`)
    owner.set(s.name, p.id)
    check(!/\bDR\b|\bera\b|\beras\b|\bages?\b|\byears?\b|\bcentur|\bcampaign\b|\bplayer\b|\d/i.test(s.description), `${p.id}: no years and no talk of eras (${s.description})`)
  })
}
// No description speaks of a place that is still to come. (Ruins may name what
// fell. The Moonsea is also a lake, older than the towns around it.)
const begun = (name, year) => all.some(p => p.spans.some(x => x.name === name && (x.from == null || x.from <= year)))
const boundaries = [...new Set([START, 1501, ...all.flatMap(p => p.spans.map(x => x.from))])].filter(y => y != null && y >= START)
for (const year of boundaries) for (const kind of ['region', 'city']) for (const p of placesIn(kind, year)) {
  const named = placeNotThere(p.description, year)
  check(!named || (year !== START && (named === 'Moonsea' || begun(named, year))), `${p.name} in ${year} speaks of ${named}`)
}

group('Answers in the player’s own words')
for (const [said, year, found] of [
  ['Waterdeep', START, 'Waterdeep'], ['the docks of Waterdeep', START, 'Waterdeep'], ['waterdeep', START, 'Waterdeep'], ['Baldur’s Gate', START, "Baldur's Gate"],
  ['Waterdeep', 1501, ''], ['Illusk', 1501, 'Illusk'], ['Illusk', START, ''], ['the Sword Coast', START, ''],
  ['a great dale under the hills', START, ''], ['A fishing village north of Illusk', START, ''], ['Tamnhold', START, ''], ['', START, ''], [null, START, ''],
]) check(placeNotThere(said, year) === found, `"${said}" in ${year} → "${found}" (got "${placeNotThere(said, year)}")`)
check(placeOnceNamed('Illusk').id === 'luskan' && placeOnceNamed('Luskan').id === 'luskan', 'Illusk and Luskan are one place')

group('The creator’s own rules')
const watch = toClientShape(resolveTheme('city_watch')), hermit = toClientShape(resolveTheme('hermit'))
const now = { year: START, held: null }, later = { year: 1501, held: null }
const realms = { origin_setting: 'Forgotten Realms' }
check(same(themeLocationOptions(watch, realms, now).options.map(o => o.value), names('city', START)), 'City Watch is offered the cities of the time')
check(same(themeLocationOptions(hermit, realms, now).options.map(o => o.value), names('region', START)), 'Hermit is offered the regions of the time')
check(isStaleThemePathChoice(watch, { ...realms, themePathChoice: 'Waterdeep' }, now) && !isStaleThemePathChoice(watch, { ...realms, themePathChoice: 'Waterdeep' }, later), 'a draft’s Waterdeep is cleared at the start and kept later')
check(!isStaleThemePathChoice(watch, { ...realms, themePathChoice: 'Waterdeep' }, { year: START, held: { location: 'Waterdeep' } }), 'what a finished character already has is never cleared')
check(regionsForSetting('Forgotten Realms', START, 'Amn').some(r => r.name === 'Amn') && !regionsForSetting('Forgotten Realms', START, 'my own words').some(r => r.name === 'my own words'), 'and stays on their own list')
const blocked = (region, places, setting = 'Forgotten Realms') => validateStage1({ ...blankStage1State(), origin_setting: setting, origin_region: region, origin_explanation: 'x' }, { originPlaces: places }).blocking
check(blocked('Waterdeep', now).length === 1 && !/\d|\bera\b|year/i.test(blocked('Waterdeep', now)[0]), `a typed Waterdeep is stopped in plain words (${blocked('Waterdeep', now)[0]})`)
check(!blocked('Waterdeep', later).length && !blocked('a village by the sea', now).length && !blocked('Waterdeep', now, 'My World').length, 'a home that is there, one of the player’s own, and one from another world all pass')
check(!blocked('Waterdeep', { year: START, held: { region: 'Waterdeep' } }).length && !blocked('Waterdeep', null).length, 'so does the one a finished character has, and nothing is judged before the year is known')

// ── The server ───────────────────────────────────────────────────────────
await initDatabase()
const app = express()
app.use(express.json())
app.use((req, _res, next) => { req.user = { id: Number(req.headers['x-user']) || null }; next() })
app.use('/api/character', (await import('../server/routes/character.js')).default)
const server = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)) })
const call = async (method, path, body, user) => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/character${path}`, { method, headers: { 'Content-Type': 'application/json', ...(user ? { 'x-user': String(user) } : {}) }, body: body && JSON.stringify(body) })
  return { status: res.status, json: await res.json().catch(() => null) }
}
const feat = await dbGet("SELECT id FROM ancestry_feats WHERE list_id = 'dwarf' AND tier = 1 AND feat_name = 'Stout-Hearted'")
const BASE = { str: 12, dex: 10, con: 13, int: 8, wis: 15, cha: 14 }
function cleric(themeId, extra = {}) {
  const theme = resolveTheme(themeId)
  const scores = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v + (theme.ability_score_increase[k] || 0)]))
  const sigs = [theme.signature_skill_1, theme.signature_skill_2]
  const J = JSON.stringify
  return {
    creator: 'creator-next', name: 'Era Tester', first_name: 'Era', gender: 'Female', race: 'dwarf', class: 'cleric',
    origin_setting: 'Forgotten Realms', origin_region: 'Sword Coast', theme_id: themeId, origin_feat: theme.origin_feat,
    generation_method: 'point_buy', base_scores: BASE, ability_scores: J(scores),
    skills: J([...sigs, ['History', 'Insight', 'Medicine', 'Persuasion', 'Religion'].find(s => !sigs.includes(s))]),
    languages: J(['Common', 'Dwarvish']), prepared_spells: J(['bless', 'cure wounds', 'guiding bolt', 'shield of faith']),
    known_cantrips: J(['Guidance', 'Sacred Flame', 'Thaumaturgy']), ancestry_feat_id: feat.id,
    alignment: 'Lawful Good', faith: 'Moradin', lifestyle: 'Modest', age: '58', height: `4'3"`, weight: '180 lb',
    eye_color: 'Brown', hair_color: 'Black', skin_color: 'Tan', physical_build: 'Sturdy',
    gear_choice: 'packages', package_id: 'A', package_picks: J({ holy: { alternative: 0 } }), ...extra,
  }
}
const make = async (body, campaignId = null) => {
  const made = await call('POST', '', { ...body, ...(campaignId ? { campaign_id: campaignId } : {}) })
  assert(made.status === 201, `draft: ${made.json?.error}`)
  return { id: made.json.id, commit: (more = {}) => call('POST', `/${made.json.id}/commit`, { ...body, ...more }) }
}
const stored = async (id) => ({
  ...(await dbGet('SELECT origin_region, origin_region_place_id, creation_phase FROM characters WHERE id = ?', [id])),
  ...(await dbGet('SELECT path_choice, path_place_id FROM character_themes WHERE character_id = ?', [id])),
})
const campaignIn = async (year, clock, state) => {
  const { lastInsertRowid } = await dbRun('INSERT INTO campaigns (name, status, year, build_state) VALUES (?, ?, ?, ?)', [`TEST_era_${year}_${clock}`, 'active', year, state])
  if (clock != null) await dbRun('INSERT INTO world_clock (campaign_id, current_day, current_day_of_year, current_year, current_hour) VALUES (?, 1, 1, ?, 8)', [lastInsertRowid, clock])
  return Number(lastInsertRowid)
}

group('The campaign’s year')
const modern = await campaignIn(1501, 1501, 'ready')
check(await campaignYear(null) === START && await campaignYear(999999) === START, 'no campaign yet: the year a new one opens in')
check(await campaignYear(modern) === 1501, 'a built campaign: its own clock')
check(await campaignYear(await campaignIn(-360, 12, 'ready')) === 12, 'years of play count')
check(await campaignYear(await campaignIn(-360, 1492, 'failed')) === START, 'a campaign that never got built is still where it was to open')
check(await campaignYear(await campaignIn(null, 1492, null)) === START, 'a campaign with no recorded year opens where a new one does')
const before = await dbGet('SELECT COUNT(*) AS n FROM world_clock')
await campaignYear(await campaignIn(-360, null, 'building'))
check((await dbGet('SELECT COUNT(*) AS n FROM world_clock')).n === before.n, 'asking starts no clock')
const owned = { id: Number((await dbRun("INSERT INTO users (username, password_hash) VALUES ('TEST_era', 'x')")).lastInsertRowid) }
check((await call('GET', '/origin-places', undefined, null)).json?.year === START, 'the creator is told the year')
await dbRun('UPDATE campaigns SET user_id = ? WHERE id = ?', [owned.id, modern])
check((await originPlacesFor({ userId: owned.id })).year === 1501 && (await call('GET', '/origin-places', undefined, owned.id)).json?.year === 1501, 'a new character is for the campaign their first save joins')
await dbRun('UPDATE campaigns SET user_id = NULL WHERE id = ?', [modern])

group('Create character, when play starts')
{
  const urchin = await make(cleric('urchin'))
  for (const [more, field] of [
    [{ theme_path_choice: 'Waterdeep' }, 'themePathChoice'], [{ theme_path_choice: 'Luskan' }, 'themePathChoice'],
    [{ theme_path_choice: 'Illusk', origin_region: 'Amn' }, 'originRegion'], [{ theme_path_choice: 'Illusk', origin_region: 'the docks of Waterdeep' }, 'originRegion'],
    [{ theme_path_choice: 'Illusk', origin_region: 'Anauroch' }, 'originRegion'],
  ]) {
    const r = await urchin.commit(more)
    check(r.status === 400 && r.json.error.includes(`${field}: No one has heard of`) && !/\d|\bera\b|year/i.test(r.json.error), `${JSON.stringify(more)} is refused in plain words (${r.status}: ${r.json?.error})`)
  }
  check((await stored(urchin.id)).creation_phase === 'creating', 'and nothing is saved')
  const done = await urchin.commit({ theme_path_choice: 'Illusk', origin_region: 'Netheril' })
  const row = await stored(urchin.id)
  check(done.status === 200, `an Illusk urchin of Netheril is created (${done.status}: ${done.json?.error})`)
  check(row.path_choice === 'Illusk' && row.path_place_id === 'luskan' && row.origin_region === 'Netheril' && row.origin_region_place_id === 'anauroch', `the name of the time and the lasting identity are both kept (${JSON.stringify(row)})`)

  const own = await make(cleric('hermit'))
  const ownDone = await own.commit({ theme_path_choice: 'High Forest', origin_region: 'A fishing village north of Illusk', origin_explanation: 'My mother mended nets there.' })
  const ownRow = await stored(own.id)
  check(ownDone.status === 200 && ownRow.origin_region === 'A fishing village north of Illusk' && ownRow.origin_region_place_id === null && ownRow.path_place_id === 'high-forest', `the player’s own words are kept whole (${ownDone.status}: ${ownDone.json?.error} ${JSON.stringify(ownRow)})`)

  const far = await make(cleric('city_watch', { origin_setting: 'Eberron', origin_region: 'Breland', origin_explanation: 'Through a gate.' }))
  const farDone = await far.commit({ theme_path_choice: 'Breland' })
  check(farDone.status === 200 && (await stored(far.id)).path_place_id === null, `another world keeps its own places (${farDone.status}: ${farDone.json?.error})`)

  // The years pass: Illusk is Luskan now. The character is still from there.
  await dbRun('UPDATE characters SET campaign_id = ? WHERE id = ?', [modern, urchin.id])
  const held = (await call('GET', `/origin-places?character_id=${urchin.id}`)).json
  check(held.year === 1501 && held.held?.region === 'Netheril' && held.held?.location === 'Illusk', `the creator is told what they already have (${JSON.stringify(held)})`)
  const edited = await urchin.commit({ theme_path_choice: 'Illusk', origin_region: 'Netheril', hair_color: 'Grey' })
  const after = await stored(urchin.id)
  check(edited.status === 200 && after.path_place_id === 'luskan' && after.origin_region_place_id === 'anauroch', `an edit that leaves their home alone saves, and the identity stays (${edited.status}: ${edited.json?.error})`)
  check((await urchin.commit({ theme_path_choice: 'Illusk', origin_region: "Nimoar's Hold" })).status === 400, 'but a new answer is judged by the year')

  const old = await dbRun("UPDATE characters SET origin_region = 'Cormyr', origin_region_place_id = NULL WHERE id = ?", [own.id])
  check(old && (await call('GET', `/${own.id}`)).status === 200 && (await call('GET', `/origin-places?character_id=${own.id}`)).json.held.region === 'Cormyr', 'a character made before this still loads')
  await call('PUT', `/${own.id}`, { origin_region: 'Chult' })
  check((await stored(own.id)).origin_region_place_id === 'chult', 'a save that changes the home changes the identity with it')
}

group('Create character, long after')
{
  const urchin = await make(cleric('urchin', { origin_region: 'Amn' }), modern)
  const early = await urchin.commit({ theme_path_choice: 'Illusk' })
  check(early.status === 400 && /called Illusk\./.test(early.json.error), `nobody is from Illusk any more (${early.status}: ${early.json?.error})`)
  const done = await urchin.commit({ theme_path_choice: 'Luskan' })
  const row = await stored(urchin.id)
  check(done.status === 200 && row.path_choice === 'Luskan' && row.path_place_id === 'luskan' && row.origin_region_place_id === 'amn', `a Luskan urchin of Amn is created (${done.status}: ${done.json?.error})`)
}
server.close()

// ── The page ─────────────────────────────────────────────────────────────
group('The creator on screen')
for (const [year, answer] of [[START, null], [1501, { year: 1501, held: null }]]) {
  const page = await mountClient('components/creator-next/CreatorNextShell.jsx', { onExit() {} }, ({ path }) => {
    if (path.startsWith('/api/character/origin-places')) return answer || { status: 500, body: {} }
    return { status: 404, body: {} }
  })
  await page.until(() => page.sent('GET', 'origin-places').length)
  await page.click('Forgotten Realms')
  const select = await page.until(() => [...page.document.querySelectorAll('select')].find(s => /Choose a region/.test(s.textContent)))
  const offered = () => [...select.options].map(o => o.value).filter(v => v && v !== '__other__')
  check(await page.until(() => same(offered(), names('region', year))), `the region list is the one for ${year}${answer ? '' : ', even when the server cannot say'} (${offered().length})`)
  page.type(select, 'Sword Coast')
  check(await page.sees(placeNamed('Sword Coast', year).description), 'with what is true of it then')
  if (!answer) {
    page.type(select, '__other__')
    const input = await page.until(() => page.document.querySelector('input[placeholder*="fishing village"]'))
    page.type(input, 'Waterdeep')
    check(await page.sees('No one has heard of a place called Waterdeep'), 'a typed Waterdeep is answered at once')
    check(input.value === 'Waterdeep', 'and the player’s words stay in the box')
  }
  check(!/Baldur/.test(page.document.body.innerHTML) || year !== START, 'no place that is not there is given as an example')
  page.close()
}
for (const [places, expected] of [[now, names('city', START)], [later, names('city', 1501)], [{ year: START, held: { location: 'Waterdeep' } }, [...names('city', START), 'Waterdeep']]]) {
  const page = await mountClient('components/creator-next/ThemePathChoices.jsx', { theme: watch, state: { ...realms, themePathChoice: 'Mithral Hall' }, set() {}, originPlaces: places }, () => ({}))
  await page.sees('Home City')
  const tiles = [...page.document.querySelectorAll('[data-value]')].map(b => b.dataset.value)
  check(same(tiles, expected), `home cities on screen: ${tiles.join(', ')}`)
  page.close()
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
await db.close?.()
process.exit(failed ? 1 : 0)

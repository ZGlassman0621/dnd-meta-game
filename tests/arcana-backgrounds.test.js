// tests/arcana-backgrounds.test.js — the ten Arcana Unleashed pasts as themes: offered only in
// years when their teachers exist, with their tool, kit, feat picks and the familiar's name
// (arcana-backgrounds, Zach 2026-12-27).
import assert from 'node:assert'
import express from 'express'
import db, { initDatabase, dbGet, dbRun } from '../server/database.js'
import { ORGANIZATIONS, nobodyTaught, organizationThere, themeThere, themesIn } from '../client/src/data/realmsOrganizations.js'
import { NAME_MAX, gearWords, keptPicks, themeAsks, themeGear, themePickProblems, themeTool } from '../client/src/data/themePicks.js'
import { asksForPicks } from '../client/src/data/featMagic.js'
import { THEME_PERSONALITY_PROMPTS } from '../client/src/data/themePersonalityPrompts.js'
import { THEME_IDEALS_PROMPTS } from '../client/src/data/themeIdealsPrompts.js'
import { THEME_BONDS_PROMPTS } from '../client/src/data/themeBondsPrompts.js'
import { THEME_FLAWS_PROMPTS } from '../client/src/data/themeFlawsPrompts.js'
import { THEME_BACKSTORY_MOMENTS } from '../client/src/data/themeBackstoryMoments.js'
import feats from '../client/src/data/feats.json' with { type: 'json' }
import { chapterEntry } from '../server/data/priceBasis.js'
import { getFeatEffect } from '../server/data/featRegistry.js'
import { ARCANA_THEMES } from '../server/data/arcanaThemes.js'
import { listThemes, resolveTheme, themeChoiceLines, toClientShape } from '../server/services/themeService.js'
import { mountClient } from './helpers/clientHarness.js'

let passed = 0, failed = 0
const check = (ok, what) => { if (ok) passed++; else { failed++; console.log(`  ✗ ${what}`) } }
const group = (name) => console.log(`\n== ${name} ==`)
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
const J = JSON.stringify
const START = -360, LATE = 1501
const TEN = ARCANA_THEMES.map(t => t.name)
const AT_START = ['Covenant of the Grave Recruit', 'Cosmic Dawn Experiment', 'Horizon Weaver Initiate', 'Familiar Trainer']
const offered = (year, held) => themesIn(listThemes(), year, held).map(t => t.name).filter(n => TEN.includes(n))

group('Who is offered, and when')
check(TEN.length === 10 && listThemes().length === 31, 'ten themes join the twenty-one')
check(same(offered(START), AT_START), `when play starts: ${offered(START).join(', ')}`)
check(same(offered(LATE), TEN), `long after: all ten (${offered(LATE).length})`)
check(themesIn(listThemes(), START).length === 21 + 4 && themesIn(listThemes(), LATE).length === 31, 'the twenty-one others are always offered')
const FOUNDED = {
  'Covenant of the Grave Recruit': -2400, 'Cosmic Dawn Experiment': -1200, 'Horizon Weaver Initiate': -800, 'Ward of the Sheltering Hands': 820,
  'Agent of the Ninth Quill': 940, 'Crucible Storm Chaser': 1150, 'Bejeweled Conclave Spy': 1320, 'Seer Apprentice': 1445, 'Phantasmic Circus Trouper': 1455,
}
for (const [name, year] of Object.entries(FOUNDED)) {
  check(!offered(year - 1).includes(name) && offered(year).includes(name), `${name} begins in ${year}, not a year before`)
}
check(ORGANIZATIONS.length === 9 && !resolveTheme('familiar_trainer').organization && offered(-30000).join() === 'Familiar Trainer', 'nine have teachers; Familiar Trainer has none and is open in every year')
check(offered(START, 'seer_apprentice').includes('Seer Apprentice'), 'the one a finished character has stays theirs')
check(offered(null).join() === 'Familiar Trainer' && !organizationThere('nobody', LATE), 'nothing with teachers is offered before the year is known, or for teachers nobody listed')

group('What each one is')
const BOOK = {
  ninth_quill_agent: ['dex int cha', 'arcane_infiltrator', 'Arcana, Sleight of Hand', "Thieves' Tools", 17],
  bejeweled_conclave_spy: ['dex wis cha', 'arcane_eloquence', 'Deception, Perception', 'Disguise Kit', 5],
  cosmic_dawn_experiment: ['str dex con', 'transmuted_anatomy', 'Athletics, Survival', null, 30],
  covenant_grave_recruit: ['str int wis', 'arcane_undertaker', 'History, Medicine', 'Herbalism Kit', 16],
  crucible_storm_chaser: ['str con int', 'arcane_overload', 'Athletics, Nature', "Glassblower's Tools", 15],
  familiar_trainer: ['con int wis', 'familiar_friend', 'Animal Handling, Arcana', null, 44],
  horizon_weaver_initiate: ['dex con wis', 'portal_jumper', 'Acrobatics, Survival', "Weaver's Tools", 18],
  phantasmic_circus_trouper: ['dex con cha', 'arcane_artist', 'Deception, Performance', 'Disguise Kit', 12],
  seer_apprentice: ['int wis cha', 'arcane_omens', 'History, Insight', "Navigator's Tools", 11],
  sheltering_hands_ward: ['con wis cha', 'arcane_safeguard', 'Insight, Medicine', "Cook's Utensils", 40],
}
check(same(Object.keys(BOOK), ARCANA_THEMES.map(t => t.id)), 'the ten of the book')
for (const t of ARCANA_THEMES) {
  const [abilities, feat, skills, tool, gold] = BOOK[t.id]
  const asi = t.ability_score_increase
  check(Object.keys(asi).every(k => abilities.split(' ').includes(k)) && same(Object.values(asi), [1, 2]), `${t.id}: +2 and +1, both among the book’s three (${J(asi)})`)
  const f = getFeatEffect(t.origin_feat)
  check(t.origin_feat === feat && f?.key === feat && f.category === 'origin' && feats[feat]?.category === 'Origin' && feats[feat].benefits.length > 0, `${t.id}: its feat is ${feat}, an origin feat both catalogs know`)
  check(`${t.signature_skill_1}, ${t.signature_skill_2}` === skills, `${t.id}: ${skills}`)
  check((t.tool_proficiency || null) === tool && (tool || t.creation_picks.some(a => a.key === 'tool')), `${t.id}: ${tool || 'a tool of their choice'}`)
  check(t.starting_kit.gold === gold && t.starting_coin === 50 && t.abilities.length === 0 && t.source === 'Arcana Unleashed (2026)', `${t.id}: ${gold} GP with the kit, 50 GP without, and no made-up abilities`)
  for (const pick of [{}, { tool: "Smith's Tools" }, { tool: 'Dice Set', gaming_set: 'Playing Card Set' }]) {
    if (themePickProblems(t, { familiar_name: 'Pip', ...pick, gear: 'kit' }).some(p => p.why === 'unknown')) continue
    for (const i of themeGear(t, { ...pick, gear: 'kit' }).items) check(chapterEntry(i.name) && i.quantity > 0, `${t.id}: ${i.name} is a thing the shops know`)
  }
  const said = J([t.name, t.identity, t.description, t.creation_picks, THEME_PERSONALITY_PROMPTS[t.id], THEME_IDEALS_PROMPTS[t.id], THEME_BONDS_PROMPTS[t.id], THEME_FLAWS_PROMPTS[t.id], THEME_BACKSTORY_MOMENTS[t.id]])
  check(!/\bDR\b|\beras?\b|\bcampaign\b|\bplayer\b|\bfaction|\bmember|\borigin\b|\bcentur|\d{3,}/i.test(said), `${t.id}: no years, no talk of the game, no membership (${said.match(/\bDR\b|\beras?\b|\bcampaign\b|\bplayer\b|\bfaction|\bmember|\borigin\b|\bcentur|\d{3,}/i)?.[0]})`)
  check(THEME_PERSONALITY_PROMPTS[t.id]?.length === 9 && THEME_BACKSTORY_MOMENTS[t.id]?.length === 8 && [THEME_IDEALS_PROMPTS, THEME_BONDS_PROMPTS, THEME_FLAWS_PROMPTS].every(x => x[t.id]?.length >= 4), `${t.id}: story starters like every other theme`)
  check(!t.organization || (themeThere(t, LATE) && !/\d/.test(nobodyTaught(t))), `${t.id}: its teachers are on the list`)
}

group('What they ask, and what it gives')
const trainer = resolveTheme('familiar_trainer'), dawn = resolveTheme('cosmic_dawn_experiment'), circus = resolveTheme('phantasmic_circus_trouper')
check(themeAsks(trainer).map(a => a.key).join() === 'familiar_name,tool,gear', 'Familiar Trainer: the familiar’s name, the game, the kit')
check(themeAsks(trainer, {}, { forgoFeat: true }).every(a => a.key !== 'familiar_name'), 'no familiar to name when the feat was traded away')
check(themeAsks(circus, { gear: 'kit' }).some(a => a.key === 'gaming_set') && !themeAsks(circus, { gear: 'coin' }).some(a => a.key === 'gaming_set'), 'a gaming set is asked for only with the kit')
check(themeAsks(circus, { gear: 'kit' }, { finished: true }).length === 0, 'a finished character is asked nothing about starting things')
check(themePickProblems(trainer, { familiar_name: '  ', tool: 'Lute', gear: 'kit' }).map(p => `${p.key} ${p.why}`).join() === 'familiar_name missing,tool unknown' && themePickProblems(trainer, { familiar_name: 'x'.repeat(NAME_MAX + 1), tool: 'Dice Set', gear: 'coin' })[0]?.why === 'long', 'an empty name, a game that is not one, and a name too long are all caught')
check(themeTool(dawn, { tool: "Smith's Tools" }) === "Smith's Tools" && themeTool(dawn, { tool: 'Dice Set' }) === null && themeTool(resolveTheme('soldier'), {}) === null, 'the tool is the one picked, and only from the list')
check(gearWords(themeGear(trainer, { gear: 'kit', tool: 'Dice Set' }).items).startsWith('Quarterstaff, Dice, Bedroll'), 'the kit holds the game they play')
check(themeGear(trainer, {}) === null && J(themeGear(trainer, { gear: 'coin' })) === J({ items: [], gold: 50 }), 'nothing until it is chosen; 50 GP for coin')
check(J(keptPicks(circus, { gear: 'coin', gaming_set: 'Dice Set', stray: 'x' })) === J({ gear: 'coin' }), 'an answer no longer asked for is not kept')
check(themeChoiceLines('familiar_trainer', null, J({ familiar_name: 'Pip', tool: 'Dice Set', gear: 'kit' })).map(l => `${l.label}: ${l.value}`).join('; ') === 'Familiar: Pip; Game: Dice Set', 'the sheet and the DM are told the name and the game, not the shopping')
check(['organization', 'tool_proficiency', 'creation_picks', 'starting_kit', 'starting_coin'].every(k => k in toClientShape(trainer)) && !/2400|1455/.test(J(listThemes().map(toClientShape))), 'the creator is sent all of it, and no founding year')

// ── The server ───────────────────────────────────────────────────────────
await initDatabase()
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
const call = (method, path, body) => api(method, `/api/character${path}`, body)
const campaignIn = async (year) => {
  const { lastInsertRowid } = await dbRun("INSERT INTO campaigns (name, status, year, build_state) VALUES (?, 'archived', ?, 'ready')", [`TEST_arcana_${year}`, year])
  await dbRun('INSERT INTO world_clock (campaign_id, current_day, current_day_of_year, current_year, current_hour) VALUES (?, 1, 1, ?, 8)', [lastInsertRowid, year])
  return Number(lastInsertRowid)
}
const early = await campaignIn(START), late = await campaignIn(LATE)
const ancestry = await dbGet("SELECT id FROM ancestry_feats WHERE list_id = 'dwarf' AND tier = 1 AND feat_name = 'Stout-Hearted'")
const BASE = { str: 12, dex: 10, con: 13, int: 8, wis: 15, cha: 14 }
const GIVES = { arcane_artist: 'Minor Illusion', arcane_eloquence: 'Vicious Mockery', arcane_infiltrator: 'Friends', arcane_omens: 'Guidance', arcane_overload: 'Fire Bolt', arcane_safeguard: 'Resistance', arcane_undertaker: 'Chill Touch' }
const featPicks = (key) => (key === 'portal_jumper' ? { damage_type: 'radiant' } : key === 'transmuted_anatomy' ? null : { spellcasting_ability: 'wis', ...(key === 'arcane_undertaker' ? { cantrip: 'Chill Touch' } : {}) })
const answersFor = (theme) => Object.fromEntries(theme.creation_picks.map(a => [a.key, a.name ? 'Pip' : a.options[0].value]))
function cleric(themeId, extra = {}) {
  const theme = resolveTheme(themeId), sigs = [theme.signature_skill_1, theme.signature_skill_2]
  const picks = theme.creation_picks ? answersFor(theme) : null
  const own = ['Spare the Dying', 'Sacred Flame', 'Thaumaturgy']
  return {
    creator: 'creator-next', name: 'Arcana Tester', first_name: 'Arcana', gender: 'Female', race: 'dwarf', class: 'cleric',
    origin_setting: 'Forgotten Realms', origin_region: 'Sword Coast', theme_id: themeId, origin_feat: theme.origin_feat, origin_feat_choices: featPicks(theme.origin_feat),
    ...(picks ? { theme_path_data: J(picks) } : {}),
    generation_method: 'point_buy', base_scores: BASE, ability_scores: J(Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v + (theme.ability_score_increase[k] || 0)]))),
    skills: J([...sigs, ...['Persuasion', 'Religion', 'History', 'Insight', 'Medicine'].filter(s => !sigs.includes(s)).slice(0, 2)]),
    tool_proficiencies: J([themeTool(theme, picks || {})].filter(Boolean)),
    languages: J(['Common', 'Dwarvish']), prepared_spells: J(['bless', 'cure wounds', 'guiding bolt', 'shield of faith']),
    known_cantrips: J([...own, GIVES[theme.origin_feat]].filter(Boolean)), ancestry_feat_id: ancestry.id,
    alignment: 'Lawful Good', faith: 'Moradin', lifestyle: 'Modest', age: '58', height: `4'3"`, weight: '180 lb',
    eye_color: 'Brown', hair_color: 'Black', skin_color: 'Tan', physical_build: 'Sturdy',
    gear_choice: 'packages', package_id: 'A', package_picks: J({ holy: { alternative: 0 } }), ...extra,
  }
}
const make = async (body, campaignId) => {
  const made = await call('POST', '', { ...body, campaign_id: campaignId })
  assert(made.status === 201, `draft: ${made.json?.error}`)
  return { id: made.json.id, commit: (more = {}) => call('POST', `/${made.json.id}/commit`, { ...body, ...more }) }
}
const pack = (row) => Object.fromEntries(JSON.parse(row.inventory).map(i => [i.name, i.quantity]))

group('Create character with each of them')
let plain = null
{
  const soldier = await make(cleric('acolyte', { theme_id: 'hermit', theme_path_choice: 'Sword Coast', origin_feat: 'healer', origin_feat_choices: null, skills: J(['Medicine', 'Religion', 'History', 'Persuasion']), ability_scores: J({ ...BASE, wis: 17, con: 14 }) }), early)
  const done = await soldier.commit()
  check(done.status === 200, `a cleric with an older theme, to compare (${done.json?.error})`)
  plain = done.json
}
for (const t of ARCANA_THEMES) {
  const there = AT_START.includes(t.name)
  if (!there) {
    const no = await call('POST', '', { ...cleric(t.id), campaign_id: early })
    check(no.status === 400 && no.json.error === `themeId: ${nobodyTaught(t)}` && !/\d|\bera\b|\byear/i.test(no.json.error), `${t.name} is refused when play starts, in plain words (${no.status}: ${no.json?.error})`)
  }
  const pc = await make(cleric(t.id), there ? early : late)
  const done = await pc.commit()
  check(done.status === 200, `${t.name} is created (${done.status}: ${done.json?.error})`)
  if (done.status !== 200) continue
  const had = pack(plain), has = pack(done.json), gear = themeGear(t, answersFor(t))
  check(gear.items.every(i => has[i.name] === (had[i.name] || 0) + i.quantity), `${t.name}: the kit is in the pack beside the cleric’s own (${J(has)})`)
  check(done.json.gold_gp === plain.gold_gp + t.starting_kit.gold, `${t.name}: and its coin (${done.json.gold_gp})`)
  const held = await dbGet("SELECT feat_key FROM character_origin_feats WHERE character_id = ? AND slot = 'theme'", [pc.id])
  check(held?.feat_key === t.origin_feat, `${t.name}: the feat is theirs`)
}

group('What the server will not take')
{
  const pc = await make(cleric('familiar_trainer'), early)
  const picks = answersFor(trainer)
  for (const [more, words] of [
    [{ theme_path_data: J({ ...picks, familiar_name: '' }) }, 'themePicks: Familiar Trainer still needs an answer to "Your familiar’s name"'],
    [{ theme_path_data: J({ ...picks, familiar_name: 'x'.repeat(61) }) }, 'is too long'],
    [{ theme_path_data: J({ ...picks, gear: 'everything' }) }, 'not one of the answers'],
    [{ tool_proficiencies: J([]) }, 'must include the tool Familiar Trainer teaches, Dice Set'],
    [{ origin_feat_choices: null }, 'originFeatChoices'],
    [{ theme_id: 'seer_apprentice', origin_feat: 'arcane_omens' }, 'themeId: No one has heard of the Seers of Sea and Sky'],
  ]) {
    const r = await pc.commit(more)
    check(r.status === 400 && r.json.error.includes(words), `${words} (${r.status}: ${r.json?.error})`)
  }
  check((await dbGet('SELECT creation_phase FROM characters WHERE id = ?', [pc.id])).creation_phase === 'creating', 'and nothing is saved')
  const put = await call('PUT', `/${pc.id}`, { theme_id: 'ninth_quill_agent' })
  check(put.status === 400 && (await dbGet('SELECT theme_id FROM character_themes WHERE character_id = ?', [pc.id])).theme_id === 'familiar_trainer', `an ordinary save cannot slip one past either (${put.status}: ${put.json?.error})`)
}

group('Coin, saving again, and the years after')
{
  const pc = await make(cleric('phantasmic_circus_trouper'), late)
  const first = (await pc.commit({ creation_phase: 'creating' })).json
  await dbRun("UPDATE characters SET creation_phase = 'creating' WHERE id = ?", [pc.id])
  const again = (await pc.commit()).json
  check(J(pack(again)) === J(pack(first)) && again.gold_gp === first.gold_gp && pack(again).Dice === 1, `created twice over, the kit is there once (${J(pack(again))}, ${again.gold_gp})`)
  await dbRun("UPDATE characters SET creation_phase = 'creating' WHERE id = ?", [pc.id])
  const coin = (await pc.commit({ gear_choice: 'gold', package_id: null, package_picks: null, theme_path_data: J({ gear: 'coin', gaming_set: 'Dice Set' }) })).json
  const plainGold = (await call('GET', `/${pc.id}`)).json.gold_gp
  check(!pack(coin).Costume && coin.gold_gp === plainGold && coin.gold_gp > 50, `coin for both: no costume, and 50 GP on top (${coin.gold_gp})`)
  check((await dbGet('SELECT path_data FROM character_themes WHERE character_id = ?', [pc.id])).path_data === J({ gear: 'coin' }), 'the answer no longer asked for is gone')

  // A finished character is moved to a campaign in the past: the theme is still theirs.
  await dbRun('UPDATE characters SET campaign_id = ?, inventory = ?, gold_gp = 7 WHERE id = ?', [early, J([{ name: 'Keepsake', quantity: 1 }]), pc.id])
  check((await call('GET', `/origin-places?character_id=${pc.id}`)).json.held?.theme === 'phantasmic_circus_trouper', 'the creator is told which theme they already have')
  const edit = { ...cleric('phantasmic_circus_trouper'), hair_color: 'Red' }
  for (const k of ['gear_choice', 'package_id', 'package_picks']) delete edit[k]
  const edited = await call('POST', `/${pc.id}/commit`, edit)
  check(edited.status === 200 && edited.json.gold_gp === 7 && J(pack(edited.json)) === J({ Keepsake: 1 }), `an edit keeps the theme and leaves their things alone (${edited.status}: ${edited.json?.error})`)
  check((await call('PUT', `/${pc.id}`, { theme_id: 'seer_apprentice' })).status === 400, 'but it cannot be changed for another that is not there')
  check((await call('PUT', `/${pc.id}`, { theme_id: 'phantasmic_circus_trouper', hair_color: 'Grey' })).status === 200, 'and saving it as it is still works')
}

group('The familiar has its name')
{
  const pc = await make(cleric('familiar_trainer'), early)
  await pc.commit()
  const { getCharacterProgression } = await import('../server/services/progressionService.js')
  const { formatProgression } = await import('../server/services/dmPromptBuilder.js')
  const told = formatProgression(await getCharacterProgression(pc.id))
  check(told.includes('Familiar: Pip') && told.includes('Game: Dice Set') && !/GP|tools of that life/.test(told.split('Identity:')[0]) && /lifelong friend/.test(told), `the DM is told of Pip (${told.slice(0, 300)})`)
  const { lastInsertRowid } = await dbRun("INSERT INTO dm_sessions (character_id, status, messages, session_config) VALUES (?, 'active', '[]', '{}')", [pc.id])
  const ctx = { sessionId: Number(lastInsertRowid), characterId: pc.id }
  const { processResponseMarkers } = await import('../server/services/markerPipeline.js')
  await import('../server/services/summonService.js')
  const { listActiveFriendlyActors } = await import('../server/services/entityService.js')
  const summon = (words) => processResponseMarkers(`[SUMMON: Summoner="Player" ${words}Kind="familiar" Creature="Owl"]`, ctx)
  await summon('')
  const one = (await listActiveFriendlyActors(ctx.sessionId)).map(a => a.name)
  check(one.join() === 'Pip', `Pip answers the spell, with no name in the marker (${one})`)
  await dbRun('DELETE FROM combat_allies WHERE session_id = ?', [ctx.sessionId])
  await summon('Name="Whiskers" ')
  const two = (await listActiveFriendlyActors(ctx.sessionId)).map(a => a.name)
  check(two.join() === 'Pip', `and is Pip whatever the DM called it (${two})`)
}

// ── The page ─────────────────────────────────────────────────────────────
group('The creator on screen')
const SHELL = 'components/creator-next/CreatorNextShell.jsx'
const open = (year, saved = [], stored = {}) => mountClient(SHELL, { onExit() {} }, async ({ method, path, body }) => {
  if (path.startsWith('/api/character/origin-places')) return { year, held: null }
  if (method !== 'GET') { saved.push(body); return { status: 201, body: { id: 1 } } }
  const r = await api('GET', path)
  return { status: r.status, body: r.json }
}, { stored })
const tiles = (page) => [...page.document.querySelectorAll('[data-theme].cr-tile')].map(b => b.textContent.trim()).filter(n => TEN.includes(n))
for (const [year, expected] of [[START, AT_START], [LATE, TEN]]) {
  const page = await open(year)
  await page.click('Past')
  check(await page.until(() => same(tiles(page), expected)), `Past in ${year}: ${tiles(page).join(', ')}`)
  check(page.document.querySelectorAll('[data-theme].cr-tile').length === 21 + expected.length, 'beside the other twenty-one')
  page.close()
}
{
  const page = await open(START)
  await page.click('Past')
  await page.click('Familiar Trainer')
  check(await page.sees('Your familiar’s name'), 'Familiar Trainer asks what the familiar is called')
  const box = page.$('#stage3-pick-familiar_name')
  check(box?.maxLength === NAME_MAX, 'in a box of their own words')
  page.type(box, 'Pip')
  check(await page.until(() => page.$('#stage3-pick-familiar_name').value === 'Pip'), 'which keeps what is typed')
  check(!/not listed|listed for this theme yet|Level-1 theme ability|Full theme preview/i.test(page.text()), 'and shows no empty places where other themes have abilities')
  await page.click('Dice Set')
  check(await page.until(() => /Tool ?Dice Set/.test(page.text())), 'the game picked is the tool they know')
  await page.click('The tools of that life')
  const ability = await page.until(() => page.$('#stage3-feat-picks select'))
  check(!!ability, 'the feat’s own choice is asked for here')
  page.type(ability, [...ability.options].find(o => /Wis/i.test(o.textContent)).value)
  await page.click('Gear & Story')
  check(await page.sees('Whichever you take, you also bring Quarterstaff, Dice, Bedroll'), 'Gear & Story counts what comes from their past')
  await page.click('Review')
  check(await page.sees('Your familiar’s name: Pip') && page.text().includes('From your past: Quarterstaff'), 'Review shows the name and the kit')
  check(!/“(Your familiar’s name|The game you play together|What you carried away)”|feat your theme gives/.test(page.text()), 'and asks for none of it again')
  await page.click('Past')
  page.type('#stage3-pick-familiar_name', '')
  await page.click('Review')
  check(await page.sees('Answer: Your familiar’s name.'), 'without a name, Review says so')
  page.close()
}
{
  const page = await open(LATE)
  await page.click('Past')
  await page.click('Covenant of the Grave Recruit')
  check(await page.until(() => page.document.querySelectorAll('#stage3-feat-picks select').length === 2), 'Covenant Recruit picks an ability and a cantrip')
  await page.click('Horizon Weaver Initiate')
  check(await page.until(() => /Necrotic/i.test(page.$('#stage3-feat-picks')?.textContent || '')), 'Horizon Weaver picks a resistance')
  await page.click('Phantasmic Circus Trouper')
  check(await page.sees('The tools of that life') && !page.text().includes('The gaming set in your trunk'), 'the trunk is not asked about yet')
  await page.click('The tools of that life')
  check(await page.sees('The gaming set in your trunk'), 'until the kit is chosen')
  page.close()
}
{
  const { blankStage1State, buildStage1ProgressBody, rehydrateStateFromServerRow } = await import('../client/src/components/creator-next/stage1Persistence.js')
  const state = { ...blankStage1State(), themeId: 'familiar_trainer', themePicks: { familiar_name: 'Pip', tool: '' } }
  check(buildStage1ProgressBody(state).theme_path_data === J({ familiar_name: 'Pip' }), 'a draft saves the name')
  const back = rehydrateStateFromServerRow({}, { theme: { theme_id: 'familiar_trainer', path_data: J({ familiar_name: 'Pip', gear: 'kit' }) } })
  check(J(back.themePicks) === J({ familiar_name: 'Pip', gear: 'kit' }) && !back.themePathData, `and it comes back when the draft is opened (${J(back)})`)
  check(!('theme_path_data' in buildStage1ProgressBody(blankStage1State())) && J(buildStage1ProgressBody(blankStage1State())) === '{}', 'and a blank one still saves nothing')
}
check(ARCANA_THEMES.filter(t => !asksForPicks(t.origin_feat)).map(t => t.id).join() === 'cosmic_dawn_experiment', 'only Transmuted Anatomy asks nothing of its own')

server.close()
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
await db.close?.()
process.exit(failed ? 1 : 0)

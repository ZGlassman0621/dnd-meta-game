import { useEffect, useMemo, useRef, useState } from 'react'
import Tip from './Tooltip.jsx'
import OptionCardList from './OptionCardList.jsx'
import { glossaryFor } from './glossary.js'
import classesData from '../../data/classes.json'
import deitiesData from '../../data/deities.json'
import { deferredNoteFor, isDeferredSpecies, resolveOriginSetting } from './speciesAdapter.js'
import { subclassOriginSuffix } from './subclassOrigin.js'
import { spellDescriptionText, spellFactsLine } from './spellBlurb.js'
import { WARLOCK_INVOCATIONS } from '../../data/warlockInvocations.js'

/**
 * Creator-next Stage 2 — Class & Calling (2026-11-04, overnight build).
 *
 * Zach's rulings applied here:
 * - Non-caster classes DO show a cantrips subsection whenever ANY
 *   cantrip source applies (species innate, L1-subclass grant, or
 *   feat cantrip). The subsection renders for every class when the
 *   resolved list is non-empty — it is never caster-gated.
 * - Granted cantrips NEVER count against cantrips known/prepared.
 *   The class's own L1 cantrip count is shown beside the granted
 *   list with that rule stated, so the two numbers are never mixed.
 * - A choice carries a <Tip> only where the page has no description
 *   of it (tooltip-rewrite; see Tooltip.jsx).
 * - No silent defaults: every picker starts empty. Nothing is
 *   auto-filled: the player makes every pick on this stage.
 *
 * Data sources, and their honest limits:
 * - Class chassis (hit die, saves, L1 cantrip count) from
 *   classes.json, passed in as `classes` or imported here.
 * - Subclasses ONLY from the server subclass registry, passed in
 *   via props (`subclassesByClass` map or `subclasses` array of
 *   registry entries with { name, source, selectionLevel, choices,
 *   class }). The shell fetches /api/subclasses and passes the map;
 *   when unreachable it passes {} — this component then shows the gap
 *   instead of substituting the client classes.json subclass list,
 *   which for artificer still carries unverified Forgewright /
 *   Warsmith and omits Cartographer. Classes with no registry
 *   entry at all (artificer, blood_hunter, warlord) get the
 *   same honest gap note, not a fake picker.
 * - Species cantrips are computed here from `speciesEntry`
 *   (registry client shape: entry/variant innateSpells, level 0
 *   only; `choose` entries are pending choices, never a spell).
 * - Subclass cantrips: registry entries carry grants only in
 *   free-form mechanics.cantrip text (see
 *   server/services/cantripResolutionService.js), so the server
 *   resolution — not this component — is the authority. This
 *   component shows a subclass cantrip only when the registry
 *   entry passed in carries a structured `grantedCantrips` array
 *   (future endpoint shape) or when a cantrip-naming subclass
 *   choice has been picked on this stage. Until the endpoint
 *   serves that field, subclass grants are under-reported here
 *   and the note below the subsection says so.
 * - Feat cantrips arrive via the `featCantrips` prop (caller-
 *   supplied names); no structured feat-cantrip source exists in
 *   the mirror, so none are invented here.
 * - God picker (cleric/paladin): the same state.faith Stage 5
 *   collects, from client/src/data/deities.json (73 entries) —
 *   the Faerûnian pantheon + None, or the origin setting's own
 *   pantheon when deities.json carries one (Exandria, Greyhawk).
 * - Level-1 invocation picker (warlock): the five invocations with no
 *   prerequisite — Armor of Shadows, Eldritch Mind and the three Pacts
 *   (Talisman is 2014-only) — from the catalog copy; stored as
 *   state.pactBoon (the display name), saved as level_one_invocation.
 * - Fighting style: the option list comes from GET
 *   /api/fighting-styles — the registry's 10 styles served verbatim
 *   (server/data/featRegistry.js via listFightingStyleFeats). There
 *   is NO hardcoded copy in this file. Fighter gets a picker at
 *   level 1; paladin/ranger get one at class level 2+ (the level
 *   arrives on the characterLevel/classLevels props from the shell —
 *   the row's level in edit mode, 1 by construction in create mode);
 *   College of Swords gets its own Dueling / Two-Weapon Fighting
 *   picker. Blood hunter names a fighting style with no structured
 *   options — no picker, and no note about it (the picker simply
 *   does not appear).
 * - Class cantrips are PICKED here (2026-11-07 follow-up), from
 *   GET /api/spells?class=X&level=0&subclass=Y — the catalog
 *   cantrips that class can learn at level 1 (the society for a
 *   magus). The picker offers exactly the class count (classes.json
 *   spellcasting.cantripsKnown[0], cross-checked against the
 *   endpoint's cantripsKnown) plus any species pending choices
 *   (a High Elf Descent half-elf, etc. — those picks are the species choice,
 *   not class picks). The stored list (state.knownCantrips) is the
 *   FINAL list — class picks + granted + species-choice picks, as
 *   spell keys — because the commit validator requires the full
 *   final list. Granted cantrips sync into it automatically (see
 *   the granted-sync effect below); the player's own picks are
 *   never touched by that sync. A granted cantrip shows in the
 *   picker checked and grayed out + disabled, never hidden.
 * - Subclass choices render from entry.choices. A subclass takes
 *   effect at its class's subclassLevel in classes.json (1 for
 *   magus/scholar, 3 for every other class — the 2024
 *   PHB puts every PHB class's subclass choice at 3rd level, so the
 *   old 1st/2nd values for cleric/sorcerer/warlock/druid/wizard were
 *   corrected in the 2024-accuracy audit, 2026-11-05); picking it
 *   here is choosing a calling, not claiming its features at level 1.
 * - Subclass origin suffix (creator test-notes #12 follow-up): a
 *   non-FR/null-origin subclass shows ' · origin <setting>' after its
 *   description, via subclassOriginSuffix (./subclassOrigin.js) —
 *   informational only; no subclass needs an origin explanation
 *   (Zach's ruling 2026-11-12). FR entries show no suffix.
 *
 * State keys (draft state in the shell): classId, subclassName,
 * fightingStyle, subclassChoices { choiceKey: value | [values] },
 * faith (cleric/paladin god — the same field Stage 5 collects),
 * pactBoon (the warlock's level-1 invocation — a Pact or another).
 * Granted cantrips are derived at render, never stored, so they
 * cannot drift from their sources.
 */

const SWORDS_STYLES = ['Dueling', 'Two-Weapon Fighting']

/**
 * The level-1 Eldritch Invocation (class-audit item 2, 2026-11-25). A
 * 2024 warlock knows 1 invocation at level 1, and the Pacts ARE
 * invocations. The options are every invocation with no prerequisite
 * (Armor of Shadows, Eldritch Mind, Pact of the Blade / Chain / Tome),
 * read from the catalog copy (client/src/data/warlockInvocations.js —
 * SRD 5.2.1 wording). Pact of the Talisman is 2014-only and is not in
 * the catalog. Later invocations are picked at level-up and on the sheet.
 */
const L1_INVOCATIONS = WARLOCK_INVOCATIONS
  .filter(i => i.minLevel === 1 && Object.keys(i.requires || {}).length === 0)
  .map(i => ({ name: i.name, description: i.effect }))

/**
 * Stage 2 god picker: the origin setting's own pantheon when
 * deities.json carries one, else the Faerûnian pantheon — the game
 * is set in the Realms, so Faerûn is the default for every other
 * setting, including an unset one.
 */
const SETTING_PANTHEONS = { Exandria: 'Exandrian', Greyhawk: 'Greyhawk' }

/**
 * Class level for the fighting-style gate: the entry for this class
 * in class_levels when present (a paladin 1 / rogue 1 has paladin
 * level 1 even though the row total is 2), else the row total, else 1.
 * Same shape + fallback as the server's paladin PUT block and
 * wizardLevelFromClassLevels (server/services/spellbookService.js) —
 * the client gate must agree with the server §13 gate, or a
 * multiclass character would see a picker for a style it cannot have
 * yet (or be blocked at Review for one the server does not require).
 */
export function classLevelFor(classId, characterLevel = 1, classLevels = null) {
  const list = typeof classLevels === 'string'
    ? (() => { try { return JSON.parse(classLevels || '[]') } catch { return null } })()
    : classLevels
  if (Array.isArray(list)) {
    const entry = list.find(e => String(e?.class ?? e?.classId ?? '').toLowerCase() === String(classId || '').toLowerCase())
    const n = Number(entry?.level)
    if (Number.isFinite(n) && n >= 1) return n
  }
  const total = Number(characterLevel)
  return Number.isFinite(total) && total >= 1 ? total : 1
}

/**
 * The fighting-style gate, as the component renders it: which list
 * (if any) the picker shows, and whether the class offers a style at
 * this level. Fighter at L1; paladin/ranger at class level 2+; the
 * College of Swords pair for a Swords bard. styleOptions is the live
 * /api/fighting-styles list (null while loading) — never a hardcoded
 * list. Exported so the integration test calls the real gate instead
 * of re-implementing it.
 */
export function fightingStyleGate({ classId, subclassName = '', characterLevel = 1, classLevels = null, styleOptions = null }) {
  const level = classLevelFor(classId, characterLevel, classLevels)
  const offersFightingStyle = classId === 'fighter'
    || ((classId === 'paladin' || classId === 'ranger') && level >= 2)
  const fightingStyles = offersFightingStyle
    ? styleOptions
    : (subclassName === 'College of Swords' ? SWORDS_STYLES : null)
  return { fightingStyles, offersFightingStyle }
}

/**
 * Find one fighting style by name in the fetched /api/fighting-styles
 * list (full objects: { key, name, category, effect, source }).
 * Exported so the test calls the real lookup instead of re-implementing
 * it. Returns null when the list has not loaded or names nothing — the
 * picker then shows no effect line rather than an invented one.
 */
export function fightingStyleByName(styleOptions, name) {
  if (!name || !Array.isArray(styleOptions)) return null
  const key = String(name).toLowerCase().trim()
  return styleOptions.find(f => String(f?.name || '').toLowerCase().trim() === key) || null
}

/**
 * Player wording for a subclass choice. The registry's own `note` is
 * never shown: it carries database and source notes. What the player
 * needs from those notes is restated here, keyed by choice.
 */
const SUBCLASS_CHOICE_RULES = {
  land_type: 'You may change it whenever you finish a Long Rest.',
  starry_constellation: 'You choose anew each time you take your Starry Form.',
  hunters_prey: 'You may change it whenever you finish a Short or Long Rest.',
  defensive_tactics: 'You may change it whenever you finish a Short or Long Rest.',
  dread_allegiance: 'You may change it whenever you finish a Long Rest.',
  divine_affinity: 'It decides which affinity spell you gain.',
  kensei_weapons: 'Choose two weapon types, and one more at levels 6, 11, and 17. Each must be a simple or martial weapon without the Heavy or Special property; the longbow is allowed.',
  mastermind_gaming_set: 'Choose one gaming set.',
  mastermind_languages: 'Choose two languages.',
}

export function subclassChoiceTip(choice) {
  const base = `Your calling asks this of you${choice?.level ? ` at level ${choice.level}` : ''}.`
  const rule = SUBCLASS_CHOICE_RULES[choice?.key]
  return rule ? `${base} ${rule}` : base
}

const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }
const abilityName = (id) => ABILITY_NAMES[String(id || '').toLowerCase().slice(0, 3)] || prettify(id)

function prettify(id) {
  if (!id) return ''
  return String(id).split(/[_-]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

/** Spell-key form: the catalog key is the lowercase name ('fire bolt'). */
function spellKeyOf(name) {
  return String(name || '').toLowerCase().trim().replace(/\s+/g, ' ')
}

// Some style records end with a build note in parentheses; the player reads the rule only.
const playerEffect = (text) => String(text || '').replace(/\s*\(prompt-only:[^)]*\)/g, '')

export default function Stage2ClassCalling({
  state, set, classes = null, subclassesByClass = null, subclasses = null,
  speciesEntry = null, featCantrips = [], characterLevel = 1, classLevels = null,
  mode = 'manual'
}) {
  // A finished character's class and subclass are settled (creation
  // lock, 2026-11-30).
  const isSettled = mode === 'edit'
  const classList = useMemo(() => {
    const src = classes || classesData
    const list = Array.isArray(src)
      ? [...src]
      : Object.entries(src).map(([id, c]) => ({ id, ...c }))
    // Alphabetical by display name, so the picker order never depends on
    // classes.json key order (the 7 new classes were appended at the end).
    return list.sort((a, b) =>
      (a.name || prettify(a.id)).localeCompare(b.name || prettify(b.id)))
  }, [classes])
  const classId = state.classId || ''
  const cls = classList.find(c => c.id === classId) || null
  // Gray-out (2026-11-08, MVP scope): classes flagged pcCreatable: false
  // in classes.json stay listed but disabled — never removed, so the
  // count stays 23. A disabled <option> has no hover title in most
  // browsers, so the note rides the Class Tip, not a title or a
  // banner (the banner above the picker was removed 2026-11-09, R2-7).
  // Draft edge (same date): a draft saved before the
  // gray-out keeps its stored classId selected — the select still
  // shows a disabled option as its value, and the server POST/PUT/
  // commit guards refuse it at submit with a named error (the
  // species precedent for deferred-race drafts). Nothing here clears it.

  // God picker options (cleric/paladin): the origin setting's own
  // pantheon when deities.json carries one, else Faerûnian + None.
  // A god picked elsewhere (Stage 5 offers all of them) stays offered
  // here so the stored value never blanks the picker.
  const originSettingName = resolveOriginSetting(state.origin_setting, state.origin_setting_custom)
  const godPantheon = SETTING_PANTHEONS[originSettingName] || 'Faerûnian'
  const godOptions = (() => {
    const names = Object.values(deitiesData).filter(d => d?.pantheon === godPantheon).map(d => d.name)
    if (state.faith && state.faith !== 'None' && !names.includes(state.faith)) names.push(state.faith)
    return ['None', ...names]
  })()
  const selectedGod = godOptions.includes(state.faith)
    ? Object.values(deitiesData).find(d => d.name === state.faith) || null
    : null
  const selectedPact = L1_INVOCATIONS.find(p => p.name === state.pactBoon) || null
  // The level-1 pick is offered while the warlock is level 1; a
  // higher-level warlock's invocations are managed on the sheet.
  const warlockLevel = classId === 'warlock' ? classLevelFor('warlock', characterLevel, classLevels) : 0

  const registrySubs = useMemo(() => {
    if (subclassesByClass && classId) return subclassesByClass[classId] || []
    if (Array.isArray(subclasses)) return subclasses.filter(s => (s.class || s.classId) === classId)
    return []
  }, [subclassesByClass, subclasses, classId])
  const subclassEntry = registrySubs.find(s => s.name === state.subclassName) || null
  const registryUnavailable = !!classId && !(subclassesByClass || subclasses)

  // Subclass picker gate (2026-11-05 polish): only classes that choose
  // their subclass at level 1 show the picker. The level comes from
  // the class record (classes.json subclassLevel), never from the
  // registry entry's selectionLevel — the registry's per-entry value
  // is unreliable (most PHB entries say 3 while the Additional
  // Subclasses homebrew entries say 1/2 for their own sources), so
  // it cannot gate anything.
  const subclassLevel = cls?.subclassLevel ?? null
  const showSubclassPicker = subclassLevel === 1

  const selectedVariant = speciesEntry?.variants?.find(v => v.name === state.subrace) || null
  const innate = selectedVariant?.innateSpells?.length
    ? selectedVariant.innateSpells
    : (speciesEntry?.innateSpells || [])
  const speciesCantrips = innate.filter(s => s && s.level === 0 && s.name).map(s => s.name)
  const speciesPending = innate.filter(s => s && s.choose).map(s =>
    `Choose ${s.choose} cantrip${s.choose === 1 ? '' : 's'}${s.class ? ` from the ${s.class} list` : ''}`)

  const choiceCantrips = Object.entries(state.subclassChoices || {})
    .filter(([k]) => k.toLowerCase().includes('cantrip'))
    .flatMap(([, v]) => (Array.isArray(v) ? v : [v]).filter(Boolean))
  const entryCantrips = Array.isArray(subclassEntry?.grantedCantrips) ? subclassEntry.grantedCantrips : []
  const granted = []
  const seen = new Set()
  const pushGranted = (spell, source) => {
    const key = String(spell).toLowerCase().trim()
    if (!key || seen.has(key)) return
    seen.add(key)
    granted.push({ spell, source })
  }
  speciesCantrips.forEach(s => pushGranted(s, 'species'))
  entryCantrips.forEach(s => pushGranted(s, 'subclass'))
  choiceCantrips.forEach(s => pushGranted(s, 'subclass choice'))
  ;(Array.isArray(featCantrips) ? featCantrips : []).forEach(f =>
    pushGranted(typeof f === 'string' ? f : f?.name, 'feat'))

  // --- Cantrip picker state (2026-11-07 follow-up) ---
  const l1Cantrips = cls?.spellcasting?.cantripsKnown?.[0]
  // Species pending choices: innate entries carrying `choose` (High
  // Elf: choose 1 from the wizard list). They are picks, not grants —
  // the picker offers them, and they count toward the pick total
  // alongside the class picks (the server consumes them first).
  const speciesPendingEntries = innate.filter(s => s && s.choose)
  const speciesPendingTotal = speciesPendingEntries.reduce((n, s) => n + (Number(s.choose) || 0), 0)
  const speciesListClasses = [...new Set(
    speciesPendingEntries.map(s => String(s.class || '').trim().toLowerCase()).filter(Boolean)
  )]
  // Classes whose cantrip lists the picker must fetch: the class list
  // (when the class picks cantrips at level 1) + each species
  // pending-choice list. The endpoint lowercases the class param, so
  // the species entry's class value ('wizard') passes as-is.
  const listClassesKey = (() => {
    const ids = []
    if ((l1Cantrips ?? 0) > 0 && classId) ids.push(classId)
    for (const c of speciesListClasses) if (!ids.includes(c)) ids.push(c)
    return ids.join(',')
  })()
  const needsCantripPicker = (l1Cantrips ?? 0) > 0 || speciesPendingTotal > 0
  const [styleOptions, setStyleOptions] = useState(null)
  const [stylesFailed, setStylesFailed] = useState(false)
  const [cantripData, setCantripData] = useState(null)
  const [cantripFailed, setCantripFailed] = useState(false)

  // Fighting styles: one fetch, the registry list served verbatim
  // and kept WHOLE (name + effect + source). No hardcoded fallback —
  // when unreachable the picker says so. The select below renders
  // names; the picked style's effect renders under it.
  useEffect(() => {
    let live = true
    fetch('/api/fighting-styles')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!live) return
        const styles = Array.isArray(d?.fightingStyles)
          ? d.fightingStyles.filter(f => f?.name)
          : []
        if (styles.length) setStyleOptions(styles)
        else setStylesFailed(true)
      })
      .catch(() => { if (live) setStylesFailed(true) })
    return () => { live = false }
  }, [])

  // Cantrip lists: the class list (+ subclass, so a magus gets its
  // society's list) and each species pending-choice list, unioned
  // below. A magus with no society gets an empty list from the
  // endpoint (cantripsKnown still 2) — the picker shows the
  // pick-your-society note instead of that empty list.
  useEffect(() => {
    if (!needsCantripPicker || !listClassesKey) { setCantripData(null); setCantripFailed(false); return }
    let live = true
    setCantripData(null)
    setCantripFailed(false)
    const classes = listClassesKey.split(',')
    Promise.all(classes.map(c => {
      const qs = new URLSearchParams({ class: c, level: '0' })
      if (c === classId && state.subclassName) qs.set('subclass', state.subclassName)
      return fetch(`/api/spells?${qs.toString()}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
    })).then(results => {
      if (!live) return
      if (results.some(r => !r || !Array.isArray(r.spells))) { setCantripFailed(true); return }
      const byClass = {}
      results.forEach((r, i) => { byClass[classes[i]] = r })
      setCantripData(byClass)
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsCantripPicker, listClassesKey, state.subclassName])

  // Granted-cantrip sync: the stored list (state.knownCantrips) is
  // the FINAL list the commit validator requires — class picks +
  // granted + species-choice picks. A granted cantrip lands in it the
  // moment its source appears and leaves the moment its source goes
  // away; the player's own picks are never touched. Runs only when
  // the granted set itself changes, so a toggle never loops it.
  const grantedKeyString = granted.map(g => spellKeyOf(g.spell)).join('|')
  const grantedKeys = grantedKeyString ? grantedKeyString.split('|') : []
  const prevGrantedRef = useRef([])
  useEffect(() => {
    const nextGranted = grantedKeyString ? grantedKeyString.split('|') : []
    const prevGranted = prevGrantedRef.current || []
    prevGrantedRef.current = nextGranted
    if (nextGranted.join('|') === prevGranted.join('|')) return
    set(prev => {
      const cur = Array.isArray(prev.knownCantrips) ? prev.knownCantrips : []
      const prevSet = new Set(prevGranted)
      const keptPicks = cur.filter(k => !prevSet.has(spellKeyOf(k)))
      const next = [...new Set([...nextGranted, ...keptPicks])]
      if (next.join('|') === cur.join('|')) return prev
      return { ...prev, knownCantrips: next }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grantedKeyString])

  const cantripOptions = useMemo(() => {
    if (!cantripData) return null
    const seen = new Map()
    for (const c of Object.keys(cantripData)) {
      for (const s of cantripData[c]?.spells || []) {
        if (!s?.key || seen.has(s.key)) continue
        seen.set(s.key, s)
      }
    }
    return [...seen.values()].sort((a, b) => (a.name || a.key).localeCompare(b.name || b.key))
  }, [cantripData])
  const grantedKeySet = new Set(grantedKeys)
  const knownList = Array.isArray(state.knownCantrips) ? state.knownCantrips : []
  const classPickKeys = knownList.filter(k => !grantedKeySet.has(spellKeyOf(k)))
  const toggleCantrip = (key) => {
    const picks = [...classPickKeys]
    const at = picks.indexOf(key)
    if (at >= 0) picks.splice(at, 1)
    else if (picks.length < maxCantripPicks) picks.push(key)
    else return
    update({ knownCantrips: [...new Set([...grantedKeys, ...picks])] })
  }

  // Fighting-style gate (2026-11-08, edit-mode L2 picker): fighter at
  // L1, paladin/ranger at class level 2+ (level props from the shell —
  // the row's level in edit mode, 1 by construction in create mode).
  const { fightingStyles, offersFightingStyle } = fightingStyleGate({
    classId, subclassName: subclassEntry?.name, characterLevel, classLevels, styleOptions
  })
  const showFightingStylePicker = fightingStyles != null
    || (offersFightingStyle && (styleOptions === null || stylesFailed))
  // The gate hands back either the fetched style objects or the
  // College of Swords name pair — the select renders names either
  // way, and the effect line below looks the pick up in the fetched
  // objects (the Swords pair is in the fetched 10 when it loaded).
  const fightingStyleNames = (fightingStyles || []).map(f => typeof f === 'string' ? f : f?.name).filter(Boolean)
  const selectedStyle = fightingStyleByName(styleOptions, state.fightingStyle)
  // Class cantrip count: classes.json first (it renders before any
  // fetch), the endpoint's cantripsKnown once it lands — the two
  // agree at level 1 (recon §(b)); the endpoint wins when it lands
  // because the server enforces its count.
  const jsonCantripCount = l1Cantrips ?? 0
  const endpointCantripCount = (cantripData && classId && typeof cantripData[classId]?.cantripsKnown === 'number')
    ? cantripData[classId].cantripsKnown
    : null
  const classCantripCount = endpointCantripCount ?? jsonCantripCount
  const maxCantripPicks = classCantripCount + speciesPendingTotal

  // The class facts (hit die, saves, primary ability, spellcasting)
  // live ONLY in the description tooltip, never on
  // the card — the card reads as lore + how the class plays.
  const factsTip = cls ? [
    `Hit Die: d${cls.hitDie}.`,
    cls.savingThrows?.length ? `Saving throws: ${cls.savingThrows.map(abilityName).join(', ')}.` : '',
    cls.primaryAbility?.length ? `Primary ability: ${cls.primaryAbility.map(abilityName).join(', ')}.` : '',
    cls.spellcasting
      ? `Casts spells through ${abilityName(cls.spellcasting.ability)}.`
      : 'No spellcasting.',
  ].filter(Boolean).join(' ') : ''

  const update = (patch) => set({ ...state, ...patch })
  // A class/subclass change clears the cantrip picks (the old list
  // is not learnable under the new class/society) — and resets the
  // granted-sync's memory, so the effect re-merges the granted
  // cantrips on the next render even when the granted set itself did
  // not change across the switch.
  const pickClass = (id) => {
    prevGrantedRef.current = []
    update({
      classId: id, subclassName: '', fightingStyle: '', subclassChoices: {}, knownCantrips: [], subclassOriginExplanation: '',
      // The pact belongs to the warlock — a class change drops it.
      // Faith is NOT cleared: it is the shared Stage 5 field, and a
      // cleric who becomes a fighter keeps their god.
      pactBoon: ''
    })
  }
  const pickSubclass = (name) => {
    prevGrantedRef.current = []
    // subclassOriginExplanation is stored but unused (no subclass needs an
    // origin explanation, Zach 2026-11-12); it is per-subclass, so it
    // clears with the pick. The queued calling question reuses it.
    update({ subclassName: name, subclassChoices: {}, knownCantrips: [], subclassOriginExplanation: '' })
  }
  const setChoice = (key, value) => update({
    subclassChoices: { ...(state.subclassChoices || {}), [key]: value }
  })
  const toggleMultiChoice = (key, option, maxCount) => {
    const cur = Array.isArray((state.subclassChoices || {})[key]) ? [...(state.subclassChoices || {})[key]] : []
    const at = cur.indexOf(option)
    if (at >= 0) cur.splice(at, 1)
    else if (!maxCount || cur.length < maxCount) cur.push(option)
    setChoice(key, cur)
  }

  const selectStyle = {
    width: '100%', padding: '10px 12px', fontFamily: 'var(--serif)',
    fontSize: 16, background: 'var(--paper, #fff)', color: 'var(--ink, #222)',
    border: '1px solid var(--rule, #888)', borderRadius: 6
  }
  const labelStyle = { display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '18px 0 6px' }
  // One shared checkbox-row style (creator test-notes #13/#18/#19):
  // a flex row keeps the checkbox on the same horizontal plane as
  // its name, in every picker on this stage. The checkbox never
  // shrinks; the label text takes the rest of the row.
  // The global `input { width: 100%; padding: .75rem }` and `label { color; display: block }`
  // rules in index.css would stretch a bare checkbox across the row and push its
  // text to the far right, so every checkbox here resets width/padding explicitly.
  const checkRowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '4px 0', color: 'inherit', fontWeight: 400 }
  const checkInputStyle = { flex: '0 0 auto', width: 'auto', padding: 0, margin: 0 }

  return (
    <div className="card">
      <h1 className="h-step">Choose a class</h1>
      <p className="lede" style={{ marginTop: 12 }}>
        Pick a class. If it chooses a subclass at level 1, you pick that here too — the rest wait until you reach that level. Nothing here is pre-picked: every picker starts empty, so what you see is what you chose.
      </p>

      {isSettled && (
        <div className="help" style={{ fontStyle: 'normal' }}>
          Your class and subclass are settled and cannot be changed.
        </div>
      )}

      <div style={labelStyle}>
        Class
      </div>
      <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>Your training. Your class decides how you fight, what magic you wield, and what you learn as you grow in level. Classes listed under Coming soon are not yet open to you. Once your character is created, your class cannot be changed.</div>
      <div id="stage2-class" role="group" aria-label="Class" data-value={classId}>
        {/* creator-polish item 6: two banks, each alphabetical (classList
            is already sorted) — open classes first, then those coming
            soon, still shown but not choosable. */}
        <div className="cr-tiles">
          {classList.filter(c => c.pcCreatable !== false).map(c => (
            <button key={c.id} type="button" className="cr-tile" data-class={c.id} aria-pressed={classId === c.id}
              disabled={isSettled} onClick={() => pickClass(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        {classList.some(c => c.pcCreatable === false) && (
          <>
            <div className="cr-bank-heading">Coming soon</div>
            <div className="cr-tiles">
              {classList.filter(c => c.pcCreatable === false).map(c => (
                <button key={c.id} type="button" className="cr-tile" data-class={c.id} aria-pressed={classId === c.id}
                  disabled={c.pcCreatable === false} onClick={() => pickClass(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {cls && (
        <div className="cr-panel">
          <h2>{cls.name}</h2>
          <div className="cr-facts">
            {[
              cls.hitDie ? `Hit die d${cls.hitDie}` : '',
              cls.primaryAbility?.length ? `Primary: ${cls.primaryAbility.map(abilityName).join(', ')}` : '',
              cls.subclassLevel ? `Subclass at level ${cls.subclassLevel}` : '',
            ].filter(Boolean).join(' · ')}
          </div>
          <div className="help" style={{ fontStyle: 'normal' }}>
            {cls.description || ''}
            <Tip text={factsTip} />
          </div>
        </div>
      )}

      <label style={labelStyle} htmlFor="stage2-subclass">
        Subclass (calling)
      </label>
      {showSubclassPicker && <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>Your subclass is the specific calling, discipline, or source of power that shapes how you practice your craft. A subclass chosen now cannot be changed once your character is created.</div>}
      {!classId ? (
        <div className="help" style={{ fontStyle: 'normal' }}>
          Pick a class first, and its subclasses will be listed here.
        </div>
      ) : !showSubclassPicker ? (
        <div className="help" style={{ fontStyle: 'normal' }}>
          {classId === 'warlock' && subclassLevel === 3
            ? 'Your patron (subclass) — Archfey, Fiend, and the rest — is chosen at level 3.'
            : subclassLevel != null
              ? `You choose your subclass at level ${subclassLevel} — nothing to pick here yet.`
              : 'This class chooses its subclass later — nothing to pick here yet.'}
        </div>
      ) : registryUnavailable ? (
        <div className="help" style={{ fontStyle: 'normal' }}>
          Couldn&apos;t load the subclass list — reload the page to try again.
        </div>
      ) : registrySubs.length === 0 ? (
        <div className="help" style={{ fontStyle: 'normal' }}>
          {`No subclasses listed for ${cls?.name || classId} yet.`}
        </div>
      ) : (
        <select id="stage2-subclass" style={selectStyle} value={state.subclassName || ''} disabled={isSettled} onChange={e => pickSubclass(e.target.value)}>
          <option value="">Choose a subclass…</option>
          {registrySubs.map(s => (
            <option key={s.key || s.name} value={s.name}>{s.name}</option>
          ))}
        </select>
      )}
      {subclassEntry && (
        <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
          {subclassEntry.name} takes effect at level {cls?.subclassLevel ?? '—'}
          {subclassEntry.description ? ` — ${subclassEntry.description}` : ''}
          {subclassOriginSuffix(subclassEntry)}
          <Tip text={glossaryFor(subclassEntry.description)} label="What these terms mean" />
        </div>
      )}

      {(classId === 'cleric' || classId === 'paladin') && (
        <>
          <label style={labelStyle} htmlFor="stage2-faith">
            God
          </label>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>The god you serve, or none at all. This is the same faith you speak of when you tell your story, and it changes none of your abilities.</div>
          <select id="stage2-faith" style={selectStyle} value={state.faith || ''} onChange={e => update({ faith: e.target.value })}>
            <option value="">Choose a god…</option>
            {godOptions.map(g => (<option key={g} value={g}>{g}</option>))}
          </select>
          {selectedGod && (
            <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
              {selectedGod.description || ''}{selectedGod.domain ? ` — ${selectedGod.domain}` : ''}{selectedGod.alignment ? ` (${selectedGod.alignment})` : ''}
            </div>
          )}
        </>
      )}

      {classId === 'warlock' && warlockLevel > 1 && (
        <div className="help" style={{ marginTop: 10 }}>
          Eldritch Invocations: this warlock is past level 1 — change invocations on the character sheet or at level-up.
        </div>
      )}
      {classId === 'warlock' && warlockLevel <= 1 && (
        <>
          <label style={labelStyle} htmlFor="stage2-pact-boon">
            Eldritch Invocation
          </label>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>A secret of eldritch power. You know one Eldritch Invocation at level 1 and learn more as you grow in level. Some later ones require a particular Pact.</div>
          <select id="stage2-pact-boon" style={selectStyle} value={state.pactBoon || ''} onChange={e => update({ pactBoon: e.target.value })}>
            <option value="">Choose an invocation…</option>
            {L1_INVOCATIONS.map(p => (<option key={p.name} value={p.name}>{p.name}</option>))}
          </select>
          {selectedPact && (
            <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
              {selectedPact.description}<Tip text={glossaryFor(selectedPact.description)} label="What these terms mean" />
            </div>
          )}
        </>
      )}

      {showFightingStylePicker && (
        <>
          <div style={labelStyle}>
            Fighting style — {state.fightingStyle ? 1 : 0} of 1
          </div>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>The way of fighting you have drilled above all others. Choose one that suits the weapons and armor you mean to carry.</div>
          {offersFightingStyle && !fightingStyles ? (
            <div className="help" style={{ fontStyle: 'normal' }}>
              {stylesFailed
                ? 'The fighting styles couldn\'t be shown. Reload the page to try again.'
                : 'Loading fighting styles…'}
            </div>
          ) : (
            <>
              <div className="cr-cardgrid">
                <OptionCardList
                  ariaLabel="Fighting style"
                  items={fightingStyleNames.map(name => ({ value: name, label: name, description: playerEffect(fightingStyleByName(styleOptions, name)?.effect) }))}
                  selected={state.fightingStyle ? [state.fightingStyle] : []}
                  onToggle={name => update({ fightingStyle: name === state.fightingStyle ? '' : name })}
                />
              </div>
              {selectedStyle?.effect && (
                <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
                  <strong>{selectedStyle.name}:</strong> {playerEffect(selectedStyle.effect)}<Tip text={glossaryFor(playerEffect(selectedStyle.effect))} label="What these terms mean" />
                </div>
              )}
            </>
          )}
        </>
      )}
      {(subclassEntry?.choices || []).map(ch => {
        const cur = (state.subclassChoices || {})[ch.key]
        const multi = ch.maxCount && ch.maxCount > 1
        return (
          <div key={ch.key}>
            <label style={labelStyle} htmlFor={`stage2-choice-${ch.key}`}>
              {prettify(ch.key)}{ch.maxCount ? ` (choose up to ${ch.maxCount})` : ''}
              <Tip text={subclassChoiceTip(ch)} />
            </label>
            {!ch.options ? (
              <div className="help" style={{ fontStyle: 'normal' }}>
                There is no list to pick from for this choice.
              </div>
            ) : multi ? (
              <div>
                {(ch.options || []).map(o => (
                  <label key={o} style={checkRowStyle}>
                    <input type="checkbox" style={checkInputStyle} checked={Array.isArray(cur) && cur.includes(o)} onChange={() => toggleMultiChoice(ch.key, o, ch.maxCount)} /> {o}
                  </label>
                ))}
              </div>
            ) : (
              <select id={`stage2-choice-${ch.key}`} style={selectStyle} value={typeof cur === 'string' ? cur : ''} onChange={e => setChoice(ch.key, e.target.value)}>
                <option value="">Choose…</option>
                {(ch.options || []).map(o => (<option key={o} value={o}>{o}</option>))}
              </select>
            )}
          </div>
        )
      })}

      {needsCantripPicker && (
        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--rule, #888)' }}>
          <h2 style={{ fontFamily: 'var(--serif)', fontSize: 19, margin: 0 }}>
            Cantrips — pick {maxCantripPicks}
          </h2>
          <p className="help" style={{ fontStyle: 'normal' }}>
            {classPickKeys.length} of {maxCantripPicks} picked — {Math.max(0, maxCantripPicks - classPickKeys.length)} left
            {speciesPendingTotal > 0 ? ` (${classCantripCount} class + ${speciesPendingTotal} species choice${speciesPendingTotal === 1 ? '' : 's'})` : ''}.
            Granted cantrips never count against these picks.
          </p>
          {classId === 'magus' && !state.subclassName ? (
            <div className="help" style={{ fontStyle: 'normal' }}>
              Pick your society first — a magus&apos;s cantrips come from its society&apos;s list, and there is no list to offer until then.
            </div>
          ) : !cantripData ? (
            <div className="help" style={{ fontStyle: 'normal' }}>
              {cantripFailed
                ? 'Couldn\'t load the cantrip list — reload the page to try again.'
                : 'Loading cantrips…'}
            </div>
          ) : cantripOptions.length === 0 ? (
            <div className="help" style={{ fontStyle: 'normal' }}>
              No cantrips listed for this class yet.
            </div>
          ) : (
            <div className="cr-cardgrid">
              {cantripOptions.map(s => {
                const grantedHere = grantedKeySet.has(spellKeyOf(s.key))
                const grantedSource = grantedHere
                  ? granted.find(g => spellKeyOf(g.spell) === spellKeyOf(s.key))?.source || 'granted'
                  : null
                const checked = grantedHere || classPickKeys.includes(s.key)
                const disabled = grantedHere || (!checked && classPickKeys.length >= maxCantripPicks)
                const desc = spellDescriptionText(s.description)
                const facts = spellFactsLine(s)
                return (
                  <div key={s.key} className="cr-checkcard" style={{ margin: '10px 0', opacity: grantedHere ? 0.6 : (disabled ? 0.45 : 1) }}>
                    <label style={{ ...checkRowStyle, margin: 0, fontWeight: 600 }}>
                      <input type="checkbox" style={checkInputStyle} checked={checked} disabled={disabled} onChange={() => toggleCantrip(s.key)} />
                      <span>{s.name}</span>
                    </label>
                    {desc ? <div style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--ink-2)', margin: '2px 0 0 26px' }}>{desc}</div> : null}
                    {facts ? <div style={{ fontSize: 13, color: 'var(--ink-3)', margin: '2px 0 0 26px' }}>{facts}</div> : null}
                    {grantedHere ? <div style={{ fontSize: 14, color: 'var(--ink-2)', margin: '2px 0 0 26px' }}>Granted by {grantedSource} — it never counts against your {maxCantripPicks} picks.</div> : null}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {(granted.length > 0 || speciesPending.length > 0) && (
        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--rule, #888)' }}>
          <h2 style={{ fontFamily: 'var(--serif)', fontSize: 19, margin: 0 }}>
            Granted cantrips
          </h2>
          <p className="help" style={{ fontStyle: 'normal' }}>
            These are granted, not chosen from your class list — they never count against cantrips known or prepared.
          </p>
          {isDeferredSpecies(speciesEntry) && (
            <p className="help" style={{ fontStyle: 'normal' }}>
              {deferredNoteFor(speciesEntry)} — these granted cantrips come with the species and are shown, not picked.
            </p>
          )}
          {granted.length > 0 && (
            <ul style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>
              {granted.map(g => (<li key={`${g.source}-${g.spell}`}>{g.spell} <span style={{ opacity: 0.75 }}>— granted by {g.source}</span></li>))}
            </ul>
          )}
          {speciesPending.length > 0 && (
            <div className="help" style={{ fontStyle: 'normal' }}>
              Still to choose: {speciesPending.join('; ')} — a pending choice is shown, never filled with an invented spell.
            </div>
          )}
          {subclassEntry && entryCantrips.length === 0 && (
            <div className="help" style={{ fontStyle: 'normal' }}>
              If this subclass grants a cantrip that is not listed above, it will appear here once it is added.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

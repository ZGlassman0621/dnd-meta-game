import { useState, useEffect, useMemo } from 'react'
import { Field } from '../creator/creatorPrimitives.jsx'
import CelebrationCard from '../creator/CelebrationCard.jsx'
import Tip from './Tooltip.jsx'
import { glossaryFor } from './glossary.js'
import spellsData from '../../data/spells.json' with { type: 'json' }
import { deferredNoteFor, dragonmarkHouses, findSpeciesEntry, isDeferredSpecies, isOutsideFR, resolveOriginSetting } from './speciesAdapter.js'
import { LANGUAGES, concreteLanguages } from '../../data/references.js'
import { choiceSlotsFor, speciesLanguageSlotCount } from '../../data/speciesChoices.js'
import { innateFor, mixedTraitSpells, mixedTraitText, sizeText, splitVariantTraits, traitName, traitNote, traitSpells } from '../../data/traitDetails.js'
import TraitNotes from './TraitNotes.jsx'
import SpeciesChoicePickers from './SpeciesChoicePickers.jsx'
import { ARRIVAL_OPTIONS, ORIGIN_SETTINGS, OTHER_ARRIVAL_VALUE, OTHER_REGION_VALUE, OTHER_SETTING_VALUE, isListedArrival, isListedRegion, regionDescription, regionFieldMode, regionsForSetting, settingDescription } from '../../data/originSettings.js'
import { validateStage1 } from './stage1Validation.js'
import { choiceCountOf, heldValuesForChoice, isHeldOption, normalizeChoiceValues, resolveChoiceOptions } from './choiceOptions.js'
import SpellPickRow from './SpellPickRow.jsx'
import OptionCardList from './OptionCardList.jsx'
import { spellOut } from './spellOut.js'
import { catalogSpellRow } from './spellBlurb.js'
import {
  ORIGIN_FEATS, blankMixedAncestry, effectiveTraitCost, fetchMixedAncestryFeatUnion,
  ancestryFeatContextQuery, fetchMixedAncestryTables, hasMixedVersatileTrait, isDowngradableDarkvision,
  isMixedAncestry, mixedBudget, mixedSpeed, normalizeMixedSpeciesId, normalizeOriginFeatKey,
  originFeatByKey, traitTableFor, validateMixedAncestryClient, allowedSizesForParents, sizeSourcesForParents,
  versatileThemeConflict
} from './mixedAncestry.js'

/**
 * Creator-next Stage 1 — Origin & Identity (2026-11-04).
 *
 * Zach's merge: name, gender, and avatar stay TIED to species and
 * origin in one stage, never a separate step. Species first within
 * the stage (traits and feat lists depend on it), identity alongside
 * it. Stored on advance (draft) and at submit: race key, subrace /
 * variant key, origin_setting, origin_region, origin_explanation,
 * ancestry_feat_id, ancestry_feat_choices, first/last/nickname,
 * gender, avatar.
 *
 * Ties and their limits, stated plainly in the UI:
 * - Changing species keeps name/gender/avatar: the avatar is a player
 *   upload, not a race-derived look, so BG3's appearance-reset lesson
 *   does not apply to it. Species/variant/feat changes DO reset the
 *   dependent picks (variant, feat, feat subchoices).
 * - Handoff mode: species, variant, and feat are locked from the
 *   Prelude (celebration card above, as in V2 Step 2); feat subchoices
 *   stay editable; name parts arrive editable as a starting point,
 *   not a lock; gender is locked from the setup wizard, as in V2.
 * - A choice carries a <Tip> only where the page has no description
 *   of it (tooltip-rewrite; see Tooltip.jsx).
 *
 * `species` entries are registry-shaped (see speciesAdapter.js). The
 * component never imports races.json.
 */

function prettifyFeatId(id) {
  if (!id) return ''
  return String(id).split(/[_-]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

// The Human Versatile feat block calls prettify() for its spell-list names. Every other stage
// defines its own copy; Stage 1 never did, so choosing Magic Initiate there threw a
// ReferenceError and blanked the whole screen.
function prettify(id) {
  return prettifyFeatId(id)
}

// Mirrors V2 Step 2's helper (same ancestry-feat list mapping, same
// two special cases): drow lives at top level rather than under elf, and
// 'aasimar' reads the three aasimar lists together (the 2024 aasimar has no
// path at creation).
function computeAncestryListId(race, subrace) {
  if (!race) return ''
  const lowerSub = (subrace || '').toLowerCase()
  if (race === 'elf' && (lowerSub.includes('drow') || lowerSub.includes('dark elf'))) return 'drow'
  return race.replace(/-/g, '_')
}

const ASI_LABELS = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' }
function formatASI(asi) {
  const parts = Object.entries(asi || {})
    .filter(([, v]) => v)
    .map(([k, v]) => `${ASI_LABELS[k] || k} ${v > 0 ? '+' : ''}${v}`)
  return parts.join(', ')
}

// Validator lines start with a field name ('mixedAncestry.parents: ') that
// the code keys on and the player should not read.
const playerMessage = (m) => String(m).replace(/^[a-zA-Z_]+(\.[a-zA-Z_]+)?: /, '')

export default function Stage1OriginIdentity({ state, set, mode, payload, species = [], mixedTables: mixedTablesProp = null, view, onFeatSeen }) {
  // The frame shows one decision at a time and says which in `view`.
  // A hidden decision stays mounted. No view: everything shows.
  const show = (...ids) => view === undefined || ids.includes(view)
  const isHandoff = mode === 'handoff'
  // A finished character's species is settled (creation lock,
  // 2026-11-30): the species, variant and Mixed Ancestry parent / trait
  // controls are closed in edit mode. The server refuses the change too.
  const speciesSettled = isHandoff || mode === 'edit'
  const mixed = isMixedAncestry(state)
  const mixedRecord = state.mixedAncestry || null
  const mixedParents = mixedRecord?.parents || []
  const mixedParentsKey = mixed ? mixedParents.filter(Boolean).join(',') : ''

  // Handoff locks mirror V2: race / subrace / feat / gender arrive
  // committed. Everything else on this stage stays editable.
  useEffect(() => {
    if (!isHandoff) return
    const updates = {}
    if (payload?.race && state.race !== payload.race) updates.race = payload.race
    if (payload?.subrace && state.subrace !== payload.subrace) updates.subrace = payload.subrace
    if (payload?.ancestry_feat_id && state.ancestry_feat_id !== payload.ancestry_feat_id) {
      updates.ancestry_feat_id = payload.ancestry_feat_id
    }
    if (payload?.gender && state.gender !== payload.gender) updates.gender = payload.gender
    if (Object.keys(updates).length > 0) set({ ...state, ...updates })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHandoff, payload?.race, payload?.subrace, payload?.ancestry_feat_id, payload?.gender])

  const raceId = state.race || (isHandoff ? payload?.race : '')
  const subrace = state.subrace || (isHandoff ? payload?.subrace : '')
  const featId = state.ancestry_feat_id || (isHandoff ? payload?.ancestry_feat_id : '')

  const currentEntry = useMemo(() => findSpeciesEntry(species, raceId), [species, raceId])
  // A deferred species' content is grayed with the MVP note wherever
  // it can appear (a resume, a PUT, or an NPC path can still set one,
  // even though the picker below never offers it). The check is the
  // one shared isDeferredSpecies — the server's pcCreatable flag.
  const speciesDeferred = isDeferredSpecies(currentEntry)
  const speciesDeferredNote = speciesDeferred ? deferredNoteFor(currentEntry) : ''
  const variants = currentEntry?.variants || []
  // Alphabetical at render, so the picker order never depends on the
  // /api/species merge order or the interim adapter's races.json order
  // (the same copied-array sort the class picker uses).
  const sortedSpecies = useMemo(() => [...species].sort((a, b) =>
    (a.name || a.id || '').localeCompare(b.name || b.id || '')), [species])
  const sortedVariants = useMemo(() => [...variants].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '')), [variants])
  const selectedVariant = variants.find(v => v.name === subrace) || null

  // Extra-language choice (R2-15): human + half-elf grant "one extra
  // language of your choice" — a placeholder in the species languages,
  // not a language. The picker below resolves it into
  // state.languageChoices; Stage 4 merges the picks into the derived
  // languages list. Held set: the species' concrete languages, plus
  // picks already made in sibling slots.
  const speciesLanguageSlots = !mixed && currentEntry ? speciesLanguageSlotCount(currentEntry, subrace) : 0
  const languageChoices = Array.isArray(state.languageChoices) ? state.languageChoices : []
  const speciesLanguageDisplay = currentEntry
    ? [...concreteLanguages(currentEntry.languages || []), ...languageChoices.filter(Boolean),
      ...Array(Math.max(0, speciesLanguageSlots - languageChoices.filter(Boolean).length)).fill('One extra language of your choice')]
    : []

  // creator-polish-round-2: the choices this species' traits promise, the
  // picks a finished character already had settled, and the traits as shown
  // (a variant lists only what it adds).
  const choiceSlots = choiceSlotsFor({ entry: currentEntry, subrace, mixed: mixed ? mixedRecord : null })
  const [storedChoices] = useState(() => state.speciesChoices || {})
  const setSpeciesChoice = (key, value) => set({ ...state, speciesChoices: { ...(state.speciesChoices || {}), [key]: value } })
  const shownTraits = splitVariantTraits(currentEntry, selectedVariant)
  const shownInnate = innateFor(currentEntry, selectedVariant)
  const [hoveredVariant, setHoveredVariant] = useState('')
  const markPanel = dragonmarkHouses(variants).find(m => m.mark === hoveredVariant)
    || dragonmarkHouses(variants).find(m => m.mark === subrace) || null
  // A lineage species cannot be finished without one of its variants.
  const variantRequired = currentEntry?.variantRequired === true
  const variantLabel = currentEntry?.variantLabel || 'Variant'
  // A trait with a name and a body folds under its name; open until closed.
  const traitLine = (t) => {
    const full = spellOut(t)
    const cut = full.indexOf(' - ')
    return (
      <li key={t}>
        {cut > 0
          ? <details open><summary>{full.slice(0, cut)}</summary><div>{full.slice(cut + 3)}</div></details>
          : <span>{full}</span>}
        <Tip text={glossaryFor(t)} label="What these terms mean" />
        <TraitNotes note={traitNote(t)} spells={traitSpells(t, shownInnate)} />
      </li>
    )
  }

  // Mixed Ancestry trait tables (GET /api/mixed-ancestry): the shell
  // fetches them on mount and passes them in; when it could not (the
  // endpoint was unreachable) this component fetches them lazily the
  // first time a mixed record is on, so the trait picker never blocks
  // the rest of the stage on a failed fetch. A null table set means
  // the picker shows the gap honestly instead of invented traits.
  const [tablesLocal, setTablesLocal] = useState(null)
  const [tablesError, setTablesError] = useState(false)
  useEffect(() => {
    if (mixedTablesProp || tablesLocal || tablesError) return
    if (!mixed) return
    let cancelled = false
    fetchMixedAncestryTables()
      .then(d => { if (!cancelled) setTablesLocal(d) })
      .catch(() => { if (!cancelled) setTablesError(true) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixedTablesProp, mixed, tablesLocal, tablesError])
  const mixedTables = mixedTablesProp || tablesLocal
  const mixedTableList = Array.isArray(mixedTables?.tables) ? mixedTables.tables : (Array.isArray(mixedTables) ? mixedTables : [])
  const mixedBudgetNow = mixed ? mixedBudget(mixedRecord.traits || [], mixedRecord.forgoOriginFeat) : null
  const mixedErrors = mixed ? validateMixedAncestryClient(mixedRecord, mixedTableList, species) : []

  const [feats, setFeats] = useState([])
  // Who the ancestry feats are for: the server leaves out the ones that would
  // do nothing (a lineage or a trait this character lacks).
  const featContext = JSON.stringify({
    ...(mixed
      ? { mixed_ancestry_json: JSON.stringify({ traits: mixedRecord?.traits || [] }) }
      : { race: raceId || '', subrace: subrace || '' }),
    species_choices_json: JSON.stringify({
      gnome_lineage: state.speciesChoices?.gnome_lineage,
      fiendish_legacy: state.speciesChoices?.fiendish_legacy,
    }),
  })
  const heldFeat = speciesSettled && state.ancestry_feat_id ? `&held=${state.ancestry_feat_id}` : ''
  const [featsFor, setFeatsFor] = useState('')
  // The feat id the player let fate choose (UI tag only; never persisted).
  const [fateFeatId, setFateFeatId] = useState(null)
  const [featsLoading, setFeatsLoading] = useState(false)
  const [featsLoaded, setFeatsLoaded] = useState(false)

  useEffect(() => {
    // Mixed Ancestry: the ancestry-feat picker offers the UNION of
    // the two parents' lists (GET /api/mixed-ancestry/ancestry-lists
    // then each list at tier 1) — a feat on both parents' lists
    // appears once. Fewer than two parents means no list yet.
    if (mixed) {
      if (mixedParents.filter(Boolean).length !== 2) { setFeats([]); setFeatsLoaded(false); return }
      let cancelled = false
      setFeatsLoading(true)
      fetchMixedAncestryFeatUnion(mixedParents.filter(Boolean), featContext)
        .then(data => {
          if (cancelled) return
          setFeats(Array.isArray(data) ? data : [])
          setFeatsFor(featContext)
          setFeatsLoaded(true)
          setFeatsLoading(false)
        })
        .catch(() => {
          if (cancelled) return
          setFeats([]); setFeatsLoaded(true); setFeatsLoading(false)
        })
      return () => { cancelled = true }
    }
    if (!raceId) { setFeats([]); setFeatsLoaded(false); return }
    const listId = computeAncestryListId(raceId, subrace)
    if (!listId) { setFeats([]); setFeatsLoaded(false); return }
    let cancelled = false
    setFeatsLoading(true)
    fetch(`/api/progression/ancestry-feats/${listId}?tier=1${ancestryFeatContextQuery(featContext)}${heldFeat}`)
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        if (cancelled) return
        setFeats(Array.isArray(data) ? data : [])
        setFeatsFor(featContext)
        setFeatsLoaded(true)
        setFeatsLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setFeats([]); setFeatsLoaded(true); setFeatsLoading(false)
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raceId, subrace, mixed, mixedParentsKey, featContext])

  // A pick the current character can no longer take (the lineage or a power
  // changed) is dropped, so Review never refuses it as a surprise.
  useEffect(() => {
    if (speciesSettled || featsFor !== featContext || !feats.length || !state.ancestry_feat_id) return
    if (!feats.some(f => f.id === state.ancestry_feat_id)) set({ ...state, ancestry_feat_id: null, ancestry_feat_choices: {} })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feats, featsFor, featContext, state.ancestry_feat_id])

  const featById = useMemo(() => Object.fromEntries(feats.map(f => [f.id, f])), [feats])
  const featSelectable = mixed ? mixedParents.filter(Boolean).length === 2 : !(!computeAncestryListId(raceId, subrace) || speciesDeferred)
  const selectedFeat = featId ? featById[featId] : null
  useEffect(() => {
    if (selectedFeat) onFeatSeen?.({ id: featId, name: selectedFeat.feat_name })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [featId, selectedFeat?.feat_name])
  // Fallback rule: a species with no feat list at all does not block
  // on a missing feat (it would make the species unplayable).
  const featListAvailable = !featsLoaded || feats.length > 0 || !!featId
  const validation = validateStage1(state, {
    featListAvailable,
    mixedTables: mixedTableList,
    speciesEntries: species,
    speciesEntry: currentEntry
  })

  const [avatarError, setAvatarError] = useState(null)
  const handleAvatarUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const previewUrl = URL.createObjectURL(file)
    set({ ...state, avatarPreview: previewUrl })
    setAvatarError(null)
    const formDataToSend = new FormData()
    formDataToSend.append('avatar', file)
    try {
      const response = await fetch('/api/upload/avatar', { method: 'POST', body: formDataToSend })
      const result = await response.json()
      if (result.success) set({ ...state, avatar: result.avatarPath, avatarPreview: previewUrl })
      else { setAvatarError('Your picture couldn’t be added. Try again.'); set({ ...state, avatar: null }) }
    } catch (err) {
      setAvatarError('Your picture couldn’t be added. Try again.')
      set({ ...state, avatar: null })
    }
  }

  const originSetting = resolveOriginSetting(state.origin_setting, state.origin_setting_custom)
  const outsideFR = originSetting ? isOutsideFR(originSetting) : false

  // Region field mode: a dropdown of that setting's regions when it
  // has a curated list, free text for any other setting (or none yet).
  // The setting list is curated (originSettings.js), not the species'
  // origins — any species can come from any setting; the outside-FR
  // explanation gate is what keeps that honest, not the list.
  const regionMode = regionFieldMode(originSetting)
  const settingRegions = regionsForSetting(originSetting)
  // A stored region not on the list (a legacy free-text draft, or one
  // typed through Other) keeps its text and shows the Other input.
  const regionIsCustom = regionMode === 'dropdown' && !!state.origin_region && !isListedRegion(originSetting, state.origin_region)
  // Local UI flag only: picking Other must reveal the text input even
  // before anything is typed. The stored string stays the source of
  // truth — this flag never reaches persistence, and both selects
  // clear it when the player picks a listed value or a new setting.
  const [regionOtherOpen, setRegionOtherOpen] = useState(false)
  const showRegionCustomInput = regionMode === 'dropdown' && (regionOtherOpen || regionIsCustom)

  // Arrival dropdown (outside-FR only): the explanation is picked
  // from the curated list, or typed through Other. FR-born characters
  // keep the free-text optional note — there is no arrival to explain.
  const explanationIsCustom = outsideFR && !!state.origin_explanation && !isListedArrival(state.origin_explanation)
  const [explanationOtherOpen, setExplanationOtherOpen] = useState(false)
  const showExplanationCustomInput = outsideFR && (explanationOtherOpen || explanationIsCustom)

  // Descriptions shown under the pickers (the species pattern): what
  // the picked setting / region is, so the player knows what they are
  // choosing. A custom setting or region has no description to show.
  const selectedRegion = regionMode === 'dropdown'
    ? settingRegions.find(r => r.name === state.origin_region) || null
    : null
  const ancestryBeats = payload?.ancestry_chapter_beats || []

  const pickSpecies = (id) => {
    // Dependent picks reset with the species; identity fields survive.
    // A species pick also clears anything the mixed / human-trait
    // sections held: a mixed record, a size choice, and a Versatile
    // pick all belong to the previous species, never the new one.
    // The extra-language pick belongs to the old species' grant too.
    set({ ...state, race: id, subrace: '', ancestry_feat_id: null, ancestry_feat_choices: {}, mixedAncestry: null, size: '', versatileFeat: '', versatileFeatChoices: {}, languageChoices: [], speciesChoices: {} })
  }

  // Extra-language pick (R2-15): one select per promised slot. A pick
  // in one slot is excluded from the sibling slots, so the picks can
  // never be the same — the feat language-subchoice pattern.
  const setLanguageChoice = (slot, value) => {
    const next = [...languageChoices]
    while (next.length < speciesLanguageSlots) next.push('')
    if (value && next.some((v, j) => j !== slot && v && String(v).toLowerCase() === String(value).toLowerCase())) return
    next[slot] = value
    set({ ...state, languageChoices: next.filter(v => v != null && String(v).trim() !== '') })
  }

  // --- Mixed Ancestry handlers (Stage 1, species step) -------------
  const toggleMixed = (on) => {
    if (on) {
      // Turning mixed on clears the single-species pick and its
      // dependent picks (variant, feat, size, Versatile) — the record
      // replaces the species choice, it does not sit beside it.
      set({ ...state, race: '', subrace: '', ancestry_feat_id: null, ancestry_feat_choices: {}, mixedAncestry: blankMixedAncestry(), size: '', versatileFeat: '', versatileFeatChoices: {}, languageChoices: [], speciesChoices: {} })
    } else {
      set({ ...state, mixedAncestry: null, ancestry_feat_id: null, ancestry_feat_choices: {}, languageChoices: [], speciesChoices: {} })
    }
  }
  const setMixed = (patch) => set({ ...state, mixedAncestry: { ...(state.mixedAncestry || blankMixedAncestry()), ...patch } })
  const pickMixedParent = (slot, speciesId) => {
    const parents = [mixedRecord?.parents?.[0] || '', mixedRecord?.parents?.[1] || '']
    parents[slot] = speciesId
    // Traits of a replaced parent drop with it; the mixed Versatile
    // pick drops if its trait is gone.
    const kept = (mixedRecord?.traits || []).filter(t =>
      parents.some(p => p && normalizeMixedSpeciesId(p) === normalizeMixedSpeciesId(t.species)))
    const next = { ...mixedRecord, parents, traits: kept }
    if (!hasMixedVersatileTrait(next)) next.versatileFeat = ''
    next.speed = mixedSpeed(next, mixedTableList)
    // One size between the two parents is not a choice; a size neither
    // parent has any more is dropped.
    const sizes = allowedSizesForParents(parents, species)
    if (parents.filter(Boolean).length === 2 && sizes.length === 1) next.size = sizes[0]
    else if (next.size && !sizes.includes(next.size)) next.size = ''
    setMixed(next)
  }
  const toggleMixedTrait = (speciesId, tableTrait) => {
    const cur = [...(mixedRecord?.traits || [])]
    const at = cur.findIndex(t =>
      normalizeMixedSpeciesId(t.species) === normalizeMixedSpeciesId(speciesId)
      && String(t.trait).toLowerCase() === String(tableTrait.name).toLowerCase())
    if (at >= 0) cur.splice(at, 1)
    else cur.push({ species: normalizeMixedSpeciesId(speciesId), trait: tableTrait.name, cost: tableTrait.cost })
    const next = { ...mixedRecord, traits: cur }
    if (!hasMixedVersatileTrait(next)) next.versatileFeat = ''
    next.speed = mixedSpeed(next, mixedTableList)
    setMixed(next)
  }
  const setMixedTraitForm = (speciesId, tableTrait, downgraded) => {
    const cur = (mixedRecord?.traits || []).map(t => {
      if (normalizeMixedSpeciesId(t.species) !== normalizeMixedSpeciesId(speciesId)
        || String(t.trait).toLowerCase() !== String(tableTrait.name).toLowerCase()) return t
      if (!downgraded) {
        const { form, ...rest } = t
        return { ...rest, cost: tableTrait.cost }
      }
      return { ...t, cost: effectiveTraitCost(tableTrait, 'darkvision60'), form: 'darkvision60' }
    })
    setMixed({ traits: cur })
  }
  const mixedTraitPicked = (speciesId, tableTrait) => (mixedRecord?.traits || []).some(t =>
    normalizeMixedSpeciesId(t.species) === normalizeMixedSpeciesId(speciesId)
    && String(t.trait).toLowerCase() === String(tableTrait.name).toLowerCase())
  const mixedTraitPickedElsewhere = (tableTrait) => (mixedRecord?.traits || []).some(t =>
    String(t.trait).toLowerCase() === String(tableTrait.name).toLowerCase())
  const mixedAllowedSizes = mixed ? allowedSizesForParents(mixedParents, species) : []
  const mixedSizeSources = mixed ? sizeSourcesForParents(mixedParents, species) : []
  // Parents come from the species the player can be (the same registry flag
  // as the species picker, carried on each table as `available`).
  const parentOptions = mixedTableList.filter(t => t.available !== false)

  // --- Standalone Human Versatile handlers -------------------------
  // The pick is chosen at Stage 1 (it is a human trait) but can only
  // be judged "different from the theme feat" once the theme is
  // known at Stage 3 — so the option equal to the known theme feat
  // is grayed out here, and Stage 3 + the shell block the equal
  // choice before any save. A feat change clears its subchoices.
  const versatileFeatKey = normalizeOriginFeatKey(state.versatileFeat)
  const pickVersatileFeat = (key) => set({
    ...state,
    versatileFeat: key,
    versatileFeatChoices: {}
  })
  const setVersatileChoice = (key, value) => set({
    ...state,
    versatileFeatChoices: { ...(state.versatileFeatChoices || {}), [key]: value }
  })
  const toggleVersatileMulti = (key, option, maxCount) => {
    const cur = Array.isArray((state.versatileFeatChoices || {})[key]) ? [...(state.versatileFeatChoices || {})[key]] : []
    const at = cur.indexOf(option)
    if (at >= 0) cur.splice(at, 1)
    else if (!maxCount || cur.length < maxCount) cur.push(option)
    setVersatileChoice(key, cur)
  }
  const versatileChoices = state.versatileFeatChoices || {}
  const versatileList = (versatileChoices.spell_list || '').toLowerCase()
  const versatileCantripOptions = useMemo(() => {
    if (versatileFeatKey !== 'magic_initiate' || !versatileList) return []
    return ((spellsData.cantrips || {})[versatileList] || []).map(s => s?.name).filter(Boolean).sort((a, b) => a.localeCompare(b))
  }, [versatileFeatKey, versatileList])
  const versatileLevel1Options = useMemo(() => {
    if (versatileFeatKey !== 'magic_initiate' || !versatileList) return []
    return ((spellsData.spells || {})['1st'] || [])
      .filter(s => s?.name && Array.isArray(s.classes) && s.classes.includes(versatileList))
      .map(s => s.name)
      .sort((a, b) => a.localeCompare(b))
  }, [versatileFeatKey, versatileList])
  // Species-granted spells gray out in the Versatile Magic Initiate
  // pickers — a granted spell is never re-picked (Stage 3 pattern).
  const versatileHeldCantrips = (selectedVariant?.innateSpells?.length ? selectedVariant.innateSpells : (currentEntry?.innateSpells || []))
    .filter(s => s && s.level === 0 && s.name).map(s => s.name)
  const versatileHeldSpells = (selectedVariant?.innateSpells?.length ? selectedVariant.innateSpells : (currentEntry?.innateSpells || []))
    .filter(s => s && s.level === 1 && s.name).map(s => s.name)

  return (
    <>
      {view === undefined && (
        <div className="wizard-head">
          <div className="step-title">
            <h1 className="h-step">Origin &amp; Identity</h1>
            <p className="lede" style={{ marginTop: 12, maxWidth: 640 }}>
              Who you are and where you are from — one step, because your name, your face,
              and your people belong together.
            </p>
          </div>
        </div>
      )}

      {show('feat') && isHandoff && ancestryBeats.length > 0 && (
        <CelebrationCard
          opening="These moments named your ancestry feat:"
          beats={ancestryBeats}
          outcomePrefix="Your ancestry feat:"
          outcomeBold={selectedFeat?.feat_name || payload?.ancestry_feat_name || prettifyFeatId(featId)}
          outcomeSuffix={
            (selectedFeat?.description || payload?.ancestry_feat_description)
              ? ` — ${selectedFeat?.description || payload?.ancestry_feat_description}`
              : '.'
          }
        />
      )}

      <div className="card" hidden={!show('species')}>
        {mode === 'edit' && (
          <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)', marginBottom: 12 }}>
            Your species is settled and cannot be changed.
          </div>
        )}
        <Field
          label="Species"
          help="Your people, and what you were born with. Your species sets your starting traits, languages, and speed, and which ancestry feats you may choose. Once your character is created, your species cannot be changed."
        >
          {/* creator-polish item 1: two banks, each alphabetical
              (sortedSpecies already is) — species a player can be
              first, then those that are coming soon. */}
          {[
            { key: 'open', heading: null, list: sortedSpecies.filter(x => x.pcCreatable !== false) },
            { key: 'soon', heading: 'Coming soon', list: sortedSpecies.filter(x => x.pcCreatable === false) },
          ].filter(bank => bank.list.length > 0).map(bank => (
            <div key={bank.key} style={bank.heading ? { marginTop: 14 } : undefined}>
              {bank.heading && (
                <div className="help" style={{ fontStyle: 'normal', margin: '0 0 6px' }}>{bank.heading}</div>
              )}
              <div className="chips cr-tiles">
                {bank.list.map(s => {
                  // MVP player-species scope (Zach, 2026-11-05): the
                  // outside-FR species stay visible but disabled. A
                  // missing flag (the interim adapter's legacy races)
                  // means creatable — only an explicit false grays a
                  // chip out.
                  const grayed = s.pcCreatable === false
                  const grayedNote = 'You may meet their kind on your travels, but you cannot yet be one.'
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`chip ${raceId === s.id ? 'on' : ''}`}
                      disabled={speciesSettled || grayed}
                      onClick={() => pickSpecies(s.id)}
                      title={grayed ? grayedNote : (raceId === s.id ? undefined : s.description)}
                      aria-label={grayed ? `${s.name} — ${grayedNote}` : s.name}
                      style={grayed ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                    >
                      {s.name}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </Field>

        <Field
          label="Mixed Ancestry"
          help={!mixed ? 'Born of two peoples: choose two parent species and draw your traits from both. This takes the place of a single species.' : undefined}
        >
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`chip ${mixed ? 'on' : ''}`}
              disabled={speciesSettled}
              onClick={() => toggleMixed(!mixed)}
              title={isHandoff ? 'Your people were settled in your Prelude.' : undefined}
            >
              {mixed ? 'Mixed Ancestry — on' : 'Mixed Ancestry'}
            </button>
          </div>
          {mixed && (
            <>
              <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                Pick two parent species, then their traits. Your size comes from either parent, your speed is 30 ft unless a trait raises it, and your ancestry feat below comes from either parent&apos;s list.
              </div>
              <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)', marginTop: 8 }}>
                You have 7 points to spend across both parents&apos; traits. Each trait costs the points shown next to it — stronger traits cost more. You can spend up to 11 if you give up your theme&apos;s origin feat (below). Size never changes your speed.
              </div>
              {!mixedTables && !tablesError && (
                <div className="help">Loading trait tables…</div>
              )}
              {tablesError && (
                <div className="help">The Mixed Ancestry traits couldn&apos;t be shown. Reload the page to try again; your picks are kept.</div>
              )}
              {mixedTableList.length > 0 && (
                <>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
                    {[0, 1].map(slot => (
                      <div key={slot} style={{ flex: '1 1 200px' }}>
                        <label style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, marginBottom: 6 }}>
                          {slot === 0 ? 'First parent' : 'Second parent'}
                        </label>
                        <select
                          className="select"
                          value={mixedParents[slot] || ''}
                          disabled={speciesSettled}
                          onChange={e => pickMixedParent(slot, e.target.value)}
                        >
                          <option value="">Choose a parent species…</option>
                          {parentOptions.map(t => {
                            const otherPick = mixedParents[slot === 0 ? 1 : 0]
                            const alreadyOther = !!otherPick && normalizeMixedSpeciesId(otherPick) === normalizeMixedSpeciesId(t.speciesId)
                            return (
                              <option key={t.speciesId} value={t.speciesId} disabled={alreadyOther}>
                                {alreadyOther ? `${t.name} — already the other parent` : t.name}
                              </option>
                            )
                          })}
                        </select>
                      </div>
                    ))}
                  </div>
                  {mixedParents.filter(Boolean).map(pid => {
                    const table = traitTableFor(mixedTableList, pid)
                    if (!table) return null
                    return (
                      <div key={pid} style={{ marginTop: 14 }}>
                        <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>{table.name} traits</strong>
                        {table.traits.map(tr => {
                          const picked = mixedTraitPicked(pid, tr)
                          const dupElsewhere = !picked && mixedTraitPickedElsewhere(tr)
                          const minCost = isDowngradableDarkvision(tr) ? 1 : tr.cost
                          const wouldExceed = !picked && minCost > (mixedBudgetNow?.remaining ?? 0)
                          const disabled = speciesSettled || dupElsewhere || wouldExceed
                          const pickedEntry = (mixedRecord?.traits || []).find(t =>
                            normalizeMixedSpeciesId(t.species) === normalizeMixedSpeciesId(pid)
                            && String(t.trait).toLowerCase() === String(tr.name).toLowerCase())
                          return (
                            <div key={tr.name}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '4px 0', opacity: disabled ? 0.55 : 1 }}>
                                <input type="checkbox" style={{ flex: '0 0 auto' }} disabled={disabled} checked={picked} onChange={() => toggleMixedTrait(pid, tr)} /> <span>{tr.name} — {tr.cost} power{tr.cost !== 1 ? 's' : ''}
                                {tr.darkvisionFt ? ` (${tr.darkvisionFt} feet darkvision)` : ''}
                                {tr.speedFt ? ` (${tr.speedFt} feet speed)` : ''}
                                {tr.description ? ` — ${mixedTraitText(pid, tr.name, spellOut(tr.description))}` : ''}
                                {dupElsewhere ? ' — already picked from the other parent' : ''}
                                {wouldExceed ? ' — would exceed the budget' : ''}<Tip text={glossaryFor(tr.description)} label="What these terms mean" /></span>
                              </label>
                              <div style={{ marginLeft: 24 }}><TraitNotes spells={mixedTraitSpells(pid, tr.name)} /></div>
                              {picked && isDowngradableDarkvision(tr) && (
                                <div style={{ marginLeft: 24 }}>
                                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '2px 0' }}>
                                    <input
                                      type="checkbox"
                                      style={{ flex: '0 0 auto' }}
                                      disabled={speciesSettled}
                                      checked={pickedEntry?.form === 'darkvision60'}
                                      onChange={e => setMixedTraitForm(pid, tr, e.target.checked)}
                                    /> <span>Take as 60 ft darkvision instead (cost 1, not 2)</span>
                                  </label>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}

                  <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)', marginTop: 12 }}>
                    Power budget: <strong>{mixedBudgetNow?.used ?? 0}/{mixedBudgetNow?.cap ?? 7}</strong>
                    {mixedBudgetNow ? ` — ${mixedBudgetNow.remaining} left` : ''}
                    {mixedRecord.forgoOriginFeat ? ' (7 + 4 for forgoing your theme\'s origin feat)' : ''}.
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, marginTop: 10 }}>
                    <input
                      type="checkbox"
                      style={{ flex: '0 0 auto' }}
                      disabled={isHandoff}
                      checked={!!mixedRecord.forgoOriginFeat}
                      onChange={e => setMixed({ forgoOriginFeat: e.target.checked })}
                    /> <span>Forgo the theme origin feat for +4 power budget</span>
                  </label>
                  <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                    Your theme, chosen in Stage 3 (Past and Path), normally grants you an origin feat — a small starting talent such as Alert or Tough. Give it up and you have 4 more power to spend on ancestry traits: 11 in all instead of 7.
                  </div>
                  {mixedRecord.forgoOriginFeat && (
                    <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                      Your theme&apos;s origin feat is forgone — Stage 3 will show it as not granted, and you keep the extra 4 budget instead.
                    </div>
                  )}

                  {mixedAllowedSizes.length > 0 && (
                    <>
                      <div style={{ marginTop: 12 }}>
                        <span style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Size
                        </span>
                        <div className="chips" style={{ flexWrap: 'wrap', marginTop: 6 }}>
                          {mixedSizeSources.map(({ size: s, from }) => (
                            <button
                              key={s}
                              type="button"
                              className={`chip ${mixedRecord.size === s || mixedSizeSources.length === 1 ? 'on' : ''}`}
                              disabled={isHandoff}
                              onClick={() => setMixed({ size: s })}
                            >
                              {s} — from {from.join(' and ')}
                            </button>
                          ))}
                        </div>
                        {mixedSizeSources.length === 1 && (
                          <div className="help" style={{ fontStyle: 'normal' }}>Both your parents give you this size, so there is nothing to choose.</div>
                        )}
                      </div>
                    </>
                  )}
                  <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)', marginTop: 10 }}>
                    Speed: {mixedSpeed(mixedRecord, mixedTableList)} ft — 30 ft unless a trait raises it. Size never changes your speed.
                  </div>

                  {hasMixedVersatileTrait(mixedRecord) && (
                    <>
                      <label style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>
                        Versatile origin feat (Mixed Ancestry trait)
                        <Tip text="This must be a different feat from the one your theme gives you." />
                      </label>
                      <select
                        className="select"
                        value={mixedRecord.versatileFeat || ''}
                        disabled={isHandoff}
                        onChange={e => setMixed({ versatileFeat: e.target.value })}
                      >
                        <option value="">Choose an origin feat…</option>
                        {ORIGIN_FEATS.map(f => {
                          const blocked = !!versatileThemeConflict(f.key, state.originFeat)
                          return (
                            <option key={f.key} value={f.key} disabled={blocked}>
                              {blocked ? `${f.name} — already your theme's feat` : f.name}
                            </option>
                          )
                        })}
                      </select>
                      {versatileThemeConflict(mixedRecord.versatileFeat, state.originFeat) && (
                        <div className="help" style={{ color: 'var(--cr-danger, #c0392b)' }}>
                          This feat is already your theme&apos;s origin feat — the Versatile feat must be a different origin feat. Pick another one above.
                        </div>
                      )}
                      {mixedRecord.versatileFeat && (
                        <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                          {originFeatByKey(mixedRecord.versatileFeat)?.effect || ''}<Tip text={glossaryFor(originFeatByKey(mixedRecord.versatileFeat)?.effect)} label="What these terms mean" />
                        </div>
                      )}
                    </>
                  )}

                  {mixedErrors.length > 0 && (
                    <div className="help" style={{ color: 'var(--cr-danger, #c0392b)', marginTop: 10 }}>
                      {mixedErrors.map(playerMessage).join(' ')}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </Field>

        {currentEntry && (
          <div className="help cr-panel" style={{ marginBottom: 18 }}>
            <strong>{currentEntry.name}.</strong> {currentEntry.description}
            <ul className="cr-traits" style={{ margin: '10px 0 0' }}>
              {currentEntry.size && <li>Size: {sizeText(currentEntry)}</li>}
              {currentEntry.speed != null && <li>Speed: {currentEntry.speed} ft.</li>}
              {currentEntry.languages.length > 0 && <li>Languages: {speciesLanguageDisplay.join(', ')}</li>}
              {formatASI(currentEntry.abilityScoreIncrease) && (
                <li>Ability increases: {formatASI(currentEntry.abilityScoreIncrease)} (added to your scores at Stage 4).</li>
              )}
              {shownTraits.kept.map(traitLine)}
            </ul>
            {shownTraits.dropped.length > 0 && (
              <div style={{ marginTop: 6 }}>Your variant takes the place of: {shownTraits.dropped.map(traitName).join(', ')}.</div>
            )}
            {speciesDeferred && (
              <div style={{ marginTop: 6 }}>{speciesDeferredNote} — its feats and traits are shown for reference, not picked.</div>
            )}
          </div>
        )}

        {currentEntry && !mixed && speciesLanguageSlots > 0 && (
          <Field
            label="Extra language"
          help="Your people grant you one more tongue of your choosing."
          >
            {Array.from({ length: speciesLanguageSlots }, (_, slot) => (
              <select
                key={slot}
                className="select"
                style={slot > 0 ? { marginTop: 8 } : undefined}
                value={languageChoices[slot] || ''}
                disabled={isHandoff}
                onChange={e => setLanguageChoice(slot, e.target.value)}
              >
                <option value="">Choose a language…</option>
                {Object.keys(LANGUAGES)
                  .filter(name => !languageChoices.some((v, j) => j !== slot && v && String(v).toLowerCase() === String(name).toLowerCase()))
                  .map(name => {
                    const held = concreteLanguages(currentEntry.languages || [])
                      .some(l => String(l).toLowerCase() === String(name).toLowerCase())
                    return (
                      <option key={name} value={name} disabled={held}>
                        {held ? `${name} — already known` : name}
                      </option>
                    )
                  })}
              </select>
            ))}
            {languageChoices.filter(Boolean).map(name => (
              <div key={name} className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                <strong>{name}</strong> — {LANGUAGES[name] || ''}
              </div>
            ))}
          </Field>
        )}

        {currentEntry && Array.isArray(currentEntry.sizes) && currentEntry.sizes.length > 0 && !mixed && (
          <Field
            label="Size"
            help="How large you stand in the world — Medium or Small (your choice). The Dungeon Master knows your size and uses it when the story calls for it: a narrow crawlspace, a crowded doorway, a mount built for someone bigger. It changes no number on your sheet — not your speed, hit points, armor, or attacks."
          >
            <div className="chips" style={{ flexWrap: 'wrap' }}>
              {currentEntry.sizes.map(s => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${state.size === s ? 'on' : ''}`}
                  onClick={() => set({ ...state, size: s })}
                >
                  {s}
                </button>
              ))}
            </div>
            {!state.size && (
              <div className="help">No size picked yet. Your species&apos; usual size applies until you pick one.</div>
            )}
          </Field>
        )}

      </div>

      <div className="card" hidden={!show('origin')}>
        {currentEntry?.versatile2024 === true && !mixed && (
          <Field
            label={selectedVariant?.traits?.some(t => /^Feat - /.test(t))
              ? 'Your variant’s feat — an origin feat of your choice'
              : 'Versatile — an origin feat of your choice'}
            help="An Origin feat of your own, chosen here and now. It is separate from the feat your theme gives you in Stage 3 (the two must be different) and from your ancestry feat below, whose list it does not change."
          >
            <OptionCardList
              ariaLabel="Origin feats"
              items={ORIGIN_FEATS.map(f => ({
                value: f.key,
                label: f.name,
                description: f.effect,
                disabled: !!state.originFeat && normalizeOriginFeatKey(f.key) === normalizeOriginFeatKey(state.originFeat),
                note: 'already your theme\'s feat'
              }))}
              selected={versatileFeatKey ? [versatileFeatKey] : []}
              onToggle={key => pickVersatileFeat(key === versatileFeatKey ? '' : key)}
              renderExtra={item => <Tip text={glossaryFor(item.description)} label="What these terms mean" />}
            />
            {state.originFeat && versatileFeatKey
              && normalizeOriginFeatKey(versatileFeatKey) === normalizeOriginFeatKey(state.originFeat) && (
              <div className="help" style={{ color: 'var(--cr-danger, #c0392b)' }}>
                This feat is already your theme&apos;s origin feat — the Versatile feat must be a different origin feat. Pick another one above.
              </div>
            )}

            {versatileFeatKey === 'magic_initiate' && (
              <>
                <label style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>
                  Spell list — your choice
                </label>
                <select
                  className="select"
                  value={versatileChoices.spell_list || ''}
                  onChange={e => setVersatileChoice('spell_list', e.target.value)}
                >
                  <option value="">Choose a spell list…</option>
                  {['cleric', 'druid', 'wizard'].map(l => (
                    <option key={l} value={l}>{prettify(l)}</option>
                  ))}
                </select>
                {versatileList && (
                  <>
                    <label style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>
                      Spellcasting ability
                      <Tip text="This ability sets the attack bonus and save DC of this feat's spells." />
                    </label>
                    <select
                      className="select"
                      value={versatileChoices.spellcasting_ability || ''}
                      onChange={e => setVersatileChoice('spellcasting_ability', e.target.value)}
                    >
                      <option value="">Choose an ability…</option>
                      {['Intelligence', 'Wisdom', 'Charisma'].map(a => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                    <div style={{ marginTop: 6 }}>
                      <span style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>Cantrips (choose 2)
                        <Tip text="These cantrips are the feat’s gift and don’t count against your class’s cantrips. Whenever you gain a level, you may trade one of this feat’s spells for another of the same level from the same list." />
                      </span>
                      {/* creator-round-3 item 9: the shared spell row — checkbox beside the name, description and facts under it. */}
                      {versatileCantripOptions.map(c => {
                        const held = isHeldOption(c, versatileHeldCantrips)
                        const picked = Array.isArray(versatileChoices.cantrips) ? versatileChoices.cantrips : []
                        const checked = picked.includes(c)
                        return (
                          <SpellPickRow key={c} spell={catalogSpellRow(spellsData, c)} held={held} checked={checked}
                            inputStyle={{ width: 'auto', flex: '0 0 auto', margin: 0 }} atLimit={!checked && picked.length >= 2}
                            onToggle={() => toggleVersatileMulti('cantrips', c, 2)} />
                        )
                      })}
                    </div>
                    <label style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>
                      Level-1 spell (choose 1)
                    </label>
                    <select
                      className="select"
                      value={versatileChoices.level1_spell || ''}
                      onChange={e => setVersatileChoice('level1_spell', e.target.value)}
                    >
                      <option value="">Choose a spell…</option>
                      {versatileLevel1Options.map(s => {
                        const held = isHeldOption(s, versatileHeldSpells)
                        return (
                          <option key={s} value={s} disabled={held}>{held ? `${s} — already granted` : s}</option>
                        )
                      })}
                    </select>
                    {/* creator-round-3 item 9: the chosen spell's description, as on Stage 3. */}
                    {versatileChoices.level1_spell && catalogSpellRow(spellsData, versatileChoices.level1_spell).description && (
                      <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
                        {catalogSpellRow(spellsData, versatileChoices.level1_spell).description}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {versatileFeatKey === 'energy_affinity' && (
              <div style={{ marginTop: 6 }}>
                <label style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>
                  Affinity (choose 1)
                </label>
                <select
                  className="select"
                  value={versatileChoices.affinity || ''}
                  onChange={e => setVersatileChoice('affinity', e.target.value)}
                >
                  <option value="">Choose an affinity…</option>
                  <option value="mind">Mind — psychic resistance + Mind Sliver</option>
                  <option value="soul">Soul — radiant resistance + Sacred Flame</option>
                  <option value="death">Death — necrotic resistance + Toll the Dead</option>
                </select>
              </div>
            )}

            {versatileFeatKey === 'musician' && (
              <div style={{ marginTop: 6 }}>
                <span style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>Instruments (choose 3)
                </span>
                {(resolveChoiceOptions({ options: 'any_instrument' }) || []).map(o => (
                  <label key={o.value} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '4px 0' }}>
                    <input type="checkbox" style={{ width: 'auto', flex: '0 0 auto', margin: 0 }} checked={Array.isArray(versatileChoices.instruments) && versatileChoices.instruments.includes(o.value)} onChange={() => toggleVersatileMulti('instruments', o.value, 3)} /> {o.label || o.value}
                  </label>
                ))}
              </div>
            )}

            {versatileFeatKey === 'skilled' && (
              <div style={{ marginTop: 6 }}>
                <span style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>Skills or tools (choose 3)
                </span>
                {(resolveChoiceOptions({ options: 'any_skill_or_tool' }) || []).map(o => (
                  <label key={o.value} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '4px 0' }}>
                    <input type="checkbox" style={{ width: 'auto', flex: '0 0 auto', margin: 0 }} checked={Array.isArray(versatileChoices.skills_or_tools) && versatileChoices.skills_or_tools.includes(o.value)} onChange={() => toggleVersatileMulti('skills_or_tools', o.value, 3)} /> {o.label || o.value}
                  </label>
                ))}
              </div>
            )}

            {versatileFeatKey === 'crafter' && (
              <div style={{ marginTop: 6 }}>
                <span style={{ display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '14px 0 6px' }}>Artisan&apos;s tools (choose 3)
                </span>
                {(resolveChoiceOptions({ options: 'any_artisan_tool' }) || []).map(o => (
                  <div key={o.value} style={{ margin: '6px 0' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: 0 }}>
                      <input type="checkbox" style={{ width: 'auto', flex: '0 0 auto', margin: 0 }} checked={Array.isArray(versatileChoices.artisan_tools) && versatileChoices.artisan_tools.includes(o.value)} onChange={() => toggleVersatileMulti('artisan_tools', o.value, 3)} /> {o.label || o.value}
                    </label>
                    {/* creator-round-3 item 3: what the tool is for. */}
                    {o.description && <div style={{ fontSize: 14, lineHeight: 1.45, color: 'var(--ink-2)', margin: '2px 0 0 26px' }}>{o.description}</div>}
                  </div>
                ))}
              </div>
            )}
          </Field>
        )}
      </div>

      <div className="card" hidden={!show('variant')}>
        {variants.length > 0 && (
          <Field
            label={variantRequired ? `${variantLabel} (required)` : 'Variant (optional)'}
            help={variantRequired
              ? 'A branch of your people, with magic of its own. You must choose one.'
              : `A branch of your people, with traits of its own. Leave it unpicked to be ${currentEntry?.name || 'your species'} without a variant; click a chosen variant again to unpick it.`}
            locked={isHandoff}
            lockTag="From the Prelude"
          >
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div className="cr-cardlist" style={{ flex: '2 1 320px' }}>
              {sortedVariants.map(v => (
                <button
                  key={v.name}
                  type="button"
                  className={`pick ${subrace === v.name ? 'on' : ''}`}
                  aria-pressed={subrace === v.name}
                  disabled={speciesSettled || speciesDeferred}
                  onClick={() => set({ ...state, subrace: subrace === v.name && !variantRequired ? '' : v.name, ancestry_feat_id: null, ancestry_feat_choices: {}, speciesChoices: {}, languageChoices: [] })}
                  onMouseEnter={() => setHoveredVariant(v.name)}
                  onMouseLeave={() => setHoveredVariant('')}
                  onFocus={() => setHoveredVariant(v.name)}
                  onBlur={() => setHoveredVariant('')}
                  title={speciesDeferred || subrace === v.name ? undefined : v.description}
                  aria-label={speciesDeferred ? `${v.name} — ${speciesDeferredNote}` : v.name}
                  style={speciesDeferred ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
                >
                  <span className="name">{v.name}</span>
                  <span>{v.description}</span>
                </button>
              ))}
            </div>
            {/* creator-polish-round-2 B.5: the dragonmark explainer sits beside
                the variants, only while a mark is chosen or pointed at. */}
            {markPanel && (
              <aside className="help" style={{ fontStyle: 'normal', flex: '1 1 200px', margin: 0, padding: '10px 14px', border: '1px solid var(--rule, #888)', borderRadius: 8 }}>
                <strong>Dragonmarks.</strong> A dragonmark is a magical sigil that appears on the skin of certain
                bloodlines and grants innate magic. {markPanel.house
                  ? `${markPanel.mark} ties you to House ${markPanel.house}, the dragonmarked house that bears it.`
                  : `${markPanel.mark} ties you to the dragonmarked house that bears it.`}
              </aside>
            )}
            </div>
            {selectedVariant && (
              <div className="help cr-panel">
                <strong>{selectedVariant.name}.</strong>
                {shownTraits.added.length > 0 && (
                  <>
                    <div style={{ marginTop: 6 }}>It adds:</div>
                    <ul className="cr-traits" style={{ margin: '4px 0 0' }}>
                      {shownTraits.added.map(traitLine)}
                    </ul>
                  </>
                )}
                {selectedVariant.replaces === null && (
                  <div>This list doesn&apos;t say which base traits this variant replaces, so nothing is filled in for it.</div>
                )}
              </div>
            )}
          </Field>
        )}

      </div>

      <div className="card" hidden={!show('species', 'variant')}>
        <SpeciesChoicePickers
          slots={choiceSlots}
          choices={state.speciesChoices || {}}
          onChange={setSpeciesChoice}
          lockedChoices={mode === 'edit' ? storedChoices : null}
        />
      </div>

      <div className="card" hidden={!show('home')}>
        <Field
          label="Where are you from?"
          help="The world that shaped you. It remains part of who you are, however far into the Realms you wander."
        >
          <OptionCardList
            ariaLabel="Homeland"
            items={[
              ...ORIGIN_SETTINGS.map(s => ({ value: s, label: s, description: settingDescription(s) })),
              { value: OTHER_SETTING_VALUE, label: 'Another setting…' },
            ]}
            selected={state.origin_setting ? [state.origin_setting] : []}
            onToggle={value => {
              const next = value === state.origin_setting ? '' : value
              setRegionOtherOpen(false)
              setExplanationOtherOpen(false)
              set({ ...state, origin_setting: next, origin_setting_custom: next === '__other__' ? state.origin_setting_custom : '' })
            }}
          />
        </Field>

        {state.origin_setting === '__other__' && (
          <Field
            label={<span>Which setting?</span>}
            help="Typed exactly as you write it — the DM reads this name and treats it as a real setting, so use the name it is known by."
          >
            <input
              type="text"
              className="input"
              value={state.origin_setting_custom || ''}
              onChange={e => set({ ...state, origin_setting_custom: e.target.value })}
              maxLength={64}
              placeholder="e.g. Eberron"
            />
          </Field>
        )}

        <Field
          label="Region"
          help={`The land where you grew up or made your home. ${regionMode === 'dropdown' ? (showRegionCustomInput ? 'Typed exactly as you write it — the DM reads this and treats it as a real place.' : 'Pick a region — or Other to type your own.') : 'Type your own. The examples are only examples.'}`}
        >
          {regionMode === 'dropdown' ? (
            <>
              <select
                className="select"
                value={showRegionCustomInput ? OTHER_REGION_VALUE : (state.origin_region || '')}
                onChange={e => {
                  if (e.target.value === OTHER_REGION_VALUE) {
                    setRegionOtherOpen(true)
                    set({ ...state, origin_region: '' })
                  } else {
                    setRegionOtherOpen(false)
                    set({ ...state, origin_region: e.target.value })
                  }
                }}
              >
                <option value="">Choose a region…</option>
                {settingRegions.map(r => (
                  <option key={r.name} value={r.name}>{r.name}</option>
                ))}
                <option value={OTHER_REGION_VALUE}>Other… (type your own)</option>
              </select>
              {selectedRegion && (
                <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                  {selectedRegion.description}
                </div>
              )}
              {showRegionCustomInput && (
                <input
                  type="text"
                  className="input"
                  style={{ marginTop: 8 }}
                  value={state.origin_region || ''}
                  onChange={e => set({ ...state, origin_region: e.target.value })}
                  maxLength={96}
                  placeholder="e.g. Baldur's Gate"
                />
              )}
            </>
          ) : (
            <input
              type="text"
              className="input"
              value={state.origin_region || ''}
              onChange={e => set({ ...state, origin_region: e.target.value })}
              maxLength={96}
              placeholder="e.g. Sword Coast"
            />
          )}
        </Field>

        {outsideFR && (
        <Field
          label={<span>How did you come to be in the Forgotten Realms? (required)</span>}
          help={showExplanationCustomInput ? 'Write your arrival in a sentence or two — the DM reads this and will work it into your adventure.' : 'Pick how you arrived — or Other to write your own.'}
        >
              <select
                className="select"
                value={showExplanationCustomInput ? OTHER_ARRIVAL_VALUE : (state.origin_explanation || '')}
                onChange={e => {
                  if (e.target.value === OTHER_ARRIVAL_VALUE) {
                    setExplanationOtherOpen(true)
                    set({ ...state, origin_explanation: '' })
                  } else {
                    setExplanationOtherOpen(false)
                    set({ ...state, origin_explanation: e.target.value })
                  }
                }}
              >
                <option value="">Choose how you arrived…</option>
                {ARRIVAL_OPTIONS.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
                <option value={OTHER_ARRIVAL_VALUE}>Other… (write your own)</option>
              </select>
              {showExplanationCustomInput && (
                <textarea
                  className="input"
                  style={{ marginTop: 8 }}
                  value={state.origin_explanation || ''}
                  onChange={e => set({ ...state, origin_explanation: e.target.value })}
                  maxLength={500}
                  rows={3}
                  placeholder="Write your arrival in a sentence or two — the DM reads this and will work it into your adventure."
                />
              )}
        </Field>
        )}
      </div>

      <div className="card" hidden={!show('name')}>
        <div className="field-row three">
          <Field
            label={<span>First name</span>}
            help="Required."
          >
            <input
              type="text"
              className="input"
              value={state.first_name || ''}
              onChange={e => set({ ...state, first_name: e.target.value })}
              maxLength={64}
              placeholder="—"
            />
          </Field>
          <Field
            label={<span>Last name</span>}
            help="Some peoples don't use family surnames. Leave blank if that fits."
          >
            <input
              type="text"
              className="input"
              value={state.last_name || ''}
              onChange={e => set({ ...state, last_name: e.target.value })}
              maxLength={64}
              placeholder="—"
            />
          </Field>
          <Field
            label={<span>Nickname</span>}
            help="If you have one — what people call you informally."
          >
            <input
              type="text"
              className="input"
              value={state.nickname || ''}
              onChange={e => set({ ...state, nickname: e.target.value })}
              maxLength={32}
              placeholder="—"
            />
          </Field>
        </div>

        <Field
          label="Gender"
          help="How people in the world refer to you."
          locked={isHandoff}
          lockTag="From the setup wizard"
        >
          <div className="chips">
            {['Female', 'Male'].map(g => (
              <button
                key={g}
                type="button"
                className={`chip ${state.gender === g ? 'on' : ''}`}
                disabled={isHandoff}
                onClick={() => set({ ...state, gender: g })}
              >
                {g}
              </button>
            ))}
          </div>
        </Field>

        <Field
          label={<span>Avatar (optional)</span>}
          help="Optional. Upload an image to represent your character."
        >
          <input type="file" accept="image/*" onChange={handleAvatarUpload} />
          {state.avatarPreview && (
            <div style={{ marginTop: 10 }}>
              <img src={state.avatarPreview} alt="Avatar preview" style={{ maxWidth: 120, maxHeight: 120, borderRadius: 8 }} />
            </div>
          )}
          {avatarError && <div className="help" style={{ color: 'var(--cr-danger, #c0392b)' }}>{avatarError}</div>}
        </Field>
      </div>

      <div className="card" hidden={!show('feat')}>
        <Field
          label="Ancestry feat"
          help="An ancestry feat is a small talent that comes with your ancestry. Your species decides which ones you can choose."
          locked={isHandoff}
          lockTag="From the Prelude"
        >
          {isHandoff ? (
            <div className="pick locked" style={{ display: 'block', marginTop: 4 }}>
              <div className="name">
                {selectedFeat?.feat_name
                  || payload?.ancestry_feat_name
                  || (featsLoading ? 'Loading…' : prettifyFeatId(featId) || '—')}
              </div>
              {(selectedFeat?.description || payload?.ancestry_feat_description) && (
                <div className="sub" style={{ marginTop: 6, textTransform: 'none', letterSpacing: 0, fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 16, color: 'var(--ink-2)' }}>
                  {selectedFeat?.description || payload?.ancestry_feat_description}
                </div>
              )}
            </div>
          ) : (
            <>
              {!featSelectable || feats.length === 0 ? (
                <div className="help">
                  {mixed
                    ? (mixedParents.filter(Boolean).length !== 2
                      ? 'Pick two parent species first…'
                      : (featsLoading ? 'Loading…' : ''))
                    : !raceId
                      ? 'Pick a species first…'
                      : (featsLoading ? 'Loading…' : '')}
                </div>
              ) : (
                <>
                  {/* Randomize (creator-polish item 5): ancestry is not
                      chosen, so the player may let fate pick. The pick
                      lands as the ordinary selection, tagged "chosen by
                      fate", before anything is committed; Roll again
                      draws a different feat, and clicking any feat in
                      the list replaces it. */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '6px 0' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const pool = feats.filter(x => x.id !== featId)
                        const from = pool.length ? pool : feats
                        const pick = from[Math.floor(Math.random() * from.length)]
                        setFateFeatId(pick.id)
                        set({ ...state, ancestry_feat_id: pick.id, ancestry_feat_choices: {} })
                      }}
                    >
                      {fateFeatId && fateFeatId === featId ? 'Roll again' : 'Let fate choose'}
                    </button>
                    {fateFeatId && fateFeatId === featId && (
                      <span className="help" style={{ fontStyle: 'normal', margin: 0 }}>
                        Chosen by fate: <strong>{selectedFeat?.feat_name || prettifyFeatId(featId)}</strong>. Roll again, or pick another below.
                      </span>
                    )}
                  </div>
                  <OptionCardList
                    ariaLabel="Ancestry feats"
                    items={feats.map(x => ({ value: x.id, label: x.feat_name, description: spellOut(x.description || x.desc) }))}
                    selected={featId ? [featId] : []}
                    onToggle={id => {
                      setFateFeatId(null)
                      set({ ...state, ancestry_feat_id: id === featId ? '' : id, ancestry_feat_choices: {} })
                    }}
                  />
                </>
              )}
              {speciesDeferred && raceId && (
                <div className="help">{speciesDeferredNote} — no ancestry feat can be picked for this species yet.</div>
              )}
              {featsLoaded && feats.length === 0 && raceId && !speciesDeferred && computeAncestryListId(raceId, subrace) && (
                <div className="help">No feat list exists for this species yet — you can continue without one, and Review will not block on it.</div>
              )}
              {mixed && featsLoaded && feats.length === 0 && mixedParents.filter(Boolean).length === 2 && (
                <div className="help">No feat list exists for these parents yet — you can continue without one, and Review will not block on it.</div>
              )}
              {selectedFeat && (
                <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                  {spellOut(selectedFeat.description || selectedFeat.desc)}<Tip text={glossaryFor(selectedFeat.description || selectedFeat.desc)} label="What these terms mean" />
                </div>
              )}
            </>
          )}
        </Field>

        {/* Generic feat subchoices: rendered only when the fetched feat
            actually carries a choices array (each {id, label, options}).
            Nothing is invented for feats without one. Sentinel options
            ("any_language", "any_skill", ...) expand to real lists via
            resolveChoiceOptions — the route serves them verbatim, and the
            old renderer threw .map on the raw string. A choice too
            open-ended for a dropdown (cantrip / freeform spell picks)
            renders as a text input instead, as the old wizard did.
            Language options the species already knows render grayed out
            and disabled, never hidden — the player sees what they already
            have instead of re-picking it. Skill/tool options gray out
            the same way against the structured species grants (when the
            registry serves them); trait prose is never parsed into pick
            data. A choice with count > 1 (Traveler's Tongue grants two
            languages) renders one control per pick and stores an ARRAY
            of that many distinct values — a pick in one slot is
            excluded from the sibling slots, so the two can never be
            the same. */}
        {selectedFeat?.choices?.map(choice => {
          const options = resolveChoiceOptions(choice)
          // choice.count was never read before this (item 2): a count-2
          // choice rendered one control and stored one value. A count-1
          // choice stores a single string, exactly as before; a
          // count>1 choice stores an array of distinct values.
          const count = choiceCountOf(choice)
          const raw = (state.ancestry_feat_choices || {})[choice.id]
          const values = normalizeChoiceValues(raw, count)
          const setChoice = value => set({ ...state, ancestry_feat_choices: { ...(state.ancestry_feat_choices || {}), [choice.id]: value } })
          const setChoiceAt = (slot, value) => {
            // A count-1 choice stores a single string, exactly as
            // before — only count>1 choices store an array.
            if (count === 1) { setChoice(value); return }
            const next = [...values]
            // A freeform duplicate of another slot is ignored, never
            // stored twice (the selects exclude sibling picks outright).
            if (value && values.some((v, j) => j !== slot && v && String(v).toLowerCase() === String(value).toLowerCase())) return
            next[slot] = value
            setChoice(next.filter(v => v != null && String(v).trim() !== ''))
          }
          // Held values for this choice type: species languages for a
          // language pick, species-granted skills/tools for skill/tool
          // picks. A held option renders disabled, never hidden.
          const heldValues = choice.type === 'language'
            ? [...(currentEntry?.languages || [])]
            : heldValuesForChoice(choice, currentEntry, subrace, state.speciesChoices)
          // creator-polish item 5: when every option has its own
          // description (skills, languages, tools), show them all as a
          // comparable list instead of a dropdown.
          const listed = Array.isArray(options) && options.length > 0 && options.every(o => o.description)
          const picked = values.filter(v => v != null && String(v).trim() !== '')
          const renderSelect = (slot) => (
            <select
              key={slot}
              className="select"
              style={slot > 0 ? { marginTop: 8 } : undefined}
              value={values[slot]}
              onChange={e => setChoiceAt(slot, e.target.value)}
            >
              <option value="">Choose…</option>
              {options
                .filter(o => !values.some((v, j) => j !== slot && v && String(v).toLowerCase() === String(o.value).toLowerCase()))
                .map(o => {
                  const held = isHeldOption(o.value, heldValues)
                  return (
                    <option key={o.value} value={o.value} disabled={held}>
                      {held ? `${o.label || o.value} — already known` : (o.label || o.value)}
                    </option>
                  )
                })}
            </select>
          )
          const renderText = (slot) => (
            <input
              key={slot}
              type="text"
              className="input"
              style={slot > 0 ? { marginTop: 8 } : undefined}
              value={values[slot]}
              placeholder="Type the name…"
              onChange={e => setChoiceAt(slot, e.target.value)}
            />
          )
          return (
            <Field
              key={choice.id}
              label={choice.label || choice.id}
              help="This choice shapes exactly what your ancestry feat grants you."
            >
              {listed ? (
                <>
                  <OptionCardList
                    ariaLabel={choice.label || choice.id}
                    items={options.map(o => {
                      const held = isHeldOption(o.value, heldValues)
                      const full = !picked.some(v => String(v).toLowerCase() === String(o.value).toLowerCase()) && picked.length >= count && count > 1
                      return { value: o.value, label: o.label || o.value, description: o.description, disabled: held || full, note: held ? 'already known' : 'all picks made' }
                    })}
                    selected={picked}
                    onToggle={value => {
                      const has = picked.some(v => String(v).toLowerCase() === String(value).toLowerCase())
                      if (has) setChoice(count === 1 ? '' : picked.filter(v => String(v).toLowerCase() !== String(value).toLowerCase()))
                      else if (count === 1) setChoice(value)
                      else if (picked.length < count) setChoice([...picked, value])
                    }}
                  />
                  {count > 1 && <div className="help">Pick {count} — each one different.</div>}
                </>
              ) : count === 1 ? (
                options === null ? renderText(0) : renderSelect(0)
              ) : (
                <>
                  {values.map((_, slot) => (options === null ? renderText(slot) : renderSelect(slot)))}
                  <div className="help">Pick {count} — each one different.</div>
                </>
              )}
              {/* creator-round-3 item 3: the chosen option's description
                  (artisan's tools under Clan's Craft, and any other tool
                  choice) shows under the picker — a native select has no
                  per-option slot. */}
              {!listed && Array.isArray(options) && values.filter(Boolean).map(v => {
                const o = options.find(x => String(x.value).toLowerCase() === String(v).toLowerCase())
                return o?.description ? (
                  <div key={`desc-${v}`} className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
                    <strong>{o.label || o.value}:</strong> {o.description}
                  </div>
                ) : null
              })}
            </Field>
          )
        })}
      </div>

      {(validation.blocking.length > 0 || validation.needed.length > 0) && (
        <div className="card">
          {validation.blocking.length > 0 && (
            <div style={{ padding: '12px 16px', background: 'rgba(231, 76, 60, 0.08)', border: '1px solid #e74c3c', color: 'var(--cr-danger, #c0392b)', fontFamily: 'var(--serif)', fontSize: 15 }}>
              Before continuing: {validation.blocking.join(' ')}
            </div>
          )}
          {validation.needed.length > 0 && (
            <div className="help" style={{ marginTop: 10 }}>
              Still needed before Review (not blocking this stage): {validation.needed.join(', ')}.
            </div>
          )}
        </div>
      )}
    </>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { organizationNotThere, unheardOfGroup } from '../../data/realmsOrganizations.js'
import Tip from './Tooltip.jsx'
import { glossaryFor } from './glossary.js'
import classesData from '../../data/classes.json'
import { featCantrips as arcaneCantrips, featPicksMade } from '../../data/featMagic.js'
import { energyAffinityCantrip, themeFeatHeld } from './mixedAncestry.js'
import { buildStage1ProgressBody, isMagicInitiateOriginFeat, saveStage1Progress, saveStage1LocalDraft } from './stage1Persistence.js'
import { cantripsKnownFor, knownCountFor, preparedCountFor, spellcastingAbilityForClass } from './spellCatalogFallback.js'
import { validateStage1 } from './stage1Validation.js'
import { isOutsideFR, resolveOriginSetting } from './speciesAdapter.js'
import { isMixedAncestry, mixedAncestrySaveRecord } from './mixedAncestry.js'
import { SPELLBOOK_START_SIZE } from '../spellbookHelpers.js'
import {
  ABILITIES, abilityModifier, finalForAbility,
  resolveSpeciesASI, resolveThemeASI, scoresComplete
} from './Stage4AbilitiesSkillsSpells.jsx'
import { armorEntryFor, computedGold, deriveLevel1Stats, goldOptionBaseline, isShieldItem, normalizePackageData, selectedFixedItems } from './Stage5GearStory.jsx'
import { themeLocationOptions } from './themeLocation.js'
import { asksFor, pathChoicesOnGear } from './ThemePathChoices.jsx'
import { gearWords, themeGear, themePickProblems } from '../../data/themePicks.js'

import { packageItemLines } from './reviewText.js'
import spellsData from '../../data/spells.json' with { type: 'json' }
import featsData from '../../data/feats.json' with { type: 'json' }
import generatedCatalog from '../../data/spellCatalog.generated.json' with { type: 'json' }
import { reviewSpellRow, spellDescriptionText, spellFactsLine } from './spellBlurb.js'
import { chosenGrants, choiceSlotsFor, dragonTypeByKey, slotPicks } from '../../data/speciesChoices.js'
import { dragonTraitText, innateFor, mixedTraitSpells, mixedTraitText, traitSpells } from '../../data/traitDetails.js'
import TraitNotes from './TraitNotes.jsx'
import { normalizeGender } from '../../data/genders.js'
import { SKILLS, skillKey } from '../../data/references.js'


/**
 * Creator-next Stage 6 — Review & Commit (2026-11-07).
 *
 * Plan Page 12: the last look, with nowhere to hide a mistake. Sections
 * with an Edit jump per section; validation grouped by stage with a jump
 * button each, in plain words; one server-validated commit that flips
 * creation_phase to 'active'. Submit does NOT start play — on success
 * the shell's onCommitted fires; for a new character HomeFlow hands it
 * to App's handleCharacterCreated, which opens campaign setup
 * (campaign-start-flow 2026-12-21); an edit returns to the roster.
 *
 * What this page does NOT do:
 * - Heirloom: deferred, no picker, no design (Stage 5 header). No
 *   heirloom section renders here; nothing is invented for it.
 * - Distinguishing features: the column EXISTS (migration 060)
 *   and the commit accepts + persists it when sent, never requires
 *   it — the client simply does not collect it in Review yet, so it
 *   is not shown and not asked for. A field can be added later with
 *   no server work.
 * - Local-only fields (fightingStyle, subclassChoices, cantrips):
 *   collected in the creator since the 2026-11-07 follow-up and sent
 *   on every draft save + the commit (fighting_style 058,
 *   subclass_choices_json 103, known_cantrips 001 — see
 *   buildStage1ProgressBody). Fighting style and subclass choices are
 *   SHOWN here from the draft. Granted cantrips are derived at render
 *   (same rule as Stage 2), never stored. Class cantrips known ARE
 *   picked on Stage 2 now — the class count is shown beside the
 *   picks, and the picks ride the commit body as the full final list
 *   (class picks + granted + species choices).
 * - Spell-count / skill-pick-count validation is the SERVER's at
 *   commit: the client checks what it can honestly check (scores
 *   placed, languages present, required picks made) and a server 400
 *   surfaces here as a field-named error with a stage jump. The
 *   client never blocks on a count it cannot derive.
 *
 * Commit contract: body = buildStage1ProgressBody(state, themes) + creator
 * marker + class/subclass + creation_phase 'active'; success returns
 * the committed row. If the character has no row yet (fresh create
 * that never advanced), the draft is saved first via the existing
 * path, then committed. The commit route exists live (POST
 * /api/character/:id/commit, landed 2026-11-07) — a 404 now means
 * the character id itself is unknown, and there is no PUT fallback:
 * a 400 shows the field-named error and stays on Review.
 *
 * Edit mode (mode === 'edit'): the Page 1 preservation rule is shown
 * in one line before commit — definition only, earned progression
 * (level, XP, inventory, gold) preserved except the CON-driven HP
 * recalculation. The commit body in edit mode strips the gear picks
 * (gear_choice / package_id / package_picks) so the server never
 * re-derives starting inventory/gold over earned gear; the commit
 * always targets the existing id and never POSTs a second row.
 *
 * A section carries a <Tip> only where its lines do not already say
 * it (tooltip-rewrite; see Tooltip.jsx). Dedup rule
 * (Zach, 2026-11-05, LOCKED): shown where it applies — a proficiency
 * granted twice becomes a replacement pick of the same type, never a
 * stack, never a boost; the readout lists the final deduped lists.
 */

const ABILITY_FULL = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }
const STAGE_NAMES = ['Origin', 'Class', 'Past', 'Abilities', 'Gear & Story']

function prettify(id) {
  if (!id) return ''
  return String(id).split(/[_-]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function classList() {
  const src = classesData
  const list = Array.isArray(src)
    ? [...src]
    : Object.entries(src).map(([id, c]) => ({ id, ...c }))
  return list
}

export function classRecordFor(classId) {
  if (!classId) return null
  return classList().find(c => c.id === classId) || null
}

/**
 * Class level for the fighting-style check: the entry for this class
 * in class_levels when present (a paladin 1 / rogue 1 has paladin
 * level 1 even though the row total is 2), else the row total, else 1.
 * Twin of classLevelFor in Stage2ClassCalling.jsx — same shape +
 * fallback as the server's paladin PUT block and
 * wizardLevelFromClassLevels, so Review agrees with the server §13
 * gate. Kept inline here (not imported from Stage 2) so this file's
 * esbuild bundle stays self-contained for the pure-helper tests.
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

function themeOf(themes, themeId) {
  const list = Array.isArray(themes) ? themes : (Array.isArray(themes?.themes) ? themes.themes : null)
  if (!list || !themeId) return null
  return list.find(t => t.id === themeId) || null
}

function l1AbilityOf(theme) {
  const list = Array.isArray(theme?.abilities) ? theme.abilities : []
  return list.find(a => a?.tier === 1) || list[0] || null
}

function featKeyOf(theme) {
  const raw = theme?.origin_feat ?? theme?.origin_feat_key ?? theme?.feat ?? ''
  return String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
}

function featNameOf(theme) {
  return theme?.origin_feat_name || theme?.feat_name || prettify(featKeyOf(theme)) || ''
}

/** "Origin: <setting> — <region> — <explanation>", dropping empty parts. */
export function formatOriginLine(state) {
  const setting = resolveOriginSetting(state.origin_setting, state.origin_setting_custom)
  const city = setting === 'Forgotten Realms' ? (state.homeCity || '').trim() : ''
  const parts = [setting, (state.origin_region || '').trim(), city, (state.origin_explanation || '').trim()].filter(Boolean)
  return parts.length ? `Origin: ${parts.join(' — ')}` : 'Origin: not picked yet'
}

function mixedLabel(state) {
  const rec = mixedAncestrySaveRecord(state.mixedAncestry)
  if (!rec) return ''
  return `Mixed Ancestry (${(rec.parents || []).map(prettify).join(' / ')})`
}

/**
 * Score breakdown, derived the same way Stage 4 computes it — do NOT
 * invent a second scores formula. base + species fixed + choice pick
 * + theme = final, per ability. Only the base tops out at 18; the
 * bonuses can take a final above it. Mixed
 * ancestry: species ASI is 0 (the Stage 4 arithmetic is skipped for
 * mixed server-side; the theme ASI still applies on top of the 0).
 * Returns { rows, complete } — rows carry base/species/
 * choice/theme/final/mod, final null while the base is unplaced.
 */
export function deriveScoreBreakdown(state, speciesEntry, theme) {
  const mixed = isMixedAncestry(state)
  const speciesASI = mixed ? { fixed: {}, choice: 0 } : resolveSpeciesASI(speciesEntry, state.subrace)
  const themeASI = resolveThemeASI(theme)
  const method = state.generation_method || 'point_buy'
  const baseScores = state.base_scores || {}
  const choiceCount = speciesASI.choice || 0
  const rawPicks = state.ability_choice_picks || {}
  const choicePicks = {}
  if (choiceCount) {
    for (const ab of ABILITIES) {
      if (rawPicks[ab] && Object.keys(choicePicks).length < choiceCount) choicePicks[ab] = 1
    }
  }
  const rows = ABILITIES.map(ab => {
    const base = method === 'point_buy' ? (baseScores[ab] ?? 8) : baseScores[ab]
    const placed = baseScores[ab] != null
    const final = finalForAbility(ab, base, speciesASI.fixed, choicePicks, themeASI)
    return {
      ab,
      name: ABILITY_FULL[ab],
      base: placed ? baseScores[ab] : null,
      species: speciesASI.fixed[ab] || 0,
      choice: choicePicks[ab] || 0,
      theme: themeASI[ab] || 0,
      final,
      mod: abilityModifier(final),
      placed
    }
  })
  return {
    rows,
    complete: scoresComplete(baseScores)
  }
}

/** One trait entry, string or object shape — never crash on either. */
export function renderTrait(t) {
  if (t == null) return null
  if (typeof t === 'string') return { name: t, note: '' }
  if (typeof t === 'object') {
    return {
      name: t.name || t.trait || '',
      note: t.description || t.mechanics || t.text || ''
    }
  }
  return { name: String(t), note: '' }
}

/**
 * Granted spells + cantrips, derived at render the same way Stages 2
 * and 4 derive them (species innate, dragonmark, subclass grants,
 * feat cantrips, Magic Initiate). Returns { cantrips: [{spell, source}],
 * spells: [{name, level, source}] }. Pending pick-one grants render as
 * text items with source 'pending' — a choice the player has not made
 * yet, never a filled-in spell.
 */
export function grantedSpells(state, { speciesEntry = null, subclassesByClass = null, featCantrips = [] } = {}) {
  const selectedVariant = speciesEntry?.variants?.find(v => v.name === state.subrace) || null
  const innate = selectedVariant?.innateSpells?.length
    ? selectedVariant.innateSpells
    : (speciesEntry?.innateSpells || [])
  const cantrips = []
  const spells = []
  const seenC = new Set()
  const seenS = new Set()
  const pushC = (spell, source) => {
    const key = String(spell || '').toLowerCase().trim()
    if (!key || seenC.has(key)) return
    seenC.add(key)
    cantrips.push({ spell, source })
  }
  const pushS = (name, level, source) => {
    const key = String(name || '').toLowerCase().trim()
    if (!key || seenS.has(key)) return
    seenS.add(key)
    spells.push({ name, level, source })
  }
  for (const s of innate) {
    if (!s) continue
    if (s.choose) {
      pushC(`Choose ${s.choose} cantrip${s.choose === 1 ? '' : 's'}${s.class ? ` from the ${s.class} list` : ''} — not picked yet`, 'pending')
      continue
    }
    if (s.name && s.level === 0) pushC(s.name, 'species')
    else if (s.name && s.level >= 1) pushS(s.name, s.level, 'species')
  }
  const marks = selectedVariant?.markSpells?.length
    ? selectedVariant.markSpells
    : (speciesEntry?.markSpells || [])
  for (const s of marks) {
    if (typeof s === 'string') pushS(s, 1, 'dragonmark')
    else if (s?.name) pushS(s.name, s.level ?? 1, 'dragonmark')
  }
  const subs = subclassesByClass && state.classId ? (subclassesByClass[state.classId] || []) : []
  const subEntry = subs.find(s => s.name === state.subclassName) || null
  for (const c of (Array.isArray(subEntry?.grantedCantrips) ? subEntry.grantedCantrips : [])) pushC(c, 'subclass')
  const choiceCantrips = Object.entries(state.subclassChoices || {})
    .filter(([k]) => k.toLowerCase().includes('cantrip'))
    .flatMap(([, v]) => (Array.isArray(v) ? v : [v]).filter(Boolean))
  for (const c of choiceCantrips) pushC(c, 'subclass choice')
  for (const f of (Array.isArray(featCantrips) ? featCantrips : [])) {
    pushC(typeof f === 'string' ? f : f?.name, 'feat')
  }
  if (isMagicInitiateOriginFeat(state.originFeat)) {
    const miSpell = (state.originFeatChoices || {}).level1_spell || (state.originFeatChoices || {}).spell
    if (typeof miSpell === 'string' && miSpell.trim()) pushS(miSpell.trim(), 1, 'origin feat (Magic Initiate)')
    for (const c of (Array.isArray((state.originFeatChoices || {}).cantrips) ? state.originFeatChoices.cantrips : [])) {
      if (typeof c === 'string' && c.trim()) pushC(c.trim(), 'origin feat (Magic Initiate)')
    }
  }
  // The other origin feats that give a cantrip, counted here so the list Review asks for is the one the server does.
  if (state.versatileFeat === 'energy_affinity') pushC(energyAffinityCantrip(state.versatileFeatChoices), 'versatile feat')
  for (const c of arcaneCantrips(themeFeatHeld(state), state.originFeatChoices)) pushC(c, 'origin feat')
  for (const c of arcaneCantrips(state.versatileFeat, state.versatileFeatChoices)) pushC(c, 'versatile feat')
  // Versatile Magic Initiate (human Versatile slot): the server
  // supplies its cantrips from versatile_feat_choices alongside the
  // origin slot's, so the client must grant them here too — otherwise
  // a Versatile-MI caster's final cantrip list could never include
  // them and the commit would refuse. Same shape as the origin slot.
  if (isMagicInitiateOriginFeat(state.versatileFeat)) {
    const miSpell = (state.versatileFeatChoices || {}).level1_spell || (state.versatileFeatChoices || {}).spell
    if (typeof miSpell === 'string' && miSpell.trim()) pushS(miSpell.trim(), 1, 'versatile feat (Magic Initiate)')
    for (const c of (Array.isArray((state.versatileFeatChoices || {}).cantrips) ? state.versatileFeatChoices.cantrips : [])) {
      if (typeof c === 'string' && c.trim()) pushC(c.trim(), 'versatile feat (Magic Initiate)')
    }
  }
  return { cantrips, spells }
}

/**
 * Cantrip completeness, mirroring the server's stage6CheckCantrips
 * presence rule (server/routes/character.js §16). The stored list
 * (state.knownCantrips) is the FINAL list — class picks + granted +
 * species-choice picks — so the expected length is the sum of the
 * three sources. Returns { classCount, grantedCount, pendingTotal,
 * expected, actual, required, skipCount, complete }.
 * - classCount: the L1 class pick count — the generated catalog's
 *   cantripsKnownFor (server-derived) with classes.json as fallback.
 * - grantedCount: real granted cantrips; the 'Choose N…' pending
 *   text items (source 'pending') are excluded — they are the
 *   pendingTotal, not grants.
 * - pendingTotal: species pending choices (innate `choose` entries).
 * - skipCount: the server skips the exact count for mixed ancestry
 *   and for any subclass with a pending cantrip choice phrase. The
 *   client cannot parse the free-form phrase, so it skips on the two
 *   shapes it CAN see: every magus (all six societies carry the
 *   same 'chosen from the society list' phrase) and an unpicked
 *   cantrip-named subclass choice. With skipCount only presence is
 *   enforced — the picker still caps at exactly N, so the visible
 *   behavior is identical: pick the N the picker offers.
 * - required: any source applies (class count, a grant, or a pending
 *   choice) — the presence rule fires on any of the three.
 */
export function cantripCompleteness(state, ctx = {}) {
  const { speciesEntry = null, subclassesByClass = null } = ctx
  const cls = classRecordFor(state.classId)
  const classCount = cantripsKnownFor(state.classId)
    ?? cls?.spellcasting?.cantripsKnown?.[0] ?? 0
  const grantedAll = grantedSpells(state, { speciesEntry, subclassesByClass, featCantrips: [] })
  const grantedReal = grantedAll.cantrips.filter(c => c.source !== 'pending')
  const selectedVariant = speciesEntry?.variants?.find(v => v.name === state.subrace) || null
  const innate = selectedVariant?.innateSpells?.length
    ? selectedVariant.innateSpells
    : (speciesEntry?.innateSpells || [])
  const pendingTotal = innate.filter(s => s && s.choose).reduce((n, s) => n + (Number(s.choose) || 0), 0)
  const subs = subclassesByClass && state.classId ? (subclassesByClass[state.classId] || []) : []
  const subEntry = subs.find(s => s.name === state.subclassName) || null
  const unpickedCantripChoice = (subEntry?.choices || []).some(ch =>
    String(ch.key || '').toLowerCase().includes('cantrip')
    && (state.subclassChoices?.[ch.key] == null
      || state.subclassChoices[ch.key] === ''
      || (Array.isArray(state.subclassChoices[ch.key]) && state.subclassChoices[ch.key].length === 0)))
  const skipCount = isMixedAncestry(state) || state.classId === 'magus' || unpickedCantripChoice
  const expected = classCount + grantedReal.length + pendingTotal
  const actual = Array.isArray(state.knownCantrips) ? state.knownCantrips.length : 0
  const required = classCount > 0 || grantedReal.length > 0 || pendingTotal > 0
  const complete = !required || (actual > 0 && (skipCount || actual === expected))
  return { classCount, grantedCount: grantedReal.length, pendingTotal, expected, actual, required, skipCount, complete }
}

/**
 * Review validation, grouped by stage. Client-side only where the
 * client can honestly judge it; spell counts and skill-pick counts
 * are the server's at commit (a 400 surfaces as a field-named error
 * with a stage jump — see stageForServerError). Errors are plain
 * words, each carrying the stage index its jump button targets.
 */
export function validateReview(state, ctx = {}) {
  const { speciesEntry = null, speciesEntries = null, mixedTables = null, themes = null, subclassesByClass = null, characterLevel = 1, classLevels = null, originPlaces = null } = ctx
  const errors = []
  // `message` is the full sentence; `short` is what the banner prints.
  const push = (stageIndex, field, message, short = null) => errors.push({ stage: STAGE_NAMES[stageIndex], stageIndex, field, message, short })

  // Stage 1 — reuse the Stage 1 validator (origin gates + needed list).
  const v1 = validateStage1(state, { featListAvailable: true, mixedTables, speciesEntries, speciesEntry, editing: ctx.editing === true, originPlaces })
  for (const b of v1.blocking) {
    const field = String(b).split(':')[0] || 'origin'
    push(0, field, String(b))
  }
  for (const n of v1.needed) {
    push(0, n, `${n} is still needed. Fill it in on the Origin screen before you create your character.`,
      NEEDED_SHORT[n] || `Choose: ${n.charAt(0).toLowerCase()}${n.slice(1)}.`)
  }

  // Gear & Story: a group that is not there yet.
  const group = originPlaces ? organizationNotThere(state.organizations, originPlaces.year, originPlaces.held?.organizations) : ''
  if (group) push(4, 'organizations', unheardOfGroup(group), 'Change your organizations.')

  // Stage 2 — class, subclass at level 1, fighting style where offered.
  const cls = classRecordFor(state.classId)
  if (!state.classId) {
    push(1, 'class', 'Class is still needed. Pick a class on the Class screen before you create your character.', 'Choose a class.')
  } else {
    const subclassLevel = cls?.subclassLevel ?? null
    if (subclassLevel === 1 && !state.subclassName) {
      push(1, 'subclass', `Subclass is still needed. ${cls?.name || prettify(state.classId)} picks its subclass at level 1.`, 'Choose a subclass.')
    }
    // Fighting style (2026-11-08, edit-mode L2 picker — mirrors the
    // server §13 rule): fighter at L1, paladin/ranger at class level
    // 2+. The level comes from the shell's row fetch via ctx (1 by
    // construction in create mode); a multiclass character is gated
    // on its paladin/ranger class level, not the row total.
    const styleLevel = state.classId === 'fighter' ? 1
      : (state.classId === 'paladin' || state.classId === 'ranger') ? 2 : null
    const offersFightingStyle = styleLevel != null
      && classLevelFor(state.classId, characterLevel, classLevels) >= styleLevel
    if (offersFightingStyle && !state.fightingStyle) {
      push(1, 'fightingStyle', `Fighting style is still needed. ${cls?.name || prettify(state.classId)} picks a fighting style at level ${styleLevel} — pick one on the Class screen before you create your character.`, 'Choose a fighting style.')
    }
    if (state.versatileFeat && !featPicksMade(state.versatileFeat, state.versatileFeatChoices)) {
      push(0, 'versatileFeat', 'Your origin feat still has a choice to make. Make it on the Origin screen before you create your character.', 'Finish the choices of your origin feat.')
    }
    // Cantrips: the final list (class picks + granted + species
    // choices) must be complete — the server refuses a commit without
    // it, so Review blocks first and jumps to Stage 2, where the
    // picker lives. Paladin/ranger have no cantrips at level 1 and
    // need no picker; a fighter with no cantrip source needs none.
    const cantrips = cantripCompleteness(state, { speciesEntry, subclassesByClass })
    if (cantrips.required && !cantrips.complete) {
      const what = cantrips.actual === 0
        ? `pick ${cantrips.expected} cantrip${cantrips.expected === 1 ? '' : 's'}`
        : `${cantrips.actual} of ${cantrips.expected} cantrips are in the list`
      push(1, 'knownCantrips', `Cantrips are still needed (${what}: ${cantrips.classCount} class + ${cantrips.grantedCount} granted + ${cantrips.pendingTotal} species choice${cantrips.pendingTotal === 1 ? '' : 's'}). Pick them on the Class screen before you create your character.`, 'Choose your cantrips.')
    }
  }

  // Stage 3 — theme, origin feat (unless forgone), path choice.
  const theme = themeOf(themes, state.themeId)
  const themeSkillKeys = [theme?.signature_skill_1, theme?.signature_skill_2].filter(Boolean).map(skillKey)
  const speciesSkillPicks = chosenGrants(state.speciesChoices, choiceSlotsFor({
    entry: speciesEntry, subrace: state.subrace, mixed: isMixedAncestry(state) ? state.mixedAncestry : null
  })).skills
  for (const pick of speciesSkillPicks.filter(k => themeSkillKeys.includes(k))) {
    push(0, 'speciesChoices', `Your theme already gives you ${SKILLS[pick]?.name || pick}. Choose a different skill from your people on the Origin screen.`, `Choose a different skill from your people than ${SKILLS[pick]?.name || pick}.`)
  }
  if (!state.themeId) {
    push(2, 'theme', 'Theme is still needed. Pick a theme on the Past screen before you create your character.', 'Choose a theme.')
  } else {
    const forgo = mixedAncestrySaveRecord(state.mixedAncestry)?.forgoOriginFeat === true
    if (!forgo && !state.originFeat) {
      push(2, 'originFeat', 'Origin feat is still needed. The theme fixes it — pick a theme with its feat on the Past screen.', 'Pick your theme again to get its origin feat.')
    }
    if (!forgo && !featPicksMade(themeFeatHeld(state), state.originFeatChoices)) {
      push(2, 'originFeatChoices', 'The feat your theme gives still has a choice to make. Make it on the Past screen before you create your character.', 'Finish the choices of your theme’s feat.')
    }
    for (const p of themePickProblems(theme, state.themePicks, { finished: ctx.editing === true, forgoFeat: forgo })) {
      push(2, 'themePicks', `“${p.label}” is still needed. Answer it on the Past screen before you create your character.`, `Answer: ${p.label}.`)
    }
    // Uses the same option rule Stage 3 renders, so a theme whose list comes from the origin's
    // regions (Folk Hero, Hermit) is required here too, not only at the server.
    if (theme && themeLocationOptions(theme, state, originPlaces).options.length > 0 && !state.themePathChoice) {
      const what = theme.creation_choice_label || 'Path choice'
      const at = pathChoicesOnGear(theme) ? 4 : 2
      push(at, 'themePathChoice', `${what} is still needed. Pick one on ${at === 4 ? 'Gear & Story' : 'the Past screen'} before you create your character.`, `Choose your ${what.toLowerCase()}.`)
    }
    // A theme's second pick (Soldier's Active Duty) is required by the server too.
    const second = theme?.creation_choice_second_field
    if (second?.options?.length > 0 && !state.themePathData) {
      const what = second.label || 'Second choice'
      const at = pathChoicesOnGear(theme) ? 4 : 2
      push(at, 'themePathData', `${what} is still needed. Pick one on ${at === 4 ? 'Gear & Story' : 'the Past screen'} before you create your character.`, `Choose your ${what.toLowerCase()} status.`)
    }
  }

  // Stage 4 — scores placed, languages present. Spell counts and
  // skill-pick counts are server-validated at commit — except the
  // PRESENCE of the spell lists: the server's commit-only §11 check
  // refuses a prepared/known caster with an empty list (Stage 4
  // alone tolerates it), so Review blocks first and jumps to Stage 4,
  // where the picker lives. That is the paladin/ranger case: both
  // prepare 2 spells at level 1 and must carry the list at commit.
  const breakdown = deriveScoreBreakdown(state, speciesEntry, theme)
  if (!breakdown.complete) {
    const missing = breakdown.rows.filter(r => !r.placed).map(r => r.name)
    push(3, 'base_scores', `Ability scores are not all placed yet (${missing.join(', ')} missing). Place them on the Abilities screen before you create your character.`, 'Set your ability scores.')
  }
  if ((state.race || isMixedAncestry(state)) && !(Array.isArray(state.languages) && state.languages.length)) {
    push(3, 'languages', 'Languages are still needed. Open the Abilities screen to add your species languages.', 'Open Abilities to add your languages.')
  }
  {
    // §11, mirrored: a known caster with no known list, or (when it
    // knows nothing) a prepared caster with no prepared list, refuses
    // at commit. Counts come from the generated catalog (the same
    // source Stage 4's picker uses); the mod-0 floor is enough here
    // because every L1 prepared count is positive at any modifier.
    const abilityKey = spellcastingAbilityForClass(state.classId)
    const abilityFinal = abilityKey
      ? breakdown.rows.find(r => r.ab === abilityKey)?.final ?? null
      : null
    const castingMod = abilityFinal != null ? abilityModifier(abilityFinal) : 0
    const knownCount = knownCountFor(state.classId)
    const prepCount = preparedCountFor(state.classId, castingMod)
    if (knownCount != null && knownCount > 0 && !(Array.isArray(state.known_spells) && state.known_spells.length)) {
      push(3, 'known_spells', `Spells known are still needed. ${cls?.name || prettify(state.classId)} knows ${knownCount} spell${knownCount === 1 ? '' : 's'} at level 1 — pick them on the Spells screen before you create your character.`, 'Choose your spells.')
    } else if ((knownCount == null || knownCount === 0) && prepCount != null && prepCount > 0
      && !(Array.isArray(state.prepared_spells) && state.prepared_spells.length)) {
      push(3, 'prepared_spells', `Spells prepared are still needed. ${cls?.name || prettify(state.classId)} prepares ${prepCount} spell${prepCount === 1 ? '' : 's'} at level 1 — pick them on the Spells screen before you create your character.`, 'Choose your prepared spells.')
    }
    // Wizard spellbook (2026-11-07), mirroring the server's commit
    // §11 + membership rules so Review blocks first with a Stage 4
    // jump instead of the commit 400: a wizard whose prepared list
    // is non-empty but whose book is empty is refused at commit (the
    // book is never auto-filled), and a prepared spell outside the
    // book is refused the same way.
    if (state.classId === 'wizard') {
      const book = Array.isArray(state.known_spells) ? state.known_spells : []
      const prep = Array.isArray(state.prepared_spells) ? state.prepared_spells : []
      if (prep.length > 0 && book.length === 0) {
        push(3, 'known_spells', `Spellbook is still needed. A wizard's prepared spells must come from the spellbook — pick ${SPELLBOOK_START_SIZE} spells for the book on the Spells screen before you create your character. The book is never auto-filled.`, 'Fill your spellbook.')
      } else if (book.length > 0 && prep.length > 0) {
        const bookSet = new Set(book.map(s => String(s).toLowerCase()))
        const outside = prep.filter(p => !bookSet.has(String(p).toLowerCase()))
        if (outside.length) {
          push(3, 'prepared_spells', `${outside.map(prettify).join(', ')} ${outside.length === 1 ? 'is' : 'are'} prepared but not in the spellbook. Prepared spells must come from the book — fix it on the Spells screen before you create your character.`, 'Fix a prepared spell that is not in your spellbook.')
        }
      }
    }
  }

  // Stage 5 — gear fork, required story anchors.
  if (!state.gear_choice) {
    push(4, 'gear_choice', 'Starting gear is still needed. Take the equipment packages or the gold instead, on Gear & Story.', 'Choose your starting gear.')
  } else if (state.gear_choice === 'packages' && !state.package_id) {
    push(4, 'package_id', 'Equipment package is still needed. Pick package A, B, or C on Gear & Story.', 'Choose an equipment package.')
  }
  if (!state.alignment) push(4, 'alignment', 'Alignment is still needed. Pick one on Gear & Story before you create your character.', 'Choose an alignment.')
  if (!state.faith) push(4, 'faith', 'Faith is still needed. Pick a deity — or None — on Gear & Story before you create your character.', 'Choose a faith.')
  if (!state.lifestyle) push(4, 'lifestyle', 'Lifestyle is still needed. Pick one on Gear & Story before you create your character.', 'Choose a lifestyle.')
  for (const [field, label] of [['age', 'Age'], ['height', 'Height'], ['weight', 'Weight'], ['eye_color', 'Eye color'], ['hair_color', 'Hair color'], ['skin_color', 'Skin color'], ['physical_build', 'Build']]) {
    if (!state[field]) push(4, field, `${label} is still needed. Physical description is required — fill it in on Gear & Story.`)
  }

  return { errors, canCommit: errors.length === 0 }
}

/** Map a server refusal to the stage its jump button should target. */
export function stageForServerError(message) {
  const m = String(message || '').toLowerCase()
  // Creation-solidification (2026-11-12): the species extra-language
  // pick lives on Stage 1 (its message says "language").
  if (/extra language/.test(m)) return 0
  if (/^organizations/.test(m)) return 4
  // The theme's feat and its picks are asked on the Past screen.
  if (/^originfeat/.test(m)) return 2
  // Soldier's own picks are asked on Gear & Story.
  if (/military rank|active duty|themepathdata/.test(m)) return 4
  if (/species|origin|ancestry|mixed|versatile|size/.test(m)) return 0
  if (/class|subclass|fighting|cantrip/.test(m)) return 1
  if (/theme|origin feat|path choice/.test(m)) return 2
  if (/score|ability|skill|tool|language|spell|prepared|known/.test(m)) return 3
  if (/gear|package|gold|alignment|faith|lifestyle|age|height|weight|eye|hair|skin|build|story/.test(m)) return 4
  return null
}

/**
 * The commit body: the draft save body + creator marker + class /
 * subclass + creation_phase 'active'. In edit mode the gear picks are
 * stripped so the server never re-derives starting inventory/gold
 * over earned gear (plan Page 10 edit mode: equipment/gold/inventory
 * are preserved exactly).
 */
export function buildCommitBody(state, { mode = 'manual', themes = null } = {}) {
  const body = buildStage1ProgressBody(state, themes)
  body.creator = 'creator-next'
  if (state.classId) body.class = state.classId
  if (state.subclassName) body.subclass = state.subclassName
  if (mode === 'edit') {
    delete body.gear_choice
    delete body.package_id
    delete body.package_picks
  }
  body.creation_phase = 'active'
  return body
}

/**
 * One server-validated commit. Ensures the row exists first (fresh
 * create that never advanced saves the draft, then commits), POSTs
 * /api/character/:id/commit, and throws Error(server's field-named
 * message) on a refusal — the caller shows it and stays on Review.
 * Returns the committed row on success. There is no PUT fallback:
 * the commit route exists live, so a 404 means the character id
 * itself is unknown — falling back to PUT would only mask a
 * route-shape mismatch behind an unvalidated flip.
 */
export async function commitCharacter({ state, characterId, mode = 'manual', onCharacterId, themes = null } = {}) {
  let id = characterId || null
  if (!id) {
    const saved = await saveStage1Progress({ state, characterId: null, themes })
    id = saved.character_id
    if (onCharacterId && id) onCharacterId(id)
  }
  const body = buildCommitBody(state, { mode, themes })
  const post = await fetch(`/api/character/${id}/commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!post.ok) {
    let detail = ''
    try { detail = (await post.json()).error || '' } catch {}
    throw new Error(detail || 'Something went wrong. Please try again.')
  }
  return post.json()
}

// Validator lines start with a field name ('mixedAncestry.parents: ') that
// the code keys on and the player should not read.
const playerMessage = (m) => String(m).replace(/^[a-zA-Z_]+(\.[a-zA-Z_]+)?: /, '')

// Short banner wording for the Origin checklist.
const NEEDED_SHORT = {
  Species: 'Choose a species.',
  'Origin setting': 'Choose a homeland.',
  'Origin region': 'Choose a region.',
  'First name': 'Add a first name.',
  Gender: 'Add a gender.',
  'Ancestry feat': 'Choose an ancestry feat.',
}

const APPEARANCE_WORDS = {
  age: 'age', height: 'height', weight: 'weight', eye_color: 'eyes',
  hair_color: 'hair', skin_color: 'skin', physical_build: 'build',
}

/**
 * The banner's one line, and a link for each screen it names. The seven
 * appearance fields read as one sentence.
 */
export function blockerSummary(errors) {
  const looks = errors.filter(e => APPEARANCE_WORDS[e.field]).map(e => APPEARANCE_WORDS[e.field])
  const phrases = errors.filter(e => !APPEARANCE_WORDS[e.field]).map(e => e.short || playerMessage(e.message))
  if (looks.length) {
    const list = looks.length > 1 ? `${looks.slice(0, -1).join(', ')} and ${looks[looks.length - 1]}` : looks[0]
    phrases.push(`Fill in ${list}.`)
  }
  const links = []
  for (const e of [...errors].sort((a, b) => a.stageIndex - b.stageIndex)) {
    const spells = e.field === 'known_spells' || e.field === 'prepared_spells'
    const label = spells ? 'Spells' : e.stage
    if (!links.some(l => l.label === label)) {
      links.push({ label, stageIndex: e.stageIndex, view: spells ? 'spells' : e.stageIndex === 3 ? 'scores' : undefined })
    }
  }
  return { line: [...new Set(phrases)].join(' '), links }
}

function EditJump({ onJump, stageIndex, view }) {
  if (!onJump) return null
  return (
    <button type="button" className="cr-link" onClick={() => onJump(stageIndex, view)}>Edit</button>
  )
}

function Section({ title, tip, onJump, stageIndex, view, wide = false, children }) {
  return (
    <div className={`cr-section ${wide ? 'span' : ''}`}>
      <div className="cr-section-head">
        <strong style={{ fontFamily: 'var(--serif)', fontSize: 17 }}>
          {title}
          {tip && <Tip text={tip} />}
        </strong>
        <EditJump onJump={onJump} stageIndex={stageIndex} view={view} />
      </div>
      <div>{children}</div>
    </div>
  )
}

function fmtMod(mod) {
  if (mod == null) return '—'
  return mod >= 0 ? `+${mod}` : `${mod}`
}

const descStyle = { fontSize: 14, lineHeight: 1.45, color: 'var(--ink-2)', margin: '2px 0 6px' }

/** One spell or cantrip under its list: the name, then its text and facts when the catalog has them. */
function SpellEntry({ name, note }) {
  const row = reviewSpellRow(spellsData, generatedCatalog.spells, name)
  const desc = spellDescriptionText(row.description)
  const facts = spellFactsLine(row)
  return (
    <div style={{ margin: '6px 0 0' }}>
      <strong>{'castTime' in row ? row.name : prettify(name)}</strong>{note ? ` (${note})` : ''}{row.school ? <span style={{ opacity: 0.75 }}> · {row.school}</span> : null}
      {desc ? <div style={descStyle}>{desc}</div> : null}
      {facts ? <div style={{ ...descStyle, fontSize: 13, color: 'var(--ink-3)', marginTop: -4 }}>{facts}</div> : null}
    </div>
  )
}

/** The book text of an origin feat, whole, from the feat catalog. */
function originFeatText(featKey) {
  const f = featsData?.[featKey]
  return Array.isArray(f?.benefits) ? f.benefits : []
}

export default function Stage6ReviewCommit({
  state, characterId = null, onCharacterId,
  speciesEntry = null, speciesEntries = null, mixedTables = null,
  themes = null, subclassesByClass = null, featCantrips = [],
  characterLevel = 1, classLevels = null, originPlaces = null,
  mode = 'manual', onCommitted, onJump, commitRef
}) {
  const isEdit = mode === 'edit'
  const theme = themeOf(themes, state.themeId)
  const cls = classRecordFor(state.classId)
  const mixed = isMixedAncestry(state)
  const breakdown = useMemo(
    () => deriveScoreBreakdown(state, speciesEntry, theme),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.base_scores, state.generation_method, state.ability_choice_picks, speciesEntry, state.subrace, theme, mixed]
  )
  const validation = useMemo(
    () => validateReview(state, { speciesEntry, speciesEntries, mixedTables, themes, subclassesByClass, characterLevel, classLevels, editing: isEdit, originPlaces }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, speciesEntry, speciesEntries, mixedTables, themes, subclassesByClass, characterLevel, classLevels, originPlaces]
  )
  const granted = useMemo(
    () => grantedSpells(state, { speciesEntry, subclassesByClass, featCantrips }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, speciesEntry, subclassesByClass, featCantrips]
  )
  // Class cantrip picks: the final list minus the granted ones (the
  // granted list is shown on its own line above). Keys, like
  // known_spells — prettified at render, same as the Spells known
  // line below.
  const knownCantripPicks = useMemo(() => {
    const grantedKeys = new Set(granted.cantrips.map(c => String(c.spell || '').toLowerCase().trim()))
    return (state.knownCantrips || []).filter(k => !grantedKeys.has(String(k || '').toLowerCase().trim()))
  }, [state.knownCantrips, granted])
  const [committing, setCommitting] = useState(false)
  const [commitError, setCommitError] = useState(null)
  const [commitErrorStage, setCommitErrorStage] = useState(null)
  const [ancestryFeatName, setAncestryFeatName] = useState(null)
  const [ancestryFeatText, setAncestryFeatText] = useState('')
  const [packageData, setPackageData] = useState(null)

  // Ancestry feat name: the draft stores only the seeded row id — the
  // name is resolved back through the list endpoint (same lookup the
  // server-row rehydration uses). Best-effort: the id shows when the
  // lookup fails, never a guessed name.
  useEffect(() => {
    const featId = state.ancestry_feat_id
    if (!featId) { setAncestryFeatName(null); setAncestryFeatText(''); return }
    let live = true
    const listIds = mixed
      ? (mixedAncestrySaveRecord(state.mixedAncestry)?.parents || [])
      : [state.race].filter(Boolean)
    Promise.all(listIds.map(listId =>
      fetch(`/api/progression/ancestry-feats/${encodeURIComponent(listId)}?tier=1`)
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
    )).then(results => {
      if (!live) return
      for (const feats of results) {
        const match = (Array.isArray(feats) ? feats : []).find(f => f?.id === featId)
        if (match?.feat_name) { setAncestryFeatName(match.feat_name); setAncestryFeatText(match.description || ''); return }
      }
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ancestry_feat_id, state.race, mixed])

  // Starting packages for the gold-fork total (same route Stage 5
  // reads). Best-effort: the server is authoritative at submit, so a
  // failed fetch just hides the display total, never a guessed one.
  useEffect(() => {
    if (!state.classId || state.gear_choice !== 'gold') { setPackageData(null); return }
    let live = true
    fetch(`/api/starting-packages/${encodeURIComponent(state.classId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live) setPackageData(normalizePackageData(d)) })
      .catch(() => { if (live) setPackageData(null) })
    return () => { live = false }
  }, [state.classId, state.gear_choice])

  const handleCommit = async () => {
    if (committing) return
    if (!validation.canCommit) return
    setCommitting(true)
    setCommitError(null)
    setCommitErrorStage(null)
    try {
      const row = await commitCharacter({ state, characterId, mode, onCharacterId, themes })
      saveStage1LocalDraft(state, row?.id || characterId)
      if (onCommitted) onCommitted(row)
    } catch (err) {
      const message = err?.message || 'Something went wrong.'
      setCommitError(message)
      setCommitErrorStage(stageForServerError(message))
      setCommitting(false)
    }
  }
  const handleCommitRef = useRef(handleCommit)
  handleCommitRef.current = handleCommit
  useEffect(() => {
    if (!commitRef) return undefined
    commitRef.current = () => handleCommitRef.current()
    return () => { commitRef.current = null }
  }, [commitRef])

  const blockers = useMemo(() => blockerSummary(validation.errors), [validation])

  const speciesLabel = mixed ? mixedLabel(state) : (speciesEntry?.name || prettify(state.race) || '—')
  const variantLabel = !mixed && state.subrace ? ` (${state.subrace})` : ''
  const subclassLine = state.subclassName || ''
  const walkSpeed = state.mixedAncestry?.speed
    ?? speciesEntry?.speeds?.walk
    ?? speciesEntry?.speed
    ?? null
  const otherSpeeds = speciesEntry?.speeds
    ? Object.entries(speciesEntry.speeds).filter(([k, v]) => k !== 'walk' && Number.isFinite(Number(v)))
    : []
  const placedScore = (ab) => {
    const row = breakdown.rows.find(r => r.ab === ab)
    return row?.placed ? row.final : null
  }
  // The package's armor and shield are worn from the first moment (the server
  // writes them to the equipment slots at creation), so the number shown counts them.
  const packageOption = state.gear_choice === 'packages'
    ? (packageData?.options || []).find(o => o.id === state.package_id) || null
    : null
  const packageNames = packageOption
    ? selectedFixedItems(packageOption, (state.package_picks || {})[state.package_id] || {}).map(i => i.name)
    : []
  const wornArmor = packageNames.map(armorEntryFor).find(Boolean)?.name || null
  const derived = deriveLevel1Stats({
    hitDie: cls?.hitDie ?? null,
    conScore: placedScore('con'),
    dexScore: placedScore('dex'),
    armorName: wornArmor,
    hasShield: packageNames.some(isShieldItem),
    walkSpeed
  })
  const goldBaseline = goldOptionBaseline(packageData?.goldOption ?? null)
  const goldTotal = goldBaseline == null ? null : computedGold(goldBaseline, state.themeId)
  const past = isEdit ? null : themeGear(theme, state.themePicks)
  const l1Ability = l1AbilityOf(theme)
  const originFeatName = featNameOf(theme)
  const forgo = mixedAncestrySaveRecord(state.mixedAncestry)?.forgoOriginFeat === true
  const selectedVariant = speciesEntry?.variants?.find(v => v.name === state.subrace) || null
  const dragonSlot = choiceSlotsFor({ entry: speciesEntry, subrace: state.subrace, mixed: mixed ? state.mixedAncestry : null })
    .find(s => s.kind === 'dragon')
  const dragonKey = dragonSlot ? state.speciesChoices?.draconic_ancestry : ''
  const traitList = mixed
    ? (state.mixedAncestry?.traits || []).map(t => ({
      name: t.trait,
      note: `${prettify(t.species)} trait, power budget cost ${t.cost ?? '?'}. ${mixedTraitText(t.species, t.trait, '', dragonKey)}`.trim(),
      spells: mixedTraitSpells(t.species, t.trait)
    }))
    : (selectedVariant?.traits?.length ? selectedVariant.traits : (speciesEntry?.traits || [])).map(raw => {
      const shown = renderTrait(typeof raw === 'string' ? dragonTraitText(raw, dragonKey, { noResistance: dragonSlot?.noResistance }) : raw)
      return shown && { ...shown, spells: traitSpells(typeof raw === 'string' ? raw : `${shown.name} ${shown.note || ''}`, innateFor(speciesEntry, selectedVariant)) }
    }).filter(Boolean)
  // Same extras the server adds to the stored armor class: the Defense style
  // (while armored) and Integrated Protection.
  const startingAc = derived.ac == null ? null
    : derived.ac
      + (wornArmor && String(state.fightingStyle || '').trim().toLowerCase() === 'defense' ? 1 : 0)
      + (traitList.some(t => /integrated protection/i.test(t.name || '')) ? 1 : 0)
  // The picks made inside those traits (data/speciesChoices.js).
  const choiceLines = choiceSlotsFor({ entry: speciesEntry, subrace: state.subrace, mixed: mixed ? state.mixedAncestry : null })
    .map(slot => {
      const picks = slotPicks(state.speciesChoices, slot)
      const shown = picks.map(p => {
        if (slot.kind === 'dragon') { const d = dragonTypeByKey(p); return d ? `${d.name} (${d.damage})` : p }
        return slot.kind === 'skill' ? (SKILLS[p]?.name || p) : p
      })
      return { label: slot.label, value: shown.join(', ') || 'not chosen yet' }
    })
  const fullName = [state.first_name, state.last_name].filter(Boolean).join(' ') || '(unnamed)'
  const storyFields = [
    ['Alignment', state.alignment], ['Faith', state.faith], ['Lifestyle', state.lifestyle],
    ['Age', state.age], ['Height', state.height], ['Weight', state.weight],
    ['Eyes', state.eye_color], ['Hair', state.hair_color], ['Skin', state.skin_color], ['Build', state.physical_build]
  ].filter(([, v]) => v)
  const storyText = [
    ['Personality', state.personality_traits], ['Ideals', state.ideals], ['Bonds', state.bonds],
    ['Flaws', state.flaws], ['Organizations', state.organizations], ['Allies', state.allies],
    ['Enemies', state.enemies], ['Backstory', state.backstory], ['Notes', state.other_notes]
  ].filter(([, v]) => v)

  return (
    <div>
      <h1 className="h-step" style={{ overflowWrap: 'anywhere' }}>{fullName}</h1>
      <div style={{ color: 'var(--ink-3)', fontSize: 18 }}>
        {[`${speciesLabel}${variantLabel}`, cls?.name || prettify(state.classId), theme?.name || prettify(state.themeId), 'Level 1'].filter(Boolean).join(' · ')}
      </div>
      <p className="lede" style={{ marginTop: 12, maxWidth: 640 }}>
        The last look, with nowhere to hide a mistake. Check every section — each one takes you back to where you chose it.
        {isEdit ? ' Then save your changes.' : ' Then create your character.'}
      </p>
      {onJump && (
        <button type="button" className="cr-link" onClick={() => onJump(0)}>Back to Origin</button>
      )}
      {isEdit && (
        <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)', marginTop: 12 }}>
          Your level, experience, belongings, and gold stay as they are. Species, class, and subclass cannot be changed.
        </div>
      )}

      {validation.errors.length > 0 && (
        <div className="cr-left">
          <div>
            <strong style={{ fontSize: 18 }}>
              {validation.errors.length} {validation.errors.length === 1 ? 'thing' : 'things'} left before you can {isEdit ? 'save' : 'create'}
            </strong>
            <div>{blockers.line}</div>
          </div>
          {onJump && (
            <div className="cr-left-links">
              {blockers.links.map(l => (
                <button key={l.label} type="button" className="cr-link" onClick={() => onJump(l.stageIndex, l.view)}>Go to {l.label}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {validation.errors.length === 0 && (
        <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)', marginTop: 16 }}>
          Everything is filled in.
        </div>
      )}

      <div className="cr-scorestrip">
        {breakdown.rows.map(r => (
          <div key={r.ab}>
            <div style={{ color: 'var(--ink-3)' }}>{r.ab.toUpperCase()}</div>
            <div className="value">{r.placed ? r.final ?? '—' : '—'}</div>
            <div style={{ color: 'var(--ink-3)' }}>{!r.placed || r.final == null ? '' : fmtMod(r.mod)}</div>
          </div>
        ))}
      </div>

      <div className="cr-sections">
      <Section
        title="Who is this?"
        onJump={onJump} stageIndex={0}
      >
        <div style={{ fontFamily: 'var(--serif)', fontSize: 16, lineHeight: 1.6 }}>
          <div><strong>{fullName}</strong>{state.nickname ? ` “${state.nickname}”` : ''}{state.gender ? ` · ${normalizeGender(state.gender)}` : ''}</div>
          <div>{speciesLabel}{variantLabel} · Level 1</div>
          <div>Size: {(mixed ? state.mixedAncestry?.size : state.size || (speciesEntry?.sizes?.length > 1 ? null : speciesEntry?.size)) || '— set by your height'}</div>
          <div>{formatOriginLine(state)}</div>
          <div>Theme: {theme?.name || prettify(state.themeId) || '—'}</div>
          {asksFor(theme, state, true).map(ask => <div key={ask.key}>{ask.label}: {state.themePicks?.[ask.key] || '—'}</div>)}
          <div>Class: {cls?.name || prettify(state.classId) || '—'}{subclassLine ? ` · ${subclassLine}` : ''}</div>
        </div>
      </Section>

      <Section
        title="Ability scores"
        onJump={onJump} stageIndex={3} wide
      >
        {breakdown.complete ? (
          <>
            <table style={{ borderCollapse: 'collapse', fontFamily: 'var(--serif)', fontSize: 15 }}>
              <thead><tr>{['Ability', 'Base', ...(breakdown.rows.some(r => r.species) ? ['Species'] : []), ...(breakdown.rows.some(r => r.choice) ? ['Your pick'] : []), 'Theme', 'Final', 'Mod'].map(h => (
                <th key={h} style={{ textAlign: 'left', padding: '4px 12px 4px 0', borderBottom: '1px solid var(--rule)' }}>{h}</th>
              ))}</tr></thead>
              <tbody>
                {breakdown.rows.map(r => (
                  <tr key={r.ab}>
                    <td style={{ padding: '4px 12px 4px 0' }}>{r.name}</td>
                    <td style={{ padding: '4px 12px 4px 0' }}>{r.base ?? '—'}</td>
                    {breakdown.rows.some(x => x.species) && <td style={{ padding: '4px 12px 4px 0' }}>{r.species ? `+${r.species}` : '—'}</td>}
                    {breakdown.rows.some(x => x.choice) && <td style={{ padding: '4px 12px 4px 0' }}>{r.choice ? `+${r.choice}` : '—'}</td>}
                    <td style={{ padding: '4px 12px 4px 0' }}>{r.theme ? `+${r.theme}` : '—'}</td>
                    <td style={{ padding: '4px 12px 4px 0' }}><strong>{r.final ?? '—'}</strong></td>
                    <td style={{ padding: '4px 12px 4px 0' }}>{fmtMod(r.mod)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <div className="help" style={{ fontStyle: 'normal' }}>
            Scores are not all placed yet — {breakdown.rows.filter(r => !r.placed).map(r => r.name).join(', ')} missing. Place them on the Abilities screen.
          </div>
        )}
      </Section>

      <Section
        title="Your numbers"
        onJump={onJump} stageIndex={3}
      >
        <div style={{ fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
          <div>Hit points: {derived.hp == null ? '—' : `${derived.hp} HP`} {derived.hpNote ? `(${derived.hpNote})` : ''}</div>
          <div>Armor class: {startingAc == null ? '—' : `${startingAc}`} {derived.acNote ? `(${derived.acNote})` : ''}</div>
          <div>Walk speed: {derived.speed == null ? '—' : `${derived.speed} ft`}{otherSpeeds.length ? ` · ${otherSpeeds.map(([k, v]) => `${prettify(k)} ${v} ft`).join(' · ')}` : ''}</div>
        </div>
      </Section>

      <Section
        title="Species traits"
        onJump={onJump} stageIndex={0}
      >
        {traitList.length ? (
          <ul style={{ margin: 0, paddingLeft: '1.1em', fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
            {traitList.map((t, i) => (
              <li key={i}>
                <strong>{t.name}</strong>{t.note ? ` — ${t.note}` : ''}<Tip text={glossaryFor([t.name, t.note])} label="What these terms mean" />
                <TraitNotes spells={t.spells} />
              </li>
            ))}
            {choiceLines.map(c => <li key={c.label}><strong>{c.label}:</strong> {c.value}</li>)}
          </ul>
        ) : (
          <div className="help" style={{ fontStyle: 'normal' }}>No traits listed for this species yet.</div>
        )}
        {mixed && (
          <div className="help" style={{ fontStyle: 'normal', marginTop: 8 }}>
            Mixed Ancestry: traits are picked, not inherited whole — each costs power budget (7, or 11 with the origin-feat trade).
          </div>
        )}
      </Section>

      <Section
        title="Languages &amp; proficiencies"
        tip="Every proficiency you possess, whatever its source, each named once."
        onJump={onJump} stageIndex={3} view="skills"
      >
        <div style={{ fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
          <div>Languages: {(state.languages || []).length ? state.languages.join(', ') : '—'}</div>
          <div>Skills: {(state.skills || []).length ? state.skills.map(prettify).join(', ') : '—'}</div>
          <div>Tools: {(state.tool_proficiencies || []).length ? state.tool_proficiencies.join(', ') : '—'}</div>
        </div>
      </Section>

      <Section
        title="Spells"
        tip="Cantrips and spells granted to you never count against the ones you choose."
        onJump={onJump} stageIndex={3} view="spells"
      >
        <div style={{ fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
          <div style={{ fontWeight: 700 }}>Cantrips (granted)</div>
          {granted.cantrips.length
            ? granted.cantrips.map(c => <SpellEntry key={`gc-${c.spell}`} name={c.spell} note={c.source} />)
            : <div>none granted</div>}
          <div style={{ fontWeight: 700, marginTop: 10 }}>
            Class cantrips known at level 1: {cls?.spellcasting?.cantripsKnown?.[0] ?? '—'}
            {cls?.spellcasting && !knownCantripPicks.length ? ' — not picked yet' : ''}
          </div>
          {cls?.spellcasting && knownCantripPicks.map(k => <SpellEntry key={`kc-${k}`} name={k} />)}
          {state.classId === 'wizard' ? (
            <>
              <div style={{ fontWeight: 700, marginTop: 10 }}>Spellbook ({(state.known_spells || []).length} of {SPELLBOOK_START_SIZE} spells){(state.known_spells || []).length ? '' : ' — not picked yet'}</div>
              {(state.known_spells || []).map(k => <SpellEntry key={`ks-${k}`} name={k} />)}
              <div style={{ fontWeight: 700, marginTop: 10 }}>Spells prepared ({(state.prepared_spells || []).length}, from the book above)</div>
              {(state.prepared_spells || []).map(k => <SpellEntry key={`ps-${k}`} name={k} />)}
            </>
          ) : (
            <>
              <div style={{ fontWeight: 700, marginTop: 10 }}>Spells known{(state.known_spells || []).length ? '' : ': —'}</div>
              {(state.known_spells || []).map(k => <SpellEntry key={`ks-${k}`} name={k} />)}
              <div style={{ fontWeight: 700, marginTop: 10 }}>Spells prepared{(state.prepared_spells || []).length ? '' : ': —'}</div>
              {(state.prepared_spells || []).map(k => <SpellEntry key={`ps-${k}`} name={k} />)}
            </>
          )}
          <div style={{ fontWeight: 700, marginTop: 10 }}>Granted spells</div>
          {granted.spells.length
            ? granted.spells.map(sp => <SpellEntry key={`gs-${sp.name}`} name={sp.name} note={`level ${sp.level}, ${sp.source}`} />)
            : <div>none granted</div>}
        </div>
      </Section>

      <Section
        title="Features"
        onJump={onJump} stageIndex={1}
      >
        <div style={{ fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
          <div>
            Ancestry feat: {ancestryFeatName || '—'}
            {state.ancestry_feat_choices && Object.keys(state.ancestry_feat_choices).length
              ? ` — choices: ${Object.entries(state.ancestry_feat_choices).map(([k, v]) => `${prettify(k)}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ')}`
              : ''}
            {ancestryFeatText ? <div style={descStyle}>{ancestryFeatText}</div> : null}
          </div>
          {!theme?.creation_picks && <div>
            Level-1 theme ability: {l1Ability ? (<><strong>{l1Ability.name}</strong>{l1Ability.mechanics ? ` — ${l1Ability.mechanics}` : ''}<Tip text={glossaryFor(l1Ability.mechanics)} label="What these terms mean" /></>) : '—'}
          </div>}
          <div>
            Origin feat: {forgo ? 'forgone — the Mixed Ancestry trade gave up the feat for +4 power budget' : (originFeatName || '—')}
            {state.originFeatChoices && Object.keys(state.originFeatChoices).length && !forgo
              ? ` — choices: ${Object.entries(state.originFeatChoices).map(([k, v]) => `${prettify(k)}: ${Array.isArray(v) ? v.join(', ') : ({ int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }[v] || v)}`).join('; ')}`
              : ''}
            {!forgo && originFeatName && originFeatText(featKeyOf(theme)).map((b, i) => <div key={i} style={descStyle}>{b}</div>)}
          </div>
          <div>Fighting style: {state.fightingStyle || '—'}</div>
          <div>
            Subclass choices: {state.subclassChoices && Object.keys(state.subclassChoices).length
              ? Object.entries(state.subclassChoices).map(([k, v]) => `${prettify(k)}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ')
              : '—'}
          </div>
          {state.versatileFeat && (
            <div>Human Versatile feat: {prettify(state.versatileFeat)}</div>
          )}
        </div>
      </Section>

      </div>

      <details className="cr-fold">
      <summary>Gear, appearance and story</summary>

      <Section
        title="Equipment &amp; gold"
        onJump={onJump} stageIndex={4}
      >
        <div style={{ fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
          {state.gear_choice === 'packages' && (
            <>
              <div>Starting equipment — Package {state.package_id || '—'}</div>
              {(() => {
                const lines = packageItemLines(packageData, state.package_id, state.package_picks)
                return lines.length > 0 ? (
                  <ul style={{ margin: '4px 0 0', paddingLeft: '1.1em' }}>
                    {lines.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                ) : null
              })()}
            </>
          )}
          {state.gear_choice === 'gold' && (
            <>
              <div>Gold instead of equipment</div>
              <div>
                Starting gold: {goldTotal == null
                  ? 'set by your class and theme'
                  : theme?.starting_kit
                    ? `${goldTotal + (past?.gold || 0)} GP (your class’s ${goldBaseline} GP, and ${past?.gold || 0} GP from your past)`
                    : `${goldTotal} GP (your class’s ${goldBaseline} GP, adjusted by your theme)`}
              </div>
            </>
          )}
          {past && (past.items.length > 0 || state.gear_choice !== 'gold') && (
            <div>From your past: {[gearWords(past.items), state.gear_choice === 'gold' ? '' : `${past.gold} GP`].filter(Boolean).join(', and ')}</div>
          )}
          {!state.gear_choice && <div>Starting gear not picked yet — choose packages or gold on Gear &amp; Story.</div>}
          {isEdit && (
            <div className="help" style={{ fontStyle: 'normal', marginTop: 6 }}>
              Your equipment, gold, and belongings stay exactly as they are.
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Story"
        onJump={onJump} stageIndex={4}
      >
        <div className="cr-written" style={{ fontFamily: 'var(--serif)', fontSize: 15, lineHeight: 1.6 }}>
          {storyFields.length
            ? storyFields.map(([k, v]) => <div key={k}>{k}: {v}</div>)
            : <div>Story anchors not filled in yet.</div>}
          {storyText.map(([k, v]) => <div key={k} style={{ marginTop: 6 }}>{k}: {v}</div>)}
        </div>
      </Section>
      </details>

      {/* The create button and any refusal stay in view together. */}
      <div className="cr-commitbar">
      {commitError && (
        <div className="cr-error">
          That didn&apos;t work: {commitError} (Your character is unchanged — fix it and try again.)
          {commitErrorStage != null && onJump && (
            <span>
              {' '}
              <button type="button" className="btn ghost" onClick={() => onJump(commitErrorStage)} style={{ fontSize: 13, padding: '4px 10px' }}>
                Go to {STAGE_NAMES[commitErrorStage]} →
              </button>
            </span>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn primary lg"
          onClick={handleCommit}
          disabled={!validation.canCommit || committing}
        >
          {committing ? (isEdit ? 'Saving…' : 'Creating…') : isEdit ? 'Save changes' : 'Create character'}
          {!validation.canCommit && validation.errors.length > 0 ? ` (${validation.errors.length} left)` : ''}
        </button>
        {!validation.canCommit && (
          <span className="help" style={{ fontStyle: 'normal' }}>
            You can finish once everything above is filled in.
          </span>
        )}
        {isEdit && (
          <span className="help" style={{ fontStyle: 'normal' }}>
            These changes apply to this character.
          </span>
        )}
      </div>
      </div>
    </div>
  )
}

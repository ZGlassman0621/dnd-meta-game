import { useEffect, useState } from 'react'
import { organizationNotThere, unheardOfGroup } from '../../data/realmsOrganizations.js'
import Tip from './Tooltip.jsx'
import ThemePathChoices, { pathChoicesOnGear } from './ThemePathChoices.jsx'
import { gearWords, themeGear } from '../../data/themePicks.js'
import { finalForAbility, resolveSpeciesASI, resolveThemeASI } from './Stage4AbilitiesSkillsSpells.jsx'
import classesData from '../../data/classes.json'
import deitiesData from '../../data/deities.json'
import { ALIGNMENT_DESCRIPTIONS, LIFESTYLES as LIFESTYLE_DETAILS, formatDailyCost } from '../../data/storyChoices.js'
import equipmentData from '../../data/equipment.json' with { type: 'json' }
import { THEME_GOLD_MODIFIERS, applyGoldModifier } from '../../data/themeGoldModifiers.js'
import { choiceCountOf, describeSentinel, isHeldOption, normalizeChoiceValues, resolveChoiceOptions } from './choiceOptions.js'
import { ALIGNMENT_TAG_NAMES, OTHER_STARTER_VALUE, checkedMoments, pickerState, storyStarterOptions, toggleMoment } from './storyStarters.js'
import { unreadHeightNote } from './sizeFromHeight.js'

/**
 * Creator-next Stage 5 — Gear & Story (2026-11-07).
 *
 * Plan Pages 10–11 (Equipment + Story) in one stage: the class's
 * starting-equipment package (or gold instead), then appearance and
 * story text. Heirloom is NOT built here — deferred, no server home,
 * no design for what an heirloom is mechanically (see the shell's
 * STAGE_NOTES key 4, which no longer mentions it).
 *
 * Data contract — GET /api/starting-packages/:classId (server/data/
 * startingPackages.js, served by server/routes/startingPackages.js):
 *   { classId, options: [{ id, items, gold }], goldOption }
 *   id is the 'A' | 'B' | 'C' package letter; gold is the gold baked
 *   INTO that package (gp); goldOption is the take-gold-instead
 *   amount as a NUMBER, or null when the class's book prints no
 *   starting-gold value (the six source-silent classes). Fighter's
 *   (C) 155 GP is goldOption, not a package option — the fork toggle
 *   below presents it that way. The fetch runs on mount / class
 *   change; on failure the section shows the visible "server not
 *   reachable" banner from Stage 1 — no silent fallback, no invented
 *   packages. Story fields do not depend on the route and stay
 *   editable when it fails.
 *
 * Item entries (objects only — names are the exact 2024 chapter names):
 *   fixed   { name, quantity }
 *   choice  { key, choose, count, from, label? } where `from` is
 *           (a) a sentinel category key (any_simple_weapon,
 *           any_musical_instrument, any_artisan_tool, ...) — picks[key]
 *           is an array of `count` item names from that category; or
 *           (b) an ARRAY of alternatives — picks[key] is
 *           { alternative: <index> }. Each alternative is a fixed item,
 *           a nested choice (its own picks entry, required only when
 *           its alternative is taken), or a bundle { items, condition? }.
 *           `condition` is display-only ("Proficient with heavy
 *           armor") — the resolver does not enforce it, and neither
 *           does this UI; it is shown, never silently refused.
 *   bundle  { items, condition? } — a list of entries taken together.
 *   `key` is a stable per-option identifier; picks are an object keyed
 *   by it. `label` is the picker title. `choose` is 1 throughout the
 *   data (one alternative / `count` items); the count governs.
 * A gold-only option (no items, gold > 0) is folded into goldOption by
 * normalizePackageData as a defensive measure — the live route never
 * serves one, but an older reading of the contract did.
 *
 * The client sends PICKS ONLY (gear_choice, package_id,
 * package_picks as a JSON string — see stage1Persistence.js). The
 * SERVER resolves picks into inventory/equipment/gold and derives
 * HP/AC/speed at submit. Nothing here resolves items for the save.
 * Picks that stop applying when an alternative changes are PRUNED
 * here (stale-branch picks are an error server-side), never sent.
 *
 * Display-only numbers: package item prices/weights come from the
 * corrected 2024 equipment.json (never invented — an item the bank
 * cannot price shows no price, not a guess); the gold-fork total is
 * baseline × theme modifier via THEME_GOLD_MODIFIERS, display only,
 * the server is authoritative; HP/AC/speed below are computed from
 * the same rules for display only and are labelled server-derived
 * at save — the server recomputes them and never trusts these.
 *
 * Dedup rule (Zach, 2026-11-05, LOCKED): a proficiency granted twice
 * does not stack — the duplicate becomes a replacement pick of the
 * same type, never a boost. A category option already held (tool /
 * skill / language, from Stages 1/3/4) renders DISABLED, opacity
 * 0.55, with an " — already granted" suffix, never hidden.
 *
 * A choice carries a <Tip> only where the page has no description of
 * it (tooltip-rewrite; see Tooltip.jsx). No silent defaults: the fork starts
 * unpicked, every story field starts blank.
 *
 * State keys (draft state in the shell): gear_choice ('packages' |
 * 'gold'), package_id ('A' | 'B' | 'C'), package_picks
 * { <packageId>: { <choiceKey>: [names] | { alternative: n } } },
 * stage5PicksClass (local-mirror-only — the class the picks were made
 * for, so a class change clears them), plus the plain story columns
 * (alignment, faith, lifestyle, age, height, weight, eye_color,
 * hair_color, skin_color, physical_build, personality_traits, ideals,
 * bonds, flaws, organizations, allies, enemies, backstory,
 * other_notes). There is NO distinguishing-features column on
 * characters — the plan's field has no server home, so it is not
 * collected here.
 */

export const GOLD_SILENT_CLASSES = ['blackguard', 'magus', 'pugilist', 'scholar', 'spellshot', 'warden']

export function abilityModifier(score) {
  if (score == null || Number.isNaN(Number(score))) return null
  return Math.floor((Number(score) - 10) / 2)
}

export function formatModifier(mod) {
  if (mod == null) return '—'
  return mod >= 0 ? `+${mod}` : `${mod}`
}

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }

/** The starting-gold baseline for the gold fork: null when the class's book prints none. Accepts null, a number, or { gold } / { average }. */
export function goldOptionBaseline(goldOption) {
  if (goldOption == null) return null
  if (typeof goldOption === 'number') return Number.isFinite(goldOption) ? goldOption : null
  if (typeof goldOption === 'object') {
    const v = goldOption.gold ?? goldOption.average ?? goldOption.baseline ?? null
    return v == null || !Number.isFinite(Number(v)) ? null : Number(v)
  }
  return null
}

/** Display-only gold-fork total: baseline × theme modifier (THEME_GOLD_MODIFIERS). Null when there is no baseline. The server is authoritative. */
export function computedGold(baseline, themeId) {
  if (baseline == null) return null
  return applyGoldModifier(baseline, themeId)
}

/** Validate + normalize a starting-packages response into { classId, options, goldOption } or null when the shape is unusable. Never throws. A gold-only option (no items, gold > 0) is the gold fork, not a package: it folds into goldOption when the route did not already serve one, and leaves the package cards. */
export function normalizePackageData(data) {
  if (!data || typeof data !== 'object') return null
  if (!Array.isArray(data.options) || !data.options.length) return null
  const parsed = data.options
    .filter(o => o && typeof o === 'object' && typeof o.id === 'string' && Array.isArray(o.items))
    .map(o => ({ id: o.id, items: o.items, gold: Number.isFinite(Number(o.gold)) ? Number(o.gold) : 0 }))
  if (!parsed.length) return null
  let goldOption = data.goldOption ?? null
  let options = parsed
  const goldOnly = parsed.filter(o => o.items.length === 0 && o.gold > 0)
  const withItems = parsed.filter(o => o.items.length > 0)
  if (goldOnly.length && withItems.length) {
    if (goldOption == null) goldOption = goldOnly[0].gold
    options = withItems
  }
  return { classId: typeof data.classId === 'string' ? data.classId : '', options, goldOption }
}

// --- Item display prices/weights (corrected 2024 equipment.json) -----

const WEAPON_ROWS = [
  ...((equipmentData.simpleWeapons?.melee || [])),
  ...((equipmentData.simpleWeapons?.ranged || [])),
  ...((equipmentData.martialWeapons?.melee || [])),
  ...((equipmentData.martialWeapons?.ranged || [])),
]
const ARMOR_ROWS = [
  ...((equipmentData.armor?.light || [])),
  ...((equipmentData.armor?.medium || [])),
  ...((equipmentData.armor?.heavy || [])),
  ...((equipmentData.armor?.shields || [])),
]
const FOCUS_DETAIL_ROWS = [
  ...((equipmentData.musicalInstrumentDetails || [])),
  ...((equipmentData.arcaneFocusDetails || [])),
  ...((equipmentData.druidicFocusDetails || [])),
  ...((equipmentData.holySymbolDetails || [])),
]
const GEAR_ROWS = [
  ...((equipmentData.adventuringGear || [])),
  ...((equipmentData.ammunition || [])),
  ...((equipmentData.tools?.artisansTools || [])),
  ...((equipmentData.tools?.otherTools || [])),
  ...((equipmentData.tools?.gamingSets || [])),
  ...((equipmentData.mounts || [])),
  ...((equipmentData.tack || [])),
  ...((equipmentData.vehicles || [])),
  ...((equipmentData.waterVehicles || [])),
]

function normName(raw) {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function rowPrice(row) {
  if (!row) return null
  const costGp = row.costGp ?? null
  // The corrected bank stores gear weights BOTH ways: `weightLb` (a
  // number) and `weight` (a "29 lb" string) on the same row. Prefer
  // the number; parse a leading number out of a string; "—" or
  // missing is null (negligible / unknown), never a guess.
  let weight = row.weightLb ?? row.weight ?? null
  if (typeof weight === 'string') {
    const m = weight.match(/([\d.]+)/)
    weight = m ? Number(m[1]) : null
  }
  if (typeof weight !== 'number' || !Number.isFinite(weight)) weight = null
  if (costGp == null && weight == null) return null
  return { costGp, weight, cost: row.cost || (costGp != null ? `${costGp} gp` : null) }
}

/**
 * Display price/weight for an item name from equipment.json, or null
 * when the bank cannot price it (never invented). Matches the bank's
 * own names first, then the 2024 package spellings ("Studded Leather
 * Armor" → "Studded Leather"), focus parentheticals ("Arcane Focus
 * (crystal)" → "Crystal", "Druidic Focus (sprig of mistletoe)" →
 * "Sprig of Mistletoe"), and ammo bundles ("20 Arrows" →
 * "Arrows (20)"). Chapter-external package items (Sabre, A Worn
 * Leather-Bound Journal) have no bank row and show no price.
 */
export function priceForItem(rawName) {
  if (!rawName) return null
  const name = String(rawName).trim()
  const norm = normName(name)
  const allRows = [...WEAPON_ROWS, ...ARMOR_ROWS, ...FOCUS_DETAIL_ROWS, ...GEAR_ROWS]
  const exact = allRows.find(r => normName(r.name) === norm)
  if (exact) return rowPrice(exact)
  const noArmor = norm.replace(/ armor$/, '')
  const stripped = allRows.find(r => normName(r.name) === noArmor)
  if (stripped) return rowPrice(stripped)
  const paren = name.match(/\(([^)]+)\)/)
  if (paren) {
    const inner = normName(paren[1])
    const focus = FOCUS_DETAIL_ROWS.find(r => normName(r.name) === inner)
    if (focus) return rowPrice(focus)
    const weapon = WEAPON_ROWS.find(r => normName(r.name) === inner)
    if (weapon) return rowPrice(weapon)
  }
  const qty = name.match(/^(\d+)\s+(.+)$/)
  if (qty) {
    const bundled = GEAR_ROWS.find(r => normName(r.name) === normName(`${qty[2]} (${qty[1]})`))
    if (bundled) return rowPrice(bundled)
    // The chapter's bundle names ("Crossbow Bolts (20)", "Firearm
    // Bullets (10)") — the same free-text aliases the server resolver
    // carries, so a package spelling still prices.
    const bundleAliases = { arrows: 'Arrows', bolts: 'Crossbow Bolts', bullets: 'Firearm Bullets' }
    const alias = bundleAliases[normName(qty[2])]
    if (alias) {
      const aliased = GEAR_ROWS.find(r => normName(r.name) === normName(`${alias} (${qty[1]})`))
      if (aliased) return rowPrice(aliased)
    }
    const bare = allRows.find(r => normName(r.name) === normName(qty[2]))
    if (bare) return rowPrice(bare)
  }
  const pack = equipmentData.packs?.[name] || equipmentData.packs?.[Object.keys(equipmentData.packs || {}).find(k => normName(k) === norm)]
  if (pack) return rowPrice(pack)
  return null
}

/** Armor entry for an armor name from equipment.json, or null. Same name normalization as priceForItem. */
export function armorEntryFor(rawName) {
  if (!rawName) return null
  const norm = normName(rawName)
  const rows = [...((equipmentData.armor?.light || [])), ...((equipmentData.armor?.medium || [])), ...((equipmentData.armor?.heavy || []))]
  return rows.find(r => normName(r.name) === norm)
    || rows.find(r => normName(r.name) === norm.replace(/ armor$/, ''))
    || null
}

export function isShieldItem(rawName) {
  return normName(rawName) === 'shield'
}

// --- Package entry parsing -------------------------------------------
// String entries are a fallback only (the live route sends objects);
// the string phrases below parse the book's free-text lines the way
// the old fixtures wrote them, so a hand-written fixture still reads.

const CATEGORY_PHRASES = [
  [/artisan'?s tools or musical instrument/i, ['any_artisan_tool', 'any_musical_instrument']],
  [/musical instrument of your choice/i, ['any_musical_instrument']],
  [/any (?:\w+ )?simple melee weapons?/i, ['any_simple_melee_weapon']],
  [/any (?:\w+ )?martial melee weapons?/i, ['any_martial_melee_weapon']],
  [/any (?:\w+ )?simple ranged weapons?/i, ['any_simple_ranged_weapon']],
  [/any (?:\w+ )?martial ranged weapons?/i, ['any_martial_ranged_weapon']],
  [/any (?:\w+ )?simple weapons?/i, ['any_simple_weapon']],
  [/any (?:\w+ )?martial weapons?/i, ['any_martial_weapon']],
  [/any (light|medium|heavy) armor/i, null], // resolved below by the captured type
  [/any armor/i, ['any_armor']],
  [/any gaming set/i, ['any_gaming_set']],
  [/any tool kits?/i, ['any_tool_kit']],
  [/any arcane focus/i, ['any_arcane_focus']],
  [/any druidic focus/i, ['any_druidic_focus']],
  [/any holy symbol/i, ['any_holy_symbol']],
  [/any (musical )?instrument/i, ['any_musical_instrument']],
  [/any tool/i, ['any_tool']],
  [/any skill/i, ['any_skill']],
  [/any language/i, ['any_language']],
]

function countFromText(text) {
  const digit = String(text || '').match(/(\d+)/)
  if (digit) return Number(digit[1])
  const word = String(text || '').toLowerCase().match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/)
  return word ? NUMBER_WORDS[word[1]] : 1
}

function sentinelsFromText(text) {
  const t = String(text || '')
  for (const [re, sentinels] of CATEGORY_PHRASES) {
    const m = t.match(re)
    if (!m) continue
    if (sentinels) return sentinels
    if (m[1]) return [`any_${m[1].toLowerCase()}_armor`]
  }
  return null
}

function isFixedEntry(entry) {
  return entry && typeof entry.name === 'string' && typeof entry.quantity === 'number'
}
function isChoiceEntry(entry) {
  return entry && typeof entry.key === 'string' && typeof entry.choose === 'number'
    && typeof entry.count === 'number' && 'from' in entry
}
function isBundleEntry(entry) {
  return entry && Array.isArray(entry.items)
}

/** An alternative normalises to a list of entries: a bare array is itself, { items } unwraps, a fixed item or a choice entry stands alone. */
export function alternativeEntries(alternative) {
  if (Array.isArray(alternative)) return alternative
  if (isBundleEntry(alternative)) return alternative.items
  return [alternative]
}

/**
 * Parse one package entry into a renderable kind. Kinds: 'fixed'
 * (a named item, { name, quantity }), 'choice' (a picker,
 * { key, count, label, from }) where `from` is a sentinel string or
 * an array of alternatives, 'bundle' ({ entries, condition }), 'gold'
 * (gp inside the package, { amount }), 'text' (anything else,
 * rendered verbatim). Never throws; an unrecognised entry is 'text'.
 */
export function parsePackageItem(entry) {
  if (entry == null) return { kind: 'text', label: '' }
  if (typeof entry === 'string') {
    const text = entry.trim()
    if (!text) return { kind: 'text', label: '' }
    const gold = text.match(/^(\d+)\s*gp$/i)
    if (gold) return { kind: 'gold', amount: Number(gold[1]), label: text }
    if (/^any_[a-z_]+$/.test(text)) {
      return { kind: 'choice', key: text, count: 1, label: describeSentinel(text), from: text }
    }
    const sentinels = sentinelsFromText(text)
    if (sentinels) {
      return { kind: 'choice', key: text, count: countFromText(text), label: text, from: sentinels[0] }
    }
    const qty = text.match(/^(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(.+)$/i)
    if (qty) {
      const n = /^\d+$/.test(qty[1]) ? Number(qty[1]) : NUMBER_WORDS[qty[1].toLowerCase()]
      return { kind: 'fixed', name: qty[2].trim(), quantity: n, label: text }
    }
    return { kind: 'fixed', name: text, quantity: 1, label: text }
  }
  if (typeof entry === 'object') {
    if (isFixedEntry(entry)) {
      return { kind: 'fixed', name: String(entry.name), quantity: entry.quantity, label: String(entry.name) }
    }
    if (isChoiceEntry(entry)) {
      return { kind: 'choice', key: entry.key, count: choiceCountOf(entry), label: entry.label || entry.key, from: entry.from }
    }
    if (isBundleEntry(entry)) {
      return { kind: 'bundle', entries: entry.items, condition: entry.condition || null, label: '' }
    }
    if (Array.isArray(entry)) {
      return { kind: 'bundle', entries: entry, condition: null, label: '' }
    }
    if (Number.isFinite(Number(entry.gold))) {
      return { kind: 'gold', amount: Number(entry.gold), label: `${entry.gold} GP` }
    }
    if (entry.name) {
      return { kind: 'fixed', name: String(entry.name), quantity: Number.isFinite(Number(entry.quantity)) && Number(entry.quantity) > 0 ? Number(entry.quantity) : 1, label: entry.label || String(entry.name) }
    }
    if (entry.text || entry.label) {
      return { kind: 'text', label: String(entry.text || entry.label) }
    }
  }
  return { kind: 'text', label: String(entry) }
}

/** Plain-English label for one alternative (fixed item, nested choice, or bundle) for the radio list. */
export function alternativeLabel(alternative) {
  const entries = alternativeEntries(alternative)
  const parts = entries.map(e => {
    const p = parsePackageItem(e)
    if (p.kind === 'fixed') return `${p.quantity > 1 ? `${p.quantity} × ` : ''}${p.name}`
    if (p.kind === 'choice') return p.label
    if (p.kind === 'bundle') return alternativeLabel(e)
    if (p.kind === 'gold') return `${p.amount} GP`
    return p.label || ''
  }).filter(Boolean)
  return parts.join(' + ')
}

/** Condition text carried on a bundle alternative, if any ("Proficient with heavy armor" — display-only). */
export function alternativeCondition(alternative) {
  if (!alternative || typeof alternative !== 'object' || Array.isArray(alternative)) return null
  return typeof alternative.condition === 'string' && alternative.condition.trim()
    ? alternative.condition.trim()
    : null
}

/**
 * Choice keys reachable under the current picks: a choice's own key
 * always counts; a nested choice counts only when its alternative is
 * taken. Used to prune stale-branch picks (the resolver refuses a
 * pick that does not apply to the selected alternative).
 */
export function reachableChoiceKeys(entries, picks = {}) {
  const into = new Set()
  const walk = (list) => {
    for (const entry of list || []) {
      const p = parsePackageItem(entry)
      if (p.kind === 'choice') {
        into.add(p.key)
        if (Array.isArray(p.from)) {
          const taken = picks?.[p.key]
          if (taken && typeof taken === 'object' && !Array.isArray(taken) && Number.isInteger(taken.alternative)) {
            const alt = p.from[taken.alternative]
            if (alt !== undefined) walk(alternativeEntries(alt))
          }
        }
      } else if (p.kind === 'bundle') {
        walk(p.entries)
      }
    }
  }
  walk(entries)
  return into
}

/** Drop picks whose keys are not reachable under the current picks (stale branches). */
export function prunePicks(entries, picks = {}) {
  const keep = reachableChoiceKeys(entries, picks)
  const out = {}
  for (const [k, v] of Object.entries(picks || {})) {
    if (keep.has(k)) out[k] = v
  }
  return out
}

/**
 * Fixed items in a package option under the current picks — only the
 * TAKEN alternatives count (an untaken armor fork grants no armor).
 * Returns [{ name, quantity }]. Used for the derived-AC display.
 */
export function selectedFixedItems(option, picks = {}) {
  const out = []
  const walk = (list) => {
    for (const entry of list || []) {
      const p = parsePackageItem(entry)
      if (p.kind === 'fixed') out.push({ name: p.name, quantity: p.quantity })
      else if (p.kind === 'choice' && Array.isArray(p.from)) {
        const taken = picks?.[p.key]
        if (taken && typeof taken === 'object' && !Array.isArray(taken) && Number.isInteger(taken.alternative)) {
          const alt = p.from[taken.alternative]
          if (alt !== undefined) walk(alternativeEntries(alt))
        }
      } else if (p.kind === 'bundle') walk(p.entries)
    }
  }
  walk(option?.items || [])
  return out
}

/**
 * Display-only level-1 derived numbers, from the same rules the
 * server recomputes at submit — HP = hit die + Con mod (min 1),
 * AC = 10 + Dex mod, or armor base + Dex (light: full; medium:
 * capped at +2; heavy: none) + 2 for a shield, speed from the
 * species walk speed. Nulls where the inputs are not placed yet.
 * Never sent as authoritative — the server derives these at save.
 */
export function deriveLevel1Stats({ hitDie, conScore, dexScore, armorName, hasShield, walkSpeed }) {
  const conMod = abilityModifier(conScore)
  const dexMod = abilityModifier(dexScore)
  const hp = hitDie != null && conMod != null ? Math.max(1, hitDie + conMod) : null
  let ac = null
  let acNote = ''
  if (dexMod != null) {
    const armor = armorEntryFor(armorName)
    if (armor) {
      const dexPart = armor.armorType === 'light' ? dexMod
        : armor.armorType === 'medium' ? Math.min(dexMod, armor.maxDexBonus ?? 2)
        : 0
      ac = armor.baseAC + dexPart + (hasShield ? 2 : 0)
      acNote = `${armor.name} ${armor.baseAC} + Dex ${formatModifier(dexPart)}${hasShield ? ' + Shield 2' : ''}`
    } else {
      ac = 10 + dexMod
      acNote = `10 + Dex ${formatModifier(dexMod)} (before armor)`
    }
  }
  return {
    hp,
    // The minimum-1 rule governs the TOTAL, never the Con modifier:
    // "8 hit die + 4 Con modifier = 12". The minimum note attaches
    // to the total and shows only when it actually binds (hit die +
    // Con modifier below 1) — otherwise it is noise on a normal total.
    hpNote: hp == null ? '' : (hitDie + conMod < 1
      ? `${hitDie} hit die ${conMod < 0 ? '-' : '+'} ${Math.abs(conMod)} Con modifier; minimum 1 HP total`
      : `${hitDie} hit die ${conMod < 0 ? '-' : '+'} ${Math.abs(conMod)} Con modifier = ${hp}`),
    ac,
    acNote,
    speed: Number.isFinite(Number(walkSpeed)) ? Number(walkSpeed) : null,
  }
}

const ALIGNMENTS = ['Lawful Good', 'Neutral Good', 'Chaotic Good', 'Lawful Neutral', 'True Neutral', 'Chaotic Neutral', 'Lawful Evil', 'Neutral Evil', 'Chaotic Evil', 'Unaligned']
const LIFESTYLES = ['Wretched', 'Squalid', 'Poor', 'Modest', 'Comfortable', 'Wealthy', 'Aristocratic']
// The story questions, one tile each; one is open at a time.
const STORY_QUESTIONS = [
  ['personality_traits', 'Personality'], ['ideals', 'Ideals'], ['bonds', 'Bonds'], ['flaws', 'Flaws'],
  ['backstory', 'Backstory'], ['organizations', 'Organizations'], ['allies', 'Allies'], ['enemies', 'Enemies'],
  ['other_notes', 'Other notes'],
]

export default function Stage5GearStory({ state, set, themes = null, speciesEntry = null, speciesEntries = null, originPlaces = null, isEdit = false }) {
  const unknownGroup = originPlaces ? organizationNotThere(state.organizations, originPlaces.year, originPlaces.held?.organizations) : ''
  const classId = state.classId || ''
  const cls = classesData[classId] || null
  const className = cls?.name || (classId ? classId : '')
  const themeId = state.themeId || ''
  const themeList = Array.isArray(themes) ? themes : (Array.isArray(themes?.themes) ? themes.themes : null)
  const theme = (themeList || []).find(t => t.id === themeId) || null
  // The finished scores are stored only once all six are placed, so a single
  // placed score is worked out here: hit points need only Constitution.
  const scoreFor = (ab) => {
    const stored = state.ability_scores?.[ab]
    if (stored != null) return stored
    const total = finalForAbility(ab, state.base_scores?.[ab] ?? null,
      resolveSpeciesASI(speciesEntry, state.subrace).fixed, state.ability_choice_picks, resolveThemeASI(theme))
    return total
  }
  const gearChoice = state.gear_choice || ''
  const packageId = state.package_id || ''
  const packagePicks = state.package_picks || {}

  const update = (patch) => set(prev => ({ ...prev, ...patch }))

  // --- Starting packages: fetch from the route when class changes ----
  const [packageData, setPackageData] = useState(null)
  const [packagesLoading, setPackagesLoading] = useState(false)
  const [packagesFailed, setPackagesFailed] = useState(false)
  // story-starters: which story fields have "Other / write your own"
  // open (a fresh Other with nothing typed yet has no stored value to
  // show it by — same reason Stage 1 keeps regionOtherOpen).
  const [starterOtherOpen, setStarterOtherOpen] = useState({})
  // Which story question is open. Screen only; never saved.
  const [storyQuestion, setStoryQuestion] = useState('personality_traits')
  const showQuestion = (key) => storyQuestion === key
  useEffect(() => {
    if (!classId) { setPackageData(null); setPackagesFailed(false); setPackagesLoading(false); return }
    let live = true
    setPackagesLoading(true)
    setPackagesFailed(false)
    fetch(`/api/starting-packages/${encodeURIComponent(classId)}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => {
        if (!live) return
        setPackagesLoading(false)
        const norm = normalizePackageData(d)
        if (norm) { setPackageData(norm); setPackagesFailed(false) }
        else { setPackageData(null); setPackagesFailed(true) }
      })
      .catch((err) => {
        if (!live) return
        console.warn('[creator] /api/starting-packages unreachable:', err?.message || err)
        setPackagesLoading(false)
        setPackageData(null)
        setPackagesFailed(true)
      })
    return () => { live = false }
  }, [classId])

  // Class change clears Stage 5 picks made for the old class (plan
  // Page 9 rule, same as Stage 4). stage5PicksClass records which
  // class the current picks belong to; first arrival just records.
  useEffect(() => {
    if (!classId) return
    const recorded = state.stage5PicksClass || ''
    if (!recorded) {
      const hasPicks = !!gearChoice || !!packageId || Object.keys(packagePicks).length > 0
      update({ stage5PicksClass: classId, ...(hasPicks ? { gear_choice: '', package_id: '', package_picks: {} } : {}) })
      return
    }
    if (recorded !== classId) {
      update({ stage5PicksClass: classId, gear_choice: '', package_id: '', package_picks: {} })
    }
    // Runs only when the picked class changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId])

  const goldBaseline = goldOptionBaseline(packageData?.goldOption ?? null)
  const goldTotal = computedGold(goldBaseline, themeId)
  // A past with a kit or coin of its own adds it to whichever is taken here.
  const past = isEdit ? null : themeGear(theme, state.themePicks)
  const selectedOption = (packageData?.options || []).find(o => o.id === packageId) || null
  const selectedPicks = packagePicks[packageId] || {}

  // Dedup held sets (Stages 1/3/4): a category option already held
  // grays out. Instruments and tools are tool proficiencies; skills
  // and languages read their own lists. Weapons, armor, packs, and
  // focuses have no held list in state, so nothing grays out there.
  const heldForSentinel = (sentinel) => {
    if (/skill/.test(sentinel)) return [...(state.skills || [])]
    if (/language/.test(sentinel)) return [...(state.languages || [])]
    if (/tool|instrument|focus/.test(sentinel)) return [...(state.tool_proficiencies || [])]
    return []
  }

  const pickPackage = (id) => update({ gear_choice: 'packages', package_id: id })
  const pickGold = () => {
    if (goldBaseline == null) return
    update({ gear_choice: 'gold' })
  }
  // Sentinel-category pick: one slot of a `count`-slot pick, stored as
  // an array under the choice key. Switching an alternative prunes
  // stale-branch picks (the resolver refuses them).
  const setSentinelPick = (optionId, key, slot, value) => {
    const cur = (packagePicks[optionId] || {})
    const existing = Array.isArray(cur[key]) ? cur[key] : []
    const next = [...existing]
    while (next.length <= slot) next.push('')
    next[slot] = value
    const compacted = next.filter(v => v !== '')
    const opt = (packageData?.options || []).find(o => o.id === optionId)
    const pruned = opt ? prunePicks(opt.items, { ...cur, [key]: compacted }) : { ...cur, [key]: compacted }
    update({ package_picks: { ...packagePicks, [optionId]: pruned } })
  }
  const setAlternativePick = (optionId, key, index) => {
    const cur = (packagePicks[optionId] || {})
    const opt = (packageData?.options || []).find(o => o.id === optionId)
    const pruned = opt ? prunePicks(opt.items, { ...cur, [key]: { alternative: index } }) : { ...cur, [key]: { alternative: index } }
    update({ package_picks: { ...packagePicks, [optionId]: pruned } })
  }

  // Derived numbers (display only — the server recomputes at save).
  const walkSpeed = state.mixedAncestry?.speed
    ?? speciesEntry?.speeds?.walk
    ?? speciesEntry?.speed
    ?? 30
  const selectedNames = selectedOption ? selectedFixedItems(selectedOption, selectedPicks).map(i => i.name) : []
  const selectedArmor = selectedNames.map(armorEntryFor).find(Boolean)?.name || null
  const selectedShield = selectedNames.some(isShieldItem)
  const derived = deriveLevel1Stats({
    hitDie: cls?.hitDie ?? null,
    conScore: scoreFor('con'),
    dexScore: scoreFor('dex'),
    armorName: gearChoice === 'packages' ? selectedArmor : null,
    hasShield: gearChoice === 'packages' ? selectedShield : false,
    walkSpeed,
  })

  const selectStyle = {
    width: '100%', padding: '10px 12px', fontFamily: 'var(--serif)',
    fontSize: 16, background: 'var(--paper, #fff)', color: 'var(--ink, #222)',
    border: '1px solid var(--rule, #888)', borderRadius: 6
  }
  const inputStyle = {
    width: '100%', padding: '10px 12px', fontFamily: 'var(--serif)',
    fontSize: 16, background: 'var(--paper, #fff)', color: 'var(--ink, #222)',
    border: '1px solid var(--rule, #888)', borderRadius: 6
  }
  const labelStyle = { display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '18px 0 6px' }
  // One shared checkbox-row style (creator test-notes #13/#18/#19,
  // extended to Stage 5 in round 2): a flex row keeps the radio /
  // checkbox on the same horizontal plane as its name. The input
  // never shrinks; the label text takes the rest of the row.
  const checkStyle = { display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '4px 0' }
  const checkInputStyle = { flex: '0 0 auto' }

  // Recursive entry renderer: fixed items, sentinel pickers,
  // alternative forks (with their taken branch rendered nested),
  // bundles. `picks` is this option's picks object.
  const renderEntries = (entries, optionId, picks) => (
    <ul style={{ fontFamily: 'var(--serif)', fontSize: 15, margin: '6px 0 0 20px' }}>
      {(entries || []).map((entry, idx) => {
        const parsed = parsePackageItem(entry)
        const key = `${optionId}-entry-${idx}`
        if (parsed.kind === 'gold') {
          return <li key={key}>and {parsed.amount} GP</li>
        }
        if (parsed.kind === 'text') {
          return <li key={key}>{parsed.label}</li>
        }
        if (parsed.kind === 'bundle') {
          return (
            <li key={key}>
              {parsed.condition && <span>({parsed.condition}) </span>}
              {renderEntries(parsed.entries, optionId, picks)}
            </li>
          )
        }
        if (parsed.kind === 'choice') {
          if (typeof parsed.from === 'string') {
            const optionList = resolveChoiceOptions({ options: parsed.from }) || []
            const held = heldForSentinel(parsed.from)
            const count = parsed.count || 1
            const slots = normalizeChoiceValues(picks?.[parsed.key], count)
            const heading = parsed.label && parsed.label !== parsed.key
              ? parsed.label
              : `Choose ${count > 1 ? `${count} ` : ''}${describeSentinel(parsed.from)}`
            if (!optionList.length) {
              return (
                <li key={key}>
                  <span style={labelStyle}>{heading}
                    <Tip text="Write in the one you want. You start with what you name here." />
                  </span>
                  {slots.map((slotVal, slot) => (
                    <input
                      key={slot}
                      type="text"
                      aria-label={`${heading} ${slot + 1}`}
                      value={slotVal}
                      onChange={e => setSentinelPick(optionId, parsed.key, slot, e.target.value)}
                      style={{ ...inputStyle, marginTop: 4 }}
                      placeholder={`Choose ${describeSentinel(parsed.from)}`}
                    />
                  ))}
                </li>
              )
            }
            return (
              <li key={key}>
                <span style={labelStyle}>{heading}
                  <Tip text="You set out with what you choose here. Anything you already have can’t be chosen again." />
                </span>
                {slots.map((slotVal, slot) => (
                  <select
                    key={slot}
                    aria-label={`${heading} ${slot + 1}`}
                    value={slotVal}
                    onChange={e => setSentinelPick(optionId, parsed.key, slot, e.target.value)}
                    style={{ ...selectStyle, marginTop: 4 }}
                  >
                    <option value="">—</option>
                    {optionList.map(o => {
                      const heldOpt = isHeldOption(o.value, held)
                      const taken = slots.includes(o.value) && slotVal !== o.value
                      return (
                        <option key={o.value} value={o.value} disabled={heldOpt || taken}>
                          {o.label}{heldOpt ? ' — already granted' : ''}
                        </option>
                      )
                    })}
                  </select>
                ))}
              </li>
            )
          }
          // Array `from`: one alternative, rendered as radios; the
          // taken alternative's entries render nested beneath it.
          // `condition` on an alternative is display-only — shown,
          // never enforced (the resolver has no proficiency data).
          const taken = picks?.[parsed.key]
          const takenIndex = taken && typeof taken === 'object' && !Array.isArray(taken) && Number.isInteger(taken.alternative)
            ? taken.alternative
            : null
          return (
            <li key={key}>
              <span style={labelStyle}>{parsed.label}
                <Tip text={parsed.from.some(alternativeCondition) ? 'You set out with only the one you choose. Words in parentheses tell you whom that choice is meant for.' : 'You set out with only the one you choose.'} />
              </span>
              <div role="group" aria-label={parsed.label} style={{ marginLeft: 12 }}>
                {parsed.from.map((alt, altIdx) => {
                  const cond = alternativeCondition(alt)
                  return (
                    <label key={altIdx} style={checkStyle}>
                      <input
                        type="radio" name={`stage5-${optionId}-${parsed.key}`} value={altIdx}
                        style={checkInputStyle}
                        checked={takenIndex === altIdx}
                        onChange={() => setAlternativePick(optionId, parsed.key, altIdx)}
                      /> {alternativeLabel(alt)}
                      {cond && <span style={{ opacity: 0.75 }}> ({cond})</span>}
                    </label>
                  )
                })}
              </div>
              {takenIndex != null && parsed.from[takenIndex] !== undefined && (
                <div style={{ marginLeft: 12 }}>
                  {renderEntries(alternativeEntries(parsed.from[takenIndex]), optionId, picks)}
                </div>
              )}
            </li>
          )
        }
        const price = priceForItem(parsed.name)
        return (
          <li key={key}>
            {parsed.quantity > 1 ? `${parsed.quantity} × ` : ''}{parsed.name}
            {price?.cost ? ` — ${price.cost}` : ''}
            {price?.weight != null && price.weight !== 0 ? `, ${price.weight} lb` : ''}
          </li>
        )
      })}
    </ul>
  )

  // Story fields (R2-14): the description renders INLINE under the
  // label, visible without hovering — the ? button is gone where its
  // text is now inline. These two helpers serve the Story section
  // only, so nothing else on the stage changes. `guide` is extra
  // prompt lines under the description (personality traits only):
  // questions to answer, never sample traits.
  const textField = (key, label, tip, multiline = false, guide = null) => (
    <div key={key}>
      <label style={labelStyle}>{label}</label>
      <div className="help" style={{ fontStyle: 'normal', marginTop: 2 }}>{tip}</div>
      {guide && (
        <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
          {guide.map(q => (<div key={q}>· {q}</div>))}
        </div>
      )}
      {multiline ? (
        <textarea
          aria-label={label}
          value={state[key] || ''}
          onChange={e => update({ [key]: e.target.value })}
          rows={3}
          style={{ ...inputStyle, minHeight: 72 }}
        />
      ) : (
        <input
          type="text"
          aria-label={label}
          value={state[key] || ''}
          onChange={e => update({ [key]: e.target.value })}
          style={inputStyle}
        />
      )}
    </div>
  )
  // creator-round-3 items 5–6: `describe(value)` returns the chosen
  // option's own description (alignment, deity, lifestyle + daily cost),
  // shown under the select — a native select has no per-option slot.
  const selectField = (key, label, tip, options, describe = null) => {
    const chosen = state[key] || ''
    const chosenText = chosen && describe ? describe(chosen) : null
    return (
      <div key={key}>
        <label style={labelStyle}>{label}</label>
        <div className="help" style={{ fontStyle: 'normal', marginTop: 2 }}>{tip}</div>
        {key === 'faith' ? (
          <select
            aria-label={label}
            value={chosen}
            onChange={e => update({ [key]: e.target.value })}
            style={selectStyle}
          >
            <option value="">—</option>
            {options.map(o => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        ) : (
          <div role="group" aria-label={label} className="cr-tiles" style={{ marginTop: 6 }}>
            {options.map(o => (
              <button key={o} type="button" className="cr-tile" data-value={o} aria-pressed={chosen === o}
                onClick={() => update({ [key]: chosen === o ? '' : o })}>
                {o}
              </button>
            ))}
          </div>
        )}
        {chosenText && (
          <div className="help" data-choice-description={key} style={{ fontStyle: 'normal', marginTop: 4, color: 'var(--ink-2)' }}>
            <strong>{chosen}:</strong> {chosenText}
          </div>
        )}
      </div>
    )
  }
  // story-starters job: a story field with a starter set for this
  // character (storyStarters.js — theme for personality / ideals /
  // bonds / flaws / backstory, species and size for appearance) shows
  // the list plus "Other / write your own"; a field with no set keeps
  // its plain text box (textField, unchanged). The pick is the plain
  // string the field already stores.
  const sourceLine = (starters) => (
    <div className="help" data-starter-source={starters.field} style={{ fontStyle: 'normal', marginTop: 4, color: 'var(--ink-2)' }}>{starters.source}</div>
  )
  // A finished character keeps its size, so there is nothing to tell them.
  const heightNote = isEdit ? '' : unreadHeightNote(state, speciesEntry, speciesEntries)
  const setOther = (key, open) => setStarterOtherOpen(prev => ({ ...prev, [key]: open }))
  const starterField = (key, label, tip, multiline = false, guide = null) => {
    const starters = storyStarterOptions(key, state, speciesEntry)
    if (!starters) return textField(key, label, tip, multiline, guide)
    if (starters.multi) {
      const ticked = new Set(checkedMoments(state[key], starters))
      return (
        <div key={key} data-starter-field={key}>
          <label style={labelStyle}>{label}</label>
          <div className="help" style={{ fontStyle: 'normal', marginTop: 2 }}>{tip}</div>
          {sourceLine(starters)}
          <div style={{ marginTop: 6 }}>
            {starters.options.map(o => (
              <label key={o.value} style={{ display: 'block', margin: '4px 0', fontFamily: 'var(--serif)', fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={ticked.has(o.value)}
                  onChange={e => update({ [key]: toggleMoment(state[key], o.value, e.target.checked) })}
                /> {o.label}
              </label>
            ))}
          </div>
          <textarea
            aria-label={label}
            value={state[key] || ''}
            onChange={e => update({ [key]: e.target.value })}
            rows={5}
            placeholder="Write your own here, alongside any moments you ticked."
            style={{ ...inputStyle, minHeight: 96, marginTop: 6 }}
          />
        </div>
      )
    }
    const shown = pickerState(state[key], starters)
    const otherShown = starterOtherOpen[key] === true || shown.mode === 'other'
    if (starters.driver === 'theme') {
      return (
        <div key={key} data-starter-field={key}>
          <label style={labelStyle}>{label}</label>
          <div className="help" style={{ fontStyle: 'normal', marginTop: 2 }}>{tip}</div>
          {guide && (
            <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
              {guide.map(q => (<div key={q}>· {q}</div>))}
            </div>
          )}
          {sourceLine(starters)}
          <div role="radiogroup" aria-label={label} style={{ marginTop: 6 }}>
            {starters.options.map(o => (
              <label key={o.value} style={{ display: 'block', margin: '4px 0', fontFamily: 'var(--serif)', fontSize: 14 }}>
                <input
                  type="radio" name={`starter-${key}`}
                  checked={!otherShown && shown.value === o.value}
                  onChange={() => { setOther(key, false); update({ [key]: o.value }) }}
                /> {o.alignment && <span title="The alignment this suits best. A guide, not a limit." style={{ fontSize: 12, color: 'var(--ink-2)', border: '1px solid var(--rule, #ccc)', padding: '0 4px', marginRight: 4 }}>{ALIGNMENT_TAG_NAMES[o.alignment] || o.alignment}</span>} {o.label}
              </label>
            ))}
            <label style={{ display: 'block', margin: '4px 0', fontFamily: 'var(--serif)', fontSize: 14 }}>
              <input
                type="radio" name={`starter-${key}`}
                checked={otherShown}
                onChange={() => setOther(key, true)}
              /> Other — write your own
            </label>
          </div>
          {otherShown && (
            <textarea
              aria-label={`${label} (your own words)`}
              value={state[key] || ''}
              onChange={e => update({ [key]: e.target.value })}
              rows={3}
              placeholder="Write your own — or edit the starter you picked."
              style={{ ...inputStyle, minHeight: 72, marginTop: 6 }}
            />
          )}
        </div>
      )
    }
    return (
      <div key={key} data-starter-field={key}>
        <label style={labelStyle}>{label}</label>
        <div className="help" style={{ fontStyle: 'normal', marginTop: 2 }}>{tip}</div>
        <select
          aria-label={label}
          value={otherShown ? OTHER_STARTER_VALUE : shown.value}
          onChange={e => {
            if (e.target.value === OTHER_STARTER_VALUE) { setOther(key, true); update({ [key]: '' }) }
            else { setOther(key, false); update({ [key]: e.target.value }) }
          }}
          style={selectStyle}
        >
          <option value="">—</option>
          {starters.options.map(o => (<option key={o.value} value={o.value}>{o.label}</option>))}
          <option value={OTHER_STARTER_VALUE}>Other… (type your own)</option>
        </select>
        {sourceLine(starters)}
        {otherShown && (
          <input
            type="text"
            aria-label={`${label} (your own words)`}
            value={state[key] || ''}
            onChange={e => update({ [key]: e.target.value })}
            style={{ ...inputStyle, marginTop: 6 }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="card">
      <h1 className="h-step">Gear &amp; Story</h1>
      <p className="lede" style={{ marginTop: 12 }}>
        Your equipment is final once you create your character. Everything else here can be changed later.
      </p>

      {!classId && (
        <div className="help" style={{ fontStyle: 'normal' }}>
          No class picked yet — pick one on the Class screen first. Starting
          equipment packages are per-class.
        </div>
      )}

      {/* ---- Starting equipment ---- */}
      <div>
      <h2 style={{ marginTop: 22 }}>Take a kit, or take coin</h2>

      {classId && packagesLoading && (
        <div className="help" style={{ fontStyle: 'normal' }}>
          Loading {className || classId}&apos;s starting packages…
        </div>
      )}
      {classId && packagesFailed && (
        <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
          Couldn&apos;t load the starting packages — reload the page to try again. What you write below is still kept.
        </div>
      )}

      {classId && packageData && (
        <div className="cr-gear">
          <div role="group" aria-label="Equipment or gold">
            {packageData.options.map(option => {
              const chosen = gearChoice === 'packages' && packageId === option.id
              return (
                <div
                  key={option.id}
                  className="cr-gearcard"
                  style={{ padding: '12px 14px' }}
                >
                  <label style={{ ...checkStyle, fontWeight: 700 }}>
                    <input
                      type="radio" name="stage5-package" value={option.id}
                      style={checkInputStyle}
                      checked={chosen}
                      onChange={() => pickPackage(option.id)}
                    /> Package ({option.id})
                    {chosen && <span className="cr-chosen">Chosen</span>}
                  </label>
                  {renderEntries(option.items, option.id, packagePicks[option.id] || {})}
                  {option.gold > 0 && (
                    <div style={{ fontFamily: 'var(--serif)', fontSize: 15, marginTop: 6 }}>
                      You also get {option.gold} GP to spend.
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div
            className="cr-gearcard"
            style={{ padding: '12px 14px', opacity: goldBaseline == null ? 0.55 : 1 }}
          >
            <label style={{ ...checkStyle, fontWeight: 700 }}>
              <input
                type="radio" name="stage5-package" value="gold"
                style={checkInputStyle}
                checked={gearChoice === 'gold'}
                disabled={goldBaseline == null}
                onChange={pickGold}
              /> Take gold instead
              {gearChoice === 'gold' && <span className="cr-chosen">Chosen</span>}
            </label>
            {goldBaseline != null && (
              <div style={{ fontFamily: 'var(--serif)', fontSize: 15, marginTop: 6 }}>
                Your class starts with {goldBaseline} GP.
                {theme?.starting_kit && past?.gold > 0 && <> Your past adds {past.gold} GP, so you would start with <strong>{goldTotal + past.gold} GP</strong>.</>}
                {theme && !theme.starting_kit && (() => {
                  const mod = THEME_GOLD_MODIFIERS[themeId] ?? 0
                  const delta = (goldTotal ?? goldBaseline) - goldBaseline
                  const pct = Math.round(Math.abs(mod) * 100)
                  const change = mod === 0
                    ? '0% (no change)'
                    : (mod > 0 ? `+${pct}% (+${delta} GP)` : `−${pct}% (−${Math.abs(delta)} GP)`)
                  const why = mod >= 0.25 ? 'People with this background left home well supported, so they start with extra funds.'
                    : mod > 0 ? 'People with this background set out modestly resourced, a little ahead of the class norm.'
                    : mod === 0 ? 'People with this background set out with exactly what the class normally gets — no more, no less.'
                    : 'People with this background set out with less than the class normally gets.'
                  return (
                    <>
                      {' '}Your {theme.name} background changes that by {change}. {why}{' '}
                      You would start with <strong>{goldTotal} GP</strong>.
                    </>
                  )
                })()}
                {!theme && <> · no theme picked yet — pick one on the Past screen to see how it changes this</>}
              </div>
            )}
            {goldBaseline == null && (
              <div style={{ fontFamily: 'var(--serif)', fontSize: 15, marginTop: 6 }}>
                {className || classId} has no option to take gold instead.
              </div>
            )}
          </div>
        </div>
      )}

      {theme?.starting_kit && !isEdit && (
        <div id="stage5-past-gear" style={{ fontFamily: 'var(--serif)', fontSize: 15, marginTop: 14 }}>
          <strong>From your past</strong>
          <div>{past
            ? `Whichever you take, you also bring ${[gearWords(past.items), `${past.gold} GP`].filter(Boolean).join(', and ')}.`
            : 'You also bring something from your past. Choose what on the Past screen.'}</div>
        </div>
      )}

      {/* ---- Derived numbers (display only) ---- */}
      <h2 style={{ fontFamily: 'var(--serif)', fontSize: 19, marginTop: 22 }}>
        What you start with
      </h2>
      <div style={{ fontFamily: 'var(--serif)', fontSize: 15, marginTop: 6 }}>
        <div>Hit points: {derived.hp == null ? '— set Constitution on the Abilities screen first' : `${derived.hp} (${derived.hpNote})`}</div>
        <div>Armor class: {derived.ac == null ? '— set Dexterity on the Abilities screen first' : `${derived.ac} (${derived.acNote})`}</div>
        <div>Walk speed: {derived.speed == null ? '—' : `${derived.speed} ft`}</div>
      </div>
      <div className="help" style={{ fontStyle: 'normal' }}>
        These come from your choices so far.
        {gearChoice === 'gold' && ' If you take gold, armor class is shown without armor until you buy some.'}
      </div>

      </div>

      {/* ---- Outlook and appearance ---- */}
      <div>
      <h2 style={{ marginTop: 32 }}>Outlook and appearance</h2>

      {selectField('alignment', 'Alignment', 'Your character’s moral outlook: one of the nine alignments, or Unaligned if none of them fits. It guides how you play your character and how the world responds to you; it never changes your abilities. Choose one before you finish. You can change it later.', ALIGNMENTS, (v) => ALIGNMENT_DESCRIPTIONS[v] || null)}
      {selectField('faith', 'Faith', 'The god you follow, if any, from the deities of the Forgotten Realms. None is a real answer: a character who follows no god meets the world differently from a devout one. Choose one before you finish. You can change it later.', ['None', ...Object.values(deitiesData).map(d => d.name)], (v) => Object.values(deitiesData).find(d => d.name === v)?.description || null)}
      {selectField('lifestyle', 'Lifestyle', 'How you live between adventures, from Wretched to Aristocratic. It sets what you pay each day for food, lodging, and upkeep. Choose one before you finish. You can change it later.', LIFESTYLES, (v) => {
        const l = LIFESTYLE_DETAILS.find(x => x.name === v)
        return l ? `${l.description} Cost: ${formatDailyCost(l.costPerDayCp)}.` : null
      })}

      <div className="help" style={{ fontStyle: 'normal', margin: '18px 0 0' }}>All seven below are needed before your character is created; you can change them later.</div>
      <div className="cr-fieldgrid">
        {starterField('age', 'Age', 'How old you are, in years or by your people’s own reckoning.')}
        <div>
          {starterField('height', 'Height', 'How tall you are, in feet and inches or your people’s own measure.')}
          {heightNote && (
            <div className="help" role="status" data-height-note style={{ fontStyle: 'normal', marginTop: 4, color: 'var(--ink-2)' }}>{heightNote}</div>
          )}
        </div>
        {starterField('weight', 'Weight', 'How much you weigh.')}
        {starterField('physical_build', 'Build', 'Your build: slender, stocky, wiry, broad, or in your own words.')}
        {starterField('eye_color', 'Eyes', 'The color of your eyes.')}
        {starterField('hair_color', 'Hair', 'Your hair’s color and style — or none at all, or something stranger.')}
        {starterField('skin_color', 'Skin', 'The color and texture of your skin.')}
      </div>
      </div>

      {pathChoicesOnGear(theme) && (
        <div id="stage5-service">
          <h2 style={{ marginTop: 32 }}>Your service as a {theme.name.toLowerCase()}</h2>
          <ThemePathChoices theme={theme} state={state} set={set} />
        </div>
      )}

      {/* ---- Story ---- */}
      <div className="cr-story">
      <h2 style={{ marginTop: 32 }}>Your story, one question at a time</h2>
      <div className="help" style={{ fontStyle: 'normal' }}>All optional.</div>
      <div role="group" aria-label="Story questions" className="cr-tiles" style={{ marginTop: 14 }}>
        {STORY_QUESTIONS.map(([key, label]) => (
          <button key={key} type="button" className="cr-tile" aria-pressed={storyQuestion === key} onClick={() => setStoryQuestion(key)}>
            {label}{String(state[key] || '').trim() ? ' ✓' : ''}
          </button>
        ))}
      </div>
      <div hidden={!showQuestion('personality_traits')}>
      {starterField('personality_traits', 'Personality traits', 'How you act: your habits, mannerisms, and the things people notice first. The DM uses this to shape how the world reacts to you. Optional; you can change it later.', true, [
        'What do people notice about you first?',
        'What habit gives you away?',
        'What do you do when you’re nervous?',
      ])}
      </div>
      <div hidden={!showQuestion('ideals')}>
      {starterField('ideals', 'Ideals', 'The principles you live by — the beliefs you would never give up. The DM will put them to the test. Optional; you can change it later.', true)}
      </div>
      <div hidden={!showQuestion('bonds')}>
      {starterField('bonds', 'Bonds', 'The people, places, and promises you are tied to. The DM weaves them into your story. Optional; you can change it later.', true)}
      </div>
      <div hidden={!showQuestion('flaws')}>
      {starterField('flaws', 'Flaws', 'Your weaknesses — the fears, vices, and blind spots the world can use against you. Optional; you can change it later.', true)}
      </div>
      <div hidden={!showQuestion('organizations')}>
      {textField('organizations', 'Organizations', 'The groups you belong to: a guild, a temple, an order, a crew. Optional; you can change it later.', true)}
      {unknownGroup && <div className="cr-error" role="alert">{unheardOfGroup(unknownGroup)}</div>}
      </div>
      <div hidden={!showQuestion('allies')}>
      {textField('allies', 'Allies', 'The people on your side: friends, patrons, and those who owe you a favor. Optional; you can change it later.', true)}
      </div>
      <div hidden={!showQuestion('enemies')}>
      {textField('enemies', 'Enemies', 'The people against you: rivals, hunters, and those you owe. Optional; you can change it later.', true)}
      </div>
      <div hidden={!showQuestion('backstory')}>
      {starterField('backstory', 'Backstory', 'Your story so far, in your own words: where you come from and what brought you here. The DM reads it and weaves it into the adventure. Optional; you can change it later.', true)}
      </div>
      <div hidden={!showQuestion('other_notes')}>
      {textField('other_notes', 'Other notes', 'Anything else you would like the DM to know about your character. Optional; you can change it later.', true)}
      </div>

      </div>
    </div>
  )
}

/**
 * Size comes from height (Zach, 2026-12-10). The creator never asks for
 * a size: 4'0" or shorter is Small, 4'1" or taller is Medium. A species
 * with one size keeps it whatever the height says; the rule decides only
 * where the species allows both (Human, Aasimar, Tiefling, and a Mixed
 * Ancestry whose parents give both).
 */
import { allowedSizesForParents, isMixedAncestry } from './mixedAncestry.js'

export const SMALL_MAX_INCHES = 48

/**
 * Total inches from a typed or picked height, or null when it is not
 * feet and/or inches: 4'1", 4’1, 4 ft 1 in, 4 feet 1 inch, 4', 4.5 ft,
 * 50 inches. A trailing "(124 cm)" or "tall" is ignored.
 */
export function parseHeightInches(text) {
  const s = String(text ?? '')
    .toLowerCase()
    .replace(/[’‘′]/g, "'")
    .replace(/[“”″]|''/g, '"')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\btall\b/g, ' ')
    .trim()
  const feet = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|feet\b|foot\b|ft\b\.?|ft(?=\d))\s*(?:,|and\b)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|inches\b|inch\b|in\b\.?)?)?$/)
  if (feet) {
    const inches = Number(feet[2] || 0)
    return inches < 12 ? Number(feet[1]) * 12 + inches : null
  }
  const inchesOnly = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|inches\b|inch\b|in\b\.?)$/)
  return inchesOnly ? Number(inchesOnly[1]) : null
}

export const UNREAD_HEIGHT_NOTE = 'That height could not be read as feet and inches, so your people’s usual size is being used.'

/**
 * The note to show under the height field, or ''. Only when a typed height
 * cannot be read AND the size would have depended on it: a one-size
 * species or pair is never affected by what was typed.
 */
export function unreadHeightNote(state, speciesEntry, speciesEntries) {
  if (!String(state.height || '').trim() || parseHeightInches(state.height) != null) return ''
  const allowed = isMixedAncestry(state)
    ? allowedSizesForParents((state.mixedAncestry.parents || []).filter(Boolean), speciesEntries)
    : (speciesEntry?.sizes || [])
  return allowed.length > 1 ? UNREAD_HEIGHT_NOTE : ''
}

/**
 * The character's size, or '' when nothing decides it yet (no species,
 * or a species with both sizes and no height). A height that cannot be
 * read gives the species' usual size.
 */
export function deriveSize(state, speciesEntry, speciesEntries) {
  let allowed
  let usual
  if (isMixedAncestry(state)) {
    const parents = (state.mixedAncestry?.parents || []).filter(Boolean)
    if (parents.length !== 2) return ''
    allowed = allowedSizesForParents(parents, speciesEntries)
    // Two peoples have no single usual size: Medium when either allows it.
    usual = allowed.includes('Medium') ? 'Medium' : allowed[0]
  } else {
    if (!speciesEntry) return ''
    allowed = speciesEntry.sizes?.length ? speciesEntry.sizes : [speciesEntry.size].filter(Boolean)
    usual = speciesEntry.size
  }
  if (allowed.length < 2) return allowed[0] || ''
  if (!String(state.height || '').trim()) return ''
  const inches = parseHeightInches(state.height)
  if (inches == null) return usual
  const size = inches <= SMALL_MAX_INCHES ? 'Small' : 'Medium'
  return allowed.includes(size) ? size : usual
}

/**
 * `state` with its size brought into line with its height. Returns the
 * same object when nothing changes. A Mixed Ancestry record owns its
 * own size field.
 */
export function withDerivedSize(state, speciesEntry, speciesEntries) {
  const mixed = isMixedAncestry(state)
  // Species list not loaded (or no species yet): leave what is stored.
  if (!mixed && !speciesEntry) return state
  const size = deriveSize(state, speciesEntry, speciesEntries)
  if (mixed) {
    if ((state.mixedAncestry.size || '') === size) return state
    return { ...state, mixedAncestry: { ...state.mixedAncestry, size } }
  }
  return (state.size || '') === size ? state : { ...state, size }
}

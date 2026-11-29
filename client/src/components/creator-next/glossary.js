import { DAMAGE_TYPES, WEAPON_PROPERTIES } from '../../data/references.js'

/**
 * Glossary tooltips for the creator (tooltip-rewrite item 4): the book
 * definition of each damage type and weapon property a text names.
 * Returns '' when it names none, and <Tip> then renders nothing.
 *
 * Damage types count only where the text clearly means damage ("fire
 * damage", "resistance to cold, fire", "2d6 acid"), because fire, cold,
 * force and thunder are also ordinary words. Weapon properties count
 * only beside "weapon(s)" or "property" for the same reason.
 *
 * Spell rows carry no tooltip by an earlier settled rule, so they do not
 * use this.
 */
const TYPE = Object.keys(DAMAGE_TYPES).join('|')
const LIST = `(?:${TYPE})(?:(?:, | and | or |, and |, or |/)(?:${TYPE}))*`
const DAMAGE_PATTERNS = [
  new RegExp(`\\b(${LIST})\\s+(?:damage|resistance)\\b`, 'gi'),
  new RegExp(`\\b(?:resistance|resistant|immunity|immune|vulnerability|vulnerable) to (${LIST})\\b`, 'gi'),
  new RegExp(`\\b\\d*d\\d+\\s+(${LIST})\\b`, 'gi'),
]
const PROP = Object.keys(WEAPON_PROPERTIES).join('|')
const PROPERTY_PATTERN = new RegExp(
  `\\b((?:${PROP})(?:(?:, | and | or |, and |, or |/)(?:${PROP}))*)(?:\\s+(?:melee|ranged))?\\s+(?:weapons?|propert(?:y|ies))\\b`, 'gi')

function termsIn(text) {
  const s = (Array.isArray(text) ? text : [text]).filter(t => typeof t === 'string').join(' \n ')
  const damage = new Set()
  const props = new Set()
  const collect = (pattern, keyPattern, into) => {
    for (const m of s.matchAll(pattern)) {
      for (const k of m[1].matchAll(new RegExp(keyPattern, 'gi'))) into.add(k[0].toLowerCase())
    }
  }
  DAMAGE_PATTERNS.forEach(p => collect(p, TYPE, damage))
  collect(PROPERTY_PATTERN, PROP, props)
  return { damage, props }
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

/** `text` is a string or a list of strings; terms already defined beside `except` are left out. */
export function glossaryFor(text, except = '') {
  const found = termsIn(text)
  const skip = termsIn(except)
  const lines = [
    ...[...found.damage].filter(k => !skip.damage.has(k)).map(k => `${cap(k)} damage: ${DAMAGE_TYPES[k]}`),
    ...[...found.props].filter(k => !skip.props.has(k)).map(k => `${cap(k)}: ${WEAPON_PROPERTIES[k]}`),
  ]
  return lines.join(' ')
}

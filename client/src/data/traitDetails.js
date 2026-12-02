/**
 * Player-facing trait text for the creator (creator-polish-round-2).
 *
 * The data files are not edited here: the Mixed Ancestry tables stay
 * transcribed exactly as printed, and this file is what the player reads.
 *
 * Provenance, trait by trait: the words come from the trait's own registry or
 * table text and the species data already in the repo; Healing Hands, Luck
 * and the warforged rest follow the creator-polish-round-2 brief. No book
 * transcription of the species chapter is held, so a trait whose registry
 * text leaves something open still leaves it open — see the job report.
 * Spell descriptions are the catalog's, reused as written.
 */
import catalog from './spellCatalog.generated.json' with { type: 'json' }

const darkvision = (ft) => `You can see in dim light within ${ft} feet as if it were bright light, and in darkness as if it were dim light.`

export const MIXED_TRAIT_TEXT = {
  'aasimar:Celestial Resistance': 'You have Resistance to Necrotic and Radiant damage: you take half damage of those types.',
  'aasimar:Darkvision': darkvision(60),
  'aasimar:Healing Hands': 'Roll a number of d4s equal to your Proficiency Bonus and heal that total. Once per long rest.',
  'aasimar:Light Bearer': 'You know the Light cantrip.',
  'aasimar:Celestial Revelation': 'From character level 3, once per long rest, you can reveal your celestial nature: a transformation that lasts 1 minute and adds extra damage while it lasts.',
  'dragonborn:Breath Weapon': 'You exhale destructive energy in a line or a cone, a number of times equal to your Proficiency Bonus per long rest. Its damage grows as you gain levels. Your dragon type sets the damage and the shape; you choose it below the trait lists.',
  'dragonborn:Damage Resistance': 'You have Resistance to the damage of your dragon type: you take half damage of that type. You choose the dragon type below the trait lists.',
  'dragonborn:Darkvision': darkvision(60),
  'dragonborn:Draconic Flight': 'From character level 5, once per long rest, you can fly for 10 minutes.',
  'dwarf:Darkvision': darkvision(120),
  'dwarf:Dwarven Resilience': 'You have Resistance to Poison damage, and Advantage on saving throws against the Poisoned condition.',
  'dwarf:Dwarven Toughness': 'Your hit point maximum is 1 higher for every level you have.',
  'dwarf:Stonecunning': 'For 10 minutes you have tremorsense through stone out to 60 feet: you sense creatures moving on or touching that stone, even ones you cannot see. You can do this a number of times equal to your Proficiency Bonus per long rest.',
  'elf:Darkvision': darkvision(60),
  'elf:Elven Lineage': 'A deeper share of your elven blood: one of your other elf traits grows stronger and you learn a cantrip, then gain a spell at character level 3 and another at level 5.',
  'elf:Fey Ancestry': 'You have Advantage on saving throws against the Charmed condition.',
  'elf:Keen Senses': 'Proficiency in one of Insight, Perception, or Survival. You choose it below the trait lists.',
  'elf:Trance': 'You do not need to sleep, and magic cannot put you to sleep.',
  'gnome:Darkvision': darkvision(60),
  'gnome:Gnomish Cunning': 'You have Advantage on Intelligence, Wisdom, and Charisma saving throws.',
  'gnome:Gnomish Lineage': 'A deeper share of your gnomish blood, bringing one or more cantrips along with further spells or other gifts.',
  'halfling:Brave': 'You have Advantage on saving throws to end the Frightened condition.',
  'halfling:Halfling Nimbleness': 'You can move through the space of any creature larger than you, slipping past it where others would be blocked. You cannot end your move in its space.',
  'halfling:Luck': 'When you roll a 1 on a d20 Test (an attack roll, ability check, or saving throw), you reroll it and must use the new roll. There is no limit per rest.',
  'halfling:Naturally Stealthy': 'You can take the Hide action when you have only a creature larger than you to hide behind.',
  'human:Resourceful': 'You gain Heroic Inspiration when you finish a long rest. Spend it to reroll a die you have just rolled.',
  'human:Skillful': 'Proficiency in any one skill. You choose it now, below the trait lists.',
  'human:Versatile': 'One Origin feat of your choice. You choose it now, below the trait lists. It is a separate talent from your ancestry feat and does not change that list.',
  'tiefling:Darkvision': darkvision(60),
  'tiefling:Fiendish Legacy': 'Your fiendish forebears leave you a resistance to one kind of damage and a cantrip, then a spell at character level 3 and another at level 5.',
  'tiefling:Otherworldly Presence': 'You know the Thaumaturgy cantrip.',
}

const MIXED_TRAIT_SPELLS = {
  'aasimar:Light Bearer': ['Light'],
  'tiefling:Otherworldly Presence': ['Thaumaturgy'],
}

const mixedKey = (species, trait) => `${String(species || '').toLowerCase()}:${trait}`

export function mixedTraitText(species, trait, fallback = '') {
  return MIXED_TRAIT_TEXT[mixedKey(species, trait)] || fallback
}

const SPELLS_BY_NAME = new Map(catalog.spells.map(s => [s.name.toLowerCase(), s]))

/** { name, kind, description } for a spell name, or null when the catalog has none. */
export function spellNote(name, innate = null) {
  const s = SPELLS_BY_NAME.get(String(name || '').toLowerCase())
  if (!s) return null
  const kind = s.level === 0 ? 'cantrip' : `level ${s.level} spell`
  const from = Number(innate?.atLevel) > 1 ? `, yours from character level ${innate.atLevel}` : ''
  return { name: s.name, kind: `${kind}${from}`, description: s.description }
}

export function mixedTraitSpells(species, trait) {
  return (MIXED_TRAIT_SPELLS[mixedKey(species, trait)] || []).map(n => spellNote(n)).filter(Boolean)
}

/**
 * The spells a species trait grants: the species' structured innate spells
 * that this trait's text names (case-sensitive, so "light armor" is never the
 * Light cantrip). `innate` is the entry's and the variant's lists together.
 */
export function traitSpells(traitText, innate = []) {
  const out = []
  const seen = new Set()
  for (const s of innate || []) {
    if (!s?.name || seen.has(s.name)) continue
    if (!new RegExp(`\\b${s.name}\\b`).test(String(traitText || ''))) continue
    const note = spellNote(s.name, s)
    // Named as the trait names it, which may differ from the catalog in case.
    if (note) { seen.add(s.name); out.push({ ...note, name: s.name }) }
  }
  return out
}

/** Every innate spell a species + variant can name. */
export function innateFor(entry, variant) {
  return [...(variant?.innateSpells || []), ...(entry?.innateSpells || [])]
}

// What a trait line does not say for itself: what it means in play, and where
// and when a choice inside it is made. Matched on the trait's name.
const TRAIT_NOTES = [
  [/^Draconic Ancestry - Choose/, 'You choose your dragon type on this page, below the trait lists.'],
  [/^Breath Weapon - Exhale/, 'Your dragon type sets its damage and its shape.'],
  [/^Damage Resistance - Resistance to damage type/, 'You take half damage of your dragon type.'],
  [/^Tool Proficiency - /, 'You choose the tool on this page, below the trait lists.'],
  [/^(Skill Versatility|Skillful|Skills) - /, 'You choose on this page, below the trait lists.'],
  [/^Specialized Design - /, 'You choose both on this page, below the trait lists.'],
  [/^Cantrip - /, 'You choose it in Stage 2 (Class & Calling), with your other cantrips.'],
  [/^Extra Language - /, 'You choose it on this page, under Extra language.'],
  [/^Versatile - /, 'You choose it on this page, under Versatile. It is a separate talent from your ancestry feat and does not change that list.'],
  [/^Feat - /, 'You choose it on this page, under Your variant’s feat, from the origin feats. It is a separate talent from your ancestry feat and does not change that list.'],
  [/^Halfling Nimbleness - /, 'In play, you can slip past a bigger creature where others would be blocked. You cannot end your move in its space.'],
  [/^Tinker - /, 'Tell your Dungeon Master in play what you want to build.'],
]

export function traitNote(traitText) {
  return TRAIT_NOTES.find(([re]) => re.test(String(traitText || '')))?.[1] || ''
}

/**
 * A variant lists only what it adds. Returns the base traits the character
 * keeps, the base traits the variant takes away, and the variant's own.
 * With no variant picked every base trait is kept.
 */
export function splitVariantTraits(entry, variant) {
  const base = entry?.traits || []
  if (!variant || !variant.traits?.length) return { kept: base, dropped: [], added: [] }
  // Interim entries (replaces === null) never say what they replace.
  const dropped = variant.replaces === null ? [] : base.filter(t => !variant.traits.includes(t))
  return {
    kept: base.filter(t => !dropped.includes(t)),
    dropped,
    added: variant.traits.filter(t => !base.includes(t)),
  }
}

export const traitName = (t) => String(t || '').split(' - ')[0]

/** "Medium or Small (your choice)" for a species with a size choice, else its one size. */
export function sizeText(entry) {
  if (Array.isArray(entry?.sizes) && entry.sizes.length > 1) return `${entry.sizes.join(' or ')} (your choice)`
  return entry?.size || ''
}

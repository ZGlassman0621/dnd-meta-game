/**
 * Player-facing trait text for the creator (creator-polish-round-2).
 *
 * The data files are not edited here: the Mixed Ancestry tables stay
 * transcribed exactly as printed, and this file is what the player reads.
 *
 * Provenance: the species traits follow the 2024 Player's Handbook species
 * chapter as transcribed in docs/pm/species-2024-rebuild/; the costs and the
 * choice of traits are the Mixed Ancestry homebrew's. Spell descriptions are
 * the catalog's, reused as written.
 */
import catalog from './spellCatalog.generated.json' with { type: 'json' }

const darkvision = (ft) => `You can see in dim light within ${ft} feet as if it were bright light, and in darkness as if it were dim light.`

export const MIXED_TRAIT_TEXT = {
  'aasimar:Celestial Resistance': 'You have Resistance to Necrotic and Radiant damage: you take half damage of those types.',
  'aasimar:Darkvision': darkvision(60),
  'aasimar:Healing Hands': 'As a Magic action, you touch a creature and roll a number of d4s equal to your Proficiency Bonus; it regains that many Hit Points. Once per long rest.',
  'aasimar:Light Bearer': 'You know the Light cantrip. Charisma is your spellcasting ability for it.',
  'aasimar:Celestial Revelation': 'From character level 3, once per long rest, you can transform as a Bonus Action for 1 minute, choosing the form each time. Once on each of your turns you can add damage equal to your Proficiency Bonus to one target. Heavenly Wings: you can fly at your Speed (Radiant). Inner Radiance: you shine, and creatures within 10 feet take Radiant damage equal to your Proficiency Bonus at the end of each of your turns. Necrotic Shroud: creatures other than your allies within 10 feet must make a Charisma saving throw or be Frightened until the end of your next turn (Necrotic).',
  'dragonborn:Breath Weapon': 'In place of one of your attacks you exhale a 15-foot cone or a 30-foot line (choose each time); a Dexterity saving throw halves the damage. 1d10, rising to 2d10 at level 5, 3d10 at level 11 and 4d10 at level 17. Uses equal to your Proficiency Bonus per long rest. Your dragon type sets the damage; you choose it below the trait lists.',
  'dragonborn:Damage Resistance': 'You have Resistance to the damage of your dragon type: you take half damage of that type. You choose the dragon type below the trait lists.',
  'dragonborn:Darkvision': darkvision(60),
  'dragonborn:Draconic Flight': 'From character level 5, once per long rest, you can sprout spectral wings as a Bonus Action. For 10 minutes you can fly at your Speed.',
  'dwarf:Darkvision': darkvision(120),
  'dwarf:Dwarven Resilience': 'You have Resistance to Poison damage, and Advantage on saving throws to avoid or end the Poisoned condition.',
  'dwarf:Dwarven Toughness': 'Your hit point maximum is 1 higher for every level you have.',
  'dwarf:Stonecunning': 'As a Bonus Action, while on or touching stone, you gain tremorsense out to 60 feet for 10 minutes. You can do this a number of times equal to your Proficiency Bonus per long rest.',
  'elf:Darkvision': darkvision(60),
  'elf:Elven Lineage': 'Drow, High Elf or Wood Elf: a gift and a cantrip now, a spell at character level 3 and another at level 5, each castable once per long rest without a spell slot. You choose the lineage and its spellcasting ability below the trait lists.',
  'elf:Fey Ancestry': 'You have Advantage on saving throws to avoid or end the Charmed condition.',
  'elf:Keen Senses': 'Proficiency in one of Insight, Perception, or Survival. You choose it below the trait lists.',
  'elf:Trance': 'You do not need to sleep, and magic cannot put you to sleep. A long rest takes you 4 hours.',
  'gnome:Darkvision': darkvision(60),
  'gnome:Gnomish Cunning': 'You have Advantage on Intelligence, Wisdom, and Charisma saving throws.',
  'gnome:Gnomish Lineage': 'Forest Gnome (Minor Illusion, and Speak with Animals always prepared) or Rock Gnome (Mending, Prestidigitation and clockwork devices). You choose the lineage and its spellcasting ability below the trait lists.',
  'halfling:Brave': 'You have Advantage on saving throws to avoid or end the Frightened condition.',
  'halfling:Halfling Nimbleness': 'You can move through the space of any creature a size larger than you, slipping past it where others would be blocked. You cannot stop in its space.',
  'halfling:Luck': 'When you roll a 1 on the d20 of a D20 Test (an attack roll, ability check, or saving throw), you can reroll the die, and you must use the new roll.',
  'halfling:Naturally Stealthy': 'You can take the Hide action when you are obscured only by a creature at least one size larger than you.',
  'human:Resourceful': 'You gain Heroic Inspiration when you finish a long rest. Spend it to reroll a die you have just rolled.',
  'human:Skillful': 'Proficiency in any one skill. You choose it now, below the trait lists.',
  'human:Versatile': 'One Origin feat of your choice. You choose it now, below the trait lists. It is a separate talent from your ancestry feat and does not change that list.',
  'tiefling:Darkvision': darkvision(60),
  'tiefling:Fiendish Legacy': 'Abyssal, Chthonic or Infernal: a damage resistance and a cantrip now, a spell at character level 3 and another at level 5, each castable once per long rest without a spell slot. You choose the legacy and its spellcasting ability below the trait lists.',
  'tiefling:Otherworldly Presence': 'You know the Thaumaturgy cantrip, using your Fiendish Legacy spellcasting ability.',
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
 * Light cantrip, and neither is the "Bright Light" or "Dim Light" a trait
 * sheds). `innate` is the entry's and the variant's lists together.
 */
export function traitSpells(traitText, innate = []) {
  const out = []
  const seen = new Set()
  const text = String(traitText || '').replace(/\b(Bright|Dim) Light\b/g, '')
  for (const s of innate || []) {
    if (!s?.name || seen.has(s.name)) continue
    if (!new RegExp(`\\b${s.name}\\b`).test(text)) continue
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
  [/^Breath Weapon - When you take/, 'Your dragon type sets its damage type.'],
  [/^Damage Resistance - Resistance to the damage type/, 'You take half damage of your dragon type.'],
  [/^(Elven Lineage|Gnomish Lineage|Fiendish Legacy) - Choose/, 'You choose it on this page.'],
  [/^Rock Gnome Lineage - /, 'You choose its spellcasting ability on this page, below the trait lists. Tell your Dungeon Master in play what each device does.'],
  [/^(Drow|High Elf|Wood Elf|Forest Gnome|Abyssal|Chthonic|Infernal) (Lineage|Legacy) - /, 'You choose its spellcasting ability on this page, below the trait lists.'],
  [/^Keen Senses - Proficiency in the Insight/, 'You choose on this page, below the trait lists.'],
  [/^Tool Proficiency - /, 'You choose the tool on this page, below the trait lists.'],
  [/^(Skill Versatility|Skillful|Skills) - /, 'You choose on this page, below the trait lists.'],
  [/^Specialized Design - /, 'You choose both on this page, below the trait lists.'],
  [/^Cantrip - /, 'You choose it on the Class screen, with your other cantrips.'],
  [/^Extra Language - /, 'You choose it on this page, under Extra language.'],
  [/^Versatile - /, 'You choose it on this page, under Versatile. It is a separate talent from your ancestry feat and does not change that list.'],
  [/^Feat - /, 'You choose it on this page, under Your variant’s feat, from the origin feats. It is a separate talent from your ancestry feat and does not change that list.'],
  [/^Halfling Nimbleness - /, 'In play, you can slip past a bigger creature where others would be blocked. You cannot end your move in its space.'],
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

/** "Medium or Small (set by your height)" for a species with both sizes, else its one size. */
export function sizeText(entry) {
  if (Array.isArray(entry?.sizes) && entry.sizes.length > 1) return `${entry.sizes.join(' or ')} (set by your height)`
  return entry?.size || ''
}

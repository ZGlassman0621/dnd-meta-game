/**
 * Choices a species trait asks the player to make (creator-polish-round-2).
 * "A trait that says choose with nowhere to choose is a bug."
 *
 * Pure: no imports. The creator reads it, and the server imports the same
 * file (server/services/speciesChoicesService.js), so the two cannot drift.
 *
 * A slot is one decision a trait promises:
 *   { key, kind: 'dragon' | 'skill' | 'tool' | 'lineage' | 'ability', count, label, from?, options? }
 * `from` limits the options: 'any_tool' for tools, a list of skill keys for a
 * narrowed skill pick.
 *
 * Stored shape (characters.species_choices_json):
 *   { draconic_ancestry: 'red', species_skills: [..], species_tools: [..],
 *     skillful: [..], keen_senses: [..], lineage_ability: 'int',
 *     elven_lineage: 'drow', elven_ability: 'wis', gnome_lineage, gnome_ability,
 *     fiendish_legacy, fiendish_ability }
 *
 * A single species picks its lineage or legacy as its variant; only the
 * spellcasting ability is a slot there. Mixed Ancestry has no variant, so its
 * lineage and legacy are slots too.
 *
 * Extra languages are not slots here: they ride the existing languageChoices
 * picker, counted by speciesLanguageSlotCount below.
 */

// The Draconic Ancestors table (2024 Player's Handbook p. 187). The breath's
// shape is not part of the ancestry: it is chosen at each use.
export const DRAGON_TYPES = [
  { key: 'black', name: 'Black', damage: 'Acid' },
  { key: 'blue', name: 'Blue', damage: 'Lightning' },
  { key: 'brass', name: 'Brass', damage: 'Fire' },
  { key: 'bronze', name: 'Bronze', damage: 'Lightning' },
  { key: 'copper', name: 'Copper', damage: 'Acid' },
  { key: 'gold', name: 'Gold', damage: 'Fire' },
  { key: 'green', name: 'Green', damage: 'Poison' },
  { key: 'red', name: 'Red', damage: 'Fire' },
  { key: 'silver', name: 'Silver', damage: 'Cold' },
  { key: 'white', name: 'White', damage: 'Cold' },
]

export function dragonTypeByKey(key) {
  const k = String(key || '').trim().toLowerCase()
  return DRAGON_TYPES.find(d => d.key === k) || null
}

export const CASTING_ABILITIES = [
  { key: 'int', name: 'Intelligence' },
  { key: 'wis', name: 'Wisdom' },
  { key: 'cha', name: 'Charisma' },
]

// Lineage and legacy picks for Mixed Ancestry. The keys match the tables in
// server/data/species/base2024.js, which hold the spells they grant.
export const LINEAGE_OPTIONS = {
  elven_lineage: [
    { key: 'drow', name: 'Drow', summary: 'Darkvision 120 ft and Dancing Lights; Faerie Fire at level 3, Darkness at level 5.' },
    { key: 'high-elf', name: 'High Elf', summary: 'Prestidigitation (swappable for another Wizard cantrip after a long rest); Detect Magic at level 3, Misty Step at level 5.' },
    { key: 'wood-elf', name: 'Wood Elf', summary: 'Speed 35 ft and Druidcraft; Longstrider at level 3, Pass without Trace at level 5.' },
  ],
  gnome_lineage: [
    { key: 'forest', name: 'Forest Gnome', summary: 'Minor Illusion; Speak with Animals always prepared, with free casts equal to your Proficiency Bonus per long rest.' },
    { key: 'rock', name: 'Rock Gnome', summary: 'Mending and Prestidigitation, and Tiny clockwork devices made with Prestidigitation.' },
  ],
  fiendish_legacy: [
    { key: 'abyssal', name: 'Abyssal', summary: 'Poison resistance and Poison Spray; Ray of Sickness at level 3, Hold Person at level 5.', resistance: 'poison' },
    { key: 'chthonic', name: 'Chthonic', summary: 'Necrotic resistance and Chill Touch; False Life at level 3, Ray of Enfeeblement at level 5.', resistance: 'necrotic' },
    { key: 'infernal', name: 'Infernal', summary: 'Fire resistance and Fire Bolt; Hellish Rebuke at level 3, Darkness at level 5.', resistance: 'fire' },
  ],
}

const norm = (v) => String(v || '').trim().toLowerCase().replace(/[\s_]+/g, '-')

export function variantOf(entry, subrace) {
  return (entry?.variants || []).find(v => norm(v.name) === norm(subrace)
    || (v.formerNames || []).some(n => norm(n) === norm(subrace))) || null
}

// The dragonborn variants that give up Damage Resistance: they still have a
// dragon type (it sets the breath), but it grants no resistance.
const NO_RESISTANCE_VARIANTS = ['ravenite', 'draconblood']

const DRAGON_SLOT = { key: 'draconic_ancestry', kind: 'dragon', count: 1, label: 'Dragon type' }

/** Slots for a single species (+ variant). Variant grants replace the base grants. */
export function speciesChoiceSlots(entry, subrace) {
  if (!entry) return []
  const out = []
  const variant = variantOf(entry, subrace)
  if (norm(entry.id) === 'dragonborn') {
    out.push(NO_RESISTANCE_VARIANTS.includes(norm(variant?.name)) ? { ...DRAGON_SLOT, noResistance: true } : DRAGON_SLOT)
  }
  const grants = (variant ? variant.grants : entry.grants) || {}
  for (const g of grants.skills || []) {
    if (g && typeof g === 'object' && Number(g.choose) > 0) {
      const count = Number(g.choose)
      const narrowed = Array.isArray(g.from) ? { from: g.from } : {}
      const keen = norm(entry.id) === 'elf' && Array.isArray(g.from)
      out.push({ key: 'species_skills', kind: 'skill', count, ...narrowed, label: keen ? 'Keen Senses: your skill' : (count === 1 ? 'Skill from your people' : 'Skills from your people') })
    }
  }
  for (const g of grants.tools || []) {
    if (g && typeof g === 'object' && Number(g.choose) > 0) {
      out.push({ key: 'species_tools', kind: 'tool', count: Number(g.choose), from: g.from, label: 'Tool from your people' })
    }
  }
  if (grants.castingAbility) out.push({ key: 'lineage_ability', kind: 'ability', count: 1, label: 'Spellcasting ability for your lineage spells' })
  return out
}

const hasTrait = (record, species, trait) => (record?.traits || []).some(t =>
  norm(t?.species) === species && norm(t?.trait) === norm(trait))

/** Slots for a Mixed Ancestry record's picked traits. */
export function mixedChoiceSlots(record) {
  if (!record) return []
  const out = []
  if (hasTrait(record, 'dragonborn', 'Damage Resistance') || hasTrait(record, 'dragonborn', 'Breath Weapon')) {
    out.push(DRAGON_SLOT)
  }
  if (hasTrait(record, 'human', 'Skillful')) {
    out.push({ key: 'skillful', kind: 'skill', count: 1, label: 'Skillful: your skill' })
  }
  for (const [species, trait, key, abilityKey, label] of [
    ['elf', 'Elven Lineage', 'elven_lineage', 'elven_ability', 'Elven Lineage'],
    ['gnome', 'Gnomish Lineage', 'gnome_lineage', 'gnome_ability', 'Gnomish Lineage'],
    ['tiefling', 'Fiendish Legacy', 'fiendish_legacy', 'fiendish_ability', 'Fiendish Legacy'],
  ]) {
    if (!hasTrait(record, species, trait)) continue
    out.push({ key, kind: 'lineage', count: 1, label, options: LINEAGE_OPTIONS[key] })
    out.push({ key: abilityKey, kind: 'ability', count: 1, label: `${label}: spellcasting ability` })
  }
  if (hasTrait(record, 'elf', 'Keen Senses')) {
    out.push({ key: 'keen_senses', kind: 'skill', count: 1, from: ['insight', 'perception', 'survival'], label: 'Keen Senses: your skill' })
  }
  return out
}

export function choiceSlotsFor({ entry = null, subrace = '', mixed = null } = {}) {
  return mixed ? mixedChoiceSlots(mixed) : speciesChoiceSlots(entry, subrace)
}

/** The picks held for one slot, as a list with no blanks. */
export function slotPicks(choices, slot) {
  const v = choices?.[slot.key]
  return (Array.isArray(v) ? v : [v]).filter(x => typeof x === 'string' && x.trim())
}

/** What the active slots' picks give the character. Picks for slots no longer offered are ignored. */
export function chosenGrants(choices, slots) {
  const out = { skills: [], tools: [], resistances: [] }
  for (const slot of slots || []) {
    const picks = slotPicks(choices, slot).slice(0, slot.count)
    if (slot.kind === 'skill') out.skills.push(...picks)
    else if (slot.kind === 'tool') out.tools.push(...picks)
    else if (slot.kind === 'dragon' && !slot.noResistance) {
      const d = dragonTypeByKey(picks[0])
      if (d) out.resistances.push(d.damage.toLowerCase())
    } else if (slot.kind === 'lineage') {
      const picked = slot.options.find(o => o.key === picks[0])
      if (picked?.resistance) out.resistances.push(picked.resistance)
    }
  }
  return out
}

/** Labels of slots still short of their count. */
export function missingChoices(choices, slots) {
  return (slots || []).filter(s => slotPicks(choices, s).length < s.count).map(s => s.label)
}

/**
 * How many "one extra language" picks a species + variant promises: one per
 * "of your choice" placeholder in the species languages, plus one when the
 * variant has an Extra Language trait and the species has no placeholder of
 * its own (High Elf).
 */
export function speciesLanguageSlotCount(entry, subrace) {
  if (!entry) return 0
  const placeholders = (entry.languages || []).filter(l => /of your choice/i.test(String(l))).length
  if (placeholders > 0) return placeholders
  return (variantOf(entry, subrace)?.traits || []).some(t => /^Extra Language\b/.test(t)) ? 1 : 0
}

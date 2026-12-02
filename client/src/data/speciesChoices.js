/**
 * Choices a species trait asks the player to make (creator-polish-round-2).
 * "A trait that says choose with nowhere to choose is a bug."
 *
 * Pure: no imports. The creator reads it, and the server imports the same
 * file (server/services/speciesChoicesService.js), so the two cannot drift.
 *
 * A slot is one decision a trait promises:
 *   { key, kind: 'dragon' | 'skill' | 'tool', count, label, from? }
 * `from` limits the options: 'any_artisan_tool' | 'any_tool' for tools, a
 * list of skill keys for a narrowed skill pick.
 *
 * Stored shape (characters.species_choices_json):
 *   { draconic_ancestry: 'red', species_skills: [..], species_tools: [..],
 *     skillful: [..], keen_senses: [..] }
 *
 * Extra languages are not slots here: they ride the existing languageChoices
 * picker, counted by speciesLanguageSlotCount below. The High Elf cantrip is
 * picked on Stage 2 with the other cantrips.
 */

// Damage types and breath shapes as the dragonborn variants in
// server/data/species/phbSpecies.js give them (2014 Player's Handbook).
const LINE = 'a line 5 feet wide and 30 feet long (Dexterity saving throw)'
const CONE_DEX = 'a 15-foot cone (Dexterity saving throw)'
const CONE_CON = 'a 15-foot cone (Constitution saving throw)'

export const DRAGON_TYPES = [
  { key: 'black', name: 'Black', damage: 'Acid', shape: LINE },
  { key: 'blue', name: 'Blue', damage: 'Lightning', shape: LINE },
  { key: 'brass', name: 'Brass', damage: 'Fire', shape: LINE },
  { key: 'bronze', name: 'Bronze', damage: 'Lightning', shape: LINE },
  { key: 'copper', name: 'Copper', damage: 'Acid', shape: LINE },
  { key: 'gold', name: 'Gold', damage: 'Fire', shape: CONE_DEX },
  { key: 'green', name: 'Green', damage: 'Poison', shape: CONE_CON },
  { key: 'red', name: 'Red', damage: 'Fire', shape: CONE_DEX },
  { key: 'silver', name: 'Silver', damage: 'Cold', shape: CONE_CON },
  { key: 'white', name: 'White', damage: 'Cold', shape: CONE_CON },
]

export function dragonTypeByKey(key) {
  const k = String(key || '').trim().toLowerCase()
  return DRAGON_TYPES.find(d => d.key === k) || null
}

const norm = (v) => String(v || '').trim().toLowerCase().replace(/[\s_]+/g, '-')

/** The dragonborn variants whose dragon type is still the player's to pick. */
function dragonTypeOpen(variantName) {
  if (!variantName) return true
  const v = norm(variantName)
  return v === 'ravenite' || v === 'draconblood'
}

function variantOf(entry, subrace) {
  return (entry?.variants || []).find(v => norm(v.name) === norm(subrace)) || null
}

const DRAGON_SLOT = { key: 'draconic_ancestry', kind: 'dragon', count: 1, label: 'Dragon type' }

/** Slots for a single species (+ variant). Variant grants replace the base grants. */
export function speciesChoiceSlots(entry, subrace) {
  if (!entry) return []
  const out = []
  if (norm(entry.id) === 'dragonborn' && dragonTypeOpen(subrace)) out.push(DRAGON_SLOT)
  const variant = variantOf(entry, subrace)
  const grants = (variant ? variant.grants : entry.grants) || {}
  for (const g of grants.skills || []) {
    if (g && typeof g === 'object' && Number(g.choose) > 0) {
      const count = Number(g.choose)
      const narrowed = Array.isArray(g.from) ? { from: g.from } : {}
      out.push({ key: 'species_skills', kind: 'skill', count, ...narrowed, label: count === 1 ? 'Skill from your people' : 'Skills from your people' })
    }
  }
  for (const g of grants.tools || []) {
    if (g && typeof g === 'object' && Number(g.choose) > 0) {
      const artisan = g.from === 'any_artisan_tool'
      out.push({ key: 'species_tools', kind: 'tool', count: Number(g.choose), from: g.from, label: artisan ? 'Artisan’s tool' : 'Tool from your people' })
    }
  }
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
    else if (slot.kind === 'dragon') {
      const d = dragonTypeByKey(picks[0])
      if (d) out.resistances.push(d.damage.toLowerCase())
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

/**
 * The level-up feat catalog: feats.json plus the weapon-mastery and
 * weapon-pair feats, which keep their own data file
 * (server/data/homebrew-manual-of-martial-mastery.json, HOMEBREW). One list,
 * read by the picker, the sheet and the server's check
 * (server/data/featCatalog.js), so they can never disagree.
 *
 * Every entry here is shown to the player: nothing in it names a source.
 */
import baseFeats from './feats.json' with { type: 'json' }
import martialFeats from '../../../server/data/homebrew-manual-of-martial-mastery.json' with { type: 'json' }

export const featKeyOf = (name) => String(name || '').toLowerCase().trim().replace(/[\s-]+/g, '_')

const sentence = (text) => String(text).replace(/^([^:]{1,60}): /, '$1. ')

function martialEntry(f, group) {
  return {
    name: f.name,
    category: 'General',
    group,
    description: `General Feat (Prerequisite: ${f.prerequisite})`,
    benefits: [f.asi, ...f.features.map(sentence)],
    prerequisites: f.prerequisite,
    minLevel: f.minLevel,
    ...(f.proficiencies ? { prerequisiteProficiency: f.proficiencies } : {}),
    ...(f.requires ? { prerequisiteFeature: f.requires } : {}),
    abilityIncrease: f.abilityIncrease,
    ...(f.uses ? { uses: f.uses } : {}),
    repeatable: false,
  }
}

export const MARTIAL_FEATS = Object.fromEntries([
  ...martialFeats.weapon_feats.map((f) => [featKeyOf(f.name), martialEntry(f, 'weapon')]),
  ...martialFeats.fighting_style_feats.map((f) => [featKeyOf(f.name), martialEntry(f, 'weapon_pair')]),
])

const FEAT_CATALOG = { ...baseFeats, ...MARTIAL_FEATS }
export default FEAT_CATALOG

/** The catalog entry for a held feat (string or { key, name }), or null. */
export function catalogFeatFor(held) {
  const key = typeof held === 'string' ? held : (held?.key || held?.name)
  return FEAT_CATALOG[featKeyOf(key)] || FEAT_CATALOG[featKeyOf(held?.name)] || null
}

/**
 * What a feat's magic means to a form: the cantrips it gives, and which of its
 * picks are still to be made. The server judges both (magicFeatService.js).
 */
import feats from './feats.json' with { type: 'json' }

const FIXED_CANTRIP = {
  arcane_artist: 'Minor Illusion', arcane_eloquence: 'Vicious Mockery', arcane_infiltrator: 'Friends',
  arcane_omens: 'Guidance', arcane_overload: 'Fire Bolt', arcane_safeguard: 'Resistance',
}
/** The feats whose picks the server asks for by name. */
const PICKS = new Set([
  ...Object.keys(FIXED_CANTRIP), 'arcane_undertaker', 'familiar_friend', 'portal_jumper',
  'magic_connoisseur', 'spell_resistant', 'arcane_warrior', 'boon_of_magic_school_mastery',
])

export const asksForPicks = (key) => PICKS.has(key)

/** The cantrips such a feat gives with these picks. */
export function featCantrips(key, choices) {
  if (!PICKS.has(key)) return []
  return [FIXED_CANTRIP[key], ...[].concat(choices?.cantrip || []), ...[].concat(choices?.cantrips || [])].filter(c => typeof c === 'string' && c.trim())
}

/** Are all of these picks made? `asked` is the server's list, or the feat's own. */
export function picksMade(asked, choices) {
  return (asked || []).every(c => {
    const v = choices?.[c.id]
    return (c.count || 1) > 1 ? Array.isArray(v) && v.length === c.count : !!v
  })
}
export const featPicksMade = (key, choices) => !PICKS.has(key) || picksMade(feats[key]?.choices, choices)

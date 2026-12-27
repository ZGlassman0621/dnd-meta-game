/**
 * Training, proficiency and spellcasting prerequisites of a feat. One rule,
 * used by the level-up picker (featPickHelpers.js) and by the server's check
 * (server/data/featCatalog.js). What the character is trained in comes from
 * the server (featEligibilityService.js), in ctx.training:
 *   { proficiencies: ['longsword', 'shield', 'heavy armor', ...],
 *     spellcasting: bool, touchCantrip: bool, feats: [key], originFeats: [key] }
 * `feats` is every feat held, the origin slots included; `originFeats` those slots alone.
 * With no ctx.training nothing is judged; both real callers always send it.
 */
const TRAINING = {
  light_armor_training: 'light armor',
  medium_armor_training: 'medium armor',
  heavy_armor_training: 'heavy armor',
  shield_training: 'shield',
}

/** Why the character lacks this prerequisite, or null when it is met. */
export function trainingBlockReason(feat, ctx = {}) {
  const t = ctx.training
  if (!feat || !t) return null
  const has = (x) => (t.proficiencies || []).includes(x)
  const key = (k) => String(k || '').toLowerCase().replace(/[\s-]+/g, '_')
  const first = feat.prerequisiteFeat
  if (first && t.feats && !t.feats.includes(key(first.key))) return `requires the ${first.name} feat`
  if (!feat.repeatable && (t.originFeats || []).includes(key(feat.key))) return 'already taken'
  const need = TRAINING[feat.prerequisiteFeature]
  if (need && !has(need)) return `requires ${need} training`
  if (/^spellcasting/.test(feat.prerequisiteFeature || '') && !t.spellcasting) return 'requires the ability to cast spells'
  if (feat.prerequisiteFeature === 'touch_cantrip' && !t.touchCantrip) return 'requires a cantrip with a range of touch'
  const p = feat.prerequisiteProficiency
  if (p) {
    const missing = (p.all || []).filter((x) => !has(x))
    if (missing.length) return `requires proficiency: ${missing.join(', ')}`
    if (p.any?.length && !p.any.some(has)) return `requires proficiency: ${p.any.join(' or ')}`
  }
  return null
}

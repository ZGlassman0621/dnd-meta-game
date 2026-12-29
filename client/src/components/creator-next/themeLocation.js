/**
 * Creator-next — the theme location choice's legal options
 * (creation-solidification item 1, stale-choice edge, 2026-11-12).
 *
 * A theme whose creation choice is a location carries
 * creation_choice_source 'origin_regions' and says which kind of place
 * it means (creation_choice_place, 'region' or 'city'). A Realms origin
 * is offered the places of that kind that stand in the campaign's year
 * (realmsPlaces.js); any other listed setting offers its own REGIONS
 * ("Home Region"). Stage 3 renders these options, and the shell uses the
 * same function to clear a stored pick that is no longer legal after the
 * player changes origin on Stage 1 — one rule, no drift. Pure: no
 * fetch, no state.
 *
 * `originPlaces` is what the shell read from the server: { year, held }.
 * `held.location` is the place a finished character already has; it stays
 * on the list when the years have moved past its name.
 */
import { picksRealmsPlace, regionsForSetting, withHeld } from '../../data/originSettings.js'
import { citiesByRegion, placesIn } from '../../data/realmsPlaces.js'
import { isOutsideFR, resolveOriginSetting } from './speciesAdapter.js'

export function themeLocationOptions(theme, state, originPlaces = null) {
  const label = theme?.creation_choice_label || 'Path choice'
  if (theme?.creation_choice_source !== 'origin_regions') {
    return { options: Array.isArray(theme?.creation_choice_options) ? theme.creation_choice_options : [], label }
  }
  const originSetting = resolveOriginSetting(state?.origin_setting, state?.origin_setting_custom)
  const kind = theme.creation_choice_place
  const inRealms = picksRealmsPlace(originSetting, kind)
  // Cities of the region the character is from come first.
  const listed = () => {
    if (kind !== 'city') return placesIn(kind, originPlaces?.year)
    const { near, far } = citiesByRegion(originPlaces?.year, state?.origin_region)
    return [...near, ...far]
  }
  const places = inRealms
    ? withHeld(listed(), originPlaces?.held?.location)
    : regionsForSetting(originSetting)
  return {
    options: places.map(p => ({ value: p.name, label: p.name, description: p.description || '' })),
    label: !inRealms && places.length > 0 && isOutsideFR(originSetting) ? 'Home Region' : label
  }
}

/**
 * True when the stored pick is no longer one of the legal options —
 * the pick to clear. An empty pick, or a theme that offers no fixed
 * options at all (nothing to check against), is never stale.
 */
export function isStaleThemePathChoice(theme, state, originPlaces = null) {
  const pick = state?.themePathChoice
  if (!pick) return false
  const { options } = themeLocationOptions(theme, state, originPlaces)
  if (options.length === 0) return false
  return !options.some(o => (o.value ?? o.label) === pick)
}

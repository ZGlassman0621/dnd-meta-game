/**
 * A theme's own follow-up picks (home city, guild trade, military rank,
 * active duty). They are asked on Past, except Soldier's two, which are
 * asked on Gear & Story (creator interface fixes, 2026-12-10). The server
 * still requires them, so they moved rather than went away.
 */
import { themeLocationOptions } from './themeLocation.js'

export const pathChoicesOnGear = (theme) => theme?.id === 'soldier'

export default function ThemePathChoices({ theme, state, set, originPlaces = null }) {
  if (!theme) return null
  const { options: locationOptions, label: locationLabel } = themeLocationOptions(theme, state, originPlaces)
  // The server serves the second field as creation_choice_second_field
  // { key, label, options }; the pick is stored as state.themePathData.
  const secondField = theme.creation_choice_second_field || null
  const secondOptions = Array.isArray(secondField?.options) ? secondField.options : []
  const secondLabel = secondField?.label || 'Second choice'
  const labelStyle = { display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '18px 0 6px' }

  const choiceTiles = (id, label, options, key) => {
    const value = state[key] || ''
    const picked = options.find(o => (o.value ?? o.label) === value)
    return (
      <>
        <div id={id} role="group" aria-label={label} className="cr-tiles wide">
          {options.map(o => {
            const v = o.value ?? o.label
            return (
              <button key={v} type="button" className="cr-tile" data-value={v} aria-pressed={value === v}
                onClick={() => set({ ...state, [key]: value === v ? '' : v })}>
                {o.label || o.value}
              </button>
            )
          })}
        </div>
        {picked?.description && <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>{picked.description}</div>}
      </>
    )
  }

  return (
    <>
      {locationOptions.length > 0 && (
        <>
          <div style={labelStyle}>{locationLabel}</div>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>A mark of this chapter of your life, such as your rank, trade, home, or order. It shapes your story but changes none of your theme’s skills, feat, or ability increase.</div>
          {choiceTiles('stage3-path-choice', locationLabel, locationOptions, 'themePathChoice')}
        </>
      )}
      {secondOptions.length > 0 && (
        <>
          <div style={labelStyle}>{secondLabel}</div>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>One more detail of your past. It shapes your story but changes none of your theme’s skills, feat, or ability increase.</div>
          {choiceTiles('stage3-path-choice-2', secondLabel, secondOptions, 'themePathData')}
        </>
      )}
    </>
  )
}

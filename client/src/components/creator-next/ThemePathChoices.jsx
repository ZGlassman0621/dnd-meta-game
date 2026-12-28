/**
 * A theme's own follow-up picks (home city, guild trade, military rank,
 * active duty). They are asked on Past, except Soldier's two, which are
 * asked on Gear & Story (creator interface fixes, 2026-12-10). The server
 * still requires them, so they moved rather than went away.
 *
 * A theme with a tool and a kit of its own (server/data/arcanaThemes.js) asks its
 * questions here too: which are asked, and what they give, is data/themePicks.js.
 */
import { themeLocationOptions } from './themeLocation.js'
import { NAME_MAX, themeAsks } from '../../data/themePicks.js'
import { toolDescription } from '../../data/references.js'
import { themeFeatHeld } from './mixedAncestry.js'

export const pathChoicesOnGear = (theme) => theme?.id === 'soldier'

/** The questions this theme still asks this character. */
export const asksFor = (theme, state, editing) => themeAsks(theme, state.themePicks, {
  finished: editing, forgoFeat: !themeFeatHeld(state),
})

export default function ThemePathChoices({ theme, state, set, originPlaces = null, editing = false }) {
  if (!theme) return null
  const { options: locationOptions, label: locationLabel } = themeLocationOptions(theme, state, originPlaces)
  // The server serves the second field as creation_choice_second_field
  // { key, label, options }; the pick is stored as state.themePathData.
  const secondField = theme.creation_choice_second_field || null
  const secondOptions = Array.isArray(secondField?.options) ? secondField.options : []
  const secondLabel = secondField?.label || 'Second choice'
  const labelStyle = { display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '18px 0 6px' }

  const answer = (key, value) => set({ ...state, themePicks: { ...(state.themePicks || {}), [key]: value } })
  const choiceTiles = (id, label, options, key, value = state[key] || '', pick = v => set({ ...state, [key]: v })) => {
    const picked = options.find(o => (o.value ?? o.label) === value)
    return (
      <>
        <div id={id} role="group" aria-label={label} className="cr-tiles wide">
          {options.map(o => {
            const v = o.value ?? o.label
            return (
              <button key={v} type="button" className="cr-tile" data-value={v} aria-pressed={value === v}
                onClick={() => pick(value === v ? '' : v)}>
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
      {asksFor(theme, state, editing).map(ask => {
        const id = `stage3-pick-${ask.key}`
        const value = state.themePicks?.[ask.key] || ''
        return (
          <div key={ask.key}>
            {ask.name ? <label style={labelStyle} htmlFor={id}>{ask.label}</label> : <div style={labelStyle}>{ask.label}</div>}
            <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>{ask.help}</div>
            {ask.name
              ? <input id={id} className="input" type="text" maxLength={NAME_MAX} value={value} onChange={e => answer(ask.key, e.target.value)} />
              : choiceTiles(id, ask.label, ask.options.map(o => ({ ...o, description: o.description || toolDescription(o.value) })), ask.key, value, v => answer(ask.key, v))}
          </div>
        )
      })}
    </>
  )
}

/**
 * The creator's frame (redesign, 2026-12-10): the chapter tabs across the
 * top, the tabs inside a chapter, Origin's decision list on the left and
 * the character-so-far panel on the right. Presentation only — everything
 * shown is read from the draft; nothing here writes to it.
 */
import { resolveOriginSetting } from './speciesAdapter.js'
import { isMixedAncestry } from './mixedAncestry.js'
import { traitName } from '../../data/traitDetails.js'
import classesData from '../../data/classes.json'

// Seven chapters over six stages: Abilities and Spells are two views of
// the one stage that holds scores, skills and spells.
export const CHAPTERS = [
  { label: 'Origin', step: 0 },
  { label: 'Class', step: 1 },
  { label: 'Past', step: 2 },
  { label: 'Abilities', step: 3, view: 'scores' },
  { label: 'Spells', step: 3, view: 'spells' },
  { label: 'Gear & Story', step: 4 },
  { label: 'Review', step: 5 },
]

export function chapterIndexFor(step, view) {
  if (step === 3) return view === 'spells' ? 4 : 3
  return CHAPTERS.findIndex(c => c.step === step)
}

/** The views inside a stage, in the order Continue walks them. */
export function viewsFor(step, { speciesEntry = null, mixed = false } = {}) {
  if (step === 0) {
    // Mixed Ancestry has no variants, so it gets no variant view.
    const ids = mixed ? ['species', 'home', 'name', 'feat'] : ['species', 'variant', 'home', 'name', 'feat']
    if (speciesEntry?.versatile2024 === true && !mixed) ids.push('origin')
    return ids
  }
  if (step === 3) return ['scores', 'skills', 'spells']
  return []
}

export const VIEW_LABELS = {
  species: 'Species', variant: 'Variant', home: 'Homeland', name: 'Name & face',
  feat: 'Ancestry feat', origin: 'Origin feat',
  scores: 'Scores', skills: 'Skills', spells: 'Spells',
}

const classNameFor = (id) => (id ? classesData[id]?.name || id : '')
const themeNameFor = (themes, id) => {
  const list = Array.isArray(themes) ? themes : themes?.themes
  return (list || []).find(t => t.id === id)?.name || ''
}
const speciesNameFor = (state, speciesEntry) =>
  isMixedAncestry(state) ? 'Mixed Ancestry' : (speciesEntry?.name || '')

export function headerTitle({ state, speciesEntry, themes, mode }) {
  const who = [speciesNameFor(state, speciesEntry), classNameFor(state.classId)].filter(Boolean).join(' ')
  const parts = [mode === 'edit' ? 'Editing your character' : 'New character', who, themeNameFor(themes, state.themeId)]
  return parts.filter(Boolean).join(' · ')
}

export function CreatorHeader({ heading, step, view, setStep, onExit, theme = 'dark', onToggleTheme }) {
  const current = chapterIndexFor(step, view)
  return (
    <header className="cr-header">
      <div className="cr-title">{heading}</div>
      <nav aria-label="Chapters" className="cr-chapters">
        {CHAPTERS.map((c, i) => (
          <button key={c.label} type="button" className="cr-chapter" aria-current={i === current ? 'page' : undefined}
            onClick={() => setStep(c.step, c.view)}>
            {c.label}
          </button>
        ))}
      </nav>
      <div className="cr-header-actions">
        {onToggleTheme && (
          <button type="button" className="btn" onClick={onToggleTheme}>
            {theme === 'light' ? 'Dark mode' : 'Light mode'}
          </button>
        )}
        {onExit && <button type="button" className="btn" onClick={onExit}>Save and exit</button>}
      </div>
    </header>
  )
}

export function SectionTabs({ tabs, current, onPick }) {
  return (
    <div role="group" aria-label="Section" className="cr-tabs">
      {tabs.map(t => (
        <button key={t.id} type="button" aria-pressed={current === t.id} onClick={() => onPick(t.id)}>{t.label}</button>
      ))}
    </div>
  )
}

/** Origin's decision list: what each one is set to, and a way to it. */
export function originDecisions({ state, speciesEntry, featName }) {
  const mixed = isMixedAncestry(state)
  const hasVariants = !mixed && (speciesEntry?.variants || []).length > 0
  const setting = resolveOriginSetting(state.origin_setting, state.origin_setting_custom)
  return viewsFor(0, { speciesEntry, mixed }).map(id => {
    let value = ''
    let filled = false
    if (id === 'species') {
      value = speciesNameFor(state, speciesEntry)
      filled = !!value
    } else if (id === 'variant') {
      value = state.subrace || (hasVariants ? (speciesEntry.variantRequired ? '' : 'None (optional)') : 'No variants')
      filled = !!state.subrace || (!!speciesEntry && !hasVariants)
    } else if (id === 'home') {
      value = setting
      filled = !!setting
    } else if (id === 'name') {
      value = state.first_name || ''
      filled = !!value
    } else if (id === 'feat') {
      value = state.ancestry_feat_id ? (featName || 'Chosen') : ''
      filled = !!state.ancestry_feat_id
    } else {
      value = state.versatileFeat ? state.versatileFeat.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : ''
      filled = !!state.versatileFeat
    }
    return { id, label: VIEW_LABELS[id], value: value || 'Not chosen', filled }
  })
}

export function DecisionRail({ decisions, current, onPick }) {
  const done = decisions.filter(d => d.filled).length
  return (
    <aside aria-label="Decisions in this chapter" className="cr-rail">
      <div className="cr-rail-count">{done} of {decisions.length} decided</div>
      {decisions.map(d => (
        <button key={d.id} type="button" aria-current={current === d.id ? 'step' : undefined} onClick={() => onPick(d.id)}>
          <span style={{ fontWeight: 700 }}>{d.label}</span>
          <span className={`value ${d.filled ? 'filled' : ''}`}>{d.value}</span>
        </button>
      ))}
    </aside>
  )
}

const SCORE_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha']

export function CharacterSoFar({ state, speciesEntry, themes, featName }) {
  const mixed = isMixedAncestry(state)
  const fullName = [state.first_name, state.last_name].filter(Boolean).join(' ') || 'Unnamed adventurer'
  const lineage = [speciesNameFor(state, speciesEntry), 'Level 1'].filter(Boolean).join(' · ')
  const speed = mixed ? state.mixedAncestry?.speed : speciesEntry?.speed
  // Size follows height (sizeFromHeight.js). A species with both sizes
  // has none until a height is picked.
  const size = mixed ? state.mixedAncestry?.size
    : (state.size || (speciesEntry?.sizes?.length > 1 ? 'Set by your height' : speciesEntry?.size || ''))
  const facts = [
    ['Speed', speed != null ? `${speed} ft` : ''],
    ['Size', size],
    ['Homeland', resolveOriginSetting(state.origin_setting, state.origin_setting_custom)],
    ['Class', classNameFor(state.classId)],
    ['Theme', themeNameFor(themes, state.themeId)],
  ]
  const variant = speciesEntry?.variants?.find(v => v.name === state.subrace)
  const traits = mixed
    ? (state.mixedAncestry?.traits || []).map(t => t.trait)
    : (variant?.traits?.length ? variant.traits : (speciesEntry?.traits || [])).map(t => traitName(t))
  const gains = [...traits, !mixed && state.subrace, state.ancestry_feat_id && featName].filter(Boolean)
  return (
    <aside aria-label="Your character so far" className="cr-sofar">
      <div>
        <div className="name">{fullName}</div>
        <div className="muted">{lineage}</div>
      </div>
      <div className="scores">
        {SCORE_KEYS.map(k => (
          <div key={k} className="score">
            <div className="muted" style={{ fontSize: 13 }}>{k.toUpperCase()}</div>
            <div className="value">{state.ability_scores?.[k] ?? '–'}</div>
          </div>
        ))}
      </div>
      <div>
        {facts.map(([k, v]) => (
          <div key={k} className="fact"><span className="muted">{k}</span><strong>{v || '—'}</strong></div>
        ))}
      </div>
      {gains.length > 0 && (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Gained from your choices</div>
          {gains.map((g, i) => <div key={`${g}-${i}`} style={{ padding: '2px 0' }}>{g}</div>)}
        </div>
      )}
    </aside>
  )
}

const ORIGIN_HEADINGS = {
  species: ['Who are your people?', 'Pick one species. It cannot change after creation.', 'Your species sets your starting traits, languages and speed, and which ancestry feats you can take.'],
  variant: ['Choose a variant', 'A branch of your people.', 'A variant is a branch of your people with traits of its own.'],
  home: ['Where are you from?', 'The world that shaped you.', 'It stays part of who you are, however far into the Realms you wander. Your region follows this choice.'],
  name: ['What are you called?', 'Only a first name is needed to keep going.', 'Your name and face appear on the sheet and in the story.'],
  feat: ['Choose an ancestry feat', 'All options are shown in full so you can compare.', 'A small talent that comes with your ancestry. Some ask for one more choice.'],
  origin: ['Choose an origin feat', 'Your people give you one origin feat of your choice.', 'It is separate from the feat your theme gives you, and the two must be different.'],
}

export function OriginHeading({ view, speciesEntry = null, subrace = '' }) {
  let [title, prompt, why] = ORIGIN_HEADINGS[view] || ORIGIN_HEADINGS.species
  if (view === 'origin') {
    const variant = speciesEntry?.variants?.find(v => v.name === subrace)
    if (variant?.traits?.some(t => /^Feat - /.test(t))) prompt = 'Your variant’s feat: an origin feat of your choice.'
  }
  if (view === 'variant' && speciesEntry) {
    const variants = speciesEntry.variants || []
    title = `${speciesEntry.name} variants`
    prompt = !variants.length ? 'This species has no variants. Go on to the next choice.'
      : speciesEntry.variantRequired ? 'Pick one. It cannot be left empty.' : 'Optional. Tap a chosen variant again to remove it.'
  }
  return (
    <div className="cr-heading">
      <h1>{title}</h1>
      <div className="prompt">{prompt}</div>
      <details><summary>What this changes</summary><div>{why}</div></details>
    </div>
  )
}

import { useState } from 'react'

/**
 * What a subclass asks on a level (arcana-subclasses): skills, cantrips, shots,
 * a vestige's domain, and the free school spells of a wizard's Savant. The
 * questions come from the server with the options already judged; an answer is
 * the whole list as it stands after the level, so giving one up and taking
 * another is an exchange.
 */
export const picksOf = (q, answers) => answers[q.key] || [...q.held, ...q.first.filter(f => !q.held.includes(f)).slice(0, Math.max(0, q.count - q.held.length))]

export const subclassAnswered = (view, answers, vestige) => (view?.choices || []).every(q => {
  const picks = picksOf(q, answers)
  return q.required ? picks.length >= q.count : picks.length >= q.held.length
}) && (!asksForVestige(view) || !!vestige?.name?.trim())

export const asksForVestige = (view) => (view?.choices || []).some(q => q.key === 'vestige_domain' && q.held.length === 0)

/** What to send: only the questions whose answer moved or was asked for. */
export function subclassBody(view, answers) {
  const out = {}
  for (const q of view?.choices || []) {
    const picks = picksOf(q, answers)
    if (q.required || JSON.stringify(picks) !== JSON.stringify(q.held)) out[q.key] = picks
  }
  return out
}

function Options({ options, picks, blocked, onToggle, name }) {
  const [search, setSearch] = useState('')
  const long = options.length > 12
  const shown = long && search ? options.filter(o => o.name.toLowerCase().includes(search.toLowerCase())) : options
  return (
    <>
      {long && <input type="text" placeholder="Search…" aria-label={`Search ${name}`} value={search} onChange={e => setSearch(e.target.value)} className="subclass-search" />}
      <div className={`subclass-options${long ? ' long' : ''}`}>
        {shown.map(o => {
          const on = picks.includes(o.name)
          return (
            <label key={o.name} className="subclass-option">
              <input type="checkbox" checked={on} disabled={blocked(o.name, on)} onChange={() => onToggle(o.name, on)} />
              <span><b>{o.name}</b>{o.level ? <span className="quiet"> · level {o.level}</span> : null}{(o.note || o.description) && <span className="note">{o.note || o.description}</span>}</span>
            </label>
          )
        })}
      </div>
    </>
  )
}

export default function SubclassLevelChoices({ view, answers, setAnswers, vestige, setVestige, savantPicks, setSavantPicks, alsoTaking = [] }) {
  if (!view) return null
  const { choices = [], savant } = view
  if (!choices.length && !savant) return null
  return (
    <section className="choice-section subclass-choices">
      <h3>{view.name}: your choices</h3>
      {choices.map(q => {
        const picks = picksOf(q, answers)
        const gone = q.held.filter(h => !picks.includes(h))
        // One exchange a level, shared by the questions of one group (Magical Mastery).
        const spent = q.swap ? choices.filter(c => c.swap === q.swap).reduce((n, c) => n + c.held.filter(h => !picksOf(c, answers).includes(h)).length, 0) : 0
        const owed = q.first.filter(f => !picks.includes(f))
        const one = q.count === 1
        const blocked = (name, on) => {
          if (on) return q.held.includes(name) ? !q.swap || spent > 0 : false
          if (owed.length && !owed.includes(name)) return true
          return picks.length >= q.count && !(one && (!q.held.length || (q.swap && spent === 0) || gone.length > 0))
        }
        const toggle = (name, on) => setAnswers(prev => ({ ...prev, [q.key]: on ? picks.filter(p => p !== name) : one ? [name] : [...picks, name] }))
        return (
          <div key={q.key} className="subclass-choice">
            <h4>{q.label} <span className="quiet">{picks.length} of {q.count}</span></h4>
            {q.fixed && <p className="quiet">Chosen once, for good.</p>}
            {q.swap && <p className="quiet">You may exchange one on this level: clear it, then take another.</p>}
            <Options name={q.label} options={[...q.held.filter(h => !q.options.some(o => o.name === h)).map(name => ({ name })), ...q.options]} picks={picks} blocked={blocked} onToggle={toggle} />
          </div>
        )
      })}
      {asksForVestige(view) && (
        <div className="subclass-choice vestige-naming">
          <h4>Your vestige</h4>
          <p className="quiet">A dying god walks at your side. Nearly everyone has forgotten it: you are the one who still knows its name.</p>
          <label>Its name
            <input type="text" maxLength={60} value={vestige.name} onChange={e => setVestige({ ...vestige, name: e.target.value })} />
          </label>
          <label>What it looks like, if you know
            <textarea rows={2} maxLength={400} value={vestige.appearance} onChange={e => setVestige({ ...vestige, appearance: e.target.value })} />
          </label>
        </div>
      )}
      {savant && (
        <div className="subclass-choice">
          <h4>{savant.school} Savant <span className="quiet">{savantPicks.length} of {savant.count}, free</span></h4>
          <p className="quiet">Add {savant.count === 1 ? 'one spell' : `${savant.count} spells`} of your school to your spellbook, level {savant.maxLevel} or lower.</p>
          <Options name={`${savant.school} spells`} options={savant.options.filter(o => !alsoTaking.includes(o.name))} picks={savantPicks}
            blocked={(name, on) => !on && savantPicks.length >= savant.count}
            onToggle={(name, on) => setSavantPicks(on ? savantPicks.filter(p => p !== name) : [...savantPicks, name])} />
        </div>
      )}
    </section>
  )
}

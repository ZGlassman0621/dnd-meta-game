import { useEffect, useState } from 'react'
import { asksForPicks } from '../data/featMagic.js'
import { spellDescriptionText } from './creator-next/spellBlurb.js'

/**
 * The picks a feat asks for when it is taken: an ability, a damage type, a school,
 * cantrips or spells. The server lists what may be picked and checks it again.
 */
export function useFeatChoices(featKey, { characterId = null, classId = null } = {}) {
  const [got, setGot] = useState({ key: null, choices: null, failed: false })
  const wanted = asksForPicks(featKey) ? `${featKey}|${characterId || ''}|${classId || ''}` : null
  useEffect(() => {
    if (!wanted) return undefined
    let live = true
    const q = new URLSearchParams()
    if (characterId) q.set('characterId', characterId)
    if (classId) q.set('class', classId)
    fetch(`/api/character/feat-choices/${featKey}?${q}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => { if (live) setGot({ key: wanted, choices: d.choices || [], failed: false }) })
      .catch(() => { if (live) setGot({ key: wanted, choices: null, failed: true }) })
    return () => { live = false }
  }, [wanted, featKey, characterId, classId])
  if (!wanted) return { asked: [], loading: false, failed: false }
  const here = got.key === wanted
  return { asked: here ? got.choices || [] : [], loading: !here, failed: here && got.failed }
}

const label = { display: 'block', margin: '12px 0 6px', fontSize: '0.95rem' }

export default function FeatChoicePicker({ asked, loading, failed, value, onChange }) {
  if (failed) return <p role="alert">This feat&apos;s choices could not be loaded. Reload the page to try again.</p>
  if (loading) return <p>Loading this feat&apos;s choices…</p>
  const picks = value || {}
  const set = (c, v) => {
    const next = { ...picks, [c.id]: v }
    // Another school empties the spells that came from the old one.
    if (c.id === 'school') for (const o of asked) if (o.bySchool) delete next[o.id]
    onChange(next)
  }
  return asked.map(c => {
    const count = c.count || 1
    const options = c.bySchool ? c.options.filter(o => o.school === picks.school) : c.options
    const held = count > 1 ? (Array.isArray(picks[c.id]) ? picks[c.id] : []) : []
    const chosen = count > 1 ? held : [picks[c.id]].filter(Boolean)
    const waiting = c.bySchool && !picks.school
    const spellNote = o => (o.level > 0 && options.some(x => x.level !== o.level) ? ` (level ${o.level})` : '')
    return (
      <div key={c.id} data-feat-choice={c.id}>
        {Array.from({ length: count }, (_, i) => (
          <label key={i} style={label}>
            {c.label}{count > 1 ? ` ${i + 1} of ${count}` : ''}{' '}
            <select
              className="select"
              disabled={waiting}
              value={(count > 1 ? held[i] : picks[c.id]) || ''}
              onChange={e => {
                if (count === 1) return set(c, e.target.value)
                const next = Array.from({ length: count }, (_x, n) => (n === i ? e.target.value : held[n]))
                return set(c, next.filter(Boolean))
              }}
            >
              <option value="">{waiting ? 'Choose the school first…' : 'Choose…'}</option>
              {options.map(o => (
                <option key={o.value} value={o.value} disabled={count > 1 && held[i] !== o.value && held.includes(o.value)}>
                  {o.name}{spellNote(o)}
                </option>
              ))}
            </select>
          </label>
        ))}
        {!waiting && options.length === 0 && <p>Nothing here can be chosen yet.</p>}
        {chosen.map(v => options.find(o => o.value === v)).filter(o => o?.description).map(o => (
          <p key={o.value} style={{ margin: '4px 0 0', fontSize: '0.9rem' }}><strong>{o.name}.</strong> {spellDescriptionText(o.description)}</p>
        ))}
      </div>
    )
  })
}

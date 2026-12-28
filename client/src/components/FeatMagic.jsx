import { useCallback, useEffect, useState } from 'react'
import FeatChoicePicker from './FeatChoicePicker.jsx'
import { picksMade } from '../data/featMagic.js'

/** Picks a feat still owes: made once, then locked. */
function OwedPicks({ owed, onChoose }) {
  const [picks, setPicks] = useState({})
  return (
    <div style={{ marginBottom: 12 }}>
      <p>{owed.name}: not chosen yet. You may choose once; it cannot be changed afterwards.</p>
      <FeatChoicePicker asked={owed.choices} value={picks} onChange={setPicks} />
      <button
        type="button"
        disabled={!picksMade(owed.choices, picks)}
        onClick={() => { if (window.confirm('Take these choices? They cannot be changed afterwards.')) onChoose({ feat: owed.feat, choices: picks }) }}
      >Choose</button>
    </div>
  )
}

/** The spells a character's feats give, the casts and uses left, and any pick still to make. */
export default function FeatMagic({ characterId, version, onChanged }) {
  const [magic, setMagic] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/character/${characterId}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      setMagic(data.feat_magic || null)
      setError('')
    } catch (err) {
      setError(`Feat spells could not be loaded: ${err.message}`)
    }
  }, [characterId])
  useEffect(() => { load() }, [load, version])

  const choose = async (body) => {
    try {
      const res = await fetch(`/api/character/${characterId}/feat-choices`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      await load()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  const { spells = [], uses = [], pending = [] } = magic || {}
  if (!error && !spells.length && !uses.length && !pending.length) return null
  return (
    <section className="sheet-section">
      <h3>{spells.some(s => s.past) ? 'Magic of your past and feats' : 'Feat Magic'}</h3>
      {error && <p role="alert">{error}</p>}
      {pending.map(p => <OwedPicks key={p.feat} owed={p} onChoose={choose} />)}
      <ul className="traits-list">
        {spells.map(s => (
          <li key={`${s.feat}-${s.name}`}>
            {s.name} ({s.feat}): {s.level === 0 ? 'cantrip' : `level ${s.level}, always prepared`}{s.ability ? `, cast with ${s.ability}` : ''}.
            {s.atWill ? ' Cast at will without a slot.' : s.max ? ` Free casts left: ${s.left} of ${s.max}, back on a long rest.` : ''}
          </li>
        ))}
        {uses.map(u => <li key={u.feat}>{u.feat}: {u.left} of {u.max} uses left.</li>)}
      </ul>
    </section>
  )
}

import { useCallback, useEffect, useState } from 'react'
import catalog from '../data/spellCatalog.generated.json'

/**
 * The spells a species, lineage or legacy gives, with the free casts left
 * (species-2024-rebuild). The server derives it; this only shows it, and
 * offers the High Elf cantrip swap once a long rest has opened it.
 */
const WIZARD_CANTRIPS = catalog.spells
  .filter(s => s.level === 0 && (s.classes || []).some(c => String(c).toLowerCase() === 'wizard'))
  .map(s => s.name)
  .sort((a, b) => a.localeCompare(b))

export default function SpeciesMagic({ characterId, version, onChanged }) {
  const [magic, setMagic] = useState(null)
  const [pick, setPick] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/character/${characterId}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      setMagic(data.species_magic || null)
      setError('')
    } catch (err) {
      setError(`Species spells could not be loaded: ${err.message}`)
    }
  }, [characterId])

  useEffect(() => { load() }, [load, version])

  const swap = async () => {
    try {
      const res = await fetch(`/api/character/${characterId}/lineage-cantrip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cantrip: pick })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      setPick('')
      await load()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  const empty = !magic || (!magic.cantrips.length && !magic.spells.length && !magic.locked.length)
  if (empty && !error) return null

  const using = a => (a ? ` (${a})` : '')

  return (
    <section className="sheet-section">
      <h3>Species Magic</h3>
      {error && <p role="alert">{error}</p>}
      {!empty && (
        <ul className="traits-list">
          {magic.cantrips.map(c => <li key={c.name}>{c.name} — cantrip{using(c.ability)}</li>)}
          {magic.spells.map(s => (
            <li key={s.name}>
              {s.name} — level {s.level}, always prepared{using(s.ability)}. Free casts left: {s.left} of {s.max}, back on a {s.reset === 'short' ? 'short or long' : 'long'} rest.
            </li>
          ))}
          {magic.locked.map(s => <li key={s.name}>{s.name} — yours from character level {s.atLevel}</li>)}
        </ul>
      )}
      {magic?.swap?.ready && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label>
            Replace {magic.swap.current} with{' '}
            <select value={pick} onChange={e => setPick(e.target.value)}>
              <option value="">a Wizard cantrip…</option>
              {WIZARD_CANTRIPS.filter(n => n !== magic.swap.current).map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <button type="button" disabled={!pick} onClick={swap}>Replace</button>
        </div>
      )}
    </section>
  )
}

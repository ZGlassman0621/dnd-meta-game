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

/** A lineage never chosen (an older character): chosen once, then locked. */
function LineagePick({ owed, onChoose }) {
  const [lineage, setLineage] = useState('')
  const [ability, setAbility] = useState('')
  const chosen = owed.options.find(o => o.key === lineage)
  return (
    <div style={{ marginBottom: 12 }}>
      <p>{owed.label}: not chosen yet. You may choose once; it cannot be changed afterwards.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <select aria-label={owed.label} value={lineage} onChange={e => setLineage(e.target.value)}>
          <option value="">choose a lineage…</option>
          {owed.options.map(o => <option key={o.key} value={o.key}>{o.name}</option>)}
        </select>
        <select aria-label={`${owed.label} spellcasting ability`} value={ability} onChange={e => setAbility(e.target.value)}>
          <option value="">spellcasting ability…</option>
          {owed.abilities.map(a => <option key={a.key} value={a.key}>{a.name}</option>)}
        </select>
        <button
          type="button"
          disabled={!lineage || !ability}
          onClick={() => {
            if (window.confirm(`Take ${chosen.name}? This cannot be changed afterwards.`)) onChoose({ slot: owed.slot, lineage, ability })
          }}
        >Choose</button>
      </div>
      {chosen && <p>{chosen.summary}</p>}
    </div>
  )
}

export default function SpeciesMagic({ characterId, version, onChanged }) {
  const [magic, setMagic] = useState(null)
  const [lineagePicks, setLineagePicks] = useState([])
  const [pick, setPick] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/character/${characterId}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      setMagic(data.species_magic || null)
      setLineagePicks(data.lineage_picks || [])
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

  const chooseLineage = async (body) => {
    try {
      const res = await fetch(`/api/character/${characterId}/lineage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      await load()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  const empty = !magic || (!magic.cantrips.length && !magic.spells.length && !magic.locked.length)
  if (empty && !error && !lineagePicks.length) return null

  const using = a => (a ? ` (${a})` : '')

  return (
    <section className="sheet-section">
      <h3>Species Magic</h3>
      {error && <p role="alert">{error}</p>}
      {lineagePicks.map(owed => <LineagePick key={owed.slot} owed={owed} onChoose={chooseLineage} />)}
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

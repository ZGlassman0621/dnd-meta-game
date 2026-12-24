import { useEffect, useState } from 'react'
import { coinText } from '../utils/gearWords'

/** What would outlive this hero, who it goes to, and the dead hero they may take up after. */
export default function EstatePanel({ character, onChanged }) {
  const [estate, setEstate] = useState(null)
  const [kin, setKin] = useState('')
  const [said, setSaid] = useState('')
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(false)
  const url = `/api/character/${character.id}/estate`

  useEffect(() => {
    let gone = false
    fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!gone && Array.isArray(d?.assets) && Array.isArray(d?.dead)) { setEstate(d); setKin(d.nextOfKin || '') } }).catch(() => {})
    return () => { gone = true }
  }, [url, character.updated_at])

  const send = async (path, body) => {
    setBusy(true); setSaid('')
    try {
      const r = await fetch(`${url}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json()
      if (!r.ok) { setSaid(d.error || 'That did not work.'); return }
      setEstate(d.estate); setSaid(d.says); setAsking(null)
      if (d.character) onChanged?.(d.character)
    } catch { setSaid('The server did not answer. Nothing was changed.') } finally { setBusy(false) }
  }
  if (!estate) return null
  return (
    <section className="sheet-section">
      <h3>Estate</h3>
      {estate.assets.length > 0 && <ul>{estate.assets.map((a) => <li key={a.id}>{a.name}{a.cp ? `, ${coinText(a.cp)}` : ''} <span style={{ color: 'var(--muted)' }}>({a.says})</span></li>)}</ul>}
      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        Next of kin
        <input value={kin} maxLength={120} onChange={(e) => setKin(e.target.value)} placeholder="Nobody named" />
        <button type="button" className="btn sm" disabled={busy || kin.trim() === (estate.nextOfKin || '')} onClick={() => send('kin', { name: kin })}>Save</button>
      </label>
      <p style={{ color: 'var(--muted)', fontSize: 14 }}>If this hero dies, what is banked or held by deed goes to whoever is named here. What they carry stays with the body until somebody fetches it.</p>
      {estate.heirOf && <p>Heir of {estate.heirOf}.</p>}
      {estate.dead.map((d) => (
        <p key={d.id}>
          {asking === d.id
            ? <>Take up after {d.name}? This cannot be undone. <button type="button" className="btn sm" disabled={busy} onClick={() => send('inherit', { from: d.id })}>Yes, take it up</button> <button type="button" className="btn sm ghost" onClick={() => setAsking(null)}>No</button></>
            : <button type="button" className="btn sm" onClick={() => setAsking(d.id)}>Take up after {d.name}</button>}
        </p>
      ))}
      {said && <p role="status">{said}</p>}
    </section>
  )
}

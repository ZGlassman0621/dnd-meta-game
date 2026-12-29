import { useEffect, useState } from 'react'
import { coinText } from '../utils/gearWords'

const WAYS = [['companion', 'They travelled together'], ['known', 'They had met'], ['unmet', 'They have not come into the story yet'], ['kin', 'Family, or a friend']]

/** What would outlive this hero, who it goes to, and the dead hero they may take up after. */
export default function EstatePanel({ character, onChanged }) {
  const [estate, setEstate] = useState(null)
  const [kin, setKin] = useState('')
  const [said, setSaid] = useState('')
  const [asking, setAsking] = useState(null)
  const [link, setLink] = useState({ connection: '', personId: '', words: '' })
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
        <div key={d.id}>
          {asking === d.id
            ? <>
                Take up after {d.name}? This cannot be undone.{d.level > 1 ? ` ${character.nickname || character.name} would begin at level ${d.level}, and you take each level yourself.` : ''}
                <label style={{ display: 'block', margin: '8px 0' }}>Who were they to {d.name}?{' '}
                  <select value={link.connection} onChange={(e) => setLink({ connection: e.target.value, personId: '', words: '' })}>
                    <option value="">Choose&hellip;</option>
                    {WAYS.filter(([k]) => (k === 'companion' ? d.companions?.length : k === 'known' ? d.people?.length : true)).map(([k, says]) => <option key={k} value={k}>{says}</option>)}
                  </select>
                </label>
                {['companion', 'known'].includes(link.connection) && (
                  <label style={{ display: 'block', margin: '8px 0' }}>Which of them?{' '}
                    <select value={link.personId} onChange={(e) => setLink({ ...link, personId: e.target.value })}>
                      <option value="">Choose&hellip;</option>
                      {(link.connection === 'companion' ? d.companions : d.people).map((p) => <option key={p.npcId} value={p.npcId}>{p.name}</option>)}
                    </select>
                  </label>
                )}
                {link.connection && <label style={{ display: 'block', margin: '8px 0' }}>In your own words<textarea rows={2} value={link.words} onChange={(e) => setLink({ ...link, words: e.target.value })} style={{ display: 'block', width: '100%' }} /></label>}
                <button type="button" className="btn sm" disabled={busy || !link.connection || (['companion', 'known'].includes(link.connection) ? !link.personId : link.words.trim().length < 8)} onClick={() => send('inherit', { from: d.id, ...link })}>Yes, take it up</button> <button type="button" className="btn sm ghost" onClick={() => setAsking(null)}>No</button></>
            : <button type="button" className="btn sm" onClick={() => { setAsking(d.id); setLink({ connection: '', personId: '', words: '' }) }}>Take up after {d.name}</button>}
        </div>
      ))}
      {said && <p role="status">{said}</p>}
    </section>
  )
}

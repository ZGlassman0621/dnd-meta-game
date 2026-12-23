import { useEffect, useState } from 'react'

const list = (v) => (Array.isArray(v) ? v : [])
const QUEST_STATE = { offered: 'Offered', accepted: 'In progress', refused: 'Turned down', resolved: 'Done', failed: 'Failed' }

/** The foot of the sheet (design board 3): who travels with them, and what they have taken on. */
export default function SheetPartyAndQuests({ character, onNavigate }) {
  const [companions, setCompanions] = useState([])
  const [chapter, setChapter] = useState(null)

  useEffect(() => {
    let gone = false
    const read = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    read(`/api/companion/character/${character.id}`).then((d) => { if (!gone) setCompanions(list(d)) })
    if (character.campaign_id) read(`/api/campaign/${character.campaign_id}/chapter`).then((d) => { if (!gone) setChapter(d?.chapter || null) })
    return () => { gone = true }
  }, [character.id, character.campaign_id])

  const quests = list(chapter?.quests)
  return (
    <div className="sheet-foot">
      <section className="sheet-section">
        <h3>Companions</h3>
        {companions.length === 0 && <p className="said quiet">Nobody travels with them yet.</p>}
        {companions.map((c) => (
          <div key={c.id} className="party-line">
            <span className="face">{c.avatar ? <img src={c.avatar} alt="" /> : (c.name || '?').charAt(0)}</span>
            <span><b>{c.nickname || c.name}</b><br /><span className="quiet">{[c.companion_class, c.companion_max_hp ? `${c.companion_current_hp} / ${c.companion_max_hp} HP` : null].filter(Boolean).join(' · ')}</span></span>
          </div>
        ))}
        {onNavigate && <button type="button" className="tbtn ghost small" onClick={() => onNavigate('showCompanions')}>Open Companions</button>}
      </section>
      <section className="sheet-section">
        <h3>Quests</h3>
        {quests.length === 0 && !character.current_quest && <p className="said quiet">Nothing taken on yet.</p>}
        {quests.length > 0 && <div className="lab">{chapter.title}</div>}
        {quests.map((q) => (
          <div key={q.id} className="quest-line">
            <b>{q.title}</b> <span className="quiet">{QUEST_STATE[q.state] || q.state}</span>
            <p className="said">{q.summary}</p>
          </div>
        ))}
        {quests.length === 0 && character.current_quest && <p className="said">{character.current_quest}</p>}
      </section>
    </div>
  )
}

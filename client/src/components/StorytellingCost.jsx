import { useEffect, useState } from 'react'

/**
 * What the storytelling has cost, shown out of character only — the
 * pre-session meeting and the settings sheet, never inside narration
 * (kimi-integration, 2026-12-18). Reads GET /api/dm-session/spend.
 *
 * No model names, provider names or computing words (the creator immersion
 * rule, game-wide).
 *
 * Props:
 *   sessionId    — show this session's cost too (optional)
 *   characterId  — find the character's active session when no sessionId (optional)
 *   compact      — one line, for the pre-session meeting
 */
export default function StorytellingCost({ sessionId = null, characterId = null, compact = false }) {
  const [spend, setSpend] = useState(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let sid = sessionId
        if (sid == null && characterId != null) {
          const a = await fetch(`/api/dm-session/active/${characterId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
          sid = a?.session?.id ?? null
        }
        const r = await fetch(`/api/dm-session/spend${sid != null ? `?sessionId=${sid}` : ''}`)
        if (r.ok && alive) setSpend(await r.json())
      } catch { /* the display is optional */ }
    })()
    return () => { alive = false }
  }, [sessionId, characterId])

  if (!spend) return null
  const usd = (n) => `$${Number(n || 0).toFixed(2)}`
  const limit = spend.ceilingUsd == null ? 'no monthly limit set' : `monthly limit ${usd(spend.ceilingUsd)}`
  const parts = [
    spend.session ? `this session ${usd(spend.session.costUsd)}` : null,
    `this month ${usd(spend.month?.costUsd)}`,
    limit,
  ].filter(Boolean)

  if (compact) {
    return (
      <div className="storytelling-cost" style={{ fontSize: 12, opacity: 0.75, marginTop: 4 }}>
        Storytelling cost: {parts.join(' · ')}
        {spend.ceilingReached && ' · this month’s allowance is used up, so the stand-in storyteller is telling the tale'}
      </div>
    )
  }
  return (
    <div className="setting">
      <div className="setting-row">
        <div>
          <h3 className="setting-name">Storytelling cost</h3>
          <p className="setting-blurb">
            {spend.session ? <>This session: <strong>{usd(spend.session.costUsd)}</strong>. </> : null}
            This month: <strong>{usd(spend.month?.costUsd)}</strong>, with {limit}.
            {spend.ceilingReached && ' This month’s allowance is used up, so the stand-in storyteller is telling the tale until next month.'}
          </p>
        </div>
      </div>
    </div>
  )
}

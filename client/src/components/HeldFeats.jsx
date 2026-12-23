import { catalogFeatFor } from '../data/featCatalog.js'

/** The feats a character holds, with what each one does and the uses left. */
export default function HeldFeats({ feats, level = 1 }) {
  const pb = Math.ceil((Number(level) || 1) / 4) + 1
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {feats.map((held, idx) => {
        const feat = catalogFeatFor(held)
        const name = feat?.name || (typeof held === 'string' ? held : held?.name || held?.key)
        const text = (typeof held === 'object' && held?.description) || null
        const max = feat?.uses ? (feat.uses.max === 'pb' ? pb : Number(feat.uses.max) || 0) : 0
        return (
          <div key={idx} data-feat={name} style={{ padding: '0.5rem', background: 'var(--sel)', borderRadius: '4px', fontSize: '0.9rem' }}>
            <div style={{ fontWeight: 'bold', color: 'var(--gold)' }}>
              {name}{held?.abilityChoice ? ` (+1 ${String(held.abilityChoice).toUpperCase()})` : ''}
            </div>
            {max > 0 && (
              <div style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>
                {Math.max(0, max - (Number(held?.uses?.used) || 0))} of {max} uses left until a {feat.uses.reset === 'short' ? 'short or long' : 'long'} rest
              </div>
            )}
            {feat?.benefits
              ? (
                <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.1rem', color: 'var(--ink)', fontSize: '0.8rem' }}>
                  {feat.benefits.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              )
              : text && <div style={{ color: 'var(--ink)', fontSize: '0.8rem', marginTop: '0.25rem' }}>{text}</div>}
          </div>
        )
      })}
    </div>
  )
}

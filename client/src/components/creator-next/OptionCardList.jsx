/**
 * OptionCardList — a visible, comparable pick list for the creator
 * (creator-polish, 2026-12-01). Every option shows its name and its
 * description at once, so the player compares before choosing — no
 * dropdown hides anything.
 *
 * items:    [{ value, label, description?, disabled?, note?, aside? }]
 *           `note` is the short reason an option is unavailable
 *           ("already known", "limit reached"); a disabled option is
 *           shown grayed, never hidden (the proficiency dedup rule).
 *           `aside` sits beside the card, not inside it (a "?" button
 *           cannot nest in the card's button).
 * selected: the picked values (array, possibly empty).
 * onToggle: called with the clicked option's value. The caller owns
 *           the pick-limit logic.
 * renderExtra(item): optional node shown under a SELECTED option —
 *           used for sub-choices (which instrument, which gaming set).
 */
export default function OptionCardList({ items, selected = [], onToggle, renderExtra = null, ariaLabel }) {
  const picked = new Set(selected.map(v => String(v).toLowerCase()))
  return (
    <div role="group" aria-label={ariaLabel} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
      {items.map(item => {
        const on = picked.has(String(item.value).toLowerCase())
        // A picked option stays clickable so it can be unpicked, even
        // when the limit has grayed everything else out.
        const disabled = !!item.disabled && !on
        return (
          <div key={item.value}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
            <button
              type="button"
              className={`pick ${on ? 'on' : ''}`}
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onToggle(item.value)}
              style={{
                width: '100%',
                opacity: disabled ? 0.5 : 1,
                cursor: disabled ? 'not-allowed' : 'pointer',
                padding: '10px 14px',
              }}
            >
              <span className="name" style={{ fontSize: 16 }}>
                {item.label || item.value}
                {disabled && item.note ? <span style={{ fontSize: 13, color: 'var(--ink-3)' }}> — {item.note}</span> : null}
                {on ? <span className="cr-chosen">Chosen</span> : null}
              </span>
              {item.description ? (
                <span style={{ fontFamily: 'var(--serif)', fontSize: 14, color: 'var(--ink-2)', textTransform: 'none', letterSpacing: 0 }}>
                  {item.description}
                </span>
              ) : null}
            </button>
            {item.aside || null}
            </div>
            {on && renderExtra ? renderExtra(item) : null}
          </div>
        )
      })}
    </div>
  )
}

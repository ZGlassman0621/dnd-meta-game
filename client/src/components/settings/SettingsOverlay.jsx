import { useEffect } from 'react'
import StorytellingCost from '../StorytellingCost.jsx'
import CharacterActions from './CharacterActions.jsx'

/**
 * The one Settings: a centered sheet on a tinted scrim, reachable from a
 * `Settings` link in the appbar on the roster and in the app. It shows what the
 * storytelling has cost and, on a character the player has opened, deletes it.
 * The survival and combat dials were removed (Zach, 2026-12-23).
 *
 * Mid-session safety: rendered as a fixed overlay (z-index 1000); the
 * underlying session DOM is not unmounted, no route change. Closing
 * returns the player to the same DM turn they paused on.
 *
 * Props:
 *   character — character row (must include `id`)
 *   context   — 'home' | 'session'  (drives exit-button label)
 *   onClose   — () => void
 *   canDelete — only where the player has opened a character. The roster's
 *               Settings picks a character by itself, so it never deletes, and
 *               neither does the Play screen.
 */
export default function SettingsOverlay({ character, context = 'home', onClose, canDelete = false }) {
  // Esc-to-close — matches the × and "Done"/"Back to game" buttons.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && onClose) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const exitLabel = context === 'session' ? 'Back to game' : 'Done'

  // Stop scrim-click from propagating into the underlying app, and let
  // a click on the scrim (but not the sheet) dismiss the overlay.
  const onScrimClick = (e) => { if (e.target === e.currentTarget && onClose) onClose() }

  return (
    <div
      className="settings-overlay-root"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={onScrimClick}
    >
      <div className="settings-sheet">
        <div className="settings-head">
          <div>
            <div className="for-line">
              For <span className="name">{composeCharacterName(character)}</span>
            </div>
            <h1>Settings</h1>
          </div>
          <button className="dismiss-x" aria-label={exitLabel} onClick={onClose} type="button">×</button>
        </div>

        <div className="settings-section">
          <div className="sec-head">
            <span className="sec-eyebrow">Storytelling</span>
            <span className="sec-rule" />
          </div>
          <StorytellingCost characterId={character?.id ?? null} />
        </div>

        {canDelete && context !== 'session' && character?.id && (
          <CharacterActions character={character} />
        )}

        <div className="settings-foot">
          <span className="spacer" />
          <button className="btn" type="button" onClick={onClose}>{exitLabel}</button>
        </div>
      </div>
    </div>
  )
}

function composeCharacterName(c) {
  if (!c) return '—'
  const composed = [c.first_name, c.last_name].filter(Boolean).join(' ').trim()
  return composed || c.name || c.nickname || `Character #${c.id}`
}

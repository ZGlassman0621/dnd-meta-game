import { useState } from 'react'

/**
 * The actions on one character, inside the Settings overlay. They were their
 * own dark "Settings" page until dead-screens (job 1) made the two Settings one.
 */
function CharacterActions({ character, onSettingsChanged }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const handleClearHistory = async () => {
    if (!confirm('Are you sure you want to clear all adventure history? This cannot be undone.')) {
      return
    }

    setLoading(true)
    setMessage(null)

    try {
      const response = await fetch(`/api/adventure/clear-history/${character.id}`, {
        method: 'DELETE'
      })

      if (response.ok) {
        setMessage({ type: 'success', text: 'Adventure history cleared successfully' })
        if (onSettingsChanged) onSettingsChanged()
      } else {
        const data = await response.json()
        setMessage({ type: 'error', text: data.error || 'Failed to clear history' })
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to clear history' })
      console.error('Error clearing history:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleResetXP = async () => {
    if (!confirm('Reset XP to 0? This will keep your level and other stats intact.')) {
      return
    }

    setLoading(true)
    setMessage(null)

    try {
      const response = await fetch(`/api/character/reset-xp/${character.id}`, {
        method: 'POST'
      })

      if (response.ok) {
        setMessage({ type: 'success', text: 'XP reset to 0' })
        if (onSettingsChanged) onSettingsChanged()
      } else {
        const data = await response.json()
        setMessage({ type: 'error', text: data.error || 'Failed to reset XP' })
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to reset XP' })
      console.error('Error resetting XP:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleResetCharacter = async () => {
    if (!confirm('⚠️ FULL CHARACTER RESET ⚠️\n\nThis will reset:\n- XP to 0\n- HP to max\n- Gold to starting amount\n- Clear all adventure history\n- Clear inventory\n\nThis cannot be undone. Continue?')) {
      return
    }

    setLoading(true)
    setMessage(null)

    try {
      const response = await fetch(`/api/character/full-reset/${character.id}`, {
        method: 'POST'
      })

      if (response.ok) {
        setMessage({ type: 'success', text: 'Character fully reset' })
        if (onSettingsChanged) onSettingsChanged()
      } else {
        const data = await response.json()
        setMessage({ type: 'error', text: data.error || 'Failed to reset character' })
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to reset character' })
      console.error('Error resetting character:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteCharacter = async () => {
    setLoading(true)
    setMessage(null)

    try {
      const response = await fetch(`/api/character/${character.id}`, {
        method: 'DELETE'
      })

      if (response.ok) {
        window.location.reload() // Reload to refresh character list
      } else {
        const data = await response.json()
        setMessage({ type: 'error', text: data.error || 'Failed to delete character' })
        setConfirmDelete(false)
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to delete character' })
      console.error('Error deleting character:', error)
      setConfirmDelete(false)
    } finally {
      setLoading(false)
    }
  }

  const action = (name, blurb, button) => (
    <div className="setting">
      <h3 className="setting-name">{name}</h3>
      <p className="setting-blurb">{blurb}</p>
      {button}
    </div>
  )
  const press = (label, busyLabel, onClick, danger) => (
    <button type="button" className={`action-btn${danger ? ' danger' : ''}`} onClick={onClick} disabled={loading}>
      {loading ? busyLabel : label}
    </button>
  )

  return (
    <div className="settings-section">
      <div className="sec-head">
        <span className="sec-eyebrow">This character</span>
        <span className="sec-rule" />
        <span className="sec-count">04</span>
      </div>

      {message && (
        <p role="status" className="setting-blurb" style={message.type === 'success' ? undefined : { color: '#a14040' }}>
          {message.text}
        </p>
      )}

      {action('Clear Adventure History', 'Remove all past adventure records. Your character stats will remain unchanged.',
        press('Clear History', 'Clearing...', handleClearHistory))}
      {action('Reset XP', 'Reset experience points to 0 while keeping level and other stats.',
        press('Reset XP to 0', 'Resetting...', handleResetXP))}
      {action('Full Character Reset', 'Reset everything: XP to 0, HP to max, gold to starting amount, clear inventory and adventure history.',
        press('Full Reset', 'Resetting...', handleResetCharacter, true))}
      {action('Delete Character', 'Permanently delete this character and all adventure history. This action cannot be undone.',
        !confirmDelete ? press('Delete Character', 'Delete Character', () => setConfirmDelete(true), true) : (
          <div>
            <p className="setting-blurb" style={{ color: '#a14040' }}>Are you sure? This deletion is irreversible.</p>
            <button type="button" className="action-btn" onClick={() => setConfirmDelete(false)} disabled={loading}>Cancel</button>
            {press('Delete Permanently', 'Deleting...', handleDeleteCharacter, true)}
          </div>
        ))}
    </div>
  )
}

export default CharacterActions

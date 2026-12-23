import { useState } from 'react'

/**
 * Delete this character, inside the Settings overlay. Asked for twice.
 * (Clear history, reset XP and full reset were removed, Zach 2026-12-23;
 * their server routes remain.)
 */
function CharacterActions({ character }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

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
        setMessage(data.error || 'Failed to delete character')
        setConfirmDelete(false)
      }
    } catch (error) {
      setMessage('Failed to delete character')
      console.error('Error deleting character:', error)
      setConfirmDelete(false)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="settings-section">
      <div className="setting">
        <h3 className="setting-name">Delete Character</h3>
        <p className="setting-blurb">Permanently delete this character and all adventure history. This action cannot be undone.</p>
        {message && <p role="status" className="setting-blurb" style={{ color: '#a14040' }}>{message}</p>}
        {!confirmDelete ? (
          <button type="button" className="action-btn danger" onClick={() => setConfirmDelete(true)}>Delete Character</button>
        ) : (
          <div>
            <p className="setting-blurb" style={{ color: '#a14040' }}>Are you sure? This deletion is irreversible.</p>
            <button type="button" className="action-btn" onClick={() => setConfirmDelete(false)} disabled={loading}>Cancel</button>
            <button type="button" className="action-btn danger" onClick={handleDeleteCharacter} disabled={loading}>
              {loading ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default CharacterActions

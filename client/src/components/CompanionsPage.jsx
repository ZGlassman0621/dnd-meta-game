import { useState, useEffect } from 'react'
import CompanionSheet from './CompanionSheet'

// XP thresholds for each level (same as character progression)
const XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000
]

function CompanionsPage({ character }) {
  const [companions, setCompanions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedCompanion, setSelectedCompanion] = useState(null)

  useEffect(() => {
    if (character?.id) {
      fetchCompanions()
    }
  }, [character?.id])

  const fetchCompanions = async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/companion/character/${character.id}`)
      if (!response.ok) throw new Error('Failed to fetch companions')
      const data = await response.json()
      setCompanions(data)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCompanionUpdate = async () => {
    await fetchCompanions()
  }

  // Calculate XP progress for a companion
  const getXpProgress = (companion) => {
    const currentXp = companion.companion_experience || 0
    const level = companion.companion_level || 1
    const currentLevelXp = XP_THRESHOLDS[level - 1] || 0
    const nextLevelXp = XP_THRESHOLDS[level] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1]
    const xpInCurrentLevel = currentXp - currentLevelXp
    const xpNeededForLevel = nextLevelXp - currentLevelXp
    const progress = level >= 20 ? 100 : (xpInCurrentLevel / xpNeededForLevel) * 100

    return {
      currentXp,
      nextLevelXp,
      xpToNext: nextLevelXp - currentXp,
      progress: Math.min(100, Math.max(0, progress)),
      isMaxLevel: level >= 20
    }
  }

  const activeCompanions = companions.filter(c => c.status === 'active')
  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <p style={{ color: '#888' }}>Loading companions...</p>
      </div>
    )
  }

  return (
    <div className="container" style={{ maxWidth: '1200px' }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.5rem'
      }}>
        <div>
          <h2 style={{ color: '#9b59b6', margin: 0 }}>Companions</h2>
          <p style={{ color: '#888', margin: '0.25rem 0 0 0', fontSize: '0.9rem' }}>
            {activeCompanions.length === 1 ? 'One travels with you' : activeCompanions.length ? `${activeCompanions.length} travel with you` : 'Nobody travels with you yet'}
          </p>
        </div>
      </div>

      {error && (
        <div style={{
          background: 'rgba(231, 76, 60, 0.2)',
          border: '1px solid #e74c3c',
          borderRadius: '4px',
          padding: '0.75rem',
          marginBottom: '1rem',
          color: '#e74c3c'
        }}>
          {error}
        </div>
      )}

      {/* Companions Grid */}
      {activeCompanions.length === 0 ? (
        <div style={{
          background: 'rgba(155, 89, 182, 0.1)',
          border: '1px solid #9b59b6',
          borderRadius: '8px',
          padding: '2rem',
          textAlign: 'center'
        }}>
          <p style={{ color: '#888', fontSize: '1rem', margin: 0 }}>
            Nobody travels with you yet. Ask somebody you meet, and see what they say.
          </p>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))',
          gap: '1rem'
        }}>
          {activeCompanions.map(companion => (
            <CompanionCard
              key={companion.id}
              companion={companion}
              xpProgress={getXpProgress(companion)}
              onClick={() => setSelectedCompanion(companion)}
            />
          ))}
        </div>
      )}

      {/* Companion Detail Modal */}
      {selectedCompanion && (
        <CompanionSheet
          companion={selectedCompanion}
          onClose={() => setSelectedCompanion(null)}
          onUpdate={handleCompanionUpdate}
        />
      )}

    </div>
  )
}

// Companion Card Component with HP and XP display
function CompanionCard({ companion, xpProgress, onClick }) {
  const isClassBased = companion.progression_type === 'class_based'

  return (
    <div
      onClick={onClick}
      style={{
        background: 'rgba(155, 89, 182, 0.1)',
        border: '1px solid #9b59b6',
        borderRadius: '12px',
        padding: '1rem',
        cursor: 'pointer',
        transition: 'all 0.2s'
      }}
      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(155, 89, 182, 0.2)'}
      onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(155, 89, 182, 0.1)'}
    >
      {/* Header with Avatar and Name */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
        {companion.avatar ? (
          <img
            src={companion.avatar}
            alt={companion.name}
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '2px solid #9b59b6'
            }}
          />
        ) : (
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: 'rgba(155, 89, 182, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.5rem',
            color: '#9b59b6',
            border: '2px solid #9b59b6'
          }}>
            {(companion.nickname || companion.name || '?').charAt(0).toUpperCase()}
          </div>
        )}
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 'bold', color: '#fff', fontSize: '1.1rem' }}>
            {companion.nickname && companion.name
              ? `${companion.name.split(' ')[0]} "${companion.nickname}" ${companion.name.split(' ').slice(1).join(' ')}`
              : companion.name || companion.nickname}
          </div>
          <div style={{ fontSize: '0.85rem', color: '#888' }}>
            {companion.race} {companion.occupation && `- ${companion.occupation}`}
          </div>
          {isClassBased && (
            <div style={{ fontSize: '0.85rem', color: '#3498db', fontWeight: '500' }}>
              Level {companion.companion_level} {companion.companion_class}
              {companion.companion_subclass && ` (${companion.companion_subclass})`}
            </div>
          )}
        </div>
      </div>

      {/* Stats Row */}
      {isClassBased && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.75rem'
        }}>
          {/* HP */}
          <div style={{
            background: 'rgba(0, 0, 0, 0.2)',
            borderRadius: '8px',
            padding: '0.5rem'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.25rem'
            }}>
              <span style={{ color: '#888', fontSize: '0.75rem', textTransform: 'uppercase' }}>HP</span>
              <span style={{
                color: companion.companion_current_hp < companion.companion_max_hp * 0.5
                  ? '#e74c3c'
                  : '#2ecc71',
                fontWeight: 'bold',
                fontSize: '0.9rem'
              }}>
                {companion.companion_current_hp}/{companion.companion_max_hp}
              </span>
            </div>
            <div style={{
              height: '4px',
              background: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '2px',
              overflow: 'hidden'
            }}>
              <div style={{
                height: '100%',
                width: `${(companion.companion_current_hp / companion.companion_max_hp) * 100}%`,
                background: companion.companion_current_hp < companion.companion_max_hp * 0.5
                  ? '#e74c3c'
                  : '#2ecc71',
                transition: 'width 0.3s'
              }} />
            </div>
          </div>

          {/* XP */}
          <div style={{
            background: 'rgba(0, 0, 0, 0.2)',
            borderRadius: '8px',
            padding: '0.5rem'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.25rem'
            }}>
              <span style={{ color: '#888', fontSize: '0.75rem', textTransform: 'uppercase' }}>XP</span>
              <span style={{
                color: xpProgress.isMaxLevel ? '#f1c40f' : '#3498db',
                fontWeight: 'bold',
                fontSize: '0.9rem'
              }}>
                {xpProgress.isMaxLevel ? 'MAX' : `${xpProgress.xpToNext.toLocaleString()} to next`}
              </span>
            </div>
            <div style={{
              height: '4px',
              background: 'rgba(255, 255, 255, 0.1)',
              borderRadius: '2px',
              overflow: 'hidden'
            }}>
              <div style={{
                height: '100%',
                width: `${xpProgress.progress}%`,
                background: xpProgress.isMaxLevel ? '#f1c40f' : '#3498db',
                transition: 'width 0.3s'
              }} />
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default CompanionsPage

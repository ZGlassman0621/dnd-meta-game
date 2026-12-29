import { useState, useEffect } from 'react'
import { CONDITIONS, lingering } from '../data/conditions.js'
import { normalizeGender } from '../data/genders.js'

// XP thresholds for each level (same as character progression)
const XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000
]

function CompanionSheet({ companion, onClose, onUpdate }) {
  const [error, setError] = useState(null)
  // Phase 6: spell slot state
  const [spellSlots, setSpellSlots] = useState(null)
  // Phase 7: conditions + death saves
  const [activeConditions, setActiveConditions] = useState([])
  const [deathSaves, setDeathSaves] = useState({ successes: 0, failures: 0, at_zero_hp: false })
  const [conditionToAdd, setConditionToAdd] = useState('')
  // M1: party inventory (pool) + equipped gear for this companion
  const [partyInventory, setPartyInventory] = useState([]) // the recruiting character's shared pool
  const [equipping, setEquipping] = useState(false)
  const [equipSlot, setEquipSlot] = useState('mainHand')
  const [selectedPoolItem, setSelectedPoolItem] = useState('')

  const isClassBased = companion.progression_type === 'class_based'

  // Spell slots re-read whenever the companion row changes (including
  // HP — a DM rest that heals or restores slots reaches this sheet as
  // a new companion prop, so the slots refresh with it).
  useEffect(() => {
    let cancelled = false
    if (!isClassBased || !companion.id) {
      setSpellSlots(null)
      return
    }
    fetch(`/api/companion/${companion.id}/spell-slots`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (!cancelled) setSpellSlots(data) })
      .catch(() => { if (!cancelled) setSpellSlots(null) })
    return () => { cancelled = true }
  }, [companion.id, isClassBased, companion.companion_level, companion.companion_current_hp])

  const refetchSpellSlots = async () => {
    if (!isClassBased) return
    try {
      const r = await fetch(`/api/companion/${companion.id}/spell-slots`)
      if (r.ok) setSpellSlots(await r.json())
    } catch {}
  }

  const useSpellSlot = async (level) => {
    try {
      const r = await fetch(`/api/companion/${companion.id}/spell-slots/use`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level })
      })
      if (!r.ok) {
        const data = await r.json()
        setError(data.error || 'Failed to use spell slot')
        return
      }
      await refetchSpellSlots()
    } catch (err) { setError(err.message) }
  }

  const restoreSpellSlot = async (level) => {
    try {
      const r = await fetch(`/api/companion/${companion.id}/spell-slots/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level })
      })
      if (!r.ok) {
        const data = await r.json()
        setError(data.error || 'Failed to restore spell slot')
        return
      }
      await refetchSpellSlots()
    } catch (err) { setError(err.message) }
  }

  // Phase 7: load conditions + death saves on mount
  useEffect(() => {
    if (!companion.id) return
    let cancelled = false
    Promise.all([
      fetch(`/api/companion/${companion.id}/conditions`).then(r => r.ok ? r.json() : null),
      fetch(`/api/companion/${companion.id}/death-saves`).then(r => r.ok ? r.json() : null)
    ]).then(([cData, dData]) => {
      if (cancelled) return
      if (cData?.conditions) setActiveConditions(cData.conditions)
      if (dData) setDeathSaves(dData)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [companion.id, companion.companion_current_hp])

  const addCondition = async (key) => {
    if (!key) return
    try {
      const r = await fetch(`/api/companion/${companion.id}/conditions/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ condition: key })
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error)
      setActiveConditions(data.conditions)
      setConditionToAdd('')
    } catch (err) { setError(err.message) }
  }

  const removeCondition = async (key) => {
    try {
      const r = await fetch(`/api/companion/${companion.id}/conditions/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ condition: key })
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error)
      setActiveConditions(data.conditions)
    } catch (err) { setError(err.message) }
  }

  // M1: load the party pool (recruiting character's inventory)
  const refetchPartyInventory = async () => {
    if (!companion.recruited_by_character_id) return
    try {
      const r = await fetch(`/api/character/${companion.recruited_by_character_id}`)
      if (!r.ok) return
      const data = await r.json()
      let inv = data.inventory
      if (typeof inv === 'string') {
        try { inv = JSON.parse(inv) } catch { inv = [] }
      }
      setPartyInventory(Array.isArray(inv) ? inv : [])
    } catch {}
  }

  useEffect(() => {
    refetchPartyInventory()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companion.id, companion.recruited_by_character_id])

  const equipFromPool = async () => {
    if (!selectedPoolItem) return
    setEquipping(true)
    setError(null)
    try {
      const r = await fetch(`/api/companion/${companion.id}/equip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot: equipSlot, itemName: selectedPoolItem })
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Equip failed')
      setPartyInventory(data.party_inventory || [])
      setSelectedPoolItem('')
      if (onUpdate) onUpdate()
    } catch (err) {
      setError(err.message)
    } finally {
      setEquipping(false)
    }
  }

  const unequipToPool = async (slot) => {
    setEquipping(true)
    setError(null)
    try {
      const r = await fetch(`/api/companion/${companion.id}/unequip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slot })
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Unequip failed')
      setPartyInventory(data.party_inventory || [])
      if (onUpdate) onUpdate()
    } catch (err) {
      setError(err.message)
    } finally {
      setEquipping(false)
    }
  }

  const abilityScores = isClassBased && companion.companion_ability_scores
    ? JSON.parse(companion.companion_ability_scores)
    : companion.npc_ability_scores
      ? JSON.parse(companion.npc_ability_scores)
      : { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }

  const getModifier = (score) => {
    const mod = Math.floor((score - 10) / 2)
    return mod >= 0 ? `+${mod}` : mod.toString()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '600px',
          maxHeight: '90vh',
          overflowY: 'auto'
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.5rem'
        }}>
          {companion.avatar && (
            <img
              src={companion.avatar}
              alt={companion.name}
              style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '3px solid #9b59b6'
              }}
            />
          )}
          <div>
            <h2 style={{ color: '#9b59b6', margin: 0 }}>
              {companion.nickname && companion.name
                ? `${companion.name.split(' ')[0]} "${companion.nickname}" ${companion.name.split(' ').slice(1).join(' ')}`
                : companion.name || companion.nickname}
            </h2>
            <p style={{ color: '#bbb', margin: 0 }}>
              {companion.race} {companion.gender && `(${normalizeGender(companion.gender)})`}
              {companion.occupation && ` - ${companion.occupation}`}
            </p>
            {isClassBased && (
              <p style={{ color: '#3498db', margin: '0.25rem 0', fontWeight: 'bold' }}>
                Level {companion.companion_level} {companion.companion_class}
                {companion.companion_subclass && ` (${companion.companion_subclass})`}
              </p>
            )}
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

        {/* Stats Section */}
        {isClassBased ? (
          <ClassBasedStats
            companion={companion}
            abilityScores={abilityScores}
            getModifier={getModifier}
          />
        ) : (
          <NpcStats companion={companion} />
        )}

        {/* Ability Scores */}
        <div style={{
          background: 'rgba(52, 152, 219, 0.1)',
          border: '1px solid #3498db',
          borderRadius: '8px',
          padding: '1rem',
          marginBottom: '1rem'
        }}>
          <h3 style={{ color: '#3498db', marginBottom: '0.75rem', fontSize: '1rem' }}>
            Ability Scores
          </h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 1fr)',
            gap: '0.5rem'
          }}>
            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(ability => (
              <div
                key={ability}
                style={{
                  background: 'rgba(0, 0, 0, 0.2)',
                  borderRadius: '4px',
                  padding: '0.5rem',
                  textAlign: 'center'
                }}
              >
                <div style={{
                  color: '#888',
                  textTransform: 'uppercase',
                  fontSize: '0.7rem'
                }}>
                  {ability}
                </div>
                <div style={{ fontSize: '1.1rem', fontWeight: 'bold', color: '#fff' }}>
                  {abilityScores[ability] || 10}
                </div>
                <div style={{ color: '#3498db', fontSize: '0.85rem' }}>
                  {getModifier(abilityScores[ability] || 10)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Skill Proficiencies */}
        {companion.skill_proficiencies && (() => {
          const skills = typeof companion.skill_proficiencies === 'string'
            ? JSON.parse(companion.skill_proficiencies)
            : companion.skill_proficiencies;
          return skills.length > 0 ? (
            <div style={{
              background: 'rgba(46, 204, 113, 0.1)',
              border: '1px solid #2ecc71',
              borderRadius: '8px',
              padding: '1rem',
              marginBottom: '1rem'
            }}>
              <h3 style={{ color: '#2ecc71', marginBottom: '0.75rem', fontSize: '1rem' }}>
                Skill Proficiencies
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {skills.map(skill => (
                  <span
                    key={skill}
                    style={{
                      padding: '0.25rem 0.6rem',
                      background: 'rgba(46, 204, 113, 0.2)',
                      border: '1px solid #2ecc71',
                      borderRadius: '12px',
                      fontSize: '0.85rem',
                      color: '#2ecc71'
                    }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ) : null;
        })()}

        {/* Personality */}
        {(companion.personality_trait_1 || companion.personality_trait_2) && (
          <div style={{
            background: 'rgba(155, 89, 182, 0.1)',
            border: '1px solid #9b59b6',
            borderRadius: '8px',
            padding: '1rem',
            marginBottom: '1rem'
          }}>
            <h3 style={{ color: '#9b59b6', marginBottom: '0.75rem', fontSize: '1rem' }}>
              Personality
            </h3>
            {companion.personality_trait_1 && (
              <p style={{ color: '#ddd', margin: '0.25rem 0' }}>
                {companion.personality_trait_1}
              </p>
            )}
            {companion.personality_trait_2 && (
              <p style={{ color: '#ddd', margin: '0.25rem 0' }}>
                {companion.personality_trait_2}
              </p>
            )}
            {companion.voice && (
              <p style={{ color: '#888', fontStyle: 'italic', marginTop: '0.5rem' }}>
                Voice: {companion.voice}
              </p>
            )}
          </div>
        )}

        {/* companions-systems-review: what the player's character has learned of them in play, and no more */}
        {companion.goal && (
          <TheirOwn title="What they want">
            <p style={{ color: '#ddd', margin: '0.25rem 0' }}>{companion.goal}</p>
          </TheirOwn>
        )}
        {companion.ties?.length > 0 && (
          <TheirOwn title="Who they are close to">
            {companion.ties.map((t) => <p key={t} style={{ color: '#ddd', margin: '0.25rem 0' }}>{t}</p>)}
          </TheirOwn>
        )}
        {companion.choices?.length > 0 && (
          <TheirOwn title="What they have made of themselves">
            {companion.choices.map((c) => (
              <p key={c.level} style={{ color: '#ddd', margin: '0.25rem 0' }}>
                {c.says}. <span style={{ color: '#aaa' }}>Why: {c.reason}.</span>
              </p>
            ))}
          </TheirOwn>
        )}

        {/* M1: Equipped gear (per-companion) + equip-from-party-pool UI.
            Carried inventory is party-wide and lives on the character side. */}
        {(() => {
          let eq = companion.equipment
          if (typeof eq === 'string') {
            try { eq = JSON.parse(eq) } catch { eq = {} }
          }
          eq = eq || {}
          return (
            <div style={{
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid #10b981',
              borderRadius: '8px',
              padding: '1rem',
              marginBottom: '1rem'
            }}>
              <h3 style={{ color: '#10b981', fontSize: '1rem', margin: 0, marginBottom: '0.5rem' }}>
                Equipment
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.5rem' }}>
                {[
                  { slot: 'mainHand', icon: '🗡', label: 'Main hand' },
                  { slot: 'offHand', icon: '🛡', label: 'Off hand' },
                  { slot: 'armor', icon: '🥼', label: 'Armor' }
                ].map(({ slot, icon, label }) => {
                  const item = eq[slot]
                  return (
                    <div key={slot} style={{
                      display: 'flex', alignItems: 'center', gap: '0.5rem',
                      padding: '0.25rem 0.5rem', background: 'rgba(255,255,255,0.03)',
                      borderRadius: '4px', fontSize: '0.85rem'
                    }}>
                      <span style={{ minWidth: '80px', color: '#888', fontSize: '0.75rem' }}>
                        {icon} {label}
                      </span>
                      <span style={{ color: item?.name ? '#ddd' : '#666', flex: 1, fontStyle: item?.name ? 'normal' : 'italic' }}>
                        {item?.name || '(empty)'}
                      </span>
                      {item?.name && (
                        <button
                          onClick={() => unequipToPool(slot)}
                          disabled={equipping}
                          style={{
                            background: '#7f8c8d', color: '#fff', border: 'none', borderRadius: '4px',
                            padding: '2px 8px', fontSize: '0.72rem',
                            cursor: equipping ? 'not-allowed' : 'pointer', opacity: equipping ? 0.5 : 1
                          }}
                          title="Return it to the party’s shared stores"
                        >Unequip</button>
                      )}
                    </div>
                  )
                })}
              </div>

              {companion.recruited_by_character_id && partyInventory.length > 0 && (
                <div style={{
                  display: 'flex', gap: '0.35rem', alignItems: 'center',
                  paddingTop: '0.5rem', borderTop: '1px solid rgba(16,185,129,0.15)'
                }}>
                  <select
                    value={equipSlot}
                    onChange={(e) => setEquipSlot(e.target.value)}
                    style={{
                      padding: '0.25rem', background: '#2a2a2a', border: '1px solid #444',
                      borderRadius: '4px', color: '#fff', fontSize: '0.78rem'
                    }}
                  >
                    <option value="mainHand">Main hand</option>
                    <option value="offHand">Off hand</option>
                    <option value="armor">Armor</option>
                  </select>
                  <select
                    value={selectedPoolItem}
                    onChange={(e) => setSelectedPoolItem(e.target.value)}
                    style={{
                      flex: 1, padding: '0.25rem', background: '#2a2a2a', border: '1px solid #444',
                      borderRadius: '4px', color: '#fff', fontSize: '0.78rem'
                    }}
                  >
                    <option value="">Pick from party pool…</option>
                    {partyInventory.map((item, i) => (
                      <option key={i} value={item.name}>
                        {item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={equipFromPool}
                    disabled={!selectedPoolItem || equipping}
                    style={{
                      background: selectedPoolItem ? '#10b981' : '#555', color: '#fff',
                      border: 'none', borderRadius: '4px', padding: '0.25rem 0.7rem',
                      fontSize: '0.78rem',
                      cursor: (selectedPoolItem && !equipping) ? 'pointer' : 'not-allowed'
                    }}
                  >Equip</button>
                </div>
              )}
            </div>
          )
        })()}

        {/* Phase 7: Active Conditions (persistent across sessions) */}
        <div style={{
          background: 'rgba(249, 115, 22, 0.08)',
          border: '1px solid #f97316',
          borderRadius: '8px',
          padding: '1rem',
          marginBottom: '1rem'
        }}>
          <h3 style={{ color: '#f97316', marginBottom: '0.5rem', fontSize: '1rem' }}>
            Active Conditions
          </h3>
          {activeConditions.length === 0 && (
            <p style={{ color: '#888', fontSize: '0.85rem', margin: '0 0 0.5rem 0' }}>None</p>
          )}
          {activeConditions.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
              {activeConditions.map(key => {
                const meta = CONDITIONS[key] || lingering(key) || { name: key.replace(/_/g, ' '), color: '#6b7280', description: '' }
                return (
                  <span
                    key={key}
                    title={meta.description || ''}
                    style={{
                      background: meta.color + '22', border: `1px solid ${meta.color}`,
                      color: meta.color, padding: '2px 8px', borderRadius: '12px',
                      fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px'
                    }}
                  >
                    {meta.name}
                    {!meta.fixed && <button
                      onClick={() => removeCondition(key)}
                      style={{
                        background: 'transparent', border: 'none', color: meta.color,
                        cursor: 'pointer', padding: 0, fontSize: '0.9rem', lineHeight: 1
                      }}
                      title="Lift this condition"
                    >×</button>}
                  </span>
                )
              })}
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <select
              value={conditionToAdd}
              onChange={(e) => setConditionToAdd(e.target.value)}
              style={{
                flex: 1, padding: '0.3rem', background: '#2a2a2a',
                border: '1px solid #444', borderRadius: '4px', color: '#fff', fontSize: '0.8rem'
              }}
            >
              <option value="">Add condition…</option>
              {Object.entries(CONDITIONS)
                .filter(([key]) => !activeConditions.includes(key))
                .map(([key, meta]) => (
                  <option key={key} value={key}>{meta.name}</option>
                ))}
            </select>
            <button
              onClick={() => addCondition(conditionToAdd)}
              disabled={!conditionToAdd}
              style={{
                background: conditionToAdd ? '#f97316' : '#555', color: '#fff',
                border: 'none', borderRadius: '4px', padding: '0.3rem 0.7rem',
                fontSize: '0.78rem', cursor: conditionToAdd ? 'pointer' : 'not-allowed'
              }}
            >Add</button>
          </div>
        </div>

        {/* Phase 7: Death Saves — only shown when companion is at 0 HP */}
        {(companion.companion_current_hp || 0) <= 0 && deathSaves.at_zero_hp && (
          <div style={{
            background: 'rgba(231, 76, 60, 0.1)',
            border: '2px solid #e74c3c',
            borderRadius: '8px',
            padding: '1rem',
            marginBottom: '1rem'
          }}>
            <h3 style={{ color: '#e74c3c', marginBottom: '0.5rem', fontSize: '1rem' }}>
              Death Saves — At 0 HP
            </h3>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div>
                <div style={{ color: '#2ecc71', fontSize: '0.78rem', marginBottom: '4px' }}>Successes</div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{
                      width: '20px', height: '20px', borderRadius: '50%',
                      border: '2px solid #2ecc71',
                      background: i < deathSaves.successes ? '#2ecc71' : 'transparent'
                    }} />
                  ))}
                </div>
              </div>
              <div>
                <div style={{ color: '#e74c3c', fontSize: '0.78rem', marginBottom: '4px' }}>Failures</div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{
                      width: '20px', height: '20px', borderRadius: '50%',
                      border: '2px solid #e74c3c',
                      background: i < deathSaves.failures ? '#e74c3c' : 'transparent'
                    }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Phase 6: Spell Slots — only render for class-based spellcasting companions */}
        {isClassBased && spellSlots && Object.keys(spellSlots.max || {}).filter(k => spellSlots.max[k] > 0).length > 0 && (
          <div style={{
            background: 'rgba(108, 99, 255, 0.1)',
            border: '1px solid #6c63ff',
            borderRadius: '8px',
            padding: '1rem',
            marginBottom: '1rem'
          }}>
            <h3 style={{ color: '#6c63ff', marginBottom: '0.75rem', fontSize: '1rem' }}>
              {companion.companion_class?.toLowerCase() === 'warlock' ? 'Pact Magic Slots' : 'Spell Slots'}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {Object.entries(spellSlots.max)
                .filter(([, max]) => max > 0)
                .sort(([a], [b]) => Number(a) - Number(b))
                .map(([level, max]) => {
                  const used = spellSlots.used?.[level] || 0
                  const remaining = max - used
                  return (
                    <div key={level} style={{
                      display: 'flex', alignItems: 'center', gap: '0.6rem',
                      padding: '0.3rem 0.5rem', background: 'rgba(255,255,255,0.03)',
                      borderRadius: '6px'
                    }}>
                      <span style={{ minWidth: '28px', fontWeight: 600, fontSize: '0.85rem', color: '#b0b0b0' }}>
                        L{level}
                      </span>
                      <div style={{ display: 'flex', gap: '3px', flex: 1 }}>
                        {Array.from({ length: max }, (_, i) => (
                          <div key={i} style={{
                            width: '16px', height: '16px', borderRadius: '50%',
                            border: '2px solid ' + (i < remaining ? '#6c63ff' : '#444'),
                            background: i < remaining ? '#6c63ff' : 'transparent'
                          }} />
                        ))}
                      </div>
                      <span style={{ fontSize: '0.78rem', color: '#888', minWidth: '30px', textAlign: 'center' }}>
                        {remaining}/{max}
                      </span>
                      <div style={{ display: 'flex', gap: '3px' }}>
                        <button
                          onClick={() => useSpellSlot(Number(level))}
                          disabled={remaining <= 0}
                          style={{
                            background: remaining > 0 ? '#c0392b' : '#555',
                            color: '#fff', border: 'none', borderRadius: '4px',
                            padding: '2px 8px', fontSize: '0.72rem',
                            cursor: remaining > 0 ? 'pointer' : 'not-allowed',
                            opacity: remaining > 0 ? 1 : 0.5
                          }}
                        >Use</button>
                        <button
                          onClick={() => restoreSpellSlot(Number(level))}
                          disabled={used <= 0}
                          style={{
                            background: used > 0 ? '#27ae60' : '#555',
                            color: '#fff', border: 'none', borderRadius: '4px',
                            padding: '2px 8px', fontSize: '0.72rem',
                            cursor: used > 0 ? 'pointer' : 'not-allowed',
                            opacity: used > 0 ? 1 : 0.5
                          }}
                        >+1</button>
                      </div>
                    </div>
                  )
                })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div style={{
          display: 'flex',
          gap: '0.5rem',
          flexWrap: 'wrap',
          marginTop: '1.5rem'
        }}>
          {/* No rest buttons here: rests are the DM's now (DM session) —
              companions rest with the party, and a DM rest heals through
              hit dice on a short rest / fully on a long rest. */}

          <button
            className="button button-secondary"
            onClick={onClose}
            style={{ flex: 1 }}
          >
            Close
          </button>
        </div>

      </div>
    </div>
  )
}

function TheirOwn({ title, children }) {
  return (
    <div style={{
      background: 'rgba(155, 89, 182, 0.1)',
      border: '1px solid #9b59b6',
      borderRadius: '8px',
      padding: '1rem',
      marginBottom: '1rem'
    }}>
      <h3 style={{ color: '#9b59b6', marginBottom: '0.5rem', fontSize: '1rem' }}>{title}</h3>
      {children}
    </div>
  )
}

function ClassBasedStats({ companion, abilityScores, getModifier }) {
  const conMod = Math.floor((abilityScores.con - 10) / 2)

  // Calculate XP progress
  const currentXp = companion.companion_experience || 0
  const level = companion.companion_level || 1
  const currentLevelXp = XP_THRESHOLDS[level - 1] || 0
  const nextLevelXp = XP_THRESHOLDS[level] || XP_THRESHOLDS[XP_THRESHOLDS.length - 1]
  const xpInCurrentLevel = currentXp - currentLevelXp
  const xpNeededForLevel = nextLevelXp - currentLevelXp
  const xpProgress = level >= 20 ? 100 : (xpInCurrentLevel / xpNeededForLevel) * 100
  const isMaxLevel = level >= 20

  return (
    <div style={{ marginBottom: '1rem' }}>
      {/* Main Stats Row */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '0.75rem',
        marginBottom: '0.75rem'
      }}>
        <div style={{
          background: 'rgba(231, 76, 60, 0.1)',
          border: '1px solid #e74c3c',
          borderRadius: '8px',
          padding: '0.75rem',
          textAlign: 'center'
        }}>
          <div style={{ color: '#888', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
            HIT POINTS
          </div>
          <div style={{
            fontSize: '1.5rem',
            fontWeight: 'bold',
            color: companion.companion_current_hp < companion.companion_max_hp * 0.5
              ? '#e74c3c'
              : '#2ecc71'
          }}>
            {companion.companion_current_hp}/{companion.companion_max_hp}
          </div>
        </div>

        <div style={{
          background: 'rgba(52, 152, 219, 0.1)',
          border: '1px solid #3498db',
          borderRadius: '8px',
          padding: '0.75rem',
          textAlign: 'center'
        }}>
          <div style={{ color: '#888', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
            LEVEL
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#3498db' }}>
            {companion.companion_level}
          </div>
        </div>

        <div style={{
          background: 'rgba(241, 196, 15, 0.1)',
          border: '1px solid #f1c40f',
          borderRadius: '8px',
          padding: '0.75rem',
          textAlign: 'center'
        }}>
          <div style={{ color: '#888', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
            PROFICIENCY
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#f1c40f' }}>
            +{Math.ceil(companion.companion_level / 4) + 1}
          </div>
        </div>

        <div style={{
          background: 'rgba(155, 89, 182, 0.1)',
          border: '1px solid #9b59b6',
          borderRadius: '8px',
          padding: '0.75rem',
          textAlign: 'center'
        }}>
          <div style={{ color: '#888', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
            TOTAL XP
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#9b59b6' }}>
            {currentXp.toLocaleString()}
          </div>
        </div>
      </div>

      {/* XP Progress Bar */}
      <div style={{
        background: 'rgba(155, 89, 182, 0.1)',
        border: '1px solid #9b59b6',
        borderRadius: '8px',
        padding: '0.75rem'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.5rem'
        }}>
          <span style={{ color: '#888', fontSize: '0.8rem' }}>
            {isMaxLevel ? 'Maximum Level Reached' : `XP to Level ${level + 1}`}
          </span>
          <span style={{ color: '#9b59b6', fontWeight: 'bold', fontSize: '0.9rem' }}>
            {isMaxLevel ? 'MAX' : `${(nextLevelXp - currentXp).toLocaleString()} XP needed`}
          </span>
        </div>
        <div style={{
          height: '8px',
          background: 'rgba(255, 255, 255, 0.1)',
          borderRadius: '4px',
          overflow: 'hidden'
        }}>
          <div style={{
            height: '100%',
            width: `${Math.min(100, Math.max(0, xpProgress))}%`,
            background: isMaxLevel
              ? 'linear-gradient(90deg, #f1c40f, #e67e22)'
              : 'linear-gradient(90deg, #9b59b6, #8e44ad)',
            transition: 'width 0.3s'
          }} />
        </div>
        {!isMaxLevel && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '0.25rem',
            fontSize: '0.7rem',
            color: '#666'
          }}>
            <span>{currentLevelXp.toLocaleString()} XP</span>
            <span>{nextLevelXp.toLocaleString()} XP</span>
          </div>
        )}
      </div>
    </div>
  )
}

function NpcStats({ companion }) {
  const originalStats = companion.original_stats_snapshot
    ? JSON.parse(companion.original_stats_snapshot)
    : null

  return (
    <div style={{
      background: 'rgba(241, 196, 15, 0.1)',
      border: '1px solid #f1c40f',
      borderRadius: '8px',
      padding: '1rem',
      marginBottom: '1rem'
    }}>
      <h3 style={{ color: '#f1c40f', marginBottom: '0.75rem', fontSize: '1rem' }}>
        NPC Stats
      </h3>
      {originalStats ? (
        <div style={{ display: 'flex', gap: '1.5rem', color: '#ddd' }}>
          {originalStats.cr && (
            <div>
              <span style={{ color: '#888' }}>CR:</span> {originalStats.cr}
            </div>
          )}
          {originalStats.ac && (
            <div>
              <span style={{ color: '#888' }}>AC:</span> {originalStats.ac}
            </div>
          )}
          {originalStats.hp && (
            <div>
              <span style={{ color: '#888' }}>HP:</span> {originalStats.hp}
            </div>
          )}
          {originalStats.speed && (
            <div>
              <span style={{ color: '#888' }}>Speed:</span> {originalStats.speed}
            </div>
          )}
        </div>
      ) : (
        <p style={{ color: '#888', margin: 0 }}>
          No stat block available
        </p>
      )}
    </div>
  )
}

export default CompanionSheet

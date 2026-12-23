import React from 'react';

const formatGold = (gold) => {
  if (!gold) return '0';
  const parts = [];
  if (gold.gp) parts.push(`${gold.gp} gp`);
  if (gold.sp) parts.push(`${gold.sp} sp`);
  if (gold.cp) parts.push(`${gold.cp} cp`);
  return parts.join(', ') || '0';
};

function SessionRewards({
  sessionSummary,
  sessionRewards,
  hpChange,
  inventoryChanges,
  inventoryApplied,
  preInventorySnapshot,
  extractedNpcs,
  sessionAchievements = [],
  onClaimRewards,
  onApplyInventory,
  onUndoInventory,
  isLoading,
  character,
  messages,
  error
}) {
  return (
      <div className="dm-session-container tone-play">
        <div className="dm-session-header">
          <h2>Adventure Complete!</h2>
        </div>

        <div className="dm-messages" style={{ flex: 'none', maxHeight: '200px' }}>
          {messages.slice(-3).map((msg, idx) => (
            <div key={idx} className={`dm-message ${msg.type}`}>
              {msg.type === 'action' && <span className="action-label">{character.name}:</span>}
              {msg.type === 'summary' && <span className="summary-label">Adventure Summary:</span>}
              <p>{msg.content}</p>
            </div>
          ))}
        </div>

        <div className="rewards-container">
          <h3>Session Rewards</h3>

          <div className="rewards-grid">
            <div className="reward-item">
              <span className="reward-label">Experience</span>
              <span className="reward-value xp">+{sessionRewards?.xp || 0} XP</span>
            </div>

            <div className="reward-item">
              <span className="reward-label">Gold</span>
              <span className="reward-value gold">{formatGold(sessionRewards?.gold)}</span>
            </div>

            <div className="reward-item">
              <span className="reward-label">Health</span>
              <span className={`reward-value ${hpChange >= 0 ? 'heal' : 'damage'}`}>
                {hpChange >= 0 ? '+' : ''}{hpChange} HP
              </span>
            </div>

            {sessionRewards?.loot && (
              <div className="reward-item loot">
                <span className="reward-label">Loot Found</span>
                <span className="reward-value">{sessionRewards.loot}</span>
              </div>
            )}
          </div>

          {/* XP Breakdown Section */}
          {sessionRewards?.breakdown?.categories && (
            <div className="xp-breakdown" style={{
              marginTop: '1rem',
              padding: '1rem',
              background: 'var(--sel)',
              borderRadius: '8px',
              border: '1px solid var(--line)'
            }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: 'var(--magic)' }}>
                XP Breakdown
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.9rem' }}>
                {sessionRewards.breakdown.categories.combat.xp > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--blood)' }}>Combat</span>
                    <span style={{ color: 'var(--ink)' }}>+{sessionRewards.breakdown.categories.combat.xp} XP</span>
                  </div>
                )}
                {sessionRewards.breakdown.categories.exploration.xp > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--good)' }}>Exploration</span>
                    <span style={{ color: 'var(--ink)' }}>+{sessionRewards.breakdown.categories.exploration.xp} XP</span>
                  </div>
                )}
                {sessionRewards.breakdown.categories.quests.xp > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--gold)' }}>Quests</span>
                    <span style={{ color: 'var(--ink)' }}>+{sessionRewards.breakdown.categories.quests.xp} XP</span>
                  </div>
                )}
                {sessionRewards.breakdown.categories.discovery.xp > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--magic)' }}>Discovery</span>
                    <span style={{ color: 'var(--ink)' }}>+{sessionRewards.breakdown.categories.discovery.xp} XP</span>
                  </div>
                )}
                {sessionRewards.breakdown.categories.social.xp > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--blood)' }}>Social</span>
                    <span style={{ color: 'var(--ink)' }}>+{sessionRewards.breakdown.categories.social.xp} XP</span>
                  </div>
                )}
                {sessionRewards.breakdown.dangerBonus?.xp > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gridColumn: 'span 2', borderTop: '1px solid var(--line)', paddingTop: '0.5rem', marginTop: '0.25rem' }}>
                    <span style={{ color: 'var(--gold)' }}>Danger Bonus</span>
                    <span style={{ color: 'var(--ink)' }}>+{sessionRewards.breakdown.dangerBonus.xp} XP</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Inventory Changes Section */}
          {inventoryChanges && (inventoryChanges.consumed?.length > 0 || inventoryChanges.gained?.length > 0 ||
            (inventoryChanges.goldSpent && (inventoryChanges.goldSpent.gp > 0 || inventoryChanges.goldSpent.sp > 0 || inventoryChanges.goldSpent.cp > 0))) && (
            <div className="inventory-changes" style={{
              marginTop: '1rem',
              padding: '1rem',
              background: 'var(--sel)',
              borderRadius: '8px',
              border: '1px solid var(--line)'
            }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: 'var(--magic)' }}>
                📦 Inventory Changes {inventoryApplied && <span style={{ color: 'var(--good)' }}>✓ Auto-applied</span>}
                {!inventoryApplied && !preInventorySnapshot && <span style={{ color: 'var(--gold)' }}> ↩ Undone</span>}
              </h4>

              {inventoryChanges.consumed?.length > 0 && (
                <div style={{ marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--blood)' }}>Used: </span>
                  <span style={{ color: 'var(--ink)' }}>{inventoryChanges.consumed.join(', ')}</span>
                </div>
              )}

              {inventoryChanges.goldSpent && (inventoryChanges.goldSpent.gp > 0 || inventoryChanges.goldSpent.sp > 0 || inventoryChanges.goldSpent.cp > 0) && (
                <div style={{ marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--gold)' }}>Spent: </span>
                  <span style={{ color: 'var(--ink)' }}>
                    {[
                      inventoryChanges.goldSpent.gp > 0 && `${inventoryChanges.goldSpent.gp} gp`,
                      inventoryChanges.goldSpent.sp > 0 && `${inventoryChanges.goldSpent.sp} sp`,
                      inventoryChanges.goldSpent.cp > 0 && `${inventoryChanges.goldSpent.cp} cp`
                    ].filter(Boolean).join(', ')}
                  </span>
                </div>
              )}

              {inventoryChanges.gained?.length > 0 && (
                <div style={{ marginBottom: '0.5rem' }}>
                  <span style={{ color: 'var(--good)' }}>Gained: </span>
                  <span style={{ color: 'var(--ink)' }}>{inventoryChanges.gained.join(', ')}</span>
                </div>
              )}

              {inventoryApplied ? (
                <button
                  onClick={onUndoInventory}
                  style={{
                    marginTop: '0.5rem',
                    padding: '0.5rem 1rem',
                    background: 'var(--sel)',
                    border: '1px solid var(--line)',
                    borderRadius: '4px',
                    color: 'var(--blood)',
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}
                >
                  Undo Changes
                </button>
              ) : !preInventorySnapshot ? (
                <button
                  onClick={onApplyInventory}
                  style={{
                    marginTop: '0.5rem',
                    padding: '0.5rem 1rem',
                    background: 'var(--ink)',
                    border: 'none',
                    borderRadius: '4px',
                    color: 'var(--bg)',
                    cursor: 'pointer',
                    fontSize: '0.9rem'
                  }}
                >
                  Apply Changes
                </button>
              ) : null}
            </div>
          )}

          {/* Companion XP Note */}
          {sessionRewards?.xp > 0 && (
            <div style={{
              marginTop: '1rem',
              padding: '0.75rem 1rem',
              background: 'var(--sel)',
              borderRadius: '8px',
              border: '1px solid var(--line)',
              fontSize: '0.9rem'
            }}>
              <span style={{ color: 'var(--magic)' }}>👥 Party XP:</span>
              <span style={{ color: 'var(--ink)', marginLeft: '0.5rem' }}>
                All class-based companions will also receive +{sessionRewards.xp} XP
              </span>
            </div>
          )}

          {/* NPCs Discovered Section */}
          {extractedNpcs && extractedNpcs.length > 0 && (
            <div style={{
              marginTop: '1rem',
              padding: '1rem',
              background: 'var(--sel)',
              borderRadius: '8px',
              border: '1px solid var(--line)'
            }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: 'var(--gold)' }}>
                👤 NPCs Added to Database
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {extractedNpcs.map((npc, idx) => (
                  <div key={idx} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.9rem'
                  }}>
                    <span style={{ color: 'var(--gold)', fontWeight: 'bold' }}>{npc.name}</span>
                    {npc.race && <span style={{ color: 'var(--muted)' }}>({npc.race})</span>}
                    {npc.occupation && <span style={{ color: 'var(--muted)' }}>- {npc.occupation}</span>}
                  </div>
                ))}
              </div>
              <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.8rem', color: 'var(--muted)' }}>
                These NPCs are now available on the NPCs page where you can view and edit their details.
              </p>
            </div>
          )}

          {/* Achievements Earned Section */}
          {sessionAchievements.length > 0 && (
            <div style={{
              marginTop: '1rem',
              padding: '1rem',
              background: 'var(--sel)',
              borderRadius: '8px',
              border: '1px solid var(--line)'
            }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: 'var(--gold)' }}>
                Achievements Unlocked!
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {sessionAchievements.map((ach, idx) => (
                  <div key={idx} style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                    padding: '0.5rem',
                    background: 'var(--sel)',
                    borderRadius: '6px'
                  }}>
                    <span style={{ fontSize: '1.5rem', lineHeight: '1' }}>{ach.icon || '🏆'}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 'bold', color: 'var(--gold)' }}>{ach.title}</div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginTop: '0.15rem' }}>{ach.description}</div>
                      {ach.rewards && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ink)', marginTop: '0.35rem' }}>
                          {[
                            ach.rewards.xp && `+${ach.rewards.xp} XP`,
                            ach.rewards.gold && `+${ach.rewards.gold} gp`,
                            ...(ach.rewards.items || [])
                          ].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && <div className="dm-error">{error}</div>}

          <button
            className="claim-rewards-btn"
            onClick={onClaimRewards}
            disabled={isLoading}
          >
            {isLoading ? 'Claiming...' : 'Claim Rewards'}
          </button>
        </div>
      </div>
  );
}

export default SessionRewards;

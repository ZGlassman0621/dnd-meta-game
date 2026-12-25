import { useState } from 'react';
import { normalizeGender } from '../data/genders.js';

function CompanionsPanel({ companions, awayCompanions = [], onClose, onSendActivity, onRecallCompanion }) {
  const [selectedCompanionIdx, setSelectedCompanionIdx] = useState(0);
  const [showSendForm, setShowSendForm] = useState(false);
  const [sendFormData, setSendFormData] = useState({
    activity_type: 'training',
    description: '',
    location: '',
    duration_days: 3
  });

  return (
          <div className="side-panel">
            {/* Panel Header */}
            <div style={{
              padding: '1rem',
              borderBottom: '1px solid var(--line)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, color: 'var(--magic)' }}>
                Party Companions
              </h3>
            </div>

            {/* Companion Selector Tabs */}
            <div style={{
              display: 'flex',
              overflowX: 'auto',
              borderBottom: '1px solid var(--line)',
              padding: '0.5rem',
              gap: '0.5rem'
            }}>
              {companions.map((comp, idx) => (
                <button
                  key={comp.id}
                  onClick={() => setSelectedCompanionIdx(idx)}
                  style={{
                    padding: '0.5rem 0.75rem',
                    background: selectedCompanionIdx === idx ? 'var(--sel)' : 'transparent',
                    border: selectedCompanionIdx === idx ? '1px solid var(--magic)' : '1px solid var(--line)',
                    borderRadius: '4px',
                    color: selectedCompanionIdx === idx ? 'var(--magic)' : 'var(--muted)',
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {comp.name?.split(' ')[0] || comp.nickname}
                </button>
              ))}
            </div>

            {/* Selected Companion Content */}
            <div style={{
              flex: 1,
              overflowY: 'auto',
              padding: '1rem'
            }}>
              {(() => {
                const companion = companions[selectedCompanionIdx];
                if (!companion) return null;

                const isClassBased = companion.progression_type === 'class_based';

                // Parse ability scores
                let abilityScores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
                try {
                  const rawScores = companion.companion_ability_scores || companion.npc_ability_scores;
                  const parsed = typeof rawScores === 'string' ? JSON.parse(rawScores || '{}') : (rawScores || {});
                  abilityScores = { ...abilityScores, ...parsed };
                } catch (e) {}

                return (
                  <>
                    {/* Companion Header */}
                    <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      {companion.avatar && (
                        <img
                          src={companion.avatar}
                          alt={companion.name}
                          style={{
                            width: '60px',
                            height: '60px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: '2px solid var(--magic)'
                          }}
                        />
                      )}
                      <div>
                        <h4 style={{ margin: 0, color: 'var(--magic)' }}>
                          {companion.nickname && companion.name
                            ? `${companion.name.split(' ')[0]} "${companion.nickname}"`
                            : companion.name || companion.nickname}
                        </h4>
                        <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
                          {companion.race} {companion.gender && `(${normalizeGender(companion.gender)})`}
                        </div>
                        {isClassBased ? (
                          <div style={{ color: 'var(--magic)', fontWeight: 'bold', fontSize: '0.9rem' }}>
                            Level {companion.companion_level} {companion.companion_class}
                            {companion.companion_subclass && ` (${companion.companion_subclass})`}
                          </div>
                        ) : (
                          <div style={{ color: 'var(--gold)', fontSize: '0.85rem' }}>
                            {companion.occupation || 'Companion'} {companion.cr && `(CR ${companion.cr})`}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* HP Bar */}
                    {isClassBased && (
                      <div style={{
                        marginBottom: '1rem',
                        padding: '0.75rem',
                        background: 'var(--sel)',
                        border: '1px solid var(--line)',
                        borderRadius: '6px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                          <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>Hit Points</span>
                          <span style={{
                            fontWeight: 'bold',
                            color: companion.companion_current_hp < companion.companion_max_hp * 0.5 ? 'var(--blood)' : 'var(--good)'
                          }}>
                            {companion.companion_current_hp}/{companion.companion_max_hp}
                          </span>
                        </div>
                        <div style={{ height: '6px', background: 'var(--panel)', borderRadius: '3px' }}>
                          <div style={{
                            height: '100%',
                            width: `${Math.min(100, (companion.companion_current_hp / companion.companion_max_hp) * 100)}%`,
                            background: companion.companion_current_hp < companion.companion_max_hp * 0.5
                              ? 'var(--blood)'
                              : 'var(--good)',
                            borderRadius: '3px',
                            transition: 'width 0.3s'
                          }} />
                        </div>
                      </div>
                    )}

                    {/* Ability Scores */}
                    <div style={{ marginBottom: '1rem' }}>
                      <h5 style={{ color: 'var(--gold)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                        Ability Scores
                      </h5>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.25rem' }}>
                        {[
                          { abbr: 'STR', key: 'str' },
                          { abbr: 'DEX', key: 'dex' },
                          { abbr: 'CON', key: 'con' },
                          { abbr: 'INT', key: 'int' },
                          { abbr: 'WIS', key: 'wis' },
                          { abbr: 'CHA', key: 'cha' }
                        ].map(stat => {
                          const score = abilityScores[stat.key] || 10;
                          const modifier = Math.floor((score - 10) / 2);
                          return (
                            <div key={stat.abbr} style={{
                              padding: '0.35rem',
                              background: 'var(--sel)',
                              borderRadius: '4px',
                              textAlign: 'center'
                            }}>
                              <div style={{ fontWeight: 'bold', fontSize: '0.7rem', color: 'var(--gold)' }}>{stat.abbr}</div>
                              <div style={{ fontSize: '0.9rem' }}>{score}</div>
                              <div style={{ fontSize: '0.7rem', color: modifier >= 0 ? 'var(--good)' : 'var(--blood)' }}>
                                {modifier >= 0 ? '+' : ''}{modifier}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Personality */}
                    {(companion.personality_trait_1 || companion.personality_trait_2) && (
                      <div style={{ marginBottom: '1rem' }}>
                        <h5 style={{ color: 'var(--blood)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          Personality
                        </h5>
                        <div style={{ fontSize: '0.85rem', color: 'var(--ink)' }}>
                          {companion.personality_trait_1 && <p style={{ margin: '0 0 0.5rem 0' }}>{companion.personality_trait_1}</p>}
                          {companion.personality_trait_2 && <p style={{ margin: 0 }}>{companion.personality_trait_2}</p>}
                        </div>
                      </div>
                    )}

                    {/* Motivation */}
                    {companion.motivation && (
                      <div style={{ marginBottom: '1rem' }}>
                        <h5 style={{ color: 'var(--good)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          Motivation
                        </h5>
                        <div style={{ fontSize: '0.85rem', color: 'var(--ink)' }}>
                          {companion.motivation}
                        </div>
                      </div>
                    )}

                    {/* Combat Stats for NPC companions */}
                    {!isClassBased && (companion.ac || companion.hp) && (
                      <div style={{ marginBottom: '1rem' }}>
                        <h5 style={{ color: 'var(--blood)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          Combat
                        </h5>
                        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.9rem' }}>
                          {companion.ac && (
                            <div>
                              <span style={{ color: 'var(--muted)' }}>AC: </span>
                              <span style={{ fontWeight: 'bold', color: 'var(--magic)' }}>{companion.ac}</span>
                            </div>
                          )}
                          {companion.hp && (
                            <div>
                              <span style={{ color: 'var(--muted)' }}>HP: </span>
                              <span style={{ fontWeight: 'bold', color: 'var(--good)' }}>{companion.hp}</span>
                            </div>
                          )}
                          {companion.speed && (
                            <div>
                              <span style={{ color: 'var(--muted)' }}>Speed: </span>
                              <span>{companion.speed}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Voice/Mannerism */}
                    {(companion.voice || companion.mannerism) && (
                      <div style={{ marginBottom: '1rem' }}>
                        <h5 style={{ color: 'var(--magic)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          Roleplay Notes
                        </h5>
                        <div style={{ fontSize: '0.85rem', color: 'var(--ink)' }}>
                          {companion.voice && <p style={{ margin: '0 0 0.25rem 0' }}><strong>Voice:</strong> {companion.voice}</p>}
                          {companion.mannerism && <p style={{ margin: 0 }}><strong>Mannerism:</strong> {companion.mannerism}</p>}
                        </div>
                      </div>
                    )}

                    {/* Send on Mission */}
                    {onSendActivity && (
                      <div style={{ marginTop: '1rem', borderTop: '1px solid var(--line)', paddingTop: '1rem' }}>
                        {!showSendForm ? (
                          <button
                            onClick={() => setShowSendForm(true)}
                            style={{
                              width: '100%',
                              padding: '0.6rem',
                              background: 'var(--sel)',
                              border: '1px solid var(--line)',
                              borderRadius: '6px',
                              color: 'var(--magic)',
                              cursor: 'pointer',
                              fontSize: '0.85rem'
                            }}
                          >
                            Send on Mission
                          </button>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            <select
                              value={sendFormData.activity_type}
                              onChange={e => setSendFormData(prev => ({ ...prev, activity_type: e.target.value }))}
                              style={{
                                padding: '0.4rem', background: 'var(--panel)',
                                border: '1px solid var(--line)', borderRadius: '4px',
                                color: 'var(--ink)', fontSize: '0.85rem'
                              }}
                            >
                              <option value="training">Training</option>
                              <option value="scouting">Scouting</option>
                              <option value="personal_quest">Personal Quest</option>
                              <option value="guarding">Guarding</option>
                              <option value="researching">Researching</option>
                              <option value="shopping">Shopping</option>
                              <option value="socializing">Socializing</option>
                              <option value="resting">Resting</option>
                            </select>
                            <input
                              placeholder="Location (optional)"
                              value={sendFormData.location}
                              onChange={e => setSendFormData(prev => ({ ...prev, location: e.target.value }))}
                              style={{
                                padding: '0.4rem', background: 'var(--panel)',
                                border: '1px solid var(--line)', borderRadius: '4px',
                                color: 'var(--ink)', fontSize: '0.85rem'
                              }}
                            />
                            <input
                              placeholder="Description (optional)"
                              value={sendFormData.description}
                              onChange={e => setSendFormData(prev => ({ ...prev, description: e.target.value }))}
                              style={{
                                padding: '0.4rem', background: 'var(--panel)',
                                border: '1px solid var(--line)', borderRadius: '4px',
                                color: 'var(--ink)', fontSize: '0.85rem'
                              }}
                            />
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <label style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>Days:</label>
                              <input
                                type="number" min="1" max="30"
                                value={sendFormData.duration_days}
                                onChange={e => setSendFormData(prev => ({ ...prev, duration_days: parseInt(e.target.value) || 3 }))}
                                style={{
                                  width: '60px', padding: '0.4rem', background: 'var(--panel)',
                                  border: '1px solid var(--line)', borderRadius: '4px',
                                  color: 'var(--ink)', fontSize: '0.85rem'
                                }}
                              />
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <button
                                onClick={() => {
                                  onSendActivity(companion.id, sendFormData);
                                  setShowSendForm(false);
                                  setSendFormData({ activity_type: 'training', description: '', location: '', duration_days: 3 });
                                }}
                                style={{
                                  flex: 1, padding: '0.5rem', background: 'var(--sel)',
                                  border: '1px solid var(--line)', borderRadius: '4px',
                                  color: 'var(--good)', cursor: 'pointer', fontSize: '0.85rem'
                                }}
                              >
                                Send
                              </button>
                              <button
                                onClick={() => setShowSendForm(false)}
                                style={{
                                  flex: 1, padding: '0.5rem', background: 'var(--panel)',
                                  border: '1px solid var(--line)', borderRadius: '4px',
                                  color: 'var(--muted)', cursor: 'pointer', fontSize: '0.85rem'
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Everybody who is not with the party: sent off, or staying behind */}
            {awayCompanions.length > 0 && (
              <div style={{
                borderTop: '1px solid var(--line)',
                padding: '0.75rem 1rem',
                background: 'var(--sel)'
              }}>
                <h5 style={{ margin: '0 0 0.5rem 0', color: 'var(--gold)', fontSize: '0.85rem' }}>
                  Not with you ({awayCompanions.length})
                </h5>
                {awayCompanions.map(ac => (
                  <div key={ac.companion_id} style={{
                    padding: '0.5rem',
                    marginBottom: '0.5rem',
                    background: 'var(--sel)',
                    border: '1px solid var(--line)',
                    borderRadius: '6px',
                    fontSize: '0.85rem'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: 'var(--gold)' }}>{ac.name}</strong>
                      {onRecallCompanion && ac.status === 'away' && ac.activity_id && (
                        <button
                          onClick={() => onRecallCompanion(ac.activity_id)}
                          style={{
                            padding: '0.2rem 0.5rem', background: 'var(--sel)',
                            border: '1px solid var(--line)', borderRadius: '4px',
                            color: 'var(--blood)', cursor: 'pointer', fontSize: '0.75rem'
                          }}
                        >
                          Recall
                        </button>
                      )}
                    </div>
                    <div style={{ color: 'var(--ink)', marginTop: '0.25rem' }}>
                      {ac.activity_type?.replace('_', ' ')}{ac.location ? ` at ${ac.location}` : ''}
                    </div>
                    {ac.expected_duration_days && (
                      <div style={{ color: 'var(--muted)', fontSize: '0.8rem', marginTop: '0.15rem' }}>
                        ~{ac.expected_duration_days} day mission
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Panel Footer */}
            <div style={{
              padding: '0.75rem 1rem',
              borderTop: '1px solid var(--line)',
              background: 'var(--panel)',
              fontSize: '0.8rem',
              color: 'var(--muted)'
            }}>
              {companions.length} companion{companions.length !== 1 ? 's' : ''} in party
              {awayCompanions.length > 0 && ` · ${awayCompanions.length} not here`}
            </div>
          </div>
  );
}

export default CompanionsPanel;

import {
  STARTING_LOCATIONS,
  ERAS,
  ARRIVAL_HOOKS,
  CAMPAIGN_LENGTHS
} from '../data/forgottenRealms';
import StorytellingCost from './StorytellingCost.jsx';

// Presentation lives in `../styles/session-setup.css`, scoped under
// `.session-setup`. The ~40 inline style objects that used to sit in this
// markup were the dark-shell palette hardcoded per element. See that file for
// why the root class changed away from `.dm-session-container` (it is shared
// live with four still-dark screens) and why `body` is still dark.

const titleCase = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

export default function SessionSetup({
  character,
  onBack,
  // Local AI status (GET /api/dm-session/llm-status)
  llmStatus,
  onCheckStatus,
  // Campaign context
  campaignContext,
  continueCampaign,
  onContinueCampaignChange,
  // Session history
  sessionHistory,
  onShowHistory,
  // Setup state
  startingLocation,
  onStartingLocationChange,
  era,
  onEraChange,
  arrivalHook,
  onArrivalHookChange,
  customArrivalHook,
  onCustomArrivalHookChange,
  customConcepts,
  onCustomConceptsChange,
  campaignLength,
  onCampaignLengthChange,
  availableNpcs,
  selectedNpcIds,
  onSelectedNpcIdsChange,
  // Actions
  onStartSession,
  onOpenCampaignNotes,
  onOpenCampaigns,
  // Loading/error
  isLoading,
  error
}) {
  // campaign-start-flow: a NEW campaign with neither a written plan nor a
  // built chapter (its setup was cut short) is not played improvised; the
  // player is sent to prepare it. A campaign that already has sessions on
  // that footing (older, improvised play) can still continue.
  const unprepared = campaignContext?.campaignPlan?.buildState === 'none'
    && !campaignContext?.hasPreviousSessions;
  // No model or provider name is shown to the player (kimi-integration:
  // the creator immersion rule applies game-wide).
  return (
    <div className="session-setup">
      <div className="page-head">
        <div className="tools">
          <button className="btn sm" onClick={onBack}>&larr; Back</button>
          {sessionHistory.length > 0 && (
            <button className="btn sm" onClick={onShowHistory}>
              Past Adventures ({sessionHistory.length})
            </button>
          )}
        </div>
        <h2>Dungeon Master</h2>
      </div>

      <div className="party">
        <div className="who">
          <div className="name">{character.nickname || character.name}</div>
          <div className="build">
            Level {character.level} {titleCase(character.race)} {titleCase(character.class)}
          </div>
          <div className="hp">
            HP<span className="v">{character.current_hp}/{character.max_hp}</span>
          </div>
        </div>
      </div>

      {llmStatus === null ? (
        <p className="waiting">Looking for your Dungeon Master&hellip;</p>
      ) : (
        <div className="setup">
          <div className="provider">
            <span>
              <span className="k">DM</span>
              <span className="v">
                {llmStatus.available ? 'Ready' : 'Cannot be reached'}
              </span>
            </span>
            <div className="seg-group">
              <button
                className="seg glyph"
                onClick={onCheckStatus}
                title="See whether your Dungeon Master is ready"
              >
                ↻
              </button>
            </div>
          </div>
          {!llmStatus.available && llmStatus.error && (
            <div className="model-check bad">
              <span className="msg">{llmStatus.error}</span>
            </div>
          )}
          <StorytellingCost compact />


          {/* Campaign Continuity - Show if there are previous sessions */}
          {campaignContext?.hasPreviousSessions && (
            <div className="callout">
              <h4>Continue Your Story?</h4>
              <p className="sub">Last session: {campaignContext.lastSession.title}</p>

              {campaignContext.lastSession.summary && (
                <p className="quote">&ldquo;{campaignContext.lastSession.summary}&rdquo;</p>
              )}

              <div className="choice">
                <button
                  type="button"
                  className={`opt${continueCampaign ? ' on' : ''}`}
                  onClick={() => onContinueCampaignChange(true)}
                >
                  <span className="n">Continue Campaign</span>
                  <span className="d">Keep settings; your story is remembered</span>
                </button>
                <button
                  type="button"
                  className={`opt${!continueCampaign ? ' on' : ''}`}
                  onClick={() => onContinueCampaignChange(false)}
                >
                  <span className="n">New Adventure</span>
                  <span className="d">Fresh start, new settings</span>
                </button>
              </div>

              <button type="button" className="btn wide" onClick={onOpenCampaignNotes}>
                View / Edit Campaign Memory
              </button>
            </div>
          )}

          {/* Campaign Notes button for new characters without previous sessions */}
          {!campaignContext?.hasPreviousSessions && (
            <button type="button" className="btn wide" onClick={onOpenCampaignNotes}>
              Add Campaign Notes (Optional)
            </button>
          )}

          {/* Campaign Summary - shown when continuing an existing campaign (without campaign plan) */}
          {continueCampaign && campaignContext?.hasPreviousSessions && !campaignContext?.campaignPlan && (
            <div className="summary">
              <div className="head">Campaign Settings</div>

              {/* Starting Location */}
              <div className="row">
                <span className="k">Location</span>
                {startingLocation ? (
                  <span className="v">{STARTING_LOCATIONS.find(loc => loc.id === startingLocation)?.name}</span>
                ) : (
                  <select
                    className="select"
                    value={startingLocation}
                    onChange={(e) => onStartingLocationChange(e.target.value)}
                  >
                    <option value="">Choose a location...</option>
                    <optgroup label="Major Cities">
                      {STARTING_LOCATIONS.filter(loc => loc.type === 'city').map(loc => (
                        <option key={loc.id} value={loc.id}>{loc.name} ({loc.region})</option>
                      ))}
                    </optgroup>
                    <optgroup label="Regions & Wilderness">
                      {STARTING_LOCATIONS.filter(loc => loc.type === 'region').map(loc => (
                        <option key={loc.id} value={loc.id}>{loc.name}</option>
                      ))}
                    </optgroup>
                  </select>
                )}
              </div>

              {/* Era/Year */}
              <div className="row">
                <span className="k">Era</span>
                {era ? (
                  <span className="v">{ERAS.find(e => e.id === era)?.name}</span>
                ) : (
                  <select
                    className="select"
                    value={era}
                    onChange={(e) => onEraChange(e.target.value)}
                  >
                    <option value="">Choose an era...</option>
                    {ERAS.map(e => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* Arrival Hook */}
              <div className="row">
                <span className="k">What Brought You Here</span>
                {arrivalHook && !(arrivalHook === 'custom' && !customArrivalHook.trim()) ? (
                  <span className="v">
                    {arrivalHook === 'custom' ? customArrivalHook : ARRIVAL_HOOKS.find(h => h.id === arrivalHook)?.name}
                  </span>
                ) : (
                  <>
                    <select
                      className="select"
                      value={arrivalHook}
                      onChange={(e) => onArrivalHookChange(e.target.value)}
                    >
                      <option value="">Choose your backstory hook...</option>
                      {ARRIVAL_HOOKS.map(hook => (
                        <option key={hook.id} value={hook.id}>{hook.name}</option>
                      ))}
                    </select>
                    {arrivalHook === 'custom' && (
                      <textarea
                        className="textarea spaced"
                        value={customArrivalHook}
                        onChange={(e) => onCustomArrivalHookChange(e.target.value)}
                        placeholder="What originally brought your character to this region?"
                        rows={2}
                      />
                    )}
                  </>
                )}
              </div>

              {/* Campaign Length */}
              <div className="row">
                <span className="k">Campaign Length</span>
                <span className="v">
                  {CAMPAIGN_LENGTHS.find(l => l.id === campaignLength)?.name || 'Ongoing Saga'}
                </span>
              </div>

              {/* Narrative Vision */}
              {customConcepts && (
                <div className="row">
                  <span className="k">Narrative Vision</span>
                  <span className="v quoted">&ldquo;{customConcepts}&rdquo;</span>
                </div>
              )}

              {/* Selected NPCs */}
              {selectedNpcIds.length > 0 && (
                <div className="row">
                  <span className="k">Custom NPCs</span>
                  <span className="v">
                    {availableNpcs.filter(npc => selectedNpcIds.includes(npc.id)).map(npc => npc.name).join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Campaign Plan Quick Start - when a campaign plan exists, skip full config */}
          {campaignContext?.campaignPlan && (
            <div className="callout">
              <h4>{{
                ready: campaignContext.campaignPlan.buildKind === 'rows' ? 'Campaign Ready' : 'Campaign Plan Loaded',
                failed: 'This Adventure Could Not Be Prepared',
                building: 'Your Adventure Is Being Prepared',
              }[campaignContext.campaignPlan.buildState] || (unprepared ? 'Your Adventure Is Not Prepared Yet' : 'Improvised Campaign')}</h4>
              <p className="sub">
                {campaignContext.campaignPlan.questTitle || campaignContext.campaignPlan.campaignName}
              </p>
              {campaignContext.campaignPlan.themes?.length > 0 && (
                <div className="chips">
                  {campaignContext.campaignPlan.themes.map((theme, i) => (
                    <span key={i} className="chip">{theme}</span>
                  ))}
                </div>
              )}
              <p className="foot">
                {{
                  ready: 'The story will be played from your campaign.',
                  failed: 'Open Campaigns, choose this campaign, and press Prepare this adventure.',
                  building: 'Begin Adventure opens when it is ready. This can take a few minutes.',
                }[campaignContext.campaignPlan.buildState] || (unprepared
                  ? 'Open Campaigns, choose this campaign, and press Prepare this adventure.'
                  : 'This campaign has no written plan; the DM will improvise.')}
              </p>
              {onOpenCampaigns && (unprepared || campaignContext.campaignPlan.buildState === 'failed') && (
                <button type="button" className="btn wide" onClick={onOpenCampaigns}>
                  Go to Campaigns
                </button>
              )}
            </div>
          )}

          {/* Old single-session "Play a Prelude?" origin-story card was
              removed in v1.0.44. Preludes are now the prelude-forward
              character creator — start one from Characters → ✦ Start with
              a Prelude, not from inside an existing character's sessions. */}


          {/* Hidden when continuing an existing campaign or when a campaign plan exists. */}
          {!(continueCampaign && campaignContext?.hasPreviousSessions) && !campaignContext?.campaignPlan && (
          <>
            <div className="field">
              <label className="label">Where Are You Starting?</label>
              <select
                className="select"
                value={startingLocation}
                onChange={(e) => onStartingLocationChange(e.target.value)}
                required
              >
                <option value="">Choose a location...</option>
                <optgroup label="Major Cities">
                  {STARTING_LOCATIONS.filter(loc => loc.type === 'city').map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name} ({loc.region})</option>
                  ))}
                </optgroup>
                <optgroup label="Regions & Wilderness">
                  {STARTING_LOCATIONS.filter(loc => loc.type === 'region').map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </optgroup>
              </select>
              {startingLocation && (
                <p className="help">
                  {STARTING_LOCATIONS.find(loc => loc.id === startingLocation)?.description}
                </p>
              )}
            </div>

            <div className="field">
              <label className="label">What Year Is It?</label>
              <select
                className="select"
                value={era}
                onChange={(e) => onEraChange(e.target.value)}
                required
              >
                <option value="">Choose an era...</option>
                {ERAS.map(e => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
              {era && (
                <p className="help">
                  {ERAS.find(e => e.id === era)?.description}
                </p>
              )}
            </div>

            <div className="field">
              <label className="label">What Brought You Here?</label>
              <p className="help lead">
                Your character's backstory reason for being in this region
              </p>
              <select
                className="select"
                value={arrivalHook}
                onChange={(e) => onArrivalHookChange(e.target.value)}
                required
              >
                <option value="">Choose your backstory hook...</option>
                {ARRIVAL_HOOKS.map(hook => (
                  <option key={hook.id} value={hook.id}>{hook.name}</option>
                ))}
              </select>
              {arrivalHook && arrivalHook !== 'custom' && (
                <p className="help">
                  {ARRIVAL_HOOKS.find(h => h.id === arrivalHook)?.description}
                </p>
              )}
              {arrivalHook === 'custom' && (
                <textarea
                  className="textarea spaced"
                  value={customArrivalHook}
                  onChange={(e) => onCustomArrivalHookChange(e.target.value)}
                  placeholder="What originally brought your character to this region? (e.g., fleeing past troubles, following a rumor, returning home after years away...)"
                  rows={3}
                  required
                />
              )}
            </div>

            <div className="field">
              <label className="label">Campaign Length</label>
              <div className="options">
                {CAMPAIGN_LENGTHS.map(length => (
                  <label key={length.id} className={`option${campaignLength === length.id ? ' on' : ''}`}>
                    <input
                      type="radio"
                      name="campaignLength"
                      value={length.id}
                      checked={campaignLength === length.id}
                      onChange={(e) => onCampaignLengthChange(e.target.value)}
                    />
                    <span className="text">
                      <span className="n">{length.name}</span>
                      <span className="d">{length.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label">Narrative Vision (Optional)</label>
              <textarea
                className="textarea"
                value={customConcepts}
                onChange={(e) => onCustomConceptsChange(e.target.value)}
                placeholder="What themes do you want this campaign to explore? (e.g., found family, redemption, romance, betrayal, building a legacy, healing from trauma...)"
                rows={3}
              />
              <p className="help">Situations and people that carry these themes will appear over time</p>
            </div>

          {availableNpcs.length > 0 && !campaignContext?.campaignPlan && (
            <div className="field">
              <label className="label">Include Custom NPCs (Optional)</label>
              <p className="help lead">
                Select NPCs from your collection to include in this adventure
              </p>
              <div className="npcs">
                {availableNpcs.map(npc => (
                  <label
                    key={npc.id}
                    className={`option${selectedNpcIds.includes(npc.id) ? ' on' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedNpcIds.includes(npc.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          onSelectedNpcIdsChange([...selectedNpcIds, npc.id]);
                        } else {
                          onSelectedNpcIdsChange(selectedNpcIds.filter(id => id !== npc.id));
                        }
                      }}
                    />
                    <span className="text">
                      <span className="n">{npc.name}</span>
                      <span className="d">
                        {npc.race} {npc.occupation ? `• ${npc.occupation}` : ''}
                        {npc.campaign_availability === 'companion' && ' • Companion'}
                        {npc.campaign_availability === 'mention_only' && ' • Mention only'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
          </>
          )}

          <div className="begin">
            {error && <div className="alert">{error}</div>}
            {character.is_dead ? (
              <div className="alert">{character.name} has died. Their story ends here.</div>
            ) : null}

            <button
              className="btn primary lg wide"
              onClick={onStartSession}
              disabled={isLoading || !!character.is_dead || unprepared || ['failed', 'building'].includes(campaignContext?.campaignPlan?.buildState) || (!continueCampaign && !campaignContext?.campaignPlan && (!startingLocation || !era || !arrivalHook || (arrivalHook === 'custom' && !customArrivalHook.trim())))}
            >
              {isLoading ? 'Starting Adventure...' : 'Begin Adventure'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

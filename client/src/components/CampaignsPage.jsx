import { useState, useEffect, useRef } from 'react';

// Presentation lives in `../styles/campaigns.css`, scoped under
// `.campaigns-page`. The ~90-line inline `styles` object that used to sit
// here was the dark-shell palette hardcoded per-element; see that file for
// why the classes stay scoped and why `body` is still dark.

const toneOptions = ['heroic fantasy', 'dark fantasy', 'comedic', 'mysterious', 'epic', 'gritty', 'whimsical', 'survival'];

// campaign-start-flow: the browser no longer runs a backstory step. The
// written-plan path parses the backstory itself, on the server, and a
// failed parse is logged there and never shown (campaignPlanService.js).
const PIPELINE_STEPS = [
  { key: 'creating', label: 'Creating campaign' },
  { key: 'assigning', label: 'Bringing your character in' },
  { key: 'generating', label: 'Preparing your adventure' },
  { key: 'done', label: 'Your world is ready!' }
];

// The one adventure a campaign is made from: the MVP's (Zach, 2026-11-29 and
// 2026-12-23). The server still knows the others; no screen offers them.
const MVP_OUTLINE = 'brewery';
const MVP_TITLE = 'A Most Potent Brew';

// `autoOpenCreate` — open the New Campaign form on mount instead of the
// campaign list. Used by the post-creation handoff: a character who has just
// been made has no campaign yet, so the list is empty and "+ New" is the only
// meaningful action on the screen. Skipping that click is the whole point.
const CampaignsPage = ({ character, allCharacters, onCharacterUpdated, onNavigateToPlay, autoOpenCreate = false }) => {
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [campaignCharacters, setCampaignCharacters] = useState([]);
  const [campaignStats, setCampaignStats] = useState(null);
  const [filter, setFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [showNewCampaign, setShowNewCampaign] = useState(autoOpenCreate);
  const [selectedCharacterToAssign, setSelectedCharacterToAssign] = useState('');
  const [pipelineStep, setPipelineStep] = useState(null);
  const [pipelineError, setPipelineError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const [newCampaign, setNewCampaign] = useState({
    name: MVP_TITLE,
    description: '',
    setting: 'Forgotten Realms',
    tone: 'heroic fantasy',
    starting_location: '',
    time_ratio: 'normal'
  });

  useEffect(() => {
    loadCampaigns();
  }, []);

  // The last step of setup: build the adventure.
  const buildWorld = async (campaign) => {
    const res = await fetch(`/api/campaign/${campaign.id}/build`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character_id: character.id, outline: MVP_OUTLINE })
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to build the campaign');
    }
  };

  useEffect(() => {
    if (selectedCampaign) {
      loadCampaignCharacters(selectedCampaign.id);
      loadCampaignStats(selectedCampaign.id);
    }
  }, [selectedCampaign]);

  const loadCampaigns = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/campaign');
      const data = await response.json();
      setCampaigns(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading campaigns:', error);
      setCampaigns([]);
    }
    setLoading(false);
  };

  const loadCampaignCharacters = async (campaignId) => {
    try {
      const response = await fetch(`/api/campaign/${campaignId}/characters`);
      const data = await response.json();
      setCampaignCharacters(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error loading campaign characters:', error);
      setCampaignCharacters([]);
    }
  };

  const loadCampaignStats = async (campaignId) => {
    try {
      const response = await fetch(`/api/campaign/${campaignId}/stats`);
      const data = await response.json();
      setCampaignStats(data);
    } catch (error) {
      console.error('Error loading campaign stats:', error);
      setCampaignStats(null);
    }
  };

  const filteredCampaigns = campaigns.filter(campaign => {
    if (filter === 'active') return campaign.status === 'active';
    if (filter === 'archived') return campaign.status === 'archived';
    return true;
  });

  // Setup runs its steps in order and remembers how far it got, so Retry goes on
  // from the step that failed and never makes the campaign twice (audit B10).
  const setupRef = useRef(null);
  const runSetup = async () => {
    const setup = setupRef.current;
    if (!setup) return;
    setPipelineError(null);
    try {
      // Step 1: Create campaign
      if (!setup.campaign) {
        setPipelineStep('creating');
        const createResponse = await fetch('/api/campaign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(setup.details)
        });
        if (!createResponse.ok) throw new Error('Failed to create campaign');
        const campaign = await createResponse.json();
        setup.campaign = campaign;
        setCampaigns(prev => [campaign, ...prev]);
      }

      // Step 2: Assign character
      if (character && !setup.assigned) {
        setPipelineStep('assigning');
        const assignResponse = await fetch(`/api/campaign/${setup.campaign.id}/assign-character`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ character_id: character.id })
        });
        if (!assignResponse.ok) throw new Error('Failed to assign character');
        setup.assigned = true;
      }

      // Step 3: Build the world. (No backstory step here any more: the
      // written-plan path parses on the server; the built-in adventures
      // never read it.) The character list is refreshed once the world is
      // built, so Play does not open on a campaign still being prepared.
      if (character) {
        setPipelineStep('generating');
        await buildWorld(setup.campaign);
        onCharacterUpdated?.();
      }

      setPipelineStep('done');
      setSelectedCampaign(setup.campaign);
    } catch (error) {
      console.error('Pipeline error:', error);
      setPipelineError(error.message);
      onCharacterUpdated?.();
    }
  };

  const handleCreateCampaign = (e) => {
    e.preventDefault();

    setupRef.current = { details: { ...newCampaign } };
    return runSetup();
  };

  // A campaign that has no world yet (its setup was cut short) or whose
  // build failed: prepare it again from its details panel.
  const [preparing, setPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState(null);
  const needsPreparing = (c) => !!c && c.status === 'active'
    && (c.build_state === 'failed' || (!c.build_state && !c.campaign_plan));
  const prepareSelected = async () => {
    if (!selectedCampaign || preparing) return;
    setPreparing(true);
    setPrepareError(null);
    try {
      if (character && character.campaign_id !== selectedCampaign.id) {
        const assign = await fetch(`/api/campaign/${selectedCampaign.id}/assign-character`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ character_id: character.id })
        });
        if (!assign.ok) throw new Error('Failed to assign character');
      }
      await buildWorld(selectedCampaign);
      await loadCampaigns();
      setSelectedCampaign(prev => prev && { ...prev, build_state: 'ready' });
      onCharacterUpdated?.();
    } catch (error) {
      setPrepareError(error.message);
    } finally {
      setPreparing(false);
    }
  };

  const resetPipeline = () => {
    setPipelineStep(null);
    setPipelineError(null);
    setupRef.current = null;
    setShowNewCampaign(false);
    setNewCampaign({
      name: MVP_TITLE,
      description: '',
      setting: 'Forgotten Realms',
      tone: 'heroic fantasy',
      starting_location: '',
      time_ratio: 'normal'
    });
  };

  const handleArchiveCampaign = async () => {
    if (!selectedCampaign) return;
    try {
      const response = await fetch(`/api/campaign/${selectedCampaign.id}/archive`, {
        method: 'POST'
      });
      if (response.ok) {
        const updated = await response.json();
        setCampaigns(campaigns.map(c => c.id === updated.id ? updated : c));
        setSelectedCampaign(updated);
      }
    } catch (error) {
      console.error('Error archiving campaign:', error);
    }
  };

  const handleAssignCharacter = async () => {
    if (!selectedCampaign || !selectedCharacterToAssign) return;
    try {
      const response = await fetch(`/api/campaign/${selectedCampaign.id}/assign-character`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character_id: selectedCharacterToAssign })
      });
      if (response.ok) {
        loadCampaignCharacters(selectedCampaign.id);
        loadCampaignStats(selectedCampaign.id);
        setSelectedCharacterToAssign('');
        onCharacterUpdated?.();
      }
    } catch (error) {
      console.error('Error assigning character:', error);
    }
  };

  const handleRemoveCharacter = async (characterId) => {
    try {
      const response = await fetch(`/api/character/${characterId}/campaign`, {
        method: 'DELETE'
      });
      if (response.ok) {
        loadCampaignCharacters(selectedCampaign.id);
        loadCampaignStats(selectedCampaign.id);
        onCharacterUpdated?.();
      }
    } catch (error) {
      console.error('Error removing character:', error);
    }
  };

  // The dialog stays open with the reason when the delete fails (audit B4).
  const [deleteError, setDeleteError] = useState(null);
  const closeDelete = () => { setConfirmDelete(null); setDeleteError(null); };
  const handleDeleteCampaign = async () => {
    if (!confirmDelete) return;
    setDeleteError(null);
    try {
      const response = await fetch(`/api/campaign/${confirmDelete.id}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'the server refused');
      }
      setCampaigns(campaigns.filter(c => c.id !== confirmDelete.id));
      if (selectedCampaign?.id === confirmDelete.id) {
        setSelectedCampaign(null);
      }
      onCharacterUpdated?.();
      closeDelete();
    } catch (error) {
      console.error('Error deleting campaign:', error);
      setDeleteError(`${confirmDelete.name} could not be deleted: ${error.message}. Nothing was changed.`);
    }
  };

  const unassignedCharacters = allCharacters?.filter(
    c => !c.campaign_id || c.campaign_id !== selectedCampaign?.id
  ) || [];

  return (
    <div className="campaigns-page">
      <div className="page-head">
        <h2>Campaigns</h2>
        <p className="lede">
          Organize your adventures into campaigns with their own world settings and timelines
        </p>
      </div>

      <div className="cols">
        {/* Left Panel - Campaign List */}
        <div className="panel">
          <div className="panel-head">
            <span className="name">Campaigns</span>
            <div className="tools">
              <button
                type="button"
                className="btn primary"
                onClick={() => setShowNewCampaign(!showNewCampaign)}
              >
                {showNewCampaign ? 'Cancel' : '+ New'}
              </button>
            </div>
          </div>

          <div className="tabs">
            {['active', 'archived', 'all'].map(f => (
              <button
                key={f}
                type="button"
                className={`tab${filter === f ? ' on' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {showNewCampaign && !pipelineStep && (
            <form className="form" onSubmit={handleCreateCampaign}>
              <div className="field">
                <label className="label">Adventure</label>
                <p className="help">{MVP_TITLE}</p>
              </div>

              <div className="field">
                <label className="label">Campaign Name *</label>
                <input
                  className="input"
                  type="text"
                  value={newCampaign.name}
                  onChange={e => setNewCampaign({ ...newCampaign, name: e.target.value })}
                  required
                  placeholder="The Dragon's Hoard"
                />
              </div>

              <div className="field">
                <label className="label">Description</label>
                <textarea
                  className="textarea"
                  value={newCampaign.description}
                  onChange={e => setNewCampaign({ ...newCampaign, description: e.target.value })}
                  placeholder="An epic adventure in a world of magic and mystery..."
                />
              </div>

              <div className="field-row">
                <div className="field">
                  <label className="label">Setting</label>
                  <input
                    className="input"
                    type="text"
                    value={newCampaign.setting}
                    onChange={e => setNewCampaign({ ...newCampaign, setting: e.target.value })}
                    placeholder="Forgotten Realms"
                  />
                </div>

                <div className="field">
                  <label className="label">Tone</label>
                  <select
                    className="select"
                    value={newCampaign.tone}
                    onChange={e => setNewCampaign({ ...newCampaign, tone: e.target.value })}
                  >
                    {toneOptions.map(tone => (
                      <option key={tone} value={tone}>
                        {tone.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-row">
                <div className="field">
                  <label className="label">Time Ratio</label>
                  <select
                    className="select"
                    value={newCampaign.time_ratio}
                    onChange={e => setNewCampaign({ ...newCampaign, time_ratio: e.target.value })}
                  >
                    <option value="realtime">Realtime (1:1)</option>
                    <option value="leisurely">Leisurely (4:1)</option>
                    <option value="normal">Normal (8:1)</option>
                    <option value="fast">Fast (12:1)</option>
                    <option value="montage">Montage (24:1)</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="btn primary">
                Create Campaign
              </button>
            </form>
          )}

          {pipelineStep && (
            <div className="pipeline">
              <div className="head">
                {pipelineStep === 'done' ? 'Campaign Ready!' : 'Setting up your campaign...'}
              </div>

              {PIPELINE_STEPS.map((step, i) => {
                const stepIndex = PIPELINE_STEPS.findIndex(s => s.key === pipelineStep);
                const thisIndex = i;
                const isCompleted = thisIndex < stepIndex || pipelineStep === 'done';
                const isCurrent = step.key === pipelineStep && pipelineStep !== 'done';

                // Skip parsing step display if no backstory
                if (step.key === 'parsing' && (!character?.backstory || character?.parsed_backstory)) {
                  if (!isCurrent) return null;
                }
                // Skip assign/parse/generate if no character
                if (!character && ['assigning', 'parsing', 'generating'].includes(step.key)) return null;

                return (
                  <div
                    key={step.key}
                    className={`step${isCompleted ? ' done' : isCurrent ? ' now' : ''}`}
                  >
                    <span className="glyph">
                      {isCompleted ? '✓' : isCurrent ? '●' : '○'}
                    </span>
                    <span className="txt">{step.label}</span>
                    {isCurrent && step.key === 'generating' && (
                      <div className="track">
                        <div className="bar" />
                      </div>
                    )}
                  </div>
                );
              })}

              {pipelineError && (
                <div className="alert spaced">
                  Error: {pipelineError}
                  <button
                    type="button"
                    className="btn sm primary"
                    onClick={runSetup}
                  >
                    Retry
                  </button>
                </div>
              )}

              {pipelineStep === 'done' && (
                <div className="pipeline-foot">
                  <button
                    type="button"
                    className="btn primary lg"
                    onClick={() => {
                      resetPipeline();
                      onNavigateToPlay?.();
                    }}
                  >
                    Play Now
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={resetPipeline}
                  >
                    Back to Campaigns
                  </button>
                </div>
              )}
            </div>
          )}

          {!showNewCampaign && !pipelineStep && (
            <div className="list">
              {loading ? (
                <div className="empty">Loading campaigns...</div>
              ) : filteredCampaigns.length === 0 ? (
                <div className="empty">
                  No {filter !== 'all' ? filter : ''} campaigns found
                </div>
              ) : (
                filteredCampaigns.map(campaign => (
                  <div
                    key={campaign.id}
                    className={
                      'entry'
                      + (selectedCampaign?.id === campaign.id ? ' on' : '')
                      + (campaign.status === 'archived' ? ' archived' : '')
                    }
                    onClick={() => setSelectedCampaign(campaign)}
                  >
                    <div className="name">
                      {campaign.name}
                    </div>
                    <div className="meta">
                      <span className={`badge ${campaign.status}`}>
                        {campaign.build_state === 'failed' ? 'build failed' : campaign.build_state === 'building' ? 'building' : campaign.status}
                      </span>
                      {campaign.setting && (
                        <span className="setting">
                          {campaign.setting}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right Panel - Campaign Details */}
        <div className="panel">
          <div className="panel-head">
            <h3 className="name">Campaign Details</h3>
          </div>

          {!selectedCampaign ? (
            <div className="empty">Select a campaign to view details</div>
          ) : (
            <>
              <div className="section">
                <div className="detail-head">
                  <h3>{selectedCampaign.name}</h3>
                  <span className={`badge ${selectedCampaign.status}`}>
                    {selectedCampaign.status}
                  </span>
                </div>

                {selectedCampaign.description && (
                  <div className="blurb">
                    {selectedCampaign.description}
                  </div>
                )}
              </div>

              <div className="info-grid">
                <div className="info">
                  <div className="k">Setting</div>
                  <div className="v">{selectedCampaign.setting || 'Forgotten Realms'}</div>
                </div>
                <div className="info">
                  <div className="k">Tone</div>
                  <div className="v">
                    {(selectedCampaign.tone || 'heroic fantasy').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                  </div>
                </div>
                {selectedCampaign.starting_location && (
                  <div className="info">
                    <div className="k">Starting Location</div>
                    <div className="v">{selectedCampaign.starting_location}</div>
                  </div>
                )}
                <div className="info">
                  <div className="k">Time Ratio</div>
                  <div className="v">
                    {(selectedCampaign.time_ratio || 'normal').charAt(0).toUpperCase() + (selectedCampaign.time_ratio || 'normal').slice(1)}
                  </div>
                </div>
              </div>

              {campaignStats && (
                <div className="stats">
                  <div className="stat">
                    <div className="n">{campaignStats.character_count || 0}</div>
                    <div className="k">Characters</div>
                  </div>
                  <div className="stat">
                    <div className="n">{campaignStats.quest_count || 0}</div>
                    <div className="k">Quests</div>
                  </div>
                  <div className="stat">
                    <div className="n">{campaignStats.location_count || 0}</div>
                    <div className="k">Locations</div>
                  </div>
                </div>
              )}

              {/* Characters Section */}
              <div className="section">
                <div className="section-title">
                  Characters ({campaignCharacters.length})
                </div>

                {campaignCharacters.length === 0 ? (
                  <div className="empty tight">
                    No characters assigned to this campaign
                  </div>
                ) : (
                  <div className="roster">
                    {campaignCharacters.map(char => (
                      <div key={char.id} className="member">
                        <div className="who">
                          <span className="name">{char.name}</span>
                          <span className="meta">
                            Level {char.level} {char.race} {char.class?.charAt(0).toUpperCase() + char.class?.slice(1)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => handleRemoveCharacter(char.id)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {selectedCampaign.status === 'active' && unassignedCharacters.length > 0 && (
                  <div className="assign">
                    <div className="section-title">Assign Character</div>
                    <div className="row">
                      <select
                        className="select"
                        value={selectedCharacterToAssign}
                        onChange={e => setSelectedCharacterToAssign(e.target.value)}
                      >
                        <option value="">Select a character...</option>
                        {unassignedCharacters.map(char => (
                          <option key={char.id} value={char.id}>
                            {char.name} (Level {char.level} {char.class?.charAt(0).toUpperCase() + char.class?.slice(1)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn primary"
                        onClick={handleAssignCharacter}
                        disabled={!selectedCharacterToAssign}
                      >
                        Assign
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {character && needsPreparing(selectedCampaign) && (
                <div className="section" data-testid="prepare-campaign">
                  <div className="section-title">
                    {selectedCampaign.build_state === 'failed' ? 'This adventure could not be prepared' : 'This adventure is not prepared yet'}
                  </div>
                  <p className="help">
                    Prepare it for {character.name} and Play opens when it is ready ({MVP_TITLE}).
                  </p>
                  {prepareError && <div className="alert">{prepareError}</div>}
                  <button type="button" className="btn primary" onClick={prepareSelected} disabled={preparing}>
                    {preparing ? 'Preparing your adventure…' : 'Prepare this adventure'}
                  </button>
                </div>
              )}

              <div className="actions">
                {selectedCampaign.status === 'active' && (
                  <button
                    type="button"
                    className="btn"
                    onClick={handleArchiveCampaign}
                  >
                    Archive Campaign
                  </button>
                )}
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => setConfirmDelete(selectedCampaign)}
                >
                  Delete Campaign
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="scrim" onClick={closeDelete}>
          <div className="dialog" onClick={e => e.stopPropagation()}>
            <h3>Delete Campaign?</h3>
            <p>
              This will permanently delete <strong>{confirmDelete.name}</strong> and
              all associated locations, quests, factions, merchants, and world data. Characters will be unassigned
              but not deleted.
            </p>
            {deleteError && <div className="alert">{deleteError}</div>}
            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={closeDelete}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn danger fill"
                onClick={handleDeleteCampaign}
              >
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CampaignsPage;

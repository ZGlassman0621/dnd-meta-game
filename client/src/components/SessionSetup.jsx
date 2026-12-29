import StorytellingCost from './StorytellingCost.jsx';
import BeforePlay from './BeforePlay.jsx';
import RetrainPanel from './RetrainPanel.jsx';

// Before we play (design board 4): the talk with the DM (BeforePlay), and beside it the adventure.
const titleCase = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

export default function SessionSetup({
  character,
  onBack,
  // Local AI status (GET /api/dm-session/llm-status)
  llmStatus,
  onCheckStatus,
  // Campaign context
  campaignContext,
  // Session history
  sessionHistory,
  onShowHistory,
  // Actions
  onPlay,
  onCharacterUpdated,
  onLevelUp,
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
  const waits = unprepared || ['failed', 'building'].includes(campaignContext?.campaignPlan?.buildState);
  // No model or provider name is shown to the player (kimi-integration:
  // the creator immersion rule applies game-wide).
  return (
    <div className="session-setup tone-table">
      <div className="setup-head">
        <span className="pill">Out of character</span>
        <span className="quiet">{character.nickname || character.name} · Level {character.level} {titleCase(character.race)} {titleCase(character.class)} · {character.current_hp} / {character.max_hp} HP</span>
        <button className="tbtn ghost small" onClick={onBack}>&larr; Back</button>
        {sessionHistory.length > 0 && (
          <button className="tbtn ghost small" onClick={onShowHistory}>
            Past Adventures ({sessionHistory.length})
          </button>
        )}
      </div>

      {llmStatus === null ? (
        <p className="waiting">Looking for your Dungeon Master&hellip;</p>
      ) : (
        <div className="setup">
          <div className="setup-main">
          {error && <div className="alert">{error}</div>}
          {character.is_dead ? (
            <><h1>Before we play</h1><div className="alert">{character.name} has died. Their story ends here.</div></>
          ) : !campaignContext ? <p className="waiting">Looking for your Dungeon Master&hellip;</p>
            : waits ? <><h1>Before we play</h1><p>You sit down with your Dungeon Master once your adventure is ready.</p></>
              : <><RetrainPanel character={character} disabled={isLoading} onChanged={onCharacterUpdated} onLevelUp={onLevelUp} /><BeforePlay character={character} disabled={isLoading} onPlay={onPlay} /></>}
          <button type="button" className="tbtn ghost small" onClick={onOpenCampaignNotes}>
            {campaignContext?.hasPreviousSessions ? 'View / Edit Campaign Memory' : 'Add Campaign Notes (Optional)'}
          </button>
          </div>
          <aside>
          {/* Campaign Plan Quick Start - when a campaign plan exists, skip full config */}
          {campaignContext?.campaignPlan && (
            <div className="callout">
              <div className="lab">Tonight's adventure</div>
              <h3>{campaignContext.campaignPlan.questTitle || campaignContext.campaignPlan.campaignName}</h3>
              <h4>{{
                ready: campaignContext.campaignPlan.buildKind === 'rows' ? 'Campaign Ready' : 'Campaign Plan Loaded',
                failed: 'This Adventure Could Not Be Prepared',
                building: 'Your Adventure Is Being Prepared',
              }[campaignContext.campaignPlan.buildState] || (unprepared ? 'Your Adventure Is Not Prepared Yet' : 'Improvised Campaign')}</h4>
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
                  building: 'Sounds good opens when it is ready. This can take a few minutes.',
                }[campaignContext.campaignPlan.buildState] || (unprepared
                  ? 'Open Campaigns, choose this campaign, and press Prepare this adventure.'
                  : 'This campaign has no written plan; the DM will improvise.')}
              </p>
              {onOpenCampaigns && (unprepared || campaignContext.campaignPlan.buildState === 'failed') && (
                <button type="button" className="tbtn ghost" onClick={onOpenCampaigns}>
                  Go to Campaigns
                </button>
              )}
            </div>
          )}

          <div className="callout">
            <h4>How this works</h4>
            <p>This is a conversation between you and the Dungeon Master, outside the story. Nothing said here happens in the world.</p>
            <p>Ask for anything: a different place to pick up, days to pass, a rule of your own. What you agree holds from here on. What was already played stands.</p>
            <p>Happy as it is? <b>Sounds good</b> and you are playing.</p>
          </div>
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
          </aside>
        </div>
      )}
    </div>
  );
}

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
                  <span className="d">A fresh start</span>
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


          <div className="begin">
            {error && <div className="alert">{error}</div>}
            {character.is_dead ? (
              <div className="alert">{character.name} has died. Their story ends here.</div>
            ) : null}

            <button
              className="btn primary lg wide"
              onClick={onStartSession}
              disabled={isLoading || !!character.is_dead || unprepared || ['failed', 'building'].includes(campaignContext?.campaignPlan?.buildState) || (!continueCampaign && !campaignContext?.campaignPlan)}
            >
              {isLoading ? 'Starting Adventure...' : 'Begin Adventure'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, lazy, Suspense, Component } from 'react'
import ActiveAdventure from './components/ActiveAdventure'
import CharacterSheet from './components/CharacterSheet'
import LevelUpPage from './components/LevelUpPage'
import CompanionsPage from './components/CompanionsPage'
import CampaignsPage from './components/CampaignsPage'
import NavigationMenu, { PLAY_LOCKED_REASON } from './components/NavigationMenu'
import { AI_BEHAVIOR_ENABLED } from './config/mvpFeatures.js'

// Lazy-loaded pages (loaded on demand to reduce initial bundle)
const DMSession = lazy(() => import('./components/DMSession'))
// Phase 4a SC-4a.4 — diagnostic surface for AI behavior. Lazy-loaded;
// only opens when user navigates to it via the dashboard.
const AIBehaviorDebugPage = lazy(() => import('./components/AIBehaviorDebugPage'))

// Phase 2 chunk 5 batch 3 sub-checkpoint 2 (5.L.6) — the rebuilt
// creator + new home flow becomes the live path. Direct import (not
// lazy) — the editorial styles/fonts are bundled globally and the
// home flow is the user's first surface after login.
import HomeFlow from './components/creator/HomeFlow.jsx'
// Stage 6 edit mode — the sheet's "Edit in creator" entry opens the new
// creator on the selected character. Direct import (same reason as
// HomeFlow above); rendered full-screen while editCharacterId is set.
import CreatorNextShell from './components/creator-next/CreatorNextShell.jsx'

// Phase 3.5 — Settings overlay (per `settings/SETTINGS_DESIGN_BRIEF.md`).
// Direct import; the overlay is small, mounted-on-demand, and reachable
// from both the editorial home appbar (HomeFlow) and the dashboard
// header below.
import SettingsOverlay from './components/settings/SettingsOverlay.jsx'
import TertiaryRoot, { ThemeToggle } from './components/shell/TertiaryRoot.jsx'


// (The global fetch interceptor that attached a Bearer token to every /api
// request was removed in v1.0.173 along with the account system. The server
// resolves the single local player itself — see middleware/currentPlayer.js.)

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="screen">
          <div className="slipped" role="alert">
          <h2>This page could not be opened.</h2>
          <p className="quiet">{this.state.error?.message}</p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="tbtn"
          >
            Try Again
          </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function App() {
  const [characters, setCharacters] = useState([])
  const [selectedCharacter, setSelectedCharacter] = useState(null)
  const [activeAdventure, setActiveAdventure] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeView, setActiveView] = useState(null) // Single state for current view
  // Phase 3.5 — Settings overlay open state (dashboard branch). HomeFlow
  // owns its own copy. The overlay always scopes to `selectedCharacter`
  // here since the dashboard branch is only reached when one is selected.
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Set when a character is created, so CampaignsPage opens straight into its
  // New Campaign form instead of an empty list. Cleared by navigateTo, so
  // visiting Campaigns later behaves normally (list first).
  const [pendingCampaignSetup, setPendingCampaignSetup] = useState(false)
  // Stage 6 edit mode — the id of the character open in the creator
  // from the sheet's "Edit in creator" entry. Null otherwise; the
  // creator renders full-screen while set, on the existing row.
  const [editCharacterId, setEditCharacterId] = useState(null)

  const [showLevelUp, setShowLevelUp] = useState(false)
  const [llmStatus, setLlmStatus] = useState(null)
  const [campaignPlanReady, setCampaignPlanReady] = useState(false)
  // campaign-start-flow: what the home screen tells the player to do next
  // when Play is not ready — 'building' | 'failed' | 'unbuilt' | null.
  const [campaignNotReady, setCampaignNotReady] = useState(null)
  const [hasStartedAdventure, setHasStartedAdventure] = useState(false)

  // (Lean Prompt UI toggle was removed in v1.0.100 per the "Retire Lean
  // Prompt toggle as production direction" decision in DECISION_LOG. The
  // underlying applyLeanTransforms() post-processor remains wired in
  // dmPromptBuilder.js and the leanPrompt body param still works on the
  // server — DMSession reads `dndLeanPrompt` from localStorage at API-call
  // time, so a developer can still trigger lean by setting that key in the
  // browser console for prompt-design experiments. The toggle is just no
  // longer surfaced to users.)

  // Navigation helper
  // S1 campaign gate (2026-11-17): play needs a campaign. The server refuses a
  // campaign-less session too; this keeps the player from reaching that wall.
  const playLocked = !!selectedCharacter && !selectedCharacter.campaign_id

  const navigateTo = (view) => {
    setActiveView(view)
    setShowLevelUp(false)
    setPendingCampaignSetup(false)
    window.scrollTo(0, 0)
  }

  const goHome = () => {
    setActiveView(null)
    setShowLevelUp(false)
    window.scrollTo(0, 0)
  }

  // Runs once on mount. This used to be gated on `user` being set by the login
  // flow; with no login there is nothing to wait for.
  useEffect(() => {
    loadCharacters()
    checkLLMStatus()
  }, [])

  const checkLLMStatus = async () => {
    try {
      const response = await fetch('/api/dm-session/llm-status')
      const data = await response.json()
      setLlmStatus(data)
    } catch (err) {
      setLlmStatus({ available: false, error: err.message })
    }
  }

  useEffect(() => {
    if (selectedCharacter) {
      checkActiveAdventure()
      const interval = setInterval(checkActiveAdventure, 30000) // Check every 30 seconds
      return () => clearInterval(interval)
    }
  }, [selectedCharacter])

  // Check if selected character has a campaign plan ready + has past sessions
  useEffect(() => {
    if (selectedCharacter?.campaign_id) {
      fetch(`/api/campaign/${selectedCharacter.campaign_id}/plan`)
        .then(res => res.json())
        .then(async data => {
          if (data?.main_quest) { setCampaignNotReady(null); return setCampaignPlanReady(true) }
          const view = await fetch(`/api/campaign/${selectedCharacter.campaign_id}/chapter`).then(r => (r.ok ? r.json() : null))
          const ready = view?.buildKind === 'rows' && view.buildState === 'ready'
          setCampaignPlanReady(ready)
          setCampaignNotReady(ready ? null : (['building', 'failed'].includes(view?.buildState) ? view.buildState : 'unbuilt'))
        })
        .catch(() => { setCampaignPlanReady(false); setCampaignNotReady(null) })
      fetch(`/api/dm-session/history/${selectedCharacter.id}`)
        .then(res => res.json())
        .then(data => setHasStartedAdventure((data?.sessions?.length || 0) > 0))
        .catch(() => setHasStartedAdventure(false))
    } else {
      setCampaignPlanReady(false)
      setCampaignNotReady(null)
      setHasStartedAdventure(false)
    }
  }, [selectedCharacter])

  // Opens the Campaigns page straight into its New Campaign form.
  const openCampaignSetup = () => {
    navigateTo('showCampaigns')
    setPendingCampaignSetup(true)
  }

  const loadCharacters = async () => {
    try {
      const response = await fetch('/api/character')
      const data = await response.json()
      setCharacters(data)
      // Phase 2 chunk 5 batch 3 sub-checkpoint 2 — do NOT auto-select
      // the first character. The new HomeFlow ("Your Characters") is
      // the landing surface; the player picks from the roster
      // deliberately. Only refresh in-place if a character is already
      // selected (e.g., after campaign assignment).
      if (selectedCharacter) {
        const updated = data.find(c => c.id === selectedCharacter.id)
        if (updated) setSelectedCharacter(updated)
      }
    } catch (error) {
      console.error('Error loading characters:', error)
    } finally {
      setLoading(false)
    }
  }

  const checkActiveAdventure = async () => {
    if (!selectedCharacter) return

    try {
      const response = await fetch(`/api/adventure/status/${selectedCharacter.id}`)
      const data = await response.json()

      if (data.status === 'active' || data.status === 'completed') {
        setActiveAdventure(data)
      } else {
        setActiveAdventure(null)
      }
    } catch (error) {
      console.error('Error checking adventure status:', error)
    }
  }

  const handleCharacterCreated = (character) => {
    // A finished draft may already be in the list: replace it, never duplicate.
    setCharacters(prev => [character, ...prev.filter(c => c.id !== character.id)])
    setSelectedCharacter(character)
    // A brand-new character has no campaign, and play requires one (S1,
    // 2026-11-17; "Play requires a campaign" in
    // docs/pm/architecture/turn-and-session.md). Campaign setup is the
    // next screen — and now the required path: Play stays closed until the
    // character joins a campaign.
    setPendingCampaignSetup(true)
    setActiveView('showCampaigns')
  }

  const handleCharacterUpdated = (character) => {
    setCharacters(characters.map(c => c.id === character.id ? character : c))
    setSelectedCharacter(character)
  }

  const handleAdventureClaimed = () => {
    setActiveAdventure(null)
    loadCharacters()
  }

  const handleShowLevelUp = (character) => {
    // Accept an optional character — if the caller is the character list, it
    // passes the character explicitly. If called from the sheet, selectedCharacter
    // is already the right one.
    // Only a real character row counts: a click event passed by an
    // onClick={onLevelUp} has no id and used to replace the selection.
    if (character && character.id != null && character.id !== selectedCharacter?.id) {
      setSelectedCharacter(character)
    }
    setShowLevelUp(true)
    setActiveView(null)
  }

  const handleLevelUpComplete = (updatedCharacter, summary) => {
    setCharacters(characters.map(c => c.id === updatedCharacter.id ? updatedCharacter : c))
    setSelectedCharacter(updatedCharacter)
    setShowLevelUp(false)
    setActiveView('showCharacterSheet')
  }

  if (loading) {
    return (
      <TertiaryRoot>
        <p className="screen said quiet">Opening the book…</p>
      </TertiaryRoot>
    )
  }

  // Stage 6 edit mode (sheet → creator): the creator renders
  // full-screen on the existing row while editCharacterId is set.
  // Commit returns the edited row — refresh the local copy and land
  // back on the sheet/dashboard for that character. Exit discards
  // nothing (drafts autosave per stage) and returns the same way.
  if (editCharacterId) {
    return (
      <CreatorNextShell
        onExit={() => setEditCharacterId(null)}
        resumeCharacterId={editCharacterId}
        mode="edit"
        onCommitted={(row) => {
          if (row?.id) handleCharacterUpdated(row)
          setEditCharacterId(null)
        }}
      />
    )
  }

  // Phase 2 chunk 5 batch 3 sub-checkpoint 2 (5.L.6) — when no
  // character is selected, render the new HomeFlow (editorial "Your
  // Characters" roster) as the live entry point. Replaces the old
  // roster landing. When the player picks a character,
  // selectedCharacter is set and the existing dashboard chrome takes
  // over below. The "← Your characters" button in the dashboard
  // header navigates back to HomeFlow by clearing selectedCharacter.
  if (!selectedCharacter) {
    return (
      <HomeFlow
        onSelectActive={(char) => setSelectedCharacter(char)}
        onCharacterCreated={(char) => {
          // Refresh the characters list and select the new character so
          // App's existing dashboard takes over. handleCharacterCreated
          // does both.
          handleCharacterCreated(char)
        }}
      />
    )
  }

  return (
    <TertiaryRoot>
      <header className="shell-header">
        <h1>D&D Meta Game</h1>
        <NavigationMenu
          activeView={activeView}
          onNavigate={navigateTo}
          hasCharacter={!!selectedCharacter}
          playLocked={playLocked}
          onHome={goHome}
        />
        <div className="shell-tools">
          {/* Whether the DM is ready. No model name or server error reaches
              the player (immersion rule). */}
          {llmStatus && (
            <span
              className={`shell-status${llmStatus.available ? '' : ' away'}`}
              title={llmStatus.available ? 'Your Dungeon Master is ready.' : 'Your Dungeon Master cannot be reached.'}
            >
              {llmStatus.available ? 'Dungeon Master ready' : 'Dungeon Master away'}
            </span>
          )}
          {AI_BEHAVIOR_ENABLED && (
            <button type="button" className="shell-link" onClick={() => setActiveView('showAIBehavior')} aria-label="AI Behavior debug">
              AI Behavior
            </button>
          )}
          <button type="button" className="shell-link" onClick={() => setSelectedCharacter(null)}>← Your characters</button>
          <ThemeToggle />
          <button type="button" className="shell-link" onClick={() => setSettingsOpen(true)} aria-label="Settings">Settings</button>
        </div>
      </header>

      <ErrorBoundary>
      <Suspense fallback={<p className="screen said quiet">Turning the page…</p>}>
      {showLevelUp && selectedCharacter ? (
        <div className="screen"><LevelUpPage
          character={selectedCharacter}
          onLevelUp={handleLevelUpComplete}
          onBack={() => {
            setShowLevelUp(false)
            setActiveView('showCharacterSheet')
          }}
        /></div>
      ) : activeView === 'showCharacterSheet' && selectedCharacter ? (
        <div className="screen"><CharacterSheet
          character={selectedCharacter}
          onBack={goHome}
          onCharacterUpdated={handleCharacterUpdated}
          onLevelUp={handleShowLevelUp}
          onEditInCreator={(character) => setEditCharacterId(character.id)}
          onNavigate={navigateTo}
        /></div>
      ) : activeView === 'showDMSession' && selectedCharacter && playLocked ? (
        <div className="screen"><div className="doorway" data-testid="play-gate">
          <h2>{PLAY_LOCKED_REASON}</h2>
          <p className="said" style={{ margin: '12px 0 20px' }}>
            {selectedCharacter.name} isn&apos;t in a campaign yet. A campaign is what remembers your sessions,
            stocks the shops and keeps the world&apos;s calendar, so play opens once this character joins one.
          </p>
          <button type="button" className="tbtn" onClick={openCampaignSetup}>Begin a campaign</button>
        </div></div>
      ) : activeView === 'showDMSession' && selectedCharacter ? (
        <div className="screen"><DMSession
          character={selectedCharacter}
          onBack={goHome}
          onCharacterUpdated={handleCharacterUpdated}
          onOpenCampaigns={() => navigateTo('showCampaigns')}
          onLevelUp={handleShowLevelUp}
        /></div>
      ) : activeView === 'showAIBehavior' ? (
        <div className="legacy-dark"><AIBehaviorDebugPage
          onBack={goHome}
          defaultCharacterId={selectedCharacter?.id || null}
        /></div>
      ) : activeView === 'showCompanions' && selectedCharacter ? (
        // Not redesigned yet (the next job): its own dark page inside the new shell.
        <div className="legacy-dark"><CompanionsPage
          character={selectedCharacter}
          onCharacterUpdated={handleCharacterUpdated}
        /></div>
      ) : activeView === 'showCampaigns' && selectedCharacter ? (
        <div className="screen"><CampaignsPage
          character={selectedCharacter}
          allCharacters={characters}
          autoOpenCreate={pendingCampaignSetup}
          onCharacterUpdated={() => loadCharacters()}
          onNavigateToPlay={async () => {
            // Wait for the refreshed character (now with its campaign) so Play
            // opens straight into the session, not the campaign gate.
            await loadCharacters()
            navigateTo('showDMSession')
          }}
        /></div>
      ) : (
        <div className="screen">
          {/* An idle adventure begun before dead-screens (job 1). Play is
              refused while one is unclaimed, so it can still be claimed or
              cancelled here. Nothing starts a new one. */}
          {activeAdventure && (
            <ActiveAdventure
              adventure={activeAdventure}
              character={selectedCharacter}
              onAdventureClaimed={handleAdventureClaimed}
              onAdventureComplete={checkActiveAdventure}
            />
          )}
          {/* campaign-start-flow: when Play is not ready, the home screen
              says what to do next instead of showing nothing. */}
          {selectedCharacter && !campaignPlanReady && (playLocked || campaignNotReady) && (
            <button
              type="button"
              data-testid="next-step"
              className="doorway doorway-go card"
              disabled={campaignNotReady === 'building'}
              onClick={playLocked ? openCampaignSetup : () => navigateTo('showCampaigns')}
            >
              <div className="big">
                {playLocked ? 'Begin your first adventure'
                  : campaignNotReady === 'building' ? 'Your campaign is being prepared'
                  : 'Finish setting up your campaign'}
              </div>
              <div className="said quiet">
                {playLocked ? `Set up A Most Potent Brew for ${selectedCharacter.name}. Play opens as soon as it is ready.`
                  : campaignNotReady === 'building' ? 'Play opens here when it is ready. This can take a few minutes.'
                  : campaignNotReady === 'failed' ? 'It could not be prepared. Open Campaigns, choose it, and press Prepare this adventure.'
                  : 'Its story has not been prepared yet. Open Campaigns, choose it, and press Prepare this adventure.'}
              </div>
            </button>
          )}
          {selectedCharacter && campaignPlanReady && (
            <button type="button" className="doorway doorway-go card" onClick={() => navigateTo('showDMSession')}>
              <div className="big">Play</div>
              <div className="said quiet">
                {hasStartedAdventure
                  ? `Continue your adventure with ${selectedCharacter.name}`
                  : `Start your adventure with ${selectedCharacter.name}!`}
              </div>
            </button>
          )}
        </div>
      )}
      </Suspense>
      </ErrorBoundary>
      {/* Phase 3.5 — Settings overlay sits above the dashboard chrome. The
         underlying view (DMSession, character sheet, etc.) is not unmounted
         while open — closing returns the player to the same DM turn they
         paused on per the design brief's mid-session safety contract. */}
      {settingsOpen && selectedCharacter && (
        <SettingsOverlay
          character={selectedCharacter}
          context={activeView === 'showDMSession' ? 'session' : 'home'}
          onClose={() => setSettingsOpen(false)}
          canDelete
        />
      )}
    </TertiaryRoot>
  )
}

export default App

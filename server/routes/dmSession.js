import express from 'express';
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import llm from '../services/llm.js';
import { modelFor, voiceFor } from '../services/localModels.js';
import { subscribe as subscribeVoice, streamTo, hasSubscribers, takeVoiceNotes } from '../services/voiceChannel.js';
import { spendSummary } from '../services/voiceSpendService.js';
import { turnEffort, repairMarkers, openMissingFight } from '../services/voiceTurnService.js';
import { wrapLlmCallWithId, annotateAiCallLog, loggedChat, pruneAiCallLog } from '../services/aiCallLogger.js';
import { dayToDate, advanceTime, daysBetween, getSeason } from '../config/harptos.js';
import { XP_THRESHOLDS } from '../config/levelProgression.js';
import { formatThreadsForAI } from '../services/storyThreads.js';
import { getNarrativeContextForSession, markNarrativeItemsDelivered, onDMSessionStarted } from '../services/narrativeIntegration.js';
import { getPlanSummaryForSession } from '../services/campaignPlanService.js';
import { getCharacterWorldView, processLivingWorldTick, queueTickHighlights } from '../services/livingWorldService.js';
import { getActiveFactions } from '../services/factionService.js';
// SC-6.4c: addPromise / fulfillPromise / getPendingPromises /
// adjustDisposition / adjustTrust no longer imported — PROMISE_MADE +
// PROMISE_FULFILLED handlers in consequenceService.js own those calls.
import { getCharacterRelationshipsWithNpcs, getConversationsForCharacter } from '../services/npcRelationshipService.js';
import { ensureComplexityTier, ensureAgendaContent } from '../services/npcComplexityService.js';
import { dealSessionNpcs } from '../services/npcBankService.js';
import { dealAvailableNames } from '../services/xanatharNameService.js';
import { assignWorldId } from '../services/worldIdService.js';
import { ensureNpcProfession } from '../services/npcProfessionService.js';
import { getDiscoveredLocations } from '../services/locationService.js';
import { getEventsVisibleToCharacter } from '../services/worldEventService.js';
import { getMerchantsByCampaign, restockMerchant, updateMerchantAfterTransaction, generateBuybackPrices, openMerchant } from '../services/merchantService.js';
// SC-6.4b: merchantOrderService loaded for module-level
// registerMarkerHandler('MERCHANT_COMMISSION', ...). Direct placeCommission
// + addItemToMerchant + ensureItemAtMerchant imports no longer needed —
// handlers in merchantService.js / merchantOrderService.js own the calls.
import '../services/merchantOrderService.js';
// SC-6.4b: lootDropService is new — registers the LOOT_DROP handler at
// module load.
import '../services/lootDropService.js';
// Loot wiring (R-02): magicItemDiscoveryService registers the
// ITEM_REVEAL_ONE / ITEM_IDENTIFY handlers at module load.
import '../services/magicItemDiscoveryService.js';
// loot-systems-review: LOOT_SEARCH / LOCK_OPEN / LOOT_TAKE / HARVEST, MAGIC_SALE / MAGIC_BUY / MAGIC_ORDER, GEAR,
// LOOT_GIVE / PARTY_TERMS / REWARD_SET, THEFT and ESTATE register at module load.
import '../services/lootSearchService.js';
import '../services/lootTradeService.js';
import { choiceIn, settleChoice } from '../services/durabilityService.js';
import '../services/lootPartyService.js';
import '../services/theftService.js';
import '../services/estateService.js';
import { purseNote } from '../services/lootFactsService.js';
import { applyPendingLoot } from '../services/lootRollService.js';
// companions-systems-review: each registers its marker handlers at module load.
import { askDirective, askUnanswered } from '../services/recruitmentService.js';
import { departureRefused, lapseTerms, signDirective, withoutDepartures } from '../services/companionStayService.js';
import { LEAK_NOTE, noteConfided, readForGoals, withoutGoals } from '../services/companionGoalService.js';
import '../services/classBasisService.js'; // CLASS_BASIS (level-up-systems-review)
import { levelsOwed } from '../services/retrainService.js';
import { adviceUnmarked, levelDirective, noteLevelTold, settleCompanionLevels } from '../services/companionLevelService.js';
import '../services/tieService.js';
import '../services/companionBodyService.js';
import { companyOf } from '../services/companyRecordService.js';
import { companionSaveNote, companionSaveSaid, savesOutsideFight } from '../services/companionDeathService.js';
import { againDirective, carriesUnknown, notSo, plainTell, refusedInFight, settleAgain, settleTell, tellDirective, tellsOf, withoutGuesses } from '../services/tellFindsService.js';
// SC-6.4d: recordPlayerDefenseOutcome no longer imported — BASE_DEFENSE_RESULT
// handler in baseThreatService.js owns the call. Loading the module fires
// the module-level registerMarkerHandler registration.
import '../services/baseThreatService.js';
// SC-6.4d: combatMarkerService is new — registers COMBAT_START + COMBAT_END
// handlers at module load.
import '../services/combatMarkerService.js';
// Display casting (combined build with combat item 8): displayService
// registers the DISPLAY + ENEMY_DISPLAY handlers at module load.
import '../services/displayService.js';
// Lair durability (migration 099): lairDurabilityService registers the
// LAIR_CREATE / LAIR_DAMAGE / LAIR_STABILIZE / LAIR_HAZARD_ROLL handlers
// at module load. Imported for its side effect, like the services above —
// without this import the markers silently never run.
import '../services/lairDurabilityService.js';
// Scene layer wiring: sceneLinkService registers the SET_ROOM handler
// at module load. Imported for its side effect, like the services above —
// without this import the marker silently never runs.
import '../services/sceneLinkService.js';
// Dungeon generation wiring: dungeonGenerationService registers the
// GENERATE_DUNGEON handler at module load. Imported for its side effect,
// like the services above — without this import the marker silently
// never runs.
import '../services/dungeonGenerationService.js';
// Time-evolution engine: timeEvolutionService registers the
// EVOLVE_PLACE handler at module load (without this import the marker
// silently never runs), and session end calls its tick trigger.
import { tickEvolution } from '../services/timeEvolutionService.js';
  // Family 8 — subclass markers (mechanics-hooks): registers the
  // BEND_LUCK / TIDES_OF_CHAOS / PRESERVE_LIFE / TAMED_SURGE /
  // TELEPATHIC_SPEECH / AWAKENED_MIND / HOUND_OF_ILL_OMEN /
  // ACCURSED_SPECTER / FAITHFUL_SUMMONS handlers at module load.
  // Imported for its side effect, like the services above — without
  // this import the markers validate but silently never run.
  // ATTUNE / UNATTUNE schemas exist in markerSchemas.js, but their
  // handlers live in attunementService.js (attunement family) — see
  // HANDOFF.md; do NOT import that file here until it lands.
import '../services/subclassMarkerService.js';
// General magic-item attunement (mechanics-hooks D10): attunementService
// registers the ATTUNE / UNATTUNE handlers at module load. Imported for
// its side effect, like the services above — without this import the
// markers silently never run.
import '../services/attunementService.js';
// Phase 3.1: characterHpService registers the HP_CHANGE handler on the player
// path at module load. Imported for its side effect, like the services above —
// without this import damage silently never applies.
import '../services/characterHpService.js';
import { getHpState, rollDeathSave } from '../services/characterHpService.js';
// healers-kit-stabilize: registers HEALERS_KIT (2024 PHB Healer's Kit).
import { healersKitResultText } from '../services/healersKitService.js';
import { reconcileTurn } from '../services/fictionMarkerReconciliation.js';
// Structural #9: Fiction-marker reconciliation (strict both directions). Service
// file deployed separately; import here wires it into the turn pipeline.
import { getPendingSpellEffect, resolveReportedSpellEffect, formatSpellEffectBlock } from '../services/spellCastService.js';
import { castingNotes, runningSpellsBlock, spellsAfterFight } from '../services/activeSpellService.js';
import { featsAfterFight, magicFeatDirective, magicFeatLines } from '../services/magicFeatService.js';
import { currentReactionDie, settleReactionDie, clearReactionDice, reactionDieFact } from '../services/playerReactionDiceService.js';
// Combat Pipeline #3: SPELL_CAST handler registration.
// ROLL_REQUEST: non-combat check mechanics. The service registers its marker
// handler at module load; the named imports drive the pending-roll flow in
// the /message handler below.
import { getPendingRoll, lapseOldRoll, resolveReportedRoll, formatRollOutcomeBlock } from '../services/rollRequestService.js';
// Perception pre-roll: importing the module registers the
// PERCEPTION_PREROLL / PERCEPTION_USE marker handlers (see
// markerPipeline.js — a handler service must be imported for
// side effect in this route or it silently never runs).
import { resolveBankRoll, formatPerceptionBankBlock, formatPerceptionUseBlock, formatActiveBankBlock } from '../services/perceptionPreRollService.js';
import { getPendingAttack, resolveReportedAttack, formatAttackOutcomeBlock, getPendingDamage, resolveReportedDamage } from '../services/partyAttackService.js';
// Combat-loop fix (2026-11-23): the engine-driven turn loop and the
// player's own initiative / damage / death-save dice.
import {
  resolvePlayerInitiative, formatInitiativeFact, setPendingDeathSave, takePendingDeathSave,
  reportedD20, reportedTotal, pendingPlayerRolls, combatDispatchText, enemyAttackResultText,
  partyAttackMath, partyAttackRefusalText, runNpcTurns, isPlayerEntry, activeEnemyCount,
  findPendingConcentration, queueConcentrationSaves, resolvePendingConcentration, resolvePendingHeal,
} from '../services/combatLoopService.js';
import { getTurnState } from '../services/combatTurnService.js';
import { formatTurnAdvanceNote } from '../services/combatMarkerService.js';
// Combat resolution (2026-11-23): registers ENEMY_FLEE / ENEMY_SURRENDER /
// COMBAT_SETTLE, and records how a fight ended.
import { encounterEnemies, fightOutcome } from '../services/combatResolutionService.js';
// Campaign play slice: campaignChapterService registers PLACE_ENTERED and owns
// the chapter in play; defeatOutcomeService decides how a fight may end.
import {
  advanceChapter, chapterPromptBlock, chapterView, currentChapter, evaluateChapter, isRowBuilt,
  refreshChapterBlock, startingPlace, takeClockNews,
} from '../services/campaignChapterService.js';
import {
  bringBackReturning, captivity, checkRunningFight, COMBAT_INTENTS, ENDING_TEXT, finishFight, handleIntent, runningFight, settleIntentRoll,
} from '../services/defeatOutcomeService.js';
// gameplay-systems-review: the meeting before play, the life before, and what comes of errands and jobs left lying.
import { agreedFor, agreedWords, agreementsTold, movedOn, useTalk } from '../services/tableTalkService.js';
import { journalBlock, storyBlock } from '../services/heroStoryService.js';
import { afterReply, loopDirectives, thinkAhead } from '../services/playLoopService.js';
// Secrets and knowledge: who speaks this turn, what they know, and what has come out.
import { recall, recallDelivery } from '../services/campaignRecallService.js';
import { composeProtected, protectedTurn, requestedTurn, selfStateAsk, selfStateDirective, settleInventions } from '../services/protectedTurnService.js';
import { putAfterWords } from '../services/campaignBuilder/requests.js';
import { settleInvention, settleSelfState, withoutSelfAnswer } from '../services/selfKnowledgeService.js';
import { newsDirective, settleLifeEvents } from '../services/lifeEventService.js';
import * as intake from '../services/factIntakeService.js';
import { syncLedger } from '../services/campaignLedgerService.js';
import { forRecords, heardBy, heardInReply, MAX_HEARD, openScene, presence, sceneDirective, guardReply, tagTurn, heardEarlier } from '../services/campaignKnowledgeService.js';
import { handleSceneIntent, noteCheck, ripePress, settlePressRoll, takeRevealNews } from '../services/campaignRevealService.js';
import { HOURS_LOST, costly, pricePaid } from '../services/neededCheckService.js';
import { READING_NOTE, askRefused, forThePlayer, isReading, noteReading, readInsight, settleAsk } from '../services/socialCheckService.js'; // registers SOCIAL_TERMS
import '../services/secretKeyService.js'; // registers BOND
import { giveFloor } from '../services/companionFloorService.js';
import { talkBlock } from '../services/conversationLogService.js'; // registers TALK_SETTLED
import { spokenForPlayer, VOICE_NOTE, withoutTheirVoice } from '../services/playerVoiceGuard.js';
import '../services/featMechanicsService.js'; // feat-addition-14: registers FEAT_USE + WINNING_WORDS
import { subclassDirective, subclassLines } from '../services/arcanaSubclassService.js'; // arcana-subclasses: registers SUBCLASS_USE
import { vestigePrompt } from '../services/vestigeService.js'; // and VESTIGE_MIND
import { ancestryFeatNames } from '../services/speciesMagicService.js';
import { gatePlayerLuck, speciesActionDirective, offerBreathRecharge, resolveBreathRecharge } from '../services/speciesTraitService.js'; // registers SPECIES_TRAIT; Halfling Luck
// light-and-components: registers ROOM_LIGHT / LIGHT_SOURCE.
import { formatLightBlock, lightActionDirective } from '../services/lightService.js';
// Player-rolls-out-of-combat (2026-11-23): Hit Dice and cold saves.
import { settleOutOfCombatRoll, reportedNumberList } from '../services/playerRollService.js';
import { pendingRollPrompts, liveTurnState, signedNum } from '../services/rollPromptService.js';
import { deadCharacter, deadCharacterBody, deathNotice, fallenNotice } from '../services/characterDeathService.js';
import { afterDeathDirective, noteAsked, noteDeath, possibleRevivers, revivalResultText, reviverCue, withRevivifyMarker } from '../services/revivalService.js';
import { openStage, playStage, slowStage, storyGoesOn } from '../services/slowRevivalService.js';
// dm-worldbuilding: registers PLACE_ADDED and PERSON_MET.
import { worldMarkersIn } from '../services/worldAdditionService.js';
import '../services/lifeHouseRules.js'; // combat-systems-review: registers HEALING_SURGE
import { spendOnDice } from '../services/diceSpendService.js';
import { takeKnockout } from '../services/knockoutService.js';
import { applyPendingManoeuvre } from '../services/manoeuvreService.js'; // also registers FLANK, FORMATION, UNARMED_STRIKE, DROP_PRONE, STAND
import '../services/summonService.js'; // registers SUMMON
import { gateFightStart, rollReaction, attitudeFact, meetingDirective } from '../services/meetingService.js'; // registers MEETING, ALARM_RAISED
import '../services/enemyRecordService.js'; // registers ENEMY_HEALED
import '../services/improvisationService.js'; // registers IMPROVISE
import '../services/captureService.js'; // registers GEAR_RECOVERED
import { chaseNow, chaseOn } from '../services/chaseService.js';
import { restDirective } from '../services/restJudgmentService.js';
import { hearAnswer } from '../services/blastService.js';
import '../services/paidServiceService.js'; // engine-gaps: registers SERVICE_BOUGHT
import { appendPlayLog, displayMessages, ensurePlayLog } from '../services/playLogService.js';
import { deleteSession } from '../services/sessionDeletionService.js';
import { withLiveBuildState } from '../services/buildsInProgress.js';
import { likeness, parseItemEntry, reconcileInventoryChanges } from '../services/sessionHoldingsService.js';
import { formatTurnStateBlock } from '../services/turnLedgerService.js';
// combat-systems-review: the record as it stands, the DM's voice over it, and what may stay on the page.
import { combatants, markedTurnState, fightFactsBlock, pictureFor, takeAnnouncements } from '../services/combatFactsService.js';
import { spoken, partyAttackSaid, partyEffectsSaid, effectsSaid, enemySpellSaid, initiativeSaid, fightOverSaid, unsaid, deathSaveSaid, concentrationSaid } from '../services/tableVoice.js';
import { trueStory, sentences, stripOthersActions, ownActionsOnly, actorsIn, oneCast } from '../services/combatTruth.js';
import { isPlayerRef } from '../utils/playerName.js';
import { intentInWords, wantsToEnd, onlyEnds, rememberEnd, cannotAct, everythingSpent, impossibleTarget, allRefused } from '../services/playerTurnService.js';
import { recapDirective, recapFallback, settleRecap } from '../services/combatRecapService.js';
import { getCurrentEncounterSeq } from '../services/enemyCombatService.js';
// REST / TIME_ADVANCE: rest + clock mechanics. The service registers its
// marker handlers at module load; the named imports drive the next-turn
// time-event injection in /message and the measured session-end span.
import { formatTimeEventBlock, sessionEndDays } from '../services/restTimeService.js';
import { stripMarkers } from '../services/markerStrip.js';
import { getPartyConditions } from '../services/conditionService.js';
import { ensureCompanionSheet } from '../services/companionSheetService.js';
import {
  detectDowntime,
  // SC-6.4a–d (v1.0.150–153) moved every marker detect-function to a
  // markerPipeline handler (combatMarkerService, mythicService,
  // baseThreatService, survivalService, weatherService, craftingService,
  // merchantService, merchantOrderService, lootDropService,
  // consequenceService, notorietyService, pietyService). The 26 legacy
  // detect-functions were deleted in l1-l6-cleanup (v1.0.229).
  // estimateEnemyDexMod stays (combatMarkerService.js uses it).
  buildAnalysisPrompt, parseAnalysisResponse,
  calculateHPChange,
  buildNotesExtractionPrompt, appendCampaignNotes,
  buildNpcExtractionPrompt, saveExtractedNpcs,
  buildMemoryExtractionPrompt, updateCharacterMemories,
  extractAndTrackUsedNames,
  emitSessionEvents, emitSessionEndedEvent
} from '../services/dmSessionService.js';
import { lookupItemByName, rebased } from '../data/merchantLootTables.js';
import { logPrice } from '../services/priceLogService.js';
import { itemCp } from '../services/campaignBuilder/serviceRules.js';
import { detectConditionChanges, formatConditionsForAI } from '../data/conditions.js';
// Phase 0 (clock unification): all clock reads/writes go through scheduleService.
import { advanceDays as advanceClockDays, setClockDate, getClock } from '../services/scheduleService.js';
import { sessionYear } from '../services/deityService.js';
import { safeParse } from '../utils/safeParse.js';
import { buildRefusal, campaignForCharacter, campaignRequiredBody, requireSessionCampaign } from '../utils/campaignGate.js';
import { validateDmMarkers } from '../services/markerSchemas.js';
import { verifyDmResponse, verifyDeclaredReactionCast } from '../services/ruleVerifiers.js';
import { getOffer as getReactionOffer, parseOfferAnswer, resolveOffer as resolveReactionOffer, offerPrompt, extractPlayerReactions, takeResumeActed } from '../services/reactionOfferService.js';
import { nextCorrectionEntries, renderCorrectionText } from '../services/markerCorrectionRetry.js';
import { processResponseMarkers } from '../services/markerPipeline.js';
import { logTurn as playtestLogTurn, logSessionEnd as playtestLogSessionEnd } from '../utils/playtestLogger.js';
import { initTranscript, appendToTranscript, getTurnCount, getTranscript, replaceLastReply } from '../utils/sessionTranscript.js';
import { generateSessionChronicle, getRelevantContext, getSessionSummariesForPrompt, getCampaignRollup, rollUpOldChronicles } from '../services/storyChronicleService.js';
import { getCharacterProgression } from '../services/progressionService.js';
import { resolveForNpcBatch as resolveNicknamesForNpcBatch } from '../services/nicknameService.js';
import { getCompanionProgression, ensureCompanionProgressionInitialized } from '../services/progressionCompanionService.js';
import { decayMoods } from '../services/companionBackstoryService.js';
import { syncDeathsFromCanonFacts } from '../services/npcLifecycleService.js';
import { getActiveNpcEffects } from '../services/worldEventNpcService.js';
import { getAwayCompanions } from '../services/companionActivityService.js';
import { endSession, runDowntimeStage, retryHeldXpAwards } from '../services/sessionEndService.js';
// Loading it also registers the ACCOMPLISHED and COMPANION_PRESENCE handlers.
import '../services/experienceLogService.js';
import { plainAccount, tellAccount, withoutAwards } from '../services/experienceTellService.js';
import { readDowntimeChoice, downtimeRoster } from '../services/downtimeService.js';
import { processAbsenceEffects } from '../services/npcAgingService.js';
import { shouldCompress, compressMessageHistory, estimateTokens, calculateChronicleBudget, sliceTailByTokens, MAX_NOTES_TOKENS, MAX_MEMORIES_TOKENS } from '../utils/contextManager.js';
import { handleServerError, conflict } from '../utils/errorHandler.js';
import { acquireSessionLock, releaseSessionLock } from '../utils/sessionLocks.js';
import { getWeather } from '../services/weatherService.js';
import { TURN_SUFFIX_RE, refreshVitals, refreshWeather, vitalsBlock, weatherBlock } from '../services/liveStateService.js';
import { formatCraftingForPrompt } from '../services/craftingService.js';
// (Loading these services also fires their module-level
// registerMarkerHandler() calls — survival/weather/crafting handlers
// wire up at server boot regardless of import order.)
import { createDMSystemPrompt, formatMythicForPrompt, applyLeanTransforms, parsePlayerDiceInput, formatPlayerDiceDirective } from '../services/dmPromptBuilder.js';
// prompt-diet: the whole prompt is kept; each call is sent the rules its moment needs.
import { FULL_PROMPT, partyClasses, readSituation, shapePrompt, shapeTrace } from '../services/promptShapeService.js';
// SC-6.4d: recordTrial / useMythicPower / advanceTier / findLegendaryItemByName /
// advanceItemState no longer imported — MYTHIC_TRIAL / ITEM_AWAKEN / MYTHIC_SURGE
// handlers in mythicService.js own the calls.
import { getMythicStatus } from '../services/mythicService.js';
import { getAllCharacterPiety, formatPietyForPrompt } from '../services/pietyService.js';
// (Loading pietyService here also fires its module-level
// registerMarkerHandler('PIETY_CHANGE', ...) — SC-4 wired the dispatch
// path through the marker pipeline; the old detect-function call site
// in this file was removed.)
// SC-6.4c: FULFILL_WEIGHTS / spreadReputationRipple / spreadFactionStanding
// no longer imported here — PROMISE_FULFILLED handler in consequenceService.js
// owns those calls. calculatePriceModifier is still used for the merchant
// price-modifier path (~line 1969) so it stays.
import { calculatePriceModifier } from '../services/consequenceService.js';
import { getActiveQuests as getCharacterActiveQuests } from '../services/questService.js';
import { calculateEconomyModifiers, getItemEconomyMultiplier, recordTransaction, getBulkDiscount } from '../services/economyService.js';
import { getBaseForPrompt } from '../services/partyBaseService.js';
// SC-6.4c: addNotoriety no longer imported — NOTORIETY_GAIN/LOSS handlers
// in notorietyService.js own the calls (loading the module fires the
// module-level registerMarkerHandler registrations).
import { getNotorietyForPrompt } from '../services/notorietyService.js';
import { getProjectsForPrompt } from '../services/longTermProjectService.js';
// Old single-session "origin story" prelude builder removed in v1.0.44 —
// replaced wholesale by the prelude-forward character creator (see
// server/services/preludeArcService.js + client PreludeSetupWizard).

const router = express.Router();

// class-audit gap 8: class-feature markers whose results are told to the DM.
const CLASS_FEATURE_NOTE_KEYS = new Set(['HEROIC_REROLL', 'BEND_LUCK', 'TIDES_OF_CHAOS', 'TAMED_SURGE', 'HOUND_OF_ILL_OMEN', 'ACCURSED_SPECTER', 'FAITHFUL_SUMMONS']);

/**
 * Pick a starting day based on campaign description keywords.
 * Returns a day-of-year (1-365) in the matching season, or random if no match.
 * Harptos calendar seasons:
 *   Winter: days 1-61 (Hammer, Midwinter, Alturiak) + 336-365 (Nightal)
 *   Spring: days 62-152 (Ches, Tarsakh, Greengrass, Mirtul)
 *   Summer: days 153-243 (Kythorn, Flamerule, Midsummer, Eleasis)
 *   Autumn: days 244-335 (Eleint, Highharvestide, Marpenoth, Uktar, Feast of the Moon)
 */
function pickSeasonalStartDay(campaignDescription, startingLocationName) {
  const text = `${campaignDescription || ''} ${startingLocationName || ''}`.toLowerCase();

  const SEASON_RANGES = {
    winter: [[1, 61], [336, 365]],
    spring: [[62, 152]],
    summer: [[153, 243]],
    autumn: [[244, 335]]
  };

  const SEASON_KEYWORDS = {
    winter: ['winter', 'cold', 'frost', 'ice', 'snow', 'frozen', 'blizzard', 'icewind', 'dead of winter', 'deepwinter', 'frigid', 'chill'],
    summer: ['summer', 'heat', 'hot', 'scorching', 'desert', 'arid', 'swelter', 'blazing sun'],
    spring: ['spring', 'thaw', 'bloom', 'renewal', 'planting', 'melting'],
    autumn: ['autumn', 'fall', 'harvest', 'leaves', 'rotting', 'fading']
  };

  let matchedSeason = null;
  for (const [season, keywords] of Object.entries(SEASON_KEYWORDS)) {
    if (keywords.some(kw => text.includes(kw))) {
      matchedSeason = season;
      break;
    }
  }

  if (!matchedSeason) {
    return Math.floor(Math.random() * 365) + 1;
  }

  // Pick a random day within the matched season's ranges
  const ranges = SEASON_RANGES[matchedSeason];
  const possibleDays = [];
  for (const [start, end] of ranges) {
    for (let d = start; d <= end; d++) {
      possibleDays.push(d);
    }
  }
  return possibleDays[Math.floor(Math.random() * possibleDays.length)];
}

// Local AI status: is Ollama reachable, and is every role's model installed?
// The game has one provider — the local model (localModels.js / llm.js).
router.get('/llm-status', async (req, res) => {
  try {
    const status = await llm.checkStatus();
    res.json(status);
  } catch (error) {
    handleServerError(res, error, 'check local AI status');
  }
});

// Storytelling spend, out of character (pre-session meeting, settings): this
// month, the ceiling if one is set, and one session when ?sessionId= is given.
router.get('/spend', async (req, res) => {
  try {
    const sid = req.query.sessionId != null && req.query.sessionId !== '' ? Number(req.query.sessionId) : null;
    res.json(await spendSummary(Number.isFinite(sid) ? sid : null));
  } catch (error) {
    handleServerError(res, error, 'read storytelling spend');
  }
});

// The reply as it is written (kimi-integration): server-sent events, display
// only. The finished turn's response replaces whatever was shown.
router.get('/:sessionId/stream', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write(': open\n\n');
  const unsubscribe = subscribeVoice(req.params.sessionId, res);
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* closed */ } }, 15000);
  req.on('close', () => { clearInterval(ping); unsubscribe(); });
});

// Installed Ollama models (for the settings display).
router.get('/models', async (req, res) => {
  try {
    const models = await llm.listModels();
    res.json({ models });
  } catch (error) {
    handleServerError(res, error, 'list models');
  }
});

// Debug: View latest session data (for testing)
router.get('/debug/latest-session', async (req, res) => {
  try {
    const session = await dbGet(`
      SELECT id, character_id, title, model, status, created_at, messages, session_config
      FROM dm_sessions
      ORDER BY id DESC
      LIMIT 1
    `);

    if (!session) {
      return res.json({ message: 'No sessions found' });
    }

    const messages = safeParse(session.messages, []);
    const config = safeParse(session.session_config, {});

    res.json({
      id: session.id,
      title: session.title,
      model: session.model,
      status: session.status,
      created_at: session.created_at,
      openingNarrative: messages.find(m => m.role === 'assistant')?.content || null,
      systemPromptPreview: messages.find(m => m.role === 'system')?.content?.substring(0, 500) + '...',
      configSummary: {
        startingLocation: config.startingLocation?.name || 'Unknown',
        era: config.era?.id || 'default',
        campaignLength: config.campaignLength
      }
    });
  } catch (error) {
    handleServerError(res, error, 'fetch latest session');
  }
});

// Get active session for a character (including paused and completed but unclaimed)
router.get('/active/:characterId', async (req, res) => {
  try {
    // Check for active or paused session first
    let session = await dbGet(`
      SELECT * FROM dm_sessions
      WHERE character_id = ? AND (status = 'active' OR status = 'paused')
      ORDER BY created_at DESC LIMIT 1
    `, [req.params.characterId]);

    // If no active/paused, check for completed but unclaimed
    if (!session) {
      session = await dbGet(`
        SELECT * FROM dm_sessions
        WHERE character_id = ? AND status = 'completed' AND rewards_claimed = 0
        ORDER BY created_at DESC LIMIT 1
      `, [req.params.characterId]);
    }

    if (!session) return res.json({ session });

    // What the player was shown, and what they were being asked (audit B1).
    // The raw history, its DM notes and the pending rolls' DCs stay here.
    const { messages, transcript, play_log, session_config, rolling_summary: _summary, ...shown } = session;
    shown.display_messages = displayMessages({ messages, transcript, play_log });
    if (shown.rewards) shown.rewards = safeParse(shown.rewards, {});
    if (shown.game_start_day && shown.game_start_year) {
      shown.gameDate = dayToDate(shown.game_start_day, shown.game_start_year);
    }
    if (shown.status !== 'completed') {
      const cfg = safeParse(session_config, {});
      const dead = await deadCharacter(req.params.characterId);
      const offer = dead ? null : await getReactionOffer(session.id);
      const prompts = dead ? [] : await pendingRollPrompts(session.id, cfg, {
        first: offer ? [offerPrompt(offer)] : [],
        recharge: cfg.pendingRecharge ? () => offerBreathRecharge(session.id, req.params.characterId) : null,
      });
      const last = shown.display_messages.at(-1);
      const unseen = prompts.filter((p) => !(last?.role !== 'user' && last?.content?.includes(p)));
      if (unseen.length) shown.display_messages.push({ role: 'assistant', content: unseen.join('\n') });
      shown.turnState = await liveTurnState(session.id, cfg);
      shown.captive = (await captivity(session.character_id)) ? true : undefined;
      if (dead) {
        shown.goesOn = await storyGoesOn(session.id, req.params.characterId) || undefined;
        shown.characterDead = shown.goesOn ? fallenNotice(dead) : deathNotice(dead);
      }
    }

    res.json({ session: shown });
  } catch (error) {
    handleServerError(res, error, 'fetch active session');
  }
});

// Get session history for a character (claimed sessions)
router.get('/history/:characterId', async (req, res) => {
  try {
    const sessions = await dbAll(`
      SELECT id, title, setting, tone, status, summary, rewards, hp_change,
             new_location, new_quest, start_time, end_time, created_at
      FROM dm_sessions
      WHERE character_id = ? AND (status = 'completed' AND rewards_claimed = 1) AND history_cleared = 0
      ORDER BY created_at DESC
      LIMIT 20
    `, [req.params.characterId]);

    // Parse rewards JSON
    sessions.forEach(s => {
      if (s.rewards) s.rewards = safeParse(s.rewards, {});
    });

    res.json({ sessions });
  } catch (error) {
    handleServerError(res, error, 'fetch session history');
  }
});

// Get campaign continuity info - last session's config and recent summaries
router.get('/campaign-context/:characterId', async (req, res) => {
  try {
    // Get the character's persistent campaign config and campaign_id
    const character = await dbGet(`
      SELECT campaign_config, campaign_id FROM characters WHERE id = ?
    `, [req.params.characterId]);

    // Check if character has a campaign plan
    let campaignPlanInfo = null;
    if (character?.campaign_id) {
      const campaign = withLiveBuildState(await dbGet(
        'SELECT id, name, description, campaign_plan, starting_location, build_kind, build_state FROM campaigns WHERE id = ?',
        [character.campaign_id]
      ));
      if (campaign) {
        campaignPlanInfo = {
          campaignId: campaign.id,
          campaignName: campaign.name,
          campaignDescription: campaign.description,
          startingLocation: campaign.starting_location || null,
          // What is really there: 'failed' and 'building' are never "loaded".
          buildKind: campaign.build_kind || null,
          buildState: campaign.build_state || (campaign.campaign_plan ? 'ready' : 'none')
        };
        if (campaign.build_kind === 'rows') {
          campaignPlanInfo.questTitle = (await chapterView(campaign.id))?.chapter?.title || null;
        }
        if (campaign.campaign_plan) {
          const plan = safeParse(campaign.campaign_plan, null);
          if (plan) {
            campaignPlanInfo.questTitle = plan.main_quest?.title;
            campaignPlanInfo.themes = plan.themes || [];
          }
        }
      }
    }

    const campaignConfig = safeParse(character?.campaign_config, {});

    // Get the most recent completed session with its full config
    const lastSession = await dbGet(`
      SELECT id, title, setting, tone, summary, session_config,
             game_end_day, game_end_year, end_time
      FROM dm_sessions
      WHERE character_id = ? AND status = 'completed' AND rewards_claimed = 1
      ORDER BY created_at DESC
      LIMIT 1
    `, [req.params.characterId]);

    if (!lastSession) {
      // Return campaign config even without previous sessions
      return res.json({
        hasPreviousSessions: false,
        campaignConfig,
        campaignPlan: campaignPlanInfo
      });
    }

    // Get ALL session summaries for story context (no limit — memory is part of the fun)
    const recentSessions = await dbAll(`
      SELECT id, title, summary, game_start_day, game_start_year,
             game_end_day, game_end_year, end_time
      FROM dm_sessions
      WHERE character_id = ? AND status = 'completed' AND rewards_claimed = 1
      ORDER BY created_at DESC
    `, [req.params.characterId]);

    // Parse the session config from the last session
    let sessionConfig = {};
    try {
      sessionConfig = safeParse(lastSession.session_config, {});
    } catch (e) {
      sessionConfig = {};
    }

    res.json({
      hasPreviousSessions: true,
      lastSession: {
        id: lastSession.id,
        title: lastSession.title,
        setting: lastSession.setting,
        summary: lastSession.summary,
        gameEndDay: lastSession.game_end_day,
        gameEndYear: lastSession.game_end_year,
        endTime: lastSession.end_time
      },
      sessionConfig: {
        era: sessionConfig.era,
        startingLocation: sessionConfig.startingLocation,
        campaignLength: sessionConfig.campaignLength,
        customConcepts: sessionConfig.customConcepts
      },
      // Character's persistent campaign config (takes priority over session config)
      campaignConfig,
      campaignPlan: campaignPlanInfo,
      recentSummaries: recentSessions.map(s => ({
        id: s.id,
        title: s.title,
        summary: s.summary
      })).reverse() // Chronological order for story context
    });
  } catch (error) {
    handleServerError(res, error, 'get campaign context');
  }
});

// Get a specific session
router.get('/:sessionId', async (req, res) => {
  try {
    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [req.params.sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    // The prompt, the DM's markers and what is pending (a number to beat, whether somebody
    // lies) stay on the server, as on the page's own route (roleplaying-systems-review).
    const messages = safeParse(session.messages, []);
    for (const held of ['messages', 'transcript', 'play_log', 'session_config', 'rolling_summary']) delete session[held];
    if (session.rewards) session.rewards = safeParse(session.rewards, {});
    // Display copy for a reloaded session (marker-strip fix, 2026-11-23):
    // the stored history keeps the DM's markers on purpose, so this copy
    // goes out instead, with markers stripped from the DM's turns.
    session.display_messages = (Array.isArray(messages) ? messages : [])
      .filter((m) => m && m.role !== 'system')
      .map((m) => (m.role === 'assistant' ? { ...m, content: stripMarkers(m.content) } : m));
    res.json({ session });
  } catch (error) {
    handleServerError(res, error, 'fetch session');
  }
});

// Start a new DM session
router.post('/start', async (req, res) => {
  try {
    let {
      characterId,
      startingLocation,
      era,
      arrivalHook,
      customConcepts,
      campaignLength,
      customNpcs,
      bankDeals = [],  // optional array of { profession, location } — NPC-bank handoff
      leanPrompt,  // boolean — diagnostic override, strips MECHANICAL MARKERS for prose-quality testing
      continueCampaign,  // If true, pull config from last session
      previousSessionSummaries  // Array of summaries to include in context
    } = req.body;

    // The dead do not set out again (audit W5).
    const dead = await deadCharacter(characterId);
    if (dead) return res.status(409).json(deadCharacterBody(dead));

    // An heir not grown yet, or levels taken back: those come first (level-up-systems-review).
    const owed = await levelsOwed(characterId);
    if (owed) return res.status(409).json({ error: owed.says, levelsOwed: owed });

    // The page names the people it wants; what they want and hide is read here, never sent to it.
    if (Array.isArray(customNpcs) && customNpcs.length) {
      const ids = customNpcs.map((n) => Number(n?.id)).filter(Boolean);
      customNpcs = ids.length ? await dbAll(`SELECT * FROM npcs WHERE id IN (${ids.map(() => '?').join(',')})`, ids) : [];
    }

    // Check for existing active or paused DM session
    const existingSession = await dbGet(`
      SELECT id FROM dm_sessions
      WHERE character_id = ? AND (status = 'active' OR status = 'paused')
    `, [characterId]);

    if (existingSession) {
      return res.status(400).json({
        error: 'Character already has an active or paused DM session',
        sessionId: existingSession.id
      });
    }

    // Check for unclaimed DM session
    const unclaimedSession = await dbGet(`
      SELECT id FROM dm_sessions
      WHERE character_id = ? AND status = 'completed' AND rewards_claimed = 0
    `, [characterId]);

    if (unclaimedSession) {
      return res.status(400).json({
        error: 'Character has unclaimed rewards from a previous session',
        sessionId: unclaimedSession.id
      });
    }

    // Check for active time-based adventure
    const activeAdventure = await dbGet(`
      SELECT id FROM adventures
      WHERE character_id = ? AND (status = 'active' OR status = 'completed')
    `, [characterId]);

    if (activeAdventure) {
      return res.status(400).json({
        error: 'Character is currently on a time-based adventure. Complete or cancel it first.',
        adventureId: activeAdventure.id
      });
    }

    // Get character data
    const character = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
    if (!character) {
      return res.status(404).json({ error: 'Character not found' });
    }

    // S1 campaign gate (2026-11-17): play requires a campaign. Refuse before
    // anything is assembled or written — no session row, no world context, no
    // clock sync, no model call. Creation still never sets campaign_id; the
    // player joins through the existing New Campaign / attach flow.
    const campaignGate = await campaignForCharacter(character.id);
    if (campaignGate.campaignId == null) {
      return res.status(409).json(campaignRequiredBody(character.id));
    }
    // A campaign that failed to build, or is still building, does not open Play.
    const notBuilt = await buildRefusal(campaignGate.campaignId, character.id);
    if (notBuilt) return res.status(409).json(notBuilt);

    // Experience an earlier session's end could not pay is paid now, once, and read back below.
    // A payment that fails again waits for the next start and never blocks this one.
    const heldXp = await retryHeldXpAwards(character.id);
    if (heldXp.some(r => r.status === 'complete')) {
      Object.assign(character, await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]));
    }

    // Whoever has a level coming takes it, by their own choice; a condition whose day has passed is broken (companions-systems-review).
    await settleCompanionLevels(character.id).catch((e) => console.error('[company] levels were not settled (non-fatal):', e.message));
    await lapseTerms(character.id).catch((e) => console.error('[company] conditions were not looked at (non-fatal):', e.message));

    // Get active companions for this character
    const companions = await dbAll(`
      SELECT c.*, c.inventory as companion_inventory, c.gold_gp, c.gold_sp, c.gold_cp, c.equipment,
             c.alignment, c.faith, c.lifestyle, c.ideals, c.bonds, c.flaws,
             c.armor_class, c.speed as companion_speed, c.subrace as companion_subrace, c.background as companion_background,
             n.name, n.nickname, n.race, n.gender, n.age, n.occupation,
             n.stat_block, n.cr, n.ac, n.hp, n.speed, n.ability_scores as npc_ability_scores,
             n.skills as npc_skills, c.skill_proficiencies, c.archetype_key,
             n.avatar, n.personality_trait_1, n.personality_trait_2, n.voice, n.mannerism,
             n.motivation, n.background_notes, n.relationship_to_party,
             cb.mood as companion_mood, cb.mood_cause as companion_mood_cause,
             cb.mood_intensity as companion_mood_intensity,
             cb.loyalty as companion_loyalty,
             cb.loyalty_events as companion_loyalty_events
      FROM companions c
      JOIN npcs n ON c.npc_id = n.id
      LEFT JOIN companion_backstories cb ON cb.companion_id = c.id
      WHERE c.recruited_by_character_id = ? AND c.status = 'active'
    `, [characterId]);

    // Phase 5.6: attach progression snapshot to each class-based companion so
    // the DM prompt can surface their theme abilities + ancestry feats.
    // Lazy-backfill + silent failure — a progression hiccup must not block a
    // session start.
    // Some ancestry feats change a species trait's uses in the prompt line.
    character.ancestry_feat_names = await ancestryFeatNames(character.id);
    for (const c of companions) c.ancestry_feat_names = await ancestryFeatNames(c.id, 'companion');

    for (const c of companions) {
      if (c.progression_type !== 'class_based') continue;
      try {
        // Real character sheet: backfill generated ability scores + skill
        // proficiencies for companions recruited before sheets existed
        // (or with the old flat-10 placeholder). Refresh the in-memory row
        // so THIS session's prompt renders the real sheet, not the stale one.
        const sheet = await ensureCompanionSheet(c.id);
        if (sheet?.generated) {
          c.companion_ability_scores = JSON.stringify(sheet.abilityScores);
          c.skill_proficiencies = JSON.stringify(sheet.skills);
          if (sheet.archetypeKey) c.archetype_key = sheet.archetypeKey;
        }
        await ensureCompanionProgressionInitialized(c.id);
        c.progression = await getCompanionProgression(c.id);
      } catch (e) {
        console.error(`Error fetching companion progression for ${c.id}:`, e);
      }
    }

    // Get pending downtime narratives for this character
    let pendingNarratives = [];
    try {
      pendingNarratives = safeParse(character.pending_downtime_narratives, []);
    } catch (e) {
      pendingNarratives = [];
    }

    // Extract used NPC names from past sessions to avoid reuse
    let usedNames = [];
    try {
      // First, check if we have names in campaign_config
      const campaignConfig = safeParse(character.campaign_config, {});
      if (campaignConfig.usedNames && Array.isArray(campaignConfig.usedNames)) {
        usedNames = [...campaignConfig.usedNames];
      }

      // Also extract from recent session messages if we need more context
      if (usedNames.length < 10) {
        const recentSessions = await dbAll(`
          SELECT messages FROM dm_sessions
          WHERE character_id = ? AND status = 'completed'
          ORDER BY created_at DESC LIMIT 5
        `, [characterId]);

        for (const sess of recentSessions) {
          try {
            const messages = safeParse(sess.messages, []);
            // Look for proper nouns in assistant messages (simple heuristic)
            for (const msg of messages) {
              if (msg.role === 'assistant') {
                // Match patterns like "Name says", "Name nods", etc.
                const nameMatches = msg.content.match(/\b([A-Z][a-z]{2,12})\b(?:\s+(?:says?|asks?|nods?|smiles?|grins?|replies?|responds?|turns?|looks?|whispers?))/g);
                if (nameMatches) {
                  for (const match of nameMatches) {
                    const name = match.split(/\s+/)[0];
                    // Filter out common non-names
                    const nonNames = ['You', 'The', 'Your', 'She', 'He', 'They', 'It', 'This', 'That', 'What', 'When', 'Where', 'Which', 'There'];
                    if (!nonNames.includes(name) && !usedNames.includes(name)) {
                      usedNames.push(name);
                    }
                  }
                }
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      // Deduplicate — no cap, store all names
      usedNames = [...new Set(usedNames)];
    } catch (e) {
      console.error('Error extracting used names:', e);
      usedNames = [];
    }

    // Xanathar names: deal a hand of unused bank names for new NPCs.
    // Best-effort: a failed deal never blocks session start.
    let availableNames = [];
    try {
      availableNames = await dealAvailableNames({ usedNames, dbAll });
    } catch (e) {
      console.error('[xanathar-names] deal failed:', e?.message || e);
      availableNames = [];
    }

    // Get active story threads to include in session context
    let storyThreadsContext = '';
    try {
      storyThreadsContext = await formatThreadsForAI(characterId, 5) || '';
    } catch (e) {
      console.error('Error fetching story threads:', e);
    }

    // Get narrative queue items (quest progress, companion reactions, etc.)
    let narrativeQueueContext = null;
    let narrativeQueueItemIds = [];
    try {
      const narrativeContext = await getNarrativeContextForSession(characterId);
      if (narrativeContext && narrativeContext.formattedContext) {
        narrativeQueueContext = narrativeContext.formattedContext;
        narrativeQueueItemIds = narrativeContext.narrativeQueueItems.map(item => item.id);
      }
    } catch (e) {
      console.error('Error fetching narrative queue:', e);
    }

    // A row-built campaign is read from its rows, current chapter only; the old
    // plan text is never read for it. Older campaigns read their plan as before.
    const rowBuilt = await isRowBuilt(character.campaign_id);
    if (rowBuilt) await syncLedger(character.campaign_id).catch((e) => console.error('[recall] capture failed:', e.message));
    const chapterBlock = rowBuilt ? await chapterPromptBlock(character.campaign_id, { opening: true }) : '';
    if (rowBuilt) {
      startingLocation = (await startingPlace(character.campaign_id)) || startingLocation;
      era = null;
    }

    // Get campaign plan summary if character has a campaign
    let campaignPlanSummary = null;
    if (character.campaign_id && !rowBuilt) {
      try {
        campaignPlanSummary = await getPlanSummaryForSession(character.campaign_id);
      } catch (e) {
        console.error('Error fetching campaign plan:', e);
      }
    }

    // Gather living world state for DM context (all queries in parallel)
    let worldState = null;
    if (character.campaign_id) {
      try {
        const [characterWorldView, npcRelationships, discoveredLocations, activeFactions, visibleEvents] = await Promise.all([
          getCharacterWorldView(characterId),
          getCharacterRelationshipsWithNpcs(characterId),
          getDiscoveredLocations(character.campaign_id),
          getActiveFactions(character.campaign_id),
          getEventsVisibleToCharacter(characterId)
        ]);

        worldState = {
          factionStandings: characterWorldView?.faction_standings || [],
          knownFactionGoals: characterWorldView?.known_faction_goals || [],
          visibleEvents: visibleEvents || [],
          npcRelationships: npcRelationships || [],
          discoveredLocations: discoveredLocations || [],
          activeFactions: activeFactions || [],
          currentGameDay: (await getClock(character.campaign_id ?? null)).dayOfYear,
          activeQuests: []
        };
      } catch (e) {
        console.error('Error gathering world state for session:', e);
      }
    }

    // P1-C: campaign_notes / character_memories grow without bound on disk.
    // Slice to the recent tail at render time so session-start prompt size
    // stays bounded no matter how long the campaign runs.
    const campaignNotes = sliceTailByTokens(character.campaign_notes || '', MAX_NOTES_TOKENS);
    const characterMemories = sliceTailByTokens(character.character_memories || '', MAX_MEMORIES_TOKENS);

    // Get story chronicle context (canon facts for AI prompt)
    let chronicleContext = '';
    if (character.campaign_id) {
      try {
        // Build hints from current session context
        const hints = {
          location: startingLocation?.name || null,
          npcs: [],
          quests: []
        };
        // Extract NPC names from world state relationships
        if (worldState?.npcRelationships) {
          hints.npcs = worldState.npcRelationships.slice(0, 30).map(r => r.npc_name).filter(Boolean);
        }

        // Calculate adaptive token budget
        const estimatedPromptTokens = estimateTokens(JSON.stringify(worldState || '') + campaignNotes + characterMemories);
        const chronicleBudget = calculateChronicleBudget(estimatedPromptTokens, 0);

        const chronicleResult = await getRelevantContext(characterId, character.campaign_id, hints, chronicleBudget);
        chronicleContext = chronicleResult.context || '';
        if (chronicleResult.factsIncluded > 0) {
          console.log(`Story chronicle: ${chronicleResult.factsIncluded}/${chronicleResult.totalFacts} facts included (budget: ${chronicleBudget} tokens)`);
        }
      } catch (e) {
        console.error('Error fetching chronicle context:', e);
      }
    }

    // Sync any deaths from canon facts that weren't propagated to NPC lifecycle.
    // Deliberately still ON during the Phase 1.2 scale-back: this is a canon
    // reconciler, not world simulation. Disabling it would let an NPC the
    // chronicle records as dead reappear alive in the DM prompt.
    if (FEATURE_FLAGS.NPC_DEATH_SYNC && character.campaign_id) {
      try {
        await syncDeathsFromCanonFacts(character.campaign_id);
      } catch (e) {
        console.error('Error syncing deaths from canon facts:', e);
      }
    }

    // NPC-bank handoff: deal requested bank NPCs into this session's
    // known people, before the prompt is built. Best-effort: a failed
    // deal never blocks session start. Dealt rows join customNpcs, so
    // the backfill, prompt, sessionConfig, and selectedNpcIds below all
    // see them with no other route changes.
    if (Array.isArray(bankDeals) && bankDeals.length) {
      try {
        const handoff = await dealSessionNpcs({ bankDeals, existingNpcs: customNpcs || [] });
        if (Array.isArray(customNpcs)) {
          customNpcs.push(...handoff.npcs.filter((n) => !(customNpcs || []).some((e) => e && e.id === n.id)));
        } else {
          customNpcs = handoff.npcs;
        }
      } catch (e) {
        console.error('[npc-bank] handoff failed:', e?.message || e);
      }
    }

    // ──────────── PARALLEL CONTEXT ASSEMBLY (v1.0.36) ────────────
    // Previously the context-gathering block was 15+ sequential awaits totalling
    // ~150-300ms. All of these reads are independent — Promise.all collapses the
    // latency to the slowest single fetch (~30-50ms).
    //
    // Ordering we still enforce:
    //   Phase A — worldState-filling reads (NPC convs, NPC events, quests) +
    //             awayCompanions. Parallel internally.
    //   Phase B — mood/absence mutations. Parallel internally, but must
    //             complete before any subsequent read that depends on them.
    //             (In practice nothing after this block reads moods/dispositions
    //             until the prompt is built, so this is a safety precaution.)
    //   Phase C — all remaining independent reads, parallel.

    // Phase A — parallel reads that fill worldState
    const campaignId = character.campaign_id;
    const worldStateFills = campaignId && worldState
      ? [
          getConversationsForCharacter(characterId).catch(e => {
            console.error('Error fetching NPC conversations:', e); return null;
          }),
          getActiveNpcEffects(campaignId).catch(e => {
            console.error('Error fetching NPC event effects:', e); return null;
          }),
          getCharacterActiveQuests(characterId).catch(e => {
            console.error('Error fetching active quests:', e); return null;
          })
        ]
      : [Promise.resolve(null), Promise.resolve(null), Promise.resolve(null)];

    const awayCompanionsPromise = getAwayCompanions(characterId).catch(e => {
      console.error('Error fetching away companions:', e); return [];
    });

    const [npcConversations, npcEventEffects, activeQuestsRaw, awayCompanions] = await Promise.all([
      ...worldStateFills,
      awayCompanionsPromise
    ]);

    if (worldState) {
      if (npcConversations) worldState.npcConversations = npcConversations;
      if (npcEventEffects) worldState.npcEventEffects = npcEventEffects;
      // A row-built campaign's quests are in its chapter block, live every turn.
      if (activeQuestsRaw && !rowBuilt) {
        // Enrich active quests with faction names using already-loaded worldState
        for (const q of activeQuestsRaw) {
          if (q.source_type === 'faction' && q.source_id) {
            const faction = worldState.activeFactions?.find(f => f.id === q.source_id);
            q.faction_name = faction?.name || null;
          }
          if (q.quest_type === 'faction_conflict' && q.rewards) {
            const agg = worldState.activeFactions?.find(f => f.id === q.rewards.aggressor_faction_id);
            const def = worldState.activeFactions?.find(f => f.id === q.rewards.defender_faction_id);
            q.rewards.aggressor_faction_name = agg?.name || null;
            q.rewards.defender_faction_name = def?.name || null;
          }
        }
        worldState.activeQuests = activeQuestsRaw;
      }
    }

    // Phase B — mutations (decay companion moods + NPC dispositions). Parallel
    // since they touch different tables.
    //
    // Phase 1.2: each is gated independently so one can be re-enabled without
    // the other. Both off for MVP — with the living-world tick static, decaying
    // moods and dispositions here would be the only thing still moving.
    if (character.game_day) {
      const agingWork = [];
      if (FEATURE_FLAGS.COMPANION_MOOD_DECAY) {
        agingWork.push(
          decayMoods(characterId, character.game_day).catch(e => {
            console.error('Error decaying companion moods:', e);
          })
        );
      }
      if (FEATURE_FLAGS.NPC_AGING) {
        agingWork.push(
          processAbsenceEffects(characterId, character.game_day).catch(e => {
            console.error('Error processing NPC absence effects:', e);
          })
        );
      }
      if (agingWork.length > 0) await Promise.all(agingWork);
    }

    // Phase C — remaining independent reads. Also dedupes the weather fetch
    // (previously fetched twice — once for weatherContext, once for
    // survivalContext).
    const [
      weatherSnapshot,
      craftingContextResult,
      mythicStatusResult,
      pietyRowsResult,
      partyBaseContextResult,
      notorietyContextResult,
      projectsContextResult,
      chronicleSummariesResult,
      campaignRollupResult,
      progression,
      nicknameResolutionsResult
    ] = await Promise.all([
      campaignId
        ? getWeather(campaignId).catch(e => { console.error('Error fetching weather:', e); return null; })
        : Promise.resolve(null),
      campaignId
        ? formatCraftingForPrompt(characterId).catch(e => { console.error('Error formatting crafting:', e); return ''; })
        : Promise.resolve(''),
      getMythicStatus(characterId).catch(e => { console.error('Error fetching mythic:', e); return null; }),
      getAllCharacterPiety(characterId).catch(e => { console.error('Error fetching piety:', e); return []; }),
      getBaseForPrompt(characterId, campaignId).then(r => r || '').catch(e => { console.error('Error base:', e); return ''; }),
      getNotorietyForPrompt(characterId, campaignId).then(r => r || '').catch(e => { console.error('Error notoriety:', e); return ''; }),
      getProjectsForPrompt(characterId, campaignId).then(r => r || '').catch(e => { console.error('Error projects:', e); return ''; }),
      campaignId
        ? getSessionSummariesForPrompt(campaignId, characterId).catch(e => { console.error('Error chronicle summaries:', e); return []; })
        : Promise.resolve([]),
      // Phase 4 — the compressed half of campaign history. Pairs with the
      // verbatim chronicles above; see rollUpOldChronicles.
      campaignId
        ? getCampaignRollup(campaignId, characterId).catch(e => { console.error('Error chronicle rollup:', e); return null; })
        : Promise.resolve(null),
      getCharacterProgression(characterId).catch(e => { console.error('Error progression primary:', e); return null; }),
      (Array.isArray(customNpcs) && customNpcs.length > 0)
        ? resolveNicknamesForNpcBatch(characterId, customNpcs.map(n => n?.id).filter(Boolean)).catch(e => {
            console.error('Error resolving nicknames:', e); return null;
          })
        : Promise.resolve(null)
    ]);

    // Synchronous formatting from the fetched data
    // Weather, shelter, food and water: one block, replaced every turn (liveStateService).
    const weatherContext = await weatherBlock(character, weatherSnapshot);

    const craftingContext = craftingContextResult;
    const partyBaseContext = partyBaseContextResult;
    const notorietyContext = notorietyContextResult;
    const projectsContext = projectsContextResult;
    const chronicleSummaries = chronicleSummariesResult;
    const campaignRollup = campaignRollupResult;
    const nicknameResolutions = nicknameResolutionsResult;

    let mythicContext = '';
    if (mythicStatusResult && mythicStatusResult.tier > 0) {
      mythicContext = formatMythicForPrompt(mythicStatusResult, character);
    }
    // Piety prompt injection (Phase 3 SC-4 gap fix). Surfaces every
    // deity the character has piety with, regardless of mythic tier —
    // characters can earn piety pre-mythic. The formatter returns
    // empty string for an empty array; we wrap with the section
    // header only when there's content to inject.
    const pietyBody = formatPietyForPrompt(pietyRowsResult);
    const pietyContext = pietyBody
      ? `=== PIETY ===\n${pietyBody}\n\nReference unlocked piety abilities (3/10/25/50 thresholds) when relevant. The character's deity may answer prayers or send subtle signs at higher tiers.`
      : '';
    // ──────────── END PARALLEL CONTEXT ASSEMBLY ────────────

    // DM System Part 1 — backfill-on-appearance (Zach 2026-10-19): NPCs that
    // predate the complexity system get their tier rolled the next time they
    // appear — the SYSTEM rolls, never the AI. Covers this session's custom
    // NPCs plus active companions' NPC rows (companion agenda content
    // deferred at recruitment completes here). Agenda fields are merged into
    // the customNpc objects so buildAgendaPromptBlock can actually see them.
    // Best-effort throughout: nothing here may block session start.
    try {
      const agendaLlmCall = async (prompt) => loggedChat(
        { call_purpose: 'npc_agenda_backfill', prompt_builder: 'dmSession_route', session_id: null },
        'You generate hidden agendas for NPCs in a D&D campaign. Respond with JSON only.',
        [{ role: 'user', content: prompt }],
        3, 'generation'
      );
      const backfillIds = new Set();
      for (const n of (Array.isArray(customNpcs) ? customNpcs : [])) {
        if (n?.id) backfillIds.add(n.id);
      }
      for (const c of (companions || [])) {
        if (c?.npc_id) backfillIds.add(c.npc_id);
      }
      for (const npcId of backfillIds) {
        try {
          await ensureComplexityTier(npcId);
          await ensureAgendaContent(npcId, agendaLlmCall);
          await ensureNpcProfession(npcId);
        } catch (e) {
          console.error(`[npc-complexity] backfill failed for npc ${npcId}:`, e?.message || e);
        }
      }
      for (const n of (Array.isArray(customNpcs) ? customNpcs : [])) {
        if (!n?.id) continue;
        const fresh = await dbGet(
          'SELECT complexity_tier, hidden_agenda, agenda_status, what_they_want_from_pc, disposition_json, profession_key, mastery_tier, archetype_key, gup_specific, gup_unique FROM npcs WHERE id = ?',
          [n.id]
        );
        if (fresh) Object.assign(n, fresh);
      }
    } catch (e) {
      console.error('[npc-complexity] backfill block failed:', e?.message || e);
    }

    // The engine holds secrets in a row-built campaign, and reveals them. Nobody picked
    // for the session brings one into the prompt from their own row.
    if (rowBuilt && Array.isArray(customNpcs)) for (const n of customNpcs) if (n) Object.assign(n, { secret: null, hidden_agenda: null });

    // The year picks which book's account of a god the DM is given.
    const faithYear = sessionYear({
      rowBuilt,
      clockYear: (await getClock(character.campaign_id)).year,
      eraYears: era?.years,
      planYear: campaignPlanSummary?.campaign_metadata?.year,
      characterYear: character.game_year
    });

    const vestige = await vestigePrompt(character.id).catch((e) => { console.error('[vestige] its prompt block failed:', e.message); return ''; });

    // Build session config with the custom Forgotten Realms context
    const sessionConfig = {
      vestige,
      sessionYear: faithYear,
      startingLocation,
      era,
      arrivalHook,
      customConcepts,
      campaignLength,
      customNpcs,
      nicknameResolutions,
      companions,
      awayCompanions,
      pendingDowntimeNarratives: pendingNarratives,
      continueCampaign: continueCampaign || false,
      previousSessionSummaries: previousSessionSummaries || [],
      campaignNotes,
      characterMemories,
      usedNames,
      availableNames,
      storyThreadsContext,
      narrativeQueueContext,
      narrativeQueueItemIds,
      worldState,
      campaignPlanSummary,
      chapterBlock,
      chronicleContext,
      chronicleSummaries,
      campaignRollup,
      weatherContext,
      craftingContext,
      mythicContext,
      pietyContext,
      partyBaseContext,
      notorietyContext,
      projectsContext,
      progression
    };

    // The local model must be reachable, with its model installed.
    const llmStatus = await llm.checkStatus();
    if (!llmStatus.available) {
      return res.status(503).json({
        error: "Your Dungeon Master isn't ready",
        details: llmStatus.error
      });
    }

    const meeting = await agreedFor(characterId);
    let result;
    {
      // gameplay-systems-review: the life before, and the player's journal, for the DM to read.
      const lived = await Promise.all([storyBlock(characterId, character.campaign_id), journalBlock(characterId, character.campaign_id)])
        .catch((e) => { console.error('[story] the life before was not read (non-fatal):', e.message); return []; });
      const systemPrompt = [createDMSystemPrompt(character, sessionConfig), ...lived.filter(Boolean)].join('\n\n');

      // Build opening prompt (simplified version of what Ollama does internally)
      const charName = character.nickname || character.name.split(' ')[0];
      const location = startingLocation;

      let openingPrompt;

      // Check if continuing from a previous session
      const isContinuing = continueCampaign && previousSessionSummaries && previousSessionSummaries.length > 0;
      // Prefer richer chronicle summary over dm_sessions summary
      const lastChronicle = chronicleSummaries.length > 0 ? chronicleSummaries[chronicleSummaries.length - 1] : null;
      const lastSessionSummary = isContinuing
        ? (lastChronicle?.summary || previousSessionSummaries[previousSessionSummaries.length - 1]?.summary)
        : null;

      // Detect imported mid-progress campaigns: the plan has session_continuity,
      // meaning the campaign is already underway even if this character has no prior sessions
      const isImportedMidProgress = campaignPlanSummary?.session_continuity
        && (campaignPlanSummary?.campaign_metadata || campaignPlanSummary?.dm_directives);

      if (isImportedMidProgress && !isContinuing) {
        // Imported mid-progress campaign, character's first session in the system.
        // Use session_continuity from plan to pick up where the external campaign left off.
        const currentLoc = character.current_location || 'their current location';
        const sc = campaignPlanSummary.session_continuity;
        const currentState = sc.current_state
          ? (typeof sc.current_state === 'string' ? sc.current_state : JSON.stringify(sc.current_state))
          : '';
        const immediateCtx = sc.immediate_context
          ? (typeof sc.immediate_context === 'string' ? sc.immediate_context : JSON.stringify(sc.immediate_context))
          : '';

        openingPrompt = `Continue this imported campaign! This campaign was previously played externally and is now continuing in this system. DO NOT start from the beginning — the story is already in progress.

CURRENT SITUATION: ${currentState}${immediateCtx ? `\n\nIMMEDIATE CONTEXT: ${immediateCtx}` : ''}

The character ${charName} is currently at ${currentLoc}. Pick up the story from the CURRENT CAMPAIGN STATE described in the campaign plan. Write in second person ("you see", "you hear"). Do not speak dialogue for the player character. Set a scene that flows naturally from where the story left off — do NOT recap the entire backstory, just establish the current moment and present the player with an engaging situation.`;
      } else {
        const locationDesc = location ? `${location.name}` : 'the Forgotten Realms';
        if (isContinuing && lastSessionSummary) {
          openingPrompt = `Continue the adventure! This is a CONTINUATION from the previous session. Here's what happened last time:\n\n${lastSessionSummary}\n\nCRITICAL - HONOR SPECIFIC PLANS: If the summary mentions ANY specific plans, decisions, or timing the party made (like "agreed to leave at dawn", "planned to depart before sunrise", "decided to meet someone at midnight"), you MUST start the scene at EXACTLY that moment. Do NOT skip past their plans or change the timing they chose. The player made those decisions - respect them.\n\nPick up the story from where it left off. Write in second person ("you see", "you hear"). Do not speak dialogue for the player character. Do NOT recap - just continue the narrative from the last situation.`;
        } else {
          openingPrompt = `Begin the adventure! Set the scene in ${locationDesc}. Write in second person ("you see", "you hear"). Do not speak dialogue for the player character. Describe where ${charName} is and what they observe. Present an engaging situation.`;
        }
      }

      // recall-in-play: a row-built campaign with sessions behind it is never begun again.
      if (rowBuilt && await dbGet("SELECT 1 AS ok FROM campaign_events WHERE campaign_id = ? AND type = 'session_ended' LIMIT 1", [character.campaign_id])) {
        openingPrompt = `Continue the adventure! This campaign is already under way. Start where the party is now, ${startingLocation?.name || 'where they were'}. The engine's record of the chapter and the past is the truth: what it lists as finished is over, so do not offer it, start it or play it again. Write in second person ("you see", "you hear"). Do not speak dialogue for the player character.${lastSessionSummary ? `\n\nHonor any plans, decisions or timing the party made last time: start at exactly that moment.\n\nWhat happened last time, where the record does not say otherwise:\n${lastSessionSummary}` : ''}`;
      }

      // Where the meeting before play agreed to begin, and what days have gone by since.
      const agreedOn = agreedWords(meeting?.agreed);
      if (agreedOn) openingPrompt += `\n\n${agreedOn} Open at that point, told as the story.`;
      openingPrompt += '\n\nThe player has just been through what happened before, outside the story: do not go over it again.';

      // Lean prompt: strips MECHANICAL MARKERS.
      // Applied per-call only — the FULL prompt is what we store in messages[0]
      // so toggling lean off later restores all rules.
      // prompt-diet: an opening has no scene to read yet, so only the rules of classes nobody has are left out.
      const opening = { ...FULL_PROMPT, classes: await partyClasses(characterId).catch(() => null), reasons: ['session_start'] };
      const shapedOpening = shapePrompt(systemPrompt, opening);
      // Hit points are not in the character sheet: the live block carries them here too. The stored prompt keeps none.
      const apiSystemPrompt = (leanPrompt ? applyLeanTransforms(shapedOpening) : shapedOpening)
        + await vitalsBlock(characterId, { conditions: true }).catch((e) => { console.error('[live-state] opening vitals failed (non-fatal):', e.message); return ''; });

      // Phase 4a SC-4a.1 — wrap with the call logger. session_id isn't
      // known yet (the dm_sessions row gets inserted right after this
      // call; turn_number = 0 for the opening turn).
      const wrappedStart = await wrapLlmCallWithId(
        {
          character_id: character?.id,
          campaign_id: character?.campaign_id,
          turn_number: 0,
          prompt_builder: 'dmPromptBuilder',
          call_purpose: 'session_start',
          system_prompt: apiSystemPrompt,
          user_message: openingPrompt,
          metadata: { lean_prompt: !!leanPrompt, prompt_shape: shapeTrace(systemPrompt, shapedOpening, opening) }
        },
        (chatOptions) => llm.startSession(apiSystemPrompt, openingPrompt, 'dm', { ...chatOptions, purpose: 'session_start' })
      );
      const startResult = wrappedStart.result;
      const __sessionStartLogId = wrappedStart.logId;
      // Restore the full prompt as the persisted system message regardless
      // of which variant we sent to the API this turn.
      if (startResult.messages?.[0]?.role === 'system') {
        startResult.messages[0] = { role: 'system', content: systemPrompt };
      }
      result = {
        systemPrompt,
        openingNarrative: startResult.response,
        model: startResult.model,
        messages: startResult.messages
      };
    }

    // Create the session in the database
    const locationName = startingLocation?.name || 'Unknown Location';

    const title = `${character.nickname || character.name} in ${locationName}`;

    // Get character's current in-game date for session tracking
    // Prioritize the selected era's year - the player explicitly chose this era for the session
    // For first-ever sessions, pick a narrative-appropriate starting day based on campaign description
    // For imported mid-progress campaigns, use the character's existing game_day (don't randomize)
    const priorSessions = await dbGet('SELECT COUNT(*) as count FROM dm_sessions WHERE character_id = ?', [characterId]);
    const isFirstSession = !priorSessions || priorSessions.count === 0;
    const planHasSessionContinuity = campaignPlanSummary?.session_continuity
      && (campaignPlanSummary?.campaign_metadata || campaignPlanSummary?.dm_directives);
    let gameStartDay;
    const builtClock = rowBuilt ? await getClock(character.campaign_id) : null;
    if (builtClock) {
      // One year source: the campaign record set this clock when it was built.
      gameStartDay = builtClock.dayOfYear;
    } else if ((isFirstSession && !planHasSessionContinuity) || !character.game_day) {
      // Pick season-appropriate start day based on campaign description keywords
      let campaignDesc = '';
      let campLocationName = '';
      if (character.campaign_id) {
        const camp = await dbGet('SELECT description, starting_location FROM campaigns WHERE id = ?', [character.campaign_id]);
        campaignDesc = camp?.description || '';
        campLocationName = camp?.starting_location || '';
      }
      gameStartDay = pickSeasonalStartDay(campaignDesc, campLocationName);
    } else {
      gameStartDay = character.game_day;
    }
    let gameStartYear = 1492; // Default fallback

    if (builtClock) {
      gameStartYear = builtClock.year;
    } else if (era && era.years) {
      // Parse year from era.years (e.g., "1271 DR", "1350-1370 DR")
      const yearMatch = era.years.match(/^(\d+)/);
      if (yearMatch) {
        gameStartYear = parseInt(yearMatch[1], 10);
      }
    } else if (campaignPlanSummary?.campaign_metadata?.year) {
      // Use year from imported campaign plan metadata
      gameStartYear = campaignPlanSummary.campaign_metadata.year;
    } else if (character.game_year && character.game_year !== 1492) {
      // Use character's year only if they have a non-default year (from previous sessions)
      gameStartYear = character.game_year;
    }
    // Phase 0: sync the unified campaign clock to the session's start
    // date, forward-only (era/flashback starts keep session-local dates
    // and never drag the world clock backward).
    try {
      const cid = character.campaign_id ?? null;
      const clk = await getClock(cid);
      if (gameStartYear > clk.year || (gameStartYear === clk.year && gameStartDay >= clk.dayOfYear)) {
        await setClockDate(cid, { dayOfYear: gameStartDay, year: gameStartYear });
      }
    } catch (e) { console.warn('[clock] session-start sync failed (non-fatal):', e.message); }
    const gameDate = dayToDate(gameStartDay, gameStartYear);

    const info = await dbRun(`
      INSERT INTO dm_sessions (character_id, title, setting, tone, model, status, messages, start_time, session_config, game_start_day, game_start_year)
      VALUES (?, ?, ?, ?, ?, 'active', ?, datetime('now'), ?, ?, ?)
    `, [
      characterId,
      title,
      locationName,
      campaignLength || 'ongoing-saga',
      result.model,
      JSON.stringify(result.messages),
      JSON.stringify(sessionConfig),
      gameStartDay,
      gameStartYear
    ]);

    // Initialize the append-only transcript with the opening exchange
    // (migration 046). The LLM-facing `messages` blob may compact later;
    // transcript stays complete.
    try {
      await initTranscript(Number(info.lastInsertRowid), result.messages);
    } catch (err) {
      console.error('[dm-session] failed to initialize transcript (non-fatal):', err.message);
    }
    await appendPlayLog(Number(info.lastInsertRowid), [{ role: 'assistant', content: stripMarkers(result.openingNarrative) }]);

    // Clear pending downtime narratives now that they've been included in the session
    if (pendingNarratives.length > 0) {
      await dbRun(`
        UPDATE characters
        SET pending_downtime_narratives = '[]'
        WHERE id = ?
      `, [characterId]);
    }

    // Save campaign-level settings to character's campaign_config for persistence
    // This ensures custom concepts, selected NPCs, and other settings persist across sessions
    const campaignConfigToSave = {
      customConcepts: customConcepts || '',
      selectedNpcIds: (customNpcs || []).map(npc => npc.id),
      startingLocation: startingLocation?.id || '',
      era: era?.id || '',
      arrivalHook: arrivalHook || null,  // Store the full hook object { id, name, description }
      campaignLength: campaignLength || 'ongoing-saga'
    };

    await dbRun(`
      UPDATE characters
      SET campaign_config = ?
      WHERE id = ?
    `, [JSON.stringify(campaignConfigToSave), characterId]);

    const sessionId = Number(info.lastInsertRowid);
    await dbRun("UPDATE dm_sessions SET last_played_at = datetime('now') WHERE id = ?", [sessionId]);
    if (meeting) await useTalk(meeting.id, sessionId);

    // Mark narrative queue items as delivered now that they're included in session context
    if (narrativeQueueItemIds && narrativeQueueItemIds.length > 0) {
      try {
        await markNarrativeItemsDelivered(narrativeQueueItemIds, sessionId);
      } catch (e) {
        console.error('Error marking narrative items delivered:', e);
      }
    }

    // Emit DM session started event
    try {
      await onDMSessionStarted({ id: sessionId, title }, character);
    } catch (e) {
      console.error('Error emitting session started event:', e);
    }

    res.json({
      sessionId,
      title,
      // Display only (marker-strip fix): the opening can carry markers too;
      // the stored history keeps them.
      openingNarrative: stripMarkers(result.openingNarrative),
      startingLocation,
      era,
      gameDate,
      narrativeItemsIncluded: narrativeQueueItemIds?.length || 0,
      heldExperience: heldXp.filter((h) => h.status === 'complete' && h.account.entries.length).map((h) => h.telling)
    });
  } catch (error) {
    handleServerError(res, error, 'start DM session');
  }
});

// The old single-session "origin story" `POST /api/dm-session/start-prelude`
// endpoint was removed in v1.0.44. If you're looking for the prelude, it's
// now the prelude-forward character creator mounted under `/api/prelude/*`
// — see server/routes/prelude.js + server/services/preludeArcService.js.

// Detection helpers imported from dmSessionService.js

// Send a message/action in the session
// ---------------------------------------------------------------------------
// Combat-loop fix helpers (2026-11-23)
// ---------------------------------------------------------------------------
const ATTACK_INTENT_RE = /\b(attack|attacks|strike|swing|stab|slash|shoot|fire at|hit|smite|punch|kick|lunge|cut down|thrust)\b/i;


/** Is it the player's turn in a live fight? (false outside combat) */
async function isPlayersTurn(sessionId) {
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return false;
  const st = await getTurnState(sessionId, seq).catch(() => null);
  return !!(st && isPlayerEntry(st.currentTurn));
}

/** mechanical-reactions: open one player-declared reaction spell the DM
 *  narrated without a SPELL_CAST marker. Dispatched through the real
 *  pipeline (same shape as synthesizePlayerAttack), so every engine rule
 *  (reaction budget, slot, incapacitation) still applies. */
/** mechanical-reactions: dispatch engine-held marker text (a reaction the
 *  player accepted, the markers queued behind it, an NPC turn's markers)
 *  through the real pipeline — outside the message handler, so the turn's
 *  single main dispatch stays structurally single (turn-write-ordering). */
async function dispatchEngineMarkers(sessionId, characterId, text, narrative = text, playerAction = null) {
  if (!String(text || '').trim()) return { handlerResults: [], failures: [] };
  return processResponseMarkers(text, { characterId, sessionId, narrative, ...(playerAction ? { playerAction } : {}) });
}

async function synthesizePlayerReaction(sessionId, characterId, action, spell) {
  const lvlM = String(action).match(/\b([1-9])(?:st|nd|rd|th)[- ]level\b/i);
  const marker = `[SPELL_CAST: Spell="${spell}" Level=${lvlM ? Number(lvlM[1]) : 1} Reaction="true"]`;
  const pr = await processResponseMarkers(marker, { characterId, sessionId, narrative: marker, playerAction: action });
  const handlerResults = pr.handlerResults || [];
  return { marker, handlerResults, result: handlerResults.find((h) => h.schemaKey === 'SPELL_CAST')?.result || null };
}

/** Open a player attack the DM left without an ATTACK marker: the named
 *  enemy (or the first active one). Dispatched through the real pipeline,
 *  so every engine rule (turn, economy, range) still applies. */
async function synthesizePlayerAttack(sessionId, characterId, action) {
  const seq = await getCurrentEncounterSeq(sessionId);
  if (!seq) return null;
  const rows = await dbAll(
    "SELECT name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' AND (current_hp IS NULL OR current_hp > 0) ORDER BY id",
    [sessionId, seq]).catch(() => []);
  if (!rows.length) return null;
  const low = String(action || '').toLowerCase();
  if (await impossibleTarget(sessionId, seq, action)) return null;
  const target = rows.find((r) => low.includes(String(r.name).toLowerCase()))
    || rows.find((r) => low.includes(String(r.name).toLowerCase().replace(/\s+\d+$/, '')))
    || rows[0];
  const marker = `[ATTACK: Attacker="Player" Target="${String(target.name).replace(/"/g, '')}"]`;
  const pr = await processResponseMarkers(marker, { characterId, sessionId, narrative: marker, playerAction: action });
  return { marker, target: target.name, handlerResults: pr.handlerResults || [] };
}

/** A reply told in a fight, with what no reply may tell taken out: a companion gone for good, or what one wants. */
async function withoutCompanySecrets(characterId, reply, action) {
  try {
    const kept = withoutDepartures(reply, await companyOf(characterId));
    const { leaks } = await readForGoals(characterId, kept, { action });
    return (leaks.length ? withoutGoals(kept, leaks) : kept) || reply;
  } catch (err) { console.error('[company] a reply in a fight was not read (non-fatal):', err.message); return reply; }
}

/** A handler result that ends the fight: an accepted COMBAT_END or a settlement (combat resolution). */
function endsFight(hr) {
  if (!hr?.ok || !hr.result) return false;
  if (hr.schemaKey === 'COMBAT_END') return !hr.result.refused;
  return (hr.schemaKey === 'COMBAT_SETTLE' || hr.schemaKey === 'COMBAT_ESCAPE') && hr.result.success === true;
}

/** Plain-words engine lines, DM notes and math for one reply's results (P2, item 7). */
function combatResultLines(handlerResults, playerName = null, fullName = null) {
  const isPc = (n) => isPlayerRef(n, playerName, fullName); // the name they go by, and the one on the sheet
  const lines = []; const notes = []; const math = [];
  // A move or a circling may cost blows, and a cast may bring somebody: each is its own result.
  const all = (handlerResults || []).flatMap((hr) => [hr, ...(hr?.result?.opportunities || []), ...(hr?.result?.summoned ? [{ schemaKey: 'SUMMON', ok: true, parsed: {}, result: hr.result.summoned }] : [])]);
  for (const hr of all) {
    if (!hr?.ok || !hr.result) continue;
    if (hr.schemaKey === 'REACTION_NOTE' || hr.schemaKey === 'COMPANION_DEATH_SAVE') { notes.push(hr.result.note); continue; }
    if (hr.result.held) {
      // mechanical-reactions: paused for the player's reaction choice.
      notes.push('[SYSTEM NOTE - DO NOT RESPOND TO THIS]: That action is PAUSED: the player is being asked whether to use a reaction. Do not narrate its outcome; the engine resolves it after the player answers.');
      continue;
    }
    if (hr.result.queued) continue;
    // light-and-components: a cast stopped by its components, or a light
    // source the party does not carry, is said out loud with the way out.
    if (hr.result.componentRefusal && hr.schemaKey !== 'ATTACK') {
      const r = hr.result;
      const what = r.spell || hr.parsed?.Spell || 'The spell';
      if (hr.schemaKey !== 'ENEMY_CAST') lines.push(`⚙ ${what} does not come: ${r.reason}.${r.remedy ? ` ${r.remedy}` : ''} Nothing is spent.`);
      notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${what} was REFUSED and had no effect: ${r.reason}. Nothing was spent. Do not narrate the spell happening.`);
      continue;
    }
    if (hr.result.lightRefusal) {
      lines.push(`⚙ No light: ${hr.result.reason}.`);
      notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: LIGHT_SOURCE refused: ${hr.result.reason}. Nothing is lit.`);
      continue;
    }
    if (hr.schemaKey === 'HP_CHANGE' && (hr.result.refusedSelfDamage || hr.result.refusedInCombat || hr.result.refusedHealing)) {
      notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${hr.result.reason}`);
      if (hr.result.refusedHealing && !hr.result.quiet) lines.push('⚙ No hit points came back from that.');
    } else if (['service', 'accomplished', 'companion_presence'].includes(hr.result.type) || hr.schemaKey === 'TIME_ADVANCE' || hr.schemaKey === 'MERCHANT_REFER') {
      // engine-gaps: what was paid, owed or refused; a road counted once; what a shop has.
      if (hr.result.line) lines.push(`⚙ ${hr.result.line}`);
      if (hr.result.note) notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${hr.result.note}`);
    } else if (hr.schemaKey === 'OPPORTUNITY_ATTACK') {
      // Somebody left somebody's reach. A refusal is nobody's business; the player's own swing is asked for below.
      const a = hr.result.attack;
      if (hr.result.success === false || !a) continue;
      lines.push(`${hr.result.attacker} strikes at the opening.`);
      if (a.type === 'enemy_attack') {
        const t = enemyAttackResultText(a, playerName);
        if (t) { if (t.line) lines.push(t.line); notes.push(t.note); if (t.math) math.push(t.math); }
      } else {
        const told = partyAttackSaid(a, { isPlayer: false });
        if (told) { lines.push(told); notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: engine fact, binding: an opportunity attack. ${told}`); }
        const m = partyAttackMath(a);
        if (m) math.push(m);
      }
    } else if (hr.schemaKey === 'ENEMY_ATTACK') {
      // A refusal carries no enemy name; the marker's Enemy= names it.
      const t = enemyAttackResultText({ enemyName: hr.parsed?.Enemy, ...hr.result }, playerName);
      if (t) { if (t.line) lines.push(t.line); notes.push(t.note); if (t.math) math.push(t.math); }
    } else if (hr.schemaKey === 'ROLL_REQUEST' && hr.result.lightUnseen) {
      lines.push(hr.result.line);
      notes.push('[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The player cannot see in this light: that sight-based Perception check FAILED without a roll. Narrate darkness, not what is there.');
    } else if (hr.schemaKey === 'ROLL_REQUEST' && (hr.result.socialRefused || hr.result.press) && !hr.result.success) {
      if (hr.result.line) lines.push(hr.result.line.startsWith('⚙') ? hr.result.line : `⚙ ${hr.result.line}`);
    } else if (hr.schemaKey === 'ROLL_REQUEST' && hr.result.autoSuccess) {
      // The note rides the ROLL_REQUEST surfacing below; the player reads the line.
      lines.push(hr.result.line);
    } else if (hr.schemaKey === 'FEAT_USE' || hr.schemaKey === 'SUBCLASS_USE') {
      // Its DM note is pushed with the other feat markers.
      if (hr.result.line) lines.push(hr.result.line);
    } else if (hr.schemaKey === 'MOVE' && hr.result.braced) {
      for (const b of hr.result.braced) { lines.push(`⚙ ${b}.`); notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${b}.`); }
    } else if (hr.schemaKey === 'SPECIES_TRAIT') {
      if (hr.result.line) lines.push(hr.result.line);
      if (hr.result.systemNote) notes.push(hr.result.systemNote);
    } else if (hr.schemaKey === 'COMBAT_END' && hr.result.refused) {
      // Combat resolution: a fight does not end while enemies stand. The player never hears of the try.
      notes.push(hr.result.systemNote);
    } else if (['ENEMY_FLEE', 'ENEMY_SURRENDER', 'COMBAT_SETTLE', 'COMBAT_ESCAPE'].includes(hr.schemaKey)) {
      const r = hr.result;
      if (r.success === false) { notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${hr.schemaKey} not applied: ${r.reason}.`); continue; }
      if (hr.schemaKey === 'COMBAT_ESCAPE') {
        lines.push(`You get away: ${r.leftStanding.join(' and ')} ${r.leftStanding.length === 1 ? 'is' : 'are'} left behind, still standing.`);
        notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The party ESCAPED${r.how ? ` (${r.how})` : ''}. ${r.leftStanding.join(', ')} remain where they were, still standing; they do not pursue unless you start a new fight later.`);
      } else if (hr.schemaKey === 'ENEMY_FLEE') {
        lines.push(`${r.enemy} turns and runs from the fight.`);
        notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${r.enemy} has FLED — out of the fight.${r.standing?.length ? ` Still standing: ${r.standing.join(', ')}.` : ''}`);
      } else if (hr.schemaKey === 'ENEMY_SURRENDER') {
        lines.push(`${r.enemy} gives up.`);
        notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${r.enemy} has SURRENDERED — out of the fight; they no longer act against the party.${r.standing?.length ? ` Still standing: ${r.standing.join(', ')}.` : ''}`);
      } else {
        lines.push(`The fight is settled: ${r.settled.join(' and ')} stand${r.settled.length === 1 ? 's' : ''} down.`);
        notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The fight is SETTLED by agreement${r.terms ? ` (${r.terms})` : ''}: ${r.settled.join(', ')} stand down.`);
      }
    } else if (hr.schemaKey === 'ATTACK') {
      const refused = partyAttackRefusalText(hr.result);
      // A blow declared as the fight begins waits for initiative (Q2): nobody is told it was refused.
      const waits = /^roll initiative first/i.test(hr.result?.reason || '');
      if (refused) { if (isPc(hr.parsed?.Attacker) && !waits) lines.push(refused.line); notes.push(refused.note); continue; }
      if (hr.result.pending) continue; // the player's d20 is asked for below
      const m = partyAttackMath(hr.result);
      const told = partyAttackSaid(hr.result, { isPlayer: isPc(hr.result.attacker) });
      if (told) lines.push(told);
      if (m) math.push(m);
    } else if (hr.schemaKey === 'SPELL_CAST' && 'revived' in hr.result) {
      const t = revivalResultText(hr.result, playerName);
      if (t) { lines.push(t.line); notes.push(t.note); }
    } else if (hr.result.type === 'healing_surge' || hr.result.house) {
      // combat-systems-review's own markers: { line, notes, math }, or the player's refusal.
      const r = hr.result;
      if (r.success === false) {
        notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${hr.schemaKey} was REFUSED and did not happen: ${r.why || r.reason}.`);
        continue;
      }
      // A cast with more to it than its first effect still says that effect.
      const told = hr.schemaKey === 'ENEMY_CAST' ? enemySpellSaid(r, isPc) : hr.schemaKey === 'SPELL_CAST' ? partyEffectsSaid(r, isPc) : [];
      lines.push(...told);
      if (r.line) lines.push(r.line);
      if (r.fact || r.line || told.length) notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: engine fact, binding: ${[...told, r.fact || r.line].filter(Boolean).join(' ')}`);
      if (r.math) math.push(r.math);
    } else if (hr.schemaKey === 'ENEMY_CAST') {
      const told = enemySpellSaid(hr.result, isPc);
      lines.push(...told);
      if (told.length) notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: engine fact, binding: ${told.join(' ')}`);
    } else if (['SECOND_WIND', 'LAY_ON_HANDS', 'SPELL_CAST'].includes(hr.schemaKey)) {
      const told = partyEffectsSaid(hr.result, isPc);
      lines.push(...told);
      if (told.length) notes.push(`[SYSTEM NOTE - DO NOT RESPOND TO THIS]: engine fact, binding: ${told.join(' ')}`);
    } else if (hr.schemaKey === 'HEALERS_KIT') {
      const t = healersKitResultText(hr.result, playerName);
      if (t) { if (t.line) lines.push(t.line); notes.push(t.note); }
    }
  }
  return { lines, notes, math };
}

router.post('/:sessionId/message', requireSessionCampaign, async (req, res) => {
  const { sessionId: lockKey } = req.params;

  // Phase 2.2 — one turn per session at a time. The handler makes a slow LLM
  // call, so a client retry after a timeout would otherwise run the turn twice
  // and apply every marker twice. Acquired before any work and released in the
  // finally below, which covers all nine exits (validation returns, the 404,
  // the tagged-error branches, and the success path alike) — a missed path
  // would wedge the session until the lock went stale.
  const lock = acquireSessionLock(lockKey);
  if (!lock.acquired) {
    return conflict(
      res,
      'A turn is already being processed for this session. Wait for it to finish before sending another action.'
    );
  }

  try {
    const { sessionId } = req.params;
    // attackRoll / damage: Phase 4 hybrid combat. Optional whole numbers the
    // player rolled at their own table; see parsePlayerDiceInput.
    const { leanPrompt, activeConditions, attackRoll, damage, sceneIntent } = req.body;
    // "End turn" is the player's own word on their turn, not a choice for the engine to settle.
    const endPressed = req.body.combatIntent === 'end_turn';
    let combatIntent = endPressed ? null : req.body.combatIntent;
    let { action, checkRoll, checkRoll2 } = req.body;

    if (!action || !action.trim()) {
      return res.status(400).json({ error: 'Action is required' });
    }

    if (combatIntent != null && !COMBAT_INTENTS.includes(combatIntent)) {
      return res.status(400).json({ error: 'Unknown combat action' });
    }

    // Validated before the session lookup and long before the LLM call — a
    // malformed number should cost nothing, and a 400 here still releases the
    // session lock through the finally below.
    const dice = parsePlayerDiceInput({ attackRoll, damage });
    if (!dice.ok) {
      return res.status(400).json({ error: dice.error });
    }
    let diceDirective = formatPlayerDiceDirective(dice.value);
    // What the model sees. `action` stays the clean, player-authored text and
    // is what gets persisted, transcribed, and echoed back to the client.
    let actionForLlm = action + diceDirective;

    // Get the session
    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'active') {
      return res.status(400).json({ error: 'Session is not active' });
    }

    // A dead character takes no more turns (audit W5); the session can still be
    // ended. While their companions are still in it the story goes on without
    // them, a moment at a time (`goOn`): the player acts for nobody in it.
    const deadAlready = await deadCharacter(session.character_id);
    let afterDeath = null; // the moment slower revival has reached, played after the DM's scene for it
    if (deadAlready) {
      if (req.body.goOn !== true || !(await storyGoesOn(session.id, session.character_id))) {
        return res.status(409).json(deadCharacterBody(deadAlready));
      }
      action = 'The story goes on without me.';
      afterDeath = await slowStage(session.id, session.character_id);
      const scene = afterDeath
        ? await openStage(session.id, session.character_id, afterDeath, deadAlready.name)
        : `[SYSTEM FACT: ${deadAlready.name} is DEAD, takes no action and says nothing. In one or two sentences describe the scene around the body, then stop. Act for nobody, resolve nothing and write no markers: every other combatant's turn is played next.]`;
      actionForLlm = `${action}\n\n${scene}`;
      const kept = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
      if (kept) session.session_config = kept.session_config;
    }

    // The player's words and dice as they sent them, for the play log (audit B1).
    const typed = {
      role: 'user', content: action.trim(),
      ...(dice.value.attackRoll != null || dice.value.damage != null ? { dice: { attackRoll: attackRoll ?? null, damage: damage ?? null } } : {}),
    };

    // feat-addition-14: count the player's actions — outside a turn order
    // the "this turn" feats (Elegant Maneuver, Seismic Touch) lapse on it.
    try {
      const { notePlayerAction } = await import('../services/featMechanicsService.js');
      await notePlayerAction(parseInt(sessionId));
      const freshCfg = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
      if (freshCfg) session.session_config = freshCfg.session_config;
    } catch { /* the counter is best-effort */ }

    // Halfling Luck: a natural 1 the player reports is held. They reroll it
    // and the new numbers go on in its place, or answer "keep" and it stands. Held turns write no
    // messages and call no model.
    let luckLine = null;
    // Inspiration or a level of exhaustion, spent on the die they report (Q42, Q44).
    let spendLine = null;
    let bleedingStopped = false;
    const useWords = (text) => {
      action = text;
      checkRoll = undefined;
      checkRoll2 = undefined;
      dice.value.attackRoll = null;
      dice.value.damage = null;
      diceDirective = '';
      actionForLlm = text;
    };
    try {
      // Q17: "8, knock out" with the damage. Only the numbers go on.
      const bare = await takeKnockout(parseInt(sessionId), action);
      if (bare) {
        useWords(bare);
        const marked = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
        if (marked) session.session_config = marked.session_config;
      }
      const spend = await spendOnDice(parseInt(sessionId), session.character_id, action);
      if (spend?.hold) {
        await ensurePlayLog(session);
        await appendPlayLog(sessionId, [typed, { role: 'assistant', content: spend.prompt }]);
        const held = await pendingRollPrompts(parseInt(sessionId), safeParse(session.session_config, {}));
        return res.json({ narrative: spend.prompt, messageCount: safeParse(session.messages, []).length, rollPrompts: held });
      }
      if (spend) {
        spendLine = spend.line;
        bleedingStopped = !!spend.stable;
        if (spend.action) useWords(spend.action);
        const after = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
        if (after) session.session_config = after.session_config;
      }
    } catch (err) {
      console.warn('[dice] spending on a roll failed (non-fatal):', err.message);
    }
    // reaction-player-dice: while a reaction die waits, a total the player
    // sends is that die's (a rolled 1 included — it is no d20).
    let reactionAsk = null;
    try { reactionAsk = await currentReactionDie(parseInt(sessionId)); }
    catch (err) { console.warn('[reactionDice] lookup failed (non-fatal):', err.message); }
    const reactionTotal = reactionAsk ? reportedTotal(action, dice.value.damage) : null;
    try {
      const gate = reactionTotal !== null ? null : await gatePlayerLuck(parseInt(sessionId), session.character_id,
        { action, checkRoll, checkRoll2, attackRoll: dice.value.attackRoll, damage: dice.value.damage });
      if (gate?.hold) {
        await ensurePlayLog(session);
        await appendPlayLog(sessionId, [typed, { role: 'assistant', content: gate.prompt }]);
        return res.json({ narrative: gate.prompt, messageCount: safeParse(session.messages, []).length, rollPrompts: [gate.prompt] });
      }
      if (gate) {
        action = gate.action;
        checkRoll = undefined;
        checkRoll2 = undefined;
        dice.value.attackRoll = null;
        if (gate.damage != null) dice.value.damage = gate.damage;
        diceDirective = formatPlayerDiceDirective(dice.value);
        actionForLlm = action + diceDirective;
        luckLine = gate.line;
      }
      const afterLuck = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
      if (afterLuck) session.session_config = afterLuck.session_config;
    } catch (err) {
      console.warn('[species] luck gate failed (non-fatal):', err.message);
    }

    // ROLL_REQUEST resolution: if the DM asked for a check last turn, the
    // roll is pending on session_config. The player reports real dice —
    // structured (checkRoll/checkRoll2 body fields, the same channel as
    // attackRoll) or as a bare-number action. Resolve BEFORE the turn runs;
    // the outcome is injected as a system fact further below. Best-effort:
    // a failure here must never cost the player their turn.
    let rollOutcome = null;
    let owesPrice = false; // a check the story waited on worked at a cost: something has to be paid
    let wonOver = null; // who the player's own roll has just brought round, and to what
    let readSpeaks = null; // Insight that told nothing: the engine says so itself, the same words for everybody
    let intentOutcome = null; // defeat outcomes: run / hide / ambush / captivity, or a button that needed no dice
    let strikeOutcome = null; // a grapple or a shove the player rolled against
    let pendingEffectOutcome = null; // mechanical-reactions: a resolved countered cast, stated as an engine fact
    let searchOutcome = null; // search-player-roll: the player's Search, judged on their die
    let hideOutcome = null; // hide-player-roll: the player's Hide, judged on their die
    let lootOutcome = null; // loot-systems-review: a find, a lock, a carcass, a scroll or a sale, judged on their die
    let perceptionBankNote = null;
    // It settles before every other number channel: it is the only ask shown.
    let reactionDie = null;
    if (reactionTotal !== null) {
      try {
        reactionDie = await settleReactionDie(parseInt(sessionId), reactionTotal);
        if (reactionDie) {
          actionForLlm = action;
          const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
          if (fresh) session.session_config = fresh.session_config;
          // A die that rides on a d20 (Bane, Bardic Inspiration): nothing has happened yet, so
          // the engine says it and asks for the d20. The DM is asked once that is in.
          if (reactionDie.awaitsRoll) {
            const cfgNow = safeParse(session.session_config, {});
            const asks = await pendingRollPrompts(parseInt(sessionId), cfgNow);
            const say = [reactionDie.line, ...asks].join('\n\n');
            await ensurePlayLog(session);
            await appendPlayLog(sessionId, [typed, { role: 'assistant', content: say }]);
            return res.json({ narrative: say, messageCount: safeParse(session.messages, []).length, rollPrompts: asks, turnState: await liveTurnState(parseInt(sessionId), cfgNow) });
          }
        }
      } catch (err) {
        console.warn('[reactionDice] settlement failed (non-fatal):', err.message);
      }
    }
    try {
      const pendingRoll = reactionDie ? null : await getPendingRoll(parseInt(sessionId));
      if (pendingRoll) {
        let reportedDice = null;
        if (pendingRoll.bank === 'perception') {
          // The dungeon door takes all of the player's numbers in one
          // message (the banked number + the spares, Muse 2026-11-23).
          const need = pendingRoll.count || 3;
          const nums = reportedNumberList(action);
          if (nums && nums.length === need && nums.every((n) => n >= 1 && n <= 20)) reportedDice = nums;
          else if (nums) perceptionBankNote = `⚙ Perception not banked: send ${need} numbers from 1 to 20 in one message (you sent ${nums.length}).`;
        } else if (Number.isInteger(checkRoll) && checkRoll >= 1 && checkRoll <= 20) {
          reportedDice = [checkRoll];
          if (Number.isInteger(checkRoll2) && checkRoll2 >= 1 && checkRoll2 <= 20) {
            reportedDice.push(checkRoll2);
          }
        } else {
          const m = action.trim().match(/^(\d{1,2})(?:(?:\s*(?:and|,|\+)\s*|\s+)(\d{1,2}))?\s*$/);
          if (m) {
            const d1 = parseInt(m[1], 10);
            const d2 = m[2] ? parseInt(m[2], 10) : null;
            if (d1 >= 1 && d1 <= 20 && (d2 === null || (d2 >= 1 && d2 <= 20))) {
              reportedDice = d2 === null ? [d1] : [d1, d2];
            }
          }
        }
        // light-and-components: advantage and disadvantage take the
        // player's own two dice; one die never settles such a roll.
        if (reportedDice && pendingRoll.bank !== 'perception' && pendingRoll.advantage && reportedDice.length < 2) {
          perceptionBankNote = `⚙ Not rolled yet: this ${pendingRoll.name} roll has ${pendingRoll.advantage}. Roll two d20s and send both (e.g. "14 and 8").`;
          reportedDice = null;
        }
        if (reportedDice) {
          // Item 6: a pending save request may carry a pending spell
          // effect (enemy save spell, retaliation, countered cast) —
          // capture its key BEFORE resolving, since resolution clears
          // the pending roll that carries it.
          const pendingEffectKey = pendingRoll?.effectKey || null;
          // Perception pre-roll: a pending BANK roll (the PC's door die)
          // banks the number instead of judging it — no DC, no outcome.
          // (A bank outcome carries no effectKey and kind 'skill', so the
          // Item-6 effect block below is skipped for it, naturally.)
          rollOutcome = pendingRoll.bank === 'perception'
            ? await resolveBankRoll(parseInt(sessionId), reportedDice)
            : await resolveReportedRoll(parseInt(sessionId), reportedDice);
          if (rollOutcome) {
            // Keep the in-memory session in sync — the post-turn
            // session_config write parses this object and must not
            // resurrect the just-cleared pending roll.
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
            // roleplaying-systems-review: what an ask cost, or what a reading shows.
            try {
              if (rollOutcome.social) {
                const s = await settleAsk({ sessionId: parseInt(sessionId), characterId: session.character_id, social: rollOutcome.social, outcome: rollOutcome });
                rollOutcome.told = s.directive;
                if (s.band === 'success') wonOver = { person: rollOutcome.social.person, ask: rollOutcome.social.ask };
              } else if (rollOutcome.insight) {
                const r = readInsight(rollOutcome.insight, rollOutcome);
                await noteReading(parseInt(sessionId), rollOutcome.insight, r.band);
                if (r.speaks) readSpeaks = r.speaks;
                rollOutcome.told = r.directive || `The player tried to read ${rollOutcome.insight.name || 'them'}. Say of it exactly this, and nothing else about how they seem: "${r.speaks}"`;
              }
              const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
              if (fresh) session.session_config = fresh.session_config;
            } catch (e) { console.error('[social] a roll at somebody was not settled:', e.message); }
            // Item 6: apply the pending effect, or the PC's repeat
            // save, on the reported roll. Best-effort: never costs
            // the player their turn.
            try {
              const ess = await import('../services/enemySpellService.js');
              if (pendingEffectKey) {
                intentOutcome = await settleIntentRoll(parseInt(sessionId), session.character_id, pendingEffectKey, rollOutcome)
                  || await settlePressRoll(parseInt(sessionId), pendingEffectKey, rollOutcome);
              } else await noteCheck(session.character_id, rollOutcome);
              if (!intentOutcome && pendingEffectKey) {
                const { applyPendingSearch } = await import('../services/combatMarkerService.js');
                searchOutcome = await applyPendingSearch(parseInt(sessionId), pendingEffectKey, rollOutcome);
              }
              if (!intentOutcome && !searchOutcome && pendingEffectKey) {
                const { applyPendingHide } = await import('../services/combatMarkerService.js');
                hideOutcome = await applyPendingHide(parseInt(sessionId), pendingEffectKey, rollOutcome);
              }
              if (!intentOutcome && !searchOutcome && !hideOutcome && pendingEffectKey) {
                lootOutcome = await applyPendingLoot(parseInt(sessionId), session.character_id, pendingEffectKey, rollOutcome);
              }
              if (intentOutcome || searchOutcome || hideOutcome || lootOutcome) {
                // Settled: one of the player's own choices, their Search, their Hide or a find.
              } else if (pendingEffectKey) {
                // Display casting: a pending display resolves here
                // first; any other key falls through to item 8, then
                // item 7, then item 6.
                const { applyPendingDisplay } = await import('../services/displayService.js');
                const displayHandled = await applyPendingDisplay(parseInt(sessionId), pendingEffectKey, rollOutcome);
                if (displayHandled?.countered === true) pendingEffectOutcome = { slot: 'pendingCounteredCast', countered: true };
                if (!displayHandled) {
                  // Combat item 8: a pending escape resolves here
                  // next; any other key falls through to item 7, then
                  // item 6.
                  const { applyPendingEscape } = await import('../services/conditionService.js');
                  strikeOutcome = await applyPendingManoeuvre(parseInt(sessionId), pendingEffectKey, rollOutcome);
                  const escapeHandled = strikeOutcome || await applyPendingEscape(parseInt(sessionId), pendingEffectKey, rollOutcome);
                  if (!escapeHandled) {
                    // Combat item 7: a pending trap save resolves here
                    // next; any other key falls through to item 6.
                    const dts = await import('../services/damageTableService.js');
                    const trapHandled = await dts.applyPendingTrapSave(parseInt(sessionId), pendingEffectKey, rollOutcome);
                    if (!trapHandled) {
                      pendingEffectOutcome = await ess.applyPendingSaveEffect(parseInt(sessionId), pendingEffectKey, rollOutcome);
                    }
                  }
                }
              } else if (rollOutcome.kind === 'save') {
                await ess.resolvePcRepeatSave(parseInt(sessionId), rollOutcome);
              }
              const fresh2 = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
              if (fresh2) session.session_config = fresh2.session_config;
            } catch (e) { console.warn('[spells] pending save effect failed (non-fatal):', e.message); }
          }
        }
      }
    } catch (err) {
      console.warn('[rolls] pending roll resolution failed (non-fatal):', err.message);
    }

    // Combat-loop fix P4 (Zach 2026-11-23): "The engine should never roll
    // for the player." Initiative and death saves are the player's reported
    // d20s, settled here before the turn runs; damage dice settle in the
    // ATTACK block below. rollMath feeds the side panel (item 7);
    // engineLines are the plain-words results under the narrative;
    // engineFacts are binding facts the DM narrates this turn.
    const sidN = parseInt(sessionId);
    const rollMath = [];
    const engineLines = [];
    const engineFacts = [];
    const companionSaves = []; // death saves the engine rolled for companions dying outside a fight
    if (perceptionBankNote) engineLines.push(perceptionBankNote);
    if (luckLine) engineLines.push(luckLine);
    if (spendLine) {
      engineLines.push(spendLine);
      const f = `[SPENT ON A ROLL: engine fact, binding. ${spendLine}]`;
      engineFacts.push(f);
      actionForLlm = `${actionForLlm}\n\n${f}`;
    }
    if (strikeOutcome) {
      engineLines.push(strikeOutcome.line);
      engineFacts.push(strikeOutcome.fact);
      actionForLlm = `${actionForLlm}\n\n${strikeOutcome.fact}`;
    }
    if (searchOutcome) {
      engineLines.push(searchOutcome.line);
      rollMath.push(searchOutcome.math);
      engineFacts.push(searchOutcome.fact);
      actionForLlm = `${actionForLlm}\n\n${searchOutcome.fact}`;
    }
    if (lootOutcome) {
      engineFacts.push(lootOutcome.fact);
      actionForLlm = `${actionForLlm}\n\n${lootOutcome.fact}`;
    }
    // LQ22: the shield or the armor took it; the player says which, and silence is the shield.
    try {
      const cfgNow = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}) || {};
      if (cfgNow.pendingNotch) {
        const took = await settleChoice(sidN, session.character_id, choiceIn(action, cfgNow.pendingNotch));
        const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
        if (fresh) session.session_config = fresh.session_config;
        if (took?.line) {
          const f = `[ENGINE FACT, binding: ${took.line}]`;
          engineFacts.push(f);
          actionForLlm = `${actionForLlm}\n\n${f}`;
        }
      }
    } catch (err) { console.error('[loot] the notch was not settled (non-fatal):', err.message); }
    if (hideOutcome) {
      // The attack that waited was set up just now; a refusal is said here.
      const own = (await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id])) || {};
      const waited = combatResultLines(hideOutcome.released, own.nickname || own.name, own.name);
      engineLines.push(hideOutcome.line, ...waited.lines);
      rollMath.push(hideOutcome.math, ...waited.math);
      const facts = [hideOutcome.fact, ...waited.notes];
      engineFacts.push(...facts);
      actionForLlm = `${actionForLlm}\n\n${facts.join('\n')}`;
    }
    if (reactionDie) {
      if (reactionDie.line) engineLines.push(reactionDie.line);
      if (reactionDie.math) rollMath.push(reactionDie.math);
      if (reactionDie.fact) {
        engineFacts.push(reactionDie.fact);
        actionForLlm = `${actionForLlm}\n\n${reactionDie.fact}`;
      }
    } else if (reactionAsk) {
      const f = reactionDieFact(reactionAsk);
      engineFacts.push(f);
      actionForLlm = `${actionForLlm}\n\n${f}`;
    }
    // Defeat outcomes: the player's declared choice (a button), or the check
    // they were asked for, decided by the engine before the DM narrates.
    if (!combatIntent && !sceneIntent && !rollOutcome && !endPressed && !/^[\d\s,+]+$/.test(action)) {
      // Running, yielding and giving chase in the player's own words are the same choice as the button.
      const seqWords = await getCurrentEncounterSeq(sessionId).catch(() => null);
      const inFight = !!seqWords && !!(await getTurnState(sidN, seqWords));
      const road = inFight ? await chaseNow(sidN, seqWords) : null;
      const meant = intentInWords(action, { chasing: road ? (road.runs === 'party' ? true : 'after') : false });
      if (meant && (inFight ? await isPlayersTurn(sidN) && !(await pendingPlayerRolls(sidN)).length : meant === 'chase')) {
        // Giving up cannot be taken back, so it is the button and never a turn of phrase (campaign play slice).
        if (meant === 'surrender') actionForLlm = `${actionForLlm}\n\n[SYSTEM FACT: the player speaks of giving up, and nothing is settled by it: nobody is bound, disarmed or taken in this reply. The enemy may answer in words on their own turns.]`;
        else if (chaseOn()) combatIntent = meant;
      }
    }
    let fightEnding = intentOutcome?.ending ? { ending: intentOutcome.ending, detail: intentOutcome.detail || null } : null;
    if (combatIntent && !rollOutcome) {
      intentOutcome = await handleIntent(sidN, session.character_id, combatIntent, action);
      if (intentOutcome.ending) fightEnding = { ending: intentOutcome.ending, detail: intentOutcome.detail || null };
      const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
      if (fresh) session.session_config = fresh.session_config;
    }
    // Pressing somebody, or searching (campaign-secrets-knowledge): the player's buttons.
    if (sceneIntent && !rollOutcome && !intentOutcome) {
      intentOutcome = await handleSceneIntent(sidN, session.character_id, sceneIntent);
      const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
      if (fresh) session.session_config = fresh.session_config;
    }
    // The same, asked in words of somebody who has cause to answer by now (roleplaying-systems-review).
    if (!sceneIntent && !combatIntent && !rollOutcome && !intentOutcome && !engineFacts.length) {
      const ripe = await ripePress({ sessionId: sidN, characterId: session.character_id, action }).catch((err) => { console.error('[secret] not looked at:', err.message); return null; });
      const pressed = ripe ? await handleSceneIntent(sidN, session.character_id, ripe) : null;
      if (pressed?.success) {
        intentOutcome = pressed;
        const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
        if (fresh) session.session_config = fresh.session_config;
      }
    }
    const revealedNow = [...(intentOutcome?.factIds || [])];
    // Asked for dice, or refused: the DM gets no say in it this turn.
    const intentHolds = !!(intentOutcome && (intentOutcome.asked || ((combatIntent || sceneIntent) && intentOutcome.success === false)));
    if (intentOutcome) {
      // Turning to run gives whoever is at hand a blow at their back.
      if (intentOutcome.results?.length) {
        const blows = combatResultLines(intentOutcome.results);
        engineLines.push(...blows.lines); rollMath.push(...blows.math); engineFacts.push(...blows.notes);
      }
      engineLines.push(...intentOutcome.lines);
      engineFacts.push(...intentOutcome.facts);
      if (intentOutcome.facts.length) actionForLlm = `${actionForLlm}\n\n${intentOutcome.facts.join('\n')}`;
    }
    const playCampaignId = (await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [session.character_id]))?.campaign_id ?? null;
    const rowCampaign = await isRowBuilt(playCampaignId);
    const clockNews = [];
    if (rowCampaign) {
      // gameplay-systems-review: the player hears of it from somebody who could know, or sees it.
      // Rides this turn only: what the reply did not tell is offered again the next time.
      clockNews.push(...await loopDirectives(playCampaignId, { sessionId: sidN, fighting: !!(await runningFight(sidN).catch(() => null)) }));
      // What came out since the player was last told: a confession, proof found, a death.
      const out = await takeRevealNews(playCampaignId);
      engineLines.push(...out.lines);
      engineFacts.push(...out.facts);
      clockNews.push(...out.facts);
      revealedNow.push(...out.factIds);
    }
    // Who is speaking this turn. A bare number answers a roll: the voices stay whose they were.
    let scene = null;
    let intakeSearch = null;
    let intakeEventsFrom = null;
    if (rowCampaign) {
      scene = await openScene(playCampaignId, sidN, /^[\d\s,+and]+$/i.test(action) ? 'I say' : action);
      const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
      if (fresh) session.session_config = fresh.session_config;
      // fact-intake-build: search words for this moment start now, on the local model,
      // so they are ready (or not waited for long) by the time the prompt is built.
      try {
        intakeEventsFrom = await intake.lastEventId(playCampaignId);
        intakeSearch = await intake.startSearch(playCampaignId, action, scene.voices);
      } catch (err) { console.warn('[intake] search words not started (non-fatal):', err.message); }
    }
    // mechanical-reactions (live probe 2026-11-25): a countered cast's
    // outcome is a binding fact for THIS turn's narration — the notice
    // block alone was ignored by the model, which narrated the countered
    // darts hitting. The engine record decides; the DM narrates it.
    if (pendingEffectOutcome?.slot === 'pendingEnemySpellEffect') {
      // Their own save against a spell: what it did to them is said, and told as it is.
      const o = pendingEffectOutcome;
      const said = enemySpellSaid({ type: 'enemy_cast', enemy: o.caster, spell: o.spell, targets: [{ ...o, save: { success: o.saveSuccess } }] }, () => true);
      engineLines.push(...said);
      const f = `[SPELL SAVE: engine fact, binding. ${said.join(' ') || `${o.spell} does nothing to the player.`}${o.hp?.currentHp > 0 ? ' They are awake and on their feet: do not tell them falling or passing out.' : ''}]`;
      engineFacts.push(f);
      actionForLlm = `${actionForLlm}\n\n${f}`;
    }
    if (pendingEffectOutcome?.slot === 'pendingCounteredCast') {
      if (pendingEffectOutcome.pain && pendingEffectOutcome.countered) {
        engineLines.push('⚙ The pain breaks your spell off. Your action is spent, but the spell slot is not.');
        engineFacts.push('[PAIN: system fact: the player failed the Constitution save the pain demands before a spell. Their spell has NO effect; the action is wasted and the slot is kept. Narrate the spell breaking off in pain.]');
      } else if (pendingEffectOutcome.countered) {
        engineLines.push('⚙ Your spell is countered: it has no effect. Your action is spent, but the spell slot is not.');
        engineFacts.push('[COUNTERSPELL — system fact: the player failed the Constitution save. Their spell was COUNTERED: it has NO effect at all (no damage, no condition, nothing lands). Their action is wasted; their spell slot is not expended. Narrate the spell unravelling, never hitting.]');
      } else {
        engineLines.push(pendingEffectOutcome.pain ? '⚙ You hold on through the pain: your spell goes off.' : '⚙ You resist the counterspell: your spell goes off.');
        if (pendingEffectOutcome.completed?.line) engineLines.push(pendingEffectOutcome.completed.line);
        const back = revivalResultText(pendingEffectOutcome.completed, 'You');
        if (back) { engineLines.push(back.line); engineFacts.push(back.note); actionForLlm = `${actionForLlm}\n\n${back.note}`; }
        engineFacts.push(`[${pendingEffectOutcome.pain ? 'PAIN: system fact: the player made the Constitution save' : 'COUNTERSPELL — system fact: the player made the Constitution save. The counterspell failed'} and their spell takes effect as the engine resolved it.${pendingEffectOutcome.completed?.fact ? ` ${pendingEffectOutcome.completed.fact}.` : ''}]`);
      }
      // Facts reach the model only on the action text it reads this turn.
      actionForLlm = `${actionForLlm}\n\n${engineFacts[engineFacts.length - 1]}`;
    }
    // mechanical-reactions (PM decision 2026-11-25): a reaction offer is
    // waiting — this message is the player's answer ("Shield" / "counter" /
    // "yes" / "pass"). The engine resolves it before the DM narrates, and
    // the paused enemy turn resumes after. Anything that is not an answer
    // leaves the offer open (it is asked again below).
    let reactionResolved = null;
    try {
      const pendingOffer = await getReactionOffer(sidN);
      if (pendingOffer) {
        const answer = parseOfferAnswer(action, pendingOffer);
        if (answer) {
          reactionResolved = await resolveReactionOffer(sidN, answer);
          if (reactionResolved?.stillAsking) {
            // A free Arcana roll placed (or did not), or the answer has a die in it: the engine
            // asks on by itself, and nobody tells anything yet.
            const ask = offerPrompt(await getReactionOffer(sidN));
            await ensurePlayLog(session);
            await appendPlayLog(sessionId, [typed, { role: 'assistant', content: ask }]);
            return res.json({
              narrative: ask, messageCount: safeParse(session.messages, []).length, rollPrompts: [ask],
              turnState: await liveTurnState(sidN, safeParse(session.session_config, {})),
            });
          }
          if (reactionResolved?.replay) {
            const rp = await dispatchEngineMarkers(sidN, session.character_id, reactionResolved.replay, reactionResolved.replay, action);
            reactionResolved.results.push(...(rp.handlerResults || []));
          }
          const rxName = (await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]).catch(() => null)) || {};
          const rl = combatResultLines(reactionResolved?.results || [], rxName.nickname || rxName.name || 'Player', rxName.name);
          const refusals = (reactionResolved?.results || [])
            .filter((h) => h?.ok && h.result && h.result.success === false && !['ENEMY_ATTACK', 'ATTACK'].includes(h.schemaKey))
            .map((h) => `⚙ That reaction did not go through: ${h.result.reason}.`);
          engineLines.push(...(reactionResolved?.lines || []), ...rl.lines, ...refusals.map(spoken));
          rollMath.push(...rl.math);
          const rxFacts = [...(reactionResolved?.facts || []), ...rl.notes];
          if (rxFacts.length) {
            engineFacts.push(...rxFacts);
            actionForLlm = `${actionForLlm}\n\n${rxFacts.join('\n')}`;
          }
        } else {
          const f = `[REACTION PENDING — system fact: the player has not yet answered whether to use their reaction (${offerPrompt(pendingOffer).replace(/^⚡ Reaction: /, '')}). Do not resolve it or narrate its outcome; the engine asks again.]`;
          engineFacts.push(f);
          actionForLlm = `${actionForLlm}\n\n${f}`;
        }
      }
    } catch (err) {
      console.warn('[reactions] offer resolution failed (non-fatal):', err.message);
    }
    if (rollOutcome?.contest) {
      const c = rollOutcome.contest;
      engineLines.push(c.won
        ? `⚙ Winning Words: your Persuasion ${c.playerTotal} beats ${c.target}'s Insight — ${c.target} is charmed for 1 minute.`
        : `⚙ Winning Words: your Persuasion ${c.playerTotal} does not beat ${c.target}'s Insight — no charm.`);
    }
    let initiativeRes = null;
    let deathSaveRes = null;
    let concentrationRes = null;
    // Elder's Breath: the recharge d6 asked for at the start of the player's
    // turn. It settles first (it was the only ask), and the turn stays open.
    let rechargeRes = null;
    if (!rollOutcome && !reactionDie) {
      try {
        const die = Number.isInteger(checkRoll) ? checkRoll : (/^\s*[1-6]\s*$/.test(action) ? Number(action) : null);
        if (die != null) rechargeRes = await resolveBreathRecharge(sidN, session.character_id, die);
        if (rechargeRes) {
          engineLines.push(rechargeRes.line);
          engineFacts.push(rechargeRes.fact);
          actionForLlm = `${actionForLlm}\n\n${rechargeRes.fact}`;
          const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
          if (fresh) session.session_config = fresh.session_config;
        }
      } catch (err) {
        console.warn('[species] breath recharge settlement failed (non-fatal):', err.message);
      }
    }
    // Out-of-combat player rolls (player-rolls-out-of-combat job): a short
    // rest's Hit Dice and the cold's hourly saves wait on the player's
    // numbers. Settled only when no in-combat roll or DM-requested check
    // is waiting — those settle above and below, and take precedence.
    let oocRoll = null;
    if (!rollOutcome && !rechargeRes && !reactionDie) {
      try {
        if ((await pendingPlayerRolls(sidN)).length === 0) {
          oocRoll = await settleOutOfCombatRoll(sidN, action);
          if (oocRoll) {
            engineLines.push(oocRoll.line);
            if (oocRoll.fact) {
              engineFacts.push(oocRoll.fact);
              actionForLlm = `${action}\n\n${oocRoll.fact}`;
            }
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
          }
        }
      } catch (err) {
        console.warn('[rolls] out-of-combat roll settlement failed (non-fatal):', err.message);
      }
    }
    if (!rollOutcome && !oocRoll && !rechargeRes && !reactionDie) {
      try {
        let d = reportedD20(action, Number.isInteger(checkRoll) ? checkRoll : dice.value.attackRoll);
        // feat-addition-14: while an initiative is pending, "14 3" (d20 +
        // Tactician d4) and "14, swap with Lyra" also report the d20.
        if (!d) {
          const { getPendingInitiative } = await import('../services/combatLoopService.js');
          const lead = String(action || '').trim().match(/^(\d{1,2})\b/);
          if (lead && Number(lead[1]) >= 1 && Number(lead[1]) <= 20 && await getPendingInitiative(sidN)) d = [Number(lead[1])];
        }
        if (d) {
          // feat-addition-14: Tactician's d4 is the player's second number;
          // "swap with <ally>" (Alert / Tactician) rides the same reply.
          const nums = (String(action || '').match(/\b\d{1,2}\b/g) || []).map(Number);
          const { parseInitiativeSwap } = await import('../services/featMechanicsService.js');
          initiativeRes = await resolvePlayerInitiative(sidN, d[0], {
            extraRoll: nums.length >= 2 ? nums[1] : null, dice: nums,
            swapWith: parseInitiativeSwap(action),
          });
          if (initiativeRes?.needsTwo) {
            engineLines.push(`You are caught off guard: send two d20s${initiativeRes.extraDie ? ` and your ${initiativeRes.extraDie}` : ''}, like "${initiativeRes.extraDie ? '14 8 3' : '14 8'}".`);
            initiativeRes = null;
          } else if (initiativeRes?.needsExtraDie) {
            engineLines.push(`⚙ Initiative not settled: send your d20 AND your ${initiativeRes.needsExtraDie} (Tactician), e.g. "14 3".`);
            initiativeRes = null;
          } else if (initiativeRes) {
            rollMath.push(initiativeRes.math);
            engineFacts.push(formatInitiativeFact(initiativeRes));
            if (initiativeRes.readied) engineLines.push(initiativeRes.readied);
            if (initiativeRes.swap?.error) engineLines.push(`⚙ Initiative swap refused: ${initiativeRes.swap.error}.`);
          } else if ((concentrationRes = await resolvePendingConcentration(sidN, d[0], d[1]))?.needsTwo) {
            engineLines.push('This one takes two d20s: send both, like "14 8".');
            concentrationRes = null;
          } else if (concentrationRes) {
            rollMath.push(concentrationRes.math);
            engineLines.push(concentrationSaid(concentrationRes));
            engineFacts.push(`[CONCENTRATION — system fact: the player rolled ${concentrationRes.roll} for the Constitution save (total ${concentrationRes.total} vs DC ${concentrationRes.dc}). ${concentrationRes.broken ? `Concentration BROKEN: ${concentrationRes.spell} ends now.` : `Concentration on ${concentrationRes.spell} holds.`} Narrate it.]`);
          } else {
            const pendingSave = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {}).pendingDeathSave;
            if (pendingSave) {
              await takePendingDeathSave(sidN);
              deathSaveRes = await rollDeathSave(session.character_id, d[0], { sessionId: sidN });
              if (deathSaveRes) {
                const pen = deathSaveRes.penalty ? ` ${signedNum(deathSaveRes.penalty)} (${deathSaveRes.penaltySource})` : '';
                const m = `Death save: d20 ${deathSaveRes.roll}${pen} vs DC 10 — ${String(deathSaveRes.outcome).replace(/_/g, ' ')} (successes ${deathSaveRes.successes}/3, failures ${deathSaveRes.failures}/3)`;
                rollMath.push(m);
                engineLines.push(deathSaveSaid(deathSaveRes));
                engineFacts.push(
                  `[DEATH SAVE — system fact: the player rolled ${deathSaveRes.roll}. Result: ${deathSaveRes.outcome}. Successes ${deathSaveRes.successes}/3, failures ${deathSaveRes.failures}/3.` +
                  (deathSaveRes.died ? ' THE PLAYER CHARACTER HAS DIED.' : '') +
                  (deathSaveRes.savedFromDeath ? ` The player would have died, and ${deathSaveRes.savedFromDeath.savior.name} saves them at the last moment. The price, as the engine set it: ${deathSaveRes.savedFromDeath.price} Say how, with ${deathSaveRes.savedFromDeath.savior.name} and nobody else.` : '') +
                  (deathSaveRes.stabilised ? ` The player is now stable at 0 HP, still unconscious.${deathSaveRes.recovery?.pendingPlayerDie ? ' The player rolls 1d4 for the hours until they regain 1 HP.' : ''}` : '') +
                  (deathSaveRes.outcome === 'revived' ? ' The player regained 1 HP, is conscious again, and has this whole turn still to take: nobody else acts in this reply.' : '') + ' Narrate it.]');
              }
            }
          }
          if (initiativeRes || deathSaveRes || concentrationRes) {
            actionForLlm = `${action}\n\n${engineFacts.join('\n')}`;
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
          }
        }
      } catch (err) {
        console.warn('[combatLoop] initiative/death-save resolution failed (non-fatal):', err.message);
      }
    }
    const preRollConsumed = !!(rollOutcome || initiativeRes || deathSaveRes || concentrationRes || oocRoll || intentOutcome || rechargeRes || reactionDie || bleedingStopped);

    // ATTACK resolution (combat-real B2): a pending party attack from
    // last turn resolves from the player's reported dice — the
    // attackRoll/damage body fields, or a bare-number action (the same
    // two channels as check rolls). When the engine consumes the dice,
    // the narrative dice directive is stripped from what the model
    // sees: the ATTACK RESULT block below carries the judged outcome,
    // and the DM must not adjudicate the same dice a second time.
    let attackOutcome = null;
    let effectOutcome = null; // a spell's dice, counted from this message
    let fallbackAttack = null;
    let healRes = null;
    try {
      // P4: a hit waits on the player's damage dice — their number is the
      // dice total; the engine adds the flat modifiers after.
      if (!preRollConsumed && await getPendingDamage(sidN)) {
        const total = reportedTotal(action, dice.value.damage);
        if (total !== null) {
          attackOutcome = await resolveReportedDamage(sidN, session.character_id, total);
          if (attackOutcome) {
            actionForLlm = action;
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
          }
        }
      }
      // P4: a pending feature heal (Second Wind's 1d10) takes the
      // reported total when no damage roll is waiting on it.
      if (!preRollConsumed && !attackOutcome) {
        const healTotal = reportedTotal(action, dice.value.damage);
        const healCfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
        if (healTotal !== null && healCfg.pendingHeal && !healCfg.pendingDamage) {
          healRes = await resolvePendingHeal(sidN, healTotal);
          if (healRes) {
            rollMath.push(healRes.math);
            engineLines.push(`You get ${healRes.heal} hit points back${healRes.hp?.currentHp != null ? `: you are at ${healRes.hp.currentHp} of ${healRes.hp.maxHp}` : ''}.`);
            actionForLlm = `${action}\n\n[${healRes.feature.toUpperCase()} — system fact: the player rolled ${healRes.rolled}; the engine added ${healRes.flat}: ${healRes.heal} HP restored. Narrate it.]`;
            engineFacts.push(actionForLlm.slice(action.length + 2));
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
          }
        }
      }
      let pendingAttack = (preRollConsumed || attackOutcome || healRes) ? null : await getPendingAttack(sidN);
      // P1 fallback: a bare d20 on the player's turn with nothing pending
      // is an attack on the named (or first) enemy.
      if (!pendingAttack && !preRollConsumed && !attackOutcome && !healRes
          && reportedD20(action, dice.value.attackRoll)
          && (await pendingPlayerRolls(sidN)).length === 0 && await isPlayersTurn(sidN)) {
        fallbackAttack = await synthesizePlayerAttack(sidN, session.character_id, action);
        if (fallbackAttack) pendingAttack = await getPendingAttack(sidN);
      }
      if (pendingAttack) {
        let reportedDice = null;
        if (Number.isInteger(dice.value.attackRoll)) {
          reportedDice = [dice.value.attackRoll];
        } else {
          const m = action.trim().match(/^(\d{1,2})(?:(?:\s*(?:and|,|\+)\s*|\s+)(\d{1,2}))?\s*$/);
          if (m) {
            const d1 = parseInt(m[1], 10);
            const d2 = m[2] ? parseInt(m[2], 10) : null;
            if (d1 >= 1 && d1 <= 20 && (d2 === null || (d2 >= 1 && d2 <= 20))) {
              reportedDice = d2 === null ? [d1] : [d1, d2];
            }
          }
        }
        if (reportedDice) {
          attackOutcome = await resolveReportedAttack(parseInt(sessionId), session.character_id, reportedDice, dice.value.damage);
          if (attackOutcome) {
            actionForLlm = action;
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
          }
        }
      }
    } catch (err) {
      console.warn('[attacks] pending attack resolution failed (non-fatal):', err.message);
    }

    // SPELL EFFECT resolution (spell-damage build): the player's
    // reported damage/healing total for a pending spell effect from
    // the cast turn. Channels: the damage body field, or a bare-number
    // action (any positive total — spell damage isn't a d20). Runs
    // after checks and attacks, which own their numbers first; when an
    // attack resolved this turn, its damage field was the attack's.
    try {
      const pendingEffect = await getPendingSpellEffect(parseInt(sessionId));
      // Item 6: a pending Backlash reduction owns the reported total
      // when it is newer than any pending spell effect (both ride
      // the same reported-total channel). When it consumes the total,
      // the older spell effect waits for a later report.
      let backlashConsumed = false;
      if (!attackOutcome && !preRollConsumed && !healRes) {
        const scfgB = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
        const backlash = scfgB.pendingBacklashReduction || null;
        const backlashFirst = backlash && (!pendingEffect || (backlash.postedAt || 0) > (pendingEffect.postedAt || 0));
        if (backlashFirst) {
          let reportedTotal = null;
          if (Number.isInteger(dice.value.damage)) reportedTotal = dice.value.damage;
          else {
            const m = action.trim().match(/^(\d{1,3})\s*$/);
            if (m) reportedTotal = parseInt(m[1], 10);
          }
          if (reportedTotal !== null && reportedTotal >= 0) {
            const essB = await import('../services/enemySpellService.js');
            await essB.resolveBacklashReduction(parseInt(sessionId), reportedTotal);
            backlashConsumed = true;
            const freshB = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (freshB) session.session_config = freshB.session_config;
          }
        }
      }
      if (pendingEffect && !attackOutcome && !preRollConsumed && !healRes && !backlashConsumed) {
        let reportedTotal = null;
        if (Number.isInteger(dice.value.damage)) {
          reportedTotal = dice.value.damage;
        } else {
          const m = action.trim().match(/^(\d{1,3})\s*$/);
          if (m) reportedTotal = parseInt(m[1], 10);
        }
        if (reportedTotal !== null && reportedTotal >= 0) {
          effectOutcome = await resolveReportedSpellEffect(parseInt(sessionId), session.character_id, reportedTotal);
          if (effectOutcome) {
            actionForLlm = action;
            const hero = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]);
            const said = effectsSaid(effectOutcome.outcomes, (n) => isPlayerRef(n, hero?.name, hero?.nickname));
            // In a fight the sum goes to the roll panel; outside one there is no panel, so it is read.
            const seqEff = await getCurrentEncounterSeq(sidN).catch(() => null);
            const fighting = !!(seqEff && await getTurnState(sidN, seqEff).catch(() => null));
            if (fighting && effectOutcome.line) rollMath.push(spoken(effectOutcome.line));
            engineLines.push(...(said.length && (fighting || !effectOutcome.line) ? said : effectOutcome.line ? [effectOutcome.line] : []));
            if (effectOutcome.after?.length) {
              engineLines.push(...effectOutcome.after);
              engineFacts.push(`[SPELL: system fact, binding: ${effectOutcome.after.join(' ')}]`);
            }
            if (effectOutcome.concentrationCheck?.pending) await queueConcentrationSaves(sidN, [effectOutcome.concentrationCheck]);
            const fresh = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
            if (fresh) session.session_config = fresh.session_config;
          }
        }
      }
    } catch (err) {
      console.warn('[spells] pending spell effect resolution failed (non-fatal):', err.message);
    }

    // Q7: a blow at somebody already out of it is said plainly before anything is spent, and
    // the player chooses again. Decided on the record: no call is made.
    const seqAtStart = await getCurrentEncounterSeq(sessionId).catch(() => null);
    const nothingSettled = !preRollConsumed && !attackOutcome && !healRes && !fallbackAttack && !reactionResolved;
    if (seqAtStart && !afterDeath && !combatIntent && !sceneIntent && nothingSettled && !reportedD20(action) && await isPlayersTurn(sidN)
      && (await pendingPlayerRolls(sidN)).length === 0) {
      const no = await impossibleTarget(sidN, seqAtStart, action).catch((err) => { console.warn('[turn] target check failed (non-fatal):', err.message); return null; });
      if (no) {
        await ensurePlayLog(session);
        await appendPlayLog(sessionId, [typed, { role: 'assistant', content: no.say }]);
        return res.json({
          narrative: no.say, messageCount: safeParse(session.messages, []).length, rollPrompts: [], turnOpen: true,
          turnState: await liveTurnState(sidN, safeParse(session.session_config, {})),
        });
      }
    }
    // Numbers that settle nothing while an attack waits on its die: asked for again, never told as a blow.
    if (/^[\d\s,+]+$/.test(action.trim()) && nothingSettled && !afterDeath) {
      const still = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      const asks = still?.pendingAttack?.attackerKind === 'player' ? await pendingRollPrompts(sidN, still).catch(() => []) : [];
      if (asks.length) {
        const say = `Those numbers are not what these dice can show. Roll again, or send them as they stand.\n\n${asks.join('\n')}`;
        await ensurePlayLog(session);
        await appendPlayLog(sessionId, [typed, { role: 'assistant', content: say }]);
        return res.json({ narrative: say, messageCount: safeParse(session.messages, []).length, rollPrompts: asks, turnState: await liveTurnState(sidN, still) });
      }
    }
    // What the dice alone decide, the engine says itself: the order of the fight, a blow
    // that landed and waits on its damage, a turn ended. The DM is asked once there is
    // something to tell, never to tell a blow before it is known (A4).
    const onlyDice = /^[\d\s,+]+$/.test(action.trim());
    const turnEnds = endPressed || wantsToEnd(action);
    // What the table must hear (their nerve gone, a resistance burned): the DM's to say, and
    // seen to have been said below.
    const toTell = await takeAnnouncements(sidN, seqAtStart).catch(() => []);
    if (toTell.length) {
      const f = `[ANNOUNCE: engine fact, binding. ${toTell.map((a) => a.say).join(' ')} Say this in this reply, in your own voice, with every name and number in it.]`;
      engineFacts.push(f);
      actionForLlm = `${actionForLlm}\n\n${f}`;
    }
    let engineSpeaks = null;
    if (seqAtStart && !afterDeath && !fightEnding) {
      if (initiativeRes && onlyDice) engineSpeaks = initiativeSaid(initiativeRes);
      else if (attackOutcome?.awaitingDamage && onlyDice) engineSpeaks = partyAttackSaid(attackOutcome, { isPlayer: true });
      else if (intentOutcome?.speaks) engineSpeaks = '';
      else if (nothingSettled && onlyEnds(action) && await isPlayersTurn(sidN)) engineSpeaks = '';
    }
    // The low roll reads the same for honest and lying: no model writes a word round it.
    if (readSpeaks && onlyDice && engineSpeaks == null && !afterDeath) engineSpeaks = readSpeaks;
    if (initiativeRes && engineSpeaks == null) engineLines.push(initiativeSaid(initiativeRes));

    const messages = safeParse(session.messages, []);
    // The chapter block is the live one every turn: quest states, the clock and
    // a chapter advance all show at once, and the earlier chapter's text is gone.
    if (rowCampaign && messages[0]?.role === 'system') {
      // recall-in-play: record what changed since the last turn before choosing what to recall.
      await syncLedger(playCampaignId).catch((e) => console.error('[recall] capture failed:', e.message));
      messages[0] = { ...messages[0], content: await refreshChapterBlock(messages[0].content, playCampaignId, { voices: scene.voices }) };
    }

    if (messages[0]?.role === 'system') {
      messages[0] = { ...messages[0], content: await refreshWeather(messages[0].content, session.character_id).catch((e) => { console.error('[live-state] weather failed (non-fatal):', e.message); return messages[0].content; }) };
    }

    // Inject active conditions as context (v1.0.190: the server's
    // stored state is the authority — conditions persist across
    // sessions and are mechanically enforced, so the note is built
    // from the DB whenever the server has any. The client-supplied
    // activeConditions remains only as a fallback for state the
    // server has never seen.)
    let conditionNote = null;
    try {
      const party = await getPartyConditions(session.character_id);
      if (party.player.length > 0 || Object.keys(party.companions).length > 0) {
        conditionNote = formatConditionsForAI(party.player, party.companions);
        if (conditionNote) {
          conditionNote += ' These are applied mechanically by the system (disadvantage, auto-failed saves, attack modifiers) — narrate their effects; do not apply them a second time.';
        }
      }
    } catch (err) {
      console.warn('[conditions] server condition lookup failed (non-fatal):', err.message);
    }
    if (!conditionNote && activeConditions) {
      conditionNote = formatConditionsForAI(activeConditions.player, activeConditions.companions);
    }
    if (conditionNote) {
      messages.push({ role: 'user', content: conditionNote });
    }

    // The local model must be reachable, with its model installed.
    const llmStatus = await llm.checkStatus();
    if (!llmStatus.available) {
      return res.status(503).json({ error: "Your Dungeon Master isn't ready", details: llmStatus.error });
    }

    // Pillar 5: inject the repetition ledger into the system prompt so the DM
    // sees "Recently used imagery — do not reuse" before composing the next
    // response. Builds an augmented messages array without mutating the
    // original (which is const). Silent-fail on read errors.
    // Per-turn system-prompt suffixes. Two blocks are re-appended fresh each
    // turn — current vitals (Phase 3.1) and the repetition ledger — and BOTH
    // must be stripped before re-appending.
    //
    // One combined strip, not two: these blocks sit at the tail of the prompt
    // and the old ledger-only regex consumed `[\s\S]*` to the end of the
    // string. Stripping only the ledger would either delete a vitals block
    // appended after it, or let a vitals block appended before it accrete
    // every turn forever. Anchoring on whichever tail block comes first and
    // cutting from there rebuilds the suffix cleanly. (TURN_SUFFIX_RE, liveStateService.)
    let augmentedMessages = messages;
    try {
      let suffix = '';

      // Vitals first — the DM must see current HP before composing the turn. This block is the
      // only place the prompt states them.
      try {
        suffix += await vitalsBlock(session.character_id, { sessionId: parseInt(sessionId), voices: scene?.voices });
      } catch (e) {
        // A vitals read must never cost the player their turn.
        console.error('[live-state] vitals failed (non-fatal):', e.message);
      }

      const { getLedger, formatRepetitionLedger } = await import('../services/repetitionLedgerService.js');
      const ledger = await getLedger(parseInt(sessionId));
      const ledgerBlock = formatRepetitionLedger(ledger);
      if (ledgerBlock) suffix += ledgerBlock;

      // Perception pre-roll: the active dungeon's bank, re-appended fresh
      // each turn like vitals and the ledger (stripped by TURN_SUFFIX_RE
      // above). Lists who holds a number — never the numbers.
      const bankBlock = await formatActiveBankBlock(parseInt(sessionId));
      if (bankBlock) suffix += bankBlock;

      // light-and-components: the room's light and what each party member
      // sees in it.
      try {
        const lightBlock = await formatLightBlock(session.character_id, parseInt(sessionId));
        if (lightBlock) suffix += lightBlock;
      } catch (e) { console.error('[light] prompt block failed (non-fatal):', e.message); }

      if (suffix && messages[0] && messages[0].role === 'system' && messages[0].content) {
        const cleaned = messages[0].content.replace(TURN_SUFFIX_RE, '');
        augmentedMessages = [
          { ...messages[0], content: cleaned + suffix },
          ...messages.slice(1)
        ];
      }
    } catch (err) {
      // Silent-fail — ledger is polish.
    }
    // The prompt as it stands, before what is told once is added to it. This is what is kept,
    // and what each enemy's turn is built from: an old result in it was told again on
    // every turn after (A2).
    const cleanPrompt = augmentedMessages.find((m) => m.role === 'system')?.content || '';

    // Marker correction injection: if a previous turn emitted a marker that
    // failed schema validation (or broke a response rule), the failure was
    // stashed on session_config. Surface it in the system prompt now so the
    // AI can re-emit correctly. Entries retry for a few turns (see
    // markerCorrectionRetry.js) instead of being consumed unconditionally —
    // but each entry still carries an attempt count, so the same note never
    // accretes forever. Player never sees any of this; it lives entirely
    // in the system-prompt layer.
    try {
      const cfg = safeParse(session.session_config, {});
      const correctionText = renderCorrectionText(cfg.pendingMarkerCorrections);
      if (correctionText && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
        const correctionBlock = `\n\n══════════════ MARKER CORRECTION NEEDED (from last turn) ══════════════\n${correctionText}\n═══════════════════════════════════════════════════════════════════════\n`;
        augmentedMessages = [
          { ...augmentedMessages[0], content: augmentedMessages[0].content + correctionBlock },
          ...augmentedMessages.slice(1)
        ];
      }
    } catch (err) {
      // Silent-fail — correction is additive.
    }

    // ROLL RESULT injection: checks resolved by the system are facts the
    // DM must narrate — the PC outcome resolved at the top of this turn,
    // plus any companion/NPC/enemy outcomes the ROLL_REQUEST handler
    // stashed on session_config last turn (consumed once, here).
    try {
      let rollBlock = rollOutcome
        ? (rollOutcome.perceptionBank ? formatPerceptionBankBlock(rollOutcome) : formatRollOutcomeBlock(rollOutcome))
        : '';
      // feat-addition-14 (Silver Tongue): the contest's result is a fact.
      if (rollOutcome?.contest) {
        const { formatContestFact } = await import('../services/featMechanicsService.js');
        rollBlock += `\n\n${formatContestFact(rollOutcome.contest)}`;
      }
      const freshCfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      if (engineSpeaks == null && Array.isArray(freshCfg.recentRolls) && freshCfg.recentRolls.length > 0) {
        owesPrice = freshCfg.recentRolls.some(costly);
        for (const r of freshCfg.recentRolls) rollBlock += r.perceptionUse ? formatPerceptionUseBlock(r) : formatRollOutcomeBlock(r);
        delete freshCfg.recentRolls;
        await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(freshCfg), sessionId]);
        session.session_config = JSON.stringify(freshCfg);
      }
      if (rollBlock && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
        augmentedMessages = [
          { ...augmentedMessages[0], content: augmentedMessages[0].content + rollBlock },
          ...augmentedMessages.slice(1)
        ];
      }
    } catch (err) {
      // Silent-fail — roll outcome injection is additive.
    }

    // TIME EVENT injection (v1.0.188): rests and time advances resolved by
    // the REST / TIME_ADVANCE handlers last turn are facts the DM must
    // narrate — consumed once from session_config, same pattern as rolls.
    try {
      const tcfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      if (engineSpeaks == null && Array.isArray(tcfg.recentTimeEvents) && tcfg.recentTimeEvents.length > 0) {
        let timeBlock = '';
        for (const evt of tcfg.recentTimeEvents) timeBlock += formatTimeEventBlock(evt);
        delete tcfg.recentTimeEvents;
        await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(tcfg), sessionId]);
        session.session_config = JSON.stringify(tcfg);
        if (timeBlock && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
          augmentedMessages = [
            { ...augmentedMessages[0], content: augmentedMessages[0].content + timeBlock },
            ...augmentedMessages.slice(1)
          ];
        }
      }
    } catch (err) {
      // Silent-fail — time event injection is additive.
    }

    // ATTACK RESULT injection (combat-real B2): party attacks resolved
    // by the engine — the PC's at the top of this turn, companions'
    // during last turn — are facts the DM narrates. Consumed once from
    // session_config, same pattern as TIME EVENT.
    try {
      const acfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      // A blow that waited on its damage is over once the damage is in.
      if (Array.isArray(acfg.recentAttacks) && !acfg.pendingDamage) acfg.recentAttacks = acfg.recentAttacks.filter((a) => !a.awaitingDamage);
      if (engineSpeaks == null && Array.isArray(acfg.recentAttacks) && acfg.recentAttacks.length > 0) {
        const attackBlock = await formatAttackOutcomeBlock(acfg.recentAttacks);
        delete acfg.recentAttacks;
        await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(acfg), sessionId]);
        session.session_config = JSON.stringify(acfg);
        if (attackBlock && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
          augmentedMessages = [
            { ...augmentedMessages[0], content: augmentedMessages[0].content + '\n\n' + attackBlock },
            ...augmentedMessages.slice(1)
          ];
        }
      }
    } catch (err) {
      // Silent-fail — attack outcome injection is additive.
    }

    // arcana-spells-feats: the spells still running, and what can be done with them.
    try {
      const held = await magicFeatLines(session.character_id);
      const ofSubclass = await subclassLines(session.character_id);
      const running = [await runningSpellsBlock(sidN), await castingNotes(session.character_id), held.length ? `FEATS OF MAGIC (engine-enforced):\n  ${held.join('\n  ')}` : '', ofSubclass.length ? `SUBCLASS FEATURES IN PLAY (engine-enforced):\n  ${ofSubclass.join('\n  ')}` : ''].filter(Boolean).join('\n');
      if (running && engineSpeaks == null && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
        augmentedMessages = [{ ...augmentedMessages[0], content: `${augmentedMessages[0].content}\n${running}` }, ...augmentedMessages.slice(1)];
      }
    } catch (err) { console.error('[spells] running spells were not listed (non-fatal):', err.message); }

    // SPELL EFFECT injection (spell-damage build): pending spell
    // damage/healing asks and resolved spell effects are facts for
    // the DM, same consume-once pattern as ATTACK RESULT.
    try {
      const scfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      if (engineSpeaks == null && Array.isArray(scfg.recentSpellEffects) && scfg.recentSpellEffects.length > 0) {
        const spellBlock = formatSpellEffectBlock(scfg.recentSpellEffects);
        delete scfg.recentSpellEffects;
        await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(scfg), sessionId]);
        session.session_config = JSON.stringify(scfg);
        if (spellBlock && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
          augmentedMessages = [
            { ...augmentedMessages[0], content: augmentedMessages[0].content + '\n\n' + spellBlock },
            ...augmentedMessages.slice(1)
          ];
        }
      }
    } catch (err) {
      // Silent-fail — spell effect injection is additive.
    }

    // SPELL NOTICE injection (combat item 6): repeat-save asks,
    // superseded effects, and expired counters are system facts for
    // the DM — same consume-once pattern as the blocks above.
    try {
      const scfgN = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      if (engineSpeaks == null && Array.isArray(scfgN.pendingDmNotices) && scfgN.pendingDmNotices.length > 0) {
        const noticeBlock = '[SPELL NOTICE — system facts for the DM. ' + scfgN.pendingDmNotices.join(' ') + ']';
        delete scfgN.pendingDmNotices;
        await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(scfgN), sessionId]);
        session.session_config = JSON.stringify(scfgN);
        if (augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
          augmentedMessages = [
            { ...augmentedMessages[0], content: augmentedMessages[0].content + '\n\n' + noticeBlock },
            ...augmentedMessages.slice(1)
          ];
        }
      }
    } catch (err) {
      // Silent-fail — notice injection is additive.
    }

    // COMBAT TURN STATE injection (combat item 3, Tier 1, Q1
    // consequence): every DM prompt during combat carries whose turn
    // it is and the order, so the DM emits ATTACK for the right
    // combatant and TURN_ADVANCE at the right time. Additive and
    // silent-fail like the ATTACK RESULT block above. After COMBAT_END
    // the turn-state row is deleted (see below), so no stale block
    // fires into post-combat prompts.
    try {
      const turnEncounterSeq = await getCurrentEncounterSeq(sessionId);
      if (turnEncounterSeq) {
        const turnState = await markedTurnState(sessionId, turnEncounterSeq);
        const picture = turnState?.currentTurn ? await fightFactsBlock(sidN, turnEncounterSeq, turnState.currentTurn.key) : '';
        const turnBlock = turnState ? `${formatTurnStateBlock(turnState)}${picture ? `\n\n${picture}` : ''}` : '';
        if (turnBlock && augmentedMessages[0]?.role === 'system' && augmentedMessages[0]?.content) {
          augmentedMessages = [
            { ...augmentedMessages[0], content: augmentedMessages[0].content + '\n\n' + turnBlock },
            ...augmentedMessages.slice(1)
          ];
        }
      }
    } catch (err) {
      // Silent-fail — turn state injection is additive.
    }

    // Apply the rolling session summary (Follow-up #3). If this session has
    // one, it replaces the summarized prefix with a compact "PREVIOUS SCENES —
    // SUMMARY" user message. Keeps the most recent KEEP_TAIL_MESSAGES turns
    // verbatim. No-op if the session hasn't crossed the roll threshold yet.
    let messagesToSend = augmentedMessages;
    try {
      const { applyToMessages } = await import('../services/rollingSummaryService.js');
      const rolled = applyToMessages(session, augmentedMessages);
      if (rolled.summaryInjected) {
        messagesToSend = rolled.messages;
        console.log(
          `[rolling-summary] session ${sessionId}: applied summary, compacted ${rolled.originalCount} → ${rolled.finalCount} messages`
        );
      }
    } catch (err) {
      // Silent-fail — falls back to pre-compaction messages.
    }

    // Whoever speaks remembers what was said in their hearing. What is sent is cut to
    // that; what is kept is whole.
    // (Storing the summarized copy applied the summary again every turn, and each time
    // dropped messages no summary had taken in.)
    const wholeHistory = augmentedMessages.filter((m) => m.role !== 'system');
    if (scene?.voices.length) {
      // Their own memory, word for word. A summary is of everybody's, so it is not used.
      const privateAt = await intake.privateLines(sidN).catch(() => new Map());
      const heard = (await heardBy(playCampaignId, augmentedMessages, scene.voices, { privateAt })).filter((m) => m.role !== 'system');
      messagesToSend = [...augmentedMessages.filter((m) => m.role === 'system'), ...heard.slice(-MAX_HEARD)];
    }
    // Reactive context-window compression as a safety net. With rolling
    // summaries in place this should rarely fire — but we keep it for
    // cases where summarization lags behind (e.g. rapid-fire turns).
    const compressionCheck = shouldCompress(messagesToSend);

    if (compressionCheck.needsCompression) {
      console.log(`Context compression triggered (${compressionCheck.urgency}): ${compressionCheck.totalTokens} estimated tokens`);
      try {
        // A summary of everything is no one person's memory: whoever speaks gets the newest of what they heard.
        messagesToSend = scene?.voices.length
          ? [...messagesToSend.filter((m) => m.role === 'system'), ...messagesToSend.filter((m) => m.role !== 'system').slice(-20)]
          : await compressMessageHistory(forRecords(messagesToSend), parseInt(sessionId));
        console.log(`Compressed to ${messagesToSend.length} messages`);
      } catch (compressError) {
        console.error('Context compression failed, using full history:', compressError.message);
      }
    }

    // A fight's narration is open, and so is the telling of what was just revealed. A
    // press or a search the engine has already decided is left as it was.
    const fightOn = !!(await getCurrentEncounterSeq(sessionId).then((seq) => (seq ? getTurnState(sidN, seq) : null)).catch(() => null));
    // invention-fix: on a direct question of fact the engine decides the answer now,
    // before the model writes, and speaks it itself afterwards.
    // character-voices (Zach, 2026-12-22): an ordinary question is voiced by the DM instead,
    // from the facts and limits the engine gives it. What is locked stays fenced.
    let fence = null;
    let voiced = null;
    // Reading somebody asks them nothing, so there is no question here for the engine to answer.
    const reading = !!scene && !fightOn && !rollOutcome && !intentOutcome && isReading(action);
    if (scene && !reading && !revealedNow.length && !fightOn && !intentOutcome) {
      // gameplay-fixes (Zach, 2026-12-26): a message may ask for several things. Each question is
      // judged by itself, and what the DM may tell of the message still goes to the DM.
      const judge = actionForLlm.startsWith(action) ? requestedTurn : protectedTurn;
      try { fence = await judge(playCampaignId, scene, action); }
      catch (err) { console.error('[protected] verdict failed; the turn is open:', err.message); }
      if (fence?.voiced) { voiced = fence; fence = null; }
    }
    // The DM's own part of a message whose other part the engine answers: all it is sent of it.
    const openPart = fence?.open ?? null;
    if (openPart !== null) actionForLlm = `${openPart}${actionForLlm.slice(action.length)}`;
    const fenced = !!fence && openPart === null;
    const told = openPart ?? action;
    // self-knowledge-invention: on an open turn, the one person spoken to asked how they
    // feel or what they mean to do; what they say is theirs, and is recorded.
    let selfAsk = null;
    if (scene && !fence && !voiced && !revealedNow.length && !fightOn && !intentOutcome) {
      try { selfAsk = await selfStateAsk(playCampaignId, scene, action); }
      catch (err) { console.warn('[self] feeling check failed (non-fatal):', err.message); }
    }
    // open-turn-news (Zach, 2026-12-20): on an open turn, a speaker the record links to
    // somebody away may tell ordinary news of their life. A question of fact never gets it.
    let news = { text: '', offered: [] };
    if (scene && !fence && !voiced && !revealedNow.length && !fightOn && !intentOutcome) {
      news = await newsDirective(playCampaignId, scene).catch((err) => { console.warn('[news] directive failed (non-fatal):', err.message); return news; });
    }

    let result;
    // Phase 4a SC-4a.1 — `__aiLogId` is the ai_call_log row for this turn
    // (null if logging persistence failed). Threaded into the marker-dispatch
    // annotation below.
    let __aiLogId = null;
    // kimi-integration: which voice told this turn ('kimi' | 'gemma'), and its thinking effort.
    let turnVoice = null;
    let turnEffortNow = null;
    // prompt-diet: what this moment needs to be told. Read once, for every call of the turn.
    const situation = await readSituation({ sessionId: sidN, characterId: session.character_id, campaignId: rowCampaign ? playCampaignId : null, action, messages, intent: !!(combatIntent || sceneIntent) });
    if (engineSpeaks != null) {
      // Never an empty turn in the history: the voice service refuses one.
      const keptAs = engineSpeaks || (intentOutcome?.speaks ? engineLines.join(' ') : '') || 'Your turn ends.';
      actionForLlm = action;
      result = { narrative: engineSpeaks, messages: [{ role: 'system', content: cleanPrompt }, ...wholeHistory, { role: 'user', content: action }, { role: 'assistant', content: keptAs }] };
    } else {
      // leanPrompt=true strips MECHANICAL MARKERS for this call;
      //   we restore the full prompt to messages[0] before persisting so the toggle is reversible.
      const systemMessage = messagesToSend.find(m => m.role === 'system');
      const systemPrompt = systemMessage?.content || '';
      const shapedPrompt = shapePrompt(systemPrompt, situation);
      const apiSystemPrompt = leanPrompt ? applyLeanTransforms(shapedPrompt) : shapedPrompt;
      const resting = afterDeath || fenced ? '' : await restDirective(sidN, session.character_id, told).catch((err) => { console.warn('[rest] facts not gathered (non-fatal):', err.message); return ''; });
      if (resting) actionForLlm = `${actionForLlm}\n\n${resting}`;
      const counted = afterDeath || fenced ? '' : await purseNote(session.character_id, told).catch(() => '');
      if (counted) actionForLlm = `${actionForLlm}\n\n${counted}`;
      const meeting = afterDeath || fenced || combatIntent ? '' : await meetingDirective(sidN, session.character_id, messages).catch((err) => { console.warn('[meeting] no reminder (non-fatal):', err.message); return ''; });
      if (meeting) actionForLlm = `${actionForLlm}\n\n${meeting}`;
      const blast = seqAtStart ? await hearAnswer(sidN) : null;
      if (blast) actionForLlm = `${actionForLlm}\n\n${blast}`;
      if (clockNews.length) actionForLlm = `${actionForLlm}\n\n${clockNews.join('\n')}`;
      // feat-addition-14: a held feat the player names in this action gets
      // its marker directive next to the action (recency); the clean action
      // is what persists (the swap-back below matches actionForLlm).
      try {
        const { featActionDirective } = await import('../services/featMechanicsService.js');
        const fr = await dbGet('SELECT feats FROM characters WHERE id = ?', [session.character_id]);
        actionForLlm += featActionDirective(fr?.feats, told);
        actionForLlm += await magicFeatDirective(session.character_id, told);
        actionForLlm += await subclassDirective(session.character_id, told);
      } catch { /* the directive is best-effort */ }
      try {
        const speciesRow = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
        actionForLlm += speciesActionDirective(speciesRow, told);
      } catch { /* the directive is best-effort */ }
      actionForLlm += lightActionDirective(told);
      // in-session-memory: what these voices heard before the history sent. Like the
      // note below it rides the action for this turn only, and is never stored. A
      // protected turn needs none: the engine states that answer itself.
      let carry = null;
      if (scene?.voices.length && !fenced) {
        const people = [...scene.here.people, ...scene.here.company];
        // fact-intake-build: captured records chosen by relevance; the word rules for any turn not captured.
        carry = await intake.carryFor({
          campaignId: playCampaignId, sessionId: sidN, messages: augmentedMessages, voices: scene.voices,
          sent: messagesToSend, action: told, people, search: intakeSearch,
          names: people.filter((p) => scene.voices.includes(p.npcId)).map((p) => p.name).join(' and '),
        }).catch((err) => {
          console.warn('[intake] carry-over by relevance failed; the word rules carry it:', err.message);
          return heardEarlier(augmentedMessages, scene.voices, { sent: messagesToSend, action: told, people, names: people.filter((p) => scene.voices.includes(p.npcId)).map((p) => p.name).join(' and ') });
        });
        if (carry.block) actionForLlm = `${actionForLlm}\n\n${carry.block}`;
      }
      // roleplaying-systems-review: companions take their own turn in the talk.
      const floor = fightOn || fenced || afterDeath || reading || revealedNow.length || intentOutcome ? null
        : await giveFloor({ sessionId: sidN, characterId: session.character_id, campaignId: scene ? playCampaignId : null, scene, action: told })
          .catch((err) => { console.error('[floor] no turn given (non-fatal):', err.message); return null; });
      if (scene) {
        scene.floor = floor?.people || [];
        const note = fenced ? fence.directive : await sceneDirective(playCampaignId, scene);
        if (note) actionForLlm = `${actionForLlm}\n\n${note}`;
        if (openPart !== null) actionForLlm = `${actionForLlm}\n\n${fence.directive}`;
        if (voiced) actionForLlm = `${actionForLlm}\n\n${voiced.directive}`;
        if (news.text) actionForLlm = `${actionForLlm}\n\n${news.text}`;
        if (selfAsk) actionForLlm = `${actionForLlm}\n\n${selfStateDirective(selfAsk)}`;
      }
      if (scene && !fenced) {
        const talk = await talkBlock(playCampaignId, { voices: scene.voices, action: told }).catch((err) => { console.error('[talk] record not read (non-fatal):', err.message); return ''; });
        if (talk) actionForLlm = `${actionForLlm}\n\n${talk}`;
      }
      if (floor) actionForLlm = `${actionForLlm}\n\n${floor.directive}`;
      // companions-systems-review: somebody is asked along; else whatever is wrong shows, or somebody has grown. One at a time.
      if (!fightOn && !fenced && !afterDeath && !reading && !intentOutcome) {
        try {
          const asked = await askDirective({ characterId: session.character_id, sessionId: sidN, action: told, scene });
          const company = asked || (revealedNow.length ? '' : await signDirective(session.character_id, sidN, scene?.voices) || await levelDirective(session.character_id, sidN));
          if (company) actionForLlm = `${actionForLlm}\n\n${company}`;
          for (const save of await savesOutsideFight(session.character_id, sidN)) {
            companionSaves.push(save);
            actionForLlm = `${actionForLlm}\n\n${companionSaveNote(save)}`;
            engineFacts.push(companionSaveNote(save));
          }
        } catch (err) { console.error('[company] nothing was said to the DM of the company (non-fatal):', err.message); }
      }
      if (reading) actionForLlm = `${actionForLlm}\n\n${READING_NOTE}`;
      // Phase 4a SC-4a.1 — wrap with the call logger. wrapLlmCallWithId
      // returns { result: <continueSession return>, logId } so the marker
      // dispatch pass below can amend the row with markers_detected,
      // marker_failures, triggered_correction_loop. logId is null when
      // logging persistence fails (best-effort; never blocks gameplay).
      // recall-in-play diagnostic: which selected records are in the exact prompt sent. Keys only.
      let recallTrace = null;
      if (scene) {
        try {
          recallTrace = recallDelivery(apiSystemPrompt, await recall(playCampaignId, { voices: scene.voices }));
          if (recallTrace.missing.length || recallTrace.omittedForBudget.length) console.log(`[recall] session ${sessionId}: missing ${recallTrace.missing.join(' ') || 'none'}; over budget ${recallTrace.omittedForBudget.join(' ') || 'none'}`);
        } catch (e) { console.warn('[recall] diagnostic failed (non-fatal):', e.message); }
      }
      // kimi-integration: how hard the main voice thinks on this turn, and
      // whether the writing is shown as it arrives. Only an UNFENCED turn
      // streams: a protected or guarded reply may be trimmed or thrown away
      // by the engine after it is written, and the player must never see
      // words the fence removes (the fences stay exactly as they are).
      if (voiceFor('dm') === 'kimi') {
        const encSeq = fightOn ? await getCurrentEncounterSeq(sessionId).catch(() => null) : null;
        turnEffortNow = await turnEffort({ action, sessionId: sidN, encounterSeq: encSeq });
      }
      // A fight's words are checked against the record before they are shown, and so is a reply
      // that may start one (nobody fights before somebody commits): nothing streams.
      // Nor while they carry a thing nobody knows: the DM may guess its name (loot-systems-review).
      const fencedTurn = await carriesUnknown(session.character_id).catch(() => true) || !!fence || fightOn || !!situation?.fightRules || !!(scene && !revealedNow.length && !fightOn);
      const liveStream = !fencedTurn && hasSubscribers(sessionId) ? streamTo(sessionId) : null;
      const wrapped = await wrapLlmCallWithId(
        {
          character_id: session.character_id,
          campaign_id: session.campaign_id,
          session_id: parseInt(sessionId),
          prompt_builder: 'dmPromptBuilder',
          call_purpose: 'gameplay_turn',
          system_prompt: apiSystemPrompt,
          // Logs what was actually sent, dice directive included — otherwise a
          // turn where the AI ignored a binding roll is undiagnosable from the log.
          user_message: actionForLlm,
          conversation_history: messagesToSend.filter(m => m.role !== 'system'),
          metadata: {
            lean_prompt: !!leanPrompt,
            prompt_shape: shapeTrace(systemPrompt, shapedPrompt, situation),
            ...(recallTrace ? { recall: recallTrace } : {}),
            // Counts only, never the words.
            ...(carry ? { heard_carry: { carried: carry.carried, omitted: carry.omitted, tokens: carry.tokens, captured: carry.captured ?? 0, legacy: carry.legacy ?? carry.carried, ...(carry.search ? { search: carry.search } : {}) } } : {}),
            player_dice: diceDirective ? dice.value : null
          }
        },
        (chatOptions) => llm.continueSession(
          apiSystemPrompt, messagesToSend, actionForLlm, 'dm',
          {
            ...chatOptions, sessionId, purpose: 'gameplay_turn',
            ...(turnEffortNow ? { effort: turnEffortNow } : {}),
            onVoice: (v) => { turnVoice = v.voice; },
            ...(liveStream ? { onDelta: liveStream.onDelta } : {}),
          }
        ).finally(() => liveStream?.done())
      );
      const turnResult = wrapped.result;
      __aiLogId = wrapped.logId;  // threaded into the marker-dispatch annotation below
      if (turnResult.messages?.[0]?.role === 'system') {
        turnResult.messages[0] = { role: 'system', content: cleanPrompt || systemPrompt };
      }
      result = {
        narrative: turnResult.response,
        messages: [turnResult.messages[0], ...wholeHistory, ...turnResult.messages.slice(-2)]
      };
    }
    const turnFrom = result.messages.length - 2;

    // A player working on somebody gets what that person would say, not a secret the
    // model made up because it was given none (campaign-secrets-knowledge).
    const guarded = async (reply, opts) => {
      const system = messagesToSend.find((m) => m.role === 'system')?.content || '';
      const kept = await guardReply(playCampaignId, {
        scene, action, reply, strip: stripMarkers, ...opts,
        given: `${system}\n${messagesToSend.filter((m) => m.role !== 'system').map((m) => m.content).join('\n')}\n${actionForLlm}`,
        again: async (note) => {
          const shaped = shapePrompt(system, situation);
          const redo = await wrapLlmCallWithId(
            {
              character_id: session.character_id, campaign_id: session.campaign_id, session_id: sidN,
              prompt_builder: 'dmPromptBuilder', call_purpose: 'gameplay_turn_redo',
              system_prompt: shaped, user_message: `${actionForLlm}\n\n${note}`, conversation_history: messagesToSend.filter((m) => m.role !== 'system'), metadata: {},
            },
            (chatOptions) => llm.continueSession(shaped, messagesToSend, `${actionForLlm}\n\n${note}`, 'dm', { ...chatOptions, sessionId })
          );
          return withoutSelfAnswer(redo.result.response);
        },
      });
      if (kept.redo) console.log(`[knowledge] reply ${kept.code}: ${kept.redo === 1 ? 'written again' : 'the mask was played'}`);
      return kept.reply;
    };
    if (fence) {
      // No second call: what of the model's words is only voice, then the engine's core.
      // A failed check leaves the core standing alone.
      let composed;
      // self-knowledge-invention: a person's own life, decided now. The engine checks the
      // proposed answer before the player sees it, and writes it as fact only if it passes.
      const settledSelves = await settleInventions(fence, result.narrative, (turn, words) => settleInvention(playCampaignId, turn, words, { scene, action, sessionId: sidN, turnIndex: turnFrom }));
      const selfOutcome = fence.parts ? null : settledSelves[0] || null;
      if (fence.parts && settledSelves.length) fence.diagnostics.settled = settledSelves;
      try {
        if (openPart !== null) {
          // The DM told its own part as on any turn, under the reply guard; the engine's answers follow it.
          const words = await guarded(withoutSelfAnswer(result.narrative), { open: openPart, shut: fence.shut, voiced: fence.voicedPart });
          composed = { reply: putAfterWords(words, fence.core), diagnostics: { ...fence.diagnostics, voice: 'open', reasons: [], fallback: false } };
        } else composed = composeProtected(fence, withoutSelfAnswer(result.narrative), stripMarkers);
      }
      catch (err) {
        console.error('[protected] voice check failed; the engine core stands alone:', err.message);
        composed = { reply: fence.core, diagnostics: { ...fence.diagnostics, voice: 'discarded', reasons: ['check_failed'], fallback: true, extraModelCalls: 0 } };
      }
      result.narrative = composed.reply;
      result.messages[result.messages.length - 1] = { role: 'assistant', content: composed.reply };
      const d = composed.diagnostics;
      if (selfOutcome) d.self = { ...(d.self || {}), ...selfOutcome };
      console.log(`[protected] session ${sessionId}: topics ${d.topics.join(' ')}; verdict ${d.verdict}${d.self ? ` (self: ${d.self.case}${d.self.outcome ? ` ${d.self.outcome}` : ''})` : ''}; facts ${d.factKeys.join(' ') || 'none'}; voice ${d.voice}${d.reasons.length ? ` (${d.reasons.join(', ')})` : ''}; fallback ${d.fallback ? 'yes' : 'no'}`);
      if (__aiLogId != null) await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.protected', json(?)) WHERE id = ?", [JSON.stringify(d), __aiLogId]).catch(() => {});
    } else if (scene && !revealedNow.length && !fightOn) {
      try {
        const kept = await guarded(result.narrative, { voiced: !!voiced });
        if (kept !== result.narrative) {
          result.narrative = kept;
          result.messages[result.messages.length - 1] = { role: 'assistant', content: kept };
        }
      } catch (err) { console.warn('[knowledge] reply guard failed (non-fatal):', err.message); }
    }

    if (voiced && __aiLogId != null) await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.protected', json(?)) WHERE id = ?", [JSON.stringify(voiced.diagnostics), __aiLogId]).catch(() => {});

    // kimi-integration: a broken marker in the main voice's reply gets one cheap
    // marker-only re-ask before dispatch. A failed repair leaves the reply as it
    // was; validation and the correction loop below handle it as before.
    if (turnVoice === 'kimi' && result?.narrative) {
      try {
        const fixed = await repairMarkers(result.narrative, { sessionId: sidN });
        if (fixed.repaired.length) {
          result.narrative = fixed.text;
          const last = result.messages[result.messages.length - 1];
          if (last?.role === 'assistant') result.messages[result.messages.length - 1] = { ...last, content: fixed.text };
        }
        if ((fixed.repaired.length || fixed.missed.length) && __aiLogId != null) {
          await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.marker_repair', json(?)) WHERE id = ?", [JSON.stringify({ repaired: fixed.repaired, missed: fixed.missed }), __aiLogId]).catch(() => {});
        }
      } catch (err) { console.warn('[marker-repair] failed (non-fatal):', err.message); }
    }
    if (!fightOn && engineSpeaks == null && !afterDeath && !fightEnding && /\[(?:ENEMY_)?ATTACK\b/.test(result?.narrative || '')) {
      try {
        const me = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]);
        const before = [...wholeHistory].reverse().find((m) => m.role === 'assistant')?.content || '';
        const begun = await openMissingFight(result.narrative, { sessionId: sidN, action, scene: before, online: turnVoice === 'kimi', isPlayer: (n) => isPlayerRef(n, me?.name) || isPlayerRef(n, me?.nickname) });
        if (begun.opened) {
          result.narrative = begun.text;
          const last = result.messages[result.messages.length - 1];
          if (last?.role === 'assistant') result.messages[result.messages.length - 1] = { ...last, content: begun.text };
        }
      } catch (err) { console.warn('[open-fight] failed (non-fatal):', err.message); }
    }
    // roleplaying-systems-review: a roll that cannot be asked for (no chance at all, asked already
    // and nothing changed, a door with no key) is not asked for; and nobody speaks for the player's
    // character but the player. The reply is written again, once.
    if (engineSpeaks == null && !afterDeath && !fightOn && !fenced && result?.narrative) {
      const again = async (note, purpose) => {
        const system = messagesToSend.find((m) => m.role === 'system')?.content || '';
        const shaped = shapePrompt(system, situation);
        const redo = await wrapLlmCallWithId(
          { character_id: session.character_id, campaign_id: session.campaign_id, session_id: sidN, prompt_builder: 'dmPromptBuilder', call_purpose: purpose,
            system_prompt: shaped, user_message: `${actionForLlm}\n\n${note}`, conversation_history: messagesToSend.filter((m) => m.role !== 'system'), metadata: {} },
          (chatOptions) => llm.continueSession(shaped, messagesToSend, `${actionForLlm}\n\n${note}`, 'dm', { ...chatOptions, sessionId, purpose: 'gameplay_turn' })
        );
        return String(redo.result?.response || '').trim();
      };
      const keep = (text) => {
        result.narrative = text;
        result.messages[result.messages.length - 1] = { role: 'assistant', content: text };
      };
      const lastWords = [...wholeHistory].reverse().find((m) => m.role === 'user' && !/^\[|^[\d\s,+]+$/.test(String(m.content || '')))?.content || '';
      const theirWords = /^[\d\s,+]+$/.test(action) ? lastWords : action;
      try {
        const no = await askRefused({ sessionId: sidN, characterId: session.character_id, reply: result.narrative, action: theirWords });
        if (no) {
          const next = (await again(`${no}\n[SYSTEM: What you just wrote is thrown away: there is no roll here. Tell this moment again with the answer in it, in character, and end where the player can go on. No ROLL_REQUEST.]`, 'ask_refused')).replace(/\[ROLL_REQUEST\b[^\]]*\]/g, '').trim();
          keep(next || result.narrative.replace(/\[ROLL_REQUEST\b[^\]]*\]/g, '').trim());
          console.log(`[social] session ${sessionId}: a roll with nothing to roll for was told instead`);
        }
      } catch (err) { console.error('[social] could not check the roll asked for (non-fatal):', err.message); }
      // companions-systems-review: nobody leaves unwarned, and nobody's own goal is told for them.
      try {
        const held = await departureRefused({ characterId: session.character_id, sessionId: sidN, reply: result.narrative, action: theirWords });
        if (held) {
          const next = await again(`${held}\n[SYSTEM: What you just wrote is thrown away. Tell this moment again with that true, in character, and end where the player can go on.]`, 'departure_refused').catch(() => '');
          const still = !next || await departureRefused({ characterId: session.character_id, sessionId: sidN, reply: next, action: theirWords });
          keep(still ? withoutDepartures((next || result.narrative).replace(/\[COMPANION_LEAVES\b[^\]]*\]/gi, ''), await companyOf(session.character_id)) || result.narrative : next);
          console.log(`[company] session ${sessionId}: a departure the record does not bear was told again`);
        }
      } catch (err) { console.error('[company] the reply was not read for a departure (non-fatal):', err.message); }
      try {
        const read = await readForGoals(session.character_id, result.narrative, { action: theirWords });
        if (read.leaks.length) {
          const next = await again(LEAK_NOTE([...new Set(read.leaks.map((l) => l.name))]), 'goal_leak').catch(() => '');
          const after = next ? await readForGoals(session.character_id, next, { action: theirWords }) : read;
          keep(after.leaks.length ? withoutGoals(next || result.narrative, after.leaks) : next);
          console.log(`[company] session ${sessionId}: narration gave away what somebody wants and was written again`);
          if (__aiLogId != null) await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.goal_leak', ?) WHERE id = ?", [read.leaks.length, __aiLogId]).catch(() => {});
        }
      } catch (err) { console.error('[company] the reply was not read for what somebody wants (non-fatal):', err.message); }
      try {
        const given = `${lastWords}\n${action}`;
        const taken = spokenForPlayer(result.narrative, given);
        if (taken.length) {
          const next = await again(VOICE_NOTE(taken), 'player_voice').catch(() => '');
          keep(withoutTheirVoice(next || result.narrative, given));
          console.log(`[voice] session ${sessionId}: a reply spoke for the player's character and was written again`);
          if (__aiLogId != null) await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.player_voice', ?) WHERE id = ?", [taken.length, __aiLogId]).catch(() => {});
        }
      } catch (err) { console.error('[voice] the reply was not read for the player\'s voice (non-fatal):', err.message); }
    }
    // In a fight there is no writing a reply again: what may not be told is taken out.
    if (fightOn && engineSpeaks == null && result?.narrative) {
      const clean = await withoutCompanySecrets(session.character_id, result.narrative, action);
      if (clean !== result.narrative) {
        result.narrative = clean;
        result.messages[result.messages.length - 1] = { role: 'assistant', content: clean };
      }
    }
    // Q31, Q32: nobody comes to blows with people who could stop and talk until the dice say how
    // they feel. The reply is taken up again from there, and the player sees one story.
    try {
      if (engineSpeaks == null && !afterDeath && !fightEnding && /\[(?:COMBAT_START|MEETING)\b/.test(result?.narrative || '')) {
        const said = /^[\d\s,+]+$/.test(action) ? [...wholeHistory].reverse().find((m) => m.role === 'user' && !/^\[SYSTEM/.test(String(m.content)) && !/^[\d\s,+]+$/.test(String(m.content)))?.content || action : action;
        const reply = result.narrative;
        const starts = validateDmMarkers(reply).validByKey?.COMBAT_START;
        const start = Array.isArray(starts) ? starts[0] : starts;
        const meets = reply.match(/\[MEETING\b[^\]]*\bWho\s*=\s*"([^"]+)"[^\]]*\]/i);
        let note = null; let keep = '';
        if (start) {
          const gate = await gateFightStart({ sessionId: sidN, characterId: session.character_id, enemies: start.Enemies, action: said, violent: combatIntent === 'ambush',
            noRoll: start.NoRoll || null, defending: start.Defending || null, turned: /\[ATTITUDE_CHANGE\b[^\]]*Now\s*=\s*"?hostile/i.test(reply) });
          if (gate.hold) note = `${gate.note}\n[SYSTEM: What you just wrote has not happened: nobody has drawn on anybody. Tell this moment again from the player's action, with them as the engine says they are, and end where the player can answer. No COMBAT_START.]`;
        } else if (meets) {
          const r = await rollReaction(sidN, session.character_id, meets[1]);
          keep = reply.replace(/\[MEETING\b[^\]]*\]/gi, '').trim();
          if (r) note = `${attitudeFact(meets[1], r.attitude)}\n[SYSTEM: Go straight on from where you stopped: "${keep.slice(-240)}". Say how they take to the party, in a few sentences, without telling again what was told, and end where the player can answer.]`;
        }
        if (note) {
          const system = messagesToSend.find((m) => m.role === 'system')?.content || '';
          const shaped = shapePrompt(system, situation);
          const redo = await wrapLlmCallWithId(
            { character_id: session.character_id, campaign_id: session.campaign_id, session_id: sidN, prompt_builder: 'dmPromptBuilder', call_purpose: 'meeting',
              system_prompt: shaped, user_message: `${actionForLlm}\n\n${note}`, conversation_history: messagesToSend.filter((m) => m.role !== 'system'), metadata: {} },
            (chatOptions) => llm.continueSession(shaped, messagesToSend, `${actionForLlm}\n\n${note}`, 'dm', { ...chatOptions, sessionId, purpose: 'gameplay_turn' })
          );
          let next = String(redo.result?.response || '').replace(/\[MEETING\b[^\]]*\]/gi, '').trim();
          if (start) next = next.replace(/\[COMBAT_START\b[^\]]*\]/gi, '').trim();
          if (next) {
            result.narrative = [keep, next].filter(Boolean).join('\n\n');
            result.messages[result.messages.length - 1] = { role: 'assistant', content: result.narrative };
            console.log(`[meeting] session ${sessionId}: ${start ? 'a fight held back' : 'a meeting'}; the dice decided how they feel`);
          } else if (start) {
            result.narrative = reply.replace(/\[COMBAT_START\b[^\]]*\]/gi, '').trim();
          }
        }
      }
    } catch (err) { console.error('[meeting] could not settle how they take to the party (non-fatal):', err.message); }
    // The engine's answer to the other part of the message stands, whatever was told again above.
    if (openPart !== null && fence.core && !String(result.narrative).includes(fence.core)) {
      result.narrative = putAfterWords(result.narrative, fence.core);
      result.messages[result.messages.length - 1] = { role: 'assistant', content: result.narrative };
    }
    // Experience is paid once, at session end, from the record: no sentence gives any (experience-systems-review).
    const unpaid = withoutAwards(result.narrative);
    if (unpaid && unpaid !== result.narrative) {
      console.log(`[experience] session ${sessionId}: an award told in a sentence was taken out of the reply`);
      result.narrative = unpaid;
      result.messages[result.messages.length - 1] = { role: 'assistant', content: unpaid };
    }
    // The name of a thing nobody knows is never said, not even as a lucky guess.
    try {
      const heard = messagesToSend.filter((m) => m.role !== 'system').map((m) => m.content).join('\n');
      const bare = await withoutGuesses(result.narrative, { characterId: session.character_id, given: `${heard}\n${actionForLlm}` });
      if (bare !== result.narrative) {
        console.log(`[loot] session ${sessionId}: a guessed name was taken out of the reply`);
        result.narrative = bare;
        result.messages[result.messages.length - 1] = { role: 'assistant', content: bare };
      }
    } catch (err) { console.warn('[loot] the reply was not read for guessed names (non-fatal):', err.message); }
    if (__aiLogId != null && (turnVoice || turnEffortNow)) {
      await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.voice', ?, '$.effort', ?) WHERE id = ?", [turnVoice, turnEffortNow, __aiLogId]).catch(() => {});
    }
    // open-turn-news: who was offered news of whom (ids, link and days away only).
    if (__aiLogId != null && news.offered.length) {
      await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.news', json(?)) WHERE id = ?", [JSON.stringify(news.offered), __aiLogId]).catch(() => {});
    }

    // Strip the dice directive back out of the history about to be persisted.
    // Same discipline as the system-prompt restore above and the observation
    // block: a per-turn injection must not survive into stored history, where
    // it would replay "these numbers are authoritative" against a roll that
    // resolved twenty turns ago. Matched on the exact suffix and walked from
    // the end, so it can only ever hit the turn that was just sent.
    if (diceDirective && Array.isArray(result.messages)) {
      for (let i = result.messages.length - 1; i >= 0; i--) {
        const m = result.messages[i];
        if (m?.role === 'user' && typeof m.content === 'string' && m.content.endsWith(diceDirective)) {
          result.messages[i] = { ...m, content: action };
          break;
        }
      }
    }

    // Combat-loop fix: the engine facts (initiative, death save) rode the
    // action like the dice directive; store the clean action, and keep the
    // facts as system notes so the DM's history still has them.
    if (Array.isArray(result.messages)) {
      for (let i = result.messages.length - 1; i >= 0; i--) {
        const m = result.messages[i];
        if (m?.role === 'user' && m.content === actionForLlm) { result.messages[i] = { ...m, content: action }; break; }
      }
      for (const f of engineFacts) result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${f}` });
    }

    // ─────────── MARKER DISPATCH RUNS BEFORE ANY PERSIST (Phase 2.1) ───────────
    // Ordering is the whole point. Previously the narrative was written first
    // and markers dispatched afterwards, so a crash between the two left a
    // transcript saying "you hand over 50 gold and take the blade" with the
    // gold unspent and no blade — permanently, and silently, because each step
    // swallowed its own errors.
    //
    // Dispatching first means a failure loses the turn instead of recording a
    // narrative whose mechanical consequences never happened. The single
    // `dm_sessions.messages` write now happens once, further down, after the
    // handler results have been folded into result.messages — replacing what
    // used to be five separate writes of the same column.
    //
    // Phase 3 SC-6.1 — dispatches to handlers registered against marker
    // schemas. SC-6.4 captures the result so downstream code can read
    // handlerResults to assemble response-payload arrays (survivalEvents, etc.)
    // preserving the existing client contract. Wrapped in try/catch so a
    // pipeline bug never blocks the existing flow.
    let pipelineResult = { handlerResults: [], failures: [] };
    let barred = []; // enemies the DM had act on the player's turn
    try {
      // gameDay isn't passed in context — handlers that need it can SELECT
      // characters.game_day via characterId (matches the SC-4 piety pattern).
      // SC-6.4b adds `narrative` so MERCHANT_SHOP handler can self-orchestrate
      // the coupled ADD_ITEM markers (parked from independent dispatch).
      // Combat-loop fix: the engine owns TURN_ADVANCE, and a damaging
      // HP_CHANGE beside an ENEMY_ATTACK would count the blow twice.
      // Player-rolls-out-of-combat: a message that only reports a rest's
      // Hit Dice is no in-fiction action, and the rest already moved the
      // clock — a TIME_ADVANCE or REST the DM writes in reply would count
      // the rest's hour twice (live probe, 2026-11-23), so neither dispatches.
      // After a death the engine has settled what this scene tells: nothing in it acts. The world may still be added to.
      let dispatchText = afterDeath ? worldMarkersIn(result.narrative) : combatDispatchText(result.narrative || '', { combatActive: true, dealt: !!attackOutcome || !!effectOutcome }).text;
      // The player's own choice already ended this fight: the DM's markers do not end it, or start one, again.
      if (fightEnding) dispatchText = dispatchText.replace(/\[(?:COMBAT_START|COMBAT_END|COMBAT_ESCAPE|COMBAT_SETTLE|ENEMY_FLEE|ENEMY_SURRENDER|ENEMY_ATTACK)\b[^\]]*\]/gi, '');
      // A Search settled on this message's die is not opened a second time.
      if (searchOutcome) dispatchText = dispatchText.replace(/\[SEARCH\b[^\]]*\]/gi, '');
      if (hideOutcome) {
        const { stripSettledHide } = await import('../services/combatMarkerService.js');
        dispatchText = await stripSettledHide(dispatchText, session.character_id, hideOutcome);
      }
      // On the player's turn the DM acts for nobody else; each of them has a turn of their own.
      if (await isPlayersTurn(sidN) || /\[COMBAT_START\b/.test(dispatchText)) {
        const who = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]);
        const own = stripOthersActions(dispatchText, (n) => isPlayerRef(n, who?.name) || isPlayerRef(n, who?.nickname));
        if (own.dropped.length) console.warn(`[combat] session ${sessionId}: not the player's to do, taken out before the engine saw it: ${own.dropped.join(' ').slice(0, 300)}`);
        dispatchText = oneCast(own.text);
        barred = actorsIn(own.dropped);
      }
      // A7: a rest that a fight broke into did not happen.
      if (/\[COMBAT_START\b/.test(dispatchText)) dispatchText = dispatchText.replace(/\[(?:REST|TIME_ADVANCE)\b[^\]]*\]/gi, '');
      if (oocRoll?.kind === 'hit_dice') dispatchText = dispatchText.replace(/\[(?:TIME_ADVANCE|REST)\b[^\]]*\]/gi, '');
      pipelineResult = await processResponseMarkers(dispatchText, {
        characterId: session.character_id,
        sessionId: parseInt(sessionId),
        narrative: result.narrative || '',
        // The player's own words this turn: the Perception-bank guard
        // tells a declared search (rolls openly) from a hidden-layer ask.
        playerAction: action,
        atNeed: !!afterDeath
      });
    } catch (err) {
      console.error('[markerPipeline] dispatch failed (non-fatal):', err.message);
    }

    // companions-systems-review: what the words that stand have taught the player, and an asking the DM left hanging.
    try {
      if (!afterDeath) {
        const unanswered = await askUnanswered({ characterId: session.character_id, sessionId: sidN, handlerResults: pipelineResult.handlerResults, action });
        if (unanswered) pipelineResult.handlerResults.push(unanswered);
        const { confided } = await readForGoals(session.character_id, result.narrative || '');
        if (confided.length) await noteConfided(session.character_id, confided);
        await noteLevelTold(session.character_id, sidN, result.narrative, action);
        await adviceUnmarked({ characterId: session.character_id, sessionId: sidN, action, handlerResults: pipelineResult.handlerResults, voices: scene?.voices });
      }
    } catch (err) { console.error('[company] the company\'s record was not kept up (non-fatal):', err.message); }

    // Combat-loop fix P1: on the player's turn, an attack the DM narrated
    // without an ATTACK marker opens one, so the engine asks for the d20
    // instead of the fight going narrative.
    try {
      // The DM's own slip (a name the fight has not got) is not the player's: their words open it.
      const misnamed = (hr) => hr?.schemaKey === 'ATTACK' && hr.result?.success === false && /no active enemy named|matches/i.test(hr.result.reason || '');
      if ((pipelineResult.handlerResults || []).some(misnamed)) pipelineResult.handlerResults = pipelineResult.handlerResults.filter((hr) => !misnamed(hr));
      const anyAttack = (pipelineResult.handlerResults || []).some((hr) => ['ATTACK', 'COMBAT_START', 'SPELL_CAST', 'IMPROVISE', 'UNARMED_STRIKE'].includes(hr?.schemaKey));
      // A waiting Hide does not stop it: the attack is opened and held for it.
      const { waitingHide } = await import('../services/combatMarkerService.js');
      if (!anyAttack && !intentOutcome && !preRollConsumed && !attackOutcome && !healRes && !fallbackAttack && ATTACK_INTENT_RE.test(action)
          && ((await pendingPlayerRolls(sidN)).length === 0 || await waitingHide(sidN)) && await isPlayersTurn(sidN)) {
        fallbackAttack = await synthesizePlayerAttack(sidN, session.character_id, action);
        if (fallbackAttack) {
          pipelineResult.handlerResults.push(...fallbackAttack.handlerResults);
          result.messages.push({
            role: 'user',
            content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The player's attack on ${fallbackAttack.target} was opened by the engine (${fallbackAttack.marker}); ${fallbackAttack.handlerResults.some((h) => h.result?.heldForHide) ? 'it waits for their Stealth roll' : 'the player now rolls the d20'}. Next time emit the ATTACK marker yourself, and never narrate a player's attack as a hit or miss before the engine's result.`,
          });
        }
      }
    } catch (err) {
      console.warn('[combatLoop] fallback attack failed (non-fatal):', err.message);
    }
    // mechanical-reactions (live probe 2026-11-25, same shape as P1 above):
    // the player declared a self-contained reaction spell ("I cast Shield")
    // and the DM narrated it with no SPELL_CAST marker. The player's own
    // declaration opens it, so the engine runs it (slot, reaction, +5 AC /
    // damage answer) or refuses it by name — never prose alone. Counterspell
    // is not opened here: it only works against a cast in the same batch.
    let openedReactions = [];
    try {
      // An answer to a reaction offer was already resolved by the engine.
      const declared = reactionResolved ? { ok: true, violations: [] } : verifyDeclaredReactionCast(action, result.narrative || '');
      const OPENABLE = ['Shield', 'Absorb Elements', 'Hellish Rebuke', 'Backlash'];
      for (const v of declared.violations.filter((x) => OPENABLE.includes(x.spell))) {
        const { marker, handlerResults, result: res } = await synthesizePlayerReaction(sidN, session.character_id, action, v.spell);
        pipelineResult.handlerResults.push(...handlerResults);
        openedReactions.push({ spell: v.spell, result: res || null });
        result.messages.push({
          role: 'user',
          content: res?.success
            ? `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The player's ${v.spell} was opened by the engine (${marker}) and resolved. Next time emit the SPELL_CAST marker yourself — a reaction is a mechanic, never narration.`
            : `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The player's ${v.spell} did NOT take effect: ${res?.reason || 'the engine refused it'}. Do not narrate it as working.`,
        });
      }
    } catch (err) {
      console.warn('[reactions] declared reaction open failed (non-fatal):', err.message);
    }

    // A4: what stays on the page is what is so. A move the engine refused takes its story
    // with it, and the player is told why (Q7); any sentence the record contradicts goes.
    let refusedMove = null;
    try {
      const seqNow = await getCurrentEncounterSeq(sessionId);
      const stateNow = seqNow && engineSpeaks == null && !afterDeath ? await getTurnState(sidN, seqNow) : null;
      if (stateNow) {
        const who = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]);
        const mine = (n) => isPlayerRef(n, who?.name) || isPlayerRef(n, who?.nickname);
        const cfgNow = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
        if (isPlayerEntry(stateNow.currentTurn) && nothingSettled && !intentOutcome && !cfgNow.pendingAttack) refusedMove = allRefused(pipelineResult.handlerResults, mine);
        if (refusedMove) {
          console.warn(`[combat] session ${sessionId}: the player's ${refusedMove.key} was refused (${refusedMove.reason}); its story was taken back`);
          result.narrative = refusedMove.say;
        } else {
          const judged = attackOutcome && !attackOutcome.awaitingDamage && attackOutcome.type === 'party_attack' ? { hit: !!attackOutcome.hit, killed: !!attackOutcome.killed, target: attackOutcome.target } : null;
          const checked = trueStory(result.narrative || '', {
            combatants: await combatants(sidN, seqNow), judged, barred,
            turn: isPlayerEntry(stateNow.currentTurn) || cfgNow.pendingInitiative ? 'player' : stateNow.currentTurn?.name,
            unrolled: !judged && !!(cfgNow.pendingAttack || cfgNow.pendingInitiative),
            diedNow: attackOutcome?.killed ? [attackOutcome.target] : [],
            absent: (pipelineResult.handlerResults || []).flatMap((hr) => hr?.result?.refusedJoin || []),
          });
          if (checked.cut.length) {
            console.warn(`[combat] session ${sessionId}: untrue, not shown: ${checked.cut.map((c) => `"${c.sentence.slice(0, 90)}" (${c.why})`).join('; ')}`);
            result.narrative = checked.text;
          }
        }
        const lastSaid = result.messages.map((m) => m.role).lastIndexOf('assistant');
        if (lastSaid >= 0 && result.narrative !== result.messages[lastSaid].content) result.messages[lastSaid] = { ...result.messages[lastSaid], content: result.narrative || 'The moment hangs.' };
      }
    } catch (err) { console.error('[combat] the story was not checked against the record (non-fatal):', err.message); }

    // Phase 3.1 — death saves. If the turn left the player at 0 HP, roll one
    // save now. The prompt instructs the DM to narrate the fall and stop; the
    // system owns the die, so the AI cannot decide whether the player lives.
    // Runs after dispatch so an HP_CHANGE from this very turn is reflected.
    let deathSave = deathSaveRes;
    try {
      const hpState = await getHpState(session.character_id);
      // S2: a hit taken while already at 0 HP adds failed death saves (two on a
      // crit) inside the HP service. When that killed the player this turn, say
      // so the same way a fatal rolled save does — the dice are not rolled again.
      const fatalHit = (pipelineResult.handlerResults || []).some((hr) => hr?.ok && hr.result
        && ((hr.result.characterId === session.character_id && hr.result.died === true)
          || (hr.result.targetType === 'player' && hr.result.hpResult?.died === true)));
      if (hpState && hpState.is_dead && fatalHit) {
        result.messages.push({
          role: 'user',
          content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The player took damage while at 0 HP. Failures ${hpState.death_save_failures || 3}/3. THE PLAYER CHARACTER HAS DIED.`
        });
      }
      // Combat-loop fix P4: the save itself is the player's d20 — asked for
      // after the NPC turns below (setPendingDeathSave) and settled at the
      // top of the next message. The engine no longer rolls it.
    } catch (err) {
      console.error('[hp] death save failed (non-fatal):', err.message);
    }

    // Append this turn's user + assistant pair to the full transcript.
    // Best-effort — never breaks the session for a persistence issue.
    try {
      await appendToTranscript(parseInt(sessionId), [
        { role: 'user', content: action },
        { role: 'assistant', content: result.narrative || '' }
      ]);
    } catch (err) {
      console.error('[dm-session] transcript append failed (non-fatal):', err.message);
    }

    // Validate every marker the AI emitted against its schema. Failures
    // (missing required fields, invalid enums, out-of-range numbers) and
    // rule violations are stashed on session_config as correction entries so
    // the NEXT turns' system prompts can ask the AI to re-emit. See
    // services/markerCorrectionRetry.js — entries retry for a few turns
    // (P1-G) instead of being consumed unconditionally, and clear once fixed
    // or exhausted. Both reads/writes are best-effort.
    let validationSummary = null;  // captured for playtest logging below
    try {
      const validateResult = validateDmMarkers(result.narrative || '');
      const { failures, validByKey } = validateResult;
      const { violations: ruleViolations } = verifyDmResponse(result.narrative || '');
      // mechanical-reactions: a reaction spell the player declared but the
      // DM narrated with no marker never ran — say so, and correct the DM.
      const declaredReaction = reactionResolved ? { ok: true, violations: [] } : verifyDeclaredReactionCast(action, result.narrative || '');
      if (!declaredReaction.ok) {
        ruleViolations.push(...declaredReaction.violations);
        for (const v of declaredReaction.violations) {
          const opened = openedReactions.find((o) => o.spell === v.spell);
          if (opened?.result?.success) {
            engineLines.push(v.spell === 'Shield'
              ? '⚙ Shield: +5 AC until the start of your next turn (spell slot and reaction spent).'
              : `⚙ ${v.spell} resolved by the engine (spell slot and reaction spent).`);
          } else if (opened) {
            engineLines.push(`⚙ ${v.spell} did not take effect: ${opened.result?.reason || 'the engine refused it'}. No slot or reaction was spent.`);
          } else {
            engineLines.push(`⚙ ${v.spell} never took hold: nothing is spent, and it gives you nothing. Say it again if you still want it.`);
          }
        }
      }
      const cfg = safeParse(session.session_config, {});
      const nextCfg = { ...cfg };
      const hadPriorCorrection = !!cfg.pendingMarkerCorrections;
      if (failures.length > 0) {
        console.warn(`[marker-schema] ${failures.length} malformed marker(s) on session ${sessionId}:`, failures.map(f => `${f.schemaKey}(${f.errors.map(e => e.field).join(',')})`).join(', '));
      }
      if (ruleViolations.length > 0) {
        console.warn(`[rule-verify] ${ruleViolations.length} rule violation(s) on session ${sessionId}:`, ruleViolations.map(v => v.rule).join(', '));
      }
      const { entries, exhaustedKeys } = nextCorrectionEntries(
        cfg.pendingMarkerCorrections, failures, ruleViolations,
        { exhaustedKeys: cfg.correctionExhaustedKeys }
      );
      delete nextCfg.pendingMarkerCorrections;
      delete nextCfg.correctionExhaustedKeys;
      if (entries.length > 0) {
        nextCfg.pendingMarkerCorrections = entries;
      }
      if (exhaustedKeys.length > 0) {
        nextCfg.correctionExhaustedKeys = exhaustedKeys;
      }
      // Only write if something actually changed (deep compare — entries are
      // objects now, so reference equality is useless).
      const beforeJson = JSON.stringify({ p: cfg.pendingMarkerCorrections ?? null, e: cfg.correctionExhaustedKeys ?? null });
      const afterJson = JSON.stringify({ p: nextCfg.pendingMarkerCorrections ?? null, e: nextCfg.correctionExhaustedKeys ?? null });
      if (beforeJson !== afterJson) {
        // nextCfg was built from the turn-start snapshot; every key a
        // handler wrote during this turn's dispatch (pendingAttack,
        // pendingInitiative, recentAttacks, pendingRoll, …) must survive.
        // Combat-loop fix: merge the correction keys onto the LIVE row
        // instead of preserving a hand-kept list of keys (the list missed
        // the pending attack and initiative).
        let liveCfg = null;
        try {
          const freshCfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
          liveCfg = { ...freshCfg };
          delete liveCfg.pendingMarkerCorrections;
          delete liveCfg.correctionExhaustedKeys;
          if (entries.length > 0) liveCfg.pendingMarkerCorrections = entries;
          if (exhaustedKeys.length > 0) liveCfg.correctionExhaustedKeys = exhaustedKeys;
          if (freshCfg.pendingRoll) nextCfg.pendingRoll = freshCfg.pendingRoll;
          // Perception pre-roll: the bank key and any USE outcome the
          // handler stashed must survive this rebuild too — nextCfg was
          // built from the turn-start snapshot and would otherwise erase
          // a dungeon banked (or a use resolved) during this turn.
          if (freshCfg.activePerceptionDungeon) nextCfg.activePerceptionDungeon = freshCfg.activePerceptionDungeon;
          if (freshCfg.recentRolls) nextCfg.recentRolls = freshCfg.recentRolls;
          // F5 surfacing: the spell-cast hook outcomes stashed during
          // this turn's dispatch (recentSpellEffects, the Life pending
          // effect, and the Wild Magic offer record) must survive the
          // same rebuild — otherwise a correction-change turn silently
          // wipes the DM's next-turn spell facts before they are read.
          if (freshCfg.recentSpellEffects) nextCfg.recentSpellEffects = freshCfg.recentSpellEffects;
          if (freshCfg.pendingSpellEffect) nextCfg.pendingSpellEffect = freshCfg.pendingSpellEffect;
          if (freshCfg.pendingWildMagicOffer) nextCfg.pendingWildMagicOffer = freshCfg.pendingWildMagicOffer;
        } catch { /* best-effort — a lost pending roll can be re-asked */ }
        await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(liveCfg || nextCfg), sessionId]);
      }
      // Capture summary for playtest logger
      const validMarkerCount = Object.values(validByKey).reduce((sum, arr) => sum + arr.length, 0);
      validationSummary = {
        markersValid: validMarkerCount,
        markersMalformed: failures.length,
        ruleViolations: ruleViolations.length,
        correctionConsumed: hadPriorCorrection,
        correctionQueued: entries.length > 0
      };
    } catch (err) {
      console.error('[marker-schema] validation pass failed (non-fatal):', err.message);
    }

    // (Marker dispatch moved above, ahead of every persist — see Phase 2.1.)

    // Phase 4a SC-4a.1 — annotate the ai_call_log row created above with
    // marker-dispatch + correction-loop outcomes. Best-effort; row id is
    // null when this turn ran via Ollama or logger persistence failed.
    if (__aiLogId != null) {
      // Group successful marker results by schemaKey for the markers_detected
      // count map. Failures get the structured failures array verbatim.
      const detected = {};
      for (const r of (pipelineResult.handlerResults || [])) {
        if (r?.schemaKey) detected[r.schemaKey] = (detected[r.schemaKey] || 0) + 1;
      }
      try {
        await annotateAiCallLog(__aiLogId, {
          markers_detected: detected,
          marker_failures: pipelineResult.failures || [],
          triggered_correction_loop: (pipelineResult.failures || []).length > 0
        });
      } catch { /* best-effort */ }
    }

    // Per-turn playtest log line — surfaces context-drift signals live in the terminal.
    // Turn number comes from the append-only transcript (authoritative,
    // unaffected by rolling-summary compaction).
    try {
      let turnNumber;
      try {
        turnNumber = await getTurnCount(parseInt(sessionId));
      } catch {
        turnNumber = Math.ceil(result.messages.length / 2);
      }
      // Phase 4a SC-4a.1 — backfill turn_number on the log row now that
      // we know it. Best-effort.
      if (__aiLogId != null) {
        try {
          await dbRun('UPDATE ai_call_log SET turn_number = ? WHERE id = ?', [turnNumber, __aiLogId]);
        } catch { /* best-effort */ }
      }
      const promptChars = augmentedMessages[0]?.content?.length || 0;
      // Best-effort character-name lookup for human-readable framing.
      let characterName = null;
      if (session.character_id) {
        try {
          const ch = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]);
          characterName = ch?.nickname || ch?.name || null;
        } catch {/* swallow */}
      }
      playtestLogTurn({
        sessionId: parseInt(sessionId),
        turnNumber,
        sessionType: 'dm',
        characterName,
        promptChars,
        markersValid: validationSummary?.markersValid,
        markersMalformed: validationSummary?.markersMalformed,
        ruleViolations: validationSummary?.ruleViolations,
        correctionConsumed: validationSummary?.correctionConsumed,
        correctionQueued: validationSummary?.correctionQueued
      });
    } catch (logErr) {
      // Logging never breaks the session.
    }

    // Check for downtime activity in the player action
    const downtimeDetected = detectDowntime(action);

    // SC-6.4b: MERCHANT_SHOP detection + console log moved into the
    // handler in merchantService.js (orchestrates ADD_ITEM coupling
    // internally). Inline block deleted; the handlerResults extraction
    // below pushes the inventoryContext to result.messages.

    // Strip every DM marker from the displayed narrative (marker-strip fix,
    // 2026-11-23). One pattern generated from MARKER_SCHEMAS replaces the
    // hand-kept list of 28 strip lines that used to live here and had
    // drifted: 99 of 126 markers reached the player as raw text. The engine
    // has already read the markers above (processResponseMarkers); this is
    // display only — the stored history keeps them.
    let cleanNarrative = stripMarkers(result.narrative);
    // Combat-loop fix: the model sometimes echoes an engine fact header
    // ("[ATTACK RESULT: Hit]", "[INITIATIVE — …]") into its prose. The
    // engine's own "⚙"/"🎲" lines state those facts to the player, so the
    // echo is display noise — removed here, kept in stored history.
    cleanNarrative = cleanNarrative
      .replace(/\[(?:ATTACK RESULTS?|INITIATIVE|DEATH SAVE|CONCENTRATION|SECOND WIND|COMBAT TURN(?: STATE)?|SPELL EFFECT|ROLL RESULT)\b[^\]\n]*\]\s*/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (companionSaves.length) cleanNarrative += `\n\n${companionSaves.map(companionSaveSaid).join('\n')}`;

    // Structural #9: Fiction-marker reconciliation (strict both directions).
    // If narration claims damage without a marker, auto-apply it.
    // If a marker was applied but not narrated, append a system note.
    try {
      const reconcileSeq = await getCurrentEncounterSeq(sessionId).catch(() => null);
      const combatActive = !!(reconcileSeq && await getTurnState(sidN, reconcileSeq).catch(() => null));
      const reconciliation = await reconcileTurn(cleanNarrative, pipelineResult.handlerResults || [], { characterId: session.character_id, sessionId, combatActive });
      // The "applied but not narrated" notes are for the DM (next turn),
      // never the player's text; the engine's own "⚙" lines state combat
      // results to the player.
      for (const item of reconciliation.missingFiction) {
        result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${item.message.replace(/^\[SYSTEM:\s*|\]$/g, '')}` });
      }
      if (reconciliation.autoApplied.length > 0 || reconciliation.missingFiction.length > 0) {
        console.log(`[reconciliation] autoApplied=${reconciliation.autoApplied.length} missingFiction=${reconciliation.missingFiction.length}`);
      }
    } catch (e) {
      console.error('[reconciliation] failed:', e.message);
    }

    // SC-6.4b — merchant cluster handlers run inside the marker pipeline
    // (merchantService.js: MERCHANT_SHOP, MERCHANT_REFER; merchantOrderService.js:
    // MERCHANT_COMMISSION). Side effects done in handlers; AI-context
    // message construction stays at the route call site so the
    // result.messages reference (closed over here) gets the push, then
    // the whole array persists once at the end of the merchant block.
    //
    // ADD_ITEM is parked from independent dispatch (schema-only). The
    // MERCHANT_SHOP handler self-orchestrates ADD_ITEM markers from the
    // same narrative because they coordinate (legacy behavior preserved).
    let merchantShop = null;
    for (const hr of pipelineResult.handlerResults) {
      if (!hr.ok || !hr.result) continue;
      if (hr.schemaKey === 'MERCHANT_SHOP' && hr.result.refused) {
        result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${hr.result.note}` });
        if (hr.result.line) cleanNarrative += `\n\n⚙ ${hr.result.line}`;
      } else if (hr.schemaKey === 'MERCHANT_SHOP') {
        result.messages.push({ role: 'user', content: hr.result.inventoryContext });
        // Reshape handler result → client-facing payload (DMSession.jsx
        // checks data.merchantShop?.detected to drive the shop UI).
        merchantShop = {
          detected: true,
          merchantName: hr.result.merchantName,
          merchantType: hr.result.merchantType,
          location: hr.result.location
        };
      } else if (hr.schemaKey === 'MERCHANT_COMMISSION') {
        result.messages.push({ role: 'user', content: hr.result.systemNote });
        if (hr.result.line) cleanNarrative += `\n\n⚙ ${hr.result.line}`;
      }
    }

    // SC-6.4d — BASE_DEFENSE_RESULT handler in baseThreatService.js
    // owns the threat-status flip; route consolidates handlerResults
    // and pushes systemNote(s) to result.messages.
    const defenseHandlerResults = pipelineResult.handlerResults
      .filter(hr => hr.ok && hr.schemaKey === 'BASE_DEFENSE_RESULT' && hr.result);
    if (defenseHandlerResults.length > 0) {
      for (const hr of defenseHandlerResults) {
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      }
    }

    // SC-6.4b — LOOT_DROP handler in lootDropService.js owns the
    // per-drop inventory mutation. Route consolidates handlerResults
    // across all LOOT_DROP entries into ONE combined SYSTEM note (the
    // legacy "items have been added: A, B, C" shape) and persists once.
    const lootDropResults = pipelineResult.handlerResults
      .filter(hr => hr.ok && hr.schemaKey === 'LOOT_DROP' && hr.result && hr.result.success !== false)
      .map(hr => hr.result);
    if (lootDropResults.length > 0) {
      const itemNames = lootDropResults.map(d => d.item).join(', ');
      result.messages.push({
        role: 'user',
        content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: The following items have been added to the player's inventory: ${itemNames}. The player's character sheet now reflects these items.`
      });
    }

    // SC-6.4d — COMBAT_START + COMBAT_END handlers in combatMarkerService.js
    // own the initiative roll + system-note text. Route extracts the
    // combatStart payload + pushes the systemNote to result.messages.
    let combatStart = null;
    let combatEnd = false;
    for (const hr of pipelineResult.handlerResults) {
      if (!hr.ok || !hr.result) continue;
      if (hr.schemaKey === 'COMBAT_START') {
        combatStart = hr.result.combatStart;
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      } else if (hr.schemaKey === 'COMBAT_END') {
        // Refused while enemies stand (combat resolution); its note and
        // ⚙ line ride combatResultLines below.
        if (!hr.result.refused) combatEnd = true;
      } else if ((hr.schemaKey === 'COMBAT_SETTLE' || hr.schemaKey === 'COMBAT_ESCAPE') && hr.result.success) {
        combatEnd = true;
      } else if (hr.schemaKey === 'TURN_ADVANCE' && hr.result.systemNote) {
        // Item 3, Tier 1: the advance note was previously dropped here
        // (only COMBAT_START/SET_COVER notes were pushed), so the DM
        // never learned whose turn it now is.
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      }
    }

    // Defeat outcomes: a fight the player's own choice already ended.
    if (fightEnding) combatEnd = true;
    for (const hr of pipelineResult.handlerResults) {
      if (hr.ok && hr.schemaKey === 'COMBAT_ESCAPE' && hr.result?.ending) fightEnding = { ending: hr.result.ending, detail: null };
    }
    // What the engine checks after the player's action: the place's morale, an
    // alarm running out, a save from death, a defeat, a stalemate.
    const runFightChecks = async () => {
      if (combatEnd) return;
      const check = await checkRunningFight(sidN, session.character_id);
      engineLines.push(...check.lines);
      for (const f of check.facts) result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${f}` });
      if (check.ending) { fightEnding = { ending: check.ending, detail: check.detail }; combatEnd = true; }
    };
    try { await runFightChecks(); } catch (err) { console.error('[defeat] fight check failed (non-fatal):', err.message); }

    // Item 3, Tier 1: COMBAT_END clears the turn-state row, so the
    // per-message turn block stops firing after combat and a later
    // combat starts from a clean ledger (initializeTurnOrder also
    // resets it, but the row must not linger as stale state).
    if (combatEnd) {
      try {
        const endSeq = await getCurrentEncounterSeq(sessionId);
        if (endSeq) await dbRun('DELETE FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, endSeq]);
      } catch { /* stale turn state is harmless; next combat re-inits */ }
    }

    // ─────────── COMBAT LOOP (combat-loop fix P1/P2, 2026-11-23) ───────────
    // 1. This reply's combat results in plain words (P2): the player sees a
    //    "⚙" line, the DM gets the same fact as a system note.
    // 2. The player's turn ends when nothing waits on their dice; then the
    //    ENGINE runs every NPC turn — one DM call per NPC, the DM choosing
    //    the action (Zach: "The DM should control each and every NPC") —
    //    until it is the player's turn again.
    // 3. Whatever the player must roll next is asked for in plain words.
    // In a fight the player hears one voice, the DM's: the engine's own mark comes off (Q21).
    const atTable = (line) => (fightOn || combatStart ? spoken(line) : line);
    let turnOpen = false;
    let npcTurnLog = [];
    let turnStateOut = null;
    let deadPlayer = null;
    let goesOn = false; // dead, but the story is not finished with them
    const rollPrompts = [];
    try {
      if (attackOutcome) {
        const m = partyAttackMath(attackOutcome);
        if (m) rollMath.push(m);
        const told = engineSpeaks == null ? partyAttackSaid(attackOutcome, { isPlayer: true }) : null;
        if (told) engineLines.push(told);
      }
      const pcRow = await dbGet('SELECT name, nickname FROM characters WHERE id = ?', [session.character_id]).catch(() => null);
      const pcName = pcRow?.nickname || pcRow?.name || 'Player';
      const mainLines = combatResultLines(pipelineResult.handlerResults, pcName, pcRow?.name);
      if (!refusedMove) engineLines.push(...mainLines.lines);
      rollMath.push(...mainLines.math);
      for (const n of mainLines.notes) result.messages.push({ role: 'user', content: n });
      cleanNarrative = engineSpeaks === '' ? '' : cleanNarrative;
      const announceIn = async (text) => unsaid([...toTell.splice(0), ...await takeAnnouncements(sidN, await getCurrentEncounterSeq(sessionId))], text);
      engineLines.push(...await announceIn(`${cleanNarrative}\n${engineLines.join('\n')}`));
      // The story waited on it and it worked, at a cost (Zach, 2026-12-28): one the DM wrote down, or an hour.
      if ((owesPrice || costly(rollOutcome)) && engineSpeaks == null && !fightOn && !pricePaid(pipelineResult.handlerResults)) {
        const { advanceHours } = await import('../services/scheduleService.js');
        await advanceHours(HOURS_LOST, { campaignId: playCampaignId, characterId: session.character_id, reason: 'a costly success' });
        engineLines.push('⚙ It takes you an hour longer than it should have.');
        result.messages.push({ role: 'user', content: '[SYSTEM NOTE - DO NOT RESPOND TO THIS]: What they just managed took an hour longer than it should have. The clock has moved on by it.' });
      }
      const firstTelling = cleanNarrative;
      if (engineLines.length) cleanNarrative += `\n\n${engineLines.map(atTable).join('\n')}`;

      // loot-systems-review: what was found, or what came of a sale or a scroll, came about after the DM
      // stopped speaking. The DM tells it, over the engine's facts; failing that the engine's plain words do.
      const tells = [...tellsOf(pipelineResult.handlerResults, firstTelling), ...(fightOn && engineSpeaks == null ? refusedInFight(pipelineResult.handlerResults) : [])];
      // And what the reply said that the engine settled otherwise is told again in its place, before anybody reads it.
      const wrong = fightOn || engineSpeaks != null ? [] : notSo(pipelineResult.handlerResults, firstTelling);
      if (tells.length || wrong.length) {
        let told = null;
        try {
          const history = result.messages.filter((m) => m.role !== 'system');
          // The rules of this moment only, as the first call had them.
          const shaped = shapePrompt(await refreshVitals(cleanPrompt || result.messages.find((m) => m.role === 'system')?.content || '', session.character_id, { sessionId: sidN, voices: scene?.voices }), situation);
          const prompt = leanPrompt ? applyLeanTransforms(shaped) : shaped;
          const directive = wrong.length ? againDirective(wrong, tells, wonOver) : tellDirective(tells);
          const w = await wrapLlmCallWithId(
            {
              character_id: session.character_id, campaign_id: session.campaign_id, session_id: sidN,
              prompt_builder: 'tellFindsService', call_purpose: 'loot_told', system_prompt: prompt, user_message: directive,
              conversation_history: history, metadata: { lean_prompt: !!leanPrompt },
            },
            (chatOptions) => llm.continueSession(prompt, history, directive, 'dm', { ...chatOptions, sessionId, purpose: 'loot_told', ...(voiceFor('dm') === 'kimi' ? { effort: 'low' } : {}) })
          );
          told = wrong.length ? settleAgain(w.result?.response, wrong, tells, stripMarkers) : settleTell(w.result?.response, tells, stripMarkers);
        } catch (err) { console.warn('[loot] the find was not told by the DM; the engine says it:', err.message); }
        if (told) told = await withoutGuesses(told, { characterId: session.character_id, given: [...wrong, ...tells].map((t) => t.what).join('\n') }).catch(() => null);
        const again = wrong.length && !!told;
        if (!told) told = plainTell([...wrong, ...tells]);
        cleanNarrative = again ? `${told}${cleanNarrative.slice(firstTelling.length)}`.trim() : `${cleanNarrative}\n\n${told}`.trim();
        const lastSaid = [...result.messages].reverse().find((m) => m.role === 'assistant');
        if (lastSaid) lastSaid.content = again ? told : `${lastSaid.content || ''}\n\n${told}`;
        (again ? replaceLastReply(sidN, told) : appendToTranscript(sidN, [{ role: 'assistant', content: told }])).catch(() => {});
      }

      const loopSeq = combatEnd ? null : await getCurrentEncounterSeq(sessionId);
      const npcBaseRaw = cleanPrompt || result.messages.find((m) => m.role === 'system')?.content || '';
      // prompt-diet: a turn in a fight gets the fight's rules; what follows a death gets both kinds.
      const npcPrompt = (peaceRules) => {
        const p = shapePrompt(npcBaseRaw, { fightRules: true, peaceRules, classes: situation.classes });
        return leanPrompt ? applyLeanTransforms(p) : p;
      };
      const npcBase = npcPrompt(false);
      const npcHistory = result.messages.filter((m) => m.role !== 'system');
      // One DM call for one NPC: the DM chooses what they do.
      const askNpc = async (directive, fullPrompt, combatant) => {
        // A dead player, and a companion who could cast Revivify: the DM is told, and chooses.
        let reviver = null;
        if (combatant?.type === 'companion' && await deadCharacter(session.character_id)) {
          await noteDeath(sidN, session.character_id);
          reviver = (await possibleRevivers(sidN, session.character_id)).find((c) => c.name === combatant.name) || null;
          if (reviver && !combatant.afterDeath) directive = directive.replace(/\]$/, () => `${reviverCue(reviver, pcName)}]`);
        }
        // Each acts on what they know: a person of the chapter or a companion on theirs, anybody else on what is public.
        let sysPrompt = fullPrompt;
        let history = npcHistory;
        let voices = null;
        if (rowCampaign) {
          const around = await presence(playCampaignId);
          const name = String(combatant?.name || '').toLowerCase();
          voices = [[...around.people, ...around.company].find((p) => p.name.toLowerCase() === name)?.npcId ?? 0];
          sysPrompt = await refreshChapterBlock(fullPrompt, playCampaignId, { voices });
          history = await heardBy(playCampaignId, npcHistory, voices);
        }
        // Blows have landed since the player's turn began: whoever acts now sees the hit points as they are.
        sysPrompt = await refreshVitals(sysPrompt, session.character_id, { sessionId: sidN, voices });
        // A boss fight thinks harder on every turn of it (voiceTurnService).
        let npcVoice = null;
        const npcEffort = voiceFor('dm') === 'kimi' ? await turnEffort({ action: '', sessionId: sidN, encounterSeq: loopSeq }) : null;
        const w = await wrapLlmCallWithId(
          {
            character_id: session.character_id, campaign_id: session.campaign_id, session_id: sidN,
            prompt_builder: 'combatLoopService', call_purpose: 'combat_npc_turn',
            system_prompt: sysPrompt, user_message: directive,
            conversation_history: history, metadata: { lean_prompt: !!leanPrompt },
          },
          (chatOptions) => llm.continueSession(sysPrompt, history, directive, 'dm', {
            ...chatOptions, sessionId, purpose: 'combat_npc_turn',
            ...(npcEffort ? { effort: npcEffort } : {}),
            onVoice: (v) => { npcVoice = v.voice; },
          })
        );
        let reply = w.result?.response || '';
        // kimi-integration: the same one marker-only repair as the player's turn.
        if (npcVoice === 'kimi' && reply) {
          try { reply = (await repairMarkers(reply, { sessionId: sidN })).text; }
          catch (err) { console.warn('[marker-repair] NPC turn failed (non-fatal):', err.message); }
        }
        if (reviver) reply = withRevivifyMarker(reply, reviver);
        reply = await withoutCompanySecrets(session.character_id, reply, action);
        reply = await withoutGuesses(reply, { characterId: session.character_id, given: `${history.map((m) => m.content).join('\n')}\n${directive}` }).catch(() => reply);
        // A fight's turns are kept once they are settled and true (`told`, below).
        if (combatant?.afterDeath) npcHistory.push({ role: 'user', content: directive }, { role: 'assistant', content: reply });
        return reply;
      };
      // mechanical-reactions: the loop waits while the player is being asked
      // about a reaction, and while an accepted reaction waits on their dice
      // (an opportunity attack's d20) on someone else's turn.
      const loopStateNow = loopSeq ? await getTurnState(sidN, loopSeq).catch(() => null) : null;
      await currentReactionDie(sidN); // drops an ask whose target is gone
      // reaction-player-dice: on someone else's turn, a held reaction roll
      // (reaction dice, Backlash's reduction, an opportunity or readied
      // attack's d20 and damage) holds the loop however many messages it takes.
      const waitingNow = await pendingPlayerRolls(sidN);
      const heldCfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      const heldAttack = heldCfg.pendingAttack || heldCfg.pendingDamage?.pending;
      const reactionHeld = waitingNow.includes('pendingReactionDice') || waitingNow.includes('pendingBacklashReduction')
        || !!(heldAttack && (heldAttack.reaction || heldAttack.readyFired))
        // A readied Hide's Stealth die, asked on someone else's turn.
        || !!(heldCfg.pendingHide?.readyFired && heldCfg.pendingRoll?.effectKey === heldCfg.pendingHide.key);
      const holdLoop = !!(await getReactionOffer(sidN))
        || (!!loopStateNow && !isPlayerEntry(loopStateNow.currentTurn)
          && ((!!reactionResolved && waitingNow.length > 0) || reactionHeld));
      if (loopSeq && loopStateNow && !holdLoop) {
        // Q6: the turn is the player's until they end it, they can do no more, or nothing is
        // left to spend. A choice that uses the turn (a failed run or hide) uses it.
        const waiting = waitingNow.length > 0;
        const ends = (turnEnds || !!heldCfg.endTurnAfter) && !refusedMove;
        const usedByChoice = !!intentOutcome && !intentHolds && !intentOutcome.started && !intentOutcome.keepsTurn;
        const playerTurnDone = isPlayerEntry(loopStateNow.currentTurn) && !waiting && !initiativeRes
          // A 20 wakes them at the start of their turn, and the turn is theirs (scene 2 live).
          && (ends || usedByChoice || (!!deathSaveRes && deathSaveRes.outcome !== 'revived') || await cannotAct(session.character_id) || await everythingSpent(sidN, loopSeq, session.character_id));
        await rememberEnd(sidN, ends && waiting && isPlayerEntry(loopStateNow.currentTurn));
        const loop = await runNpcTurns({
          sessionId: sidN, encounterSeq: loopSeq, playerTurnDone,
          playerName: pcName,
          baseSystemPrompt: npcBase,
          alreadyActed: [...(pipelineResult.handlerResults || [])
            .filter((hr) => hr?.ok && hr.schemaKey === 'ENEMY_ATTACK' && hr.result?.type === 'enemy_attack' && hr.result.success !== false && hr.result.attackRoll != null)
            .map((hr) => hr.result.enemyName),
            // A turn that paused for a reaction already ran: skip it on resume.
            ...(await takeResumeActed(sidN))],
          shouldPause: async () => !!(await getReactionOffer(sidN)),
          callDm: askNpc,
          // mechanical-reactions: a player reaction the DM wrote in an NPC's
          // reply never runs unasked — it becomes the question to the player.
          // Settled: the DM's words are held against the record before anybody reads them, and
          // whoever acts next hears what happened, not what was tried.
          told: async (t) => {
            const blows = t.handlerResults.filter((hr) => ['ENEMY_ATTACK', 'ATTACK'].includes(hr?.schemaKey) && hr.result && hr.result.success !== false && hr.result.hit != null).map((hr) => !!hr.result.hit);
            const hit = blows.length && blows.every((b) => b === blows[0]) ? blows[0] : null;
            const all = await combatants(sidN, loopSeq);
            const checked = trueStory(t.raw || '', {
              combatants: all, turn: t.combatant.name, result: blows.length && hit === null ? null : { hit },
              diedNow: t.handlerResults.map((hr) => (hr?.result?.killed ? hr.result.target : null)).filter(Boolean),
            });
            if (checked.cut.length) console.warn(`[combat] session ${sessionId}, ${t.combatant.name}: untrue, not shown: ${checked.cut.map((c) => `"${c.sentence.slice(0, 90)}" (${c.why})`).join('; ')}`);
            t.raw = checked.text;
            // Someone is casting and the player may answer: what it is stays unsaid until they place it.
            if (t.handlerResults.some((hr) => hr?.schemaKey === 'ENEMY_CAST' && hr.result?.held)) t.raw = `${t.combatant.name} begins to cast.`;
            t.told = combatResultLines(t.handlerResults, pcName, pcRow?.name);
            const said = stripMarkers(t.raw).trim() || t.plain || '';
            t.said = [said, ...t.told.lines.map(atTable)].filter(Boolean).join('\n');
            t.said = [t.said, ...await announceIn(t.said)].filter(Boolean).join('\n');
            // The next one is told what happened on this turn, never again whose turn it was (A2).
            npcHistory.push({ role: 'user', content: `[${t.combatant.name} acted.]` }, { role: 'assistant', content: t.raw || t.plain || t.said || 'Nothing comes of it.' }, ...t.told.notes.map((content) => ({ role: 'user', content })));
          },
          dispatch: async (reply, combatant) => {
            const own = ownActionsOnly(oneCast(reply), combatant);
            if (own.dropped.length) console.warn(`[combat] session ${sessionId}, ${combatant.name}: not theirs to do, taken out: ${own.dropped.join(' ').slice(0, 300)}`);
            const raw = own.text;
            const ex = await extractPlayerReactions(sidN, loopSeq, session.character_id, combatDispatchText(raw, { combatActive: true }).text);
            const pr = await dispatchEngineMarkers(sidN, session.character_id, ex.text, raw);
            for (const note of ex.notes) pr.handlerResults.push({ schemaKey: 'REACTION_NOTE', ok: true, result: { note } });
            // Stamped in the round it happened: Revivify has ten of them.
            if (await deadCharacter(session.character_id)) await noteDeath(sidN, session.character_id);
            return pr;
          },
        });
        const lastAssistant = [...result.messages].reverse().find((m) => m.role === 'assistant');
        for (const t of loop.turns) {
          const r = t.told || combatResultLines(t.handlerResults, pcName, pcRow?.name);
          const block = t.said ?? [stripMarkers(t.raw).trim(), ...r.lines].filter(Boolean).join('\n');
          if (block) cleanNarrative += `\n\n${block}`;
          rollMath.push(...r.math);
          if (lastAssistant && (t.raw || t.plain)) lastAssistant.content = `${lastAssistant.content || ''}\n\n${t.raw || t.plain}`;
          for (const n of r.notes) result.messages.push({ role: 'user', content: n });
          pipelineResult.handlerResults.push(...t.handlerResults);
          if (t.handlerResults.some(endsFight)) combatEnd = true;
        }
        if (loop.turns.length) {
          npcTurnLog = loop.turns.map((t) => ({ combatant: t.combatant.name, type: t.combatant.type }));
          appendToTranscript(sidN, loop.turns.filter((t) => t.raw || t.plain).map((t) => ({ role: 'assistant', content: t.raw || t.plain }))).catch(() => {});
        }
        // Each engine advance's own effects (lair hazard tick, turn-start
        // heals and grants) reach the DM the way TURN_ADVANCE notes did.
        for (const st of loop.advanced || []) {
          const extra = formatTurnAdvanceNote(st).split('\n').slice(1).join('\n');
          if (extra) result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${extra}` });
        }
        if (loop.ended) combatEnd = true;
        // The fight ends on its last resolution (combat resolution item 3):
        // no enemy left active — dead, fled, surrendered or settled —
        // whichever turn resolved it.
        if (!combatEnd && (await encounterEnemies(sidN, loopSeq)).length && await activeEnemyCount(sidN, loopSeq) === 0) combatEnd = true;
        if (!combatEnd) {
          const said = engineLines.length;
          await runFightChecks();
          if (engineLines.length > said) cleanNarrative += `\n\n${engineLines.slice(said).map(atTable).join('\n')}`;
          if (!combatEnd && await activeEnemyCount(sidN, loopSeq) === 0) combatEnd = true;
        }
        if (combatEnd) {
          await rememberEnd(sidN, false);
          await dbRun('DELETE FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, loopSeq]).catch(() => {});
        }
        // Q14: the player's turn opens with what they see. The DM says it over the engine's facts.
        const nowState = combatEnd ? null : await getTurnState(sidN, loopSeq).catch(() => null);
        const begins = !!nowState && isPlayerEntry(nowState.currentTurn) && ((loop.advanced || []).length > 0 || !!initiativeRes);
        if (begins && !(await cannotAct(session.character_id)) && !(await getReactionOffer(sidN))) {
          const key = nowState.currentTurn.key;
          const facts = await fightFactsBlock(sidN, loopSeq, key);
          let seen = '';
          try {
            const prompt = await refreshVitals(npcBase, session.character_id, { sessionId: sidN });
            const directive = recapDirective(facts, pcName);
            const w = await wrapLlmCallWithId(
              {
                character_id: session.character_id, campaign_id: session.campaign_id, session_id: sidN,
                prompt_builder: 'combatRecapService', call_purpose: 'combat_recap', system_prompt: prompt, user_message: directive,
                conversation_history: npcHistory, metadata: { lean_prompt: !!leanPrompt },
              },
              (chatOptions) => llm.continueSession(prompt, npcHistory, directive, 'dm', { ...chatOptions, sessionId, purpose: 'combat_recap', ...(voiceFor('dm') === 'kimi' ? { effort: 'low' } : {}) })
            );
            seen = settleRecap(w.result?.response, await combatants(sidN, loopSeq), stripMarkers);
          } catch (err) { console.warn('[combat] the recap was not told by the DM; the engine says it:', err.message); }
          if (!seen) seen = recapFallback(await pictureFor(sidN, loopSeq, key));
          cleanNarrative += `\n\n${seen}`;
          if (lastAssistant) lastAssistant.content = `${lastAssistant.content || ''}\n\n${seen}`;
        }
      }
      if (afterDeath) {
        // Revivify's minute is gone: what the companions do now (slowRevivalService).
        const said = [...result.messages].reverse().find((m) => m.role === 'assistant');
        const blocks = await playStage({
          sessionId: sidN, characterId: session.character_id, stage: afterDeath, hero: deadAlready.name,
          ask: (directive, speaker) => askNpc(directive, npcPrompt(true), { ...speaker, afterDeath: true }),
          added: pipelineResult.handlerResults.filter((hr) => hr.ok && hr.schemaKey === 'PLACE_ADDED' && hr.result?.success).map((hr) => hr.result.placeId),
        });
        for (const b of blocks) {
          cleanNarrative += `\n\n${[b.shown, ...b.lines.map((l) => `⚙ ${l}`)].filter(Boolean).join('\n')}`;
          for (const note of b.notes) result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${note}` });
          if (!b.raw) continue;
          if (said) said.content = `${said.content || ''}\n\n${b.raw}`;
          appendToTranscript(sidN, [{ role: 'assistant', content: b.raw }]).catch(() => {});
        }
      } else if (await deadCharacter(session.character_id)) {
        // A death with no fight going on (or the fight just won): each companion
        // who could cast Revivify has the moment after it, and chooses once.
        await noteDeath(sidN, session.character_id);
        const seqNow = combatEnd ? null : await getCurrentEncounterSeq(sessionId);
        const fighting = !!(seqNow && await getTurnState(sidN, seqNow).catch(() => null));
        for (const reviver of fighting ? [] : await possibleRevivers(sidN, session.character_id)) {
          if (!(await deadCharacter(session.character_id))) break;
          const raw = await askNpc(afterDeathDirective(reviver, pcName), npcPrompt(true), { name: reviver.name, type: 'companion', afterDeath: true });
          if (!raw.trim()) break; // no answer is not a choice: the player can go on and it is asked again
          await noteAsked(sidN, reviver.name);
          const pr = await dispatchEngineMarkers(sidN, session.character_id, raw);
          const told = combatResultLines(pr.handlerResults, pcName, pcRow?.name);
          cleanNarrative += `\n\n${[stripMarkers(raw).trim(), ...told.lines].filter(Boolean).join('\n')}`;
          for (const note of told.notes) result.messages.push({ role: 'user', content: note });
          const said = [...result.messages].reverse().find((m) => m.role === 'assistant');
          if (said) said.content = `${said.content || ''}\n\n${raw}`;
          pipelineResult.handlerResults.push(...pr.handlerResults);
          appendToTranscript(sidN, [{ role: 'assistant', content: raw }]).catch(() => {});
        }
      }
      // mechanical-reactions: a waiting reaction question is the player's
      // next prompt (it rides rollPrompts like any roll the engine asks for).
      const waitingOffer = await getReactionOffer(sidN);
      if (waitingOffer) {
        // rollPrompts reach the narrative once, below (with every other ask).
        rollPrompts.push(offerPrompt(waitingOffer));
      }
    } catch (err) {
      console.error('[combatLoop] NPC turns failed (non-fatal):', err.message);
    }

    // Combat resolution item 3: a fight that ended records how — each
    // enemy dead, fled, surrendered or settled — for the player (⚙ line),
    // the DM and the stored history (the chronicle reads it), alongside
    // the combat_enemies statuses a later session reads.
    if (combatEnd) {
      try {
        const endSeq = await getCurrentEncounterSeq(sessionId);
        await clearReactionDice(sidN, endSeq);
        await spellsAfterFight(sidN, session.character_id);
        await featsAfterFight(sidN);
        const escaped = (pipelineResult.handlerResults || []).some((hr) => hr?.ok && hr.schemaKey === 'COMBAT_ESCAPE' && hr.result?.success === true);
        const outcome = endSeq ? await fightOutcome(sidN, endSeq, { escaped: escaped || fightEnding?.ending === 'escaped' }) : null;
        // The ending is recorded once, and acts on the chapter.
        const ended = endSeq ? await finishFight(sidN, endSeq, { ending: fightEnding?.ending || (escaped ? 'escaped' : null), detail: fightEnding?.detail || null }) : null;
        if (outcome && ENDING_TEXT[ended?.ending] && ended.ending !== 'escaped') outcome.text = `${ENDING_TEXT[ended.ending]}; ${outcome.text}`;
        if (outcome) {
          cleanNarrative += `\n\n${fightOverSaid(outcome, ENDING_TEXT[ended?.ending] || (outcome.escaped ? 'the party escaped' : null))}`;
          result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: [COMBAT OVER — system fact: ${outcome.text}. The fight is over; narrate its aftermath from here.]` });
        }
        for (const line of ended?.lines || []) {
          cleanNarrative += `\n${line}`;
          result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: [SYSTEM FACT: ${line}]` });
        }
      } catch (err) {
        console.warn('[combatLoop] fight outcome record failed (non-fatal):', err.message);
      }
    }

    // Campaign play slice: what this turn did to the chapter (a place entered,
    // a quest settled), and enemies who come back.
    if (rowCampaign) {
      try {
        const news = [];
        const told = []; // for the DM alone: in play the player hears only the DM, and the page shows where they are and how a job stands (gameplay-systems-review)
        for (const hr of pipelineResult.handlerResults) {
          // dm-worldbuilding: the DM learns what the engine made of an addition; the player, only when what they read is not so.
          if (hr.ok && hr.result && ['PLACE_ADDED', 'PERSON_MET'].includes(hr.schemaKey)) {
            result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${hr.result.note}` });
            if (hr.result.line) cleanNarrative += `\n⚙ ${hr.result.line}`;
            continue;
          }
          if (!hr.ok || hr.schemaKey !== 'PLACE_ENTERED' || !hr.result) continue;
          if (hr.result.success) told.push(`The party is at ${String(hr.result.place).replace(/\.$/, '')}.${hr.result.road ? ` ${hr.result.road}` : ''}`, ...(hr.result.lines || []));
          else result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: PLACE_ENTERED was not applied: ${hr.result.reason}.` });
        }
        told.push(...(await evaluateChapter(playCampaignId)).lines);
        if (scene) await heardInReply(playCampaignId, stripMarkers(result.narrative || ''), scene, scene.here, { action });
        const out = await takeRevealNews(playCampaignId);
        revealedNow.push(...out.factIds);
        news.push(...out.lines.map((l) => l.replace(/^⚙ /, '')));
        for (const line of told) result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: [SYSTEM FACT: ${line} Nothing announced it to the player: where your last reply did not already say it, let the story show it in the next.]` });
        for (const line of news) {
          cleanNarrative += `\n⚙ ${line}`;
          result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: [SYSTEM FACT: ${line}]` });
        }
        const back = combatEnd ? null : await bringBackReturning(sidN, session.character_id);
        if (back) {
          cleanNarrative += `\n\n${back.line}`;
          result.messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${back.fact}` });
        }
      } catch (err) {
        console.error('[chapter] turn update failed (non-fatal):', err.message);
      }
    }

    // P4 concentration: every damage the concentrating player took this
    // message (their turn and the NPC turns) owes a CON save — asked for,
    // never rolled.
    try {
      const spellHit = pendingEffectOutcome?.slot === 'pendingEnemySpellEffect' ? [{ result: pendingEffectOutcome.hp }] : [];
      const owed = findPendingConcentration([...(pipelineResult.handlerResults || []), ...spellHit], session.character_id);
      if (owed.length) await queueConcentrationSaves(sidN, owed);
    } catch (err) {
      console.warn('[combatLoop] concentration ask failed (non-fatal):', err.message);
    }

    // P4 death saves: at 0 HP (not dead, not stable) the player is asked
    // for a d20 — never when one was just settled with no turn since.
    try {
      const hpNow = await getHpState(session.character_id);
      if (hpNow && hpNow.current_hp === 0 && !hpNow.is_dead && (hpNow.death_save_successes || 0) < 3
          && (!deathSaveRes || npcTurnLog.length > 0)) {
        await setPendingDeathSave(sidN, session.character_id);
      }
    } catch (err) {
      console.warn('[combatLoop] death-save ask failed (non-fatal):', err.message);
    }

    // What the player rolls next, in plain words, plus the live turn state
    // for the tracker (P5).
    try {
      await lapseOldRoll(sidN);
      const pcfg = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]))?.session_config, {});
      const waiting = await pendingRollPrompts(sidN, pcfg, {
        first: rollPrompts,
        recharge: () => offerBreathRecharge(sidN, session.character_id),
      });
      // Nothing is asked of the dead (audit W5): the turn says so, and play
      // stops unless their companions are still in it.
      deadPlayer = await deadCharacter(session.character_id);
      if (deadPlayer) {
        await noteDeath(sidN, session.character_id);
        goesOn = await storyGoesOn(sidN, session.character_id);
      }
      rollPrompts.splice(0, rollPrompts.length, ...(deadPlayer ? [] : waiting));
      // Q6: after a result the turn is still the player's, and the DM hands it back.
      const fightSeq = combatEnd ? null : await getCurrentEncounterSeq(sessionId);
      const fightNow = fightSeq ? await getTurnState(sidN, fightSeq).catch(() => null) : null;
      turnOpen = !!fightNow && isPlayerEntry(fightNow.currentTurn) && !deadPlayer && !rollPrompts.length && !(await cannotAct(session.character_id));
      const didSomething = !!(attackOutcome || effectOutcome || deathSaveRes || healRes || (pipelineResult.handlerResults || []).some((hr) => ['SPELL_CAST', 'MOVE', 'ATTACK', 'DASH', 'DISENGAGE'].includes(hr?.schemaKey) && hr.result?.success !== false));
      if (turnOpen && didSomething && !npcTurnLog.length && !/\?["”']?\s*$/.test(cleanNarrative)) cleanNarrative += '\n\nWhat else do you do?';
      // Nothing the DM wrote could stand: the player is told how things are, never left with an empty page (scene 7 live).
      if (turnOpen && !cleanNarrative.trim()) cleanNarrative = `${recapFallback(await pictureFor(sidN, fightSeq, fightNow.currentTurn.key).catch(() => null))}\n\nWhat do you do?`;
      if (deadPlayer) cleanNarrative += `\n\n${atTable(`⚙ ${goesOn ? fallenNotice(deadPlayer) : deathNotice(deadPlayer)}`)}`;
      // The engine asks for a spell's dice. The DM's own ask goes: it named the wrong ones once (scene 5 live).
      const owed = pcfg.pendingSpellEffect && !pcfg.pendingSpellEffect.species;
      if (owed && rollPrompts.length) cleanNarrative = sentences(cleanNarrative).filter((s) => !/\broll\b[^.!?]*\b\d*d\d+\b/i.test(s)).join('').trim();
      if (rollPrompts.length) cleanNarrative += `\n\n${rollPrompts.join('\n')}`;
      turnStateOut = combatEnd ? null : await liveTurnState(sidN, pcfg);
    } catch (err) {
      console.warn('[combatLoop] roll prompt / turn state failed (non-fatal):', err.message);
    }

    // Phase B — SET_COVER failures must SURFACE (ruled 2026-10-29), not
    // fail silently. The handler returns a systemNote only on a failed
    // validation (feature missing / not cover / wrong tier / no feature
    // named in a linked room); pushing it here puts it in the DM's
    // context for the next turn, so the DM can tell the player the
    // cover is not there and they need to move. Successful grants
    // carry no systemNote and stay silent, as before.
    for (const hr of pipelineResult.handlerResults) {
      if (!hr.ok || !hr.result) continue;
      if (hr.schemaKey === 'SET_COVER' && hr.result.systemNote) {
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      }
      // A Perception ROLL_REQUEST refused because the player holds a bank.
      if (hr.schemaKey === 'ROLL_REQUEST' && hr.result.refusedBankedPerception && hr.result.systemNote) {
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      }
      // feat-addition-14: feat markers always tell the DM what happened
      // (used, refused, or a Feat= rider that did not apply).
      if (['FEAT_USE', 'SUBCLASS_USE', 'WINNING_WORDS'].includes(hr.schemaKey) && hr.result.systemNote) {
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      }
      if (hr.schemaKey === 'ROLL_REQUEST' && !hr.result.refusedBankedPerception && hr.result.systemNote) {
        result.messages.push({ role: 'user', content: hr.result.systemNote });
      }
      // class-audit gap 8: the seven class-feature markers tell the DM what
      // the engine did (reroll result, Bend Luck's d4, summons joining the fight).
      if (CLASS_FEATURE_NOTE_KEYS.has(hr.schemaKey)) {
        const r = hr.result;
        const label = hr.schemaKey.replace(/_/g, ' ');
        const content = r.systemNote
          || (r.success === false && r.reason ? `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${label} refused: ${r.reason}.` : null)
          || (r.note ? `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${label}: ${r.note}` : null);
        if (content) result.messages.push({ role: 'user', content });
      }
    }

    // ─────────── THE SINGLE MESSAGES WRITE (Phase 2.1) ───────────
    // Every handler-derived system note has now been folded into
    // result.messages, so the LLM-facing history persists exactly once.
    if (scene) {
      try { await tagTurn(playCampaignId, result.messages, turnFrom, scene, revealedNow, fence?.claimed || []); } catch (err) { console.error('[knowledge] turn tags failed:', err.message); }
    }
    // recall-in-play: what this turn's markers did goes on record with today's date.
    if (rowCampaign) await afterReply(playCampaignId, cleanNarrative);
    if (rowCampaign) await syncLedger(playCampaignId).catch((e) => console.error('[recall] capture failed:', e.message));
    // This replaces five separate UPDATEs of the same column — one eager write
    // before dispatch plus four conditional re-writes after it — which on the
    // Turso path meant up to five sequential round trips per turn to store
    // successively longer versions of the same array.
    await dbRun("UPDATE dm_sessions SET messages = ?, last_played_at = datetime('now') WHERE id = ?", [JSON.stringify(result.messages), sessionId]);
    if (rowCampaign) thinkAhead(playCampaignId, sidN);

    // self-knowledge-invention: a feeling or plan the person stated, asked of them, is
    // theirs. Checked and written after the turn is saved; the player never waits on it.
    if (selfAsk) {
      const logId = __aiLogId;
      settleSelfState(playCampaignId, selfAsk, result.narrative, { scene, action, sessionId: sidN, turnIndex: turnFrom })
        .then(async (r) => {
          if (r.outcome === 'written') console.log(`[self] session ${sessionId}: ${r.kind} of npc ${selfAsk.subject.npcId} recorded (fact ${r.factId})`);
          if (logId != null) await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.self_state', json(?)) WHERE id = ?", [JSON.stringify({ topic: selfAsk.topic, ...r }), logId]);
        })
        .catch((err) => console.warn('[self] stated feeling not recorded (non-fatal):', err.message));
    }

    // life-fact-changes: a change in somebody's life the reply showed or a knowledgeable
    // person told, proposed on [LIFE_EVENT]. The engine admits or refuses it after the turn
    // is saved; a refusal writes nothing and the narration stands as talk.
    if (scene && /\[LIFE_EVENT\b/i.test(result.narrative || '')) {
      const logId = __aiLogId;
      settleLifeEvents(playCampaignId, result.narrative, { fenced: !!fence, scene, action, sessionId: sidN, turnIndex: turnFrom })
        .then(async (outcomes) => {
          for (const o of outcomes) console.log(`[life] session ${sessionId}: ${o.outcome}${o.factId ? ` (fact ${o.factId}, supersedes ${(o.superseded || []).join(' ') || 'none'})` : ''}${o.reasons?.length ? ` (${o.reasons.join(', ')})` : ''}`);
          if (logId != null) await dbRun("UPDATE ai_call_log SET metadata = json_set(COALESCE(metadata, '{}'), '$.life_events', json(?)) WHERE id = ?", [JSON.stringify(outcomes), logId]);
        })
        .catch((err) => console.warn('[life] life event not settled (non-fatal):', err.message));
    }

    // fact-intake-build: what in this exchange is worth remembering, proposed by a cheap
    // call and admitted by the engine. After the turn is saved; the player never waits on it.
    if (scene) {
      intake.captureTurn({
        campaignId: playCampaignId, sessionId: sidN, messages: result.messages, turnIndex: turnFrom,
        action, reply: stripMarkers(result.narrative), scene, fenced: !!fence, eventsFrom: intakeEventsFrom,
      }).catch((err) => console.warn('[intake] capture failed (non-fatal):', err.message));
    }

    // Detect condition changes from AI response
    const conditionChanges = detectConditionChanges(result.narrative);
    const hasConditionChanges = conditionChanges.applied.length > 0 || conditionChanges.removed.length > 0;

    // Process weather/survival/crafting markers
    let weatherChangeResult = null;
    let survivalEvents = [];
    let craftingEvents = [];

    // Phase 3 SC-6.4a — survival + crafting cluster handlers run inside
    // the marker pipeline (see survivalService.js, weatherService.js,
    // craftingService.js). Side effects are dispatched there; here we
    // read pipelineResult.handlerResults to populate the response-payload
    // arrays (preserves DMSession.jsx:869's refresh-trigger contract).
    //
    // SURVIVAL: SHELTER_FOUND, EAT, DRINK, FORAGE
    // CRAFTING: RECIPE_FOUND, MATERIAL_FOUND, CRAFT_PROGRESS, RECIPE_GIFT
    // WEATHER:  WEATHER_CHANGE (assigned to weatherChangeResult separately)
    const SURVIVAL_KEYS = new Set(['SHELTER_FOUND', 'EAT', 'DRINK', 'FORAGE']);
    const CRAFTING_KEYS = new Set(['RECIPE_FOUND', 'MATERIAL_FOUND', 'CRAFT_PROGRESS', 'RECIPE_GIFT']);
    for (const hr of pipelineResult.handlerResults) {
      if (!hr.ok || !hr.result) continue;
      if (SURVIVAL_KEYS.has(hr.schemaKey)) survivalEvents.push(hr.result);
      else if (CRAFTING_KEYS.has(hr.schemaKey)) craftingEvents.push(hr.result);
      else if (hr.schemaKey === 'WEATHER_CHANGE') weatherChangeResult = hr.result;
    }

    // SC-6.4d — Mythic cluster handlers run inside the marker pipeline
    // (mythicService.js: TRIAL, ITEM_AWAKEN, SURGE; pietyService.js:
    // PIETY_CHANGE since SC-4). Route assembles mythicEvents from
    // handlerResults. MYTHIC_TRIAL handler returns a `mythicEvents`
    // array (it can produce 1 trial event + optional 1 tier_advance
    // event from the auto-advance cascade); other handlers return
    // single events.
    //
    // **Composition reconfirmed in SC-6.4d prep**: MYTHIC_TRIAL does
    // NOT touch piety. The Q6 survey's hypothesized trial→piety cascade
    // was a misread; recordTrial only inserts mythic_trials + bumps
    // trials_completed. Piety stays in its own SC-4 abstraction.
    const mythicEvents = [];
    for (const hr of pipelineResult.handlerResults) {
      if (!hr.ok || !hr.result) continue;
      if (hr.schemaKey === 'MYTHIC_TRIAL') {
        // Trial handler returns {mythicEvents: [trial, optional tier_advance]}
        if (Array.isArray(hr.result.mythicEvents)) mythicEvents.push(...hr.result.mythicEvents);
      } else if (hr.schemaKey === 'ITEM_AWAKEN' || hr.schemaKey === 'MYTHIC_SURGE') {
        mythicEvents.push(hr.result);
      }
    }

    // SC-6.4c — promise + notoriety cluster handlers run inside the
    // marker pipeline (consequenceService.js: PROMISE_MADE/FULFILLED;
    // notorietyService.js: NOTORIETY_GAIN/LOSS). Side effects done in
    // handlers; route assembles per-marker event arrays from
    // handlerResults to preserve any downstream consumers.
    //
    // **Notoriety silent-drop bug fix**: NOTORIETY_GAIN/LOSS handlers
    // use the schema's extractField parser (handles both quoted-space-sep
    // canonical AND comma-sep legacy formats), resolving the parser
    // divergence that caused canonical-format markers to silently fail
    // pre-SC-6.4c. See archive/KNOWN_BUGS.md Resolved archive.
    const PROMISE_KEYS = new Set(['PROMISE_MADE', 'PROMISE_FULFILLED']);
    const NOTORIETY_KEYS = new Set(['NOTORIETY_GAIN', 'NOTORIETY_LOSS']);
    const promiseEvents = [];
    const notorietyEvents = [];
    for (const hr of pipelineResult.handlerResults) {
      if (!hr.ok || !hr.result) continue;
      if (PROMISE_KEYS.has(hr.schemaKey)) promiseEvents.push(hr.result);
      else if (NOTORIETY_KEYS.has(hr.schemaKey)) notorietyEvents.push(hr.result);
    }

    // Pillar 5: record distinctive imagery from this response so the next
    // prompt can tell the DM "don't reuse these." Strict on similes +
    // "X of Y" imagery; loose on functional language (see
    // repetitionLedgerService for extraction heuristics). Fire-and-forget.
    try {
      const { captureFromResponse } = await import('../services/repetitionLedgerService.js');
      captureFromResponse(sessionId, cleanNarrative).catch(() => {});
    } catch (err) {
      // Silent-fail — repetition ledger is a polish feature.
    }

    // Rolling session summary (Follow-up #3). After the AI response is saved,
    // if the session has grown past the roll threshold, kick off a background
    // summarization of the next oldest chunk. Fire-and-forget — the player
    // never waits on this. The result lands on dm_sessions.rolling_summary
    // and is applied by the NEXT turn's prompt assembly.
    try {
      const { shouldRoll, rollSummary } = await import('../services/rollingSummaryService.js');
      // Re-read the session so we have the latest rolling_summary_through_index
      const freshSession = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
      if (freshSession && shouldRoll(freshSession, result.messages)) {
        rollSummary(parseInt(sessionId), freshSession, forRecords(result.messages)).catch(err => {
          console.warn(`[rolling-summary] background roll failed: ${err.message}`);
        });
      }
    } catch (err) {
      // Silent-fail — rolling summary is a polish feature.
    }

    // kimi-integration: plain out-of-character notes (the turn was told by
    // the stand-in voice, or the monthly allowance is used up).
    const voiceNotes = takeVoiceNotes(sessionId);
    await ensurePlayLog(session);
    await appendPlayLog(sessionId, [typed, { role: 'assistant', content: cleanNarrative }, ...voiceNotes.map((content) => ({ role: 'note', content }))]);

    res.json({
      narrative: cleanNarrative,
      messageCount: result.messages.length,
      downtime: downtimeDetected,
      merchantShop: merchantShop,
      lootDrops: [...lootDropResults, ...pipelineResult.handlerResults.flatMap((hr) => (hr?.ok && hr.result?.type === 'loot' && Array.isArray(hr.result.items) ? hr.result.items : []))].filter(Boolean),
      combatStart: combatStart || undefined,
      combatEnd: combatEnd || undefined,
      // The turn is still the player's to go on with, or to end.
      turnOpen: turnOpen || undefined,
      conditionChanges: hasConditionChanges ? conditionChanges : undefined,
      weatherChange: weatherChangeResult || undefined,
      survivalEvents: survivalEvents.length > 0 ? survivalEvents : undefined,
      craftingEvents: craftingEvents.length > 0 ? craftingEvents : undefined,
      mythicEvents: mythicEvents.length > 0 ? mythicEvents : undefined,
      promiseEvents: promiseEvents.length > 0 ? promiseEvents : undefined,
      notorietyEvents: notorietyEvents.length > 0 ? notorietyEvents : undefined,
      // Phase 3.1 — HP is authoritative server-side now, so the turn reports it
      // back rather than leaving the client to infer damage from prose.
      hpChanges: pipelineResult.handlerResults
        .filter(hr => hr.ok && hr.schemaKey === 'HP_CHANGE' && hr.result?.applied)
        .map(hr => hr.result),
      deathSave: deathSave || undefined,
      // ROLL_REQUEST: this turn's check requests (a PC request is pending —
      // the client prompts the player to roll real dice) and the outcome
      // resolved from the player's reported dice at the top of this turn.
      rollRequests: pipelineResult.handlerResults
        .filter(hr => hr.ok && hr.schemaKey === 'ROLL_REQUEST' && hr.result?.success)
        .map(hr => forThePlayer(hr.result)),
      // F5 surfacing: this turn's spell casts, with the Life (life) and
      // Wild Magic (wildMagic) hook results the cast returns — the
      // client/session-facing half of the surfacing; the DM-prompt half
      // rides the SPELL EFFECT block (recentSpellEffects).
      spellCasts: pipelineResult.handlerResults
        .filter(hr => hr.ok && hr.schemaKey === 'SPELL_CAST' && hr.result?.success)
        .map(hr => hr.result),
      rollOutcome: rollOutcome ? forThePlayer(rollOutcome) : undefined,
      // Combat-loop fix: the math panel (item 7), what to roll next, the
      // live turn order for the tracker (P5), and the NPC turns the engine ran.
      rollMath: rollMath.length ? rollMath : undefined,
      rollPrompts: rollPrompts.length ? rollPrompts : undefined,
      turnState: turnStateOut || undefined,
      npcTurns: npcTurnLog.length ? npcTurnLog : undefined,
      // Campaign play slice: how this fight ended, and the chapter in play.
      fightEnding: combatEnd ? (fightEnding?.ending || undefined) : undefined,
      captive: (await captivity(session.character_id)) ? true : undefined,
      chapter: rowCampaign ? (await chapterView(playCampaignId)) : undefined,
      characterDead: deadPlayer ? (goesOn ? fallenNotice(deadPlayer) : deathNotice(deadPlayer)) : undefined,
      goesOn: goesOn || undefined,
      voiceNotes: voiceNotes.length ? voiceNotes : undefined
    });
  } catch (error) {
    takeVoiceNotes(req.params.sessionId); // a lost turn's notes are not carried to the next one
    // Tagged errors from llm.js: the local model is not reachable, or its
    // model is not installed. 503 with the fix in plain words; the player's
    // input is preserved client-side and a resend works once Ollama is up.
    if (error?.message?.startsWith('LOCAL_MODEL_UNAVAILABLE:') || error?.message?.startsWith('LOCAL_MODEL_MISSING:')) {
      return res.status(503).json({
        error: "Your Dungeon Master isn't ready",
        message: `${error.message.replace(/^LOCAL_MODEL_[A-Z]+: /, '')} Your words are kept — send them again in a moment.`,
        retryable: true
      });
    }
    handleServerError(res, error, 'process DM session message');
  } finally {
    // Every exit above — early return, thrown error, or success — lands here.
    releaseSessionLock(lockKey);
  }
});

// Item rarity lookup — returns rarity/category for a list of item names
router.post('/item-rarity-lookup', async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) return res.status(400).json({ error: 'items must be an array' });

    const results = {};
    for (const name of items) {
      const found = lookupItemByName(name);
      if (found) {
        results[name.toLowerCase()] = {
          rarity: found.rarity || 'common',
          category: found.category || 'misc'
        };
      }
    }
    res.json({ items: results });
  } catch (error) {
    handleServerError(res, error, 'look up item rarity');
  }
});

// Get merchant inventory (DB lookup from persistent loot-table-generated stock)
router.post('/:sessionId/generate-merchant-inventory', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { merchantName, merchantType, location, playerItems } = req.body;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const character = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [session.character_id]);
    if (!character?.campaign_id) {
      return res.status(404).json({ error: 'No campaign found for this character' });
    }

    // The shop the engine rolled here, or none (openMerchant); an older campaign's merchant is made when first met.
    const charData = await dbGet('SELECT level FROM characters WHERE id = ?', [session.character_id]);
    const found = await openMerchant(character.campaign_id, { name: merchantName, type: merchantType || null, location: location || null, level: charData?.level || 1 });
    if (found.refused) return res.status(409).json({ error: found.line || found.reason });
    const dbMerchant = found.merchant;

    const { counterList } = await import('../services/lootTradeService.js');
    const buybackItems = await counterList(session.character_id);

    // Calculate reputation-based price modifier (disposition + faction standing).
    // NPCs are campaign-global (no campaign_id column on npcs), so we do an
    // exact-name match first for accuracy, falling back to prefix match if
    // nothing hits. The campaign_id is still passed into calculatePriceModifier
    // to scope faction lookups (factions ARE campaign-scoped).
    let priceModifier = null;
    try {
      let merchantNpc = await dbGet(
        'SELECT id FROM npcs WHERE LOWER(name) = LOWER(?) LIMIT 1',
        [merchantName]
      );
      if (!merchantNpc) {
        merchantNpc = await dbGet(
          'SELECT id FROM npcs WHERE LOWER(name) LIKE LOWER(?) LIMIT 1',
          [`${merchantName}%`]
        );
      }
      if (merchantNpc) {
        priceModifier = await calculatePriceModifier(session.character_id, character.campaign_id, merchantNpc.id);
      }
    } catch (e) {
      console.warn('Price modifier calculation failed:', e.message);
    }

    // Calculate economy modifiers (world events + region + merchant memory)
    let economyModifiers = null;
    try {
      economyModifiers = await calculateEconomyModifiers(
        character.campaign_id, dbMerchant.id, dbMerchant.location, session.character_id
      );
    } catch (e) {
      console.warn('Economy modifier calculation failed:', e.message);
    }

    // Apply both modifiers per-item: reputation (uniform) × economy (per-category) × loyalty
    const reputationMult = priceModifier?.multiplier || 1;
    const loyaltyDiscount = economyModifiers?.loyaltyDiscount || 0;

    const inventory = dbMerchant.inventory.map(item => {
      const economyMult = economyModifiers
        ? getItemEconomyMultiplier(item.category, economyModifiers)
        : 1;
      const combinedMult = Math.max(0.50, Math.min(2.00,
        reputationMult * economyMult * (1 - loyaltyDiscount)
      ));
      const modified = Math.round(combinedMult * 100) !== 100;
      return {
        ...item,
        ...(modified ? {
          base_price_gp: item.price_gp,
          price_gp: Math.round(item.price_gp * combinedMult * 100) / 100,
          base_price_sp: item.price_sp,
          price_sp: Math.round((item.price_sp || 0) * combinedMult),
          base_price_cp: item.price_cp,
          price_cp: Math.round((item.price_cp || 0) * combinedMult)
        } : {})
      };
    });

    res.json({
      inventory,
      buybackItems,
      priceModifier: priceModifier || undefined,
      economyModifiers: economyModifiers ? {
        activeEffects: economyModifiers.eventEffects.activeEffects,
        appliedRegions: economyModifiers.regionalModifiers.appliedRegions,
        loyaltyDiscount: economyModifiers.loyaltyDiscount,
        visitCount: economyModifiers.merchantMemory.visitCount
      } : undefined,
      merchantName: dbMerchant.merchant_name,
      merchantType: dbMerchant.merchant_type,
      merchantId: dbMerchant.id,
      personality: dbMerchant.personality,
      merchantGold: dbMerchant.gold_gp
    });
  } catch (error) {
    handleServerError(res, error, 'load merchant inventory');
  }
});

// List all merchants for the session's campaign
router.get('/:sessionId/merchants', requireSessionCampaign, async (req, res) => {
  try {
    const session = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [req.params.sessionId]);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const character = await dbGet('SELECT campaign_id FROM characters WHERE id = ?', [session.character_id]);
    if (!character?.campaign_id) return res.json({ merchants: [] });

    const merchants = await getMerchantsByCampaign(character.campaign_id);
    res.json({ merchants });
  } catch (error) {
    handleServerError(res, error, 'list merchants');
  }
});

// Restock a merchant's inventory from loot tables
router.post('/:sessionId/restock-merchant', requireSessionCampaign, async (req, res) => {
  try {
    const { merchantId } = req.body;
    const session = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [req.params.sessionId]);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const character = await dbGet('SELECT level FROM characters WHERE id = ?', [session.character_id]);
    const result = await restockMerchant(merchantId, character?.level || 1);
    res.json({ success: true, inventory: result.inventory, gold_gp: result.gold_gp });
  } catch (error) {
    handleServerError(res, error, 'restock merchant');
  }
});

// Process merchant transaction (atomic — character + merchant updates succeed
// or fail together via db.transaction('write')).
router.post('/:sessionId/merchant-transaction', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { merchantName, merchantId, bought, sold } = req.body;

    // ---- Input validation (prevents negative/NaN sneaking into totals) ----
    const validateItems = (items, label) => {
      if (!Array.isArray(items)) return null;
      for (const item of items) {
        if (!item || typeof item.name !== 'string' || !item.name.trim()) {
          return `${label}: each item must have a string name`;
        }
        const q = Number(item.quantity);
        if (!Number.isInteger(q) || q < 1) {
          return `${label}: "${item.name}" quantity must be a positive integer (got ${item.quantity})`;
        }
        for (const k of ['price_gp', 'price_sp', 'price_cp']) {
          const p = Number(item[k]);
          if (item[k] !== undefined && (Number.isNaN(p) || p < 0)) {
            return `${label}: "${item.name}" ${k} must be a non-negative number`;
          }
        }
      }
      return null;
    };
    const bErr = validateItems(bought, 'bought');
    if (bErr) return res.status(400).json({ error: bErr });
    const sErr = validateItems(sold, 'sold');
    if (sErr) return res.status(400).json({ error: sErr });

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const character = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
    if (!character) return res.status(404).json({ error: 'Character not found' });

    let inventory = safeParse(character.inventory, []);
    const changes = [];

    // Calculate totals in copper
    let totalSpentCp = 0;
    let totalEarnedCp = 0;

    // Process bought items
    for (const item of (bought || [])) {
      // It goes into the pack once the deal is written (loot-systems-review): with its spell, its history or its curse on record.
      const costCp = ((item.price_gp || 0) * 100 + (item.price_sp || 0) * 10 + (item.price_cp || 0)) * item.quantity;
      totalSpentCp += costCp;
      changes.push(`Bought ${item.quantity}x ${item.name}`);
    }

    // Apply bulk discount for large purchases
    const totalBuyQty = (bought || []).reduce((sum, i) => sum + (i.quantity || 1), 0);
    const bulkDiscount = getBulkDiscount(totalBuyQty);
    if (bulkDiscount > 0) {
      totalSpentCp = Math.round(totalSpentCp * (1 - bulkDiscount));
    }

    // M3: the haggled price, from the record of what was agreed and never from the page (haggleRecordService).
    const { agreedDiscount, haggleStands, usedDiscount } = await import('../services/haggleRecordService.js');
    const shop = merchantId ? await dbGet('SELECT id, campaign_id, merchant_name FROM merchant_inventories WHERE id = ?', [merchantId]) : null;
    const standsAt = shop ? await haggleStands(character.id, shop) : null;
    if (standsAt?.closed) return res.status(400).json({ error: standsAt.line });
    const haggled = shop && totalBuyQty ? await agreedDiscount(character.id, shop, totalBuyQty) : { percent: 0, id: null };
    const haggleDiscount = haggled.percent / 100;
    if (haggleDiscount > 0 && totalSpentCp > 0) {
      totalSpentCp = Math.round(totalSpentCp * (1 - haggleDiscount));
    }

    // Process sold items: what is in the pack, at the engine's price and never above it (loot-systems-review).
    const { counterPrice, bring } = await import('../services/lootTradeService.js');
    const { heldFast } = await import('../services/magicItemDiscoveryService.js');
    const { isArtifact } = await import('../data/arcanaItems.js');
    const parted = [];
    for (const item of (sold || [])) {
      const idx = inventory.findIndex(i => i.name.toLowerCase() === item.name.toLowerCase());
      const invItem = inventory[idx];
      if (!invItem || (invItem.quantity || 1) < item.quantity) return res.status(400).json({ error: `You do not have ${item.quantity > 1 ? `${item.quantity} × ` : ''}${item.name} to sell` });
      if (invItem.owner && invItem.owner !== 'player') return res.status(400).json({ error: `The ${item.name} belongs to ${invItem.owner}` });
      if (await heldFast(character.id, invItem.name)) return res.status(400).json({ error: `The ${item.name} will not leave your hand` });
      if (isArtifact(invItem.name)) return res.status(400).json({ error: `Nobody deals in an artifact: there is no price for the ${item.name}` });
      const worthCp = await counterPrice(invItem);
      const asked = ['price_gp', 'price_sp', 'price_cp'].some((k) => item[k] !== undefined) ? itemCp(item) : worthCp;
      const unitCp = Math.min(worthCp, asked);
      item.price_gp = Math.floor(unitCp / 100); item.price_sp = Math.floor((unitCp % 100) / 10); item.price_cp = unitCp % 10;
      totalEarnedCp += unitCp * item.quantity;
      if ((invItem.quantity || 1) > item.quantity) invItem.quantity -= item.quantity;
      else inventory.splice(idx, 1);
      parted.push({ item, name: invItem.name, lootId: invItem.loot_id || null, last: !inventory.some((i) => i.name.toLowerCase() === invItem.name.toLowerCase()) });
      changes.push(`Sold ${item.quantity}x ${item.name}`);
    }

    // Calculate net gold change
    let playerCp = (character.gold_gp || 0) * 100 + (character.gold_sp || 0) * 10 + (character.gold_cp || 0);
    const netCostCp = totalSpentCp - totalEarnedCp;

    if (netCostCp > playerCp) {
      return res.status(400).json({ error: 'Not enough gold for this transaction' });
    }

    playerCp -= netCostCp;
    const newGp = Math.floor(playerCp / 100);
    const remainCp = playerCp % 100;
    const newSp = Math.floor(remainCp / 10);
    const newCp = remainCp % 10;

    // Precompute merchant-side mutations (no DB writes yet)
    let merchantWrite = null;
    let shelf = [];
    let shopPlace = null;
    if (merchantId) {
      const merchant = await dbGet('SELECT * FROM merchant_inventories WHERE id = ?', [merchantId]);
      if (merchant) {
        let merchInv = safeParse(merchant.inventory, []);
        shelf = merchInv.map(rebased);
        shopPlace = merchant.location;
        for (const item of (bought || [])) {
          const on = merchInv.find(i => i.name.toLowerCase() === item.name.toLowerCase());
          if (!on || (on.quantity || 1) < item.quantity) return res.status(400).json({ error: `The shop does not have ${item.quantity > 1 ? `${item.quantity} × ` : ''}${item.name}` });
        }
        // Nobody pays with coin they do not have (LQ6).
        if (Math.ceil((totalEarnedCp - totalSpentCp) / 100) > (merchant.gold_gp || 0)) return res.status(400).json({ error: `The shop has only ${merchant.gold_gp || 0} gp to buy with` });
        for (const item of (bought || [])) {
          const idx = merchInv.findIndex(i => i.name.toLowerCase() === item.name.toLowerCase());
          if (idx !== -1) {
            merchInv[idx].quantity = (merchInv[idx].quantity || 1) - item.quantity;
            if (merchInv[idx].quantity <= 0) merchInv.splice(idx, 1);
          }
        }
        // A thing with a record of its own goes to whoever the shop sells such things to, not back on this shelf.
        for (const { item } of parted.filter((p) => !p.lootId)) {
          const existing = merchInv.find(i => i.name.toLowerCase() === item.name.toLowerCase());
          if (existing) {
            existing.quantity = (existing.quantity || 1) + item.quantity;
          } else {
            // Sold on at its own price; a thing nothing prices, at twice what the shop gave.
            const known = lookupItemByName(item.name);
            merchInv.push({
              name: item.name,
              price_gp: known ? known.price_gp : (item.price_gp || 0) * 2,
              price_sp: known ? known.price_sp : (item.price_sp || 0) * 2,
              price_cp: known ? known.price_cp : (item.price_cp || 0) * 2,
              basis: known?.basis ?? 'unbased',
              source: known?.source ?? 'twice what the shop paid',
              category: known?.category ?? 'misc',
              description: 'Acquired from adventurer',
              quantity: item.quantity,
              rarity: known?.rarity ?? 'common'
            });
          }
        }
        const originalMerchGold = merchant.gold_gp || 0;
        const newMerchGold = originalMerchGold - Math.floor(totalEarnedCp / 100) + Math.floor(totalSpentCp / 100);
        merchantWrite = {
          id: merchantId,
          inventoryJson: JSON.stringify(merchInv),
          newGold: newMerchGold,
          expectedVersion: merchant.inventory_version || 0
        };
      }
    }

    // ---- Atomic write: character + merchant in one transaction ----
    // Either both land or neither does. If the merchant's optimistic-lock
    // version check fails inside the tx, the whole thing rolls back and the
    // character's gold is NOT deducted.
    const tx = await db.transaction('write');
    try {
      await tx.execute({
        sql: `UPDATE characters
              SET inventory = ?, gold_gp = ?, gold_sp = ?, gold_cp = ?, updated_at = CURRENT_TIMESTAMP
              WHERE id = ?`,
        args: [JSON.stringify(inventory), newGp, newSp, newCp, character.id]
      });

      if (merchantWrite) {
        const r = await tx.execute({
          sql: `UPDATE merchant_inventories
                SET inventory = ?, gold_gp = ?, inventory_version = inventory_version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND inventory_version = ?`,
          args: [
            merchantWrite.inventoryJson, merchantWrite.newGold,
            merchantWrite.id, merchantWrite.expectedVersion
          ]
        });
        if (r.rowsAffected === 0) {
          throw new Error('Transaction conflict: merchant inventory changed concurrently');
        }
      }

      // One deal nets buying against selling, so the purse alone cannot show the
      // whole of what was spent. Session end needs to know it (audit W1).
      const netted = Math.min(totalSpentCp, totalEarnedCp);
      if (netted > 0 && session.status === 'active') {
        await tx.execute({ sql: "INSERT INTO session_holdings_log (session_id, kind, old_cp) VALUES (?, 'trade', ?)", args: [session.id, netted] });
      }

      await tx.commit();
    } catch (txErr) {
      try { await tx.rollback(); } catch (_) { /* ignore rollback failure */ }
      if (String(txErr.message).includes('Transaction conflict')) {
        return res.status(409).json({ error: txErr.message });
      }
      throw txErr;
    }
    if (haggled.id) await usedDiscount(haggled.id);

    const { sceneOf, offBody, packOf } = await import('../services/lootLedgerService.js');
    const buyer = (bought || []).length ? await sceneOf(character.id) : null;
    for (const item of (bought || [])) await bring(buyer, shelf.find((i) => i.name.toLowerCase() === item.name.toLowerCase()) || item, item.quantity);
    for (const p of parted.filter((x) => x.last)) {
      await offBody(character.id, p.name);
      if (p.lootId) await dbRun("UPDATE loot_items SET state = 'sold' WHERE id = ?", [p.lootId]);
    }
    inventory = await packOf(character.id);

    // What each price rested on (economy-basis): the shelf's own price, and what was taken
    // after standing, events, loyalty, bulk and haggling had moved it.
    const listedCp = (bought || []).reduce((n, i) => n + itemCp(i) * i.quantity, 0);
    for (const item of (bought || [])) {
      const from = shelf.find((i) => i.name.toLowerCase() === item.name.toLowerCase()) || rebased({ ...item, basis: undefined });
      const unitCp = itemCp(from);
      const chargedCp = listedCp > 0 ? Math.round(itemCp(item) * item.quantity * (totalSpentCp / listedCp)) : 0;
      await logPrice({ campaignId: character.campaign_id, characterId: character.id, kind: 'goods', what: item.name, seller: merchantName || null, place: shopPlace, count: item.quantity, unitCp, chargedCp,
        basis: from.basis, source: from.source, note: chargedCp === Math.round(unitCp * item.quantity) ? null : 'moved by standing, events, loyalty, bulk or haggling', day: character.game_day ?? null });
    }

    // Reputation: prefer merchant's linked NPC id; fall back to scoped lookup
    // by campaign_id + exact name (NOT the fuzzy LIKE that could match the
    // wrong NPC when multiple similar names exist in one campaign).
    let reputationChange = null;
    try {
      let merchantNpc = null;
      if (merchantId) {
        const m = await dbGet(
          'SELECT campaign_id, merchant_name FROM merchant_inventories WHERE id = ?',
          [merchantId]
        );
        if (m?.campaign_id) {
          // Try exact match first (case-insensitive)
          merchantNpc = await dbGet(
            'SELECT id, name FROM npcs WHERE LOWER(name) = LOWER(?) LIMIT 1',
            [m.merchant_name]
          );
          // Fall back to narrow prefix match scoped to the merchant's name
          if (!merchantNpc) {
            merchantNpc = await dbGet(
              'SELECT id, name FROM npcs WHERE LOWER(name) LIKE LOWER(?) LIMIT 1',
              [`${m.merchant_name}%`]
            );
          }
        }
      }
      if (merchantNpc) {
        const { adjustDisposition } = await import('../services/npcRelationshipService.js');
        const change = Math.min(10, Math.max(2, Math.floor(totalSpentCp / 1000) + 2));
        await adjustDisposition(session.character_id, merchantNpc.id, change, `Traded with ${merchantNpc.name}`);
        reputationChange = { npcName: merchantNpc.name, change };
      }
    } catch (repErr) {
      console.warn('Reputation update failed:', repErr.message);
    }

    // Record transaction in merchant memory for loyalty/economy tracking.
    // M4: pass totals so the relationship panel can surface lifetime spent/earned.
    if (merchantId) {
      try {
        await recordTransaction(
          merchantId, session.character_id, bought, sold, character.game_day,
          { total_spent_cp: totalSpentCp, total_earned_cp: totalEarnedCp }
        );
      } catch (e) {
        console.warn('Recording transaction history failed:', e.message);
      }
    }

    res.json({
      success: true,
      changes,
      newInventory: inventory,
      newGold: { gp: newGp, sp: newSp, cp: newCp },
      totalSpent: { gp: Math.floor(totalSpentCp / 100), sp: Math.floor((totalSpentCp % 100) / 10), cp: totalSpentCp % 10 },
      totalEarned: { gp: Math.floor(totalEarnedCp / 100), sp: Math.floor((totalEarnedCp % 100) / 10), cp: totalEarnedCp % 10 },
      bulkDiscount: bulkDiscount > 0 ? Math.round(bulkDiscount * 100) : undefined,
      reputationChange
    });
  } catch (error) {
    if (error.message?.includes('Transaction conflict')) {
      console.warn('Merchant transaction conflict:', error.message);
      return res.status(409).json({ error: error.message });
    }
    handleServerError(res, error, 'process merchant transaction');
  }
});

// Adjust the game date during a session
router.post('/:sessionId/adjust-date', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { daysToAdd } = req.body;

    if (typeof daysToAdd !== 'number' || !Number.isFinite(daysToAdd)) {
      return res.status(400).json({ error: 'daysToAdd must be a finite number' });
    }

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // No retcons (GQ3, Zach 2026-12-26): time that was played has passed.
    if (daysToAdd < 0) return res.status(409).json({ error: 'Time does not run backwards here. What has been played stands.' });

    // Get current game date from session
    const currentDay = session.game_start_day || 1;
    const currentYear = session.game_start_year || 1492;

    const newDate = advanceTime(currentDay, currentYear, daysToAdd);

    // Update the session with new date
    await dbRun(`
      UPDATE dm_sessions
      SET game_start_day = ?, game_start_year = ?
      WHERE id = ?
    `, [newDate.day, newDate.year, sessionId]);

    // Also advance the character's game_day so downstream systems
    // (weather, survival, companion moods, base threats) see the new
    // date. Only advance forward — going backwards is a narrative
    // flashback, not a real time skip.
    let tickResult = null;
    if (daysToAdd > 0 && session.character_id) {
      const character = await dbGet(
        'SELECT id, campaign_id, game_day FROM characters WHERE id = ?',
        [session.character_id]
      );
      if (character) {
        // Phase 0: advance the unified clock — it mirrors game_day onto
        // the campaign's characters (the old direct write skipped year
        // rollover entirely).
        await advanceClockDays(daysToAdd, { campaignId: character.campaign_id ?? null, reason: 'adjust_date' }).catch(e =>
          console.warn('adjust-date: clock advance failed:', e.message));
        // Fire a living-world tick for the elapsed days so weather,
        // moods, merchant orders, base threats, etc. advance too.
        // Best-effort: a tick failure shouldn't block the date change.
        if (character.campaign_id) {
          try {
            tickResult = await processLivingWorldTick(character.campaign_id, daysToAdd);
          } catch (e) {
            console.warn('adjust-date: living-world tick failed:', e.message);
          }
        }
      }
    }

    // Return the formatted date
    const gameDate = dayToDate(newDate.day, newDate.year);

    res.json({
      success: true,
      gameDate,
      day: newDate.day,
      year: newDate.year,
      tickResult
    });
  } catch (error) {
    handleServerError(res, error, 'adjust game date');
  }
});

// Inject a system notification into the session (e.g., after manual downtime)
router.post('/:sessionId/inject-context', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'message is required' });
    }

    const session = await dbGet('SELECT id, messages, transcript, play_log FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const messages = safeParse(session.messages, []);
    // Inject as a user message with a [SYSTEM NOTE] prefix so the AI treats it as context
    messages.push({ role: 'user', content: `[SYSTEM NOTE - DO NOT RESPOND TO THIS, just incorporate it into your awareness]: ${message}` });

    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(messages), sessionId]);
    // The page shows this line in the story, so the story keeps it (audit B1).
    await ensurePlayLog(session);
    await appendPlayLog(sessionId, [{ role: 'assistant', content: `*${message}*` }]);

    res.json({ success: true });
  } catch (error) {
    handleServerError(res, error, 'inject context');
  }
});

// Generate a context-aware rest narrative using AI
router.post('/:sessionId/rest-narrative', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { restType, characterName, mechanicalResult } = req.body;

    if (!restType || !characterName) {
      return res.status(400).json({ error: 'restType and characterName are required' });
    }

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const messages = safeParse(session.messages, []);

    // Get the last 10 non-system messages for context
    const recentMessages = forRecords(messages)
      .filter(m => m.role !== 'system')
      .slice(-10);

    const restPrompt = `You are a D&D dungeon master. ${characterName} takes a ${restType} rest. Write a brief atmospheric rest description (2-3 sentences) based on the current location and recent events. Do NOT include any dialogue for ${characterName} — only describe the scene, atmosphere, and the passage of time. Do NOT include mechanical effects (HP restored, spell slots, etc.) — those are handled separately. Keep it immersive and contextual.${mechanicalResult ? `\n\nMechanical result (for your awareness only, do NOT repeat this): ${mechanicalResult}` : ''}`;

    // Try to get AI narrative (local model, DM role). Best-effort: if the
    // model is unavailable the rest still applies, just without narration.
    let narrative = null;
    try {
      narrative = await loggedChat(
        { call_purpose: 'dm_rest_check', prompt_builder: 'dmSession_route' },
        restPrompt, recentMessages, 1, 'dm', 200
      );
    } catch (err) {
      console.error('Rest narrative AI error:', err.message);
    }

    // Append rest messages to session history so AI remembers the rest happened
    if (narrative) {
      messages.push({ role: 'user', content: `*Takes a ${restType} rest*` });
      messages.push({ role: 'assistant', content: narrative });
      await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(messages), sessionId]);
    }

    res.json({ narrative });
  } catch (error) {
    handleServerError(res, error, 'generate rest narrative');
  }
});

// End a session - generates rewards based on session content
// Was this session dated in the past? If the rest/time service ran it recorded
// the start gap (and never moved the world clock for a flashback); if no
// marker fired, the date comparison decides — the clock never moved in play,
// so a start date behind it means a flashback. Downtime chosen at session end
// has already jumped the clock by the time this is asked, so those days are
// taken off: the jump must not make a present-day session look like a past one.
function endedInFlashback({ startDay, startYear, clock, clockGapAtStart, downtimeDays = 0 }) {
  const gapAtStart = Number(clockGapAtStart);
  if (Number.isFinite(gapAtStart)) return gapAtStart > 0;
  return daysBetween(startDay, startYear, clock.dayOfYear, clock.year) - downtimeDays > 0;
}

router.post('/:sessionId/end', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Get the session
    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'active') {
      return res.status(400).json({ error: 'Session is not active' });
    }

    // Refuse a downtime choice that can't be honoured while the session is
    // still open, so the player can correct it.
    const downtimeChoice = req.body?.downtimeChoice || { path: 'clean' };
    let downtimePath;
    try {
      downtimePath = readDowntimeChoice(downtimeChoice).path;
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }

    const messages = forRecords(safeParse(session.messages, []));
    const character = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
    if (messages[0]?.role === 'system' && await isRowBuilt(character.campaign_id)) {
      messages[0] = { ...messages[0], content: await refreshChapterBlock(messages[0].content, character.campaign_id, { voices: [0] }) };
    }
    const roster = downtimePath === 'full'
      ? await downtimeRoster(session.character_id, character.campaign_id)
      : [];

    // Count player actions (user messages after the initial opening prompt)
    const playerActionCount = messages.filter((m, i) => m.role === 'user' && i > 1).length;

    // If no player actions were taken, end session with no rewards
    if (playerActionCount === 0) {
      // A downtime choice is honoured even when nothing was played.
      let downtimeEnd = null;
      if (downtimePath !== 'clean') {
        const downtime = await runDowntimeStage(sessionId, {
          characterId: session.character_id, campaignId: character.campaign_id, downtimeChoice, roster,
        });
        // A flashback character stays on its own date, as below.
        const startDay = session.game_start_day || character.game_day || 1;
        const startYear = session.game_start_year || character.game_year || 1492;
        const flashback = endedInFlashback({
          startDay, startYear, clock: await getClock(character.campaign_id),
          clockGapAtStart: safeParse(session.session_config, {}).clockGapAtStart,
          downtimeDays: downtime.daysAdvanced,
        });
        if (flashback) {
          await dbRun('UPDATE characters SET game_day = ?, game_year = ? WHERE id = ?',
            [startDay, startYear, session.character_id]);
        }
        // Otherwise the clock's forward-only mirror has moved the character.
        const ch = await dbGet('SELECT game_day, game_year FROM characters WHERE id = ?', [session.character_id]);
        const date = { day: ch.game_day ?? startDay, year: ch.game_year ?? startYear };
        await dbRun('UPDATE dm_sessions SET game_end_day = ?, game_end_year = ? WHERE id = ?',
          [date.day, date.year, sessionId]);
        downtimeEnd = {
          daysElapsed: flashback ? 0 : (downtime.daysAdvanced || 0),
          newGameDate: dayToDate(date.day, date.year),
        };
      }
      await dbRun(`
        UPDATE dm_sessions
        SET status = 'completed', summary = ?, rewards = ?, hp_change = ?,
            end_time = datetime('now')
        WHERE id = ?
      `, ['The adventure ended before it truly began.', JSON.stringify({ xp: 0, gold: { cp: 0, sp: 0, gp: 0 }, loot: null }), 0, sessionId]);
      if (character?.campaign_id) await syncLedger(character.campaign_id).catch((e) => console.error('[recall] capture failed:', e.message));

      return res.json({
        success: true,
        summary: 'The adventure ended before it truly began.',
        rewards: { xp: 0, gold: { cp: 0, sp: 0, gp: 0 }, loot: null },
        hpChange: 0,
        analysis: { combat: 0, exploration: 0, roleplay: 0, risk: 0, success: 0 },
        ...(downtimeEnd || {})
      });
    }

    // Calculate session duration in hours
    const startTime = new Date(session.start_time);
    const endTime = new Date();
    const durationHours = (endTime - startTime) / (1000 * 60 * 60);

    // Generate summary and rewards analysis from the AI
    let summary = '';
    let rewardsAnalysis = null;

    const inventory = safeParse(character.inventory, []);
    const inventoryList = inventory.map(i => `${i.name}${i.quantity > 1 ? ` (x${i.quantity})` : ''}`).join(', ');

    try {
      const analysisPrompt = buildAnalysisPrompt(
        inventoryList,
        `${character.gold_gp || 0} gp, ${character.gold_sp || 0} sp, ${character.gold_cp || 0} cp`
      );

      const systemMessage = messages.find(m => m.role === 'system');
      const systemPrompt = systemMessage?.content || '';
      const analysisMessages = [
        ...messages.filter(m => m.role !== 'system'),
        { role: 'user', content: analysisPrompt }
      ];
      const analysisResponse = await loggedChat(
        { call_purpose: 'dm_session_analysis', prompt_builder: 'dmSession_route',
          session_id: parseInt(req.params.sessionId) },
        systemPrompt, analysisMessages, 3, 'extraction'
      );

      ({ summary, rewardsAnalysis } = parseAnalysisResponse(analysisResponse));
    } catch (e) {
      console.error('Could not generate analysis:', e);
      summary = 'The adventure concluded.';
      rewardsAnalysis = { combat: 0, exploration: 0, quests: 0, discovery: 0, social: 0, danger: 0, inventoryChanges: null };
    }
    // The model lists everything the session changed; play applied most of it already (audit W1).
    const inventoryChanges = await reconcileInventoryChanges(sessionId, rewardsAnalysis.inventoryChanges).catch((err) => {
      console.error('[holdings] session-end check failed, nothing applied:', err.message);
      return null;
    });

    // The orchestrator runs: experience (the session's log, paid once) → downtime → domains (stub) →
    // digest (stub) → deferred sweep. It is idempotent via session_end_runs.
    //
    // The route's AI analysis above (summary, rewardsAnalysis) feeds the session summary and the
    // session's events. It has no part in what is earned.
    const orchResult = await endSession(sessionId, {
      characterId: session.character_id,
      campaignId: character.campaign_id,
      downtimeChoice,
      roster,
    });

    // What the session earned, read back in the DM's voice over the record of it. Gold and loot are
    // found in play, never given here.
    const account = orchResult.xp?.account || null;
    const told = account ? await tellAccount(account, {
      ask: (system, prompt) => loggedChat(
        { call_purpose: 'session_reckoning', prompt_builder: 'experienceTellService', session_id: parseInt(sessionId), character_id: character.id, campaign_id: character.campaign_id },
        system, [{ role: 'user', content: prompt }], 2, 'dm', 1200, false, { sessionId, purpose: 'session_reckoning', effort: 'low' }),
      strip: stripMarkers,
      check: (text) => withoutGuesses(text, { characterId: character.id, given: plainAccount(account) }),
    }) : null;
    const rewards = {
      xp: orchResult.xp?.xpAwarded || 0,
      gold: { cp: 0, sp: 0, gp: 0 },
      loot: null,
      account,
      telling: told?.text || 'What you did is written down, but it could not be reckoned up just now. It will be when you next sit down to play. Nothing is lost.',
      held: !account,
      downtime: orchResult.downtime || null,
    };

    // Phase 3.2 — the session-end HP heuristic is retired. HP is now applied
    // per-turn from [HP_CHANGE] markers (characterHpService), so running
    // calculateHPChange here as well would subtract a second, invented amount
    // of damage on top of the damage that actually happened during play.
    //
    // calculateHPChange itself stays exported in dmSessionService; it is simply
    // no longer called. It derived damage from an LLM 0-10 "combat" score and
    // carried a known bug where the quests branch discarded the damage branch.
    const hpChange = 0;
    // Phase 1 (v1.0.188) — session-end time is MEASURED, not invented.
    // [TIME_ADVANCE] and [REST] markers moved the world clock during play
    // and accumulated the session's own elapsed hours on session_config;
    // the span below is computed from those facts (restTimeService).
    // calculateGameTimeAdvance — days derived from XP-analysis scores —
    // is retired. A session whose DM never marked time advances 0 days:
    // time that didn't pass in the fiction didn't pass.
    const endCfg = safeParse(session.session_config, {});
    const elapsedHours = Number(endCfg.elapsedHours) || 0;
    let daysElapsed = 0;
    // True only when the shared world clock itself moved over the session
    // (not a flashback, which advances the character's own date but leaves
    // the world clock put). Gates the scene-evolution tick below.
    let worldClockAdvanced = false;

    // Advance game date
    const currentGameDay = session.game_start_day || character.game_day || 1;
    const currentGameYear = session.game_start_year || character.game_year || 1492;
    // The clock already stands where the markers left it (Phase 0 synced
    // it to the session's start date at /start). The explicit UPDATE below
    // stamps the final date onto the session character; scheduleService's
    // mirror already covered the campaign's other characters on each
    // in-session advance.
    let newGameDate;
    try {
      const cid = character.campaign_id ?? null;
      const clkBefore = await getClock(cid);
      const isFlashback = endedInFlashback({
        startDay: currentGameDay, startYear: currentGameYear, clock: clkBefore,
        clockGapAtStart: endCfg.clockGapAtStart, downtimeDays: orchResult.downtime?.daysAdvanced,
      });
      if (!isFlashback) {
        daysElapsed = sessionEndDays({ startDay: currentGameDay, startYear: currentGameYear, clockDayOfYear: clkBefore.dayOfYear, clockYear: clkBefore.year });
        worldClockAdvanced = daysElapsed > 0;
        // The character's date never moves backward: if the clock somehow
        // ends behind the session's start (an unsynced clock — /start's
        // sync normally prevents this), the session's own date stands.
        const clockAtOrAhead = clkBefore.year > currentGameYear ||
          (clkBefore.year === currentGameYear && clkBefore.dayOfYear >= currentGameDay);
        newGameDate = clockAtOrAhead
          ? { day: clkBefore.dayOfYear, year: clkBefore.year }
          : { day: currentGameDay, year: currentGameYear };
      } else {
        // Flashback session: the world clock stays put; the character's
        // date advances by the session's own accumulated elapsed time.
        daysElapsed = sessionEndDays({ flashback: true, elapsedHours });
        newGameDate = advanceTime(currentGameDay, currentGameYear, daysElapsed);
      }
    } catch (e) {
      console.warn('[clock] session-end elapsed computation failed, falling back to session elapsed time:', e.message);
      daysElapsed = Math.max(1, Math.ceil(elapsedHours / 24));
      newGameDate = advanceTime(currentGameDay, currentGameYear, daysElapsed);
    }

    await dbRun('UPDATE characters SET game_day = ?, game_year = ? WHERE id = ?',
      [newGameDate.day, newGameDate.year, session.character_id]);

    // ─────────── PHASE 4: THE WORLD MOVES WITH IN-GAME TIME ───────────
    // The living-world tick used to run only when someone pressed a button —
    // a debug endpoint, or the meta-game "advance time" control. That made the
    // world's motion an out-of-character chore, and a player who never touched
    // those screens played in a world frozen since session one.
    //
    // Session end is the right driver: it is the one moment the campaign clock
    // moves a meaningful amount, and `daysElapsed` above is exactly the amount
    // it moved. Ticking here means the world advances by the same span the
    // adventure consumed, with no UI involvement at all.
    //
    // ORDERING IS LOAD-BEARING: this must run AFTER the clock advance
    // above. Since Phase 0 the tick reads the unified world_clock
    // (scheduleService.getClock) for weather, world events, mail,
    // consequences, notoriety, merchant orders and base threats.
    // Ticking before the write would advance the world against the day the
    // session STARTED on, so every deadline would resolve one session late.
    //
    // Gated on FEATURE_FLAGS.LIVING_WORLD_TICK. The tick self-guards too and
    // returns its full result shape when disabled; the check here is so a
    // disabled world costs nothing rather than paying for a no-op call.
    let worldTick = null;
    if (FEATURE_FLAGS.LIVING_WORLD_TICK && character.campaign_id && daysElapsed > 0) {
      try {
        worldTick = await processLivingWorldTick(character.campaign_id, daysElapsed);

        const failedSteps = (worldTick.step_statuses || []).filter(s => s.status === 'failed');
        console.log(
          `[living-world] session ${sessionId}: ticked ${daysElapsed} day(s) — ` +
          `${worldTick.faction_results?.length || 0} faction goal(s), ` +
          `${worldTick.spawned_events?.length || 0} event(s) spawned, ` +
          `${failedSteps.length} step(s) failed`
        );

        // Feed the outcomes into the next session's prompt. Only the world
        // events spawned here need it — every other subsystem the tick touches
        // queues its own entries. See queueTickHighlights.
        const queued = await queueTickHighlights(
          character.campaign_id, session.character_id, worldTick
        );
        if (queued.queued > 0) {
          console.log(`[living-world] queued ${queued.queued} narrative item(s) for the next session`);
        }
      } catch (e) {
        // A world that failed to advance is a strictly better outcome than a
        // session that failed to end. The turn's rewards, chronicle and game
        // date are all still recorded below.
        console.error('[living-world] tick failed at session end (non-fatal):', e?.message);
      }
    }

    // Scene evolution, tick trigger (locked time-evolution design,
    // 2026-11-03): a world-clock advance evaluates every scene in the
    // campaign. tickEvolution writes nothing and creates no news; it
    // returns candidates whose band has been crossed. Application stays
    // DM-proposed ([EVOLVE_PLACE]). The candidates are reported in the
    // response as `sceneEvolution`; nothing consumes them yet (the
    // evolution → DM prompt wiring is post-MVP). Not gated on
    // LIVING_WORLD_TICK, by the design's own note in timeEvolutionService.
    // Runs after the clock advance above, against the clock where the
    // session left it. Non-fatal, like the tick.
    let sceneEvolution = null;
    if (worldClockAdvanced && character.campaign_id) {
      try {
        const clk = await getClock(character.campaign_id);
        const evo = await tickEvolution(character.campaign_id, { currentWorldDay: clk.day, currentYear: clk.year });
        sceneEvolution = {
          worldDay: clk.day,
          candidates: (evo.candidates || []).map(c => ({
            sceneId: c.sceneId, name: c.name, band: c.band, lastBand: c.lastBand,
            elapsedYears: c.elapsedYears,
          })),
        };
        if (sceneEvolution.candidates.length > 0) {
          console.log(`[time-evolution] session ${sessionId}: ${sceneEvolution.candidates.length} scene evolution candidate(s)`);
        }
      } catch (e) {
        console.error('[time-evolution] scene evolution tick failed at session end (non-fatal):', e?.message);
      }
    }

    // Campaign play slice: a chapter the clock ended moves on at session end. One
    // that reached its own exit waits for the player. The news the player has not
    // heard yet is queued for the next session.
    let chapterAtEnd = null;
    if (await isRowBuilt(character.campaign_id)) {
      try {
        const chapter = await currentChapter(character.campaign_id);
        if (chapter?.exit_reason === 'consequence') {
          const news = await takeClockNews(character.campaign_id);
          chapterAtEnd = await advanceChapter(character.campaign_id, { by: 'session_end' });
          if (news.length) {
            const { addToQueue } = await import('../services/narrativeQueueService.js');
            await addToQueue({ campaign_id: character.campaign_id, character_id: session.character_id, event_type: 'rumor_heard', title: 'What came of it', description: news.join(' ') });
          }
        }
      } catch (e) {
        console.error('[chapter] session-end advance failed (non-fatal):', e?.message);
      }
    }

    // v1.0 (2026-10-19): Deferred sweep is now handled by the session-end
    // orchestrator (endSession → sweep stage). Removed the inline sweep here
    // to avoid double-running. The orchestrator's sweep is idempotent.

    // Extract campaign notes
    let extractedNotes = '';
    try {
      if (playerActionCount > 0) {
        const extractionPrompt = buildNotesExtractionPrompt();
        const systemMessage = messages.find(m => m.role === 'system');
        const systemPrompt = systemMessage?.content || '';
        const notesResponse = await loggedChat(
          { call_purpose: 'dm_session_notes_extract', prompt_builder: 'dmSession_route',
            session_id: parseInt(req.params.sessionId) },
          systemPrompt,
          [
            ...messages.filter(m => m.role !== 'system'),
            { role: 'user', content: extractionPrompt }
          ],
          3, 'extraction'
        );

        extractedNotes = notesResponse.trim();

        if (extractedNotes && extractedNotes.length > 20) {
          await appendCampaignNotes(
            session.character_id, character.campaign_notes || '',
            extractedNotes, session.title, currentGameDay, currentGameYear
          );
        }
      }
    } catch (e) {
      console.error('Could not extract campaign notes:', e);
    }

    // Extract NPCs
    let extractedNpcs = [];
    try {
      if (playerActionCount > 0) {
        const npcExtractionPrompt = buildNpcExtractionPrompt();
        const systemMessage = messages.find(m => m.role === 'system');
        const systemPrompt = systemMessage?.content || '';
        const npcResponse = await loggedChat(
          { call_purpose: 'dm_session_npc_extract', prompt_builder: 'dmSession_route',
            session_id: parseInt(req.params.sessionId) },
          systemPrompt,
          [
            ...messages.filter(m => m.role !== 'system'),
            { role: 'user', content: npcExtractionPrompt }
          ],
          3, 'extraction'
        );

        extractedNpcs = await saveExtractedNpcs(npcResponse, session.title, session.character_id);
      }
    } catch (e) {
      console.error('Could not extract NPCs:', e);
    }

    // Extract character personality memories
    try {
      if (playerActionCount > 0) {
        const memoryPrompt = buildMemoryExtractionPrompt(character.character_memories || '');
        const systemMessage = messages.find(m => m.role === 'system');
        const systemPrompt = systemMessage?.content || '';
        const memoryResponse = await loggedChat(
          { call_purpose: 'dm_session_memory_extract', prompt_builder: 'dmSession_route',
            session_id: parseInt(req.params.sessionId),
            character_id: character?.id },
          systemPrompt,
          [
            ...messages.filter(m => m.role !== 'system'),
            { role: 'user', content: memoryPrompt }
          ],
          3, 'extraction'
        );

        const trimmedMemory = memoryResponse.trim();
        if (trimmedMemory && !trimmedMemory.includes('NO_NEW_MEMORIES') && trimmedMemory.length > 10) {
          await updateCharacterMemories(
            session.character_id,
            character.character_memories || '',
            trimmedMemory
          );
          console.log('📝 Character memories extracted and saved');
        }
      }
    } catch (e) {
      console.error('Could not extract character memories:', e);
    }

    // Track used NPC names
    try {
      await extractAndTrackUsedNames(messages, session.character_id);
    } catch (e) {
      console.error('Error extracting used names:', e);
    }

    // Emit gameplay events for quest/companion systems
    try {
      await emitSessionEvents(
        session.character_id, character.campaign_id,
        rewardsAnalysis, extractedNotes, extractedNpcs
      );
      await emitSessionEndedEvent(session, character, summary, messages);
    } catch (e) {
      console.error('Error emitting session events:', e);
    }

    // Generate story chronicle (structured session summary + canon facts)
    try {
      const chronicleResult = await generateSessionChronicle(parseInt(sessionId));
      if (chronicleResult) {
        console.log(`Story chronicle generated: session #${chronicleResult.sessionNumber}, ${chronicleResult.factsExtracted} facts extracted`);
      }
    } catch (e) {
      console.error('Error generating story chronicle:', e);
    }

    // Phase 4 — compress whatever just aged out of the verbatim window.
    //
    // Must run AFTER generateSessionChronicle: this session's chronicle is what
    // pushes the oldest one out of the window, so rolling first would leave the
    // campaign permanently one session behind.
    //
    // Cheap in the common case — it reads two counts and returns without an
    // LLM call unless a chronicle actually aged out, which for a 10-session
    // window means at most once per session and never at all before session 11.
    try {
      if (character.campaign_id) {
        const rollup = await rollUpOldChronicles(character.campaign_id, session.character_id);
        if (rollup.rolled) {
          console.log(
            `[chronicle] rolled ${rollup.newlyRolled} session(s) into the campaign summary ` +
            `(now covering 1-${rollup.throughSession})`
          );
        }
      }
    } catch (e) {
      // Losing a rollup costs prompt fidelity next session, not data — the
      // chronicles themselves are untouched and the next roll retries.
      console.error('Error rolling up chronicles (non-fatal):', e?.message);
    }

    // (Old prelude completion hook removed in v1.0.44 — the origin-story
    // system is gone. The prelude-forward creator's transition is handled
    // by its own [PRELUDE_END] marker in Phase 5, not this code path.)

    // Update the session
    await dbRun(`
      UPDATE dm_sessions
      SET status = 'completed', summary = ?, rewards = ?, hp_change = ?,
          end_time = datetime('now'), game_end_day = ?, game_end_year = ?
      WHERE id = ?
    `, [summary, JSON.stringify(rewards), hpChange, newGameDate.day, newGameDate.year, sessionId]);
    if (character?.campaign_id) await syncLedger(character.campaign_id).catch((e) => console.error('[recall] capture failed:', e.message));
    await agreementsTold(session.character_id).catch((e) => console.error('[table] agreements not marked:', e.message));

    // Playtest session-end summary — walks the FULL transcript (not the
    // possibly-compacted LLM-facing messages) so totals reflect the whole
    // session, not just the post-compaction tail. Falls back to messages
    // for sessions that pre-date the transcript column.
    try {
      let walkable;
      try {
        const tr = await getTranscript(parseInt(sessionId));
        walkable = tr.length > 0 ? tr : messages;
      } catch {
        walkable = messages;
      }
      const allTurns = walkable.filter(m => m.role === 'assistant');
      const totals = {
        markers_emitted: 0,
        markers_malformed: 0,
        rule_violations: 0,
        corrections_queued: 0,
        corrections_consumed: 0
      };
      for (const turn of allTurns) {
        const text = typeof turn.content === 'string' ? turn.content : '';
        const { failures, validByKey } = validateDmMarkers(text);
        const validCount = Object.values(validByKey).reduce((s, a) => s + a.length, 0);
        const { violations } = verifyDmResponse(text);
        totals.markers_emitted += validCount + failures.length;
        totals.markers_malformed += failures.length;
        totals.rule_violations += violations.length;
        if (failures.length + violations.length > 0) totals.corrections_queued += 1;
      }
      // corrections_consumed — count turns where a previous turn had emitted a
      // correction-worthy issue and the next turn was clean. Approximation: if
      // turn N was malformed and turn N+1 was clean, count as consumed.
      for (let i = 0; i < allTurns.length - 1; i++) {
        const a = typeof allTurns[i].content === 'string' ? allTurns[i].content : '';
        const b = typeof allTurns[i+1].content === 'string' ? allTurns[i+1].content : '';
        const aHadIssue = validateDmMarkers(a).failures.length + verifyDmResponse(a).violations.length > 0;
        const bClean = validateDmMarkers(b).failures.length + verifyDmResponse(b).violations.length === 0;
        if (aHadIssue && bClean) totals.corrections_consumed += 1;
      }
      const firstSystemTurn = messages.find(m => m.role === 'system');
      const firstPromptChars = firstSystemTurn?.content?.length;
      playtestLogSessionEnd({
        sessionId: parseInt(sessionId),
        sessionType: 'dm',
        characterName: character?.nickname || character?.name || null,
        totalTurns: allTurns.length,
        startTimestamp: session.start_time,
        totals,
        firstPromptChars,
        lastPromptChars: firstPromptChars,  // system prompt is sticky for DM sessions
        notes: [`Reward summary: ${summary?.slice(0, 80) || '(none)'}…`]
      });
    } catch (logErr) {
      console.error('[playtest] session-end summary failed (non-fatal):', logErr.message);
    }

    res.json({
      success: true,
      summary,
      rewards,
      hpChange,
      // Only what play has not already applied (audit W1); the client applies this list.
      analysis: { ...rewardsAnalysis, inventoryChanges },
      daysElapsed,
      newGameDate: dayToDate(newGameDate.day, newGameDate.year),
      npcsExtracted: extractedNpcs.length > 0 ? extractedNpcs : undefined,
      // Phase 4 — what the world did while the session ran. Undefined when the
      // tick is disabled or no in-game time passed.
      worldTick: worldTick
        ? {
            daysElapsed,
            factionGoalsAdvanced: worldTick.faction_results?.length || 0,
            eventsSpawned: worldTick.spawned_events?.length || 0,
            effectsExpired: worldTick.effects_expired || 0,
            failedSteps: (worldTick.step_statuses || [])
              .filter(s => s.status === 'failed')
              .map(s => s.step)
          }
        : undefined,
      // Scene-evolution candidates from the world-clock advance (G-7).
      // Undefined when the world clock did not move or the character has
      // no campaign.
      sceneEvolution: sceneEvolution || undefined,
      chapterAdvanced: chapterAtEnd?.success ? chapterAtEnd : undefined
    });

    // Phase 2.3b — snapshot the campaign after the session is safely recorded.
    //
    // Deliberately AFTER res.json and deliberately not awaited: pulling the
    // database down is multi-megabyte work that grows with the campaign, and
    // holding the response open for it would make every session end feel
    // broken. A backup failure is logged, never surfaced — the session already
    // succeeded, and failing the request over a backup would be worse than the
    // missing backup.
    if (FEATURE_FLAGS.SESSION_END_BACKUP) {
      import('../scripts/backup.js')
        .then(({ main: runBackup }) => runBackup())
        .catch(err => console.error('[backup] session-end backup failed (non-fatal):', err?.message));
    }

    // P1-D: prune old ai_call_log content (fire-and-forget, non-fatal). The
    // log stores full prompts per call and grows quadratically within a
    // session; without pruning, backups get progressively more expensive.
    // Runs after res.json like the backup above — never delays session end.
    pruneAiCallLog().catch(err =>
      console.error('[aiCallLogger] session-end prune failed (non-fatal):', err?.message)
    );
  } catch (error) {
    handleServerError(res, error, 'end DM session');
  }
});

// Apply inventory changes from session wrap-up
router.post('/:sessionId/apply-inventory', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;
    // What was gained is not applied here (loot-systems-review): it was given in play, or it was not found.
    const { consumed, goldSpent } = req.body;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const character = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
    if (!character) {
      return res.status(404).json({ error: 'Character not found' });
    }
    // Counted once, and kept on the session: the after-session page shows it, and can put it back.
    if (safeParse(session.rewards, {})?.counted) return res.status(409).json({ error: 'What was used is counted already.' });

    let inventory = safeParse(character.inventory, []);
    const changes = [];
    const used = [];

    // Process consumed items
    if (consumed && consumed.length > 0) {
      for (const itemStr of consumed) {
        const { name: itemName, quantity } = parseItemEntry(itemStr);

        // The item by its own name, else the one whose words match it whole:
        // "ring" is not a "string" (audit W2).
        const byLikeness = (n) => inventory.findIndex(i => likeness(i.name, itemName) === n);
        const itemIndex = byLikeness(2) !== -1 ? byLikeness(2) : byLikeness(1);

        if (itemIndex !== -1) {
          const item = inventory[itemIndex];
          used.push({ ...item, quantity: Math.min(quantity, Number(item.quantity) || 1) });
          if (item.quantity && item.quantity > quantity) {
            item.quantity -= quantity;
            changes.push(`Used ${quantity}x ${item.name}`);
          } else {
            inventory.splice(itemIndex, 1);
            changes.push(`Used ${item.name}`);
          }
        }
      }
    }

    // Process gold spent
    let newGp = character.gold_gp || 0;
    let newSp = character.gold_sp || 0;
    let newCp = character.gold_cp || 0;

    let spentCp = 0;
    if (goldSpent) {
      // Convert everything to copper for easier math
      let totalCopper = (newGp * 100) + (newSp * 10) + newCp;
      const heldCopper = totalCopper;
      const spentCopper = ((goldSpent.gp || 0) * 100) + ((goldSpent.sp || 0) * 10) + (goldSpent.cp || 0);
      totalCopper = Math.max(0, totalCopper - spentCopper);
      spentCp = heldCopper - totalCopper;

      // Convert back
      newGp = Math.floor(totalCopper / 100);
      totalCopper %= 100;
      newSp = Math.floor(totalCopper / 10);
      newCp = totalCopper % 10;

      if (spentCopper > 0) {
        changes.push(`Spent ${goldSpent.gp || 0}gp ${goldSpent.sp || 0}sp ${goldSpent.cp || 0}cp`);
      }
    }

    // Update character
    await dbRun(`
      UPDATE characters
      SET inventory = ?, gold_gp = ?, gold_sp = ?, gold_cp = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [JSON.stringify(inventory), newGp, newSp, newCp, character.id]);
    if (changes.length) {
      await dbRun("UPDATE dm_sessions SET rewards = json_set(COALESCE(rewards, '{}'), '$.counted', json(?)) WHERE id = ?", [JSON.stringify({ changes, used, spentCp }), sessionId]);
    }

    res.json({
      success: true,
      changes,
      newInventory: inventory,
      newGold: { gp: newGp, sp: newSp, cp: newCp }
    });
  } catch (error) {
    handleServerError(res, error, 'apply inventory changes');
  }
});

// Resume a paused session
router.post('/:sessionId/resume', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'paused') {
      return res.status(400).json({ error: 'Session is not paused' });
    }

    // A dead character's session opens only so that it can be ended (audit W5):
    // no recap is written, and the message route takes no turn.
    if (await deadCharacter(session.character_id)) {
      await dbRun("UPDATE dm_sessions SET status = 'active' WHERE id = ?", [sessionId]);
      return res.json({ success: true, characterDead: true, recap: null });
    }

    // Get character and check for pending downtime narratives
    const character = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
    let pendingNarratives = [];
    let downtimeContext = '';
    try {
      pendingNarratives = safeParse(character.pending_downtime_narratives, []);
      if (pendingNarratives.length > 0) {
        // Build downtime context to inject into the system prompt
        const narrativeDescriptions = pendingNarratives.map(event => {
          let desc = `- ${event.activityName} (${event.duration}): ${event.result}`;
          if (event.details?.events && event.details.events.length > 0) {
            desc += ` (${event.details.events.join(', ')})`;
          }
          return desc;
        });
        downtimeContext = `\n\nRECENT DOWNTIME (since last session):\nThe character completed these activities while the adventure was paused. Acknowledge this naturally when the adventure continues:\n${narrativeDescriptions.join('\n')}\n`;
      }
    } catch (e) {
      pendingNarratives = [];
    }

    let messages = safeParse(session.messages, []);

    // If there are pending narratives, update the system prompt to include them
    if (pendingNarratives.length > 0) {
      const systemMessageIndex = messages.findIndex(m => m.role === 'system');
      if (systemMessageIndex !== -1) {
        // Append downtime context to the system prompt
        messages[systemMessageIndex].content += downtimeContext;
        // Save updated messages
        await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(messages), sessionId]);
      }
      // Clear the pending narratives
      await dbRun(`
        UPDATE characters
        SET pending_downtime_narratives = '[]'
        WHERE id = ?
      `, [character.id]);
    }

    // gameplay-systems-review GQ9: the recap is the meeting's (tableTalkService), told fresh from what
    // the player was shown. Here play is taken up where the meeting agreed. Where they left off needs no
    // new words; somewhere else, or days later, the DM sets the scene.
    let opening = null;
    const meeting = await dbGet("SELECT id, agreed_json FROM table_talks WHERE session_id = ? AND kind = 'before_play' AND state = 'closed' AND closed_by IN ('sounds_good', 'talked') ORDER BY id DESC LIMIT 1", [sessionId]);
    const agreed = safeParse(meeting?.agreed_json, null);
    if (movedOn(agreed) && !agreed.used) {
      try {
        const system = messages.find((m) => m.role === 'system')?.content || '';
        const fresh = await isRowBuilt(character.campaign_id) ? await refreshChapterBlock(system, character.campaign_id) : system;
        const directive = `[PICKING UP: ${agreedWords(agreed)} The party is now where the record says. Set the scene there in two short paragraphs, as the story, and hand it to the player. Go over nothing that was already played. Write no markers.]`;
        const r = await llm.continueSession(await refreshVitals(fresh, session.character_id, { sessionId: Number(sessionId) }), messages, directive, 'dm', { sessionId: Number(sessionId), purpose: 'pick_up', ...(voiceFor('dm') === 'kimi' ? { effort: 'low' } : {}) });
        opening = stripMarkers(r.response);
        messages = [...messages, { role: 'user', content: directive }, { role: 'assistant', content: r.response }];
        await ensurePlayLog(session);
        await appendPlayLog(sessionId, [{ role: 'assistant', content: opening }]);
        await appendToTranscript(Number(sessionId), [{ role: 'assistant', content: r.response }]).catch(() => {});
        await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(messages), sessionId]);
        await dbRun("UPDATE table_talks SET agreed_json = json_set(agreed_json, '$.used', json('true')) WHERE id = ?", [meeting.id]);
      } catch (e) {
        if (/^LOCAL_MODEL_/.test(e.message)) return res.status(503).json({ error: "Your Dungeon Master isn't ready", message: `${e.message.replace(/^LOCAL_MODEL_[A-Z]+: /, '')} Try again in a moment.`, retryable: true });
        throw e;
      }
    }

    // Update session status to active
    await dbRun(`
      UPDATE dm_sessions
      SET status = 'active', last_played_at = datetime('now')
      WHERE id = ?
    `, [sessionId]);

    res.json({
      success: true,
      message: 'Adventure resumed. Continue where you left off!',
      opening,
      downtimeAcknowledged: pendingNarratives.length > 0 ? pendingNarratives.length : 0
    });
  } catch (error) {
    handleServerError(res, error, 'resume session');
  }
});

// Pause a session - saves state for later
router.post('/:sessionId/pause', async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'active') {
      return res.status(400).json({ error: 'Session is not active' });
    }

    // Update session status to paused
    await dbRun(`
      UPDATE dm_sessions
      SET status = 'paused'
      WHERE id = ?
    `, [sessionId]);

    res.json({
      success: true,
      message: 'Adventure paused. You can return to continue where you left off.'
    });
  } catch (error) {
    handleServerError(res, error, 'pause session');
  }
});

// Put away a session nobody has played in yet
router.post('/:sessionId/abort', async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'active' && session.status !== 'paused') {
      return res.status(400).json({ error: 'Session is not active or paused' });
    }

    // No retcons (GQ3, Zach 2026-12-26): a session that was played is on record, and what it
    // did has been done. Only one in which the player has said nothing can be put away unplayed.
    if (displayMessages(session).some((m) => m.role === 'user')) {
      return res.status(409).json({ error: 'You have played this one, and what happened stands. Pause it to come back later, or end the session.' });
    }
    await deleteSession(sessionId);

    res.json({ success: true, message: 'Put away before it began. Nothing had happened yet.' });
  } catch (error) {
    handleServerError(res, error, 'abort session');
  }
});

// Claim rewards from a completed session
router.post('/:sessionId/claim', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'completed') {
      return res.status(400).json({ error: 'Session is not completed' });
    }

    if (session.rewards_claimed) {
      return res.status(400).json({ error: 'Rewards already claimed' });
    }

    // Take the claim atomically, so two concurrent claims cannot both pay out.
    const taken = await dbRun('UPDATE dm_sessions SET rewards_claimed = 1 WHERE id = ? AND rewards_claimed = 0', [sessionId]);
    if (taken.changes !== 1) {
      return res.status(400).json({ error: 'Rewards already claimed' });
    }

    let paid = false;
    try {
      const character = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);
      const rewards = safeParse(session.rewards, {});

      // Apply rewards to character.
      // No experience is paid here, to anybody: session end paid it all (xpService.payExperience).
      // rewards.xp and rewards.account are the record of that, for the page and the history.
      const updates = {
        gold_cp: character.gold_cp + (rewards.gold?.cp || 0),
        gold_sp: character.gold_sp + (rewards.gold?.sp || 0),
        gold_gp: character.gold_gp + (rewards.gold?.gp || 0),
        // Phase 3.2 — floor removed. This clamps to [0, max_hp], not [1, max_hp]:
        // the old Math.max(1, ...) was not an edge-case guard, it was the reason
        // the player character could never reach 0 HP. session.hp_change is 0 for
        // sessions run after Phase 3.2, so in practice this now preserves the HP
        // that per-turn markers already wrote.
        current_hp: Math.max(0, Math.min(character.max_hp, character.current_hp + (session.hp_change || 0)))
      };

      const inventory = safeParse(character.inventory, []);

      // Update location if specified
      const newLocation = session.new_location || character.current_location;
      const newQuest = session.new_quest || character.current_quest;

      // Update character
      await dbRun(`
        UPDATE characters
        SET gold_cp = ?, gold_sp = ?, gold_gp = ?,
            current_hp = ?, inventory = ?, current_location = ?, current_quest = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [
        updates.gold_cp,
        updates.gold_sp,
        updates.gold_gp,
        updates.current_hp,
        JSON.stringify(inventory),
        newLocation,
        newQuest,
        session.character_id
      ]);
      paid = true;

      const updatedCharacter = await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]);

      res.json({
        message: 'Session rewards claimed!',
        character: updatedCharacter,
        rewards,
        hpChange: session.hp_change
      });
    } catch (applyError) {
      // Release the claim for another try only if nothing was paid out yet —
      // once the character row is written, a second claim would pay it twice.
      if (!paid) await dbRun('UPDATE dm_sessions SET rewards_claimed = 0 WHERE id = ?', [sessionId]).catch(() => {});
      throw applyError;
    }
  } catch (error) {
    handleServerError(res, error, 'claim session rewards');
  }
});

// Delete a session
router.delete('/:sessionId', async (req, res) => {
  try {
    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [req.params.sessionId]);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    // The same fence as putting one away: a session that was played stays on record.
    if (displayMessages(session).some((m) => m.role === 'user')) return res.status(409).json({ error: 'You have played this one, and what happened stands.' });
    await deleteSession(req.params.sessionId);
    res.json({ success: true });
  } catch (error) {
    handleServerError(res, error, 'delete session');
  }
});

// Clear all session history for a character
router.delete('/character/:characterId/history', async (req, res) => {
  try {
    const { characterId } = req.params;

    // Taken off the list, not deleted: the DM's memory of a finished adventure
    // (chronicle, established facts, conversations) hangs on its session, and a
    // campaign still in play needs it (audit B7). An adventure still running or
    // with rewards unclaimed is not history yet.
    const result = await dbRun(`
      UPDATE dm_sessions SET history_cleared = 1
      WHERE character_id = ? AND status = 'completed' AND rewards_claimed = 1 AND history_cleared = 0
    `, [characterId]);

    res.json({ success: true, clearedCount: result.changes });
  } catch (error) {
    handleServerError(res, error, 'clear session history');
  }
});

// Extract NPCs from a past session (retroactive extraction)
router.post('/:sessionId/extract-npcs', requireSessionCampaign, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const messages = forRecords(safeParse(session.messages, []));
    if (messages.length < 3) {
      return res.json({ extracted: [], message: 'Session too short to extract NPCs' });
    }

    // The local model must be reachable, with its model installed.
    const llmStatus = await llm.checkStatus();
    if (!llmStatus.available) {
      return res.status(503).json({ error: "Your Dungeon Master isn't ready", details: llmStatus.error });
    }

    const npcExtractionPrompt = `List ALL named NPCs (non-player characters) who appeared in this session. For each NPC, provide their details in this EXACT format, one per line:

NPC: Name="Full Name" Race="Race" Gender="Male/Female/Other" Occupation="Their role or job" Location="Where encountered" Relationship="ally/neutral/enemy/unknown" Description="One sentence physical or personality description"

Rules:
- Only include NPCs with actual names (not "the guard" or "a merchant")
- Include NPCs who were just mentioned or referenced, not just those who spoke
- Use "unknown" for any field you're not sure about
- Do not include the player characters
- Include ALL named characters, even minor ones

If no named NPCs appeared, respond with: NO_NPCS`;

    const systemMessage = messages.find(m => m.role === 'system');
    const systemPrompt = systemMessage?.content || '';
    const npcMessages = [
      ...messages.filter(m => m.role !== 'system'),
      { role: 'user', content: npcExtractionPrompt }
    ];
    const npcResponse = await loggedChat(
      { call_purpose: 'dm_session_npc_codex_extract', prompt_builder: 'dmSession_route',
        session_id: parseInt(req.params.sessionId) },
      systemPrompt, npcMessages, 3, 'extraction'
    );

    const extractedNpcs = [];

    // Parse the NPC response
    if (npcResponse && !npcResponse.includes('NO_NPCS')) {
      const npcLines = npcResponse.split('\n').filter(line => line.startsWith('NPC:'));

      for (const line of npcLines) {
        // Parse the structured format
        const parseField = (fieldName) => {
          const match = line.match(new RegExp(`${fieldName}="([^"]+)"`));
          return match ? match[1] : null;
        };

        const name = parseField('Name');
        if (!name || name.toLowerCase() === 'unknown') continue;

        const race = parseField('Race') || 'Human';
        const gender = parseField('Gender');
        const occupation = parseField('Occupation');
        const location = parseField('Location');
        const relationship = parseField('Relationship') || 'neutral';
        const description = parseField('Description');

        // Check if NPC already exists
        const existing = await dbGet('SELECT id FROM npcs WHERE name = ?', [name]);
        if (existing) {
          // Update location if we have new info
          if (location && location !== 'unknown') {
            await dbRun(
              "UPDATE npcs SET current_location = ? WHERE id = ? AND (current_location IS NULL OR current_location = '')",
              [location, existing.id]
            );
          }
          extractedNpcs.push({ id: existing.id, name, race, occupation, existed: true });
          continue;
        }

        // Create the NPC
        const result = await dbRun(`
          INSERT INTO npcs (
            name, race, gender, occupation, current_location,
            relationship_to_party, campaign_availability,
            distinguishing_marks, background_notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          name,
          race !== 'unknown' ? race : 'Human',
          gender !== 'unknown' ? gender : null,
          occupation !== 'unknown' ? occupation : null,
          location !== 'unknown' ? location : null,
          relationship !== 'unknown' ? relationship : 'neutral',
          'available',
          description !== 'unknown' ? description : null,
          `First encountered in session: ${session.title}`
        ]);

        // World ID (item 3, Tier 0): best-effort at creation.
        try { await assignWorldId('npcs', result.lastInsertRowid); } catch (e) { console.error('[dmSession] world ID assignment failed:', e.message); }
        extractedNpcs.push({ id: Number(result.lastInsertRowid), name, race, occupation, existed: false });
      }
    }

    res.json({
      success: true,
      extracted: extractedNpcs,
      newCount: extractedNpcs.filter(n => !n.existed).length,
      existingCount: extractedNpcs.filter(n => n.existed).length
    });
  } catch (error) {
    handleServerError(res, error, 'extract NPCs from session');
  }
});

// Extract NPCs from ALL past sessions for a character
router.post('/character/:characterId/extract-all-npcs', async (req, res) => {
  try {
    const { characterId } = req.params;

    // Get all completed sessions for this character
    const sessions = await dbAll(`
      SELECT id, title FROM dm_sessions
      WHERE character_id = ? AND status = 'completed'
      ORDER BY created_at ASC
    `, [characterId]);

    if (sessions.length === 0) {
      return res.json({ success: true, message: 'No completed sessions found', totalExtracted: 0 });
    }

    const allExtracted = [];

    for (const session of sessions) {
      try {
        // Make internal call to extract NPCs
        const fullSession = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [session.id]);
        const messages = forRecords(safeParse(fullSession.messages, []));

        if (messages.length < 3) continue;

        const llmStatus = await llm.checkStatus();
        if (!llmStatus.available) continue;

        const npcExtractionPrompt = `List ALL named NPCs (non-player characters) who appeared in this session. For each NPC, provide their details in this EXACT format, one per line:

NPC: Name="Full Name" Race="Race" Gender="Male/Female/Other" Occupation="Their role or job" Location="Where encountered" Relationship="ally/neutral/enemy/unknown" Description="One sentence physical or personality description"

Rules:
- Only include NPCs with actual names (not "the guard" or "a merchant")
- Include NPCs who were just mentioned or referenced, not just those who spoke
- Use "unknown" for any field you're not sure about
- Do not include the player characters
- Include ALL named characters, even minor ones

If no named NPCs appeared, respond with: NO_NPCS`;

        const systemMessage = messages.find(m => m.role === 'system');
        const systemPrompt = systemMessage?.content || '';
        const npcMessages = [
          ...messages.filter(m => m.role !== 'system'),
          { role: 'user', content: npcExtractionPrompt }
        ];
        const npcResponse = await loggedChat(
          { call_purpose: 'dm_session_npc_extract_alt', prompt_builder: 'dmSession_route',
            session_id: parseInt(req.params.sessionId) },
          systemPrompt, npcMessages, 3, 'extraction'
        );

        if (npcResponse && !npcResponse.includes('NO_NPCS')) {
          const npcLines = npcResponse.split('\n').filter(line => line.startsWith('NPC:'));

          for (const line of npcLines) {
            const parseField = (fieldName) => {
              const match = line.match(new RegExp(`${fieldName}="([^"]+)"`));
              return match ? match[1] : null;
            };

            const name = parseField('Name');
            if (!name || name.toLowerCase() === 'unknown') continue;

            const race = parseField('Race') || 'Human';
            const gender = parseField('Gender');
            const occupation = parseField('Occupation');
            const location = parseField('Location');
            const relationship = parseField('Relationship') || 'neutral';
            const description = parseField('Description');

            const existing = await dbGet('SELECT id FROM npcs WHERE name = ?', [name]);
            if (existing) {
              if (location && location !== 'unknown') {
                await dbRun(
                  "UPDATE npcs SET current_location = ? WHERE id = ? AND (current_location IS NULL OR current_location = '')",
                  [location, existing.id]
                );
              }
              continue; // Skip duplicates in the results
            }

            const result = await dbRun(`
              INSERT INTO npcs (
                name, race, gender, occupation, current_location,
                relationship_to_party, campaign_availability,
                distinguishing_marks, background_notes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
              name,
              race !== 'unknown' ? race : 'Human',
              gender !== 'unknown' ? gender : null,
              occupation !== 'unknown' ? occupation : null,
              location !== 'unknown' ? location : null,
              relationship !== 'unknown' ? relationship : 'neutral',
              'available',
              description !== 'unknown' ? description : null,
              `First encountered in session: ${fullSession.title}`
            ]);

            // World ID (item 3, Tier 0): best-effort at creation.
            try { await assignWorldId('npcs', result.lastInsertRowid); } catch (e) { console.error('[dmSession] world ID assignment failed:', e.message); }
            allExtracted.push({ id: Number(result.lastInsertRowid), name, race, occupation, fromSession: session.title });
          }
        }
      } catch (e) {
        console.error(`Error extracting NPCs from session ${session.id}:`, e);
        // Continue with next session
      }
    }

    res.json({
      success: true,
      sessionsProcessed: sessions.length,
      totalExtracted: allExtracted.length,
      npcs: allExtracted
    });
  } catch (error) {
    handleServerError(res, error, 'extract NPCs from all sessions');
  }
});

export { pickSeasonalStartDay };
export default router;

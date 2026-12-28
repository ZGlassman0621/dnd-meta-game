import { dbAll, dbGet, dbRun } from '../database.js';
import * as npcRelationshipService from './npcRelationshipService.js';
import * as questService from './questService.js';
import { askAboutPromise, keepPromise } from './campaignLedgerService.js';
import { presence } from './campaignKnowledgeService.js';
import * as narrativeQueueService from './narrativeQueueService.js';
import { emit, GAME_EVENTS } from './eventEmitter.js';
import { registerHandler as registerMarkerHandler } from './markerPipeline.js';
import { registerThresholdConsumer } from './timeBoundedState.js';

/**
 * Consequence Service - Automated consequence processing
 *
 * Handles:
 * - Overdue promise detection and auto-breaking
 * - Quest deadline enforcement and escalation
 * - Consequence logging and narrative queue integration
 * - Weighted reputation ripple (nearby NPCs hear about broken/kept promises)
 * - Faction standing propagation (NPC-linked factions affected by promises)
 * - Merchant price modifiers (disposition + faction standing influence prices)
 */

// ============================================================
// TIMING CONSTANTS
// ============================================================

// Promise thresholds (in game days since promise was made)
const PROMISE_WARNING_DAYS = 21;      // Queue a reminder to narrative
const PROMISE_BREAK_DAYS = 45;        // Auto-break if no explicit deadline
const PROMISE_WARNING_FRACTION = 0.5; // Warn at half of explicit deadline

// ============================================================
// PROMISE WEIGHT SYSTEM
// ============================================================

/**
 * Weight levels for promises, determining magnitude of all consequences.
 * AI assigns weight via [PROMISE_MADE: ... Weight=major] marker.
 */
export const VALID_WEIGHTS = ['trivial', 'minor', 'moderate', 'major', 'critical'];

/**
 * Consequence magnitudes when a promise is BROKEN, keyed by weight.
 * - directDisposition: applied to the promise NPC
 * - directTrust: applied to the promise NPC
 * - rippleChance: probability (0-1) that each nearby NPC hears about it
 * - rippleDisposition: disposition change for NPCs who hear the rumor
 * - factionStanding: standing change for NPC-linked factions (leaders get 1.5x)
 */
export const PROMISE_WEIGHTS = {
  trivial:   { directDisposition: -3,  directTrust: -1,  rippleChance: 0,    rippleDisposition: 0,   factionStanding: 0 },
  minor:     { directDisposition: -8,  directTrust: -3,  rippleChance: 0.15, rippleDisposition: -3,  factionStanding: -3 },
  moderate:  { directDisposition: -15, directTrust: -5,  rippleChance: 0.35, rippleDisposition: -5,  factionStanding: -5 },
  major:     { directDisposition: -25, directTrust: -10, rippleChance: 0.6,  rippleDisposition: -8,  factionStanding: -10 },
  critical:  { directDisposition: -40, directTrust: -15, rippleChance: 0.85, rippleDisposition: -12, factionStanding: -15 }
};

/**
 * Reward magnitudes when a promise is FULFILLED, keyed by weight.
 */
export const FULFILL_WEIGHTS = {
  trivial:   { directDisposition: 2,  directTrust: 1,  rippleChance: 0,    rippleDisposition: 0,  factionStanding: 0 },
  minor:     { directDisposition: 5,  directTrust: 2,  rippleChance: 0.1,  rippleDisposition: 2,  factionStanding: 2 },
  moderate:  { directDisposition: 10, directTrust: 5,  rippleChance: 0.25, rippleDisposition: 3,  factionStanding: 3 },
  major:     { directDisposition: 18, directTrust: 8,  rippleChance: 0.5,  rippleDisposition: 5,  factionStanding: 7 },
  critical:  { directDisposition: 30, directTrust: 12, rippleChance: 0.75, rippleDisposition: 8,  factionStanding: 10 }
};

// ============================================================
// REPUTATION RIPPLE — Nearby NPCs hear about broken/kept promises
// ============================================================

/**
 * Spread reputation effects to nearby NPCs when a promise is broken or fulfilled.
 * Uses getNpcsByLocation() to find NPCs in the same area, then probabilistically
 * applies disposition changes and adds rumors based on promise weight.
 *
 * @returns Array of { npcId, npcName, dispositionChange } for affected NPCs
 */
export async function spreadReputationRipple(campaignId, characterId, npcId, weight, isBroken) {
  const config = isBroken
    ? (PROMISE_WEIGHTS[weight] || PROMISE_WEIGHTS.moderate)
    : (FULFILL_WEIGHTS[weight] || FULFILL_WEIGHTS.moderate);

  if (config.rippleChance <= 0) return [];

  // Get the NPC's location
  const npc = await dbGet('SELECT name, current_location FROM npcs WHERE id = ?', [npcId]);
  if (!npc?.current_location) return [];

  // Find NPCs in the same area
  const nearbyNpcs = await npcRelationshipService.getNpcsByLocation(campaignId, npc.current_location);
  const affected = [];

  for (const nearby of nearbyNpcs) {
    // Skip the promise NPC themselves
    if (nearby.id === npcId) continue;

    // Probabilistic hearing — each nearby NPC has rippleChance of finding out
    if (Math.random() >= config.rippleChance) continue;

    const dispChange = config.rippleDisposition;
    const rumorAction = isBroken ? 'broke a promise to' : 'kept a promise to';
    const rumorText = `Word has spread that the adventurer ${rumorAction} ${npc.name}.`;

    try {
      await npcRelationshipService.adjustDisposition(characterId, nearby.id, dispChange,
        `Heard about ${isBroken ? 'broken' : 'kept'} promise to ${npc.name}`);
      await npcRelationshipService.addRumorHeard(characterId, nearby.id, rumorText);
      affected.push({ npcId: nearby.id, npcName: nearby.name, dispositionChange: dispChange });
    } catch (e) {
      console.warn(`Ripple to NPC ${nearby.id} failed:`, e.message);
    }
  }

  return affected;
}

// ============================================================
// FACTION STANDING PROPAGATION
// ============================================================

/**
 * Find factions linked to an NPC (as leader or notable member).
 * @returns Array of { factionId, factionName, role: 'leader'|'member' }
 */
export async function findNpcFactions(campaignId, npcId) {
  const results = [];

  // Factions where this NPC is the leader
  const leaderFactions = await dbAll(
    'SELECT id, name FROM factions WHERE campaign_id = ? AND leader_npc_id = ?',
    [campaignId, npcId]
  );
  for (const f of leaderFactions) {
    results.push({ factionId: f.id, factionName: f.name, role: 'leader' });
  }

  // Factions where this NPC is a notable member (stored as JSON array)
  const allFactions = await dbAll(
    'SELECT id, name, notable_members FROM factions WHERE campaign_id = ? AND leader_npc_id != ? AND notable_members IS NOT NULL',
    [campaignId, npcId]
  );
  for (const f of allFactions) {
    try {
      const members = JSON.parse(f.notable_members || '[]');
      // notable_members can be array of IDs or objects with id/npc_id field
      const isMember = members.some(m =>
        m === npcId || m?.id === npcId || m?.npc_id === npcId
      );
      if (isMember) {
        results.push({ factionId: f.id, factionName: f.name, role: 'member' });
      }
    } catch (e) {
      // Skip malformed JSON
    }
  }

  return results;
}

/**
 * Propagate faction standing changes when a promise to a faction-linked NPC is broken/fulfilled.
 * Leaders incur 1.5x the standing change; regular members get 1x.
 *
 * @returns Array of { factionId, factionName, standingChange }
 */
export async function spreadFactionStanding(characterId, campaignId, npcId, weight, isBroken) {
  const config = isBroken
    ? (PROMISE_WEIGHTS[weight] || PROMISE_WEIGHTS.moderate)
    : (FULFILL_WEIGHTS[weight] || FULFILL_WEIGHTS.moderate);

  if (config.factionStanding === 0) return [];

  const factions = await findNpcFactions(campaignId, npcId);
  if (factions.length === 0) return [];

  const npc = await dbGet('SELECT name FROM npcs WHERE id = ?', [npcId]);
  const npcName = npc?.name || 'an NPC';
  const results = [];

  for (const faction of factions) {
    const multiplier = faction.role === 'leader' ? 1.5 : 1.0;
    const standingChange = Math.round(config.factionStanding * multiplier);
    if (standingChange === 0) continue;

    try {
      const { modifyStanding } = await import('./factionService.js');
      const deed = { description: `${isBroken ? 'Broke' : 'Kept'} promise to ${npcName} (${faction.role})` };
      await modifyStanding(characterId, faction.factionId, standingChange, deed);
      results.push({ factionId: faction.factionId, factionName: faction.factionName, standingChange });
    } catch (e) {
      console.warn(`Faction standing update for ${faction.factionName} failed:`, e.message);
    }
  }

  return results;
}

// ============================================================
// MERCHANT PRICE MODIFIER
// ============================================================

/**
 * Calculate a price multiplier for a merchant based on:
 * 1. Disposition between character and merchant NPC
 * 2. Faction standings for factions the merchant belongs to
 *
 * Returns { multiplier, dispositionMod, factionMod, details }
 * multiplier is clamped to [0.85, 1.25] — max 15% discount, max 25% markup
 */
export async function calculatePriceModifier(characterId, campaignId, merchantNpcId) {
  // --- Disposition component ---
  let dispositionMod = 0;
  let dispositionDetails = 'no relationship';
  const rel = await npcRelationshipService.getRelationship(characterId, merchantNpcId);

  if (rel) {
    const disp = rel.disposition;
    if (disp <= -50) { dispositionMod = 0.15; dispositionDetails = `hostile (${disp})`; }
    else if (disp <= -25) { dispositionMod = 0.10; dispositionDetails = `unfriendly (${disp})`; }
    else if (disp <= 0)   { dispositionMod = 0.05; dispositionDetails = `cold (${disp})`; }
    else if (disp <= 25)  { dispositionMod = 0;    dispositionDetails = `neutral (${disp})`; }
    else if (disp <= 50)  { dispositionMod = -0.03; dispositionDetails = `friendly (${disp})`; }
    else if (disp <= 75)  { dispositionMod = -0.06; dispositionDetails = `allied (${disp})`; }
    else                  { dispositionMod = -0.10; dispositionDetails = `devoted (${disp})`; }
  }

  // --- Faction component ---
  let factionMod = 0;
  let factionDetails = 'no faction link';
  const factions = await findNpcFactions(campaignId, merchantNpcId);

  if (factions.length > 0) {
    // Use the most favorable faction modifier for the player
    let bestFactionMod = 0;
    let bestFactionName = '';

    for (const faction of factions) {
      try {
        const { getOrCreateStanding } = await import('./factionService.js');
        const standing = await getOrCreateStanding(characterId, faction.factionId);
        const s = standing.standing || 0;

        let mod = 0;
        if (s <= -50)      mod = 0.10;
        else if (s <= -25) mod = 0.05;
        else if (s <= 0)   mod = 0.02;
        else if (s <= 25)  mod = 0;
        else if (s <= 50)  mod = -0.02;
        else               mod = -0.05;

        // Best = lowest (most discount)
        if (mod < bestFactionMod || bestFactionName === '') {
          bestFactionMod = mod;
          bestFactionName = faction.factionName;
        }
      } catch (e) {
        console.warn(`Faction standing lookup for ${faction.factionName} failed:`, e.message);
      }
    }

    factionMod = bestFactionMod;
    factionDetails = bestFactionName ? `${bestFactionName} (${factionMod > 0 ? '+' : ''}${Math.round(factionMod * 100)}%)` : 'no standing';
  }

  // --- Combine and clamp ---
  const rawMultiplier = 1 + dispositionMod + factionMod;
  const multiplier = Math.round(Math.max(0.85, Math.min(1.25, rawMultiplier)) * 100) / 100;

  return {
    multiplier,
    dispositionMod: Math.round(dispositionMod * 100) / 100,
    factionMod: Math.round(factionMod * 100) / 100,
    details: { disposition: dispositionDetails, faction: factionDetails }
  };
}

// ============================================================
// MAIN TICK PROCESSING
// ============================================================

/**
 * Process all consequences for a campaign during the living world tick.
 * Called as step 3.8 in the living world pipeline.
 */
export async function processConsequences(campaignId, characterId, currentGameDay) {
  const results = {
    brokenPromises: [],
    promiseWarnings: [],
    expiredQuests: [],
    errors: []
  };

  // Step 1: Check for overdue promises
  try {
    const promiseResults = await checkOverduePromises(characterId, campaignId, currentGameDay);
    results.brokenPromises = promiseResults.broken;
    results.promiseWarnings = promiseResults.warnings;
  } catch (e) {
    console.error('Error checking overdue promises:', e);
    results.errors.push(`Promises: ${e.message}`);
  }

  // Step 2: Check for expired quests
  try {
    results.expiredQuests = await checkExpiredQuests(characterId, campaignId, currentGameDay);
  } catch (e) {
    console.error('Error checking expired quests:', e);
    results.errors.push(`Quests: ${e.message}`);
  }

  return results;
}

// ============================================================
// PROMISE CHECKING
// ============================================================

// ============================================================
// Phase 3.3 SC-7.5 — Promise auto-break + quest auto-fail threshold consumers
// ============================================================
//
// Two threshold consumers in this file (plus 3 more across merchantOrderService
// and baseThreatService for the full SC-7.5 cluster). All five share the
// same idempotency strategy: **SELECT-pre-filter**. Each orchestrator
// SELECTs only rows in pre-fire status (status='active'/'pending'/'ready'/
// 'captured'); the handler flips status to fire-status; subsequent ticks
// don't see the row. Abstraction's idempotency callbacks are no-ops
// because the orchestrator's WHERE clause IS the strategy.
//
// Promise auto-break has a per-promise effective deadline: explicit
// deadline_game_day if set, else game_day_made + PROMISE_BREAK_DAYS (45).
// The repository.readAnchor computes the effective deadline; threshold=1
// means "fire when current > effective_deadline" (one day past).

/**
 * Promise auto-break threshold consumer. Anchor is the EFFECTIVE deadline
 * (deadline_game_day if explicit, else game_day_made + 45). Threshold = 1
 * (fire when current_game_day exceeds the effective deadline).
 *
 * Warnings (the half-deadline / 21-day soft notification) stay inline in
 * the orchestrator — they're a different shape (per-promise lookback
 * idempotency via consequence_log) and the spec scopes SC-7.5 to
 * auto-break, not warnings.
 */
const PROMISE_AUTO_BREAK_THRESHOLD_CONSUMER = registerThresholdConsumer({
  name: 'promise_auto_break',
  threshold: 1,
  handler: async (contextKey, daysElapsed, hints) => {
    const { characterId, campaignId, promise } = hints;
    const reason = promise.deadline_game_day
      ? `Deadline passed (day ${promise.deadline_game_day})`
      : `${promise.game_day_made + PROMISE_BREAK_DAYS - promise.game_day_made + daysElapsed} days without fulfillment`;
    return applyPromiseBrokenConsequences(
      characterId, campaignId, promise.npc_id, promise.promise_index, promise,
      contextKey.currentGameDay, reason
    );
  },
  idempotency: {
    // SELECT-pre-filter: orchestrator only loads pending promises;
    // breakPromise flips status to 'broken' so subsequent ticks don't
    // see it. No per-row defensive idempotency needed.
    async hasFiredRecently() { return false; },
    async recordFired() {}
  },
  repository: {
    async readAnchor(contextKey) {
      // Effective deadline: explicit deadline_game_day OR game_day_made + 45.
      const p = contextKey.promise;
      if (!p.game_day_made) return null;  // skip legacy promises without tracking
      return p.deadline_game_day || (p.game_day_made + PROMISE_BREAK_DAYS);
    }
  }
});

/**
 * Quest auto-fail threshold consumer. Cleanest of the five — single
 * deadline column, no derivation. Threshold = 1 (fire when current >
 * deadline_game_day, matching legacy `deadline_game_day < currentGameDay`).
 */
const QUEST_AUTO_FAIL_THRESHOLD_CONSUMER = registerThresholdConsumer({
  name: 'quest_auto_fail',
  threshold: 1,
  handler: async (contextKey, daysElapsed, hints) => {
    const { characterId, campaignId, quest } = hints;
    return applyQuestExpiredConsequences(characterId, campaignId, quest, contextKey.currentGameDay);
  },
  idempotency: {
    async hasFiredRecently() { return false; },  // SELECT pre-filters by status='active'
    async recordFired() {}
  },
  repository: {
    async readAnchor(contextKey) {
      return contextKey.quest?.deadline_game_day || null;
    }
  }
});

/**
 * Scan all pending promises and check for overdue ones.
 * Returns { broken: [...], warnings: [...] }
 *
 * Phase 3.3 SC-7.5 (v1.0.159): auto-break logic delegates to
 * PROMISE_AUTO_BREAK_THRESHOLD_CONSUMER. Warnings stay inline (different
 * shape — per-promise lookback idempotency via consequence_log; not in
 * SC-7.5 scope per spec §3.3.5).
 */
async function checkOverduePromises(characterId, campaignId, currentGameDay) {
  const broken = [];
  const warnings = [];

  const pendingPromises = await npcRelationshipService.getPendingPromises(characterId);

  for (const p of pendingPromises) {
    const gameDayMade = p.game_day_made || 0;
    if (!gameDayMade) continue; // Skip promises without game_day tracking (legacy)

    const daysSinceMade = currentGameDay - gameDayMade;
    const deadline = p.deadline_game_day || 0;

    // Auto-break via threshold consumer
    const brokenResult = await PROMISE_AUTO_BREAK_THRESHOLD_CONSUMER.checkAndFire(
      { promise: p, currentGameDay },
      currentGameDay,
      { characterId, campaignId, promise: p }
    );
    if (brokenResult.fired && brokenResult.handlerResult) {
      broken.push(brokenResult.handlerResult);
      continue;  // don't also issue a warning for a just-broken promise
    }

    // Warning (kept inline — different shape, not in SC-7.5 scope).
    if (shouldWarn(p, daysSinceMade, deadline, currentGameDay)) {
      const alreadyWarned = await hasRecentWarning(characterId, p.npc_id, p.promise);
      if (!alreadyWarned) {
        const result = await queuePromiseWarning(
          characterId, campaignId, p, currentGameDay, daysSinceMade, deadline
        );
        if (result) warnings.push(result);
      }
    }
  }

  return { broken, warnings };
}

// Exports for direct test access.
export { PROMISE_AUTO_BREAK_THRESHOLD_CONSUMER, QUEST_AUTO_FAIL_THRESHOLD_CONSUMER };

/**
 * Determine if a promise warning should be issued.
 */
function shouldWarn(promise, daysSinceMade, deadline, currentGameDay) {
  if (deadline > 0) {
    // Warn at half of remaining deadline
    const totalDays = deadline - (promise.game_day_made || 0);
    const warningDay = (promise.game_day_made || 0) + Math.floor(totalDays * PROMISE_WARNING_FRACTION);
    return currentGameDay >= warningDay && currentGameDay <= deadline;
  }
  // No deadline: warn at the standard threshold
  return daysSinceMade >= PROMISE_WARNING_DAYS && daysSinceMade < PROMISE_BREAK_DAYS;
}

/**
 * Check if a recent warning already exists for this promise (avoid spamming).
 */
async function hasRecentWarning(characterId, npcId, promiseText) {
  const recent = await dbGet(`
    SELECT id FROM consequence_log
    WHERE character_id = ? AND consequence_type = 'promise_warning'
      AND source_id LIKE ?
      AND created_at > datetime('now', '-7 days')
    LIMIT 1
  `, [characterId, `%"npc_id":${npcId}%`]);
  return !!recent;
}

/**
 * Apply consequences for a broken promise (weight-aware).
 * Uses promise weight to scale disposition, trust, ripple, and faction effects.
 */
async function applyPromiseBrokenConsequences(characterId, campaignId, npcId, promiseIndex, promise, currentGameDay, reason) {
  const effects = [];
  const weight = promise.weight || 'moderate';
  const pw = PROMISE_WEIGHTS[weight] || PROMISE_WEIGHTS.moderate;

  // 1. Break the promise (sets status only — no hardcoded disposition change)
  await npcRelationshipService.breakPromise(characterId, npcId, promiseIndex, reason);

  // 2. Apply weight-based direct effects
  await npcRelationshipService.adjustDisposition(characterId, npcId, pw.directDisposition, `Broke a promise (${weight})`);
  effects.push({ type: 'disposition', npc_id: npcId, change: pw.directDisposition, reason: `Broken promise (${weight})` });

  await npcRelationshipService.adjustTrust(characterId, npcId, pw.directTrust);
  effects.push({ type: 'trust', npc_id: npcId, change: pw.directTrust, reason: `Broken promise (${weight})` });

  // 3. Reputation ripple to nearby NPCs
  const rippleResults = await spreadReputationRipple(campaignId, characterId, npcId, weight, true);
  for (const r of rippleResults) {
    effects.push({ type: 'ripple', npc_id: r.npcId, npc_name: r.npcName, change: r.dispositionChange });
  }

  // 4. Faction standing changes
  const factionResults = await spreadFactionStanding(characterId, campaignId, npcId, weight, true);
  for (const f of factionResults) {
    effects.push({ type: 'faction', faction_id: f.factionId, faction_name: f.factionName, change: f.standingChange });
  }

  // 5. Get NPC name for narrative
  const npc = await dbGet('SELECT name, occupation FROM npcs WHERE id = ?', [npcId]);
  const npcName = npc?.name || 'Unknown NPC';
  const npcOccupation = npc?.occupation || '';
  const promiseText = promise.promise || promise.text || 'a promise';

  // 6. Determine severity from weight
  const severity = weight === 'critical' ? 'severe' : weight === 'major' ? 'major' : weight === 'trivial' ? 'minor' : 'moderate';

  // 7. Log the consequence
  const sourceId = JSON.stringify({ npc_id: npcId, promise_index: promiseIndex });
  const logEntry = await logConsequence({
    campaign_id: campaignId,
    character_id: characterId,
    consequence_type: 'broken_promise',
    source_type: 'promise',
    source_id: sourceId,
    title: `Broken promise to ${npcName}`,
    description: `You failed to fulfill your ${weight} promise to ${npcName}${npcOccupation ? ` (${npcOccupation})` : ''}: "${promiseText}". ${reason}.`,
    effects_applied: JSON.stringify(effects),
    severity,
    game_day: currentGameDay
  });

  // 8. Queue narrative for DM delivery
  const rippleSummary = rippleResults.length > 0 ? ` Word has spread to ${rippleResults.length} nearby NPC${rippleResults.length !== 1 ? 's' : ''}.` : '';
  const factionSummary = factionResults.length > 0 ? ` Your standing with ${factionResults.map(f => f.factionName).join(', ')} has been affected.` : '';

  const queueEntry = await narrativeQueueService.addToQueue({
    campaign_id: campaignId,
    character_id: characterId,
    event_type: 'broken_promise',
    priority: weight === 'critical' || weight === 'major' ? 'high' : 'normal',
    title: `Broken promise to ${npcName}`,
    description: `${npcName} has grown bitter about your unfulfilled promise: "${promiseText}". ${reason}.${rippleSummary}${factionSummary}`,
    context: {
      npc_id: npcId,
      npc_name: npcName,
      promise: promiseText,
      weight,
      disposition_change: pw.directDisposition,
      trust_change: pw.directTrust,
      ripple_count: rippleResults.length,
      faction_changes: factionResults,
      consequence_id: logEntry?.id
    },
    related_npc_id: npcId
  });

  // 9. Update consequence log with narrative queue ID
  if (logEntry && queueEntry) {
    await dbRun('UPDATE consequence_log SET narrative_queue_id = ? WHERE id = ?', [queueEntry.id, logEntry.id]);
  }

  // 10. Create canon fact about the broken promise
  try {
    await dbRun(`
      INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, game_day, importance, is_active, tags)
      VALUES (?, ?, 'promise', ?, ?, ?, 'major', 1, '["broken_promise","consequence"]')
    `, [
      campaignId, characterId,
      npcName,
      `Broke ${weight} promise to ${npcName}: "${promiseText}" — ${reason}`,
      currentGameDay
    ]);
  } catch (e) {
    console.error('Error creating canon fact for broken promise:', e.message);
  }

  return {
    npc_id: npcId,
    npc_name: npcName,
    promise: promiseText,
    weight,
    reason,
    effects
  };
}

/**
 * Queue a warning about an overdue promise (doesn't break it yet).
 */
async function queuePromiseWarning(characterId, campaignId, promise, currentGameDay, daysSinceMade, deadline) {
  const npc = await dbGet('SELECT name, occupation FROM npcs WHERE id = ?', [promise.npc_id]);
  const npcName = npc?.name || 'Unknown NPC';
  const promiseText = promise.promise || promise.text || 'a promise';

  let urgencyText;
  if (deadline > 0) {
    const daysRemaining = deadline - currentGameDay;
    urgencyText = `Only ${daysRemaining} day${daysRemaining !== 1 ? 's' : ''} remain before this promise is considered broken.`;
  } else {
    urgencyText = `It has been ${daysSinceMade} days since this promise was made.`;
  }

  // Log warning
  await logConsequence({
    campaign_id: campaignId,
    character_id: characterId,
    consequence_type: 'promise_warning',
    source_type: 'promise',
    source_id: JSON.stringify({ npc_id: promise.npc_id, promise_index: promise.promise_index }),
    title: `Overdue promise to ${npcName}`,
    description: `Your promise to ${npcName} — "${promiseText}" — is overdue. ${urgencyText}`,
    effects_applied: null,
    severity: 'minor',
    game_day: currentGameDay
  });

  // Queue narrative reminder
  await narrativeQueueService.addToQueue({
    campaign_id: campaignId,
    character_id: characterId,
    event_type: 'promise_reminder',
    priority: 'normal',
    title: `Reminder: Promise to ${npcName}`,
    description: `${npcName} is waiting for you to fulfill your promise: "${promiseText}". ${urgencyText} They may bring it up if you encounter them.`,
    context: {
      npc_id: promise.npc_id,
      npc_name: npcName,
      promise: promiseText,
      days_since_made: daysSinceMade,
      deadline_game_day: deadline || null
    },
    related_npc_id: promise.npc_id
  });

  return {
    npc_id: promise.npc_id,
    npc_name: npcName,
    promise: promiseText,
    days_overdue: daysSinceMade
  };
}

// ============================================================
// QUEST DEADLINE CHECKING
// ============================================================

/**
 * Check active quests for expired deadlines.
 *
 * Phase 3.3 SC-7.5: per-quest threshold check delegates to
 * QUEST_AUTO_FAIL_THRESHOLD_CONSUMER. SELECT remains the same — it's
 * still useful as a pre-filter (only loads quests with deadline; abstraction's
 * threshold consumer would no-op others but the SELECT avoids loading them).
 */
async function checkExpiredQuests(characterId, campaignId, currentGameDay) {
  const expiredQuests = [];

  // Get time-sensitive active quests with game day deadlines.
  // SELECT pre-filter is the idempotency strategy — once a quest is failed
  // (status='failed'), it drops out of subsequent ticks.
  const quests = await dbAll(`
    SELECT * FROM quests
    WHERE character_id = ? AND status = 'active'
      AND (deadline_game_day IS NOT NULL AND deadline_game_day > 0 AND deadline_game_day < ?)
  `, [characterId, currentGameDay]);

  for (const quest of quests) {
    const result = await QUEST_AUTO_FAIL_THRESHOLD_CONSUMER.checkAndFire(
      { quest, currentGameDay },
      currentGameDay,
      { characterId, campaignId, quest }
    );
    if (result.fired && result.handlerResult) {
      expiredQuests.push(result.handlerResult);
    }
  }

  return expiredQuests;
}

/**
 * Apply consequences for an expired quest.
 */
async function applyQuestExpiredConsequences(characterId, campaignId, quest, currentGameDay) {
  const effects = [];

  // 1. Fail the quest
  await questService.failQuest(quest.id);
  effects.push({ type: 'quest_failed', quest_id: quest.id, quest_title: quest.title });

  // 2. If it's a faction quest, reduce standing
  if (quest.source_type === 'faction' && quest.source_id) {
    try {
      const { modifyStanding } = await import('./factionService.js');
      await modifyStanding(characterId, quest.source_id, -10, `Failed quest: ${quest.title}`);
      effects.push({ type: 'faction_standing', faction_id: quest.source_id, change: -10 });
    } catch (e) {
      console.error('Error modifying faction standing for failed quest:', e.message);
    }
  }

  // 3. Build escalation description
  const escalation = quest.escalation_if_ignored || `The consequences of ignoring "${quest.title}" have come to pass.`;

  // 4. Log consequence
  const logEntry = await logConsequence({
    campaign_id: campaignId,
    character_id: characterId,
    consequence_type: 'quest_expired',
    source_type: 'quest',
    source_id: JSON.stringify({ quest_id: quest.id }),
    title: `Quest failed: ${quest.title}`,
    description: `The deadline for "${quest.title}" has passed (day ${quest.deadline_game_day}). ${escalation}`,
    effects_applied: JSON.stringify(effects),
    severity: quest.priority === 'high' ? 'major' : 'moderate',
    game_day: currentGameDay
  });

  // 5. Queue narrative for DM delivery
  const queueEntry = await narrativeQueueService.addToQueue({
    campaign_id: campaignId,
    character_id: characterId,
    event_type: 'quest_expired',
    priority: 'high',
    title: `Quest failed: ${quest.title}`,
    description: `The deadline for "${quest.title}" has passed. ${escalation}`,
    context: {
      quest_id: quest.id,
      quest_title: quest.title,
      escalation,
      effects,
      consequence_id: logEntry?.id
    },
    related_quest_id: quest.id
  });

  if (logEntry && queueEntry) {
    await dbRun('UPDATE consequence_log SET narrative_queue_id = ? WHERE id = ?', [queueEntry.id, logEntry.id]);
  }

  // 6. Create canon fact about the failed quest
  try {
    await dbRun(`
      INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, game_day, importance, is_active, tags)
      VALUES (?, ?, 'quest', ?, ?, ?, 'major', 1, '["quest_failed","consequence"]')
    `, [
      campaignId, characterId,
      quest.title,
      `Quest "${quest.title}" failed — deadline passed. ${escalation}`,
      currentGameDay
    ]);
  } catch (e) {
    console.error('Error creating canon fact for failed quest:', e.message);
  }

  return {
    quest_id: quest.id,
    quest_title: quest.title,
    escalation,
    effects
  };
}

// ============================================================
// CONSEQUENCE LOGGING
// ============================================================

/**
 * Log a consequence to the consequence_log table.
 */
async function logConsequence(data) {
  try {
    const result = await dbRun(`
      INSERT INTO consequence_log (
        campaign_id, character_id, consequence_type, source_type, source_id,
        title, description, effects_applied, severity, game_day, delivered, narrative_queue_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `, [
      data.campaign_id, data.character_id, data.consequence_type, data.source_type,
      data.source_id, data.title, data.description, data.effects_applied,
      data.severity || 'moderate', data.game_day, data.narrative_queue_id || null
    ]);
    return { id: result.lastInsertRowid, ...data };
  } catch (e) {
    console.error('Error logging consequence:', e.message);
    return null;
  }
}

// ============================================================
// CONSEQUENCE QUERIES
// ============================================================

/**
 * Get all consequences for a character.
 */
export async function getConsequenceLog(characterId, limit = 50) {
  return dbAll(`
    SELECT * FROM consequence_log
    WHERE character_id = ?
    ORDER BY game_day DESC, created_at DESC
    LIMIT ?
  `, [characterId, limit]);
}

/**
 * Get undelivered consequences (for DM prompt integration).
 */
export async function getUndeliveredConsequences(characterId) {
  return dbAll(`
    SELECT * FROM consequence_log
    WHERE character_id = ? AND delivered = 0
    ORDER BY severity DESC, game_day ASC
  `, [characterId]);
}

/**
 * Mark a consequence as delivered by the DM.
 */
export async function markConsequenceDelivered(id) {
  return dbRun('UPDATE consequence_log SET delivered = 1 WHERE id = ?', [id]);
}

/**
 * Get consequence stats for a character.
 */
export async function getConsequenceStats(characterId) {
  const total = await dbGet(
    'SELECT COUNT(*) as count FROM consequence_log WHERE character_id = ?',
    [characterId]
  );
  const undelivered = await dbGet(
    'SELECT COUNT(*) as count FROM consequence_log WHERE character_id = ? AND delivered = 0',
    [characterId]
  );
  const byType = await dbAll(
    'SELECT consequence_type, COUNT(*) as count FROM consequence_log WHERE character_id = ? GROUP BY consequence_type',
    [characterId]
  );
  return {
    total: total?.count || 0,
    undelivered: undelivered?.count || 0,
    by_type: byType
  };
}

/**
 * Get overdue promises for DM prompt context (without triggering consequences).
 * Returns promises that are approaching or past their warning threshold.
 */
export async function getOverduePromisesForContext(characterId, currentGameDay) {
  const pending = await npcRelationshipService.getPendingPromises(characterId);
  const overdue = [];

  for (const p of pending) {
    const gameDayMade = p.game_day_made || 0;
    if (!gameDayMade) continue;

    const daysSinceMade = currentGameDay - gameDayMade;
    const deadline = p.deadline_game_day || 0;

    let urgency = null;
    if (deadline > 0) {
      const daysRemaining = deadline - currentGameDay;
      if (daysRemaining <= 0) {
        urgency = 'EXPIRED';
      } else if (daysRemaining <= 7) {
        urgency = `${daysRemaining} days remaining`;
      } else {
        const totalDays = deadline - gameDayMade;
        if (daysSinceMade >= totalDays * PROMISE_WARNING_FRACTION) {
          urgency = `${daysRemaining} days remaining`;
        }
      }
    } else if (daysSinceMade >= PROMISE_WARNING_DAYS) {
      urgency = `${daysSinceMade} days overdue`;
    }

    if (urgency) {
      const npc = await dbGet('SELECT name FROM npcs WHERE id = ?', [p.npc_id]);
      overdue.push({
        npc_id: p.npc_id,
        npc_name: npc?.name || 'Unknown',
        promise: p.promise || p.text || '',
        urgency,
        days_since_made: daysSinceMade,
        deadline_game_day: deadline || null
      });
    }
  }

  return overdue;
}

/**
 * Get quests approaching deadline for DM prompt context.
 */
export async function getApproachingDeadlineQuests(characterId, currentGameDay) {
  return dbAll(`
    SELECT id, title, deadline_game_day, escalation_if_ignored, priority, quest_type
    FROM quests
    WHERE character_id = ? AND status = 'active'
      AND deadline_game_day IS NOT NULL AND deadline_game_day > 0
      AND deadline_game_day <= ?
    ORDER BY deadline_game_day ASC
  `, [characterId, currentGameDay + 7]); // Within 7 days of deadline
}

// ============================================================
// SC-6.4c — PROMISE_MADE / PROMISE_FULFILLED marker handlers
// ============================================================

/**
 * The person of a row-built campaign a marker names. Two of one name are told apart
 * by who is in the room; when that does not settle it, nobody is chosen. Somebody
 * from another campaign is never taken (recall-in-play).
 */
async function npcInCampaign(name, campaignId) {
  const own = await dbAll(
    `SELECT DISTINCT n.id, n.name FROM npcs n WHERE LOWER(n.name) = LOWER(?) AND n.id IN (
       SELECT npc_id FROM chapter_people WHERE campaign_id = ?
       UNION SELECT c.npc_id FROM companions c JOIN characters h ON h.id = c.recruited_by_character_id WHERE h.campaign_id = ?)`,
    [name, campaignId, campaignId]
  );
  if (own.length === 1) return own[0];
  if (own.length > 1) {
    const here = (await presence(campaignId)).ids;
    const inRoom = own.filter((n) => here.includes(Number(n.id)));
    return inRoom.length === 1 ? inRoom[0] : null;
  }
  // Met in play, with no chapter row: theirs only if no other campaign holds them and nobody else has the name.
  const loose = await dbAll(
    `SELECT n.id, n.name FROM npcs n WHERE LOWER(n.name) = LOWER(?) AND n.id NOT IN (SELECT npc_id FROM chapter_people WHERE npc_id IS NOT NULL) LIMIT 2`,
    [name]
  );
  return loose.length === 1 ? loose[0] : null;
}

/** The NPC a marker names: this campaign's own person first, then anybody of that name. */
export async function npcNamed(name, campaignId) {
  if (campaignId && (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [campaignId]))?.build_kind === 'rows') return npcInCampaign(name, campaignId);
  const own = campaignId ? await dbGet(
    'SELECT n.id, n.name FROM chapter_people p JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ? AND LOWER(n.name) = LOWER(?) ORDER BY p.id DESC LIMIT 1',
    [campaignId, name]
  ) : null;
  return own || dbGet('SELECT id, name FROM npcs WHERE LOWER(name) = LOWER(?) LIMIT 1', [name]);
}

/**
 * PROMISE_MADE handler. Multi-instance — one per emitted marker.
 * Replaces the inline detect-call dispatch at the pre-SC-6.4c
 * routes/dmSession.js:1809 site.
 *
 * Side effects: NPC name lookup (case-insensitive), addPromise via
 * npcRelationshipService, INSERT into canon_facts. NPC-not-found is
 * silently ignored (matches legacy behavior — no NPC means no promise
 * to track; the marker is essentially a no-op).
 */
registerMarkerHandler('PROMISE_MADE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const character = await dbGet(
    'SELECT id, campaign_id, game_day FROM characters WHERE id = ?',
    [context.characterId]
  );
  if (!character) return null;
  const npc = await npcNamed(parsed.NPC, character.campaign_id);
  if (!npc) return null;

  try {
    const deadline = parsed.Deadline || 0;
    const deadlineGameDay = deadline > 0 ? (character.game_day || 0) + deadline : null;
    await npcRelationshipService.addPromise(character.id, npc.id, parsed.Promise, {
      gameDay: character.game_day || null,
      deadlineGameDay,
      weight: parsed.Weight || 'moderate'
    });
    // Row-built campaign: the player is asked whether they promised it (campaignLedgerService).
    await askAboutPromise(character.campaign_id, character.id, npc, parsed.Promise);

    // roleplaying-systems-review: in a row-built campaign the player says first whether they gave
    // their word, and until then it is nobody's ground truth. The ledger holds it from there.
    const rows = (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [character.campaign_id]))?.build_kind === 'rows';
    if (!rows) await dbRun(`
      INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, game_day, importance, is_active, tags)
      VALUES (?, ?, 'promise', ?, ?, ?, 'major', 1, '["promise_made"]')
    `, [
      character.campaign_id, character.id,
      npc.name,
      `Promised ${npc.name} (${parsed.Weight || 'moderate'}): "${parsed.Promise}"${deadline > 0 ? ` (due in ${deadline} days)` : ''}`,
      character.game_day || 0
    ]);

    return {
      type: 'promise_made',
      npc: parsed.NPC,
      promise: parsed.Promise,
      deadline,
      weight: parsed.Weight || 'moderate'
    };
  } catch (e) {
    console.error(`[consequenceService] PROMISE_MADE handler failed for ${parsed.NPC}:`, e.message);
    return null;
  }
});

/**
 * PROMISE_FULFILLED handler. Heaviest promise side effect: fuzzy-match
 * pending promise → fulfillPromise → weight-derived disposition + trust
 * adjustments → reputation ripple → faction standing → canon fact.
 * NPC-not-found or no-matching-pending-promise: silent no-op (legacy).
 */
registerMarkerHandler('PROMISE_FULFILLED', async (parsed, context) => {
  if (!context?.characterId) return null;
  const character = await dbGet(
    'SELECT id, campaign_id, game_day FROM characters WHERE id = ?',
    [context.characterId]
  );
  if (!character) return null;
  const npc = await npcNamed(parsed.NPC, character.campaign_id);
  if (!npc) return null;

  try {
    const pending = await npcRelationshipService.getPendingPromises(character.id);
    const match = pending.find(p =>
      p.npc_id === npc.id &&
      (p.promise || '').toLowerCase().includes(parsed.Promise.toLowerCase().substring(0, 20))
    );
    if (!match) return null;

    const { weight } = await npcRelationshipService.fulfillPromise(character.id, npc.id, match.promise_index);
    await keepPromise(character.campaign_id, npc.id, match.promise);
    // Their word kept is something done for them (secretKeyService).
    const { recordBond } = await import('./secretKeyService.js');
    await recordBond({ campaignId: character.campaign_id, npcId: Number(npc.id), kind: 'favor', what: `Kept their word: ${match.promise}`, sessionId: context.sessionId ?? null }).catch((e) => console.error('[bond] a kept promise was not written down:', e.message));
    const fw = FULFILL_WEIGHTS[weight] || FULFILL_WEIGHTS.moderate;
    await npcRelationshipService.adjustDisposition(character.id, npc.id, fw.directDisposition, `Fulfilled a promise (${weight})`);
    await npcRelationshipService.adjustTrust(character.id, npc.id, fw.directTrust);

    const rippleResults = await spreadReputationRipple(character.campaign_id, character.id, npc.id, weight, false);
    const factionResults = await spreadFactionStanding(character.id, character.campaign_id, npc.id, weight, false);

    await dbRun(`
      INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, game_day, importance, is_active, tags)
      VALUES (?, ?, 'promise', ?, ?, ?, 'major', 1, '["promise_fulfilled"]')
    `, [
      character.campaign_id, character.id,
      npc.name,
      `Fulfilled ${weight} promise to ${npc.name}: "${parsed.Promise}"`,
      character.game_day || 0
    ]);

    return {
      type: 'promise_fulfilled',
      npc: parsed.NPC,
      promise: parsed.Promise,
      weight,
      dispositionChange: fw.directDisposition,
      trustChange: fw.directTrust,
      rippleCount: rippleResults.length,
      factionChanges: factionResults.length
    };
  } catch (e) {
    console.error(`[consequenceService] PROMISE_FULFILLED handler failed for ${parsed.NPC}:`, e.message);
    return null;
  }
});

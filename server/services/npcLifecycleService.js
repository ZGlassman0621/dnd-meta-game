/**
 * NPC Lifecycle Service
 *
 * Central authority for NPC lifecycle state transitions. All status changes
 * (alive → deceased, alive → missing, etc.) must go through this service.
 *
 * Provides:
 * - transitionNpcStatus() — single entry point for all status changes
 * - propagateNpcDeath() — cascade effects when an NPC dies
 * - returnNpcFromDeath() — the one way back: a revival spell that worked
 * - syncDeathsFromCanonFacts() — bridge canon_facts death records to lifecycle state
 * - canRecruit() — guard for companion recruitment
 */

import { dbAll, dbGet, dbRun } from '../database.js';
import { emit } from './eventEmitter.js';
import { GAME_EVENTS } from '../config/eventTypes.js';

// Valid lifecycle statuses
const VALID_STATUSES = ['alive', 'deceased', 'missing', 'imprisoned', 'unknown'];

// Valid transitions: from → [allowed to states]
const VALID_TRANSITIONS = {
  alive: ['deceased', 'missing', 'imprisoned', 'unknown'],
  missing: ['alive', 'deceased', 'imprisoned', 'unknown'],
  imprisoned: ['alive', 'deceased', 'missing', 'unknown'],
  unknown: ['alive', 'deceased', 'missing', 'imprisoned'],
  deceased: [] // death is final, but for a spell that raises the dead (returnNpcFromDeath)
};

// ============================================================
// CORE STATUS TRANSITION
// ============================================================

/**
 * Transition an NPC to a new lifecycle status.
 * Single entry point for ALL status changes.
 *
 * @param {number} npcId
 * @param {string} newStatus - one of VALID_STATUSES
 * @param {object} details - { cause, gameDay, location, killer, sessionId, campaignId }
 * @returns {object} - { success, npc, transition }
 */
export async function transitionNpcStatus(npcId, newStatus, details = {}) {
  if (!VALID_STATUSES.includes(newStatus)) {
    throw new Error(`Invalid lifecycle status: ${newStatus}`);
  }

  const npc = await dbGet('SELECT id, name, lifecycle_status FROM npcs WHERE id = ?', [npcId]);
  if (!npc) {
    throw new Error(`NPC not found: ${npcId}`);
  }

  const oldStatus = npc.lifecycle_status || 'alive';

  // Check if transition is valid
  const allowed = VALID_TRANSITIONS[oldStatus] || [];
  if (!allowed.includes(newStatus)) {
    console.warn(`Invalid NPC lifecycle transition: ${oldStatus} → ${newStatus} for ${npc.name} (id: ${npcId})`);
    return { success: false, reason: `Cannot transition from ${oldStatus} to ${newStatus}` };
  }

  // Update the NPC record
  const updateFields = ['lifecycle_status = ?', 'status_changed_at = CURRENT_TIMESTAMP'];
  const updateValues = [newStatus];

  if (newStatus === 'deceased') {
    if (details.cause) { updateFields.push('death_cause = ?'); updateValues.push(details.cause); }
    if (details.gameDay) { updateFields.push('death_game_day = ?'); updateValues.push(details.gameDay); }
    if (details.location) { updateFields.push('death_location = ?'); updateValues.push(details.location); }
    if (details.killer) { updateFields.push('death_killer = ?'); updateValues.push(details.killer); }
    if (details.sessionId) { updateFields.push('death_session_id = ?'); updateValues.push(details.sessionId); }
  }

  updateValues.push(npcId);
  await dbRun(`UPDATE npcs SET ${updateFields.join(', ')} WHERE id = ?`, updateValues);

  // Record in lifecycle history
  await dbRun(`
    INSERT INTO npc_lifecycle_history (npc_id, campaign_id, old_status, new_status, cause, game_day, session_id, details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    npcId,
    details.campaignId || null,
    oldStatus,
    newStatus,
    details.cause || null,
    details.gameDay || null,
    details.sessionId || null,
    details.details || null
  ]);

  // Emit appropriate event
  const eventType = newStatus === 'deceased' ? GAME_EVENTS.NPC_DECEASED : GAME_EVENTS.NPC_STATUS_CHANGED;
  await emit(eventType, {
    npcId,
    npcName: npc.name,
    oldStatus,
    newStatus,
    cause: details.cause,
    campaignId: details.campaignId,
    sessionId: details.sessionId
  });

  return {
    success: true,
    npc: { id: npcId, name: npc.name },
    transition: { from: oldStatus, to: newStatus }
  };
}

// ============================================================
// DEATH PROPAGATION CASCADE
// ============================================================

/**
 * Propagate NPC death across all related systems.
 * Call this whenever an NPC dies, regardless of source.
 *
 * Cascade:
 * 1. Transition NPC to deceased
 * 2. Mark any active companion record as deceased
 * 3. Create canon fact recording the death
 * 4. Void pending promises/debts
 * 5. Expire narrative queue items
 *
 * @param {number} npcId
 * @param {number} campaignId
 * @param {number} characterId
 * @param {object} details - { cause, gameDay, location, killer, sessionId }
 */
export async function propagateNpcDeath(npcId, campaignId, characterId, details = {}) {
  const npc = await dbGet('SELECT id, name, lifecycle_status FROM npcs WHERE id = ?', [npcId]);
  if (!npc) {
    throw new Error(`NPC not found: ${npcId}`);
  }

  // Already deceased — no-op
  if (npc.lifecycle_status === 'deceased') {
    return { success: true, alreadyDeceased: true };
  }

  // 1. Transition NPC to deceased
  const transition = await transitionNpcStatus(npcId, 'deceased', {
    ...details,
    campaignId
  });

  if (!transition.success) {
    return transition;
  }

  // 2. Mark their companion record as deceased, wherever they were when it happened
  const activeCompanion = await dbGet(`
    SELECT id FROM companions
    WHERE npc_id = ? AND status IN ('active', 'away', 'absent')
  `, [npcId]);

  if (activeCompanion) {
    await dbRun(`
      UPDATE companions SET status = 'deceased', dismissed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [activeCompanion.id]);
    await (await import('./companionDeathService.js')).stampCompanionDeath(activeCompanion.id);
  }

  // 3. Create canon fact
  const causeText = details.cause || 'unknown causes';
  const locationText = details.location ? ` at ${details.location}` : '';
  const killerText = details.killer ? ` by ${details.killer}` : '';
  const factText = `${npc.name} died${killerText} from ${causeText}${locationText}.`;

  // Category MUST be 'death' — that is the single canon-fact death category
  // for the whole application. `storyChronicleService` reads deaths with
  // `category = 'death'` (its recent-deaths query, the canon-fact budget
  // sections, and the `NOT IN ('death','promise')` exclusions), and the LLM
  // extraction prompt enumerates 'death' as the allowed value. This used to
  // write 'npc_death', which no reader anywhere queried — every NPC death
  // propagated here was invisible to the DM prompt.
  await dbRun(`
    INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, source_session_id, game_day, importance)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    campaignId,
    characterId,
    'death',
    npc.name,
    factText,
    details.sessionId || null,
    details.gameDay || null,
    'major'
  ]);

  // 4. Void pending promises/debts
  const relationship = await dbGet(`
    SELECT id, promises_made, debts_owed FROM npc_relationships
    WHERE character_id = ? AND npc_id = ?
  `, [characterId, npcId]);

  if (relationship) {
    let updated = false;
    let promises = [];
    let debts = [];

    try { promises = JSON.parse(relationship.promises_made || '[]'); } catch (e) { promises = []; }
    try { debts = JSON.parse(relationship.debts_owed || '[]'); } catch (e) { debts = []; }

    if (promises.length > 0) {
      promises = promises.map(p => {
        if (typeof p === 'string' && !p.includes('[DECEASED]')) return `${p} [DECEASED]`;
        if (typeof p === 'object' && p.text && !p.text.includes('[DECEASED]')) {
          return { ...p, text: `${p.text} [DECEASED]` };
        }
        return p;
      });
      updated = true;
    }

    if (debts.length > 0) {
      debts = debts.map(d => {
        if (typeof d === 'string' && !d.includes('[DECEASED]')) return `${d} [DECEASED]`;
        if (typeof d === 'object' && d.text && !d.text.includes('[DECEASED]')) {
          return { ...d, text: `${d.text} [DECEASED]` };
        }
        return d;
      });
      updated = true;
    }

    if (updated) {
      await dbRun(`
        UPDATE npc_relationships SET promises_made = ?, debts_owed = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [JSON.stringify(promises), JSON.stringify(debts), relationship.id]);
    }
  }

  // 5. Expire pending narrative queue items for this NPC
  await dbRun(`
    UPDATE narrative_queue SET status = 'expired'
    WHERE related_npc_id = ? AND status = 'pending'
  `, [npcId]);

  return { success: true, npcName: npc.name, companionMarked: !!activeCompanion };
}

/**
 * Undo a death a revival spell undid, everywhere propagateNpcDeath (or a
 * chronicle) wrote it: their status, the death on the canon record, the mark on
 * what they were promised or owed. The return is recorded like the death was.
 * What expired with them stays expired.
 */
export async function returnNpcFromDeath(npcId, characterId, { cause, sessionId = null }) {
  const npc = await dbGet('SELECT id, name, lifecycle_status FROM npcs WHERE id = ?', [npcId]);
  if (!npc) return;
  const hero = await dbGet('SELECT campaign_id, game_day FROM characters WHERE id = ?', [characterId]);
  const { recordReturn } = await import('./campaignLedgerService.js');
  // The ledger first: it reads the death from the state undone below.
  await recordReturn(hero?.campaign_id, npc, { cause });
  await dbRun(`UPDATE npcs SET lifecycle_status = 'alive', status_changed_at = CURRENT_TIMESTAMP, death_cause = NULL, death_game_day = NULL,
    death_location = NULL, death_killer = NULL, death_session_id = NULL WHERE id = ?`, [npcId]);
  await dbRun(`INSERT INTO npc_lifecycle_history (npc_id, campaign_id, old_status, new_status, cause, game_day, session_id)
    VALUES (?, ?, 'deceased', 'alive', ?, ?, ?)`, [npcId, hero?.campaign_id ?? null, cause, hero?.game_day ?? null, sessionId]);
  await dbRun("UPDATE canon_facts SET is_active = 0 WHERE campaign_id = ? AND category = 'death' AND subject = ?", [hero?.campaign_id ?? null, npc.name]);
  if (hero?.campaign_id) {
    await dbRun(`INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, source_session_id, game_day, importance)
      VALUES (?, ?, 'event', ?, ?, ?, ?, 'major')`, [hero.campaign_id, characterId, npc.name, `${npc.name} died, and was returned to life by ${cause}.`, sessionId, hero.game_day ?? null]);
  }
  await dbRun(`UPDATE npc_relationships SET promises_made = REPLACE(promises_made, ' [DECEASED]', ''), debts_owed = REPLACE(debts_owed, ' [DECEASED]', '')
    WHERE character_id = ? AND npc_id = ?`, [characterId, npcId]);
  await emit(GAME_EVENTS.NPC_STATUS_CHANGED, { npcId, npcName: npc.name, oldStatus: 'deceased', newStatus: 'alive', cause, campaignId: hero?.campaign_id ?? null, sessionId });
}

/**
 * Did this one die in the session and get brought back, and live now? A chronicle
 * written from the session tells of the death; it must not be taken as standing.
 */
export async function cameBack(sessionId, characterId, name) {
  const hero = await dbGet('SELECT name, is_dead FROM characters WHERE id = ?', [characterId]);
  if (hero && String(name || '').toLowerCase() === String(hero.name).toLowerCase()) return !hero.is_dead;
  const npc = await dbGet(`SELECT 1 AS ok FROM npc_lifecycle_history h JOIN npcs n ON n.id = h.npc_id JOIN companions c ON c.npc_id = n.id
    WHERE h.session_id = ? AND h.old_status = 'deceased' AND h.new_status = 'alive' AND LOWER(n.name) = LOWER(?)
      AND n.lifecycle_status != 'deceased' AND c.recruited_by_character_id = ? AND COALESCE(c.companion_current_hp, 0) > 0`, [sessionId, String(name || ''), characterId]);
  return !!npc;
}

// ============================================================
// CANON FACT SYNC
// ============================================================

/**
 * Sync deaths recorded as canon facts to NPC lifecycle status.
 * Bridge for deaths that went through the chronicle system but
 * weren't propagated to the npcs table.
 *
 * Called at session start to catch any missed deaths.
 *
 * Reads 'death' — the same category `recordCanonFact` writes from chronicle
 * extraction. It previously read 'npc_death', which only `propagateNpcDeath`
 * ever wrote, so the reconciler could only ever see deaths that had already
 * been propagated: it was a no-op against the exact case it exists for.
 */
export async function syncDeathsFromCanonFacts(campaignId) {
  const deathFacts = await dbAll(`
    SELECT cf.subject, cf.fact, cf.game_day, cf.source_session_id, cf.character_id
    FROM canon_facts cf
    WHERE cf.campaign_id = ? AND cf.category = 'death' AND cf.is_active = 1
  `, [campaignId]);

  let synced = 0;

  for (const fact of deathFacts) {
    // Match by subject (NPC name)
    const npc = await dbGet(`
      SELECT id, lifecycle_status FROM npcs WHERE name = ? AND lifecycle_status != 'deceased'
    `, [fact.subject]);

    if (npc) {
      await transitionNpcStatus(npc.id, 'deceased', {
        cause: fact.fact,
        gameDay: fact.game_day,
        sessionId: fact.source_session_id,
        campaignId
      });
      synced++;
    }
  }

  if (synced > 0) {
    console.log(`[NPC Lifecycle] Synced ${synced} death(s) from canon facts for campaign ${campaignId}`);
  }

  return synced;
}

// ============================================================
// RECRUITMENT GUARD
// ============================================================

/**
 * Check if an NPC can be recruited as a companion.
 * Returns false if the NPC is deceased, missing, or imprisoned.
 */
export async function canRecruit(npcId) {
  const npc = await dbGet('SELECT lifecycle_status FROM npcs WHERE id = ?', [npcId]);
  if (!npc) return false;
  return (npc.lifecycle_status || 'alive') === 'alive';
}

// ============================================================
// HISTORY / QUERIES
// ============================================================

/**
 * Get lifecycle history for an NPC
 */
export async function getNpcLifecycleHistory(npcId) {
  return dbAll(`
    SELECT * FROM npc_lifecycle_history
    WHERE npc_id = ?
    ORDER BY created_at DESC
  `, [npcId]);
}

/**
 * Get all deceased NPCs for a campaign
 */
export async function getDeceasedNpcs(campaignId) {
  return dbAll(`
    SELECT n.id, n.name, n.race, n.occupation, n.death_cause, n.death_game_day,
           n.death_location, n.death_killer, n.death_session_id
    FROM npcs n
    JOIN npc_relationships r ON r.npc_id = n.id
    JOIN characters c ON r.character_id = c.id
    WHERE c.campaign_id = ? AND n.lifecycle_status = 'deceased'
    GROUP BY n.id
  `, [campaignId]);
}

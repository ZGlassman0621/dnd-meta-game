import { dbAll, dbGet, dbRun } from '../database.js';
import { applyReunionBoost } from './npcAgingService.js';
import { adjustStanding, AUDIT_STRATEGIES, mapToLabel } from './standingScalar.js';

/**
 * NPC Relationship Service - CRUD operations for character-NPC relationships
 *
 * Phase 3 SC-4 (v1.0.147): disposition AND trust migrated to the
 * standingScalar abstraction — the dual-scalar exercise. Two configs
 * (`NPC_DISPOSITION_CONFIG` and `NPC_TRUST_CONFIG`) operate against the
 * same `npc_relationships` row, each managing its own column. The
 * abstraction stays unaware of the other scalar; consumers handle row
 * lifecycle via `getOrCreateRelationship`.
 *
 * Disposition uses INLINE_JSON audit on `witnessed_deeds` (mapped to/from
 * the legacy `{deed, impact, date}` shape via repository callbacks).
 * Trust has no persistent audit (NONE strategy) — matches legacy behavior.
 */

/**
 * Create or get a relationship (upsert pattern)
 */
export async function getOrCreateRelationship(characterId, npcId) {
  let rel = await getRelationship(characterId, npcId);
  if (!rel) {
    rel = await createRelationship({ character_id: characterId, npc_id: npcId });
  }
  return rel;
}

/**
 * Create a new relationship
 */
export async function createRelationship(data) {
  const {
    character_id,
    npc_id,
    disposition = 0,
    trust_level = 0,
    first_met_date = null,
    first_met_location_id = null
  } = data;

  const dispositionLabel = mapToLabel(disposition, NPC_DISPOSITION_CONFIG.labelBands);

  const result = await dbRun(`
    INSERT INTO npc_relationships (
      character_id, npc_id, disposition, disposition_label, trust_level,
      times_met, first_met_date, first_met_location_id
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
  `, [character_id, npc_id, disposition, dispositionLabel, trust_level, first_met_date, first_met_location_id]);

  return getRelationshipById(result.lastInsertRowid);
}

/**
 * Get a relationship by ID
 */
export async function getRelationshipById(id) {
  const rel = await dbGet('SELECT * FROM npc_relationships WHERE id = ?', [id]);
  return rel ? parseRelationshipJson(rel) : null;
}

/**
 * Get a relationship between a character and NPC
 */
export async function getRelationship(characterId, npcId) {
  const rel = await dbGet(
    'SELECT * FROM npc_relationships WHERE character_id = ? AND npc_id = ?',
    [characterId, npcId]
  );
  return rel ? parseRelationshipJson(rel) : null;
}

/**
 * Get all relationships for a character
 */
export async function getCharacterRelationships(characterId) {
  const rels = await dbAll(
    'SELECT * FROM npc_relationships WHERE character_id = ? ORDER BY disposition DESC',
    [characterId]
  );
  return rels.map(parseRelationshipJson);
}

/**
 * Get all relationships for a character with NPC details
 */
export async function getCharacterRelationshipsWithNpcs(characterId) {
  const rels = await dbAll(`
    SELECT r.*, n.name as npc_name, n.race as npc_race, n.occupation as npc_occupation,
           n.current_location as npc_location, n.avatar as npc_avatar,
           n.voice as npc_voice, n.personality_trait_1 as npc_personality,
           n.mannerism as npc_mannerism,
           -- What a companion wants is a goal on record, told to the DM with who knows it.
           CASE WHEN EXISTS (SELECT 1 FROM companion_goals g WHERE g.npc_id = n.id) THEN NULL ELSE n.motivation END as npc_motivation,
           n.distinguishing_features as npc_appearance,
           n.enrichment_level as npc_enrichment_level,
           n.lifecycle_status as npc_lifecycle_status
    FROM npc_relationships r
    JOIN npcs n ON r.npc_id = n.id
    WHERE r.character_id = ?
    ORDER BY r.disposition DESC
  `, [characterId]);
  return rels.map(parseRelationshipJson);
}

/**
 * Get relationships by disposition level
 */
export async function getRelationshipsByDisposition(characterId, minDisposition, maxDisposition = 100) {
  const rels = await dbAll(`
    SELECT * FROM npc_relationships
    WHERE character_id = ? AND disposition >= ? AND disposition <= ?
    ORDER BY disposition DESC
  `, [characterId, minDisposition, maxDisposition]);
  return rels.map(parseRelationshipJson);
}

/**
 * Get allied NPCs (disposition >= 50)
 */
export async function getAlliedNpcs(characterId) {
  return getRelationshipsByDisposition(characterId, 50);
}

/**
 * Get hostile NPCs (disposition <= -50)
 */
export async function getHostileNpcs(characterId) {
  return getRelationshipsByDisposition(characterId, -100, -50);
}

/**
 * Update a relationship
 */
export async function updateRelationship(id, data) {
  const rel = await getRelationshipById(id);
  if (!rel) return null;

  const updates = { ...rel, ...data };

  // Recalculate disposition label if disposition changed.
  // Phase 3 SC-4: routed through the standingScalar config — single
  // source of truth for label bands.
  if (data.disposition !== undefined) {
    updates.disposition_label = mapToLabel(data.disposition, NPC_DISPOSITION_CONFIG.labelBands);
  }

  await dbRun(`
    UPDATE npc_relationships SET
      disposition = ?, disposition_label = ?, trust_level = ?,
      times_met = ?, last_interaction_date = ?,
      witnessed_deeds = ?, known_facts = ?, rumors_heard = ?,
      player_known_facts = ?, discovered_secrets = ?,
      promises_made = ?, debts_owed = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [
    updates.disposition, updates.disposition_label, updates.trust_level,
    updates.times_met, updates.last_interaction_date,
    JSON.stringify(updates.witnessed_deeds),
    JSON.stringify(updates.known_facts),
    JSON.stringify(updates.rumors_heard),
    JSON.stringify(updates.player_known_facts),
    JSON.stringify(updates.discovered_secrets),
    JSON.stringify(updates.promises_made),
    JSON.stringify(updates.debts_owed),
    id
  ]);

  return getRelationshipById(id);
}

// ============================================================
// STANDING-SCALAR CONFIGS (Phase 3 SC-4 — dual-scalar)
// ============================================================

/**
 * NPC disposition configuration. Range -100..+100, default 0, 7 label
 * bands matching the legacy getDispositionLabel exactly. Audit storage
 * is INLINE_JSON on `witnessed_deeds` with consumer-side mapping between
 * the abstraction's standard entry shape and the legacy `{deed, impact,
 * date}` shape (preserves UI/debug consumers reading the column directly).
 *
 * No threshold handlers today — disposition has no system-wide unlock
 * cascade (unlike piety). Reserved for future SC-7+ work.
 */
export const NPC_DISPOSITION_CONFIG = {
  name: 'npc_disposition',
  range: { min: -100, max: 100 },
  defaultValue: 0,
  labelBands: [
    { atOrAbove: 75, label: 'devoted' },
    { atOrAbove: 50, label: 'allied' },
    { atOrAbove: 25, label: 'friendly' },
    { atOrAbove: -24, label: 'neutral' },
    { atOrAbove: -49, label: 'unfriendly' },
    { atOrAbove: -74, label: 'hostile' },
    { atOrAbove: -100, label: 'nemesis' }
  ],
  thresholds: [],
  auditTrail: { storage: AUDIT_STRATEGIES.INLINE_JSON },
  formatForPrompt: (current) => {
    const sign = current.score > 0 ? '+' : '';
    return `${current.label.toUpperCase()} (${sign}${current.score})`;
  },
  repository: {
    async readScore(contextKey) {
      const row = await dbGet(
        'SELECT disposition FROM npc_relationships WHERE character_id = ? AND npc_id = ?',
        [contextKey.characterId, contextKey.npcId]
      );
      return row ? row.disposition : null;
    },
    async writeScore(contextKey, newScore) {
      const label = mapToLabel(newScore, NPC_DISPOSITION_CONFIG.labelBands);
      await dbRun(
        `UPDATE npc_relationships SET
           disposition = ?, disposition_label = ?, updated_at = CURRENT_TIMESTAMP
         WHERE character_id = ? AND npc_id = ?`,
        [newScore, label, contextKey.characterId, contextKey.npcId]
      );
    },
    async readAuditTrail(contextKey, limit) {
      const row = await dbGet(
        'SELECT witnessed_deeds FROM npc_relationships WHERE character_id = ? AND npc_id = ?',
        [contextKey.characterId, contextKey.npcId]
      );
      if (!row) return [];
      let deeds;
      try { deeds = JSON.parse(row.witnessed_deeds || '[]'); }
      catch { deeds = []; }
      return deeds.slice(-limit).reverse().map(d => ({
        reason: d.deed,
        change: d.impact,
        date: d.date
      }));
    },
    async appendAuditEntry(contextKey, entry) {
      // Map abstraction shape → legacy `witnessed_deeds` shape so any UI
      // or debug code reading the column directly stays compatible.
      const row = await dbGet(
        'SELECT witnessed_deeds FROM npc_relationships WHERE character_id = ? AND npc_id = ?',
        [contextKey.characterId, contextKey.npcId]
      );
      let deeds;
      try { deeds = row ? JSON.parse(row.witnessed_deeds || '[]') : []; }
      catch { deeds = []; }
      deeds.push({
        deed: entry.reason,
        impact: entry.change,
        date: entry.date
      });
      await dbRun(
        `UPDATE npc_relationships SET
           witnessed_deeds = ?, updated_at = CURRENT_TIMESTAMP
         WHERE character_id = ? AND npc_id = ?`,
        [JSON.stringify(deeds), contextKey.characterId, contextKey.npcId]
      );
    }
  }
};

/**
 * NPC trust configuration — the second scalar on the same row. Range
 * -100..+100, default 0. No label bands (trust renders as raw integer
 * via getTrustLabel in dmPromptBuilder, kept consumer-side for now —
 * the label cuts are display-tier-only and don't drive game state).
 *
 * Audit strategy is NONE — trust has no equivalent of `witnessed_deeds`,
 * matching the legacy adjustTrust behavior (no audit recorded). If SC-5
 * or later wants a trust audit, add an INLINE_JSON column.
 */
export const NPC_TRUST_CONFIG = {
  name: 'npc_trust',
  range: { min: -100, max: 100 },
  defaultValue: 0,
  labelBands: [],
  thresholds: [],
  auditTrail: { storage: AUDIT_STRATEGIES.NONE },
  formatForPrompt: (current) => `Trust ${current.score}`,
  repository: {
    async readScore(contextKey) {
      const row = await dbGet(
        'SELECT trust_level FROM npc_relationships WHERE character_id = ? AND npc_id = ?',
        [contextKey.characterId, contextKey.npcId]
      );
      return row ? row.trust_level : null;
    },
    async writeScore(contextKey, newScore) {
      await dbRun(
        `UPDATE npc_relationships SET trust_level = ?, updated_at = CURRENT_TIMESTAMP
         WHERE character_id = ? AND npc_id = ?`,
        [newScore, contextKey.characterId, contextKey.npcId]
      );
    }
    // No appendAuditEntry / readAuditTrail — auditTrail.storage = NONE
    // means the abstraction skips the audit step entirely.
  }
};

/**
 * Adjust disposition (add/subtract from current value).
 * Migrated to standingScalar in Phase 3 SC-4.
 *
 * Pre-create-row lifecycle (`getOrCreateRelationship`) preserved
 * consumer-side. Math + clamp + audit-append now flow through
 * `adjustStanding`. Return shape unchanged (full relationship row).
 */
export async function adjustDisposition(characterId, npcId, change, reason = null) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  await adjustStanding(
    NPC_DISPOSITION_CONFIG,
    { characterId, npcId },
    change,
    { reason }
  );

  return getRelationshipById(rel.id);
}

/**
 * Adjust trust level. Migrated to standingScalar in Phase 3 SC-4.
 *
 * Trust shares the same `npc_relationships` row as disposition but is
 * a fully independent scalar — the dual-scalar exercise per spec §2.6.
 * No audit recorded (auditTrail.storage = NONE). Return shape unchanged.
 */
export async function adjustTrust(characterId, npcId, change) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  await adjustStanding(
    NPC_TRUST_CONFIG,
    { characterId, npcId },
    change
  );

  return getRelationshipById(rel.id);
}

/**
 * Record an interaction (increments times_met, updates last_interaction_date + game day)
 */
export async function recordInteraction(characterId, npcId, gameDate = null, gameDay = null) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  await dbRun(`
    UPDATE npc_relationships SET
      times_met = times_met + 1,
      last_interaction_date = ?,
      last_interaction_game_day = COALESCE(?, last_interaction_game_day),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `, [gameDate || new Date().toISOString(), gameDay, rel.id]);

  // Bump the NPC-side interaction counter used by the voice palette
  // auto-trigger (v1.0.33+). Generates a palette for minor NPCs once they
  // cross the 3-interaction threshold — important NPCs already got one at
  // creation time via generateVoicePaletteIfImportant.
  let newInteractionCount = null;
  try {
    await dbRun(
      'UPDATE npcs SET interaction_count = COALESCE(interaction_count, 0) + 1 WHERE id = ?',
      [npcId]
    );
    const row = await dbGet('SELECT interaction_count FROM npcs WHERE id = ?', [npcId]);
    newInteractionCount = row?.interaction_count ?? null;
  } catch (err) {
    // Silent-fail: interaction counter is best-effort. The column is added
    // in migration 040; older DBs may not have it until migration runs.
  }

  if (newInteractionCount !== null) {
    try {
      const { maybeGenerateOnInteraction } = await import('./npcVoiceService.js');
      maybeGenerateOnInteraction(npcId, newInteractionCount).catch(() => {});
    } catch (err) {
      // Silent-fail — voice palette is polish.
    }
  }

  // Check for reunion boost (14+ days since last interaction)
  if (gameDay && rel.last_interaction_game_day) {
    const daysAbsent = gameDay - rel.last_interaction_game_day;
    if (daysAbsent >= 14) {
      await applyReunionBoost(characterId, npcId, gameDay);
    }
  }

  return getRelationshipById(rel.id);
}

/**
 * Add a known fact (what NPC knows about character)
 */
export async function addKnownFact(characterId, npcId, fact) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const knownFacts = rel.known_facts || [];
  if (!knownFacts.includes(fact)) {
    knownFacts.push(fact);
    await dbRun(`
      UPDATE npc_relationships SET known_facts = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(knownFacts), rel.id]);
  }

  return getRelationshipById(rel.id);
}

/**
 * Add a player-known fact (what character knows about NPC)
 */
export async function addPlayerKnownFact(characterId, npcId, fact) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const playerFacts = rel.player_known_facts || [];
  if (!playerFacts.includes(fact)) {
    playerFacts.push(fact);
    await dbRun(`
      UPDATE npc_relationships SET player_known_facts = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(playerFacts), rel.id]);
  }

  return getRelationshipById(rel.id);
}

/**
 * Discover an NPC secret
 */
export async function discoverSecret(characterId, npcId, secret) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const secrets = rel.discovered_secrets || [];
  if (!secrets.includes(secret)) {
    secrets.push(secret);
    await dbRun(`
      UPDATE npc_relationships SET discovered_secrets = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(secrets), rel.id]);
  }

  return getRelationshipById(rel.id);
}

/**
 * Add a promise
 */
export async function addPromise(characterId, npcId, promise, options = {}) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const promises = rel.promises_made || [];
  promises.push({
    promise,
    made_date: new Date().toISOString(),
    status: 'pending',
    game_day_made: options.gameDay || null,
    deadline_game_day: options.deadlineGameDay || null,
    weight: options.weight || 'moderate'
  });

  await dbRun(`
    UPDATE npc_relationships SET promises_made = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `, [JSON.stringify(promises), rel.id]);

  return getRelationshipById(rel.id);
}

/**
 * Fulfill a promise
 */
export async function fulfillPromise(characterId, npcId, promiseIndex) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const promises = rel.promises_made || [];
  const promiseWeight = promises[promiseIndex]?.weight || 'moderate';
  if (promises[promiseIndex]) {
    promises[promiseIndex].status = 'fulfilled';
    promises[promiseIndex].fulfilled_date = new Date().toISOString();

    await dbRun(`
      UPDATE npc_relationships SET promises_made = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(promises), rel.id]);

    // Weight-aware effects are now handled by the caller (consequenceService / dmSession route)
  }

  return { rel: await getRelationshipById(rel.id), weight: promiseWeight };
}

/**
 * Add a debt
 */
export async function addDebt(characterId, npcId, debt) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const debts = rel.debts_owed || [];
  debts.push({
    type: debt.type || 'favor',
    description: debt.description,
    direction: debt.direction || 'npc_owes_player', // or 'player_owes_npc'
    created_date: new Date().toISOString(),
    status: 'outstanding'
  });

  await dbRun(`
    UPDATE npc_relationships SET debts_owed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `, [JSON.stringify(debts), rel.id]);

  return getRelationshipById(rel.id);
}

/**
 * Delete a relationship
 */
export async function deleteRelationship(id) {
  const result = await dbRun('DELETE FROM npc_relationships WHERE id = ?', [id]);
  return result.changes > 0;
}

// ============================================================
// ENHANCED RELATIONSHIP METHODS (Phase 2)
// ============================================================

/**
 * Add a rumor the NPC has heard about the character
 */
export async function addRumorHeard(characterId, npcId, rumor) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const rumors = rel.rumors_heard || [];
  rumors.push({
    rumor,
    heard_date: new Date().toISOString(),
    believed: true // NPC believes the rumor by default
  });

  await dbRun(`
    UPDATE npc_relationships SET rumors_heard = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `, [JSON.stringify(rumors), rel.id]);

  return getRelationshipById(rel.id);
}

/**
 * Mark a rumor as disproven
 */
export async function disproveRumor(characterId, npcId, rumorIndex) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const rumors = rel.rumors_heard || [];
  if (rumors[rumorIndex]) {
    rumors[rumorIndex].believed = false;
    rumors[rumorIndex].disproven_date = new Date().toISOString();

    await dbRun(`
      UPDATE npc_relationships SET rumors_heard = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(rumors), rel.id]);
  }

  return getRelationshipById(rel.id);
}

/**
 * Break a promise (has negative consequences)
 */
export async function breakPromise(characterId, npcId, promiseIndex, reason = null) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const promises = rel.promises_made || [];
  const promiseWeight = promises[promiseIndex]?.weight || 'moderate';
  if (promises[promiseIndex] && promises[promiseIndex].status === 'pending') {
    promises[promiseIndex].status = 'broken';
    promises[promiseIndex].broken_date = new Date().toISOString();
    promises[promiseIndex].broken_reason = reason;

    await dbRun(`
      UPDATE npc_relationships SET promises_made = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(promises), rel.id]);

    // Weight-aware effects are now handled by the caller (consequenceService)
    const { strainFromPromise } = await import('./companionStayService.js');
    await strainFromPromise(characterId, npcId, promises[promiseIndex].promise || promises[promiseIndex].text || reason, promiseWeight).catch((e) => console.error('[company] a broken promise was not weighed (non-fatal):', e.message));
  }

  return { rel: await getRelationshipById(rel.id), weight: promiseWeight };
}

/**
 * Settle a debt
 */
export async function settleDebt(characterId, npcId, debtIndex, howSettled = null) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const debts = rel.debts_owed || [];
  if (debts[debtIndex] && debts[debtIndex].status === 'outstanding') {
    debts[debtIndex].status = 'settled';
    debts[debtIndex].settled_date = new Date().toISOString();
    debts[debtIndex].how_settled = howSettled;

    await dbRun(`
      UPDATE npc_relationships SET debts_owed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(debts), rel.id]);

    // Settling a debt improves disposition
    const dispositionBonus = debts[debtIndex].direction === 'player_owes_npc' ? 10 : 5;
    await adjustDisposition(characterId, npcId, dispositionBonus, 'Settled a debt');
  }

  return getRelationshipById(rel.id);
}

/**
 * Forgive a debt (either party can forgive)
 */
export async function forgiveDebt(characterId, npcId, debtIndex) {
  const rel = await getOrCreateRelationship(characterId, npcId);

  const debts = rel.debts_owed || [];
  if (debts[debtIndex] && debts[debtIndex].status === 'outstanding') {
    debts[debtIndex].status = 'forgiven';
    debts[debtIndex].forgiven_date = new Date().toISOString();

    await dbRun(`
      UPDATE npc_relationships SET debts_owed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `, [JSON.stringify(debts), rel.id]);

    // Forgiving a debt is a positive action
    await adjustDisposition(characterId, npcId, 8, 'Debt was forgiven');
  }

  return getRelationshipById(rel.id);
}

/**
 * Get all NPCs who have heard a specific rumor (for rumor spreading)
 */
export async function getNpcsWhoHeardRumor(characterId, rumorText) {
  const rels = await getCharacterRelationships(characterId);
  return rels.filter(rel => {
    const rumors = rel.rumors_heard || [];
    return rumors.some(r => r.rumor.toLowerCase().includes(rumorText.toLowerCase()) && r.believed);
  });
}

/**
 * Get all pending promises for a character
 */
export async function getPendingPromises(characterId) {
  const rels = await getCharacterRelationships(characterId);
  const pendingPromises = [];

  for (const rel of rels) {
    const promises = rel.promises_made || [];
    promises.forEach((promise, index) => {
      if (promise.status === 'pending') {
        pendingPromises.push({
          npc_id: rel.npc_id,
          relationship_id: rel.id,
          promise_index: index,
          ...promise
        });
      }
    });
  }

  return pendingPromises;
}

/**
 * Get all outstanding debts for a character
 */
export async function getOutstandingDebts(characterId) {
  const rels = await getCharacterRelationships(characterId);
  const outstandingDebts = [];

  for (const rel of rels) {
    const debts = rel.debts_owed || [];
    debts.forEach((debt, index) => {
      if (debt.status === 'outstanding') {
        outstandingDebts.push({
          npc_id: rel.npc_id,
          relationship_id: rel.id,
          debt_index: index,
          ...debt
        });
      }
    });
  }

  return outstandingDebts;
}

/**
 * Get NPCs with specific disposition range
 */
export async function getNpcsByDispositionLabel(characterId, label) {
  const rels = await dbAll(`
    SELECT r.*, n.name as npc_name
    FROM npc_relationships r
    JOIN npcs n ON r.npc_id = n.id
    WHERE r.character_id = ? AND r.disposition_label = ?
    ORDER BY r.disposition DESC
  `, [characterId, label]);
  return rels.map(parseRelationshipJson);
}

/**
 * Get relationship summary for a character
 */
export async function getRelationshipSummary(characterId) {
  const rels = await getCharacterRelationships(characterId);

  const summary = {
    total: rels.length,
    by_disposition: {
      devoted: 0,
      allied: 0,
      friendly: 0,
      neutral: 0,
      unfriendly: 0,
      hostile: 0,
      nemesis: 0
    },
    pending_promises: 0,
    outstanding_debts_owed: 0,
    outstanding_debts_owed_to_player: 0,
    total_secrets_discovered: 0
  };

  for (const rel of rels) {
    // Count by disposition
    if (summary.by_disposition[rel.disposition_label] !== undefined) {
      summary.by_disposition[rel.disposition_label]++;
    }

    // Count pending promises
    const promises = rel.promises_made || [];
    summary.pending_promises += promises.filter(p => p.status === 'pending').length;

    // Count outstanding debts
    const debts = rel.debts_owed || [];
    for (const debt of debts) {
      if (debt.status === 'outstanding') {
        if (debt.direction === 'player_owes_npc') {
          summary.outstanding_debts_owed++;
        } else {
          summary.outstanding_debts_owed_to_player++;
        }
      }
    }

    // Count secrets
    const secrets = rel.discovered_secrets || [];
    summary.total_secrets_discovered += secrets.length;
  }

  return summary;
}

// ============================================================
// NPC CONVERSATION MEMORY
// ============================================================

/**
 * Save a conversation summary between player and NPC
 */
export async function saveNpcConversation(characterId, npcId, sessionId, gameDay, data) {
  const {
    summary,
    topics = [],
    tone = null,
    key_quotes = [],
    information_exchanged = null,
    importance = 'minor'
  } = data;

  if (!summary || summary.trim().length === 0) return null;

  const result = await dbRun(`
    INSERT INTO npc_conversations (
      character_id, npc_id, session_id, game_day,
      summary, topics, tone, key_quotes, information_exchanged, importance
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    characterId, npcId, sessionId, gameDay,
    summary.trim(),
    JSON.stringify(topics),
    tone,
    JSON.stringify(key_quotes),
    information_exchanged,
    importance
  ]);

  return Number(result.lastInsertRowid);
}

/**
 * Get recent conversations with a specific NPC (most recent first)
 */
export async function getRecentConversations(characterId, npcId, limit = 2) {
  const rows = await dbAll(`
    SELECT nc.*, ds.title as session_title,
           sc.session_number
    FROM npc_conversations nc
    LEFT JOIN dm_sessions ds ON nc.session_id = ds.id
    LEFT JOIN story_chronicles sc ON nc.session_id = sc.session_id
    WHERE nc.character_id = ? AND nc.npc_id = ?
    ORDER BY nc.created_at DESC
    LIMIT ?
  `, [characterId, npcId, limit]);

  return rows.map(parseConversationJson);
}

/**
 * Get all conversations for a character, grouped by NPC
 * Used for fetching conversation context at session start
 */
export async function getConversationsForCharacter(characterId) {
  const rows = await dbAll(`
    SELECT nc.*, n.name as npc_name,
           sc.session_number
    FROM npc_conversations nc
    JOIN npcs n ON nc.npc_id = n.id
    LEFT JOIN story_chronicles sc ON nc.session_id = sc.session_id
    WHERE nc.character_id = ?
    ORDER BY nc.npc_id, nc.created_at DESC
  `, [characterId]);

  // Group by npc_id, keeping last 5 per NPC for richer conversation history
  const grouped = {};
  for (const row of rows) {
    if (!grouped[row.npc_id]) {
      grouped[row.npc_id] = [];
    }
    if (grouped[row.npc_id].length < 5) {
      grouped[row.npc_id].push(parseConversationJson(row));
    }
  }

  return grouped;
}

function parseConversationJson(row) {
  return {
    ...row,
    topics: JSON.parse(row.topics || '[]'),
    key_quotes: JSON.parse(row.key_quotes || '[]')
  };
}

// ============================================================
// LOCATION-BASED QUERIES
// ============================================================

/**
 * Find NPCs at a given location that the player has met (have relationships).
 * Used by world event NPC effects to determine which NPCs are affected.
 */
export async function getNpcsByLocation(campaignId, locationName) {
  return dbAll(`
    SELECT DISTINCT n.id, n.name, n.occupation, n.current_location, n.lifecycle_status,
           r.disposition, r.trust_level, r.character_id
    FROM npcs n
    JOIN npc_relationships r ON r.npc_id = n.id
    JOIN characters c ON r.character_id = c.id
    WHERE c.campaign_id = ?
      AND n.lifecycle_status != 'deceased'
      AND n.current_location LIKE ?
  `, [campaignId, `%${locationName}%`]);
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function parseRelationshipJson(rel) {
  return {
    ...rel,
    witnessed_deeds: JSON.parse(rel.witnessed_deeds || '[]'),
    known_facts: JSON.parse(rel.known_facts || '[]'),
    rumors_heard: JSON.parse(rel.rumors_heard || '[]'),
    player_known_facts: JSON.parse(rel.player_known_facts || '[]'),
    discovered_secrets: JSON.parse(rel.discovered_secrets || '[]'),
    promises_made: JSON.parse(rel.promises_made || '[]'),
    debts_owed: JSON.parse(rel.debts_owed || '[]')
  };
}

// Legacy `getDispositionLabel` removed in Phase 3 SC-4 — superseded by
// `mapToLabel(disposition, NPC_DISPOSITION_CONFIG.labelBands)`. Verified
// no external callers via grep before deletion (the same name exists in
// server/config/eventTypes.js — different function, different signature).

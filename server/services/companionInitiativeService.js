/**
 * companionInitiativeService.js — Companion Engine (DM System Part 2)
 *
 * Companions are characters, not tools. This service gives the DM the
 * structured state it needs to run each companion as an autonomous agent:
 * what they're doing (task-holding), what they know (opacity) and how they
 * feel about the PC (relationship). Whose turn it is to speak is
 * companionFloorService; what they want is companionGoalService.
 *
 * No LLM calls here except where explicitly dependency-injected
 * (recruitment enrichment).
 *
 * Playbook rules implemented:
 *  R14 task-holding — a companion keeps their job until it changes
 *  R22 opacity — private knowledge stays private until the character reveals it
 *
 * Reuses the NPC complexity system for hidden-agenda rolls — nothing duplicated.
 */

import { dbGet, dbRun, dbAll } from '../database.js';
import { rollCompanionAgenda } from './npcComplexityService.js';
import { ensureCompanionSheet } from './companionSheetService.js';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function parseJson(value, fallback = null) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

const toJson = (v) => (v == null ? null : JSON.stringify(v));
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0));

// ---------------------------------------------------------------------------
// Task holding (R14)
//
// A companion keeps their job until the situation changes or the PC redirects.
// current_task JSON:
//   { description, assigned_by, assigned_day, status: 'active'|'done'|'dropped'|'interrupted' }
// ---------------------------------------------------------------------------

/**
 * Assign a task to a companion. Overwrites any previous task.
 * @param {number} companionId
 * @param {object} task { description, assignedBy?, assignedDay? }
 */
export async function setCompanionTask(companionId, task) {
  const record = {
    description: task.description,
    assigned_by: task.assignedBy || task.assigned_by || 'pc',
    assigned_day: task.assignedDay ?? task.assigned_day ?? null,
    status: 'active',
  };
  await dbRun(`UPDATE companions SET current_task = ? WHERE id = ?`, [
    toJson(record),
    companionId,
  ]);
  return record;
}

/** @returns {object|null} the companion's current task, parsed, or null. */
export async function getCompanionTask(companionId) {
  const row = await dbGet(`SELECT current_task FROM companions WHERE id = ?`, [companionId]);
  if (!row) return null;
  return parseJson(row.current_task, null);
}

/**
 * Close out a companion's task. The record is kept (status != active) so the
 * DM can reference what they were doing.
 */
export async function clearCompanionTask(companionId, outcome = 'done') {
  const task = await getCompanionTask(companionId);
  if (!task) return null;
  task.status = outcome; // 'done' | 'dropped' | 'interrupted'
  await dbRun(`UPDATE companions SET current_task = ? WHERE id = ?`, [
    toJson(task),
    companionId,
  ]);
  return task;
}

/** @returns {Array} companions currently holding an active task. */
export async function getCompanionsWithTasks() {
  // Companions have no name column — names live on npcs (via npc_id).
  const rows = await dbAll(
    `SELECT c.id, c.current_task, n.name AS name
       FROM companions c
       LEFT JOIN npcs n ON n.id = c.npc_id
      WHERE c.current_task IS NOT NULL`
  );
  return rows
    .map((r) => ({ id: r.id, name: r.name, task: parseJson(r.current_task, null) }))
    .filter((r) => r.task && r.task.status === 'active');
}

// ---------------------------------------------------------------------------
// Knowledge & opacity (R22, playbook R3)
//
// what_they_know JSON: [{ id, fact, known_to_pc, keywords }]
// The companion knows things the PC doesn't. The DM sees all of it; the
// player learns it only through play.
// ---------------------------------------------------------------------------

let factSeq = 0;
function newFactId() {
  factSeq += 1;
  return `ck_${Date.now().toString(36)}_${factSeq}`;
}

export async function addCompanionKnowledge(companionId, fact, opts = {}) {
  const row = await dbGet(`SELECT what_they_know FROM companions WHERE id = ?`, [companionId]);
  const knows = parseJson(row?.what_they_know, []) || [];
  const entry = {
    id: opts.id || newFactId(),
    fact,
    known_to_pc: !!opts.knownToPc,
    keywords: opts.keywords || [],
  };
  knows.push(entry);
  await dbRun(`UPDATE companions SET what_they_know = ? WHERE id = ?`, [
    toJson(knows),
    companionId,
  ]);
  return entry;
}

export async function getCompanionKnowledge(companionId, { privateOnly = false } = {}) {
  const row = await dbGet(`SELECT what_they_know FROM companions WHERE id = ?`, [companionId]);
  const knows = parseJson(row?.what_they_know, []) || [];
  return privateOnly ? knows.filter((k) => !k.known_to_pc) : knows;
}

/** Mark a private fact as now known to the PC (revealed through play). */
export async function revealKnowledgeToPc(companionId, factId) {
  const row = await dbGet(`SELECT what_they_know FROM companions WHERE id = ?`, [companionId]);
  const knows = parseJson(row?.what_they_know, []) || [];
  const entry = knows.find((k) => k.id === factId);
  if (!entry) return null;
  entry.known_to_pc = true;
  await dbRun(`UPDATE companions SET what_they_know = ? WHERE id = ?`, [
    toJson(knows),
    companionId,
  ]);
  return entry;
}

// ---------------------------------------------------------------------------
// Relationship to PC — trust / respect / friction, 0..100.
// Tracked, never narrated (playbook SS2: show, don't tell).
// ---------------------------------------------------------------------------

const DEFAULT_RELATIONSHIP = { trust: 50, respect: 50, friction: 0 };

export async function getRelationship(companionId) {
  const row = await dbGet(`SELECT relationship_to_pc FROM companions WHERE id = ?`, [
    companionId,
  ]);
  return { ...DEFAULT_RELATIONSHIP, ...(parseJson(row?.relationship_to_pc, {}) || {}) };
}

export async function updateRelationship(companionId, deltas = {}) {
  const rel = await getRelationship(companionId);
  for (const k of ['trust', 'respect', 'friction']) {
    if (deltas[k] != null) rel[k] = clamp(rel[k] + deltas[k], 0, 100);
  }
  await dbRun(`UPDATE companions SET relationship_to_pc = ? WHERE id = ?`, [
    toJson(rel),
    companionId,
  ]);
  return rel;
}

// ---------------------------------------------------------------------------
// Recruitment enrichment
//
// A new companion enters with:
//  1. a rolled hidden agenda (mechanical, via npcComplexityService — the
//     20/60/20 tier the SYSTEM rolled, content invented by the LLM only when
//     the tier needs it; surface tier needs no LLM at all),
//  2. a seeded relationship,
//  3. a thing they know that the PC doesn't (R22), when one is given or a model can write it.
// What they want for themselves is companionGoalService.
//
// If no llmCall is available and the rolled tier needs agenda content, the
// agenda is marked deferred — the session-load backfill (ensureComplexityTier
// / ensureAgendaContent on the companion's npcs row) completes it on next
// appearance. Recruitment never hard-fails for lack of an LLM.
// ---------------------------------------------------------------------------

async function llmSeedFact(llmCall, background) {
  try {
    const raw = await llmCall(
      `One secret or piece of personal history for a D&D companion ` +
        `(background: ${background || 'unknown'}) that they have NOT told the player ` +
        `character. One sentence. Return JSON only: {"fact":"...","keywords":["..."]}`
    );
    const parsed = JSON.parse(raw);
    return parsed.fact || null;
  } catch {
    return null;
  }
}

export async function enrichNewCompanion(companionId, opts = {}) {
  const { llmCall = null, background = '', seedFact = null } = opts;

  // 0. Real character sheet — generate/backfill class-based ability
  // scores + skill proficiencies (companionSheetService). Mechanical and
  // deterministic; never overwrites a real sheet. Best-effort.
  try {
    await ensureCompanionSheet(companionId);
  } catch (e) {
    console.warn('[companionEngine] sheet generation failed (non-fatal):', e.message);
  }

  // 1. Hidden agenda roll — mechanical.
  let agenda;
  try {
    agenda = await rollCompanionAgenda(companionId, llmCall);
  } catch (e) {
    // Non-surface tier rolled (and persisted by rollCompanionAgenda) but no
    // LLM to invent the content: defer the content. The tier is already set;
    // ensureAgendaContent on next appearance completes it.
    agenda = { deferred: true, error: String((e && e.message) || e) };
  }

  // 2. Seed relationship at neutral-with-history.
  const relationship = await updateRelationship(companionId, {});

  // 3. A private fact, when there is one. Nothing is made up to stand in for it.
  const fact = seedFact || (llmCall ? await llmSeedFact(llmCall, background) : null);
  const seedKnowledge = fact ? await addCompanionKnowledge(companionId, fact, { knownToPc: false }) : null;

  return { companionId, agenda, relationship, seedKnowledge };
}

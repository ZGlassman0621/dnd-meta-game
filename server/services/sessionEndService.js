/**
 * Session-End Service — the orchestrator.
 *
 * Pipeline: XP → downtime → domains (stub) → digest (stub) → sweep.
 * Each stage idempotent via session_end_runs. Failures don't block others.
 *
 * The XP stage pays what the session's log holds (xpService.payExperience): no model is asked, and
 * the payment and its own mark are one transaction. A payment that failed waits for the next
 * session's start, and holding it up never holds up play.
 */

import { dbAll, dbGet, dbRun } from '../database.js';
import { payExperience } from './xpService.js';
import { logFight, quietFloor } from './experienceLogService.js';
import { recordEnemies } from './enemyRecordService.js';
import { plainAccount } from './experienceTellService.js';
import { readDowntimeChoice, fullDowntime, shortSkip } from './downtimeService.js';
import { sweepDeferredResolutions } from './deferredResolutionSweep.js';
import { getClock } from './scheduleService.js';

const STAGES = ['xp', 'downtime', 'domains', 'digest', 'sweep'];

async function stageStatus(sessionId, stage) {
  return await dbGet(
    `SELECT status, detail_json FROM session_end_runs WHERE session_id = ? AND stage = ?`,
    [String(sessionId), stage]
  ) || null;
}

async function markStage(sessionId, stage, status, detail = null) {
  await dbRun(
    `INSERT INTO session_end_runs (session_id, stage, status, detail_json, completed_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(session_id, stage) DO UPDATE SET status=excluded.status, detail_json=excluded.detail_json, completed_at=excluded.completed_at`,
    [String(sessionId), stage, status, detail ? JSON.stringify(detail) : null]
  );
}

/** A session closed in the middle of a fight leaves it unfinished: written down so, and paid when it is finished. */
async function leaveFightOpen(sessionId, characterId) {
  const running = await dbGet('SELECT encounter_seq FROM combat_turn_state WHERE session_id = ? ORDER BY encounter_seq DESC LIMIT 1', [sessionId]);
  if (!running) return;
  await recordEnemies(sessionId, running.encounter_seq, characterId);
  await logFight(sessionId, running.encounter_seq, characterId, 'unfinished');
}

async function runXpStage(sessionId, { characterId }) {
  try {
    await leaveFightOpen(Number(sessionId), characterId).catch((e) => console.warn('[session-end] the fight left running could not be written:', e.message));
    await quietFloor(characterId, Number(sessionId)).catch((e) => console.warn('[session-end] the quiet entry could not be written:', e.message));
    const { again, ...account } = await payExperience(characterId, Number(sessionId));
    return { status: 'complete', ...(again ? { skipped: true } : {}), account, xpAwarded: account.total || 0 };
  } catch (e) {
    console.error(`[session-end] experience for session ${sessionId} was not paid; it is held for the next start:`, e.message);
    await markStage(sessionId, 'xp', 'failed', { error: e.message, characterId }).catch(() => {});
    return { status: 'failed', error: e.message, xpAwarded: 0 };
  }
}

// Exported for /end's no-actions path, which skips the rest of the pipeline.
export async function runDowntimeStage(sessionId, { characterId, campaignId, downtimeChoice, roster, spanDays }) {
  const existing = await stageStatus(sessionId, 'downtime');
  if (existing && existing.status === 'complete') return { skipped: true, ...JSON.parse(existing.detail_json || '{}') };
  await markStage(sessionId, 'downtime', 'started');
  try {
    let detail;
    const choice = readDowntimeChoice(downtimeChoice, spanDays);
    if (choice.path === 'clean') {
      detail = { path: 'clean', scheduled: 0 };
    } else if (choice.path === 'short') {
      detail = { path: 'short', ...await shortSkip(choice.days, campaignId) };
    } else {
      detail = { path: 'full', ...await fullDowntime(choice, { characterId, campaignId, roster: roster || [] }) };
    }
    await markStage(sessionId, 'downtime', 'complete', detail);
    return { status: 'complete', ...detail };
  } catch (e) {
    const detail = { error: e.message };
    await markStage(sessionId, 'downtime', 'failed', detail);
    return { status: 'failed', ...detail };
  }
}

async function runDomainsStage(sessionId) {
  const existing = await stageStatus(sessionId, 'domains');
  if (existing && existing.status === 'complete') return { skipped: true, ...JSON.parse(existing.detail_json || '{}') };
  await markStage(sessionId, 'domains', 'started');
  // STUB — steward data model (domains table, resolveDomainTurn) not built yet.
  console.log('[session-end] domain turns not yet implemented — skipping');
  const detail = { stub: true, note: 'domain turns not yet implemented', turnsResolved: 0 };
  await markStage(sessionId, 'domains', 'complete', detail);
  return { status: 'complete', ...detail };
}

async function runDigestStage(sessionId) {
  const existing = await stageStatus(sessionId, 'digest');
  if (existing && existing.status === 'complete') return { skipped: true, ...JSON.parse(existing.detail_json || '{}') };
  await markStage(sessionId, 'digest', 'started');
  // STUB — needs domain-turn outcomes (stage 3). When built: freeze treasury
  // delta, routine/notable/held items into narrative_queue as steward_digest.
  console.log('[session-end] digest pre-assembly not yet implemented — skipping');
  const detail = { stub: true, note: 'digest pre-assembly not yet implemented', itemsFrozen: 0 };
  await markStage(sessionId, 'digest', 'complete', detail);
  return { status: 'complete', ...detail };
}

async function runSweepStage(sessionId, { campaignId, characterId }) {
  const existing = await stageStatus(sessionId, 'sweep');
  if (existing && existing.status === 'complete') return { skipped: true, ...JSON.parse(existing.detail_json || '{}') };
  await markStage(sessionId, 'sweep', 'started');
  try {
    // Both day scales: companion activities are on the absolute counter,
    // commission deadlines on day-of-year (G-3). See deferredResolutionSweep.js.
    const clock = await getClock(campaignId);
    const result = await sweepDeferredResolutions(campaignId, characterId, clock);
    await markStage(sessionId, 'sweep', 'complete', { ...result });
    return { status: 'complete', ...result };
  } catch (e) {
    const detail = { error: e.message };
    await markStage(sessionId, 'sweep', 'failed', detail);
    return { status: 'failed', ...detail };
  }
}

export async function endSession(sessionId, options = {}) {
  if (!sessionId) throw new Error('endSession: sessionId required');
  const { characterId = null, campaignId = null,
    downtimeChoice = { path: 'clean' }, roster = [], spanDays = 0 } = options;
  // Pipeline order: XP → downtime → domains → digest → sweep.
  const xp = await runXpStage(sessionId, { characterId });
  const downtime = await runDowntimeStage(sessionId, { characterId, campaignId, downtimeChoice, roster, spanDays });
  const domains = await runDomainsStage(sessionId);
  const digest = await runDigestStage(sessionId);
  const sweep = await runSweepStage(sessionId, { campaignId, characterId });
  return { xp, downtime, domains, digest, sweep };
}

/**
 * Pay whatever an earlier session's end could not: every one of this character's ended sessions
 * whose payment failed. Called at the next session's start.
 * Paying twice is impossible (payExperience marks itself in the same transaction) and a payment
 * that fails again waits again. Never throws. Returns the accounts paid now, with their telling.
 */
export async function retryHeldXpAwards(characterId) {
  const out = [];
  if (characterId == null) return out;
  let rows = [];
  try {
    rows = await dbAll(`SELECT d.id, d.rewards FROM session_end_runs r JOIN dm_sessions d ON CAST(d.id AS TEXT) = r.session_id
      WHERE d.character_id = ? AND r.stage = 'xp' AND r.status <> 'complete' AND d.status = 'completed' ORDER BY d.id`, [characterId]);
  } catch (e) { console.warn('[session-end] held experience lookup failed:', e.message); }
  for (const row of rows) {
    const xp = await runXpStage(row.id, { characterId });
    if (xp.status !== 'complete') { out.push({ sessionId: row.id, status: 'failed', error: xp.error }); continue; }
    const telling = plainAccount(xp.account);
    await dbRun('UPDATE dm_sessions SET rewards = ? WHERE id = ?', [JSON.stringify({ ...safeJson(row.rewards), xp: xp.xpAwarded, held: false, account: xp.account, telling }), row.id])
      .catch((e) => console.warn('[session-end] the held award was paid but not noted on its session:', e.message));
    out.push({ sessionId: row.id, status: 'complete', xpAwarded: xp.xpAwarded, account: xp.account, telling });
  }
  return out;
}

function safeJson(text, fallback = {}) {
  if (!text) return fallback;
  try { return JSON.parse(text) ?? fallback; } catch { return fallback; }
}

export async function getEndStatus(sessionId) {
  const out = {};
  for (const stage of STAGES) {
    const row = await stageStatus(sessionId, stage);
    out[stage] = row ? row.status : 'not_started';
  }
  return out;
}

export default { endSession, getEndStatus, retryHeldXpAwards };



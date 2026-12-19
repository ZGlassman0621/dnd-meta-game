/**
 * The main voice's spend meter (kimi-integration, Zach 2026-12-18).
 *
 * Every paid call is recorded (voice_spend, migration 131) with the tokens the
 * provider reported and the cost priced from them. Totals per session and per
 * calendar month (UTC) are read back for the out-of-character display
 * (pre-session meeting, settings) and for the monthly ceiling.
 *
 * Ceiling: VOICE_MONTHLY_CEILING_USD; unset means no cap (the default until
 * Zach names one). The meter runs either way. At the ceiling llm.js sends the
 * call to the fallback voice instead and says so out of character.
 *
 * Recording is best-effort: a failed write is logged and never fails a turn.
 */

import { dbGet, dbRun } from '../database.js';
import { monthlyCeilingUsd } from './localModels.js';

export function monthOf(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export async function recordSpend({ sessionId = null, role, purpose = null, effort = null, usage = null, costUsd = 0, latencyMs = null, outcome = 'ok' }) {
  try {
    await dbRun(
      `INSERT INTO voice_spend (month, session_id, role, purpose, effort, input_tokens, cached_tokens, output_tokens, cost_usd, latency_ms, outcome)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [monthOf(), sessionId != null && Number.isFinite(Number(sessionId)) ? Number(sessionId) : null, role, purpose, effort,
        usage?.input_tokens || 0, usage?.cached_tokens || 0, usage?.output_tokens || 0, costUsd || 0, latencyMs, outcome]
    );
  } catch (e) {
    console.warn('[voice-spend] record failed (non-fatal):', e?.message);
  }
}

async function totalWhere(where, params) {
  const row = await dbGet(
    `SELECT COUNT(*) AS calls, COALESCE(SUM(cost_usd), 0) AS cost, COALESCE(SUM(input_tokens), 0) AS input,
            COALESCE(SUM(cached_tokens), 0) AS cached, COALESCE(SUM(output_tokens), 0) AS output
       FROM voice_spend WHERE ${where}`,
    params
  );
  return {
    calls: Number(row?.calls || 0),
    costUsd: Number(row?.cost || 0),
    inputTokens: Number(row?.input || 0),
    cachedTokens: Number(row?.cached || 0),
    outputTokens: Number(row?.output || 0),
  };
}

export async function monthTotal(month = monthOf()) {
  return totalWhere('month = ?', [month]);
}

export async function sessionTotal(sessionId) {
  return totalWhere('session_id = ?', [Number(sessionId)]);
}

/** True when a ceiling is set and this month's spend has reached it. */
export async function ceilingReached() {
  const ceiling = monthlyCeilingUsd();
  if (ceiling == null) return false;
  try {
    return (await monthTotal()).costUsd >= ceiling;
  } catch {
    return false;
  }
}

/** The out-of-character spend summary: this session (if given), this month, the ceiling. */
export async function spendSummary(sessionId = null) {
  const month = await monthTotal();
  const ceiling = monthlyCeilingUsd();
  return {
    session: sessionId != null ? await sessionTotal(sessionId) : null,
    month,
    monthLabel: monthOf(),
    ceilingUsd: ceiling,
    ceilingReached: ceiling != null && month.costUsd >= ceiling,
  };
}

export default { monthOf, recordSpend, monthTotal, sessionTotal, ceilingReached, spendSummary };

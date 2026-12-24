/**
 * Turn-level pieces of the main voice (kimi-integration, 2026-12-18):
 *
 *  - turnEffort(): how hard Kimi thinks on this turn. Thinking is where the
 *    latency lives, so ordinary narration and talk get 'low'; a boss fight or
 *    a negotiation gets 'high'. (Campaign generation gets 'high' in llm.js by
 *    its role.) Builder's heuristics, stated here so they can be changed:
 *      boss fight   — a fight is running and a standing enemy has a proper
 *                     name (no trailing number, so not "Cultist 2") and at
 *                     least BOSS_MIN_HP hit points
 *      negotiation  — the player's words bargain, haggle, parley, ransom,
 *                     offer terms or a deal, or ask for or offer surrender
 *
 *  - repairMarkers(): a Kimi reply whose marker failed validation gets ONE
 *    cheap re-ask for the marker alone (low effort, no history, a few hundred
 *    tokens), never a re-narration. A valid repair replaces the broken marker
 *    in the reply before dispatch. A failed repair leaves the reply as it was:
 *    the broken marker does not dispatch (validation stands, as before), the
 *    existing correction loop still queues its note, and the miss is logged.
 */

import { dbAll } from '../database.js';
import { MARKER_SCHEMAS, validateDmMarkers } from './markerSchemas.js';
import { kimiChat } from './moonshotProvider.js';
import { recordSpend, ceilingReached } from './voiceSpendService.js';
import { kimiKeyPresent } from './localModels.js';

export const BOSS_MIN_HP = 30;

const NEGOTIATION = /\b(negotiat\w*|bargain\w*|haggl\w*|barter\w*|parley\w*|ransom\w*|truce|surrender\w*|bribe\w*|my terms|your terms|(?:a|the|our|this) deal|make (?:a|you an?) offer|counter-?offer)\b/i;

export function isNegotiation(action) {
  return NEGOTIATION.test(String(action || ''));
}

export function isBoss(enemy) {
  return !!enemy && !/\d\s*$/.test(String(enemy.name || '').trim()) && Number(enemy.max_hp) >= BOSS_MIN_HP;
}

/** 'low' | 'high' for this turn. */
export async function turnEffort({ action, sessionId, encounterSeq = null }) {
  if (isNegotiation(action)) return 'high';
  if (encounterSeq != null) {
    try {
      const standing = await dbAll("SELECT name, max_hp FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active'", [Number(sessionId), encounterSeq]);
      if (standing.some(isBoss)) return 'high';
    } catch { /* low is the safe default */ }
  }
  return 'low';
}

function fieldList(schemaKey) {
  const fields = MARKER_SCHEMAS[schemaKey]?.fields || {};
  return Object.entries(fields).map(([name, spec]) => {
    const kind = spec.type === 'enum' && Array.isArray(spec.enum) ? `one of ${spec.enum.join('|')}` : spec.type;
    return `${name} (${kind}${spec.required ? ', required' : ''})`;
  }).join('; ');
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The broken marker as it stands in the text, or null. */
function findMarker(text, schemaKey, rawBody) {
  const body = String(rawBody || '').trim();
  const re = body
    ? new RegExp(`\\[${schemaKey}\\s*:\\s*${escapeRe(body)}\\s*\\]`, 'i')
    : new RegExp(`\\[${schemaKey}\\s*(?::\\s*)?\\]`, 'i');
  return text.match(re)?.[0] || null;
}

/**
 * @returns {Promise<{ text, repaired: string[], missed: string[] }>}
 */
export async function repairMarkers(text, { sessionId = null, ask = null } = {}) {
  const out = { text, repaired: [], missed: [] };
  if (!text || typeof text !== 'string') return out;
  const { failures } = validateDmMarkers(text);
  if (!failures.length) return out;
  if (!ask && (!kimiKeyPresent() || await ceilingReached())) {
    out.missed = failures.map((f) => f.schemaKey);
    console.warn(`[marker-repair] session ${sessionId}: no repair possible now; missed ${out.missed.join(', ')}`);
    return out;
  }
  const askKimi = ask || (async (prompt) => {
    const r = await kimiChat({
      systemPrompt: 'You repair one game marker. Reply with only the corrected marker in square brackets, on one line, and nothing else. Keep every value the original gave unless the error names it.',
      messages: [{ role: 'user', content: prompt }],
      maxTokens: 600,
      effort: 'low',
    });
    await recordSpend({ sessionId, role: 'dm', purpose: 'marker_repair', effort: r.effort, usage: r.usage, costUsd: r.costUsd, latencyMs: r.latencyMs });
    return r.text;
  });
  for (const f of failures) {
    const original = findMarker(out.text, f.schemaKey, f.rawBody);
    if (!original) { out.missed.push(f.schemaKey); continue; }
    const errors = (f.errors || []).map((e) => `${e.field} ${e.reason}`).join('; ');
    const prompt = `This marker did not validate:\n${original}\nError: ${errors}\nMarker fields: ${fieldList(f.schemaKey)}\nWrite the corrected [${f.schemaKey}: ...] marker.`;
    let fixed = null;
    try {
      const reply = String(await askKimi(prompt) || '');
      fixed = reply.match(new RegExp(`\\[${f.schemaKey}(?:\\s*:[^\\]]*)?\\]`, 'i'))?.[0] || null;
    } catch (e) {
      console.warn(`[marker-repair] re-ask failed: ${e?.message}`);
    }
    const check = fixed ? validateDmMarkers(fixed) : null;
    if (fixed && !check.failures.length && check.validByKey[f.schemaKey]?.length) {
      out.text = out.text.replace(original, fixed);
      out.repaired.push(f.schemaKey);
    } else {
      out.missed.push(f.schemaKey);
    }
  }
  if (out.repaired.length) console.log(`[marker-repair] session ${sessionId}: repaired ${out.repaired.join(', ')}`);
  if (out.missed.length) console.warn(`[marker-repair] session ${sessionId}: MISSED ${out.missed.join(', ')} — the turn stands without it`);
  return out;
}

/**
 * A blow with no fight on record (combat-systems-review, scene 1 live): the DM wrote the
 * attack and forgot to open the fight, so it was refused and the player's charge came to
 * nothing. The fight is opened here instead. On the main voice the DM names everybody who
 * is in it, in one marker; failing that, whoever was struck at is.
 */
export async function openMissingFight(text, { sessionId = null, action = '', scene = '', isPlayer = () => false, online = false, ask = null } = {}) {
  const src = String(text || '');
  if (/\[COMBAT_START\b/i.test(src)) return { text: src, opened: null };
  const { validByKey } = validateDmMarkers(src);
  const list = (k) => [].concat(validByKey?.[k] || []);
  const foes = [...new Set([...list('ATTACK').filter((a) => isPlayer(a.Attacker) && !isPlayer(a.Target)).map((a) => a.Target), ...list('ENEMY_ATTACK').map((a) => a.Enemy)].filter(Boolean).map(String))];
  if (!foes.length) return { text: src, opened: null };
  let marker = null;
  if (ask || (online && kimiKeyPresent() && !(await ceilingReached()))) {
    try {
      const prompt = `The scene so far:\n${String(scene).slice(-1500)}\n\nThe player: ${String(action).slice(0, 600)}\n\nThe reply: ${src.slice(0, 1500)}\n\nA fight has begun and nobody opened it. Write [COMBAT_START: Enemies="name, name, name"] with everybody who is in it against the player, each one listed, plain names without numbers.`;
      const answer = ask ? await ask(prompt) : await (async () => {
        const r = await kimiChat({ systemPrompt: 'You write one game marker. Reply with only the marker in square brackets, on one line, and nothing else.', messages: [{ role: 'user', content: prompt }], maxTokens: 600, effort: 'low' });
        await recordSpend({ sessionId, role: 'dm', purpose: 'open_fight', effort: r.effort, usage: r.usage, costUsd: r.costUsd, latencyMs: r.latencyMs });
        return r.text;
      })();
      const m = String(answer || '').match(/\[COMBAT_START\b[^\]]*\]/i)?.[0];
      if (m && validateDmMarkers(m).validByKey.COMBAT_START) marker = m;
    } catch (e) { console.warn(`[open-fight] ask failed: ${e?.message}`); }
  }
  marker ||= `[COMBAT_START: Enemies="${foes.map((n) => n.replace(/\s+\d+$/, '')).join(', ')}"]`;
  console.log(`[open-fight] session ${sessionId}: ${marker}`);
  return { text: `${src.trim()}\n${marker}`, opened: marker };
}

export default { turnEffort, repairMarkers, openMissingFight, isNegotiation, isBoss, BOSS_MIN_HP };

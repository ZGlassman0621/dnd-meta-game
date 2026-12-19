/**
 * LLM client — every AI call in the game goes through here. Which voice
 * answers is decided per ROLE in localModels.js; callers name a role, never a
 * model.
 *
 * Main voice (kimi-integration, Zach 2026-12-18): roles Kimi serves
 * (voiceFor(role) === 'kimi') go to Kimi K3.1 Pro (moonshotProvider.js) first.
 * One retry on a timeout, a dropped connection, a server error or an empty
 * reply. A missing key, the monthly ceiling, or a second failure sends THAT
 * call to gemma through Ollama, below, with a plain out-of-character note
 * queued for the session (voiceChannel.js). The caller sees one reply either
 * way, so the player's turn and the scene are never lost. Every paid call is
 * metered (voiceSpendService.js). Everything below this header is the Ollama
 * (gemma) path, unchanged.
 *
 * Replaced, in the local-model-only job: the cloud-model API client,
 * llmClient.js and ollama.js (the old Ollama fallback). The function names
 * and argument order match that old client on purpose, so each call
 * site changed in one small edit: the model argument became a role.
 *
 *   chat(systemPrompt, messages, maxRetries, role, maxTokens, rawResponse, options)
 *
 * Request shape (Ollama /api/chat):
 *   - The system prompt goes first as a `system` message. The DM prompt's
 *     cache-tier markers (<!-- CACHE_BREAK:... -->) were for the old cloud model's prompt
 *     cache; they mean nothing to Ollama and are stripped.
 *   - `options.num_ctx` is ALWAYS sent (localModels.contextWindow()). Without
 *     it Ollama runs at its own small default window and silently drops the
 *     start of a long prompt — the DM rules.
 *   - `options.num_predict` is the caller's maxTokens. A reply cut off there
 *     (done_reason 'length') loses the markers at its end; that is logged.
 *   - `think` is off unless OLLAMA_THINK=true. Thinking text, if any, comes
 *     back in a separate field and is never shown to the player.
 *   - The reply is STREAMED and accumulated. A long generation can take longer
 *     than Node's 300 s wait for response headers; streaming sends headers at
 *     once. The test stub may answer with a single JSON object instead — one
 *     line of NDJSON — and that parses the same way.
 *   - `keep_alive: '30m'` keeps the model loaded between turns, so the
 *     player's thinking time does not cost a model reload.
 */

import {
  modelFor,
  roleModels,
  requiredModels,
  ollamaUrl,
  contextWindow,
  thinkingEnabled,
  voiceFor,
  mainVoice,
  kimiKeyPresent,
  KIMI_MODEL,
} from './localModels.js';
import { kimiChat, costOf } from './moonshotProvider.js';
import { recordSpend, ceilingReached } from './voiceSpendService.js';
import { noteVoice } from './voiceChannel.js';

// Player-facing text for the tagged failures: no model, provider or computing
// words (creator immersion rule, game-wide). The technical detail goes to the
// server console instead.
export const PLAYER_TEXT = Object.freeze({
  unavailable: "Your Dungeon Master can't be reached right now. Give it a moment, then try again; if it keeps happening, the game's setup needs checking.",
  missing: "Your Dungeon Master isn't fully set up on this computer yet, so the game's setup needs finishing before play.",
});

// Ceiling for an interactive DM turn (opening, continuation). A ceiling, not a
// spend; overridable for slower machines.
const GAMEPLAY_MAX_TOKENS = Number(process.env.DM_MAX_TOKENS || 4000);

const KEEP_ALIVE = '30m';

/** Always reported by checkStatus — the game has exactly one provider. */
const PROVIDER = 'Ollama (local)';

const CACHE_BREAK_RE = /\n*<!-- CACHE_BREAK:[A-Z_]+ -->\n*/g;

/** Strip the old prompt-cache markers; keep paragraph spacing. */
export function stripCacheMarkers(systemPrompt) {
  if (!systemPrompt || typeof systemPrompt !== 'string') return systemPrompt;
  return systemPrompt.replace(CACHE_BREAK_RE, '\n\n');
}

/**
 * Remove chain-of-thought blocks some models write inline, including an
 * orphan open tag (cut off mid-thought) or orphan close tag.
 */
function stripThinkingTokens(text) {
  if (!text) return text;
  let out = text
    .replace(/<think>[\s\S]*?<\/think>\s*/gi, '')
    .replace(/<thinking>[\s\S]*?<\/thinking>\s*/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>\s*/gi, '');
  if (/<\/think>/i.test(out) && !/<think>/i.test(out)) {
    out = out.replace(/^[\s\S]*?<\/think>\s*/i, '');
  }
  if (/<think>/i.test(out) && !/<\/think>/i.test(out)) {
    out = out.replace(/<think>[\s\S]*$/i, '');
  }
  return out;
}

/** Remove meta-commentary that should never reach the player. */
function cleanupResponse(text) {
  if (!text) return text;
  return stripThinkingTokens(text)
    .replace(/\n*\(Note:[\s\S]*?\)\.?\s*$/gi, '')
    .replace(/\n*\(This (?:scene |establishes|is the beginning)[\s\S]*?\)\.?\s*$/gi, '')
    .replace(/\n*\[Note:[\s\S]*?\]\.?\s*$/gi, '')
    .replace(/\n+Note:.*$/gi, '')
    .replace(/\n*\*+(?:Note|DM|Behind the scenes)[\s\S]*?\*+\.?\s*$/gi, '')
    .trim();
}

/**
 * Is Ollama reachable, and is every model the configured roles need installed?
 *
 *   { available: true, models, role_models, required_models, url, context_window }
 *   { available: false, error_code: 'unreachable' | 'no_model', error, ... }
 *
 * `error` is written for the player: it says what to do.
 */
export async function checkStatus() {
  const local = await ollamaStatus();
  const voice = voiceFor('dm');
  // The main voice is ready with its key and under the ceiling; then the game
  // can play with Ollama down (a failed call still falls back per turn).
  const voiceReady = voice === 'kimi' && kimiKeyPresent() && !(await ceilingReached());
  const status = { ...local, main_voice: mainVoice(), dm_voice: voice, voice_ready: voiceReady, fallback_ready: !!local.available };
  if (voice === 'kimi') status.voice_model = KIMI_MODEL;
  if (voiceReady) {
    status.available = true;
    delete status.error;
    delete status.error_code;
  } else if (!status.available) {
    // The technical detail stays in `technical` (and the server console); the
    // player reads plain words.
    status.technical = local.error;
    status.error = local.error_code === 'no_model' ? PLAYER_TEXT.missing : PLAYER_TEXT.unavailable;
  }
  return status;
}

/** Is Ollama reachable, with every model the gemma roles need installed? */
async function ollamaStatus() {
  const url = ollamaUrl();
  const role_models = roleModels();
  const required_models = requiredModels();
  try {
    const response = await fetch(`${url}/api/tags`);
    if (!response.ok) {
      return {
        available: false,
        provider: PROVIDER,
        error_code: 'unreachable',
        error: `Ollama answered with HTTP ${response.status} at ${url}.`,
        role_models,
        required_models,
        url,
      };
    }
    const data = await response.json();
    const models = data.models || [];
    const installed = new Set(models.flatMap((m) => [m.name, m.model]).filter(Boolean));
    const missing = required_models.filter((m) => !installed.has(m));
    if (missing.length > 0) {
      return {
        available: false,
        provider: PROVIDER,
        error_code: 'no_model',
        error: `Ollama is running, but ${missing.join(', ')} is not installed. Run \`ollama pull ${missing[0]}\`.`,
        missing_models: missing,
        models,
        role_models,
        required_models,
        url,
      };
    }
    return {
      available: true,
      provider: PROVIDER,
      models,
      role_models,
      required_models,
      url,
      context_window: contextWindow(),
    };
  } catch {
    return {
      available: false,
      error_code: 'unreachable',
      error: `Can't reach Ollama at ${url}. Start Ollama, then try again.`,
      role_models,
      required_models,
      url,
      provider: PROVIDER,
    };
  }
}

/** Installed Ollama models ([] if Ollama is unreachable). */
export async function listModels() {
  try {
    const response = await fetch(`${ollamaUrl()}/api/tags`);
    if (!response.ok) return [];
    const data = await response.json();
    return data.models || [];
  } catch {
    return [];
  }
}

function isConnectionError(error) {
  const code = error?.cause?.code || error?.code;
  return (
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'UND_ERR_SOCKET' ||
    /fetch failed|socket|ECONNRESET|ECONNREFUSED/i.test(error?.message || '')
  );
}

/** Parse an Ollama /api/chat body: NDJSON stream, or one JSON object. */
function parseChatBody(text) {
  let content = '';
  let thinking = '';
  let final = null;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (obj.error) throw new Error(`Ollama error: ${obj.error}`);
    if (obj.message?.content) content += obj.message.content;
    if (obj.message?.thinking) thinking += obj.message.thinking;
    if (obj.done) final = obj;
  }
  return { content, thinking, final };
}

/**
 * Send messages to the local model for a role and return the reply text.
 *
 * @param {string} systemPrompt
 * @param {Array<{role,content}>} messages  history; any `system` entries are
 *        dropped (the systemPrompt argument is the system message)
 * @param {number} maxRetries  attempts on a connection error (Ollama
 *        restarting, model loading). Model errors are not retried.
 * @param {string} role  'dm' | 'summary' | 'extraction' | 'generation' | 'planner' | 'extractor'
 * @param {number} maxTokens  reply ceiling (num_predict)
 * @param {boolean} rawResponse  true: return the text as-is (JSON callers);
 *        false: strip meta-commentary for the player
 * @param {object} options  { onApiMeta?: fn({model, role, usage, stop_reason}),
 *        sessionId?, format?: JSON schema the reply must follow (thinking is
 *        then off), temperature?, seed? }
 */
export async function chat(systemPrompt, messages, maxRetries = 3, role = 'dm', maxTokens = 2000, rawResponse = false, options = {}) {
  // Main voice first, when it serves this role. A JSON-schema call (`format`)
  // is Ollama's own guarantee and stays on gemma.
  if (voiceFor(role) === 'kimi' && !options?.format) {
    const spoken = await kimiTurn(systemPrompt, messages, role, maxTokens, options);
    if (spoken != null) return rawResponse ? stripThinkingTokens(spoken).trim() : cleanupResponse(spoken);
  }
  return ollamaChat(systemPrompt, messages, maxRetries, role, maxTokens, rawResponse, options);
}

/** Can a retry help? Timeouts, dropped connections, rate limits, server errors and empty replies. */
function retryable(err) {
  if (['timeout', 'network', 'empty'].includes(err?.kind)) return true;
  return err?.kind === 'http' && (err.status === 429 || err.status >= 500);
}

/**
 * The main voice's attempt at a call: the reply text, or null when the call
 * must go to the fallback voice (the reason is noted for the session).
 *
 * options used here: sessionId, effort ('low' | 'high' | 'max'; default low,
 * high for the generation role), onDelta (display stream), onApiMeta,
 * onVoice({ voice, reason }), purpose (spend label).
 */
async function kimiTurn(systemPrompt, messages, role, maxTokens, options = {}) {
  const sessionId = options?.sessionId ?? null;
  const tell = (voice, reason = null) => {
    if (typeof options?.onVoice === 'function') { try { options.onVoice({ voice, reason }); } catch { /* informational */ } }
  };
  const fallback = (reason, detail) => {
    console.warn(`[voice] ${role} call to the fallback voice: ${reason}${detail ? ` (${detail})` : ''}`);
    noteVoice(sessionId, reason);
    tell('gemma', reason);
    if (typeof options?.onDelta === 'function') { try { options.onDelta(''); } catch { /* display only */ } }
    return null;
  };
  if (!kimiKeyPresent()) return fallback('no_key');
  if (await ceilingReached()) return fallback('ceiling');

  const effort = options?.effort || (role === 'generation' ? 'high' : 'low');
  const system = stripCacheMarkers(systemPrompt);
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const r = await kimiChat({ systemPrompt: system, messages, maxTokens, effort, onDelta: options?.onDelta || null });
      await recordSpend({ sessionId, role, purpose: options?.purpose || null, effort: r.effort, usage: r.usage, costUsd: r.costUsd, latencyMs: r.latencyMs, outcome: attempt === 1 ? 'ok' : 'ok_retry' });
      if (typeof options?.onApiMeta === 'function') {
        try {
          options.onApiMeta({
            model: r.model,
            role,
            voice: 'kimi',
            usage: { input_tokens: r.usage?.input_tokens ?? null, output_tokens: r.usage?.output_tokens ?? null, cache_read_input_tokens: r.usage?.cached_tokens ?? 0 },
            stop_reason: r.finish ?? null,
            cost_usd: r.costUsd,
            latency_ms: r.latencyMs,
            effort: r.effort,
          });
        } catch (e) { console.warn('[llm.chat] onApiMeta callback error:', e?.message); }
      }
      if (r.finish === 'length') console.warn(`⚠️ Main voice reply TRUNCATED at max_tokens (role ${role}, effort ${r.effort}). Markers at the end of the reply may be lost.`);
      tell('kimi');
      return r.text;
    } catch (err) {
      lastErr = err;
      // An empty reply was still billed: meter it.
      if (err?.usage) await recordSpend({ sessionId, role, purpose: options?.purpose || null, effort, usage: err.usage, costUsd: costOf(err.usage), latencyMs: err.latencyMs ?? null, outcome: 'empty' });
      console.warn(`[voice] main voice attempt ${attempt}/2 failed: ${err?.message}`);
      if (err?.kind === 'no_key') return fallback('no_key');
      if (!retryable(err)) break;
      if (typeof options?.onDelta === 'function') { try { options.onDelta(''); } catch { /* display only */ } }
    }
  }
  return fallback('unreachable', lastErr?.message);
}

/** The gemma path through Ollama (the whole client before kimi-integration). */
async function ollamaChat(systemPrompt, messages, maxRetries = 3, role = 'dm', maxTokens = 2000, rawResponse = false, options = {}) {
  const model = modelFor(role);
  const url = `${ollamaUrl()}/api/chat`;

  const ollamaMessages = [];
  const system = stripCacheMarkers(systemPrompt);
  if (system) ollamaMessages.push({ role: 'system', content: system });
  for (const m of messages || []) {
    if (!m || m.role === 'system') continue;
    ollamaMessages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content });
  }

  const body = {
    model,
    messages: ollamaMessages,
    stream: true,
    think: thinkingEnabled(),
    keep_alive: KEEP_ALIVE,
    options: {
      num_ctx: contextWindow(),
      num_predict: maxTokens,
    },
  };
  if (options?.format) Object.assign(body, { format: options.format, think: false });
  for (const k of ['temperature', 'seed']) if (options?.[k] !== undefined) body.options[k] = options[k];

  let lastError;
  const attempts = Math.max(1, maxRetries);
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        if (response.status === 404) {
          console.warn(`[llm] ${model} is not installed in Ollama. Run \`ollama pull ${model}\`.`);
          throw new Error(`LOCAL_MODEL_MISSING: ${PLAYER_TEXT.missing}`);
        }
        throw new Error(`Ollama error (HTTP ${response.status}): ${errText.slice(0, 300)}`);
      }

      const { content, final } = parseChatBody(await response.text());

      if (typeof options?.onApiMeta === 'function') {
        try {
          options.onApiMeta({
            model: final?.model || model,
            role,
            voice: 'gemma',
            usage: {
              input_tokens: final?.prompt_eval_count ?? null,
              output_tokens: final?.eval_count ?? null,
            },
            stop_reason: final?.done_reason ?? null,
          });
        } catch (e) {
          console.warn('[llm.chat] onApiMeta callback error:', e?.message);
        }
      }

      if (final?.done_reason === 'length') {
        console.warn(`⚠️ Local model reply TRUNCATED at num_predict=${maxTokens} (role ${role}, model ${model}). Markers at the end of the reply may be lost.`);
      }

      return rawResponse ? stripThinkingTokens(content).trim() : cleanupResponse(content);
    } catch (error) {
      lastError = error;
      if (isConnectionError(error)) {
        if (attempt < attempts) {
          const delay = Math.pow(2, attempt - 1) * 1000;
          console.log(`Ollama connection error (attempt ${attempt}/${attempts}), retrying in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        console.warn(`[llm] Can't reach Ollama at ${ollamaUrl()}. Start Ollama, then try again.`);
        throw new Error(`LOCAL_MODEL_UNAVAILABLE: ${PLAYER_TEXT.unavailable}`, { cause: error });
      }
      throw error;
    }
  }
  throw lastError;
}

/**
 * A turn with no words is never written into history (Moonshot rejects an
 * empty assistant turn in later history; bake-off round two). By the time a
 * reply gets here both voices have had their chance, so it fails like an
 * unreachable voice: the route answers 503 and keeps the player's input.
 */
function refuseEmpty(response) {
  if (typeof response === 'string' && response.trim()) return response;
  console.warn('[llm] the reply was empty after every attempt; the turn is not recorded');
  throw new Error(`LOCAL_MODEL_UNAVAILABLE: ${PLAYER_TEXT.unavailable}`);
}

/** Open a session: the opening scene from the DM role. */
export async function startSession(systemPrompt, openingPrompt, role = 'dm', options = {}) {
  const messages = [{ role: 'user', content: openingPrompt }];
  const response = refuseEmpty(await chat(systemPrompt, messages, 3, role, GAMEPLAY_MAX_TOKENS, false, options));
  return {
    response,
    model: modelFor(role),
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: openingPrompt },
      { role: 'assistant', content: response },
    ],
  };
}

/** One player action → one DM reply. */
export async function continueSession(systemPrompt, messages, playerAction, role = 'dm', options = {}) {
  const updatedMessages = [
    ...(messages || []).filter((m) => m.role !== 'system'),
    { role: 'user', content: playerAction },
  ];
  const response = refuseEmpty(await chat(systemPrompt, updatedMessages, 3, role, GAMEPLAY_MAX_TOKENS, false, options));
  return {
    response,
    messages: [
      { role: 'system', content: systemPrompt },
      ...updatedMessages,
      { role: 'assistant', content: response },
    ],
  };
}

/** End-of-session recap, written by the summary role. */
export async function generateSessionSummary(systemPrompt, messages, role = 'summary') {
  const summaryMessages = [
    ...(messages || []).filter((m) => m.role !== 'system'),
    {
      role: 'user',
      content: `The session is ending. As the DM, provide a summary of this adventure session. Include:

1. KEY EVENTS: What major things happened? (2-3 sentences)
2. CURRENT STATE: Where is the party right now? What time of day/night is it in-game?
3. NEXT PLANS: What specific plans did the party make for their next move? Include ANY timing details (e.g., "agreed to leave at dawn", "will depart before sunrise", "meeting someone at midnight"). This is CRITICAL for the next session.
4. UNRESOLVED THREADS: Any mysteries, promises, or dangers left hanging?

Write in past tense as a narrative recap. Be specific about any timing or plans the party agreed to - the next session will start from exactly where this one ended.`,
    },
  ];
  return await chat(systemPrompt, summaryMessages, 3, role);
}

export default {
  checkStatus,
  listModels,
  chat,
  startSession,
  continueSession,
  generateSessionSummary,
  stripCacheMarkers,
};

/**
 * Kimi K3.1 Pro through Moonshot's OpenAI-compatible chat completions API —
 * the transport for the main voice (kimi-integration, Zach 2026-12-18).
 *
 * Only llm.js calls this. Callers keep naming a role; llm.js decides whether
 * the role goes here or to Ollama, and falls back to Ollama when this fails.
 *
 * What it guarantees:
 *   - The key comes from MOONSHOT_API_KEY at call time. It is never stored,
 *     logged, or put in an error message (errors carry the status and a
 *     redacted slice of the provider's body only).
 *   - An empty assistant message is NEVER sent. Moonshot answers HTTP 400 to
 *     history that holds one (bake-off round two); such entries are dropped.
 *   - The reply is streamed (SSE). `onDelta(textSoFar)` sees the reply text
 *     as it is written, for display only — nothing mechanical reads it.
 *   - Each attempt has a silence timeout (KIMI_TIMEOUT_MS): it is abandoned
 *     only when nothing has arrived for that long, never while it streams.
 *   - Usage comes back as reported by the provider, with the cost priced from
 *     those tokens (localModels.kimiPrice()).
 *
 * Prompt caching: Moonshot caches a repeated prompt prefix by itself (the
 * bake-off measured 97.9% of input tokens read from cache). The system prompt
 * is sent first and unchanged, so its static head is the cached prefix.
 *
 * Errors thrown carry `kind`:
 *   'timeout' | 'network' | 'http' (with `status`) | 'empty' | 'no_key'
 */

import { KIMI_MODEL, moonshotUrl, kimiTimeoutMs, kimiPrice } from './localModels.js';

/** Thinking effort by turn type; Moonshot accepts low | high | max. */
export const EFFORTS = Object.freeze(['low', 'high', 'max']);

export function costOf(usage, price = kimiPrice()) {
  const input = usage?.input_tokens || 0;
  const cached = Math.min(input, usage?.cached_tokens || 0);
  const output = usage?.output_tokens || 0;
  return ((input - cached) * price.input + cached * price.cachedInput + output * price.output) / 1e6;
}

/** Messages as Moonshot takes them: system first, no empty turns. */
export function toMoonshotMessages(systemPrompt, messages) {
  const out = [];
  if (systemPrompt) out.push({ role: 'system', content: systemPrompt });
  for (const m of messages || []) {
    if (!m || m.role === 'system') continue;
    const content = typeof m.content === 'string' ? m.content : '';
    if (!content.trim()) continue; // never send an empty turn (HTTP 400 at Moonshot)
    out.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content });
  }
  return out;
}

function usageOf(u) {
  if (!u) return null;
  const cached = u.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? u.prompt_cache_hit_tokens ?? 0;
  return {
    input_tokens: u.prompt_tokens ?? null,
    output_tokens: u.completion_tokens ?? null,
    cached_tokens: cached || 0,
    thinking_tokens: u.completion_tokens_details?.reasoning_tokens ?? null,
  };
}

function fail(kind, message, extra = {}) {
  return Object.assign(new Error(`KIMI_${kind.toUpperCase()}: ${message}`), { kind, ...extra });
}

/** Strip anything key-shaped from provider text before it reaches a log. */
function redact(text) {
  const key = process.env.MOONSHOT_API_KEY;
  let s = String(text || '').slice(0, 300);
  if (key) s = s.split(key).join('[key]');
  return s.replace(/sk-[A-Za-z0-9_-]{8,}/g, '[key]');
}

/** Read an SSE body: accumulate content, reasoning and the usage block. */
async function readStream(response, onDelta, onBytes = null) {
  let content = '';
  let reasoning = '';
  let usage = null;
  let finish = null;
  let buffer = '';
  const handle = (line) => {
    const t = line.trim();
    if (!t.startsWith('data:')) return;
    const data = t.slice(5).trim();
    if (!data || data === '[DONE]') return;
    let obj;
    try { obj = JSON.parse(data); } catch { return; }
    if (obj.error) throw fail('http', redact(obj.error.message || JSON.stringify(obj.error)), { status: 500 });
    const choice = obj.choices?.[0];
    const delta = choice?.delta || choice?.message || {};
    if (delta.reasoning_content) reasoning += delta.reasoning_content;
    if (delta.content) {
      content += delta.content;
      if (onDelta) { try { onDelta(content); } catch { /* display only */ } }
    }
    if (choice?.finish_reason) finish = choice.finish_reason;
    if (obj.usage) usage = obj.usage;
    else if (choice?.usage) usage = choice.usage;
  };
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new globalThis.TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (onBytes) onBytes(); // any bytes at all keep the call alive (thinking included)
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        handle(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
      }
    }
    buffer += decoder.decode();
  } else {
    buffer = await response.text();
  }
  for (const line of buffer.split('\n')) handle(line);
  return { content, reasoning, usage: usageOf(usage), finish };
}

/**
 * One attempt at Kimi. Returns { text, usage, costUsd, latencyMs, finish, effort, model }.
 *
 * @param {object} req { systemPrompt, messages, maxTokens, effort, onDelta, timeoutMs }
 */
export async function kimiChat({ systemPrompt, messages, maxTokens = 4000, effort = 'low', onDelta = null, timeoutMs = kimiTimeoutMs() }) {
  const key = process.env.MOONSHOT_API_KEY;
  if (!key) throw fail('no_key', 'MOONSHOT_API_KEY is not set');
  const reasoning_effort = EFFORTS.includes(effort) ? effort : 'low';
  const body = {
    model: KIMI_MODEL,
    messages: toMoonshotMessages(systemPrompt, messages),
    // Thinking is billed and counted inside max_tokens; a higher effort gets
    // more room so the reply (and its markers) is not cut off.
    max_tokens: reasoning_effort === 'low' ? maxTokens : maxTokens + 4000,
    reasoning_effort,
    stream: true,
    stream_options: { include_usage: true },
  };
  // The timeout is a SILENCE timeout (campaign-start-flow, 2026-12-21): it
  // fires only when nothing at all has arrived for `timeoutMs` — no headers,
  // no thinking, no text. A reply that is still being written, however
  // long, is never cut off and paid for twice; a stalled connection still is.
  const controller = new globalThis.AbortController();
  let timer = null;
  const quiet = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), timeoutMs);
  };
  quiet();
  const t0 = Date.now();
  let response;
  try {
    response = await fetch(`${moonshotUrl()}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    quiet();
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw fail('http', `HTTP ${response.status}: ${redact(text)}`, { status: response.status });
    }
    const { content, usage, finish } = await readStream(response, onDelta, quiet);
    const latencyMs = Date.now() - t0;
    if (!content.trim()) throw fail('empty', `empty reply (finish ${finish || 'none'})`, { usage, latencyMs });
    return { text: content, usage, costUsd: usage ? costOf(usage) : 0, latencyMs, finish, effort: reasoning_effort, model: KIMI_MODEL };
  } catch (err) {
    if (err?.kind) throw err;
    if (controller.signal.aborted || err?.name === 'AbortError') throw fail('timeout', `nothing received for ${timeoutMs} ms`);
    throw fail('network', redact(err?.message || String(err)));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default { kimiChat, costOf, toMoonshotMessages, EFFORTS };

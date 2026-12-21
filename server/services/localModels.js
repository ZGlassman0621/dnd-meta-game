/**
 * Model registry — the ONE place that names the models the game runs.
 *
 * Main voice: Kimi K3.1 Pro, online (Zach, 2026-12-18, on the bake-off
 * evidence), with gemma4:12b through Ollama on the player's own PC as the
 * offline fallback (Zach, 2026-11-10). This supersedes the 2026-11-13
 * local-only ruling for the roles Kimi serves (see "The main voice" below).
 * The Ollama settings that follow apply to every gemma call.
 *
 * ── Roles ────────────────────────────────────────────────────────────────
 * Every AI call names the ROLE it plays, never a model. Each role resolves to
 * a model here, so a later "summaries on a smaller model" decision is one
 * `.env` line, not a code change. All roles default to gemma4:12b.
 *
 *   dm          — narrative turns: DM sessions, Prelude sessions
 *   summary     — summaries and compression: session summaries, recaps,
 *                 rolling summaries, context compression
 *   extraction  — structured reads of what happened: chronicles, notes,
 *                 NPCs, memories, relationship and transition extraction
 *   generation  — making new content: campaign plans, quests, locations,
 *                 companions, parties, NPC voices, letters, arcs
 *   planner     — writes the pieces of a campaign chapter at build time
 *                 (campaignFillService.js). Never plays the DM.
 *   extractor   — reads a pre-written adventure into an outline
 *                 (adventureExtractService.js). Never plays the DM or plans.
 *
 * ── Settings (all optional, read from .env at call time) ─────────────────
 *   OLLAMA_URL                 Ollama address (default http://localhost:11434)
 *   OLLAMA_MODEL               default model for every role
 *   OLLAMA_MODEL_DM / _SUMMARY / _EXTRACTION / _GENERATION / _PLANNER / _EXTRACTOR
 *                              per-role override
 *   OLLAMA_NUM_CTX             context window sent to Ollama on every call.
 *                              Ollama otherwise runs a model at a small
 *                              default window and silently drops the start
 *                              of a longer prompt.
 *   OLLAMA_THINK               'true' turns gemma's thinking on (default off:
 *                              thinking adds latency to every turn, and the
 *                              reply text is what the game reads)
 *
 * Accessors read process.env on every call (like featureFlags.js), so a test
 * can set a variable after imports are hoisted.
 */

/** The only model ID written anywhere in server/. */
export const DEFAULT_LOCAL_MODEL = 'gemma4:12b';

export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';

/**
 * Context window, in tokens, sent to Ollama as `num_ctx`. Measured on the
 * builder PC (RTX 5070 Ti, 16 GB) on 2026-11-13: gemma4:12b at 65,536 runs
 * 100% on the GPU (10.9 GB of 16.3 GB used); 131,072 also fits (11.6 GB).
 * 65,536 leaves headroom while holding the ~12,900-token DM system prompt,
 * chronicles, and a long session. The model itself supports 262,144.
 */
export const DEFAULT_CONTEXT_WINDOW = 65536;

export const ROLES = Object.freeze(['dm', 'summary', 'extraction', 'generation', 'planner', 'extractor']);

const ROLE_ENV = {
  dm: 'OLLAMA_MODEL_DM',
  summary: 'OLLAMA_MODEL_SUMMARY',
  extraction: 'OLLAMA_MODEL_EXTRACTION',
  generation: 'OLLAMA_MODEL_GENERATION',
  planner: 'OLLAMA_MODEL_PLANNER',
  extractor: 'OLLAMA_MODEL_EXTRACTOR',
};

/**
 * The model for a role. An unknown role is a programming error — it throws
 * rather than silently picking a model.
 */
export function modelFor(role = 'dm') {
  if (!ROLES.includes(role)) {
    throw new Error(`Unknown local-model role "${role}" (expected one of: ${ROLES.join(', ')})`);
  }
  return process.env[ROLE_ENV[role]] || process.env.OLLAMA_MODEL || DEFAULT_LOCAL_MODEL;
}

/** Every role with its resolved model, for the status endpoint and the UI. */
export function roleModels() {
  return Object.fromEntries(ROLES.map((r) => [r, modelFor(r)]));
}

/** The distinct models the configured roles need installed. */
export function requiredModels() {
  return [...new Set(ROLES.map((r) => modelFor(r)))];
}

export function ollamaUrl() {
  return process.env.OLLAMA_URL || DEFAULT_OLLAMA_URL;
}

export function contextWindow() {
  const n = Number(process.env.OLLAMA_NUM_CTX);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_CONTEXT_WINDOW;
}

export function thinkingEnabled() {
  return process.env.OLLAMA_THINK === 'true';
}

// ── The main voice (kimi-integration, Zach 2026-12-18) ──────────────────────
// Kimi K3.1 Pro (Moonshot, online) is the game's main voice; gemma4:12b stays as
// the offline fallback. MAIN_VOICE=gemma puts every role back on Ollama.
//
//   MAIN_VOICE                 'kimi' (default) | 'gemma'
//   KIMI_ROLES                 roles Kimi serves when it is the main voice
//                              (default dm,generation: the narrating voice and
//                              campaign generation). The rest stay on gemma:
//                              summary/extraction are background reads, and
//                              planner/extractor send Ollama's `format` schema.
//   MOONSHOT_API_KEY           the key; environment only, never stored or logged
//   MOONSHOT_BASE_URL          default https://api.moonshot.ai/v1
//   KIMI_TIMEOUT_MS            per attempt, silence before giving up (default 120000)
//   VOICE_MONTHLY_CEILING_USD  monthly spend ceiling; unset = no cap (default)
//   KIMI_PRICE_INPUT / _CACHED_INPUT / _OUTPUT   USD per million tokens

/** Kimi's model id — with DEFAULT_LOCAL_MODEL, the only model ids in server/. */
export const KIMI_MODEL = 'kimi-k3.1-pro';
export const DEFAULT_MOONSHOT_URL = 'https://api.moonshot.ai/v1';
export const DEFAULT_KIMI_ROLES = Object.freeze(['dm', 'generation']);

/**
 * Kimi's price, USD per million tokens. Input and output CONFIRMED by Zach from
 * Moonshot's pricing page, 2026-12-17. The cached-input rate is from secondary
 * sources (bake-off config); the meter prices cached tokens at it, so the
 * figure can be corrected in .env without a code change.
 */
export const KIMI_PRICE = Object.freeze({ input: 2, cachedInput: 0.2, output: 10 });

export function mainVoice() {
  return process.env.MAIN_VOICE === 'gemma' ? 'gemma' : 'kimi';
}

/** 'kimi' or 'gemma' for a role: Kimi only when it is the main voice and serves the role. */
export function voiceFor(role = 'dm') {
  if (mainVoice() !== 'kimi') return 'gemma';
  const list = process.env.KIMI_ROLES
    ? process.env.KIMI_ROLES.split(',').map((s) => s.trim()).filter(Boolean)
    : DEFAULT_KIMI_ROLES;
  return list.includes(role) ? 'kimi' : 'gemma';
}

export function moonshotUrl() {
  return (process.env.MOONSHOT_BASE_URL || DEFAULT_MOONSHOT_URL).replace(/\/$/, '');
}

export function kimiKeyPresent() {
  return !!process.env.MOONSHOT_API_KEY;
}

export function kimiTimeoutMs() {
  const n = Number(process.env.KIMI_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : 120000;
}

export function kimiPrice() {
  const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
  return {
    input: num(process.env.KIMI_PRICE_INPUT, KIMI_PRICE.input),
    cachedInput: num(process.env.KIMI_PRICE_CACHED_INPUT, KIMI_PRICE.cachedInput),
    output: num(process.env.KIMI_PRICE_OUTPUT, KIMI_PRICE.output),
  };
}

/** Monthly ceiling in USD, or null when none is set (the default: no cap). */
export function monthlyCeilingUsd() {
  const n = Number(process.env.VOICE_MONTHLY_CEILING_USD);
  return process.env.VOICE_MONTHLY_CEILING_USD && Number.isFinite(n) && n > 0 ? n : null;
}

export default {
  KIMI_MODEL,
  mainVoice,
  voiceFor,
  moonshotUrl,
  kimiKeyPresent,
  kimiTimeoutMs,
  kimiPrice,
  monthlyCeilingUsd,
  DEFAULT_LOCAL_MODEL,
  DEFAULT_OLLAMA_URL,
  DEFAULT_CONTEXT_WINDOW,
  ROLES,
  modelFor,
  roleModels,
  requiredModels,
  ollamaUrl,
  contextWindow,
  thinkingEnabled,
};

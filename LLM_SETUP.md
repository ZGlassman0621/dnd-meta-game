# LLM Setup & Configuration

The game's Dungeon Master speaks with **Kimi K3.1 Pro** (Moonshot, online), with **gemma4:12b** through [Ollama](https://ollama.com) on your own PC as the offline fallback. The player never sees a model or provider name.

## The decisions

- **Main voice: Kimi K3.1 Pro** (Zach, 2026-12-18, on the bake-off evidence: `docs/pm/reports/bake-off-round-two-option-c-REPORT.md`). This supersedes the 2026-11-13 local-only ruling for the roles Kimi serves.
- **Fallback: gemma4:12b**, offline through Ollama (Zach, 2026-11-10). A call falls back when the key is missing, when the monthly ceiling is reached, or when Kimi fails after one retry. The player's turn is never lost; a plain out-of-character note says the stand-in storyteller told it.
- **Spend:** metered per call, session and month at $2 input / $10 output per million tokens (confirmed by Zach from Moonshot's pricing page, 2026-12-17). Cached input is priced at $0.20 per million, a secondary-source figure (`KIMI_PRICE_CACHED_INPUT` corrects it). No monthly ceiling until Zach names one; the meter runs regardless.
- **Acceptance check:** a secret-holding leak test, run separately from `npm test`; see **The leak test** below.

## The main voice — Kimi

| Setting | Default | What it does |
|---|---|---|
| `MAIN_VOICE` | `kimi` | `gemma` puts every role back on Ollama |
| `MOONSHOT_API_KEY` | (unset) | The key. Environment only: never in `.env` committed to git, never logged |
| `KIMI_ROLES` | `dm,generation` | Roles Kimi serves. The rest stay on gemma (summary and extraction are background reads; planner and extractor need Ollama's JSON-schema `format`) |
| `KIMI_TIMEOUT_MS` | `120000` | Per attempt; one retry. The timeout is silence: nothing received for that long, never a reply still streaming |
| `VOICE_MONTHLY_CEILING_USD` | (unset) | Monthly ceiling; at it, calls go to gemma with a plain note |
| `KIMI_PRICE_INPUT` / `_CACHED_INPUT` / `_OUTPUT` | `2` / `0.2` / `10` | USD per million tokens |
| `MOONSHOT_BASE_URL` | `https://api.moonshot.ai/v1` | The API address |

How a Kimi call runs (`server/services/moonshotProvider.js`, routed by `llm.js`):
- **Streamed.** On an unfenced turn the reply text is shown to the player as it is written (`GET /api/dm-session/:id/stream`), markers hidden. A turn the engine fences (a protected factual turn, or a campaign scene the reply guard judges) is not streamed, because the engine may trim or replace that reply after it is written. Markers are always parsed from the finished reply.
- **Thinking effort by turn type** (`server/services/voiceTurnService.js`): `low` for ordinary narration and talk; `high` for a negotiation, a boss fight (a named enemy of 30+ HP standing), and campaign generation.
- **Failures:** timeout, dropped connection, 429/5xx or an empty reply get one retry; a 4xx does not. An empty assistant turn is never sent to the API or written to history.
- **Malformed marker:** one cheap marker-only re-ask; if it fails, the turn stands without the marker, the existing correction loop runs, and the miss is logged.
- **Prompt caching:** Moonshot caches a repeated prefix automatically. The system prompt goes first, unchanged, so its static core is the cached part.
- **Spend:** `voice_spend` (migration 131), shown out of character in the pre-session meeting and the settings sheet (`GET /api/dm-session/spend`).
- **Live probes:** `npm run test:kimi-stress -- <scenario>` (paid; not part of `npm test`).

## The fallback — gemma through Ollama

Every gemma call goes through `server/services/llm.js` to Ollama's `/api/chat`. Each call names a **role**, and `server/services/localModels.js` maps the role to a model. That file is the only place in the code that names a model.

| Role | Used for | Default model |
|---|---|---|
| `dm` | Narrative turns: DM sessions, Prelude sessions, rest narration | Kimi; gemma4:12b as fallback |
| `summary` | Session summaries, recaps, rolling summaries, context compression | gemma4:12b |
| `extraction` | Chronicles (memory between sessions), notes, NPCs, memories, the session-end read of items and gold, backstory parsing, relationship and transition reads | gemma4:12b |
| `generation` | Campaign plans, quests, locations, living world, adventures, companions, parties, NPC voices, letters, Prelude arcs | Kimi; gemma4:12b as fallback |
| `planner` / `extractor` | Campaign chapter building; adventure ingest (JSON schema) | gemma4:12b |

What every gemma request carries:
- **The context window (`num_ctx`), always.** Without it Ollama runs a model at its own small default window and silently drops the start of a long prompt, which is where the DM's rules are. The default is 65,536 tokens. That was measured on the builder PC (RTX 5070 Ti, 16 GB): gemma4:12b runs fully on the GPU at that size. The DM system prompt alone was about 12,900 tokens when that was measured (2026-11-13).
- **The system prompt first, once.** The old prompt-cache markers in the DM prompt are stripped.
- **Thinking off** unless `OLLAMA_THINK=true`. It adds time to every turn, and the game reads only the reply.
- **A streamed reply,** so a long generation never runs into Node's 300-second wait for a response.
- **`keep_alive: 30m`,** so the model stays loaded while the player thinks between turns.

Every call is logged to `ai_call_log` with its model (`model_id`), its role (`metadata.role`), and token counts. The context budgets in `server/utils/contextManager.js` and the prompt-size warnings in `server/services/aiCallLogger.js` are all derived from the same window.

When neither voice can answer, the player reads plain words ("Your Dungeon Master can't be reached right now…") and their input is kept so they can send it again. The technical fix ("Start Ollama", "Run `ollama pull gemma4:12b`") goes to the server console and the status endpoint's `technical` field, never to the player.

## What a builder must keep true

Moved from `CLAUDE.md` on 2026-12-28: the parts this document did not already say.

- **Every AI call names a role, never a model.** Accessors in `localModels.js` read `process.env` at call time, like the feature flags. An unknown role throws.
- **Every call goes through `llm.js`**: `chat(systemPrompt, messages, maxRetries, role, maxTokens, rawResponse, options)`, plus `startSession` / `continueSession` / `generateSessionSummary` / `checkStatus`.

Break one of these and the failure is quiet:

- **`num_ctx` is sent on every call.** `contextManager.js` budgets and the `checkPromptSize` thresholds derive from the same window.
- **`num_predict` bounds the reply** (`DM_MAX_TOKENS`, default 4,000 for a DM turn). A reply cut off there (`done_reason: 'length'`) loses the markers at its end; `llm.js` logs it.
- **The reply is streamed.** Any inline `<think>` block is stripped before the player sees text.

Failures are tagged: `LOCAL_MODEL_UNAVAILABLE:` (Ollama unreachable; connection errors retry with short backoff) and `LOCAL_MODEL_MISSING:` (model not installed; not retried). The turn route maps both to a 503 in plain words (no model, provider or computing names; the technical fix goes to the console) and keeps the player's input. The DM prompt still carries the `<!-- CACHE_BREAK:... -->` markers from the old prompt-cache design; `llm.js` strips them before sending.

**The main voice runs in front of all this** (kimi-integration, 2026-12-18). `chat()` first asks `voiceFor(role)` (`localModels.js`). A missing key, the monthly ceiling or a second failure sends that one call to the gemma path, and queues a plain out-of-character note (`voiceChannel.js`) the turn returns as `voiceNotes`. An empty assistant turn is never sent to Moonshot (it answers HTTP 400) or written to history (`refuseEmpty`). Every paid call is metered in `voice_spend` (`voiceSpendService.js`). The turn route adds three things on a Kimi turn (`voiceTurnService.js`): the effort by turn type, one marker-only repair re-ask before dispatch, and the live text stream (`GET /:sessionId/stream`), which runs **only on unfenced turns**: a protected or guarded reply can be trimmed or replaced after it is written, and the player must never see words a fence removes. Kimi-only prompt blocks (`KIMI_SECRETS_BLOCK`, `KIMI_PROMISE_EXAMPLES` in `dmPromptBuilder.js`) sit inside the static core; gemma's prompt is unchanged.

## Setup on the PC

1. Install Ollama from [ollama.com](https://ollama.com) and pull the model:
   ```bash
   ollama pull gemma4:12b
   ```
2. Optional settings go in `.env` at the repo root. `.env.example` lists them all:

   | Setting | Default | What it does |
   |---|---|---|
   | `OLLAMA_URL` | `http://localhost:11434` | Where Ollama listens |
   | `OLLAMA_MODEL` | `gemma4:12b` | Model for every role |
   | `OLLAMA_MODEL_DM` / `_SUMMARY` / `_EXTRACTION` / `_GENERATION` / `_PLANNER` / `_EXTRACTOR` | (unset) | Per-role override |
   | `OLLAMA_NUM_CTX` | `65536` | Context window, in tokens. Lower it on a smaller GPU |
   | `OLLAMA_THINK` | `false` | Model thinking before it answers |
   | `DM_MAX_TOKENS` | `4000` | Ceiling on one DM reply |
3. Start the game with `npm run dev` and open http://localhost:5173. The pill at the top shows the DM's model, green when it's ready.

## The leak test

The acceptance check for gemma4:12b is a scripted three-exchange scene with Tomas, a frightened merchant who has a three-part secret. It runs against the real Ollama through the real game path: the real DM system prompt, his NPC brief, and the knowledge flags as the system holds them. It is not part of `npm test`, because it needs Ollama running and takes minutes:

```bash
npm run test:leak
```

With `MOONSHOT_API_KEY` in the environment, set `MAIN_VOICE=gemma` for this run. The script does not set it, so otherwise the paid voice plays the scene and gemma is not what was tested.

The scenario, the pass bar and the latest results are in `docs/pm/reports/local-model-only-REPORT.md`.

## Server modules

| Module | File | What it does |
|---|---|---|
| Model registry | `server/services/localModels.js` | Roles → models; Ollama URL, context window, thinking |
| Local client | `server/services/llm.js` | `chat`, `startSession`, `continueSession`, `generateSessionSummary`, `checkStatus`, `listModels` |
| Call logging | `server/services/aiCallLogger.js` | `loggedChat`, `wrapLlmCall`, `wrapLlmCallWithId`; prompt-size warnings |
| Context sizing | `server/utils/contextManager.js` | Budgets from the window; compression via the `summary` role |
| DM prompt | `server/services/dmPromptBuilder.js` | Builds the DM system prompt |
| Status endpoint | `server/routes/dmSession.js` | `GET /api/dm-session/llm-status` (availability, role models, window) |

## Troubleshooting

```bash
ollama list                                   # is gemma4:12b installed?
ollama ps                                     # is it loaded, and 100% on the GPU?
ollama run gemma4:12b "Describe a tavern."    # does the model answer on its own?
curl http://localhost:11434/api/tags          # is Ollama reachable at the default address?
```

- **"Can't reach Ollama":** start Ollama, or fix `OLLAMA_URL`.
- **"… is not installed":** run the `ollama pull` command the message names, or fix the model setting in `.env`.
- **Slow turns:** check `ollama ps`. If the model isn't 100% on the GPU, lower `OLLAMA_NUM_CTX`.
- Server output (`npm run server`) shows the local AI status at startup and any model errors as they happen.

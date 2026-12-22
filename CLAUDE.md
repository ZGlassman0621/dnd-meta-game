# CLAUDE.md — Project Instructions

D&D Meta Game: a solo D&D 2024 campaign game with an AI Dungeon Master.

**This file is a present-tense snapshot, not a history.** What each job changed belongs in its report under `docs/pm/reports/`. Update this file when architecture changes, not when a bug is fixed.

> **Status: building the MVP under a PM workflow.** The product is a solo D&D 2024 "forever game": one human player character, with the DM, NPCs, companions and enemies all played by AI, in a persistent Forgotten Realms world. The MVP starting point is the brewery chapter, *A Most Potent Brew* (Zach, 2026-11-29; `server/data/campaignOutlines/brewery.js`). It covers core play: create, play, leave, return, loot, XP, level, quests, companions, roleplay, combat, story, memory. Prologue (Prelude), full downtime, fortress/domain, Mythic and legacy are **post-MVP** (Zach, 2026-11-11), even where code for them exists. The posture is still **progression on, simulation off**, and several subsystems are switched off; see **Feature flags** below before assuming one is live.
>
> **How work arrives:** read `docs/pm/HANDOFF.md` before every job. Muse (the PM) writes each brief at `docs/pm/<job-slug>/BRIEF.md`; Claude Code builds on the PC copy of the repo (`D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`) and writes the report at `docs/pm/reports/<job-slug>-REPORT.md`. Zach gates with `npm test` on the PC. Old plans, audits and the v1-era `CHANGELOG.md` / `DECISION_LOG.md` are in `archive/`, which is history, not guidance.

---

## Stack

- **Frontend**: React 18 + Vite (SPA at `client/`)
- **Backend**: Node.js + Express, ES modules (`server/`)
- **Database**: SQLite via `@libsql/client` — Turso cloud when `TURSO_DATABASE_URL` is set, local `file:local.db` otherwise
- **AI**: the main voice is **Kimi K3.1 Pro** (Moonshot, online; key from `MOONSHOT_API_KEY` in the environment only) for the `dm` and `generation` roles (Zach, 2026-12-18), with **gemma4:12b through Ollama on the player's PC** as the offline fallback and for every other role (Zach, 2026-11-10). This superseded the 2026-11-13 local-only ruling. No model or provider name ever reaches the player. See **Which model runs** below.

Conventions: ES modules only, no TypeScript. React function components with hooks, inline styles, no CSS framework. Parameterized `?` SQL. JSON stored in TEXT columns. REST routes at `/api/<resource>`.

---

## Commands

| | |
|---|---|
| `npm run dev` | Server (3000) + client (5173) |
| `npm test` | **Full suite against a throwaway DB** |
| `npm test <substring>` | One file, e.g. `npm test character-hp` |
| `npm run test:campaign-fill` | Live check: the real model builds chapters (not part of `npm test`) |
| `npm run test:campaign-rolling` | Live check: the real model builds chapter 2 from chapter 1's ledger (not part of `npm test`) |
| `npm run test:campaign-secrets` | Live leak probe: canary secrets against the real model (not part of `npm test`) |
| `npm run lint` | ESLint over `server/` |
| `npm run backup` | Verified snapshot into `backups/` |
| `cd client && npx vite build` | Catch client compile errors |

---

## Rules

### 1. Verify before you edit
Documentation in this repo has been wrong in ways that produced bad plans — a stale comment in `markerPipeline.js` claimed no handlers were registered when 26 were, and an audit claimed the living-world tick had no callers when it had three. **Grep the code. Do not trust a comment, an audit, or this file over what the source actually says.** If you find a doc that lies, fix it in the same change.

### 2. Delete outright
Legacy code is removed, not hidden. Git history is the archive. A superseded path left exported "just in case" is how this codebase ended up with two apparent marker pipelines and an audit finding built on the confusion.

### 3. Tests are the gate, and `npm test` must stay green
The suite runs against a throwaway SQLite file — **never** the live database. `server/scripts/run-tests.js` forces `TURSO_DATABASE_URL` to a temp file; dotenv does not override an already-set variable, which is what makes this safe. **Never remove that redirect.**

- Add or update tests for any non-trivial change.
- Run the full suite before finishing. Compare against the known-failing set below.
- Build the client when you touch `client/`.
- No file in `npm test` calls a live model or spends money. The runner points `OLLAMA_URL` and `MOONSHOT_BASE_URL` at a dead loopback port (`http://127.0.0.1:9`), removes `MOONSHOT_API_KEY`, and sets `MAIN_VOICE=gemma`, so a call no stub catches fails in milliseconds. A test of the main voice opts in (`MAIN_VOICE=kimi`, a fake key) and scripts replies with `llm.kimiReply(...)` (`tests/kimi-voice.test.js`). The live-model checks run separately, on purpose: `npm run test:leak` and the `test:campaign-*` scripts.

**Known failing: none.** The full suite ran 247/247 files green on the PC on 2026-11-12 (`docs/pm/reports/windows-test-portability-REPORT.md`, `docs/pm/reports/creation-solidification-REPORT.md`). On Windows the runner names any file it counted as `pass*` or retried once after libSQL's native `0xC0000005` crash; see `server/scripts/run-tests.js`. macOS/Linux never take those branches.

**No test needs a running dev server.** `campaign-import.test.js` and `integration.test.js` each build their own Express app on port 3001.

**Testing what a page does** — use `tests/helpers/clientHarness.js`. `mountClient(component, props, server)` bundles the real component and runs it in jsdom with a scripted server, so a test clicks, types and reads the page. Test client behavior this way, never by searching the source text.

**Testing anything that calls an LLM** — use `tests/helpers/llmHarness.js`. `installLlmStub()` swaps `globalThis.fetch`, so it intercepts every Ollama request (`/api/tags`, `/api/chat`) without touching production code, and the real `llm.js` still runs (request building, the streamed-reply parser, error tagging). `startTurnServer()` mounts the DM router on an ephemeral port — never import `server/index.js` in a test, it calls `app.listen(3000)` at import time. In the default strict mode an unscripted model call throws. `installLlmStub({ ollamaDown: true })` simulates Ollama not running; use `{ status: 404 }` for a missing model (tagged `LOCAL_MODEL_MISSING`, not retried).

### 4. Feature flags, not commented-out code
Subsystems are switched off via `server/config/featureFlags.js`. Flags are **getters** that read `process.env` at access time — that is deliberate, and it is what lets a test opt back into a subsystem after imports are hoisted:

```js
process.env.FF_LIVING_WORLD_TICK = 'true'   // works even after imports
```

Never destructure a flag into a module-level constant.

### 5. One version bump per job
Bump `package.json` and `client/package.json` together, once per job that changes the app, not per edit. The job's report in `docs/pm/reports/` is the record of what changed. `CHANGELOG.md` was retired to `archive/` on 2026-11-13 (its last entry is 1.0.0.194); don't revive it.

### 6. Don't
- No TypeScript, no CSS framework.
- Don't split `DMSession.jsx` or `CharacterSheet.jsx` unless asked. (The creator is `client/src/components/creator-next/`, six stage components plus `CreatorNextShell.jsx`; the old `CharacterCreationWizard.jsx` is gone.)
- Don't write ad-hoc JSON parsers — use `server/utils/llmJson.js` (LLM output) and `server/utils/safeParse.js` (DB TEXT columns).
- Don't modify the primacy/recency prompt structure without understanding it (critical rules appear at both the top and bottom of the DM prompt on purpose).
- Don't add new root-level documentation files unless asked.

---

## Feature flags — what is on and off

All defaults live in `server/config/featureFlags.js`.

| Flag | Default | Effect |
|---|---|---|
| `LIVING_WORLD_TICK` | **off** (MVP) | Faction goals, world events, NPC mail, base income, notoriety decay, merchant order fulfilment, base threats. Driven by in-game time at session end. Phase 4 turned it on; the MVP feature-flag posture turned it back off |
| `NPC_AGING` | off | NPC absence/disposition decay at session start |
| `COMPANION_MOOD_DECAY` | off | Companion mood decay at session start |
| `SURVIVAL_DAY_CHANGE` | off | Food spoilage + exhaustion application |
| `COLD_EXPOSURE` | on | Frost exhaustion / Cold Level on time advance and rest, on its own switch (not tied to `SURVIVAL_DAY_CHANGE` or the tick) |
| `DEFERRED_RESOLUTION_ACTIONS` | off | Companion away-activities, merchant commissions, fortress threats |
| `PROGRESSION_AWARDS` | **on** (MVP) | Quest/achievement XP. It also gates the `MYTHIC_TRIAL` auto-advance in `mythicService.js`; that code exists, but Mythic is post-MVP. Ancestry feats are wired end to end: creator pick at L1, tier picks at L3/7/13/18, `character_ancestry_feats`, character sheet, DM prompt |
| `NPC_DEATH_SYNC` | on | Canon-fact death reconciler — a reconciler, not simulation |
| `SESSION_END_BACKUP` | on | Fire-and-forget snapshot after session end. Forced off in `run-tests.js` |
| `HOMEBREW_ANCESTRY_FEAT_ENGINE` | on | The engine applies what held ancestry feats change on species traits (`ancestryFeatEngineService.js`). Off, the base 2024 trait is counted |

**Known inconsistencies** — expect them:

1. Hunger and thirst are derived from `game_day` at read time, not ticked. They were never affected by the flag in either direction.
2. NPC "days since last seen" and promise deadlines are computed inline in the prompt builder, but the stored dispositions behind them decay only under `NPC_AGING`, which is still off. The DM can still say "you haven't spoken to Marta in 40 days" while Marta's disposition is unchanged. **The tick does not fix this** — `NPC_AGING` is a separate session-start flag.

`DEFERRED_RESOLUTION_ACTIONS` was bound to the tick during the scale-back: those actions queue a resolution the tick delivers, so with the tick off they soft-locked (a companion sent away never returned). Phase 4 removed that blocker; it stays off now only because the deferred-resolution loop has not been playtested against the time-driven tick.

---

## Architecture

### The turn loop — `server/routes/dmSession.js`

`POST /:sessionId/message` is the core path, and its **ordering is load-bearing**:

1. **Session lock** taken (`server/utils/sessionLocks.js`). A concurrent POST gets `409`. Released in a `finally` covering every exit.
2. Per-turn system-prompt suffix rebuilt — current vitals, then the repetition ledger. Both are stripped and re-appended each turn by **one combined regex**; splitting them causes either accretion or silent deletion.
3. LLM call.
4. **Marker dispatch — before any persist.** A crash after this loses the turn rather than recording a narrative whose effects never applied.
5. **The combat loop** (`server/services/combatLoopService.js`), when a fight is running. The ENGINE owns the turn order; the DM's `[TURN_ADVANCE]` is stripped before dispatch. The player's turn ends when nothing waits on their dice (no pending initiative, attack, damage, check or death save). Then the route makes **one DM call per NPC turn**, enemy or companion: the DM chooses the action and writes its marker, the engine resolves it and states the result as a "⚙" line, and the loop stops on the player's turn again. A death save is asked for here when the player is at 0 HP.
   **A fight ends only when it is resolved** (`server/services/combatResolutionService.js`). Every enemy must be `dead`, `fled`, `surrendered` or `settled` (the `combat_enemies.status` CHECK, migration 115). The DM writes `[ENEMY_FLEE]`, `[ENEMY_SURRENDER]` or `[COMBAT_SETTLE]`, or `[COMBAT_ESCAPE]` when the party gets away (the enemies stay `active` where they were, and there is no pursuit). Morale flight writes `fled` through the same `setEnemyStatus`. A `[COMBAT_START]` during a running fight adds its enemies to that fight: same encounter, numbered on, slotted in by initiative. A re-listed name that is already in the fight is skipped. Resolved enemies are marked `out` in the turn order rather than spliced out, because turn hooks key on the index. `[COMBAT_END]` is refused while an enemy still stands, and the refusal note goes to the DM. The engine ends the fight itself when none is left active and records the outcome as a ⚙ line and a `COMBAT OVER` fact.
6. Handler results folded into `result.messages`.
7. **Exactly one** `UPDATE dm_sessions SET messages`.

Two tests cover this path, and they cover different things:

- `tests/turn-e2e.test.js` drives the real route over HTTP against a real database with only the model transport (Ollama) stubbed (`tests/helpers/llmHarness.js`). It asserts on behaviour: markers apply, the player-facing narrative is marker-free while stored history keeps markers intact, a malformed marker queues then consumes a correction, 0 HP asks the player for a death-save d20 and their reported die settles it, a failed LLM call writes nothing, and a concurrent POST gets `409` before the model is called.
- `tests/turn-write-ordering.test.js` still enforces steps 4–7 **structurally**, and is not redundant: on the happy path both orderings produce identical output, so no behavioural test can see the difference.

**Do not wrap marker dispatch in `db.transaction('write')`.** libSQL transactions are connection-scoped while all 26 handlers write through `dbRun` on the outer client, so it would roll back nothing while taking a `BEGIN IMMEDIATE` lock that the handlers then contend against — and `markerPipeline` swallows handler errors into `{ok:false}`, so the failure would surface as a `200` with a saved narrative and no effects. Real turn atomicity needs an `AsyncLocalStorage`-backed ambient executor in `server/database.js`; that is its own project.

### Markers

`markerSchemas.js` defines ~50 schemas; `markerPipeline.js` owns validation and dispatch. Handlers register via `registerHandler(schemaKey, fn)` at module load, co-located with the service that owns the side effect. **A handler service must be imported for its side effect in `dmSession.js` or it silently never runs.**

Schemas without handlers are a legitimate end state — validation alone provides correction-loop feedback. Malformed markers queue a correction on `session_config` that is injected into the next turn.

### Which model runs — `server/services/localModels.js`, `server/services/llm.js`

**Every AI call names a role, never a model.** `localModels.js` maps the six roles — `dm`, `summary`, `extraction`, `generation`, `planner`, `extractor` — to models, all defaulting to gemma4:12b and overridable in `.env` (`OLLAMA_MODEL`, `OLLAMA_MODEL_<ROLE>`). It is the only place in `server/` that names a model; accessors read `process.env` at call time, like the feature flags. An unknown role throws.

**Every call goes through `llm.js`** to Ollama's `/api/chat`: `chat(systemPrompt, messages, maxRetries, role, maxTokens, rawResponse, options)`, plus `startSession` / `continueSession` / `generateSessionSummary` / `checkStatus`. Through `aiCallLogger.js` (`loggedChat`, `wrapLlmCall`, `wrapLlmCallWithId`) every call lands in `ai_call_log` with its model, role (`metadata.role`) and token counts. Things the request depends on — break one and the failure is quiet:

1. **`num_ctx` is sent on every call** (`OLLAMA_NUM_CTX`, default 65,536 — measured to keep gemma4:12b 100% on a 16 GB GPU). Without it Ollama uses its own small default window and silently drops the start of a long prompt, which is where the DM rules live. `contextManager.js` budgets and the `checkPromptSize` thresholds derive from the same window.
2. **`num_predict` bounds the reply** (`DM_MAX_TOKENS`, default 4,000 for a DM turn). A reply cut off there (`done_reason: 'length'`) loses the markers at its end; `llm.js` logs it.
3. **The reply is streamed** and accumulated, so a long generation never hits Node's 300-second header wait. Thinking is off (`OLLAMA_THINK`); any inline `<think>` block is stripped before the player sees text.

Failures are tagged: `LOCAL_MODEL_UNAVAILABLE:` (Ollama unreachable; connection errors retry with short backoff) and `LOCAL_MODEL_MISSING:` (model not installed; not retried). The turn route maps both to a 503 in plain words (no model, provider or computing names; the technical fix goes to the console) and keeps the player's input. The DM prompt still carries the `<!-- CACHE_BREAK:... -->` markers from the old prompt-cache design; `llm.js` strips them before sending.

**The main voice runs in front of all this** (kimi-integration, 2026-12-18). `chat()` first asks `voiceFor(role)` (`localModels.js`): for `dm` and `generation` (`KIMI_ROLES`) with `MAIN_VOICE=kimi`, the call goes to Kimi K3.1 Pro through `moonshotProvider.js` (streamed SSE, thinking effort `low` or `high`, one retry on timeout / dropped connection / 429 / 5xx / empty reply; the timeout, `KIMI_TIMEOUT_MS`, is silence: nothing received for that long, never a reply still streaming). A missing key, the monthly ceiling (`VOICE_MONTHLY_CEILING_USD`, unset by default) or a second failure sends that one call to the gemma path above, and queues a plain out-of-character note (`voiceChannel.js`) the turn returns as `voiceNotes`. An empty assistant turn is never sent to Moonshot (it answers HTTP 400) or written to history (`refuseEmpty`). Every paid call is metered in `voice_spend` (migration 131, `voiceSpendService.js`). The turn route adds three things on a Kimi turn (`voiceTurnService.js`): the effort by turn type, one marker-only repair re-ask before dispatch, and the live text stream (`GET /:sessionId/stream`), which runs **only on unfenced turns**: a protected or guarded reply can be trimmed or replaced after it is written, and the player must never see words a fence removes. Kimi-only prompt blocks (`KIMI_SECRETS_BLOCK`, `KIMI_PROMISE_EXAMPLES` in `dmPromptBuilder.js`) sit inside the static core; gemma's prompt is unchanged.

### HP and death — `server/services/characterHpService.js`

HP is **authoritative in the database**. `[HP_CHANGE: delta=-7 reason="..."]` applies via a single atomic clamped `UPDATE` (no transaction needed). At 0 HP the player falls unconscious; the engine asks for each death save and judges the **player's reported d20** (`rollDeathSave(characterId, d20)` rolls nothing itself). The AI narrates and stops. Three failures kill; `is_dead` is terminal: `characterDeathService.js` refuses the dead a turn or a new session (409 `CHARACTER_DEAD`), and their open session can only be ended.

The `HP_CHANGE` prompt instruction lives in `formatPlayerHpRules()`, **outside** `formatMechanicalMarkers()`, because `applyLeanTransforms` strips that entire section — putting it there would make the player silently invulnerable on lean turns.

### Hybrid combat — player-rolled dice

**The engine never rolls for the player** (Zach, 2026-11-23): it says what to roll, the player rolls real dice, and the engine does the math afterwards — initiative, the attack d20 (two on advantage or disadvantage), the damage dice (the player's number is the dice total; the engine adds the flat modifiers) and death saves. Each number arrives as a bare-number action or the `attackRoll` / `damage` / `checkRoll` body fields, and settles a pending entry on `session_config` (`pendingInitiative`, `pendingAttack`, `pendingDamage`, `pendingRoll`, `pendingDeathSave`). The engine judges hits against AC and keeps enemy HP in `combat_enemies`; the DM narrates the judged result. The response carries `rollPrompts` (what to roll next), `rollMath` (the client's roll-math panel, combat only) and `turnState` (the tracker). No DC ever reaches the player's text; the DM's prompt carries it. The player's **Search** in a fight (`[SEARCH]` with no `Perception=`) posts a `pendingRoll` with a `pendingSearch` effect and waits; `applyPendingSearch` (`combatMarkerService.js`) judges it against the hider's Stealth total. The player's **Hide** (`[HIDE]` with no `Stealth=`) does the same with a `pendingHide` effect, judged by `applyPendingHide` (DC 15, then the passive sweep). Their Hide is dispatched ahead of an `ATTACK` in the same reply (`registerRunsBefore`, the one exception to schema-order dispatch), and that attack is held on `pendingHide.heldAttack`, nothing spent, until the die is in.

The same rule holds **out of combat** (`server/services/playerRollService.js`):

- **Short-rest Hit Dice** (`pendingHitDice`): the rest lands at once, the player sends one number per die (or `0`), and `applyReportedHitDice` adds CON to each.
- **Cold-exposure saves** (`pendingColdSaves`): one batch ask per stretch, one d20 per hour (two with advantage or disadvantage), resolved in order by `applyReportedColdSaves`.
- **Crafting** (`POST /api/crafting/projects/:id/complete` takes `d20`; without one it returns `needsRoll` and the prompt).
- **Lair-hazard saves**: these ride `pendingTrapSave` with the hazard's damage.

A message that is only numbers settles the first waiting ask, but only when no in-combat roll or DM-requested check is waiting. Companion and enemy rolls stay engine-side.

**Reaction and splash dice** (`playerReactionDiceService.js`): Hellish Rebuke and Backlash damage, the Absorb Elements rider, Bend Luck's 1d4 and a player's display-mishap splash wait in a queue, `session_config.pendingReactionDice`. One is asked at a time, oldest first, and settles before any other waiting roll; the player sends the dice total, and the target's save is rolled and flat parts added when it arrives. A total the dice cannot show is refused. The combat loop holds on an NPC's turn while a reaction die, a Backlash reduction, or a reaction or readied attack's roll waits. An ask is dropped when its target is out of the fight or the fight ends. Companion and enemy reaction dice stay engine-rolled.

Known engine-rolled player dice, not yet converted: Wild Magic Surge sub-dice and an omitted D100 (`wildMagicService.js`), the level-up Hit Die (`LevelUpPage.jsx`), and post-MVP downtime and fortress rolls.

**The Perception bank** (`perceptionPreRollService.js`) takes 3 player numbers at a dungeon door: the banked number plus 2 spares. A used number is replaced by the next spare; once they are gone, passive Perception judges, and the same dungeon never asks again. An open Perception ROLL_REQUEST for the player is refused unless the player declared a search or it is hearing-tagged. With a bank active, the DM is told to read it with `PERCEPTION_USE`. With no bank anywhere, the engine opens one for the current location instead.

### Light and spell components — `server/services/lightService.js`, `spellComponentService.js`

**Light belongs to the room** (`bright` / `dim` / `dark` / `magical_dark`), never to a character; **senses** (species Darkvision, the sight ancestry feats, Devil's Sight, the Darkvision subclass features, the Darkvision spell) decide what each party member sees, and the penalty lands on their Perception. The room: a running fight's linked dungeon room when it has a level, else the place last set by `[ROOM_LIGHT]` or entered by `[PLACE_ENTERED]` (`room_lights`, migration 129; `characters.light_json`). Nothing assigned reads as bright. Carried light is `[LIGHT_SOURCE]` (the item must be in the party inventory) or a cast Light / Daylight / Continual Flame; there is no burn time. A sight-based Perception check in dim light to those eyes (Darkvision in darkness included) has disadvantage on the player's two dice, one die never settles it, and passive and banked numbers read at −5 without changing the stored number; with nothing to see by it fails without a roll and uses no banked number. `Sense="hearing|smell"`, `Hearing=true` and the Hound scent are untouched. Enemy sight is not modelled. The prompt's `LIGHT HERE` block is a per-turn suffix (in `TURN_SUFFIX_RE`).

**Components** are checked before anything is spent, on every party cast path: `silenced` stops V; `hands_bound` stops S and M; full hands (mainHand and offHand) stop S unless the spell has an ordinary M and a hand holds a focus or the material, or the caster has War Caster; an ordinary M needs a component pouch, a focus or the material itself. Costly and consumed materials stay with `spellMaterialService`. `silenced` and `hands_bound` are engine conditions, not book ones. Enemies are stopped by those two only. A refusal reaches the player as a ⚙ line.

### Gods — `client/src/data/deities.json`, `server/services/deityService.js`

`deities.json` holds the 55 registry deities' book text (symbol, dogma, holy days, centers of worship, avatar, the later book's `supplement`) beside 16 gods with no registry entry and Atheist/Agnostic. When a character's or companion's faith names a registry deity, the session-start DM prompt carries that god under the faith line, whole. The session's year (`sessionConfig.sessionYear`) picks the version where the books disagree: Bane, Bhaal, Myrkul, Leira and Amaunator are `bookDisagreement`; Gond's festival is settled on the 1996 date. Each registry god also carries a `depth` block (deity-depth part 1): titles, aliases, home domain, superior, allies, foes, worshippers' alignment, description, day to day, orders, vestments and adventuring garb from Faiths & Avatars with book and page in `depth.provenance.lore`, the follower name, and the favored weapon with its source book (Faiths and Pantheons, or Lost Empires of Faerûn; Ao, Asmodeus and Iyachtu Xvim blank). The prompt sends it as a "Deeper lore" block framed as source-era reference: the campaign date and play win, and a mortal-era god (the Dead Three before -357) gets none. Part 2 adds, on the same `depth`, `manifestations`, `church`, `specialtyPriests` (name plus a second-edition summary labelled reference only), `spells` (names, plus the entry's line verbatim) and, for Lathander only, `avatarSource`, each with its own `depth.provenance` entry. Ao states "not given" / "none" instead (`manifestationsNotGiven`, `specialtyPriestsNone`); the nine short profiles have none of it. `churchLines` in `deityService.js` sends manifestations (fenced as signs and omens; the book's damage, saves, compulsions and healing are not rules), church structure whole (source-era framed), the specialist-priest name and the spell names only. Specialty-priest mechanics and avatar statistics stay in the data and never reach the prompt. The top-level `favoredWeapon` (Mask, Xvim) is the avatar's own weapon text and reaches the prompt labelled "Avatar's weapon"; the appendix favored weapon is separate. Amaunator reads alive before 661 DR, a derived year (`AMAUNATOR_FADES`), then follows the 1996/5e-era rules. Story options are stored and not wired into creation. `PIETY_DEITIES` (`mythicProgression.js`) is a separate list of 53 and lacks 18 of the registry gods.

### Feats — `server/data/featRegistry.js`, `server/services/featMechanicsService.js`

Two catalogs, kept in step by hand: `featRegistry.js` (what the DM prompt says a feat does, plus the server's origin-feat check, `category: 'origin'`) and `client/src/data/feats.json` (the level-up picker). `feats.json` holds all 75 2024 PHB feats in book text, plus three 2014 feats (`source: "2014"`) and the thirteen homebrew level-up feats. Every entry carries `category` (Origin / General / Fighting Style / Epic Boon), `prerequisites` in the book's wording, and `repeatable`. The structured gates are `minLevel`, `prerequisiteScore` (all of), `prerequisiteScoreAny` (any of), `prerequisiteFeature`, and `abilityIncrease { ability | choice, max, lackingSaveProficiency }`. The level-up picker (`featPickHelpers.js`) and the server's level-up route (`server/data/featCatalog.js`, which reads the same JSON) apply the same checks. The registry carries effect text for only 30 of the 75 book feats; the DM sees the rest by name only. Origin feats come from the theme (fixed) or the Human Versatile pick (`ORIGIN_FEATS` in `creator-next/mixedAncestry.js`); general feats are taken only at level-up. The fourteen homebrew feats from feat-addition-14 sit in the registry's own `ADDED_FEATS` list (`source: 'homebrew'`, a ruleset id), and their engine side is one marked module, `featMechanicsService.js`:
- **Feat uses** live on the feat's own entry in `characters.feats` (`uses.used`) and refill on a long rest.
- **Initiative** adds Alert's +PB and asks for Tactician's d4, both through `pendingInitiative`.
- **Markers**: `[FEAT_USE]` covers Elegant Maneuver, Seismic Touch and Sage Advice. `[WINNING_WORDS]` is Silver Tongue's contest. `Feat=` on `ROLL_REQUEST` applies a situational rider, and `Free=` on `SPELL_CAST` spends a Trapper free cast.

Structured prerequisites and the +1 of a half-feat are checked at level-up for registry feats that carry them.

`parsePlayerDiceInput` + `formatPlayerDiceDirective` in `dmPromptBuilder.js` are a pair — validator and the prompt text it guards — and are kept adjacent so the bounds and the wording cannot drift apart. Three rules worth knowing:

- **Absent ≠ zero ≠ malformed.** `null`/`undefined`/`''` mean "no roll" and are the common case. Damage `0` is legitimate; guard with `Number.isInteger`, never truthiness.
- **Malformed is a `400`**, raised before the session lookup. Silently dropping a number the player typed returns the roll to the AI without telling anyone.
- **The directive is appended to the player's action, not the system prompt** — `applyLeanTransforms` could strip it there, and the numbers describe *this* action so recency belongs next to it. The route strips it back off before the single `messages` write, so it never accretes in stored history. The clean action is what persists, transcribes and reaches the client; `ai_call_log` alone records the augmented text.

`tests/hybrid-combat-dice.test.js` covers both layers — the pure functions, and the real route over the stubbed-LLM harness.

Session-end HP heuristics are retired (`hpChange = 0`). All three `Math.max(1, ...)` floors are gone, and `PUT /api/character/:id` clamps `current_hp` to `[0, max_hp]`.

### Session end — `POST /:sessionId/end`

Also order-sensitive. `daysElapsed` is measured, not scored: `sessionEndDays` (`server/services/restTimeService.js`) counts the whole days between the session's start date and the world clock as `[TIME_ADVANCE]` and `[REST]` markers left it, so a session that marked no time advances 0 days. A flashback leaves the world clock put and uses the session's own `elapsedHours` (minimum 1 day). If the clock cannot be read, the same `elapsedHours` floor applies. Then:

1. `UPDATE characters SET game_day` — advances the campaign clock.
2. **Living-world tick**, `processLivingWorldTick(campaign_id, daysElapsed)`. **Must run after step 1**: the tick derives its own clock from `MAX(game_day) FROM characters`, so ticking first would advance the world against the day the session *started* on and every deadline would resolve a session late. `tests/session-end-world-tick.test.js` asserts this via the weather stamp.
3. `queueTickHighlights` — narrative-queue entries for spawned world events **only**. Faction quests, merchant orders, base threats, NPC mail, consequences and notoriety all queue themselves at the point of production; re-queueing them here would double every entry.
4. Notes / NPC / memory extraction, then `generateSessionChronicle`.
5. `rollUpOldChronicles` — **after** the chronicle, since this session's chronicle is what pushes the oldest one out of the verbatim window.

Every one of these is individually wrapped: a failed tick or rollup must never fail the session that triggered it.

**Items and gold are applied once.** The session-end model lists everything the session changed, and play has already applied most of it. The trigger `session_holdings_watch` (migration 135) logs every change to a character's inventory or gold while a session is active into `session_holdings_log`; `reconcileInventoryChanges` (`sessionHoldingsService.js`) drops from the model's list whatever the log shows, and drops what it cannot tell apart. **A migration that rebuilds `characters` drops this trigger and must create it again.**

### What the player was shown — `server/services/playLogService.js`

`dm_sessions.play_log` holds the story as it was on screen (markers stripped, ⚙ and 🎲 lines included). `GET /active/:characterId` returns it as `display_messages`, with the waiting rolls (`rollPromptService.js`) and the fight tracker, and never the raw `messages`, `transcript` or `session_config`: those hold DCs and notes for the DM. A session from before migration 135 is rebuilt from its transcript.

### Deleting

Foreign keys are enforced, so a new table that points at `dm_sessions` or `campaigns` must be added to `sessionDeletionService.js` or `campaignService.deleteCampaign`, unless it cascades. `tests/audit-fixes-server.test.js` reads the schema and fails when one is missing. Both deletes are one transaction. Clear History only sets `history_cleared`: the DM's memory hangs on those sessions.

### Context bounds

Unbounded prompt growth is the failure mode that would eventually end a long campaign.

- **Two-tier campaign history.** `getSessionSummariesForPrompt` returns the newest 10 verbatim, **ordered oldest-first** — `dmSession.js` treats the last element as most recent, so do not flip to DESC. Everything older is compressed by `rollUpOldChronicles` into one running "campaign so far" paragraph on `campaign_chronicle_rollups` (one row per campaign+character, rewritten in place), capped at `MAX_ROLLUP_CHARS`. The rollup is **incremental**: only newly aged-out chronicles are sent, with the previous paragraph, so cost does not grow with campaign length. `through_session_number` is the resume point and must not advance on a failed or empty roll — that would drop history with nothing standing in for it.
- `CHRONICLE_VERBATIM_TAIL` is deliberately the same value as `SESSION_SUMMARY_PROMPT_LIMIT`. The verbatim window and the prompt window are the same window; letting them drift drops or duplicates sessions.
- `calculateChronicleBudget` is capped by `MAX_CHRONICLE_BUDGET`.
- `checkPromptSize` in `aiCallLogger.js` warns at 60k / errors at 100k estimated tokens. It **never throws** — instrumentation must not break gameplay. It sits there because every AI call funnels through the logger with the full prompt in hand.

### Row-built campaigns (campaign play slice, 2026-11-29)

`campaigns.build_kind` says how a campaign was made: `NULL` (older), `plan` (model-written plan text) or `rows`. `build_state` is `building` / `ready` / `failed`; only `ready` or `NULL` opens Play (`playGate`, used by `server/utils/campaignGate.js`). A row left at `building` by a stopped server reads as `failed` (`buildsInProgress.js`, `withLiveBuildState`): read `build_state` through it.

- **Build** (`campaignBuildService.js`): outline → skeleton of every chapter to level 20 (kept in `campaign_skeletons`, never on `campaigns`: it says who holds a secret) → chapter 1 only: templates → outline facts → **the planner writes what is left open** → validators and sense checks → exits compiled to predicates → every row in **one** transaction, or none. `fill: templateFill` builds without a model (tests).
- **Planner** (`campaignFillService.js`, `campaignBuilder/fillPlan.js`, `senseChecks.js`): six grouped, schema-forced calls per chapter in the `planner` role: masks fifth, secrets last and alone, so no public text (a mask included) is written by a call that holds a secret. Code attaches everything mechanical. A failing field gets code repair, then at most two field repairs (the same failure twice running stops), then its template. More than 20% of slots templated, or a templated main quest, re-rolls once and then fails the build. A model that cannot be reached fails the build. Telemetry: `campaign_fill_log`. The AI call log keeps the planner's prompts but never its replies.
- **Outline `vision`** (`campaignOutlines/vision.js`): the first chapter from the New Campaign form.
- **Ledger** (`campaignLedgerService.js`, `campaign_events`): what the engine saw happen, append-only, each event with an audience (public / person / secret) and a basis (fact / told / agreed). `syncLedger` diffs engine state against it, so every code path that kills somebody or takes an item is covered. A promise is in it only once the player says yes (`spoken_promises`).
- **Threads** (`campaignThreadService.js`, `open_threads`; `campaign_threads` is the Prelude's): antagonist, planted secret, situation, hook, debt, promise. Planning and checking are pure (`campaignBuilder/spine.js`). A chapter build that leaves one unanswered fails by its name.
- **Library** (`adventureExtractService.js`, `adventureLibraryService.js`, `campaignBuilder/outlineFormat.js`): the `extractor` role reads a PDF or text into an outline. Every fact is checked against the document; code repair, two field repairs, then the document **fails by name. There is no template fallback.** Outlines hold structured facts, secrets go to `library_secrets`, the document is not kept (only one-way hashes of its wording, so `sense.document_prose` can stop it reaching a row). Outline facts are fenced constraints for the planner, never DM text. The call log keeps neither the extractor's prompts nor its replies.
- **Next chapter** (`campaignRollingService.js`): built when the player moves on. Skeleton entry settled from the character's actual level; the dead and destroyed rolled again by seed; a refused way of asking is closed for its own quest only; a refused *line* (one of the seven `MORAL_TAGS` of a quest refused for good, `line_refused` in the ledger) may be asked for by no later quest or approach; the other nine content tags never close. The planner gets ledger lines and row states as fenced data. **No chronicle, rollup or session note may be read there.** A failed build leaves the old chapter in place, with the reason in `chapter_builds`.
- **Re-approach**: a refusable job is written with its opening approach and one backup; the second fresh one is written live (`writeApproach`) before the refusal is taken.
- **Play** (`campaignChapterService.js`): the DM prompt carries the current chapter only, with everybody's motivation and the stored checks of the current place and accepted jobs, between `CHAPTER_OPEN` and `CHAPTER_CLOSE`, refreshed every turn. The plan text is never read for a row-built campaign, and an older campaign never gets the block.
- **Recall** (`campaignRecallService.js`, recall-in-play 2026-12-16): the chapter block also carries a bounded `RECORDED PAST` section chosen from the ledger by audience, speakers, the people present, place, live quests and open obligations, whole records only, within `MAX_RECALL_TOKENS`. It reads no summary and writes nothing. `syncLedger` runs at session start, before and after every turn and at session end. The call log's metadata names which records reached the prompt. Row-built campaigns only: older ones have no ledger. Live probe: `node tests/live/recall-in-play-live.mjs`.
- **State changes by engine events only**: the player's accept / decline / advance buttons, `[PLACE_ENTERED]`, a fight ending, time passing. `questService` refuses to change a chapter quest.
- **Situation clock**: a step per player long rest, per day that otherwise passes (`scheduleService.advanceDays`; reason `rest_long` is skipped so a rest over midnight counts once) and per finished journey.
- **Secrets** (`campaign_secrets`): a public **mask** (topic, behavior) and a locked **payload**. `campaignPayloadService.js` is the only module that reads a payload's text, and only once `state` is `revealed`. `campaignRevealService.js` unlocks one on an engine event only: the player's press (Persuasion or Intimidation, their own roll), a confession's condition, evidence (a search or an item), a deathbed. Never put a payload in a prompt to write a mask: `masks.js` makes one by rule.
- **Knowledge** (`campaignKnowledgeService.js`, `campaign_facts`, `fact_knowers`): every fact is public, flagged per knower (`'pc'` or an npc id), or locked. One model call plays everybody, so each turn works out its **voices** (whoever the player is speaking to) and the chapter block is cut to what all of them know; the history sent is cut to what they heard (messages carry a tag `k`); the summary is not used for them. A fact said privately (`PRIVATE_WORDS`, in the action or the reply) is learned by whoever was told it, not by the room (`playerTells`, `heardInReply`; knowledge-scoping 2026-12-20; a revealed secret is left as it was). Said aloud, the room learns it even when the player knew it already. **Replacement is read per knower** (per-knower-replacement, Zach 2026-12-20): the record keeps one current truth and its history (`superseded_by`), but `knows(fact, who, facts)` gives each person the newest version on it that they know, so somebody who never heard a scoped change still answers from the older fact (outdated, honestly, never a lie), and a public replacement leaves nobody with the old one. `knewOf` is plain "ever knew" (history answers). Every per-person reader reads `factsOf(..., { history: true })` through `knows`: `promptFacts`, `heardBy`, `tagTurn`, `playerTells`, `heardInReply`, `knownTo`, the chapter block's PEOPLE lines, the player's page and protected turns. The life-event admission checks read the record's current truth only. The history is at most `MAX_HEARD` (40) messages, so what those voices heard before it is carried as the words themselves (`heardEarlier`, in-session-memory 2026-12-18): the player's telling, and pledges spoken aloud to the player, only from times every voice was there, private words only to whoever they were said to, whole records within `MAX_CARRY_TOKENS` (900), with an omitted count in the call log's metadata only. It rides the action for that turn, is never stored, and no model writes it. Protected turns get none.
- **Fact intake** (`factIntakeService.js`, `heard_facts`, `heard_intake`, fact-intake-build 2026-12-19): after each turn is saved, a cheap call to the main voice (never on the player's wait; skipped offline) PROPOSES what in the exchange is worth remembering; the engine ADMITS it (`admit`): grounded in the player's line or the person's quoted words, speaker and hearers decided by the engine (the model may narrow, never widen), basis `said`, `did` (as the player told it) or `indicated` (Zach's ruling: a nod counts only when it answers a yes-or-no question and fits the person; the engine writes that record's words). Never fact. A reply that does not answer the question, narration, stock gestures, protected replies and turns that tell a secret are never records; promises and debts keep their own boxes. The carry-over (`carryFor`) chooses captured records by relevance, with search words from the local model started when the turn arrives and waited for at most `SEARCH_WAIT_MS`, only when there is more than fits; turns nobody captured still go through `heardEarlier`. Private lines are kept from other voices in the recent talk too (`k.x`, `privateLines`). A protected question about a person or object may answer from these records, always as whose word they were. Live probe: `npm run test:fact-intake -- <long|gesture|piggyback>`. What is stored is whole. Unknown facts are absent, never marked. Anything that writes a lasting record from messages must go through `forRecords`.
- **The reply guard** (`campaignBuilder/replyGuard.js`, `guardReply`): with no payload to leak, the model pressed for a secret makes one up. A turn where the player works on somebody is judged; a made-up reply is asked for once more, then the mask is played as it is written. `sceneDirective` rides the player's action and is never stored.
- **Protected factual turns** (`protectedTurnService.js`, invention-fix 2026-12-16): on a direct question of fact about something the record can name, the engine decides `answer` / `evade` / `unknown` before the model call and speaks that core itself. The engine's "do not know" lines vary in wording and rotate per campaign, never the same twice running (`campaignBuilder/notKnowing.js`; the reply guard's last word too). The model's words stay only when an allow-list says they are gesture or weather (`campaignBuilder/protectedVoice.js`); no rewrite, no second call, and the reply guard does not run on such a turn. Rumors, gossip and lies are `campaign_facts` rows with a `basis` other than `fact` (`recordClaim`); `factsOf` leaves them out unless asked, and only a protected turn speaks them. The only thing in play that creates one is a self-answer marked as a lie (below). Diagnostics: `ai_call_log.metadata.protected`. Live probe: `node tests/live/protected-turn-live.mjs`. Feelings, opinions and plans stay open (feelings-and-plans, 2026-12-19) when naming a person is the sole reason to protect and the question matches `FEELING_SHAPES`, or, failing the list, a local-model read by meaning (`classifyMeaning`, waited for at most `SELF_CLASSIFY_WAIT_MS`) says so, nothing presumes a status, death, debt or secret, and none of its words is the record's; no read keeps it protected. Asked of a third person about somebody else's inner life, it stays open only if every voice witnessed that person (`witnessed`: present now, an exchange heard this session, a record of their words heard, or a statement of theirs); otherwise they do not know, unless they are positioned to know (knowledge-scoping, 2026-12-20): every voice knows a flagged fact of that person (news they told or heard) and answers from it, news first; or every voice has a close recorded link (`linkBetween`) and the turn stays open, their guess their word. Status (marriage, alive or dead, kin, membership, identity, `STATUS`) and a person's own life (`SELF_TOPICS`: home, abode, kin, past, trade, name, age; asked as "you" or in the third person) are protected, and only a record that speaks of it answers. A recorded agenda (`kind = 'motivation'`) never answers any protected question about a person, general or not (open-turn-news, 2026-12-20).
- **Self-knowledge** (`selfKnowledgeService.js`, self-knowledge-invention 2026-12-20): asked about their own life with nothing recorded, the one person spoken to decides it (verdict `invent`; married, kin, home (where they come from), abode (where they live now), past and trade only). The answer rides the same call as `[SELF_ANSWER: Fact= Says= Lie=]`; `settleInvention` checks it before the player sees it (about them, the fact itself and not a report of the telling, answers the question, no number, date, debt or promise, nobody else in the record, no locked secret's mask topic in words, one fact, a lie only with a recorded agenda) and writes it as a public fact with `origin = 'invented_on_asking'` and its provenance (`provenance_json`: who was asked, who asked, world day, the question, session and turn); a failed check turns it aside in their words and writes nothing. An invented fact is never overwritten by another invention; only a life event (below) supersedes it. A secret-holder may invent (life-fact-changes, Zach 2026-12-20): the question, and then the proposed answer, are read by meaning against each of their locked mask topics on the local model (`secretBand`/`bandRead`, waited for at most `SECRET_BAND_WAIT_MS`, never the payload): near turns aside (`secret-near`), tangential invents under a plain-answer directive, unrelated invents freely; a failed, slow or unsure read turns aside (`secret-unread`), never invents. The read is an attempt and misses oblique masks (the life-fact-changes report, section 9). A person asked their own feeling or plan on an open turn (`selfStateAsk`) states it in the same marker; `settleSelfState` writes it after the turn as `stated_on_asking`, flagged to whoever heard, and a newer statement of the same topic supersedes the older (`superseded_by`; `factsOf` hides superseded rows unless `history`). Third parties never invent; alive or dead, membership, identity and age are never invented. Diagnostics: `ai_call_log.metadata.protected.self`, `metadata.self_state`, `selfKnowledgeFacts`. Live probe: `node tests/live/self-knowledge-live.mjs <scene>`.
- **Life events** (`lifeEventService.js`, life-fact-changes 2026-12-20): a life fact may change, and never has to. The DM proposes a change on the reply that shows it, `[LIFE_EVENT: Person= Topic=marriage|family|home|trade Fact= Grounds=witnessed|told Teller= Tier=]` (taught neutrally by `LIFE_EVENT_RULE` in the chapter block); `settleLifeEvents` admits or refuses it after the turn is saved, off the player's wait, and never on a protected turn. Witnessed: the person is here and the scene shows it (narration, the player's action, or words somebody else said; never the person's own say-so, and nobody's words where a recorded agenda or lie touches it). Told: a teller here who passes all six of Zach's tests (a recorded channel, world time since last seen by tier: minor 30 / major 90 / monumental 180 days, a birth 270; domain fit; consistency with the record; ordinary scale; one told change per person per 90 days). Admitted, it is written with `origin = 'life_event'` and provenance: public when witnessed; when told, flagged (knowledge-scoping, Zach 2026-12-20) to the person it is about, the teller and the player (`told`), and everybody here as witnesses unless it was said privately (`hearersOf`); a told marriage's halves are known to both spouses. Older rows written public stay public. `lifeHistory` answers per knower (`knownBy`: what they ever knew): "then" and "now" are the versions they know, "now" the newest of them, and nothing when they know of no change; the person's current fact on that topic (and a seeded fact that speaks to it) gets `superseded_by`; a marriage's other half on record updates too; a second shop adds and supersedes nothing; a move never touches a birthplace. A person's own death, a death on record and the off-screen-risk list are never life events. A new marriage is refused while the record (either half's) says married with no recorded end: widowed or separated on record, or a spouse of the record dead in the ledger. **News on an open turn** (open-turn-news, Zach 2026-12-20): when nothing protects the turn, `newsDirective` rides the action (never stored) naming, for each voice, only the absent people the record gives them a channel to, what that link would know and how long since the player saw them; that speaker may volunteer ordinary news the DM decides, on the same `LIFE_EVENT` told grounding, admitted under the six tests unchanged. Nobody with a channel (a stranger), somebody seen within a month, dead, with the party or already told of within the budget: no directive. Protected turns never get it. Diagnostics: `ai_call_log.metadata.news` (ids, link, days only). Live probe: `node tests/live/open-turn-news-live.mjs [runs]`. A secret-holder's change passes the same band read. A past-tense question ("were you married when we met?") answers from history (`lifeHistory`). Diagnostics: `ai_call_log.metadata.life_events`, `lifeEvents(campaignId)`. Live probe: `node tests/live/life-fact-changes-live.mjs <band|marriage|secret|report>`.
- **Year**: `campaigns.year` seeds the campaign's `world_clock` at build; sessions start from that clock. With none given, the build takes the outline's own `year` when it names one, else the world clock's. The brewery starts in -360 DR (Zach, 2026-12-21). `region` works the same way: the build's own, else the outline's, else the campaign's starting place; the brewery is on the Sword Coast, outside an unnamed small town.

### Defeat outcomes — `server/services/defeatOutcomeService.js`, `lastChanceService.js`

Every fight, in any campaign, has a `fight_records` row: what each enemy group **wants** (rolled at COMBAT_START) and how the fight ended. The want decides knockout, capture, robbery, being spared or driven off; a chapter place's `defeat_outcomes_json` limits which are open there. The player's choices (run, hide, call for help, surrender, ambush, escape captivity, ransom) arrive as `combatIntent` in the message body; run and hide ask for the player's own d20 through `pendingRoll` + `pendingIntent`. `checkRunningFight` runs after the player's action and after the NPC turns; `finishFight` records the ending once. `rollLastChance` (5%, one roll per fight) is called only where a third failed death save would write `is_dead`.

### Campaign acts

`campaigns.current_act_index` (migration 062) points into `campaign_plan.main_quest.acts`. Reads go through `resolveCurrentAct`, which **clamps** — the pointer is a column and the acts live in a regenerable JSON blob, so they drift. Nothing advances the act automatically; `POST /api/campaign/:id/act/advance` drives it, because deciding an act has ended is a narrative judgement and a mechanical trigger would advance the arc on a schedule the story has not earned.

### No authentication — but `req.user` is still load-bearing

There is no sign-in. The account system (register, bcrypt, JWT, per-request Bearer token, `LoginPage.jsx`) was deleted in v1.0.173; the app opens straight into play.

**What survived is campaign ownership.** `campaigns.user_id` (migration 013) still exists, and `campaignService.getAllCampaigns` / `getActiveCampaigns` both open with `if (!userId) return []` — written so a caller with no user context leaks nothing. That makes a missing `req.user` a **silent empty campaign list**, not an error: every request still returns `200`.

`server/middleware/currentPlayer.js` therefore keeps `req.user` populated — it resolves the lowest-id `users` row (creating a default when the table is empty) and caches it for the process. It is not a gate; it rejects nothing. **Any Express app that mounts campaign routes must mount it too**, production and tests alike — that omission is what kept `campaign-import.test.js` red for its whole life. `tests/current-player.test.js` guards the round trip.

### Persistence

- **Migrations** (`server/migrationRunner.js`): each `up()` and its `_migrations` insert run in **one transaction**, so a failure rolls back and is safely retried. Pass `tx` into `up()`, never `db`. Numbered `NNN_*.js`, additive, idempotent via `PRAGMA table_info`.
- **Backups** (`server/scripts/backup.js`): the path is chosen by the **URL scheme**, not by whether `TURSO_DATABASE_URL` is merely set. A remote scheme is pulled down via embedded-replica `sync()`; unset or a `file:` URL uses `VACUUM INTO`. `VACUUM INTO` does **not** work against Turso — it runs server-side. Getting this wrong is not a soft failure: feeding a `file:` URL into `syncUrl` makes the libsql native layer **panic**, which no JS `try/catch` can absorb, so the fire-and-forget session-end backup takes the whole process down. Every backup is reopened and verified before older ones are pruned.
- **RNG** (`server/utils/rng.js`): mechanically meaningful engine rolls (NPC initiative, enemy attacks, crafting) go through `roll`/`rollD20`/`pick`/`shuffle`. Cosmetic randomness is deliberately left alone. Seeding is not implemented; its correct home is per-session, not per-campaign.

---

## Key files

**Infrastructure** — `server/index.js`, `server/database.js`, `server/migrationRunner.js`, `server/config/featureFlags.js`, `server/middleware/currentPlayer.js`, `server/utils/{rng,sessionLocks,contextManager,llmJson,safeParse,errorHandler}.js`, `server/scripts/{backup,run-tests}.js`

**Session & prompt** — `server/routes/dmSession.js`, `server/services/{dmPromptBuilder,dmSessionService,markerSchemas,markerPipeline,characterHpService,combatMarkerService,aiCallLogger,llm,localModels}.js`

**World & story** — `storyChronicleService.js`, `livingWorldService.js`, `campaignPlanService.js`, `questService.js`, `consequenceService.js`, `narrativeQueueService.js`, the `npc*Service.js` family

**Gameplay** — `weatherService.js`, `survivalService.js`, `craftingService.js`, `merchant*Service.js`, `mythicService.js`, `pietyService.js`, `notorietyService.js`, `baseThreatService.js`, `partyBaseService.js`

**Character creator (MVP)**: `client/src/components/creator-next/` (six stages), committed through `POST /api/character/:id/commit` in `server/routes/character.js`. A species trait that says "choose" gets its picker from `client/src/data/speciesChoices.js`, which the server imports too (`speciesChoicesService.js`; picks in `characters.species_choices_json`, migration 126). Player-facing trait text lives in `client/src/data/traitDetails.js`; the data tables are not rewritten for it. A finished character's species, class and subclass are locked on both save paths (`server/services/creationLockService.js`); level-up is its own route and is not covered

**Species (2024 rebuild)**: Aasimar, Dragonborn, Dwarf, Elf, Gnome, Halfling and Tiefling are the 2024 entries, with no species ability scores. Their trait text and the lineage and legacy tables live in `server/data/species/base2024.js`; non-PHB variants are built on that base with `onBase`, listing only what they replace and add. Lineages and legacies are **variants** (`variantRequired`); Mixed Ancestry picks them as species-choice slots, and `LINEAGE_OPTIONS` in `speciesChoices.js` is kept in step with the tables by hand (tested). A removed 2014 subrace string on an old row resolves to the species. The variants built on the 2024 base give no ability scores either (the human, half-elf and half-orc marks keep theirs). A finished elf, gnome or tiefling with no lineage, or a mixed character holding a lineage power with no pick, chooses it once on the sheet (`POST /api/character/:id/lineage`), then it is locked. `speciesMagicService.js` derives the species spells from species, picks and level; it stores only free casts spent and the High Elf cantrip swap (`species_uses_json` on `characters`, migration 127, and on `companions`, migration 128), is consulted by `spellCastService` before a slot is spent, and is reset by rests. Dwarven Toughness is applied at creation and level-up, for companions too; Warforged Integrated Protection adds +1 AC. **Aasimar paths** (homebrew HB-AASIMAR-PATHS, Zach 2026-12-21, `server/data/species/aasimarPaths.js`, flag `HOMEBREW_AASIMAR_PATHS`): Protector, Scourge and Fallen are a required creation variant over the book; the path fixes the Celestial Revelation form (`variant.path.form`, read by `revelationPathForm` in `speciesTraitService.js`) and the ancestry feat list (`path.listId`). An Aasimar saved with no path keeps the book's per-use form choice and all three lists, and is never asked for a path.

**Species traits** (`speciesTraitService.js`) are counted and applied by the engine for the player and companions. Uses pools (Breath Weapon, Healing Hands, Celestial Revelation, Draconic Flight, Stonecunning, Relentless Endurance, Forceful Presence) live in `species_uses_json.traits` and are spent through `[SPECIES_TRAIT]`; running states sit on `session_config.speciesStates`. Species resistances apply to typed damage (spells, traps, hazards, declared damage with `Type=`, and enemy attacks; `[ENEMY_ATTACK Type=]` types an invented enemy's blow). Save advantage (Gnomish Cunning, Brave, Fey Ancestry, poison) rides `ROLL_REQUEST` (`Against=` names the condition). **Halfling Luck** holds a player's reported 1 (`pendingLuck`, in the turn route and crafting) until they send the reroll or answer `keep`; engine-rolled companion d20s reroll themselves. **Heroic Inspiration** comes from a long rest only to humans and mixed Resourceful (`isResourceful`); anyone else holds it only after an award.

**Ancestry feats**: who is offered which feat, and which are parked, is `ancestryFeatRulesService.js`; every offer site asks it (picker route with `?character=`, creation commit, level-up, companion auto-pick, Prelude hints), and a holder keeps their feat. The seed refreshes name and text on existing rows. The feats that change a trait the engine counts are applied by it. Their numbers live in one marked homebrew module, `ancestryFeatEngineService.js` (Healing Hands Expanded, Mourner's Gift, Miracle Hands, Guardian Ascendant, Necrotic Shroud Expanded, Inner Radiance Expanded, Wings of Mercy, Breath Intensified, Breath Fury, Dragon Aspect, Elder's Breath, Hellish Wrath, Dark Sight); Breath Practiced and Tremor Adept sit with the use pools. Elder's Breath's recharge is a d6 the player rolls at the start of their turn (`pendingRecharge`, asked on its own), engine-rolled for companions. A species reaction spell (the Infernal Hellish Rebuke) spends its free cast like any other species spell, with the lineage ability's save DC. Other ancestry feats are DM prompt text

**Prelude (post-MVP; the code exists but is out of MVP scope)**: `server/routes/prelude.js`, `preludeSessionService.js`, `preludeMarkerDetection.js`, `preludeArcService.js`, `preludeCanonService.js`

---

## Known structural debt

Verified during the Phase 1–4 refactor; none of it is scheduled yet.

- **Play requires a campaign; creation still does not set `characters.campaign_id`** (S1, 2026-11-17). `campaign_id` gates chronicle generation, chronicle summaries, canon-fact budget, crafting, weather, notoriety, the living-world tick and the rollup, so a campaign-less character cannot play: the client shows Play closed with "Create or join a campaign to play", and the server refuses `POST /api/dm-session/start`, every session route that plays, shops, moves time or records memory, and the meta-game time advance with `409 CAMPAIGN_REQUIRED` (`server/utils/campaignGate.js`). Nothing auto-creates a campaign; the player joins through New Campaign / attach. A newly committed character is taken straight to the New Campaign form with *A Most Potent Brew* chosen (campaign-start-flow); an edit returns to the roster. **Clock invariant:** no character's play moves another character's clock — `scheduleService` never mirrors the campaign-less fallback row onto characters, and a campaign-less out-of-session time cost (spellbook copy, downtime rest) moves only that character (`{ characterId }` scope). The Prelude is exempt by construction (its own router never touches the clock, chronicle or shop).
- **`dm_sessions` has no `campaign_id` column**, so `session.campaign_id` in `dmSession.js` is always `undefined` — it reaches `ai_call_log` as a null. The campaign is only reachable via `characters.campaign_id`. This is what broke `generateSessionChronicle` for its entire life before Phase 4; check the column exists before selecting it.
- **The prelude runs two parsers** over the same text (`validateDmMarkers` + `detectPreludeMarkers`) and carries an ordering invariant (`AGE_ADVANCE` → `HP_CHANGE`) that the pipeline's declaration-order dispatch cannot express.
- **Marker lists drift by hand** — `MARKER_SCHEMAS`, the prompt text and the handler registry are maintained separately. The player-facing strip is NOT one of them any more: `server/services/markerStrip.js` generates it from `MARKER_SCHEMAS` (schema names only — the Prelude's bare-uppercase catch-all would also eat the taught `[OOC: …]` recruitment question), and the turn narrative, the reloaded history, the session opening and the resume recap all use it.
- **`ai_call_log` is pruned, not archived.** It stores full prompts and full conversation history per call. Session end runs `pruneAiCallLog()` (`server/services/aiCallLogger.js`), which clears the heavy content columns of rows older than `AI_CALL_LOG_RETENTION_DAYS` (default 30). There is no export of old rows before pruning.
- **`validateDmMarkers` runs twice per turn** over the same narrative.
- **No trigger advances the campaign act.** The lookup is dynamic as of Phase 4, but `POST /api/campaign/:id/act/advance` is the only thing that moves the pointer.

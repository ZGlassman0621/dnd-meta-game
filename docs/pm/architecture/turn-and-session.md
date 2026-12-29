# Turn and session

The turn loop, markers, what the DM is sent, session end, what is kept and deleted, the database, feature flags, testing, and known debt.

Moved word for word from `CLAUDE.md` on 2026-12-28 (`docs/pm/reports/claude-md-slim-REPORT.md`). Rules and traps are in `CLAUDE.md`; system detail is added here, not there.

## The turn loop — `server/routes/dmSession.js`

`POST /:sessionId/message` is the core path, and its **ordering is load-bearing**:

1. **Session lock** taken (`server/utils/sessionLocks.js`). A concurrent POST gets `409`. Released in a `finally` covering every exit.
2. Per-turn system-prompt suffix rebuilt — current vitals, then the repetition ledger. Both are stripped and re-appended each turn by **one combined regex**; splitting them causes either accretion or silent deletion. The weather-and-survival block is replaced in place (`refreshWeather`), like the chapter block.
3. LLM call.
4. **Marker dispatch — before any persist.** A crash after this loses the turn rather than recording a narrative whose effects never applied.
5. **The combat loop** (`server/services/combatLoopService.js`), when a fight is running. The ENGINE owns the turn order; the DM's `[TURN_ADVANCE]` is stripped before dispatch. The player's turn stays open until they end it (`playerTurnService.js`: the End turn button, their words, or nothing left to spend). Then the route makes **one DM call per NPC turn**, enemy or companion: the DM chooses the action and writes its marker, the engine resolves it and the result is said in the DM's voice (`tableVoice.js`; no "⚙" line reaches the player in a fight), and the loop stops on the player's turn again. A death save is asked for here when the player is at 0 HP.
   **A fight ends only when it is resolved** (`server/services/combatResolutionService.js`). Every enemy must be `dead`, `fled`, `surrendered` or `settled` (the `combat_enemies.status` CHECK, migration 115). The DM writes `[ENEMY_FLEE]`, `[ENEMY_SURRENDER]` or `[COMBAT_SETTLE]`, or `[COMBAT_ESCAPE]` when the party gets away (the enemies stay `active` where they were, and there is no pursuit). Morale flight writes `fled` through the same `setEnemyStatus`. A `[COMBAT_START]` during a running fight adds its enemies to that fight: same encounter, numbered on, slotted in by initiative. A re-listed name that is already in the fight is skipped. Resolved enemies are marked `out` in the turn order rather than spliced out, because turn hooks key on the index. `[COMBAT_END]` is refused while an enemy still stands, and the refusal note goes to the DM. The engine ends the fight itself when none is left active and records the outcome as a ⚙ line and a `COMBAT OVER` fact.
6. Handler results folded into `result.messages`.
7. **Exactly one** `UPDATE dm_sessions SET messages`.

Two tests cover this path, and they cover different things:

- `tests/turn-e2e.test.js` drives the real route over HTTP against a real database with only the model transport (Ollama) stubbed (`tests/helpers/llmHarness.js`). It asserts on behaviour: markers apply, the player-facing narrative is marker-free while stored history keeps markers intact, a malformed marker queues then consumes a correction, 0 HP asks the player for a death-save d20 and their reported die settles it, a failed LLM call writes nothing, and a concurrent POST gets `409` before the model is called.
- `tests/turn-write-ordering.test.js` still enforces steps 4–7 **structurally**, and is not redundant: on the happy path both orderings produce identical output, so no behavioural test can see the difference.

**Do not wrap marker dispatch in `db.transaction('write')`.** libSQL transactions are connection-scoped while all the handlers (167 registered, in 60 services, on 2026-12-28) write through `dbRun` on the outer client, so it would roll back nothing while taking a `BEGIN IMMEDIATE` lock that the handlers then contend against — and `markerPipeline` swallows handler errors into `{ok:false}`, so the failure would surface as a `200` with a saved narrative and no effects. Real turn atomicity needs an `AsyncLocalStorage`-backed ambient executor in `server/database.js`; that is its own project.

## Markers

`markerSchemas.js` defines the schemas (199 on 2026-12-29); `markerPipeline.js` owns validation and dispatch. Handlers register via `registerHandler(schemaKey, fn)` at module load, co-located with the service that owns the side effect. **A handler service must be imported for its side effect in `dmSession.js` or it silently never runs.**

Schemas without handlers are a legitimate end state — validation alone provides correction-loop feedback. Malformed markers queue a correction on `session_config` that is injected into the next turn.

## What each call is sent — `server/services/promptShapeService.js`

**`messages[0]` always holds the whole prompt; each DM call is sent a copy with the rules its moment has no use for cut out** (prompt-diet, 2026-12-22). The pieces are `[when, text]` lists in `dmPromptBuilder.js` (`WORLD_RULES`, `COMBAT_RULES`, `MERCHANT_RULES`, `RECRUIT_RULES`; the gated ones are `GATED_RULES`), cut by exact text, so a prompt without a piece word for word keeps what it has. `readSituation` decides once per turn: a running fight (`runningFight`) sends the fight rules without shopping and recruiting; any sign that one may start (`fightSigns` in the player's action or the DM's last reply, a fight marker in the last two replies, a waiting engine roll, a pressed fight or scene button, a chapter place with enemies waiting or a dungeon, the hero down or captive) sends both; otherwise the fight rules stay out. Class rules go only for classes in the party. **Every doubt or error sends more, never less**, and how a fight starts (`COMBAT_START`) is always sent, because the DM may start one unannounced. A rule needed outside a fight must not sit inside a `FIGHT` piece: split the piece. Diagnostics: `ai_call_log.metadata.prompt_shape`. Live probes: `tests/live/prompt-diet-live.mjs` (fights) and `character-voices-live.mjs`.

## One order per topic, facts from their record (prompt-cleanup, 2026-12-22)

- **What changes in play is never written into `messages[0]` at session start.** Hit points (player and companions), death saves and slots are `vitalsBlock` in `liveStateService.js`: appended to every call, the opening included, and refreshed before each NPC's turn. Shelter is `hasShelter`, said once, in the weather block; `characters.shelter_type` is read by nothing. In a campaign with a chapter record, place and quests are the record's alone.
- **A check the story cannot go on without** (Zach, 2026-12-28; `neededCheckService.js`). Outside talk a near miss is an ordinary failure. The one exception: every `[ROLL_REQUEST]` other than talk and saves answers `Needed=`, before the die, with "no" or with what it is; `neededLines` asks it each turn by the main job's name. It stands only while the job the chapter turns on is open, and never in a fight. Missed by 1–2 (`costly`), it works and costs something: a price the DM records (`pricePaid`), or else the engine takes `HOURS_LOST`. A natural 1 and a miss of 3 or more still fail, and the DM leaves another way on. The DM is not shown the sum of a costly success, because a total under the number was told as a failure. The page is never told which checks were needed.
- **Asking something of somebody** (roleplaying-systems-review, Zach 2026-12-28; `socialCheckService.js`, `social_attempts`). Persuasion, Deception and Intimidation come in as `[ROLL_REQUEST: Skill= Target= Ask= DC= With= Because=]`: DC is the bare ask, With is what it takes given the player's argument, and it stands only when `Because` is really the player's words (`restsOn`). The modifier is never touched. `bandOf` reads the margin: success, near miss (1–2, a cost or counter-offer, **never a pass**), minor (3–4), major (5+ or a natural 1). `costOf` says what each does; the engine applies it. `askedBefore` refuses the same ask unchanged. `[SOCIAL_TERMS]` holds what they want, and `Kind="my_error"` is the one correction of a mis-set number, once a session. `bearing` tells the DM how it is said from the sheet's Charisma, never what is said. **What the player's roll has just won stands through any second telling** (`wonOver`, `tellFindsService.againDirective`): an engine refusal changes how it is carried out, never the yes.
- **Insight** is set against passive Deception for honest and lying alike; a low roll is spoken by the engine (`hardToRead`), the same words for both, with no model call. Reading somebody (`isReading`) is not a question to them: it goes past the mask and the guards on questions, straight to the roll, once a day for each subject (`noteReading`). **Anything of a roll sent to the page goes through `forThePlayer`**: no number, margin, or whether somebody lies.
- **The turn route's gate on a reply** (outside fights): `askRefused` (a roll with nothing to roll for) and `playerVoiceGuard.spokenForPlayer` (words, agreement, feelings or decisions the player did not write) each ask for the reply once more; what is still spoken for the player is then cut.
- **Whose turn it is to speak** (`companionFloorService.js`, `session_config.floor`): after whoever was addressed, up to two companions, the longest silent first. `scene.floor` is passed to `spokenTo` so that they do not make it unclear whom the player means.
- **A roll request ends the DM's reply** (the engine adds its dice line after it). The engine asks for every roll except the player's own damage or healing spell, where the DM names the dice.
- **When a check is called is one rule**, in CHECKS & SAVES: the outcome is uncertain and it matters, whatever the verb. Nothing is triggered by words in the player's action.
- **`HP_CHANGE` is for what no other marker carries**: a potion, a healer outside the party, harm outside a fight.
- Examples in the prompt use no name from its own overused list and no real place name. `tests/prompt-cleanup.test.js` holds all of this; run it after any prompt edit.

## How a scene is run (dming-guidance, 2026-12-22)

`SCENE_CRAFT` in `dmPromptBuilder.js` (RUNNING THE SCENE, after the craft principles) is positive guidance on pacing, wants, stakes, how a reply ends, detail and refusal. It yields to every rule, is sent on every call (never in `GATED_RULES`), and must not name a price, a command or a "never", nor ask the DM to add anything. `tests/dming-guidance.test.js` holds that. Changing its wording changes play: replay the `craft-*` scenes in `tests/live/prompt-cleanup-live.mjs` against `docs/pm/dming-guidance/RUBRIC.md`.

## Session end — `POST /:sessionId/end`

Also order-sensitive. `daysElapsed` is measured, not scored: `sessionEndDays` (`server/services/restTimeService.js`) counts the whole days between the session's start date and the world clock as `[TIME_ADVANCE]` and `[REST]` markers left it, so a session that marked no time advances 0 days. A flashback leaves the world clock put and uses the session's own `elapsedHours` (minimum 1 day). If the clock cannot be read, the same `elapsedHours` floor applies. Then:

1. `UPDATE characters SET game_day` — advances the campaign clock.
2. **Living-world tick**, `processLivingWorldTick(campaign_id, daysElapsed)`. **Must run after step 1**: the tick derives its own clock from `MAX(game_day) FROM characters`, so ticking first would advance the world against the day the session *started* on and every deadline would resolve a session late. `tests/session-end-world-tick.test.js` asserts this via the weather stamp.
3. `queueTickHighlights` — narrative-queue entries for spawned world events **only**. Faction quests, merchant orders, base threats, NPC mail, consequences and notoriety all queue themselves at the point of production; re-queueing them here would double every entry.
4. Notes / NPC / memory extraction, then `generateSessionChronicle`.
5. `rollUpOldChronicles` — **after** the chronicle, since this session's chronicle is what pushes the oldest one out of the verbatim window.

Every one of these is individually wrapped: a failed tick or rollup must never fail the session that triggered it.

**Items and gold are applied once.** The session-end model lists everything the session changed, and play has already applied most of it. The trigger `session_holdings_watch` (migration 135) logs every change to a character's inventory or gold while a session is active into `session_holdings_log`; `reconcileInventoryChanges` (`sessionHoldingsService.js`) drops from the model's list whatever the log shows, and drops what it cannot tell apart. **A migration that rebuilds `characters` drops this trigger and must create it again.**

## What the player was shown — `server/services/playLogService.js`

`dm_sessions.play_log` holds the story as it was on screen (markers stripped, ⚙ and 🎲 lines included). `GET /active/:characterId` returns it as `display_messages`, with the waiting rolls (`rollPromptService.js`) and the fight tracker, and never the raw `messages`, `transcript` or `session_config`: those hold DCs and notes for the DM. A session from before migration 135 is rebuilt from its transcript.

## Deleting

Foreign keys are enforced, so a new table that points at `dm_sessions` or `campaigns` must be added to `sessionDeletionService.js` or `campaignService.deleteCampaign`, unless it cascades. `tests/audit-fixes-server.test.js` reads the schema and fails when one is missing. Both deletes are one transaction. Clear History only sets `history_cleared`: the DM's memory hangs on those sessions.

## Context bounds

Unbounded prompt growth is the failure mode that would eventually end a long campaign.

- **Two-tier campaign history.** `getSessionSummariesForPrompt` returns the newest 10 verbatim, **ordered oldest-first** — `dmSession.js` treats the last element as most recent, so do not flip to DESC. Everything older is compressed by `rollUpOldChronicles` into one running "campaign so far" paragraph on `campaign_chronicle_rollups` (one row per campaign+character, rewritten in place), capped at `MAX_ROLLUP_CHARS`. The rollup is **incremental**: only newly aged-out chronicles are sent, with the previous paragraph, so cost does not grow with campaign length. `through_session_number` is the resume point and must not advance on a failed or empty roll — that would drop history with nothing standing in for it.
- `CHRONICLE_VERBATIM_TAIL` is deliberately the same value as `SESSION_SUMMARY_PROMPT_LIMIT`. The verbatim window and the prompt window are the same window; letting them drift drops or duplicates sessions.
- `calculateChronicleBudget` is capped by `MAX_CHRONICLE_BUDGET`.
- `checkPromptSize` in `aiCallLogger.js` warns at half the context window and errors at three quarters (32,768 and 49,152 estimated tokens at the default window; `DM_PROMPT_WARN_TOKENS` and `DM_PROMPT_ERROR_TOKENS` override). It **never throws** — instrumentation must not break gameplay. It sits there because every AI call funnels through the logger with the full prompt in hand.

## Campaign acts

`campaigns.current_act_index` (migration 062) points into `campaign_plan.main_quest.acts`. Reads go through `resolveCurrentAct`, which **clamps** — the pointer is a column and the acts live in a regenerable JSON blob, so they drift. Nothing advances the act automatically; `POST /api/campaign/:id/act/advance` drives it, because deciding an act has ended is a narrative judgement and a mechanical trigger would advance the arc on a schedule the story has not earned.

## No authentication — but `req.user` is still load-bearing

There is no sign-in. The account system (register, bcrypt, JWT, per-request Bearer token, `LoginPage.jsx`) was deleted in v1.0.173; the app opens straight into play.

**What survived is campaign ownership.** `campaigns.user_id` (migration 013) still exists, and `campaignService.getAllCampaigns` / `getActiveCampaigns` both open with `if (!userId) return []` — written so a caller with no user context leaks nothing. That makes a missing `req.user` a **silent empty campaign list**, not an error: every request still returns `200`.

`server/middleware/currentPlayer.js` therefore keeps `req.user` populated — it resolves the lowest-id `users` row (creating a default when the table is empty) and caches it for the process. It is not a gate; it rejects nothing. **Any Express app that mounts campaign routes must mount it too**, production and tests alike — that omission is what kept `campaign-import.test.js` red for its whole life. `tests/current-player.test.js` guards the round trip.

## Persistence

- **Migrations** (`server/migrationRunner.js`): each `up()` and its `_migrations` insert run in **one transaction**, so a failure rolls back and is safely retried. Pass `tx` into `up()`, never `db`. Numbered `NNN_*.js`, additive, idempotent via `PRAGMA table_info`.
- **Backups** (`server/scripts/backup.js`): the path is chosen by the **URL scheme**, not by whether `TURSO_DATABASE_URL` is merely set. A remote scheme is pulled down via embedded-replica `sync()`; unset or a `file:` URL uses `VACUUM INTO`. `VACUUM INTO` does **not** work against Turso — it runs server-side. Getting this wrong is not a soft failure: feeding a `file:` URL into `syncUrl` makes the libsql native layer **panic**, which no JS `try/catch` can absorb, so the fire-and-forget session-end backup takes the whole process down. Every backup is reopened and verified before older ones are pruned.
- **RNG** (`server/utils/rng.js`): mechanically meaningful engine rolls (NPC initiative, enemy attacks, crafting) go through `roll`/`rollD20`/`pick`/`shuffle`. Cosmetic randomness is deliberately left alone. Seeding is not implemented; its correct home is per-session, not per-campaign.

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
| `PROGRESSION_AWARDS` | **on** (MVP) | Only the `MYTHIC_TRIAL` auto-advance in `mythicService.js`; that code exists, but Mythic is post-MVP. Ancestry feats are wired end to end: creator pick at L1, tier picks at L3/7/13/18, `character_ancestry_feats`, character sheet, DM prompt |
| `NPC_DEATH_SYNC` | on | Canon-fact death reconciler — a reconciler, not simulation |
| `SESSION_END_BACKUP` | on | Fire-and-forget snapshot after session end. Forced off in `run-tests.js` |
| `HOMEBREW_ANCESTRY_FEAT_ENGINE` | on | The engine applies what held ancestry feats change on species traits (`ancestryFeatEngineService.js`). Off, the base 2024 trait is counted |
| `HOMEBREW_MARTIAL_FEAT_ENGINE` | on | The engine applies the 53 weapon-mastery and weapon-pair feats (`martialFeatMechanics.js`, `martialFeatService.js`). Off, they are DM prompt text only |
| `HOMEBREW_*` fight rules | on | One switch each, off meaning the 2024 book: `SAVE_NATURALS`, `PERKINS_CRIT`, `FLANKING`, `MORALE`, `USAGE_DIE`, `REACTION_ROLL`, `CHASE`, `EXHAUSTION_COIN`, `HEALING_SURGE`, `OVERHEAL` (`combatHouseRules.js`; see **Fights** in `combat.md`). The test harness turns `REACTION_ROLL` and `CHASE` off for older suites |
| `HOMEBREW_AASIMAR_PATHS` | on | Protector, Scourge and Fallen as a required creation pick. Off, the 2024 book: no variant, the form chosen at each use, all three feat lists |
| `HOMEBREW_DURABILITY` | on | Weapons, armor and shields take notches, and break or go dull |
| `HOMEBREW_SCROLL_CHECK` | on | Anybody may try a scroll. Off, only whoever has the spell on their list |
| `HOMEBREW_FLOATING_LOOT` | on | Small rewards from rooms gone past turn up later |

**Known inconsistencies** — expect them:

1. Hunger and thirst are derived from `game_day` at read time, not ticked. They were never affected by the flag in either direction.
2. NPC "days since last seen" and promise deadlines are computed inline in the prompt builder, but the stored dispositions behind them decay only under `NPC_AGING`, which is still off. The DM can still say "you haven't spoken to Marta in 40 days" while Marta's disposition is unchanged. **The tick does not fix this** — `NPC_AGING` is a separate session-start flag.

**`DEFERRED_RESOLUTION_ACTIONS` must stay off while `LIVING_WORLD_TICK` is off.** Those actions (a companion sent away, a merchant commission, a fortress threat) queue a resolution that only the tick delivers, so with the tick off a companion sent away never returns. The two flags are a pair and move together. The tick is off, so this one is off. Session end runs a sweep (`deferredResolutionSweep.js`) for rows left from when the tick was on; it is not a reason to turn the flag on.

## Testing

The rules are rule 3 of `CLAUDE.md`. This is how the suite and its helpers work.

| | |
|---|---|
| `npm run test:campaign-fill` | Live check: the real model builds chapters (not part of `npm test`) |
| `npm run test:campaign-rolling` | Live check: the real model builds chapter 2 from chapter 1's ledger (not part of `npm test`) |
| `npm run test:campaign-secrets` | Live leak probe: canary secrets against the real model (not part of `npm test`) |
| `npm run test:campaign-plan` | Live check: the real model writes an older-style campaign plan (not part of `npm test`) |
| `npm run test:adventure-ingest` | Live check: the real model reads an adventure into an outline (not part of `npm test`) |
| `npm run test:leak` | Live leak test: a person holding a secret, pressed for it (not part of `npm test`) |
| `npm run test:kimi-stress -- <scenario>` | Live stress probes for the main voice. **Always costs money** (not part of `npm test`) |
| `npm run test:fact-intake -- <phase>` | Live probe of fact intake on the main voice. **Always costs money** (not part of `npm test`) |

The other checks do not set `MAIN_VOICE`, so with `MOONSHOT_API_KEY` in the environment their `dm` and `generation` calls go to the paid voice too.

- No file in `npm test` calls a live model or spends money. The runner points `OLLAMA_URL` and `MOONSHOT_BASE_URL` at a dead loopback port (`http://127.0.0.1:9`), removes `MOONSHOT_API_KEY`, and sets `MAIN_VOICE=gemma`, so a call no stub catches fails in milliseconds. A test of the main voice opts in (`MAIN_VOICE=kimi`, a fake key) and scripts replies with `llm.kimiReply(...)` (`tests/kimi-voice.test.js`). The live-model checks run separately, on purpose: the `npm run test:*` scripts above, and the probes in `tests/live/`.

**Known failing: none.** The last full run on record was 360 of 360 files green, for v1.0.317 (`docs/pm/reports/arcana-items-creatures-REPORT.md`); `tests/` held 361 files on 2026-12-28. On Windows the runner names any file it counted as `pass*` or retried once after libSQL's native `0xC0000005` crash; see `server/scripts/run-tests.js`. macOS/Linux never take those branches.

**No test needs a running dev server.** `campaign-import.test.js` and `integration.test.js` each build their own Express app on port 3001.

**Testing what a page does** — use `tests/helpers/clientHarness.js`. `mountClient(component, props, server)` bundles the real component and runs it in jsdom with a scripted server, so a test clicks, types and reads the page. Test client behavior this way, never by searching the source text.

**Testing anything that calls an LLM** — use `tests/helpers/llmHarness.js`. `installLlmStub()` swaps `globalThis.fetch`, so it intercepts every Ollama request (`/api/tags`, `/api/chat`) without touching production code, and the real `llm.js` still runs (request building, the streamed-reply parser, error tagging). `startTurnServer()` mounts the DM router on an ephemeral port — never import `server/index.js` in a test, it calls `app.listen(3000)` at import time. In the default strict mode an unscripted model call throws. `installLlmStub({ ollamaDown: true })` simulates Ollama not running; use `{ status: 404 }` for a missing model (tagged `LOCAL_MODEL_MISSING`, not retried).

## Known structural debt

Verified during the Phase 1–4 refactor; none of it is scheduled yet.

- **Play requires a campaign; creation still does not set `characters.campaign_id`** (S1, 2026-11-17). `campaign_id` gates chronicle generation, chronicle summaries, canon-fact budget, crafting, weather, notoriety, the living-world tick and the rollup, so a campaign-less character cannot play: the client shows Play closed with "Create or join a campaign to play", and the server refuses `POST /api/dm-session/start`, every session route that plays, shops, moves time or records memory, and the meta-game time advance with `409 CAMPAIGN_REQUIRED` (`server/utils/campaignGate.js`). Nothing auto-creates a campaign; the player joins through New Campaign / attach. A newly committed character is taken straight to the New Campaign form with *A Most Potent Brew* chosen (campaign-start-flow); an edit returns to the roster. **Clock invariant:** no character's play moves another character's clock — `scheduleService` never mirrors the campaign-less fallback row onto characters, and a campaign-less out-of-session time cost (spellbook copy, downtime rest) moves only that character (`{ characterId }` scope). The Prelude is exempt by construction (its own router never touches the clock, chronicle or shop).
- **`dm_sessions` has no `campaign_id` column**, so `session.campaign_id` in `dmSession.js` is always `undefined` — it reaches `ai_call_log` as a null. The campaign is only reachable via `characters.campaign_id`. This is what broke `generateSessionChronicle` for its entire life before Phase 4; check the column exists before selecting it.
- **The prelude runs two parsers** over the same text (`validateDmMarkers` + `detectPreludeMarkers`) and carries an ordering invariant (`AGE_ADVANCE` → `HP_CHANGE`) that the pipeline's declaration-order dispatch cannot express.
- **Marker lists drift by hand** — `MARKER_SCHEMAS`, the prompt text and the handler registry are maintained separately. The player-facing strip is NOT one of them any more: `server/services/markerStrip.js` generates it from `MARKER_SCHEMAS` (schema names only — the Prelude's bare-uppercase catch-all would also eat the taught `[OOC: …]` recruitment question), and the turn narrative, the reloaded history, the session opening and the resume recap all use it.
- **`ai_call_log` is pruned, not archived.** It stores full prompts and full conversation history per call. Session end runs `pruneAiCallLog()` (`server/services/aiCallLogger.js`), which clears the heavy content columns of rows older than `AI_CALL_LOG_RETENTION_DAYS` (default 30). There is no export of old rows before pruning.
- **`validateDmMarkers` runs at least twice per turn** over the same narrative: in the message route, in every `processResponseMarkers` call, and in `repairMarkers` on a main-voice turn.
- **No trigger advances the campaign act.** The lookup is dynamic as of Phase 4, but `POST /api/campaign/:id/act/advance` is the only thing that moves the pointer.

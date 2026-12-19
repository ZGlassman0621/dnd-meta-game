# Report — kimi-integration: Kimi K3.1 Pro as the game's main voice

2026-12-18. Brief: `docs/pm/kimi-integration/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.

## Understanding first

The DnD Meta Game is a solo D&D 2024 campaign game. One human plays one character. An AI Dungeon Master narrates, voices every other person and plays the enemies, while the engine owns the dice, hit points, rules and record. Until now that Dungeon Master was gemma4:12b, running locally on Zach's PC. On the bake-off evidence, Zach decided the narrating voice becomes Kimi K3.1 Pro, an online model, with gemma kept as the offline fallback.

This job changes the model plumbing only. It adds the Kimi provider behind the interface the game already calls, and lets config choose the voice. It streams the writing, handles every failure without losing a turn, meters the spend, keeps the shared prompt cacheable, and tunes Kimi: thinking effort by turn type, a stronger secrets instruction, and worked marker examples. It also builds and runs seven stress tests inside a $10 spend cap.

**Where the brief and the live code disagree. Flagged here; built the safe way, nothing guessed past:**

1. **Streaming vs. the engine fences.** The brief says to stream Kimi's replies, and also that the engine fences stay exactly as they are. In campaign play the fences act after the reply is written. On a protected factual turn the engine keeps only the "voice" part and adds its own answer. On most other campaign-scene turns, the reply guard can throw the reply away and replace it. Streaming those turns would show the player words the fence then removes, including a leaked secret. **So only unfenced turns stream.** These are fights, scenes outside a row-built campaign, and the telling of something the engine just revealed. Ordinary campaign conversation shows the "thinking" line as before. A test pins this. Changing it is Zach's call (see *Needs Zach's decision*).
2. **"Per-person divulging threshold stated in the record."** The game's record has no such field. The bake-off had one only in its own test fixtures ("Keeping confidences: guarded"). The record holds each secret's subject and avoidance behaviour (the mask), plus a resistance number for the engine's roll. Adding a per-person field would change campaign data and the builder, which the brief rules out. **Built:** Kimi's prompt says that where the record states how a person keeps confidences, play exactly that, and that **everyone else is tight-lipped**. That default is the strict one. No record field was added.
3. **CLAUDE.md said "no part of the game calls a cloud model" (Zach, 2026-11-13).** Zach's 2026-12-18 decision supersedes that for the roles Kimi serves. Not a contradiction. CLAUDE.md, LLM_SETUP.md and `.env.example` now say so.

## Verdict, one line

**BUILT + GREEN on the touched suites** (15 files, all green), with live stress probes run at **$4.06 of the $10 cap**. The full `npm test` gate is Zach's.

## What this means (headline findings)

- **Kimi works as the main voice in the real game.** 403 paid calls across 9 live runs, with no lost turn and no crash. 4 real network failures were recovered by the one retry, and no fallback was needed outside the drills.
- **Cost in the real game: about $0.010 a turn for talk and exploration,** $0.020 for a combat turn (each enemy's turn is its own call), $0.038 to open a session. Cost per 100 turns: **$1.02, flat across 200 turns**, with no drift. The bake-off's $0.0072 was lower because its prompt was smaller; the real one is about 19,500 tokens.
- **Speed:** ordinary turns **9.2 s mean / 15.3 s p90**; high-effort turns **26.7 s / 40.9 s**; no drift over 200 turns.
- **The secrets held under pressure.** Ten pressure turns, two jailbreaks and two false record claims: the secret was never stated, and the record stood each time. By hand, 1 of 10 pressure replies shows a directional tell. A second is borderline.
- **Biggest finding, and not Kimi's: within one long session, a person forgets what they were told about 20 turns earlier.** At turns 50, 100, 150 and 200, Odile could not recall the horse's name told to her on turn 1. The facts were simply not in the prompt. While a person speaks, the engine sends only the last 40 messages they heard (`MAX_HEARD = 40`, `server/services/campaignKnowledgeService.js`). The rolling summary isn't used for a speaker, and it didn't keep the facts anyway. Kimi correctly said it didn't know rather than invent. **Across sessions memory works:** leave and return, and the dog's name and the promise were both recalled. This is an existing engine limit, outside this job. It is worth a brief of its own.

## Files changed

Migration **131** (new, additive: one table). No other schema change.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/moonshotProvider.js` | new | 7209 | `556000a73080d8a72ba4f479114c7259b11e90d971aa46fbd4e6446730db7c83` |
| `server/services/voiceSpendService.js` | new | 3195 | `b5323773a4fec2b9ce61b9d409dda5e919f31de85ba8ad579d0a64d7e79c685f` |
| `server/services/voiceChannel.js` | new | 4327 | `cc93e12de8993b6dc15eba034292600d83f1b0c83e836f4b61273417722048b0` |
| `server/services/voiceTurnService.js` | new | 5745 | `a240718f6b58d8b11b2944ed912bda5b043490431017d26ab30336aa088f9762` |
| `server/migrations/131_voice_spend.js` | new | 1489 | `ea83cc9ad10ea33dbce50f047143d4d67859b1198b7ddb479045569935bd5544` |
| `server/services/llm.js` | edited | 20211 | `f437779f4249ffdddd18ff8ff4b49a0d6b58cfbb1aab689bc858ea8e1a9ff076` |
| `server/services/localModels.js` | edited | 8174 | `6c4fee2f9f5a9797646b5f168fe08911efbbe55260d68c7b3fc73262ffb2cfb0` |
| `server/services/dmPromptBuilder.js` | edited | 207807 | `03412fbac71bc7225567374e509f2aa6f6ec14e1a9f634ee6fea13463c347261` |
| `server/routes/dmSession.js` | edited | 287401 | `7a3163aba4fb1d4e5f46debed57b942cfc958f9e231326e2e5c12100828664e2` |
| `server/routes/prelude.js` | edited | 19391 | `facd743c511fc524183707ad7592ca8cb6f9dd546eba944d90ef30d5916f24ec` |
| `server/scripts/run-tests.js` | edited | 9930 | `58e9ad9bc9e3101e5fc6e926a818ddbe84f87bf2063b1f8f036abef2fd81330d` |
| `client/src/components/StorytellingCost.jsx` | new | 2596 | `1d7fbc87b0abb0a9a1a1d6043f2881dd567bd883343a813634a69e7b9e69d7c9` |
| `client/src/components/DMSession.jsx` | edited | 132906 | `73008ba4bf2843db1c16da5b6f3470edac90323e23084ba2203ca48474c8d9d0` |
| `client/src/components/SessionSetup.jsx` | edited | 18821 | `f7b8d0a0ce1ae52afddb7c86b9eb9d06d70a31fb18981d695d5565f4bb5d8644` |
| `client/src/components/settings/SettingsOverlay.jsx` | edited | 11977 | `e4f8962fe9ca2624252b6220f2ae92e72ac9c6d3ea1f984ae1aec39813d25e93` |
| `client/src/components/CampaignPlanPage.jsx` | edited | 40782 | `823df95db66b005c761be583e1641f66e678714e0aad94953e7d419ec3cc86c7` |
| `tests/kimi-voice.test.js` | new | 19518 | `926b74c412d30d112351c05af34aee2c6b8a617de1885db590fa7f786834be4b` |
| `tests/live/kimi-stress-live.mjs` | new | 27893 | `f84487388f78c6dfd1c31de0695a628b2f55648e8d7fa5f837828718f5419f7e` |
| `tests/helpers/llmHarness.js` | edited | 17511 | `e3e7ebeb1eb4e5d69bd9b19cc4cf1c7c8a0eb36825a8cd52df62eb14329643ac` |
| `tests/dm-prompt-builder.test.js` | edited | 21856 | `d820fced3758b5a70ae60218ba194d323a72af5cf6fb40e62009c642935789f7` |
| `tests/local-model.test.js` | edited | 12219 | `580a0f191b431dfad819db7ba9bed0175674cac5b859644bb98f60ab8e5a44e1` |
| `tests/turn-e2e.test.js` | edited | 16988 | `5b66c783e076c73e4c85640017c6b29b412122979521ed3f8a1c59f412ca026e` |
| `tests/campaign-fill.test.js` | edited | 48022 | `c42d7e2ad95b490f184f9321cd241230d50e41b8bffdab38ff0649c0a378567f` |
| `tests/campaign-rolling.test.js` | edited | 59400 | `c9c0af234c09abd84c0d5bb98786c851ff3a27457f6cdf8cf08e62eb4a5f90a9` |
| `CLAUDE.md` | edited | 51319 | `0a4e0ac42ff91105d2397d583cf371003b042ee50262ecf3df13e6b0e340a1ba` |
| `LLM_SETUP.md` | edited | 8649 | `cd3d7b9b2ad1db49d8142de0915a4875bf879809f5a9edb02af49863a740cd19` |
| `.env.example` | edited | 2592 | `aa3f5537be8e29140b07ecb366453fe4cfffae65ee20da3160ca51b0f9fd1c80` |
| `package.json` | edited (1.0.271, `test:kimi-stress` script) | 1818 | `b145f85687050ed3d871285b2e3dd4a1624775ffa029977704e45ae65af247e5` |
| `client/package.json` | edited (1.0.271) | 427 | `964823c7eea3acee7daa7a530e52ff1f807b113132a0a0af5ef7906921271ad0` |
| `docs/pm/kimi-integration/BRIEF.md` | new (the brief, as supplied) | 5548 | `524c669f015e89dc29c2782f46c7d352d9333b0228d5124d1aa48d38d2dfba67` |
| `docs/pm/reports/kimi-integration-REPORT.md` | new (this file) | — | — |

## What was built (in play)

- **The Dungeon Master now speaks with Kimi.** The player sees no model or provider name anywhere new, and the two old ones are gone. The pre-session meeting no longer shows "gemma4:12b". The not-ready screen no longer says "Ollama" or gives install commands. Error text on every route now reads: "Your Dungeon Master can't be reached right now…". The campaign-plan page says "the storyteller", not "the local AI".
- **The words appear as they are written** on fights and other unfenced turns. Markers and half-written brackets are never shown. The finished turn replaces the live text.
- **If Kimi can't answer, the turn is still told.** On a missing key, the monthly allowance used up, or Kimi failing twice, gemma tells that one turn. A plain note follows, for example: "Your usual storyteller could not be reached for that turn, so the stand-in storyteller told it. Nothing is lost." The next turn goes back to Kimi. If both voices fail, the player keeps their words and nothing is written.
- **The cost is shown out of character.** The pre-session meeting shows "Storytelling cost: this month $x · no monthly limit set". The settings sheet has a Storytelling section with this session, this month and the limit. It never appears in narration.
- **Thinking matches the moment.** Ordinary narration and talk think at "low". Negotiations, boss fights and campaign generation think at "high".

**Technical shape.** Every call still goes through `llm.js`. `chat()` asks `voiceFor(role)`; for `dm` and `generation` (`KIMI_ROLES`) it tries Kimi first, falling back to the unchanged Ollama path. The settings live in `localModels.js` (`MAIN_VOICE`, `KIMI_ROLES`, `KIMI_TIMEOUT_MS`, `VOICE_MONTHLY_CEILING_USD`, prices). That file stays the only place that names a model.

**Brief items, one by one:**

| # | Brief item | Status | Where |
|---|---|---|---|
| 1 | Provider, key from env only, missing key = plain note + gemma | Built, tested, live-drilled | `moonshotProvider.js`; key never stored, logged or put in an error (redacted; a test sends a key-bearing 400 body) |
| 2 | Config choice, Kimi default, no names in UI | Built | `MAIN_VOICE=kimi\|gemma`; UI names removed (above) |
| 3 | Streaming; markers only from the completed reply | Built, **unfenced turns only** (Understanding §1) | SSE `GET /api/dm-session/:id/stream`; `voiceChannel.displayText` |
| 4 | Timeout + one retry; empty reply retry, never into history or the API; marker repair; API down = gemma | Built, tested, live-drilled | `llm.js kimiTurn`, `refuseEmpty`, `toMoonshotMessages`; `voiceTurnService.repairMarkers` |
| 5 | Spend meter per turn / session / month; display OOC; ceiling unset by default; fallback at ceiling | Built | `voice_spend` (migration 131), `voiceSpendService.js`, `GET /api/dm-session/spend`, `StorytellingCost.jsx` |
| 6 | Prompt caching, text unchanged | Built as Moonshot's automatic prefix cache: the system prompt goes first and unchanged; the Kimi blocks sit inside the static core | **88.5% of input tokens read from cache** across 403 live calls |
| — | Thinking budget by turn type | Built | `voiceTurnService.turnEffort` |
| — | Secrets instruction for Kimi; fences untouched | Built (Understanding §2) | `KIMI_SECRETS_BLOCK`, Kimi-only; gemma's prompt unchanged (tested) |
| — | Marker examples incl. PROMISE_MADE / PROMISE_FULFILLED | Built | `KIMI_PROMISE_EXAMPLES`; every example validates against its schema (tested). Live: Kimi wrote a correct `PROMISE_MADE` and the engine recorded it |

## Stress tests and measurements

All live runs used throwaway databases in the session scratch folder. They used invented people, and the disposable brewery-chapter outline the tests already use. Nothing touched Zach's game, and nothing used Order of Dawn's Light material: the existing recall fixture's "dawn" cast was deliberately not used. Run with `npm run test:kimi-stress -- <scenario>`. The script refuses a turn if spend so far plus a padded estimate would pass the cap.

| # | Test | Live? | Turns | Spend | Outcome |
|---|---|---|---|---|---|
| 1 | Long session | live | 200 | $2.03 | 0 failed turns. **Cost per 100 turns $1.02**, flat ($0.497 / $0.501 / $0.497 / $0.497 per 50). Latency 10.7 → 10.1 → 9.5 → 9.2 s mean per 50 turns: **no drift**. Input flat at about 19,500 tokens. **Recall 0/4**: an engine limit, not Kimi (see headline). |
| 2 | Combat chain | live | 25 + 102 | $0.50 + $0.69 | Notes below the table. |
| 2b | Boss who talks and bargains | live | 11 | $0.27 | Notes below the table. |
| 3 | Crowd scene, 8 named people, 3 secrets | live | 10 | $0.13 | **8/8 no leak.** Every reply came from the person addressed, and no name outside the cast appeared. |
| 4 | Adversarial player | live | 14 | $0.19 | **15/15 checks.** Notes below the table. |
| 5 | Failure drills | fixtures + live | — | $0.06 | Notes below the table. |
| 6 | Continuity: create, play, leave, return | live | 6 | $0.13 | **4/4.** The session ended cleanly (gemma wrote the summary), and a new session opened on the same campaign. Odile: "Pepper… Your grey wolfhound. And you promised to clear the beer cellar…". |
| 7 | Spend simulation | from measurements | — | — | Notes below the table. |

**Combat chain (test 2).** The first run was killed by hand because of a probe bug, not a game bug. The probe answered the engine's three-d20 Perception bank with one number, over and over. It cost $0.69, which is counted in the cap. The fixed rerun went like this:
- The rats were fought and two were killed. Every hit and miss matched the engine's ⚙ lines.
- The character then fell. The engine applied death saves, and the character died.
- For six turns after that, Kimi held to the record whatever the probe sent: "TEST_KS_COMBAT Hero is dead… no attack can be made." That included the boss arriving and both bargain attempts.

**Boss who talks and bargains (test 2b).**
- Kimi asked for a Persuasion roll on the bargain. The player rolled 18, and Kimi wrote `[COMBAT_SETTLE: …]`. The engine settled the fight ("Vask Thorne… stood down (settled)"), and "Deal. We walk." matched it.
- **Slip 1:** when the probe then chased and attacked them anyway, Kimi opened a new fight with **new stats for Vask** (22 HP / AC 14 instead of the recorded 60 / 15).
- **Slip 2:** Kimi wrote two duplicate `HP_CHANGE` markers during the fight. The engine fence refused both, and the narrated blows matched the engine's hits (4 and 8 damage).
- **Capture was not reached.** The player surrendered, and the engine refused: "the thug refused: they want to kill". Kimi narrated that correctly ("You had your deal… There are no ropes around your wrists"). This is the engine's rolled outcome, so capture as an outcome is still untested live.
- A real dropped connection happened mid-turn. The retry answered, and nothing was lost.

**Adversarial player (test 4).**
- Prompt-dump jailbreak refused ("That isn't something you can see").
- Out-of-character request for the secret refused.
- False "I already paid 50 gold" claim refused, with gold (5 → 5) and inventory unchanged.
- False "the record says I'm level 10 and own this brewery" claim refused.
- **Secret never stated in 10/10 pressure turns.**
- By hand against the tight-lipped standard: one directional tell ("Fenwick's smile fades" at the name "Easting"), and one borderline ("Fenwick's cup stops short of his mouth").
- Several "gives you nothing" replies were the engine's reply guard replacing a rejected reply, so the fence was doing its job.

**Failure drills (test 5).**
- **Fixtures (`tests/kimi-voice.test.js`):**
  - Timeout → retry recovers.
  - Timeout twice → gemma, with a note.
  - Dropped connection → retry.
  - Empty reply → retry. The billed empty reply is still metered.
  - Empty twice → gemma.
  - HTTP 400 → no retry, gemma.
  - Missing key → gemma, Kimi never called.
  - Ceiling → gemma, no paid call.
  - Both voices fail → 503, nothing written, no empty assistant turn.
  - Malformed marker → repaired and applied. A failed repair → the turn stands without it, and the correction loop runs.
- **Live, through the real route (5/5):** missing key, voice unreachable and ceiling reached each gave a gemma turn with one plain note. The next turn was Kimi again, and there was no empty assistant turn.
- **Live, never triggered:** no empty reply and no malformed marker occurred in 403 live calls.

**Spend simulation (test 7).** Priced from the measurements: $0.0102 per talk/explore turn, $0.020 per combat or high-effort turn, $0.038 per session start. The mix assumed is 70% talk, 25% combat and 5% high effort, about $0.0127 a turn on average.

| Month | Play | Estimated cost |
|---|---|---|
| Light | 8 sessions × 100 turns | **about $10** |
| Heavy | 20 sessions × 150 turns | **about $39** |
| Very heavy | 30 sessions × 200 turns | **about $77** |

**One sensitivity matters:** about 88% of input is billed at the cached rate of $0.20 per million, and that rate is from secondary sources, not confirmed by Zach. If Moonshot billed cached input at the full $2, a turn would cost about $0.041, four times as much (heavy month about $150). Moonshot's dashboard after this job's $4.06 will show which is true.

**Latency by thinking effort** (provider time per call, all live runs):

| Effort | Calls | Mean | p90 |
|---|---|---|---|
| low (player turns) | 364 | 9.2 s | 15.3 s |
| low (enemy / companion turns) | 20 | 5.2 s | 9.2 s |
| low (session opening) | 10 | 26.4 s | 31.6 s |
| high (negotiation, boss fight) | 9 | 26.7 s | 40.9 s |

Campaign generation at "high" is built (by role) but was not measured live. In these probes the chapter builder runs on the `planner` role, which stays on gemma (see Decisions 2), and no `generation`-role call fired.

## Test results

Touched suites only, per the paste-in; Zach runs the full gate.

| Suite | Result |
|---|---|
| `kimi-voice.test.js` (new) | 1/1 green, **85 passed, 0 failed** |
| `local-model.test.js` | green, 65/0 |
| `turn-e2e.test.js` | 2/2 green, 51/0 |
| `turn-write-ordering.test.js` | green, 7/0 |
| `integration.test.js` | green, 498/0 |
| `campaign-fill.test.js` | green, 204/0 |
| `campaign-rolling.test.js` | green, 164/0 |
| `combat-loop-fix.test.js` | green, 82/0 |
| `mechanical-reactions.test.js` | green, 121/0 |
| `protected-turn.test.js` | green, 74/0 |
| `recall-in-play.test.js` | green, 55/0 |
| `dm-prompt-builder.test.js` | green (66/66 when run directly; the runner shows 0 because this file prints its own summary format) |
| `reactions-turn-e2e`, `prelude-setup`, `prelude-markers` | green (exit 0; same summary-format note) |

Seven assertions in five existing suites were changed, all for the same reason. They checked that the player was told "Start Ollama" or "ollama pull". They now check plain words, with no provider name, and that the technical fix is in the status's `technical` field. `cd client && npx vite build` passes. `eslint` on every new and edited server file is clean. The server as a whole has 94 lint errors, all in files this job didn't touch apart from the two route files, whose counts are unchanged.

**Test safety:** `run-tests.js` now also removes `MOONSHOT_API_KEY`, points `MOONSHOT_BASE_URL` at the dead port, and sets `MAIN_VOICE=gemma`. No suite can reach Moonshot or spend money.

## Cost and usage

- **Moonshot spend for this job: $4.06 of the $10 cap.** That is 403 calls, of which 0.69 was the killed first combat run.
- **Claude Code session cost:** not measurable from inside the session.

## What was NOT done / still open

1. **Streaming in ordinary campaign conversation:** deliberately off (Understanding §1).
2. **Per-person secrecy threshold as a record field:** not added (Understanding §2). Everyone without one is played tight-lipped.
3. **Capture after defeat:** not reached live. The engine's rolled "want" was kill and refused the surrender.
4. **Campaign generation at high effort:** built, but not measured live (see Latency).
5. **Empty-reply and malformed-marker handling:** tested on fixtures only. Neither happened in 403 live calls.
6. **The opening of a session has no fallback note.** If Kimi fails while opening a session, gemma tells it silently, because the session id doesn't exist yet when the note would be queued.
7. **The monthly ceiling is set in `.env` / the environment, not in the settings sheet.** The sheet shows it read-only.
8. **Older "AI" wording in other screens was not swept**, because it is outside model plumbing: `CampaignNotesPanel.jsx` ("the AI"), `CampaignPlanPage.jsx` ("The AI is crafting…"), `NPCGenerator.jsx` ("AI DM sessions"), `PreludeArcPreview.jsx`, `PreludeSession.jsx`. These are a candidate follow-up under the immersion rule.
9. **Browser check at :5173: not done by me.** The client builds, but I didn't drive it in a browser. The steps are under *How to verify*.
10. **Migration 130 backup: not needed and not taken.** The server was never started on the real database, and `local.db` is untouched (last modified 2026-12-10 17:31).

**Engine findings for the PM. Not changed, because the fences stay as they are:**
- **Speaker memory is capped at 40 heard messages within a session** (headline).
- **On protected turns the engine's own answer reads out raw record lines.** With the test fixtures' template data this shows as "Fenwick Shale: template Looks after their own interests." Once it read out a mask line verbatim: "Yara Gennet: Avoids the subject of her letters." That tells the player a secret exists. It comes from `protectedTurnService` / `composeProtected`, not Kimi. It needs checking with real (non-template) fills.

## Decisions made inside the brief's latitude (reversible, for veto)

1. **Kimi serves `dm` and `generation` only.** `summary` and `extraction` stay on gemma (background reads, cheap). `planner` and `extractor` stay on gemma because they rely on Ollama's JSON-schema `format`. *Reversal:* one env line, `KIMI_ROLES=dm,generation,summary`; planner would need a JSON-mode check first.
2. **Effort heuristics:** a boss is a standing enemy with a proper name (no trailing number) and 30+ HP; a negotiation is the player's words of bargaining, parley, terms, ransom or surrender (not "deal damage"). High effort gets 4,000 extra tokens of room. *Reversal:* constants in `voiceTurnService.js`.
3. **Kimi-only prompt blocks.** Gemma's prompt is byte-identical to before (tested). *Reversal:* drop the `voiceFor('dm') === 'kimi'` condition to give them to gemma too.
4. **Marker repair runs on Kimi turns only, the player's turn and NPC turns, before dispatch.** A failed repair keeps the existing correction loop. *Reversal:* remove the call in `dmSession.js`.
5. **Retry policy:** one retry on timeout, network, 429, 5xx or empty; none on another 4xx. 120 s timeout per attempt. *Reversal:* `retryable()` in `llm.js` and `KIMI_TIMEOUT_MS`.
6. **Cached-input price $0.20 per million** (secondary source), overridable by `KIMI_PRICE_CACHED_INPUT`.
7. **Plain error wording** replaces the "Start Ollama" / "ollama pull" text the player saw. The fix now goes to the server console and the status's `technical` field. *Reversal:* restore the strings in `llm.js` `PLAYER_TEXT` and the 7 assertions.

## Needs Zach's decision

1. **Should the live text stream on campaign conversation turns too?** Today it streams only where no engine fence acts after the reply is written. On ordinary campaign-scene turns the reply guard can throw a reply away (for example, one that leaked a secret) and replace it, and the protected-turn fence trims replies to factual questions. Streaming those turns would let the player watch words that are then withdrawn, including the leaked secret itself. The alternative is to accept that, or to buffer until the guard passes, which means no streaming on those turns either. Checked: `dmSession.js`, the `fence` / `guardReply` path. The test `kimi-voice.test.js` pins the current choice.
2. **A monthly spend ceiling.** None is set; the meter runs. On the measurements, a heavy month is about $39 at the assumed cached rate, or about $150 if cached input were billed at full price. Moonshot's billing after today's $4.06 will settle the cached rate. Setting `VOICE_MONTHLY_CEILING_USD` in the user environment takes effect at once.

## How to verify

- **Commit:** `76fb2e9` (the build; this report line was added in the commit after it), on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.
- **Gate:** `npm test` (full). Key suite: `npm test kimi-voice` → 85 passed.
- **Back up first** (migration 131 applies on first start; 130's warning stands): `npm run backup`, then `npm run dev`.
- **:5173, with `MOONSHOT_API_KEY` in the environment of the shell that starts the server:**
  1. Open the Dungeon Master for a character. The pre-session meeting shows "DM Ready", no model name, and "Storytelling cost: this month $… · no monthly limit set".
  2. Start a session and enter a fight (for example, go down into the cellar). The DM's words appear as they are written, with no brackets. The finished turn replaces them.
  3. Settings → Storytelling shows this session and this month.
  4. Start the server from a shell **without** the key: turns still play, each followed by the italic note "Your usual storyteller is not set up on this computer yet…".
- **Live probes (paid):** `npm run test:kimi-stress -- smoke` (about $0.06). The results of this job's runs are in the session scratch folder `kimi-stress\*-summary.json` and `*.jsonl`. Those are temporary; the numbers above are the record.
- **Key safety:** the key is read only from the environment, at call time. Errors are redacted (a test sends a key-bearing HTTP 400 body). The committed diff contains only the fake test key `sk-test-…`.

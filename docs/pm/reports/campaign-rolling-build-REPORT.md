# Report — campaign-rolling-build: next chapters from what actually happened

Builder: Claude Code (Opus 5.5), 2026-11-30. Brief: `docs/pm/campaign-rolling-build/BRIEF.md`. Version 1.0.235.

## Understanding

**The project.** A solo D&D 2024 "forever game": one player character, with the DM, NPCs, companions and enemies played by one local model on the player's PC.

**This job.** When the player moves on from a chapter, the next one is written from what the engine recorded: who died, what was refused, what was promised, where the party went. Nothing a model summarized is passed forward. Every loose thread is taken up, carried to a stated chapter, or stops the build by name. Two fold-ins: the DM now sees what everybody wants, and the checks written for where the party is.

**Where the brief and the live build differ.** None stopped the job. Row 1 needs Muse's answer.

| # | Brief | Live build | What I did |
|---|---|---|---|
| 1 | A refused approach carries the player's "moral line"; a refused violence approach is never re-offered as violence | An approach's method is **how the giver asks** (settled in the fill job), not what the quest has the player do | Built to the letter: a refused method is never offered again, by anyone, in any chapter. See Question 1 |
| 2 | Pre-write one backup, write the second live | Both backups were already pre-written | Now one backup, then a live call |
| 3 | "The engine already detects" places destroyed and secrets surfacing | Nothing in play destroys a chapter place or surfaces a secret | The event, the thread rule and the re-roll exist and are tested. **Nothing in play triggers them yet** |
| 4 | Promises: explicit player agreement only | `PROMISE_MADE` is the DM's reading of what was said | The player is asked, with two buttons. Only "I promised" counts |
| 5 | Append-only ledger written by engine events | A death or a lost item is written by many code paths | The ledger compares engine state with itself after each change and each turn, so every path is covered |
| 6 | Chapter 1's "refused" quests | An offer that lapsed at a chapter's end is also stored as `refused` | The ledger tells them apart: `quest_refused` and `quest_lapsed` |

Pull: "Already up to date" at `d7d8d14`. `HANDOFF.md` is identical to the copy handed over.

## Verdict

**BUILT + GREEN.** 281/281 files on the final code. Real model: 15 of 15 chapter 2 builds on the final build path. Not checked in a browser. Not a gate.

## Files changed

28 files, with sizes and hashes in Appendix A. Migration: `123_campaign_rolling.js` (additive; it also copies motivations already stored beside a secret out to the person's row).

## What was built (in play)

- **Moving on writes the next chapter**, in about 23 seconds, from what happened. The dead are gone. Old faces come back as the same people, with what was known of them marked "Known from before".
- **A campaign runs to level 20.** The brewery has ten chapters rolled ahead, and only chapter 1 is written at creation.
- **If the next chapter cannot be written**, the old one stays, the page says the new one failed and why, and the button becomes "Try to build chapter 2 again". Play is shut while it is being written.
- **Declining a job**: the first refusal is answered at once, the second in under a second by the model. The third is still the last.
- **Promises**: "Did you promise Glowkindle: ...?" appears by the chapter bar. "I did not" also clears it from the DM's memory and from that person's books.
- **The DM** knows what every person wants, and the checks for the current place and accepted jobs.

## Test results

| Run | Result |
|---|---|
| Full `npm test`, final code | **281/281 files, 22,836 assertions passed, 0 failed** |
| `campaign-rolling.test.js` (new) | 157/157 |
| `campaign-fill` / `campaign-play-slice` / `defeat-outcomes` | 199 / 160 / 183 |
| `campaign-builder-skeleton` / `-templates` / `-validators` | 535 / 524 / 412 |
| `local-model` / `s1-campaign-gate` | 64 / 52 |
| Client `vite build` | no errors |

Windows native crashes named by the runner:
- Retried and passed: `creator-next-stage5`, `creator-next-stage5-validation`, `downtime-rest`, `sorcerer-prepared-cap`, `wizard-validator-wiring`.
- `pass*`: `companion-engine`, `npc-bank-wiring`, `spell-damage`, `time-evolution`.

`campaign-rolling` takes about 52 s against the runner's 120 s limit; this drive is slow to write.

**Tests changed, and why**
- `campaign-fill`: two written approaches instead of three; everybody's motivation is on their row; a new sense failure.
- `campaign-play-slice`: only chapter 1 is written at build, so its two-chapter campaign now starts at level 17. One check now reads the chapter block instead of the whole prompt, because the prompt's own name lists deal from the same tables and once hit the same name.
- `campaign-builder-validators`: three new failures. `-skeleton`: nine modules, not eight.

## Asked for by the brief

### Ledger events (`campaign_events`)

Audience: **public**; **person** (ids listed); **secret** (engine only). Basis: **fact**; **told** (somebody was told it, which does not make it true); **agreed** (the player's own act, by button). An update is refused by the database.

| Event | Audience | Basis |
|---|---|---|
| chapter_began, chapter_advanced (with which exit) | public | fact |
| quest_offered | public | told |
| quest_accepted, approach_refused (with the axis), quest_refused | public | agreed |
| quest_lapsed, quest_resolved, quest_failed (with why) | public | fact |
| person_died, person_fled, person_joined, person_departed | public | fact |
| place_entered, place_cleared, place_destroyed | public | fact |
| place_discovered | person (player) | told |
| item_acquired, item_lost | person (player) | fact |
| clock_ticked (which step) | public | fact |
| clock_step_told | person (player) | told |
| debt_incurred, promise_kept | person (player and them) | fact |
| promise_made | person (player and them) | agreed |
| secret_surfaced (to whom) | person | told |
| secret_planted, thread_opened / _carried / _resolved, campaign_began (the starting inventory and company) | secret | fact |

Items are recorded when the last one goes or the first arrives, not per arrow. No secret's text is in the ledger or the threads (tested).

### What the planner is told

Ledger lines in plain words, at most 30 (beyond that only deaths and destroyed places are always kept): every death, the last chapter's outcomes, refused axes, and whatever the returning people, places and threads were part of. They sit between fence marks, labelled as data. Brackets, braces and the fence characters are stripped, so a promise worded like an instruction cannot close the fence (tested with one). **No chronicle:** text planted in the chronicle, its rollup and the character's notes appeared in no planner prompt (test group 6). In the live runs the chronicle text was planted in the last 15 builds and found in 0 calls.

### Spine and threads

- **Arcs:** an antagonist (chapter 1's rival), the escalating situation, and the longest-held planted secret when chapter 1 has one. Each has an earliest chapter it may close in. When an antagonist or situation is settled, the chapter just built supplies the next.
- **Other threads:** every planted secret, each debt, each agreed promise, and each main quest that failed, lapsed or was refused (a hook).
- **Each build:** takes up at least one, closes at most one, carries the rest with a stated earliest chapter. The last chapter carries nothing.
- **Six named failures**, all produced in tests. A thread with no chapter left fails the build as `thread_dropped`, naming it.
- A secret whose holder dies goes on with whoever else knows it, or is settled as "nobody living knows it".

### Skeleton ahead

**All of it, to level 20** (10 chapters from level 1). Each later chapter may want the antagonist back, and half of them want chapter 1's starting place. The dead or destroyed are dealt again from the seed, and nothing else in the chapter moves (tested).

### Boundary latency (15 chapter 2 builds, real model, warm)

| | |
|---|---|
| Chapter 2 build | mean **22.8 s**, 18.5 to 29.2 s, 5 to 7 calls |
| Chapter 1 build, same runs | mean 11.5 s |
| Cold model | The first build of the day took 58.5 s, about 47 s more than a warm one. The spike's 190 s was not seen today |
| Pre-fill during the chapter before | **Not built.** 23 s behind a message did not seem worth the extra machinery |

### Re-approach serving

| | Mean | Slowest |
|---|---|---|
| First refusal (pre-written) | 10 ms | 12 ms |
| Second refusal (live call) | **757 ms** | 985 ms |

15 of 15 live approaches came from the model, 0 from the template. With the model off, the refusal is not taken and the player is told to start Ollama.

### Telemetry, 15 chapter 2 builds

| Slot type | Slots | First-pass valid | Repair fixed / tried | Templated |
|---|---|---|---|---|
| chapter | 15 | 15 | – | 0 |
| place | 46 | 44 | fixed by code | 0 |
| person | 72 | 65 (90%) | 6 / 7 | 1 |
| quest | 48 | 47 | fixed by code | 0 |
| secret | 38 | 28 (74%) | 4 / 9 | 5 (13%) |

Breaker trips: 0 of 15. Largest template share in one chapter: 9%. Secrets do worse than in chapter 1 (91% and 88% first-pass): all were the shared-words rule, and a chapter with returning people has more public text to collide with.

### Live probe

| Run | Chapter 2 built | Found |
|---|---|---|
| 1 | 2 of 3 | A thread renamed twice. Fixed |
| 2 | 9 of 12 | A dead secret-holder whose secret somebody else knew blocked the build. Fixed, with a test |
| 3 | – | libSQL's native crash at startup, before any work |
| 4 | **12 of 12** | – |
| 5 (final code) | **3 of 3**, then an opening and 2 DM turns | – |

Three endings each time: the rival dies; a promise is owed to Glowkindle; Glowkindle dies and the clock ends the chapter. In runs 4 and 5:
- A dead person in chapter 2: **0**. A refused method offered again: **0**. A band not starting at the actual level: **0**.
- Secret text in a logged call: **0 of 98 secrets over 173 calls**. The check looks for whole text; a paraphrase would not be seen. It was taken after the builds, before the DM turns of run 5; I read those turns and saw no secret, and the canary tests cover play.

Runs 4 and 5 differ in code only by what "I did not" clears. Chapter 1 was ended by engine acts and by setting states directly (a death, a cleared cellar, a level), not by DM turns. Runs 1 to 4 did not exercise DM play.

## Not done / still open

- **No browser check on :5173.**
- **Nothing in play destroys a place or surfaces a secret** (row 3).
- **The DM's chapter block holds the current chapter only.** Asked in chapter 2 what became of people met before, the DM was vague and did not mention Glowkindle's death. What it knows of the past still comes from session memory, and that probe had none.
- Chapter 2 tends to stay on the brewery's trouble. In the patron ending that is right; after a finished job it goes on as sabotage or blight rather than something new.
- Species and stat blocks, thin prose and odd place names are as the fill report left them.
- Fled enemies who are not named people do not follow into the next chapter (unchanged).
- `npm run test:campaign-fill` was edited (one line, where it reads motivations) and not run again.
- A campaign built before this job gets a skeleton when its chapter ends (tested).
- The DM's `[PROMISE_MADE]` still enters its own memory at once; only "I did not" removes it.

## Decisions made (reversible, for veto)

| # | Call | Cost to reverse |
|---|---|---|
| 1 | A refused method is closed for the whole campaign; with all eight refused, the oldest opens again | one function |
| 2 | A failed next build leaves the old chapter open to play, rather than shutting Play | a few lines |
| 3 | Skeleton to level 20; the band starts at the actual level and keeps the planned width | one function |
| 4 | Unfinished jobs close when the player presses move on, even if the build then fails | small |
| 5 | Returning people take up to half the slots, never the new patron's, and keep their last six facts | constants |
| 6 | Whoever's job has ended gets a new motivation; others keep theirs | one line |
| 7 | A public text naming a dead person must also carry a word for death, or it is rewritten | one pattern |
| 8 | Arc timings: antagonist and situation close from chapter 2 to 4, the secret from 2 to 5 | constants |
| 9 | A situation whose job was done is handed on as "dealt with, but what lay behind it was never found" | one sentence |
| 10 | A consequence ending builds the next chapter during session end, adding about 25 s | small |
| 11 | Plainest methods are offered first, violence last | one list |
| 12 | `PROMISE_MADE` and `PROMISE_FULFILLED` look for this campaign's own person first (sibling defect found: a second Glowkindle took the promise) | one function |
| 13 | Skeletons live in their own table, because the campaign row goes to the page and the skeleton says who has a secret | small |

## Needs Zach's decision

None. **One for Muse:**

1. **How far does a refusal reach?** A method is how the giver asks: plainly ("negotiation"), for a trade, as a favor, by threat and so on. I built the brief's words: once refused, never offered again in this campaign. So a player who turns Glowkindle down once, when asked plainly, is never again simply asked by anyone, and later givers must offer a trade, send a spell, or threaten. I checked the brief, the fill report and 15 live chapters: they read well, but the plain ask is gone. It also does not record a moral line: refusing "negotiation" says nothing about what the player will not do. The choices are: keep it; limit it to that giver; or limit it to that quest, and record moral lines another way, for example by asking the player why. What is unclear is which the ruling meant. Changing the reach is one function.

## Cost and usage

Not measurable from inside this session.

## How to verify

- **Gate:** `npm test` on the PC. Expect 281 files.
- **Live check (optional, about 2 minutes, more if the model is not loaded):** `npm run test:campaign-rolling -- 1 play`. Needs Ollama; uses a throwaway database.
- **Browser (:5173):** Campaigns → New → Adventure: *A Most Potent Brew* → Create → Play Now. Decline the cellar job twice: the second answer should take about a second. Accept it, clear the cellar, return to the brewery, press "Move on from this chapter". Expect about half a minute, then chapter 2 in the chapter bar.
- **Browser, failure:** close Ollama before moving on. Expect "Chapter 2 could not be built", a message to start Ollama, and "Try to build chapter 2 again".
- **Browser, promise:** promise an NPC something. If the DM marks it, expect "Did you promise ...?" by the chapter bar.

## Verification evidence

Code commit `20d09771d0b62949e2080528164b2a8c98846892` on `phase-4-hybrid-combat` (PC repo `E:/DnD Meta Game/dnd-meta-game`). This report is the commit after it. Acceptance, by test group in `tests/campaign-rolling.test.js`: ledger 4 and 5; rolling build 2 and 6 (cases a, b, c, e) and 7 (case d, and failed builds); re-approach 9; fold-ins and canary 10; routes 11. `docs/pm/tooltips-current/` and its report are not part of this job and were left untracked.

## Appendix A: files, sizes, SHA-256 (as committed, LF)

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 35644 | `61e69509b05f4fb92afb425da54fa2d24c2168ed947c01844c4441a5ec3c8815` |
| `client/package.json` | edited | 427 | `e826d3572601028682a634e216d80ac552fd186a7ef193b4a01caa3fbbd4d526` |
| `client/src/components/ChapterPanel.jsx` | edited | 7057 | `5bc6d5f2770536137e3e8a10af3fe85da1f8e8d2bed953736c5e8d1b8604a9fe` |
| `docs/pm/campaign-rolling-build/BRIEF.md` | new | 9854 | `ef254e7c24579b53845918b1714c5efe3bc80c1c35bb902fb20772a81f15a7b0` |
| `package.json` | edited | 1540 | `beefb7b0fd3354ec1e5f184fc733cae6cab82166ebcc44dadd9e63a1441f8cab` |
| `server/migrations/123_campaign_rolling.js` | new | 5290 | `26214982133ebd848609317bd0ccca7197d7b840d45abef2140ab7a6871093ef` |
| `server/routes/campaign.js` | edited | 12274 | `4266d4c0d1e908388a40f75742805fec033b6a06c4c7072ebf6f19abaa328198` |
| `server/services/campaignBuildService.js` | edited | 28596 | `3ea3cbed6afdb4a8d91cecc65ec53d5132fc296ff7cbec1cf001abc7013fee05` |
| `server/services/campaignBuilder/fillPlan.js` | edited | 28054 | `1c1dfaec79b2eaf8cd5665dacb6c40b116db717910c71b9f300d42bf51545acb` |
| `server/services/campaignBuilder/senseChecks.js` | edited | 20473 | `5f8053155bd2b4509459b434097fdd58b35207be8449576cd47b5ddaf29d9747` |
| `server/services/campaignBuilder/skeleton.js` | edited | 23343 | `797c7981bf08e932ff7866a5f8f6606c13c89e0c68556627ae254b7360496964` |
| `server/services/campaignBuilder/spine.js` | new | 11385 | `cc1be9b880b8a43c00f29bfb23688a90062b260b6366201d1317e871d6224757` |
| `server/services/campaignBuilder/templates.js` | edited | 8199 | `09510dab601905a9b36de6c4ead4b4499e4290bce3ddb3fa9dd1b32429713c53` |
| `server/services/campaignBuilder/validators.js` | edited | 31944 | `b7041cf2f2de70109bc0d85fe5fb4c48b0f73572ac1d428cbfd15b330c67fd23` |
| `server/services/campaignChapterService.js` | edited | 37929 | `27092caad2eda773acce53efbfa7d10676dce812e49539fc7da3ca3b9f87652a` |
| `server/services/campaignFillService.js` | edited | 16763 | `f836628432858bace3930f6360aa0e5337656108948d1f72838ad007c441a801` |
| `server/services/campaignLedgerService.js` | new | 24321 | `69bd148f2a266dedbbc234f120c6830d93f3f0fa1a237c537839d03bca97a10a` |
| `server/services/campaignRollingService.js` | new | 17252 | `6cdef3190a9a57bd7edaf78d23c7341da49ceba1c4b839c24bbd8d820c8f89e7` |
| `server/services/campaignThreadService.js` | new | 10065 | `1131b929a39e9c81da51fd0f41b04956bcb33be73f7b672a33087b29331f10dd` |
| `server/services/consequenceService.js` | edited | 40312 | `c243dfdd55e032ea2cd45e2fed8c52f6f870c33cf4dd5468cd1272d346bde520` |
| `tests/campaign-builder-skeleton.test.js` | edited | 23971 | `bf3ebdbf80f1eeea1c46a75de136274992876c1f3b065b72690afe910d1c3807` |
| `tests/campaign-builder-validators.test.js` | edited | 28571 | `3de1fc60fb6711148ec07069d928851b627e7d6753537e676a39f7c0b7ca6e44` |
| `tests/campaign-fill.test.js` | edited | 46549 | `34f8f37c51a5684147b41b623132f758aaecc818af7e7dae32d318d8e3be07cc` |
| `tests/campaign-play-slice.test.js` | edited | 43930 | `20fe99cd0381c7203ddf5ef06dfe0f45dac29771bafb5eb754e571f8e9371b6a` |
| `tests/campaign-rolling.test.js` | new | 56560 | `3fe3dec660e34cb06bc5225469e6716161f33f0b98cbdb4b82d2c2474ca9ce34` |
| `tests/helpers/plannerStub.js` | new | 1671 | `f2b830924053ccbfed0c264765468d14b99c108bb04ebf376e8394053dceb8a0` |
| `tests/live/campaign-fill-live.mjs` | edited | 10939 | `408cf42b1e6d9dd4fca1999374fa1a98938238da9d524970064c7d8c9655a854` |
| `tests/live/campaign-rolling-live.mjs` | new | 12281 | `358a7c9d8a8f7ec73c23c85b70239bbe2c4bbc4a2e5c4a6210e0b5a99428e437` |

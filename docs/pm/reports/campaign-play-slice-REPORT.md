# Report — campaign-play-slice: the brewery chapter as rows, and more ways to lose a fight

Builder: Claude Code (Opus 5.5), 2026-11-29. Brief: `docs/pm/campaign-play-slice/BRIEF.md`. Version 1.0.233.
Stopped at Zach's word for the night, before a green full run. Work resumes on another computer; "Resume here" below is written for a session with no memory of this one.

## Understanding

**The project.** A solo D&D 2024 "forever game": one player character, with the DM, NPCs, companions and enemies played by one local model.

**This job.** Make a campaign chapter real rows instead of text: start the brewery, accept or decline jobs with an explicit act, watch a situation clock move, reach an ending the engine recognizes. And let fights be lost in more ways than dying, each one an engine decision. Templates fill the chapter; no model writes campaign content.

**Where the brief and the build or book differ**
- **Knockout.** The 2024 book leaves the target at 1 HP and only on a melee hit. The brief says stable at 0 HP. Built as the brief says, for any weapon attack. Enemy spells never knock out.
- **Party escape** was "already wired, do not rebuild", but a DM's free `COMBAT_ESCAPE` would bypass "run and fail". See decision 8.
- **Five areas** became six places: the brewery itself is one, because Glowkindle must stand somewhere and the party must return somewhere.
- **Pull:** "Already up to date" at `d20db8f`.

## Verdict

**BUILT + RED.** All parts are built and their own suites pass, but the full suite is not green: 276 of 279 files on the only full run. One red was cleared afterwards. **Two are unexplained in the full run and must be treated as real.** No full run has been done on the final code, and the live probe was not run.

## Test results

| Run | Result |
|---|---|
| Full `npm test` (before the last small edits) | **276/279 files**, 22,463 passed, 1 failed assertion, 3 red files |
| `campaign-play-slice.test.js` (new) | 155/155, in the full run and alone |
| `defeat-outcomes.test.js` (new) | 180/180, in the full run, and alone on the final code |
| `campaign-builder-*` (3 files) | 529 + 524 + 407, green |
| `combat-resolution`, `rest-consolidation-client`, `companion-activities`, `session-end` alone, after the full run | green |

**The three red files**
1. `rest-consolidation-client` (41/42): a source-text check on `sendAction`'s signature, which this job changed. Test updated; 42/42 alone.
2. **`session-end`: crashed in the full run with `SQLITE_CONSTRAINT: FOREIGN KEY constraint failed`. Passes alone.** Likely cause, not proved: rows left behind by an earlier test file, probably one of the two new ones, or a new table's foreign key met during cleanup. Open.
3. **`companion-activities`: exited 1 in the full run with no failed assertion in the captured output. Passes alone.** Cause not investigated. Possibly the same.

The runner also reported native Windows crashes: three files retried once and passed (`creator-test-notes-11-warlock-pact`, `human-versatile`, `mvp-species-scope`), and three `pass*` (`dungeon-generation`, `item-3c-bonus-action`, `migration-schema-contract`).

Edits made after the full run: `defeatOutcomeService.js` (a declared escape is refused while a run or hide roll is waiting; the save's line names its cost) and the one test line above. `defeat-outcomes` and `combat-resolution` were re-run on them. The client was built before them (`vite build`, no errors) and was not changed after.

## Files changed

Every file with size and SHA-256 is in **Appendix A**. Migration: `121_campaign_play_slice.js` (additive; no backfill). The spike's `attach()` no longer makes valid quests, since quests now need `resolution`; the spike is throwaway and was not touched.

## What was built (in play)

**Part 1**
- **New Campaign** offers *A Most Potent Brew* beside the AI-written plan. Building it is all or nothing: building / ready / failed, and only ready opens Play. The same gate covers a generated plan that fails. The setup screen no longer says "loaded" when nothing is.
- **The chapter**: six places, Glowkindle, rolled people who wait at the brewery, the cellar job, rolled side quests.
- **Play** reads only the current chapter, refreshed every turn.
- **Quests**: Accept and Decline are buttons. A declined approach stays on record and a fresh one opens, twice at most; the third refusal adds none. Saying "I refuse" in prose changes nothing.
- **Places**: the DM marks arrival with `[PLACE_ENTERED]`. A place's dangers set the fight, whatever count the DM writes.
- **Pay**: returning after the cellar is clear pays 25 gp per party member. No XP.
- **Clock**: 4 to 6 steps. One per long rest, per other day that passes, and per finished journey. Each shows a consequence once; the last ends the chapter.
- **Advance**: condition met, then available, then advanced by the player, once. A consequence ending also advances at session end. Refusal never does.
- **Secrets** live in one table that no prompt or page reads. A canary test covers model calls, the stored session and ten routes.

**Part 2: status of every outcome**

| # | Outcome | Status |
|---|---|---|
| 1 | Run and fail | Engine. Player's d20 (better of Athletics / Acrobatics) must beat the best pursuer's d20 + Dex. **Failure: attacks against the party have advantage until the start of the player's next turn**, and the turn is used |
| 2 | Run and hide, ambush | Engine. Player's Stealth against their Perception. A won ambush starts a fight with advantage on the first attack |
| 3 | Call for help | Engine. Once per fight; d20, 10+ if at this place, 15+ elsewhere in the chapter or a faction head |
| 4 | Knockout | Engine, sentient only, reason recorded |
| 5 | Taken prisoner | Engine. Escape: one try a day against the captors' passive Perception. Ransom: all coin, or the patron pays and is owed |
| 6 | Surrender | Engine, button only, recorded apart from capture |
| 7 | Enemy regroups | Engine. d20 15+ when the clock ticks or a new fight starts; joins the running fight or starts one |
| 8 | Stalemate | Engine. Three full rounds with nobody hurt |
| 9 | Driven off / spared (and robbed) | Engine, own endings |
| 10 | 5% save | Engine, at the third failure only (rolled or from a blow at 0 HP) |
| 11 | Win the fight, lose the objective | Engine: item, person, alarm |
| | Environment ends the fight; chase or duel; companion hostage; ritual runs out | Narration only (known edges) |

## Asked for by the brief

- **Old-blob and row-built together.** `campaigns.build_kind` decides. `rows` reads only rows and never the plan text. `NULL` (older) and `plan` read the plan as before and never get the chapter block. An older campaign with no plan still opens.
- **1350 sites.** No row-built play path reaches any. Remaining: `campaignPlanService.js` (comment, system prompt, two in the planning prompt), `campaignImportService.js` (imported character default), `CampaignPlanPage.jsx` (heading), plus the era list in `forgottenRealms.js`, which is data. With no year given, a build takes the world clock's year.
- **Cellar.** Two waves of four rats (100 XP each, the level-1 cap); on the fifth death the rest flee. The cap was not raised. The spider, at 200 XP, is at the level-2 cap and twice the level-1 one.
- **Spider.** Giant Inferno Spider is run as Giant Spider (CR 1, AC 14, 26 HP), shown under its own name. No fire was invented.
- **Savior plausibility**, in order: an active companion above 0 HP; a living chapter ally, mentor, guide or companion candidate at the party's place; the chapter patron, if present or with an accepted job; a warlock's chosen patron (bargain only). None means no roll.

## Not done / still open

- Full green run on the final code, and the two unexplained reds above.
- **Live probe with the real model: not run.** Ollama was reachable on this PC. Nothing says gemma4:12b writes `[PLACE_ENTERED]` reliably; if it does not, the chapter stalls. This is the first thing to check after green.
- No browser check on :5173. The server had not been opened in a browser by the builder.
- Older fight suites that use `COMBAT_START` now meet a random want. They passed here, but `combat-loop-fix` and `healers-kit-stabilize` were not repeated to look for flakiness.
- Wave 2, and a fight at a place, start only when the DM writes `COMBAT_START`; the place just cannot be cleared without it.
- After a page reload, the captive and ambush buttons reappear only after the next turn.
- NPC lookups by name are still global, so a second brewery campaign has a second Glowkindle in them.
- The storeroom rat's ten rounds run only inside a fight.
- Encounter budgets still use job 1's unconfirmed numbers.

## Decisions made (reversible, for veto)

| # | Call | Cost to reverse |
|---|---|---|
| 1 | Cellar as two waves | outline data |
| 2 | Spider as Giant Spider; storeroom rat is Rat, becoming Giant Rat | outline data |
| 3 | Sixth place; the main job is refusable | outline data |
| 4 | Player advances; session end advances only a consequence ending | a few lines |
| 5 | A refused quest may still be accepted while its chapter runs; unfinished jobs fail on advance | a few lines |
| 6 | Want odds: sentient kill 30 / loot 20 / capture 15 / drive off 15 / talk 10 / flee 10; beast 60 / 25 / 15. Sentient is Intelligence 6+ | constants |
| 7 | Help 10/15, regroup 15, stalemate 3 rounds, escape skills, ransom all coin, clock 4 to 6 | constants |
| 8 | In a row-built campaign the DM's `COMBAT_ESCAPE` becomes the player's roll; older campaigns keep it, except right after a failed run | one function |
| 9 | Defeat outcomes run in every campaign; place limits only where a place is known | moderate |
| 10 | A helper with no stat block fights as the book Commoner | one line |
| 11 | A saved character is stable at 0 HP and out of the fight; costs come by savior kind; a scar goes on the sheet, others become promises to that person | small |

## Needs Zach's decision

None blocking. The 5% and the two-approach cap are already Muse's vetoable calls.

## Cost and usage

Not measurable from inside this session.

## Resume here (another computer)

1. `git pull origin phase-4-hybrid-combat`, `npm install` in the root and in `client/`.
2. Run the full suite once, alone (runs share `.test-tmp`). Always `npm test`; running a test file with `node` directly hits the live database.
3. Chase `session-end` (foreign key) and `companion-activities`. Start with what `campaign-play-slice` and `defeat-outcomes` leave in the database: their cleanup deletes the fixtures but not every row made on the way (NPCs, locations, quests, `fight_records`, `combat_*`, `lasting_costs`, journeys).
4. Live probe, then the browser check, then this report's verdict.
5. Left on the first PC only, not part of this job: `docs/pm/tooltips-current/` and its report (untracked), `local.db`, `.env`.
6. The handoff still says the PC copy is the only working copy. Working elsewhere changes that; Muse may want to update it.

## How to verify

Gate: `npm test`, not before item 3 is closed. In the browser (:5173): Campaigns → New → Adventure: *A Most Potent Brew* → Play. Expect the chapter bar with Quests, Accept and Decline, and in a fight the Run / Hide / Call for help / Surrender buttons.

## Appendix A: files, sizes, SHA-256 (as committed, LF)

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 33005 | `d27b56b36407ee15d6a5f3bf10e7b6f0188b27505554aff0428e3d79360e0c1e` |
| `client/package.json` | edited | 427 | `96baf7601e51e56588851005f3a88cacf007198ec68b426c6a2914a1c7c6f079` |
| `client/src/App.jsx` | edited | 30939 | `44191691b74f5c95ef70ffba92c0e5df03cfe7a95178b8d3a28842aa85f03409` |
| `client/src/components/CampaignPlanPage.jsx` | edited | 40782 | `57c5b99c2c78e276550a890437d04a309a05f60b462e75eb004b0e3a9fe9fca0` |
| `client/src/components/CampaignsPage.jsx` | edited | 37235 | `8c7c1128a09c2fbed92781c6a1dedc65fb923c6e39800638659a9e5cc6f325a2` |
| `client/src/components/ChapterPanel.jsx` | new | 5527 | `916c2aef98ad0c804268eedeaeaa53eca528c51b160a565721f8e1a5e0d8c056` |
| `client/src/components/DMSession.jsx` | edited | 131586 | `af0608390bcc529cbd4074d344d5826a2451b96b1f483913747c39496febb211` |
| `client/src/components/SessionSetup.jsx` | edited | 18805 | `ea012823a815d45ec25cc657a958699c0cad5d939cab678789f6a6e65fe541e2` |
| `docs/pm/campaign-play-slice/BRIEF.md` | new | 12970 | `bd13189d67823a050be82f57e56554aef083ae1c5273d3686281e0275ea8fdbf` |
| `package.json` | edited | 1398 | `cc068e55ad4b585b5d1082e77f7adc34c4adcbb736f92104be3bd6ea313dad82` |
| `server/data/campaignOutlines/brewery.js` | new | 5246 | `7183c28c3d75d3321b38bc3290a50d8ad692a7d1c0d0a7066272c4b7d7081a03` |
| `server/migrations/121_campaign_play_slice.js` | new | 8312 | `8c8d65e0f3f432d4b4050ac0bae50d5562df592737e3ebb46c11e7c3eb982c7d` |
| `server/routes/campaign.js` | edited | 11467 | `1f16a9ef681692e75ded64f57d037da3782d85dc46fca8ef3b997c39acc4a1b3` |
| `server/routes/dmSession.js` | edited | 258170 | `953f7f552fd7f7b2a2960595e7ed2d3bae04a1c3c1346054582bfb3d3c6cf2dc` |
| `server/services/actionStateService.js` | edited | 8422 | `b9369ad09c8f43b03defa9e24e6777d6243e7d27e9674931d7206fc2cb6c74b5` |
| `server/services/allyCombatService.js` | edited | 7776 | `d4e562bd0b5b03053d1db05597c15afd7caa121247c92b4c528235d0993b27a5` |
| `server/services/campaignBuildService.js` | new | 17353 | `906fe99be1c71b81e3b726183538342bdf5a32135970f7b703de7204f829b7b9` |
| `server/services/campaignBuilder/catalogs.js` | edited | 9276 | `044940ee19853be2bfde13cd934d8de63faabe3db39e119f1678b7eea20d6477` |
| `server/services/campaignBuilder/skeleton.js` | edited | 21570 | `7dd896d592730a7d1236e6d325562ca393409519b84a42f27aa1546401dda353` |
| `server/services/campaignBuilder/slotFormats.js` | edited | 5536 | `bee102fb72db59f693b4b7e084218afd91be59564a850b5302f183c3ef401f93` |
| `server/services/campaignBuilder/templates.js` | edited | 7452 | `ff289c49a5c940e01282a4a020ed804b36c7cfa8af6abbfec4725a71d1e8ceec` |
| `server/services/campaignBuilder/validators.js` | edited | 31103 | `2ae9c363af348f77bcf1143f27b1da13f0a7c43e12dcaad7d47905d5f44d9431` |
| `server/services/campaignChapterService.js` | new | 30284 | `b37dcf3bce0a7a43cf6739ad1930556d0b2cc5a00589b4f380bfa6c696cd9468` |
| `server/services/campaignImportService.js` | edited | 22264 | `aabfee820998adf4e3b76dd204061aed741d52629345b5498a00f79d6fda2e26` |
| `server/services/campaignPlanService.js` | edited | 31937 | `f3b9b38cc509dc7b1cc022331c6087f6f3ed935e481122450f9f11e12e1a6983` |
| `server/services/campaignService.js` | edited | 6636 | `4df46fb2ba14a4ed6495f84d94d94515b47631408d9bf295d6c4a3646d8800a0` |
| `server/services/characterHpService.js` | edited | 22853 | `9828b60c719e5c66718b908b6ae28b17b8b6b77a803540bec379b5fee769c619` |
| `server/services/combatLoopService.js` | edited | 27699 | `4e871821861e8980c64dc73957438c2208e900d44c19e16c12235f30b2795017` |
| `server/services/combatMarkerService.js` | edited | 105655 | `eec7073cb7eba143c985604060f64ac4a9ebe4b4717c5475db70bc1266b24964` |
| `server/services/combatResolutionService.js` | edited | 10212 | `c4a38f8d76dc7efc0e547cc89e45843d86233292c9aec1315fc1dac28f617342` |
| `server/services/defeatOutcomeService.js` | new | 49131 | `fc0ea279fbfc6b3a7ebe7c64f7cfb8194887f5ec768a4cd7c496fc0c476252de` |
| `server/services/dmPromptBuilder.js` | edited | 199576 | `ca6e37d47aa02be4af18180af7a0bc01f7d04b64a7dcff9b722ddcb146ce666e` |
| `server/services/enemyCombatService.js` | edited | 24262 | `c4766bb7903f2ce86f8ea8ced0137ea733c06b904b68990ffacb4656ebe0c61f` |
| `server/services/entityService.js` | edited | 42984 | `867d7b03e26b25ec20cdbb3ba8367051a0f50426a9ebca61dfb520131c1b86b2` |
| `server/services/lastChanceService.js` | new | 7313 | `51eaaeaf56e44e4584ab22a58dbcb593db228efa37ac2d7b9a37ed6a9fd3d785` |
| `server/services/markerSchemas.js` | edited | 66331 | `360c6462cb198c0de53665b9d4e79f796cd9022c4072fa14a63e2cbdc4eae541` |
| `server/services/npcComplexityService.js` | edited | 15082 | `009daed81b3ff91cbfada7de78f4937902f95b6b81400bd5f1b0204170d2fd88` |
| `server/services/questService.js` | edited | 19729 | `b3ff34ff3ec81e998d1aad20920e8295bf102fa5b53711c8790d9379bf8147e2` |
| `server/services/restTimeService.js` | edited | 58585 | `0b4b5446f2d5a20a6ae4c6af8743b806f9b51075db21c8dfc0ad86b3af353070` |
| `server/services/scheduleService.js` | edited | 12676 | `7a8ed6b83b3f3af5f40a3076840c61e7f2d4e4562ad2ce56a5e5dab61aeca1f2` |
| `server/services/travelService.js` | edited | 16276 | `1a73af47e7073100ba24b6e6752f38257ecd5a9a57c926de8cd6561e05f16987` |
| `server/utils/campaignGate.js` | edited | 3372 | `0cbb86f1444b39486cbf97c24b6776164a1eeb7253d4cfe7dd5466f7139ea3d2` |
| `tests/campaign-builder-validators.test.js` | edited | 27629 | `8c0737735c856a512314ba10a5cbc86a56d287123c142d8d358b7998cfaa2e86` |
| `tests/campaign-play-slice.test.js` | new | 42865 | `9072249ea857fd6cfe4f8787a6bdd580b70d8ee8dd3d80b453d9cd76670249f3` |
| `tests/defeat-outcomes.test.js` | new | 46990 | `484712022313b702c58420da707c6917fd356688bf5828bf04749d2c36476125` |
| `tests/marker-strip.test.js` | edited | 10927 | `adb8c93727db23e6b885c79cce43de55b4b5567672eb8b3eb8d10f9288170f82` |
| `tests/rest-consolidation-client.test.js` | edited | 13630 | `6bb4d4ad61781683b258d51aa927e97e5bd45165362ab60bed0a2a93c302cfd9` |

## Commit

Code: `176584f1c3dbe089bc2f369af3cbf64f6813470b` on `phase-4-hybrid-combat` (PC repo `E:\DnD Meta Game\dnd-meta-game`). This report is the commit after it.

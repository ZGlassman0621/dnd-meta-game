# claude-md-slim: report

Job 2 of 2, following `claude-md-audit`. Built 2026-12-28 on `phase-4-hybrid-combat`, starting from commit `b979a44`.

## Understanding

`CLAUDE.md` is the instruction file the builder reads. It had grown to 102,492 bytes, most of it describing how systems work. This job cut it to rules and traps, moved the detail to `docs/pm/architecture/`, fixed the ten stale statements the audit found, and corrected everything that pointed at the old text. No change to how the game behaves.

## Verdict

**Done.** `CLAUDE.md` is now **8,858 bytes**, down from 102,492 (91% smaller), SHA-256 `f14119d2fe2f6fc904b6512f2d41bde13b7f94ae3d59c4f978a0f2613565bbc5`.

- All ten stale items are fixed, and every line of the old file is accounted for.
- Code files changed in comments only. No version bump; the app is still 1.0.320.
- The targeted test suites pass. **The full suite was not run. It is Zach's gate.**
- `local.db` and `.env` are unchanged.

## What was built

**1. Six system docs** in `docs/pm/architecture/`: `turn-and-session.md`, `combat.md`, `campaigns.md`, `characters.md`, `loop-and-rewards.md`, `client.md`.

**2. A short `CLAUDE.md`** with the growth rule, the gate rule, the three safety hooks, the traps that fail silently, and a table of which doc to read before touching which system.

**3. `HANDOFF.md`** now carries the real-database rule in full, says in all five places that the builder runs targeted suites and Zach runs the gate, and points at the system docs.

**4. Pointers and stale claims** fixed in code comments, `README.md`, and five other documents.

### The ten stale items

| | Fixed in | Now says | Checked against |
|---|---|---|---|
| S1 | `turn-and-session.md`, `CLAUDE.md` | Quoted below | `featureFlags.js:87-96`, `companionActivityService.js`, `deferredResolutionSweep.js` |
| S2 | `turn-and-session.md` | 167 marker handlers in 60 services; 183 schemas | Counted in `server/services` and `markerSchemas.js` |
| S3 | `CLAUDE.md` rule 3 | The three hooks; the temporary database is set in the same command | `.claude/settings.json`, `.claude/hooks/` |
| S4 | `turn-and-session.md` | Last full run on record 360 of 360 files, a builder's run for v1.0.317; 361 test files today | `arcana-items-creatures-REPORT.md:13`; counted |
| S5 | `turn-and-session.md` | Prompt warnings at half and three quarters of the window (32,768 and 49,152) | `aiCallLogger.js:45-48` |
| S6 | `turn-and-session.md` | Five more live checks listed, and which always cost money | `package.json`, `tests/live/` |
| S7 | `characters.md` | `feats.json` holds 120 feats, the 29 Arcana ones included | Counted |
| S8 | `campaigns.md` | The server still builds the `vision` outline; no screen offers it | `CampaignsPage.jsx:22,60` |
| S9 | `turn-and-session.md` | The four missing `HOMEBREW_*` switches added | `featureFlags.js` |
| S10 | `turn-and-session.md` | `validateDmMarkers` runs at least twice a turn, and where | `dmSession.js`, `markerPipeline.js`, `voiceTurnService.js` |

**S1, the corrected wording in `turn-and-session.md`:**

> **`DEFERRED_RESOLUTION_ACTIONS` must stay off while `LIVING_WORLD_TICK` is off.** Those actions (a companion sent away, a merchant commission, a fortress threat) queue a resolution that only the tick delivers, so with the tick off a companion sent away never returns. The two flags are a pair and move together. The tick is off, so this one is off. Session end runs a sweep (`deferredResolutionSweep.js`) for rows left from when the tick was on; it is not a reason to turn the flag on.

**And in `CLAUDE.md`:**

> **`DEFERRED_RESOLUTION_ACTIONS` must stay off while `LIVING_WORLD_TICK` is off.** Only the tick brings a companion back, so one sent away would never return.

### Where every byte of the old file went

| Old section | Bytes | Where it went |
|---|---|---|
| Header and status | 1,634 | Compressed, `CLAUDE.md` |
| Stack | 933 | Compressed, `CLAUDE.md` |
| Commands | 372 | Compressed, `CLAUDE.md` |
| Commands: the live checks | 352 | Moved, `turn-and-session.md` |
| Rules: heading, 1, 2, 4, 5, 6 | 2,348 | Compressed, `CLAUDE.md` |
| Rule 3: the rules | 1,125 | Compressed, `CLAUDE.md` |
| Rule 3: how the suite and helpers work | 2,021 | Moved, `turn-and-session.md` |
| Feature flags | 2,959 | Moved, `turn-and-session.md` |
| Turn loop, markers, prompt, session end, deleting, context, database, known debt | 17,393 | Moved, `turn-and-session.md` |
| Which model runs | 3,631 | Merged, `LLM_SETUP.md` |
| Hit points, dice, light, defeat, fights | 15,031 | Moved, `combat.md` |
| Campaigns built from rows | 24,140 | Moved, `campaigns.md` |
| Session 0 and the loop, experience, loot | 7,465 | Moved, `loop-and-rewards.md` |
| Gods, feats, creator, species, Arcana | 20,175 | Moved, `characters.md` |
| Screens and styling | 1,964 | Moved, `client.md` |
| "Architecture" heading, "Key files" heading and file-name lists | 949 | **Deleted** |
| **Total** | **102,492** | Moved 91,500; merged 3,631; compressed 6,412; deleted 949 |

Flags, known debt and the test-helper notes were moved whole. The audit had planned to compress them, so less was lost than planned.

**"Which model runs" was merged, not moved word for word.** `LLM_SETUP.md` already said most of it. Only the parts it lacked were added, under "What a builder must keep true".

### Changes to moved text

Everything else in the six docs is word for word. The only differences:

- The stale fixes above (S1, S2, S4 to S10).
- Three pointers that said "below" or named a section now in another file: Fights, Loot, and the organizations.
- Headings went up one level. `characters.md` gained five headings and `turn-and-session.md` gained "Testing", because that text had none of its own.
- Each doc has a title, a one-line introduction and a line saying where it came from. "Testing" has a one-sentence introduction.
- `characters.md`: two sentences under "The older Prelude", saying it is not the Prelude deleted on 2026-12-26. Side by side in different files, the two read as a contradiction.

### What was dropped

- **Deleted outright (949 bytes):** the lists of file names under "Key files", and two headings. A search finds the files.
- **Lost in compression**, all explanation or history, no rule:
  - the two stories behind rules 1 and 2 (the comment about 26 handlers; the two marker pipelines);
  - "progression on, simulation off" as a phrase (the flags list says which systems are off);
  - the note that the 2026-11-13 local-only model ruling was superseded;
  - the note that `CharacterCreationWizard.jsx` is gone;
  - the date `CHANGELOG.md` was retired (the rule not to revive it stays);
  - the example of overriding a flag in a test (it is in the header of `featureFlags.js`);
  - how Muse, briefs and reports work (it is in `HANDOFF.md`).

### Where each load-bearing instruction lives now

"Slim" is `CLAUDE.md`. Every one is in the slim file; the doc has the full version.

| Instruction | Slim section | Full version |
|---|---|---|
| Never run a test file bare | Rule 3 | `HANDOFF.md` |
| Never remove the redirect in `run-tests.js` | Rule 3 | `HANDOFF.md` |
| Migrations write only through the runner's transaction | Database | `turn-and-session.md`, `HANDOFF.md` |
| Recreate the holdings trigger if `characters` is rebuilt | Database | `turn-and-session.md` |
| Add new tables to the delete services | Database | `turn-and-session.md` |
| Backup path follows the URL scheme | Database | `turn-and-session.md` |
| No model calls in `npm test` | Rule 3 | `turn-and-session.md` |
| Key from the environment only | Models and spend | `LLM_SETUP.md` |
| No model name to the player; every call names a role | Models and spend | `LLM_SETUP.md` |
| Only one service reads a secret's text | One place only | `campaigns.md` |
| Dispatch before saving, one save, no transaction | The turn | `turn-and-session.md` |
| Import a handler's service | The turn | `turn-and-session.md` |
| Clock, tick, chronicle, rollup order | The turn | `turn-and-session.md` |
| Mount `currentPlayer.js` | Database | `turn-and-session.md` |
| HP rules outside the marker section | The DM prompt | `combat.md` |
| Always send `num_ctx` | Models and spend | `LLM_SETUP.md` |
| Flags read at call time | Rule 4 | `featureFlags.js` header |
| `DEFERRED_RESOLUTION_ACTIONS` stays off | Feature flags | `turn-and-session.md` |
| The engine never rolls for the player; no DC shown | The player's side | `combat.md` |
| One payment, one ledger, one slot count | One place only | `loop-and-rewards.md`, `characters.md` |
| `worldRule` never invites; artifacts never dealt | The DM prompt; One place only | `campaigns.md`, `characters.md` |
| No remembered dates or guessed prices | Data | `campaigns.md`, `characters.md` |
| Read `HANDOFF.md` first | Top of the file | `HANDOFF.md` |
| Verify in the code | Rule 1 | |
| Delete outright; no parked screens back | Rules 2 and 6 | `client.md` |
| Version bump with lockfiles | Rule 5 | |

### Pointers in code comments

Eight files changed:

| File | Change |
|---|---|
| `markerPipeline.js` | Points at `turn-and-session.md`; its counts corrected to 167 and 183 |
| `dmPromptBuilder.js` | Two pointers: `turn-and-session.md`, and `MYTHIC_THEME_AMPLIFICATIONS.md` for the Mythic tiers |
| `backfill-character-campaign-id.js`, `App.jsx` | Point at `turn-and-session.md` |
| `048_prelude_handoff.js` | Dropped a promise to update `CLAUDE.md` later |
| `raceDemographics.js`, `turn-e2e.test.js` | Dropped pointers to text that no longer existed anywhere; the reasons stay |
| `featureFlags.js` | Removed a stray comment saying a drop to 0 hit points costs exhaustion. The ruling is that it costs none (`lifeHouseRules.js:12`) |

**Search result.** Five mentions of `CLAUDE.md` remain in code and test comments, and all five point at text that is still there: `mvpFeatures.js:9` (rule 4), `hybrid-combat-dice.test.js:15` (rule 3), `creator-theme.css:10` and `design-tokens.css:26` (no CSS framework), `creatorPrimitives.jsx:5` (inline styles). Rule numbers 1 to 6 did not change. Old briefs, reports and `archive/` are history and were left alone.

### README facts

| Was | Now | Source |
|---|---|---|
| Embervale test campaign | *A Most Potent Brew* | `CampaignsPage.jsx:22-23` |
| Whole game on gemma4, no key or internet | Kimi K3.1 Pro main voice, gemma4:12b fallback | `localModels.js:103-120` |
| 583 spells | 610 | Counted, `spellCatalogData.js` |
| 23 classes | 23 | `multiclass-removal.test.js:36` |
| 181 subclasses | 188 | Counted; `creator-test-notes-12-subclass-descriptions.test.js:102` |
| 29 species, 11 open | 29 and 11 | Counted; `mvp-species-scope.test.js` |
| 21 themes | 31 | Counted, `themes.js` |
| 210 ancestry feats, 14 lists | 210 and 14 | Counted; `mvp-species-scope.test.js:165-166` |

No count had to be removed. All were verified.

### Deeper pass: more of the same kind

- `LLM_SETUP.md`: the Kimi timeout is a limit on silence; the old "XP scoring" job now reads items and gold only; per-role overrides include the planner and extractor; the 12,900-token figure is dated.
- `.env.example`: two comment lines said the game needs no key or internet.
- `THEME_DESIGNS.md`: said there are 21 themes. It covers 21 of the 31.
- `COMPANIONS.md`, `FORTRESS_DESIGN.md`: four dead pointers to `CLAUDE.md`.
- Every file and code name in `CLAUDE.md`, `LLM_SETUP.md`, `README.md`, `HANDOFF.md` and the six docs was checked against the repo. The only ones not found are correct as written: three files in Muse's workspace, one login page the text says was deleted, and one example value.
- No other live document still says the builder runs the full suite.

## Test results

**Targeted suites: 38 test files, all green, 0 assertions failed.** The full suite was not run; it is Zach's gate.

| `npm test …` | Files | Assertions passed |
|---|---|---|
| `turn-` (includes `turn-e2e`, edited) | 6 of 6 | 267 |
| `marker` | 12 of 12 | 434 |
| `prelude` (two files also in `marker`) | 10 of 10 | 117 |
| `prompt-cleanup` | 1 of 1 | 38 |
| `dming-guidance` | 1 of 1 | 46 |
| `hybrid-combat-dice` | 1 of 1 | 58 |
| `feature-flags` | 1 of 1 | 27 |
| `height` | 2 of 2 | 200 |
| `story-starters` | 1 of 1 | 144 |
| `dead-screens` | 1 of 1 | 84 |
| `tertiary-play` | 1 of 1 | 64 |
| `campaign-gate` | 1 of 1 | 52 |
| `safety-hooks` | 1 of 1 | 123 |
| `creator-server-persistence` | 1 of 1 | 12 |

Two files (`fortress-threat-marker`, `feature-flags`) crashed on exit after all their assertions passed. This is the known Windows fault, and the runner counts them green.

The client builds. `npm run lint` reports 89 errors and 309 warnings across `server/`. None come from this job: the five server files it touched give the same lint result before and after.

## Verification evidence

- **Code changed in comments only.** Each of the eight code files was stripped of comments and spacing, before and after. All eight pairs are identical.
- **Moved text is word for word.** A script required every moved line to be present exactly before the listed edits were applied. A second check compared the finished docs with the old file and found no differences beyond those listed above.
- **Nothing else changed.** Of the 1,861 tracked files hashed at the start, only the 16 listed below differ.
- **`local.db`** `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`, the same before and after.
- **`.env`** `852043b1415db971ff993618813f6c457bee025540817edc83686684428cc8e7`, the same before and after.

**How to verify:** run `npm test` on the PC. To see the old file, run `git show b979a44:CLAUDE.md`.

## Cost and usage

No live model calls and no API spend.

## Not done

- The full test suite, which is Zach's gate.
- **Live checks can spend money unnoticed.** Scripts such as `npm run test:leak` do not choose a voice, so with the Moonshot key set they use the paid one. The docs now say so. Changing it is a code change, outside this job.
- The existing lint errors.

## Decisions made

| Decision | Cost to reverse |
|---|---|
| Merged the model section into `LLM_SETUP.md` instead of making a seventh doc | Small: move one section |
| Moved flags, known debt and test helpers whole instead of compressing them | Small: trim the doc |
| Dropped the known-debt section from `CLAUDE.md`; the table points to it | Small: add it back |
| Extended the sweep to `.env.example` (comments), `THEME_DESIGNS.md`, `COMPANIONS.md` and `FORTRESS_DESIGN.md` | None: one or two lines each |

## Needs Zach's decision

Nothing. One thing to do: `HANDOFF.md` changed, so the copy in Muse's workspace (`claude-code-handoff.md`) needs replacing with the new one.

## Files changed

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `.env.example` | changed | 2617 | `e036c28f23906d803f1b5e946447d16648b200e770fb5a0e0210c907d64987d8` |
| `CLAUDE.md` | changed | 8858 | `f14119d2fe2f6fc904b6512f2d41bde13b7f94ae3d59c4f978a0f2613565bbc5` |
| `COMPANIONS.md` | changed | 19034 | `a2f8eab302c0d63e3c2e01fa6a894f44c53753ccada8b711aac9514874848031` |
| `FORTRESS_DESIGN.md` | changed | 66571 | `8b9415987e84b4a44f5f5dac2b07fdd41d4dea716560945a55c4415b7919de7f` |
| `LLM_SETUP.md` | changed | 11459 | `9103b1b6b536cf7951a5495c8d85eabb6e82d31158a28f8c4d525e3120b8906b` |
| `README.md` | changed | 4491 | `4dcc3297c67bfe9e87115684f5ea7a350e0454549f91ceb7e9815737c25b1102` |
| `THEME_DESIGNS.md` | changed | 141199 | `72b1484751828f70e5c717723934ee525949fafa5a37329e681252d132986c98` |
| `client/src/App.jsx` | changed | 19722 | `a1996d795894d6ea7fb38df01c682898dda988dd75aa6768c8b81876bb6ff6a0` |
| `client/src/data/raceDemographics.js` | changed | 6582 | `bbbdb71d003de7d9a308aeed7428c58e2a475b361889a3a70d26ef13f2a4c3da` |
| `docs/pm/HANDOFF.md` | changed | 14106 | `8a1b5fcd7aee5f9540e2762a6a87077a7c569773fae80fc1f4c5a19a5455cc81` |
| `server/config/featureFlags.js` | changed | 8503 | `49f363656b7c9ab5ef362c060257d546a41bfc14515d378fe12f7fd422da175c` |
| `server/migrations/048_prelude_handoff.js` | changed | 4235 | `23926b1650aba0542c39ec73797f2552ddb9c42cdd2b46709ab74eebad68471d` |
| `server/scripts/backfill-character-campaign-id.js` | changed | 8728 | `5fe70d73d19e017117c48a1b4c8f00fce964439221970514a696066ceed071de` |
| `server/services/dmPromptBuilder.js` | changed | 229957 | `f4b628e6cb0c605b2e21664d20ab1b8b91b0930ddbd900ed3f245a10204b61b5` |
| `server/services/markerPipeline.js` | changed | 8947 | `e9cb0a04824b644c7c5c701b5b6ebda8f58061ee39f41d52b1fce99d7e2a0bb5` |
| `tests/turn-e2e.test.js` | changed | 16905 | `fca47b802ffc028062a967131940f75b5c00f57ba61e6acdc4995c6e9bc65988` |
| `docs/pm/architecture/campaigns.md` | new | 24596 | `b48d9a11194bf2a53c056b56a5fedbe2204ff67a0394626271d2ec9fca3182b9` |
| `docs/pm/architecture/characters.md` | new | 20830 | `0e9248a4a414f843dcb17ed110cae8cbdc6abfc5db45010680ca38d5b7fb4d04` |
| `docs/pm/architecture/client.md` | new | 2191 | `af7c822f696198dd6f03ee3a0b2f0b4195b7a2fc7b90dfeb6a869d84cfefdb6b` |
| `docs/pm/architecture/combat.md` | new | 15337 | `dce705669e88d266f4428ac2b7314e491dc626e634422d6d1c4ce36955f468b7` |
| `docs/pm/architecture/loop-and-rewards.md` | new | 7741 | `cdc8d911f80450f3e7bea7cf4d105670b782db1d5e71253c0c447a5975fb3c66` |
| `docs/pm/architecture/turn-and-session.md` | new | 24872 | `352275c35640ccd7a105de463847b2e2680916bf5ed289ee4250a2f393c2bb4c` |
| `docs/pm/claude-md-slim/BRIEF.md` | new | 5614 | `9a502c3bb612f8a8b452d5a134d70ebbe039b86785a95a41c9df826c38bc3e6b` |

This report is also new. `DnD Meta Game UI.html` in the repo root is not part of this job and was not committed.

---

## Addendum: the gate run (2026-12-28)

**Zach's full run: 359 of 361 files green, 33,279 assertions passed, 2 failed.** Both failures were faults in the tests that depend on dice rolls. The game code is right in both cases, and neither came from this job, which changed only comments in code.

| Test | What went wrong | Fix |
|---|---|---|
| `item-7-damage-tables.test.js` | The hero has 40 hit points and takes two trap hits before the "full 3d10" check. On high rolls too little is left to lose 3 or more. About 1 run in 133 | The hero is healed to 40 before that check |
| `loot-dealings.test.js` | The dealer's shelf is random. A "Spell Scroll (2nd Level)" becomes a scroll of one spell once it is in the pack (here Warding Wind), and the test looked for the shelf name. It would also have failed if the dealer stocked a Cloak of Protection | The test looks for what the engine handed over, checks it is what was asked for, and knows the traded cloak by its id |

**Proof.** The trap failure came back every time with the dice forced high, and is gone after the fix. The swap was tried with all 80 uncommon items a dealer can stock, and the new check holds for every one. Both suites pass (71 and 128 assertions), the loot suite five times in a row. `local.db` and `.env` are unchanged. Only these two test files changed, so there is no version bump. **The full suite has not been run again. It is Zach's gate.**

**Noticed, not changed:** a dealer offers "Spell Scroll (2nd Level)" without naming the spell, so the player learns which one only after paying.

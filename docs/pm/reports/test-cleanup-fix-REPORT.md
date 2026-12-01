# Report — test-cleanup-fix: a crashed test run no longer fails later files

## Understanding

This project is a solo D&D 2024 game: one player's hero, with an AI Dungeon Master playing everyone else. Its automated tests share one throwaway database during a full run. This job is about the tests only, so nothing changes for the player.

When a test file hits the random Windows crash partway through, it never cleans up. In your gate run, `campaign-rolling` left test heroes with records attached. Two later files then tried to delete every test hero, the database refused, and both went red. The job: make `campaign-rolling` clean up at start, check every other shared-database test for the same weakness, and prove the fix by simulation.

**Differences from the brief and the live code, before anything else:**

1. **The weakness is wider than the two red files.** `living-world` and `npc-aging` run the same kind of delete across all test data. `campaign-import` does it for every test NPC. `living-world` and `npc-aging` only log a refused cleanup, so they would have stayed green while failing to clean.
2. **A bare `TEST_CR` scope would be wrong.** `combat-resolution` names its fixtures `TEST_CRES`. Also, in this database's pattern matching `_` stands for any character, so even `TEST_CR_%` would match them.
3. **The existing helper alone cannot cover every link.** It follows a fixed list of column names. The database has blocking links under other names (for example `triggered_by_character_id` and `source_session_id`), and links two steps away.
4. **The brief has no "Verification" or "Decisions already made" heading**, which the handoff asks for. The content needed was there (targeted suites only, in "Prove it" and in the job message), so I built.

## Verdict

**BUILT + GREEN (targeted suites only).** The full suite was not run, per the brief and the job message. Only your gate run can show the whole suite is sound.

## Files changed

Code commit `e148155`, branch `phase-4-hybrid-combat`, repo `E:\DnD Meta Game\dnd-meta-game`. This report is committed separately, after it. **No product file changed:** everything is under `tests/` or `docs/pm/`. No migrations, no runner change, no version bump.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| docs/pm/test-cleanup-fix/BRIEF.md | new | 4492 | `f603861e1573c54e0a152710717f16d4230f0efd9f9feb1baf542f1d3ebeb81c` |
| tests/campaign-import.test.js | edited | 36321 | `8adf0335130a73587e1aef7f7e77c23c75374880210bab1a1f35d4cd6655ea34` |
| tests/campaign-rolling.test.js | edited | 59361 | `6a5b469ac0d7da9d933b7630e0be9f97a8042dc7b05252a19095baf804c65dbe` |
| tests/companion-activities.test.js | edited | 14353 | `528bdfe830c73ce2c742ed26ed18c465ff6bf195946f34da44eecf48320c0ce4` |
| tests/helpers/purgeFixtures.js | edited | 7470 | `4cfa5a2739184fd49fa7ef918b603fd0c14f15da6ba506669968174c7c2d57d6` |
| tests/living-world.test.js | edited | 12724 | `9d36f31d42a98d155b72f57093ef4d7353c3d4fa58850d3efd07f85c486318e4` |
| tests/magic-item-discovery.test.js | edited | 13032 | `58e9d9cb3cbdabe0fcdea58d8fddacc619e93e8d1000991ba4e6b832067ca7c4` |
| tests/npc-aging.test.js | edited | 11244 | `0c0b1c0b90fb8378cde04c7b216caee46f9fb45453d65fa592f9a7969089f50d` |
| tests/session-end.test.js | edited | 7625 | `c29c3d09b4ff56a1a709e870ae887465e213e5424a45d31ce96828d8b5083ca7` |
| tests/test-cleanup.test.js | new | 9714 | `a8484c30065e2be9a3dbb94a75f9268cd99cb9cdd2cd8fd3edaa41ffe5dcc24c` |

The brief was attached to the job message and I found no copy of the file on disk, so I wrote it into the repo from the attached text.

## What was built (in play)

Nothing changes in play. In testing:

- **`campaign-rolling` cleans up after its own crashes.** A retry, or the next run on the same database, starts by clearing what an earlier attempt left.
- **A leftover hero can no longer fail a later file.** The five cleanups that reach other files' rows now clear whatever depends on those rows first. This holds whichever file crashed, not only `campaign-rolling`.
- **One related retry problem is fixed.** `magic-item-discovery` creates a hero with a fixed id, so a retry after a crash could not have created it again.

## Cleanup scope and order

**`campaign-rolling` at start** (`purgeLeftovers('TEST_CR')`):
- **Scope:** characters, campaigns and NPCs whose name starts with the literal text `TEST_CR_` or `TEST_CR ` (the second covers the NPC `TEST_CR Passerby`). It matches exact text, not a pattern, so `TEST_CRES` is not touched.
- **Order:** the existing `purgeFixtures` helper removes linked records first and heroes after. The named NPCs go last.
- With nothing to clear, it does nothing. It adds one check to the suite: no hero is left over.

**The five shared cleanups** (`purgeTestRows`, new, in the same helper file):
- **Scope:** the same name patterns as before. `companion-activities`, `living-world` and `npc-aging` cover `TEST_%` NPCs, heroes and campaigns. `session-end` covers `TEST_%` heroes only. `campaign-import` covers `TEST_%` NPCs only. Records that depend on those rows go with them.
- **Order:** it reads the foreign keys from the database itself, collects everything that depends on the matching rows however many steps away, then deletes until nothing more will go. A new table is covered without editing a list.
- **Limits:** a hero, NPC or campaign whose name does not match is never deleted; if it points at a doomed row, only that link is cleared. If a matching row cannot be removed, the cleanup throws.
- Both new functions **refuse to run unless the database is the runner's throwaway file** in `.test-tmp`.

**Decision on the two red files:** they clear linked records themselves (defense in depth), and I applied the same to the other three shared cleanups. Relying on producers would mean 136 hero-creating files each cleaning up correctly even when they crash, which a crash prevents. A producer's start-of-file cleanup also only runs if that file runs again, and a retry that fails or a new test file would bring the problem back.

## Simulation proof

`tests/test-cleanup.test.js` is a counted test in the suite: **21/21 green**, 50.7s. It plants what a crashed `campaign-rolling` leaves: `TEST_CR_` heroes with a really built chapter and an accepted quest, plus a companion activity, links under column names the older helper does not know, and a link two steps deep. This imitates a crash's leftovers; it does not force a real native crash.

| What it shows | Result |
|---|---|
| The old statement `DELETE FROM characters WHERE name LIKE 'TEST_%'` against those rows | refused: `SQLITE_CONSTRAINT: FOREIGN KEY constraint failed` (the gate failure) |
| `campaign-rolling`'s start cleanup | all its heroes, campaigns and named NPCs gone, with chapters and sessions; `TEST_CRES` and a non-test hero left; a second call with nothing to clear succeeds |
| The real `session-end` file, run with leftovers present | exit 0, cleared; its own totals 30 passed, 0 failed |
| The real `companion-activities` file, same | exit 0, cleared; 36 passed, 0 failed |
| The real `living-world` file, same | exit 0, cleared, no cleanup error; 38 passed, 0 failed |
| The real `npc-aging` file, same | exit 0, cleared, no cleanup error; 31 passed, 0 failed |
| The real `campaign-import` file, same | exit 0, leftover NPC cleared; 125 passed, 0 failed |
| A non-test hero attached to a test campaign | kept, only unlinked; no row left pointing at nothing |
| A database other than the throwaway one (setting changed inside the test) | both functions refuse; nothing deleted |

Before each of the five files, the test confirms that the old statement is still refused.

My first version of this test failed once, on its own check: it treated any `FOREIGN KEY` text as a cleanup failure. `living-world` logs that text from an existing test that ticks a campaign that does not exist. I narrowed the check to cleanup messages; it still requires exit 0 and the leftovers gone.

## Test results

Targeted suites only, run one at a time with `npm test <name>`. All green, no retries and no `pass*`.

| Suite | Result |
|---|---|
| campaign-rolling | 164/164 |
| companion-activities | green (36 passed, 0 failed)* |
| session-end | green (30 passed, 0 failed)*; the same filter also ran session-end-world-tick, 38/38 |
| living-world | green (38 passed, 0 failed)* |
| npc-aging | green (31 passed, 0 failed)* |
| campaign-import | 125/125 |
| magic-item-discovery | green (the runner shows no count) |
| campaign-fill | 204/204 |
| campaign-play-slice | 160/160 |
| campaign-secrets | 166/166 |
| campaign-seed-ingestion | 146/146 |
| defeat-outcomes | 183/183 |
| test-cleanup (new) | 21/21 (final run, after its last edit) |

\* The runner does not show a count for these files' output format. The counts are the ones each file printed when `test-cleanup` ran it.

The five suites from campaign-fill to defeat-outcomes were run because they import the helper file I added to. No existing assertion was changed or removed (checked in the diff). The live database `local.db` has the same SHA-256 before and after (`1fe6a9062f3d0f2d7369804979236dd5d0395eaa6226c797b42f3551b9b2c122`), last modified 2026-11-27.

## Cost and usage

I cannot measure this session's cost or the remaining allowance from inside the session.

## Not done / still open

- **Full suite not run** (brief and job message: targeted only). The fixed cleanups have not run against a whole run's accumulated rows.
- **The audit is a code reading, not a measurement.** I first tried to measure it: run each of the 152 files with its deletes blocked, then try each sweep on what was left. The permission system refused that run, and I did not look for another way to do it. The audit instead rests on:
  - a search of every delete in the tests that works by name pattern or has no condition (the only ones that can reach another file's rows);
  - a text scan of how each file creates and removes heroes;
  - reading the files with their own pattern cleanups.

  Rows marked plain "Safe" below were classified by the scan, not read one by one. Their verdict depends on the design: their own deletes cannot reach other files' rows, and the sweeps that can are fixed.
- **Only cleanup was audited.** A test whose checks count rows across the whole database could still be thrown off by another file's leftovers. I did not look for that, and it did not appear in your gate run.
- **The native crash itself is not fixed.** It is a known Windows fault in the database library. This job only stops its leftovers from failing other files.

## Decisions made (reversible, for veto)

1. **Protection sits in the cleanups that reach other files' rows**, rather than a start-of-file cleanup added to every producer. `campaign-rolling` has both, as the brief asked. Reversal: add start cleanups file by file; the shared cleanup can stay.
2. **All five shared cleanups changed, including three that did not go red.** Their hand-written table lists were replaced by the helper. The two deletes on tables with no foreign keys were kept. Reversal: restore those files from `4ae93bf`.
3. **A new function that follows the database's links**, beside the existing `purgeFixtures`, which is unchanged. `campaign-rolling` uses the existing one, as the brief asked. Reversal: delete the new functions and restore the old statements.
4. **Non-matching heroes, NPCs and campaigns are unlinked, never deleted.** Other dependent records (a faction led by a test NPC, say) are deleted with the row they depend on. Reversal: a few lines in the helper.
5. **The new functions refuse any database outside `.test-tmp`.** The old statements had no such guard, so running one of these files with plain `node` could delete from the live database; their cleanup now stops with an error instead. Other statements in those files are unguarded as before. Reversal: remove the guard.
6. **Scope is `TEST_CR_` and `TEST_CR `, not `TEST_CR`.** Reversal: one line.
7. **The proof is a counted test in the suite**, adding about 50 seconds to a full run. It runs five other test files inside itself and has to finish within the runner's 120-second limit per file. Reversal: delete `tests/test-cleanup.test.js`.
8. **`magic-item-discovery` fix** (not the same pattern, found in the audit): it removes its own fixed-id hero before creating it. Reversal: two lines.

## Needs Zach's decision

None beyond the gate.

## Also in the job message

The three answers about tooltip sections, losing a spellbook and the Dungeon Master setup panel all keep what is built. I made no change for them. The untracked `docs/pm/tooltips-current/` and `docs/pm/reports/tooltips-current-REPORT.md` are not part of this job; I left them as they were.

## How to verify

1. In `E:\DnD Meta Game\dnd-meta-game`, on `phase-4-hybrid-combat`, run the full `npm test`. There are now 286 test files. A green run that does not happen to crash shows nothing broke; the crash case is what `test-cleanup` covers.
2. To see only the proof: `npm test test-cleanup` should report 21/21.
3. If the runner reports a retry after a native crash during the full run, check that the later files are still green.
4. No browser check (brief: none).

## Per-file audit

All 153 test files that use the shared database (152 before this job, plus the new one). 137 create heroes: 136 of the earlier files and the new one. Files that use only their own in-memory database, or never load the database module, are not listed; none of them puts a hero in the shared one.

| Test file | Makes heroes | Verdict | Why |
|---|---|---|---|
| achievement-words | no | Safe: no heroes | The scan found no hero creation. |
| ai-behavior-instrumentation | no | Already safe | No heroes. Deletes only its own call-log rows. |
| ai-call-log-prune | no | Already safe | No heroes. Deletes only its own call-log rows. |
| artificer-validator-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| audit-cross-system | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| bard-validator-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| bestiary | no | Safe: no heroes | The scan found no hero creation. |
| blackguard-validator-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| blood-hunter-subclasses | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| campaign-act | no | Safe: no heroes | The scan found no hero creation. |
| campaign-fill | yes | Safe | Deletes only its own fixtures (existing helper). Crash leftovers cannot block the fixed sweeps. |
| campaign-import | yes | Fixed | Swept every `TEST_%` NPC, including other files'. |
| campaign-play-slice | yes | Safe | Deletes only its own fixtures (existing helper). Crash leftovers cannot block the fixed sweeps. |
| campaign-rolling | yes | Fixed | Now clears its own `TEST_CR_` leftovers at start. |
| campaign-secrets | yes | Already safe | Removes heroes through the existing helper. Its own `TEST_CK` NPC delete ignores errors. |
| campaign-seed-ingestion | yes | Already safe | Removes heroes through the existing helper. Empties the library tables at start as well as at end. |
| character-hp | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| character-memory | no | Safe: no heroes | The scan found no hero creation. |
| chronicle-rollup | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| class-audit-severe-seven | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| combat-loop-fix | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| combat-resolution | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| combat-turn | no | Safe: no heroes | The scan found no hero creation. |
| commission-year-crossing | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| companion-activities | yes | Fixed (went red) | Same, for its sweep of all `TEST_%` NPCs, heroes and campaigns. |
| companion-sheet | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| concentration | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| context-bounds | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| creation-lock | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creation-solidification | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-gaps-batch | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage1-mixed-ancestry | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage1-origin | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage3 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage4 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage5-validation | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage5 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage6-commit | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-next-stage6 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-test-notes-11-warlock-pact | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-test-notes-2-server | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-test-notes-20-snake-case-skills | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| creator-test-notes-5-ancestry-feat-resume | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| current-player | no | Safe: no heroes | The scan found no hero creation. |
| death-event | no | Safe: no heroes | The scan found no hero creation. |
| defeat-outcomes | yes | Safe | Deletes only its own fixtures (existing helper). Crash leftovers cannot block the fixed sweeps. |
| deferred-resolution-sweep | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| display-casting | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| dungeon-generation | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| ek-at-prepared-cap | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| feat-addition-14 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| feature-flags | no | Safe: no heroes | The scan found no hero creation. |
| fortress-threat-marker | yes | Already safe | Pattern delete is limited to its own `TEST_PHASE37_` rows, runs at start, and covers the tables its fixtures write to. |
| fresh-create-blank | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| h2-h3-2024-rules | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| healers-kit-stabilize | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| human-2024 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| human-versatile | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| hybrid-combat-dice | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| integration | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| item-1a-picks-ammo-thrown-offhand | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-1b-cleave-push-slow | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-2a-features | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-2b-resources-feats | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-3a-world-ids | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-3b-turn-ledger | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-3c-bonus-action | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-3d-action-markers | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-4-movement | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-5-enemy-economy | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-6-spells | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-7-damage-tables | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| item-8-conditions | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| keeper-removal | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| kill-loot | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| lair-durability | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| lair-hazard-auto | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| level-up-choices-carry | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| level-up-off-by-one | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| levelup-subclass-prompts | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| living-world | yes | Fixed | Same pattern. Its hand-written table list missed links, and a refusal was only logged. |
| magic-item-discovery | yes | Fixed | Uses hero id 9001. A retry after a crash could not insert it again. |
| marker-strip | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| mechanical-reactions | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-always-prepared | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-attack | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-attunement | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-crit | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-entities | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-markers | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mechanics-hooks-saves | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mixed-ancestry | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| morale | no | Safe: no heroes | The scan found no hero creation. |
| mvp-class-scope | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| mvp-species-scope | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| narrative-queue | yes | Already safe | Pattern deletes are limited to its own names (and `TEST_` queue titles, which nothing depends on). Cleanup errors are caught. |
| newclass-blood-hunter | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| newclass-warlord | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| nickname-resolver | yes | Already safe | Pattern delete is limited to its own `TEST_NICK_` rows, runs at start, and covers the links its fixtures make. |
| npc-aging | yes | Fixed | Same pattern. A refusal was only logged. |
| npc-complexity | yes | Already safe | Pattern delete is `TEST_NPC%` NPCs: its own, and npc-lifecycle's, which runs after it. It removes their companion rows first. |
| npc-lifecycle | yes | Already safe | Pattern deletes cover only `TEST_` facts and queue titles, which nothing depends on. Heroes and NPCs are deleted by id. |
| npc-relationships | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| paladin-l1-cap | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| perception-pre-roll | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| player-rolls-out-of-combat | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| primary-character-attribution | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| profane-soul-validator-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| ranger-prepared-cap | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| reaction | no | Safe: no heroes | The scan found no hero creation. |
| reactions-turn-e2e | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| repo-check-fixes-feats | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| return-loop | yes | Already safe | Pattern delete is limited to its own schedule rows. Everything else is by id. |
| roll-request | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| s1-campaign-gate | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| s2-damage-at-zero-hp | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| scenarios | yes | Already safe | Pattern delete is limited to its own `TEST_SCN_` NPCs. Cleanup errors are caught. |
| scene-layer-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| schedule | no | Safe: no heroes | The scan found no hero creation. |
| session-end-world-tick | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| session-end | yes | Fixed (went red) | Its sweep of all `TEST_%` heroes now clears linked records first. |
| session-start-route | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| session-transcript | no | Safe: no heroes | The scan found no hero creation. |
| session-xp-once | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| sorcerer-prepared-cap | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| spell-cast | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| spell-catalog-2024-fixes | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| spell-materials-phb | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| spellbook-routes | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| spellbook-service | no | Safe: no heroes | The scan found no hero creation. |
| stabilize-recovery-alignment | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| stage2-validation-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| story-starters | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| subclass-artificer | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-batch1 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-batch2 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-batch3 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-batch4 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-scanned1 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-scanned2 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-scanned3 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-scanned4 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-scanned5 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| subclass-tier0 | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| temp-hp | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| test-cleanup | yes | New | The proof. Clears what it plants. |
| time-evolution | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| turn-e2e | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| warlock-invocations | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| warlock-validator-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| wizard-validator-wiring | yes | Safe | Never deletes heroes, so it cannot be blocked. What it leaves cannot block the fixed sweeps. |
| world-event-npcs | yes | Safe | Deletes only its own rows, by id. Crash leftovers cannot block the fixed sweeps. |
| xanathar-names | no | Safe: no heroes | The scan found no hero creation. |

# Database swap: report

2026-12-22. Branch `phase-4-hybrid-combat`, PC copy `D:\DnD Meta Game\dnd-meta-game`.

## Understanding first

This is a single-player D&D game run by an AI Dungeon Master. Its heroes, campaigns and sessions live in one file on the PC, `local.db`. During the prompt-cleanup job, tests were run against that file and left test data in it. Zach approved replacing it with the repaired copy. This job does the swap, keeps the old file, and writes down a standing rule so it does not happen again.

Nothing in the brief contradicted what I found.

## Verdict

**DONE. The repaired database is in place and passes its integrity check.** No test suite was run: the job changes a data file and adds one rule to a document. This is not a gate and no green result is claimed.

## What was copied where

Folder `R` is `D:\DnD Meta Game\local-db-repair-2026-12-22`.

| Step | From | To | SHA-256 of the result |
|---|---|---|---|
| Backup | `dnd-meta-game\local.db` | `R\local-before-swap.db` (9,445,376 bytes) | `096490d2912edd14eb85e4a25f0409a66d2b79b1cb9fc87182053f0ba2fc493b` |
| Swap | `R\local-repaired.db` | `dnd-meta-game\local.db` (5,361,664 bytes) | `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` |

Each result has the same hash as its source.

## Checks before the swap

- **Game not running:** no `node` or `electron` process existed, checked at the start and again just before the copy.
- **Nothing played since the incident:** `local.db` had the same hash as the copy saved right after the bad run, so the swap discarded no play.
- **This is the file the game uses:** `.env` sets no cloud database address, and there were no unsaved side files (`-wal`, `-journal`).
- **Every removed row is test data:** I compared the two files row by row. No row of yours was altered or removed. The only additions are the 6 recovered spend records.
  - Most removed rows are stamped within the test run or belong to the test hero's session 75.
  - Two fight records (sessions 62 and 63) carry no date. Their sessions, heroes and campaigns no longer exist, and the newest real backup (December 20) has no fight records and stops at session 42.

## Integrity results

| File | Integrity check | Broken links between records |
|---|---|---|
| `R\local-before-swap.db` | ok | 0 |
| `local.db` after the swap | ok | 0 |

Reading each file left its hash unchanged.

## Characters and campaigns, before and after

| Characters (id, name) | Before (6) | After (5) |
|---|---|---|
| 1 Kyle Testman | present | present |
| 41 Rivelious Freeborn | present | present |
| 42 (unnamed) | present | present |
| 43 Zach Bilian | present | present |
| 44 Liam Krishnel | present | present |
| 63 TEST_LIGHT Hero | present | **removed** |

| Campaigns (id, name) | Before (3) | After (2) |
|---|---|---|
| 1 Test 1 | present | present |
| 41 Test 1 | present | present |
| 56 TEST_LIGHT Campaign | present | **removed** |

Characters 1 and 42 and both "Test 1" campaigns were there before the incident; characters 1 and 42 appear in the December 20 backup.

| Other counts | Before | After |
|---|---|---|
| Play sessions | 3 | 2 (test session 75 removed; session 43 kept) |
| Townsfolk (all seven were test fixtures) | 7 | 0 |
| Roll log | 87 | 62 |
| Voice spend records | 0 | 6 |

## Files changed

| File | New or edited | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited: one paragraph, the standing rule, under "Tests are the gate" | 74,338 bytes | `2907849291b12229672a7258e1dea83591d0f5d3de9c942fa70935790747c8c6` |
| `docs/pm/reports/db-swap-REPORT.md` | new | this file | in the commit |

`local.db` is not part of the repository. No migrations, no code changes, no version change.

## What the game does differently

Nothing in how it plays. The test hero, test campaign and seven test townsfolk are gone.

## Test results

No suite was run (see Verdict). The game was not started.

## Cost and usage

No paid AI calls. I cannot measure this session's Claude Code usage against the monthly cap.

## What was not done, still open

- **Still lost:** 9 spend records and four backups from November 27 could not be restored by the swap, as the earlier report said. The repair folder holds copies of two November 27 and two December 20 backups.
- **Six test-era backups remain** in `dnd-meta-game\backups\`, all stamped 14:38 on December 22. They contain test data, so do not restore from them. They also fill six of the ten backup slots. I did not delete them; that was not part of this job.
- **The repair folder is kept** in full.

## Decisions made inside the brief's latitude

- Added a row-by-row comparison before overwriting. It changed nothing.
- Worded the rule to cover bare test-file runs, which caused the incident. Reversible by editing one paragraph.

## Anything needing Zach's decision

None for this job.

## Verification evidence

- Hashes above; recompute with `sha256sum`.
- To see the result: start the game and open the character list. You should see the five characters above and no TEST_LIGHT Hero.
- Commit: the one that adds this file, on `phase-4-hybrid-combat`.

# BRIEF — Test cleanup fix: crashed runs must not poison the next file

**Place this brief at:** `docs/pm/test-cleanup-fix/BRIEF.md`
**Report to:** `docs/pm/reports/test-cleanup-fix-REPORT.md`

## Goal

A test file that crashes mid-run (the known random Windows native
crash) must not leave data behind that fails later files. The gate
goes green because the suite is sound, not because the crash
happened to miss.

## Background (proven, 2026-11-30)

- Zach's full gate run on the merged creator-lock job: **283 of 285
  files green, 23,245 assertions passed, none failed.** Two files
  red — `companion-activities` and `session-end` — both crashing in
  cleanup, not on assertions.
- Cause, proven on a copy of the run's database: `campaign-rolling`
  hit the known Windows native crash (0xC0000005) partway through,
  so its cleanup never ran. Its automatic retry passed, but the
  first attempt's data stayed: 19 test heroes (`TEST_CR…`) with
  quests, play sessions, and other records linked to them. Both red
  files delete every test hero during cleanup; the database refuses
  to delete heroes with linked records. Removing only the records
  linked to those 19 heroes makes the same delete work.
- Run alone afterwards, all three files pass. The merged job changed
  none of the three test files, the test helpers, the test runner,
  or the database module. Live game data untouched.
- Test files in a full run share one database. That is the design;
  this job makes it robust, it does not change it.
- The cleanup helper already exists: `tests/helpers/purgeFixtures.js`
  (from the play-slice job, which fixed the same class of problem
  for its own suites).

## What to build (tests only — no product code)

### 1. campaign-rolling self-cleans at start

- At startup, `campaign-rolling` clears any leftover `TEST_CR` data
  using the existing cleanup helper, so a retry (or the next run)
  cleans up after a crashed attempt. Cleanup at start must be
  complete: linked records first, heroes after — the same order the
  proven manual removal used.
- The cleanup must be safe when there is nothing to clear, and must
  never touch non-test data. State the exact scope (prefix/pattern)
  in the report.

### 2. Audit the other shared-database tests for the same pattern

- Survey every test file that shares the full-run database and
  creates test heroes (or other prefixed fixtures) with linked
  records. For each: does a mid-run crash leave data that a later
  file's cleanup would choke on?
- Fix the same way where the pattern exists (start-of-file cleanup
  of its own prefix, or the shared helper). Where a file is already
  safe, say why in the report (its cleanup deletes linked records
  first, its fixtures carry no links, it runs on its own database,
  etc.).
- The two files that went red (`companion-activities`,
  `session-end`): their cleanup deletes every test hero. Decide and
  state whether they should also delete linked records first
  (defense in depth) or rely on producers cleaning up. Either is
  acceptable; pick one, apply it consistently, and say why.

### 3. Prove it

- A test (or a scripted run) that simulates the failure: create
  leftover `TEST_CR` heroes with linked records, then run the
  affected cleanup path and show it now succeeds. If a counted
  test can hold this, it goes in the suite; if not, a one-off
  scripted proof with output in the report.
- Run the targeted suites: `campaign-rolling`,
  `companion-activities`, `session-end`, plus any file you changed
  in the audit. (Per Zach's current instruction: targeted suites
  only — Zach runs the full gate.)

## Fences

- **Tests and test helpers only.** No product code, no migrations,
  no runner changes beyond what the fix strictly needs (if the
  runner itself must change, stop and say so in the report instead
  of changing it).
- Do not weaken any assertion to make cleanup pass. Cleanup scope
  stays test-prefixed data only.
- No :5173 check (final test covers it).

## Acceptance criteria

- Simulated leftover data no longer breaks `companion-activities`
  or `session-end` cleanup.
- Every shared-database test file surveyed, with a verdict per file
  in the report (fixed / already safe + why).
- Targeted suites green; no product file changed (file list in the
  report proves it).

## Report

Handoff §3 format, plus: the cleanup scope and order; the per-file
audit table; the simulation proof; builder choices with reversal
costs, flagged for veto.

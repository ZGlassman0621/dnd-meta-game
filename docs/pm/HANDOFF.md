# Claude Code Handoff — DnD Meta Game

**Read this before every job. The brief is the job. The report is how the job comes back.**

**Roles:** Muse is the project manager. Claude Code builds. Zach decides and gates. The PM guide (`pm-guide.md`, in Muse's workspace) states the overarching goals, systems, and MVP — this document states how a single job moves between PM and builder.

**Where things live:**
- Repo: the PC copy is the only working copy (`D:\DnD Meta Game\dnd-meta-game`), live branch `phase-4-hybrid-combat` (main is stale since June 2026 — never use it). The Mac copy is not a working copy and is not used (Zach, 2026-11-13).
- Briefs: `docs/pm/<job-slug>/BRIEF.md` (PM writes). Reports: all in one folder, `docs/pm/reports/<job-slug>-REPORT.md` (Claude Code writes), so Zach knows exactly which file to carry back (Zach, 2026-11-12).
- This handoff doc: `docs/pm/HANDOFF.md` in the repo (copy in Muse's workspace as `claude-code-handoff.md`).
- System detail: `docs/pm/architecture/`. `CLAUDE.md` holds the rules and traps, and a table of which doc to read before changing which system. Read `CLAUDE.md`, and the docs your job touches, before editing. A brief names the docs its job needs.
- The PM's live state note stays in Muse's workspace (`current-build-state.md`). Each brief carries the settled decisions its job needs — do not go hunting for them elsewhere.

---

## 1. The workflow (one job, start to finish)

1. **PM writes the brief** (`docs/pm/<job-slug>/BRIEF.md`) and gives the file to Zach. Zach hands it to Claude Code on the PC. Nothing is built until the brief exists.
2. **Claude Code pulls the latest on the live branch first** (`git pull origin phase-4-hybrid-combat`), so it builds on the newest code. Then it reads the brief + this handoff doc, then the files the brief names. If the brief is unclear or contradicts the live build, stop and say so in the report — do not guess past it.
3. **Claude Code implements** on the live branch, in small targeted edits (see §4).
4. **Claude Code runs the targeted suites for the job** (`npm test <name>`, plus `cd client && npx vite build` when the client is touched) and iterates until they are green — or until it hits a genuine blocker, which it reports instead of working around. It does not run the full suite; that is Zach's gate (step 7) (Zach, 2026-12-28).
5. **Claude Code writes the report** (`docs/pm/reports/<job-slug>-REPORT.md`) in the format in §3, and pushes the work to GitHub.
6. **Zach carries the report back to Muse.** The PM reads it, verifies it against the brief, and tells Zach what's next and when to run the gate.
7. **Zach runs the gate** (his full `npm test` on the PC, plus :5173 checks). Green closes the job. Red goes back to step 1 with a fix brief.

**One job at a time.** One migration sequence, one serial gate, no parallel edits to the same file. A second job starts only when the first is built + pushed, or the PM explicitly says otherwise.

**No chat reporting.** The report file IS the report. Do not rely on a chat message to carry status — write it to the report file, where the PM will read it. If a build goes quiet for more than an hour, update the report with where it stands.

## 2. The brief (what the PM owes the builder)

Every brief has these sections, in this order. A brief missing any of them is incomplete — say so before building.

- **Job + goal in gameplay terms.** What the player experiences when this is done. One paragraph, no technical shape.
- **Background.** What already exists, with file paths and line references from the live build. Which settled decisions apply (with their source — e.g. "multiclass ability prerequisites are in, Zach 2026-12-29").
- **What to build.** Gameplay terms first, then the technical shape. File list where known. What "done" looks like in play.
- **What NOT to touch / out of scope.** Named explicitly. Sibling systems, deferred items, and anything Zach parked.
- **Acceptance criteria.** Observable in play AND in tests. Numbers where they exist (suite counts, assertion counts, exact values from the book).
- **Verification.** Which targeted suites to run. What green means for this job. What to do on red (fix, don't work around). The full `npm test` is Zach's gate.
- **Decisions already made.** Rulings that settle what would otherwise be a judgment call, with who decided and when. Nothing here is re-decided by the builder.
- **What the report must contain.** The §3 format, plus anything job-specific the PM needs back.

## 3. The report (what the builder owes back)

Every report has these sections, in this order. Zach hands this report to the PM — it must be readable by a non-technical person and verifiable by the PM.

- **Understanding first:** in your own words, what this project is (one paragraph, in gameplay terms) and what this job asks for. If your understanding differs from the brief, or the brief contradicts what you see in the live code, say so here — before anything else. A misunderstanding caught here is cheaper than a build on a wrong assumption.
- **Verdict, one line:** BUILT + GREEN / BUILT + RED / PARTIAL / BLOCKED.
- **Files changed.** Every file, with path and size. New vs edited. Migrations numbered.
- **What was built, in gameplay terms.** What the player experiences now. No technical shape as the headline.
- **Test results.** The targeted suites run, with per-suite counts: assertions passed/failed. Say plainly that the full suite was not run; it is Zach's gate. If anything is red, the exact failure and what it means.
- **Cost and usage.** This session's estimated cost and the usage remaining against the $30/month cap, if you can measure it. (Cap: Claude Code Pro plan, $30/month — Zach 2026-11-11.)
- **What was NOT done / still open.** Named, with why. Never silently drop an item from the brief.
- **Decisions made inside the brief's latitude.** Each one stated as a reversible call with its reversal cost, flagged for Zach's veto at the gate.
- **Anything needing Zach's decision.** Only what the PM cannot decide: the gate itself, things only Zach can supply, and spend that would break the $30/month Claude Code cap. Each question in full plain terms — never shorthand — with what was checked and what is still unclear. One question per item. Everything else the PM decides inside the brief's latitude and lists under Decisions made, with reversal costs, for veto at the gate.
- **Verification evidence.** The PM verifies from this report, not from the repo — so every claim carries its evidence: commit hash + branch + the PC repo path; SHA-256 hash for every changed file; test names and counts for behavior; exact :5173 steps for visible changes. A claim without evidence is reported as unverified, not as done.

**Report rules:** never report a job as done when its tests are red. Never claim a gate — only Zach's run gates. Never credit Zach for code or tests. Never hide a failure behind a passing total. Never report a claim without its evidence (hash, test count, or verification step).

## 4. Build rules (hard-won, non-negotiable)

These are lessons paid for in failed gates. Follow them on every job.

- **The real database: throwaway databases only.** `local.db` is the real game.
  - **Never run a test file bare** (`node tests/<file>.test.js`). With no `TURSO_DATABASE_URL` set it opens `local.db` and writes into it. Run suites with `npm test <name>` or `node server/scripts/run-tests.js <name>`, which make their own throwaway database.
  - Any other test, live check or script that touches a database sets `TURSO_DATABASE_URL` to a temp file **in the same command**, and `sha256sum local.db` must match before and after.
  - **Never remove the redirect** in `server/scripts/run-tests.js`. It is what makes `npm test` safe.
  - **Three hooks enforce this** (`.claude/hooks/`): one refuses bare test runs, one refuses writes to `local.db` and `.env`, one reports undefined names after a `server/` edit. **They do not catch everything**, so the rule stands without them. If a hook blocks real work, stop and report; never work around it.
  - Why: on 2026-12-22 about 30 suites run bare wrote test rows into the real database and lost spend records and backups for good (`docs/pm/reports/db-swap-REPORT.md`).
- **Migrations:** write through the runner's transaction only — `up(db)` + `db.execute(...)`. Never import `dbAll`/`dbRun` inside a migration (it escapes the transaction onto another connection and deadlocks).
- **`node --check` proves syntax only.** Static-check every named import against the target module's actual `export` lines. Named-import link errors surface only at module load.
- **Test raw INSERTs must list EVERY NOT NULL column with no default.** The insert helper fills them automatically; hand-written SQL does not.
- **Test asserts on system-rolled outcomes must model EVERY branch** — crits double damage dice; a companion opportunity attack can kill; death saves nat-1 = two failure pips, nat-20 = revive; HP pools floor at 0. Enumerate the outcome space before asserting.
- **Never invent data.** No invented spell numbers, no invented lists, no invented prices. A gap is stated plainly as a gap, with what would resolve it. The 2024 book wins on conflict.
- **Rules provenance — homebrew stays separate from the 2024 rules.** Every rule you implement carries its source: the 2024 book, another named book, or homebrew (registry ID + source). Book tables and validators stay pure 2024 — never edit a homebrew effect into them. A homebrew rule lives in its own marked module/section (`// HOMEBREW R-0X — <name>, <source>`), wraps or branches around the book behavior, and rides its own feature flag where it changes book behavior, so it can be listed, toggled, and audited separately. If a brief asks for a rule and doesn't say which source it is, stop and ask in the report — never guess. Homebrew overrides the book only where a registry entry says so, never silently.
- **Small targeted edits only.** Never a full-file rewrite. One edit, verify, next edit.
- **Never build on assumptions.** If the brief doesn't settle it and the live build doesn't answer it, stop and put it in the report as a blocking question. A guess that has to be fixed later is more work than asking.
- **Fix-as-you-find-it:** when a fix reveals the same defect in a sibling, fix it in the same job and report it.
- **Back up before deleting.** Before deleting data or wiping a database, make a backup first (export/download a copy). Only delete what is genuinely unneeded.
- **Don't over-engineer rare edge cases.** Leave ultra-rare corners as known edges, stated in the report.
- **Attribution:** the codebase and tests are Claude Code's work under Zach's direction. Never credit Zach for code or tests.
- **Test characters are invented.** Garrick, Lyra, Toma, Seraphine are playtest figures, not Zach's characters. Zach has no active campaign. No game exists until the full build is up and running.
- **Player/character data in the live DB is test data.** Never treat it as a campaign to preserve.

## 5. When blocked

Stop. Write in the report (`docs/pm/reports/<job-slug>-REPORT.md`): what blocks you, what you already tried (with the evidence), and exactly what you need — a decision, a document, a value from Zach's physical book. Do not work around a blocker by inventing data, weakening a test, or silently dropping scope. A blocked report is a good report; a guessed build is not.

## 6. Templates

### Brief template (copy into `docs/pm/<job-slug>/BRIEF.md`)

```markdown
# Brief — <job slug>: <title in gameplay terms>

## Goal (in play)
<What the player experiences when this is done.>

## Background
<What exists, with file paths + line refs. Settled decisions that apply.>

## What to build
<Gameplay terms first, then technical shape. File list where known.>

## Out of scope
<Named explicitly.>

## Acceptance criteria
<Observable in play + in tests. Numbers where they exist.>

## Verification
<Which targeted suites to run. What green means here. Zach runs the full npm test.>

## Decisions already made
<Rulings with who/when. Not re-decided by the builder.>

## Report
<§3 format, plus anything job-specific the PM needs back.>
```

### Report template (copy into `docs/pm/reports/<job-slug>-REPORT.md`)

```markdown
# Report — <job slug>: <title>

## Understanding
<What this project is and what this job asks for, in your own words. Any difference from the brief, stated here.>

## Verdict
<BUILT + GREEN / BUILT + RED / PARTIAL / BLOCKED — one line.>

## Files changed
<Every file, path + size. New vs edited. Migrations numbered.>

## What was built (in play)
<What the player experiences now.>

## Test results
<Targeted suites run, with per-suite counts: assertions passed/failed.
Exact failures, if any. The full npm test is Zach's gate.>

## Not done / still open
<Named, with why.>

## Decisions made (reversible, for veto)
<Each with its reversal cost.>

## Needs Zach's decision
<Full plain-terms questions, one per item, with what was checked.>

## How to verify
<Gate command + what to look for in the browser (:5173).>
```

## 7. Setup — CONFIRMED 2026-11-10 (Zach)

- Claude Code is installed on Zach's PC. Zach couriers briefs from Muse to Claude Code and carries Claude Code's reports back to Muse.
- Briefs live in the repo under `docs/pm/<job-slug>/`. Reports live together in `docs/pm/reports/`, one `<job-slug>-REPORT.md` per job; Claude Code writes it there and Zach carries it back.
- Repo CONFIRMED 2026-11-10 (Zach): the project lives on GitHub. The PC copy is the only working copy (Zach, 2026-11-13); the Mac copy is not a working copy and is not used. Claude Code pushes to GitHub; Zach gates on the PC.
- Git remote (recorded 2026-11-11, from Zach): `https://github.com/ZGlassman0621/dnd-meta-game.git`. A pull needs no URL — the clone stores it under `origin`. A FRESH clone: `git clone https://github.com/ZGlassman0621/dnd-meta-game.git`, then `git checkout phase-4-hybrid-combat` (the live branch — do not stay on main, stale since June 2026).

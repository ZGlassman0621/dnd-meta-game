# Brief — downtime-wiring-fixes: make the downtime choice at session end actually work

**Job slug:** `downtime-wiring-fixes`
**Brief placement:** `docs/pm/downtime-wiring-fixes/BRIEF.md`
**Report placement:** `docs/pm/reports/downtime-wiring-fixes-REPORT.md`
**Branch:** `phase-4-hybrid-combat` (pull latest first; head is v1.0.230, code commit `14f0ab4` plus its report commit)
**Source:** the return-loop report (2026-11-26), gaps G-4, G-5, and G-6 (two checks). Zach's instruction 2026-11-27: send the fixes one at a time. The places-changing fix went first and is verified at v1.0.230. This is the next job in that sequence — the four downtime checks only.

## Understanding (required in your report)

Open your report with an Understanding section: what this job is, what you found in the live code, and where your understanding differs from this brief. A claim without evidence (commit hash, file hashes, test counts) is reported as unverified, not done.

## Goal (in play)

When a session ends, the player can choose downtime: say what their people do while they are away, with their character protected, the world clock jumping forward by the downtime span, and the assigned work actually scheduled. Today that choice cannot be given at all, and if it were, nothing would be scheduled and the clock would not move. This job wires the existing design so the choice works. It does not build the full downtime system — the thirty-plus activities with narration are post-MVP design, not this job.

## Background

The leave-and-return test proved the core loop works (session ends, clock moves, state saved, summary on return, character protected, level at session end) and left nine checks as real failures. Five are now fixed and verified: the two experience problems, the two commission deadline problems, and places changing with time (v1.0.230). Four remain, all about full downtime. Exact failing check names in `tests/return-loop.test.js`:

1. `[protect] GAP G-4: the player's downtime assignment for TEST_RL_D Mira is scheduled`
2. `[protect] GAP G-5: full downtime jumps the clock by its span, 5 days`
3. `[protect] GAP G-6: the client's end-session request can carry the player's downtime choice`
4. `[protect] GAP G-6: the steward's downtime question is put to the player at session end`

What the return-loop report found (line numbers as of that report — verify against live bytes; `dmSession.js` has been edited since):

- The session-end route passes no roster to the orchestrator, so a downtime assignment schedules nothing (`server/routes/dmSession.js` around `:3862-3868`, `server/services/sessionEndService.js` around `:68`).
- Full downtime never jumps the clock; only the short skip moves it (`sessionEndService.js` around `:66-70`; design comment in `server/services/downtimeService.js` around `:10`).
- The downtime choice is unreachable in play: the client posts no body with its end-session request (`client/src/components/DMSession.jsx` around `:1095-1097`), and `promptDowntimeOptIn` (`downtimeService.js` around `:27`) has no caller.
- Open without a test (S-1 in the return-loop report): session end writes no downtime return summary, and there is no `sessions.pending_downtime` column. Do not invent storage for a summary in this job — see the fences.

Settled decisions that apply:

- **Downtime is the player away** (Zach, 2026-10-17): opt-in at session end, the player character protected, the clock jumps, a narrative summary on return; the player assigns tasks for the absence. Stewardship (the player actively playing but split) is a different context on the same machinery and is not this job.
- **The MVP scope lock** (Zach, 2026-11-11) puts the full downtime system after the MVP, and the MVP-only interface rulings (Zach, 2026-11-18/19) hide non-MVP surfaces in the interface build that comes later in the queue. This job is wiring only, sent one at a time per Zach's 2026-11-27 direction. It must not grow into the full downtime system, and it must not redesign the session-end interface. If the survey proves the choice cannot be made reachable without new player-facing design, stop and report that item instead of inventing the design.
- **The player character is protected during downtime.** No downtime happens without the player's choice. That protection holds today and must still hold after this job.

## What to build

### 1. Survey first

Against live bytes, establish:

- How session end currently flows: where the downtime choice would enter, what the route passes to the orchestrator, what the orchestrator does with a roster, and where the clock moves (including the short-skip path that already works).
- What `promptDowntimeOptIn` and the downtime service actually do today: what they read, what they schedule, what shape an assignment has, and what (if anything) consumes a scheduled assignment.
- What the client's end-session request carries today, and the smallest change that lets it carry the player's downtime choice in the shape the server already expects (per your survey — do not invent a new shape if one exists).
- Whether any of the four checks is a source check that should become a behavior check when wired, following the return-loop report's own instruction. Say which, in the report.

### 2. Wire the choice, in dependency order

Build only what the survey proves is missing, in this order:

1. **The choice is reachable.** The steward's downtime question is put to the player at session end through the existing design's path, and the client's end-session request can carry the player's answer. Smallest change that makes the existing design reachable; no new modal design, no interface redesign. If this item needs new player-facing design, stop and report it as blocked and continue with the server-side items below, which the test suite can still prove.
2. **The roster is passed and the work is scheduled.** A downtime assignment the player made is passed along and scheduled, so the named person's work exists after session end (check G-4).
3. **The clock jumps by the downtime span.** Full downtime moves the world clock by its span, the way the short skip already moves it (check G-5). A session end with no downtime choice must not jump the clock for downtime.
4. **Protection still holds.** With no choice given, no downtime is scheduled and the character is untouched. Prove it in tests, not just in prose.

### 3. Tests

- Each wired check must fail against the pre-fix code; say so in the report with the count, as the places-changing job did.
- Where a check is a source check, replace it with a behavior check when you wire it, per the return-loop report.
- Add the smallest suite needed to prove the wiring end to end: choice given → assignment scheduled → clock moved by the span → no choice → nothing scheduled and no downtime clock jump.
- Test asserts on system-rolled outcomes must model every branch of the roll. Raw test INSERTs must list every NOT NULL column with no default.
- Run suites only through `npm test <name>` — never run a test file directly (it hits the live database).

## Fences

- **Wiring only.** No new downtime activities, no new narration design, no stewardship work. The full downtime system is post-MVP.
- **No interface redesign.** The MVP-only interface build comes later in the queue and hides non-MVP surfaces. Make the existing choice reachable by the smallest change; if that needs new player-facing design, stop and report that item.
- **No return-summary storage invented here.** Session end writes no downtime summary today and there is no column for one (S-1). If the survey proves a summary needs new storage, stop and report before writing any migration.
- **No new migration** unless the live code proves one is needed — if it does, stop and report before writing it.
- **Nothing else in the leave-and-return loop changes.** The five fixed checks (experience, commissions, places changing) must stay green. Do not touch the places-changing call site added at v1.0.230.
- **Fix-as-you-find-it** applies inside this job's scope: if the same defect appears in a sibling path, fix it in this job and report it.

## Acceptance criteria

- All four named downtime checks pass, each proved to fail against pre-fix code.
- A session end with a downtime choice schedules the named assignment and moves the clock by the span; a session end without one does neither.
- The character-protection behavior is unchanged: no downtime without the player's choice.
- No new failures anywhere in the full run.

## Gate

Full `npm test` from the repo root. Expected after this job: **green** — the four downtime checks were the last red checks, so a correct build leaves no failures. Any failure at all is a new red — report it as such, with the exact names. Do not convert any check to a non-failing known gap; keeping the checks as real failures until fixed is a standing decision (project-manager decision 2026-11-25, gate confirmed red-with-cause by Zach 2026-11-26).

## Decisions already made

- Fixes are sent one at a time (Zach, 2026-11-27). This job is the downtime fixes alone; the tooltip rewrite and the interface build are later jobs.
- Downtime means the player away, opt-in at session end, character protected, clock jumps, tasks assigned for the absence (Zach, 2026-10-17).
- The full downtime system (thirty-plus activities with narration) is post-MVP (MVP scope lock, Zach, 2026-11-11). Wiring only here.
- No per-job browser test (Zach, 2026-11-24): one test once everything is done. Per-job gate is `npm test` only. List the final-test steps for this job in the report instead.

## Report

Write the report to `docs/pm/reports/downtime-wiring-fixes-REPORT.md`: Understanding first, then per-item verdicts (one per numbered check above), files changed with SHA-256s, test counts (full run + touched suites, including the pre-fix failure counts), anything not done named honestly, decisions made (reversible, for veto), anything needing Zach's decision in full plain terms, and the final-test steps for when the whole build is ready. Cost/usage: report what you can measure; "unknown" is an acceptable answer.

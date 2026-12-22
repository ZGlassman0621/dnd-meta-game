# BRIEF — Codebase audit (Opus 5.6) + UI surface map + brewery year

**Place this brief at:** `docs/pm/codebase-audit/BRIEF.md`
**Report to:** `docs/pm/reports/codebase-audit-REPORT.md`
**Run on Opus 5.6** — Zach's call: a new model auditing work the
previous one built and reviewed, looking for what it missed.

## Goal

Three things, in order:

1. **Set the brewery's year.** Zach ruled 2026-12-21: *A Most Potent
   Brew* is retconned to **−360 DR**, where play starts. Set `year`
   in `server/data/campaignOutlines/brewery.js` and update the test
   that pins it `null`. This is the only code change in this job.
2. **Audit the codebase** for issues earlier builders and reviewers
   missed.
3. **Map the UI surfaces**: everywhere the original UI still shows,
   everywhere the secondary UI shows, against the tertiary UI that
   replaces both.

## Background

- The game is at 1.0.282. Zach's first play test (2026-12-20) found
  five breaks the suites never saw, including a runtime error class
  (undefined flag, blue screen) and a flow that dropped him into an
  improvised session. The audit's premise: more of that kind exists.
- Three UI generations: the **original** UI (early dashboard,
  improvised-campaign questionnaire, post-MVP tiles), the
  **secondary** UI (creator-next and the current session screens),
  and the **tertiary** UI — Claude Design's rebuilt screens, in
  `DnD_Meta_Game_UI.html`, which Zach will place where you can read
  it. State in the report where you read it from. If the file is not
  reachable, do parts 1 and 2, map original vs secondary from the
  code, and say the tertiary comparison is owed — do not invent its
  contents.
- Zach does not read reports. The report is the evidence record;
  the PM relays highlights. Write for verification, not for him.

## Part 2 — the audit

Read-only. Fix nothing beyond part 1; findings become their own
jobs. Look hardest where play, not suites, would break:

- **Runtime-only failures**: undefined names, unguarded optional
  chains that throw, imports that don't resolve at load, client
  routes/screens reachable in play that no suite loads.
- **Flow dead ends**: every path a player can take from roster →
  creator → campaign → session → level-up → rest, and where each
  can strand them, loop, or drop into post-MVP/improvised paths.
- **Silent wrongness**: mechanics computed but not applied, applied
  twice, or applied from stale data; fences the DM can talk past;
  records written in a shape readers don't expect.
- **Money and calls**: paths that call a model with nobody waiting,
  duplicate calls, retries that re-pay, anything that can spend
  while idle.
- **Data integrity**: migrations against the live shape, foreign
  keys, deletion paths, backup/restore actually working.
- **Tests that can't fail**: assertions encoding current behavior
  rather than correct behavior, suites that pass with the feature
  removed.

For each finding: severity (breaks play / wrong silently / cosmetic
/ theoretical), evidence (file and line, or the exact play path),
and whether a suite should have caught it and why it didn't. Rank
by severity. Theoretical findings go last and say so. Do not pad:
ten real findings beat fifty maybes. If a whole area is clean, say
so in one line — that is also a result.

## Part 3 — the UI surface map

For every screen, panel, and reachable surface in the client:

- Which generation it belongs to (original / secondary), how a
  player reaches it in the MVP path, and whether it is reachable at
  all.
- Against the tertiary design: covered by a new screen, not covered,
  or covered differently — naming the tertiary screen.
- Surfaces with no tertiary counterpart: flag whether they are
  post-MVP (park), MVP-needed but undesigned (gap), or dead
  (removal candidate).
- Any place original and secondary UI mix on one screen or one flow.

The map is the input to the tertiary-UI build jobs. Completeness
matters more than prose: a table Zach's PM can turn into briefs.

## Fences

- Read-only except the brewery year and its test pin.
- No live model calls; no spending. Database read-only if read at all.
- Do not run the full gate; targeted suite for the year change only.
  Zach runs the gate.

## Acceptance criteria

- Brewery campaigns start in −360 DR; the year test pins −360.
- Audit findings ranked, evidenced, severity-tagged; clean areas
  named.
- UI map covers every reachable surface, generation-tagged, with
  tertiary coverage or an explicit gap/park/dead flag.

## Report

Handoff §3 format, with the audit findings and the UI map as their
own sections. Builder choices with reversal costs, flagged for veto.

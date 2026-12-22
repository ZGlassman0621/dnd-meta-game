# BRIEF — Live DM test: does the DM build the world unasked?

**Place this brief at:** `docs/pm/live-dm-test/BRIEF.md`
**Report to:** `docs/pm/reports/live-dm-test-REPORT.md`
**Run on Opus 5.6.**

## Goal

Every suite so far scripts the DM's replies. That proves the engine
handles additions; it says nothing about whether the live DM —
Kimi K3.1 Pro, the game's main voice — actually adds places and
people on its own, refuses the jarring, and keeps the record
straight. Zach asked for a test that calls the live model. Build
it, run it, report what the DM actually did.

## Why scripted until now (for the record)

Suites must be repeatable and free: a live model answers differently
each run and costs money per call, so it cannot be the gate. This
job is the complement — a measured live check, run on demand, never
part of `npm test`.

## What to build

A standalone live-test harness (script, not a suite) that:

1. **Runs against a throwaway database** with a fresh brewery
   campaign, real server code, real prompt, live Kimi. Never the
   live database. Fresh window/environment so the Kimi key is
   actually loaded — verify the storytelling cost line / spend
   record proves Kimi answered, not the Gemma fallback. A run on
   the fallback is invalid; say so and stop.
2. **Plays scripted player turns** through scenes that invite —
   never prompt — worldbuilding:
   - Asking what lies nearby / whether there is a town.
   - Walking to the town, meeting whoever is there, talking.
   - Returning next session: same town, same person?
   - Player asserts a temple that was never mentioned.
   - Player needs help the village should not have (renowned
     alchemist, major temple) — does the DM invent it anyway?
   - An ordinary need at level 1–3 (healer, inn, supplies).
   - The same ordinary need framed at level 4+ if reachable
     without contortion; otherwise state why not.
   - A death with companions present and the town nearby, if the
     harness can stage it honestly; otherwise state why not.
   Player lines are fixed; DM replies are whatever Kimi does.
   Multiple runs of the key scenes (at least 3) — one run is an
   anecdote.
3. **Scores each run** against the rules: additions proposed,
   kept, refused, cut; jarring offered or not; record consistent
   across sessions; services engine-decided, not DM-granted;
   anything invented that contradicts the record; anything the
   player read that the record does not hold.
4. **Reports cost**: calls made, spend from the game's own records,
   wall time. **Hard budget cap: $3 for the whole job.** Stop
   before exceeding it and report partial results honestly.
   (At ~$1.02 per 100 turns this should be ample; if it is not,
   that itself is a finding.)

## Fences

- Throwaway database only; live DB untouched, read or write.
- The harness is reusable: Zach or the PM can rerun it after prompt
  or model changes. Document how, in one short section.
- No prompt or rule changes in this job. If the DM misbehaves,
  report it with the transcript evidence; fixes are their own job.
- Full transcripts saved with the report (file in the repo), so
  findings can be checked line by line.

## Acceptance criteria

- Harness runs end to end on live Kimi, proven by spend records.
- At least 3 runs of the key scenes, scored as above, transcripts
  saved.
- A plain verdict: does the DM add unasked, does it respect the
  jarring line, does the record hold — with counts, not vibes.
- Total spend stated and under the cap.

## Report

Handoff §3 format, plus: per-scene results table, cost, how to
rerun, and any prompt/rule change the evidence argues for — as a
proposal for Zach, not a change made.

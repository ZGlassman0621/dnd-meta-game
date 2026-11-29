# Brief — Tooltip rewrite (creator) (amended 2026-11-29)

Amendments from the 2026-11-22 draft, all from Zach's later rulings:
- Removed the per-job :5173 pass (old item 7, Verification, Report, Setup) — Zach ruled 2026-11-24: no :5173 testing per job; one test once everything is done; per-job gate is `npm test` only. The report now lists the exact checks for that final test instead of doing them in this job.
- Updated stale placement (refreshed 2026-11-28): creator round 3 is built and verified (2026-11-24), as are dead-code cleanup (v1.0.229) and the places-changing fix (v1.0.230). Zach reordered the queue 2026-11-24 — the interface build goes at the end and this rewrite moves back until all the content is in. Current queue: the downtime wiring fixes (packaged 2026-11-28, couriered after the Sunday-midnight allowance reset; expected to leave the gate green), then this rewrite, then the interface build, then Embervale. Note the tension this creates: this brief was written to work on the final surface after the interface build; under the new order it runs before it, so tooltip work may need re-fitting if the interface build reshapes creator pages (same note as story-starters). Flagged for Zach at handover; build steps unchanged.
- Immersion status: CONFIRMED by Zach 2026-11-29, with the scope stated in the rule below (rules where necessary stay; provenance, ruleset labels, and computing language go). This supersedes the provisional framing from the November 23 correction.
- Gate rule: a report handed over from Claude Code means Zach's gate ran green (Zach, 2026-11-24). The report lists final-test checks; it does not run them. Gate state at this amendment: GREEN with no exceptions — the downtime wiring job landed 2026-11-29 (v1.0.231, 273/273 files, 0 failed), closing the four-check red-with-cause exception. This job expects a green full run and any failure is a new red.
- Packaged 2026-11-29 (handover `2026-11-29-tooltip-rewrite/`): Goal wording corrected to match the 2026-11-24 queue order (this rewrite runs before the interface build, not after it); build steps unchanged. Immersion rule confirmed by Zach 2026-11-29 with scoped wording (below); the downtime wiring report has landed. Ready to courier.

--

## Goal (in play)
Every `?` in the character creator earns its place. A tooltip stays
only where the page has no description next to the choice; where a
description already says it, the tooltip goes. The player never reads
the same fact twice, and never meets a choice with neither a
description nor a tooltip. Stage 3 and Stage 4 first, then the rest
of the creator. Creator round 3 is built; under Zach's 2026-11-24
queue order this rewrite runs before the interface build, so tooltip
work may need re-fitting if that build reshapes creator pages (see
the amendments header).

## Background
- Settled rule (refined 2026-11-14): keep a tooltip only where the
  page has no description. Stage 3 + 4 first. (MEMORY.md; pm-guide
  queue line.)
- Placement (Zach, reordered 2026-11-24; refreshed 2026-11-28):
  creator round 3 is built and verified; the interface build goes
  at the end and this rewrite moves back until all the content is
  in. Current queue: the downtime wiring fixes, then this rewrite,
  then the interface build, then Embervale. The original
  final-surface rationale is flagged in the amendments header —
  under the new order this job runs before the interface build, so
  tooltip work may need re-fitting if that build reshapes creator
  pages. Round 3 rewrites the Stage 5
  copy and adds descriptions; it adds or changes no `<Tip>` itself
  (creator-round-3-BRIEF-DRAFT-2026-11-22.md, item 8 and §"Out of
  scope"). Do not re-do round 3's copy here, and do not reword any
  on-page help string in this job — this job only adds, removes, or
  corrects tooltips.
- Glossary tooltips fold in from FUTURE_FEATURES (pm-guide queue
  line): weapon-property, armor, and damage-type glossary tooltips.
  Starting point only — verify against live bytes what FUTURE_FEATURES
  actually lists before trusting it.
- What exists today (current-build-state.md, verified from live bytes
  at the time of writing): the creator has a shared `Tooltip.jsx`
  component and tooltips on every choice in Stages 1–6 — species
  descriptions, class facts (`?` tooltip), subclass pickers, theme
  sub-pickers, scores/skills/spells, Stage 5 gear/story fields, and
  Review sections. Many of those tooltips now sit beside a
  description that says the same thing (e.g. Stage 2 class cards show
  the two-sentence description and the facts line moved into the
  description's `?` tooltip). The survey in item 1 proves, per
  tooltip, which case it is.
- **2026-11-23 :5173 test notes (Zach):** the Holy Symbol tooltip and the Package (A) tooltip quote the book and speak in internal language ("the book offers them as alternatives, not as a bundle", "the server resolves it into your inventory and equipment at submit"). Zach's rule from the same notes, confirmed and scoped by Zach 2026-11-29 — the creator is IMMERSIVE: player-facing copy shows the rules the player needs where they are necessary (a spell shows all its rules and specifics in full so the player understands it), but never shows provenance (which book or homebrew source a thing comes from), ruleset labels, or computing language (servers, computers, AI, computing, submission). That rule governs every kept tooltip in this job. Full notes + triage: `5173-test-notes-2026-11-23.md`.
- Settled decisions that shape this job (do not re-decide):
  - The 2024 book wins on conflict; never invent tooltip text — a
    tooltip states book or registry text, or it states a gap.
  - Held options are grayed out and disabled, never hidden
    (proficiency dedup rule, Zach 2026-11-05) — a tooltip on a held
    option stays, since the option itself stays visible.
  - Player-facing copy is written professionally from Zach's intent,
    never in his exact wording (creator round 3 ruling).

## What to build
1. **Survey the live repo first, then build.** On the PC, branch
   `phase-4-hybrid-combat`, enumerate EVERY tooltip in the creator
   (`creator-next/` — all six stages plus the shell) with file and
   line: its trigger, its text, and whether the same page already
   carries a description saying the same thing beside it. Report the
   full inventory before changing anything, grouped: Stage 3 + 4
   first, then Stages 1, 2, 5, 6. Workspace mirrors are staging
   copies, not the repo.
2. **Stage 3 + 4 first.** For each tooltip in Stage 3 (Past & Path)
   and Stage 4 (Abilities, Skills & Spells): where a description
   already says it, delete the tooltip; where no description exists,
   keep the tooltip and verify its text against the book or registry
   (correct it if wrong, with the source cited in the report).
   Every kept tooltip is also rewritten to the immersion rule: the rules and specifics the player needs stay in full (a spell's tooltip shows what the spell does), but no provenance (which book or homebrew source it comes from), no ruleset labels, and no computing language (servers, computers, AI, computing, submission) — player-facing wording only. The Holy Symbol and Package (A) tooltips are the named examples; rewrite them player-facing. (The on-page copy for those options is round 3's item 12 — do not reword any on-page string here.)
   No on-page description is added or reworded here — that is round
   3's work, already done; a tooltip whose description is missing is
   kept, not papered over by inventing one.
3. **Then the rest of the creator, same rule.** Stages 1, 2, 5, 6 in
   that order. Same test per tooltip: description present → tooltip
   goes; description absent → tooltip stays and its text is verified.
   The same immersion rewrite applies to every kept tooltip in these stages.
   The Review screen's section tooltips are in scope here.
4. **Glossary tooltips.** Survey FUTURE_FEATURES for the
   weapon-property / armor / damage-type glossary entries. Where one
   of those terms appears in the creator without an explanation
   beside it, add a glossary tooltip stating the book definition.
   Where the term already has a description, add nothing. If
   FUTURE_FEATURES lists no such entries, or the terms never appear
   unexplained, report that with evidence and add nothing — do not
   invent a glossary.
5. **Non-creator tooltips are surveyed, not changed.** Inventory the
   tooltips outside the creator (character sheet, session view,
   dashboard) with file and line and report them as still-open, with
   the same description-present/absent verdict per tooltip. Do NOT
   change them in this job — whether the rule extends beyond the
   creator is Zach's call, and the inventory is what lets him make
   it.
6. **Tests.** A static sweep test asserting the rule holds across the
   creator: every remaining creator tooltip has no neighbouring
   description stating the same text, and every creator choice that
   has neither a description nor a tooltip is listed in the report
   (not silently passed). Full `npm test` green on the builder's run.
7. **No :5173 pass in this job.** Zach ruled 2026-11-24: no :5173
   testing per job; one test once everything is done; per-job gate
   is `npm test` only. Do not drive :5173 in this job. The report
   lists the exact checks for that final test (walk Stages 3 and 4
   by hand and confirm the kept tooltips read correctly and the
   removed ones are gone, with no choice left bare).

## Out of scope
- Any on-page help text, description, lede, or Tip wording rewrite —
  that is creator round 3 (done) or a new Zach decision.
- Any tooltip outside the creator — surveyed only (item 5).
- Any change to what the creator collects, validates, or saves.
- Tooltip styling or the Tooltip component itself, unless the survey
  proves a defect — then report it, fix it in this job, and flag it
  (fix-as-you-find-it).
- Any other queued job (the downtime wiring fixes, the interface
  build, Embervale, or any post-MVP work). Jobs built since
  2026-11-22 are done and are not future work here.

## Acceptance criteria
- Every creator tooltip is accounted for in the report: kept
  (verified text + source), removed (description cited), or added
  (glossary, book definition cited).
- No creator tooltip duplicates an adjacent description.
- No kept tooltip mentions provenance (which book or homebrew source a thing comes from), a ruleset label, or computing language (servers, computers, AI, computing, submission); the rules and specifics the player needs are present in full.
- Stage 3 + 4 are fully done before Stages 1, 2, 5, 6; the report
  says so per stage.
- No on-page description was added, removed, or reworded.
- Non-creator tooltip inventory is reported, untouched.
- Full `npm test` green on the builder's run.

## Verification
- Run the full `npm test` yourself from the repo root on the PC
  and iterate until green. Zach's full run is the gate — never
  claim it.
- No :5173 pass (item 7). The report lists the final-test checks.
- Note the known runner flag: spellbook-routes takes ~158s against
  the runner's 120s per-file cap — a timeout artifact, not a
  failure, if it trips.

## Decisions already made
- Keep a tooltip only where the page has no description; Stage 3 + 4
  first (Zach, refined 2026-11-14).
- After creator round 3 (built and verified 2026-11-24); current
  queue places this rewrite after the downtime wiring fixes,
  before the interface build (Zach, reordered 2026-11-24;
  refreshed 2026-11-28). Final-surface tension flagged in the
  amendments header.
- Testing (Zach, 2026-11-24): no :5173 testing per job; one test
  once everything is done; per-job gate is `npm test` only. A
  report handed over from Claude Code means the gate ran green.
- Glossary tooltips fold in from FUTURE_FEATURES (pm-guide queue
  line); if the entries are not there, add nothing (PM decision,
  vetoable at the gate).
- Non-creator tooltips surveyed only, not changed (PM decision,
  vetoable — extending the rule beyond the creator is Zach's call).
- Fix-as-you-find-it (Zach, 2026-11-06): same defect in a sibling
  gets fixed in this job and reported.
- Do not guess (Zach, 2026-11-07): if information is needed, ask
  before building. Never invent data — a gap is stated as a gap.
- The 2024 book wins on conflict.
- Creator immersion rule (Zach, 2026-11-23; confirmed and scoped 2026-11-29): the creator is IMMERSIVE — player-facing copy shows the rules the player needs where they are necessary (a spell shows all its rules and specifics in full so the player understands it; rules are important, but only where necessary), and never shows provenance (which book or homebrew source a thing comes from), ruleset labels, or computing language (servers, computers, AI, computing, submission). That language is for testing, not players. Governs every kept tooltip here and the on-page copy in creator round 3. (The provenance half restates Zach's 2026-11-24 rule: source tags are internal metadata only, never player-facing.)

## Report
- §3 format from `claude-code-handoff.md`, plus per-item verdicts
  for the seven items above, the full tooltip inventory (file +
  line, kept / removed / added, with the description or source
  cited for each), the glossary verdict, and the non-creator
  inventory.
- For each kept tooltip, the inventory states whether its text was rewritten to the immersion rule, with before/after for every rewrite.
- Any question for Zach in full plain terms, one per item, with
  what was checked and what is still unclear — including whether
  the rule should extend beyond the creator.
- How to verify: gate command + the exact checks for the one
  final :5173 test (listed, not run in this job).

## Setup — CONFIRMED 2026-11-10 (Zach)
- Claude Code is installed on Zach's PC. Zach couriers this brief
  to Claude Code and carries the report back to Muse.
- Staging is PC-only (Zach, 2026-11-12). Gate = Zach's `npm test`
  on the PC; the :5173 pass is the one final test, not per job.
- Place this brief at `docs/pm/tooltip-rewrite/BRIEF.md`
  in the repo when handing it over. Reports live in
  `docs/pm/reports/`.

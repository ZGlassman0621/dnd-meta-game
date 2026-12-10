# Brief — Creator interface fixes from Zach's test (2026-12-10)

Design source: creator-redesign-2026-12-10.html (couriered with the redesign
brief). Presentation only; no rules/data changes. Story screen is NOT in
scope — Zach has not mocked it up yet; leave the nine-tab layout alone.

## Global
- Review must match the app's dark theme, not light cream. Replace the
  18-line "Still needed" wall with the design's compact blocker banner.
- No "Stage N" anywhere player-facing; use screen names only.
- Origin/Class: remove duplicated title+helper subheading. Origin: remove
  per-step "Still needed before Review" lines.
- Gear & Story: one screen per the design, not three tabs. Appearance:
  remove the repeated "Needed before your character is created; you can
  change it later" under all seven fields (say it once at most).
- Light/dark toggle: extract theme tokens from the design and implement the
  toggle with them.

## Origin
- Collapse the 18 coming-later species into one "18 more species coming
  later" fold-out (visible, disabled, never hidden entirely).
- Mixed Ancestry as a checkbox per design, not pill + explainer.
- Selected species traits/languages/description adjacent to the tiles, not
  below the grid.
- Name & face: portrait as "Add a portrait (optional)", not raw file input;
  first-name copy matches design ("only a first name is needed"), no
  contradictory "Required." Gender options per design.
- Remove extra "Let fate choose" on Ancestry feat step.

## Class
- Fighting-style cards equal row heights, no orphan row.
- Selected cards get the design's "Chosen" mark, not border only; remove
  redundant summary line under grid.
- Header "Saved so far: — · Dwarf" fixed to design copy.
- Cantrip/spell grids get the design's scroll box.

## Past
- Remove Military Rank and Active Duty sections from this screen (keep any
  underlying data; presentation only).
- Sage spell-list picker moves to where the design puts it.
- Shorten intro paragraph to design length.

## Abilities / Skills / Spells
- Skills tab rebuilt per design, not a text dump of grant boxes.
- Non-caster Spells screen per design (not an empty heading page).
- Verify and report gray-out at max picks in Spells list.

## Gear & Story
- Rewrite confusing "Package gold" line in plain terms.
- "What you start with" must not say "place Constitution on Stage 4 first"
  (screen name, and only when actually unplaced).

## Review
- Scores contradiction fixed: if scores show placed, no "Scores are not all
  placed yet".
- Equal card heights; Edit buttons not cramped.

## Process
PC at D:\DnD Meta Game\dnd-meta-game; check out phase-4-hybrid-combat, pull
latest first, confirm version in report. Touched suites only. Report to
docs/pm/reports/creator-interface-fixes-REPORT.md; brief to
docs/pm/creator-interface-fixes/BRIEF.md. Commit and push. Report must
check off every item above individually.

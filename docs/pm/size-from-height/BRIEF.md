# Brief — Derive size from height, remove size picker (2026-12-10)

One step only.

## Rule (Zach, 2026-12-10)
Size is derived from the height the player picks in Gear & Story. The Origin
size picker is removed entirely.
- Height 4 feet 0 inches or shorter = Small.
- Height 4 feet 1 inch or taller = Medium.
- Species with a fixed size keep it; the derived size must agree with it.
  Human is the choice case: height decides.

## Fix
- Remove the size picker from Origin (and anywhere else it appears in the
  creator); no size choice is asked.
- Height choices in Gear & Story stay locked to the species as now.
- Derived size is shown where size is shown (summary rail, Review) and saved
  on the character; it updates if the player changes height before creation.
- Custom/Other typed heights: parse feet/inches and apply the same boundary;
  if it cannot be parsed, fall back to the species' usual size and say so in
  the report.

## Process
PC at D:\DnD Meta Game\dnd-meta-game; check out phase-4-hybrid-combat, pull
latest first, confirm version in report. Touched suites only, plus tests for
the boundary (4'0" Small, 4'1" Medium) and a Human at each. Report to
docs/pm/reports/size-from-height-REPORT.md; brief to
docs/pm/size-from-height/BRIEF.md. Commit and push.

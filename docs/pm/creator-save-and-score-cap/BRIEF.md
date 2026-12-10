# Brief — Creator save error + level-1 score cap (2026-12-10)

Two fixes from Zach's test. Nothing else; layout audit is Zach's, Sunday.

## 1. Save returns 500
Creating a character fails: "Couldn't save: Something went wrong" on Review,
console shows 500 Internal Server Error. Reproduce with a full creator pass
(Aasimar Cleric, City Watch, Manual scores incl. base 18 Wisdom +1 theme,
spells prepared, gear package chosen), find the server error, fix the root
cause. Report must name the actual exception/cause, not just "fixed".
Check whether the score-cap issue below is what triggers it; if so, say so.

## 2. Level-1 final scores cap at 18
Modifiers (theme +2/+1, species, feats) must not raise a level-1 character's
final ability score above 18. Base 18 + modifier = 18, everywhere: Abilities
screen, Review table, saved character, derived modifier. Display should show
the cap plainly where it bites, not a warning that it will be lowered later.

## Process
PC at D:\DnD Meta Game\dnd-meta-game; check out phase-4-hybrid-combat, pull
latest first, confirm version in report. Touched suites only, plus a test
proving base 18 + modifier saves as 18 and creation succeeds end to end.
Report to docs/pm/reports/creator-save-and-score-cap-REPORT.md; brief to
docs/pm/creator-save-and-score-cap/BRIEF.md. Commit and push.

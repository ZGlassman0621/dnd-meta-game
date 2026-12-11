# Brief — Creator fits at 100% (2026-12-10)

One step only. Layout only; no content, rules, or data changes.

## Problem
At 100% browser scale on Zach's screen, the advance (Next) button is just cut
off at the bottom. 90% fits.

## Fix
- The creator screen fits the viewport at 100% on a standard desktop screen:
  the advance button is fully visible without scrolling.
- Prefer reducing vertical spacing/padding and a sticky footer for
  Back/Next over shrinking text to unreadable sizes.
- Content that genuinely exceeds the viewport scrolls in its own area;
  the header, rails, and footer stay in place.
- Verify at 100% at common desktop heights (e.g. 1080p and a shorter laptop
  height) and screenshot both.

## Process
PC at D:\DnD Meta Game\dnd-meta-game; check out phase-4-hybrid-combat, pull
latest first, confirm version in report. Touched suites only. Report to
docs/pm/reports/creator-fit-viewport-REPORT.md; brief to
docs/pm/creator-fit-viewport/BRIEF.md. Commit and push.

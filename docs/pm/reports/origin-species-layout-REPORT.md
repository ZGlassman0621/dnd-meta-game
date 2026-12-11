# Report: Origin species layout (2026-12-10)

## Understanding first

This is a solo D&D 2024 game with an AI Dungeon Master. This job changes only how the first character-creation step, choosing a species, is laid out: the species buttons go across the top, and the description of the chosen species goes underneath at full width, as in the Origin mockup. No content, rules or data change.

**Version pulled:** `phase-4-hybrid-combat` at `da5aead` (app version 1.0.259), already up to date with origin when the job started. This job makes it **1.0.260**.

## Verdict

**BUILT + GREEN** on the touched suites. The full `npm test` was not run, per the brief ("Touched suites only").

## Before and after

All at 1440 px wide, Aasimar selected.

| Before | After |
|---|---|
| ![Before: tiles in two columns, detail panel beside them](../origin-species-layout/screenshots/before-species.png) | ![After: five tiles across, detail card underneath](../origin-species-layout/screenshots/after-species.png) |

One trait hidden and the "18 more species coming later" fold-out open:

![After, with a trait hidden and the fold-out open](../origin-species-layout/screenshots/after-species-hidden-and-foldout.png)

Narrow (phone-width) window: [after-species-narrow.png](../origin-species-layout/screenshots/after-species-narrow.png)

## What was built

- Species tiles run across the full width, five to a row. In a narrow window they drop to two.
- The Mixed Ancestry checkbox sits under the tiles on the left, and "18 more species coming later" on the right. Opened, the fold-out takes its own full row.
- The chosen species' card sits underneath at full width: name on the left, size and speed (and variant count, when there is one) on the right, then the description and traits.
- Each trait that has rules text has **Hide** / **Show** at the right of its row, replacing the small triangle.
- The left rail and right summary rail are unchanged.

## Where it differs from the mockup

All of these come from keeping the existing content:

- **Darkvision has no Hide control.** It is a single line with no text underneath to hide.
- **Languages** (and, for species that have them, ability increases) still show as rows above the traits. The mockup leaves them out.
- The **"?" help buttons** and spell descriptions under some traits are still there.
- The facts line does not say "no variants" for a species without any, as before.
- "18 more species coming later" keeps its triangle so it still reads as something that opens.
- The **Size** choice (shown for species such as Aasimar) and other follow-up choices are now below the detail card.

## Files changed

Commit `6b0fd5886ff3fabbdf76e98c50c187e9c3b0faa0`. No migrations.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 77136 | `e556d01cc784ea0e89c530c97e6fe8e04c9fb8f211860c724cf6254e8d08cd8a` |
| `client/src/styles/creator-redesign.css` | edited | 25850 | `42f516361cff024dbcb7f9fc1256f75749f8eefae36c567fe91ff278f0a25ddb` |
| `tests/creator-next-stage1-origin.test.js` | edited | 21165 | `e429c70f23043786ef111cbc92e1c81b89bf13d7f1b093d82b2b286737f641be` |
| `package.json` | version only | 1754 | `f3f6f039886981643d3ba0bd791b2af81b3a73548f2d420f97789ff0fe55437d` |
| `client/package.json` | version only | 427 | `e1288b19b8ea8d340736d8e26a44195b56d9a7427da5d147384fa6cd1aa1caeb` |
| `docs/pm/origin-species-layout/BRIEF.md` | new | 1135 | `cc9a2b577d3e35f51925d2751e1513f1d27d19d66d60530febf343abe0b61bed` |

Also new: four screenshots in `docs/pm/origin-species-layout/screenshots/`.

## Test results

The 14 test files that cover the species screen or its stylesheet were each run with `npm test <name>`. All 14 passed, with no failures.

| Test file | Result |
|---|---|
| creator-next-stage1-origin | 209/209 (see note) |
| creator-next-stage1-mixed-ancestry | 121/121 |
| creator-gaps-batch | 642/642 |
| creator-polish-round-2 | 97/97 |
| unhook-old-creators | 88/88 |
| creation-lock | 59/59 |
| creator-polish | 52/52 |
| review-text | 20/20 |
| creator-round-3, creator-test-notes-1-client, creator-test-notes-2-client, feat-addition-14, mvp-species-scope, tooltip-rewrite | pass (the runner reports no assertion count for these) |

Note: `creator-next-stage1-origin` hit the known Windows native crash once; the runner retried it and the retry passed. It has two new checks: the card is stacked under the tiles, and the tiles are five across.

The client build (`vite build`) succeeded, with its existing large-chunk warning.

Measured in the browser at 1440 px: 5 tiles in the first row, tiles and card both 875 px wide, no sideways scrolling. At 390 px: 2 tiles per row.

## How to check it on :5173

1. Open http://localhost:5173 and start a new character.
2. On Origin → Species, click **Aasimar**. Five tiles should be across the top, with the Aasimar card underneath.
3. Click **Hide** on Celestial Resistance, then **Show**.
4. Click **18 more species coming later**.

## Cost and usage

Not measured; this session cannot see it.

## What was not done / still open

- Full `npm test` not run (brief: touched suites only).
- `CLAUDE.md` and `docs/pm/HANDOFF.md` still give the repo path as `E:\`; this job was done in `D:\DnD Meta Game\dnd-meta-game`. Left alone as outside this job.

## Decisions made (reversible)

- **Version bumped to 1.0.260**, following the one-bump-per-job rule. Reversal: two lines.
- **Hide/Show applies to the species card only.** The Variant screen keeps its triangles, since the brief rules out other screens. Reversal or extension: a few lines of CSS.

## Anything needing Zach's decision

Only the gate.

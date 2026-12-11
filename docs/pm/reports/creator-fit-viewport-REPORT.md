# Report: Creator fits at 100% (2026-12-10)

## Understanding first

This is a solo D&D 2024 game with an AI Dungeon Master. At 100% browser zoom, the Next button in character creation was cut off at the bottom of the screen. This job changes layout only, so the button is always visible without scrolling.

**Version pulled:** `phase-4-hybrid-combat` at `92d89e7` (app version 1.0.262), up to date with origin. This job makes it **1.0.263**.

## Verdict

**BUILT + GREEN** on the touched suites. The full `npm test` was not run, per the brief.

## What was built

- The creator is now exactly the height of the browser window. The top bar, the left and right rails, and the Back / Next bar stay where they are. Only the middle scrolls, and only when there is more than fits.
- On Review, **Create character** is pinned just above Back, so it is always in view too. A "couldn't save" message appears next to the button.
- Moving to another screen starts it at the top.
- Removed an empty 48 px band under the top bar (a site-wide style was leaking into the creator), and tightened some padding. **No text was made smaller.**
- Narrow, phone-width windows scroll as a whole page, as before.

## Screenshots at 100%

1920 × 960 is a 1080p screen minus the browser's own bars. 1366 × 650 is a short laptop.

### 1080p

Before (Next is about two screens further down):

![Before at 1920 by 960](../creator-fit-viewport/screenshots/before-1920x960-origin-species.png)

After:

![After at 1920 by 960](../creator-fit-viewport/screenshots/after-1920x960-origin-species.png)

![After, Gear & Story](../creator-fit-viewport/screenshots/after-1920x960-gear.png)

![After, Review](../creator-fit-viewport/screenshots/after-1920x960-review.png)

### Short laptop

Before:

![Before at 1366 by 650](../creator-fit-viewport/screenshots/before-1366x650-origin-species.png)

After:

![After at 1366 by 650](../creator-fit-viewport/screenshots/after-1366x650-origin-species.png)

After, with the middle scrolled to the end:

![After, scrolled](../creator-fit-viewport/screenshots/after-1366x650-origin-species-scrolled.png)

![After, Review](../creator-fit-viewport/screenshots/after-1366x650-review.png)

## Measured in the browser

Ten screens at both sizes: Origin (Species, Homeland, Name & face, Ancestry feat), Class, Past, Abilities, Spells, Gear & Story, Review. A Human Wizard with little else filled in.

- The advance button was fully visible on **all 10 at both sizes**, both on arrival and after scrolling to the end.
- The page itself never scrolled, and nothing scrolled sideways.
- Moving on from the bottom of a screen landed at the top of the next.
- Before the change, not counting Review (not measured then), the button was off screen on arrival on 8 of the other 9 screens at 1366 × 650, and on 6 of 9 at 1920 × 960.

## Test results

All 20 test files that read the changed files passed, run with `npm test <name>`.

| Suite | Result |
|---|---|
| creator-next-stage4 | 654/654 |
| creator-gaps-batch | 642/642 |
| creator-next-stage1-origin | 209/209 |
| creator-next-stage5 | 176/176 |
| story-starters | 144/144 |
| creator-polish-round-2 | 94/94 |
| unhook-old-creators | 88/88 |
| creation-solidification | 86/86 |
| size-from-height | 63/63 |
| creation-lock (see note) | 59/59 |
| species-registry | 52/52 |
| review-text | 20/20 |
| creator-scores-above-18-save | 19/19 |
| creator-next-stage3, creator-next-stage6, creator-test-notes-1-client, creator-test-notes-2-client, fresh-create-blank, stage2-validation-wiring, tooltip-rewrite | pass (no assertion count reported) |

Note: `creation-lock` hit the known Windows native crash once and passed on the runner's automatic retry. `creator-test-notes-1-client` has one new check, that moving between screens also resets the middle scroll area.

The client build succeeded.

## How to check it on :5173

1. Set the browser to 100% zoom and start a new character.
2. Pick **Human**. Next should be visible without scrolling.
3. Scroll over the middle. Only the middle moves.
4. Click **Review**. Create character should be visible.

## Files changed

Commit `6c6210b9aa64ac2a64be4e9beea6efdb63101aa8`. No migrations. No content, rules or data changes.

| File | Bytes | SHA-256 |
|---|---|---|
| `client/src/styles/creator-redesign.css` | 28586 | `a1c499b2b2e9419ae2af217c9b44da3c6e9cfa71af5f3f207cb58a435c9c5355` |
| `client/src/components/creator-next/CreatorNextShell.jsx` (scroll reset) | 25851 | `f7940ebfc6ce326a828101cdc56eaa33361f302381d5d8703338b892ba6b3d8c` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` (wrapper around Create) | 57362 | `27f4f68214497811f4a690ecc1f5b865d7ed9dde5ddfaf0e90807d9b6932d9f1` |
| `tests/creator-test-notes-1-client.test.js` | 21690 | `9bdeebc35a55478b94dd6d3e0514a5237b259d9f23cbfedfaf11ab6009b93938` |
| `package.json` (version) | 1754 | `3110e7aa2c93dc8027da0560a731e184449d64df280331307fd91b6499eb4127` |
| `client/package.json` (version) | 427 | `4311cfe753377db1910a7bb18725beae7b38197da600e4739b96e3ac424976b9` |
| `docs/pm/creator-fit-viewport/BRIEF.md` (new) | 990 | `de71c8081ae05ff110aec244b3a18d064cf4f189d09d90be2d13d224506e4e08` |

Also new: eight screenshots in `docs/pm/creator-fit-viewport/screenshots/`.

## Cost and usage

Not measured; this session cannot see it.

## What was not done / still open

- Full `npm test` not run (brief: touched suites only).
- Checked in headless Edge at the two sizes above, not on Zach's own monitor.

## Decisions made (reversible)

- **Review's Create button is pinned too**, since it is the advance button on that screen. On a short laptop, it and Back together take about a fifth of the height. Reversal: one CSS rule.
- **The pinned layout applies to windows wider than 900 px and at least 480 px tall.** Anything smaller scrolls as before.
- **Version bumped to 1.0.263.**

## Anything needing Zach's decision

Only the gate.

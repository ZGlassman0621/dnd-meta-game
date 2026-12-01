# Report — ai-behavior-flag-fix: the app loads again

## Understanding

This is a solo D&D 2024 game with a local AI Dungeon Master, played in the browser. The last merged job hid a developer button ("AI Behavior") from players behind an on/off switch. Two screens check that switch, but neither was told where to find it, so the app crashed as it started and showed only a blue background. This job connects both screens to the switch, keeps the button hidden, looks for other mistakes of the same kind, and adds a cheap check so it can't slip through again.

**Where the live code differs from the brief** (neither point blocked the job):

- The brief names one broken place (`HomeFlow.jsx:272`). There were **two**. `App.jsx:338` used the same switch the same way. It would have crashed as soon as a character was picked, after the first crash was fixed.
- The brief asks for the flag to be defined in its proper home. It **was already defined** there (`client/src/config/mvpFeatures.js:39`, set to `false`). Only the two imports were missing.

The handoff doc says the builder runs the full `npm test`. This brief and Zach's instructions say targeted suites only, with Zach running the full gate. I followed the brief.

## Verdict

**BUILT + GREEN** on the targeted suites and the client build. The full suite was not run. Not gated.

## Files changed

Code commit `4b5483b` (`4b5483bf1af4ec7f633d20609189f5b0a62f1a63`), branch `phase-4-hybrid-combat`, repo `E:\DnD Meta Game\dnd-meta-game`. This report is in the commit after it. No migrations. No server code changed.

Sizes and SHA-256 are of the committed content.

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| `client/src/App.jsx` | edited (+1 line) | 30909 | `d51c5467b3e521c945479ea3314eda81b8b22de814ab08e92e152658adeec0fc` |
| `client/src/components/creator/HomeFlow.jsx` | edited (+1 line) | 15708 | `cd3042a2f21090359bbc49c7ce404f90470c8552469c9d3769d3501df70eb4ae` |
| `package.json` | edited (version 1.0.239) | 1710 | `09e99ae1ac1b0fcc792af4f96901e498d649148ea1b11c13e61a6627738589f5` |
| `client/package.json` | edited (version 1.0.239) | 427 | `12f3083b9294fa7f6ba2e96a234228c3bb69548d206ba097b5ee1bc92ae56330` |
| `tests/client-load-guard.test.js` | new | 4465 | `5e19f0f0ee409e9941b27fc77aa8b9179f7876f7375e569027bb47d5083c2080` |
| `docs/pm/ai-behavior-flag-fix/BRIEF.md` | new (the brief) | 3384 | `3d43884ceebaf78410ba866921482a6c38eb4d24413a638c927ec6f459f9cf38` |

## What was built (in play)

The game opens to the character roster again, and picking a character opens that character's main screen. The AI Behavior button stays hidden in both places. Nothing else changes, including all wording.

## Where the flag lives, and why

`client/src/config/mvpFeatures.js`, as `export const AI_BEHAVIOR_ENABLED = false`. It is the only file in `client/src/config/`, it is where client on/off switches for screens are kept (`PRELUDE_ENABLED` is its neighbour), and the merged job had already put the flag there. Its value is unchanged.

## Audit list

All of `client/` was searched, leaving out installed packages and build output.

| Flag | Where | Resolves? |
|---|---|---|
| `AI_BEHAVIOR_ENABLED` | `config/mvpFeatures.js:39` | definition (`false`) |
| `AI_BEHAVIOR_ENABLED` | `App.jsx`, button in the character screen's top bar (was line 338) | **was broken**; now imported |
| `AI_BEHAVIOR_ENABLED` | `components/creator/HomeFlow.jsx`, roster top bar (was line 272) | **was broken**; now imported |
| `PRELUDE_ENABLED` | `config/mvpFeatures.js:32` | definition (`false`). Nothing in the client reads it, as its own comment says. It predates the merged job. `tests/unhook-old-creators.test.js:43` names it in a list of words that must not appear. |

`AI_BEHAVIOR_ENABLED` is the only flag the merged job added.

The AI Behavior page itself is still in both files. With the button hidden, nothing opens it. The merged job intended this.

## Sibling check: mechanism and results

**Mechanism:** the project's installed ESLint (version 10.0.1) with its `no-undef` rule, run over **all 103** `.js`/`.jsx` files in `client/src`. That is wider than the 34 script files the merged job touched. Browser built-ins such as `window` are listed as known names. Comments that switch lint rules off are ignored, so none can hide a problem.

- **First run:** four files could not be read, because of a newer import syntax the scan was not set up for. An unread file is not checked, so I fixed the scan's setting. All 103 files were then read.
- **Result on the old code:** exactly 2 undefined names, the two `AI_BEHAVIOR_ENABLED` uses above. **No other sibling was found.**
- **Missing screen pieces:** a throwaway test confirmed the scan also reports a screen component that is used but never imported.
- **Used too early:** I also ran `no-use-before-define`, set to report only names used before they exist in the same block, which crashes in a similar way. It found nothing extra.
- **Limits:** this finds names that don't exist. It does not find other runtime errors, such as reading a field from empty data. The merged job's `.json` data files are not linted; the build reads them.

## Test results

Targeted runs only, each through `npm test <name>`:

| Run | Files green | Assertions passed / failed |
|---|---|---|
| `client-load-guard` (new) | 1/1 | 4 / 0 |
| `creator-next-stage6` | 2/2 | 370 / 0 |
| `s1-campaign-gate` | 1/1 | 52 / 0 |
| `unhook-old-creators` | 1/1 | 88 / 0 |
| `fresh-create-blank` | 1/1 | passed (prints no count) |
| `creation-lock` | 1/1 | 59 / 0 |
| `creator-test-notes` | 8/8 | 339 / 0 (two of the files print no count) |
| `mvp-class-scope` | 1/1 | passed (prints no count) |
| `gray-out-client` | 1/1 | 35 / 0 |
| `rest-consolidation-client` | 1/1 | 42 / 0 |

The first five runs are the new guard plus every suite whose text names `App.jsx`, `HomeFlow` or the flag file. The rest are nearby client suites.

- `cd client && npx vite build`: succeeded (158 modules; the only warning is the chunk-size notice).
- `npx eslint tests/client-load-guard.test.js`: clean.

## The guard against recurrence

`tests/client-load-guard.test.js` is a normal test file, so the full `npm test` now includes it. It uses tools already installed and needs `client/node_modules`, but no database or network. It ran in about 1.4 seconds. It checks two things:

1. **Undefined names** in every client script file (the scan above). A file that can't be read also fails it.
2. **The first draw of `HomeFlow`:** it really builds and renders the component without a browser, checks the roster bar appears and checks the AI Behavior button does not.

**What it does not cover:** anything after that first draw (loading data, clicks, other screens). For those, only the undefined-name scan applies.

**Proof it catches this bug:** with the two original files put back temporarily, the guard failed (1 passed, 2 failed). It reported both line numbers and `ReferenceError: AI_BEHAVIOR_ENABLED is not defined`. On the same old files, `vite build` still **succeeded**, which is why the merged job's build did not catch it. With the fix restored: 4/0.

## How I verified the screen draws

1. The guard's render of `HomeFlow` (above).
2. A one-off check, not required by the brief and not committed, using the built app in headless Microsoft Edge. A temporary stand-in answered the app's data requests with one made-up character, so the game server and database were not used.
   - **Old build:** blank page, with `ReferenceError: AI_BEHAVIOR_ENABLED is not defined`.
   - **Fixed build:** the roster appeared. Clicking the character opened its main screen, covering the `App.jsx` spot. No script errors were recorded, and neither screen's text showed an AI Behavior button.

This is not the :5173 check. It did not use real data, and it visited only those two screens.

## Cost and usage

I can't measure this session's cost or the usage left against the $30/month cap from inside the session.

## Not done / still open

- Full `npm test`: not run, as the brief directs. It is Zach's gate.
- :5173 check: not done, as the brief directs.
- Screens other than the roster and the character's main screen were not opened in a browser.

## Decisions made (reversible, for veto)

1. **Added both guard checks as one test file** inside the normal suite. To reverse: delete the file.
2. **The guard lists the browser built-in names itself** rather than installing a package for them. New code that uses an unlisted built-in will turn the guard red, and the fix is to add that name to the list. To reverse: install the `globals` package and replace the list (small).
3. **Left the project's lint settings unchanged.** `npm run lint` still covers only the server, and the client scan lives in the test. To reverse: add a client section to `eslint.config.js` (small).
4. **Version bumped to 1.0.239**, following the project's one-bump-per-job rule. To reverse: change two lines.

## Needs Zach's decision

Only the gate.

## How to verify

1. In `E:\DnD Meta Game\dnd-meta-game`, pull the branch and run `npm test`. `client-load-guard.test.js` should show 4/4.
2. Run `npm run dev` and open http://localhost:5173. Reload the page if it was already open.
3. The character roster should appear, with no AI Behavior button in the top bar.
4. Click a character. Its main screen should open, with "Your characters" and "Settings" in the top bar and no AI Behavior button.
5. In the browser console, there should be no `ReferenceError`.

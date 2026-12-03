# Report — creator-dm-fields-pointbuy: creator fields reach the DM, and Point Buy can't lock up

## Understanding

This is a solo D&D 2024 game with an AI Dungeon Master: the player builds one character, then plays an ongoing campaign. This job fixes two creator promises. A player who switches to Point Buy carrying scores that cost more than 27 points must be able to lower their way back under budget, and see how far over they are. And five things a player can write (allies, enemies, organizations, other notes, build) must reach the Dungeon Master in regular play, whole.

Both findings in the brief were confirmed in the code before editing.

Three places where the live situation differed from the brief or the handoff:

1. **`light-and-components` had not landed.** The brief says this job starts only after it is built and pushed. I found no report for it, no mention of it in the docs, and GitHub's branch was still at `eabe7c2`. I asked Zach, who chose to build this job now (2026-12-03). **`light-and-components` now has to be built on top of this work, and version 1.0.247 is taken.**
2. **There were uncommitted edits on the Mac** (a fix for the Region field's doubled help line, a bump to 1.0.246, and a `package-lock.json` sync). On Zach's choice they were committed first, on their own.
3. **`docs/pm/HANDOFF.md` still says the PC is the only working copy.** The brief (newer) says the Mac is the working copy until December 9, and I followed the brief. I did not edit the handoff.

## Verdict

**BUILT, touched suites GREEN.** The full gate has not been run; it is Zach's to run on the Mac.

## What was built (in play)

- **Point Buy:** lowering a score is always accepted. Raising one is accepted only if the total stays at 27 or under. Nothing is reset when you switch in. While over, the line reads, for example, "27 points over the budget of 27. Lower scores to get back within it." At or under budget it reads "N of 27 points left." as before.
- **The DM:** Allies, Enemies, Organizations, Other notes and Build are in the character block when filled in, and absent when blank. Nothing is capped, trimmed or summarized (only blank space at the very start and end of a field is dropped).
- **Labels:** the old "Build: height, weight" line is now separate "Height:" and "Weight:" lines. "Build:" is the player's own description.
- **When the DM sees an edit:** the DM prompt is written when a session starts, so a change to these fields takes effect from the next session started.

## Prompt length (brief item 4)

Measured with a level 1 test character whose other story fields are one short sentence each, and no campaign content in the prompt. The five fields were filled with 300, 400, 500, 500 and 400 characters (2,100 in all). Token figures are estimates at 4 characters per token, the game's own rule.

| | Before | After | Added |
|---|---|---|---|
| Character block, characters | 811 | 2,988 | 2,177 (about 540 tokens) |
| Whole DM prompt, characters | 57,229 | 59,406 | 2,177 |
| Whole DM prompt, estimated tokens | about 14,300 | about 14,850 | about 540 |

For this example the added text is under 1% of the 65,536-token window the local model is given. A real campaign prompt is larger than this bare one.

**No cap was added, and I do not think one is needed now.** The limit to know about: every 4,000 characters a player writes costs about 1,000 tokens on every turn. A very large paste (tens of thousands of characters) would crowd the window, and if a request overflows it, the local model software drops the **start** of the prompt, where the DM's rules are, without an error. The game logs a warning when a prompt gets large (60,000 estimated tokens) but does not block or shorten it. This was already true of Backstory.

## Files changed

Commit `bc299ca` (this job), branch `phase-4-hybrid-combat`, Mac path `/Users/zach/Documents/DnD Meta Game`. No migrations, no storage changes.

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/dmPromptBuilder.js` | edited | 202021 | `29ab5e238b760ba4d3cfb73acd8baa16a745e9a1768c1adcac08402723762ce9` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 71039 | `a94c71871933372a40fd0db6ca382cb5e4c9c3a44d8bf55645c9e3293ca0fc61` |
| `tests/dm-prompt-builder.test.js` | edited | 20202 | `def426d7f240ac552ef7b492b4558b6600b8f8d1159ee0fd1c5e6e1cff17d06a` |
| `tests/creator-next-stage4.test.js` | edited | 93897 | `fb9b988a18e94e9e67d5558ceef537815f575e0ba314d3c7195b983d9daa1a55` |
| `package.json` | edited | 1710 | `f3491544bd5b9572e8a8ead5a8e94df6f6fa53dd7ed1ef20828f2fc13e9b5bbf` |
| `client/package.json` | edited | 427 | `27f4eef805a9f83176de95162336223eb7858af2517e3fbdf183e3994ddd4900` |

Commit `df14429` (the earlier Region fix, 1.0.246), which also touched the two `package.json` files above:

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 80691 | `e4fc0d007ba3589313131c9222c4b927da6622a38e368f81fc75dadcb0320461` |
| `package-lock.json` | edited | 101613 | `44ce474f3404c43a47ecf7546cd9fdd79d7d307a259d5efec89f16048e58e735` |

## Test results

Only the suites this job touches or that import the changed files were run, per the brief. All passed.

- `dm-prompt-builder`: green. This file's count is not picked up by the runner's total. Run against the old prompt builder, the new checks failed (47 passed, 14 failed, of 61), so they do detect the gap.
- `creator-next-stage4`: 654 passed, 0 failed.
- `creator-next-stage6-commit`: 375 passed, 0 failed. `creator-next-stage6`: green (its count is not picked up by the runner's total).
- Every other `*.test.js` file that refers to `dmPromptBuilder` or the Stage 4 component was run one by one before the final comment-only tidy in `dmPromptBuilder.js`: all green. `creator-next-stage1`, `-stage5`, `-stage6` and `faction-standing-prompt` were re-run after it: all green.
- Client build (`npx vite build`): succeeded.
- `npm run lint` reports 402 problems across `server/`. The four it reported in `dmPromptBuilder.js` when checked are on lines this job did not change.

What the new tests cover:

- All five fields, each about 4,800 characters with a marker at the end, appear whole and once.
- With the five fields missing, null, empty or only spaces, none of the five labels appears.
- Alignment, faith, lifestyle, age, appearance, personality, ideals, bonds, flaws and backstory still appear.
- Point Buy from six 15s: lower accepted, lower again accepted, raise refused while over; raise past 27 refused; the wording at 54, 28, 27 and 0 spent.
- Existing checks still pass: a 27-point build is accepted by the server and a 29-point one refused.

### Reproduced in a browser

Headless Chrome, separate port, throwaway database (the running dev server and its data were not used). Six 15s typed under Manual, then Point Buy:

| | Before (`df14429`) | After |
|---|---|---|
| On switching | "-27 of 27 points left." | "27 points over the budget of 27. …" |
| Lower Strength | refused, stays 15 | 14, "25 points over" |
| Lower again | refused, stays 15 | 13, "23 points over" |
| Raise while over | button disabled | button disabled |
| Keep lowering | stuck at six 15s | reaches 8, 8, 8, 15, 15, 15: "0 of 27 points left." |

The server log in that run prints "Turso cloud"; that label only means a database address was set, and the address was a local temporary file.

## Not done / still open

- Full `npm test` gate: not run.
- No live-model check that the DM actually uses the new details in its narration.
- The new DM lines were verified by building the prompt directly, not by starting a session in the browser. Session start loads the whole character row and passes it to that builder (`server/routes/dmSession.js`, lines 578 and 1144).

## Decisions made (reversible, for veto)

- **Height and Weight became two lines** so "Build" has one meaning. Reversal: a few lines.
- **Order:** Build sits after Height and Weight; Organizations, Allies and Enemies after Flaws; Other notes after Backstory. Reversal: trivial.
- **Over-budget wording** as quoted above. Reversal: one string.
- **Saving while over budget is unchanged.** From reading the code (not tried in the browser): pressing Continue on Stage 4 while over 27 is still refused by the server's existing check, with its error shown. The player can now lower the scores and continue.

## Needs Zach's decision

- The gate itself. No other question.

## Cost and usage

Not measurable from inside this session.

## How to verify

1. On the Mac, `phase-4-hybrid-combat`: `npm test`.
2. At :5173, Create New Character, stage 04. Choose Manual, enter 15 in all six, choose Point Buy. Expect "27 points over". Lower Strength twice (both accepted); the + buttons stay disabled while over.
3. Keep lowering until the line reads "points left".
4. For the DM: fill the five fields on a character in a campaign, start a new session, and ask the DM about one of the named allies or enemies. This one depends on the model, so the test in `tests/dm-prompt-builder.test.js` is the firm evidence.

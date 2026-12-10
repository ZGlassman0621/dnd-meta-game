# Report — creator save error + level-1 score cap (2026-12-10)

Brief: `docs/pm/creator-save-and-score-cap/BRIEF.md`.

**Started from:** `phase-4-hybrid-combat` at `c703ab8`, version **1.0.256**, up to date with origin after fetch and pull. `main` was not used.
**Shipped as:** version **1.0.257**, commit `6abd3c1`.

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master. This job fixes two things from Zach's character-creator test: saving failed with a 500 error, and a level-1 character could end up with an ability score above 18.

## Verdict

BUILT + GREEN on the touched suites. The full suite was not run, per the brief.

**One step for you:** stop `npm run dev` and start it again. The main fix is in how the server is started, so it does not take effect until then.

## 1. The save error

### Cause

**The game server restarted itself while the creator was talking to it.** The dev server ran with `node --watch`, which is meant to restart it when code is edited. On Windows it also restarts when a code file is only **read** (Windows records the time of the read, and the watcher counts that as a change).

While the server is restarting, nothing answers. The dev proxy then returns `500 Internal Server Error` with an empty body, and the creator, finding no message in it, shows "Something went wrong".

The underlying error is the proxy's `ECONNREFUSED` (connection refused). There is no exception inside the game's own code.

**The score cap did not cause it.** A full pass with Wisdom 19 saved and created successfully before any change.

### Evidence

| What | Result |
|---|---|
| Scratch program under `node --watch`; changed only a file's last-read time, contents untouched | It restarted twice |
| A save sent through the dev proxy with the server down | `HTTP/1.1 500 Internal Server Error`, empty body |
| Your server process | Restarted at 5:30:57 PM. Your draft was first saved at 5:30:56. No code file had been edited since the server was started at 4:49 |
| Every server error written by the game itself | Carries its own text ("Failed to …"), so it cannot produce "Something went wrong" |

**What is inferred, not seen:** I could not read your terminal, so I did not see your failed request itself. The cause is reproduced and the timing matches. I do not know what read the files at 5:30.

### A second bug: the message stayed on screen

On the Class, Past, Abilities and Gear screens, a save error was never cleared after a later save worked. One failed save followed you all the way to Review. It now clears when you press Next or change screens.

### Fix

`npm run server` (and so `npm run dev`) now starts the server without `--watch`.

## 2. Level-1 scores stop at 18

| Where | What you see now |
|---|---|
| Abilities screen | Wisdom base 18 with +1 theme shows **18**, modifier +4, with "18 is the most a score can be at level 1." The red warning is gone. |
| Review | Table reads 18, +1, **18 (level-1 max)**, +4. The "clamped" notes are gone. |
| Saved character | 18, even if an older draft or an old browser tab sends 19. |
| Hit points, armor class | Worked out from the capped score. |

Before this, Review showed 18 but the character was saved with 19.

No feat in the creator adds to an ability score today; the cap is on the final total, so one that did would be capped too. Characters above level 1 are not capped. The rule's source is the brief; the creator already stated it on screen.

## Test results

- New test `tests/creator-score-cap-save.test.js`: **22/22**. It runs your pass (Aasimar Cleric, City Watch, Manual, base Wisdom 18, spells prepared, gear package) from draft to created character and checks the saved Wisdom is 18. It also covers a sent 19 and a draft already stored with 19.
- All 75 test files touching the changed code pass (7,104 assertions in the files that print a count). In the final run the new test was retried once after the known Windows native crash and passed.
- One old test expected a level-1 Charisma of 20 to be accepted. It now expects 18 to pass and 20 to be refused.
- Client build succeeds.
- Browser check on a scratch server and database: opened a draft, viewed Abilities and Review, pressed Create. The request returned 200 and the saved Wisdom is 18.

## Files changed

No migrations.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `package.json` | edited | 1754 | `07b4f858210cd6bc6434e9e107b38d1bf38c9371455c722e59ee19cfc1771e9f` |
| `client/package.json` | edited | 427 | `b3a580ecd7bcc2396d0d0d1562dd0e93f662c06acb5a6d47abed63aa571be330` |
| `README.md` | edited | 4215 | `35637f7ede598a4fe86215adb2d47ee786603e2a31f907d4b65ccf012b22d9e7` |
| `server/routes/character.js` | edited | 469150 | `8aea687f8cc98ae5ab89481db0d679b9ce6de26f00497259e75fb9b9e7f778b9` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 25217 | `d591eeebfe40695ec7382d6bd377d7d3577c36c22e2ee4dd3979375cb8c29a1d` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 68440 | `aab683282ff78890c9c818fc52e6a1c23820e86ee011c541694e8b7d72dffdb6` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 56679 | `f2c7985b8e6b3cc6324f82a87dabe0c9eb840e6f60c04bcc812cda67c067768d` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 57377 | `275e7aa5e82dc231ed7cb583b6b66886445f9badd99ce692a92e1adfd0811efc` |
| `tests/creator-next-stage4.test.js` | edited | 94820 | `493bac14d88fc8397b7adc53dca3347c82c43c291312e48b88121c72068276da` |
| `tests/creator-score-cap-save.test.js` | new | 9420 | `4120081a89ef20344db5619e4dbfb0cf2c9622de017a4e73d87671e1264d6ddc` |
| `docs/pm/creator-save-and-score-cap/BRIEF.md` | new | 1327 | `9dd772840032d14a3d4622f009d6b3adfbaf0f87a715e5ff1a50b580a3ab1aa1` |

PC repo: `D:\DnD Meta Game\dnd-meta-game`. (`CLAUDE.md` and `HANDOFF.md` still say `E:`.)

## Not done / still open

- Layout, left for your audit as the brief says.
- Your unfinished draft "Zach Bilian" is still in your database; I worked on a copy. It has no size saved and no class skills saved, so expect to pick those. Its Wisdom 19 becomes 18 when saved.

## Decisions made (for veto)

1. **The server no longer restarts itself when code changes.** After pulling new work, stop `npm run dev` and start it again. The old behaviour is available as `npm run server:watch`. To reverse: one line in `package.json`.

## Needs Zach's decision

Nothing beyond the gate.

## Cost and usage

Not measurable from this session.

## How to verify

1. In `D:\DnD Meta Game\dnd-meta-game`, stop `npm run dev` (Ctrl+C) and run it again.
2. At `localhost:5173`, make an Aasimar Cleric with the City Watch theme. On Abilities choose Manual and set Wisdom to 18.
3. Wisdom should show 18 with "18 is the most a score can be at level 1."
4. Finish the creator. Review should show **18 (level-1 max)**, and Create character should succeed.
5. Gate: `npm test creator-score-cap` for the new test, or `npm test` for everything.

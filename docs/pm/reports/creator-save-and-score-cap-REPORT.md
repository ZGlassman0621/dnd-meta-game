# Report — creator save error + ability scores above 18 (2026-12-10)

Brief: `docs/pm/creator-save-and-score-cap/BRIEF.md`.

**Started from:** `phase-4-hybrid-combat` at `c703ab8`, version **1.0.256**, up to date with origin after fetch and pull. `main` was not used.
**Shipped as:** version **1.0.259**, commit `878c749`. Two corrections from Zach after the first build (1.0.257): bonuses can push a score past 18 (1.0.258), and there is no maximum after creation (1.0.259).

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master. This job fixes two things from Zach's character-creator test: saving failed with a 500 error, and ability scores above 18 were handled wrongly.

**The brief's item 2 is overruled.** It asked for level-1 scores to stop at 18. Zach, 2026-12-10, after the first build: "base 18 Wisdom +1 should save as a 19. Base 18 Wisdom with a +4 should save as a 22. Modifiers can push it past 18."

## Verdict

BUILT + GREEN on the touched suites. The full suite was not run, per the brief.

**One step for you:** stop `npm run dev` and start it again. The main fix is in how the server is started, so it does not take effect until then.

## 1. The save error

### Cause

**The game server restarted itself while the creator was talking to it.** The dev server ran with `node --watch`, which is meant to restart it when code is edited. On Windows it also restarts when a code file is only **read** (Windows records the time of the read, and the watcher counts that as a change).

While the server is restarting, nothing answers. The dev proxy then returns `500 Internal Server Error` with an empty body, and the creator, finding no message in it, shows "Something went wrong".

The underlying error is the proxy's `ECONNREFUSED` (connection refused). There is no exception inside the game's own code.

**Scores above 18 did not cause it.** A full pass with Wisdom 19 saved and created successfully before any change.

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

## 2. Bonuses can take a score above 18

Only the **base** score tops out at 18. Bonuses are added on top, with no cap on the total.

| Where | What you see now |
|---|---|
| Abilities screen | Wisdom base 18 with +1 theme shows **19**. The red "over the cap" warning is gone. The help tip reads "A base score runs from 3 to 18. Bonuses are added on top and can take the total above 18." |
| Review | Shows 19. Before this job it showed 18, while the character was saved with 19. |
| Saved character | 19. Base 18 with +4 is 22. |
| Level-up | **No maximum.** An increase adds in full: a 22 raised by 2 is 24. A feat's +1 does the same. Applies to your character and companions. |

**This is homebrew** (Zach, 2026-12-10: "Modifiers have to take the ability to the proper level. Don't block it. Block the base from going above 18 in character creation"). The 2024 book stops level-up increases and General feats at 20, and Epic Boons at 30. The code is marked `HOMEBREW`; it has no registry ID or feature flag yet.

## Test results

- `tests/creator-scores-above-18-save.test.js`: **19/19**. Your pass from draft to created character saves Wisdom 19; 18 + 4 works out to 22; creation refuses a base of 19; a level-up takes Strength 20 to 21 and Wisdom 22 to 23.
- All test files touching the changed code pass. One old test expected a feat's +1 to stop at 20; it now expects 21.
- Old tests that expected a score to be lowered to 18 on Review now expect the full total.
- Client build succeeds.
- The browser check was done on 1.0.257 and not repeated. The level-up and companion screens were not checked in a browser; companion level-up has no new test.

## Files changed

No migrations.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `README.md` | edited | 4215 | `35637f7ede598a4fe86215adb2d47ee786603e2a31f907d4b65ccf012b22d9e7` |
| `client/package.json` | edited | 427 | `39709291525a3621aac87fc4d1f56eba44465086552aba00db1fa0a53351e218` |
| `client/src/components/CompanionSheet.jsx` | edited | 55994 | `76f085adcac2d146f9a541749da426353b14e6e9c53b5ded16c2dbe378c84faa` |
| `client/src/components/LevelUpPage.jsx` | edited | 96236 | `cbecddc71d9bcff9245c8685f91c57f5768a7db3d966dbe1877706138a5ed4c1` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 25217 | `d591eeebfe40695ec7382d6bd377d7d3577c36c22e2ee4dd3979375cb8c29a1d` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 67851 | `fc9998f16ea376d7ee99d565d542cbd5ce590e25cb0f13755a07a91a4dc5992e` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 56679 | `f2c7985b8e6b3cc6324f82a87dabe0c9eb840e6f60c04bcc812cda67c067768d` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 57085 | `443ce8998f9a339805cc0f0f8e12b2f2419e77b7af8acec3ab13a694a476f678` |
| `docs/pm/creator-save-and-score-cap/BRIEF.md` | new | 1327 | `9dd772840032d14a3d4622f009d6b3adfbaf0f87a715e5ff1a50b580a3ab1aa1` |
| `package.json` | edited | 1754 | `4075dea9fed33dd2006109e39f3bfc1c874b98e14f968a7c8e67b3af1242d8c2` |
| `server/routes/character.js` | edited | 467533 | `0d576a962fb47c5f9f84b2820ed50a07492e6d07e7eadfa5743e9b80c1dfef78` |
| `server/routes/companion.js` | edited | 75937 | `cd3981445d383c6c835e3e5066d4c3ee9d4e570257623f27969a30eb9a649db1` |
| `tests/creator-next-stage4.test.js` | edited | 94684 | `36155bbd15c89ea6542917ea67252dc44866cb6bfa49edcfe65b7a1777e7ab2b` |
| `tests/creator-next-stage6.test.js` | edited | 92356 | `6281e568e99886be3b9b7fde7737147c1e3687f1fc6d6888d32ddffffbe9bdd5` |
| `tests/creator-polish.test.js` | edited | 11137 | `09bc137b13c1cea606f976978d06441e2a0cc9b8202e6e1fc9028939f4a2f6c0` |
| `tests/creator-scores-above-18-save.test.js` | new | 9487 | `1fed5dfb63cc2c6825ed4100660932a3369d01d8d2c3ad728fc218874bc58b81` |
| `tests/feat-addition-14.test.js` | edited | 47369 | `578379b498b46add5018f8f2f502709443bf4b21b00c9a3ed4f4fee11960a814` |

PC repo: `D:\DnD Meta Game\dnd-meta-game`. (`CLAUDE.md` and `HANDOFF.md` still say `E:`.)

## Not done / still open

- Layout, left for your audit as the brief says.
- Your unfinished draft "Zach Bilian" is still in your database; I worked on a copy. It has no size saved and no class skills saved, so expect to pick those. Its Wisdom stays 19.

## Decisions made (for veto)

1. **The server no longer restarts itself when code changes.** After pulling new work, stop `npm run dev` and start it again. The old behaviour is available as `npm run server:watch`. To reverse: one line in `package.json`.
2. **Companions follow the same no-maximum rule.** To reverse: one line in `server/routes/companion.js` and the matching lines in `CompanionSheet.jsx`.

## Needs Zach's decision

**How often should a character get the +2?** You said "allow the base to increase by 2 every 3 levels". Today the game offers it (or a feat instead) at levels 4, 8, 12, 16 and 19, with extra ones for Fighters (6, 14), and for Rogues, Duelists and Warlords (10). I have not changed this. Should it become levels 3, 6, 9, 12, 15 and 18 for every class?

Also seen, not changed: the Party Builder screen still limits a score with its species bonus to 20.

## Cost and usage

Not measurable from this session.

## How to verify

1. In `D:\DnD Meta Game\dnd-meta-game`, stop `npm run dev` (Ctrl+C) and run it again.
2. At `localhost:5173`, make an Aasimar Cleric with the City Watch theme. On Abilities choose Manual and set Wisdom to 18.
3. Wisdom should show **19**.
4. Finish the creator. Review should show 19, and Create character should succeed.
5. Gate: `npm test creator-scores-above-18` for the new test, or `npm test` for everything.

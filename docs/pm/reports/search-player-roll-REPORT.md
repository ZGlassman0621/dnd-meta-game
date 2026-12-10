# Report: search-player-roll (2026-12-10)

## Understanding

This is a solo D&D 2024 campaign game: one human plays one character, an AI plays the Dungeon Master, companions and enemies, and the game does the rules math on dice the player rolls. The game never rolls for the player.

One path still broke that. When the player searched for a hidden enemy in a fight and the Dungeon Master did not pass along a number from the player, the game rolled the player's die itself, and two dice in dim light. This job makes the game stop and wait for the player's dice.

Differences from the brief or handoff:
- The handoff and `CLAUDE.md` give the PC repo as `E:\DnD Meta Game\dnd-meta-game`. The game is now at `D:\DnD Meta Game\dnd-meta-game` (Zach, 2026-12-10). The job was built in an old clone at `C:\Users\Zachd\Documents\dnd-meta-game\dnd-meta-game`, pushed, then pulled into the D: copy, where the new test passes (46/46).
- The handoff asks for the full `npm test`. The brief asks for touched suites only, so that is what was run.

**Version pulled before building:** `phase-4-hybrid-combat` at `43873b36b9e515adbae341c99cc5f5cba232ab6f`, version 1.0.251. Version after this job: 1.0.252.

## Verdict

**BUILT + GREEN on the suites this job touches.** The full gate has not been run.

## What the player experiences now

- **Searching in a fight:** the game asks "Roll a d20 for a Perception check — the engine adds +6 after" (with the character's own bonus). The fight waits on the player's turn. Nothing is decided until the number arrives.
- **Then:** the game says, for example, "⚙ Search: d20 18 + 6 = 24 — Goblin found." The same line goes to the math panel. The number to beat is never shown.
- **In dim light:** it asks for two d20s and says why. The lower one counts. One die alone does not settle it.
- **Typing words instead of a number:** the prompt comes back.
- **An impossible die (0, 21, 25):** not accepted, and the prompt comes back. This is how other checks already behave.
- **How long it waits:** until the player rolls. There is no timeout.
- **Nothing to see by (pitch dark, no Darkvision):** the Search fails without a roll, as before.
- **Companions:** their Search is still rolled by the game.

## The path that rolled for the player

The Dungeon Master's `[SEARCH]` instruction without `Perception=` reached `resolveCheckTotal` in `server/services/combatMarkerService.js`, which rolled the d20. It now returns "waiting for the player" for the player's Search, and the Search is posted through the same pending-check step that grapple escapes use. The Dungeon Master's instructions now say to leave the number off when the player searches.

While the roll waits, a repeated `[SEARCH]` changes nothing, even if the Dungeon Master writes a number into it.

## Perception bank

Unchanged. Search never reads or spends a banked number, before or after this job, and no bank code was edited.

One interaction, from the existing rule that only one roll can wait at a time: if a Search is asked while the three door numbers are still owed, the Search replaces that ask, and if the door ask opens while a Search is waiting, it replaces the Search. A DM-requested check already behaves this way. Not changed, and not covered by a test.

## Other player dice in a fight

| Path | State |
|---|---|
| Search | **Fixed in this job** |
| **Hide (Stealth)** | **Still rolled by the game** when the Dungeon Master gives no number. Not built, see below |
| Wild Magic Surge sub-dice, and a missing d100 | Still rolled by the game (already named in the reaction-player-dice report) |
| Initiative, attack rolls, death saves, concentration saves | Player rolls |
| Opportunity attack | Player rolls |
| Second Wind | Player rolls |
| Grapple escape | Player rolls |
| Lair-hazard save | Player rolls |
| Display spell placement | Player rolls |
| Backlash reduction, Bend Luck, Absorb Elements extra damage | Player rolls |
| Recovery die after being stabilised | Player rolls |

Companion and enemy dice are rolled by the game, as intended. The morale "rally" d20 is also the game's: it is one roll for the whole friendly side, not the player character's die.

**Why Hide was not built:** it is bigger than Search. A rogue can Hide as a bonus action and attack in the same message. Today the Hide is decided first, so the attack gets advantage from being hidden. If Hide waits for a die, the attack is already set up before anyone knows whether the character is hidden. That needs a rule for the order of the two rolls. A suggested rule for the next brief: ask for Stealth first, and set up the attack only after it is settled.

## Test results

Run with `npm test <file>`, one file at a time, on a throwaway database. No live model was called.

- 114 runs covering every test file that refers to the edited code (some names match two files): **116 of 116 file results green, 5,953 assertions passed, 0 failed.** Some files report no assertion count.
- `mechanics-hooks-spellcast.test.js` was counted green by the runner after the known Windows crash on exit, which happens after all its assertions pass.

| Suite | Assertions |
|---|---|
| search-player-roll (new) | 46 / 46 |
| light-and-components | 72 |
| item-3d-action-markers | 162 |
| item-6-spells | 148 |
| mechanical-reactions | 121 |
| combat-loop-fix | 82 |
| hybrid-combat-dice | 58 |
| turn-e2e | 51 |
| reaction-player-dice | 45 |
| item-8-conditions, roll-request, perception-pre-roll | green, no count reported |

The new test covers: the ask with no die rolled; words; impossible dice; a repeated Dungeon Master instruction; a failed and a successful roll; natural 20 and natural 1; a Heroic Inspiration reroll; dim light with one die, an impossible second die, and both dice in either order, with success and failure; no difficulty number in the player's text; pitch dark; and a companion.

Lint: the edited server files have the same number of findings as before.

## Cost and usage

Not measurable from inside the session.

## Not done / still open

- **Hide**, as above.
- **A number the Dungeon Master supplies is still trusted** when no Search is waiting (`Perception="19"`). That is the existing route for a total the player already rolled, and the game cannot tell whether the Dungeon Master made it up.
- Nothing was tried in a browser or with the real local model.
- The client was not built; its only change is the version number.
- **`package-lock.json` is out of step with `package.json`** (`unpdf` is missing), so `npm ci` fails. I installed with `npm install --no-package-lock` and left the lockfile alone.

## Decisions made (open to veto)

| Decision | Cost to reverse |
|---|---|
| Search uses the same rules as every other player check, so things the old game roll ignored now count: poisoned or frightened (disadvantage), exhaustion, species advantage, Tides of Chaos, Halfling Luck and Heroic Inspiration. Advantage from one of these cancels the dim-light disadvantage, leaving one die | Small to medium |
| An impossible die brings the prompt back without a separate error message, matching other checks | Small |
| While a Search waits, a number written by the Dungeon Master is ignored | Very small |
| A Heroic Inspiration reroll applies to a failed Search | Very small |

## Needs Zach's decision

- **The gate:** on the PC, in `D:\DnD Meta Game\dnd-meta-game`, run `npm test`. Does the full suite pass? (Dependencies there were updated on 2026-12-10.)

## How to verify

1. In `D:\DnD Meta Game\dnd-meta-game`, run `npm run dev`, and open `http://localhost:5173`.
2. In a campaign fight, get an enemy to hide, then type "I search for it". This depends on the local model writing the Search instruction.
3. Expect a prompt to roll a d20, and no result yet.
4. Type some words: the prompt should come back. Type `25`: not accepted.
5. Type `15`: expect a "⚙ Search: …" line with no difficulty number.
6. In dim light, expect a request for two d20s.

## Verification evidence

- Branch `phase-4-hybrid-combat`. Code commit `0af3b590eb0a4973b2ffa25608dda8fce1bb8b24`. This report is committed separately, after it. No migrations.
- PC repo: `D:\DnD Meta Game\dnd-meta-game`.

Sizes and SHA-256 are of the files as committed.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 47875 | `22b58ba8eab1a31bc775f91d3c6a4a72ac70537b188cf5a1d3471d3ea6f6a391` |
| `client/package.json` | edited | 427 | `2e183679a39c38806c4f5ddb5b574aab761bd01fa07ffe4fc63cedde0deb4397` |
| `docs/pm/search-player-roll/BRIEF.md` | new | 4192 | `62194b1b425225d03ccc66e869da75ef113b8487133374e38ad5bf94b3634372` |
| `package.json` | edited | 1710 | `8a7ba3b81bc3de441970b190946d23ea93e0648f95b36f34c57ba49c4264d51d` |
| `server/routes/dmSession.js` | edited | 276146 | `61807a770f299298fc7109abc96b7c508bcded8c6620079997563b5aabc61f30` |
| `server/services/combatMarkerService.js` | edited | 112528 | `b92519a2658d276d31859b7b981c72224af08dc59fc953b746a84e3291efd85b` |
| `server/services/dmPromptBuilder.js` | edited | 204102 | `d98bff1f82393e63a512e00b4e051db13f8b6ab43a04893335df5e9398627c31` |
| `server/services/enemySpellService.js` | edited | 91741 | `756b4212ab285d2eaca85abf569fc8004c0446739587269175cb535a59e90513` |
| `server/services/rollRequestService.js` | edited | 78395 | `6c05a39396e5895bc7bb155bcb086a21861fae4a63e25099f703a71799055bbb` |
| `tests/search-player-roll.test.js` | new | 11882 | `9584406101b0cba626efd955efeaed6489cc8d85ebee79d90b7837c4e9d25bec` |

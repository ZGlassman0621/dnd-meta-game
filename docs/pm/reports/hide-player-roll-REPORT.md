# Report: hide-player-roll (2026-12-10)

## Understanding

This is a solo D&D 2024 game: one human plays one character, an AI plays the Dungeon Master, companions and enemies, and the engine does the rules math on dice the player rolls. The engine never rolls for the player.

Hiding in a fight still broke that. When the Dungeon Master passed no number from the player, the engine rolled the player's Stealth die itself. This job makes the engine stop and wait for the player's die, and settles the Hide before any attack sent in the same message, so being hidden is decided before the attack's dice are.

Where the live code differs from what was expected:

- **Dim light does not apply to Stealth.** In the 2024 rules, and in this engine, dim light penalises sight-based Perception, not Stealth. So a Hide in dim light asks for one die. The two-dice case is real for other causes (poisoned, frightened and so on) and is tested with poisoned.
- **The old order was attack first, not Hide first.** The Search report said a same-message Hide was decided before the attack. In the code, the attack instruction was processed before the Hide instruction, so the attack never got advantage from that Hide. That is fixed here.
- The handoff and `CLAUDE.md` give the PC repo as `E:\DnD Meta Game\dnd-meta-game`. It is at `D:\DnD Meta Game\dnd-meta-game`, where this job was built.
- The handoff asks for the full `npm test`. The brief asks for touched suites only, so that is what was run.

**Version pulled before building:** `phase-4-hybrid-combat` at `34e2f57`, version **1.0.252** (already up to date with GitHub). Version after this job: 1.0.253.

## Verdict

**BUILT + GREEN on the suites this job touches.** The full gate has not been run.

## What the player experiences now

- **Hiding in a fight:** the game asks "Roll a d20 for a Stealth check — the engine adds +6 after" (with the character's own bonus). Nothing is decided until the number arrives.
- **Then:** for example "⚙ Hide: d20 18 + 6 = 24 — you are hidden." or "… — you are not hidden." If the roll is good enough but an enemy notices anyway: "… — Watcher spots you." The same line goes to the math panel. The number to beat is never shown.
- **Hide and attack in one message:** Stealth is asked first, and the prompt adds "Your attack on Goblin comes next." After the die, the attack is set up: two dice with advantage (and Sneak Attack for a rogue) if hidden, one die if not. Nothing about the attack, including ammunition, is spent while it waits.
- **Words or an impossible die (0, 21, 25):** the prompt comes back.
- **Disadvantage:** two d20s are asked for, and the lower counts.
- **A bonus-action Hide leaves the turn open**, so the player can still take their action.
- **A Heroic Inspiration reroll** of a failed Hide counts. If the waiting attack has not been rolled yet, a successful reroll gives it advantage.
- **Companions and enemies:** the engine still rolls their Hide.

## Files changed

No migrations. Sizes are in the table under Verification evidence.

## Test results

Run with `npm test <name>`, one at a time, on a throwaway database. No live model was called.

- Every test file that refers to the edited code: **122 runs, 124 files (some names match two), all green; 6,463 assertions passed, 0 failed.** Some files report no assertion count.

| Suite | Assertions |
|---|---|
| hide-player-roll (new) | 65 / 65 |
| item-3d-action-markers | 162 |
| item-6-spells | 148 |
| mechanical-reactions | 122 |
| combat-loop-fix | 82 |
| light-and-components | 72 |
| hybrid-combat-dice | 58 |
| item-3b-turn-ledger | 56 |
| turn-e2e | 51 |
| search-player-roll | 46 |
| reaction-player-dice | 45 |
| marker-pipeline | 44 |
| item-3c-bonus-action | 39 |
| item-8-conditions, roll-request, reactions-turn-e2e | green, no count reported |

The new test covers: the ask with no die rolled; words; impossible dice; a repeated instruction; a failed and a successful Hide; natural 20 and natural 1; disadvantage with one die, an impossible second die, and both dice in either order; dim light asking one die; Hide and attack in one reply in either written order; advantage only on success; a Heroic Inspiration reroll; an attack the Dungeon Master described but did not tag; a number the Dungeon Master supplied; an enemy spotting the hider; no difficulty number in the player's text; and a companion.

Lint: the edited server files have one finding fewer than before, and no new ones.

## Cost and usage

Not measurable from inside the session.

## Not done / still open

- **A spell cast with a spell-casting instruction in the same message is not held.** Only attacks wait. A spoken spell cast while the Stealth die is waiting would not stop a successful Hide, although by the rules it should.
- **Only one attack waits.** If a character with two attacks sends both with the Hide, the second is not queued.
- **Armour that gives disadvantage on Stealth is not applied.** The engine did not apply it before either.
- **A readied Hide** (fired as a reaction) uses the same ask, but has no test of its own.
- **A number the Dungeon Master supplies is still trusted** when no Hide is waiting, as the brief asked. The game cannot tell whether the Dungeon Master made it up.
- Nothing was tried in a browser or with the real local model.
- The client was not built; its only change is the version number.

## Decisions made (open to veto)

| Decision | Cost to reverse |
|---|---|
| Stealth is asked first even when the message says "attack, then hide", so that attack gets the advantage too. This follows the brief's "never resolve the attack first", but is generous by the rules | Small to medium |
| A bonus-action Hide leaves the player's turn open; a Hide that used the action ends it | Very small |
| While a Hide waits, a Dungeon Master request for a separate Stealth roll is ignored, because it would replace the ask and drop the waiting attack | Very small |
| A Hide before initiative is rolled is refused, as an attack already is | Very small |
| Hide now follows the same rules as other player checks, so poisoned, frightened, exhaustion, species advantage and Halfling Luck count | Small to medium |
| A Heroic Inspiration reroll can still upgrade the waiting attack | Small |

## Needs Zach's decision

- **The gate:** on the PC, in `D:\DnD Meta Game\dnd-meta-game`, run `npm test`. Does the full suite pass?

## How to verify

1. In `D:\DnD Meta Game\dnd-meta-game`, run `npm run dev`, and open `http://localhost:5173`.
2. In a campaign fight, on your turn, type "I hide, then attack". This depends on the local model writing the Hide instruction.
3. Expect a prompt to roll a d20 for Stealth, and no attack roll yet.
4. Type some words: the prompt should come back. Type `25`: not accepted.
5. Type `18`: expect a "⚙ Hide: …" line with no difficulty number, then a request for two attack dice if you are hidden.

## Verification evidence

- Branch `phase-4-hybrid-combat`. Code commit `74141d7f2bb9b758ad1269464796ed83ad62726a`. This report is committed separately, after it.
- PC repo: `D:\DnD Meta Game\dnd-meta-game`.

Sizes and SHA-256 are of the files as committed.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 48162 | `b8116d035c4251f96e3c1877f196e770058ed7b7c14748d8daaf4f5bc7e7e165` |
| `client/package.json` | edited | 427 | `aa0832af5615fb5f69b12b8a929e45fd20d4f4129e9bc8820f362afd366edf37` |
| `docs/pm/hide-player-roll/BRIEF.md` | new | 2179 | `c3eb5621c6c147390098f5cc7fcd4972366f56b1948b523d0236abe5f1313424` |
| `package.json` | edited | 1710 | `4dd6d795e258251e59792e9897eafc155761b531fe30b16ef68e96e9ac60c0e5` |
| `server/routes/dmSession.js` | edited | 277897 | `6866da2edcf15344750a318d190ec15bc5130da2ab3f586699ce0c47dbf18a13` |
| `server/services/combatMarkerService.js` | edited | 118647 | `47307d63ccd401f94bfbff37ee1eccbe9544fc95a057e89a087bfec39e43942e` |
| `server/services/dmPromptBuilder.js` | edited | 204398 | `d667ac679dda3dc02f71bb61f8c7885fdef4b0b01df677d213010a26aebc94ca` |
| `server/services/enemySpellService.js` | edited | 92069 | `fe041f205357ab26f798fdfa5910f93d6402fb62301ba1120f7f58694b5a39fb` |
| `server/services/markerPipeline.js` | edited | 8610 | `1f954b130eccd22745b4383966d59d97bd16940a1064138d4856a2106ed5ccb5` |
| `server/services/partyAttackService.js` | edited | 137128 | `1512f051bf1f6d7a8bc97cffa5827a0871b83167212da93ac291fb6cbdb86ccc` |
| `server/services/rollRequestService.js` | edited | 78911 | `69a784e89f4d8cfff3a8f3372a5b5dcad6b1721eb92cadc7d86dd2373e4f5036` |
| `tests/hide-player-roll.test.js` | new | 15464 | `94a0e79df19072f97e6728fb795b739c171ffbdcab7b3025a96ce76ff448c0d9` |

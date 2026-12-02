# Report: reaction-player-dice (2026-12-02)

## Understanding

This is a solo D&D 2024 campaign game: one human plays one character, and an AI plays the Dungeon Master, companions and enemies. When the player's character has a die to roll, the game says what to roll, the player rolls real dice, and the game does the math afterwards.

This job closes a hole in that rule. When the player's character reacted with something that did damage, such as Hellish Rebuke, the game rolled the damage itself. It now waits for the player's number. The job also asked for a survey of every other place the game rolls a die that belongs to the player.

Differences from the brief or handoff:
- The handoff calls the PC the only working copy. This job was built on the Mac copy of `phase-4-hybrid-combat` (pulled first) and pushed to GitHub. The PC needs a pull before the gate.
- The handoff asks for full `npm test` results. The brief and the job instruction ask for touched suites only, so that is what was run.
- Most of the brief's examples (concentration, death saves, crafting, cold saves, opportunity attacks) were already player-rolled. The real gap was reaction damage and a few neighbours. Some other engine-rolled player dice remain and are listed below.

## Verdict

**PARTIAL:** reaction dice and their same-family siblings are built and the touched suites are green. Some other engine-rolled player dice are named below and not converted. The full gate has not been run.

## What the player experiences now

- **Hellish Rebuke:** the game asks "Roll 2d10 for your Hellish Rebuke against X and send the total". The target saves when the number arrives, and takes half on a success. The math panel shows the save and the damage. No difficulty number is shown.
- **Backlash:** both its damage reduction and the 4d6 it throws back are asked for. The reduction was already the player's number but had no clear prompt.
- **Absorb Elements:** the extra 1d6 on the next melee hit is asked for.
- **Bend Luck:** the 1d4 is asked for, then applied to the roll it was aimed at.
- **A mishandled magic display that splashes someone:** the player rolls the splash damage.
- **While one of these waits:** words don't settle it, a number the dice can't show is refused with the allowed range, nothing is rolled in the player's place, and there is no timeout. If it comes up on an enemy's turn, the fight waits.
- **A related hole, fixed:** after an opportunity or readied attack on an enemy's turn, the fight used to carry on while the damage roll was still waiting. It now waits.
- Companions' and enemies' dice are rolled by the game, as before.

## Every player-die path found

### Fixed in this job (the game used to roll it, or moved on without it)

| Path | State now |
|---|---|
| Hellish Rebuke damage | Player rolls |
| Backlash damage thrown back (4d6) | Player rolls; the reduction now has a prompt too |
| Absorb Elements extra damage (1d6) | Player rolls |
| Bend Luck (1d4) | Player rolls |
| Display mishap splash damage | Player rolls |
| Opportunity or readied attack damage on an enemy's turn | Was already the player's roll; the fight now waits for it |

### Already player-rolled (checked in the code, unchanged)

Initiative; attack rolls and weapon damage, including add-on dice such as Sneak Attack and smites; opportunity and readied attacks; concentration saves; death saves; Healer's Kit recovery; short-rest Hit Dice; cold-exposure saves; crafting; trap and lair-hazard saves (the damage is the hazard's die); grapple escape; display placement and intimidation; Second Wind; the player's spell damage and healing; species traits that roll (Breath Weapon, Healing Hands, Elder's Breath recharge); checks the DM asks for; the Perception rolls banked at a dungeon door. Hellish Wrath and Flash of Genius are fixed numbers.

### Still rolled by the game (not converted)

| Path | What happens | Why not done here |
|---|---|---|
| Wild Magic Surge | The surge d20 and the Tides of Chaos d100 can be reported, but if no d100 comes with a surging 20 the game rolls it. The dice inside a surge result (creature, effect, spell, hours, damage, healing) and the "Roll Again" re-roll are the game's. | Many rows and sub-dice; needs its own job |
| Merchant haggling | The shop's Roll button sends no number, so the game rolls the d20 (`server/routes/merchant.js`). | Needs a number box in the shop screen |
| Level-up Hit Die | The button on the level-up page rolls it (`client/src/components/LevelUpPage.jsx`). | Needs a level-up screen change |
| Downtime progress and intelligence rolls, fortress threat battles | Game-rolled. | Post-MVP features |
| Old adventure route's random healing | Game-rolled. | Legacy route |

Summoned creatures' dice are game-rolled; they are not the player character. Enemy and world dice are correctly the game's.

## Test results

Run with `npm test <word>`, which uses a throwaway database. No live model was called. The full suite was **not** run.

| Word | Files green | Assertions passed / failed |
|---|---|---|
| reaction-player (new) | 1/1 | 45 / 0 |
| item-6 | 1/1 | 148 / 0 |
| mechanical-reactions | 1/1 | 121 / 0 (varies, see below) |
| mechanics-hooks | 9/9 | 199 / 0 |
| mechanics | 10/10 | 262 / 0 |
| ancestry | 5/5 | 327 / 0 |
| species | 5/5 | 302 / 0 |
| combat | 10/10 | 217 / 0 |
| turn | 6/6 | 232 / 0 |
| hybrid | 1/1 | 58 / 0 |
| spell | 12/12 | 1990 / 0 |
| feat | 12/12 | 984 / 0 |
| marker | 12/12 | 433 / 0 |
| enemy | 2/2 | 65 / 0 |
| roll | 6/6 | 236 / 0 |
| rest | 4/4 | 100 / 0 |
| subclass | 16/16 | 125 / 0 |
| death | 1/1 | 5 / 0 |
| concentration | 1/1 | 8 / 0 |
| healers | 1/1 | 66 / 0 |
| cold | 1/1 | 82 / 0 |
| craft | 2/2 | 153 / 0 |
| campaign-play | 1/1 | 160 / 0 |
| creator-next | 9/9 | 1711 / 0 |
| prelude | 10/10 | 117 / 0 |
| session | 6/6 | 101 / 0 |
| companion | 6/6 | 78 / 0 |
| class-audit, display, perception, player-roll, dm- | 1/1 each | green; the runner reports no assertion count |
| condition | 3/3 | green; the runner reports no assertion count |

The words overlap, so the counts should not be added up.

`mechanical-reactions` passed with 115, 121 or 122 assertions across repeated runs, with no failures. The test file was not edited; some of its checks sit behind random outcomes, which the build rules disallow. It should be tidied.

`npm run lint`: 402 findings, the same as before this job. The client builds.

Five existing tests expected the game to roll these dice. They were changed to report the player's number: `item-6-spells`, `mechanics-hooks-markers`, `class-audit-severe-seven`, `ancestry-feat-engine`. In `display-casting`, the splash test now uses a companion caster.

## Cost and usage

Not measurable from inside the session.

## Not done / still open

- The "still rolled by the game" table above.
- Nothing was tried in a live browser or with the real local model.
- Noticed, not changed: Absorb Elements' extra damage is always 1d6, whatever the spell slot or a critical hit, for companions as well.

## Decisions made (open to veto)

| Decision | Cost to reverse |
|---|---|
| A waiting reaction die is asked on its own and settles before any other waiting roll | Small |
| The target's save is rolled when the player's total arrives | Small |
| Impossible totals are refused | Small |
| Halfling Luck is not applied to damage totals | Small |
| A waiting die is dropped if its target dies or flees, or the fight ends | Small |
| Bend Luck spends its point and reaction when declared, before the die is sent | Small |
| Reporting Absorb Elements or splash damage ends the player's turn; Rebuke, Backlash and Bend Luck leave it open | Small |
| No Absorb Elements ask if the weapon damage already killed the target | Small |
| Backlash's reduction keeps the existing habit: the player adds the modifier | Small |

## Needs Zach's decision

- **The gate:** on the PC, run `git pull origin phase-4-hybrid-combat`, then `npm test`. Does the full suite pass? Only the suites above have been run.

## Verification evidence

- Branch: `phase-4-hybrid-combat`. Code commit: `8091dbc9e230088ab2e6f96f5eac86681390e145`. Version 1.0.245. No migrations.
- Built at `/Users/zach/Documents/DnD Meta Game`; PC repo: `E:\DnD Meta Game\dnd-meta-game`.
- New behavior is tested in `tests/reaction-player-dice.test.js` (45 assertions): Hellish Rebuke through the turn route, the fight holding on an enemy's turn, Backlash, a companion's Rebuke still game-rolled, Absorb Elements, Bend Luck, display splash, opportunity attack hold, and a dropped ask when the target flees.

### Steps at :5173 (not tried by the builder)

1. Pull, run `npm run dev`, open `http://localhost:5173`.
2. Play a character who has Hellish Rebuke (a warlock who knows it, or an Infernal tiefling of level 3 or higher) in a campaign, and get into a fight.
3. After an enemy damages you, on your turn type "I cast Hellish Rebuke". This depends on the AI DM recognising the cast.
4. Expect a prompt to roll 2d10, and no damage yet.
5. Type some words: the prompt should come back. Type `25`: it should be refused.
6. Type a total such as `11`: expect the enemy's save and damage in the text and the math panel.

### Changed files

Sizes and SHA-256 are of the files as committed from the Mac (LF line endings). A Windows checkout that converts line endings will not match byte for byte.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 43310 | `bae2db0ea06f021fc0fe6a8cbc6071e3c0992652945cac690968075c9e934cbd` |
| `client/package.json` | edited | 427 | `f88dfe5fda1a6793edd0bf34fe060066bc069d31dff19ab12819a855ba383abf` |
| `docs/pm/reaction-player-dice/BRIEF.md` | new | 1477 | `30cee422d3fb3b748f4c941cb880c771f21b60074e36756e067510070125af73` |
| `package.json` | edited | 1710 | `1aa20c103e05c1aee8d49458034eca8dd3ad683a1f65a20c839069b6f8cc3513` |
| `server/routes/dmSession.js` | edited | 272760 | `172f3ec142ca12af8650ca00cffda1ba5e33a1a649a1518e6eaf01efb3c14997` |
| `server/services/combatLoopService.js` | edited | 28337 | `994a72081bca454b2d0f866e2a715a52556fcc32375f42aab25ebe00dc85cb88` |
| `server/services/displayService.js` | edited | 31963 | `ae56c98291602057d2840644bcb0199c8ac0993855484b99363e808711ce0230` |
| `server/services/dmPromptBuilder.js` | edited | 201411 | `d46c7a7d8275fac3ffd32fa8576ab54bd96dfca863dd0c13019bdf5cb4c777cd` |
| `server/services/enemySpellService.js` | edited | 90438 | `8c8ef6b483c5874acede0d2f9a9fdfc219395a5ac89c0ec36f74760f2e9e8c18` |
| `server/services/markerSchemas.js` | edited | 67746 | `9706b2c5f1711db2ecb06c773636951b93f89b871844c81d30db3cab59ce42e2` |
| `server/services/partyAttackService.js` | edited | 134484 | `09d2f4830d424c066befc8e024d124f85f572ef1d60a92dc9a0bf7a1c4f36f57` |
| `server/services/playerReactionDiceService.js` | new | 7733 | `2782f41eaecc43558161d289ef7c41b5002c47aee6dba90d2f3a9ed09a344abb` |
| `server/services/rollRequestService.js` | edited | 74067 | `87951be9cabf8c8048546b8e71d645140e6e93c6de7501d971515e6d93737574` |
| `server/services/subclassMarkerService.js` | edited | 48956 | `2c2e665920fa6228516d696c5ac652d4fc3c680800f873e041400b7280a759fd` |
| `tests/ancestry-feat-engine.test.js` | edited | 28691 | `83661d971064b0fd7a03c7aeac39028bb719bb091afe9a8ac924b96a7dba1d98` |
| `tests/class-audit-severe-seven.test.js` | edited | 31313 | `f5c68a47b9420a7a4dbb3094617a69be2b2e7d098a77ef203bf614b812490780` |
| `tests/display-casting.test.js` | edited | 23138 | `aad306da01fee3f4c154ff022de089d2f782bf953afee2bb51589dec7b2fbafc` |
| `tests/item-6-spells.test.js` | edited | 63486 | `6a596f887596e8ca617a3c89863dc56bd30dccc7463f22d41f53710e11287e35` |
| `tests/mechanics-hooks-markers.test.js` | edited | 27975 | `762476770b178dff7a6028e6310b0532cb9117bad317ffc168306c3b1dd88ae0` |
| `tests/reaction-player-dice.test.js` | new | 16403 | `5467fac7ca5430527efa12738467b509bcc3542cb303aed903761bd18c90afd8` |

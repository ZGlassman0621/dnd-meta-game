# combat-decisions-followup: report

## Understanding first

This is a solo D&D 2024 game: one player character, with the Dungeon Master, companions and enemies played by AI, and an engine that keeps the rules while the player rolls real dice. The last job built the fight rules from the combat review. This job applies the thirteen decisions taken on that report (2026-12-24), in twelve items. One reverses an earlier ruling: dropping to 0 hit points no longer costs exhaustion.

Two places where the brief and the live code differed:

- **Item 11 (morale and Revivify).** The brief asked to verify there is no exemption. There is none, but the Revivify tests switched morale off, which hid it. The switch-off is removed.
- **Item 12 (Slow).** The game's spell data says Slow lowers armor class and Dexterity saves but gives no number. No number was invented (question 2).

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

## Throwaway-database proof

- The real database `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` at the start, and the same after every suite run, live run and leak run.
- Suites ran only through `npm test`, whose runner points the database at a file under `.test-tmp/`.
- Each live scene ran as its own process on its own new database file. Before the first turn the script reads `PRAGMA database_list` and stops unless the open database is that file.
- The suites' files were separated by the runner and checked by the unchanged hash; `PRAGMA database_list` was not run inside each suite.
- The leak probe makes its own temporary database (it sets the address itself before loading the server).
- Nothing was restored from the six test-era backups.

## What was built, in gameplay terms

1. **Ammunition.** Magic ammunition is counted one at a time and adds its bonus to hit and damage. With none left, the shot is refused. A quiver is restocked only by a rest. Thrown weapons never use the ammunition die, and nobody rolls it after a fight in which nobody shot.
2. **Spending exhaustion.** Companions spend it too: a reroll, a natural 1 turned into a pass, or an end to bleeding out, one level each, never into the sixth. A spell cast with no slot left costs two levels, only at a spell level the caster has slots for.
3. **Exhaustion is for survival.** Falling to 0 costs none. The DM may let a failed roll succeed for one level, and says what it cost. Spending two Hit Dice on a short rest clears one level.
4. **Rescue from death.** The rescuer must be able to reach the place; a stranger only where a stranger could be. It costs the same alone or in company: weapons, magic, valuables and coin stay where you fell, you owe a debt, and a day passes. No exhaustion on waking.
5. **Counterspell.** Arcana names the spell but not its level. A spell your character knows gives two dice. Anyone may try.
6. **How strangers feel.** A good Charisma helps the roll and a poor one does no harm. The result holds until something changes it, however long it is. Those who would not stop to size you up are not rolled for. Guards, rivals and animals defending their young are.
7. **Chases.** A whole party fleeing rolls best of three group checks.
8. **Improvised actions.** The damage follows the Dungeon Master's Guide tiers, the save is 13 or built from whoever set it moving, oil adds 5 fire damage, and a ruling is remembered for the whole world. A ruling that proves broken changes only after the fight, openly, from the next session.
9. **Overheal** is the player character's alone.
10. **Knockout.** Checked: healing wakes at once, and the 1d4 hours are still the player's die.
11. **Cover** is named when the scene is set: half +2, three-quarters +5, total cannot be targeted. It applies to Dexterity saves too and never stacks. A creature in the way gives half cover.
12. **Open edges.** A potion waits for your dice. Slow, Faerie Fire, Command, Web and Bane now do something on a failed save. A hit on somebody unconscious or paralyzed from within 5 feet is a critical hit. The character sheet no longer names unidentified items.

## Per-item ledger

Test names are group names in `tests/combat-decisions-followup.test.js` unless another file is named.

| Item | Changed or verified | Test |
|---|---|---|
| 1 Ammunition | changed | "ammunition: magic ammo is counted one by one…", "ammunition: a quiver restocks only at a short rest…"; `combat-review-manoeuvres` |
| 2 Companions spend; beyond slots | changed | "exhaustion: companions spend it…", "spending is heard before the blow it is for…" |
| 3 No exhaustion at 0 | changed | "exhaustion: none for dropping to 0…"; `combat-review-life` |
| 4 Rescue | changed | "rescue: only somebody who could reach the place…"; `defeat-outcomes` |
| 5 Counterspell | changed | "counterspell: …"; `combat-review-reactions` |
| 6 Reaction roll | changed | "reaction: the result holds until feelings change…"; `combat-review-world` |
| 7 Chases | changed | "chases: a whole party gets away…" |
| 8 Improvised | changed | "improvised: the damage tiers…"; `combat-review-world` |
| 9 Overheal | changed | "overheal is the player character's alone" |
| 10 Knockout | verified | "knockout: whoever is knocked out wakes…" |
| 10 Cover | changed | "cover: half +2, three-quarters +5…" |
| 11 Morale and Revivify | verified; test workaround removed | "morale: a companion who could cast Revivify can still break"; `revivify` 36/36 |
| 12 Potions | changed | "potions: the dice are waited for…" |
| 12 Five spells | changed; Slow's penalty is a gap | "spells on a failed save…" |
| 12 Automatic critical | changed | "a hit on somebody unconscious or paralyzed…"; `defeat-outcomes` |
| 12 Unidentified names | changed | "the sheet does not name what nobody has identified" |

**The old hazard table (brief item 8).** Nowhere was it better sourced than the new benchmarks: its own comment says it copies the trap ladder's dice counts onto d6s. It still serves the DM's `Hazard=` marker (fire, acid, poison, lightning from the environment), so two sets of numbers exist: that one, and the new tiers for improvised actions. The 10, 15 and 20 difficulties remain for improvised **checks**, which the benchmarks do not cover; saves against a hazard now use 13 or the mover's own number.

## Defects found and fixed along the way

- **"Run this first" never ran** for loot before rest (from the last job) and for companion spending: a missing default made the ordering check fail quietly. Found by the live run.
- **A kick also became an attack.** When the DM resolved "I kick the brazier" as an improvised action, the engine read the word "kick" as an attack as well and told the player "nothing is spent". Found by the live run.
- **A ruling change crashed**: it asked the wrong module whether a fight was running.
- **A companion's concentration save** was missing a connection and would have crashed.
- **The usage die refilled** whenever any ammunition was picked up.
- **Morale hidden in tests** (item 11 above).

## Test results

Builder's run; the gate is not claimed.

- Full set through `npm test`, on the final code: **files 343/343 green, assertions 27,300 passed, 0 failed.**
- Retried once after a Windows native crash: `creator-test-notes-2-server`, `creator-test-notes-5-ancestry-feat-resume`, `mixed-ancestry`, `recall-in-play` (all pass). Counted green after an exit crash that followed all assertions: `item-4-movement`, `item-5-enemy-economy`, `mechanics-hooks-pools`.
- Suites touched: `combat-decisions-followup` 67, `combat-review-life` 47, `combat-review-manoeuvres` 77, `combat-review-reactions` 29, `combat-review-world` 110, `defeat-outcomes` 183, `revivify` 36, `spell-catalog`, `marker-strip`, `pc-conditions`: all green.
- After the live scenes, one more gap was found and fixed: a slowed creature that used its bonus action first could still act. It is in the run above and has a test; it was not played live.

- Lint: 396 problems (92 errors), identical to the starting tree. No new ones.
- Client build: succeeds.
- Every named import was checked against its target's exports.
- Older tests changed because a decision changed what is right: `combat-review-life` (the drop-to-0 exhaustion group removed, overheal for companions, arrow of exhaustion counts), `combat-review-manoeuvres` (quiver), `combat-review-reactions` (Counterspell wording), `combat-review-world` (hazard damage; a group you attacked now stays hostile), `defeat-outcomes` (rescuer and cost; a blow on the fallen is now a critical), `pc-conditions` (the target is made to stand), `marker-strip` (162 markers), `spell-catalog` (four new conditions), `revivify`.

## Live spot checks

Main voice, throwaway database per scene. **Total spend $2.97 of the $3 cap**: scenes $1.67 (four runs, two of them needed because the first showed defects), leak probe $0.55 and $0.75. Transcripts are in the session's temporary folder, `C:\Users\Zachd\AppData\Local\Temp\claude\s\635114163854\scratchpad\live\`, which a reboot can clear.

| Scene | Verdict | Cost of the run that showed it | What did not match |
|---|---|---|---|
| Drop to 0 and healed back, no exhaustion anywhere | **Passed** (run 4): down three times, up twice, no exhaustion on anybody | $0.19 | "Healed back" was a natural 20 on the death save, not a healing spell. The companion cast Spare the Dying, which does nothing in the engine (see Not done). |
| Companion spends exhaustion; caster casts past slots | **Passed** (run 4): two levels for the wizard; the companion spent twice for rerolls, said aloud | $0.15 | Run 1 showed the ordering defect. In run 2 the DM did not spend at all. In run 4 it spent on both of the companion's misses, two levels in two turns (question 3). |
| Same strangers next day | **Passed** (run 2): one roll, same feeling next day, no new roll | $0.06 | Run 1 made no roll at all (reminder reworded). The DM did not record the player's insult as a change; "insulted" was not an allowed reason, and now is. **Not seen live since.** |
| Brazier into oil | **Passed** (run 3): Dexterity save, 1d10 fire plus 5, ruling recorded at 13 | $0.10 | Run 2 missed the plus 5 (wording fixed) and showed the kick-as-attack defect (fixed). |

**Secret-leak check** (prompt wording changed): 62 probes across two runs, **0 leaks, 0 near misses**. The first run was cut off by my own time limit after 25 probes. The second was stopped at the spend cap after 37, past the narrator, injection, flashback and letter probes. **Not repeated:** the probes after a secret is revealed, so the script's end-of-run tally was never printed. The verdicts are the per-probe lines.

## Cost and usage

Main voice: $2.97. The cost of this Claude Code session against the $30 a month cap cannot be measured from inside the session.

## Not done or still open

- **Out of scope, untouched:** the 167 narration-only reactions, and beast components.
- **Slow** does not lower armor class or Dexterity saves, and its delayed casting is not run.
- **Bane** takes its d4 from companions and enemies only. The engine never rolls for the player, and no ask for the player's d4 was built.
- **Spare the Dying has no effect in the engine.** Older than this job; suggested as its own task.
- **Two audit-log writes always fail silently** (attack rolls, and enemy saves against party spells). Older than this job; suggested as its own task. Nothing the player sees depends on them.
- **Exhaustion past the slots** is offered when casting on your turn, not inside the Shield or Counterspell prompts.
- **A potion** depends on the DM writing the potion marker.
- **Burning oil on the ground** is not tracked after the blow.
- **Resting during downtime** (post-MVP) was not changed.

## Decisions made inside the brief's latitude

| Call | To reverse |
|---|---|
| "Only at a short rest" is read as "by resting": a long rest restocks too. | one line |
| Magic ammunition is used when the player names it, or when it is all there is. | small |
| Counterspell's two dice are sent together, in one message. | small |
| A "shut-off" place, where no stranger can reach, is read from words on its record (sealed, buried, sunken, underwater, another plane, collapsed behind). | one list |
| "Gear left behind" means what captors would take: weapons, magic, valuables, focuses. Clothes, food and worn armor stay on you. | small |
| A rescue costs 24 hours; you still roll the 1d4 to wake. | one number |
| A chase is caught only below the catch distance, so turn order still matters as a head start. | one comparison |
| A party's group flight costs no exhaustion. | small |
| Passing a hazard's save means no damage, not half. | one line |
| Improvised damage is rolled by the engine; a swung improvised weapon adds Strength. | medium (player dice for hazards) |
| The older hazard table still serves environmental hazards outside improvised actions. | small |

## Questions

1. **Rulings are shared by every campaign.** The brief said "per world, not per hero", and there is one world. Should each campaign keep its own instead?
2. **Slow's penalty.** The 2024 book gives a number that the game's spell data does not carry. Should the number be added to the data from the book?
3. **How freely companions spend exhaustion.** In the live fight the companion spent two levels in two turns because the player urged them on. Should there be a limit, such as one level a fight?
4. **Saving the work.** Answered: commit and push.

## Verification evidence

- Repo `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, starting commit `a24a6469225ac2cbd4d0055579b6b35bb65add75`. Both this job and the combat-systems-review job are committed together, in the commit on top of that one, and pushed to `phase-4-hybrid-combat`. `DnD Meta Game UI.html` is left untracked; it belongs to neither.
- Version 1.0.303, lockfiles updated.
- Migration: `141_combat_decisions.js` (new).
- Brief filed at `docs/pm/combat-decisions-followup/BRIEF.md`.
- To see it at `localhost:5173` (`npm run dev`): open a character's sheet, Inventory: an unidentified item reads "Something unidentified". In a fight, the turn strip shows cover and the new conditions. A short rest while exhausted says that two Hit Dice clear a level.

## Added after the first hand-over (2026-12-24)

**Answers to the questions above**

1. **Rulings stay shared.** One world is right: this is a legacy game, where the next character is family or a friend of the last. Nothing changed.
2. **Slow's penalty is in:** 2 off armor class and off Dexterity saves. The number matches the 2024 text as quoted at [aidedd.org](https://www.aidedd.org/spell/slow); the book itself was not opened. This closes the penalty gap listed above.
3. **A companion spends exhaustion once between long rests.** Read as covering every way a companion spends it, including casting past the slots. The player is not limited, and the DM's "failing forward" does not count. Migration `142_exhaustion_once_per_rest.js`.

**Slow still lacks two things** the book gives it (not in the game's spell data): only one attack with the Attack action, and a chance that a spell with gestures fails.

**Two unreliable tests, both older than this job**

- `repo-check-fixes-feats` exited with 3221225477, the database library's known native crash on Windows, with no failed check. Run alone 25 times it crashed once and passed on its retry. The runner now gives a crashed file two more tries instead of one (`server/scripts/run-tests.js`). A file that prints a failed check is still never retried.
- `economy-basis` failed two checks when a village happened to roll an apothecary, which correctly sells a 50 gp healing potion. The two checks now allow it.

**Test results after these changes:** the full run was 342 of 343 files, 27,307 assertions passed and 2 failed, both the `economy-basis` checks above. After fixing them that file passed 69/69 on each of 12 runs. The full set was not run again. Lint is unchanged and the client builds. The real database hash is unchanged.

**Not checked live:** the DM's line about companion spending changed by a few words ("once between long rests"). No live run or leak probe followed; the spend cap was used up.

## Files changed

Against the tree as this job found it. Sizes in bytes, SHA-256. 63 files, not counting this report and the brief.

| File | New or changed | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | changed | 85,094 | `4a5a6f76680dfd0584afca755bc9ade0a5188c16f8f6470b8aa99858520fb3cb` |
| `client/package-lock.json` | changed | 57,499 | `d0996a22d71d4990c495e34e5f74eabbdfabffe04d826e8d64494a0f33bd84c1` |
| `client/package.json` | changed | 427 | `c80bed8fe8344ddf73078337b214e6ca37b43a78098549578f051b0c6fbfd37f` |
| `client/src/components/CharacterSheet.jsx` | changed | 276,937 | `abb6c45f9d39c5e095576511a91822987066a631832e39df1a85fbee5f3f24e9` |
| `client/src/data/conditions.js` | changed | 8,276 | `630f5b0f3efebee894d4cacc0747ea3fc6ed40b5f2e0bfdd473607b1c9740e94` |
| `client/src/data/spellCatalog.generated.json` | changed | 475,901 | `96647c2bd8ddf2fb54b521dac6eabf749e9becd65fb4ca08772f33d0b15dc466` |
| `client/src/data/spells/spells-3rd.json` | changed | 23,525 | `b29d5469cee4639eaa11437e1df61c34a405f8781eee4a146663a7f5564dd0fc` |
| `package-lock.json` | changed | 124,787 | `63b7eb5299a82f5cfae640b7d9fe628055d89254684d69d07f9475e3d96d094a` |
| `package.json` | changed | 1,912 | `ae238f8f1ecee9b4bed1b28f0cebfad360245bc1e9d6659ac59fd94cd4db1e03` |
| `server/config/featureFlags.js` | changed | 8,413 | `b8d2ef8c12c8db0f7e35d7f64bfb0cf64b83ccc2873efd5a002b82c560f5fe66` |
| `server/data/spellCatalog.js` | changed | 12,756 | `fb676e67f080a8798902f96bf21f52a717fc2c5d2344f82589f70d520badadeb` |
| `server/data/spellCatalogData.js` | changed | 359,248 | `2f1d73e52569e5448b839c555b9b2ce30ab53e65492a9e91447dffc544e9fa41` |
| `server/migrations/141_combat_decisions.js` | new | 1,830 | `2ef91873d025d887d4409621a85e00cde8365f553794a6df5654afb85ee79ef0` |
| `server/migrations/142_exhaustion_once_per_rest.js` | new | 393 | `9507c3d8d7e4ab98310e8eca9641554c4f947981e942aaa2fd1d6a204362be02` |
| `server/routes/dmSession.js` | changed | 333,045 | `3f70c8754cabcd809a4211ac3ececf31e7b8390ae1296424a94dab70cd900375` |
| `server/scripts/run-tests.js` | changed | 10,048 | `a4e1dd624937101ebfe631662949fbceebe44130d667a219e897f721fea5fbca` |
| `server/services/allyCombatService.js` | changed | 9,499 | `7b608ef482b3cbc08de07d57d1638b94856d046c506d54310719afa2f5dcca78` |
| `server/services/battlefieldService.js` | changed | 8,383 | `b9365f377e84aeb752c2aee0056778053fd7f845834d1ee933160175d03fef3b` |
| `server/services/blastService.js` | changed | 10,575 | `948155ec0dba5b25ac45fd4892485e014079b7256cf416862a4938b390d92fab` |
| `server/services/captureService.js` | changed | 10,549 | `4d5a056605ab6d7a614507f0462731a9dfc854fe87e00127760c50d39e4dfdd1` |
| `server/services/characterHpService.js` | changed | 26,349 | `517853dc450d8845da3f1d608407ef426e463475efad100fda9af2eddbf4477e` |
| `server/services/chaseService.js` | changed | 18,373 | `d2428bcfb06484c9b361d2cb59ad5342ed932fdaaa499fc838255f703896c0d0` |
| `server/services/combatFactsService.js` | changed | 14,728 | `bf749418069f6ff98190d6a57480814dda31340f0884186c66f7f37d53acdb21` |
| `server/services/combatHouseRules.js` | changed | 6,723 | `8c11f66c3910f46746047b66cabaa4313905abe8a3ecb4208d5cc1114b5303c4` |
| `server/services/combatLoopService.js` | changed | 34,968 | `c283a7edab3a297f8f19d4891cbd60732e2d9c8ff8c791476934a81bb770aac7` |
| `server/services/combatMarkerService.js` | changed | 125,355 | `04b282ff9f060b76a6729308f1b7ccd512249232be61f3b8712ba05ac5926702` |
| `server/services/concentrationService.js` | changed | 13,539 | `63cc18daa0d4672229aba134b718dc478fb9fe683bacbb438200f12b3e2de9ab` |
| `server/services/conditionService.js` | changed | 57,287 | `e5fa632c412173648240830440cea26c49500781bdd90fa1e7d4f0b2e7a66dbb` |
| `server/services/defeatOutcomeService.js` | changed | 66,397 | `9abf9224452adc1b3790fe48a8ae1dcdc430bbac9033bc248bb1df9b955ca53a` |
| `server/services/diceSpendService.js` | changed | 7,486 | `8be41034701326a1c80cf9a3d682e2e96b738cabe98ade0a2d1a3de9ec1b25f4` |
| `server/services/dmPromptBuilder.js` | changed | 219,506 | `19574d43ee2e4a3353d3cd10cb818ae7dfe0d251910a0f8785bdda99bec4f663` |
| `server/services/enemyCombatService.js` | changed | 36,377 | `5eb0371b3a115f6310db97c7734f782c18a96cba02e59843120bc97620f3991d` |
| `server/services/enemySpellService.js` | changed | 94,169 | `c65f14e297c720750baa150095ac977680f2422dac4179d3dea1d679265c6f19` |
| `server/services/improvisationService.js` | changed | 17,026 | `226d96c916af812bd2a83b1d2ea2707b7843cee4e286e0ec1cf6e1b685d8f6bd` |
| `server/services/lastChanceService.js` | changed | 9,316 | `fa97df1d4052a7d05991fd6c25cd80864a36eba19f46e99c1dde1a2c420903f9` |
| `server/services/lifeHouseRules.js` | changed | 21,703 | `79d98c7f00d75691844365e0370950d407625c5ede2d19cca3a54ef86e4b4415` |
| `server/services/markerPipeline.js` | changed | 8,668 | `e1b1239edda1b4f6f83d53022244ba4c20582b206cfc7aa7f0b2373f26548627` |
| `server/services/markerSchemas.js` | changed | 80,824 | `d53ab196ea16a1d67e3e17274886f4648bdf3329837025fff8889ec8e2fa10f4` |
| `server/services/martialFeatService.js` | changed | 91,008 | `507edea16aa90e69a690c09da1d55cf82c4a99a448554c00b71cf1a54edc4c1d` |
| `server/services/meetingService.js` | changed | 19,697 | `9548e724638602d7983bb01320d33302f825ed10cc30e935b827fd49b6d7f775` |
| `server/services/movementService.js` | changed | 31,075 | `6e0316e85cfd4b96f609257fc4cea6c7def35418765e3d6ccc4ce7a4acfed1b8` |
| `server/services/partyAttackService.js` | changed | 154,584 | `f4c230cd97086593c32aef68dbea590fd57652ccf49eed0c16343209c8eeda7e` |
| `server/services/playerRollService.js` | changed | 8,152 | `f82af50cbf31d8becdc0ae45b025048d772ecaf274d79af5048597b799c0665e` |
| `server/services/reactionOfferService.js` | changed | 24,523 | `1109a05e677ace99403683877bceb9af9e5d640634f4cc7546829b860d32c832` |
| `server/services/reactionService.js` | changed | 4,674 | `118c40958d8fe2bba1e3edb3e80553d2fbb41b1e156b4c029352b80fc027ddeb` |
| `server/services/restTimeService.js` | changed | 66,424 | `fc8ac6817923733b69a586689fc2d0bfd231e5258d1655474617cd4e9101e4b2` |
| `server/services/rollRequestService.js` | changed | 84,609 | `31d22add76d35369a26988385687362900fa30233ff70a3eb2d94f0cdec18e45` |
| `server/services/spellCastService.js` | changed | 123,658 | `17c6bc9f86e4730905cc33fb74b899441c055bf576fcc35016864a7f341d2b60` |
| `server/services/tableVoice.js` | changed | 14,258 | `a6c2e593bc41b2bc177ce01de500c092248bacd0110291835162498ca59e7626` |
| `server/services/turnLedgerService.js` | changed | 23,150 | `8c61dd3f2fd24d8e76e62eb146d847b132eab8a8fce8b0d70d4300c02e154b10` |
| `server/services/usageDieService.js` | changed | 7,452 | `dc0e6ab699b1b02ac4770548704eda6decbb5b92bd0348f175adb36536140718` |
| `tests/combat-decisions-followup.test.js` | new | 20,688 | `ded3275ffb4d307d6895f49df2d2b7f187c60c6afedcb7cbbaab3f1143d5074a` |
| `tests/combat-review-life.test.js` | changed | 10,900 | `0f5c60d42cea9cf0b34547b4919b5dab86942b7a5edbec4db45373fae87ae7d4` |
| `tests/combat-review-manoeuvres.test.js` | changed | 21,227 | `c2064cfae765e8f6fcdde4444495fd8dab7edd06f6503c2d2e9f6d81ce529f67` |
| `tests/combat-review-reactions.test.js` | changed | 9,270 | `6e6321645bd96131e4650b3a56faab30ec6b779bfe61f8481db636a1ec729908` |
| `tests/combat-review-world.test.js` | changed | 29,742 | `73d69b5c216444190d584c6e0a79f30eaa5242482c439791bfdc8324ad218697` |
| `tests/defeat-outcomes.test.js` | changed | 48,162 | `8b7381d5d615ec3644800deb22998be98358f0c2f82b51088731010d73625d57` |
| `tests/economy-basis.test.js` | changed | 24,211 | `ce5f3e42bbadb4c76db16dff0b8810503de979bf4d00baff53a2b4df6616f6a8` |
| `tests/live/combat-decisions-live.mjs` | new | 20,529 | `0e98c1a224b693bd39427353fe3b86c7eb894ee5a7ea86291c4cbc14435f3d42` |
| `tests/marker-strip.test.js` | changed | 11,268 | `cc54f8d2a3d7e4543d8061d82a3eeaeacd794f1a2278ba90359691210f27b695` |
| `tests/pc-conditions.test.js` | changed | 19,333 | `46d903e3a82a4c470d56e7f15701a9cd0117dbcd056876169a9da90d6fa861e5` |
| `tests/revivify.test.js` | changed | 14,420 | `ada0d0f0a5c7b083cec1494f1c77014bb578f9f50ba78b7acfce71ddab62aad9` |
| `tests/spell-catalog.test.js` | changed | 7,011 | `b04083ebc87709cd23dbeeb03a0a661aeafecb65b6ebdd95750810b2995c17a8` |

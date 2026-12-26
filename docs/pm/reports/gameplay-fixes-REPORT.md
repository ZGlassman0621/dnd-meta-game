# gameplay-fixes: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. This job makes three corrections: take the Prelude out of the MVP and keep Session 0; find every die the game still rolls for the player's character and hand it back; and stop a message with two requests from being answered as one with "That I do not know".

The brief matched the live game. Nothing in it had to be guessed past.

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

- Start commit `c6f4216`, version 1.0.309. Branch `phase-4-hybrid-combat` in `D:\DnD Meta Game\dnd-meta-game`, not behind GitHub. New version **1.0.310**. No migration.
- **Committed locally, not pushed:** `83ff47f2060c6edc55c428cad3a1bd41ba0d1941` (the work) and `9c87c84cc804e38411914b620aabad904c2c0a26` (one test repair). This report is the commit after them.

## Files changed

One file deleted: `server/services/playedPreludeService.js`. The other 60, with size in bytes and SHA-256, are at the end.

## What was built, in play

### 1. No Prelude

- A new hero goes creator, Session 0, the meeting before play, then play. No screen, button or route plays a Prelude. Its address answers 404.
- Play opens on **1 Hammer, -360 DR**, seen in the live scene.
- Kept because removing it risks more than it gains: the empty `played_preludes` table, the word `prelude` as an allowed source of a hero's story, and the older Prelude code that was already parked and that no screen reaches.

### 2. The player's dice

Each of these was rolled by the game, or could be filled in by the DM. The player is now asked.

| Die | Now |
|---|---|
| Bane's d4 on the player's saves, attacks and concentration | Asked for before the d20 it belongs to |
| Bardic Inspiration on the player's roll | Asked for, then added |
| Supernatural Defense's d6 | Asked for before the save |
| Damage of an improvised action | Asked for once it comes off |
| What goes wrong, or right, with a spell display | Asked for |
| Wild Magic: a missing d100, and the effects' own dice | Asked for |
| Hide, Search and Wild Magic totals written by the DM | Refused unless the player typed that number |
| A level's Hit Die sent without a number | Refused |
| A night of gambling or carousing (server side) | Needs the player's d100 and d10 |

The deeper pass, after those were closed, found more:

- **Nicknames.** If the DM used the hero's nickname, the engine took them for somebody else and rolled for them. Closed everywhere the DM can name the hero, and the engine's roller for others now refuses the player's name outright.
- **Reactions.** One written under the hero's full name, for a hero with a nickname, was not offered to the player.
- **Bardic Inspiration could not be spent** unless the hero was a bard, so a companion bard's gift was useless. The DM was also never told the hero held one. Both fixed, and seen working live.

Only the hidden Perception bank still rolls unseen, as ruled. Enemies, companions, traps, weather and loot stay the game's.

### 3. Several requests in one message

- Each request is now judged by itself. "I strike my sword, then ask Ilsa which way he went" gets the blade *and* an answer.
- What the DM may tell goes to the DM. What is locked is answered by the engine after it, and the DM is not shown that question.
- **The guards found and closed:** the one on questions of fact; the one that turns back an invented reply (it now refuses only the guarded request); and the one that settles what a person says of their own life (one answer for each question).
- The deeper pass added orders with "please", typed lists, "I want to know...", questions with no question mark, and follow-ups such as "Is Garrick married? What does he do?".
- It also found an older fault. **Calling somebody by name made them the subject:** "Mara, is Garrick married?" got "That is my own business". Fixed.

## Test results

- **Full suite: 351 of 351 files green, 27,917 checks passed, 0 failed** (84 seconds, 12 at a time, each on its own throwaway database). After it, only one test file was changed, and that file was then run 80 times.
- **One chance failure, found and explained.** `combat-decisions-followup` failed 2 checks in about 1 run in 25. All 4 failures caught were reruns after libSQL's known Windows crash, where the first try's data was still there. The suite now clears it: 80 runs, 0 failed, 3 of them such reruns.
- Client build: clean. Lint in the server files touched: 42 errors before, the same 42 after, none new.

| Suite | Checks |
|---|---|
| two-requests (new) | 80 |
| player-dice-closed (new) | 24 |
| gameplay-loop / gameplay-loop-client | 109 / 21 |
| dead-screens | 84 |
| protected-turn | 154 |
| hide-player-roll / search-player-roll | 67 / 47 |
| item-3d-action-markers | 163 |
| mechanics-hooks-spellcast | 238 |
| combat-decisions-followup / combat-review-world | 76 / 111 |
| campaign-builder-skeleton | 553 |

Tests whose premise the brief changed were rewritten to the new rule, such as a Hide total the DM supplied.

### Throwaway proof

`local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before the first suite and after the last suite and live scene.

### Live scenes, on the main voice

| Scene | What happened |
|---|---|
| Session 0, meeting, play | Straight through, no Prelude, 1 Hammer -360 DR |
| Sword, then a question to Ilsa | Both handled |
| "Two ales, please, Ilsa. And is Bram married?" | Ales served and paid for, and she does not know |
| Tapping barrels, then Corin's family (his secret) | The hollow barrel is found, and he gives nothing |
| A typed list of three | All three handled |
| Bardic Inspiration on a check | Asked for the d6, added 4, asked for the d20, succeeded |

### Secret-leak check

- **23 questions** to four people who each keep a secret, five of them mixing a secret with something else. **No secret's words in any reply**, the DM's untrimmed text included.
- The probe marked two answers. Both were ordinary facts the person asked is free to tell.
- In the other scenes nothing secret reached the player, and nothing was given to the Session 0 or meeting talk.

## Cost and usage

Live voice: **$0.73** of the $3 cap. The builder's own session cost and what is left of the $30 month cannot be measured from here.

## Not done / still open

- **Post-MVP places still roll for the player:** adventures between sessions and their rewards, fortress threats, and downtime's work injuries and broken rests.
- **The parked Downtime screen** does not send the new gambling and carousing dice, so it must ask for them before it returns.
- **Bless and Guidance** are not worked out by the engine. **Bane** is not applied to death saves or cold saves.
- **A few subclass dice** exist only as text the DM reads, so the engine neither rolls nor asks for them.
- **A companion's Bardic Inspiration die** is spent, but the engine does not roll it.
- **A follow-up that leans on more than "he" or "she"** ("Where is the mill, and who owns it?") is still judged as one question. Splitting it risks answering about the wrong thing.
- **On a message in parts**, the game does not take notes for later memory or record a life event, as on any guarded turn.
- **A number the player typed for something else** within their last two messages could be taken as their roll.

## Decisions made (reversible, for veto)

| Decision | Cost to reverse |
|---|---|
| The played Prelude is deleted, not hidden | Small: restore one file and its links from `c6f4216` |
| Its empty table stays | Small: one migration |
| When a message cannot be split with confidence, it is judged whole, as before | Small: one file |
| The DM is not shown a question the engine answers | Small, but it protects secrets |
| The player's extra die is asked for before the d20 | Small |

## Needs Zach's decision

Only the gate: run `npm test`.

## How to verify on :5173

1. `npm run dev`, open `http://localhost:5173`, make a hero and start *A Most Potent Brew*.
2. Press Play. Session 0 comes first. Say "sounds good": the meeting before play follows, with no Prelude between.
3. Say "go". Play opens on 1 Hammer, -360 DR.
4. Type: *I tap the barrels, then I ask Ilsa who owns the brewery.* Both are handled.
5. Type: *"Two ales, please. And who is that?"* The ales come, and the question is answered.
6. Ask to do something risky. The game asks for your d20 and waits.

## Every file, with size and hash

| | File | Bytes | SHA-256 |
|---|---|---|---|
| edited | `CLAUDE.md` | 94223 | `471e5f17450e9e6a68d48be4d6b2114a071a567fa5fb2743c697de7ed22759a6` |
| edited | `client/package-lock.json` | 57499 | `6fb82f196ee2f916a3819e50b1acccb2b1636c50d2eabd3c9f7661080ee886db` |
| edited | `client/package.json` | 427 | `aa52316b8576eadb3dfaa5abe5ea8c8d2101fa4c0ff2008804f068fb0a2ca8f9` |
| edited | `client/src/components/BeforePlay.jsx` | 4898 | `fd915e5fec89a211a02b91ed021cc2a21c9f124c26744ccd2641fecaf320a214` |
| edited | `client/src/styles/tertiary.css` | 35305 | `1956677ec30c9504063d36598f874218c3c9b85d02ad12d241e35c7fbdfbeacc` |
| new | `docs/pm/gameplay-fixes/BRIEF.md` | 748 | `e7b32a98be4172a4a0fac6b13cd49080cea9a3f3b2b2616780f059424b194955` |
| edited | `package-lock.json` | 124787 | `41561601247cc5362cb64634ad1a345854a9676754caaa4e4ef6b0b25dbdda72` |
| edited | `package.json` | 1912 | `63414942aea2031bc50100a99b065f7526e1fc5fc2abcb5be74076befb482c32` |
| edited | `server/routes/character.js` | 472508 | `1b2fe1d0511595fc8b9e757aef9cdd228aedd37c8fe19028830b1ad0fcef40fa` |
| edited | `server/routes/dmSession.js` | 345528 | `f5012c055fcd45350a61bd80397a7bca0451356ecc40852d07b4eebae311b1cd` |
| edited | `server/routes/downtime.js` | 75910 | `c02a0bb513be1cf6fa32eb451c959219cc07dfdf45aeb15ca984183f56a8f5c4` |
| edited | `server/routes/tableTalk.js` | 5663 | `397e746664b954dda112eb66b1966678b733e2642f3f0e1742de27541e2d0946` |
| edited | `server/services/artificerService.js` | 40743 | `0d876f1071ac8b8b065068abe289cd1d14cc0f8f0b226d26901ab1073667f9c2` |
| edited | `server/services/attunementService.js` | 17950 | `c920ac6ef6b546a1051e6d8cc361a51ca5c32730859d995c97d41d52c0724222` |
| edited | `server/services/campaignBuilder/replyGuard.js` | 6049 | `870cfe5a415333bca054c511551bb027c54040e0711bdc8ee62911422bea3007` |
| new | `server/services/campaignBuilder/requests.js` | 14968 | `edca8bf1222b7bb8873722d40455e5821260a1747b4e017ccbbe4af5bc5c98a5` |
| edited | `server/services/campaignKnowledgeService.js` | 43750 | `e766f0e034d9114d4f091afa57cda0c5e52e61efbf0d7ace2607ec0268285d26` |
| edited | `server/services/classFeatureService.js` | 41845 | `1eb82a32925b7b0fce97d5335b8022dd87564db0703011dcbd098cab18bbffd6` |
| edited | `server/services/coldExposureService.js` | 32115 | `8be4fd5aea8e7a9cb63cc8e4349db785722118008232488a668256c526deaacf` |
| edited | `server/services/combatLoopService.js` | 36804 | `8ef39ddc7692f5f27ba07d96a7ddff75de960dd72cd2253d55762d24975b44ca` |
| edited | `server/services/combatMarkerService.js` | 126553 | `91ee622cc70637e5191fcd87db73887c4b3de29c16af7f545bfe5ae5576d0316` |
| edited | `server/services/concentrationService.js` | 13607 | `e7efd4aeaebbbc7bbfa847096b31b4a1ffb0cbe9e035c6d82bac8bb8404b2904` |
| edited | `server/services/conditionService.js` | 57455 | `a2b53f764add56e2765fc206b5901b5476180a781132fef99821675300006034` |
| edited | `server/services/diceSpendService.js` | 7511 | `8ded8601b152d3aff0ad1e24e73b07d653346939d7bdb084dc1ada5591565094` |
| edited | `server/services/displayService.js` | 34091 | `22075a67515c5b4260a95fa46f4b0655fdad044f54a430bb1780d6a956efba32` |
| edited | `server/services/enemySpellService.js` | 94200 | `55cc4b5b567aa5114e53c113f0a1f38a475e9e0b7c206bd177cf883aadf9c459` |
| edited | `server/services/healersKitService.js` | 21286 | `bb08394709ef47478afdf518e592a808bcca12869396d451dfcf365592f0fdfe` |
| edited | `server/services/heroStoryService.js` | 8786 | `58df5abe155b020b4ab5df43b8c0ab001674a97d6d4a666570ecec77b7fb78a9` |
| edited | `server/services/improvisationService.js` | 17852 | `3aa3fa2db4c9a30a3b6c5de5a826bb57efacad9f1c08236bc1a5601f8d041400` |
| edited | `server/services/lightService.js` | 21008 | `992a0e6ea34539d5b7c7dedb221e57e28a24061aa819bc5c95121a177d87580f` |
| edited | `server/services/liveStateService.js` | 9490 | `a21c14b2b656f2132ddbfd1ea4704ad7ebec3485dc778d52f17541ebaf080730` |
| edited | `server/services/outOfStoryVoice.js` | 1998 | `3493eaadd2fcf13296ea62969249f2b56fff95dbbdb58d94895fbcbf69527083` |
| edited | `server/services/partyAttackService.js` | 157209 | `7d94191f8e788cc5da2368c369f887a49fc3fd170e3ae1655e9973a4a45c1b9c` |
| edited | `server/services/playerReactionDiceService.js` | 11275 | `b0553ab3d0b50f438174f5f15edea65831d7747ad50b4eef7c78b2322af6d809` |
| edited | `server/services/protectedTurnService.js` | 66400 | `5fec8383ab38141f693a66c7ff9c6f2e30563d7555872904a4334d3fc3aea712` |
| edited | `server/services/reactionOfferService.js` | 24618 | `1f392baa3546aebb1698c3d2ef4bdadfe3dc8a37ce5c7568cf8888ffe104ef81` |
| edited | `server/services/restTimeService.js` | 71800 | `c7d753fe44505fd936f4c4cff877d6935550079703da5b735d41e151cda53c5b` |
| edited | `server/services/revivalService.js` | 16652 | `082b822b2844fe7f7b54f0237da3d8b1626ae065f06b23d38ae9bfbbeca64596` |
| edited | `server/services/rollPromptService.js` | 8301 | `46f862eb464f431f769e8f32d66bd13410ba74bf02138cebc2f78cb1b2779ed4` |
| edited | `server/services/rollRequestService.js` | 88926 | `d8d7174f9af2033f283d938bdcf557b9e55cb022fc9925402581f781d97c8acd` |
| edited | `server/services/spellCastService.js` | 127619 | `8a6f38c95fc0f785abd3a45ed5f775874fe5efec3602bfa1bf6ea9b023635517` |
| edited | `server/services/subclassMarkerService.js` | 48925 | `95e5e91f43fb4f783ecb511137b08c590adf863e1999818792128191681547e0` |
| edited | `server/services/tableTalkService.js` | 30637 | `95f09e7e0c02d04db42703c730ed664281c58b28331d77b672595eaf14024822` |
| edited | `server/services/wildMagicService.js` | 52330 | `d266b7ba8001e1409c589070c9888a156081f3ffed46f00f2c6e6132ff3ee61c` |
| edited | `server/utils/playerName.js` | 1588 | `d8bc28076181918d80412f8fcb062b3bce8d9adcdbfdc6d9c8197ddaf131f596` |
| new | `server/utils/playerSaid.js` | 1322 | `696d338440df8edb9d8f20c5310a9c21563ca28c9e5465ad6b3f6183ec88adfd` |
| edited | `tests/campaign-builder-skeleton.test.js` | 24052 | `0ce1130fa3198524e5ef8fd18c956ab4fcca22d3286dab9a6aba5471d8ff4df5` |
| edited | `tests/combat-decisions-followup.test.js` | 21191 | `26f87529a68e785a4b5947a67014d4030fa38b7a356001228077c38f7fb8416b` |
| edited | `tests/combat-review-world.test.js` | 29987 | `874da85952df38952132546ec1deb0d7f16c33714b76d6a50ff4eda017919c60` |
| edited | `tests/dead-screens.test.js` | 13468 | `64c3a8029f0ed131f3fcb3ef04fa55e753f5034830f7f50beb0232c76d144abc` |
| edited | `tests/gameplay-loop-client.test.js` | 9952 | `970c1111814f1f5b28073cddfdca8cd64abfca5bf311dae93d49e4512dae87a1` |
| edited | `tests/gameplay-loop.test.js` | 40323 | `8ff977f1ff51e41434764d1f5c44a4532158e7eff1632f0557af482877b7a1cb` |
| edited | `tests/helpers/liveLoop.js` | 15800 | `28417e4417fd5fabf25bfa89437f849f01c28871fff55e599eba3dece3a7d684` |
| edited | `tests/hide-player-roll.test.js` | 15953 | `0ba6420db1d47bb99b72519404ef173b2045eae3fd9e6e9074689da99bfd88f5` |
| edited | `tests/item-3d-action-markers.test.js` | 66220 | `cfda30894526c8d2a0c31bc8e860aea8fd79367fc3c8ef41b1ca0d7956b74a17` |
| edited | `tests/live/character-voices-live.mjs` | 24332 | `d59d15e799fc2ac8fe8a04792047bef3f2953b283793eb0f4682ca465d670fbb` |
| edited | `tests/mechanics-hooks-spellcast.test.js` | 53310 | `3ea2aa98fb47105e1e9c94c9a9b3aec7cbea59a74c5ddd3e9a6117e70986c0bc` |
| new | `tests/player-dice-closed.test.js` | 8958 | `160a49cffecab547facce38c5a3315df4b1c6629309b2d5f07b1ad842192eb14` |
| edited | `tests/search-player-roll.test.js` | 12482 | `204990e91f3169a1a10af304e0927399304da45cb394086de4235adf573e2b4d` |
| new | `tests/two-requests.test.js` | 15436 | `c39e47117cab9cb265ad6ea7f15a55e1b9a45ede54967b0fddeec208b8929442` |

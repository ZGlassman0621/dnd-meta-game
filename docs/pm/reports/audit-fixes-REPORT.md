# Report — audit-fixes (2026-12-21, v1.0.284; Revivify added in v1.0.285)

Builder: Claude Code (Opus 5.6). Brief: `docs/pm/audit-fixes/BRIEF.md`. Audit fixed: `docs/pm/reports/codebase-audit-REPORT.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero; an AI plays the Dungeon Master, the townsfolk, the companions and the monsters, in a world that remembers what happened. The engine keeps the rules, dice, items and gold; the AI tells the story.

**The job.** The audit found places where ordinary play breaks (B1–B10), places where the game quietly does the wrong thing (W1, W2, W5, W7) and three display mistakes (C1–C3). Fix each one, with a test that fails without the fix. No redesign.

**Where the brief and the live game disagree.** One conflict, in B3. The brief says the starting package puts the weapon in hand. The game also refuses most cleric spells when both hands are full. A new cleric with a mace in one hand and a shield in the other could then no longer cast those spells. So a caster whose package has a shield keeps the other hand free, and the engine draws the carried weapon when they attack. Everyone else gets the weapon in hand, as the brief says. This is decision 1 below.

## Verdict

**BUILT + GREEN on the suites run.** The full gate was not run; Zach runs it. Nothing was played in a browser or against a live model.

## What was built, item by item

"Fails without it" means the new test was run against the old code (commit `2b2c560`) and failed there.

| Item | What the player gets now | Proof (test group) | Fails without it |
|---|---|---|---|
| **B1** Return to a session | The same story text as in live play. No hidden notes, no secret target numbers, no opening instruction. The roll the game was waiting for and the fight tracker come back. Sessions from before this fix are cleaned up from their stored history. | Server B1, client B1 | Yes |
| **B2** Short rest | A new character has Hit Dice and heals on a short rest. An existing character with none stored gets the right dice for their class; nothing on them is reset. | Server B2 | Yes |
| **B3** Weapon in hand | The best melee weapon of the starting package is equipped. An empty-handed character, old ones included, draws a weapon they carry when they attack. The weapon the player names wins, and a punch stays a punch. The suite that protected the fault is corrected. | Server B3, `creator-next-stage5-validation` | Yes |
| **B4** Delete a campaign | A played campaign deletes completely. If anything goes wrong, nothing at all is deleted and the page says so. Characters stay. | Server B4, client B4 | Yes |
| **B5** A failed turn | The typed words and dice come back on every kind of failure, and the DM's last reply stays on screen. | Client B5, five failures | Yes |
| **B6** Server stopped mid-build | The campaign reads as failed, so the rebuild button is offered. | Server B6, client B6 | Yes (server half; the button already worked once told) |
| **B7** Clear History, Abort | Both work after real play. If the server refuses, the page says why. | Server B7, client B7 | Yes |
| **B8** Failed backup | It is logged and the game goes on. | Server B8 | Yes |
| **B9** Resting | Resting never opens the downtime box. | Server B9, client B9 | Yes |
| **B10** New Campaign retry | Retry continues from the step that failed, without making a second campaign. | Client B10, a failure at each of three steps | Yes for the first two steps; the third already worked |
| **W1** Session end | Items and gold that changed hands in play are not applied again. | Server W1, client W1 | Yes |
| **W2** Story loot | A Silver Locket stays a Silver Locket. Only an exact name matches a shop item. | Server W2 | Yes |
| **W5** Death | "*Name* has died. Their story ends here." appears in the story and in place of the text box, with one button: End Adventure. No more turns and no new adventure for that character. **If a companion can still cast Revivify, the player is offered that instead** (next section). | Server W5, client W5, `revivify` | Yes |
| **W7** Haggling | The shop has a box for the player's d20, and there is no haggling until it is filled. Companions' rolls are still made by the engine. | Server W7, client W7 | Yes |
| **C1** Experience | Shows, for example, 45/300 XP and a true percentage. Level 20 says "Highest level reached". | Client C1, server B2 | Yes |
| **C2** "+500 XP" | The button is gone, and so is the server address behind it. | Client C2 | Yes |
| **C3** Roster dates | Today, Yesterday, or the right number of days. | Client C3 | Yes |

**Revivify (added after Zach's ruling, 2026-12-21)**

Zach ruled that a companion's Revivify brings a dead hero back, when it is cast within a minute and the party has the materials.

- **The offer:** when the hero dies and a companion can cast it, the game names that companion and shows a second button, "*Name* casts Revivify". Reloading the page keeps the offer.
- **Who can cast it:** a companion who is up and able to act, has the spell, and has a spell slot of 3rd level or higher. A recorded spell list decides whether they have it. Domain spells always count. If no list was ever recorded, their class decides.
- **The cost:** a diamond worth 300 GP or more from the party's pack, and the slot. Both are spent only when the spell is cast.
- **In a fight:** the companion casts it on their own turn. If they fall first, nothing is spent and the death stands. An enemy can counter it.
- **The minute:** ten rounds in a fight, counting the round of the death. Outside a fight, the offer ends once the game's clock moves to another hour.
- **The result:** alive and awake with 1 HP. Other conditions stay, and one level of Exhaustion goes, as the 2024 rules say.

With no such companion, slot or diamond, the ending is as described in W5.

**Faults of the same kind, fixed along the way**

- **Downtime box (B9):** its Start button failed for every activity, not only rest. It works for training, study and crafting now.
- **Undo at session end (W1):** Undo restored an old copy of the pack and purse. It now restores what the character held just before.
- **Items used up at session end (W2):** using up a "Ring" could remove a "String". Names must match now, and "Rope x2" adds two ropes.
- **Shop stock (W2):** the code that adds a story item to a shop used the same loose matching. It is exact now.
- **Deletes (B4, B7):** the new test reads the database's own structure, so a future table that would break a delete fails the test.

None of W3, W4, W6, W8, W9, W10, B11 or B12 was touched.

## Test results

- **New suites:** `audit-fixes-server` 70/70, `audit-fixes-client` 56/56. On the old code: server 43 failed, client 29 failed.
- **Affected suites:** 185/185 files green, 19,922 assertions, 0 failed. These are the suites that touch any changed file. They ran side by side, each on its own throwaway database, not through `npm test`.
- **Port 3001 and scenario suites, run one at a time:** `integration` 498/498, `campaign-import` 125/125, `scenarios` ran to the end (a walkthrough that prints no count).
- **Revivify, v1.0.285:** new suite `revivify` 29/29. The 77 suites that touch the changed files were rerun: all green, 5,817 assertions. `integration`, `campaign-import` and `scenarios` were rerun and pass.
- **`vite build`:** succeeds, with its usual large-file warning.
- **Lint:** no new errors or warnings compared with the old code.
- **Saved data:** the database change was applied twice to a copy of the live database taken today. Every character's items, gold and gear were unchanged. The live database itself was not touched; it updates when the server next starts.

**Client tests use the page.** They click, type and read the real screens in a simulated browser. They do not search source code.

**Existing suites changed**

| Suite | Change |
|---|---|
| `creator-next-stage5-validation` | Expected no weapon in hand; expects the Greatsword now, and a free hand for the shield cleric |
| `creator-next-stage4` | Column count 65 to 66 (Hit Dice) |
| `campaign-play-slice` | Its "still building" check now has a build really running |
| `campaign-secrets` | Uses the one remaining delete. Also fixed an old random failure, seen once in this job: it looked for the name "Adelaide", which the prompt's random name list sometimes contains |
| `marker-strip`, `campaign-start-flow` | Two checks that searched source code are replaced by the page tests for B1 and B10 |
| `campaign-start-flow`, `return-loop` | One older source-searching check in each was updated for the death ending and still searches source code |

## Cost and usage

Not measurable from this session. No paid model calls were made by the tests.

## Not done / still open

- **Revivify on a dead companion does nothing.** The slot and the diamond are spent, and the companion stays dead. This is older than this job and was found while building the hero's side.
- **Not checked in a real browser or with a live DM.** The steps below do that.
- **Lines the page writes on its own** (such as "begins 3 hours of Training") are not in the saved story, so they are missing on return.
- **Sessions already open when this lands** (there are two) apply no items or gold at their end, because the game did not record what they had already applied. Anything found only in the story there must be added by hand.
- **Session end when the game cannot tell:** if a listed item might already have been given, it is left out. A rare missing item was judged better than a duplicate.

## Decisions made, for Zach's veto

1. **Shield casters keep a hand free (B3).** They draw their weapon when they attack. To reverse: small, one rule; new clerics would then have to put the mace away to cast many spells.
2. **Death is final unless Revivify is cast in time (W5).** One plain sentence, then only End Adventure. Slower spells such as Raise Dead do not work on the hero yet, and there is no death scene, memorial or new-hero prompt. To reverse: small for the wording; a fuller death flow is its own job.
   - The player presses the button; the companion does not cast it unasked. The 2024 rules let the dead refuse to return. To reverse: small.
3. **Clear History hides, it does not delete (B7).** The DM's memory of the campaign depends on those sessions, and deleting them would erase it. To reverse: small, but real deletion loses that memory for good.
4. **Deleting a campaign keeps the characters and their own records (B4),** including their past sessions. To reverse: small.
5. **Aborting keeps recruited companions and established facts (B7).** News told in the aborted session is told again. To reverse: small.
6. **The engine records item and gold changes during play (W1).** This is a new log in the database. To reverse: medium.
7. **A new development tool, jsdom (tests only).** It lets tests use the real pages. It is not part of the game. To reverse: small, but the client tests go with it.

## Needs Zach's decision

1. **Should slower revival magic work too?** Revivify now does. Raise Dead (within ten days, a 500 GP diamond) and stronger spells do not, so a hero nobody can revive within the minute is gone for good. Making them work means deciding what play looks like while the hero is dead, for example the companions carrying the body to a temple.

The gate itself is also Zach's: run `npm install` first (there is a new test tool), then `npm test`.

## Verification evidence

- **Repo:** `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, built on `2b2c560`.
- **Code commits:** `521d491193c7c31932528b9c9a2b431bb2e538c1` (the audit fixes) and `714e3d70f0c8fef509342684163a9aed6be9b6ae` (Revivify). This version of the report is in the commit after them.
- **Database change:** migration 135 (`server/migrations/135_audit_fixes.js`).

**Steps at http://localhost:5173** (restart the server first)

1. **C1, C2, C3:** open the roster and read the "last played" dates. Open a character sheet: the XP line has real numbers and there is no "+500 XP" button.
2. **B3, B2:** create a fighter with starting package A. The sheet shows a Greatsword in the main hand. Get hurt in play, then take a short rest: the game asks for a Hit Die roll, and the reported number heals.
3. **B1:** in a session, do something that asks for a roll, then reload the page and return to it. The story reads the same and the 🎲 line is still there.
4. **B9:** type "I take a short rest". No downtime box opens.
5. **B5:** stop the server, send an action. The words are back in the box. Start the server and send again.
6. **W7:** open a shop and add an item. Haggle stays unavailable until a d20 number is typed.
7. **W1:** buy something, then end the adventure. The item and the gold are not applied a second time.
8. **B7, B4:** clear the history, then delete a test campaign that has been played. Both work and the character is still there.
9. **B6:** start a new campaign and stop the server while it builds. After a restart, the campaign offers to build again.

W5 and Revivify need a character to die, so the tests are the easier proof.

**Changed files** (size in bytes, SHA-256)

`package-lock.json` is listed as committed. The copy on the PC differs: `npm install` was run there after the first push, and that change is not in this commit.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 64207 | `789b6c9ecb052e8a531ca5793116c86688aae4c8ced1d39a118a7103e8b020dc` |
| `client/package.json` | edited | 427 | `469bff0e62027d843e8db3aaaed9ec140cd91f9f73fade2d8f61191861cb697e` |
| `client/src/components/CampaignsPage.jsx` | edited | 40922 | `a232681c1694b16e9ce8c425c9324a270af28845c69021427434a6c63dbbef8e` |
| `client/src/components/CharacterSheet.jsx` | edited | 277215 | `62c5b2a1ca97ec6d2b5112c5ac51fe4c907b64ef04e1aaf996d9a0591c9f9f81` |
| `client/src/components/DMSession.jsx` | edited | 134461 | `bd07fc895e20ff934c57659d91c49b33cde4db8fc6bf3c0a51391bea20f99a38` |
| `client/src/components/SessionSetup.jsx` | edited | 19944 | `d4d49be83b89fab2a386636613fc6e2177ed8c9b3d0bc908e3f7721de06b9787` |
| `client/src/components/creator/HomeFlow.jsx` | edited | 15403 | `1e0fb30086f640db9b39c5259b26fc002f0b6b42f7092b1cbb8537d85d6d4e76` |
| `client/src/hooks/useMerchantShop.js` | edited | 3357 | `958c06d657ed2a67eef9d211bc56e3ac90f2d1925a10a19a3f2b5d3a8129de30` |
| `client/src/utils/serverTime.js` | new | 1066 | `05c911ec0fd3dc0a70a201d1580c3a8c479a12270a88afc164f0d46269ba887c` |
| `client/src/utils/xpProgress.js` | new | 782 | `1b383ea5042b7e95cfc2c4fba8e7c38044ddb2aab16e44b28e071790bca4b20a` |
| `docs/pm/audit-fixes/BRIEF.md` | new | 3881 | `41ef6cf709b5be9e3d14b0772259cbefd5b1f6da0cdc3f3241a63c79a4fbbf20` |
| `package-lock.json` | edited | 121571 | `48881444903230de1e9bec63ddfde4c9dedd19f8105546f98d5610c36344903b` |
| `package.json` | edited | 1912 | `110c048b05eb107c1d9fbd02d62d971592068834f52bd064178f6311ea53a5c7` |
| `server/data/merchantLootTables.js` | edited | 80445 | `e37a5da716850ebe75683f4305a11fdb046818221eb1dae3ca7023b05ff7badd` |
| `server/migrations/135_audit_fixes.js` | new | 3450 | `3473a68177979f9c3819664406ffbef1c2a7e82d3d73875c11b8ff7d8b4bdc89` |
| `server/routes/character.js` | edited | 468663 | `ee5402f84044b1079cf425eeaf039f5f3d42698741a73dbc42bae935c9302c9c` |
| `server/routes/dmSession.js` | edited | 297095 | `aa8ed4b81c3ab28d9dcbc7b6e7451174737dfa57e24de934e73ae1978ea448d2` |
| `server/routes/merchant.js` | edited | 12246 | `1f15d613456ea09e3bed3407cf2f2eac6e52fcfa1b183a2048f84ad41d0205b1` |
| `server/scripts/backup.js` | edited | 7739 | `33527e5dc38c5ce11c38dd1958c320e863a7020b3f7d52fd7b20ac2caaa3053f` |
| `server/services/buildsInProgress.js` | new | 904 | `344d777cbc534956b34d79100db11d8f98f5925499436871bbb023bd5577aa2b` |
| `server/services/campaignBuildService.js` | edited | 35531 | `1509a261d093b06465c69ec9c124374a22bb7d86832b38a7903e2c6b69779401` |
| `server/services/campaignBuilder/catalogs.js` | edited | 11386 | `fc770223bc0b24056b43d7258df49b1a8d82de5396a73550b73ded397da08073` |
| `server/services/campaignChapterService.js` | edited | 44785 | `57a6c258bd5573dccb46daa010c3704b7c19c091d1502afd7c5b1a04611374a3` |
| `server/services/campaignPlanService.js` | edited | 32845 | `d50ad3f4b23137b2bd1a3f7796b7ef1a685a2c6ae9e05cf72cec36a7a035d666` |
| `server/services/campaignService.js` | edited | 8373 | `3bc8e0ee98c52943139b4bc6f4c41579cb3be713178179ad50264fb8d183d65b` |
| `server/services/characterDeathService.js` | new | 954 | `a86ca8f064b7031483365acdad56d724bfba0db1a64a1f3ac7f05c97675130ca` |
| `server/services/characterHpService.js` | edited | 24468 | `1bf2f21eef220cd97c09416e20b1cb3599b530d749d09b5b3087e37ad9a4e05c` |
| `server/services/combatStatsService.js` | edited | 23770 | `c0d524ba0a3b968770b05654cb2b12fb92f173f6f239cba5289923bad94d5bd0` |
| `server/services/dmPromptBuilder.js` | edited | 207841 | `c86a760c352c86e8f3387e170a6a8c9ea08aa2b8a11f8785d218edd8d865fe08` |
| `server/services/dmSessionService.js` | edited | 33750 | `b5da1e22faf2c0c8650767a17dc2ed7cdb2d5278996a7eae8c7cf43ceef5ab60` |
| `server/services/healersKitService.js` | edited | 21264 | `bbb5caa89658430ef2280fcf84c9a8ea4d8a5bc3e6fe9fcd2c7ea5fec7b1d078` |
| `server/services/merchantService.js` | edited | 16889 | `546f033147fd7ae97219f33989aed9383abaef0af05b574969fad3849b23e4af` |
| `server/services/partyAttackService.js` | edited | 137285 | `49d347c7d55889ae08376eea1132cfa28904616ac38b5ffcfe3d9b0ac45f173a` |
| `server/services/playLogService.js` | new | 3040 | `8aad5aa19f90cd9a8a0b9ce454039e11dc7083411c6c3fae889f5162c613a6f6` |
| `server/services/restTimeService.js` | edited | 61283 | `14b6568f106223c216a54f15c8a2b231050520b38a1d0eaeb69a39b28ebf8f75` |
| `server/services/revivalService.js` | new | 8611 | `770cc4905c8343039cb62a4895ff98a79fb9a57417f86d5a7c106846fec49190` |
| `server/services/rollPromptService.js` | new | 6749 | `01e3cfec63d5915fc1894c8e3932dde997604aec9a612cae2fb9cf26fca146fe` |
| `server/services/sessionDeletionService.js` | new | 1759 | `94d4c6d9d1bc087e5e0f0f4ff17ea0ec6dd4308f704a882c6c6d68e1d4405a6b` |
| `server/services/sessionHoldingsService.js` | new | 6378 | `39b3752ad65f651a4ef1cc4bf386c72483a72d7f1c8a6df400c17f84629959cd` |
| `server/services/spellCastService.js` | edited | 114709 | `97e05a7a2f28fe1477c4b3a0aa9718f773c3b61f587b32cf14a3b28e9e3c69df` |
| `tests/audit-fixes-client.test.js` | new | 17230 | `280f60266ad8e8e54d50e922e71dabdcc4ecc411231bc2efbb005d22fbfb4343` |
| `tests/audit-fixes-server.test.js` | new | 29036 | `cee73bef889aea6bee28d3f341f4cf022b2435a35be56b17a010f0a1fc32ae43` |
| `tests/campaign-play-slice.test.js` | edited | 44457 | `0339bb36d419239bcde0e0e111fe999f0091960065f602c863c7635142ab2b45` |
| `tests/campaign-secrets.test.js` | edited | 51684 | `f9c8c289c3b27113f2b7f0f21370cd9aea1e94a478a5a60f3b6ad2025d4de0c3` |
| `tests/campaign-start-flow.test.js` | edited | 15550 | `02c93ed2190e1f63e5bb829241de962b4ea1f125b45823ea63521964b32fc759` |
| `tests/creator-next-stage4.test.js` | edited | 94684 | `57f29d1170ca6745babaa8c1bd27f37c611a9da8f75709cd341b256f1495eeca` |
| `tests/creator-next-stage5-validation.test.js` | edited | 50870 | `142406d58df0ed47c389aad939ed53d0a2893ee15970e538d883bc01ca472ff9` |
| `tests/helpers/clientHarness.js` | new | 4869 | `33c6f12effef3d361b440d14dc35f6c43459c52d6c62d20388fb8f6b3ddd2af6` |
| `tests/helpers/llmHarness.js` | edited | 18469 | `fdd07eb4fb157f3f36a1ee2d430b7315f8dbe9bf3de0d3eb89003407dcafbb28` |
| `tests/marker-strip.test.js` | edited | 11054 | `31d265c284502b9a0d398ceb008786584afffd150d558e1599b0f71c32820198` |
| `tests/rest-consolidation-client.test.js` | edited | 13649 | `7555b72a16d904883107509d4770b733734359c5567e03d20a45b58e9a09d868` |
| `tests/return-loop.test.js` | edited | 53652 | `f946d6251b2fcc1045cea09e9992980c7d5d5f7f1c2778765fb1e3d1425ee0bd` |
| `tests/revivify.test.js` | new | 12055 | `d28d2eff7994307df59cdb1e2774c74db0eefa86cef085461981e612f5ce231c` |

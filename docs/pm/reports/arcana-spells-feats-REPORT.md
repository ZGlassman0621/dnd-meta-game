# arcana-spells-feats: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. This job puts 33 spells and 29 feats from Arcana Unleashed (2026) into it. The newest printing wins, with one definition each. The engine enforces what it can, and what it cannot is listed here.

The brief matched the live game, with one surprise: **a hero made in the app could not cast a leveled spell from a slot at all** (see "Older faults", first row). The Adept feats depend on spell slots, so that is fixed here.

## Verdict

**BUILT + GREEN.** Full suite 353 of 353 files green, 30,929 checks passed, 0 failed.

- Start commit `c5b5f00`, version 1.0.311. New version **1.0.312**. Branch `phase-4-hybrid-combat`, level with GitHub at the start and before the push. No migration.
- The work is commit `ab9afa54320503e87b1f07a0235878bdaa4a05a7`; this report is the commit after it. Both are pushed.
- No live play on the main voice was done for this job. The proof is the test suite.

## Every older entry replaced

Seven spells were already in the catalog. Each was replaced in place, and no copy is left.

| Spell | Older entry came from |
|---|---|
| Catnap | Xanathar's Guide |
| Enervation | Xanathar's Guide |
| Illusory Dragon | Xanathar's Guide |
| Invulnerability | Xanathar's Guide |
| Negative Energy Flood | Xanathar's Guide |
| Power Word Pain | Xanathar's Guide |
| Wither and Bloom | Strixhaven |

The other 26 spells are new, so the catalog goes from 584 to 610. **No older feat was replaced:** none of the 29 was there before. The feat list is now 120.

Class lists that changed with the newer printing: Catnap is no longer a Warlock spell, and Invulnerability is no longer a Sorcerer spell.

## What was built, in play

- **Spells.** Level, school, time, range, components, duration, saves, damage, higher slots and class lists are checked against the extracts by the test. Costly materials must be in the party's inventory or the cast is refused. Consumed ones are spent after the cast.
- **Spells that go on acting** (Enervation's drain, Illusory Dragon's breath, Lightning Ring and others) are kept by the engine and used with a new marker, `[SPELL_EFFECT]`. The DM is told what is running and what each new cast must name.
- **Feats.** Prerequisites and ability increases as printed. A feat's picks (a cantrip, a damage type, a school) are asked for in the creator and at level-up. A feat gained without being asked gets a "Feat Magic" card on the sheet, once.
- **Adept feats** open on having slots of that level, several classes and Pact Magic included.
- **Hit Point Dice** are really spent. The player says them with the roll: `18, hit dice 5 and 3`.
- **Moment of Prescience and Reweave Fate** happen only when the player says so: `4, moment of prescience`, or `4, reweave 12 and 17`. No DC is shown.
- **Familiars.** Familiar Friend opens the four familiar feats, and Warlike Familiar gives Battle Familiar. Battle Familiar is a full stat block in three forms. Cast by somebody who already has a familiar, it empowers that one for an hour, and the familiar then goes back to what it was.
- **Hindsight** answers from the record only: 500 feet, 10 years, and what could be seen.

## Taken as written: no limit or cost is printed

| Case | What the engine does |
|---|---|
| Arcane Eloquence: 1d4 on Deception, Intimidation, Persuasion | Every such check, no limit |
| Arcane Undertaker: 1d4 on History, Medicine | Every such check, no limit |
| Arcane Safeguard: Sheltering Aid | Every Help with a check, no limit |
| Elemental Familiar's burst | No limit in a day; it costs the Bonus Action and the familiar's Reaction |
| Spell Resistant: 1d6 on a failed save | No action or Reaction; proficiency bonus times per Long Rest |
| Soothing Familiar: Healing Beacon | Always on |
| Spell Subterfuge: Sneaky Casting | Always on |

## Missing engine hooks

The data is registered in each case. These parts are not fully enforced.

| Where | What is missing |
|---|---|
| Arcane Omens, Reweave Fate, Moment of Prescience used for somebody else | The engine has no pause between another person's failed save and its effect. A save turned afterwards lifts the condition, but hit points already lost stay lost. Only saves the engine rolled count |
| Moment of Prescience for a companion hit by an attack | Not offered. It works for their failed saves |
| Intercept Attack for a companion or ally | Used by the engine by itself, and only when it turns the blow. The player is asked for their own |
| Summon Plant and Summon Dinosaur | The Triceratops' charge must be named by the DM (`Use="charge"`). Double damage to objects is left to the DM |
| Battle Familiar's Prowl and Flyby, Otherworldly Familiar's Phase Walk | The engine has no exact positions, so the DM decides where they end up |
| Lightning Ring | Its two damage types are applied as one in the later storm |
| The weakening of Enervation and similar on the player's own damage roll | The player is told; the engine does not take it off a total they send |
| Temporary hit points | There is nowhere to keep them for an enemy |
| Abjuration Adept's ward and Divination Adept | Neither can be aimed at a summoned ally |

## Uncertain in the extracts

Nothing was invented for these. Each is recorded as printed.

- **Consumed or not.** Battle Familiar's diamond, Dueling Ground's flag, Summon Plant's herbs and Summon Dinosaur's scale are not said to be consumed, so they are kept.
- **No shop price.** The least cost of each material is in the spell, but no merchant sells the hourglass, silk flag, polished scale or adamantine piece. **Until one does, a hero can only find them.**
- **Adept feats** name no spellcasting ability, so the class's is used, as ruled.
- **Signature Arcanum** names no class list, so any spell of the chosen school up to level 7 is allowed.
- **Distorted Distance and Lightning Ring** do not say whether the effect can trigger again on the turn of the cast. Only what is printed happens.
- **The spell notes disagree with themselves** on Uncertain Footing: partial in batch 04, finished in batch 05. The finished text is used.
- **The registry note** lists Iron Body and Moment of Prescience as revised, but neither was in the catalog. They went in as new.
- **Homebrew lists.** Blackguard still has Enervation and Negative Energy Flood, and the Magus' Sidereal Cabal still names Catnap. These lists are homebrew, so they were left alone.

## Older faults found and fixed (deeper pass)

| Fault | Now |
|---|---|
| **Nothing in the app ever recorded how many spell slots a hero has.** Leveled casts in play were refused for want of a slot. Tests set the number by hand, which hid it | Worked out from the class tables everywhere, for heroes and companions |
| A spell cast with its level left out, or too low, cost no slot | It costs a slot of its own level. The same for enemies that use slots |
| Bane's d4 was dropped from concentration saves | Counted |
| Magic Initiate's free cast and chosen ability never worked | They work |
| A mixed heritage's Versatile feat did nothing | It works |
| The level-up page never asked for a feat's picks | It asks |
| Energy Affinity and Musician were missed when held as an origin feat | Seen |
| Species and feat cantrips counted as the Spellcasting feature | They do not |
| Allies' saves ignored their own ability scores, and their attacks' damage type was lost | Both used |
| Summons lasting an hour never left | They leave |
| A grapple by an ally had no escape number and outlived the ally | Both fixed |
| Some spell results hid the cast's own effect lines | Shown |
| When a spell ended, its second condition could stay behind | It goes |
| Sourcebook names showed in the text of 16 other spells | Removed |

## Test results

- **Full suite: 353 of 353 files green, 30,929 checks passed, 0 failed** (152 seconds).
- It ran in six parts at once, each part through the project's own `npm test` runner on its own throwaway database. Before the job it was 352 of 352 files.
- **New: `tests/arcana-spells-feats.test.js`, 1032 checks.** Every spell against the extracts, casting and refusing, all 29 prerequisites, Adept slots with several classes, Hit Point Dice, the familiar chain, declared rerolls, and picks through the real routes.
- **Imports:** 605 files, 5,458 named imports, none bad. **Client build:** clean. **Lint** in the server files touched: nothing new.
- **Tests changed because the counts did:** spell, feat, marker and fighting style totals in 13 files.
- **Tests changed because the rule did:** `item-6-spells` and `reaction-player-dice` cast Backlash below its own level, and now pay for a level 4 slot. `gray-out-client` copies two more files.
- **Two older tests repaired.** `item-5-enemy-economy` had an Archmage cast Fireball from a level 1 slot. `audit-fixes-server` failed in two full runs: it linked its rows to id 1, which is gone when other files run first on that database. With those ids used up, the old test failed 3 of 3 completed runs and the repaired one 0 of 11.
- libSQL's known Windows crash still appears now and then. The runner reruns such a file and names it.

## Not done / still open

- Everything under "Missing engine hooks".
- A merchant source for the four materials above.

## Decisions made (reversible, for veto)

| Decision | Cost to reverse |
|---|---|
| Slots come from the class tables; a stored number still wins | Small: one file |
| An enemy with no slots on record casts by nature and pays nothing | Small: one function |
| A feat's picks, once made on the sheet, are not made again | Small |
| Moment of Prescience and Reweave Fate are typed with the die, not a button | Medium |

## Needs Zach's decision

Should a merchant sell the tiny hourglass, silk flag, polished scale and adamantine piece? The book gives their least cost but no seller. Nothing was invented.

## How to verify on :5173

1. `npm run dev`, open `http://localhost:5173`, make a level 1 Wizard with **Arcane Undertaker**. The creator asks for its cantrip and ability.
2. In play, cast *Magic Missile*. The spell goes off and one level 1 slot is gone.
3. Level a hero to 4 and pick **Evocation Adept**. Shatter is prepared as soon as the hero has level 2 slots.
4. In a fight, cast *Shatter* and send `14, hit dice 5 and 3`. The damage is 22 and two Hit Point Dice are spent.
5. Try *Dueling Ground* without the silk flag. It is refused and no slot is spent.

## Every file, with size and hash

As committed.

| | File | Bytes | SHA-256 |
|---|---|---|---|
| edited | `CLAUDE.md` | 96464 | `5c09a7e2bcae2ec7f794b07b3fe70f83d0a30b86b7378f49c60d5da0828ce277` |
| edited | `client/package-lock.json` | 57499 | `b574e6c4a6c329bed0dbc37fb4fe57d3520fe97fb7e37b3b062507ad572780d2` |
| edited | `client/package.json` | 427 | `a1c4615ca6dfc5d2f844b0fe4a8f991ce52ca70ee84e3a81118909826308a82b` |
| edited | `client/src/components/CharacterSheet.jsx` | 277925 | `7c0f6215115b7559ce7fdfe19b2289a6ae4e2bc9e1332b93aa830961f3c67292` |
| new | `client/src/components/FeatChoicePicker.jsx` | 3905 | `a7e2876d37004043c4ef94c5da563a4c33bee474cc8a52dfc1f396e344776f58` |
| new | `client/src/components/FeatMagic.jsx` | 2819 | `467b0b2e8f24f994ed66414aca07d3a38ad5c60117dd962418bdb68b8fbde7c6` |
| edited | `client/src/components/LevelUpPage.jsx` | 105004 | `3bee0037ed6e97d3a829a6c582cda3a728c7f89f4d0e37b152f0abf25f4e1b4d` |
| edited | `client/src/components/creator-next/CreatorNextShell.jsx` | 27216 | `6652ff8b1eb7b5a35f6483c1d77f706135a6f7b1a3c255631c3977288e7e426a` |
| edited | `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 76083 | `166e3583a6652cf6367421362037fc89c058641c7cfca6173b35e66fe7370ea2` |
| edited | `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | 68061 | `a13c35a3aa17c2e03f07697bc7a9d4df064bdf593514f59d1ff9bac18349887f` |
| edited | `client/src/components/creator-next/Stage6ReviewCommit.jsx` | 61448 | `7b21d3ad3018e4e92bc6de770483e4d7fca2f6e9e1540abbf5bdb75660bd72f3` |
| edited | `client/src/components/creator-next/mixedAncestry.js` | 23735 | `8297aa275219af66335a1f863092f97f13fef3ca8bcbe7d25a18b61fbfb316a5` |
| edited | `client/src/data/conditions.js` | 9452 | `50c7499c695e7987d345bf08bb20a2d0dd414c88ba1b0a24910723a94b2d6297` |
| new | `client/src/data/featMagic.js` | 1439 | `01fa4b644c3cbf8a09563012cda43d61cbc049387d9a3840d407dfb0d9963b37` |
| edited | `client/src/data/featPrerequisites.js` | 1997 | `fb5ab822e3c270fdea1c6aaaf08e22a9b6b555a95ece01f68589c7dbc99b257d` |
| edited | `client/src/data/feats.json` | 104098 | `3d6cf2cf66a6692912aa7017509915096a735f43f427f85e90960857aec4bb52` |
| edited | `client/src/data/spellCatalog.generated.json` | 502797 | `d11481aedb2031607ad6d748c0cac3316559eb7735dc4f0e470afc45a23cbb28` |
| new | `docs/pm/arcana-spells-feats/BRIEF.md` | 6427 | `3d7584e64bc2d5e313b9ac386b67457bd555f5448c8b195da32c530d7576d527` |
| new | `docs/pm/arcana-spells-feats/batch-03-backgrounds-feats-pp24-33.md` | 11914 | `13f952bc58d49163fbd3e4e9aa35c4b61471073fb5e3ee5b82f8f09a25109c4c` |
| new | `docs/pm/arcana-spells-feats/batch-04-spells-pp35-44.md` | 18346 | `6b75e81eb16a5987540827c8242032df7bbd82bbc689b03e58769c49c2938647` |
| new | `docs/pm/arcana-spells-feats/batch-05-spells-end-worlds-pp45-55.md` | 11505 | `4b63e0e01f78d1a32dbe2c43601bb92c64dbae98d56e2a8c6ebc2622b5ce440e` |
| edited | `package-lock.json` | 124787 | `40a80a2f74f04b78b08fa8e3716059d166688ecc9b02c6a1ca83d1f8e06d423b` |
| edited | `package.json` | 1912 | `f6a10dc6f1d56926d50be12e37023f2c0086399c2467a3699b144717f609d8c9` |
| new | `server/data/arcanaFeats.js` | 14213 | `20b07e33319f2a7e69cddd49bf22a7692acc85468a0d72b671ca48db245b2028` |
| edited | `server/data/featRegistry.js` | 26588 | `c64af41bdc2d7ca3a7f6cb78cd9a586ccefa23544da65956313fc0b2f0ddea1d` |
| edited | `server/data/spellCatalog.js` | 13181 | `f74ddcab7d92377bee141824f0791d4fceafd2db42ad40d81f0d6e720573dbbb` |
| edited | `server/data/spellCatalogData.js` | 381546 | `243329f9de9ed6ed89fb6d08d3f502a653d1273991a2e244dd8ce1a4f5a443f2` |
| edited | `server/routes/character.js` | 477677 | `7ae083f5f63b755d24500cf499d696c0b49a4a156cf7394b069c1f9ce737f6f6` |
| edited | `server/routes/companion.js` | 77473 | `12cc1611306c6eff23ba8d438cd297593963e9d125a4e10474f26c2c67112b12` |
| edited | `server/routes/dmSession.js` | 348179 | `ff073a1b6ae35e114d8ed71b5a6602888f137e851abc29757a6e2b31b0ad6245` |
| new | `server/services/activeSpellService.js` | 71285 | `0491db19e101749dda224486b2669b7816c48062bcd9ad2f998bb935af8f38f2` |
| edited | `server/services/allyCombatService.js` | 12005 | `8a617448dd15e6d50f0f0c5746aab6405afa0ef76306a43999c51ed934647038` |
| edited | `server/services/blastService.js` | 10837 | `11ffde183bd0903769b057f9d25fd01d6b888971f565326502d219f769c76cab` |
| edited | `server/services/characterHpService.js` | 28002 | `3c10b120f482ae45f2e8f7e5af9dbafe4a11c1fe81687bf44e1be153d191a517` |
| edited | `server/services/classFeatureService.js` | 41583 | `5714fc770c779f21750667516c02aaf9db082075b6c2a253dd6364f178ab8fca` |
| edited | `server/services/combatLoopService.js` | 37597 | `713d13affe63850d557c9424fa79f33bafcd0dc782b9abef17dce09937d4287e` |
| edited | `server/services/combatMarkerService.js` | 128962 | `96ea3439f4cd4da8bfec17c1148a8226f4db55e947324ba4a733e262b6c90de2` |
| edited | `server/services/concentrationService.js` | 14594 | `cd2b2354f7e1894c23ecf8eb3f452743b8768db5e1c176c3c94822d74e09412b` |
| edited | `server/services/conditionService.js` | 59235 | `e61d06087eda6ad0c4dba9d7db3b3d538d849fc16359b6b2fc2ee3c101c57dd9` |
| edited | `server/services/diceSpendService.js` | 8050 | `98c35bc88d55009297f00a9bd48e1641c17d7c809af10ca639ad09916c99bcce` |
| edited | `server/services/enemyCombatService.js` | 39623 | `67bf378faa3b0dae0dca738119b043af73d0e989e0f514e877369cf4189cb872` |
| edited | `server/services/enemyEconomyService.js` | 20848 | `37da2a8e4725ff975d6f8e48aa74b673b22a8d222322e168d173a2cbf77472da` |
| edited | `server/services/enemySpellService.js` | 100669 | `5fe1d6c2c385796bd6c4b905ae9ce483b41e969e8a36c23e1642a84b16601d76` |
| edited | `server/services/entityService.js` | 43915 | `a75ee69852b381d053ea39e73b0b4907d301c8998b2e687873f972f93407d8ed` |
| edited | `server/services/featEligibilityService.js` | 8183 | `4a78cca3ec266e12bce652273c77427d9e43f80248754eb2809a5cb940575b1a` |
| edited | `server/services/featMechanicsService.js` | 46463 | `d8bafc25866cce14933de10c3e7b2943b510e4b5696571c880454c2d61d82ed1` |
| edited | `server/services/hitReactionService.js` | 14026 | `7e7f6f255c9043278da51a645fff6414aec93e99db6c5c3e0b8d70f6e3bb9bff` |
| edited | `server/services/liveStateService.js` | 9447 | `214f11a9397a3d5a5628da50c2077feff58ed407f0c6b23c9ea7e8d66bea48a0` |
| new | `server/services/magicFeatService.js` | 85821 | `5e9d66ebb4ef020e5f9dfa7c02bb184f71a482d19edeed6a15f1428461a6ce54` |
| edited | `server/services/magicItemDiscoveryService.js` | 19814 | `2029ec67a5f16b0c2948e9079599eea0b7ecf3a38c1be94a6b230ec5928190e7` |
| edited | `server/services/markerSchemas.js` | 86917 | `9b8f033fa140efa0a5cdce3492e52a80b54d3416b1bc219e11d370aee2895f9f` |
| edited | `server/services/movementService.js` | 31630 | `07ae934fc0918bcc2bbbc1bdde68a8c11ff3129d0cb33960c7a7122fae89b3f7` |
| edited | `server/services/partyAttackService.js` | 158773 | `654902e6b0417c2c0e6291cd02603b9240cd3f0966992cdadcebd96362f54c82` |
| edited | `server/services/playerReactionDiceService.js` | 12206 | `6d0e19e95e35b31a70b07456a0012e0d4051f1aa3befd8ecf22ad633bbf2246c` |
| edited | `server/services/reactionOfferService.js` | 25316 | `e53016696feffdac39ae38cd7dbad89ce8bc2b40ee83a9eca378da9e54ca843b` |
| edited | `server/services/resistanceService.js` | 38652 | `e7a95fdcf060868ee7e0d53ba680b24efe18ace7ce525943520672b707fd93f9` |
| edited | `server/services/restTimeService.js` | 73106 | `2d268bc764077a1a42729d6f0cd5fb58cd065c3e6aa14b47dab98bcea0b3337b` |
| edited | `server/services/revivalService.js` | 16601 | `5089739882e0cc6cfcae92b8a0377e8863b546b71f9ca32127b51889eb508f7b` |
| edited | `server/services/rollPromptService.js` | 8440 | `071f1d26b8bb6510f1fea59313f2da936ea586b55c1e579c35dbeeb33ff07cc5` |
| edited | `server/services/rollRequestService.js` | 93488 | `e6af873738814451d15ae686d0a793697df7e3b912b6cc6c46d5c2f9328af4d2` |
| edited | `server/services/spellCastService.js` | 140710 | `0910525c5551670f5a3b9cdf24fa59d8ff91c05a2814285b0bacddc5a96127b3` |
| edited | `server/services/spellComponentService.js` | 7947 | `fe40f550fc01d01d2ecef0b964f39f4f6b473709cad17ed3fbf3341d3370a5f6` |
| edited | `server/services/spellMaterialService.js` | 7594 | `d45342eae47598ab2e322d53a62007bfbfe4cac23917a3582419998960bd5cc4` |
| new | `server/services/spellSlotService.js` | 2326 | `48e50abe7041d40d7e609f4a7d1bcd68abb86247879f63921bef26cfe471cca3` |
| edited | `server/services/summonService.js` | 20831 | `70aca0abf2f01dd555855f8905ba1c91e1609040491b0c84570455e1de2b9327` |
| new | `tests/arcana-spells-feats.test.js` | 43113 | `48b8fc6c600a8a8074bdd45fa0a772873ed9bd1d0ce4f689b63289d782e927dc` |
| edited | `tests/audit-fixes-server.test.js` | 31488 | `09b4f33e7fe9952c07022e4efab1849415e622d00683bfa7a482ac5f27e32719` |
| edited | `tests/catalog-gaps-otto-mansion-sword.test.js` | 9618 | `f6bdb26ecc0f796e50f1c6900fefa036ee2de78231ed44fecd4be4550beef119` |
| edited | `tests/creator-next-stage1-mixed-ancestry.test.js` | 32608 | `868321d6e6e3657fa22b604ec483c71a46ef38598c3a6ea0b1d153bda1b21c7d` |
| edited | `tests/creator-next-stage6.test.js` | 93701 | `12177a0b4565ca591dd639b3a6001e56bbcccea9024abfc31dc3693156e613b8` |
| edited | `tests/feat-addition-14.test.js` | 47369 | `bda91c177cf0ba2bfcca6f212bb3eb3607a6d7fb29fb52e8494c2cb9cef36196` |
| edited | `tests/gray-out-client.test.js` | 34557 | `026a5db386d7359de0eb5b38210093b0333912e2584fe7d1fef11a754ecab79d` |
| edited | `tests/item-2b-resources-feats.test.js` | 16328 | `90f2e1bf0ad1a6759298cd238563103606bdda8b27b24678dd94915392674679` |
| edited | `tests/item-5-enemy-economy.test.js` | 14249 | `ddac1dc54f44431cd570beadb8317061c7053a8c29d18f24532c383c1b1ed742` |
| edited | `tests/item-6-spells.test.js` | 64144 | `0d428c5db0e60c72d98cb50a3c39a3c39b0835f88491c22c85d3ba86e34a5527` |
| edited | `tests/marker-strip.test.js` | 11698 | `2df270a35f699ed5184965a5840bad6364046cb579c8856f3cc43eb9ab77ae3e` |
| edited | `tests/reaction-player-dice.test.js` | 16651 | `ed47479c46d021c24dd6b31563728eb36ac4673e677bf8d79ded8455e9288761` |
| edited | `tests/repo-check-fixes-feats.test.js` | 26014 | `8d75cf29d5007e7b14e68933f80e6fbb4ba3f1d13a84336e5842e4f7c9e84f02` |
| edited | `tests/spell-catalog-2024-fixes.test.js` | 26862 | `f7aab3cdb12c93ee37d8cb5087c6216bf8231b41ea2a17e752e0217421a5adee` |
| edited | `tests/spell-catalog.test.js` | 7177 | `2a7bf8369fa123d92e9f9f87a1e3d7abe07743497afd5ca5cabab72be6b1dcdf` |
| edited | `tests/spell-materials-phb.test.js` | 14977 | `e5f8f12cf9d9e6646224854316a042962e70f0758991dbc2a52003fd0a0c9801` |
| edited | `tests/subclass-artificer.test.js` | 22729 | `6cf1b9eea7c318e397a2e88833f14ab2cf10ef30d463004dc8fe7c6389ca2918` |
| edited | `tests/subclass-scanned4.test.js` | 23758 | `0c320bc259ddf8febfc1403fc3903d53b8694f6e9f9ba4a4cf0eeef525906b2c` |
| edited | `tests/subclass-scanned5.test.js` | 21479 | `89b802393a5a5cbea5d4ae8086d1a8acb583e9d207524bb1d1ed886e36d3ed34` |

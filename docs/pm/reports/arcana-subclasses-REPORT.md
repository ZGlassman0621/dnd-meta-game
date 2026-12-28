# arcana-subclasses: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. This job makes eight subclasses from Arcana Unleashed (2026) real choices at level 3. The newest printing wins, with one definition each. The warlock's vestige is a person at the table, not a pet, and shops now sell the four spell materials nobody sold.

Two places where the brief and what I found differ:

- **The extracts say not to treat the vestige as a person.** The brief carries Zach's later ruling that it is one. I followed the ruling.
- **The character creator needed no work.** It makes level 1 heroes, and all eight subclasses are chosen at level 3, so the choice is on the level-up page.

One surprise: **the level-up page was reading an old list of subclasses, not the game's own registry.** New subclasses would never have shown up there. That is fixed (see "Older faults", first row).

## Verdict

**BUILT + GREEN.** Full suite 355 of 355 files green, 31,433 checks passed, 0 failed.

- Start commit `3a61469`, version 1.0.312. New version **1.0.313**. Branch `phase-4-hybrid-combat`, repo `D:\DnD Meta Game\dnd-meta-game`.
- **One migration: 147** (`147_vestiges.js`), one new table. It adds only and changes no existing row.
- The work is commit `0295f0f80e1cbe2b419a710828a60a532836df04`; this report is the commit after it.
- No live play on the main voice was done. The proof is the test suite, so **how the vestige sounds in real play is untested**.
- Some features are only partly run by the engine. They are listed under "Missing engine hooks".

## Every older entry replaced

| Subclass | What was there before |
|---|---|
| Arcane Archer (Fighter) | The converted Xanathar's Guide version, in the registry. Replaced in place |
| Conjurer, Enchanter, Necromancer, Transmuter (Wizard) | School of Conjuration, Enchantment, Necromancy and Transmutation, in the level-up page's old list only. Removed |
| Vestige Patron (Warlock) | "The Vestige", a playtest version, in the old list only. Removed |
| Warrior of the Mystic Arts (Monk) | A playtest version, in the old list only. Removed |
| Arcana Domain (Cleric) | Not in the registry. New |

The registry goes from 181 to 188 subclasses. No saved hero or companion used any of the removed ones (checked on a copy of the live database).

## What was built, in play

- **Choosing at level 3.** All eight are on the level-up page, with everything they ask for: skills, cantrips, Arcane Shots, free spells. The server refuses a level-up that leaves a pick out.
- **Using a feature.** The player says it and the DM names it with a new marker, `[SUBCLASS_USE]`. The engine checks the level, the uses and the cost, and refuses with a reason if it cannot be done. The player's dice stay the player's, and no DC is shown.
- **The vestige.**
  - The player must name it. They also pick its form (Celestial, Fiend or Undead) and its domain (Life, Light, Trickery or War). The domain can never be changed.
  - It has the printed stat block, speaks the languages its warlock knows, and has its own memories, opinions, wants and a hidden agenda. The DM is told about it at the start of a session and on each turn.
  - In a fight it obeys. It can be sent away, fall and be brought back. It leaves when its warlock dies.
- **Wizard Savants.** Two free spells of the school at level 3, and one more each time a new spell level opens.
- **Necromancer's spellbook** is really held. It takes the off hand, can be drawn or stowed in play or on the sheet, and its benefits stop when it is not in hand.
- **Alter Memories** changes only what the person remembers. The engine's own record of what happened stays true.
- **Master Transmuter.** Major Transformation compares prices from the economy data. Panacea lifts curses and the attunement that goes with them. Restore Youth lowers how old the hero looks.
- **The shop fix.** Each item is sold at the least its spell asks for:

| Item | Price | For | Sold by |
|---|---|---|---|
| Silk Flag | 100 gp | Dueling Ground | Tailor, magic shop |
| Tiny Hourglass | 500 gp | Hindsight | Jeweler, magic shop |
| Piece of Adamantine | 500 gp | Invulnerability | Blacksmith, magic shop |
| Polished Scale | 600 gp | Summon Dinosaur | Jeweler, magic shop |

They are sold in small towns and larger, never in villages. A shop that is already open gets them at its next restock.

## Missing engine hooks

The data is registered in each case and marked as partly run. Nothing is faked in the telling.

| Where | What is missing |
|---|---|
| Vestige Patron, Semblance of Life (14) | **Only an Undead vestige can use it.** The other forms need Summon Celestial and Summon Fiend, which are not in the game. The engine says so and spends nothing |
| Vestige Patron, Vestige Power (6) | The engine does not run Magical Cunning, so it does not bring Divine Power back |
| Mystic Arts, Mystic Focus (6) | The engine does not run Uncanny Metabolism, so only a Short Rest opens the trade of Focus Points for a slot |
| Mystic Arts, Focused Strike (11) | The engine does not run Stunning Strike. The DM names the target and the engine holds the Disadvantage |
| Mystic Arts, Improved Mystic Fighting Style (17) | The engine does not run Flurry of Blows. The spell and its costs are run; the remaining strikes are ordinary ones |
| Arcane Archer, Beguiling Shot (3) | Charms the target to the archer only. An ally cannot be chosen as the charmer |
| Arcane Archer, Magical Ammunition (7) | The −5 to Perception in the shadows is told to the DM, not put on the roll |
| Arcane Archer, Indomitable Teleport (15) | Where the archer lands is the DM's to place |
| Transmuter, Wondrous Alteration (3) | The underwater Dash is the DM's to allow |
| Transmuter, Potent Stone (10) | Tremorsense and carrying capacity are told to the DM only |
| Transmuter, Shape-Shifter (10) | Polymorph does not swap stat blocks. The DM plays the shape |
| Transmuter, Master Transmuter (14) | Size and mass are the DM's to judge. The engine keeps no record of magical contagions |
| Companions with these subclasses | They can take them, but are not asked the picks, and most features do not act for them |

## Uncertain in the extracts

Nothing was invented for these. Each is recorded as printed.

- **Student of Arcana** names no spellcasting ability. Wisdom, as ruled.
- **Split Enchantment** prints no least slot level, so none is asked.
- **Bursting Shot** prints no saving throw, so there is none.
- **Extinguish Undead** does not say what it costs to use on the necromancer's own undead.
- **Boosted spell levels** stop at 9, because the game has no level above that.
- **Restore Youth** never makes anybody look younger than 18. That floor is mine. Their true age does not change.

## Homebrew in this job

The book gives the vestige no personality. Its four natures, one for each domain (what god it was, its wants, fears, opinions and hidden agenda), were written for this job and are **homebrew**. The numbers are the book's.

## Older faults found and fixed (deeper pass)

| Fault | Now |
|---|---|
| **Level-up, the sheet, quick reference, companion pages and party builder read an old subclass list** | They read the registry |
| The level-up page never asked for a subclass's own choices | It asks, and the server checks them |
| Savant free spells were never sent by the level-up page | They are |
| Skills chosen through a subclass never became proficiencies | They do |
| Subclasses that learn to cast at level 3 were asked for no cantrips, and Eldritch Knight and Arcane Trickster had an empty list | Both work |
| Eldritch Knight, Arcane Trickster and Profane Soul had no spell save DC or spell attack | They have |
| Always-prepared domain spells were never offered as reactions | They are |
| A Short Rest gave back every use of Channel Divinity | It gives back one |
| Counterspell was settled wrongly in some cases | Fixed |
| The player's concentration save ignored proficiency in Constitution saves | Counted |

## Test results

- **Full `npm test`: 355 of 355 files green, 31,433 checks passed, 0 failed**. Before the job it was 353 of 353 files and 30,929 checks.
- libSQL's known Windows crash hit five files. Four were rerun by the runner and passed; the fifth crashed after all its checks had passed.
- `loot-found.test.js` failed one check of 115 in an earlier trial run, when I ran the files in parallel groups on a wrongly placed test database. It passed in the next parallel run and in both official runs. I did not trace the cause.
- **New: `tests/arcana-subclasses.test.js`, 358 checks.** Each subclass against the extracts, what each level asks for, the features in use, and the four items on sale.
- **New: `tests/vestige.test.js`, 141 checks.** Naming, the fixed domain, its mind, fighting, falling and returning, leaving with its warlock. It also covers the level-up route for the other seven, buying all four items, and the level-up page worked by hand.
- **Static import check:** 80 files, 2,423 names, one flagged (`llm.js` in `character.js`), a known false alarm that was there before. **Client build:** clean. **Lint:** nothing new.
- **Older tests changed because the counts or the rule did:** 15 files (subclass, marker, Savant and Arcane Archer numbers).
- The live database is byte for byte the same before and after (SHA-256 `3417b5bd…6103b5a`).

## Cost and usage

Not measured: this session cannot see its own cost or what is left of the $30 a month. No test calls a live model.

## Not done / still open

- Everything under "Missing engine hooks".
- Backgrounds, items, creatures, factions and Evolving items, which the brief leaves out.

## Decisions made (reversible, for veto)

| Decision | Cost to reverse |
|---|---|
| Which shops sell the four items, and none in villages | Small: one table |
| The vestige's four natures | Small: text in one file |
| A vestige is deleted when its warlock's record is deleted. Death only makes it leave | Small |
| Restore Youth stops at a look of 18 | Small: one number |
| Instinctive Charm turns the blow on the first foe in reach if the player names none | Small |
| Mystic Arts spell swaps are made on the sheet | Medium |
| The old list's six replaced entries were removed, not kept beside the new ones | Small |

## Needs Zach's decision

None. The gate is Zach's to run.

## How to verify on :5173

1. `npm run dev`, open `http://localhost:5173`, and take a level 2 Warlock to level 3. Pick **Vestige Patron**. The page will not go on until the vestige has a name, a form and a domain.
2. Start a session and speak to the vestige. It answers as itself, under the name you gave it.
3. In a fight, order it to attack. The engine rolls its dice. Say you send it away, and it folds out of the world.
4. Take a level 2 Wizard to level 3 as a **Necromancer**. The page asks for two free Necromancy spells. On the sheet, choose "Spellbook" for the off hand.
5. Visit a tailor in a town. The Silk Flag is on sale for 100 gp.

## Every file, with size and hash

As committed.

| | File | Bytes | SHA-256 |
|---|---|---|---|
| edited | `CLAUDE.md` | 97933 | `9d0546a327c6e4e2058ead7ef9fd3f34b0db93b8fdf87c68ee9a3a1310e0f5b7` |
| edited | `client/package-lock.json` | 57499 | `94d3d4af45828efdb15746957a80f6978dce59a775998acfbd689896ea69a6be` |
| edited | `client/package.json` | 427 | `e88fd04f587afac1d4395ee7ac5dade4a96304ed625bf2bff35d898cd1f1e856` |
| edited | `client/src/components/CharacterSheet.jsx` | 278856 | `c883072ddb529d1445292f5acc1c00a4508354af01fadd2163fb885b2f7b33ce` |
| edited | `client/src/components/CompanionEditor.jsx` | 55490 | `3c57b348177c41d23a3cd83ed45271efd0080d221d48c9b7c33a9ffb74c98142` |
| edited | `client/src/components/CompanionSheet.jsx` | 56035 | `2d7c699bf4f240362f06e2212d0b2025be893b57dac844ab90bb19cb7144f351` |
| edited | `client/src/components/LevelUpPage.jsx` | 109365 | `45dede59b2832e2f57fb4b4e5e723076ca1620a8744d849282ee5485b4974e85` |
| edited | `client/src/components/PartyBuilder.jsx` | 113567 | `5e4040653771b7fd341f050701a641ce32eb1b9230492aff4fd749fe51ec48ec` |
| edited | `client/src/components/QuickReferencePanel.jsx` | 45199 | `84f4f4ab3b932068e5a334913e33387182f0c259b223bddbf32ac8dd4491fc22` |
| new | `client/src/components/SubclassLevelChoices.jsx` | 5622 | `07b36a9117a9af09059b53a29cdef046c9e2e79489d4fddeba1cea20297ee0bf` |
| edited | `client/src/data/classes.json` | 486145 | `09228da37fd512db364db97097d5b59b7bcd75afbeb337fcfb1c336be6180a74` |
| edited | `client/src/data/conditions.js` | 9815 | `5e8041b158f6d1685d09c7de686c416a7fa03f9516445d44cd68f6c38e1ab20b` |
| new | `client/src/data/subclassRegistry.js` | 1978 | `14469a75d38fc673602b55a28952ef33569ba863a84f962128ff2426dbde4e0a` |
| edited | `client/src/index.css` | 89484 | `3ccd2455d293f66522fe4fbcc54b5fdeaa004d7f374b1dc37ca3e2c386512ae8` |
| new | `docs/pm/arcana-subclasses/BRIEF.md` | 3656 | `6dd5206d06280521d0eb5cb935959db8d266b8e0b90f763f511fb8c38fd302e9` |
| new | `docs/pm/arcana-subclasses/batch-01-contents-intro-subclasses-pp4-13.md` | 15716 | `3cbfd72deda7bb7c41f9c0b230522a080b3b03e6ac12421a9c1460f20c3b71b0` |
| new | `docs/pm/arcana-subclasses/batch-02-vestige-wizards-backgrounds-pp14-23.md` | 17431 | `1280c36148cc5164609cdd0706f6006a40c3fd043043188e1e0c8c5a15ae6dc0` |
| edited | `package-lock.json` | 124787 | `0ce66cf8d36b0de267452445aaf5b1ce252f94316fe0f5c1a7b3984e930d024a` |
| edited | `package.json` | 1912 | `a4d3f9ee6aa7a9df1abe6838d16f045c4c97fef4d9d6dc587c4c4df30b6c8cf9` |
| edited | `server/config/levelProgression.js` | 74594 | `5ccab01ab22ebcc6626d205ad714d084fd17083d45612ec561df39e293be4a0d` |
| edited | `server/data/merchantLootTables.js` | 83554 | `b78f387fc9370bde294bb47cf543ffecebdd640b858ac14ca3c945a58620c86b` |
| edited | `server/data/priceBasis.js` | 11003 | `8a1c6b012cfd0fd66074a50f60a769dfa6027411b007701104c9285879bfcd48` |
| new | `server/data/subclasses/arcanaUnleashed.js` | 30461 | `67302ca0c1b6279ca68fa042fd0ffc493e7ceee7bd23fec55cdb22e07bc2fa7d` |
| edited | `server/data/subclasses/cleric.js` | 64595 | `21332a0d9eff5fa4ee4388176f597a0a204216b74bffca75f6282119faad9d7a` |
| edited | `server/data/subclasses/fighter.js` | 64100 | `d8064621930e742fcdb58aadd9febd4eafefb561ca8ab3e9fad5d37b82ec688b` |
| edited | `server/data/subclasses/monk.js` | 46085 | `8c5b02a660f0d50bb12178747d365e0d0088612a80787af26192c1f949edd3fd` |
| edited | `server/data/subclasses/warden.js` | 37736 | `a1a1db956e89ae02f47312aa043ccd26b0d6cd2cbb7e20894ade144a22dd9e00` |
| edited | `server/data/subclasses/warlock.js` | 63506 | `64b397bc9ff3e7b7d0743598128d85c9e6e3b86a7503a87d93a895d61ba8fa2e` |
| edited | `server/data/subclasses/wizard.js` | 54906 | `0a84c4a9fda92d6928671513f03a7963bca11e17f69b3cc2dd1602ac3c6f7ac5` |
| new | `server/migrations/147_vestiges.js` | 1306 | `57b55a0fde19a488ad25cb201daa70deeb31f788de3832cfbc9c5d2f91a84ff9` |
| edited | `server/routes/character.js` | 484777 | `43bdbe24a3103b552059edebbc29fe6d018bfdc15c93981d75c486b966b673c5` |
| edited | `server/routes/dmSession.js` | 348895 | `86ba42156592d2cba07cddf260f2897d27149424ae6b4d6aa4363862d3587a68` |
| edited | `server/routes/spells.js` | 10842 | `cbc103d4ba5ae9784683f077e045853c559af445d9b9d159655bab47811a128c` |
| edited | `server/routes/subclasses.js` | 2559 | `c2638d0610345ec77dd903a257b70bb1bfa2c1f2305f79f1041d944ed2ce65e6` |
| edited | `server/services/activeSpellService.js` | 71698 | `c482b56b2abe9ac116c5320e760129769e6116e602092c32fe139b1dd02c4706` |
| edited | `server/services/allyCombatService.js` | 12608 | `a8ea7996bbfd367e9728bcbd9b2324fe07116ac7e7e2439b033eef4247b91a41` |
| new | `server/services/arcanaSubclassService.js` | 89928 | `3570b9a1600082f6159bd837b738a60a9e39afcd2f6ea823ee6b5c234deed6ea` |
| new | `server/services/arcaneShotService.js` | 22989 | `2ec0aa7ab98b95d4d5fd8d82e238f8d82e3d04c83d366bb01c24304b619a05ad` |
| edited | `server/services/campaignBuilder/serviceRules.js` | 14550 | `9f238689668fcf67a4ced47de48ae88ea23b01ef1b1e789c360947515712c41a` |
| edited | `server/services/campaignKnowledgeService.js` | 44022 | `bf240a83cf156be538bbbea8d0733131a8038c73f2c8acd1e39e0df3fdfcfe97` |
| edited | `server/services/classFeatureService.js` | 41645 | `5d2e01c803d1bd50e6d539b7ad061ea24bb59f3f408e667c7dcd822581551414` |
| edited | `server/services/combatLoopService.js` | 38068 | `bb3ea0384dd672a27ce9e4796e4f03800ad21f2148918dc3b7620e08bc4b3095` |
| edited | `server/services/combatMarkerService.js` | 129175 | `777992c2ee3ee6ba9f1f982d023cc4b7c6c18ee582ed65a2505132758a359b17` |
| edited | `server/services/combatStatsService.js` | 28712 | `7e54f70265f921db153a08c114f21bc0258f9fe61afb836ce08f4355d0eccb94` |
| edited | `server/services/concentrationService.js` | 15541 | `b32166caa83bfeac8106f17acac346a94341146518cd49ba9f670ce642b11cee` |
| edited | `server/services/conditionService.js` | 59370 | `bcef57f21795447655c02781fb5cadd90ceadc94afc4fc90507b7c532a35ab3d` |
| edited | `server/services/diceSpendService.js` | 8378 | `8cf6f93c1e0e7ed6ca1752542c6c0b79795a3d2846f960960f1256cbf9cd6aaf` |
| edited | `server/services/dmPromptBuilder.js` | 226568 | `a67689b78a72b5574d9a563cbd9ebab6bff4b88d5598e34f3069070d887bd962` |
| edited | `server/services/durabilityService.js` | 16098 | `fc37dc4744a93d37300d294c63c2f3a21f02b3b454f87755a766027d7509fbb2` |
| edited | `server/services/enemyCombatService.js` | 42138 | `0f3985309d151ead915bc73e6cf64e75c9ac49eb1c6bfb32bf4bacbb0f3da6c3` |
| edited | `server/services/enemySpellService.js` | 101621 | `0153d9f717c77e7c2e51539b189913148df4c60510d74bc01375d30aa1ed9b30` |
| edited | `server/services/entityService.js` | 44453 | `3cf221e20080799be0cefe5ede2dd2df8cabac781bdd9eee6c45816a7c36519e` |
| edited | `server/services/featMechanicsService.js` | 46527 | `02b05ba149a5d5f00998f1a982d4f2e30b7051507e0450a285b388f5033f20e1` |
| edited | `server/services/hitReactionService.js` | 15104 | `c9acb4250f586b99e124ac050042212a4826242964f1644adcc7baa4c693de77` |
| edited | `server/services/lightService.js` | 21193 | `e392ccff6633a50714c835e343cdc3e6d230f7f371d1f364cdcb02cdf19f5221` |
| edited | `server/services/liveStateService.js` | 9740 | `a70efc691799fd1ace512ea6db63557ff9c6fd1ebe2c9d6c65ad76e77f9c0a63` |
| edited | `server/services/markerSchemas.js` | 87804 | `b93f11e248fcb14509cf912ec4bdcd94d1123a6cfc1cd8befede1cec9e45ec46` |
| edited | `server/services/merchantService.js` | 20175 | `a8f29a5ab144dd8b2a23e5b6217eee02c68985f8e2ca6f54b73464fc1cf305ef` |
| edited | `server/services/movementService.js` | 31688 | `f08bbcd82151030ece52514bf118f5286fa4a0aae32d2fb219b9c1b6a8419a1f` |
| edited | `server/services/partyAttackService.js` | 160276 | `a9e5e5de7f91baa34ec6f32a19f965e360b0925efdc02e54921b1e2e6b0cf5e7` |
| edited | `server/services/playerReactionDiceService.js` | 12684 | `5494afe053428df3531b22cd7be30d4a4872c64fb865fe82d635984c1c4df24c` |
| edited | `server/services/reactionOfferService.js` | 26147 | `bb4b587d1af3acb9043e1b5ebe7394ff18bdd7b06664730095004d5c5fa63011` |
| edited | `server/services/resistanceService.js` | 38787 | `bc0f2387e2b4eca3ff7c57ba87fa866a3b60d69d79f6ddb6061556c7a351ef68` |
| edited | `server/services/restTimeService.js` | 73745 | `b3c83e79569bd700282c13cfe060806e32dd2c0fc08ba4b0ffd7dc440815d2b8` |
| edited | `server/services/rollPromptService.js` | 8512 | `e6be7d2f2412b34f30417f645e644f8538d2fd097919535f86d8160bc5c5a680` |
| edited | `server/services/rollRequestService.js` | 94954 | `7d8ce416c232c153535026514b16c7991ea82d4920092b3bff791b64a545b59a` |
| edited | `server/services/spellCastService.js` | 143450 | `47e6723abc12d689af4c13f4a70edfc60feb0181115bcd47aea6058dbd1c117e` |
| edited | `server/services/spellSelectionService.js` | 21253 | `172dce554d8ead13cf8e15b63a540fbcb5003486861d13b5b14d77713542d144` |
| edited | `server/services/spellbookService.js` | 41535 | `655daa7c38c339a44070391d1bdbe756285f8b57dda9e7edf9c9e3809dbd8720` |
| new | `server/services/subclassChoiceService.js` | 11447 | `684789772268d3d8f04d6120f2d37c34b570439b9d932859bc0f2521389793eb` |
| edited | `server/services/subclassService.js` | 70514 | `3786a021e103e9e9d057280c82fb07e5ca3d956e31941f559b0f0fda9f133eb5` |
| edited | `server/services/summonService.js` | 24569 | `fe47f485d182450af49d901a0feb49af0899a35b63c5caad9021fb16b285fa51` |
| new | `server/services/vestigeService.js` | 34852 | `c6b3c8c69740d6a29c2d0e06ab86e1a6e58c63987a5cb1a32482f72e0c3ba44b` |
| new | `tests/arcana-subclasses.test.js` | 44253 | `4e63dcaab2509f1642b5c1a046597dc1b3e13f5ff76b2132940c2af742cae580` |
| edited | `tests/blood-hunter-subclasses.test.js` | 34533 | `d6505b36f88362d0532067a27dc8b85b8e84bad06380061e18203dab1f18efa2` |
| edited | `tests/combat-loop-fix.test.js` | 24065 | `422ea9b66e1623323e0782014965ff926e9950e9f2590953c880dab9d7e81f01` |
| edited | `tests/creator-test-notes-12-subclass-descriptions.test.js` | 8747 | `84ac093fde4a315a2debb3054c8417e3109139cadc4273490cfa1e9cdeaba1b2` |
| edited | `tests/ek-at-prepared-cap.test.js` | 39773 | `bf9358dca945855339ad863825134065b01c8b6cca2bce4abcad17288dd01464` |
| edited | `tests/gray-out-client.test.js` | 34753 | `6176bfc554cb0527656aa7e864f800f6acbffd7158a48595a7885d4046d0dfef` |
| edited | `tests/marker-strip.test.js` | 11755 | `228f9665a47a4938affb433cb4999d7c54b654a60a63c96372c609a1994a76e7` |
| edited | `tests/mechanics-hooks-always-prepared.test.js` | 37525 | `c69a86a4c3681b4847b609cf7d5c96530084c5b01c22cb943db9e8b05a7a624e` |
| edited | `tests/subclass-batch1.test.js` | 21775 | `8bc28995c4eb703917b89b9bf738e07da87ec04b04fbd70a32fa8774179b0bb9` |
| edited | `tests/subclass-batch2.test.js` | 16929 | `5b6011234c2b8594bb66562d0c79847dffa10944481c5d79bf6b7d774f26b8fc` |
| edited | `tests/subclass-scanned1.test.js` | 20413 | `6d0e7f3506952b5156801e5f86e2b1481235bd14d0e7bd50bd5f00beed424bdc` |
| edited | `tests/subclass-scanned2.test.js` | 22582 | `94abd0015ae4153abe7db75939631a33615e28b07bdc2df59bc5845500f1eeb6` |
| edited | `tests/subclass-scanned3.test.js` | 15026 | `018f23a76f6f09975e895a2b486ff598524b7a0e09dfc3c0f1ac75d8ecd619ae` |
| edited | `tests/subclass-scanned4.test.js` | 23870 | `e89285a8e95c2b65a2b32bb165f7df81daf6bc19ba38f55626d2a568d80a90a8` |
| edited | `tests/subclass-scanned5.test.js` | 21591 | `cc7ed7e3b09a38717446ad3dc73048fcc2987ea8a6f82a6e41f69428671e0824` |
| edited | `tests/subclass-tier0.test.js` | 11757 | `524887e74e9945bb2871302bacd6d5135dbd31dae070d4152dab9a7eefd61acf` |
| new | `tests/vestige.test.js` | 33196 | `37a30a14be7b6b08935fa1e94ce079f82f509d984b8fa0ce0811fc595c412a5d` |

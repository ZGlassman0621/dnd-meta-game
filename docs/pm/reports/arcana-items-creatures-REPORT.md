# arcana-items-creatures: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. This job adds the magic items and creatures of Arcana Unleashed: 47 items into the loot, shop and artifact pools, and the Chapter 6 creatures into the bestiary. It also rewords one theme ability, Living Conductor.

**The job was done in two passes.** The first covered batches 11, 12, 13 and 15 (version 1.0.316). Batch 14, pp. 138–147, arrived on 2026-12-27, and the second pass built the rest from it. This report covers both.

## Verdict

**BUILT + GREEN.**

- Builder's run: `npm test`, 360 of 360 files, 33,125 assertions, 0 failed (five files were retried by the runner after a native Windows crash of Node, and passed). Zach's `npm test` is the gate and has not been run.
- Start commit `2e55693`, version 1.0.315. Branch `phase-4-hybrid-combat` in `D:\DnD Meta Game\dnd-meta-game`, pulled first both times. New version **1.0.317**. No migration.
- First pass: commit `825208483533d7b6473323c88f0cfffabf222999`. Second pass: commit `299227492539180aaf5c17275bc1efb150fdec10`. This report is the commit after it.

| Asked for | State |
|---|---|
| 47 items | Built |
| Artifacts by deliberate placement only | Built. Since version 1.0.319 the engine places them (Zach, 2026-12-28) |
| Staff of the Lost in the cursed pool | Built |
| Eight school Archmages, Taisus, Venger | Built |
| Baelnorn, Darkenbeast, three Groundlings, Spellguard | Built |
| Living Spell generator and its three examples | Built |
| Living Conductor | Built |

## What was built, in play

### Items

A found item keeps the game's existing rules: it is unknown until identified, it has an owner, and it is priced from the rarity table. On top of that it now works. The player says what they do with it, and the engine keeps the charges, asks for the player's own dice, rolls for everyone else, and brings charges back at dawn.

- **Spells from an item** use the item's own save DC, cost no spell slot and no components, and work for a fighter as well as a wizard.
- **The player rolls their own dice**: charges regained at dawn, the d20 for a last charge, the staff's d20, damage. A companion's are rolled by the engine.
- **Said beside a die**: "4, lucky foot 15", "6, focus 5 and 3", "6, anchor", "dream wisdom".

Of the 112 powers and properties, the engine runs 87 fully, 17 in part, and 8 are the DM's to judge. The gaps are listed at the end. The DM is told each one in the same words.

### Where the items went

| Pool | Items |
|---|---|
| Common (loot and shops) | 9 |
| Uncommon | 14, and the azurite necklace |
| Rare | 15, and the chrysoprase and zircon necklaces |
| Very rare | 3, and the topaz necklace |
| Legendary | 3, and the fire opal necklace |
| Cursed | Staff of the Lost (one of the very rare), now the fifth curse the game deals |
| Artifact, in no pool | Queen Ehlissa's Marvelous Nightingale, Universal Pantograph |

The Necklace of the Beastly Familiar is one item in the book with five stones of different rarity, so it is five entries here.

**Artifacts** cannot be found at random, bought, sold, ordered, given as a quest or achievement reward, or handed over by the DM. An adventure text that lists one does not place it. The engine lays one, under the rules in "Artifacts, settled 2026-12-28" below, and there is only one of each in the world. The Pantograph copies and clones as printed. The DM is told that copies get noticed.

### Creatures

| Creature | CR | HP | AC | In the random pools |
|---|---|---|---|---|
| Abjurer Archmage | 15 | 198 | 16 | Yes |
| Conjurer Archmage | 15 | 225 | 16 | Yes |
| Diviner Archmage | 15 | 176 | 16 | Yes |
| Enchanter Archmage | 15 | 214 | 16 | Yes |
| Evoker Archmage | 15 | 214 | 16 | Yes |
| Illusionist Archmage | 15 | 220 | 16 | Yes |
| Necromancer Archmage | 15 | 225 | 16 | Yes |
| Transmuter Archmage | 15 | 220 | 16 | Yes |
| Baelnorn | 18 | 255 | 18 | **No** (see below) |
| Darkenbeast | 4 | 60 | 15 | Yes |
| Groundling Grunt | 1 | 45 | 14 | Yes |
| Groundling Stalker | 2 | 52 | 15 | Yes |
| Groundling Slayer | 3 | 58 | 15 | Yes |
| Living Thunderwave | 1 | 30 | 15 | Yes |
| Living Vitriolic Sphere | 5 | 76 | 15 | Yes |
| Living Cone of Cold | 7 | 105 | 15 | Yes |
| Spellguard | 5 | 105 | 20 | Yes |
| Taisus | 19 | 310 | 18 | Yes |
| Venger | 17 | 202 | 19 | **No** (decision 1) |

The bestiary's highest challenge rating was 12. The Monster Manual's CR 12 Archmage is untouched and stands beside the new eight. The DM is told these creatures' powers in full, because the book is newer than what the DM model knows.

What the engine now does for them:

- **Spells by the day are counted.** These casters have no slots. An Enchanter gets two level-7 Fireballs, and the third is refused.
- **Powers that recharge** (Spell Mimicry, Evocation Barrage) are rolled for by the engine at the start of the creature's turn, and the DM is told whether they are back. The Barrage is two castings in one action.
- **Groundlings go to ground.** The first attack that hits one does half damage, and its Reaction is spent. The player is told why.
- **A Spellguard protects whoever is beside it.** When an ally within 5 feet is hit, or fails a save against magic, it rolls a d20 and uses it if that helps. The player's own die is never rerolled; the Spellguard's replaces it, and the player is told. Spell attacks against the Spellguard have Disadvantage.
- **A Darkenbeast holds one spell** of level 5 or lower. Its creator casts it through the beast from within 30 feet, with no slot and no components, and the beast then dies.
- **A Necromancer's undead** have Advantage on attacks and saves while it is within 60 feet and able to act.
- **A Baelnorn's Frightening Glance** is a legendary action it can use once between its turns.

### Living Spells

Any Wizard spell of Conjuration or Evocation, level 1 to 5, that deals damage makes a creature: level 1–2 on the Thunderwave's numbers, 3–4 on the Vitriolic Sphere's, 5 on the Cone of Cold's. The DM only has to name it. "Living Fireball" has 76 HP, is immune to fire, strikes for fire, and bursts as a Fireball at DC 15. In the current spell list 50 spells qualify. Any other spell is refused with the reason.

### Venger's Booming Censure: settled

Zach confirmed 4d6 Psychic on 2026-12-27. The "not settled" mark is gone.

### Baelnorn placement (flagged as the brief asked)

The Baelnorn is in the bestiary and can be placed by name. **It is in no random pool, in any year.** The random pools do not know what year a campaign is in, so this is the only way to be sure one never appears over a ruined Myth Drannor while the city still stands. Its entry tells the DM that Myth Drannor is a living city until 714 DR, and that before then a Baelnorn guards a vault, a crypt or a grove instead.

The Spellguard has a similar era problem. The book ties the order to Alustriel's Silverymoon, which is far later than the start of the game, so that line was left out and the creature is a bodyguard anywhere.

### Living Conductor

It now reads: "When Lightning damage strikes you, even if you take none, your next weapon or spell attack within a minute deals an extra 2d6 Lightning damage." The extra 2d6 is still the DM's to apply, as before.

## Replaced by newest-wins

**None.** No name among the 47 items or the nineteen creatures was already in the live lists. Two near names are different things and stay: Potion of Fire Breath (beside Potion of Dragon's Breath) and Spellguard Shield (an item; the Spellguard is a creature). The Staff of the Lost summons a "Minotaur of Baphomet", which is the 2024 name of the Minotaur already in the bestiary, so that block is used.

## Deeper pass: older errors found and fixed

All of these were there before this job. The first five failed without a visible error.

1. **Companions could not attune to items**, and a companion Artificer's infusions could not find their owner. Both read a column that does not exist.
2. That led to a check of every fixed database statement in the server, 3,179 of them. Five more places named something that does not exist:
   - A companion's grapple had no escape DC.
   - The DM was never told how a companion's special spells are cast.
   - When a session's people were extracted, somebody already known whose place was new made the step fail (two places in the code).
   - When somebody died, the record that they were alive was not retired.
   - The living world's tick never wrote its date.

   `tests/sql-columns.test.js` now checks every such statement on each run.
3. **Reworded theme abilities never reached a running game**, because the text was only written once. Living Conductor's new words would have been missed. Theme abilities, team tactics, synergies and mythic amplifications now follow the data at each start. A trial on a copy of `local.db` found no old words waiting there.
4. **Magic Resistance did nothing, for any creature.** 33 creatures already in the game print it, and none got Advantage on a save against a spell. All of them do now. This makes demons, devils and similar foes noticeably harder to affect with spells, as the book means them to be.
5. Summoned allies ignored Advantage and Disadvantage on saves against running spells. Both now count.
6. `character-hp.test.js` failed when a fight test happened to run before it, because both used session number 1. It now uses its own number. The game was not affected.

## Tests

- `tests/arcana-items.test.js` (new, 172): the pools; artifacts refused by every route; both sides of each die (minotaur or none, crumbles or holds, save made or failed); minotaurs start a fight with their own numbers; item spells, charges, dawn, attunement, timed effects, and what the DM is told.
- `tests/arcana-creatures.test.js` (new, 264): each block against the page and against its own arithmetic; the pools; daily spells; initiative; both sides of every recharge die; Go to Ground used, spent, not possible, and not for a Fireball; every outcome of the Spellguard's die; a Darkenbeast's seven refusals, its death, and its death when the spell is countered; and the generator tried on every spell in the list.
- `tests/sql-columns.test.js` (new, 4).
- Changed: `loot-found` now expects five curses; `arcana-theme-abilities` covers the new words.
- Twenty-four things were broken on purpose, twelve in each pass. The tests caught 22. The other two breaks, in the first pass, changed nothing, because a second guard does the same job; both tests were made stricter anyway.
- A parallel run in ten separate copies had two failing files. One was a dropped local connection under load, in `self-knowledge`, which passes alone and in the full run. The other was the test-order fault fixed as number 6 above.
- Every named import in the changed files resolves (2,097 in the first pass, 828 in the second). No new lint errors. `local.db` has the same SHA-256 as before (`3417b5bd…3b5a`).

## Cost and usage

No money spent and no paid model calls.

## Not done, still open

- **No look in a real browser and no live-model check.** Whether the DM model reliably writes the marker that uses an item is unproven.
- In combat the engine deals only the first damage type of an attack, for every creature. This leaves out the Taisus's 3d10 Psychic and Venger's 3d6 Fire. It is an older gap that now matters more.
- Told to the DM as text, not run by the engine: Brain Drain's lost spell slot; Paralyzing Touch's paralysis; a Claw's grapple; Vitriolic Sphere's second burn a turn later; Sunlight Sensitivity (the engine does not know where the sun is); an Archmage's spell in place of one attack; and what Venger and the Baelnorn gain in a lair.
- **Other printed traits the engine does not apply**, for older creatures: Pack Tactics (22 creatures) and Dark Devotion (7) are the largest. They were found while fixing Magic Resistance and left alone, because they are attack and fear rules this job does not touch.
- Out of scope per the brief: Evolving Magic Items, the Tomb, factions.

## Decisions made (reversible, for veto)

1. **Venger is not dealt at random.** He is one person, and a random room could have held two of him. Adventures can still name him. To reverse: delete `unique: true` from his entry.
2. An Intelligence check counts as the Study action for the Thespian's Playbill and the Scholar's Anchoring Bangle. The game has no separate Study action.
3. Somebody with no spellcasting of their own uses an item's spell with proficiency and an ability modifier of 0.
4. Namer's Needle: the critical hit is settled as extra dice after the hit, because the name is said after it.
5. Dispelling Ammunition ends one spell of level 3 or lower that the engine has on record for the target.
6. The color of a Potion of Dragon's Breath is rolled by the engine when nobody has said it.
7. **A foe's reaction is used by the engine the first time it would help**, not chosen by the DM (Go to Ground, Defensive Divination).
8. A Darkenbeast dies even when the spell cast through it is countered: the magic has left it either way.
9. A Living Spell's burst cannot be countered. The page calls it a replicated effect, not a casting.
10. Only the three printed Living Spells turn up at random. The rest appear when an adventure or the DM names them.
11. Marshal Undead helps every Undead on the Necromancer's side, where the page says those it chooses.
12. The Groundling Slayer's Constitution save was +2 for want of a readable page. Settled as +4 by Zach on 2026-12-28.
13. The Pantograph's diamond dust is checked the same way as Greater Restoration's.

Each is a small change in one place.

## Needs Zach's decision

Nothing is open.

### Artifacts, settled 2026-12-28 (version 1.0.319)

Zach ruled that the engine and the DM place the artifacts, not Zach; that neither shows up before 600 DR or below level 17; and that a legend of one may be heard earlier, as long as it never feels common.

- **Where one lies.** Each new chapter from 600 DR on, for a hero of level 17 or higher, has a 15% chance that one lies there. The engine picks a guarded dungeon, ruin, cave or fortress nobody has entered yet. The DM is not told.
- **One of each in the world.** If its chapter ends, or the hero dies, and nobody found it, it can lie somewhere else later. Once found, it is found for good.
- **The legend.** Each new chapter from 600 DR on, at any level, has a 10% chance that an old tale of one is known there. The DM is given it only in a settlement, an inn or a temple. It is told once in the world, as something nobody has seen and most doubt, with no place in it. It stops once somebody has the thing.
- **The DM's part.** Who brought it, why it lay there, and the Nightingale's four properties are the DM's to settle. The engine writes the four down when the DM names them and keeps them before it. It does not apply them.

The 15% and the 10% are Claude's numbers. Both sit just below the two artifacts in `server/data/arcanaItems.js`.

Answered on 2026-12-28: the Groundling Slayer's Constitution save is **+4**. The game uses it from version 1.0.318, a small commit after this report's; the hashes below are those of 1.0.317.

## How to verify

1. Run `npm test`.
2. In a game with a Wand of Teeth, attack with it. You should be asked for 3d8, and the wand should show 9 of 10 charges.
3. Ask a shop for a Universal Pantograph. It should be refused.
4. In a test game, start a fight with a Groundling Grunt and hit it. The first hit should do half damage and say that it dropped flat.
5. Start a fight with a "Living Fireball". It should have 76 hit points, and fire should do nothing to it.

## Gaps the DM is told

| Item | Whose | What the engine does not do |
|---|---|---|
| Conjurer's Canopy | Part | the weather keeps no record of who is under it: say that rain and snow stay out |
| Dictation Quill | Part | the ink it uses is not counted and the page is not kept: what it says is yours to tell |
| Elocutionist's Lexicon | DM | which word, and what the page says, is yours to tell |
| Ensorcelled Missive | Part | the word is kept; what is written on it is yours to remember |
| Evergreen Fertilizer | Part | the plant has no record of its own: it thrives for a year in what you tell |
| Sweeping Broom | DM | what it uncovers or clears away is yours to tell |
| Boon Companions' Bands | Part | the engine spares them from a spell; for a breath weapon or another feature, say that they are unharmed and write [GEAR: Do="power" Item="Boon Companions' Bands" Use="spare"] |
| Dispelling Ammunition | Part | the engine ends a spell it keeps on record for the target; a spell only you have told of ends in what you tell |
| Magewright's Gloves | DM | the engine does not halve the days of a work in hand: count half as long |
| Martialist's Quarterstaff | Part | the range of 20 and 60 feet is yours to hold to: write the ATTACK and say it was thrown |
| Orb of Divination Detection | DM | the engine does not see a spell cast on them from far away: when you have somebody scry on them or read their thoughts, the orb glows, and say so |
| Potion of Tirelessness | Part | the clock still counts eight hours for a long rest: tell it as four quiet hours awake and the rest at leisure. That magic cannot put them to sleep is yours to hold to |
| Spell-Slinger's Puppet | Part | the voice is waived for a minute; whether they are within 30 feet of it is yours to judge |
| Thief's Thimble | Part | for a trap the engine springs; for one you tell of, write [GEAR: Do="power" Item="Thief's Thimble" Use="trap" Charges="the damage"] in place of HP_CHANGE |
| Dream Weaver | DM | the engine does not know where the tapestry hangs: give the look of whoever sent a Dream, and Advantage on such a save while they sleep beside it |
| Mage's Manacle | Part | moving the bound creature with them is yours to tell |
| Prismatic Rune | Part | the engine changes the player's own damage dice while they wait to be rolled; a companion's are rolled at the cast, so for a companion write it BEFORE the SPELL_CAST |
| Secret Keeper's Circlet | Part | you decide when the trigger has happened, and then write Use="forget" |
| Secret Keeper's Circlet | Part | the record keeps what happened; the character's own knowledge of it is gone, and what a player says they remember of it is not theirs to say |
| Necklace of the Beastly Familiar (Zircon) | DM | the bestiary has no Hippopotamus, so the engine will not make up its numbers: the shape is yours to tell, and it cannot fight in it |
| Tramontane Armor | DM | the engine does not know what the hard ground is made of: say so when snow, ice, rubble or undergrowth would slow them, and do not charge it |
| Workshop Wrecker | Part | you write it at the start of each of their turns; what it breaks in the room is yours to tell |
| Queen Ehlissa's Marvelous Nightingale | Part | you say who comes within 15 feet; the engine rolls the save and tells you who is bound |
| Queen Ehlissa's Marvelous Nightingale | Part | the engine keeps the DM's words for the four properties and does not apply them |
| Queen Ehlissa's Marvelous Nightingale and Universal Pantograph | DM | who brought it there, and why |
| Queen Ehlissa's Marvelous Nightingale | DM | the tables of artifact properties are not in the engine: they are the DM's to settle, by Use="properties" once somebody is attuned to it; the engine keeps the words and does not apply them |
| Universal Pantograph | Part | the engine takes the diamond dust and the 120 days; the clone itself is on record as a clone and wakes only when its original dies, which is yours to tell |

## Files

Every file changed since the start commit, in both passes.

| File | Bytes | SHA-256 |
|---|---|---|
| `CLAUDE.md` | 102079 | `194e3fdf1627a941d4e998c348ea0d167f7d4276b4fcce59abfb00fd9c1682e6` |
| `client/package-lock.json` | 57499 | `3a8bd5fedfbcbbb9e34b4eca6ad76ea15e75b2db9c6ee9806ef9fd0a8fa8a91a` |
| `client/package.json` | 427 | `e3748ce8c519385280525e381eaa563c2246d9ae9ca3497daa3ddbef43503a1d` |
| `docs/pm/arcana-items-creatures/BRIEF.md` | 3404 | `c8e2759ebb0044827525d6f73baf1bc77ea4c67f4b63d061384f8678e1f394cc` |
| `docs/pm/arcana-items-creatures/batch-11-factions-items-pp106-116.md` | 14828 | `a6f7e703f52c6d35fb2abe70c4c6f0e02c2b7e268f0526ab83680760fecc2af8` |
| `docs/pm/arcana-items-creatures/batch-12-items-pp117-126.md` | 15507 | `37aaeb5e15e29b694ec00da820e408da1723fc97b739da3097f21f29eabf0b54` |
| `docs/pm/arcana-items-creatures/batch-13-evolving-archmages-pp127-137.md` | 10518 | `64ce807bf8ffb621295fb1deedf8dd5c1682076bd75d970cfabc250096b56883` |
| `docs/pm/arcana-items-creatures/batch-14-creatures-pp138-147.md` | 12895 | `a75a28c7c6eb522ac745158517a349e9257fae767f45691f422e47508316ee56` |
| `docs/pm/arcana-items-creatures/batch-15-creatures-tomb-pp148-157.md` | 12076 | `34cdb0c68fd7438783967230c65ca7945f4ba1f266f16219917d1920255a9f13` |
| `package-lock.json` | 124787 | `283179506afb926331507c69945985053e033f7e0296fa0c773c475e7c35f0a7` |
| `package.json` | 1912 | `3b0473318e75e9a315fc479a8e1714752f1a8768324180be88be9d30fea8a8eb` |
| `server/data/arcanaCreatures.js` | 30397 | `786b184ef5f748183675c87cb09ed8bd80fd3b98dc7c4671c79295a04122d2a9` |
| `server/data/arcanaItems.js` | 42206 | `a12872644def9d9e04f5fad0a36256feba7093b68ef2dcf69055c4f15663cd46` |
| `server/data/arcanaThemeAbilities.js` | 15585 | `d0c857d074290c0726c67414054df262b433f585340666763fba48edfe69d828` |
| `server/data/bestiaryData.js` | 474305 | `268891edec7250778658f04b9dbb91bc3782620247e977bb0ef07d212998d1be` |
| `server/data/gearMarks.js` | 3232 | `cc8a0de95274441d1afe9cff2a48cd1917fc6e5d43ae8efc8457b94e3ba14656` |
| `server/data/lootLooks.js` | 7313 | `07f5e6cb668a7099d0eba781bf71b467cc817df27fb8cc6184a5a5e2647d7b03` |
| `server/data/magicItemFacts.js` | 5026 | `e50c828b0f397fb1d2e1e55bb6161e23e3a4433e970b283e7f9707dd87628a03` |
| `server/data/merchantLootTables.js` | 83816 | `8a66e41592e6dfbfaa5d40d0d7ae087e51a883a44133ffd196cfa3cfb44e8efa` |
| `server/data/priceBasis.js` | 11314 | `7a6625694a81a137966a9fa65893ee55c9713d6182403711c0ea8c6c66e150fb` |
| `server/data/spellCatalog.js` | 13248 | `822bd3a87dc6c273edf97bf81eaf73630eea2480a4f242e5b291758d649c4620` |
| `server/routes/dmSession.js` | 349109 | `ead35ba356628b24366d0ae6d0c7f173c98e30a2b326c361e4b2d9b728e832b7` |
| `server/services/achievementService.js` | 9863 | `c0ec6995dfa2a94409d025f1958809401732029bc5fae53f14559f774aa14cca` |
| `server/services/activeSpellService.js` | 72745 | `3ea5210857f47582d9b392c39b6b076e8b0dba3901be3b17e54275e68254ae59` |
| `server/services/allyCombatService.js` | 13006 | `39412078dc0547e808f57f28d2edc06455a969462be6b69fe4e151079753390b` |
| `server/services/arcanaItemService.js` | 77545 | `1819654a1b86f169f48406655aeec477a29f616c66e3a96b7679f1272d5d5448` |
| `server/services/artificerService.js` | 40988 | `870373a6732d6e79a056e9eba975518b034d5b3cc2ddd3a57386f312f2b8488f` |
| `server/services/attunementService.js` | 18158 | `7b262370618f7f94c33316f72618a7eb9ed87a67d306b9f13470c3212fa15b6f` |
| `server/services/bestiaryLookupService.js` | 13640 | `1bfdf12c25bd7aae1657ed5ba3d59962c8eaf4d10e134ae68b4165ce5efa103c` |
| `server/services/blastService.js` | 11455 | `cbe71dc5e58ab1fe154afc3acde1b80430e4f3bbf782435c5f7d90bec035769d` |
| `server/services/combatMarkerService.js` | 130357 | `6c83adb17e0d57a3db043e5c810f3c6dad53d1449f5903499344d3334b45837d` |
| `server/services/concentrationService.js` | 15973 | `50a14d40683a540fe48057129061a829d7dfef7c076c67164c44a0dcaa924065` |
| `server/services/conditionService.js` | 59398 | `41e76837cb784768e2807470232cd07845a8c191cd92ce24211a3e8d0624402e` |
| `server/services/creatureTraitService.js` | 9509 | `44cc8f39fdaad167887c12b4866c170be6d7d79480840b14c9ce897060f10c30` |
| `server/services/diceSpendService.js` | 8810 | `c0b7050104634c9a88a02c5d50c16da0cfc7f32a091538c7076bfa91975c5b6f` |
| `server/services/displayService.js` | 34110 | `8a36c19a1c6c0138e6a457f83cf3b3fc8dfa4de31170b3fd7b0c3774c284a780` |
| `server/services/dmPromptBuilder.js` | 229897 | `9d4ab237ac3e9b1c13b78bdc26f857c52f3da224da32bbc955ac8eecd8e143b6` |
| `server/services/dungeonContentService.js` | 23670 | `d343981b447cee19e0b918946f0e5d15de9e5b815abba30caff42ce25029d48f` |
| `server/services/durabilityService.js` | 16090 | `6431818e24bd4e1f16195b5fd54e7f2f7da7b2befc1e2bfbc25168e4a0b57ef2` |
| `server/services/enemyCombatService.js` | 42831 | `97030ad99bb939e7376afb511f2ef418db020eab82504a71e5418bfc12e873db` |
| `server/services/enemyEconomyService.js` | 24151 | `4c9ae81d375de9418fb3852e905cddcffab0a06e42fd71c864877bb7bfbb25ce` |
| `server/services/enemySpellService.js` | 103580 | `6a6c14de258bda8ce04389a3675ba3c1805353bcbabc89074f45d3e7f5326af4` |
| `server/services/entityService.js` | 44439 | `6a2c0248847e19f566ff584266778fb2f3195566607bca41d06fb8ac8bc62d39` |
| `server/services/itemCastContext.js` | 1170 | `c1eaaec4d9b3fe554525338934c2afc0cf9313214ab6dd9561ce73c63bd8934e` |
| `server/services/lastDamageService.js` | 3286 | `a40fba06c15580ceb3a0f8e493d3c5550c5e38aef4b48496b5fd4ec7ca470749` |
| `server/services/lightService.js` | 21271 | `a5fcb059d6bbecbffd7a35ffd9519d67f7a491b000a9feec86529d75e88f1906` |
| `server/services/livingWorldService.js` | 39519 | `fffcf0a8fa621044f09629f3078d110fa5ef3705c8162322a555a885d96bea29` |
| `server/services/lootDropService.js` | 4250 | `d6445d328eee89b4b0219d4320e3fef093f94d77376aff0f9c295db6863b33ce` |
| `server/services/lootFactsService.js` | 6024 | `344c35d68ca4a26871675567ae767a5c3b3bc650dd7e76c1d12a2cc694a870a5` |
| `server/services/lootLedgerService.js` | 21468 | `02cabba4945f2a1c5a9d8d86057d3f3d209a26ce10f54317de9c56fca2104401` |
| `server/services/lootPlanService.js` | 22445 | `3e60da72906083ac833b0e60a944186adb345ed0615ad84ca5d6343609386e07` |
| `server/services/lootSearchService.js` | 33870 | `ac11e497d3e5ed712ac24a3f815fc8773d7da84e526f08d3b3e7d64b16ce1050` |
| `server/services/lootTradeService.js` | 41599 | `d5ab9a1758421537b03fefbf8f809d1730a5b0eeba824b4d04395de2305d8140` |
| `server/services/magicFeatService.js` | 87432 | `babe987eddb6eb79b150f12baa2d9926d2bad3b91056c81894694c15c5bebf4e` |
| `server/services/magicItemDiscoveryService.js` | 20661 | `9e8c0e5759843ad52c6ca0e2a7fb19da1e4b5726d629a5d9f41d12bfe022c92c` |
| `server/services/markerPipeline.js` | 8882 | `aeb977bb2c4cfbf4bb54cf383ac54d746319ae666d622cdfbf22063ad3c747ed` |
| `server/services/markerSchemas.js` | 88279 | `123a7c20e6ccb793f96e2a638087f84d295a81d707853a3b429e7b14d1bce78d` |
| `server/services/merchantOrderService.js` | 21233 | `18d82b5e1f17b528bd51ad76d072ff1837e9d520b5efc97f0c96029f8737aa3e` |
| `server/services/merchantService.js` | 20388 | `bc4555850845b6b6265d02f8ea12242afa1f1285cf2cf0ad5b03289e236bea19` |
| `server/services/partyAttackService.js` | 163801 | `57f0bd2fe4e706118c55c6bb5d0251470678c4bfc81577e0d8d76db4e1b57b21` |
| `server/services/playerReactionDiceService.js` | 13056 | `efdc758e000dd6dc182357baf3d97e93b2d315ec2c321e871032b612fb473a2a` |
| `server/services/progressionSeedService.js` | 13422 | `f83a3360ef111f6a66a218e6b1b23c4561f0b454607cb8fa48b38d558bca8ce5` |
| `server/services/questService.js` | 19784 | `0b989f4fe0de590a2f63367d19b04b19cef10dfe646b3d136f25017975ca5834` |
| `server/services/reactionOfferService.js` | 26166 | `f2beb18c16e7de2f87259a0e659379cdd393b54f0f88de31f6355644f6a99627` |
| `server/services/reactionService.js` | 4732 | `1f53e291c6cacb16eed0fecdc2b98a00f645fd592ee13126bfac7319e2ecdb92` |
| `server/services/rollRequestService.js` | 96417 | `02a2aa147b6979cf8203fc1d47fbac397600cfb7ce34ed4384fd29749235d038` |
| `server/services/spellCastService.js` | 145544 | `e12bcc72170c2726499c7c66683bd9c776e6ac0aa32522e1701b6dbabbee675a` |
| `server/services/spellComponentService.js` | 8401 | `efed05f430b385052ee56310646917e933b43ff1db522d64c6d5060ae09c5c0e` |
| `server/services/storyChronicleService.js` | 40624 | `927cd91c1e6894f5155d256e34d9617062e348ced0d7f0106e125fe1b224503c` |
| `server/services/summonService.js` | 25325 | `758329f375b175b949b98abd0e6ef2e2bb6198bdfdf48c7fafd6e1ca26e44cca` |
| `server/services/tableVoice.js` | 14877 | `1204049d01e240368a977552ee2f51c095a5ade3ed3a28120f502f74b429ca76` |
| `tests/arcana-creatures.test.js` | 40743 | `130717c067141ba09d9dff2ce112300d44034383469eee837155857be0e29267` |
| `tests/arcana-items.test.js` | 43122 | `e408aeea367b078367d19dbc0145a19184e408a8f447f932ecf826128223239d` |
| `tests/arcana-theme-abilities.test.js` | 18576 | `18bc099b78b9b3b56847de7fe084a7d50fbe4f52b08b4ee9dc0487796734ed5b` |
| `tests/character-hp.test.js` | 8824 | `b913a823b889194796d5664c9e5c706b4bdcc45b3dbaf6e747d574b594d5af4e` |
| `tests/loot-found.test.js` | 32406 | `0c3954acb393b5c4c28cd83b1ad0385d4f76815a223f7f0307708338a9b757ab` |
| `tests/sql-columns.test.js` | 2449 | `a1b25a27558f0c82aef5eed6b0062bcd39fcab978b0cf34ec1a6d2e16bc59a9b` |

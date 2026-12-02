# species-2024-rebuild — report

## Understanding

Seven of the eleven MVP species still carried 2014 trait sets: Elf, Gnome, Tiefling, Dragonborn, Aasimar, Dwarf and Halfling. The job was to rebuild them to the 2024 Player's Handbook text in the attached transcription, make every choice the text names choosable (elven and gnomish lineage, fiendish legacy, spellcasting ability, Keen Senses skill, dragon type), keep the non-PHB variants as additions on the new base, bring Mixed Ancestry into line, say what happens to saved characters, and fix ancestry feat text that pointed at removed traits. This supersedes `creator-lineage-text`, which was not run. Only the suites this job touches were run; the full gate is Zach's.

**Two things in the brief that did not match what was found:**

- The brief names the transcription `...2026-12-02.md`. The file attached, and saved beside the brief, is `phb-species-pp186-197-transcription-2026-11-24.md`.
- The brief is sequenced after creator polish rounds 1–2 are committed, pushed and gated. Both rounds are committed and on `origin`. I saw no record that the full gate has run on them.

**2014 leakage in the transcription:** none found in any trait block. The prose on pp. 188 and 193 still mentions hill and mountain dwarves and lightfoot and stout halflings, as names some settings use. Nothing was built from it.

## Verdict

**BUILT + GREEN** on the touched suites. The full gate has not been run.

## What was built, in play

- **Creator.** The seven species show their 2024 traits and give no species ability scores (Human already worked this way; themes give the increases). Elf, Gnome and Tiefling require a lineage or legacy, then ask for the spellcasting ability. Elves choose their Keen Senses skill. Every dragonborn picks one of ten dragons; the colour subraces are gone. Aasimar have no path to pick. Tiefling and Aasimar can be Medium or Small.
- **Lineage and legacy spells** open at character levels 3 and 5, are always prepared, and have free casts that spend no slot. The DM prompt lists them. A cast with `Free="true"` uses one; with no slot left the free cast is used automatically. An upcast needs a slot. Rests return them.
- **High Elf** can replace the lineage cantrip with another Wizard cantrip once after each long rest, from the character sheet (Features & Traits, "Species Magic").
- **Dwarven Toughness** now changes Hit Points: +1 at creation and +1 at each level-up. The engine did not apply it before.
- **Mixed Ancestry** can choose the Elven Lineage, Gnomish Lineage or Fiendish Legacy and its ability, and the power descriptions match the rebuilt text.
- **Non-PHB variants** (Pallid Elf, Sea Elf, Draconblood, Ravenite, Lotusden Halfling, and the Healing, Hospitality, Warding, Scribing and Shadow marks) now sit on the 2024 base and list only what they add or replace. Their own trait text is unchanged.
- **Human Versatile required at Review** was already built in creator-polish-round-2 (`c45734d`); nothing changed here. **Half-Orc Mark of Finding stays optional**, recorded as decided (PM, vetoable); no code change.

## Old and new, per species

| Species | Old (2014) | New (2024) |
|---|---|---|
| **Aasimar** | Medium, 30 ft. Cha +2. Darkvision 60; Celestial Resistance; Healing Hands (HP equal to level); Light Bearer. Subraces Protector (Radiant Soul), Scourge (Radiant Consumption), Fallen (Necrotic Shroud) | Medium or Small, 30 ft. No ASI. Darkvision 60; Celestial Resistance; Healing Hands (d4s equal to Proficiency Bonus, once per long rest); Light Bearer (Charisma); Celestial Revelation from level 3 (Heavenly Wings, Inner Radiance or Necrotic Shroud, chosen at each use). No subraces |
| **Dragonborn** | Medium, 30 ft. Str +2, Cha +1. Draconic Ancestry; Breath Weapon (2d6); Damage Resistance. Ten colour subraces | Medium, 30 ft. No ASI. Draconic Ancestry (ten dragons, a choice); Breath Weapon (1d10, then 2d10/3d10/4d10 at 5/11/17; 15-ft cone or 30-ft line chosen each use; Dex save DC 8 + Con + PB; PB uses per long rest); Damage Resistance; Darkvision 60; Draconic Flight from level 5 |
| **Dwarf** | Medium, 25 ft. Con +2. Darkvision 60; Dwarven Resilience; Dwarven Combat Training; Tool Proficiency; Stonecunning (History on stonework). Subraces Mountain (Dwarven Armor Training), Hill (Dwarven Toughness) | Medium, 30 ft. No ASI. Darkvision 120; Dwarven Resilience; Dwarven Toughness; Stonecunning (Tremorsense 60 ft for 10 minutes on stone, PB uses per long rest). No subraces |
| **Elf** | Medium, 30 ft. Dex +2. Darkvision 60; Keen Senses (Perception); Fey Ancestry; Trance. High Elf (Elf Weapon Training, a cantrip, extra language), Wood Elf (Weapon Training, Fleet of Foot, Mask of the Wild), Drow (Superior Darkvision, Sunlight Sensitivity, Drow Magic, Drow Weapon Training) | Medium, 30 ft. No ASI. Darkvision 60; Elven Lineage (required); Fey Ancestry; Keen Senses (Insight, Perception or Survival); Trance. Drow: Darkvision 120, Dancing Lights, Faerie Fire (3), Darkness (5). High Elf: Prestidigitation (swappable), Detect Magic (3), Misty Step (5). Wood Elf: 35 ft, Druidcraft, Longstrider (3), Pass without Trace (5) |
| **Gnome** | Small, 25 ft. Int +2. Darkvision 60; Gnome Cunning (Int/Wis/Cha saves against magic). Forest (Natural Illusionist, Speak with Small Beasts), Rock (Artificer's Lore, Tinker) | Small, 30 ft. No ASI. Darkvision 60; Gnomish Cunning (all Int/Wis/Cha saves); Gnomish Lineage (required). Forest: Minor Illusion, Speak with Animals (PB free casts per long rest). Rock: Mending, Prestidigitation, clockwork devices |
| **Halfling** | Small, 25 ft. Dex +2. Luck; Brave; Halfling Nimbleness. Lightfoot (Naturally Stealthy), Stout (Stout Resilience) | Small, 30 ft. No ASI. Brave; Halfling Nimbleness (can't stop in the space); Luck (may reroll a 1 on a D20 Test, must use the new roll); Naturally Stealthy. No subraces. The species description's height now reads "two to three feet" |
| **Tiefling** | Medium, 30 ft. Int +1, Cha +2. Darkvision 60; Hellish Resistance; Infernal Legacy (Thaumaturgy, Hellish Rebuke, Darkness) | Medium or Small, 30 ft. No ASI. Darkvision 60; Fiendish Legacy (required); Otherworldly Presence (Thaumaturgy). Abyssal: Poison resistance, Poison Spray, Ray of Sickness (3), Hold Person (5). Chthonic: Necrotic resistance, Chill Touch, False Life (3), Ray of Enfeeblement (5). Infernal: Fire resistance, Fire Bolt, Hellish Rebuke (3), Darkness (5) |

## Existing characters

The rule: **trait text is read live, so a saved character reads the 2024 traits at once. Numbers already stored are not rewritten.**

- Untouched: ability scores (old species bonuses stay in them), Hit Points, the stored speed, skills, proficiencies, known cantrips and spell lists, and the subrace string.
- Combat movement reads the species registry, so saved dwarves, halflings and gnomes move 30 ft in combat even though the stored speed says 25.
- Migration 127 adds `characters.species_uses_json` and carries two things: a finished tiefling with no subrace becomes `Infernal Tiefling` (the old fixed legacy), and a colour dragonborn gets that colour as its dragon pick if it had none.
- Removed subrace strings (Hill and Mountain Dwarf, Lightfoot and Stout, the colours, the aasimar paths) resolve to the base species. `Dark Elf (Drow)` resolves to Drow.
- Lineage spells are derived, so a saved Drow, High Elf, Wood Elf, Forest or Rock Gnome or Infernal tiefling gets them without a stored spell change. They show no spellcasting ability until one is picked; the server accepts the late pick, and I did not check for a screen that offers it.
- Dwarven Toughness is not added retroactively. A saved dwarf gains the +1 from the next level-up.
- A saved elf or gnome with **no** subrace has no lineage, and cannot pick one because species and subrace are locked on a finished character (decision 3).
- Elves keep the old Perception proficiency.
- A saved Mixed Ancestry character holding a lineage power has no lineage until the pick is made.

## Ancestry feats

References to removed traits were fixed in the Dwarf, Elf, Drow, Dragonborn, Tiefling, Halfling, Gnome and three Aasimar lists. No feat was redesigned or renamed. All three aasimar lists are now offered to every aasimar. Startup seeding now refreshes a feat's `mechanics` line as well as its description, so existing databases get the new wording. The feats that no longer sit right are in decision 4.

## Test results

- 116 species-related suite runs, all green: 117 files, 8,388 assertions passed, 0 failed.
- New: `tests/species-2024-rebuild.test.js`, 110 passed.
- Updated for the new rules: creation-lock, creator-gaps-batch, creator-next-stage2, stage4, stage5, stage5-validation, stage6, stage6-commit, creator-polish, creator-polish-round-2, creator-test-notes 2, 5, 11 and 20, species-registry, species-registry-outside-fr. The changes replace 2014 expectations (colour subraces, Hill Dwarf scores and speed 25, the dwarf artisan tool, aasimar variants).
- Lint: no new errors in any changed file; errors already in `character.js`, `dmPromptBuilder.js`, `movementService.js`, `restTimeService.js` and `spellCastService.js` are unchanged in count.
- Client build passes.
- Browser (headless Chrome, throwaway database): dragonborn dragon picker and scaling text with no colour variants; 2024 dwarf; required lineage and legacy labels; casting ability and Keen Senses pickers; aasimar forms with no paths; Mixed Ancestry elven lineage ability picker; Species Magic on a High Elf sheet; no console errors. Not clicked in the browser: the cantrip swap and the Mixed Ancestry gnome and fiendish pickers.

Suites run: audit-cross-system, bestiary-full, campaign-builder-skeleton, campaign-fill, campaign-import, campaign-play-slice, campaign-rolling, campaign-secrets, campaign-seed-ingestion, capstone-combat, catalog-gaps-otto-mansion-sword, character-memory, chronicle-rollup, class-audit-severe-seven, cold-exposure, combat-real, companion-activities, companion-loyalty-prompt, companion-skill-checks, consequence, creation-lock, creation-solidification, creator-gaps-batch, creator-next-stage1-mixed-ancestry, creator-next-stage1-origin, creator-next-stage2, creator-next-stage4, creator-next-stage5, creator-next-stage5-validation, creator-next-stage6, creator-next-stage6-commit, creator-polish, creator-polish-round-2, creator-round-3, creator-server-persistence, creator-test-notes-1-client, creator-test-notes-11-warlock-pact, creator-test-notes-2-client, creator-test-notes-2-server, creator-test-notes-20-snake-case-skills, creator-test-notes-5-ancestry-feat-resume, display-casting, dm-prompt-builder, downtime-rest, exhaustion-2024, faction-standing-prompt-snapshot, feat-addition-14, fresh-create-blank, gray-out-client, h1-teach-the-markers, h2-h3-2024-rules, healers-kit-stabilize, human-2024, human-versatile, hybrid-combat-dice, integration, item-3a-world-ids, item-3d-action-markers, item-6-spells, item-8-conditions, keeper-removal, living-world, marker-detection, mechanical-reactions, mechanics-hooks-pools, mechanics-hooks-spellcast, migration-atomicity, migration-schema-contract, mixed-ancestry, moral-diversity, mvp-class-scope, mvp-species-scope, narrative-queue, newclass-blackguard, newclass-blood-hunter, newclass-magus, newclass-pugilist, newclass-spells-gating, newclass-spellshot, newclass-warlord, nickname-resolver, npc-aging, npc-banks, npc-disposition-trust, npc-prompt-handoff, npc-relationships, pc-conditions, perception-pre-roll, prelude-draft, prelude-markers, prelude-setup, primary-character-attribution, progression-prompt, rest-time, review-text, s2-damage-at-zero-hp, scenarios, session-xp-once, species-2024-rebuild, species-registry, species-registry-outside-fr, spell-cast, spell-catalog-2024-fixes, spell-damage, spell-materials-phb, spellbook-routes, spellbook-service, stabilize-recovery-alignment, story-starters, subclass-artificer, subclass-batch3, subclass-tier0, tooltip-rewrite, unhook-old-creators, warlock-invocations, xanathar-names.

## Cost / usage

No product AI calls were added; the game still runs on the local model. Build-session usage was not measurable from here.

## Not done

These are prompt text only; the engine does not count or apply them:

- Breath Weapon uses and damage, Healing Hands, Celestial Revelation, Draconic Flight, Stonecunning uses, Halfling Luck, Gnomish Cunning.
- Species damage resistances (this was already so).

Gaps:

- Mixed Ancestry: a Wood Elf lineage's 35 ft is not written to the stored speed; mixed lineage cantrips are not added to known cantrips (they show in Species Magic and the DM line); a mixed elf parent still does not offer the Drow feat list; whether a mixed Drow lineage gives Darkvision to someone without the Darkvision power is not decided by the code.
- Companions get neither species spells nor Dwarven Toughness.
- A finished character's edit mode does not rebuild base scores, so stored scores keep old species bonuses unless the base scores are placed again.
- `docs/pm/creator-lineage-text/` from the superseded job is still on this Mac, untracked. It was not committed.

## Decisions made (reversible)

| Decision | Cost to reverse |
|---|---|
| Lineages and legacies are variants (Drow, High Elf, Wood Elf; Forest and Rock Gnome; the three tieflings); the casting ability is a species-choice pick | High: stored subraces and picks depend on it |
| Free casts apply to every species or variant innate spell of level 1 or higher, dragonmarks included, not only the seven rebuilt species | Small: filter in `speciesMagicService.js` |
| Migration 127 carries the two picks named above and nothing else | Medium: the carried values would have to be cleared by a new migration |
| Ravenite and Draconblood replace Damage Resistance and still have a dragon type for the breath | Small |
| The dwarf artisan-tool pick path was deleted, since no species uses it | Small |
| Startup seeding refreshes ancestry feat `mechanics` | Small |

## Needs Zach's decision

1. **Non-PHB variants still carry species ability scores.** The seven base species give none now, but Pallid Elf, Sea Elf, Mark of Shadow, Mark of Warding, Mark of Scribing, Mark of Healing, Mark of Hospitality, Lotusden Halfling, Draconblood and Ravenite keep their full old totals (Mark of Warding is Con +2, Int +1, where the +2 was the old dwarf's). Their characters also get the theme's increases, so they come out ahead of the PHB species. Keep as written, or remove the variant scores?
2. **Ravenite and Draconblood gained traits.** Sitting on the new dragonborn base, both now have Darkvision 60 and Draconic Flight at level 5 (Draconblood did not list Darkvision before; neither had flight). Keep, or have the variants replace them?
3. **Saved elves and gnomes with no subrace** have no lineage and cannot choose one, because species and subrace are locked once a character is finished. Allow a one-time lineage pick, or leave them?
4. **Ancestry feats that no longer fit.** Wording was fixed; balance was not touched.
   - Dwarf *Deep Sight*: 120 ft Darkvision is now base, so only the magical-darkness part is new. *Underfoot* overlaps Stonecunning's tremorsense. *Stonecunning Adept* is named for the old Stonecunning.
   - Drow *Dark Sight*: its drawback used to worsen Sunlight Sensitivity, which is gone; it is now a wholly new sunlight penalty, so the feat costs more.
   - Dragonborn *Breath Practiced*: returns all uses on a short rest, far stronger than before. *Breath Intensified*: d10 to d12 is a small gain. *Draconic Eyes*: every dragonborn has Darkvision, so it is always +30 ft. *Partial Wings* and *Full Wings* overlap Draconic Flight. *Elder's Breath* adds a recharge roll on top of limited uses.
   - Tiefling *Hellish Wrath*: does nothing for Abyssal or Chthonic tieflings.
   - Aasimar *Healing Hands Expanded*: now close to the base heal. *Radiant Consumption Expanded*: its self-damage half is gone with the trait, leaving only the longer duration, and its name is the old trait's. *Necrotic Shroud Expanded*: its save DC sentence now repeats the base. Feats that name a Revelation form work only when that form is chosen.
   - Gnome *Wary Mind*: charm and fright saves are mostly Wisdom saves the gnome already has advantage on. *Tinkerer's Hands*: grants Mending, which a Rock Gnome already knows.
   - Halfling *The Scout's Eye*: its hiding clause overlaps Naturally Stealthy.

## Verification evidence

- Repository `https://github.com/ZGlassman0621/dnd-meta-game`, branch `phase-4-hybrid-combat`, built in `/Users/zach/Documents/DnD Meta Game` (the Mac; GitHub is the record).
- Build commit `bb70bb4b09ea961adfddc8d08a9538cc52874b71`, version 1.0.241. Migration: `127_species_2024.js`.
- Root `package-lock.json` and the untracked `dnd-meta-game/` folder were left out.

To check in the app (`npm run dev`, then http://localhost:5173):

1. Create New Character, pick Elf: the lineage is required; choose Drow, then pick a spellcasting ability and a Keen Senses skill.
2. Pick Dragonborn: there are no colour subraces, and a dragon type is asked for.
3. Pick Aasimar: there is no path to choose; Celestial Revelation lists three forms.
4. Pick Dwarf and finish at level 1: Hit Points include +1 for Dwarven Toughness.
5. Open a level 5 Drow's sheet, Features & Traits: Species Magic lists Dancing Lights, Faerie Fire and Darkness with free casts.
6. Open a High Elf, take a long rest, and replace Prestidigitation from Species Magic.

### Files changed (path, bytes, new or edited, SHA-256 at the build commit)

| Path | Bytes | | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | 39,785 | edited | `72f1e2357a34e3782b28dd6ca670ae83bc9faa05e133714c1048a1a01c7db1b9` |
| `client/package.json` | 427 | edited | `08ff43b87cbc2b130326b9f96e452b6567a08384dec584e250ee932cafd3a58d` |
| `client/src/components/CharacterSheet.jsx` | 277,544 | edited | `381e70f11eb8c3eda0459b6990d7cbf87a013ad5471328e12d82221bddff3aa7` |
| `client/src/components/SpeciesMagic.jsx` | 3,146 | new | `27de9efcdef4d18d0819844ea0b7ec9d121ca7c7dbd381e1d1ec493411952d03` |
| `client/src/components/creator-next/SpeciesChoicePickers.jsx` | 4,202 | edited | `78bcdd30f61f51d284b6fc47088f8df7077c37930c1dae95ea39c40f3e3b69e1` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 79,353 | edited | `d28b67f4e57d7991f70d72b018bd640931c8d143c908b6819e667eec8af83c2a` |
| `client/src/components/creator-next/Stage2ClassCalling.jsx` | 41,960 | edited | `0d024f2c7e26f707d4220e08affbbe8d9b6542c32c12c6325e1b5ab00ae16816` |
| `client/src/components/creator-next/speciesAdapter.js` | 13,761 | edited | `f389dbbe3d44d82d5088f8660449e5de1e70578e01e02cc95bad99ba2488ad23` |
| `client/src/components/creator-next/stage1Validation.js` | 5,853 | edited | `b35e119a090cabfdeffb7fee2271b4ca3fd8d8ff6c2ac543fc6cd7e17313ea76` |
| `client/src/data/races.json` | 18,445 | edited | `b43c289ebb7a36780821f02ccbc08d80f6775ee981cad077e9062eec47c1af84` |
| `client/src/data/speciesChoices.js` | 8,925 | edited | `d0720cb9e661ea2368a774905f3bb20edde3a7a1c68120bb302a88c699f18b39` |
| `client/src/data/traitDetails.js` | 10,490 | edited | `a6e4455c015c487c5dc9919e3a54a19b40fa7cadc20e48fc44e134b2f37f067e` |
| `docs/pm/species-2024-rebuild/BRIEF.md` | 4,671 | new | `774763d53d9751c32c826098319831c193aa38e8404c89cbba38a10c93fc926e` |
| `docs/pm/species-2024-rebuild/phb-species-pp186-197-transcription-2026-11-24.md` | 27,263 | new | `912d588a514bc2674ccb90d88755a6b0507505285d160034f50fc8a3b67d93c1` |
| `package.json` | 1,710 | edited | `5053d8fc3b8474d73fc9cedcb112c6d9719af51f7d90e6ed4c462ed8710c733d` |
| `server/data/ancestryFeats.js` | 103,017 | edited | `1f36927c92d92aa022d1e10f8f4e2002ed35f83938eca68f588c76ca6dc020e0` |
| `server/data/species/base2024.js` | 13,022 | new | `ed33d13b1eefa1d4bc2264028c774db3faa96f9fd0655aa582f6e8d200d4630a` |
| `server/data/species/eberronMarks.js` | 20,675 | edited | `efe6ed064e09af6e0547aaa7bcc1a1562bf6a9eda6ca115fa375d2fa5f13095e` |
| `server/data/species/phbSpecies.js` | 3,638 | edited | `291f9232f8ab4c4e97ff3f825fbcbe61828eb555e01ab06498ec51b491e205ee` |
| `server/data/species/phbSpecies2.js` | 9,608 | edited | `d2a14591db01840dd5209048c43eb4239b25f7ab7379f30aa3d11839fa1161b9` |
| `server/data/species/voloSpecies.js` | 1,827 | edited | `413600760a38cd3d79f28672edcb6ff7a346f3d615d043af7533b91da48f81af` |
| `server/data/species/wildemountSpecies2.js` | 10,024 | edited | `f5d785b52b50fea84203ba48bcedaa50f9e8b5903c900f02e0a126dbe22ebe82` |
| `server/migrations/127_species_2024.js` | 2,680 | new | `9aabed31c598e87014010cd86bc026667a312f9bb92b2c3624346fa5573a7ab2` |
| `server/routes/character.js` | 464,575 | edited | `6a4867231efde7b27421760dbdc77da414b18717df5ab0cde3b3dff8f289f150` |
| `server/routes/progression.js` | 6,470 | edited | `4506f7d8d8784b6147bb35031e1733ce45db5aa9a5bfa6b0d152737a61c715ba` |
| `server/services/cantripResolutionService.js` | 10,892 | edited | `fee1aa2b009c8534c01e7592db0ca65b71b5c699155dfc6842b4b54a4a3e838d` |
| `server/services/dmPromptBuilder.js` | 200,163 | edited | `47d729c746eba1eb78b20bc4d063ebe90c5ba0061f9e23f5c8b447689b91425a` |
| `server/services/movementService.js` | 27,920 | edited | `fa423539fe482535062aedd336b38fd93fcdafb4c9d37e217eaf17ad8588091b` |
| `server/services/progressionSeedService.js` | 11,223 | edited | `62ed585efb0d4aad56d425c4a57001ff4dc2c3d36e6bb86dcd27fa67df59e940` |
| `server/services/restTimeService.js` | 59,387 | edited | `23b3681cbe9f2a64da7c2914583bad5619a8341d9e4579dbe662db131214ec07` |
| `server/services/speciesChoicesService.js` | 4,347 | edited | `efcec136cad03c8c379c9af3b0b74848d612a0615264b3f9538c5c9af7beda8b` |
| `server/services/speciesMagicService.js` | 10,909 | new | `f73bc2ba0421c8b795a9095b0ac5bbfec19492bc7ae64615c7ca0ff8124d9c66` |
| `server/services/speciesService.js` | 15,333 | edited | `5f610b2bdfa683ca43555166b197da44d2219ab0c94242daa96c1a4476730d17` |
| `server/services/spellCastService.js` | 106,706 | edited | `245229ae79b5af3e18131ec80b45849119a68793fb55623697760d5f7610b88a` |
| `tests/creation-lock.test.js` | 12,985 | edited | `0f3bd3f3f7550f93f5328cb1e400aee69ca6fc7dec97e5af79dc59ff135cda69` |
| `tests/creator-gaps-batch.test.js` | 61,288 | edited | `3abfccf7ff197ed4f1291676cafa58f7ec9329cd3e4bb99590b50a7991b44a73` |
| `tests/creator-next-stage2.test.js` | 21,435 | edited | `fff2a7b5baf68c5e63e365cd500fde1e3ed46b0b303c3b56cad4e2529455dd2d` |
| `tests/creator-next-stage4.test.js` | 92,218 | edited | `9ad41178606d72edbafbd75b136425762f3f9f8fb5ddff96fa0eae40ad4ee0fb` |
| `tests/creator-next-stage5-validation.test.js` | 50,664 | edited | `aeae0fd8a36528b414a9809673ef33bb673c00fed7e845cdd20c111964ba1c8a` |
| `tests/creator-next-stage5.test.js` | 44,490 | edited | `ceddf59a1189ce526dd040456f101a94a112fb275b08f60c863b387b0a44b8ab` |
| `tests/creator-next-stage6-commit.test.js` | 90,746 | edited | `df82aee4967c7aae24f5cf45b12e2c025a8bd5957b4910f247db4e6ff65c4b6c` |
| `tests/creator-next-stage6.test.js` | 91,361 | edited | `51dd3409c56d33989e0a41a8835fffcf967c0ca1038a4aa31c856eb615139a8e` |
| `tests/creator-polish-round-2.test.js` | 25,858 | edited | `4055072659c74cccd7980893884a893ecda344f42ca23935aa1414d5fdf4ad2b` |
| `tests/creator-polish.test.js` | 12,039 | edited | `5359eb6a8ed65ff0b824a81e6b03c3842aaff625fac57fa62085e0afef5127f5` |
| `tests/creator-test-notes-11-warlock-pact.test.js` | 12,428 | edited | `6a0c572c7ade0edb3f8574867bde34437a6a44cb71a3fea21a19fb02d970eba4` |
| `tests/creator-test-notes-2-server.test.js` | 37,189 | edited | `c60acdfef33fc05e7980c3164b971269059b029b4d802f1ce2a9f7c187f0d293` |
| `tests/creator-test-notes-20-snake-case-skills.test.js` | 16,623 | edited | `efed8e551041fc7a384230e77f4197d95d74e8cc77d774ef7aa7eff8516b800c` |
| `tests/creator-test-notes-5-ancestry-feat-resume.test.js` | 15,881 | edited | `7d9412b82e7f38aec6ab6e2f9362bb06b7e1287a910d7c2b1cd05e0b36d880f1` |
| `tests/species-2024-rebuild.test.js` | 16,686 | new | `e4ee7080425be4ffd9f9bd1175a922fc41d84b3397d0427aff433a99897bfcd6` |
| `tests/species-registry-outside-fr.test.js` | 10,866 | edited | `14e76d38753ceecadad6496f043f8f9b1c86a806127513c427cee8a3f1efa4d5` |
| `tests/species-registry.test.js` | 10,548 | edited | `9a179f73ef8ec27f7ed04815b73eca70830a1d4441b9c1a62bd9d0fe83af16f6` |

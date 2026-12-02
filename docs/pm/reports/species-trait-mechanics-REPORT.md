# species-trait-mechanics — report (2026-12-02, v1.0.242)

## Understanding

The species rebuild gave characters the right traits on paper and told the DM about them, but the game itself did not count a use, halve any damage or ask for a reroll. This job makes the engine do that. When a trait has limited uses, the engine counts them and a long rest returns them. When a trait changes a number (damage, healing, a save, Armor Class, Hit Points, Speed), the engine changes it. The player still rolls their own dice; companions' dice are rolled by the engine. Companions get the same traits as player characters.

Differences and contradictions found:

- **Halfling Luck.** The brief says the engine requires the reroll. The 2024 book says the halfling *can* reroll. I built the brief: a reported 1 is held until a new number arrives.
- **Warforged Integrated Protection.** The server species registry says +1 Armor Class. `client/src/data/races.json` says base AC 11 + Dex. I built +1 (the registry, which the DM prompt already uses). The client text still needs a ruling.
- **Savage Attacks.** The registry text says "weapon"; the 2014 book says melee weapon. I applied it to melee only.
- **Working copy.** The handoff names the PC copy. Like the previous job, this was built on the Mac copy and pushed; pull on the PC before gating.

## Verdict

**BUILT + GREEN on the suites run.** The full gate was not run; Zach runs it. Nothing was played against the live model, so whether gemma writes `[SPECIES_TRAIT]`, `Type=` and `Against=` when it should is untested.

## Per-trait table

"Counted" means the engine tracks uses or the once-per-turn limit. "Tested" is what `tests/species-trait-mechanics.test.js` (or the named suite) actually exercises; "not tested" paths are built but have no test.

| Trait | Counted | Applied | Tested |
|---|---|---|---|
| Breath Weapon | PB uses per long rest; replaces one attack | Cone or line chosen each use; 1d10/2d10/3d10/4d10 at 1/5/11/17; DEX save DC 8 + CON + PB; type from the dragon pick; player rolls the damage, half on a save | Uses, dice steps, DC, player use in a fight through the damage report, long-rest return. Not tested: companion breath, the attack budget, range refusal |
| Healing Hands | Once per long rest | PB d4s onto the target's HP; Magic action in a fight | Player ask for 3d4, second use refused, companion rolls and heals. Not tested: the player's d4 total landing |
| Celestial Revelation (L3+) | Once per long rest; extra damage once per own turn | Form chosen each use; +PB damage on a hit (type by form); Wings tells the DM Fly = Speed; Inner Radiance end-of-turn radiant within 10 ft; Necrotic Shroud CHA save or Frightened; ends with the fight | Level gate, activation, extra damage once, ends with fight. Not tested: radiance end-of-turn damage, shroud saves, the extra damage through a real attack |
| Draconic Flight (L5+) | Once per long rest | 10-minute state, Fly = Speed told to the DM; retract ends it; Incapacitated ends it | Gate, use, DM status, retract, second use refused. Not tested: Incapacitated ending it |
| Stonecunning | PB uses per long rest | 10-minute Tremorsense 60 ft through stone, told to the DM each turn | Use counted, DM status |
| Halfling Luck | Each reroll recorded (`luckRerolls`, roll log) | Player's reported 1 held until the reroll is sent (check, Perception bank, initiative, attack, concentration, death save, cold saves, crafting); companion engine d20s reroll themselves | Check through the real turn route, attack die held in a fight, crafting. Not tested: bank, initiative, concentration, death save, cold saves, companion d20s |
| Gnomish Cunning | — | Advantage on INT, WIS, CHA saves | Player (yes on WIS, no on STR) and companion (two dice, higher taken) |
| Brave / Fey Ancestry / Dwarven and Constructed Resilience (saves) | — | Advantage when the save is against Frightened / Charmed / Poisoned (`Against=`) | Rule check for Brave, Fey Ancestry, Dwarven Resilience. Not tested: Constructed Resilience save, the marker `Against=` end to end |
| Species resistances (dragonborn ancestry, tiefling legacy, dwarf and warforged poison, aasimar necrotic + radiant) | — | Halve typed damage: spells, traps, hazards, declared damage with `Type=`, enemy attacks, breath | Resistance lists, halving in damage resolution, one enemy poison attack on a dwarf. Not tested: hazard, trap and `Type=` declared damage paths |
| Relentless Endurance (half-orc) | Once per long rest | Drop to 0 HP becomes 1 HP, player and companion | Player: fires once only. Not tested: companion |
| Savage Attacks (half-orc) | — | One extra weapon die on a melee critical | Not tested |
| Forceful Presence (Draconblood) | Once per short or long rest | Advantage on the next Intimidation or Persuasion | Not tested |
| Incisive Sense (Pallid Elf) | — | Advantage on Investigation and Insight | Not tested |
| Integrated Protection (warforged) | — | +1 AC: combat math, creator-derived AC, new party companions, sheet equipment AC | Combat math. Not tested: creator derive, sheet |
| Dwarven Toughness (companions) | — | +1 HP per level at recruit, conversion, party creation, level-up | Party creation and level-up. Not tested: recruit, conversion |
| Species spells (companions) | Free casts counted, returned by rests | Companions derive and cast them like player characters | Derivation. Not tested: a companion free cast |
| Mixed Wood Elf lineage Speed | — | 35 ft written to the stored sheet | `creator-next-stage6-commit` through the real commit route |
| Mixed lineage cantrips | — | Added to known cantrips at commit | Same suite |
| Mixed Drow lineage Darkvision | — | 120 ft only with the Darkvision power (PM decision, vetoable); DM line | Both cases, rule check |

## Files changed

Code commit `738260507f031a8a89559fcf9b5def4a33c1d8fb`. New migration: **128** (`companions.species_choices_json`, `companions.species_uses_json`; additive).

| Path | Bytes | Kind | SHA-256 |
|---|---|---|---|
| CLAUDE.md | 40595 | edited | 7be02e6a7c5c4776d788bf1f4cafca7e1487d507f829cb6497c7126163e12c8a |
| client/package.json | 427 | edited | c067033748e16a461acc0fdc5b7bbc8b314f94b84be3a25a80fc0191ba0facef |
| client/src/components/CharacterSheet.jsx | 277776 | edited | 790cc598a65fed6227832fcca14346932adde04aab7113a8c3f8549f3606b8f8 |
| client/src/components/PlayerJournalPage.jsx | 70740 | edited | 437eaafaee99233695491f0753adf0d90444aa466a2e3a3b78fdd3e8a3d7f518 |
| docs/pm/species-trait-mechanics/BRIEF.md | 4015 | new | a374f022446122c08be241af25d89350f0424a4e2b9c609f9ab780154974b6f7 |
| package.json | 1710 | edited | 1d72b089f74a8a27ceaa64984116db31872ea5f25f3c8df3fd20cb7008e3e492 |
| server/migrations/128_companion_species.js | 957 | new | 779769ea31961a621b06208161d4e26fbbc1a5bc2fb4eae8430df344834a99f5 |
| server/routes/character.js | 466223 | edited | 30c71a27bd582de9a878312445def1fcb51a536f42662ff723057a78fa2e528d |
| server/routes/companion.js | 75878 | edited | 2547b5f2a6818ae18ce9a553370a227cdac9e5ad1ed2e0abbf5de826f0c6418b |
| server/routes/dmSession.js | 267589 | edited | 1235180f91fc4445a1c9041d1327924742552a61d06fabf0f099c2ef4995a4c5 |
| server/services/characterHpService.js | 24451 | edited | a130bfb78d93a855561c24a168beeda91f95d2c08b236025d1cc39c0d5c406a8 |
| server/services/combatLoopService.js | 28295 | edited | 31ce27b6ac8a37a95b9d2d1e55c818d3a2548e61f5ff6ce87d3fbb0d3543920d |
| server/services/combatMarkerService.js | 105941 | edited | 718a459fb154f7ab5a737d1ad836b3bd01e5151467259f4da491f438df4776f6 |
| server/services/combatStatsService.js | 21557 | edited | dd77a525f893cf4da27ca1b8e327f6c37bb862abc52adca86745cc1006b53d8c |
| server/services/craftingService.js | 41764 | edited | 686e9a8f8e03f0ccec750be1a8c82739442342b33bc8dc0388409d76cefa406a |
| server/services/defeatOutcomeService.js | 49150 | edited | 959bd46f29d8e614fd50b482995e850608b09addf01735052eedc6daa650c6f2 |
| server/services/dmPromptBuilder.js | 201035 | edited | 167691b06248ab1a23a94f906ac268e6c99a42843d5c3de0a6ebadfb79318a1c |
| server/services/enemyCombatService.js | 26021 | edited | 6bad4a23f454779d4ee35a505251695491c1395e73d74be3722465b82baa5d3f |
| server/services/enemySpellService.js | 87132 | edited | 9530714abeee04c991b79112a25840753efc10caae34f7c06a955d321eb924c2 |
| server/services/lairDurabilityService.js | 38955 | edited | 600d7271633376e78bec204c4207f26c2ad61407e6645bc8435fb7a7d5ce18f7 |
| server/services/markerSchemas.js | 67230 | edited | 2f34b1334f0120ff0fac05bb2469b553fb047e514133533144f80e5d475ba0ee |
| server/services/movementService.js | 28227 | edited | c1f9fae5efb1b5d6e0dd783eebec1bde5d4bfa306d49dc52d54f82c4a77d9bbe |
| server/services/partyAttackService.js | 133567 | edited | bb8b9c72e87645b0838dadec5bf5bde34f35d68d159bb01844729221a4def3de |
| server/services/resistanceService.js | 37345 | edited | 2d1f153c21091b915439183f0c1c60ec625bd1175b73bc4b96c668780ca73bda |
| server/services/restTimeService.js | 59957 | edited | d27e476e49de98f4ea5096e3526e833ec332e10e5e3f70d3a58f0e87c9d1076a |
| server/services/rollRequestService.js | 70177 | edited | 1a8ab54be6263f5284c5259b0d6d583702b31436b531d3e45c8507712957d1e5 |
| server/services/speciesMagicService.js | 11550 | edited | 3fa890404215bed89472a845325c9d51946769b53eee744a80aa66e806ed62d7 |
| server/services/speciesTraitService.js | 54656 | new | 9babfa1d4f7af7c21c78efb9e6d095bd1cebc7d8f9b3ef22595e6aa61df9c147 |
| server/services/spellCastService.js | 109066 | edited | b2872eba56d7598ea601d8098d7a408b2830239d15c758f0033efff6f18a349a |
| tests/creator-next-stage6-commit.test.js | 91499 | edited | c6da9db5466b8bd2a9859bde14991deb1507543dea55cf8ec11a052bf59cc9c2 |
| tests/marker-strip.test.js | 11026 | edited | e0efbf7bd03abf73471ffda834abe67dbce1a13f706f0f6acbee7e02b3d28d33 |
| tests/species-registry.test.js | 10628 | edited | 279c8186e7c6580e44cf12d81bd5dc2b178a0691f8175918df2bf1394d58eef3 |
| tests/species-trait-mechanics.test.js | 19704 | new | e6dda04f7e5e1493c6717939ff23744580123e9996459537b63e28f188ea497f |

## What was built, in play

- Using a limited trait: the player says it ("I breathe fire on the ogre"), the DM writes `[SPECIES_TRAIT]`, and the engine checks level, uses and the action it costs, rolls the saves, asks the player for their dice and states what happened as a "⚙" line with uses left.
- Each turn the DM is told what uses the party has left and which states are running.
- Companions use the same traits (`User="name"`), and their rests return them.
- Fixed on the way: companion movement and companion rests read a column that does not exist (`companion_subrace`), so a companion's lineage speed was ignored; companions created with a subrace in their race text are now read correctly; a companion's roll could drop an advantage when a condition was also present; mixed-ancestry characters now move at their stored speed.

## Test results

`npm test <substring>`, run on the Mac. Filters overlap, so counts are per filter, not a total.

| Filter | Files green | Assertions |
|---|---|---|
| species-trait (new) | 1/1 | 63 |
| species (all five species suites, final rerun) | 5/5 | 307 |
| creator-next | 9/9 | 1711 (stage6-commit now 375) |
| mixed | 2/2 | 121 |
| companion | 6/6 | 78 |
| combat | 10/10 | 217 |
| enemy | 2/2 | 65 |
| hybrid-combat | 1/1 | 58 |
| turn- | 5/5 | 226 |
| item- | 14/14 | 790 |
| item-4 (rerun after last movement edit) | 1/1 | 55 |
| spell | 12/12 | 1989 |
| marker | 12/12 after the fix below | |
| feat | 10/10 | 805 |
| class- | 28/28 | 732 |
| subclass | 16/16 | 125 |
| mechanics | 10/10 | 255 |
| crafting | 2/2 | 153 |
| rest | 4/4 | 100 |
| action | 7/7 | 368 |
| reaction | 3/3 | 129 |
| character | 3/3 | 115 |
| character-hp | 1/1 | 36 |
| level | 3/3 | 64 |
| session | 6/6 | 101 |
| prompt | 7/7 | 152 |
| migration | 4/4 | 62 |
| integration | 1/1 | 498 |
| creation | 2/2 | 145 |
| defeat | 1/1 | 183 |
| damage | 3/3 | 109 |
| heal | 1/1 | 66 |
| concentration, death, bestiary | 1/1, 1/1, 2/2 | 8, 5, 5 |
| roll-request, perception, player-rolls, h1-, capstone, downtime, lair, condition | green | runner reports no count |

Two failures came up and were fixed by updating the tests: `marker-strip` expected 134 marker schemas (now 135 with `SPECIES_TRAIT`); `species-registry` had a source guard requiring the nonexistent `companion_subrace` column.

178 of the 291 test files mention a module this job touched, so the filters above are a broad sample, not all of them.

Client build (`npx vite build`): passes. Lint: the changed server files were compared with the previous commit; the one new finding was fixed. The repository already had lint errors before this job.

## Cost

Not measurable from inside the session.

## Not done / still open

- **Heroic Inspiration is held by everybody.** A character with no record counts as holding it, and every long rest refills it for every character. So Human Resourceful gives a human nothing others lack. Pre-existing, not changed (see the question below).
- Dragonmark intuition d4s, Ravenite Vengeful Assault, and the shorter long rest from Trance / Sentry's Rest are still prompt text.
- Warforged Specialized Design: I found no picker for it in `speciesChoices.js`. Half-elf and half-orc skill grants at creation were not checked.
- Flying is told to the DM; the movement system does not model height.
- Existing companions are not given back-dated Dwarven Toughness HP, existing warforged keep their stored AC, and companions from campaign import keep their imported HP.
- A breath used outside a fight spends a use but tracks no HP.
- A companion's breath refuses to include the player.
- An enemy the DM invented needs `Type=` for a non-weapon damage type; only the first damage entry of an attack is typed.
- Inner Radiance in a fight without positions needs its targets named.
- Left uncommitted in the Mac copy, none of it from this job's work: a modified `package-lock.json`, and untracked `dnd-meta-game/` and `docs/pm/creator-lineage-text/`.

## Decisions made

| Decision | Reversal cost |
|---|---|
| Halfling Luck is compulsory, as the brief says | Small: add a "keep the 1" answer to the held roll |
| A held Luck turn writes nothing to history | Small |
| Savage Attacks on melee only | One condition |
| Resistances now also halve enemy attacks, not only spells and traps | Small, but fights get easier for resistant characters |
| Integrated Protection is +1 AC | One function, plus the sheet line |
| Revelation ends when the fight ends; timed states end when time advances or on a rest | Small |
| Relentless Endurance, Savage Attacks, Forceful Presence, Incisive Sense, Integrated Protection fixed as same-family gaps | Each removable alone |

## Needs Zach's decision

1. Right now every character, human or not, has Heroic Inspiration available (a reroll of one d20) after every long rest. The book gives that on a long rest only to humans; others earn it in play. Should it be changed so that only humans get it from resting? That takes it away from your non-human characters.
2. Warforged Armor Class: the game now adds +1 to AC. The creator's species text says "base AC 11 + Dex" instead. Which should a warforged have?
3. A mixed-ancestry character with the Drow lineage sees 120 ft in the dark only if they also bought the Darkvision power; without it they have none. That was the PM's call. Do you want it kept?

## Verification

- Code commit `738260507f031a8a89559fcf9b5def4a33c1d8fb`, branch `phase-4-hybrid-combat`, repo path `docs/pm/reports/species-trait-mechanics-REPORT.md` for this report. SHA-256 per file is in the table above.
- New suite: `tests/species-trait-mechanics.test.js`, 63/63.

Steps at `http://localhost:5173` (pull, then `npm run dev`; migration 128 runs at server start). These need the local model and have not been walked through:

1. With a level 5 dragonborn in a campaign, get into a fight and type `I use my breath weapon on <enemy name>, as a cone`. Expect a "⚙ Breath Weapon" line with the enemy's save and "2/3 left", then a request for 2d10. Type the total; the enemy's HP in the tracker drops by it (half if it saved).
2. With a halfling, when asked to roll a check, type `1`. Expect "🎲 Luck: you rolled a 1". Type `15`. Expect "⚙ Luck: you rerolled the 1" and the check resolved with 15.
3. With a level 3 or higher aasimar, type `I use Healing Hands on myself`. Expect a request for your PB in d4s; type the total and HP rises.
4. In the creator, finish a Mixed Ancestry character with the Elven Lineage set to Wood Elf. The sheet shows Speed 35 (25 if the armor's Strength requirement is unmet) and Druidcraft among cantrips.

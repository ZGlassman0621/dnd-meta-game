# ancestry-feat-refit — report

## Understanding

The species rebuild changed what the base species do, and a number of ancestry feats no longer fit. In play terms this job is:

- **No dead picks.** A character is never offered a feat that does nothing for them. Hellish Wrath goes to Infernal tieflings only, Tinkerer's Hands to Forest Gnomes only, and Wary Mind is offered to nobody until it is reworked.
- **One deliberate nerf.** Breath Practiced gives back one Breath Weapon use on a short rest, not all of them.
- **Two feats re-pointed** at the new traits (Stonecunning Adept, Radiant Consumption Expanded), one drawback removed (Dark Sight), and overlapping feats now say in their description what they add.
- **Variant species stop giving ability scores**; the theme carries the +2/+1.
- **A saved character with no lineage picks one, once.**
- **Resting gives Heroic Inspiration to humans only**, a Halfling may keep a rolled 1, and the Warforged text says +1 Armor Class.
- Ravenite and Draconblood keeping Darkvision 60 and Draconic Flight, and mixed Drow darkvision (120 ft with the Darkvision power, none without it), are **recorded as decided**. No code changed for either.

Contradictions and gaps found against the brief:

- The brief names "the five dragonmarks named in the report". The earlier report did name five (Healing, Hospitality, Warding, Scribing, Shadow), but it missed that the five **human** dragonmarks also still give ability scores on the 2024 Human. Those are unchanged; see question 1.
- The brief expects feats to change how traits work. The engine only counts trait uses and durations for three of them (below); the rest are text the DM reads. See question 3.
- The handoff says the Mac copy is not a working copy. This job, like the last ones, was built on the Mac copy on `phase-4-hybrid-combat` and pushed to origin.

## Verdict

**BUILT + GREEN** on the suites this job touches. The full gate has not been run; that is Zach's.

## Per-feat before and after

| Feat (list, tier) | Before | After | Who is offered it | Engine |
|---|---|---|---|---|
| Hellish Wrath (tiefling 7) | Offered to every tiefling | Text unchanged. Flagged for a rework serving all three legacies | Infernal only (variant, or mixed Fiendish Legacy = Infernal) | Not engine-applied |
| Tinkerer's Hands (gnome 1) | Offered to every gnome | Text unchanged | Forest Gnomes only (variant, or mixed Gnomish Lineage = Forest) | Not engine-applied |
| Wary Mind (gnome 7) | Offered | Parked; data row kept. Flagged for rework | Nobody new. The gnome list has two tier-7 choices | — |
| Breath Practiced (dragonborn 3) | Regain **all** uses on a short rest; spare chosen creatures | Regain **one** use on a short rest; spare chosen creatures | Needs Breath Weapon | Short-rest return is engine-applied (it was not applied before) |
| Stonecunning Adept → **Tremor Adept** (dwarf 7) | Touch stone to read traps and doors; Investigation advantage on worked stone | One extra Stonecunning use. The old touch analysis and Investigation advantage are gone | Needs Stonecunning | Engine-counted |
| Radiant Consumption Expanded → **Inner Radiance Expanded** (aasimar scourge 3) | Inner Radiance lasts 2 minutes | Same benefit, new name, says it needs that form | Needs Celestial Revelation | 2-minute duration is engine-applied |
| Dark Sight (drow 7) | 240 ft, 60 ft magical darkness; disadvantage on attacks and all checks in sunlight | 240 ft, 60 ft magical darkness; **no penalty**. Flagged as strong for its tier | Drow | Text |
| Deep Sight (dwarf 13) | 120 ft, 30 ft magical darkness | Adds: dwarves already see 120 ft, so the gain is magical darkness | Dwarves | Text |
| Underfoot (dwarf 3) | 10 ft tremorsense near natural stone | Adds the comparison with Stonecunning: always on, no cost, but 10 ft not 60 and only near natural stone | Dwarves | Text |
| Draconic Eyes (dragonborn 3) | Darkvision 60, or +30 | Adds: a dragonborn goes from 60 to 90 ft | Dragonborn | Text |
| Partial Wings (dragonborn 13) | Glide | Adds: Draconic Flight is true flight for 10 minutes once per long rest; these only glide, with no use or time limit | Dragonborn | Text |
| Full Wings (dragonborn 18) | Fly, not in heavy armor | Adds: no use and no time limit, unlike Draconic Flight | Dragonborn | Text |
| Breath Intensified (dragonborn 13) | d10 → d12; breath as a reaction | Adds: about 1 more damage per die, and the reaction | Needs Breath Weapon | Text |
| Elder's Breath (dragonborn 18) | Recharge 5–6; Elder breath once per long rest | Adds: recharge lets you breathe after your long-rest uses are spent | Needs Breath Weapon | Text |
| Healing Hands Expanded (aasimar protector 1) | 1d6 + level "instead of its usual d4s"; condition removal | States the margin over Proficiency Bonus d4s: slightly less at level 1, more from level 2; condition removal is new | Needs Healing Hands | Text |
| The Scout's Eye (halfling 13) | Perception advantage; hide when lightly obscured | Adds the comparison with Naturally Stealthy | Halflings | Text |
| Necrotic Shroud Expanded (aasimar fallen 3) | 2 minutes, twice per long rest, repeats the save DC | DC sentence removed; says it needs that form | Needs Celestial Revelation | Text |
| Wings of Mercy (protector 7), Guardian Ascendant (protector 13) | No form condition stated | "Works only while Heavenly Wings is the Celestial Revelation form you have taken" | Need Celestial Revelation | Text |
| Retributive Strike, Consecrating Step (scourge 3), Scourging Might (scourge 7), Scourge's Reach (scourge 13) | Name Inner Radiance | Same sentence for Inner Radiance | Need Celestial Revelation | Text |
| Pillar of Light (scourge 18) | Doubles Inner Radiance damage | Says only that doubling needs the Inner Radiance form; the rest works regardless | Aasimar | Text |
| Mourner's Gift (fallen 1), Miracle Hands (protector 13) | — | Text unchanged | Need Healing Hands | Text |
| Breath Fury (dragonborn 7) | — | Text unchanged | Needs Breath Weapon | Text |

Wings of Watching, Wings of Eternal Grace, Umbral Wings and Immolating Wrath work whichever form was chosen, so they carry no form sentence.

## What was built in play

- **Offers.** The creator's picker, the creation check at Review, level-up, companion auto-picks and Prelude hints all apply the same rules. If a creator pick stops being valid (the lineage or a Mixed Ancestry power changes), the pick clears. A character who already holds a feat keeps it. Existing databases get the new names and text at server start; each character's pick is preserved.
- **Variant ability scores** are gone from Pallid Elf, Sea Elf, Lotusden Halfling, Draconblood, Ravenite and the Healing, Hospitality, Warding, Scribing and Shadow marks. Characters already saved keep the scores written on their sheet.
- **One-time lineage pick.** A finished elf or gnome with no lineage, or a mixed character holding a lineage power with no pick, sees the choice under Species Magic on the sheet. It asks for the spellcasting ability, confirms, applies cantrips and Wood Elf Speed 35, and then locks.
- **Heroic Inspiration.** A long rest returns it to humans (including the human dragonmarks) and mixed characters with Resourceful. Anyone else holds it only after an award, keeps an unspent one through rests, and gets none back after spending it.
- **Halfling Luck.** A rolled 1 is still held; the player sends a reroll or types `keep`. Crafting offers the same answer. Companions, whose dice the engine rolls, still reroll automatically.
- **Warforged** creator text now says +1 bonus to Armor Class.

## Files changed

Code commit `d4010610abbef0b77233ff4cca867ec862aaf891` on `phase-4-hybrid-combat`. No migrations. Version 1.0.242 → 1.0.243.

| Path | Bytes | New/edited | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | 41,547 | edited | `319c5520239cee8a1ef8192c8406f81ab9a6fbd2b22951475db847459c849ffd` |
| `client/package.json` | 427 | edited | `94ba3e06cd68b2549890c7805ab0c613aa0cca8da7e3d9a0877cc463055deb9a` |
| `client/src/components/PlayerJournalPage.jsx` | 70,937 | edited | `aef212cf1e803b58b6af1a355fc34b40dc336fc38e3bd7a9dd47451b2dbe76ca` |
| `client/src/components/SpeciesMagic.jsx` | 5,250 | edited | `fda147b9bcb0040ede19cb1cc8545d68c8c27e71d0a125377a5dd824f52e2861` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 80,703 | edited | `6833e48b41f3efc24d0f12133142fadb458387c3d42c6ed0df59b7a4009db66c` |
| `client/src/components/creator-next/mixedAncestry.js` | 24,004 | edited | `90128fafc43177d0846ed9c31edd4b19d6b0179d7844688901d6da86fa5e0e7f` |
| `client/src/data/races.json` | 18,426 | edited | `b1db55122506a1ecde822d1842f69a2273710af96af16b875adb4c903fc15226` |
| `docs/pm/ancestry-feat-refit/BRIEF.md` | 4,548 | new | `394a577fb10cfc458e9f43f92f41e19c0aa44b2ee9029593ddc01b1b147aaaba` |
| `package.json` | 1,710 | edited | `163e2b70294766110e4116136161f03d558ac9f11b3af40601e48e57c774af2e` |
| `server/data/ancestryFeats.js` | 104,909 | edited | `566535e0dd33000192eebb72184d9cf280a9b013b38a1563513d0ff931e778dd` |
| `server/data/species/eberronMarks.js` | 20,585 | edited | `220467a008470a430cf66af77480b3c0e99365e98e256351bb3c9fe11bdfb4b5` |
| `server/data/species/wildemountSpecies2.js` | 9,934 | edited | `46d7ab3e73e4cf293f5dbc20e0435a33f8d928fa91db35bbfe39c31172987412` |
| `server/routes/character.js` | 467,395 | edited | `96ea573b745f1790af4b7e565cc5481edd197c007fdc4e04d9059320b1322206` |
| `server/routes/crafting.js` | 8,369 | edited | `da4322327d536129c0fd4114e4c67925647411ade88c1bf2f918d04c522a6b53` |
| `server/routes/dmSession.js` | 267,937 | edited | `292a9b819c7909ad0ec718dc5aa93738e281a6b133b1f77d33e1571e8d399706` |
| `server/routes/progression.js` | 7,022 | edited | `6ae2bc0184f40f869549018e4d9c02c25c40cd20d800bc4099c3908de65553b3` |
| `server/services/ancestryFeatRulesService.js` | 3,173 | new | `e6ed0e7940c9a29e7ef74c12f5d52ae05dc47212bf1dfe7904abf8f8f76e678d` |
| `server/services/classFeatureService.js` | 39,890 | edited | `eea20e245e0a2737e630a0cb212d8a1170d2c262ee3b48f4eef26f3905edeb9d` |
| `server/services/craftingService.js` | 42,016 | edited | `c5799aec6708b778450db78371a9ef0c92e69e77ec37dcf2fa4abd81bd8c80af` |
| `server/services/preludeEmergenceService.js` | 22,965 | edited | `77faf77d585e363097b047c67a6d831950301426c6ab8229832476fc3c1d0aca` |
| `server/services/progressionCompanionService.js` | 13,373 | edited | `e369d304b3f7988d534f4b6cc46dfab5519d09a71db3b3dfad9d27670381d594` |
| `server/services/progressionSeedService.js` | 11,473 | edited | `9178cf26f750d6b38f8fa86bccecf3f28000054b2948bfb7869b25a3494c2a13` |
| `server/services/restTimeService.js` | 60,158 | edited | `d4591706370a71471511b52492cca9ccd8f0147cd69bde5daefcb6f13fcf3643` |
| `server/services/rollRequestService.js` | 70,637 | edited | `cbb0014597c481698694a027f9866a9a0e892631f222eeadadc6ea7e611895a6` |
| `server/services/speciesMagicService.js` | 15,591 | edited | `264048f50acc2e53e0f6b75ebea85887aefb777ddec7a4f822815b317140ce16` |
| `server/services/speciesTraitService.js` | 55,762 | edited | `b950fa21e275c6a8ac5bc12e4cfb97ebe778025163d76582835bfad956187cd7` |
| `tests/ancestry-feat-refit.test.js` | 19,925 | new | `d0c60a8282377400d754e6ee9c5a64c8e79fd0d71f247cf3a920a1eec37a5cd0` |
| `tests/class-audit-severe-seven.test.js` | 31,048 | edited | `7dbbcb9d5d3d0d5c8d0c4ce7b9f5b0c26c61c8c09f69d87d502166c7c64d0371` |
| `tests/creator-next-stage4.test.js` | 92,232 | edited | `24cc6c449a888b30f051e8fd5d314519ddb90042a373d63f61dae73671befcb3` |
| `tests/mechanics-hooks-saves.test.js` | 27,276 | edited | `3d88ffd56d0aaa9db6cd71bf70b70ae66c54576f1c9862a22d922414b8be9d72` |
| `tests/mvp-species-scope.test.js` | 16,866 | edited | `5e325d3c8b436a13229924a5971cb04e5fe199f9bdba4ef35eeed80c75c3634c` |
| `tests/species-2024-rebuild.test.js` | 16,690 | edited | `94c30cafda16a10b2f63c03919ddfe86afee4af5d6a4db7228ac3e4163516cbe` |
| `tests/species-registry-outside-fr.test.js` | 10,548 | edited | `826e264320d9536cee45f896df6f20df1dfa9ac53d8e712f879480b1f633b768` |
| `tests/species-registry.test.js` | 10,623 | edited | `a89c984da31e5a7b9c5ed474223c734619efc76ea093b0cbfe3f7605257ecee8` |

## Test results

New suite `tests/ancestry-feat-refit.test.js`: 84 passed, 0 failed. It covers the renames and reseed, the text changes, eligibility at the picker route, companion auto-pick and level-up, the three engine effects, variant scores, the Warforged text, Heroic Inspiration, `keep` in a turn and in crafting, and the lineage pick including the lock afterwards.

Each filter below was run with `npm test <filter>` after the last code change; filters overlap, so do not add them up. "n/c" means the runner reports the files green but does not count that file's assertions.

| Filter | Files green | Assertions passed / failed |
|---|---|---|
| ancestry | 4/4 | 232 / 0 |
| species | 5/5 | 302 / 0 |
| mvp-species | 1/1 | n/c |
| mixed | 2/2 | 121 / 0 |
| creator-next | 9/9 | 1711 / 0 |
| creator-test | 8/8 | 339 / 0 |
| level | 3/3 | 64 / 0 |
| companion | 6/6 | 78 / 0 |
| progression | 1/1 | 43 / 0 |
| mechanics-hooks | 9/9 | 199 / 0 |
| class-audit | 1/1 | n/c |
| class-feature | 1/1 | 404 / 0 |
| rest | 4/4 | 100 / 0 |
| craft | 2/2 | 153 / 0 |
| human | 2/2 | n/c |
| cold | 1/1 | 82 / 0 |
| feat | 11/11 | 889 / 0 |
| prelude | 10/10 | 117 / 0 |
| player-roll | 1/1 | n/c |
| turn-e2e | 2/2 | 51 / 0 |
| hybrid | 1/1 | 58 / 0 |
| marker | 12/12 | 433 / 0 |
| death | 1/1 | 5 / 0 |
| combat | 10/10 | 217 / 0 |
| spell | 12/12 | 1989 / 0 |
| session | 6/6 | 101 / 0 |
| dm- | 1/1 | n/c |
| character | 3/3 | 115 / 0 |
| campaign-play | 1/1 | 160 / 0 |

Existing tests changed because the rules changed: variant ability-score assertions (`species-registry`, `species-registry-outside-fr`, `creator-next-stage4`), the gnome list size without Wary Mind (`mvp-species-scope`), the renamed feat (`species-2024-rebuild`), and two Heroic Inspiration fixtures that never named a species and are now human (`mechanics-hooks-saves`, `class-audit-severe-seven`).

`cd client && npx vite build` passed. ESLint over `server/` shows no new finding against the previous commit (402 findings now, 404 before). The creator's first stage and the sheet's Species Magic section were server-rendered without error; **nothing was clicked through in a live browser**.

## Cost / usage

Not measurable from here. The game itself made no cloud model call.

## Not done / still open

- **Hellish Wrath** needs a rework that serves all three legacies. Not redesigned.
- **Wary Mind** needs a rework. Parked, row kept.
- **Dark Sight** is likely too strong without the penalty (question 2). No replacement cost invented.
- **Feats that change a trait the engine counts but are not applied by it:** Healing Hands Expanded, Mourner's Gift, Miracle Hands, Guardian Ascendant (10 minutes, two uses, level damage), Necrotic Shroud Expanded (2 minutes, two uses), Wings of Mercy (60 ft), Breath Intensified (d12), Breath Fury, Dragon Aspect, Elder's Breath (recharge), Hellish Wrath. Where the engine and the feat disagree, the engine's base trait wins; for example, a second Revelation use is refused.
- **Companions** with no lineage are not offered the one-time pick.

## Decisions made (reversible)

| Decision | Why | Cost to reverse |
|---|---|---|
| Feats that need a trait are withheld from Mixed Ancestry characters without it (the Breath, Healing Hands, Celestial Revelation and Stonecunning feats) | "A feat is never offered to a character for whom it does nothing" | Small: one table in `ancestryFeatRulesService.js` |
| Tinkerer's Hands is withheld from Mark of Scribing gnomes and from mixed gnomes without a Forest pick | The disposition says Forest Gnomes only | Small |
| Tremor Adept gives one extra use, not a longer duration | The smaller change: one 10-minute use against doubling every use. It replaces the old touch-analysis benefit, including for anyone who already holds the feat | Small |
| The one-time pick also covers tieflings with no legacy and mixed Fiendish Legacy | Same gap as the elves and gnomes | Small: remove one species from the list |
| A non-human with nothing recorded about Inspiration now holds none | Starting with it was the same automatic grant. One already recorded as held stays held | Small |
| Saved characters keep ability scores from removed variant bonuses | Stored sheets are not rewritten | Medium: would need a migration that adjusts scores |
| Anyone already holding a restricted or parked feat keeps it | No silent nerfs | Small |

## Needs Zach's decision

1. The five **human** dragonmarks (Finding, Handling, Making, Passage, Sentinel) still give ability scores, and their characters also get the theme's increases. They are on the 2024 Human, which gives none. Should their scores come out too? (The half-elf and half-orc marks sit on species that still have their own scores, so they are a separate case.)
2. **Dark Sight** at tier 7 now gives 240 ft Darkvision and 60 ft sight in magical darkness with no cost. That is more than Elvensight and Deep Sight give at tier 13 (120 ft and 30 ft). Keep it as it is, move it to a higher tier, or have it redesigned?
3. Eleven feats (listed under Not done) change a species trait only in text the DM reads, while the engine still counts the base trait. Should a job make the engine apply them?
4. **Elder's Breath** is described as a recharge on top of your Breath Weapon uses: it lets you breathe again after they are spent. Is that the intent, or should recharge replace the use count?
5. **Healing Hands Expanded** heals slightly less than the base trait at level 1 (average 4.5 against 5) and more from level 2. The description now says so. Leave it, or should it never heal less than the base?

## Verification evidence

- Commit `d4010610abbef0b77233ff4cca867ec862aaf891`, branch `phase-4-hybrid-combat`, repo path `/Users/zach/Documents/DnD Meta Game` (Mac copy). Hashes above are of the committed contents. The pre-existing uncommitted `package-lock.json` change and untracked `dnd-meta-game/` and `docs/pm/creator-lineage-text/` were left out.
- Tests: `tests/ancestry-feat-refit.test.js` (84) plus the table above.

Steps on `http://localhost:5173` after `git pull origin phase-4-hybrid-combat` and `npm run dev`:

1. **New character → Gnome → Rock Gnome.** The tier-1 ancestry feats do not include Tinkerer's Hands. Switch to Forest Gnome: it appears.
2. Pick Tinkerer's Hands as a Forest Gnome, then switch to Rock Gnome: the pick clears.
3. **New character → Warforged.** The trait list says +1 bonus to Armor Class.
4. **Open a finished elf or gnome saved without a lineage → character sheet → Species Magic.** Choose a lineage and an ability, confirm. The choice disappears and the species spells appear.
5. **Play a Halfling** and report `1` for a check. The reply offers a reroll or `keep`; type `keep` and the roll resolves as a 1.
6. **Play a non-human** with no Inspiration and take a long rest: no reroll is offered on the next check. A human is offered it.
7. **Level a Dragonborn with Breath Practiced** (or use one that has it), spend two breaths, take a short rest: exactly one comes back.

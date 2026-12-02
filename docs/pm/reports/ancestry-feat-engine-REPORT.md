# ancestry-feat-engine — report

## Understanding

Eleven ancestry feats changed a species power only in the words the Dungeon Master reads, while the game's engine kept counting the unchanged power. Where the two disagreed, the plain power won: a second Celestial Revelation use promised by a feat was refused. In play terms this job is:

- **The eleven feats now work.** Where a feat changes a number (uses, duration, dice, damage, range, speed, Armor Class), the engine counts the feat's number.
- **Elder's Breath recharge sits on top of the use count.** Once the breath uses are spent, a 5 or 6 at the start of the turn gives one more breath.
- **The five human dragonmarks (Finding, Handling, Making, Passage, Sentinel) give no ability scores.** The half-elf and half-orc marks keep theirs.
- **Dark Sight stays as originally designed** (Zach's correction to item 4, made after the first build): 240 feet of Darkvision, 60 feet of sight in magical darkness, and disadvantage on attack rolls and all ability checks in direct sunlight. The brief's cut to 120 feet is reversed.
- **Healing Hands Expanded keeps its numbers** (slightly less than the base power at level 1, more from level 2), per the PM's answer.

Contradictions and gaps found against the brief:

- The handoff says the Mac copy is not a working copy. This job, like the last ones, was built on the Mac copy on `phase-4-hybrid-combat` and pushed to origin.
- The handoff asks for a full test run; the brief asks for touched suites only. The brief was followed.

## Verdict

**BUILT + GREEN** on the suites this job touches. Zach's full run found one outdated test, since fixed (see "After the full gate").

## Per-feat table

"Adjudication" means the Dungeon Master decides it, because there is no number for the engine to count or the game does not track the thing.

| Feat (list, tier) | Engine-applied | Adjudication-only, and why |
|---|---|---|
| Healing Hands Expanded (aasimar protector 1) | Heals 1d6 + level: the player rolls the d6, the engine adds the level. Removes blinded, deafened or poisoned | Removing a disease: the game stores no diseases |
| Mourner's Gift (aasimar fallen 1) | Half the healing lands; the healer takes half of what was healed as necrotic damage. Resistances apply, and a concentration check is asked when due | Nothing |
| Miracle Hands (aasimar protector 13) | 2d6 + level; the use returns on a short rest; removes any one condition the game tracks. If Healing Hands Expanded is also held, Miracle Hands' numbers apply | Disease, curse and madness: not stored |
| Guardian Ascendant (aasimar protector 13) | Heavenly Wings lasts 10 minutes and carries on after a fight; a second use per long rest; the once-a-turn extra damage equals character level | Nothing |
| Necrotic Shroud Expanded (aasimar fallen 3) | Necrotic Shroud lasts 2 minutes; a second use per long rest. It ends when the fight ends | Nothing |
| Wings of Mercy (aasimar protector 7) | Fly Speed 60 feet while Heavenly Wings is up, counted in movement | Carrying an ally: the game does not track carrying. The DM is told |
| Breath Intensified (dragonborn 13) | Breath dice are d12. Breath as a reaction: needs damage just taken from a creature in range, spends the reaction and a breath, aims at that creature unless told otherwise | Nothing |
| Breath Fury (dragonborn 7) | Once per long rest: double damage, 30-foot cone or 60-foot line, targets save at disadvantage. Also spends a normal breath | The line's 10-foot width: widths are not tracked |
| Dragon Aspect (dragonborn 13) | Once per long rest, bonus action, 10 turns. Warder +2 Armor Class; Hunter +10 feet speed; Scourge one bonus-action breath that spends no use. Intimidation succeeds without a roll against an enemy in the fight whose Challenge Rating is known and is no more than a quarter of the character's level | Intimidation against anyone else, including people outside a fight: the engine has no Challenge Rating for them, so it is rolled or judged as before |
| Elder's Breath (dragonborn 18) | With breath uses spent, the player rolls a d6 at the start of their turn (companions are rolled by the engine); 5 or 6 gives one more breath. Elder's Form once per long rest: 45-foot cone or 90-foot line, triple damage, a failed save stuns until the breather's next turn or the fight's end | Recharge outside a fight: there are no turns to start |
| Hellish Wrath (tiefling 7, offered to Infernal only) | Hellish Rebuke deals damage equal to character level (half on a save), and its free casting returns on a short rest | Nothing |

Also changed by this job:

| Change | Engine-applied | Adjudication-only, and why |
|---|---|---|
| Dark Sight (drow 7), restored | Darkvision 240 feet and 60 feet in magical darkness are in what the Dungeon Master is told. When the Dungeon Master marks an attack or check as made in direct sunlight, the engine applies the disadvantage to the dice | Whether the character is in direct sunlight, or in magical darkness: the game has no light engine, so the Dungeon Master decides |
| Five human dragonmarks | No ability scores | Nothing |

## What was built in play

- **Dark Sight** is back to its original wording and numbers, and Drow are offered it again. A holder is asked for two dice and keeps the lower on attacks and checks the Dungeon Master marks as in direct sunlight. Saving throws are not affected.
- **Aasimar healing.** The roll request says what the engine will add or take away. Mourner's Gift hurts the healer without the player doing the sum.
- **Aasimar wings and shroud.** The second use the feat promises is now accepted, for that form only. The base power still gives one use of any other form.
- **Dragonborn breath.** Players can use Breath Fury, Elder's Form, a reaction breath and Dragon Aspect, and the damage, areas, saves and stuns are worked out by the engine. When an Elder's Breath recharge is due, the d6 is asked for on its own and the turn stays open afterwards.
- **Infernal tieflings.** Two faults found on the way and fixed:
  - A tiefling whose class casts no spells was refused a reaction Hellish Rebuke ("no save DC"). It now uses the species spell's own save DC.
  - The species' free Hellish Rebuke could never be used as a reaction. It now can.
- **Switch.** `FF_HOMEBREW_ANCESTRY_FEAT_ENGINE=false` puts the engine back on the plain species powers. The homebrew numbers are in one file, `server/services/ancestryFeatEngineService.js`; the feats themselves are in `server/data/ancestryFeats.js`.

## Files changed

Code commits `af4b105e997aa59076fc136209418c6e468796d9` (the job) and `3e8878d890c22b7d5d83d4e1335f458598444a64` (the Dark Sight correction) on `phase-4-hybrid-combat`. No migrations. Version 1.0.243 → 1.0.244.

| Path | Bytes | New/edited | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | 42,335 | edited | `eb7128d304a111bcd3dc7970365d577174b5941a2dbabd553f34c9ea55f0dc34` |
| `client/package.json` | 427 | edited | `cdff05e0fcdc571457b6f16a59fff372a2d46b9182808100a62ee7ff4b6b927f` |
| `docs/pm/ancestry-feat-engine/BRIEF.md` | 2,076 | new | `a8572311fd058f18432cc199d8aba5f672d74677a99e6f6f2ec9741939662e09` |
| `package.json` | 1,710 | edited | `00a23aa1e8b17f5e5509cb575dae19be770bedf82c1c3a5f1d1d46b0fc88c9c3` |
| `server/config/featureFlags.js` | 5,875 | edited | `8916b8e24f8c5d61bd984bfbd50b1c8b8f76de5a12232ff5b34ce8d96391e47e` |
| `server/data/ancestryFeats.js` | 105,081 | edited | `18a8ad64aa2ba1f03d22fb2500202baa0af1bc75d4c8f1836b20d75866538137` |
| `server/data/species/eberronMarks.js` | 20,527 | edited | `bd2a1d84769734ea06d43b83eff45f1432f65e18a4b6461299a136fd0570cc98` |
| `server/routes/character.js` | 467,514 | edited | `2f512252c188cc11a664522416517be608fc9b0bf6d319965befa2e171f059d8` |
| `server/routes/dmSession.js` | 269,679 | edited | `9bbe0593f72dbf12685a5af84e16a499720a8094fa08cb257ca425f86df12a79` |
| `server/services/ancestryFeatEngineService.js` | 5,957 | new | `d4ec7591e99373a0285275d1e3d7b73e7de5b769dff1b633c15acf0ebb3e4d21` |
| `server/services/combatLoopService.js` | 28,314 | edited | `48eb26480836c590316fd3edd38cf8f5456e0ddecd9cd011b0042b762d10954f` |
| `server/services/dmPromptBuilder.js` | 201,254 | edited | `bad24739945efb6ba73b32ce1e6d81b338cf5cc3ef2bb79ce2a2e5dd5740094d` |
| `server/services/enemyCombatService.js` | 26,423 | edited | `4d3d20e98a061067bc2e3ae2f4394c40fdaa9560b8a0952b9eed9a33fbc924f8` |
| `server/services/enemySpellService.js` | 88,310 | edited | `686fb90f19cc01f072e6d0159316925d4e28160e1e855327b3b0fbf1077a48c0` |
| `server/services/markerSchemas.js` | 67,717 | edited | `be1f7801166446da0d93e578d73cbea234a1afe506cef9a747be7b8ba071f1bc` |
| `server/services/movementService.js` | 28,862 | edited | `cd27a8556ec5b9ec01a74c6204b869346b0249db7681010716798a7e745f574f` |
| `server/services/rollRequestService.js` | 73,202 | edited | `3544a565f29e28335a51eb344019c7c48a2f365ca8d673ed46a15d1ae41fd1d6` |
| `server/services/speciesMagicService.js` | 16,639 | edited | `74f963ea3a66eaac6ee11fd2ab622b03fffa6d266754d154cddc3e07715d47e2` |
| `server/services/speciesTraitService.js` | 77,726 | edited | `a79e60c050b1654c17e14830ad6c36931f13dd04c3793dcf117d1d38ec8ee9d4` |
| `server/services/spellCastService.js` | 111,361 | edited | `2f6cd43254d53616e81c45ee6a102f24f5408f36f408bc017fcb7b860dce6d57` |
| `tests/ancestry-feat-engine.test.js` | 28,223 | new | `d16964a148ae4c62d9a4d77a22b9500e893acbefc13345dff9dcaad8bea53382` |
| `tests/ancestry-feat-refit.test.js` | 19,931 | edited | `13ef9534894b7a416dd45ca8b9e74c2d60e677c5e160f883eb60193cf2dac1f9` |
| `tests/creator-next-stage4.test.js` | 92,229 | edited | `f37e69b317cbb4656ae58eeff831ac29ecb29d86b31135850de2a86d9db3d0a8` |
| `tests/species-registry-outside-fr.test.js` | 10,530 | edited | `1bb89269510156c038c68ef826fb26d7e02fafde18a7ec317f0aedb5002efe7c` |

## Test results

Each line is `npm test <word>`, run after the last code change of the first build (see below for the correction), against the throwaway database. The groups overlap. "Not counted" means the runner reports pass or fail without a number of checks. No failures anywhere.

| Group | Files green | Checks passed |
|---|---|---|
| ancestry | 5/5 | 326 |
| species | 5/5 | 302 |
| creator-next | 9/9 | 1711 |
| creator-test | 8/8 | 339 |
| feat | 12/12 | 983 |
| mixed | 2/2 | 121 |
| spell | 12/12 | 1989 |
| combat | 10/10 | 217 |
| mechanics | 10/10 | 262 |
| rest | 4/4 | 100 |
| marker | 12/12 | 433 |
| turn | 6/6 | 232 |
| hybrid | 1/1 | 58 |
| player-roll | 1/1 | not counted |
| companion | 6/6 | 78 |
| class | 31/31 | 732 |
| prelude | 10/10 | 117 |
| progression | 1/1 | 43 |
| level | 3/3 | 64 |
| mvp | 2/2 | not counted |
| session | 6/6 | 101 |
| character | 3/3 | 115 |
| dm- | 1/1 | not counted |
| campaign-play | 1/1 | 160 |
| craft | 2/2 | 153 |
| human | 2/2 | not counted |
| cold | 1/1 | 82 |
| death | 1/1 | 5 |
| roll | 6/6 | 236 |
| reaction | 3/3 | 128 |
| movement | 1/1 | 55 |
| enemy | 2/2 | 65 |
| concentration | 1/1 | 8 |
| condition | 3/3 | not counted |
| healers | 1/1 | 66 |
| perception | 1/1 | not counted |

- New suite `tests/ancestry-feat-engine.test.js`: 94 passed, 0 failed.
- After the Dark Sight correction these groups were run again, all green: ancestry (326), species (302), feat (983), creator (23/23 files, 2953), level (64), companion (78), prelude (117), progression (43). The code checker still reports 402 findings. No screen code changed, so the client was not rebuilt.
- Two older tests expected human dragonmarks to give ability scores and were updated (`species-registry-outside-fr`, `creator-next-stage4`).
- Client build passed. The code checker reports the same 402 findings before and after, so nothing new.
- Nothing was clicked through in a live browser, and no live model was run.

## Cost and usage

Not measurable from here. No part of the game calls a paid model.

## Not done / still open

- A repeat of the full test gate after the test fix.
- **Existing characters keep the ability scores already on their sheet.** Only new characters get the dragonmark change.
- Hellish Wrath for all three tiefling legacies, and the Wary Mind rework, are still open from the last job.
- **Noticed, not fixed:** for reaction spells, the engine rolls the player's damage dice itself (for example Hellish Rebuke's 2d10 without this feat). That breaks the rule that the player rolls their own dice. It was already so; fixing it means adding a new "waiting for your roll" step to reactions, which is its own job.
- Whether the local model reliably writes the new options (Fury, Elder, Aspect, Cure) has not been tried live.

## Decisions made (reversible)

| Decision | Cost to reverse |
|---|---|
| The sunlight penalty reaches the dice through the Dungeon Master marking it; the engine does not guess where the sun is | Small to remove; a real light system would be its own job |
| The correction stays under version 1.0.244 (one version per job) | Trivial |
| All the homebrew numbers sit behind one switch, on by default | Flip the setting |
| The second Revelation use applies only to the feat's own form | Small |
| 10-minute wings carry on after a fight; the 2-minute shroud ends with it | Small |
| Mourner's Gift damage is reduced by the healer's resistances, so an aasimar halves it again | Small |
| Curing exhaustion with Miracle Hands removes all levels | One line |
| Dragon Aspect's Scourge breath spends no breath use | One line |
| Breath Fury and Elder's Form cannot be stacked on one breath, and each also spends a normal breath | Small |
| A reaction breath spends a breath use as well as the reaction | Small |
| A recharged breath is held until used or until a long rest; the d6 is asked on its own | Small to medium |
| Elder's stun ends at the start of the breather's next turn | Small |
| Automatic Intimidation covers only enemies in the current fight with a known Challenge Rating | Medium to widen (needs ratings for other creatures) |
| A Hellish Rebuke cast free, or by a class with no spell save DC, uses the species spell's save DC | Small |

## Needs Zach's decision

Nothing. The Dark Sight question raised after the first build is answered by the correction above.

## After the full gate

Zach's full run: 292 of 293 files green. `creation-lock.test.js` failed (35 checks). Its test dwarf has the Mark of Warding and still expected that mark's ability scores, which the previous job (`ancestry-feat-refit`, commit `d401061`) removed. That job missed it because only the groups it touched were run, and this file was in none of them; this job did not run it either. The game was behaving correctly; only the test was out of date. The test's expected scores are corrected: it now passes 59/59, and the species (302), mvp and creator-polish / creator-round groups are green. The full run has not been repeated.

Commit `ef22c342e2fb4a2a2a2005ea9083e32ca23a8b32`; `tests/creation-lock.test.js`, 13,053 bytes, edited, SHA-256 `873c047943b6a63f26d1fd306364695c96ccdcf2a86d955d09ef4d1d004dce74`.

## Verification evidence

- Commits `af4b105e997aa59076fc136209418c6e468796d9` and `3e8878d890c22b7d5d83d4e1335f458598444a64`, branch `phase-4-hybrid-combat`, repo path `/Users/zach/Documents/DnD Meta Game` (Mac copy). Hashes above are of the contents after the second commit. The pre-existing uncommitted `package-lock.json` change and untracked `dnd-meta-game/` and `docs/pm/creator-lineage-text/` were left out.
- New tests: `tests/ancestry-feat-engine.test.js` (94), plus the groups above.

Steps on `http://localhost:5173` after `git pull origin phase-4-hybrid-combat` and `npm run dev`. Steps 3 to 6 need a running local model, because the Dungeon Master has to record the action.

1. **New character → Human → Mark of Sentinel.** The species adds no ability scores.
2. **A Drow reaching level 7:** the ancestry choices include Dark Sight, reading 240 feet, 60 feet in magical darkness, and the sunlight disadvantage.
3. **Aasimar with Healing Hands Expanded:** say "I use Healing Hands on myself". The roll request asks for 1d6 and says the engine adds your level.
4. **Dragonborn with Breath Fury, in a fight:** say "I use Breath Fury on the goblins". The damage is doubled and the targets save at disadvantage. A second try before a long rest is refused.
5. **Dragonborn with Elder's Breath, in a fight, with all breath uses spent:** at the start of your turn the game asks `Roll a d6 to recharge your Breath Weapon (5 or 6 gives one more breath).` Type the number.
6. **Aasimar with Guardian Ascendant:** use Heavenly Wings twice in one day; both are accepted.

# creator-polish-round-2 — report (2026-12-02, version 1.0.240)

## Understanding

Zach's second round of creator notes asks for four things. A species page should explain every power in plain words. Every cantrip or spell a trait grants should come with its description. Anything a trait says you "choose" should have somewhere to choose it, saying when. And variants should list only what they add, with Mixed Ancestry offering only parents that are actually available. Half-Elf and Half-Orc stay species of their own (the brief's section D).

The limit is source text. No copy of the 2024 Player's Handbook species chapter is held, so where the existing text leaves something open, this job leaves it open and lists it below. Nothing about the rules was made up to fill a gap.

## Verdict

**PARTIAL** — built and green on the Mac (289/289 test files), but six traits still cannot be fully described or chosen: the 2024 species extract announced in the follow-up did not arrive. Zach has not run the gate on the PC.

## Follow-up of 2026-12-02

| Item | Decision received | State |
|---|---|---|
| 1. Commit and push | Yes, both rounds, from the Mac | Done (see Verification evidence) |
| 2. Half-Orc | The deviation stands: the variant stays optional (vetoable at the gate) | Nothing to change |
| 3. Species book text | No photos needed; a 2024 transcription extract is "attached below" | **Not received.** The message ends after item 5, and no extract was found in the repo, on the remote branch or by name in Downloads. Nothing was written from memory |
| 4. Human Versatile | Required at Review (vetoable) | Built |
| 5. Half-Elf and Half-Orc | Stay outside Mixed Ancestry (vetoable) | Already so |

## Files changed

Changes made by this job only. Round 1 (`creator-polish`) is also still uncommitted in the same copy, so `git status` shows more files than these. One migration: **126** (`126_species_choices.js`).

| File | Bytes | New or edited | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | 38,712 | edited | `daa1f1f4a5d00ba79acb437d699b2be4d0343f0490a93875cf4a28a81e67ce5c` |
| `client/package.json` | 427 | edited | `724b3eea38346f6dbbcc05188a675a6615f5b922f03f9196a2c66ddbb60fd886` |
| `client/src/components/creator-next/SpeciesChoicePickers.jsx` | 3,340 | new | `42d383b677c928a96610e8c72f9c944ee2eb9bbb01aed7649ef3134dd7d30fde` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 79,613 | edited | `5a7d2754ffdc1f44b1fef577a8f2074708328b522c08e1aa3c27d0a708dc91bb` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | 70,273 | edited | `ffd6126801adce8bfa671d734b6587361f28422ac6cc4b3e54dd31543d716c2f` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | 54,290 | edited | `d60d36e72912ab6a18a7a4b28825cd55e2e33b08e518406e52e39a544e32881b` |
| `client/src/components/creator-next/TraitNotes.jsx` | 648 | new | `d9fb4f997a163cd5dee3f77279c04c0f2c002f50b80555f4e8b3acd4026b6624` |
| `client/src/components/creator-next/choiceOptions.js` | 13,170 | edited | `846310bee996b27c59f825fcefd1f3c704fec3c09821cca0e6837cc3b44a5b51` |
| `client/src/components/creator-next/mixedAncestry.js` | 23,745 | edited | `a9f7ac22432392ba262b14d7d197f3d372c1243a891e6e39b9bf52d40accf5c9` |
| `client/src/components/creator-next/reviewText.js` | 1,794 | edited | `9e700399915363ea230ded4c2916d594fc0159b70505c2355775dc1bad0c3f0d` |
| `client/src/components/creator-next/stage1Persistence.js` | 43,429 | edited | `723bcd873bfed90d3b885e8dac907c852bd4efc44fc4cc34ecea5e442f951314` |
| `client/src/components/creator-next/stage1Validation.js` | 5,842 | edited | `9351bce14de789230e280ff4e4468bd4c11b0705532c6f3b1aae99ae5621e648` |
| `client/src/data/races.json` | 24,113 | edited | `b1db7f0770a2da1e1fb1f6cee72b62ff8bcda0481b52b5721e48a39aabfa2da5` |
| `client/src/data/speciesChoices.js` | 6,271 | new | `b27296ede21f22a6bd1d83a9e81f82f2370b8d94718399b252f72d541348c950` |
| `client/src/data/traitDetails.js` | 9,188 | new | `5eac1b20626ba70786b545aad65de7b4f55f17637f8ab5085ed9966b84977e77` |
| `docs/pm/creator-polish-round-2/BRIEF.md` | 6,913 | new | `6a6bb724f92c1b3604030324ea46851819c164070bb21ab321bf85fcc06f2942` |
| `docs/pm/reports/creator-polish-round-2-REPORT.md` | 15,139 | new | `9c56dd8f151c6eb68540541fcae55822effca4173ac20100c35222d6696fe51a` |
| `package.json` | 1,710 | edited | `03b69b87f2c79853e288333f912b12b42ec4d5bfa678a5c076b5638c473aa164` |
| `server/data/species/eberronMarks.js` | 22,054 | edited | `2a3aa1081a3df942c87fa006c1920f2956a87dd8fed3237fdaf556ef1997f004` |
| `server/data/species/eberronSpecies.js` | 2,537 | edited | `1c06efe966bee3ecbe61755433cb3b1d7ab5adcd3f8418b03a2b3b9b0b983cc2` |
| `server/data/species/phbSpecies2.js` | 11,622 | edited | `3eb3bf59d96ac35e9f22946c0b1dbd5e858df6bf7ef8ad8cb101d600e986e0c1` |
| `server/data/species/wildemountSpecies2.js` | 11,146 | edited | `6de19dfdaac1e300e421ba5d3f360f340ad5a8f9f319b3c536bd02bf878eb969` |
| `server/migrations/126_species_choices.js` | 893 | new | `c68ae7c8fa0575886b3cbe3fd8044b4ba586cb770cb0f5bdb4c9d56277896d53` |
| `server/routes/character.js` | 463,085 | edited | `e63228c34af0211bb22143315e9cf8c3f528ff396a58f48f8ccfe3298b05374f` |
| `server/services/creationLockService.js` | 4,431 | edited | `a70a1633cc09188236b9486028dafb65f0bcc2e51b2d582429ec60747eb0d39e` |
| `server/services/dmPromptBuilder.js` | 199,770 | edited | `85be6326e367c38b17e298ee050bb70f03cc8a21436bddda4fc6b802b34e5b06` |
| `server/services/speciesChoicesService.js` | 3,849 | new | `693f2249e5a01fad327cc6490ee25fa6c91387a446f35f2a078ee65f1b02ecb6` |
| `tests/creation-solidification.test.js` | 28,208 | edited | `47881ce11ec9cef0ca1a7e69909722bdb05895e0faf04658bca6b68cba45494f` |
| `tests/creator-next-stage6-commit.test.js` | 90,697 | edited | `32d3044b4ee121422e9356f5bbe2ca68646c60e620cfd941bd740987e4e208d7` |
| `tests/creator-polish-round-2.test.js` | 25,266 | new | `6fd24ff1c51ba9f59896d35f92d203abd474d916840eaffa3666158c371272da` |
| `tests/creator-polish.test.js` | 12,028 | edited | `8a68fd04da66c517f294f308384e3e08d74dc222cca59537531100ba5b02bbd6` |
| `tests/creator-round-3.test.js` | 13,099 | edited | `960e1a16c24f76e9902e2340d87653b6d16cf6b9eda6fc822bcbc7eb227636c0` |
| `tests/creator-test-notes-2-client.test.js` | 38,195 | edited | `1b10d831662eadb65e893b1a86dfff11f6032f47c9bb0965df710818cea48b79` |
| `tests/human-2024.test.js` | 17,965 | edited | `44f995b5ba54db2eda436a3ab77dac7063a36b73d6277336ef4aeed4b2721c0c` |
| `tests/review-text.test.js` | 4,836 | edited | `e9458f2e9821562ad94e43b2b42a3cf98c9edc448595c440cfe859d39aa41a6e` |
| `tests/spellbook-routes.test.js` | 133,824 | edited | `ccc46774c38942bea5c2b81c8e07fd2f05f315efcb2777d8cf8bab79902e7284` |
| `tests/tooltip-rewrite.test.js` | 18,258 | edited | `26841c16b336f57281af941610a7205f89eb4edccc6650fc1ded0d2a1d89af32` |

This report is the one other new file.

## What was built, in play terms

**Mixed Ancestry**
- The parent lists offer only available species. Goliath and Orc no longer appear.
- Each power has a plain description, including Proficiency Bonus written in full, the Halfling Luck rule, Healing Hands and Stonecunning. Light Bearer and Otherworldly Presence show the cantrip's description.
- Size choices are both parents' sizes, each saying which parent gives it. Two Medium-only parents give Medium.
- Damage Resistance or Breath Weapon asks for a dragon type. Skillful and Keen Senses ask for a skill.

**Species and variants**
- A variant lists only what it adds. The species description says which base traits it takes the place of.
- The variant heading says "required" or "optional". Only Aasimar's is required. An optional variant can be clicked again to unpick it.
- The dragonmark explanation sits in a side panel, shown only while a Mark variant is pointed at or chosen.
- A human must name the granted origin feat before the character can be created, and so must a Mixed Ancestry character who took Versatile. Drafts still save without it. An existing finished human with no feat stored will be asked for one the next time the character is saved from the creator.
- Human size reads "Medium or Small (your choice)". "Skilled is recommended" is gone. With a human dragonmark chosen, the feat picker is named for the variant's own feat.
- Every granted cantrip or spell shows its description under the trait, using the spell text the game already had.
- Halfling "Lucky" is renamed "Luck", so it is not confused with the Lucky feat. Warforged Sentry's Rest says what it does differently.

**Choices that now exist** (several had nowhere to be made at all before)
- Dragon type (Dragonborn, Ravenite, Draconblood, and Mixed Ancestry).
- Dwarf artisan's tool.
- High Elf extra language. The High Elf wizard cantrip is chosen with the other cantrips in Stage 2.
- Species skill and tool picks: Human Skillful, human dragonmarks, Half-Elf Skill Versatility, Warforged.

The picks are saved with the character, restored when a draft is resumed, listed on Review, and locked once the character is finished. An older finished character with no stored pick can still make one. Species skills and tools are added to the character's skills and tools at Stage 4. The Dungeon Master is told the dragon type.

**Fixed along the way** (same family of fault)
- Species skill and tool choices were silently dropped everywhere, not only on the flagged traits.
- High Elf Descent (a Half-Elf variant) promised a wizard cantrip with nowhere to pick it.
- A save that carried only species picks was refused as "No valid fields to update".

## Traits whose book text was not held — please check against the book

| Trait | What the player now reads | What is missing |
|---|---|---|
| Elven Lineage (mixed) | One of your other elf traits grows stronger; a cantrip; spells at levels 3 and 5 | Which trait, which cantrip and spells. **Cannot be chosen.** |
| Gnomish Lineage (mixed) | One or more cantrips, with further spells or other gifts | All the names. **Cannot be chosen.** |
| Fiendish Legacy (mixed) | A damage resistance and a cantrip; spells at levels 3 and 5 | The options. **Cannot be chosen.** |
| Celestial Revelation (mixed) | From level 3, once per long rest, a 1-minute transformation with extra damage | The forms it can take and the damage. |
| Breath Weapon (mixed) | Line or cone, Proficiency Bonus uses per long rest, damage grows with level | The damage numbers and the levels. |
| Tinker (Rock Gnome) | "You can build small clockwork devices", then "Tell your Dungeon Master in play what you want to build." | What can be built and where to learn more. The second sentence is guidance written here, not book text. |

Also written from the existing short text with ordinary rules wording added, so worth a book check: Darkvision, Heroic Inspiration (Resourceful), Halfling Nimbleness ("you cannot end your move in its space") and Naturally Stealthy. The dragon types (damage and breath shape) come from the colour variants already in the repo, which carry 2014 numbers.

The other mixed powers are rewordings of the text already in the repo, apart from Healing Hands, Luck and the warforged rest, which follow the brief's wording.

## Test results

The **full suite** ran on the Mac with `npm test` after the last change: **289/289 files green, 23,451 assertions passed, 0 failed** (some files do not report a count). This is the builder's run, not the gate.

The new file, `creator-polish-round-2`, has 93 assertions. The client build succeeds. ESLint on `server/routes/character.js` shows no new findings.

Some older tests checked for the old wording or layout and were updated to the new behaviour: `creator-polish`, `creator-round-3`, `creator-test-notes-2-client`, `human-2024`, `review-text`, `tooltip-rewrite`. Three more (`creation-solidification`, `creator-next-stage6-commit`, `spellbook-routes`) created human characters with no feat, which is now refused; their fixtures name one.

**Browser check:** the creator was driven in headless Chrome against a temporary database (not the live one). 18 screen checks passed and the browser console showed no errors. It ran before the feat became required. It covered Stage 1 only: Dragonborn, Ravenite, Dwarf, Human, a human dragonmark, High Elf, Halfling and a Dragonborn/Human mix.

## Cost and usage

Not measurable from this session. The game itself makes no new AI calls.

## What was NOT done

- The choices marked "Cannot be chosen" above.
- Half-Orc's single variant is not applied automatically (see decision 2).
- Light Bearer and Otherworldly Presence on a **mixed** character show the cantrip's description, but this job did not change whether the game adds the cantrip to the sheet.
- The dragon type is shown in the creator and told to the Dungeon Master, but is not shown on the character sheet.
- No screen offers Half-Elf or Half-Orc as a mixed parent, but the server would still accept one sent directly. Left as it was.
- An older finished character who makes a missing skill or tool pick needs to pass through Stage 4 for it to reach the sheet.
- Stages 2, 4 and 6 were not checked in a browser.
- The six traits waiting on the species extract.
- Not run on the PC.

## Decisions made (all reversible)

| Decision | To reverse |
|---|---|
| Species picks are stored in a new column (`species_choices_json`, migration 126) | Moderate: the column can simply go unused |
| A missing pick holds the character at Review; the server only refuses picks that are wrong | Small |
| Only Aasimar's variant is labelled required (its ancestry feats depend on it) | Small |
| Optional variants can be unpicked | Small |
| New descriptions live in a separate display file; the Mixed Ancestry tables stay as transcribed | Small |
| Spell descriptions are shown inline under the trait, not collapsed | Small |

## Needs Zach's decision

1. **Please send the species extract again.** The follow-up says all six traits in the table above are in the 2024 species transcription held from the November photos, including the Rock Gnome clockwork device that Tinker became. The extract itself was not in the message. Checked: the whole pasted message, `docs/` in the repo, the remote branch, and file names in Downloads. Saving it as a file under `docs/pm/creator-polish-round-2/`, or pasting it, is enough. Once it is in hand, the three choices marked "Cannot be chosen" can be built too.

## Verification evidence

- Branch `phase-4-hybrid-combat`, built in the Mac copy `/Users/zach/Documents/DnD Meta Game`, from base `b6a187d`.
- Commits: `6d5dbb7` (round 1, `creator-polish`), `c45734d` (round 2, this job), then the commit carrying this report. All pushed to `origin`.
- Left out of the commits: a locally regenerated root `package-lock.json` and an untracked `dnd-meta-game/` folder, both present before this job.
- File sizes and SHA-256 are in the table above.
- To see it on the PC: `git pull origin phase-4-hybrid-combat`, `npm test`, then `npm run dev`, open `http://localhost:5173`, choose **Create New Character**, then on Stage 1:
  1. Pick **Dragonborn**: a Dragon type list appears.
  2. Pick **Human**: size reads "Medium or Small (your choice)" and a skill pick appears. Click **Mark of Making**: the dragonmark panel appears beside the variants and only added traits are listed.
  3. Pick **Elf** then **High Elf**: an extra language pick appears.
  4. Turn on **Mixed Ancestry**, choose Dragonborn and Human, tick **Damage Resistance** and **Skillful**: size choices name their parent, and dragon type and skill picks appear.
  5. As a Human with no origin feat picked, go to Stage 6: Review lists **Human origin feat** as still needed.
- The server applies migration 126 itself when it starts.

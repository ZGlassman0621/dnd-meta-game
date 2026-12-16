# Report — height-fix: Gnome and Mixed Ancestry height lists

## Understanding

This is a solo D&D 2024 game with an AI Dungeon Master. In character creation the player picks or types a height on Gear & Story, and that height decides Small or Medium where the character's people allow both. This job gives Gnomes a height list, and gives Mixed Ancestry characters one unbroken list from the shorter parent's shortest height to the taller parent's tallest. It also tells the player when a typed height could not be read. Nothing else in the creator changes.

Pulled `phase-4-hybrid-combat` at `6199f05` (version 1.0.267), already up to date with origin. This job makes it **1.0.268**.

## Verdict

**BUILT + GREEN** on the touched suites. The full `npm test` was not run, per the brief.

## Live audit findings

The live code matched the brief. No contradiction was found.

- Gnome had no entry in the appearance data, so it got no height list.
- Mixed Ancestry got no species-driven list of any kind.
- Listed ranges were as the brief stated: Human and Aasimar 2'0"–6'7", Tiefling 3'0"–6'7", Dwarf 4'0"–5'0", Elf 4'8"–6'7", Halfling 2'7"–3'7", Dragonborn 5'8"–7'4". None were changed.
- The offered Mixed Ancestry parents are the eight named in the brief.
- The size rule already did what the brief describes. It was not changed.
- `docs/pm/HANDOFF.md` still gives the repo path as `E:\`. The working copy used here is on `D:\`.

## What the player experiences

- A **Gnome** can pick a height from 3'0" to 4'0". Every one is Small.
- A **Mixed Ancestry** character gets a height list once both parents are picked. It runs from the shortest to the tallest of the two, with no gaps. Changing a parent changes the list.
- Picking "Other" and typing still works, and the words are kept exactly as typed.
- If the typed words cannot be read as feet and inches, and the size would have depended on them, this appears under the height field: *"That height could not be read as feet and inches, so your people’s usual size is being used."*
- A height already chosen is never erased. If it is not on the new list after a change of species or parent, it shows under "Other" with the same text.
- Gnome age, weight, build, eyes, hair and skin stay free text, as do all of those for Mixed Ancestry.

**Gnome data shape:** the existing shape held a height-only entry cleanly. The Gnome entry has a height list and no other fields.

## Test results

All passed. Each was run by name with the project's test runner. The full `npm test` was not run.

| Suite | Result |
|---|---|
| **height-fix** (new) | 137/137 |
| creator-next-stage4 | 654/654 |
| creator-gaps-batch | 642/642 |
| campaign-builder-skeleton | 541/541 |
| creator-next-stage6-commit | 375/375 |
| creator-next-stage5-validation | 188/188 |
| creator-next-stage5 | 176/176 |
| story-starters | 144/144 |
| creator-next-stage1-mixed-ancestry | 121/121 |
| unhook-old-creators | 88/88 |
| creation-solidification | 86/86 |
| species-registry-outside-fr | 77/77 |
| size-from-height | 63/63 |
| creation-lock | 59/59 |
| species-registry | 52/52 |
| review-text | 20/20 |
| creator-scores-above-18-save | 19/19 |
| client-load-guard | 4/4 |
| creator-next-stage3, creator-next-stage6, creator-round-3, creator-test-notes-1-client, creator-test-notes-2-client, fresh-create-blank, mixed-ancestry, stage2-validation-wiring, tooltip-rewrite | pass (no assertion count reported) |

The client build (`npx vite build`) succeeded, which also resolves the new named imports. The new test imports the changed modules directly. No existing test needed changing. No browser check was done, so how the note looks on screen is unverified.

The save and resume check used a throwaway test database. No live data was touched.

## The 28 pairs

`tests/height-fix.test.js` checks every pair for its exact full list (every inch, none twice) and for the same list with the parents reversed. The expected ranges are written into the test, so a changed parent range would be caught.

| Pair | List |
|---|---|
| Aasimar / Dragonborn | 2'0" – 7'4" |
| Aasimar / Dwarf | 2'0" – 6'7" |
| Aasimar / Elf | 2'0" – 6'7" |
| Aasimar / Gnome | 2'0" – 6'7" |
| Aasimar / Halfling | 2'0" – 6'7" |
| Aasimar / Human | 2'0" – 6'7" |
| Aasimar / Tiefling | 2'0" – 6'7" |
| Dragonborn / Dwarf | 4'0" – 7'4" |
| Dragonborn / Elf | 4'8" – 7'4" |
| Dragonborn / Gnome | 3'0" – 7'4" |
| Dragonborn / Halfling | 2'7" – 7'4" |
| Dragonborn / Human | 2'0" – 7'4" |
| Dragonborn / Tiefling | 3'0" – 7'4" |
| Dwarf / Elf | 4'0" – 6'7" |
| Dwarf / Gnome | 3'0" – 5'0" |
| Dwarf / Halfling | 2'7" – 5'0" |
| Dwarf / Human | 2'0" – 6'7" |
| Dwarf / Tiefling | 3'0" – 6'7" |
| Elf / Gnome | 3'0" – 6'7" |
| Elf / Halfling | 2'7" – 6'7" |
| Elf / Human | 2'0" – 6'7" |
| Elf / Tiefling | 3'0" – 6'7" |
| Gnome / Halfling | 2'7" – 4'0" |
| Gnome / Human | 2'0" – 6'7" |
| Gnome / Tiefling | 3'0" – 6'7" |
| Halfling / Human | 2'0" – 6'7" |
| Halfling / Tiefling | 2'7" – 6'7" |
| Human / Tiefling | 2'0" – 6'7" |

## Files changed

No migrations. No server code and no API change. Sizes are in bytes; hashes are of the files in the PC working copy.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `client/src/data/raceDemographics.js` | edited | 6642 | `1fdf2768239dbf21bb341d0b093d56b0bc5b480f64e2ac7948d116d91f26c238` |
| `client/src/components/creator-next/storyStarters.js` | edited | 8189 | `8b36a30300bfac7e1966ccfdabb8410132e508ea9c36b137d0862a436ff2c7f5` |
| `client/src/components/creator-next/sizeFromHeight.js` | edited | 3836 | `6239ca3c2e3b43f7f8977997086c4a3cd1dcfe0afa38b2afaf220c12abab2421` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 57162 | `1f71a2e7c4bd07dfa8b44842963a2abd5fae683082c5ef5707884b5eb28760c6` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 25901 | `32fa8c77c9fea46bc6aa129f12102c7ee1859c4f336af4fb302cc84ece896dc6` |
| `tests/height-fix.test.js` | new | 10177 | `a4b054d7ba1d6be6abc33e477ee2d39d9e05b5707afb5e3c6e971147cd4f2ff2` |
| `package.json` (version) | edited | 1754 | `709e5dec4fbf8da42f0944da846ea847bcc093347650b25325d6c50f84833ca2` |
| `client/package.json` (version) | edited | 427 | `6c6741ad4d13271482b6e66e4fe34311f0f2a26e5fb29d48b91615bbb87507cc` |
| `docs/pm/height-fix/BRIEF.md` | new | 7479 | `53c9b55e2fe4ecdf957ee1c35b3c429f427851b20d1c941ac3ac51aea50f7d02` |

## Not done / still open

- Full `npm test` and browser checks were not run.
- Everything in the brief's out-of-scope list is untouched.

## Decisions made (reversible, for veto)

- **The note shows only where the typed words could have changed the size** (Human, Aasimar, Tiefling, and pairs that allow both). A Dwarf or Gnome who types something unreadable sees no note, because no fallback happens for them. Reversal: one line.
- **The note is not shown when editing a finished character**, whose size does not change with height. Reversal: one line.
- **The note updates as the player types**, so it can show briefly on a half-typed height. Waiting until they leave the field would be a small change.
- **The note appears on Gear & Story only**, not on Review. Reversal: a few lines.
- **Version bumped to 1.0.268**, following the project's habit.

## Needs Zach's decision

Only the gate.

## How to verify

Gate: `npm test` in `D:\DnD Meta Game\dnd-meta-game`.

On :5173, start a new character each time:

1. Pick **Gnome**, go to **Gear & Story**. Height lists 3'0" to 4'0".
2. Turn on **Mixed Ancestry** with **Dwarf** and **Halfling**. Height lists 2'7" to 5'0". Pick 4'0" (the summary shows Small), then 4'1" (Medium).
3. Choose **Other** and type `about as tall as a barrel`. The note appears, and the size shows Medium.
4. Go back to Origin, change Halfling to **Dragonborn**, and return. The list now runs 4'0" to 7'4".

## Cost and usage

Not measured; this session cannot see it.

## Verification evidence

- Code commit: `4c25b935f033f013fb7e905f6707135cc129f007`
- Branch: `phase-4-hybrid-combat`
- PC path: `D:\DnD Meta Game\dnd-meta-game`

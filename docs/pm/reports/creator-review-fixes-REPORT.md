# Report — creator-review-fixes: Creator review fixes from the first play test

## Understanding
The creator and its review screen should read like part of the world, show the numbers the character really starts with, and describe each choice the way species traits already do. The brief has six items from Zach's 2026-12-20 play test.

**One brief item contradicts the live build and the 2024 book, so I did not build it: item 1 (Aasimar variants).** Details under "What Aasimar was missing". Item 5's premise ("the column is always null") is only partly true in the live build; see Decisions. The other four items were built as written.

## Verdict
PARTIAL. Items 2, 3, 4, 5 and 6 are built and the touched suites are green, and `vite build` passes. Item 1 is not built: it contradicts the book and an earlier settled decision. It needs a PM ruling.

## Files changed
Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. SHA-256 is the first 16 hex characters. No migrations. Version bumped 1.0.279 to 1.0.280 in both package files.

| File | New/edited | Bytes | SHA-256 (first 16) |
|---|---|---|---|
| client/src/components/creator-next/Stage6ReviewCommit.jsx | edited | 60431 | 5b25305d309fab24 |
| client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx | edited | 67795 | dc6ada14e171127e |
| client/src/components/creator-next/Tooltip.jsx | edited | 2360 | 78c520e1887601a3 |
| client/src/components/creator-next/spellBlurb.js | edited | 4114 | 386df27f54ab4478 |
| client/src/styles/creator-redesign.css | edited | 28669 | 67dfcaab633a45d9 |
| tests/creator-next-stage6.test.js | edited | 93302 | 2502c55c0ac2ec50 |
| tests/tooltip-rewrite.test.js | edited | 18519 | ba397f9c1b15b20b |
| tests/creator-review-fixes.test.js | new | 3251 | 8f7a2fb7d7b5d5a2 |
| package.json / client/package.json | edited | 1888 / 427 | 3ad7eec2f98cfa87 / 7fa32114dfee0aac |
| docs/pm/creator-review-fixes/BRIEF.md | new (brief placed) | 3439 | a178f501c1357628 |

## What was built (in play)
- **Skill screen tooltips (item 2).** The "?" tips now read in light mode. The cause: the tooltip text was hard-coded near-white (`#f5f5f5`) on a near-white light-mode background (`--tip-bg: #fffdf8`), so it was invisible. A `--tip-ink` colour now exists per theme. This fixes every "?" tip in the creator, not just the skill screen. Contrast is 9.8:1 in dark and 16.2:1 in light.
- **Review screen (items 3, 4, 5, 6).**
  - "Method: Manual entry." is gone from Ability scores.
  - "picks subclass at level 3" is gone. The Class line shows the subclass only once one is picked.
  - The Species column in the ability table shows only when a species actually grants a bonus.
  - "Your numbers" shows **Armor class** (not "Base armor class") counting the package armor, the shield, the Defense fighting style while armored, and Warforged Integrated Protection. The line "The number above is without them" is removed.
  - Spells: every granted cantrip, class cantrip, known, prepared and granted spell shows its text (dice, damage, healing, effects) plus a facts line (cast time, range, duration, save, ritual).
  - Features: the ancestry feat shows its description. The origin feat shows its full book text.

## What Aasimar was missing
Nothing was missing. The rebuild left it out on purpose, as the book says.
- The 2024 PHB (p. 186, `docs/pm/species-2024-rebuild/phb-species-pp186-197-transcription-2026-11-24.md`) gives Aasimar **no subraces**. Celestial Revelation offers three forms chosen at each transformation: Heavenly Wings, Inner Radiance, Necrotic Shroud.
- "Radiant Soul" and "Radiant Consumption" and the Fallen/Protector/Scourge pick are the 2014 Volo's/Monsters of the Multiverse names. The brief calls them "2024 Celestial Revelation options"; they are not.
- The species-2024-rebuild brief (line 18) settled this: "Radiant Soul / Radiant Consumption and the creation-time Fallen/Protector/Scourge variant pick come out — the form is a play choice now, not a creation pick."
- The data matches: `voloSpecies.js` has `variants: []`, and `ancestryFeats.js` states that the three aasimar feat lists are all offered to every aasimar. The three lists (`aasimar_protector`, `aasimar_scourge`, `aasimar_fallen`) still exist; they are unscoped by that rebuild decision.
- "The 2024 book wins" plus the handoff rule (stop on a contradiction) means I did not add variants. Building it would put 2014 content back and reverse a settled ruling.

## Tooltip count reasoning
There were two tooltips beside "N of M chosen". They covered one rule: a skill you already hold cannot be counted again, so you choose another. The first said so for the class total; the second said so for any duplicate proficiency, and added that a repeat never gives expertise. They are merged into one tip that holds both sentences. Tooltips are for rules, and this is a rule, so one tip stays. Tip count in Stage 4 goes 10 to 9 (`tooltip-rewrite` updated).

## Internal-note siblings found on the review screen
- "Method: Manual entry." and "picks subclass at level 3": removed.
- "subclass not picked yet": removed. A missing required subclass is already caught by the "things left" banner.
- The ancestry-feat fallback "#<id>" (a database id shown if the name lookup failed): removed; it shows a dash.
- Kept, flagged for the PM: the Mixed Ancestry line ("power budget cost…", "7, or 11 with the origin-feat trade") is rules in full, not a computing note, and "Package A" under Equipment names the package the player chose. Both can be rewritten if the PM disagrees.

## Test results
I ran targeted suites only; the full gate is Zach's.
- `creator-review-fixes` (new): 8 passed, 0 failed.
- `creator-next-stage6`: 2/2 files green, 375 assertions. Three old assertions were rewritten to the new behaviour (they asserted the removed text), and three added.
- `tooltip-rewrite`: green (Stage 4 count 10 to 9).
- `creator-polish` (2 files), `creator-next-stage5` (2), `creator-next-stage4` (654 assertions), `creator-test-notes` (8), `creator-round-3`, `creation-solidification` (86), `spell` (12 files, 1992 assertions): all green.
- `npx vite build` in `client`: passes.
- Not run: the full `npm test` and the browser check (Zach's).

## Cost and usage
Not measurable from inside this session. Unverified.

## Not done / still open
- **Item 1, Aasimar variants.** Not built, for the reasons above. Needs a PM ruling. If the PM wants the 2014 paths back anyway, that is a separate brief that reverses species-2024-rebuild.
- **Missing descriptions.** Every spell and cantrip pickable in the creator, every origin feat (21 themes), and every ancestry feat has existing text. The species-granted spells I checked (Pass without Trace, Ray of Sickness, Ray of Enfeeblement, Levitate, Shape Water, Spike Growth) are all in the bundled spell catalog. I did not sweep every possible subclass-granted spell. If one is in neither catalog, the review shows its name only and writes nothing. I have no confirmed missing text to list.
- **Not changed:** the spell pickers on the Class screens already showed descriptions, so I left them. The brief did not ask for new descriptions there.

## Decisions made (reversible, for veto)
1. **Species column kept, shown only when a species grants a bonus.** The brief says the column is always null. That holds for the 2024 PHB species, but Eberron, Ravnica, Wildemount, half-elf and half-orc entries still carry real ability bonuses, which feed the Final column. Removing the column would hide real numbers. Reversal: delete the condition and the column. One line.
2. **Review AC includes Defense style (+1 with armor) and Integrated Protection (+1).** The server already adds both to the stored armor class, and I wanted the review to match the saved number. Reversal: remove two terms in `startingAc`.
3. **Subclass line dropped when none is picked.** Reversal: restore a line of text.
4. **Tip colour fixed at the source** (all creator "?" tips, not only the skill screen). Reversal: revert `--tip-ink`.
5. **Review spells use the picker catalog first, then the bundled generated catalog.** This is existing text only. Reversal: drop the second lookup (`reviewSpellRow`).
6. **Spell entries on the review are lists of full blocks, not one comma line.** The Spells section is longer. Reversal: revert the section.

## Needs Zach's decision
1. **Aasimar.** Do you want the 2014 Fallen/Scourge/Protector creation pick back, even though the 2024 book removes it and the earlier species rebuild removed it on your direction? If not, nothing further is needed, and the brief's item 1 can be dropped. (Checked: the 2024 PHB p. 186 transcription, the rebuild brief line 18 and its report, and the species and ancestry-feat data. Still unclear: whether the play-test note meant the three Revelation forms were not visible enough, since they are listed under Celestial Revelation.)

## How to verify
- Gate: `npm test` on the PC.
- Item 4: at creation the server already writes the package armor to `equipment.armor` and the shield to `equipment.offHand` (`stage5MergeEquipment`, `deriveCreatorNextStage5`) and stores the matching `armor_class`. The existing `creator-next-stage5-validation` check confirms the equipment-source AC of 17 for the medium-armor case. Only the review display was wrong.
- Browser, `:5173`, new character: (1) Skill screen, light mode: hover the "?" beside "N of M chosen" and read it; switch to dark and read it again. (2) Choose a Fighter with Chain Mail and a shield: the review should show Armor class with the armor and shield counted (for example 16 with Dex +0 and no shield: Chain Mail 16, plus 2 for a shield). Switch to gold instead of equipment: the number falls to 10 + Dex. (3) Review: no "Method:", no "picks subclass", and no Species column on a PHB species. (4) Review: spells and cantrips each show a description and a cast/range/duration line, and the ancestry feat and origin feat show their text.

## Commit
Branch `phase-4-hybrid-combat`, commit `bc62c37` (code, tests and this report), pushed to origin. PC repo `D:\DnD Meta Game\dnd-meta-game`.

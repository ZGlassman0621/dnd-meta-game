# Report — tooltips-current: every tooltip a player can meet, word for word

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master: the player builds a character in a six-stage creator, then plays sessions with companions, shops, rests and combat. This job makes one document holding every tooltip now in the app, exactly as written, with the page text beside it, so an outside rewrite can work from it. Nothing in the app changes.

Where the live code disagrees with the brief:
1. **11 of the 177 places can't be seen by a player today.** They are in the document and marked; see "Findings".
2. **One item is in neither the brief's count nor the tooltip report:** a box at the bottom of the Conditions panel that shows a condition's text on hover. It is in the document as an uncounted item.

## Verdict

BUILT + GREEN on the builder's run. Zach's run is the gate.

## Files changed

No code, no migrations, no version change. PC repo `E:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`. Built on `2d16dd1` (v1.0.232). **Not yet committed or pushed when this was written:** the session's permission settings blocked the commit-and-push command, so there is no commit hash to give; the hashes below are of the files on the PC.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `docs/pm/tooltips-current/TOOLTIPS.md` | new | 151307 | `c2c5a7c1f289ffccdc7c01b84d86d65f2eab550baa007273e561864feed6b1ab` |
| `docs/pm/tooltips-current/BRIEF.md` | new (the brief, as sent) | 2559 | `b9974366340f596130166e89021fcfcebffe053e6f98def63a49b3fd5b27f481` |
| `docs/pm/reports/tooltips-current-REPORT.md` | new (this file) | — | — |

## What was built (in play)

Nothing changes for the player. The document lists all 177 places, grouped by screen in the order a player meets them. Each has where it is, what it attaches to, when it shows, its exact text, and the page description beside it. Eight appendices hold the texts that fill the changing tooltips: species and variants, glossary marks and where they appear, class facts, subclass choices, ability scores, conditions, time flow, and achievements.

## Method

1. A program parsed every `.jsx` and `.js` file under `client/src` and collected each `?` mark's text and each `title` on a page element. Titles that are panel headings (16 places) were left out.
2. The program copied the tooltip text into the document. What each attaches to, when it shows, and what is beside it came from reading the code around it, not from the screen.
3. Quoted page descriptions were checked by program against the component file. Unquoted ones are my wording.
4. Data-fed texts were rendered from the game's own data modules and the creator's own functions. Ancestry feats came from a copy of the game's database, which matched the code's feat list: 42 of 42 level-1 feats, 0 differences. The live database was not opened.

## Counts per group

| Group | `?` marks | Hover texts | Glossary marks | Total | No player sees |
|---|---|---|---|---|---|
| A Roster | 0 | 2 | 0 | 2 | 0 |
| B1 Creator, Stage 1 | 14 | 3 | 6 | 23 | 1 |
| B2 Creator, Stage 2 | 7 | 0 | 3 | 10 | 1 |
| B3 Creator, Stage 3 | 6 | 0 | 3 | 9 | 2 |
| B4 Creator, Stage 4 | 12 | 0 | 2 | 14 | 1 |
| B5 Creator, Stage 5 | 3 | 1 | 0 | 4 | 1 |
| B6 Creator, Stage 6 | 2 | 0 | 2 | 4 | 1 |
| C Prelude | 0 | 6 | 0 | 6 | 2 |
| D App frame | 0 | 4 | 0 | 4 | 0 |
| E1 Sheet: header, overview, spells | 0 | 11 | 0 | 11 | 0 |
| E2 Sheet: wizard spellbook | 9 | 22 | 0 | 31 | 0 |
| E3 Sheet: inventory | 0 | 6 | 0 | 6 | 0 |
| F Level-up | 0 | 2 | 0 | 2 | 0 |
| G1 Companions | 0 | 7 | 0 | 7 | 0 |
| G2 Party builder | 0 | 8 | 0 | 8 | 0 |
| H NPC generator | 0 | 2 | 0 | 2 | 2 |
| I1 Session setup | 0 | 1 | 0 | 1 | 0 |
| I2 Session screen | 0 | 22 | 0 | 22 | 0 |
| I3 Session panels | 0 | 6 | 0 | 6 | 0 |
| I4 Stats tab | 0 | 4 | 0 | 4 | 0 |
| J Player journal | 0 | 1 | 0 | 1 | 0 |
| **Creator** | **44** | **4** | **16** | **64** | **7** |
| **Everywhere else** | **9** | **104** | **0** | **113** | **4** |
| **All** | **53** | **108** | **16** | **177** | **11** |

These match the brief: 44 kept tooltips, 4 hover texts, 16 glossary places, 113 elsewhere.

## Could not be extracted verbatim

| What | Why | What the document gives instead |
|---|---|---|
| Spell hover texts in the party builder (G2-7, G2-8) | Hundreds; they are the spell list's own descriptions | Template, one example each, and where the text lives |
| AI status pill when the AI is down (D-3) | The words can come from the server at run time | The two texts in the code, and a note |
| Weather, hunger and thirst hovers (I2-12, I2-13, I2-14) | Stored values printed as stored | Template, variables, and an example |
| The creator's offline species list | Shown only if the server can't be reached | Named, not reprinted |

## Differences from the tooltip report's inventory

- **In the report but not in the code:** none. **In the code but not in the report:** none (the Conditions box is not a tooltip attribute).
- **Non-creator text:** all 113 file and line references match, and each text begins as the report's shortened version does. The report cuts texts at about 70 characters and sometimes includes stray code after them (for example `App.jsx:378`). The full texts are new here.
- **Creator text:** 45 of 48 are identical to the report's "After" column. The other three are the species, Mixed Ancestry and variant hovers, which the report describes instead of quoting; their behavior matches.
- **Creator line numbers:** the report gives lines from before that job. The document gives today's.
- **Description verdicts I read differently.** The report says "absent"; the page does say it:

| Tooltip | What the page says |
|---|---|
| `NavigationMenu.jsx:84` (Play locked) | The same sentence, as a link beside it |
| `CommissionsPanel.jsx:193` (cancel) | The button reads "Cancel (forfeit {amount})" |
| `CombatTracker.jsx:94` (out of the fight) | The same words on the chip |
| `InventoryPanel.jsx:235` (equipped by) | The badge prints holder and slot |
| `PartyBuilder.jsx:851, 872, 896, 956, 981` (🔒) | "Fields with a lock icon are from their NPC profile and cannot be changed." |
| `CharacterSheet.jsx:3195, 3204` (spells to transcribe) | The row prints the price, and the line above says the rest |
| `CharacterSheet.jsx:3721, 3797` (bank buttons) | The line below says most of it |
| `CompanionsPage.jsx:148, 157` (party full) | "Party Members: {n} / 12" |
| `CharacterSheet.jsx:3214, 3549, 3560` (book and spell pickers) | Each option prints its price (part of the tooltip) |
| `MetaGameDashboard.jsx:248` (time flow) | The chosen rate's sentence, not the others' |
| `DMSession.jsx:2114` (spell slots) | "(click to use)" and the numbers left |

- **Computing language I read differently.** The report says "no" for `App.jsx:378` (names Ollama and the model), `CharacterSheet.jsx:3286` ("the old all-at-once replacement … spells this sheet cannot price") and `NPCGenerator.jsx:1463` ("hides from extraction").

## Findings

1. **The 11 places no player sees.**
   - No screen leads there: both Prelude arc-preview buttons (C-1, C-2), both NPC generator hovers (H-1, H-2), and the "fixed by the Prelude" chip (B1-4).
   - Nothing triggers it: the Stage 5 write-in (B5-1), since every open package choice has a list today.
   - Glossary marks with nothing to define: B2-7 (invocations), B3-2 (level-1 theme abilities), B3-3 (theme origin feats), B4-7 (Stage 4 traits) and B6-4 (level-1 theme ability on Review). This holds for today's data only.
2. **The six Exhaustion texts are the 2014 rules.** For example level 2 reads "Speed halved." The engine's own note to the DM uses 2024 (Speed down 5 ft per level, `server/data/conditions.js:48-60`). The other 14 condition texts were not checked against the book.
3. **One sentence covers unlike choices.** The path-choice tooltip (B3-6) says "Where you lived this part of your life, or the order you swore to", and also shows on "Military Rank" and "Guild Trade".

## Test results

Full `npm test`, run with the new documents in place:

- **Files: 274/274 green  |  Assertions: 20666 passed, 0 failed**
- `pass    tooltip-rewrite.test.js 0.3s`
- Retried once after a Windows native crash, then passed: blackguard-validator-wiring, creator-next-stage6-commit, mixed-ancestry.
- pass* (crash on exit after every assertion passed): artificer-class, item-3a-world-ids, npc-prompt-handoff, subclass-scanned2, subclass-scanned3, subclass-tier0.
- The assertion total moves by a few between runs: 20668 in an earlier full run today, 20667 in the tooltip-rewrite report. I did not trace which suite varies.
- After this run only this report's own text changed.

No test pins these document paths.

Checks on the document, by program:
- All 177 places in the code appear in the document; 0 missing, 0 extra.
- 123 fixed texts and 54 templates match the code; 0 mismatches.
- 0 quoted page descriptions missing from their source file.

## Cost and usage

Not measurable from inside this session. No subagents, no web requests.

## Not done / still open

- Not checked on screen at :5173; the brief asked for extraction from code.
- Tooltips were not judged against the rewrite standard; that is the rewrite's job.
- **A slip of mine, for the record:** while gathering data I started a full test run by mistake, then stopped it. It used only the test scratch folder, which the next run cleared. The result above is from a later, clean run.

## Decisions made (reversible, for veto)

1. Fixed lists (species, classes, conditions and so on) are printed in full in appendices, beyond the one example the brief asked for. Reversal: delete an appendix.
2. Places no player can reach are kept and marked, not left out. Reversal: delete 11 entries.
3. A tooltip repeated across a list is one entry. Reversal: none needed.
4. The Conditions hover box is listed but not counted. Reversal: one entry.

## Needs Zach's decision

None. Findings 2 and 3 are for the PM to place in the rewrite or a fix brief.

## How to verify

1. Gate: `npm test` from the repo root. `git show --stat` on this commit lists only files under `docs/pm/`.
2. Open `E:\DnD Meta Game\dnd-meta-game\docs\pm\tooltips-current\TOOLTIPS.md`.
3. Spot-check any entry: open its file at its line and compare the text.
4. Optional, at :5173: hover "Edit" on a roster card and compare with A-2; open Stage 4 and tap the `?` beside "Ability scores" and compare with B4-1.

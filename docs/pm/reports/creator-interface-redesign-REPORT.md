# Character creator interface redesign — report (2026-12-10)

## Understanding

This is a solo D&D 2024 game: one human player, with an AI Dungeon Master, AI companions and AI enemies. This job restyles and reflows the character creator to the design Zach chose (`creator-redesign-2026-12-10.html`). It changes no rules, no data and no mechanics. Every field, picker, gray-out and refusal is meant to work as it did before.

Starting point: branch `phase-4-hybrid-combat`, pulled and already up to date at commit `3d5f1d6` ("hide-player-roll: report"), **version 1.0.253**. `main` was not used. The design file's checksum matched the brief (`b948cdec0d61d4ebf5b07fdac1a7f86c`). This job ships as **1.0.254**.

## Verdict

**BUILT + GREEN.** One older problem in Edit mode was found along the way and not fixed (first item under "Needs Zach's decision").

## What you will see

The creator is now dark, with a parchment Review page. A bar across the top shows the character so far, seven sections (Origin, Class, Past, Abilities, Spells, Gear & Story, Review) and "Save and exit". The bottom button names where it goes next ("Next: Homeland").

Screenshots are in `docs/pm/creator-interface-redesign/screenshots/`.

| # | Section | What is on screen, against the design | Screenshot |
|---|---|---|---|
| 1 | Origin | Three columns: your decisions on the left, one question in the middle (species, variant, homeland, name and face, ancestry feat, and origin feat for Humans), the character so far on a parchment panel at right. Species are tiles; unavailable ones are grayed under "Coming soon". | `1-origin.png` |
| 2 | Class | Classes as tiles, three grayed under "Coming soon". The chosen class gets a panel with hit die, primary ability and subclass level. Fighting styles are cards with their full rules. | `2-class.png` |
| 3 | Past | Themes as tiles. Pin one and pick another to compare them side by side. | `3-past.png` |
| 4 | Abilities | Two tabs. Scores: one card per ability with plus and minus buttons and the bonuses it includes. Skills: skill cards. | `4a-abilities.png`, `4b-skills.png` |
| 5 | Spells | Search box, school filter, a tray of chosen spells you can remove from, and spell cards in a scrolling list. | `5-spells.png` |
| 6 | Gear & Story | Three tabs: equipment (two cards: kit or coin), outlook and appearance, and the story, one question at a time. | `6a-gear.png`, `6b-story.png` |
| 7 | Review | Parchment page: what is still needed in a dark box at top with "Go to" buttons, six score tiles, a grid of summaries, and gear, appearance and story folded underneath. | `7-review.png` |

## Field-by-field checklist (nothing dropped)

| Section | Field or picker | Kept | Where / how now |
|---|---|---|---|
| Origin | Species, including grayed "coming soon" species | ✅ | Tiles |
| Origin | Mixed Ancestry (parents, traits, power budget, give up theme feat) | ✅ | Species view |
| Origin | Extra language, size, other choices your species gives | ✅ | Species and variant views |
| Origin | Variant | ✅ | Cards (Mixed Ancestry has none, so no variant view) |
| Origin | Where are you from, including "Another setting" | ✅ | Cards instead of dropdown |
| Origin | Region, and how you arrived | ✅ | Homeland view |
| Origin | First name, last name, nickname, gender, portrait | ✅ | Name and face view |
| Origin | Ancestry feat and its sub-choices, "Let fate choose" | ✅ | Ancestry feat view |
| Origin | Human origin feat and its sub-choices, with the theme's feat grayed | ✅ | Cards instead of dropdown |
| Class | Class, including grayed classes | ✅ | Tiles instead of dropdown |
| Class | Subclass, god, subclass choices, warlock invocations and pact | ✅ | Unchanged controls |
| Class | Cantrips | ✅ | Cards |
| Class | Fighting style | ✅ | Cards instead of dropdown |
| Past | Theme | ✅ | Tiles instead of dropdown |
| Past | Theme sub-choices (for example rank and service status) | ✅ | Tiles instead of dropdowns |
| Past | Theme origin feat choices (instruments, skills, tools, spells) | ✅ | Below the theme |
| Past | Full theme preview, levels 1, 5, 11, 17 | ✅ | Fold inside the theme panel |
| Abilities | Point Buy / Standard Array / Manual, point costs | ✅ | Costs are in a fold |
| Abilities | Six scores, species and feat ability choices, over-cap warnings | ✅ | Ability cards |
| Abilities | Theme skills, class skills, species grants, feat grants, full summary | ✅ | Skills tab |
| Spells | Known spells, spellbook, prepared spells, pick limits, grayed when full | ✅ | Spells section |
| Gear | Equipment or gold, and the picks inside a package | ✅ | Two cards |
| Outlook | Alignment, faith, lifestyle | ✅ | Alignment and lifestyle are tiles; faith stays a dropdown |
| Appearance (required) | Age, height, weight, **Build**, eyes, hair, skin | ✅ | Appearance grid, still required |
| Story | Personality traits, ideals, bonds, flaws, backstory (with written starters) | ✅ | One question at a time |
| Story | **Organizations, Allies, Enemies, Other notes** | ✅ | One question at a time |
| Review | Who is this, ability scores, your numbers, species traits, languages and proficiencies, spells, features, equipment and gold, story | ✅ | Grid, last two folded |

As a mechanical cross-check, the list of saved values each creator screen reads was compared before and after: none was removed.

No player text is cut off: story boxes are tall text areas and Review shows written text in full.

## Where the design and the live creator disagreed

Live content wins; the design governs presentation.

| Design | Live creator | What was done |
|---|---|---|
| Seven sections | Six stages | Abilities and Spells are two sections over one stage. Saving still happens at the same moments. |
| Trait text written for Dwarf only, placeholders elsewhere | Real text for every species | Live text. |
| "18 more species coming later" folded away | Grayed species always visible | Kept visible (brief: grayed options are never hidden). |
| Leaves out region, arrival, gender, extra language, size, Mixed Ancestry details, subclass, god, invocations, package picks, derived numbers | All present | All kept, styled to match. |
| Mixed Ancestry as a checkbox | A toggle button | Kept the button. |
| "Classes still to come: Blackguard, Magus, Scholar" line | That line was removed by an earlier ruling | Not brought back; the three show as grayed tiles. |
| Hit die, primary ability and subclass level printed on the class panel | An earlier ruling put these only in the "?" tooltip | Followed the design; the tooltip is still there. **Can be vetoed.** |
| Faith and appearance as typing boxes | Dropdown and ready-made choices | Kept live controls. |
| Story as one blank text box per question | Written starters plus "write your own" | Kept starters, shown one question at a time. |
| Spells as search, filter and tray | Spells grouped by school in folds | Followed the design. |
| One create button on Review | Review button plus a bottom "Continue" | One button on Review. |
| "Pin to compare" themes | Did not exist | Added. It is on-screen only and saves nothing. |
| Shorter Review | Includes a full ability score breakdown | All live sections kept. |

## Test results

58 test files that cover the creator, spells and class rules: **all green** on the final code. The client builds (only the usual large-file warning).

Counts for the main creator files: stage1-origin 207/207, stage1-mixed-ancestry 121/121, stage4 654/654, stage5 176/176, stage5-validation 188/188, stage6-commit 375/375, gaps-batch 642/642, spellbook-client-sheet 436/436, story-starters 144/144, polish 64/64, polish-round-2 97/97, unhook 88/88, gray-out-client 35/35. The stage2, stage3, stage6, round-3, test-notes client and tooltip files print pass without a count. The full test set was not run (brief: touched suites only).

**11 test files were edited** because they checked for the old markup (dropdowns, the old step bar, a score table). They now check the same behaviour on the new tiles and cards. One assertion in stage5 and one in stage6 checked an unused leftover note that was deleted, so stage5 went from 177 to 176. The edited files are marked in the file list below.

Checked by hand in a real browser, on a throwaway database:
- A Dwarf Wizard built from start to finish and saved as an Active character.
- Human origin feat, Mixed Ancestry, Fighter fighting styles, the spell tray, theme comparison, and the server refusing too few prepared spells.
- Phone width (390 pixels): no sideways scrolling on the screens tried.
- No browser errors.

## Cost and usage

Not measurable from this session.

## Not done / still open

- **Some wording now points at the wrong place.** Messages still say "Stage 1", "Stage 5" and so on, but the new sections have no numbers. A few lines say "on this page" or "your ancestry feat below" about things that now have their own view. Left as written, since live content wins.
- **Build notes are in the fighting style data** (text like "(prompt-only: needs item …)" in `server/data/featRegistry.js`). The creator now hides them on screen; the data is unchanged. Other screens that read the same data were not checked.
- The character list shows "-1 days ago" for a character made today. Outside this job; not changed.

## Decisions made inside latitude (for Zach's veto)

| Decision | Cost to reverse |
|---|---|
| Class facts shown on the class panel, as the design has them | A few lines |
| Build notes hidden from fighting style text on screen | One line |
| "Pin to compare" added on Past, as the design has it | Small |
| Faith stays a dropdown while alignment and lifestyle became tiles | Small |
| Mixed Ancestry skips the variant view, which would be empty | One line |
| Dark style applies to the creator only, not the character list or Prelude | Not needed unless you want it wider |

## Needs Zach's decision

1. **Edit mode cannot save without re-entering things (older problem).** Open Edit on a finished character, go to Review, and it says ability scores and starting gear are missing (and languages, until you open Abilities). "Save changes" stays gray until they are filled in again. The old creator does exactly the same with the same character, so the redesign did not cause it. It is a data-loading fix, which this job was told not to make. Recommended: a separate job.
2. **Fix the "Stage N" and "below" wording?** Recommended: yes, a small text-only job.

## Verification evidence

- Repo: `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`. The code commit is the one titled "creator-interface-redesign: restyle and reflow the character creator (1.0.254)"; this report is committed after it.

To see it:
1. In `D:\DnD Meta Game\dnd-meta-game`, run `git pull`, then `npm run dev`.
2. Open http://localhost:5173 and click **Create New Character**.
3. Pick **Dwarf**, then use the **Next** button through each section. Pick **Wizard** to see the Spells section.
4. On **Past**, pick Soldier, press **Pin Soldier**, then pick Sage.
5. On **Review**, use a **Go to** button, fill what is missing, and press **Create character**.

### Files changed (size in bytes, SHA-256 of the file on the PC)

| File | New/edited | Size | SHA-256 |
|---|---|---|---|
| `client/index.html` | edited | 1126 | `28e87e1b52ef9462cb2a8517d1fa848f0ebc7d6e963267a9150bc6abfe6869a3` |
| `client/package.json` | edited | 427 | `39fa8a65fc2eb3fffc5c83dcfae9132b3d02d3b3afadd8756316a013c50cf5be` |
| `client/src/components/creator-next/CreatorChrome.jsx` | new | 9553 | `29013f915946b5ccd315759110b20888447d6cef9389428c70f11b583ac7bbd7` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 25281 | `cae4e9a4945aa6a0f1ec124aa3b2647e0232fcffa8c2b9d2416414a32578d4e2` |
| `client/src/components/creator-next/SpellPickRow.jsx` | edited | 1684 | `fadbd80a4cb0c6ea239bd55e95ba73be0727d739fc6a0a96284dc55e42247e42` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 81320 | `468f4e908f4265226803a5fb219354f3c92e9cc908aeb5207c34a940e9394b87` |
| `client/src/components/creator-next/Stage2ClassCalling.jsx` | edited | 43140 | `e41bfee89e17ca28f6ea0d488cff1ebcf977497df41b9eceb5f9b52493cec69e` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | edited | 37205 | `380da2dd821dac1c4ed2160d5a065090d8ff7513c2911fe164b79e2d29843565` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 73788 | `da473038ec3bf5bb7804a7c564273bdc34fcfadb7db06f8d00ba1ce725eec7d7` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 57295 | `678bd25026d6a17533ac82fa11b87cc7d0d0217c9f5f5c3e817edef2a6f5f478` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 55704 | `f450ad1f26a04ae1ca5866c14dd86b5b51c23648795376b158668932d0345368` |
| `client/src/components/creator-next/Tooltip.jsx` | edited | 2344 | `68a457e617eabc70e578b6973e491daab4867e0e92395931c15d878b9e870e99` |
| `client/src/main.jsx` | edited | 645 | `9fba82703baeff983572795769cba325d04081d04707a485b752a2a1801bd117` |
| `client/src/styles/creator-redesign.css` | new | 19561 | `59e50e9adf57d3c3adeb89a9fd7a4d4d9202dbae698a2bb55689986ec8538328` |
| `docs/pm/creator-interface-redesign/BRIEF.md` | new | 1997 | `44e0b64217891c8a00c0f1109824be5cfc3dcc849feaaed29673dd43098a019c` |
| `docs/pm/creator-interface-redesign/screenshots/1-origin.png` | new | 201925 | `ea93dcde1156bd8a15aade37e2c12a727a3e912f9369aacc3cff9f4ae7b3336a` |
| `docs/pm/creator-interface-redesign/screenshots/2-class.png` | new | 238568 | `c2987751aac7af61b2a381b3254b0f877d2c0fc2dadabf60806aaa0ab9c4e4ee` |
| `docs/pm/creator-interface-redesign/screenshots/3-past.png` | new | 402625 | `c302a6579f83123523208fba949300e8d275c4ea1ac315b2b4361eb2c085effc` |
| `docs/pm/creator-interface-redesign/screenshots/4a-abilities.png` | new | 102695 | `a90ca1160253738ffed062daec73313f5c2a893df4910a6b2988af8eb6e0770e` |
| `docs/pm/creator-interface-redesign/screenshots/4b-skills.png` | new | 167407 | `4613d73829fdd2b267b60d1d523ebbfcbd661c02d47278b31eca99bfa2763ed8` |
| `docs/pm/creator-interface-redesign/screenshots/5-spells.png` | new | 217694 | `4f3dd36f6daa440072f9b3161d7673a492e8a72d92bc3c72bec0a4c763ca3f51` |
| `docs/pm/creator-interface-redesign/screenshots/6a-gear.png` | new | 119960 | `f10464e86b6dfb762afc4f3c0774dffa44b6035ed8af0af8756174d148010815` |
| `docs/pm/creator-interface-redesign/screenshots/6b-story.png` | new | 228558 | `54c88de21de9b21e842e10922af68c4963c11a8111bddbfdb786790688f83b35` |
| `docs/pm/creator-interface-redesign/screenshots/7-review.png` | new | 284766 | `fa45c527a277c11c6de91db2d43167c725f9dc881cd024ed88c4e70c01c49cbe` |
| `package.json` | edited | 1710 | `2bd516f779b6e01ec06479efec828044b1c4e9b6085c097d3ee419e447121e3e` |
| `tests/creator-next-stage3.test.js` | edited | 48128 | `895aba351695aa76abd78b09d0cb4d7c33d56a3e2f073a1eb54f943fdd6346cc` |
| `tests/creator-next-stage4.test.js` | edited | 94583 | `17f275f21a91c02da713e57a77437cb17ef5721e098e0e7bdae436ec33c6ac0c` |
| `tests/creator-next-stage5.test.js` | edited | 44268 | `f4b3bc453fad6f8a59d626a987e8f281cd23e98bd37ea6375a3f8bf0d594589b` |
| `tests/creator-next-stage6.test.js` | edited | 91324 | `415e3b94f822f94d8a0b57255f47159a8ac49a090f91e1a72486832786fc4339` |
| `tests/creator-polish-round-2.test.js` | edited | 25968 | `bd451e4bd9fea3a8c8bf2583c230839a8a3c630a99b241a1567c5e2f84a3c536` |
| `tests/creator-polish.test.js` | edited | 12221 | `f0b560057b0d504f4abad9e104e0c813cf2c2ae42a75ba92d0ed285b27259661` |
| `tests/creator-round-3.test.js` | edited | 13716 | `9da5cb36f97193bac74ae8e052a3ae56d790d44d5f4f9d5590aab5dc2f84cf5c` |
| `tests/creator-test-notes-1-client.test.js` | edited | 21494 | `2c22d9a20bcec84e58c081d3df68b4bd662d0d03c3a8883f676d7f5cfbd2bae6` |
| `tests/creator-test-notes-2-client.test.js` | edited | 38420 | `dfbb26957b6c3a608797a71208534db9e595c1e645ab81acb55431634aab6de9` |
| `tests/gray-out-client.test.js` | edited | 33913 | `4012be6bf3aafd549e0dca296ef01885131e6705301a9db0b1dce4eaf826c80e` |
| `tests/tooltip-rewrite.test.js` | edited | 18359 | `7b2e235ee93195570e5e541ba4091ddb65bac253e8b34308ce518603adaf758b` |

# Report — creator-polish: the creator explains itself, and a new character can always be finished

## Understanding

DnD Meta Game is a solo, AI-run D&D campaign. A player builds a character in a six-stage creator, then plays with an AI Dungeon Master. This job is the polish pass from Zach's final browser test (2026-12-01, v1.0.238). It has one blocker: saving a new character fails on a language rule, because Common is required but never granted. The other seven items are presentation. Each choice should be described under its own heading. Pickers should show available options first, then "coming soon" ones, each alphabetical. Ancestry feats and Past and Path picks should be visible, comparable lists. Typing a score should work naturally.

I found no contradiction between the brief and the live build. Three things differ from what the brief assumed:

- **The Common error was not a missing-data bug.** Every species entry already lists Common. The check is on the language list the creator sends. I made Common an automatic grant in the client, the server and the validator, so every path is covered.
- **Past and Path's "pick limit 3" belongs to three origin feats** (Skilled, Musician, Crafter), not the theme list. I applied the limit and gray-out there.
- **The Skilled picker offered two entries the server would refuse.** "Gaming Set" and "Musical Instrument" are not valid stored names. Sub-choices were therefore a real bug fix as well as a presentation item. See "What was built", item 7.

This checkout is the Mac copy. The handoff says the PC is the only working copy. I pulled `phase-4-hybrid-combat` (clean pull, HEAD `b6a187d`) and built here. Nothing is committed or pushed. See "Needs Zach's decision".

## Verdict

**BUILT + GREEN** on the targeted suites and the client build. Zach's full gate and the :5173 checks are not yet run. I did not run the full `npm test`, per the brief.

## Files changed

Sizes are in bytes. All files are on the Mac checkout, uncommitted.

**New**

| File | Size | SHA-256 |
|---|---|---|
| `client/src/components/creator-next/OptionCardList.jsx` | 2543 | `f0a6e887dece8cf248f4039855d3a59154083ed7ad76a48f01ee5a6608d4a1c2` |
| `client/src/components/creator-next/manualScore.js` | 1200 | `7f9211c97b652f5395257ca17ebcbc0a61acc0b6ed68d42a65d1f08c10a1b40a` |
| `client/src/components/creator-next/spellOut.js` | 2821 | `88456e13a4a617d6927c93b0e3eb44a908d1c14722c481d23b9549328eb53654` |
| `tests/creator-polish.test.js` | 11820 | `cd3250dab7eb6ae222128ef6700b1edb7b48cd15e778ea61655c06468d73cd8a` |
| `docs/pm/creator-polish/BRIEF.md` | — | — |

**Edited**

| File | Size | SHA-256 |
|---|---|---|
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 75638 | `070dfcd5ffb8ad18ba2807a0b400fce3fe3dbda0be0ab5a03298641e04cf3353` |
| `client/src/components/creator-next/Stage2ClassCalling.jsx` | 41922 | `35ec1a20a07f95b7a7fdf91d3f4b3dc41fd1970e08365fad056baea56de95094` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | 35085 | `ec577f189e04329de0687220ea4e2e418e454955eb847940f137aea352afe8b5` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | 69369 | `d0b0b996a61ab4bed5a976f225367de13103e2344e15adb3b119bc609487f54c` |
| `client/src/components/creator-next/choiceOptions.js` | 12938 | `c132510715122fa984193c06a4355112cd2f91234e8539972869abc862b2ddad` |
| `client/src/data/spellCatalog.generated.json` | 475738 | `74b900978d58d512737ec04d91652a34454eb84541dfd64f66f96563baa4823f` |
| `server/data/spellCatalogData.js` | 359117 | `b91390fbdb257e2323c9d67c5cb620e2bbd6306ad192736af0a991c6e59925cd` |
| `server/routes/character.js` | 459152 | `8ea3c30e80450be509dd0e95750f9fa3beeb2dbada6126d7765c3187f2bf9523` |
| `tests/creator-next-stage1-origin.test.js` | 20678 | `3d4abd86424eeb357839e85b08402e19bb30d18b3713acd8c4ad6b484873ffe3` |
| `tests/creator-next-stage3.test.js` | 48038 | `bead35cbb9cac3c0a6f2f7b4f110e25b3602c92796a2982326eacb189eaf5652` |
| `tests/creator-next-stage4.test.js` | 92482 | `9bf145cafa65f606101141603cefbbd90a7a10ae007ee02bf3f072bebbec2d1d` |
| `tests/creator-round-3.test.js` | 12748 | `85591244636355712eab6a57878ca92564c68ba6892c5034366b6a4bc263515f` |
| `tests/creator-test-notes-1-client.test.js` | 21395 | `fec4719343e7fbb14769e34ba0ecf6367c49c51c88d709486025491f29657b94` |
| `tests/creator-test-notes-2-client.test.js` | 38078 | `8016ffb60f55b011b6ae24f65f6995d19fe42f07265feb64b089a09310b8c68c` |
| `tests/creator-test-notes-2-server.test.js` | 37398 | `d4b015956c5672035a97bfb05778c33b15bc0c74e8c835817eef8a0a0985fbfd` |
| `tests/tooltip-rewrite.test.js` | 17627 | `1311df9f0db3d9f5aa74ce3019500110a8ffdbf13be59627a9f27812790606b1` |

**Slug collision:** `docs/pm/reports/creator-polish-REPORT.md` already held the report of an earlier job with the same slug (2026-11-14, v1.0.198, no brief). I overwrote it in the working tree before noticing. Its content is intact in git history (commit `66f794f`) and is restored byte-for-byte at `docs/pm/reports/creator-polish-2026-11-14-REPORT.md`. Whether to keep that rename is Zach's or the PM's call; see "Needs Zach's decision".

No migrations. No version bump: the brief did not call for one, and the handoff ties bumps to phase boundaries.

**Not mine, left alone:** `package-lock.json` shows modified and an untracked `dnd-meta-game/` folder sits in the repo root. Both were there before I started.

## What was built (in play)

1. **Species.** Two lists. Species a player can be come first, alphabetical. A "Coming soon" list follows, alphabetical, grayed as before.
2. **Mixed Ancestry wording.**
   - "Heal Prof. Bonus number d4s once per long rest" now reads "Heal a number of d4s equal to your proficiency bonus, once per long rest."
   - Other shorthand is spelled out wherever players see it: Prof, lvl, AOE, Adv, temp HP, HP, ft, min, 1/SR and 1/LR, vs, and Dex/Con/Int/Wis/Cha. This covers mixed-ancestry traits, species and variant traits, ancestry feats, and theme-ability text on Stage 3.
   - "Forgo the theme origin feat for +4 power budget" now has an always-visible explanation. The theme is chosen in Stage 3 (Past and Path) and normally grants an origin feat, a small starting talent such as Alert or Tough. Giving it up gives 4 more power, so 11 instead of 7.
3. **Size.** The description under Size says what is true. Size is descriptive today: it is stored and told to the Dungeon Master, who uses it when the story calls for it (a crawlspace, a doorway, a mount). It changes no sheet number.
4. **Descriptions under headings.** 20 heading-describing tooltips moved to a line directly under their heading. Rule-explaining tooltips stay. The full list is below.
5. **Ancestry feats.** Every feat is visible at once with its name and description, as a selectable list.
   - **Let fate choose** picks one at random and selects it. A note reads "Chosen by fate: X. Roll again, or pick another below." The button becomes **Roll again**, which draws a different feat when there is more than one.
   - Clicking any feat by hand replaces the random pick. Nothing is committed until Review.
   - Feat sub-choices (a skill, language or tool) are now visible lists. Each option carries its existing text from the skill, language or tool descriptions. Options the character already holds stay grayed, not hidden. No rules text was written.
6. **Class and Calling.** The class picker has two groups: "Available", then "Coming soon" (Magus, Blackguard, Scholar, Warrior of Waves, disabled), each alphabetical.
7. **Past and Path.**
   - Skilled, Musician and Crafter now use visible, alphabetical, described lists.
   - **Skilled has a Skills section and a Tools section**, with a shared 3-pick limit.
   - **Gaming Set** and **Musical Instrument** are family rows. Clicking one opens its variants: four games and ten instruments. The stored pick is the specific one.
   - At 3 picks every other option is grayed, not hidden. Picked options stay clickable, so the player can swap.
8. **Abilities, Skills, and Spells.**
   - **Common is granted to every character.** It appears first on the language list on Stage 4 and the sheet. The "must include the species language (Common)" error cannot occur any more.
   - **Manual scores** accept natural typing. "11" now lands as 11. Out-of-range entries are clamped to 3–18 when the player leaves the box.
   - **"Final lists"** is now "What your character knows and can do", with a line saying it covers every skill, tool and language, each named once.
   - **The Scholar note is gone.** Searching the spell catalog found one sibling, a builder note on a spell about a "withered limb" ("the build step must re-read the source PDF…"). It is removed too. Both catalog copies were edited, and the JSON still parses.

### Tooltips: moved, kept, removed

**Moved to a descriptor line under the heading (20):**
- Stage 1: Species, Mixed Ancestry, Extra language, Size, Versatile feat, Variant, Where are you from?, Region, Gender, Ancestry feat, feat sub-choice heading.
- Stage 2: Class, Subclass, God, Eldritch Invocation, Fighting style.
- Stage 3: the two Past and Path choice headings (rank, trade, home and the like).
- Stage 4: Spells, and the old "Final lists" tooltip.

**Kept (they explain rules or gameplay):**
- Stage 1: versatile feat "must be different" rule; spell ability sets attack bonus and save DC; granted cantrips and trade rule.
- Stage 3: the two signature skills rule; starting-gold rule; spell ability; cantrips.
- Stage 4: score limits 3–18; score generation methods; "+1 to different abilities"; duplicate proficiency; class-skill dedup; class-skill overflow; granted spells never count; spellbook rules.
- Stage 5: the three package tips, which state rules.
- All glossary tips (damage types and weapon properties).

**Removed outright:** none. Every removal is a move.

**Banned-phrase sweep:** green. See test results for how it was run on this machine.

## Test results

All counts are from `npm test <substring>` on the Mac copy against the throwaway DB.

| Run | Files | Assertions |
|---|---|---|
| `creator` (all 22 creator-named suites) | 22/22 green | 2852 passed, 0 failed |
| `creator-next-stage4` (touched) | 1/1 green | 643 passed, 0 failed |
| `creator-polish` (new) | 1/1 green | 64 passed, 0 failed |
| `creator-test-notes` (touched) | 8/8 green | 339 passed, 0 failed |
| `stage` (stage1–6 suites) | 10/10 green | 1707 passed, 0 failed |
| `character`, `commit`, `review`, `unhook`, `story-starters`, `level-up` | all green | 115, 370, 22, 88, 144, 64 passed |
| `spell` (catalog files touched) | 12/12 green | 1989 passed, 0 failed |
| `mixed`, `species`, `origin`, `feat`, `wizard-validator` | all green | 121, 127, 208, 805, 87 passed |
| `cd client && npx vite build` | built, no errors | — |

New coverage includes:
- **Common grant (Stage 4 suite, group m):** the validator accepts a list without Common; POST stores `['Common','Dwarvish']`; a draft POST stores `['Common']`; PUT stores Common first; the dwarf species language is still required.
- **Typing path (group n):** "1" does not change the score, "11" lands as 11, "1" on blur settles to 3, "25" to 18.
- **Server-accepts-it test:** every pick the Past and Path screen can store (artisan tools, kits, the four gaming sets, the ten instruments) is checked against the server's frozen tool list, and the generic family names are confirmed not storable.

**Tests changed on purpose.** Each pinned the old behavior this job replaces:
- `tooltip-rewrite` — inventory counts: Stage 1 tips 14→3, Stage 2 7→2, Stage 3 6→4, Stage 4 12→10, plus the new file.
- `creator-next-stage1-origin`, `creator-next-stage3`, `creator-test-notes-1-client`, `creator-test-notes-2-client`, `creator-round-3` — source pins for the species list, Skilled picker, class gray-out wording, Size text, feat placeholder, and skills now carrying descriptions.
- `creator-test-notes-2-server` — one test asserted the validator refuses a human list missing Common. Under the new ruling that refusal cannot happen, so the assertion now says so.

**Environment caveat, not caused by this job.** `tests/tooltip-rewrite.test.js` fails on this Mac at its "bundle builds" step, so it reports 0 assertions. The test launches esbuild through `node`, and the Mac install's `esbuild` is a native binary. It fails identically with my changes stashed. To check the sweep here I ran a temporary copy that launches the binary directly, then deleted the copy. That copy passed: exit 0, covering the inventory, the banned-phrase sweep and the no-repeated-text checks. The runner cannot show a count for that file because its footer format differs. It should run normally on the PC.

I did not run the full suite. The known failures in `integration.test.js` are untouched.

## Not done / still open

- **No browser check on :5173.** I built and tested the code but did not open the app. The gate steps are below.
- **No commit or push.** See "Needs Zach's decision".
- **Cost and usage:** I cannot measure this session's cost or the remaining $30 cap from inside the session. Unverified.
- **The theme picker on Past and Path** is still a dropdown. It is alphabetical already; see decision 2.
- **Stage 1 still shows the selected feat's description below the list.** This is deliberate, because the rules glossary tip hangs off it. See decision 7.

## Decisions made (reversible, for veto)

1. **Class list uses two dropdown groups (Available / Coming soon), not chips.** The class picker is a dropdown with a long dependent form below it. Reversal: one edit in `Stage2ClassCalling.jsx`; cheap.
2. **Theme picker stays an alphabetical dropdown.** The brief said "same presentation family as species". Themes are described by a preview card once chosen, so I did not convert them. The capped feat pickers did get the card style. Reversal: moderate, a new theme card list.
3. **Randomize** is a client-side random pick among the feats the species allows. It is shown as an ordinary selection tagged "Chosen by fate" and is not saved as a separate fact; Review and save see only the feat. Reversal: cheap. If you want the "chosen by fate" fact stored on the character, that needs a server field and is a new job.
4. **Manual entry = free typing, with clamping only on leaving the field.** A value already inside 3–18 applies as soon as it is typed, so totals stay live. Dropdowns 3–18 would be a small swap. Reversal: cheap.
5. **Abbreviations are spelled out at display time**, not by editing the data. The mixed-ancestry data file is documented as transcribed exactly from its source, so I left it alone. AC and DC are left as written, since they are the game's own words. Reversal: cheap, one helper.
6. **Common is granted in three places:**
   - the creator's derived language list;
   - the server, before validation and at storage, on create, save and commit;
   - inside the validator, so no path can raise the error.
   The requirement is kept, as ruled. Reversal: removing the grant means restoring one validator line and the old test.
7. **The selected feat's description still shows below the list, with its glossary tip.** It is partly duplicate text. Reversal: cheap.
8. **"What your character knows and can do"** replaces "Final lists". Cheap to change.
9. **Gaming sets** are shown with the four names the sheet and server use: Dice Set, Dragonchess Set, Playing Card Set, Three-Dragon Ante Set. The creator's equipment data calls them Dice, Dragonchess, Playing Cards and Three-Dragon Ante. I mapped between them in `Stage3PastPath.jsx`. This is a naming fix, not a rules change.
10. **Sibling fix:** the second internal note ("withered limb") was removed along with the Scholar note.
11. **The old Size tooltip claimed squeezing and grappling effects.** The engine has none for player size, so that text is gone. If you want Size to do something, that is a mechanics job.

## Needs Zach's decision

1. **Commit and push?** The handoff says Claude Code pushes to GitHub, but this checkout is the Mac copy, and the handoff says the PC is the only working copy. Should I commit these changes on `phase-4-hybrid-combat` and push from here, or should they move to the PC first? I checked that the branch pulled clean and the working tree holds only this job's files, plus the two pre-existing items noted above. I have not committed anything.

2. **Report slug collision.** The brief names this report `creator-polish-REPORT.md`, but that name held an earlier job's report. The earlier report is saved as `creator-polish-2026-11-14-REPORT.md`. Should this job's report keep the plain name, or should the PM give this brief a distinct slug (for example `creator-polish-2`)? I checked that the earlier report's content is unchanged against git. Nothing else is unclear.

No other questions need Zach.

## How to verify

**Gate:** run the full `npm test` on the PC. Expect the known `integration.test.js` failures only. `tooltip-rewrite` should run normally there.

**:5173 steps** (`npm run dev`, then open the creator):

1. **Stage 1 species:** available species first, alphabetical, then a "Coming soon" label with the grayed ones, alphabetical.
2. **Mixed Ancestry:**
   - Pick two parents. Traits read "…a number of times equal to your proficiency bonus…", with no "Prof." anywhere.
   - The forgo-feat line explains the Stage 3 origin feat and the 7 versus 11 budget.
3. **Size:** a species with a size choice shows the new description under the heading.
4. **Headings:** Where are you from?, Region, Gender, Variant, Extra language and Ancestry feat each have their description directly under them, with no "?" button on those headings.
5. **Ancestry feat:**
   - The feats are listed with descriptions.
   - Click **Let fate choose**: a feat is selected and tagged "Chosen by fate".
   - Click **Roll again**: a different feat appears.
   - Click any feat: the tag clears.
   - Pick Relentless Drive or a language feat: each skill or language option shows its description.
6. **Stage 2:** the class dropdown has "Available" and "Coming soon" groups. Magus, Blackguard, Scholar and Warrior of Waves are disabled.
7. **Stage 3 — Skilled theme** (for example a Sage or Scholar-type theme with Skilled):
   - Skills and Tools are separate sections, alphabetical.
   - Click **Musical Instrument**: ten instruments appear. Pick one and it is stored by name.
   - Pick three: everything else grays and shows "all picks made". Unpick one and the rest return.
   - Use an Entertainer or Guild Artisan-type theme for the Musician and Crafter versions.
8. **Stage 4:**
   - Choose Manual and type 11 into a score. It stays 11. Type 1 and click out: it becomes 3.
   - The languages line shows Common first. The block heading reads "What your character knows and can do".
   - Spells: open a spell list and look for the Scholar note. It should be gone.
9. **Finish a character end to end.** No language error appears, and Common shows on the sheet.

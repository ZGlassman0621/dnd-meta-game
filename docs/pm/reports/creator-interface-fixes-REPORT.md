# Creator interface fixes — report (2026-12-10)

Brief: `docs/pm/creator-interface-fixes/BRIEF.md`.
Design: `creator-redesign-2026-12-10.html`.
Screenshots: `docs/pm/creator-interface-fixes/screenshots/`.

**Started from:** `phase-4-hybrid-combat` at `6244551`, version **1.0.254**, already up to date with origin after fetch and pull. `main` was not used.
**Shipped as:** version **1.0.255**.

## Verdict

Every item in the brief is built. The 71 test files touching the changed code pass, the client builds, and I walked the creator in a real browser against a throwaway database, including creating a Soldier character from start to finish.

Four choices need your eye; they are under "Decisions for veto".

## Brief items, one by one

### Global

| # | Item | Status | What you will see |
|---|---|---|---|
| 1 | Review matches the dark theme | Done | Review uses the same colours as every other screen, in dark and in light. |
| 2 | Compact blocker banner replaces the "Still needed" wall | Done | "N things left before you can create", one short paragraph, and a "Go to …" link for each screen. The seven appearance fields read as one sentence. |
| 3 | No "Stage N" anywhere player-facing | Done | Screen names throughout, including two server error messages and two data strings. The only "Stage N" text left in the app is quest and world-event progress, which is unrelated. |
| 4 | Origin/Class: no duplicated title and helper subheading | Done | Each page has its heading and one line. The second headings on Species, Variant, Homeland, Ancestry feat, Origin feat and Class are gone. |
| 5 | Origin: no per-step "Still needed before Review" lines | Done | Removed. A message still appears when something actually stops you going on. |
| 6 | Gear & Story is one screen, not three tabs | Done | Equipment, outlook and appearance, and story on one scrolling page. See veto item 3. |
| 7 | "Needed before your character is created" said once at most | Done | Once, above the seven fields. |
| 8 | Light/dark toggle using the design's tokens | Done | "Light mode" / "Dark mode" button in the creator header. The choice is remembered in the browser. See veto item 4. |

### Origin

| # | Item | Status | What you will see |
|---|---|---|---|
| 9 | 18 coming-later species folded into one line | Done | "18 more species coming later" opens to show all 18, disabled. |
| 10 | Mixed Ancestry is a checkbox | Done | "Mixed Ancestry: draw from two peoples". Its explanation shows only when ticked. |
| 11 | Selected species detail sits beside the tiles | Done | Tiles on the left, name, size, speed, description, languages and traits on the right. On a narrow window the detail drops below. |
| 12 | Portrait is "Add a portrait (optional)" | Done | A dashed button; no raw file input. |
| 13 | First-name copy matches the design, no "Required." | Done | "Only a first name is needed to keep going." |
| 14 | Gender options per design | Done | A plain text box, as the design draws it. See veto item 2. |
| 15 | Extra "Let fate choose" removed | Done | Gone from Ancestry feat. |

### Class

| # | Item | Status | What you will see |
|---|---|---|---|
| 16 | Fighting-style cards: equal row heights, no orphan | Done | Two per row, all rows the same height (measured: every row 157 px). With an odd number, the last card takes the full row. |
| 17 | "Chosen" mark on selected cards; summary line removed | Done | Gold "Chosen" at the top right. It also appears on feat, homeland, variant, cantrip and gear cards. |
| 18 | "Saved so far: — · Dwarf" header fixed | Done | The line is gone; the header reads "New character · Dwarf", as designed. |
| 19 | Cantrip/spell grids get the scroll box | Done | Class cantrips, Magic Initiate cantrips and the spell lists. |

### Past

| # | Item | Status | What you will see |
|---|---|---|---|
| 20 | Military Rank and Active Duty removed from this screen | Done | Moved to Gear & Story, shown only for Soldier. See veto item 1. |
| 21 | Sage spell-list picker moved to the design's place | Done | Inside the theme panel, under Origin feat: "Your theme sets the spell list: Wizard." Same for Acolyte and Outlander. |
| 22 | Intro shortened | Done | "A theme is a fixed package. Pick one, or pin one and compare it against another." |

### Abilities / Skills / Spells

| # | Item | Status | What you will see |
|---|---|---|---|
| 23 | Skills tab rebuilt per design | Done | "Choose two class skills", an "Already yours from Soldier: Athletics and Intimidation." box, and a grid of skill buttons with their ability. The species, feat and summary text boxes are gone; that information is on Origin and Review. Hovering a skill shows what it does. |
| 24 | Non-caster Spells screen | Done | "No spells to choose", the class, why, and where to go next. The design file has no such state, so I built it in the design's style. |
| 25 | **Verify** gray-out at max picks in Spells | **Verified, works** | See below. |

**Gray-out check, in the browser:**

| List | At the limit | Other rows |
|---|---|---|
| Wizard spellbook, 5 of 6 | not at limit | all 39 selectable |
| Wizard spellbook, 6 of 6 | at limit | all 38 disabled, dimmed to 45%, "not allowed" cursor |
| Wizard prepared, 4 of 4 | at limit | the other 2 disabled and dimmed |
| Wizard prepared, after removing one | 3 of 4 | all 3 unpicked rows selectable again |
| Bard spells, 4 of 4 | at limit | all 24 disabled and dimmed |

### Gear & Story

| # | Item | Status | What you will see |
|---|---|---|---|
| 26 | "Package gold" line rewritten | Done | "You also get 4 GP to spend." |
| 27 | "What you start with" uses the screen name, only when unplaced | Done | "set Constitution on the Abilities screen first", and only if Constitution has no score. Before, it also showed when Constitution was set but other scores were not. |

### Review

| # | Item | Status | What you will see |
|---|---|---|---|
| 28 | Score contradiction fixed | Done | A score that is not placed shows "—" in the top strip, and hit points and armor class show "—" with it. Before, the strip showed a default 8. |
| 29 | Equal card heights; Edit not cramped | Done | Cards in a row stretch to the same height. "Edit" is an underlined link with space around it. |

The Story screen layout (nine question tiles) is unchanged, as the brief asked.

## Decisions for veto

1. **Soldier's two picks moved; they were not deleted.** The server refuses to create a Soldier without both Military Rank and Active Duty. Removing them outright would have made Soldier impossible to create. They are on Gear & Story under "Your service as a soldier". If you want them gone for good, that is a rules change and its own job.
2. **Gender is now free text**, replacing the Female / Male buttons. The Dungeon Master uses "he" for `male` or `m`, "she" for `female` or `f` (any capitals), and "they" for anything else, so a typo such as "femal" gets "they".
3. **The brief and the design disagree on Gear & Story.** The design file draws three tabs; the brief says one screen. I followed the brief.
4. **Light theme.** The design has no toggle and no light colour for a chosen card. I used its parchment colours and added a pale gold (`#f3e3bd`) for chosen. The toggle affects the creator only, not the rest of the app.

## Follow-up: Review now checks Active Duty (1.0.256)

An older bug found during this job, fixed at your request. A Soldier with a rank but no Active Duty pick was told "Everything is filled in", then refused by the server on Create. Review now lists "Choose your active duty status." with a link to Gear & Story. Two assertions added; all 23 creator test files pass and the client builds.

## Test results

- 71 test files that touch the creator or the one server file edited: all pass.
- 14 test files were updated because they expected the old wording or layout (for example "Stage 4", "Let fate choose", the three Gear tabs).
- One test caught real losses: the first Skills rebuild had dropped the deferred-species note. It and the two proficiency-rule tooltips were put back.
- `level-up-choices-carry.test.js` failed once after a Windows crash mid-run, then passed on rerun, both with and without this change.
- The full suite was not run, per the brief.
- Client build succeeds.

## Browser check

Run on a separate port against a temporary database; `local.db` was not touched.

- Created Brom, a Dwarf Fighter Soldier, from a blank creator to an active character on the roster.
- Walked every screen, plus a Wizard and a Bard for spells.
- Light/dark choice survives a reload. At 420 px wide nothing overflows sideways.
- No browser errors.

## Files changed

- Screens: `client/src/components/creator-next/` (the six stage files, shell, header, option cards, mixed ancestry text) and `creatorPrimitives.jsx`.
- New: `ThemePathChoices.jsx`, so Past and Gear & Story share one picker.
- Styles: `client/src/styles/creator-redesign.css`.
- Wording only: `client/src/data/traitDetails.js`, two error strings in `server/routes/character.js`.
- No rules or data changes.

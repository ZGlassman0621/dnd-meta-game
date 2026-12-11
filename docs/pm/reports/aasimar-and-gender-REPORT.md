# Aasimar traits and gender dropdown — report (2026-12-11)

Brief: `docs/pm/aasimar-and-gender/BRIEF.md`

**Pulled:** `phase-4-hybrid-combat` at `f313b3d`, version 1.0.265 (already up to date with origin).
**Shipped as:** 1.0.266.

## 1. Light cantrip shown twice

Light is granted once, by Light Bearer. Celestial Revelation grants no spell. Its text says
"Bright Light" and "Dim Light" (Inner Radiance), and the creator read the word "Light" there as the
cantrip, so it printed the cantrip's description a second time.

The creator now ignores "Bright Light" and "Dim Light" when looking for granted spells. The rules
text is unchanged. The Review screen uses the same lookup, so it is fixed too.

## 2. Tooltips on their own line

Every species and variant trait "?" now follows the last word of its trait's text. This covers all
species, since they share one piece of code. The Human origin-feat list had a "?" on its own line
under the chosen card; it now sits beside the card.

## 3. Ancestry feat text repeated

The paragraph under the list is removed. It also held the "?" that explains the feat's rules terms,
so that "?" now sits beside the chosen card.

## 4. Gender dropdown

Male, Female, Non-Binary, in all three places a gender is entered: the character creator (was a
text box), the companion builder (also offered "Other", now gone) and the NPC generator (had only
Male and Female). The DM prompt uses they/them for Non-Binary.

Older saved values such as `female` or `Non-binary` show in the new spelling. A value that is none
of the three (for example `Other`) is kept and appears as an extra choice on that character only,
so nothing is erased. No database change.

## Screenshots

In `docs/pm/aasimar-and-gender/screenshots/`:

- `aasimar-traits.png` — Light once, both "?" inline
- `ancestry-feat-picked.png` — chosen feat, no repeated text
- `gender-options.png` — the dropdown's choices (drawn as an open list for the picture)
- `gender-chosen.png` — Non-Binary picked
- `gender-on-sheet.png` — Non-Binary on the character sheet

## Checks

- Client build passes.
- 36 test files that reference the changed files: all pass. New: `tests/aasimar-and-gender.test.js`.
  One existing check in `creator-polish-round-2` was updated to treat "Bright Light" / "Dim Light"
  as illumination.
- In the running app, on a throwaway database: Light appears under Light Bearer only, the chosen
  feat's description appears once, and a gender saves and reads back after create and after edit.
- The full test suite was not run, per the brief.

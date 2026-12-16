# Brief — height-fix: Gnome and Mixed Ancestry height lists

## Goal (in play)

A Gnome gets a real height list, and a Mixed Ancestry character gets one
continuous height list from the shorter parent's shortest height to the
taller parent's tallest height. Height still decides Small or Medium where
both sizes are allowed. Nothing else in the creator changes.

## Process

- Work in `D:\DnD Meta Game\dnd-meta-game` on the PC.
- Check out `phase-4-hybrid-combat` and pull the latest first. Never use
  stale `main`.
- Read `docs/pm/HANDOFF.md`, then this brief. Place this brief at
  `docs/pm/height-fix/BRIEF.md`.
- Audit the live height and size paths before changing anything. The
  references below came from static audits at commit `6199f05`; live code
  wins on file and line details. If live code contradicts a ruling below,
  stop and report the contradiction instead of guessing.
- Touched suites only. Zach runs the full gate himself. No browser test is
  required for this job.
- Prefer no database change. Any database test uses a disposable database;
  back up before any live-database change, and do not change live data for
  this client-list fix.
- Commit and push when done, unless blocked. Report to
  `docs/pm/reports/height-fix-REPORT.md`.

## Background

Static audits on 2026-12-16 found:

- `client/src/data/raceDemographics.js` has no Gnome entry, so Gnome gets
  no listed height. Do not use its Human fallback for Gnome.
- `client/src/components/creator-next/storyStarters.js` returns no
  species-driven lists for Mixed Ancestry, so mixed characters get no height
  list.
- `client/src/components/creator-next/sizeFromHeight.js` already derives
  size: 4'0" or shorter is Small and 4'1" or taller is Medium only where
  the species, or the two mixed parents together, allow both sizes.
  Fixed/single size wins.
- Listed ranges then were Human 2'0"–6'7", Aasimar 2'0"–6'7", Tiefling
  3'0"–6'7", Dwarf 4'0"–5'0", Elf 4'8"–6'7", Halfling 2'7"–3'7", and
  Dragonborn 5'8"–7'4". Verify these live; do not change them in this job.
- The eight normally offered Mixed Ancestry parents were Aasimar,
  Dragonborn, Dwarf, Elf, Gnome, Halfling, Human, and Tiefling: 28 unordered
  pairs. Verify live.
- An unreadable typed height silently falls back to the usual size.

## What to build

1. **Gnome height.** List exactly 3'0" through 4'0", using the creator's
   existing height format and increments. Height only: do not invent Gnome
   age, weight, eye, hair, skin, build, or other demographic lists. If the
   current data shape cannot hold a height-only entry cleanly, use the
   smallest height-only structure that leaves the other fields absent or
   free text, and state that choice in the report.

2. **Mixed Ancestry height.** For every offered parent pair, generate one
   continuous shortest-to-tallest span: minimum is the lower of the two
   parents' listed minima, maximum is the higher of their listed maxima,
   and every height between them is listed at the existing increments.
   Gaps are filled. For example, Dwarf/Halfling lists 2'7" through 5'0",
   including 3'8"–3'11". Parent order must not matter, and no height may
   appear twice.

3. **Preserve size logic.** Do not rewrite the size rule to make the lists
   work.
   - Where both Small and Medium are allowed, 4'0" is Small and 4'1" is
     Medium.
   - A fixed-size species or single-size pair keeps that size even at a
     boundary. Example: Dwarf/Dragonborn at 4'0" remains Medium.
   - A both-size pair uses the boundary even at a parent endpoint. Example:
     Dwarf/Halfling at 4'0" is Small and at 4'1" is Medium.
   - Gnome remains Small across 3'0"–4'0".
   If live approved code establishes something different, stop and flag it;
   do not silently override it.

4. **Typed height.** Keep the existing Other/free-text path and never
   truncate or rewrite the player's text. If a typed height cannot be read
   as feet and inches, keep the existing usual-size fallback but tell the
   player plainly in immersive creator language that the height could not
   be read, so the usual size is being used. No field names, codes, or
   computing language. This item is only for the height path; do not build a
   general error-message system here.

5. Changing species or either mixed parent must not leave a stale height
   list. Preserve existing draft, resume, Review, and saved-size behavior
   except where the new list or plain typed-height note requires it.

## Out of scope

- Age, weight, color, build, or any other appearance unions.
- Other Gnome demographics.
- Changing any existing species height range or size boundary.
- Server height validation or an API contract change.
- The permutation harness, terminology fixes, subclass fixes, excluded
  classes, loose ends, or any other creator fix.
- Layout, density, Military Rank, Active Duty, or content removal.

## Acceptance criteria

Tests must prove, at minimum:

- Gnome lists 3'0" through 4'0" with no missing or duplicate heights, and
  every listed height derives Small.
- All 28 offered Mixed Ancestry pairs: correct minimum and maximum from the
  live parent ranges plus Gnome 3'0"–4'0", continuous at existing
  increments, no duplicates, and identical when parent order is reversed.
- Gap examples are present, including Dwarf/Halfling 3'8"–3'11",
  Dragonborn/Dwarf, Dragonborn/Halfling, and Elf/Halfling gaps as live
  ranges establish them.
- All seven Gnome pairs work.
- Boundary and size cases: Dwarf/Halfling 4'0" Small and 4'1" Medium;
  Dwarf/Dragonborn 4'0" Medium; a single-size Small pair stays Small; a
  pair that cannot reach Small does not claim both sizes are reachable.
- Existing Human, Aasimar, and Tiefling shorter ranges and boundary behavior
  are unchanged.
- Readable typed height uses the same size logic; unreadable typed height
  keeps the player's exact text, uses the usual size, and shows the plain
  note.
- Changing a parent refreshes the list; save/resume or the closest existing
  client round trip keeps the chosen height and derived size.

Static-check named imports against actual exports; syntax checks alone do
not prove imports. Run only touched suites and report exact counts. Do not
claim Zach's full gate or browser fit.

## Decisions already made

- Zach, 2026-12-10: size comes from height in Gear & Story; no size picker;
  4'0" Small, 4'1" Medium; fixed size keeps its size.
- Zach confirmed 2026-12-16 that the shorter Human, Aasimar, and Tiefling
  lists were his direct approval.
- Zach, 2026-12-16: "Combine them into one continuous shortest-to-tallest
  span, gaps filled."
- Zach, 2026-12-16: "Use 3'0\" to 4'0\" for Gnome."
- No question for Zach is needed before starting. Rule shape is his: if the
  live audit finds a material contradiction or a new rule-shape choice,
  stop and put that one question in the report in full plain terms.

## Report

Write `docs/pm/reports/height-fix-REPORT.md`, Understanding first, following
`docs/pm/HANDOFF.md` section 3 with this brief's touched-suites-only rule
overriding any older full-suite instruction.

Include verdict; live audit findings; files changed with sizes and SHA-256
hashes; what the player experiences; exact touched-suite names and counts;
the 28-pair coverage evidence; anything not done; reversible decisions and
reversal costs; anything needing Zach's decision, one plain question per
item; commit, branch, and PC path. Never credit Zach for code or tests.

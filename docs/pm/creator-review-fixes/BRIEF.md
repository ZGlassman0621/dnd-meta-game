# BRIEF — Creator review fixes from the first play test

**Place this brief at:** `docs/pm/creator-review-fixes/BRIEF.md`
**Report to:** `docs/pm/reports/creator-review-fixes-REPORT.md`
**Run on Sonnet** — bounded creator fixes with clear tests.

## Goal (in play)

The creator and its review screen read like part of the world, show
the numbers the character actually starts with, and describe every
choice the way species traits already do.

## Background

Zach's first play test, 2026-12-20. Standing rules: immersion (rules
in full where necessary; never provenance, ruleset labels, computing
language, or internal notes player-facing); descriptions under
headings, tooltips only for gameplay/rules; the 2024 book wins.

## Items

1. **Aasimar variants.** Aasimar shows no variants and offers all
   ancestry feats without one. It should offer its three kinds —
   Fallen, Scourge, Protector (the 2024 Celestial Revelation options:
   Necrotic Shroud, Radiant Consumption, Radiant Soul) — chosen like
   other species variants, with the ancestry-feat list scoped as
   other variant species scope theirs. Check how the species rebuild
   recorded Aasimar and state what was missing.
2. **Blank tooltips.** Both tooltips on the skill selection screen
   render blank in light mode (fine in dark). Why are there two?
   Fix the rendering; if one is redundant under the tooltip
   principle, remove it and say so.
3. **Internal notes off the review screen.** "Method: Manual entry."
   under ability scores and "picks subclass at level 3" under Who
   is this are internal notes. Remove both. Survey the review screen
   for siblings and remove or rewrite player-facing.
4. **Armor class counts equipped gear.** Under "your numbers" the
   review says armor and shield from the package add to AC but the
   number shown excludes them. Assume package armor/shield are
   equipped at creation: count them, show the real starting AC, and
   make sure the character actually starts with them equipped, not
   just displayed so.
5. **Remove the species modifier column** under ability scores.
   Species grant no ability modifiers in 2024; the column is always
   null. Survey for other always-null columns of the same kind.
6. **Descriptions everywhere traits have them.** Species traits show
   descriptions; spells and cantrips show none, and neither do
   ancestry feat and origin feat. Add descriptions from existing
   game/book text — spells including damage, healing, dice, and
   effects. Never invent rules text; if a description doesn't exist
   in the data, list it in the report instead of writing one.

## Fences

- Presentation and the AC equip assumption only; no mechanics
  changes beyond item 4's equip-at-creation.
- Targeted suites plus `vite build`. Zach runs the full gate and
  the browser check.

## Acceptance criteria

- Aasimar offers Fallen/Scourge/Protector as a choosable variant.
- Skill screen tooltips render in light and dark; count justified.
- Review screen carries no internal notes; AC includes equipped
  package armor/shield; no species modifier column.
- Spells, cantrips, ancestry feat, origin feat show descriptions
  (or are listed as missing text in the report).
- Touched suites green.

## Report

Handoff §3 format, plus: what Aasimar was missing; tooltip count
reasoning; internal-note siblings found; missing description list;
builder choices with reversal costs, flagged for veto.

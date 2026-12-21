# BRIEF — Aasimar paths: Fallen, Scourge, Protector as a creation pick

**Place this brief at:** `docs/pm/aasimar-paths/BRIEF.md`
**Report to:** `docs/pm/reports/aasimar-paths-REPORT.md`
**Run on Sonnet** — bounded creator/data job, clear tests.

## Goal (in play)

Creating an Aasimar, you choose what kind of celestial touch you
carry: Fallen, Scourge, or Protector. The choice is part of who the
character is from the first screen, shapes the ancestry feats offered,
and determines the form Celestial Revelation takes.

## Background

- The 2024 book gives Aasimar no variants; Celestial Revelation's
  three forms (Heavenly Wings, Inner Radiance, Necrotic Shroud) are
  chosen at each transformation. The species 2024 rebuild removed the
  2014 Fallen/Scourge/Protector creation pick on that basis.
- Zach ruled 2026-12-21, after his first play test: bring the paths
  back as a creation pick anyway. This is homebrew over the book,
  recorded as such — homebrew stays separate from the 2024 rules with
  source tags, per standing rule. Player-facing copy never shows the
  tag or the edition argument.
- The three ancestry feat lists already exist
  (`aasimar_protector`, `aasimar_scourge`, `aasimar_fallen`), currently
  all offered to every Aasimar.

## What to do

1. **Path pick at creation.** Aasimar offers Fallen, Scourge, and
   Protector as a choosable variant like other species variants,
   each with a description in the world's voice (what this kind of
   Aasimar is, what their revelation looks like). Required pick;
   locked with species after creation as variants are.
2. **Revelation form follows the path.** Protector → Heavenly Wings,
   Scourge → Inner Radiance, Fallen → Necrotic Shroud. The engine's
   Celestial Revelation applies the path's form; the per-transformation
   choice comes out for Aasimar. State in the report how the mapping
   is recorded.
3. **Ancestry feats scope to the path.** An Aasimar is offered their
   path's ancestry feat list, as other variant species scope theirs.
   Existing Aasimar characters with a feat from another path's list:
   state what happens (grandfathered, or flagged for re-pick) — do
   not silently strip a feat.
4. **Source-tag the homebrew** in data as standing rule requires;
   nothing player-facing mentions editions or provenance.

## Fences

- Aasimar only. No other species gains or loses variants.
- Descriptions from existing game text where it exists; never invent
  rules text. If path descriptions don't exist, draft them in-world
  and flag them in the report for Zach's wording review.
- Targeted suites plus `vite build`. Zach runs the full gate and
  the browser check.

## Acceptance criteria

- Creating an Aasimar requires choosing Fallen, Scourge, or Protector,
  each described; ancestry feats offered match the path.
- Celestial Revelation in play takes the path's form.
- Existing Aasimar characters handled as stated in the report, no
  silent feat loss.
- Touched suites green.

## Report

Handoff §3 format, plus: the form mapping as recorded; existing-
character handling; any drafted description text flagged for wording
review; builder choices with reversal costs, flagged for veto.

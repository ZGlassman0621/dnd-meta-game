# BRIEF — Make the Manual of Martial Mastery playable

**Place this brief at:** `docs/pm/manual-playable/BRIEF.md`
**Report to:** `docs/pm/reports/manual-playable-REPORT.md`
**Run on Opus 5.6** — 53 feats of mechanics classification and combat
wiring; subtle bugs hide here.

## Goal (in play)

A fighter reaching level 4 can choose Longsword Mastery, and from
then on the longsword in their hand really is 1d10, Finesse, and
Vex — in the engine's math, not just in the DM's narration. All 53
Manual feats become takeable, with their prerequisites enforced and
their mechanics applied where mechanics exist.

Zach ruled 2026-12-22: make it playable.

## Background

Check report: `docs/pm/reports/manual-of-martial-mastery-check-REPORT.md`.
All 53 feats sit in the registry; no picker offers them; the engine
applies none; the level-up route accepts any of them unchecked
(prerequisites ignored, +1 to any ability); the extracted data
differs from the PDF (21 feats missing Level 4+, 7 missing their
ability increase, Halberd Mastery allowing Dexterity wrongly,
feature text condensed).

Standing rules: homebrew separate from 2024 with source tags,
nothing player-facing about provenance; nothing mechanical is
narrative-only; the player rolls their own dice.

## Stages (one job, report per stage)

1. **Data true to the PDF.** Correct every feat against the book:
   prerequisites, ability increases, feature text. The PDF in the
   repo is the source; condensed summaries are replaced or verified
   feature by feature, all 53. State any place the PDF is ambiguous
   rather than guessing.
2. **Takeable, with prerequisites.** The 37 weapon feats and 16
   styles join the level-up picker as general feats (the PDF's own
   heading), prerequisites enforced including weapon proficiencies
   and level. The back door closes: the level-up and character
   update routes refuse unmet prerequisites and invalid ability
   choices for every feat, Manual or not. Companions can take them
   on the same terms where companion feat picks exist; state where
   they cannot and why.
3. **Mechanics applied.** Classify every feature: engine-applied
   (damage dice, AC, properties, masteries, extra attacks, saves,
   limited uses — anything with numbers or action economy) versus
   DM-operated (pure narration with no mechanical edge). Apply the
   engine ones in combat math and action handling. Where a feature
   needs a player choice or a roll, the player rolls. Where full
   application is genuinely out of reach in this job, list the feat,
   what is missing, and what the DM is told meanwhile — no silent
   narrative-only mechanics.
4. **Sheet and prompt honest.** A held Manual feat shows correctly
   on the sheet and quick reference; the DM prompt keeps the plain
   FEAT EFFECTS treatment with no ruleset name.

## Fences

- Manual only; no other feat catalog changes beyond closing the
  back door for all feats.
- Numbers come from the PDF. Never invent or rebalance; flag
  balance concerns for Zach instead of fixing them.
- Targeted suites plus `vite build`; client behavior on the page.
  Zach runs the full gate.

## Acceptance criteria

- Data matches the PDF, spot-verifiable feat by feat.
- Level-4 fighter can take Longsword Mastery in the picker; a
  character without prerequisites cannot, by any route.
- Longsword Mastery, Greatclub Mastery, and Anvil of Thunder Style
  demonstrably change engine outcomes in tests (damage profile,
  AC, feat action with save).
- Every one of the 53 classified engine vs DM, with gaps listed.
- Touched suites green.

## Report

Handoff §3 format, per stage, plus: the classification table,
PDF ambiguities, balance flags for Zach, builder choices with
reversal costs.

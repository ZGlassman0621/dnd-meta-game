# Brief — arcana-spells-feats: Arcana Unleashed spells and feats into the registries

Place at `docs/pm/arcana-spells-feats/BRIEF.md`, with the three extract files beside it in `docs/pm/arcana-spells-feats/`. Report to `docs/pm/reports/arcana-spells-feats-REPORT.md`.
Run with **Opus 5.6** (registry data plus engine branches for new spell shapes).
PC working copy `D:\DnD Meta Game`; pull the working branch first, never stale main.

## Goal (in play)
The 33 Arcana Unleashed spells and 29 feats exist in the game as real, castable, takeable options — one definition each, newest version winning over any older entry — so the subclasses and backgrounds that reference them (next briefs) have something solid to point at. A Familiar Trainer's familiar feats work, an Adept feat grants its always-prepared spells, Battle Familiar can be cast.

## Background
- Arcana Unleashed (2026) whole-book import, Zach's Christmas book; placement ruled chapter by chapter 2026-12-27: Chapter 1 options and Chapter 2 spells into MVP, several briefs dependencies first. This is brief one: spells + feats.
- Source extracts (paraphrase with exact numbers, transcribed from Zach's photos; photo-read authoritative, 2014 rules must not leak in): `batch-03-backgrounds-feats-pp24-33.md` (feats pp.26–33), `batch-04-spells-pp35-44.md`, `batch-05-spells-end-worlds-pp45-55.md` (spells pp.35–45). Where an extract flags uncertainty, stop and report — do not invent.
- Spells: 33 total, levels 2–9, table on p.36 of the extract. Known older spells among them (verify each against the live catalog, do not trust this list): Catnap, Enervation, Invulnerability, Iron Body, Moment of Prescience, Negative Energy Flood, Power Word Pain, Wither and Bloom. Battle Familiar, Dueling Ground, Disruptive Tune, Uncertain Footing were previously excluded as Arcana-tagged third-party spells; this import is their pass in.
- Feats: 29 total — 10 Origin (Arcane Artist, Arcane Eloquence, Arcane Infiltrator, Arcane Omens, Arcane Overload, Arcane Safeguard, Arcane Undertaker, Familiar Friend, Portal Jumper, Transmuted Anatomy), 15 General (eight school Adept feats; Elemental, Otherworldly, Soothing, Warlike Familiar; Magic Connoisseur; Spell Resistant; Spell Subterfuge), 1 Fighting Style (Arcane Warrior), 3 Epic Boons (Erupting Spellpower, Magic School Mastery, Iron Mind).

## Decisions already made (not re-decided)
- Newest version wins across the whole book, one definition each (Zach, 2026-12-25). Revised spells/feats replace older entries; no duplicates, no renamed-alongside copies, no quietly preserving dropped older mechanics.
- Spells granted by a class/subclass feature without a specified ability default to the parent class's spellcasting ability (2024 rule, Zach 2026-12-27) — applies to feat-granted spells where the feat is silent, using the taker's class ability as the book directs; where the book names an ability or a choice, follow the book.
- Engine never rolls for the player; player rolls own dice, engine does math after, math panel never shows a DC. Moment of Prescience and Reweave Fate rewrite D20 Tests after failure — the player's rolled result stands as rolled; the rewrite is a declared player choice applied by the engine, never a silent reroll.
- Material components engine-enforced: costly/consumed components must be in party inventory or the cast is refused; consumed spent after cast. Several high-level spells here carry 250–500+ GP components; prices from data, never invented.
- Take the book as written where a benefit states no use limit or no action cost (e.g. Arcane Eloquence, Elemental Familiar's pulse, Spell Resistant) unless a later ruling says otherwise; flag each such case in the report.
- Adept feats gate always-prepared spells on having spell slots of the relevant level, not character level; multiclass slot counting applies.
- Evocation Adept and Necromancy Adept spend Hit Point Dice as a resource — real resource tracking, not narration.
- Familiar Friend (Origin) gates the four General familiar feats; Warlike Familiar depends on Battle Familiar.
- Hindsight reads recorded history within 500 feet over 10 years: the DM system answers from the record, only what was visible in range; no invented history.
- Dueling Ground and Catnap interact with death/rest systems as written (Stable teleport out; Short Rest benefits).
- Homebrew stays separate with source tags; these are book entries tagged Arcana Unleashed (2026).

## What to build
1. All 33 spells in the spell catalog with full mechanics from the extracts: level, school, casting time, range, components (costly/consumed flagged), duration, concentration/ritual, class lists, scaling. Replace older definitions in place.
2. All 29 feats in the feat registry with prerequisites, ability increases where printed, and mechanical effects wired where the engine has the hook; where no hook exists yet, register the data and flag the missing hook in the report — do not fake it narratively.
3. Battle Familiar stat block and its interaction with an existing Find Familiar familiar, as printed.
4. Tests: every spell castable/refusable correctly (components, slots, concentration), every feat takeable only when prerequisites met, Adept slot-gating including a multiclass case, Hit Point Dice spending, familiar-feat gating chain.

## Out of scope
- Subclasses and backgrounds/themes (next briefs; they reference this brief's entries).
- Items, creatures, factions, patrons, Renown, Evolving Items (shelf or later briefs per placement ruling).
- Artificer class itself (appears in class lists; list membership recorded, class not built here).

## Acceptance criteria
- 33 spells, 29 feats, one definition each; report lists every replaced older entry by name.
- No invented numbers; every extract uncertainty flagged, none guessed past.
- Deeper pass (standing rule, Zach 2026-12-26): when this pass finds obvious errors that can be corrected, find additional errors of the same kind and fix them in this job; report what the deeper pass found.

## Verification
Run the full `npm test` yourself; green means the whole suite green. Static-check every named import against target exports. Rolled-outcome asserts model every branch. Report exact counts.

## Report
Standard §3 format, plus: replaced-entry list, no-limit/no-cost cases taken as written, missing engine hooks flagged, extract uncertainties encountered.

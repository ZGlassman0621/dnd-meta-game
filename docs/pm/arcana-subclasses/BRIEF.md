# Brief — arcana-subclasses: eight Arcana Unleashed subclasses

Place at `docs/pm/arcana-subclasses/BRIEF.md`, extracts beside it. Report to `docs/pm/reports/arcana-subclasses-REPORT.md`.
Run with **Opus 5.6**. PC `D:\DnD Meta Game`; pull working branch first, never stale main.

## Goal (in play)
All eight subclasses are real choices at level 3 (or their printed level): Arcana Domain Cleric, Arcane Archer Fighter, Warrior of the Mystic Arts Monk, Vestige Patron Warlock, and Conjurer, Enchanter, Necromancer, Transmuter Wizards. Newest printing wins, one definition each.

## Background
- Placement ruled 2026-12-27: Chapter 1 into MVP, several briefs dependencies first. Spells/feats brief built (v1.0.312, gate assumed green): 33 spells, 29 feats in registries.
- Extracts: `batch-01-contents-intro-subclasses-pp4-13.md`, `batch-02-vestige-wizards-backgrounds-pp14-23.md`. Exact numbers from extracts; uncertainty flagged, never invented; 2014 rules must not leak in.
- Warrior of the Mystic Arts and Vestige Patron are brand new. Arcane Archer replaces the converted Xanathar's version in game. Others are revisions — verify each against live registry, replace in place, report replaced list.

## Decisions already made
- Newest version wins, one definition each (Zach, 2026-12-25).
- Arcana Domain Student of Arcana cantrips use Wisdom: feature-granted spells without a specified ability default to parent class ability (2024 rule, Zach 2026-12-27).
- Vestige: full distinct voice from level 3, speaks languages you know, Int 15/Wis 15/Cha 16, dying god in mutually beneficial pact, DM-voiced NPC with own memories, opinions, agenda; obeys in combat because warlock's growth restores it (Zach, 2026-12-27). Companions-never-background treatment in play. Player prompted to name the vestige (Zach, 2026-12-27). Vestige Spells domain choice (Life/Light/Trickery/War) fixed for life.
- Wizard Savant pattern as printed: two free school spells at level 3, one more when a new slot level opens.
- Enchanter Alter Memories: engine record stays true; only the person's knowledge changes.
- Necromancer held-spellbook features require real held-item tracking.
- Transmuter Major Transformation equal-or-lesser-value cap uses economy data; Restore Youth touches aging tracking; Panacea lifts cursed attunement per printed text.
- Engine never rolls for player; math panel never shows DC.
- Shop fix folded in (Zach, 2026-12-27): specialty shops sell tiny hourglass, silk flag, polished scale, adamantine piece at book minimum costs from the spells brief report.

## What to build
1. Eight subclasses in registry + level-up/creator paths, features wired where engine hooks exist; missing hooks registered as data and flagged, never faked narratively.
2. Vestige Companion stat block, naming prompt, domain-spell tables (PHB Life/Light/Trickery/War), DM voice wiring as a person with agenda — not a background unit.
3. Held-item tracking sufficient for Necromancer features.
4. Specialty-shop stock for the four components above at book minimums.
5. Tests per subclass: choice at correct level, feature mechanics, Savant spell grants, vestige naming/domain fixed, component purchase.

## Out of scope
Backgrounds/themes (next brief), items/creatures (later), factions/patrons/Renown/Evolving (shelf).

## Acceptance / verification
Eight subclasses, one definition each, replaced list reported. Deeper pass standing rule: obvious errors found → deeper pass for more, fix in job, report. Full `npm test` green yourself; static-check named imports; rolled asserts model every branch. Standard §3 report plus replaced list, missing hooks, uncertainties.

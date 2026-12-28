# Brief — arcana-backgrounds: ten Arcana Unleashed backgrounds as themes, era-gated

Place at `docs/pm/arcana-backgrounds/BRIEF.md`, extracts beside it. Report to `docs/pm/reports/arcana-backgrounds-REPORT.md`.
Run with **Opus 5.6**. PC `D:\DnD Meta Game`; pull working branch first, never stale main.

## Goal (in play)
The ten Arcana backgrounds are pickable Past & Path themes. A −360 DR character can be a Covenant of the Grave Recruit, Cosmic Dawn Experiment, or Horizon Weaver Initiate — and cannot be trained by factions that do not exist yet. Familiar Trainer is open in every era.

## Background
- Placement 2026-12-27: Chapter 1 into MVP. Spells/feats (v1.0.312) and subclasses (v1.0.313) built, gates assumed green. Creator era-gating built (v1.0.311): year-parameterized offering, server validation, stable place identity — reuse that mechanism for organizations.
- Extracts: `batch-02-vestige-wizards-backgrounds-pp14-23.md`, `batch-03-backgrounds-feats-pp24-33.md` (backgrounds pp.20–25).
- Ten backgrounds: Agent of the Ninth Quill, Bejeweled Conclave Spy, Cosmic Dawn Experiment, Covenant of the Grave Recruit, Crucible Storm Chaser, Familiar Trainer, Horizon Weaver Initiate, Phantasmic Circus Trouper, Seer Apprentice, Ward of the Sheltering Hands. Nine are faction training only — no membership required or implied. Familiar Trainer has no faction.
- Faction founding dates approved by Zach 2026-12-27 (proposed from book texture; factions are new to this book, no canon dates): Covenant of the Grave c. −2400 DR; Bringers of Cosmic Dawn c. −1200; Horizon Weavers c. −800; Sheltering Hands c. 820; Ninth Quill c. 940; Crucible Keepers c. 1150; Bejeweled Conclave c. 1320; Seers of Sea and Sky c. 1445; Phantasmic Circus c. 1455.

## Decisions already made
- Convert all ten to themes (Zach, 2026-12-27); creator is theme-only, themes win where they differ. Each background already carries theme fields: three ability scores, one Origin feat, two skills, one tool, equipment A or B — conversion is mapping.
- Organization era-gating (Zach, 2026-12-26/27): a character cannot belong to or be trained by an organization that does not exist in the campaign year; creator takes active campaign year into account; not-yet-existing options simply absent, no years/meta in player copy.
- Origin feats referenced are in the registry from the spells/feats brief; verify each link.
- Familiar naming prompt applies to Familiar Trainer's familiar (Zach, 2026-12-27).
- Player text never silently cut; creator copy fully in-universe.
- Newest version wins, one definition each.

## What to build
1. Ten themes with full fields from extracts, Origin feat links verified.
2. Era gating by founding date above, reusing era-gating mechanism; server validation rejects a theme whose faction postdates campaign year; Familiar Trainer ungated.
3. Acceptance: at −360 exactly Covenant Recruit, Cosmic Dawn Experiment, Horizon Weaver Initiate, Familiar Trainer offered from this set; at 1501 all ten.
4. Tests: offering lists at −360 and 1501, server refusal, feat links, familiar naming prompt.

## Out of scope
Factions/Renown/patrons themselves (shelf), items/creatures (next brief), engine gaps recorded 2026-12-27 (companion parity, Monk core, Magical Cunning, summon spells) — after Arcana briefs per Zach.

## Verification
Deeper pass standing rule. Full `npm test` green yourself; static-check named imports. Standard §3 report plus −360 offered list as built.

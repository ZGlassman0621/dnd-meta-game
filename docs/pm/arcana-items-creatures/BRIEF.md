# Brief — arcana-items-creatures: 47 magic items and Chapter 6 creatures

Place at `docs/pm/arcana-items-creatures/BRIEF.md`, five extracts beside it. Report to `docs/pm/reports/arcana-items-creatures-REPORT.md`.
Run with **Opus 5.6**. PC `D:\DnD Meta Game`; pull working branch first, never stale main.

## Goal (in play)
The 47 A–Z items exist in loot/shop/artifact pools as ruled, and Chapter 6 creatures exist in bestiary pools — archmages of eight schools, Baelnorn, Darkenbeast, Groundlings, Living Spells, Spellguard, Taisus, Venger.

## Background
- Placement 2026-12-27: items into MVP pools, Evolving Magic Items shelf; creatures into MVP bestiary, Tomb shelf. Prior Arcana briefs built through v1.0.315, gates assumed green.
- Extracts: batch-11 (item table + first items), batch-12 (47 items), batch-13 (archmages 1–4; evolving items in it are SHELF, do not build), batch-14 (archmages 5–8, Baelnorn, Darkenbeast, Groundlings, Living Spells, Spellguard), batch-15 (Taisus, Venger; Tomb in it is SHELF).
- Venger Booming Censure dice faint in photos, average 14, appears 4d6 — NOT confirmed. Encode as flagged uncertainty, report it, do not present as settled; reshoot pending from Zach.

## Decisions already made
- Newest version wins, one definition each (2026-12-25). Verify replaced items/creatures against live registries, report list.
- ALL artifacts deliberately placed in time/place fitting world and character levels; never shops, never random loot (Zach, 2026-12-27). Universal Pantograph as written; counterfeiting trail, artifact heat, Clone 120-day lockout are world pushback, not mechanical nerfs.
- Staff of the Lost into cursed pool (Zach, 2026-12-27).
- Archmages are additions beside generic CR 12 Archmage; newest-wins does not delete generic.
- Baelnorn era placement: book assumes Myth Drannor a ruin; MVP-era Cormanthyr is living — register creature, era-note its placement, do not backdate it into −360 pools where it contradicts living Cormanthyr. Flag placement choice in report.
- Living Spells generator: any damage Wizard Conjuration/Evocation spell levels 1–5 → template, plus three printed examples.
- Prices from data; item values from book rarity/economy basis, never invented where source exists.
- Folded fix (Zach, 2026-12-27): Living Conductor reworded "when Lightning damage strikes you, even if you take none" so Eye of the Storm immunity doesn't disable it.
- Engine never rolls for player; test asserts model every branch (Darkenbeast, Groundling Go to Ground, Staff minotaur summon).

## Build
1. 47 items with full mechanics, rarity, attunement, charges; pool placement per decisions (artifact pool deliberate-only, cursed pool, specialty-shop eligible where fitting).
2. Creatures: 8 archmages, Baelnorn, Darkenbeast, Groundlings (3), Living Spell template + 3 examples, Spellguard, Taisus, Venger — full stat blocks from extracts.
3. Living Conductor one-line fix.
4. Tests: pool membership (artifacts absent from shop/random), cursed pool contains Staff, stat-block integrity, generator produces valid template from a sample spell.

## Out of scope
Evolving Magic Items, Tomb, factions/patrons/Renown (shelf); recorded engine gaps (after Arcana).

## Verification
Deeper pass standing rule. Full `npm test` green yourself; named-import static check. Standard §3 report plus replaced list, pool placements, Venger dice flag.

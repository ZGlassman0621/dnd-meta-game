# Deeper deity wiring, part 2 — church structure, manifestations, and specialist priests

Job slug: `deity-depth-church-manifestations`. Status: **PACKAGED AND QUEUED — do not start until the project manager releases it.** It follows deeper deity wiring part 1. Source: Zach's direction on 2026-12-08 to build the registry material left out of the compact extract as a deeper brief in one or two further parts. This is part 2 of 2.

The source extract travelling with this brief is `deity-depth-part-2-source-2026-12-08.md` (531 lines, 130,285 bytes, md5 `aaeb959a34dc03cf9fc77ea9ef9c2905`). Read that file for the work. The full registry remains the source of truth behind it, but do not try to read the full registry in chat.

## Goal (in play)

The Dungeon Master knows how each faith is organized where the book describes it, how the god shows favor or displeasure through signs and manifestations, what the god's specialist priests are called, and which spells belong especially to that faith. Divine attention should arrive in the god's own imagery, and a temple hierarchy should not have to be invented on the spot.

## Background

The first deity wiring job adds the compact registry fields. Deeper part 1 adds identity, relationships, description, follower names, and faith-life material. This job starts from both finished states. Survey the resulting deity data and prompt code before editing; do not assume either earlier job chose a particular file layout or field names.

The part 2 source extract carries the remaining material for the 46 Faiths & Avatars deities:

- Other manifestations for all 46.
- Church structure and ranks for 13.
- Specialty-priest summaries for 13.
- Deity-specific spell-name lines for 41, including entries that explicitly name none.
- Lathander's avatar source detail omitted from the compact extract: second-edition statistics and the Dawnspeaker loan detail.
- No deeper registry material for the nine Pyromaniac-only deities: Asmodeus, Corellon Larethian, Gwaeron Windstrom, Hoar, Jergal, Moradin, Red Knight, Savras, and Valkur.

Specialty-priest requirements, spheres, powers, manifestation damage, saving throws, and avatar statistics in the extract are second-edition source material. They are preserved for a later conversion decision. They are not active 2024 rules, and this job must not invent converted numbers or effects.

Most of the material also comes from Faiths & Avatars (1996), whose snapshot sits after the Time of Troubles. The game starts at −360 DR. Settled chronology still rules, and source-era church claims must not override the campaign date or established play.

## What to build

1. **Extend the deity data with the part 2 fields.** Add, where the source extract gives them: church structure, other manifestations, specialty-priest source summary, deity-specific spell names, and Lathander's avatar source detail. Keep one canonical home or one shared lookup; do not create divergent duplicate copies. Preserve every field added by the earlier deity jobs and every pre-existing field.
2. **Preserve provenance and rules status.** Each part 2 field or field block must retain which book it came from and the source page reference carried in the extract. Second-edition mechanics must be stored and labelled as source reference only, not as active rules.
3. **Carry the playable depth into the Dungeon Master prompt.** When a character's or companion's faith names a registry deity, the regular-play prompt includes that god's other manifestations in full and church structure in full where present. It also includes the specialty-priest name or identity and the deity-specific spell names where the extract gives them. Do not dump full specialty-priest mechanics or avatar statistics into the prompt.
4. **Fence manifestation mechanics.** Frame manifestations in the prompt as signs, omens, presence, and favor or displeasure. Damage, saving throws, compulsions, healing amounts, and other mechanical effects stated in the source text are not engine rules until a later conversion job. The prompt must not invite the Dungeon Master to apply those unconverted effects as mechanics.
5. **Frame church material by era.** Church structure is source-era reference. The campaign date and established play win over source-era claims about who holds power, which church exists, or whether a god is dead or alive.
6. **Measure prompt size.** Report before-and-after prompt size for Lathander, one registry deity without church structure or specialty priests, and blank faith. Do not implement a cap and do not silently truncate book text. If you judge a cap necessary, stop and name it as a decision for Zach in the report.
7. **Leave gaps as gaps.** Where the extract has no church structure, specialty priest, or named spells, leave the field out and count it in the report. Do not fill it from memory or another source.

## Out of scope

- Converting specialty priests into subclasses, feats, class features, or any other active character option.
- Implementing deity-specific spells or inventing their 2024 levels, effects, or numbers.
- Converting manifestation damage, saves, compulsions, healing, or avatar statistics into engine mechanics.
- Piety thresholds, piety-gaining acts, and piety mechanics.
- Wiring background story options into character creation.
- Pyromaniac archetypes, holy texts, and magic items.
- Faiths and Pantheons or any other source not in the registry.
- Lengthening the nine Pyromaniac-only deities.
- Creator interface redesign or player-facing display work beyond what the existing deity data already exposes.

## Acceptance criteria

- A test or data audit shows other manifestations for 46 deities, church structure for 13, specialty-priest source summaries for 13, and deity-specific spell-name lines for 41.
- The nine Pyromaniac-only deities gain no invented deeper fields.
- A prompt test for Lathander shows other manifestations, church structure and ranks, the Morninglord specialty-priest identity, and the named Lathanderian spells. It does not show second-edition specialty-priest mechanics or avatar statistics as active prompt rules.
- A prompt test for a deity without church structure or specialty priests shows manifestations and named spells where present, with no invented church or specialist material.
- Blank faith shows no deeper deity block; a non-registry faith is unchanged from before this job.
- Stored part 2 fields retain book provenance, source page references, and reference-only status for second-edition mechanics.
- Fields and prompt behavior from the earlier deity jobs still pass; piety behavior is unchanged.
- Touched suites are green. Any red suite is reported exactly, with evidence whether it predates this job.

## Verification

Pull `phase-4-hybrid-combat` first; main is stale and must not be used. Follow the working-copy rule in the handoff document in force when this job starts. Build one job at a time. The builder runs only the suites this job touches; Zach runs the full gate. Commit and push the finished work and write the report to `docs/pm/reports/deity-depth-church-manifestations-REPORT.md`.

## Decisions already made

- Zach asked for the omitted registry material to be built as a deeper brief in one or two further parts (2026-12-08). The two-part split is a project-manager decision.
- Chronology matters and the campaign date rules (Zach, 2026-12-07). The Dead Three are not gods at the −360 DR start.
- Second-edition specialty-priest, manifestation, spell, and avatar mechanics are reference data until Zach decides a conversion shape; no converted numbers are invented in this job.
- Missing registry fields stay missing; no invented lore or numbers.
- Book text carried into the prompt is included in full and measured, not silently truncated.
- Piety mechanics stay untouched.

## Report

Open with an Understanding section. Include the standard report sections from the handoff document, plus:

- Field counts matching the acceptance numbers above.
- Every field left absent because the registry does not give it, grouped by field.
- Before-and-after prompt sizes for Lathander, one deity without church structure or specialty priests, and blank faith.
- A list of deities whose manifestation text carries explicit mechanical effects that will need a later conversion decision.
- The exact prompt framing used for source-era church material and unconverted manifestation mechanics.
- Any decision made inside this brief's latitude, stated as reversible with its reversal cost.

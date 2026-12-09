# Deeper deity wiring, part 1 — identity, relationships, and faith life

Job slug: `deity-depth-identity-faith-life`. Status: **PACKAGED AND QUEUED — do not start until the project manager releases it.** It follows the first deity wiring job and the starting-gear component pouch audit, in that order, unless Zach explicitly reorders the queue. Source: Zach's direction on 2026-12-08 to build the registry material left out of the compact extract as a deeper brief in one or two further parts. This is part 1 of 2.

The source extract travelling with this brief is `deity-depth-part-1-source-2026-12-08.md` (1,535 lines, 161,401 bytes, md5 `0a08790a8d6abb04efbebc0da32d078c`). Read that file for the work, including its favored weapons appendix. The full registry remains the source of truth behind the registry material, but do not try to read the full registry in chat.

## Goal (in play)

The Dungeon Master knows who the character's god is in the wider world — titles, aliases, home domain, superior, allies and foes, what followers are called, who may worship, the god's favored weapon, the god's story and character, how the faithful spend their days, which orders serve the faith, and how its priests dress in ceremony and on the road. A temple, priest, rival faith, or old alliance should feel specific to that god instead of generic.

## Background

The first deity wiring job adds the compact registry fields to the game's deity data and puts dogma, holy days, symbol, favored weapon, and major centers of worship into the regular-play Dungeon Master prompt. This job starts from that finished state. Survey the resulting deity data and prompt code before editing; do not assume the first job chose a particular file layout or field names.

The part 1 source extract carries the remaining identity and faith-life material for 55 unique deities:

- 46 deities with Faiths & Avatars entries. All 46 have name/pronunciation, titles, aliases, domain name, superior, allies, foes, worshippers' alignment, and affiliated orders in the extract.
- Description/history for 31 of those 46. The other 15 extracted entries do not carry a separate description field; leave it absent rather than inventing one.
- Day-to-day activities, priestly vestments, and adventuring garb for 13 deities.
- Follower-name information for the 50 Pyromaniac profiles: 42 names given, 8 explicitly not given. The five Faiths & Avatars deities without a Pyromaniac profile have no follower-name field in the registry.
- Nine Pyromaniac-only deities — Asmodeus, Corellon Larethian, Gwaeron Windstrom, Hoar, Jergal, Moradin, Red Knight, Savras, and Valkur — carry follower-name information only in the registry portion of this extract. They remain short profiles.
- A favored weapons appendix covering all 55 deities: 52 with a favored weapon, and Ao, Asmodeus, and Iyachtu Xvim explicitly blank in the approved sources. The appendix sources are Faiths and Pantheons first and Lost Empires of Faerûn for ancient or dead gods not covered there.

Most of the deeper material comes from Faiths & Avatars (1996), whose snapshot sits after the Time of Troubles. The game starts at −360 DR. Settled chronology still rules: a god dead in an era is dead, a god alive is alive, and the campaign date decides. Source-era relationships, churches, deaths, and historical claims must not be presented as automatically true at the campaign's current date.

## What to build

1. **Extend the deity data with the part 1 fields.** Add, where the source extract gives them: pronunciation, titles, aliases, domain name, superior, allies, foes, worshippers' alignment, follower name, favored weapon, description/history, day-to-day activities, affiliated orders, priestly vestments, and adventuring garb. Keep one canonical home or one shared lookup for the data; do not create divergent duplicate copies. Preserve every field added by the first deity job and every pre-existing field. A named avatar weapon stays distinct from the favored-weapon field.
2. **Preserve provenance.** Each deeper field or field block must retain which book it came from and the source page reference carried in the extract where one exists. Favored weapons retain their appendix source book. Faiths & Avatars material is source-era reference. Preserve wording such as “now dead” in stored data; do not silently rewrite it into a timeless claim.
3. **Carry the playable depth into the Dungeon Master prompt.** When a character's or companion's faith names a registry deity, the regular-play prompt includes the part 1 fields that exist for that god, in full, alongside the fields from the first job. Frame the block plainly as deeper faith lore from the source era, with the campaign date and established play winning over source-era claims. Absent faith means no deeper block. A non-registry faith keeps its existing behavior.
4. **Measure prompt size.** Report before-and-after prompt size for a realistic Lathander example, one sparser registry example, and blank faith. Do not implement a cap and do not silently truncate book text. If you judge a cap necessary, stop and name it as a decision for Zach in the report.
5. **Leave gaps as gaps.** Where the extract has no field, leave the field out for that deity and count it in the report. Do not fill description, follower name, vestments, or any other missing field from memory or another source.

## Out of scope

- Part 2 material: church structure and ranks, other manifestations, specialty priests, deity-specific spell names, and avatar source statistics.
- Converting specialty-priest powers, named spells, manifestation effects, or avatar statistics into active rules.
- Piety thresholds, piety-gaining acts, and piety mechanics.
- Wiring background story options into character creation.
- Pyromaniac archetypes, holy texts, and magic items.
- Faiths and Pantheons or Lost Empires of Faerûn material beyond the favored weapons appendix, and any other source not in the registry or appendix.
- Lengthening the nine Pyromaniac-only deities beyond the follower-name information and favored weapon in the extract.
- Creator interface redesign or player-facing display work beyond what the existing deity data already exposes.

## Acceptance criteria

- A test or data audit shows 55 registry deities handled: 46 with the core identity fields, description/history for 31, day-to-day activities/vestments/adventuring garb for 13, affiliated orders for 46, follower names given for 42 of the 50 Pyromaniac profiles with 8 explicitly not given, and favored weapons for 52 with Ao, Asmodeus, and Iyachtu Xvim blank.
- The nine Pyromaniac-only deities gain no invented deeper fields beyond the appendix favored weapon where one is given.
- A prompt test for Lathander shows titles, aliases, domain name, superior, allies, foes, worshippers' alignment, follower name, favored weapon, description, day-to-day activities, affiliated orders, vestments, and adventuring garb, with the source-era framing present.
- The same character with blank faith shows no deeper deity block; a non-registry faith is unchanged from before this job.
- Stored deeper fields retain book provenance and source page references.
- Fields and prompt behavior from the first deity job still pass; piety behavior is unchanged.
- Touched suites are green. Any red suite is reported exactly, with evidence whether it predates this job.

## Verification

Pull `phase-4-hybrid-combat` first; main is stale and must not be used. Follow the working-copy rule in the handoff document in force when this job starts. Build one job at a time. The builder runs only the suites this job touches; Zach runs the full gate. Commit and push the finished work and write the report to `docs/pm/reports/deity-depth-identity-faith-life-REPORT.md`.

## Decisions already made

- Zach asked for the omitted registry material to be built as a deeper brief in one or two further parts (2026-12-08). The two-part split is a project-manager decision.
- Zach approved adding favored weapons to part 1 (2026-12-08), sourced from Faiths and Pantheons first and Lost Empires of Faerûn for ancient or dead gods not covered there, source-tagged separately from the two faith books. Ao stays blank; named avatar weapons stay distinct from the favored-weapon field.
- Chronology matters and the campaign date rules (Zach, 2026-12-07). The Dead Three are not gods at the −360 DR start.
- Source-era lore is reference, not automatic current fact at an earlier campaign date (project-manager fence, vetoable at the gate).
- Missing registry fields stay missing; no invented lore or numbers.
- Book text carried into the prompt is included in full and measured, not silently truncated.
- Piety mechanics stay untouched.

## Report

Open with an Understanding section. Include the standard report sections from the handoff document, plus:

- Field counts by deity group, matching the acceptance numbers above.
- Every field left absent because the registry does not give it, grouped by field.
- Before-and-after prompt sizes for Lathander, one sparser registry deity, and blank faith.
- The exact source-era framing used in the prompt and one example showing how a source-era death or relationship claim is kept from overriding the campaign date.
- Any decision made inside this brief's latitude, stated as reversible with its reversal cost.

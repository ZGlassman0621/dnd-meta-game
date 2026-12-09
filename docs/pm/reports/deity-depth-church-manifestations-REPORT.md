# Report — deity-depth-church-manifestations: church structure, manifestations and specialist priests (part 2 of 2)

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master. When a character's or companion's faith names a registry god, the DM prompt already carries that god's book text and (part 1) deeper lore. This job adds the rest of the Faiths & Avatars material from the part 2 extract: how the god shows favor or displeasure (manifestations), how the church is organised, what the god's specialist priests are called, and the spells the book names for the faith.

Two things matter most. First, everything is second-edition, 1996 source material, so it goes to the DM as reference that the campaign date and established play override. Second, the book's mechanics (manifestation damage, saves, healing, compulsions; specialty-priest requirements, spheres and powers; avatar statistics) are stored but are not rules in this game. The prompt carries only the playable parts and says so.

Differences from the brief, none blocking:
- The brief counts "manifestations for 46" and "specialty-priest summaries for 13". In the extract, Ao's manifestations line reads "Not given" and Ao's specialty-priest line reads "None". So there are 45 manifestation texts and 12 specialty-priest summaries; Ao is the 46th and 13th **entry** in each, stored as an explicit statement of absence. Spell lines match: 41 entries, of which Oghma and Ao state none, so 39 name spells.
- **Working copy:** the handoff in force (`HANDOFF-2026-12-08.md`) puts the Mac as working copy "until the desktop returns December 9". Today is December 9, so the date is ambiguous. I built, committed and pushed from the Mac on `phase-4-hybrid-combat`, as your message instructed. Flagging it in case the PC should have been used.
- The brief says run only the touched suites; the handoff says run the full suite. I followed the brief (and your message): touched suites only. Zach runs the full gate.

## Verdict

BUILT + GREEN (touched suites). Full `npm test` not run, by instruction.

## Files changed

| File | Size | New / edited |
|---|---|---|
| `client/src/data/deities.json` | 673,269 B | edited (+1,067 lines; existing fields untouched) |
| `server/services/deityService.js` | 11,233 B | edited (new `churchLines`, called after `deeperLoreLines`) |
| `tests/deity-depth-church-manifestations.test.js` | 11,538 B | new |
| `docs/pm/deity-depth-church-manifestations/BRIEF.md` | — | new (brief placed as asked) |
| `docs/pm/reports/deity-depth-church-manifestations-REPORT.md` | — | new (this file) |
| `CLAUDE.md` | — | edited (Gods section) |
| `package.json`, `client/package.json` | — | version 1.0.250 → 1.0.251 |

No migration. No new data file: the fields live on each god's existing `depth` block (one canonical home), generated deterministically from the extract by a throwaway script so the wording is the extract's, not retyped.

## What was built (in play)

When a character or companion follows a registry god, the DM now also sees:
- **How the god shows favor or displeasure**: the full manifestation text, framed as signs, omens and presence.
- **The church**: structure and ranks in full, for the 13 gods where the book gives one (e.g. Lathander's Awakened → Dawnbringer → … → Sunrise Lord).
- **Specialist priests**: just the name ("Morninglords", "Airwalkers", "Sunlords/Sunladies"), as story identity.
- **Spells named for the faith**: names only (e.g. Lathander's Rosemantle, Rosetouch, Sunrise …), not implemented.

Blank faith, a non-registry faith, a mortal-era Dead Three god at −360 DR, and the nine short profiles all get exactly what they got before.

Stored but never sent to the DM: specialty-priest requirements, spheres and powers, spell levels, and Lathander's avatar statistics and Dawnspeaker detail (`avatarSource`).

## Test results

Touched suites, run with `npm test <name>`:
- `deity-depth-church-manifestations.test.js` (new): **54/54**
- `deity-depth-identity-faith-life.test.js`: 60/60
- `deity-registry-wiring.test.js`: 101/101
- Deity group total: 3/3 files, 215 assertions, 0 failed
- Other suites that mention faith or deity text, all green: `dm-prompt-builder`, `creator-round-3`, `creator-test-notes-*-client` group (4 files, 175 assertions), `gray-out-client` (35/35), `repo-check-fixes-alignment-lifestyle`
- `cd client && npx vite build`: built clean
- Full `npm test`: **not run** (brief: Zach runs the full gate)

Field counts (asserted in the new test):

| Field | Count |
|---|---|
| Other manifestations | 45 texts + Ao "not given" = 46 entries |
| Church structure | 13 |
| Specialty-priest summaries | 12 + Ao "none" = 13 entries |
| Deity-specific spell lines | 41 entries (39 name spells; Oghma and Ao state none) |
| Avatar source detail | 1 (Lathander) |
| Nine short profiles | 0 part 2 fields |

## Prompt size (characters, level-3 human cleric, 1492 DR)

| Faith | Before | After | Added |
|---|---|---|---|
| Blank | 58,559 | 58,559 | 0 |
| Lathander (church, specialist priests, spells) | 66,173 | 70,332 | +4,159 |
| Tempus (manifestations + spells, no church or specialist priests) | 64,243 | 66,109 | +1,866 |
| Bahamut (non-registry) | 58,576 | 58,576 | 0 |

Across all 55 registry gods the whole deity block is now: largest +20,823 (Istishia), +19,844 (Moander), +18,331 (Myrkul); median +8,497; smallest +18. These are the total over a blank faith (parts 1 and 2 together). Nothing is capped or truncated. **No cap is proposed**, but Istishia's roughly 20k characters (about 5k tokens) is the heaviest case against a 65,536-token window; Zach may want to see that number.

## Not done / still open

Every brief item was built. Gaps left as gaps (not filled from anywhere):
- **Manifestations**: Ao (extract says "Not given").
- **Church structure**: absent for 33 of the 46 (all but Lathander, Akadi, Amaunator, Ao, Grumbar, Ibrandul, Istishia, Iyachtu Xvim, Leira, Moander, Myrkul, Shaundakul, Bhaal).
- **Specialty priests**: absent for 33 of the 46; Ao's extract states "none" (kept as `specialtyPriestsNone`).
- **Spell-name lines**: absent for Shar, Beshaba, Azuth, Lliira, Kossuth (no line in the extract); Oghma and Ao state none.
- **Avatar source detail**: absent for everyone but Lathander (by design of the extract).
- **The nine short profiles** (Asmodeus, Corellon Larethian, Gwaeron Windstrom, Hoar, Jergal, Moradin, Red Knight, Savras, Valkur): nothing added.
- Church provenance carries the whole entry's page range (e.g. Lathander pp. 90–92), because the extract gives one range per god, not per section.

## Exact prompt framing

Manifestations (every god with text):
> How X shows favor or displeasure: SIGNS AND OMENS, source-era reference from [book], [pages]. Use these as imagery for a sign, an omen or a felt presence, and for what the god's attention means to the faithful. The book also states game effects for some of them (damage, saving throws, compulsions, healing, penalties, powers); those are NOT rules in this game. Narrate the sign and its meaning only: never apply, roll for or enforce such an effect, and never change HP, conditions or abilities because of it. The campaign date (Y DR) and play come first; a creature, a being or an event named here appears only if Y DR and play allow it.

Church structure:
> Church of X: SOURCE-ERA REFERENCE from [book], [pages], written for the years after the Time of Troubles (1358-1369 DR). It is background, not current fact. The campaign date (Y DR) and what has been established in play come first: who holds power, which church or order exists, who leads it, whether it still stands and whether X is alive are true only if Y DR and play agree, and anything that happens after Y DR has not happened yet. Rules-style wording in it (turn undead, alignments, proficiencies, spheres) is second-edition book wording, not rules here. Use the structure and ranks to make a temple feel specific; do not state it as fact where it conflicts.

Specialist priests:
> the books call X's specialist priests "N" (a second-edition term). It names who they are in the story only: there is no such character option here, and they have no powers beyond what play has established.

Spells:
> Spells the books name as belonging especially to this faith (names only: they are not implemented, so give none of them a level or an effect and do not grant them to anyone): …

With no year, "the campaign date" replaces "Y DR".

## Deities whose manifestation text carries explicit mechanical effects (for a later conversion decision)

Stated numbers or effects (strongest first):
- **Iyachtu Xvim**: 5d6 lightning with a save, a 70-ft snake form with MV, THAC0, 72 HP, bite 5d6, tail spike 8d4, −2 attack.
- **Myrkul**: skull AC 3, MV Fl 27, vanishes at 66 damage; scimitar 1d8+8 and Strength loss.
- **Bhaal**: bone daggers at THAC0 4, skull MV Fl 16, darkness 15' radius, urge to slay on a failed save (up to a dozen lawful evil targets).
- **Kelemvor**: arm Strength 24, chill touch, dispels or animates dead within 90 ft with no save.
- **Beshaba**: laughter like a banshee's wail; −6 on saves and ability checks for 1d4 days.
- **Umberlee**: waves for damage and drowning saves within 160 ft; wind four times a day.
- **Mask**: vanishes at 20+ damage; choking; locks and bindings crumble.
- **Talos**: lightning, healing, spells, temporary infravision, flight, X-ray vision.
- **Amaunator**: 13 giant hyenas at maximum HP, Morale 20.
- **Lathander**: heals all wounds, purges disease, poison, curses, compulsions, fear; resurrection survival automatic.
- **Ilmater**: heals and regenerates; frees the tortured; named destructive spells for about a turn.
- **Eldath, Helm, Shar, Selûne, Moander** (77-hit-point threshold, dormancy durations): healing, protective, or timing effects.

Lighter, spell-casting or telekinesis only: Azuth, Deneir, Gond, Mielikki, Mystra, Silvanus, Torm, Tyr, Tempus, Lliira, Talona, Ibrandul, Akadi, Leira, Shaundakul, Kossuth, Oghma. All are covered by the same prompt fence.

## Decisions made (reversible, for veto)

1. **Storage on `depth`, not a new file.** One canonical home with part 1. Reversal: move the keys; about an hour, plus test paths.
2. **Ao stored as explicit statements** (`manifestationsNotGiven`, `specialtyPriestsNone`) rather than empty or invented fields. Reversal: delete two keys per entry.
3. **Spell names only in the prompt** (levels and the "full spell text not transcribed" note dropped; verbatim line kept in `spells.text`). Levels are second-edition numbers and the brief forbids inventing 2024 ones. Reversal: send `spells.text` instead; one line.
4. **Iyachtu Xvim's DM-permission sentence** ("Dungeon Masters may wish to allow any or all of the spells exclusive to the church of Bane…") is kept in stored `spells.text` but not sent. Reversal: same one line.
5. **Church structure is sent in full including its 2e rules wording** (turn undead, alignment, proficiencies), as the brief says "in full", with the fence sentence naming that wording as not rules. Reversal: strip those sentences in a derived field; about half a day, and it would break the "whole" rule.
6. **Part 2 reuses part 1's page ranges** where the extract gives the same range, so the existing format ("p. 30; intro pp. 15–16") is kept.
7. **Quench the spirit** (Myrkul) added to the name list in lowercase as the extract writes it, since the entry's line gives it in a clause after the numbered spells.

## Needs Zach's decision

1. **Do you want any cap on prompt size?** Not built, per the brief. Istishia's deity block adds about 20,800 characters over a blank faith (about 5,200 tokens of a 65,536-token window); Moander and Myrkul are near 19,000 and 18,000. I checked every registry god's size; there is no god big enough to threaten the window alone. Unclear: whether a party of several heavily-detailed faiths at once matters to you. Companions each carry their own block.
2. **Lathander at −360 DR.** His church and manifestations are framed as source-era reference, like his part 1 lore. But Amaunator is alive then and Lathander does not yet exist as a god (rebirth in 1385 DR). The current code has no "not yet a god" gate for him, only for the Dead Three, so a −360 DR Lathander follower still gets his church text (framed as not binding). Do you want the same kind of gate? That is a different job; I did not touch it.

## How to verify

- `npm test deity` should show 3/3 green (54, 60, 101 assertions). Then Zach's full `npm test`.
- `node` one-liner: `import('./server/services/deityService.js').then(m=>console.log(m.deityPromptLines('Lathander',-360).join('\n')))` shows manifestations, church (framed against −360 DR), "Morninglords" and the seven spell names, and no "Wisdom 14", "Fighter 36" or "(1st)".
- No visible change at :5173 (prompt-only and data work).

## Verification evidence

Branch `phase-4-hybrid-combat`, Mac repo `/Users/zach/Documents/DnD Meta Game`, base commit `794a3bf`. Work commit `2c345b5`, pushed to `origin/phase-4-hybrid-combat`. The SHA-256 list below is of the files at that commit; this report is amended in a follow-up commit that adds only this line.

SHA-256:
- `client/src/data/deities.json`: `800ca848e0b4eac0f2c1a0d01434d7752c184ddb7b375e95510ca9d25938d156`
- `server/services/deityService.js`: `b7f21b20611e5800337cbe0a2216aace37967f2a3373812d73ebc35ae3438d0f`
- `tests/deity-depth-church-manifestations.test.js`: `bec7283a5807dc1adba477a76cc50593d5c21ef6a5f1acff678a05a9a70ade0f`
- `CLAUDE.md`: `eb473f1ff32a1cf772c98f24bda223bb53fda1864895307e10bc3424d9ef5608`
- `package.json`: `aaa338b43c2aab27488a1eb530cc7591eff71e66fd7746094fd7f92bc8e8f578`
- `client/package.json`: `0b237a8bae58f7cea2ec8f941699c8e090752f2bd567f1a1c16160d85f1e55cc`
- `docs/pm/deity-depth-church-manifestations/BRIEF.md`: `4ea2b6fac0452cbf0eb366c0879b7e1d28ac2492218a51651fb77d9d3887e940`

Source extract md5 checked: `aaeb959a34dc03cf9fc77ea9ef9c2905` (matches the brief; 531 lines, 130,285 bytes).

Cost and usage: not measurable from inside the session.

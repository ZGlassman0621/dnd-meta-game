# Report — component-pouch-starting-equipment

## Understanding

Since v1.0.248 a caster with no component pouch, no focus and not the material in the pack is refused a material spell. This job asks whether any class that can cast material spells starts the game without one of those, and to add a Component Pouch where it does. Fighter, Rogue and Barbarian do not cast, and Spellshot, Warden and Blood Hunter are not in the game right now, so none of those six packages is touched.

Where the brief and the code differ: **nothing needed adding.** Every casting class's package already satisfies the check. The brief's list of six was right, but they are all non-casters or out of the game. The one thing built is a test that pins this.

## Verdict

**AUDIT DONE, NO PACKAGE CHANGED, GREEN on the suites run.** The full gate has not been run (Zach runs it).

Working copy: Mac (`/Users/zach/Documents/DnD Meta Game`), branch `phase-4-hybrid-combat`. The brief's Mac override ends on 2026-12-09 (today); no PC copy was available in this session, and the Mac is where the deity job landed, so I built here. If the PC-only rule is back in force, pull this commit there. Release condition in the courier note (deity full gate green) is Zach's; I took the request to run the job as the release. No Amaunator fix (paste-in A).

## How I checked

`isFocusOrPouch` in `server/services/spellComponentService.js` is the possession check. It accepts a Component Pouch, any named focus (Crystal, Orb, Rod, Staff, Wand; Sprig of Mistletoe, Wooden Staff, Yew Wand; Amulet, Emblem, Reliquary), and four class-only substitutes: bard (any instrument), artificer (artisan tools or Thieves' Tools), wizard (Spellbook), magus (Astrolabe).

I resolved every starting option through the real `resolvePackage`, under **every combination of picks** (nested choices included), and ran each resulting inventory through that check.

## Packages checked

| Class | Combinations | Without pouch/focus | Finding |
|---|---|---|---|
| Bard | 10 | 0 | the instrument choice satisfies the bard check |
| Cleric | 3 | 0 | holy symbol |
| Druid | 1 | 0 | Wooden Staff |
| Paladin | 3 | 0 | holy symbol |
| Ranger | 1 | 0 | Sprig of Mistletoe |
| Sorcerer | 1 | 0 | Crystal |
| Warlock | 1 | 0 | Orb |
| Wizard | 1 | 0 | Staff and Spellbook |
| Artificer | 64 | 0 | Thieves' Tools and Tinker's Tools (artificer substitute) |
| Blackguard | 1,944 | 0 | holy symbol in every path |
| Magus | 756 | 0 | its Focus choice includes Arcane, Druidic or a Component Pouch |
| Barbarian, Fighter (A, B), Rogue | 1 each | all | non-casters — left alone per Zach |
| Blood Hunter, Spellshot, Warden | 1 / 24 / 1,872 | all | not in the game — left alone per Zach |
| Monk, Duelist, Pugilist, Scholar, Warlord | 27 / 48 / 704 / 34 / 444 | all | **not in the brief's list.** None has spellcasting in `classes.json`; they need nothing |

**Added: nothing.** No equipment, price or mechanic was changed.

## Findings to name (not built)

1. **Gold fork.** A caster who takes the gold fork instead of the package gets no pouch or focus, because the fork drops every package item (`deriveCreatorNextStage5`, `server/routes/character.js`; a wizard gets only a Spellbook). The fork's gold covers a 25 gp pouch for every casting class that has one (smallest: Sorcerer 50, Wizard 55), but the player has to know to buy it.
2. **Later casters.** Eldritch Knight, Arcane Trickster, Spellwarden, Warrior of the Mystic Arts and species spells are not given a pouch. This works as the brief expects, with two soft spots:
   - The refusal is clear: "Carry a Component Pouch or a spellcasting focus, or the material itself." (`spellComponentService.js`), and `isFocusOrPouch` accepts any held pouch or focus whatever the class.
   - A Component Pouch is a known item at 25 gp (`lookupItemByName`, so the DM can sell it), but a **generated general merchant stocks it only by chance — 23 of 300 trial inventories (about 8%)**. Nothing guarantees a shop with one.
3. **Shop name matching.** The same lookup does a partial-name match. "Crystal" resolves to Crystal Ball (15,000 gp), "Amulet" to Clockwork Amulet (150 gp), and "Arcane Focus" and "Sprig of Mistletoe" resolve to nothing. So only the pouch is reliably buyable by name; a later caster cannot buy a cheap focus that way.
4. **Blood Hunter's Crimson Rite weapon** (the builder's example of a class focus the game does not store) is named here, not built. Blood Hunter is out of the game and has no spellcasting entry.

Whether to add a grant at subclass choice, guarantee pouch stock, or fix the partial match is a design call for Zach.

## Files changed

| File | New/edited |
|---|---|
| `tests/starting-package-pouch.test.js` | new — 33 assertions: every casting class's every option under every pick combination carries a recognised pouch or focus |
| `docs/pm/component-pouch-starting-equipment/BRIEF.md` | new — the brief, md5 `8dcc7e6018fb3028713dc048dbf560a4`, matching the courier note |
| `docs/pm/reports/component-pouch-starting-equipment-REPORT.md` | new — this report |

No app code changed, so no version bump (still 1.0.249) and no migration.

## Tests run

- `npm test starting-package-pouch`: 33 passed, 0 failed.
- `npm test package-resolution`: 451 passed, 0 failed.
- `npm test light-and-components`: 72 passed, 0 failed.

Full `npm test` not run; Zach runs it.

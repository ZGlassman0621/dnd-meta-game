# Species trait mechanics — the engine counts and applies them

Job slug: `species-trait-mechanics`. **MVP-blocking** (Zach, 2026-12-02): the standing rule is that nothing mechanical is narrative-only, and the species-2024-rebuild report lists species traits the engine does not count or apply. Sequenced after Zach's gate on the species rebuild; ahead of the ancestry-feat refit.

Source text: `docs/pm/species-2024-rebuild/phb-species-pp186-197-transcription-2026-11-24.md` (already in the repo). Zach's printed book settles any difference.

## The gap (from the rebuild report)

Prompt text only today; the engine does not count or apply: Breath Weapon uses and damage, Healing Hands, Celestial Revelation, Draconic Flight, Stonecunning uses, Halfling Luck, Gnomish Cunning, species damage resistances. Plus three siblings from the same report: companions get neither species spells nor Dwarven Toughness; a mixed Wood Elf lineage's 35 ft is not written to stored speed; mixed lineage cantrips are not added to known cantrips.

## Work — per trait, engine-side

Uses pools live in `species_uses_json` (migration 127) or wherever the rebuild put them; long rests restore them. The player still rolls their own dice — the engine calculates, counts, and applies.

1. **Breath Weapon (Dragonborn):** uses per long rest = Proficiency Bonus, counted and spent; damage 1d10 rising to 2d10/3d10/4d10 at levels 5/11/17; shape chosen each use (15-foot cone or 30-foot line); Dexterity save DC 8 + Constitution modifier + Proficiency Bonus; replaces one attack. Damage type from the dragon pick.
2. **Healing Hands (Aasimar):** once per long rest, counted; heals d4s equal to Proficiency Bonus; applied to the target's Hit Points.
3. **Celestial Revelation (Aasimar, level 3+):** once per long rest, counted; 1-minute state with the form chosen at each use; extra damage equal to Proficiency Bonus once per turn on a hit (type by form); Heavenly Wings grants Fly Speed equal to Speed for the duration; Inner Radiance sheds light and deals Proficiency Bonus radiant damage to creatures within 10 feet at end of turn; Necrotic Shroud forces the Charisma save (DC 8 + Charisma modifier + Proficiency Bonus) or Frightened until end of next turn.
4. **Draconic Flight (Dragonborn, level 5+):** once per long rest, counted; 10-minute Fly Speed equal to Speed; ends early on retraction or Incapacitated.
5. **Stonecunning (Dwarf):** uses per long rest = Proficiency Bonus, counted; 10-minute tremorsense state (60 feet through stone) the DM reads when deciding what the character can detect.
6. **Halfling Luck:** when the player rolls a 1 on a d20 test, the engine requires the reroll and takes the new roll (the player rolls it; the engine records that the reroll happened and uses the second value).
7. **Gnomish Cunning:** advantage applied on Intelligence, Wisdom, and Charisma saving throws.
8. **Species damage resistances:** applied in damage resolution by type, from species and lineage (dragonborn ancestry type; tiefling legacy type; dwarf poison; aasimar necrotic and radiant; and any other MVP species resistance in the registry).
9. **Siblings from the same report:** companions get species spells and Dwarven Toughness like player characters; mixed Wood Elf lineage writes 35 ft to stored speed; mixed lineage cantrips are added to known cantrips. Mixed Drow lineage: the lineage's 120-foot Darkvision applies only if the character has the Darkvision power (PM decision, vetoable — the lineage improves a sense, it doesn't grant one).
10. **Survey:** sweep every MVP species trait in the registry for mechanics the engine still doesn't apply (Warforged, Half-Orc, Half-Elf included). Fix same-family gaps in this job; anything larger gets named in the report, not silently left.

## Gate

Builder runs only the suites it touches; Zach runs the full gate. Report to `docs/pm/reports/species-trait-mechanics-REPORT.md`, opening with an Understanding section, with a per-trait table: counted, applied, tested.

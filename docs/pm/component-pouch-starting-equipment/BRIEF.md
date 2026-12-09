# Brief — component-pouch-starting-equipment: every class that can cast material spells starts with a pouch or focus

## Status
Approved by Zach, 2026-12-07 (voice call). Small fix job, queued behind the deity wiring job. One job at a time.

## Background
The light-and-components job (v1.0.248) made material components real: a caster with no component pouch, no focus, and no material in the pack is refused a material spell, and the refusal tells the player what to do. The builder checked the starting packages against the new check and found six whose classes have nothing it recognises: Spellshot, Warden, Blood Hunter, Fighter, Rogue, Barbarian.

Zach's ruling (2026-12-07): Fighter, Rogue and Barbarian do not cast spells, so their packages need nothing. Spellshot, Warden and Blood Hunter are not in the game right now, so their packages need nothing either. But any class in the game that CAN cast material spells must start with a Component Pouch (or its own focus) in its starting equipment.

## What to build
1. Audit every starting equipment package in the game against the new possession check. For each package belonging to a class that can cast material spells: confirm it contains a Component Pouch, a focus the check recognises, or the class's own focus. Add a Component Pouch where one is missing.
2. Do not touch the Fighter, Rogue or Barbarian packages. Do not touch Spellshot, Warden or Blood Hunter — they are not in the game right now.
3. Do not invent a focus for a class whose book text names one the game does not store. If you find one (the builder already named the Blood Hunter's Crimson Rite weapon as an example), name it in the report instead of building it.
4. Change nothing else. No mechanics, no prices, no other equipment.

## The later-caster edge (report, don't build)
A character can gain spellcasting after creation — a Fighter taking Eldritch Knight, a Rogue taking Arcane Trickster, a species spell with a material component. Confirm in the report how such a character gets a pouch: the refusal message already tells the player what to do, and a Component Pouch is buyable in play. If that path is broken anywhere (no pouch sold, refusal message unclear), name it in the report. Do not build a grant at subclass choice — that is a design call, not this job.

## Acceptance
- Every starting package for a class that can cast material spells contains a pouch or a recognised focus.
- Fighter/Rogue/Barbarian packages unchanged; Spellshot/Warden/Blood Hunter untouched.
- Touched suites green.

## Report
Write `docs/pm/reports/component-pouch-starting-equipment-REPORT.md`, opening with an Understanding section. List every package checked, what was added (or confirm nothing was needed), and the later-caster finding. Builder runs only the suites this job touches; Zach runs the full gate on the Mac.

## Working copy
Mac is the working copy until the desktop returns December 9 (Zach, 2026-12-02): build, commit and push from the Mac on branch `phase-4-hybrid-combat` (pull first; main is stale). Do not wait on the PC version. This override supersedes any "PC copy is the only working copy" line in the handoff until December 9.

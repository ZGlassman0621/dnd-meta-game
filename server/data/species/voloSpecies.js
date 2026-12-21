// server/data/species/voloSpecies.js — species registry book file (2026-11-04).
//
// One entry per species, full mechanics, ASI as-written from the 2014 book
// and flagged legacy (asiLegacy) — NO 2024 conversion in this build, per
// the Races design. Variant trait lists are FULL lists (base traits
// repeated plus variant extras, as the legacy client list stored them);
// `replaces[]` names the base traits a variant supersedes so readers
// never double-count. `resolvedASI` is the TOTAL static bonus for that
// species+variant — runtime never sums base + variant (that sum is the
// old double-count bug: dragonborn +4/+2, half-elf Cha doubled).
// `choice: N` in an ASI means N x +1 the player picks (Stage 4's job).
// Gnome is authored fresh on the 2014 PHB baseline (the legacy list
// omitted it) — confirm wording against Zach's physical handbook at
// the gate, like the Batch 4 subclass numbers. Later book files merge
// by species id (variants + origins union); they never edit this file.
import { AASIMAR_TRAITS, AASIMAR_GRANTS } from './base2024.js';
import { AASIMAR_PATH_VARIANTS } from './aasimarPaths.js';

export const VOLOSPECIES = [
  {
    id: "aasimar",
    name: "Aasimar",
    description: "Humans touched by the divine — descendants, hosts, or chosen of celestial beings. Aasimar look human with subtle luminous traits: metallic hair, piercing eyes, a faint glow in low light. Their souls answer to a guiding celestial, and the relationship shapes who they become.",
    size: "Medium",
    sizes: ["Medium", "Small"],
    speeds: { walk: 30 },
    languages: ["Common", "Celestial"],
    traits: AASIMAR_TRAITS,
    grants: AASIMAR_GRANTS,
    abilityScoreIncrease: {},
    source: "Player's Handbook (2024)",
    origins: ["Forgotten Realms"],
    innateSpells: [{"name": "Light", "level": 0, "uses": "at will"}],
    // HOMEBREW HB-AASIMAR-PATHS (aasimarPaths.js): the creation-time path. Hidden by the flag in speciesService.
    variantRequired: true,
    variantLabel: "Celestial Path",
    variants: AASIMAR_PATH_VARIANTS,
  },
];

// server/data/species/phbSpecies.js — species registry book file (2026-11-04).
//
// One entry per species, full mechanics. Dragonborn, Dwarf, Elf and Gnome are
// the 2024 Player's Handbook entries (species-2024-rebuild, 2026-12-02): no
// species ability scores, and the trait text lives in base2024.js so the other
// books' variants build on the same base. Variant trait lists are FULL lists;
// `replaces[]` names the base traits a variant supersedes so readers never
// double-count. `resolvedASI` is the TOTAL static bonus for that
// species+variant — runtime never sums base + variant. `variantRequired`
// marks a species whose lineage must be chosen. Later book files merge by
// species id (variants + origins union); they never edit this file.
import {
  DRAGONBORN_TRAITS, DRAGONBORN_GRANTS, DWARF_TRAITS, DWARF_GRANTS,
  ELF_TRAITS, ELF_GRANTS, ELF_LINEAGE_VARIANTS,
  GNOME_TRAITS, GNOME_GRANTS, GNOME_LINEAGE_VARIANTS,
} from './base2024.js';

export const PHBSPECIES = [
  {
    id: "dragonborn",
    name: "Dragonborn",
    description: "Proud, draconic humanoids walking upright with scaled hides, clawed hands, and reptilian features. Each dragonborn carries the blood of one of the great dragons; their ancestry grants a breath weapon and colors their outlook — chromatic (often cruel and cunning) or metallic (often honorable and just).",
    size: "Medium",
    speeds: { walk: 30 },
    languages: ["Common", "Draconic"],
    traits: DRAGONBORN_TRAITS,
    grants: DRAGONBORN_GRANTS,
    abilityScoreIncrease: {},
    source: "Player's Handbook (2024)",
    origins: ["Forgotten Realms"],
    innateSpells: [],
    variants: [],
  },
  {
    id: "dwarf",
    name: "Dwarf",
    description: "Stout, bearded, mountain-bred folk who prize craft, clan, and ancient grudges. Dwarves live well over two centuries, building deep halls of stone and passing down hammer and heirloom across generations. They are slow to anger, slow to trust, and absolutely loyal once won.",
    size: "Medium",
    speeds: { walk: 30 },
    languages: ["Common", "Dwarvish"],
    traits: DWARF_TRAITS,
    grants: DWARF_GRANTS,
    abilityScoreIncrease: {},
    source: "Player's Handbook (2024)",
    origins: ["Forgotten Realms"],
    innateSpells: [],
    variants: [],
  },
  {
    id: "elf",
    name: "Elf",
    description: "Graceful, long-lived inhabitants of the forests, hills, and Underdark. Elves live seven centuries or more and do not sleep — they meditate in a half-dreaming trance for four hours a night. Their patience, keen senses, and fey ancestry lend them an otherworldly distance from shorter-lived kin.",
    size: "Medium",
    speeds: { walk: 30 },
    languages: ["Common", "Elvish"],
    traits: ELF_TRAITS,
    grants: ELF_GRANTS,
    abilityScoreIncrease: {},
    source: "Player's Handbook (2024)",
    origins: ["Forgotten Realms"],
    innateSpells: [],
    variantRequired: true,
    variantLabel: "Elven Lineage",
    variants: ELF_LINEAGE_VARIANTS,
  },
  {
    id: "gnome",
    name: "Gnome",
    description: "Small, clever folk who love ingenious devices, hidden magic, and good company. Gnomes are curious, cheerful, and hard to surprise — and their wits have kept them alive in a world of much larger neighbors.",
    size: "Small",
    speeds: { walk: 30 },
    languages: ["Common", "Gnomish"],
    traits: GNOME_TRAITS,
    grants: GNOME_GRANTS,
    abilityScoreIncrease: {},
    source: "Player's Handbook (2024)",
    origins: ["Forgotten Realms"],
    innateSpells: [],
    variantRequired: true,
    variantLabel: "Gnomish Lineage",
    variants: GNOME_LINEAGE_VARIANTS,
  },
];

// server/data/species/base2024.js — the 2024 base of the seven species rebuilt
// by species-2024-rebuild (2026-12-02).
//
// Source: docs/pm/species-2024-rebuild/phb-species-pp186-197-transcription-
// 2026-11-24.md (2024 PHB pp. 186–197). Zach's printed book settles any
// difference.
//
// Variants in this file's species and in the other book files build their full
// trait lists from these constants, so a variant never restates the base in
// its own words (the way the 2014 lists did, and drifted). A variant's grants
// REPLACE the base grants, so each one starts from the base grants too.

const SLOTS = 'each castable once per long rest without a spell slot, and also with your spell slots';

export const CASTING_ABILITY = { choose: 1, from: ['int', 'wis', 'cha'] };

export const KEEN_SENSES_SKILLS = ['insight', 'perception', 'survival'];

const without = (traits, ...dropped) => traits.filter((t) => !dropped.includes(t));

// Every species lists its traits in one order: Darkvision first (it follows
// Languages on screen), then the rest.
const darkvisionFirst = (traits) => [
  ...traits.filter((t) => t.startsWith('Darkvision')),
  ...traits.filter((t) => !t.startsWith('Darkvision')),
];

/** A variant of a rebuilt species: the base minus what it replaces, plus its own. */
export function onBase(base, replaces, added) {
  return { traits: darkvisionFirst([...without(base, ...replaces), ...added]), replaces: [...replaces] };
}

// --- Aasimar (p. 186) ------------------------------------------------------
export const AASIMAR = {
  darkvision: 'Darkvision (60 ft)',
  resistance: 'Celestial Resistance - Resistance to Necrotic and Radiant damage',
  healing: 'Healing Hands - As a Magic action, touch a creature and roll a number of d4s equal to your Proficiency Bonus; it regains that many Hit Points. Once per long rest',
  light: 'Light Bearer - You know the Light cantrip; Charisma is your spellcasting ability for it',
  revelation: 'Celestial Revelation - From character level 3, transform as a Bonus Action for 1 minute (or until you end it), choosing the form each time; once per long rest. Once on each of your turns you can deal extra damage equal to your Proficiency Bonus to one target you damage with an attack or spell. Heavenly Wings: a Fly Speed equal to your Speed, extra damage Radiant. Inner Radiance: you shed Bright Light 10 feet and Dim Light 10 feet more, each creature within 10 feet takes Radiant damage equal to your Proficiency Bonus at the end of each of your turns, extra damage Radiant. Necrotic Shroud: creatures other than your allies within 10 feet succeed on a Charisma save (DC 8 + Charisma modifier + Proficiency Bonus) or are Frightened until the end of your next turn, extra damage Necrotic',
};
export const AASIMAR_TRAITS = [AASIMAR.darkvision, AASIMAR.resistance, AASIMAR.healing, AASIMAR.light, AASIMAR.revelation];
export const AASIMAR_GRANTS = { senses: ['darkvision 60 ft'], resistances: ['necrotic', 'radiant'] };

// --- Dragonborn (p. 187) ---------------------------------------------------
export const DRAGONBORN = {
  ancestry: 'Draconic Ancestry - Choose the kind of dragon you descend from; it sets your Breath Weapon damage type and your Damage Resistance',
  breath: 'Breath Weapon - When you take the Attack action, you can replace one attack with a 15-foot Cone or a 30-foot Line 5 feet wide (choose each time). Dexterity save (DC 8 + Constitution modifier + Proficiency Bonus): 1d10 damage of your ancestry’s type, half on a success; 2d10 at level 5, 3d10 at level 11, 4d10 at level 17. Uses equal to your Proficiency Bonus per long rest',
  resistance: 'Damage Resistance - Resistance to the damage type of your Draconic Ancestry',
  darkvision: 'Darkvision (60 ft)',
  flight: 'Draconic Flight - From character level 5, as a Bonus Action sprout spectral wings for 10 minutes (until you retract them or are Incapacitated), with a Fly Speed equal to your Speed. Once per long rest',
};
export const DRAGONBORN_TRAITS = [DRAGONBORN.darkvision, DRAGONBORN.ancestry, DRAGONBORN.breath, DRAGONBORN.resistance, DRAGONBORN.flight];
export const DRAGONBORN_GRANTS = { senses: ['darkvision 60 ft'] };

// --- Dwarf (p. 188) --------------------------------------------------------
export const DWARF = {
  darkvision: 'Darkvision (120 ft)',
  resilience: 'Dwarven Resilience - Resistance to Poison damage, and Advantage on saving throws to avoid or end the Poisoned condition',
  toughness: 'Dwarven Toughness - Your Hit Point maximum increases by 1, and by 1 again whenever you gain a level',
  stonecunning: 'Stonecunning - As a Bonus Action, gain Tremorsense 60 feet for 10 minutes while you are on or touching a stone surface, natural or worked. Uses equal to your Proficiency Bonus per long rest',
};
export const DWARF_TRAITS = [DWARF.darkvision, DWARF.resilience, DWARF.toughness, DWARF.stonecunning];
export const DWARF_GRANTS = { senses: ['darkvision 120 ft'], resistances: ['poison'] };

// --- Elf (pp. 189–190) -----------------------------------------------------
export const ELF = {
  darkvision: 'Darkvision (60 ft)',
  lineage: `Elven Lineage - Choose Drow, High Elf, or Wood Elf: a level 1 benefit, then a spell at character levels 3 and 5 that you always have prepared, ${SLOTS}. Intelligence, Wisdom, or Charisma (chosen with the lineage) is your spellcasting ability for them`,
  fey: 'Fey Ancestry - Advantage on saving throws to avoid or end the Charmed condition',
  keen: 'Keen Senses - Proficiency in the Insight, Perception, or Survival skill',
  trance: 'Trance - You don’t need to sleep, and magic can’t put you to sleep; you can finish a Long Rest in 4 hours of trancelike meditation, staying conscious',
};
export const ELF_TRAITS = [ELF.darkvision, ELF.lineage, ELF.fey, ELF.keen, ELF.trance];
export const ELF_GRANTS = { skills: [{ choose: 1, from: KEEN_SENSES_SKILLS }], senses: ['darkvision 60 ft'] };

// --- Gnome (p. 191) --------------------------------------------------------
export const GNOME = {
  darkvision: 'Darkvision (60 ft)',
  cunning: 'Gnomish Cunning - Advantage on Intelligence, Wisdom, and Charisma saving throws',
  lineage: 'Gnomish Lineage - Choose Forest Gnome or Rock Gnome. Intelligence, Wisdom, or Charisma (chosen with the lineage) is your spellcasting ability for its spells',
};
export const GNOME_TRAITS = [GNOME.darkvision, GNOME.cunning, GNOME.lineage];
export const GNOME_GRANTS = { senses: ['darkvision 60 ft'] };

// --- Halfling (p. 193) -----------------------------------------------------
export const HALFLING = {
  brave: 'Brave - Advantage on saving throws to avoid or end the Frightened condition',
  nimbleness: 'Halfling Nimbleness - You can move through the space of any creature a size larger than you, but you can’t stop in the same space',
  luck: 'Luck - When you roll a 1 on the d20 of a D20 Test, you can reroll the die, and you must use the new roll',
  stealthy: 'Naturally Stealthy - You can take the Hide action even when you are obscured only by a creature at least one size larger than you',
};
export const HALFLING_TRAITS = [HALFLING.brave, HALFLING.nimbleness, HALFLING.luck, HALFLING.stealthy];

// --- Tiefling (pp. 196–197) ------------------------------------------------
export const TIEFLING = {
  darkvision: 'Darkvision (60 ft)',
  legacy: `Fiendish Legacy - Choose Abyssal, Chthonic, or Infernal: a resistance and a cantrip, then a spell at character levels 3 and 5 that you always have prepared, ${SLOTS}. Intelligence, Wisdom, or Charisma (chosen with the legacy) is your spellcasting ability for them`,
  presence: 'Otherworldly Presence - You know the Thaumaturgy cantrip; it uses your Fiendish Legacy spellcasting ability',
};
export const TIEFLING_TRAITS = [TIEFLING.darkvision, TIEFLING.legacy, TIEFLING.presence];
export const TIEFLING_GRANTS = { senses: ['darkvision 60 ft'] };

// --- Lineage and legacy tables ---------------------------------------------
// Used by the species variants and by Mixed Ancestry's lineage picks.
const cantrip = (name) => ({ name, level: 0, uses: 'at will' });
const atThree = (name, level) => ({ name, level, atLevel: 3, uses: 'once per long rest' });
const atFive = (name, level) => ({ name, level, atLevel: 5, uses: 'once per long rest' });

export const ELVEN_LINEAGES = [
  {
    key: 'drow', variant: 'Drow', formerNames: ['Dark Elf (Drow)'],
    description: 'Shaped by the Underdark, and carrying its magic wherever they go.',
    trait: `Drow Lineage - You know the Dancing Lights cantrip; Faerie Fire at character level 3 and Darkness at level 5, always prepared, ${SLOTS}`,
    darkvision: 120, speed: 30,
    spells: [cantrip('Dancing Lights'), atThree('Faerie Fire', 1), atFive('Darkness', 2)],
  },
  {
    key: 'high-elf', variant: 'High Elf', formerNames: [],
    description: 'Infused with the magic of the crossings between the Feywild and the Material Plane.',
    trait: `High Elf Lineage - You know the Prestidigitation cantrip, and whenever you finish a Long Rest you can replace it with a different cantrip from the Wizard spell list; Detect Magic at character level 3 and Misty Step at level 5, always prepared, ${SLOTS}`,
    darkvision: 60, speed: 30, swapCantrip: 'Prestidigitation',
    spells: [cantrip('Prestidigitation'), atThree('Detect Magic', 1), atFive('Misty Step', 2)],
  },
  {
    key: 'wood-elf', variant: 'Wood Elf', formerNames: [],
    description: 'Carrying the magic of primeval forests.',
    trait: `Wood Elf Lineage - Your Speed is 35 feet, and you know the Druidcraft cantrip; Longstrider at character level 3 and Pass without Trace at level 5, always prepared, ${SLOTS}`,
    darkvision: 60, speed: 35,
    spells: [cantrip('Druidcraft'), atThree('Longstrider', 1), atFive('Pass without Trace', 2)],
  },
];

export const GNOMISH_LINEAGES = [
  {
    key: 'forest', variant: 'Forest Gnome', formerNames: [],
    description: 'At home in the deep woods, with small illusions and the speech of animals.',
    trait: 'Forest Gnome Lineage - You know the Minor Illusion cantrip, and you always have Speak with Animals prepared; cast it without a spell slot a number of times equal to your Proficiency Bonus per long rest, or with your spell slots',
    spells: [cantrip('Minor Illusion'), { name: 'Speak with Animals', level: 1, uses: 'proficiency bonus per long rest' }],
  },
  {
    key: 'rock', variant: 'Rock Gnome', formerNames: [],
    description: 'Inventors of the hills, who put small magic into clockwork.',
    trait: 'Rock Gnome Lineage - You know the Mending and Prestidigitation cantrips; spend 10 minutes casting Prestidigitation to make a Tiny clockwork device (AC 5, 1 HP), such as a toy, fire starter, or music box, which produces one chosen Prestidigitation effect when anyone touches it as a Bonus Action. Up to three at once; each falls apart after 8 hours, or when you dismantle it as a Utilize action',
    spells: [cantrip('Mending'), cantrip('Prestidigitation')],
  },
];

const legacy = (key, variant, description, damage, first, third, fifth) => ({
  key, variant, formerNames: [], description,
  resistance: damage.toLowerCase(),
  trait: `${variant.split(' ')[0]} Legacy - Resistance to ${damage} damage, and you know the ${first} cantrip; ${third[0]} at character level 3 and ${fifth[0]} at level 5, always prepared, ${SLOTS}`,
  spells: [cantrip(first), atThree(third[0], third[1]), atFive(fifth[0], fifth[1])],
});

export const FIENDISH_LEGACIES = [
  legacy('abyssal', 'Abyssal Tiefling', 'Called by the entropy of the Abyss, the chaos of Pandemonium, and the despair of Carceri.', 'Poison', 'Poison Spray', ['Ray of Sickness', 1], ['Hold Person', 2]),
  legacy('chthonic', 'Chthonic Tiefling', 'Feeling the tug of Carceri, the greed of Gehenna, and the gloom of Hades.', 'Necrotic', 'Chill Touch', ['False Life', 1], ['Ray of Enfeeblement', 2]),
  legacy('infernal', 'Infernal Tiefling', 'Tied to Gehenna, the Nine Hells, and the battlefields of Acheron.', 'Fire', 'Fire Bolt', ['Hellish Rebuke', 1], ['Darkness', 2]),
];

export const THAUMATURGY = cantrip('Thaumaturgy');

export const ELF_LINEAGE_VARIANTS = ELVEN_LINEAGES.map((l) => ({
  name: l.variant,
  formerNames: l.formerNames,
  description: l.description,
  ...onBase(
    ELF_TRAITS,
    l.darkvision === 60 ? [ELF.lineage] : [ELF.darkvision, ELF.lineage],
    l.darkvision === 60 ? [l.trait] : [`Darkvision (${l.darkvision} ft)`, l.trait],
  ),
  grants: { ...ELF_GRANTS, senses: [`darkvision ${l.darkvision} ft`], castingAbility: CASTING_ABILITY },
  speeds: l.speed === 30 ? null : { walk: l.speed },
  resolvedASI: {},
  innateSpells: l.spells,
}));

export const GNOME_LINEAGE_VARIANTS = GNOMISH_LINEAGES.map((l) => ({
  name: l.variant,
  description: l.description,
  ...onBase(GNOME_TRAITS, [GNOME.lineage], [l.trait]),
  grants: { ...GNOME_GRANTS, castingAbility: CASTING_ABILITY },
  speeds: null,
  resolvedASI: {},
  innateSpells: l.spells,
}));

export const TIEFLING_LEGACY_VARIANTS = FIENDISH_LEGACIES.map((l) => ({
  name: l.variant,
  description: l.description,
  ...onBase(TIEFLING_TRAITS, [TIEFLING.legacy], [l.trait]),
  grants: { ...TIEFLING_GRANTS, resistances: [l.resistance], castingAbility: CASTING_ABILITY },
  speeds: null,
  resolvedASI: {},
  innateSpells: [THAUMATURGY, ...l.spells],
}));

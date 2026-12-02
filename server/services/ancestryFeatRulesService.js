// ancestryFeatRulesService.js — who may be offered which ancestry feat
// (ancestry-feat-refit, 2026-12-02).
//
// A feat is never offered to a character for whom it does nothing. Every place
// that offers one asks here: the picker route, creation commit, level-up, the
// companion auto-pick and the Prelude's hints. A character who already holds a
// feat keeps it.
import { speciesTraitNames, darkvisionFeet } from './speciesTraitService.js';
import { DARK_SIGHT_FEET } from './ancestryFeatEngineService.js';
import { parseSpeciesChoices } from './speciesChoicesService.js';
import { safeParse } from '../utils/safeParse.js';

const lower = (v) => String(v || '').trim().toLowerCase();

// Offered to nobody until reworked. The catalog row stays.
export const PARKED_FEATS = new Set(['Wary Mind']);

const needsTrait = (trait, ...feats) => feats.map((f) => [f, trait]);
const REQUIRED_TRAIT = new Map([
  ...needsTrait('Breath Weapon', 'Breath Practiced', 'Breath Fury', 'Breath Intensified', "Elder's Breath"),
  ...needsTrait('Celestial Revelation', 'Wings of Mercy', 'Guardian Ascendant', 'Inner Radiance Expanded',
    'Retributive Strike', 'Consecrating Step', 'Scourging Might', "Scourge's Reach", 'Necrotic Shroud Expanded'),
  ...needsTrait('Healing Hands', 'Healing Hands Expanded', "Mourner's Gift", 'Miracle Hands'),
  ...needsTrait('Stonecunning', 'Tremor Adept'),
]);

/** Whether the character has this lineage or legacy: the variant in the subrace
 *  string, or a Mixed Ancestry power with that pick. */
function hasLineage(row, { trait, pick, value }) {
  const mixed = safeParse(row?.mixed_ancestry_json, null);
  if (mixed?.traits?.length) {
    if (!speciesTraitNames(row).has(lower(trait))) return false;
    return lower((parseSpeciesChoices(row?.species_choices_json) || {})[pick]) === value;
  }
  return new RegExp(`\\b${value}\\b`).test(lower(row?.subrace));
}

const REQUIRED_LINEAGE = new Map([
  // Keys off Hellish Rebuke, which only the Infernal legacy grants.
  ['Hellish Wrath', { trait: 'Fiendish Legacy', pick: 'fiendish_legacy', value: 'infernal', label: 'Infernal tieflings' }],
  // Rock Gnomes already know Mending.
  ["Tinkerer's Hands", { trait: 'Gnomish Lineage', pick: 'gnome_lineage', value: 'forest', label: 'Forest Gnomes' }],
]);

/**
 * Why this character is not offered the feat, or null when they may take it.
 * row: { race, subrace, mixed_ancestry_json, species_choices_json }. With no
 * row only the parked list applies (the whole catalog is being read).
 */
export function ancestryFeatRefusal(featName, row = null) {
  if (PARKED_FEATS.has(featName)) return `${featName} is not offered until it is reworked`;
  if (!row) return null;
  const lineage = REQUIRED_LINEAGE.get(featName);
  if (lineage && !hasLineage(row, lineage)) return `${featName} is offered only to ${lineage.label}`;
  if (featName === 'Dark Sight' && darkvisionFeet(row) >= DARK_SIGHT_FEET) {
    return `Dark Sight gives nothing to a character who already has ${DARK_SIGHT_FEET} ft of Darkvision`;
  }
  const trait = REQUIRED_TRAIT.get(featName);
  if (trait) {
    const names = speciesTraitNames(row);
    // An unrecognised species says nothing either way.
    if (names.size && !names.has(lower(trait))) return `${featName} needs the ${trait} trait`;
  }
  return null;
}

export const offeredAncestryFeats = (feats, row = null) =>
  (feats || []).filter((f) => !ancestryFeatRefusal(f.feat_name, row));

// server/data/species/aasimarPaths.js — HOMEBREW HB-AASIMAR-PATHS (Zach, 2026-12-21).
//
// HOMEBREW over the 2024 Player's Handbook. The book gives Aasimar no variants and has the
// player choose a Celestial Revelation form at every transformation (base2024.js, untouched).
// This module brings back a creation-time path, which fixes the form:
//   Protector -> Heavenly Wings, Scourge -> Inner Radiance, Fallen -> Necrotic Shroud.
// Each path also scopes the ancestry feat list (aasimar_protector / _scourge / _fallen).
//
// Source tag: every variant here carries `source: 'homebrew'` and `homebrewId`. Nothing in this
// file reaches a player as a label; the descriptions below are the earlier Aasimar variants'
// own text (git history before species-2024-rebuild, bb70bb4), reused as written.
// FF_HOMEBREW_AASIMAR_PATHS=false (server/config/featureFlags.js) hides the paths again and
// puts the book behaviour back: no variant, the form chosen at each transformation, all three
// feat lists offered.
import { AASIMAR, AASIMAR_TRAITS, AASIMAR_GRANTS, onBase } from './base2024.js';

export const AASIMAR_PATHS_ID = 'HB-AASIMAR-PATHS';

const REVELATION_LEAD = 'Celestial Revelation - From character level 3, transform as a Bonus Action for 1 minute (or until you end it); once per long rest. Once on each of your turns you can deal extra damage equal to your Proficiency Bonus to one target you damage with an attack or spell. Your form is ';

// The form texts are the 2024 book's own wording for each option (see AASIMAR.revelation).
export const AASIMAR_PATHS = [
  {
    key: 'protector', name: 'Protector', form: 'wings', formName: 'Heavenly Wings', listId: 'aasimar_protector',
    description: 'Charged by celestial powers to guard the weak and strike at evil. Wings of light manifest their divine mission.',
    formText: 'Heavenly Wings: a Fly Speed equal to your Speed, extra damage Radiant',
  },
  {
    key: 'scourge', name: 'Scourge', form: 'radiance', formName: 'Inner Radiance', listId: 'aasimar_scourge',
    description: 'Touched by divine light that burns intensely within. They mask their celestial nature until unleashing devastating radiance.',
    formText: 'Inner Radiance: you shed Bright Light 10 feet and Dim Light 10 feet more, each creature within 10 feet takes Radiant damage equal to your Proficiency Bonus at the end of each of your turns, extra damage Radiant',
  },
  {
    key: 'fallen', name: 'Fallen', form: 'shroud', formName: 'Necrotic Shroud', listId: 'aasimar_fallen',
    description: 'Their inner light has been touched by shadow. Dark wings and an aura of fear mark their separation from celestial grace.',
    formText: 'Necrotic Shroud: creatures other than your allies within 10 feet succeed on a Charisma save (DC 8 + Charisma modifier + Proficiency Bonus) or are Frightened until the end of your next turn, extra damage Necrotic',
  },
];

export const AASIMAR_PATH_VARIANTS = AASIMAR_PATHS.map((p) => ({
  name: p.name,
  formerNames: [`${p.name} Aasimar`],
  description: p.description,
  ...onBase(AASIMAR_TRAITS, [AASIMAR.revelation], [`${REVELATION_LEAD}${p.formText}`]),
  grants: AASIMAR_GRANTS,
  speeds: null,
  resolvedASI: {},
  innateSpells: [],
  // The path itself: the form it fixes and the ancestry feat list it scopes.
  path: { key: p.key, form: p.form, formName: p.formName, listId: p.listId },
  source: 'homebrew',
  homebrewId: AASIMAR_PATHS_ID,
}));

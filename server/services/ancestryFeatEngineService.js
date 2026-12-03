// ancestryFeatEngineService.js — the numbers ancestry feats change on species
// traits (ancestry-feat-engine, 2026-12-02).
//
// HOMEBREW ancestry feats. Source and registry: server/data/ancestryFeats.js
// (list_id / tier / feat_name). The 2024 species traits stay as the book has
// them in speciesTraitService; everything a feat changes is read from here, so
// FF_HOMEBREW_ANCESTRY_FEAT_ENGINE=false puts the engine back on the base trait.
//
// Pure: a row is anything carrying ancestry_feat_names and level.
import { FEATURE_FLAGS } from '../config/featureFlags.js';

export const holdsEngineFeat = (row, name) => FEATURE_FLAGS.HOMEBREW_ANCESTRY_FEAT_ENGINE
  && (row?.ancestry_feat_names || []).includes(name);

const levelOf = (row) => Math.max(1, Number(row?.level) || 1);

// --- Use pools the feats add ------------------------------------------------

export const FEAT_POOLS = [
  { key: 'breath_fury', trait: 'Breath Fury', feat: 'Breath Fury', max: 1, reset: 'long' },
  { key: 'elder_breath', trait: "Elder's Breath", feat: "Elder's Breath", max: 1, reset: 'long' },
  { key: 'dragon_aspect', trait: 'Dragon Aspect', feat: 'Dragon Aspect', max: 1, reset: 'long' },
];

// --- Breath Weapon ----------------------------------------------------------

/** { die, damageMult, cone, line, saveDisadvantage, stun } for one breath.
 *  `mode` is null, 'fury' (Breath Fury) or 'elder' (Elder's Form). */
export function breathProfile(row, mode = null) {
  const die = holdsEngineFeat(row, 'Breath Intensified') ? 12 : 10;
  if (mode === 'fury') return { die, damageMult: 2, cone: 30, line: 60, saveDisadvantage: true, stun: false };
  if (mode === 'elder') return { die, damageMult: 3, cone: 45, line: 90, saveDisadvantage: false, stun: true };
  return { die, damageMult: 1, cone: 15, line: 30, saveDisadvantage: false, stun: false };
}

/** Elder's Breath: with every use spent, a d6 of this or more at the start of
 *  the holder's turn gives one more breath. */
export const RECHARGE_ON = 5;

// --- Healing Hands ----------------------------------------------------------

/**
 * { count, sides, flat, reset, cures, halve, label }
 *   cures: null | 'listed' (blinded, deafened, poisoned, a disease) | 'any'
 *   halve: Mourner's Gift — half the healing, and half of that back as
 *          necrotic damage to the healer.
 */
export function healingHandsProfile(row, proficiencyBonus) {
  const out = { count: proficiencyBonus, sides: 4, flat: 0, reset: 'long', cures: null, halve: false };
  if (holdsEngineFeat(row, 'Miracle Hands')) Object.assign(out, { count: 2, sides: 6, flat: levelOf(row), reset: 'short', cures: 'any' });
  else if (holdsEngineFeat(row, 'Healing Hands Expanded')) Object.assign(out, { count: 1, sides: 6, flat: levelOf(row), cures: 'listed' });
  out.halve = holdsEngineFeat(row, "Mourner's Gift");
  return out;
}

export const LISTED_CURES = ['blinded', 'deafened', 'poisoned', 'disease'];
/** Cures the engine cannot track: nothing in the game stores them. */
export const UNTRACKED_CURES = ['disease', 'curse', 'madness', 'indefinite madness'];

// --- Celestial Revelation ---------------------------------------------------

const FORM_FEATS = [
  { feat: 'Guardian Ascendant', form: 'wings' },
  { feat: 'Necrotic Shroud Expanded', form: 'shroud' },
];

/** Forms a feat gives a second use of. */
export const extraUseForms = (row) => FORM_FEATS.filter((f) => holdsEngineFeat(row, f.feat)).map((f) => f.form);

export function revelationMinutes(row, form) {
  if (form === 'wings' && holdsEngineFeat(row, 'Guardian Ascendant')) return 10;
  if (form === 'shroud' && holdsEngineFeat(row, 'Necrotic Shroud Expanded')) return 2;
  if (form === 'radiance' && holdsEngineFeat(row, 'Inner Radiance Expanded')) return 2;
  return 1;
}

/** The once-a-turn extra damage, or null for the base Proficiency Bonus. */
export const revelationExtraDamage = (row, form) => (
  form === 'wings' && holdsEngineFeat(row, 'Guardian Ascendant') ? levelOf(row) : null);

/** Heavenly Wings Fly Speed set by a feat, or null for "equal to Speed". */
export const revelationFlySpeed = (row, form) => (
  form === 'wings' && holdsEngineFeat(row, 'Wings of Mercy') ? 60 : null);

// --- Dragon Aspect ----------------------------------------------------------

export const ASPECTS = [
  { key: 'warder', name: 'Warder', acBonus: 2, speedBonus: 0, bonusBreath: false },
  { key: 'hunter', name: 'Hunter', acBonus: 0, speedBonus: 10, bonusBreath: false },
  { key: 'scourge', name: 'Scourge', acBonus: 0, speedBonus: 0, bonusBreath: true },
];

/** Highest Challenge Rating whose creature a Dragon Aspect cows outright. */
export const aspectIntimidationCr = (row) => levelOf(row) / 4;

// --- Hellish Wrath ----------------------------------------------------------

/** Hellish Rebuke's flat damage, or null for its dice. */
export const hellishRebukeDamage = (row) => (holdsEngineFeat(row, 'Hellish Wrath') ? levelOf(row) : null);

/** The species spell whose free cast returns on a short rest, or null. */
export const shortRestSpell = (row) => (holdsEngineFeat(row, 'Hellish Wrath') ? 'Hellish Rebuke' : null);

// --- Sight feats ------------------------------------------------------------

/** HOMEBREW ancestry feats that change what a holder sees (light-and-components).
 *  Numbers are the feat text in server/data/ancestryFeats.js. `magicNormal`:
 *  sees normally in magical darkness within that many feet. */
export function ancestrySight(row, speciesDarkvision = 0) {
  let darkvision = speciesDarkvision;
  let magicNormal = 0;
  let dimAsBright = false;
  const from = [];
  if (holdsEngineFeat(row, 'Draconic Eyes')) { darkvision = darkvision ? darkvision + 30 : 60; from.push('Draconic Eyes'); }
  if (holdsEngineFeat(row, 'Dark Sight')) { darkvision = Math.max(darkvision, DARK_SIGHT_FEET); magicNormal = Math.max(magicNormal, DARK_SIGHT_MAGICAL_FEET); dimAsBright = true; from.push('Dark Sight'); }
  for (const name of ['Deep Sight', 'Elvensight']) {
    if (holdsEngineFeat(row, name)) { darkvision = Math.max(darkvision, 120); magicNormal = Math.max(magicNormal, 30); from.push(name); }
  }
  if (holdsEngineFeat(row, 'Infernal Sight')) { magicNormal = Math.max(magicNormal, 30); from.push('Infernal Sight'); }
  if (holdsEngineFeat(row, 'Twilight Walker')) { dimAsBright = true; from.push('Twilight Walker'); }
  return { darkvision, magicNormal, dimAsBright, from };
}

// --- Dark Sight -------------------------------------------------------------

export const DARK_SIGHT_FEET = 240;
export const DARK_SIGHT_MAGICAL_FEET = 60;
export const darkSightFeet = (row) => (holdsEngineFeat(row, 'Dark Sight') ? DARK_SIGHT_FEET : null);

/** The DM's line for a holder, or null. Nothing in the engine knows where the
 *  sun is, so the DM flags the penalty and the engine applies it to the dice. */
export const darkSightRule = (row) => (holdsEngineFeat(row, 'Dark Sight')
  ? `Dark Sight: sees normally in dim light and magical darkness within ${DARK_SIGHT_MAGICAL_FEET} ft; in direct sunlight has disadvantage on attack rolls and all ability checks (add Disadvantage="true" to their [ATTACK] and Disadvantage="Dark Sight in sunlight" to their check [ROLL_REQUEST]; not saves)`
  : null);

/**
 * What a character is trained in, and the check for feats added through the
 * character update route (manual-playable, 2026-12-22).
 *
 * Nothing on the character row records weapon or armor proficiency, so it is
 * worked out from what grants it: the starting class's lists, what the 2024
 * book gives a later class, the subclass's bonus proficiencies, the training
 * feats, and the species weapon training that remains.
 */
import { readFileSync } from 'fs';
import { dbAll } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { WEAPON_DATA } from './combatStatsService.js';
import { spellcastingAbilityFor } from '../config/levelProgression.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { getCatalogFeat, checkCatalogFeatPick, saveProficienciesFor } from '../data/featCatalog.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../client/src/data/${p}`, import.meta.url), 'utf8'));
const CLASSES = read('classes.json');
const RACES = read('races.json');

const norm = (s) => String(s || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
const list = (raw) => { const v = typeof raw === 'string' ? safeParse(raw, []) : raw; return Array.isArray(v) ? v : []; };

/** 2024 PHB, "As a Multiclass Character": what a class taken later gives. A
 *  class not listed here has no such list on record, so its own lists count. */
const MULTICLASS = {
  artificer: ['light', 'medium', 'shields'], barbarian: ['martial', 'shields'], bard: ['light'],
  cleric: ['light', 'medium', 'shields'], druid: ['light', 'shields'], fighter: ['martial', 'light', 'medium', 'shields'],
  monk: [], paladin: ['martial', 'light', 'medium', 'shields'], ranger: ['martial', 'light', 'medium', 'shields'],
  rogue: ['light'], sorcerer: [], warlock: ['light'], wizard: [],
};
const FEAT_GRANTS = {
  lightly_armored: ['light', 'shields'], moderately_armored: ['medium'], heavily_armored: ['heavy'],
  martial_weapon_training: ['martial'], morningstar_and_wand_style: ['morningstar'],
};

/** One proficiency word ("Martial weapons", "hand crossbows", "Shields") as the names it covers. */
function expand(word) {
  const w = String(word || '').toLowerCase().trim();
  const armor = w.match(/^(light|medium|heavy)(?: armor)?$/);
  if (armor) return [`${armor[1]} armor`];
  if (/^shields?$/.test(w)) return ['shield'];
  const cat = w.match(/^(simple|martial)(?: weapons?)?$/);
  if (cat) return Object.entries(WEAPON_DATA).filter(([, d]) => d.category === cat[1]).map(([n]) => n.toLowerCase());
  const single = w.replace(/s$/, '');
  return Object.keys(WEAPON_DATA).map((n) => n.toLowerCase()).filter((n) => n === w || n === single);
}

function speciesWeaponTraining(race, subrace) {
  const entry = Object.entries(RACES).find(([k, v]) => norm(k) === norm(race) || norm(v?.name) === norm(race))?.[1];
  const sub = (entry?.subraces || []).find((s) => norm(s?.name) === norm(subrace));
  return [...(entry?.traits || []), ...(sub?.traits || [])]
    .map((t) => String(typeof t === 'string' ? t : (t?.description || '')).match(/Weapon Training - Proficiency with (.+)$/i)?.[1])
    .filter(Boolean).flatMap((s) => s.split(/,\s*/));
}

/** { proficiencies, spellcasting, touchCantrip, feats, originFeats } for a characters row. `feats` overrides the stored list. */
export async function characterTraining(row, feats = null) {
  const levels = list(row?.class_levels).filter((e) => e?.class);
  const start = norm(row?.class);
  const entries = levels.length ? levels : [{ class: row?.class, subclass: row?.subclass }];
  const words = [...(CLASSES[start]?.weaponProficiencies || []), ...(CLASSES[start]?.armorProficiencies || [])];
  let spellcasting = false;
  for (const e of entries) {
    const key = norm(e.class);
    const cls = CLASSES[key];
    if (key !== start) words.push(...(MULTICLASS[key] || [...(cls?.weaponProficiencies || []), ...(cls?.armorProficiencies || [])]));
    if (cls?.spellcasting) spellcasting = true;
    const subName = e.subclass || (key === start ? row?.subclass : null);
    const sub = (cls?.subclasses || []).find((s) => norm(s.name) === norm(subName));
    words.push(...(sub?.bonusProficiencies || []));
    // A third-caster subclass has the feature too. Cantrips from a species or a feat are not it.
    if (spellcastingAbilityFor(key, subName)) spellcasting = true;
  }
  let origin;
  try { origin = await dbAll('SELECT feat_key AS key, choices_json FROM character_origin_feats WHERE character_id = ?', [row?.id]); } catch { origin = []; }
  const held = [...(feats ?? list(row?.feats)), ...origin];
  for (const f of held) words.push(...(FEAT_GRANTS[norm(typeof f === 'string' ? f : (f?.key || f?.name))] || []));
  words.push(...speciesWeaponTraining(row?.race, row?.subrace));

  // Cantrips known from the class, from a feat's picks, and from the species.
  const cantrips = list(row?.known_cantrips).map((c) => (typeof c === 'string' ? c : c?.name));
  for (const f of held) {
    const picks = typeof f === 'object' ? (f?.choices ?? safeParse(f?.choices_json, null)) : null;
    const c = picks?.cantrips ?? picks?.cantrip;
    if (c) cantrips.push(...(Array.isArray(c) ? c : [c]));
  }
  try {
    const { speciesMagicFor } = await import('./speciesMagicService.js');
    if (speciesMagicFor) for (const s of speciesMagicFor(row)?.cantrips || []) cantrips.push(typeof s === 'string' ? s : s?.name);
  } catch { /* the recorded cantrips stand */ }
  return {
    proficiencies: [...new Set(words.flatMap(expand))],
    spellcasting,
    touchCantrip: cantrips.some((n) => { const s = lookupSpell(n); return s?.level === 0 && /^touch/i.test(String(s.range || '')); }),
    feats: [...new Set(held.map(keyOf))],
    originFeats: [...new Set(origin.map(keyOf))],
  };
}

/** Everything a feat pick is judged against, for the character as stored. */
export async function featPickContext(row, { level = row?.level, scores = null, heldFeats = null } = {}) {
  const held = heldFeats ?? list(row?.feats);
  return {
    level: Number(level) || 1,
    scores: scores ?? (safeParse(row?.ability_scores, {}) || {}),
    heldFeats: held,
    hasFightingStyle: !!String(row?.fighting_style || '').trim()
      || held.some((f) => f && typeof f === 'object' && (f.category === 'fighting_style' || getCatalogFeat(f.key)?.category === 'Fighting Style')),
    saveProficiencies: saveProficienciesFor(row?.class, held),
    training: await characterTraining(row, held),
  };
}

const keyOf = (f) => norm(typeof f === 'string' ? f : (f?.key || f?.name));
const nameOf = (f) => norm(typeof f === 'string' ? f : (f?.name || f?.key));
const sameFeat = (a, b) => keyOf(a) === keyOf(b) && nameOf(a) === nameOf(b);
const choiceOf = (f) => (f && typeof f === 'object' && f.abilityChoice ? String(f.abilityChoice).toLowerCase() : null);

/**
 * The character update route may rewrite the feat list (spent uses, a
 * removal), but a feat it ADDS, or one whose ability choice it changes, must
 * be one the character could take. Judged against the stored character, so a
 * request cannot raise its own level or scores to qualify. Returns a reason,
 * or null when the list is fine.
 */
export async function refuseFeatWrite(row, incomingRaw) {
  const parsed = typeof incomingRaw === 'string' ? safeParse(incomingRaw, null) : incomingRaw;
  if (incomingRaw == null || incomingRaw === '') return null;
  if (!Array.isArray(parsed)) return 'feats must be a JSON array';
  const left = [...list(row?.feats)];
  const kept = [];
  const added = [];
  for (const f of parsed) {
    const i = left.findIndex((h) => sameFeat(h, f) && choiceOf(h) === choiceOf(f));
    if (i >= 0) kept.push(...left.splice(i, 1)); else added.push(f);
  }
  for (const f of added) {
    const entry = getCatalogFeat(f);
    const name = typeof f === 'string' ? f : (f?.name || f?.key || 'unnamed');
    if (!entry || getCatalogFeat(name)?.key !== entry.key) return `'${name}' is not a feat in the catalog`;
    const ctx = await featPickContext(row, { heldFeats: kept });
    const verdict = checkCatalogFeatPick(entry, { ...ctx, abilityChoice: choiceOf(f) });
    if (verdict.error) return verdict.error;
    kept.push(f);
  }
  return null;
}

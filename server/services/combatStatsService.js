/**
 * Combat Stats Service — the ONE place combat numbers come from.
 *
 * Extracted from dmPromptBuilder (v1.0.191, combat-real B1) where this
 * math lived as display-only code: the prompt computed AC and weapon
 * stats from equipment while combat read a separate armor_class column
 * (Q9's two truths). Now the prompt imports this for display and combat
 * imports it for authority — same function, same equipment, same numbers.
 *
 * Actors are character-shaped: { ability_scores, equipment, level }.
 * Companions map onto it (companion_ability_scores / companion_level,
 * same equipment shape). Companion equipment is often name-only
 * ({ name }) — WEAPON_DATA below fills the mechanical gaps by name.
 */
import { dbGet } from '../database.js';
import { societyKeyForName, SOCIETY_SPELLCASTING_ABILITY } from './magusService.js';
import { CASTING_SUBCLASS_ABILITY } from './wardenService.js';
import { spellcastingAbilityFor } from '../config/levelProgression.js';
import { safeParse } from '../utils/safeParse.js';
import { resolveWeaponAlias, resolveArmorVariant, shieldBonusForOffHand } from '../data/armsArmorVariants.js';
import { gearEffect, kindUnder, wearOf, withMarks } from '../data/gearMarks.js';
import { erodeScores } from './coldExposureService.js'; // Frost Exhaustion erodes scores at this one math site
import { defenseAcBonus } from './classFeatureService.js'; // Defense fighting style (item 2)
import { speciesAcBonus } from './speciesTraitService.js';
import { martialKeys, weaponWithFeats, martialAcBonus } from '../data/martialFeatMechanics.js'; // HOMEBREW weapon-mastery and weapon-pair feats

// Quality rank bonuses for equipment (verbatim from dmPromptBuilder)
export const QUALITY_BONUSES = {
  poor: { weapon: -1, armor: -1 },
  common: { weapon: 0, armor: 0 },
  fine: { weapon: 0, armor: 0 },
  masterwork: { weapon: 1, armor: 0 },
  exceptional: { weapon: 1, armor: 1 },
  legendary: { weapon: 2, armor: 1 }
};

// Armor base AC values (verbatim from dmPromptBuilder)
export const ARMOR_DATA = {
  'Padded': { baseAC: 11, type: 'light' },
  'Leather': { baseAC: 11, type: 'light' },
  'Studded Leather': { baseAC: 12, type: 'light' },
  'Hide': { baseAC: 12, type: 'medium', maxDex: 2 },
  'Chain Shirt': { baseAC: 13, type: 'medium', maxDex: 2 },
  'Scale Mail': { baseAC: 14, type: 'medium', maxDex: 2 },
  'Breastplate': { baseAC: 14, type: 'medium', maxDex: 2 },
  'Half Plate': { baseAC: 15, type: 'medium', maxDex: 2 },
  'Ring Mail': { baseAC: 14, type: 'heavy' },
  'Chain Mail': { baseAC: 16, type: 'heavy' },
  'Splint': { baseAC: 17, type: 'heavy' },
  'Plate': { baseAC: 18, type: 'heavy' }
};

/**
 * Canonical weapon data by display name — the full 2024 PHB weapons
 * table (Step 2, v1.0.195; verified against the book's table: damage,
 * properties, ranges, and each weapon's mastery property). Companion
 * equipment slots frequently hold only a name; this table is how a
 * name-only longsword still deals 1d8. An item's own fields always
 * win over the table.
 *
 * 2024 corrections vs the old 2014-era table: Lance deals 1d10 (not
 * 1d12) and is Heavy; Trident deals 1d8 with versatile 1d10 (not
 * 1d6/1d8); Shortsword is piercing; Musket and Pistol join the table.
 *
 * Setting weapons (2026-11-08, job (c)): +3 weapons from the 2014
 * setting books — Yklwa, Double-Bladed Scimitar, Hoopak — so this
 * table now holds 38 chapter + 3 setting = 41 weapons (+ Unarmed
 * Strike). The chapter count itself is unchanged.
 */
export const WEAPON_DATA = {
  // Simple melee
  'Club': { damage: '1d4', damageType: 'bludgeoning', category: 'simple', properties: ['light'], mastery: 'slow' },
  'Dagger': { damage: '1d4', damageType: 'piercing', category: 'simple', properties: ['finesse', 'light', 'thrown'], range: '20/60', mastery: 'nick' },
  'Greatclub': { damage: '1d8', damageType: 'bludgeoning', category: 'simple', properties: ['two-handed'], mastery: 'push' },
  'Handaxe': { damage: '1d6', damageType: 'slashing', category: 'simple', properties: ['light', 'thrown'], range: '20/60', mastery: 'vex' },
  'Javelin': { damage: '1d6', damageType: 'piercing', category: 'simple', properties: ['thrown'], range: '30/120', mastery: 'slow' },
  'Light Hammer': { damage: '1d4', damageType: 'bludgeoning', category: 'simple', properties: ['light', 'thrown'], range: '20/60', mastery: 'nick' },
  'Mace': { damage: '1d6', damageType: 'bludgeoning', category: 'simple', properties: [], mastery: 'sap' },
  'Quarterstaff': { damage: '1d6', damageType: 'bludgeoning', category: 'simple', properties: ['versatile'], versatile: '1d8', mastery: 'topple' },
  'Sickle': { damage: '1d4', damageType: 'slashing', category: 'simple', properties: ['light'], mastery: 'nick' },
  'Spear': { damage: '1d6', damageType: 'piercing', category: 'simple', properties: ['thrown', 'versatile'], range: '20/60', versatile: '1d8', mastery: 'sap' },
  'Yklwa': { damage: '1d8', damageType: 'piercing', category: 'simple', properties: ['thrown'], range: '10/30', mastery: 'sap' },
  // Simple ranged
  'Light Crossbow': { damage: '1d8', damageType: 'piercing', category: 'simple', properties: ['ammunition', 'loading', 'two-handed'], range: '80/320', rangeType: 'ranged', mastery: 'slow' },
  'Dart': { damage: '1d4', damageType: 'piercing', category: 'simple', properties: ['finesse', 'thrown'], range: '20/60', rangeType: 'ranged', mastery: 'vex' },
  'Shortbow': { damage: '1d6', damageType: 'piercing', category: 'simple', properties: ['ammunition', 'two-handed'], range: '80/320', rangeType: 'ranged', mastery: 'vex' },
  'Sling': { damage: '1d4', damageType: 'bludgeoning', category: 'simple', properties: ['ammunition'], range: '30/120', rangeType: 'ranged', mastery: 'slow' },
  // Martial melee
  'Battleaxe': { damage: '1d8', damageType: 'slashing', category: 'martial', properties: ['versatile'], versatile: '1d10', mastery: 'topple' },
  'Flail': { damage: '1d8', damageType: 'bludgeoning', category: 'martial', properties: [], mastery: 'sap' },
  'Glaive': { damage: '1d10', damageType: 'slashing', category: 'martial', properties: ['heavy', 'reach', 'two-handed'], mastery: 'graze' },
  'Greataxe': { damage: '1d12', damageType: 'slashing', category: 'martial', properties: ['heavy', 'two-handed'], mastery: 'cleave' },
  'Greatsword': { damage: '2d6', damageType: 'slashing', category: 'martial', properties: ['heavy', 'two-handed'], mastery: 'graze' },
  'Halberd': { damage: '1d10', damageType: 'slashing', category: 'martial', properties: ['heavy', 'reach', 'two-handed'], mastery: 'cleave' },
  'Lance': { damage: '1d10', damageType: 'piercing', category: 'martial', properties: ['heavy', 'reach', 'two-handed'], mastery: 'topple' },
  'Longsword': { damage: '1d8', damageType: 'slashing', category: 'martial', properties: ['versatile'], versatile: '1d10', mastery: 'sap' },
  'Maul': { damage: '2d6', damageType: 'bludgeoning', category: 'martial', properties: ['heavy', 'two-handed'], mastery: 'topple' },
  'Morningstar': { damage: '1d8', damageType: 'piercing', category: 'martial', properties: [], mastery: 'sap' },
  'Pike': { damage: '1d10', damageType: 'piercing', category: 'martial', properties: ['heavy', 'reach', 'two-handed'], mastery: 'push' },
  'Rapier': { damage: '1d8', damageType: 'piercing', category: 'martial', properties: ['finesse'], mastery: 'vex' },
  'Scimitar': { damage: '1d6', damageType: 'slashing', category: 'martial', properties: ['finesse', 'light'], mastery: 'nick' },
  'Shortsword': { damage: '1d6', damageType: 'piercing', category: 'martial', properties: ['finesse', 'light'], mastery: 'vex' },
  'Trident': { damage: '1d8', damageType: 'piercing', category: 'martial', properties: ['thrown', 'versatile'], range: '20/60', versatile: '1d10', mastery: 'topple' },
  'War Pick': { damage: '1d8', damageType: 'piercing', category: 'martial', properties: ['versatile'], versatile: '1d10', mastery: 'sap' },
  'Warhammer': { damage: '1d8', damageType: 'bludgeoning', category: 'martial', properties: ['versatile'], versatile: '1d10', mastery: 'push' },
  'Whip': { damage: '1d4', damageType: 'slashing', category: 'martial', properties: ['finesse', 'reach'], mastery: 'slow' },
  'Double-Bladed Scimitar': { damage: '2d4', damageType: 'slashing', category: 'martial', properties: ['special', 'two-handed'], mastery: 'graze' },
  'Hoopak': { damage: '1d6', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'finesse', 'special', 'two-handed'], range: '40/160', mastery: 'topple' },
  // Martial ranged
  'Blowgun': { damage: '1', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'loading'], range: '25/100', rangeType: 'ranged', mastery: 'vex' },
  'Hand Crossbow': { damage: '1d6', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'light', 'loading'], range: '30/120', rangeType: 'ranged', mastery: 'vex' },
  'Heavy Crossbow': { damage: '1d10', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'heavy', 'loading', 'two-handed'], range: '100/400', rangeType: 'ranged', mastery: 'push' },
  'Longbow': { damage: '1d8', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'heavy', 'two-handed'], range: '150/600', rangeType: 'ranged', mastery: 'slow' },
  'Musket': { damage: '1d12', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'loading', 'two-handed'], range: '40/120', rangeType: 'ranged', mastery: 'slow' },
  'Pistol': { damage: '1d10', damageType: 'piercing', category: 'martial', properties: ['ammunition', 'loading'], range: '30/90', rangeType: 'ranged', mastery: 'vex' },
  'Unarmed Strike': { damage: '1', damageType: 'bludgeoning', properties: [] }
};

/** Classes with the 2024 Weapon Mastery feature. */
export const MASTERY_CLASSES = new Set(['fighter', 'barbarian', 'paladin', 'ranger', 'rogue']);

export function classHasMastery(className) {
  return MASTERY_CLASSES.has(String(className || '').toLowerCase().trim());
}

export function lookupWeaponData(name) {
  if (!name) return null;
  const key = Object.keys(WEAPON_DATA).find(k => k.toLowerCase() === String(name).toLowerCase().trim());
  if (key) return { name: key, ...WEAPON_DATA[key] };
  // Arms & Armor variant: display name stays the variant's, stats come
  // from the canonical 2024 weapon. Proposed weapons are not aliases,
  // so they still return null here.
  const canonical = resolveWeaponAlias(name);
  // Name stays the variant's (so a Nick check comparing main vs off
  // hand still sees two different weapons); stats are canonical.
  if (canonical) return { name: String(name).trim(), canonical, ...WEAPON_DATA[canonical] };
  // A magic arm, known or not, is swung as the plain one it is (loot-systems-review).
  const plain = kindUnder({ name: String(name).trim() });
  const under = plain && WEAPON_DATA[plain] ? plain : null;
  return under ? { name: String(name).trim(), canonical: under, ...WEAPON_DATA[under] } : null;
}

const averageDamage = (dice) => {
  const m = /^(\d+)d(\d+)$/.exec(dice || '');
  return m ? Number(m[1]) * (Number(m[2]) + 1) / 2 : 1;
};

/**
 * The weapon someone would take in hand out of these: the hardest-hitting melee
 * weapon, else the hardest-hitting ranged one; the first listed on a tie. With
 * a shield up, nothing two-handed. Returns the list's own entry, or null.
 */
export function handWeapon(items, { shield = false } = {}) {
  let best = null;
  for (const item of items) {
    const w = lookupWeaponData(typeof item === 'string' ? item : item?.name);
    if (!w || wearOf(item).broken || (shield && w.properties.includes('two-handed'))) continue;
    const rank = averageDamage(w.damage) + (w.rangeType === 'ranged' ? 0 : 100);
    if (!best || rank > best.rank) best = { item, rank };
  }
  return best?.item ?? null;
}

const UNARMED_WORDS = /\b(punch\w*|kick\w*|fists?|unarmed|bare[- ]?hand(?:s|ed)?|head-?butt\w*|elbows?|knees?)\b/i;
const FIST_FIGHTERS = new Set(['monk', 'pugilist']);

/**
 * An empty-handed attacker draws a weapon they carry as part of the attack
 * (2024 PHB, Attack action: equip one weapon). The player's own words choose it
 * when they name one, or say they strike with their body. Returns the row to
 * attack with; what is worn on the sheet does not change (audit B3).
 */
export function withDrawnWeapon(row, action = '') {
  const equipment = safeParse(row?.equipment, {}) || {};
  const carried = safeParse(row?.inventory, []);
  // What is broken is as good as nothing in the hand (house rule LQ22).
  if (equipment.mainHand?.name && !wearOf(withMarks(equipment.mainHand, carried)).broken) return row;
  if (!Array.isArray(carried)) return row;
  const text = String(action || '').toLowerCase();
  const shield = !!equipment.offHand?.name;
  const named = carried.filter((i) => {
    const name = typeof i === 'string' ? i : i?.name;
    return name && text.includes(String(name).toLowerCase());
  });
  let weapon = handWeapon(named, { shield });
  if (!weapon && !UNARMED_WORDS.test(text) && !FIST_FIGHTERS.has(String(row.class || '').toLowerCase())) weapon = handWeapon(carried, { shield });
  if (!weapon) return row;
  const mainHand = typeof weapon === 'string' ? { name: weapon } : weapon;
  return { ...row, equipment: JSON.stringify({ ...(Array.isArray(equipment) ? {} : equipment), mainHand }) };
}

/**
 * Mastered-weapon picks (combat item 1, Zach 2026-10-29: picks matter).
 * Stored as a JSON array of weapon names on characters.mastered_weapons
 * / companions.mastered_weapons (migration 090). NULL (no list recorded)
 * and a recorded empty list both mean nothing is mastered — the old
 * any-weapon approximation is gone, not grandfathered. Matching is by
 * canonical weapon, so a variant pick (Shamshir) matches its canonical
 * weapon (Scimitar) and vice versa.
 */
export function parseMasteredWeapons(raw) {
  if (raw == null) return null;
  const parsed = typeof raw === 'string' ? safeParse(raw, null) : raw;
  if (!Array.isArray(parsed)) return null;
  return parsed.map(w => String(w).trim()).filter(Boolean);
}

function canonicalWeaponName(name) {
  if (!name) return '';
  const t = lookupWeaponData(name);
  return String(t?.canonical || t?.name || name).toLowerCase().trim();
}

export function weaponIsMastered(picks, weaponName) {
  if (!Array.isArray(picks) || !weaponName) return false;
  const want = canonicalWeaponName(weaponName);
  return picks.some(p => canonicalWeaponName(p) === want);
}

/** Primary spellcasting ability by class (2024 SRD). */
export const CLASS_CASTING_ABILITY = {
  wizard: 'int', artificer: 'int', spellshot: 'int',
  cleric: 'wis', druid: 'wis', ranger: 'wis',
  bard: 'cha', paladin: 'cha', sorcerer: 'cha', warlock: 'cha', blackguard: 'cha'
};
// Overnight 7-class merge: magus/warden/scholar casting ability depends on
// the subclass (society / casting Call / casting Field), so it is resolved
// from the optional subclassName parameter of spellProfileFor, not this map.

export function abilityModifier(score) {
  return Math.floor(((Number(score) || 10) - 10) / 2);
}

export function proficiencyBonusForLevel(level) {
  return Math.ceil((Number(level) || 1) / 4) + 1;
}

function abilityScore(abilities, shortKey, fullKey) {
  return abilities?.[shortKey] ?? abilities?.[fullKey] ?? 10;
}

/**
 * Calculate combat stats from an actor's equipment.
 * Math verbatim from the former dmPromptBuilder copy (v1.0.190 and
 * earlier) — B1 moved it, it did not change it. Two additions, both
 * additive: name-only weapons resolve through WEAPON_DATA, and the
 * returned weapon carries structured damageDice/damageModifier for
 * the attack resolver alongside the display string.
 *
 * @param {object} actor - { ability_scores, equipment, level } (raw DB
 *   strings or parsed objects both accepted)
 * @returns {{ ac: number, weapon: object|null }}
 *   weapon: { name, quality, attackBonus, damage (display string),
 *             damageDice, damageModifier, damageType }
 */
/**
 * HOMEBREW weapon-mastery and weapon-pair feats: what the sheet shows for a
 * character who holds one, from the same math the fight uses. {} otherwise,
 * so a character without one reads exactly as before.
 */
export function featCombatFields(row) {
  if (!martialKeys(row?.feats).size) return {};
  const { ac, weapon, offHandWeapon, acNotes } = calculateCombatStats(row);
  const show = (w) => (w?.masteries ? {
    name: w.name, attackBonus: w.attackBonus,
    damage: `${w.damageDice}${w.damageModifier >= 0 ? '+' : ''}${w.damageModifier} ${w.damageType}`,
    properties: w.properties, range: w.range, reach: (w.properties.includes('reach') ? 10 : 5) + (w.reachBonus || 0),
    masteries: w.masteries.filter((m) => m.always).map((m) => m.key),
  } : null);
  return { feat_combat: { ac, acNotes: acNotes || [], mainHand: show(weapon), offHand: show(offHandWeapon) } };
}

export function calculateCombatStats(actor) {
  const baseAbilities = typeof actor.ability_scores === 'string'
    ? safeParse(actor.ability_scores, {})
    : (actor.ability_scores || {});
  // Frost Exhaustion (coldExposureService): erode every score here, at
  // this one math site, so combat and display can never disagree.
  const abilities = erodeScores(baseAbilities, actor.frost_exhaustion ?? actor.frostExhaustion ?? 0);
  const worn = (typeof actor.equipment === 'string'
    ? safeParse(actor.equipment, {})
    : actor.equipment) || {};
  // loot-systems-review: notches, and the bonus of a magic thing that is known (and attuned to).
  const pack = typeof actor.inventory === 'string' ? safeParse(actor.inventory, []) : actor.inventory;
  const equipment = Array.isArray(worn) ? {} : { ...worn };
  for (const slot of ['mainHand', 'offHand', 'armor']) {
    const it = withMarks(equipment[slot], pack);
    equipment[slot] = it && wearOf(it).broken ? null : it;
  }
  const attuned = safeParse(actor.class_resources_json, {})?.attunement?.items || [];
  const gearOf = (item) => gearEffect(item, attuned);

  const dexMod = abilityModifier(abilityScore(abilities, 'dex', 'dexterity'));
  const strMod = abilityModifier(abilityScore(abilities, 'str', 'strength'));
  const profBonus = proficiencyBonusForLevel(actor.level || 1);

  // Calculate AC
  let ac = 10 + dexMod; // Base unarmored AC
  const equippedArmor = equipment.armor;
  if (equippedArmor) {
    const canonicalArmor = resolveArmorVariant(equippedArmor.name);
    const armorInfo = (canonicalArmor && ARMOR_DATA[canonicalArmor])
      || ARMOR_DATA[equippedArmor.name] || ARMOR_DATA[resolveArmorVariant(kindUnder(equippedArmor))] || ARMOR_DATA[kindUnder(equippedArmor)] || equippedArmor;
    if (armorInfo.type === 'heavy' || armorInfo.armorType === 'heavy') {
      ac = armorInfo.baseAC;
    } else if (armorInfo.type === 'medium' || armorInfo.armorType === 'medium') {
      const cappedDex = Math.min(dexMod, armorInfo.maxDex || armorInfo.maxDexBonus || 2);
      ac = armorInfo.baseAC + cappedDex;
    } else if (armorInfo.baseAC != null) {
      ac = armorInfo.baseAC + dexMod;
    }
    // Quality bonus
    const quality = equippedArmor.quality || 'common';
    ac += (QUALITY_BONUSES[quality]?.armor || 0) + gearOf(equippedArmor).bonus;
  }

  // Shield bonus: an explicit acBonus wins; otherwise a name-only
  // shield (Arms & Armor variant) gives its bonus, Buckler +1, most +2.
  const shieldBonus = equipment.offHand?.acBonus ?? (shieldBonusForOffHand(equipment.offHand?.name) || shieldBonusForOffHand(kindUnder(equipment.offHand)));
  if (shieldBonus) {
    ac += shieldBonus + gearOf(equipment.offHand).bonus;
  }

  // Defense fighting style (item 2): +1 AC while wearing armor.
  ac += defenseAcBonus(actor.feats, !!equippedArmor);

  // HOMEBREW weapon-mastery and weapon-pair feats: AC, and the weapons as
  // the wielder's feats make them. No held feat, no change.
  const martial = martialKeys(actor.feats);
  const martialAc = martialAcBonus(martial, equipment, (s) => s.acBonus ?? shieldBonusForOffHand(s.name));
  ac += martialAc.bonus;
  const wielding = [equipment.mainHand?.name, equipment.offHand?.name].filter(Boolean);
  const featWeapon = (item) => (martial.size && item ? weaponWithFeats(item, lookupWeaponData(item.name), martial, { wielding }) : null);
  // Morningstar and Wand: any ability modifier while a wand is in the other hand.
  const anyAbility = (fw) => (fw?.kind === 'morningstar' && martial.has('morningstar_and_wand_style') && wielding.some((n) => /\bwand\b/i.test(n))
    ? Math.max(...[['str', 'strength'], ['dex', 'dexterity'], ['con', 'constitution'], ['int', 'intelligence'], ['wis', 'wisdom'], ['cha', 'charisma']].map(([a, b]) => abilityModifier(abilityScore(abilities, a, b))))
    : null);

  // Calculate weapon stats
  let weaponInfo = null;
  const weapon = equipment.mainHand;
  if (weapon) {
    const table = lookupWeaponData(weapon.name) || lookupWeaponData(weapon.base);
    const gear = gearOf(weapon);
    const fw = featWeapon(weapon);
    const properties = fw?.properties || weapon.properties || table?.properties || [];
    const rangeType = weapon.rangeType || table?.rangeType;
    let damageDice = fw?.damage || weapon.damage || table?.damage || '1d4';
    // Versatile (Step 2, v1.0.195): a table-driven weapon wielded in
    // two hands — off hand empty — deals its versatile die. An item's
    // own explicit damage field owns its dice outright (homebrew
    // items define themselves), so the swap applies only when the
    // die came from the table.
    const versatile = fw?.versatile || weapon.versatile || table?.versatile || null;
    if ((!weapon.damage || fw?.versatileFromFeat) && versatile && !equipment.offHand) damageDice = versatile;
    if (fw?.extraDice.length) damageDice = [damageDice, ...fw.extraDice].join('+');
    if (gear.dice) damageDice = `${damageDice}+${gear.dice}`;
    const isFinesse = properties.includes('finesse');
    const isRanged = rangeType === 'ranged';
    const abilityMod = anyAbility(fw) ?? (isFinesse ? Math.max(strMod, dexMod) : (isRanged ? dexMod : strMod));
    const qualityBonus = QUALITY_BONUSES[weapon.quality || 'common']?.weapon || 0;
    const attackBonus = abilityMod + profBonus + qualityBonus + gear.bonus;
    const damageBonus = abilityMod + gear.bonus >= 0 ? `+${abilityMod + gear.bonus}` : `${abilityMod + gear.bonus}`;

    weaponInfo = {
      name: weapon.name,
      quality: weapon.quality || 'common',
      attackBonus,
      ...(gear.bonus ? { gearBonus: gear.bonus } : {}), ...(gear.strike ? { gearStrike: gear.strike } : {}), ...(gear.magic ? { magicArm: true } : {}),
      damage: `${damageDice}${damageBonus}`,
      damageDice,
      damageModifier: abilityMod,
      damageType: weapon.damageType || fw?.damageType || table?.damageType || 'bludgeoning',
      properties,
      rangeType: rangeType || 'melee',
      mastery: weapon.mastery || fw?.masteries[0]?.key || table?.mastery || null,
      ...(fw?.changed ? { masteries: fw.masteries, reachBonus: fw.reachBonus, kind: fw.kind } : {}),
      versatile,
      range: fw?.range || weapon.range || table?.range || null,
      offHandName: equipment.offHand?.name || null,
      // Item 2: two-handed wield = a two-handed property, or a versatile
      // weapon with the off hand empty (the versatile die already
      // swapped in above). Dueling / Great Weapon Fighting read this.
      twoHanded: properties.includes('two-handed') || (!!versatile && !equipment.offHand)
    };
  }

  // Off-hand weapon profile (combat item 1): same math as the main
  // hand, but never a versatile die (it is wielded one-handed by
  // definition) and never a shield — a shield name resolves to no
  // weapon, so offHandWeapon stays null. The caller zeroes the damage
  // modifier for an actual off-hand attack (2024: no ability modifier
  // to that damage); this profile carries the full modifier so the
  // number is computed in exactly one place.
  let offHandWeapon = null;
  const off = equipment.offHand;
  if (off) {
    const offFw = featWeapon(off);
    const offTable = lookupWeaponData(off.name) || lookupWeaponData(off.base) || offFw;
    const offGear = gearOf(off);
    if (offTable) {
      const offProperties = offFw?.properties || off.properties || offTable.properties || [];
      const offRangeType = off.rangeType || offTable.rangeType;
      const offDice = [offFw?.damage || off.damage || offTable.damage || '1d4', ...(offFw?.extraDice || []), ...(offGear.dice ? [offGear.dice] : [])].join('+');
      const offIsFinesse = offProperties.includes('finesse');
      const offIsRanged = offRangeType === 'ranged';
      const offMod = anyAbility(offFw) ?? (offIsFinesse ? Math.max(strMod, dexMod) : (offIsRanged ? dexMod : strMod));
      const offQualityBonus = QUALITY_BONUSES[off.quality || 'common']?.weapon || 0;
      offHandWeapon = {
        name: off.name,
        quality: off.quality || 'common',
        attackBonus: offMod + profBonus + offQualityBonus + offGear.bonus,
        ...(offGear.bonus ? { gearBonus: offGear.bonus } : {}), ...(offGear.strike ? { gearStrike: offGear.strike } : {}), ...(offGear.magic ? { magicArm: true } : {}),
        damageDice: offDice,
        damageModifier: offMod,
        damageType: off.damageType || offTable.damageType || 'bludgeoning',
        properties: offProperties,
        rangeType: offRangeType || 'melee',
        mastery: off.mastery || offFw?.masteries[0]?.key || offTable.mastery || null,
        ...(offFw?.changed ? { masteries: offFw.masteries, reachBonus: offFw.reachBonus, kind: offFw.kind } : {}),
        range: offFw?.range || off.range || offTable.range || null
      };
    }
  }

  ac += speciesAcBonus(actor);

  return { ac, weapon: weaponInfo, offHandWeapon, ...(martialAc.notes.length ? { acNotes: martialAc.notes } : {}) };
}

/**
 * Spell attack profile for a caster: attack bonus and save DC from the
 * casting ability of their (primary) class. Returns null when the class
 * has no casting ability (non-casters).
 */
export function spellProfileFor(actor, className, subclassName = null) {
  const cls = String(className || '').toLowerCase().trim();
  // Subclass-dependent casting ability (overnight 7-class merge). Callers
  // that do not pass a subclass yet get null here — plumbing the subclass
  // through spellCastService's callers is a follow-up, flagged in the merge.
  let ability = CLASS_CASTING_ABILITY[cls];
  if (!ability && subclassName) {
    if (cls === 'magus') {
      const key = societyKeyForName(subclassName);
      ability = key ? SOCIETY_SPELLCASTING_ABILITY[key] : null;
    } else if (cls === 'warden') {
      const norm = String(subclassName).toLowerCase().trim().replace(/[\s-]+/g, '_');
      ability = CASTING_SUBCLASS_ABILITY[norm] || null;
    } else if (cls === 'scholar') {
      const norm = String(subclassName).toLowerCase().trim();
      ability = (norm === 'ritualist' || norm === 'theologian') ? 'int' : null;
    } else {
      // Eldritch Knight, Arcane Trickster, Warrior of the Mystic Arts, Profane Soul.
      ability = spellcastingAbilityFor(cls, subclassName);
    }
  }
  if (!ability) return null;
  const baseAbilities = typeof actor.ability_scores === 'string'
    ? safeParse(actor.ability_scores, {})
    : (actor.ability_scores || {});
  // Frost Exhaustion erodes spellcasting scores at this same math site.
  const abilities = erodeScores(baseAbilities, actor.frost_exhaustion ?? actor.frostExhaustion ?? 0);
  const full = { int: 'intelligence', wis: 'wisdom', cha: 'charisma' }[ability];
  const mod = abilityModifier(abilityScore(abilities, ability, full));
  const pb = proficiencyBonusForLevel(actor.level || 1);
  return { ability, modifier: mod, attackBonus: pb + mod, saveDc: 8 + pb + mod };
}

/**
 * DB helper for the PC: combat AC with its source. Equipment is the
 * truth when the character carries any equipment data — the computed
 * AC; otherwise the armor_class column is the only record and wins.
 */
export async function getPlayerCombatAc(characterId) {
  const c = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  if (!c) return null;
  const equipment = typeof c.equipment === 'string' ? safeParse(c.equipment, {}) : (c.equipment || {});
  const hasEquipment = !!(equipment.armor || equipment.mainHand || equipment.offHand);
  if (hasEquipment) {
    return { ac: calculateCombatStats(c).ac, source: 'equipment' };
  }
  return { ac: c.armor_class || 10, source: 'column' };
}

export default { QUALITY_BONUSES, ARMOR_DATA, WEAPON_DATA, lookupWeaponData, parseMasteredWeapons, weaponIsMastered, MASTERY_CLASSES, classHasMastery, CLASS_CASTING_ABILITY, abilityModifier, proficiencyBonusForLevel, calculateCombatStats, spellProfileFor, getPlayerCombatAc };


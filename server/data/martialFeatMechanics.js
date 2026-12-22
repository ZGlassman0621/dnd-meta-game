/**
 * HOMEBREW: what each weapon-mastery and weapon-pair feat changes
 * (manual-playable, Zach 2026-12-22). Pure tables and pure functions, no
 * database: the book tables (WEAPON_DATA) are never edited, a held feat is
 * laid over them here. Numbers come from
 * server/data/homebrew-manual-of-martial-mastery.json and nowhere else.
 *
 *   WEAPON_CHANGES    what a feat does to a weapon in hand
 *   FEATURES          every feature of all 53 feats: who runs it, how it is
 *                     marked, and what is left to the DM
 * State and hooks live in server/services/martialFeatService.js.
 */
import { readFileSync } from 'fs';
import { FEATURE_FLAGS } from '../config/featureFlags.js';

const DATA = JSON.parse(readFileSync(new URL('./homebrew-manual-of-martial-mastery.json', import.meta.url), 'utf8'));
const norm = (s) => String(s || '').toLowerCase().trim().replace(/[\s_-]+/g, '_');

export const MARTIAL_FEAT_DATA = new Map([...DATA.weapon_feats, ...DATA.fighting_style_feats].map((f) => [norm(f.name), f]));

/** The held martial feats, as a Set of keys. Empty with the engine switched off. */
export function martialKeys(featsRaw) {
  if (!FEATURE_FLAGS.HOMEBREW_MARTIAL_FEAT_ENGINE) return new Set();
  let list = featsRaw;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { list = []; } }
  if (!Array.isArray(list)) return new Set();
  const out = new Set();
  for (const f of list) for (const n of typeof f === 'string' ? [f] : [f?.key, f?.name]) if (MARTIAL_FEAT_DATA.has(norm(n))) out.add(norm(n));
  return out;
}

// always: "You can always use the Weapon Mastery of any <weapon>", which also
// covers a character whose class has no Weapon Mastery feature.
const C = (weapon, change) => ({ weapon, ...change });
export const WEAPON_CHANGES = {
  battleaxe_mastery: [C('battleaxe', { masteries: ['cleave'], always: true })],
  blowgun_mastery: [C('blowgun', { drop: ['loading'], range: '50/200' })],
  club_mastery: [C('club', { add: ['finesse'], masteries: ['topple'], always: true })],
  dagger_mastery: [C('dagger', { range: '30/90', masteries: ['sap'], always: true })],
  dart_mastery: [C('dart', { add: ['light'], masteries: ['nick'], always: true })],
  flail_mastery: [C('flail', { damage: '1d12', masteries: ['graze'], always: true })],
  greataxe_mastery: [C('greataxe', { masteries: ['graze'], always: true })],
  greatclub_mastery: [C('greatclub', { extraDice: '1d8', masteries: ['vex', 'sap'], always: true })],
  halberd_mastery: [C('halberd', { masteries: ['push'], always: true })],
  handaxe_mastery: [C('handaxe', { masteries: ['slow'], always: true })],
  hand_crossbow_mastery: [C('hand crossbow', { masteries: ['nick'], always: true })],
  heavy_crossbow_mastery: [C('heavy crossbow', { damage: '1d12', range: '150/600', masteries: ['slow'], always: true })],
  lance_mastery: [C('lance', { drop: ['two-handed'] })],
  light_crossbow_mastery: [C('light crossbow', { drop: ['loading', 'two-handed'], always: true })],
  light_hammer_mastery: [C('light hammer', { damage: '1d6', masteries: ['topple'], always: true })],
  longsword_mastery: [C('longsword', { damage: '1d10', versatile: '1d12', add: ['finesse'], masteries: ['vex'], always: true })],
  mace_mastery: [C('mace', { masteries: ['slow'], always: true })],
  maul_mastery: [C('maul', { masteries: ['push'], always: true })],
  morningstar_mastery: [C('morningstar', { always: true }), C('morningstar', { ifItem: 'longHafted', versatile: '1d12', add: ['versatile', 'reach'], masteries: ['slow'] })],
  musket_mastery: [C('musket', { range: '100/400', masteries: ['graze'], always: true })],
  pike_mastery: [C('pike', { masteries: ['slow'], always: true, reachBonus: 5 })],
  pistol_mastery: [C('pistol', { add: ['light'], masteries: ['sap'], always: true })],
  quarterstaff_mastery: [C('quarterstaff', { add: ['finesse', 'reach'], masteries: ['push'], always: true })],
  rapier_mastery: [C('rapier', { add: ['light'], masteries: ['graze'], always: true })],
  scimitar_mastery: [C('scimitar', { masteries: ['slow'], always: true })],
  shield_mastery: [C('shield', { base: { damage: '1d4', damageType: 'bludgeoning', properties: ['thrown'], range: '20/60', mastery: 'topple' }, always: true })],
  shortbow_mastery: [C('shortbow', { masteries: ['slow'], always: true })],
  shortsword_mastery: [C('shortsword', { masteries: ['sap'], always: true })],
  sickle_mastery: [C('sickle', { add: ['finesse'], masteries: ['graze'], always: true })],
  sling_mastery: [C('sling', { add: ['finesse'], masteries: ['push'], always: true })],
  spear_mastery: [C('spear', { damage: '1d8', versatile: '1d10', add: ['reach'], always: true })],
  trident_mastery: [C('trident', { damage: '3d4', versatile: '3d4', masteries: ['push'], always: true })],
  whip_mastery: [C('whip', { add: ['light'], masteries: ['topple'], always: true })],
  anvil_of_thunder_style: ['battleaxe', 'warhammer'].map((w) => C(w, { add: ['light'], masteries: ['nick'], always: true })),
  bear_fang_style: [C('battleaxe', { add: ['light'] })],
  greatclub_and_dart_style: [C('dart', { ifWielding: 'greatclub', extraDice: '1d8', doubleRange: true })],
  hammer_and_piton_style: [C('warhammer', { add: ['light'] }), C('dagger', { always: true })],
  "hammer's_edge_style": ['longsword', 'warhammer'].map((w) => C(w, { add: ['light'], masteries: ['nick'], always: true })),
  shielded_axe_style: ['battleaxe', 'handaxe'].map((w) => C(w, { add: ['light'], masteries: ['nick'], always: true })),
  weapon_and_torch_style: [C('torch', { base: { damage: '1d6', damageType: 'fire', properties: ['light'], mastery: 'nick' }, always: true })],
};

const plain = (n) => String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const isShieldName = (n) => /shield|buckler/.test(plain(n));

/**
 * A weapon as this wielder's feats make it. `table` is lookupWeaponData's
 * row (null for a shield, a torch or a piton). An item's own numbers still
 * win when they are not the book's (a homebrew item defines itself).
 * Returns null when it is no weapon to them; otherwise the merged fields,
 * with `masteries` = [{ key, always }].
 */
export function weaponWithFeats(item, table, keys, { wielding = [] } = {}) {
  const canon = plain(table?.canonical || table?.name || item?.name);
  const kind = canon === 'piton' && keys.has('hammer_and_piton_style') ? 'dagger'
    : isShieldName(canon) ? 'shield' : /^torch/.test(canon) ? 'torch' : canon;
  const changes = [];
  for (const k of keys) {
    for (const c of WEAPON_CHANGES[k] || []) {
      if (c.weapon !== kind || (c.ifItem && !item?.[c.ifItem]) || (c.ifWielding && !wielding.some((w) => plain(w) === c.ifWielding))) continue;
      changes.push(c);
    }
  }
  let base = table;
  if (!base && kind === 'dagger') base = { damage: '1d4', damageType: 'piercing', properties: ['finesse', 'light', 'thrown'], range: '20/60', mastery: 'nick' };
  if (!base) base = changes.find((c) => c.base)?.base || null;
  if (!base) return null;
  const own = item?.damage && plain(item.damage) !== plain(base.damage) ? item.damage : null;
  const w = {
    kind,
    damage: own || base.damage,
    versatile: item?.versatile || base.versatile || null,
    damageType: item?.damageType || base.damageType,
    properties: [...(item?.properties || base.properties || [])],
    range: item?.range || base.range || null,
    rangeType: item?.rangeType || base.rangeType || 'melee',
    masteries: [],
    extraDice: [],
    reachBonus: 0,
    changed: changes.length > 0 || kind !== canon,
    versatileFromFeat: false,
  };
  const native = item?.mastery || base.mastery || null;
  const always = changes.some((c) => c.always);
  if (native) w.masteries.push({ key: native, always });
  for (const c of changes) {
    if (c.damage && !own) w.damage = c.damage;
    if (c.versatile && !own) { w.versatile = c.versatile; w.versatileFromFeat = true; }
    if (c.range && (!item?.range || item.range === base.range)) w.range = c.range;
    for (const p of c.add || []) if (!w.properties.includes(p)) w.properties.push(p);
    w.properties = w.properties.filter((p) => !(c.drop || []).includes(p));
    for (const m of c.masteries || []) if (!w.masteries.some((x) => x.key === m)) w.masteries.push({ key: m, always });
    if (c.extraDice) w.extraDice.push(c.extraDice);
    if (c.reachBonus) w.reachBonus += c.reachBonus;
  }
  if (kind === 'light crossbow' && item?.tinkered && keys.has('light_crossbow_mastery')) w.range = '100/400';
  if (changes.some((c) => c.doubleRange) && w.range) w.range = String(w.range).split('/').map((n) => Number(n) * 2).join('/');
  return w;
}

/** Armor Class the held feats add for what is in hand, with why. */
export function martialAcBonus(keys, equipment, shieldBonus = () => 0) {
  if (!keys.size) return { bonus: 0, notes: [] };
  const hands = [equipment?.mainHand, equipment?.offHand].filter(Boolean);
  const names = hands.map((i) => plain(i.name));
  const notes = [];
  let bonus = 0;
  const add = (n, why) => { bonus += n; notes.push(`+${n} ${why}`); };
  if (keys.has('greatclub_mastery') && names.includes('greatclub')) add(1, 'greatclub in hand');
  if (keys.has('light_crossbow_mastery') && hands.some((i) => i.tinkered && plain(i.name) === 'light crossbow')) add(1, 'enhanced light crossbow');
  if (keys.has('rapier_mastery') && names.includes('rapier') && names.includes('dagger')) add(2, 'dagger in the other hand');
  if (keys.has('shielded_axe_style') && equipment?.strappedShield && names.some((n) => n === 'battleaxe' || n === 'handaxe')) {
    add(Math.ceil((shieldBonus(equipment.strappedShield) || 2) / 2), 'strapped shield');
  }
  return { bonus, notes };
}

/** Weapons with no metal in them, for Heated Steel. */
export const NO_METAL = new Set(['club', 'greatclub', 'quarterstaff', 'sling', 'whip', 'blowgun', 'shortbow', 'longbow', 'hoopak', 'torch', 'unarmed strike']);

/**
 * Every feature: `run` is 'engine' (applied in full), 'part' (the engine
 * applies what is listed, `dm` is what it cannot) or 'dm' (no engine side).
 * `does` is what the engine applies; `mark` is how the DM declares it, with
 * no mark meaning automatic; `dm` is the DM's share.
 */
const E = (does, mark = '') => ({ run: 'engine', does, mark });
const P = (does, dm, mark = '') => ({ run: 'part', does, dm, mark });
const D = (dm, gap = false) => ({ run: 'dm', does: '', dm, mark: '', gap });
const use = (n, more = '') => `ATTACK Use="${n}"${more}`;
const act = (n, more = '') => `FEAT_USE Option="${n}"${more}`;

export const FEATURES = {
  battleaxe_mastery: {
    'Disarming Assault': P('halves the damage; a second creature named in Also= takes the same roll and damage', 'the item leaves the target\'s hand: say where it goes (caught in a free hand, or flung up to 20 feet), and play the enemy without it', use('Disarming Assault')),
    'Sweeping Strikes': E('Cleave as well as the axe\'s own mastery, always usable'),
    'By Pass Shield': E('ignores a shield\'s 2 AC when the DM says the target carries one', use('By Pass Shield')),
  },
  blowgun_mastery: {
    'Trained Lungs': E('no Loading, range 50/200'),
    'Venomous Spit': E('+1d12 poison, or 1d8 psychic against a creature immune to poison'),
    'Paralytic Agent': E('on a poison hit, CON save or paralyzed until the attacker\'s next turn; spends a use only on a hit', use('Paralytic Agent')),
  },
  club_mastery: {
    'Quality Clubbing': E('Finesse, and Topple as well as Slow, always usable'),
    'Distraction Cudgel': E('1d12 in place of 1d4 when an ally is within 5 feet of the target', 'ATTACK Ally="true"'),
    'Staggering Impact': E('a damaged enemy makes no opportunity attack until its next turn'),
  },
  dagger_mastery: {
    'Sneaky Stabbing': P('+2d6 on an attack made while hidden', 'spending those 2d6 on a Cunning Strike effect: the engine has no Cunning Strike to spend them on; judge the effect and leave the dice in the damage'),
    'Non-cumbersome': E('advantage on Stealth while only daggers are in hand (Hide, and any check marked)', 'ROLL_REQUEST Feat="Dagger stealth"'),
    'Precise Technique': E('thrown range 30/90, and Sap as well as Nick, always usable'),
  },
  dart_mastery: {
    'Consistent Spread': E('+1d4 for each dart that already hurt the same target this turn'),
    'Circle It': P('after a miss, advantage on the next dart attack that turn', 'the 5-foot step without opportunity attacks: areas are the smallest distance the engine tracks'),
    'Master of the Throw': E('Light, and Nick as well as Vex, always usable'),
  },
  flail_mastery: {
    'Obtuse Angle': E('ignores 2 AC, or the whole bonus of a reaction such as Shield when that is more'),
    'Fulcrum of Force': E('every damage die at its maximum; on a miss the attacker takes that damage; spends a use when declared', use('Full Force')),
    'Ball and Chain': E('1d12, and Graze as well as Sap, always usable'),
  },
  glaive_mastery: {
    'Whirling Assault': E('the same roll and damage against a second creature in reach', 'ATTACK Also="<second creature>"'),
    'Reach and Reposition': D('once a turn with a glaive attack the wielder steps 5 feet without opportunity attacks, or moves the creature struck 5 feet: narrate it. Areas are the smallest distance the engine tracks', true),
    'Distracting Rings': E('-2 on a damaged enemy\'s attack rolls until the end of the attacker\'s next turn'),
  },
  greataxe_mastery: {
    'Axe Aficionado': E('Graze as well as Cleave, always usable'),
    'Warding Swings': E('+proficiency bonus to AC until the start of the attacker\'s next turn'),
    'Skull Spliter': E('critical range one lower, critical damage dice tripled'),
  },
  greatclub_mastery: {
    'Wooden Whallop': E('+1d8 damage'),
    'Technical Teak': E('Vex and Sap as well as Push, all on one hit, always usable'),
    'Tested Timber': E('+1 AC while a greatclub is in hand'),
  },
  halberd_mastery: {
    Halberdier: E('Push as well as Cleave, always usable'),
    'Multi-Faceted': E('damage type chosen', 'ATTACK Type="bludgeoning|slashing|piercing"'),
    'Anti-Cavalery': E('one damage die at its maximum against a mount or a rider; advantage on an Athletics check to dismount', `${use('Anti-Cavalery')}; ROLL_REQUEST Feat="Halberd dismount"`),
  },
  handaxe_mastery: {
    'Ricochet & Return': E('a thrown handaxe strikes a second creature with the same roll and damage; it returns to hand', 'ATTACK Thrown="true" Also="<second creature>"'),
    Hindering: E('Slow as well as Vex, always usable'),
    'Secure Ascension': D('climb speed equal to walking speed with two handaxes in hand: the engine tracks no climb speed; no check or extra cost for ordinary climbing', true),
  },
  hand_crossbow_mastery: {
    'Quick Aim': E('Nick as well as Vex, always usable'),
    'Quick Draw': E('one free hand crossbow attack in the first round, before the character\'s turn or on it', use('Quick Draw')),
    'Shoot and Tumble': D('a 5-foot step before or after the shot without opportunity attacks: narrate it. Areas are the smallest distance the engine tracks', true),
  },
  heavy_crossbow_mastery: {
    'Weighty Shots': E('Slow as well as Push, always usable, range 150/600'),
    'Armor Piercing': E('ignores up to 2 AC of armor or hide'),
    'Portable Ballista': P('1d12', 'double damage to objects and structures: the engine has no object hit points'),
  },
  lance_mastery: {
    'Horseless Technique': E('counts as mounted: one hand is enough'),
    'Piercing Momentum': E('the same roll and damage against a second creature within 5 feet of the first', 'ATTACK Also="<second creature>"'),
    'Destructive Delivery': E('+Strength score as damage once a turn after moving 15 feet; on a hit the use is spent and the lance is destroyed', use('Destructive Delivery')),
  },
  light_crossbow_mastery: {
    'Better Handling': E('no Loading, one-handed, mastery always usable'),
    'Added Pressure': E('a bonus-action shot on a turn whose action was not the Attack action', use('Added Pressure')),
    'Tinkering Touch': E('after an hour of work the crossbow in hand gives +1 AC and range 100/400', act('Tinkering Touch')),
  },
  light_hammer_mastery: {
    'Trained Swings': E('1d6, and Topple as well as Nick, always usable'),
    'Beat to Death': P('+1d12 against a prone target', 'a creature hurt this way spends all its movement to stand: the engine charges nothing for standing, so on its turn it stands and goes nowhere'),
    'Erect Fortification': E('spends the action; the DM sets the cover', `${act('Erect Fortification')}, then SET_COVER Cover="three-quarters"`),
  },
  longbow_mastery: {
    'Compound Strength': E('+Strength modifier to damage'),
    'Called Shots': E('Slow, Sap, Topple or Push, chosen for each shot', 'ATTACK Mastery="slow|sap|topple|push"'),
    'Prepared Position': E('advantage on the first longbow attack of a turn begun where the last one began', use('Prepared Position')),
  },
  longsword_mastery: {
    'Hand and a Half': E('1d10 (1d12 in two hands), Finesse, and Vex as well as Sap, always usable'),
    'Point and Edge': E('piercing or slashing damage', 'ATTACK Type="piercing|slashing"'),
    'Sword of the Body': E('a free kick before the first longsword attack of the turn: the longsword\'s roll and masteries, damage equal to the ability modifier', use('Sword of the Body')),
  },
  mace_mastery: {
    'Dazing Strike': E('Slow as well as Sap, always usable'),
    'Armor Denting': E('-2 AC on a creature that took every attack of an Attack action made with a mace, hit or miss'),
    'Ball on a Stick': E('the Strength modifier counts twice; spends a use when declared', use('Ball on a Stick')),
  },
  maul_mastery: {
    Crushing: E('ignores resistance to bludgeoning'),
    Mauler: E('Push as well as Topple, always usable'),
    Pulverize: E('a damaging hit also takes the proficiency bonus off the target\'s AC; spends a use when declared', use('Pulverize')),
  },
  morningstar_mastery: {
    'Armor Ripping': E('-1 AC on every damaging hit'),
    'Long Hafted': E('after an hour of work the morningstar in hand gains Versatile (1d12), Reach and Slow; its mastery is always usable', act('Long Hafted')),
    'Exploit Sundering': E('+1 damage for each point of AC the target has lost'),
  },
  musket_mastery: {
    'Solid Construction': E('the musket swings as a greatclub', use('Solid Construction')),
    'Packed Powder': E('an attack spent packing: the next shot within a minute deals +1d12', act('Packed Powder')),
    'Mild Rifling': E('range 100/400, and Graze as well as Slow, always usable'),
  },
  pike_mastery: {
    'Damaging Distance': E('+proficiency bonus for every 5 feet to the target, by the areas on record'),
    'Pole Vaulting': P('gives back 10 feet of movement, up to the proficiency bonus times a turn', 'the vault passes over difficult or harmful ground: do not apply that ground', act('Pole Vaulting')),
    'The Greatest Invention': E('reach 15, and Slow as well as Push, always usable'),
  },
  pistol_mastery: {
    'Gun-Fu': E('Light, and Sap as well as Vex, always usable'),
    'Close Quarters': E('no disadvantage for an enemy close by'),
    'Improvised Reloader': E('bullets made in a short rest are added to the inventory; made with 100 gold or a CR 5 body they deal +2 damage', act('Improvised Reloader', ' Type="fine|body" for the better bullets')),
  },
  quarterstaff_mastery: {
    'Ancient Technique': E('Finesse, Reach, and Push as well as Topple, always usable'),
    'Vaulting Assault': E('after moving 10 feet, a free kick with a quarterstaff attack: the staff\'s roll and masteries, damage equal to the ability modifier', use('Vaulting Assault')),
    'Assisted Traversal': E('difficult ground costs no extra movement; a fall is reduced by 1d6'),
  },
  rapier_mastery: {
    'Main Gauche': E('+2 AC with a dagger in the other hand'),
    'Practiced Technique': E('Light, and Graze as well as Vex, always usable'),
    'Successive Piercing': E('the second rapier attack of a turn lands its damage twice'),
  },
  scimitar_mastery: {
    'Whirling Dervish': E('with two scimitars, a damaging hit deals the attacking ability score as slashing damage to every other enemy in reach (Also= narrows it)', 'ATTACK Also="<names>" to narrow it'),
    Inescapable: E('Slow as well as Nick, always usable'),
    'Two Hands!': E('with two scimitars, one free off-hand attack for each main-hand attack, ability modifier included', 'ATTACK Hand="off"'),
  },
  shield_mastery: {
    'The Best Defense': E('a shield is a 1d4 bludgeoning weapon, Thrown 20/60, Topple always usable', 'ATTACK Weapon="Shield"'),
    Bashing: E('one free shield attack with the Attack action', use('Bashing')),
    'Portable Cover': E('reaction: half cover until the start of the next turn', act('Portable Cover')),
  },
  shortbow_mastery: {
    'Second Arrow': E('a second arrow spent for +1d6', use('Second Arrow')),
    'Hamstringing Shot': E('Slow as well as Vex, always usable'),
    'Disengaging Shot': E('a bonus-action shot with no close-quarters penalty; on a hit, Disengage and 10 feet of movement', use('Disengaging Shot')),
  },
  shortsword_mastery: {
    'Precise Piercing': E('Sap as well as Vex, always usable'),
    Testudo: E('+1 damage for each point of the attacker\'s AC above 19'),
    'Close Quarters': E('advantage on opportunity attacks'),
  },
  sickle_mastery: {
    'Sickle Skills': E('Finesse, and Graze as well as Nick, always usable'),
    'Sickle Storm': E('once a turn, one roll and one damage against every enemy in reach (Also= narrows it)', use('Sickle Storm')),
    'Sharpen Sickles': E('an attack spent: +2 damage until the end of the next turn', act('Sharpen Sickles')),
  },
  sling_mastery: {
    'The Bigger They Are': E('+1d6 for each size the target is larger, when both sizes are on record'),
    Skirmishing: E('once a turn, a Dash with a sling attack', use('Skirmishing')),
    'High Impact': E('Finesse, Push as well as Slow, always usable; a loaded sling swings as a club', use('High Impact')),
  },
  spear_mastery: {
    Braced: E('an enemy that moves into or inside reach takes the Strength modifier as piercing damage'),
    'Extended Grip': E('Reach, 1d8 (1d10 in two hands), mastery always usable'),
    'Warding Swing': P('once a turn the attack deals bludgeoning damage', 'the 5-foot step without opportunity attacks: areas are the smallest distance the engine tracks', use('Warding Swing')),
  },
  trident_mastery: {
    "Ocean's Skewer": D('swim speed equal to walking speed, 10 feet more with a trident in hand: the engine tracks no swim speed', true),
    'Sword Catcher': P('reaction, a use spent, the attacker\'s Strength or Dexterity save rolled', 'on a failed save the weapon leaves the enemy\'s hand (up to 15 feet, broken if mundane): play the enemy without it', act('Sword Catcher', ' Target="<attacker>" Type="strength|dexterity"')),
    'Tri-Point Technique': E('3d4, and Push as well as Topple, always usable'),
  },
  war_pick_mastery: {
    'Can Opener': E('ignores up to 3 AC of armor or hide'),
    'Hammer Back': E('bludgeoning damage on request', 'ATTACK Type="bludgeoning"'),
    'Blunt and Tear': E('+2d6 on the next piercing hit after a bludgeoning one on the same creature that turn, and the other way round'),
  },
  warhammer_mastery: {
    'Cracking Open': E('a damaging hit takes 4 off an AC of 15 or more; spends a use when declared', use('Cracking Open')),
    'Putting Your Weight Behind it': E('+1 damage per 100 lbs of body weight or the Constitution modifier, whichever is higher'),
    'Breach and Clear': E('advantage on a check to break something open with the hammer', 'ROLL_REQUEST Feat="Warhammer breach"'),
  },
  whip_mastery: {
    'Continues Cracking': E('a free attack with another Light weapon in hand after each whip attack', use('Continues Cracking', ' Weapon="<the other weapon>"')),
    'Wrist Exercise': E('Light, and Topple as well as Slow, always usable'),
    'Powerful and Thunderous': E('thunder or force damage on request', 'ATTACK Type="thunder|force"'),
  },
  anvil_of_thunder_style: {
    'Combined Assault': E('battleaxes and warhammers are Light with Nick, every mastery always usable'),
    'Shock and Awe': E('hurt by both weapons in one turn: no reactions, no bonus actions, half speed until the end of its next turn'),
    'The Thunder': E('replaces one attack: every enemy within 5 feet (and any companion named in Targets=) saves on CON, 3d6 thunder and deafened, or half', act('The Thunder')),
  },
  bear_fang_style: {
    'Arm Strength': E('battleaxes are Light'),
    'Close In': E('a damaging hit with an axe in one hand and a dagger in the other grapples the target, no free hand needed', use('Close In')),
    'Closing Jaws': E('against that target: advantage, and +2 damage for each of the wielder\'s turns begun holding it'),
  },
  blowgun_and_scimitar_style: {
    'Blasting Mask': E('a carried blowgun is fired from the mouth, with no close-quarters penalty', 'ATTACK Weapon="Blowgun"'),
    'Slashing and Piercing': E('one free blowgun shot for every two scimitar attacks in a turn', use('Slashing and Piercing')),
    'Battle Lungs': P('+5 speed', 'breath held twice as long; inhaling a 5-foot square of gas clears it, with disadvantage on the save against it'),
  },
  greatclub_and_dart_style: {
    'Batter Up': E('carried darts thrown with a greatclub in hand: double range, +1d8', 'ATTACK Weapon="Dart" Thrown="true"'),
    'Hammering The Nails': E('+1 piercing on greatclub hits for each dart in the target; an enemy that spends its action pulling them out resets it', act('Darts Removed', ' Target="<enemy>"')),
    'Piercing Club': E('darts loaded in the club (up to the proficiency bonus, an action to reload) give +1d4 piercing; one can be left in the target', `${use('Piercing Club')} leaves one; ${act('Reload Darts')}`),
  },
  hammer_and_piton_style: {
    'Piton Precision': E('pitons are daggers, dagger masteries always usable, warhammers are Light', 'ATTACK Weapon="Piton"'),
    'Secure Hold': P('counts the pitons fixed in a creature', 'when that creature moves, the wielder may move with it and share its space; it can pull the piton out with an action and a DC 15 Athletics check', `${use('Secure Hold')}; ${act('Piton Removed', ' Target="<enemy>"')}`),
    'Recover Pitons': E('replaces one attack: each piton in a creature deals 1d6 + Strength modifier force damage and comes back', act('Recover Pitons')),
  },
  "hammer's_edge_style": {
    'Hammering Approach': E('longswords and warhammers are Light with Nick, every mastery always usable'),
    'Hammer and Anvil': E('hurt by both weapons in one turn: prone'),
    'Hammer the Blade': E('once a turn, both weapons\' dice as slashing damage that ignores resistance', use('Hammer the Blade')),
  },
  hand_crossbow_and_greatsword_style: {
    'Unexpected Punctuation': E('after an Attack action of greatsword attacks only, one free hand crossbow shot', use('Unexpected Punctuation')),
    'Rappelling Shot': E('the whole movement becomes 50 feet without opportunity attacks; after 30 feet of it the first greatsword attack deals +3d6', `${act('Rappelling Shot')}, then MOVE`),
    'The Second One': E('after a hand crossbow attack, a free greatsword throw at the same target, at the crossbow\'s range', use('The Second One')),
  },
  maul_and_greataxe_style: {
    'Strained Grip': P('both weapons in hand at once (one in each hand slot); Weapon= picks which swings', 'an effect that disarms takes only one of the two', 'ATTACK Weapon="Maul"'),
    'Densely Packed Strikes': E('+2d6 with both in hand, bludgeoning or slashing', 'ATTACK Type="bludgeoning|slashing"'),
    'Brutal Impact': E('one roll and one damage against everything named in the 15-foot square; spends a use when declared', use('Brutal Impact', ' Also="<the others in the square>"')),
  },
  morningstar_and_wand_style: {
    'Magic/Martial Similarity': P('morningstar proficiency; the best ability modifier with a wand in the other hand', 'identify at will on wands: tell them what the wand is, no slot and no SPELL_CAST'),
    'Martial Wand': E('one free morningstar attack when a wand is activated with the action', use('Martial Wand')),
    'Derived Essence': E('after wand damage, morningstar hits deal +1d8 of that type until the next short rest', act('Derived Essence', ' Type="<damage type>"')),
  },
  shielded_axe_style: {
    'Secure Shielding': E('a carried shield strapped on gives half its AC, rounded up, with an axe in that hand', act('Strap Shield')),
    'Weighted Impact': E('once a turn for each shield, its AC bonus is added to an axe hit'),
    'Balanced Axes': E('battleaxes and handaxes are Light with Nick, every mastery always usable'),
  },
  spellrazor_style: {
    'Spark the Slicer': E('+proficiency bonus damage on dagger hits, of the type of the last damaging spell cast with a dagger in hand'),
    'Slice and Spark': E('a touch cantrip in the same Attack action as a dagger attack', 'SPELL_CAST with the touch cantrip'),
    'Spark and Slice': E('a free dagger throw at a target of a damaging spell with range over 10 feet', use('Spark and Slice')),
  },
  spinning_halberd_style: {
    'Blade,Spike,Hook,Butt': E('damage type chosen', 'ATTACK Type="bludgeoning|slashing|piercing"'),
    'Warding Reach': E('+2 AC until the start of the attacker\'s next turn'),
    'Spinning Assailment': E('one more attack with the Attack action, 1d4 bludgeoning', use('Spinning Assailment')),
  },
  three_mountains_style: {
    'Nauseating Impacts': E('a bludgeoning hit forces a CON save or poisoned until the end of the attacker\'s next turn'),
    "Mountain's Ward": E('reaction: a hit die is spent and its roll taken off the last damage', act("Mountain's Ward")),
    'Three Points': E('after three bludgeoning hits on one creature in a turn, a reaction deals proficiency bonus squared as necrotic, psychic or force', act('Three Points', ' Target="<enemy>" Type="necrotic|psychic|force"')),
  },
  trident_and_net_style: {
    'Quick Net': P('once a turn with a trident attack, the target saves on DEX or is restrained by the net', 'the net can be drawn back to hand with a reaction when it would be attacked: the attack on it is wasted', use('Quick Net')),
    'Flop the Fish': E('+1d6 on any party attack against a creature the wielder has restrained; +2d6 instead with the wielder\'s trident'),
    'Reinforced Restraining': P('the net\'s save DC', 'getting free is an Athletics check against the same DC; the net has 25 HP and AC 15, which the DM keeps count of'),
  },
  turtle_dart_style: {
    'Slow and Steady': E('after a shortsword attack in heavy armor with a shield: no opportunity attacks against them'),
    'Readied Defense': E('a creature entering reach provokes a shortsword attack, in heavy armor with a shield', 'OPPORTUNITY_ATTACK'),
    'Deadly Emplacement': E('speed 0 for the turn and a d10 shortsword; refused after more than 10 feet of movement', act('Deadly Emplacement')),
  },
  weapon_and_torch_style: {
    'Torch Training': E('a torch deals 1d6 fire, Light, Nick always usable', 'ATTACK Weapon="Torch" or Hand="off"'),
    'Blinding Light': E('hurt by the torch and another weapon in one turn: blinded until the end of the attacker\'s next turn'),
    'Heated Steel': E('+proficiency bonus fire damage on hits with a metal weapon while the torch is in the other hand'),
  },
};

/** The DM's prompt lines for the held feats: how each feature is marked, and what the DM runs. */
export function martialPromptLines(featsRaw) {
  const lines = [];
  for (const k of martialKeys(featsRaw)) {
    const f = MARTIAL_FEAT_DATA.get(k);
    const auto = []; const marked = []; const dm = [];
    for (const [name, x] of Object.entries(FEATURES[k])) {
      if (x.run !== 'dm') (x.mark ? marked : auto).push(x.mark ? `${name}: ${x.mark}` : name);
      if (x.dm) dm.push(`${name}: ${x.dm}`);
    }
    lines.push(`${f.name}: ${[
      auto.length ? `the engine applies ${auto.join(', ')} by itself` : '',
      marked.length ? `add the marker field when the player does it: ${marked.join(' / ')}` : '',
      dm.length ? `YOU run: ${dm.join(' / ')}` : '',
    ].filter(Boolean).join('. ')}.`);
  }
  if (lines.length) lines.push('For FEAT_USE, Feat= is the feat\'s name. A feature the engine applies is stated in its result: narrate that and never add a number of your own. If the player names a feature that gives another attack, write that attack\'s marker in the reply that tells the last one\'s result.');
  return lines;
}

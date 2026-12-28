/**
 * arcanaCreatures.js — Arcana Unleashed (2026), Chapter 6, by lowercase name; bestiaryData.js
 * takes them in, so they are looked up, fought and pooled like every other creature.
 *
 * Built from the page extracts beside the brief (docs/pm/arcana-items-creatures), batches 13 to 15.
 * What these creatures do that no older one does is in services/creatureTraitService.js.
 *
 * Fields the older entries do not have:
 *   initiative    the printed bonus, where it is not the Dexterity modifier.
 *   spellcasting.daily  [{ n, spells, level?, shared?, when?, recharge?, together?, mimic? }]:
 *                 n uses a day, null at will; each spell its own count unless `shared`; `level`
 *                 when cast above its own; `when` is 'bonus', 'reaction' or 'legendary'.
 *                 `recharge`: the uses come back on that number or more on a d6, rolled by the
 *                 engine at the start of its turn (1: always). `together`: all n in one action.
 *                 `mimic`: not a casting, so nothing counters it. No spell slot is involved.
 *   unique        one person, not a kind: never dealt at random, never twice in a room.
 *   placed        never dealt at random either: put somewhere on purpose, and why.
 *   unconfirmed   what the source pages do not settle, in words.
 */
import { lookupSpell, spellEffectSpec } from './spellCatalog.js';

export const CREATURE_SOURCE = 'Arcana Unleashed (2026)';

const none = { resistances: [], vulnerabilities: [], immunities: [], conditionImmunities: [], traits: [], bonusActions: [], reactions: [], legendaryActions: [], sourceBook: CREATURE_SOURCE };
const hit = (dice, type) => ({ dice, type });
const atWill = (...spells) => ({ n: null, spells });
const each = (n, ...spells) => ({ n, spells });
const RESIST = { name: 'Magic Resistance', text: 'Advantage on saving throws against spells and other magical effects.' };
const PROTECT = (n) => ({ n, spells: ['Counterspell', 'Shield'], shared: true, when: 'reaction' });
const protective = (n) => ({ name: `Protective Magic${n ? ` (${n}/Day)` : ''}`, text: 'Casts Counterspell or Shield in answer to that spell\'s trigger.' });

/** The chassis the school Archmages share (p. 135). */
const archmage = (school, { hp, hitDice, burst, attacks, more = '', daily, text, ...rest }) => ({
  ...none, name: `${school} Archmage`, cr: '15', xp: 13000, size: 'Medium', type: 'Humanoid (Wizard)', alignment: 'Neutral',
  ac: 16, acNote: 'Mage Armor included', hp, hitDice, speed: '30 ft.', initiative: 8,
  abilities: { str: 10, dex: 16, con: 12, int: 20, wis: 15, cha: 16 }, saves: { con: 6, int: 10, wis: 7 },
  senses: 'Passive Perception 17', languages: 'Common plus five other languages', traits: [RESIST],
  ...rest,
  // A skill given as null is one this Archmage's page does not list.
  skills: Object.fromEntries(Object.entries({ arcana: 15, history: 10, perception: 7, ...rest.skills }).filter(([, v]) => v != null)),
  actions: [
    { name: 'Multiattack', kind: 'multiattack', text: `The archmage makes ${attacks} Arcane Burst attacks.${more}` },
    { name: 'Arcane Burst', kind: 'ranged', attackBonus: 10, reach: '5 ft.', range: '150 ft.', damage: [hit(burst, 'Force')], text: 'Melee or ranged.' },
    ...(rest.actions || []),
  ],
  spellcasting: { ability: 'Intelligence', dc: 18, attackBonus: 10, slots: null, spells: {}, daily, text },
});

/** The three Groundlings (pp. 143-144) share all but their numbers and their arms. */
const groundling = (name, { claw, more, saves, ...rest }) => ({
  ...none, name: `Groundling ${name}`, size: 'Medium', type: 'Monstrosity', alignment: 'Neutral Evil', speed: '30 ft., burrow 10 ft.',
  resistances: ['Poison'], languages: 'Common', saves,
  reactions: [{ name: 'Go to Ground', text: 'When an attack hits it while it is on the ground, it halves the attack\'s damage, rounded down. The engine does this by itself, on the first hit while its Reaction is free.' }],
  ...rest,
  actions: [
    ...(rest.actions || []),
    { name: 'Claw', kind: 'melee', attackBonus: 5, reach: '5 ft.', damage: [hit(claw, 'Slashing')], text: 'A target of Medium size or smaller is Grappled (escape DC 13) by one of its two paws.' },
    ...more],
});

/** What the three printed Living Spells share (pp. 145-146). */
const LIVING_CONDITIONS = ['Blinded', 'Charmed', 'Deafened', 'Exhaustion', 'Frightened', 'Grappled', 'Poisoned', 'Prone', 'Restrained'];
const living = (spell, { strikes, bonus, reach, strike, type, ability, dc, mimicry, ...rest }) => ({
  ...none, name: `Living ${spell}`, livingSpell: spell, type: 'Construct', alignment: 'Unaligned', ac: 15, speed: '25 ft., fly 25 ft. (hover)',
  languages: 'None', immunities: [type], conditionImmunities: LIVING_CONDITIONS, saves: {}, skills: {}, ...rest,
  traits: [{ name: 'Amorphous', text: 'It can move through a space as narrow as 1 inch without spending extra movement.' }, RESIST],
  actions: [
    ...(strikes ? [{ name: 'Multiattack', kind: 'multiattack', text: `It makes ${strikes} Magical Strike attacks.` }] : []),
    { name: 'Magical Strike', kind: 'melee', attackBonus: bonus, reach, damage: [hit(strike, type)], text: '' },
    { name: 'Spell Mimicry (Recharge 5-6)', kind: 'save', saveAbility: ability, saveDc: dc, text: mimicry }],
  spellcasting: { ability: null, dc, attackBonus: bonus, slots: null, spells: {}, daily: [{ n: 1, spells: [spell], recharge: 5, mimic: true }],
    text: 'Spell Mimicry is [ENEMY_CAST] with the spell\'s name. It is an effect and not a casting: no components, and nothing counters it.' },
});

export const ARCANA_CREATURES = {
  'abjurer archmage': archmage('Abjurer', {
    hp: 198, hitDice: '36d8+36', burst: '4d10+5', attacks: 'three', immunities: ['Psychic'], conditionImmunities: ['Charmed'],
    actions: [{ name: 'Banishing Blast (Recharge 6)', kind: 'save', range: '60-ft. Cone', saveAbility: 'cha', saveDc: 18, damage: [hit('10d8', 'Force')], text: 'Each creature in a 60-foot Cone makes a Charisma save. Failure: 45 (10d8) Force damage, and it is Incapacitated in a harmless demiplane until the start of the archmage\'s next turn, when it returns to the space it left or the nearest free one. Success: half damage only.' }],
    bonusActions: [
      { name: 'Fortify (Recharge 4-6)', text: 'The archmage gains 40 Temporary Hit Points.' },
      { name: 'Magic Disruption (2/Day)', text: 'Casts Dispel Magic or Globe of Invulnerability.' }],
    reactions: [{ name: 'Counterspell (3/Day)', text: 'Casts Counterspell in answer to that spell\'s trigger.' }],
    daily: [atWill('Arcane Lock', 'Detect Magic', 'Mage Armor', 'Mage Hand', 'Prestidigitation'), { ...each(2, 'Fireball'), level: 7 }, each(2, 'Nondetection', "Otiluke's Resilient Sphere"), each(1, 'Mind Blank', 'Teleport'),
      { n: 2, spells: ['Dispel Magic', 'Globe of Invulnerability'], shared: true, when: 'bonus' }, { n: 3, spells: ['Counterspell'], when: 'reaction' }],
    text: 'Mind Blank is already cast: the immunities to Psychic damage and the Charmed condition come from it.',
  }),
  'conjurer archmage': archmage('Conjurer', {
    hp: 225, hitDice: '41d8+41', burst: '4d10+5', attacks: 'four',
    bonusActions: [{ name: 'Benign Transposition (3/Day)', text: 'The archmage teleports up to 30 feet to a free space it can see, or changes places with a willing creature there.' }],
    reactions: [protective(3)],
    daily: [atWill('Detect Magic', 'Find Familiar', 'Mage Armor', 'Mage Hand', 'Prestidigitation', 'Unseen Servant'), each(2, 'Dimension Door'), each(1, 'Incendiary Cloud'), { ...each(1, 'Lightning Bolt'), level: 8 }, each(1, 'Plane Shift', 'Teleport'), PROTECT(3)],
    text: 'Distance is no concern to a Conjurer.',
  }),
  'diviner archmage': archmage('Diviner', {
    hp: 176, hitDice: '32d8+32', burst: '3d12+5', attacks: 'four', more: ' It can replace one of them with a casting of Mind Spike.', skills: { insight: 7, investigation: 10 },
    senses: 'Truesight 60 ft., Passive Perception 17', languages: 'All',
    reactions: [protective(3)],
    daily: [atWill('Detect Magic', 'Detect Thoughts', 'Mage Armor', 'Mage Hand', 'Prestidigitation'), { ...atWill('Mind Spike'), level: 4 }, each(2, 'Scrying', 'Sending'), each(1, 'Foresight', 'Telepathy'), PROTECT(3)],
    text: 'Foresight is cast before a fight.',
  }),
  'enchanter archmage': archmage('Enchanter', {
    hp: 214, hitDice: '39d8+39', burst: '3d10+5', attacks: 'four', skills: { persuasion: 13 },
    bonusActions: [
      { name: 'Dominate Person (1/Day)', text: 'Casts Dominate Person.' },
      { name: 'Duplicitous Magic (2/Day)', text: 'Casts Charm Person, Hold Person or Sleep.' }],
    reactions: [protective(3)],
    daily: [atWill('Detect Magic', 'Mage Armor', 'Mage Hand', 'Prestidigitation'), { ...each(2, 'Fireball'), level: 7 }, each(2, 'Geas', 'Modify Memory'),
      { n: 1, spells: ['Dominate Person'], when: 'bonus' }, { n: 2, spells: ['Charm Person', 'Hold Person', 'Sleep'], shared: true, when: 'bonus' }, PROTECT(3)],
    text: 'An Enchanter would rather be obeyed than fight.',
  }),
  'evoker archmage': archmage('Evoker', {
    hp: 214, hitDice: '39d8+39', burst: '4d10+5', attacks: 'four', more: ' It can replace one of them with a casting of Shatter.', speed: '30 ft., fly 30 ft.', skills: { intimidation: 8 },
    traits: [{ name: 'Evocation Sculptor', text: 'When it casts a spell with an area, it can spare itself and up to five creatures it can see: they succeed on the save and take no damage. Leave those it spares out of Targets.' }, RESIST],
    actions: [{ name: 'Evocation Barrage (Recharge 5-6)', kind: 'special', text: 'Casts Fireball, Ice Storm or Lightning Bolt twice, in any combination: two [ENEMY_CAST] in the one action.' }],
    reactions: [protective(3)],
    daily: [atWill('Detect Magic', 'Mage Armor', 'Mage Hand', 'Prestidigitation'), { ...atWill('Shatter'), level: 3 }, { n: 2, spells: ['Fireball', 'Ice Storm', 'Lightning Bolt'], shared: true, recharge: 5, together: true }, PROTECT(3)],
    text: 'An Evoker carves a safe place for its friends out of the blast.',
  }),
  'illusionist archmage': archmage('Illusionist', {
    hp: 220, hitDice: '40d8+40', burst: '3d10+5', attacks: 'four', skills: { deception: 8, history: null, stealth: 8 },
    bonusActions: [{ name: 'Beguiling Spells (2/Day)', text: 'Casts Hypnotic Pattern or Mirror Image.' }],
    reactions: [protective(3)],
    daily: [atWill('Detect Magic', 'Disguise Self', 'Invisibility', 'Mage Armor', 'Mage Hand', 'Minor Illusion', 'Prestidigitation'), each(2, 'Creation', 'Major Image', "Nystul's Magic Aura", 'Seeming'), each(1, 'Mirage Arcane', 'Weird'),
      { n: 2, spells: ['Hypnotic Pattern', 'Mirror Image'], shared: true, when: 'bonus' }, PROTECT(3)],
    text: 'An Illusionist is seldom where, or what, it seems.',
  }),
  'necromancer archmage': archmage('Necromancer', {
    hp: 225, hitDice: '41d8+41', burst: '3d10+5', attacks: 'four', more: ' It can replace one of them with a casting of Blight.', skills: { intimidation: 8 }, resistances: ['Necrotic'],
    traits: [RESIST, { name: 'Marshal Undead', text: 'Undead of its choice within 60 feet have Advantage on attack rolls and saving throws unless it is Incapacitated. The engine gives this to every Undead on its side.' }],
    reactions: [protective(3)],
    daily: [atWill('Blight', 'Detect Magic', 'Mage Armor', 'Mage Hand', 'Prestidigitation', 'Speak with Dead'), { ...each(1, 'Circle of Death'), level: 7 }, each(1, 'Create Undead'), PROTECT(3)],
    text: 'A Necromancer sends its dead in first.',
  }),
  'transmuter archmage': archmage('Transmuter', {
    hp: 220, hitDice: '40d8+40', burst: '4d10+5', attacks: 'four', speed: '40 ft., fly 30 ft.', senses: 'Darkvision 60 ft., Passive Perception 17',
    bonusActions: [{ name: 'Slow (2/Day)', text: 'Casts Slow.' }],
    reactions: [protective(3)],
    daily: [atWill('Alter Self', 'Detect Magic', 'Knock', 'Mage Armor', 'Mage Hand', 'Polymorph', 'Prestidigitation'), each(2, 'Gaseous Form'), each(1, 'Reverse Gravity'), { n: 2, spells: ['Slow'], when: 'bonus' }, PROTECT(3)],
    text: 'A Transmuter changes itself, the ground and whoever stands on it.',
  }),
  baelnorn: {
    ...none, name: 'Baelnorn', cr: '18', xp: 20000, size: 'Medium', type: 'Undead (Wizard)', alignment: 'Neutral Good', ac: 18, hp: 255, hitDice: '34d8+102', speed: '30 ft.', initiative: 15,
    placed: 'Put in place on purpose, never dealt at random. The book sets baelnorns over the ruins of Myth Drannor, and Myth Drannor is a living city until 714 DR: before then one guards a vault, a crypt or a grove, and never that city\'s ruins.',
    abilities: { str: 11, dex: 16, con: 16, int: 21, wis: 14, cha: 16 }, saves: { dex: 9, con: 9, int: 11, wis: 8 }, skills: { arcana: 17, history: 11, insight: 8, perception: 8 },
    resistances: ['Lightning', 'Radiant'], immunities: ['Necrotic', 'Poison'], conditionImmunities: ['Charmed', 'Exhaustion', 'Frightened', 'Paralyzed', 'Poisoned'],
    senses: 'Truesight 120 ft., Passive Perception 18', languages: 'All',
    traits: [{ name: 'Legendary Resistance (3/Day)', text: 'If it fails a saving throw, it can choose to succeed instead. In its lair: 4/Day.' }, RESIST],
    actions: [
      { name: 'Multiattack', kind: 'multiattack', text: 'The baelnorn makes three attacks, using Arcane Burst or Paralyzing Touch in any combination. It can replace two of them with a casting of Lightning Bolt.' },
      { name: 'Arcane Burst', kind: 'ranged', attackBonus: 11, reach: '5 ft.', range: '120 ft.', damage: [hit('4d12+5', 'Force')], text: 'Melee or ranged.' },
      { name: 'Paralyzing Touch', kind: 'melee', attackBonus: 11, reach: '5 ft.', damage: [hit('2d4+5', 'Cold')], text: 'The target is Paralyzed until the start of the baelnorn\'s next turn.' }],
    reactions: [{ name: 'Counterspell', text: 'Casts Counterspell in answer to that spell\'s trigger.' }],
    legendaryActions: [
      { name: 'Frightening Glance', text: 'It casts Fear, and cannot do this again until the start of its next turn.' },
      { name: 'Overwhelming Radiance', saveAbility: 'con', saveDc: 19, range: '20-ft. Emanation', damage: [hit('2d10', 'Radiant')], text: 'Each creature in a 20-foot Emanation from it makes a Constitution save, Undead with Disadvantage. Failure: 11 (2d10) Radiant damage. Success: half.' },
      { name: 'Recuperative Teleport', text: 'It teleports up to 60 feet to a free space it can see and regains 11 (2d10) Hit Points, and cannot do this again until the start of its next turn.' }],
    spellcasting: { ability: 'Intelligence', dc: 19, attackBonus: null, slots: null, spells: {},
      daily: [atWill('Detect Magic', 'Detect Thoughts', 'Dispel Magic', 'Invisibility', 'Mage Hand', 'Prestidigitation'), { ...atWill('Lightning Bolt'), level: 4 }, each(2, 'Dimension Door', 'Scrying'), each(1, 'Clone', 'Guards and Wards'), { n: 1, spells: ['Fear'], when: 'legendary', recharge: 1 }, { n: null, spells: ['Counterspell'], when: 'reaction' }],
      text: '3 legendary actions; in its lair 4, and it is worth 22,000 XP there. In its lair it also casts Project Image without components (Intelligence, DC 19, anywhere in the lair), and nothing teleports or crosses the planes into it or out of it; both end if it is destroyed or moves its lair.' },
  },
  darkenbeast: {
    ...none, name: 'Darkenbeast', cr: '4', xp: 1100, size: 'Medium', type: 'Monstrosity', alignment: 'Neutral Evil', ac: 15, hp: 60, hitDice: '8d8+24', speed: '20 ft., fly 40 ft.', initiative: 4,
    abilities: { str: 17, dex: 14, con: 16, int: 5, wis: 10, cha: 13 }, saves: { str: 5 }, skills: { perception: 2, stealth: 4 },
    conditionImmunities: ['Frightened'], senses: 'Darkvision 60 ft., Passive Perception 12', languages: 'None',
    traits: [
      { name: 'Spell Imprint', text: 'When it was made its creator stored one spell in it, of level 5 or lower and cast as an action. Within 30 feet of it the creator can cast that spell without components, with the creator\'s own DC, and it comes from the darkenbeast, which then dies in purple flame: [ENEMY_CAST: Enemy="the creator" Spell="..." Targets="..." Via="Darkenbeast"].' },
      { name: 'Sunlight Sensitivity', text: 'In sunlight it has Disadvantage on ability checks and attack rolls.' }],
    actions: [
      { name: 'Multiattack', kind: 'multiattack', text: 'The darkenbeast makes three Rend attacks.' },
      { name: 'Rend', kind: 'melee', attackBonus: 5, reach: '5 ft.', damage: [hit('2d8+3', 'Slashing')], text: '' }],
    bonusActions: [{ name: 'Shadow Stalker', text: 'In Dim Light or Darkness it takes the Disengage or Hide action.' }],
    // What it was before, on a d6 (p. 142).
    origins: ['Cobra: a flared neck and scales', 'Fox: reddish fur, a vulpine look', 'Panther: sharp claws, a high-pitched scream', 'Rabbit: long ears, skittish', 'Turtle: a blunt snout, a shell', 'Wolf: eerie howls'],
  },
  'groundling grunt': groundling('Grunt', {
    cr: '1', xp: 200, ac: 14, hp: 45, hitDice: '7d8+14', initiative: 2, abilities: { str: 16, dex: 15, con: 14, int: 7, wis: 10, cha: 8 }, saves: { con: 4 }, skills: { perception: 2, stealth: 4, survival: 2 },
    senses: 'Darkvision 120 ft., Passive Perception 12', claw: '1d8+3',
    more: [{ name: 'Sling', kind: 'ranged', attackBonus: 4, range: '30/120 ft.', damage: [hit('2d4+2', 'Bludgeoning')], text: '' }],
  }),
  'groundling stalker': groundling('Stalker', {
    cr: '2', xp: 450, ac: 15, hp: 52, hitDice: '8d8+16', initiative: 5, abilities: { str: 16, dex: 16, con: 14, int: 8, wis: 12, cha: 8 }, saves: { dex: 5, con: 4 }, skills: { perception: 3, stealth: 5, survival: 3 },
    senses: 'Darkvision 120 ft., Passive Perception 13', claw: '2d8+3',
    more: [{ name: 'Heavy Crossbow', kind: 'ranged', attackBonus: 5, range: '100/400 ft.', damage: [hit('2d10+3', 'Piercing')], text: '' }],
  }),
  'groundling slayer': groundling('Slayer', {
    cr: '3', xp: 700, ac: 15, hp: 58, hitDice: '9d8+18', speed: '30 ft., burrow 20 ft.', initiative: 5, abilities: { str: 17, dex: 16, con: 15, int: 10, wis: 13, cha: 8 }, saves: { dex: 5 }, skills: { perception: 3, stealth: 7, survival: 3 },
    senses: 'Darkvision 120 ft., Passive Perception 13', claw: '2d8+3',
    actions: [{ name: 'Multiattack', kind: 'multiattack', text: 'The groundling makes two attacks, using Claw or Dagger in any combination.' }],
    more: [{ name: 'Dagger', kind: 'melee', attackBonus: 5, reach: '5 ft.', range: '20/60 ft.', damage: [hit('1d4+3', 'Piercing'), hit('2d6', 'Poison')], text: 'Melee or ranged; it carries six.' }],
    unconfirmed: ['Constitution save: cut off in the photograph of p. 144. +2, the plain modifier, is used; the Grunt and the Stalker both print a proficient save, which here would be +4. A new photograph of the page settles it.'],
  }),
  'living thunderwave': living('Thunderwave', {
    cr: '1', xp: 200, size: 'Medium', hp: 30, hitDice: '4d8+12', initiative: 1, abilities: { str: 10, dex: 13, con: 16, int: 3, wis: 6, cha: 6 }, senses: 'Blindsight 60 ft., Passive Perception 8',
    bonus: 5, reach: '5 ft.', strike: '1d6+3', type: 'Thunder', ability: 'con', dc: 13,
    mimicry: 'Each creature in a 15-foot Cube from it makes a Constitution save. Failure: 9 (2d8) Thunder damage, and it is pushed 10 feet away. Success: half damage only. Either way the boom is heard 300 feet off.',
  }),
  'living vitriolic sphere': living('Vitriolic Sphere', {
    cr: '5', xp: 1800, size: 'Large', hp: 76, hitDice: '8d10+32', initiative: 2, abilities: { str: 10, dex: 15, con: 18, int: 3, wis: 10, cha: 6 }, senses: 'Blindsight 60 ft., Passive Perception 10',
    strikes: 'two', bonus: 7, reach: '10 ft.', strike: '5d6+4', type: 'Acid', ability: 'dex', dc: 15,
    mimicry: 'Each creature in a 20-foot-radius Sphere at a point within 150 feet makes a Dexterity save. Failure: 25 (10d4) Acid damage, and 12 (5d4) more at the end of the target\'s next turn. Success: half the first damage only.',
  }),
  'living cone of cold': living('Cone of Cold', {
    cr: '7', xp: 2900, size: 'Large', hp: 105, hitDice: '10d10+50', initiative: 2, abilities: { str: 10, dex: 15, con: 20, int: 3, wis: 11, cha: 6 }, senses: 'Blindsight 60 ft., Passive Perception 10',
    strikes: 'two', bonus: 8, reach: '10 ft.', strike: '5d8+5', type: 'Cold', ability: 'con', dc: 16,
    mimicry: 'Each creature in a 60-foot Cone makes a Constitution save. Failure: 36 (8d8) Cold damage. Success: half.',
  }),
  spellguard: {
    ...none, name: 'Spellguard', cr: '5', xp: 1800, size: 'Medium or Small', type: 'Humanoid', alignment: 'Lawful Neutral', ac: 20, hp: 105, hitDice: '14d8+42', speed: '30 ft.', initiative: 3,
    abilities: { str: 18, dex: 11, con: 16, int: 12, wis: 13, cha: 10 }, saves: { con: 6, wis: 4 }, skills: { arcana: 4, athletics: 7, perception: 4 },
    senses: 'Passive Perception 14', languages: 'Common',
    traits: [{ name: 'Superior Magic Resistance', text: 'Advantage on saving throws against spells and other magical effects, and spell attacks have Disadvantage against it. The engine applies both.' }],
    actions: [
      { name: 'Multiattack', kind: 'multiattack', text: 'The spellguard makes two attacks, using Force Flail or Javelin in any combination.' },
      { name: 'Force Flail', kind: 'melee', attackBonus: 7, reach: '5 ft.', damage: [hit('1d8+4', 'Bludgeoning'), hit('2d6', 'Force')], text: '' },
      { name: 'Javelin', kind: 'ranged', attackBonus: 7, reach: '5 ft.', range: '30/120 ft.', damage: [hit('3d6+4', 'Piercing')], text: 'Melee or ranged; it carries six.' }],
    reactions: [{ name: 'Defensive Divination', text: 'When an ally within 5 feet is hit by an attack from a creature it can see, or fails a save against a spell or magical effect, it rolls 1d20 and can put that roll in place of the d20. The engine does this by itself, the first time it can, while its Reaction is free.' }],
  },
  taisus: {
    ...none, name: 'Taisus', cr: '19', xp: 22000, size: 'Huge', type: 'Aberration', alignment: 'Chaotic Neutral', ac: 18, hp: 310, hitDice: '27d12+135', speed: '40 ft., fly 60 ft. (hover)', initiative: 10,
    abilities: { str: 17, dex: 18, con: 20, int: 25, wis: 22, cha: 19 }, saves: { dex: 10, con: 11, int: 13, wis: 12 }, skills: { arcana: 19, insight: 12, perception: 12 },
    immunities: ['Poison'], conditionImmunities: ['Charmed', 'Exhaustion', 'Frightened', 'Grappled', 'Paralyzed', 'Petrified', 'Poisoned', 'Restrained'],
    senses: 'Truesight 120 ft., Passive Perception 22', languages: 'All; telepathy 120 ft.',
    traits: [
      { name: 'Arcane Immortality', text: 'When it dies, its body falls to glittering dust, and it gains a new body with all its Hit Points in 1d10 days, in a free space within 5 feet of a place it named when it was made, unless a Wish spell cast on the remains prevents it.' },
      { name: 'Legendary Resistance (4/Day)', text: 'If it fails a saving throw, it can choose to succeed instead.' }, RESIST],
    actions: [
      { name: 'Multiattack', kind: 'multiattack', text: 'The taisus makes two Brain Drain attacks.' },
      { name: 'Brain Drain', kind: 'melee', attackBonus: 13, reach: '20 ft.', damage: [hit('3d8+7', 'Force'), hit('3d10', 'Psychic')], text: 'A target with spell slots makes a DC 21 Constitution save, and on a failure loses its highest-level unexpended slot.' }],
    reactions: [protective(0)],
    legendaryActions: [
      { name: 'Deadly Drain', text: 'It makes one Brain Drain attack, and cannot do this again until the start of its next turn.' },
      { name: 'Teleport', text: 'It teleports itself, and a willing creature it can see within 10 feet, up to 120 feet to a free space it can see.' }],
    spellcasting: { ability: 'Intelligence', dc: 21, attackBonus: null, slots: null, spells: {},
      daily: [atWill('Detect Magic', 'Invisibility', 'Mage Hand'), { ...atWill('Fireball'), level: 5 }, each(2, "Jallarzi's Storm of Radiance", 'Plane Shift', 'Scrying'), each(1, 'Befuddlement', 'Disintegrate'), { n: null, spells: ['Counterspell', 'Shield'], when: 'reaction' }],
      text: 'It needs no Material components. 3 legendary actions.' },
  },
  venger: {
    ...none, unique: true, name: 'Venger', cr: '17', xp: 18000, size: 'Medium', type: 'Fiend', alignment: 'Neutral Evil', ac: 19, hp: 202, hitDice: '27d8+81', speed: '30 ft., fly 30 ft.', initiative: 17,
    abilities: { str: 18, dex: 20, con: 16, int: 17, wis: 14, cha: 21 }, saves: { con: 9, wis: 8 }, skills: { arcana: 9, deception: 11, intimidation: 11, perception: 8 },
    resistances: ['Cold', 'Fire', 'Lightning', 'Poison'], conditionImmunities: ['Poisoned'],
    senses: 'Darkvision 120 ft. (unimpeded by magical Darkness), Passive Perception 18', languages: 'Abyssal, Common, Infernal',
    traits: [
      { name: 'Fiendish Restoration', text: 'When he dies, his body falls to crimson dust, and he gains a new body with all his Hit Points in 1d10 days in one of his lairs.' },
      { name: 'Legendary Resistance (3/Day)', text: 'If he fails a saving throw, he can choose to succeed instead. In his lair: 4/Day.' }, RESIST,
      { name: 'Mounted Adept', text: 'While he is mounted, he and the mount have Advantage on Dexterity saves, and he can make an attack aimed at the mount target him instead, unless he is Incapacitated.' }],
    actions: [
      { name: 'Multiattack', kind: 'multiattack', text: 'Venger makes three attacks, using Crimson Claw or Crimson Blast in any combination.' },
      { name: 'Crimson Claw', kind: 'melee', attackBonus: 11, reach: '5 ft.', damage: [hit('2d8+5', 'Slashing'), hit('3d6', 'Fire')], text: '' },
      { name: 'Crimson Blast', kind: 'ranged', attackBonus: 11, range: '120 ft.', damage: [hit('3d12+5', 'Force')], text: '' }],
    bonusActions: [{ name: 'Telekinesis (2/Day)', text: 'Casts Telekinesis.' }],
    reactions: [protective(0)],
    legendaryActions: [
      { name: 'Booming Censure', saveAbility: 'wis', saveDc: 19, range: '60 ft.', damage: [hit('4d6', 'Psychic')], text: 'One creature he can see within 60 feet makes a Wisdom save. Failure: 14 (4d6) Psychic damage, and it is Frightened until the end of its next turn. Success: half damage only.' },
      { name: 'Crimson Strike', text: 'He makes one Crimson Claw or Crimson Blast attack.' },
      { name: 'Magic-Binding Chains', saveAbility: 'dex', saveDc: 19, range: '30 ft.', damage: [], text: 'One creature he can see within 30 feet makes a Dexterity save. Failure: it is Restrained until the end of its next turn, and cannot take the Magic action while it is. Either way he cannot do this again until the start of his next turn.' }],
    spellcasting: { ability: 'Charisma', dc: 19, attackBonus: null, slots: null, spells: {},
      daily: [atWill('Detect Magic', 'Invisibility', 'Mage Hand', 'Silent Image'), each(2, 'Alter Self', 'Contact Other Plane', 'Create Undead', 'Dimension Door'), each(1, 'Control Weather', 'Imprisonment'), { n: 2, spells: ['Telekinesis'], when: 'bonus' }, { n: null, spells: ['Counterspell', 'Shield'], when: 'reaction' }],
      text: '3 legendary actions; in his lair 4, and he is worth 20,000 XP there.' },
  },
};

/** Damage the spell list records only in part: the types a spell deals or offers beyond it. */
const MORE_TYPES = {
  'chromatic orb': ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison', 'Thunder'],
  "bigby's hand": ['Force', 'Bludgeoning'], 'ice knife': ['Piercing', 'Cold'], 'storm sphere': ['Bludgeoning', 'Lightning'],
};
const TYPES = ['Acid', 'Bludgeoning', 'Cold', 'Fire', 'Force', 'Lightning', 'Necrotic', 'Piercing', 'Poison', 'Psychic', 'Radiant', 'Slashing', 'Thunder'];
const ABILITY = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const titled = (s) => s.replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Of|The|And)\b/g, (w) => w.toLowerCase());

/**
 * A Living Spell of any other spell (p. 145): a Wizard Conjuration or Evocation spell of level 1-5
 * that deals damage. Its level picks the block (1-2 Thunderwave, 3-4 Vitriolic Sphere, 5 Cone of
 * Cold); its damage types become the immunity, the Magical Strike deals one of them (`strike`, or
 * the first), and Spell Mimicry has the spell's effect at that block's DC and attack bonus.
 * Returns the block, or { refuse } in words.
 */
export function livingSpell(name, { strike = null } = {}) {
  const key = String(name || '').toLowerCase().trim();
  const spell = lookupSpell(key);
  if (!spell) return { refuse: `there is no spell called "${name}"` };
  const title = titled(key);
  if (!(spell.classes || []).includes('Wizard')) return { refuse: `${title} is not on the Wizard list` };
  if (!['Conjuration', 'Evocation'].includes(spell.school)) return { refuse: `${title} is ${spell.school}: a living spell is Conjuration or Evocation` };
  if (!(spell.level >= 1 && spell.level <= 5)) return { refuse: `${title} is ${spell.level ? `level ${spell.level}` : 'a cantrip'}: a living spell is level 1 to 5` };
  const fx = spellEffectSpec(key, { slotLevel: spell.level });
  const types = MORE_TYPES[key] || (fx?.kind === 'damage' ? TYPES.filter((t) => new RegExp(t, 'i').test(String(fx.damageType))) : []);
  if (!types.length) return { refuse: `${title} deals no damage, and a living spell is one that does` };
  const base = ARCANA_CREATURES[spell.level <= 2 ? 'living thunderwave' : spell.level <= 4 ? 'living vitriolic sphere' : 'living cone of cold'];
  if (key === base.livingSpell.toLowerCase()) return base;
  const type = types.find((t) => t.toLowerCase() === String(strike || '').toLowerCase()) || types[0];
  const { dc, attackBonus } = base.spellcasting;
  const dice = fx?.kind === 'damage' ? ` The spell's own damage is ${fx.spec}.` : '';
  return {
    ...base, name: `Living ${title}`, livingSpell: title, immunities: types,
    actions: base.actions.map((a) => (a.name === 'Magical Strike' ? { ...a, damage: [{ ...a.damage[0], type }] }
      : a.kind === 'save' ? { name: a.name, kind: spell.save ? 'save' : 'special', ...(spell.save ? { saveAbility: spell.save, saveDc: dc } : {}),
        text: `It has the effect of ${title}, ${spell.save ? `${ABILITY[spell.save]} save DC ${dc}` : `attack +${attackBonus} where the spell calls for one`}, over the spell's own range and area.${dice}` } : a)),
    spellcasting: { ...base.spellcasting, daily: [{ ...base.spellcasting.daily[0], spells: [title] }] },
  };
}

export default { ARCANA_CREATURES, CREATURE_SOURCE, livingSpell };

/**
 * arcanaCreatures.js — Arcana Unleashed (2026), Chapter 6, by lowercase name; bestiaryData.js
 * takes them in, so they are looked up, fought and pooled like every other creature.
 *
 * Built from the page extracts beside the brief (docs/pm/arcana-items-creatures): batch 13 has
 * the first four of the eight school Archmages, batch 15 Taisus and Venger. The other four
 * Archmages, the Baelnorn, the Darkenbeast, the three Groundlings, the Living Spells and the
 * Spellguard are in batch 14, which has not been supplied: no numbers are made up for them.
 *
 * Fields the older entries do not have:
 *   initiative    the printed bonus, where it is not the Dexterity modifier.
 *   spellcasting.daily  [{ n, spells, level?, shared?, when? }]: n uses a day, null at will;
 *                 each spell its own count unless `shared`; `level` when cast above its own;
 *                 `when` is 'bonus' or 'reaction'. No spell slot is involved.
 *   unique        one person, not a kind: never dealt at random, never twice in a room.
 *   unconfirmed   what the source pages do not settle, in words.
 */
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
  skills: { arcana: 15, history: 10, perception: 7, ...rest.skills },
  actions: [
    { name: 'Multiattack', kind: 'multiattack', text: `The archmage makes ${attacks} Arcane Burst attacks.${more}` },
    { name: 'Arcane Burst', kind: 'ranged', attackBonus: 10, reach: '5 ft.', range: '150 ft.', damage: [hit(burst, 'Force')], text: 'Melee or ranged.' },
    ...(rest.actions || []),
  ],
  spellcasting: { ability: 'Intelligence', dc: 18, attackBonus: 10, slots: null, spells: {}, daily, text },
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
    unconfirmed: ['Booming Censure: the average of 14 is readable on p. 150, the dice are not. 4d6 is what they appear to be. A new photograph of the page settles it.'],
  },
};

export default { ARCANA_CREATURES, CREATURE_SOURCE };

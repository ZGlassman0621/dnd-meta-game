/**
 * The 29 feats of Arcana Unleashed (2026), arcana-spells-feats, 2026-12-27.
 * Book content, kept apart from the 2024 PHB list and from the homebrew lists.
 *
 * `effect` is what the DM is told; the source tag is internal and never reaches the
 * player. `magic` is what magicFeatService reads:
 *   cantrips        granted outright (casting ability chosen with the feat)
 *   prepared        spell level -> spell, always prepared once the character has slots
 *                   of that level (slots, not character level)
 *   free            a granted spell with one cast of its own a long rest
 *   school          the school of magic the benefit answers
 *   uses            'pb' | 'ability' | n, back on a long rest
 *   choices         what is picked with the feat, checked by checkFeatChoices
 */
export const ARCANA_SOURCE = 'Arcana Unleashed (2026)';

const MENTAL = ['int', 'wis', 'cha'];
const caster = { id: 'spellcasting_ability', from: MENTAL };
const adept = (key, school, spells, unique, extra = {}) => ({
  key, name: `${school} Adept`, category: 'general',
  effect: `+1 Intelligence, Wisdom, or Charisma (max 20). With spell slots of a spell's level, always has prepared: ${spells.join(', ')}. ${unique}`,
  magic: { adept: true, school, prepared: Object.fromEntries(spells.map((s, i) => [i + 1, s])), ...extra },
});

export const ARCANA_FEATS = [
  // Origin (10)
  { key: 'arcane_artist', name: 'Arcane Artist', category: 'origin',
    effect: 'Knows Minor Illusion. Inspiring Magic: when they cast an Illusion spell, one ally they can see within 30 ft gains Heroic Inspiration, once per long rest ([FEAT_USE: Feat="Arcane Artist" Target="<ally>"] right after the cast)',
    magic: { cantrips: ['Minor Illusion'], choices: [caster], school: 'Illusion', uses: 1 } },
  { key: 'arcane_eloquence', name: 'Arcane Eloquence', category: 'origin',
    effect: 'Knows Vicious Mockery. Smooth Talker: 1d4 is added to their Charisma (Deception, Intimidation, or Persuasion) checks; the engine asks for the die',
    magic: { cantrips: ['Vicious Mockery'], choices: [caster], checkDie: ['deception', 'intimidation', 'persuasion'] } },
  { key: 'arcane_infiltrator', name: 'Arcane Infiltrator', category: 'origin',
    effect: 'Knows Friends. Cunning Diversion: Dodge as a Bonus Action, proficiency bonus times per long rest ([DODGE: Target="<name>" Bonus="true"]; the engine counts it)',
    magic: { cantrips: ['Friends'], choices: [caster], uses: 'pb' } },
  { key: 'arcane_omens', name: 'Arcane Omens', category: 'origin',
    effect: 'Knows Guidance. Helpful Premonition: when they or a creature they can see within 30 ft fails a saving throw, a Reaction adds 1d4 to the total, proficiency bonus times per long rest (for a companion: [FEAT_USE: Feat="Arcane Omens" Target="<name>"]; for their own save they say it with the die)',
    magic: { cantrips: ['Guidance'], choices: [caster], uses: 'pb' } },
  { key: 'arcane_overload', name: 'Arcane Overload', category: 'origin',
    effect: 'Knows Fire Bolt. Power Surge: when an Evocation spell of theirs deals damage, add their proficiency bonus to one damage roll of it, once per long rest; they say it with the damage',
    magic: { cantrips: ['Fire Bolt'], choices: [caster], school: 'Evocation', uses: 1 } },
  { key: 'arcane_safeguard', name: 'Arcane Safeguard', category: 'origin',
    effect: 'Knows Resistance and may cast it as a Bonus Action, proficiency bonus times per long rest ([SPELL_CAST: Spell="Resistance" Level=0 Bonus="true" Target="<ally>"]). Sheltering Aid: an ally they Help with an ability check gains temporary hit points equal to their proficiency bonus; the engine gives them on [HELP_CHECK]',
    magic: { cantrips: ['Resistance'], choices: [caster], uses: 'pb' } },
  { key: 'arcane_undertaker', name: 'Arcane Undertaker', category: 'origin',
    effect: 'Knows one Cleric or Wizard Necromancy cantrip. Knowledge from the Dead: 1d4 is added to their Intelligence (History) and Wisdom (Medicine) checks; the engine asks for the die. Understanding of Death: when they take the Help action to stabilize a creature at 0 hit points they gain Heroic Inspiration, once per long rest ([FEAT_USE: Feat="Arcane Undertaker" Target="<creature>"])',
    magic: { choices: [caster, { id: 'cantrip', spell: { level: 0, school: 'Necromancy', lists: ['cleric', 'wizard'] } }], checkDie: ['history', 'medicine'], uses: 1 } },
  { key: 'familiar_friend', name: 'Familiar Friend', category: 'origin',
    effect: 'Always has Find Familiar prepared, and casts it once per long rest without a slot or materials ([SPELL_CAST: Spell="Find Familiar" Level=1 Free="true"]). Fortified Familiar: the familiar has extra hit points equal to twice their level. Helpful Friend: Advantage on an ability check with a skill they are proficient in while the familiar is within 5 ft, proficiency bonus times per long rest (Feat="Helpful Friend" on the ROLL_REQUEST)',
    magic: { choices: [caster], free: { spell: 'Find Familiar', level: 1, noMaterial: true }, uses: 'pb' } },
  { key: 'portal_jumper', name: 'Portal Jumper', category: 'origin',
    effect: 'Resistance to one chosen type (Necrotic, Psychic, or Radiant). Portal Step: once per turn, spend 15 ft of movement to teleport up to 15 ft to a free space they can see, proficiency bonus times per long rest ([FEAT_USE: Feat="Portal Jumper" Target="<area>"])',
    magic: { choices: [{ id: 'damage_type', from: ['necrotic', 'psychic', 'radiant'] }], uses: 'pb' } },
  { key: 'transmuted_anatomy', name: 'Transmuted Anatomy', category: 'origin',
    effect: 'Speed +5 ft. Advantage on saves against effects that would change their shape against their will (say so with Against="polymorphed" on the ROLL_REQUEST). When they fail a Constitution save, a Reaction adds 1d4, proficiency bonus times per long rest; they say it with the die',
    magic: { speed: 5, uses: 'pb' } },

  // General: the school Adepts (8)
  adept('abjuration_adept', 'Abjuration', ['Shield', 'Lesser Restoration', 'Protection from Energy', 'Banishment', 'Mass Cure Wounds'],
    'Protective Ward: after an Abjuration spell cast with a slot, they or one creature they can see within 30 ft gains temporary hit points equal to twice the slot level ([FEAT_USE: Feat="Abjuration Adept" Target="<name>"])'),
  adept('conjuration_adept', 'Conjuration', ['Entangle', 'Misty Step', 'Conjure Animals', 'Dimension Door', 'Conjure Elemental'],
    'Persistent Conjuration: the modifier of the raised ability is added to Constitution saves to keep Concentration on a Conjuration spell; the engine adds it'),
  adept('divination_adept', 'Divination', ['Detect Evil and Good', 'Mind Spike', 'Clairvoyance', 'Divination', 'Scrying'],
    'Prescient Intervention: as a Reaction before a creature they can see within 60 ft makes a D20 Test, give it Advantage or Disadvantage, once per long rest and again after a Divination spell cast with a slot ([FEAT_USE: Feat="Divination Adept" Target="<name>" Option="advantage|disadvantage"])', { uses: 1 }),
  adept('enchantment_adept', 'Enchantment', ['Dissonant Whispers', 'Enthrall', 'Hold Person', 'Dominate Beast', 'Modify Memory'],
    'Subtle Enchantments: Enchantment spells cast with a slot need no components, except a costly or consumed material; nobody sees or hears the casting', { subtle: true }),
  adept('evocation_adept', 'Evocation', ['Chromatic Orb', 'Shatter', 'Fireball', 'Vitriolic Sphere', 'Wall of Force'],
    'Fueled Evocation: once per turn, when an Evocation spell of theirs deals damage, they roll up to two unspent Hit Point Dice and add them to one damage roll; they say it with the damage and the dice are spent'),
  adept('illusion_adept', 'Illusion', ['Silent Image', 'Phantasmal Force', 'Major Image', 'Hallucinatory Terrain', 'Seeming'],
    'Masterful Illusions: Illusion spells cast with a slot need no components, except a costly or consumed material; checks to see through their illusions have Disadvantage', { subtle: true }),
  adept('necromancy_adept', 'Necromancy', ['Inflict Wounds', 'Ray of Enfeeblement', 'Vampiric Touch', 'Blight', 'Raise Dead'],
    'Life Manipulation: right after a Necromancy spell cast with a slot, they roll up to two unspent Hit Point Dice and regain the total plus the slot level; they send the dice and the dice are spent'),
  adept('transmutation_adept', 'Transmutation', ['Jump', 'Spider Climb', 'Slow', 'Polymorph', 'Animate Objects'],
    'Magical Augmentation: a Transmutation spell cast with a slot on their own turn raises their Speed by five times the slot level until the end of the turn; the engine adds it'),

  // General: the familiar feats (4)
  { key: 'elemental_familiar', name: 'Elemental Familiar', category: 'general',
    effect: "+1 to one ability (max 20). Casting Find Familiar, choose Acid, Cold, Fire, Lightning, or Thunder (Choice= on the SPELL_CAST): the familiar resists that type, and as a Bonus Action the caster orders it, within 120 ft, to burst with its Reaction: each creature within 5 ft of it makes a Dexterity save or takes 2d4 of that type and, if Medium or smaller, falls Prone ([FEAT_USE: Feat=\"Elemental Familiar\" Targets=\"<everyone within 5 ft of it>\"])",
    magic: { familiarTypes: ['acid', 'cold', 'fire', 'lightning', 'thunder'] } },
  { key: 'otherworldly_familiar', name: 'Otherworldly Familiar', category: 'general',
    effect: '+1 to one ability (max 20). Casting Find Familiar, choose Necrotic, Poison, Psychic, Radiant, or Thunder (Choice= on the SPELL_CAST): the familiar resists that type. Phase Walk: it moves through creatures and objects as if they were Difficult Terrain, and is put back in the last free space if it ends its turn inside an object',
    magic: { familiarTypes: ['necrotic', 'poison', 'psychic', 'radiant', 'thunder'] } },
  { key: 'soothing_familiar', name: 'Soothing Familiar', category: 'general',
    effect: '+1 to one ability (max 20). Healing Beacon: while the familiar is within 120 ft of its owner, an ally within 5 ft of it who rolls a die to restore hit points can treat a 1 or 2 as a 3',
    magic: {} },
  { key: 'warlike_familiar', name: 'Warlike Familiar', category: 'general',
    effect: "+1 to one ability (max 20). Always has Battle Familiar prepared, and casts it once per long rest without a slot. Intercept Attack: when an attack roll hits a creature within 5 ft of the familiar, the familiar's Reaction adds its owner's proficiency bonus to that creature's Armor Class; the engine offers it",
    magic: { free: { spell: 'Battle Familiar', level: 2 } } },

  // General: the rest (3)
  { key: 'magic_connoisseur', name: 'Magic Connoisseur', category: 'general',
    effect: '+1 Intelligence, Wisdom, or Charisma (max 20). A level 1 and a level 2 spell from the Magic Initiate list are always prepared, and each is cast once per long rest without a slot (Free="true"); on gaining a level one of them may be exchanged',
    magic: { choices: [{ id: 'level1_spell', spell: { level: 1, lists: 'magic_initiate' } }, { id: 'level2_spell', spell: { level: 2, lists: 'magic_initiate' } }] } },
  { key: 'spell_resistant', name: 'Spell Resistant', category: 'general',
    effect: '+1 Dexterity or Constitution (max 20). Resistance to one chosen type (Necrotic, Psychic, Radiant, or Thunder). When they would fail a save against a spell or magical effect they add 1d6 to the total, proficiency bonus times per long rest; they say it with the die',
    magic: { choices: [{ id: 'damage_type', from: ['necrotic', 'psychic', 'radiant', 'thunder'] }], uses: 'pb' } },
  { key: 'spell_subterfuge', name: 'Spell Subterfuge', category: 'general',
    effect: '+1 Intelligence, Wisdom, or Charisma (max 20). Shrouding Spells: after a spell with a casting time of an action cast with a slot, take both Dash and Hide as one Bonus Action, as many times per long rest as the modifier of the raised ability ([FEAT_USE: Feat="Spell Subterfuge"]). Sneaky Casting: a Verbal component or a spell attack does not end their hiding if they end the turn behind three-quarters or total cover',
    magic: { uses: 'ability' } },

  // Fighting Style (1)
  { key: 'arcane_warrior', name: 'Arcane Warrior', category: 'fighting_style',
    effect: 'Knows two Wizard cantrips, cast with Intelligence, Wisdom, or Charisma (chosen with the feat); on gaining a level one of them may be exchanged',
    magic: { choices: [caster, { id: 'cantrips', count: 2, spell: { level: 0, lists: ['wizard'] } }] } },

  // Epic Boons (3)
  { key: 'boon_of_erupting_spellpower', name: 'Boon of Erupting Spellpower', category: 'epic_boon',
    effect: '+1 Intelligence, Wisdom, or Charisma (max 30). Spell Overload: with a damaging spell cast with a slot, any 1 or 2 on its damage dice counts as a 3 and every creature it hurts falls Prone; once until they roll Initiative or finish a short or long rest; they say it with the damage',
    magic: { uses: 1 } },
  { key: 'boon_of_magic_school_mastery', name: 'Boon of Magic School Mastery', category: 'epic_boon',
    effect: '+1 Intelligence, Wisdom, or Charisma (max 30). One school of magic. Rote Casting: one level 1 spell of it is always prepared and cast at will without a slot or components. Signature Arcanum: one spell of it of level 7 or lower is always prepared and cast once per long rest without a slot (Free="true")',
    magic: { choices: [{ id: 'school', from: ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'] },
      { id: 'level1_spell', spell: { level: 1, school: 'chosen', lists: 'class' } }, { id: 'signature_spell', spell: { min: 1, max: 7, school: 'chosen', lists: null } }] } },
  { key: 'boon_of_the_iron_mind', name: 'Boon of the Iron Mind', category: 'epic_boon',
    effect: '+1 to one ability (max 30). Unshakable Focus: their Concentration ends only when they start another effect that needs it, are Petrified or Unconscious, or die; damage never breaks it and no save is asked',
    magic: {} },
].map((f) => ({ ...f, rulesetId: 'arcana_unleashed_2026', rulesetName: ARCANA_SOURCE, engine: 'magic_feat' }));

export const FAMILIAR_FEATS = ['elemental_familiar', 'otherworldly_familiar', 'soothing_familiar', 'warlike_familiar'];

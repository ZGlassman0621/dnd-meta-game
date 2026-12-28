/**
 * The eight subclasses of Arcana Unleashed (2026), arcana-subclasses, 2026-12-27.
 *
 * One entry each; the class files place them in their lists. Numbers are the printed
 * ones, from docs/pm/arcana-subclasses/. What the engine does with each feature is
 * arcanaSubclassService.js (and vestigeService.js for the Vestige); each feature's
 * `engine` says which part of it the engine runs: 'engine' (all of it), 'part' (the
 * rest is the DM's, named in `gap`), or 'dm'.
 *
 * Choices here carry more than the older entries do:
 *   countAt    { level: how many are known from then on }
 *   swap       true: one may be exchanged on every level of the class
 *              'new': one may be exchanged when a new one is learned
 *   grants     'skill' (a proficiency) or 'cantrip'
 *   first      these are taken before any other option, unless already held
 *   fixed      chosen once, for good
 *   required   the level is not finished without it
 */
import { CLASS_CHASSIS } from '../classChassis.js';
import { SPELL_DATA_ENTRIES } from '../spellCatalogData.js';

export const ARCANA_UNLEASHED = 'Arcana Unleashed (2026)';
const BOOK = { source: ARCANA_UNLEASHED, sourceTier: 'core', origin_setting: 'Forgotten Realms', origin_region: 'Forgotten Realms', gateCheckRequired: false };

const title = (key) => SPELL_DATA_ENTRIES[key].name || key.replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Of|The|And|To|From|Or|With|In|Into|Without)\b/g, (w) => w.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
/** Every spell of one class and level, by its catalog. */
const spellsOf = (cls, level) => Object.keys(SPELL_DATA_ENTRIES).filter((k) => SPELL_DATA_ENTRIES[k].level === level && SPELL_DATA_ENTRIES[k].classes?.includes(cls)).map(title).sort();
const skillsOf = (cls) => CLASS_CHASSIS[cls].skillOptions;

const feature = (key, name, level, kind, engine, mechanics, text, gap = null) => ({ key, name, level, kind, engine, ...(gap ? { gap } : {}), mechanics, prompt: `${name}: ${text}` });

const savant = (school) => feature(`${school.toLowerCase()}_savant`, `${school} Savant`, 3, 'D', 'engine',
  { school, freeAt3: 2, freeMaxLevelAt3: 2, freePerNewSlotLevel: 1 },
  `choose two Wizard spells of the ${school} school, of level 2 or lower, and add them to your spellbook for free. Whenever you gain access to a new level of spell slots in this class, add one Wizard ${school} spell of a level you have slots for, for free.`);

export const ARCANA_DOMAIN = {
  key: 'arcana_domain',
  name: 'Arcana Domain',
  description: 'A priest of magic itself, as much scholar as cleric. You bend spells while you cast them, borrow a wizard\'s cantrips, unravel hostile magic in the same breath as a healing prayer, and in the end learn the greatest spells wizards know.',
  class: 'cleric', ...BOOK,
  features: [
    feature('arcana_domain_spells', 'Arcana Domain Spells', 3, 'D', 'engine', {
      access: 'always prepared',
      alwaysPreparedByLevel: {
        3: ['Detect Magic', 'Magic Missile', 'Magic Weapon', "Nystul's Magic Aura"],
        5: ['Counterspell', 'Dispel Magic'],
        7: ['Arcane Eye', "Leomund's Secret Chest"],
        9: ["Bigby's Hand", 'Teleportation Circle'],
      },
    }, 'you always have certain spells prepared. Cleric 3: Detect Magic, Magic Missile, Magic Weapon, Nystul\'s Magic Aura; 5: Counterspell, Dispel Magic; 7: Arcane Eye, Leomund\'s Secret Chest; 9: Bigby\'s Hand, Teleportation Circle.'),
    feature('modify_magic', 'Modify Magic', 3, 'B', 'engine', { pool: 'channelDivinity', fortifying: '2d8 + cleric level temporary hit points', tenacious: '1d6 off a made save' },
      'when you cast a spell, you can spend one use of Channel Divinity, for no action, on one of these. Fortifying Spell: one target of the spell gains temporary hit points equal to 2d8 + your Cleric level. Tenacious Spell: when a creature you can see succeeds on its save against the spell, you roll 1d6 and take it off that first save.'),
    feature('student_of_arcana', 'Student of Arcana', 3, 'G', 'engine', { cantripAbility: 'wis' },
      'you gain proficiency in Arcana, or in one skill of the Cleric list instead, and learn two Wizard cantrips of your choice, which you cast with Wisdom. Whenever you gain a Cleric level you can replace one of them.'),
    feature('dispelling_recovery', 'Dispelling Recovery', 6, 'C', 'engine', { uses: 1, rest: 'short or long', refresh: 'one use of Channel Divinity' },
      'right after you cast a spell with a spell slot that restores hit points to a creature or ends a condition on it, you can cast Dispel Magic as part of the same action, Bonus Action or Reaction, without a spell slot. Once used, it returns after a Short or Long Rest, or when you spend one use of Channel Divinity for it.'),
    feature('magical_mastery', 'Magical Mastery', 17, 'G', 'engine', { access: 'always prepared' },
      'you learn four Wizard spells, one each of levels 6, 7, 8 and 9, and always have them prepared. Whenever you gain a Cleric level you can replace one of them with another Wizard spell of the same level.'),
  ],
  choices: [
    { key: 'student_of_arcana_skill', label: 'Student of Arcana: a skill', level: 3, options: ['Arcana', ...skillsOf('cleric')], grants: 'skill', required: true },
    { key: 'student_of_arcana_cantrips', label: 'Student of Arcana: two Wizard cantrips', level: 3, maxCount: 2, countAt: { 3: 2 }, swap: true, options: spellsOf('Wizard', 0), grants: 'cantrip', required: true },
    ...[6, 7, 8, 9].map((l) => ({ key: `magical_mastery_${l}`, label: `Magical Mastery: a Wizard spell of level ${l}`, level: 17, swap: true, options: spellsOf('Wizard', l), swapGroup: 'magical_mastery', required: true })),
  ],
};

export const ARCANE_SHOTS = ['Banishing Shot', 'Beguiling Shot', 'Bursting Shot', 'Enfeebling Shot', 'Grasping Shot', 'Piercing Shot', 'Seeking Shot', 'Shadow Shot'];

export const ARCANE_ARCHER = {
  key: 'arcane_archer',
  name: 'Arcane Archer',
  description: 'An archer who weaves spells into every volley. Your shots banish, bewitch, burst, bind or hunt a hidden foe around corners, your misses curve on toward somebody else, and a blow that misses you is answered with a shot of your own.',
  class: 'fighter', ...BOOK,
  features: [
    feature('arcane_archer_lore', 'Arcane Archer Lore', 3, 'G', 'engine', { cantripAbility: 'int' },
      'you know Druidcraft or Prestidigitation, with Intelligence as its ability, and you gain proficiency in Arcana and Nature. For each of the two you already had, you take another skill of the Fighter list instead.'),
    feature('arcane_shot', 'Arcane Shot', 3, 'B', 'part', { pool: 'arcaneShot', uses: 'Intelligence modifier, minimum 1', rest: 'short or long', die: { 3: 'd6', 10: 'd8', 15: 'd10', 18: 'd12' }, options: ARCANE_SHOTS },
      'once a turn, when you make a ranged attack with a weapon that uses ammunition, you can lay one shot you know on it, deciding when you hit and deal damage (Piercing and Seeking need no attack roll). You have uses equal to your Intelligence modifier (at least one), back after a Short or Long Rest. The Arcane Shot Die is a d6, a d8 at Fighter 10, a d10 at 15 and a d12 at 18; saves are against 8 + your Intelligence modifier + your Proficiency Bonus.',
      'Beguiling Shot charms the target to the archer only: choosing an ally as the charmer is not offered'),
    feature('curving_shot', 'Curving Shot', 7, 'C', 'engine', { action: 'bonus action', feet: 60 },
      'when a ranged attack roll of yours misses, you can take a Bonus Action at once to curve the shot at another creature you can see, within the weapon\'s range and 60 feet of the first target, and make a new attack roll against it.'),
    feature('magical_ammunition', 'Magical Ammunition', 7, 'C', 'part', { action: 'Magic action', uses: 1, rest: 'short or long', refresh: 'one use of Second Wind', options: ['Darkening', 'Unlocking', 'Vine'] },
      'as a Magic action you put one property into a nonmagical piece of ammunition and fire it at a solid surface within range. Darkening: shadows fill a 15-foot Emanation for 1 minute, put out nonmagical flames there, and give creatures inside -5 to Wisdom (Perception) checks and Passive Perception. Unlocking: a burst heard 300 feet away opens what a nonmagical lock, a bar or a jam holds shut within 15 feet (one lock only on each thing). Vine: a 120-foot vine grows from it, that anybody can climb, and withers after 10 minutes. Once used, it returns after a Short or Long Rest, or when you spend a use of Second Wind for it.',
      'the -5 to Perception inside the shadows is told to the DM and not put on the roll: no spot in a place carries a modifier'),
    feature('ever_ready_shot', 'Ever-Ready Shot', 10, 'B', 'engine', { trigger: 'initiative', regain: 1 },
      'when you roll Initiative, you regain one spent use of Arcane Shot.'),
    feature('indomitable_teleport', 'Indomitable Teleport', 15, 'C', 'part', { feet: 60 },
      'when you use Indomitable and the save succeeds, you can teleport up to 60 feet to an empty space you can see.',
      'offered when an Indomitable save comes off; where they land is the DM\'s to place'),
    feature('masterful_shots', 'Masterful Shots', 18, 'C', 'engine', { action: 'reaction', trigger: 'an attack roll misses you' },
      'when a creature you can see misses you with an attack roll, you can take a Reaction to move up to half your Speed without drawing Opportunity Attacks and then make a ranged attack against it, if it is within your weapon\'s range.'),
  ],
  choices: [
    { key: 'arcane_archer_lore_cantrip', label: 'Arcane Archer Lore: a cantrip', level: 3, options: ['Druidcraft', 'Prestidigitation'], grants: 'cantrip', required: true },
    { key: 'arcane_archer_lore_skills', label: 'Arcane Archer Lore: Arcana and Nature', level: 3, maxCount: 2, countAt: { 3: 2 }, first: ['Arcana', 'Nature'], options: ['Arcana', 'Nature', ...skillsOf('fighter')], grants: 'skill', required: true },
    { key: 'arcane_shot_options', label: 'Arcane Shots', level: 3, maxCount: 6, countAt: { 3: 2, 7: 3, 10: 4, 15: 5, 18: 6 }, swap: 'new', options: ARCANE_SHOTS, required: true,
      notes: {
        'Banishing Shot': 'One more Arcane Shot Die of Psychic damage, and a Charisma save or the target is gone to a harmless demiplane until the end of its next turn.',
        'Beguiling Shot': 'Two more dice of Psychic damage, and a Wisdom save or the target is Charmed by you or an ally within 30 feet of it until the start of your next turn.',
        'Bursting Shot': 'The target and every creature within 10 feet of it take two dice of Force damage.',
        'Enfeebling Shot': 'Two more dice of Necrotic damage, and a Constitution save or the target is Poisoned until the end of your next turn, its hits one die weaker.',
        'Grasping Shot': 'One more die of Slashing damage, and a Strength save or vines Restrain the target for up to a minute.',
        'Piercing Shot': 'No attack roll: a 30-foot line through cover and walls. Everybody in it makes a Dexterity save or is hit, with two more dice of Piercing damage; half on a success.',
        'Seeking Shot': 'No attack roll: it hunts a creature you have seen in the last minute, around corners. A Dexterity save or it is hit, with two more dice of Force damage, and you learn where it is; half on a success.',
        'Shadow Shot': 'One more die of Psychic damage, and a Wisdom save or the target is Blinded until the end of your next turn.',
      } },
  ],
};

export const WARRIOR_OF_THE_MYSTIC_ARTS = {
  key: 'warrior_of_the_mystic_arts',
  name: 'Warrior of the Mystic Arts',
  description: 'A monk who found that the breath behind a strike and the breath behind a spell are the same. You cast a sorcerer\'s spells through your discipline, slip a cantrip between two blows, and trade focus for magic and magic for focus.',
  class: 'monk', ...BOOK,
  features: [
    feature('mystic_arts_spellcasting', 'Spellcasting', 3, 'D', 'engine', { list: 'Sorcerer', ability: 'wis', focus: 'Arcane Focus', cantripsAt: { 3: 2, 10: 3 } },
      'you cast Sorcerer spells with Wisdom, and an Arcane Focus serves you. You know two Sorcerer cantrips, a third at Monk 10, and prepare Sorcerer spells of the levels you have slots for (three at Monk 3). Whenever you gain a Monk level you can replace one cantrip and one prepared spell. Slots come back on a Long Rest.'),
    feature('mystic_fighting_style', 'Mystic Fighting Style', 6, 'C', 'engine', { trigger: 'Attack action' },
      'when you take the Attack action, you can replace one Unarmed Strike with a Sorcerer cantrip that has a casting time of an action.'),
    feature('mystic_focus', 'Mystic Focus', 6, 'B', 'part', { recover: { 1: { focus: 2, monk: 6 }, 2: { focus: 3, monk: 7 }, 3: { focus: 5, monk: 13 }, 4: { focus: 6, monk: 19 } } },
      'for no action, you can spend a spell slot to regain Focus Points equal to its level. When you finish a Short Rest or use Uncanny Metabolism, you can turn unspent Focus Points into one spent slot: 2 for a level 1 slot, 3 for level 2 (Monk 7), 5 for level 3 (Monk 13), 6 for level 4 (Monk 19).',
      'Uncanny Metabolism is not run by the engine, so only a Short Rest opens the trade from Focus Points to a slot'),
    feature('focused_strike', 'Focused Strike', 11, 'E', 'part', { trigger: 'Stunning Strike' },
      'when you use Stunning Strike, whether the save succeeds or not, the target has Disadvantage on saves against your spells until the start of your next turn.',
      'Stunning Strike itself is not run by the engine: the DM names its target, and the engine holds the Disadvantage'),
    feature('improved_mystic_fighting_style', 'Improved Mystic Fighting Style', 17, 'C', 'part', { trigger: 'Flurry of Blows' },
      'when you use Flurry of Blows, you can replace two of its Unarmed Strikes with a Sorcerer spell of level 1 or 2 that has a casting time of an action, cast as part of the same Bonus Action.',
      'Flurry of Blows itself is not run by the engine: the spell, its slot, the Focus Point and the Bonus Action are; the strikes that remain are ordinary Unarmed Strikes'),
  ],
  choices: [],
};

export const VESTIGE_PATRON = {
  key: 'vestige_patron',
  name: 'Vestige Patron',
  description: 'Your patron is a god that is dying, forgotten by nearly everybody but you. It travels at your side in a small body of its own, with its own mind and its own reasons, and every level you gain gives a little of its divinity back.',
  class: 'warlock', ...BOOK,
  features: [
    feature('vestige_companion', 'Vestige Companion', 3, 'C', 'engine', { forms: ['Celestial', 'Fiend', 'Undead'] },
      'your vestige, a dying god, walks beside you as a Small Celestial, Fiend or Undead. It is Friendly to you and your allies, obeys you in a fight, and vanishes if you die. It acts during your turn: it moves and reacts on its own, but only Dodges unless you take a Bonus Action to command it, or give up one attack of your Attack action for its Vestige\'s Strike. If you are Incapacitated it acts for itself. At 0 hit points it disappears; a 1-minute ceremony brings it back whole. As a Magic action you can send it to a pocket dimension, or call it back within 30 feet. When you finish a Long Rest you can give it a new form.'),
    feature('vestige_spells', 'Vestige Spells', 3, 'D', 'engine', { choiceKey: 'vestige_domain', domains: ['Life', 'Light', 'Trickery', 'War'] },
      'you chose one Cleric domain. Its Domain Spells are Warlock spells for you, and you always have them prepared from the Warlock level that matches the Cleric level in its table.'),
    feature('vestige_power', 'Vestige Power', 6, 'E', 'part', { feet: 30 },
      'your vestige regains Divine Power when you finish a Short or Long Rest or use Magical Cunning. While you are within 30 feet of it, you have Resistance to its damage type: Fire (Fiend), Necrotic (Undead) or Radiant (Celestial).',
      'Magical Cunning is not run by the engine, so it does not bring Divine Power back'),
    feature('vestige_recovery', 'Vestige Recovery', 10, 'C', 'engine', { action: 'reaction', uses: 1, rest: 'long' },
      'when your vestige would drop to 0 hit points, you can take a Reaction and spend a Pact Magic slot to set it to its hit point maximum instead; it then teleports to an empty space you can see within 30 feet of it. Once a Long Rest.'),
    feature('semblance_of_life', 'Semblance of Life', 14, 'C', 'part', { action: 'Magic action', feet: 90, uses: 1, rest: 'long', spells: { Celestial: 'Summon Celestial', Fiend: 'Summon Fiend', Undead: 'Summon Undead' } },
      'as a Magic action while your vestige is within 90 feet, you can turn it for 1 hour into the Celestial, Fiendish or Undead Spirit of its type, at a spell level of half your Warlock level. It keeps its personality, Divine Power, hit points and Hit Point Dice, and has the spirit\'s hit points as temporary ones; when those are gone it is itself again. Once a Long Rest.',
      'only the Undead form can change: Summon Celestial and Summon Fiend, whose spirits the other two forms take, are not in the game, and the engine says so instead of guessing their numbers'),
  ],
  choices: [
    { key: 'vestige_form', label: 'What your vestige is', level: 3, options: ['Celestial', 'Fiend', 'Undead'], required: true, notes: { Celestial: 'Radiant strikes, and a healing touch.', Fiend: 'Fire, and the trick of trading places with you.', Undead: 'Necrotic strikes, and a curse that spoils a foe\'s aim.' } },
    { key: 'vestige_domain', label: 'What it was the god of', level: 3, options: ['Life', 'Light', 'Trickery', 'War'], fixed: true, required: true, notes: { Life: 'Healing and protection.', Light: 'Fire, dawn and revelation.', Trickery: 'Disguise, deceit and doors left open.', War: 'Blessed weapons and battle prayers.' } },
  ],
};

export const CONJURER = {
  key: 'conjurer',
  name: 'Conjurer',
  description: 'A wizard to whom distance and absence are small matters. You step across a room in a blink or trade places with a friend, and what you summon arrives tougher, holds longer, and in the end comes in pairs.',
  class: 'wizard', ...BOOK,
  features: [
    feature('benign_transposition', 'Benign Transposition', 3, 'B', 'engine', { action: 'bonus action', feet: 30, pool: 'benignTransposition', uses: 'Intelligence modifier, minimum 1', rest: 'long' },
      'as a Bonus Action you teleport up to 30 feet to an empty space you can see, or swap places with a willing creature of Medium size or smaller in that range. You have uses equal to your Intelligence modifier (at least one), back on a Long Rest.'),
    savant('Conjuration'),
    feature('distant_transposition', 'Distant Transposition', 6, 'E', 'engine', { feet: 60, refresh: 'a spell slot of level 3 or higher' },
      'Benign Transposition reaches 60 feet, and you can spend a spell slot of level 3 or higher, for no action, to regain one use.'),
    feature('durable_summons', 'Durable Summons', 6, 'E', 'engine', { resistsAllBut: ['force', 'necrotic', 'psychic', 'radiant'] },
      'a creature you summon or create with a Conjuration spell cast with a slot arrives with temporary hit points equal to twice your Wizard level, and while it has them it resists every damage type except Force, Necrotic, Psychic and Radiant.'),
    feature('focused_conjuration', 'Focused Conjuration', 10, 'E', 'engine', {},
      'taking damage cannot break your Concentration on a Conjuration spell.'),
    feature('splintered_summons', 'Splintered Summons', 14, 'C', 'engine', { uses: 1, rest: 'long', refresh: 'a spell slot of level 5 or higher' },
      'when you cast with a slot a Conjuration spell that summons a spirit, you can call two of the same kind instead of one, each with half the hit points; losing Concentration dismisses both. Once a Long Rest, or again when you spend a spell slot of level 5 or higher, for no action.'),
  ],
  choices: [],
};

export const ENCHANTER = {
  key: 'enchanter',
  name: 'Enchanter',
  description: 'A wizard whose finest magic is attention. You hold somebody still with a look, stretch a charm over one more mind, turn a killing blow aside onto its owner\'s friends, and leave people with no memory of the hour you borrowed.',
  class: 'wizard', ...BOOK,
  features: [
    feature('enchanting_conversationalist', 'Enchanting Conversationalist', 3, 'G', 'engine', { choiceKey: 'enchanting_conversationalist_skill', bonus: 'Intelligence modifier, minimum 1' },
      'you are proficient in Deception, Intimidation or Persuasion (your choice), and add your Intelligence modifier (at least +1) to checks with it.'),
    savant('Enchantment'),
    feature('hypnotic_presence', 'Hypnotic Presence', 3, 'B', 'engine', { action: 'Magic action', feet: 10, pool: 'hypnoticPresence', uses: 'Intelligence modifier, minimum 1', rest: 'long' },
      'as a Magic action you fix on a creature you can see within 10 feet that can see or hear you. It makes a Wisdom save against your spell save DC or is Charmed for 1 minute, and while Charmed so it is Incapacitated with Speed 0. It ends early if it is moved more than 10 feet from you, can neither see nor hear you, or takes damage. You have uses equal to your Intelligence modifier (at least one), back on a Long Rest.'),
    feature('split_enchantment', 'Split Enchantment', 6, 'B', 'engine', { pool: 'splitEnchantment', uses: 'Intelligence modifier', rest: 'long' },
      'when you cast with a slot an Enchantment spell that a higher slot would let reach one more creature, such as Charm Person, you can raise its effective level by 1. You have uses equal to your Intelligence modifier, back on a Long Rest.'),
    feature('instinctive_charm', 'Instinctive Charm', 10, 'C', 'engine', { action: 'reaction', feet: 30, uses: 1, rest: 'long', refresh: 'casting an Enchantment spell with a slot' },
      'when a creature you can see within 30 feet hits you with an attack roll, you can take a Reaction to make it save with Wisdom against your spell save DC. On a failure the attack misses you, and if another creature is in the attack\'s range, the same roll is turned on that one (you choose which). Once a Long Rest, or again when you cast an Enchantment spell with a slot.'),
    feature('alter_memories', 'Alter Memories', 14, 'C', 'engine', { action: 'Magic action', hours: '1 + Intelligence modifier, minimum 1' },
      'when you Charm creatures with an Enchantment spell cast with a slot, one of them never knows it was you. Once before the spell ends, you can take a Magic action to make it save with Intelligence against your spell save DC, or lose up to 1 + your Intelligence modifier hours of memory (at least one), and never more than the spell\'s duration.'),
  ],
  choices: [
    { key: 'enchanting_conversationalist_skill', label: 'Enchanting Conversationalist: a skill', level: 3, options: ['Deception', 'Intimidation', 'Persuasion'], grants: 'skill', heldIsFine: true, required: true },
  ],
};

export const NECROMANCER = {
  key: 'necromancer',
  name: 'Necromancer',
  description: 'A wizard who reads death the way others read weather. Your spellbook itself holds the art: with it in hand the dead you raise stand longer and strike harder, their ruin mends you, and at the last one word turns a corpse into a storm of cold fire.',
  class: 'wizard', ...BOOK,
  features: [
    savant('Necromancy'),
    feature('necromancy_spellbook', 'Necromancy Spellbook', 3, 'E', 'engine', { resists: 'necrotic', familiarForms: ['Skeleton', 'Zombie'] },
      'you have Resistance to Necrotic damage. Undead Familiar: Find Familiar is in your spellbook, and the familiar can be a Skeleton or a Zombie, or a usual form that is Undead; when you take the Attack action you can give up one attack to let it make one attack with its Reaction. Undead Vitality: when you cast a Necromancy spell with a slot, one Undead you can see within 60 feet regains hit points equal to the slot\'s level + your Wizard level.'),
    feature('grave_power', 'Grave Power', 6, 'E', 'engine', { holding: 'spellbook' },
      'while you hold your spellbook. Grave Resilience: using Arcane Recovery takes one level of Exhaustion off you. Overwhelming Necrosis: damage from your Wizard spells and features ignores Resistance to Necrotic.'),
    feature('undead_thralls', 'Undead Thralls', 6, 'E', 'engine', { alwaysPrepared: ['Animate Dead'], freeCast: 'Animate Dead', holding: 'spellbook' },
      'Animate Dead is always prepared, you can cast it once a Long Rest without a slot, and you can raise its effective level by 1 whenever you cast it. While you hold your spellbook: Undead you create or summon with a Necromancy spell have more hit points, by your Intelligence modifier + half your Wizard level, and an Undead of yours within 60 feet deals extra Necrotic damage equal to your Intelligence modifier (at least 1) when it hits.'),
    feature('harvest_undead', 'Harvest Undead', 10, 'C', 'engine', { action: 'reaction', trigger: 'becoming Bloodied' },
      'right after damage leaves you Bloodied but still standing, you can take a Reaction to drop an Undead you control and can see to 0 hit points, and regain hit points equal to your Wizard level.'),
    feature('deaths_master', "Death's Master", 14, 'C', 'engine', { holding: 'spellbook' },
      'while you hold your spellbook. Bolster Undead: as a Bonus Action, any Undead you made or summoned with a Necromancy spell within 60 feet gain temporary hit points equal to your Wizard level, once a Long Rest. Extinguish Undead: when an Undead you can see drops to 0 hit points you can make it burst: d6s equal to half its unspent Hit Dice (rounded up, at least one), Necrotic, to each creature within 10 feet, with a Dexterity save for half; those who fail take no Reactions until the start of their next turn. For an Undead you do not control it costs your Reaction and a spell slot of level 5 or higher.'),
  ],
  choices: [],
};

export const STONE_RESISTS = ['Acid', 'Cold', 'Fire', 'Lightning', 'Poison', 'Thunder'];

export const TRANSMUTER = {
  key: 'transmuter',
  name: 'Transmuter',
  description: 'A wizard for whom nothing has to stay what it is, yourself least of all. You carry your art in a stone that sharpens senses, hardens skin or quickens feet, wear other shapes easily, and can one day spend the stone to undo a death.',
  class: 'wizard', ...BOOK,
  features: [
    savant('Transmutation'),
    feature('transmuters_stone', "Transmuter's Stone", 3, 'G', 'engine', { benefits: ['Darkvision', 'Resistance', 'Speed'], resists: STONE_RESISTS },
      'when you finish a Long Rest you can make a magic stone, which lasts until you make another and can serve as your Spellcasting Focus. Whoever has it is proficient in Constitution saves and has one benefit you choose: Darkvision 60 feet (or 60 more), Resistance to Acid, Cold, Fire, Lightning, Poison or Thunder, or 10 feet more Speed. You can change the benefit whenever you cast a Transmutation spell with a slot.'),
    feature('wondrous_alteration', 'Wondrous Alteration', 3, 'E', 'part', { alwaysPrepared: ['Alter Self'], freeCast: 'Alter Self' },
      'Alter Self is always prepared, and you can cast it once a Long Rest without a slot. While you are under it: with Aquatic Adaptation you can Dash as a Bonus Action underwater; with Change Appearance you have Advantage on Deception checks; with Natural Weapons the growth deals 2d6 of its type, and you have Advantage on Constitution saves to keep Concentration.',
      'the Bonus Action Dash underwater is the DM\'s to allow: the engine does not know when somebody is in water'),
    feature('empowered_transmutation', 'Empowered Transmutation', 6, 'B', 'engine', { pool: 'empoweredTransmutation', uses: 'Intelligence modifier, minimum 1', rest: 'long' },
      'when you cast with a slot a Transmutation spell that makes no attack roll and forces no save, such as Fly or Magic Weapon, you can raise its effective level by 1. You have uses equal to your Intelligence modifier (at least one), back on a Long Rest.'),
    feature('potent_stone', 'Potent Stone', 10, 'E', 'part', { benefits: ['Mighty Build', 'Tremorsense'], count: 2 },
      'your stone holds up to two benefits (Resistance may be taken twice, for two damage types), and can also give Mighty Build (Advantage on Strength saves, and you carry as if one size larger) or Tremorsense 30 feet. You can change either or both when you cast a Transmutation spell with a slot.',
      'Tremorsense and the larger carrying capacity are told to the DM: the engine keeps no carrying limit and no tremorsense'),
    feature('shape_shifter', 'Shape-Shifter', 10, 'E', 'part', { alwaysPrepared: ['Polymorph'], freeCast: 'Polymorph' },
      'Polymorph is always prepared, and you can cast it once a Long Rest without a slot. Once a Long Rest, when you cast it on yourself, you can keep your memories, speech, Intelligence, Wisdom, Charisma, proficiencies, class features and feats, and cast Transmutation spells in that shape if they have no costly or consumed material.',
      'Polymorph itself has no stat-block swap in the engine: the DM plays the shape, and is told what the caster keeps'),
    feature('master_transmuter', 'Master Transmuter', 14, 'C', 'part', { action: 'Magic action', keepWith: 'a spell slot of level 7 or higher', options: ['Major Transformation', 'Panacea', 'Restore Life', 'Restore Youth'] },
      'while you carry the stone, you can take a Magic action to spend its magic on one of these, and it crumbles unless you also spend a spell slot of level 7 or higher. Major Transformation: in 10 minutes of handling, one nonmagical object up to a 10-foot cube becomes another of similar size and mass and of equal or lesser value. Panacea: a creature you touch regains half its hit point maximum, magical contagions and curses leave it (a cursed item lets go), and it is no longer Poisoned or Petrified. Restore Life: you cast Raise Dead with no slot and no diamond. Restore Youth: a willing creature loses all Exhaustion and looks 3d10 years younger for good, though never younger than a young adult.',
      'size and mass in Major Transformation are the DM\'s to judge; magical contagions are not a record the engine keeps'),
  ],
  choices: [],
};

export const ARCANA_SUBCLASSES = [ARCANA_DOMAIN, ARCANE_ARCHER, WARRIOR_OF_THE_MYSTIC_ARTS, VESTIGE_PATRON, CONJURER, ENCHANTER, NECROMANCER, TRANSMUTER];
export default ARCANA_SUBCLASSES;

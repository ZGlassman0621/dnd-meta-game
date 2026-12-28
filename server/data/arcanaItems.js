/**
 * The magic items of Arcana Unleashed (2026), pp. 115 to 125 (arcana-items-creatures,
 * Zach 2026-12-27; extracts in docs/pm/arcana-items-creatures/). 47 items: 44 rows that
 * shops and treasure deal in, the Necklace of the Beastly Familiar in its five stones, and two
 * artifacts, which are in no table that anything is drawn from.
 *
 * A row: name, rarity, category and description are what merchantLootTables.js carries.
 *   attune   false, true, 'spellcaster', or the classes that may
 *   charges  { max, dawn: '1d6+1' } and `last`, what a 1 on the d20 does after the last charge
 *   plus/hit an arm's bonus and extra dice; `base` the plain thing it is
 *   powers   what it does when used, through [GEAR: Do="power" Use="..."]:
 *            use (its name), says, act (action | bonus | reaction | null: no action of its own),
 *            cost (charges), once (until the next dawn), cast + dc (dc null: the user's own)
 *   always   what it does by being worn or carried
 * Each power and each `always` says who runs it: `runs` is engine, part or dm, and `gap` says in
 * words what the engine does not do. arcanaItemService.js holds the engine side. Keep it true.
 */
export const ARCANA_SOURCE = 'Arcana Unleashed (2026)';
const E = 'engine'; const P = 'part'; const D = 'dm';

export const ARCANA_ITEMS = [
  // ── Common ───────────────────────────────────────────────────────────────
  { name: "Conjurer's Canopy", rarity: 'common', category: 'wondrous', attune: false,
    description: 'A walking stick. Magic action, a command word, and plunge it into the ground: it stands by itself and a transparent canopy of force fills a 20-foot Cube around it for 1 hour, or until you end it with a Magic action. Ordinary rain, snow and weather stay out and the air inside is dry and comfortable; creatures, objects and magical effects pass freely. Afterwards the stick cannot be used again for 1d12 hours',
    powers: [{ use: 'canopy', says: 'raise the canopy for an hour', act: 'action', runs: P, gap: 'the weather keeps no record of who is under it: say that rain and snow stay out' }] },
  { name: 'Dictation Quill', rarity: 'common', category: 'wondrous', attune: false,
    description: 'Magic action: set the quill beside Paper or Parchment and a bottle of Ink and say the command word. It writes down the words you speak or sign next, in the language you use, 25 words a minute, for 1 hour, until the supplies run out, or until you command it to stop (no action)',
    powers: [{ use: 'dictate', says: 'have it write what is said', act: 'action', runs: P, gap: 'the ink it uses is not counted and the page is not kept: what it says is yours to tell' }] },
  { name: "Elocutionist's Lexicon", rarity: 'common', category: 'wondrous', attune: false,
    description: 'A dictionary. While holding it you can take a Magic action to call a word to mind, and the book opens at the exact page for it',
    powers: [{ use: 'word', says: 'open it at one word', act: 'action', runs: D, gap: 'which word, and what the page says, is yours to tell' }] },
  { name: 'Ensorcelled Missive', rarity: 'common', category: 'wondrous', attune: false,
    description: 'A sheet of Parchment. Write on it, then take a Magic action to fold or roll and seal it while you say or sign a word or short phrase. Opened without the same word or phrase, the writing looks like an unknown and unintelligible script',
    powers: [{ use: 'seal', says: 'seal it with a word (Choice="the word")', act: 'action', runs: P, gap: 'the word is kept; what is written on it is yours to remember' }] },
  { name: 'Evergreen Fertilizer', rarity: 'common', category: 'wondrous', attune: false,
    description: 'Sprinkle this pungent powder on the soil around a nonmagical plant and the plant stays healthy for 365 days. It is used up',
    powers: [{ use: 'sprinkle', says: 'keep one plant healthy for a year', act: null, usesUp: true, runs: P, gap: 'the plant has no record of its own: it thrives for a year in what you tell' }] },
  { name: 'Homeward Compass', rarity: 'common', category: 'wondrous', attune: false,
    description: 'While holding it, take a Magic action to orient it to the place where you are. From then on the needle points there. It holds one place at a time, and another Magic action lets it go. With no place, or on a different plane of existence, the needle spins aimlessly',
    powers: [{ use: 'orient', says: 'fix it on this place', act: 'action', runs: E }, { use: 'forget', says: 'let the place go', act: 'action', runs: E }] },
  { name: 'Lucky Foot', rarity: 'common', category: 'wondrous', attune: false,
    description: 'The preserved foot of a rabbit. When you roll a saving throw or an ability check you can reroll it and must use the new roll. Then the foot falls to dust. (It does nothing for an attack roll.)',
    always: [{ says: 'the player says it with the die that failed: "4, lucky foot 15"', runs: E }] },
  { name: 'Spell Component Ring', rarity: 'common', category: 'ring', attune: false,
    description: 'A steel ring with a hidden chamber. Magic action: choose a spell you have prepared whose Material component has no cost and is not consumed, and store that component in the ring. While you wear it you can cast that spell without a free hand to handle the component. It serves one spell at a time',
    powers: [{ use: 'store', says: 'store one spell\'s component (Spell="...")', act: 'action', runs: E }] },
  { name: 'Sweeping Broom', rarity: 'common', category: 'wondrous', attune: false,
    description: 'Magic action: say the command word and point at a spot on the ground you can see within 60 feet. The broom sweeps dust and litter from a 20-foot square centered there until you take a Magic action to stop it',
    powers: [{ use: 'sweep', says: 'set it sweeping, or stop it', act: 'action', runs: D, gap: 'what it uncovers or clears away is yours to tell' }] },

  // ── Uncommon ─────────────────────────────────────────────────────────────
  { name: "Boon Companions' Bands", rarity: 'uncommon', category: 'ring', attune: false,
    description: 'Two rings with matching engravings. When you wear one and cast a spell or use a feature that forces creatures in an area to make a saving throw, you can protect a creature in the area who wears the other: it succeeds on the save automatically, and takes no damage if a success would mean half. Neither band can do this again until the next dawn. If one is destroyed the other crumbles to dust',
    powers: [{ use: 'share', says: 'give the other band to somebody (Target="...")', act: null, runs: E }],
    always: [{ says: 'the wearer of the other band is spared by the first area spell of the day that would catch them', runs: P, gap: 'the engine spares them from a spell; for a breath weapon or another feature, say that they are unharmed and write [GEAR: Do="power" Item="Boon Companions\' Bands" Use="spare"]' }],
    more: [{ use: 'spare', says: 'mark the bands as used today', act: null, once: true, runs: E }] },
  { name: 'Dispelling Ammunition', rarity: 'uncommon', category: 'weapon', attune: false, ammo: true,
    description: 'One piece of magic ammunition, of any kind. When it deals damage to a target, one ongoing spell of level 3 or lower on that target ends. After dealing damage it is no longer magical',
    powers: [{ use: 'strike', says: 'right after the shot has hit and hurt somebody', act: null, onHit: 'ranged', usesUp: true, runs: P, gap: 'the engine ends a spell it keeps on record for the target; a spell only you have told of ends in what you tell' }] },
  { name: 'Goading Ammunition', rarity: 'uncommon', category: 'weapon', attune: false, ammo: true,
    description: 'One piece of magic ammunition, of any kind. A creature hit and damaged by it makes a DC 13 Charisma save or cannot take Reactions until the start of its next turn, sputtering with rage. After hitting it is no longer magical',
    powers: [{ use: 'strike', says: 'right after the shot has hit and hurt somebody', act: null, onHit: 'ranged', usesUp: true, runs: E }] },
  { name: "Magewright's Gloves", rarity: 'uncommon', category: 'wondrous', attune: true,
    description: "While you wear these gloves you count as two characters toward the crafting time of a nonmagical item made with Alchemist's Supplies, Brewer's Supplies, Calligrapher's Supplies, Cartographer's Tools, Glassblower's Tools or Jeweler's Tools",
    always: [{ says: 'the work goes twice as fast', runs: D, gap: 'the engine does not halve the days of a work in hand: count half as long' }] },
  { name: "Martialist's Quarterstaff", rarity: 'uncommon', category: 'weapon', attune: true, base: 'Quarterstaff', charges: { max: 4, dawn: '1d4' },
    description: 'A magic Quarterstaff with 4 charges. Searing Smite: expend 2 charges to cast it, save DC 13. Throw: when you take the Attack action, expend 1 charge; until the end of your next turn it has the Thrown property (normal range 20 feet, long 60) and flies back to your hand after each ranged attack. Trip: when you make a melee attack with it, expend 1 charge for Advantage on the attack roll, and on a hit the target makes a DC 13 Strength save or falls Prone. It regains 1d4 charges at dawn',
    powers: [{ use: 'searing smite', says: 'after a hit', cast: 'Searing Smite', cost: 2, dc: 13, runs: E },
      { use: 'throw', says: 'before the attack', cost: 1, act: null, runs: P, gap: 'the range of 20 and 60 feet is yours to hold to: write the ATTACK and say it was thrown' },
      { use: 'trip', says: 'before the attack it belongs to', cost: 1, act: null, runs: E }] },
  { name: 'Orb of Divination Detection', rarity: 'uncommon', category: 'wondrous', attune: true, focus: 'Arcane Focus',
    description: 'While you are the target of a Divination spell the orb glows bright green for as long as the spell lasts. It is an Arcane Focus',
    always: [{ says: 'glows green when a Divination spell is on its holder', runs: D, gap: 'the engine does not see a spell cast on them from far away: when you have somebody scry on them or read their thoughts, the orb glows, and say so' }] },
  { name: 'Orb of Sorcery', rarity: 'uncommon', category: 'wondrous', attune: ['Sorcerer'], focus: 'Sorcerer',
    description: 'Ribbons of colored light turn inside it. Sorcerous Reservoir: while holding it you can take a Magic action to regain up to 2 expended Sorcery Points, once until the next dawn. It is a Spellcasting Focus for your Sorcerer spells',
    powers: [{ use: 'reservoir', says: 'regain up to 2 Sorcery Points', act: 'action', once: true, runs: E }] },
  { name: "Potion of Dragon's Breath", rarity: 'uncommon', category: 'potion', attune: false,
    description: "For 1 minute after drinking it you have the effect of the Dragon's Breath spell (save DC 13), without Concentration. The glittering liquid holds the powdered scale of a chromatic dragon and its color tells the damage: black Acid, blue Lightning, green Poison, red Fire, white Cold",
    powers: [{ use: 'drink', says: 'drink it', act: 'bonus', usesUp: true, runs: E }, { use: 'breathe', says: 'the breath, a 15-foot cone (Targets="..."): 3d6, Dexterity save DC 13 for half', act: 'action', after: 'drink', runs: E }] },
  { name: 'Potion of Tirelessness', rarity: 'uncommon', category: 'potion', attune: false,
    description: 'A pale red liquid, thick as molasses, that slides like oil. For 24 hours after drinking it you do not need to sleep and magic cannot put you to sleep, and you can finish a Long Rest in 4 hours of quiet focus while conscious',
    powers: [{ use: 'drink', says: 'drink it', act: 'bonus', usesUp: true, runs: P, gap: 'the clock still counts eight hours for a long rest: tell it as four quiet hours awake and the rest at leisure. That magic cannot put them to sleep is yours to hold to' }] },
  { name: 'Ring of Dedicated Focus', rarity: 'uncommon', category: 'ring', attune: true,
    description: 'A spike inside the ring sharpens the mind. When you fail a Constitution save to keep Concentration you can roll up to two of your unexpended Hit Point Dice and add the total to the save, and perhaps succeed. The dice are expended',
    always: [{ says: 'the player says it with the die that failed: "6, focus 5 and 3"', runs: E }] },
  { name: "Spell-Slinger's Puppet", rarity: 'uncommon', category: 'wondrous', attune: true,
    description: "A ventriloquist's doll. While holding it, take a Bonus Action to pull its cord: it floats to an unoccupied space you can see within 30 feet of you and hovers for 1 minute, or until you end it with a Bonus Action. A Bonus Action moves it up to 30 feet to another such space. While you are within 30 feet of it you can speak from its mouth in place of your own, and cast spells with a Verbal component even when you cannot speak",
    powers: [{ use: 'hover', says: 'send it out for a minute, or move it', act: 'bonus', runs: E }, { use: 'recall', says: 'call it back', act: 'bonus', runs: E }],
    always: [{ says: 'while it hovers near, its holder can cast without a voice', runs: P, gap: 'the voice is waived for a minute; whether they are within 30 feet of it is yours to judge' }] },
  { name: "Thespian's Playbill", rarity: 'uncommon', category: 'wondrous', attune: true,
    description: 'A theater program. While holding it, when you take the Study action to make an Intelligence check, you gain a bonus to the check equal to your Charisma modifier (minimum of +1)',
    always: [{ says: 'adds the Charisma modifier to an Intelligence check made to study something', runs: E }] },
  { name: "Thief's Thimble", rarity: 'uncommon', category: 'wondrous', attune: true, hp: 30,
    description: 'While you wear this thimble, when you trigger a trap and would take damage from it the thimble takes the damage instead. It has 30 Hit Points; at 0 it breaks, and you take whatever is left over',
    always: [{ says: 'takes the harm of a trap in place of its wearer', runs: P, gap: 'for a trap the engine springs; for one you tell of, write [GEAR: Do="power" Item="Thief\'s Thimble" Use="trap" Charges="the damage"] in place of HP_CHANGE' }],
    more: [{ use: 'trap', says: 'the damage of a trap you told of', act: null, runs: E }] },
  { name: 'Wand of Freshness', rarity: 'uncommon', category: 'wand', attune: false, charges: { max: 4, dawn: '1d4+1' },
    description: 'A wand with 4 charges. While holding it you can expend 1 charge to cast Purify Food and Drink. It regains 1d4 + 1 charges at dawn',
    powers: [{ use: 'purify', cast: 'Purify Food and Drink', cost: 1, dc: null, runs: E }] },
  { name: 'Necklace of the Beastly Familiar (Azurite)', stone: 'azurite', beast: 'Giant Octopus', rarity: 'uncommon', category: 'wondrous' },

  // ── Rare ─────────────────────────────────────────────────────────────────
  { name: 'Arcane Chatelaine', rarity: 'rare', category: 'wondrous', attune: false, charges: { max: 6, dawn: null, word: 'key' },
    description: 'An ornate clasp with six spectral keys. Magic action: touch a key to a closed door, window, gate, container or hatch to cast Arcane Lock on it. The key disappears. When all six are gone the chatelaine disappears',
    powers: [{ use: 'lock', cast: 'Arcane Lock', cost: 1, dc: null, runs: E }], endsEmpty: 'gone' },
  { name: "Arcanist's Bestiary", rarity: 'rare', category: 'wondrous', attune: true,
    description: "Hundreds of pages of monsters: drawings, tables, diagrams. Charm Monster: while holding it you can cast Charm Monster (save DC 15), once until the next dawn; the target has Disadvantage on the save if it isn't a Humanoid. Extensive Knowledge: while attuned you have proficiency in your choice of Arcana, History, Nature or Religion, which you can change after a Long Rest. Monster Primer: while carrying it, when you take the Study action and make an Intelligence (Arcana) check to recall something of an Aberration, Construct, Elemental, Fey or Monstrosity you can see, a success also tells you whether it has Immunities, Resistances or Vulnerabilities, and what they are",
    powers: [{ use: 'charm monster', cast: 'Charm Monster', cost: 0, once: true, dc: 15, runs: E }, { use: 'study', says: 'choose the skill (Choice="Arcana|History|Nature|Religion"), after a Long Rest', act: null, runs: E },
      { use: 'primer', says: 'after a Study that succeeded (Target="...")', act: null, runs: E }] },
  { name: 'Bellows of Strangulation', rarity: 'rare', category: 'wondrous', attune: false, charges: { max: 6, dawn: '1d6+1' }, last: { what: 'lost', says: 'it goes up in a harmless burst of wind and is lost forever' },
    description: 'A bellows with 6 charges. While holding it take a Magic action and say a command word. One charge: draw the breath out of one creature you can see within 60 feet, which makes a DC 15 Constitution save or is Incapacitated for 1 minute, saving again at the end of each of its turns. Three charges: the same for each creature in a 30-foot Cone. Five charges: cast Cloudkill (save DC 17). It regains 1d6 + 1 charges at dawn. If you expend the last charge, roll 1d20: on a 1 it is lost forever in a harmless burst of wind',
    powers: [{ use: 'first word', says: 'one creature', cost: 1, act: 'action', runs: E }, { use: 'second word', says: 'everybody in a 30-foot cone (Targets="...")', cost: 3, act: 'action', runs: E }, { use: 'cloudkill', cast: 'Cloudkill', cost: 5, dc: 17, runs: E }] },
  { name: 'Blood Amulet', rarity: 'rare', category: 'wondrous', attune: true, charges: { max: 3, dawn: '1d3' },
    description: 'A tiny spiked heart that beats, with 3 charges. When you deal damage to a creature you can expend 1 charge: it takes an extra 2d10 Necrotic damage and makes a DC 15 Constitution save, gaining 1 Exhaustion level on a failure. It regains 1d3 charges at dawn',
    powers: [{ use: 'bleed', says: 'right after hurting somebody (Target="...")', cost: 1, act: null, onHit: 'any', runs: E }] },
  { name: 'Dissuader', rarity: 'rare', category: 'staff', attune: true, base: 'Quarterstaff', plus: 1,
    description: 'A magic Quarterstaff with +1 to attack and damage rolls. Each of these can be used once until the next dawn. Calm Emotions: cast it (save DC 15). Dissuading Aura: take a Magic action while holding it; for 1 minute a 30-foot Emanation of unrest surrounds you, and when it enters the space of a creature you can see, or such a creature enters it or ends its turn there, you can force a DC 15 Wisdom save; on a failure it is Frightened until the start of its next turn. Repel: when a creature comes within 5 feet of you, take a Reaction to send out a shock wave; each creature you choose in a 50-foot Emanation makes a DC 15 Strength save or is pushed up to 50 feet straight away',
    powers: [{ use: 'calm emotions', cast: 'Calm Emotions', once: true, dc: 15, runs: E }, { use: 'aura', says: 'start it (Targets= who it reaches at once)', act: 'action', once: true, runs: E }, { use: 'unrest', says: 'while the aura runs, whoever enters it or ends a turn in it (Targets="...")', act: null, after: 'aura', runs: E }, { use: 'repel', says: 'when somebody steps close (Targets="...")', act: 'reaction', once: true, runs: E }] },
  { name: 'Dream Weaver', rarity: 'rare', category: 'wondrous', attune: true,
    description: "A tapestry that unravels and reweaves itself to show a recent dream of yours. While it hangs and you are within 30 feet of it: Dream Wisdom: spend an hour of a Long Rest studying it, and at the end roll 1d20 and note the number; once before your next Long Rest you can replace any D20 Test you make with it, choosing before you roll. Message Recorder: when you are the target of the Dream spell the weave shows the caster's look and name. Mind Wall: while you are Unconscious you have Advantage on Intelligence, Wisdom and Charisma saves",
    powers: [{ use: 'dream wisdom', says: 'after a Long Rest beside it: the player rolls 1d20 and keeps it', act: null, long: true, runs: E }],
    always: [{ says: 'the kept number is said in place of a die: "dream wisdom"', runs: E }, { says: 'Message Recorder and Mind Wall', runs: D, gap: 'the engine does not know where the tapestry hangs: give the look of whoever sent a Dream, and Advantage on such a save while they sleep beside it' }] },
  { name: 'Mage Breaker', rarity: 'rare', category: 'weapon', attune: false, base: 'Dagger', plus: 1,
    description: 'A magic Dagger with +1 to attack and damage rolls. When you hit a creature that is Concentrating with it and deal damage, the creature has Disadvantage on the save to keep Concentration',
    always: [{ says: 'Disadvantage on the Concentration save of whoever it wounds', runs: E }] },
  { name: "Mage's Manacle", rarity: 'rare', category: 'wondrous', attune: false,
    description: 'A bracelet. While wearing it take a Magic action to bind a creature within 5 feet of you that is Large or smaller and Grappled or Incapacitated: it makes a DC 15 Dexterity save or is bound to you by a spectral chain. It is Restrained and moves with you, for 8 hours or until you release it (no action). Disintegrate destroys the chain; nothing else can break or harm it. Once it has bound a creature it cannot be used again until the next dawn',
    powers: [{ use: 'bind', says: 'somebody grappled or incapacitated within 5 feet (Target="...")', act: 'action', once: true, runs: P, gap: 'moving the bound creature with them is yours to tell' }, { use: 'release', says: 'let them go', act: null, runs: E }] },
  { name: "Namer's Needle", rarity: 'rare', category: 'weapon', attune: false, base: 'Dagger', plus: 1,
    description: "A magic Dagger with +1 to attack and damage rolls. Identify Target: when you hit a creature with it you can compel it to tell who it is: it makes a DC 15 Wisdom save, and on a failure says or signs its name clearly. On a success it is immune for 24 hours; a creature that can neither speak nor sign a language succeeds automatically. Named Target: when you hit and clearly say or sign the target's name, the hit is a Critical Hit, once until the next dawn",
    powers: [{ use: 'identify', says: 'right after a hit with it', act: null, onHit: 'weapon', runs: E }, { use: 'named', says: 'right after a hit with it, when the player says the target\'s true name (Choice="the name")', act: null, once: true, onHit: 'weapon', runs: E }] },
  { name: 'Prismatic Rune', rarity: 'rare', category: 'wondrous', attune: 'spellcaster', charges: { max: 6, dawn: '1d6' },
    description: 'A many-colored quartz cut with a rune, with 6 charges. When you finish a Long Rest choose Acid, Cold, Fire, Lightning or Thunder: it holds that energy until your next Long Rest. When you cast a spell that deals damage you can expend 1 charge to change the damage to that type. It regains 1d6 charges at dawn',
    powers: [{ use: 'imbue', says: 'after a Long Rest (Choice="Acid|Cold|Fire|Lightning|Thunder")', act: null, long: true, runs: E }, { use: 'change', says: 'with the spell, before its damage is rolled', cost: 1, act: null, runs: P, gap: "the engine changes the player's own damage dice while they wait to be rolled; a companion's are rolled at the cast, so for a companion write it BEFORE the SPELL_CAST" }] },
  { name: "Scholar's Anchoring Bangle", rarity: 'rare', category: 'wondrous', attune: true,
    description: 'A heavy bracelet that keeps the mind from wandering. Deep Knowledge: when you take the Study action and make an Intelligence check with a skill you are proficient in, treat a d20 roll of 9 or lower as a 10. Single-Minded Focus: when you fail a Constitution save to keep Concentration you can take a Reaction to succeed instead, once until the next dawn',
    always: [{ says: 'a 9 or lower counts as a 10 on an Intelligence check with a skill they have', runs: E }, { says: 'the player says it with the die that failed: "6, anchor"', runs: E }] },
  { name: "Secret Keeper's Circlet", rarity: 'rare', category: 'wondrous', attune: true,
    description: 'Made for those who fear having their minds read. While wearing it take a Magic action to name a trigger, such as "after I leave the temple". If it happens within 24 hours, all your memories from the moment you chose the trigger until it happened are erased. Nothing short of a Wish restores them. Once until the next dawn',
    powers: [{ use: 'trigger', says: 'name what will take the memory (Choice="after I leave the temple")', act: 'action', once: true, runs: P, gap: 'you decide when the trigger has happened, and then write Use="forget"' }, { use: 'forget', says: 'the trigger has happened', act: null, after: 'trigger', runs: P, gap: "the record keeps what happened; the character's own knowledge of it is gone, and what a player says they remember of it is not theirs to say" }] },
  { name: "Spell Duelist's Trophy", rarity: 'rare', category: 'wondrous', attune: 'spellcaster',
    description: 'A withered hand or talon on a leather cord. While wearing it: Dispelling Touch: when you hit a creature with a melee spell attack you can cast Dispel Magic on it as part of the attack, once until the next dawn. Helping Hand: you cast spells with a spell slot without Somatic components. Mage Hand: you can cast the cantrip from it',
    powers: [{ use: 'dispelling touch', says: 'right after a melee spell attack hits', cast: 'Dispel Magic', once: true, dc: null, onHit: 'spell', partOf: true, runs: E }, { use: 'mage hand', cast: 'Mage Hand', cost: 0, dc: null, runs: E }],
    always: [{ says: 'no Somatic components for a spell cast with a slot', runs: E }] },
  { name: 'Wand of Slumber', rarity: 'rare', category: 'wand', attune: true, charges: { max: 7, dawn: '1d6+1' }, last: { what: 'lost', says: 'it crumbles to sand and is destroyed' },
    description: 'A wand with 7 charges. While holding it you can cast Catnap (3 charges) or Sleep, save DC 15 (1 charge). It regains 1d6 + 1 charges at dawn. If you expend the last charge, roll 1d20: on a 1 it crumbles to sand and is destroyed',
    powers: [{ use: 'sleep', cast: 'Sleep', cost: 1, dc: 15, runs: E }, { use: 'catnap', cast: 'Catnap', cost: 3, dc: null, runs: E }] },
  { name: 'Wand of Teeth', rarity: 'rare', category: 'wand', attune: false, charges: { max: 10, dawn: '1d10' }, last: { what: 'lost', says: 'it falls into harmless splinters and is destroyed' },
    description: 'A wand with 10 charges. While holding it take a Magic action and expend up to 3 charges: a wave of spectral teeth fills a 30-foot Cone. Each creature in it makes a DC 15 Dexterity save; roll a number of d8s equal to the charges expended. On a failure it takes the total in Piercing damage and is Poisoned until the start of its next turn; on a success, half the damage only. It regains 1d10 charges at dawn. If you expend the last charge, roll 1d20: on a 1 it falls into harmless splinters and is destroyed',
    powers: [{ use: 'teeth', says: 'a 30-foot cone (Targets="..." Charges="1|2|3")', cost: 'upto3', act: 'action', runs: E }] },
  { name: 'Necklace of the Beastly Familiar (Chrysoprase)', stone: 'chrysoprase', beast: 'Giant Scorpion', rarity: 'rare', category: 'wondrous' },
  { name: 'Necklace of the Beastly Familiar (Zircon)', stone: 'zircon', beast: 'Hippopotamus', rarity: 'rare', category: 'wondrous' },

  // ── Very rare ────────────────────────────────────────────────────────────
  { name: 'Staff of the Lost', rarity: 'very_rare', category: 'staff', attune: true, base: 'Quarterstaff', plus: 1, charges: { max: 3, dawn: null }, endsEmpty: 'plain', cursed: true,
    description: 'A magic Quarterstaff with +1 to attack and damage rolls and 3 charges. While holding it you can expend 1 charge to cast Maze (save DC 18) or Teleport. With no charges left it loses its magic and is an ordinary Quarterstaff',
    curse: 'Attuning to the staff takes on its curse: you are unwilling to part with it and keep it on your person always. While attuned you never know which way is north and have Disadvantage on Wisdom (Survival) checks to navigate. Each time you expend a charge, roll 1d20: on a 1, 1d4 Minotaurs of Baphomet appear in unoccupied spaces within 30 feet of you and attack at once',
    powers: [{ use: 'maze', cast: 'Maze', cost: 1, dc: 18, runs: E }, { use: 'teleport', cast: 'Teleport', cost: 1, dc: null, runs: E }] },
  { name: 'Tramontane Armor', rarity: 'very_rare', category: 'armor', attune: true, plus: 1, bases: ['Padded', 'Leather Armor', 'Studded Leather', 'Hide', 'Chain Shirt', 'Scale Mail', 'Breastplate', 'Half Plate'],
    description: "Light or Medium armor enchanted to look like a scholar's or priest's robe, with +1 to Armor Class. Mountain Walker: while you wear it, Difficult Terrain made of heavy snow, ice, rubble or undergrowth costs you no extra movement. Grasping Tendrils: take a Magic action to wake the ribbonlike tendrils at its sleeves and hems for 1 minute, or until you take a Magic action to still them; while they are awake, take a Bonus Action to have creatures you choose in a 20-foot Emanation make a DC 15 Strength save or be pulled up to 20 feet straight toward you and Grappled (escape DC 15). Once woken they cannot be woken again until the next dawn",
    powers: [{ use: 'tendrils', says: 'wake them for a minute', act: 'action', once: true, runs: E }, { use: 'grasp', says: 'while they are awake (Targets="...")', act: 'bonus', after: 'tendrils', runs: E }, { use: 'still', says: 'put them to rest', act: 'action', after: 'tendrils', runs: E }],
    always: [{ says: 'Mountain Walker', runs: D, gap: 'the engine does not know what the hard ground is made of: say so when snow, ice, rubble or undergrowth would slow them, and do not charge it' }] },
  { name: 'Workshop Wrecker', rarity: 'very_rare', category: 'wondrous', attune: false,
    description: 'A 3-inch metal ball. Magic action: it bounces from wall to wall, faster than anybody can catch, for 1 minute or until you command it to stop from within 30 feet (no action). When it starts, and at the start of each of your turns while it runs, each creature in the area makes a Dexterity save or takes Bludgeoning damage by the size of the space it is shut in: 15-foot Cube DC 18, 6d6 + 5; 30-foot DC 17, 4d6 + 4; 50-foot DC 15, 2d6 + 2; 100-foot DC 14, 1d6 + 1. Nonmagical objects there that nobody wears or carries take the damage too. In a larger space the damage is negligible, and in the open it flies off in a random direction at 300 feet a round. Once used it cannot be used again until the next dawn',
    powers: [{ use: 'wreck', says: 'set it going (Choice="15|30|50|100", the size of the room in feet; Targets= everybody in it)', act: 'action', once: true, runs: E }, { use: 'bounce', says: 'at the start of each of their turns while it runs (Targets="...")', act: null, after: 'wreck', runs: P, gap: 'you write it at the start of each of their turns; what it breaks in the room is yours to tell' }, { use: 'stop', says: 'the command word', act: null, after: 'wreck', runs: E }] },
  { name: 'Necklace of the Beastly Familiar (Topaz)', stone: 'topaz', beast: 'Mammoth', rarity: 'very_rare', category: 'wondrous' },

  // ── Legendary ────────────────────────────────────────────────────────────
  { name: 'Diamond Staff', rarity: 'legendary', category: 'staff', attune: ['Sorcerer', 'Warlock', 'Wizard'], base: 'Quarterstaff', plus: 3, charges: { max: 20, dawn: '1d6+4' }, last: { what: 'lost', says: 'it is destroyed' },
    description: 'A 6-foot scepter cut from one crystal with a clear globe for a head: a magic Quarterstaff with +3 to attack and damage rolls and 20 charges. Adept: while holding it you have Advantage on Intelligence (Arcana) checks. Dazzling Light: expend 1 charge and say the command word, and it sheds Bright Light in a 40-foot radius and Dim Light for 40 feet more for 1 minute or until you stop it. Spells, with your own save DC: Detect Magic (0 charges), Identify (1), Knock (2), Legend Lore (5), Light (0), Maze (8), Tongues on yourself (0), True Seeing (3). Stunning Hit: on a melee hit expend 2 charges; the target makes a DC 17 Constitution save or is Stunned until the end of your next turn. It regains 1d6 + 4 charges at dawn. If you expend the last charge, roll 1d20: on a 1 it is destroyed',
    powers: [{ use: 'detect magic', cast: 'Detect Magic', cost: 0, dc: null, runs: E }, { use: 'identify', cast: 'Identify', cost: 1, dc: null, runs: E }, { use: 'knock', cast: 'Knock', cost: 2, dc: null, runs: E }, { use: 'legend lore', cast: 'Legend Lore', cost: 5, dc: null, runs: E }, { use: 'light', cast: 'Light', cost: 0, dc: null, runs: E }, { use: 'maze', cast: 'Maze', cost: 8, dc: null, runs: E }, { use: 'tongues', cast: 'Tongues', cost: 0, dc: null, self: true, runs: E }, { use: 'true seeing', cast: 'True Seeing', cost: 3, dc: null, runs: E },
      { use: 'dazzling light', says: 'light for a minute, or put it out', cost: 1, act: null, runs: E }, { use: 'stunning hit', says: 'right after a melee hit with it', cost: 2, act: null, onHit: 'weapon', runs: E }],
    always: [{ says: 'Advantage on Intelligence (Arcana)', runs: E }] },
  { name: 'Grave Reaper', rarity: 'legendary', category: 'weapon', attune: true, base: 'Sickle', plus: 2, hit: { dice: '2d8', type: 'necrotic' },
    description: 'A magic Sickle with +2 to attack and damage rolls that deals an extra 2d8 Necrotic damage on a hit. Soul Lantern: while holding it you can cast Spirit Lantern (save DC 17), once until the next dawn; the lantern it conjures holds up to five soul fragments',
    powers: [{ use: 'soul lantern', cast: 'Spirit Lantern', once: true, dc: 17, holds: 5, runs: E }] },
  { name: "Traveler's Pearl", rarity: 'legendary', category: 'wondrous', attune: true,
    description: 'While holding this pearl you can say its command word to cast Teleport, once until the next dawn',
    powers: [{ use: 'teleport', cast: 'Teleport', once: true, dc: null, runs: E }] },
  { name: 'Necklace of the Beastly Familiar (Fire Opal)', stone: 'fire opal', beast: 'Tyrannosaurus Rex', rarity: 'legendary', category: 'wondrous' },
].map((i) => (!i.stone ? i : { ...i, attune: 'spellcaster',
  description: `A necklace set with ${i.stone} and a charm in the likeness of a familiar. While wearing it you can cast Find Familiar, once until the next dawn. Beast Transformation: while the familiar is within 60 feet of you, take a Magic action to turn it into a ${i.beast} for 10 minutes. It takes the beast's stat block but keeps its alignment, personality, creature type, Hit Points and Hit Point Dice; gear it cannot wear falls. It gains Temporary Hit Points equal to the beast's Hit Points; when they are gone, or the time is up, it is itself again`,
  powers: [{ use: 'find familiar', cast: 'Find Familiar', once: true, dc: null, runs: E },
    { use: 'transform', says: `turn the familiar into a ${i.beast} for ten minutes`, act: 'action', once: false, ...(i.beast === 'Hippopotamus' ? { runs: D, gap: 'the bestiary has no Hippopotamus, so the engine will not make up its numbers: the shape is yours to tell, and it cannot fight in it' } : { runs: E }) }] }));

/**
 * The two artifacts (Zach 2026-12-27, 2026-12-28): one of each in the world, never on a shelf and never
 * dealt. No table holds them, lookupItemByName does not know them, and the only way one enters a game is
 * artifactService.js, which lays it in a guarded place. `legend` is what may be heard of it before: the
 * tale, and the word by which the engine knows that it has been told.
 */
export const ARTIFACTS = [
  { name: "Queen Ehlissa's Marvelous Nightingale", rarity: 'artifact', category: 'wondrous', attune: true, charges: { max: 6, dawn: '1d6+1' },
    description: "A bird with crystal eyes, golden feathers and a windup key, made, they say, to console a queen of the eastern Flanaess for the death of a beloved songbird. Magic action: it springs to life for 10 minutes, singing a melody that carries 300 feet, or turns back into a machine; once it is a machine again it cannot come to life for 1 hour. Ensemble Casting (6 charges): while it sings within 60 feet of you take a Bonus Action to cast, with save DC 18, Calm Emotions (1 charge), Compulsion (3), Delayed Blast Fireball (6), Detect Evil and Good (0), Greater Restoration (4), Prismatic Spray (6), Slow (2) or Speak with Animals (0). Aura of Truth: while it sings, Zone of Truth (DC 18) fills a 15-foot Emanation around it and you know who fails or succeeds. Counterspell: while it sings take a Reaction to cast Counterspell (DC 18), once until the next dawn. It regains 1d6 + 1 charges at dawn. It has two minor beneficial properties, one major beneficial and one minor detrimental, from the Dungeon Master's Guide. It can be destroyed only by setting it free in a whirlwind in Limbo",
    powers: [{ use: 'sing', says: 'wake it for ten minutes', act: 'action', runs: E }, { use: 'rest', says: 'make it a machine again', act: 'action', after: 'sing', runs: E },
      ...[['Calm Emotions', 1], ['Compulsion', 3], ['Delayed Blast Fireball', 6], ['Detect Evil and Good', 0], ['Greater Restoration', 4], ['Prismatic Spray', 6], ['Slow', 2], ['Speak with Animals', 0]].map(([cast, cost]) => ({ use: cast.toLowerCase(), cast, cost, dc: 18, bonus: true, after: 'sing', runs: E })),
      { use: 'counterspell', cast: 'Counterspell', once: true, dc: 18, after: 'sing', runs: E }, { use: 'truth', says: 'who stands within 15 feet of it (Targets="...")', act: null, after: 'sing', runs: P, gap: 'you say who comes within 15 feet; the engine rolls the save and tells you who is bound' },
      { use: 'properties', settles: true, says: "write down its four properties, once (Choice=\"the four, in words\")", act: null, runs: P, gap: 'the engine keeps your words before you and does not apply them; what the four are is for the player to discover' }],
    always: [{ says: 'how it came to lie where it was found, and to these Realms from the far world where it was made', runs: D, gap: 'the engine chose the place and nothing more: who brought it there, and why, is yours to settle, once, and to keep to' },
      { says: "its four properties from the Dungeon Master's Guide: two minor beneficial, one major beneficial, one minor detrimental", settled: true, runs: D, gap: 'they are yours to settle, by Use="properties" once somebody is attuned to it' }],
    legend: { word: 'Ehlissa', tale: 'a golden bird with crystal eyes, wound with a key, made to console a queen for the death of a songbird she had loved, and said to sing as no living bird can' } },
  { name: 'Universal Pantograph', rarity: 'artifact', category: 'wondrous', attune: false,
    description: 'A 2-foot cube of oak bound in silver and carved with marionettes and laughing children. Put a nonmagical item inside and close the lid, and a perfect duplicate appears next to the box. Clone: a Magic action makes the box grow until a Medium creature can crouch in it, and another shrinks it, harmlessly shunting out whatever no longer fits. With a creature inside, close the lid and sprinkle diamond dust worth at least 100 GP on it, which is consumed, to cast Clone on that creature; when the casting is done the creature is shunted out unharmed, and the lid cannot be opened for 120 days while the duplicate grows. Then the clone is shunted out and the box is its own size again; the clone needs no vessel and lies inert until it is needed. It is destroyed by lying at the bottom of a Feywild bog for 999 years, with no clone inside',
    powers: [{ use: 'duplicate', says: 'copy a nonmagical thing from the pack (Choice="the thing")', act: null, runs: E }, { use: 'grow', says: 'make it big enough for somebody, or small again', act: 'action', runs: E }, { use: 'clone', says: 'cast Clone on whoever is inside (Target="...")', cast: 'Clone', cost: 0, dc: null, dust: 100, runs: P, gap: 'the engine takes the diamond dust and the 120 days; the clone itself is on record as a clone and wakes only when its original dies, which is yours to tell' }],
    always: [{ says: 'how it came to lie where it was found', runs: D, gap: 'the engine chose the place and nothing more: who brought it there, and why, is yours to settle, once, and to keep to' }],
    legend: { word: 'Pantograph', tale: 'a box of oak and silver, carved with marionettes and laughing children, that is said to give back two of whatever is shut up in it' } },
];

/** An artifact may lie in the world from this year (DR) on, for a hero of this level or higher (Zach 2026-12-28). */
export const ARTIFACT_YEAR = 600;
export const ARTIFACT_LEVEL = 17;
/** How often a new chapter has one lying in it, and how often a legend of one is known there. Neither happens twice for the same artifact. */
export const ARTIFACT_LIES_CHANCE = 0.15;
export const ARTIFACT_LEGEND_CHANCE = 0.1;

const key = (s) => String(s || '').trim().toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/^(?:an?|the) /, '');
const BY_NAME = new Map([...ARCANA_ITEMS, ...ARTIFACTS].map((i) => [key(i.name), i]));
/** The record of one of these items, by its whole name; else null. */
export const arcanaItem = (name) => BY_NAME.get(key(name)) || null;
const ARTIFACT_NAMES = new Map(ARTIFACTS.map((a) => [key(a.name), a]));
/** An artifact under this name, or named inside these words: nobody makes, sells, orders or hands one over. */
export function artifactNamed(said) {
  const s = key(said);
  return ARTIFACT_NAMES.get(s) || ARTIFACTS.find((a) => s.includes(key(a.name)) || (s.length > 8 && /nightingale|pantograph/.test(s) && key(a.name).includes(s))) || null;
}
export const isArtifact = (name) => ARTIFACT_NAMES.has(key(name));
export const powersOf = (item) => [...(item?.powers || []), ...(item?.more || [])];

const row = ({ name, category, description, rarity, cursed, curse, base, bases }) => ({ name, category, description, rarity, source_book: ARCANA_SOURCE, ...(base ? { base } : {}), ...(bases ? { bases } : {}), ...(cursed ? { cursed: true, appears_as: name, curse_description: curse } : {}) });
/** What merchantLootTables.js spreads into its tables: no artifact among them. */
export const ARCANA_LOOT = ARCANA_ITEMS.filter((i) => i.category !== 'potion').map(row);
export const ARCANA_POTIONS = ARCANA_ITEMS.filter((i) => i.category === 'potion').map(row);
/** An artifact as a row for the ledger, when it has been placed. It has no price: nobody could pay it. */
export const artifactRow = (name) => { const a = artifactNamed(name); return a && { ...row(a), magic: true, value_cp: 0 }; };

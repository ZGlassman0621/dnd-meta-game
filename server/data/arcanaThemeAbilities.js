/**
 * The forty abilities of the ten Arcana Unleashed themes, at levels 1, 5, 11 and 17
 * (arcana-theme-abilities; designed by Muse, approved by Zach 2026-12-27; proposal in
 * docs/pm/arcana-theme-abilities/). HOMEBREW: the book gives these pasts no abilities,
 * so none of this text is the book's, and every entry is tagged so.
 *
 * Two tables, kept apart on purpose:
 *   ARCANA_ABILITIES      what the player reads (name, description, mechanics)
 *   ARCANA_ABILITY_RULES  what runs it, keyed '<theme id>:<tier>'. Never sent to the page.
 *
 * A rule's `engine` says how much of the ability the engine runs: 'engine' (all of it),
 * 'part' (the rest is in `gap`) or 'dm' (the DM judges it; `gap` names any number or
 * count nobody keeps). `dm` is how the DM calls on the engine. themeAbilityService.js
 * reads spells, resist, immune, familiarHp, warpedFlesh and showMustGoOn.
 */
const ability = (tier, name, description, mechanics) => ({ tier, name, description, mechanics, source: 'homebrew' });

export const ARCANA_ABILITIES = {
  ninth_quill_agent: [
    ability(1, 'Counterfeit Eye', 'You were taught to make false things, so you know them when you see them.', 'Advantage on checks to spot forged documents, false identities, and planted evidence.'),
    ability(5, 'Dead Drop', 'You know where messages wait and who collects them. You can leave or retrieve a message or a small item in a settlement without being noticed.', 'Leave or retrieve messages and small items unnoticed in a settlement. Where a network could plausibly exist, a contact answers within a day.'),
    ability(11, 'Burned Name', 'You can drop a false identity so cleanly that nothing leads from it back to you.', 'Once per Long Rest, shed a false identity. Those pursuing it lose your trail unless they are tracking you by magic.'),
    ability(17, 'The Ninth Page', 'Somewhere in what you have read is the thing they least want known.', 'You know one true secret about a named organization or public figure. Once for each of them in a chapter of your life.'),
  ],
  bejeweled_conclave_spy: [
    ability(1, 'Salon Manners', 'You are at ease among the great, and they are at ease with you.', 'Advantage on Persuasion and Deception checks in high society.'),
    ability(5, 'Read the Room', 'A few minutes of watching tells you who matters here and what they want.', 'After 10 minutes observing a gathering, you learn who holds real influence, and one desire of each of two guests.'),
    ability(11, 'Whisper Network', 'What you let slip travels, and finds its way home to you.', 'A rumor you plant in a city spreads within a day. It returns to you embellished, and you can trace how it came.'),
    ability(17, 'Untouchable Guest', 'Those who try to ruin you in company find that the company turns on them.', 'Once per Long Rest, an attempt to ruin you socially fails, and the accuser’s standing suffers instead.'),
  ],
  cosmic_dawn_experiment: [
    ability(1, 'Star-Touched', 'Something from beyond the stars brushed you while you were being changed. Your mind is harder to wound, and your dreams are not always your own.', 'Resistance to Psychic damage. Your dreams sometimes show true fragments, though never ones you can wholly rely on.'),
    ability(5, 'Aberrant Sense', 'The thing in you knows its own kind.', 'You sense which way any Aberration within 60 feet lies, and nothing more than the direction.'),
    ability(11, 'Warped Flesh', 'Hurt your body badly enough and it answers in a way no healer could explain.', 'Once per Long Rest, when you are brought below half your Hit Points, you gain Temporary Hit Points equal to your level and Advantage on your next attack.'),
    ability(17, 'Cosmic Vessel', 'Your mind is no longer a door that can be forced, and the one on the far side of it knows you by name.', 'Immunity to Psychic damage. Once per Long Rest, cast Contact Other Plane without components or a spell slot, with no saving throw and no risk to your mind.'),
  ],
  covenant_grave_recruit: [
    ability(1, 'Grave Manners', 'You know how to speak beside a body, and what the body says for itself.', 'Advantage on checks to calm frightened mourners, and to tell what killed someone and when.'),
    ability(5, 'Corpse Speaker’s Ear', 'The dead answer you, and sometimes say a little more than they must.', 'Once per Long Rest, cast Speak with Dead without a spell slot. The corpse answers one extra question.'),
    ability(11, 'Death’s Ledger', 'You keep count of the dead, whether or not you mean to.', 'You sense Undead within 60 feet. You know whether a creature nearby died within the last 24 hours, and how.'),
    ability(17, 'Necrodemic’s Respect', 'The restless dead know a scholar of their condition and leave you be.', 'Undead with a Challenge Rating no higher than your level do not attack you first unless commanded or starving. You can cast Gentle Repose at will, without a spell slot.'),
  ],
  crucible_storm_chaser: [
    ability(1, 'Storm Sense', 'You can smell weather coming a day out.', 'You know the natural weather of the next 24 hours. Advantage against lightning and thunder hazards of the land and sky.'),
    ability(5, 'Ride the Gust', 'Lightning bites you less, and you have learned to let the wind hold you.', 'Resistance to Lightning damage. Once per Long Rest, cast Feather Fall on yourself as a Reaction, without a spell slot.'),
    ability(11, 'Living Conductor', 'What strikes you, you can give back.', 'When Lightning damage strikes you, even if you take none, your next weapon or spell attack within a minute deals an extra 2d6 Lightning damage.'),
    ability(17, 'Eye of the Storm', 'You stand at the calm center, and the sky does as you ask.', 'Immunity to Lightning damage. Once per Long Rest, cast Call Lightning without a spell slot.'),
  ],
  familiar_trainer: [
    ability(1, 'Bonded Handler', 'Your familiar is hardier for your care, and hears you without a word.', 'Your familiar gains Hit Points equal to your level. You can speak with it mind to mind within 1 mile.'),
    ability(5, 'Shared Senses', 'You can see through its eyes without closing your own.', 'See and hear through your familiar while staying aware of your own body. Switching takes no action.'),
    ability(11, 'Resilient Bond', 'What you have learned to survive, it has learned too.', 'Your familiar gains Evasion and your saving throw proficiencies. Summoning it again takes half the cost and time.'),
    ability(17, 'Two Bodies, One Will', 'Where one of you is, the other can be.', 'Once per Long Rest, as a Reaction, swap places with your familiar within 120 feet.'),
  ],
  horizon_weaver_initiate: [
    ability(1, 'Portal Sense', 'A fold in the world tugs at you like a draught from an open door.', 'You sense active portals and teleportation magic within 60 feet.'),
    ability(5, 'Wayfinder', 'You do not lose your way twice, or once, in a place you have been.', 'You are never lost on any plane you have visited. Advantage on checks to get past the hazards between planes.'),
    ability(11, 'Anchor Step', 'You step where you choose, and nobody moves you without a fight.', 'Once per Long Rest, cast Misty Step without a spell slot. You cannot be teleported against your will without a saving throw.'),
    ability(17, 'Gatemaker’s Key', 'The old crossings know your hand.', 'Once per Long Rest, cast Plane Shift to a circle or plane you know, without a spell slot. Way stations recognize you.'),
  ],
  phantasmic_circus_trouper: [
    ability(1, 'Stagecraft', 'The ring taught you to hold a crowd and to change your face between acts.', 'Advantage on Performance checks. You put on a disguise with a Disguise Kit in half the time.'),
    ability(5, 'Misdirection', 'The blow lands where you appeared to be.', 'Once per Short Rest, when you are targeted, use your Reaction to throw up a double of yourself and give the attack Disadvantage.'),
    ability(11, 'Grand Illusionist’s Trick', 'Your illusions hold up even when somebody reaches out to check.', 'Once per Long Rest, cast Major Image without a spell slot. Your illusions withstand one touch before giving themselves away.'),
    ability(17, 'The Show Must Go On', 'The curtain does not come down because you were hit.', 'Once per Long Rest, when you would drop to 0 Hit Points, drop to 1 instead and become Invisible until the end of your next turn.'),
  ],
  seer_apprentice: [
    ability(1, 'Omen Reader', 'Ask the signs whether a thing bodes well, and they answer.', 'Once per Long Rest, cast Augury without components or a spell slot.'),
    ability(5, 'Truth Sense', 'A lie has a shape, and so does a watching eye.', 'Advantage on Insight checks against lies. You know when scrying or divination is aimed at you.'),
    ability(11, 'Second Sight', 'What is hidden from others is plain to you when you choose to look.', 'Cast See Invisibility at will. Once per Long Rest, cast Locate Creature without a spell slot.'),
    ability(17, 'Truth Twice', 'You have seen this moment already, and you know which way it should go.', 'Once per Long Rest, reroll a failed saving throw against illusion or divination. Anyone scrying on you sees a false scene of your choosing.'),
  ],
  sheltering_hands_ward: [
    ability(1, 'Sheltered', 'You know which doors open to those with nowhere to go.', 'Advantage on checks to find safe lodging and food for your party in a settlement. You recognize the customs of sanctuary.'),
    ability(5, 'Aegis Training', 'You were taught to put yourself between harm and others.', 'Once per Long Rest, cast Shield of Faith without a spell slot. Allies within 10 feet of you gain +1 AC against ranged attacks.'),
    ability(11, 'Sanctuary Keeper', 'Those who sleep under your roof are not found that night.', 'Once per Long Rest, cast Leomund’s Tiny Hut without a spell slot. Those who shelter with you cannot be tracked by ordinary means that night.'),
    ability(17, 'Andarin’s Mantle', 'Where you keep sanctuary, ill will stops at the threshold.', 'Once per Long Rest, cast Mass Cure Wounds without a spell slot. Nobody who means harm can enter your sanctuary without succeeding on a Wisdom saving throw.'),
  ],
};

const engine = (more = {}) => ({ engine: 'engine', ...more });
const part = (gap, more = {}) => ({ engine: 'part', gap, ...more });
const dm = (gap = null, more = {}) => ({ engine: 'dm', ...(gap ? { gap } : {}), ...more });
/** A check the DM tilts: the engine takes the right die of the player's two. */
const tilt = (name, when) => `When ${when}, add Advantage="${name}" to the [ROLL_REQUEST].`;
/** A spell cast without a slot, once a Long Rest, or at will. Cast through featSpells (magicFeatService.js). */
const free = (spell, level, noMaterial = false) => ({ free: { spell, level, noMaterial } });
const atWill = (spell, level) => ({ atWill: { spell, level } });
const CAST = 'They cast it with [SPELL_CAST] and Free="true".';
const UNCOUNTED = 'the system does not count this use';

export const ARCANA_ABILITY_RULES = {
  'ninth_quill_agent:1': engine({ dm: tilt('Counterfeit Eye', 'they examine a forgery, a false identity or planted evidence') }),
  'ninth_quill_agent:5': dm(),
  'ninth_quill_agent:11': dm(UNCOUNTED),
  'ninth_quill_agent:17': dm(UNCOUNTED, { dm: 'The secret is one already on record. Where the record holds none, tell them nothing new.' }),

  'bejeweled_conclave_spy:1': engine({ dm: tilt('Salon Manners', 'they persuade or deceive somebody in high society') }),
  'bejeweled_conclave_spy:5': dm(),
  'bejeweled_conclave_spy:11': dm(),
  'bejeweled_conclave_spy:17': dm(UNCOUNTED),

  'cosmic_dawn_experiment:1': part('the dreams are yours to tell, and only true things already on record', { resist: 'psychic' }),
  'cosmic_dawn_experiment:5': dm(),
  'cosmic_dawn_experiment:11': part('the Advantage on the next attack is yours to give', { warpedFlesh: true, dm: 'The system grants the Temporary Hit Points. Put Advantage="true" on their next [ATTACK] after it.' }),
  'cosmic_dawn_experiment:17': engine({ immune: 'psychic', spells: free('Contact Other Plane', 5, true), spellAbility: 'int', dm: `${CAST} Ask for no saving throw.` }),

  'covenant_grave_recruit:1': engine({ dm: tilt('Grave Manners', 'they calm a frightened mourner or judge how and when somebody died') }),
  'covenant_grave_recruit:5': part('the extra question is yours to allow', { spells: free('Speak with Dead', 3), spellAbility: 'int', dm: CAST }),
  'covenant_grave_recruit:11': dm(),
  'covenant_grave_recruit:17': part('whether the Undead hold back is yours, when you choose their actions', { spells: atWill('Gentle Repose', 2), spellAbility: 'int' }),

  'crucible_storm_chaser:1': engine({ dm: `${tilt('Storm Sense', 'they face a natural lightning or thunder hazard')} Asked about the next day's weather, tell them what the record shows.` }),
  'crucible_storm_chaser:5': engine({ resist: 'lightning', spells: free('Feather Fall', 1), spellAbility: 'int', dm: CAST }),
  'crucible_storm_chaser:11': dm('nothing adds the extra 2d6 to a blow'),
  'crucible_storm_chaser:17': engine({ immune: 'lightning', spells: free('Call Lightning', 3), spellAbility: 'int', dm: CAST }),

  'familiar_trainer:1': engine({ familiarHp: true, dm: 'They and their familiar speak mind to mind within 1 mile.' }),
  'familiar_trainer:5': dm(),
  'familiar_trainer:11': dm('the familiar is not given Evasion or their saving throws, and summoning costs what it always does'),
  'familiar_trainer:17': dm('nothing moves the two of them, and the system does not count this use'),

  'horizon_weaver_initiate:1': dm(),
  'horizon_weaver_initiate:5': engine({ dm: tilt('Wayfinder', 'they get past a hazard between planes') }),
  'horizon_weaver_initiate:11': part('the saving throw against an unwilling teleport is yours to call', { spells: free('Misty Step', 2), spellAbility: 'wis', dm: CAST }),
  'horizon_weaver_initiate:17': part('which circles they know, and the way stations, are yours', { spells: free('Plane Shift', 7), spellAbility: 'wis', dm: CAST }),

  'phantasmic_circus_trouper:1': engine({ dm: tilt('Stagecraft', 'they perform') }),
  'phantasmic_circus_trouper:5': dm('nothing puts Disadvantage on the attack or spends their Reaction'),
  'phantasmic_circus_trouper:11': part('the one touch an illusion withstands is yours to judge', { spells: free('Major Image', 3), spellAbility: 'cha', dm: CAST }),
  'phantasmic_circus_trouper:17': engine({ showMustGoOn: true }),

  'seer_apprentice:1': engine({ spells: free('Augury', 2, true), spellAbility: 'wis', dm: `${CAST} Answer the omen from what is on record.` }),
  'seer_apprentice:5': engine({ dm: `${tilt('Truth Sense', 'they weigh whether somebody is lying')} Tell them when scrying or divination is aimed at them.` }),
  'seer_apprentice:11': engine({ spells: { ...atWill('See Invisibility', 2), ...free('Locate Creature', 4) }, spellAbility: 'wis', dm: CAST }),
  'seer_apprentice:17': dm('nothing rerolls the save or counts this use'),

  'sheltering_hands_ward:1': engine({ dm: tilt('Sheltered', 'they look for safe lodging or food in a settlement') }),
  'sheltering_hands_ward:5': part('the +1 AC for allies against ranged attacks is not added', { spells: free('Shield of Faith', 1), spellAbility: 'wis', dm: CAST }),
  'sheltering_hands_ward:11': part('that nobody can track them that night is yours to honor', { spells: free('Leomund\'s Tiny Hut', 3), spellAbility: 'wis', dm: CAST }),
  'sheltering_hands_ward:17': part('the Wisdom save at the threshold is yours to call', { spells: free('Mass Cure Wounds', 5), spellAbility: 'wis', dm: CAST }),
};

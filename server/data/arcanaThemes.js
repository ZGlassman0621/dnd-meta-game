/**
 * The ten pasts of Arcana Unleashed (2026), as themes (arcana-backgrounds, Zach 2026-12-27;
 * extracts in docs/pm/arcana-backgrounds/). themes.js puts them in the registry with the rest.
 *
 * What differs from the other themes, because the book differs:
 *   - each teaches a tool and has a kit or 50 GP of its own (client/src/data/themePicks.js reads
 *     tool_proficiency, creation_picks, starting_kit, starting_coin)
 *   - the book gives them no theme abilities; the four each has are homebrew, approved by Zach,
 *     and live apart in arcanaThemeAbilities.js
 *   - nine name the `organization` they were taught by (client/src/data/realmsOrganizations.js), and
 *     are offered only in years when it exists. Taught there, not a member: no text may say so.
 *
 * ability_score_increase is FROZEN like every other theme's (see the header of themes.js). The
 * book lists three abilities; the +2 and the +1 among them are this game's choice.
 */
import { ARCANA_ABILITIES } from './arcanaThemeAbilities.js';

const SOURCE = 'Arcana Unleashed (2026)';

const ARTISAN = [
  "Alchemist's Supplies", "Brewer's Supplies", "Calligrapher's Supplies", "Carpenter's Tools", "Cartographer's Tools", "Cobbler's Tools",
  "Cook's Utensils", "Glassblower's Tools", "Jeweler's Tools", "Leatherworker's Tools", "Mason's Tools", "Painter's Supplies",
  "Potter's Tools", "Smith's Tools", "Tinker's Tools", "Weaver's Tools", "Woodcarver's Tools",
];
/** The proficiency's name, and what the game itself is called in a pack (equipment2024.js). */
const GAMES = { 'Dice Set': 'Dice', 'Dragonchess Set': 'Dragonchess', 'Playing Card Set': 'Playing Cards', 'Three-Dragon Ante Set': 'Three-Dragon Ante' };
const options = (names) => names.map((n) => ({ value: n, label: n }));

const item = (name, quantity = 1, note = null) => ({ name, quantity, ...(note ? { note } : {}) });
const TRAVEL = item("Clothes, Traveler's");
const COIN = 50;

/** The kit-or-coin question. `words` is what the kit holds, as the player reads it. */
const gearAsk = (words) => ({
  key: 'gear', gear: true, label: 'What you carried away', help: 'This comes on top of the gear of your class.',
  options: [
    { value: 'kit', label: 'The tools of that life', description: words },
    { value: 'coin', label: `${COIN} GP`, description: `You sold it all, or never owned it. You set out with ${COIN} GP.` },
  ],
});

const theme = (t) => ({
  ...t, source: SOURCE, starting_coin: COIN,
  creation_choice_label: null, creation_choice_options: null, abilities: ARCANA_ABILITIES[t.id],
});

export const ARCANA_THEMES = [
  theme({
    id: 'ninth_quill_agent', name: 'Agent of the Ninth Quill', organization: 'ninth_quill',
    origin_feat: 'arcane_infiltrator', ability_score_increase: { dex: 2, int: 1 },
    identity: 'A thief of secrets, trained to take what the learned and the powerful keep under lock.',
    description: 'You were trained by the Ninth Quill: thieves, saboteurs, and spies who steal magical lore and relics. You learned which wards can be fooled and which must be walked around, and how to leave a library looking as though nobody had been there.',
    signature_skill_1: 'Arcana', signature_skill_2: 'Sleight of Hand', tool_proficiency: "Thieves' Tools",
    tags: ['magic', 'theft', 'secrets', 'infiltration'],
    divergence_notes: 'Steals magic and lore, not coin. Diverges from Criminal (the underworld) and Sage (who asks to borrow the book).',
    creation_picks: [gearAsk("Dagger, Light Hammer, Thieves' Tools, Iron Spikes, Rope, Traveler's Clothes, and 17 GP.")],
    starting_kit: { gold: 17, items: [item('Dagger'), item('Light Hammer'), item("Thieves' Tools"), item('Spikes, Iron'), item('Rope'), TRAVEL] },
  }),
  theme({
    id: 'bejeweled_conclave_spy', name: 'Bejeweled Conclave Spy', organization: 'bejeweled_conclave',
    origin_feat: 'arcane_eloquence', ability_score_increase: { cha: 2, wis: 1 },
    identity: 'A charming face at court, and a careful ear for those who pay to know what was said there.',
    description: 'In public you were a courtier, a mediator, or an entertainer. In private you gathered secrets for the enchanters of the Bejeweled Conclave, who taught you how a word laid in the right ear can do what a blade cannot.',
    signature_skill_1: 'Deception', signature_skill_2: 'Perception', tool_proficiency: 'Disguise Kit',
    tags: ['court', 'secrets', 'enchantment', 'intrigue'],
    divergence_notes: 'Lives a public life as cover. Diverges from Charlatan (cons for gain) and Noble (belongs at court by birth).',
    creation_picks: [gearAsk('Disguise Kit, Fine Clothes, Perfume, and 5 GP.')],
    starting_kit: { gold: 5, items: [item('Disguise Kit'), item('Clothes, Fine'), item('Perfume')] },
  }),
  theme({
    id: 'cosmic_dawn_experiment', name: 'Cosmic Dawn Experiment', organization: 'bringers_of_cosmic_dawn',
    origin_feat: 'transmuted_anatomy', ability_score_increase: { con: 2, str: 1 },
    identity: 'A body remade by somebody else’s magic, and the life that has to be lived in it.',
    description: 'The Bringers of Cosmic Dawn worked their transmutations on you, whether you went to them willingly or not. What they changed did not change back. You have learned the strengths of the body they left you with, and its strangeness.',
    signature_skill_1: 'Athletics', signature_skill_2: 'Survival',
    tags: ['transmutation', 'body', 'survival', 'change'],
    divergence_notes: 'Changed in the body by magic. Diverges from Haunted One (marked by what they witnessed).',
    creation_picks: [
      { key: 'tool', fact: 'Craft', label: 'The craft you know', help: 'You are proficient with these tools.', options: options(ARTISAN) },
      gearAsk("The tools of your craft, a Backpack, a Robe, Traveler's Clothes, and 30 GP."),
    ],
    starting_kit: { gold: 30, items: [{ pick: 'tool' }, item('Backpack'), item('Robe'), TRAVEL] },
  }),
  theme({
    id: 'covenant_grave_recruit', name: 'Covenant of the Grave Recruit', organization: 'covenant_of_the_grave',
    origin_feat: 'arcane_undertaker', ability_score_increase: { int: 2, wis: 1 },
    identity: 'A student of death, who learned to look at it closely and without flinching.',
    description: 'You studied death alongside the Covenant of the Grave, with a scholar’s precision: how a body fails, what leaves it, and what can be made to stay. Others see horror in a grave. You learned to see a page that can be read.',
    signature_skill_1: 'History', signature_skill_2: 'Medicine', tool_proficiency: 'Herbalism Kit',
    tags: ['death', 'necromancy', 'study', 'medicine'],
    divergence_notes: 'Studies death as a science. Diverges from Acolyte (rites for the dead) and Sage (books alone).',
    creation_picks: [gearAsk('Dagger, Herbalism Kit, a Book on anatomy, Shovel, and 16 GP.')],
    starting_kit: { gold: 16, items: [item('Dagger'), item('Herbalism Kit'), item('Book', 1, 'on anatomy'), item('Shovel')] },
  }),
  theme({
    id: 'crucible_storm_chaser', name: 'Crucible Storm Chaser', organization: 'crucible_keepers',
    origin_feat: 'arcane_overload', ability_score_increase: { con: 2, int: 1 },
    identity: 'The one running toward the storm while everybody else runs away from it.',
    description: 'You went where the sky was breaking open and took notes. With the Crucible Keepers you studied catastrophes, natural and magical, from as close as a person can stand and live, and sometimes a step closer than that.',
    signature_skill_1: 'Athletics', signature_skill_2: 'Nature', tool_proficiency: "Glassblower's Tools",
    tags: ['storms', 'evocation', 'danger', 'study'],
    divergence_notes: 'Seeks out disaster to learn from it. Diverges from Outlander (lives with the wild) and Sailor (outlasts the weather).',
    creation_picks: [gearAsk("Glassblower's Tools, Backpack, Rope, Traveler's Clothes, and 15 GP.")],
    starting_kit: { gold: 15, items: [item("Glassblower's Tools"), item('Backpack'), item('Rope'), TRAVEL] },
  }),
  theme({
    id: 'familiar_trainer', name: 'Familiar Trainer',
    origin_feat: 'familiar_friend', ability_score_increase: { int: 2, wis: 1 },
    identity: 'One half of a pair: a magical familiar found you when you were young, and stayed.',
    description: 'When you were young a magical familiar bonded with you, and it never left. You grew up together, learning each other’s signals and playing each other’s games. Others keep animals. You have a lifelong friend who happens to be made of magic.',
    signature_skill_1: 'Animal Handling', signature_skill_2: 'Arcana',
    tags: ['familiar', 'friendship', 'magic', 'animals'],
    divergence_notes: 'Defined by one lifelong bond. Diverges from Outlander (at home among wild beasts).',
    creation_picks: [
      { key: 'familiar_name', fact: 'Familiar', name: true, withFeat: true, label: 'Your familiar’s name', help: 'You have called it this since you were young, and it comes when it hears it.' },
      { key: 'tool', fact: 'Game', label: 'The game you play together', help: 'You are proficient with this gaming set.', options: options(Object.keys(GAMES)) },
      gearAsk("Quarterstaff, the game you play, Bedroll, Bell, String, Tinderbox, Traveler's Clothes, Waterskin, and 44 GP."),
    ],
    starting_kit: { gold: 44, items: [item('Quarterstaff'), { pick: 'tool', names: GAMES }, item('Bedroll'), item('Bell'), item('String'), item('Tinderbox'), TRAVEL, item('Waterskin')] },
  }),
  theme({
    id: 'horizon_weaver_initiate', name: 'Horizon Weaver Initiate', organization: 'horizon_weavers',
    origin_feat: 'portal_jumper', ability_score_increase: { dex: 2, wis: 1 },
    identity: 'Restless feet, and the knowledge that the far side of the horizon is one step away.',
    description: 'You always wanted to know what lay past the next hill. The Horizon Weavers taught you the magic of getting there: how one place can be folded against another, and how to step through before the fold lets go.',
    signature_skill_1: 'Acrobatics', signature_skill_2: 'Survival', tool_proficiency: "Weaver's Tools",
    tags: ['travel', 'teleportation', 'wanderlust', 'roads'],
    divergence_notes: 'Travels by magic and for its own sake. Diverges from Far Traveler (from a distant land) and Outlander (raised in the wild).',
    creation_picks: [gearAsk("Shortbow, 20 Arrows, Weaver's Tools, Map, Quiver, Rope, Traveler's Clothes, and 18 GP.")],
    starting_kit: { gold: 18, items: [item('Shortbow'), item('Arrows (20)'), item("Weaver's Tools"), item('Map'), item('Quiver'), item('Rope'), TRAVEL] },
  }),
  theme({
    id: 'phantasmic_circus_trouper', name: 'Phantasmic Circus Trouper', organization: 'phantasmic_circus',
    origin_feat: 'arcane_artist', ability_score_increase: { cha: 2, dex: 1 },
    identity: 'A child of the ring and the tent, where nothing is quite what it looks like.',
    description: 'You traveled with the Phantasmic Circus, in the ring as a performer or behind it as a hand. You learned illusion, showmanship, and the oldest trick there is: while they watch one hand, the other does the work.',
    signature_skill_1: 'Deception', signature_skill_2: 'Performance', tool_proficiency: 'Disguise Kit',
    tags: ['performance', 'illusion', 'travel', 'misdirection'],
    divergence_notes: 'Show and trickery with real illusion in it. Diverges from Entertainer (a performer’s art) and Charlatan (a con).',
    creation_picks: [
      gearAsk("Disguise Kit, a Gaming Set, Costume, Mirror, Traveler's Clothes, and 12 GP."),
      { key: 'gaming_set', gear: true, needs: { gear: 'kit' }, label: 'The gaming set in your trunk', help: 'It is among your things. Your circus days did not make you proficient with it.', options: options(Object.keys(GAMES)) },
    ],
    starting_kit: { gold: 12, items: [item('Disguise Kit'), { pick: 'gaming_set', names: GAMES }, item('Costume'), item('Mirror'), TRAVEL] },
  }),
  theme({
    id: 'seer_apprentice', name: 'Seer Apprentice', organization: 'seers_of_sea_and_sky',
    origin_feat: 'arcane_omens', ability_score_increase: { wis: 2, int: 1 },
    identity: 'A reader of clouds and deep water, listening for what has not happened yet.',
    description: 'You learned to find omens in the clouds above and the depths below, and to check them against the old accounts. The Seers of Sea and Sky keep libraries in many places, and you spent long nights in them, by candlelight, comparing what was foretold with what came.',
    signature_skill_1: 'History', signature_skill_2: 'Insight', tool_proficiency: "Navigator's Tools",
    tags: ['divination', 'omens', 'libraries', 'sea'],
    divergence_notes: 'Reads signs of what is coming. Diverges from Sage (what is known) and Hermit (one revelation, found alone).',
    creation_picks: [gearAsk("Navigator's Tools, 8 Candles, Ink, Ink Pen, 9 sheets of Parchment, Pouch, Tinderbox, Traveler's Clothes, and 11 GP.")],
    starting_kit: { gold: 11, items: [item("Navigator's Tools"), item('Candle', 8), item('Ink'), item('Ink Pen'), item('Parchment', 9), item('Pouch'), item('Tinderbox'), TRAVEL] },
  }),
  theme({
    id: 'sheltering_hands_ward', name: 'Ward of the Sheltering Hands', organization: 'sheltering_hands',
    origin_feat: 'arcane_safeguard', ability_score_increase: { wis: 2, con: 1 },
    identity: 'Somebody opened a door when you had nowhere to go. You have not forgotten how that felt.',
    description: 'Ill luck left you with nothing, and the Sheltering Hands took you in. They fed you, asked for nothing, and taught you the magic that keeps harm from other people. You know what it is to need a safe place, and how to make one.',
    signature_skill_1: 'Insight', signature_skill_2: 'Medicine', tool_proficiency: "Cook's Utensils",
    tags: ['protection', 'charity', 'abjuration', 'refuge'],
    divergence_notes: 'Was sheltered, and learned to shelter. Diverges from Acolyte (serves a faith) and Urchin (nobody opened the door).',
    creation_picks: [gearAsk("Cook's Utensils, Blanket, Healer's Kit, Lamp, 3 flasks of Oil, Tinderbox, Traveler's Clothes, Waterskin, and 40 GP.")],
    starting_kit: { gold: 40, items: [item("Cook's Utensils"), item('Blanket'), item("Healer's Kit"), item('Lamp'), item('Oil', 3), item('Tinderbox'), TRAVEL, item('Waterskin')] },
  }),
];

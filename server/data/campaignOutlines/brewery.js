/**
 * The brewery chapter, hand-outlined (A Most Potent Brew, Zach's copy).
 * Source: docs/pm/campaign-play-slice/BRIEF.md, "The brewery chapter (fixed
 * outline facts)" and nothing else. What the brief does not say is not here.
 *
 * Two halves:
 *   outline   what the skeleton roller may not roll (campaignBuilder/skeleton.js)
 *   facts     field values laid over the template pieces, by place / quest / person
 *
 * Builder calls, not from the one-shot:
 *   - The cellar's eight rats are two waves of four. Eight at once (200 XP) is
 *     twice the level-1 single-fight cap (100 XP); four is exactly the cap. The
 *     one-shot's own break stands: after the fifth death the rest flee.
 *   - Giant Inferno Spider has no bestiary entry. It is run as the giant spider
 *     (the closest: CR 1, AC 14). Nothing is invented for its fire.
 *   - The storeroom rat is a Rat; if the potion takes hold it becomes a Giant
 *     Rat. About a minute is ten rounds.
 *   - Glowkindle's job can be refused. The brewery itself is a sixth place: he
 *     has to stand somewhere, and the party has to have somewhere to return to.
 *   - The brewery stands on the Sword Coast, a mile or two outside a small town
 *     (Zach left the place to the builder, 2026-12-21). The town has no name,
 *     as in the one-shot; in -360 DR the coast's great cities are not there yet.
 *   - That town is on record as a place mentioned and no more (dm-worldbuilding,
 *     2026-12-22): it may be walked to, and its name and what it is known for are the
 *     DM's to say in play. "A mile or two" is counted as an hour on foot.
 *   - No side quests: the one-shot has one job, and a rolled one only repeats it.
 */
export const BREWERY = {
  key: 'brewery',
  title: 'A Most Potent Brew',
  description: 'A brewer pays for rats to be cleared from a beer cellar.',
  levelRange: { min: 1, max: 2 },
  // The year this adventure starts in (DR). Zach, 2026-12-21: retconned to
  // -360 DR, where play starts. Every new brewery campaign starts here.
  year: -360,
  // Where it is set. A build uses this unless it is given a region.
  region: 'The Sword Coast',
  startPlace: "Wizard's Tower Brewing Co.",
  outline: {
    chapters: {
      1: {
        counts: { places: 6, sideQuests: 0 },
        quests: [{ kind: 'main', refusable: true }],
        people: [{ role: 'patron', name: 'Glowkindle' }],
        places: [
          { type: 'other', name: "Wizard's Tower Brewing Co." },
          { type: 'dungeon', name: 'Beer Cellar' },
          { type: 'dungeon', name: 'Mosaic Corridor' },
          { type: 'dungeon', name: 'Well Room' },
          { type: 'dungeon', name: 'The Lab' },
          { type: 'dungeon', name: 'Storeroom' },
        ],
      },
    },
  },
  // Places the adventure speaks of and says no more about, by chapter.
  mentioned: {
    1: [{ name: 'The small town', size: 'small town', near: "Wizard's Tower Brewing Co.", hours: 1, description: 'A small town a mile or two from the brewery.' }],
  },
  facts: {
    1: {
      chapter: {
        title: 'A Most Potent Brew',
        summary: "Glowkindle of the Wizard's Tower Brewing Co. needs giant rats cleared from his beer cellar.",
        clock: {
          situation: "The rats hold the brewery's cellar, and the brewery suffers for every day they stay.",
          consequenceExit: 'The cellar was left to the rats for too long. The brewery gives it up, and the job with it.',
        },
      },
      quests: {
        main: {
          title: 'The Beer Cellar',
          place: 'Beer Cellar',
          beginning: 'Glowkindle offers 25 gold to each member of the party to clear the giant rats from his beer cellar.',
          middle: 'The rats are found in the cellar and dealt with.',
          end: 'The party returns to Glowkindle for its pay.',
          refusalBranch: '[template] Glowkindle looks elsewhere for help, and the rats keep the cellar.',
          goldEach: 25,
          contentTags: ['hunt'],
          resolution: [
            { kind: 'place_cleared', place: 'Beer Cellar' },
            { kind: 'at_place', place: "Wizard's Tower Brewing Co." },
          ],
          objectives: [{
            id: 'storeroom-rat', kind: 'alarm', place: 'Storeroom', deadlineRounds: 10, onLostBecomes: 'giant rat',
            description: 'Stop the rat in the storeroom before the potion of enlargement takes hold.',
          }],
          defeatOutcomes: ['death', 'driven_off'],
        },
      },
      people: {
        Glowkindle: {
          place: "Wizard's Tower Brewing Co.", race: 'Gnome', occupation: 'Brewer',
          publicFacts: ["A gnome brewer at the Wizard's Tower Brewing Co.", 'He pays 25 gold to each member of the party that clears his cellar.'],
        },
      },
      places: {
        "Wizard's Tower Brewing Co.": { description: "Glowkindle's brewery, above the cellar, a mile or two outside a small town.", features: ['Glowkindle, the owner, is here.'] },
        'Beer Cellar': {
          description: 'The cellar where the beer is kept. Giant rats ambush whoever comes down.',
          dangers: [{ monster: 'giant rat', count: 4, wave: 1 }, { monster: 'giant rat', count: 4, wave: 2 }],
          fleeAfterKills: 5,
          features: ['Beer stores.'],
        },
        'Mosaic Corridor': {
          description: 'A corridor with a mosaic and an elemental verse puzzle.',
          features: ['A verse about the elements is the puzzle.', 'A blade trap: a Dexterity saving throw, 1d10 damage.'],
        },
        'Well Room': {
          description: 'A room with a well.',
          dangers: [{ monster: 'giant centipede', count: 3 }],
          features: ['Silver plates worth about 50 gold.'],
        },
        'The Lab': {
          description: 'A laboratory where a Giant Inferno Spider lairs.',
          dangers: [{ monster: 'giant spider', count: 1 }],
          aliases: { 'giant spider': 'Giant Inferno Spider' },
          features: ['An undamaged spellbook holding Detect Magic, Identify and Arcane Lock.'],
        },
        Storeroom: {
          description: 'A storeroom where a rat has got into a potion of enlargement.',
          dangers: [{ monster: 'rat', count: 1 }],
          features: ['Two Potions of Healing, a Potion of Invisibility and a Potion of Vitality.'],
        },
      },
    },
  },
};

export const CAMPAIGN_OUTLINES = { [BREWERY.key]: BREWERY };

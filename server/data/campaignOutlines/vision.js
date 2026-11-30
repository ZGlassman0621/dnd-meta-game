/**
 * A chapter from the player's own words: the New Campaign form (description,
 * setting, tone, starting location) and the character's level. Nothing is fixed
 * but the level band, so the skeleton rolls everything and the planner writes it.
 *
 * One chapter: later ones are built from what happened in play (a later job).
 */
export const VISION_KEY = 'vision';

/** What the New Campaign page lists. */
export const VISION_CHOICE = {
  key: VISION_KEY,
  title: 'Your own adventure, from the description below',
  description: 'The local AI builds a first chapter from what you write.',
};

const MAX_VISION_CHARS = 1500;

export function visionOutline(campaign, character) {
  const level = Math.min(20, Math.max(1, Number(character?.level) || 1));
  const said = String(campaign?.description || '').replace(/\s+/g, ' ').trim().slice(0, MAX_VISION_CHARS);
  const where = campaign?.starting_location ? ` It starts at or near ${campaign.starting_location}.` : '';
  return {
    key: VISION_KEY,
    title: campaign?.name || 'A new adventure',
    levelRange: { min: level, max: Math.min(20, level + 1) },
    premise: `${said || `An adventure called "${campaign?.name || 'a new adventure'}" in ${campaign?.setting || 'the Forgotten Realms'}.`}${where}`,
  };
}

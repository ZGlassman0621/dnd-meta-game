/**
 * HOMEBREW: the level an heir begins at (heir-axes, Zach 2026-12-29, docs/pm/heir-axes/BRIEF.md).
 * The hero before them, moved by how old the heir is and how much fighting they have seen. The page and the server
 * both read this, so the level shown before the choice is the level given.
 *
 * `partyLevel` is the level the dead hero reached. The game stops at 20 today (`GAME_MAX_LEVEL`), so what changes
 * past level 25 is written and tested but cannot yet happen in play.
 */
export const GAME_MAX_LEVEL = 20;

export const HEIR_AGES = [
  { key: 'child', label: 'A child', offset: -5 },
  { key: 'teen', label: 'In their teens', offset: -2 },
  { key: 'young', label: 'Young', offset: -1 },
  { key: 'prime', label: 'In their prime', offset: 0 },
  { key: 'middle', label: 'Middle-aged', offset: -1 },
  { key: 'old', label: 'Old', offset: -3 },
];

export const HEIR_EXPERIENCE = [
  { key: 'green', label: 'Green: they have hardly fought', offset: -5 },
  { key: 'some', label: 'They have seen some fighting', offset: -2 },
  { key: 'seasoned', label: 'Seasoned', offset: 0 },
  { key: 'hardened', label: 'Hardened', offset: 2 },
  { key: 'legendary', label: 'Legendary', offset: 4 },
];

const CHILD_CAP = 3;

/** Past party level 25 the spread changes, a whole step at a time, and stops changing at 50. */
const past25 = (partyLevel) => Math.min(50, Math.max(25, partyLevel)) - 25;

function experienceOffset(experience, partyLevel) {
  const n = past25(partyLevel);
  if (experience === 'seasoned') return 0 - Math.floor((n * 4) / 25); // 0, down to -4 at 50
  if (experience === 'hardened') return 2 - Math.floor((n * 2) / 25); // +2, down to 0 at 50
  return HEIR_EXPERIENCE.find((e) => e.key === experience).offset;
}

function experienceCap(experience, partyLevel) {
  const n = past25(partyLevel);
  if (experience === 'green') return 5 + Math.floor(n / 5); // 5, one more each 5 levels, 10 at 50
  if (experience === 'some') return 10 + Math.floor((n * 2) / 5); // 10, one more each 2.5 levels, 20 at 50
  if (experience === 'legendary') return partyLevel + (partyLevel < 10 ? 2 : 4);
  return Infinity;
}

/** null when the age or the experience is not one of the lists'. */
export function heirLevel(partyLevel, age, experience, maxLevel = GAME_MAX_LEVEL) {
  const years = HEIR_AGES.find((a) => a.key === age);
  if (!years || !HEIR_EXPERIENCE.some((e) => e.key === experience)) return null;
  const party = Math.max(1, Math.floor(Number(partyLevel)) || 1);
  const level = Math.min(
    party + years.offset + experienceOffset(experience, party),
    experienceCap(experience, party),
    age === 'child' ? CHILD_CAP : Infinity,
    maxLevel - 1,
  );
  return Math.max(1, level);
}

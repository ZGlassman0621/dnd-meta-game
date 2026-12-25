/**
 * What an accomplishment is worth: the one table of difficulty by level.
 *
 * SOURCE: "XP Thresholds by Character Level" and "Encounter Multipliers", 2014 Dungeon Master's
 * Guide p. 82, read against the free 2014 Basic Rules chapter "Building Combat Encounters" on
 * 2026-12-24 (experience-systems-review): all eighty values match. The 2024 guide has three bands
 * (Low, Moderate, High) and other numbers; Zach's rulings name these four, so these are used.
 *
 * HOUSE RULES (Zach 2026-12-24, EQ1 and EQ8): the value of a band is paid to each character in
 * full for any accomplishment of that difficulty, fight or not, and is never divided.
 */
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Deadly'];

export const ENCOUNTER_XP_THRESHOLDS = {
  1: [25, 50, 75, 100], 2: [50, 100, 150, 200], 3: [75, 150, 225, 400],
  4: [125, 250, 375, 500], 5: [250, 500, 750, 1100], 6: [300, 600, 900, 1400],
  7: [350, 750, 1100, 1700], 8: [450, 900, 1400, 2100], 9: [550, 1100, 1600, 2400],
  10: [600, 1200, 1900, 2800], 11: [800, 1600, 2400, 3600], 12: [1000, 2000, 3000, 4500],
  13: [1100, 2200, 3400, 5100], 14: [1250, 2500, 3800, 5700], 15: [1400, 2800, 4300, 6400],
  16: [1600, 3200, 4800, 7200], 17: [2000, 3900, 5900, 8800], 18: [2100, 4200, 6300, 9500],
  19: [2400, 4900, 7300, 10900], 20: [2800, 5700, 8500, 12700],
};

const row = (level) => ENCOUNTER_XP_THRESHOLDS[Math.max(1, Math.min(20, Math.floor(Number(level)) || 1))];

/** What one character of this level earns for something this hard. Below Easy is worth nothing. */
export function benchmark(level, difficulty) {
  const i = DIFFICULTIES.indexOf(difficulty);
  return i < 0 ? 0 : row(level)[i];
}

/** The book's multipliers, with the step below a single monster and the one above fifteen. */
const MULTIPLIERS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
export function encounterMultiplier(monsters, partySize) {
  const n = monsters >= 15 ? 6 : monsters >= 11 ? 5 : monsters >= 7 ? 4 : monsters >= 3 ? 3 : monsters === 2 ? 2 : 1;
  return MULTIPLIERS[n + (partySize < 3 ? 1 : partySize >= 6 ? -1 : 0)];
}

/** How hard these monsters are for this party: a band, or null when it does not come up to Easy. */
export function fightDifficulty(monsterXps, partyLevels) {
  if (!monsterXps.length || !partyLevels.length) return null;
  const weight = monsterXps.reduce((n, x) => n + Number(x || 0), 0) * encounterMultiplier(monsterXps.length, partyLevels.length);
  const bars = DIFFICULTIES.map((_, i) => partyLevels.reduce((n, l) => n + row(l)[i], 0));
  return [...DIFFICULTIES].reverse().find((_, i) => weight >= bars[bars.length - 1 - i]) || null;
}

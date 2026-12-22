/** Total XP at which each level begins (2024 PHB), index 0 = level 1. */
const LEVEL_XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000]

/**
 * What the sheet's Experience block shows. Read from the level, not from the
 * stored experience_to_next_level: that column was 0 on created characters and
 * holds a per-level amount after a session (audit C1).
 * `target` is null at level 20, where there is no next level.
 */
export function xpProgress(level, experience) {
  const xp = Math.max(0, Number(experience) || 0)
  const target = LEVEL_XP[Math.max(1, Number(level) || 1)] ?? null
  return { xp, target, percent: target ? Math.min(100, Math.floor((xp / target) * 100)) : 100 }
}

/**
 * Manual ability-score typing (creator-polish item 8). The 3–18 range is
 * unchanged; what changed is WHEN it is enforced. Clamping on every
 * keystroke turned "1" into 3 and then "11" into 18 — a player could
 * not type a two-digit number. Now:
 *   - while typing, a value already inside 3–18 is accepted at once
 *     (so the totals stay live); anything else is left alone;
 *   - when the player leaves the field (blur), the entry settles:
 *     blank stays blank, anything else is clamped into 3–18.
 */
export const MANUAL_SCORE_MIN = 3
export const MANUAL_SCORE_MAX = 18

/** The score to apply WHILE typing, or null to leave the stored score as is. */
export function liveManualScore(text) {
  if (text === '' || text == null) return null
  const v = Number(text)
  return Number.isInteger(v) && v >= MANUAL_SCORE_MIN && v <= MANUAL_SCORE_MAX ? v : null
}

/** The score a typed entry settles to on blur: '' (cleared) or an integer 3–18. */
export function settledManualScore(text) {
  if (text === '' || text == null) return ''
  const v = Number(text)
  if (!Number.isFinite(v)) return ''
  return Math.min(MANUAL_SCORE_MAX, Math.max(MANUAL_SCORE_MIN, Math.round(v)))
}

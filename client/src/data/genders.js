/**
 * The genders a character can be, for every gender dropdown and every place
 * one is shown (characters, companions, NPCs).
 */
export const GENDERS = ['Male', 'Female', 'Non-Binary']

const bare = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '')

/**
 * A saved value in the list's spelling ('female' -> 'Female', 'Non-binary' ->
 * 'Non-Binary'). A value from before the list that matches none of the three
 * comes back as it was saved, so nothing a player typed is lost.
 */
export function normalizeGender(value) {
  const text = String(value || '').trim()
  return GENDERS.find(g => bare(g) === bare(text)) || text
}

/** The three options, plus the saved value when it is none of them. */
export function genderOptions(current) {
  const value = normalizeGender(current)
  return value && !GENDERS.includes(value) ? [...GENDERS, value] : GENDERS
}

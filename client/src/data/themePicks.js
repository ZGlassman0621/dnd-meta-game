/**
 * What a theme with a trade and a kit of its own asks and gives (arcana-backgrounds).
 * The theme's data (server/data/themes.js) says it; the creator and the server both work
 * it out here, so what the page promises is what the character gets.
 *
 *   creation_picks    the questions: { key, label, help, options } or { key, label, help, name: true }
 *                     `fact` is what the sheet and the DM call the answer afterwards.
 *                     `needs`: asked only once another answer is this. `withFeat`: only while the
 *                     theme's origin feat is theirs. `gear`: about starting things, so never asked
 *                     of a finished character, whose belongings are left alone.
 *   tool_proficiency  the tool it teaches; none when the 'tool' pick names it
 *   starting_kit      { items: [{ name, quantity, note } | { pick, names }], gold }
 *   starting_coin     the gold pieces taken instead
 *
 * The answers are { key: value }, kept in character_themes.path_data.
 */
export const NAME_MAX = 60

const text = (v) => (typeof v === 'string' ? v.trim() : '')

/** The questions still worth asking, with these answers given. */
export function themeAsks(theme, picks = {}, { finished = false, forgoFeat = false } = {}) {
  return (theme?.creation_picks || []).filter((ask) => {
    if (finished && ask.gear) return false
    if (forgoFeat && ask.withFeat) return false
    return Object.entries(ask.needs || {}).every(([key, value]) => text(picks?.[key]) === value)
  })
}

/** What is missing or not on the list: [{ key, label, why }], why being 'missing', 'unknown' or 'long'. */
export function themePickProblems(theme, picks = {}, opts = {}) {
  const out = []
  for (const ask of themeAsks(theme, picks, opts)) {
    const answer = text(picks?.[ask.key])
    if (!answer) out.push({ key: ask.key, label: ask.label, why: 'missing' })
    else if (ask.name && answer.length > NAME_MAX) out.push({ key: ask.key, label: ask.label, why: 'long' })
    else if (!ask.name && !ask.options.some((o) => o.value === answer)) out.push({ key: ask.key, label: ask.label, why: 'unknown' })
  }
  return out
}

/** Only the answers that are still asked for, trimmed: what is kept on the character. */
export function keptPicks(theme, picks = {}, opts = {}) {
  return Object.fromEntries(themeAsks(theme, picks, opts).map((ask) => [ask.key, text(picks?.[ask.key])]).filter(([, v]) => v))
}

/** Two lists of things as one, the same thing counted together. */
export function withGear(items, more) {
  const out = items.map((i) => ({ ...i }))
  for (const thing of more) {
    const same = out.find((i) => i.name.toLowerCase() === thing.name.toLowerCase())
    if (same) same.quantity = (Number(same.quantity) || 1) + thing.quantity
    else out.push({ ...thing })
  }
  return out
}

/** The tool this past taught, or null. */
export function themeTool(theme, picks = {}) {
  if (theme?.tool_proficiency) return theme.tool_proficiency
  const ask = (theme?.creation_picks || []).find((a) => a.key === 'tool')
  const answer = text(picks?.tool)
  return ask?.options.some((o) => o.value === answer) ? answer : null
}

/** What they set out with from this past: { items: [{ name, quantity, note }], gold }. Null until it is chosen. */
export function themeGear(theme, picks = {}) {
  const choice = text(picks?.gear)
  if (!theme?.starting_kit || !choice) return null
  if (choice === 'coin') return { items: [], gold: theme.starting_coin }
  if (choice !== 'kit') return null
  const items = theme.starting_kit.items.map((i) => {
    if (!i.pick) return i
    const answer = text(picks?.[i.pick])
    return { name: i.names?.[answer] || answer, quantity: 1 }
  }).filter((i) => i.name)
  return { items, gold: theme.starting_kit.gold }
}

/** Those things in words: "Dagger, Arrows (20), Candle ×8". */
export const gearWords = (items) => (items || []).map((i) => `${i.name}${i.note ? ` (${i.note})` : ''}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`).join(', ')

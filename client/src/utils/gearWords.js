/** What a thing in the pack is called and what may be said of it. Unknown things go by their look alone. */
const BREAKS_AT = 3
const DULLS_AT = 5
const PERK = { dragonfire: 'dragonfire', temple: 'blessed, counts as silvered', storm: 'storm-tempered' }

export function gearWords(item) {
  const thing = typeof item === 'string' ? { name: item } : item || {}
  const unknown = thing.identified === false
  const tags = []
  if (unknown) tags.push('unidentified')
  const notches = Number(thing.notches) || 0
  // An unknown thing's notches are shown as a count: how many it can take would say it is magic, which is known already.
  const limit = thing.magic || unknown ? DULLS_AT : BREAKS_AT
  if (notches >= limit) tags.push(limit === DULLS_AT ? 'dulled, needs mending' : 'broken, needs a smith')
  else if (notches) tags.push(`${notches} of ${limit} notches${notches >= 2 ? ', damaged' : ''}`)
  if (!unknown && thing.plus && !/\+\d/.test(thing.name || '')) tags.push(`+${thing.plus}`)
  if (!unknown) for (const p of thing.perks || []) if (PERK[p]) tags.push(PERK[p])
  if (thing.battered) tags.push('battered')
  if (thing.owner && thing.owner !== 'player') tags.push(`belongs to ${thing.owner}`)
  // The pack keeps an unknown thing by its look; one from anywhere else is not named.
  return { name: unknown && thing.loot_id == null ? 'Something unidentified' : thing.name || '', unknown, tags, story: unknown ? '' : thing.story || '' }
}

/** Copper as "3 gp, 4 sp". */
export function coinText(cp) {
  const n = Math.max(0, Number(cp) || 0)
  return [[Math.floor(n / 100), 'gp'], [Math.floor((n % 100) / 10), 'sp'], [n % 10, 'cp']].filter(([a]) => a).map(([a, u]) => `${a} ${u}`).join(', ') || '0 gp'
}

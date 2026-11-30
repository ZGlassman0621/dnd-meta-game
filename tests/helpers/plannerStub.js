/**
 * A planner that always answers the schema it was given, with words nobody else
 * has used (so no two answers look alike). For tests of chapter builds.
 *
 *   const { ask, requests } = stubAsk()
 *   await advanceChapter(id, { fill: (job) => fillChapter({ ...job, ask }) })
 */
let counter = 0

function word() {
  let n = ++counter * 7919
  let s = 'q'
  for (let i = 0; i < 5; i++) { s += 'bcdfghjkmn'[n % 10] + 'aiou'[n % 4]; n = Math.floor(n / 7) + 13 * i }
  return `${s}${'abcdefghij'[counter % 10]}${'klmnopqrst'[Math.floor(counter / 10) % 10]}${'bdfhjlnprt'[Math.floor(counter / 100) % 10]}`
}

export function answer(schema, key = '') {
  if (schema.enum) return schema.enum[0]
  if (schema.type === 'integer') return schema.minimum ?? 1
  if (schema.type === 'array') return Array.from({ length: schema.minItems || 0 }, () => answer(schema.items, key))
  if (schema.type === 'object') return Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, answer(v, k.startsWith('about ') ? k : key)]))
  const about = key.startsWith('about ') && key !== 'about themself' ? `${key.slice(6)} ` : ''
  return `${about}${word()} ${word()}.`
}

/** `edit(value, request, n)` may change the nth reply; a string replaces its text. */
export function stubAsk(edit = () => undefined) {
  const requests = []
  const ask = async (request) => {
    requests.push(request)
    const value = answer(request.schema)
    const changed = edit(value, request, requests.length)
    return { text: typeof changed === 'string' ? changed : JSON.stringify(changed ?? value), ms: 5, promptTokens: 10, outputTokens: 20, stop: 'stop' }
  }
  return { ask, requests }
}

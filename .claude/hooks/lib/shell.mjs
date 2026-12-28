// Shared helpers for the safety hooks: a small command reader that covers the
// Bash and PowerShell forms the hooks care about. It is not a shell. It cannot
// expand variables or follow a script into the files it opens.

import { readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Split a command line into segments: { words, redirects, heredoc, piped }.
 * `piped` is true when the segment reads the previous segment's output.
 */
export function parse(command) {
  const segments = []
  const nested = [] // $( ... ) found inside double quotes
  const heredocs = [] // waiting for their body, which starts after this line
  let seg = fresh(false)
  let word = null
  let redirect = null
  const s = String(command).replace(/\r\n/g, '\n')
  let i = 0

  function fresh(piped) {
    return { words: [], redirects: [], heredoc: null, piped }
  }
  function add(text) {
    word = (word ?? '') + text
  }
  function endWord() {
    if (word === null) return
    if (redirect) {
      seg.redirects.push(word)
      redirect = null
    } else seg.words.push(word)
    word = null
  }
  function endSegment(piped = false) {
    endWord()
    redirect = null
    if (seg.words.length || seg.redirects.length || seg.heredoc) {
      segments.push(seg)
      seg = fresh(piped)
    } else seg.piped = seg.piped || piped
  }

  while (i < s.length) {
    const c = s[i]
    const next = s[i + 1]

    // PowerShell here-string: @' ... '@  or  @" ... "@
    if (c === '@' && (next === "'" || next === '"') && s[i + 2] === '\n') {
      const end = s.indexOf(`\n${next}@`, i + 2)
      const stop = end === -1 ? s.length : end
      add(s.slice(i + 3, stop))
      i = stop + 3
      continue
    }
    if (c === "'") {
      const end = s.indexOf("'", i + 1)
      const stop = end === -1 ? s.length : end
      add(s.slice(i + 1, stop))
      i = stop + 1
      continue
    }
    if (c === '"') {
      let j = i + 1
      let text = ''
      while (j < s.length && s[j] !== '"') {
        if (s[j] === '\\' && (s[j + 1] === '"' || s[j + 1] === '\\')) {
          text += s[j + 1]
          j += 2
        } else text += s[j++]
      }
      for (const m of text.matchAll(/\$\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) nested.push(m[1])
      add(text)
      i = j + 1
      continue
    }
    if ((c === '\\' || c === '`') && next === '\n') {
      endWord()
      i += 2
      continue
    }
    if (c === '\\' && next && ' "\';|&()<>'.includes(next)) {
      add(next)
      i += 2
      continue
    }
    if (c === '#' && word === null) {
      while (i < s.length && s[i] !== '\n') i++
      continue
    }
    if (c === '<' && next === '<' && s[i + 2] !== '<') {
      const m = /^<<-?\s*(['"]?)([A-Za-z_]\w*)\1/.exec(s.slice(i))
      if (m) {
        endWord()
        heredocs.push({ seg, tag: m[2] })
        i += m[0].length
        continue
      }
    }
    if (c === '>' || (c === '&' && next === '>')) {
      if (word !== null && /^(\d|\*)$/.test(word)) word = null
      endWord()
      i += c === '&' ? 2 : 1
      if (s[i] === '>') i++
      if (s[i] === '&' && /\d/.test(s[i + 1] ?? '')) {
        i += 2
        continue
      }
      redirect = true
      continue
    }
    if (c === '<') {
      endWord()
      i++
      continue
    }
    if (c === '\n') {
      endSegment()
      i++
      while (heredocs.length) {
        const { seg: owner, tag } = heredocs.shift()
        const body = []
        while (i < s.length) {
          const end = s.indexOf('\n', i)
          const line = s.slice(i, end === -1 ? s.length : end)
          i = end === -1 ? s.length : end + 1
          if (line.trim() === tag) break
          body.push(line)
        }
        owner.heredoc = body.join('\n')
        if (!segments.includes(owner)) segments.push(owner)
      }
      continue
    }
    if (c === '|' && next !== '|') {
      endSegment(true)
      i++
      continue
    }
    if (c === ';' || c === '&' || c === '|' || c === '(' || c === ')' || c === '`') {
      if (c === '(' && word !== null && word.endsWith('$')) word = word.slice(0, -1) || null
      endSegment()
      i += (c === '&' && next === '&') || (c === '|' && next === '|') ? 2 : 1
      continue
    }
    if (c === '{' && word !== null && word.endsWith('$')) {
      const end = s.indexOf('}', i)
      const stop = end === -1 ? s.length : end + 1
      add(s.slice(i, stop))
      i = stop
      continue
    }
    if ((c === '{' && word === null && /\s|^$/.test(next ?? '')) || (c === '}' && word === null)) {
      endSegment()
      i++
      continue
    }
    if (c === ' ' || c === '\t') {
      endWord()
      i++
      continue
    }
    add(c)
    i++
  }
  endSegment()
  for (const inner of nested) segments.push(...parse(inner))
  return segments
}

export const slash = (p) => String(p).replace(/\\/g, '/')

/** Git Bash writes D:\x as /d/x. */
export function toNative(p) {
  return slash(p).replace(/^\/([a-zA-Z])(\/|$)/, (_, drive) => `${drive.toUpperCase()}:/`)
}

export function resolveFrom(cwd, p) {
  return slash(path.resolve(toNative(cwd), toNative(p)))
}

export const programName = (word) =>
  slash(word).split('/').pop().toLowerCase().replace(/\.(exe|cmd|ps1|bat)$/, '')

const WRAPPERS = new Set([
  'env', 'time', 'timeout', 'nohup', 'sudo', 'command', 'exec', 'nice', 'stdbuf', 'xargs',
  'npx', 'then', 'do', 'else', 'elif', 'if', 'while', '!', 'winpty',
])

/** Strip assignments and wrappers to find what a segment actually runs. */
export function unwrap(words) {
  const assigns = {}
  let i = 0
  let viaXargs = false
  while (i < words.length) {
    const w = words[i]
    const assign = /^([A-Za-z_]\w*)=(.*)$/s.exec(w)
    if (assign) {
      assigns[assign[1]] = assign[2]
      i++
      continue
    }
    const name = programName(w)
    if (!WRAPPERS.has(name)) break
    viaXargs = viaXargs || name === 'xargs'
    i++
    while (i < words.length && (words[i].startsWith('-') || /^\d+(\.\d+)?[smh]?$/.test(words[i]))) i++
  }
  let program = words[i] ?? ''
  let args = words.slice(i + 1)
  if (programName(program) === 'start-process') {
    const flat = args.filter((a) => !/^-(filepath|argumentlist|args)$/i.test(a))
    program = flat.find((a) => !a.startsWith('-')) ?? ''
    args = flat.slice(flat.indexOf(program) + 1).flatMap((a) => a.split(/[,\s]+/)).filter(Boolean)
  }
  return { assigns, program, name: programName(program), args, viaXargs }
}

/** If a segment hands a string to another shell, return that string. */
export function nestedCommand({ name, args }, heredoc) {
  const after = (re) => {
    const at = args.findIndex((a) => re.test(a))
    return at === -1 ? null : args.slice(at + 1).join(' ')
  }
  if (['bash', 'sh', 'zsh', 'dash'].includes(name)) return after(/^-[a-z]*c$/) ?? heredoc
  if (['powershell', 'pwsh'].includes(name)) return after(/^-(c|command)$/i) ?? heredoc
  if (name === 'cmd') return after(/^\/\/?[ck]$/i)
  if (['eval', 'invoke-expression', 'iex'].includes(name)) return args.join(' ')
  return null
}

export const RUNTIMES = new Set(['node', 'nodejs', 'bun', 'deno', 'tsx', 'ts-node', 'nodemon'])

/** Track `cd` so relative paths resolve the way the command would see them. */
export function followCd(cwd, { name, args }) {
  if (!['cd', 'pushd', 'set-location', 'sl', 'chdir'].includes(name)) return cwd
  const target = args.find((a) => !a.startsWith('-') && !/^\/d$/i.test(a))
  if (!target || /[$%*?]/.test(target)) return cwd
  return resolveFrom(cwd, target)
}

export function readInput() {
  return JSON.parse(readFileSync(0, 'utf8'))
}

/** PreToolUse refusal: exit 2 blocks the call and shows the reason. */
export function refuse(reason) {
  process.stderr.write(`${reason}\n`)
  process.exit(2)
}

/** A guard that crashes must not wave the command through. */
export function guard(name, check) {
  try {
    const reason = check(readInput())
    if (reason) refuse(reason)
    process.exit(0)
  } catch (error) {
    refuse(`Blocked: the ${name} safety hook failed (${error.message}). Stop and report this.`)
  }
}

#!/usr/bin/env node
// PreToolUse (Bash, PowerShell, Monitor): refuse to run a test file or a
// database-writing script unless the database is clearly a throwaway.
// Why: server/database.js falls back to the real local.db. On 2026-12-22 bare
// test runs wrote into it and lost records.

// Fail closed, even if the helper cannot load: a plain crash (exit 1) would let
// the command through. Exit 2 refuses it.
let lib
try {
  lib = await import('./lib/shell.mjs')
} catch (error) {
  process.stderr.write(`Blocked: the bare-test safety hook could not load (${error.message}). Stop and report this.\n`)
  process.exit(2)
}
const { parse, unwrap, nestedCommand, followCd, resolveFrom, slash, guard, RUNTIMES } = lib

const HOW = `Run suites with:  npm test            (all)
                  npm test <name>     (one file)
                  node server/scripts/run-tests.js <name>
Each makes its own throwaway database. To run a file any other way, set the database to a temp file in the same command:
  TURSO_DATABASE_URL="file:$TEMP/throwaway.db" node tests/<file>            (Bash)
  $env:TURSO_DATABASE_URL="file:$env:TEMP/throwaway.db"; node tests/<file>  (PowerShell)`

// Open local.db by name, or push it to the cloud. No environment setting helps.
const ALWAYS = new Set(['clean-test-data.js', 'migrate-to-turso.js'])
// Write to whatever database the environment selects. Value = flag that makes
// them write; null means every run writes.
const NEEDS_THROWAWAY = new Map([
  ['diag-fk.mjs', null],
  ['purge-gameplay-state.js', '--apply'],
  ['backfill-character-campaign-id.js', '--apply'],
  ['normalize-npc-death-canon-category.js', '--apply'],
])

const TEST_PATH = /(^|\/)tests?\/.*\.(m|c)?js$|\.test\.(m|c)?js$/i
const DB_CODE = /database\.js|server\/(services|routes|index|migrationRunner)|(^|[./'"])tests\/|\.test\.(m|c)?js|initDatabase|runMigrations/i
const VALUE_FLAGS = new Set(['--import', '--require', '-r', '--loader', '--env-file', '--test-reporter', '--test-name-pattern'])

export function isThrowaway(url) {
  if (!url) return false
  const value = slash(url).trim()
  if (value === ':memory:' || value === 'file::memory:') return true
  if (!value.startsWith('file:') || value.includes('..') || /local\.db/i.test(value)) return false
  return /\/(tmp|temp)\/|scratchpad|\.test-tmp\/|\$\{?(env:)?(TMPDIR|TEMP|TMP)\}?\//i.test(value)
}

function refusal(what) {
  return `Blocked: ${what} would run against the real database.\n${HOW}`
}

function inspect(command, startCwd, inherited) {
  let cwd = startCwd
  const env = { ...inherited }
  const segments = parse(command)

  for (let index = 0; index < segments.length; index++) {
    const seg = segments[index]
    const { words } = seg

    // $env:NAME = value   /   export NAME=value   /   unset NAME
    const ps = /^\$env:(\w+)(?:=(.*))?$/is.exec(words[0] ?? '')
    if (ps) {
      env[ps[1].toUpperCase()] = ps[2] ?? (words[1] === '=' ? words[2] : words[1]?.replace(/^=/, ''))
      continue
    }
    if (words[0] === 'export') {
      for (const w of words.slice(1)) {
        const m = /^(\w+)=(.*)$/s.exec(w)
        if (m) env[m[1]] = m[2]
      }
      continue
    }
    if (words[0] === 'unset') {
      for (const w of words.slice(1)) delete env[w]
      continue
    }

    const run = unwrap(words)
    cwd = followCd(cwd, run)
    const db = run.assigns.TURSO_DATABASE_URL ?? env.TURSO_DATABASE_URL
    const safe = isThrowaway(db)

    const inner = nestedCommand(run, seg.heredoc)
    if (inner) {
      const found = inspect(inner, cwd, { ...env, ...run.assigns })
      if (found) return found
      continue
    }

    if (run.name === 'npm' && run.args.includes('migrate-to-cloud')) return refusal('npm run migrate-to-cloud')

    // A test file or guarded script executed directly, without naming node.
    const direct = run.program && TEST_PATH.test(resolveFrom(cwd, run.program))
    if (direct && !safe) return refusal(`running ${run.program}`)

    // find tests -exec node {} \;
    const execAt = words.findIndex((w) => w === '-exec' || w === '-execdir')
    const execRuntime = execAt !== -1 && RUNTIMES.has(unwrap(words.slice(execAt + 1)).name)

    if (!RUNTIMES.has(run.name) && !execRuntime) continue

    const { args } = run
    if (args.includes('--check') || args.includes('-c')) continue // syntax check only

    const evalAt = args.findIndex((a) => /^(-e|-p|-pe|--eval|--print|eval)$/.test(a))
    const scripts = []
    for (let i = 0; i < args.length; i++) {
      if (i === evalAt) break
      if (VALUE_FLAGS.has(args[i])) i++
      else if (!args[i].startsWith('-') && args[i] !== 'run') scripts.push(args[i])
    }

    // Code given inline, on stdin, or piped in.
    let code = null
    if (evalAt !== -1) code = args.slice(evalAt + 1).join(' ')
    else if (!scripts.length) {
      code = seg.heredoc ?? (seg.piped ? segments[index - 1]?.words.join(' ') : null)
    }
    if (code !== null && code !== undefined) {
      const sets = /TURSO_DATABASE_URL\s*=\s*[`'"](file:[^`'"]+)/.exec(code)
      if (DB_CODE.test(slash(code)) && !safe && !isThrowaway(sets?.[1])) {
        return refusal('inline code that loads server or test modules')
      }
      continue
    }

    if (args.includes('--test') && !scripts.length && !safe) return refusal('node --test')

    // node $f, node tests/*.js, xargs node: the file is unknown here.
    const unknown = execRuntime || run.viaXargs || scripts.some((a) => /[$*?{]/.test(a))
    if (unknown && /tests?\b|\.test\./i.test(command) && !safe) {
      return refusal('running test files through a loop, glob or variable')
    }

    const script = scripts[0]
    if (script) {
      const file = slash(script).split('/').pop()
      if (ALWAYS.has(file)) {
        return `Blocked: ${file} writes to the real database whatever the environment says. If it really must run, stop and ask Zach to run it.`
      }
      if (NEEDS_THROWAWAY.has(file)) {
        const flag = NEEDS_THROWAWAY.get(file)
        if ((flag === null || args.includes(flag)) && !safe) return refusal(file)
      }
    }
    if (!safe) {
      const test = scripts.find((a) => TEST_PATH.test(resolveFrom(cwd, a)) || /(^|\/)tests\/?$/.test(slash(a)))
      if (test) return refusal(`node ${test}`)
    }
  }
  return null
}

guard('bare-test', (input) =>
  inspect(input.tool_input?.command ?? '', input.cwd || process.cwd(), {}))

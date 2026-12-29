#!/usr/bin/env node
// PreToolUse (Edit, Write, NotebookEdit, Bash, PowerShell, Monitor): refuse to
// write, move or delete local.db and .env. Reading them, and copying FROM them,
// stays allowed. This is a guardrail: a script that opens one of these files by
// itself is not visible from the command line.

import { existsSync, readdirSync, statSync } from 'node:fs'

// Fail closed, even if the helper cannot load: a plain crash (exit 1) would let
// the command through. Exit 2 refuses it.
let lib
try {
  lib = await import('./lib/shell.mjs')
} catch (error) {
  process.stderr.write(`Blocked: the file-protection safety hook could not load (${error.message}). Stop and report this.\n`)
  process.exit(2)
}
const { parse, unwrap, nestedCommand, followCd, resolveFrom, slash, guard, RUNTIMES } = lib

const PROTECTED = /^(local\.db(-wal|-shm|-journal)?|\.env(\.local|\..+\.local)?)$/i
const NAMES = ['local.db', 'local.db-wal', 'local.db-shm', 'local.db-journal', '.env', '.env.local']
const MENTION = /(^|[^\w.-])(local\.db(-wal|-shm|-journal)?|\.env(\.local)?)(?![\w.-])/i

const DELETE = new Set(['rm', 'rmdir', 'rd', 'del', 'erase', 'remove-item', 'ri', 'unlink', 'shred', 'truncate', 'clear-content', 'clc'])
const MOVE = new Set(['mv', 'move', 'move-item', 'mi', 'ren', 'rename', 'rename-item', 'rni'])
const COPY = new Set(['cp', 'copy', 'copy-item', 'cpi', 'install', 'rsync', 'scp', 'ln', 'xcopy'])
const WRITE = new Set(['tee', 'tee-object', 'set-content', 'sc', 'add-content', 'ac', 'out-file', 'new-item', 'ni', 'export-csv'])
const CODE_WRITES = /writeFile|appendFile|unlink|rmSync|\brm\(|rename|copyFile|createWriteStream|truncate|createClient|\b(DELETE|INSERT|UPDATE|DROP)\b|open\([^)]*['"][wa]|os\.remove|shutil\.|write_(text|bytes)/

const baseName = (p) => slash(p).replace(/\/+$/, '').split('/').pop()
const isGlob = (p) => /[*?[]/.test(p)
const isDir = (p) => existsSync(p) && statSync(p).isDirectory()

function globRegex(glob) {
  const body = glob.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\[(?![^\]]*\])/g, '\\[').replace(/\*/g, '.*').replace(/\?/g, '.')
  return new RegExp(`^${body}$`, 'i')
}

/** Protected files inside a folder, looking a few levels down. */
function inside(dir, depth = 3) {
  if (!isDir(dir)) return null
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (PROTECTED.test(entry.name)) return `${dir}/${entry.name}`
    if (entry.isDirectory() && depth > 0 && !['node_modules', '.git'].includes(entry.name)) {
      const found = inside(`${dir}/${entry.name}`, depth - 1)
      if (found) return found
    }
  }
  return null
}

/** Does this argument name a protected file, directly or through a wildcard? */
function hit(cwd, arg) {
  if (!arg) return null
  const name = baseName(arg)
  if (PROTECTED.test(name)) return arg
  if (isGlob(name)) {
    const dir = resolveFrom(cwd, slash(arg).slice(0, -name.length) || '.')
    const re = globRegex(name)
    const found = NAMES.find((n) => re.test(n) && existsSync(`${dir}/${n}`) && (n.startsWith('.') ? name.startsWith('.') || name === '*' : true))
    if (found) return `${arg} (includes ${found})`
  }
  return null
}

/** Same, and also a folder that holds one (for delete and move). */
function hitTree(cwd, arg) {
  const direct = hit(cwd, arg)
  if (direct) return direct
  if (!arg || isGlob(arg)) return null
  const found = inside(resolveFrom(cwd, arg))
  return found ? `${arg} (holds ${baseName(found)})` : null
}

// Positional arguments, with PowerShell comma lists split apart.
function positionals(args) {
  return args
    .filter((a) => !a.startsWith('-') && !/^\/[a-z]$/i.test(a))
    .flatMap((a) => a.split(',')).filter(Boolean)
}

function valueOf(args, re) {
  const at = args.findIndex((a) => re.test(a))
  return at === -1 ? null : args[at + 1]
}

function refusal(what) {
  return `Blocked: this would write, move or delete ${what}. local.db is the real game database and .env holds Zach's settings. Reading them and copying from them is allowed. If the job needs a change there, stop and report it; Zach makes that change himself.`
}

function copyTargets(cwd, args) {
  const named = valueOf(args, /^(-destination|-dest|-t|--target-directory)$/i)
  const all = positionals(args)
  const dest = named ?? all[all.length - 1]
  if (!dest) return []
  const sources = all.filter((a) => a !== dest)
  if (isDir(resolveFrom(cwd, dest))) return sources.map((src) => `${slash(dest)}/${baseName(src)}`)
  return [dest]
}

function inspect(command, startCwd) {
  let cwd = startCwd
  const segments = parse(command)

  if (/\[(System\.)?IO\.(File|Directory)\]::(Write|Append|Delete|Move|Copy|Create|Open|Replace)/i.test(command) && MENTION.test(command)) {
    return refusal('local.db or .env')
  }

  for (let index = 0; index < segments.length; index++) {
    const seg = segments[index]
    for (const target of seg.redirects) {
      const found = hit(cwd, target)
      if (found) return refusal(found)
    }

    const run = unwrap(seg.words)
    const { name, args } = run
    cwd = followCd(cwd, run)

    const inner = nestedCommand(run, seg.heredoc)
    if (inner) {
      const found = inspect(inner, cwd)
      if (found) return found
      continue
    }

    const assigned = run.assigns.TURSO_DATABASE_URL ?? /TURSO_DATABASE_URL=(\S+)/i.exec(seg.words.join(' '))?.[1]
    if (assigned && /local\.db/i.test(assigned)) return refusal('local.db (the database was pointed at it)')

    // Get-ChildItem *.db | Remove-Item   /   echo local.db | xargs rm
    if ((DELETE.has(name) || MOVE.has(name)) && (seg.piped || run.viaXargs)) {
      for (let back = index - 1; back >= 0; back--) {
        const found = segments[back].words.slice(1).map((w) => hit(cwd, w)).find(Boolean)
        if (found) return refusal(found)
        if (!segments[back].piped) break
      }
    }

    let targets = []
    let tree = false
    if (DELETE.has(name)) {
      targets = positionals(args)
      tree = args.some((a) => /^-[a-z]*r|^-recurse|^--recursive|^\/s$/i.test(a))
    } else if (MOVE.has(name)) {
      targets = positionals(args)
      const dest = targets[targets.length - 1]
      // Moving a harmless file into a folder is fine; check what it becomes.
      if (targets.length > 1 && isDir(resolveFrom(cwd, dest))) {
        const sources = targets.slice(0, -1)
        targets = [...sources, ...sources.map((s) => `${slash(dest)}/${baseName(s)}`)]
      }
      tree = true
    } else if (COPY.has(name)) {
      targets = copyTargets(cwd, args)
    } else if (name === 'robocopy') {
      targets = positionals(args)
      tree = args.some((a) => /^\/(mir|purge|mov|move)$/i.test(a))
    } else if (WRITE.has(name)) {
      const named = valueOf(args, /^-(path|filepath|literalpath)$/i)
      const child = valueOf(args, /^-name$/i)
      targets = named ? [named] : positionals(args).slice(0, name === 'tee' ? undefined : 1)
      if (child) targets = [...targets, child]
    } else if ((name === 'sed' || name === 'perl') && args.some((a) => /^-[a-z]*i/.test(a) || a.startsWith('--in-place'))) {
      targets = positionals(args)
    } else if (name === 'dd') {
      targets = args.filter((a) => a.startsWith('of=')).map((a) => a.slice(3))
    } else if (name === 'curl') {
      targets = [valueOf(args, /^(-o|--output)$/)]
    } else if (name === 'wget') {
      targets = [valueOf(args, /^(-O|--output-document)$/)]
    } else if (name === 'invoke-webrequest' || name === 'iwr') {
      targets = [valueOf(args, /^-outfile$/i)]
    } else if (name === 'sqlite3' && !args.includes('-readonly')) {
      targets = positionals(args).slice(0, 1)
    } else if (name === 'git') {
      const sub = args.find((a) => !a.startsWith('-'))
      if (sub === 'clean' && args.some((a) => /^-[a-z]*x/i.test(a)) && !args.some((a) => /^-[a-z]*n|^--dry-run/.test(a))) {
        return refusal('ignored files (git clean -x removes local.db and .env)')
      }
      if (['checkout', 'restore', 'rm', 'mv'].includes(sub)) targets = positionals(args).slice(1)
    } else if (name === 'find' && (args.includes('-delete') || args.some((a, i) => /^-exec/.test(a) && DELETE.has(args[i + 1])))) {
      const pattern = valueOf(args, /^-i?name$/)
      if (pattern) {
        const re = globRegex(pattern)
        const found = NAMES.find((n) => re.test(n))
        if (found && inside(resolveFrom(cwd, args[0] || '.'))) return refusal(found)
      } else {
        targets = [args[0] || '.']
        tree = true
      }
    }

    for (const target of targets) {
      const found = tree ? hitTree(cwd, target) : hit(cwd, target)
      if (found) return refusal(found)
    }

    if (RUNTIMES.has(name) || /^(python3?|py)$/.test(name)) {
      const evalAt = args.findIndex((a) => /^(-e|-p|-c|--eval|--print)$/.test(a))
      const code = evalAt !== -1 ? args.slice(evalAt + 1).join(' ') : seg.heredoc
      if (code && MENTION.test(code) && CODE_WRITES.test(code)) return refusal('local.db or .env from inline code')
    }
  }
  return null
}

guard('file-protection', (input) => {
  const tool = input.tool_input ?? {}
  const file = tool.file_path ?? tool.notebook_path
  if (file) return PROTECTED.test(baseName(file)) ? refusal(file) : null
  return inspect(tool.command ?? '', input.cwd || process.cwd())
})

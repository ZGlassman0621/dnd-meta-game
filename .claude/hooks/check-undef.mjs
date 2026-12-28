#!/usr/bin/env node
// PostToolUse (Edit, Write, NotebookEdit): after a .js, .mjs or .cjs file under
// server/ is edited, run the project's own ESLint on that one file and report
// undefined names, or that it cannot be parsed. It changes nothing and says
// nothing when the file is clean.
// Why: an undefined name only fails when its line runs, often in an error path.
//
// Exit 2 sends the report to Claude. Exit 1 means the check could not run, so
// that is never mistaken for a clean file.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const edited = input.tool_input?.file_path ?? input.tool_input?.notebook_path
  if (!edited || !/\.(m|c)?js$/i.test(edited)) process.exit(0)

  const file = path.resolve(input.cwd || ROOT, edited)
  const inside = path.relative(path.join(ROOT, 'server'), file)
  if (inside.startsWith('..') || path.isAbsolute(inside) || !existsSync(file)) process.exit(0)

  const eslint = path.join(path.dirname(createRequire(import.meta.url).resolve('eslint/package.json')), 'bin', 'eslint.js')
  const run = spawnSync(process.execPath, [eslint, '--format', 'json', file], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    timeout: 25000,
  })
  if (run.status !== 0 && run.status !== 1) {
    throw new Error(run.error?.message || run.stderr.trim().split('\n')[0] || `ESLint exit ${run.status}`)
  }

  const found = JSON.parse(run.stdout)
    .flatMap((result) => result.messages)
    .filter((m) => m.ruleId === 'no-undef' || m.fatal)
  if (!found.length) process.exit(0)

  const name = path.relative(ROOT, file).split(path.sep).join('/')
  const lines = found.map((m) => `  ${name}:${m.line}:${m.column}  ${m.message}`)
  process.stderr.write(`Undefined names or parse errors after this edit:\n${lines.join('\n')}\n`)
  process.exit(2)
} catch (error) {
  process.stderr.write(`The undefined-name check could not run: ${error.message}\n`)
  process.exit(1)
}

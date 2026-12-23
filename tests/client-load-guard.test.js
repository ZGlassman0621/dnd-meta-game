// tests/client-load-guard.test.js — ai-behavior-flag-fix (2026-12-01).
//
// The bug this guards: App.jsx and HomeFlow.jsx used AI_BEHAVIOR_ENABLED
// without importing it. `vite build` succeeded and the suite stayed green,
// and the browser showed a blank page on first render.
//
// Two checks:
//   1. ESLint `no-undef` over every .js/.jsx file in client/src (ESLint 10
//      follows JSX, so a missing component import is caught too).
//   2. A real first render of HomeFlow, the landing screen: bundled with the
//      client's own esbuild and rendered with react-dom/server.
//
// What this does NOT cover: anything after the first render (effects, clicks,
// other screens). Check 1 is the only cover for those, and only for undefined
// names.
//
// Needs client/node_modules (`npm run install-all`). No database, no network.

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CLIENT = path.join(REPO, 'client')

let passed = 0
let failed = 0
function check(name, ok, detail = '') {
  if (ok) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.log(`  ✗ ${name}${detail ? `\n    ${detail}` : ''}`)
  }
}

// --- 1. Undefined names ----------------------------------------------------

const BROWSER_GLOBALS = [
  'window', 'document', 'console', 'fetch', 'localStorage', 'sessionStorage', 'navigator',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame',
  'cancelAnimationFrame', 'alert', 'confirm', 'prompt', 'URL', 'URLSearchParams', 'Blob',
  'File', 'FileReader', 'FormData', 'Event', 'CustomEvent', 'AbortController', 'Image',
  'Audio', 'Node', 'HTMLElement', 'getComputedStyle', 'structuredClone', 'crypto',
  'performance', 'location', 'history', 'EventSource',
]

const eslint = new ESLint({
  cwd: REPO,
  overrideConfigFile: true,
  overrideConfig: [{
    files: ['client/src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: Object.fromEntries(BROWSER_GLOBALS.map(n => [n, 'readonly'])),
    },
    // The sources carry disable comments for react-hooks rules that are not
    // installed here; ignoring inline config also stops a comment from
    // hiding an undefined name.
    linterOptions: { noInlineConfig: true },
    rules: { 'no-undef': 'error' },
  }],
})

const results = await eslint.lintFiles(['client/src/**/*.{js,jsx}'])
// Severity 2 is an undefined name or a parse error. A file that does not parse
// is not checked at all, so it must fail here too.
const problems = results.flatMap(r => r.messages
  .filter(m => m.severity === 2)
  .map(m => `${path.relative(REPO, r.filePath)}:${m.line}:${m.column} ${m.message}`))

check(`lint reached the client sources (${results.length} files)`, results.length > 50)
check('no undefined names or unparsed files in client/src', problems.length === 0, problems.join('\n    '))

// --- 2. HomeFlow first render ----------------------------------------------

const clientRequire = createRequire(path.join(CLIENT, 'package.json'))
const outFile = path.join(REPO, '.test-tmp', 'client-load-guard.cjs')

try {
  const esbuild = clientRequire('esbuild')
  await esbuild.build({
    stdin: {
      contents: `
        import { createElement } from 'react'
        import { renderToString } from 'react-dom/server'
        import HomeFlow from './components/creator/HomeFlow.jsx'
        export const render = () => renderToString(createElement(HomeFlow, { onSelectActive: () => {} }))
      `,
      resolveDir: path.join(CLIENT, 'src'),
      loader: 'js',
    },
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    logLevel: 'silent',
  })
  const html = createRequire(import.meta.url)(outFile).render()
  check('HomeFlow renders the roster', html.includes('Gathering your characters'))
  check('the AI Behavior button is not shown to players', !html.includes('AI Behavior'))
} catch (err) {
  check('HomeFlow renders on first load', false, `${err.name}: ${err.message}`)
} finally {
  fs.rmSync(outFile, { force: true })
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
process.exit(failed > 0 ? 1 : 0)

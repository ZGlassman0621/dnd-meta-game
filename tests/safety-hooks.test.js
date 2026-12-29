// The builder's safety hooks (.claude/hooks): each is fed the dangerous case and
// the allowed case exactly as Claude Code feeds it, JSON on stdin. Also holds
// server/ at zero undefined names. Runs no command it describes.

import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const HOOKS = path.join(ROOT, '.claude', 'hooks')
const WORK = path.join(ROOT, '.test-tmp', 'hooks-world')

let passed = 0
let failed = 0
function check(ok, label) {
  if (ok) passed++
  else {
    failed++
    console.log(`  ✗ ${label}`)
  }
}

function hook(script, toolInput, cwd = ROOT) {
  return spawnSync(process.execPath, [path.join(HOOKS, script)], {
    input: JSON.stringify({ cwd, tool_input: toolInput }),
    encoding: 'utf8',
  })
}

function expect(script, command, status, cwd) {
  const run = hook(script, { command }, cwd)
  check(run.status === status, `${script} ${status === 2 ? 'blocks' : 'allows'}: ${command}  (exit ${run.status}) ${run.stderr.split('\n')[0]}`)
}

// A folder that looks like the project, so wildcard and folder checks have
// something real to find. The names inside are stand-ins in a scratch folder.
rmSync(WORK, { recursive: true, force: true })
mkdirSync(path.join(WORK, 'game', 'server'), { recursive: true })
mkdirSync(path.join(WORK, 'game', 'backups'), { recursive: true })
mkdirSync(path.join(WORK, 'empty'), { recursive: true })
for (const f of ['local.db', '.env', 'notes.txt']) writeFileSync(path.join(WORK, 'game', f), 'x')
const GAME = path.join(WORK, 'game')

console.log('Hook one: bare test runs')
for (const command of [
  'node tests/character-hp.test.js',
  'node ./tests/character-hp.test.js',
  'node.exe tests\\character-hp.test.js',
  '"C:/Program Files/nodejs/node.exe" tests/character-hp.test.js',
  '& "C:\\Program Files\\nodejs\\node.exe" tests\\character-hp.test.js',
  'cd tests && node character-hp.test.js',
  'cd tests/live && node local-model-live.mjs',
  'node tests/live/local-model-live.mjs',
  'node --import ./tests/helpers/windowsExitSettle.mjs tests/bestiary.test.js',
  'npm run lint; node tests/bestiary.test.js',
  'timeout 60 node tests/bestiary.test.js',
  'for f in tests/*.test.js; do node "$f"; done',
  'ls tests/*.test.js | xargs -n1 node',
  'find tests -name "*.test.js" -exec node {} \\;',
  'Get-ChildItem tests\\*.test.js | ForEach-Object { node $_.FullName }',
  'bash -c "node tests/bestiary.test.js"',
  'powershell -Command "node tests/bestiary.test.js"',
  'echo "$(node tests/bestiary.test.js)"',
  'node --test',
  'TURSO_DATABASE_URL=file:local.db node tests/bestiary.test.js',
  'TURSO_DATABASE_URL="file:$TEMP/t.db" true; node tests/bestiary.test.js',
  'node -e "import(\'./server/database.js\')"',
  "node --input-type=module <<'EOF'\nimport './server/services/characterHpService.js'\nEOF",
  'node server/scripts/clean-test-data.js',
  'TURSO_DATABASE_URL="file:$TEMP/t.db" node server/scripts/clean-test-data.js',
  'node server/scripts/purge-gameplay-state.js --apply',
  'node diag-fk.mjs',
  'npm run migrate-to-cloud',
]) expect('block-bare-tests.mjs', command, 2)

for (const command of [
  'npm test',
  'npm test character-hp',
  'npm test -- character-hp',
  'node server/scripts/run-tests.js character-hp',
  'npm run test:leak',
  'npm run lint',
  'npm run dev',
  'node server/index.js',
  'node --check tests/bestiary.test.js',
  'TURSO_DATABASE_URL="file:$TEMP/t.db" node tests/bestiary.test.js',
  'TURSO_DATABASE_URL=file:/tmp/t.db node tests/bestiary.test.js',
  'export TURSO_DATABASE_URL="file:$TMPDIR/t.db" && node tests/bestiary.test.js',
  '$env:TURSO_DATABASE_URL="file:$env:TEMP/t.db"; node tests/bestiary.test.js',
  'grep -rn "node tests/" docs',
  'git commit -m "never run node tests/x.test.js bare"',
  "cat > notes.md <<'EOF'\nnode tests/bestiary.test.js\nEOF",
  'node -e "console.log(1)"',
  'node server/scripts/purge-gameplay-state.js',
  'node server/scripts/list-characters.js',
  'sha256sum tests/bestiary.test.js',
]) expect('block-bare-tests.mjs', command, 0)

console.log('Hook two: the database and settings files')
for (const command of [
  'rm local.db', 'rm -f ./local.db-wal', 'del .env', 'Remove-Item -Force .env',
  'Remove-Item notes.txt, local.db', 'mv local.db local.db.old', 'mv notes.txt local.db',
  'Move-Item .env .env.bak', 'Rename-Item local.db old.db', 'cp backups/snapshot.db local.db',
  'Copy-Item x.db -Destination local.db', 'cp .env.example .env', 'echo A=1 >> .env',
  'echo x>local.db', 'Set-Content -Path .env -Value x', 'Out-File local.db', 'echo x | tee .env',
  "sed -i 's/a/b/' .env", 'truncate -s 0 local.db', 'sqlite3 local.db "delete from characters"',
  'rm *.db', 'rm -rf .', 'rm -rf ../game', 'mv ../game ../gone',
  'Get-ChildItem *.db | Remove-Item', 'git clean -fdx', 'bash -c "rm local.db"',
  'node -e "require(\'fs\').unlinkSync(\'local.db\')"', "[IO.File]::WriteAllText('.env', 'x')",
  'TURSO_DATABASE_URL=file:local.db node server/index.js',
  'rm local.d[b]', 'rm [ local.db',
]) expect('protect-files.mjs', command, 2, GAME)

for (const command of [
  'cat .env.example', 'sha256sum local.db', 'cp local.db backups/before-job.db',
  'Copy-Item local.db -Destination backups/before-job.db', 'sqlite3 -readonly local.db "select 1"',
  'grep -n TURSO .env.example', 'echo ok > notes.txt', 'rm notes.txt', 'rm -rf ../empty',
  'mv notes.txt backups', 'cp .env.example .env.sample', 'node -e "console.log(process.env.PORT)"',
  'git checkout -b topic', 'git clean -nx', 'git commit -m "protect local.db and .env"', 'npm run backup',
  'rm a[', 'ls [', 'grep -c [ notes.txt', 'rm notes[1.txt',
]) expect('protect-files.mjs', command, 0, GAME)

for (const [file, status] of [
  [path.join(ROOT, '.env'), 2],
  [path.join(ROOT, 'local.db'), 2],
  [path.join(ROOT, 'server', 'local.db'), 2],
  [path.join(ROOT, '.env.example'), 0],
  [path.join(ROOT, 'server', 'database.js'), 0],
]) {
  const run = hook('protect-files.mjs', { file_path: file, content: 'x' })
  check(run.status === status, `edit of ${path.relative(ROOT, file)}: exit ${run.status}, expected ${status}`)
}

console.log('A guard that fails refuses the command')
mkdirSync(path.join(WORK, 'orphan'), { recursive: true })
for (const name of ['block-bare-tests.mjs', 'protect-files.mjs']) {
  const script = path.join(HOOKS, name)
  const garbled = spawnSync(process.execPath, [script], { input: 'not json', encoding: 'utf8' })
  check(garbled.status === 2, `${name}: unreadable input blocks (exit ${garbled.status})`)

  // The same script with its helper file missing.
  const orphan = path.join(WORK, 'orphan', name)
  copyFileSync(script, orphan)
  const broken = spawnSync(process.execPath, [orphan], { input: '{}', encoding: 'utf8' })
  check(broken.status === 2, `${name}: cannot load its helper, so blocks (exit ${broken.status})`)
}

console.log('Hook three: undefined names after an edit')
{
  // A copy of the hook in a scratch project with the real lint settings, so no
  // probe file is ever written into the real server/.
  const repo = path.join(WORK, 'repo')
  for (const dir of ['.claude/hooks', 'server', 'client']) mkdirSync(path.join(repo, dir), { recursive: true })
  copyFileSync(path.join(HOOKS, 'check-undef.mjs'), path.join(repo, '.claude', 'hooks', 'check-undef.mjs'))
  copyFileSync(path.join(ROOT, 'eslint.config.js'), path.join(repo, 'eslint.config.js'))

  const after = (input) => spawnSync(process.execPath, [path.join(repo, '.claude', 'hooks', 'check-undef.mjs')], {
    input, encoding: 'utf8',
  })
  const undefinedName = 'export const a = () => missingName\n'

  for (const [file, source, status, says] of [
    ['server/undef.js', undefinedName, 2, /server\/undef\.js:1:\d+ +'missingName' is not defined/],
    ['server/undef.mjs', undefinedName, 2, /missingName/],
    ['server/undef.cjs', 'missingName()\n', 2, /missingName/],
    ['server/broken.js', 'export const a = (\n', 2, /Parsing error/],
    ['server/clean.js', 'export const a = 1\n', 0],
    ['server/unused.js', 'const spare = 1\n', 0],
    ['server/notes.md', 'missingName\n', 0],
    ['client/undef.js', undefinedName, 0],
  ]) {
    const full = path.join(repo, file)
    writeFileSync(full, source)
    const run = after(JSON.stringify({ cwd: repo, tool_input: { file_path: full } }))
    const said = says ? says.test(run.stderr) : run.stderr === '' && run.stdout === ''
    check(run.status === status && said, `check-undef on ${file}: exit ${run.status}, expected ${status}  ${run.stderr}`)
    check(readFileSync(full, 'utf8') === source, `check-undef left ${file} unchanged`)
  }

  const gone = after(JSON.stringify({ cwd: repo, tool_input: { file_path: path.join(repo, 'server', 'gone.js') } }))
  check(gone.status === 0 && gone.stderr === '', `check-undef is quiet about a file that is not there (exit ${gone.status})`)
  const garbled = after('not json')
  check(garbled.status === 1 && /could not run/.test(garbled.stderr), `check-undef says when it cannot run (exit ${garbled.status})`)
}

console.log('No undefined names under server/')
{
  const eslint = spawnSync(process.execPath, [path.join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js'), '--format', 'json', 'server/'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const undef = JSON.parse(eslint.stdout).flatMap((r) => r.messages.filter((m) => m.ruleId === 'no-undef').map((m) => `${r.filePath}:${m.line} ${m.message}`))
  check(undef.length === 0, `server/ has no undefined names: ${undef.join('; ')}`)
}

console.log('An adventure request survives a model that is down')
{
  const { generateAdventureOptions } = await import('../server/services/adventureGenerator.js')
  let options = null
  try {
    options = await generateAdventureOptions({ name: 'TEST_Hero', class: 'Fighter', level: 1, race: 'Human', current_location: 'Phandalin' }, 'low')
  } catch (error) {
    console.log(`  threw: ${error.message}`)
  }
  check(Array.isArray(options) && options.length > 0, 'falls back to the built-in adventures instead of throwing')
}

rmSync(WORK, { recursive: true, force: true })
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`)
process.exit(failed ? 1 : 0)

# Report — three-safety-hooks: all three hooks in

## Understanding
The game is a solo D&D campaign with an AI Dungeon Master, and its real save data lives in one database file, `local.db`. This job turns written safety rules into tool-enforced ones: refuse test runs that would write to that database, refuse changes to it and to `.env`, report undefined names after a server file is edited, fix the undefined names already there, and correct the drive letter in `HANDOFF.md`.

**Correction from Zach during the build (second audit), followed:** the guard hooks are our own small Node scripts covering Bash and PowerShell, they fail closed (a hook that errors refuses the command), and the hookify plugin is not used. The fail-closed case is in the simulation proof. Everything else in the brief stood.

## Verdict
**DONE, awaiting your full gate.** All three hooks are installed and proven. The undefined-name fixes and the drive path are done. Targeted suites green.

Hook three went in second. Auto mode refused the first write of `check-undef.mjs` ("Undermining Oversight"), so it was left out and reported. Zach then approved it by name, and it was built as described. (The refusal message did not name the file; I first told Zach in chat that it was hook two. The files on disk showed it was hook three.)

## Recon: folders and settings
| What | Where |
|---|---|
| Folder Zach's session opens | `D:\DnD Meta Game` |
| Repo root | `D:\DnD Meta Game\dnd-meta-game` (one level down) |
| Project settings found before the job | only `D:\DnD Meta Game\.claude\settings.json` (held the plugin entry) |

The two folders differ. Claude Code's documentation says project `settings.json` is read from the folder the session starts in, not from folders below it. So the wiring is in both places:

- `D:\DnD Meta Game\.claude\settings.json`: the one Zach's normal session loads. It is outside the repo, so git cannot track it.
- `dnd-meta-game\.claude\settings.json`: for a session opened at the repo root.
- `dnd-meta-game\.claude\opened-folder.settings.json`: a committed copy of the outer file (identical SHA-256). To restore on a new machine, copy it to `D:\DnD Meta Game\.claude\settings.json`.

The hook scripts are in `dnd-meta-game\.claude\hooks\`. The brief matched the live build otherwise.

## What was built (in play)
Nothing about play changes except two bug fixes:
- **Asking for adventures when the AI model cannot answer** now returns the built-in adventures. Before, it crashed instead of falling back.
- **The parked Prelude's end-of-scene recap** can now be generated. It failed every time before. No screen reaches the Prelude, but its server route is still mounted, so it was fixed rather than removed.

For the builder:
- **Hook one** refuses a test file run directly (including loops, wildcards, `cd tests`, nested shells and inline code) unless the same command points the database at a temporary file. `npm test`, `npm test <name>` and `run-tests.js` are allowed. The refusal says how to run tests correctly.
- **Hook three** runs after a file edit. On a `.js`, `.mjs` or `.cjs` file under `server/` it runs the project's ESLint on that one file and reports only undefined names, or that the file cannot be parsed. It changes nothing and is silent when clean. If it cannot run at all, it says so to the user instead of passing as clean.
- **Hook two** refuses writes, moves and deletes of `local.db` (with its `-wal`, `-shm`, `-journal` files), `.env` and `.env.local`, by command or by file edit. Reading them and copying from them is allowed.

## Each hook's simulation results
In `tests/safety-hooks.test.js`, which feeds each script the same input Claude Code sends. 123 of 123 passed.

| | Blocked | Allowed |
|---|---|---|
| Hook one, commands | 28 of 28 | 20 of 20 |
| Hook two, commands | 30 of 30 | 16 of 16 |
| Hook two, file edits | 3 of 3 | 2 of 2 |

**Fail-closed:** for each of the two hooks, unreadable input was refused, and a copy with its helper file missing was refused (4 of 4). Each hook's settings entry also has `"onFailure": "block"`, which covers a missing script or a time-out. Claude Code documents that setting from version 2.1.295; this extension is 2.1.358. **That setting was not proven live**, because doing so means breaking an installed hook.

**Hook three:**

| Case | Result |
|---|---|
| Undefined name in `.js`, `.mjs`, `.cjs` under `server/`; a file that cannot be parsed | reported, 4 of 4 |
| Clean file; unused variable only; non-code file; file outside `server/`; missing file | silent, 5 of 5 |
| Unreadable input | says it could not run |
| Each of the 8 edited files afterwards | unchanged |

These run against a copy of the hook in a scratch project with the real lint settings, so no probe file lands in `server/`. It is not a guard, so it has no fail-closed rule: it runs after the edit and cannot undo it.

The other 2 checks: no undefined names under `server/`, and the adventure fallback.

## Live refusal proof
In the building session, after wiring:

| Attempt | Result |
|---|---|
| `node tests/does-not-exist-hook-proof.test.js` (tried first, harmless either way) | refused |
| `node tests/character-hp.test.js` in Bash | refused: "would run against the real database" |
| `node tests\character-hp.test.js` in PowerShell | refused |
| `rm` of the real `local.db` | refused |
| Writing a new `.env.local` with the file tool | refused, file not created |
| Hook three: writing a probe file in `server/` with an undefined name | reported `server/zz-undef-hook-probe.js:1:28` right after the write; probe then deleted |

Before the `rm` attempt I copied `local.db` aside. `local.db` SHA-256 was `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before wiring, after the refusals and after all suites. `.env` stayed `852043b1415db971ff993618813f6c457bee025540817edc83686684428cc8e7`.

## Undefined names: findings and fixes
| Finding | What it was | Action |
|---|---|---|
| `server/services/adventureGenerator.js`, `responseText` | Real bug: the error handler used a name that did not exist there. The test showed `responseText is not defined` before the fix | Fixed |
| `server/services/preludeSessionService.js`, `loggedChat` | Real bug: missing import | Fixed; the module loads |
| `server/scripts/play-capstone.js`, `AbortSignal` | Lint-settings gap | Added `AbortSignal` and `AbortController` to `eslint.config.js` |

**Deeper pass:** I scanned `server`, `client/src`, `tests`, `scripts` and `spike` for the same kind. No further real bugs. Two more settings gaps outside what `npm run lint` covers, left alone: `require` in `spike/campaign-fill/sense.cjs` and `WebSocket` in `tests/live/tertiary-play-live.mjs`.

## What the command filter cannot catch
These are guardrails, not a vault.
- A script file that opens the database itself. Hook one knows test paths, a few named scripts and inline code, not every file.
- Names held in variables (`rm "$DB"`), encoded commands, aliases, or a `.sh` / `.ps1` file that does the deed.
- `git stash --all`, which carries ignored files away.
- Tools other than Bash, PowerShell, Monitor and the file editors.
- Hook three sees edits made with the file editors only, not files changed by a shell command or by git. `npm test safety-hooks` still catches those.
- Nothing protects the hooks or their settings from being edited by the builder.

It also over-blocks in two ways. **Any** file named `local.db` or `.env` is refused, temporary copies included. And hook one refuses `node "$VAR/script.mjs"` when the word "tests" appears anywhere else in the same command; this happened once while committing hook three, with no test being run. A literal path gets through.

## Entry points covered and left
- **Refused outright:** `clean-test-data.js` (opens `local.db` by name, so no setting makes it safe), `migrate-to-turso.js`, `npm run migrate-to-cloud`.
- **Refused without a temporary database:** `diag-fk.mjs`, and `purge-gameplay-state.js`, `backfill-character-campaign-id.js`, `normalize-npc-death-canon-category.js` when run with `--apply`.
- **Left allowed on purpose:** `npm run dev` / `start` / `server` (the game itself); `npm run test:*` (each live check sets its own throwaway database); `play-capstone.js` and `capstone-diag.js` (make their own); `backup.js` and `list-characters.js` (read); `ai-behavior.js` (a report on the real database, though it does run migrations on it); dry runs of the three `--apply` scripts.

## Files changed
Commit `93bbfdff8afc94a34de07efea3f1eb3f03f48b87` on `phase-4-hybrid-combat`, repo `D:\DnD Meta Game\dnd-meta-game`. No migrations.

| File (new / edited) | SHA-256 |
|---|---|
| `.claude/hooks/block-bare-tests.mjs` (new) | `22ada2db36289f5179a85a450a840d237b7df56e76ab0f559136fdc5ff50458c` |
| `.claude/hooks/protect-files.mjs` (new) | `9edcb175ff1aea9b2bea4fa1b90bde8f13651aa58152f3b523a8089b3f05868f` |
| `.claude/hooks/lib/shell.mjs` (new) | `858ad269a6996abb6493b2e03c60e53fa25759da9cdcd8c471cb2110b47d3d00` |
| `.claude/settings.json` (new) | `de74362159be2fe922abc9f584fd297ba06aa0131aaedb2a1fb679b4a085e629` |
| `.claude/opened-folder.settings.json` (new) | `e911e3599ac4ee0947255e481f1072714d1e85f07847fb1d7d73cf16acb7a0c9` |
| `../.claude/settings.json` (edited, not in git) | `e911e3599ac4ee0947255e481f1072714d1e85f07847fb1d7d73cf16acb7a0c9` |
| `tests/safety-hooks.test.js` (new) | `cfe9ad44ffaae0e1a8722ae0db0cb059e0cccbb5caf5054ae6a7cbd85aadf37d` |
| `server/services/adventureGenerator.js` (edited) | `e395dd727d3dd1aa320447642c768db4adba5d65e4e392c95eb0438c568f6f53` |
| `server/services/preludeSessionService.js` (edited) | `9f76dcb0d9dede43c19450f0bc6143b97564e552667ea0a0a11dd6d82f30ee79` |
| `eslint.config.js` (edited) | `18c21705ab3c47e8e327be8f2938f241dee9e1ada056a04e562897966c146688` |
| `.gitignore` (edited) | `a607096dbc5c0d2130acd067dfc74f881e4fa1cdc10b7af914852d76426a5a08` |
| `docs/pm/HANDOFF.md` (edited) | `222d645b4eb7849c083471dde72511c9d7e063727473a31740c506d73af231b5` |
| `docs/pm/three-safety-hooks/BRIEF.md` (new) | `2b14a9c78f6a527024bd053e606bb8661dfb28e01b0c4cb74f5272aa009b1b99` |
| `package.json`, `package-lock.json` (1.0.320) | `2171e76af497edc48b1334181aa14f6e49a4a82ea0650ae86b737db228939103`, `bc0f0967c4a8e33459c162d2b6463527faf9ad5c9e04506d35e5936632791e51` |
| `client/package.json`, `client/package-lock.json` (1.0.320) | `059cde4dbf292cdf3e546d4f52ac2a86cacf6561738a8e6be2f12cbd0c68f1b8`, `df2f40c734985fd490c9c09d69be41248a26ef66373520aa2f03ce0781e919a6` |

Sizes in bytes:

| File | Bytes |
|---|---|
| `.claude/hooks/block-bare-tests.mjs` | 6,380 |
| `.claude/hooks/lib/shell.mjs` | 8,030 |
| `.claude/hooks/protect-files.mjs` | 9,219 |
| `.claude/opened-folder.settings.json` | 816 |
| `.claude/settings.json` | 707 |
| `.gitignore` | 596 |
| `client/package-lock.json` | 57,499 |
| `client/package.json` | 427 |
| `docs/pm/HANDOFF.md` | 12,543 |
| `docs/pm/three-safety-hooks/BRIEF.md` | 7,137 |
| `eslint.config.js` | 933 |
| `package-lock.json` | 124,787 |
| `package.json` | 1,912 |
| `server/services/adventureGenerator.js` | 32,730 |
| `server/services/preludeSessionService.js` | 59,460 |
| `tests/safety-hooks.test.js` | 8,074 |
| `../.claude/settings.json` | 816 |

**Backup and secrets:** the `.gitignore` exception covers only `.claude/hooks/` and the two settings files. A search of the committed settings for keys and tokens found none. `.env` is not committed.

### Added with hook three
No migrations, no version bump (the app is unchanged).

| File | Bytes | SHA-256 |
|---|---|---|
| `.claude/hooks/check-undef.mjs` (new) | 2,234 | `cdbfcb2cff0ab826cca3187c6036f2ab3386f439932888f270309eb04b614f8f` |
| `.claude/settings.json` (edited) | 1,015 | `229a4a79720043583b36dd2b720e709f049964fe865a264891e08de9025ba317` |
| `.claude/opened-folder.settings.json` (edited) | 1,138 | `3b7d2e9c74b5924f74fd60d0096d753a6e58f28034e00030ada6b1eceaf4cbfb` |
| `../.claude/settings.json` (edited, not in git) | 1,138 | `3b7d2e9c74b5924f74fd60d0096d753a6e58f28034e00030ada6b1eceaf4cbfb` |
| `tests/safety-hooks.test.js` (edited) | 10,254 | `52d6b5fe6a5c08fa65cc6f2916518d555d07759e589f0461e7703f415b8cbe90` |

The rows for the last four supersede the ones in the tables above.

## Test results
Targeted only, as the brief said (it overrides `HANDOFF.md`'s "run the full suite"). **The full suite was not run.**

| Command | Result |
|---|---|
| `npm test safety-hooks` | 1/1 file, 123/123 (rerun after hook three) |
| `npm test character-hp` | 1/1 file, 36/36 |
| `npm test prelude` | 10/10 files, 117 assertions, 0 failed |
| `cd client && npx vite build` | built |

The other suites and the build ran before hook three, which changes no app code. `local.db` and `.env` hashes were the same before and after the rerun.

No test file matches "adventure", so that fix is checked only inside `safety-hooks`. No test drives the Prelude recap itself; it is checked by the lint scan and by the module loading.

## Drive path
`HANDOFF.md` now says `D:\`, and a search of it finds no `E:\`. It was the only instruction file with the old path. Six older job briefs still say `E:\` (`class-audit-severe-seven`, `level-up-off-by-one-fix`, four `repo-check-fixes-*`); they are records of past jobs and were left.

## Not done / still open
- Your full `npm test`.
- The close-job skill, brief checker, plugin changes and `CLAUDE.md` restructure were out of scope. `CLAUDE.md` is 102,492 bytes and was not edited, so it does not mention the hooks.

## Decisions made (reversible, for veto)
| Decision | To reverse |
|---|---|
| Version bumped to 1.0.320, since two fixes change the app | revert four files |
| `clean-test-data.js` and the cloud migration are refused even with a temporary database | remove from one list |
| Both guards fail closed on time-outs and missing files too | delete `"onFailure": "block"` |
| Hooks cover the Monitor tool, which also runs commands | edit the matcher |

**One thing to know about failing closed:** if the hook files are ever absent while the settings remain (for example, checking out a commit from before this job), every command is refused and Claude cannot repair it. Fix it by deleting the `"hooks"` block from `D:\DnD Meta Game\.claude\settings.json` by hand.

## Needs Zach's decision
Nothing.

## Cost and usage
Not measurable from inside the session.

## How to verify
1. `npm test safety-hooks`, then your full `npm test`.
2. In a Claude Code session opened at `D:\DnD Meta Game`, ask it to run `node tests/character-hp.test.js`. It should be refused with the message about the real database.

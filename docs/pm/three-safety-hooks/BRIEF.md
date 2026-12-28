# BRIEF — Three safety hooks

**Place this brief at:** `docs/pm/three-safety-hooks/BRIEF.md`
**Report to:** `docs/pm/reports/three-safety-hooks-REPORT.md`
**Run on Sonnet** — bounded job with clear proof tests; the care is in
proving each hook actually fires and blocks, not just that files exist.

## Goal (in play terms)

Turn three written safety rules into locked doors. Today the only thing
stopping a builder from running test suites against Zach's real
database is an instruction in a file, and Zach's settings allow every
command without asking. After this job, the dangerous command is
refused by the tool itself, the database and settings files cannot be
written, moved, or deleted by the builder, and editing a server file
immediately reports any undefined name in it.

## Background

- Source: Anthropic's Claude Code Setup plugin, run read-only by Zach
  on 2026-12-28. Its top three recommendations were these hooks. Zach
  approved packaging them the same day.
- On 2026-12-22 a builder ran about 30 test suites the wrong way and
  they wrote to the real game database: a test hero and campaign
  appeared, 9 of 15 spend records from that session were lost, four
  November automatic backups rotated out. The throwaway-database rule
  was written into the builder instructions afterwards. It is still
  only an instruction.
- Full lint currently shows about 92 errors and 309 warnings — too
  noisy for a hook. Only 3 errors are undefined names. Two were named
  by the audit: `adventureGenerator.js` line 82 (`responseText`) and
  `preludeSessionService.js` line 1286 (`loggedChat`). The third is in
  a script and may be a lint-settings gap. Verify all three against
  the live files; line numbers may have moved.
- Placement warning from the audit: Zach's session starts in
  `D:\DnD Meta Game`, which has its own `.claude` folder, while the
  code is one level down. The repo ignores `.claude/`, so hooks placed
  there would not be backed up or pushed unless that changes.
- `HANDOFF.md` still says the repo is on the E: drive. It is on D:.

## What to do

1. **Recon first, report what you find.** Establish: the folder Zach
   actually opens in VS Code, the repo root, where project
   `.claude/settings.json` files exist, and which of them Claude Code
   loads from the opened folder. Hooks go where the opened folder
   loads them. If the opened folder and the repo root differ, say so
   plainly in the report and place hooks so they fire in Zach's normal
   session, not only in a session opened at the repo root.
2. **Hook one — block bare test runs.** Before any Bash or PowerShell
   command, refuse direct test-suite invocations (for example
   `node tests/...` and equivalent spellings) unless the database
   target in that command clearly points at a temporary throwaway
   file. The sanctioned test runner (`npm test` and its documented
   targeted form) stays allowed — it sets up the throwaway database
   itself. The refusal message must tell the builder the correct way
   to run the suite. Deeper pass: look for other direct entry points
   that run suites or seed data against a database (scripts included)
   and cover the same defect in siblings, or list any you deliberately
   leave and why.
3. **Hook two — protect the database and settings files.** Before
   edits and commands, block writes, moves, and deletes targeting
   `local.db` and `.env`. Reads stay allowed. Copying *from* the
   database to make a backup stays allowed; overwriting it does not.
   This is a guardrail, not a vault: a command filter will not catch
   every indirect write, and the report must say so honestly. If a
   legitimate job ever needs an `.env` change, the builder stops and
   reports instead of working around the hook; Zach edits that file
   himself.
4. **Hook three — undefined-name check.** After editing a file under
   `server/`, run ESLint on that file reporting only undefined names,
   and surface the result to the builder. It reports; it does not
   undo the edit. Keep it fast and quiet when clean.
5. **Fix the existing undefined names.** Verify the three audit
   findings against the live files and fix the real ones. Deeper pass
   (Zach, 2026-12-26): when a pass finds obvious errors that can be
   corrected, find additional errors of the same kind and fix them.
   If the prelude service is dead code after the Prelude's removal
   from play, say so and fix or remove on that basis — do not leave a
   crashing line in place because the feature is parked. If any
   finding turns out to be a lint-settings gap rather than a bug, fix
   the settings or list it with evidence.
6. **Fix the drive path.** `HANDOFF.md` E: becomes D:, and check for
   the same stale path in sibling instruction files.
7. **Back the hooks up.** The hook scripts and the settings that wire
   them must survive a machine loss. If they can be committed without
   exposing secrets, add a narrow `.gitignore` exception for exactly
   those files and commit them. Check first that no settings file you
   commit contains keys or tokens; if it does, stop, do not commit
   it, and report what blocked it. Never commit `.env` or any
   credential.

## Fences

- No product behavior changes. This job touches tooling, the three
  undefined-name fixes, and the drive-path correction only.
- Do not install, disable, or reconfigure any plugin in this job.
  Disabling unused plugins is Zach's step in the plugin manager.
- Do not build the close-job skill or the brief-checker subagent.
  Both were audit suggestions Zach has not approved.
- Do not shrink or restructure `CLAUDE.md` in this job. Note its size
  in the report if it has changed; that is a separate decision.
- Targeted suites only. Zach runs the full gate.
- If the brief contradicts the live build — paths, file names, the
  test runner's form, where settings load from — stop and say so in
  the report instead of guessing past it.

## Acceptance criteria

- Each hook proven by simulation: feed it the dangerous case and the
  allowed case, show block and allow respectively, for all three
  hooks. A hook file existing is not proof.
- One live proof for hook one: in a real session, attempt a bare
  test-suite command and show it refused before anything ran, with
  the real database untouched.
- The sanctioned test runner still works: run one targeted suite the
  documented way and show it green.
- Undefined-name check reports clean on the files it covers after the
  fixes, or every remaining finding is listed with evidence.
- Hooks placed where Zach's normal opened folder loads them, stated
  in the report with the paths.
- Hook scripts and wiring backed up in git, or the report states
  exactly what prevented it.
- `HANDOFF.md` and siblings say D:, verified by search.

## Report

Use the handoff report format, plus: recon findings on folders and
settings loading, each hook's block/allow simulation results, the
live refusal proof, the undefined-name findings and fixes (including
anything the deeper pass turned up), what the command filter cannot
catch, and anything you deliberately left uncovered and why.

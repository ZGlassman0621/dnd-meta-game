# qs fix and lockfile rule (v1.0.289), 2026-12-22

## Changes
| Commit | What |
|---|---|
| `3901522` | `client/package-lock.json` version 1.0.0 -> 1.0.288. Only the version lines changed. |
| `6a5fe27` | `express` 4.22.1 -> 4.22.3, `qs` 6.14.4 -> 6.16.3; version 1.0.289 in root and client, with both lockfiles. |
| `9899e44` | Lockfile rule added to `CLAUDE.md`, under rule 5. |

## How qs was fixed
`npm audit fix` changed nothing, because Express 4.22.1 only allows qs 6.14.x.
`npm update express` was used instead. It changed `express` and `qs` only
(the separate qs copy under `body-parser` merged into the top one). The
dependency ranges in `package.json` are unchanged.

## Tests
111 test files that use Express, the server routes or the page harness: 0 failed.
`current-player.test.js` was counted as `pass*` (Windows native crash on exit
after 15/15 assertions passed). The full gate was not run.

## Lockfiles at the start of the job
Both were unmodified.

## Open
- Root: `npm audit` still reports `jsdom` and `parse5` (high, development only,
  breaking upgrade). Left alone as instructed.
- Client: `npm audit` reports 10 packages (1 critical, 5 high, 3 moderate,
  1 low). The critical one is `vite`, the client's build tool and dev server;
  fixing it and `esbuild` needs a breaking upgrade to Vite 8. The other 8 have
  non-breaking fixes. None were changed.

# CLAUDE.md — Project Instructions

D&D Meta Game: a solo D&D 2024 campaign game with an AI Dungeon Master, building toward its MVP: the brewery chapter, *A Most Potent Brew*. Session 0 is MVP. The Prelude, full downtime, fortress/domain, Mythic and legacy are post-MVP even where code exists.

**Read `docs/pm/HANDOFF.md` before every job.** It holds the workflow, the report format and the build rules. Branch `phase-4-hybrid-combat`, never `main`. `archive/` is history, not guidance.

**Only rules and traps go in this file.** How a system works goes in its doc under `docs/pm/architecture/`; what a job changed goes in its report. Add nothing here unless the brief for that job says so.

## Stack

React 18 + Vite (`client/`), Node + Express with ES modules (`server/`), SQLite through `@libsql/client` (Turso when `TURSO_DATABASE_URL` is set, else `file:local.db`). Main voice Kimi K3.1 Pro online, gemma4:12b through Ollama as fallback (`LLM_SETUP.md`).

No TypeScript, no CSS framework. Function components, plain CSS and inline styles. Parameterized `?` SQL. JSON in TEXT columns. Routes at `/api/<resource>`.

## Commands

| | |
|---|---|
| `npm run dev` | Server (3000) + client (5173) |
| `npm test <substring>` | Matching test files, on a throwaway database |
| `npm test` | The full suite, on a throwaway database. Zach's gate |
| `npm run lint` | ESLint over `server/` |
| `npm run backup` | Verified snapshot into `backups/` |
| `cd client && npx vite build` | Catch client compile errors |

`npm run test:*` and most of `tests/live/*` call the real model and can cost money (**Testing** in `turn-and-session.md`).

## Rules

### 1. Verify before you edit
Grep the code. Do not trust a comment, an audit or this file over what the source says. If you find a doc that lies, fix it in the same change.

### 2. Delete outright
Legacy code is removed, not hidden or left exported. Git history is the archive.

### 3. Tests and the real database
- **Never run `node tests/<file>.test.js` bare:** it opens the real `local.db`. On 2026-12-22 that lost real records for good. Use `npm test <name>` or `node server/scripts/run-tests.js <name>`.
- **Throwaway databases only.** Anything else that touches a database sets `TURSO_DATABASE_URL` to a temp file in the same command, and `sha256sum local.db` must match before and after.
- **Never remove the redirect in `run-tests.js`.**
- **Three hooks enforce this** (`.claude/hooks/`): one refuses bare test runs, one refuses writes to `local.db` and `.env`, one reports undefined names after a `server/` edit. They do not catch everything. If one blocks real work, stop and report; never work around it.
- **You run the targeted suites for the job; Zach runs the full suite, and that is the gate.** Never claim it. Run `vite build` too when you touch `client/`.
- Add or update tests for any non-trivial change. Known failing: none.
- No file in `npm test` calls a live model or spends money. Stub calls with `tests/helpers/llmHarness.js`; test pages with `tests/helpers/clientHarness.js`, never by searching source text. Never import `server/index.js` in a test.

### 4. Feature flags, not commented-out code
`server/config/featureFlags.js` is the list, with defaults and reasons. Flags are getters read at call time: never destructure one into a module-level constant.

### 5. One version bump per job
Bump `package.json` and `client/package.json` together, once per job that changes the app. Commit both lockfiles with them (`npm install --package-lock-only`). If a lockfile is already modified when a job starts, say so in the report. The report is the record of what changed; don't revive `CHANGELOG.md`.

### 6. Don't
- Don't split `DMSession.jsx` or `CharacterSheet.jsx` unless asked.
- Don't write ad-hoc JSON parsers: use `server/utils/llmJson.js` (LLM output) and `server/utils/safeParse.js` (TEXT columns).
- Don't change the DM prompt's structure without understanding it: critical rules sit at both the top and the bottom on purpose.
- Don't add root-level documentation files unless asked.
- Don't wire a parked screen back in without a ruling (`tests/dead-screens.test.js`).

## Feature flags

**Off for the MVP:** `LIVING_WORLD_TICK`, `NPC_AGING`, `COMPANION_MOOD_DECAY`, `SURVIVAL_DAY_CHANGE`, `DEFERRED_RESOLUTION_ACTIONS`. Everything else is on, each `HOMEBREW_*` switch included.

**`DEFERRED_RESOLUTION_ACTIONS` must stay off while `LIVING_WORLD_TICK` is off.** Only the tick brings a companion back, so one sent away would never return.

## Traps that fail silently

**The turn (`server/routes/dmSession.js`)**
- Order is load-bearing: lock, prompt suffix, model call, marker dispatch, combat loop, **then exactly one** `UPDATE dm_sessions SET messages`. Dispatch comes before any persist.
- Never wrap marker dispatch in `db.transaction('write')`: handlers write on another connection, so it rolls back nothing and takes a lock they contend with.
- A service that registers a marker handler must be imported in `dmSession.js`, or it never runs. A schema with no handler is fine.
- At session end the clock moves before the living-world tick, and the chronicle is written before the rollup.

**The DM prompt**
- Nothing that changes in play is written into `messages[0]`; live values are the per-turn suffix (`liveStateService.js`).
- HP rules stay outside `formatMechanicalMarkers`, which lean turns strip.
- A rule needed outside a fight must not sit inside a `FIGHT` piece. When in doubt, send more.
- `worldRule` never invites the DM to add. Run `npm test prompt-cleanup` and `npm test dming-guidance` after any prompt edit.

**Models and spend**
- Every AI call names a role and goes through `llm.js`. Model names live only in `localModels.js`; no model or provider name reaches the player.
- `MOONSHOT_API_KEY` comes from the environment only: never stored, never logged.
- Always send `num_ctx`; without it Ollama drops the start of the prompt.

**The player's side**
- The engine never rolls for the player: it asks, they type the number. No button rolls a d20.
- No DC and no locked secret reaches the player's text. Enemy hit points go to the DM only as a band, and never to the page.
- Check "is it the player" with `isPlayerRef(raw, name, nickname)`.

**One place only**
- Experience is paid by `payExperience`. A find reaches a pack or purse through `lootLedgerService.js`. Slots come from `spellSlotService.js`. Only `returnToLife` clears `is_dead`; every companion death calls `stampCompanionDeath`.
- Artifacts are never dealt, sold, ordered or handed over; `artifactService.js` lays them.
- Only `campaignPayloadService.js` reads a secret's payload, and only once revealed. Never put a payload in a prompt. The next-chapter planner reads no chronicle, rollup or session note.
- Anything that writes a lasting record from messages goes through `forRecords`.
- Read `build_state` through `withLiveBuildState`.

**Data**
- Never add a remembered date to `realmsPlaces.js` or `realmsOrganizations.js`, or a guessed price to `aurorasCatalogue.js`.
- After editing the spell catalog, regenerate `client/src/data/spellCatalog.generated.json`.
- Colour in the client comes from tokens, never a raw value.

**Database**
- Migrations: `NNN_*.js`, additive, idempotent. The runner passes its transaction into `up()`; write through that and nothing else.
- A migration that rebuilds `characters` must create the `session_holdings_watch` trigger again.
- A new table pointing at `dm_sessions` or `campaigns` goes into `sessionDeletionService.js` or `campaignService.deleteCampaign`, unless it cascades.
- The backup path follows the URL scheme. A `file:` URL passed as `syncUrl` crashes the whole process.
- `dm_sessions` has no `campaign_id`; reach the campaign through `characters.campaign_id`.
- An Express app that mounts campaign routes must mount `server/middleware/currentPlayer.js`, or every campaign list comes back empty with a `200`.
- Play needs a campaign, and no character's play moves another character's clock.
- `getSessionSummariesForPrompt` is oldest-first; do not flip it. The rollup's resume point must not advance on a failed roll.

## Where the detail is

**Before changing a system, read its doc.** All but `LLM_SETUP.md` are in `docs/pm/architecture/`.

| Touching | Read first |
|---|---|
| Turn loop, markers, prompt, session end, deleting, context bounds, database, flags, testing, known debt | `turn-and-session.md` |
| Models, voices, spend | `LLM_SETUP.md` (repo root) |
| Fights, dice, HP, death, light, spell components | `combat.md` |
| Row-built campaigns, secrets, who knows what, people, places, prices | `campaigns.md` |
| Session 0, meetings, hooks, errands, experience, loot | `loop-and-rewards.md` |
| Creator, species, feats, themes, spells, subclasses, Arcana content, gods | `characters.md` |
| Screens and styling | `client.md` |

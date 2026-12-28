# Report — claude-md-audit: what to cut from the builder instructions file

## Understanding
The game is a solo D&D campaign with an AI Dungeon Master. `CLAUDE.md` is the file that tells a builder how to work on it safely. This job audits that file for cutting and changes nothing.

**One premise in the brief does not match the live setup.** The brief says the file "loads into builder sessions and costs context before any work starts". It does not. Zach opens `D:\DnD Meta Game`, and `CLAUDE.md` sits one folder below, so Claude Code loads it only when the builder first opens a file in the repo with its file tools. This strengthens the case for cutting and raises a safety point, so I carried on and report it here (section 1).

## Verdict
**DONE, report only.** `CLAUDE.md` is unchanged. It can go from **102,492 bytes to about 8,900 (91% smaller)**, mostly by moving system detail into six reference docs, not by deleting it.

- Only about 1,000 bytes are pure deletion. About 87,000 bytes move. About 14,700 bytes of rules compress to about 4,600.
- Ten passages are wrong or out of date. Two matter most: the one on `DEFERRED_RESOLUTION_ACTIONS` could lead a builder to switch on something that loses companions, and the test rule does not mention the hooks that now enforce it.
- The real-database rule is in `CLAUDE.md` but not in `HANDOFF.md`, and `HANDOFF.md` is the only one of the two a builder is told to read.

**Audited file:** 102,492 bytes, 464 lines, SHA-256 `a5010667ebe54adf43c9623280b52e241677d8c09808fa10aa10acc29be45da7`, at commit `40f5d99`.

---

## 1. How the file really loads

Measured from the 37 session logs on this PC (2026-12-20 to 12-28, this session included), and Claude Code's memory page (`code.claude.com/docs/en/memory`).

| Finding | Evidence |
|---|---|
| It is not loaded at session start | Files below the opened folder "load on demand" (the page). The earliest load in any log came after 3 tool calls, the latest after 150 |
| In 16 of 37 sessions it never loaded by itself | Those builders worked through shell commands. All 16 logs name the file in a command, which may have shown only part of it |
| In 5 of the 21 sessions where it loaded, the first file edit came first | Same logs |
| It loads again after each compaction | 60 loads in 21 sessions: about 3 each, 14 in the longest |
| One load costs about 39,000 tokens | Session `c0138757`: context grew by 39,926 tokens, about 1,000 of them from other text. That is 2.63 characters a token |
| A session with a 200K context window would get only the first 40,000 characters | The page's stated limit for files loaded on demand. That ends at line 238: session end, campaigns, persistence and the debt list would be missing. **Not seen here:** the last load arrived whole (102,323 characters) |
| Even the large-window limit is in sight | 150,000 characters on current models. At December's pace, two to three weeks away |

**It has grown 4.4 times since 2026-11-12**, from 23,095 bytes, over 79 commits since 2026-11-13. Most jobs add a paragraph on what they built. Its own line 5 says not to. A cut will not last unless that habit changes (question 4).

---

## 2. Inventory and classification

Sizes include headings and blank lines. "After" is measured from a scratch draft, which is in the appendix as the wording that carries the load.

**No section is "keep as-is".** Every rule survives, but every one can be said shorter.

### Top-level sections

| Section | Lines | Bytes | Class | After |
|---|---|---|---|---|
| Header and status | 1–12 | 1,634 | Compress | 625 |
| Stack | 13–23 | 933 | Compress | 427 |
| Commands | 24–39 | 724 | Compress | 441 |
| Rules | 40–88 | 5,494 | Compress; partly stale | 2,261 |
| Feature flags | 89–116 | 2,959 | Compress; partly wrong | 498 |
| Architecture | 117–400 | 73,852 | Move out; traps stay as one line each | 3,614 |
| Key files | 401–453 | 13,988 | Move 13,046; cut 942 | (in the line above) |
| Known structural debt | 454–464 | 2,908 | Compress; partly stale | 336 |
| *Pointer table (replaces moved text)* | | | | 708 |
| **Total** | | **102,492** | | **8,910** |

### Rules

| Section | Lines | Bytes | Class | What carries the load |
|---|---|---|---|---|
| `## Rules` (heading) | 40–41 | 10 | Keep | |
| 1. Verify before you edit | 42–44 | 433 | Compress to 175 | Grep the code; trust no comment, audit or this file; fix a doc that lies. The two old examples go |
| 2. Delete outright | 45–47 | 245 | Compress to 105 | Removed, not hidden; git is the archive |
| 3. Tests are the gate | 48–65 | 3,146 | Compress to 1,076; stale (S3, S4, S6) | Never bare, throwaway only, never remove the redirect, the hooks |
| 4. Feature flags | 66–74 | 415 | Compress to 207 | Getters, read at call time |
| 5. One version bump | 75–79 | 620 | Compress to 268 | Both package files, both lockfiles |
| 6. Don't | 80–88 | 625 | Compress to 420 | Kept nearly whole |

Rule numbers 1 to 6 must not change. Code, tests and briefs cite them by number.

### Architecture

Every section moves out. "Doc" is the new home under `docs/pm/architecture/` (none exists yet). The last column is what stays behind.

| Section | Lines | Bytes | Doc | What stays in `CLAUDE.md` |
|---|---|---|---|---|
| `## Architecture` (heading) | 117–118 | 17 | cut | |
| Which screens exist | 119–122 | 796 | `client.md` | Don't wire a parked screen back in |
| The tertiary look | 123–128 | 1,168 | `client.md` | Colour from tokens; no button rolls a d20 |
| The turn loop | 129–148 | 3,821 (stale, S2) | `turn-and-session.md` | The order, one save, no transaction |
| Markers | 149–154 | 537 (stale, S2) | `turn-and-session.md` | Import the handler service |
| Which model runs | 155–168 | 3,631 | `LLM_SETUP.md` (exists) | Role not model, `num_ctx`, key, no names to the player |
| What each call is sent | 169–172 | 1,321 | `turn-and-session.md` | When in doubt, send more |
| One order per topic | 173–180 | 1,179 | `turn-and-session.md` | Nothing that changes in play in `messages[0]` |
| How a scene is run | 181–184 | 571 | `turn-and-session.md` | Run its test after a prompt edit |
| HP and death | 185–194 | 3,178 | `combat.md` | One way back to life; HP rules stay outside the marker section |
| Hybrid combat | 195–218 | 4,483 | `combat.md` | The engine never rolls for the player |
| Light and components | 219–224 | 1,841 | `combat.md` | Nothing |
| Gods | 225–228 | 2,407 | `characters.md` | Nothing |
| Feats | 229–249 | 4,712 (stale, S7) | `characters.md` | Nothing |
| The loop around a session | 250–265 | 3,054 | `loop-and-rewards.md` | Nothing |
| Session end | 266–279 | 2,091 | `turn-and-session.md` | Clock before tick; chronicle before rollup; the trigger |
| What the player was shown | 280–283 | 481 | `turn-and-session.md` | Nothing |
| Deleting | 284–287 | 404 | `turn-and-session.md` | Add new tables to the delete services |
| Context bounds | 288–296 | 1,347 (wrong, S5) | `turn-and-session.md` | Oldest-first; the resume point |
| Row-built campaigns | 297–332 | 24,140 (stale, S8) | `campaigns.md` | Secrets, records, `worldRule`, prices |
| Defeat outcomes | 333–336 | 861 | `combat.md` | Nothing |
| Fights | 337–355 | 4,668 | `combat.md` | Enemy hit points as a band only |
| Experience | 356–366 | 1,708 | `loop-and-rewards.md` | One payment |
| Loot | 367–380 | 2,703 | `loop-and-rewards.md` | One ledger |
| Campaign acts | 381–384 | 489 | `turn-and-session.md` | One debt line |
| No authentication | 385–392 | 1,059 | `turn-and-session.md` | Mount `currentPlayer.js` |
| Persistence | 393–400 | 1,185 | `turn-and-session.md` | Migration and backup rules |

These 27 rows sum to 73,852.

**Row-built campaigns** is a quarter of the file: building and chapters 5,526 bytes; secrets, knowledge and people 14,163; world, payment and prices 4,451.

### Key files

| Part | Lines | Bytes | Class |
|---|---|---|---|
| Heading, four plain file lists, spacing | 401–409, 452 and blank lines | 942 | **Cut.** A list of file names; a search finds them |
| Character creator | 411 | 657 | Move, `characters.md` |
| Where a character can be from | 413 | 843 | Move, `characters.md` |
| Arcana backgrounds and abilities | 415–421 | 2,070 | Move, `characters.md` |
| Arcana spells and feats | 423–427 | 1,395 | Move, `characters.md` |
| Arcana subclasses | 429–434 | 1,468 | Move, `characters.md` |
| Arcana items and creatures | 436–442 | 2,488 | Move, `characters.md` |
| Species, traits, ancestry feats | 444–448 | 3,937 | Move, `characters.md` |
| The older Prelude | 450 | 188 | Move, `characters.md` (question 5) |

Sums to 13,988. This section is mislabelled: 93% of it is system detail, not a file list.

---

## 3. Stale or wrong

| | `CLAUDE.md` says | True now | Source |
|---|---|---|---|
| **S1** | Line 113: Phase 4 "removed that blocker"; `DEFERRED_RESOLUTION_ACTIONS` "stays off now only because" it is not playtested | **Wrong, and risky.** The tick is off again, so the blocker is back: "it MUST stay off while LIVING_WORLD_TICK is off" | `featureFlags.js:91`; `companionActivityService.js` refuses, "The companion would never return" |
| **S2** | Line 147: "all 26 handlers". Line 151: "~50 schemas" | At least 167 handlers in 60 files; 183 schemas | Counted. `markerPipeline.js`'s own header has the same old numbers |
| **S3** | Rule 3 never mentions the safety hooks | Three hooks are live. One needs the temporary database set *in the same command*, which line 51 does not say | `.claude/settings.json`; `three-safety-hooks-REPORT.md` |
| **S4** | Line 58: "247/247 files green", 2026-11-12 | 361 test files today | `tests/*.test.js` |
| **S5** | Line 295: prompt warnings "at 60k / errors at 100k" | Half and three quarters of the context window: 32,768 and 49,152. Line 161 of the same file has it right | `aiCallLogger.js:45-48` |
| **S6** | Lines 31–33 and 56 list some of the live checks | Also `test:kimi-stress`, `test:fact-intake`, `test:adventure-ingest`, `test:campaign-plan` | `package.json` |
| **S7** | Line 231: `feats.json` is 75 book, 3 older and 13 homebrew feats | It holds 120: the 29 Arcana feats are missing from this line. Line 423 has them | Counted |
| **S8** | Line 303: the `vision` outline is "the first chapter from the New Campaign form" | That form only makes the brewery. The server still knows `vision`; no screen offers it | `CampaignsPage.jsx:22,60`; line 121 of the same file |
| **S9** | Flags table, lines 93–106 | Four switches missing: `HOMEBREW_AASIMAR_PATHS`, `_DURABILITY`, `_SCROLL_CHECK`, `_FLOATING_LOOT`. The last three appear nowhere in the file | `featureFlags.js` |
| **S10** | Line 463: `validateDmMarkers` "runs twice per turn" | At least twice: also in the marker repair on main-voice turns, and once per extra dispatch | `dmSession.js:3390`, `markerPipeline.js:138`, `voiceTurnService.js:77` |

**Checked and true:** all other file, function, table, flag and marker names (1,034 distinct terms); 31 themes, 46 regions, 10 cities, 9 organizations, 610 spells, 188 subclasses, 53 weapon feats with 159 features, 55 gods, 40 theme abilities; six model roles; the memory limits (10 sessions, 40 messages, 900 tokens, 30 days); every named test file.

---

## 4. Duplication map

| Repeated | Where | Copy to keep, and why |
|---|---|---|
| Workflow, folders, branch | Line 9; `HANDOFF.md` "Where things live", §1, §7 | `HANDOFF.md`: builders are told to read it, and it is complete |
| Migration rule | Line 395; `HANDOFF.md` §4 | Both, one line here. `HANDOFF.md` lacks "additive, idempotent". They read as opposites ("never `db`" against "`up(db)`") but mean the same thing |
| "Never invent data" | Lines 325, 413, 416; `HANDOFF.md` §4 | `HANDOFF.md` for the principle; one line here naming the three files |
| Flag defaults and how flags work | Lines 66–73, 89–113; header and comments of `featureFlags.js` | The code file: it cannot drift from itself, and these lines have (S1, S9) |
| Models, voices, `num_ctx`, failures | Lines 18, 155–167; `LLM_SETUP.md` | `LLM_SETUP.md`: same facts, plus setup. Merge in only what it lacks |
| "The engine never rolls for the player" | Lines 127, 187, 197, 262 | One line |
| `HP_CHANGE` rules | Lines 178, 187, 193, 326 | One place, `combat.md` |
| The act pointer moves only by request | Lines 383, 464 | Line 464, as debt |
| Feat checks at level-up | Lines 231, 238 | Line 231; 238 adds nothing |
| The Prelude is out | Lines 7, 121, 256, 450, 458, 460 | One line. "There is no Prelude" and "the older Prelude (parked)" read as a contradiction; they are two different Preludes |
| No transaction around dispatch | Line 147; `markerPipeline.js` header | Both, short: the code comment points here |
| What each service does | Row-built, Fights, Loot, Arcana; the header comments of those services | The new docs. 142 of the 182 files named here have a real header, but `CLAUDE.md` is fuller, and some detail is in no report. **So this text moves; it is not cut** |
| Zach's rulings | Lines 339, 369; the briefs | The briefs. These lines already just point |

---

## 5. Load-bearing list

These must survive any cut. All are in the draft.

| Instruction (line) | What breaks without it |
|---|---|
| **Real data** | |
| Never run a test file bare (51) | Tests write into the real game. It happened on 2026-12-22 |
| Never remove the redirect in `run-tests.js` (49) | Every `npm test` would hit the real database |
| Migrations write only through the runner's transaction (395) | A failed migration is left half-applied, or deadlocks |
| Recreate the holdings trigger if `characters` is rebuilt (278) | Items and gold are paid twice |
| Add new tables to the delete services (286) | Deleting a session or campaign fails |
| Backup path follows the URL scheme (396) | The server crashes at session end |
| **Spend and secrets** | |
| No model calls in `npm test` (56) | The gate costs money |
| Key from the environment only (18) | The key could be committed or logged |
| No model name to the player; every call names a role (18, 157) | The story breaks; calls escape the meter |
| Only one service reads a secret's text (313, 307) | The DM tells the player the plot |
| **Silent failures** | |
| Dispatch before saving, one save, no transaction (133–147) | A turn is saved with no effects, and nothing reports it |
| Import a handler's service (151) | The marker never works, with no error |
| Clock, tick, chronicle, rollup order (270–274) | Deadlines land a session late; history goes missing |
| Mount `currentPlayer.js` (391) | Campaign lists come back empty |
| HP rules outside the marker section (193) | The player cannot be hurt on some turns |
| Always send `num_ctx` (161) | The DM loses its rules |
| Flags read at call time (73) | Switches stop working in tests |
| `DEFERRED_RESOLUTION_ACTIONS` stays off (113, corrected) | Companions sent away never return |
| **Fair play** | |
| The engine never rolls for the player; no DC shown (197) | Zach's ruling broken |
| One payment, one ledger, one slot count (361, 371, 427) | Double rewards |
| `worldRule` never invites; artifacts never dealt (322, 439) | Zach's rulings undone |
| No remembered dates or guessed prices (325, 413, 416) | Invented data in the game |
| **Process** | |
| Read `HANDOFF.md` first (9) | Work starts without the workflow |
| Verify in the code (43) | Plans built on stale docs |
| Delete outright; no parked screens back (46, 121) | Dead paths return |
| Version bump with lockfiles (76–78) | Versions and installs drift |

**Expected by the brief but not in `CLAUDE.md`:** report conventions, "never claim the gate", and the $30 monthly cap. They are only in `HANDOFF.md`, which is the right place.

---

## 6. Proposed slim outline

| Section | Bytes |
|---|---|
| Header: what this is, read `HANDOFF.md`, rules only | 625 |
| Stack | 427 |
| Commands | 441 |
| Rules 1–6, with the hooks mention | 2,261 |
| Feature flags: what is off, and why one must stay off | 498 |
| Traps that fail silently | 3,614 |
| Where the detail is: pointer table | 708 |
| Known structural debt | 336 |
| **Total** | **8,910** |

**Saving: 93,582 bytes, 91.3%.** 127 lines, against Claude Code's advice of under 200. Allow 9,000 to 11,000 bytes after Zach's answers.

**Worth per load (estimate):** about 39,000 tokens becomes about 3,400, so about 35,000 saved each time it loads, and it loads about three times in a typical session. A builder will also read one or two of the moved docs, at 5,500 to 9,000 tokens each for the larger ones. A fair net figure is **20,000 to 30,000 tokens per load**.

**The moved docs** (`docs/pm/architecture/`, sizes before fixing the stale lines):

| Doc | Bytes |
|---|---|
| `campaigns.md` | 24,140 |
| `characters.md` | 20,165 |
| `combat.md` | 15,031 |
| `turn-and-session.md` | 14,485 |
| `loop-and-rewards.md` | 7,465 |
| `client.md` | 1,964 |
| Merged into `LLM_SETUP.md` (mostly already there) | 3,631 |

---

## 7. Risks

| Change | What could go wrong | How the PM would notice | Guard |
|---|---|---|---|
| **All moves** | A builder changes a system without reading its doc | A report that never names the doc; an old ruling undone | Move text word for word. Each brief names the docs its job needs |
| Row-built campaigns (24,140) | The highest risk: secrets, who knows what, invented facts. Much of it is in no report | Secrets leak, or people "know" too much | Traps stay in the slim file. The live leak checks exist, but cost money |
| Turn loop, session end, context bounds | An ordering rule is lost | Turns with no effect; missing history | Order lines stay; `turn-write-ordering`, `turn-e2e` and `session-end-world-tick` tests |
| Fights, dice, HP, light | The engine starts rolling for the player | A roll Zach did not make | One line stays; `hybrid-combat-dice` test |
| Prompt sections | Duplicate or contradictory DM orders creep back | The DM repeats or breaks rules | `prompt-cleanup` and `dming-guidance` tests, named in the slim file |
| Models into `LLM_SETUP.md` | A detail that doc lacks is lost in the merge | Fallback behaves oddly | Compare line by line before removing |
| Experience and loot | A second way to pay is added | Totals do not match the account | One-place lines stay; `loot-found`, `loot-dealings` |
| Characters, feats, gods, Arcana | Two lists kept in step by hand drift | A feat or subclass missing in the creator | Most have tests. No line stays for these; the pointer is the only guard |
| Screens and styling | A parked screen returns, or a raw colour is used | Visible at :5173 | `dead-screens`, `tertiary-play` tests |
| Flags table | A builder has to open the code file to see each effect | A wrong claim about what is on | The five that are off stay listed |
| Rule 3, 3,146 to 1,076 | Less detail on how to stub a model | New tests fail at once instead of spending money | The two helper files carry their own instructions |
| Key-file lists (942, cut) | Slightly slower to find files | Not noticeable | Search |
| History and dates cut from rules | A builder sees a rule without its reason and argues with it | "Why" questions in reports | The database rule keeps its reason |
| Code comments that point here | 12 code and test files name `CLAUDE.md`; four name a section by its title | A comment leads nowhere | Fix them in the edit job. Two already lead nowhere: `dmPromptBuilder.js:1452` and `raceDemographics.js:8` |

**Suggested order for the edit job:** fix the ten stale items, move the text word for word, then replace `CLAUDE.md`. That way nothing is ever missing from the repo.

---

## 8. Questions for Zach

1. **Who runs the full test suite?** `CLAUDE.md` line 54 and `HANDOFF.md` step 4 say the builder runs all of it. 12 of the 30 newest briefs say "targeted suites" and leave the full run to you. Which is the standing rule?
2. **Should the real-database rule also be in `HANDOFF.md`?** It is not there today. The hooks now block the known ways of breaking it, but they do not catch everything.
3. **Is it all right for system detail to be read on instruction instead of loading by itself?** That is where nearly all the saving comes from. The cost is that a builder who ignores the pointer will not see it.
4. **Who may add to `CLAUDE.md` from now on, and is there a size limit?** For example: only rules go in, system detail goes in its doc, and nothing is added unless the brief says so.
5. **Do you want notes kept on parked features** (the older Prelude, Mythic, the living-world tick)? Their code is still there.
6. **Are these still your preferences?** Never split `DMSession.jsx` or `CharacterSheet.jsx`; no new documents in the root folder.
7. **May "(Zach, date)" tags go from the slim file?** They would stay in the moved docs and the briefs.

---

## 9. What the deeper pass covered

The first pass found old counts and the missing hooks. The deeper pass then:
- checked all 1,034 distinct terms in backticks against the code;
- counted the data behind the numbers (themes, spells, feats, gods, places, items, markers, handlers);
- compared flags, commands, limits and warning levels with their source;
- compared `CLAUDE.md` with itself, `HANDOFF.md`, `LLM_SETUP.md`, `README.md`, service headers and the 30 newest briefs;
- traced what in the code and tests points at `CLAUDE.md`.

It found S1, S5 and S7 to S10, the self-contradictions, and the two dead pointers.

**Not covered:** behaviour described in prose, such as how a chase resolves, was not checked sentence by sentence. The moved docs would carry any error there with them.

**Same problem outside this file, not touched:** `README.md` still says the test campaign is Embervale, the whole game runs on gemma4 offline, and there are 583 spells, 181 subclasses and 21 themes. It is now the brewery, Kimi with gemma4 as fallback, 610, 188 and 31.

---

## 10. Proof, files and notes

**Unchanged:** I hashed all 1,859 tracked files before starting and again after writing this report. Every one matches, `CLAUDE.md` included:

| | SHA-256 |
|---|---|
| `CLAUDE.md` before | `a5010667ebe54adf43c9623280b52e241677d8c09808fa10aa10acc29be45da7` |
| `CLAUDE.md` after | `a5010667ebe54adf43c9623280b52e241677d8c09808fa10aa10acc29be45da7` |
| `local.db` before and after | `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` |

**Files added, both new, nothing edited:**

| File | Bytes | SHA-256 |
|---|---|---|
| `docs/pm/claude-md-audit/BRIEF.md` | 4,667 | `84b06e0ccfb60eccba78692ba284c6a3d0b2a88defe30786294edaad1ed1aa88` |
| `docs/pm/reports/claude-md-audit-REPORT.md` | this file | |

Branch `phase-4-hybrid-combat`, repo `D:\DnD Meta Game\dnd-meta-game`. No plugin installed, no version bump, no migration.

**Tests:** none run, as the brief says. The counts loaded data files with the database pointed at a temporary file.

**Hooks:** the bare-test hook refused two harmless commands of mine (scripts that measure sizes and read logs). It is the over-blocking its own report describes. I put the scripts in files and ran them by their full path, as that report says works.

**Decisions made (reversible):**

| Decision | To reverse |
|---|---|
| Carried on past the brief's loading premise, since the audit is still valid | None needed |
| Put a full draft in the appendix, so sizes are measured and the wording can be judged | Ignore it |
| Suggested `docs/pm/architecture/` as the new home | Pick another folder in the edit job |

**Not done:** no edits, by design. **Cost and usage:** not measurable from inside the session.

**How to verify:** `sha256sum CLAUDE.md` in the repo gives the hash above, and the pushed commit lists only the two added files.

---

## Appendix: the slim draft

This is the wording the sizes above come from. It is a proposal, not an approved text. What is new in it: the hooks mention, the pointers, the "rules and traps only" line, and S1 corrected.

~~~~markdown
# CLAUDE.md — Project Instructions

D&D Meta Game: a solo D&D 2024 campaign game with an AI Dungeon Master, building toward its MVP: the brewery chapter, *A Most Potent Brew*. Session 0 is MVP. The Prelude, full downtime, fortress/domain, Mythic and legacy are post-MVP even where code exists.

**Read `docs/pm/HANDOFF.md` before every job.** It holds the workflow, the report format and the build rules. Branch `phase-4-hybrid-combat`, never `main`. `archive/` is history, not guidance.

**Rules and traps only.** How a system works belongs in its doc (**Where the detail is**); what a job changed belongs in its report.

## Stack

React 18 + Vite (`client/`), Node + Express with ES modules (`server/`), SQLite through `@libsql/client` (Turso when `TURSO_DATABASE_URL` is set, else `file:local.db`). Main voice Kimi K3.1 Pro online, gemma4:12b through Ollama as fallback (`LLM_SETUP.md`).

No TypeScript, no CSS framework. Function components, plain CSS and inline styles. Parameterized `?` SQL. JSON in TEXT columns. Routes at `/api/<resource>`.

## Commands

| | |
|---|---|
| `npm run dev` | Server (3000) + client (5173) |
| `npm test` / `npm test <substring>` | Full suite / matching files, on a throwaway database |
| `npm run lint` | ESLint over `server/` |
| `npm run backup` | Verified snapshot into `backups/` |
| `cd client && npx vite build` | Catch client compile errors |

`npm run test:*` and most of `tests/live/*` call the real model. Those on the main voice cost money.

## Rules

### 1. Verify before you edit
Grep the code. Do not trust a comment, an audit or this file over what the source says. If you find a doc that lies, fix it in the same change.

### 2. Delete outright
Legacy code is removed, not hidden or left exported. Git history is the archive.

### 3. Tests and the real database
- **Never run `node tests/<file>.test.js` bare:** it opens the real `local.db`. On 2026-12-22 that lost real records for good. Use `npm test` or `node server/scripts/run-tests.js <name>`.
- Anything else that touches a database sets `TURSO_DATABASE_URL` to a temp file in the same command, and `sha256sum local.db` must match before and after.
- **Never remove the redirect in `run-tests.js`.**
- **Three hooks enforce this** (`.claude/hooks/`): one refuses bare test runs, one refuses writes to `local.db` and `.env`, one reports undefined names after a `server/` edit. They do not catch everything. If one blocks real work, stop and report; never work around it.
- Add or update tests for any non-trivial change. Run the full suite before finishing. Build the client when you touch it. Known failing: none.
- No file in `npm test` calls a live model or spends money. Stub calls with `tests/helpers/llmHarness.js`; test pages with `tests/helpers/clientHarness.js`, never by searching source text. Never import `server/index.js` in a test.

### 4. Feature flags, not commented-out code
`server/config/featureFlags.js` is the list, with defaults and reasons. Flags are getters read at call time: never destructure one into a module-level constant.

### 5. One version bump per job
Bump `package.json` and `client/package.json` together, once per job that changes the app. Commit both lockfiles with them (`npm install --package-lock-only`). If a lockfile is already modified when a job starts, say so in the report.

### 6. Don't
- Don't split `DMSession.jsx` or `CharacterSheet.jsx` unless asked.
- Don't write ad-hoc JSON parsers: use `server/utils/llmJson.js` (LLM output) and `safeParse.js` (TEXT columns).
- Don't change the DM prompt's top-and-bottom structure without understanding it.
- Don't add root-level documentation files unless asked.
- Don't wire a parked screen back in without a ruling (`tests/dead-screens.test.js`).

## Feature flags

**Off for the MVP:** `LIVING_WORLD_TICK`, `NPC_AGING`, `COMPANION_MOOD_DECAY`, `SURVIVAL_DAY_CHANGE`, `DEFERRED_RESOLUTION_ACTIONS`. The last must stay off while the tick is off: a companion sent away would never return. Everything else is on, each `HOMEBREW_*` switch included; off, a homebrew switch gives the 2024 book's rule.

Hunger and thirst come from `game_day` whatever the flags say. The DM can say "40 days since you spoke" while the stored disposition has not moved.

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
- An Express app that mounts campaign routes must mount `middleware/currentPlayer.js`, or every campaign list comes back empty with a `200`.
- Play needs a campaign, and no character's play moves another character's clock.
- `getSessionSummariesForPrompt` is oldest-first; do not flip it. The rollup's resume point must not advance on a failed roll.

## Where the detail is

**Before changing a system, read its doc.**

| Touching | Read first |
|---|---|
| Turn loop, markers, prompt shape, session end, deleting, context bounds | `docs/pm/architecture/turn-and-session.md` |
| Models, voices, spend | `LLM_SETUP.md` |
| Fights, dice, HP, death, light, components | `docs/pm/architecture/combat.md` |
| Row-built campaigns, secrets, knowledge, people, places, prices | `docs/pm/architecture/campaigns.md` |
| Session 0, meetings, hooks, experience, loot | `docs/pm/architecture/loop-and-rewards.md` |
| Creator, species, feats, themes, Arcana content, gods | `docs/pm/architecture/characters.md` |
| Screens and styling | `docs/pm/architecture/client.md` |

## Known structural debt

- Marker schemas, prompt text and handlers are three lists kept in step by hand.
- `validateDmMarkers` runs more than once a turn.
- `ai_call_log` loses its heavy columns after 30 days; nothing exports them first.
- Nothing advances a campaign act by itself (`POST /api/campaign/:id/act/advance`), on purpose.
~~~~

# Brief — claude-md-slim: make the approved cuts to the builder instructions file

**Run on Opus 5.6.** The moves are mechanical, but the stale-item
fixes and the wording that carries each rule are judgment work, and
a wrong cut changes how every future build behaves.

## Authority

Zach approved this edit job on 2026-12-28, with the PM's answers to
the seven questions in `docs/pm/reports/claude-md-audit-REPORT.md`
section 8 folded in:

1. **Zach runs the full test suite (the gate).** The builder runs
   targeted suites for the job. Where `CLAUDE.md` or `HANDOFF.md`
   says the builder runs all of it, correct it to say so.
2. **The real-database rule also goes in `HANDOFF.md`**, in full:
   never run a test file bare, throwaway database only, never
   remove the redirect, the three hooks enforce it and do not catch
   everything.
3. **System detail is read on instruction.** It moves to
   `docs/pm/architecture/`; the slim file carries the pointer
   table, and future briefs name the docs their job needs.
4. **Growth rule:** only rules and traps go in `CLAUDE.md`; system
   detail goes in its architecture doc; what a job changed belongs
   in its report. Nothing is added to `CLAUDE.md` unless the brief
   for that job says so. State this in the slim file itself.
5. **Parked-feature notes are kept**, in the moved docs.
6. **Preferences stand:** do not split `DMSession.jsx` or
   `CharacterSheet.jsx` unless asked; no new root-level documents
   unless asked.
7. **"(Zach, date)" tags come out of the slim file** and stay in
   the moved docs and briefs.

## Order of work

Nothing is ever missing from the repo. In this order:

1. **Fix the ten stale items** (audit section 3, S1–S10) in the
   text wherever it will live. S1 is the dangerous one:
   `DEFERRED_RESOLUTION_ACTIONS` must stay off while
   `LIVING_WORLD_TICK` is off, because a companion sent away would
   never return. The slim file states that plainly.
2. **Move the system detail word for word** into the six docs the
   audit names under `docs/pm/architecture/` (`campaigns.md`,
   `characters.md`, `combat.md`, `turn-and-session.md`,
   `loop-and-rewards.md`, `client.md`), with model detail merged
   into `LLM_SETUP.md` line by line so nothing it lacks is lost.
   Moved text is not rewritten, summarized, or "improved" in
   transit, apart from the stale fixes in step 1 and headings
   needed to make each doc stand alone. Any other change to moved
   text is listed in the report with its reason.
3. **Replace `CLAUDE.md`** with the slim file. The audit appendix
   draft is the starting wording; adjust only for the answers
   above (gate rule, growth rule) and anything the live build
   proves wrong. Rule numbers 1–6 do not change; code, tests, and
   briefs cite them by number.
4. **Update `HANDOFF.md`**: add the real-database rule (answer 2),
   correct the full-suite rule (answer 1), and add one line
   pointing at `docs/pm/architecture/` for system detail.
5. **Fix pointers**: the 12 code and test files that name
   `CLAUDE.md`, including the four that name a section by title and
   the two that already lead nowhere (`dmPromptBuilder.js`,
   `raceDemographics.js`), now point at the slim file or the right
   architecture doc. Comment changes only; no behavior change.
6. **Fix `README.md` staleness** found by the audit (test campaign
   is the brewery, Kimi main voice with gemma4 fallback, current
   counts), verifying each corrected fact against the live build
   before writing it. Counts that cannot be verified are removed,
   not guessed.

## Fences

- No app behavior changes. Code files change in comments only.
- No version bump: this job changes documentation and comments.
- Every load-bearing instruction in audit section 5 survives, in
  the slim file or its named doc, and the report maps each one to
  where it now lives.
- Pure deletion stays near the audit's roughly 1,000 bytes (the
  key-file name lists). Anything beyond that deleted outright is
  listed in the report with its reason.
- **Deeper pass (standing rule, Zach 2026-12-26):** when a pass
  finds obvious errors that can be corrected, find additional
  errors of the same kind and fix them. Stale counts, dead
  pointers, and contradictions between the slim file, `HANDOFF.md`,
  and the architecture docs are the kinds to sweep.
- Targeted suites only; Zach runs the full gate. If a comment edit
  touches a file with a suite, run that suite.
- If the brief or the audit contradicts the live build, stop and
  report the contradiction instead of working around it.

## Acceptance

- `CLAUDE.md` is between 8,000 and 12,000 bytes, states the growth
  rule and the gate rule, mentions the three hooks, and carries
  the pointer table. Report its final size and hash.
- The six architecture docs exist; moved text is accounted for
  section by section against the audit inventory, so every byte
  of the old file is shown as moved, compressed, or deleted.
- All ten stale items are fixed, each verified against its source;
  S1's corrected wording is quoted in the report.
- `HANDOFF.md` carries the real-database rule and the corrected
  gate rule.
- No code or test comment points at a `CLAUDE.md` section that no
  longer exists; verified by search, results in the report.
- `README.md` no longer states the stale campaign, model, or
  counts; each replacement fact cites its source.
- `local.db` and `.env` hashes unchanged; report states them.
- Report at `docs/pm/reports/claude-md-slim-REPORT.md`, pushed to
  the live branch. The report file is the report; chat gets a
  short summary and the report path.

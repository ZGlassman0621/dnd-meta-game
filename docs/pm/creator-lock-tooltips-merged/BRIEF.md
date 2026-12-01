# BRIEF — Creator lock, immersion cleanup, and tooltip rewrite application (merged)

**Place this brief at:** `docs/pm/creator-lock-tooltips-merged/BRIEF.md`
**Report to:** `docs/pm/reports/creator-lock-tooltips-merged-REPORT.md`
**Source document:** `TOOLTIPS-REWRITE.md` (Zach's external rewrite,
Minimum viable product sections only) — place it at
`docs/pm/creator-lock-tooltips-merged/TOOLTIPS-REWRITE.md` if it is
not already in the repo.

## Goal (in play)

A finished character's species, class, and subclass can't be changed
after creation. Every player-facing word in the creator and the
MVP surfaces reads like it belongs in the world — rules shown in
full where needed, never provenance, ruleset labels, or computing
language. Two old controls that no longer belong are gone.

## Background

- This merges two previously separate jobs into one (Zach,
  2026-11-30, conserving the weekly builder allowance): the creator
  lock-and-cleanup brief (2026-11-29, amended) and the tooltip
  rewrite application. Order inside the job matters: **lock first**,
  then the wording that depends on it.
- Zach's rulings (2026-11-29): species, class, and subclass are
  locked after creation (today the commit route writes them for an
  existing character — the old tooltips said "never", the code
  allowed it); the 113 non-creator tooltips are handled
  entry-by-entry by the external rewrite, not blanket removal;
  on-page immersion breaks come out or are rewritten.
- Zach's calls (2026-11-30): the "DM: spellbook status" override is
  **pulled entirely** ("The DM side of the game no longer exists");
  the manual "End Combat" button is **removed** (the engine owns
  combat end).
- The immersion rule (Zach, scoped 2026-11-29): player-facing copy
  shows rules in full where necessary; never provenance, ruleset
  labels, or computing language (servers, computers, AI, computing,
  submission). Screen-reader labels are player-facing too.
- The rewrite was PM-reviewed 2026-11-29: bulk clean, rules numbers
  preserved, **four entries must be corrected before applying**
  (below). Zach's printed book settles any exact-wording difference;
  the 2024 book wins on conflict; never invent rules text.

## Items

### 1. Lock species, class, and subclass after creation

- For a committed character (not a draft), the save/commit path
  refuses any change to species, class, or subclass: server refuses
  (400, plain reason), nothing partially saved. Drafts remain fully
  editable. Scores, skills, and spells editability is unchanged —
  pin it in tests so the lock does not spread.
- The edit UI must not offer the change as if it works (disable or
  state the lock in player-facing words; presentation is your call,
  the server refusal is the requirement).
- Known edge from 2026-11-27 (edit-mode class change doesn't update
  an existing `class_levels` record) becomes moot for class once
  locked; report if anything else still touches it.
- Tests (behavior, not source checks): committed change refused
  with nothing saved; draft change works; scores/skills/spells
  edit still works.

### 2. On-page immersion cleanup (creator)

- Work from the tooltip-rewrite report's "Not done / still open"
  list (`docs/pm/reports/tooltip-rewrite-REPORT.md`), including at
  least: Stage 5 "Server-derived at save: …" and "No starting-gold
  value in X's book"; Stage 5 starter lines "not 2024 book text";
  Stage 4 "The server served a…", "the registry entry is the
  authority", "no origin feat grants an ability-score increase in
  2024"; Stage 1 "as written in the book", the "Coming after the
  MVP" notes and variant chips' screen-reader labels repeating
  them; Stage 6 "worked out by the server at submit"; the shell's
  "Stages 1–6 built".
- The rewrite's closing page-text list adds at least: Stage 4/6
  ledes ("edit mode", "finals recompute", "Committing flips this
  draft"), spellbook/rest/AI status lines ("priced by the server",
  "Local model (Ollama)", "AI Offline"), creator help lines ("from
  Eberron", "not from a fixed list", "No gold modifier recorded",
  "Free text"), party builder ("NPC profile", "Race" where the app
  says "species"), labels ("Bank" / "Clear bank", "Roll math").
  Fold those in. Survey for siblings (fix-as-you-find-it); report
  every string touched, before/after.
- Stage 5 / Review contradiction: Stage 5 calls age, height,
  weight, build, eyes, hair, skin "Optional"; Review requires all
  seven. Fix the Stage 5 copy to match the requirement; do not
  change the requirement.
- Tests: extend the tooltip sweep to creator on-page text (pinned
  banned-phrase list, mutation-checked); Stage 5 no longer calls
  the seven fields optional.

### 3. Pull the two controls

- **"DM: spellbook status" override: remove entirely** — the
  control, its label, and any player-facing surface. If the
  underlying status is set anywhere else in play, report where;
  do not invent a replacement control.
- **Manual "End Combat" button: remove.** Combat ends by engine
  resolution only (built 2026-11-23). If any test or flow depends
  on the button, rework it to the engine path and report it.

### 4. Apply the tooltip rewrite (MVP sections), with four corrections

Apply `TOOLTIPS-REWRITE.md` (Minimum viable product sections only)
entry by entry — keep/rewrite/remove verdicts as written — **except**
these four, corrected:

1. **Exhaustion (Appendix 6, six rows).** The rewrite keeps the
   older ladder (disadvantage, halving). The engine runs the
   current rules (test-verified 2026-10-26): each level −2 to
   every d20 test, Speed −5 feet per level, level 6 death, long
   rest reduces by 1. Corrected rows (cumulative):
   - 1: Weary. −2 to every d20 test. Speed reduced by 5 feet.
   - 2: Flagging. −4 to every d20 test. Speed reduced by 10 feet.
   - 3: Spent. −6 to every d20 test. Speed reduced by 15 feet.
   - 4: Failing. −8 to every d20 test. Speed reduced by 20 feet.
   - 5: Unable to go on. −10 to every d20 test. Speed reduced by 25 feet.
   - 6: Death.
   Confirm totals against the live condition code at apply time.
2. **Manual ability-score method.** The rewrite invents a d20 roll.
   Manual is free entry, 3 to 18. Corrected text: "Point Buy:
   spend 27 points to raise your scores from 8, to no more than 15.
   Standard Array: place 15, 14, 13, 12, 10, and 8 as you see fit.
   Manual: enter your own scores, from 3 to 18. If you switch
   methods, any score the new one doesn't allow is reset."
3. **Edit buttons (roster + character sheet).** Apply only after
   item 1's lock lands (same job, in order): "Edit this character.
   Species, class, and subclass cannot be changed. Level,
   experience, belongings, and gold stay as they are."
4. **Companion death-save button.** "Their death save is rolled for
   them. A 10 or higher is a success. A 20 revives them with 1 hit
   point. A 1 counts as two failures."

Verify at apply time (from the PM review): six trimmed spellbook
texts still stand alone where they appear; subclass-choice levels
(Appendix 4) against live class data; homebrew class facts
(Appendix 3) against live class data; one equipment-slot template
renders for every slot it covers. Report each check.

Also: once the lock exists, kept creator tooltips may again say
species/class/subclass are locked (the tooltip job dropped those
claims because they were false) — restoring that wording, in
player-facing words, is in scope.

### 5. One docs line

- `CLAUDE.md`, "Session end" section: it still says days come from
  `calculateGameTimeAdvance`, which was retired. Correct it to the
  live path. (Flagged by the downtime builder 2026-11-29.)

## Fences

- No interface redesign — that is a later job. No new tooltips
  beyond the rewrite's verdicts. No mechanics changes beyond the
  lock refusal and the two removals.
- Minimum viable product sections of the rewrite only (Zach's
  scope). Post-MVP sections are not applied.
- The 2024 book wins on conflict; never invent rules text.
- Gate: full `npm test` green. No per-job browser pass — list the
  final-test checks in the report.

## Acceptance criteria

- Committed species/class/subclass change refused, nothing saved;
  drafts and scores/skills/spells unaffected.
- No banned provenance/computing phrases in creator on-page strings
  (sweep green, mutation-checked).
- Both controls gone; no dangling references.
- Rewrite applied with the four corrections; verify-at-apply checks
  reported.
- Full `npm test` green on your run; suite counts in the report.

## Report

Handoff §3 format, plus: lock behavior evidence; every on-page
string touched (before/after); rewrite entries applied/corrected/
skipped with reasons; the two removals' blast radius; final-test
checks; builder choices with reversal costs, flagged for veto.

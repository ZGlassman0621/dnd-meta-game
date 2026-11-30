# BRIEF — Campaign rolling build: next chapters from what actually happened

**Place this brief at:** `docs/pm/campaign-rolling-build/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-rolling-build-REPORT.md`

## Goal (in play)

When a chapter ends, the next one is built from the game that was
actually played — who lived, what was refused, which secrets
surfaced, what the player promised — not from a plan written before
session one. The campaign can run chapter after chapter without the
world forgetting itself.

## Background

- Built and green: job 1 (skeleton/formats/validators/templates),
  play slice (rows, current-chapter prompt, engine-predicate exits,
  situation clock, secret quarantine, defeat outcomes), fill
  (grouped planner calls, sense validators, repair, circuit
  breaker, telemetry). v1.0.234, commit `b530f30`.
- Today a row-built campaign is **one chapter**. Chapter advance
  exists; there is no next chapter to advance to.
- Six blind reviews (2026-11-29) were unanimous on this job's core
  risk: building chapter N+1 from a prose chronicle summary is a
  telephone game — the same 12B model compresses, softens, and
  invents. The agreed bound: the engine already detects the events
  that matter (quest states, deaths, refusals, reveals, places,
  clock ticks). **Write those to a structured ledger and build from
  the ledger.** Model-written summaries are for the player to read
  and are never fed forward as truth.
- Zach's rulings in force: refusal means re-approach (a refused
  approach's *reason* — the moral line — must survive into later
  chapters); the situation clock; secrets quarantined (no secret
  text in any prompt/page); trust the validators; the engine never
  rolls for the player; nothing mechanical is narrative-only.
- Two PM decisions from the fill report fold into this brief:
  (1) the DM sees **all** motivations (all-or-none — showing only
  non-holders would reveal holders; motivations are hint-checked
  public text written by a call holding no secret); (2) the DM sees
  the **stored checks** for the current place/quest (engine still
  resolves rolls; difficulty stays hidden from the player).

## What to build

### 1. The event ledger (engine-written, append-only)

- A structured, append-only record of typed facts the engine
  already detects: quest offered/accepted/refused (with approach
  axis refused)/resolved/failed; person died/fled/joined/departed;
  place entered/discovered; item acquired/lost; secret surfaced
  (to whom); clock ticked (which step); promise/commitment made
  (explicit player agreement only — your mechanism, stated);
  chapter advanced (by which exit).
- Every ledger fact carries an audience scope (public / person /
  secret) so secrets stay filtered in the ledger exactly as in
  play. A secret surfacing is recorded as an event; the secret's
  text never enters the ledger.
- Belief vs truth where it matters: "player was told X" is not "X
  is true." Keep the distinction in the event types you define;
  state them in the report.
- The ledger is the source of truth for chapter building. Any
  prose summary remains player-facing only.

### 2. Open-threads ledger

- Planted secrets, cross-chapter hooks, unresolved debts/promises,
  and living antagonists are carried as first-class rows with
  status. Each chapter build validates them: a thread resolves,
  is carried with a stated earliest chapter, or fails the build by
  name. Silently dropping one is a build failure, not a play
  disappointment.
- Campaign spine, minimal form: at campaign creation the skeleton
  rolls 2–3 arc threads (antagonist, long-lived secret, escalating
  situation) with earliest chapters. Each new chapter must
  reference at least one open thread (checkable by id) and may
  close one.

### 3. Rolling chapter build

- At campaign creation, roll skeleton entries for the chapters
  ahead (level bands continue from chapter 1's band; count is your
  call, stated — enough that advance never waits on a skeleton).
  Only chapter 1 is filled at creation.
- At chapter advance, fill the next chapter from: its skeleton
  entry + the event ledger (relevant slice by entity/thread, not
  the whole history) + open threads + current row states (who is
  alive, where people are, quest states). **No prose chronicle in
  the planner prompt.** Ledger text that originated as player or
  DM prose is delimited as data, never instructions.
- Budgets re-rolled from the character's **actual** level at the
  boundary, not the planned band.
- Slots invalidated by the ledger (a person the skeleton wanted is
  dead; a place is destroyed) are re-rolled deterministically by
  code from the seed — the model only ever sees a consistent
  skeleton. New slots cannot reference dead people or destroyed
  places (validator, by id).
- Fill uses the fill job's machinery unchanged (grouped calls,
  sense validators, repair, circuit breaker, telemetry). Build
  states and the failed-build gate apply per chapter: a failed
  next-chapter build is shown as failed, never silently templated
  whole.
- Latency: the next chapter builds at the boundary. If a full build
  at the boundary is slow enough to hurt, you may pre-fill
  ledger-independent pieces (new places/people) during the current
  chapter — your call, measured and stated. The cold model load
  (~190s, spike) is a known cost; do not hide it.

### 4. Re-approach, live

- A refused approach (explicit decline, as built) triggers a fresh
  approach fill against the same quest, model-written through the
  fill machinery, respecting the refused axis (a refused violence
  approach is never re-offered as violence). Cap stands: two fresh
  approaches per quest, then the situation clock moves things.
- Pre-generate the first backup approach at chapter build (different
  axis) so the first refusal is instant; call the planner live only
  if both are refused. (Blind-review recommendation; if you judge
  the live call fast enough, measure and state it instead.)

### 5. Fold-ins from the fill report

- **Motivations reach the DM, all of them.** The current-chapter
  prompt includes every person's motivation. Secret-holders'
  motivations come out of quarantine (they are hint-checked public
  text); secret *content* stays locked exactly as now. The canary
  must still pass: no secret text in any prompt.
- **Stored checks reach the DM** for the current place and active
  quests (skill, difficulty, purpose). The engine still resolves
  every roll; difficulty numbers never reach the player-facing
  math panel (Zach's ruling stands).

### 6. Tests

- Ledger: every event type written by its engine event; audience
  filtering (a secret-scoped fact never appears in a public slice).
- Rolling build: a chapter-2 build from a chapter-1 ledger where
  (a) a skeleton-wanted person died — re-rolled, not resurrected;
  (b) an approach axis was refused — never re-offered; (c) an open
  thread is carried and referenced; (d) a dropped thread fails the
  build by name; (e) budgets follow actual level, not planned band.
- Re-approach: refusal produces a fresh approach on a different
  axis; cap enforced; pre-generated backup served without a call.
- Fold-ins: motivations present for holders and non-holders alike;
  canary green; checks present for current place/quest only.
- Live probe if the harness allows: play brewery chapter 1 to an
  advance (stubbed turns are fine), build chapter 2 with the real
  model, confirm the dead stay dead and no secret text leaks. If
  it can't run, say so plainly.

## Out of scope

- Seed-document ingestion pipeline (later job). The brewery outline
  stays hand-authored; chapter 2+ for the brewery campaign is
  rolled/filled, not converted from any document.
- Secret mask/payload split and reveal events (later job). Secrets
  remain quarantined; surfacing is recorded as an event only.
- Knowledge-flag matrix (later job). Audience scopes on ledger
  facts are the minimal form, not the matrix.
- The creator lock-and-cleanup job (separate, already packaged).
- DMG budget confirmation (separate input from Zach's book).
- UI beyond what advance/build states need; the MVP-only interface
  build is a later job.

## Acceptance criteria

- A brewery campaign advances from chapter 1 to a model-filled
  chapter 2 built from the ledger; the dead stay dead, refused axes
  stay refused, open threads carry.
- No prose chronicle reaches any planner prompt (test or code-path
  evidence stated in the report).
- A dropped open thread fails the build by name.
- Motivations and stored checks reach the DM as specified; canary
  green.
- Full `npm test` green on your run; suite counts and telemetry
  for the chapter-2 build in the report.

## Verification

Run the full `npm test` yourself and iterate to green. Report the
live-probe result (or its absence) plainly. No :5173 check required
(final test covers it) — state the browser steps for the gate anyway.

## Decisions already made (do not re-decide)

- Ledger, not chronicle: structured engine events are the only
  truth fed forward.
- Open threads resolve, carry with an earliest chapter, or fail
  the build by name.
- Budgets from actual level at the boundary.
- Invalidated slots re-rolled by code, deterministically.
- Re-approach cap: two fresh approaches per quest; refused axis
  never re-offered.
- DM sees all motivations; DM sees stored checks; secrets locked;
  difficulty hidden from the player.
- Trust the validators — no human review gate.

## Report

Handoff §3 format, plus: ledger event types and audience scopes;
spine shape; how many skeleton chapters are pre-rolled; boundary
latency measured (and any pre-fill call); re-approach serving
(pre-generated vs live, measured); telemetry for chapter-2 builds;
builder choices with reversal costs, flagged for veto.

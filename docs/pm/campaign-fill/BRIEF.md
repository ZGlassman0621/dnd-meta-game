# BRIEF — Campaign fill: the model writes the chapter pieces

**Place this brief at:** `docs/pm/campaign-fill/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-fill-REPORT.md`

## Goal (in play)

A new campaign's chapter is written by the in-game model — people
with real motivations, quests with real approaches, places with
character — instead of template prose. Everything the play slice
proved still holds: rows, gates, clock, defeat outcomes. The
templates become the floor, not the product.

## Background

- Job 1 (skeleton, formats, validators, templates) and the play
  slice (rows, current-chapter prompt, engine-predicate exits,
  situation clock, secret quarantine, defeat outcomes) are built
  and green (v1.0.233, commits `176584f` + `6a8853b`). Chapters are
  currently template-filled.
- The measurement spike (commit `85cfb61`, report
  `campaign-fill-spike-REPORT.md`) measured the fill shapes on this
  hardware with gemma4:12b (digest
  `6114515d63c17436a7c0417d82820ac65ad643e2806c5a3c89cb62846436ed0b`,
  Ollama 0.40.18): per-slot 99.3% first-pass valid; **per-chapter
  100% (259/259), half the wall-clock (17.4s vs 36.2s per chapter),
  less repetition, far fewer sense errors.** Schema enforcement:
  every keyword held except `uniqueItems` (silently ignored).
  Over-long prompts are refused (HTTP 400), not truncated. The
  spike harness is in `spike/campaign-fill/` (throwaway; reuse its
  schemas/prompts as a starting point, do not depend on it at
  runtime).
- Sense problems the spike found passing every validator — this job
  must close them:
  1. Check purpose contradicts the check (18% per-slot, 2%
     per-chapter): the engine would roll the wrong skill.
  2. Visible motivations hint at secrets (130/162 per-slot people
     with secrets): public text leaks that a secret exists.
  3. Repetition (per-slot: half the places reuse a monster set;
     giant rat 129/202 dangers; "heirloom" in 58/200 people).
  4. Pronoun/gender contradictions (14/72) — the spike prompt never
     carried rolled species/gender.
- Zach's rulings in force: campaign building lives in the single
  in-game model (this job is that building, at chapter scope);
  trust the validators, no human review gate; secrets stay out of
  all prompts/pages (quarantine from the play slice stands);
  refusal means re-approach; the situation clock stands; the
  engine never rolls for the player; nothing mechanical is
  narrative-only; homebrew stays separate from 2024 rules.

## What to build

### 1. Planner fill, grouped calls

- The local model, in a separate planner role (never the DM role),
  fills a chapter's slots in **grouped calls**: one call per
  slot-type group (all people, all quests, all places, plus the
  chapter record) — or one call per chapter if you judge the spike
  numbers support it better. **Your call, stated in the report with
  the evidence.** Per-slot one-at-a-time is ruled out by the spike
  unless you measure otherwise in this job.
- Schema-forced output per call, built from job 1's slot formats
  (extend the spike's three schemas to every slot type the build
  seeds, including the chapter slot the spike skipped). Enums for
  every id/catalog choice. Mechanical fields (agenda tier, dealt
  name, reward tier, refusable, era, budgets, difficulty numbers)
  stay **out of the model's output** — code attaches them, as in
  the spike.
- Every call carries: the skeleton entries it fills, one-line
  digests of already-filled siblings (id, name, role, one clause —
  never full records, never secret text), each person's rolled
  species and gender, and a short fixed style card (region, era,
  tone, names already used). Keep prompts lean; state prompt sizes
  in the report.
- Settings: explicit context size on every call; temperature and
  seed logged per call; model digest pinned/recorded. Use the
  spike's settings (temperature 1.0, context 65,536) unless you
  measure a reason to change and say so.

### 2. Validate, repair, fall back — measured

- Job 1's validators judge every piece. Add the sense checks:
  - **Purpose-matches-check:** a check's stated purpose must agree
    with the check rolled (skill/ability coherence), by named
    failure.
  - **Motivation-doesn't-hint-secret:** lexical overlap between a
    secret's key nouns and any public field of the same chapter
    fails by name. (Secret text itself is written only to the
    secret table, as the play slice already stores it.)
  - **Slot similarity:** motivation/fact overlap between people in
    one chapter above a stated threshold fails by name.
  - **Approach-axis distinctness:** each approach carries a method
    tag (violence, deceit, stealth, negotiation, trade,
    investigation, magic, aid); tags within one quest must differ.
  - **Dead-slot:** every slot referenced by at least one other slot
    or the chapter exit, or it fails by name.
- Repair: **code repair first** (arithmetic, counts, nearest legal
  reference — never a model call). Then field-level model repair:
  regenerate only the failing field, passing fields frozen, named
  failure + legal values as feedback. **Two tries max**, then the
  template fills that field only. Same failure twice in a row =
  stop early, template the field.
- **Circuit breaker:** if more than 20% of a chapter's slots end
  templated, or the main quest templates, re-roll the chapter once
  with a new seed; if it happens again, the build fails loud
  (build state failed — never a silently bland ready chapter).
- Telemetry: log per fill (slot type, attempts, failure names,
  template or model, wall-clock, tokens). The report carries the
  aggregates: first-pass rate, fix rate per attempt, template rate
  per slot type, chapter wall-clock. If any slot type templates
  above ~25%, treat it as a prompt/schema bug and say so.

### 3. Wire into the build

- The play slice's build path (`campaignBuildService.js`) fills
  with the planner instead of templates for row-built campaigns.
  Transactional seeding, build states, and the failed-build gate
  unchanged. Templates remain the per-field floor.
- Two acceptance builds: (a) the brewery chapter from its existing
  outline, model-filled; (b) one generic chapter from the existing
  player-vision form inputs (no outline), model-filled. Both must
  seed, pass validation, and open Play.
- Old-blob campaigns untouched, as the play slice left them.

### 4. Tests

- Counted tests for every new named failure (purpose mismatch,
  secret hint, similarity, axis duplication, dead slot), each
  produced by a test.
- Repair-policy tests: code repair, field repair success/failure,
  early stop, per-field template, circuit breaker (re-roll once,
  then fail loud).
- Use the spike's recorded fixtures (`spike/campaign-fill/fixtures/`)
  where they exercise real shapes; note their limit (4 real
  failures, one kind) where they don't.
- A live probe like the play slice's: build the brewery chapter
  with the real model, play the opening turns, confirm no secret
  text in any logged call. If the probe can't run, say so plainly.

## Out of scope

- Rolling build (next chapters from what happened) — later job.
- Seed-document ingestion pipeline — later job. The brewery outline
  stays hand-authored data.
- Secret mask/payload split and reveal events — later job. Secrets
  remain quarantined; this job only adds the public-text hint check.
- Knowledge-flag matrix — later job.
- The creator lock-and-cleanup job (separate, already packaged).
- DMG budget confirmation (separate input from Zach's book; use
  current numbers, note sensitivity where it bites — the spike's
  only failures were cap-sensitive).
- UI beyond what the build path needs; the MVP-only interface build
  is a later job.

## Acceptance criteria

- Brewery chapter and one generic chapter build model-filled, seed
  transactionally, pass all validators (old + new), and open Play.
- First-pass validity, template rate, and chapter wall-clock
  reported from telemetry; template rate under the circuit-breaker
  line on both acceptance builds.
- Every new named failure produced by a counted test.
- No secret text in any prompt, page, or public field (canary from
  the play slice still green; hint check tested).
- Full `npm test` green on your run; suite counts in the report.

## Verification

Run the full `npm test` yourself and iterate to green. Report
telemetry aggregates and the live-probe result (or its absence)
plainly. No :5173 check required (final test covers it) — state
the browser steps for the gate anyway.

## Decisions already made (do not re-decide)

- Grouped calls, not per-slot (spike evidence). Grouping grain
  (per-type vs per-chapter) is the builder's call with evidence.
- Mechanical fields never in model output.
- Two repair tries max; code repair before model repair; template
  per field.
- Circuit breaker at >20% templated slots or a templated main
  quest: re-roll once, then fail loud.
- Secrets quarantined; hint check is lexical, not a reveal system.
- Trust the validators — no human review gate before Play.

## Report

Handoff §3 format, plus: grouping-grain call with evidence;
telemetry aggregates per slot type; threshold choices for
similarity (with reversal costs); prompt sizes; any place the
model/runtime behaved differently than the spike measured;
builder choices with reversal costs, flagged for veto.

# BRIEF — Campaign fill measurement spike (measure before we build)

**Job type: spike / measurement only. No product wiring.**
**Place this brief at:** `docs/pm/campaign-fill-spike/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-fill-spike-REPORT.md`

## Why this job exists

Job 1 of the campaign-builder redesign (skeleton roller, slot
formats, 104 named validator failures, template fallbacks in
`server/services/campaignBuilder/`, built and verified 2026-11-29,
commit `7ddca24`) hardened the deterministic half of the design.
The other half — whether gemma4:12b on this PC fills a slot reliably,
how long a chapter takes to build, and whether per-slot filling beats
per-chapter filling — has had **zero model calls**. Six independent
blind reviews of the design (2026-11-29) all flagged this: the
central claim ("small slots are reliable on a 12B model") is an
unmeasured belief, and the next build job's shape depends on it.

This spike settles four questions with numbers, before any fill
pipeline is built:

1. Does the model fill a single slot reliably under schema
   constraint? (First-pass semantic validity.)
2. Per-slot vs per-chapter vs the old one-call: which arm wins on
   validity, and by how much?
3. What does a chapter cost in wall-clock time on this hardware?
4. Does feedback repair beat blind resampling — i.e., is the repair
   machinery worth building at all?

## Scope

### 1. Hand-outline one chapter skeleton

Using job 1's skeleton roller and outline mechanism, produce ONE
chapter-1 skeleton for the brewery one-shot (*A Most Potent Brew*):
level band 1–2, solo party (party size 1), the cellar job as the
main quest, Glowkindle as patron, the five areas as places. Fix via
outline whatever the one-shot fixes; let the roller roll the rest.
Record the seed and the full skeleton JSON in the report (or as a
fixture file the report references).

This outline is a test fixture, not content. Do not build a seed
ingestion pipeline. Do not convert the one-shot's text beyond what
the skeleton needs.

### 2. Schemas for three slot types

Write JSON schemas for **person**, **quest**, and **place** slots,
derived from job 1's slot formats, with:

- `required` fields and `additionalProperties: false`.
- Enums for every id/catalog choice: giver/place ids from this
  skeleton's legal set; dangers from a pre-filtered bestiary list
  (entries at or under the single-fight cap for the band); difficulty
  from the legal band values.
- Mechanical fields the skeleton already decided (agenda tier,
  dealt name, reward tier, refusable flags, era/year) **excluded
  from the model's output** — code attaches them. The model writes
  prose and constrained choices only.
- Free-text fields ordered before any field that depends on them.

Schemas live wherever spike code lives (see Fences). They are
throwaway until the fill job adopts them.

### 3. Verify schema enforcement on this runtime — first

Before the fill runs, verify what Ollama actually enforces for
gemma4:12b on this machine: enums, required fields, array length
limits, string length limits, `additionalProperties`. Small probe:
a handful of calls designed to violate each keyword; record which
keywords held and which were ignored. **Every later number depends
on this.** Also: set the context size explicitly on every call and
count prompt tokens before sending — record any truncation behavior
observed. Record the model digest and Ollama version in the report.

### 4. The three arms

Same 20 seeds, same skeleton per seed, fixed temperature (state it),
logged seed per call:

- **Arm A — old one-call:** the existing generation prompt, unchanged,
  one call per seed. (Baseline. If the old path cannot run as-is,
  say so and run the closest equivalent; do not fix it.)
- **Arm B — per-chapter:** one schema-constrained call per seed
  producing the whole chapter's slots as one object.
- **Arm C — per-slot:** one schema-constrained call per slot.

For arm C, fill each of the three slot types **200 times** across the
20 seeds (10 per seed per type). For arms A and B, 20 runs each is
enough for the comparison; if wall-clock allows, more is better —
state what you ran.

Per fill, record: pass/fail per job-1 validator (which named
failures fired), wall-clock seconds, prompt tokens, output tokens.
Aggregate per arm and per slot type: first-pass validity rate,
failure-name histogram, mean/p95 wall-clock, mean tokens.

### 5. Repair policy probe (small)

Take up to 50 failing arm-C fills. For each, try both policies once:

- **Blind resample:** same prompt, new seed, no feedback.
- **Feedback repair:** the named failure, the offending field, one
  concrete instruction, the legal values; regenerate only that
  field, other fields frozen and shown as context.

Record fix rate per policy and per failure name. This decides
whether feedback machinery is worth building, and for which failure
classes.

### 6. Recorded fixtures

Save a sample of real outputs (passing and failing, at least 50
fills across arms) as fixture files the report references, so later
parser/validator tests can run against real failure shapes with no
model in the loop. State where they live in the repo.

## Decision thresholds (report against these; do not move them)

| Assumption | Killed if | Confirmed if |
|---|---|---|
| A 12B fills a slot reliably | arm C first-pass semantic validity < ~70% | ≥ ~90% |
| Per-slot beats per-chapter | arm B within a few points of arm C on validity | arm C clearly ahead |
| Chapter build time tolerable | > ~10 min per chapter (arm C, incl. repairs) | a few minutes |
| Feedback repair worth building | blind resample fixes as often as feedback | feedback clearly ahead |

Report the numbers against these thresholds plainly. If a threshold
looks wrong in light of the data, say so — but report against the
stated ones first.

## Fences

- **Spike only.** No product wiring: nothing in play, storage,
  routes, or the DM prompt changes. Spike code lives in a clearly
  marked place (a `spike/` directory or equivalent) and is
  deletable without touching product code. Job 1's modules may be
  imported read-only; do not modify them. If a job-1 module must
  change for the spike to run, stop and report instead.
- No migrations. No version bump. No CLAUDE.md edit.
- No template changes, no new validators, no repair-loop build —
  the probe in §5 is measurement, not the loop.
- No defeat-outcome work, no situation-clock work, no secrets work.
  (All three are folded into later briefs; not this one.)
- Do not fix the old generation path. Arm A measures it as-is.
- Full `npm test` must stay green. Spike code that the test runner
  picks up must pass; prefer keeping spike code out of the counted
  suite and say so in the report.
- Timebox: this is a one-day spike. If the fill runs threaten to
  run far past that on this hardware, cut arm A/B counts first,
  then arm C to 100 per type — and report what was cut and why.
  Wall-clock pain is itself a finding; report it, don't hide it.

## Report requirements

The report (`docs/pm/reports/campaign-fill-spike-REPORT.md`) must
contain:

1. Runtime facts: model digest, Ollama version, context size used,
   temperature, schema-enforcement probe results per keyword.
2. The hand-outlined skeleton (seed + JSON or fixture path).
3. Per-arm, per-slot-type tables: runs, first-pass validity,
   failure histogram (named failures), wall-clock mean/p95, tokens.
4. Repair probe results per policy and failure name.
5. The four threshold verdicts from the table above, in those terms.
6. Fixture locations and counts.
7. Anything that surprised you, stated plainly — especially any
   place where the model, the runtime, or job 1's modules behaved
   differently than this brief assumes.
8. Builder green counts for the full suite, as usual.

## Background (for the builder's context, not new scope)

- Design proposal: `campaign-builder-design-proposal-2026-11-29.md`
  (PM workspace copy; the shape: code rolls skeleton, model fills
  slots, validators reject/repair, template fallback, rows as
  storage, rolling chapters).
- Zach's rulings already in force that this spike must respect:
  campaign building lives in the single in-game model (gemma4:12b);
  Brew is the MVP starting point; refusal means re-approach;
  the situation clock is approved (main thread = situation with an
  engine clock — later brief); defeat outcomes fold into the next
  build brief (later brief). None of those are built here.
- The encounter-budget numbers job 1 reuses are unconfirmed against
  the 2024 Dungeon Master's Guide. This spike uses them as-is; the
  confirmation is a separate input from Zach's book. Note in the
  report if any spike result looks sensitive to those numbers.

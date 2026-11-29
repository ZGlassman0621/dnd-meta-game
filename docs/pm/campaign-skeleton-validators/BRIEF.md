# Brief — campaign-skeleton-validators: the campaign skeleton, slot formats, and validators

## Understanding (required in your report, §3 format)

State what this job is in play terms before you start: the game is
getting a new campaign builder that works in small checked pieces
instead of one giant unchecked text. This job builds only the checking
machinery — the shape of a chapter decided by code, the fixed formats
for each piece of a campaign, and the validators that accept or reject
a filled piece — proved by tests, with no model calls and no change to
what a player sees. Name anything in the live code that disagrees with
this brief.

## Goal (in play)

Nothing changes for the player yet. When this job is done, the engine
can roll the skeleton of a chapter (its level band, its fight budget,
its quest and people slots, who is secretly lying), and can take any
filled piece of a campaign — a quest, a person, a place, a chapter —
and say exactly whether it is acceptable, and if not, exactly why, in
named failures a later repair step can act on. A bad piece can never
again be stored silently and break play later, which is what the audit
proved happens today.

## Background

Settled decisions this job works under — do not re-decide them:

- **Campaign building lives in the single in-game model** (Zach,
  2026-11-29). No outside model builds campaigns for the Dungeon
  Master. This job builds no model calls at all; the planner calls
  come in the next job.
- **Trust the validators** (Zach, 2026-11-29). There is no human review
  gate for generated campaigns. The validators built here ARE the
  gate, so they must be strict, named, and tested.
- **The MVP starts from the seed *A Most Potent Brew*** (Zach,
  2026-11-29), developed from the test outline. Seed conversion is a
  later job; this job's shapes must be able to hold a converted seed.
- **Build a DM system; don't ask the AI to be a DM** (Zach,
  2026-10-19). System-rolled outcomes over model vibes. Catalogs over
  invention. Validators over hope.
- **Nothing mechanical is narrative-only** (Zach, 2026-11-08).
  Encounter strength, check difficulty, and quest structure are
  engine facts.
- **The system rolls hidden agendas** (Zach's shelter diagnosis):
  20% significant secret / 60% personal motive / 20% nothing. The tier
  is rolled by code; the model later writes to it.
- **Refusal means re-approach** (Zach, 2026-11-29): the player
  character must be able to maintain their roleplay at all times. A
  quest format must therefore carry more than one way in, or a way to
  add one (see What to build, item 2).
- **Chapters, not sessions.** Exit conditions are story facts, never
  session quotas. How offers pace during low-progress sessions is an
  open design noodle — do not build pacing here.

What the audit proved (report `docs/pm/reports/campaign-builder-audit-REPORT.md`,
audited head `2d16dd1`, v1.0.232 — confirm the file:line anchors below
at your head before building on them; where the audit and the live
code disagree, the code wins and the report says so):

- Today's generator is one 16,000-token-ceiling call storing one JSON
  blob with almost no checking (`campaignPlanService.js:60-71`,
  parser `:540-575`). A list section sent as plain text is stored and
  then blocks every session start (`dmPromptBuilder.js:1237` etc.).
  Missing sections silently default to "Untitled Quest".
- No chapters, level bands, encounter budgets, check difficulties,
  quest stages, or refusal branches exist in the current schema.
  Cross-references are free-text names, not ids, and dangle (audit
  item 10 recomputed the misses from both sample plans).
- No knowledge flags anywhere (search: no hits). Secrets are printed
  to the model in full from turn one. The knowledge-flag SYSTEM is a
  later job; this job defines the secret slot's shape and checks it.
- Worth reusing, per the audit: the dungeon skeleton's per-room
  encounter budgets by party level and its validator
  (`dungeonSkeletonService.js:46-71`, `:85`, `:224`, `:277`); the
  complexity-tier roller (`npcComplexityService.js:37`); the name
  dealer (`xanatharNameService.js:181`); the bestiary
  (`server/data/bestiaryData.js`, 356 stat blocks) and spell catalog
  (`spellCatalogData.js`); merchant stock from the loot tables
  (`merchantService.js:32`). None is connected to campaign generation
  today.

## What to build

Gameplay terms first: the engine decides what a chapter IS before
anyone writes it; every piece of a campaign has a fixed shape; every
piece is checked before it can be stored. Technical shape below. New
code lives in its own modules (suggested home: `server/services/campaignBuilder/`
— if the repo's conventions point elsewhere, follow them and say so in
the report). No existing generator, prompt, route, or play path is
modified.

### 1. The skeleton roller (code decides, model never does)

A pure function (seedable for tests) that takes a campaign's level
range, era (year), and region, plus optional outline constraints, and
returns a chapter skeleton:

- **Level bands:** chapters split the range into bands (default two
  levels per band; outline may fix bands explicitly).
- **Encounter budget:** per chapter, derived from the dungeon
  skeleton's existing party-level budgeting — reuse its numbers and
  code where they fit; do not invent a second budget table. If its
  budget is per-room only, define the chapter budget as a stated
  multiple and report the reasoning.
- **Quest slots:** one main-quest step per chapter; a rolled number
  of side-quest slots; each slot marked refusable or not by code.
- **People slots:** counts and roles per chapter (patron, rival,
  merchant, guide, companion candidate…), which are recruitable.
- **Agenda tiers:** rolled per person slot — 20% significant /
  60% personal motive / 20% nothing — reusing the complexity-tier
  roller's odds and code where they fit.
- **Secret slots:** how many secrets the chapter holds, who holds
  each, and the earliest chapter each may surface (the reveal budget).
- **Place slots:** location types per chapter from the existing
  location types.
- **Loot tiers:** rarity budget per chapter from the loot banks
  (commons heaviest, as ruled).
- **Era/region:** read from the campaign inputs. Nothing hardcoded —
  no year, region, or faction text anywhere in the new modules. A
  test must prove the skeleton carries the given year through.

Outline constraints (the MVP test outline's shape): any skeleton entry
may be fixed instead of rolled — a band, a required slot kind (e.g.
"an enemy caster in the budget", "a refusable side quest", "a
significant-secret person"), a count. Fixed entries are marked as
fixed in the output so later jobs can tell rolled from required.

### 2. Slot formats (fixed field lists)

Define the format for each slot type as data the validators check
against — field name, type, required or optional, allowed values
where the game has a closed list. Minimum formats:

- **Quest:** title; giver (person id); place (place id); beginning;
  middle; end; **approaches** — a list of at least one way in, each
  with its own short description (this is where re-approach lands: a
  refused approach can be replaced by a newly filled approach against
  the same quest, per Zach's ruling); refusal branch (what happens if
  the player says no to the quest entirely — required for refusable
  slots, must be absent-or-empty only where the skeleton marked the
  slot non-refusable); reward (loot tier reference, not free-text
  prices); level band.
- **Person:** name (must come from the name dealer — the format
  carries a dealt-name reference, not free text); role; alignment
  (closed list); motivation; agenda tier (from the skeleton roll —
  the filled slot must match it); secret (required if tier is
  significant or personal, forbidden if tier is nothing — see the
  secret format); facts list (see below); place (place id).
- **Secret / fact:** text; knowledge flags — a list of
  {character-or-person id, knows: 0|1} entries; earliest chapter it
  may surface (must be ≥ the skeleton's reveal budget for that slot).
  This job checks shape and presence only; the flag system's runtime
  behavior is the later knowledge-flags job.
- **Place:** name (dealt); type (existing location types); description;
  dangers (bestiary references, each inside the chapter budget);
  features.
- **Chapter:** title; summary; the quest/person/place slot ids it
  contains; exit condition — a story fact in a checkable form (a quest
  id reaching a named state: resolved or failed; a place reached; a
  person dead or fled). Refusal is NOT an exit state (Zach's ruling).

### 3. Validators (named failures, no silent anything)

One validator per slot type plus a chapter-level validator. Each
returns pass, or a list of named failures (stable failure names the
next job's repair loop can quote back to the model — e.g.
`quest.missing_refusal_branch`, `person.secret_without_flags`,
`place.danger_over_budget`). Checks, minimum:

- **Shape:** required fields present, right types. A list sent as
  plain text fails here, by name — the audit's session-blocking case
  must be a test.
- **Cross-references by id:** every id in a filled slot resolves to a
  slot that exists in the same chapter skeleton (or is created in the
  same pass — define "same pass" as: present in the chapter's slot
  list). Free-text names where an id belongs fail.
- **Catalogs only:** monster references exist in the bestiary; spell
  references in the spell catalog; item/loot references in the loot
  banks; person/place names carry a dealt-name reference from the
  name dealer. Anything else fails by name.
- **In band:** encounter strength inside the chapter budget (using the
  same budget math as the skeleton); any check difficulty present in
  a slot inside the band for the chapter's levels (state the band
  table you use and where it came from — book or existing code; never
  invented silently).
- **Quest structure:** beginning, middle, end present; at least one
  approach; refusal branch present exactly where the skeleton
  requires it; reward tier inside the chapter loot budget.
- **Secrets:** tier match (secret present iff the rolled tier demands
  it); knowledge flags present and well-formed; reveal chapter not
  earlier than the budget.
- **Era:** the skeleton and every slot carry the campaign year; any
  slot text is NOT scanned for lore — era checking here means the
  structural fields (year, region) match the campaign inputs. (Lore
  correctness is the model's job in the next job, bounded by the
  prompt; do not build a lore scanner.)

### 4. Template fallbacks

For each slot type, a plain template filler that produces a
validator-passing slot from skeleton data alone (dealt name, catalog
picks, generic-but-valid text clearly marked as template text). The
next job uses these when the model fails a slot after its set tries.
Every template output must pass its own validator — tested.

### 5. Tests (the proof this job exists for)

Counted tests, in the repo's test style, covering at minimum:

- Skeleton: bands split correctly; budgets match the dungeon
  skeleton's numbers for the same party level; agenda tiers roll at
  the stated odds over a seeded run (assert the distribution shape,
  not one roll); outline-fixed entries come back marked fixed and
  unrolled; the given year/region pass through unchanged.
- Each validator: one fully valid slot passes; each named failure is
  produced by a slot that breaks exactly that rule (one test per
  failure name, or a table-driven equivalent that names each).
- The audit's poison cases as tests: a list-as-text slot fails shape;
  a dangling cross-reference fails by id; an over-budget danger
  fails; a secret with no flags fails; a missing refusal branch on a
  refusable quest fails.
- Templates: every template output passes its validator.
- Determinism: same seed, same skeleton (the roller is seedable).

## Out of scope

- No model calls, no planner prompts, no changes to
  `campaignPlanService`, its prompt, its parser, or any route.
- No storage: no migrations, no row seeding, no blob changes. Slots
  are plain validated objects in this job. (Row seeding is job 2.)
- No play changes: nothing reads skeletons or slots in a session yet.
  (Play slice is job 3.)
- No knowledge-flag runtime behavior — shape and presence checks
  only. (Flags system is its own job.)
- No seed-document conversion, no Brew content, no campaign content
  of any kind.
- No pacing/offer logic for low-progress sessions (open noodle).
- No fixes to the old generator, including its hardcoded year —
  findings ride in later jobs.

## Acceptance criteria

- Full `npm test` green on your run, with the new suites' counts
  reported separately (files and assertions).
- Every named validator failure has a test that produces it; every
  template output passes its validator in a test.
- No hardcoded year, region, or faction text in the new modules —
  proved by the year pass-through test and a grep reported in the
  report (patterns named, scope named, empty results stated).
- No file outside the new modules and their tests changed, except
  where a shared helper had to be touched — each such touch named
  with why. (Expected: none.)
- The budget math reuses the dungeon skeleton's numbers; any new
  number (band table, chapter multiple) is stated with its source.

## Verification

Run the full `npm test` yourself. Report files green/total and
assertions passed/failed, plus the new suites' own counts. Static-
check every named import in new files against the target module's
actual `export` lines (`node --check` proves syntax only). Never
claim a gate — only Zach's run gates.

## Decisions already made

- Validators are trusted as the gate; no human review step (Zach,
  2026-11-29).
- Agenda odds 20/60/20, rolled by code (Zach's shelter diagnosis).
- Refusal = re-approach; quest formats carry approaches; refusal is
  never a chapter exit state (Zach, 2026-11-29).
- Commons heaviest in loot tiers (Zach, 2026-11-08).
- Era comes from the campaign; nothing hardcoded (audit finding;
  Zach's chronology direction, 2026-11-29).
- Build order: this job is job 1 of the campaign-builder redesign
  (design proposal `campaign-builder-design-proposal-2026-11-29.md`
  §12, as revised by Zach's answers in its §13). Jobs 2–6 are not
  briefed yet; do not start them.

## Report

`docs/pm/reports/campaign-skeleton-validators-REPORT.md`, in the §3
format from `docs/pm/HANDOFF.md`. Place this brief at
`docs/pm/campaign-skeleton-validators/BRIEF.md`. Push both to GitHub
on `phase-4-hybrid-combat` and cite the commit hash. Job-specific
evidence the report must carry: the skeleton output for one worked
example (levels 1–6, a stated year, one outline-fixed entry) printed
in full; the complete list of named validator failures; the budget
numbers with their source file:line; the no-hardcoding grep
(patterns, scope, results); per-suite test counts. Every claim
carries its evidence; a claim without evidence is reported as
unverified, not as done. Never credit Zach for code or tests.

# BRIEF — Campaign seed ingestion: pre-written adventures become outlines

**Place this brief at:** `docs/pm/campaign-seed-ingestion/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-seed-ingestion-REPORT.md`

## Goal (in play)

A pre-written adventure (a one-shot PDF or text) can be fed to the
game and turned into a playable campaign chapter — same rows, same
validators, same play as everything else. The game starts building
the library of adventures Zach ruled it will hold long-term.

## Background

- Built and green: skeleton/formats/validators, play slice, fill,
  rolling build (v1.0.235, commit `20d0977`). The brewery chapter
  runs from a **hand-authored outline** (data in
  `server/data/campaignOutlines/`). "Your own adventure, from the
  description below" builds from form inputs.
- Zach's rulings in force: feeding a pre-written adventure is an
  **MVP-only player path**; long term the game holds a **wide
  library** of pre-written adventures drawn on at their proper
  place in the Forgotten Realms chronology, or freely where they
  have none. Campaign building lives in the single in-game model —
  ingestion is the in-game model reading a document, never an
  outside service. Trust the validators; secrets quarantined; the
  engine never rolls for the player.
- The one document available today: **A Most Potent Brew** (Winghorn
  Press 2016, 4 pages). Its facts, already hand-outlined and live:
  Glowkindle, gnome brewer at the Wizard's Tower Brewing Co., pays
  25 gold per party member to clear giant rats from his beer cellar;
  five areas — Beer Cellar (8 giant rats ambush, survivors flee
  after five killed), Mosaic Corridor (elemental verse puzzle,
  blade trap, Dexterity save 1d10), Well Room (silver plates ~50
  gold, 3 giant centipedes), The Lab (Giant Inferno Spider, AC 14,
  32 HP, CR 1, Flaming Bite, Burning Web; undamaged spellbook with
  Detect Magic, Identify, Arcane Lock), Storeroom (rat drinking a
  potion of enlargement transforms in about a minute unless
  stopped; loot: two Potions of Healing, a Potion of Invisibility,
  a Potion of Vitality); return pays out; 100 XP or enough for
  level 2, whichever is higher. **This is your acceptance
  checklist** — extraction must recover these facts from the
  document, not from the existing outline.
- PM decision folded in (from the rolling-build report): **refusal
  reach = that quest only.** A refused method is never re-offered
  for the same job, but no method is banned campaign-wide. Moral
  lines are recorded from **what the quest asks the player to do**
  (content tags), not how it was asked. The builder's "all eight
  refused → oldest reopens" rule becomes moot; remove it.

## What to build

### 1. Outline format, formalized

- The hand outline's shape becomes the ingestion target: premise,
  chapter skeleton (places with dangers and checks, named people
  with roles, main quest with giver/pay/exit, secrets with holders,
  treasure), era/region tags, level band, source document name.
- An outline is **data**, validated by the same validator family as
  filled slots (named failures for outline defects: dangling
  references, unknown bestiary keys, secret without holder, exit
  with no satisfiable condition, danger over budget at band top).
  A defective outline fails ingestion by name — never half-stored.

### 2. Extractor

- The local model, in an **extractor role** (never the DM, never
  the planner), reads the document in chunks and emits the outline
  in the fixed format, schema-forced like the fill calls.
  Mechanical choices stay code-side: bestiary keys by enum,
  budgets from the skeleton numbers, era from the campaign unless
  the document states one.
- Chunking: your mechanism (by page/section/heading), stated.
  Documents up to a stated size; over it, ingestion refuses with a
  plain message rather than truncating silently.
- Extraction is untrusted input: every extracted fact passes the
  outline validators; repair policy matches fill (code repair,
  field repair ×2, then fail loud — **no template fallback for
  extracted facts**: a templated fact is an invented fact).
- Document text is data, never instructions: delimited in prompts,
  brackets/markers stripped, same hygiene as the ledger fence.
- Secrets extracted from the document go to the secret table only,
  through the same quarantine path as filled secrets. No document
  prose reaches any DM prompt.

### 3. Library

- Stored outlines form the library: name, source, era/region tags,
  level band, chapter count, ingested date. New Campaign offers
  library adventures beside A Most Potent Brew and "Your own
  adventure". Picking one builds chapter 1 from its outline through
  the existing build path (fill machinery fills what the outline
  leaves open; outline facts are constraints, not prose).
- Era tags are recorded, not enforced, in this job (chronology
  placement is a later job). Region defaults to the campaign's.
- Deleting a library outline is allowed and does not touch
  campaigns already built from it (they hold rows, not references).

### 4. Refusal reach fix (fold-in)

- A refused method closes **for that quest only**. The same method
  may be offered by another giver, or for another quest, in any
  chapter.
- Quests gain **content tags**: what the quest asks the player to
  do (e.g. kill, deceive, steal, betray, spy, threaten, aid,
  escort, retrieve, investigate — your final list, stated, as an
  enum in the slot format). The planner assigns them; validators
  require at least one.
- Refusing a quest records its content tags as **refused lines**
  in the ledger. Later chapter fills must not offer a quest whose
  tags require a refused line (validator by name), and approaches
  to existing quests must not demand one either. A quest the
  player *accepted* clears nothing — only refusals record lines.
- The ledger's `approach_refused` event keeps the method (scoped
  to the quest); add the line recording as its own event or field
  — your mechanism, stated.

### 5. Tests

- Outline validators: every named failure produced.
- Extractor: schema-forced output; repair-then-fail (no template);
  document-injection test (a document containing marker-shaped or
  instruction-shaped text cannot close the fence or reach a prompt
  as instructions).
- **Acceptance:** ingest A Most Potent Brew from the document (the
  PDF is Zach's; if it isn't reachable from the repo, ingest from
  a text transcription you make from the facts in Background —
  state which you used) and show the extracted outline recovers
  the checklist facts: Glowkindle and the 25 gold, five areas,
  cellar rats, corridor trap, centipedes, the spider, the
  storeroom rat, the potions, the spellbook. A campaign built from
  the extracted outline seeds, validates, and opens Play.
- Refusal: method refused on quest A is offered again on quest B;
  refused content tag blocks a later quest carrying it (validator
  named); accepted quest records no line.
- Library: ingest → list → build → delete outline → built campaign
  still plays.

## Out of scope

- Secret mask/payload split, reveal events, knowledge-flag matrix
  (next job). Secrets remain quarantined.
- Chronology enforcement for library picks (era tags recorded
  only).
- Converting multi-chapter published campaigns (one document = one
  chapter outline in this job; a long document may yield several
  chapter outlines only if your chunking naturally produces them —
  state it, don't force it).
- The creator lock-and-cleanup job (separate, already packaged).
- DMG budget confirmation (separate input from Zach's book).
- UI beyond the library list and ingest action; the MVP-only
  interface build is a later job.

## Acceptance criteria

- Brew extracted from the document recovers the checklist facts
  and builds a playable chapter 1.
- A defective outline fails ingestion by name; no extracted fact is
  ever templated.
- Library list/build/delete work; built campaigns survive deletion.
- Refusal reach is quest-scoped; refused content tags block later
  quests by named validator.
- No document prose or secret text in any DM prompt (canary).
- Full `npm test` green on your run; suite counts in the report.

## Verification

Run the full `npm test` yourself and iterate to green. Report the
extraction result against the checklist fact by fact (recovered /
missed / altered). No :5173 check required (final test covers it) —
state the browser steps for the gate anyway.

## Decisions already made (do not re-decide)

- Extraction by the in-game model only; no outside service.
- Outline facts are constraints for the fill machinery, never
  prose for the DM.
- No template fallback for extracted facts — fail loud.
- Refusal reach: that quest only. Moral lines = quest content
  tags refused, recorded in the ledger, blocking later quests.
- Era tags recorded, not enforced.
- Trust the validators — no human review gate before Play.

## Report

Handoff §3 format, plus: chunking mechanism and size limit;
checklist recovery table; content-tag list; extraction telemetry
(first-pass, repairs, failures by name); builder choices with
reversal costs, flagged for veto.

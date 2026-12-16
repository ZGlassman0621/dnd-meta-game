# Brief — recall-in-play: the game remembers important things and uses them in play

## Setup and status

Work on Zach's PC in `D:\DnD Meta Game\dnd-meta-game`. Check out
`phase-4-hybrid-combat`, pull the latest from origin first, and never use
stale `main`. Read `docs/pm/HANDOFF.md`, but where this brief gives newer
process instructions — the D: path, touched suites only, and Zach running
the full gate himself — this brief wins.

Place this brief at `docs/pm/recall-in-play/BRIEF.md`. Write the report at
`docs/pm/reports/recall-in-play-REPORT.md`. This is one job only.

## Goal (in play)

Important things that happen in a campaign are logged once, with stable
identities, dates, and knowledge boundaries, and the Dungeon Master actually
receives the relevant records in later sessions and chapters. A known ally is
not reset to a first meeting, yesterday is not replayed as today, a secret is
not given to the wrong room, two people are not merged because they share a
name, and an important object's last recorded custody or place does not drift
because a summary said so.

This is the first of five separately testable MVP systems Zach wants. It is
deliberately not one combined people-and-memory foundation: if recall breaks,
the tests and diagnostics must show whether capture, storage, retrieval,
prompt delivery, or model use broke.

## Background

The project is a solo D&D forever game: one human player character, with the
Dungeon Master, non-player characters, companions, and enemies operated by
AI in a persistent canonical Forgotten Realms world. The system, not model
vibes, decides what is true. The Dungeon Master model is `gemma4:12b`,
offline on Zach's PC. No part of the game calls Claude or needs an Anthropic
key; Claude Code is the builder only.

Project-manager evidence to verify against live code, not assumptions to
build on blindly:

- The rolling-build report recorded an engine-written, append-only
  `campaign_events` ledger with audience scopes (`public` / `person` /
  `secret`), basis (`fact` / `told` / `agreed`), a state-diff writer, open
  threads, and a campaign spine. It also recorded the gap plainly: the
  Dungeon Master knows the past only through session memory because the
  chapter block is current chapter only.
- Play was reported to read the current chapter only, refreshed every turn.
  Old-blob campaigns and row-built campaigns coexist through
  `campaigns.build_kind`; do not break that separation without evidence and
  a named reason.
- Campaign secrets were reported built with masks, locked payloads,
  speaker-scoped prompts, engine-decided reveals, and an invented-secret
  reply guard. That is not proof of a universal every-entity knowledge
  registry, and this job does not claim one.
- Session-end persistence and read-back in a separate process were reported
  built. Storage is still not recall.
- Known or unknown edges in the records include global non-player-character
  name lookups, name misspellings, room contents not shown to the Dungeon
  Master, place-evolution candidates with no consumer, marker reliability in
  general play, summarisation quality for the small offline model, and no
  long played campaign verdict. Preserve those unknowns unless live code and
  tests in this job prove otherwise.

Zach's decisions that authorize this job:

- 2026-12-15: build recall before the long test. In his words, "We know it's
  going to forget things. We need to figure out a system that takes the
  important things that happens and logs them somewhere."
- 2026-12-15: protections first, using the Order of Dawn's Light campaign as
  the guide. He did not authorize a correction interface.
- 2026-12-15: if an MVP character is picked up again in the 1.0 release,
  provided the code allows it, everything that happened should be remembered.
  This job protects and recalls the records now; it does not promise future
  save compatibility.
- 2026-12-16: use the Order of Dawn's Light as the testing ground because
  these systems are meant to stop the breakage that happened there. Zach
  approved a disposable test copy, never seeded into the real game, plus
  fresh scenarios so the system is not taught only to pass that campaign.

## What to build

### 1. Audit live code before changing it

Before any product change, trace and record the live paths for:

- event capture and every writer to the existing ledger;
- ledger schema, stable identifiers, campaign/session/chapter/time fields,
  audience and basis fields, idempotency, and append-only behavior;
- session memory, summaries or compression, chapter blocks, and every prompt
  path that can receive past events;
- campaign secrets, speaker scoping, reveals, and knowledge boundaries;
- people, places, quests, threads, and existing important-object or inventory
  records only insofar as recall must reference them;
- old-blob versus row-built campaign behavior;
- existing tests and diagnostics for each path.

Put this audit in the report with file and line evidence. Reuse the existing
ledger and records. Do not create a parallel event truth, a second person
identity, or a prose chronicle that competes with the ledger.

If live code materially contradicts this brief, if the existing records cannot
support the job without a new rule-shape choice, or if "important" would have
to be decided by unvalidated model judgement, stop and write a blocked or
partial report naming the exact choice needed. Do not guess past it.

### 2. Capture important engine-known events reliably

Within the existing record shape, close demonstrated capture gaps for
important events the engine already knows or validates. The audit must say
which of these already exist, which this job adds, and which remain unknown
or out of scope:

- a person first met and later identity-bearing state changes;
- quest accepted, refused, completed, failed, or materially changed;
- structured promises, obligations, deadlines, alliances, or agreed terms
  where the live game already records them;
- deaths and other irreversible person outcomes the engine records;
- places entered or materially changed by an engine-recorded outcome;
- secrets revealed, including who was allowed to learn them;
- chapter and session boundaries and world-time movement;
- important-object custody or location changes only where an existing
  structured record or ledger event already carries that fact.

Each captured event must keep, or be traceable to, its campaign, stable entity
identities rather than display names alone, world time or date where the game
has one, session/chapter provenance, audience/knowledge scope, and basis.
Repeated delivery of the same engine outcome must not create a second event.
Later state changes append new events; they do not rewrite history.

Do not invent a general physical-things, inventory-permanence, economy,
place-evolution, or universal knowledge system to make a test pass. If an
important narrative fact exists only in unvalidated prose and no existing
validated marker or structured path can capture it safely, name that gap in
the report instead of treating model prose as canon.

Never silently truncate player-written text in storage. If a whole record
cannot be delivered in a prompt, omit the whole lower-priority record and
make the omission observable in diagnostics; never cut the player's words
mid-record and present the remainder as complete.

### 3. Retrieve relevant past records deterministically

Add or complete one recall path that, for the current campaign and scene,
deterministically selects relevant past records from the existing ledger.
Relevance must be based on stable identities and recorded relationships —
for example the people present, current place, active quest or open thread,
and unresolved obligation — not name-string matching alone and not the model
deciding what it remembers.

The recall path must:

- stay campaign-scoped, even if another campaign has a person or place with
  the same display name;
- cross session and chapter boundaries;
- respect audience, speaker, and secret boundaries before prompt assembly;
- distinguish completed past events from current or future obligations, with
  dates or world time intact;
- show current state from the latest applicable record without erasing the
  earlier history;
- prefer direct structured records over summaries;
- use the existing context-budget machinery if there is one. Any technical
  budget or ordering choice the builder must make is reversible, documented
  in the report, and not presented as Zach's rule. Do not invent gameplay
  numbers, probabilities, memory decay, or forgetting rules.

Summaries, if touched at all, are derived views with provenance back to event
records. A summary must never overwrite the ledger, add an unrecorded fact,
merge identities, change a date or custody, or win a conflict with the
records it came from. No narrator invention may override a record.

### 4. Deliver recall to the Dungeon Master in play

Wire the selected records into the live Dungeon Master prompt path or paths
the audit identifies, in a clearly bounded block that preserves identity,
date or world time, provenance, and knowledge scope. The prompt must make
clear that these are recorded facts, completed events are not happening
again, and a person may use only knowledge available to that person.

Do not put secret payloads into a prompt merely because the narrator or
another character knows them. Existing secret masks, speaker scoping, and
engine-decided reveals remain authoritative.

This job proves delivery deterministically. It does not pretend that prompt
delivery guarantees model behavior.

### 5. Make failure isolable

Provide observable test or debug diagnostics, without exposing secret payloads
in logs, that can distinguish:

1. **Capture:** the engine outcome did or did not produce an event.
2. **Storage:** the event did or did not persist and read back intact.
3. **Retrieval:** the stored event was or was not selected, and why it was
   included or excluded by campaign, identity, time, relevance, or knowledge
   scope.
4. **Prompt delivery:** the selected record did or did not reach the exact
   prompt assembled for the turn.
5. **Model use:** the record reached `gemma4:12b`, but the reply did or did
   not use it correctly.

Diagnostics must not become player-facing meta language. Use existing logging
or test seams where they exist; do not build a new interface for this job.

## Testing ground and acceptance criteria

Use disposable fixtures and a disposable test database only. Order of Dawn's
Light names and events may appear only in tests or fixtures that cannot seed,
migrate into, or be read by Zach's real game or live player data. Do not copy
transcript prose into product data. Encode the minimum recorded facts needed
to reproduce each failure shape.

Deterministic engine tests must cover capture, storage/read-back, retrieval,
knowledge filtering, and exact prompt delivery for at least these documented
failure shapes:

1. **Known person reset:** Sister Elaine Corvus has a prior alliance, loans,
   and initiative of her own; a later session/chapter recalls that history
   instead of treating her as a first meeting.
2. **Secret to the wrong room:** Jakob's reforged blade is secret and Jakob is
   present with the council; the secret payload is absent from that prompt.
   Separately, Garrick does not receive Mara's concealed identity merely
   because the narrator knows it.
3. **Name identity:** at least two different people sharing a first name,
   including a Marcus-shaped case, remain separate by stable identity; a
   same-named person in another campaign is never recalled.
4. **Yesterday replayed as today:** a completed celebration, shopping trip,
   restitution speech, or joining event keeps its past date and completed
   status and is not delivered as a new current event. Include a future
   arrival or obligation that remains nine days out rather than becoming
   "tomorrow," if the live structured record can carry it; otherwise report
   that exact gap rather than faking it.
5. **Object custody:** Jakob's armour or the two collars have an ordered
   custody/location history in the fixture; recall returns the latest
   recorded holder or place and does not merge the collars or place one object
   in three places. This tests recall of existing structured facts, not a new
   physical-things system.
6. **Summary cannot harden error:** a derived summary or session-memory text
   that conflicts with ledger identity, date, custody, or completion does not
   change the recalled record.
7. **Persistence:** events written in one process/session are read back in a
   separate process or equivalent fresh connection, then recalled in a later
   chapter.

Add fresh non-campaign scenarios with different names and facts proving the
same machinery is general: at minimum a known-person return, a secret kept
from one present person but available through an authorized path, same-name
separation, a completed event plus a future obligation, and latest custody
after a handover.

Also prove:

- duplicate delivery of one engine outcome does not duplicate the event;
- player-written text in a record is stored whole;
- secret payloads do not appear in diagnostics;
- old-blob and row-built campaigns behave as the audit says they should, or
  the unsupported path is named plainly rather than silently broken;
- no test fixture can reach the live database or real seed data.

### Model-behavior checks, kept separate

If `gemma4:12b` is available on the PC, run a small live probe using the
disposable fixtures for the known-person, wrong-room secret, and
yesterday/today cases. Report the exact prompt evidence that the record was
or was not delivered, the reply, and whether any failure was retrieval,
prompt delivery, or model use. A model failure is a finding, not something
to hide by weakening a deterministic test. If the model is unavailable, say
so; do not substitute Claude or another model and do not claim model proof.

No browser or `:5173` test is required for this job. Zach's later played test
remains the real verdict on long-campaign recall.

## Out of scope

Do not build any of the other four MVP systems in this job:

- the d100 recruitment chart;
- full turn-based conversation;
- companion anti-flattening or companion-depth machinery;
- explained-failure machinery.

They are later separate jobs. The only obligation here is that recall reuses
shared person and event facts so those jobs do not have to duplicate truth.

Also out of scope:

- the pre-session meeting;
- a general physical-things, inventory-permanence, economy, troops, supplies,
  or treasury record beyond recalling existing structured object/event facts;
- fortress or domain, full downtime, legacy, Mythic, prologue or Prelude;
- a correction interface or player canon-editing system;
- a redemption, disposition, suspicion, betrayal, or probation system;
- universal every-entity knowledge flags, place evolution, travel, or a name
  generator overhaul;
- new rule-shape numbers, memory decay, probabilities, or invented chart
  options;
- creator, combat, spell, loot, experience, or interface changes unless a
  directly touched recall sibling defect must be fixed and is named in the
  report;
- seeding Order of Dawn's Light, Tamsin Cole, or any test person into the
  real game;
- purging or rewriting live player or character data.

Fix-as-you-find-it applies only to the same recall defect in a sibling path.
It is not permission to absorb a later system.

## Verification

- Run only the suites touched by this job, plus the new recall suites. Name
  every suite and count in the report. Zach runs the full `npm test` gate
  himself after the build; do not spend tokens running the full suite.
- `node --check` proves syntax only. Static-check every new or changed named
  import against the target module's actual exports.
- Raw test inserts must list every `NOT NULL` column with no default.
- Tests on rolled outcomes, if any are touched, must model every branch.
- Small targeted edits only. No full-file rewrite.
- If a migration is genuinely necessary, make it additive where possible,
  write it through the runner's transaction only, and back up or download a
  copy before any live-database change. Never test against the live database.
  If safe backup or migration cannot be established, stop and report blocked.
- Confirm the starting and finishing version, branch, and commit in the
  report. Follow the repo's current versioning convention if product code
  changes.
- Commit and push the brief, product changes, tests, and report to
  `phase-4-hybrid-combat`, unless the job is blocked before a safe change can
  be made; in that case commit and push the brief and blocked report if that
  can be done without unsafe product changes.

## Decisions already made

- Build a Dungeon Master system and let the AI operate its parts; nothing
  mechanical is narrative-only.
- One persistent world, forward-only chapters; memory retained without loss
  is part of MVP done.
- Recall is built now, before the long test (Zach, 2026-12-15).
- The five new MVP systems are separately testable; this brief is recall only
  (Zach's concern and direction, 2026-12-16). Do not present any wider
  architecture detail in this brief as Zach's ruling.
- Order of Dawn's Light is the testing ground, in disposable tests only, with
  fresh scenarios as well (Zach, 2026-12-16).
- Prevention first; no correction interface was authorized (Zach,
  2026-12-15).
- `gemma4:12b` offline is the Dungeon Master model. Claude is builder only.
- Zach runs the full gate himself. The builder runs touched suites only.
- Rule shape is Zach's. Stop and flag any needed rule-shape choice; do not
  invent numbers or turn a proposal into a ruling.

## Report

Write `docs/pm/reports/recall-in-play-REPORT.md` in this order:

1. **Understanding** first: what the project is, what this job asks for, and
   any difference between the brief and live code.
2. **Verdict**, one line: BUILT + GREEN ON TOUCHED SUITES / BUILT + RED /
   PARTIAL / BLOCKED. Never claim Zach's gate.
3. **Live-code audit before changes**, with file and line evidence for capture,
   storage, retrieval, prompt, secret, session, chapter, and test paths.
4. **Files changed**, every path and size, new versus edited, migrations
   numbered if any.
5. **What was built, in gameplay terms.**
6. **Failure-isolation evidence:** how capture, storage, retrieval, prompt
   delivery, and model use are distinguished.
7. **Test results:** touched and new suites only, per-suite counts, exact
   failures if any, and the Order of Dawn's Light and fresh scenarios named
   individually. State plainly that Zach runs the full gate himself.
8. **Model-behavior checks**, separate from deterministic tests, or why
   `gemma4:12b` was unavailable.
9. **Cost and usage**, if measurable, against the $30/month cap.
10. **What was not done / still open**, including every capture category not
    supported and every unknown that remains unknown.
11. **Decisions made inside the brief's latitude**, each reversible and with
    reversal cost, flagged for Zach's veto.
12. **Anything needing Zach's decision**, in full plain terms, one question
    per item, with what was checked and what remains unclear.
13. **Verification evidence:** PC repo path, branch, starting and finishing
    version, commit hash, SHA-256 for every changed file, test names and
    counts, and exact commands for the touched suites.

Never report the job done if touched tests are red, never hide a failure
behind a passing total, never credit Zach for code or tests, and never claim
storage tests prove model behavior or long-campaign play.

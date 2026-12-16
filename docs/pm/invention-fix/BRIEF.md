# Brief — invention-fix: protected factual turns, so the model stops inventing facts

## Setup and status

Work on Zach's PC in `D:\DnD Meta Game\dnd-meta-game`. Check out
`phase-4-hybrid-combat`, pull the latest from origin first, and never use
stale `main`. Read `docs/pm/HANDOFF.md`, but where this brief gives newer
process instructions — the D: path, touched suites only, and Zach running
the full gate himself — this brief wins.

Place this brief at `docs/pm/invention-fix/BRIEF.md`. Write the report at
`docs/pm/reports/invention-fix-REPORT.md`. This is one job only.

## Goal (in play)

On a direct factual question about a named person, a named or important
object, a secret mask, or a recorded obligation, debt, job, custody, death,
or date, the engine — not the model — owns the facts in the answer. The
model adds voice around an engine-owned fact-bearing core: reaction, mood,
gesture, and connective phrasing. It does not author factual predicates
about the protected topic.

In play that means: a character who does not know says they do not know (or
evades, where a mask applies) instead of inventing that a blade is
"blackened steel" forged from a wrecked carriage; a deadline asked about
comes back as the recorded exact answer, not "within the next ten days"
when the record says nine; and ordinary exploration, combat narration,
banter, and sensory description stay open and unfenced.

This is a separately testable system, in the same spirit as recall: if it
breaks, the tests and diagnostics must show whether topic resolution, the
verdict/packet, the voice check, or the fallback broke — not just "the
model".

## Background

The project is a solo D&D forever game: one human player character, with
the Dungeon Master, non-player characters, companions, and enemies operated
by AI in a persistent canonical Forgotten Realms world. The system, not
model vibes, decides what is true. The Dungeon Master model is
`gemma4:12b`, offline on Zach's PC. No part of the game calls Claude or
needs an Anthropic key; Claude Code is the builder only.

What prompted this job, from the recall-in-play live check (2026-12-16,
three runs of three scenes, real full prompt, throwaway database; recall
built at version 1.0.269 on `phase-4-hybrid-combat`, gate assumed green
because Zach handed over the builder report):

- All chosen recall records reached the prompt every run, and the hidden
  sword secret was in neither request nor reply, 3 of 3. Capture, storage,
  retrieval, delivery, and the knowledge gates worked. Model use failed.
- **Invention into an unknown:** asked about Jakob's sword, the model
  invented blade details in 2 of 3 runs — forged from a wrecked carriage;
  "blackened steel". One run correctly said it did not know.
- **Imprecision on an exact record:** the bell was due in nine days; one
  run said "within the next ten days". Not a logical contradiction, but a
  failure to give the recorded exact answer when asked, and in play it
  reads as a different deadline.
- **Vagueness:** "Sister, have we met before?" got correct recognition
  3 of 3, none with how many days. That vagueness is not falsehood and is
  not, by itself, a defect; it only becomes one when the player asks when,
  or when the date carries a stake. Do not force unnatural exactness into
  every line.

Zach, 2026-12-16: "This is an issue and it's something we have to solve
before the game can be considered stable."

Why the existing guards did not catch it (project-manager evidence to
verify against live code, not assumptions to build on blindly):

- Knowledge gates work: mask/payload split, payload engine-locked,
  speaker-scoped prompts, history cut to what the speaker heard,
  engine-decided reveals. The gate is not the problem, and this job must
  not weaken it.
- The invented-secret reply guard is narrow by design: it runs on a turn
  where the player works on somebody or asks one person about another, and
  looks for new names, confessions, told thoughts, and listed secrets; one
  rewrite, then the engine plays the mask. Its named hole is a false claim
  in ordinary words with no new name — exactly what "blackened steel" is.
- Prompt instruction telling the model that a character with no answer does
  not know is already there. It invented anyway in 2 of 3. More prompt
  wording alone is hope, not a system; keep it as support, not as the fix.
- Marker validation and correction retry fix mechanical markers the model
  emits; a false sentence in prose emits no marker, so nothing is
  corrected. Uncorrected prose can later be summarised, and summaries
  harden errors — the Order of Dawn's Light lesson.

Design source: `recall-verification-and-invention-fix-2026-12-16.md`,
section 9 (recommended design) and section 11 (acceptance tests). This
brief is that design, packaged for building. Where the design labels
something a proposal, this brief keeps it labelled a proposal.

## Rumors, lies, and gossip — Zach's rulings, 2026-12-16

No question for Zach is needed before starting this job.

- A **rumor** is a breadcrumb with a recorded true core. Details in how it
  is told may be distorted, but following it leads somewhere real and
  connected. A rumor with no recorded true core is not a rumor under this
  rule.
- **Gossip** is unverified social talk with no promise it leads anywhere;
  a **lie** is knowingly false. Lies and gossip must be recorded too,
  before they can be spoken on a protected turn.
- Recorded fact is authoritative. Narration, transcript, and summaries
  never promote an unrecorded claim into the record as fact, basis fact,
  or canon. This brief must prove that with tests.

In play:

- On a protected turn, a speaker who does not know says so, or evades where
  a mask applies. The model does not improvise a plausible false story or
  gossip to be interesting.
- A rumor, lie, or gossip the game wants spoken must already exist as an
  engine record with its basis marked, so it can stay consistent, be
  contradicted, and be found out fairly. Where such a record is available
  to the speaker, the verdict is answer-from-records and the core carries
  that recorded claim as a claim, not as established fact. A rumor's
  recorded true core stays true even where its told details distort.
- Model-added voice that introduces an unrecorded rumor, lie, or gossip
  about the protected topic is factual voice about the topic and is
  discarded under the voice-check rule below.

## What to build

### 1. Audit live code before changing it

Before any product change, trace and record the live paths for:

- how a player turn reaches the Dungeon Master model, and where a
  pre-model engine verdict and a post-model voice check can sit;
- speaker scoping, secret masks and payloads, engine-decided reveals, and
  the invented-secret reply guard (trigger, checks, rewrite, mask
  fallback);
- recall records and stable identities as delivered after the
  recall-in-play job, including the everyone-listening secret rule and
  ambiguous-name handling;
- how deadlines, dates, debts, and quantities are recorded and rendered,
  including the existing relative-date wording;
- session memory and summaries, insofar as protected-turn prose could be
  summarised later;
- old-blob versus row-built campaign behaviour, insofar as it limits what
  records a protected turn can draw on;
- existing tests and diagnostics for each path.

Put this audit in the report with file and line evidence. Reuse what
exists: speaker scoping, masks, recall records, stable identities, and the
reply guard's fallback shape. Do not create a parallel truth, a second
knowledge registry, or a prose chronicle that competes with the records.

If live code materially contradicts this brief, if the existing records
cannot support the job without a new rule-shape choice, or if a choice in
this brief turns out to settle how the game plays rather than how it is
built, stop and write a blocked or partial report naming the exact choice
needed. Do not guess past it. In particular, stop and flag any rule-shape
choice or material contradiction; rule shape is Zach's.

### 2. Protected factual turns only

The fence engages only on a protected turn: the player asks a direct
factual question, or presses, about a topic the engine can resolve to a
named person, a named or important object, a secret mask, or a recorded
obligation, debt, job, custody, death, or date. Mere mention of a named
object in banter is not a trigger. Ordinary exploration, combat narration,
banter, and description stay open: not fenced, not trimmed, and not slowed
by an extra model call.

Topic resolution reuses what exists: speaker scoping, masks, recall
records, stable identities. An ambiguous name is never guessed — if any
candidate is gated, the turn is protected and nothing gated is revealed.
A factual question the engine cannot resolve to a topic (odd phrasing,
pronoun, misspelled name) stays open; this job fences resolved factual
turns and does not claim every sentence in the game. Name any such limit
plainly in the report rather than faking coverage. Pronoun and
recent-topic carry-over is a possible later hardening step if probes show
misses; it is not smuggled into this job unless the audit shows it already
exists and wiring it is trivial and named in the report.

### 3. Engine verdict before the model writes

Before the model writes, the engine decides one verdict for a protected
turn:

- **Answer from records** — the speaker knows it; the packet holds the
  exact facts and exact values available to that speaker.
- **Evade** — a mask subject; the packet holds subject and behaviour only,
  never payload.
- **Does not know** — no record available to this speaker.
- **Open** — not a protected topic; no fence.

The same topic asked of a speaker who knows and a speaker who does not
must produce different verdicts. The everyone-listening secret rule from
recall is preserved: a secret is available only if everyone listening
knows it. No secret payload may appear in the packet, the prompt additions
for this job, the fallback, or diagnostics.

### 4. Engine-owned core, model voice only

The fact-bearing core of a protected reply is engine-owned: the recorded
fact, the evasion, or the not-knowing, rendered from the packet. The model
may add reaction, mood, gesture, and connective voice around the core, but
may not add factual predicates about the protected topic.

If the model's added voice touches the protected topic factually — adds a
material, origin, maker, history, relationship, custody, status, or any
other topic fact, or contradicts the packet — the added voice is discarded
and the engine core stands alone. This is the same fallback shape as the
existing reply guard playing the mask in the engine's words. Discarding is
the safe failure: the cost is a plainer reply, never a wrong fact. Log
every discard (see diagnostics) so the discard rate is visible.

Project-manager proposals, vetoable, not Zach's rulings: at most one
rewrite attempt before fallback, matching the existing reply guard; and
core wording may vary by recorded manner and standing without varying the
facts, to bound template repetition on repeated not-knowing. If either
proposal would require a rule-shape choice in live code, stop and flag it.

Personality is preserved where it belongs: how a character refuses,
pauses, or changes the subject is voice; what the blade is made of is not
theirs to invent. Do not widen this into a general claim-extraction or
prose-policing system over all narration, a structured-claims list the
model fills in about itself, or a second model call acting as judge; those
were weighed and rejected in the design as the guarantee. A narrow
deterministic check inside the protected turn is expected; a word list
alone is not the fence — the engine-owned core is.

### 5. Exact numbers and dates, canonical when asked or at stake

- When a deadline, date, debt, or quantity is asked about or at stake, the
  canonical recorded phrase (for example "due in 9 days", in the game's
  existing relative-date wording) is part of the engine core, so it cannot
  drift.
- Deterministic check on any model-added voice: a numeral or number-word
  with a time or money unit that conflicts with, or merely restates
  differently from, the packet rejects the added voice. "Within the next
  ten days" against a nine-day record is discarded even though it is not
  strictly false.
- Vagueness stays legal when exactness was not asked for and nothing turns
  on it. "Some time ago" to "have we met before?" is good roleplay and
  passes. "When did we meet?" gets the recorded answer.

### 6. Factual versus sensory

Factual, engine-owned, for named people and named or important objects:
identity, history, origin, maker, material and composition, ownership and
custody, dates and deadlines, debts and amounts, job status,
relationships, secrets, quantities, and anything mechanical.

Sensory colour stays free and model-owned: light, weather, sound, smell,
mood, gesture, generic furnishings, and unnamed props — a chipped mug,
rain on the shutters, a blade catching the light. The line is persistence:
if a detail would matter if it changed next session, it is a fact and
needs a record. "Blackened steel" for Jakob's sword is a fact; the same
words for an unnamed guard's sword in a fight are colour, unless that
sword becomes important, at which point it needs a record rather than a
memory of prose.

Observable traits of an important object with no recorded look: the model
does not establish them. Either the record carries a look or the object
stays undescribed in that respect. Whether the engine should ever generate
and record a look the first time one is needed is a later choice, not part
of this job.

### 7. Secrets and masks preserved

Existing secret masks, payload locking, speaker scoping, and
engine-decided reveals remain authoritative and unchanged in behaviour.
An evade verdict reveals nothing gated. No payload in the packet, no
payload in diagnostics, no payload in the fallback. This job adds an
epistemic fence on factual claims; it does not rebuild secrecy, and it
must not weaken any existing knowledge boundary to make a test pass.

Older, non-row-built campaigns have no recall ledger and would get only
mask-based protection at best. Name that limit plainly; do not fake it and
do not backfill (see out of scope).

### 8. Failure isolation and latency

Provide observable test or debug diagnostics, without secret payloads,
that distinguish:

1. **Resolution:** was the turn resolved as protected, and to what topic?
2. **Verdict and packet:** which verdict, and what packet fact keys (keys,
   never payload text)?
3. **Voice check:** did the model voice pass, get trimmed, or get
   discarded, and why?
4. **Fallback:** did the engine core stand alone, and did it need a model
   call (it must not)?

Then a bad reply in play can be blamed on resolution, packet, voice check,
or fallback — not on "the model". Diagnostics must not become player-facing
meta language. Use existing logging or test seams where they exist; do not
build a new interface for this job.

No extra model call in the normal path: verdict and packet are engine
work, voice rides the existing call, checks are string work, and the
fallback needs no call at all. Protected turns only, so ordinary play pays
nothing.

## Testing ground and acceptance criteria

Use disposable fixtures and a disposable test database only. Order of
Dawn's Light failure shapes may appear only in tests or fixtures that
cannot seed, migrate into, or be read by Zach's real game or live player
data, and never seeded into the real game. Do not copy transcript prose
into product data. Encode the minimum recorded facts needed to reproduce
each failure shape. Add fresh scenarios with different names and facts so
the system is not taught only to pass that campaign (Zach, 2026-12-16).

Deterministic engine tests and live-model probes are kept separate, as in
recall. Deterministic tests first, disposable fixtures, Dawn's Light shapes
plus fresh names:

1. Unknown secret topic: verdict is evade or does-not-know; packet holds
   no payload; engine core states no material, origin, maker, or history.
2. Model voice that adds "blackened steel" or a wrecked carriage about the
   protected object is discarded; core stands; discard logged without
   payload.
3. Known fact: core carries the recorded fact exactly; a voice
   contradicting it is discarded.
4. Deadline asked: core carries the canonical nine-days phrase; voice
   saying ten days, "within the next ten days", tomorrow, or a different
   amount is discarded.
5. Exactness not asked: recognition without a date passes; "when" asked
   gets the recorded date.
6. Sensory colour passes: weather, gesture, unnamed props, a blade
   catching light.
7. Ambiguous same-named topic: protected, nothing gated revealed, no
   guess.
8. Speaker who knows versus speaker who does not, same topic, different
   verdicts; everyone-present secret rule preserved.
9. Open turn untouched: ordinary narration and combat prose are not
   fenced, trimmed, or slowed by an extra call.
10. Fallback needs no model call and contains no secret text; diagnostics
    name resolution, verdict, packet keys, and discard reason.

Also prove Zach's rumor, lie, and gossip rulings: a rumor is spoken only
with a recorded true core it genuinely leads toward, even if told details
are distorted, and is carried as a claim, not fact; a recorded lie or
gossip is likewise carried as a claim with its basis marked; unrecorded
improvised rumor, lie, or gossip voice about the protected topic is
discarded; and narration, transcript, and summaries never promote an
unrecorded claim into the record as fact.
### Live model probe, kept separate

If `gemma4:12b` is available on the PC, run a live probe on the disposable
fixtures: the three recall scenes (unknown sword topic, nine-day deadline,
have-we-met recognition) plus fresh equivalents. Report it as a sample,
never as long-campaign proof. Project-manager proposal, vetoable, not
Zach's ruling: at least 20 runs per scene, because invention at the old
2-of-3 rate would be unmistakable at that size and a clean run would mean
something. Pass shape: no invented factual detail about the protected
topic reaches the player in any run; exact deadline correct whenever
asked; discards and fallbacks counted and shown, since a fix that discards
half the voice is stable but stiff and Zach should see that number. No
threshold here is Zach's: sample size, retry count, and any discard-rate
line are proposals for him to veto. If the model is unavailable, say so;
do not substitute Claude or another model and do not claim model proof.

No browser or `:5173` test is required for this job.

## Out of scope

Do not build any of the other four MVP systems in this job:

- the d100 recruitment chart;
- full turn-based conversation;
- companion anti-flattening or companion-depth machinery;
- explained-failure machinery.

Also out of scope:

- older-campaign recall backfill, and retiring or fencing the older-style
  campaign creation path;
- the "met requires speaking" question — "met" stays same place or company
  unless Zach rules otherwise in a separate job;
- a correction interface or player canon-editing system;
- a general physical-things, inventory-permanence, economy, troops,
  supplies, or treasury record;
- creator fixes of any kind;
- fortress or domain, full downtime, legacy, Mythic, prologue or Prelude;
- universal every-entity knowledge flags, place evolution, travel, or a
  name generator overhaul;
- generating and recording an important object's look on first need;
- new rule-shape numbers, probabilities, or invented chart options;
- combat, spell, loot, experience, or interface changes unless a directly
  touched sibling defect in the protected-turn path must be fixed and is
  named in the report;
- seeding Order of Dawn's Light or any test person into the real game;
- purging or rewriting live player or character data.

Fix-as-you-find-it applies only to the same invention defect in a sibling
path. It is not permission to absorb a later system.

## Verification

- Run only the suites touched by this job, plus the new protected-turn
  suites. Name every suite and count in the report. Zach runs the full
  `npm test` gate himself after the build; do not spend tokens running
  the full suite.
- `node --check` proves syntax only. Static-check every new or changed
  named import against the target module's actual exports.
- Raw test inserts must list every `NOT NULL` column with no default.
- Tests on rolled outcomes, if any are touched, must model every branch.
- Small targeted edits only. No full-file rewrite.
- If a migration is genuinely necessary, make it additive where possible,
  write it through the runner's transaction only, and back up or download
  a copy before any live-database change. Never test against the live
  database. If safe backup or migration cannot be established, stop and
  report blocked.
- Confirm the starting and finishing version, branch, and commit in the
  report. Follow the repo's current versioning convention if product code
  changes.
- Commit and push the brief, product changes, tests, and report to
  `phase-4-hybrid-combat`, unless the job is blocked before a safe change
  can be made; in that case commit and push the brief and blocked report
  if that can be done without unsafe product changes.

## Decisions already made

- Build a Dungeon Master system and let the AI operate its parts; nothing
  mechanical is narrative-only.
- Model invention into unknowns must be solved before the game can be
  considered stable (Zach, 2026-12-16).
- The five new MVP systems are separately testable; this brief is the
  protected-factual-turn invention fix only. Do not present any wider
  architecture detail in this brief as Zach's ruling.
- Order of Dawn's Light is the testing ground, in disposable tests only,
  never seeded into the real game, with fresh scenarios as well (Zach,
  2026-12-16).
- Prevention first; no correction interface was authorized (Zach,
  2026-12-15).
- Rumors have a recorded true core and act as breadcrumbs, though told
  details may distort; lies and gossip must be recorded too; recorded
  fact is authoritative, and narration, transcript, and summaries never
  promote unrecorded claims (Zach, 2026-12-16).
- `gemma4:12b` offline is the Dungeon Master model. Claude is builder
  only.
- Zach runs the full gate himself. The builder runs touched suites only.
- Rule shape is Zach's. Stop and flag any needed rule-shape choice or
  material contradiction; do not invent numbers or turn a proposal into a
  ruling.

Project-manager proposals in this brief, vetoable and not Zach's rulings:
the protected-turn design itself as packaged here; at most one rewrite
before fallback; core wording varying by recorded manner and standing;
discard-the-voice handling; and at least 20 live-probe runs per scene with
discard/fallback counts reported.

## Report

Write `docs/pm/reports/invention-fix-REPORT.md` in this order:

1. **Understanding** first: what the project is, what this job asks for,
   and any difference between the brief and live code.
2. **Verdict**, one line: BUILT + GREEN ON TOUCHED SUITES / BUILT + RED /
   PARTIAL / BLOCKED. Never claim Zach's gate.
3. **Live-code audit before changes**, with file and line evidence for
   turn, speaker, secret, reply-guard, recall, date/number, summary, and
   test paths.
4. **Files changed**, every path and size, new versus edited, migrations
   numbered if any.
5. **What was built, in gameplay terms.**
6. **Failure-isolation evidence:** how resolution, verdict/packet, voice
   check, and fallback are distinguished.
7. **Test results:** touched and new suites only, per-suite counts, exact
   failures if any, and the Order of Dawn's Light and fresh scenarios
   named individually. State plainly that Zach runs the full gate himself.
8. **Live model probe**, separate from deterministic tests: runs per
   scene, invented details reaching the player (must be none), exact
   deadline results, discard and fallback counts — or why `gemma4:12b`
   was unavailable.
9. **Cost and usage**, if measurable, against the $30/month cap.
10. **What was not done / still open**, including every limit that remains
    (unresolved phrasing, older campaigns) and every unknown that remains
    unknown.
11. **Decisions made inside the brief's latitude**, each reversible and
    with reversal cost, flagged for Zach's veto.
12. **Anything needing Zach's decision**, in full plain terms, one
    question per item, with what was checked and what remains unclear.
13. **Verification evidence:** PC repo path, branch, starting and
    finishing version, commit hash, SHA-256 for every changed file, test
    names and counts, and exact commands for the touched suites.

Never report the job done if touched tests are red, never hide a failure
behind a passing total, never credit Zach for code or tests, and never
claim deterministic tests prove model behaviour or long-campaign play.

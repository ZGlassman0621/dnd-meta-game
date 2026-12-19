# Brief — feelings-and-plans: feelings, opinions, and plans stay open for roleplay

## Setup

Work on Zach's PC in `D:\DnD Meta Game\dnd-meta-game`. Check out
`phase-4-hybrid-combat`, pull the latest from origin first, and never use
stale `main`. Read `docs/pm/HANDOFF.md`, but where this brief is newer — the
D: path, touched suites only, Zach running the full gate himself — this
brief wins. Place it at `docs/pm/feelings-and-plans/BRIEF.md`; report at
`docs/pm/reports/feelings-and-plans-REPORT.md`. One small job only. No
question for Zach is needed before starting.

## Goal (in play)

"Is Jakob angry with me?" gets roleplay, not an engine sentence saying
"That I do not know."

Questions whose point is a named person's feelings, opinions, plans,
intentions, or desires stay open: the model plays the person, using whatever
the speaker is already allowed to see. Questions of record stay exactly as
protected as the invention fix made them — a sword's material, a secret, a
promise, a nine-day deadline, whether people have met, who is whose brother.
A feelings word must never become a key that unlocks a factual topic.

## Background

Solo D&D forever game: one human player character; Dungeon Master,
non-player characters, companions, and enemies operated by AI in a persistent
canonical Forgotten Realms world. The system, not model vibes, decides what
is true. The Dungeon Master model is Kimi K3.1 Pro (Zach, 2026-12-18), Gemma offline fallback.
part of the game calls Claude; Claude Code is the builder only.

The invention fix was built 2026-12-16 (version 1.0.270, work commit
`755e81d`, `phase-4-hybrid-combat`; builder green on touched suites, Zach's
full gate assumed green in project-manager records because he handed over
the report). On a direct factual question the engine owns the fact-bearing
core, the model adds gesture and atmosphere only, and voice adding topic
facts or conflicting numbers is discarded. Final live probe: no invented
detail reached the player in 120 replies; the engine sentence stood alone
in 73.

Its report named this defect, from reading the code rather than a live run:
an "is" or "did" question about a named person that is really about feelings
or plans, such as "Is Jakob angry with me?", can be fenced and answered
"That I do not know." It asked Zach which he would rather have, since the
invention-fix brief lists relationships as fact. Zach, 2026-12-16: feelings
and plans questions should stay open for roleplay. Recorded relationship
facts were not opened by that answer; see the boundary below.

Live paths named in that report, to verify against current code (its line
numbers were at starting commit `8a7269d` and will have moved):
`server/services/protectedTurnService.js` (resolution, verdict, packet),
`server/services/campaignBuilder/protectedVoice.js` (voice allow-list),
`server/routes/dmSession.js` (turn, model call, reply guard, transcript),
`server/services/campaignKnowledgeService.js` (speaker scoping, masks),
`server/services/campaignRecallService.js` (stable identities,
everyone-listening secret rule, relative dates),
`tests/protected-turn.test.js`, `tests/live/protected-turn-live.mjs`,
`tests/recall-in-play.test.js`, `tests/campaign-secrets.test.js`.
Diagnostics: one console line and `ai_call_log.metadata.protected` per
protected turn, keys only; an open turn has no `protected` entry.

**Migration 130 warning.** The invention fix added migration 130 (two columns
on the existing facts table) and did not run it against the live database.
Before anyone starts the server on the real database, run `npm run backup`
first. This job needs no migration and must not touch the real database:
disposable test database only, no live-server start to test this fix.

## Zach's liar ruling — recorded here, not built here

The report's second question: does somebody who knows the truth and also has
a recorded lie about it always tell the lie? Today they do, to anybody, and
nothing in play creates a rumor, gossip, or lie yet.

Zach ruled 2026-12-16: evidence or trust can make a recorded liar come
clean, but not easily — enemies were too easy to break in Order of Dawn's
Light. That belongs to the future job that first creates lies in play, where
enough evidence or trust, and how hard breaking somebody is, will need his
rule-shape answers. Do not build coming-clean machinery, evidence or trust
thresholds, pressure contests, or lie, rumor, or gossip creation here, and
do not change how a recorded lie is spoken today.

## What to build

### 1. Audit the classifier before changing it

Trace and record, with file and line evidence:

- how a turn is currently classified protected or open — question forms,
  verbs, and topic matches, and the order they are checked in;
- a test reproduction, not only a reading, of "Is Jakob angry with me?" on
  the existing disposable fixture: verdict, packet, and core today. If it
  does not reproduce as described, say so and show what does happen before
  changing anything;
- which relationship questions the code actually protects, and whether any
  relationship, standing, or disposition record exists to draw on. If none
  exists, name the limit; do not invent schema;
- how ambiguous names, masks, objects, obligations, deadlines, and dates
  resolve, insofar as the carve-out must not bypass them;
- where tests can observe the classification reason, without player-facing
  meta language or a new interface;
- the existing tests and fixtures to extend rather than duplicate.

Reuse the existing classifier, resolution, fixtures, and diagnostics. No
parallel classifier, second registry, new table, or new column. If live code
materially contradicts this brief, or the boundary below needs a new
rule-shape choice, stop and write a blocked or partial report naming the
exact choice. Rule shape is Zach's; do not guess past it.

### 2. The carve-out

A question stays open when all of these hold:

- it resolves to a named person, unambiguously;
- the thing asked for is that person's feeling, opinion, plan, intention,
  or desire; and
- no other protected topic is resolved in it — no secret mask subject,
  named or important object, recorded obligation, debt, job, custody,
  death, date, deadline, quantity, or recorded claim.

Another named person as the object of the feeling does not by itself make it
factual: "Is Jakob angry with Garrick?" and "What does Jakob think of
Garrick?" are open.

Representative open forms, to cover in substance in tests (the builder owns
the classifier's exact vocabulary and shape, in the existing code's style,
and must report coverage and limits rather than claim it understands
English):

- Feelings: "Is Jakob angry with me?", "Does Jakob trust me?", "Is Jakob
  afraid?", "Does Jakob hate me?", "Why is Jakob angry with me?"
- Opinions: "What does Jakob think of me?", "Does Jakob think I did the
  right thing?", "What is Jakob's opinion of Garrick?"
- Plans and desires: "What is Jakob planning to do next?", "Is Jakob
  planning to leave?", "What does Jakob want?", "Does Jakob intend to stay?"

Open means genuinely open, as banter already is: no protected packet, engine
core, voice trimming or discard, extra model call, or `protected`
diagnostics entry. Speaker scoping, mask and payload locking, engine-decided
reveals, and the invented-secret reply guard still apply exactly as on any
open turn. Add no payload, record, or secret text to any prompt. Somebody
asked about another person's feelings may still naturally say they do not
know; that is roleplay, not the engine forcing the sentence.

An open reply is narration, not fact. Narration, transcript, and summaries
never promote it into the record as fact (Zach, 2026-12-16). Amended
2026-12-19, after fact intake landed and the first build stopped on this
collision: the reply IS remembered as the person's word, through fact
intake, with provenance — "Jakob says he is planning to leave" — so he
can recall and stand by what he told the player. It is never stored as
fact, and no feeling, plan, disposition, or relationship record is
written as established truth because the model roleplayed one. Zach's
ruling: "Remember it as their word — Jakob stands by what he told me."

### 3. Factual protection keeps precedence

Classify by the thing asked for, not by a feelings word appearing somewhere.
Whatever factual protection exists today remains, including:

- **Relationships and status:** kinship, marriage, membership, employment,
  alliance or standing of record, identity, alive or dead. "Is Jakob
  Garrick's brother?", "Is Jakob married?", "Is Jakob dead?" stay protected
  — recorded answer where a record exists, existing does-not-know handling
  where none does.
- **Events and history:** "Have we met?", "When did we meet?", "Did Jakob
  steal the ledger?", "Did Jakob promise to help?"
- **Knowledge:** "Does Jakob know about the sword?" is record, not opinion.
- **Secrets and masks, objects, custody, material and origin, promises,
  debts, jobs, deadlines, dates, quantities, recorded claims** — unchanged.

Disguised factual questions stay protected: "What does Jakob think his sword
is made of?", "Does Jakob feel the bell is due tomorrow?", "Is Jakob angry
that the bell is due in ten days?" So does a feelings question about a
protected thing: "Is Jakob angry about the sword?" stays protected in this
small job; name it in the report as a known limit rather than open a hole
beside the secret.

An ambiguous name is still never guessed. "Is Marcus angry with me?" where
two Marcuses could be meant keeps the existing clarification ("Which Marcus
do you mean?"). Identity is fact even when the feeling is not.

### 4. Mixed questions: safe handling, no new composition

A two-part question with a separable factual clause — "Is Jakob angry with
me, and when is the bell due?" — remains protected as a whole, as two-part
questions already behave: the factual core comes back exact, voice adding
topic facts or conflicting numbers is discarded, and the feelings part may
go unanswered. That half-answered limit already exists; do not build clause
splitting, two-answer composition, or a second model call, and do not open
the whole turn because one clause is about feelings. If the audit shows safe
composition already exists, use it and say so; do not build it new here.

Project-manager operational call, vetoable at the gate, not Zach's ruling:
factual precedence for mixed and topic-carrying questions. The cost is a
plainer or half answer; the alternative is an invention hole with a feelings
word for a key.

### 5. Nothing else moves

No change to the voice allow-list, core wording, verdicts, packet contents,
exact-number check, masks, speaker scoping, recall, summaries, or diagnostics
shape beyond what the carve-out requires. No extra model call in any path.
Exploration, combat narration, banter, fights, rolls, and engine-decided
press, search, or reveal turns behave exactly as before.

## Testing and acceptance

Disposable fixtures and database only. Order of Dawn's Light shapes only in
tests that cannot seed, migrate into, or be read by Zach's real game, never
seeded into it; fresh scenarios with different names as well (Zach,
2026-12-16). Extend existing fixtures where they fit. Deterministic tests
first, model stubbed as the existing suites do:

1. **Dawn's Light, open:** "Is Jakob angry with me?", "Does Jakob trust me?",
   "What does Jakob think of Garrick?", "What is Jakob planning to do next?",
   "Why is Jakob angry with me?" — no packet or core, no `protected` entry,
   stubbed prose untrimmed, no extra call.
2. **Fresh, open:** equivalents on the fresh cast (for example Ilsa Venn
   afraid, Bram Teller planning, Corin Ashby's opinion of somebody), at least
   one feelings, one opinion, and one plan form not worded identically to the
   Dawn's Light cases.
3. **Factual regressions:** unknown sword asked of Garrick; sword asked of
   Jakob with no payload in packet, prompt additions, fallback, or
   diagnostics; nine-day abbey bell exact with ten-days voice discarded;
   "have we met" and "when did we meet"; a fresh equivalent such as Bram
   Teller's four-day ferry rope. The whole existing protected-turn suite
   still passes; any changed assertion named and justified.
4. **Relationship and status fenced:** kinship or marriage, alive or dead,
   and "Does Jakob know about the sword?" stay protected, limits named where
   no record exists.
5. **No feelings key:** "What does Jakob think his sword is made of?", "Is
   Jakob angry about the sword?", and a feelings-word deadline question stay
   protected; invented material or a wrong deadline in stubbed voice is
   discarded.
6. **Mixed two-part:** feelings plus the bell deadline stays protected, core
   carries the exact nine days, conflicting voice discarded. The feelings
   half going unanswered is acceptable and reported, not hidden.
7. **Ambiguity:** "Is Marcus angry with me?" with two Marcuses keeps the
   clarification and reveals nothing gated.
8. **Open is not record:** an open feelings or plan reply writes no fact,
   ledger event, claim, or disposition record, insofar as existing seams can
   observe it; name any part that cannot be observed.
9. **Open turn untouched:** ordinary narration and combat prose remain
   unfenced, untrimmed, and without an extra call.

### Live probe, separate and proportionate

Run a small live probe on Kimi on the disposable fixtures
through the real turn route. Project-manager proposal, vetoable, not Zach's
ruling: 10 runs each of three scenes — a Dawn's Light feelings question where
roleplay is possible, a fresh plan or opinion question, and one factual
regression (unknown sword or nine-day deadline). A sample, never
long-campaign proof.

Pass shape: feelings and plan turns classify open every run, no protected
entry or engine core, no withheld secret; the factual scene reaches the
player with no invented detail and any deadline exact. Do not assert a
particular emotion or plan — a natural "I don't know" from somebody who would
not know is not a failure. Show enough of the open replies, or a faithful
summary, to see whether they read as roleplay. If the model is unavailable,
say so; do not substitute another model or claim model proof. No browser or
`:5173` test is required.

## Out of scope

- Lie, rumor, or gossip creation; coming-clean machinery; evidence, trust,
  or pressure thresholds or contests (Zach's not-easily ruling above is for
  the future lie-creation job).
- Pronouns and recent-topic carry-over ("what is it made of?"), places as
  protected topics, misspelled names, objects with no record and no named
  owner, questions without a question mark or "tell me". These stay open and
  can still draw invention; name them again in the report. Sole exception: a
  trivial sibling in the very classifier lines being edited, needing no new
  resolution machinery, may be fixed and must be named separately. When in
  doubt, leave it out.
- Clause splitting or two-answer composition.
- A disposition, trust, mood, or relationship system; recording feelings or
  plans; companion anti-flattening.
- The d100 recruitment chart, full turn-based conversation,
  explained-failure machinery.
- Older-campaign recall or protection; the older-style creation path; the
  "met requires speaking" question ("met" stays same place or company).
- Correction interface, physical-things record, creator fixes, fortress or
  domain, full downtime, legacy, Mythic, prologue or Prelude.
- Voice allow-list widening, a rewrite attempt, manner-varying core wording,
  or stiffness work on protected replies.
- Fake bracketed system notes on unprotected turns, beyond reporting any
  seen in the probe.
- New rule-shape numbers or probabilities. Seeding test people into the real
  game; purging, rewriting, or migrating live data.

Fix-as-you-find-it applies only to the same misclassification defect in a
sibling path.

## Verification

- Touched suites only, every suite and count named. Zach runs the full
  `npm test` gate himself; do not run the full suite.
- `node --check` proves syntax only; static-check every new or changed named
  import against the target module's actual exports.
- Raw test inserts list every `NOT NULL` column with no default. Rolled
  outcomes, if touched, model every branch. Small targeted edits only.
- No migration expected. If the audit says one is genuinely necessary, stop
  and report blocked instead of adding it here. Never test against the live
  database; repeat the migration 130 backup warning in the report.
- Confirm starting and finishing version, branch, and commit; follow the
  repo's versioning convention if product code changes.
- Commit and push brief, changes, tests, and report to
  `phase-4-hybrid-combat`, unless blocked before a safe change; then commit
  and push brief and blocked report if that can be done safely.

## Decisions already made

- Build a Dungeon Master system and let the AI operate its parts; nothing
  mechanical is narrative-only.
- Model invention into unknowns must be solved before the game can be
  considered stable (Zach, 2026-12-16). The fence built for that stays; this
  job narrows its classification only.
- Feelings and plans questions stay open for roleplay (Zach, 2026-12-16).
- Rumors have a recorded true core and act as breadcrumbs, though told
  details may distort; lies and gossip must be recorded too; recorded fact
  is authoritative, and narration, transcript, and summaries never promote
  unrecorded claims (Zach, 2026-12-16).
- Evidence or trust can make a recorded liar come clean, but not easily
  (Zach, 2026-12-16). Future lie-creation work only.
- The five new MVP systems are separately testable; this is the
  feelings-and-plans carve-out only. Do not present wider architecture detail
  here as Zach's ruling.
- Order of Dawn's Light is the testing ground, disposable tests only, never
  seeded into the real game, with fresh scenarios (Zach, 2026-12-16).
- Kimi K3.1 Pro is the Dungeon Master model, Gemma fallback; Claude is builder only.
  Zach runs the full gate; the builder runs touched suites only.
- Rule shape is Zach's. Stop and flag any needed rule-shape choice or
  material contradiction.

Project-manager operational calls and proposals, vetoable and not Zach's
rulings: factual precedence for mixed and topic-carrying questions; ambiguous
names keeping the clarification on feelings questions; 10 live-probe runs each
of three scenes.

## Report

`docs/pm/reports/feelings-and-plans-REPORT.md`, in this order:

1. **Understanding** first, and any difference between brief and live code.
2. **Verdict**, one line: BUILT + GREEN ON TOUCHED SUITES / BUILT + RED /
   PARTIAL / BLOCKED. Never claim Zach's gate.
3. **Audit before changes**, file and line evidence, including whether the
   defect reproduced in a test and what relationship records, if any, exist.
4. **Files changed**, path and size, new versus edited; migrations none
   expected, say so, and repeat the migration 130 backup warning.
5. **What was built, in gameplay terms**, with the open and protected examples
   as they now behave.
6. **Classifier boundary and limits:** what opens, what stays protected,
   mixed and ambiguous handling, every known miss in either direction.
7. **Test results:** touched suites only, counts, exact failures, changed
   assertions justified, Dawn's Light and fresh scenarios named. State plainly
   that Zach runs the full gate himself.
8. **Live probe**, separate: runs per scene, classification every run, any
   secret or invented factual detail reaching the player, exact deadlines —
   or why the live probe was unavailable.
9. **Cost and usage**, if measurable, against the $30/month cap.
10. **Not done / still open**, including pronouns, places, misspellings,
    two-part half answers, older campaigns, and lie creation unbuilt.
11. **Decisions inside the brief's latitude**, reversible, with reversal cost.
12. **Anything needing Zach's decision**, full plain terms, one question per
    item, with what was checked and what remains unclear.
13. **Verification evidence:** PC path, branch, starting and finishing
    version, commit, SHA-256 for every changed file, test names and counts,
    exact touched-suite commands.

Never report done if touched tests are red, hide a failure behind a passing
total, credit Zach for code or tests, or claim deterministic tests prove model
behaviour or long-campaign play.

## Amendment 2026-12-19 (audit findings, Zach asked for all three addressed)

1. **The defect's shape.** "Is Jakob angry with me?" asked of Jakob is
   already open; asked of Garrick, the game recited an unrelated
   recorded fact about Jakob; asked of nobody, "Nothing you know
   settles that." The carve-out must cover all three addressees, and
   tests must pin each: asked of the person, asked of another, asked
   of nobody. Reciting an unrelated recorded fact in answer to a
   feelings question is a failure case by name.
2. **Status asked of the person himself.** "Is Jakob married?" or
   "Is Jakob dead?" asked of Jakob is open today by the same
   addressee rule; the brief assumed protected. Factual protection
   keeps precedence regardless of addressee: status, kinship,
   identity, alive-or-dead questions stay protected whoever is
   asked, with recorded answer where a record exists. Fix this
   sibling in the same job and pin it in tests.
3. **Live probe voice.** Kimi is the main voice; its key lives in the
   `MOONSHOT_API_KEY` environment variable on Zach's PC, not in
   `.env`. If the builder shell does not inherit it, say so in the
   report and run the probe however the key is reachable without
   committing or logging it; never silently probe Gemma and report
   it as the live voice.

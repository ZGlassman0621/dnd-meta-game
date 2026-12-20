# Brief — self-knowledge-invention: a person asked about themselves answers, and the answer becomes fact

## Setup

Work on Zach's PC in `D:\DnD Meta Game\dnd-meta-game`. Check out
`phase-4-hybrid-combat`, pull the latest from origin first, and never use
stale `main`. Read `docs/pm/HANDOFF.md`, but where this brief is newer —
the D: path, touched suites only, Zach running the full gate himself —
this brief wins. Place it at `docs/pm/self-knowledge-invention/BRIEF.md`;
report at `docs/pm/reports/self-knowledge-invention-REPORT.md`. One job
only. No question for Zach is needed before starting; stop and flag any
rule-shape choice or material contradiction instead of guessing.

**Back up first:** `npm run backup` before starting the server on the
real database. Migrations 130, 131, and 132 may still be unapplied there.
All testing on a disposable database; never seed test people into the
real game.

## Goal (in play)

Jakob, asked "Are you married?", answers like a person who knows his own
life. If nothing is recorded, the Dungeon Master invents the answer —
consistent with who Jakob is — and the engine writes it into the record
as established fact, so Jakob, Garrick, and anyone else asked later all
give the same answer, this session and every session after.

Zach's ruling, 2026-12-20, verbatim intent: "The engine must be able to
invent facts that then fill the databank. If I ask a specific character
something, then [they] will be able to answer questions about themselves,
otherwise it doesn't make sense. If the facts don't exist, the AI DM
should invent them — but then those must become facts!"

The trigger: feelings-and-plans shipped as version 1.0.274 (`f27f640`,
gate assumed green — Zach handed the report over). Its one open question
was that Jakob asked "Are you married?" with nothing recorded now says
"That I do not know," because the amendment protected status questions
whoever is asked. Zach's verdict: silly. A person knows whether they are
married. This job replaces that dead end with invention-then-record —
but only for self-knowledge, under the fences below.

## Background

Solo D&D forever game: one human player character; Dungeon Master,
non-player characters, companions, and enemies operated by AI in a
persistent canonical Forgotten Realms world. The system, not model
vibes, decides what is true. The Dungeon Master model is Kimi K3.1 Pro
(Zach, 2026-12-18), Gemma offline fallback. No part of the game calls
Claude; Claude Code is the builder only.

What already stands, and this job must not weaken:

- **Invention fix** (1.0.270): on a protected factual turn the engine
  owns the fact-bearing core; model voice adding topic facts or
  conflicting numbers is discarded. Recorded fact is authoritative;
  narration, transcript, and summaries never promote an unrecorded claim
  into the record.
- **Fact intake** (1.0.273, shipped as built, search words off): what
  people say is captured as their word, with provenance — speaker,
  hearers, when — never as fact. A nod intended as the affirmative and
  fitting the person is stored as *indicated*. Mismatched replies never
  become records.
- **Feelings and plans** (1.0.274): a question whose point is a named
  person's feeling, opinion, plan, intention, or desire stays open for
  roleplay, whoever is asked; the reply is remembered as their word.
  Status questions (marriage, family, alive-or-dead) are protected
  whoever is asked, and answered only by a record about that subject.
  Mixed questions and unlisted wordings stay engine-answered; that
  caution is by design and unchanged here except where this brief says
  so.

This job is the deliberate, narrow exception to "talk never becomes
fact": a person's answer about **themselves**, given because the player
asked them directly, becomes fact — because the alternative is a person
who does not know their own life. Everything else about claims stays
exactly as ruled: a lie is still a claim, a rumor still needs its
recorded true core, gossip still proves nothing.

**Systems are attempts** (Zach, 2026-12-18): log in the report that this
is an attempt at self-knowledge, not necessarily the best way; name the
alternatives considered (deflection without stating anything was the
builder's proposal and Zach rejected it; pre-generating every person's
full biography at creation was not chosen — invention on asking keeps
people light until the player cares). Report honestly if testing shows
a better shape rather than defending this one.

## The rule

### 1. Self-questions get a real answer

When the player asks a present person about **themselves** — their
marriage, family, kin, history, home, trade, past, feelings — the
person answers in character. Three cases:

- **A record exists.** The record wins, exactly as today. The engine
  answer stands; the model does not improvise over it. If the record
  and the person's characterization seem to conflict, the record still
  wins and the conflict is flagged in diagnostics, not resolved by
  invention.
- **No record exists.** The Dungeon Master invents an answer
  consistent with everything the engine already holds about this
  person: characterization, disposition, hidden agenda, occupation,
  place, era, and any facts already recorded about them. The invention
  must not contradict any recorded fact about anyone, any locked
  secret, or canonical world state the prompt carries.
- **A recorded lie or agenda covers the topic.** The person may lie
  about themselves, and the lie is recorded as a lie (their word,
  marked against the truth where the engine holds it), never as fact.
  Absent a recorded lie, agenda, or secret that supports deception on
  this topic, a self-answer is true. The model does not get to decide
  on its own that this person is lying today.

### 2. The invention becomes established fact, with provenance

When case two fires, the engine writes the invented answer into the
record as established fact about that person, with provenance:
invented on asking, who asked, the world date, and the question that
prompted it. From then on it is indistinguishable in force from any
other recorded fact:

- Later answers are consistent whoever asks — Jakob asked again,
  Garrick asked about Jakob, a companion asked next session. The
  protected-turn fence answers from the record, as it does today.
- Recall carries it like any other fact about the person.
- It is never silently overwritten. If play later genuinely changes it
  (Jakob marries in play), that is a new recorded event superseding
  the old fact through the existing event machinery, not an edit.
- Provenance stays queryable in diagnostics and the call log, so a
  human can always tell which facts were invented on asking. It is
  never shown to the player as a label; in the fiction it is simply
  true, and always was.

Write through the existing record machinery if it can carry provenance;
if it cannot, the smallest schema addition that can, with a migration,
named in the report. Do not build a parallel fact store.

### 3. Feelings asked of the person are theirs

Zach, 2026-12-20: feelings asked of the actual person in question are
theirs — authoritative, not merely their word. So "Are you angry with
me?" asked of Jakob settles that Jakob is (or is not) angry, as his
stated feeling at that moment, recorded with the same provenance.
Feelings asked of someone else ("Is Jakob angry with me?" asked of
Garrick) stay as shipped in 1.0.274: open roleplay, remembered as the
speaker's word, never as fact about Jakob. A feeling is a state, not a
biography fact: a later self-answer may differ because time passed and
things happened, and the newer answer supersedes as the current state
without making the earlier one a lie. Keep the history; answer from
the latest.

Plans asked of the person themselves follow the same shape as feelings:
their stated plan is authoritative as their intention now, recorded as
such, and may change in play without contradiction. A plan is not a
promise unless the existing promise machinery says it is.

### 4. What does not change

- **Third-party questions about someone with no record** keep today's
  behaviour: engine does-not-know or natural deflection. The engine
  does **not** invent facts about absent people, or about a present
  person asked about someone else. Invention is a self-knowledge
  right, not a general gap-filler. (If Garrick is asked "Is Jakob
  married?" and nothing is recorded, Garrick does not know — until
  Jakob has been asked and it is fact, after which Garrick answers
  from the record like anyone.)
- **Secrets and masks are unchanged.** A self-question whose true
  answer is a locked secret does not invent around it, confirm it, or
  deny it in a way that leaks. The person deflects, evades, or lies
  only as the existing secret machinery already allows, and nothing
  invented is written that touches the secret's subject. A secret is
  never invented away.
- **Objects, promises, debts, deadlines, quantities, events, and
  recorded claims** stay fenced exactly as today, including when the
  person is asked about their own sword, their own promise, their own
  debt. Self-knowledge is about who a person is, not a key that
  unlocks every factual topic with their name on it. Mixed questions
  ("Are you married, and when is the bell due?") stay engine-answered
  as shipped; splitting them is out of scope.
- **Ambiguous names** are never guessed, as today. If two Jakobs are
  present, the existing clarification stands; no invention fires until
  the person is unambiguously identified and addressed.
- **The player character** is never invented for. Questions about the
  player's own character follow existing handling.
- **Narration still never promotes.** Only a direct self-answer to a
  direct self-question becomes fact. Colour the model adds around it,
  facts about other people mentioned in passing, and anything in
  narration stay talk, captured at most as the speaker's word by fact
  intake.

### 5. How the answer is produced

The engine decides the case (record / invent / lie-supported / secret /
third-party) before the model speaks, as it does for protected turns
today. In the invent case the model proposes the answer in character;
the engine checks it before it reaches the player and before anything
is written:

- consistent with the person's recorded facts and characterization the
  prompt carried;
- no contradiction of another person's record, a locked secret, or a
  quantity/date/deadline (self-knowledge answers that smuggle in a
  number the engine cannot verify are refused or trimmed to the part
  that is pure self-knowledge);
- grounded in the question asked — a mismatched reply invents nothing
  and writes nothing, per the fact-intake rule;
- one fact per answer, at the grain the question asked. "Are you
  married?" invents married-or-not and, if the answer names a spouse,
  the spouse's name as part of the same fact — it does not invent the
  spouse's whole family, a wedding date with a number in it, and a
  dowry debt.

If the proposed answer fails the check, the person deflects in
character ("That's my own business") and nothing is written; the
question may be asked again another day. A failed invention must never
surface as "That I do not know" from the person themselves — that
sentence is the defect this job removes. Diagnostics record which case
fired and why, with no secret text.

How exactly the proposal is elicited (a marker, a structured field, a
second cheap call after the reply like fact intake) is the builder's
operational choice; name it in the report with its cost and added wait.
The player's wait should not grow if it can ride an existing call;
measure and report either way.

## Tests

Disposable database, invented cast, fresh scenarios plus the pinned
cases. Touched suites only; Zach runs the full gate.

1. **The Jakob case, pinned.** No record: Jakob asked "Are you
   married?" answers yes or no in character, never "That I do not
   know." The answer is in the record afterwards as established fact
   with invented-on-asking provenance.
2. **Consistency across askers.** After the invention, Garrick asked
   "Is Jakob married?" and Jakob asked again both answer from the
   record, same answer. A third person asked in a later session
   agrees.
3. **Record wins.** With a recorded marriage (or recorded
   unmarried state), Jakob's answer matches the record even if the
   model proposes otherwise; the proposal is discarded and nothing
   new is written.
4. **No contradiction.** An invention that would contradict an
   existing recorded fact about Jakob or anyone else is refused;
   deflection shown, nothing written.
5. **Secret not invented away.** A person with a locked secret touching
   the asked topic deflects/evades per existing machinery; no invented
   fact is written on that subject; the secret does not leak in the
   reply, the record, or diagnostics.
6. **Lie only where supported.** A person with a recorded lie/agenda
   covering the topic may answer falsely; the answer is stored as
   their word/lie, not fact, and the engine's true record (where held)
   is unchanged. A person with no such support answers truly.
7. **Third party does not invent.** Garrick asked about unrecorded
   Jakob: does-not-know/deflection, nothing written about Jakob.
   Nobody-in-particular asked: same.
8. **Feelings are theirs.** Jakob asked "Are you angry with me?"
   settles his current feeling, recorded authoritatively with
   provenance; Garrick asked the same about Jakob is remembered as
   Garrick's word only. A later changed feeling supersedes as current
   state; history kept; neither answer treated as a lie.
9. **Fences hold.** Self-questions about the person's sword, promise,
   debt, and a deadline stay engine-answered as today; a mixed
   question stays engine-answered; an ambiguous name clarifies and
   invents nothing.
10. **Mismatched reply writes nothing.** A reply that does not answer
    the self-question produces no fact.
11. **Provenance is complete.** Every invented fact carries who was
    asked, who asked, world date, and the prompting question, and is
    distinguishable in diagnostics from facts recorded any other way.

## Live probe

Small probe on the disposable fixtures, on Kimi via the
`MOONSHOT_API_KEY` environment variable. If the builder shell does not
inherit the key, stop and report that — never silently probe Gemma and
report it as the live voice. Probe at least: the Jakob married case
end to end, one family/history self-question, one feelings self-
question, one secret-adjacent self-question, and the same question
asked of a third party before and after the invention. Report spend,
added wait per affected turn, and every invented fact verbatim with
its provenance.

## Out of scope

Pronouns and recent-topic resolution, places, misspellings, two-part
question splitting, lie/rumor/gossip creation machinery beyond the
recorded-support check in rule 1, coming-clean thresholds, disposition
systems, pre-generating biographies at person creation, inventing facts
about places/objects/factions, and the other MVP systems. Fix a sibling
defect in the same lines if found, and name it separately in the
report.

## Report

Understanding first, per house convention: what the game is, what this
job changes in play, and where the brief and live code differ. Then
verdict, what was built, the case table (record / invent / lie /
secret / third-party) with evidence, test results, live-probe spend and
invented facts, cost and wait added, the systems-are-attempts note with
alternatives considered, anything flagged for Zach, and how to verify
(commit, version, branch). Commit and push when done, unless blocked —
in which case stop before changing behaviour and report the decision
needed, as feelings-and-plans correctly did.

## Amendment 2026-12-20 (Zach: fold both in)

### Witnessed feelings
Asking a third party about someone's feelings answers from what that
person witnessed. If Garrick was present for the fight between the
player and Jakob, Garrick answers from it — his reading, remembered
as his word with provenance. Presence is the licence: a person who
was not there and holds no record does not invent another's inner
life; they do not know, or deflect. Witnessing uses the same
presence/hearing scoping as fact intake. Companions likewise hold
their own reads on each other from what they were present for.
Pin in tests: witness answers, non-witness does not invent,
whispered/private scenes do not licence a witness who was excluded.

### Feelings read by meaning, not word list
The feelings/plans carve-out must not depend on a hand-listed word.
"Angry" opens today; "irritated" does not. Fix by meaning: factual
protection checks run first and keep precedence (secrets, promises,
deadlines, records, mixed questions stay fenced); if nothing factual
is resolved, classify the question by meaning — feeling, opinion,
plan, intention, desire — via a small classification read, so
synonyms and phrasings ("sore at me", "got it in for me") open the
same way. A disguised factual question must still be caught by the
factual checks; pin disguised cases in tests alongside synonym
cases. Report the classification call's added cost and wait; if it
adds noticeable wait, say so and propose the thesaurus-widened list
as the fallback, but build meaning-first.

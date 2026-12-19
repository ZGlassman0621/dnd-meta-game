# Brief — general fact intake: test the theory before building it

## Status of this approach

Zach's direction, 2026-12-19: build a test, see if the theory
holds, before building it fully into the system. Systems are
attempts, not settled best ways; stay open-minded and report
honestly if the evidence points elsewhere.

## The theory

The recall ledger and the in-session carry-over only hold what we
gave them boxes for (promises, debts, items, deaths) or what fixed
word rules pick up. The in-session-memory report
(`docs/pm/reports/in-session-memory-REPORT.md`) is explicit: at
turn 200, 28 things said did not fit under the cap, and phrasings
like "I gave her my ring" or "I left the key under the third step"
may not be kept at all. Information with no place falls out.

Theory: a **general fact intake** fixes this without breaking the
fences.

1. Anything said in a person's hearing becomes a candidate record,
   known type or not. Each record keeps what was said, who said
   it, who heard it, when, and whether it is established fact or
   someone's claim.
2. The model proposes candidate facts; the engine stores, scopes
   to hearers, and marks provenance. A claim stays a claim, never
   promoted to world-truth.
3. Retrieval selects by relevance to the current moment (speaker,
   topic, people and places in the scene), not newest-and-oldest,
   so the cap stops dropping the middle of the session.

## The test (standalone harness, no game integration)

Build a disposable test harness outside the game code paths (tool
or test-only module; no schema change, no migration, no behaviour
change in the game). Disposable people and facts only; nothing
seeded; no Order of Dawn's Light material.

Scenes, each run enough times to mean something:

1. **Unboxed facts.** A long session (200 turns) planting facts
   with no structured box, in varied phrasings: a gift given, a
   hiding place, a family detail, a fear, a favourite food, a
   place sworn to return to, a name given to a pet. Query each at
   distance, by pronoun and epithet as well as directly.
2. **Capture honesty.** Exchanges containing no fact worth keeping,
   questions, jokes, and plain actions. Measure junk captured.
   Exchanges where a liar states falsehoods: captured as claims,
   never as fact, and retrieval never presents them as true.
3. **Provenance and scoping.** Facts told to one person, whispered
   with a bystander present, said while a person was absent.
   Nobody retrieves what they could not have heard; secrets stay
   locked.
4. **Relevance under cap.** Press the cap the way the long run
   did (something new every fourth turn). Query a middle-of-
   session fact without using its own words. Compare relevance
   selection against the current newest-and-oldest selection on
   the same material.
5. **Cost.** Capture call cost per turn, retrieval prompt size,
   latency added. State cost per 100 turns plainly.

## Verdict the report must give

- Capture recall: of planted unboxed facts, how many were captured
  and later retrieved correctly, by phrasing type.
- Capture precision: junk rate, and any fact captured that nobody
  said (that one is a hard failure of the theory as built).
- Scoping: any leak is a hard failure.
- Relevance vs newest-and-oldest under the same cap.
- Cost per 100 turns, and whether piggybacking capture on the
  turn's existing call is viable.
- A plain recommendation: build it into the system, revise the
  theory, or drop it — with the evidence. The recommendation does
  not build anything; Zach decides.

Live probe spend inside $10. Deterministic checks wherever the
check can be code; hand-read every failure and quote it.

## Standing warnings

- Migrations 130 and 131: back up before starting the server on
  the real database. This job should not need the real database.
- No game behaviour change, no schema change. If the harness
  needs either, stop and flag instead of guessing.
- Report Understanding-first at
  `docs/pm/reports/fact-intake-test-REPORT.md`; brief at
  `docs/pm/fact-intake-test/BRIEF.md`.

# Brief — general fact intake, built into the system

## Evidence and Zach's rulings

Theory tested 2026-12-19 (`docs/pm/reports/fact-intake-test-REPORT.md`):
41 of 42 planted unboxed facts captured in every phrasing, 0 leaks,
lies stayed claims, relevance with search words 93% right against
49% for today's selection, about $0.37 per 100 turns added. One
hard failure class: captures stating something nobody said, from
the person's side.

Zach ruled 2026-12-19 on gestures: a nod **can** count as an
affirmative, provided it is intended to count as the affirmative
and fits the characterization of the person. Recorded as
*indicated*, never as stated. A reply that does not answer the
question (closing time answered with the soup) must never become
a record.

Systems are attempts, not settled best ways. Stay open-minded;
report honestly if play or testing shows a better shape.

## What to build

General fact intake in the real game, replacing word-rule
carry-over selection where it proves better, fences intact:

1. **Capture.** Model proposes candidate facts from each exchange;
   engine stores with provenance: what was said, who said it, who
   heard it, when, claim versus established. Only the engine
   record is fact; everything from talk is *said by X* or *done by
   the player, as they told it*. Known structured types (promise,
   debt, item) keep their boxes; everything else lands as a
   general heard-fact record.
2. **Gesture rule (Zach's ruling).** A nod or gesture counts only
   when it directly answers the question asked and fits the
   person's characterization; stored as *indicated*. Narration
   that does not answer, stock gestures, and mismatched replies
   never become records. Engine-side grounding check stays and is
   tightened where the test showed it passing bad captures.
3. **Scoping.** Engine decides who heard a line; the model may
   narrow, never widen. Whispers and private lines respected —
   including in the recent-talk window, closing the leak the
   in-session-memory report named. Secrets stay locked.
4. **Retrieval.** Relevance selection with search words for the
   current moment, under the existing cap discipline (whole
   records, omitted count in diagnostics only). Search words must
   not add to the player's wait: ride an existing call or use the
   local model; measure the added latency and report it.
5. **Piggyback discipline.** Capture rides the turn call only if
   tested inside the real Dungeon Master prompt first, with the
   gesture rule, proving it does not store the voice's own
   inventions. Otherwise a separate cheap capture call, cost
   stated per 100 turns.
6. **Fence interaction.** A question about something the player
   only said in talk ("What did I tell you about Hal Brannock?")
   may be answered from captured records, marked as the player's
   own words — provenance, not promotion to truth. Protected
   factual turns keep engine authority over recorded fact.

## Tests

- The test harness scenes, now against the real prompt: unboxed
  facts at distance, capture honesty, liar claims, scoping grid,
  relevance under cap, pronoun and epithet asks.
- Gesture suite: nod answering yes-or-no (recorded as indicated),
  nod as acknowledgement (not recorded), mismatched reply (never
  recorded), gesture fitting and not fitting characterization.
- Hard failures: any leak, any lie presented as true, any record
  of something nobody said or indicated. One occurrence fails the
  job's claim; quote it.
- Long session 200 turns: recall, prompt size, cost per 100
  turns, latency added by capture and search words.
- Existing recall, invention-fence, secret-locking, and
  in-session-memory suites still green.

Live probe spend inside $10.

## Standing warnings

- Migrations 130 and 131: back up before starting the server on
  the real database. Disposable test data only; nothing seeded;
  no Order of Dawn's Light material.
- No player-facing model or provider names; no computing language
  in player-facing copy.
- Report Understanding-first at
  `docs/pm/reports/fact-intake-build-REPORT.md`; brief at
  `docs/pm/fact-intake-build/BRIEF.md`.
- Stop and flag any material contradiction instead of guessing.

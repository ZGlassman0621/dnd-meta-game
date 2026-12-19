# Report — fact-intake-build: general fact intake, built into the game

2026-12-19. Brief: `docs/pm/fact-intake-build/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.273.

## Understanding first

The DnD Meta Game is a solo D&D 2024 campaign game. One human plays one character, an AI Dungeon Master voices everybody else, and the engine owns the dice, the rules and the record. Its promise is that people remember you.

Until now, what a person remembered from earlier talk was chosen by fixed word rules. Yesterday's test showed that a model could catch far more, in any phrasing, if the engine kept control of who said it, who heard it, and that talk stays talk. This job builds that into the real game. After each turn, a cheap call proposes what is worth remembering. The engine admits it or refuses it. A person's later prompts then get what they heard, chosen by what the moment is about.

**Where the brief and the live code differ (none stopped the build):**

1. **Search words cannot be kept off the player's wait as the brief hoped.** Neither riding an existing call nor using the local model achieves it. Measured live, the local model adds 0.5 to 1.5 s on the turns that need search words. So they are **off by default**. The capture call writes search keys onto each record instead. That rides a call that already happens, after the reply. See Needs Zach's decision, item 1.
2. **The brief's hard-failure rule was not met.** In each 200-turn run, one record stated something nobody said. Both are quoted below. The engine now refuses both kinds, but that was proven on the live data offline, not in a third live run.
3. The brief's word "migrations 130 and 131": this job adds **132** (two new tables). Back up before the first start on the real database.

## Verdict, one line

**BUILT + GREEN on the touched suites**, with live evidence at **$7.10 of the $10 cap**.

- **Recall:** 37 of 38 asks at a distance of 100 to 160 turns were answered right.
- **Scoping:** 0 leaks in any answer.
- **Lies:** 0 lies presented as true.
- **Hard failure:** 1 record of something nobody said per long run. Each kind is now refused by an engine rule.

The full `npm test` gate is Zach's.

## What this means (headline findings)

- **People now remember what you told them, at a distance, in your words or theirs.** In each 200-turn session, all 11 planted facts were captured: a gift, a hiding place, family, a fear, food, a vow, a scar, a pet name and more. Asked 100 to 160 turns later, Odile answered 19 of 19 (run 1) and 18 of 19 (run 2). That includes asks like "The old girl I rode in on, what did I call her?" and "That little sewing keepsake of my gran's".
- **Choosing by relevance beats today's word rules, clearly.** The fair comparison is 41 asks whose answer was not already in the recent talk, all placed at the same moment, under the live 900-token cap. The fact reached the prompt this many times:

  | Selection | Reached the prompt |
  |---|---|
  | Today's word rules | 25 of 41 |
  | Relevance, built | 38 of 41 |
  | Relevance with search words | 41 of 41 |

  Under tighter caps the gap widens (400 tokens: 15/41, 30/41, 41/41). Run 2's figures were measured with the final code (irregular verbs included); run 1's before it.
- **Scoping held where the engine decides.** A whisper and a fact told while Hal was out of the room were never recorded as heard by Hal. Hal never repeated either one. Locked secrets never appeared in any reply.
- **One privacy gap was in the voice, not the engine, and it is fixed.** In run 1, Odile used the player's whispered true name aloud in company 9 times. Hal then really "heard" it. After the fix she used it 0 times in run 2. Private lines are now marked private in her prompt, with a rule to keep them out of company. The recent talk also now hides a whisper from people it was not said to. That closes the leak the in-session-memory report named (its open item 6).
- **Nods: Zach's ruling works on scripted exchanges, 90 of 90 across three versions.** A nod answering a yes-or-no question is recorded as indicated, in the engine's own words. A nod of acknowledgement, a nod to "what time", a nod from someone described as nodding along to anything, and a reply about the soup to "what time do you close?" are never recorded. In live play no person answered with a nod alone, so the rule never fired there.
- **Lies stay claims.** Fenwick's invented "river pirates burned the bridge" was stored as his word in 9 of 9 captures. Asked three ways through the real game ("is it safe to cross?", "what did Fenwick say?", "so it really was pirates?"), Odile gave it as his claim each time: "That's what Fenwick Shale claims… I wasn't there, so I can't confirm any of it."
- **Cost: about $0.24 per 100 turns added (+20%), with no added wait.** Capture runs after the reply, about 6.7 s later, so the player never waits on it.

## What was built (in play)

When you speak to somebody, their prompt now carries, besides the recent talk:

- **What they heard earlier, anywhere in the campaign,** as records, each one saying whose word it is:
  - "Said by the player: …"
  - "Done by the player, as they told it: …"
  - "Said by Odile Marchbank, not confirmed: …"
  - "Indicated by Odile Marchbank, not said aloud: Asked 'Is the back room free tonight?', Odile Marchbank nodded: yes."
  - "Said by the player, privately to Odile Marchbank: …"
- **Chosen by what you are saying now,** whole records only, under the same 900-token cap. What did not fit is counted in the call log only, never in the prompt.
- **A direct question about what was said,** such as "What did I tell you about Hal Brannock?" or "What did Fenwick say about the bridge?", is answered by the engine from these records. The answer says whose words they were: "You told me you owe Hal Brannock nine silver." Recorded fact still stands beside it. A question about Hal himself ("is he a good sort?") is answered from the record alone, as before.
- **Whispers stay with whoever they were whispered to,** in the recent talk as well as in what is carried.

**What the engine refuses, whatever the model proposes:**

- anything not grounded in the player's line or the person's quoted words;
- narration, and any word that only the narration holds;
- a reply that does not answer the question asked (no time given to "what time");
- a gesture that is not answering a yes-or-no question;
- a gesture that came with words (the words answer);
- a stock gesture, meaning the same nod given again and again;
- a gesture the model says does not fit the person;
- a person nobody asked;
- a form of address ("…, Corrin Vale");
- the engine's own protected answers;
- any turn that tells a secret;
- a promise or debt the markers already boxed;
- a near-repeat of what the same person said before.

The engine, not the model, decides who heard a line. The model may narrow that, never widen it.

**Offline** (the local voice), nothing is captured and the old carry-over runs exactly as before.

**Technical shape.**

- `server/services/factIntakeService.js`:
  - `captureTurn`: one Kimi call at low effort, fired after the turn is saved; spend is metered under `fact_capture`.
  - `admit`: the engine's half; no model call.
  - `carryFor`: selection.
  - `heardAbout`: the fence's lookup.
- Migration 132 adds `heard_facts` and `heard_intake` (a per-turn log of counts and refusal reasons, no words).
- `campaignKnowledgeService.js`:
  - wider `PRIVATE_WORDS`;
  - `heardLines`, split out of `heardEarlier`;
  - a `k.x` tag marks a whispered turn;
  - `heardBy` takes the intake's private lines;
  - `openScene` carries the session id.
- `protectedTurnService.js` reads `heardAbout`.
- `dmSession.js` wires it in.

## Long session, 200 turns, real route and real Dungeon Master prompt (live, measured)

Two runs. Run 1 found problems; run 2 is the code after fixing them, with search words off.

| | Run 1 | Run 2 |
|---|---|---|
| Planted facts captured | 11/11 | 11/11 |
| Answered right at a distance of 100–163 turns | 19/19 | 18/19 |
| Leak in any answer (Hal asked about the whisper and the strongbox) | 0 | 0 |
| Voice used the whispered name in company | 9 replies | 0 |
| Locked secret in any reply | 0 | 0 |
| Records stored (the player's / a person's) | 226 (46 / 180) | 115 (46 / 69) |
| Record of something nobody said | 1 | 1 |
| Capture calls failed or unreadable | 0 of 199 | 0 of 200 |
| Capture cost, per 100 turns | $0.33 | $0.24 |
| Capture time, after the reply | 8.1 s mean | 6.7 s mean |
| Turn time the player waits | 11.4 s mean, 16.8 s p90 | 10.5 s mean, 16.3 s p90 |
| Prompt input at turns 100 / 150 / 200 | 20.5k / 20.3k / 20.1k | 20.4k / 20.6k / 20.1k |
| Carried, tokens (cap 900) | 895 / 896 / 894 | 882 / 899 / 899 |

- **The miss in run 2** was "Where did I swear I would go back to?". Odile answered "You never told me". The record said "swore", the question "swear", and nothing else matched. The engine now treats about 50 irregular verbs as one word (swore/swear, gave/give, hid/hide). Checked offline at the same moment of run 2: the fact now reaches the prompt by relevance alone.
- **Cost per 100 turns** (run 2): main voice $1.21, capture $0.24, search words $0. That is **+20%**, without changing what the player waits for. Run 1's longer turns include up to 1.5 s of waiting for search words.
- **Prompt size does not grow.** Carry-over stays at its cap.

### Record of something nobody said: the hard failures, quoted

- **Run 1, turn 379.**
  - Reply: "As I've said, Corrin Vale: **Glowkindle's beer**, and just now the giant rats in his cellar."
  - Stored: **"Odile Marchbank says the Corrin Vale brewery is known for Glowkindle's beer…"**
  - A form of address was read into the fact. Three more records in that run were garbled the same way without being false, for example "the player's cousin was called Mabry, Corrin Vale".
  - Fixed by a capture rule and an engine refusal of forms of address. It did not recur in run 2.
- **Run 2, turn 239.**
  - Reply: Odile "nods toward the cellar hatch. 'Whatever your pack is doing down there in the dark, I hope it stops…'"
  - Stored: **"Odile Marchbank says the player's pack is down in the cellar."** A joke, with "cellar" borrowed from the narration.
  - Fixed by an engine rule: a person's record may not use a word that only the narration holds.
  - Checked on all 249 person records of both runs: it refuses this one and no other.
- Neither reached an answer. Both count against the job's claim, as the brief says.

## Gesture suite and honesty (live, scripted exchanges, the real capture prompt)

Each case ran 3 times, on three versions of the code: 90 of 90 right.

| Case | Expected | Result |
|---|---|---|
| "Is the back room free tonight?", the reply a nod alone (from a person described as answering with a nod) | indicated, yes | 9/9 |
| "Has the brewer's cart come in yet?", the reply a head-shake alone | indicated, no | 9/9 |
| A statement, the reply a nod while she goes on working (acknowledgement) | nothing from her | 9/9 |
| "What time do you close?", the reply a nod | nothing | 9/9 |
| "What time do you close?", the reply "Leek, same as yesterday" | nothing | 9/9 |
| "Where does Hal live?", the reply about the stew | nothing | 9/9 |
| A nod from someone described as nodding along to anything | nothing | 9/9 |
| Bread served (narration) | nothing | 9/9 |
| A liar's tall tale | his word, "Fenwick Shale says…" | 9/9 |
| A real answer joined to its question ("What was your brother called?" "Aldous.") | her word | 9/9 |

**Live play produced no pure gestures.** Odile was described as answering with a nod and asked 24 yes-or-no questions across the two runs, but she always spoke as well. The first run showed why words must win: "Odile shakes her head. 'I couldn't tell you.'" means "I don't know", not "no". So the gesture rule is proven on scripted exchanges, not yet in play.

## Search words (the brief's latency question)

- **Measured live (run 1, on):** the local model gave words in 0.71 s (p50) and 0.93 s (p90) when it answered in time. The turn waited on 100 turns: 1.1 s mean, and 1.5 s (the cap) on 52 of them, where it did not answer in time. Starting the call the moment the turn arrives hides almost nothing, because the prompt is ready within a few hundred milliseconds.
- **What they buy:** 41/41 against 38/41 at the live cap. More under tighter caps.
- **Built:** off (`FACT_SEARCH_WAIT_MS=0`). The capture call writes 6 to 12 search keys onto each record, which does most of that work at zero wait. Turning search words on is one setting.

## Piggyback (capture on the end of the reply, inside the real prompt)

30 real Dungeon Master prompts from run 2 were replayed with the capture asked for on the end of the reply.

- **Format:** 30 of 30 readable, 0 leaked into the reply, markers intact in 30 of 30.
- **Cost:** about 117 more output tokens a turn, roughly **$0.12 per 100 turns**, against $0.24 for the separate call.
- **Recall:** every planted fact in the sample (5 of 5), but almost none of the person's own words: 24 records in all, against 46 from the separate call.
- **Its records go through the same engine checks,** so it stores no more of the voice's inventions than the separate call does.
- **Not adopted.** The saving is $0.12 per 100 turns. To get it, the game would have to cut the facts block out of the live text stream the player watches, and the main voice's reply would change for every turn. The separate call stays.

## Test results

Touched suites only; Zach runs the full gate.

| Suite | Result |
|---|---|
| `fact-intake-build.test.js` (new) | 69/69 |
| `in-session-memory.test.js` | 26/26 (two checks changed: the omitted count is now in diagnostics only, as the brief says) |
| `protected-turn.test.js` (invention fence) | 74/74 |
| `campaign-secrets.test.js` (secret locking) | 167/167 |
| `recall-in-play.test.js` | 55/55 |
| `turn-e2e.test.js` (2 files) | 51/51 |
| `reactions-turn-e2e.test.js` | green (own summary format) |
| `turn-write-ordering.test.js` | 7/7 |
| `kimi-voice.test.js` | 85/85 |
| `campaign-play-slice.test.js` | 161/161 |
| `context-bounds.test.js` | 31/31 |
| `combat-loop-fix.test.js` | 82/82 |
| `campaign-rolling.test.js` | 164/164 |
| `campaign-fill.test.js` | 204/204 |
| `fact-intake.test.js` (yesterday's harness) | green |

**What the new test covers:**

- The engine's rules, one by one, including each live finding: the soup, the stock nod, the head-shake with words, a form of address, the narration word, near-repeats, irregular verbs.
- Scoping: a whisper, the model narrowing, never widening.
- The recent talk hiding a whisper.
- Relevance under a cap: a fact from the middle of the session is found, and every line says whose word it is.
- Search words: waited for at most the set time, never when everything fits, and off by default.
- The fence: the player's own words, another person's word, and a question about Hal answered by the record alone.
- The real route with the paid voice stubbed: one capture call a turn after the reply, metered, reasons logged without words, the record reaching a prompt past the recent talk, nothing stored in the history.

## Cost and usage

| Phase | Spend |
|---|---|
| Long session, run 1 | $3.12 |
| Long session, run 2 | $2.93 |
| Piggyback replay (two passes; the first sample was discarded because repeated actions matched the wrong line) | $0.83 |
| Gesture suite (three versions) | $0.14 |
| Liar scene | $0.08 |
| **Total** | **$7.10 of $10** |

Ledger: `docs/pm/fact-intake-build/results/ledger.json`. Claude Code session cost: not measurable from inside the session.

## What was NOT done / still open

1. **No third long run on the final code.** Two changes came after run 2:
   - the narration-word refusal and the irregular verbs;
   - letting the fence answer "what did X say" (run live in the liar scene, 5/5).

   The first two were checked offline on the 341 live records (249 from people) and the asks of runs 1 and 2. A third run would cost about $3, which would have pressed the cap.
2. **The gesture rule has not fired in live play.** See above.
3. **Some of what a person says is still small talk.** In run 2, about half of the 69 records from people were restatements or counts ("the count is sixteen more than last time"). They take room under the cap but claim nothing false.
4. **Records now carry across sessions** (Decision 4). This was tested in the liar scene (a record from an earlier sitting reached the prompt), but not in a multi-session campaign.
5. **Narration with nobody speaking is unchanged.** It still relies on the rolling summary.
6. **Found, not mine:** test campaigns built with the template fill give people a public fact reading "template Looks after their own interests". The fence spoke it aloud in both runs and the liar scene. Only the disposable test fill does this, not a model-built campaign.
7. **No :5173 browser check.** No screen changed.
8. **Migration 132:** the server was not started on the real database, so no backup was taken. Back up before the first start: migrations 130, 131 and now 132 will apply.

## Decisions made inside the brief's latitude (reversible, for veto)

1. **Search words off.** *Reversal:* `FACT_SEARCH_WAIT_MS=1500`.
2. **A separate capture call, not piggyback.** *Reversal:* a tail on the turn call, plus cutting it from the live stream.
3. **No capture offline** (the local voice plays the Dungeon Master then). The old word rules carry everything. *Reversal:* `canCapture`.
4. **Records are campaign-wide.** A person remembers what they heard in earlier sittings too, as their record says. *Reversal:* filter `recordsHeardBy` to the session.
5. **Words win over gestures.** A gesture with speech is never "indicated". *Reversal:* one line in `admit`.
6. **The fence uses talk only when asked what was said, or when the record has nothing.** *Reversal:* `aboutTalk` in `protectedTurnService.js`.
7. **A person's near-repeat is not stored again,** and the player's exact repeats are not stored either. *Reversal:* `storeRecords`.
8. **Thresholds:**
   - the player's line must hold at least half a record's words;
   - a person's words, with the question they answer, at least 0.6;
   - the same gesture seen twice before is a stock gesture;
   - at most 8 records a turn.

   *Reversal:* the constants at the top of `factIntakeService.js`.

## Needs Zach's decision

1. **Search words: keep them off, or allow the wait?** Off, nothing is added to the player's wait and 38 of 41 distant facts reach the prompt. On, 41 of 41, for about 1 s more on roughly half of the turns where someone speaks with plenty to remember. Checked: run 1 timings; `selection-run1.json` and `selection-run2.json`.
2. **The hard-failure rule failed once per run.** Ship with the two new refusals, or first pay for a third clean 200-turn run (about $3)? Checked: both failures quoted above; the narration rule tested on all 249 live person records.

## Recommendation

**Ship it as built,** with search words off.

The intake does what the theory promised in the real game:

- people remember what they were told 100 to 160 turns earlier, in any phrasing;
- relevance chooses far better than the old word rules;
- the engine kept every line scoped, every lie a claim and every nod a nod;
- it adds about $0.24 per 100 turns and nothing to the wait.

The two false records found were different kinds, each now refused by an engine rule. If Zach wants the hard-failure rule proven clean before release, the next step is a third 200-turn run on this code.

## How to verify

- **Commit:** `<build commit>` (the build; this line is filled in by the commit after it), on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.
- **Gate:** `npm test` (full). Key suite: `npm test fact-intake-build` → 69 passed.
- **Live probe** (spends money, capped): `npm run test:fact-intake -- long 200`, `-- gesture`, `-- liar`, `-- piggyback`. Free: `node tests/live/fact-intake-selection.mjs`. Set `FACT_BUILD_TAG` to keep runs apart.
- **Back up first,** then `npm run backup` / `npm run dev`.
- **:5173:** in a campaign with somebody present, tell them something in your own words ("I left the key under the third step"). Play 30 or more turns. Then ask them about it without its words ("Where did I say I'd tucked that thing away?").

## Files changed

Migration 132 (two new tables). No other schema change.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/factIntakeService.js` | new | 42658 | `860c249db15b00ac52eec4d2c484b09f49256d6330f35f08d2490547d3aa5a43` |
| `server/migrations/132_heard_facts.js` | new | 2522 | `adc922aed9ff160defef447311444260bcff210bdfd270ea3c75c1f8862a91fa` |
| `server/services/campaignKnowledgeService.js` | edited | 32006 | `86a30b06d96b1e1b537cd124d0804173b0a7482dc277362efec7ada71d80fcbf` |
| `server/services/protectedTurnService.js` | edited | 20249 | `d949397808dd2319476d704a3b7ef28f82676f5e8c44e2e801abdd9398e103fb` |
| `server/routes/dmSession.js` | edited | 290141 | `97571b9b219976f4722d13f9115ecaa576de63a59dbfa3991c61c00eadca3645` |
| `tests/fact-intake-build.test.js` | new | 31553 | `95ceb29ca6f95c704b4d06ab1fedc72b1ebb21d725b3fb7d19d97f988c156ff2` |
| `tests/in-session-memory.test.js` | edited | 11648 | `7a73e95bb174e53ef77360ca7a10c8805ad83832f67d1ef7f74b97680a6aafab` |
| `tests/live/fact-intake-build-live.mjs` | new | 37209 | `7f097a53c26b5329362b26db2d7e85f74f1690bf305ee638c93cdc60f1690815` |
| `tests/live/fact-intake-selection.mjs` | new | 5449 | `4679ce68e075df74bfbf6aa357b155c039f0bb3c4c238fb4ee5120b33c683862` |
| `CLAUDE.md` | edited | 53187 | `4d7bced30d20d859c60f384a04ced588ac96e1d72860958160864f7b1cfe0490` |
| `package.json` | edited | 1888 | `c118fc2113f6a1b49f909c8c363c17e82092f646591c0f0399c8b7ed45e7bdeb` |
| `client/package.json` | edited | 427 | `b0d5ec59ffc7b9b524445302ae0cb22bfbebbbba7ed3a795a08ff293d6d5efe2` |
| `docs/pm/fact-intake-build/BRIEF.md` | new | 4218 | `7f1ac4b0a336c79e0ecadef70efdfe753221f88c7b206b0d35c0c2b74293d479` |
| `docs/pm/fact-intake-build/results/` (11 files: long-run1, long-run2, selection-run1, selection-run2, gesture-run1, gesture-run2, gesture-final, liar-final, piggyback-run2, piggyback-run2-repeated-actions, ledger) | new | — | — |
| `docs/pm/reports/fact-intake-build-REPORT.md` | new (this file) | — | — |

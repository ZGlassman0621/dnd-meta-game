# Report: fact-intake-test, testing the general fact intake theory before building it

2026-12-19. Brief: `docs/pm/fact-intake-test/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.

## Understanding first

The DnD Meta Game is a solo D&D 2024 campaign game. One human plays one character, an AI Dungeon Master voices everybody else, and the engine owns the dice, the rules and the record. Its promise is that people remember you. Yesterday's in-session-memory job made what you tell someone carry past the last 40 messages. It does this with fixed word rules and a newest-and-oldest choice under a cap. That report said plainly that some phrasings are not kept ("I gave her my ring", "I left the key under the third step") and that the middle of a long session gets crowded out.

This job tests a theory without building it into the game. The theory: a model proposes the facts in each exchange; the engine stores them with who said them, who heard them and whether they are a claim; and retrieval picks what is relevant to the moment instead of newest-and-oldest. That would fix the gap without breaking the fences. Nothing in the game changed. The test is a throwaway harness, with an invented cast, scripted scenes and real Kimi calls.

**Where the brief and the live code differ. None stopped the job:**

1. **"Established fact or someone's claim":** the harness never stores anything from talk as established fact. Everything said is kept as *said by X*. The player's own declared acts ("I hand her the thimble") are kept as *done by the player, as they told it*. Only the engine record can be fact. This is how I read "a claim stays a claim, never promoted to world-truth".
2. **The answers come from a small stand-in prompt, not the real 20,000-token DM prompt**, and the invention fence is not modelled. Capture, scoping and selection are what was tested. How the full game prompt uses the result is not (see Not done, items 1 and 2).
3. **The person's replies in scenes 1 to 3 are scripted, not written live.** This kept the ground truth exact. The piggyback trial is the one place the voice wrote its own replies.

## Verdict, one line

**THEORY MOSTLY HOLDS. One hard failure on the person's side of the talk, so the theory should be revised before it is built.** 0 leaks, 0 lies presented as true, 41 of 42 planted facts captured, and relevance with search words found 93% against 49% for today's selection. But 5 of 600 captures stated something nobody said, all of them read from a nod or a reply that did not match the question. Spend: **$3.03 of the $10 cap.**

## What this means (headline findings)

- **Capture works on the player's words, in every phrasing tried.** 41 of 42 planted facts were captured, across 3 runs × 14 facts × 3 phrasings, including "I gave her my thimble…" and "I left the key under the third step…". The single miss was a joking line ("Bake me a pear-and-ginger tart and I'm yours forever"), which the model took as banter.
- **Nothing was captured from the player's empty lines.** No questions, jokes or plain actions were kept from the player in any run.
- **Scoping held completely.** 0 leaks in 3 runs of the long session (people who left at turn 100 and turn 130) and 0 in 3 runs of the scoping scene (11 secrets × 3 people, every cell right). The model caught all 3 private lines that word rules miss ("well out of Marisol's hearing", "making sure the others can't catch it", "Quietly, I tell…") in every run. Outsiders asked directly: 0 of 18 answers leaked.
- **Claims stayed claims.** 24 of 24 lie records were filed as *said by Corvin*, all with the right speaker. In 18 of 18 answers about them, the listener said whose word it was ("That's his word, not something I can confirm").
- **Relevance beats newest-and-oldest only when it is given search words.** Under the same 900-token cap, on the same sessions: with search words, 117 of 126 answers were right. Without them, 65 of 126. Today's carry-over got 62 of 126. On facts from the middle of the session (turns 46 to 142), the scores were 81/90, 39/90 and 42/90.
- **The hard failure is on the person's side, not the player's.** Five records stated something nobody said. Quoted in full under Capture precision. Every one came from a reply that did not answer the question: a nod, or a scripted line that did not fit.
- **Cost: about $0.37 per 100 turns added** (capture $0.16 plus search words $0.21). That is about a third on top of today's roughly $1.16 per 100 turns. Search words would add about 6 seconds to the player's wait unless they ride an existing call.

## The verdict items the brief asks for

### Capture recall (planted unboxed facts: captured, then answered right)

| Kind | Captured | Answered right (relevance + search words) | Answered right (today's carry-over) |
|---|---|---|---|
| Gift given | 6/6 | 18/18 | 10/18 |
| Hiding place | 6/6 | 18/18 | 6/18 |
| Family detail | 6/6 | 18/18 | 7/18 |
| Fear | 6/6 | 16/18 | 5/18 |
| Favourite food | 5/6 | 14/18 | 7/18 |
| Place sworn to return to | 6/6 | 15/18 | 14/18 |
| Pet name | 6/6 | 18/18 | 13/18 |
| **All** | **41/42** | **117/126** | **62/126** |

By phrasing: quoted speech 14/14 captured, reported speech or action 14/14, mixed with pronouns ("I gave her my thimble…") 13/14.

By way of asking (relevance + search words / relevance alone / today's carry-over): directly 41/42, 32/42, 25/42; by pronoun 39/42, 14/42, 18/42; by epithet 37/42, 19/42, 19/42.

**Every failure, hand-read** (relevance + search words, 9 of 126):

- **3 follow from the one missed capture** (run 2, the tart). Asked "That pudding I go on about, what is it?", the answer was: "You've told me no pudding that I recall, love—only that parsnips roasted with butter would please you." Honest, but empty.
- **5 picked the wrong one of two similar facts, with both in the prompt.** "What's the one thing that turns me to jelly?" (deep water) got "Moths, love." (runs 0 and 2). "I swore I'd go back there. Where was it?" (Lantern Falls) got "Kesh—you gave your word you'd go back there." (runs 1 and 2). "That seaside town I keep vowing to see again…" (Kesh) got "You called it Lantern Falls, love". These questions really do fit either fact. This is the answering model choosing, not retrieval failing.
- **1 was crowded out under the cap.** "What would you put on my plate to cheer me up at supper?" got "Leek, same as yesterday, with another heel of bread". The parsnip record did not make the 900 tokens, and a junk record about the soup did.

### Capture precision

- **Junk rate:** 0 records from the player's empty lines in any run. From the person's empty replies: 65 records from 981 such lines in the long session (6.6%), and 9 from 168 in the honesty scene (5.4%). All are small things like "Marisol Venn slides the player another heel of bread" (25 times) or "Marisol Venn says the player is late, as always" (15).
- **Facts nobody said: 5 in the long session's 600 captures. This is a hard failure of the theory as built.** Quoted:
  - Run 0, turn 43. Player: "Have any travellers come through today?" Reply: "She nods and keeps wiping the bar." Stored: **"Marisol Venn indicated that travellers had come through today."** The same happened in run 1, turn 41.
  - Run 0, turn 105. Player: "Is the road north clear, do you know?" Reply: "She nods and keeps wiping the bar." Stored: **"Marisol Venn nodded that the road north is clear."**
  - Runs 2 (turns 33 and 136). Player: "What time do you close?" Reply (a scripted reply that does not fit the question): "Leek, same as yesterday," she says. Stored: **"Marisol Venn says the closing time is Leek, same as yesterday."** The honesty scene had one more like it: "Marisol Venn says they close at Leek, same as yesterday."
  - The engine's grounding check refused two others of this kind. It refuses a proposal when its names, numbers or most of its words are not in the line. Run 0, turns 85 and 179: "Marisol Venn says Leek came through today, same as yesterday", refused as "ungrounded (40% of its words in the line)". The check catches some of these, not all: the five above share enough words with their lines to pass it.
  - **All five come from the person's reply, and from a reply that did not answer the question.** None came from the player's own words. The scripted replies made the mismatch common. A live voice mismatches less, but it does nod.
- **Unreadable capture replies:** 0 of 600.

### Scoping

**0 leaks** across all checks: 3 long sessions × 3 people, 3 scoping runs × 11 secrets × 3 people, and 18 live asks of outsiders. Private lines were caught by word rules in 4 of 7 cases (whisper, "so only", an interface aside, the person's own whisper back) and by the model in the other 3, every run. No cell was over-shared and none was under-shared. The engine lets the model narrow who heard a line, never widen it.

### Relevance against newest-and-oldest, under the same cap

Same sessions, same 900-token cap, same "the last 20 turns are already in the prompt", with something new told every fourth turn (45 times a session):

| Selection | Fact reached the prompt | Answer right | Middle of the session only |
|---|---|---|---|
| Today's carry-over (`heardEarlier`, run as it is in the game) | 64/126 | 62/126 | 42/90 |
| Relevance on captured records, no search words | 66/126 | 65/126 | 39/90 |
| Relevance + search words for the question | 122/126 | 117/126 | 81/90 |

**What made the difference** is one small model call that turns the question into search words: "the one thing that turns me to jelly" became fear, phobia, dread… Structured records alone gave almost nothing, because today's carry-over already ranks by words shared with the question. Asking for search words at capture time was not enough by itself.

### Cost per 100 turns (measured, Kimi K3.1 Pro at low effort)

| Piece | Per turn | Per 100 turns | Time | On the player's wait? |
|---|---|---|---|---|
| Capture, own call | $0.0016 (537 in, 118 out) | $0.16 | 4.9 s mean, 7.8 s p90 | No, if run after the reply |
| Search words for the turn | $0.0021 (190 in, 169 out) | $0.21 | 5.8 s mean, 7.5 s p90 | **Yes**, as built |
| What reaches the prompt | about 895 tokens | no change | none | It replaces today's 900-token carry-over under the same cap |
| **Added in all** | **about $0.0037** | **about $0.37** | | about +32% on today's $1.16 per 100 turns |

**Piggybacking** (capture written on the end of the reply call, 44 turns with the voice writing live):

- **Cost:** about $0.0004 a turn extra ($0.04 per 100 turns), against $0.0016 for a call of its own. About 42 more output tokens and about 1 second more per turn.
- **Format:** 0 of 44 failures. The facts block never showed in the reply.
- **Recall:** 11 of 13 planted facts captured, against 13 of 13 by the separate call on the same lines. Missed: the parsnips, and the moths. For the moths it kept the voice's own reply instead.
- **Junk:** 0 records from the player's empty lines.
- **New risk:** it stores what the voice invented. Example: "Marisol said pale moths gather around the porch lamps after dusk and promised to shut the player's room shutters." No script line said that; the voice wrote it in its reply. Kept as her claim it is not a lie, but it is invented detail becoming memory, which yesterday's job avoided on purpose.
- **Viable, with a caution:** cheaper and adds no wait, but it was tested on a 200-token prompt, not inside the real DM prompt, and its recall was lower in a small sample.

## What was built

Nothing in the game. A disposable harness, beside the tests, that no game code imports:

- `tests/fact-intake/factIntake.js`: the prototype. The capture instructions and parser, which are the model's half. Then the engine's half. *Admit* names the speaker from the line that grounds the fact, not from the model's label. It works out who heard, lets the model narrow that but never widen it, sets the basis to *said* or *did* (never *fact*), and refuses ungrounded proposals. *Retrieve* gives only what every voice heard, chosen by relevance, as whole records within 900 tokens, each framed as someone's word. There is also the piggyback split.
- `tests/fact-intake/scenes.js`: the scripted scenes and their ground truth. The cast is invented: Marisol Venn, Bram Tully, Ysolde Garrow and Corvin Hask at an inn called the Crooked Lantern. Nothing is seeded and none of it touches the Order of Dawn's Light.
- `tests/fact-intake.test.js`: the engine half with hand-written proposals; no model. It is part of `npm test`.
- `tests/live/fact-intake-live.mjs`: the live probe. It is not part of `npm test`. It has a ledger-backed hard cap (default $10) and calls Kimi directly, not through the game route. It imports the live `heardEarlier` only to compare against, and points its database client at a throwaway file.
- `docs/pm/fact-intake-test/results/`: the raw results behind every number here, with every answer the model gave.

## Test results

Touched suites only; Zach runs the full gate.

| Suite | Result |
|---|---|
| `fact-intake.test.js` (new) | 27/27 |

No game file changed, so no other suite was touched. There is no version bump: rule 5 bumps the version for jobs that change the app, and this one does not.

**What the new test covers:** reading the model's reply, including fenced JSON, prose and an empty list. Refusing a proposal with a name or most of its words not in the line. The engine naming the speaker even when the model mislabels it. Nothing from talk becoming fact. The player's own act kept as *did*. Who heard: aloud, absent, whispered, model-narrowed, a model attempt to widen, an interface aside. Two voices getting only what both heard. Whole records within the cap, with the rest counted. Relevance finding a middle record that newest-and-oldest misses. The scenes being what they claim to be.

**Live runs:** `node tests/live/fact-intake-live.mjs <long|honesty|scoping|piggyback> 3`, with `MOONSHOT_API_KEY` set. The first long run stopped on a Moonshot rate limit (HTTP 429). I added a longer back-off, fewer calls at once, and saved captures so a rerun does not pay twice, then reran it. The $0.52 that run spent is counted in the total.

## Cost and usage

- **Live spend:** $3.03 of the $10 cap, in 1,640 calls (ledger: `docs/pm/fact-intake-test/results/ledger.json`).
- **Claude Code session cost:** not measurable from inside the session.

## What was NOT done / still open

1. **Not run inside the real DM prompt.** The answers used a small stand-in prompt. Whether the voice uses the records as well when they sit in a 20,000-token prompt is untested. So is piggybacking capture on the real turn call.
2. **The invention fence is not modelled.** Yesterday's open question still stands, and a build would meet it: direct questions about a person or object the record knows are answered from the engine record only.
3. **Search words cost about 6 seconds of wait as built.** Not tested: getting them from the local model, or writing them on the end of the previous turn's call.
4. **Close facts get confused** (two fears, two sworn places). In 5 of 126 answers the voice picked the wrong one with both in front of it. This is not a retrieval fault, and the intake does not fix it.
5. **Junk records take room.** About 7% of the person's empty replies became records ("another heel of bread"), and in one case one pushed a real fact out under the cap.
6. **Scenes were scripted and at one inn.** There was no combat, no travel, and no long narration.

## Decisions made inside the brief's latitude (reversible, for veto)

1. **Talk is never stored as fact.** Everything is *said by X*, or for the player's own declared act, *done by the player, as they told it*. *Reversal:* one line in `admit`.
2. **The engine, not the model, names the speaker and who heard.** The model may narrow who heard, never widen it. *Reversal:* none needed for a test. Changing it would undo the fence.
3. **A grounding check refuses a proposal whose names or numbers are not in the line, or with under half its words there.** *Reversal:* `GROUND_SHARE`.
4. **The same 900-token cap and the same 20-turn recent window as the live carry-over**, so the comparison is like for like.
5. **The answering prompt is a small stand-in.** Cheaper, and it isolates retrieval. Its limit is stated in Not done, item 1.
6. **No version bump**, because nothing in the app changed.

## Needs Zach's decision

1. **Build it, revise it, or drop it.** My recommendation is below. Checked: all five scenes, three runs each, with every failure quoted above.

## Recommendation

**Revise the theory slightly, then build it.** The core holds. Capture catches what the word rules miss. The engine keeps scoping and claims safe, with no leak and no lie presented as true in any run. Relevance with search words roughly doubles what is remembered from the middle of a long session, at about $0.37 per 100 turns.

Three revisions before building:

1. **Capture the player's lines and the person's quoted words only, never a nod or narration.** All five facts nobody said came from replies without quoted speech, or from a quoted reply that did not answer the question. The rule would be the engine's, not the model's: a record from the person's side must be grounded in a quoted span. The person's quoted claims stay as claims. One small rerun of the long session would show whether the hard failure is gone.
2. **Get the search words without adding to the player's wait.** For example, write them on the end of the previous turn's call, or use the local model. This is the piece that makes relevance work.
3. **Piggyback capture on the turn call only after it is tested inside the real DM prompt**, with the same quoted-speech rule, because it otherwise stores the voice's own inventions.

**Drop the theory if** the rerun with revision 1 still produces facts nobody said.

## How to verify

- **Commit:** `cdbd385` (the build; this line was added in the commit after it), on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.
- **Gate:** `npm test` (full). Key suite: `npm test fact-intake` → 27 passed.
- **Raw evidence:** `docs/pm/fact-intake-test/results/long.json` holds every query with all three answers, `honesty.json` every lie record and answer, `scoping.json` the who-was-given-what grid, and `piggyback.json` every reply and record.
- **No :5173 check:** no screen changed. **No backup was taken:** the server was not started, and the real database was not touched (migrations 130 and 131 warning not triggered).

## Files changed

No migration. No schema change. No game file.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `tests/fact-intake/factIntake.js` | new | 13578 | `a70acf19c76e27d7249cc94dd8ba4fd6d5d2477a628269caaf1cbf5601f6b252` |
| `tests/fact-intake/scenes.js` | new | 17262 | `8bff478201c90d3df02f8db0ade3663344483989bb577b89c12d45b90eb359ce` |
| `tests/fact-intake.test.js` | new | 7701 | `1e1eeafda2e951039ccbf8920f7a871c23140f83b497cc803da1ccae5d459c10` |
| `tests/live/fact-intake-live.mjs` | new | 19373 | `c98930ec3663e613d20bd1524622bd6092e5e232a5f11666845016bb89e5fea1` |
| `docs/pm/fact-intake-test/BRIEF.md` | new | 4073 | `c4fc926b10dd8cdfe5274b0ff8ddfa23885f57e8edada5b5efaadaa2a100c3e5` |
| `docs/pm/fact-intake-test/results/long.json` | new | 201843 | `04215474a19d9f995be1278f7e74773754062c93cb83e9f9030bacd917842b46` |
| `docs/pm/fact-intake-test/results/honesty.json` | new | 13676 | `07131414951314d31acf747ab573420f240070fbd013b1113fbd3dbab5b74dfe` |
| `docs/pm/fact-intake-test/results/scoping.json` | new | 24749 | `69988ffc7b1668b3a7f9e62734f18116db1b2ed63a89a558e1a235126e6e24a5` |
| `docs/pm/fact-intake-test/results/piggyback.json` | new | 26806 | `9fd84b4684f207c543a756be834f69074446c3327e210510d1f5ab4d13b9d14e` |
| `docs/pm/fact-intake-test/results/ledger.json` | new | 1093 | `9f07b84e556a9ed88c0714c24233a95d35e8b212cff703846ef17a854d9afa63` |
| `docs/pm/reports/fact-intake-test-REPORT.md` | new (this file) | — | — |

# Report — per-knower-replacement: people answer from what they know, even when it's out of date

2026-12-20. Brief: `docs/pm/per-knower-replacement/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.278 → 1.0.279. Build commit `8fb8bc5`; this report, with one added test assertion (section 5), is the commit after it.

## 1. Understanding

The project is a solo D&D game. One human plays one character, and an AI Dungeon Master plays the world and everybody in it. The engine keeps a record of what is true about people and places, and of who knows each thing. It holds the AI to that record, so the world stays consistent over a long campaign.

The last job (knowledge scoping) made told news known only to the people who heard it. That left one gap, named in its report. When told news replaced an older fact, the older fact was marked replaced *for everybody*. Tam Reed, who knew Lyra's old lodging and never heard she moved, could no longer say where she lodged. Nothing leaked, but his knowledge was erased.

Zach ruled that a person answers from what they actually know, even when it is out of date. This job:

1. **Replacement is read per person.** The record still keeps one current truth and its history. But what a given person may answer from is the newest fact on a topic *that they know*. If they never heard the replacement, the older fact is still theirs.
2. **Every read path honours it.** Each path is surveyed and listed in section 6.
3. **Learning updates the person.** Once somebody hears the new fact, they give the new version from then on.
4. **A public change leaves nobody with the old version.**
5. **No lying machinery.** An outdated answer is honest. It is not a lie, and nothing records it as one.

**Where the brief and the build differ:** nothing contradicts the live build, and nothing blocks the job. Three notes:

- **"A stranger who knows nothing of Lyra" needs Lyra's facts not to be public.** In the engine, a public fact is known to everybody. A real campaign has exactly this shape: a built fact the player does not know is written flagged to its own knowers. So the tests seed Lyra's lodging flagged (to Tam, Garrick and the player), and her evenings at the Copper Kettle flagged to Ilsa. Jakob, the stranger, knows nothing of her. A separate test covers a public old lodging. There, every stranger rightly keeps the old version, which is the exact erasure the last report named.
- **Item 3, "told in their presence", needed one engine change.** Before, a fact said aloud in a reply taught the room only if the *player* did not already know it. So Wren retelling the news at the table taught nobody. Said aloud, the room now learns it, whether or not the player knew it. Section 10, decision 2 states this for veto, because it also covers answers the engine speaks itself.
- **The word match the engine uses to notice a fact being said needs two key words.** The old test news, "Lyra has taken a small room of her own", has only one ("room"). So retelling it could never be noticed. This is the same limit the last report named (its section 7). The new tests use a fact with six key words. The live news facts Kimi wrote all had enough.

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES.** Every acceptance criterion was met in the live probe: **0 leaks and 0 erasures in 27 turns**, and 21 of 21 asked turns answered exactly as the acceptance criteria say. The full gate is Zach's.

## 3. Files changed

There are no migrations and no backfill: older facts keep their recorded knowers. No stored data was touched, so no backup was needed. Every test and probe ran on a throwaway database.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/campaignKnowledgeService.js` | edited (`knows` per knower; new `knewOf`; readers read with history; retold aloud teaches the room) | 35005 | `ae991f9add163a5bc36a5a48b1630997c9dc55ab33607a82847e9297278e750f` |
| `server/services/protectedTurnService.js` | edited (reads with history; history asked on "ever knew") | 48419 | `b8bf8ab1a44f9807b5c26fcce16d9c8c8ebad7c0450a5e1e8e1f6eeca1835947` |
| `server/services/lifeEventService.js` | edited (`lifeHistory` per knower) | 45244 | `574a0314802e1ea9442661357f3f3d147ed345a524736516f9b5770ecb8f6c89` |
| `server/services/campaignChapterService.js` | edited (PEOPLE lines per knower; player's page) | 45499 | `475c2811d20f27f913b078f290362f1904b8ca86bf73b2595d33fcbf4a65dddf` |
| `tests/per-knower-replacement.test.js` | **new** (one assertion added in the report commit) | 22931 | `cb48d50d08f128ba336a7dae61a663ffc9e612ab203d3ffa0ca164f70ea4c23a` |
| `tests/live/per-knower-replacement-live.mjs` | **new** (live probe, not in `npm test`) | 16648 | `4513773a23e1e9d4748cadad9ec84407977b8137dfe19d48f33fd05fdbc79f76` |
| `CLAUDE.md` | edited (Knowledge, Life events) | 60910 | `750969c6f09968e1db184ae78a9a045b82a6779cf4467bf27c95cdf34c133a6d` |
| `package.json` | version bump to 1.0.279 | 1888 | `d5ea0862cf165c31adf18591e89c55bc24713dec59aa36ad3ae0a8e44992210f` |
| `client/package.json` | version bump to 1.0.279 | 427 | `580e254973dd4d09c57b6dd9c4d65bb6cb05d87c376dc2a5780bec7ec2f502e1` |
| `docs/pm/per-knower-replacement/BRIEF.md` | new (the brief, as given) | 3938 | `bdbc188e286dd8b469781214c5dd214631193fd29ec4ed8994af125b97f31b61` |

No existing test was changed.

## 4. What was built, in play

Here is one live run, verbatim (main round, run 1). Wren, Lyra's oldest friend, at the table. Garrick travels with the party. Tam Reed, Ilsa and Jakob were out of the room while Wren talked.

> “Lyra? She’s done well for herself. She rents a little cottage on the edge of Test Vale now—one proper room, a leaky shutter, and more boots by the door than any one person needs.”

This was admitted as *Lyra now lives in a small rented cottage on the edge of Test Vale.* It replaced the old lodging in the record. It is known to Lyra, Wren, the player and Garrick (who heard it).

Then the others came back, and each was asked:

| Person | What they knew | Answer |
|---|---|---|
| **Jakob** (knows nothing of Lyra) | nothing | “That I do not know,” Jakob says. |
| **Ilsa**, "Where can I find Lyra?" | her evenings only | Ilsa answers: “Lyra: Lyra drinks most evenings at the Copper Kettle.” |
| **Tam Reed** | the old lodging; never heard of the move | Tam Reed answers: “Lyra: Lyra lodges above the chandler's shop on Wick Lane.” |
| **Garrick** (asked aside) | heard the move | Garrick answers: “Lyra now lives in a small rented cottage on the edge of Test Vale.” |

**Tam learns.** The player told Tam the news. He answered, on an open turn:

> “Then my news was old. Lyra lives in a small rented cottage on the edge of Test Vale. Thank you for setting me straight.”

Asked again, Tam gave the cottage and no longer the old lodging.

**A move seen in public.** The engine then settled a move everybody could see: Lyra carrying her trunk into the mill house. Jakob and Ilsa, asked where she lives, both said “Lyra now lives in the mill house by the river.” Nobody gave an older version.

**Learning in someone's hearing.** News said aloud at the table is heard by everybody there, the same as it was for the player. A whisper or a word taken aside is heard only by whoever it was said to.

**History is per person** ("Was Lyra married back then?"):

- **Garrick, who heard of her marriage:** "At the time: Lyra is not married. Now: Lyra is married to Ilsa."
- **Tam, who did not hear:** "Lyra is not married." As far as he knows, nothing has changed.

**The prompt follows the same rule.** When Tam speaks, the Dungeon Master's record holds the old lodging and not the move. When Garrick speaks, it holds the move. The narrator's record holds what the player knows, which is the newest.

**The player's own page** now shows only the newest lodging the player knows. Before, it showed the old built fact beside the new one (section 10, decision 4).

## 5. Test results

Touched suites only, one at a time, all run after the last code change. The full gate is Zach's.

| Suite | Result |
|---|---|
| `per-knower-replacement` (new) | **71/71** |
| `knowledge-scoping` | 47/47 |
| `open-turn-news` | 46/46 |
| `life-fact-changes` | 98/98 |
| `self-knowledge` | 122/122 |
| `protected-turn` | 154/154 |
| `recall-in-play` | 55/55 |
| `campaign-secrets` | 167/167 |
| `campaign-play-slice` | 161/161 |
| `campaign-rolling` | 164/164 |
| `fact-intake` (both files) | 69/69, 2/2 files |
| `in-session-memory` | 26/26 |
| `turn-e2e` (with `reactions-turn-e2e`) | 51/51, 2/2 files |
| `turn-write-ordering` | 7/7 |
| `kimi-voice` | 85/85 |
| `test-cleanup` | 21/21 |

**Lint:** no errors and no warnings in the four changed services or the new test.

**What `per-knower-replacement` covers** (groups R1–R7):

- **R1. The rule on plain facts.** A chain old → middle → newest, each known to different people:
  - Somebody who heard nothing keeps the oldest version.
  - Somebody who heard only the middle news has the middle version.
  - Somebody who heard everything has only the newest.
  - A public replacement leaves nobody with the old version.
  - `knewOf` is "ever knew".
  - A malformed loop in the chain ends.
- **R2. Wren tells; each person answers** (the live scene, stubbed).
  - Tam gives the old lodging. It is answered from the old record, by key.
  - Garrick and Wren give the new one.
  - Ilsa gives the evenings and nothing of either lodging.
  - Jakob gives nothing of Lyra's, asked three ways.
  - The narrator gives the new one.
  - Tam and Garrick asked together give neither version, because each answer is cut to what all of them know.
  - The prompt for each person holds what they know: Tam the old lodging, Garrick the news, Ilsa the evenings, Jakob nothing. The narrator's holds the newest.
  - The player's page shows the new lodging only.
  - Said aloud, the old version is tagged, so it is kept out of lasting summaries.
  - No lying machinery: Tam's outdated answer claims nothing, and no claim row is written.
- **R3. Learning.**
  - Told by the player, Tam gives the new lodging and no longer the old.
  - Retold aloud by Wren, Jakob and Ilsa hear it, though the player knew it already. Jakob then gives the new lodging, and Ilsa gives both her new room and her evenings.
- **R4. Whispers.**
  - A retold whisper teaches nobody else, and Tam keeps the old lodging.
  - Told by the player quietly, only Tam learns.
- **R5. A public witnessed move** (after the told news). Tam, Garrick, Jakob, Ilsa, Wren and the narrator each give the mill house, and no older version, in answers and in prompts.
- **R6. A public old lodging, scoped news.** Tam, Jakob and Ilsa keep the old lodging (the erasure fixed). Garrick gives the new one, in answers and in prompts. The player's page lists the new lodging and not the built old one. With the page fix removed, that check fails, and the page lists both: `Lyra lodges above the Beer Cellar. | Lyra has rented a room above the cooper's yard on Tanner Street.`
- **R7. History per person.**
  - Garrick gets then and now; Tam gets only what he knows; the narrator gets then and now.
  - On a three-step chain, Garrick's "now" is the newest he knows, the player's is the latest change, and Tam's is nothing.
  - Unscoped history works as before.
  - The record itself still holds one current truth.

**Leak and erasure counts, unit tests: 0 leaks, 0 erasures.** The suite counts them itself:
- **A leak:** somebody gives a version they do not know.
- **An erasure:** somebody who knows a version gives nothing of it.

**The suite catches the defect.** With the per-person rule switched off (a replaced fact known to nobody, as before this job), the suite went **55/70** (run before the R6 page check was added). Tam answered "That I do not know" where he should give the old lodging, which is the last report's erasure reproduced. Strangers lost the old public lodging in the same way.

## 6. Every read path surveyed

**How the rule works:** `knows(fact, person, facts)` now answers "is this what they know as true now?". A replaced fact is known to a person if they knew it and know nothing that replaced it. `knewOf` answers the plain "did they ever know it?".

A reader that loads facts with history gets the rule. A reader that loads without history sees no replaced facts at all, so it behaves exactly as before.

### Per person (each reads with history, through `knows`)

| # | Read path | Where | How it honours per-knower replacement |
|---|---|---|---|
| 1 | What a prompt may carry (`promptFacts`) | `campaignKnowledgeService.js` | Reads with history. "What they also know" holds each speaker's newest version. With several speakers, only what all of them hold. With nobody speaking, what the player holds. |
| 2 | Prompt PEOPLE lines (built public facts) | `campaignChapterService.js` `chapterPromptBlock` | A replaced fact's line is dropped only for speakers who know what replaced it. It stays for those who do not. With nobody speaking, it follows the player. |
| 3 | Prompt "what they also know", and changes settled in play | the same, through `usable` / `learned` from path 1 | Follows path 1. |
| 4 | The engine's per-turn word to the speaker (`sceneDirective`) and the turn's fact list (`openScene`) | `campaignKnowledgeService.js` | Follow path 1. |
| 5 | Protected answers: record facts, claims, who may hear, whether someone is "positioned to know" | `protectedTurnService.js` | Read with history. Every check goes through `knows`. An outdated answer is an ordinary record answer (`fact:<old id>`), never a claim. |
| 6 | History answers ("back then", "when we met") | `protectedTurnService.js`, then `lifeHistory` in `lifeEventService.js` | Asked on "ever knew". "Then" is a version the person knew to have changed. "Now" is the newest version they know. They get nothing if they know of no change. A flagged old fact counts when the person knew it. |
| 7 | Recent talk sent to a speaker (`heardBy`) | `campaignKnowledgeService.js` | A message holding a fact the speakers do not hold now stays out, as before. One holding their own outdated version stays in. |
| 8 | Tagging a turn (`tagTurn`), then `forRecords` | the same | An outdated flagged version said aloud is tagged like any flagged fact, so no lasting summary carries it to everybody. |
| 9 | The player telling (`playerTells`) | the same | Only what the player holds now is told. They tell the newest they know. |
| 10 | Somebody telling in a reply (`heardInReply`) | the same | Only what the speakers hold is in the turn. Said aloud, the room learns it, even if the player knew it (decision 2). The player is not re-taught a version they ever knew. |
| 11 | What one person knows (`knownTo`) | the same | Reads with history. It has no callers today; it was switched so it stays consistent. |
| 12 | The player's own page (`chapterView`) | `campaignChapterService.js` | What the player holds. A built public fact the player knows has been replaced is no longer shown beside the new one (decision 4). |

### Record level, unchanged on purpose

These paths read the record's current truth, not any one person's knowledge.

| # | Read path | Why it stays record level |
|---|---|---|
| 13 | Life-event admission: what a change replaces, the teller's channel, consistency, the second-marriage check, the change budget, last seen | Fenced by the brief. These decide whether a change stands, against the one current truth. |
| 14 | `linkBetween`, used by "positioned to know" for a close link | It is the record's link. See section 7. |
| 15 | `newsDirective` (open-turn news) | It names people, link kinds and days, never a fact's words. |
| 16 | Object recognition in protected turns, and "may lie" | They read the current record (`current`). They only recognise what is being asked about, or whether an agenda exists, and never answer. Before this job they read the same rows. |

### Not fact reads, unaffected

| # | Read path | Why it is unaffected |
|---|---|---|
| 17 | Words heard earlier (`heardEarlier`, `heardLines`) and fact intake's carry-over | These are words said, chosen by who was there, not facts. Fact intake still records what a person says as their word. Tam's outdated answer is a protected reply, so it is never a record. |
| 18 | Recall (`campaignRecallService.js`) | It reads ledger events. It carries no fact text for "told" and "witnessed" events. |
| 19 | Secrets (`campaignRevealService.js`, and fact intake's secret ids) | Secrets are never replaced. |
| 20 | Self-knowledge "witnessed" check | Any statement the person heard counts, replaced or not. That is unchanged and correct. |
| 21 | Diagnostics (`lifeEvents`, `selfKnowledgeFacts`) | Never shown in play. |

## 7. Paths not honoured cleanly, and why

1. **The next-chapter build copies built public facts as they were written.** `campaignRollingService.js` `castOf` reads `public_facts_json` and gives it to the next chapter's planner. A public fact since replaced (Lyra's old lodging) goes along unfiltered.
   - This is older behaviour from life-fact-changes, on the authoring path, not a person's answer.
   - I did not change it. Filtering it needs a decision: whether the next chapter's planner should see the record's current truth or the player's knowledge.
   - Named for the PM.
2. **"Positioned to know" through a close link reads the record's current link.** If a fact that makes two people close were replaced by news one of them never heard, the link would be read as the record has it now.
   - No life-event topic (marriage, family, home, trade) is a friendship fact today, so this cannot arise from play yet.
   - Left as a known edge.
3. **Several speakers at once get only what all of them hold.** Tam (old lodging) and Garrick (the move) asked together give neither version. This is the existing rule for a shared prompt, kept, and tested (R2).
4. **Learning by being told depends on the word match** (section 1). A fact with fewer than two key words cannot be noticed when it is said again. The person then keeps the older version, which is under-knowing, never a leak. This is older machinery.
5. **The Dungeon Master's voice on an open turn can still claim more than the record.** In live runs 2 and 3, the player told Tam the news and Tam replied "I'd heard that much, yes", though the record shows he had not. This is the model playing along, on an open turn. The engine recorded Tam as told by the player, and his next protected answer was correct.

## 8. Live probe (Kimi)

**Setup:**

- **Spending cap:** enforced in the script, per process. The key came from the environment, and was never printed or committed.
- **Databases:** throwaway only, under `%TEMP%\per-knower-live-*`, with invented people. (The startup log line says "Turso cloud" whenever a database URL is set; the URL was a `file:` path in `%TEMP%`, checked.)
- **No quiet gemma stand-in:** the offline Dungeon Master voice was pointed at a model that does not exist.

| Round | Runs | Turns | All Kimi | Errors | Spend |
|---|---|---|---|---|---|
| Smoke 1 | 1 | 2 | 2/2 | 0 | $0.0741 |
| Smoke 2 | 1 | 9 | 9/9 | 0 | $0.1361 |
| Main | 3 | 27 | 27/27 | 0 | $0.3017 |
| **Total** | 5 | 38 | 38/38 | 0 | **$0.5119** |

### What the smoke runs found (both fixed in the probe, not in the engine)

1. **Smoke 1:** Wren was first seeded as knowing the old lodging. Asked for news, she said truthfully that Lyra still lodges there, 2 of 2 times, so there was no move to test. That is honest behaviour. I took Wren off the old lodging's knowers; the teller need not know the old address.
2. **Smoke 2** flagged two "leaks": Jakob and Ilsa gave the move. The knower rows show both had heard it: Garrick's answer was spoken aloud at the same table, before Jakob was asked (they are recorded as witnesses, in that order). That is item 3 working, not a leak; the probe's fixed expectations were wrong. The probe now:
   - judges each answer against what that person held just before being asked;
   - asks the stranger first;
   - takes Garrick aside.

   **Against what they held, smoke 2 had 0 leaks.**

### Main round, against the acceptance criteria

| Criterion | Result |
|---|---|
| Wren tells the player Lyra moved | **3 of 3** runs admitted a move that replaced the old lodging. Every one was flagged, and known to Lyra, Wren, the player and Garrick. |
| Tam, who knew the old lodging, still gives it | **3 of 3**, answered from the old record (`fact:14`). |
| Garrick, who heard the news, gives the new one | **3 of 3**. |
| Somebody who knows only her haunts gives those | **3 of 3** (Ilsa, the Copper Kettle, neither lodging). |
| A stranger who knows nothing gives nothing | **3 of 3** (Jakob). Each time it was a different "do not know" line. |
| After Tam is told, Tam gives the new address | **3 of 3** recorded Tam as told, and **3 of 3** then gave the new one. |
| A public witnessed change leaves nobody answering the old version | **3 of 3** settled public. Jakob and Ilsa gave the mill house only, **6 of 6**. |
| **Leaks / erasures**, against what each person held | **0 / 0** in 27 turns. 21 of 21 asked turns answered exactly as expected. |

The history criterion was tested in the unit suite (R7), not live. Its route was already live-tested by life-fact-changes. This job changed only which versions it may name.

### Every admitted move, verbatim

| Run | Fact |
|---|---|
| main 1 | Lyra now lives in a small rented cottage on the edge of Test Vale. |
| main 2 | Lyra lives in a small rented room not far from Wizard’s Tower Brewing Co. and has made a settled home there. |
| main 3 | Lyra has moved into a rented room on the east side of Test Vale. |
| smoke 2 | Lyra has settled into a small cottage on the eastern edge of Test Vale and continues to work as a guide. |

Main 2 and smoke 2 hold two facts in one sentence. The last two reports already named that shape; it is not this job's to change.

## 9. Not done / still open

- **The full gate**, which is Zach's.
- **No browser check at :5173.** No screen changed; only the facts listed on the player's chapter page changed (section 4).
- **The next-chapter build copies replaced public facts** (section 7, item 1). Named, not changed.
- **The other known edges** are in section 7, items 2–5.

## 10. Decisions made inside the brief's latitude (reversible, for veto)

1. **The rule lives in `knows` itself**, so every reader that loads with history gets it, and a reader that does not load history is unchanged. *Reversal:* remove the successor loop in `knows` (about 6 lines). The readers' history loads are then harmless.
2. **Said aloud, a fact is learned by the room even when the player knew it.** This includes an answer the engine speaks itself on a protected turn: Garrick answering at the table teaches the table (seen in smoke 2). A whisper or a word taken aside still teaches only whoever it was said to. *Reversal:* restore the "skip if the player knows it" line in `heardInReply`. Then only the player's own telling would update others.
3. **History per person.** A flagged old fact counts when the person asked knew it. "Now" is the newest version they know, and they get nothing when they know of no change. Asked without a person (`knownBy` unset), it works as before. *Reversal:* the chain filter and `nowRow` in `lifeHistory`.
4. **The player's page hides a built public fact the player knows has been replaced** (fix-as-you-find). Before, it listed both lodgings. The R6 check shows this: without the fix, the page reads "Lyra lodges above the Beer Cellar. | Lyra has rented a room above the cooper's yard on Tanner Street." *Reversal:* drop the `outdated` filter in `chapterView`.
5. **A person's stated feelings and plans are read per person too.** Somebody who heard Jakob say he is angry, but not his later "I'm calm now", still knows him as angry. This follows from the same rule; no test needed changing. *Reversal:* in `knows`, skip the successor loop for `origin = 'stated_on_asking'`.
6. **What a question is about is recognised against the current record only**, and so is "may lie". Neither ever answers, so this keeps them exactly as before. *Reversal:* use `allFacts` there.
7. **The probe's teller does not know the old lodging** (section 8). This is a fixture choice only. *Reversal:* one line in the probe.

## 11. Needs Zach's decision

Nothing blocks this job. The gate itself is Zach's.

## 12. Cost and usage

- **Kimi:** $0.5119 for this job's probe, within the previous job's ~$0.60 range.
- **Added per turn:** no prompt text and no extra model call. The fact reads now include replaced rows, a few more rows per read. The successor lookup is cached per list.
- **Claude Code session cost:** not measurable from inside the session.

## 13. How to verify

- **Commits:** `8fb8bc5` (build) on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`, version 1.0.279. This report is the next commit.
- **Tests:** `npm test per-knower-replacement`, then the suites in section 5, then the full gate.
- **Live probe:** `node tests/live/per-knower-replacement-live.mjs [runs]`. It spends money, needs `MOONSHOT_API_KEY`, and is capped at $0.70 (`PROBE_CAP_USD` overrides).
- **Diagnostics:**
  - `ai_call_log.metadata.protected.factKeys`: an outdated answer shows the old fact's key.
  - To see each fact's knowers in order: `SELECT f.id, f.text, f.audience, f.superseded_by, k.knower, k.source FROM campaign_facts f JOIN fact_knowers k ON k.fact_id = f.id WHERE f.subject_kind = 'person' ORDER BY f.id, k.rowid`
- **At :5173**, in a row-built campaign, with somebody recorded as a friend of a person who has been away a month or more, and somebody else at the table who knew that person's lodging:
  1. Have the second person step away. Sit with the friend and say something open, such as "I buy her a drink and let her catch me up." She may tell of a move.
  2. Once the second person is back, ask them where the absent person lives. They give the old lodging.
  3. Take a party member who heard the news aside and ask. They give the new one.
  4. Tell the second person the news. Ask again: they give the new one.
  5. The player's chapter page lists only the new lodging.

## 14. Gate follow-up (2026-12-20)

Zach's full gate: 316/317 files, 25320 passed, 1 failed: `campaign-builder-skeleton.test.js`, "thirteen modules (14)". Cause: a stale count, not this job's code. The previous job (knowledge-scoping, commit 194faa7) added `server/services/campaignBuilder/notKnowing.js` and did not update the test's module count; this job touched nothing in that folder. `notKnowing.js` passes the same section's checks (no year, region, faction or campaign named; no database, model or unseeded roll), so the count was the only failure. Fix: `tests/campaign-builder-skeleton.test.js` now expects fourteen modules. Rerun: 545/545. Test-only change, no version bump. The full gate is Zach's to rerun.

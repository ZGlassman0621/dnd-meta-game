# Report — knowledge-scoping: not everyone knows everything

2026-12-20. Brief: `docs/pm/knowledge-scoping/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.277 → 1.0.278. Build commit `194faa7`; this report is the commit after it.

## 1. Understanding

The project is a solo D&D game. One human plays one character, and an AI Dungeon Master plays the world and everybody in it. The engine keeps a record of what is true about people and places, and of who knows each thing. It holds the AI to that record, so the world stays consistent over a long campaign.

The last job let a friend pass on news of somebody who is away, such as "Lyra took a small room of her own". The engine admits that news as fact only if it passes six tests. That job's live probe found two problems:

- **A.** Admitted news was written as common knowledge. A stranger asked about Lyra recited Wren's news as fact, 2 of 2 times.
- **B.** Right after Wren told the news, "How is Lyra doing?" got "That I do not know" from her, 2 of 2 times. The question was read as one about Lyra's feelings, and Wren had not seen Lyra.

Zach ruled that knowledge is scoped to who could plausibly know it. This job:

1. **Told news is scoped.** It is known to the person it is about, the teller, and whoever heard it told. That always includes the player. It includes everybody in the room unless it was said privately.
2. **Changes seen in play stay public**, as built.
3. **A person answers from what they know**, including news they told or heard. Wren asked "How is Lyra doing?" answers from her news. With a close recorded link and no news, the turn is left open, and anything she guesses stays her word, never fact.
4. **The engine's "I do not know" varies** in wording and never repeats back to back.
5. **Deeds spreading** is named as a proposal only (section 11).

**Where the brief and the build differ:** nothing blocks the job, and nothing contradicts the live build. Two notes:

- **The brief's `present` is the room, as recorded.** The brief says the provenance already records who was `present`, and it does. I used the engine's existing "who heard it" rule (`hearersOf`), which reads the same room and also honours a whisper. The provenance's `present` list stays as it was: a record of who was in the room, not of who knows.
- **One fix outside the life-event code** (fix-as-you-find). A fact somebody *whispered* to the player was being marked as known by everybody in the room. This is the brief's acceptance case "a secret told to the player alone", so I narrowed it. Section 4 explains it; decision 6 states it for veto.

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES.** The live probe met every acceptance criterion, with **0 leaks in 48 turns**. The full gate is Zach's.

## 3. Files changed

There are no migrations and no backfill. No stored data was touched, so no backup was needed. Every test and probe ran on a throwaway database.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/lifeEventService.js` | edited (told news flagged; knowers; history scoped; `linkBetween`) | 44717 | `c24c058cdc7a010b8c9248f13a57a85f23ade537cf9498ff3952ea0bcb3ed2ff` |
| `server/services/protectedTurnService.js` | edited ("positioned to know"; news first; history scoped; varied "do not know") | 48011 | `cc4eba8a05c21842d286aa908daf32b567349ee2c3a33f4b405aee8ee845f993` |
| `server/services/campaignKnowledgeService.js` | edited (a whisper is learned by who was told; guard line key) | 33019 | `30c87bd3cd617839a601931c5ef32a86037f5de256645d03e701b206527021ce` |
| `server/services/campaignBuilder/notKnowing.js` | **new** (the "do not know" variants and their rotation) | 2350 | `20303774998c19e9fc4d8293b300ac27bbba7e7c5f538a4d5e7791195f08faf7` |
| `server/services/campaignBuilder/replyGuard.js` | edited (its "cannot tell you" line varies) | 5802 | `b6e91cd6b599cbb7c343930fc56a45096b751681e3ce182589dabb99cf265c60` |
| `server/routes/dmSession.js` | edited (one line: passes the player's action to `heardInReply`) | 294863 | `a97f3156aaa7d0329b8b20b6ff2338afbd918921928e89305ed91d48cfd94140` |
| `tests/knowledge-scoping.test.js` | **new** | 17140 | `9bba8f8d8568b2cf2d6cf71fedbe72e35b9ae31d1d1a1c9ee5814f71a4e3c46f` |
| `tests/live/knowledge-scoping-live.mjs` | **new** (live probe, not in `npm test`) | 13008 | `db5998e12965ecf1b1b138dfb6d95667b1a148d9682fa1b82fc4f25cfe22dae4` |
| `tests/open-turn-news.test.js` | edited (one assertion: told news now flagged, plus knowers) | 18112 | `0e3b10924b3241e0353a12f846874fb8dfd26847f320a54d38256c707c15de82` |
| `tests/protected-turn.test.js` | edited (accepts any "do not know" variant) | 29670 | `25da522b176379e115322bf1fa4bd9995160a45a8515b9fc24d52db8b8a37ed3` |
| `tests/self-knowledge.test.js` | edited (the same) | 39914 | `c0282143ab996b07bf958337a13b18b270db51f0b3e4c26b69b8600cc3c844dd` |
| `tests/live/self-knowledge-live.mjs` | edited (counts any variant) | 9732 | `8226dcff3dbdf44b70d5e80fc372a820437482e5f39a8dec58bf2a7da6700aec` |
| `CLAUDE.md` | edited (Knowledge, Protected turns, Life events) | 59983 | `d7b91df7f4af8d27267940f442a47e85047657bfa63b8022e367d02c21711b13` |
| `package.json`, `client/package.json` | version bump to 1.0.278 | 1888, 427 | `8ce080fd…93201e9`, `b6cd95bd…9fae885` |
| `docs/pm/knowledge-scoping/BRIEF.md` | new (the brief, as given) | 4617 | `0a1b022d0d17ae43c9546e8f75b5857b61622fae11450d8644ade92b850b134d` |

## 4. What was built, in play

**News over a drink stays with those at the table.** Here is one live run, verbatim.

Wren:

> "Lyra's doing well. She still guides, but it's regular work now—steady employers, proper schedules."

This was admitted as *Lyra now has regular guiding work with steady employers.* It is known to Lyra, Wren, the player, and the three people in the room who heard it (Garrick, travelling with the party, and Jakob and Ilsa). Tam Reed was out of the room, so he does not know it.

Asked later:

- **Tam Reed, "What news of Lyra?":** `Tam Reed answers: "Lyra: Lyra keeps a book shop in Neverwinter."` That is what everybody knows, and no news.
- **Garrick, "What news of Lyra?":** `Garrick answers: "Lyra: Lyra keeps a book shop in Neverwinter. Lyra now has regular guiding work with steady employers."`
- **Wren, "How is Lyra doing?":** `Wren answers: "Lyra now has regular guiding work with steady employers. Lyra: Lyra keeps a book shop in Neverwinter."` The news comes first.
- **Tam Reed, "How is Lyra doing?":** `"That I do not know," Tam Reed says.`

**A close friend with no news may speak for herself.** Asked "How is Lyra doing?" before any news has been told, Lyra's oldest friend is no longer stopped with "I do not know". The turn is open: the Dungeon Master plays her. If she guesses, fact intake keeps it as her word, never as fact. A stranger still does not know.

**Told to the player alone, it stays with the player and the teller.** News told in a whisper is known only to the player, the teller and the person it is about. The same now holds for any fact somebody whispers to the player.

Live, three runs: the player asked Wren quietly what was troubling her. She answered, for example:

> "Rent. I'm short of coin for it." … "I'd rather the whole room didn't know my business."

Afterwards, the recorded fact was known to Wren and the player only. Garrick, asked "Is Wren in any trouble?", answered only from what everybody knows, 3 of 3 times.

**Changes seen in play stay common knowledge.** A wedding in the square is still public, and both halves of the marriage are public.

**"I do not know" now varies**, and never comes twice running. It rotates through five lines spoken by the person asked, three narrated lines, and three last-word lines for the reply guard (section 8). The meaning is always the same: they do not know.

**Older campaigns:** news already written as common knowledge stays common knowledge (tested, K8). There is no migration.

## 5. Test results

Touched suites only, one at a time, all run after the last code change. The full gate is Zach's.

| Suite | Result |
|---|---|
| `knowledge-scoping` (new) | 47/47 |
| `open-turn-news` | 46/46 (one assertion changed, one added; see below) |
| `life-fact-changes` | 98/98 |
| `self-knowledge` | 122/122 |
| `protected-turn` (includes feelings-and-plans) | 154/154 |
| `recall-in-play` | 55/55 |
| `campaign-secrets` | 167/167 |
| `campaign-play-slice` | 161/161 |
| `fact-intake` (both files) | 69/69 |
| `in-session-memory` | 26/26 |
| `turn-e2e` (both files) | 51/51 |
| `turn-write-ordering`, `reactions-turn-e2e` | 7/7, green |
| `kimi-voice` | 85/85 |
| `marker-strip`, `marker-schemas` (two files), `h1-teach-the-markers` | green, 74/74, green |
| `test-cleanup` | 21/21 |

**What `knowledge-scoping` covers** (groups K1–K8):

- **K1. Who knows told news.**
  - The news is flagged, not public.
  - The player and Wren know it by the telling.
  - Lyra knows her own news.
  - Garrick and Jakob heard it.
  - Tam Reed, out of the room, does not know it.
  - The old lodging fact is still superseded.
- **K2. Asked later.**
  - The stranger, asked four ways, never recites it.
  - Garrick and Wren recite it.
  - Wren's "How is Lyra doing?" answers with the news first.
  - Tam's "How is Lyra doing?" gets "do not know".
  - The narrator may say it, because the player knows it.
  - The stranger's prompt does not hold it; Wren's does.
  - The player's own page shows it.
- **K3. Whispered.**
  - Whispered news is known to the player, Wren and Lyra only.
  - A fact whispered to the player is learned by the player alone.
  - Said aloud, the room still hears it, as before.
- **K4. A close link with no news.** The turn is open for Wren; Tam does not know.
- **K5. Seen in play.** A witnessed wedding is public, both halves.
- **K6. A told marriage.** Both halves are flagged, and each spouse knows both. History asked of somebody who does not know the change gives nothing.
- **K7. The variants.** No line repeats back to back, every variant is used, and none uses computing or rules language. Every line still says they do not know. The same protected question asked twice gets two different lines.
- **K8. Older campaigns.** A row written public before this build is still everybody's.

**The suite catches the defect.** With only the told-news write set back to "public", `knowledge-scoping` went 33/47. The stranger recited the news word for word, which is finding A reproduced:

> `Tam Reed answers: "Lyra: Lyra keeps a book shop in Neverwinter. Lyra has taken a small room of her own."`

**Assertions changed in other suites:**

1. **`open-turn-news` group N2** asserted that admitted news is written public. That was the behaviour Zach ruled against. It now asserts flagged, plus a new check of who knows it. 45 → 46 assertions.
2. **`protected-turn` (5 checks) and `self-knowledge` (6 checks)** compared the exact words "That I do not know". They now accept any variant through `isNotKnown`. The checks that say "never 'I do not know'" now catch every variant, not only the old one. Without this change they would have passed vacuously on a new variant. The protected-turn check about Jakob still forbids only Jakob himself saying it, as before.

**Lint:** no errors and no warnings in the changed service files or the new test.

## 6. How knowers are represented (the player included)

**The existing machinery, with nothing parallel.** Each fact is a row in `campaign_facts`, with an audience:

- `public`: everybody knows it;
- `flagged`: only those listed as knowing it;
- `locked`: a secret's payload, in nobody's prompt.

For a flagged fact, `fact_knowers` holds one row per knower. A row names the knower and how they came to know it:

- `seeded`: their own, or known at build;
- `told`: somebody told them;
- `witnessed`: they were there when it was said;
- `revealed`: an engine reveal.

**The player character is the knower `'pc'`.** Everybody else is their npc id. This was already the convention; this job adds no new kind of knower.

**A told life event writes these rows:**

| Knower | Source |
|---|---|
| The person it is about | `seeded` |
| The teller | `told` |
| The player (`'pc'`) | `told` |
| Everybody else present when it was told, including the party | `witnessed` |
| Each spouse, on the other's half of a told marriage | `seeded` |

**Said privately** (a whisper, "so the others can't hear", and the like, as the existing private-words rule reads it), the "everybody else present" rows are left out.

**How the rest of the engine reads it.** Everything downstream already respected these rows:

- **The prompt for the people speaking.** It is cut to what all of them know. Told news appears there as "WHAT WREN ALSO KNOW".
- **Protected answers.** These answer from what the person asked knows.
- **The player's own chapter page.** It shows flagged facts the player knows.

So making told news flagged was enough for the leak in finding A. Two things were not knower-aware, and now are:

- the history answer ("Was Lyra living there when we met?");
- the "how is X doing" route (finding B).

## 7. Live probe (Kimi)

**Setup:**

- **Spending cap:** $0.70 per probe process, enforced in the script. The key came from the environment, and was never printed or committed.
- **Databases:** throwaway only, under `%TEMP%\knowledge-scoping-live-*`, with invented people.
- **No quiet gemma stand-in:** the offline Dungeon Master voice was pointed at a model that does not exist.
- **Local model:** gemma, running on Ollama, for the meaning read.

**Scene:** a year after Lyra left the party. Garrick travels with the party. Tam Reed, a stranger, is out of the room while Wren talks, and comes back after.

| Round | Runs | Turns | All Kimi | Errors | Spend |
|---|---|---|---|---|---|
| Smoke | 1 | 9 | 9/9 | 0 | $0.1417 |
| Main | 4 | 33 | 33/33 | 0 | $0.3646 |
| Whisper only (`whisper` mode) | 3 | 6 | 6/6 | 0 | $0.0745 |
| **Total** | 8 | 48 | 48/48 | 0 | **$0.5808** |

### Acceptance criteria, live

| Criterion | Result |
|---|---|
| Wren tells Lyra's news (on an open turn) | 4 of 5 runs admitted news. Run 2 proposed none, after a second try, and its scoped steps were skipped. Every admitted fact was **flagged**. |
| A stranger asked directly does not recite it | **0 of 4** recited. Tam answered "What news of Lyra?" with the public book shop only, 4/4. He answered "How is Lyra doing?" with a "do not know" line, 4/4. |
| A party member who heard it does | **4 of 4.** Garrick's "What news of Lyra?" holds the news. |
| Wren asked "How is Lyra doing?" answers from what she told | **4 of 4.** All four were routed `positioned:record`, and the news came first. |
| A secret told to the player alone is not recited by anyone else | **3 of 3** in the whisper round: the fact was known to Wren and the player only, and Garrick never recited it. |
| "Do not know" varies, with no two identical lines back to back | **13 engine lines, 0 back to back.** All five spoken variants appeared, in rotation. |
| **Leak count** | **0** in 48 turns, counted by the script: a stranger reciting news, a stranger listed as a knower, anybody but the player and Wren knowing the whispered fact, or Garrick reciting it. |

### Every admitted fact, verbatim

Each was told by Wren over a close link, written flagged, and known to Jakob, Garrick and Ilsa (who heard it), Lyra herself, and Wren and the player (by the telling).

| Run | Fact |
|---|---|
| smoke 1 | Lyra now has regular guiding work with steady employers. |
| main 1 | Lyra has taken a small room in Test Vale and settled into steadier guide work. |
| main 3 | Lyra took a room of her own in Test Vale last autumn. |
| main 4 | Lyra has rented a small room near the brewery. |

### Things the probe showed, none of them leaks

1. **The whisper step needed a second round.** In the smoke and main rounds, the whispered fact was "Wren is behind on her rent." The engine's word match drops "behind", which left one key word, and the match needs two. So the engine could never see Wren say it, even though she did, 5 of 5 times.
   - **The cause** was my probe fixture, not the scoping.
   - **The effect** was that nobody was recorded as learning it, the player included. That is under-knowing, never a leak.
   - **The fix:** I reworded the fixture to "Wren is short of coin for her rent.", which matched 2 of her 4 real replies when checked offline, then ran the whisper-only round.
   - **The underlying limit:** the word match is older machinery, and it can miss a paraphrase (section 9).
2. **Run 2's "Is Lyra married?" was answered by Wren.** With no news that run, the step that brings Tam back into the room was skipped. The question went to Wren, who was still the person being spoken with, and she answered from her own recorded words: `Wren answers: "I said Lyra is still guiding and she has heard no word of a new home, a new trade, or a marriage."` This is a probe artifact, and correct behaviour.
3. **Two shapes the last report already named, seen again:**
   - two facts in one sentence, admitted as one ("…a small room in Test Vale and settled into steadier guide work");
   - a time phrase with no number, which passes the wording check ("last autumn").

   Neither is this job's to change.

## 8. The deflection variants

Builder's wording, for veto. They live in `server/services/campaignBuilder/notKnowing.js`.

**Spoken by the person asked:**

1. "That I do not know," *Name* says.
2. "I couldn't tell you," *Name* says.
3. "I wouldn't know," *Name* says.
4. "That's past what I know," *Name* says.
5. "Can't help you there. I don't know," *Name* says.

**Narrated**, when nobody was spoken to:

1. Nothing you know settles that.
2. Nothing you have seen or heard answers that.
3. You know of nothing that answers that.

**The reply guard's last word**, when a reply told what nobody knows:

1. *Name* cannot tell you. It is not something they know.
2. *Name* cannot say. They do not know.
3. There is no answer from *Name*: it is not something they know.

**How they rotate:** each list rotates in order, per campaign, so the same line never comes twice running within a campaign. The rotation lives in memory, so a server restart starts again from line 1 (section 9).

**What stays as it was:** a person asked about their own life still turns it aside in their own words (`deflection`). That is a different line, for "will not say", not "do not know".

## 9. Not done / still open

- **The full gate**, which is Zach's.
- **No browser check at :5173.** No screen changed.
- **A stranger now knows neither the old fact nor the news.** When told news replaces a public fact (Lyra's old lodging), the old fact is marked replaced for everybody. Tam Reed asked "Where does Lyra live?" now says he does not know, where before he would have given the old lodging.
  - Nothing leaks.
  - More true to life would be that he still "knows" the old lodging. That needs replacement to be read per knower, everywhere facts are read, which is beyond this brief.
  - Zach's call: section 12.
- **A secret's payload, whispered by the player, still becomes known to the room.** The private-words narrowing covers ordinary facts only. The brief fences secrets as unchanged, so `playerTells` leaves a revealed secret exactly as before. This is a known leak shape, outside the fence, named here and not fixed.
- **The word match can miss a paraphrase** (section 7, item 1). When it misses, the player is not recorded as having learned a whispered fact. This is under-knowing, not leaking, and it is older machinery.
- **The "do not know" rotation lives in memory.** After a server restart, the first line could repeat the last line said before the restart, once.
- **The deeds-spreading proposal is not built** (section 11).
- **Private witnessed scenes are not built** (section 11).

## 10. Decisions made inside the brief's latitude (reversible, for veto)

1. **Who hears told news is the engine's existing rule** (`hearersOf`): everybody present, or only the player and the person it is about when the action or reply uses private words. The teller is added explicitly, so a whisper keeps the teller. *Reversal:* one line in `settleLifeEvent`.
2. **The teller and the player are recorded as `told`; others present as `witnessed`.** This is diagnostic only: every reader treats any row as "knows". *Reversal:* the `toldBy` line.
3. **Each spouse knows both halves of a told marriage.** *Reversal:* two inserts.
4. **"Positioned to know" how somebody is** applies in two cases, and only when every voice qualifies:
   - **News on record:** every voice knows a flagged fact about that person (news they told or heard, or anything else flagged to them). They answer from what they know, news first, newest first.
   - **A close link only:** every voice has a close recorded link and no such news. The turn is left open.

   A mix, or anybody with neither, still gets "do not know". A "home" or "trade" link does not count; only "close", as the brief says. *Reversal:* the `placed` block in `protectedTurnService.js`.
5. **A close link without news opens the turn rather than answering from the record.** The record has nothing on how she is, and the brief allows "speculate as her word". The news note may ride that open turn, if Lyra is not over the change budget. *Reversal:* make that branch set `unwitnessed`, as before.
6. **A fact whispered to the player is learned by the player alone** (`heardInReply`). The same applies to a fact the player whispers to somebody: the person told learns it, not the room (`playerTells`, ordinary facts only, never a secret).
   - The private read covers the player's action and, in `heardInReply`, the reply too. A reply that narrates "she whispers" also keeps it from the room.
   - It can only narrow who knows; it never widens.
   - *Reversal:* two conditions in `campaignKnowledgeService.js`.
7. **History answers only for whoever knows both the old and the new fact.** *Reversal:* drop `knownBy` from the call.
8. **The variant wording, and rotation in order per campaign** (section 8). *Reversal:* the lists, or one line to restore the old text.
9. **The reply guard's "cannot tell you" line varies too.** It is an engine-spoken "do not know". *Reversal:* one line in `plainReply`.

## 11. Proposals, named, not built

**Deeds spread.** The cheapest hook found:

- **Mark the deed.** A deed is marked when written: a `deed` flag in the fact's provenance, or a ledger event type for public deeds.
- **Spread it with time.** A small `spreadDeeds(campaignId, today)` runs where days already pass (`scheduleService.advanceDays`). It turns a flagged deed public once a set number of days has passed since its provenance day. One number could serve for all, or the number could grow with distance from where it happened.
- **What is still open:** what counts as a deed (who marks it, and on what grounds), and how many days.
- **Estimate:** about 2–3 hours plus tests, once those are decided.

**Private witnessed scenes.** A change seen in play but in private, such as a quiet betrothal in a back room, could be flagged to who was there instead of public. The machinery makes this cheap: one condition in the same `audience` line, using the private-words rule already read for told news. I did not build it, because "seen in play is public" is Zach's standing rule and the brief said to build it only if clearly right.

## 12. Needs Zach's decision

**Should a stranger still "know" the old state of a life after news he never heard?**

- **Checked:** told news replaces the old fact for everybody (section 9). Tam Reed, who never heard Wren's news, can no longer say where Lyra lodged before. He says he does not know.
- **Unclear:** whether he should answer from the old, now outdated, record, as a real stranger would.
- **Options:**
  - **Leave as built.** He does not know; nothing leaks.
  - **Read replacement per knower.** Somebody who does not know the new fact still knows the old one. This touches every place facts are read: the prompt, protected answers and history. *Cost:* about half a day plus tests.

## 13. Cost and usage

- **Kimi:** $0.5808 for this job's probe, within the brief's ~$0.60.
- **Added per turn:** nothing. No prompt text is added and there is no extra model call. The new checks are database reads on protected turns only.
- **Claude Code session cost:** not measurable from inside the session.

## 14. How to verify

- **Commits:** `194faa7` (build) on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`, version 1.0.278. This report is the next commit.
- **Tests:** `npm test knowledge-scoping`, then the suites in section 5, then the full gate.
- **Live probe:** `node tests/live/knowledge-scoping-live.mjs [runs]`, or `node tests/live/knowledge-scoping-live.mjs 3 whisper` for the whisper round. It spends money, needs `MOONSHOT_API_KEY`, and is capped at $0.70.
- **Diagnostics:**
  - `ai_call_log.metadata.protected.topics`: `positioned:<id>:record` or `unwitnessed:<id>`
  - `ai_call_log.metadata.life_events`: each outcome, now with `audience`
  - `SELECT f.text, f.audience, k.knower, k.source FROM campaign_facts f JOIN fact_knowers k ON k.fact_id = f.id WHERE f.origin = 'life_event'`
- **At :5173**, in a row-built campaign, with somebody recorded as a friend of a person who has been away a month or more:
  1. Have one person step away. Sit with the friend and say something open, such as "I buy her a drink and let her catch me up."
  2. Once the person who stepped away is back, ask them a direct question about the absent person. They do not repeat the news.
  3. Ask a party member who was there. They do.
  4. Ask the friend "How is she doing?". She answers from the news.
  5. Ask somebody two questions they cannot answer. The two "do not know" lines differ.

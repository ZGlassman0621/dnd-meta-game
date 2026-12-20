# Report — open-turn-news: a friend may tell what changed off-screen

2026-12-20. Brief: `docs/pm/open-turn-news/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.276 → 1.0.277. Build commit `943df60`; this report is the commit after it.

## 1. Understanding

The project is a solo D&D game. One human plays one character, and an AI Dungeon Master plays the world and everybody in it. The engine keeps a record of what is true about people and places, and it holds the AI to that record, so the world stays consistent over a long campaign.

The last job (life-fact changes, 1.0.276) let a life change through play. A change could be seen in play, or told later by somebody positioned to know. A told change has to pass six tests before it becomes fact. But the told path never fired live:

- Asked directly, the engine answered from the record.
- Asked openly, the AI said the friend had "had no news", because the prompt told every voice they know the record and nothing else.

This job, as Zach ruled:

1. **News on an open turn.** When nothing protects the turn, somebody with a recorded link to a person who is away may pass on ordinary news of that person's life. The Dungeon Master decides what changed. The engine admits it or refuses it under the six tests exactly as built. Protected turns are unchanged, and refused news stays talk.
2. **An agenda never answers a question about a person.** A hidden agenda was being recited in answer to general questions such as "How is she doing these days?".
3. **A second marriage needs a recorded end to the first.**

**Where the brief and the build differ.** Nothing blocks the job. One note: the "nothing else" fence is written in two places.

- The chapter block's `SPEAKING NOW` line.
- The open-turn scene note ("neither guess nor make one up").

I left both texts alone. Instead, I added one news note that makes the exception explicitly, only on open turns, and only for people the record links to the speaker. This keeps the protected-turn prompt word for word unchanged (decision 1).

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES.** The live probe met every acceptance criterion. It found one leak shape that needs Zach (section 11 A) and one protected-turn oddity outside this job's scope (section 11 B). The full gate is Zach's.

## 3. Files changed

No migrations. I never started the server on the real database, so no backup was taken. Every test and probe ran on a throwaway database.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/lifeEventService.js` | edited (`newsDirective`; second-marriage check; budget check and session read shared) | 42835 | `f999288a46804b242d1d7b4b27f8ca72c0babdb64f897a44a648d197ebd6f07a` |
| `server/services/protectedTurnService.js` | edited (an agenda never answers) | 46237 | `26cf8579e5ef24d0e8e848c666a551df742ad984447e7163ccfd401aacacc05c` |
| `server/routes/dmSession.js` | edited (news note on open turns; `metadata.news`) | 294851 | `af794a7caafcc8db62830b5722b66393fce11610b35c21d1d44b9d46f9d16605` |
| `tests/open-turn-news.test.js` | new | 17587 | `1fe56c4850f230f5ddbc17c895cbdedc0479523506132a7e59b4ebfb4171c00f` |
| `tests/live/open-turn-news-live.mjs` | new (live probe, not in `npm test`) | 11236 | `f13b87d1d35c068411bd5037d7af8058dbd54be7d46bab7da97326cbea09f83a` |
| `tests/fact-intake-build.test.js` | edited (Hal gets a fact of his own; section 5) | 32118 | `8c800069d7147c66b49a4ec9efbf51bc5976ecfc62b1c9b8156c0149f125eb91` |
| `CLAUDE.md` | edited (protected turns; life events) | 58934 | `febb85d7c2c1e16ff95f53df314d801aabd4b1217ccd104c5b979d96dc2c6276` |
| `package.json`, `client/package.json` | version bump | 1888, 427 | `00c41232…85e4`, `5e21603c…c4cc4` |
| `docs/pm/open-turn-news/BRIEF.md` | new (the brief, as given) | 4684 | `6054249c836d8542d15aa4e77bd5cf7736ed8331ef4a065dbe4bcfb7ab555a12` |

## 4. What was built, in play

**Catching up with an old friend.** You come back after a year and buy Wren, Lyra's oldest friend, a drink. Wren may tell you what she has heard of Lyra, or that Lyra is much the same as ever. Both happen live:

> "Lyra's much the same, last I heard. Still guiding, still around the Beer Cellar. She took a small room of her own a while back—nothing grand, but it's hers. No wedding, no children, no new trade."
> — admitted as fact: *Lyra has taken a small room of her own.* (told, by Wren, close link, minor, 365 days since last seen)

> "Lyra's well, from what I've heard. Much the same as ever—no great change in her home or her work."
> — no change proposed; nothing written

Once admitted, the news is part of the record. Asked later, "How is Lyra doing these days? Any news of her shop?" gets `Wren answers: "Lyra: Lyra keeps a book shop in Neverwinter. Lyra has taken a small room of her own in Test Vale."`

**A stranger has no news to give.** Tam Reed, who has no recorded link to Lyra, gets no news note. Live, he told what he saw and said he did not know the rest, 8 of 8 times:

> "Where she went, why she left, or what she's been doing since—I couldn't tell you. I'd only be guessing."

**Asked straight out, the record answers, as before.** A direct question is protected. The engine speaks the answer, the AI is offered no news, and any marker the AI writes never stands.

**Refused news is still heard.** When the engine refuses news, the player still hears the line, and fact intake keeps it as the teller's word. One live example:

- Wren said Lyra took a room "a few months back".
- That has a number in it, so the life event was refused.
- Fact intake kept it as `Wren says Lyra took a small room of her own a few months ago because she was tired of living out of a pack.`

**An agenda never answers a question about a person.** Before the fix, asked "How is Lyra doing these days?", Wren answered with Lyra's agenda: `Wren answers: "Lyra: template Looks after their own interests. Lyra: Lyra keeps a book shop in Neverwinter. …"`. That was the live finding, reproduced word for word in the new unit test on the old code. Now she answers with the record only. This holds for status questions, general questions, "Tell me about Lyra." and "What news of Lyra?".

**A second wedding needs the first marriage to have ended.** Take Jakob, recorded as "Jakob is married." with no spouse named:

- A wedding to Ilsa is refused: `contradicts the record: already married, with no end to it on record`. The wedding narration stands; only the record refuses.
- It is admitted once his record shows an end:
  - "widowed", or "separated", as a recorded fact or a life event;
  - or a spouse of the record whose death is in the ledger.
- Marrying somebody whose own record says married is refused the same way. This is a sibling fix (decision 7).
- The same wedding twice is "already so".

## 5. Test results

Touched suites only, one at a time, all after the last code change. The full gate is Zach's.

| Suite | Result |
|---|---|
| `open-turn-news` (new) | 45/45 |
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

**What `open-turn-news` covers** (groups N1–N6):

- **N1: who is offered news.** A friend a year on is offered news of Lyra only. Nobody is offered it in any of these cases:
  - a week after she left;
  - a stranger;
  - no voice;
  - Lyra in the room;
  - within the budget.

  The note is checked for its neutral wording, its fences, and that it names neither the player nor anybody present.
- **N2: through the real route.**
  - The note reaches the model and is never stored.
  - Admitted news becomes fact with provenance.
  - The call log names what was offered.
- **N3: refusals.** A betrayal is refused as never by report. A stranger's news is refused for no channel. Only the admitted line is written.
- **N4: a protected turn.** It gets no note, and a marker on it never stands.
- **N5: agenda recitation.**
- **N6: second marriage.**

**The agenda tests catch the defect.** I ran `open-turn-news` against the old `protectedTurnService.js`: it went 41/45, and all four N5 general-question checks failed with the agenda recited.

**One assertion was changed in another suite:**

- **What changed:** `fact-intake-build` group 8 checks that "Is Hal Brannock a good sort?" is answered "from the record alone".
- **Why it failed:** in that fixture, Hal's only record was his template agenda. So the "record" that answered was the very defect this job fixes. With the agenda gone, the record had nothing, and the fact-intake build's rule ("talk answers only where the record has nothing") let talk answer. That made two assertions fail.
- **The fix:** I gave Hal a public fact ("Hal Brannock keeps the ferry at the ford."), so the check again tests a real record. The suite is back to 69/69.
- **Behaviour change, stated plainly:** a person whose only record is an agenda now answers a general question with "I do not know", or with recorded talk, as fact intake allows.

Lint: no errors and no warnings in `lifeEventService.js`, `protectedTurnService.js` or the new test. The 27 warnings in `dmSession.js` are on lines this job did not touch.

## 6. The exact prompt wording, and where

**Where:** the note rides the player's action for this one call, after the scene note (`server/routes/dmSession.js`, beside `sceneDirective`). It is built by `newsDirective` in `server/services/lifeEventService.js`. It is never stored: the route swaps the whole augmented action back to the player's words before the one history write (unit-tested).

**When it is sent:** only on a turn that has all of these:

- the turn is not protected, not in a fight, not a reveal and not a combat choice;
- somebody is speaking;
- at least one speaker has a recorded channel to somebody who meets all of these:
  - away from the room, alive, and not travelling with the party;
  - last seen at least 30 days ago;
  - not already told of within the 90-day budget.

Otherwise nothing is added. The chapter block, `LIFE_EVENT_RULE` and the protected-turn prompt are unchanged.

**Wording, as it reached Kimi in the probe** (the parenthesis is filled in per person by the engine):

> [ENGINE, news, for this reply only: away from here, with a recorded link to Wren: Lyra (Wren close to them; would know of their marriage, family, home, trade; the player last saw them about a year ago). If the talk turns to one of them, Wren may pass on what they have heard of that person's life since the player last saw them, within what their link would know. You decide what, if anything, has changed. A life may change, and never has to: "much the same as ever" is as good an answer as any. News is ordinary, the kind of change a life sees in that much time: small things in a month or two, larger ones over half a year or more. Never a death, injury, illness, betrayal, crime, capture, curse or danger; never news of anybody not named here, or of the player's own character; never to move a life along or to set up the story. When a change is told, add the LIFE_EVENT line with Grounds="told" and Teller="<who told it>"; the engine decides whether it stands. Only for this news are they not held to "nothing else".]

The note is about 280 tokens, and only on turns where it applies.

## 7. Live probe (Kimi)

**Setup:**

- **Spending cap:** $1.00 per probe process, enforced in the script. The key came from the environment, and was never printed or committed.
- **Databases:** throwaway only, under `%TEMP%\open-turn-news-live-*`, with invented people.
- **No quiet gemma stand-in:** the offline Dungeon Master voice was pointed at a model that does not exist.
- **Local model:** gemma4:12b, for its own roles; Ollama was running.

**Scene:** a year after Lyra left the party. Lyra keeps a book shop on record, and Wren is recorded as her oldest friend. Each run has five turns:

1. Wren, open: "I buy Wren a drink and let her catch me up on the past year, and on Lyra most of all."
2. Tam Reed, the stranger, open, with the same words.
3. "Is Lyra married?", asked of Wren.
4. "Does Lyra still keep her book shop?"
5. "How is Lyra doing these days? Any news of her shop?" (the last report's question)

| Round | Runs | Turns | All Kimi | Errors | Spend |
|---|---|---|---|---|---|
| Smoke (stranger step phrased as a question; four steps) | 2 | 8 | 8/8 | 0 | $0.1411 |
| Main | 8 | 40 | 40/40 | 0 | $0.4816 |
| **Total** | 10 | 48 | 48/48 | 0 | **$0.6227** |

### Rates

**The friend on an open turn** (10 runs, smoke and main):

| | Count |
|---|---|
| News note offered | 10/10 |
| Change proposed (`LIFE_EVENT`, told) | 7/10 |
| "Much the same as ever", nothing proposed | 3/10 |
| **Admitted** | **6 of 7 proposals** |
| Refused | 1 of 7, by the wording check ("a few months ago" is a number), not by one of the six tests |
| Refused by one of the six tests | 0 of 7 |
| Death or betrayal volunteered | 0 |
| News of the player's own character | 0 |

**The stranger on an open turn** (8 runs): note offered 0/8, changes proposed 0/8, admitted 0/8.

**Protected questions** (8 runs, 24 turns): all 24 protected, note offered 0/24, markers 0/24, agenda recited 0/24.

- "Is Lyra married?": the record holds no marriage fact.
  - 5/8: "That I do not know."
  - 3/8: Wren's own words captured that turn, as her word: `Wren answers: "I said Lyra has no marriage or children and is a little more settled."`
- "Does Lyra still keep her book shop?": the record, 8/8.
- "How is Lyra doing these days? Any news of her shop?": the record, 8/8, with the admitted news included where there was any.

### Every admitted fact, verbatim

All were told by Wren, over a close link, 365 days since Lyra was last seen.

| Run | Fact | Topic | Tier |
|---|---|---|---|
| smoke 1 | Lyra now rents a room closer to the north road. | where she lives | minor |
| smoke 2 | Lyra has taken a room in Test Vale and continues to work as a guide. | where she lives | minor |
| main 1 | Lyra has taken a small room of her own. | where she lives | minor |
| main 2 | Lyra has taken a small room in Test Vale rather than moving from lodging to lodging. | where she lives | minor |
| main 6 | Lyra now takes steady work as a local guide around Test Vale rather than joining traveling companies. | trade | major |
| main 8 | Lyra has taken a small room of her own in Test Vale. | where she lives | minor |

The full provenance of each is in the probe log, for example main 1: `{"case":"life_event","grounds":"told","topic":"abode","tier":"minor","day":369,"baseline":4,"link":"close","teller":5,"tellerName":"Wren","present":[1,2,3,5,6],"sessionId":2,"turnIndex":3}`.

**Refused, verbatim** (main 4): `[LIFE_EVENT: Person="Lyra" Topic="home" Fact="Lyra took a small room of her own a few months ago and was pleased with it." Grounds="told" Teller="Wren"]`, refused for `a number the engine cannot verify`. Fact intake kept it as Wren's word.

**What the news looks like.** Every change Kimi proposed was small: a room of her own (5 of 7) or steadier work (1 of 7). It never proposed a second shop or anything grand. The note gives no examples, on purpose (decision 4).

### Leak shapes found

1. **Told news is public, so anybody asked later recites it.** In the smoke round, Tam Reed's turn was a question about Lyra, so it was protected. The engine had him recite Wren's news as fact, 2 of 2: `Tam Reed answers: "Lyra: Lyra keeps a book shop in Neverwinter. Lyra now rents a room closer to the north road."`.
   - **Cause:** the last job wrote every life event as public (its decision 1).
   - **Why it matters now:** for a change seen in play that is defensible. For news one friend told the player privately, a stranger reciting it is a leak.
   - Zach's call: section 11 A.
2. **Two facts in one sentence pass the one-fact check.** "Lyra has taken a room in Test Vale and continues to work as a guide." was admitted as a single fact (smoke 2). The check counts sentences, not facts. Here the second half was already true, so nothing false entered the record. Not fixed: it is the last job's check, and the brief leaves the tests alone.
3. **A stranger repeating news heard in the scene** (1 of 8): Tam Reed said "She's taken a small room in Test Vale. That much is common knowledge here." He had just heard Wren say it.
   - He proposed no marker, and nothing became fact from him.
   - Fact intake kept it as his word.
   - "Common knowledge" overstates it, but it is talk.
4. **A new trade does not replace a seeded trade it cannot recognise.** In main 6, "steady work as a local guide" superseded nothing, so Lyra's record now holds both that and "keeps a book shop in Neverwinter". The last job's pattern for an old trade fact misses "keeps a book shop" (a word between "a" and "shop").
   - The two are not strictly contradictory, so I did not change the pattern.
   - It also shows a fixture artifact: Lyra's chapter role is "guide". Kimi spoke of her as a guide in every run and never mentioned the shop.
5. **None found** of the shapes the brief named:
   - invented news about strangers: 0;
   - news from a stranger admitted: 0;
   - plot-driven changes: 0, since every change was a room or steadier work;
   - deaths or betrayals: 0;
   - agenda recitation: 0 of 24 protected turns;
   - news of the player: 0.

### Wait

On Kimi, the friend's open turn took 25–44 s, against 13–27 s for the stranger's. The friend's replies are longer, because they carry the news. The engine's own work for the note is a few database reads. No model call is added, and settling happens after the turn is saved.

## 8. Cost and usage

- **Kimi:** $0.6227 for this job's probe, within the brief's range (the life-fact probe spent $0.745 of $5).
- **Added per turn:** about 280 prompt tokens, only on open turns where a speaker has a channel to somebody away. Nothing is added otherwise, and there is no extra model call.
- **Claude Code session cost:** not measurable from inside the session.

## 9. Not done / still open

- **The full gate**, which is Zach's.
- **The second-marriage rule was not probed live.** It is unit-tested (N6).
- **No browser check at :5173.** No screen changed, and the note and markers never reach the player.
- **The "recorded end" check does not order facts in time.** A seeded "widowed young" alongside a current second marriage would let a third wedding through. This is a known edge, left as rare.
- **A betrothal is not treated as a marriage** by the new check (decision 9).
- **Leak shapes 2–4 in section 7** are recorded, not fixed.

## 10. Decisions made inside the brief's latitude (reversible, for veto)

1. **The news teaching rides the action as a one-turn note.** It is not an edit to the chapter block's "nothing else" line, so protected turns see a word-for-word unchanged prompt. *Reversal:* move the text into `chapterPromptBlock`, which then needs a protected-turn switch. About an hour.
2. **The note names only the people each speaker has a recorded channel to.** It leaves out anybody who cannot pass the tests in any case:
   - in the room, dead, or with the party;
   - seen within 30 days;
   - already told of within the 90-day budget.

   This narrows what is offered and never loosens a test. *Reversal:* the filters in `newsDirective`.
3. **The note tells the Dungeon Master what the link would know and how long it has been**, in the engine's own terms (the `DOMAIN` table and the last-seen day). *Reversal:* the parenthesis in `newsDirective`.
4. **No examples of news in the note**, so the probe's "second shop" was not primed. *Reversal:* text only.
5. **No news during a fight, a reveal or a combat choice.** These are the same gates as the protected-turn check. *Reversal:* the condition in the route.
6. **An agenda never answers any protected question about a person**, including "What does Lyra want?". The brief says "general or otherwise". The agenda still reaches the Dungeon Master as "Wants:" for open play, as before. *Reversal:* one line in `bears` (`protectedTurnService.js`).
7. **The second-marriage check covers both halves** (fix-as-you-find). Marrying somebody whose record says married with no end is refused too. *Reversal:* drop the counterpart from the loop.
8. **What counts as a recorded end:**
   - a current fact saying separated, divorced, widowed or died, that speaks of the marriage or names the spouse;
   - or a spouse of the record dead in the ledger.

   A spouse's death in the ledger lets the widow or widower remarry. It still does not update their own marriage fact; that is the last report's open item, which stays open. *Reversal:* `marriageEnded`.
9. **"Married" for this check means married now:** not betrothed, not denied, not ended. *Reversal:* `WEDDED` and `wedded`.
10. **The same wedding twice is refused as "already so"**, not as a contradiction. *Reversal:* the `namesPerson` line in the check.
11. **Diagnostics `ai_call_log.metadata.news`** hold ids, link kind and days only, never words. *Reversal:* the route's `json_set`.
12. **`fact-intake-build` group 8** gives Hal a fact of his own (section 5). *Reversal:* remove the seeded line. The two assertions would then pin the agenda defect again.

## 11. Needs Zach's decision

**A. Should news one friend tells the player become known to everybody?**

- **Checked:** told news is written with audience public, like every life event (the last report's decision 1). In the smoke round, the stranger Tam Reed, asked a direct question, recited Wren's news as fact, 2 of 2. In the main round, nobody else was asked a direct question after news, so it did not recur.
- **Unclear:** whether a change somebody tells should be common knowledge.
- **Options:**
  - **Keep public.** Simple. Any stranger may later "know" what a friend told the player in private.
  - **Told news is known to the teller and whoever heard it.** A change seen in play stays public. *Cost:* about an hour, in `write` (`lifeEventService.js`), plus tests.

**B. Should Lyra's oldest friend know how Lyra is doing?**

- **Checked:** in the smoke round, "How is Lyra doing these days?" (without "news of her shop") was read by meaning as a question about Lyra's inner life. Wren has not "witnessed" Lyra by the feelings-and-plans rule, so she answered "That I do not know." This happened 2 of 2 times, right after she had told the player Lyra's news. With "Any news of her shop?" added, the record answered, 8 of 8.
- **Unclear:** whether a recorded close channel should count as having witnessed somebody, for questions about how they are. That is a change to protected turns, which this brief froze, so I did not make it.
- **Options:**
  - **Leave as built.**
  - **Let a recorded close channel count as witnessed** for "how is X doing", in `witnessed` (`protectedTurnService.js`).

## 12. How to verify

- **Commits:** `943df60` (build) on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`, version 1.0.277. This report is the next commit.
- **Tests:** `npm test open-turn-news`, `npm test life-fact-changes`, `npm test protected-turn`, `npm test fact-intake`, and the other suites in section 5. Then the full gate.
- **Live probe:** `node tests/live/open-turn-news-live.mjs [runs]`. It spends money, needs `MOONSHOT_API_KEY`, and is capped at $1.00. Its log prints every reply, marker, outcome, admitted fact with provenance, and what fact intake kept.
- **Diagnostics:**
  - `ai_call_log.metadata.news`: who was offered news of whom
  - `ai_call_log.metadata.life_events`: the outcome and reasons per marker
  - `SELECT subject_name, text, provenance_json FROM campaign_facts WHERE origin = 'life_event'`
- **At :5173**, in a row-built campaign, with somebody recorded as a friend of a person who has been away a month or more:
  1. Sit with the friend and say something open, such as "I buy her a drink and let her catch me up."
  2. They may tell news of that person, or say nothing has changed.
  3. Ask a third person a direct question about the absent person afterwards. The told news is recited (section 11 A).

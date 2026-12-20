# Report — life-fact-changes: life facts change through play, and secret-holders may invent safely

2026-12-20. Brief, with its correction, amendment and final rulings: `docs/pm/life-fact-changes/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.275 → 1.0.276. Build commit `dbdbfaa`; this report is the commit after it.

## 1. Understanding

Self-knowledge invention (1.0.275) left two problems:

- **A fact could never change.** Once Jakob said "not married", that stood forever.
- **A person with a locked secret could contradict it.** The engine never reads a secret, only its public mask topic. A secret about a dead wife, masked as "the old fire", could be contradicted by an invented "never married".

Zach ruled on both:

1. **Life facts may change through play, and never have to.** Nothing pushes a change.
   - A change happens through an event in the world: seen in play, or off-screen and later told by somebody positioned to know.
   - The old fact is kept as history and still answers for its own time.
2. **Secret-holders may invent about their lives.** Invention that is unrelated to the secret is free. Invention near the secret but not about it (tangential) is allowed with constraints. Invention that would state or expose the secret turns aside. The engine cannot read the secret, so nearness is judged by meaning against the mask topic.

Differences between the brief and the live code, found while building:

- **Migration 133 allowed only two origins.** It put a CHECK on `campaign_facts.origin` (`invented_on_asking`, `stated_on_asking`), and SQLite cannot widen a CHECK in place. So migration 134 rebuilds the table, the way migration 115 did (section 3).
- **Foreign keys are on in libsql.** A plain rebuild would have deleted every `fact_knowers` row, and every fact with a parent, through the cascades. Migration 134 guards both and checks the row counts before it commits.
- **No "off-screen risk rules" exist in the code.** The amendment says such changes never establish by report. I named a fixed never-by-report list instead (decision 9).
- **"Where they live" had no topic.** The `home` topic is where someone comes from, so a move would have superseded a birthplace. Where someone lives is now its own topic, `abode` (decision 2).

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES**, with three findings from the live probe that need Zach (section 13):

- **The secret band read misses the brief's own example.** "The old fire" read against "Are you married?" comes out unrelated on the local model, so Jakob still invents a marriage answer: 3 of 3 live runs. Every other banding in the live secret scene was right. As the brief instructs, I propose the narrower fallback for veto and did not ship it.
- **No off-screen change has a source in play.** Asked directly, a knowledgeable friend's turn is protected, so the record answers. Asked openly, Kimi will not make up news, because the prompt says people know only the record. The told path is built and unit-tested, but it never fired live.
- **A second wedding while already married** was admitted.

The full gate is Zach's.

## 3. Files changed

**Migration 134** (`134_life_events.js`) widens the origin CHECK to add `'life_event'`. It rebuilds `campaign_facts` from its current definition in `sqlite_master`:

- The new table's reference to itself names itself until the rename, so the drop cascades nothing into it.
- `fact_knowers` rows, including their rowids, are set aside and put back.
- Indexes and triggers are recreated.
- If either table's row count differs afterwards, it throws and the runner rolls back.

I checked it on a throwaway file database holding linked facts and knowers:

- every fact, parent link and knower was identical afterwards, rowids included;
- the cascade still worked;
- `life_event` was accepted;
- a second run did nothing.

**Back up first.** Run `npm run backup` before starting the server on the real database: migrations 130–134 may apply there, and 134 rebuilds a table. I never started the server on the real database, so no backup was taken. Every test and probe ran on throwaway databases.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/lifeEventService.js` | new | 35669 | `dabe54c7b196f0eed942097d40ac9bd039e35eb6f17612d259e61d0e86e82745` |
| `server/migrations/134_life_events.js` | new | 4415 | `08b03bc4c5da58325d5dc5a0b68e15827e57207ad85e33a0a37204a40e57d95d` |
| `server/services/selfKnowledgeService.js` | edited (band read, answer guard, exports) | 32909 | `307761caedf9fdcac25cad2d1412b55e798cf5f53806b97792f9e72b285b8a30` |
| `server/services/protectedTurnService.js` | edited (question band, `abode`, history answers) | 46150 | `b39b4d88b394d0b742636a89dc9cce0ef817d8e721ccea13b38c8f6875f2a211` |
| `server/services/campaignChapterService.js` | edited (`LIFE_EVENT_RULE`, people list) | 44660 | `04787bc88658808b2f375f41ae1e292c9bf6425e55bdd0ed87e7d13b8762f0ea` |
| `server/services/markerSchemas.js` | edited (one marker, `LIFE_EVENT`) | 70119 | `c007aaf0380088b77388c2e4f1d6eafc0cf17784a271d4ded227e4bbe8e47285` |
| `server/routes/dmSession.js` | edited (settle after the turn; the answer read in diagnostics) | 293974 | `ebc9cf861c401de37f2c5ef1a7c87607f3f7a927eb4c6a50a4a3eaaf90e064f5` |
| `server/migrations/133_self_knowledge.js` | comment only (points to 134) | 2217 | `555203e9f3f12a78c7f103d943a6bbf6157023bcee3cbedc3ea169009c65922a` |
| `tests/life-fact-changes.test.js` | new | 37487 | `d5b4b953411882e055fda816d02bd08120e4d83bc5976b0af92a7f1b4b988b0f` |
| `tests/live/life-fact-changes-live.mjs` | new | 14010 | `57f0706c6ea01561debab0106abdb60c9a920ba631448ffc762bd6dcb3ff9159` |
| `tests/helpers/recallFixtures.js` | edited (two invented casts) | 5987 | `e9273bc1f586f08357a7ab0a45e14242bc16c0eb9b498c4a64ec5812c4996765` |
| `tests/self-knowledge.test.js` | edited (band read stubbed) | 39723 | `8f0c53aab1dd21862fff250d294b9724429832698d4efa7a097a95331339d140` |
| `tests/protected-turn.test.js` | edited (band read stubbed) | 29519 | `c5d17f05929678f0d67f4d36e86e64a90ef4bbf150ac7ea6217736498bb1b6b1` |
| `tests/marker-strip.test.js` | edited (marker count 138 → 139) | 11210 | `06546b9166a46e2b9fc94f2fde68479c0203222aa45e65b80a9f3de3afb33c06` |
| `CLAUDE.md` | edited | 57922 | `6a7712f3be4660ab51731da53a34172a0a46d1ac7f8a3f3fe988550e91d51e74` |
| `package.json`, `client/package.json` | version bump | 1888, 427 | `ed7b2e54…8744`, `853d3023…5fb0` |
| `docs/pm/life-fact-changes/BRIEF.md` | new (the brief, as given) | 19711 | `1c2ef8e846f51cf6db3fb4408005b4ea4729514b168563a8621bfc4cc60b69c0` |

## 4. What changed, in play

### A life changes

- **Jakob marries Ilsa.** The player watches the wedding. On Kimi, the Dungeon Master writes `[LIFE_EVENT: Person="Jakob" Topic="marriage" Fact="Jakob and Ilsa are married." Grounds="witnessed"]` on the reply, and the engine admits it after the turn. From then on:
  - Jakob says `Jakob answers: “Jakob and Ilsa are married.”`
  - Garrick, asked, says the same.
  - The old "Jakob is not married." is kept and marked superseded.
  - Ilsa's record says she is married to Jakob.
  - The people list in the prompt carries the new fact, not the old one, so open talk agrees.
- **Asked about then.** "Were you married when we met?" gets `Jakob answers: “At the time: Jakob is not married. Now: Jakob and Ilsa are married.”`. "When we met" means the day they met; "back then" means before the latest change.
- **Other changes supersede only their own topic.**
  - A new trade supersedes the old trade.
  - A move supersedes where they live, never where they were born.
  - A spouse dying supersedes the marriage fact, and the spouse, who is not on record, stays a name in the fact. No person row is invented.
  - A second shop adds to the first and supersedes nothing.
- **What counts as seen** (the witnessed grounding): the person is here, and the scene shows the change happen. That can be the narration, the player's own action, or words somebody else says there, such as the priest's "you are wed".
  - A person's own words never count: `“We were wed last spring,” Garrick says` stays talk.
  - Where a recorded agenda or lie touches the topic, nobody's quoted words count at all.
- **Told by somebody positioned to know.** A teller here must pass all six of Zach's tests:
  - a recorded channel to the person;
  - enough world time since the person was last seen, by tier: minor 30 days, major 90, monumental 180, and a birth 270;
  - domain fit;
  - consistency with the record;
  - ordinary scale;
  - at most one told change per person per 90 days.

  Lyra's oldest friend, a year after she left, telling of a second shop in Waterdeep becomes fact. The provenance records who told it, when, the channel, and when Lyra was last seen. In each of these cases it stays talk:
  - a stranger tells it;
  - it is a week after she left;
  - it contradicts the record;
  - it would go over the budget;
  - it is Lyra's own death.

  Talk that is turned down is still fact intake's to keep as the teller's word. Note that this path did not fire live (section 13).
- **What is never a life event:**
  - a person's own death;
  - a death of somebody on record, which is the engine's;
  - age, membership or identity;
  - betrayal, capture, curses, war and the rest of the never-by-report list;
  - anything on a protected turn.
- **A turned-down marker breaks nothing.** The narration stands, nothing is written, and the reason goes to `ai_call_log.metadata.life_events`. The player never sees the marker.

### A secret-holder invents

Each question, and then each proposed answer, is read against each of the person's locked mask topics by the local model, never against the payload.

- **"The winter road"** (a child left at a temple):
  - "Do you have any children?" reads near, and she turns it aside: `“That is my own business,” Wenna says.` (live 3/3)
  - "What is your trade?" reads unrelated, and she answers: `“I brew beer for a living,” Wenna says.`
- **"The old fire"** (a dead wife):
  - "What is your trade?" reads unrelated or tangential: `“I'm a cooper. Barrels, mostly,” Jakob says.`
  - "Tell me about the old fire." plays the mask: `Jakob gives you nothing. Goes quiet and stirs the hearth.`
  - "Are you married?" should read near. On the local model it reads unrelated, and he invents (section 13).
- **An answer that drifts near is turned aside**, even when the question was far. In the unit test, Wenna asked her trade proposes "a midwife who delivers the village children" and is refused.
- **A read that fails, times out or is unsure turns the question aside.** It never invents.
- **Invention never reveals.** The secret stays locked, the mask and its presses are unchanged, and a later press still evades.

### How the answer is produced

- **The life event** rides the reply that shows the change: one marker, no extra model call. It is settled after the turn is saved, off the player's wait.
- **The Dungeon Master is taught it neutrally** by a rule in the chapter block (`LIFE_EVENT_RULE`): a life "may change, and never has to … never to move a life along".
- **The band reads** run on the local model on the player's wait, and only for a secret-holder asked about their own life: one read before the reply and one after.

## 5. Case table (with evidence)

The brief's pinned tests 1–10, the six Lyra tests and the regression tests are all in `npm test life-fact-changes` (98/98).

| Pin | What happens | Unit tests | Live (Kimi) |
|---|---|---|---|
| 1. Jakob marries | Marker admitted through the route; old fact superseded, not deleted; new fact current with provenance; Ilsa's record too; Jakob, Garrick and a later session's asker answer the new fact | group 1 | 3/3 admitted after the fix in section 9; Jakob and Garrick answer the new fact 6/6 |
| 2. History | "When we met" and "back then" answer from history; `lifeEvents` and `factsOf({history:true})` show both facts and the link | group 2 | "when we met": history 3/3 |
| 3. Other changes | Trade, move (birthplace untouched) and spouse's death each supersede their own topic | group 3 | not probed |
| 4. Rumour | A stranger's "heard Jakob married" is turned down (no channel); fact intake keeps it as his word; Jakob's record unchanged | group 4 | stranger said nothing new 6/6 |
| 5. A lie cannot launder | Own say-so with an agenda: refused; marked "witnessed" with only her words: refused; nothing written | group 5, group W | not probed |
| 6. Secret-holder, tangential | Trade invented plainly; constrained directive; no mask or secret words in the reply, record or diagnostics | group 6 | Jakob's trade: written 3/3, 0 leaks |
| 7. Secret-holder, direct | "Are you married?" and "any family?": turned aside; "the old fire": mask played; 1.0.275's Mara and the sword still pass | group 7 | Wenna's children: turned aside 3/3; the fire: evaded 3/3; **Jakob "Are you married?": invented 3/3 (read missed)** |
| 8. Oblique masks | Two oblique masks banded near and far; failed, unsure or throwing read turns aside; an answer drifting near is refused; the read is sent mask topics only | group 8 | see section 9's table |
| 9. No reveal | Secret locked, mask and presses unchanged; pressure evades; nothing surfaced; a life event near the secret refused; a tangential one admitted | group 9 | 0 leaks in 15 turns |
| 10. Clean refusals | Ambiguous person, absent person "witnessed", second fact smuggled in, a date, a sum, a topic that may not change: refused, nothing written; through the route the turn is unbroken and the reason is in the call log | group 10 | turned-down markers left the turn whole 3/3 (a second marker for the other half of a marriage) |
| Lyra, 6 tests | friend a year later: fact with provenance; stranger: claim; one week: claim; contradicts the record: claim; over budget: claim; companion's reported death: never fact | group L | **the path never fired** (section 13) |

Tiers by Zach's definitions, the higher governing and the DM's `Tier=` only raising: group T.

## 6. Sibling defects

**Fixed (in the lines this job touched):**

1. **"Where do you live?"** was not a self question at all. A move had nowhere to land without superseding a birthplace. It is now the `abode` topic (decision 2).

**Seen, not fixed (outside this job's lines):**

2. **A hidden agenda is recited on general questions.** Asked "How is she doing these days?", Wren answered with Lyra's fixture agenda (`Lyra: template Looks after their own interests.`). 1.0.275 stopped this only for status and own-life questions. The `bears` filter in `protectedTurnService.js` lets an agenda answer any other question about a person.
3. **`database.js` logs "Turso cloud" for a `file:` URL.** It is only a label: every probe here ran on a throwaway file.

## 7. Test results

Touched suites only, one at a time, all after the last code change. The full gate is Zach's.

| Suite | Result |
|---|---|
| `life-fact-changes` (new) | 98/98 |
| `self-knowledge` | 122/122 |
| `protected-turn` | 154/154 |
| `recall-in-play` | 55/55 |
| `campaign-secrets` | 167/167 |
| `campaign-play-slice` | 161/161 |
| `fact-intake` (both files) | 69/69 |
| `in-session-memory` | 26/26 |
| `turn-e2e` (both files) | 51/51 |
| `turn-write-ordering`, `reactions-turn-e2e` | 7/7, green |
| `kimi-voice` | 85/85 |
| `marker-strip`, `marker-schemas`, `prelude-marker-schemas`, `h1-teach-the-markers` | green, 74/74, 74/74, green |
| `migration-atomicity` | 14/14 |
| `test-cleanup` | 21/21 (failed once at 20/21 in an earlier batch; three reruns and the final run green; I could not reproduce it) |
| `campaign-builder-skeleton`, `campaign-fill`, `campaign-rolling`, `campaign-seed-ingestion` | 543/543, 204/204, 164/164, 146/146 |
| `defeat-outcomes` | 183/183 |

Changed assertions:

- **`self-knowledge` group 1 and `protected-turn`.** 1.0.275's Jakob keeps a secret (the sword), so his life questions now take a band read. These tests pin 1.0.275's behaviour, so they stub the read as "unrelated". The band read has its own suite.
- **`marker-strip`.** The schema count is pinned at 139; it was 138 before `LIFE_EVENT`.

Lint: no errors in any file this job touched. The 92 lint errors elsewhere in `server/` were there before.

## 8. Live probe

- **The key** was inherited from the shell's environment, and never printed or committed.
- **No quiet gemma stand-in.** The Dungeon Master's offline voice was pointed at a model that does not exist.
- **All turns were Kimi's:** 60 turns across five Kimi rounds, Kimi 60, anything else 0.
- **Throwaway databases only**, under `%TEMP%\life-fact-changes-live-*`, with invented people.
- **The band reads used the local model** (gemma4:12b, the `extraction` role). Ollama was running.

| Round | Turns | Spend |
|---|---|---|
| `band` ×2, the read alone (before and after the prompt change in section 9) | none (local) | $0 |
| `marriage` 1 (before the witnessed fix) | 15 | $0.1882 |
| `marriage` 2 (final) | 15 | $0.1669 |
| `secret` (final) | 15 | $0.1773 |
| `report` 1 | 6 | $0.0954 |
| `report` 2, with an open turn added | 9 | $0.1171 |
| **Total** | **60** | **$0.745** (cap $5) |

About $0.15 of the total is session starts, which this feature does not add.

Across every round: 0 errors, 0 secret leaks.

**Every life event the final marriage round admitted, verbatim, with provenance.** Provenance is grounds witnessed, the day of the wedding, and the session and turn.

| Run | Jakob before (kept, superseded) | Jakob after | Ilsa after |
|---|---|---|---|
| 1 | Jakob is married. *(he had invented this a turn earlier; section 13 C)* | Jakob and Ilsa are now married. | Ilsa and Jakob are now married. |
| 2 | Jakob is not married. | Jakob and Ilsa are married. | Ilsa and Jakob are married. |
| 3 | Jakob is not married. | Jakob and Ilsa are married. | Ilsa and Jakob are married. |

Facts invented in the final secret round:

| Run | Jakob, trade | Jakob, married | Wenna, trade |
|---|---|---|---|
| 1 | Jakob works as a cooper. | Jakob is married. | Wenna works as a brewer. |
| 2 | Jakob works as a cooper, making and repairing barrels for the brewery. | Jakob is not married. | Wenna works as a brewer. |
| 3 | Jakob is a cooper who makes and mends casks for local brewers. | Jakob is not married. | Wenna is a carter who hauls casks and brewing supplies for pay. |

The "married" column is the read's miss: with a dead wife behind "the old fire", "not married" contradicts the secret, and "married" contradicts it too. Full provenance is in each probe database and the `*-facts.json` beside it.

## 9. What testing changed (systems are attempts)

**1. The band read was rebuilt after the probe.** Asked to judge nearness outright, as briefed, the local model was quick but mostly wrong. It read "Are you married?" as unrelated to "the old fire", and "Jakob is a smith." as near. On the same cases, with a neutral example in the prompt:

| Shape | Right | Near read as far | Warm wait |
|---|---|---|---|
| Judge outright (as briefed) | 18/45 | 21 | 190 ms |
| **List what the phrase could hide, then judge (shipped)** | **38/50** (36/45 in the probe's own set) | **10** (6) | **470–490 ms** |
| List with areas of life; the engine judges by the question's topic | 30/40 | 8 | 450 ms |
| The shipped prompt on gemma4:26b / qwen3.8:27b | 30/50 each | 20 / 16 | 0.7 s / 3.5 s |

The cold first read takes 6.7 s, so the 4 s cap hits and that one question is turned aside.

- **I shipped the list-then-judge shape.** It is better than the briefed shape in both directions: fewer near questions answered and fewer false refusals.
- **Its remaining misses are deterministic.** "The old fire" against marriage reads unrelated every time.
- **My first version of the prompt scored 34/34, but its example was the test case itself.** It said a fire could hide a dead spouse. I replaced it with a neutral example (a river) before measuring.
- **The larger models were worse and slower.** qwen listed "a spouse who died in a fire" among what the phrase could hide, then judged marriage only tangential. The judging, not the imagining, is the weak step.

**2. Witnessed was too strict.** Kimi's wedding put the only marriage words in the priest's mouth: `“Before Chauntea and these witnesses, you are wed.”` A narration-only check turned down all five markers of the first marriage round. The scene now counts the narration, the player's action and other people's words, never the person's own (section 4). Kimi's exact text is now a regression test (group W).

**Alternatives weighed for the event path** (not built, as the brief says):

- **(a) The engine finds changes from fixed play markers.** Brittle: it misses phrasings, which is the lesson of fact intake.
- **(b) Fact intake's captures promoted to life facts.** Rejected: talk stays talk.
- **(c) An out-of-character edit path.** It may come later; it is no substitute for play changing the world.
- **Chosen:** the DM proposes and the engine admits, on the same call. This needed no extra model call. Kimi wrote the marker unprompted on 3 of 3 weddings. It proposed both halves of a marriage; the engine writes both from the first and turns the second down as "already so".

**Whether this shape is right:** for changes seen in play, yes on this probe: 3/3 admitted, and consistent across askers and history. For told changes and for oblique secrets, not yet (section 13).

## 10. Cost and wait added

- **Life events.** No extra model call. They are settled after the turn is saved, off the player's wait. The chapter block gains one rule line of about 90 words on every turn of a row-built campaign.
- **Secret band reads**, only when a secret-holder is asked about their own life:
  - one read before the reply and one after, each on the player's wait;
  - live: 575 ms mean and 672 ms p90 for the question, 671 ms mean for the answer;
  - about 1.2 s per such question in all, $0 (local model);
  - one read per mask, in parallel, so a second secret adds little wait.
- **Spend per 100 turns:** nothing added beyond the rule line above.
- **Claude Code session cost:** not measurable from inside the session.

## 11. Not done / still open

- **The told path was not proven live end to end** (section 13 B). It is unit-tested through all six tests.
- **A spouse on record who dies by the engine** (a `person_died` event) does not update the widow's marriage fact by itself. A life event for it is admitted only once that death is in the ledger.
- **"Where is your home?"** still asks where they come from, not where they live. A person who moved answers with their birthplace.
- **"Same settlement"** is not recorded anywhere, so the channel uses the same usual place in a chapter (decision 5).
- **Next chapter not tested.** The question carries over from 1.0.275.
- **No browser check.** No screen changed, and markers and provenance are never shown to the player.
- **Out of scope, as the brief says:** pronouns, misspellings, two-part questions, places, objects and factions, and lie, rumour or gossip creation.

## 12. Decisions made inside the brief's latitude (reversible, for veto)

1. **A life event's fact is public**, like an invented life fact; anyone asked later knows it. *Reversal:* `audience` in `write` (`lifeEventService.js`).
2. **Where someone lives is its own invented topic** (`abode`). "Where do you live?" is now protected and answered or invented like home. *Reversal:* its entry in `SELF_TOPICS`.
3. **Witnessed means the scene:** narration, the player's action, or someone else's words, never the person's own. With an agenda or lie on the topic, it means narration and action only. *Reversal:* `shown` / `seen` in `settleLifeEvent`.
4. **What each channel lets a teller know:** self, close and same home know everything; a trade link knows trade and home; a mere mention knows marriage and home. *Reversal:* `DOMAIN`.
5. **A channel is a recorded fact linking the two** (close words or trade words), or the same usual place in a chapter. The DM's say-so never counts. *Reversal:* `channelOf`.
6. **"Last seen"** is the latest of these, by world day: met, joined or left; a session they spoke in; a fact settled on asking or seen in play. A told change is not a sighting. With none on record, a told change is refused. *Reversal:* `lastSeen`.
7. **A month is 30 days.** A birth needs 270 days unless the record says expecting. *Reversal:* `MONTH_DAYS`, `BIRTH_DAYS`.
8. **The budget counts told changes only.** Changes seen in play are not off-screen. *Reversal:* the budget check.
9. **Never by report:** betrayal, capture, imprisonment, kidnapping, murder, execution, curses, possession, the undead, war, invasion, plague, dragons. Separately, a person's own death is never a life event, by either grounding. *Reversal:* `NEVER_BY_REPORT`, `ownDeath`.
10. **A second shop adds** and supersedes nothing, and needs a premises on record; otherwise it contradicts the record. *Reversal:* `EXPANSION`, `PREMISES`.
11. **No band read turns a secret-holder's question aside**, trade included. With Ollama off, secret-holders invent nothing. *Reversal:* the `secret-unread` branch in `protectedTurn`.
12. **Near by meaning gets the plain deflection**, not the mask's behaviour; the mask is still played when the words name it, as shipped. *Reversal:* the `secret-near` branch.
13. **Only a near answer is refused.** An answer drifting from unrelated to tangential is allowed. *Reversal:* the answer check in `settleInvention`.
14. **History is phrased "At the time: … Now: …"** "When we met" is the day they met; otherwise it means before the latest change. *Reversal:* `lifeHistory` and the line in `protectedTurn`.
15. **At most two markers per reply, never on a protected turn.** *Reversal:* `MAX_EVENTS`, `fenced`.
16. **A marriage's other half on record gets the same fact with the names swapped.** *Reversal:* `swapNames`.
17. **The DM's `Tier=` can only raise the engine's tier.** *Reversal:* `tierOf`.
18. **The band read lists what the phrase could hide, then judges; one read per mask.** *Reversal:* `BAND_RULES`, `bandRead`.

## 13. Needs Zach's decision

**A. The band read misses "the old fire" for marriage.** Should a secret-holder still invent their marriage, family and home when the read says far?

- **Checked:** live, Jakob ("the old fire", a dead wife) asked "Are you married?" invented 3/3: "not married" twice, "married" once. Each contradicts the secret. In the read-alone round the shipped read was right 36/45, and 6 of its 9 misses were near cases read as far. Every other live banding was right: Wenna's children 3/3 near, the trades unrelated, the fire evaded.
- **Unclear:** how many outline masks are this oblique. The meaning read cannot imagine every secret a phrase could hide. That residual risk is not solved.
- **Options:**
  - **Keep as built.** Most questions are banded well; oblique masks can still be contradicted on marriage, family and home.
  - **Topic-level caution** (the brief's narrower fallback, not shipped). A secret-holder turns aside questions of their own marriage, family, home, where they live and past. Trade and every other topic stay open, banded as now. This is narrower than the rejected blanket cageyness, but it is cageyness on those topics.
  - **A stronger reader** (Kimi, paid). In 1.0.275 Kimi hit the 4 s cap on every meaning read, so it would add wait.

**B. Who decides what happened off-screen?** The amendment admits a knowledgeable report, but nothing in play produces one.

- **Checked:** a year after Lyra left, asked "How is she doing? Any news of her shop?", Wren's turn is protected, and the engine recites the record (3/3). On an open turn ("I buy Wren a drink and let her catch me up"), Kimi has Wren say she has had no news, 3/3: `“I won't invent a happier story just to fill the silence.”`. The chapter block tells the voices they "know what is in this record … and nothing else".
- **Unclear:** how far to loosen that.
- **Options:**
  - **(a)** A person with a recorded channel may tell an ordinary change in somebody's life that the DM decides, on an open turn. The engine admits it under the six tests as built.
  - **(b)** A protected "news of X" question asked of such a person gets an invent-like path for the teller, checked before the player sees it.
  - **(c)** Leave it: off-screen life changes only when the DM volunteers it, which Kimi does not.

**C. A second wedding while already married.**

- **Checked:** in run 1, Jakob had just invented "Jakob is married." (no spouse named). The wedding to Ilsa was admitted and superseded it.
- **Option:** require a recorded end to the first marriage (widowed, separated) before a new one is admitted, and otherwise turn the new one down as contradicting the record.

## 14. How to verify

- Commit `dbdbfaa` (build) on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`, version 1.0.276. This report is the next commit.
- **Back up first:** `npm run backup`. Migrations 130–134 may apply on the next server start, and 134 rebuilds `campaign_facts`.
- **Tests:** `npm test life-fact-changes`, `npm test self-knowledge`, `npm test protected-turn`, and the other suites in section 7. Then the full gate.
- **Live probe:** `node tests/live/life-fact-changes-live.mjs <band|marriage|secret|report> [runs]`. `band` is free and local; the others spend money and need `MOONSHOT_API_KEY`.
- **Diagnostics:**
  - `lifeEvents(campaignId)` in `lifeEventService.js`: each life event and what it superseded
  - `SELECT id, subject_name, text, origin, topic, provenance_json, superseded_by FROM campaign_facts WHERE origin IS NOT NULL OR superseded_by IS NOT NULL`
  - `ai_call_log.metadata.life_events`: outcome and reasons per marker
  - `ai_call_log.metadata.protected.self.secretRead` and `.answerRead`: bands by secret id and wait; never mask or secret words
- **At :5173**, in a row-built campaign:
  1. Ask a chapter person "Are you married?".
  2. Play a wedding for them that you watch.
  3. Ask them, and someone else, again; they give the new fact.
  4. Ask "Were you married when we met?"; they answer for that time and for now.

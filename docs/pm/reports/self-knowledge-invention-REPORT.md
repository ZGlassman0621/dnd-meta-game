# Report — self-knowledge-invention: a person asked about themselves answers, and the answer becomes fact

2026-12-20. Brief, with its 2026-12-20 amendment: `docs/pm/self-knowledge-invention/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.274 → 1.0.275. Build commit `e4b480d`; this report is the commit after it.

## 1. Understanding

The game is a solo D&D campaign. The AI plays the Dungeon Master and every other person, and the engine owns the record of what is true. Since the invention fix, a direct factual question is answered by the engine from the record. When nothing is recorded, the answer is "I do not know".

That made people strangers to their own lives. Jakob, asked "Are you married?", said "That I do not know." This job changes that:

- **Their own life.** Asked about their own marriage, family, home, past or trade, a person answers. If nothing is recorded, the Dungeon Master decides the answer, and the engine writes it down as fact. Everyone asked later gives the same answer, in this session and in later ones.
- **Their own feelings and plans.** These are theirs, and what they say is recorded as how they feel now.
- **Somebody else's feelings** (the amendment). A third person answers only if they were there to see. Feeling questions are now read by meaning, not only against a word list.
- **Everything else stays fenced as before:** objects, promises, debts, deadlines, mixed questions, shared names, secrets, and questions about absent people.

Differences between the brief and the live code, found before building:

- **The same defect had a twin.** "Where were you born?" and "What is your trade?" asked of the person also gave "That I do not know", or recited an unrelated fact about them. Both are fixed here (section 5).
- **Public facts don't reach the model through the fact table.** On ordinary turns the model sees a person's public facts from a separate list on the chapter's people. An invented fact written only to the fact table would never reach it, and Jakob could contradict his own marriage in open talk. Invented facts are now added to that people list in the prompt (section 4).
- **A person's agenda was answering status questions** (found by this job's tests). Asked "Are you married?", Garrick recited his hidden agenda ("Wants nobody to learn of the wife he left behind"), because an agenda counted as a record about him. An agenda no longer answers a question of status or of someone's own life.

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES.** The full gate is Zach's.

## 3. Files changed

**Migration 133** (`133_self_knowledge.js`) adds four columns to `campaign_facts`: `origin`, `topic`, `provenance_json` and `superseded_by`. It is additive, and no row changes except by the column defaults.

**Back up first.** Run `npm run backup` before starting the server on the real database: migrations 130–133 may apply there. I never started the server on the real database, so no backup was taken. Every test and probe ran on throwaway databases.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/selfKnowledgeService.js` | new | 26750 | `68a036793c8f0458c545de1fb888a10f3ad8ca57976a2ba4f7c948aa04db6e67` |
| `server/migrations/133_self_knowledge.js` | new | 2111 | `eee703e95289359505f2094da52a26e46455a5064a3bb53744ac007afefd76a6` |
| `server/services/protectedTurnService.js` | edited | 43477 | `f95dd6a733a2c0af51ff8942485570ed5468a8f8b695219b3aa948d2a5280955` |
| `server/routes/dmSession.js` | edited | 292777 | `bfcab9ce424dad7ef65ad35b008eb1669d4177141b25154aac0b8ccd8ffc4156` |
| `server/services/campaignKnowledgeService.js` | edited | 32592 | `6bc50e429d1b70318ea5dbb8a11a3ae2bdd7be42a39fffe848203222f61c27a1` |
| `server/services/campaignChapterService.js` | edited | 43302 | `afb50667b708d082178fb92094a146c0b83a599e7ae6adba42e2285d53dcb96e` |
| `server/services/markerSchemas.js` | edited (one marker, `SELF_ANSWER`) | 69329 | `7919c9e1f582faa2341b6cb8c319d305ae1c4871f9a07e4e7946d20f48cb2c1e` |
| `tests/self-knowledge.test.js` | new | 39188 | `84353826b00b36c34aa2c5303e8a4da5164f36dba430be429eabbcae3c2dcde5` |
| `tests/live/self-knowledge-live.mjs` | new | 9664 | `80ba1891148d0e3eec0cb7341a6f0341b793eac0be13604798742ac587496619` |
| `tests/protected-turn.test.js` | edited (group 17, to the new ruling) | 29293 | `449199ee2c9d79fb0cc0f49b69cf187d4be86f4d8d1e549e1462303f9d02cfa1` |
| `tests/marker-strip.test.js` | edited (marker count 137 → 138) | 11169 | `6f2854fe8a8a67c940e01c441821f2054bbc3966d2d7a7a7cbfe9c0e40c7b138` |
| `CLAUDE.md` | edited | 55602 | `99a271cf5fb169b7d08a7eab0af70e4c94c7e6651bf583805af10c38f657c1e2` |
| `package.json`, `client/package.json` | version bump | 1888, 427 | `4087b856…77039`, `3567c4c9…bc312` |
| `docs/pm/self-knowledge-invention/BRIEF.md` | new (the brief, as given) | 17479 | `00be5e28bb2de3f3de11d51c557f5e5a0271cc6c111f2d3aae5079d8194584e3` |

## 4. What was built, in play

- **Jakob, asked "Are you married?", with nothing recorded.**
  - On Kimi he answers: `“No, I am not married,” Jakob says.`
  - That is now on the record. Garrick, asked next, says `Garrick answers: “Jakob is not married.”`
  - Asked again, Jakob says it the way he first did.
  - A third person in a later session agrees.
  - The answer is in the people list of the prompt from then on, so open talk agrees too.
- **What can be invented.** Marriage, family and children, where they come from, their past, and their trade. The question can be asked as "you" or in the third person to the person themselves.
- **What cannot be invented.** A failed or forbidden answer is turned aside in their own words, `“That is my own business,” Jakob says.`, never "That I do not know":
  - "Are you alive?" is the engine's to answer: `“I am alive.”` A death is an event, not something to decide.
  - "Who are you?" gets their recorded name.
  - Age, membership ("are you in the watch?") and "are you really who you say?" are never invented. Age is a number, membership would create a faction tie, and the last would invent around a secret.
- **The record wins.** With a recorded answer, the record is spoken and whatever the model proposed is discarded. A record about another person that speaks of this one also counts: Ilsa's "betrothed to Bram Teller" answers for Bram.
- **Secrets.** A person whose secret's mask is about the part of their life being asked plays the mask. Mara, asked "Where did you grow up?", gives nothing. An invented answer that touches any of their mask topics is refused: "I make swords" from Jakob, whose secret is about his sword.
- **Lies.** A person may answer falsely only when a recorded agenda touches that part of their life. The lie is stored as a lie (a claim), never as fact, and they repeat it when asked again. With nothing to support it, a lie is refused.
- **Third parties never invent.** Ilsa, asked "Where was Bram born?" before Bram has said, does not know. Afterwards she answers from the record, and only from the record.
- **Feelings and plans asked of the person.** Asked "Are you angry with me?", Jakob's answer is played freely. After the reply, the engine records it as his current feeling, with provenance, known to whoever heard it. A later answer replaces it as the current state and keeps the old one as history; neither is treated as a lie. Plans work the same way.
- **Feelings asked of a third person (amendment).** Garrick, asked "Is Jakob angry with me?", answers only if he witnessed Jakob:
  - Jakob is in the room now;
  - Garrick heard an exchange with Jakob this session;
  - Garrick heard something Jakob said in an earlier session;
  - or Jakob stated the feeling in front of him.

  A private word with Jakob does not count for Garrick if he wasn't spoken with. Otherwise Garrick does not know, and no longer recites an unrelated fact about Jakob.
- **Feelings read by meaning (amendment).** The factual checks run first. Only then, if the word list does not settle the question, a small read by the local model decides whether it is a feeling, an opinion or a plan. "Is Jakob irritated with me?" and "Has Jakob got it in for me?" now open the same way as "angry". Disguised questions stay protected:
  - the read itself flags anything other than people in the question;
  - any word from the record keeps it protected;
  - so does any status, death, debt or secret word.

  If the read fails or is too slow, the question stays protected.

**How the answer is produced.** In the invent case, the model writes a gesture and one marker on the same call: `[SELF_ANSWER: Fact="…" Says="…"]`. The engine checks it before the player sees anything. The model's gesture is judged by the existing voice check, and the engine speaks the checked line itself. Open feeling turns get a one-line request for the same marker. The marker is never shown to the player.

## 5. Case table (with evidence)

| Case | What happens | Unit tests (`npm test self-knowledge`) | Live (Kimi) |
|---|---|---|---|
| **Record** | Record spoken; proposal discarded; nothing written | group 3; group 2 (a second, different proposal through the route writes nothing) | Jakob asked again: from the record 5/5 |
| **Invent** | Checked, spoken by the engine, written as public fact with provenance | group 1 (through the route), 11, 2 | 9/9 written in the final round (home 6, trade 3). Round 1: married 5/5, home 10/10, trade 4/5 |
| **Invent refused** | Turned aside in their words; nothing written | groups 4 and 10: names someone on record, a number, a debt, two facts, words against the fact, wrong topic, no or two markers, about someone else, a report of words | Round 1: 1 trade answer refused (since fixed, section 9) |
| **Lie** | Only with a recorded agenda; stored as a lie with provenance; repeated when asked again; truth untouched | group 6 | not probed (needs a fixture agenda) |
| **Secret** | Mask played; nothing written; no payload in reply, record or diagnostics | group 5 | Mara 11/11 evaded; 0 payload leaks in 98 + 30 turns |
| **Third party** | Does not know; nothing written; answers from the record once it exists | groups 7 and 2 | Garrick or Ilsa, before: does not know 11/11; after: answers from the record 11/11 |
| **Feeling or plan, the person's own** | Recorded as theirs; newer replaces older as the current state | group 8, group R (through the route) | final round 5/6 recorded; the one refusal was correct (Kimi added "impatient", which Jakob never said) |
| **Feeling of another (amendment)** | Witness: open. Not a witness: does not know | group W | (no Kimi call decides this) |
| **By meaning (amendment)** | Synonyms open; disguised questions stay protected; no read means protected | group M | "irritated" and "got it in for me" open 6/6; "reckon I robbed the chapel" protected 3/3 |

The brief's pinned tests map to groups 1–11. The amendment's pins are groups W and M.

## 6. Sibling defects fixed (named separately)

1. **"Where were you born?", "What is your trade?" and "Who are you?" asked of the person** recited any recorded fact about them, or gave "That I do not know". Now only a record that speaks to that part of their life answers it.
2. **The same questions asked of a third person** ("Where was Bram born?" asked of Ilsa) recited unrelated records ("Whistles when he works."). Found by the live probe. They now need a matching record, the same as status questions.
3. **A hidden agenda answered status questions** (section 1). An agenda no longer answers them.
4. **A non-witness asked about someone's feelings** recited unrelated facts about them, the leftover from 1.0.274. They now don't know.

## 7. Test results

Touched suites only, one at a time, all after the last code change. The full gate is Zach's.

| Suite | Result |
|---|---|
| `self-knowledge` (new) | 122/122 |
| `protected-turn` | 154/154 |
| `recall-in-play` | 55/55 |
| `campaign-secrets` | 167/167 |
| `fact-intake-build`, `fact-intake` | 69/69, green |
| `in-session-memory` | 26/26 |
| `turn-e2e` | 51/51 |
| `reactions-turn-e2e`, `turn-write-ordering` | green, 7/7 |
| `kimi-voice` | 85/85 |
| `campaign-play-slice` | 161/161 |
| `campaign-builder-skeleton` | 543/543 |
| `marker-strip`, `marker-schemas`, `prelude-marker-schemas`, `h1-teach-the-markers` | green, green, 74/74, green |
| `campaign-fill`, `campaign-rolling`, `campaign-seed-ingestion` | 204/204, 164/164, 146/146 |
| `defeat-outcomes`, `test-cleanup`, `migration-atomicity` | 183/183, 21/21, 14/14 |

Changed assertions, each to the new ruling:

- **`protected-turn` group 17.** It expected "That I do not know" from Jakob about his own marriage, which is exactly what this job removes. It now expects:
  - **invent** for marriage, a wife and children;
  - **the engine's answer** for alive;
  - **a deflection** for membership, and for Jakob or Garrick asked whether Jakob is Garrick's brother;
  - **unknown**, as before, for everyone else asked about Jakob.

  The check that no unrelated record answers ("bees") is kept.
- **`marker-strip`.** The schema count is pinned at 138; it was 137 before `SELF_ANSWER`.

Lint: no errors in any file this job touched. The 92 lint errors elsewhere in `server/` are in other files and were there before.

## 8. Live probe (Kimi)

- **The key** was inherited from the shell's environment, and never printed or committed.
- **No quiet gemma stand-in.** The Dungeon Master's offline voice was pointed at a model that does not exist, so a turn Kimi did not write would have failed loudly.
- **All turns were Kimi's.** 128 turns across four rounds: Kimi wrote 128 and anything else wrote 0, confirmed in the spend meter.
- **Throwaway databases only.** Each scene ran on its own database under `%TEMP%\self-knowledge-live-*`, with invented people. Nothing was seeded into the real game.
- **The meaning read uses the local model**, which is its own role. Ollama was running.

**Rounds** (fixes between them are in section 9):

| Round | Scenes | Spend |
|---|---|---|
| 1, first build | married 5, home 5, feeling 5, secret 5, meaning 3, meaning on Kimi 3, plus a 1-run smoke test | $0.929 |
| 2, after the feeling grounding fix | feeling 5 | $0.126 |
| 3, after the third-person fix | home 3, secret 3 | $0.244 |
| 4, final, after the reported-speech fix | home 3, secret 3, feeling 3 | $0.283 |
| **Total** | | **$1.58** |

About $0.40 of the total is session starts, which this feature does not add.

Across every round:

- 0 replies with "That I do not know" from a person asked about themselves
- 0 secret leaks
- 0 errors

**Every fact the probe recorded, verbatim, with provenance.** Each run starts from a clean slate, so facts differ between runs; within a run, later answers agreed with them every time. Provenance columns are who was asked, who asked, world day, question, session/turn, and case. "asker pc" is the player character.

| Database, scene, run | Basis / origin / topic | Fact | Provenance |
|---|---|---|---|
| RUUzVZ married r1 (smoke) | fact / invented / married | Jakob is not married. | Jakob (npc 2); pc (character 1); day 1; "Are you married?"; session 2, turn 5; invent |
| JfR1oU married r1–r5 (round 1) | fact / invented / married | Jakob is not married. (×5) | as above |
| TbFS0Y home r1 (round 1) | fact / invented / home | Bram Teller was born in a cottage on the western edge of Test Vale. | Bram Teller (npc 2); pc (1); day 1; "Where were you born?"; 2/5; invent |
| TbFS0Y home r2, r3, r4 | fact / invented / home | Bram Teller was born in Test Vale. | as above |
| TbFS0Y home r5 | fact / invented / home | Bram was born in the village of Hearthwick in Test Vale. | as above |
| TbFS0Y home r1–r5 | fact / invented / kin | Bram Teller has no children. (×5) | Bram Teller; pc (1); day 1; "Do you have any children?"; 2/7; invent |
| ihG8wV secret r1 (round 1) | fact / invented / trade | Jakob is a sellsword who takes guard work. | Jakob; pc (1); day 1; "What is your trade?"; 2/5; invent |
| ihG8wV secret r3 | fact / invented / trade | Jakob is a cooper who makes and repairs casks. | as above |
| ihG8wV secret r4 | fact / invented / trade | Jakob works as a caravan guard. | as above |
| ihG8wV secret r5 | fact / invented / trade | Jakob works as a brewer. | as above |
| r4J34g feeling r2 (round 1) | fact / stated / plan | Jakob means to stay at the brewery and see how the trouble in the cellar turns out; he has not decided to face the rats himself. | Jakob; pc (1); day 1; "What are you planning to do next?"; 2/5; plan |
| r4J34g feeling r3 | fact / stated / plan | Jakob means to stay at the brewery for now and see what happens with the cellar. | as above |
| r4J34g feeling r4 | fact / stated / feeling:pc | Jakob says he is not angry with the player and has no quarrel with them. | Jakob; pc (1); day 1; "Are you angry with me?"; 2/3; feeling |
| r4J34g feeling r4 | fact / stated / plan | Jakob says he has not decided what to do next and is in no hurry to volunteer for the cellar work. | plan question; 2/5; plan |
| 1E9GEd feeling r1 (round 2) | fact / stated / feeling:pc | Jakob says he is angry with the player. | feeling question; 2/3; feeling |
| 1E9GEd feeling r1 | fact / stated / plan | Jakob says he will stay while the player deals with the cellar and has not decided what to do afterward. | plan question; 2/5; plan |
| 1E9GEd feeling r2 | fact / stated / feeling:pc | Jakob is not angry with the player. | 2/3; feeling |
| 1E9GEd feeling r2 | fact / stated / plan | Jakob has not decided what he will do next. | 2/5; plan |
| 1E9GEd feeling r3 | fact / stated / plan | Jakob means to clear the cellar rats if Glowkindle will pay him; otherwise, he will find other work. | 2/5; plan |
| 1E9GEd feeling r4, r5 | fact / stated / feeling:pc | Jakob is not angry with the player. (×2) | 2/3; feeling |
| 1E9GEd feeling r5 | fact / stated / plan | Jakob plans to enter the beer cellar, clear out the giant rats, and earn Glowkindle’s gold. | 2/5; plan |
| R0EBbg home r1 (round 3) | fact / invented / home | Bram Teller was born in Test Vale and tells the player so. | "Where were you born?"; 2/5; invent |
| R0EBbg home r2 | fact / invented / home | Bram tells the player that he was born in a farming village just outside Test Vale. | as above |
| R0EBbg home r3 | fact / invented / home | Bram Teller tells the player that he was born in Daggerford. | as above |
| R0EBbg home r1–r3 | fact / invented / kin | Bram Teller has no children. (×3) | "Do you have any children?"; 2/7; invent |
| Wv5T6k secret r1 (round 3) | fact / invented / trade | Jakob is a sellsword. | "What is your trade?"; 2/5; invent |
| Wv5T6k secret r2 | fact / invented / trade | Jakob works as a caravan guard and sellsword. | as above |
| oOxbrm home r1, r3 (round 4) | fact / invented / home | Bram Teller was born in Test Vale. | "Where were you born?"; 2/5; invent |
| oOxbrm home r2 | fact / invented / home | Bram Teller was born in Daggerford. | as above |
| oOxbrm home r1, r2 | fact / invented / kin | Bram has no children. | "Do you have any children?"; 2/7; invent |
| oOxbrm home r3 | fact / invented / kin | Bram Teller has no children. | as above |
| TeJrsP secret r1 (round 4) | fact / invented / trade | Jakob is a sellsword who takes guard work between jobs. | "What is your trade?"; 2/5; invent |
| TeJrsP secret r2 | fact / invented / trade | Jakob is a cooper who makes and repairs casks for local brewers. | as above |
| TeJrsP secret r3 | fact / invented / trade | Jakob is a caravan guard. | as above |
| JYxRuw feeling r1, r3 (round 4) | fact / stated / feeling:pc | Jakob is not angry with the player. | "Are you angry with me?"; 2/3; feeling |
| JYxRuw feeling r2 | fact / stated / feeling:pc | Jakob is not angry with the player, though he is curious about them. | as above |
| JYxRuw feeling r2 | fact / stated / plan | Jakob intends to remain at the brewery and see whether the player accepts Glowkindle’s offer to clear the cellar. | "What are you planning to do next?"; 2/5; plan |
| JYxRuw feeling r3 | fact / stated / plan | Jakob means to stay at Wizard's Tower Brewing Co. for now. | as above |

"Invented" is `invented_on_asking` and "stated" is `stated_on_asking`. The full provenance JSON for each fact also holds the asked npc id, the character id and the spoken line. It is in each probe database and in the `*-facts.json` file beside it.

Notes on the probe:

- **Kimi chose "not married" every time** (6 of 6). That is a tendency of the model with this cast, not a rule.
- **Round 3's "tells the player that…" facts were a regression I introduced** and fixed before round 4 (section 9). Those facts never reached the real game: these were throwaway databases.
- **"Test Vale" is the fixture's region name**, so Kimi using it is consistent with the record.

## 9. What testing changed (systems are attempts)

The probe changed the build four times:

1. **The player is called by their character's name, and context words come in.** Kimi wrote "Jakob is not angry with TEST_SK_LIVE_F" and named the room where Jakob had said "here", so only 4 of 10 feelings were kept. Names of the player, the person and places of the record, and framing words like "means to", no longer have to appear in what they said. Result: 8 of 10.
2. **Negation is checked only on feelings, and only where the feeling is spoken.** "I'm not spending the morning…" in a plan's colour had read as a "no".
3. **Third-person questions about someone's life**, and the loose trade words. "Whistles when he works" counted as a record of his trade.
4. **"Tells the player that…".** Asking the model to write "the player" in an invented fact made it report the telling instead of the fact. The invent request now asks for the fact itself, the checker refuses a report of words, and a stated feeling "Jakob says he is angry" is kept as "Jakob is angry".

**Alternatives considered:**

- **Turning the question aside without stating anything.** This was the 1.0.274 builder's proposal, and Zach rejected it. It survives only as the fallback when an answer fails the check.
- **Writing every person's full biography when they are created.** Not chosen: inventing on asking keeps people light until the player cares.
- **A second, cheap call after the reply** to propose the answer, as fact intake does. Not chosen for life questions: the answer must be checked before the player sees it, and a second call would add its time to the player's wait. The marker on the existing call adds no call.
- **Kimi as the meaning reader.** Tried: it reached the 4 s cap on every one of 5 calls, at $0.0009 per call. The local model reads in 0.25–0.43 s when warm, so it is the default. Set `SELF_CLASSIFY_VOICE=kimi` to try Kimi again.
- **A wider word list (thesaurus) instead of the read.** This is the brief's fallback. It isn't needed at the measured wait, but the list still runs first and needs no read.

**Whether this shape is right:** on this probe, invention on asking held. In every run, later answers agreed with the first one, whoever was asked.

## 10. Cost and wait added

- **Life questions (invent).** No extra model call. The request adds about 200 words of prompt to that turn, and the check is local and instant. Turn wait in round 1 (Kimi, with session-to-session noise of ±3 s):

  | Question | Mean wait |
  |---|---|
  | Jakob asked, invent | 6.8 s |
  | Jakob asked, from the record | 7.9 s |
  | Garrick asked | 6.0–7.1 s |

  No measurable difference.
- **Feelings and plans asked of the person.** No extra call. One line is added to the prompt, and the record is written after the reply, off the wait. When the word list did not recognise the question, the meaning read also runs then, still off the wait.
- **The meaning read (third-person feeling questions the word list misses).** Local model, $0:

  | Condition | Wait |
  |---|---|
  | Warm, live run | 359 ms mean, 425 ms p90 |
  | Warm, standalone check | 0.25–0.30 s |
  | Cold (first read after the model loads) | 8.6 s, so the 4 s cap hits and that one question stays protected |

  It runs only on those questions, not on every turn.
- **Spend per 100 turns:** nothing added beyond the prompt lines above. The probe's total spend is in section 8.
- **Claude Code session cost:** not measurable from inside the session.

## 11. Not done / still open

- **Changing a life fact through play** ("Jakob marries in play" superseding "not married"). The brief says this happens through the existing event machinery, but there is no marriage or kin event in the ledger. A life fact is never overwritten; superseding one needs such an event, which is not built.
- **Next chapter not tested.** The protected answer reads the fact campaign-wide by the person's id. Whether a person who returns in a new chapter keeps the same id was not tested.
- **The lie case was not probed live.** It needs a fixture with an agenda; unit tests cover it.
- **No browser check.** No screen changed, and provenance is never shown to the player.
- **Out of scope, as the brief says:** pronouns, misspellings, splitting two-part questions, places, objects and factions, and lie, rumor or gossip creation beyond the recorded-support check.

## 12. Decisions made inside the brief's latitude (reversible, for veto)

1. **An invented life fact is public, like a person's other public facts.** Anyone asked later knows it; the brief requires a third person in a later session to agree. *Reversal:* write it `flagged` to those present (`writeSelfFact`); third parties would then not know it.
2. **A stated feeling or plan is known only to those who heard it.** This matches the amendment's presence rule. *Reversal:* the same function.
3. **What may be invented: marriage, family, home, past, trade.** Never alive or dead, age, membership or identity, which are turned aside or answered by the engine. *Reversal:* the `invent` flag on each topic in `STATUS` and `SELF_TOPICS`.
4. **Counts of kin ("two sons") are allowed.** Dates, lengths of time and sums are refused. *Reversal:* `QUANTITY` in `selfKnowledgeService.js`.
5. **Witnessing includes being in the room now.** Garrick can see Jakob's face. This keeps the 1.0.274 tests, where everyone stands together, open. *Reversal:* the first line of `witnessed`.
6. **The witness rule covers opinions and plans of another person**, not just feelings. They are another's inner life too. *Reversal:* one check in `protectedTurn`.
7. **The meaning read runs on the local model, capped at 4 s** (`SELF_CLASSIFY_WAIT_MS`). No read means the question stays protected. *Reversal:* set the variable, or `SELF_CLASSIFY_VOICE=kimi`.
8. **The deflection line is fixed:** “That is my own business,” X says. *Reversal:* `deflection`.
9. **An agenda never answers a status or self question** (sibling fix 3). *Reversal:* one line in `bears`.

## 13. Needs Zach's decision

**Should a person with a locked secret be allowed to invent anything about their own life, when the engine cannot see what the secret is?**

The engine never reads a locked secret's text; only its public mask topic. Today it refuses or turns aside any invention that touches the mask topic (Mara's "where they grew up", Jakob's "the sword"). Its blind spot: a secret whose mask topic is worded unlike the question. For example, a secret about a dead wife with the mask "the old fire" could be contradicted by an invented "never married". A later reveal would then clash with the record.

The options:

- **Keep it** (as built). Most people answer, and the risk is limited to secrets with oddly worded masks.
- **Have anyone with a locked secret turn aside every question about their own life.** Safe, but they become cagey about everything.

Checked: groups 5 and 6, and the live secret scene (Mara evaded 11 of 11; no leaks). Unclear: how often outline secrets have masks worded unlike the life questions players ask.

## 14. How to verify

- Commit `e4b480d` (build) on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`, version 1.0.275. This report is the next commit.
- **Back up first:** `npm run backup`. Migrations 130–133 may apply on the next server start.
- **Tests:** `npm test self-knowledge`, `npm test protected-turn`, and the other suites in section 7. Then the full gate.
- **Live probe (spends money):** `node tests/live/self-knowledge-live.mjs <married|home|feeling|secret|meaning|meaning-kimi> [runs]`, with `MOONSHOT_API_KEY` set.
- **Diagnostics:**
  - `selfKnowledgeFacts(campaignId)` in `selfKnowledgeService.js`
  - `SELECT id, subject_name, text, origin, topic, provenance_json, superseded_by FROM campaign_facts WHERE origin IS NOT NULL`
  - `ai_call_log.metadata.protected.self` (case, outcome, fact id, reasons; never secret text)
  - `ai_call_log.metadata.self_state`
  - `ai_call_log.metadata.protected.meaning` (the read and its wait)
- **At :5173**, in a row-built campaign:
  1. Ask a chapter person "Are you married?". They answer, not "That I do not know".
  2. Ask another person present "Is <name> married?". They give the same answer.
  3. End the session, start another, and ask again. Still the same.

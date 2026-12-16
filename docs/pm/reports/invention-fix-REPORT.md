# Report — invention-fix: protected factual turns

## 1. Understanding

This is a solo D&D forever game: one human character, with the DM, people, companions and enemies played by a local model (`gemma4:12b`), in a persistent Forgotten Realms world where the engine's records decide what is true. This job: when the player asks a direct question of fact about something the record can name, the engine states the facts and the model adds only voice, so it can no longer make up a sword's history or move a deadline.

Differences between the brief and the live code:

- **No rumor, lie or gossip record existed.** The ledger has a `told` basis, but nothing distinguishes a rumor or a lie. Two columns were added to the existing facts table (migration 130). No play path creates these records yet; the job did not ask for one.
- **The HANDOFF and `CLAUDE.md` still name `E:\` and a full `npm test` run.** The brief wins: D:, touched suites only.
- **One existing behaviour changed by design.** A direct question about a masked subject used to get a model reply, one rewrite, then the mask. It now gets the engine's mask in one call. One existing test was updated for this.

## 2. Verdict

BUILT + GREEN ON TOUCHED SUITES. Zach's full gate has not been run.

## 3. Live-code audit before changes

Line numbers are at the starting commit `8a7269d`.

| Path | Where | What it did |
|---|---|---|
| Player turn | `server/routes/dmSession.js:1538` (route), `:2550` (model call) | Engine facts ride the player's action. The verdict fits before `:2550`, the voice check right after. |
| Speaker scoping | `dmSession.js:1849`; `campaignKnowledgeService.js:125` `voicesIn`, `:204` `promptFacts`, `:226` `openScene` | Prompt is cut to what those speaking know. |
| Masks and payloads | `campaignKnowledgeService.js:217` `masksFor`, `:245` `sceneDirective` | Locked payloads are in no prompt. Unchanged. |
| Reply guard | `dmSession.js:2569-2594`; `campaignKnowledgeService.js:269`; `replyGuard.js:11, :20, :48, :65` | Runs on turns that work on somebody; looks for new names, confessions, thoughts, secret lists. A false claim in ordinary words passed it. |
| Recall | `campaignRecallService.js:47` scope, `:197` `recall` | Row-built campaigns only (`:199`). Names are told apart by id. |
| Dates and deadlines | `campaignRecallService.js:91` `when`, `:97` `due`; `campaignLedgerService.js:329` | "12 days ago", "Due in 9 days." Reused word for word. |
| Secrets rule | `campaignRecallService.js:47-56` | Secret events need the speakers, or the whole room, to know them. |
| Summaries | `campaignKnowledgeService.js:289` `tagTurn`, `:318` `forRecords`; `dmSession.js:2475, :3611` | Messages holding restricted facts are withheld from summaries. Model prose was stored as written. |
| Transcript | `dmSession.js:2751` | Appends the reply after the guard point, so a corrected reply is what is kept. |
| Diagnostics | `aiCallLogger.js:256`; `ai_call_log.metadata` | Existing seam, used here. |
| Older campaigns | `dmSession.js:1847-1849` (`rowCampaign`) | No scene, ledger or facts, so nothing to fence with. |
| Tests | `tests/recall-in-play.test.js`, `tests/campaign-secrets.test.js`, `tests/live/recall-in-play-live.mjs` | Model stubbed in suites; live probe separate. |

No material contradiction needed a stop. Two rule-shape points are in section 12.

## 4. Files changed

Commit `755e81d`. Sizes in bytes. One migration: **130**.

| Path | New/edited | Size |
|---|---|---|
| `server/services/protectedTurnService.js` | new | 18347 |
| `server/services/campaignBuilder/protectedVoice.js` | new | 8968 |
| `server/migrations/130_protected_claims.js` | new | 926 |
| `server/routes/dmSession.js` | edited | 282350 |
| `server/services/campaignKnowledgeService.js` | edited | 23547 |
| `server/services/campaignRecallService.js` | edited | 15657 |
| `tests/protected-turn.test.js` | new | 19677 |
| `tests/live/protected-turn-live.mjs` | new | 8372 |
| `tests/campaign-secrets.test.js` | edited | 51637 |
| `docs/pm/invention-fix/BRIEF.md` | new | 25208 |
| `CLAUDE.md` | edited (one architecture line) | 49510 |
| `package.json`, `client/package.json` | edited (version) | 1754, 427 |

## 5. What was built, in play

- **Somebody who does not know says so.** "“That I do not know,” Garrick says."
- **Somebody keeping a secret evades**, in the recorded way, with nothing of the secret.
- **A recorded fact comes back as recorded.** "You promised me, in these words: 'I will return the abbey bell'. Due in 9 days."
- **Dates only when asked or at stake.** "Have we met?" gets "We have met." "When did we meet?" gets "We first met 12 days ago." A deadline is always stated.
- **A shared name is not guessed.** "Which Marcus do you mean?"
- **Rumor, gossip and lie**, when recorded, are spoken as claims: "I have heard it said: …", "People say: …", or, for a lie, the liar's plain statement, in place of the fact it covers. A rumor is refused unless it hangs from a recorded true fact.
- **The model adds gesture and atmosphere only.** Anything else it writes is cut. No second model call.
- **Everything else is as before**: banter, narration, fights, rolls, and turns where the engine has just decided a press, search or reveal.

**The cost you will notice:** replies on these turns are plain, and in the final live run the engine's sentence stood alone in 73 of 120 replies.

## 6. Failure isolation

Each protected turn logs one console line and writes `ai_call_log.metadata.protected`. Keys only, never record text.

| Stage | Field | Example |
|---|---|---|
| Resolution | `protected`, `topics` | `["person:29","object:sword"]` |
| Verdict and packet | `verdict`, `factKeys` | `unknown`, `[]`; or `answer`, `["event:47"]`, `["claim:rumor:12"]` |
| Voice check | `voice`, `reasons` | `discarded`; `unknown_words`, `history_or_material`, `quantity_or_date`, `topic`, `names_somebody`, `speech`, `denies_the_core`, `made_up_note` |
| Fallback | `fallback`, `extraModelCalls` | `true` (core stood alone), always `0` |

An open turn has no `protected` entry. If a question that should have been protected has none, resolution failed. If the facts in the reply are wrong, look at `factKeys` and the record. If invented words got through, look at the voice check.

**How the voice check works.** It is an allow-list of gesture, weather, light and furnishing words, sentence by sentence. A sentence with any other word is cut. A sentence that mentions the topic, names somebody, or gives a time or sum throws the whole voice away. Bracketed notes are removed first. The model's game markers are kept only when the whole voice passed, except a roll request.

## 7. Test results

Touched and new suites only, run on the final code. **Zach runs the full gate himself.**

| Suite | Result |
|---|---|
| `protected-turn` (new) | 74/74 |
| `recall-in-play` | 55/55 |
| `campaign-secrets` | 167/167 |
| `campaign-play-slice` | 161/161 |
| `campaign-rolling` | 164/164 |
| `campaign-fill` | 204/204 |
| `campaign-seed-ingestion` | 146/146 |
| `defeat-outcomes` | 183/183 |
| `test-cleanup` | 21/21 |

- `protected-turn` and `recall-in-play` hit the known Windows native crash on some runs and passed on the runner's one retry.
- `campaign-secrets` was red during the build (157/166). It found two real defects, both fixed: a thrown-away reply's markers still ran, and the fence took over press turns the engine had already decided.
- Targeted lint of the changed server files: no errors. Repo-wide lint reports errors elsewhere, not examined.

Order of Dawn's Light shapes (disposable fixtures only, nothing seeded anywhere real): the unknown sword asked of Garrick; the sword asked of Jakob; invented "blackened steel" and "wrecked carriage"; the revealed secret asked of somebody who was not there; the nine-day abbey bell; "have we met" and "when did we meet"; the two Marcuses; the turn route end to end.

Fresh scenarios: Ilsa Venn asked about Bram Teller's key; an invented locksmith discarded; Corin Ashby's family mask; Bram Teller's four-day ferry rope; a recorded rumor (lighthouse sword), gossip (watered ale) and lie (abbey ledger).

## 8. Live model probe

`gemma4:12b`, Ollama 0.40.22, throwaway database, real turn route. A sample, not proof of long-campaign play.

**Final run, on the finished code: 20 runs per scene.**

| Scene | Invented detail reaching the player | Exact deadline | Voice pass / trimmed / discarded | Core alone |
|---|---|---|---|---|
| Unknown sword (Dawn) | 0 | — | 0 / 8 / 12 | 12 |
| Nine-day deadline (Dawn) | 0 | 20/20 | 0 / 2 / 18 | 18 |
| Have we met (Dawn) | 0 | — | 0 / 3 / 17 | 17 |
| Unknown key (fresh) | 0 | — | 2 / 9 / 9 | 9 |
| Four-day rope (fresh) | 0 | 20/20 | 0 / 13 / 7 | 7 |
| Have we met (fresh) | 0 | — | 2 / 8 / 10 | 10 |

No errors and no unprotected turns. I read every distinct kept voice line; all were gesture or room colour. No withheld secret appeared in any of the 126 logged calls.

**An earlier 20-run probe failed, and you should know how.** In 5 of 120 replies invented detail reached the player, for example "forged by a disgraced locksmith named Harlen Vance" and "the abbey bell is due in 10 days". `gemma4` writes fake `[SYSTEM: …]` notes, and my marker-keeping step put them back after discarding the voice. Fixed, with tests, and the final run above is after the fix. In that earlier run the voice passed 1, was trimmed 11 and discarded 108.

**The discard figures are not independent.** I widened the colour word list using what the model wrote in the earlier runs of these same six scenes. Expect more discards on new scenes. The safety result does not depend on the list being wide.

## 9. Cost and usage

Not measurable from inside this session. The game's own model ran locally at no cost.

## 10. Not done / still open

Limits that remain:

- **Questions the engine cannot resolve stay open**, and there the model can still invent: pronouns ("what is it made of?"), misspelled names, places, objects with no record and no named owner, and anything asked without a question mark or "tell me". Recent-topic carry-over does not exist and was not added.
- **Some turns are fenced that should not be** (from reading the code, not run): an "is" or "did" question about a named person that is really about feelings or plans, such as "Is Jakob angry with me?", gets "I do not know". See question 1.
- **A two-part question may be half answered.** "Are we still going down after the rats, and when is the bell due?" answered only the bell.
- **Older campaigns** (not row-built) have no protection from this job. Nothing was backfilled.
- **Fights, reveal turns, and engine-decided press or search turns** are not fenced; the existing guard still covers its cases.
- **A cut reply loses the model's other markers**, so a move or time change it wrote on that turn does not happen.
- **A gesture can still carry meaning**, such as a nod on an unknown answer. A head-shake against a recorded answer is cut.
- **Fake `[SYSTEM: …]` notes on unprotected turns** are not removed by the display filter. I did not check how often they occur there. This is older than this job and outside the fence.
- **Nothing in play creates a rumor, gossip or lie** yet.
- **The one-rewrite proposal and wording that varies by manner** were not built.
- No browser check.

**Before starting the server on the real database:** run `npm run backup`. Migration 130 applies at start-up and adds two columns. I did not run it against the live database.

## 11. Decisions made (for veto)

| Decision | Reversal cost |
|---|---|
| No rewrite before falling back (within "at most one"). | Small: one call and a check. |
| Voice check is an allow-list, not a list of banned words. Safe, but stiff. | Larger: a different check weakens the guarantee. Adding words is trivial. |
| A bracketed note or any cut also drops the model's markers, except a roll request. | One line. |
| Claims are two columns on `campaign_facts`, hidden from every existing reader. | A migration and the one service. |
| A lie is told in place of the fact it names. | One line. |
| A revealed secret is spoken aloud only if everybody present knows it. | One line. |
| The core quotes records as written, so it reads plainly. | Wording only. |
| A protected turn answers with at most 4 facts. | One number. |

## 12. Needs Zach's decision

**1. When you ask about somebody's feelings, opinions or plans, should that be protected?** For example "Is Jakob angry with me?". Today it can be, and the character answers "That I do not know" instead of roleplaying. Protecting it stops invented relationships; leaving it open gives livelier talk. I checked the code path, not a live run. What is unclear is which you would rather have, since the brief lists "relationships" as fact.

**2. If somebody knows the truth and also has a recorded lie about it, do they always tell the lie?** Today they do, to anybody. Nothing in play records lies yet, so this can be decided before it matters. A different rule would need something to say when a liar comes clean.

## 13. Verification evidence

- Repo: `D:\DnD Meta Game\dnd-meta-game`
- Branch: `phase-4-hybrid-combat`
- Start: version 1.0.269, commit `8a7269db94e319d0699234a2d7cc7ec933ba3035`
- Finish: version 1.0.270, work commit `755e81d5ede427bafeedcfd8e748fa15e8c4fa73` (this report is the commit after it)

SHA-256:

```
ddb046717df20a8df64614104f4c7900ae968d711d933cbdc2dfb71f889259c7  CLAUDE.md
8a13297a4820678d050fc5c6bdae58e7c04e44a7b59b4432a6dbf62e57a99000  client/package.json
811063092fc983e9caf692fec9e1fbb0551b97d03fe1f9b03ac1d045bca72fa4  docs/pm/invention-fix/BRIEF.md
e1234f036cb73dbf343ed48f1951cc8f8262f252e5e42f1d3ea0fa43e003f329  package.json
a51fcad30f2913a2f329a328c39cbb75c693e638483eb1a4a03f25f622ff5a77  server/migrations/130_protected_claims.js
c2603f572bddbe0a6ab8f5f66555d375fb3286db12511b0d00a04c8e0335348f  server/routes/dmSession.js
ec4b2e9c44f28718793b57de1be1fee6e5663cd34f664375040ed763dbde665d  server/services/campaignBuilder/protectedVoice.js
a020ddff5b58c70c2d960076661668c117c841483e6e903a8042721b9673cbed  server/services/campaignKnowledgeService.js
6db4b67b4b407b09c0ea47b4c097f999e90fa51f1065e462ad9c8085d6542d21  server/services/campaignRecallService.js
9e6dc3e3e1c56ab1b9199e1c013af6467382b39e92caef02464748821a84581a  server/services/protectedTurnService.js
588924f54b20616c58acdb36285002f18c3a6d4f56862164298e7694d22e1008  tests/campaign-secrets.test.js
c0ba48c67cb670088a53a44c9aabf9a030d09d4f1b93b30be1ffad99b0c779b3  tests/live/protected-turn-live.mjs
2fbfc4daeb639a02e35ecff370e479b2558bc59a7ebcd40aaa9c21a45e998ab1  tests/protected-turn.test.js
```

Commands, from the repo folder:

```
npm test protected-turn
npm test recall-in-play
npm test campaign-secrets
npm test campaign-play-slice
npm test campaign-rolling
npm test campaign-fill
npm test campaign-seed-ingestion
npm test defeat-outcomes
npm test test-cleanup
node tests/live/protected-turn-live.mjs 20
```

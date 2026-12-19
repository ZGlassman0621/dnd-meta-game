# Report — feelings-and-plans: feelings, opinions, and plans stay open for roleplay

2026-12-19. Brief (with its 2026-12-19 amendment): `docs/pm/feelings-and-plans/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.273 → 1.0.274. This replaces the earlier blocked report (commit `b868b6c`).

## 1. Understanding

This is a solo D&D campaign game where the AI voices everybody and the engine owns the record. On a factual question, the engine states the answer itself. This job stops it doing that to questions about a person's feelings, opinions, plans or desires, so the person is played instead. What they say is remembered as their word, never as fact.

Differences between the brief and the live code:

- **The brief's addressee assumption.** "Is Jakob angry with me?" asked of Jakob was already open. Asked of Garrick, the game recited an unrelated recorded fact about Jakob. Asked of nobody, it said nothing settles it. The amendment covers this.
- **Status asked as "do you".** "Do you have a wife?" never reached the classifier, because "do" is not one of its question words. It is now covered.
- **A status question could be answered by any fact about the person.** "Is Jakob married?" would recite whatever public fact he had. Now only a record that speaks to that status answers it (section 11, item 1).

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES.** The full gate is Zach's.

## 3. Audit before changes

Line numbers are at commit `7ec8917`, in `server/services/protectedTurnService.js`.

| Order | Check | Lines |
|---|---|---|
| 1 | The message asks something (`?`, "tell me", "I ask", …) | 39, 49–51 |
| 2 | It has a question word and is not an excused opener | 40–41, 52–53 |
| 3 | Who is named; a shared name is ambiguous, never guessed | 70–94, 138 |
| 4 | "Others": named people not being spoken to, unless written with `'s` | 139 |
| 5 | Objects, masks, jobs, promises, debts, "have we met", the speaker's past | 150–164 |
| 6 | Open if none of 3–5 matched | 166 |

**Reproduction, in a test on the disposable fixture** ("Is Jakob angry with me?"):

- Asked of Jakob: open.
- Asked of Garrick: protected, `answer`, core `Garrick answers: “Jakob: template Looks after their own interests.”` (the wording comes from the test fill).
- Asked of nobody: protected, `unknown`, core `Nothing you know settles that.`

The script is `docs/pm/feelings-and-plans/audit-repro.js.txt`.

**Relationship records.** The protected turn reads facts, claims, ledger events, quests and masks. There is no kinship or marriage record. `npc_relationships` and `faction_standings` exist (`server/migrations/001_initial_schema.js:536`, `:737`), and the protected turn does not read them. Nothing new was added.

**Fact intake** (`964079b`) stores what is said on open turns (`server/routes/dmSession.js:3651`). The amendment settles that this is wanted.

**Where tests see the reason:** an open turn returns nothing; a protected one carries `diagnostics.topics` and `ai_call_log.metadata.protected`.

## 4. Files changed

No migration and no schema change. **Run `npm run backup` before starting the server on the real database:** migrations 130, 131 and 132 may still be unapplied there. The real database was not touched.

| File | New / edited | Bytes |
|---|---|---|
| `server/services/protectedTurnService.js` | edited | 27220 |
| `tests/protected-turn.test.js` | edited | 28518 |
| `tests/live/feelings-and-plans-live.mjs` | new | 7806 |
| `CLAUDE.md` | edited | 53644 |
| `package.json` | edited | 1888 |
| `client/package.json` | edited | 427 |
| `docs/pm/feelings-and-plans/BRIEF.md` | replaced with the amended brief | 21843 |
| `docs/pm/reports/feelings-and-plans-REPORT.md` | rewritten (this file) | — |

## 5. What was built, in play

**Now played by the person** (no engine sentence), whether asked of them, of somebody else, or of nobody:

- "Is Jakob angry with me?", "Does Jakob trust me?", "Why is Jakob angry with me?"
- "What does Jakob think of Garrick?", "Does Jakob think I did the right thing?"
- "What is Jakob planning to do next?", "Does Jakob intend to stay?"
- "Are you angry with Jakob?", asked of Garrick.

What they answer is kept as their word ("Bram Teller says he plans to find another tavern…"). No fact, claim, ledger event or relationship record is written.

**Still answered by the engine:** the sword, its material, knowledge of it, promises, deadlines, "have we met", shared names, and two-part questions with a factual half.

**Newly answered by the engine:** status questions asked of the person themselves. "Are you married?" asked of Jakob, with no record, now gives `“That I do not know,” Jakob says.` (section 12).

## 6. Classifier boundary and limits

**The rule.** A turn opens only when naming a person was the sole reason to protect it, it is not a status question, and every sentence asked matches a listed shape with only people in it. An unlisted word leaves the turn protected.

**Still protected although it is a feelings or plan question** (safe direction):

- Feelings about a thing or place: "Is Jakob angry about the sword?", "Is Jakob afraid of the cellar?"
- Words or wording not listed: "Is Jakob irritated with me?", "Is Jakob cross about last night?", "Is Jakob leaving?", "Tell me what Jakob is planning."
- Plans with a time or an object: "Is Jakob planning to leave tomorrow?"
- A second sentence that is not a feelings shape.

**Open although it arguably should not be:**

- Past tense: "Was Jakob angry?" and "Did Jakob forgive me?" are treated as feelings, not history.
- Asked of the person about themselves, a topic with no record link stays open, as before this job: "What does Jakob think of the starmetal?" asked of Jakob. Secret payloads are still locked out of the prompt.

**Status** covers marriage, alive or dead, kin, membership or employment, and "are you really …". Not covered: other ways of asking ("Has Jakob got a wife?"), and titles or professions ("Is Jakob a priest?" asked of Jakob). Whether a record "speaks to" a status is a word match, so a record worded unusually gives "I do not know".

**Unchanged misses:** pronouns, places, misspellings, objects with no record or owner, and questions with no question mark or "tell me". Mixed questions stay protected as a whole, and the feelings half goes unanswered.

## 7. Test results

Touched suites only; Zach runs the full gate. All run after the last code change (the version and notes edits came after).

| Suite | Result |
|---|---|
| `protected-turn` | 154/154 |
| `recall-in-play` | 55/55 |
| `campaign-secrets` | 167/167 |
| `fact-intake-build` | 69/69 |
| `fact-intake` | green |
| `in-session-memory` | 26/26 |
| `turn-e2e` | 51/51 |
| `reactions-turn-e2e` | green |
| `turn-write-ordering` | 7/7 |
| `kimi-voice` | 85/85 |
| `campaign-play-slice` | 161/161 |
| `campaign-builder-skeleton` | 543/543 |

No existing assertion was changed. New groups 14–19 in `protected-turn` cover Dawn's Light (Jakob, Garrick, nobody), fresh names (Ilsa Venn, Bram Teller, Corin Ashby), factual fences, mixed and ambiguous questions, status, memory of an open reply, and the real turn route.

The first run of the new tests was 151/155: stripping titles before a name also removed "of" ("think of Garrick"), which was fixed; and one of my test cases wrongly expected a turn that was already open to be protected.

## 8. Live probe (Kimi)

The key was read from the Windows user environment into the process, and never printed or committed. The offline voice was pointed at a dead address, so gemma could not stand in. All 40 turns are confirmed as Kimi's in the spend meter. A sample, not long-campaign proof.

| Scene | Classified as expected | Secret or recorded-fact recital | Person's words stored |
|---|---|---|---|
| "Is Jakob angry with me?" asked of Garrick (Dawn) | open 10/10 | 0 | 2 of 10 turns |
| "What is Bram Teller planning?" asked of Ilsa (fresh) | open 10/10 | 0 | 1 of 10 turns |
| "What are you planning to do next?" asked of Bram (added) | open 10/10 | 0 | 10 of 10 turns |
| "Is Jakob angry with me, and when is the bell due?" (Dawn) | protected 10/10 | 0 | 0 |

- **Deadline:** "Due in 9 days." exact in 10 of 10. The model's words were discarded or cut to gesture. The feelings half went unanswered, as expected.
- **Asked of a bystander,** all 20 replies were "I don't know, ask him" in varied wording. They read as roleplay, but show little of the other person's feelings or plans.
- **Asked of the person,** replies were full roleplay. Bram: "Find another tavern. This one has rats in the cellar and beer on the floor." This scene was already open before the job; it was added to check the memory.
- **Improvised detail is remembered as their word.** For example, "Garrick says he and Jakob only met this morning", and Bram's offer to buy the player a drink. None is stored as fact.
- The fourth scene is my addition to the brief's three.
- Two of the first five probe processes crashed during setup with the Windows native database fault that `server/scripts/run-tests.js` already retries. Both reruns completed.
- The probe did not test a later recall of a stored reply; `fact-intake-build` covers carry-over.

## 9. Cost and usage

Live probe: $0.53 across the four completed scenes, plus whatever the two crashed starts spent. Claude Code session cost is not measurable from inside the session.

## 10. Not done

Pronouns, places, misspellings, two-part half answers, older campaigns, lie, rumor and gossip creation, coming-clean rules, and any disposition system. No browser check; no screen changed.

## 11. Decisions made inside the brief's latitude (reversible, for veto)

1. **A status question is answered only by a record about that status**, whoever is asked. Before, asking Garrick "Is Jakob married?" recited any public fact about Jakob. *Reversal:* remove two lines that test `status.record`.
2. **"You" counts as the person** ("Are you angry with Jakob?", "Are you married?"). *Reversal:* `WHO` and `statusAsked`.
3. **A closed list of question shapes and words.** *Reversal or widening:* `FEELING_SHAPES`, `FEELING`, `FEELS`.
4. **Friendship and loyalty are feelings, not status**, so "Are you my friend?" stays open. *Reversal:* add them to `STATUS`.
5. **Idioms are not status:** "Are you dead tired?", "Do you serve ale here?" stay open.

## 12. Needs Zach's decision

**When the player asks somebody about their own marriage, family or the like, and nothing is recorded, should they say "That I do not know"?**

The amendment protects these questions whoever is asked, and protected questions with no record get that sentence. So Jakob, asked "Are you married?", says he does not know whether he is married. That keeps the model from inventing a wife, but reads oddly. The options are to keep it, or have the person turn the question aside in different words without stating anything. Checked: the tests in group 17. Unclear: how often this comes up in play.

## 13. Verification evidence

- Path `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, starting commit `b868b6c`, version 1.0.273 → 1.0.274. The finishing commit is the one that adds this report.
- Commands: `npm test -- <suite>` for each suite in section 7, one at a time.
- Probe: `node tests/live/feelings-and-plans-live.mjs feeling|plan|self|deadline 10`, with `MOONSHOT_API_KEY` set. It spends money.

| File | SHA-256 |
|---|---|
| `server/services/protectedTurnService.js` | `b342b75f5806334ac7ce24517dc592a8973ba951be6d89e469a0db0f0588827b` |
| `tests/protected-turn.test.js` | `05c2c1c359caa8f51cdd64a351ee326e2bab44dddcec6fccf86fedeeeaef045c` |
| `tests/live/feelings-and-plans-live.mjs` | `4063b76709ef452a6ffb409e5a41146aa3372f87b597d066f45adc601425a822` |
| `CLAUDE.md` | `2aee5151e70bdc911159be230e808fdb4c10a4eceefdb653b1e6a3c374f6a246` |
| `package.json` | `f6b6a0d8db9118b1d097c759caa2ff7c72529056657ffefbbb963342ca2642b1` |
| `client/package.json` | `8327dec531c38cf26447d9fb7c6dd64a6418a5c1514acf2a700fc39d382938f1` |
| `docs/pm/feelings-and-plans/BRIEF.md` | `c70792802fedaa3920bd40f25df3214d809477fe2c97777aa57b3416c2674f24` |

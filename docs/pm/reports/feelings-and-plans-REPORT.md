# Report — feelings-and-plans: feelings, opinions, and plans stay open for roleplay

2026-12-19. Brief: `docs/pm/feelings-and-plans/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. Starting commit `7ec8917`, version 1.0.273. **No game code changed.**

## 1. Understanding

This is a solo D&D campaign game where the AI voices everybody and the engine owns the record. When the player asks a factual question, the engine states the answer itself. This job is meant to stop that happening to questions about a person's feelings, opinions, plans, or desires, so the person is played instead, and nothing they improvise gets written down.

**The live code contradicts the brief in one material way.** The brief was written on 2026-12-16. The fact intake build (`964079b`, 2026-12-19) came after it. Now, after an open turn where somebody is spoken to, a model call proposes what was said and the game stores it as that person's word (`server/routes/dmSession.js:3651`, `server/services/factIntakeService.js:421`). Opening feelings and plans turns would send their replies into that store. The brief says to write no feeling or plan record because the model roleplayed one, and the paste-in says an open reply is never written into the record. Shown in a test: see section 3.

Two smaller differences:

- The brief names `gemma4:12b` as the Dungeon Master. The code now defaults to Kimi (`server/services/localModels.js:133`) and falls back to gemma without a key. This PC's `.env` has no key, so it runs gemma, and **no intake records are written here today**. They start once a key is set. A live probe as the brief describes it would still test gemma, not Kimi.
- The brief expects "That I do not know." That is only one of the outcomes (section 3).

## 2. Verdict

**BLOCKED** before the classifier change, on one decision (section 12).

## 3. Audit before changes

### How a turn is classified today (`server/services/protectedTurnService.js`)

| Order | Check | Lines |
|---|---|---|
| 1 | The message asks something: `?`, "tell me", "I ask", "I press", and so on | 39, 49–51 |
| 2 | It has a question word (what, who, is, did, does, …) and is not an excused opener ("what do you think", "are you ready", "do you trust", …) | 40–41, 52–53 |
| 3 | Who is named. A name two people share is ambiguous | 70–94, 138 |
| 4 | "Others": named people who are not the one spoken to, unless written with `'s` | 139 |
| 5 | Objects, secret masks, jobs, promises, debts, "have we met", questions about the speaker's past | 150–164 |
| 6 | **Open** if none of 3–5 matched; otherwise protected | 166 |

No feelings or plan words are looked at. Naming another person is enough to protect the turn.

### Reproduction (disposable database)

"Is Jakob angry with me?":

| Asked of | Result today |
|---|---|
| Jakob | **open** (he is the one spoken to, so he does not count as a topic) |
| Garrick | protected, `answer`: `Garrick answers: “Jakob: template Looks after their own interests.”` The directive limits the model to gesture. Topics `person:2`, keys `fact:2` |
| nobody | protected, `unknown`: `Nothing you know settles that.` |

So the defect is real. It happens when the question is about somebody other than the one addressed. With a recorded public fact, the engine recites that unrelated fact instead of saying it does not know. (The "template …" wording is from the disposable test fill, as the fact intake report already noted.)

All thirteen open forms in the brief were protected when asked of Garrick. Asked of Jakob, all were open except the two that also name Garrick ("What is Jakob's opinion of Garrick?", "What does Jakob think of Garrick?"). "Are you angry with me?" and "What are you planning to do next?" were already open. "Is Marcus angry with me?" gave the clarification.

### The record collision (same test)

An unfenced plan reply was passed to the real `captureTurn`, with the model call stubbed:

- as a protected turn: nothing stored (`the engine stated it`);
- as an open turn: **stored**, speaker Jakob, basis `said`: "Jakob says he is planning to leave for the coast before the thaw."

It is stored as his word, never as fact. It can later be carried into his prompt, and the engine can quote it, attributed, when asked what was said or when the record has nothing else (`protectedTurnService.js:239–261`). Questions that are already open today are recorded this way whenever Kimi is live. This job would add more.

### Relationship records

- The protected turn reads recorded facts and claims, ledger events (met, died, promise, debt, item), quests, and secret masks. It has no kinship or marriage category.
- `npc_relationships` (disposition, trust) and `faction_standings` exist (`server/migrations/001_initial_schema.js:536`, `:737`). The protected turn does not read them.
- **Limit read from the code, not run:** "Is Jakob married?" or "Is Jakob dead?" asked of Jakob himself is open today, by the same rule (line 139) that leaves "Is Jakob angry with me?" open when asked of him. The brief expects these to stay protected, which holds only when someone else is asked.

### Ambiguity, masks, objects, dates

A shared name is never guessed (70–94, 272). Masks match by subject words, or a "hiding/secret" word (153–155). Objects come from a fixed word list, and count when somebody owns them or the record mentions them (26–29, 97–105). Deadlines come from promise events (161, 193–199). A carve-out placed at line 166 would sit after all of these and need not bypass any.

### Where tests can see the reason

The returned `diagnostics.topics`, and `ai_call_log.metadata.protected` for a protected turn. An open turn returns nothing. Tests to extend: `tests/protected-turn.test.js` (groups 10, 12, 13) and `tests/helpers/recallFixtures.js`.

## 4. Files changed

No code, schema, or migration. Added:

| File | Bytes |
|---|---|
| `docs/pm/feelings-and-plans/BRIEF.md` | 20100 |
| `docs/pm/feelings-and-plans/audit-repro.js.txt` (the scratch test, kept as evidence) | 3350 |
| `docs/pm/reports/feelings-and-plans-REPORT.md` | this file |

**Back up first:** run `npm run backup` before starting the server on the real database. Migrations 130, 131, and 132 may still be unapplied there. The real database was not touched.

## 5. What was built

Nothing. The game behaves as it did at `7ec8917`.

## 6. Classifier boundary and limits

Unchanged. See section 3.

## 7. Test results

No suite was run as a gate, since no code changed. The scratch audit ran on the runner's disposable database and was then removed from `tests/`. Zach runs the full gate.

## 8. Live probe

Not run.

## 9. Cost and usage

No paid model calls. Claude Code session cost is not measurable from inside the session.

## 10. Not done

The carve-out, its tests, and the probe. Pronouns, places, misspellings, two-part half answers, older campaigns, and lie creation remain as the brief lists them.

## 11. Decisions made inside the brief's latitude

None.

## 12. Needs Zach's decision

**When somebody answers a feelings or plans question in open roleplay, should the game remember that they said it?**

Since the brief was written, the game gained a memory of what people say. It stores "Jakob says he is planning to leave" as Jakob's word, not as fact. Your instruction for this job says an open reply is never written into the record.

- **A. Remember it as their word (recommended).** Jakob can recall and stand by what he told you. It is never treated as true. This already happens for open questions when Kimi is the voice, and it needs no extra work. The cost: a mood or plan the model improvised can come back later as something Jakob said.
- **B. Do not store the person's side of these turns.** Nothing improvised is kept. The cost: Jakob forgets what he told you once it leaves the recent talk. It needs a small extra change. Questions already open today, such as "What are you planning to do next?", would have to be included to behave the same way.

Checked: the capture code and a test showing both outcomes (section 3). Still unclear: whether your "never written into the record" meant never written as fact, or never written at all.

The classifier change is the same under either answer.

## 13. Verification evidence

- Path `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, starting commit `7ec8917`, version 1.0.273 (unchanged). The finishing commit is the one that adds this report.
- SHA-256: `BRIEF.md` `6614febd75cc0ceaeeb53a2c2b921332a0f06c9d3f1d0e8997cbbb4afd407ca1`; `audit-repro.js.txt` `68092f585971dc942b1ca2da02218125f9a862c57afed850219d60cec4d3c343`.
- To rerun the audit: copy `audit-repro.js.txt` to `tests/zz-scratch-feelings-audit.test.js`. The runner prints output only on failure, so run the file with node, with `TURSO_DATABASE_URL` pointing at a file under `.test-tmp/`. It refuses any other database. Delete the copy afterwards.

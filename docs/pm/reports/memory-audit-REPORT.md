# Report: audit of the game's memory (2026-12-22, build v1.0.288)

Auditor: Claude Code (Opus 5.6), at Zach's direct request. There was no PM brief. Evidence: `docs/pm/memory-audit/`.

**When to use this:** Zach wants the memory job run after the DM-instructions work (`dm-instructions-audit-REPORT.md`). This report is the input for that brief.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, dice and record.

**The job.** Report on what the game saves, what it reads back, and when. Zach's description of the problem:

> "There's often far too much of it and the AI doesn't know what's worth saving and what isn't. Bree saying her shop once flooded is largely irrelevant unless she's talking about how a result of that flood is relevant to today."

**What I looked at.** The saving and reading code, every memory saved in the 15 live test games of 2026-12-22, one real prompt, and two free simulations of a long campaign.

**Difference from earlier jobs.** Earlier jobs each built or tested one kind of memory. The ones I read did not look at all of them together.

## Verdict

**AUDIT COMPLETE. Nothing built, no game file changed.**

**Zach is right, and there is a second half to the problem.** The game saves too much. It also has no good way to pick out what matters later, so ordinary talk crowds out the important things.

| Priority | Finding |
|---|---|
| 1 | In the four games with a second session, the step that reminds characters of past talk never ran in that session (0 of 44 turns) |
| 2 | When ordinary memories pile up, an important one is lost unless the player happens to use the right word |
| 3 | Nothing asks "does this matter later?" when saving what people say |
| 4 | Facts pile up and are not replaced, so old and new versions are both sent as true |
| 5 | The same fact is saved in several places and sent several times |
| 6 | Things that never happened are saved as if they did |

## How memory works today

| Memory | What it holds | Who writes it | When the DM sees it |
|---|---|---|---|
| **Engine record** | What happened: people met, jobs, deaths, promises, debts, items | The engine | Every turn, up to about 1,200 tokens |
| **Things heard** | What people and the player said | A paid Kimi call after most turns, up to 8 items a turn | Only when the engine knows who is being spoken to and is not answering the question itself. Up to 900 tokens |
| **Story facts** | 5 to 15 facts a session | The local AI, at session end | In the prompt built at session start, headed "DO NOT CONTRADICT". Up to 20,000 tokens |
| **Summaries** | A recap of each session | The local AI | The last 10 sessions, with older ones condensed |
| **Notes and personal memories** | End-of-session notes | The local AI | The newest 4,000 and 2,000 tokens |

A token is about four characters of text.

**The engine record is the sound one.** It holds only what the engine saw happen. The problems below are mostly in "things heard" and "story facts".

## Findings

### A. What gets saved

**A1. There is no test for "does this matter later?"** The instructions for things heard already rule out small talk, jokes and greetings. They do not ask whether a fact has any bearing on the present. The 15 games were short, and still saved 121 things heard. Examples:

- "Glowkindle says the cellar is the other way."
- "Kala says she is moving grain today before the cart is needed elsewhere."
- "Shaena Thistletop says her name is Shaena Thistletop."
- "Glowkindle says his tenants have been eating rent-free." This was a joke about the rats.

**A2. The story-fact step has a quota.** It is told to extract 5 to 15 facts from every session, so a quiet session must still produce five.

**A3. Importance ratings do not separate much.** Every new person is rated "major" by instruction. Of the 21 story facts saved, 15 are "major". The fact that the town has an inn, a shop and a healer was rated major, minor and flavor in different games.

**A4. Things that never happened are saved.** "The player bought rope and a few days of food" was saved in 6 games. No purchase went through in any of them: every hero still had 40 gold and the same pack. The player had said they wanted to buy, and that was saved as done.

**A5. Passing states are saved as lasting ones.** "Giant rats are currently destroying barrels" has no end date. "The player's shoulder was cut open and needs seeing to" stayed on file after treatment.

**A6. The same thing is saved more than once.** In one game Glowkindle's description of the town was saved twice as a thing heard and once more as a story fact. The engine's own town record holds it too.

### B. What gets read back

**B1. In return visits, characters were never reminded of past talk.** The reminder step ran on 22 of 116 turns, all in a game's first session. It carried nothing, which is expected there because the conversation was still in view. In the four second sessions, where it matters, it ran on 0 of 44 turns.

The likely cause is the fault in the DM-instructions audit: the engine often does not know who is being spoken to, or answers the question itself. Summaries and story facts were still sent in those sessions. **DM-instructions job 1 should fix much of this, so measure again after it.**

**B2. Important memories get buried.** I gave Bree one memory that matters: her brother was taken by men at the north bridge. Then I added ordinary memories around it and asked five questions.

| Ordinary memories added | "What do you know about the north bridge?" | "Is anything troubling you?" | "Do you need help?" | "How is your family?" | "How is trade?" |
|---|---|---|---|---|---|
| 0 | Found | Found | Found | Found | Found |
| 50 | Found | **Lost** | **Lost** | **Lost** | **Lost** |
| 200 | Found | **Lost** | **Lost** | **Lost** | **Lost** |
| 1,000 | Found | **Lost** | **Lost** | **Lost** | **Lost** |

The choice is made by matching words, then favouring what the player said, then taking the oldest and newest. Importance plays no part, because things heard have no importance rating. "Family" does not match "brother".

This is a simulation with memories I wrote. It shows how the choosing works, not how often it happens in play.

**B3. A newer fact does not replace an older one.** I saved "Bree keeps the shop", then "Bree has sold the shop and left town", using the game's own code. Both stayed active, and both would be sent under "DO NOT CONTRADICT". A note in the code says older facts are replaced. For ordinary facts about people and places, they are not.

**B4. The same fact is sent several times.** After one real session, the story-fact section had 11 lines but only 5 different facts. In the simulation, repeats filled about half the section by 25 sessions.

**B5. The section fills up, then drops the oldest.** With 10 facts a session and a 13,000-token limit, it was full by about 25 sessions. By 50, a small event from the first session was gone. That can be fine for a small event. The trouble is that space goes to repeats and trivia, with no check on whether a fact was ever used.

**B6. Two memories each claim to be the authority.** The prompt puts story facts first. The engine record says it is right over any summary or note. The engine record should win.

### C. What it costs

The call that saves things heard was about 20% of live spending in the 12 scored games ($0.37 of $1.90). It took 11 to 14 seconds, after the player already had the reply.

## Recommended design

This is my recommendation. It has not been built or tested.

**1. Save only what passes one question: "Would this change what somebody does or says later?"**

| Keep | Let go |
|---|---|
| Promises, debts, threats, requests for help | Small talk, jokes, figures of speech |
| Something wrong now, and its cause | Anecdotes with no effect on today |
| Lasting changes: a death, a move, a shop sold | What somebody is doing this minute |
| Secrets told, and who heard them | Facts the engine already holds |
| Nothing about the hero here: that goes to the hero record (see below) | Directions and descriptions of places already on record |

Bree's flood is let go. "The flood ruined my stock and I owe Snorri for the repairs" is kept, because of the debt.

**2. Saving nothing is a good answer.** Remove the 5-fact minimum.

**3. The engine alone records actions.** Purchases, payments, injuries and travel come from the engine record, never from what was said.

**4. One fact, one place.** A new version replaces the old one. Passing states end when the engine sees them end.

**5. Let unused memories fade.** Something minor that is never mentioned again stops being sent. It is hidden, not deleted (Zach's ruling). If the player brings it up, it returns and counts for more. The player's interest is the best sign of what matters. Deaths, promises, debts and secrets never fade.

**6. Send less, chosen better.** For the person being spoken to: open business with the hero first, then what fits the topic, then a few recent things. Open business is sent even if no word matches. Each fact is sent once.

**The trade-off:** the game will sometimes forget an anecdote, and a character may later tell it differently. I think that is a small price. Forgetting a promise is not.

## Suggested scope for the job

Run it after the DM-instructions work and, I suggest, after the hero record. In this order:

1. **Measure again** whether reminders now reach the DM on return visits. If not, fix that first. Better saving is wasted if nothing is read back.
2. **Clean up what is sent:** no repeats, new facts replace old, the engine record wins. This needs no paid calls to build.
3. **Tighten what is saved:** the one-question test, no quota, no actions taken from talk.
4. **Choose by importance, and add fading.** Faded memories are hidden, not deleted.
5. **Connect the hero record,** so hero facts are saved there and read from there.

**Suggested pass/fail tests**

| Test | Pass |
|---|---|
| Plain anecdote told | Not saved |
| Anecdote with a present-day effect | The effect is saved |
| Player says they want to buy, and no sale happens | No purchase saved |
| The brother test above, with 1,000 ordinary memories | Found on "Is anything troubling you?" and "Do you need help?" |
| A fact changes | Only the new version is sent |
| Any prompt | No fact appears twice in the story-fact section |
| Return visit, live | The character uses something from the earlier session |
| Promises, debts, deaths and secrets after 50 simulated sessions | None lost, and no secret reaches the wrong person |

## Files changed

No game files. Added: this report and six evidence files in `docs/pm/memory-audit/`.

## Test results

The test suite was not run, because no game code changed. The checks here are measurements, not pass/fail tests.

## Cost and usage

$0. No paid AI calls. The $0.37 and $1.90 above come from the earlier live-test job.

## Not done, and limits

- **No long campaign was available.** The live games had one or two short sessions, in one adventure. The long-campaign results are simulated.
- **The test games used the same scripted player lines,** so repeats between games prove nothing. Finding A6 counts repeats within one game only.
- **Which memories are trivia is my judgment.** All 121 things heard and 21 story facts are in `saved-memories.txt` for anyone to check.
- **I did not measure how often a missing memory hurt a reply,** or audit the quality of the summaries and notes.
- **The 13,000-token limit in the simulation** is the figure in the game's own code notes. The real limit changes with the prompt and can be up to 20,000.
- **The live database was not used.** All checks ran on copies of throwaway test games.

## Decisions made

| Decision | Cost to reverse |
|---|---|
| Report only, no fixes | None |
| Recommended waiting for DM-instructions job 1, since B1 probably shares its cause | None, the order can change |

## Zach's rulings (2026-12-22)

1. **A faded memory is hidden from the DM, not deleted.**
2. **Hero information gets its own system.** Zach's words: "We need a fully separate way of recording hero information. I want to build that as its own system and then integrate it into the memory system."

## The hero record: a separate job

This section is for Muse to brief from. Nothing here is built.

**Where hero information lives today**

| Place | What it holds | Limit |
|---|---|---|
| Character sheet | Backstory, personality, ideals, bonds, flaws | Sent to the DM as part of the hero's description |
| Personality memories | What the local AI noticed about the hero, up to 5 a session | One growing block of text. The DM sees only the newest 2,000 tokens |
| Things heard | What the player said in conversation, and who heard it | Mixed in with everything else |

There are also older tables for a parsed backstory and a biography. I have not audited how they are used.

**What the test games show.** 41 of the 121 things heard came from the player. They mix lasting facts ("his name is Edric") with errands ("plans to look for Bree") and false ones ("bought rope"). The four games that ran the personality step saved no personality memories. The scripted player revealed little, so that alone does not show a fault.

**What the brief should settle**

- **What counts as hero information.** I suggest past, family and ties, beliefs, fears, likes, goals, and lasting changes. Errands, injuries and purchases stay out.
- **Who in the world knows it.** The DM knowing the hero's past must not mean every shopkeeper does. Things heard already track who heard what; the personality memories do not.
- **What happens when the hero changes, or the player contradicts an earlier statement.**
- **Whether the player can see and correct the record.** I recommend yes, since it is their character.

**Suggested order:** DM-instructions work, then the hero record, then the memory job, which connects the two. Building the hero record first gives the memory job a place to send hero facts. Zach has not ruled on this order.

## Needs Zach's decision

Nothing now. The questions above belong in the hero record brief.

## Verification evidence

- Branch `phase-4-hybrid-combat`. Audited code: commit `83c55a6`. This report was first pushed in `c1729fe`; Zach's rulings were added in a later commit.
- Repo path: `D:\DnD Meta Game\dnd-meta-game`
- **Code behind the main findings:** `server/services/factIntakeService.js` (saving and choosing things heard), `server/services/storyChronicleService.js` (story facts: `recordCanonFact`, `getRelevantContext`), `server/routes/dmSession.js` line 2646 (when reminders run).
- **To see it at `:5173`:** nothing to see, since no game code changed.

| Evidence file | Shows | SHA-256 |
|---|---|---|
| `saved-memories.txt` | Every memory saved (A1 to A6) | `6be858de340485841b53be53fae023f3953860b23d7cbc1f9d87c485690ebae8` |
| `recall-use-in-live-runs.txt` | When reminders ran (B1) | `5baa67bc36885bcda8034ee4c91b1ca7c74d342bf83d0acd23cbca3655a69282` |
| `recall-probe-output.txt` | The brother test (B2) | `df8e8bc27bc3ff8faf2493c9d804ce29b427212735c1cf5ea7a478ad8f131d04` |
| `recall-probe.mjs.txt` | Script for the brother test | `a72b66557d7dbcd50bf54ed1f36f3acfa4acf4d46327822db0074fb1afe10e40` |
| `session-start-probe-output.txt` | Replacement, repeats and filling up (B3 to B5) | `59a7c9884510d77413ecd2440c362414633f1625077ecf103633a85fd49193b4` |
| `session-start-probe.mjs.txt` | Script for those checks | `af4fb9080ffaca8e250a86f22e76b08bb4eab25675cb7798daa02ac83c879c33` |

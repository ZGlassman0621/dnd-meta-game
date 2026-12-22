# Report: audit of the DM's instructions (2026-12-22, build v1.0.288)

Auditor: Claude Code (Opus 5.6), at Zach's direct request. There was no PM brief. Evidence: `docs/pm/dm-instructions-audit/`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, dice and record.

**The job.** Zach asked four questions about our instructions to the DM. Where are we hurting ourselves? Where are we stifling the AI? Where are we over-enabling it? Where are we not telling it enough?

**What I looked at.** The full prompt from a real test game, the notes the engine adds to each turn, the code that edits the DM's replies, and the 15 live runs from the live DM test.

**Difference from earlier jobs.** Each earlier job tested one rule. None of the briefs or reports I read reviewed the instructions as a whole.

## Verdict

**AUDIT COMPLETE. Nothing built, no game file changed.**

**The main problem is that the engine speaks for the characters too often.** The second is that the prompt is long, carries much that does not fit the moment, and contradicts itself in places.

| Priority | Finding | Type |
|---|---|---|
| 1 | The engine answers many ordinary questions itself, in the wording of a database | Stifling |
| 2 | Characters are told never to fill a gap, while the world rule tells the DM to fill gaps | Stifling, contradiction |
| 3 | Combat rules are 28% of every prompt, even when nobody is fighting | Hurting |
| 4 | The prompt gives opposite orders on rolls, death saves, healing and quests | Hurting |
| 5 | The hero's location and shelter are wrong in the prompt | Hurting |
| 6 | No way to charge for a healer, a room or a meal | Too little instruction |
| 7 | The shopkeeper speaks before the DM knows the stock | Too little instruction |
| 8 | The DM sets healing amounts and travel times freely | Over-enabling |

## Findings

### A. Where we are stifling the DM

**A1. The engine answers for the characters.** When a question looks factual, the engine writes the answer. The DM may add only a gesture.

I put 28 ordinary player questions through this check, on a copy of a test game, mostly as if speaking to Bree the shopkeeper. **The engine took over 20 of 28.** In 17 it wrote the whole answer. In the other 3, about the person's own life, the DM may propose an answer, which the engine checks. Real output:

| Player asks | Engine's line |
|---|---|
| "Is there any work going? A job, anything?" | Bree Sunmeadow answers: "The job 'The Beer Cellar' has been asked and not yet taken." |
| "When did Rani come to town?" | Bree Sunmeadow answers: "Rani: Rani, Healer, of The small town. Rani: Rani tends wounds and common illnesses from a narrow stone house beside the inn." |
| "What is Glowkindle like?" | "That I do not know," Bree Sunmeadow says. |
| "Do you remember me?" | Bree Sunmeadow answers: "We have met." |

The second answer does not even address the question. In live play the last one was worse: the engine did not know who was being spoken to, and said "Nothing you know settles that" in 4 of 4 return visits.

*Limit:* I chose the questions, so 20 of 28 is not a rate for normal play. In the live runs, few turns asked questions like these.

**Why it exists, and why it is worth revisiting.** It stops the DM inventing facts and leaking secrets, and both problems were real. But it was built on 16 December for the small local model. Kimi became the DM on 18 December, and that job was told to leave the control alone. Later live checks ran Kimi with the control on. I found no test of whether Kimi still needs all of it. The Kimi report (`kimi-integration-REPORT.md`, "Engine findings for the PM") also noted that it "reads out raw record lines".

*Code:* `server/services/protectedTurnService.js`, lines 300 (decides), 595 (gesture only), 652 (builds the reply).

**A2. Characters may not fill gaps, though the DM may.**
- World rule: "Where it is silent, the world is yours to fill" (`worldRules.js:221`).
- Note added when the engine knows who is speaking: "Where it has no answer they do not know: they say so in their own way, and neither guess nor make one up" (`campaignKnowledgeService.js:331`).

So a townsperson asked about something small and unrecorded is told to know nothing.

**A3. Listening asks for a dice roll.** "I listen to her story", "I study her face" and "I examine the wares" each add an instruction to call for a skill check (`dmPromptBuilder.js:2970`). "I look around the room" does not.

### B. Where we are hurting ourselves

**B1. Much of the prompt does not fit the moment.** The sample is 82,044 characters, sent on every turn.
- The combat section is 23,202 characters (28%). None of the 15 live runs had a fight, and it was sent regardless.
- One paragraph in it is over 14,000 characters long.
- The hero was a level-1 fighter, and the prompt included the Artificer class rules.
- It names 97 different engine commands. The DM used 8 of them across 135 turns.

**B2. It gives opposite orders.** Line numbers are in `dmPromptBuilder.js` unless stated.

| Topic | One place says | Another says |
|---|---|---|
| Asking for a roll | "call for it and STOP" (2621) | "You don't need to STOP after asking for it" (2638) |
| Death saves | "The system rolls these" (2212) | "The engine asks the player for each death saving throw d20" (2307) |
| Healing spells | Use the HP marker for "every spell of healing received" (2199) | Never apply "its healing with HP_CHANGE" (2300) |
| Naming dice | "never tell the player what dice to roll" (2292) | "telling the player exactly what to roll" (2300) |
| Quests | "Introduce complex subplots" (2587) | "start no other" (`campaignChapterService.js:713`) |

**B3. Its examples break its own rules.**
- It lists Lyra, Marta and Elara as overused names to avoid (2408). The prompt then uses them 16, 8 and 3 times, counting that list.
- It says never to refer to anything later than the campaign's year, -360 DR. It then mentions Waterdeep as an example (2322). The brewery's design notes say the coast's great cities "are not there yet". The DM named Waterdeep in 2 of the 15 runs (`death-2`, `death-3`).

**B4. It states stale or conflicting facts.** In one prompt, with the hero in town:
- "Current Location: Wizard's Tower Brewing Co." (line 504 of the sample), while the chapter record correctly says the small town.
- "Shelter: Building/Inn" (line 700) and "Shelter: None (exposed to elements)" (line 707).
- "HP: 8/12" (line 500) and "Hit points: 12/12" (line 735). A note there does say the second one wins.

### C. Where we are over-enabling the DM

| | Evidence (transcripts in `docs/pm/live-dm-test/transcripts/`) |
|---|---|
| **C1. Healing amounts** | The prompt gives no limit for a town healer. The DM restored 4, 8 and 12 HP. |
| **C2. Travel time** | `beyond-1`: about 2 hours out, then 3 days back on the same road. |
| **C3. Opening shops** | `level4-2`: the engine had rolled no shop, and the DM opened a stall with a working shop screen. |

### D. Where we are not telling it enough

- **D1. Payment for services.** The game has no command to charge for a healer, a room or a meal. Prices are spoken and never taken. The purse stayed at 40 gp in every live run.
- **D2. Shop stock.** The DM must open the shop first in its reply, and receives the stock only afterwards. Bree said "Rope and food for the road? I can manage that", and her stock had neither. Of the 7 shops opened, none was stocked with food and 5 had no rope.
- **D3. What a good DM does.** The prompt uses "never" about 90 times. It has good advice on dialogue and description, but little on pacing, raising stakes, or giving ordinary townsfolk wants of their own.

## Recommended work, in order

Each step is its own job. The order matters: step 5 would be buried if it came first.

| Step | What changes for the player | Fixes |
|---|---|---|
| 1. Give characters their voices back | People answer in their own words. The engine supplies the facts and the limits. | A1, A2 |
| 2. Send only what the moment needs | A more focused DM. Combat rules go in for fights, and class rules only for that class. | B1 |
| 3. Clean up contradictions, examples and stale facts | Fewer rule slips and out-of-era names | A3, B2, B3, B4 |
| 4. Close the engine gaps | Services cost money, healing and travel are consistent, shops match what is said | C1–C3, D1, D2 |
| 5. Add a short section on good DMing | Better pacing and livelier people | D3 |

### Suggested scope for step 1

**In play:** the player asks Bree about work, and Bree mentions Glowkindle's rats the way a shopkeeper would.

**What changes**
- For ordinary questions about recorded people, places, jobs and past meetings, the engine gives the DM the facts, and the DM voices them.
- The engine learns who is being spoken to from the DM's last reply as well as from the player's words. If two or more people could be meant, it does not guess.
- A speaker may add detail, but may not change anything already true about the world (Zach's ruling, 2026-12-22). New places and people still have to be written down through the world rules.

**What stays locked:** secrets, deaths, debts, promises, and what a person could not know.

**Acceptance**
- A live before-and-after comparison on Kimi, with the same questions and at least 3 runs of each.
- A set of questions that try to pull out secrets. Any increase in leaks fails the job.
- No recorded fact is changed or contradicted, in any run. Added detail is not a failure.
- No answer reads like a database line.

**This replaces proposal A in the live DM test report.** That proposal would fix only who is being spoken to. "Do you remember me?" would still get a stiff "We have met."

## Files changed

| File | | Content |
|---|---|---|
| `docs/pm/reports/dm-instructions-audit-REPORT.md` | new | This report |
| `docs/pm/dm-instructions-audit/prompt-sample.txt` | new | The full prompt from test run `town-1`, as it stood at the end of session 2 |
| `docs/pm/dm-instructions-audit/question-probe-output.txt` | new | All 28 questions and the engine's lines |
| `docs/pm/dm-instructions-audit/question-probe.mjs.txt` | new | The script behind them, for reference |
| `docs/pm/dm-instructions-audit/prompt-measurements.txt` | new | Section sizes and word counts |

No migrations and no version bump.

## Test results

The suite was not rerun, because no game file changed. The last full run, earlier today on the same game code, was 325 of 325 files green with 25,660 assertions passed.

## Cost and usage

No paid calls. The question check ran on the PC, using the local model for one step. Claude Code's use of the $30 monthly cap cannot be measured from inside the session.

## Not done / still open

- **Fights were not tested live.** The combat rules were read, not played, so there may be more to find there.
- **Long campaigns were not tested.** The longest live run was 19 exchanges over two sessions.
- **No fix has been proven.** That these changes will improve play is my judgment until a before-and-after test shows it.
- **Secrets were not tested without the control.** How well Kimi keeps them alone is unknown, and step 1 must measure it.
- **The setup for other campaigns was not checked.** The sample is one brewery campaign with one fighter.

## Decisions made

| Decision | To reverse |
|---|---|
| Reported findings only, and fixed nothing, not even plain contradictions | Commission step 3 |
| Put the characters' voices ahead of the prompt clean-up, because it affects play most | Swap steps 1 and 2; they do not depend on each other |

## Needs Zach's decision

**Decided by Zach, 2026-12-22: yes.** In Zach's words: "Adding detail is fine. Changing details about the world isn't." Nothing else is waiting on Zach. The question as it was asked:

1. **May the DM, rather than the engine, speak the answers to ordinary factual questions?** Today the engine speaks them, by an earlier decision made to stop invented facts. The change would make people sound like people. The risk is that the DM sometimes adds or bends a detail. Secrets, deaths, debts and promises would stay with the engine either way. I recommend yes, provided the live leak test passes.

## Verification evidence

- Repo `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`. Audited at commit `b0ef8b3`; game code last changed in `ebedb14`.
- Dates: engine takeover `755e81d` (2026-12-16), Kimi as main DM `76fb2e9` (2026-12-18).
- Live database `local.db`: unchanged, 5,488,640 bytes, last modified 2026-12-20 22:56:40.
- `:5173` steps: none. Nothing visible changed.

| Evidence file | SHA-256 |
|---|---|
| `prompt-measurements.txt` | `f08d40fe0aa86fef835ad8818333704fca8158f2a28a5461827f55563fdf10c7` |
| `prompt-sample.txt` | `ddfa810b5fb7030650f28e2db7156ec26d99d0de444c9471812e7ebbe2ac2ce5` |
| `question-probe-output.txt` | `992bc8174bbfc7f1d3d6d6a966f86d3064c577783f1dec23783e738e1d85e0bb` |
| `question-probe.mjs.txt` | `4105ffc7dd4da1705562c66d25f07a4f640dc6873a0f1702c404d9441df5b50b` |

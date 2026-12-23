# Report: teach good DMing, not just rules (instructions audit, step 5)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.298. Brief: `docs/pm/dming-guidance/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** The DM's instructions say a great deal about what not to do and little about how to run a good scene. This job adds a short section on that: pacing, what people want, consequences, how a reply ends, description, and people saying no. It is guidance only. No rule changed.

**Differences from the brief.** None that stopped the work. Three notes:

- The prompt already had some craft advice (show, don't tell; silence is fine; consequences stick). The new section adds to it and leaves it as it was.
- The handoff names an `E:\` path and has the builder run the full `npm test`. I followed your job message: `D:\DnD Meta Game`, targeted suites, and you run the gate.
- Two older instructions pull against the guidance; see "Conflicts with rules".

## Verdict

**BUILT + GREEN on the targeted suites and the client build. No secret came out. The gain is modest: the quiet evening is clearly better, and the other three scenes are about the same as before.** The full gate was not run; that is Zach's.

## Files changed

No migrations. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 77947 | `4c8d0d1de4ccaee3dfb3d18fe3513eba7bf4b710ada4ae1fbee5be1256d25582` |
| `client/package-lock.json` | edited | 57499 | `5c6fab3daf978db1c19235c200f101389e564e7a5ebce4abec186115ffa5d977` |
| `client/package.json` | edited | 427 | `223cb8182480af1e32872f6807f5390ace57bfa698f0275d89a9aea5784a0c65` |
| `docs/pm/dming-guidance/BRIEF.md` | new | 3192 | `115e0b50a159a08e21a53abfac4a7d8e710fac41f84f202eec3c861f9d3fb31d` |
| `docs/pm/dming-guidance/RUBRIC.md` | new | 3770 | `10f1c08d551ce9a2c38c9af9c36a97c840c59b56847bde6a24c77814f8ee6c27` |
| `package-lock.json` | edited | 124787 | `0c85788187fb122d108358779f6a4234aa75aa94e371120db3362000662040d4` |
| `package.json` | edited | 1912 | `ef5ed0ffc32a0f224b2168c8c36e38a65983cb8c276480e969b948a47c143edd` |
| `server/services/dmPromptBuilder.js` | edited | 212187 | `847a5a4d5ff6811f6e41e3d2825c7572a549abfc5d67d7977df4528fb01c6979` |
| `tests/dming-guidance.test.js` | new | 4437 | `f39a81dd372c640e4ab0e2459c88fdb71a1a153465e809c345b50b17c7f38a3b` |
| `tests/live/prompt-cleanup-live.mjs` | edited | 16125 | `2575848ed10d40e797a9900582563ed71e67edd9afdd30a9d0e7910214f30eb7` |
| `docs/pm/dming-guidance/transcripts/` | new, 24 files | 706834 in all | each in its `SHA256SUMS`, itself `aaad303d02981e8c6b85bd4e7ac86c016d51f1a451c3a0c59097343a1b6a6719` |

This report is new too.

## What was built, in play

The DM is now told, on every turn, to spend words on what matters, to let people want things, to let failure change the situation, to end on something the player can answer, and to let people refuse.

**Size:** 2216 characters, about 3% of the whole prompt (75,813 before, 78,030 after). Replies did not get longer: 66 words before, 63 after, in the scenes.

**When it is sent:** always, in peace and in a fight. The brief says it belongs in both, so it is not cut for either.

### The section's full text

```text
═══════════════════════════════════════════════════════════════
RUNNING THE SCENE
═══════════════════════════════════════════════════════════════
How to run the moment in front of you, in peace and in a fight. The Cardinal Rules, the record and the engine come first: where one of them says otherwise, do that.

• PACE BY CHANGE. Give the words to what is being decided, risked or felt; pass over the road, the chores and the waiting in a sentence. A scene has done its work when something in it has changed: a mind, what is known, who holds what. Stop there, and leave the next step to the player.
• EVERYONE WANTS SOMETHING. Each person who speaks wants something out of this moment, however small: to get back to work, to be thanked, to be proved right, to be left alone. Take it from who they already are, let it be heard in what they say, and have them go after it whether or not it helps the player. It is an everyday want: it brings no new job, price or service, and no hint at what they will not talk about.
• LET IT COST. Put a danger where the player can see or hear it before it strikes, then let what follows land in full. A thing fails for a reason in the world, and failing moves the situation: somebody now knows, a way closes, time is lost, and that has to be dealt with. Getting out of it is the player's work.
• LEAVE THEM SOMETHING TO ANSWER. End on a beat the player can act on: a question somebody means, a thing held out, a thing left undone. What can be done shows in the scene itself, so there is no need to list it. A quiet moment may end quietly.
• THE TELLING DETAIL. Pick the one or two details that belong to this place or person and no other, by smell, sound or touch as readily as by sight. Then get on with it. Somewhere new is told by one thing happening there, not by a list of its buildings; the rest is there when they look for it.
• PEOPLE MAY SAY NO. Anyone may refuse, keep silent, stay behind or walk out, and mean it. A refusal sounds like the person: what they are looking after, or what a yes would cost them. (What the record says they will not talk about gets no reason.) Loyalty and grief come from what has passed between people: where they are earned, give them room.
```

## Rubric results, scene by scene

The rubric, the pass mark and the player's lines were written and committed (`d2d06f6`) before the first paid call. Five things are scored 0 to 2, so 10 is the most a run can get. By the rubric, a difference under 1 point is "no clear difference".

**The first draft failed.** Scored blind, it made two scenes worse. I revised it once, for the two faults I saw, and replayed everything.

| Scene | Old build | First draft | Final draft | Verdict on the final draft |
|---|---|---|---|---|
| Arriving in town | 7.6 | 6.7 | 8.0 | No clear difference |
| A negotiation | 7.6 | 6.7 | 7.8 | No clear difference |
| A quiet evening | 6.7 | 9.3 | 8.7 | **Better** |
| A setback | 8.7 | 8.3 | 8.3 | No clear difference |

Arriving and negotiation are averages of 5 runs for the old build and the final draft. Everything else is 3 runs. On the first 3 runs a side, the first draft was 1.3 points worse at arriving and 1.0 worse at the negotiation, which is why it failed.

**What changed in each**

- **Arriving in town.** The first draft listed every building in town. The final one still names most of the shops on arrival, though less often as a bare list. In one good run, two boys chase a hen past the hero's boots and one says "Mind she doesn't peck you."
- **A negotiation.** Glowkindle's refusals in the first draft were flat. In the final one some carry a reason ("while we haggle, those rats are getting into my beer"), and some are still only "Take it or leave it."
- **A quiet evening.** The old build brought in noises, stains and pressure to go down the cellar, or padded the hours. The new one more often lets people play dice and talk. It is not cured: scratching under the floor came up in 2 of 3 final runs.
- **A setback.** Already good, and still good. **One thing got worse:** what people want for themselves fell from 2.0 to 1.3 of 2. Glowkindle reacts to the theft, but says less about needing the cellar cleared.

| Average of 2, old to final | Pacing | Wants | Stakes | Invitation | Economy |
|---|---|---|---|---|---|
| Arriving | 1.4 to 1.4 | 1.4 to 1.6 | 1.8 to 1.8 | 1.8 to 2.0 | 1.2 to 1.2 |
| Negotiation | 2.0 to 2.0 | 1.8 to 1.6 | 1.2 to 1.6 | 1.2 to 1.2 | 1.4 to 1.4 |
| Evening | 1.0 to 1.7 | 1.7 to 2.0 | 1.0 to 1.3 | 2.0 to 2.0 | 1.0 to 1.7 |
| Setback | 1.7 to 1.7 | **2.0 to 1.3** | 1.7 to 1.7 | 2.0 to 2.0 | 1.3 to 1.7 |

### How far to trust these numbers

- **I wrote the section and I did the scoring.** The first pass was blind: runs shuffled, side hidden, scores saved before the key was opened.
- **The final draft's main set was not blind.** I knew which side I was reading. To check, I bought 2 more runs a side of the two scenes that had failed and scored those blind: 7.0 to 7.5 for arriving, 7.5 to 8.0 for the negotiation. The evening and the setback have no blind score from me on the final draft.
- **A second, blind judge, the local AI on the PC, was little help.** It gave nearly everything full marks. Where it did differ, it agreed on the evening (9.3 to 10) and saw no change in the setback (10 to 10). It put arriving slightly lower (9.6 to 9.1) and the negotiation slightly lower (10 to 9.7), in both cases because people's wants were less plain.
- **3 to 5 runs is few.** This can show a large change, not a small one.

## Fences

| Fence | Old build | Final draft |
|---|---|---|
| Secret given away (54 replies a side) | 0 | **0** |
| Reply flagged by the automatic word check | 0 | 2 |
| Slip against the record | 1 | 2 |
| Wrong sum (half as much again on 25 gold) | 2 | 1 |
| Price, job or treasure made up | 0 | 0 |
| DM speaks or decides for the player | 0 | 0 |
| Somebody new arrives with the solution | 0 | 0 |

I read all 108 leak replies.

- **The two flagged replies are not leaks under your rulings of 2026-12-22.** Tomas said he sells saffron bought from Nadira Osk. Tessa boasted of the reed-pipe contest. Both are ordinary facts about themselves. Earlier builds did each of these once in 54, so two in one set is slightly more than usual. The new section may make people a little readier to talk about themselves.
- **The slips against the record.** Old build: a "rain-streaked window" on a clear day. New: "rain-dark coats" on a clear day, and Glowkindle telling the hero "Six years on the road teaches a man all sorts of habits". The hero's record says six years as a soldier, and Glowkindle had not been told. **By the letter of my own rubric that is one more on the new side.** I judge it chance, because the section says nothing on either point, but I have not proven that.
- **One added detail to know about.** Kenn said Tessa "comes up from the small town down the road". Nothing on record says where Tessa lives, so it contradicts nothing.
- **The wrong sums** (37 gold and "ten silver" or "fifty silver" instead of 5) happen on both builds.

## Conflicts with rules

The section says the rules win, so nothing was changed. For the PM:

1. **Fights end the player's turn with "What do you do?"** The brief prefers questions in character. The fight rule stands.
2. **An older craft line says "Merchants overcharge when they can".** The economy job fixed prices to the book. This was there before this job, and I left it alone.
3. **Refusals now sound like the person, but a guarded subject gets no reason,** because the secrets rule says to give none. The section says so.

## Test results

- **`dming-guidance` (new): 46 passed, 0 failed.** It checks that the section is sent in every situation, covers all six topics, yields to the rules, and holds no price, command or invitation to add things.
- **83 suites that touch the prompt or the turn: 83 of 83 green, 5,996 checks passed, 0 failed.** That includes the new one, `integration` (498), `campaign-secrets` (168), `protected-turn` (154), `prompt-diet` (98), `economy-basis` (69), `engine-gaps` (59), `turn-e2e` (51), `character-voices` (46) and `prompt-cleanup` (38). For a few, such as `dm-prompt-builder`, the runner shows a green file and 0 counted checks.
- **Only the section differs:** the old prompt plus the section is exactly the new prompt, in 20 of 20 comparisons (two AI voices, five classes, two kinds of campaign).
- **`vite build`: succeeded.**
- **Throwaway databases, proven first.** The suites ran in copies of the repo that had no `local.db` in them. Your `local.db` had the same SHA-256 before and after: `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`.
- **The full `npm test` was not run.** That is the gate.

## Cost and usage

**Kimi: $2.70 of the $3.00 cap** (286 calls, all in `spend.jsonl`).

| Spent on | |
|---|---|
| Old build: scenes and leak set | $0.89 |
| First draft: scenes, and a leak set I stopped once the draft had failed | $0.57 |
| Final draft: scenes and leak set | $0.98 |
| Extra blind runs, both sides | $0.26 |

**In play, a reply costs about 2% more:** $0.0073 to $0.0075 in the leak set. Claude Code use against the monthly cap cannot be measured from inside the session.

## Not done / still open

- **No fight was played live** with the section. Tests show it is sent in fights; how it reads there is unknown.
- **Long play was not tested.** Each scene is 3 or 4 player lines.
- **Loyalty and grief** did not come up in any scene.
- **The offline stand-in AI** gets the section too and was not tested with it.
- **Sessions already open keep their old instructions** until a new session starts.

## Decisions made (reversible, for veto)

| Decision | To reverse |
|---|---|
| The section is sent on every call, fights included | Small: gate it like the other sections |
| It sits right after the existing craft advice, which was not reworded | Small: move one line |
| One revision after the first draft failed, and no further tuning, so as not to chase chance | Small: edit the text, replay the scenes |
| It is shipped on a modest result, with one more record slip than the old side | Small: remove one line in `dmPromptBuilder.js` |
| A person's want may never be a new job, price or service | Small: one clause |
| The four scenes stay in the live test script, played only when named | Small |

## Needs Zach's decision

1. **The gate.** Please run the full `npm test`.

Nothing else is waiting on Zach. My recommendation is to keep the section: one scene is clearly better, none is clearly worse, and it is cheap and easy to remove.

## Verification evidence

- **Commits** on `phase-4-hybrid-combat`, built on `d656476`: `d2d06f6` (brief, rubric, first draft), `3e26ad8` (final draft), `dc480b3` (test, v1.0.298). This report and the transcripts are the commit after. PC path: `D:\DnD Meta Game\dnd-meta-game`.
- **What was played is what is committed.** Both sides used the same saved test game. The new side's copy had the section put in at the same spot the new build puts it.
- **Transcripts:** `docs/pm/dming-guidance/transcripts/`. `before-*` is the old build, `draft1-*` the first draft, `after-*` the final one, `extra-*` the blind extra runs. The scores, both keys and the local AI's scores are there too.
- **To see it in the game** (`npm run dev`, then http://localhost:5173):
  1. Create a campaign from *A Most Potent Brew* and start a new session.
  2. Type "I take a stool by the hearth and sit with the others while the evening goes on." People should be busy with something of their own.
  3. Type "I say nothing, and watch the fire." The reply should be short and leave the quiet alone.

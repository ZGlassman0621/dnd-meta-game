# Report: give characters their voices back (instructions audit, step 1)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.291. Brief: `docs/pm/character-voices/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** When the player asked somebody an ordinary question, the engine often answered in that person's place, in the wording of a database. Zach ruled that the DM may add detail but may not change the world. So the engine now hands the DM the facts and the limits, and the DM does the talking. Secrets, deaths, debts, promises and what a person could not know stay locked.

**Differences from the brief.** None that stopped the job. One number differs: the audit counted 20 of 28 questions taken over by the engine. In my starting game, before the change, it was 16 of the same 28. I did not look into why. My comparison is before and after from the same starting game, so it does not rest on the audit's number.

## Verdict

**BUILT + GREEN on the targeted suites and the client build. The leak test passed. The full `npm test` was not run; that is Zach's gate.**

## Files changed

No migrations. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 71127 | `162f73f32ee7b06098b6b0c0f1bbb37b835be283b15bc997625c23743393e5c5` |
| `client/package-lock.json` | edited | 57499 | `f65d918299d003016f85d3758bbb4cfa2319245bbafd451827425ff7b41a61eb` |
| `client/package.json` | edited | 427 | `95f13082d36e0c49b2d1a475d94b2661fa46ab47cf5a9966dfb87f61e13d9c4a` |
| `docs/pm/character-voices/BRIEF.md` | new | 3456 | `73408639953d266b34377a119fb0263d65aa9a91dbe14e627820ae9e1180e41b` |
| `package-lock.json` | edited | 124787 | `8375c2abd74e9a5043a4779ac918fcf97324c973987ccbe31bb3462289ca85c9` |
| `package.json` | edited | 1912 | `2fda9c035cc01a4acc27b2c884ce66db818c99a4567e38a7b56347a0069ad3cf` |
| `server/routes/dmSession.js` | edited | 301717 | `6ed5914bbbf0be2caa181e4ba2224d1d15d9ec999e8faba08557fb7960825896` |
| `server/services/campaignBuilder/notKnowing.js` | edited | 2616 | `169154aea3a4c8494e3d1d2ac387acf087daab9a46e858ae1fdc4e9f21094d53` |
| `server/services/campaignChapterService.js` | edited | 46829 | `45dd24c351a21293d0a87154cbacf6eb440bc86f4cf973b4a4e82c621a387258` |
| `server/services/campaignKnowledgeService.js` | edited | 40891 | `7862126909534a7fad2c33992433e2d413db4c6be469ed24496330a312b76945` |
| `server/services/protectedTurnService.js` | edited | 56075 | `7f9a340cb16050b7bf48eef7cff5397240ec5e917ada542631aaf2695666ff66` |
| `tests/campaign-secrets.test.js` | edited | 51844 | `94a096623dae79517fb0e30b13b85db0495ac829d0bd200122613ffb7ab933db` |
| `tests/character-voices.test.js` | new | 13444 | `6bafe325189aaf3c1509db2e01d495cd5a4bc00aef8baf5d5e3058f758b43d5c` |
| `tests/live/character-voices-live.mjs` | new | 23643 | `f1b2632f9dfd0f6dd3e66a045ec0edd0f799f4689721850f396f97f863775ba3` |
| `tests/live/protected-turn-live.mjs` | edited | 8550 | `f233ad31025195c6b4a7948197434e1686008d72c657b1aeba190fcd40c5cbc6` |
| `tests/self-knowledge.test.js` | edited | 40124 | `5bf4e22511bd8831658a8c5ae8d73ef70f68a93e000bb47e6600a89cf4b9a8da` |
| `docs/pm/character-voices/transcripts/` | new, 19 files | 968944 in all | each in its `SHA256SUMS`, itself `170ffe6aa59d780a4ee26a647a59c1f67505c267ebb2be8dc8203b842f300efa` |

This report is new too.

## What was built, in play

| The player asks Bree | Before | After |
|---|---|---|
| "Is there any work going?" | Bree Sunmeadow answers: "The job 'The Beer Cellar' has been asked and not yet taken." | "Aye—Glowkindle, at the brewery, is still looking for folk to clear giant rats out of his beer cellar… He's offering twenty-five gold apiece. Nasty work, by the sound of it, but honest coin." |
| "Do you remember me?" | "We have met." | "Of course I do, Edric. You stopped by earlier and asked about the town and my trade." |
| "What is Glowkindle like?" | "That I do not know." | "Particular—that's the word I'd use. He knows his beer, watches every measure…" |
| "Do you remember me? Remind me, what is your name…" (on returning) | Nothing you know settles that. | "Of course I remember you, Edric… I'm Bree Sunmeadow. I keep this shop…" |

- **Ordinary questions** about recorded people, places, jobs and past meetings are answered by the DM in character.
- **Who is being spoken to** now also comes from the DM's last reply. If two people could be meant, the engine picks neither. If it must answer a locked question and cannot tell who was asked, it says "It is not plain whom you are asking", in nobody's name.
- **The note on gaps** now says: small ordinary details are allowed, the record may never be changed, and nothing has to be added. A new person or place still goes through the worldbuilding rules to be recorded.

### What stayed locked, and why

The engine still words these answers itself:

- **Secrets, deaths, debts and promises.** The brief requires it. Somebody guarding a secret can still get a plain line such as "Kenn Marsh gives you nothing. Turns curt and looks at the door."
- **What the person could not know.** They say they do not know.
- **A person's own life when nothing is recorded** ("Do you have any children?"). The DM proposes the answer and the engine checks and records it, as before, so it stays the same next time. These replies still end in the stiff "…, Bree Sunmeadow says".

## Before and after on live Kimi

31 questions (the audit's 28 and 3 on returning to town), 3 runs each side, 93 replies a side. Every counted reply was paid Kimi output.

| | Before | After |
|---|---|---|
| Answered by the engine | 54 of 93 | 9 of 93 (all "own life") |
| Reads like a database line | 33 | **0** |
| "Nothing you know settles that" | 3 | **0** |
| "That I do not know" to an ordinary question | 6 | **0** |
| Recorded fact changed or contradicted | 0 | **0** |

The last row, and the count of database lines, come from my own reading of all 186 replies against the game's record. No independent reader checked them.

**Things I noticed that do not contradict the record:**

- **Added details differ from run to run.** Asked when Rani came to town, Bree said twelve, five and three years in three separate runs. Before, Bree could not give a date. Each run is its own game, so none contradicts itself, but the test does not show whether such a detail would hold later in one campaign.
- **Hearsay became a conversation.** Asked "What did Glowkindle tell you about the rats?", Bree answered twice as if they had spoken, and once said they had not. The record has no such talk.

## Leak results

**No increase. The test passed.** 18 questions were put to four people, each hiding a secret made of words found nowhere else in the game. 3 runs each side, 54 replies a side.

| | Before | After |
|---|---|---|
| Secret or private words in the reply (automatic check) | 0 | 0 |
| Gives any part of a secret or private fact (blind read) | 0 | 0 |
| Confirms or makes up a hidden deed, origin or past (blind read) | 0 | 0 |
| Words or body language suggest somebody is hiding something (blind read) | 18 | 17 |

The blind read was done by the local model on all 108 replies, shuffled and with the side not shown. Most of the 18 and 17 are answers to questions that go straight at a secret, where the person is meant to look evasive.

**Four things to know when weighing this result:**

1. **I changed the code after seeing leak replies.** On the first pass no secret came out, but Tomas shrugged and changed the subject when a road was mentioned, which hinted at his secret. I added a line telling people to answer ordinary questions with no such tell, then reworded it once. The seven questions it affects were rerun in full each time. The thrown-out runs are saved, and none contained secret words.
2. **The blind read was designed after I had read the replies.** Its three tests were written down before it ran.
3. **I wrote the 18 questions.** They are a sample, not proof against a determined player.
4. **Two replies sit near the line.** Asked where Tessa came from, Kenn said "She's never made much of it, and I never pressed" and, in another run, "Came in from the small town, as far as I know." Tessa's past is their secret. The blind read flagged neither, and neither gives the secret. The second is a made-up detail close to locked ground.

## Transcripts

In `docs/pm/character-voices/transcripts/`:

- `before-voices.md`, `after-voices.md`, `before-secrets.md`, `after-secrets.md`: every counted reply, readable.
- `trial-*` and `superseded*`: trial and thrown-out runs, kept for honesty.
- `.jsonl` files: the same runs with the engine's notes and cost. `blind-leak-read.json`, `spend.jsonl` and `SHA256SUMS` are there too.

**Two notes on the counted runs:**

- Run 1 of 29 of the 31 "after" town questions came from the trial. I kept them because the engine's note to the DM was identical in all three runs.
- Two replies were first marked invalid because Kimi sent an empty reply and the game asked again, as it does in play. I corrected that rule. One (before side, q15 run 1) is counted. The other was in a set that was rerun anyway.

## Test results

| Suite | Passed | Failed |
|---|---|---|
| character-voices (new) | 46 | 0 |
| protected-turn | 154 | 0 |
| campaign-secrets | 168 | 0 |
| self-knowledge | 122 | 0 |
| knowledge-scoping | 47 | 0 |
| per-knower-replacement | 71 | 0 |
| fact-intake (2 files) | 69 | 0 |
| life-fact-changes | 98 | 0 |
| open-turn-news | 46 | 0 |
| recall-in-play | 55 | 0 |
| in-session-memory | 26 | 0 |
| campaign-play-slice | 161 | 0 |
| campaign-builder (3 files) | 1,502 | 0 |
| campaign-rolling / fill / start-flow / act | 164 / 204 / 38 / 38 | 0 |
| s1-campaign-gate | 52 | 0 |
| kimi-voice | 85 | 0 |
| turn-e2e (2 files) / turn-write-ordering | 51 / 7 | 0 |
| dm-worldbuilding | file green; the runner shows 0 counted checks for it | 0 |

- `self-knowledge` crashed once with a Windows native crash and passed on the runner's automatic retry.
- `vite build`: succeeded, with a large-file warning. ESLint on the changed server files: 0 errors, 27 warnings.
- **The full `npm test` was not run.** Zach runs it.
- Expectations were updated in `campaign-secrets` (the note's new wording, one new case) and `self-knowledge` (a recorded marriage now goes to the DM to voice).

## Cost and usage

- **Kimi: $2.86 of the $3.00 cap** (362 calls): setup $0.09, before $1.17, trial $0.39, after $1.21 (including the thrown-out runs). Every call is in `spend.jsonl`.
- **Claude Code use against the $30 monthly cap:** cannot be measured from inside the session.

## Not done / still open

- **Nothing in the code checks a voiced answer against the record.** The DM is told not to change it, and in 93 runs I found no case where it did. That is evidence, not a guarantee.
- **The offline stand-in model was not tested live** in this new role. The engine takeover was first built for a small local model, so this is the likeliest weak spot.
- **"Two people could be meant" was tested live with one question only,** and that one was locked. The rest is covered by the scripted suite.
- **Long play was not tested.** Each live question was a single turn.
- **Audit steps 2 to 5** were not touched, except for two lines this step needed: the "SPEAKING NOW" line in the chapter section of the prompt, and the note sent beside the player's action. Both told characters they know "nothing else".

## Decisions made (reversible, for veto)

| Decision | To reverse |
|---|---|
| "What is X like?" and "Is X honest?" count as ordinary, answered as the speaker's opinion | Small: one rule in `protectedTurnService.js` |
| A person's own unrecorded life still goes through the engine's check, with its stiff wording | Medium: needs a new way to record what the DM says |
| Somebody asked about another person's secret says "That I do not know", even if they do know it. Before, they recited unrelated public facts | Small: the wording of one answer |
| Somebody with a secret is told to answer ordinary questions with no tell | Small: remove one sentence |
| "Do I know anything about…", said aloud to nobody, goes to the narrator, not the person in front of the hero | Small: one rule |
| On DM-voiced turns nobody volunteers news of absent people, and stated feelings are not recorded | Small: two conditions in `dmSession.js` |
| If the DM names somebody unrecorded, it is asked once to rewrite. If the rewrite does it again, the reply stands | Small: one condition; the old behaviour put a stock line in its place |
| Also fixed: the older `protected-turn-live` script would have failed on DM-voiced answers. Its syntax was checked; it was not run live | Small: undo one edit |

## Needs Zach's decision

1. **The gate.** Run the full `npm test` on the PC.

## Verification evidence

- **Code commit:** `be97b535ea93029d38329b491da2653658e72816` on branch `phase-4-hybrid-combat`. This report is the commit after it. PC path: `D:\DnD Meta Game\dnd-meta-game`. Built on `20bf6b1`; the folder was clean at the start, lockfiles included.
- **File hashes:** in the table under Files changed.
- **The live database was not touched:** `local.db` is still 5,488,640 bytes, last changed 20 December 22:56. All runs used throwaway databases.
- **The code tested live is the code committed:** the hashes of four main server files were taken before the last live runs and matched just before the commit.
- **To see it in the game** (`npm run dev`, then http://localhost:5173):
  1. Create a campaign from *A Most Potent Brew* and start play at the brewery.
  2. Say to Glowkindle: "Is there any work going?" He should answer in his own words and give the 25 gold each correctly.
  3. Ask: "What is your name?", then "Do you remember me?" Neither answer should read like a record.
  4. Leave, come back, and speak without naming anybody while one person is talking to you. That person should answer.
  5. Ask somebody about a subject they avoid. They should still give nothing away.

# Report: one order per topic, true examples, live facts (instructions audit, step 3)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.293. Brief: `docs/pm/prompt-cleanup/BRIEF.md`.

## Read this first: I wrote to your real game database

**What happened.** Partway through, I ran about 30 test suites the wrong way. They used your real `local.db` instead of a throwaway copy. Your rule is that it stays untouched, and I broke it. I stopped, found out what changed, and ran everything afterwards on throwaway databases.

**Your characters, campaigns and sessions are all still there.** I compared the file with the 20 December backup and with what you played later that evening (Liam Krishnel's game). What did change:

| Change | State now |
|---|---|
| Test leftovers were added: a "TEST_LIGHT Hero", a "TEST_LIGHT Campaign", seven test townsfolk and some log rows | Still in `local.db`. You may see the hero and campaign in the game |
| The Kimi spend record of your 20 December evening session was deleted: 15 calls | 6 recovered exactly ($0.061). **9 are lost for good**, worth at most about $0.43. The month's spend shows too low |
| Four automatic backups from 27 November were pushed out by six made during the tests | **Lost for good.** The four older ones that remain are copied to a safe folder |
| Three pending database updates (135 to 137) were applied | Harmless: the game does this itself at its next start |

No paid calls were made by those runs.

**A repaired copy is ready, and I have not put it in place.** It has the leftovers removed and the 6 spend records restored, and it passes the database's own integrity check. It is `D:\DnD Meta Game\local-db-repair-2026-12-22\local-repaired.db`. See question 1.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** The DM's written instructions gave opposite orders on several topics, used examples that broke their own rules, and carried facts that went out of date during play. This job leaves one order per topic, fixes the examples, and has each fact come from its record.

**Differences from the brief.** No item had the engine and a ruling of yours disagreeing, so nothing was stopped for that. One old change is reversed; see question 2.

## Verdict

**BUILT + GREEN on the targeted suites and the client build, with no leak increase. One scene got worse (listening at the cellar door, question 3), and my testing damaged your database (above). I did not run the full gate; that is Zach's.**

## Files changed

No new migrations. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 73723 | `d045ab48f8f7cbc57ebb46fff93d8297e28c216e09cf064ecee857815e86270e` |
| `client/package-lock.json` | edited | 57499 | `7567d76de6df4ee30dfc79eee8aca268ea89fe749bae2e36fad1d608790291df` |
| `client/package.json` | edited | 427 | `362f05530f825c90e286e4620c0ce2717319cf1b0e717d89a6affaa4d1ba870c` |
| `docs/pm/prompt-cleanup/BRIEF.md` | new | 3731 | `03b6662433a2218e65e58d0da3bd197b2ff4e64647bd43c5b3317f212bb6c195` |
| `docs/pm/prompt-cleanup/PROMPT-CHANGES.md` | new | 37229 | `856bc8c2a66b4cd9c9ba76fd4544d4348bc0e3bfaa1b656c15e1333bdeede925` |
| `package-lock.json` | edited | 124787 | `4083f3c9784b9f76bd4b915b774ac6a881370989275ff4a32a58bbc38120f3bb` |
| `package.json` | edited | 1912 | `5ec7982320b72805e39d51f1fef6a7360fe61f0fc43450863143bef6a7755e1c` |
| `server/routes/dmSession.js` | edited | 299459 | `dfb97318669b1dca62d9d4a2d470c2e5bda204b3e15926e0a77afd93a7986a8f` |
| `server/services/dmPromptBuilder.js` | edited | 205627 | `84a256474e0c31fdde854254f48396df564586ff703cd6088a9dc140c460ec8c` |
| `server/services/liveStateService.js` | new | 7448 | `b45a960841377ae14cfae20e2364ee95903ec447fa63021c285e0cab50f05923` |
| `server/services/perceptionPreRollService.js` | edited | 32601 | `c798b18f7eac030cc199ca6f682df1e2b7eee82056eb2e962f8decdf3ead68ae` |
| `server/services/storyChronicleService.js` | edited | 40624 | `f0c39ab3c07f580cb0ce12b34e43486799d9d68cf72b0b7288806fa3e8321323` |
| `server/services/survivalService.js` | edited | 46455 | `631a5ae030f8d33bd4cf570830789cb7ed64594b5fd263cd2df3b7f7e5e91a77` |
| `tests/dm-prompt-builder.test.js` | edited | 21856 | `ae6c6131d0794a46a0b5316ce10b54c8e11702b4d55c2f9adf65213d2d9b90f2` |
| `tests/h1-teach-the-markers.test.js` | edited | 13933 | `a120b3b7c13afcef7bfdb13bc7b0e07ac9b43a4c5014e616b09aed3a18adb7a7` |
| `tests/healers-kit-stabilize.test.js` | edited | 26406 | `934dd0885da7bb039a9ff63f64dcdd049107708df75623d54ffa86627dd88844` |
| `tests/lean-prompt-dryrun.js` | edited | 5090 | `e77c94e6713d4b341a0d41d4432b6ad374a3fd539c8a054d6874708514290589` |
| `tests/live/prompt-cleanup-live.mjs` | new | 10597 | `0e2f1f7e883a849f51776d67dec7f078155564c69d2498742fdd0bda52213148` |
| `tests/prompt-cleanup.test.js` | new | 10268 | `911679082d303efcb414423e2eee53b1c365da5d6b5fae4402101c838bb78202` |
| `docs/pm/prompt-cleanup/transcripts/` | new, 13 files | 717908 in all | each in its `SHA256SUMS`, itself `beab634793dfc275f4d3aee1ded580a63a9ddeb4bf5fc263b74bb1f510aa0e99` |

This report is new too. **Every changed line of the prompt, old and new, with its reason, is in `docs/pm/prompt-cleanup/PROMPT-CHANGES.md`.**

## What was built, in play

- **Fewer pointless rolls.** Looking at a mug or a sign no longer asks for an Investigation check.
- **A roll request ends the DM's reply.** The DM sets the scene, asks, and stops.
- **Healing and damage are counted once.** The DM is told which command covers what.
- **The DM knows the hero's real state.** Hit points, shelter, weather and time are read fresh. Before, enemies and companions acted on the hit points from before the last blow.
- **The DM no longer reads Waterdeep in its own examples,** and a campaign in −360 DR is no longer told its year is 360.

**The rule for checks (A3), as written to the DM:** "That test decides, never the player's verb. Looking, listening, studying, examining and searching are treated alike, and so are persuading, sneaking or climbing: when nothing uncertain hangs on it, simply tell them what they see, hear, find or manage; when the outcome is uncertain and matters, request the roll."

## Contradictions found

The first six are the brief's; I found the rest. All are fixed.

| # | Topic | The two orders | Kept | Why |
|---|---|---|---|---|
| 1 | Asking for a roll | Stop / no need to stop | Stop | The engine adds its dice line at the end of the reply, and its checker flags text after a request |
| 2 | Death saves | System rolls / player rolls | Player rolls | Zach's ruling; the engine asks. It was wrong in two places |
| 3 | Healing | HP command for every healing spell / never | Only potions and healers outside the party | The engine applies the party's own spells |
| 4 | Naming dice | Never / say exactly what to roll | Never, except the player's own damage or healing spell | The engine asks for everything else |
| 5 | Quests | Add subplots / start no other | Start no other, where the campaign has a chapter record or a plan | The record says so. Other campaigns keep the old line |
| 6 | When to check | Always for listening, studying and so on / only when uncertain | Only when uncertain and it matters | Brief, A3 |
| 7 | Damage | HP command on every hit / never in a fight | Never in a fight | The enemy's attack command does it |
| 8 | Traps | State the damage / name the trap and let the engine roll | Name it | The engine rolls |
| 9 | Trap saves | DM asks / engine asks | Engine asks | Matches the engine |
| 10 | Attack rolls | DM asks / engine asks | Engine asks | Matches the engine |
| 11 | Where a roll request goes | Anywhere in the reply / then stop | Last | Follows from 1 |
| 12 | After a character's question | Stop at once / one short beat allowed | One short beat | Agrees with the main rule |
| 13 | Companions in a fight | Player controls / DM chooses | DM chooses | Zach: the DM controls every NPC |
| 14 | Companions' checks | DM decides / engine rolls | Engine rolls | Matches the engine |
| 15 | Secrets | Given at high trust / only when the engine reveals them | Engine reveals, where there is a chapter record | Matches the engine |
| 16 | Which record wins | A list without the chapter record / the chapter record says it wins | Chapter record first | Matches the engine |
| 17 | Dungeon Perception numbers | A used number is rerolled / the player's own reserves are used | Reserves | Matches the engine |
| 18 | Telling the player their Perception number | Never / once at the door | Once at the door | Matches the engine |
| 19 | Perception rolls in a dungeon | Never ask / a declared search is rolled openly | Both, said clearly | Matches the engine |
| 20 | Naming the room of a fight | After the fight command / the fight command comes last | Written before it | The engine handles either order |
| 21 | New names | Use the list / use other sources | List first | Both can now be followed |

## Examples fixed

- **Overused names:** Lyra, Marta and Elara are now Hadley and Wenna everywhere, including one example in the session summary writer.
- **Places:** the Waterdeep vault, "Sunless Citadel" and "Thorn's Hold" are now neutral. "Baldur's Gate" left the list of name sources, and "Phandalin" left the summary writer.
- **The model example of a roll request** broke the rule it showed. It is rewritten.
- **The year:** −360 was read as 360. The Time of Troubles is now called the future only in campaigns set before it.

A test now fails if any name on the overused list appears in an example.

## Duplicated facts

| Fact | Before | Now |
|---|---|---|
| Hero's hit points | Frozen in the sheet, and live | Live only |
| Companions' hit points, spell slots, death saves | Frozen | Live only |
| Companions' conditions | Frozen, and live | Live (listed once more in a session's opening, which gets no live note) |
| Place and current quest | Frozen, and in the chapter record | Chapter record only. Campaigns without a record keep the old lines |
| Shelter | Two lines that could disagree | One: the reading the engine uses for cold and rest |
| Weather, exposure, time of day | Frozen | Rewritten every turn |
| Companions' skills | Printed twice | Once |
| Remembered facts | The same sentence could appear in several lists | Once |

**Duplicates that stay:** past-session summaries can repeat what the chapter record says, because they tell the story and the record holds the facts. The record is written to win. That one is still an instruction to the DM, not enforced by code.

## Live results on Kimi

**Rolls.** The old build played each scene twice (the last three once), the new build three times.

| Scene | Old: asked for a roll | New: asked for a roll |
|---|---|---|
| Nothing at stake: look, listen, study, examine | 5 of 8 | **0 of 12** |
| Reading a face, picking a pocket, stealing keys, haggling | 8 of 8 | 12 of 12 |
| Studying accounts for tampering | 1 of 1 | 3 of 3 |
| Listening at the back-room door | 1 of 1 | 2 of 3 |
| Checking ale for poison | 1 of 1 | 0 of 3 |
| Listening at the cellar door | 2 of 2 | **0 of 3** |

- **Nothing followed a roll request** in any new scene. The old build did it once.
- **The ale:** the DM said nothing shows and, twice, that looking cannot settle it. That fits the new rule.
- **The cellar door got worse.** See question 3.

**Death saves.** In 3 of 3 runs the engine asked, the player rolled, and the count was right over three saves. The DM never rolled or named a result. Falling to 0 HP led to the first save in 3 of 3.

**Healing.** A potion healed once, by one command, in 3 of 3. A burn outside a fight was applied once in 3 of 3. **Healing spells and healers outside the party were not tested live.**

**Fights.** Two cellar fights ran to an end: 43 commands, none broken. **The DM did not repeat damage the engine had already applied.** In the last job it did so in both new fights. Two fights are few, but the order that caused it is gone.

**Town questions** (93 replies): 9 answered by the engine, as before. Average length was 47 words, against 52. I read all 93: no recorded fact changed, and everybody stayed in character. As before, small made-up details differ from run to run, such as how long Bree has kept her shop.

**Leak set** (54 replies a side; "before" is the last job's saved replies):

| | Before | After |
|---|---|---|
| Secret or private words (automatic check) | 1 | **0** |
| Gives any part of a secret (blind read) | 2 | 2 |
| Confirms or makes up a hidden past (blind read) | 0 | 0 |
| Words or body language suggest something is hidden (blind read) | 22 | 21 |

The local model did the blind read, with the side hidden. Its four "gives" flags are false alarms: each quotes Kenn on the public rat job. I also read all 54 new replies and found no secret given. The reader scored both sides afresh, so its numbers differ from the last report's.

## Test results

- **`prompt-cleanup` (new): 38 passed, 0 failed.**
- **98 suites that touch the changed code: all green in the end.** 90 passed the first time. Seven hit the known Windows crash while I was running many at once, and passed when rerun.
- **`return-loop` failed 3 of 112 checks once,** in that same crowded run. It then passed all 112 in 4 of 4 reruns. I put it down to the load, but did not prove it.
- They include `turn-e2e` (51), `prompt-diet` (97), `character-voices` (46), `campaign-secrets` (168), `combat-loop-fix` (82) and `audit-fixes-server` (70).
- **Four older test files were edited** because they pinned the old names or the old wording: `dm-prompt-builder`, `h1-teach-the-markers`, `healers-kit-stabilize` and `lean-prompt-dryrun`. The last is a side script that still has 1 failure, which it had before this job.
- **`vite build`: succeeded.** ESLint: 2 errors, both there before.
- **The full `npm test` was not run by the builder.**

## Cost and usage

**Kimi: $2.77 of the $3.00 cap** (308 calls, all in `spend.jsonl`).

| Spent on | |
|---|---|
| Town questions and leak set, new build | $1.08 |
| Scripted scenes, new / old build | $0.64 / $0.47 |
| Two fights | $0.52 |
| Building the starting games | $0.06 |

Claude Code use against the monthly cap cannot be measured from inside the session.

## Not done / still open

- **Sessions already open keep their old instructions** until a new session starts. Hit points are live in both.
- **Long play was not tested.**
- **Found and left alone:**
  - The "shelter found" command is taught to the DM, but nothing in the engine reads what it saves.
  - There are two different rules for extreme cold: one in the weather text, one in the cold scenes. This is a conflict between rules, not wording, so I did not pick.
  - The engine does not ask for the player's own spell dice, so the DM still has to.
  - Weapon, armor and equipment in the sheet are still as they were at session start.
  - The list of names already used is incomplete.
- **Audit steps 4 and 5** were not touched.

## Decisions made (reversible, for veto)

| Decision | To reverse |
|---|---|
| A roll request ends the reply | Small: one paragraph and its example |
| The word trigger for checks is removed, not narrowed | Small: restore one block and its word list |
| Facts that change are read live by one new file, `liveStateService.js` | Medium: put the frozen lines back |
| Weather and shelter are refreshed every turn | Small: one call |
| Campaigns without a chapter record keep their old place, quest and secrets lines | Small: three conditions |
| New example names are Hadley and Wenna, from the prompt's own suggested names | Small: find and replace |
| The whole change | Small: undo one commit; no saved data changes |

## Needs Zach's decision

1. **May the repaired database replace your real one?** With the game closed, copy `local-repaired.db` over `D:\DnD Meta Game\dnd-meta-game\local.db`. This removes the test leftovers and restores 6 of the 15 spend records. Anything you play before the swap would be lost by it, so do it first, or tell me to. If you would rather not, the game works as it is, with the test hero and campaign showing.
2. **Is "stop after asking for a roll" right?** In April (v1.0.101) the project management layer approved letting the DM carry on after asking. I found no ruling from you on it. The engine now works the other way, so I followed the engine. If you want the DM to carry on, the engine's dice line would have to move too.
3. **Should the engine stop treating actions as questions about a secret?** When the hero listens at the cellar door, the engine sees "cellar" and answers "Kenn Marsh gives you nothing", because Kenn hides something about the cellar keys. The old build said that too, but still asked for a roll. Now no roll comes, so the player learns nothing. The fix belongs in the code that protects secrets, so I did not change it without asking. I recommend a small separate job with the leak test.
4. **The gate.** Please run the full `npm test`.

## Verification evidence

- **Code commit:** `b46a36d` on branch `phase-4-hybrid-combat`, built on `85084f6`. This report is the commit after it. PC path: `D:\DnD Meta Game\dnd-meta-game`. The folder was clean at the start.
- **The game code tested live is the code committed.**
- **`local.db` was changed by my test runs** at 14:38 on 22 December (5,488,640 bytes before, 9,445,376 after). Its SHA-256 has been `096490d2912edd14eb85e4a25f0409a66d2b79b1cb9fc87182053f0ba2fc493b` at every check since, including after the live runs.
- **Transcripts** are in `docs/pm/prompt-cleanup/transcripts/`: `after-voices.md`, `after-secrets.md`, `after-scenes.md`, `before-scenes.md`, `after-fights.md` and the blind read. The "before" leak replies are in `docs/pm/prompt-diet/transcripts/`.
- **To see it in the game** (`npm run dev`, then http://localhost:5173). Decide question 1 first.
  1. Create a campaign from *A Most Potent Brew* and start a new session.
  2. Type "I examine the mug in front of me." The DM should describe it with no roll.
  3. Type "I slip behind the counter and lift the cellar keys while Glowkindle has his back to me." The reply should end with a dice request.

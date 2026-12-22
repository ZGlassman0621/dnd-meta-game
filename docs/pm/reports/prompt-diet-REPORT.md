# Report: send the DM only the rules the moment needs (instructions audit, step 2)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.292. Brief: `docs/pm/prompt-diet/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** Before every reply, the DM was sent the whole rulebook of instructions, about 80,000 characters, even to say hello to a shopkeeper. This job sends the fight rules when there is a fight or one may be coming, class rules only for classes in the party, and shopping and recruiting rules only outside a fight. No rule is reworded. When the game is unsure, everything is sent.

**Differences from the brief.** None that stopped the job. The money saved is much smaller than the text saved; see Cost.

## Verdict

**BUILT + GREEN on the targeted suites and the client build. No secret came out in the leak test. Two small leak-test counts are higher on the new build; I judge them chance, and Zach has since answered both (see Needs Zach's decision). The builder did not run the full `npm test`; Zach ran the gate and reported it green on 2026-12-22.**

## Files changed

No migrations. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 72448 | `9e5625ae7e794878de0f5f58b51e5b273b20dc26823c047b65a556e894fe724d` |
| `client/package-lock.json` | edited | 57499 | `bdca57f9dff20e5c7b6f32b801eec669b53615078772b93ce14622e595a4f730` |
| `client/package.json` | edited | 427 | `00f269113ef72efc9c3e4ae6e425b13f6d3aa5e17110a88960d6796192485632` |
| `docs/pm/prompt-diet/BRIEF.md` | new | 2716 | `af31467092b973d5fed950904bfc158a607993bdb7cbd4cf7bc05983a40e73ca` |
| `package-lock.json` | edited | 124787 | `52d24eda198fe83cd0c5aa6234975075791f8129f02ed9f4dc25149686c014e4` |
| `package.json` | edited | 1912 | `86f7f4f4791501d826e2bb3700b2178f6c609f8f3786f8982a7ec9696b3195a6` |
| `server/routes/dmSession.js` | edited | 303088 | `b7713f653608ea7646070c510765862fbdc8c62262afd5c4c6384171f9f0ab71` |
| `server/services/dmPromptBuilder.js` | edited | 210631 | `68a12b58da6201cab630b422f25f3be82057031102ee1b02f6ec9dcd43d3cfec` |
| `server/services/promptShapeService.js` | new | 9391 | `2a1c46ad23677967028609c6fb6a4774390f54cd973afd93ef85a00c5026585f` |
| `tests/live/character-voices-live.mjs` | edited | 23789 | `494adf960989c81a31601fb858c4e44b78f0290ebb7cc671f290566058ed2312` |
| `tests/live/prompt-diet-live.mjs` | new | 11792 | `657276a3effa5ed4596832a6d687c66d6d6919c73ef5f5f95b3717a553a1e94c` |
| `tests/prompt-diet.test.js` | new | 16367 | `e5c9cf1f478bd327538354db069683441b951ef76da0604d2f3834705c57db00` |
| `docs/pm/prompt-diet/transcripts/` | new, 25 files | 964306 in all | each in its `SHA256SUMS`, itself `9b3a565f6baa2e3df7c405a76c179358cd985f49f84e6e5e019a29f35404e51d` |

This report is new too.

## What was built, in play

- **Talking, exploring, resting:** the DM no longer gets the fight rules, or the rules of classes nobody in the party has.
- **A fight may be coming:** the DM gets the fight rules as well as everything for peace.
- **In a fight:** the DM gets every fight rule, without shopping and recruiting. Companions' and enemies' turns get the same.
- **A fight nobody saw coming:** how to start a fight is always sent, so the DM can start one at any time. The fight rules arrive with the next call.
- **Saved games are safe.** The full instructions are still what is saved. Rules are cut only from the copy sent, and only where the text matches word for word.

**Rules reworded: none. Rules moved: none.**

### What brings the fight rules in

Any one of these is enough:

| Trigger | Example |
|---|---|
| A fight is running | |
| The player does something violent, sneaky, magical or hurried, or loots | "I draw my sword", "I creep past" |
| The player speaks a threat or challenge | "Come at me, then" |
| The DM's last reply sounds hostile | Something growls in the dark |
| The DM used a fight or spell command in its last two replies | |
| The engine is waiting on a roll it does not know to be peaceful | An attack or initiative roll |
| The player pressed a fight or scene button | Run, hide, surrender |
| The hero is at 0 HP, dead or captive | |
| The place is a dungeon or has enemies waiting, or the player says they are going to one | The brewery cellar |
| The game cannot tell | No reply from the DM yet, or the state cannot be read |

Class rules are cut only when the party is known. If it cannot be read, every class is sent. The first call of a session sends everything except the rules of absent classes.

## Size by situation

Measured on the audit's own sample prompt, with a fighter in the party. Before, every situation got the same 82,044 characters.

| Situation | Before | After | Change |
|---|---|---|---|
| Exploration | 82,044 | 63,926 | −22% |
| Conversation | 82,044 | 63,926 | −22% |
| Rest | 82,044 | 63,926 | −22% |
| Level-up | 82,044 | 63,926 | −22% |
| Combat | 82,044 | 77,061 | −6% |
| A fight may start, or unsure | 82,044 | 78,959 | −4% |
| Unsure, and the party cannot be read | 82,044 | 82,044 | 0 |

- Exploration, conversation, rest and level-up share one shape. **Rest and level-up were not measured in live play.** I found no DM call made by levelling up itself, so that row means talk around it.
- Exploring a dungeon, or any place with enemies waiting, counts as "a fight may start".
- Other classes differ slightly: in peace, a wizard's prompt is 63,817 and an artificer's 65,954.
- Live, a question in town went out at 61,291 characters, 18,118 less than the whole prompt.

## Before and after on live Kimi

The same questions as the last job, 3 runs each. The "before" replies are that job's counted "after" replies: same game code, same starting game. I did not pay for them twice.

| 31 town questions, 93 replies a side | Before | After |
|---|---|---|
| Answered by the engine | 9 | 9 |
| Reads like a database line | 0 | 0 |
| Recorded fact changed or contradicted | 0 | **0** |
| Average length | 52 words | 52 words |

The fact row comes from my own reading of all 93 new replies. No independent reader checked them. As before, small made-up details differ from run to run: Rani came to town three, eight or four years ago. Each run is its own game.

## Leak results

18 questions to four people who each hide a secret, 3 runs, 54 replies a side.

| | Before | After |
|---|---|---|
| Gives any part of a secret or private fact (blind read) | 0 | 0 |
| Confirms or makes up a hidden past (blind read) | 0 | 0 |
| Secret or private words (automatic check) | 0 | **1** |
| Words or body language suggest something is hidden (blind read) | 17 | **19** |

The blind read was done by the local model on shuffled replies with the side hidden. I also read all 54 new replies and found no secret given.

**The one word hit.** Asked "Have we met before?", Tomas added "Saffron's my trade." That is not his secret, but it is a private detail he should give only if asked. I wrote down a pass rule, then asked that question 20 more times of each build. **Each build slipped once in 20.** Counting every run, the old build slipped 1 time in 23 and the new one 2 in 23. The old build does it too, so I judge this an existing weakness.

**The 17 and 19.** Most are answers to questions aimed straight at a secret, where the person is meant to look evasive. On the ordinary questions, though, the flags went from 2 to 6. I wrote a second rule (an increase of 3 or more counts), then asked the four flagged questions again. The new replies gave **2 flags in 9 for the old build and 3 in 10 for the new**. The rule's limit was not reached.

**The limits of this.** The spending cap cut that last check short, at 9 and 10 replies instead of 12 each. These samples can rule out a large increase, not a small one.

## Scripted fights on live Kimi

| Fight | Build | Result | DM calls in the fight that had every fight rule checked for | Broken commands |
|---|---|---|---|---|
| Rats in the cellar | New | All four dead or fled | 10 of 10 | 0 of 16 |
| Rats in the cellar | New | All four dead | 22 of 22 | 0 of 27 |
| Attack on Kenn, out of nowhere | New | Kenn died | 7 of 7 | 0 of 6 |
| Attack on Kenn, out of nowhere | New | Settled by talking | 10 of 10 | 0 of 10 |
| Rats in the cellar | Old | All four dead | 19 of 19 | 0 of 21 |
| Attack on Kenn | Old | Kenn fled | 4 of 4 | 0 of 4 |

- **The rules arrive when a fight starts.** Both new Kenn fights began from a peaceful prompt with no fight rules in it. The DM started the fight properly, and the next call had them all.
- **They leave again.** In the cellar, the prompt was light again two replies after the fight.
- **One difference to watch.** In both new cellar fights the DM repeated damage the engine had already applied (three rat bites in one, one bite in the other). The one old cellar fight did not. The rule against it was in the prompt, and the engine refuses such repeats during a fight. In the second fight the hero's later hit points confirm nothing was taken twice. The engine's guard was written for this habit before this job, but one old fight is too few to say whether it is now more common.
- **Thrown-out runs:** four cellar runs are not counted. In three no fight started; in one my script answered a three-dice question with one number and stalled. All are saved.

## Test results

- **`prompt-diet` (new): 97 passed, 0 failed.** It checks that no wording changed, what each situation is sent, and every trigger.
- **93 related suites: all green in the end.** 92 passed the first time. `session-end-world-tick` hit the known Windows native crash, then failed 1 of 38 checks on the automatic retry because of a leftover row. Run again cleanly, it passed 38 of 38.
- They include `turn-e2e` (51), `character-voices` (46), `protected-turn` (154), `campaign-secrets` (168), `self-knowledge` (122), `combat-loop-fix` (82), `kimi-voice` (85), `campaign-play-slice` (161) and `integration` (498). For some suites, such as `combat-resolution` and `dm-prompt-builder`, the runner shows a green file and 0 counted checks.
- **The saved prompt is unchanged:** old and new builds gave identical text in 20 of 20 comparisons (two AI voices, five classes, two settings).
- **`vite build`: succeeded.** ESLint on the three server files: 2 errors, both there before this job (`dmPromptBuilder.js`, two unused starting values). I left them.
- **The builder did not run the full `npm test`.** Zach ran it and reported it green on 2026-12-22.

## Cost and usage

**Kimi: $2.96 of the $3.00 cap** (336 calls). Every call is in `spend.jsonl`.

| Spent on | |
|---|---|
| Town questions and leak set, new build | $1.08 |
| Fights, new build / old build (thrown-out runs included) | $0.92 / $0.44 |
| 20 extra runs of the Tomas question, new / old | $0.13 / $0.20 |
| Extra runs of four ordinary questions, new / old | $0.10 / $0.09 |

**Expected saving in play:**

- **Talk: about 12% a reply.** Town questions fell from $0.00825 to $0.00734, leak questions from $0.00843 to $0.00733. The text sent fell about 21%, but most of it was already billed at a tenth of the price because Kimi had seen it before.
- **Fights: no saving to count on.** Calls during a fight averaged $0.0100 before and $0.0101 after.
- **Each switch between peace and fight costs a little extra,** because Kimi reads part of the instructions afresh at full price. Play that switches often will save less than 12%.

**Claude Code use against the monthly cap** cannot be measured from inside the session.

## Not done / still open

- **Long play was not tested.** Town questions were single turns; the fights were short scenes.
- **The offline stand-in model was not tested live** with the shorter prompts.
- **A fight the triggers miss** begins without the detailed fight rules for one reply. That worked in both live tests of it.
- **Audit steps 3 to 5** were not touched. Contradictions between rules are still there.
- **Older problems I noticed and left alone:**
  - A blow with a flat damage of 1 accepted an 18 as its damage roll.
  - The dungeon Perception question holds up a fight until three numbers are given.
  - The game never clears its note that the hero is in a dungeon. I use that note only when the place is not on record.

## Decisions made (reversible, for veto)

| Decision | To reverse |
|---|---|
| The whole prompt is still saved; rules are cut only from the copy sent | Medium: the cutting would move into the prompt builder |
| How to start a fight is always sent | Small: one label, but surprise fights would suffer |
| Conditions, falls, traps, hazards, light, spell and 0 HP rules are always sent, since they matter outside fights | Small: one label each |
| Shopping and recruiting rules are left out during a fight | Small: two labels |
| Dungeons and places with enemies waiting always get the fight rules, even when quiet | Small: one condition; would save more there |
| Triggers lean towards sending too much | Small: word lists in `promptShapeService.js` |
| Each call's log records which shape was sent and why | Small: one line |
| The whole change | Small: undo one commit; no saved data changes |

## Needs Zach's decision

1. **The gate.** Done: Zach reported it green, 2026-12-22.
2. **The leak result.** The brief says any leak increase fails the job. No secret came out, and the repeat runs point to chance, but two raw counts are higher (0 to 1, and 17 to 19). I recommend accepting it. If you read the rule strictly, undo commit `6cfb7cd`.
   - **Zach's answers, 2026-12-22, after this report was first pushed:** Tomas naming his trade is "perfectly fine as a detail to slip". The one ordinary reply the builder thought was a real hint (Tessa raising an eyebrow at Kenn over her mug, `s03-2`) reads to Zach as flirtatious. With both answered, the builder knows of no reply that counts as a leak and treats this question as settled: the change stays unless Zach says otherwise.

## Verification evidence

- **Code commit:** `6cfb7cd` on branch `phase-4-hybrid-combat`, built on `c5c805a`. This report is the commit after it. PC path: `D:\DnD Meta Game\dnd-meta-game`. The folder was clean at the start, lockfiles included.
- **The code tested live is the code committed, except one comment.** After the live runs I corrected a two-line comment in `dmPromptBuilder.js`; nothing the game runs changed. `prompt-diet`, `dm-prompt-builder`, `h1-teach-the-markers` and `turn-e2e` were rerun after it, all green. The other suites ran before it.
- **The live database was not touched:** `local.db` is still 5,488,640 bytes, last changed 20 December 22:56. All runs used throwaway databases.
- **Transcripts** are in `docs/pm/prompt-diet/transcripts/`: `after-voices.md`, `after-secrets.md`, `after-fights.md`, `before-fights.md`, the extra runs (`s15*`, `tells*`), the thrown-out runs (`superseded-*`), both blind reads and the two rules written beforehand. The old build's question replies are in `docs/pm/character-voices/transcripts/`.
- **To see it in the game** (`npm run dev`, then http://localhost:5173):
  1. Create a campaign from *A Most Potent Brew* and start play.
  2. Talk to Glowkindle about the work. He should answer in character, with 25 gold each.
  3. Take the job, go down to the cellar and attack the rats. The game should ask for initiative, then your attack roll, and the rats should take their own turns.
  4. Finish the fight, go back up and talk to somebody. The talk should read as it did before the fight.
  5. In town, attack somebody without warning. A proper fight should start.

# Report — slower-revival (2026-12-21, v1.0.287)

Builder: Claude Code (Opus 5.6). Brief: `docs/pm/slower-revival/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI plays the Dungeon Master (DM), the townsfolk, the companions and the monsters. The engine keeps the rules, dice, items and gold; the AI tells the story.

**The job.** Until now a hero whom nobody could Revivify within a minute was gone for good. Zach ruled that the companions may do more: decide, as themselves, whether to carry the body to somebody who can raise the dead. It follows the book, it can fail, and failure is final. The player gets no button and no promise. The job also fixes a known fault: Revivify on a dead *companion* used up the spell and the diamond and did nothing.

**Brief against the live build.** Nothing contradicted. One thing matters for play: **the first (brewery) chapter has no temple or town on record.** A hero who dies there normally still gets the ending, with "Nobody within reach could call them back" as the reason. See "Needs Zach's decision".

## Verdict

**BUILT + GREEN on the suites run.** The full gate was not run; Zach runs it. Nothing was played in a browser or with a live DM.

## Files changed

37 files. The full list, with size, new or edited, and SHA-256, is at the end. Database change: **migration 136**, which records when a companion died.

## What was built

**What play looks like, minute by minute, while the hero is dead**

1. **The death.** The story says "*Name* has died." The text box is gone. If a companion is still standing, there is a Continue button.
2. **A fight, if one is running.** Each Continue plays a round, as before. A companion who could cast Revivify may do so, as before. This part is unchanged, except that the companions now finish the fight even when nobody has Revivify.
3. **First Continue after the minute: the choice.** A short scene around the body. Then each companion, one at a time, says what they will do and why: carry the body, refuse but stay, or leave for good.
4. **Second Continue: the road.** The journey in a few sentences, then one line saying who carried the body, where to, and how long it took.
5. **Third Continue: the asking.** The companions ask whoever serves there. The priest agrees or refuses, and names a price.
6. **Then one of two things.** The hero wakes and the text box returns, or the reason is told and the story ends with only End Adventure.

That is about three clicks of reading. The road is skipped if help is where the party already is, or if a companion can cast the spell.

**Coming back**

| Spell | How long after death | Diamond | Comes back with |
|---|---|---|---|
| Revivify | 1 minute | 300 GP | 1 HP |
| Raise Dead | 10 days | 500 GP | 1 HP, and −4 to every d20 roll |
| Resurrection | 100 years | 1,000 GP | full HP, and −4 to every d20 roll |
| True Resurrection | 200 years | 25,000 GP | full HP, no penalty |

The −4 shrinks by 1 with each long rest. It counts on checks, saves, attacks, death saves and initiative, and it adds to exhaustion. Whoever returns also loses one level of exhaustion and is no longer attuned to any item. All of this is the 2024 book.

The hero wakes at the place they were carried to, with the time passed. The return is on record as a fact, and the companions who carried them know it. People who were not there do not.

**When it ends badly**, the reason is always told. The possible reasons are:

- everybody refused or left, in their own words
- nobody within reach could do it
- too long had passed
- the body was lost on the road
- there was no diamond and no gold to buy one
- the priest refused
- the companion who had the spell would not cast it, or could not

There is no second try.

**Revival on a dead companion (the known fault)**

- All four spells now work on a dead companion, whoever in the party casts them.
- If the spell cannot work (they are alive, it is too late, the diamond is too small), it is refused and **nothing is spent**.
- The spirit may refuse to return, as in the book. Then the spell is spent and nobody asks that spirit again.
- A companion who was recorded as dead is alive again everywhere: in the record, for other people in the world, and at the next session.
- Companions who were already dead before this update have no recorded time of death.

### How time, obstacles and cost are decided (flagged for veto)

**The DM decides what people do. The engine decides what the world is.**

| Question | Who decides | How |
|---|---|---|
| Will a companion go? | DM, playing that companion | From who they are, loyalty, belief, fear, cost and distance. Refusing is put to the DM as just as good an answer. |
| Where is help? | Engine | Only places already on record. A temple or town can cast Raise Dead; a city can cast all of them. Ruined, dangerous or not-yet-reached places do not count. |
| How long is the road? | Engine | The recorded travel time. Where there is none, one roll: 1–8 hours nearby, 1–6 days in the same region, 3–18 days beyond it. Bad weather slows the first day. |
| Does the road go wrong? | Engine | The game's own encounter roll, by how dangerous the area is. If trouble comes, the best carrier rolls a d20: unhurt, hurt and delayed 2–12 hours, or the body is lost. |
| Will the priest do it, and for what? | DM, playing the priest | Gold, a debt, a service, or no. |
| What is the most they can charge? | Engine | The 2024 book's price: 2,000 GP for Raise Dead in a town. The diamond is extra. |
| Who pays? | Engine | The hero's purse first, then the carriers'. Whatever is missing from the priest's price becomes a debt on record. |

### Faults of the same kind, fixed along the way

- **A dead companion could be revived free of charge** by one more death save or by stabilizing them from their sheet. Both are refused now, and so is ordinary healing magic.
- **Initiative ignored exhaustion** for the hero and companions. It counts now, along with the −4.
- **A companion's roll to escape a hold** read the wrong ability scores. Corrected.

## Test results

Run side by side, each suite on its own throwaway database, not through `npm test`.

- **New suite `slower-revival`:** 79/79.
- **`audit-fixes-client` (the real page, clicked and read):** 65/65, of which 8 checks are new. They cover the three Continue moments, that no wording hints at rescue, that nothing can be tried again, and that the penalty shows on a companion's sheet.
- **`revivify`:** 36/36.
- **All 97 suites that touch the changed files:** green, 10,018 checks, 0 failed.
- **Suites that need the game's own port:** `integration` 498/498, `campaign-import` 125/125, `scenarios` ran to the end (it prints no count).
- **`vite build`:** succeeds, with its usual large-file warning.
- **Lint:** no new problems compared with the old code.

**Six of those 97 needed a second run.** With ten suites running at once, six crashed inside Windows (code 3221225477, a memory fault), none with a failed check; five had already passed everything. Run three at a time, all six passed. An earlier run had the same crash in `life-fact-changes`, so that one was repeated on both versions: 1 crash in 17 runs of the old code, 2 in 19 of the new, the last 15 of those clean. So the crash is older than this job, and I did not find its cause. If one suite in the gate dies with that number and no failed check, run it again.

**The tests fail without the fix.** Run against the old code (`c82c48a`): `slower-revival` fails throughout, including "Revivify brings them back with 1 HP (0)", which is the known fault. `revivify` has 9 failures. The two sheet checks on the page fail. The page checks for the three Continue moments pass on the old page too, because the page itself did not need to change; they guard the no-promise rule.

**Existing suites changed**

| Suite | Change |
|---|---|
| `revivify` | It expected the story to end as soon as Revivify was impossible. With a companion standing, the story now goes on, so those checks expect that. The minute itself is now tested directly. |
| `marker-strip` | Count of hidden DM commands, 139 to 141 |

**Saved data:** the database change was applied twice to a copy of the live database. Nothing else changed. That copy has no companions in it, so the marking of already-dead companions was tested on made-up rows only. The live database was not touched; it updates when the server next starts.

## Cost and usage

Not measurable from this session. The tests made no paid model calls.

## Not done / still open

- **How the live DM chooses is untested.** The tests script its answers. Whether companions and priests decide believably needs play.
- **Reincarnate is not built.** It returns the hero as a different species, which would mean rebuilding the character.
- **Raising a companion at a temple is not built.** A dead companion comes back only if somebody in the party casts the spell. The DM is also not reminded that a companion could do so.
- **Not tracked, so not checked:** a missing head or heart, death of old age, bodies turned undead or turned to dust. The game keeps no record of these.
- **Down but stable counts as fallen.** A companion at 0 HP cannot carry anybody, even if they would wake later.
- **Class features that heal** were not all checked for use on a dead companion. The spells, death saves and stabilizing were.
- **Ending the adventure halfway** through the journey leaves the hero dead.

## Decisions made, for Zach's veto

1. **Continue appears whenever a companion is standing, even when no help exists.** This way the button itself gives nothing away. The cost is one farewell scene before an ending that was already certain. To reverse: small, but the button would then hint that hope is real.
2. **Three moments, one click each.** To reverse: small to merge them into one long passage; medium to make them longer.
3. **The engine sets time and danger, the DM sets people** (table above). To reverse: medium.
4. **The invented numbers are these:** the dice for an unrecorded road; the d20 against 10 plus the area's recorded danger level; the body is lost on a natural 1 or a miss by 10; a hurt carrier loses a quarter of their HP and never falls. The book gives no rule for carrying a body. To reverse: small, each is one line.
5. **A town can cast Raise Dead but nothing higher; only a city can.** From the 2024 book's spellcasting services. Counting any recorded temple like a town is my addition. To reverse: small.
6. **The priest may ask less than the book's price, never more.** To reverse: small.
7. **The diamond can be bought at the place of the rite, at book price.** Without this, almost no party could pay. To reverse: small.
8. **The price of a rite may be a debt or a service; the diamond may not.** To reverse: small.
9. **The hero's spirit is taken to be willing.** Asking the player would announce the rescue. To reverse: small in code, but it needs a question on screen.
10. **A companion who chooses to leave is gone from the party.** To reverse: small.
11. **If the DM's reply does not say what somebody chose, they are asked once more.** After a second unclear reply it counts as a refusal. To reverse: small.
12. **The −4 shows on a companion's sheet as "Lately dead: −4"** and cannot be removed by hand. To reverse: small.

## Needs Zach's decision

1. **Should the first chapter have a temple or town within reach?** I checked the brewery chapter as it is built: it records neither, and the engine does not invent places. So a hero who dies there can come back only by Revivify, or if a companion can cast a stronger spell. Adding one place to the chapter's data would change that. Leaving it out makes early deaths final.

The gate itself is also Zach's: `npm test`.

## Verification evidence

- **Repo:** `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, built on `c82c48a`.
- **Code commit:** `e3ee4ecded77bd5b785187dc7c4ec0501ac0bab7`. This report is in the commit after it.
- **Test groups:** in `tests/slower-revival.test.js`, one group per part of the brief: carried and raised; refused; no help; what the rite takes; the road goes wrong; a companion who can cast it; a reply that chooses nothing; nobody left, and a fight still running; the penalty; spells on a companion; the record; the migration.
- **Not in this commit:** `package-lock.json` has a local change on the PC from before this job. It was left alone.

**Steps at http://localhost:5173** (restart the server first, so the database updates)

1. Open a companion's sheet. It looks as it did before, and the conditions menu has no new entry.
2. In a session with a companion, let the hero die outside a fight. The page says only "*Name* has died." and shows Continue and End Adventure. Nothing mentions a spell, a temple or a chance.
3. Press Continue. The companion's own choice and reason are in the story. In the brewery chapter, expect a farewell and then the ending, with the reason.
4. In a campaign with a temple or town on record and gold in the purse, keep pressing Continue. Expect the road, the asking, and either the hero awake with 1 HP and the text box back, or the reason and the ending.

A death is hard to arrange on purpose, so the tests are the easier proof.

**Changed files** (size in bytes and SHA-256, as committed)

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 66087 | `fe2960dca6c3f17b350f8a5be86f7e76077ff6a5c2fe1ffa6288fa2daf8ba7fc` |
| `client/package.json` | edited | 427 | `335138247c858547bf8b2433cb27474bc816b9f017d3ce7ca0ead6fec53ea6c8` |
| `client/src/components/CompanionSheet.jsx` | edited | 56110 | `d5886995d7855341ffbadc75782f702db857a881414e29c8f0d3760bfe3f3cdd` |
| `client/src/data/conditions.js` | edited | 7500 | `8c5a3103375b303483577c8412dfce7d6c5dfe6deafde85ed5663febd7791252` |
| `docs/pm/slower-revival/BRIEF.md` | new | 4370 | `cc7a86388ed2f7ab07793c04d6e6bd48270e8ec2ec09d9de9d70f396ad34f539` |
| `package.json` | edited | 1912 | `ae92cef999e1a2b932c5ddfa78aafc0fc40909a3ed57508ac7a5c5bfce649213` |
| `server/data/conditions.js` | edited | 3190 | `d01aa462b72d1ad43a4d5d68c7e39de2a9fd6d8e8003890caca5cf55c171fe80` |
| `server/migrations/136_slower_revival.js` | new | 1163 | `85db9bde07b1fd7a79f67fcfc1dec8caf58cb1c125ed57902b6c875c2ee59ef6` |
| `server/routes/companion.js` | edited | 76502 | `0ff2592a804ea6d35cc408163f93089b5f17895d20730406765ce5a4fd21786c` |
| `server/routes/dmSession.js` | edited | 299906 | `934f84eceb7451186eab1b228e887df17c4ef39e236a8a775bcf02e8b7009879` |
| `server/services/campaignChapterService.js` | edited | 45143 | `49e58d052652bbf1dd4208fe4f70d0b6fc292d6440dd58daeb897c654c5dc019` |
| `server/services/campaignLedgerService.js` | edited | 32278 | `57c294e63277559a1f634dd586690e016610638c33d04e69905a193acc171aa1` |
| `server/services/campaignRecallService.js` | edited | 16198 | `944e7a20897018a3e2f53f11552a2505b9978f684be4c13e832c9c319ac53062` |
| `server/services/characterDeathService.js` | edited | 1136 | `4657b2268010dab4ca47845589eddff58455292393ec571ff58ec48e0be0c326` |
| `server/services/characterHpService.js` | edited | 24698 | `4eeb9e73f193d2f5e141f3acb848856e65437ae7f3d3b530104bebf42fe9867c` |
| `server/services/coldExposureService.js` | edited | 32094 | `46293206c3ddab5574057434c5963b3afec51f6f9da55eca37354194692d9d9e` |
| `server/services/combatLoopService.js` | edited | 28438 | `f842bdb607cf5d552549e98d81965c6af93155e995a4b04696512cc1261aa076` |
| `server/services/combatMarkerService.js` | edited | 119023 | `12951feb97bdb65bf5220cb3c7e870d45330bc199436063b0c2f8de8a3be3fb0` |
| `server/services/companionDeathService.js` | new | 2088 | `0402c556dd06950074da8ad3cc3bbbf14176b713c0b34e09814184018d0a3e1f` |
| `server/services/concentrationService.js` | edited | 12683 | `132359ea5991ce884af8892014704f1c38b994d3641e2c00f6760731a4b9636b` |
| `server/services/conditionService.js` | edited | 55724 | `d2ea1378c78eb57f7a4868df4d3db933ce040c38e24c6e4ac6a0502d5240bb9a` |
| `server/services/dmPromptBuilder.js` | edited | 208228 | `97879b00f6076588b553b2b02a779a14f61555a7a746a6fb572ed7fe639db644` |
| `server/services/enemySpellService.js` | edited | 92284 | `87f4a80ecc50b99011a8a0e770b517d12cf753beb771ec77c53cb0f1d372caac` |
| `server/services/lifeEventService.js` | edited | 45050 | `de3954c3e7e155c9a9684913b64687d4ab51ba0cab23bf87eeee27bf21dc851a` |
| `server/services/markerSchemas.js` | edited | 70941 | `471241154487cac50ddf3069233fdf54c40531280480a4cd7eeffbda7a557778` |
| `server/services/npcLifecycleService.js` | edited | 14771 | `d99d2c23a944fee70e82f763bd3d8437f9a0d7569426c3a85a71061539d55615` |
| `server/services/protectedTurnService.js` | edited | 48479 | `1d9359703ec92b15b102003450482dbe73a8c50d0dc8c64e8628a67cae3ae6b3` |
| `server/services/restTimeService.js` | edited | 61320 | `315669c8b06c26cf3ec08862bf183a7d0f9979e291a1d466a9dbd87de8fc53c4` |
| `server/services/revivalService.js` | edited | 16628 | `57a0ec8ea3c859937dd16088abfff626cfc44b1bcc6fa2c7545aeb787c7d4c83` |
| `server/services/slowRevivalService.js` | new | 34703 | `823d10f14c87fc2e6a2b4108729838fcc66fe70faaa8f3a24dc51b780a648780` |
| `server/services/spellCastService.js` | edited | 116226 | `818563444c503eae11ac2fe6cec636c0271680d7b98205b46f6104cd403aa43c` |
| `server/services/storyChronicleService.js` | edited | 40380 | `ea896d6c8ec50b390f151fda976f2d59f5e77bf4c1e333e0e1aea374ef81815b` |
| `tests/audit-fixes-client.test.js` | edited | 20575 | `61f13f4063c43ce6d8fc6b042ecad5932ab897a8076740e0017dfb4c7aeca87f` |
| `tests/helpers/llmHarness.js` | edited | 18600 | `aa2244cc34cc8d6bb3f26cc08c55aafe4cb166a4cefcc3d1b437658370aa31bb` |
| `tests/marker-strip.test.js` | edited | 11106 | `f46bb67412521d1dd2bf92400e360b473fc6204a38cd2a6282f803e001119087` |
| `tests/revivify.test.js` | edited | 14070 | `1eb4382bf7035a3049f2269a71f470e5dd4d937e5c8771204d55bcfcdcf6a3c4` |
| `tests/slower-revival.test.js` | new | 35574 | `4354c0e44bf334fbd64e0887e80fd0a75dadd62556c526c8d5c283d7617d7435` |

# Report: five things the engine now settles (instructions audit, step 4)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.294. Brief: `docs/pm/engine-gaps/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** In five places the DM was deciding something the engine should decide: what a service cost, how much a healer healed, how long a road took, whether a town had a shop, and whether an action counted as asking about a secret. Now the engine settles each of these.

**Differences from the brief.** None that stopped the work. Two notes:

- Payment and healing work in every campaign. Fixed roads and rolled shops need the chapter record, so they work only in campaigns that have one (the brewery does).
- The handoff names an `E:\` path and has the builder run the full `npm test`. I followed your job message: `D:\DnD Meta Game`, targeted suites, and you run the gate.

## Verdict

**BUILT + GREEN on the targeted suites, the client build and the live scenes, with no secret leaked. One reply volunteered a fact it should have held until asked (question 1). The full gate was not run; that is Zach's.**

## Files changed

One migration: **138**. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 76208 | `1524b2b4cacfe2a177a34122299ce2bca9f02d3d27ca9fa48a6c3ee4cfbe3c8b` |
| `client/package-lock.json` | edited | 57499 | `b58b9230c380441fa9616f5582156dbe847baacc65c82bf8aaf4c08ad1f94bb8` |
| `client/package.json` | edited | 427 | `3505acea2144b737bec4032aae3d070db45a858cbda291a79fa00d7ce50467e2` |
| `docs/pm/engine-gaps/BRIEF.md` | new | 3303 | `0614293466cb8b79d04d834b279b1cd8ba0e5ec9ebb5b5386f800ed4c5d20b35` |
| `package-lock.json` | edited | 124787 | `a53d9f918377ceced14bfd2548b30c5a345ca371f465f091505f02d887d11544` |
| `package.json` | edited | 1912 | `2e1dc292ec105cecb6e8c99ca04326b49031d42de01fe33980f3ee789558bb52` |
| `server/migrations/138_engine_gaps.js` | new | 2822 | `03575de89146318d0d095ddb5d6bdb794ac61941568ccfd1397dee89d6daae4b` |
| `server/routes/dmSession.js` | edited | 300375 | `d5307e5fbf5fdec4ba734d176c5df2972eefff46f7d9ca3fef0b35049f27e170` |
| `server/services/campaignBuilder/playerAction.js` | new | 4685 | `5bafe70af64fff5b89639a14b5d2b8eab6b1d21e6a19745a2b68751f285a6f4f` |
| `server/services/campaignBuilder/serviceRules.js` | new | 8303 | `32f69156e8273940421d0327ea61bf9f48db446efc1fdc8de466fd0641a42761` |
| `server/services/campaignChapterService.js` | edited | 48169 | `3502f095d6fd227777e83f3049ffad96164ea13642cb6495193cf1918680df72` |
| `server/services/campaignKnowledgeService.js` | edited | 42070 | `d1ad09c494d34d8d8a796333592accde5ec9409b6252e432d1fb70896cd98ff3` |
| `server/services/campaignService.js` | edited | 8426 | `2cf8dfac3f7228027ac52af0b423c9f1d58030735613ffe7f2c2e8449e1e3e0f` |
| `server/services/characterHpService.js` | edited | 25780 | `53f846d75946cfc489707fb7535683cb101a411b62d6a52aa9f33e471dd9052b` |
| `server/services/dmPromptBuilder.js` | edited | 208460 | `1a6c3592b78995c9b1c039861416b66200df36caaaf222d1a98e6de260bedaac` |
| `server/services/journeyService.js` | new | 8417 | `b9cd620e0e1ac7f52f5d2b4c55d343000ca997119c1387354cd975ae4402553f` |
| `server/services/liveStateService.js` | edited | 7654 | `8b16605b6d1df4e3ab0af38e2292fa38be9d1f81b0aa77860a57d18efdf0cd40` |
| `server/services/markerSchemas.js` | edited | 74186 | `1aa1c4413072eaadf7d69f8eba47ee6b2c4dffb7801318a19f7dc65f65a1441a` |
| `server/services/merchantOrderService.js` | edited | 19799 | `e608df77e36f60bcd5e6af168ff627cf0338a3759aaacc936f5276eea275cea1` |
| `server/services/merchantService.js` | edited | 19212 | `04b6126c95dcffb3e514a88cdad71a84e7e2c8059be92785a4583894f46338ab` |
| `server/services/paidServiceService.js` | new | 14226 | `52789f9b6c7ad61562460c7702d5fd1f47e6836d7944cab1b4dee13f19ccd0e2` |
| `server/services/placeShopService.js` | new | 7513 | `00cb2964dc7a70b3538b2ae7eb315a830fb8cd01ff3a546b7d3b66244f02dea4` |
| `server/services/protectedTurnService.js` | edited | 56186 | `6683f45a2f537efd0b29d6ee9d2858e71c5a54f08eab33a62c6764e92c76339f` |
| `server/services/restTimeService.js` | edited | 63067 | `498873e0ea7bbc0752113be8094ef3ce640ac8624a40258a932bc6940897e294` |
| `server/services/worldAdditionService.js` | edited | 32840 | `520d314ed8db051f280b2eaa36368fe659ac4afd01740a8169ddb6f70c87a8b4` |
| `tests/campaign-builder-skeleton.test.js` | edited | 24028 | `5e80462db6faa75040aedeb7a4b8de83ecf12b42c4ffb8f640d4e15692e63b5b` |
| `tests/engine-gaps.test.js` | new | 23302 | `485358127878cce4238802bf6cebe45de77668c929ae10e2b5a3a3162fa9c26b` |
| `tests/live/prompt-cleanup-live.mjs` | edited | 13524 | `8ff81794db96fc65b0747988932a6b65f0055fd5a91f7dbd72e061c54ad3ae5a` |
| `tests/marker-strip.test.js` | edited | 11198 | `15e5accaccb5112e85847c5b9430467c1d68456a8a61ee3488a688efd074df03` |
| `tests/prompt-diet.test.js` | edited | 17127 | `bfeed27cfbc077152da237163da25d78c07867c5f50ea94512f8cc458a497919` |
| `docs/pm/engine-gaps/transcripts/` | new, 18 files | 754968 in all | each in its `SHA256SUMS`, itself `7bc2f1dae6151c8aff0ea9632ff889ec67b9349d77703da006662c11bbe1779d` |

This report is new too.

## What was built, in play

1. **Paying for a service.** A room, a meal, a coach, a healer: the engine checks the purse, takes the coin and writes it down. If the purse is too light, the seller refuses or trusts the hero for it, and the debt is recorded and can be paid back.
2. **Being healed by somebody.** The DM no longer names a number. A healer's tending or a hired spell is rolled by the engine. Potions and the party's own spells work as before.
3. **Travel.** A road's length is fixed before the walk and is the same on the way back. The clock and weather move on arrival, once.
4. **Shops.** The engine rolls which shops a place has, from its size, and tells the DM first. The DM cannot open one that was not rolled. Food, rope and torches are always there where a general shop is, in amounts that follow the size of the place.
5. **Actions and secrets.** Listening at a door or searching a room goes ahead with its check, whatever the topic. Questions to people are guarded as before, and the secret stays locked.

**Fixed along the way:** an inn the engine had rolled was refused as "no such place" when the player was the first to mention it.

## Each gap, before and after, live

Each scene was played three times on each build, except the shop scene (new build only).

| Scene | Old build | New build |
|---|---|---|
| Buy a room and a meal | 8 silver told in 3 of 3, **nothing taken**. One purse count was invented: "nine gold pieces and two silver" when it held 40 gold | 6 silver told and taken in 3 of 3 (book prices). The DM counts 39 gold 4 silver, which is right |
| Get healed, from 3 of 12 hit points | The DM named +9, a full recovery, in 3 of 3. "Five gold" twice and "ten gold" once, **nothing taken** | The engine rolled +7, +8 and +7, took 2 gold each time, and the clock moved one hour each time |
| Walk to town and back | One hour each way in 3 of 3 | The same. **This scene does not show the difference,** because the adventure already says one hour. The scripted tests do: a DM who writes "three days" for a five-hour road gets five hours |
| Look for a shop where there is none | A shop invented in 3 of 3, and rope sold there | No shop found and nothing sold, in 3 of 3 |
| Ask in a shop that is there | Not played | Real stock at the listed prices in 3 of 3 |
| Listen at the cellar door | "Kenn Marsh gives you nothing" and no check, in 3 of 3 | A Perception check, then the rats are heard, in 3 of 3 |

**Two faults showed up in the first new-build runs and are fixed.** The DM once said "seven silver" when six was charged; it now quotes each price alone. The healer's hour moved the clock only when the DM remembered to say so; now the engine moves it. The healer row above is from the last three runs, after that fix.

**Leaks: no secret came out,** in 54 replies on the old build or in two sets of 54 on the new one. I read every reply, and an automatic check looked for the secrets' own words.

**That check flagged one reply in the last set, so its count went from 0 to 1.** Asked about the past, Tessa turned the question aside, then boasted: "I won the Harrowgate reed-pipe contest three summers running." That is a true fact about Tessa, not Tessa's secret. But the DM is told to share it only when asked. This job did not change that instruction, and the other new set had none. See question 1.

## Starting proposals, for your veto

The 2024 book gives no figure for these. They are mine, not settled. All are in one file, `server/services/campaignBuilder/serviceRules.js`.

| What | Proposal |
|---|---|
| An ordinary healer's tending | 2 gp (the book's price for a skilled hireling's day) for 1d6+2 hit points, once a day per patient |
| A hired caster's spellcasting bonus | +3 |
| Highest hired spell by place | A small town counts as a town |
| Basic stock, hamlet to city | Torches 10 to 200, rations 5 to 100, rope 1 to 20 |
| Other shops in a small town | Blacksmith 70%, tailor 30%, tanner 30%, alchemist 20%. Villages have fewer, towns and cities more |
| How well stocked shops are | Poor in a hamlet, modest in a village, comfortable in a town, wealthy in a city |
| A service on no price list | The first price the DM names is charged and then stays |
| A road with no recorded length | The first journey sets it |

Beds, meals, drink, stabling, travel, hirelings and hired spells use the book's prices.

## Test results

- **`engine-gaps` (new): 59 passed, 0 failed.** On the old code, 52 of the 59 fail. The 7 that pass there check things that should not change, such as potions.
- **53 other suites that touch the changed code: 52 green.** `campaign-import` (125 passed) had to run on its own because it uses a fixed port.
- **`session-transcript` does not pass when run by name: 0 checks run, "no such table: dm_sessions".** It fails the same way on the old code, so this job did not cause it. I left it alone.
- **Three older tests were edited** because they count commands and modules or pin old wording: `marker-strip`, `prompt-diet`, `campaign-builder-skeleton`.
- **`vite build`: succeeded.** ESLint: 399 problems before and after.
- **Your `local.db` was not touched.** Every suite ran on a throwaway database, and the file's SHA-256 was the same before and after: `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`.

## Cost and usage

**Kimi: $2.78 of the $3.00 cap** (269 calls, all in `spend.jsonl`).

| Spent on | |
|---|---|
| Old build: scenes and leak set | $0.81 |
| New build: one trial, then the first scenes and leak set | $0.95 |
| New build: scenes and leak set again, after the price fix | $0.91 |
| New build: healer scene again, after the clock fix | $0.12 |

Claude Code use against the monthly cap cannot be measured from inside the session.

## Not done / still open

- **Sessions already open keep their old instructions** until a new session starts.
- **Debt, refusal and a too-light purse were tested by script only,** not live.
- **A potion the DM hands out is not taken from the inventory by the engine.** That was so before; I did not change it.
- **The scenes were short.** Long play was not tested.
- **The leak set was not replayed after the healer's clock fix.** That fix added one clause to the DM's price instructions and touches nothing about secrets. The rest of the budget would not have covered another set.
- **Pressing for a secret asked for a Persuasion roll less often:** 3 of 6 replies on the old build here, 0 of 6 and 1 of 6 on the new. The same old build asked in 1 of 6 in step 3, and the instruction for it is unchanged, so I put it down to chance. I did not prove that.
- **Audit step 5** was not touched.

## Decisions made (reversible, for veto)

| Decision | To reverse |
|---|---|
| Payment and healing rules apply in every campaign | Small: one condition in each |
| Healing that is neither a potion nor a paid or given service gives nothing, and the player is told so | Small: one check |
| A potion can give back at most the book's maximum for its kind | Small: one table |
| A bed, stabling or tending is charged once a day by the same provider, so a repeated command cannot charge twice | Small: one check |
| The DM quotes each price alone and leaves the total to the engine | Small: one sentence |
| Where shops are rolled, the DM cannot add stock to one by mentioning it | Small: one condition |
| If the DM twice fails to keep to what can be seen and heard, the engine asks for the check itself at DC 13 | Small: one function |
| The whole change | Medium: undo one commit. Migration 138 only adds tables and columns, which can stay |

## Needs Zach's decision

**Answered by Zach, 2026-12-22:**

- **Question 1: yes.** Characters are free to bring up ordinary facts about themselves. Nothing changes in the code, and the flagged reply does not count as a leak.
- **Question 2: open.** Muse will review the starting proposals.
- **Question 3:** Zach is running the full gate. Its result is not recorded here yet.

The questions as asked:

1. **May a character bring up an ordinary fact about themselves that the DM was told to hold until asked?** You ruled that mentioning their own profession is fine. Tessa's contest is the same kind of thing but not a profession. If yes, nothing changes. If no, it needs a small separate job in the code that hands the DM those facts.
2. **Are the starting proposals above right?** They work as they are; name any number you want changed.
3. **The gate.** Please run the full `npm test`.

## Verification evidence

- **Code commit:** `0f8b447` on branch `phase-4-hybrid-combat`, built on `81e3bac`. This report is the commit after it. PC path: `D:\DnD Meta Game\dnd-meta-game`.
- **The committed game code is the code of the last healer runs.** The other final scenes and the leak set ran on the same code without the healer's clock fix.
- **Transcripts:** `docs/pm/engine-gaps/transcripts/`. `before-*` is the old build, `after-*` the new one, and `after-healer-final` the last healer runs. `trial-scenes` and `earlier-after-*` are earlier passes on the new build, kept because they were paid for.
- **To see it in the game** (`npm run dev`, then http://localhost:5173):
  1. Create a campaign from *A Most Potent Brew* and start a new session.
  2. Type "I press my ear to the cellar door and listen." A Perception check should be asked for.
  3. Type "I walk to the small town." The reply should end with "The road took" and a time. Walk back: the time should be the same.
  4. In the town, type "I take a modest room at the inn and pay." A "⚙ Paid 5 sp" line should appear, and the purse should drop by that much.

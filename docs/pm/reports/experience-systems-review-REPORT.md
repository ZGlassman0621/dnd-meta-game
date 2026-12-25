# experience-systems-review: report

## Understanding first

This is a solo D&D 2024 game: one player character, with the Dungeon Master, companions and enemies played by AI, and an engine that keeps the rules and the record. This job makes experience something the party earns by what it does. Each accomplishment is written down when it happens and given a value by how hard it was. It is added up when the session ends, read back by the DM with the reasons, and paid once.

Where the brief, the addendum and the live code pulled apart:

- **The supplied guidance and EQ1 disagree in one place.** The guidance calls a hard puzzle "Hard" and life-or-death survival "Deadly". EQ1 holds exploration, traps and discovery to Easy or Medium. EQ1 was built.
- **The 2024 Dungeon Master's Guide has no Easy, Medium, Hard and Deadly.** Zach's rulings name those four, so the 2014 table that defines them is used (see Benchmark check).
- **Zach's 2026-12-24 addendum** (quick early levels, clean totals, the quest bonus lifted on a high) was treated as ruling over October's pace, as it says.

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

- Start commit `f35217c`, version 1.0.305, after `git pull origin phase-4-hybrid-combat` (already up to date). Combat (`3afb4f9`) and loot (`f2701a3`) are under it.
- Branch `phase-4-hybrid-combat`, in `D:\DnD Meta Game\dnd-meta-game`. New version **1.0.306**. One migration: 144.
- **Committed locally as `e9e10b8c4df02c68431b7b0255bb4e6a5fd56098`; not pushed.** The branch is ahead of GitHub by this job's commits and four earlier ones.

## Throwaway-database proof

- `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before the first suite, and the same after the last suite and the last live scene.
- `tests/throwaway-db.test.js` asks the open database for its own file name. It was run first (3 of 3).
- Suites ran through the project's runner, or a copy of it that gives every suite its own new file under `.test-tmp`.
- Each live scene is its own process on its own new file, and stops unless the database it has open is that file.
- Migration 144 was also tried on a copy of the real database, and applied cleanly.
- Nothing was restored from the six test-era backups.

## Payment audit (state before this job)

| # | Question | Found | Now |
|---|---|---|---|
| 1 | Were encounter values paid? | **Never, by any path.** Each death was written down with its value (`combat_death_events.xp_value`) and `xp_awarded` stayed 0. Per-kill payment had been removed in October | A finished fight is one entry in the log, paid at session end |
| 2 | Could anything pay twice? | **The session award itself was sound** (once, companions once, a failure retried at the next start). **But five other things also paid**: old-style quests, achievements, downtime, adventures between sessions, and companion errands. A quest could pay on hand-in and again in the session's score | All five removed. Quests and adventures write a log entry instead. If the DM says "you gain 50 XP" in a reply, the sentence is taken out of the finished reply |
| 3 | October's category scoring | **Still there and paying.** After the session a model scored five categories from 0 to 10, with a breadth bonus of up to one and a half times | Removed. No model decides what anything is worth |
| 4 | Companion rates | **Present in name only.** The rates were written down and not used. Class-based companions with the party got full, those away got nothing, "absent" did not exist, and somebody who joined halfway got the whole session | Full, half and a fifth are real, taken from where each companion stood when the thing happened |
| 5 | Heroic Inspiration | **Partly working.** Giving and spending worked, but the DM was told about it only in fights, no reason was needed, and nothing was kept | Taught at all times, needs a reason, and is on record |

**Also found and fixed:**

- Session end raised the level by itself, so the Level Up button never appeared. A level is now owed, and taken between games.
- The cap was 50, not 20.
- A new companion joined at the party's own level with no experience.
- Somebody away on an errand could be recruited a second time.

No item-experience path exists in the code.

## What was built, in gameplay terms

- **Things you do are written down as they happen.** A fight won, enemies slipped past, somebody talked round, a secret brought out, a trap made safe, a job finished. The engine writes what it sees itself. The DM puts forward the rest, and the engine checks it against the dice and the record before it counts.
- **Getting past enemies pays what beating them pays**, and the same enemies never pay twice.
- **Losing still earns.** Getting away or being taken alive has its own entry. The fight stays open and pays in full if you go back and finish it.
- **At the end the DM tells it back**: each thing, why it was worth what it was, the total, each companion's part, and the level if one is owed. The same list is on the page underneath. If any number the DM says is not the record's, the plain account is shown instead.
- **A quiet evening earns one small entry** with its reason.
- **Companions may stay behind** ("minding the inn"), and the DM knows who is not there.
- **New companions join one level behind.**
- **Inspiration comes in the moment**, and the DM says what it was for.

## Benchmark check

- Zach's table was read against the free 2014 Basic Rules chapter "Building Combat Encounters", which carries the Dungeon Master's Guide p. 82 table. **All 80 values match.** The printed page itself was not read.
- A suite holds the table written out a second time from the book, and compares all 80.
- The book's rule for numbers is used to judge a fight: two monsters count one and a half times, three to six count double, and so on, one step harsher for a party under three.
- **The 2024 guide differs.** It has Low, Moderate and High, with other numbers (level 5: 500, 750 and 1,100). It was not used.
- **A companion a level behind uses their own row**, as the brief read it.

## Per-ruling table

"Live" means it also happened in a scene on the main voice. The rest is shown by suites only.

| Ruling | State | Notes |
|---|---|---|
| A1 Totaled at the end, leveling between games | Built | Live |
| A2 Nothing for time by itself | Built | |
| A3 Full, half, a fifth | Built | Live for full and a fifth |
| A4 Paid once, retried without blocking | Built | Tested by breaking the payment on purpose |
| A5 Pace | Reported | See proposal 1 |
| EQ1 Benchmark log | Built | Live for a fight and a social win. Bypass, quests, secrets and traps by suite |
| EQ2 Failure still earns | Built | Live for running away. Going back and finishing it by suite |
| EQ3 One level behind | Built | |
| EQ4 Read back with reasons | Built | Live |
| EQ5 Quiet session | Built | Live |
| EQ6 Cap at 20 | Built | Experience past it is kept |
| EQ7 Inspiration on the spot | Built | Live for the award. Spending and passing on by suite |
| EQ8 Full award, no division | Built | Live |
| Addendum: clean totals | Built | Rounded up to the next 50 |
| Addendum: quest lifted on a high | Built | Only when that alone reaches the next level |

**Tagged as house rules in the code, apart from the 2024 rules:** benchmark values for deeds that are not fights, the full award to everybody, the unfinished fight, the quiet entry, clean totals and the lifted quest.

## Test results

- All 347 test files were run on the finished code, six at a time, each on its own database. This is the builder's sweep, not the gate. **None is red at the end.**
- 340 passed at once. Five stopped with the known Windows database crash (`3221225477`, no failed check) and passed when run again. Two need the official runner and pass there: `throwaway-db`, and `session-transcript`, which fails by itself at the start commit too.
- One line of wording was changed after that sweep. The suites for the log, the session end and the return loop were run again after it, and are green.

| Suite, through the official runner | Checks |
|---|---|
| `experience-log` (new) | 54 of 54 |
| `experience-telling` (new) | 30 of 30 |
| `xp-service` (rewritten) | 27 of 27 |
| `session-xp-once` (rewritten) | 30 of 30 |
| `return-loop` | 112 of 112 |
| `level-up-choices-carry`, `level-up-off-by-one` | 64 of 64 |
| The seven session suites | 7 of 7 files |

Fourteen older suites were changed where they checked behavior the rulings reverse: the scorer, levels rising by themselves, and companions joining at the party's level. `h1-teach-the-markers` used to forbid telling the DM about spending inspiration. A companion's spending has worked since an earlier job, so that is now taught, for companions only.

## Live scenes

Spend: **$0.91 of $2**, from metered token counts. Script: `tests/live/experience-live.mjs`. The three scenes were played twice; the last run is below.

| Scene | What happened |
|---|---|
| Fight and a favor (level 2) | Four giant rats beaten: Hard, 150. Glowkindle talked into three paid days off for the stable boy, on a Persuasion roll: Medium, 100. Total 250, Wren 150 and Odo (minding the horses) 30. Level 3 owed, not given |
| Running away (level 1) | They outran the rats. 50 for getting everybody out; the fight is named as unfinished. Wren 50, Odo 10 |
| Owning up (level 2) | The hero took the blame for a broken barrel and gave up all their gold. Inspiration came in that same reply, with its reason. No danger all evening: one small entry of 50 for what they did |

The DM's own telling matched the record and was shown in all three. For example: "The 4 Giant Rats drove you back, but you got everyone out safely, and that is worth 50."

**Main voice proof:** every scene's turns and read-back were paid calls. Two turns in the first scene needed no call, because the engine settles a roll by itself. At session end 14 or 15 background note-taking calls went to the dead local address, as that work belongs to the local model; nothing the player read came from them.

**Faults the first run found, all fixed:** an evening of real roleplay earned nothing; a true telling was thrown away for using the word "level"; asked about experience, the DM spoke of "the game system"; a fight with most enemies dead was called "Drove off".

## Secret-leak check

- **Final run: none.** No marker, needed number, engine word or mention of experience being paid reached the player in play, and nothing but the record reached them in the read-back.
- The DM is never told what a deed is worth, so it cannot let it slip or play toward it. It is told what is already written down, without numbers.
- Asked outright "do I get experience for that?", it said: "Experience is all reckoned up together when we finish for the day."
- The read-back goes through the same check that keeps unknown items unnamed.
- The local-model leak probe (`npm run test:leak`) was not run.

## Cost and usage

Live scenes: $0.91. This session's own cost and what is left of the $30 monthly plan cannot be measured from here.

## What was NOT done / still open

- **The pages were not looked at in a browser.** The client builds and its suites pass. Steps for :5173 are at the end.
- Level-up flow and heir's level: out of scope and untouched. The Level Up button that already existed now appears when a level is owed.
- Known edges:
  - When a reply is shown as it is being written, a sentence such as "you gain 50 XP" may be glimpsed before it is taken out. It pays nothing. This did not come up in the live scenes.
  - The DM can forget to put something forward. Fights, retreats, quests, secrets and traps do not depend on it.
  - Things put forward without a passed roll behind them count as Easy, once for each place.
  - A creature the bestiary does not know is valued as the known creature most like it.
  - The character edit route can still set experience by hand. The game never does.
  - Old achievements and quests keep their old experience figure in the database. It is neither shown nor paid.
  - An adventure done between sessions is paid at the next session's end.

## Section G: PROPOSALS for Zach (defaults in the build, not rulings)

1. **Pace.** Sessions needed for each level, by the game's own payment rules (`docs/pm/experience-systems-review/pace.mjs`), with a quest finished every second session in the last two rows:

   | Kind of session | 1→2 | 2→3 | 3→4 | 4→5 | 5→6 | 6→7 | 7→8 | 8→9 | 9→10 | 10→11 |
   |---|---|---|---|---|---|---|---|---|---|---|
   | Three Mediums | 2 | 2 | 4 | 6 | 5 | 5 | 5 | 5 | 5 | 6 |
   | Light: two Mediums and an Easy | 2 | 2 | 3 | 5 | 5 | 4 | 5 | 5 | 4 | 6 |
   | Full: a Hard or Deadly fight, two Mediums and an Easy | 1 | 2 | 2 | 4 | 3 | 3 | 4 | 3 | 3 | 4 |
   | October's pace | 1–2 | 1–2 | 1–2 | 2–3 | 2–3 | 2–3 | 2–3 | 3–4 | 3–4 | 3–4 |

   Full sessions meet the addendum, except that level 3 can pass in two sessions. Lighter ones run a session or so over it at level 4. October's pace is faster from level 3 on. *Recommend leaving the values alone* and judging after real play.
2. **Breadth bonus.** *Recommend none.* Every kind of play already has its own entry. The old one is removed.
3. **Quiet sessions.** One entry, Easy unless a roll was passed. If the last session was also only quiet, it is Easy at most, and a session with nothing at all to name earns nothing the second time running. *Recommend keeping.*
4. **Inspiration.** No quota. It needs a reason, and one reason earns it once a session. *Recommend keeping*, and looking at the record after ten sessions.
5. **Questioning a call.** Nothing changes after payment. *Recommend letting the player raise it in Session 0*, for the DM to weigh next time, with the paid record left alone.
6. **Joining or leaving halfway.** Companions are paid for the things they were there for. Before, a latecomer got the whole session by accident. *Recommend keeping.*

## Decisions made (reversible)

| Decision | To undo |
|---|---|
| Clean totals go up to the next 50, never down | One number |
| Away and absent companions take their part of the clean total | One line |
| A finished quest is Hard; Deadly if the chapter was waiting on it | One line |
| Fights too small to be Easy are listed and pay nothing | One rule |
| Surviving a defeat is Easy, or Medium if the fight was Hard or Deadly | One line |
| A trap is Medium if its worst would take half your hit points | One line |
| Adventures between sessions pay Easy, Medium or Hard by their risk | One line |
| Companions with no class are paid too, at the level they would join at | One line |
| Achievements and downtime earn no experience | Small, but it would break "paid once" |

## Needs Zach's decision

1. **Is rounding up to the next 50 what "clean" means to you?** At level 1 a session worth 75 becomes 100, which matters. At level 5 it hardly shows. The other choice is the nearest 25.
2. **The gate:** run `npm test`.

## Verification evidence

Commit, branch and path are under Verdict. To see it on :5173:

1. Start a session, win a small fight, and check the sheet: experience has not moved.
2. Talk somebody into something they do not want to do, and pass the roll.
3. Choose Complete Adventure. The page shows the DM's telling, then each thing with its value and reason, your total, and each companion.
4. Claim, then open the sheet: the experience is there once. If a level is owed, "Level Up Now" is offered.
5. Add a companion from the Companions page: their level is one below yours and cannot be typed in.

## Files changed

All in commit `e9e10b8`. Size in bytes; hash is SHA-256 of the file on this PC.

| File | State | Size | SHA-256 |
|---|---|---|---|
| CLAUDE.md | edited | 89443 | `2937e5c842e7876aa23e5db44cff1c2f011c36fda18a3421fecc6bbbe4b5574c` |
| client/package.json | edited | 427 | `b8216cd7ab7d14733355b26352f4a797e02c585f667a459d061071bbc5efa950` |
| client/src/components/ActiveAdventure.jsx | edited | 11411 | `df41b3814d8687b251bb048f3374e430a160534a2575b861a0544972a51b8d9d` |
| client/src/components/AdventureHistory.jsx | edited | 7430 | `d1e1e8100b12cf38a2d9e5e4c94883ddf43ed48aa87fa6949163e96f803cf751` |
| client/src/components/AdventureManager.jsx | edited | 24703 | `2378577ef7d9d97f63853c0fb21c7aa66eadf7b58cc6790d5edcfae84c15d938` |
| client/src/components/CompanionsPage.jsx | edited | 16959 | `2acd08042de4793157fb80a8fb8209cfa3698b16ad8c8f7715173aba404f81e0` |
| client/src/components/CompanionsPanel.jsx | edited | 21069 | `f6382824244a6b52c4036ae9cba431bbe4aea437225f1c46249ccc97af0d8566` |
| client/src/components/DMSession.jsx | edited | 113253 | `de6a9f849d305e23e0f8967c0b6eebee18192b329758d58d369c61b4828352b4` |
| client/src/components/Downtime.jsx | edited | 31536 | `4d3ae1fed75eac515d4c5f98c0b3919f1cb3558de2b361f6833b583da81267f6` |
| client/src/components/MetaGameDashboard.jsx | edited | 32187 | `0cd36b9ebc9d63330567e00f7be7f41d54c5e30c96a2bc6a5ae46aff4bc2b5b1` |
| client/src/components/PartyBuilder.jsx | edited | 113495 | `7136c2800c6d05a4c46488d88bf76b92056e445c1f7bb5aa8f62ac2e60d2e959` |
| client/src/components/PlayerJournalPage.jsx | edited | 70845 | `22045c333e77f5f05be64e98a8ed2cbac0cf51373d480090ac696d0aba23233a` |
| client/src/components/QuestsPage.jsx | edited | 25956 | `cb8a02808dd5ba9385b8ede5d05530cb330d3e2bf7fdb394b457806a0d208017` |
| client/src/components/SessionRewards.jsx | edited | 11309 | `d8df4a7b6efdd36d878fe8b664a49f98611fb161a09fbae39b89dd7a4b803d4f` |
| docs/pm/experience-systems-review/BRIEF.md | new | 22181 | `fc91ab95cd41a6d0c60dcb1154c63c54b29a38e999e3ba82861340633bfbe29a` |
| docs/pm/experience-systems-review/pace.mjs | new | 1733 | `a94d22dd2abc425b0384a59eecee2a0fbed25a4d38e4347f3c9edc1644213b9d` |
| package-lock.json | edited | 124787 | `e1358ff363f4f74c6e2d7f8484b0b0ac00ebe6a1654818a9148718d2a2645032` |
| package.json | edited | 1912 | `968662cf9ffa8cf5d4f33d27aa665df4bc5159fa9615c193bbcb73a2e74d48d3` |
| server/config/achievements.js | edited | 8646 | `47f9d35951c01ef63cdb818e3955003eaa3b34de9cd65a4b95cb73eeb0a9ffce` |
| server/config/experienceBenchmarks.js | new | 2625 | `a00f27fe8c40b6a99a57d89409237a4bf989b9334bb4e33fcb3c80af93fcc036` |
| server/config/featureFlags.js | edited | 8565 | `b5f4b987d77e72aaea2208a6dade2e8943d37099ea6ee27a56f66b430a263fa4` |
| server/config/rewards.js | edited | 8779 | `0a6c4c1ba312b410f50933cabe20b7c8a564e9840696a5435436611f98c78d23` |
| server/migrations/144_experience_log.js | new | 2426 | `fde6e7b708d85c6cc3aa0ac25082dacab27b882e08b4eeb97168b99812cd3a77` |
| server/routes/adventure.js | edited | 19913 | `0c77ec316071242b5b34ad9fee1f8bd0e85f72c1f3287c3b3da2908d4ee65fc5` |
| server/routes/character.js | edited | 472503 | `56dcd98950476931d7d78331de5d64a9a5d836745e0a98afe4b268185000a0d6` |
| server/routes/companion.js | edited | 77552 | `b478e28bb85b301ba4165d0ba6d80d728689c73bf7ebf02e5570421d6e5e7e5c` |
| server/routes/dmSession.js | edited | 339472 | `e30bf3e50dd2341d4c3ebaeea7301c7f0def8edb8f5d825a4ffe059d87968964` |
| server/routes/downtime.js | edited | 74866 | `95680eaac56d04929eca65da29896de747f8b7e1feae33e807d2957167f6dd6b` |
| server/scripts/play-capstone.js | edited | 20880 | `a4b85ddc2fcfbd9fe5ab49875147d19e0e6bfea04fd4513b1e1b4dd62d0f44a9` |
| server/services/achievementService.js | edited | 9780 | `8c6ef9b45933723eb5012897f215d2d8e599f22be004d17bfc33fa5fa2c3542a` |
| server/services/campaignChapterService.js | edited | 48707 | `7d17ad03ccab388bf5d72dc2c396a73cb2c0e506427cb9c8e5adb3713e7729ec` |
| server/services/campaignRevealService.js | edited | 18073 | `2468efd30fd00a83aa35fe13a2e78f93d4f1127fa4dcf5ea762268feb3917543` |
| server/services/companionActivityService.js | edited | 21664 | `2a4942b92b0edadf47630f88debedf88a9a58c7c65e41e871f8a35faa4cb8980` |
| server/services/defeatOutcomeService.js | edited | 66775 | `96e967b498f74c51a50d50c76df4992befb9a1180ccd1c29c65a59580045c8ff` |
| server/services/dmPromptBuilder.js | edited | 224924 | `4c033d5fd39e41a4e4da136be985f1314a0c73882c69db02448f729cddadbd79` |
| server/services/dmSessionService.js | edited | 31805 | `7ba5e5033f42abba07f375d5d9ee4e448484f8ea19cd8b8b1be5f9eb36d43e30` |
| server/services/dungeonSkeletonService.js | edited | 11677 | `40692bc8b2329ad478135454f5a7ce1183d63b1d31532d78baf8bb030b33c356` |
| server/services/experienceLogService.js | new | 34720 | `a43e2ab3eb738be070b234ce8ceaa0032b1183f5b24e7d858d3bbdd7bbdff148` |
| server/services/experienceTellService.js | new | 6878 | `c6bdaf54d00ab1f7c5609ea852b58a7cd475f57548bd1b9bfba926ce575c4d17` |
| server/services/liveStateService.js | edited | 8780 | `530fccc5201eaf92916037f0fc4e8a8fa716c7f37a52b8b4797b8064bf63ea18` |
| server/services/lootSearchService.js | edited | 33563 | `f57ea3565ce87cf60df469d113ea9d1298fb069258f3c4a9ef9f591655b2f33f` |
| server/services/markerSchemas.js | edited | 85398 | `9cd1167af123065d99a531dcc03bdf993e9c027910c098fb5a888465f5f32f62` |
| server/services/questGenerator.js | edited | 20478 | `421e1fc0d547dc14e487ce7a90cb651677b8331f0f4d806ae563df5fa781c5f9` |
| server/services/questService.js | edited | 19701 | `89dccc55ba0f6725ceca8fa08cc325a1cb9c76e944c2b955843e57e1557f6473` |
| server/services/rollRequestService.js | edited | 86838 | `be66b94f621b57221b67778ab73906d41a6b2da3f873e5c9871ed324569becce` |
| server/services/sessionDeletionService.js | edited | 1923 | `5f21d33f716461294968feefc9da15cb08a1fae02127d002491f6cbf3edf0366` |
| server/services/sessionEndService.js | edited | 9138 | `7db7ba72557669b4f837098e493dc7bb5c9cd0e04dd049e29eceb872c6684551` |
| server/services/subclassService.js | edited | 67208 | `3e3830ac4ac9f87c32e014fc32356c604afa1cc8dff266b79bb37d865d720532` |
| server/services/xpService.js | edited | 13215 | `43bd9a82b542dfce4dc26fb1a4b94cdbd37472907e46094ade53b901412bca25` |
| tests/audit-cross-system.test.js | edited | 13960 | `282c3f18157c04e2f8344b44af99d2f488dd07bdf2da85c0fb062468c064683a` |
| tests/combat-review-life.test.js | edited | 10936 | `c5fec777ca7773064c2c058fc94e27e9f0dd323a268eaf301a4d252e78f34f88` |
| tests/creator-scores-above-18-save.test.js | edited | 9388 | `cb568b4b250b71257288f5235a10288d8c6a27314403e98653bfb7def0be52ba` |
| tests/experience-log.test.js | new | 16437 | `ef99b39f4fd170bb1b3c657ca0f53b1094822be690048d12e1dc8f1d10d76e29` |
| tests/experience-telling.test.js | new | 8934 | `a6767d8503207a1e709dc2008e8ea476e1f617da9a3ea713e5c7f87b6c07ec2d` |
| tests/h1-teach-the-markers.test.js | edited | 14220 | `94338d2027ad0caf6fda2ecd9c15910d51283cbfdcfee4de731b43536bd6a215` |
| tests/helpers/payQuest.js | new | 934 | `9f76d108df7b57a8a39b8ac0424d35b868c728f6d5ff8c307f8f77a4064f7d47` |
| tests/integration.test.js | edited | 154834 | `5fe8e9b223b482be408a2a71b0a9794585c72a5b7cf856023eed3b517788cccd` |
| tests/level-up-choices-carry.test.js | edited | 15215 | `ad72f2eb37b1200f5275fb34c5cddd6ce201393c208e354c1e31e8a8b929e012` |
| tests/level-up-off-by-one.test.js | edited | 11929 | `249796d452f183b00a0741540f5a659e5655caebc8f5792726111fd982aa0b67` |
| tests/live/experience-live.mjs | new | 16062 | `e10b2891028d65a19eab3a6b14c9fb247997d775f1bb986f95a07f6c5b6c1dc8` |
| tests/marker-strip.test.js | edited | 11370 | `819837671da4f10f0510ee5047f97deda331ad85142b318e8a5dbc3f567f53de` |
| tests/prompt-diet.test.js | edited | 17351 | `2171860d63baf31e0f7b0b2ccd4c6c5bd1a00f64a7e3ad234622e631b6f2d622` |
| tests/return-loop.test.js | edited | 53545 | `482549da818d6773d4d6af29588876ff7f7a052c144d577ae0c71bb914860b0f` |
| tests/scenarios.test.js | edited | 39563 | `656cd954d217d8d1ce24824845cf9d17cdf691dc148e53d487fa7d97233036c6` |
| tests/session-end-world-tick.test.js | edited | 16851 | `efce2c02c5a832b7e105663dd79e5999c491a9efbcad9228450bf10f14226ff3` |
| tests/session-end.test.js | edited | 7572 | `97159fcde4fbb1e1050887fe226c881cd9949301aa64bff7cb2e6897d8e446f9` |
| tests/session-xp-once.test.js | edited | 13651 | `5ad70f0d18c2d639f7909703e556f918d3aea4a8e2164c53a7cde4589c37e8df` |
| tests/species-trait-mechanics.test.js | edited | 19918 | `7f178fb7732633c04db278e5406253331922580d69566eb1681e7d2b588dad80` |
| tests/xp-service.test.js | edited | 8328 | `028fbc11fe3e6b5fed794b8caebee452154c24fb85dc7fdad5bc954c64e66bf9` |

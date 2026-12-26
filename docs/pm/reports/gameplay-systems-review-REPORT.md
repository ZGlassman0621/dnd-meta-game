# gameplay-systems-review: report

## Understanding first

This is a solo D&D 2024 game: one player character, with the Dungeon Master, companions and everyone else played by AI, and an engine that keeps the rules and the record. This job builds the loop around play: a talk about who the character was (Session 0), a short played Prelude, a meeting that opens every session, scenes that hand the moment back, time that really passes, jobs that do not wait for the player, and a page that closes the evening and takes a journal.

Where the brief and the live game differed:

- **Rounding of experience.** The brief says "nearest 50". The live rule in 1.0.308 is: up to the next 50 when that is nearest, otherwise exact, and never below what was earned. It was kept.
- **Where the repo is.** `HANDOFF.md` names drive `E:\`. The repo is on `D:\`.

Nothing in the brief had to be guessed past.

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

- Start commit `f57a116`, version 1.0.308, after `git pull origin phase-4-hybrid-combat` (already up to date). Combat, loot and experience are under it.
- Branch `phase-4-hybrid-combat`, in `D:\DnD Meta Game\dnd-meta-game`. New version **1.0.309**. One migration: 145.
- **Committed locally as `181e5798008562e307bffc4eb67ab3543a64649f`; not pushed.** The branch is ahead of GitHub by this job's commits and ten earlier ones.

## Throwaway-database proof

- `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before the first suite, and the same after the last suite and the last live scene.
- The suites ran through the project's own runner, or a copy of it that gives each group of files its own new database outside the repo, with the model addresses dead and no key.
- Each live scene is its own process on its own new file. It asks the open database for its file name and refuses to start unless that file is in a folder called `live-throwaway`.
- Migration 145 was also run on a **copy** of the real database: 5 characters, 2 campaigns and 2 sessions still there, no broken links, integrity check ok.
- Nothing was restored from the six test-era backups. No player data was purged or changed. Migration 145 only adds eight tables and three columns.

## Loop audit (state before this job)

| # | Item | Found | Evidence at `f57a116` |
|---|---|---|---|
| 1 | Campaign start | **Absent.** The creator led to the New Campaign form, then cold into the adventure. No Session 0. Older Prelude code existed but no screen reached it. | `client/src/App.jsx`; `server/routes/prelude.js` (parked) |
| 2 | Meeting before play | **Partial.** A page with last session's summary and a start button. No talk, no proposal, nothing recorded. | `client/src/components/SessionSetup.jsx` |
| 3 | Handing the moment back | **Partial.** The DM was told to "pass over the road, the chores and the waiting in a sentence". Errands had no record. | `SCENE_CRAFT` in `server/services/dmPromptBuilder.js` |
| 4 | Time and travel | **Partial.** Hours were on the record. A road of several days passed in one jump, and the prompt taught that. | `server/services/journeyService.js`, `dmPromptBuilder.js` |
| 5 | Rest | **Mostly right.** 1 hour and 8 hours, refused in a fight, shelter judged in the fiction. One long rest a day was enforced nowhere. | `server/services/restTimeService.js`, `restJudgmentService.js` |
| 6 | Quests and hooks | **Partial.** Offers were recorded, but none aged. They lapsed silently when the chapter ended. The chapter's own trouble was announced by a system line, and the page showed "Situation 2/5" with consequences nobody had told the player. | `server/services/campaignChapterService.js`, `ChapterPanel.jsx` |
| 7 | Stopping and coming back | **Partial.** State was kept. A session still open dropped the player straight into the transcript. The recap was written from the DM's whole prompt, held-back record included. | `server/routes/dmSession.js` (resume) |
| 8 | Session close | **Partial.** Experience was built. No loot summary, open quests, important items or journal. Time away was asked in a browser pop-up. | `client/src/components/SessionRewards.jsx`, `sessionEndDowntime.js` |
| 9 | Rolls made for the player | **Present in five places**, listed next. | |
| 10 | Rewriting the past | **Present in five places**, listed after. | |

**Every path that rolled for the player:** the Hit Die at a new level (with a re-roll button); every Wild Magic die after the first; a haggling answer that showed the difficulty; hours worked on a long project; asking around for news in downtime. All five are closed: the player is asked, and types the dice. The last two have no screen today.

**Every path that rewrote the past:**

| Path | Now |
|---|---|
| "Abort" a session after playing it | Refused once the player has said a word. Before that it is "Not tonight". |
| Delete a session outright | The same rule. |
| Move the date backwards | Refused. |
| "Undo Changes" after a session | Kept as a correction of the game's own miscounting only. The server does it once, and records that it did. |
| A promise the player says they never made | Already an engine-error correction, on record. Kept. |

Two edits remain, and are not rewrites of played events: the player's own Campaign Memory notes, and the sheet's button for restoring spell slots.

## What was built, in gameplay terms

- **Session 0.** After the creator, the DM sits down with you and asks what lies behind what you already told it. It never asks the same thing twice and never makes up your past. Your answers are kept as short records.
- **The Prelude.** You play a handful of scenes from that life: somebody who mattered, something small of theirs that becomes yours, something left unsettled, and setting out. It moves no calendar. What was left unsettled comes up later, one thing at a time, for you to take or leave.
- **The meeting before play.** Every session opens with it. The DM recalls last time, proposes where to pick up, and talks over anything you like. "Sounds good" ends it at any point. If you ask to change what was played, the DM says no and offers a way forward. If you invent a rule, the DM can help shape it, and it binds from then on.
- **Scenes hand back.** The DM shows you the market and stops. Send Bram for rope and the time passes, you do other things, and Bram comes back with the rope and the change, or with a reason.
- **Roads are lived a day at a time**, with camp closing each day. Ask to hurry and the quiet days pass, each on the calendar.
- **One long rest in 24 hours.** A second is refused by the story.
- **Jobs do not wait.** Each has its own nature. It can end badly, be done by somebody else with a name, or stand open while the giver grows cooler. You find out when somebody who could know tells you.
- **Coming back** always goes through the meeting. Real days away move nothing in the world.
- **After the session** there is one page: what you learned and why, a level if one is owed, what came and went, what is worth remembering that you carry, what is still open, time away, and your journal.
- **In play you hear only the DM.** Arriving somewhere and finishing a job no longer print a system line over the story.

## Rulings

| Ruling | State | Notes |
|---|---|---|
| GQ1 No retcons | Built | Paths above. Agreements apply from now on. Seen live: the DM refused to change what had been played. |
| GQ2 Session 0 and Prelude | Built, an attempt | Shape is a proposal, G1 and G2. A companion earned in the Prelude is **not** built: recruiting belongs to the companions section. |
| GQ3 Scope fence | Kept | |
| GQ4 Opening | Built | The recap is written only from what the player knows. |
| GQ5 Describe, then hand back; errands | Built | |
| GQ6 Travel day by day | Built | |
| GQ7 Book rest | Verified, one gap fixed | 24-hour rule added. |
| GQ8 Living hooks | Built, an attempt | Mechanism is a proposal, G3. |
| GQ9 Resume | Built | |
| GQ10 After-session account and journal | Built | Design pass pending, below. |
| GQ11 Player's own dice | Built | Five paths closed. Only the banked Perception die is hidden. |
| A1 Meeting always | Built | |
| A2 Own dice, no difficulty shown | Built | Haggling no longer returns a difficulty. The DM's words outside the story drop any sentence that names one. |
| A3 Adventure independence | Built | Session 0 and the Prelude are never told what the adventure holds. |
| A4 Failure has a cause | Built | An errand fails only for a reason on record. An ending is recorded before anyone tells it. |
| A5 Downtime after the MVP | Kept | |
| A6 Time between sessions | Built | On the after-session page, or in the meeting. |
| A7 One record | Built | |
| A8 Start in -360 DR | Verified | Seen live: 1 Hammer, -360 DR, before and after the Prelude. |
| A9 Creator immersion | Built | |

**Where each Session 0 answer lives.** The creator already asks for personality, ideals, bonds, flaws, organizations, allies, enemies, backstory and notes. They stay in those boxes, and Session 0 reads them. Only what is new goes on record, as somebody who mattered, home, growing up, why this calling, why they left, a keepsake, something that happened, or something unsettled. The DM is given all of it in every scene.

## Claude Design flag

**No Claude Design input for the after-session page exists in the repo.** `DnD Meta Game UI.html` covers the meeting before play (board 4) but not this page. A working page was built in the game's existing style. **The design pass is still pending**, and this layout is not that design. The data it can rely on is in G7.

## Tests

- **Full set, builder's parallel run: 349 of 349 files green, 27,813 checks passed, none failed (101 seconds).**
- `gameplay-loop` and `gameplay-loop-client` also through the project's own runner: 138 of 138 (114 and 24).
- New: `gameplay-loop` (the server side, every branch: expired, done by others, still open, a judgment that does not hold; errand back and errand failed; rest refused; journal written and skipped; retcon paths) and `gameplay-loop-client` (the screens, used as a player would).
- Named imports checked against real exports: 1,310 checked in 42 files, none wrong. The client builds.
- Two earlier full runs each had one red file that passed on its own afterwards. `dm-worldbuilding` lost a connection while live scenes ran beside it. `tertiary-play` had found a real but tiny fault: a save still on its way could bring back level-up choices after "Start over". That is fixed.

## Live scenes

On the main voice. Every call is on the spend record as answered by it, so none was a silent fallback. **Total $1.44 of the $3 cap.**

| Scene | Spend | Result |
|---|---|---|
| Session 0, Prelude, meeting, opening (twice) | $0.33 | Passed. Six Prelude turns. Blue chalk came into the pack. Date unmoved. The second run was in -360 DR. |
| Market and errand (twice) | $0.17 | First run void. Second passed: Bram left with 2 gp and came back an hour later with rope and 1 gp. |
| Three-day road (three times) | $0.28 | First void. Second arrived on the third day but showed a system line and kept asking for an old roll. Both fixed. Third clean. |
| Ignored urgent job (twice) | $0.18 | First void. Second passed: the DM judged the missing boy urgent, three days. He came home alone, weak. Nothing was said until the player met his mother. |
| Close, journal, meeting, resume (three times) | $0.48 | Passed. The journal was kept word for word, and the DM said what it took from it. "Change what happened" was refused. A player's rule was agreed and then worked in play. "Sounds good" at once also worked. |

The three void runs used a test session with a bare prompt, so they proved nothing. The scenes were changed to open a real session. "Done by others" and "still open" were shown by tests, not live. In the live run the ending that came true was "expired".

## Secret-leak check

- **No leak in any scene.** Calls made outside the story (Session 0, Prelude, meeting, job judgment) were never given the adventure's secret, in 14, 14, 5, 5, 6, 1 and 1 calls. The player was never told it either.
- Closed on the way: the old resume recap was written from the DM's whole prompt; the chapter page showed consequences nobody had told the player; a difficulty could survive in a recap.
- Unidentified items appear by their look only, on the after-session page and in the meeting.

## Proposals for Zach (section G)

**Everything here is a proposal. What was built is a default awaiting Zach, and each number is one named constant or prompt line.**

1. **Session 0 shape.** Built: a talk, not a form, that ends after three or four good answers or whenever the player says. Considered: a fixed question list (feels like a checklist). *Recommend keeping it.*
2. **Prelude shape.** Built: played scenes. The DM starts bringing it home at 6 player turns and closes by 12. The player can move on at any time. Considered: folding it into Session 0. *Recommend keeping it separate, right after Session 0.*
3. **How jobs age.** Built: when a job is offered, the DM judges that one job once: how urgent, how many days, and two or three ways it could end. The engine rolls among them, weighted 3, 2 and 1 for likely, possible and unlikely. Another band goes on record by name before it can finish anything. If the judgment does not hold up after 3 tries, the job stays open. Considered: one fixed number of days (ruled out by Zach), or the DM deciding afresh each day (it could change its mind).
   - *Farmer's child:* urgent, a few days. Likely lost, possibly found by a named guild, or still missing with the farmer 5 points cooler.
   - *Village defenses:* pressing, about as long as the orcs need. The village falls or loses people, or a hired company holds it.
   - *Petition the lord:* patient. No day is set, and it stands until somebody acts.
4. **Travel days.** Built: country, sky, other travelers, talk, a moment or two to take up or pass by, then camp. Only the player's own words hurry it. Bad weather or a roll that is owed stops the hurry.
5. **Agreements and corrections.** Built: an agreement is a dated note that applies from then on. The fence: a correction may only undo what *the game* miscounted, never what somebody did, and it is itself recorded.
6. **Journal wording.** Built: "What would Tessa write tonight? What they saw, whom they trust, what they mean to do. Your Dungeon Master reads it before you next play. You can leave the page empty." Shown once. The DM gets the last three entries as the player's own view.
7. **After-session order and what Claude Design gets.** Built in the order listed above. `GET /api/table/session/:id/account` returns `summary, date, experience, level, loot, counted, carried, quests, timeAway, journal`. States to draw: opening, could not open, nothing changed hands, level owed, no open quests, character dead, journal kept.

Two more defaults: a session left for 6 real hours opens with the meeting again, and errands in the same place take 1 hour.

## Decisions made, with the cost to reverse

| Decision | Reversal |
|---|---|
| Every Play button leads through the meeting; the server uses one that was held but does not refuse to start without it | Small: one check on two routes would add the refusal |
| "New Adventure / Continue" is gone, since the meeting settles where play picks up | Small |
| Arrivals and finished jobs are told to the DM, not printed | Small: a few lines |
| A check nobody answered is dropped after 8 hours of game time | One number |
| Personal threads: none in the first session, then at most one a session | One function |
| The old pre-session recap and time-away pop-up were deleted | Git history |
| Session 0 records what the player said only if it can be found in their own words | Medium |

## Needs Zach's decision

1. **Which of the seven proposals above stand as built?** All can be changed later. The numbers most likely to be felt in play are the Prelude's 6 and 12 turns and the 3, 2, 1 weights.
2. **Should something named in Session 0 that is real gear, such as a sword, go into the pack?** Today a small keepsake from the Prelude does. Gear named only in Session 0 is on record but not added, because the creator already hands out gear. So the DM can remember a sword the pack does not hold.
3. **Who does the Claude Design pass for the after-session page, and when?**

## Not done, and known edges

- **An earned companion in the Prelude** is not built (see GQ2).
- **Two things in one message** ("strike my sword, then ask Ilsa which way he went") can be read as one question and get "That I do not know". It is the existing guard on facts. Said one at a time, both worked. Left for the roleplaying section.
- **Wild Magic "Roll Again"** still re-rolls once, not every turn for a minute. Existing.
- **A chapter ended by its own trouble as a session closes** still queues its news as rumor.
- **Parked downtime screens** still use random numbers for things that are not the player's roll.
- While building, the builder once overwrote `server/services/tableVoice.js` by mistake. It was restored from git at once and is unchanged.

## Cost and usage

Live scenes: $1.44, on the main voice. The Claude Code cost of this session, and what remains of the monthly cap, cannot be measured from here.

## How to verify on :5173

1. Make a character and a new campaign, then press Play. Session 0 opens. Answer two or three things and press "That's them. Let's go on".
2. Play the Prelude to its end. Read the meeting, and press "Sounds good".
3. In a town, say you go to the market. The DM should stop before you speak to anyone. Send somebody for rope, do something for an hour, and look for them.
4. Rest the night, then try to sleep again at once. It should be refused in the story.
5. Press "Stop for now", then "End the session". Check the page against what happened, write a journal page, and close the book.
6. Press Play again and ask the DM what it made of the journal. Then ask to change something you did.

## Files changed

Size and SHA-256 are of the file as committed (`git show <commit>:<path> | sha256sum`).

| File | | Bytes | SHA-256 |
|---|---|---|---|
| CLAUDE.md | edited | 92635 | `e46d721fa153156c44812476d91b8bbc6d4d26b773bdae9d17219dfdc7da7cd5` |
| client/package-lock.json | edited | 57499 | `8e6f3c08a805bfdb8097bb0225f1b1d84772c3690f198aa8f066b560cd783fb5` |
| client/package.json | edited | 427 | `a7b726f89d03985dc798e9f350753d1c7fde583eb6e156ac3bd2415a81ba5b04` |
| client/src/App.jsx | edited | 19681 | `91d71adeb79dc45ea13ce4c19b146840dde2182f1ae60794cec19de544d3e0c6` |
| client/src/components/BeforePlay.jsx | new | 6177 | `87e0ba0ae40a3419e66566cecd2d8e1d2835908f8b711d3c413898a7dbfed22a` |
| client/src/components/ChapterPanel.jsx | edited | 9384 | `c4e52ba8788acb3fbd3a9c21d3f28167f11d1ecdc499041646f2a7509fdbae65` |
| client/src/components/DMSession.jsx | edited | 109948 | `22147085cc03a2e57e8c442f31a60ae2595fc4dca2df0a5071d6050151090177` |
| client/src/components/LevelUpPage.jsx | edited | 101910 | `2279efc690ca9e91ddccdeaf3a468ac71843debc437ead42f3509dfc3586f87a` |
| client/src/components/SessionRewards.jsx | edited | 10720 | `cab1c971780e8180b381d95ecda2fb65c6a555260c5c3eaefcd1d3fe4d7d8c2f` |
| client/src/components/SessionSetup.jsx | edited | 6176 | `de0232c12bc7ef594a5fe7b77da3652f2fca5fe99d3687e456c8c219386dfc7a` |
| client/src/components/sessionEndDowntime.js | deleted | | |
| client/src/styles/tertiary.css | edited | 35604 | `b753f7973451f2cace5d2f816ad83796745ceada26b79fc3c3d960b66eaa8420` |
| docs/pm/gameplay-systems-review/BRIEF.md | new | 33254 | `ecc9f617601e9fa7dd4f34e3e8d998f7fd298a7c359c8e30bfe36658bc170fbb` |
| package-lock.json | edited | 124787 | `a1f73fba668cc20ea18622a830bb7f311452eddd7ad60463ec0c2880458977ef` |
| package.json | edited | 1912 | `ec887712eddebd1635bdec19c4161a7605e7358c51cbfbb6d9fc2ab5e52de1f9` |
| server/index.js | edited | 6255 | `9f245ab2a2529a5723a48d673e7bd44f48272b8f204fdfe33b29788669236e39` |
| server/migrations/145_gameplay_loop.js | new | 6500 | `5e029e00a2ac3a39c7522ec7e653ddd2d05097a944d46023d66548367f82b516` |
| server/routes/character.js | edited | 472535 | `7cc767e1f460b0a3e10b49e43a800ed2840ef6ea8665d344f9eaff61ee8deefd` |
| server/routes/dmSession.js | edited | 343208 | `9818fdc8b5a226546850fb050629c0b1dbf26218d954416649c2f79c0967d2b2` |
| server/routes/downtime.js | edited | 75374 | `744f8688adb335c57ce24a399c3315e9779e0477c1482299836fa492ba19d36c` |
| server/routes/merchant.js | edited | 12328 | `089361368574f0b9457b6b7490967c2511ef233f03c74de621606748c0c1d6fa` |
| server/routes/partyBase.js | edited | 19004 | `3fbdec467a4157fef3112e2af9b7b04287d886edbd2a8a61036b16a47baa3f78` |
| server/routes/tableTalk.js | new | 6695 | `77c4d676b4d786c39e4b6afa9c043f69ee8ecb65e84e99ab17eeac2d41244b36` |
| server/services/afterSessionService.js | new | 9796 | `939f6f30eda2aedeb0107af5e24ad543db4bcc20445b1bb79b90ec0b6dd50174` |
| server/services/campaignChapterService.js | edited | 52709 | `bb0d0c8ed2b45e97c89c77453a8295b4272791953cda5966c58ff375ca3da9dd` |
| server/services/campaignLedgerService.js | edited | 32607 | `541a3d853a7a251576db983b6f8c5908ea6482fdce9f55cc04f27e848bfe3ca8` |
| server/services/campaignRecallService.js | edited | 16357 | `e3e12f11e975437f7ba512925fb3a4f5c5b4da36d244507c4fb1afbf938f1aa8` |
| server/services/campaignRollingService.js | edited | 17823 | `05039519a7411c3115fbdd9b5a62341380baf5a2881022320603a01ab2565faa` |
| server/services/combatTurnService.js | edited | 15566 | `b6a6db467729f3ad883a31f420b8e03d58cddbbd7a7467bcb190f0ce599ba9f4` |
| server/services/dmPromptBuilder.js | edited | 226301 | `07332da25067943b22c7432bba1d7730e61f3e97bcdd4340ee542054c94f0101` |
| server/services/errandService.js | new | 12539 | `aa1f8a2fd17265f27cfc4fe4ba10b5942457d1143b955cbd14cf30620f8a73ef` |
| server/services/heroStoryService.js | new | 8830 | `27b7fb0835f32071643fe866456e36923c2d29f83ef25fbb1ee424efe1cdee96` |
| server/services/hookLifeService.js | new | 20022 | `18501218353351a2c9ad964ed5a1229bf943992495e53d73707ddca01be1b28e` |
| server/services/journeyService.js | edited | 19240 | `bf54b92b453a7a1c2855051c0590c918a51c9cf85270df391803f54ffa0c15a6` |
| server/services/liveStateService.js | edited | 9106 | `acbccfc281281628ae010bc4f745d8c78590fc00771cb0ae5fa054ec2654aec7` |
| server/services/longTermProjectService.js | edited | 6739 | `936062b367cab007f09d1619841eb3c377bb9f8841139656a04224ce8289fa00` |
| server/services/magicItemDiscoveryService.js | edited | 19749 | `cfbd5f1dd56cea8d2c385f1131c5806c8039c6e8eacd36397354da2bb7a02af8` |
| server/services/markerSchemas.js | edited | 86372 | `095a54cb512eed6504042c5b2c82ab6e39384a863c68d3615ed8675bc3c301fa` |
| server/services/outOfStoryVoice.js | new | 2011 | `c9b7472b60e7ffcceacbea2a3865631822b310db6102a02897cff2052e77f829` |
| server/services/playLoopService.js | new | 2558 | `2dd522cba4285c78ce68c60e79dbd1976453944c0110336bfe8ca6ec5fc08e64` |
| server/services/playedPreludeService.js | new | 10512 | `a8dc242ebdc501dd62345d0e95c70de07c1e9bab5fa4a9b5610e6ae9dd56abbe` |
| server/services/restJudgmentService.js | edited | 4334 | `0f5115080283fa94e119802758199ea1a1deaa87434654dc7d7d3ace251ffe6d` |
| server/services/restTimeService.js | edited | 71777 | `643f7cef012fe4c32587c20dd0849c57a1867136321ede8e2b594fb7935fc26b` |
| server/services/rollRequestService.js | edited | 87910 | `de5e647e1cf75615d902a6972d72b64e59d85538500afee98af758005cc9b6c1` |
| server/services/sessionDeletionService.js | edited | 2081 | `5a8a1042e11bb58146b4275b488e9537d2b66e798ce62e47f47029f24de65ad7` |
| server/services/spellCastService.js | edited | 126729 | `4d9d6f4e1b19f987f18f824c2df1c7d85d0278a4e001369904b0221a51c9f017` |
| server/services/tableTalkService.js | new | 31485 | `d2e9aac54d4988a584be73d2dd8ef08f73825d23378e7ea2c5ce4463095ccfe3` |
| server/services/tellFindsService.js | edited | 9770 | `0c8a3afafc93788e2b33b1582f95fb985884edda8a53db1ac644d39ee096fed1` |
| server/services/wildMagicService.js | edited | 51769 | `b73d4d90dccfec7b79c37a608b241423585e9cf4f20e69116e40558b8cc0597d` |
| server/utils/campaignGate.js | edited | 3375 | `b7da43949e978ba0515e81bc8fa3ef06eedeedfeb9898b4e8c1d8d7a198cafd3` |
| tests/audit-fixes-client.test.js | edited | 21747 | `10c947fffb45cb4cb935bf8d25001e51dffaa3858251e926b4bd98c865f51258` |
| tests/audit-fixes-server.test.js | edited | 31081 | `664b3efd9ff0d22c21a08eda3153eb3b335929f0456044d084d4218657703ba6` |
| tests/campaign-play-slice.test.js | edited | 45177 | `580a59fb6f478ebaebf5472d21bc2d3415a7a6c6c51de0d81f479c672b7676e7` |
| tests/campaign-start-flow.test.js | edited | 15573 | `33e1c6550554ecfd909174f39e3f07b19a79c880216757a035ed835cac01c1db` |
| tests/class-audit-severe-seven.test.js | edited | 31840 | `cdb117a6b3f83e11ca7403bf55eacbc814055cefc1f464bd74c2384b7b231ee2` |
| tests/dead-screens.test.js | edited | 13483 | `9e8193c33933ade1efa85415154fc224adb051baef5da90403c5f055074b56b9` |
| tests/dm-worldbuilding.test.js | edited | 22007 | `7ba1b8b0e3f44ceb9d3c4241216ec5c07a7d174c8221b8c79fad3ff09d2cb94b` |
| tests/engine-gaps.test.js | edited | 23432 | `2214af31c51e984a1e0dcc1b440c64938bbff08baf9ca6dd03e7f14d042b8df5` |
| tests/gameplay-loop-client.test.js | new | 11118 | `4c487a90a582ba31ce7dea7c6a29009d18bf68b0b11ca35e5941a9d62b516d17` |
| tests/gameplay-loop.test.js | new | 41995 | `1b8cc85307eae0b77a42bc1635a177b2ab3c649ad4f6819ebd71026672f1de60` |
| tests/h2-h3-2024-rules.test.js | edited | 24061 | `87ec3b46f96d1c0f041858c3a3497b4b29db9972954f29aeacb1f8eaffd01d70` |
| tests/helpers/liveLoop.js | new | 15062 | `c1e7df9bd5fe7ddf4eee863a4b7b2b6d7a379b59220053acd717ebaa5ae5314e` |
| tests/helpers/llmHarness.js | edited | 19881 | `b9a92951120b05600202a1a099a3844eb3dbda45c64c99a62270e0ea6fdaaaaf` |
| tests/helpers/loopFixtures.js | new | 1983 | `262ba3f7b7040e9df6fe8ccfb8949201dee5e453179cd4f43eb1d91d356451cf` |
| tests/marker-strip.test.js | edited | 11648 | `d64cfa52801142f29804d67fad7f9d34bab6004cd918ece005acf0397be50843` |
| tests/mechanics-hooks-spellcast.test.js | edited | 52487 | `18cc6a9305a33ee75bf16ec5d9b53ba986fbe08d573dd6ba6f7177e2cd35eece` |
| tests/return-loop.test.js | edited | 52009 | `1607b001f38c36a17521399eaaa66c12c0213393d242106f97a674f62e38bf9c` |
| tests/slower-revival.test.js | edited | 35993 | `556a9ee7069f8706b38e37122d7623be9bcad8365e5152eba7979b4c62a6a61c` |
| tests/tertiary-play.test.js | edited | 22045 | `e957f43b78191bbf9bfe95e0616a035c91d155459f8e2fc9c4a2611dccd5c682` |

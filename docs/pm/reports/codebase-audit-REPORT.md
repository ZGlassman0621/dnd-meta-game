# Report — codebase-audit: the brewery's year, what breaks in play, and the UI map

Builder: Claude Code (Opus 5.6). Brief: `docs/pm/codebase-audit/BRIEF.md` (placed by this job).
Branch `phase-4-hybrid-combat`. Repo path on this PC: `D:\DnD Meta Game\dnd-meta-game`. Version 1.0.282 → **1.0.283**.

**Updated 2026-12-21** with Zach's answers to the three questions, and the brewery's setting.

## Understanding

The project is a solo D&D 2024 "forever game": one person plays one character, and an AI plays the Dungeon Master and everybody else, in a lasting Forgotten Realms world. The MVP opens on one adventure, *A Most Potent Brew*.

This job has three parts: move that adventure to −360 DR (the only code change), audit the build for faults earlier builders missed, and map every screen against the new ("tertiary") design.

**Where the brief, the design file and the live build disagree:**

1. **The design file has a different name.** The brief names `DnD_Meta_Game_UI.html`. I read `C:\Users\Zachd\Downloads\DnD Meta Game UI.html` (6,885,022 bytes, dated 2026-12-21 09:47, SHA-256 `1d40f2fad63181d70132c45fafb9e944fd164d0ab86d06f229e2bc7aaad45900`). I took it to be the same file.
2. **The design has no board numbered 2.** Boards run 1, 3, 4, 5, 5b, 5c, 6, 7, and States. Zach has since confirmed that board 2 was the character creator, dropped because the creator had already been overhauled.
3. **The design's own date conflicts with the ruling.** Its header reads "Year of the Ageless One, 1492 DR", and its story uses Waterdeep and the Yawning Portal. Settled: see Zach's rulings.
4. **The design has "Roll d20" buttons.** The build follows Zach's 2026-11-23 rule that the engine never rolls for the player. Settled: see Zach's rulings.
5. **`CLAUDE.md` said the brewery's year was unknown.** Corrected in the 1.0.283 follow-up.

## Verdict

**BUILT + GREEN on the suites I ran.** The year and setting are built, and the audit and UI map are delivered. Areas not covered are listed under Not done. The full gate has not been run; it is Zach's.

## Files changed

No migrations.

| File | Bytes | Change | SHA-256 |
|---|---|---|---|
| server/data/campaignOutlines/brewery.js | 5916 | edited: `year: -360`, `region`, the town in the brewery's description | 7bb1fdf482500ec901f7bd701b836bc849036994a34bc283b2be24c2e243e9ad |
| server/services/campaignBuildService.js | 35520 | edited: a build uses the outline's region when it names one | 3f18e0be0af025f39c276e62d35d715c9f0f69b0fb22e32397dd7df0985cd585 |
| tests/campaign-start-flow.test.js | 15857 | edited: year pin, three added assertions | e60dc7ee41034a1d67fbca248f5744c5763452be79e80b04a64efc8bb926f331 |
| CLAUDE.md | 61993 | edited: brewery year and region rule | c9e51bd6467fe4055f7c520d6af14d4b35918c70347acbbdb048f0c6142cc9e5 |
| package.json | 1888 | edited: 1.0.283 | 3bbee206343d6caa7d44cf4e03155fee79e439405a4b14ed179140adce7c81e8 |
| client/package.json | 427 | edited: 1.0.283 | c1a9f50b0fe397a5390e957ab3464e2ce7a4316f089462cf0a8799949a8fe097 |
| docs/pm/codebase-audit/BRIEF.md | 4693 | new: the brief as given | 61402370a9cbac8286edc2fd39b0ca003380dd4fc476faf4571570f3cdc1c777 |
| docs/pm/reports/codebase-audit-REPORT.md | — | new: this report | — |

## What was built, in play

A new brewery campaign now starts in −360 DR. The campaign, its world clock and the character all take that year, and the play screen opens on "1 Hammer, -360 DR" (seen in a browser).

It is set on **the Sword Coast, a mile or two outside a small town with no name**. The DM is told this in every scene. Before, the DM was only told "Forgotten Realms". A region given to the build still wins.

Campaigns that already exist keep the year and region they were built with.

## Audit findings

**How they were found.** I ran the real server against a throwaway database with a stand-in local model that returns scripted replies, and drove the real screens in a headless browser. No live model was called and nothing was spent. The real `local.db` was read only through a copy.

**Evidence labels.** *Ran* = I reproduced it. *Read* = from the code only.

### Breaks play

| # | What the player meets | Evidence | Why no suite caught it |
|---|---|---|---|
| B1 | **Leaving and returning to a session shows the DM's hidden notes.** The story reappears with raw markers, including secret DCs (`[ROLL_REQUEST: … DC=15 …]`), and the engine's opening instruction appears as something the player said. The pending "roll a d20" prompt and the fight tracker are gone until the next message. | Ran, in the browser. `GET /api/dm-session/active/:id` (`dmSession.js:367-400`) sends no cleaned text; the client falls back to the raw text (`DMSession.jsx:420-423`). | `marker-strip.test.js:135` tests a different route, which the client does not use; `:155` only checks that a line of source exists. |
| B2 | **A short rest never heals a new character.** The rest passes an hour, but no Hit Dice are offered. This lasts until the first level-up. | Ran. The creator never writes `hit_dice`; only level-up does (`character.js:8396`). It is empty on all five characters in the live copy. `restTimeService.js:636-638` then finds no dice to offer. | The rest suites write `hit_dice` onto their test character by hand (`player-rolls-out-of-combat.test.js:63`). |
| B3 | **New characters start with no weapon in hand.** A cleric who swings a mace is told "Unarmed Strike", for 1 damage, with no explanation. The weapon is in the pack and must be equipped on the sheet first. | Ran. The starting package fills armor and off-hand only. `partyAttackService.js:205-215` ignores the weapon the DM named. | `creator-next-stage5-validation.test.js:680` asserts that the main hand is **not** set, so the suite protects the fault. |
| B4 | **Deleting a campaign that has been played fails, after destroying it.** The player sees an error. By then the chapters are gone and the hero has been removed from the campaign, which still says it is ready. | Ran: one session is enough. `campaignService.js:107-142` deletes from a hand-kept list with no transaction. `campaign_weather` (written once a session starts) and `story_chronicles` are not on the list. Both campaigns in the live copy have rows that would block it. | Delete is tested only on campaigns that were never played. |
| B5 | **A failed turn loses what the player typed.** The server's message says "Your words are kept", but the box is empty and the line is gone. | Ran, in the browser, with a forced 503. `DMSession.jsx:785-802` restores the text only for errors 400 and 409. On those two, *read*: the last message is removed twice (`:799` and `:926`), which also hides the previous DM reply. | No suite runs the play screen. |
| B6 | **If the server stops while a campaign is being built, that campaign is stuck.** Play stays locked at "still being built" and no button offers a rebuild. The server would accept one. | Ran (state set by hand). `campaignChapterService.js:63-73`; the Campaigns page offers the button only for failed or unbuilt campaigns (`CampaignsPage.jsx:250`). The next-chapter path already handles this case (`:352-354`). | No suite restarts mid-build. |
| B7 | **"Clear History" does nothing once a session has been completed.** No error is shown. **"Abort Adventure"** can fail the same way, for example when queued news was delivered in that session. | Ran: both return 500. `dmSession.js:5309` and `:5457` delete the session while other records still point to it. *Read*: the client ignores a failed clear (`DMSession.jsx:602`). | Not tested after real play. |
| B8 | **A failed backup shuts the game server down.** A backup runs after every session end. If it fails (a full disk, for example), it ends the whole process. | Ran in a separate process: exit code 1. `backup.js` calls `process.exit(1)` inside `main()`, which session end runs inside the server. | The test runner turns this backup off (`run-tests.js:68`). |
| B9 | **Every use of the Short Rest or Long Rest button opens a "Downtime Activity Detected" box whose Start button always fails** with "Invalid activity type". | Ran, in the browser. The button's own words trigger the detector (`dmSessionService.js:109`); `routes/downtime.js:847` rejects "rest". | The two halves are never tested together. |
| B10 | **Retry on the New Campaign form can hang** at "Creating campaign" if the first step was the one that failed. | Read. `CampaignsPage.jsx:650`. | No suite runs the form. |
| B11 | **Downtime adventures fail outright when the model does.** The built-in fallback is never reached. Post-MVP, but reachable from a home tile. | Read, plus lint. `adventureGenerator.js:82` uses a name that does not exist there. | No suite for this file. |
| B12 | **One Prelude step calls a function that was never imported.** Prelude is post-MVP. | Read, plus lint. `preludeSessionService.js:1286` (`loggedChat`). | That path is not run. |

### Wrong silently

| # | What goes wrong | Evidence | Why no suite caught it |
|---|---|---|---|
| W1 | **Ending a session can add loot, and charge gold, a second time.** Items and gold already changed hands during play. At the end the model lists what was gained and spent, and the client applies that list automatically. | Ran with a scripted reply: 1 ledger became 2, and 7 gp became 2. The model is never told to leave out what was already recorded (`dmSessionService.js:330-344`). How often a real model causes it was not measured. | `apply-inventory` is tested only for its campaign check. |
| W2 | **Story loot is swapped for a shop item with a similar name.** "Silver Locket" becomes **Lock**, "Old Ring" becomes **Gold Ring**, "Locked Box" becomes **Lock**, "Ruby" becomes **Ruby of the War Mage**. | Ran. `merchantLootTables.js:772-774` accepts any partial match in either direction. | Tests use exact catalogue names. |
| W3 | **The date on the play screen never moves during a session.** After rests and three days it still showed the first day. | Ran. The screen is sent the session's start date. | Not tested. |
| W4 | **The hour used for weather and time of day drifts from the real clock** (17:00 against 13:00–14:00). Midnight is read as 8 in the morning. | Ran. `scheduleService.js:104-118` compares day and year, not hour; `dmSession.js:1045`. | Tests compare days only. |
| W5 | **Death has no ending.** The DM is told the character is dead, but the player can keep typing and can start a new session with the same character. No screen mentions it. | Ran. Nothing in the client reads `is_dead`. | Tests stop at the death itself. |
| W6 | **A second character who joins a −360 campaign stays in 1492** until their first session ends. This is new: the year change exposed it. | Ran. The clock only ever moves characters forward (`scheduleService.js:104-118`). | Until now every date was 1492. |
| W7 | **Haggling rolls the player's d20 for them,** against Zach's rule (2026-11-23, confirmed 2026-12-21). | Read. `merchant.js:300-302`; the shop never asks for a number. | No suite holds this screen to the rule. |
| W8 | **Two "End" requests at once both run in full** (for example, a reload during the wait). They made 12 model calls between them. XP was not doubled. | Ran. `/end` has no lock, unlike turns. | Not tested. |
| W9 | **"Written for your character" plans are told the year is 1350 DR** whatever the campaign's year. | Read. `campaignPlanService.js:292, 335, 377`. Does not affect the brewery. | Not tested. |
| W10 | **Some year readers drop the minus sign,** turning −360 into 360. | Read. `dmSession.js:1313`, `dmPromptBuilder.js:1527, 2528`. The brewery does not use these paths. | Negative years are new. |

### Cosmetic

- **C1** New characters' sheets show "0 / 0" XP and "NaN% to Level 2" (ran; `CharacterSheet.jsx:2119-2129`).
- **C2** A "+500 XP" button is on every player's sheet below level 20 (ran; `CharacterSheet.jsx:2131`).
- **C3** The roster shows "-1 days ago" for recently used characters (ran; `HomeFlow.jsx`, a UTC time read as local).
- **C4** Level-up offers a dwarf "+7 HP avg" and gives 8 (ran).
- **C5** Out of combat, the prompt for the next death save appears only on every second message (ran).

### Theoretical (not seen; listed last on purpose)

- **T1** The local model has no time limit, so a stalled Ollama would hold a turn. The lock frees itself after 10 minutes.
- **T2** Removing a character from its campaign mid-session would block ending that session.
- **T3** Only the newest 10 backups are kept, so 10 session ends replace them all.

### Areas that came back clean

- **Imports and addresses:** all named imports resolve, and all 352 client API addresses match a server route.
- **Undefined names:** only B11 and B12 across 629 files.
- **Database shape:** the live copy matches a freshly migrated database exactly (145 tables, 171 indexes). Integrity and foreign-key checks pass.
- **Backups:** the newest one opens and passes the same checks. There is no restore script or written restore steps.
- **Character deletion** works after real play.
- **Idle spending:** no timer on either side calls a model. The living-world tick is off. The paid calls I found with nobody waiting are one voice sketch per NPC on the third interaction and hidden-agenda backfill at session start; I read these, I did not measure them.

### Tests that cannot fail

- **Two suites protect a fault:** B3's main-hand assertion and B1's source-line check.
- **75 of 320 test files refer to client source; 2 use a rendering library.** Client behaviour is mostly checked by looking for text in the code, which is why B5, B9 and C1 got through.

## UI surface map

**Generations.** *Original* = the dark blue dashboard look. *Secondary* = the white "paper" look. *Tertiary* = the new design file.
**Flags.** *Park* = post-MVP. *Gap* = needed for the MVP, no design. *Dead* = removal candidate. The flags are my judgement; the PM can overrule them.
† = not opened in the browser; classified from code.

### On the MVP path

| Surface | Generation | How the player reaches it | Tertiary coverage |
|---|---|---|---|
| Roster (`HomeScreenV2`) | Secondary | App opens here | Covered: board 1 |
| Creator, six stages (`CreatorNextShell`) | Secondary | Create New Character; Edit | **Keep as it is**: already overhauled, no new design needed (Zach, 2026-12-21). Stage 1 opened; 2–6 † |
| App header and nav | Secondary | Every screen after picking a character | Covered: nav on board 3 |
| Character home: Play banner and 11 tiles (`App.jsx`) | Original | Pick a character | Covered differently: board 1 goes straight to Continue. **Dead** once replaced |
| Campaigns list, details, New Campaign form (`CampaignsPage`) | Secondary | Nav: Campaign; after creation | **Gap** |
| Import and adventure library (`AdventureLibrary`) † | Secondary | Campaigns page | **Park** |
| Pre-session meeting (`SessionSetup`) | Secondary | Nav: Play | Covered differently: board 4 is a conversation with the DM; this is a form |
| Old improvised questionnaire (inside `SessionSetup`) † | Original content, secondary look | Only for a campaign with no plan | **Dead** |
| Play, exploring (`DMSession`) | Original | Begin Adventure | Covered: board 5 |
| Chapter and quest strip (`ChapterPanel`) | Original | Play | Covered: board 5 (Quests) |
| Persuade / Intimidate / Search (`PressControls`) | Original | Play | Covered differently: board 5 shows who and what is here, not these controls |
| Attack and Damage boxes | Original | Play | Keep: the player types their own dice. The Roll d20 button on boards 5 and 5c is not to be built (Zach, 2026-12-21) |
| Combat tracker, choice buttons, roll math † | Original | Play, in a fight | Covered: board 5b. Roll math: **gap** |
| Reaction prompt † | Original (text only) | Play, in a fight | Covered: board 5b |
| Death saves | Original (text only) | Play, at 0 HP | Covered: board 5c. Death itself: **gap** |
| Rest buttons | Original | Play | Covered: board 7 |
| "Downtime Activity Detected" box | Original | After any rest | **Dead** (see B9) |
| Character quick panel (`QuickReferencePanel`) † | Original | Play: Character | Covered: board 5 (Sheet, Spells) |
| Inventory panel † | Original | Play: Inventory | Covered: board 5 (Inventory) |
| Notes and history (`CampaignNotesPanel`) † | Original | Play: Notes | Covered: board 5 (Notes) |
| Conditions panel † | Original | Play: Conditions | **Gap** |
| Party panel (`CompanionsPanel`) † | Original | Play, with companions | **Gap** in play; companions appear on board 3 |
| Merchant shop and haggling † | Original | Play, when the DM opens a shop | **Gap** |
| Recruit-a-companion box † | Original | Play, when an NPC agrees | **Gap** |
| End Adventure choices (pause, complete, abort) † | Original | Play: End Adventure | **Gap** |
| Session rewards (`SessionRewards`) † | Original | After completing a session | **Gap** |
| Past Adventures † | Original | Pre-session meeting | **Gap** |
| "Dungeon Master isn't ready" and error lines | Original | Play, on a failure | Covered: States board |
| "Previously on…" recap † | Original | Returning to a paused session | Covered: States board (Welcome back) |
| Character sheet, eight tabs | Original | Nav: Character | Covered: board 3 |
| Names and nicknames (`NicknameManagerPanel`) † | Original | Character sheet | **Park** |
| Level up, three steps | Original | Character sheet | Covered: board 6. Multiclass choices: **gap** |
| Companions page | Original | Nav: Companions | **Gap** as a page; board 3 lists companions |
| Recruit NPC box; Create Party Member (`PartyBuilder`) | Original | Companions page | **Gap** |
| Companion sheet and editor † | Original | Companions page | **Gap** |
| Settings overlay | Secondary | Header: Settings | **Gap** |

### Reachable, off the MVP path

| Surface | Generation | How the player reaches it | Flag |
|---|---|---|---|
| Commissions and Merchants panels † | Original | Play | **Park** |
| Downtime tab and Stats tab † | Original | Play | **Park** |
| Backstory Parser | Original | Home tile | **Park** |
| Campaign Plan | Original | Home tile | **Park** (overlaps the chapter strip) |
| Player Journal | Original | Home tile | **Park**; its quests and notes are on boards 3 and 5 |
| Downtime & Stats, with adventure options and history | Original | Home tile | **Park** (see B11) |
| Mythic Progression | Original | Home tile | **Park** |
| Stronghold (`PartyBasePage`) | Original | Home tile | **Park** |
| Character Settings (reset, delete character) | Original | Home tile | **Gap**: the only place to delete a character |
| Prelude session † | Original | Only from an existing Prelude character | **Park** |

### Not reachable by any button

All original. The code still loads them if a menu line is added back.

| Surface | Flag |
|---|---|
| NPC generator, Factions, World events, Travel, NPC relationships, Living world | **Park** |
| Quests, Locations, Companion backstories, Narrative queue | **Park** |
| Generation controls | **Dead**: generation runs by itself |
| Meta-game dashboard as its own page | **Dead**: already a tab in Play |
| AI Behavior page | Switched off by a flag; developer tool, keep off |
| Prelude arc preview (`PreludeArcPreview`) | **Park**: no button leads to it |

### Where original and secondary mix

1. **Every original page sits under the secondary header.** The top is white paper; the rest is dark blue. This is the most visible break.
2. **Play changes look at Begin Adventure:** a paper meeting, then a dark play screen.
3. **Creation runs paper → paper → dark:** creator, New Campaign form, then home or play.
4. **There are two Settings:** the paper overlay in the header, and the dark page behind the home tile. They hold different options.
5. **The character is edited in two looks:** "Edit in creator" opens paper from a dark sheet.
6. **`SessionSetup`** is a paper page that still contains the original questionnaire.

### In the design, with no equivalent today

- Talking with the DM before play (board 4).
- "Finish later" on a level-up (board 6).
- A rest screen (board 7). Today a rest is a button and a DM reply.
- "Change what I said" after an error (States). Today the words are lost (B5).

## Test results

| Suite | Result |
|---|---|
| campaign-start-flow | 39/39 (was 36) |
| campaign-play-slice | 161/161 |
| campaign-seed-ingestion | 146/146 |
| campaign-secrets | 167/167 |
| campaign-rolling | 164/164 |
| campaign-fill | 204/204 |
| campaign-builder (3 files) | 1500/1500 |

Four of these first failed with 0 assertions because I started several test runners at once, and each runner clears the same scratch folder. Run one at a time, all four passed.

One earlier run of campaign-start-flow hit the known native libSQL crash on Windows and passed on retry.

**The full gate was not run.** Other suites also build the brewery; I found none that pins a year for a default build, but only the gate proves it.

## Cost and usage

No game-model spending: no live calls were made. This session's own cost cannot be measured from inside it.

## Not done / still open

- **No finding is fixed.** The brief makes each its own job.
- **Not walked in play:** casters other than the cleric, multiclassing, merchant purchases, recruiting a companion, a session long enough to be summarised, and Prelude.
- **Creator stages 2–6** were not opened in the browser.
- `CLAUDE.md` and the handoff still say `E:\`; the repo is on `D:\`.

## Decisions made (for veto)

| Decision | Cost to reverse |
|---|---|
| Set the brewery on the Sword Coast, outside an unnamed small town (Zach left the choice to me). The one-shot leaves the town unnamed, and in −360 DR the coast's great cities do not exist yet. | One line, plus one sentence of description |
| Added one assertion that a real brewery build lands in −360. The old "no year" case now uses a copy of the outline with its year removed. | Delete a few lines |
| Ran the audit on a throwaway database with a scripted stand-in model, outside the repo. | Nothing to reverse |
| Park, gap and dead flags are my judgement. | Edit the table |

## Zach's rulings (2026-12-21)

1. **Setting.** After the MVP, the setting is established in Session 0. For the MVP, the builder picks where *A Most Potent Brew* takes place, as long as it is in the Forgotten Realms. Done: see What was built.
2. **Dice.** No Roll d20 button. The player rolls their own dice, even though the design shows a button. This also makes haggling (W7) a fault to fix.
3. **Board 2** was the character creator. It is not needed, because the creator has already been overhauled.

**For the tertiary-UI briefs:** my reading of ruling 1 is that the design's "1492 DR", Waterdeep and Yawning Portal text is sample text, and the screens should show the campaign's own date and place.

## Needs Zach's decision

Nothing further from this job, apart from running the gate.

## Verification evidence

- **Commit:** the year change, test and brief are in `4f26fb2`; the setting, version and CLAUDE.md are in `2c3094d`. The report is committed separately. Branch `phase-4-hybrid-combat`, repo `D:\DnD Meta Game\dnd-meta-game`.
- **Hashes:** in Files changed.
- **Suite:** see Test results.

**To check the year on :5173**
1. Create a character, or pick one with no campaign.
2. On the Campaign page, make a new campaign with *A Most Potent Brew*.
3. Press Play, then Begin Adventure. The bar above the story should read "1 Hammer, -360 DR".

**To see the main findings on :5173**
- **B1:** when the DM asks for a roll, reload the page and open Play again.
- **B2:** with a hurt level 1 character, press Short Rest. No Hit Dice are offered.
- **B9:** after that rest, press Start Downtime in the box that opens.
- **C1:** open a new character's sheet and look at Experience.
- **B4:** do not test this on a campaign you want to keep.

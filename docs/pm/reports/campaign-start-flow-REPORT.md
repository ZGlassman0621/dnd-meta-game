# Report — campaign-start-flow: from finished character to playing

Builder: Claude Code (Opus 5.5). Brief: `docs/pm/campaign-start-flow/BRIEF.md` (placed by this job).
Branch `phase-4-hybrid-combat`. Repo path on this PC: `D:\DnD Meta Game\dnd-meta-game` (the handoff and CLAUDE.md say `E:\`; this machine has it on `D:`). Version 1.0.281 → **1.0.282**.
Build commit: **`b249394`**. A follow-up commit adds this report.

## Understanding

The project is a solo D&D 2024 "forever game". One person plays one character, and an AI plays the Dungeon Master, the townsfolk, the companions and the enemies, in a lasting Forgotten Realms world. The MVP opens on one adventure, *A Most Potent Brew*: a gnome brewer pays to have giant rats cleared from his beer cellar.

This job fixes the walk from "I just finished my character" to "I'm in the first scene" so that a new player can follow it from the screens alone. Zach's first play test (2026-12-20) broke in five places: a dead end after creation, a "No Campaign Plan Yet" message, an error while creating the campaign, a session that opened in 1492 DR on an improvised plan instead of the brewery, and two-minute timeouts from the main voice while he was idle.

**Where the brief and the live build disagree. I stopped at each of these instead of guessing:**

1. **"Its designed era": the build has no record of the brewery's year.** No file in the repo gives a year for *A Most Potent Brew*: not the outline, not the campaign-play-slice brief, not any report. The library ingestion test even records it with `eras: []`. Under the handoff's no-invention rule I did not pick one. Instead I built the slot: an adventure can now carry its own year, and the brewery's is set to `null` with a note. Once Zach gives the year, it is one line of data (see **Needs Zach's decision**). Until then a brewery campaign starts in the world clock's year, which is 1492.
2. **"The current session interface": no newer play screen exists.** The live build has exactly one session screen, `DMSession.jsx` (with `SessionSetup.jsx` as the pre-session meeting). No redesigned or second session interface exists anywhere in the client, the docs or the git history. What Zach saw as "old UI" was most likely two things. (a) The older improvised-campaign questionnaire and improvised play, which his run fell into (see the diagnosis). (b) The dark dashboard around the play screen, with tiles for post-MVP features (Stronghold, Mythic, Backstory Parser). The brewery path now stays on the current screens, and the improvised path is fenced off. I did not invent a new interface. If one is wanted, it is a design job (see **Needs Zach's decision**).
3. **The idle timeouts cannot be pinned to one call from the evidence left behind.** I read the live database (read only). Every main-voice call in Zach's session finished, and nothing reached the call log after 03:56:40 UTC. So the call that timed out was still running when the server was stopped, and the console where it printed is gone. Below I give what the code shows: every path that can run the main voice with nobody waiting on it, which one fits the numbers, and what I changed so that none of them can produce this again.

## Verdict

**PARTIAL**: built, and green on the touched suites (27 files). The flow, the parse error and the idle timeouts are fixed. The brief's "correct era" acceptance item cannot be met until Zach supplies the brewery's year (item 1 above). The full gate is Zach's to run.

## What happened in Zach's play test (from the live database, read only)

| Time (UTC) | What the database shows |
|---|---|
| 03:31:43 | Campaign creation runs the backstory parse from the browser (local model). The character was **already joined to the campaign** a step earlier, which opened Play. |
| 03:33:32 | **A session is started**, while campaign setup is still running. The campaign has no plan yet, so the pre-session meeting said "No Campaign Plan Yet — the DM will improvise", and Begin was allowed. No year was chosen, so the session defaulted to **1492**, at the campaign's starting place (Neverwinter). |
| 03:33:43 | The browser's dev proxy drops the parse request after exactly 120 s of silence → `net::ERR_EMPTY_RESPONSE` → "Backstory parsing failed… Failed to fetch". The server finished the parse 2 s later (121.7 s; it is stored). |
| 03:33:43–03:38:21 | The campaign's world is written: **"Written for your character"** (the AI-written plan, the form's default then), **not** the brewery. It took 278 s. |
| 03:40–03:56 | 14 play turns on the main voice, all answered (7–36 s each). |
| after 03:56:40 | Nothing else was recorded. The timed-out call never finished. |

So the 1492 / improvised / "old UI" session came from Play opening before the campaign was ready, together with a form that defaulted to the AI-written plan instead of the MVP adventure.

## Files changed

All edited unless marked new. No migrations.

| File | Bytes | Change | SHA-256 |
|---|---|---|---|
| client/src/components/creator/HomeFlow.jsx | 15879 | a new character goes on to campaign setup | ea3b00abb7e13f5f391465fcc7642ea33660a349c556b758fd85f62d6a94a8a2 |
| client/src/App.jsx | 33509 | "next step" banner; Begin a campaign button; no duplicate roster row | e5e7f4e8c2af1b009a7991268f3e033c8147cc33f1f80b5514e60318f8adaffd |
| client/src/components/CampaignsPage.jsx | 40526 | brewery chosen by default; no browser parse; Prepare this adventure | 51e674832bef92433977e66e14a7b794f29c69c0b03f44101e04278c21dc4587 |
| client/src/components/SessionSetup.jsx | 19771 | dead-end message replaced; Begin closed for an unprepared new campaign | c1b91803a1210133e641c2a36b8faeacc88d0a967ff461bc7cd6b4004c33949b |
| client/src/components/DMSession.jsx | 133487 | re-checks while the adventure is being prepared; passes Go to Campaigns | 93b24cbf1d5f0548b470b013ccea4f4b3a43c25e371bc27e64c36ca4ffa57b61 |
| client/src/components/creator-next/Stage6ReviewCommit.jsx | 60463 | comment only (what commit does now) | c29fadead48d7f676d8ab70c3705563e404277223a063df3377a4df84a0f2ed4 |
| client/vite.config.js | 890 | dev proxy waits 10 min, not 120 s | b06f1c9c0669d87d8f261880563221a406ef51d09686b888cef12b500d9d3fca |
| server/services/campaignPlanService.js | 32611 | parses the backstory itself; quiet, logged on failure | 77e08580805a723233e9f3445f0e2a833a98005e97da6cec9724a8ea1e02a69f |
| server/services/campaignBuildService.js | 35427 | uses an outline's own year when it has one | 83726b48c4443bef1d9b78d3cfef186e2326bc40efad5a9709bbec9604426208 |
| server/data/campaignOutlines/brewery.js | 5686 | `year: null`, a stated gap | d44bab6506ec07a072f88df3bd82f3f2a3a684d725a38c12063b04cb970efb6a |
| server/services/moonshotProvider.js | 7850 | timeout counts silence, not total time | 28748c1306ee9833d58b054133763ce711260172629d5ade04d86879ecd759f5 |
| server/services/localModels.js | 8200 | comment only | 5c327483f854cdcecd29da74a3d18e189db09a1c262634e900d056f6a97f0866 |
| server/routes/adventure.js | 20644 | one narrative call per finished adventure | 89e19c09d3a6afcdfe235a859a310041c11fe8bea44991d2abe927bb3c706eb6 |
| tests/campaign-start-flow.test.js | 13912 | **new**, 36 assertions | 23855e1b21ca362ef48f778bfa9ac09025c1035efe1fa4f8d58af619d690f7bf |
| tests/creator-next-stage6.test.js | 93715 | HomeFlow pin updated to the new rule | 5038a273a296d8aa09e0729b569ca809f00aa61ce7146c7a7a4185f7d823a807 |
| tests/helpers/llmHarness.js | 18425 | Kimi stub can stream slowly (`gapMs`); additive | 5931baaccca54eda3a8ddd568be71837d297edb18020109cdb8b766437351d7c |
| CLAUDE.md | 61876 | timeout meaning, outline year, post-creation path | 44db256deaebd493b314fc589c48e01008c0f1a3b2e1ccc7b28d25f577b16298 |
| package.json, client/package.json | 1888 / 427 | 1.0.282 | 0fea31d5…cf8a / 7a8d0fe8…c0c5 |
| docs/pm/campaign-start-flow/BRIEF.md | 3954 | **new**, the brief as given | 4380e0afc810e7d162e7bd87e312750bcd41dd9c51c8ba884cf793b06b3297b8 |

## What was built (in play)

### The start path, step by step, as built

1. **Finish the character.** Press commit on the Review page. The game goes **straight to the Campaigns page with the New Campaign form already open** instead of the roster. (Editing an existing character still returns to the roster.)
2. **New Campaign.** *A Most Potent Brew* is already chosen as the Adventure, and the campaign name is filled in with its title. Starting Location is hidden, because the adventure sets its own place. The other choices stay in the list ("Written for your character", "Your own adventure", library adventures). Press **Create Campaign**.
3. **Setting up.** The steps shown are "Creating campaign → Bringing your character in → Preparing your adventure → Your world is ready!". There is no backstory step. If anything fails, the error shows with **Retry**.
4. **Play Now.** This opens the pre-session meeting.
5. **Pre-session meeting.** It shows "Campaign Ready", *A Most Potent Brew*, "The story will be played from your campaign." Press **Begin Adventure** to reach the first scene at Wizard's Tower Brewing Co.

**If the player leaves at any point, the home screen says what to do next:**
- **No campaign:** "Begin your first adventure — Choose an adventure for <name>. Play opens as soon as it is ready." Clicking opens the New Campaign form.
- **Campaign still being prepared:** "Your campaign is being prepared — Play opens here when it is ready."
- **Campaign never prepared or failed:** "Finish setting up your campaign — … Open Campaigns, choose it, and press Prepare this adventure." The campaign's details panel now has a **Prepare this adventure** button.
- **Play opened while still preparing:** "Your Adventure Is Being Prepared". Begin is closed, and it **opens by itself** when ready (the screen re-reads every 5 s; no model call).
- **Play opened on a campaign with no world:** "Your Adventure Is Not Prepared Yet — Open Campaigns, choose this campaign, and press Prepare this adventure", with a **Go to Campaigns** button. Begin stays closed, so it can no longer drop into an improvised 1492 session.
- "No Campaign Plan Yet" no longer exists anywhere in the client.

### Backstory parse

- **The cause:** the browser ran the parse through the dev server's proxy, which cut any request after **120 s of silence**. On the local model the parse took 121.7 s, so the proxy closed the connection with no reply (`ERR_EMPTY_RESPONSE`). The server did not crash. It finished the parse and stored it. The client could not tell, and logged "Backstory parsing failed… Failed to fetch".
- **The fix:**
  1. The browser no longer parses at all.
  2. The brewery and the other built-in adventures never read the parsed backstory. Only the AI-written plan does, so that path now parses on the server just before writing the plan. If the parse fails, the plan is written without it, the failure is logged on the server (`[campaign-plan] backstory parse failed …`), and the player sees nothing.
  3. The dev proxy now waits 10 minutes, so slow requests (a cold model, a 4.6-minute written plan) are not cut off either.

### Session start era and interface

- New campaigns default to the brewery, and Play cannot open into an improvised campaign, so the MVP path now starts at Wizard's Tower Brewing Co. on the current screens.
- **Era:** see the open question. A brewery campaign still starts in 1492 until the year is given.

### Idle player

- **What runs the main voice with nobody waiting on it** (all found in the code):
  1. **A turn the browser has given up on.** The dev proxy cut every request at 120 s, and the main voice's per-attempt limit was also 120 s, counted from the start. A slow or stalled turn therefore hit both limits together. The browser stopped listening, and the server carried on alone: attempt 2 (another 120 s), then the offline fallback. From the chair, that looks like "I didn't do anything and it timed out". This matches Zach's log ("attempt 1/2 … 2/2 … then fallback unreachable") and the 120 000 ms figure.
  2. **The main voice's timer counted total time, not silence.** A reply still streaming in at minute two was cut off, paid for, and asked again.
  3. **The home screen's 30-second adventure poll.** When a timed downtime adventure ends, the poll writes its story with the main voice. A slower story meant every poll in the meantime started another paid call for the same adventure. This was not Zach's case (no adventures exist in his database), and downtime is post-MVP, but it is the one true "fires on a timer while idle" path, so I closed it.
  4. Background calls checked and not on Zach's path: fact intake (row-built campaigns only, one attempt, different log line), NPC voice palettes (triggered at session end, not by idleness), rolling summary (local model).
- **The fix:**
  1. The main voice now gives up only after **120 s with nothing arriving**. A reply that is still coming is never cut off or paid for twice, and a truly stalled connection still fails over.
  2. The proxy no longer abandons the browser at 120 s.
  3. A finished adventure gets one story call, however many polls arrive.
  4. The play screen's only timer reads the database while a build runs. Leaving the session idle starts no model call.

## Test results

Targeted suites plus `vite build`, as the paste-in asked. The full `npm test` gate is Zach's.

- **New `campaign-start-flow.test.js`: 36/36.**
  - Group 1 (silence timeout): a slow, steady reply is received whole on the first attempt; a stalled one still times out and retries; a dead connection times out with "nothing received for 150 ms".
  - Group 2 (parse): parse fails → the plan is still written, Play opens, nothing is stored, a server log line exists, and two calls are made. Parse works → stored and used in the plan. No backstory → no parse call. The browser no longer calls the parse route.
  - Group 3 (year): an outline's year seeds the campaign, world clock and character. With no year, the clock's year is kept. A year given to the build still wins. The brewery's year is `null`.
  - Group 4 (screens): source checks for each step of the path.
  - Group 5 (idle): proxy ≥ 5 min; the play screen's only timer reads the database and calls no model; the adventure poll guard is in place.
  - **Mutation check:** with the old `moonshotProvider.js` put back, this suite fails (0/1 files). Restored afterwards.
- **Touched suites, all green:** creator-next-stage6 (303/303), creator-next-stage6-commit 375/375, kimi-voice 85/85, campaign-play-slice 161/161, campaign-fill 204/204, campaign-import 125/125, s1-campaign-gate 52/52, client-load-guard 4/4, unhook-old-creators 88/88, fresh-create-blank pass, creation-solidification 86/86, session-start-route 13/13, campaign-rolling 164/164, campaign-seed-ingestion 146/146, integration 498/498, reactions-turn-e2e pass, turn-e2e 51/51, local-model 65/65, creator-polish-round-2 94/94, rest-calls-client 58/58, tooltip-rewrite pass, review-text 20/20, story-starters 144/144, creator-test-notes-2-client pass, creation-lock 59/59, fact-intake-build 69/69. That is 27 files with the new one, 0 failed.
- **`cd client && npx vite build`:** built in 1.7 s. Only the chunk-size warning, which was already there.
- **Not run by me:** the full `npm test`. `llmHarness.js` is used by about 60 suites. My change there only adds an option and no existing script uses it, but only the full run proves that.

## Cost and usage

I can't measure this session's spend or the remaining $30/month allowance from inside the session. No live model was called and nothing was spent on Kimi: the database was only read, and every test uses stubs.

## Not done / still open

1. **Brewery era:** blocked on the year (below).
2. **A "current session interface" other than DMSession:** none exists to switch to (Understanding, item 2).
3. **Old-interface paths that remain, and who uses them.** Named here, not redesigned:
   - **The improvised-campaign questionnaire** in `SessionSetup.jsx` (Where are you starting / What year is it / What brought you here / Campaign length / Narrative vision / custom NPCs). It shows only for a character whose campaign has no plan and no chapter. Play requires a campaign, so for new players this is now unreachable. Older improvised campaigns that already have sessions can still continue: in this database, campaign 1 "Test 1" (test data).
   - **"Written for your character" (AI-written plan)** and **"Your own adventure"**: still offered in New Campaign, just no longer the default. Both play on the same session screen.
   - **The dashboard grid** in `App.jsx`, with tiles for post-MVP features (Backstory Parser, Campaign Plan, Downtime, Mythic, Stronghold). It is unchanged apart from the new next-step banner above it.
   - **Downtime "adventures"** (the 30-second poll): post-MVP. Only the duplicate-call guard was added.
   - **The "Continue Campaign / New Adventure" choice** in the pre-session meeting: appears only from the second session on, so it is not on the first-scene path. "New Adventure" on a built campaign is not meaningful and is a candidate for a later cleanup.
4. **Cancelling the model call when the browser leaves.** Not built. The turn's write order is load-bearing (CLAUDE.md), and cutting a turn short mid-call risks losing it. With the 10-minute proxy the browser no longer leaves early anyway.
5. **No `:5173` click-through by me.** There is no browser tool here. Zach's walk is the acceptance test, as the brief says.

## Decisions made (reversible, for veto)

1. **A new character goes straight to campaign setup.** This reverses the coordinator decision of 2026-11-07 ("commit returns to the roster"), because this brief asks for the flow. *Reversal:* in `HomeFlow.jsx` `handleCommitted`, drop the `onCharacterCreated(row)` branch, and restore the stage-6 test pin. About 10 minutes.
2. **The brewery is the default Adventure**, and the starting-location field is hidden for built-in and library adventures. *Reversal:* remove the `MVP_OUTLINE` default and the `outline` condition in `CampaignsPage.jsx`. Small.
3. **An unprepared new campaign cannot begin**, while one with earlier sessions can. *Reversal:* drop `unprepared` from the Begin button's `disabled` in `SessionSetup.jsx`. One line.
4. **"Prepare this adventure" builds with whatever Adventure the New Campaign form has chosen** (the brewery by default). *Reversal / alternative:* add its own picker. Small.
5. **The backstory parse moved to the server and runs only for the written plan.** *Reversal:* restore the client step (not recommended: it brings the error back).
6. **Dev proxy at 10 minutes** (it was 120 s, set in an early commit with no recorded reason). *Reversal:* edit one number in `client/vite.config.js`. This affects development only; in production the server serves the page directly.
7. **The main voice's 120 s limit now counts silence, not total time.** Same setting (`KIMI_TIMEOUT_MS`), same default. *Reversal:* a one-function revert in `moonshotProvider.js`. Risk: a reply could in principle stream for longer than before, but `max_tokens` still bounds it.
8. **The character list refreshes after the world is built, not when the character joins.** This is what kept Play shut during setup. A failed setup also refreshes, so the home banner can say "Finish setting up". *Reversal:* move one `onCharacterUpdated` call back.
9. **Player-facing wording added:** "Begin your first adventure", "Your campaign is being prepared", "Finish setting up your campaign", "Your Adventure Is Being Prepared", "Your Adventure Is Not Prepared Yet", "This Adventure Could Not Be Prepared", "Improvised Campaign", "Prepare this adventure", "Preparing your adventure", "Bringing your character in", "Go to Campaigns", "Begin a campaign". None names a model, provider or computer part. *Reversal:* edit the strings.

## Needs Zach's decision

1. **What year (DR) does *A Most Potent Brew* take place in?** I checked the brewery outline, the campaign-play-slice brief and report, every PM brief and report that mentions the brewery, the library test data (which records it with no era), and CLAUDE.md. None gives a year, and I would not guess one. Once you give the year (from your copy of the adventure), it goes into `year:` in `server/data/campaignOutlines/brewery.js`. Every new brewery campaign then starts in that year, and the test's `BREWERY.year === null` check changes to that number. If the adventure gives no year, say which year you want instead, and whether the MVP should simply be 1492.
2. **Is "the current session interface" a design that hasn't been built yet?** The live build has one play screen (`DMSession.jsx`), and this job keeps the brewery on it. If you meant a newer look that you or Muse have planned, it isn't in the repo, and it needs its own brief.

## How to verify

- **Gate:** `npm test` on the PC. The new file is `campaign-start-flow.test.js` (expect 36/36). The file count goes up by one.
- **Browser, `npm run dev`, `:5173`, with the main voice and Ollama running:**
  1. On the roster, press New, make a character, and commit on Review. **Expect** the Campaigns page with New Campaign open, Adventure = *A Most Potent Brew*, the name filled in, and no Starting Location field.
  2. Press Create Campaign. **Expect** three steps (no "Analyzing backstory"), then Your world is ready!, and the browser console free of `ERR_EMPTY_RESPONSE` and "Backstory parsing failed".
  3. Press Play Now. **Expect** "Campaign Ready", *A Most Potent Brew*, Begin Adventure. Press it. **Expect** the opening at Wizard's Tower Brewing Co. (in 1492 until the year question is answered).
  4. Leave the session idle for 5+ minutes. **Expect** no `[voice] main voice attempt` lines in the server console and no new rows in `voice_spend`.
  5. Dead-end checks: go back to the roster (← Your characters) and make a second character. On the Campaigns form press Cancel, then choose the character on the roster. **Expect** "Begin your first adventure" on the home screen. Clicking it opens the New Campaign form.

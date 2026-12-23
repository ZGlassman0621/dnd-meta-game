# Report — dead-screens: every screen the player can reach belongs to the MVP

## Understanding

This is a solo D&D game in which the player makes one character and plays a persistent Forgotten Realms campaign, with the AI running the DM, the other people and the fights. This job takes off the player's path every screen the MVP does not use, makes the two Settings into one, and changes no design.

Three places where the live build did not match what the job assumed. None stopped the work.

1. **The new design has no Settings screen.** I opened all nine boards in `DnD Meta Game UI.html`; none draws one. "The tertiary-intended one" therefore could not be read off the design. I kept the paper overlay, because it uses the design's paper look and is the one in the header.
2. **The dark Settings page was the only way to delete a character.** Removing it outright would have lost that, so its four actions moved into the overlay.
3. **An old idle adventure blocks Play**, and the only screen that could claim or cancel one was being removed. See decision 2.

## Verdict

**BUILT + GREEN** — v1.0.299; full suite 335/335 files and 26,718 assertions on a throwaway database; client build passes. Not yet looked at in a real browser.

## Screen inventory

**Keep** = MVP. **Dead** = deleted. **Parked** = post-MVP, off the player's path; its files, server routes and data are kept. **Unsure** = left in place for Zach.

| Screen or control | How it was reached | Verdict | Now |
|---|---|---|---|
| Roster | App opens on it | Keep | Unchanged, except Prelude characters |
| Creator, six stages | Create, Edit | Keep | Not touched |
| Header: Home, Character, Companions, Campaign, Play | Every screen | Keep | The only four screens |
| Character home: Play banner and next-step panel | Pick a character | Keep | |
| Character sheet (eight tabs) | Character | Keep | |
| Level up | Sheet | Keep | |
| Companions page, companion sheet and editor, party builder, recruit | Companions | Keep | |
| Campaigns list, details, New Campaign form | Campaign | Keep | |
| Pre-session screen, Past Adventures | Play | Keep | |
| Play: story, chapter and quest strip, fight controls, rests, death saves | Play | Keep | |
| Play panels: Character, Party, Notes, Inventory, Conditions | Play | Keep | |
| Shop, haggling, recruit box, End Adventure choices, session rewards | Play | Keep | |
| Settings overlay | Header: Settings | Keep | Now the only Settings |
| Character-home tile grid | Character home | **Dead** | Deleted |
| Old improvised questionnaire | Pre-session screen (showed while loading) | **Dead** | Deleted |
| "Downtime Activity Detected" box | After a reply in play | **Dead** | Deleted |
| Generation controls | No button | **Dead** | File deleted |
| Meta-game dashboard as its own page | No button | **Dead** | Route deleted |
| Dark Settings page | Home tile | Merged | Its actions are in the overlay |
| Downtime tab, Stats tab | Play | Parked | Removed |
| Downtime & Stats page, idle-adventure picker and history | Home tile | Parked | Removed (see decision 2) |
| Commissions panel | Play | Parked | Removed |
| "Send on Mission" in the Party panel | Play | Dead feature | Button removed; the server already refused it |
| Names and nicknames manager | Character sheet | Parked | Button removed |
| Campaign import and adventure library upload | Campaign page | Parked | Removed |
| Backstory Parser, Campaign Plan, Player Journal, Mythic, Stronghold | Home tiles | Parked | Removed |
| Prelude session, Prelude arc preview, Prelude roster cards | Roster | Parked | Removed |
| NPC generator, Factions, World events, Travel, NPC relationships, Living world, Quests, Locations, Companion backstories, Narrative queue | No button | Parked | Routes deleted |
| AI Behavior page | Already switched off by a flag | Developer tool | Unchanged (still off) |

## Unsure — for Zach (nothing here was removed)

1. **The downtime question when a session ends.** Ending a session still asks how your people spend their time away and, if you answer, for how many days. Downtime is parked, but this question was deliberately wired up by the downtime-wiring job and is part of leaving and returning. Keep it, or remove it?
2. **The Merchants panel in play** (a list of those you have traded with). The earlier audit marked it for parking; this brief's list does not name it. Keep or park?
3. **Clear History, Reset XP and Full Reset.** These read like testing tools, and they are now in Settings beside Delete Character. Keep all three, or only Delete?
4. **The greyed "Combat difficulty" dial and the "Also planned" line in Settings.** Neither does anything. Remove them?
5. **The "Survival intensity" dial.** Hunger and thirst effects are mostly switched off for the MVP, and I did not trace how much this dial still changes. Keep it?
6. **"Written for your character" and the other non-brewery choices in the New Campaign form.** The MVP starts with *A Most Potent Brew*. Keep the other choices?
7. **The line "Adventure awaits while you're away"** under the title. It describes the idle adventures that are now removed. Change it now, or leave it for the header redesign?

Two things that no longer have any screen, in case either matters to you:

- **Crafting** could only be started from the Player Journal, which the brief parks.
- **The list of people in the current chapter** was only on the Campaign Plan page. The strip in play shows quests and places but not that list.

## Files changed

Commit `e88e90a`, branch `phase-4-hybrid-combat`. Sizes are of the files on the PC; hashes are of the committed content.

| File | Change | Bytes | SHA-256 |
|---|---|---|---|
| CLAUDE.md | edited | 78492 | 24602671e568584b91001e1b8415117d1a76f2d6a0912b1b05065de2ffc839bc |
| client/package-lock.json | edited | 57499 | 6233e1ee9423c445c295124762d726d8b21d988f844323fc279b651ce1d4df45 |
| client/package.json | edited | 427 | a6af1af4cc1e67749933e7ebf51756a038c9ed5d7994c9dd7a31eba9df486970 |
| client/src/App.jsx | edited | 23580 | 1654542ceb2f05953cf389394e81751ba893cb55042236e4d5caefd6b0ac061d |
| client/src/components/CampaignsPage.jsx | edited | 33394 | ca3eecd7c3dcf33d92517fcdc81233c78bb2421b3f8fc8d95ff1b8377ebc72ce |
| client/src/components/CharacterSheet.jsx | edited | 277680 | dfe8ce87420ddf6f4ffe1ae5a73108de5b0e96928c15cee3ffaab1c29aeb0fa4 |
| client/src/components/DMSession.jsx | edited | 121338 | 89ca9b56930a04a13fa989c0422b7c6b9132247cf0b0f56eb950962d8e647f0b |
| client/src/components/NavigationMenu.jsx | edited | 3754 | fce0ed667779352d25286935d87881a55b97f9f833e6ee3417df6485e4b8fced |
| client/src/components/SessionSetup.jsx | edited | 8001 | 5d8d124c8eb2e362b735ebb7f0e7e8c9b6ae2d2eb195dfa7804b594078e26715 |
| client/src/components/creator/HomeFlow.jsx | edited | 13231 | cc648a8649dd17d615697f4fd39631710504fef41f3afbd240209bef90a1fd7f |
| client/src/components/creator/HomeScreenV2.jsx | edited (one sentence) | 6701 | 32b7b2afb54e79f7a28eed9e79a97f682debbb3d0b9866cbe8b6dda98ae601b3 |
| client/src/components/settings/CharacterActions.jsx | new (was CharacterSettings.jsx) | 5810 | dd4fe512a539a1bfba4a9f5bdf40cc6e9631dfb93e8460920cb0a4d2fd37a44e |
| client/src/components/settings/SettingsOverlay.jsx | edited | 12535 | 3d030820a9a40d0c576b110b9b0dd5211184fa775f1333bf22bda71279f74da8 |
| client/src/config/mvpFeatures.js | edited (comment) | 1411 | 2daa4f59a6dba3cbca4d3384a1a00f344bfe59a4fdc68183ce808fe82e5d803e |
| client/src/styles/creator-theme.css | edited (Settings buttons) | 35281 | 48e76f19cc1fc79d922e4ebdab0e93a5d2c547d16fdf377fdbe3256498120b84 |
| client/src/components/CharacterSettings.jsx | removed | — | — |
| client/src/components/GenerationControlsPage.jsx | deleted | — | — |
| docs/pm/dead-screens/BRIEF.md | new (the brief, placed) | 2434 | 84bea0a6810d011bbb5603f54ffd75acb2b3fb44c67b4b86012441ef5810b222 |
| package-lock.json | edited | 124787 | 810b1fbac76fdb34982e23d8deeea35bbaef00314a45a11679162dcb6eacad08 |
| package.json | edited | 1912 | cddabf927cd42c6811502fd0fe0d02eb45d4f69cacca80577a0ccbf04c089754 |
| tests/audit-fixes-client.test.js | edited | 20662 | e79628a1b4024ed76279c379cd4db835496d55d969971621565fd7ab2a438075 |
| tests/dead-screens.test.js | new | 10570 | afcf5e972e1bf4a35d83fb6d8d2e96d8de6b86c2dec10580bfd3c820138b605e |
| tests/rest-calls-client.test.js | edited | 17914 | a99d756c445b00a43f564c3e64a59c8f000bee9511b89307e09230c1ae8fe09d |
| tests/rest-consolidation-client.test.js | edited | 13495 | f7b337b84dec0bc2ea57d918ec8a1b6a3b67bcc83bd35d53219ef45d248f3323 |
| tests/s1-campaign-gate.test.js | edited | 16771 | 0b8ee2e8958b3e11f3b7a22103390c8536f304434312b3758b4602807aca429a |
| tests/unhook-old-creators.test.js | edited | 8211 | 32c9e45924b60b99d1faf24b52104b579aa22371a61870e8914ba55dd3e7c062 |

No migrations. No server code changed.

## What was built (in play)

- A character's home shows the Play banner (or what to do next) and nothing else. The header's four links are the whole app.
- Play has no Downtime or Stats tabs, no Commissions, no "send on a mission", and no downtime box.
- The pre-session screen has no old questionnaire.
- The Campaign page has no import.
- The character sheet has no nickname manager.
- Prelude characters are not on the roster.
- There is one Settings. Opened from a character's home or screens it can also clear history, reset XP, fully reset or delete that character.

## Test results

Full suite: **335/335 files green, 26,718 assertions passed, 0 failed.** Three files were retried once after the known Windows native crash and passed (`stage2-validation-wiring`, `story-starters`, `wizard-validator-wiring`); three passed all assertions and crashed on exit (`item-4-movement`, `mechanics-hooks-saves`, `scene-layer-wiring`). This is my run, not the gate.

**Database proof:** `local.db` had SHA-256 `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before any work and the same after. Every run went through `server/scripts/run-tests.js`, which points at a throwaway file.

Suites this job touched:

| Suite | Result |
|---|---|
| dead-screens (new) | 76/76 |
| audit-fixes-client | 66/66 |
| rest-calls-client | green |
| rest-consolidation-client | green |
| s1-campaign-gate | 52/52 |
| unhook-old-creators | 86/86 |

`dead-screens` mounts the whole app and clicks through it, and reads the bundler's import graph to show that 25 removed screens are not in the app at all.

**Old assertions I changed**, each because it required something this job removes:

- `audit-fixes-client` B9 pressed "Start Downtime"; it now checks that no box opens.
- `rest-calls-client` required the "send companion away" call; it now requires its absence.
- `rest-consolidation-client` required one date-adjust call (the downtime box); it now requires none.
- `s1-campaign-gate` looked for the locked Play tile; it now checks the next-step panel.
- `unhook-old-creators` required the Prelude resume route and messages; it now requires Prelude characters to be left out.

**One mistake of mine, caught before commit:** removing the nickname button also removed the next line of the character sheet, which would have broken its add-item form. The client build passed anyway; the existing `client-load-guard` suite caught it. It is restored, and I re-read every other removal.

## Cost and usage

I cannot measure this session's cost or the remaining cap from inside it. No game-model calls were made.

## Not done / still open

- **Not checked in a real browser.** In particular the four new buttons in Settings have not been seen on screen.
- **No server routes removed.** None existed only to serve a deleted screen in a way I could prove safe: the generation-controls calls are shared with parked pages. Routes that now have no screen: idle adventures, meta-game, downtime, commissions, projects, base, notoriety, threats, crafting, factions, locations, living world, world events, travel, quests (the page's routes), narrative queue, achievements, chronicle statistics, Mythic, nickname and NPC relationship pages, Prelude, companion send-away, and the session date-adjust.
- Parked component files are still on disk, unimported.

## Decisions made (reversible, for veto)

| # | Decision | Cost to reverse |
|---|---|---|
| 1 | Kept the paper overlay as the one Settings and moved the dark page's four actions into it, with plain button styling. | Small: restore the old page from git. |
| 2 | An idle adventure left over from before this job still shows its claim/cancel panel on the character home, only when one exists. Without it that character could never press Play again. Nothing can start a new one. | A few lines. Removing it safely would also need the server to stop refusing Play. |
| 3 | The four character actions appear only when you have opened a character. The roster's Settings picks a character by itself, so deleting there could hit the wrong one; during Play they are hidden too. | One line each. |
| 4 | Parked screens: kept the files and stopped importing them. Dead screens: deleted. | Re-add an import and a route. |
| 5 | Prelude characters are hidden from the roster rather than shown as cards that lead nowhere. Their rows are untouched. They can still be picked in the Campaign page's "Assign Character" list. | One line. |
| 6 | Changed two sentences that pointed at removed things: "Preludes ready to step forward" on the roster and "new settings" under New Adventure. | Trivial. |
| 7 | An adventure already uploaded to the library can still be chosen for a new campaign; only upload and remove are gone. | One line to restore the upload panel. |

## Needs Zach's decision

The seven items under **Unsure** above, and running the gate.

## How to verify

Gate: `npm test` on the PC.

On :5173:

1. Open the app. No Prelude cards on the roster.
2. Pick a character. You should see the Play banner with no tiles under it, and Character, Companions, Campaign, Play in the header.
3. Press Settings. Below the dials you should see "This character" with four buttons. Please check they look acceptable. **Full Reset and Delete act on real data.**
4. Press Campaign, then + New. No Import button and no upload panel.
5. Press Play, then Begin Adventure. No Downtime or Stats tabs and no Commissions button.
6. Open Settings during play. The character buttons should not be there.

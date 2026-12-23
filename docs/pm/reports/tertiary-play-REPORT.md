# Report — tertiary-play: the whole way to play, in the new design

## Understanding

This is a solo D&D game. The player makes one character and plays a lasting Forgotten Realms campaign, and the AI runs the Dungeon Master, the other people and the fights. The player rolls real dice and types what they show. This job moves every screen between the character list and the end of an adventure into the tertiary design (`DnD Meta Game UI.html`), so the look no longer changes partway, and loses no function in the move.

Where the brief or the design did not match the live game:

1. **The pre-session conversation has nothing behind it.** Board 4 shows the player and the Dungeon Master talking before play. The game has no route and no prompt for that, and the brief forbids prompt changes. I built the board's page without the conversation. "Sounds good — let's play" starts the scene. No box is shown that nobody would answer. **This item of the brief is not done**; see question 1.
2. **The design draws some facts the game does not record.** They are left out, not made up: the light where you stand, "What is here", a companion's mood, enemy hit points, portraits of who is speaking, the "Since then" lines on return, the story line on each roster card, one shared year above the roster, and a refusal card with a Journal link.
3. **The design has no board for Campaigns, shopping, recruiting, end-of-adventure choices or rewards.** The brief expected this. See Gap screens.

## Verdict

**PARTIAL**: everything is built and the touched suites are green, except the pre-session conversation, which the game cannot hold today (question 1). v1.0.301. The full gate has not been run; that is Zach's.

## What was built, in gameplay terms

- **One look, light or dark.** The character list, header, sheet, level up, campaigns and play share one design. A Light / Dark button in the header follows the same choice the creator uses.
- **Your characters.** Each card shows the campaign and where the character was last seen. Settings is restyled and Delete Character is still in it.
- **Sheet.** One long page with links that jump to each part, in place of tabs. Party and quests now show on it.
- **Level up.** The page counts what you have chosen and names what is still open. **Finish later** leaves without changing the character, and your choices are there when you come back. Start over clears them.
- **Before we play.** Tonight's adventure, whether the campaign is ready, your notes, and "Sounds good".
- **Play.** Three columns. The left shows where you are: the campaign's own place, date, weather, food and water, and who is present. The story is in the middle. The right has one panel with tabs: Sheet, Inventory, Spells, Quests, Notes, Party and Conditions. Notes now open beside the story, not over it.
- **Your dice.** When a roll is needed, a card says what to roll and gives a box for the number. **No button rolls a d20.** The Attack and Damage boxes are still there.
- **Fights.** A strip along the top shows the round, the turn order, whose turn it is and who is out. Reactions stop the page and ask.
- **Dying.** A page of its own with the count of saves, and a box for your d20.
- **Rest.** One button opens both rests side by side, with what each gives back.
- **When something goes wrong.** Your words are kept, with "Send it again" and "Change what I said". You can write your next line while the Dungeon Master is answering.
- **Coming back.** "Welcome back", the recap, and "Pick up where you left off".
- **Fixed along the way.** The Campaigns page always said 0 characters, 0 quests and 0 locations because it asked for the wrong names. It now shows the real counts.

## Board by board

| Board | Screen | State |
|---|---|---|
| 1–2 | Header and character list | Built. Left out: story line, shared year (no data) |
| 3 | Character sheet | Built |
| 4 | Before we play | **Layout only. No conversation** (question 1) |
| 5 | Play | Built. Left out: the light, "What is here", moods, speaker portraits (no data) |
| 5b | Combat | Built. Enemies show no hit points: the game does not tell the player those |
| 5c | Death saves | Built |
| 6 | Level up | Built, with Finish later |
| 7 | Rest | Built. Arcane Recovery stays on the character sheet, where it already worked |
| 8 | Waiting, error, returning | Built. Left out: refusal card, "Since then" (no data) |

## Gap screens (no board): plain tertiary look, my choice, open to veto

Campaigns page and New Campaign form (brewery only); shop and haggling; recruit box; end-adventure choices; session rewards; past adventures; campaign notes; the page shown when the Dungeon Master or campaign is not ready; the end after a death.

## Functions not carried over

**None found missing.** I compared every button, server call and label on the old screens with the new ones (script output read by hand). What moved or was renamed:

| Before | Now |
|---|---|
| Character, Party, Notes, Inventory, Conditions buttons in play | Tabs in the side panel |
| Quests show/hide button in play | Quests tab |
| Equipment / Spells / Abilities tabs in play's Character panel | Sheet and Spells tabs |
| Short Rest and Long Rest buttons | Rest, then choose |
| Eight tabs on the sheet | One page with links |
| Begin Adventure | Sounds good — let's play |
| "AI Memory" in Notes | "What is remembered" |
| Close buttons on play panels | Not needed: a tab replaces another |

**Companions page and companion sheet: not redesigned** (the brief's next job). They keep their old dark look inside the new header, so **that is the one place the look still changes.** The switched-off AI Behavior page is the same.

## Test results

Not the full suite. I ran the 33 suites that touch these screens, on throwaway databases. `local.db` had the same SHA-256 before and after (`3417b5bd75d7…`).

- **33 of 33 files green.** 2,574 assertions passed, 0 failed. Ten of the files print no count this total can include; they are judged by their exit code.
- **It took more than one run.** In the final side-by-side run 28 passed and 5 died during database setup with no failed assertion: `creator-next-stage6-commit`, `warlock-invocations`, `ek-at-prepared-cap`, `fresh-create-blank`, `paladin-l1-cap`. I then caught one of these stops and read its exit code: 0xC0000005, the native database crash on Windows that the project's own runner already retries. All five pass on that runner. `ek-at-prepared-cap` crashed this way three times in all, so expect a retry note at the gate.
- **After that run I made one more change**, a line in the play page that scrolls the welcome-back card into view. I rebuilt, retook the play pictures and reran the 11 suites closest to it: 11 of 11 files, 814 passed, 0 failed. The other 22 were not rerun after that line.
- **New: `tertiary-play`, 63 of 63.** It clicks the whole path in the real pages: character list, sheet, campaign, before we play, play, a roll, a fight, a reaction, running away, the rest, death saves, a failed turn sent again, pausing and coming back, level up finished later.
- `dead-screens` 84/84, `audit-fixes-client` 66/66, `rest-calls-client` 58/58, `rest-consolidation-client` 41/41, `campaign-start-flow` 38/38, `s1-campaign-gate` 52/52, `return-loop` 112/112, `spellbook-client-sheet` 436/436, `martial-feats-playable` 296/296.
- `vite build` passes. The dev server serves play's calendar file (checked on a spare port).
- **In a real browser:** headless Chrome against the real server took 31 screens with recorded replies, no page errors. I looked at most of them, not every one in both light and dark.

Assertions I changed in existing tests, each because the words or layout changed and not to hide a failure:

- `audit-fixes-client`: "Begin Adventure" is now "Sounds good".
- `client-load-guard`: the roster's first words are now "Gathering your characters".
- `creator-next-stage6`: the roster card's wrapper has a class name in place of an inline style.
- `dead-screens`: header names are Character Sheet and Campaigns; the play labels are the new tabs, and Rest replaces two buttons.
- `martial-feats-playable`: the sheet panel has no inner tab to click any more.

## Live scene on the main voice

Played in the new screens, in Chrome, with scripted player lines and typed dice, on throwaway databases. Two runs, because in the first the brewer had no rope to sell.

| Step | What happened |
|---|---|
| Start the brewery | Built in about 20 seconds; the first scene opened at Wizard's Tower Brewing Co. |
| Talk | Glowkindle explained the rats and offered 25 gp |
| Buy rope | He has none and says the shop in town is an hour away. Run 2 walked there and bought it: **1 gp charged, 40 to 39 gp, rope in the pack** |
| Fight the rats | Both runs: four rats, three killed and one fled. Run 2 ended the fight at 3 of 12 hit points |
| Rest | Run 2: short rest, typed a 7 on the Hit Die, **3 to 12 hit points** |
| Pause and return | "Welcome back to Beer Cellar" with a fair recap |

No page errors in either run. No death save came up live; those are covered by the client test and a staged screen.

**A play problem this turned up, not caused by this job (no server file changed):** when a blow kills an enemy, the Dungeon Master still tells it as wounded and standing. The player's next attack then goes at the dead rat, is refused ("no active enemy named…"), and the turn is lost while the others bite. All four kills that did not end a fight were told this way, and three of them cost the player a turn. The turn strip marks the dead one, but the story says otherwise. See question 2.

## Cost and usage

Live play: **$0.79** of the $3 cap ($0.3949 + $0.3967), matching the game's own meter. I cannot measure this session's own Claude Code cost or what is left of the $30 month from here.

## Not done / still open

- The pre-session conversation (question 1).
- Companions redesign (next job).
- The creator's own six stages are untouched. The character list lives in the creator's folder (`HomeFlow.jsx`, `HomeScreenV2.jsx`), so those two files did change. A few old style rules for the previous list remain in the creator's stylesheet, unused; I left them.
- Level up's class cards and the Campaigns page's own words are unchanged, only restyled.
- Zach's full gate and the :5173 walk.

## Decisions made, with the cost to reverse

| Decision | To reverse |
|---|---|
| Light or dark follows the creator's stored choice; dark by default | One line |
| The sheet is one page with jump links, not tabs | Half a day |
| An unfinished level up is kept in this browser, so another browser would not have it | A migration and a route, about a day |
| Rest is one button that opens two cards | An hour |
| Hit point bars for the party only; enemies show name, turn and whether they are out | An hour, plus your ruling on showing enemy health |
| The writing box stays open while the Dungeon Master answers | One line |
| "AI Memory" is now "What is remembered" | One line |
| While dying, the attack boxes and action buttons are hidden; the writing box stays | One line |
| Gap screens as listed above | Per screen, an hour or two |

## Needs Zach's decision

1. **Should there be a real conversation with the Dungeon Master before play?** The design shows one, but the game cannot hold it today. It would need its own instructions for the Dungeon Master (a prompt change, so the secret-leak checks apply) and would cost a little per session. The other choice is to keep the page as it is now. Unclear: whether what you say there should change the first scene. My recommendation: make it a small job of its own, after Companions.

   **Zach, 2026-12-23: yes. This conversation is Session 0.** Not built; it needs its own brief. An earlier answer (`codebase-audit-REPORT.md`) has Session 0 setting the campaign's setting *after* the MVP, so the brief should say whether it is now part of the MVP, and whether it happens once per campaign or before every session.

2. **Should the "dead enemy still standing" problem be fixed next, before Companions?** When you kill an enemy, the story says it is still up, and your next attack on it is wasted. It cost the player three turns in two short fights. I have not traced the cause. It probably needs a change to what the Dungeon Master is told after a hit, which this brief did not allow. My recommendation: yes, before you play much more combat.

   **Zach, 2026-12-23: it is an issue, and combat will have to be reviewed.** The cause has since been traced and needs no prompt wording change: see `combat-review-input-REPORT.md`.

## Verification

Repo `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, build commit `e19f2d8`, v1.0.301.

**Steps at :5173** (`npm run dev`):

1. The page opens on Your characters. Press Light / Dark in the header; it stays as you move about.
2. Open a character, then Character Sheet. Use the jump links.
3. Campaigns, "+ New", Create Campaign. Play opens once it is built. Click the campaign: the counts are not 0.
4. Play: "Before we play", then "Sounds good — let's play".
5. Check the left column shows the brewery and a date in -360 DR.
6. Do something that needs a check. A card asks for your roll. Type the number and press "That's my roll".
7. Go through each tab on the right. The story stays in view.
8. Start a fight in the cellar: the turn order appears along the top.
9. Press Rest: both rests show. Take one.
10. End Adventure, Pause For Now, then Play again: "Welcome back".
11. With enough experience: Level Up Now, make a choice, Finish later, come back: the choice is still there.

**Pictures of every screen, free:** set `PLAY_DIR` to an empty folder and run `node tests/live/tertiary-play-live.mjs look`.

**Files changed**

Sizes in bytes. Hashes are SHA-256 of the committed file (`git show e19f2d8:<path> | sha256sum`); a Windows checkout may differ in line endings. No migrations. This report is committed separately.

| Path | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 79,942 | `5ddd7b0decb170d5069331eedd0408765f993490155dd243946d3f925dae3c2a` |
| `client/index.html` | edited | 1,188 | `4b0b0722054314eadd5ff1612759c9b44f0efa9d2f5cb9db5746b857663b3a4c` |
| `client/package-lock.json` | edited | 57,499 | `2909af7837f3d5c68ef70d2e9e4ec6771611bde9c24de9ce21a4c3fd35d0ea19` |
| `client/package.json` | edited | 427 | `e43608c96963f0c4e26dab6b89d88bbcd8fe5fa19d3de0b0960516e49e613c15` |
| `client/src/App.jsx` | edited | 19,641 | `c1ec0d0a4ac1d43962f9e67e868cca1358a5f47fc69cf54f2e91761b15194bb4` |
| `client/src/components/ActiveAdventure.jsx` | edited | 11,605 | `4bc8fc61da09720a90a88dd49a4958969002eb3890801a8a7018f5a93d89da25` |
| `client/src/components/CampaignNotesPanel.jsx` | edited | 11,735 | `1dd5fbb22a4d1e646619c6d2ff4d655ff8dfe51a998d4447df25bdf0506918ce` |
| `client/src/components/CampaignsPage.jsx` | edited | 27,673 | `c3918c1ec086370694e68272bcfa0ab12878f9ceae7d095f9f4b71000a314a72` |
| `client/src/components/ChapterPanel.jsx` | edited | 9,446 | `5907802ce5e9afe1d082346c8392fc0364361cb45e171059f15f521c261a0ba0` |
| `client/src/components/CharacterSheet.jsx` | edited | 276,569 | `22dd6c4456bec1529213eb731cc73820468f735eda9cb53b05583fd68b84a87c` |
| `client/src/components/CombatTracker.jsx` | edited | 2,090 | `2f485fcd35bcdb24f0990d62272e04057ee2ae1b710462c9d05dcd9b6cea22a5` |
| `client/src/components/CompanionsPanel.jsx` | edited | 21,003 | `ecbebae38bec0243016006fa5ac2a0d7fe501c6854083e98f433a4e3995d17f5` |
| `client/src/components/ConditionPanel.jsx` | edited | 7,594 | `d287005853fdb6f6edca41f1490a3e555bb5ca6499f5af7d8ec216f3686a0132` |
| `client/src/components/DMSession.jsx` | edited | 113,584 | `71b48036b9879d7486da966f2816ae04b3e018b6ecc324ac8027a9ab2fc05ffc` |
| `client/src/components/HeldFeats.jsx` | edited | 1,766 | `1b1a72f64e1ab1fc17ed206ba210256bd0aab21b35eca99eba9837be9ed5e9d5` |
| `client/src/components/InventoryPanel.jsx` | edited | 13,452 | `b693d82bbac0ce345b98703ee376160cc14cc2a1caba4470c98b682ad969bba9` |
| `client/src/components/LevelUpPage.jsx` | edited | 101,383 | `3f55f3451201e2a43b48dfacb4bde3b3481dc9a150f44f621123e52e2715bd9f` |
| `client/src/components/NavigationMenu.jsx` | edited | 3,123 | `2370e86fa4eb8344b14b0cd3a2c41ef164a96524b95a8055622cdfc68f7783fc` |
| `client/src/components/PlayCards.jsx` | new | 5,284 | `39cfdbc86eb2882e316242366d2504585bccf737f469eccdf82dd649c7a5ab06` |
| `client/src/components/QuickReferencePanel.jsx` | edited | 45,515 | `3bf7aa3d3034722b20559b1b0c6d475ab2e67086b78ee0f34de0313834cd17bb` |
| `client/src/components/RollMathPanel.jsx` | edited | 2,015 | `926f315228fa6c24c3e796e47dd781979f17a42a88f8ca41d72584d1c8bca81d` |
| `client/src/components/SessionRewards.jsx` | edited | 13,309 | `c19c700819b1493f9f1fd00db82b414a70556ba1f604332b09265b675e6e4a75` |
| `client/src/components/SessionSetup.jsx` | edited | 7,634 | `9bca531843f662d33d47d128b808284ea9010f5ec7d5d9be63baa762506196b1` |
| `client/src/components/SheetPartyAndQuests.jsx` | new | 2,464 | `1698fa67cd90cdaca4298d127d2354d7aa43173d0ccbf9d8a1408ba7740c8e88` |
| `client/src/components/creator/HomeFlow.jsx` | edited | 12,569 | `c0ea6b4b82a5e9a3f43ede07271a0128ece6cf2f9a033faa7d43ca2593ca42d3` |
| `client/src/components/creator/HomeScreenV2.jsx` | edited | 3,370 | `ff299530f23cb427f2c5a575902ff02eed3abd6bbef36002867de2e8b30cad1e` |
| `client/src/components/shell/TertiaryRoot.jsx` | new | 1,410 | `438737f5296f0ad49861de51a60047f5f7ad41f67a94cc4bc15a65f343aa5c1d` |
| `client/src/index.css` | edited | 88,329 | `c6a32b67d72cf3ad87c7c91d62bb8476a26b616691cf55365348e33cbb102bde` |
| `client/src/main.jsx` | edited | 590 | `65d6dbb98fc464325dff4674b4c6d2e0f2ed61c170623f563e70c8f96d205854` |
| `client/src/styles/campaigns.css` | edited | 15,671 | `add1e09854c5e924cdd1349cfdc0c18f203d77d909f122d914ce2b98294feb74` |
| `client/src/styles/session-setup.css` | deleted | | |
| `client/src/styles/shell.css` | deleted | | |
| `client/src/styles/tertiary.css` | new | 32,982 | `d76afc8a6e7f163eaab1b570e020b2fb15416fb378be088acd0efa1c2f61a8a4` |
| `client/vite.config.js` | edited | 1,044 | `cce0469ca8f0f5257f837694477e4179fa3dbe8e8404f1fa972a28b60767b8da` |
| `docs/pm/tertiary-play/BRIEF.md` | new | 2,677 | `fa49dc83bbde4e5bbcfb5fe19e8d0fc122040a7c959cfbd8d1311a9485984758` |
| `package-lock.json` | edited | 124,787 | `5f331e8343f471713a45beee074185ea3c5946ead5040068c13706b1a809a423` |
| `package.json` | edited | 1,912 | `cd962a44fd277c457097d0492e14c4516ecd1c055d7a5cee9685b09e40b1dee5` |
| `tests/audit-fixes-client.test.js` | edited | 20,656 | `a14c2cdb5eb043133020b16eaa23646c718ac9ae5f03a715ace4f60f8a7aeefe` |
| `tests/client-load-guard.test.js` | edited | 4,487 | `cfaf590c0e4145ffe4c23398c0505650e7147ab418c7b122710282efc6b9106d` |
| `tests/creator-next-stage6.test.js` | edited | 93,701 | `1775680f48fee79b36d4c74cb4c62896f21e74801b9a56e44f41a6dfb871035a` |
| `tests/dead-screens.test.js` | edited | 13,137 | `ec1ac51d94deecc7725ac3b199f1308980aca9bd10bb337e7955bf72ca1dcb0d` |
| `tests/helpers/clientHarness.js` | edited | 5,040 | `07bd1910e75cd30271ce404cd0b0125570d6fc91a6373d2f5313cb674ae1c31e` |
| `tests/live/tertiary-play-live.mjs` | new | 23,798 | `bec7bcc252dcd3deadf141b922856c3150fafd52599b1000bfd13ccc57a857e9` |
| `tests/martial-feats-playable.test.js` | edited | 10,886 | `af5773f6e890e28325bf4f5eced7dbc9855e1ff733c9e1fa098d9f1418ee64e7` |
| `tests/tertiary-play.test.js` | new | 21,289 | `4256622b9a0786ce14e175757473695fe6fcab98fd90f54f7800d72fea40b2f9` |

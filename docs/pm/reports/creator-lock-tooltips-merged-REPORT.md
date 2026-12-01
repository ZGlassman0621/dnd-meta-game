# Report — creator-lock-tooltips-merged: settled characters and in-world wording

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master. Before play, the player builds a character in a six-stage creator. This job does three things. Once a character is finished, their species, class and subclass can no longer change. The creator and the main play screens now word things as part of the world, with no sources, ruleset labels or computing language. And two old manual controls are gone: the "DM: spellbook status" override and the "End Combat" button.

Where the brief and the live build or my instructions differed (read these first):

1. **TOOLTIPS-REWRITE.md does not say which sections are "Minimum viable product".** Neither the attached file nor the OneDrive copy marks any section. I used recorded rulings and the live code:
   - **Applied:** A, B1–B6, D, E1–E3, F, G1, G2, I1–I4.
   - **Not applied:** C (the Prelude is named post-MVP in the 2026-11-11 scope lock), H (NPC generator: hidden from the navigation, and the tooltips list records that no player sees it) and J (Player journal: cut from the navigation in the MVP pass).
   - **I4, the Stats tab, is applied** because players reach it inside the Play screen, although its time and downtime controls touch post-MVP systems.
   - If your list is different, see decision 1.
2. **Tests: the brief says run the full `npm test`; Zach's job message says run the suites I touched, and Zach gates the full run.** I followed the message. I did try the full run once partway through; this session's permission check blocked it. I did not retry it. **The full suite has not been run on this build.**
3. **Manual ability scores:** your correction is right. The server accepts 3 to 18 as free entry (`server/routes/character.js`), which also backs the new "no lower than 3" line.
4. **Exhaustion:** your corrected ladder matches the engine (−2 per level to every d20 test in `conditionService.js`; the DM prompt states Speed −5 feet per level).

## Verdict

**BUILT + RED on Zach's full run: 283 of 285 files green. Both red files trace to leftover rows from a crashed test in another suite (see "Zach's gate run" below). The gate is not passed.**

## Zach's gate run (added after the first version of this report)

**Result:** 283/285 files green; 23,245 assertions passed, 0 failed. Red: `companion-activities.test.js` and `session-end.test.js`. Both stopped on `FOREIGN KEY constraint failed` inside their own cleanup, on the line that deletes every character named `TEST_%`. Where this report says below that the full suite was not run, that describes my own testing.

**Cause, checked against the database that run left behind** (`.test-tmp/test.db`, copied before anything else ran):

1. In a full run, all these files share one database.
2. `campaign-rolling.test.js` hit the known Windows native crash partway through. Its log stops in section 11, so its clean-up never ran. The runner retried it and the retry passed, but the first attempt's data stayed in the shared database.
3. **19 `TEST_CR…` heroes were left**, with 68 quests, 19 play sessions, 3 canon facts, 1 chronicle and 1 chronicle summary still linked to them. The database does not remove those links automatically. (23 `TEST_` characters were left in all; the other 4 belong to other suites.)
4. The two red files each delete every `TEST_%` character, so they hit those linked rows. `session-end` failed on its first clean-up, before creating anything of its own.

**Proof:** on a copy of that database, the same delete fails with the same error. With only the `TEST_CR` heroes' linked rows removed first, it succeeds (23 rows).

**Run alone afterwards, each on a clean database:** `companion-activities` green, `session-end` green, `campaign-rolling` green (163/0).

**This job did not change** either red file, `campaign-rolling.test.js`, the test helpers, the test runner or the database module. I found nothing that ties the crash to this job; it is the intermittent Windows crash the runner already retries.

**Also in that run:** `creation-lock` (new in this job), `mixed-ancestry` and `wizard-validator-wiring` hit the same native crash once and passed on retry. `creation-lock` uses its own temporary database, so it cannot leave rows in the shared one. I confirmed that the live `local.db` was not touched: it was last changed on 2026-11-27 and holds only the one earlier test character.

**No code was changed in response.** Under the handoff, a red gate goes back for a fix brief.

- **Running the gate again may well come out green**, because the failure needs that crash to happen partway through `campaign-rolling`. A green rerun would not remove the weakness.
- **Proposed fix (tests only):** have `campaign-rolling` clear any leftover `TEST_CR` data when it starts, using the existing `purgeFixtures` helper, so a retry cleans up after the crashed attempt. The other suites that rely on end-of-run clean-up in the shared database should be checked for the same gap.

## What was built (in play)

- **A finished character is settled.** Opening a finished character in the creator shows species, variant, Mixed Ancestry parents and traits, class and subclass as locked, with one line saying so. If a save tries to change one anyway, nothing at all is saved, and the player reads, for example, "A finished character's species cannot be changed. Nothing was saved."
- **Drafts are as before.** Scores, skills and spells stay editable on finished characters. So do size, feats and story.
- **Tooltips read like the world**, and the ones that only repeated the screen are gone.
- **The creator no longer talks about servers, saves-at-submit, rulebook editions or source notes.** The button at the end says "Create character" ("Save changes" when editing).
- **The Dungeon Master status says whether the DM is ready**, with no model name and no error text in the pill or its hover.
- **The two controls are gone.** The "AI Behavior" developer button is hidden from players.
- **Stage 5 no longer calls age, height, weight, build, eyes, hair and skin optional.** Review still requires them.

## Lock behavior evidence

`tests/creation-lock.test.js`: **59 passed, 0 failed.** It drives the real routes over HTTP against a throwaway database.

- A draft changes species, class and subclass freely, then commits.
- On the finished character, **9 kinds of `PUT` change and 7 kinds of commit change are each refused with a 400.** After each, the character row and its theme, origin-feat and ancestry-feat rows are identical to before, even though the same request also carried a new name, story or theme. The kinds are species, variant, cleared values, Mixed Ancestry, class (both spellings), subclass (both spellings), `class_levels`, and turning the character back into a draft.
- Re-sending the same picks spelled differently ("Dwarf", "Fighter") is accepted. Scores, skills, spells and an edit-mode commit with a new name all save.
- For Mixed Ancestry, the parents and traits count as the species. Size, the feat pick and parent order do not.
- **Mutation check:** with the lock switched off, 39 of the 59 assertions fail. With it restored, all pass.

How it works: `server/services/creationLockService.js` holds the rule. "Finished" means any character that is not a draft (`creating`, `prelude_setup`, `prelude` or `ready_for_primary`), so a row with no recorded phase counts as finished. On the commit route the lock is checked first. On `PUT` it is checked after the older refusals and before the first write, so messages such as "species not available yet" keep their own words.

**`class_levels`:** after the lock, no creator or character-sheet path changes class or subclass on a finished character. The 2026-11-27 edge (an edit-mode class change leaving `class_levels` stale) is closed. Level-up writes class and subclass through its own route, which the lock deliberately does not cover.

## The two removals: what they touched

**DM spellbook status**
- Removed: the two buttons, their label and tooltip, the sheet's handler and state, **and the server route `POST /:id/spellbook-status`** (it existed only for this control; it now returns 404).
- The book's status is still set in two places in play: discarding the last "Spellbook" item marks it lost, and "Replace the spellbook" marks it intact.
- **Consequence:** a wizard who took gold at creation has no "Spellbook" item, so **nothing in play can mark their book lost.** A stolen or destroyed book also has no path other than discarding it. I added no replacement.
- Tests: the `spellbook-routes` set-up calls that only needed a lost book now write the stored state directly. The lever's own checks became "the route no longer exists and changes nothing".

**End Combat**
- Removed: the button, its `onEndCombat` prop and `endCombat` in `DMSession.jsx`.
- The button only hid the tracker on screen; it never ended the fight on the server. The tracker still clears when the engine reports the fight over (`combatEnd`). No test or flow depended on the button.

## Tooltip rewrite: all 177 entries accounted for

| Group | Count | Entries |
|---|---|---|
| Plain text rewrites applied, each matched to its old wording | 97 | all other "Rewrite" entries |
| Rewrites needing code, applied | 25 | B1-2, B1-4, B2-2, B2-10, B4-14, B5-3, D-3, E1-8, E1-9, E2-8, E2-10, E2-30, F-1, G1-1, G1-2, G2-6, I2-11 to I2-15, I2-22, I3-1, I3-6, I4-4 |
| Keep / code unchanged (new wording arrives through the appendices) | 31 | as listed in the rewrite |
| Removed | 7 | D-2, D-4, E1-5, E2-7, I2-8, I2-10, I2-19 |
| **Corrected per the brief** | 4 | A-2 and E1-4 (Edit buttons, applied after the lock), B4-2 (manual method), G1-6 (companion death save) |
| Hidden from players | 2 | A-1, D-1: behind `AI_BEHAVIOR_ENABLED = false`; the page itself is intact |
| Skipped: the control was removed | 2 | E2-31, I2-20 |
| Skipped: not MVP (see Understanding 1) | 9 | C-1 to C-6, H-1, H-2, J-1 |

The before and after wording for each entry is in `docs/pm/creator-lock-tooltips-merged/TOOLTIPS-REWRITE.md`; the four corrections are in the brief, applied word for word.

- **Fifth correction, from the brief:** Appendix 6's six exhaustion rows use your current ladder.
- **Appendices 1, 2, 5, 7 and 8 applied.** Appendix 1's changed texts also went into the creator's built-in fallback list (`races.json`) wherever the old words matched exactly. Appendix 7 also went into the two other copies of the time-flow list.
- **Lock wording restored:** one sentence each on the Species, Class and Subclass tooltips.

### Checks asked for at apply time

| Check | Result |
|---|---|
| Six trimmed spellbook tooltips (E2-17, 18, 19, 23, 24, 29) still make sense | **Pass.** E2-23 and E2-29 only appear next to their page line. E2-17's button always sits under the section's full explanation. E2-18's level gates are printed on the page at every wizard level. **Two can show without their page line:** E2-19 below wizard level 5, and E2-24 while spell slots are loading. Each still reads correctly there. |
| Appendix 4 against live subclass data | **Pass:** 54 of 54 choices match, with the same labels and levels. |
| Appendix 3 against live class data | **Pass:** all 19 rows match, including the homebrew classes listed. Magus, Scholar and Blackguard are not in the table; their tooltips are built from the same data. |
| One equipment-slot template covers every slot | **Pass:** only main hand, off hand and armor reach that badge, and the template handles all three. |
| Appendix 6 and the DM model | The DM prompt sends condition names and its own exhaustion Speed note, never these descriptions, so model behavior is unaffected. |

## Things found and fixed along the way

- **A bug my own change introduced, caught by a test:** the new Mark of Finding text uses a curly apostrophe, which broke the reader that pulls each dragonmark's house name from its description. It now accepts both.
- **Achievement wording would never have reached an existing database**, because seeding only inserted new rows. Seeding now also updates the title and description of existing rows, and nothing else (`tests/achievement-words.test.js`, 5 passed).
- Stage 4's over-cap warning printed "exceed s". Stage 1 showed the developer note "until goliath lands".
- "Coming after the MVP — NPCs can still be this …" was sent by the server and shown to players; it is now "Not yet open to players".
- The "First Session" achievement is now titled "First Adventure".
- **`CLAUDE.md` (item 5):** "Session end" now describes the live day count (`sessionEndDays`: days measured from the world clock). I also added one line there about the lock.

## Test results

Run with `npm test <name>`, one suite at a time.

- **104 test files covering the changed code: all green.** This is every suite that reads a changed file, loads the character route, or sends species or class through a save, plus the two new suites.
- **At least 7,773 counted assertions passed, 0 failed.** Many suites print no assertion count to the runner, so the true total is higher.
- Client build (`npx vite build`): succeeded after the last client edit.

| Suite | Result |
|---|---|
| `creation-lock` (new) | 59 / 0 |
| `achievement-words` (new) | 5 / 0 |
| `tooltip-rewrite` (extended) | pass |
| `spellbook-routes` | 489 / 0 |
| `spellbook-client-sheet` | 436 / 0 |
| `creator-gaps-batch` | 642 / 0 |
| `creator-next-stage4` / `stage5` / `stage6-commit` | 623 / 0, 177 / 0, 370 / 0 |
| `creator-next-stage6`, `mvp-class-scope`, `mvp-species-scope` | pass |
| `gray-out-client`, `story-starters`, `level-up-choices-carry` | 35 / 0, 144 / 0, 35 / 0 |

After the final runs, the only code change was four party-builder labels (second commit). I rebuilt and re-ran the two suites that name that file; both passed.

**Sweep extension:** `tooltip-rewrite` now also checks creator **on-page** text, with comments removed, against a pinned list of banned phrases, and checks that Stage 5 never calls the seven required fields optional. Mutation checks show both can fail. On its first run the sweep caught two lines I had missed.

**Existing tests that changed:**
- **Old wording:** pins were moved to the new sentence that states the same rule. No assertion was deleted without a replacement.
- **Set-up that the lock now refuses:** several suites built a finished character and then used `PUT` to set its class, subclass or class levels. Those set-up steps now run while the row is a draft, or write the row directly.
- **`tooltip-rewrite` glossary check:** it used to require the weapon-property text to equal the server's rule text. The rewrite reframes that text, so the test now requires Appendix 2 word for word, plus the same properties and the same numbers as the server rules. The server's rule text is unchanged.

## Cost and usage

Not measurable from inside this session. It was a long session, with two batches of about 100 single-suite runs. No helper agents were used.

## Not done / still open

- **The full `npm test` has not been run** (see Understanding 2).
- **The play screen's "Local AI Not Available" panel** still shows the raw error, Ollama install steps and the model name. These are the only on-screen instructions for getting the DM running again, so I changed no more than the status lines around it (question 3).
- **Server refusal messages** can still reach the creator if a save is refused for another reason. Some start with a field name ("abilityScores: …") or mention 2024. The creator's own checks normally stop these first. The lock message is clean. Review and Stage 1 now hide field-name prefixes on the creator's own lines.
- **Turn errors in play** (the server's "model unavailable / missing" messages) were not surveyed.
- **Other screens:** I applied the rewrite and its page-text list, plus nearby siblings on the screens I touched. I did **not** sweep all on-page text outside the creator. Hidden and post-MVP pages were not touched. The home grid still shows cards for post-MVP pages (Mythic, Stronghold, Backstory Parser with "AI-parse your backstory"); hiding them belongs to the interface job.
- **Registry notes** in `server/data/subclasses/*.js` still contain database wording; no player sees them.
- **Edge:** a finished character whose class picks a subclass at level 1 but has none stored cannot add one in the creator, because adding it counts as a change. A normal commit cannot produce such a character.

## Decisions made (reversible, for veto)

1. **MVP sections** as in Understanding 1. Reversal: apply C, H and J (9 strings), or revert the I4 entries (3 tooltips and two appendices).
2. **The lock covers the variant (subrace), Mixed Ancestry parents and traits, `class_levels`, and turning a finished character back into a draft.** Size, feats and subclass sub-choices (such as Land Type) stay editable. Reversal: a few lines in `creationLockService.js`.
3. **Edit mode disables the locked controls** rather than hiding them. Reversal: a few attributes.
4. **Deleted the spellbook-status route**, not only the button ("pulled entirely"). Reversal: revert that block.
5. **Wording of my own for page text** that the rewrite lists but gives no replacement for. The table below has every one. Examples: "Bank" became "Plan" / "Cancel the plan", "Roll math" became "Your rolls", "AI Offline" became "Dungeon Master away", "Review & Commit" became "Review". Reversal: one string each.
6. **Starter source lines lost "not book text".** That was the on-page statement that these suggestions are not from the rulebook; the immersion rule forbids provenance. Reversal: three strings.
7. **Achievement seeding now refreshes the words** instead of adding a migration. Reversal: remove that block.

## Needs Zach's decision

1. **Which tooltip sections count as "Minimum viable product"?** The rewrite file does not mark them. I applied every section except the Prelude, the NPC generator and the Player journal, and included the Stats tab. Please confirm, or name the sections to add or take back.
2. **Should a wizard's spellbook still be able to become lost by other means?** With the override gone, a book is only marked lost when the player discards the "Spellbook" item. A wizard who took gold at creation has no such item, so their book can never be lost, and theft in the story changes nothing. Does the game need an engine event for this, or is that acceptable?
3. **What should the player see when the Dungeon Master is not running?** The current panel gives technical setup steps (install and start Ollama, download the model). The immersion rule bans computing language, but removing the steps leaves no on-screen way to fix the problem. Keep it as a technical screen, or rewrite it and move the steps elsewhere?

## How to verify

Gate: `npm test` from the repo root. Final-test checks in the browser (:5173):

1. **Roster → Edit** on a finished character. The button's hover reads "Edit this character. Species, class, and subclass cannot be changed. …".
2. **Stage 1:** a line says the species is settled, and species, variant and Mixed Ancestry cannot be clicked. Size, name and origin still work.
3. **Stage 2:** class and subclass are greyed out with a line saying why. Fighting style still changes.
4. **Edit mode:** change a score and a name, press "Save changes", and confirm both are kept.
5. **New character:** species and class change freely until "Create character".
6. **Stage 4:** the method `?` reads "Manual: enter your own scores, from 3 to 18". No line mentions a server or a ruleset.
7. **Stage 5:** the seven appearance fields say "Needed before your character is created". Under "What you start with" it reads "These come from your choices so far."
8. **Wizard sheet:** there is no "DM: spellbook status" block; the buttons read "Plan swap for next short rest".
9. **A fight:** the turn tracker has no End Combat button and disappears when the fight ends.
10. **Header:** no "AI Behavior" button. The status pill reads "Dungeon Master ready" or "Dungeon Master away".
11. **Companion at 0 HP:** the death-save button's hover reads "Their death save is rolled for them. …".
12. **A condition and Exhaustion:** hover text shows the new wording, with −2 per level.
13. **Stats tab:** hover an earned achievement and a time-flow button.

## Verification evidence

- Branch `phase-4-hybrid-combat`, PC repo `E:\DnD Meta Game\dnd-meta-game`. Commits `ae1896a` (the job) and `a0aad81` (party-builder labels). No migrations. Version 1.0.237 → 1.0.238.
- Two `tooltips-current` paths in `docs/pm/` were already untracked before this job. I left them as they were.

### Files changed

Sizes and SHA-256 hashes are of the committed files at `a0aad81`.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 38390 | `178f9a7da928e27aa9b856ee46f17742a4f537c1c076fa40518db5af1b314804` |
| `client/package.json` | edited | 427 | `b8a7dc3651c2cf60153587d421f5cf689978a5376d98ea7107c2cfdb71399f11` |
| `client/src/App.jsx` | edited | 30847 | `a24269fef58a769b662e1ea8ed3438e08d7a4ad758e4403ec496e0a4203a9303` |
| `client/src/components/AdventureManager.jsx` | edited | 24688 | `7915c7e0a10e657b2e2591d58a02710462cf789223228738ac7643ade77e899d` |
| `client/src/components/CampaignsPage.jsx` | edited | 37618 | `b4f317155b03f7b001e7aaa35e86e390edc9767c3551966a2a85353b1107a41b` |
| `client/src/components/CharacterSheet.jsx` | edited | 277032 | `a487a1e4a36266180ee91f34ea64b8a26894207e79a2cf8b14ca4f94478b8b96` |
| `client/src/components/CombatTracker.jsx` | edited | 4083 | `74f2a038daa6838de9dbb47c4d0b2393e26ccfd6aefe87095f2e8dc8512f34e5` |
| `client/src/components/CommissionsPanel.jsx` | edited | 10231 | `3fae5017b75a3120d2981385f071da5ce77e990836584e3686108bcab6636572` |
| `client/src/components/CompanionSheet.jsx` | edited | 56170 | `30db7becdcdc2f0dda0730c9952c2420a2c7b805460c944f0f0ebe5638cc6a64` |
| `client/src/components/CompanionsPage.jsx` | edited | 16937 | `d77d710417abbb7ad36df64d305ecc4e1544b17338410c9fb0f0c4778946a8c5` |
| `client/src/components/DMSession.jsx` | edited | 132002 | `9cf5ffc90613c21054adba6081c794e1388e71fa5c7dbeebe496ed4a18a591c9` |
| `client/src/components/InventoryPanel.jsx` | edited | 14171 | `3bf0fb30d3440646b41ad23a5a32a078336e14e654ee33b30b8bdad4d154158a` |
| `client/src/components/LevelUpPage.jsx` | edited | 96520 | `142fb7b4111218f6b74f4c1fde536ba9b73b38934c178b9e1ee0e2297a45e975` |
| `client/src/components/MerchantRelationshipsPanel.jsx` | edited | 10951 | `4eb47687579f3dea09d1fe9b85f37d9c9bdd42a2331b469221fe2350bda21e42` |
| `client/src/components/MetaGameDashboard.jsx` | edited | 32322 | `b5acd8d8df34f158fef0d7db8d1c5c4e0265ffb1bc20481e16cc54833574e97b` |
| `client/src/components/NavigationMenu.jsx` | edited | 4755 | `7841ca25e6075d762b315be6bac688b7c4ab04830fa6ecdd34c11bb89024bf11` |
| `client/src/components/PartyBuilder.jsx` | edited | 113812 | `894e71a6eede56f04a8ce7e0dd8ac5a7f05e92a920afde455701ad2d7f4963e3` |
| `client/src/components/RollMathPanel.jsx` | edited | 2342 | `4e5a3d5049a5be4603179c8eeac1875e1cff3972e83f8fa4cac1ed596675fd10` |
| `client/src/components/SessionSetup.jsx` | edited | 18810 | `1a294e9c64ac449996027c68f151255583fb3747859c4a150ddb4239c44cb20b` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 24242 | `4b44fc7282c5e64e2cb42536f5ea4bc0ea67065b1d2dcf7cbd945df7c11d5da6` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 70774 | `9c263d3e0a20687118326b95372035009d01cf0aefcf96617695e8a91358d152` |
| `client/src/components/creator-next/Stage2ClassCalling.jsx` | edited | 41025 | `2564c693dd6c7f1ec125adc1879509ceb893b443bff06258f540438e54c5f076` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | edited | 29757 | `d9c2cc7014f8647d617c0441ab2429e2171d7950c47bc3e707e385befd0d095d` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 68314 | `619adb90546694c4a5c9e8f038418f137007195aded6290b8171fdb1994a7a4a` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 54824 | `58243aff27f4d5e3d1112d6665ff9cc9ea319162f511e178999c516292dbfac6` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 52721 | `8bdbe5912e3fafbbf7e9934f47aee0af8db6615345a90e80d5c63d0c95bed613` |
| `client/src/components/creator-next/mixedAncestry.js` | edited | 23000 | `b821c2699f7522b39e4b8bbdfdd691dbc3618fff0d3540e3f3ada9a837db7fd3` |
| `client/src/components/creator-next/speciesAdapter.js` | edited | 11982 | `c0b6efc884fdd063f5a1b35ba22a463fb8044b915cfbf6f9929273ff2c9a615b` |
| `client/src/components/creator-next/stage1Persistence.js` | edited | 42833 | `d26257e55a590e84ec8decb79cf137a8108c2006bb829921ec9da7c7ccf17e61` |
| `client/src/components/creator-next/stage1Validation.js` | edited | 5054 | `b4af6572885998b4839ef484f8efc324d58b806d7d680058aa7b7da46882c403` |
| `client/src/components/creator-next/storyStarters.js` | edited | 7837 | `4a47d6732c16542fc2c03fa6c5a8a57a5fbc589418dccdaac3e71bbdcfddb10f` |
| `client/src/components/creator/HomeFlow.jsx` | edited | 15642 | `3bc93b8e2af96cc4871c42401fe949a7237f4978a3b0725f3d421b01ba5ea8ac` |
| `client/src/components/creator/HomeScreenV2.jsx` | edited | 6734 | `37605d6383642a54158a696b7de60c2c2687bac7b0f16920af89d7264576461b` |
| `client/src/config/mvpFeatures.js` | edited | 1739 | `8029f01ae3c76cf268626aa056ca461be6c856a36c4a0dc5e81f651dc8a487b4` |
| `client/src/data/classes.json` | edited | 499939 | `c29c323452f8108de459489a94d2a00c866b4fd2c3b378926a0e01017cbf4e37` |
| `client/src/data/conditions.js` | edited | 6617 | `5e30151d1c7e8b969ec6025bcc706f74f84ed8da26a1dab2877ebe6c059335a4` |
| `client/src/data/races.json` | edited | 23836 | `1edbe5ea08f03cc691007224270ee4c6fc4e1b72e223b5e4695326058bc5c8c4` |
| `client/src/data/references.js` | edited | 24393 | `186b762c70f062065c3f68472c621f23547b64e372cffc7fdc3f044748549717` |
| `docs/pm/creator-lock-tooltips-merged/BRIEF.md` | new | 8821 | `c928c79b8b6f31a2306c0200f2851cc7161dcdf62c6e6ceef25421301d9098a3` |
| `docs/pm/creator-lock-tooltips-merged/TOOLTIPS-REWRITE.md` | new | 79395 | `3d55a46c8d475ff9506fbf6a58af2d9bb5bde099963b0bbd2216e54195f79beb` |
| `package.json` | edited | 1710 | `1e5f3a4292b901f1975c5fba90092f113682d645df23de1377c121da37bfcdd8` |
| `server/config/achievements.js` | edited | 8837 | `1dfa525b1af40ef9b9a4f53c9f47789ac849b5d7a47448d129baeb703b97ff13` |
| `server/data/species/eberronMarks.js` | edited | 21896 | `eeaa5e18da9f8150a22f95b488b3a42b32bbb9e643c3cd395a92997afa0f798a` |
| `server/data/species/phbSpecies.js` | edited | 18305 | `edbbeb370e05f96591ef58a88ab2f29d0a947c6b7c76c4004b5868a7c779a2a3` |
| `server/data/species/phbSpecies2.js` | edited | 11366 | `c1972f991d31a4c1f3836efa339c58e15eb632741a4c0c6d53e176a1e216da6c` |
| `server/routes/character.js` | edited | 457276 | `abae0755c6cccf79dbbd6e279c1e327a6e56c8cf272cc98e467c7a9b9b850bbd` |
| `server/services/achievementService.js` | edited | 9997 | `7c90574ead7e9ab77054faa8ef9c2297ca1abb31af60cb7b4894252408235423` |
| `server/services/classValidationService.js` | edited | 7317 | `3542a2db967f0860477e01b2fad819549dc13a1978e3d3a6460e3f71d7a0d31b` |
| `server/services/creationLockService.js` | new | 3900 | `d025b5dc3c72b3a06de2328103c1e3a0c0fe40f9e00e447b2a7db40881c67a4d` |
| `server/services/metaGame.js` | edited | 19685 | `d27341c6441dacd20535abbd0a44791357acbee75e45c222ad0d155e9ccf844b` |
| `server/services/speciesService.js` | edited | 14454 | `2eb72f570edd1fcd22174f27dae6085dc933b3a3303221d0c3aff81dd415d783` |
| `server/services/spellbookService.js` | edited | 41643 | `99fd40ef2d7c57c7e36f414e15e126f06356144c22943e8006be15834f2529a1` |
| `server/services/subclassService.js` | edited | 67223 | `6802dc93a149f466535c8c5d16115701b68683da022d0d4a5cf3772bc37d0ddc` |
| `tests/achievement-words.test.js` | new | 2174 | `8e537e9755f36de05e2ab5656556af8faef3608a0583be7f330ed38295d27b4d` |
| `tests/artificer-validator-wiring.test.js` | edited | 22492 | `72a55957ae69892f108b604db50ffae6bc89833cd44e3f100a050ab6f8088f50` |
| `tests/bard-validator-wiring.test.js` | edited | 33975 | `f129c88f73d755de2f4ad3de3d92cb31efd1d62055560afcdf7e02e0290aa0ea` |
| `tests/creation-lock.test.js` | new | 12960 | `eb134d309a539a00485df0ef7fe6a619a7f0f2530043b9d0af4a2dc261c62bad` |
| `tests/creator-gaps-batch.test.js` | edited | 61383 | `54af129ce8c3b861df78374ce9f316689a5711c4529f0feb58ff4c4eace90f94` |
| `tests/creator-next-stage4.test.js` | edited | 88022 | `2292e58148f9bf33bf072d7908847ca4cf5f077d5ea903f326098d2380b83d73` |
| `tests/creator-next-stage5.test.js` | edited | 44513 | `bc4c9fce7b613cd0fc91f47f032dcfca9fe12ce8acf56e61e74fe2a843f429dc` |
| `tests/creator-next-stage6.test.js` | edited | 91500 | `cda8991fff333836af01f2e4a5775d0c3a782425a35e8a4937a14ab87d20a764` |
| `tests/creator-round-3.test.js` | edited | 12503 | `26ae01b39cf45739d842812b6e3f2cab2973ced4e3b116956b37667c2be8ee59` |
| `tests/creator-test-notes-1-client.test.js` | edited | 21237 | `30672dc896b17b036433a87f04d42f2abf93ff2248ced565fc1a54f3ef07ea05` |
| `tests/creator-test-notes-2-client.test.js` | edited | 37969 | `49634b18308d0675ea511435dc80450a938213dc5e40b9efe9a96d714b485050` |
| `tests/ek-at-prepared-cap.test.js` | edited | 39742 | `9c59367a122f1ae8ee438dff7acabbcfc32493d6fea161fdf8cacbfa97fbe8b7` |
| `tests/feat-addition-14.test.js` | edited | 47363 | `ef81d9bc34dcdce7a3813f8ec30767b3a775652110a1bd67f25301a485a9663b` |
| `tests/gray-out-client.test.js` | edited | 33576 | `060386aefdcfd1ea5db3dc0b3679ca43ace17e9eabe5dc3097606aee08270eab` |
| `tests/human-2024.test.js` | edited | 17908 | `6958b6eb15f85d1de4cd55f1b9c8e2ad12ecdaf1c122bdc0bba53d0eb60ef2bd` |
| `tests/level-up-choices-carry.test.js` | edited | 15511 | `74dd7b1a514e9151c7425ad69e0019b6eba3db16c9abb67d7f6f6bc62b45824b` |
| `tests/levelup-subclass-prompts.test.js` | edited | 21335 | `cd9a85b5291a1e150360346a8cc21daee8d8f8b0254ae5782f29650a189e226f` |
| `tests/mechanics-hooks-always-prepared.test.js` | edited | 37490 | `b0b9c50ee922598b9b5b55801383b2e8c679243191fe8f0018e0d8a70f2910f4` |
| `tests/mvp-class-scope.test.js` | edited | 31559 | `332bd4989aa984b636fdfea9d01cfc77ec85f13eff9839fd7fbd77bd16b4513e` |
| `tests/mvp-species-scope.test.js` | edited | 16792 | `e982a0de20bb047e440cad2cee85d067cd6bea6057108c053fa6fb3e98691965` |
| `tests/paladin-l1-cap.test.js` | edited | 24709 | `9f86126f9177f8b33cb05ea39bb8e4bab40a35d66daf9767c4f636b31c39c3a2` |
| `tests/profane-soul-validator-wiring.test.js` | edited | 37305 | `f3f16f09d0032ce3800cde28dcb3e333e94a6bd83a19b99514ee14bf7ed0720f` |
| `tests/ranger-prepared-cap.test.js` | edited | 30052 | `56f44156fd3a51e9a9c22a9862267f3264c53c4e44054625ccdea853f6303a0b` |
| `tests/repo-check-fixes-feats.test.js` | edited | 25928 | `83148f1c5e7c876bab31c1fb46207633f8201eb4a27989bb1c0e057adde52fd9` |
| `tests/rest-consolidation-client.test.js` | edited | 13650 | `b86a5e98fa1a603177daf800851110b2b609423df19e3a14547d908b29d30ad8` |
| `tests/sorcerer-prepared-cap.test.js` | edited | 14593 | `461d9b6ba77ad847881c085b08fa6fae7b6ad8819b07c86c2a6cc1e39c79befd` |
| `tests/spellbook-client-sheet.test.js` | edited | 94746 | `08facb2aeafda324f87b658dc805873d9a22bd29a395f8641e1961d337049a35` |
| `tests/spellbook-routes.test.js` | edited | 133799 | `cc6efc4325a5eed6fa4ee84a34cb8ac10b88e0cd32cc40e6a5e128c02cb5329f` |
| `tests/stage2-validation-wiring.test.js` | edited | 21232 | `e8983eedaeee33c346f2de9b15c58910df39824ba90486b19741b8816d4cbbcd` |
| `tests/story-starters.test.js` | edited | 13953 | `0c68545f85a483cf6f14371aea9a3a17b6021904bf3a9786f2b066a72643898e` |
| `tests/tooltip-rewrite.test.js` | edited | 17310 | `f1abab5344a335c4ce08fba89672153603f4e8062ccc4954eca41d6939547a1b` |
| `tests/warlock-invocations.test.js` | edited | 24353 | `73831fbd763845a1d0199e5324f99fefca9ddc32e873aacb3c7b65fc4bec4b40` |
| `tests/warlock-validator-wiring.test.js` | edited | 40023 | `e5a570434c829e1a4080d7d93c8c4c2e3069eededba5c8925d447114b5f50e32` |
| `tests/wizard-validator-wiring.test.js` | edited | 34200 | `a9682d10bbc09c0874f0456a339b9e6ce29c539888ec87dc99a33bdeba969183` |

## Appendix: on-page text changed, before and after

Tooltip wording is covered by the rewrite file and is not repeated here. A few "before" cells show a fragment of code around the words.

| Where | Before | After |
|---|---|---|
| Stage1OriginIdentity.jsx | Avatar upload failed — your preview is kept locally but not saved. Try again. | Your picture couldn’t be added. Try again. |
| Stage1OriginIdentity.jsx | Couldn't load the Mixed Ancestry trait tables — check your connection and refresh. Your picks here are kept in this browser for now. | The Mixed Ancestry traits couldn't be shown. Reload the page to try again; your picks are kept. |
| Stage1OriginIdentity.jsx | Ability increases, as written in the book: {formatASI(currentEntry.abilityScoreIncrease)} (shown, not yet applied — scores are Stage 4). | Ability increases: {formatASI(currentEntry.abilityScoreIncrease)} (added to your scores at Stage 4). |
| Stage1OriginIdentity.jsx | No size picked yet — that is fine for a draft; the species' usual size applies until you pick one. | No size picked yet. Your species' usual size applies until you pick one. |
| Stage1OriginIdentity.jsx | are dragonmarks, from Eberron: a dragonmark is a magical sigil | are dragonmarks: a dragonmark is a magical sigil |
| Stage1OriginIdentity.jsx | Free text. Examples only, not a list to pick from. | Type your own. The examples are only examples. |
| Stage1OriginIdentity.jsx | (the Goliath Speed trait, 35 ft, is not available until goliath lands) | (removed) |
| Stage2ClassCalling.jsx | Pick a class first; its registry subclasses will list here. | Pick a class first, and its subclasses will be listed here. |
| Stage2ClassCalling.jsx | 'Couldn't load the fighting-style list — check your connection and refresh.' | 'The fighting styles couldn't be shown. Reload the page to try again.' |
| Stage2ClassCalling.jsx | This choice is recorded in words, not from a fixed list — note it at Review. | There is no list to pick from for this choice. |
| Stage3PastPath.jsx | this stage cannot be saved with the same feat in both slots. | you cannot have the same feat twice. |
| Stage3PastPath.jsx | 'No gold modifier recorded for this theme.' | 'This theme doesn’t change your starting gold.' |
| Stage3PastPath.jsx | No cantrips found for this spell list in the spell catalog. | No cantrips are listed for this spell list yet. |
| Stage3PastPath.jsx | No level-1 spells found for this spell list in the spell catalog. | No level-1 spells are listed for this spell list yet. |
| Stage4AbilitiesSkillsSpells.jsx | Scores are set at creation and editable later in edit mode — finals recompute, and a Constitution change re-runs the hit-point rule. | You can change your scores later; a new Constitution changes your hit points. |
| Stage4AbilitiesSkillsSpells.jsx | The species list served no per-variant ability increase for this variant, so the species base increase is shown instead — a variant's increase is its final increase, never base-plus-a-repeat, and the registry entry is the authority when it serves one. | This variant lists no ability increase of its own, so your species' increase is shown. |
| Stage4AbilitiesSkillsSpells.jsx | exceed{' '} {overCap.length === 1 ? 's' : ''} the level-1 cap of 18. The cap clamps at submit and Review names the clamped ability — nothing is changed silently here. | {overCap.length === 1 ? 'is' : 'are'} over the level-1 limit of 18. A score over 18 is lowered to 18 when your character is created, and Review names it. |
| Stage4AbilitiesSkillsSpells.jsx | Breakdown per ability: base + species bonus (resolved per species and variant) + choice picks + theme +2/+1 = final. No feat line: no origin feat grants an ability-score increase in 2024. | Each score is your base, plus your species, your choices, and your theme's +2/+1. |
| Stage4AbilitiesSkillsSpells.jsx | Class tool notes (not picks — your class grants a choice the registry does not structure): | Also from your class: |
| Stage4AbilitiesSkillsSpells.jsx | Showing the built-in spell list while the server is unreachable — check your connection and refresh to see the full list. A subclass-granted spell may be missing until the server is back. | The full spell list couldn’t be shown, so this one may be short; a spell your subclass grants may be missing. Reload the page to try again. |
| Stage4AbilitiesSkillsSpells.jsx | Showing the last spell list this browser fetched — it may be out of date. Check your connection and refresh. | This spell list may be out of date. Reload the page to try again. |
| Stage4AbilitiesSkillsSpells.jsx | The server served a known-spell count but no spell list, so no spells can be picked here yet. | No spells are listed for this class yet, so none can be chosen here. |
| Stage4AbilitiesSkillsSpells.jsx | The server served a spellbook count but no spell list, so no spells can be picked here yet. | No spells are listed for this class yet, so none can be chosen here. |
| Stage4AbilitiesSkillsSpells.jsx | The server served a prepared-spell count but no spell list, so no spells can be picked here yet. | No spells are listed for this class yet, so none can be chosen here. |
| Stage4AbilitiesSkillsSpells.jsx | Prepared but not in the spellbook — the server refuses these at save. | Prepared but not in your spellbook, so they cannot stay prepared. |
| Stage5GearStory.jsx | check your connection and refresh. Your story text below still saves. | reload the page to try again. What you write below is still kept. |
| Stage5GearStory.jsx | No starting-gold value in {className \|\| classId}'s book. | {className \|\| classId} has no option to take gold instead. |
| Stage5GearStory.jsx | Server-derived at save: the numbers above are computed here for display only, from the same rules. The server recomputes HP, AC, and speed at submit — nothing on this page sends them as authoritative. | These come from your choices so far. |
| Stage5GearStory.jsx | On the gold fork there is no package armor yet, so armor class is shown before armor — buy armor with your gold and the sheet works it out. | If you take gold, armor class is shown without armor until you buy some. |
| Stage5GearStory.jsx (7 fields: age, height, weight, build, eyes, hair, skin) | Optional; you can change it later. | Needed before your character is created; you can change it later. |
| storyStarters.js | 'Starters written for this game, not book text. Pick one, or choose Other to write your own.' | 'Pick one, or choose Other to write your own.' |
| storyStarters.js | 'Suggestions compiled for this game from older sourcebooks, not 2024 book text. Pick one, or choose Other to type your own.' | 'Pick one, or choose Other to type your own.' |
| storyStarters.js | 'Moments written for this game, not book text. Tick any that fit — each one adds a line to your backstory, which you can edit freely.' | 'Tick any that fit — each one adds a line to your backstory, which you can edit freely.' |
| Stage6ReviewCommit.jsx (8 "still needed" lines) | … before committing. | … before you create your character. |
| Stage6ReviewCommit.jsx | <h1 className="h-step">Review &amp; Commit</h1> | <h1 className="h-step">Review</h1> |
| Stage6ReviewCommit.jsx | The last look, with nowhere to hide a mistake. Check every section — each one jumps back to the stage that owns it — then commit once. | The last look, with nowhere to hide a mistake. Check every section — each one takes you back to where you chose it. |
| Stage6ReviewCommit.jsx | {isEdit ? ' Editing changes definition only.' : ' Committing flips this draft to an active character on the roster.'} | {isEdit ? ' Then save your changes.' : ' Then create your character.'} |
| Stage6ReviewCommit.jsx | Editing changes definition only and preserves earned progression (level, XP, inventory, gold) — except the CON-driven hit-point recalculation. | Your level, experience, belongings, and gold stay as they are. Species, class, and subclass cannot be changed. |
| Stage6ReviewCommit.jsx | Still needed before commit: | Still needed: |
| Stage6ReviewCommit.jsx | Everything checks out — ready to commit. | Everything is filled in. |
| Stage6ReviewCommit.jsx | title="Derived numbers" | title="Your numbers" |
| Stage6ReviewCommit.jsx | Armor and shield from the picked package raise armor class at submit — the base above is before armor. | Armor and a shield from your package add to armor class. The number above is without them. |
| Stage6ReviewCommit.jsx | 'worked out by the server at submit (class baseline × theme modifier)' | 'set by your class and theme' |
| Stage6ReviewCommit.jsx | `${goldTotal} GP (class baseline ${goldBaseline} GP × theme modifier)` | `${goldTotal} GP (your class’s ${goldBaseline} GP, adjusted by your theme)` |
| Stage6ReviewCommit.jsx | Edit mode: equipment, gold, and inventory are preserved exactly — nothing here is re-derived. | Your equipment, gold, and belongings stay exactly as they are. |
| Stage6ReviewCommit.jsx | Couldn't commit: {commitError} (Your character is unchanged — fix it and try again.) | That didn't work: {commitError} (Your character is unchanged — fix it and try again.) |
| Stage6ReviewCommit.jsx | {committing ? 'Committing…' : isEdit ? 'Save edits' : 'Commit character'} | {committing ? (isEdit ? 'Saving…' : 'Creating…') : isEdit ? 'Save changes' : 'Create character'} |
| Stage6ReviewCommit.jsx | Commit unlocks once everything above is filled in. | You can finish once everything above is filled in. |
| Stage6ReviewCommit.jsx | This edits character #{characterId ?? '—'} — no second character is created. | These changes apply to this character. |
| Stage6ReviewCommit.jsx | `Commit failed (HTTP ${post.status})` | 'Something went wrong. Please try again.' |
| Stage6ReviewCommit.jsx | 'Commit failed.' | 'Something went wrong.' |
| CreatorNextShell.jsx | <div className="crumbs">Stages 1–6 built</div> | <div className="crumbs">{mode === 'edit' ? 'Editing your character' : 'A new character'}</div> |
| CreatorNextShell.jsx | Couldn't reach the server — showing the saved species list for now. Subclasses and themes need the server; check your connection and refresh. | Some lists couldn't be shown, including subclasses and themes. Reload the page to try again. |
| CreatorNextShell.jsx | (Your input is preserved — try Continue again, or Save and exit.) | (Your choices are kept — try Continue again, or Save and exit.) |
| CreatorNextShell.jsx | step === 5 ? 'Commit character' : 'Continue' | step === 5 ? (mode === 'edit' ? 'Save changes' : 'Create character') : 'Continue' |
| stage1Persistence.js | `Save failed (HTTP ${res.status})` | 'Something went wrong. Please try again.' |
| stage1Validation.js | the standalone Versatile pick is only for registry-human characters — a mixed-ancestry character takes Versatile as a trait pick inside the Mixed Ancestry record instead. | only a human takes this Versatile feat — with Mixed Ancestry, take Versatile as one of your traits instead. |
| stage1Validation.js | the Versatile pick is only available to human characters (2024 Versatile) — | only humans have the Versatile feat — |
| mixedAncestry.js | is not in the species registry yet | is not a species you can choose |
| mixedAncestry.js | is not a 2024 origin feat | is not an origin feat |
| mixedAncestry.js | must be a 2024 origin feat key or name | must be an origin feat |
| speciesService.js | 'Coming after the MVP — NPCs can still be this species.' | 'Not yet open to players' |
| subclassService.js | 'Coming after the MVP — NPCs can still be this subclass.' | 'Not yet open to players' |
| classValidationService.js | 'Coming after the MVP — NPCs can still be this class.' | 'Not yet open to players' |
| speciesAdapter.js | 'Coming after the MVP — NPCs can still be this species.' | 'Not yet open to players' |
| classes.json | "Coming after the MVP — NPCs can still be this subclass." | "Not yet open to players" |
| classes.json | "Coming after the MVP — NPCs can still be this class." | "Not yet open to players" |
| CharacterSheet.jsx | <span style={{ color: '#888' }}>priced by the server</span> | <span style={{ color: '#888' }}>cost shown when you confirm</span> |
| CharacterSheet.jsx | The server also prices these book spells, which this sheet cannot price: {backupCopy.unknownLevels.map(capitalize).join(', ')}. | The cost of these spells is shown when you confirm: {backupCopy.unknownLevels.map(capitalize).join(', ')}. |
| CharacterSheet.jsx | Memorize Spell — bank a Short Rest swap | Memorize Spell — plan a Short Rest swap |
| CharacterSheet.jsx | >Clear bank</button> | >Cancel the plan</button> |
| CharacterSheet.jsx | {memorizeBusy ? 'Banking…' : 'Bank swap for next short rest'} | {memorizeBusy ? 'Planning…' : 'Plan swap for next short rest'} |
| CharacterSheet.jsx | {arcaneBusy ? 'Banking…' : 'Bank recovery for next short rest'} | {arcaneBusy ? 'Planning…' : 'Plan recovery for next short rest'} |
| CharacterSheet.jsx | Banking only stores the pick. The swap applies at your next short rest in play — the DM's short rest heals through hit dice only, and a long rest leaves the bank waiting. | Nothing changes yet. The swap happens at your next Short Rest; a Long Rest leaves your plan waiting. |
| CharacterSheet.jsx | Banking only stores the pick. The slots come back at your next short rest in play, and a long rest leaves the bank waiting while it refreshes the feature. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells. | Nothing changes yet. The slots return at your next Short Rest; a Long Rest leaves your plan waiting and renews the feature. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells. |
| CharacterSheet.jsx | `Banking the swap failed (HTTP ${response.status})` | 'The swap couldn’t be planned. Please try again.' |
| CharacterSheet.jsx | `Banking the swap failed: ${err.message}` | 'The swap couldn’t be planned. Please try again.' |
| CharacterSheet.jsx | `Banking the recovery failed (HTTP ${response.status})` | 'The recovery couldn’t be planned. Please try again.' |
| CharacterSheet.jsx | `Banking the recovery failed: ${err.message}` | 'The recovery couldn’t be planned. Please try again.' |
| CharacterSheet.jsx | 'Banked swap cleared — nothing will change at your next short rest.' : 'No swap was banked.' | 'Planned swap cancelled — nothing will change at your next short rest.' : 'No swap was planned.' |
| CharacterSheet.jsx | 'Banked recovery cleared — nothing will change at your next short rest.' : 'No recovery was banked.' | 'Planned recovery cancelled — nothing will change at your next short rest.' : 'No recovery was planned.' |
| CharacterSheet.jsx | Banked: swap {capitalize | Planned: swap {capitalize |
| CharacterSheet.jsx | Banked: recover slots of levels | Planned: recover slots of levels |
| SessionSetup.jsx | <h2>AI Dungeon Master</h2> | <h2>Dungeon Master</h2> |
| SessionSetup.jsx | <span className="k">AI</span> | <span className="k">DM</span> |
| SessionSetup.jsx | 'Local model (Ollama)' : 'Local AI not available' | 'Ready' : 'Cannot be reached' |
| DMSession.jsx | <h2>AI Dungeon Master</h2> | <h2>Dungeon Master</h2> |
| App.jsx | label: 'AI Dungeon Master', desc: `${PLAY_LOCKED_REASON} | label: 'Dungeon Master', desc: `${PLAY_LOCKED_REASON} |
| App.jsx | label: 'AI Dungeon Master', desc: 'Play through your campaign with an AI DM' | label: 'Dungeon Master', desc: 'Play through your campaign' |
| CampaignsPage.jsx | Written for your character by the local AI | Written for your character |
| RollMathPanel.jsx | >Roll math</span> | >Your rolls</span> |
| PartyBuilder.jsx | Fields with a lock icon are from their NPC profile and cannot be changed. | Fields with a lock are already part of who they are and cannot be changed. |
| PartyBuilder.jsx | Race * {isNpcRecruitment | Species * {isNpcRecruitment |
| Stage1, Stage6 (validator lines) | field-name prefix shown ("mixedAncestry.parents: …") | prefix hidden |
| Stage1OriginIdentity.jsx (new line, edit mode) | — | Your species is settled and cannot be changed. |
| Stage2ClassCalling.jsx (new line, edit mode) | — | Your class and subclass are settled and cannot be changed. |
| creationLockService.js (new refusal) | — | A finished character's {species / class / subclass} cannot be changed. Nothing was saved. |
| creationLockService.js (new refusal) | — | A finished character cannot become unfinished again. Nothing was saved. |
| Stage2ClassCalling.jsx | Couldn't load the cantrip list / subclass list — check your connection and refresh. | … — reload the page to try again. |
| Stage3PastPath.jsx | Couldn't load the theme list — check your connection and refresh. | Couldn't load the theme list — reload the page to try again. |
| Stage4AbilitiesSkillsSpells.jsx | Couldn't load the spell list — check your connection and refresh. | Couldn't load the spell list — reload the page to try again. |
| speciesAdapter, speciesService, subclassService, classValidationService, mixedAncestry.js, classes.json | Coming after the MVP — NPCs can still be this species / class / subclass. | Not yet open to players |
| LevelUpPage.jsx (2 lines) | {names} is/are not available for player characters yet — {note} | {names} — {note} |
| App.jsx (status pill) | model name / "Local AI" | Dungeon Master ready |
| App.jsx (status pill) | AI Offline | Dungeon Master away |
| App.jsx (status pill hover) | Local AI ready (Ollama). DM model: … / server error text | Your Dungeon Master is ready. / Your Dungeon Master cannot be reached. |
| CharacterSheet.jsx (result lines) | Banked: swap … (This replaced your earlier banked swap.) | Planned: swap … (This replaced your earlier planned swap.) |
| CharacterSheet.jsx (result line) | (This replaced your earlier banked recovery.) | (This replaced your earlier planned recovery.) |
| SessionSetup.jsx | Checking AI status… | Looking for your Dungeon Master… |
| SessionSetup.jsx | Keep settings, AI knows your story | Keep settings; your story is remembered |
| SessionSetup.jsx | The AI will create situations and NPCs that embody these themes over time | Situations and people that carry these themes will appear over time |
| PartyBuilder.jsx | Select race... | Select species... |
| PartyBuilder.jsx | Subrace / Select subrace... | Variant / Select a variant... |
| PartyBuilder.jsx | Racial Ability Bonuses | Species Ability Bonuses |
| PartyBuilder.jsx | Racial bonuses will be added automatically. | Species bonuses are added for you. |
| server/config/achievements.js (title) | First Session | First Adventure |

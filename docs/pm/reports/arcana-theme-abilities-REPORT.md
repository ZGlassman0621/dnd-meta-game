# arcana-theme-abilities: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. A character's past is a **theme**, and a theme grants an ability at levels 1, 5, 11 and 17. The 21 older themes had theirs; the ten from Arcana Unleashed had none, because the book gives none. This job adds the forty Muse designed and Zach approved, as homebrew. It also closes a gap: the Organizations box on the creator accepted any group's name, including one not founded yet.

**One thing to know before reading further.** The older themes' abilities are text given to the DM; the engine runs none of them. So "wired where hooks exist" meant connecting the new ones to hooks other features already use (advantage on a roll, casting without a slot, resistance, hit points).

## Verdict

**BUILT + GREEN** on the builder's run: `npm test`, 357 of 357 files, 32,685 assertions, 0 failed. Zach's `npm test` is the gate and has not been run.

- Start commit `3b15fb6`, version 1.0.314. Branch `phase-4-hybrid-combat` in `D:\DnD Meta Game\dnd-meta-game`, pulled first and already up to date. New version **1.0.315**. No migration.
- The work is commit `e7c4333a935dce511607e1f9de2294db08d1202e`. This report is the commit after it.

## What was built, in play

### The forty abilities

Each is on the character from its level, shown to the player, and given to the DM. A character who took one of these themes before today is granted the levels they have already passed, the next time the server starts.

How much the engine does with them:

| | Count | Meaning |
|---|---|---|
| Engine runs it | 15 | Advantage takes the right die, spells are cast and counted, damage is halved or stopped, hit points change. For advantage, the DM still decides when the moment applies |
| Engine runs part | 10 | The rest is listed below and told to the DM as not run |
| DM judges it | 15 | Mostly knowledge and social abilities with no number to run |

What the engine does:

- **Advantage** on the matching check: Counterfeit Eye, Salon Manners, Grave Manners, Storm Sense, Wayfinder, Stagecraft, Truth Sense, Sheltered.
- **Spells without a slot**, once a Long Rest: Contact Other Plane, Speak with Dead, Feather Fall, Call Lightning, Misty Step, Plane Shift, Major Image, Augury, Locate Creature, Shield of Faith, Leomund's Tiny Hut, Mass Cure Wounds. At will: Gentle Repose, See Invisibility. They appear on the sheet under **Magic of your past and feats**.
- **Damage:** Psychic resistance (level 1) then immunity (17); Lightning resistance (5) then immunity (17).
- **Hit points:** the familiar gains the character's level; Warped Flesh gives temporary hit points below half; The Show Must Go On holds them at 1 and, in a fight, makes them Invisible until the end of their next turn.

### Gaps: registered, not run

The DM is told each of these is not run by the system, and never to say it was.

| Ability | What is not run |
|---|---|
| Star-Touched | The true dreams are the DM's to tell |
| Warped Flesh | Advantage on the next attack |
| Corpse Speaker's Ear | The extra question |
| Necrodemic's Respect | Undead holding back |
| Living Conductor | The extra 2d6 |
| Resilient Bond | Familiar Evasion and saving throws; half cost and time to resummon |
| Two Bodies, One Will | The swap, and counting the use |
| Anchor Step | The save against being teleported |
| Gatemaker's Key | Which circles are known; way stations |
| Misdirection | Disadvantage on the attack, and spending the Reaction |
| Grand Illusionist's Trick | The one touch an illusion withstands |
| Truth Twice | The reroll, counting the use, and the false scrying scene |
| Aegis Training | +1 AC for allies against ranged attacks |
| Sanctuary Keeper | Not being tracked that night |
| Andarin's Mantle | The Wisdom save at the threshold |
| Burned Name, The Ninth Page, Untouchable Guest | Counting the use |

### Organizations box

Text naming one of the nine before it was founded is refused with: *"No one has heard of the Ninth Quill. Leave it out of your organizations, or describe your group another way."* The creator says it under the box and again on Review; the server refuses it on every save of the box from the creator and the sheet. Nothing typed is cut or changed. At −360 the three ancient groups are accepted and the other six refused; at 1501 all nine are accepted. A finished character keeps what they already have.

## Tests

`tests/arcana-theme-abilities.test.js` (new, 278 assertions): the forty names per theme and level; player text free of game words; each theme's ability at creation and at 5, 11 and 17, and written down when level 5 is taken; the grant to existing characters; the free casts, damage, familiar, Warped Flesh and The Show Must Go On; the organization refusal and acceptance on the function, the server and the real creator page (run in a simulated browser).

**Deeper pass.** The server's organization check, the name matching, the grant to existing characters, the theme resistance, the free casts and the turn clock that ends the Invisibility were each broken on purpose; the new suite failed every time.

Other checks: 621 named imports resolve; lint counts in the changed files match the start commit; the client builds; `local.db` had the same SHA-256 (`3417b5bd…3b5a`) before and after every suite run. No paid model calls.

The first full run had one failure, mine: an older test reads the exact source of a line I had added to. The new property was moved earlier in that line, and the second full run was clean.

Three older tests stated that the ten themes have no abilities (`arcana-backgrounds`, `integration`, `creator-test-notes-1-client`). Each now expects four.

## Cost

No money spent.

## Not done, still open

- **No look in a real browser, and no live-model check.** Whether the DM actually adds the advantage or casts with `Free="true"` in play is unproven.
- Campaign import was not checked for the organization rule.
- Companions are given a theme by their class with no regard to the year. Out of scope here; noticed while reading.
- Out of scope per the brief: items and creatures; recorded engine gaps.

## Decisions made (reversible, for veto)

1. Player text was rewritten from the proposal's shorthand into in-world sentences. "DM-supplied from record" and the like are now instructions to the DM only.
2. "Once per campaign arc per subject" reads "Once for each of them in a chapter of your life".
3. Spells from a theme need a casting ability the proposal did not name: Intelligence for Cosmic Dawn, Covenant and Storm; Wisdom for Horizon, Seer and Sheltering Hands; Charisma for the Circus.
4. A once-a-Long-Rest spell behaves like a feat's: a caster with slots spends a slot unless the DM marks the cast as the free one.
5. Warped Flesh fires on the first damage that leaves them below half while unused, including when they were already below.
6. The organization names match in any capitalisation, with or without "the".

## Needs Zach's decision

**Eye of the Storm makes Living Conductor useless.** Living Conductor (level 11) triggers when you *take* Lightning damage. Eye of the Storm (level 17) makes you immune, so from 17 you never take any. Built exactly as approved. One fix would be to reword level 11 to "when Lightning damage strikes you, even if you take none".

## How to verify on :5173

1. Make a character with **Seer Apprentice** in a campaign at 1501 DR. The sheet shows Omen Reader, and Augury under Magic of your past and feats.
2. In a −360 campaign, on Gear & Story, type "the Ninth Quill" into Organizations. The message appears under the box. "the Horizon Weavers" is accepted.

## Files

| File | Bytes | SHA-256 |
|---|---|---|
| `CLAUDE.md` | 100003 | `98fa80d518783788922e00506c229c824fd9118e7561b0bfa7531111a8553739` |
| `client/package-lock.json` | 57499 | `421f47c22a0c0c9885452cb0324883acb71e6aa357e8edc7f23cbd7705aca281` |
| `client/package.json` | 427 | `1d5a9b55867c299e3146f88238eaca8d7736b8e8c19428e5e7f37dce1c313083` |
| `client/src/components/FeatMagic.jsx` | 2883 | `8bfa26ce09a9a9790e78ea98c2d23b031ec0e29618779b6026fdc603d26fd7f4` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | 28331 | `7c60a31eb903e784709e3da2d9872abff4756fb93059a2e72ed4d413bc14c100` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | 58366 | `e86839a764bcf05e75712fae9585f4144a4457dd9484d1c79e728b8d9a20b338` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | 63443 | `b494f13e6cb9b8aaa55f5c1a64e73aee4d3947574a641e66b2eed78598096ba8` |
| `client/src/data/realmsOrganizations.js` | 2905 | `b1129775dbf8c9b4712c5dafdbbc6c7d09ccd8f02dbeb518f0d1374e663324fb` |
| `package-lock.json` | 124787 | `39b4e6d18c105e95ac76275d8e245ea411413f26f268bc0d865273a50f06af23` |
| `package.json` | 1912 | `bc760a7c74ae7119d55698fe9651178ad81a80a720a2a86df87f605896174784` |
| `server/data/arcanaThemes.js` | 14243 | `fcd0b1b290af076019ce45a471fad0c66f77f34cf539b8e876190dd0d3c50d24` |
| `server/data/themes.js` | 98570 | `c586766577e816fa677b5b2f40806e18d59fba89b18d2546d71473f844981e05` |
| `server/routes/character.js` | 488211 | `84669a15230845ba926a8d1e6bd8f610faf00e8f3b7339ce56cc257b0e92a068` |
| `server/services/characterHpService.js` | 29510 | `ee5fc4235e7ad91cd9d2b681640962ee5d77ffb0e69209fb44b862fae04fe908` |
| `server/services/combatLoopService.js` | 38344 | `e4836dbea39be276005dcefa0a80324105ae460c4e2ec5568a86bd287e0d4540` |
| `server/services/combatTurnService.js` | 15899 | `9b3ee2956d292a0632cb80fd0a5432eff539f94046e794d49a28a1e8c1768c12` |
| `server/services/dmPromptBuilder.js` | 229874 | `dc07fbb287eb46c458f5f25eb3dd3b549ac5e17b1bc1065f2619be8ece7cbaa0` |
| `server/services/magicFeatService.js` | 86955 | `a26597422f680b653778b8d7e3b527825d710290e81adfc0f3e328ccb3cd1d16` |
| `server/services/originPlaceService.js` | 5729 | `9f805f3c686471ebc8ad02f4ff1d90a0c718bab6e6777113f57343f127ace8d4` |
| `server/services/progressionSeedService.js` | 11597 | `55456f170f5bdaae912ddd3302eff838c96199f313b38d17c6de90d53fece91f` |
| `server/services/resistanceService.js` | 39016 | `b91d284891b380d1c90e72cdb6bc1d7de26f0df55aeaee1612ff9e8f620f24a4` |
| `server/services/tableVoice.js` | 14614 | `45627979ee4c15c980dd02fb60d0b612807721a00a3d76306fb8714b913879e0` |
| `tests/arcana-backgrounds.test.js` | 25561 | `e49a837a3eb2a40dcef1f4d2c089bf517046c5f7fa3d18b0c6ff28a6fceb3c8e` |
| `tests/creator-test-notes-1-client.test.js` | 21727 | `1a7c786481779acc7a02ad7b7084849f1bb3d19738441340cae9b8878658096d` |
| `tests/integration.test.js` | 154872 | `06c1328cc5317e0312369f8acd35c575f265e22c83d00c084e4460cc1b4d0b79` |
| `docs/pm/arcana-theme-abilities/BRIEF.md` | 1916 | `1c0482fb956630d2329a7d476ce11db2a544a7208249b2a4474e5f8f7e65d89a` |
| `docs/pm/arcana-theme-abilities/arcana-theme-abilities-proposal-2026-12-27.md` | 5007 | `3c151b8a21502af4c7c79a7ec6bb0b0c9032644e03ad7d5954a3c01082545b7c` |
| `server/data/arcanaThemeAbilities.js` | 15559 | `d91044c21e59a8682d29fe4ad0f3e825cc0eba1824310be29e34b4d9ec54843a` |
| `server/services/themeAbilityService.js` | 8744 | `d6fa2d6a8bc33f8b52185fd84815c84404e6cc73126293d19166e9a92ec3609f` |
| `tests/arcana-theme-abilities.test.js` | 17330 | `d04ccbb6d644a472e09aca6b941bb26abe6d6b20172e371f0146b45c1d2b068a` |

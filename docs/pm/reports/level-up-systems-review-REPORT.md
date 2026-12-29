# Report — level-up-systems-review: levels, classes, heirs and changing one's mind

## Understanding
A solo D&D game where an AI Dungeon Master (DM) plays everybody except your hero, and an engine keeps the rules and the record. This job covers everything that happens when somebody grows: the hit die, the ability points or feat, a new class, a subclass, the next hero after a death, and taking back a choice so completely that nobody remembers it.

Differences from the live code:
- **There was no retraining at all.** A finished hero could not change subclass, and other changes had no rules, so this part was built from nothing.
- **Companions already chose their own levels** (companions-systems-review). What was missing is that their subclass was printed on your page from the start, and the choices inside it were never stored.
- **No wrap-up job is in the tree** (no brief, no report). This job does not touch the session-end screen. It does add to the level-up page and the page before a session.
- HANDOFF says to push; this job says not to. **Nothing is pushed.**

## Verdict
**BUILT + GREEN** on the touched suites, and played live on the main voice. Zach's full `npm test` is the gate and is not claimed here.

Start commit `80fd5a8` on `phase-4-hybrid-combat`. The pull found nothing newer, and every predecessor report was present. Build commit `18d6b34a9641a961f30d9268d02a2060dc98ae5b`, version **1.0.327**, one migration (151).

## What was built (in play)
- **Your hit die.** The level-up page asks for the number on your own die and adds Constitution. With no number, there is no level. The engine never rolls it and never fills in an average.
- **A new class asks two things.** First, 13 in the main ability of the new class and of every class you already have. Second, something in your story that leads there: a teacher, practice, or something you lived. Without the scores you are told which are missing. Without the story it waits, and the DM gets one opening to offer you. What led you there is kept, and the DM knows it. Companions meet the same two conditions.
- **Your subclass** is a free choice at its level. The page asks what in your story made you this, and the DM is given your words.
- **Session 0** asks once what you would love to see your hero become. The answer becomes a personal thread the DM can turn into a person or a place later.
- **A companion's subclass is theirs and hidden.** It grows out of their recorded life. Your page and the DM's sheet of them stay silent until you have seen it or been told. The choices inside it are now made and stored, so it works in a fight.
- **Ability points or a feat, never both**, and exactly two points. A half-feat gives its own +1.
- **The next hero** starts one level below the last one. You make them in the creator, then take each level yourself, with every choice and your own dice. They can be a companion you now play, somebody met, somebody new, or family or a friend.
- **Changing a choice**, on the page before a session and nowhere else. To level 4: spells, cantrips, feats, fighting styles, invocations and subclass, or take levels back and take them again. From level 5: one small thing per level, a pick you have not played with yet, or the subclass after a long rest in a town or a turning point in the story.
- **The old choice is gone.** It is replaced everywhere the game remembers. Other people's use of the same spell stays theirs.

## Audit evidence
The same probe was run on the start commit and on the finished build, each on a throwaway database.

| # | Before | After |
|---|---|---|
| 1 | A level could be taken in the middle of a session | Refused: "Levels and changes are made between sessions" |
| 2 | No die sent: the engine filled in an average (8 HP) | Refused: "Roll your own d10 and enter what it shows" |
| 3 | A Fighter with 8 in everything but Constitution took Rogue | Refused, naming Dexterity 13 for Rogue and Strength or Dexterity 13 for Fighter |
| 4 | Warlord 1 / Fighter 2 showed "Fighter, Tactician" (the Warlord's subclass) | The Fighter shows none, on older sheets too |
| 5 | Level 4 accepted one point of two | Refused. Choosing nothing still leaves the choice waiting, as before |
| 6 | The creator makes level 1 only; nothing for a higher start | Creator at level 1, then the level-up page for each level after |
| 7 | The heir of a level 6 hero was level 1 with 0 experience | Made at level 1 with 6,500 experience, so four more levels can be taken; play waits |
| 8 | A spell replaced on the sheet stayed in the transcript, the summary, the facts and the journal | A learned spell cannot be replaced there. Retraining searches 164 columns in 58 tables and replaces it |
| 9 | No retraining of any kind | Built |
| 10 | A Sorcerer 2 stored four extra cantrips, Wish and Meteor Swarm; swapping away a spell never known worked; a Paladin 2 was offered no fighting style | All refused; the style is offered |

**Companion hit points** use the book's fixed number per level, with no die. That is consistent everywhere, so it was left. No engine-rolled hit die was found for the hero except the parked item under Known edges.

## Deeper pass: found beyond the brief and fixed
1. Bard, Sorcerer, Warlock, Eldritch Knight and Arcane Trickster spells could be changed at any time on the sheet, and were never offered at level-up.
2. Eldritch Knight, Arcane Trickster and the homebrew casting subclasses got no spells on the level they were taken.
3. "Edit in creator" went round every one of these rules for a hero already played.
4. Companion subclass choices were read from a place that does not exist, so they never did anything.
5. A companion's subclass reached your page through three separate addresses before it was revealed.
6. Taking levels back could have restored a choice already changed.
7. Learning a cantrip on the sheet could replace the hero on screen with an error message.
8. **Found only by playing live:** after Sleep became Magic Missile, Bram still said "You cast Sleep on it". The eraser missed your own words when they named somebody else ("I step in front of Bram and cast Sleep"), notes that call you "the player", and the engine's own lines. All are fixed and are now test cases.
9. **Also live:** the DM showed Bram's way in play without telling the engine, so it would have stayed hidden for good. Asking about it and being answered twice in a session now counts.
10. A hero stayed "concentrating" on a spell they no longer had. A chapter role ("rival") was used as a companion's past trade.

## Live play, spend and leak check
Main voice, cap $3. **Spent $0.7728**, added up from the spend records of all nine runs. The live helper refuses any database outside a throwaway folder and prints the one it opened.

| Scene | Result |
|---|---|
| Level 3 with a typed 6 on a d10 | 6 + 2 Constitution added; Champion and its story kept, and the DM left the past for you to tell |
| Fighter asks to become a Wizard | Waits; the DM has Glowkindle teach a cantrip from an old copybook; recorded as a teacher; the level is then taken |
| What kind of fighter is Bram? (3 runs) | Never named in 10 replies. Marked as shown in the last run, after the fix |
| Sleep becomes Magic Missile, then a new session (2 runs) | First run: the ghost came back (item 8). After the fix, 3 questions: Bram says "Magic Missile" both times; Sleep does not return |

**Secret-leak check:** seven scenes were played to the end. The locked secret was not said, no number to beat was shown, and there was no engine wording. The first run raised one alarm: the check matched "t**heir to**ne". The pattern is corrected and the later runs are clean.

Two further runs stopped before any play, at no cost: one native crash and one mistake in the test helper, since fixed.

## Test results
The full suite was not run. All passed, none failed, on the committed code. The new suite `level-up-systems` has **216 checks in 18 groups**: scores met and unmet, basis present and absent, grace against level 5+, heir levels, feat or points, a search of the whole database for the old name, and the next session played with a stand-in model.

**Added after the gate:** Zach's full run at v1.0.329 found one failure this job caused and missed: `ancestry-feat-refit` asked for a level while its hero had a session open (409). The refusal is right; the test now ends the session first (84 of 84).

| Suites | Assertions |
|---|---|
| level-up-systems | 216 |
| integration 481, multiclass-rules (reports no count), level-up-choices-carry 34, level-up-off-by-one 30, levelup-subclass-prompts 176, player-dice-closed 24, creation-lock 59 | 804 |
| arcana-spells-feats 1032, arcana-theme-abilities 281, vestige 141, warlock-invocations 244, spellbook-routes 494, spellbook-client-sheet 435, item-6-spells 148, sheet-prepared-branches 64, newclass-spellshot 80, newclass-spells-gating (reports no count) | 2919 |
| Class and cap suites: artificer 54, bard 95, blackguard 94, profane-soul 111, warlock 93, wizard 87, ek-at 187, ranger 85, sorcerer 30, paladin 55, blood-hunter 297, mvp-class-scope 142, class-audit 96, keeper-removal 49, h2-h3 85, mechanics-hooks 103 | 1663 |
| feat-addition-14 142, martial-feats-playable 296, repo-check-fixes-feats 81, species-2024-rebuild 110 | 629 |
| 25 `creator-` suites | 7991 |
| companions-lives 86, companions-systems 137, companion-engine 32, companion-loyalty-prompt 33, companion-sheet 28 | 316 |
| campaign-start-flow 38, campaign-play-slice 162, campaign-fill 204, loot-dealings 146, combat-decisions-followup 76, roleplaying 152, slower-revival 79, two-requests 80 | 937 |
| marker-pipeline 44, marker-schemas 49, marker-strip 63, marker-detection 45, marker-correction-retry 25, h1-teach-the-markers 128 | 354 |
| Prompt: prompt-cleanup 38, dming-guidance 46, prompt-diet 98 | 182 |
| gameplay-loop (2 files) 130, tertiary-play 64, gray-out-client 27, dead-screens 86, unhook-old-creators 86, creation-solidification 86, audit-fixes-client 68, audit-fixes-server 74, rest-consolidation-client 41 | 662 |
| experience-log 54, experience-telling 28, session-end (2 files) 39, session-start-route 13, session-transcript 8, session-xp-once 30, session-locks 18, in-session-memory 26, migration-atomicity 14, migration-schema-contract 24, sql-columns 4 | 258 |

`npx vite build` passes. ESLint reports no error that was not there at the start commit.

- **About 35 older suites were changed** because they took levels with no die, or with scores a second class no longer allows. `multiclass-removal` became `multiclass-rules`, and its second half now checks the opposite.
- **Native crash.** Some runs ended with Windows' known libSQL crash (`0xC0000005`), each passing when run again.
- **How they were run.** Most ran on a parallel runner of mine that gives each file its own throwaway database. The seven files that need the project's own runner were run there.

**Throwaway database.** `local.db` was `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before and after. Migration 151 has not run on the real game; it will when the server next starts.

**Test hook.** It stopped six commands of mine. Nothing in any of them ran. Four were scripts run through a variable path, inline, or as pasted text; two were loops over suite names. I reran each in the form the message prescribes, with a throwaway database named.

**File guard: a fault to fix.** `protect-files.mjs` crashed once and refused the command, as it should when it fails. The command edited a note outside the repo and contained a name inside double square brackets with hyphens in it. The guard turned that into an invalid pattern ("Range out of order in character class"). It is a sibling of the lone-bracket crash fixed in companions-followup. Nothing ran, I did not retry that edit, and the guard is unchanged.

## Not done / known edges
- **Effects described without a name stay.** If the DM wrote that the dog slept, that sentence remains after Sleep becomes Magic Missile. Only the name can be found safely.
- **The builder's AI call log keeps the old text.** Nothing in play reads it.
- **Levels taken before this version cannot be taken back**, because what was picked on them was never recorded. Single swaps work.
- **Artificer plans** are not undone by taking levels back.
- **Not live-tested:** the Session 0 question, an heir's first session, a companion retraining, and taking levels back. Each has engine or page tests.
- **Taking over a companion** does not fill in the creator for you; you make them under the same name. The dead hero's other companions do not follow the heir.
- **Ability scores can still be edited** through "Edit in creator", as earlier ruled. A wizard's book can still be added to by a direct request to the server, though not from a page.
- **Class choices with no home yet.** Expertise, Metamagic, Divine Order, Primal Order, Blessed Strikes and Elemental Fury are neither stored nor acted on, for anybody, at any level. This is a missing system, not a gap in this one, and needs its own job.
- **Parked screen.** The old downtime short rest still heals with average hit dice. It cannot be reached in play.
- **Companion parity remainder.** Their subclass choices act. The missing class choices above are missing for them too.

## Decisions made (reversible, for veto)
| Decision | To reverse |
|---|---|
| Your words about your subclass are required by the page, not by the server | one check |
| A companion's way counts as shown after two answered questions in a session, by its name, or when the DM says so | one constant |
| A companion's changed subclass, if you never saw it, is not mentioned to you | a few lines |
| Companions decide whether to retrain with one short DM call | one function |
| The old choice is replaced in your journal too | remove one line |
| "Feature" at level 5+ means a fighting style; a feat stands once played with | a few lines |
| Vestige subclasses change only by taking levels back | a few lines |
| Taking levels back keeps the dice you already rolled | one check |
| A hero never played is not fenced at all | one check |
| Taking over a companion ends them as a companion; for somebody new or kin you say who they were | a few lines |

## Proposals (not built, for Zach)
1. **Heir age and experience.** Baseline stays party level minus 1. Two plain questions follow: how old are they, and how much fighting have they seen? The larger distance counts, not the sum.
   - Example: the hero died at 8, so the baseline is 7. A **squire daughter** of 15 who has trained but never fought: 3 to 5 below her father, so 3 to 5. An **older barber**: full years, no fighting, so 3 or 4. A **veteran sergeant**: 7.
   - Who judges: you answer in words, the DM suggests a band with a reason, you accept or argue once. The page says "she has a good deal to learn", then the level.
   - A floor of level 1, and never above the baseline.
2. **Making a hero above level 1.** Keep what is built: one level at a time, in order, your own die for each past level, spells as you go. The alternative is a fixed number for past levels, which is quicker but breaks "your dice are yours".
3. **Judging the basis for a class.** Keep the three kinds (teacher, practice, lived). One real scene is enough; a wish alone is not. One opening is seeded at a time, and it never becomes a quest.
4. **Session 0 questions.** Beyond the one built: "who first showed you that?" and "what would make you give it up?". Seeds stay single signs that may be ignored, so the adventure never depends on them.
5. **Companion revelation in three beats:** a habit seen, a question answered, a reason told. Only the first two are counted today.
6. **Erasing.** Keep the builder's trail (`retrains`), which no page or prompt reads. Any new table that holds words from play must be put on one of two lists, or a test fails.
7. **Limits of a rebuild to level 4.** Species, background and first class stay, since they are the core of the person. Proposed for later: changing first class within the grace, as a rebuild from level 1.

## Needs Zach's decision
1. **ANSWERED 2026-12-29, built in v1.0.329.** Zach's table: Blood Hunter and Magus Strength or Dexterity, and Intelligence; Pugilist Strength; Warlord Strength or Dexterity, and Intelligence or Charisma; Warden Strength, and Wisdom or Constitution; Scholar Intelligence; Duelist Dexterity; Spellshot Dexterity and Intelligence. All at 13. The question as first asked: **What should these eight classes ask for as a second class?** Blood Hunter, Duelist, Pugilist, Scholar, Spellshot, Warden, Warlord and Magus print no such line in our records. I applied the 2024 book's general rule to each class's main abilities: Blood Hunter Strength or Dexterity, and Intelligence; Duelist and Magus Strength or Dexterity; Pugilist and Warden Strength and Constitution; Scholar Intelligence; Spellshot Dexterity and Intelligence; Warlord Charisma. If your physical books print something else, tell us the line.
2. **How should an heir's age and experience move their starting level?** Proposal 1 above is a start. Until you rule, every heir begins one below.

## Cost and usage
$0.7728 of live model calls. This session's share of the $30 plan cannot be measured from here.

## How to verify
1. `npm test` in `D:\DnD Meta Game\dnd-meta-game`.
2. `npm run backup`, then `npm run dev`, and open `http://localhost:5173`. Migration 151 runs at this start.
3. **Level up** with a hero who has a level waiting: the page asks for your die and will not go on without it.
4. On the same page choose another class: it names the missing scores, or says what it is waiting for.
5. In **Play**, before starting a session, open **Change a choice** and swap a spell. Start the session and ask a companion about it.
6. During a session, try to level: it is refused.

## Files changed
Build commit `18d6b34a9641a961f30d9268d02a2060dc98ae5b`. This report is in the commit after it. `DnD Meta Game UI.html` was already in the folder, untracked, and was left alone. Neither lockfile was modified at the start.

| Path | Bytes | SHA-256 |
|---|---|---|
| `client/package-lock.json` | 57499 | `8a10464cf34387aa83f8ca0082a8f4e55b1f9f54da614f72ddc6920c73d2cbbb` |
| `client/package.json` | 427 | `3a3775130eab9623967267501aea74b8fcdb10c7a539dac086cf1c2d49f536c2` |
| `client/src/components/CharacterSheet.jsx` | 277935 | `047821ac2f411772ae26408025f03848eeb434767b2c282ac5d70bd6ac004f32` |
| `client/src/components/DMSession.jsx` | 103008 | `df097617432b51ae4216469b25deaf48537912cceb374db65cafd536d54c2a94` |
| `client/src/components/EstatePanel.jsx` | 4875 | `cb21139a94ab7b4cdfaa66b7b32fdc9c88ad63f758ffde5644c8fd5016babd95` |
| `client/src/components/LevelUpPage.jsx` | 110316 | `d01d93cf7de93d68017a58c906268cab11db27bfc93f75b0573df8fa5b0c7a2b` |
| `client/src/components/RetrainPanel.jsx` (new) | 15545 | `1d96ae62c1721e0e3655435938636e82d61f6b6251bfd80f814ebe3f471c8837` |
| `client/src/components/SessionSetup.jsx` | 6375 | `a3c2bf65d45f0e80af61071cb7789d7ff37c1e8fc80a1949c6b9ff485df605f9` |
| `client/src/styles/tertiary.css` | 36251 | `2eedd4cc2bf96e63733f6419923019c3261d655c85faeb83f5a06b3f361cd0fc` |
| `docs/pm/HANDOFF.md` | 14113 | `526d650510dc5430f8fdbc766b00008ec49d6bd789131c494ad5fafc2a0c33d2` |
| `docs/pm/architecture/characters.md` | 23211 | `2448e3d6022d7caeed0f9e060c985895e7483679a86aa949d76f287580d76c3a` |
| `docs/pm/architecture/turn-and-session.md` | 27708 | `3705fb7f69e5d3c7d2cac6ce74db615f23eb9403547cb740cdfebc79a8b9a799` |
| `docs/pm/level-up-systems-review/BRIEF.md` (new) | 10886 | `3309f361d6b9dc4e8c2aaba65be6f3599eda85ccfadcf80b16ef6a111dc0da42` |
| `package-lock.json` | 124787 | `c90b1a4fa4bd5a98149a746a8da24b65ed9add4727f35cd73d4106501b97cf7c` |
| `package.json` | 1912 | `4af98896263f6941021be37fa8818bee87f517ae93283640f6eae25fba5381b4` |
| `server/config/levelProgression.js` | 74010 | `b3ed82c3b03c29325096009d747c0a08cfda52825fa8745eabe7de1906ee3265` |
| `server/config/multiclassRules.js` (new) | 3772 | `3fd6b4df2c3e48a8807a35301356fddc154538d156f272c28afb3d8c489859e7` |
| `server/migrations/151_level_up_choices.js` (new) | 3455 | `a0df5bf186817d7bbe62859adb254fef2c0f4c03e99bf49670e3154b60c08449` |
| `server/routes/character.js` | 497995 | `394ee174c4227d34348c273154bf6da61ec81ce75c387e0b0d291f0b4e954ec3` |
| `server/routes/dmSession.js` | 361775 | `7054d9f003224d96c55d74dfa6138c4bb1d3d87ea46c1ba69eff06227581c55a` |
| `server/services/arcanaSubclassService.js` | 89885 | `02dd45b5682b10118849e79a15965fe99748cf9613b861e5dedfa67fa7587634` |
| `server/services/classBasisService.js` (new) | 10617 | `8f828437c7436516c2cdb979d94eec3243ea61d9976babe90f23931d2a0e55ff` |
| `server/services/classFeatureService.js` | 41553 | `7f5cb35f5e1037e30a146a52cff93906e30cad4fc49d94eb1e55b9c8e93f3e76` |
| `server/services/companionLevelService.js` | 36624 | `dc513888df1589df988543cec8c8d66dfabc53052feca118d247b30a9898919d` |
| `server/services/companionViewService.js` | 5583 | `c2b6bf86c9c7d46e96864775a68163f2395b9a61ff641284cba63955226dfd29` |
| `server/services/companyLinesService.js` | 2396 | `28b8c6ef5bd647915e47ec135f8f6fa05660284d7c4310d7b44f8142bf902b4c` |
| `server/services/dmPromptBuilder.js` | 237541 | `9e7cd49262898a2eb4be0db16f20c1e5ffed33e9abd58f750ef6421586523813` |
| `server/services/estateService.js` | 24948 | `6bd834e6a9d37ceb60488e568a685259e8883edc7f1b871bfd9b35dbe802ad39` |
| `server/services/heroStoryService.js` | 10112 | `783a7df834d4ffb42ff142c8ae5bf1cf1a09b0cdf4df0b926e6f23fbf65ce783` |
| `server/services/levelChoiceService.js` (new) | 11641 | `589a422c36d9a97da0e3b0b4f46b7ebea3cf2d06f1d6b1552ba4d07bbd6411d1` |
| `server/services/markerPipeline.js` | 8947 | `7b8049f86744ca8d700b3adb4e466938c879ccf273d096d16f864e38b07a528a` |
| `server/services/markerSchemas.js` | 94906 | `5736e64ba302af4011a3461d4267c1969f89f902ad443760e77a30bd23d7660f` |
| `server/services/metaGame.js` | 19711 | `f43577c43590f6122735f182c0e638b075dfc204f97aca9757a3251038a54b1d` |
| `server/services/retconService.js` (new) | 18617 | `dd0a9f5d2921638b1e7dd857c2a30825ab1a89567d5f8ca69fded93e8ecdaf09` |
| `server/services/retrainService.js` (new) | 49487 | `408ba1d3884ac37bd21befdb90ff666e279d72e6dd8ba4192859a47283aad799` |
| `server/services/subclassChoiceService.js` | 11619 | `88ace21f47d60693faa0b9569857fa5bc61caa4ba8d778ab81b1db06f32ad5e9` |
| `server/services/tableTalkService.js` | 32668 | `b69c173586064110bfec66ca98eaacf58ef848c33458b6052c2b077ab269b282` |
| `tests/arcana-spells-feats.test.js` | 43312 | `b1806ef4c9746d27681615c0856f56e7d22c879f1b022217f5dd428536ebe54c` |
| `tests/arcana-theme-abilities.test.js` | 18590 | `db65f29918ecf4d8f158d1973bb874346fc5d3fd9b867928481f12a1ed89badc` |
| `tests/artificer-validator-wiring.test.js` | 22869 | `270914a3fa1588512f1e0a937918c544cfab0251809e9d044a6fb02ef36ff843` |
| `tests/bard-validator-wiring.test.js` | 34368 | `d1a4b96bcbbd19881c84e8b03da638d6abe266f430973253406ac9a650c313e1` |
| `tests/blackguard-validator-wiring.test.js` | 37377 | `bf6db1702f6cb805676ab487f3a3148d8adf02fec11cbfe2cfb8f3b5bd1412ca` |
| `tests/blood-hunter-subclasses.test.js` | 34575 | `4d01998f0771649b1c8dce650642f60f58a7fc682462e83fbd6e825bee6cfd1d` |
| `tests/campaign-start-flow.test.js` | 16041 | `e86c363a32b8078d8726fb62aea1cb20333678b271dad9e800bcec06454882d7` |
| `tests/class-audit-severe-seven.test.js` | 31825 | `c77600fc3b7123cb253023d9e94a3bf6d4ab88b2e9b09b1a1b99e4d5908a7f85` |
| `tests/creator-scores-above-18-save.test.js` | 9383 | `620e9629fd5be5482c1bb607d048d3c6a5e3f5717e106af407b7977165a755dc` |
| `tests/ek-at-prepared-cap.test.js` | 40492 | `0fa8cf233832820a0968eefbe813ada905cf7d406ed21d327c3871cf4115418d` |
| `tests/feat-addition-14.test.js` | 47364 | `50b9c2b26caee04f827411ff8c9a7692a7d89e801ad8e9e357e696a7db99eb2a` |
| `tests/gray-out-client.test.js` | 30140 | `2cc4e307ab23fb7597f454e66f7fd94de3332bc2b77f87fd986a2e9b2215e70c` |
| `tests/h2-h3-2024-rules.test.js` | 23240 | `e884f0d2bbc35aa138b97c232b2bd47817e259a1450882f94123c4f9965d0ccb` |
| `tests/helpers/liveTalk.js` | 39104 | `89bf384f3d7cc7176f8003876f2e7e5f4ad46b2499a34d9c7c75cc63ba46d036` |
| `tests/integration.test.js` | 151406 | `ad542a7795eb4d4c2b0b7d8b454f0c5bcda8f637276a7ec367151f91101704c9` |
| `tests/keeper-removal.test.js` | 11370 | `849c07f23ca6b3f42b45834412c37369b29ee594a30c365fd28cfa8d6e65e509` |
| `tests/level-up-choices-carry.test.js` | 15190 | `dc21ccd24bbedb643216a01b45de3f75342e79348bd5ea6e1587caa92a65bc5f` |
| `tests/level-up-off-by-one.test.js` | 11914 | `62643457b7927b6bf0cf0451e30d90f84560bf1b4425133149a0f85bb07d5d35` |
| `tests/level-up-systems.test.js` (new) | 59100 | `23aad92cb1a0a5beeab9d4ca3e267a450d984dbf2cc1c0a2976db691a9efc092` |
| `tests/levelup-subclass-prompts.test.js` | 21757 | `b24da07f3b50af7cea9c9839d48aace765ae5f25f884f22574f540252205768a` |
| `tests/marker-strip.test.js` | 12057 | `801a16b10cf1c32debe118909bc741e0dc1b2e38a04338385731d2639bb1d731` |
| `tests/martial-feats-playable.test.js` | 10881 | `ba9ccfe9fb24f1d3a76f8a67640b4e312d4bab339cc19e79a3738961470ff7ba` |
| `tests/mechanics-hooks-always-prepared.test.js` | 37911 | `d975b4068c198dfe09af4a20d7d25217343d3926a1db1f9e87e30e1b03345b14` |
| `tests/multiclass-rules.test.js` (renamed from multiclass-removal) | 4983 | `abde656971c7db54285e24eb04e86e05ef17a83e038e04e406c33bc0688ecfe9` |
| `tests/mvp-class-scope.test.js` | 31625 | `3d0c8dd2f585e27d734c518b3125d424f940adceb814c52974f426308de86582` |
| `tests/paladin-l1-cap.test.js` | 25092 | `d27158795345b05e3d05a0736448aeca95a531629848955ce6c37fa62001d4b6` |
| `tests/player-dice-closed.test.js` | 9069 | `9babb0e12b79cc6d19d12aca47812cda876573f522e2dfe48b98de0b5a5ae04c` |
| `tests/profane-soul-validator-wiring.test.js` | 37708 | `beb12c148c56622d8b16f4e94c457af1acc66dd81e8e3d738eeb066139dfad48` |
| `tests/ranger-prepared-cap.test.js` | 30136 | `ea8571a54b415becf1b17e4371be384e4e8fe347fe818e1013decd94759fb697` |
| `tests/repo-check-fixes-feats.test.js` | 26009 | `f13b0abde2f5082fdbfa892fc0b69617fdbdb3d06d0f71648b084bb935e5cfe1` |
| `tests/sorcerer-prepared-cap.test.js` | 14621 | `d3f19fe4135279a1c85711632df83ce1243617618841966887871ee52b41bf8a` |
| `tests/species-2024-rebuild.test.js` | 16963 | `9b694189529603c51871bdaa756cc71530f196db2a8fa9c690a10a8e5538a4e1` |
| `tests/spellbook-client-sheet.test.js` | 93647 | `31df11e7d5ee3266b0f7d9859b3df79e47292e9686970ffe443f50df48259cf8` |
| `tests/spellbook-routes.test.js` | 135743 | `fdfb04b1374dc2f51023c4a6bcda44d757666ded5f481d13dc32ee3fcb6312b5` |
| `tests/tertiary-play.test.js` | 21922 | `ffa0c4acfee1b8641af47b4520e8bfb9a02d2ecdb986bcce646dd5490d2032c7` |
| `tests/vestige.test.js` | 33750 | `1826dd45f26aa38b6d9bb9213326c005fd7b638f2922987fd405d72dffa9ae0e` |
| `tests/warlock-invocations.test.js` | 24644 | `a71ed3690819c66b50b2dd3fe2ae68d94b046ab59f3efc27502f4e0f5b57cbec` |
| `tests/warlock-validator-wiring.test.js` | 40438 | `19786fd661c28fc8121f7316e55fe12b33f6efa93acf5cce4ca8c07b61588e72` |
| `tests/wizard-validator-wiring.test.js` | 34616 | `c68fd43753e14761a577b8d7dabf1841c38134136ccd9379d7ffeee6bedf7db7` |

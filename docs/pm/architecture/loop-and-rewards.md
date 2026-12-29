# The loop and rewards

Session 0, the meeting, hooks and errands between sessions, experience and loot.

Moved word for word from `CLAUDE.md` on 2026-12-28 (`docs/pm/reports/claude-md-slim-REPORT.md`). Rules and traps are in `CLAUDE.md`; system detail is added here, not there.

## The loop around a session (gameplay-systems-review, 2026-12-26)

Creator → Session 0 → meeting before play → play → after the session → meeting before play. `nextStep` (`tableTalkService.js`) says which comes next, `playLoopService.js` is what the loop adds to a turn, and the Play page follows it (`SessionSetup.jsx`). `/start` and `/resume` do not themselves check that a meeting was held: they use one that was. Screens: `BeforePlay.jsx` (both talks), `SessionRewards.jsx` (after the session); routes: `server/routes/tableTalk.js` (`/api/table`). Tables: migration 145. Every number here (hours, turns, chances) is a default awaiting Zach, named as a constant at the top of its service.

- **Part of a job's pay before the work**: `[REWARD_SET: Quest= Now=]`, for each of them, out of the pay on record (`chapter_quests.reward_gold_early`); `payReward` pays what is left. Coin the DM writes as found (`LOOT_GIVE`) on the turn the player wins somebody over is taken as that (`wonAdvance`), and never otherwise.
- **Paid ahead and never done** (Zach, 2026-12-28; `keptPayService.js`): when a job ends failed or refused with `reward_gold_early` still out, `setQuestState` calls `payKept`. The giver drops a named step and 20 trust, their factions 10 standing (15 when they lead it), and everybody else in the town 5, except companions. Once for each job, on the ledger as `pay_kept`; `keptPayLines` tells the DM where it is known. Nothing is held against the player when the giver is dead or a required objective was lost. `[REWARD_SET: Now=-N]` hands the coin back first.
- **Haggling at the counter** (`haggleRecordService.js`, roleplaying-systems-review): the outcome is a `social_attempts` row, and the sale reads the agreed discount from it, never from the page. One haggle a day with a merchant until it is used; a near miss is 5% off for two things or more; a bad failure shuts the shop until the next day and really does lower their regard.
- **Session 0 and the meeting** (`tableTalkService.js`): out-of-character talk on the main voice, given only what the player knows (`tableFacts`); it never sees the DM's play prompt. What is agreed is a `table_agreements` row and binds from now on. Every reply goes through `fit` (`outOfStoryVoice.js`): no difficulty, no machinery, no locked secret. "Sounds good" ends it at any point.
- **Session 0 asks only what the creator did not** (`creatorAnswers`, `heroStoryService.js`); its answers are `hero_story` rows. Threads they leave open come up later, one at a time (`hookForSession`).
- **There is no Prelude** (Zach, 2026-12-26): the one that was played is deleted; migration 145's `played_preludes` table and the `'prelude'` source of a `hero_story` row stay, unused.
- **No retcons** (Zach): a session with a player's word in it cannot be put away or deleted, days cannot be taken back, and a slip of the engine's is corrected by an event that says so (`record_corrected`).
- **Jobs do not wait** (`hookLifeService.js`, `hook_lives`): the voice judges each offer once (nature, days, two or three endings, a named other band), the engine rolls which comes true and when. An ending is recorded before anybody hears it and reaches the player only through a person who could know. Nothing on the page says it ended until then.
- **Errands** (`errandService.js`, `[ERRAND]`) take time, come back with what was bought or a reason, and are told by the DM. **Roads of more than a day** (`journeyService.js`) are lived a day at a time unless the player asks to hurry. **One long rest in 24 hours** (`restTimeService.js`).
- **After the session** (`afterSessionService.js`): read from the record, never from a model. The journal is kept word for word, handed to the next meeting as the player's own view, and is never a world fact.
- **In play the player hears only the DM**: a place entered or a job settled is told to the DM as fact, never printed over the story. A check nobody answered lapses once eight hours have passed (`lapseOldRoll`).
- **The player's dice are the player's**: every die, Wild Magic's and a level's hit die included, is asked for. Only the banked Perception die is hidden.

Tests: `gameplay-loop`, `gameplay-loop-client`. Live scenes: `tests/helpers/liveLoop.js`, which refuses any database outside a `live-throwaway` folder.

## Experience (experience-systems-review, 2026-12-24)

Earned in play, written down when it happens, paid once at session end.

- **The log.** `session_accomplishments` (`experienceLogService.js`, migration 144): one row per deed with its difficulty and value. The engine writes what it sees itself: fights and retreats (`finishFight`), quests (`setQuestState`, `completeQuest`), secrets, traps made safe, adventures between sessions. The rest the DM proposes with `[ACCOMPLISHED: ...]` and the record judges it: evidence, once per deed, how high each kind may go. Nothing in the log pays.
- **The one payment** is `payExperience` (`xpService.js`), one transaction with the `session_end_runs` mark. A failure pays nobody and is retried at the next start (`retryHeldXpAwards`). **Never write `characters.experience` or `companions.companion_experience` as a reward anywhere else**: quests, achievements, downtime, activities and kills give none.
- **Values** are `config/experienceBenchmarks.js` (2014 DMG p. 82, also the dungeon builder's budget), each character's own row, in full, never divided. Companions: `active` 1, `away` 0.5, `absent` 0.2, as they stood when it happened. New companions join one level behind (`joiningLevel`).
- **Levels.** Session end records that one is owed and raises nothing; `takenLevel` (class levels) against `earnedLevel` (experience, capped at 20) says so.
- **Read-back** (`experienceTellService.js`): the DM's telling is shown only if every number in it is the account's; otherwise the plain account. `withoutAwards` takes "you gain 50 XP" out of a turn's reply.
- **Heroic Inspiration** awards are in `inspiration_awards` with their reason, once per reason a session.

## Loot (loot-systems-review, 2026-12-24)

Zach's rulings LQ1 to LQ23 are in `docs/pm/loot-systems-review/BRIEF.md`; every number is in `server/data/lootRules.js`, marked where it is a proposal. What holds it together:

- **One ledger.** `loot_sources` (a body, chest, room, hoard) hold `loot_items`; `lootLedgerService.js` is the only way a find reaches a pack or a purse (`takeRows`, `receiveCoin`), so nothing is paid twice. `[LOOT_DROP]` is only for ordinary things somebody hands over.
- **The pack holds the look, not the name.** Until a thing is identified, `characters.inventory` has only `{ name: <look>, identified: false, loot_id }`; the real name is in the ledger row and goes to neither the DM nor the page. A cursed thing identifies as what it passes for, and shows itself when it bites (`magicItemDiscoveryService.js`; the five curses dealt are in `magicItemFacts.js`).
- **The DM guesses.** From a look alone it has said the right name. While the party carries an unknown thing the reply does not stream, and `tellFindsService.withoutGuesses` swaps any name nobody gave the DM for the look. `notSo` has a reply written again when the engine refused what it told.
- **Planned, then found.** `lootPlanService.planLoot` deals a chapter's treasure once: the boss's, the lair's, the job's, two or three small rewards held back, one clue. `[LOOT_SEARCH]` (`lootSearchService.js`) moves the clock, settles traps and locks, and writes the find; the finds go to the DM in a second call the same turn (`tellFindsService.js`), because the first reply was written before anybody knew them. A hoard over 1,000 coins a head stays until `[LOOT_TAKE]` says how it is carried.
- **Rolls the player owes** go through `lootRollService.js`: `check(...)` asks, `settles(kind, fn)` answers; the DC is never said.
- **Whose it is** (`lootPartyService.js`): coin is `characters.party_cp` until `[PARTY_TERMS]` settles it; a companion's thing has `owner`. The engine never divides by a rule of its own.
- **Every scroll is `Scroll of <Spell>`**, in the pack, on a shelf, on order and in a promise. "Spell Scroll (2nd Level)" is only the price row; no player is handed one. `parseScrollName` (server) and `scrollSpellFromName` (client) read the name for copying into a spellbook and are kept in step by hand; both also read "Spell Scroll of <Spell>". Copying marks the `loot_items` row used. A spell scroll is magic, so `[LOOT_DROP]` refuses it.
- **Whoever offers a thing knows what it is**: `settleKind` fixes which spell a level-named scroll holds, and which kind of armor a several-kinds armor is, before the DM is told of it (a dealer's shelf, an older shop's, a promised reward). `calledBy` is its name then. A scroll asked for by level alone, from a temple or a scribe, is refused until its spell is named. A found scroll is settled by `addItem` as it is placed.
- **Afterwards**: `lootTradeService.js` (dealers, sales, commissions, upgrades, things that grow), `durabilityService.js` (notches; `[GEAR]`), `theftService.js`, `estateService.js` (bank, deeds, next of kin, the heir, and the death fee: a tenth of banked money and deeds, claimed by a named official and sealed until `[ESTATE Do="fee"]` settles it; carried things are never taxed; `docs/pm/loot-death-tax/BRIEF.md`). `gearMarks.gearEffect` is the one place a magic bonus or a notch becomes a number.
- **Named things are one of a kind in the world for good** (`loot_uniques`); generic ones (`isGeneric`) are not.
- Suites: `loot-found`, `loot-dealings`. Live scenes: `node tests/live/loot-review-live.mjs`.

## The company (companions-systems-review, 2026-12-28)

Rulings CQ1 to CQ7 are in `docs/pm/companions-systems-review/BRIEF.md`. Tables are migration 149's. **There is no party cap, and nothing groups or backgrounds anybody.** `companyRecordService.js` is what every part reads: who is in the company, how they stand, what kind of person they are, what the player has said.

- **What the DM is told** comes from `companyLines` (`companyLinesService.js`), live on every turn. What the player does not know says so on its own line. On a turn that belongs to somebody (`scene.voices`), `forVoices` leaves out what is another's alone. A hidden agenda is never on it: the DM is told only that there is one. What the player may read comes from `companionViewService.js`, an allow-list: a new column stays off the page until it is added there.
- **Joining** (`recruitmentService.js`): `joinCompany` is the only way in. The DM names what holds somebody and what they want (`[RECRUIT_ASK: Person= Holds= Wants=]`) before the engine throws the chart, and a second call tells the answer. `recruitment_asks` keeps the answer, the reason and how things stood. `mayAsk` compares then with now: nothing changed means no die and the same no. Days passing are not a change. Class and level are the engine's: their trade, one level behind.
- **Conditions** (`companion_terms`): `before` they come, or `after` they said yes. Kept, broken, or lapsed at their day; broken and lapsed ones are strains.
- **Leaving** (`companionStayService.js`): a strain is a recorded cause, a sign is it showing in words the player read. `leavingRefused` is the gate: weight, signs, and never while a fight runs. Betrayal needs an agenda on record and one sign; being sent needs the player's own words. A reply that sends somebody off against the gate is written again, or cut in a fight (`withoutDepartures`). Breaking in a fight is `moraleService`, and is not leaving. Somebody who left is `departed`, a person in the world, and comes back as the same companion.
- **Wants** (`companionGoalService.js`): one goal each, with who knows it. `readForGoals` reads every reply: narration that gives away an unlearned goal is thrown away, and a goal said aloud by its owner is learned.
- **Ties** (`tieService.js`): attraction to marriage, kin, children, with who knows. The hero's side is the player's own words; the other side may refuse; adults only; one marriage at a time. `nearestTo` is next of kin.
- **Growing** (`companionLevelService.js`): at session end, one level at a time, chosen by them. What the player said in talk (`[COMPANION_ADVICE]`) weighs by how they stand. No route or screen picks. The next session tells it once.
- **After the session**, `company` in the account (`companyOfSession`) says who joined, left, died, grew, was learned about or bound.

Tests: `companions-systems`, `companions-lives`. Live scenes: `tests/helpers/liveTalk.js` (`joining`, `leaving`, `crowd`, `love`, `wanting`, `growing`).

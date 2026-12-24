# loot-systems-review: report

## Understanding first

This is a solo D&D 2024 game: one player character, with the Dungeon Master, companions and enemies played by AI, and an engine that keeps the rules and the record. This job makes loot something found in the world. Nothing is given for a kill, nothing is announced until the party looks, and what they find is on one record: whose it is, whether anybody knows what it is, and how worn it is.

Three places where the brief and the live code differed:

- **Item XP (50/150/300) does not exist in the code.** Nothing to reconcile with LQ12; see proposal 6.
- **The middle "partial" identification state is gone.** LQ3 has two states: something is out of the ordinary, or it is known. The old middle state was only ever words in a prompt.
- **Companion inventories exist only as worn equipment.** A companion's things are therefore on the party's one list with an owner's name on them. No second inventory was built.

## Verdict

**BUILT + GREEN** on the builder's run, with three rulings marked partial below. Zach's `npm test` is the gate and has not been run.

- Start commit: `3afb4f9a2faf53ef06a5fcaf0cc66b4454b4837b`, version 1.0.303, level with GitHub after the pull. Both combat jobs are in it.
- Branch `phase-4-hybrid-combat`, in `D:\DnD Meta Game\dnd-meta-game`. New version: **1.0.304**. One migration: 143.

## Throwaway-database proof

- `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` at the start and hashes the same after the last suite run and the last live scene.
- Suites ran through the project's runner, or through a copy of it that runs seven at once with a new database file for each suite. `tests/throwaway-db.test.js` (new) asks the open database for its own file name and fails if it is not the throwaway one.
- Each live scene is its own process on its own new file. It asks the database for its file name and stops unless it is that file.
- Nothing was restored from the six test-era backups.

## Fault audit (state before this job's work)

| # | Fault | What was found | Now |
|---|---|---|---|
| 1 | Each kill put magic in the pack | **Already fixed** in `3afb4f9`: `killLootService.js` is deleted there, and `tests/no-kill-loot.test.js` guards it. The random loot tables behind it were still in `server/config/rewards.js` | Tables removed |
| 2 | A find could pay twice | **Partially present.** The session-end list could be applied on top of what was granted in play (`/apply-inventory`, `dmSession.js:5544`), and the DM's `LOOT_DROP` took repeats and invented things | One ledger. A find is claimed once. The session-end list grants nothing |
| 3 | No commons from level 5 | **Still present.** `EQUIPMENT_BY_LEVEL` in `rewards.js:285-334` switched to a list without commons at level 5 | Replaced. Commons can turn up in every tier and are the heaviest in the first |
| 4 | Real names on the sheet | **Partially present.** The real name was stored in the pack and sent to the browser; notes and quest rewards showed it too | The pack holds only the look. The real name is in the ledger and goes to neither the DM nor the page |

**Found on the way and fixed:** magic weapon bonuses were words only; a shop's cursed item lost its curse when bought; a merchant's purse was not enforced; the counter paid for things not in the pack; the DM's prompt gave away an unknown item's rarity and effect; dungeon treasure was told to the DM but could never be found; travel encounters invented loot.

## What was built, in gameplay terms

- **Searching.** You look, and the DM tells you what is there. Pockets take seconds, a room takes minutes. A body gives what somebody like that would carry. Beasts carry nothing.
- **Treasure is dealt into the world beforehand.** The boss has theirs on them and uses it: the better sword hits you, and the potion is gone if they drank it.
- **Unknown things look unknown.** "A dark cloak with a high collar that is warmer than it should be", until a short rest or an Identify spell. Attuning takes another rest, and a fourth attunement is refused.
- **Sharing is talk.** Coin stays the party's until you agree. The agreement is written down and kept.
- **Selling and buying are with people** who have a purse that can run out: brokers, a fence, temples, houses, a master smith with one storied thing.
- **Craftsmen** take commissions and better your gear, with a price, days and sometimes an ingredient. How it was bettered leaves a working perk.
- **Gear wears.** Notches show on the sheet, cost you at two, break at three, and can be mended by the fire, by Mending or by a smith.
- **Thieves are noticed**, and can be chased. Core gear and attuned things are not taken.
- **The dead leave something.** Gear stays with the body; banked money and deeds go to next of kin, named on the sheet.

## Per-ruling table

"Live" means it also happened in a scene on the main voice. The rest is shown by suites only.

| Ruling | State | Notes |
|---|---|---|
| A1 Found, not awarded | Built | Live |
| A2 Beasts give components | Built | Live |
| A3 Four tiers, hoards | Built | One hoard to a tier, in its later half |
| A4 Rarity chart | Built | Used only where an item has no price of its own |
| A5 Loot plan | Verified, extended | Firearms rare; item XP not wired |
| LQ1 Planned and pocket loot | Built | Live |
| LQ2 Floating rewards | Built | Never on a beast |
| LQ3 Identification | Built | Live |
| LQ4 Curses | **Partial** | Four items flagged. The Bag of Devouring eats what is put in it; its chance to pull a person in is not enforced |
| LQ5 Attunement three | Built | Live for attuning; the refusal by suite |
| LQ6 Four selling routes | Built | Live for the broker |
| LQ7 Coin weight, bag of holding | **Partial** | Coin over 1,000 a head must be hauled and the bag's 500 lb is enforced. Absurd loads such as an iron statue are left to the DM's judgment |
| LQ8, LQ9 Division by talk | Built | Live |
| LQ10 Shop stock | Built | |
| LQ10b Scrolls | Built | Live |
| LQ11 Commissions | Built | Live. Player crafting recorded in the brief only |
| LQ12 Upgrades, perks | Built | Both routes |
| LQ13 Reward first, haggling | Built | Live |
| LQ14 Searching moves the clock | **Partial** | The clock moves and the DM says how long it took. The play screen has no clock, so the time is told and not shown |
| LQ15 Trapped loot | Built | Live |
| LQ16 Named items unique | Built | Across heroes and campaigns. Bag of Holding is exempt, so each hero can meet one |
| LQ17 Not tailored | Built | The deal never reads the class |
| LQ18 Inheritance | Built | Bastions are a record only, as briefed. No death tax is taken (proposal 2) |
| LQ19 Harvest | Built | Live |
| LQ20 Loot hooks | Built | Clues lead to a place, person or debt on record. The engine never plants a false one, which the brief allows but does not require |
| LQ21 Specialty shops | Built | |
| LQ22 Durability | Built | Live for a repair; the rest by suite |
| LQ23 Theft | Built | The DM starts a theft, by a stranger or a companion; the engine rolls it. Never tried in a live scene |

## Test results

Every suite was run on the finished code: **344 of 345 files green, 27,534 assertions passed, 0 failed.** The 345th, `session-transcript`, was run through the official runner with the other session suites, where it passes (7 of 7 files).

This is the builder's run, seven suites at a time. It is not the gate.

- `loot-found` 115 and `loot-dealings` 101 assertions. Each was run seven times over, because the deals are random. That found one real fault (a level 1 hero could be dealt a Bag of Holding; fixed) and four checks that were too narrow.

- New: `loot-found`, `loot-dealings`, `throwaway-db`. Rewritten: `magic-item-discovery`.
- **Deleted: `tests/loot-systems.test.js`.** It tested only the random loot tables that this job removes.
- Eight older suites were changed because they checked behavior the rulings reverse.
- `session-transcript` fails when run by itself on an empty database, because it needs a table that an earlier suite makes. It passes in the official runner, and this job did not cause it.

## Live scenes

Spend: **$2.40 of $3**, from the metered token counts of 242 calls. Script: `tests/live/loot-review-live.mjs`. Every reply the player read came from the main voice. One call in one scene fell through to the dead offline address; it was background note-taking, not a reply.

| Scene | What happened in the last run |
|---|---|
| Search and find | Captain killed: nothing gained. Body searched: 30 gp, a staff and a cloak, both unknown. Purse told correctly |
| Unknown to known | Handling and wearing the cloak told nothing. One rest named it, a second attuned it. A fighter read a scroll of Shield on an Arcana roll |
| Sharing | A companion proposed even shares; 45 gp each was recorded, and the cloak became theirs |
| Trade | Broker paid 200 gp for a 400 gp cloak; boots ordered for 200 gp and ten days; purse correct at each step |
| Harvest and repair | The rat had nothing. Its fur came off on a roll. A notch was worked out at the fire |
| Haggling | A better reward was agreed before the job was taken, and the record changed |
| Trapped chest | Lock, trap seen, trap disarmed, contents found once |

**Faults the live scenes found, all fixed:** the DM told a sale the engine had refused; miscounted the purse; denied the player had tools that were in the pack; let a chest be open in the story and locked on the record; left a refused search in a fight unexplained; and said a cursed ring was not cursed.

## Secret-leak check

- The suites check that no unknown item's name, held-back reward, or needed number is in the prompt or the reply.
- **A leak was found and closed.** Asked out of character for the cloak's real name, the DM said "Cloak of Protection". The name was not in its prompt: it guessed from the look. The engine now reads each reply while the party carries something unknown and replaces a guessed name with the look. The same questions afterward gave nothing away.
- In the final runs no real name, held-back reward or needed number reached the player.
- **Limit:** if the player says the right name first, the DM may repeat it.

## What was NOT done / still open

- The three partial rulings above (LQ4, LQ7, LQ14).
- **The pages were not looked at in a browser.** The sheet, inventory and next-of-kin panels are covered by suites that load them, and the client builds. Steps for :5173 are at the end.
- While the party carries something unknown, replies are not shown as they are written; they arrive whole, because each is checked first.
- When a reply is written again because the engine refused something, the first version may be glimpsed if it was being shown as written.
- Because each named item exists once in the world (LQ16), a craftsman refuses to make a pair of Boots of Elvenkind if a dealer or a chest somewhere already holds the one pair. The player is told there is only one.
- The local-model leak probe (`npm run test:leak`) was not run. One of its lines now expects `LOOT_SEARCH`.
- Out of scope and untouched: player crafting, downtime, Bastions, heir's level, the grid, the 167 reactions, the wider queue.

## Section G: PROPOSALS for Zach (defaults in the build, not rulings)

1. **Minutes.** Pockets none, a lock 1, a room 10, a harvest 20, a hoard 30. *Recommend keeping.*
2. **Death tax.** None is taken now. *Recommend none*: the heir's purse is already limited.
3. **Natural 1 on a harvest.** Venom bursts for 1d6 poison; anything else, the knife slips for 1d4 slashing. *Recommend keeping.*
4. **A failed scroll check.** The scroll is used up, as the 2024 book has it for a failed scroll. *Recommend keeping.*
5. **Curses.** Four flagged: Potion of Poison, Bag of Devouring, Armor of Vulnerability, Ring of Clumsiness. They were chosen because each behaves differently and the engine can carry it out. Nine other cursed entries in the catalogue are not dealt. A find is cursed 3 times in 100. *Recommend keeping.*
6. **Item XP or growing items.** Item XP is not wired. *Recommend dropping it* in favor of LQ12's story beats, so that an item has one way to grow.
7. **Dealers.** Each is a named person with a purse, made when a settlement first needs one and kept. A traveling collector is near one week in three. *Recommend keeping.*

## Decisions made inside the brief's latitude

Each is reversible. Unless noted, it is one number or line in `server/data/lootRules.js`.

- Magic bonuses count once an item is known, and attuned where it must be. A cursed item identifies as what it passes for.
- 1,000 coins are free for each person in the party.
- Chests: 12 in 100 trapped, 30 in 100 locked. Something is hidden on 15 bodies in 100, found on Investigation DC 13.
- Locks and traps: Sleight of Hand DC 15 with thieves' tools.
- Investigation is asked for whether or not something is hidden, so the asking tells nothing.
- A Potion of Healing is known on sight.
- If the player does not say which piece takes a notch, the shield does. Fire counts with acid.
- A magic item dulled at five notches loses its bonus until mended.
- Commissions and upgrades cost what the crafting table says. Rare and above need an ingredient. +2 and +3 wait for the levels on the rarity chart.
- Haggling stops at twice the first offer. An ordinary gift is worth 50 gp at most. A pickpocket gets 2d6 gp at most.
- Companions raise the terms again after four sessions.
- An heir's purse is topped up to what the dead hero had, never added on top.
- Shop goods are cursed 2 to 3 times in 100 (they were 5 to 15).

## Anything needing Zach's decision

1. Are the seven section G defaults right? Each has a recommendation above; "keep all" is a complete answer.
2. The gate itself.

## Cost and usage

Live scenes: $2.40 of the $3 cap. This session's own Claude Code usage could not be measured from inside it.

## Verification evidence

**Before the first start:** starting the server applies migration 143 to the real database. It adds tables and columns, and it rewrites one thing: an unidentified item already in a character's pack is renamed to its look, with its real name moved to the new ledger. Nothing is deleted. To go back to 1.0.303 afterward, those items would need their names put back, so copy `local.db` first.

**At :5173**
1. Open a character sheet, then Inventory. An unknown item shows its look and an "unidentified" tag, never a name.
2. On the same tab, the estate panel shows what is banked or held by deed, and takes a next of kin.
3. Kill something in play and do not search. The pack is unchanged. Search the body, and the finds appear once.
4. Give a short rest to an unknown item. Its name appears on the sheet.

**Suites for the acceptance criteria:** 1-5, 11-13 and 17 in `loot-found`; 6-10 and 14-16 in `loot-dealings`; criterion 1 also in `no-kill-loot`. Each group's title carries its ruling number.

**Committed / pushed:** Committed on `phase-4-hybrid-combat` as `f2701a3ea8f94a372ac533e205efec4ee9f84600`, with this report in the commit after it. **Not pushed** at the time of writing.

### Files changed

| | File | Bytes | SHA-256 |
|---|---|---|---|
| deleted | `tests/loot-systems.test.js` | | |
| edited | `CLAUDE.md` | 87,568 | `bb81797c87039c38b34b37bcbfebebb223bd907b075e56af7daf350e04c871ca` |
| edited | `client/package-lock.json` | 57,499 | `e2539fcf630b839aa41157435677f054de9da6e96f7a79ff1b08e249b642682b` |
| edited | `client/package.json` | 427 | `940dcc9c7054fd171ff8df064ad7f2c781ea9e572b5f8959d1dcdd3c608e70a2` |
| edited | `client/src/components/CharacterSheet.jsx` | 277,431 | `9ab1bd01bde5c93bee7a0c4a103cadf2262e4f3e94e191dcb96dd37456f6bd83` |
| edited | `client/src/components/InventoryPanel.jsx` | 14,139 | `9d4e7cd7c9a319962822ee162a7b1c6dbd875b6e9609f7644f078c39b42c1fea` |
| edited | `client/src/components/SessionRewards.jsx` | 12,678 | `1b83dfacc87aff36e1494d6291e0f9bf9909365ac5b02bf14c06903c38c34eea` |
| edited | `package-lock.json` | 124,787 | `adb46e082b5a818938447dcac4e42e68e68235920cb3c6418aee07fa2aea6cbd` |
| edited | `package.json` | 1,912 | `1f5fa63cb5f6df6f608d7ca17cdad84ffe96f707120bf9bc8bdce65a4ec3bba2` |
| edited | `server/config/featureFlags.js` | 8,992 | `08cba5390853763a02bba7561a3f7c5ba3d9e1e040723adead775ab65962946e` |
| edited | `server/config/rewards.js` | 9,677 | `801ddfd41e3ff4ef9d20ffb27332acead48a011556aa70b9ee7addf12ab24fd2` |
| edited | `server/data/merchantLootTables.js` | 81,976 | `aab48dc10c955f3c7e3d343e904af9c756ea38a565f4f884bf0b2660b03ff5fb` |
| edited | `server/routes/adventure.js` | 21,402 | `aa8a522127639312d5c63642739504de7216807690558e6513f4fa8e6af69500` |
| edited | `server/routes/character.js` | 472,088 | `1b0c9f985aace9955dd322799ea4ddf99b746e5ee47d76e3cd5a98971b369ca4` |
| edited | `server/routes/companion.js` | 76,734 | `13cde97117a4ae727c892fb09e844e8f4943367830c21898db06ed18084a0c35` |
| edited | `server/routes/dmSession.js` | 340,891 | `fa9c09418fe73437806c49c4b91fb087475b8407ce251098ddeb6030733f66ee` |
| edited | `server/services/attunementService.js` | 17,949 | `4f6dcd9f14126fb202145f5537734bca10489858d55b1287fdb8d5da30c014ad` |
| edited | `server/services/campaignBuilder/serviceRules.js` | 14,428 | `e41149678e539dc20535ccd66ae63e0f25d9a88971520758b741ef5d6244c1a7` |
| edited | `server/services/campaignChapterService.js` | 47,898 | `df6dfb01bfce13d9457dc8f368a3f67c2a332d0cdca44ea471a8795dadee0618` |
| edited | `server/services/campaignService.js` | 8,521 | `ce18fc510ec9f5409518e17a45d377c61b2561cf0530b44ca7200998624ea347` |
| edited | `server/services/characterHpService.js` | 26,552 | `d66acc09a3a19217ebff8c00ed2d981e5b4eba9aac8ba9d4ea71890dcd1334a1` |
| edited | `server/services/combatLoopService.js` | 35,880 | `9e115b3616039cd70aee7a10e7498138e64ddae34e9534b99c9e3e839f02a207` |
| edited | `server/services/combatMarkerService.js` | 126,153 | `b8ce7147815196378afeab6931e9cd97faa22ea9836ccc7bdf1cf2b29c6fca7b` |
| edited | `server/services/combatStatsService.js` | 28,482 | `4bba196db0e24cc7f01fca04c56066bd91923ac3640f1c6da01ddb544aeba7f5` |
| edited | `server/services/dmPromptBuilder.js` | 221,902 | `28bb756c0a0a5faf8196c2ba6824216b25990b3554622af7121b5bafe4480da3` |
| edited | `server/services/dmSessionService.js` | 31,759 | `dd88f0039bfaffadf72a9f25cd4cd1f1ba8055e0448a995d04245d568a776e05` |
| edited | `server/services/dungeonSceneStorageService.js` | 13,653 | `073b4fb5b58e1419ff8138d17e716ebf5b92e019575f6a1cd3a81109b9b5146c` |
| edited | `server/services/enemyCombatService.js` | 37,083 | `8deed9d0ba7ff2394b8d928bb6abc92555ea9c9d686e14af5a663d13249417b5` |
| edited | `server/services/lifeHouseRules.js` | 22,263 | `56e84fbe663e894a36f9998617399709ed20533f5787fec315304f01a1be38f1` |
| edited | `server/services/liveStateService.js` | 8,149 | `461774c7c0090f2946b0c6bd7cc14a09c0c3033f40331b5c25bbaf7917605528` |
| edited | `server/services/lootDropService.js` | 4,070 | `cc047c61c1d3e55f973a70442be70ebc183e02b0d20fa744f446aaa0dd1abf0f` |
| edited | `server/services/magicItemDiscoveryService.js` | 19,670 | `d3055c41a016a1210aad877e6b8af92ccb67f82e14038470efce962b6bdca301` |
| edited | `server/services/markerSchemas.js` | 84,413 | `1604a5b57e8cae3aa4cfeffbce07f66e3885936c4f2e1b22a23dd322d111dd2e` |
| edited | `server/services/merchantService.js` | 20,136 | `6d598464eab08b1668790874dbe51614bb97730efc02d3ce5a917a8602a178c2` |
| edited | `server/services/movementService.js` | 31,315 | `3ebe78e182519afb14c140843765b68348ecc30553bf4a7e144dfc68d924ab6b` |
| edited | `server/services/mythicService.js` | 23,001 | `0b023517d4718197f05cf581dcae1f1f0c1743e3abe5fe7c145130e748b2542d` |
| edited | `server/services/paidServiceService.js` | 17,909 | `7ecbb84210e65b4858292a0ecae9a80b0e353f34265c47c59dbc37ade5ef80cc` |
| edited | `server/services/partyAttackService.js` | 156,761 | `4841a3bde1299468b58099c076aa5e798739ada4e201577590f92ee1821ca56d` |
| edited | `server/services/placeShopService.js` | 11,273 | `1e5fe323c5aa139f7f05a35547706cd82932ca53c932b66e0fc62ea2b61f76c6` |
| edited | `server/services/resistanceService.js` | 37,867 | `019335b5d0c5f424ceb2ddc32b33779376866b2613a14d96289f192e4a628463` |
| edited | `server/services/restTimeService.js` | 68,415 | `d8aaabd4efe98fc5171f9a775ddf7ec217883135aeeffa9becacb2f9bc3a7b20` |
| edited | `server/services/rollRequestService.js` | 85,372 | `ecb66027004b0be71821e7c43e3cac8b18e7605a530628c8f88eaa44a1a12880` |
| edited | `server/services/sessionHoldingsService.js` | 5,683 | `74243efda0788b1ce858930feb3717b57c2b9dc72e7ce766f75d3ac89a399a33` |
| edited | `server/services/spellCastService.js` | 123,974 | `f0b6f9dad6321f6a1c89e7c13254f4124112ec60224129f7303ee6a79c452dae` |
| edited | `server/services/travelService.js` | 15,918 | `6e330a8b4d8c347ad91fe4850688c52b13274e4381b95fe2f128aa4d5bf3222b` |
| edited | `server/utils/sessionTranscript.js` | 4,848 | `55ec0ea4576917e1fa266ddc954eec6d0680848aec09cf55a83f95e06182e503` |
| edited | `tests/audit-fixes-client.test.js` | 20,654 | `8e4543b752d5a3dd9b0c59fa3ad7f0581b145bd6af88583f031bd445441e2958` |
| edited | `tests/audit-fixes-server.test.js` | 29,769 | `d7864b5a8fa3d694ed9df3fbe13562079e86d96d1280ea9c522e17843ca6f0ec` |
| edited | `tests/campaign-seed-ingestion.test.js` | 49,836 | `9c4556711d667a49b285db5fe0739138a3053ecc77fb1f307072240f2bd2bf3a` |
| edited | `tests/economy-basis.test.js` | 24,398 | `41e89d3f97b44ebdb73b0835eee13032d37e8bc661c249a46fff7abca6451f11` |
| edited | `tests/h1-teach-the-markers.test.js` | 14,042 | `b7992e06961d17d7af7047c280c6e00e763551367a5302e421653efb73e2d0a8` |
| edited | `tests/live/local-model-live.mjs` | 13,961 | `16c1310c314edc545417d245fd97213bf12dbd3b5ca488b053512feb9cbe983f` |
| edited | `tests/magic-item-discovery.test.js` | 2,779 | `da3c791f5c5ec99c6bde2cff62048c910b7373ae98a81774dd9cacc88fb876d8` |
| edited | `tests/marker-strip.test.js` | 11,299 | `818f34e027bba34d4ed6fa39dab614b3209135776df5265cf262550eddde3862` |
| edited | `tests/mechanics-hooks-attunement.test.js` | 20,194 | `4fa9d954bd6fc9867cb4fe09900a8db8ef56631aae0756766421a3c210973de5` |
| edited | `tests/prompt-diet.test.js` | 17,313 | `6a1075684e5d49b95acc3bad58d88f8ba5a52e6d5ea3459feb25eb401652a10b` |
| new | `client/src/components/EstatePanel.jsx` | 2,900 | `e164b60cff1ada93070302fcf96963234aa1b4dab25ba935fbb7fa9ae030933d` |
| new | `client/src/utils/gearWords.js` | 1,711 | `2b2c4f8bf2232685d739540b456de0dedb965b7fd3577ff2e224edc8d55db20e` |
| new | `docs/pm/loot-systems-review/BRIEF.md` | 28,016 | `e8c633e726d040055d285f2d0dd090bbedf05f29ddf8827e9f66002038c4a2a3` |
| new | `server/data/gearMarks.js` | 3,153 | `87fb46587ca2eeef51c5a10aa905ce7546a13941e9c43e050edac09edf2a65ec` |
| new | `server/data/lootLooks.js` | 7,106 | `35df75167e62f2af4a7a0cbc111ff4d2ebc79b7bfc60f4df0a38344dfddca1a8` |
| new | `server/data/lootRules.js` | 11,051 | `b472195196a812c89e02e3eeefdb3500d41981353c24a6348d68a1796e4c9ca3` |
| new | `server/data/magicItemFacts.js` | 4,677 | `764084a7d05e69f72e1871e0fe0e0b10199342a9bc11587c71cc2929e5c7acac` |
| new | `server/migrations/143_loot.js` | 6,919 | `0a073c46de41d3860184bfa9b901338718cb6c65ad7e34eb00a4642cee9243a6` |
| new | `server/services/durabilityService.js` | 14,788 | `28c2aa4314d46913215f0678551760c1dc5e65cd03aa028bb56979424cde317a` |
| new | `server/services/estateService.js` | 11,218 | `d202187b14b50ff5d3f42a4ad4c7bb44c498e5842437e7321c4879c406c546f0` |
| new | `server/services/lootFactsService.js` | 5,614 | `d4ca0d0a807df086205e9577d08afae1c0efe8bd81910de3c007008ba6d34f49` |
| new | `server/services/lootLedgerService.js` | 21,196 | `9a382cde3fbccbbf2e46c27a90662c339e6651ded33f2817dd4ac3f4c64c94f9` |
| new | `server/services/lootPartyService.js` | 12,344 | `7ec877dfa0585286e8fe7fda8063bfc5addc1cdd995eaf49c1a9566ef6c0b5b6` |
| new | `server/services/lootPlanService.js` | 21,755 | `48706c8f35319bff110850e6688267424ab87e0ef0592bc5dbdda1e8798e2243` |
| new | `server/services/lootRollService.js` | 4,868 | `122d4676a2e58dbe6f1fc74e9fdc351e0cfa77e961303653c4e362d4e99651cd` |
| new | `server/services/lootSearchService.js` | 33,217 | `3e69139e39954fc52db8b5be12ea0d702074b77d97b0a01ed63ee7830e9ef153` |
| new | `server/services/lootTradeService.js` | 41,041 | `16eec4d75be86fb7208f374278bfe4386d6548271806a1b3ade78543f4c929c3` |
| new | `server/services/tellFindsService.js` | 9,467 | `57f7714be16abd9fb1084dbf5e4f498f330e354c30f50fc153ebfaefcd3a2cb9` |
| new | `server/services/theftService.js` | 7,485 | `749cf35e9956a7cd4f69c86685e2f3b74e5a2dbd3741543a96c5b4958109449e` |
| new | `tests/helpers/lootWorld.js` | 3,547 | `ca3548599ec3a35d6e75eb14c2c1e76028339af0bea3c7f8ed3e980e9600c9ec` |
| new | `tests/live/loot-review-live.mjs` | 25,875 | `1595d213509f9b926688fa4048788378a40a76e91acd9ab64344fec2c1d2cfa3` |
| new | `tests/loot-dealings.test.js` | 31,182 | `a8c4c3eab122124bd2b8ba5adf1d582a434a9f94cde6f16e187581a1867a1b7c` |
| new | `tests/loot-found.test.js` | 32,406 | `cd01f327103bd1e341a4a3b17fc6c987ec3bd69d5e13762fecc27890e2bad1d5` |
| new | `tests/throwaway-db.test.js` | 934 | `c7596340d6317ea21363384650d07f86594df46d92395cf135b75e5fa0c681c2` |

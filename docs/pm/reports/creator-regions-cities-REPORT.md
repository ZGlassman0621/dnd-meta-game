# creator-regions-cities: report

## Understanding

This is a solo D&D 2024 game: one player character, an AI Dungeon Master, and an engine that keeps the rules and the record. Since v1.0.311 the creator offers only the places that stand in the campaign's year. This job adds Mulhorand, Unther and Evermeet as homelands, and lets any character from the Realms name a home city, not only City Watch and Urchin.

**One difference from the brief:** it says Bildoobaris ends with Narfell. The one source found describes it as a summer tent gathering that is still Narfell's meeting place in 1479 DR. I followed the brief.

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

**Read the dates with care.** The Forgotten Realms wiki refused automated reading (HTTP 402). Every new date comes from **search-result summaries**, mostly of fan wikis. I did not read the pages themselves or any sourcebook.

- Branch `phase-4-hybrid-combat`, `D:\DnD Meta Game\dnd-meta-game`. Start commit `b178fc2`. Build commit `ae9cdb120a494ebfe2ac47b95285a4e19f60fcf1`; this report is the commit after it.
- Version **1.0.328**. One migration: **152**.

## What was built, in play

- **Three new homelands:** Mulhorand, Unther, Evermeet.
- **A "Home city" box** on the first creator screen, under Region, for characters from the Forgotten Realms. It may be left empty. Cities of the chosen region come first, under "Close to home". "Other…" lets the player type their own.
- **At −360 there are 29 homelands and 24 home cities.**
- **City Watch and Urchin still require a city.** If the player already named a listed one, the theme starts on it. It can be changed. The home region's cities come first.
- **The server refuses** a home city that names a listed place not there that year, in the same plain words as for a region.
- **The DM is told:** "Origin: Forgotten Realms — Calimshan, home city: Memnon". The review screen and the Session 0 talk show it too.
- **Existing characters** have no home city and are otherwise unchanged.

## New homelands

| Homeland | Offered | Notes |
|---|---|---|
| Mulhorand | −2135 to 1385; 1487 on | Founding agreed by several sources. Gone in the Spellplague; restored 1487. |
| Unther | −2087 to 1385; 1487 on | Founding agreed. The return is from one source (end of 1486). |
| Evermeet | −9000 to 1385; 1487 on | **Uncorroborated.** Sources give −27000, −17600, −9800 and −9000; the latest is used. The 1487 return rests on one source. |

## Home cities

"New" cities have their own entry; "existing" ones keep their v1.0.311 dates and now sit under a region. An end year means not offered from that year.

| City | Listed under | Offered | Source | Uncorroborated or chosen |
|---|---|---|---|---|
| Xinlenal | Netheril | −2954 to −339 | S3, S12 | Sources give −2993 and −2954; later used |
| Thultanthar | Netheril | −1471 to −339 | S3 | Founding from one source |
| Shade (same city) | Netheril | 1372 to 1487 | S3, S9 | |
| Eileanar | Netheril | −674 to −339 | S3, S12 | Founding from one source |
| Seventon | Netheril | −3859 to −339 | S3, S12 | **Fate not found.** Ends with Netheril. One source says the alliance formed there was "soon renamed Netheril" |
| Citadel Adbar | North | −370 on | S6 | Still being built until −272 |
| Naarkolyth | Jhaamdath | −5750 to −255 | S6 | End is Jhaamdath's (Zach's table) |
| Cormanthor, then Myth Drannor | Cormanthor | −3983 to 714; 1374 to 1487 | Zach's table, S9 | Capital's founding and 261 renaming from the table |
| Memnon | Calimshan | −360 on | S11 | **No founding year** |
| Tashluta | Tashalar | −553 on | S8 | Sources give −583 and −553 |
| Mezro | Chult | −2637 to 1385 | Zach's table, S13 | Hidden from outsiders from about 863, still lived in |
| Skuld | Mulhorand | −2135 to 1385 | S10 | |
| Gheldaneth | Mulhorand | −2130 on | S4 | Founding from one campaign guide |
| Delhumide | Mulhorand | −360 to 922 | S4, S14 | **Sources conflict** (about −1500, about −1000, **−97**). −97 would contradict the brief's list. End taken from Thay's founding |
| Unthalass | Unther | −2087 to 1385 | S1, S10 | No later return found |
| Bildoobaris | Narfell | −970 to −150 | Brief, S5 | **No founding year**; see Understanding |
| Winterkeep | Raumathar | −900 to −150 | S5 | |
| Ched Nasad | Underdark | −3843 to 1372 | S7, S15 | Later partly resettled, no year |
| Gracklstugh | Underdark | −3717 on | S7 | |
| Leuthilspar | Evermeet | −360 to 1385; 1487 on | S2 | **No founding year** |
| Sambar | Lantan | −360 to 1385; 1487 on | S16, S17 | **No founding year.** The gap is read from the islands' disappearance, which sources dispute |
| Mithral Hall (existing) | North, Spine of the World | every year | Zach's table | Sources found now put its abandonment in the 1100s (one says 1192). Not changed |
| Illusk, then Luskan (existing) | Sword Coast, North | −2103 on | Zach's table | |
| Calimport (existing) | Calimshan | −7800 on | Zach's table | |
| Menzoberranzan (existing) | Underdark | −3917 on | Zach's table | |
| Waterdeep, Baldur's Gate, Neverwinter, Silverymoon, Candlekeep, Athkatla (existing) | Sword Coast, North, Western Heartlands, Silver Marches, Amn | as before | Zach's table | Not offered at −360 |

For the four cities with no usable founding year (Memnon, Delhumide, Leuthilspar, Sambar), the gate is −360, the year the brief attests them.

### Sources

- S1 [Unther](https://forgottenrealms.fandom.com/wiki/Unther), [Mulhorand](https://forgottenrealms.fandom.com/wiki/Mulhorand), [Atlas of Ice and Fire: Mulhorand](https://atlasoficeandfireblog.wordpress.com/2022/10/08/nations-of-the-forgotten-realms-23-mulhorand/); for the returns, [First Tymanther–Unther War](https://forgottenrealms.fandom.com/wiki/First_Tymanther%E2%80%93Unther_War) and [Mulhorandi rebellion](https://forgottenrealms.fandom.com/wiki/Mulhorandi_rebellion)
- S2 [Evermeet](https://forgottenrealms.fandom.com/wiki/Evermeet), [Shattered Realms: Evermeet](https://shatteredrealms.miraheze.org/wiki/Evermeet), [forum thread](http://www.forgottenkingdoms.org/board/viewtopic.php?t=5774)
- S3 [Netheril](https://forgottenrealms.fandom.com/wiki/Netheril)
- S4 [Gheldaneth](https://forgottenrealms.fandom.com/wiki/Gheldaneth), [Delhumide](https://forgottenrealms.fandom.com/wiki/Delhumide)
- S5 [Bildoobaris](https://forgottenrealms.fandom.com/wiki/Bildoobaris), [Winterkeep](https://forgottenrealms.fandom.com/wiki/Winterkeep), [Raumathar](https://forgottenrealms.fandom.com/wiki/Raumathar)
- S6 [Citadel Adbar](https://forgottenrealms.fandom.com/wiki/Citadel_Adbar), [Grand History excerpt](https://anyflip.com/kpthp/zeyb/basic)
- S7 [Ched Nasad](https://forgottenrealms.fandom.com/wiki/Ched_Nasad), [Guide to the Underdark](https://sggamma2.wordpress.com/wp-content/uploads/2017/12/drizzt-dourdens-guide-to-the-underdark.pdf)
- S8 [Tashluta](https://forgottenrealms.fandom.com/wiki/Tashluta)
- S9 [Myth Drannor](https://forgottenrealms.fandom.com/wiki/Myth_Drannor)
- S10 [A Thayan Timeline](https://dnd.kismetrose.com/ThayTimeline.html), [History of the God-Kings](https://www.realmshelps.net/faerun/history/godkings.shtml)
- S11 [Shattered Realms: Memnon](https://shatteredrealms.miraheze.org/wiki/Memnon), [Calimshan](https://forgottenrealms.fandom.com/wiki/Calimshan)
- S12 [Candlekeep: Netheril timeline](https://www.candlekeep.com/library/articles/time-netheril.htm)
- S13 [Mezro](https://forgottenrealms.fandom.com/wiki/Mezro)
- S14 [Atlas of Ice and Fire: Thay](https://atlasoficeandfireblog.wordpress.com/2022/10/29/nations-of-the-forgotten-realms-33-thay/)
- S15 [War of the Spider Queen](https://forgottenrealms.fandom.com/wiki/War_of_the_Spider_Queen)
- S16 [Sambar](https://forgottenrealms.fandom.com/wiki/Sambar)
- S17 [Second Sundering](https://forgottenrealms.fandom.com/wiki/Second_Sundering)

The city and homeland descriptions are my own wording from general knowledge of the setting, so they are worth a read.

## The deeper pass

- **Cormanthor's description** spoke of Myth Drannor as standing after its fall in 714. It now speaks of its broken towers from then.
- **Cormanthor is both a region and a city.** The lasting identity is now looked up by kind, so the city is not stored as the region.

## Test results

| Run | Files | Checks |
|---|---|---|
| `creator` (includes `creator-era-gating`, 3,086) | 27/27 | 6,094 passed, 0 failed |
| `creation-solidification` | 1/1 | 86 |
| `species` | 5/5 | 302 |
| `prompt` | 9/9 | 288 |
| `dming-guidance` | 1/1 | 46 |
| `review-text` | 1/1 | 20 |
| `migration` | 4/4 | 62 |
| `roleplaying` | 1/1 | 152 |
| `gameplay-loop` | 2/2 | 130 |
| `companions-lives` | 1/1 | 86 |
| `level-up-systems` | 1/1 | 216 |
| `dm-prompt` | 1/1 | passes; prints no count |

The full suite was not run. `vite build` is clean. `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before and after. Four older tests held the old counts (46 regions, 10 cities) and were updated. No live AI calls, so no voice cost; the builder's session cost cannot be measured from here.

## Not done / still open

- **Nobody has clicked through this in a real browser.** The screens were tested in a simulated one.
- **Lantan the region** is still offered from 1385 to 1487, though Sambar is not. Its dates are Zach's table.
- **"Shade" is now a place name.** A typed home using it as a capitalized word, such as "Shade Hollow", is refused until 1372.
- **The character sheet** shows neither home region nor home city, as before.
- `npm install --package-lock-only` reports audit warnings in both packages. No dependency was changed.

## Decisions made (reversible, for veto)

| Decision | Alternative | Cost to reverse |
|---|---|---|
| Home city is its own optional field; City Watch and Urchin keep their own required pick | One shared field | Medium |
| So a character can have a home city and a different watch city | Lock them together | Small |
| Offered only to Forgotten Realms characters; others still type a region | Offer to everyone | Small |
| The list is ordered by region, not cut down to it | Show only home's cities | Small |
| Lost from 1385 to 1487: Mulhorand, Unther, Evermeet, Leuthilspar, Sambar | Offer them throughout | Small |
| Cities with no founding year start at −360 | Leave the start open | Small: one number each |

## Needs Zach's decision

1. **The gate:** run `npm test`.
2. **Delhumide:** should it stay on the −360 list? One source dates its founding to −97 DR, after the campaign's start. Others say about −1500 or −1000. I kept it because your list includes it. A sourcebook would settle it.

## How to verify (http://localhost:5173)

1. New character, first screen, Forgotten Realms. The region list includes Mulhorand, Unther, Evermeet.
2. Pick Mulhorand. Under "Home city", "Close to home" shows Delhumide, Gheldaneth, Skuld.
3. Choose "Other…" and type "Waterdeep". It says no one has heard of it.
4. Pick Skuld, then choose Urchin on the Past screen. Skuld is already selected.

## Files, sizes and hashes (build commit)

| File | Bytes | SHA-256 |
|---|---|---|
| `client/package-lock.json` | 57499 | `34439d786d9802f7d6b1910bf6638a64474e94a2d2d7c118e058e42ec243b655` |
| `client/package.json` | 427 | `1d81023bf9ce4610b97555113c4b26018dfc083cc6c4fc1f45ba39f15214a9f6` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 78659 | `f9360cb5d49f94b58a609f6bd8600ff2194dbe210cc71e0e560124f92af03f40` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | 37124 | `8346570158cc31c808dc92bb4346f6d9269ea84c59b7023ba1646bb2c204831f` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | 63532 | `749f5b019046fa17027e1fa2729e97f2afe3529daa0a2799494e71647f4d0bf1` |
| `client/src/components/creator-next/stage1Persistence.js` | 44122 | `f132e264b0a26464e3994ca8da33ea33a14dfc4c81156149b28f0d8bd1a12f92` |
| `client/src/components/creator-next/stage1Validation.js` | 6591 | `5710bf21cd8ec5d4bbaee933258fb1cb1bcb1a42da886236bfb4a2c33b634665` |
| `client/src/components/creator-next/themeLocation.js` | 2801 | `1036d5b780f0fa3f51328a34577e76d6354592f8315da3a34397c410aa6bb38f` |
| `client/src/data/realmsPlaces.js` | 39310 | `968f2314c123cb5594ac7f7b9e4e272d7b544a3906d0c8a2ef12ef58a79af995` |
| `docs/pm/architecture/characters.md` | 23513 | `da648fa72d8885c051e3ce64c234226242e436e35fb6bba89705bb1dfaaaccb9` |
| `docs/pm/creator-regions-cities/BRIEF.md` | 3202 | `cca499ea518a6b22b91dd0817720e1ffa02dac1ae88f827b795eb13d01b45ba9` |
| `package-lock.json` | 124787 | `1654d6cea11634b8d9217a033024c7f40b576adea0e4791d7d3d37f8d3306b39` |
| `package.json` | 1912 | `e6df577b45f6ca725b0b7d282ee07b0ea8d7f897e7c9f6b371fc8cd9e723d87f` |
| `server/migrations/152_home_city.js` | 915 | `d44b62740e4237b7817d79652313a25f7247bf0707ff5488d5aebdf4c573102e` |
| `server/routes/character.js` | 498236 | `883a172a3763e44bf6cbb59c0440a9d78620edafc3a0c9241d580d8a9b52254f` |
| `server/services/dmPromptBuilder.js` | 237583 | `bacf9b6792351ddc29eb897f73bab8d6c0880f08ded771ced89b3762849e9674` |
| `server/services/originPlaceService.js` | 6104 | `91ed54dc36de92093fabe116b50006ed81f25b9491881bffa604decc8c5c016b` |
| `server/services/speciesService.js` | 15932 | `c8692a606474425b96a96b7269870a0722a3eb8576601272c55f87fb51594fd6` |
| `server/services/tableTalkService.js` | 32710 | `6a9e437c3a10d63eaa239acbf3021438417f87a8dbd2375135d8628ac2619930` |
| `tests/creation-solidification.test.js` | 28149 | `85b99fa95ed24a2cdf38e66526ab3f0d41d0019ec437ae168b00ea5a9c27fe6a` |
| `tests/creator-era-gating.test.js` | 28232 | `6b2c9bb5c272f8a35e1bede35c4d2ad860ad5e5dd3a42a62be281f3b44c7c1cf` |
| `tests/creator-next-stage1-origin.test.js` | 21272 | `3eb9fcb2de7c96867d32c005708760a2122803639b70255808e41f91bc70fb8b` |
| `tests/creator-test-notes-2-client.test.js` | 39130 | `3568f59e16c06a894f3935cb2bd88e1facbabc050de48009642c50b2aaa629c4` |

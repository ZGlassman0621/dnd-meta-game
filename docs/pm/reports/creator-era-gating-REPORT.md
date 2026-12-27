# creator-era-gating: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. The character creator used to offer the same 46 Forgotten Realms regions and 10 home cities whatever the year, so a character in a campaign set in −360 DR could come from Waterdeep, over a thousand years before it existed. This job makes the creator offer only the places that stand in the campaign's year, under the names they had then, described as they were then.

The dates come only from the era table in the brief. Where the table did not settle a date, the choice made is listed below.

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

- Start commit `0d5fce4`, version 1.0.310. Branch `phase-4-hybrid-combat` in `D:\DnD Meta Game\dnd-meta-game`, pulled first and already up to date. New version **1.0.311**. One migration: **146**.
- The work is commit `ae3dd5d934cf771f9bb57a23173eec931449faf2`. This report is the commit after it.
- Pushed to GitHub with this report. The push also carries **15 earlier commits** from previous jobs that had not been pushed.

## Files changed

30 files. The two that matter most are `client/src/data/realmsPlaces.js` (every place, its years, names and descriptions) and `server/services/originPlaceService.js` (which year applies, and the refusal). The full list, with size in bytes and SHA-256, is at the end.

## What was built, in play

- **The list follows the campaign's year.** At −360 the creator offers 26 regions and 4 home cities. At 1501 it offers all 46 and all 10. A place that is not there yet is simply absent: nothing is greyed out, and no year or era is mentioned to the player.
- **Names of the time.** At −360 the player sees Netheril (not Anauroch), Raumathar (not Hordelands), Jhaamdath (not Vilhon Reach), Thinguth (not Thindol) and Illusk (not Luskan).
- **The same list everywhere.** Hermit and Folk Hero pick from the regions; City Watch and Urchin pick from the home cities.
- **The server checks too.** Finishing a character who names a listed place outside its years is refused: "No one has heard of a place called Waterdeep. Choose a home from the list, or describe yours another way."
- **Typing your own home still works.** It is checked only where it names a listed place.
- **The name and the place are both kept.** A character from Illusk is stored with the name "Illusk" and the lasting identity `luskan`, so later work can tell the two are one city.
- **Existing characters are untouched.** They were not migrated, still load, and keep the home they have.
- **Which year applies.** A built campaign uses its own clock. One not built yet uses its recorded year. One with no recorded year uses the brewery campaign's, −360. Both of the campaigns now live on the PC have no recorded year, so both show the −360 list.
- **Ready for organizations.** The Arcana Unleashed groups can use the same year later. Nothing gates them yet, as the brief asked.

### The deeper pass

- **Later descriptions had the same fault.** Many places existed in an earlier age but were described by something much later, such as Cormyr by its War Wizards. 22 descriptions outside −360 were written or corrected.
- **Later Narfell was wrong at any date:** it called the demon-summoners rivals of Netheril. It now says Raumathar.
- **The example in the "type your own" box** was Baldur's Gate, which does not exist at −360. It is now "a fishing village on the Sword Coast".
- **Found, not changed:** see "Not done".

## The full −360 list, as built

"Kept" means the old description was already true of the time. "New" means it was rewritten.

### Regions (26)

| Name offered | Years of this entry | Text | Description |
|---|---|---|---|
| **Netheril** | open to −339 | new | An empire of archwizards, whose cities ride the air above a land slowly turning to desert. No realm holds more magic, or trusts it more. |
| **Calimshan** | −7800 to open | kept | An ancient desert empire of genies, assassins, and merchant princes on the southern coast, rich and decadent. |
| **Chult** | −3000 to open | kept | A jungle peninsula of dinosaurs, yuan-ti, and lost cities — deadly, wild, and full of ruins no one has mapped. |
| **Cormanthor** | −4000 to 261 | new | The great elven empire of the eastern forest, ruled by its Coronal from a shining capital grown among the trees. Few who are not elves are welcome there. |
| **Great Glacier** | −2550 to open | kept | A frozen waste at the top of the world, home to frost giants, remorhaz, and the lost cities of the ice. |
| **High Forest** | −4700 to 882 | new | One of Faerûn’s oldest forests — treants and fey beneath its great trees, and the old elven realm of Eaerlann along its rivers. |
| **Raumathar** | open to −150 | new | An empire of battle-wizards and horse soldiers on the great eastern steppe, and the bitter rival of Narfell. |
| **Kara-Tur** | −1029 to 1492 | new | The far east of Toril — the great empire of the Shou and the lands around it, with their own gods, spirits, and ways of war. |
| **Lake of Steam** | −5000 to open | kept | A volcanic region of hot springs and geysers south of Calimshan, where fire giants and azer work the forges. |
| **Lantan** | open to 1492 | new | An island of gnomish inventors, where strange machines are made — and kept secret from the mainland. |
| **Maztica** | open to open | kept | A distant continent across the western sea — jungles, feathered warriors, and gods who demand blood. |
| **Moonshae Isles** | −9800 to 1492 | new | Foggy islands off the Sword Coast, sacred to the Earthmother, where the fey of Sarifal and the elves of Synnoria keep the old woods. |
| **Narfell** | −970 to −150 | new | A cold eastern empire of demon-summoners, feared by all its neighbors, and the bitter rival of Raumathar. |
| **North** | open to open | kept | The wild north of Faerûn — frontier towns, barbarian tribes, dwarf holds, and ruins, from the Sword Coast to the Spine of the World. |
| **Rashemen** | −4963 to −150 | new | A cold, wild land caught between warring empires, where berserkers guard the passes, spirits walk, and the land itself is sacred. |
| **Ride** | open to 1492 | new | The open plains of the Ride, where horse tribes follow their herds and answer to no one. |
| **Shaar** | open to open | new | A vast southern grassland of nomadic tribes, where horses are wealth and the wind never stops. |
| **Spine of the World** | open to open | kept | The great mountain wall of the North — orc tribes, frost giants, dwarf delvings, and passes no one crosses lightly. |
| **Sword Coast** | open to 1100 | new | The long, wild coast of the west — sea cliffs, fishing villages and small towns, and deep woods where the elves still live. |
| **Tashalar** | −553 to open | kept | A hot, jungle coast south of the Shaar, where yuan-ti and lizardfolk rule the ruins and the air is thick with snakes. |
| **Thinguth** | open to 1 | kept | A jungle peninsula of lizardfolk and yuan-ti, south of Tashalar — wild, wet, and barely explored. |
| **Underdark** | open to open | kept | The lightless world below — drow cities, duergar holds, mind flayers, and caverns so deep no map reaches them. |
| **Vast** | −722 to 1492 | new | A rugged frontier of hills and old ruins on the eastern shore of the Dragon Reach. |
| **Jhaamdath** | −5800 to −255 | new | An old empire of twelve cities on the southern arm of the Sea of Fallen Stars, known for its swords and for rulers who command by strength of mind alone. |
| **Western Heartlands** | open to 1100 | new | The rolling grasslands and wild hills inland of the Sword Coast — scattered steadings, old trails, and older ruins. |
| **Zakhara** | open to 388 | new | A desert continent of genies and wandering tribes, far across the southern sea. |

### Home cities (4)

| Name offered | Years of this entry | Text | Description |
|---|---|---|---|
| **Illusk** | −2103 to 1302 | new | An old walled port at the mouth of a cold northern river, with little but wilderness for neighbors. Its folk are fishers, traders, and stubborn survivors, and those who keep the peace watch the wilds beyond the wall as closely as the streets within. You learned early to listen for the warning bell. |
| **Mithral Hall** | open to open | kept | The great dwarven hold under the Spine of the World. Its watch is a clan-warrior rotation — axe and shield, stone-trained ears, and a keen sense for which disturbance is a drunk cousin and which is something worse coming up from below. |
| **Menzoberranzan** | −3917 to open | kept | The great drow city deep in the Underdark. House-bound patrols keep a brittle, cruel peace under Lolth's priestesses; "law" bends to whichever noble is rising. You learned to read politics before you learned to walk. |
| **Calimport** | −7800 to open | kept | Sun-baked jewel of the southern coast — merchant palaces and labyrinthine slums side by side. The Pasha's watch is bought and sold like any other commodity; enforcement depends entirely on who you offended and how wealthy their family is. |

### Not offered at −360

- **Regions (20):** Aglarond, Amn, Border Kingdoms, Cormyr, Dalelands, Damara, Dragon Coast, Great Dale, Halruaa, Icewind Dale, Impiltur, Moonsea, Nelanther Isles, Sembia, Silver Marches, Tethyr, Thar, Thay, Thesk, Vaasa.
- **Cities (6):** Waterdeep, Baldur's Gate, Neverwinter, Silverymoon, Candlekeep, Athkatla.

## Every boundary the table left unsettled

Three rules were used throughout:

- When the table gives a range of years, the **end** of the range is used, so a place is never offered too early.
- A nation starts at its founding, not at the first settlement.
- When the old description speaks of something the table does not date, that description starts at **1492**, the game's own old default year. An earlier, plainer description covers the years before.

"Until" is the first year the entry no longer applies. The rows that affect −360 are marked.

| Name | From | Until | At −360 | What was unsettled, and what was chosen |
|---|---|---|---|---|
| Aglarond | 1492 | open |  | The table gives no year for the Simbul’s rule; the older description starts at 1492. |
| Amn | 1492 | open |  | The table gives no year for the Council of Six; the older description starts at 1492. |
| Netheril | open | −339 | yes | The table gives Netheril’s end but no founding: its start is left open. |
| Anauroch | 10 | 1492 |  | Between Netheril’s end (-339) and the name Anauroch (10) the table gives the land no name: nothing is offered. |
| Anauroch | 1492 | open |  | The table gives no year for the return of the City of Shade; the older description starts at 1492. |
| Border Kingdoms | 1400 | open |  | The table says "mostly 1300s/undated": the end of that century is used. |
| Calimshan | −7800 | open | yes | The table gives three years (-7800/-6060/-5005) without saying which one the name dates from: the earliest is used, the same as Calimport’s. |
| Chult | −3000 | open | yes | The settlement year is approximate (c. -3000); Mezro follows in -2637. |
| Cormanthor | 1492 | open |  | The table gives no year for the fall of Myth Drannor; the older description starts at 1492. |
| Cormyr | 1492 | open |  | The table gives no year for the Purple Dragons or the War Wizards; the older description starts at 1492. |
| Damara | 1492 | open |  | The table gives no year for the Witch-King’s fall; the older description starts at 1492. |
| Dragon Coast | −349 | open |  | The table gives its first two towns (Westgate -349, Starmantle -29) and no year for the coast’s name: Westgate’s is used. |
| Halruaa | −259 | open |  | Settled -339, but the name came somewhere in -292 to -259: the end of that range is used, and nothing is offered before it. |
| High Forest | 1492 | open |  | The table gives no year for the Emerald Enclave; the older description starts at 1492. |
| Raumathar | open | −150 | yes | The table gives Raumathar’s end but no founding: its start is left open. |
| Hordelands | −150 | open |  | The table gives no year for the name Hordelands: it is used from Raumathar’s end. |
| Icewind Dale | 1100 | open |  | The table says "Ten-Towns 1000s": the end of that century is used. |
| Impiltur | 1492 | open |  | The table gives no year for Impiltur’s wars with demons; the older description starts at 1492. |
| Kara-Tur | −1029 | 1492 | yes | A land older than its nations, but the only year in the table is the Shou empire’s: that is used. |
| Kara-Tur | 1492 | open |  | The table gives no year for Kozakura; the older description starts at 1492. |
| Lantan | open | 1492 | yes | Settled early, with no founding year in the table: its start is left open. |
| Lantan | 1492 | open |  | The table gives no year for smokepowder; the older description starts at 1492. |
| Maztica | open | open | yes | Offered as ancient land. The table’s Golden Age (400 to 1000) changes neither name nor description. |
| Moonsea | 1492 | open |  | The table gives no year for Zhentil Keep or the Zhentarim; the older description starts at 1492. |
| Moonshae Isles | −11000 | −9800 |  | Sarifal’s year is approximate (c. -11000). |
| Moonshae Isles | −9800 | 1492 | yes | Synnoria’s year is approximate (c. -9800). |
| Moonshae Isles | 1492 | open |  | The table gives no year for the coming of the Ffolk and the Northmen; the older description starts at 1492. |
| Rashemen | −150 | open |  | The table gives no year for the witches: the older description starts when the empires on either side (Narfell, Raumathar) end. |
| Ride | open | 1492 | yes | The table calls its tribes undated: its start is left open. |
| Ride | 1492 | open |  | The table gives no year for Glister; the older description starts at 1492. |
| Sembia | 913 | open |  | The table gives 885/913: the later year is used. |
| Silver Marches | 1371 | open |  | The table gives the founding and no end: it stays open. |
| Sword Coast | 1100 | open |  | The older description names Baldur’s Gate, so it starts when that city is offered. |
| Tashalar | −553 | open | yes | The table gives -583/-553: the later year is used. |
| Tethyr | 1492 | open |  | The table gives no year for Tethyr’s civil war; the older description starts at 1492. |
| Thar | 322 | open |  | The ogre kingdom is older than its only hard year, 322: that year is used. |
| Thay | 1492 | open |  | The table gives no year for Szass Tam’s rule; the older description starts at 1492. |
| Thesk | 937 | open |  | The table gives 926/937: the later year is used. |
| Thinguth | open | 1 | yes | The table says only "Thinguth pre-0": its start is left open and the name changes to Thindol at 1. |
| Vaasa | 1038 | 1492 |  | The year the ice drew back is approximate (c. 1038). |
| Vaasa | 1492 | open |  | The table gives no year for the Witch-King; the older description starts at 1492. |
| Vast | −722 | 1492 | yes | The table gives no year for the name the Vast: it is used from Yrlaphon’s end. |
| Vast | 1492 | open |  | The table gives no year for the towns of the Vast; the older description starts at 1492. |
| Vilhon Reach | 1492 | open |  | The table gives no year for the Chondathan kingdoms; the older description starts at 1492. |
| Western Heartlands | 1100 | open |  | The table puts its caravan cities in the 6th to 11th centuries: the end of that range is used. |
| Zakhara | open | 388 | yes | Offered as ancient land; its kingdoms begin in 388. |
| Baldur's Gate | 1100 | 1492 |  | The table says c. 9th to 11th century: the end of that range is used. Gray Harbor, the village before it, has no years at all and is never offered. |
| Baldur's Gate | 1492 | open |  | The table gives no year for the Flaming Fist; the older description starts at 1492. |
| Neverwinter | 1492 | open |  | The table gives no year for Neverwinter’s cataclysm; the older description starts at 1492. |
| Mithral Hall | open | open | yes | No founding year, and none for its abandonment after Shimmergloom (only the reclaiming, 1356): it is offered in every year until the abandonment is dated. |
| Candlekeep | −200 | open |  | The founding year is approximate (c. -200). |
| Athkatla | 100 | 1492 |  | The founding year is approximate (c. 100). |
| Athkatla | 1492 | open |  | The table gives no year for the Cowled Wizards or the Council of Six; the older description starts at 1492. |

Two more where the table gave two different events and one was picked:

- **Impiltur** starts at −74, the kingdom, not −135, the settlement.
- **Damara** starts at 1075, the kingdom, not 1038, when the ice drew back.

## Every description rewritten

**For −360 (17):** Netheril, Cormanthor, High Forest, Raumathar, Kara-Tur, Lantan, Moonshae Isles, Narfell, Rashemen, Ride, Shaar, Sword Coast, Vast, Jhaamdath, Western Heartlands, Zakhara, Illusk. Their text is in the tables above, marked "new".

**For other years (22):**

| Name | Years | Description |
|---|---|---|
| Aglarond | 1065 to 1492 | A forested peninsula kingdom of half-elves on the Sea of Fallen Stars. |
| Amn | 460 to 1492 | A merchant nation south of the Sword Coast, where gold matters more than gods or kings. |
| Anauroch | 10 to 1492 | The Great Desert — the buried ruins of fallen Netheril under endless sand. |
| Cormanthor | 261 to 1492 | The ancient elven forest, and in it Myth Drannor — the greatest elven city ever built. |
| Cormyr | 26 to 1492 | The Forest Kingdom — a land of deep woods and sworn knights, loyal to its crown. |
| Dalelands | 1 to 348 | A loose confederation of farming dales at the forest’s edge — peaceful villages, old woods, and trouble from every direction. |
| Damara | 1075 to 1492 | A cold northern kingdom on the frontier of the Great Glacier — hard people, harder winters. |
| High Forest | open to −4700 | One of Faerûn’s oldest forests — trees past counting, and the treants and fey who tend them. |
| High Forest | 882 to 1492 | One of Faerûn’s oldest forests — ancient elven ruins, treants, and fey. |
| Impiltur | −74 to 1492 | A proud kingdom on the Easting Reach, whose knights hold the line against the wild lands around it. |
| Moonsea | 348 to 1492 | A hard, cold land around a black lake, where a handful of rough towns answer to no one. |
| Moonshae Isles | −11000 to −9800 | Foggy islands off the Sword Coast, sacred to the Earthmother, where the fey of Sarifal keep the old woods. |
| Narfell | −150 to open | A cold, broken land of ruins and tribes — once the empire of demon-summoning rivals to Raumathar, now little more than its bones. |
| Tethyr | −212 to 1492 | A kingdom of forests and plains in the southwest, home to the great Forest of Tethir. |
| Thay | 922 to 1492 | A magocracy of Red Wizards — slavers and schemers — ruling from behind its plateau. |
| Vaasa | 1038 to 1492 | A cold, grim land of monsters under the edge of the Great Glacier. |
| Yrlaphon | −1535 to −722 | A rugged realm on the eastern shore of the Dragon Reach. |
| Vilhon Reach | −255 to 1492 | A region of ports and river towns around the Vilhon Reach, where trade and intrigue run deep. |
| Nimoar's Hold | 882 to 1032 | A timber hold above a fine deep harbor, held by Nimoar’s people against everything that wants it. Its watch is whoever is awake with a spear, and you learned young which noises in the dark matter. |
| Baldur's Gate | 1100 to 1492 | A sprawling port city divided between the wealthy Upper City and the rougher Lower City below, where a harsh, pragmatic peace is kept among dockhands, sellswords, and traders. |
| Neverwinter | 87 to 1492 | The jewel of the Sword Coast, a port kept warm by hot springs through the worst of the northern winter. Its guard walks well-kept streets and knows the craftsfolk by name. |
| Athkatla | 100 to 1492 | The City of Coin, a busy port where everything has its price and crime is only one more thing to be taxed. You learned that gold rewrites most laws before sunrise. |

The dates are the table's. The wording was written by the builder from general knowledge of the setting, so it is worth a read.

## Test results

- **Full suite: 352 of 352 files green, 29,875 checks passed, 0 failed.** It was run as ten copies of the repo side by side, each running `npm test` on its own share of the files against its own throwaway database. It took 2 minutes 19 seconds.
- **New suite, `creator-era-gating`: 1,965 checks,** all passing. It covers the lists at several years, the names, the descriptions, the refusal, typed homes, old characters and the creator page itself.
- **An earlier full run was not clean:** 14 copies at once, 2 files red. Both were followed up.
  - `gameplay-loop`: a dropped local connection while the PC was overloaded. It passed 4 of 4 reruns and the clean run.
  - `loot-dealings`: a **chance failure still in the suite**. It failed once more in 16 reruns of this version; the version before this job passed 8 of 8, too few to show the fault is older. This job changes no loot code. In the second failure the dealer happened to stock the same cloak the test was trading away, which the test does not allow for. The first failure involved a different item, and its cause was not found.
- **Windows crashes:** six files hit the known Windows crash partway and passed on the suite's own retry. One more crashed on exit after all its checks had passed.
- **Existing tests:** seven suites that expected the old fixed list were updated to the new one, and one test helper gained a stand-in for page scrolling.
- **Client build:** clean. **Lint** on `character.js`: 5 errors and 6 warnings, the same count as before this job.
- **Imports:** 390 named imports in the changed files checked, none missing.
- **Not done:** nobody has clicked through this in a real browser. The creator page was tested in a simulated one.

### Throwaway proof

`local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before the first suite and after the last.

## Cost and usage

No live AI calls were made, so $0 of voice cost. The builder's own session cost cannot be measured from here.

## Not done / still open

- **`loot-dealings` can fail by chance.** If Zach's run shows only that file red, run it again.
- **Changing a character's campaign is not re-checked.** A new character joins the most recent active campaign when first saved, and that year is used. Moving them to a campaign in another year does not check their home again.
- **Hermit and Folk Hero with a typed-in setting:** no list is offered, but the server still asks for a pick. This is an older fault.
- **One organization description mentions the Harpers** ("Harpers-like", under City). Organizations were out of scope.
- **Some 1492 descriptions mix ages** or are loose on geography. They were kept as they stood.
- **The campaign start picker** still lists its fixed places. The brief left campaign start out.

## Decisions made (reversible, for veto)

| Decision | Cost to reverse |
|---|---|
| Undated later-age text starts at 1492 | Small: one number, or one per place as dates are ruled |
| A range of years starts at its end | Small: one number per place |
| Mithral Hall is offered in every year, −360 included, until its abandonment is dated | Small: one number |
| Netheril, Raumathar, Lantan, the Ride and Thinguth have no start year | Small: one number each |
| A typed home that names an absent place is refused even inside a longer phrase, such as "the shore of the Moonsea" at −360 | Small: one function |
| A finished character keeps their home when the years pass its name | Small: one check |
| A campaign with no recorded year counts as −360 | Small: one line |
| The server checks that a named place is there in that year, not that the home came from the list | Small: one function |

## Needs Zach's decision

1. **The gate:** run `npm test`.
2. **Dates, only if any of the choices above is wrong.** The ones that could change the −360 list are Mithral Hall (offered, no dates known), Gray Harbor (the village before Baldur's Gate, not offered because it has no dates), the name "the Vast" (used, but undated), and the five places with no start year. The rest can wait for a campaign in a later year.

## Verification evidence

- Commit `ae3dd5d934cf771f9bb57a23173eec931449faf2`, branch `phase-4-hybrid-combat`, `D:\DnD Meta Game\dnd-meta-game`.

**To see it at http://localhost:5173:**

1. Start the game as usual and open the character creator for a new character.
2. On the first stage choose Forgotten Realms and open the region list. It should show the 26 names above, with Netheril and Raumathar, and no Cormyr or Waterdeep.
3. Choose to type your own home and enter "Cormyr". It should say no one has heard of it. Enter "a fishing village" and it should be accepted.
4. Choose the Urchin or City Watch theme. The home cities should be Calimport, Illusk, Menzoberranzan, Mithral Hall.
5. Open an existing character. Their home should be unchanged.

### Files, sizes and hashes

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 95068 | `fe2d47f8ae6d9745782def97162ac07b44e368a4195d9a4dfa8191f1d222d64b` |
| `client/package-lock.json` | edited | 57499 | `6e0ca9f7ed956b788f2ed93d747fd668e27e18fac4f9296849d7c86e6ff381f3` |
| `client/package.json` | edited | 427 | `e41349566c09d7d9245f154bc12f8668e402e7f51732b4d76a4f5a9945db8d7b` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 27008 | `e72dffd1d32fa1e21f4976b03b7d02fb7b75e3e4876d4654e1c3951b8dbe1987` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 75685 | `88e002a32d5a998cda695c15e50589a453ec26d842d48cc7699648f05258380d` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | edited | 34109 | `30f91afcd5d8253878b2edfe45c8dc4851c1c925785bb86cf3225e6fb1e38719` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 60561 | `506868970a2da601f0111588ea94e9eecba633a9f0109ee68cb32a849263274a` |
| `client/src/components/creator-next/ThemePathChoices.jsx` | edited | 2841 | `3a1071f8d954bc3a7a16b34499435041f880d5ec47c2b7e7c91350bc777208d8` |
| `client/src/components/creator-next/stage1Validation.js` | edited | 6496 | `772fc20804601cc50fa22bc9929ef6f6133a6f48474f11079812a79ae6533074` |
| `client/src/components/creator-next/themeLocation.js` | edited | 2543 | `4119f3b1a850254f169c3003766ae174480d65ea90533f3cf20f762261759f4f` |
| `client/src/data/forgottenRealmsRegions.js` | deleted | | |
| `client/src/data/originSettings.js` | edited | 42829 | `c0b5ab1b5d655c4b1b3f9468c6dc13f2bb85308e5ffc3b1110108fe9c5f98b40` |
| `client/src/data/realmsPlaces.js` | new | 29183 | `7ed27372f2ef1c8cfc7c9e3d8faae326d3c1d6713ad99f1d13e4c6669d9c5315` |
| `docs/pm/creator-era-gating/BRIEF.md` | new | 9732 | `2d22d7f13c4a0478a250333111d7f435170cfd0e4555677ffa665be0559e6344` |
| `package-lock.json` | edited | 124787 | `127e2c009e7fee0bb4c08e55e516134c3a05636eda27ab827e8b19535ccb56e3` |
| `package.json` | edited | 1912 | `c2a83372bb47e7dc41fb839ceb4089b77526d97c85563f39bdec6ffc147385ea` |
| `server/data/themes.js` | edited | 98345 | `55e8558b4172d5852451fc4869e2b2ccd1a6c3fff485d38624423ae2fb1e2c9e` |
| `server/migrations/146_origin_place_identity.js` | new | 1107 | `4e632eb8ebb366492efdfd10d4d261b0ee2a7eb9801b600657498e6e919c3ecd` |
| `server/routes/character.js` | edited | 473563 | `bbb54b7b4d5738b150bfe1c7562959756a2bd50757cf510c8fda1943c19c0fec` |
| `server/services/originPlaceService.js` | new | 4545 | `8804e2a7f35fd6647ff0a9266f97fccd1b58e5f88509320d52173a12ae10e7c8` |
| `server/services/themeService.js` | edited | 6505 | `77fb349c0162da79482eb088406bdeeebf0786d128aa782921bb3f3c75b728fa` |
| `tests/creation-solidification.test.js` | edited | 28149 | `dda30d77df9b96f331814549eb38e68dc41e49300eb4029b155f8545e97b3c0b` |
| `tests/creator-era-gating.test.js` | new | 20872 | `454c125ca18ad65680048d02ae97196961e75bc02b64d3b9e8c60439891e3ee3` |
| `tests/creator-next-stage1-origin.test.js` | edited | 21272 | `dd03de6426a413d3ee44a0ec5ee8ec2cb5af1d9ee26503d728252410efbb4792` |
| `tests/creator-next-stage3.test.js` | edited | 48350 | `4420043ed70a117e12a619bdf892f637feeeef7e90534d557354a9cff34d25d8` |
| `tests/creator-scores-above-18-save.test.js` | edited | 9388 | `4e6be77dafef17e95d039fa31d227be14f3e82ac89e2e19f3b0930abd54685be` |
| `tests/creator-test-notes-2-client.test.js` | edited | 38973 | `b602312427a29fc7901fb3750bd8d8fb4b51c1936d8a2e67176510c95f429076` |
| `tests/creator-test-notes-2-server.test.js` | edited | 37169 | `e6728bf38103f12f7874e37be242df8829fc2c3fb2902734f6156e154acde840` |
| `tests/helpers/clientHarness.js` | edited | 5087 | `f8fecd6df366edf813dabc3136da0ceda9e02a76f7c7aabe984dcdbb5ddba6c6` |
| `tests/review-text.test.js` | edited | 4806 | `736c551562a1e3836b1473d4ee2dfc9b1951c6b9779fb4baf64e25b4803d1666` |

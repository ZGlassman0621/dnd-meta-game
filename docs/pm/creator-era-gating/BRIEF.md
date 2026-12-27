# Brief — creator-era-gating: origin locations exist in the campaign year, under their era name

Place at `docs/pm/creator-era-gating/BRIEF.md`. Report to `docs/pm/reports/creator-era-gating-REPORT.md`.
Run with **Opus 5.6** (data modelling across creator client + server validation).
PC working copy `D:\DnD Meta Game`; pull the working branch first, never stale main.

## Goal (in play)
A character created for a campaign in −360 DR can only come from places that exist in −360 DR, and those places carry the names they carried then. No Waterdeep street urchin twelve centuries before Waterdeep. No Amn, Cormyr, or Thay before those nations exist. Cormanthor is the elven empire, Illusk is not yet Luskan, Jhaamdath still stands on the Vilhon Reach, and Netheril has twenty-one years left. As the campaign year moves forward across generations, places appear, fall, and change names accordingly.

## Background
- Creator origin today: 14 Homelands; Forgotten Realms offers 46 regions (`client/src/data/forgottenRealmsRegions.js`, regions per setting in `client/src/data/originSettings.js`); City Watch and Urchin themes additionally offer 10 home cities (`server/data/themes.js`, FR_HOME_CITIES: Waterdeep, Baldur's Gate, Neverwinter, Luskan, Silverymoon, Mithral Hall, Candlekeep, Menzoberranzan, Calimport, Athkatla). Hermit and Folk Hero take a region pick. No era check exists anywhere; server holds no location list (presence/explanation only).
- Campaigns open 1 Hammer, −360 DR (A Most Potent Brew retconned there, Zach 2026-12-22). The creator must take the campaign's active year into account (Zach, 2026-12-26, organization ruling; extended to locations 2026-12-27).
- Era dates below were supplied by Zach 2026-12-27 from his research. They are the data for this job; do not substitute remembered dates. Where a date is approximate or absent, it is marked — do not invent precision.

## Decisions already made (not re-decided)
- Locations are named appropriately for their era (Zach, 2026-12-27).
- A character cannot belong to a location that does not exist in the campaign year; for the MVP that year is −360 DR (Zach, 2026-12-27).
- Same principle for organizations (Zach, 2026-12-26) — organization gating itself is NOT this job (Arcana Unleashed factions pending Zach's separate ruling), but build the year mechanism so organization options can ride it later.
- Player text is never silently cut; custom/free-text origin stays possible with its explanation, era-checked only where a listed place is named (standing creator rulings).
- Creator copy stays fully in-universe: no years, no "era", no meta language in player-facing text. A place that does not exist yet simply is not offered; no grayed tile explaining why.

## What to build
1. **Era data for listed places.** Every Forgotten Realms region (46) and home city (10) gets existence spans with contemporary names: each span has a name, a start year, and an end year (open-ended allowed). A place may have several spans (founding, rename, fall, refounding). Geographic regions that exist as land before any nation (e.g. the Sword Coast, the High Forest) exist from deep antiquity under their geographic name; nations exist from their founding. Encode from the table below; flag in the report any entry where the table does not settle a span boundary.
2. **Year-parameterized offering.** Creator origin picks (region, theme location, home city) offer only places whose span covers the campaign's active year, displayed under the span's contemporary name. The year comes from the campaign being created for; default −360 DR for a new MVP campaign. Do not hardcode −360 as the only year — later generations must work by data alone.
3. **Server validation.** Commit rejects a listed origin place that does not exist in the campaign year, and stores the contemporary name plus a stable place identity so a character from Illusk is still from that city when it becomes Luskan. Existing test characters are test data; do not migrate them, but do not break loading them.
4. **Descriptions follow the era.** Region/city descriptions shown in the creator must not describe a later age (no Flaming Fist in a −360 description, because Baldur's Gate is not offered at all; Illusk's description is Illusk's, not Luskan's pirate haven). Rewrite descriptions for places offered at −360 where the current text is era-wrong; keep later-era text attached to its span.

### Era table (Zach-supplied, 2026-12-27; DR years, negative = before Dale Reckoning)
Home cities: Calimport −7800– ; Menzoberranzan −3917– ; Mithral Hall pre-0 (no exact year; abandoned after Shimmergloom, reclaimed 1356 — treat as existing at −360, flag the abandonment span as unsettled); Illusk −2103–1302, then Luskan 1302– ; Candlekeep c. −200– ; Neverwinter 87– ; Athkatla c. 100– ; Silverymoon 637– ; Waterdeep: Nimoar's Hold 882–1032, Waterdeep 1032– ; Baldur's Gate c. 9th–11th century (no exact year; Gray Harbor village before — not offered at −360 either way).
Regions (earliest anchor; nation founding where that is what the name means): Aglarond 1065; Amn 460 (Athkatla 100); Anauroch: desert from −461, name from 10, Netheril stands until −339 (at −360 the offered name is Netheril, not Anauroch); Border Kingdoms micro-realms mostly 1300s/undated (not offered at −360); Calimshan −7800/−6060/−5005; Chult settlement c. −3000, Mezro −2637; Cormanthor empire −4000, capital −3983, city renamed Myth Drannor 261; Cormyr 26; Dalelands Compact 1 (settlement pre-1, not offered at −360 as Dalelands); Damara under glacier until 1038, kingdom 1075; Dragon Coast Westgate −349, Starmantle −29 (not offered at −360); Great Dale settlement −255 (not offered at −360); Great Glacier −2550; Halruaa −339, name −292…−259 (not offered at −360); High Forest ancient (Eaerlann −4700–882); Hordelands: Raumathar until −150; Icewind Dale Ten-Towns 1000s (not offered at −360); Impiltur settlement −135, kingdom −74 (not offered at −360); Kara-Tur Shou empire −1029; Lake of Steam Ankhapur −5000; Lantan settled early, no founding date (offered at −360, flagged unsettled); Maztica ancient land, Golden Age 400–1000 (offered at −360 as land, flagged); Moonsea Northkeep 348 (not offered at −360); Moonshae Isles Sarifal c. −11000, Synnoria c. −9800; Narfell empire −970…−150; Nelanther pirate founding −54 (not offered at −360); the North: Delzoun −3900, Illefarn −1100; Rashemen −4963; the Ride undated tribes (offered at −360, flagged); Sembia 885/913; the Shaar ancient; Silver Marches confederation 1371; Spine of the World ancient (Delzoun holds); Sword Coast geographic, Illefarn −1100; Tashalar −583/−553; Tethyr kingdom −212 (not offered at −360); Thar ogre kingdom, hard date 322 (not offered at −360 as a human origin); Thay 922; Thesk 926/937; Thindol Thinguth pre-0; Underdark ancient, Menzoberranzan −3917; Vaasa under ice until c. 1038; the Vast Yrlaphon −1535…−722; Vilhon Reach: Jhaamdath −5800…−255 (at −360 the offered name is Jhaamdath); Western Heartlands geographic, caravan cities 6th–11th century; Zakhara land ancient, kingdoms 388+ (offered at −360 as land, flagged).

### Acceptance at −360 DR
Offered home cities: Calimport, Menzoberranzan, Mithral Hall, Illusk. Not offered: Waterdeep, Baldur's Gate, Neverwinter, Luskan (that name), Silverymoon, Candlekeep, Athkatla.
Offered regions include Cormanthor, Netheril (not Anauroch), Jhaamdath (not Vilhon Reach as a nation name), Calimshan, Chult, Rashemen, Tashalar, Kara-Tur, the North, Sword Coast, High Forest, Underdark, and the other ancient/geographic entries above. Not offered: Aglarond, Amn, Border Kingdoms, Cormyr, Dalelands, Damara, Dragon Coast, Great Dale, Halruaa, Icewind Dale, Impiltur, Moonsea, Nelanther Isles, Sembia, Silver Marches, Tethyr, Thar, Thay, Thesk, Vaasa.

## Out of scope
- Arcana Unleashed factions/backgrounds and organization gating (Zach's ruling pending).
- Non-Realms Homeland region era data (other worlds have their own presents; separate job).
- Deity era status (separate, parked).
- Renaming places in play as years pass mid-campaign (data spans only; display switching is a later job).
- Any change to campaign start (still 1 Hammer, −360 DR, brewery).

## Acceptance criteria
- At −360 DR the creator offers exactly the acceptance lists above, under contemporary names, with era-true descriptions.
- A later year (test at 1501 DR) offers the modern names: Luskan, Waterdeep, Baldur's Gate, Amn, Cormyr, Thay, Silver Marches, Myth Drannor's region as Cormanthor/Myth Drannor per span data.
- Server commit rejects a listed place outside its span for the campaign year; custom origin with explanation still commits.
- Stored origin keeps stable place identity across renames.
- No player-facing meta language (no years/era talk) in creator copy.
- Deeper pass (standing rule, Zach 2026-12-26): when this pass finds obvious errors that can be corrected, find additional errors of the same kind and fix them in this job; report what the deeper pass found.

## Verification
Run the full `npm test` yourself; green means the whole suite green, not only touched suites. Static-check every named import against the target module's exports (`node --check` proves syntax only). Test asserts on rolled outcomes model every branch. Report exact suite/assertion counts.

## Report
Standard §3 format. Additionally: the full −360 offered list as built (regions + cities, contemporary names), every span boundary the table left unsettled and what you chose, and every description rewritten for era truth.

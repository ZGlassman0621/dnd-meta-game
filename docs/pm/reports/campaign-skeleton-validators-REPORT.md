# Report — campaign-skeleton-validators: the campaign skeleton, slot formats, and validators

Builder: Claude Code (Opus 5.5). Brief: `docs/pm/campaign-skeleton-validators/BRIEF.md` (2026-11-29).
Branch `phase-4-hybrid-combat`, PC repo `E:\DnD Meta Game\dnd-meta-game`. Built on head `8bd62098a82737609c8bd84ad63aee9424bdacdc`, version 1.0.232 ("Already up to date").

## Understanding

**The project in play terms.** A solo D&D 2024 "forever game": one player character, with the Dungeon Master and everyone else played by one local model (gemma4:12b, offline). The game must one day build its own campaigns inside that model.

**This job in play terms.** Today's campaign builder asks the model for a whole campaign at once and stores what comes back almost unchecked. This job builds the checking machinery for its replacement. Code decides what a chapter is: its levels, its fight budget, its quests, its people, and who is secretly lying. Every piece has a fixed shape. Every piece is accepted, or refused with named reasons. No model is called, and the player sees no change.

**Where the live code disagrees with the brief:**

| # | Brief | Live code |
|---|---|---|
| 1 | Reuse the complexity-tier roller "where it fits" | `npcComplexityService.js:37` is unseeded, and importing the module opens the database. I reused its **odds**, not its call. A test drives the live roller through all 100 faces of its d100 and compares every one. |
| 2 | Tiers "significant / personal motive / nothing" | The live names are `significant` / `minor` / `surface`. I kept the live names. |
| 3 | Place names come "from the name dealer" | **The dealer has only people's names, and the repo has no place-name bank.** See Decision 1. |
| 4 | "Existing location types" | There is no one list. The database column is free text (`001_initial_schema.js:435`), and two lists disagree (`locationGenerator.js:96`, `LocationsPage.jsx:315`). I used their union, pinned by a test. |
| 5 | Every name must carry a dealt reference; the shapes must also hold a converted seed | A seed brings its own names. An outline may fix a name, and that name joins the chapter's name list, marked `source: 'outline'`. A name made up by the model still fails. |
| 6 | Loot "commons heaviest" | Rarity order, opening levels and weights exist but are not exported (`merchantLootTables.js:559`, `:572-589`). I mirrored them, pinned by a test. |
| 7 | Reuse the dungeon's numbers | Reused. **Caution:** that module's own note says they are "the long-standing DMG table values; confirm against the 2024 DMG" (`dungeonSkeletonService.js:38-45`). I found no such confirmation. See Still open. |

The brief's other anchors are right at this head.

## Verdict

**BUILT + GREEN.** 277/277 files, 22,078 assertions, 0 failed on my run. Not a gate.

## Files changed

All new. No existing file was edited. No migrations, routes, prompts or storage. No version bump (Decision 8).

| File | Bytes | SHA-256 |
|---|---|---|
| `server/services/campaignBuilder/catalogs.js` | 8,135 | `86b78a657394f0aa409456e60d2b952baf352a9320878791c147289836404c93` |
| `server/services/campaignBuilder/seededRoller.js` | 2,351 | `1b178d92cbd60ad0c032bec91a2d20df227fb30e70f665b699b054fc5536ddce` |
| `server/services/campaignBuilder/skeleton.js` | 20,842 | `b5e8eda803e30b09d919be3a4e3dd9c0832134840fcb5a71334eb7744d23e453` |
| `server/services/campaignBuilder/slotFormats.js` | 3,636 | `1c07f994ff2fd696ad7a7a9085f19819c31edfed1d1c2fd765863694bac71b7b` |
| `server/services/campaignBuilder/templates.js` | 5,822 | `6cfb44ecce379bc030f561ca88c1c3e12e87fd62ea1933eb9f1cec1c8bccc974` |
| `server/services/campaignBuilder/validators.js` | 26,764 | `295b5bfc4c19d85328fa47da8408a03c30a76704a110843621ef267e3d8bdd1f` |
| `tests/campaign-builder-skeleton.test.js` | 23,970 | `ce516139ad184e07d4f4789d984957f0bcd407f173a5df68c2fcb8fbf64ded40` |
| `tests/campaign-builder-validators.test.js` | 25,100 | `16463ae4226e78f1dcd48b9f817c44ab6d1fa0c10044aee237fc784e35681733` |
| `tests/campaign-builder-templates.test.js` | 6,749 | `bfd38e6fe187dfd07742d2eded089f55d7b5c8b9b6e4f1b2093e2601564d35d8` |
| `docs/pm/campaign-skeleton-validators/BRIEF.md` | 15,229 | `0742461f2101f34f15de3619250c3f1ed79d2b8f4c25954e98fbd08d61c7b601` |
| `docs/pm/reports/campaign-skeleton-validators-REPORT.md` | this file | cannot carry its own hash |

Hashes are of the working files. Two untracked items that are not mine (`docs/pm/reports/tooltips-current-REPORT.md`, `docs/pm/tooltips-current/`) were left alone.

`server/services/` was flat until now. I used the folder the brief suggested.

## What was built (in play)

The player experiences nothing new. **Nothing in the game imports these modules yet** (search for `campaignBuilder` imports in `server/` and `client/src/` outside the folder: no hits). What the engine can now do:

**1. Roll a campaign's skeleton.** Given a level range, a year, a region and a seed, it returns chapters. Each chapter has:
- its levels, its total fight budget and its largest single fight;
- one main quest and one to three side quests, each marked refusable or not;
- four to six people with roles, who is recruitable, and who is hiding something;
- the secrets, who holds each, and the earliest chapter each may come out;
- three or four places, a loot budget, and a dealt name for every person and place.

The same seed always gives the same skeleton. An outline can fix any of this. A fixed entry says it was fixed, and **fixing one person leaves everyone else's rolls alone**.

**2. Check a filled piece.** There is one validator each for quests, people, places and chapters, plus one for the skeleton. A failure names the rule, the field and the reason, worded so the next job can quote it back to the model. The chapter validator is the final gate. It re-checks every piece, then the totals no single piece can see: all fights together, all rewards together, required encounters present.

**3. Refusal means re-approach.** A quest holds a list of ways in. A refused way in stays on record as `refused` and a new one is added to the same quest. A quest whose ways in are all refused fails as `quest.no_open_approach`, which tells the next job to write another. Refusal as a chapter's exit fails by name.

**4. Fill any slot from a template.** When the model cannot, a plain, valid, clearly marked filling exists for every slot.

**An outline mistake is an error, never ignored.** A misspelled key, an impossible band, or a required monster too strong for the chapter stops the roll with a message.

## Test results

**Full `npm test`: Files 277/277 green, assertions 22,078 passed, 0 failed.** The previous run (campaign-builder-audit) was 274 files and 20,666. The three new files add 1,413 assertions. The other −1 is Windows runner accounting: files it labels `pass*` carry no count, and which files do varies by run.

| New suite | Assertions |
|---|---|
| `campaign-builder-skeleton` | 529 / 529 |
| `campaign-builder-validators` | 360 / 360 |
| `campaign-builder-templates` | 524 / 524 |

Windows notes from that run: `class-audit-severe-seven`, `levelup-subclass-prompts` and `paladin-l1-cap` were retried once after a native crash and passed. `lair-durability`, `set-cover-feature` and `xanathar-names` counted `pass*`. None is a suite of this job.

**What the tests establish, beyond the brief's list:**
- **All 104 named failures are produced**, each from a piece that breaks exactly one rule. The suite checks its own coverage and fails if a code is added without a test. Three carry a second code by nature, and the test states both: `chapter.list_as_text` and `chapter.too_few` (with no ids listed, slots are missing too) and `chapter.piece_invalid` (the piece reports its own failure).
- **The validators were broken on purpose.** I disabled each failure line one at a time (71 of them) and ran the suite. One gap turned up (`knowledgeFlags` sent as an object) and now has a test. Every line disabled is caught. This was a one-off script, not a counted test.
- **Junk cannot crash a validator.** 15 kinds of junk in every top-level field of every format: no crash, none accepted where not legal.
- **Templates:** 80 rolled campaigns across all 20 levels and party sizes 1-5, plus 12 awkward outlines at 5 seeds each. More than 3,000 pieces, all passing.
- **Agenda odds** over 400 seeded campaigns (more than 5,000 people): each tier within 2 points of 20 / 60 / 20.

**Audit poison cases, each a test:** a list sent as text (`chapter.list_as_text`, `place.list_as_text`, `quest.list_as_text`, `person.list_as_text`); a dangling reference; an over-budget danger; a secret with no flags; a missing refusal branch; also an empty plan, a wrapped plan, and a person made of spread letters.

**Static import check** (required by the handoff): 83 named imports in the nine new code files checked against their targets' `export` lines, 0 missing. `eslint server/services/campaignBuilder`: clean.

## Budget numbers and their sources

**Encounter budget: one default dungeon for each level in the chapter's band.** The number is not copied. The code runs `generateSkeleton` (`dungeonSkeletonService.js:85`) and adds up its rooms' budgets (`budgetForRole`, `:63-71`; thresholds `:46-57`). Its default room count (`:87`) sets how many fights that is. Why this multiple: the dungeon budget is per room, and one whole default dungeon is the only larger unit the live code already defines, so no new number is needed. A test compares against a randomly rolled dungeon at all 20 levels for party sizes 1, 2 and 4.

**Largest single fight:** the boss-room budget at the band's top level (`budgetForRole('boss', …)`). The brief asks for strength "inside the chapter budget"; a chapter-sized total alone would let one monster spend it all, which is the audit's level-1 "Orc War-Chief".

| Level | Dungeon, party of 1 | Largest fight | Dungeon, party of 4 | Largest fight |
|---|---|---|---|---|
| 1 | 350 | 100 | 1,400 | 400 |
| 2 | 700 | 200 | 2,800 | 800 |
| 3 | 1,300 | 400 | 5,200 | 1,600 |
| 4 | 2,250 | 500 | 9,000 | 2,000 |
| 5 | 5,100 | 1,100 | 20,400 | 4,400 |
| 6 | 6,800 | 1,400 | 27,200 | 5,600 |
| 10 | 18,400 | 2,800 | 73,600 | 11,200 |
| 20 | 86,800 | 12,700 | 347,200 | 50,800 |

Party size follows the live rule, 1 + active companions (`dungeonGenerationService.js:122`). It is an input, with a default of 1.

**Check difficulty by level** (pairing is Decision 2):

| Levels | Allowed | Source |
|---|---|---|
| 1-4 | 5-15 | Level tiers: `dungeonContentService.js:164` (`trapTierForLevel`). Numbers: the live DM prompt's ladder, `dmPromptBuilder.js:2245-2250`. 30 is "reserve for the legendary" and never in band. |
| 5-10 | 5-20 | same |
| 11-20 | 5-25 | same |

A test confirms every live trap difficulty (`TRAP_TIERS`, `:158`) sits inside its own tier's band.

**Loot:** rarities open at levels 1 / 3 / 5 / 9 / 13 and weigh 6 / 3 / 1 / 0.5 / 0.25, from `merchantLootTables.js:572-589`. One pick per quest, at the band's lowest level; commons are then topped up so they are always strictly the most numerous.

**Agenda tiers:** 20 / 60 / 20, `npcComplexityService.js:37-42`.

**Counts with no source in code or brief** (my own dials, Decision 3): side quests 1d3; people 3 + 1d3; places 2 + 1d2.

## No hardcoded era, region or faction

Scope: `server/services/campaignBuilder/` (6 files). Run by hand, and also a counted test.

| Pattern | Result |
|---|---|
| `\b1[0-9]{3}\b` or `\bDR\b` | no hits |
| `Forgotten Realms`, `Faer[uû]n`, `Sword Coast`, `Moonsea`, `Waterdeep`, `Baldur`, `Cormyr`, `Dalelands`, `Thay`, `Zhent`, `Harper`, `Red Wizard`, `Cult of`, `Alliance`, `Enclave`, `Embervale`, `Potent Brew` (any case) | no hits |
| `database.js`, `Math.random`, `llm.js`, `loggedChat`, `fetch(` (counted test) | no hits |

Pass-through test: years 1, 777, 1492 and −340 with two regions come out unchanged on the skeleton and every chapter, and changing only the year changes nothing else.

## Cost and usage

Not measurable from inside the session. No model calls.

## Not done / still open

- **2024 confirmation of the encounter thresholds.** The dungeon module's numbers carry its own unconfirmed note (Understanding, row 7). This job now builds on them too. What resolves it: the 2024 Dungeon Master's Guide encounter-building table.
- **No place-name bank** (Decision 1). What resolves it: a list of place names.
- **An old monster-data caveat applies.** `bestiaryData.js` marks 23 entries `provisional` in its header. The validators accept them.
- **Solo budgets are tight at levels 1-2:** one fight may be at most 100 XP, then 200. That is what the reused table gives for a party of one. An outline can raise it (`encounterBudgetXp`, `encounterCapXp`). This matters for converting a seed written for a larger party.
- **Seed monsters must be in the bestiary.** A converted seed that uses any other creature will fail until it is mapped to one.
- **Not exercised by anything yet:** real model output. That is the next job.
- **No :5173 check:** nothing visible changed.
- Jobs 2-6 not started.

## Decisions made (reversible, for veto)

1. **Place names are dealt family or clan names** (or a personal name where the table has none), used alone: a cave called "Forcas", a temple called "Tsukiko". Every one is a real bank name, and none is invented, but many read as a person's name. Reversal: point one function (`createNameDealer`) at a place bank when one exists.
2. **Difficulty ceilings of 15 / 20 / 25** pair existing numbers with existing level tiers. The pairing is mine. Reversal: one line in `catalogs.js`.
3. **Slot counts** (1d3, 3+1d3, 2+1d2), a patron and a rival in every chapter, a settlement and a dangerous site in every chapter. Reversal: a few numbers in `skeleton.js`; outlines can already override the counts.
4. **Main quests cannot be refused outright; side quests can.** Either way a single approach can be refused and replaced. An outline can flip both. Reversal: one expression.
5. **A significant secret may come out in any chapter from its own onward (rolled); a personal motive may come out in its own chapter.** Reversal: one expression.
6. **The largest-single-fight cap** (see Budget numbers). It also applies to a rival's or enemy's stat block, and those count toward the chapter total; a friendly person's does not. Reversal: remove one check in each of two validators.
7. **Unknown fields fail, and a secret's holder must be flagged as knowing it.** Both stricter than the brief's minimum, so a price or a stray note cannot ride in unseen. Reversal: remove either check.
8. **No version bump and no CLAUDE.md edit.** CLAUDE.md asks for a bump on jobs that change the app; this brief allows no file outside the new modules and tests. Reversal: one edit in the next job.
9. **The roller has its own seeded dice** (`seededRoller.js`), because `utils/rng.js` says seeding is not implemented and is shared by live play. Reversal: none needed.

## Needs Zach's decision

Nothing blocks.

## How to verify

- **Gate:** `npm test` on the PC. Expect 277 files. Zach's run is the gate; not claimed here.
- **Just this job:** `npm test campaign-builder` (3 files, 1,413 assertions, a few seconds).
- **In the browser:** nothing to see.
- **Commit:** `7ddca2430761d84e5179e96a74c071f07367e82f` (a follow-up commit adds this line).

---

## Appendix A — worked example, in full

Input: levels 1-6, year 777, one outline entry (chapter 1 requires an enemy caster).
```json
{"levelRange":{"min":1,"max":6},"year":777,"region":"Example Region","seed":"worked-example","partySize":1,"outline":{"chapters":{"1":{"encounters":[{"kind":"enemy_caster"}]}}}}
```
Output. The outlined entry is `c1-e1`, `"fixed":true`; everything else is rolled.
```json
{
  "version": 1, "seed": "worked-example", "year": 777, "region": "Example Region", "partySize": 1, "levelRange": {"min":1,"max":6},
  "chapters": [
    {
      "id": "c1",
      "number": 1,
      "year": 777,
      "region": "Example Region",
      "levelBand": {"min":1,"max":2,"fixed":false},
      "encounterBudget": {"xp":1050,"fixed":false,"perEncounterCapXp":200,"capFixed":false},
      "checkBand": {"min":5,"max":15,"tier":"setback"},
      "lootBudget": {"tiers":{"common":4,"uncommon":0,"rare":0,"very_rare":0,"legendary":0},"fixed":false},
      "counts": {"sideQuests":{"value":3,"fixed":false},"people":{"value":6,"fixed":false},"places":{"value":4,"fixed":false}},
      "quests": [
        {"id":"c1-q1","kind":"main","refusable":false,"lootTier":"common","origin":"rolled","fixedFields":[]},
        {"id":"c1-q2","kind":"side","refusable":true,"lootTier":"common","origin":"rolled","fixedFields":[]},
        {"id":"c1-q3","kind":"side","refusable":true,"lootTier":"common","origin":"rolled","fixedFields":[]},
        {"id":"c1-q4","kind":"side","refusable":true,"lootTier":"common","origin":"rolled","fixedFields":[]}
      ],
      "people": [
        {"id":"c1-p1","role":"patron","recruitable":false,"agendaTier":"minor","secretSlotId":"c1-s1","nameId":"c1-n1","species":"elf","gender":"male","origin":"rolled","fixedFields":[]},
        {"id":"c1-p2","role":"rival","recruitable":false,"agendaTier":"minor","secretSlotId":"c1-s2","nameId":"c1-n2","species":"gnome","gender":"male","origin":"rolled","fixedFields":[]},
        {"id":"c1-p3","role":"companion_candidate","recruitable":true,"agendaTier":"minor","secretSlotId":"c1-s3","nameId":"c1-n3","species":"human","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c1-p4","role":"merchant","recruitable":false,"agendaTier":"significant","secretSlotId":"c1-s4","nameId":"c1-n4","species":"tiefling","gender":"male","origin":"rolled","fixedFields":[]},
        {"id":"c1-p5","role":"mentor","recruitable":false,"agendaTier":"minor","secretSlotId":"c1-s5","nameId":"c1-n5","species":"dwarf","gender":"male","origin":"rolled","fixedFields":[]},
        {"id":"c1-p6","role":"guide","recruitable":false,"agendaTier":"minor","secretSlotId":"c1-s6","nameId":"c1-n6","species":"gnome","gender":"male","origin":"rolled","fixedFields":[]}
      ],
      "secrets": [
        {"id":"c1-s1","holderId":"c1-p1","tier":"minor","earliestChapter":1,"fixed":false},
        {"id":"c1-s2","holderId":"c1-p2","tier":"minor","earliestChapter":1,"fixed":false},
        {"id":"c1-s3","holderId":"c1-p3","tier":"minor","earliestChapter":1,"fixed":false},
        {"id":"c1-s4","holderId":"c1-p4","tier":"significant","earliestChapter":3,"fixed":false},
        {"id":"c1-s5","holderId":"c1-p5","tier":"minor","earliestChapter":1,"fixed":false},
        {"id":"c1-s6","holderId":"c1-p6","tier":"minor","earliestChapter":1,"fixed":false}
      ],
      "places": [
        {"id":"c1-l1","type":"village","nameId":"c1-n7","origin":"rolled","fixedFields":[]},
        {"id":"c1-l2","type":"cave","nameId":"c1-n8","origin":"rolled","fixedFields":[]},
        {"id":"c1-l3","type":"temple","nameId":"c1-n9","origin":"rolled","fixedFields":[]},
        {"id":"c1-l4","type":"landmark","nameId":"c1-n10","origin":"rolled","fixedFields":[]}
      ],
      "requiredEncounters": [
        {"id":"c1-e1","kind":"enemy_caster","monster":null,"placeId":"c1-l2","fixed":true}
      ],
      "names": [
        {"id":"c1-n1","kind":"person","source":"xanathar","fixed":false,"name":"Vanuath Wasanthi","table":"elf, male","species":"elf","gender":"male"},
        {"id":"c1-n2","kind":"person","source":"xanathar","fixed":false,"name":"Paggen Leffery","table":"gnome, male","species":"gnome","gender":"male"},
        {"id":"c1-n3","kind":"person","source":"xanathar","fixed":false,"name":"Lesley","table":"celtic, female","species":"human","gender":"female"},
        {"id":"c1-n4","kind":"person","source":"xanathar","fixed":false,"name":"Tethren","table":"tiefling, male","species":"tiefling","gender":"male"},
        {"id":"c1-n5","kind":"person","source":"xanathar","fixed":false,"name":"Reirak Durthane","table":"dwarf, male","species":"dwarf","gender":"male"},
        {"id":"c1-n6","kind":"person","source":"xanathar","fixed":false,"name":"Kellen Gummen","table":"gnome, male","species":"gnome","gender":"male"},
        {"id":"c1-n7","kind":"place","source":"xanathar","fixed":false,"name":"Mohradyllion","table":"dragonborn, female","species":null,"gender":null},
        {"id":"c1-n8","kind":"place","source":"xanathar","fixed":false,"name":"Forcas","table":"tiefling, male","species":null,"gender":null},
        {"id":"c1-n9","kind":"place","source":"xanathar","fixed":false,"name":"Tsukiko","table":"japanese, female","species":null,"gender":null},
        {"id":"c1-n10","kind":"place","source":"xanathar","fixed":false,"name":"Tiammanthyllish","table":"dragonborn, male","species":null,"gender":null}
      ]
    },
    {
      "id": "c2",
      "number": 2,
      "year": 777,
      "region": "Example Region",
      "levelBand": {"min":3,"max":4,"fixed":false},
      "encounterBudget": {"xp":3550,"fixed":false,"perEncounterCapXp":500,"capFixed":false},
      "checkBand": {"min":5,"max":15,"tier":"setback"},
      "lootBudget": {"tiers":{"common":2,"uncommon":1,"rare":0,"very_rare":0,"legendary":0},"fixed":false},
      "counts": {"sideQuests":{"value":1,"fixed":false},"people":{"value":6,"fixed":false},"places":{"value":4,"fixed":false}},
      "quests": [
        {"id":"c2-q1","kind":"main","refusable":false,"lootTier":"uncommon","origin":"rolled","fixedFields":[]},
        {"id":"c2-q2","kind":"side","refusable":true,"lootTier":"common","origin":"rolled","fixedFields":[]}
      ],
      "people": [
        {"id":"c2-p1","role":"patron","recruitable":false,"agendaTier":"minor","secretSlotId":"c2-s1","nameId":"c2-n1","species":"halfOrc","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c2-p2","role":"rival","recruitable":false,"agendaTier":"significant","secretSlotId":"c2-s2","nameId":"c2-n2","species":"halfling","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c2-p3","role":"mentor","recruitable":false,"agendaTier":"surface","secretSlotId":null,"nameId":"c2-n3","species":"human","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c2-p4","role":"merchant","recruitable":false,"agendaTier":"minor","secretSlotId":"c2-s3","nameId":"c2-n4","species":"dragonborn","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c2-p5","role":"enemy","recruitable":false,"agendaTier":"minor","secretSlotId":"c2-s4","nameId":"c2-n5","species":"gnome","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c2-p6","role":"companion_candidate","recruitable":true,"agendaTier":"significant","secretSlotId":"c2-s5","nameId":"c2-n6","species":"tiefling","gender":"female","origin":"rolled","fixedFields":[]}
      ],
      "secrets": [
        {"id":"c2-s1","holderId":"c2-p1","tier":"minor","earliestChapter":2,"fixed":false},
        {"id":"c2-s2","holderId":"c2-p2","tier":"significant","earliestChapter":2,"fixed":false},
        {"id":"c2-s3","holderId":"c2-p4","tier":"minor","earliestChapter":2,"fixed":false},
        {"id":"c2-s4","holderId":"c2-p5","tier":"minor","earliestChapter":2,"fixed":false},
        {"id":"c2-s5","holderId":"c2-p6","tier":"significant","earliestChapter":3,"fixed":false}
      ],
      "places": [
        {"id":"c2-l1","type":"city","nameId":"c2-n7","origin":"rolled","fixedFields":[]},
        {"id":"c2-l2","type":"dungeon","nameId":"c2-n8","origin":"rolled","fixedFields":[]},
        {"id":"c2-l3","type":"temple","nameId":"c2-n9","origin":"rolled","fixedFields":[]},
        {"id":"c2-l4","type":"landmark","nameId":"c2-n10","origin":"rolled","fixedFields":[]}
      ],
      "requiredEncounters": [],
      "names": [
        {"id":"c2-n1","kind":"person","source":"xanathar","fixed":false,"name":"Ovak","table":"halfOrc, female","species":"halfOrc","gender":"female"},
        {"id":"c2-n2","kind":"person","source":"xanathar","fixed":false,"name":"Nikki Shadowquick","table":"halfling, female","species":"halfling","gender":"female"},
        {"id":"c2-n3","kind":"person","source":"xanathar","fixed":false,"name":"Affra","table":"german, female","species":"human","gender":"female"},
        {"id":"c2-n4","kind":"person","source":"xanathar","fixed":false,"name":"Akra Pyraxtallinost","table":"dragonborn, female","species":"dragonborn","gender":"female"},
        {"id":"c2-n5","kind":"person","source":"xanathar","fixed":false,"name":"Nissa Daergel","table":"gnome, female","species":"gnome","gender":"female"},
        {"id":"c2-n6","kind":"person","source":"xanathar","fixed":false,"name":"Purah","table":"tiefling, female","species":"tiefling","gender":"female"},
        {"id":"c2-n7","kind":"place","source":"xanathar","fixed":false,"name":"Oomtrowl","table":"gnome, female","species":null,"gender":null},
        {"id":"c2-n8","kind":"place","source":"xanathar","fixed":false,"name":"Xistsrith","table":"elf, male","species":null,"gender":null},
        {"id":"c2-n9","kind":"place","source":"xanathar","fixed":false,"name":"Euandros","table":"greek, male","species":null,"gender":null},
        {"id":"c2-n10","kind":"place","source":"xanathar","fixed":false,"name":"Iranapha","table":"elf, female","species":null,"gender":null}
      ]
    },
    {
      "id": "c3",
      "number": 3,
      "year": 777,
      "region": "Example Region",
      "levelBand": {"min":5,"max":6,"fixed":false},
      "encounterBudget": {"xp":11900,"fixed":false,"perEncounterCapXp":1400,"capFixed":false},
      "checkBand": {"min":5,"max":20,"tier":"dangerous"},
      "lootBudget": {"tiers":{"common":2,"uncommon":1,"rare":0,"very_rare":0,"legendary":0},"fixed":false},
      "counts": {"sideQuests":{"value":1,"fixed":false},"people":{"value":6,"fixed":false},"places":{"value":3,"fixed":false}},
      "quests": [
        {"id":"c3-q1","kind":"main","refusable":false,"lootTier":"uncommon","origin":"rolled","fixedFields":[]},
        {"id":"c3-q2","kind":"side","refusable":true,"lootTier":"common","origin":"rolled","fixedFields":[]}
      ],
      "people": [
        {"id":"c3-p1","role":"patron","recruitable":false,"agendaTier":"significant","secretSlotId":"c3-s1","nameId":"c3-n1","species":"halfling","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c3-p2","role":"rival","recruitable":false,"agendaTier":"minor","secretSlotId":"c3-s2","nameId":"c3-n2","species":"halfOrc","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c3-p3","role":"enemy","recruitable":false,"agendaTier":"minor","secretSlotId":"c3-s3","nameId":"c3-n3","species":"dragonborn","gender":"male","origin":"rolled","fixedFields":[]},
        {"id":"c3-p4","role":"mentor","recruitable":false,"agendaTier":"significant","secretSlotId":"c3-s4","nameId":"c3-n4","species":"dragonborn","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c3-p5","role":"merchant","recruitable":false,"agendaTier":"significant","secretSlotId":"c3-s5","nameId":"c3-n5","species":"gnome","gender":"female","origin":"rolled","fixedFields":[]},
        {"id":"c3-p6","role":"companion_candidate","recruitable":true,"agendaTier":"minor","secretSlotId":"c3-s6","nameId":"c3-n6","species":"dwarf","gender":"female","origin":"rolled","fixedFields":[]}
      ],
      "secrets": [
        {"id":"c3-s1","holderId":"c3-p1","tier":"significant","earliestChapter":3,"fixed":false},
        {"id":"c3-s2","holderId":"c3-p2","tier":"minor","earliestChapter":3,"fixed":false},
        {"id":"c3-s3","holderId":"c3-p3","tier":"minor","earliestChapter":3,"fixed":false},
        {"id":"c3-s4","holderId":"c3-p4","tier":"significant","earliestChapter":3,"fixed":false},
        {"id":"c3-s5","holderId":"c3-p5","tier":"significant","earliestChapter":3,"fixed":false},
        {"id":"c3-s6","holderId":"c3-p6","tier":"minor","earliestChapter":3,"fixed":false}
      ],
      "places": [
        {"id":"c3-l1","type":"city","nameId":"c3-n7","origin":"rolled","fixedFields":[]},
        {"id":"c3-l2","type":"cave","nameId":"c3-n8","origin":"rolled","fixedFields":[]},
        {"id":"c3-l3","type":"ruins","nameId":"c3-n9","origin":"rolled","fixedFields":[]}
      ],
      "requiredEncounters": [],
      "names": [
        {"id":"c3-n1","kind":"person","source":"xanathar","fixed":false,"name":"Lavinia Wiseacre","table":"halfling, female","species":"halfling","gender":"female"},
        {"id":"c3-n2","kind":"person","source":"xanathar","fixed":false,"name":"Hrathy","table":"halfOrc, female","species":"halfOrc","gender":"female"},
        {"id":"c3-n3","kind":"person","source":"xanathar","fixed":false,"name":"Tarhun Phrahdrandon","table":"dragonborn, male","species":"dragonborn","gender":"male"},
        {"id":"c3-n4","kind":"person","source":"xanathar","fixed":false,"name":"Sora Kerrhylon","table":"dragonborn, female","species":"dragonborn","gender":"female"},
        {"id":"c3-n5","kind":"person","source":"xanathar","fixed":false,"name":"Waywocket Ningel","table":"gnome, female","species":"gnome","gender":"female"},
        {"id":"c3-n6","kind":"person","source":"xanathar","fixed":false,"name":"Kilia Eversharp","table":"dwarf, female","species":"dwarf","gender":"female"},
        {"id":"c3-n7","kind":"place","source":"xanathar","fixed":false,"name":"Zzzxaaxthroth","table":"dragonborn, female","species":null,"gender":null},
        {"id":"c3-n8","kind":"place","source":"xanathar","fixed":false,"name":"Thrahak","table":"dwarf, female","species":null,"gender":null},
        {"id":"c3-n9","kind":"place","source":"xanathar","fixed":false,"name":"Dorn","table":"halfOrc, male","species":null,"gender":null}
      ]
    }
  ]
}
```

## Appendix B — every named failure (104)

| Code | Meaning |
|---|---|
| `skeleton.not_an_object` | the skeleton is not an object with whole chapters |
| `skeleton.year_mismatch` | a year differs from the campaign |
| `skeleton.region_mismatch` | a region differs from the campaign |
| `skeleton.bands_do_not_tile` | chapter bands do not cover the level range exactly |
| `skeleton.budget_mismatch` | an unfixed encounter budget is not the dungeon-skeleton number |
| `skeleton.check_band_mismatch` | a check band is not the one for its levels |
| `quest.not_an_object` | the piece is not an object |
| `quest.missing_field` | a required field is absent |
| `quest.unknown_field` | a field the format does not have |
| `quest.wrong_type` | a field has the wrong type |
| `quest.list_as_text` | a list was sent as plain text |
| `quest.empty_text` | a text field is blank |
| `quest.unknown_chapter` | the chapter is not in the skeleton |
| `quest.slot_unknown` | slotId is not a slot of this kind in this chapter |
| `quest.year_mismatch` | year differs from the campaign |
| `quest.region_mismatch` | region differs from the campaign |
| `quest.value_not_allowed` | a value outside its closed list or below its minimum |
| `quest.too_few` | a list has fewer entries than required |
| `quest.giver_unresolved` | giverId is not a person in this chapter |
| `quest.place_unresolved` | placeId is not a place in this chapter |
| `quest.duplicate_approach` | two approaches share an id |
| `quest.no_open_approach` | every approach has been refused |
| `quest.missing_refusal_branch` | the slot is refusable and has no refusal branch |
| `quest.refusal_branch_not_allowed` | the slot is not refusable but has a refusal branch |
| `quest.reward_over_budget` | the chapter loot budget holds none of this tier |
| `quest.item_not_in_catalog` | a reward item is not in the loot banks |
| `quest.item_over_tier` | a reward item is rarer than the reward tier |
| `quest.band_mismatch` | levelBand differs from the chapter |
| `quest.check_out_of_band` | a check difficulty is outside the chapter band |
| `person.not_an_object` | the piece is not an object |
| `person.missing_field` | a required field is absent |
| `person.unknown_field` | a field the format does not have |
| `person.wrong_type` | a field has the wrong type |
| `person.list_as_text` | a list was sent as plain text |
| `person.empty_text` | a text field is blank |
| `person.unknown_chapter` | the chapter is not in the skeleton |
| `person.slot_unknown` | slotId is not a slot of this kind in this chapter |
| `person.year_mismatch` | year differs from the campaign |
| `person.region_mismatch` | region differs from the campaign |
| `person.value_not_allowed` | a value outside its closed list or below its minimum |
| `person.name_not_dealt` | nameId is not the name dealt to this slot |
| `person.role_mismatch` | role differs from the skeleton |
| `person.agenda_tier_mismatch` | agendaTier differs from the skeleton roll |
| `person.place_unresolved` | placeId is not a place in this chapter |
| `person.secret_missing` | the rolled tier demands a secret |
| `person.secret_forbidden` | the rolled tier is surface, so no secret is allowed |
| `person.secret_slot_mismatch` | secretSlotId is not this person's secret slot |
| `person.secret_without_flags` | the secret has no knowledge flags |
| `person.secret_flag_malformed` | a knowledge flag is not { id, knows: 0 or 1 } |
| `person.secret_flag_duplicate` | two knowledge flags name the same id |
| `person.secret_flag_unresolved` | a knowledge flag names nobody in this chapter |
| `person.secret_holder_not_flagged` | the holder is not flagged as knowing their own secret |
| `person.secret_too_early` | the secret may surface before its reveal budget |
| `person.secret_past_end` | the secret surfaces after the last chapter |
| `person.fact_without_flags` | a fact has no knowledge flags |
| `person.fact_flag_malformed` | a knowledge flag is not { id, knows: 0 or 1 } |
| `person.fact_flag_duplicate` | two knowledge flags name the same id |
| `person.fact_flag_unresolved` | a knowledge flag names nobody in this chapter |
| `person.fact_too_early` | a fact may surface before this chapter |
| `person.fact_past_end` | a fact surfaces after the last chapter |
| `person.monster_not_in_bestiary` | statBlock is not a bestiary key |
| `person.monster_over_encounter_cap` | a hostile person is over the single-fight cap |
| `person.spell_not_in_catalog` | a spell is not in the spell catalog |
| `place.not_an_object` | the piece is not an object |
| `place.missing_field` | a required field is absent |
| `place.unknown_field` | a field the format does not have |
| `place.wrong_type` | a field has the wrong type |
| `place.list_as_text` | a list was sent as plain text |
| `place.empty_text` | a text field is blank |
| `place.unknown_chapter` | the chapter is not in the skeleton |
| `place.slot_unknown` | slotId is not a slot of this kind in this chapter |
| `place.year_mismatch` | year differs from the campaign |
| `place.region_mismatch` | region differs from the campaign |
| `place.value_not_allowed` | a value outside its closed list or below its minimum |
| `place.name_not_dealt` | nameId is not the name dealt to this slot |
| `place.type_mismatch` | type differs from the skeleton |
| `place.monster_not_in_bestiary` | a danger is not a bestiary key |
| `place.danger_over_encounter_cap` | one danger is over the single-fight cap |
| `place.danger_over_budget` | the dangers here exceed the whole chapter budget |
| `place.check_out_of_band` | a check difficulty is outside the chapter band |
| `chapter.not_an_object` | the piece is not an object |
| `chapter.missing_field` | a required field is absent |
| `chapter.unknown_field` | a field the format does not have |
| `chapter.wrong_type` | a field has the wrong type |
| `chapter.list_as_text` | a list was sent as plain text |
| `chapter.empty_text` | a text field is blank |
| `chapter.unknown_chapter` | the chapter is not in the skeleton |
| `chapter.slot_unknown` | slotId is not a slot of this kind in this chapter |
| `chapter.year_mismatch` | year differs from the campaign |
| `chapter.region_mismatch` | region differs from the campaign |
| `chapter.too_few` | a list has fewer entries than required |
| `chapter.quest_unresolved` | a quest id is not in this chapter |
| `chapter.person_unresolved` | a person id is not in this chapter |
| `chapter.place_unresolved` | a place id is not in this chapter |
| `chapter.duplicate_slot` | a slot is listed or filled twice |
| `chapter.slot_missing` | a slot the skeleton requires is not listed |
| `chapter.exit_not_checkable` | the exit is not a story fact the engine can check |
| `chapter.exit_is_refusal` | refusing is not a way out of a chapter |
| `chapter.exit_unresolved` | the exit names an id that is not in this chapter |
| `chapter.piece_missing` | a slot has no filled piece |
| `chapter.piece_invalid` | a filled piece fails its own validator |
| `chapter.danger_over_budget` | all dangers together exceed the chapter budget |
| `chapter.loot_over_budget` | rewards of a tier exceed the chapter loot budget |
| `chapter.required_encounter_missing` | an encounter the outline requires is absent |

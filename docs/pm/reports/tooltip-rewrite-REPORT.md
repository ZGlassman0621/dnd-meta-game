# Report — tooltip-rewrite: every creator tooltip earns its place

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master. Before play, the player builds a level-1 character in a six-stage creator. This job makes every `?` in that creator earn its place: a tooltip stays only where the page has no description, and every one that stays speaks to the player, with the rules they need and no sources, ruleset labels or computing language.

Places where I read the brief differently from its letter, or the live code disagrees with it:
1. **The Package (A) tooltip is removed, not rewritten.** Item 2 names it for a rewrite. But the card already lists the gear and gold, and the lede and footer say the choice is final, so any rewrite would repeat the page. The Holy Symbol tooltip has no description beside it, so it is kept and rewritten.
2. **"Locked at creation" is gone from the kept tooltips.** The edit screen opens every stage, and its save writes species, class, subclass, scores, skills and spells (`server/routes/character.js`, the commit route). Telling the player these can never change is not true in the live game. Question 1 below.
3. **Some kept tooltips sit beside a description that appears only after a choice** (a select's chosen option). Before the choice the page says nothing, so a short tooltip stays, with nothing the description repeats.
4. **Browser hover texts count as tooltips.** The creator has four; all are in the inventory.

## Verdict

BUILT + GREEN on the builder's run. Zach's run is the gate.

## Per-item verdicts

| # | Item | Verdict |
|---|---|---|
| 1 | Survey first | **Done**: all 87 written tooltips plus 4 hover texts, with line numbers from before any change. I finished the survey before editing but did not hand it over first; it is delivered in this report. |
| 2 | Stage 3 + 4 first | **Done first.** One edit script applied the stages in the order 3, 4, 1, 2, 5, 6. After a red run, one Stage 4 tooltip (Class skills) was restored and one reworded, along with the Stage 1 Ancestry feat tooltip. Stage 3: 15 tooltips, 6 kept. Stage 4: 16, 12 kept. |
| 3 | Stages 1, 2, 5, 6 | **Done in that order.** Stage 1: 30 written tooltips. Stage 2: 9. Stage 5: 8. Stage 6: 9. Counts per stage are in the inventory headings. |
| 4 | Glossary tooltips | **Built** for damage types and weapon properties. **Armor: nothing added.** See below. |
| 5 | Non-creator tooltips | **Surveyed, not changed**: 113 tooltips. |
| 6 | Tests | **Built**: `tests/tooltip-rewrite.test.js`. |
| 7 | No :5173 pass | **Not run**, as ruled. The checks for the final test are listed at the end. |

## Files changed

Commit `65fe63d` on `phase-4-hybrid-combat`; PC repo `E:\DnD Meta Game\dnd-meta-game`. No migrations. Version 1.0.231 → 1.0.232. Sizes and hashes are of the committed files.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `client/package.json` | edited | 427 | `d376952ada31d0e348b5a15211afe01b2e41f965917ca507088a395628ed660e` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 70231 | `7f4bbfec546cf4dd8fb99be255555a3e46d1fbf5664de22fcc94441a19e50ae4` |
| `client/src/components/creator-next/Stage2ClassCalling.jsx` | edited | 40191 | `c5486549d5542127dc82828ea6713198a9eec6b2fb9356adbe28298485619d0f` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | edited | 29762 | `0ab99e8cfefcf955efb72c066c7d046cd53c24f9f2683d65618601561b74359d` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 68910 | `593dede75b7b8e25451fe3a553fe652680943b9e50be1203b176085e785364f4` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 54852 | `9cffaa171e596d61045640743459fcab531a8a651b1472d34595e35ebd3111ea` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 52511 | `32595cfbf90a0313734495bcad4347193042d949bca2ccccad981fcbcaa806c2` |
| `client/src/components/creator-next/Tooltip.jsx` | edited | 2329 | `0102b06593ddefa77ee7e60bac2097307a7ccfa094d561011c1b804ad5c2ecad` |
| `client/src/components/creator-next/glossary.js` | new | 2297 | `7e4f8b46776ff7b897b746a1dfc5bd8435704f1230ef0d7a4214c5f06cb57cdb` |
| `client/src/components/creator-next/spellCatalogFallback.js` | edited | 8174 | `ddfc388fb198da7e4814963ed5a2614f17d8259330610f7b7a8ccf1845df7043` |
| `client/src/data/references.js` | edited | 24168 | `10259ba8dd8037b5440ce0352b45db412a7eac66afbaf5072214eb33d4c30292` |
| `package.json` | edited | 1398 | `596e97143b2cd9de681fd143722c61902f8706150ec9b9d84a7c23503f9e9a11` |
| `tests/creator-next-stage5.test.js` | edited | 44444 | `75a9b5e270116aefbf550419d53065bc15e93012b5c174197af22ee7265a935c` |
| `tests/creator-next-stage6.test.js` | edited | 91416 | `1e02d001043f6235f924a451b81372b60706c023fc0040186afcdaeaf0a45473` |
| `tests/creator-round-3.test.js` | edited | 12204 | `db4698329806154709040c42f86bb466f4ac9ba676bce6ece2cf302bb57db82b` |
| `tests/creator-test-notes-1-client.test.js` | edited | 21237 | `bd315a3cc89516112fad955b9ebeb39347c074485b50db938f8600eabe4f269d` |
| `tests/creator-test-notes-2-client.test.js` | edited | 37990 | `30f03918ea88d013a764879f7146aeb75a27a695550b625b2e6e9d2e4fe1c8ef` |
| `tests/gray-out-client.test.js` | edited | 33679 | `c1422152b45930131ca9e78f2e5aa579ff26f1644ae686cf461fd03af5f6babe` |
| `tests/h2-h3-2024-rules.test.js` | edited | 23651 | `f2880a03d09dc016e7ead01c90764f01af6635e63678d268772d7a2d79660485` |
| `tests/mvp-species-scope.test.js` | edited | 16784 | `10cb743102c5a8c768c1017d17fddb159a90fb47579d87cc78cde238e20ef823` |
| `tests/tooltip-rewrite.test.js` | new | 14109 | `05e6d942628fd3993acf5f0d178a88bf9550146702a0205a827c507de4b09818` |
| `docs/pm/tooltip-rewrite/BRIEF.md` | new | 14253 | `632417310290ce4b72ebdc81e519547f116ea8fabb95d742a72367de25d294c0` |

## What was built (in play)

- **43 of 87 tooltips are gone**, because the page beside them already says it. The 44 that stay are short and say only what the page does not.
- **No kept tooltip names a book, a ruleset, a server or a save.** The worst leak was in the subclass-choice tooltips, which showed "stored in migration 103 subclass_choices_json". Those now say what the player needs, such as when the choice can be changed.
- **Wrong rules corrected:**
  - Fighting Style said "permanent". A Fighter can replace it on gaining a Fighter level.
  - Spells Prepared said "each day" for every class. A Warlock, for example, swaps one spell on gaining a Warlock level.
  - The wizard clause on Spells Prepared now hides while the page already says it.
- **Glossary `?` marks** appear beside a trait, feat, ability or fighting style that names a damage type or weapon property, with the definition. For example, beside "Resistance to fire damage": "Fire damage: Flames, unbearable heat."
- No on-page description was added, removed or reworded.

### Glossary verdict (item 4)

- `archive/FUTURE_FEATURES.md` lines 541–552 list three things: weapon properties, armor `stealthDisadvantage` / `strReq`, and damage types.
- **Armor:** stealth disadvantage and strength requirements are never shown in the creator, so nothing was added. Evidence: package lines print only name, price and weight.
- **Damage types and weapon properties** appear in trait, feat, theme, fighting-style and subclass text. A new `glossary.js` finds them only where the text clearly means damage ("fire damage", "2d6 acid") or a weapon property. 16 places in the creator use it; it shows nothing when no term is named.
- **Definitions:** the weapon-property text equals the server's `WEAPON_PROPERTY_RULES` (test-checked; the internal note on Ammunition is left out). The repo holds no book text for damage types, so those 13 come from SRD 5.2.1, the 2024 rules' free text, as reproduced at https://rules.omnisgm.com/en/dnd/srd-5.2/rules-glossary/term/damage-types/. A second mirror refused the fetch. **Zach's physical book settles any difference.**
- **Sibling fixed:** `references.js` carried unrendered 2014-era property text and invented damage descriptions. They were replaced, and the 2014-only "special" property was dropped.
- **Spell rows get no glossary mark**: an earlier settled rule, pinned by tests, says they carry no tooltip.

### Sources checked outside the repo

SRD 5.2 (2024 rules), fetched 2026-11-29: [damage types](https://rules.omnisgm.com/en/dnd/srd-5.2/rules-glossary/term/damage-types/), [Fighter](https://rules.omnisgm.com/en/dnd/srd-5.2/classes/fighter/), [Warlock](https://rules.omnisgm.com/en/dnd/srd-5.2/classes/warlock/), [Cleric](https://rules.omnisgm.com/en/dnd/srd-5.2/classes/cleric/). A [web search](https://www.dandwiki.com/wiki/5.2e_SRD:Damage_Types) also matched three damage-type rows. The other classes' swap rules were not fetched, so the Spells Prepared tooltip says only "You can change them as you play."

## Test results

- Full run: **Files: 274/274 green  |  Assertions: 20667 passed, 0 failed**
- `pass    tooltip-rewrite.test.js 0.3s`
- Client build (`npx vite build`): succeeded.
- Touched suites, from the same run:
  - `pass    creator-next-stage2.test.js 0.2s`
  - `pass    creator-next-stage3.test.js 2.3s`
  - `pass    creator-next-stage4.test.js (623/623) 2.8s`
  - `pass    creator-next-stage5.test.js (177/177) 2.5s`
  - `pass    creator-next-stage6.test.js 2.8s`
  - `pass    creator-round-3.test.js 0.2s`
  - `pass    creator-test-notes-2-client.test.js 0.7s`
  - `pass    mvp-species-scope.test.js 2.3s`
  - `pass    h2-h3-2024-rules.test.js 2.4s`
  - `pass    feat-addition-14.test.js 2.7s`
  - `pass    creator-gaps-batch.test.js (642/642) 2.4s`
- **Assertions changed:** eight existing suites pinned text that this job removes or rewords. Each was changed to check the new rule, and none was deleted. The Stage 5 floor of 8 tooltips is now exactly 3.
- **What the sweep proves:** every tooltip is in a pinned inventory. No tooltip sentence is also printed within 2,500 characters of it. No written tooltip contains the banned words. Every registry subclass choice gives clean text. Two mutation checks prove the sweep can fail.
- **What it cannot prove:** a description that says the same thing in different words. Those calls were made by reading and are listed per tooltip below. Data-fed hover text (species and variant descriptions) was scanned separately on this run: 0 source or computing words in every registry species and variant.
- **Earlier full runs, for the record.** The first was stopped and discarded: I had started a single test beside it, and they share a temp folder. The second was red (270/274): four suites pinned old wording. Three of those pins guard settled Stage 4 rules, so I restored the Class skills tooltip and the rule wording instead of changing them. The third was 273/274 with 0 failed assertions: mixed-ancestry hit the known Windows native crash (0xC0000005) on its run and its retry. It then passed three times out of three alone, and the final full run is the green one above. That run named feat-addition-14 as retried once and six files as pass*.

### Choices with neither a description nor a tooltip

None found among the labelled pickers (test-checked) or by reading. These rely on a description elsewhere on the same page, not beside each option:
- musician instruments, and Skilled's skill/tool list (the feat effect);
- the Stage 3 level-1 Magic Initiate spell before one is picked (the feat effect);
- the first/second parent pickers (the help above);
- the three generation methods (the method tooltip).

## Cost and usage

Not measurable from inside this session. One small web-fetch helper was used.

## Not done / still open

- **On-page text that breaks the immersion rule, left alone because on-page text is out of scope:**
  - Stage 5: "Server-derived at save: …" and "No starting-gold value in X's book".
  - Stage 5 starter lines: "not 2024 book text".
  - Stage 4: "The server served a…", "the registry entry is the authority", "no origin feat grants an ability-score increase in 2024".
  - Stage 1: "as written in the book", "Coming after the MVP" notes, and the variant chips' screen-reader labels that repeat that note.
  - Stage 6: "worked out by the server at submit".
  - Shell: "Stages 1–6 built".
- **Stage 5 calls age, height, weight, build, eyes, hair and skin "Optional", but Review requires all seven** (`Stage6ReviewCommit.jsx:485`, "Physical description is required"). On-page copy, so not changed.
- **Registry notes** still hold database wording in `server/data/subclasses/*.js`. They are no longer shown in tooltips.
- **Not checked:** whether level-up lets a Fighter replace a Fighting Style or a Warlock swap a spell. The tooltips no longer claim either way.
- **Crafter's picker offers every artisan's tool**; the book limits it to the Fast Crafting table. Collection is out of scope.
- **The Size tooltip** keeps the old text's claim about spaces and grappling; no repo transcription covers it.

## Decisions made (reversible, for veto)

1. Package (A) tooltip removed instead of rewritten. Reversal: one line.
2. "Locked at creation" claims dropped from kept tooltips. Reversal: one sentence per tooltip.
3. Review sections whose lines label themselves lost their tooltip (7 of 9). Reversal: one line each.
4. Glossary marks in prose as well as lists, but never on spell rows. Reversal: delete the `glossaryFor` tips (16).
5. Damage-type definitions from SRD 5.2.1. Reversal: 13 strings.
6. Grayed species hover says "You can meet this species in the world, but you can't play one yet." Reversal: one string.
7. "A fixed number from your class table" became "a number set by your class and level" (shown only in that tooltip). Reversal: one string.

## Needs Zach's decision

1. **Can a player change species, class or subclass after creation?** The old tooltips said never. The edit screen's save route writes those fields. I checked the route's code; I did not drive the screen. If they should be locked, the tooltips can say so once the lock exists.
2. **Should the tooltip rule extend beyond the creator?** Of 113 tooltips elsewhere, 17 repeat what the page says, 8 partly do, and 88 stand alone. The full list is below. Nothing was changed.
3. **Should the on-page text listed under "Not done" be rewritten to the immersion rule?** It needs its own brief.

## How to verify

Gate: `npm test` from the repo root. For the one final :5173 test:
1. **Stage 3:** pick Sage. `?` marks remain on Signature skills, Starting gold, Spellcasting ability and Cantrips; pick Outlander or Soldier for the location and second-choice marks. Theme, Level-1 theme ability, Origin feat, Ability-score increase and Level-1 spell have none, and each still shows its description.
2. **Stage 4, Wizard:** marks on Ability scores, Generation method, the six abilities, Skills heading, Final lists, Spells heading, Spellbook, Class skills and Spells prepared. None on Species grants, Theme signature skills or Feat-granted picks.
3. **Stage 1:** hover a species chip (description), click it (hover text stops). Tiefling: a `?` beside the fire-resistance trait defines fire damage. Turn Mixed Ancestry on: its `?` disappears. Names and Avatar have no `?`.
4. **Stage 2:** Fighter, Fighting style `?` does not say "permanent". Wizard: no `?` on either cantrip heading.
5. **Stage 5, Cleric:** Holy Symbol `?` reads "You start with only the one you choose." Package (A), Take gold, and both lower headings have no `?`. Hover an alignment tag.
6. **Review:** `?` only on Languages & proficiencies and Spells.

## Full tooltip inventory (creator)

#### Stage 3 — Past & Path — 15 written tooltips: 6 kept, 9 removed

File: `client/src/components/creator-next/Stage3PastPath.jsx` (line = before this job).

| Line | Tooltip | Verdict | Before | After | Why / source |
|---|---|---|---|---|---|
| 298 | Theme | removed | Your past life, and the package that comes with it: two signature skills, a level-1 ability, one fixed origin feat, and a fixed +2/+1 ability increase. The theme locks at creation — it shapes your skills, your starting gold, and what the world knows about you — but it never picks your class or your future. | — | page lede names the whole package; the chosen theme's description shows under the picker |
| 336 | Signature skills | kept, rewritten | The two skills your past life trained. They are part of the theme package — granted at submit, not chosen here — and they feed the Stage 4 dedup: a skill granted twice becomes a replacement pick of the same type, never a stack. | You start proficient in both skills. If your class also offers one of them, you choose a different class skill instead. | page lists only the names. Source: Stage 4 held-skill rule (Zach, 2026-11-05) |
| 344 | Level-1 theme ability | removed | The ability your theme grants at level 1. It is fixed by the theme — no choice here — and higher-tier theme abilities unlock as you level. | — | the ability's name, mechanics and description are printed under the label; the full preview lists later tiers |
| 362 | Origin feat | removed | One fixed origin feat, part of the theme package — the theme decides it, you do not pick between feats. It is granted at submit along with the theme. No origin feat grants an ability-score increase in 2024, so this feat never adds to the +2/+1 below. | — | the feat's full effect is printed under the label |
| 389 | Ability-score increase | removed | A fixed +2 to one ability and +1 to another, part of the theme package. It is fixed by the theme — no choice here — and it is the only ability increase the theme grants: the origin feat above adds none. The Stage 4 Scores page will show the breakdown (base + theme). | — | the exact increase is printed under the label; the lede says it is fixed |
| 397 | Starting gold | kept, rewritten | A modifier on your class baseline starting gold, fixed by the theme — a noble starts with more, an urchin with less. It changes only the starting gold, nothing else, and it cannot change later. | This applies if you take gold instead of your class's gear at Stage 5. | page shows only the percentage. Source: server gold fork, server/routes/character.js |
| 444 | Location / order choice | kept, rewritten | A detail of your past life — where you lived it, or which order you swore to. It is narrative and geographic only: your feat and ability increase above attach to the theme itself, never to this choice, so no option here is stronger than another. | Where you lived this part of your life, or the order you swore to. It shapes your story; it changes none of your theme's skills, feat, or ability increase. | no description says this. Source: server/data/themes.js (feat and increase attach to the theme) |
| 465 | Second theme choice | kept, rewritten | A second detail of your past life, part of the same theme package — it is narrative only, like the choice above, and it never changes your feat, ability increase, or skills. | Another detail of your past. It shapes your story; it changes none of your theme's skills, feat, or ability increase. | no description says this. Source: server/data/themes.js |
| 486 | Magic Initiate spell list | removed | Magic Initiate draws all its spells from ONE list, and the theme fixes which one — this theme's gift is the list named here. You do not pick a list, and the list never changes later. Your picks below are only the ability and the spells themselves. | — | heading says "fixed by the theme"; the line under it names the list and what comes from it |
| 498 | Magic Initiate ability | kept, rewritten | The ability your Magic Initiate spells use. Pick the one that matches how you cast — Intelligence, Wisdom, or Charisma. It locks with the feat at creation and cannot be swapped later. | This ability sets the attack bonus and save DC of this feat's spells. | page names the three abilities but not what they do. Source: PHB 2024 ch. 7 (repo transcription) |
| 507 | Magic Initiate cantrips | kept, rewritten | Two cantrips from the fixed list above. They are granted by the feat, never counted against your class cantrips known or prepared. A cantrip your species already grants is grayed out — it is already yours, so it is not picked again here. | These come from the feat and don't count against your class's cantrips. | each row has a description; this fact is nowhere on the page. Source: creator grant rule |
| 531 | Magic Initiate level-1 spell | removed | One level-1 spell from the fixed list above. It is always prepared, castable once per Long Rest without a slot and with spell slots thereafter. A spell your species already grants is grayed out — it is already yours, so it is not picked again here. | — | the Origin feat effect on this page states preparation and casting; the chosen spell's description shows under the picker |
| 561 | Musician instruments | removed | Three musical instruments you gain proficiency with. Proficiency here is permanent — it locks at creation and travels with you. Playing one as you finish a rest gives Heroic Inspiration to allies who hear it. | — | the Origin feat effect on this page says it |
| 574 | Skilled picks | removed | Proficiency in any combination of three skills or tools of your choice. These are new proficiencies — they lock at creation. If one duplicates a proficiency you already hold, Stage 4 dedup turns the duplicate into a replacement pick of the same type instead of a stack. | — | the Origin feat effect on this page says it |
| 587 | Crafter artisan's tools | removed | Proficiency with three artisan's tools of your choice. They lock at creation, and the feat's crafting — a 20% discount on nonmagical items and one piece of gear crafted at the end of a Long Rest — needs the tools you pick here. | — | the Origin feat effect is on this page and every tool row has a description |

#### Stage 4 — Abilities, Skills & Spells — 16 written tooltips: 12 kept, 4 removed

File: `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` (line = before this job).

| Line | Tooltip | Verdict | Before | After | Why / source |
|---|---|---|---|---|---|
| 914 | Ability scores heading | kept, rewritten | What you are capable of: six scores, and every bonus in the game derives from them. Scores are set at creation and editable later in edit mode — finals recompute, and a Constitution change re-runs the hit-point rule. The level-1 cap is 18: a final over 18 is shown as a warning and clamped at submit, never silently changed. | No score can be higher than 18 at level 1. | page states the cap only after a score breaks it. Source: LEVEL_1_CAP, Stage 4 |
| 919 | Generation method | kept, rewritten | How the six base scores are set. Point Buy (27 points, bases 8–15) is the default. Standard Array assigns 15, 14, 13, 12, 10, 8. Manual enters 3–18 per score. Switching methods keeps placed values only where legal — anything else resets to 8 (point buy) or blank (array) — and never invents a score. | Point Buy: spend 27 points to raise your scores from 8, up to 15. Standard Array: assign 15, 14, 13, 12, 10, and 8. Manual: enter your own scores, from 3 to 18. If you switch, scores the new method doesn't allow are reset. | no description compares the methods. Source: Stage 4 method code |
| 974 | Each ability (6 rows) | kept, rewritten | `${ABILITY_SCORES[ab]?.description \|\| ''}${isPrimary ? ` Primary ability for ${cls?.name \|\| 'this class'} — it drives the class's core features.` : ''}` | ABILITY_SCORES[ab]?.description \|\| '' | no description in the row; text from references.js. Dropped the primary-ability sentence: the ★ line under the table says it |
| 1048 | Species choice increases | kept, rewritten | Your species grants choice increases: each +1 goes to a different ability, and the count above is how many are left to place. They lock at creation along with the rest of the species package. If you change species, unplaced or excess picks are dropped — the new species' count rules. | Each +1 must go to a different ability. | label gives only the count. Source: Stage 4 toggleChoicePick (one per ability) |
| 1066 | Skills, tools & languages heading | kept, rewritten | One consolidation point for every proficiency grant, so nothing is wasted or doubled. A proficiency granted twice becomes a replacement pick of the same type — never a stack, never a free expertise. Proficiencies are set at creation and editable later in edit mode — changing species, background, or class re-runs consolidation. | If two sources give you the same proficiency, you pick a replacement of the same type, never a free expertise. | no description. Source: proficiency rule (Zach, 2026-11-05) |
| 1071 | Theme signature skills | removed | The two skills your theme trained. They are part of the theme package — granted at submit, not chosen here — and they are fixed, pre-checked, and read-only. If a later pick duplicates one, the duplicate becomes a replacement pick of the same type instead of a stack. | — | each skill is printed as "granted by theme" |
| 1089 | Species grants | removed | What your species grants: its languages, its traits, and — when the registry serves them — its structured skill, tool, weapon, armor, sense, and resistance grants, which join the consolidation above. Traits live in the registry as prose — they are shown here as they are written, never parsed into pick data, so a trait that grants a skill in words does not silently become a structured pick. | — | every grant and trait is listed under the label |
| 1131 | Class skills | kept, rewritten | Your class's skill picks: the count and the options come from your class. An option you already hold — from your theme or a feat — is grayed out and disabled, never hidden, and does not count against the class total: pick a replacement of the same type instead. If held skills leave fewer class options than picks, the remaining picks may come from any skill. | A skill you already have does not count against the class total: choose another skill instead. | the list describes each skill, but nothing on the page says this. Source: proficiency rule (Zach, 2026-11-05), pinned in creator-next-stage4 |
| 1161 | Any skill (replacement picks) | kept, rewritten | Fewer unheld class options remain than picks, so the remaining class picks may come from any skill — the plan's fully-open-grant rule. These are still class picks: they count toward the class total above, and they lock at creation like the rest. | You already have so many of your class's skills that its list can't fill your choices, so you may choose the rest from any skill. | no description explains why. Source: Stage 4 needsFullListFallback |
| 1190 | Feat-granted picks | removed | Proficiencies your feats already granted — the ancestry feat from Stage 1 and the origin feat from Stage 3. They were picked on those stages and arrive here as held, never re-picked: a duplicate in the class picker above becomes a replacement pick instead. | — | the block under the label lists them or says why there are none |
| 1220 | Final lists | kept, rewritten | The deduplicated result: every proficiency you hold, each listed once, whatever granted it. These are the lists saved at this stage — the per-source picks stay in the draft so going back never loses a choice. | Every proficiency you have, from every source, each listed once. | no description. Source: Stage 4 derived lists |
| 1231 | Spells heading | kept, rewritten | What magic you start with. Known-casters pick spells they know; prepared-casters pick spells they prepare each day from what they could know. Known spells lock at creation; prepared spells can change later. Granted spells — species, dragonmark, or the Magic Initiate level-1 spell and cantrips — never count against either total. Cantrips are not picked here; they stay in Stage 2. | You choose cantrips with your class, at Stage 2. Here you choose level-1 spells. | no description says where cantrips are. Source: Stage 2 / Stage 4 pickers |
| 1261 | Granted spells | kept, rewritten | Spells you are GRANTED — from your species, a dragonmark, or your Magic Initiate origin feat. They never count against spells known or prepared, and they are read-only here: a granted spell is never picked again below. | These never count against the spells you choose below. | each line names its source only. Source: grant rule, Stage 4 |
| 1272 | Spells known | removed | Spells your class knows at level 1. These lock at creation — you cannot swap a known spell freely later — so pick the ones you want to keep. Granted spells above never count against this total. | — | heading gives the count; every spell row has its full description |
| 1295 | Spellbook | kept, rewritten | Your spellbook: the spells you OWN. At level 1 it holds exactly 6 first-level wizard spells, and it grows by 2 every wizard level after that. You prepare spells FROM this book — a spell must be in the book before it can be marked prepared below. The book is what you start with: in play you copy new spells into it for 50 gold and 2 hours per spell level, and if the book is lost you cannot change your prepared spells until it is recovered or replaced. Cantrips are never book spells — they stay in Stage 2. | The spells you own. Your book gains 2 more spells each time you gain a Wizard level. In play you can copy other spells into it for 50 GP and 2 hours per spell level. If you lose the book, you can't change your prepared spells until you recover or replace it. | page describes the list, not the book's rules. Source: spellbook and rest services |
| 1349 | Spells prepared | kept, rewritten | `Spells you prepare each day from what your class could know. Prepared spells can change later — this list is what you start with, not a lock. The count is ${preparedCountRuleText(classId) \|\| 'your spellcasting ability modifier + your character level (minimum 1)'}. Granted spells above never count against this total.${isWizard ? ' A wizard prepares FROM the spellbook above — only spells already in the book can be marked prepared here.' : ''}` | `The spells you have ready to cast. You can change them as you play. How many: ${preparedCountRuleText(classId) \|\| 'your spellcasting ability modifier + your character level (minimum 1)'}.${isWizard && knownSpells.length > 0 ? ' A wizard prepares FROM the spellbook above.' : ''}` | page gives the count, not the rule. "Each day" was wrong: a Warlock swaps one spell on gaining a Warlock level (SRD 5.2). Wizard clause hidden while the page itself says it |

#### Stage 1 — Origin & Identity — 30 written tooltips: 14 kept, 16 removed

File: `client/src/components/creator-next/Stage1OriginIdentity.jsx` (line = before this job).

| Line | Tooltip | Verdict | Before | After | Why / source |
|---|---|---|---|---|---|
| 427 | Species | kept, rewritten | Your lineage: the body, senses, and traits you were born with. This shapes your starting traits, languages, and speed, and it decides which ancestry feats you can pick below. Locked at creation — you cannot change species later, so pick the one you want to play. | Your people: the body, senses, and traits you were born with. Your species sets your starting traits, languages, and speed, and which ancestry feats you can choose. | no description until one is picked. Dropped "you cannot change species later": the edit screen saves a species change |
| 457 | Mixed Ancestry | kept, rewritten | Born of two peoples: pick two parent species and build your heritage from their traits, within a power budget of 7. Each trait costs what the Mixed Ancestry rules charge for it; Darkvision from both parents is the same trait, so it can only be taken once. This replaces a single-species pick — turning it on clears the species above. Locked at creation, like species. In handoff mode the Prelude already fixed your species, so this stays off. | Born of two peoples: choose two parent species and build your heritage from the traits of both. This replaces choosing a single species. | shown only while off; once on, the two help paragraphs describe it |
| 491 | First / second parent | removed | slot === 0 ? 'The first of your two parent species. Order is display order only — it changes how your heritage reads, never what it grants.' : 'The second of your two parent species. It must be a different species from the first, and both must be playable species — the grayed-out ones below are not available as parents yet.' | — | the help above describes picking two parents; blocked options carry their own reason |
| 520 | Mixed trait list | removed | Each trait costs power budget from the shared pool below. A trait taken from one parent cannot be taken again from the other — Darkvision from both parents is the same trait. Traits that would push you over the budget are grayed out until you free budget or take the forgo trade below. | — | the help above explains the points; every trait shows cost, description and why it is blocked |
| 574 | Forgo origin feat | removed | A trade, not a bonus: you give up the origin feat your theme would grant at Stage 3, and your power budget rises from 7 to 11. Stage 3 will show the theme's feat as not granted. You can turn this off any time before Review to take the feat instead — but then any traits over 7 budget must come off first. | — | the help above and the checkbox label state the trade |
| 586 | Mixed size | removed | Your size comes from either parent — pick one of the sizes your parents offer. A human parent offers Medium or Small (2024 book); most other parents offer one fixed size. Size never changes your speed. Locked at creation. | — | the help above says it, including that size never changes speed |
| 612 | Mixed Versatile feat | kept, rewritten | The Human Versatile trait lets you gain any one origin feat — this is the Mixed Ancestry trait pick, stored inside your Mixed Ancestry record. It is NOT the standalone human Versatile pick, and like that pick it must differ from your theme's feat. It costs 4 of your power budget as the trait itself. | This feat must be different from the one your theme gives you. | no description before a pick. Source: versatileThemeConflict |
| 674 | Extra language | kept, rewritten | Your species lets you pick an extra language of your choice — one for each choice your species grants. Pick it here: it is part of your species package, chosen at Stage 1, and it locks at creation like species. A language you already know is grayed out — it is already yours, so it is not picked again here. | Your species lets you learn a language of your choice. | no description before a pick. Source: species registry |
| 709 | Size | kept, rewritten | Your size, chosen when you select this species (2024 book). It is fixed at creation — it decides what spaces you fit through and what you can grapple and carry — and it cannot change later. It never changes your speed. A species with one fixed size shows no picker: there is nothing to choose. | Your size decides which spaces you can fit through and which creatures you can grapple. It never changes your speed. | no description. Trimmed from the old text; R2-4 (size never changes speed). Size and grapple rule not in a repo transcription |
| 731 | Versatile feat | kept, rewritten | The 2024 human Versatile trait: gain any ONE origin feat of your choice, on top of the one your theme grants at Stage 3 — it stacks, but the two feats must be different. Pick it here: it is a human trait, chosen at Stage 1. The equal choice is grayed out once your theme is known, and Stage 3 warns you before anything is saved. Locked at creation, like species. | This feat is in addition to the one your theme gives you, and must be different from it. | no description says this before a clash. Source: versatileThemeConflict |
| 765 | Versatile: spell list | removed | Magic Initiate draws all its spells from ONE list, and for the Versatile pick YOU choose which one — Cleric, Druid, or Wizard. The list locks with the feat at creation and never changes later. Your picks below are only the ability and the spells themselves. | — | the feat effect under the picker says it |
| 781 | Versatile: ability | kept, rewritten | The ability your Magic Initiate spells use. Pick the one that matches how you cast — Intelligence, Wisdom, or Charisma. It locks with the feat at creation and cannot be swapped later. | This ability sets the attack bonus and save DC of this feat's spells. | as Stage 3 |
| 795 | Versatile: cantrips | kept, rewritten | Two cantrips from the list above. They are granted by the feat, never counted against your class cantrips known or prepared. A cantrip your species already grants is grayed out — it is already yours, so it is not picked again here. | These come from the feat and don't count against your class's cantrips. Whenever you gain a level, you can replace one of this feat's spells with another of the same level from the same list. | neither fact is on the page. Source: feats.json Magic Initiate (book text) |
| 811 | Versatile: level-1 spell | removed | One level-1 spell from the list above. It is always prepared, castable once per Long Rest without a slot and with spell slots thereafter. A spell your species already grants is grayed out — it is already yours, so it is not picked again here. | — | the feat effect says it; the chosen spell's description shows |
| 841 | Energy Affinity | removed | Mind: psychic resistance and the Mind Sliver cantrip. Soul: radiant resistance and the Sacred Flame cantrip. Death: necrotic resistance and the Toll the Dead cantrip. Only the chosen affinity applies. The cantrip is granted, never counted against your cantrips known or prepared. | — | each option and the feat effect say it (a glossary tooltip takes its place, item 4) |
| 859 | Versatile: instruments | removed | Three musical instruments you gain proficiency with. Proficiency here is permanent — it locks at creation and travels with you. Playing one as you finish a rest gives Heroic Inspiration to allies who hear it. | — | the feat effect under the picker says it |
| 872 | Versatile: skills or tools | removed | Proficiency in any combination of three skills or tools of your choice. These are new proficiencies — they lock at creation. If one duplicates a proficiency you already hold, Stage 4 dedup turns the duplicate into a replacement pick of the same type instead of a stack. | — | the feat effect under the picker says it |
| 885 | Versatile: artisan's tools | removed | Proficiency with three artisan's tools of your choice. They lock at creation, and the feat's crafting — a 20% discount on nonmagical items and one piece of gear crafted at the end of a Long Rest — needs the tools you pick here. | — | the feat effect says it and every tool row has a description |
| 903 | Variant | kept, rewritten | A subgroup within your species — a distinct upbringing with distinct gifts. Your variant traits are listed below when you pick one. Locked at creation, like species. | A branch of your species, with traits of its own. | no description before a pick (the dragonmark help covers only marks) |
| 951 | Where are you from? | kept, rewritten | Origin is a visible second pick after species: the setting your character comes from, kept labelled as-is — never reskinned into the Realms. The DM prompt shows this line, so the world reacts to where you are actually from. Locked at creation. | The world your character comes from. It stays part of who you are, even in the Forgotten Realms. | no description before a pick. Source: origin rule (never reskinned) |
| 973 | Which setting? | removed | Type the setting name as it is known — Eberron, Exandria, Ravnica, or anywhere else. It is stored exactly as you write it, and the explanation below is what lets it sit in the Forgotten Realms without rewriting either world. | — | help line under the label says it |
| 988 | Region | kept, rewritten | Where in your setting you grew up or lived. Pick from the list — every setting has its own regions — or choose Other and type your own, for a city or a corner not listed. For a setting with no list yet it's free text. It grounds your backstory and gives the DM something concrete to reference. Locked at creation. | Where you grew up or lived. | help line says how to fill it in, not what it is |
| 1043 | How did you come to the Realms? | removed | Required whenever your origin is outside the Forgotten Realms, and the one gate that blocks leaving this stage. Pick how you arrived — each option is a story hook the DM will work into your adventure — or choose Other and write your own. Without it, the DM has to invent your arrival mid-scene — this stops that. | — | label says required; help line says how to answer |
| 1083 | First name | removed | Required. This is the name the roster, the character sheet, and the DM prompt use for you. Changeable later in edit mode. | — | help line: "Required." |
| 1096 | Last name | removed | Some peoples do not use family surnames. Leave blank if that fits your character — blank is never filled in for you. | — | help line says the same thing |
| 1109 | Nickname | removed | What people call you informally, if anything. Used in dialogue and narration where it fits. Changeable later. | — | help line says the same thing |
| 1124 | Gender | kept, rewritten | How the game refers to you in narration and dialogue. Changeable later in edit mode. | How people in the world refer to you. | no description |
| 1144 | Avatar | removed | Your portrait for the roster and character sheet. Upload any image; it is yours, not tied to your species, so changing species never resets it. Changeable later in edit mode. | — | help line says it |
| 1159 | Ancestry feat | kept, rewritten | An ancestry feat — a small mechanical advantage that comes with your lineage, chosen here and granted at submit. Locked at creation; in handoff mode the Prelude committed it and only its subchoices below stay editable. If your species has no feat list yet, this stage says so plainly and does not block you — that species stays playable. | An ancestry feat is a small talent that comes with your ancestry. Your species decides which ones you can choose. | no description before a pick. Source: ancestry feat lists |
| 1297 | Ancestry feat sub-choice | kept, rewritten | A subchoice of your ancestry feat. Picking here decides exactly what the feat grants — it is stored with the feat and granted at submit. | This choice decides exactly what your ancestry feat gives you. | no description |
| before 445 / now 447 | Species chips (hover) | kept, rewritten | `grayed ? registry note : description` | Grayed: "You can meet this species in the world, but you can't play one yet." Others: the species description, until chosen | an unchosen species has no description on the page; a chosen one does, so its hover text stops |
| before 465 / now 467 | Mixed Ancestry chip (hover) | kept, trimmed | "Build a heritage from two parent species." / "Your species was fixed by the Prelude." | only "Your species was fixed by the Prelude." | the `?` beside it says the rest |
| before 905 / now 907 | Variant chips (hover) | kept, trimmed | deferred note, or the variant description | the variant description, until chosen | the chosen variant and the deferred note are printed on the page |

#### Stage 2 — Class & Calling — 9 written tooltips: 7 kept, 2 removed

File: `client/src/components/creator-next/Stage2ClassCalling.jsx` (line = before this job).

| Line | Tooltip | Verdict | Before | After | Why / source |
|---|---|---|---|---|---|
| 506 | Class | kept, rewritten | What you are in play: hit die, saving throws, and spellcasting (if any). Your class can never change later, but your subclass choice here is a calling — its features arrive when you reach its selection level, not all at level 1. Some classes are coming after the MVP and can't be picked yet. | Your class decides how you fight, what magic you have, and what you learn as you gain levels. Grayed-out classes can't be chosen yet. | no description before a pick |
| 518 | Class facts | kept, rewritten | factsTip | factsTip | the class description has no facts. Source: classes.json. Dropped the cantrip count and the granted-cantrip sentence: the cantrip section states both |
| 524 | Subclass | kept, rewritten | The path within your class. It locks your subclass features and spell access when you reach its selection level, and it cannot be swapped freely later — but picking it now does not grant level-3 features at level 1. | A path within your class, with features of its own. | shown only with a picker; otherwise the page says when you choose |
| 566 | God | kept, rewritten | The god you serve — or None, if you serve none. A cleric's power comes through a god; a paladin's comes through an oath, but the god they honor still shapes how the world answers them. This is the same Faith Stage 5 asks about, so a pick here carries through — and it changes nothing mechanical, so it can change later in edit mode. | The god you serve, or None. This is the same faith you set at Stage 5, and it changes none of your abilities. | no description says this |
| 589 | Eldritch Invocation | kept, rewritten | The one Eldritch Invocation a warlock knows at level 1. A Pact (a weapon, a familiar, or a book of borrowed magic) is one choice; Armor of Shadows and Eldritch Mind are the others. Some later invocations need a particular Pact. You learn more as you level. | You know one Eldritch Invocation at level 1 and learn more as you gain levels. Some later invocations require a particular Pact. | only the chosen one is described. Source: warlockInvocations.js |
| 607 | Fighting style | kept, rewritten | A permanent combat style. It locks in how you fight with weapons and cannot be changed freely later — pick the one that matches the weapons you plan to use, not the one that sounds strongest in isolation. | A way of fighting you specialize in. Choose one that suits the weapons and armor you plan to use. | only the chosen one is described. "Permanent" was wrong: a Fighter can replace it on gaining a Fighter level (SRD 5.2) |
| 637 | Subclass choices | kept, rewritten | `A choice your subclass asks for${ch.level ? ` at level ${ch.level}` : ''}. ${ch.note \|\| 'It locks when picked; later picks in the same list do not overwrite it silently.'}` | subclassChoiceTip(ch) | no description. The old text printed database notes ("stored in migration 103 subclass_choices_json") |
| 665 | Cantrips | removed | `Pick ${classCantripCount} cantrip${classCantripCount === 1 ? '' : 's'} from your class list${speciesPendingTotal ? `, plus ${speciesPendingTotal} species choice${speciesPendingTotal === 1 ? '' : 's'}` : ''}. Granted cantrips never count against these picks — one already granted shows checked and grayed out, never hidden, and it is never picked again here.` | — | the help line under the heading says it |
| 718 | Granted cantrips | removed | Cantrips you are GRANTED — from your species, your subclass, or a feat. These never count against your class cantrips known or prepared, caster or not. A fighter with a granted cantrip still casts it; it just does not use up a class cantrip slot. | — | the help line under the heading says it |

#### Stage 5 — Gear & Story — 8 written tooltips: 3 kept, 5 removed

File: `client/src/components/creator-next/Stage5GearStory.jsx` (line = before this job).

| Line | Tooltip | Verdict | Before | After | Why / source |
|---|---|---|---|---|---|
| 683 | Package write-in | kept, rewritten | `A free choice of ${describeSentinel(parsed.from)} — too open-ended for a list, so write it in. It locks at creation with the rest of the package. A duplicate of something you already hold becomes a replacement pick of the same type, never a stack.` | Write in the one you want. You start with what you name here. | no description |
| 702 | Package picker | kept, rewritten | `Pick ${count > 1 ? `${count} ` : 'one '}from ${describeSentinel(parsed.from)} — the book leaves this open, so you choose. It locks at creation with the rest of the package. An option you already hold is grayed out and disabled, never hidden: pick a replacement of the same type instead, never a stack or a boost.` | You start with what you choose here. Something you already have can't be chosen again. | no description. Source: held-option rule (Zach, 2026-11-05) |
| 738 | Package alternatives (Holy Symbol, etc.) | kept, rewritten | `${parsed.label}: pick one of the options below — the book offers them as alternatives, not as a bundle. It locks at creation with the rest of the package. A branch marked with a condition (e.g. proficient with heavy armor) is shown as the book prints it; the condition is not enforced here.` | parsed.from.some(alternativeCondition) ? 'You start with only the one you choose. A requirement in parentheses tells you who that choice is meant for.' : 'You start with only the one you choose.' | no description. Named in the brief |
| 978 | Starting equipment heading | removed | Your class's starting equipment, straight from its book: a package of gear, or gold to buy your own instead. The package choice locks at creation — the server turns your pick into inventory, equipment, and gold at submit, and it never re-derives it later. Picking gold means starting with coin and no gear: buy what you need when play starts. | — | the page lede says it |
| 1013 | Package (A) | removed | `Package (${option.id}) for ${className \|\| classId}: the gear listed below, plus ${option.gold} GP tucked in with it. It locks at creation — the server resolves it into your inventory and equipment at submit. Picking a package means no starting-gold fork: the gold below is the package's own coin, not the fork amount.` | — | gear and gold are listed in the card; the lede and footer say the choice is final. Named in the brief: a rewrite could only repeat the card |
| 1041 | Take gold instead | removed | goldBaseline == null ? `No starting-gold value in ${className \|\| classId}'s book — the book prints equipment only, so there is no gold amount to take instead. The package above is the only starting gear for this class.` : `Gold instead of the package: ${goldBaseline} GP from ${className \|\| classId}'s book${theme ? `, ${theme.name} adjusts it to ${goldTotal} GP` : ''}. It locks at creation — the server pays it out at submit, and it never re-derives later. Starting with coin means starting with no gear: buy what you need when play starts.` | — | the line under the label states the amount and theme change, or that there is none |
| 1081 | What you start with | removed | Your level-1 numbers, worked out from the same rules the server uses at submit: hit points from your class hit die plus your Constitution modifier (at least 1 HP total), armor class from your Dexterity plus the armor and shield in the package you picked, walk speed from your species. These are shown, not picked — the server recomputes them at submit and never trusts these numbers. | — | each number shows its working, and the help line explains them |
| 1096 | Story & appearance heading | removed | Who this person is, for the DM to play with. All of it is optional at this stage — alignment, faith, lifestyle, and physical description are required at Review (Stage 6), the rest can stay blank — and all of it stays editable later in edit mode. Nothing here touches mechanics. | — | every field has its own description; the footer says what can change |
| 901 | Alignment tag (hover) | kept, rewritten | The alignment this starter was written for — a guide, not a limit | The alignment this suits best — a guide, not a limit | the page shows only the tag |

#### Stage 6 — Review — 9 written tooltips: 2 kept, 7 removed

File: `client/src/components/creator-next/Stage6ReviewCommit.jsx` (line = before this job).

| Line | Tooltip | Verdict | Before | After | Why / source |
|---|---|---|---|---|---|
| 781 | Who is this? | removed | The head line: name, species and variant, origin, theme, class and subclass. Species, theme, and class lock at creation; name and origin text stay editable later. | — | every line is labelled |
| 795 | Ability scores | removed | Base + species + choice + theme = final, per ability — the same math Stage 4 shows. A final over 18 clamps at submit and the clamped ability is named here, never silently changed. | — | the table columns and the clamp line say it |
| 836 | Derived numbers | removed | Hit points from your class hit die plus your Constitution modifier (at least 1 HP total), armor class from Dexterity before armor, walk speed from your species. Shown, not picked — the server recomputes them at submit and never trusts these numbers. | — | each number shows its working; help line covers armor |
| 851 | Species traits | removed | Every trait your species — or your Mixed Ancestry picks — actually grants, with what it does in play. Traits lock at creation. | — | each trait is printed with what it does |
| 875 | Languages & proficiencies | kept, rewritten | One consolidation point: a proficiency granted twice becomes a replacement pick of the same type — never a stack, never a free expertise. An option already held shows grayed out and disabled on the picking stages, never hidden. | Every proficiency you have, from every source, each listed once. | no description |
| 887 | Spells | kept, rewritten | tip={state.classId === 'wizard' ? 'Cantrips, spellbook, prepared, and granted — labeled separately. A wizard\'s known spells ARE its spellbook (the spells it owns — 6 at level 1), and prepared spells are the subset marked ready from it. Granted spells never count against the book or prepared totals. Class cantrips are picked on Stage 2 — the class count is shown beside the picks.' : 'Cantrips, known, prepared, and granted — labeled separately. Granted spells never count against known or prepared totals. Class cantrips are picked on Stage 2 — the class count is shown beside the picks.'} | Granted cantrips and spells never count against the ones you choose. | no description says this |
| 923 | Features | removed | Only what the draft actually holds — ancestry feat and its subchoices, the level-1 theme ability, fighting style, and subclass choices. Nothing is invented for a pick that was never made. | — | every line is labelled |
| 956 | Equipment & gold | removed | Starting gear, resolved by the server at submit from the picks — the client sends picks only, never resolved items. In edit mode this section is shown, not re-derived: inventory and gold stay exactly as they are. | — | every line is labelled; edit mode has its own help line |
| 994 | Story | removed | Who this person is. Alignment, faith, lifestyle, and physical description are required and lock the character's anchors; personality, ideals, bonds, flaws, and connections are optional and stay editable later. | — | every line is labelled; the list above names anything still needed |

#### Added — glossary tooltips (16 places)

Stage 1: mixed-ancestry traits, species traits, variant traits, mixed Versatile feat effect, Versatile feat effect, ancestry feat. Stage 2: subclass description, invocation, fighting style. Stage 3: level-1 theme ability, origin feat effect, full theme preview (levels 5, 11, 17). Stage 4: Resistances line, species traits. Review: species traits, level-1 theme ability. Definitions: `client/src/data/references.js`.

The shell (`CreatorNextShell.jsx`) and the spell row (`SpellPickRow.jsx`) have no tooltips.

## Non-creator tooltips (item 5 — surveyed, not changed)

"Present" = a visible label or text beside it says the same thing. "Partly" = some of it does. "Absent" = only a short label, an icon, or nothing. Verdicts come from reading the code, not the screen. `?` = the shared tooltip; hover = browser hover text.

| File:line | Kind | Text (start) | Description beside it? | Computing language? |
|---|---|---|---|---|
| `client/src/App.jsx:339` | hover | Phase 4a diagnostic surface — captured prompts, signals, prompt-shape  | absent | yes |
| `client/src/App.jsx:349` | hover | Settings | present | no |
| `client/src/App.jsx:378` | hover | tooltip}> | absent | no |
| `client/src/components/CommissionsPanel.jsx:193` | hover | Cancel — deposit forfeit | absent | no |
| `client/src/components/CompanionsPage.jsx:148` | hover | !canAddMore ? `Party limit reached (${MAX_PARTY_SIZE})` : ''} | absent | no |
| `client/src/components/CompanionsPage.jsx:157` | hover | !canAddMore ? `Party limit reached (${MAX_PARTY_SIZE})` : ''} | absent | no |
| `client/src/components/ConditionPanel.jsx:151` | hover | cond.description} | present | no |
| `client/src/components/ConditionPanel.jsx:194` | hover | cond.description} | present | no |
| `client/src/components/InventoryPanel.jsx:235` | hover | `Equipped by ${eq.holder} (${eq.slot})`} | absent | no |
| `client/src/components/InventoryPanel.jsx:284` | hover | Discard item | absent | no |
| `client/src/components/MerchantRelationshipsPanel.jsx:117` | hover | rel.favorited ? 'Unfavorite' : 'Favorite this merchant'} | absent | no |
| `client/src/components/MetaGameDashboard.jsx:220` | hover | Time settings | absent | no |
| `client/src/components/MetaGameDashboard.jsx:248` | hover | info.description} | absent | no |
| `client/src/components/MetaGameDashboard.jsx:370` | hover | Remove from queue | absent | no |
| `client/src/components/MetaGameDashboard.jsx:468` | hover | `${ach.description}${ach.rewards?.xp ? ` (+${ach.rewards.xp} XP)` : '' | absent | no |
| `client/src/components/NPCGenerator.jsx:543` | hover | Extract NPCs from past DM sessions | absent | no |
| `client/src/components/NPCGenerator.jsx:1463` | hover | npc.campaign_availability === 'hidden' ? 'Restore this NPC' : 'Archive | absent | no |
| `client/src/components/PreludeArcPreview.jsx:566` | hover | Use it if the arc doesn't land. | absent | no |
| `client/src/components/PreludeArcPreview.jsx:576` | hover | Opens the first session. The DM writes the opening scene and runs the  | absent | no |
| `client/src/components/SessionSetup.jsx:97` | hover | Check the local AI again | absent | yes |
| `client/src/components/NavigationMenu.jsx:84` | hover | lockedPlay ? PLAY_LOCKED_REASON : undefined} | absent | no |
| `client/src/components/RollMathPanel.jsx:29` | hover | Clear the math log | present | no |
| `client/src/components/RollMathPanel.jsx:31` | hover | open ? 'Hide' : 'Show the roll math'} style={{ background: 'none', bor | absent | no |
| `client/src/components/PlayerJournalPage.jsx:892` | hover | Edit this fact | absent | no |
| `client/src/components/CombatTracker.jsx:94` | hover | combatant.out ? `${combatant.name} — ${combatant.out}` : undefined} | absent | no |
| `client/src/components/CombatTracker.jsx:134` | hover | End combat (manual fallback) | absent | yes |
| `client/src/components/PartyBuilder.jsx:851` | hover | Locked from NPC profile | absent | no |
| `client/src/components/PartyBuilder.jsx:872` | hover | Locked from NPC profile | absent | no |
| `client/src/components/PartyBuilder.jsx:896` | hover | Locked from NPC profile | absent | no |
| `client/src/components/PartyBuilder.jsx:956` | hover | Locked from NPC profile | absent | no |
| `client/src/components/PartyBuilder.jsx:981` | hover | Locked from NPC profile | absent | no |
| `client/src/components/PartyBuilder.jsx:1162` | hover | hasFixedBonus ? 'Already has a racial bonus' : ''} | absent | no |
| `client/src/components/PartyBuilder.jsx:1642` | hover | `${cantrip.school} \| ${cantrip.castingTime} \| ${cantrip.range}\n${cant | absent | no |
| `client/src/components/PartyBuilder.jsx:1704` | hover | `${spell.school} \| ${spell.castingTime} \| ${spell.range}${spell.ritual | absent | no |
| `client/src/components/CharacterSheet.jsx:2001` | hover | Manage what each NPC calls this character | present | no |
| `client/src/components/CharacterSheet.jsx:2031` | hover | Level up your character! | present | no |
| `client/src/components/CharacterSheet.jsx:2040` | hover | Edit flavor details like personality, backstory, appearance | absent | no |
| `client/src/components/CharacterSheet.jsx:2049` | hover | Edit in creator — definition only; level, XP, inventory, and gold are  | absent | no |
| `client/src/components/CharacterSheet.jsx:2158` | hover | Grant 500 XP | present | no |
| `client/src/components/CharacterSheet.jsx:2798` | hover | Use a spell slot | present | no |
| `client/src/components/CharacterSheet.jsx:2809` | hover | Restore a spell slot | absent | no |
| `client/src/components/CharacterSheet.jsx:2929` | hover | effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.s | present | no |
| `client/src/components/CharacterSheet.jsx:2943` | hover | effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.s | present | no |
| `client/src/components/CharacterSheet.jsx:3105` | ? | Your spellbook: the spells you OWN. It starts with 6 first-level spell | partly | yes |
| `client/src/components/CharacterSheet.jsx:3144` | ? | Your old book is gone. A new book holds only what you transcribe into  | partly | yes |
| `client/src/components/CharacterSheet.jsx:3151` | hover | Transcribe the spells you have prepared into a new book — 1 hour and 1 | partly | no |
| `client/src/components/CharacterSheet.jsx:3155` | hover | Restore the whole backup spellbook as your new book — no gold, no time | partly | no |
| `client/src/components/CharacterSheet.jsx:3181` | hover | Pick every spell still to transcribe, so one confirm transcribes them  | absent | no |
| `client/src/components/CharacterSheet.jsx:3187` | hover | Clear the picked spells — nothing is transcribed until you confirm. | absent | no |
| `client/src/components/CharacterSheet.jsx:3195` | hover | `Transcribe ${capitalize(e.name)} into the new book — ${e.gold} gp + $ | absent | no |
| `client/src/components/CharacterSheet.jsx:3204` | hover | `Transcribe ${capitalize(name)} into the new book — the server prices  | absent | yes |
| `client/src/components/CharacterSheet.jsx:3214` | hover | The blank book itself — pick what it is made of; the price is fixed fo | absent | no |
| `client/src/components/CharacterSheet.jsx:3275` | hover | replaceSource === 'backup' ? 'Restore the whole backup spellbook as yo | absent | no |
| `client/src/components/CharacterSheet.jsx:3286` | hover | Transcribe every prepared spell still to transcribe at once — the old  | absent | no |
| `client/src/components/CharacterSheet.jsx:3377` | ? | Copy a spell into your book from a spellbook you find in play or from  | absent | yes |
| `client/src/components/CharacterSheet.jsx:3388` | ? | A scroll copy consumes the scroll — the spell goes into your book at t | partly | no |
| `client/src/components/CharacterSheet.jsx:3519` | ? | A second book holding copies of spells from your own book — 1 hour and | absent | no |
| `client/src/components/CharacterSheet.jsx:3549` | hover | The blank backup book itself — pick what it is made of; the price is f | absent | no |
| `client/src/components/CharacterSheet.jsx:3560` | hover | A spell from your own book to copy into the backup. It must already be | absent | no |
| `client/src/components/CharacterSheet.jsx:3572` | hover | Copy this spell into the backup spellbook. The server takes the gold a | absent | yes |
| `client/src/components/CharacterSheet.jsx:3605` | ? | Two spells each, always prepared, that never count against your prepar | partly | no |
| `client/src/components/CharacterSheet.jsx:3676` | ? | Bank a swap now; it applies at your NEXT short rest in play, when the  | partly | no |
| `client/src/components/CharacterSheet.jsx:3694` | hover | Clear the banked swap. Nothing changes at your next short rest — your  | absent | no |
| `client/src/components/CharacterSheet.jsx:3700` | hover | The prepared spell to swap out. Always-prepared spells (Spell Mastery  | absent | no |
| `client/src/components/CharacterSheet.jsx:3709` | hover | The spell from your book to swap in. Only book spells you have not alr | absent | no |
| `client/src/components/CharacterSheet.jsx:3721` | hover | Bank this swap. Nothing changes yet — the swap applies at your next sh | absent | no |
| `client/src/components/CharacterSheet.jsx:3747` | ? | Once per long rest, when you finish a short rest, recover spent spell  | partly | no |
| `client/src/components/CharacterSheet.jsx:3753` | hover | You already recovered slots on a short rest since your last long rest. | present | no |
| `client/src/components/CharacterSheet.jsx:3763` | hover | Clear the banked recovery. Nothing changes at your next short rest — y | absent | no |
| `client/src/components/CharacterSheet.jsx:3775` | hover | A spent slot level to recover. Only levels with at least one spent slo | absent | no |
| `client/src/components/CharacterSheet.jsx:3787` | hover | Add this slot level to the recovery. Each pick spends its level from y | absent | no |
| `client/src/components/CharacterSheet.jsx:3797` | hover | Bank this recovery. Nothing changes yet — the slots come back at your  | absent | no |
| `client/src/components/CharacterSheet.jsx:3812` | hover | `Remove this ${spellLevelLabel(level)}-level slot from the recovery. N | absent | no |
| `client/src/components/CharacterSheet.jsx:3836` | ? | A DM lever for when the book is stolen, destroyed, or recovered outsid | absent | yes |
| `client/src/components/CharacterSheet.jsx:3959` | hover | Forget spell | absent | no |
| `client/src/components/CharacterSheet.jsx:4107` | hover | Remove cantrip | absent | no |
| `client/src/components/CharacterSheet.jsx:4832` | hover | Decrease quantity | absent | no |
| `client/src/components/CharacterSheet.jsx:4840` | hover | Increase quantity | absent | no |
| `client/src/components/CharacterSheet.jsx:4853` | hover | Remove item | absent | no |
| `client/src/components/CharacterSheet.jsx:4902` | hover | Decrease quantity | absent | no |
| `client/src/components/CharacterSheet.jsx:4910` | hover | Increase quantity | absent | no |
| `client/src/components/CharacterSheet.jsx:4923` | hover | Remove item | absent | no |
| `client/src/components/LevelUpPage.jsx:863` | hover | option.class.toLowerCase() === 'wizard' | absent | no |
| `client/src/components/LevelUpPage.jsx:1497` | hover | Start with an empty spellbook — pick no spells now. Your wizard cannot | present | no |
| `client/src/components/CompanionSheet.jsx:483` | hover | Return to the party pool | absent | no |
| `client/src/components/CompanionSheet.jsx:560` | hover | meta.description \|\| ''} | absent | no |
| `client/src/components/CompanionSheet.jsx:574` | hover | Remove condition | absent | no |
| `client/src/components/CompanionSheet.jsx:652` | hover | Server rolls d20. 10+ = success, 20 = revive at 1 HP, 1 = 2 failures | absent | yes |
| `client/src/components/CompanionSheet.jsx:658` | hover | Record a stabilization (e.g., Medicine DC 10 made): stable at 0 HP, re | absent | no |
| `client/src/components/PreludeSession.jsx:471` | hover | Toggle the Lore panel — canon, world events, relationships. | absent | no |
| `client/src/components/PreludeSession.jsx:480` | hover | Toggle the Setup review — character details and emerging values. (Cano | absent | no |
| `client/src/components/PreludeSession.jsx:490` | hover | End this play-session and save. | absent | no |
| `client/src/components/PreludeSession.jsx:500` | hover | Back to character list. | absent | no |
| `client/src/components/DMSession.jsx:1702` | hover | View character sheet, spells, and equipment | absent | no |
| `client/src/components/DMSession.jsx:1718` | hover | View companion info | absent | no |
| `client/src/components/DMSession.jsx:1734` | hover | View campaign notes and session history | absent | no |
| `client/src/components/DMSession.jsx:1749` | hover | View inventory | present | no |
| `client/src/components/DMSession.jsx:1765` | hover | Track conditions and status effects | absent | no |
| `client/src/components/DMSession.jsx:1799` | hover | View merchant commissions | absent | no |
| `client/src/components/DMSession.jsx:1814` | hover | View merchants you've traded with | present | no |
| `client/src/components/DMSession.jsx:1970` | hover | `HP: ${character.current_hp}/${character.max_hp}`}> | present | no |
| `client/src/components/DMSession.jsx:1980` | hover | Armor Class | present | no |
| `client/src/components/DMSession.jsx:1984` | hover | Gold | present | no |
| `client/src/components/DMSession.jsx:1999` | hover | `${cond.name}: ${cond.description} (click to remove)`} | absent | no |
| `client/src/components/DMSession.jsx:2022` | hover | `${weatherState.weather?.weather_type \|\| 'clear'} \| Wind: ${weatherSta | absent | no |
| `client/src/components/DMSession.jsx:2051` | hover | `Hunger: ${survivalState.hunger_level \|\| 'fed'} (${survivalState.days_ | absent | no |
| `client/src/components/DMSession.jsx:2060` | hover | `Thirst: ${survivalState.thirst_level \|\| 'hydrated'} (${survivalState. | absent | no |
| `client/src/components/DMSession.jsx:2114` | hover | remaining > 0 ? `Click to use a level ${level} slot` : `No level ${lev | absent | no |
| `client/src/components/DMSession.jsx:2150` | hover | Ask the DM for a short rest (1 hour) — the DM narrates it and applies  | absent | no |
| `client/src/components/DMSession.jsx:2170` | hover | Ask the DM for a long rest (8 hours) — the DM narrates it and applies  | absent | no |
| `client/src/components/DMSession.jsx:2981` | hover | Optional. Roll your own dice; the DM will not re-roll or change these  | absent | no |
| `client/src/components/creator/HomeFlow.jsx:277` | hover | Phase 4a diagnostic surface — captured prompts, signals, prompt-shape  | absent | yes |
| `client/src/components/creator/HomeScreenV2.jsx:117` | hover | Edit in creator — definition only; level, XP, inventory, and gold are  | absent | no |

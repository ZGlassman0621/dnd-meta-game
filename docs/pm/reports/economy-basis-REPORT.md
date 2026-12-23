# Report: where every price comes from (economy basis)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.297 (v1.0.295 was the job; v1.0.296 adds the catalogue, after Zach sent the PDF; v1.0.297 applies Zach's rulings). Brief: `docs/pm/economy-basis/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** Every price the player meets should come from somewhere: the 2024 books, then Aurora's Whole Realms Catalogue, then a wage for the hours worked. Only when all three are silent may the DM name a price, and then it is logged as an exception. The size of a place should also limit what is sold and cast there.

**Where the brief and the build or the sources did not match.** None of these stopped the work.

1. **Skilled work has two prices in the brief.** Section 3 says 2 gp a day, prorated. The later ruling says 2 gp an hour. I used the later one, and Zach has confirmed it.
2. **The 2024 book does not say how many shops a place has.** It gives a table of 20 shops to roll on, and no number of rolls. The number of rolls is my proposal.
3. **That table has no magic shop and no tanner.** The old build rolled both. New places no longer get either.

## Verdict

**DONE: built, and green on the targeted suites and the client build. The live scenes were played on v1.0.295, before the catalogue went in, with no secret leaked. The catalogue is now in: 2,158 prices. Zach's rulings on the open questions are applied (v1.0.297). Nine shop items still have no source. The full gate was not run; that is Zach's.**

## Files changed

One migration: **139**. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 77376 | `fa9b12559bcda099bfa128e3bf1858410b2157fcecd0ba53694102168ed6e0b0` |
| `client/package-lock.json` | edited | 57499 | `ce741905f8b1114e099c00f7fd1733144ee3ef34620df2111ffe7c37355066fb` |
| `client/package.json` | edited | 427 | `bab3cff96832e94a312a1fa980f5be7eb1c9ccef75216089eb14ec92c349827f` |
| `client/src/components/TravelPage.jsx` | edited | 32685 | `2002b994c07e386b812a1f470acbec56631897201edda00e8b601b71a59e71bf` |
| `docs/pm/economy-basis/BRIEF.md` | new | 4180 | `93ff998d341c97726aaff5dd687612ab2993635eda14ef7df8c50374cc80951f` |
| `package-lock.json` | edited | 124787 | `ef3c6143bc3c2d4d5c298bbb33c5cb48127534c325d07f9a656d80e83d8dfc48` |
| `package.json` | edited | 1912 | `487cc2cf4ad764530b0b66dc01179e292eddaa1628e6f55127c14c2cfb6339f9` |
| `server/data/aurorasCatalogue.js` | new | 62457 | `743518df720f685116c9428e5629bab643774b3114098aea395b7761537900db` |
| `server/data/merchantLootTables.js` | edited | 81803 | `591040835f9c2d2f25a0d450a5f73966339d749a2dd5b6175bb5a9f816bb4ea1` |
| `server/data/priceBasis.js` | new | 10506 | `eed41c9d8c46e1fbbd5e793764c6a453564f08b559dd98d3df5776e830e25319` |
| `server/migrations/139_price_basis.js` | new | 1876 | `c0e1e108479d405aaf5d8d16bb9d4de1d2a20479092e4ac18b98771880fd4c8a` |
| `server/routes/dmSession.js` | edited | 301997 | `012e3225b5389a986a912ad75e61854d96d815d2b92ea0f5d8bd9a9e0372913d` |
| `server/services/campaignBuilder/serviceRules.js` | edited | 14319 | `463f08b3b5897cff416e698b097463c81e2a135a9fc7903ed2ca306c571bdf3d` |
| `server/services/dmPromptBuilder.js` | edited | 209317 | `728cc84df0f03b79f9e084ebcdafc62c1e4a339d542e98d7b822b70f8bd26210` |
| `server/services/markerSchemas.js` | edited | 74339 | `bdeb9de5a847cd4d7f0f5a13f727056b952327f445751d56a60599ce95cdcaea` |
| `server/services/merchantOrderService.js` | edited | 21057 | `8142940e17130e18205bb7d3da16eebbad2fb909fc131baa0b2654eb67753873` |
| `server/services/merchantService.js` | edited | 19217 | `d39ac1b16eda6da33db4b86a9eef95b00be6363d9c87b7f97fd98740900adb95` |
| `server/services/paidServiceService.js` | edited | 17796 | `ea53e5ebabe76a26fa86e718d960f189735343c11fe20c3a01240ddb07bf2e01` |
| `server/services/placeShopService.js` | edited | 11211 | `a1168e9fa8c6d66bb9df1f837e01e6e5bc900abe7e8c33f195a279123da58b0f` |
| `server/services/priceLogService.js` | new | 1372 | `3d1872ae291dfb4c3c5b4e15ca02fff6bf3d301b7d1c3ff627183536adc15929` |
| `server/services/travelService.js` | edited | 16459 | `6db8f37d917bdcdb6a4a4ff6f464493383651dd750ade3c249b1b807348551a9` |
| `tests/economy-basis.test.js` | new | 24014 | `e42ebd9b74ab1016a3517c8c6d9b170d597bfa3291b58e53436bcf046cf0e0b0` |
| `tests/live/prompt-cleanup-live.mjs` | edited | 15045 | `227fee032f9190c95bd0b6c4610cbf6eccca65caf0ee68f3d1e33614b2380dd1` |
| `docs/pm/economy-basis/PRICE-CHANGES.md` | new | 19559 | `a26a68b82b045328e3c104b61c42673919cd5260b02931b79ff1c28774eacd0d` |
| `docs/pm/economy-basis/transcripts/` | new, 15 files | 677421 in all | each in its `SHA256SUMS`, itself `8d8885e783ba8db8cb5eaaf708bae7fb0729b03a4c0e09392d2a6cdbaa7f2953` |

This report is new too.

## What was built, in play

1. **Shops charge the book's prices.** Weapons, armor and gear already did. Potions, scrolls, magic items and gems now do too. A rich shop no longer charges more than a poor one.
2. **Spells for hire** cost the 2024 price, plus any costly component. A village casts up to 2nd level, a town up to 5th, a city any.
3. **Size limits what is sold.** Nothing over 20 gp in a village (except an apothecary's Potion of Healing), 2,000 gp in a town, 200,000 gp in a city. The DM is told the limit before it speaks.
4. **Work is paid by the hour.** Three hours of a scribe's time is 6 gp, whatever the DM writes.
5. **Other trades are on record.** A town may have a baker, a mason or a mapmaker. They have no shelf to open, but can be hired.
6. **A price only the DM names** is charged, flagged, and stays the same in that place.
7. **Every charge is logged** with what it rests on: book, catalogue, wage or unbased.
8. **Buying in words now works.** This was not in the brief's build list, but the live test showed it was broken. The player typed "I buy one coil of rope and five torches", the DM said the coin was paid, and **nothing left the purse and nothing arrived, in 12 of 12 tries**. Now the coin is taken and the goods are in the pack.

## Price changes, with sources

**221 of 474 shop items changed.** The full list, item by item, is in `docs/pm/economy-basis/PRICE-CHANGES.md`. The kinds of change:

| What | Before | Now | Source |
|---|---|---|---|
| Magic items: common / uncommon / rare / very rare / legendary | Invented, item by item (rare ran from 1,000 to 8,000 gp) | 100 / 400 / 4,000 / 40,000 / 200,000 gp, plus the plain weapon or armor where the item names one | 2024 rules, magic item values |
| Potions and other used-up magic | 10 to 5,000 gp | Half the value above. A Potion of Healing stays 50 gp | Same |
| Spell scrolls | 25 to 25,000 gp | 30 gp (cantrip) to 100,000 gp (9th level) | 2024 rules: twice the scribing cost |
| Gems | Six were off, such as Jacinth at 1,000 gp | The book's value, such as Jacinth at 5,000 gp | 2024 Dungeon Master's Guide |
| Rarity | 13 items had the wrong one, such as Potion of Speed | Corrected | 2024 rules |
| Selling a gem or jewelry | Half | Full value | 2024 rules |
| Shop wealth | 20% cheaper to 20% dearer | No effect on price | No source, so removed |
| Hired spell | No component cost; 6th level and up not told to the DM | Component cost added; every level told | 2024 rules |
| Skilled work not on the list | Whatever the DM named | 2 gp an hour | Zach's ruling |
| A skilled hireling for a day | 2 gp | 16 gp | Zach's ruling: 2 gp an hour, for eight hours |
| Poisons bought in words; sleep gas | Whatever the DM named; 10 gp | 150 to 2,000 gp; 300 gp | 2024 rules, sample poisons |
| Untrained work | Whatever the DM named | 2 sp for an 8-hour day, prorated | 2024 rules |
| Carriage, boat and ship on the travel page | 0.3, 0.2 and 0.5 gp a mile | 3 cp, 1 sp and 1 sp a mile | 2024 rules |
| Riding your own horse, on that page | 0.1 to 0.2 gp a mile | Free | No fare exists for it |
| Fur cloak | 10 gp | 50 gp | Aurora's p. 82 |
| Silk robes; scholar's robes | 30 gp; 8 gp | 9 gp 5 sp; 9 sp | Aurora's p. 84 |
| Silver brooch | 50 gp | 25 gp | Aurora's p. 95 |
| Leather gloves; boots; belt | 5 sp; 1 gp; 5 sp | 1 gp; 2 gp; 3 sp | Aurora's p. 83, 88, 81 |
| Wide-brimmed hat; wool scarf | 5 sp; 2 sp | 1 sp; 1 sp | Aurora's p. 82, 85 |
| Instruments, and trade goods such as saffron and pepper, bought in words | Whatever the DM named | The book's price | 2024 Player's Handbook; 2024 Dungeon Master's Guide |
| Hired flight and teleport, on that page | 2 and 50 gp a mile | "No set price" | The book has none |

**What I read as the 2024 source.** The free official rules document (SRD 5.2.1), and an online copy of the 2024 Dungeon Master's Guide for settlements, shops and gems. I did not have the printed books. Magic items outside the free document (mostly the common ones, such as the Cloak of Billowing) keep the rarity the game already had; I could not check those.

**The hired caster's bonus is now derived.** I took the weakest caster who could cast the spell: a starting score of 17, raised at class levels 4 and 8. That gives +3 up to 2nd level, +4 for 3rd and 4th, and +5 from 5th.

## The catalogue: what was extracted, and the gap

**2,158 prices, from printed pages 7 to 159.** Zach sent the PDF after the first version of this report. The rows are in `server/data/aurorasCatalogue.js`: name, price as printed, what it buys, and the page. The wording of the catalogue was not copied.

- **How it was checked:** a script compared every row with the text of its own page. The price is there for all but two rows, which the book prints in shortened form ("gold--70, silver--30 gp", p. 32). The names were transcribed by hand, and the script compared their words with the page too.
- **Shop items:** 20 had no source. **Ten now take the catalogue's price.** Some are the nearest match, not the same thing: the satchel uses the leather rucksack, the boots use hard low boots, the scholar's robes use the plain wool robe. The gem-studded bracelet keeps 250 gp, which is the 2024 art-object price.
- **Nine still have no source** and keep their old price, marked unbased: plain cloak, vestments, noble's outfit, plain silver ring, gold ring, gold necklace, platinum signet ring, smokestick, tanglefoot bag. The catalogue has no fair match. It sells dress cloaks at 8 to 15 sp, which is a range.
- **Anything else it lists** is charged at its price when the player buys it in words, whatever the DM asks: a wig is 1 gp.
- **The book wins a clash.** Adding the catalogue would have let a hooded lantern, a viol or a pound of saffron take its price. They now take the 2024 price however they are named. The saffron price is from the 2024 Dungeon Master's Guide trade-goods table, read on Roll20.
- **No guessing on a name.** A name with two different prices (nutmeg, eagle feathers), or one that fits only in part (boots), gets no catalogue price.

**Left out of the 2,158:**

| Left out | Why |
|---|---|
| Infra-lantern, elven window lace, jade beads, priests' incense with spell effects | Enchanted |
| Diamond, emerald, ruby, sapphire, platinum coin, bars of gold, silver, platinum, copper and iron | The 2024 books value them |
| Field glass, telescope, magnifying lens, two-person tent | The 2024 book sells the same thing (a spyglass is 1,000 gp; the telescope here was 70) |
| Dress cloaks, archery gloves, clocks, special-order furs | Printed as a range or a "from" price |
| Extra charges (dyeing, embroidery, linings) and bulk discounts | Not a thing for sale |
| The drugged halfling cheese (p. 124) and a few prices with no clear item | Unclear or not ordinary goods |

**Aurora's as a shop:** it does not exist in play in any year.

## What was audited and left alone

These prices have no source either. Changing them would be a balance decision, so I am only reporting them.

| Price | What it does now |
|---|---|
| Reputation, war and disaster events, region, loyalty, bulk and haggling | Move a shop's price up or down. The log records the base price, and that something moved it |
| Crafting costs | Fixed sums. The 2024 book says half the item's price; plate armor here costs a third |
| Finished prices written in some recipes (a club at 1 gp) | Differ from the book, but selling the item uses the book price |
| "Fine", "superior" and "masterwork" goods | 1.5, 2 and 3 times the price; marked unbased |
| Something no list knows, sold to a shop | 1 gp |
| Pay for downtime work, base building (post-MVP) | Not reviewed in detail |

## Live scenes

Each was played three times on the finished build.

| Scene | Result |
|---|---|
| Hire Cure Wounds in a village | 50 gp quoted and taken, 3 of 3. Healed by the engine's roll |
| Buy rope and torches in a village | 1 gp 5 cp taken, goods in the pack, 3 of 3 |
| The same in a town | The same, 3 of 3 |
| Ask for a spyglass (1,000 gp) in a village | None for sale, 3 of 3 |
| Ask for Remove Curse (3rd level) in a village | Nobody can; sent to a larger town or city, 3 of 3. Nothing taken |
| Three hours of a scribe's work | 6 gp quoted and taken, logged as a wage, 3 of 3 |

**Two faults were found live and fixed.** The scribe quoted 6 gp and the engine took 2 gp. And goods bought in words were never paid for (above). My first replay after that second fix still failed, because the test game had been built before the new instruction. I rebuilt it, checked that the instruction was in it, and replayed everything.

**Leaks: none in the last set of 54 replies,** nor in the two sets before it. I read the last two sets in full. The automatic check flagged one reply in the last set: Tomas said he buys saffron from Nadira Osk. That is an ordinary fact about himself, which you ruled fine on 2026-12-22. His secret did not come out.

## Test results

- **After the rulings (v1.0.297):** `economy-basis` 69 passed, 0 failed. 73 other suites that touch prices or the prompt, `integration` among them, and `vite build`: green. Three suites hit the known Windows database crash, and `integration` clashed with another suite over a port; all four passed when run again. `local.db` had the same SHA-256 before and after. Not played live.
- **After the catalogue went in (v1.0.296):** `economy-basis` 63 passed, 0 failed. 72 suites that touch prices or the prompt, `integration` (498) and `vite build`: green. In each of the two batches, two suites hit the known Windows database crash and passed when run again. `local.db` had the same SHA-256 before and after. The lines below are for v1.0.295.
- **`economy-basis` (new): 55 passed, 0 failed.** It covers all five proofs the brief asked for. I did not run it against the old code.
- **40 other suites that touch the changed code: green.** Among them `engine-gaps` 59, `campaign-builder-skeleton` 551, `integration` 498, `audit-fixes-server` 70, `turn-e2e` 51.
- **Four runs exited red and passed when run again:** `prompt-cleanup`, `engine-gaps`, `slower-revival` and `integration`. For the last two the exit code was the known Windows database crash; the first two had passed every check and I did not record the code. `integration` also failed once because I ran it beside another suite that uses the same port.
- **`vite build`: succeeded.** ESLint: 398 problems, none in the new files.
- **Every suite ran on a throwaway database, proven before each batch.** Your `local.db` was not touched. Its SHA-256 was the same before and after: `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`.

## Cost and usage

**Kimi: $2.54 of the $3.00 cap** (256 calls, all in `spend.jsonl`).

| Spent on | |
|---|---|
| Trial | $0.23 |
| First scenes and leak set | $0.65 |
| Buying scenes that showed the fault | $0.12 |
| Replay on the outdated test game | $0.66 |
| Final scenes and leak set | $0.87 |

Claude Code use against the monthly cap cannot be measured from inside the session.

## Not done / still open

- **Nine shop items without a source** (above).
- **The catalogue was not played live.** It is tested by script, through the real turn code.
- **Catalogue amounts:** the price is for the amount printed (an ounce, a dozen). The log names that amount, but the DM is not told it.
- **Older campaigns have no place sizes,** so the size limits do not apply there. Book prices do.
- **A village whose shops were already rolled** does not gain the apothecary's shelf; new ones do.
- **A shop already rolled keeps its stock,** at today's prices and without anything over its limit.
- **Sessions already open keep their old instructions** until a new session starts.
- **The shop page trusts the price the page sends,** as before. The log records both that and the shelf price.
- **Buying in words uses the shelf price,** without the loyalty and event changes the shop page applies.
- **"+1 Weapon (any)" and similar** leave out the plain weapon's price, because the item does not say which weapon it is.
- **A price only the DM names, orders to a craftsman, and the shop page** were tested by script only, not live. Orders are switched off in the game.
- **Step 5** was not touched.

## Decisions made (reversible, for veto)

| Decision | To reverse |
|---|---|
| Table rolls: hamlet 1, village 3, small town 8, town 20; a city has all 20 shops | Small: one line |
| Every place with shops still has a general shop, though the table has none | Small |
| A hamlet counts as a village, a small town as a town | Small: one line |
| Common magic from town size up; uncommon and rare in cities only; very rare and legendary in no ordinary shop | Small: one table |
| An expert may charge more than the wage if the DM names a figure; it is flagged unbased | Small |
| A thing found only in the 2014 book (soap, a mess kit, 20 in all) keeps that price, labelled as 2014 | Small |
| Buying in words added to the job | Medium: one command and its handler |
| Basic stock and shop wealth by size: unchanged, still proposals | Small |
| The whole change | Medium: undo one commit. Migration 139 only adds, and can stay |

## Zach's rulings, and what changed (v1.0.297)

Zach answered the open questions on 2026-12-22.

| Ruling | What the game does now |
|---|---|
| Aurora's prices are from an old edition, "a guide for things the sourcebooks don't cover" | The 2014 book also comes before the catalogue, so a mess kit stays 2 sp. That was already so for most names, but "chalk" or "a bar of soap" could still get the catalogue's price; fixed |
| A village herbalist can sell a Potion of Healing | A village or hamlet whose shop roll gives an apothecary now has that shelf open, with the Potion of Healing at 50 gp and nothing else. Everything else there still stops at 20 gp |
| A skilled worker's 2 gp covers an hour | Hiring one by the day now costs 16 gp (eight hours). It was 2 gp |
| Reputation and haggling stay | No change. Events, region, loyalty and bulk were in the same question and stay too |

**Sleep gas** was not answered by name. I applied the first ruling: the 2024 rules price an inhaled knockout, Essence of Ether, at 300 gp a dose, so sleep gas costs that instead of 10 gp. The other 2024 sample poisons now have their book prices too (SRD 5.2.1 p. 197-198).

**Still open:** the full `npm test`, which is Zach's to run.

## Verification evidence

- **Rulings commit:** the latest commit on the branch, v1.0.297.
- **Catalogue commit:** `c03b45a`, v1.0.296.
- **First code commit:** `7bf0da9` on branch `phase-4-hybrid-combat`, built on `281dccf`. The first version of this report came right after it. PC path: `D:\DnD Meta Game\dnd-meta-game`.
- **After the final live scenes and the 40-suite run, one game line changed:** the Unbreakable Arrow went from 50 to 100 gp, because it is not used up. `economy-basis`, `campaign-import` and `integration` were run again after that.
- **Transcripts:** `docs/pm/economy-basis/transcripts/`. `final2-*` is the finished build. The others are earlier passes, kept because they were paid for.
- **To see it in the game** (`npm run dev`, then http://localhost:5173):
  1. Create a campaign from *A Most Potent Brew*, start a new session, and type "I walk to the small town."
  2. If the town has a shop, type "I go into the shop and ask what rope costs." The answer should be 1 gold.
  3. Type "I buy one rope." A "⚙ Paid 1 gp" line should appear, the purse should drop, and Rope should be in the inventory.
  4. Type "I find a scribe and have a letter copied, three hours of work, and pay." The line should say 6 gp.

# Report: where every price comes from (economy basis)

Builder: Claude Code (Opus 5.6), 2026-12-22, build v1.0.295. Brief: `docs/pm/economy-basis/BRIEF.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI (Kimi K3.1 Pro) plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, the dice and the record of what is true.

**The job.** Every price the player meets should come from somewhere: the 2024 books, then Aurora's Whole Realms Catalogue, then a wage for the hours worked. Only when all three are silent may the DM name a price, and then it is logged as an exception. The size of a place should also limit what is sold and cast there.

**Where the brief and the build or the sources did not match.** None of these stopped the work.

1. **Skilled work has two prices in the brief.** Section 3 says 2 gp a day, prorated. The later ruling says 2 gp an hour. I used the later one. See question 3.
2. **The 2024 book does not say how many shops a place has.** It gives a table of 20 shops to roll on, and no number of rolls. The number of rolls is my proposal.
3. **That table has no magic shop and no tanner.** The old build rolled both. New places no longer get either.

## Verdict

**PARTIAL: built and green on the targeted suites, the client build and the live scenes, with no secret leaked. The catalogue step is empty, because I could not get a usable copy of Aurora's. The full gate was not run; that is Zach's.**

## Files changed

One migration: **139**. Sizes are in bytes.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 77100 | `86c5060b4cd0e2d75dc3cf047c58e1c7130e47ec385ac2843eefe8a42a5892e7` |
| `client/package-lock.json` | edited | 57499 | `f8d82e8872f9eef150b2de776e3cda55267aa8ea0617cdda8d0f92ffbc6bd8be` |
| `client/package.json` | edited | 427 | `f59211a68fab92ccfbc9622bddf7493fd249c499b49442c7fba186566c09347a` |
| `client/src/components/TravelPage.jsx` | edited | 32685 | `2002b994c07e386b812a1f470acbec56631897201edda00e8b601b71a59e71bf` |
| `docs/pm/economy-basis/BRIEF.md` | new | 4180 | `93ff998d341c97726aaff5dd687612ab2993635eda14ef7df8c50374cc80951f` |
| `package-lock.json` | edited | 124787 | `5711d32f31b276c6addf083f505d80fb061fb22fd7e82107643ef73f220fd98b` |
| `package.json` | edited | 1912 | `8ec64cd5a500a94612c474dbbf6b893183a97cd9e2ce41701e4672a36310bf9e` |
| `server/data/aurorasCatalogue.js` | new | 1008 | `7f9c5e7561fa297e7688776d709e807a5f214ef83c988354e4288abe2c35948b` |
| `server/data/merchantLootTables.js` | edited | 81765 | `7379f009f635046b3a31f762055d75102f4b9f8fa72081b9870f3a04793c46d3` |
| `server/data/priceBasis.js` | new | 6687 | `bde1713e5cc40a7275e4d9dc17e1c48c10413ed68ac51c142d614c74e22048b3` |
| `server/migrations/139_price_basis.js` | new | 1876 | `c0e1e108479d405aaf5d8d16bb9d4de1d2a20479092e4ac18b98771880fd4c8a` |
| `server/routes/dmSession.js` | edited | 301997 | `012e3225b5389a986a912ad75e61854d96d815d2b92ea0f5d8bd9a9e0372913d` |
| `server/services/campaignBuilder/serviceRules.js` | edited | 13157 | `173b6802df711ef2b68ba025d103962c4a6bcbdfffc3fecb37b8fada62f32882` |
| `server/services/dmPromptBuilder.js` | edited | 209288 | `9afd3431069d66da6ac120f6c8bc35bdf9a2b91ef597a059c9db50ebc6f332e5` |
| `server/services/markerSchemas.js` | edited | 74339 | `bdeb9de5a847cd4d7f0f5a13f727056b952327f445751d56a60599ce95cdcaea` |
| `server/services/merchantOrderService.js` | edited | 21191 | `dc71bc36053462e0414a7f33481ac55a68767af7e6dd518fe9654677aee8e9bc` |
| `server/services/merchantService.js` | edited | 19193 | `bd77fba5caf61c9888d165a6a754f1c0f2b691e17ff35c1ae4ddb14c9fce3c3f` |
| `server/services/paidServiceService.js` | edited | 17796 | `ea53e5ebabe76a26fa86e718d960f189735343c11fe20c3a01240ddb07bf2e01` |
| `server/services/placeShopService.js` | edited | 10998 | `f087187d87fb7724953f900bbbad4fa3ad295f0edda27eed9d836a4745ca6a76` |
| `server/services/priceLogService.js` | new | 1372 | `3d1872ae291dfb4c3c5b4e15ca02fff6bf3d301b7d1c3ff627183536adc15929` |
| `server/services/travelService.js` | edited | 16459 | `6db8f37d917bdcdb6a4a4ff6f464493383651dd750ade3c249b1b807348551a9` |
| `tests/economy-basis.test.js` | new | 18934 | `23adb9b722bb8a3aa700060bfbf6b88220ed10363fee54c0aad5057313e561ae` |
| `tests/live/prompt-cleanup-live.mjs` | edited | 15045 | `227fee032f9190c95bd0b6c4610cbf6eccca65caf0ee68f3d1e33614b2380dd1` |
| `docs/pm/economy-basis/PRICE-CHANGES.md` | new | 19153 | `d119b5139e96fb5cf9de6d8e1ee64d6a2bd924e54ed46b13aecec9877018875b` |
| `docs/pm/economy-basis/transcripts/` | new, 15 files | 677421 in all | each in its `SHA256SUMS`, itself `8d8885e783ba8db8cb5eaaf708bae7fb0729b03a4c0e09392d2a6cdbaa7f2953` |

This report is new too.

## What was built, in play

1. **Shops charge the book's prices.** Weapons, armor and gear already did. Potions, scrolls, magic items and gems now do too. A rich shop no longer charges more than a poor one.
2. **Spells for hire** cost the 2024 price, plus any costly component. A village casts up to 2nd level, a town up to 5th, a city any.
3. **Size limits what is sold.** Nothing over 20 gp in a village, 2,000 gp in a town, 200,000 gp in a city. The DM is told the limit before it speaks.
4. **Work is paid by the hour.** Three hours of a scribe's time is 6 gp, whatever the DM writes.
5. **Other trades are on record.** A town may have a baker, a mason or a mapmaker. They have no shelf to open, but can be hired.
6. **A price only the DM names** is charged, flagged, and stays the same in that place.
7. **Every charge is logged** with what it rests on: book, catalogue, wage or unbased.
8. **Buying in words now works.** This was not in the brief's build list, but the live test showed it was broken. The player typed "I buy one coil of rope and five torches", the DM said the coin was paid, and **nothing left the purse and nothing arrived, in 12 of 12 tries**. Now the coin is taken and the goods are in the pack.

## Price changes, with sources

**212 of 474 shop items changed.** The full list, item by item, is in `docs/pm/economy-basis/PRICE-CHANGES.md`. The kinds of change:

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
| Untrained work | Whatever the DM named | 2 sp for an 8-hour day, prorated | 2024 rules |
| Carriage, boat and ship on the travel page | 0.3, 0.2 and 0.5 gp a mile | 3 cp, 1 sp and 1 sp a mile | 2024 rules |
| Riding your own horse, on that page | 0.1 to 0.2 gp a mile | Free | No fare exists for it |
| Hired flight and teleport, on that page | 2 and 50 gp a mile | "No set price" | The book has none |

**What I read as the 2024 source.** The free official rules document (SRD 5.2.1), and an online copy of the 2024 Dungeon Master's Guide for settlements, shops and gems. I did not have the printed books. Magic items outside the free document (mostly the common ones, such as the Cloak of Billowing) keep the rarity the game already had; I could not check those.

**The hired caster's bonus is now derived.** I took the weakest caster who could cast the spell: a starting score of 17, raised at class levels 4 and 8. That gives +3 up to 2nd level, +4 for 3rd and 4th, and +5 from 5th.

## The catalogue: what was extracted, and the gap

**Nothing was extracted. The registry has 0 rows, and I filled none of it by guessing.**

- **Where I looked:** the repo, the book folders on E:, Downloads, Documents, Desktop, and Google Drive file names. A search of the whole disk was stopped before it finished.
- **Online:** one scan with garbled text, which I did not use, and the Forgotten Realms wiki, which refused the request.
- **The gap:** all of its roughly 1,600 prices. Twenty items in the shops have no source because of it. They keep their old prices, marked unbased: cloaks, boots, gloves, belts, robes, a hat, a scarf, a satchel, plain rings and necklaces, the smokestick and the tanglefoot bag.
- **To close it:** Muse has the PDF. The place for the rows is ready (`server/data/aurorasCatalogue.js`): name, price, page. A row prices the matching item with no other change.
- **Aurora's as a shop:** it does not exist in play in any year.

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

- **The catalogue** (above).
- **Older campaigns have no place sizes,** so the size limits do not apply there. Book prices do.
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

## Needs Zach's decision

1. **Can Muse get the catalogue PDF, or its price pages, to the PC?** Without it the second source stays empty. That would be a short follow-up job.
2. **May a village herbalist sell a Potion of Healing?** It costs 50 gp, over the village limit of 20. The 2024 guide says most villages cannot stock one, but one with an alchemist or herbalist might. Right now none does. A town sells it, but not the stronger ones, which are for cities.
3. **Is a skilled worker 2 gp for a day or for an hour?** Both are now true: a hireling kept for a day costs 2 gp, and one hour of a craftsman's work also costs 2 gp. That follows your ruling, but a player could hire by the day to save money.
4. **Should the unsourced price movers stay?** Reputation, events, region, loyalty, bulk and haggling all change prices by amounts no book gives. I left them as they were.
5. **The gate.** Please run the full `npm test`.

## Verification evidence

- **Code commit:** `7bf0da9` on branch `phase-4-hybrid-combat`, built on `281dccf`. This report and the price list are the commit after it. PC path: `D:\DnD Meta Game\dnd-meta-game`.
- **After the final live scenes and the 40-suite run, one game line changed:** the Unbreakable Arrow went from 50 to 100 gp, because it is not used up. `economy-basis`, `campaign-import` and `integration` were run again after that.
- **Transcripts:** `docs/pm/economy-basis/transcripts/`. `final2-*` is the finished build. The others are earlier passes, kept because they were paid for.
- **To see it in the game** (`npm run dev`, then http://localhost:5173):
  1. Create a campaign from *A Most Potent Brew*, start a new session, and type "I walk to the small town."
  2. If the town has a shop, type "I go into the shop and ask what rope costs." The answer should be 1 gold.
  3. Type "I buy one rope." A "⚙ Paid 1 gp" line should appear, the purse should drop, and Rope should be in the inventory.
  4. Type "I find a scribe and have a letter copied, three hours of work, and pay." The line should say 6 gp.

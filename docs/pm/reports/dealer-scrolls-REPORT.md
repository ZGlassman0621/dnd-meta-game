# dealer-scrolls: report

v1.0.321, 2026-12-28, `phase-4-hybrid-combat`. There is no brief: Zach asked for this directly ("The DM has to know otherwise the game is broken").

## Understanding

A magic dealer could offer "Spell Scroll (2nd Level)". The game picked the spell only when the player paid, so if the player asked which spell it was, the Dungeon Master had no answer. If the DM made one up, the player was sold something else, or was told the scroll did not exist.

## Verdict

**Fixed.** Whoever offers a scroll now knows its spell, the DM is told it by name, and that same scroll is what the player gets. Targeted suites are green. **The full suite was not run. It is Zach's gate.**

## What was built

| Where | Before | Now |
|---|---|---|
| Magic dealers, bought or swapped | "Spell Scroll (2nd Level)", spell picked on payment | "Scroll of Barkskin", settled when the shelf is stocked |
| Shops in older campaigns | Same fault | The shop names its scrolls |
| A scroll promised as a job's reward | Spell picked when paid | Named when promised |
| A temple or scribe asked for a scroll by level only | Took payment, then gave a random spell | Asks which spell, and takes nothing until it is named |
| A scroll on order | The DM saw "Spell Scroll (1st Level)" | The DM sees "Scroll of Shield" |
| Tramontane Armor, which can be one of several kinds | Kind picked on payment | Settled when it is stocked or ordered, and the DM is told |

Shops in current campaigns already named their scrolls. Scrolls found as loot already had their spell set from the start. Cursed items still pass for what they look like, on purpose.

The real game's database has no magic dealers, shops or orders with an unnamed scroll, so nothing saved needed repair (checked on a copy).

## Test results

15 test files, 1,243 assertions, 0 failed: `loot`, `arcana-items`, `economy`, `merchant`, `commission`, `campaign-play`, `gameplay-loop`, `prompt-diet`, `campaign-rolling`, `marker-pipeline`. Twelve of those assertions are new, in `loot-dealings`, covering every row in the table above. The swap check changed earlier today is strict again: what is asked for is exactly what is handed over.

`local.db` (`3417b5bd…`) and `.env` (`852043b1…`) are unchanged.

## Cost and usage

No live model calls. How the real DM words its answer has not been tried.

## Not done

**Wizards cannot copy the scrolls the game hands out.** Copying into a spellbook accepts only the name "Spell Scroll of Shield", and loot, shops and dealers hand out "Scroll of Shield". The page does not list them and the server refuses them (`spellbookService.js:106`, `spellbookHelpers.js:301`). This is older than this job and is not fixed here.

## Decisions made

| Decision | Cost to reverse |
|---|---|
| A temple or scribe refuses until the spell is named, instead of choosing one | Small |
| Included older shops, rewards and the one armor, because they had the same fault | Small |

## Needs Zach's decision

Whether to fix the wizard copying bug next.

## Files changed

`server/services/lootLedgerService.js`, `lootTradeService.js`, `lootPartyService.js`; `tests/loot-dealings.test.js`; `docs/pm/architecture/loop-and-rewards.md` (one line on the new rule); `package.json` and `client/package.json` with their lockfiles.

## How to verify

Run `npm test`. In play: find a dealer in a city, ask which spell a scroll holds, then buy it.

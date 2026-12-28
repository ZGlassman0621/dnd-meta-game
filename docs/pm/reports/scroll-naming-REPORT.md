# scroll-naming: report

v1.0.322, 2026-12-28, `phase-4-hybrid-combat`. There is no brief: Zach asked for this directly ("copying needs to change how it takes in scrolls, and all scrolls should use the naming convention 'Scroll of [x]'").

## Understanding

Wizards could not copy the scrolls the game gave them. Copying looked for "Spell Scroll of Shield", and every scroll in the game is called "Scroll of Shield".

## Verdict

**Fixed.** Every scroll goes by "Scroll of [spell]", and copying takes that name. Targeted suites are green and the client builds. **The full suite was not run. It is Zach's gate.**

## What was built

- **Copying** works for scrolls that are found, bought, ordered or promised. The character sheet lists them, and its help text uses the new name. The longer name is still read if one turns up.
- **An unidentified scroll cannot be copied,** and the refusal does not give its spell away.
- **A copied scroll is used up on the loot record too.** Before, it left the pack but the record still had it as held.
- **The DM can no longer hand out a spell scroll for free.** Magic gifts were already refused, but "Scroll of Fireball" slipped past as an ordinary item. With copying fixed, that would have meant free spells. A scroll with no spell, such as a scroll of pedigree, is still fine to give.

"Spell Scroll (2nd Level)" remains only as a row in the price list.

## Test results

12 test files, 0 failed, 2,087 assertions counted: `spellbook` (1,249), `loot` (263), `arcana-items`, `campaign-rolling`, `audit-fixes-server`, `dead-screens`, `s1-campaign-gate`, `combat-resolution` (green; it prints no count). The client builds.

The new tests follow one real scroll all the way: dealt, unidentified and refused, identified, copied, and used up.

`local.db` (`3417b5bd…`) and `.env` (`852043b1…`) are unchanged. No scroll is saved in the real game, so nothing needed renaming (checked on a copy).

## Cost and usage

No live model calls.

## Not done

**Scribing a scroll by crafting still goes by level.** The recipes make a "Spell Scroll (1st Level)" and never ask which spell. Finishing one does not put it in the pack either, so no such scroll reaches play. Crafting belongs to downtime, which is after the MVP.

## Decisions made

| Decision | Cost to reverse |
|---|---|
| Copying still reads the longer name, in case one is typed or written by the DM | Small |
| Closed the free-scroll gap in the same change | Small |

## Needs Zach's decision

Nothing.

## Files changed

`server/services/spellbookService.js`, `lootLedgerService.js`, `lootDropService.js`; `server/routes/character.js`; `client/src/components/spellbookHelpers.js`, `CharacterSheet.jsx`; tests `spellbook-routes`, `spellbook-client-sheet`, `spellbook-service`, `loot-found`; `docs/pm/architecture/loop-and-rewards.md`; `package.json` and `client/package.json` with their lockfiles.

## How to verify

Run `npm test`. In play: with a wizard, find or buy a scroll of a wizard spell, identify it, and copy it from the spellbook panel on the character sheet.

# Report — heir-axes: the next hero's level follows their age and experience

## Understanding
A solo D&D game where an AI Dungeon Master plays everybody except your hero, and an engine keeps the rules and the record. When a hero dies you take up with an heir. Until now every heir began one level below. This job makes that level depend on how old the heir is and how much fighting they have seen, on top of level-up-systems-review.

Two things to know:
- **The game stops at level 20.** The brief's changes after party level 25 are built and tested, but cannot happen in play. With a top level of 20, no heir begins above 19.
- **"Party level" is read as the level the dead hero reached.**

The paste-in says commit and do not push; HANDOFF says push. **Nothing is pushed.**

## Verdict
**BUILT + GREEN** on the touched suites. The full `npm test` is Zach's gate and was not run. Version **1.0.331**, no migration, start commit `e78fcb2`.

## What was built (in play)
- On the sheet, **Take up after …** now asks two more things: how old the new hero is, and how much fighting they have seen. It says the level they would begin at before you confirm.
- **Level** = the dead hero's level, plus age (child −5, teens −2, young −1, prime 0, middle −1, old −3), plus experience (green −5, some −2, seasoned 0, hardened +2, legendary +4). Never under 1.
- **Caps:** a child 3; green 5; some 10; legendary two above the dead hero below level 10 and four above from 10; nobody over 19.
- **You take every level yourself,** as before: made at level 1 in the creator, then each level with its choices and your own die. Play waits until you are there.
- A hero who has already played keeps their own level, and is asked neither question.

| Dead hero | Heir | Begins at |
|---|---|---|
| 12 | child, hardened | 3 |
| 12 | old, some | 7 |
| 8 | prime, seasoned | 8 |
| 8 | prime, green | 3 |
| 9 | prime, legendary | 11 |
| 10 | prime, legendary | 14 |

Two consequences of the numbers as given:
- A prime, seasoned heir now begins **level with** the dead hero, not one below.
- The legendary cap steps from 11 (dead hero at 9) to 14 (dead hero at 10).

## Deeper pass
- **The page showed the old level.** It was told "one below" by the server; it now works from the same rules file as the server.
- **A long climb:** a fighter heir taken from 1 to 14 (subclass, four ability increases, one feat) and a sorcerer heir from 1 to 5 (subclass, six spells, a cantrip). Nothing was lost, and no further level could be taken.
- **Suspected, and not a fault:** a creator save knowing only level 1 could undo the climb's spells. The existing guard refuses it; there is now a check for that.

## Test results
| Suite | Assertions |
|---|---|
| heir-axes (new) | 58 passed, 0 failed |
| level-up-systems | 224 passed, 0 failed |
| loot-dealings | 146 passed, 0 failed |
| dead-screens | 86 passed, 0 failed |
| unhook-old-creators | 86 passed, 0 failed |
| sql-columns | 4 passed, 0 failed |
| 25 `creator-` files | 5984 passed, 0 failed |

`vite build` passes. ESLint on the two server files shows the same 11 problems in `character.js` as at the start commit, and none new.

**Real database:** suites ran through `npm test`, on throwaway databases. `local.db` was `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` after the edits and after the last run, the same as in the level-up report. The test hook stopped one command of mine (an inline edit to a test file); nothing in it ran.

## Not done / still open
- **Not tried in a real browser or with the live model.** The page was tested in a simulated browser.
- **Expertise, Metamagic, Divine Order and the other class choices** named in the level-up report are still not stored, for heirs as for everyone.
- **A high-level heir gets no extra gold or gear** for their level, beyond what passes from the dead hero.
- **Not tested:** whether "Edit in creator" after a climb keeps the ability increases. That page may edit scores, as ruled earlier.

## Decisions made (reversible, for veto)
| Decision | To reverse |
|---|---|
| You pick age and experience from lists; nothing is worked out from the written age | a page change |
| Only the resulting level is kept, not the two answers, so the DM is not told them | one migration |
| A request with neither answer counts as prime and seasoned (the page always asks) | one line |
| After party level 25, changes happen in whole steps and stop at 50 | a few lines in `heirRules.js` |
| "Creator builds the heir" is met by the creator at level 1 plus the level-up page, as built before | a new creator stage |
| The wording of the choices ("In their teens", "They have seen some fighting") | text |

## Needs Zach's decision
Nothing blocks the gate.

## Cost and usage
No live model calls. This session's share of the $30 plan cannot be measured from here.

## How to verify
1. `npm test` in `D:\DnD Meta Game\dnd-meta-game`.
2. `npm run dev`, open `http://localhost:5173`, and open the sheet of a hero never played while a dead hero is on record.
3. Under **Estate**, choose **Take up after …**, answer the three questions and check the level shown.
4. Confirm, then go to **Play**: it asks for those levels first.

## Files changed
The commit that holds this report holds all of these.

| Path | Bytes | SHA-256 |
|---|---|---|
| `client/package-lock.json` | 57499 | `a4bed3df632fc2c0e83f5eeed8c47a66b8d6377afd364614e2d591738c53be50` |
| `client/package.json` | 427 | `68030c137ed489e7f41ed572f07f61fce1ba049ab303100ec5176b45366d8d02` |
| `client/src/components/EstatePanel.jsx` | 5827 | `56a16eec9f57e6a4629bd2b7472605a806e655f1e00292f8432f4a2b464f951b` |
| `client/src/data/heirRules.js` (new) | 2710 | `c19b0b502ba8d4f2cd824e933ebc0bc3876665d022a3484b5a8123b76dee7265` |
| `docs/pm/architecture/characters.md` | 23697 | `4eaaba7129077f7c835b32e417dbf835ae463ece0d6025038c3f77a8a9d5260b` |
| `docs/pm/heir-axes/BRIEF.md` (new) | 589 | `ff0be74bb2c68a6e12d6e53c4be3ce69b31843bd7c1cc52adbdbb464d008392c` |
| `package-lock.json` | 124787 | `8dbbe0c977fd4bbd658263e0d587daa7396cd491949a2d4c5844e5b5f362e493` |
| `package.json` | 1912 | `d482bbefbd5e0fb6f8d5bdfabc20b151e1ffd2a895998a30794a967125509e85` |
| `server/routes/character.js` | 498290 | `a00153bb2be7dfd5e89c0dfcaff5aab46f330ddabf318cf7db7f9c2b351a1b4f` |
| `server/services/estateService.js` | 25263 | `a1903c62f4bb51dd9b031e4f74fac414cad47dd513af90d356d93f81ad4e4f60` |
| `tests/heir-axes.test.js` (new) | 10861 | `d4b77d03db1ab0b956ae5a548d42e9e9d2032ff153de3739acddf3f40e9802e0` |
| `tests/level-up-systems.test.js` | 60424 | `184ffbdbd16c3e2342a3d0849dc0df4b1751a11245338b2e716916ce8eee4ef2` |

`DnD Meta Game UI.html` was already in the folder, untracked, and was left alone.

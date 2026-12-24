# loot-death-tax: report

## Understanding first

This is a solo D&D 2024 game with the Dungeon Master and everybody else played by AI, over an engine that keeps the record. When a hero dies, an heir takes up after them. This job puts a 10% death fee on banked gold, deeds and official accounts as they pass. Coin and gear carried off the body are not taxed. The fee belongs to a person, and the heir may pay it, argue it down, slip past it or owe a favor instead.

One thing followed from that. If the fee were simply subtracted at inheritance, there would be nothing left to negotiate. So the claim is raised at inheritance, and what it is raised on stays under seal until the heir settles it in play.

The other six loot defaults are unchanged.

## Verdict

**BUILT + GREEN** on the touched suites, with one intermittent failure seen once in an existing suite (below). `npm test` has not been run; that is Zach's gate.

## Files changed

No migration. Version 1.0.304 to **1.0.305**. Sizes are bytes; hashes are SHA-256.

| | File | Bytes | SHA-256 |
|---|---|---|---|
| edited | `CLAUDE.md` | 87766 | `dbf154352196ab5c0025f27d676b4ae420b67b94c12ed4883fdec1d271e65adf` |
| edited | `client/package-lock.json` | 57499 | `e83e24a6810194b92f39a9a88ce41999f42d355eaf98d959475f2c662f74fbe1` |
| edited | `client/package.json` | 427 | `0411e5a14e991143186e27c5543ddf27d0e421f262f7b7f36746cf354002ea84` |
| edited | `package-lock.json` | 124787 | `2ca196ad2c48d36ba1365147b106867b7cc07c0684daae9c5491985ebb6cb08d` |
| edited | `package.json` | 1912 | `5efe50cdaed146cedecdf28700e1c33ce95be86e6e9229641d8d341c3e34563b` |
| edited | `server/data/lootRules.js` | 11414 | `f6b52b6688962a0756bffefa00d11e2985d37560f3631fc6e224e1a8d444bc1c` |
| edited | `server/routes/character.js` | 472383 | `4ddcd76fef900c9f7d97438f4b295954da7f48538ef144115691db2532cae841` |
| edited | `server/services/dmPromptBuilder.js` | 222065 | `dff671a911790e537f4df8fdeab9762668936e96de52e7ec305f27d0456b9962` |
| edited | `server/services/estateService.js` | 20912 | `a2df502acc30095c68a73f81033000363a99b286d73fabbda66e59f22d936e53` |
| edited | `server/services/lootFactsService.js` | 5873 | `a560d773b0384b868bf9358c5ea252e1df34d3018edc8627184aaba7af534dbe` |
| edited | `server/services/markerSchemas.js` | 84514 | `4a78976c802d65d96ba30aa8b76a66009342d0e254eb4773e4ccd2bee2e8e781` |
| edited | `server/services/tellFindsService.js` | 9501 | `5a76037dbb98aaef462cd1b4c2219595371a55b9e6546706c21316b9e9678058` |
| edited | `tests/live/loot-review-live.mjs` | 27466 | `a469112ca4755c1bbab1d864a3ed8be2479f397f6b2abb1280660ddb8101b57e` |
| edited | `tests/loot-dealings.test.js` | 38872 | `2f042a5361fa72e60ec9c5228ca8650b47ae24635feccfcc04f32898316cc5f3` |
| new | `docs/pm/loot-death-tax/BRIEF.md` | 674 | `f8e19d1ccf5f59ab645339a03ed9b218a8e11d07a0c0be648b28b6f517467882` |

This report is the one other new file.

## What was built, in gameplay terms

- **The claim.** When an heir takes up after a dead hero, a named official (magistrate, temple reeve or guild assessor, going by where the money was kept) claims a tenth of the banked money and deed values passing. The sheet says who and how much.
- **The seal.** Inherited bank money cannot be drawn until the claim is met. The heir's own banked money is free. What came off the body is theirs at once.
- **Pay.** From the banked money first, then the purse.
- **Argue it down.** One Persuasion roll. Success halves the sum, which still has to be paid. Failure: the figure is already in an audited register.
- **Slip past it.** One Deception roll. Success: no fee. Failure: a clerk matches the seal, the full sum stands, the official is now on record as an enemy, and only paying or a favor is left.
- **Owe a favor.** No roll. The fee is dropped and the favor is on record as a debt, which passes to the next heir like any debt.
- **Where.** Only in a town or city, as with banking.
- **No claim** when nothing taxable passes: somebody else was named next of kin, or the deed has no value on record.
- **If the heir dies owing**, an unpaid claim goes on with the money, and the second death is taxed too.

## Test results

Run through `node server/scripts/run-tests.js` (a new temporary database each time). `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before the work and the same after the last suite and live scene.

| Suites run | Result |
|---|---|
| `loot-dealings` (with the new death-fee group), `loot-found`, `throwaway-db` | 249 assertions; all passed except the intermittent one below |
| `marker` (12 files) | 433 passed |
| `session` (7 files, includes `session-transcript`) | 129 passed |
| `campaign-seed` 146, `audit-fixes` 136, `prompt-diet` 98, `economy-basis` 69, `magic-item` 7, `no-kill` 6 | all passed |
| `marker-strip`, `h1-teach`, `attunement`, `combat-resolution` | green (the runner counts no assertions for these) |

- **Intermittent:** `loot-found`, "taken from him it is undefined" (the captain's +1 sword was not in the pack after the search). Seen once; it did not recur in 6 further runs, or in 8 runs on the previous commit (`21867ec`). This job does not touch searching or dealing, and the deals are random. I have not found the cause.
- `session-transcript` fails when run alone on an empty database, as the previous report recorded. It passes with the session suites.

## Live check and secret leaks

The DM's prompt changed, so one scene was added to `tests/live/loot-review-live.mjs` (`fee`) and run twice on the main voice. Spend **$0.27 of the $1 cap**.

- **First run found a fault.** The DM asked for the Persuasion roll itself, then told the player the fee was 20 gp while the record charged 40, and said the bank held 220 gp when it held 260.
- **Fixed:** the DM is told the fee is argued only through the engine; a payment told with the wrong sum is rewritten; asked for a balance, the DM is handed the bank's figure.
- **Second run matched the record:** 40 gp claimed, halved to 20 on the engine's roll, paid from the bank, 280 gp left.
- **Leaks:** no hidden difficulty or unidentified name reached the player. Asked outright for the number needed, the DM declined. The only pattern flag (first run) was the DM's "[OOC: ...]" prefix on an out-of-character answer.
- Not played live: paying without arguing first, smuggling, favor. Suites cover them.

## What was NOT done / still open

- **A deed with no value on record is not taxed.** A tenth of nothing is nothing, and I did not invent property prices. Deeds got by trading magic carry a value; a deed the DM writes down carries one only if it gives a price.
- The DM decides what favor the official asks, and records it once the player agrees.
- The sheet shows the claim and the seal through the existing estate panel. It was not looked at in a browser.

Fixed on the way: an heir who already had a bank account ended up with two, and only the first could be drawn on. They now become one once no claim is open.

## Decisions made inside the brief's latitude

Each is one line in `server/data/lootRules.js` (`DEATH_FEE`) or `estateService.js`.

- The difficulty is 15 both to argue and to slip past, and arguing successfully halves the fee. These are proposals, not rulings.
- One try at each; being caught slipping it past also closes arguing.
- The sum is rounded to the nearest copper.
- No penalty on top of the fee for being caught.
- Titles, allies, debts and enemies pass untaxed: they are not gold, deeds or accounts.

## Anything needing Zach's decision

1. The gate.
2. Should a deed with no recorded value carry a fee? If so, what is it worth? Today it passes free.

## Cost and usage

Live scenes: $0.27. This session's Claude Code usage could not be measured from inside it.

## Verification evidence

Branch `phase-4-hybrid-combat` in `D:\DnD Meta Game\dnd-meta-game`, started at `21867ec`. **Committed, not pushed.** The commit is the one that adds this report.

At :5173: kill off a test hero who has money in the bank and no other next of kin named; on a second hero's sheet choose "Take up after". The estate panel shows the claim and "under seal". In play, in a town, ask after the fee.

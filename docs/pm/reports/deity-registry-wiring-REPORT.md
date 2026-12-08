# Report — deity-registry-wiring: the DM knows the character's god

## Understanding

The project is a solo D&D 2024 game in the Forgotten Realms with an AI Dungeon Master. Until now the DM was told only the name of a character's god. This job puts the two faith books' text into the game's god data and hands the DM that god's dogma, holy days, symbol, favored weapon and temples, for the player and companions.

Where the brief and what I found differ:

1. **One acceptance line cannot be met as written.** It expects Lathander's prompt to show a favored weapon. The registry (compact and full) says "Not named in the entry" for Lathander. Only 2 of 55 gods have one: Mask and Iyachtu Xvim. I did not turn avatar weapons into favored weapons.
2. **The game's list was not the registry's 55.** `deities.json` had 55 entries, but they were 37 registry gods, 16 others, Atheist and Agnostic. I added the 18 missing registry gods, so it now has 73.
3. **"Present in both lists" was not done for the piety list.** A piety entry needs a title, piety-gaining and piety-losing acts and four reward tiers. The registry gives none of these, and the brief says not to invent data or change piety. The piety list is unchanged at 53 and lacks those 18 gods.
4. **`HANDOFF-2026-12-07.md` is not on this Mac.** I followed `docs/pm/HANDOFF.md` plus the Mac override in `HANDOFF-2026-12-03.md` (in Downloads) and your message.

## Verdict

**BUILT + GREEN on the suites run**, except acceptance line 2's favored weapon for Lathander (item 1 above). The full gate has not been run.

## Files changed

Code commit `16c59e6`, branch `phase-4-hybrid-combat`, Mac copy `/Users/zach/Documents/DnD Meta Game`. No migrations. Version 1.0.249.

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| `client/src/data/deities.json` | edited | 332594 | `7c72e9d9cc0bd5f193d1e43ef0806facb0319fc39f403d9f4924441f4b4091e6` |
| `server/services/deityService.js` | new | 5243 | `ca7d3679bf81bbeea6d555cc9df67b76ab8e6f14c1a66ff5702f658e8400ad96` |
| `server/services/dmPromptBuilder.js` | edited | 203941 | `6b41a3edc2e0538026da6b000040c754fe3ed88873def6403bb1d43d9b8b6c60` |
| `server/routes/dmSession.js` | edited | 275358 | `573dd626d1afe892d15b2cb83be656cad336c03d967f61bfd11a5cbce1f5d1bc` |
| `client/src/components/creator-next/Stage2ClassCalling.jsx` | edited (comments) | 41965 | `220915487e99124082faaccd37cabae8ef656b6bcc2553967a96ef21d0609375` |
| `tests/deity-registry-wiring.test.js` | new | 8820 | `261a8883137acb9a0cadcfe78b9bd74018a8b14b6f904ad3aeb5f095be920312` |
| `tests/session-start-route.test.js` | edited | 5123 | `51defe4fe98e87f7ea09c9f6df8016dcb6eae4b7dc344b4e6909d5c4ed7a3c8f` |
| `tests/creator-round-3.test.js` | edited | 13323 | `628417115566960ed7cb6a5cc76760a0495ceca533732a2d6daaababae2fb82d` |
| `tests/creator-test-notes-1-client.test.js` | edited | 21424 | `c6cc737f5850857ed36fdab5fa745015a63ff01eb2203ec4d112d69d09e301f3` |
| `CLAUDE.md` | edited | 45930 | `d0d504da6608f4370c51bb2b5ecf351a5832230e95d94d2b114dbc139f47ab51` |
| `package.json` | edited | 1710 | `6ed41ddef52f62e34333f36bca6a7952cc3b6c123dd3ab93c75cae6dadd7b729` |
| `client/package.json` | edited | 427 | `32390dec3300d04f79e0ee32bf8719fa5c98b5440472c08f450e2e78714132f7` |
| `docs/pm/deity-registry-wiring/BRIEF.md` | new | 11164 | `e7fb61999ab403de35e2718799076eaf7e1dc463d06d2ef5cd1492576647db6a` |

## What was built (in play)

- When a session starts, a character or companion who follows a registry god gives the DM that god: symbol, favored weapon (if named), dogma, holy days from both books, centers of worship and temples. It is sent whole.
- A blank faith adds nothing. A god outside the registry shows the name only, as before.
- The Faith pickers (creator, character sheet, party builder) now offer 18 more gods.
- The background story options are stored and not used anywhere yet.
- Piety is unchanged.

### Which version of a disputed god the DM gets

The year is the session's date: the built campaign's clock, else the chosen era, else an imported plan's year, else the character's own year if it is not 1492, else the world clock. It is fixed when the session starts.

| Year | Bane, Bhaal, Myrkul | Leira | Amaunator |
|---|---|---|---|
| before −357 DR | still a mortal; the DM is told there is no church and Jergal holds death | alive | dead |
| −357 to 1357 DR | alive | alive | dead |
| 1358 to 1484 DR | dead (1996 book) | dead | dead |
| 1485 DR and later | active (5e-era book) | active | active |
| no year | dead (1996 default) | dead | dead |

Gond's festival is always the 12 days after Greengrass. Both dates are stored.

**Cases where neither book fits the date:**

- **1371–1484 DR, all five:** the 1996 default (dead) is used.
- **Before 1358 DR, Bane, Bhaal, Myrkul, Leira:** both books are wrong. Per your "alive is alive" ruling the DM is told the god lives, with the 1996 text and no death account.
- **Before −357 DR, the Dead Three:** mortals, per your ruling.
- **Before 1358 DR, Amaunator:** the registry does not say when he died, so he gets the default (dead). See the question below.

## Prompt size

Measured by the new test on a minimal session at 1492 DR.

| Case | Characters |
|---|---|
| Lathander cleric with a Tempus companion, before | about 63,770 |
| Same, after | 70,460 |
| One Lathander block | about 2,600 |
| Typical (middle) god | about 3,600 |
| Largest (Waukeen) | about 5,960 |
| Smallest block (Gwaeron Windstrom) | about 560 |

The example grows by about 6,700 characters, roughly 1,700 tokens at 4 characters per token (an estimate). The model's window is 65,536 tokens and the whole example prompt is about 17,600. **I do not judge a cap necessary.** Each further companion with a registry god adds another block, including a god already described.

The browser download also grows: the god file went from 2 KB to 120 KB compressed.

## Test results

Only the suites this job touches were run, all green. Assertion counts where the runner prints them:

- `deity-registry-wiring` 101/101 (new)
- `session-start-route` 13/13 (now also checks the god reaches the stored prompt)
- `creator-next-stage*` 9 files, 1722
- `turn-*` 5 files, 226
- `campaign-fill` 204, `campaign-secrets` 166, `campaign-play-slice` 160
- `mixed-ancestry` 121, `return-loop` 112, `creator-polish-round-2` 97
- `rest-calls-client` 58, `s1-campaign-gate` 52, `chronicle-rollup` 51, `mythic` 2 files 48, `progression-prompt` 43, `gray-out-client` 35
- The other `session-*` files: green
- File green, no count printed: `dm-prompt-builder`, `creator-test-notes-1-client`, `creator-round-3`, `repo-check-fixes-alignment-lifestyle`
- Client build succeeds (the existing large-chunk warning remains).
- Lint on the touched server files reports 2 errors in `dmPromptBuilder.js` (`worldSettingSection`, `pacingGuidance`), both in lines this job did not change.

Two existing tests changed because the god list grew: the entry counts (55 → 73, Faerûnian 35 → 53), and "every faith has a description" now names five exceptions.

## Where the registry is silent (field left out)

| Field | Gods without it |
|---|---|
| Symbol, dogma, holy days (1996), centers of worship, avatar | the nine short profiles: Asmodeus, Corellon, Gwaeron Windstrom, Hoar, Jergal, Moradin, Red Knight, Savras, Valkur |
| Favored weapon | all but Mask and Iyachtu Xvim |
| Later book: characterization | Lathander, Milil, Ao, Ibrandul, Iyachtu Xvim, Moander, Shaundakul, Red Knight, Savras, Valkur |
| Later book: holy days | Ao, Ibrandul, Iyachtu Xvim, Moander, Shaundakul, Asmodeus |
| Later book: temples | Tymora, Beshaba, Ao, Ibrandul, Iyachtu Xvim, Moander, Shaundakul, Asmodeus |
| Story options | Ao, Ibrandul, Iyachtu Xvim, Moander, Shaundakul, Gwaeron Windstrom (Red Knight has 3, not 4) |
| Description in the pickers | Gwaeron Windstrom, Hoar, Jergal, Red Knight, Valkur |

**Asmodeus gets no god block**: his profile has none of the fields the DM is sent.

## Not done / still open

- **Lathander's favored weapon** (see Understanding, item 1).
- **18 gods have no piety entry** (item 3). Adding them needs piety rules someone writes.
- **Earlier-dated campaigns:** the book text mentions later events (the Time of Troubles, Midnight as Mystra, Cyric). One line tells the DM those have not happened yet; no text is removed. Whether the local model obeys it is untested.
- **Gods who had not yet become gods** (Cyric, Kelemvor, Iyachtu Xvim in early years) have no rule. Only the Dead Three were settled.
- **Waukeen's "Missing" heading** is not passed to the DM; it is not one of the six disagreements.
- No live-model check and no browser check was run.

## Decisions made (reversible, for veto)

| Decision | Reversal cost |
|---|---|
| All registry text lives in `deities.json`; piety list untouched | Small: move fields |
| 1485 DR starts the 5e-era version. Neither book gives a year; this number is mine | One constant |
| The DM gets both books' holy days and temples, except disputed gods (one book) and Gond's later-book holy days | Small |
| The extractor's own remarks (spelling notes, "settled" notes) are left out of the data. Death accounts for Bane, Leira, Moander and Ibrandul are stored apart from the dogma so an earlier year can omit them | Small |
| The five "active" status lines and the Myrkul, Amaunator and Bhaal "dead" lines are short summaries of the registry's two-book notes, not book text | Text edit |
| New gods are listed as Faerûnian, with the portfolio as their picker description. This includes Ao and dead gods such as Moander | Delete or filter entries |

## Cost and usage

I cannot measure this session's cost or the remaining monthly allowance.

## Needs Zach's decision

1. **Should most gods have a favored weapon, and from which source?** The two faith books name one for only Mask and Iyachtu Xvim. I checked both registry files. I do not know which book you would want the others from.
2. **In what year did Amaunator die?** The registry says he is dead but not when. Today a campaign set before 1358 DR, including one at −360 DR, tells the DM he is dead.

## How to verify

1. Gate: `npm test` on the Mac.
2. `npm run dev`, open http://localhost:5173, and open an existing character in a campaign.
3. Edit the sheet, set Faith to Lathander, save.
4. Start a new session and ask the DM, "What do I do at dawn on Midsummer?" Expect the Song of Dawn.
5. Open any Faith picker: Talona, Lliira and Jergal should now be listed.

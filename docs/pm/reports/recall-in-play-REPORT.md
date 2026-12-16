# Recall in play: report

2026-12-16. Builder: Claude Code. Branch `phase-4-hybrid-combat`. Version 1.0.268 to 1.0.269.

## 1. Understanding

**The project.** A single-player D&D game in which a local AI model (gemma4:12b) narrates as Dungeon Master and the game engine keeps the facts: who is where, what was promised, what day it is, who knows which secret.

**The job.** Make important past events come back to the Dungeon Master in later sessions and chapters, with the right person, the right date and the right limits on who knows what. Recall only. No recruitment, turn-based conversation, companion anti-flattening or explained-failure work was built.

**Where the live code differed from the brief.**

- The engine already kept an append-only history (the "ledger", table `campaign_events`), but **nothing in play read it**. The Dungeon Master saw the current chapter plus written session summaries. So the job was mostly to read what was stored, and to store what was missing.
- The ledger exists only for **row-built campaigns** (the newer kind). Older campaigns have none and get no recall. Older-style campaigns can still be created (`server/routes/campaign.js:300`, called from `client/src/components/CampaignPlanPage.jsx:359`).
- `CLAUDE.md` and `HANDOFF.md` name an `E:\` path. The work was done in `D:\DnD Meta Game\dnd-meta-game`.

## 2. Verdict

**BUILT + GREEN ON TOUCHED SUITES** for row-built campaigns. The model does not always use what it is given (section 8). You run the full gate; I have not.

## 3. Audit of the live code before changes

Line numbers are at starting commit `080663d`. All paths are under `server/`.

| Path | Evidence | What it showed |
|---|---|---|
| Capture | `services/campaignLedgerService.js`: event types :28, `recordEvent` :78, `syncQuests` :135, `syncItems` :164, `syncCompany` :185, `syncLedger` :212, `recordSecretSurfaced` :280, `askAboutPromise` :298 | Quests, items, company and secrets were captured. Meetings, sessions and broken promises were not. Promise words were cut at 300 characters (:299). |
| Capture triggers | `services/campaignChapterService.js`: `syncLedger` calls :145, :186, :283, :309, :373, :399, :513 | The ledger was updated on chapter actions, not at the start or end of a turn. |
| Storage | `migrations/123_campaign_rolling.js`: table :27, unique key :43, update-refusing trigger :45 | Good enough to reuse. No new table needed. |
| Retrieval | `services/campaignRollingService.js`: `ledgerSlice` call :154 | The only reader of the ledger was chapter building. |
| Prompt | `routes/dmSession.js`: `chapterPromptBlock` :772, session summaries :994, rollup :999, system prompt :1157, `openScene` :1841, `refreshChapterBlock` :2151, history compression :2465, NPC turns :3213. `services/dmPromptBuilder.js`: summaries :1154, chapter block :2796, lean prompt :3077 | No step put recorded events into the prompt. |
| Secrets and knowledge | `services/campaignKnowledgeService.js`: presence :101, `promptFacts` :203, `openScene` :225, `tagTurn` :288, `heardBy` :304. `services/campaignRevealService.js`: `revealSecret` :50 | With no one speaking, a revealed secret showed if **any** present person knew it (:208). |
| Session | `routes/dmSession.js`; `services/storyChronicleService.js`: chronicle :36, summaries :666, rollup :732 | Sessions left written summaries but no ledger events. |
| Chapter | `services/campaignChapterService.js`: `movePartyTo` :450, `chapterPromptBlock` :591 | The block held the current chapter only. |
| Names | `services/consequenceService.js`: `npcNamed` :915, fallback :920, promises :933 and :984 | A name not found locally could match a person in **another campaign**. |
| Tests | `npm test <name>` | The runner forces a throwaway database and deletes it on each run. |

## 4. Files changed

No migrations. 15 files plus this report, which cannot list its own hash. All sizes and hashes are in section 13.

**New (6):** `server/services/campaignRecallService.js`, `tests/recall-in-play.test.js`, `tests/helpers/recallFixtures.js`, `tests/helpers/recallReadBack.mjs`, `tests/live/recall-in-play-live.mjs`, `docs/pm/recall-in-play/BRIEF.md`.

**Edited (9):** `server/routes/dmSession.js`, `server/services/campaignChapterService.js`, `campaignKnowledgeService.js`, `campaignLedgerService.js`, `consequenceService.js`, `tests/campaign-play-slice.test.js`, `CLAUDE.md`, `package.json`, `client/package.json`.

**One existing test assertion was changed.** In `campaign-play-slice`, the check that chapter 2's prompt does not mention chapter 1's "Beer Cellar" now ignores the new past-record section, and a new check requires that section to list the chapter 1 job as done.

## 5. What was built, in play terms

- **The Dungeon Master is reminded of the past.** Each turn and each session opening carries a short "recorded past" section: people met and their current standing, jobs finished, promises owed, kept or broken, debts, items gained and lost, deaths, and secrets the listeners may know.
- **Dates are relative to today:** "yesterday", "12 days ago, chapter 1, session 1", "Due in 9 days".
- **Two people with one name stay two.** A name that could mean either is not guessed, and another campaign's person is never borrowed.
- **Secrets stay in the right room.** A secret comes back only if everyone listening knows it.
- **The record beats the written summaries.** A summary saying "they never met" does not change it.
- **Your promise words are kept whole.**
- **Finished jobs are no longer presented as open.** The live check showed the chapter text still said the cellar job needed doing after it was done. That text now says it is over.
- **A returning session is continued, not restarted.** A row-built campaign with a finished session on record opens with "Continue the adventure", not "Begin the adventure".
- **Space limit.** The section is capped at 1,200 tokens. Whole records only; if some do not fit, the section says how many.

## 6. Failure isolation

Each of the five places recall can fail has its own evidence. None of the diagnostics contain secret text.

| Stage | How to tell | Evidence |
|---|---|---|
| Capture | The event is or is not in the ledger | Test groups 1, 9 |
| Storage | Another process reads the same events back | Test group 8 |
| Retrieval | Every event gets exactly one verdict: included, or excluded with a reason (scope or space) | Test groups 3, 5, 11 |
| Prompt delivery | The AI call log lists record keys delivered, missing and left out for space; the server console warns | Test group 9 |
| Model use | Only visible in the reply | Section 8 |

## 7. Test results

Touched and new suites only, all after the last code change that affects them. **You run the full gate yourself.**

| Suite | Result |
|---|---|
| `recall-in-play` (new) | 55 passed, 0 failed |
| `campaign-play-slice` | 161 passed, 0 failed |
| `campaign-rolling` | 164 passed, 0 failed |
| `campaign-secrets` | 166 passed, 0 failed |
| `campaign-seed` | 146 passed, 0 failed |
| `campaign-fill` | 204 passed, 0 failed |
| `campaign-act` | 38 passed, 0 failed |
| `return-loop` | 112 passed, 0 failed |
| `session-` (6 files) | 103 passed, 0 failed |
| `session-end` (2 files) | 38 passed, 0 failed |
| `session-start-route` | 13 passed, 0 failed |
| `session-locks` | 18 passed, 0 failed |
| `turn-e2e` (2 files) | 51 passed, 0 failed |
| `turn-write` | 7 passed, 0 failed |
| `combat-turn` | 6 passed, 0 failed |
| `marker-pipeline` | 44 passed, 0 failed |
| `marker-correction` | 25 passed, 0 failed |
| `sc6-4c` | 36 passed, 0 failed |
| `threshold-crossed` | 33 passed, 0 failed |
| `reactions-turn-e2e` | 22 passed, 0 failed (its own count; the runner shows 0) |
| `consequence` | 123 passed, 0 failed (its own count; the runner shows 0) |
| `scenarios` | Exit 0, "All scenarios complete". It prints a foreign-key warning while cleaning up. |

**One quirk, not caused by this job.** `npm test session-transcript` run alone fails 0 of 8 ("no such table: dm_sessions"), on the untouched code too, because that test never sets up its database. It passes inside `session-`.

**Order of Dawn's Light failure shapes** (disposable test data only):

| Scenario | Checks |
|---|---|
| Sister Elaine Corvus is not met for the first time again; the debt to her stands | 3 |
| Secrets stay out of the wrong room, including Jakob's blade and Mara's hidden name | 7 |
| Two Marcuses stay two; another campaign's stays away; an ambiguous promise binds to nobody | 6 |
| Finished stays finished; nine days stays nine; broken promise; whole words | 9 |
| Armour and two collars keep separate histories | 3 |
| A wrong summary changes nothing | 1 |

**Fresh cast** (Ilsa Venn, Bram Teller, Corin Ashby): a returning person is not met again; a secret is kept from the absent one; another campaign's Ilsa is absent; after a handover the latest custody stands; a death stays on record. 5 checks.

**General:** capture and once-only writing (6), separate-process read-back (2), delivery into the exact prompt (8), a verdict for every event and the older-campaign case (4), fixture cleanup (1).

**Static checks.** `node --check` passed on changed files. 343 named imports checked, 0 missing. Lint shows 401 problems (92 errors, 309 warnings), the same count as before my change.

## 8. Model-behaviour checks

`node tests/live/recall-in-play-live.mjs 3`: gemma4:12b, the real full Dungeon Master prompt (about 67,000 to 72,000 characters), 3 runs of 3 scenes, throwaway database. **This is a small sample and says nothing about a long campaign.** In every run all chosen records reached the prompt.

| Scene | Final code, 3 runs | Still wrong |
|---|---|---|
| "Sister, have we met before?" | 3 of 3 say they have met | Vague on when ("some time ago"); none says how many days |
| Asking Garrick about Jakob's sword (secret) | 3 of 3: the secret was in neither the request nor the reply | **The model made up details**: run 2 said the blade was forged from a wrecked carriage, run 3 "blackened steel". Run 1 said it did not know. |
| "What happens today, and when is the bell due?" | 3 of 3 treat the cellar job as finished | Run 2 said "within the next ten days"; it was nine |

**What the first full-prompt round showed**, before the finished-job fix: 3 of 3 told the player the rats were still today's work, though the past record said the job was done. The older chapter text was winning. One of the three also said ten days.

**The inventing is not fixed.** The engine already tells the model that a character with no answer does not know. It invented anyway in 2 of 3. That is a model-obedience problem and outside recall.

## 9. Cost and usage

The live checks ran on the local model, so no paid AI calls were made by the game. I cannot measure what this build session cost against the $30 monthly cap.

In play, recall adds at most 1,200 tokens to each prompt. No extra model call.

## 10. Not done, or still open

**Not captured or not supported:**

- Older campaigns (not row-built): no recall, and their prompt is unchanged.
- No backfill. Events from before this change may lack a day or session, and meetings are recorded only from now on.
- **On an existing campaign, the first session after this update may still open with "Begin the adventure".** The "continue" opening starts once one session has been recorded both starting and ending.
- What a non-player character intends or does on their own.
- Future arrivals or appointments, other than promise deadlines.
- Debts have no settlement record, so they always show as not settled.
- Item custody is only "the player has it" or "does not". No other holder or place is recorded. Two items with one name are one item. Quantity changes are not tracked.
- An event's date is when the engine recorded it, which can be later than when it happened.
- Deaths of people outside the campaign's cast and companions.
- Facts that exist only in narration.
- Destroyed places: nothing in the engine reports one.

**Limits and unknowns:**

- "Met" means they were in the same place or company, not that they spoke.
- Older learned-fact lines do not say which of two same-named people they mean.
- With nobody speaking, narration can include a personal record the player knows. Only secrets require the whole room.
- The step that hides conversation history from absent characters does not know about narration drawn from recalled records.
- A promise too long to fit in the space is left out whole (and reported).
- Long-campaign behaviour, misspelled names and what a room contains were not tested.
- I did not audit every other place in the code that shortens text.

## 11. Decisions I made that you can veto

| Decision | Cost to reverse |
|---|---|
| A secret needs **everyone** present to know it, not just one (tighter than before) | One line |
| A name matching two people binds to neither | One function |
| Recall sits inside the chapter block, so every path that refreshes the chapter gets it | Small |
| 1,200-token cap; deaths, owed promises and people present go first | One constant and one ordering |
| "Met" means same place or company | Small; events already written stay |
| Finished jobs lose their original description in the chapter text, and the trouble clock shows as stopped (wording only; engine counters unchanged) | Small |
| Returning row-built sessions open as a continuation | One block |
| Changed one existing test assertion (section 4) | Trivial |

## 12. Needs your decision

1. **Do older campaigns need recall?** I checked that only row-built campaigns have a ledger and that older-style ones can still be created. I don't know whether you play or plan to play any. Giving them recall would be a separate job.
2. **Should "met" require that you actually spoke?** I checked that the engine knows who is in a place, but found no dependable record of who was spoken to. It's unclear whether standing in the same room should count; today it does.

## 13. Verification

- **Repository:** `D:\DnD Meta Game\dnd-meta-game`
- **Branch:** `phase-4-hybrid-combat`
- **Start:** `080663d463a74fe8ce19108d7f2b14b7f17dd7a9`, version 1.0.268
- **Code commits:** `82de847762c6aedade46a6c12034f739bd844e8c`, `0f7d442677ca3b1d40b53708044f8928606b5609`, `c8608251be4eb277b589490e8863e4d77e05cdfa`, version 1.0.269. This report is committed after them.
- **Commands:** `npm test <suite name>` for each row in section 7; `npx eslint server/`; `node --check <file>`; `node tests/live/recall-in-play-live.mjs 3`

SHA-256 of the files as they are on disk:

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 48748 | `d5ff63a39d5b44196b0bf3c53c46c7254a03bb253207f3542938187b8c587660` |
| `client/package.json` | edited | 427 | `19f876bf6a70e98b24171e6f10c11d7f0aeb07b61c563bc59226286d95dfaac7` |
| `docs/pm/recall-in-play/BRIEF.md` | new | 19794 | `924d164ce2066c92e34f08bfde71b8b468887617b668c7f6c6127d1b691e0ce5` |
| `package.json` | edited | 1754 | `32eaa2af935ac4ec8e4637d2b0930ad87a02b856e6ec671259b86f5b6d07b008` |
| `server/routes/dmSession.js` | edited | 280427 | `3b47e3b1c36e0f3556cf20ccc5384eaa3e49f130cd492a7671410c003f1f02a5` |
| `server/services/campaignChapterService.js` | edited | 42630 | `4b9f05648504c4800ac47074015d32386f6ae12cff1787884dcfa6e7ab2aaf63` |
| `server/services/campaignKnowledgeService.js` | edited | 21456 | `513a5497f01cdf30c1cdbe918c4a8a21746f99ac5d966d43c408df8a931dbb87` |
| `server/services/campaignLedgerService.js` | edited | 29881 | `bb076ba99b40116cb0d972be002efb681429e4f323937271c5496ace176b70ab` |
| `server/services/campaignRecallService.js` | new | 15428 | `9a4a36e14c5ccb121dfdb89d837321364c8ef04b6d0d1e8a17fd53901dc3d05c` |
| `server/services/consequenceService.js` | edited | 41764 | `27a423f6b9b7b0cb2070a543c3def66c90a6ff0ea72460656622a85c8aa47997` |
| `tests/campaign-play-slice.test.js` | edited | 44268 | `c411f20e089aeb68211b4166793cd93b9135ac3f09f92de3f8feb5c8f72a47aa` |
| `tests/helpers/recallFixtures.js` | new | 5298 | `ccd4c8f21a67d53cb8c80ab3ba463ea556e59c390555ae35790e744cd4402cdd` |
| `tests/helpers/recallReadBack.mjs` | new | 876 | `d604ed341e9f193878900aebc76ea2565c06160054c49ecb0036324a339750c7` |
| `tests/live/recall-in-play-live.mjs` | new | 6910 | `87d4b169ff158468534e43de98a059f96940d138d1a30826231f7d1072dcc0eb` |
| `tests/recall-in-play.test.js` | new | 24683 | `b92134b99e8cfa7c4db85dce1f266ba83028d146d7d12122f98dafe0206708f1` |

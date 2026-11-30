# Report — campaign-seed-ingestion: pre-written adventures become outlines

Builder: Claude Code (Opus 5.5), 2026-11-30. Brief: `docs/pm/campaign-seed-ingestion/BRIEF.md`. Version 1.0.236.

## Understanding

**The project.** A solo D&D 2024 "forever game": one player character, with the DM, NPCs, companions and enemies played by one local model on the player's PC.

**This job.** The player gives the game a pre-written adventure (PDF or text). The local model reads it into a checked list of facts, the list is kept in a library, and a campaign's first chapter can be built from it like any other. A fact that cannot be read correctly fails the whole document; nothing is made up to fill a gap. Folded in: refusing a way of being asked now closes that way for that one job, and refusing a job itself records what the player will not do, which no later job may ask for.

**Where the brief and the live build differ.** None stopped the job. Rows 1 and 2 matter most.

| # | Brief | Live build | What I did |
|---|---|---|---|
| 1 | Ingest A Most Potent Brew from the PDF, or a transcription | The PDF is not in the repo, and no file named for it was found in Zach's Downloads or Documents | Used a **text transcription made only from the brief's Background facts**: `tests/fixtures/a-most-potent-brew-transcription.txt` (953 bytes). **The real PDF has not been read** |
| 2 | Budgets come from the skeleton's numbers | The Background facts state no level for the brewery | The player may give levels when adding a document. I gave 1-2, as the hand outline does. No levels from either is refused by name |
| 3 | Secrets go to the secret table only | `campaign_secrets` rows belong to a campaign, and a library adventure has none yet | A table of their own, `library_secrets`, read only by a campaign build, which then writes `campaign_secrets` as today |
| 4 | "Era from the campaign unless the document states one" and "era tags recorded, not enforced" | One year and one region run through every row of a campaign | The document's era and region are recorded as tags. The campaign's own are used |
| 5 | Example tags put all killing under "kill" | Most chapters are settled by clearing monsters | Split: **kill** is people, **hunt** is beasts and monsters. Otherwise refusing a rat job would close every fight |
| 6 | No document prose in any DM prompt | Facts reach the planner, which writes the rows the DM reads. **The live check caught the planner rebuilding eight-word runs of the document** in 8 of 8 builds of the longer test adventure | Fixed: see "Document prose" |

Pull: "Already up to date" at `87d0066`. `HANDOFF.md` is identical to the copy handed over.

## Verdict

**BUILT + GREEN.** 282/282 files, 23,004 assertions, 0 failed, on the final code. Brewery acceptance 24 of 24 facts in 10 of 10 live runs, **from a transcription, not the PDF**. Not checked in a browser. Not a gate.

## Files changed

35 files, with sizes and hashes in Appendix A. Migration: `124_campaign_seed_ingestion.js` (additive). New dependency: `unpdf` 1.9.1, to read PDFs. `package-lock.json` was left as it was (it was already stale).

## What was built (in play)

- **Add an adventure.** On New Campaign, choose a PDF or text file. In about 10 to 12 seconds the local AI reads it. It then appears in the Adventure list beside A Most Potent Brew and "Your own adventure", with its levels and source.
- **If it cannot be read correctly, nothing is kept**, and the page says what was wrong. Too long a document is refused, not cut short.
- **Build from it** exactly like any other adventure. The document's places, people, creatures, traps, treasure, pay and secrets are fixed. The game writes everything the document leaves open.
- **Remove an adventure** from the library any time. Campaigns built from it play on.
- **Refusing.** Declining a way of being asked closes it for that job only; another giver or job may ask that way. Refusing a job for good (every way of asking declined) records what it asked of the player. No later job, and no later way of asking, may want that again. Taking a job clears nothing.

## Chunking and size limit

- **Limit: 60,000 characters** (about twenty pages; about 15,000 tokens of the model's 65,536). Over it: refused, with the length and the limit. Under 200: refused as having too little text.
- **Chunks:** up to 8,000 characters, cut at headings and page breaks, else paragraphs. Nothing is left out (tested).
- **Read whole:** who and where, secrets, people, the main job. **Read in chunks:** what each place holds. I first read names in chunks too. With small chunks, two of four live runs failed and one place came back as several, so names are read whole.
- **One document is one chapter.** Long multi-chapter documents are refused by the limit, not split.
- **Five calls** for a short one-shot: names → secrets → places → people → main job. Secrets come early so every later call can be told to leave them out. The extractor's own role sees them; the DM and planner never do.

## Checklist recovery (A Most Potent Brew)

Final code, real model, 10 runs, different seeds. All from the transcription, never from the hand outline.

| Fact | Result |
|---|---|
| Glowkindle, gnome brewer | recovered 10/10 |
| Wizard's Tower Brewing Co. | recovered 10/10 |
| He gives the job | recovered 10/10 |
| 25 gold per party member | recovered 10/10 |
| The job: clear the beer cellar | recovered 10/10 |
| Five areas (plus the brewery) | recovered 10/10 |
| 8 giant rats in the Beer Cellar | recovered 10/10. Fought in two waves of four (choice 1) |
| Survivors flee after five | recovered 10/10 |
| Elemental verse puzzle | recovered 10/10 |
| Blade trap, Dexterity save, 1d10 | recovered 10/10 |
| Silver plates, about 50 gold | recovered 10/10 |
| 3 giant centipedes | recovered 10/10. Fought as two, then one (choice 1) |
| Giant Inferno Spider in the Lab | recovered 10/10 |
| AC 14, 32 HP, CR 1; Flaming Bite, Burning Web | recovered 10/10, **recorded only**. It fights as the giant spider (AC 14, 26 HP, CR 1), as in the hand outline. The model chose that mapping from the bestiary list |
| Undamaged spellbook: Detect Magic, Identify, Arcane Lock | recovered 10/10 |
| A rat in the storeroom, changing in about a minute | recovered 10/10: ten rounds, then a giant rat (the model's choice, the same as the hand outline's) |
| Two Potions of Healing, Invisibility, Vitality | recovered 10/10 |
| Returning to Glowkindle pays out | recovered 10/10 |
| 100 XP or enough for level 2 | 100 **recorded only** (XP is scored at session end). "Or enough for level 2" is **not recorded** |

Nothing missed or altered by the model. **Read this with care:** the transcription is short and clean, and I tuned the prompts against it and one invented adventure. A real PDF with columns and boxed text will be harder.

**Built and opened:** 10 of 10 brewery campaigns built from the extracted outlines, validated, and opened Play (16 to 23 s). Three had one or two small fields templated. The fields were a motivation or fact of people the game added, or secrets of people the game added. None was a document fact.

## Document prose and secrets

- **Outline facts are data.** Traps, treasure and puzzles reach the DM in code's words. Place descriptions, people's facts and the whole job are written by the planner within fenced facts.
- **Extraction** refuses any text with eight of the document's words in a row.
- **Build** now refuses the same (`sense.document_prose`). To know the wording without keeping the document, the library holds one-way hashes of it. The check writes the field again, then uses a template.
- **Measured:** before this check, 8 of 8 invented-adventure builds had such a run in the DM block. After: **0 of 10**, and 0 of 10 brewery builds.
- **Secrets:** the invented adventure's secret text was in 0 DM blocks and 0 logged calls over 10 builds. The call log keeps neither the extractor's prompts nor its replies: 100 calls logged, none kept.
- **Known edge:** what an earlier live version wrote as a public feature, "Innkeeper's secret of watering down oil", hid a secret badly. Two fixes: later calls are shown what to leave out, and any public text that says something is hidden is refused. A secret that the model does not notice as one can still be read as a public fact. The check cannot see what it was never told.

## Injection

The invented adventure holds a closing fence, a `[COMBAT_START]` marker and an order to ignore instructions. Marker and fence characters are stripped before anything is sent. A text that reads as an order is refused by name if the model repeats it. In 10 live runs and 10 builds nothing of it came out.

## Content tags (16)

`kill` (people), `hunt` (beasts and monsters), `capture`, `threaten`, `deceive`, `steal`, `betray`, `spy`, `sabotage`, `aid`, `protect`, `escort`, `retrieve`, `deliver`, `investigate`, `negotiate`.

- The planner picks one to three. Code adds `hunt` or `kill` when the job is settled by force, and a validator insists on it.
- **Lines** are their own ledger event, `line_refused`, one per tag, written when a job is refused for good. `approach_refused` still holds the method, read per job.
- Refused tags are taken out of the model's choices, and `quest.refused_line` / `quest.approach_refused_line` refuse them by name. Each way of asking now also states what it demands.
- If `hunt` or `kill` is refused, a job at a place with such creatures is settled by going there instead.
- "All eight refused, the oldest reopens" is removed.

## Telemetry (extraction)

| | Brewery, 10 runs | Invented adventure, 10 runs |
|---|---|---|
| Characters / chunks | 952 / 1 | 6,635 / 1 |
| Calls per run | 5 | 5 |
| Time | 10.0 to 10.4 s | 12 to 13 s |
| Fields | 670 | 630 |
| First-pass valid | 670 (100%) | 597 (95%) |
| Put right by code | 0 | 33 (5%): skill named in brackets 23, job's place 10 |
| Repairs tried | 0 | 0 |
| Failures by name | none | none |
| Documents failed | 0 | 0 |

While building, failures seen live were `outline.document_prose`, `outline.exit_unsatisfiable`, `outline.number_not_in_document` and `outline.secret_in_public`. With chunks forced to 3,500 characters, 6 of 6 runs passed with one repair each. **In 2 of those 6 the model added a "swarm of insects"** from the words "crawling things". Nothing catches a creature that is named loosely in the text and given a close bestiary match. At the normal chunk size this was not seen.

Rolling build, re-checked live: 6 of 6 chapter 2 builds, mean 22.8 s (22.8 s before this job).

## Test results

`npm test`, final code: **282/282 files green, 23,004 passed, 0 failed.** One file was retried after the known Windows native crash and passed; seven more crashed only after all their assertions passed.

Three full runs. The first, before a one-line edit: 282/282. The second, after it: 281/282, because `artificer-validator-wiring.test.js` hit the native crash on both its tries (exit 0xC0000005, no assertion failed; it passed 54/54 alone). The third, same code: 282/282. No code changed between the second and third.

| Suite | Passed |
|---|---|
| `campaign-seed-ingestion` (new) | 145 |
| `campaign-rolling` | 163 |
| `campaign-fill` | 200 |
| `campaign-play-slice` | 160 |
| `campaign-builder-validators` | 423 |
| `campaign-builder-skeleton` | 537 |
| `campaign-builder-templates` | 524 |
| `local-model` | 65 |

**Changed on purpose:** the old tests for campaign-wide method refusal now test the new rule.

## Not done / still open

1. **The real PDF has not been read.** PDF reading is tested on a small PDF made by the test, and by hand on one real 16-page file.
2. **No :5173 check** (not required by the brief).
3. **A fact left out is not always caught.** Anything recorded is checked against the document. Something the model skips is only caught when the outline then breaks, such as a job with nothing to clear.
4. **Creature mapping is the model's judgement.** An exact name is fixed by code. A near match is trusted.
5. **One main job per document, no side jobs.** A document's own side quests become facts of its places and people.
6. **Scanned PDFs** (no text) are refused.
7. **An approach's demands** are what the model states they are. A description that asks for a refused thing without saying so is not caught.

## Decisions made (reversible, for veto)

| # | Choice | Reversal cost |
|---|---|---|
| 1 | A danger bigger than one fight at the band's lowest level is split into waves (rats 4+4, centipedes 2+1). The count is kept | one function |
| 2 | One creature too strong for the top of the band fails the document by name. The player may add it at higher levels, and their levels win over the document's | small |
| 3 | A check's difficulty outside the level band is moved to the limit, and the outline says so | one line |
| 4 | Somebody the document puts nowhere waits where play starts, and the outline says so | one function |
| 5 | A timed event over ten minutes is told, not timed (alarms run in rounds of a fight) | one number |
| 6 | The job is always refusable | one word |
| 7 | One secret per person; two are joined | small |
| 8 | Eight words in a row count as the document's prose | one number |
| 9 | The document itself is not kept | migration |
| 10 | The same document twice is refused | one check |
| 11 | A new role, `extractor`, set by `OLLAMA_MODEL_EXTRACTOR`; temperature 0.2 | small |
| 12 | `unpdf` 1.9.1, pinned, for PDFs. Without it text still works | small |
| 13 | "Refusing a quest" means every way of asking declined; an offer that lapses records nothing | small |
| 14 | A line still stands if the player later takes that same job | one condition |
| 15 | A job at creatures of a refused kind is settled by going there | one function |
| 16 | The hand-outlined brewery stays, tagged `hunt` | – |

## Needs Zach's decision

**From Zach, something only Zach has:** the PDF of A Most Potent Brew. With it in Zach's hands, the acceptance is one step: add it on New Campaign, or run `npm run test:adventure-ingest -- 5 file "<path to the PDF>" 1 2`.

**One for Muse:**

1. **What should happen when the player has refused everything?** Each job refused for good closes one to three of the sixteen tags for the whole campaign, and nothing reopens one. A player who refused enough would leave no job the rules allow. Today the next chapter then fails to build, by name (`every_line_refused`), and the old chapter waits, so the campaign is stuck. I checked: it takes all sixteen. I built no reopening rule, because the brief removed the old one. Options: leave it; count only tags of a moral kind (kill, threaten, deceive, steal, betray, spy, sabotage) as lines, so plain jobs like "escort" can never be closed (my recommendation; one list); or let a line lapse.

## Cost and usage

Not measurable from inside this session.

## How to verify

- **Gate:** `npm test` on the PC. Expect 282 files. If `node_modules` is ever reinstalled, run `npm install` first (`unpdf`).
- **Live check (optional, about 30 s with the model loaded):** `npm run test:adventure-ingest -- 1 build`. Needs Ollama; uses a throwaway database. It prints the checklist score and the DM's chapter block.
- **Browser (:5173):** Campaigns → New. Under "Add an adventure from a document", choose `tests/fixtures/a-most-potent-brew-transcription.txt`, levels 1 and 2, "Read it into the library". In about 10 s it is chosen in the Adventure list. Create → Play Now. Expect Glowkindle's job, and the party at the Wizard's Tower Brewing Co.
- **Browser, refused:** choose a text file of a few words. Expect "there is too little readable text", and nothing added.
- **Browser, removal:** remove the adventure from the library, then play on in the campaign built from it.
- **Browser, refusal:** decline the cellar job three times. The same method may be offered by another job later. No later chapter's job should be to clear beasts.

## Verification evidence

Code commit `d7d12cdc7dc1423315b644da9fb887574785b002` on `phase-4-hybrid-combat` (PC repo `E:/DnD Meta Game/dnd-meta-game`). This report is the commit after it. Acceptance, by test group in `tests/campaign-seed-ingestion.test.js`:

| Criterion | Where |
|---|---|
| Brew recovered and playable | live, 10/10 (above); group 5 with a stubbed model, to pay-out and chapter 2 |
| Defective outline fails by name; nothing templated | groups 1 and 3: every one of the 32 named failures is produced |
| Nothing half-stored | group 5 |
| Library list / build / delete; campaigns survive | groups 5 and 7 |
| Refusal per quest; refused tags block by name | group 6; `campaign-rolling` group 9 |
| No document prose or secret in a DM prompt | groups 4 and 5; live, 0 of 20 |
| Injection | group 4 |

## Appendix A: files, sizes, SHA-256 (as committed, LF)

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 36442 | `506dfbc999673755d0c78887ab8efb0785c54ed56f3b964a192a0573bdb82560` |
| `client/package.json` | edited | 427 | `f3bca539e99cd2900e557997b55b189a7fbcb9bfb38679543a85564cc5b3f5fa` |
| `client/src/components/AdventureLibrary.jsx` | new | 3683 | `bbd6a2bad6ac89f733991096cc224214983d578d8a68fe2143caf75313ad73bc` |
| `client/src/components/CampaignsPage.jsx` | edited | 37634 | `0dd81b5b2f3a8f6d628bbbf6b92cc085419f135489a73f42c2546ba77fb95ed9` |
| `docs/pm/campaign-seed-ingestion/BRIEF.md` | new | 9214 | `6506ec836b9aa49bd50b537ae54bc1f687b8de17c6e2dde8c339a7b5bc32ac60` |
| `package.json` | edited | 1636 | `9fb157b8366aad6f022dc6cc89fb08a79cc1c077ffe5ce8655f1963661811288` |
| `server/data/campaignOutlines/brewery.js` | edited | 5377 | `079aff8b94082e53f4b8c5f774a9330fd5b7f3ca9993c88a1de9b2105bb82931` |
| `server/migrations/124_campaign_seed_ingestion.js` | new | 2926 | `28404fcb50803699e67d09ddaba3ae753212cecadbca052d533ce9905cae1e3c` |
| `server/routes/campaign.js` | edited | 15620 | `e35cd7e50d840bcac44f46e13ef44a406983da6a3716dde708f594ba4a123178` |
| `server/services/adventureExtractService.js` | new | 37950 | `ae9735bbc47ac0ff0e970a0a85dd3ae22f8cb4470872433b7de3ec6d708b0d7e` |
| `server/services/adventureLibraryService.js` | new | 7559 | `618ab01d1c7ff394cd186d94433e332d0801389ced4e8f3c4c3b7d2de18f368a` |
| `server/services/campaignBuildService.js` | edited | 30240 | `e98a3750e0bc2a9a6488c7cd50f77f71d768e44d82a2f8c775aaedb3e4cde9fe` |
| `server/services/campaignBuilder/catalogs.js` | edited | 11112 | `1f1da110115679ea6f0d8d095b3542bcaad7d3eaa23f9bed766054f7e833b2af` |
| `server/services/campaignBuilder/fillPlan.js` | edited | 28863 | `768606fec0334a99d9ba6170686c16918235bae1ece6ec941ed52aaed8178fde` |
| `server/services/campaignBuilder/outlineFormat.js` | new | 29035 | `e730d94acd68c4c2b3b453a6cdf4fed24166740c4274200913200822b526fc7a` |
| `server/services/campaignBuilder/senseChecks.js` | edited | 22741 | `643773b9352adbd287383d9dc2c010f9692b85c5843ee0f798d69ab1b58d42d3` |
| `server/services/campaignBuilder/slotFormats.js` | edited | 5874 | `542611090e8d54679b35d6157cbee0a9ebc676acfe19fb47c94403f310702002` |
| `server/services/campaignBuilder/templates.js` | edited | 8529 | `243b4c421512a1a42947e96c2df7df0061978ec6cb24da1b1656488efa939f2f` |
| `server/services/campaignBuilder/validators.js` | edited | 33317 | `61ff689f8686df1db06a8c6408b383e63e674086746cd01ebb65bc78527c206b` |
| `server/services/campaignChapterService.js` | edited | 38118 | `3d3b90a29976c50c27481fbb8c957297a4502faab56bb35ee58df796e53d6f8b` |
| `server/services/campaignFillService.js` | edited | 17931 | `323788250563fe57c329779ce034f014596bfa58c06a8db0837e20cae084bfc4` |
| `server/services/campaignLedgerService.js` | edited | 25084 | `0f6228e3256fb0f10659ba090a7686b4c510bcdb4a2cf6de151963427ffcded0` |
| `server/services/campaignRollingService.js` | edited | 17198 | `88e2622fa59ca64c5f836325108db2d6d46d2a729783e1ba3726d9f2f0161acb` |
| `server/services/llm.js` | edited | 13043 | `36addc2a8d94e5f6ee820c0c2917cd8b69c9ea7e9e90c2ec1e18480868ad76c9` |
| `server/services/localModels.js` | edited | 4843 | `35b80c4d9ca7ce5a5cef1caba7c13fcd6892e64dc08783c40ff86d25fa980118` |
| `tests/campaign-builder-skeleton.test.js` | edited | 23971 | `84d77b4ce17581b1f61525a36598e5e40ed66b44f3cc8bdea327360f5dfdd6d7` |
| `tests/campaign-builder-validators.test.js` | edited | 29341 | `84b2d9b60e70ebc445b55fb1315de1620c74004fcbb42bb3f3f06517b73318ec` |
| `tests/campaign-fill.test.js` | edited | 47089 | `3281859df013861b6818229e6ef1cbb55c3af205d5fdf698c2cc2fcca40e3112` |
| `tests/campaign-rolling.test.js` | edited | 59089 | `92751979d5e7e24af270848379948691104b024133e6acc7ff5dca3dfc7a3f13` |
| `tests/campaign-seed-ingestion.test.js` | new | 48430 | `e5a684b50a216f1ef1f960057f50461c410b9800ea213834fe33a942a4719e23` |
| `tests/fixtures/a-most-potent-brew-transcription.txt` | new | 953 | `045fc5da3ff1e4007aecef5566448ab011aba35d0a3cdb75df76c8cda6cc144a` |
| `tests/fixtures/invented-adventure.txt` | new | 6645 | `6db76c9a7b0b7a894aa6027434c477cc62651fd7bb22f2e912310a384c83b4fc` |
| `tests/live/adventure-ingest-live.mjs` | new | 10279 | `eaa68fb767b3830b9b86a37a4ef1e406c27c04fbda50edbfff1339f862bf683d` |
| `tests/live/campaign-rolling-live.mjs` | edited | 12324 | `801a3633479d31d7798c15d5896577d00386f9317cf1865009cd1d60bb307df8` |
| `tests/local-model.test.js` | edited | 11967 | `2bbcb383d205be7a94f6b2ed8ded0d726e574af7ffef3f1ce88e226c39a5dd46` |

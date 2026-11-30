# Report — campaign-fill: the model writes the chapter pieces

Builder: Claude Code (Opus 5.5), 2026-11-30. Brief: `docs/pm/campaign-fill/BRIEF.md`. Version 1.0.234.

## Understanding

**The project.** A solo D&D 2024 "forever game": one player character, with the DM, NPCs, companions and enemies played by one local model on the player's PC.

**This job.** When a campaign is built, the same model (in a separate planner role, never the DM) writes the chapter's people, quests, places and situation, instead of template sentences. Code keeps everything mechanical, checks every piece for shape and for sense, repairs what it can, and falls back to a template one field at a time. Secrets stay out of every prompt and page.

**Where the brief and the live build differ.** Nothing here stopped the job. Rows 1 and 2 need Muse's answer.

| # | Brief | Live build | What I did |
|---|---|---|---|
| 1 | Treats motivations as "visible", "public" text | The play slice **quarantines** a secret-holder's motivation with the secret (and tests it), and drops everyone else's | Left the quarantine as it is. Motivations are written and hint-checked, but **do not reach play**. People reach play through their public facts. See Question 1 |
| 2 | "The engine would roll the wrong skill" | The play slice never stored checks, so **no check reaches the engine or the DM** | Checks are written, checked and stored, and nothing reads them yet. See Question 2 |
| 3 | Approaches carry a method (violence, deceit...) | An approach is **how the job is offered to the player**, and refusing one opens the next. It is not a way to solve the quest | Kept the live meaning. The method is how the giver asks |
| 4 | "Every slot referenced by another slot or the exit" | Side quests are never referenced by anything; the link to their giver is kept on the quest | A quest counts as referenced when its giver is in the chapter. The chapter's own id lists do not count |
| 5 | "One call per slot-type group" | Secrets sit inside people | Secrets are their own, fifth call (see "Grouping") |

Pull: "Already up to date" at `5d5d14d`. `HANDOFF.md` is identical to the copy handed over.

## Verdict

**BUILT + GREEN.** 280/280 files on the final code. Both acceptance chapters build with the real model, seed, validate and open Play. Not checked in a browser. Not a gate.

## Files changed

24 files, listed with sizes and hashes in Appendix A. Migration: `122_campaign_fill.js` (additive).

## What was built (in play)

- **The brewery** keeps every outline fact (places, rats, Glowkindle, the 25 gold). The model now writes the rolled people, what each clock step shows, Glowkindle's three ways of asking, and what happens if he is refused for good.
- **New Campaign offers "Your own adventure, from the description below".** It builds one chapter from the form (description, setting, tone, starting place) and the character's level. The older AI-written plan is still there and unchanged.
- **Refusing a job** brings the giver's next *written* approach instead of a template line. The limit is the same: the third refusal is the last.
- **If Ollama is off**, the build fails and says to start it. It is never quietly templated.
- **If the writing is poor** (over 20% of slots on templates, or the main quest), the chapter is re-rolled once, then the build fails.

## Test results

| Run | Result |
|---|---|
| Full `npm test`, final code | **280/280 files, 22,667 assertions passed, 0 failed** |
| Full `npm test`, before the last wording fix | 280/280, 22,665 passed, 0 failed |
| `campaign-fill.test.js` (new) | 192/192 |
| `campaign-builder-skeleton` / `-templates` / `-validators` | 533 / 524 / 407 |
| `campaign-play-slice` (secret canary included) / `defeat-outcomes` | 159 / 183 |
| `local-model` | 64 |
| Client `vite build` | no errors |

Windows native crashes named by the runner in the final run:
- Retried and passed: `creation-solidification`, `creator-next-stage4`, `creator-test-notes-11-warlock-pact`, `downtime-rest`, `keeper-removal`, `mvp-class-scope`.
- `pass*`: `arms-armor-variants`, `artificer-class`, `dungeon-generation`, `item-3c-bonus-action`.

**Tests changed, and why.**
- The play-slice and defeat tests now build with templates explicitly, because the default build calls the model. One play-slice route check now expects a model that cannot write to fail the build.
- `local-model` expects five roles instead of four.
- The skeleton test expects eight modules instead of six.
- The validator fixtures carry a method.

**Spike fixtures.** The recorded checks exercise the purpose check on real text. The fixtures' 4 real failures are all one kind (danger over the cap), so every other failure is produced by hand-made pieces.

## Asked for by the brief

### Grouping: one call per slot type, secrets last

Same 10 chapters, same code after the reply (temporary harness, not committed):

| | Per slot type (5 calls) | Per chapter (1 call) |
|---|---|---|
| Slots passing on the first reply | 157 of 171 (92%) | 161 of 171 (94%) |
| Field repairs | 9 | 4 |
| Templated slots | 2 | 1 |
| Breaker trips | 0 | 0 |
| Mean time per chapter | 24.6 s | 19.5 s |
| Prompt / reply tokens | 6,634 / 3,147 | 3,737 / 2,674 |

**One call per chapter measured slightly better and 5 seconds faster.** I chose per type anyway, for reasons the counts do not show:
- Every public text is written by a call that holds no secret and does not know who has one. This also lets a repair avoid ever showing a secret to the model.
- A quest is written by a call that knows what monsters wait at its place.
- An unreadable reply costs one group, not the chapter.

The difference is small at n = 10 and I would not defend it on numbers. Reversal: moderate (one function that sends the calls).

### Telemetry, final code: 10 brewery and 10 from-description builds, real model

| | Brewery | From description |
|---|---|---|
| Ready and open to Play | 10/10 | 10/10 |
| Wall-clock mean / slowest | 14.1 s / 26.3 s (the re-rolled one) | 23.4 s / 28.0 s |
| Breaker re-rolls | **1** (first roll at 29%) | 0 |
| Largest template share in a chapter that was kept | 13% | 15% |
| Planner calls per build | 3 to 7 (12 when re-rolled) | 5 to 8 |

| Slot type | Slots | First-pass valid | Fixed by code | Try 1 fixed / tried | Templated |
|---|---|---|---|---|---|
| Brewery: chapter | 11 | 11 | 0 | – | 0 |
| Brewery: person | 58 | 50 (86%) | 0 of the failures | 5 / 8 | 3 (5%) |
| Brewery: quest | 11 | 11 | 0 | – | 0 |
| Brewery: secret | 45 | 41 (91%) | 0 | 3 / 4 | 1 (2%) |
| Description: chapter | 10 | 10 | 0 | – | 0 |
| Description: place | 36 | 35 (97%) | 1 | – | 0 |
| Description: person | 49 | 45 (92%) | 0 of the failures | 3 / 4 | 1 (2%) |
| Description: quest | 26 | 22 (85%) | 4 | – | 0 |
| Description: secret | 43 | 38 (88%) | 0 | 3 / 5 | 2 (5%) |

- Brewery places are not asked for; the outline holds them. The counts include the thrown-away first roll.
- First-pass overall: **263 of 289 (91%)**, old and new validators together. **Not one failure was structural:** 21 were a hint at a secret and 5 a purpose mismatch (those were fixed in code).
- Templated: **7 of 289 slots (2.4%)**. No slot type is near 25%.
- **Try 2 never ran.** All 7 that failed try 1 failed it the same way, and "same failure twice in a row" stops them there. In practice the two-try rule is one try.
- 20 builds is a small sample. An earlier 20 on nearly the same code had no re-roll.

### Prompt sizes

| Call | Mean / max prompt tokens | Mean reply | Mean time |
|---|---|---|---|
| Chapter (brewery / description) | 696 / 733 and 535 / 567 | 120 and 210 | 1.4 s and 1.9 s |
| Places (carries the monster list) | 2,114 / 2,572 | 744 | 6.1 s |
| People | 1,122 / 1,229 and 988 / 1,103 | 737 and 906 | 5.5 s and 6.6 s |
| Quests | 1,037 / 1,096 and 1,023 / 1,233 | 282 and 725 | 2.6 s and 5.5 s |
| Secrets | 1,099 / 1,182 and 899 / 984 | 275 and 259 | 2.3 s and 2.2 s |
| One field again | 1,119 and 973 (mean) | about 85 | 1.1 s |

### Thresholds

| Check | Choice | Why | Reversal |
|---|---|---|---|
| Hint: shared key words | 2 in any one public field; names, roles, place types, region and premise do not count | In spike arm B one shared word was normal (52 of 79 people against their own secret), and 298 of 321 other pairings shared none | one constant |
| Hint: wording | "secret", "only X knows", "pretends"... in a motivation; a narrower list in facts | A place fact may mention a hidden door | one pattern each |
| Similarity | 35% of the shorter person's key words, and at least 3 | The highest pair in the spike was 22%. **It has never fired on live text** | two constants |
| Purpose | Skill named in the purpose, or a verb in its first four words; otherwise it passes | Reading the whole sentence took "the climb" for a climb | one constant |
| Breaker | More than 20% of the slots the model was asked for. A slot counts if any field of it is templated | Brief | one constant. **Sensitive:** the brewery asks for 5 to 8 slots, so two templated slots trip it |

A hint by shared words is put right by rewriting **the secret**, not the public text. The public text was written first without knowing the secret, and the repair prompt names only words that are already public.

### What behaved differently from the spike

- Ollama is now **0.40.19** (the spike ran 0.40.18). The model digest is unchanged: `6114515d63c1...`. The settings are the spike's: temperature 1.0, context 65,536, seed per call. All are logged, and the digest is recorded with them.
- **Asking in words was not enough.** "Use a different method for each" and "name these places in their facts" failed in the first live build. Both are now built into the schema (separate method choices per approach, one named entry per required mention). Method repeats then fell to 0.
- **Pronouns:** 1 wrong of 58 (the spike: 14 of 72). Earlier 20 builds: 0 of 52.
- **Repetition:** across the earlier 10 description builds, no monster appeared in more than 3 of 27 danger entries, and "heirloom" in 0 of 100 people.
- Check mismatches: 5 in 20 builds, and all were caught. The check now comes before its purpose.

### Live probe (real routes, real model, throwaway database)

- Brewery built, session started, four turns: greet Glowkindle, ask who is here, ask about the rooms below, accept and go down. The DM used the written people by name and role, offered the 25 gold, and the engine moved the party and asked for initiative.
- **Secret text in logged calls: 0 of 76 secrets over 107 calls**, play included. Final code, builds only: 0 of 83 over 114 calls. The check looks for each secret's whole text; a paraphrase would not be seen.
- The play part ran on the code before the last fix (one wording pattern). It was not repeated.
- The call log keeps the planner's prompts but not its replies.

## Not done / still open

- **No browser check on :5173.**
- **Motivations and checks do not reach play** (Questions 1 and 2).
- **Sense problems that still pass every validator:**
  - The model sometimes misspells a dealt name ("Gygzylyshrift" for "Gygazzylyshrift").
  - Givers still sometimes promise small pay ("a small sum") that the engine does not pay, though told not to.
  - A rival's stat block can ignore their species (a halfling on the half-ogre block).
  - Clock steps can be thin or repeat a kind. The kinds are rolled by code.
  - A "check" is sometimes an outcome ("Glowkindle trusts the player more").
  - Two side quests may share a place.
- A from-description campaign is one chapter. The rolling build is a later job.
- The planner's prompts carry a clause of each motivation, and the AI-behavior page shows logged prompts. They hold no secret.
- "New Campaign" still defaults to the older plan. UI was out of scope.
- Encounter numbers are still the unconfirmed ones. No fill depended on them: the count is fitted in code.
- `[template]` text can still be seen in play where a field fell back.

## Decisions made (reversible, for veto)

| # | Call | Cost to reverse |
|---|---|---|
| 1 | Per-type grouping, secrets as a fifth call | moderate |
| 2 | "Same failure twice" counts the first reply, so most fields get one try | one line |
| 3 | An unreadable group reply is asked for once more, then that group is templated | one line |
| 4 | The model does not write knowledge flags. It says whether the player knows a fact, and who else knows a secret; code builds the flags. At least one fact per person is public | small |
| 5 | Quest place, giver, people's places, monsters and stat blocks are model choices from legal lists. No quest is where the party starts, and the main quest is at a dangerous site | small |
| 6 | Refusable quests have exactly three approaches: negotiation, then trade or aid, then the rest | one list |
| 7 | Method is a required field on every approach | small |
| 8 | A re-roll re-rolls the whole skeleton with a new seed, and every chapter of a multi-chapter outline | small |
| 9 | Square brackets are stripped from model text (they are the game's marker syntax), and stray ids become names | one line |
| 10 | A purpose mismatch is fixed by changing the check rolled, not the purpose | one line |
| 11 | A chapter that still fails a sense check after everything fails the build | one line |
| 12 | Planner replies are withheld from the AI call log. Debugging a bad fill means re-running its seed | one line |
| 13 | Telemetry is its own table, `campaign_fill_log` | small |

## Needs Zach's decision

None. **Two for Muse:**

1. **Should the DM see what each person wants?** Motivations are now written and checked against hinting. The play slice keeps a secret-holder's motivation locked away with the secret, and this brief calls motivations public. I checked the play-slice code and its tests, and this brief. Showing them only for people without secrets would itself reveal who has one, so it should be all or none. Until you say, the DM has people's public facts only.
2. **Should the DM see the checks written for a place or quest?** Example: "Strength, difficulty 15: force open the rusted side gate". They are stored with the place and quest and nothing reads them. Showing them to the DM is a few lines. What is unclear is whether that belongs here or in a later job.

## Cost and usage

Not measurable from inside this session.

## How to verify

- **Gate:** `npm test` on the PC. Expect 280 files.
- **Live check (optional, about 1 minute, or up to about 4 if the model is not loaded):** `npm run test:campaign-fill`. It needs Ollama running and uses a throwaway database.
- **Browser (:5173), brewery:** Campaigns → New → Adventure: *A Most Potent Brew* → Create. Expect about 15 seconds (up to about 3 minutes if the model is not loaded), then Play Now. Expect the chapter bar; Decline on the cellar job should bring a new, written way of asking.
- **Browser, own adventure:** New → *Your own adventure, from the description below*, write a sentence or two, Create. Expect about 25 seconds and a chapter that follows what you wrote.
- **Browser, model off:** close Ollama and create either. Expect a message to start Ollama, and the campaign marked "build failed".

## Verification evidence

Code commit `b530f307d14fdc5718b1eb1bd4edc7d8b543f7b0` on `phase-4-hybrid-combat` (PC repo `E:/DnD Meta Game/dnd-meta-game`). This report is the commit after it. `docs/pm/tooltips-current/` and its report are not part of this job and were left untracked.

## Appendix A: files, sizes, SHA-256 (as committed, LF)

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 33967 | `a7343cfb486251ce6feb6094c18502a3a7184df0a491c4416ebece0015872a84` |
| `client/package.json` | edited | 427 | `95c6d232b411ada91eb366192f509110630d16f89b6fcd2c5d3942415975fd28` |
| `docs/pm/campaign-fill/BRIEF.md` | new | 9411 | `79dcd6586f3c60098f406c68f7ef6016f3ffedcd2deeb2072fd178a01b690628` |
| `package.json` | edited | 1466 | `23253982aef6b9298cccd152e679a7b6baa671537b4949094fd419bc72eb784b` |
| `server/data/campaignOutlines/vision.js` | new | 1269 | `c692f01f7d84aaa354ad1e65003f340e5edccd01951003adcd8188e7c9c44601` |
| `server/migrations/122_campaign_fill.js` | new | 1909 | `5f2a36236edd6038ccfd27ea206af678f7b05df7eff8e4a62d0cd0b449ce0393` |
| `server/routes/campaign.js` | edited | 11846 | `46e6b9d4ccf9a9e01ba7dc6732724f2fa4eb43faac7487a2adaf704c3f358502` |
| `server/services/campaignBuildService.js` | edited | 23343 | `300ed89e30275f45a9de65430535c124bc9b060a69774143160fddd760e97f44` |
| `server/services/campaignBuilder/catalogs.js` | edited | 9752 | `5659256f8200dbdd40b0d9e36fd472224199babebe85da3b95ae7837e4cc1c9b` |
| `server/services/campaignBuilder/fillPlan.js` | new | 27014 | `bcced5956d1621a843a713aabf1a80701e935ed666f65d42610077a824311073` |
| `server/services/campaignBuilder/senseChecks.js` | new | 18894 | `b27a9387d675114b19e04b3d1b4089548e3ddaae3d95dce17ade4d53c3367bc9` |
| `server/services/campaignBuilder/slotFormats.js` | edited | 5604 | `a255f8d92ead33c44f0f63a2fe1ac43c9b70c988f00325af38e736b4586faa40` |
| `server/services/campaignBuilder/templates.js` | edited | 7529 | `7b66892891645096c004d551bfb3ce995837f83c81e311cac72c0628689f1d38` |
| `server/services/campaignChapterService.js` | edited | 32259 | `3a50a446ccdda78613309dcf6377430a285c5050cd213293d015e301828bc3b7` |
| `server/services/campaignFillService.js` | new | 13068 | `0f5411108d2df65a25580a836bc7ed112867e9b648e9e83fa641c7fc165eeb5c` |
| `server/services/llm.js` | edited | 13029 | `a88685ee65f81d9166e8f8bafa13c85341ac640839a8e11ff8f067cbe9e7a7ab` |
| `server/services/localModels.js` | edited | 4633 | `7af7f2ce98dbeeed3cd231a9e0fddd0163214d8a145117628a55182c286e3d2d` |
| `tests/campaign-builder-skeleton.test.js` | edited | 23972 | `90a51828b155a1f558619bdad23ec8379ea0554bf59a4f4e2f4a08f45be27d6d` |
| `tests/campaign-builder-validators.test.js` | edited | 27722 | `88e3881f3fbf3d0bcc628ca763469107f1c7c4d128679023fc12fd6f401975d0` |
| `tests/campaign-fill.test.js` | new | 45014 | `6018efa9d55d43b878a281458bc8f98bc7b8caaf264f626f98c913d60b5fd4b3` |
| `tests/campaign-play-slice.test.js` | edited | 43805 | `b5af826a00815c08ca77ce71b4ff5d8046acadc3cc552041bd67238d0f67fd1b` |
| `tests/defeat-outcomes.test.js` | edited | 47896 | `0f4bef50699711caf2812d93352110629bfc1530d1ed4379827334db20d3b439` |
| `tests/live/campaign-fill-live.mjs` | new | 10993 | `041932c7ecc50d7fd221bb4e4c90a80180920a88a285326a9ab8575a2de97310` |
| `tests/local-model.test.js` | edited | 11947 | `6bd36019419f98aeaad943a8f9e91f303fcaaeaa87e974c2a124102ead8890bd` |

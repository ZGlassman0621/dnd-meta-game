# Report — campaign-fill-spike: measure before we build

Builder: Claude Code (Opus 5.5). Brief: `docs/pm/campaign-fill-spike/BRIEF.md` (2026-11-29).
Branch `phase-4-hybrid-combat`, PC repo `E:\DnD Meta Game\dnd-meta-game`. Built on head `90303b3`, version 1.0.232 ("Already up to date"). `docs/pm/HANDOFF.md` is identical to the copy handed over.

## Understanding

**The project in play terms.** A solo D&D 2024 "forever game": one player character, with the Dungeon Master and everyone else played by one local model (gemma4:12b, offline). The game must one day build its own campaigns inside that model.

**This job in play terms.** Nothing changes for the player. Before anyone builds the machinery that has the model write campaign pieces, this job measures whether the model can do it, how long it takes, whether one small request per piece beats one request per chapter, and whether telling the model what it got wrong beats simply asking again.

**Where the brief and the live build differ, or the brief needed a reading:**

| # | Brief | What I found, and did |
|---|---|---|
| 1 | Outline "whatever the one-shot fixes"; "the five areas as places" | **The one-shot's text is not in the repo.** A web search gave its premise but not its five area names. I fixed only what the brief states. The areas are neutral labels ("Brewery Cellar, Area 1" to 5), typed `dungeon`. No creature, puzzle or room text from the one-shot is used, and no encounter is required. Year and region are placeholders (777, "Example Region"). |
| 2 | "ONE chapter-1 skeleton" and also "same 20 seeds, same skeleton per seed" | One outline, rolled at 20 seeds (`brew-1` to `brew-20`). All arms use the same skeleton for a given seed, except that arm A cannot take a skeleton. |
| 3 | Arm A "unchanged" with a logged seed per call | **The live path cannot take a seed.** Its prompt functions are not exported. I ran the closest equivalent: both prompt functions evaluated word for word from the live source, same reply ceiling (16,000), same JSON parser, with seed, temperature and context made explicit. The product route and database were not used. The inputs were an invented campaign and character. |
| 4 | Arm A scored by job 1's validators | The old plan has different fields, so it fails every one **by construction**. Reported, but it is not a fair comparison. A separate table gives what can be checked in the old shape. |
| 5 | "Count prompt tokens before sending" | Ollama 0.40.18 has no token-count endpoint (`/api/tokenize` is 404). Each of the 280 distinct prompts was sent beforehand with a one-token reply and its count recorded. |
| 6 | Up to 50 failing fills for the repair probe | **Only 4 of 600 failed.** The probe ran on all 4 and cannot settle the question. |

## Verdict

**BUILT + GREEN** (spike; measurements complete, no counts cut). 277/277 test files, 0 failed on my run. Not a gate.

### The four threshold verdicts

| Assumption | Measured | Verdict against the stated line |
|---|---|---|
| A 12B fills a slot reliably | Arm C first-pass validity **596/600, 99.3%** (95% range 98.3-99.7, treating fills as independent) | **CONFIRMED** (line: 90%) |
| Per-slot beats per-chapter | Arm B **259/259 pieces, 100%**; arm C **99.3%** | **KILLED.** B is within a few points of C, and slightly ahead |
| Chapter build time tolerable | Arm C chapter: **36.2 s mean, 43.1 s p95**. Repairs add about 2 s to the 2 chapters in 20 that need one | **CONFIRMED** (line: a few minutes) |
| Feedback repair worth building | Brief's probe: blind **4/4**, feedback **4/4** | **By the stated line, killed (a tie). In truth undecided: 4 cases is too few.** See the supplementary run |

**Read the first line with care.** Job 1's validators check structure: ids, lists, budgets, flags. Ollama's schema already makes most structural mistakes impossible, so 99.3% shows the schema holds. **It does not show the writing makes sense.** The sense problems below all passed every validator.

**My comment on the thresholds** (after reporting against them): validity is at its ceiling in both arms and can no longer choose between them. What separates them is cost and sameness. Arm B took half the time (17.4 s against 36.2 s), repeated itself less, and mislabelled checks far less. But B ran 20 times, its text is shorter, and my arm C deliberately gave each slot only skeleton facts, not its siblings' text. A real per-slot pipeline would pass earlier pieces along, and that is unmeasured.

## Files changed

All new; nothing existing was edited. `git diff --stat 90303b3 85cfb61 -- server client tests` is empty. No migrations, version bump, CLAUDE.md edit, routes or prompts.

| File | Bytes | SHA-256 |
|---|---|---|
| `docs/pm/campaign-fill-spike/BRIEF.md` | 8,787 | `4df8a53323114358c8003de6a7cfa6b3b92f4400310ffdc3c45ef25f5e18e35c` |
| `spike/campaign-fill/README.md` | 896 | `e19d25d3d012ef9ea4bdef34c98f2a07e91061f580055e7a00ed924a8c8068df` |
| `spike/campaign-fill/lib.mjs` (outline, schemas, prompts, caller) | 13,500 | `142545a93e93cb6537441bc2a6123d998e9bf6dc6b8a3d283972353aada67adf` |
| `spike/campaign-fill/probe.mjs` | 7,657 | `b91afee769f3e3a651a1d4d520d4f164d1a382a1227a271964296cc7c4f3d417` |
| `spike/campaign-fill/run.mjs` | 4,323 | `bbeadd4bd922e081b3be26062f0893938bdb3fc07e83ef04a2874cb41815c41e` |
| `spike/campaign-fill/repair.mjs` | 4,709 | `d460a62a5d77ea8d03f1cfd202c9d23280f19ea9b8b6627234a51ff4a0937a0f` |
| `spike/campaign-fill/repair-extra.mjs` | 3,147 | `7fdede5341caf6aa6461ff1632b3c96916f93e610e8dd65eea495f991e0991e6` |
| `spike/campaign-fill/aggregate.mjs` | 14,239 | `28970390da5534f5ae3440664d68fd1b073392d5417a3feec43df64a3266ec56` |
| `spike/campaign-fill/sense.cjs` | 2,690 | `bb69f61e44d848cc4a79d410e763ef5b5ed5420e2a44de91bdd9b33165559cb8` |
| `spike/campaign-fill/probe-results.json` | 16,376 | `eb069ccce1e4c70aa18c5c1c87d041006592a2c30f2e7d8a328134473f3a09cc` |
| `spike/campaign-fill/prompt-token-counts.json` | 5,629 | `57f47bec82d7715c30568ada626a548162bf790ce3b6d89605591b5cb7244477` |
| `spike/campaign-fill/results-A.jsonl` | 310,326 | `a8bca5bb8986fd9d06fe956e1bd8b98a1203fe91be19389a5120ed4c264d5088` |
| `spike/campaign-fill/results-B.jsonl` | 369,167 | `7fc3bf032ffbe17a765137bb0a89eff9102c35a5dc2d8889148680a7e168f9b4` |
| `spike/campaign-fill/results-C.jsonl` | 1,547,559 | `2f235270faaba9e547c248db7ae6b0102edcd0ff8e3b252bad576f518ebb9a79` |
| `spike/campaign-fill/results-repair.jsonl` | 4,801 | `439e0b76849a38114dd5d95675a490f76428e9a1c7b040c34558f917276e0254` |
| `spike/campaign-fill/results-repair-extra.jsonl` | 84,442 | `e77e4791d78d7ce56f58358b191ca896f8da2e959873966a0d4c38ae8c25127e` |
| `spike/campaign-fill/summary.json` | 6,005 | `1332303106bd073baedb01de3509c864a014813561c7fd083d717bfd3d74cad8` |
| `spike/campaign-fill/fixtures/fills.json` | 251,696 | `068b9571ca2ff0762cfd7af075f9001830cc9756b8ff3019ebe5f391776c9b21` |
| `spike/campaign-fill/fixtures/skeleton-brew-1.json` | 5,805 | `8eb914bec8ef50d659b00e427a08b1dca36a07cd9c5842cace5fa1e666b45f75` |
| `docs/pm/reports/campaign-fill-spike-REPORT.md` | this file | cannot carry its own hash |

Deleting `spike/` removes all of it. The untracked `tooltips-current` items are not mine and were left alone.

## What was built (in play)

Nothing the player can see. A throwaway harness and its measurements.

## 1. Runtime facts

| Fact | Value |
|---|---|
| Model digest | gemma4:12b, `6114515d63c17436a7c0417d82820ac65ad643e2806c5a3c89cb62846436ed0b`, 11.9B, Q4_K_M, llama.cpp runner |
| Ollama | 0.40.18 |
| Machine | RTX 5070 Ti, 16 GB; about 11.0 GB of video memory in use with the model loaded |
| Context | 65,536 on every call (the game's own default), except the context probe |
| Temperature | **1.0 on every call**, sent explicitly: the model's own default, and what the game uses today by sending none. The context probe used 0. |
| Other | thinking off; top_p 0.95 and top_k 64 from the model file; seed logged per call |
| Cold load | the session's first call took **190 s, 185 s of it loading the model**. Later loads took 3 ms (already resident) |

**Schema enforcement, per keyword.** Five seeds each. Each prompt asks outright for a reply that breaks the keyword. In every case the same prompt without a schema did break it.

| Keyword | Held | What happened when it did not |
|---|---|---|
| `enum` text, integer, nested, and a 172-entry list | 5/5 each | |
| `const`, `required`, `type` | 5/5 each | |
| `maxItems`, `maxLength`, `minimum`, `maximum`, `pattern` | 5/5 each | `maxLength` cuts mid-sentence |
| `minLength: 1` | 5/5 | blank is prevented; junk such as `}**` is not |
| Property order | 5/5 | the reply follows the schema's order |
| `additionalProperties: false` | **3/5** | never an extra key; 2 replies rambled inside a text field to the reply limit and did not parse |
| `minItems` | **4/5** | never too few; 1 rambled to the limit. Blank strings counted as items |
| `minLength: 30` | **2/5** | never too short; 2 rambled to the limit, 1 stopped by Ollama's "token repeat limit" |
| **`uniqueItems`** | **0/5** | **ignored silently** |

So only `uniqueItems` is ignored. Two limits follow: the schema cannot stop a duplicated knowledge flag, and it cannot do arithmetic (monster XP x count). The rambling appeared only when the prompt fought the schema. It appeared in none of the 640 arm calls: every one ended normally.

The probe was run twice. The first run's checker misjudged one `minLength: 30` reply (it stripped code-fence characters from the text); the table is the corrected second run, and all other counts matched.

**Context.** A prompt longer than the window (9,829 tokens at 2,048) is now **refused with HTTP 400**, not silently cut, with the system message separate or folded in. The comment in `server/services/localModels.js` says Ollama "silently drops the start of a longer prompt"; on 0.40.18 that did not happen. I did not edit the comment. At 16,384 the same prompt fit and the code word at its start was recalled. Every arm call's prompt count matched its count beforehand: **0 of 640 truncated**. Largest prompt 3,130 tokens.

## 2. The skeleton

Outline: `OUTLINE` in `spike/campaign-fill/lib.mjs`. Fixed: the main quest, Glowkindle as patron, five places, party of one, band 1-2. The rest is rolled. Seed `brew-1`; full JSON in `spike/campaign-fill/fixtures/skeleton-brew-1.json`. Chapter budget 1,050 XP; single-fight cap 200; check band 5-15. Seeds 2-20 regenerate from the same outline (the roller is deterministic).

**Excluded from the model's output, code attaches them:** slot id, year, region, name, role, agenda tier, reward tier, refusable, level band, secret slot and its earliest chapter, approach ids and statuses, place type. **Also excluded by my choice:** named reward items and spells (both optional). The item list is not exported by the live module, and a legal-values list would have made their failures impossible. **Added by my choice:** list ceilings (3 facts, 3 approaches, 4 features, 3 dangers, 3 checks), so a reply cannot run on. Difficulty choices are the band's ladder rungs: 5, 10, 15. **Not given to the model:** each person's rolled species and gender, an omission in my prompt. Of the 72 arm C motivations that use only he or only she, 14 contradict the rolled gender (a word search, which can count a pronoun meant for someone else). The fill job's prompt should carry both.

## 3. Results per arm and slot type

First-pass validity means every job 1 validator passes on the first reply.

| Arm | Slot | Runs | First-pass pass | 95% range | Named failures | Mean s | p95 s | Mean prompt tokens (cached) | Mean output tokens |
|---|---|---|---|---|---|---|---|---|---|
| C | person | 200 | 200 (100%) | 98.1-100 | none | 3.1 | 4.1 | 1,716 (1,493) | 387 |
| C | quest | 200 | 200 (100%) | 98.1-100 | none | 3.5 | 4.0 | 1,722 (1,659) | 388 |
| C | place | 200 | 196 (98.0%) | 95.0-99.2 | `place.danger_over_encounter_cap` 4 | 2.0 | 2.3 | 1,709 (1,659) | 227 |
| **C** | **all** | **600** | **596 (99.3%)** | 98.3-99.7 | as above | **2.9** | **4.0** | 1,716 (1,603) | 334 |
| B | person | 98 | 98 (100%) | 96.2-100 | none | whole call | | | |
| B | quest | 61 | 61 (100%) | 94.1-100 | none | whole call | | | |
| B | place | 100 | 100 (100%) | 96.3-100 | none | whole call | | | |
| **B** | **all pieces** | **259** (20 calls) | **259 (100%)** | 98.5-100 | none | **17.4 per call** | **21.0** | 2,317 (0) | 2,683 |
| A | one call | 20 calls | 0 by construction | | see below | 24.2 | 27.6 | 3,130 (2,969) | 3,819 |

The 600 arm C fills cover 259 distinct slots (10 per seed and type, cycling through that seed's slots). They are not fully independent, so the true ranges are somewhat wider. Every call in every arm ended with "stop"; no errors. Total arm time: C 28.7 min, B 5.8 min, A about 8 min. No counts were cut.

**Whole chapters** (about 13 pieces; the chapter's own piece comes from job 1's template; `validateChapter` is the judge):

| | Chapters | Pass outright | Failures | Mean s | p95 s |
|---|---|---|---|---|---|
| C, first fill of each slot | 20 | 18 (90%, range 69.9-97.2) | 2 x `danger_over_encounter_cap` (and `chapter.piece_invalid`, its echo) | 36.2 | 43.1 |
| B | 20 | 20 (100%, range 83.9-100) | none | 17.4 | 21.0 |

No chapter in either arm broke the 1,050 XP total. A prompt sentence gave each piece its share; I did not measure without it.

**Arm A.** 20/20 calls parsed with the live parser; 0/20 were bare JSON (the reply comes in a code fence). Against job 1's validators: 0/47 NPCs, 0/89 locations, 0/50 side quests, all for missing or unknown fields (locations also `wrong_type` and `region_mismatch`; NPCs also `value_not_allowed`). What can be checked in the old shape, using exact name matches:

| Check | Count |
|---|---|
| NPCs per plan (prompt asks for 6-8) | 2.4 |
| Side-quest giver not in the plan's NPCs | 18 of 50 |
| Side-quest location not in the plan's locations | 45 of 50 |
| Act location not in the plan's locations | 56 of 108 |
| Act NPC not in the plan's NPCs | 4 of 70 |
| Listed danger that is an exact bestiary key | 0 of 181 |
| Alignment outside the prompt's own list | 4 of 47 |

## 4. Repair probe

**The brief's probe** (all 4 failing fills, each policy once):

| Failure name | Fills | Blind resample fixed | Feedback repair fixed |
|---|---|---|---|
| `place.danger_over_encounter_cap` | 4 | 4 | 4 |

"Field" is the whole top-level field (`dangers`), with the other fields frozen and shown.

**Supplementary, not in the brief** (`repair-extra.mjs`): the same 4 fills at 20 fresh seeds per policy, to see a rate instead of 4 yes/no answers.

| Policy | Fixed | Mean time |
|---|---|---|
| Blind resample | 73/80 (91%) | 2.2 s |
| Feedback repair | 80/80 (100%) | 0.4 s |

Feedback did better and was faster, but only for one failure, on 4 prompts, where the feedback stated the exact maximum count. **Code can do that arithmetic itself** (lower the count to fit), with no model call. All four failures were the same: two of a 200 XP monster (giant spider three times, ghoul once). There is no evidence here for feedback on any other failure, since none occurred.

## 5. Threshold verdicts

See the table under Verdict.

## 6. Fixtures

`spike/campaign-fill/fixtures/fills.json`: **64 fills**: arm C 40 (36 passing and all 4 failing), B 10, A 6, repair 8 (4 blind, 4 feedback). In all, 54 marked passing, 4 failing, 6 arm A unmarked. Full raw output of every run is in `results-*.jsonl` beside it. **Caution:** real failures number 4, all one kind. The fixtures cannot exercise most of job 1's failure names.

## 7. What surprised me

1. **Passing is not the same as sensible.** Check purposes, with the purpose counted when it is just a skill or ability name:

| | Checks | Purpose is a bare label | Same as the check | Same ability (for example Perception, Wisdom) | **Contradicts the check** |
|---|---|---|---|---|---|
| C | 960 | 467 | 126 | 172 | **169 (18% of all checks)**, e.g. "Perception" rolled as Acrobatics 55 times, as Investigation 60 |
| B | 198 | 51 | 38 | 10 | 3 (2%) |

My schema puts the purpose before the check, as the brief's field order asks. The model treats the field as a skill label and then picks another skill. **The engine would roll the wrong skill and no validator would notice.** I did not test other field orders or wordings.

2. **Motivations give secrets away.** Where a person has a secret, the visible `motivation` hints at secrecy ("Only Glowkindle knows this") in **130 of 162 (C)** and 37 of 79 (B). This is a word search, not a reading. The secret field was correctly flagged every time.
3. **Arm C repeats itself.** Comparing each chapter's first fills: 51 of 100 places reuse another place's exact monster set (B: 12), and 9 of 20 chapters have two places that open with the same 40 characters (B: 0). Giant rat is 129 of 202 arm C danger entries. 58 of 200 arm C people mention an "heirloom" (B: 11 of 98).
4. **Arm B was the more varied and cheaper of the two**, with shorter text (206 output tokens a piece against 334).
5. **Knowledge flags are solid.** No duplicate, missing or unresolved flag in either arm, even though `uniqueItems` is ignored.
6. **Speed is not the constraint.** Even the slowest arm C chapter is under a minute. The cold load (3 minutes) is longer than any chapter.
7. **The harness found no job 1 misbehaviour.** The validators did what their report says. They accept things no one asked them to judge (items 1 and 2).
8. **Glowkindle's place is always a dungeon:** every place in the fixture is one, so the patron stands in a cellar area in all 68 patron fills. This is the fixture's doing.

**Sensitive to the unconfirmed encounter numbers: yes, one result.** All 4 failures are a 200 XP monster taken twice against the 200 XP solo cap. At a cap of 400 or more there would have been none. 16 of 202 danger entries sit at 80% of the cap or above.

## 8. Test results

**Full `npm test`: Files 277/277 green, assertions 22,081 passed, 0 failed.** Job 1's run was 277 files and 22,078. No test was added or changed; the 3 extra are Windows runner accounting (files labelled `pass*` carry no count, and which files do varies by run). Retried once after a native crash and passed: `repo-check-fixes-feats`, `spellbook-service`. `pass*`: `capstone-combat`, `mechanics-hooks-pools`. The spike is outside `tests/`, so the runner does not pick it up and it adds nothing to the counts. The suite ran on the tree with the spike in place.

## Cost and usage

Not measurable from inside the session. The model runs were local and cost nothing.

## Not done / still open

- **The repair question** has too little evidence: the model barely fails. What would settle it: harder slots, or validators that judge sense.
- **No prose quality review.** I read a small number of fills. Signals 1-3 are mechanical counts.
- **Fidelity to the one-shot:** area names, creatures and required encounters are absent. What resolves it: the one-shot's text in the repo.
- **Only levels 1-2, one outline, one prompt wording, one temperature (1.0), one model.** Not tested: higher levels, required encounters, multi-chapter reveals (the fixture has one chapter, so every reveal is chapter 1), or a per-slot arm that sees earlier pieces.
- **The chapter slot itself** (title, summary, exit) was not filled by the model. The brief asked for three slot types.
- Arm A was not run through the product route (see Understanding, row 3).
- No :5173 check: nothing visible changed.

## Decisions made (reversible, for veto)

1. Temperature 1.0 and context 65,536 (the game's present settings). Reversal: one constant each, and a rerun (about 45 min).
2. 20 skeletons from one outline, not one skeleton with 20 sampling seeds. Reversal: one line, and a rerun.
3. Approach ids and statuses are attached by code; items and spells are left out; list ceilings added. Reversal: schema edits, and a rerun.
4. The prompt gives each piece its share of the XP budget. Reversal: one sentence, and a rerun.
5. Full raw results (about 2.3 MB) are committed, not only a sample, so every number can be rechecked without a model. Reversal: delete `spike/`.

## Needs Zach's decision

Nothing blocks. For Muse, to settle in the next brief: per-slot against per-chapter was killed on the stated line, so the fill job's shape is open again.

## How to verify

- **Commit:** `85cfb6181d575dbd7e86509652c9e992fb0d43d6` (a follow-up commit adds this report), branch `phase-4-hybrid-combat`.
- **Recompute every table without the model:** `node spike/campaign-fill/aggregate.mjs` and `node spike/campaign-fill/sense.cjs`. The first rewrites `summary.json` and the fixtures; only its `generated` line changes.
- **Rerun with the model:** the steps in `spike/campaign-fill/README.md`.
- **Gate:** `npm test` on the PC; expect 277 files. Zach's run is the gate; not claimed here.

Sources checked for the one-shot's areas (premise only; no text used):
- [D&D one-shot notes document](https://docs.google.com/document/d/1Iagz3lM6MoOZy6FuZvD-sSn8ihRyUr5u/export?format=pdf)
- [A Potent Brew report, World Anvil](https://www.worldanvil.com/w/emmel-stlthbmbr4/a/a-potent-brew-report)
- [A Most Potent Brew, paper2audio](https://www.paper2audio.com/d/sKLxX2oH)
- [feddit.it thread](https://feddit.it/post/675681)

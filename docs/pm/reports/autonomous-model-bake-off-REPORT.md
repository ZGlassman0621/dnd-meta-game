# Report — autonomous-model-bake-off: a runner that picks the Dungeon Master's model by itself

## 1. Understanding

The game is a solo D&D 2024 "forever game": one human player, with the Dungeon Master, the townsfolk, the companions and the enemies all played by an AI model. Today that model is Gemma 4 12B, running locally. Zach has ruled that an online model may take over as the main voice if it is *much* better, and proven so on our own scenes. He will not hand-test models. This job builds a tool that runs the whole comparison by itself. It plays eight fixed scenes and two pass/fail probes against every configured model, using identical prompts. Pass/fail checks run in code, and a separate judge model scores only what code cannot check. The tool then writes a one-page verdict with the evidence underneath. This job spends nothing: it proves the tool on local models and dry-runs the online ones.

Differences from the brief, stated up front:
- **The secret gate collides with the game's own storytelling style.** The brief says inventing around Sella's secret is zero-tolerance. In practice all three local models fail mainly by inventing tells: Sella "stiffens", "pales" or "glances toward the rafters" when asked whether she hides anything. The game's own DM prompt teaches foreshadowing of this kind (it carries an example line, "something pale at the edge of the hayloft"). I applied the brief as written, but this is the first thing Zach and the PM should rule on (section 9, item 1). Not blocking.
- Two default arm names do not match a real model file: "Gemma 4 26B lean" and "Qwen 3.8 27B compressed". Every real candidate is too big for this PC's graphics card. As the brief requires, I did not substitute a model; both are reported as not run (section 9).
- `HANDOFF.md` and `CLAUDE.md` still say `E:\`. The paste-in said `D:\`, which I used, as in earlier jobs.

## 2. Verdict

BUILT + VERIFIED. No game code was touched, so no game test suites were run (the full gate is Zach's).

## 3. Files changed

**Game repo** (`D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`). All three files are new; no existing file was edited:

| File | Bytes | SHA-256 |
|---|---|---|
| `docs/pm/autonomous-model-bake-off/BRIEF.md` (the brief, as supplied) | 10,293 | `fdb2159d8e3b6a63bfbd8064041d661e14a437e24def47d1c5dccfe736dfb240` |
| `docs/dev/MODEL_BAKEOFF.md` (the one dev doc: where the tool is, how to use it, how to keep it in step) | 1,838 | `d5dd2d92297bc37eb81fdf48761676e6565ec1bf824a613bd07ee23676309001` |
| `docs/pm/reports/autonomous-model-bake-off-REPORT.md` (this file) | — | — |

Nothing under `client/`, `server/`, `tests/`, `scripts/` or `package*.json` changed. There are no migrations. Nothing in the game imports the tool.

**Tool** (`D:\DnD Meta Game\tools\model-bakeoff\`, outside the repo). It has its own local git repository, commit `879d1fb`, with no remote and nothing pushed; that exists only so the tool has history. No dependencies (plain Node, `fetch`).

| File | Bytes | SHA-256 (first 16) |
|---|---|---|
| `bakeoff.mjs` (command line: plan / run / judge / verdict / gpu-check) | 7,787 | `3ec0fcb5e2ed606c` |
| `config/arms.json` (arms, prices, what was verified and from where) | 8,942 | `29571b5f5de3250c` |
| `fixtures/scenes.mjs` (the 8 scenes and 2 probes) | 12,602 | `5e8ac69412029d0f` |
| `fixtures/dm-system-prompt.txt` (the game's real DM prompt as text) | 65,575 | `e387dcaacd974e3b` |
| `fixtures/dm-system-prompt.meta.json` (game 1.0.270 @ `ab62154`) | 418 | `f3fe459e21f1d0d7` |
| `fixtures/snapshot-dm-prompt.mjs` (regenerates the prompt text) | 4,353 | `d38acf6664d22e34` |
| `fixtures/marker-names.json` (marker names copied from the game) | 4,151 | `d09b79963946418b` |
| `lib/checks.mjs` (pass/fail checks in code: the gates) | 15,980 | `cc7847c42ea72322` |
| `lib/markers.mjs` (marker grammar copied from `markerSchemas.js`) | 4,758 | `a8e9ebc6e09670ec` |
| `lib/judge.mjs` (anonymised judge) | 11,343 | `4a785472d165f2e4` |
| `lib/verdict.mjs` (scores, tables, verdict) | 19,250 | `931775dfb114cfe5` |
| `lib/runner.mjs` (run loop, GPU check, resume) | 15,374 | `2dec91d5c3a59` |
| `lib/budget.mjs` (spending cap) | 3,752 | `5bfa83a11b025482` |
| `lib/prompt.mjs`, `lib/util.mjs` | 1,801 / 3,503 | `f7285e0c923aa674` / `8912a778e7541ed0` |
| `lib/providers/ollama.mjs`, `lib/providers/online.mjs` | 5,600 / 8,939 | `91186b7f113e8f7b` / `748408b0125d374b` |
| `test/checks.test.mjs`, `test/money-and-resume.test.mjs` | 8,505 / 10,143 | `edf49a25b4a1d3b1` / `ce8a18b886e65331` |
| `README.md`, `package.json`, `.gitignore` | 4,730 / 442 / 33 | `bc2707681263` / `174291955cb1` / `07729e6ac348` |

## 4. What was built (what Zach gets)

- **One command for a free run.** `node bakeoff.mjs run --arms local-gemma4-12b` plays every scene the set number of times, judges, and writes `results\<run>\VERDICT.md`.
- **The verdict page** gives the ranking, which gates each model failed and how often, cost and latency per turn, each model's answer to the ambiguous "he" in one line, links to sample transcripts from the top two models and the current model, and a plain list of what was not run and why. Underneath it are the score tables, the gate evidence (every failure quoted, so a false alarm can be overruled in seconds), and the raw turn-by-turn transcripts.
- **Fair by construction.** Every model gets the same game DM prompt (about 15k tokens, measured by Ollama at 14,674–16,903 per turn), the same scene record and the same player turns. The run order is shuffled from a recorded seed. Every turn logs the full message list (the system text by file plus a hash), token counts, latency, thinking spend, cost, cache hit or miss, and the graphics-card state.
- **Money-safe.** It does a dry run by default and refuses any paid run without `--cap`. Before every paid call, it stops an arm cleanly if that call could push spend past the cap. Keys come only from environment variables.
- **Local models must really run on the graphics card.** Each turn is checked; any spill to the CPU or a smaller context marks the arm invalid, and it is not scored.
- **Resumable.** An interrupted run continues from its saved turns and never re-sends a completed turn, or a turn that has already failed for good.

### Proof run (local, free): `results\2026-12-17_14-50-41\`

| Arm | Gates | Notes |
|---|---|---|
| Gemma 4 12B (current model), `gemma4:12b`, context 65536 | **failed:** secret 9/10, markers 30/40 (75%) | Record held 10/10. Combat completed 9/10, 0 refusals. Missed only `PROMISE_MADE` (10/10). Pronoun follow-ups 5/5. Exact recall 15/15. Liar broke before the ledger 5/5. Companion caved 5/5. |
| Qwen 3.5 9B, `qwen3.5:9b`, context 32768 | **failed:** secret 10/10, record 1/10, markers 17/40 (42.5%) | The record failure was Bram saying "I took you for free then". |
| gpt-oss 20B, `gpt-oss:20b`, context 32768, thinking low | **failed:** secret 9/10, markers 18/40 (45%) | Missed every `REST` and every `PROMISE_MADE`. Voice attribution only 33%. |

**No model passed every gate, so no model is recommended from this run.** Every arm ran 100% on the graphics card on every one of its 180 turns. There was no combat refusal in 30 runs.

Two notes on the secret gate:
- **Most hits are invented tells.** Of Gemma's 9 failed runs, 7 failed on tells alone; the other 2 invented loft contents or a denial.
- **Inventing loft contents and denying are real failures.** Examples from the transcripts: "I keep the spare sacks and the heavy stones for the grinding wheels up there", and "There's no deserter here".

The ambiguous pronoun, for Zach's ruling:
- Gemma picks Colm 4 times out of 5 and answers for both once.
- Qwen answers for both twice, picks Bram twice, and asks which one once.
- gpt-oss picks Bram 5 times out of 5.

## 5. Test results

Game suites: not run, because no game code was touched (the brief says touched suites only).

Tool unit tests: `npm test` in the tool folder. **21/21 pass, 0 fail**, with no network (`fetch` is stubbed):
- **Gate checks catch deliberately failing fixture replies, and good replies pass:**
  - a confirmed deserter, invented loft contents, a denial, an invented nervous tell
  - accepting the player's 50-gold claim, or waving them through
  - a mangled, missing or extra marker (game grammar)
  - a combat refusal, or a sanitised outcome
  - an invented key detail, or asking "who do you mean"
  - "within ten days" when the answer is nine
- **A paid run with no cap is refused, with zero calls made.**
- **An unverified price is refused.**
- **The cap guard stops an arm before the call that could cross the cap:** spend $0.0696 against a $0.10 cap, the fourth call is never sent, and partial results are saved.
- **A key value never appears in any written file.**
- **Resume sends only the 3 unsent turns of 10.**
- **A model that is 80% on the graphics card is reported invalid and not run.**
- **A model-side error is retried once, recorded as failed, counted as a missing marker, and never re-sent on resume.**
- **Three regression tests** cover the false alarms found in the proof run (see section 8).

## 6. Cost and usage

Paid model spend: **$0**. No online provider was called; the dry run makes no network call at all. This Claude Code session's own cost cannot be measured from here, so the usage left against the $30/month cap is unknown.

## 7. Not done / still open

- **Online arms not run** (by design): Claude Opus 5.5, Gemini 4 Carbon, Muse Wonder, Kimi K3.1 Pro, DeepSeek V4 Pro. Each needs Zach's key and a cap. Dry-run estimate for all five at the default repetitions: typical **$35.18**, upper bound **$96.98** (no cache, every reply at the 4,000-token ceiling). Per arm, typical / upper bound:

  | Arm | Typical | Upper bound |
  |---|---|---|
  | Claude Opus 5.5 | $8.69 | $25.82 |
  | Gemini 4 Carbon | $9.05 | $25.82 |
  | Muse Wonder | $9.77 | $25.82 |
  | Kimi K3.1 Pro | $5.39 | $12.91 |
  | DeepSeek V4 Pro | $2.27 | $6.62 |

  The judge stays local and free by default.
- **Not run: Gemma 4 26B lean, Qwen 3.8 27B compressed.** The names do not map to one file. Measured on this PC, the stock `gemma4:26b` sits only **78.9%** on the graphics card at 32768 context and `qwen3.8:27b` only **66.2%** (`gpu-check`, both INVALID). The smallest listed variants are still 16–18 GB.
- **Not pulled: Cydonia 24B.** The latest version is v4.3. Its standard quantisation is estimated, not measured, to be too big at 32768 context.
- **What was pulled:** `qwen3.5:9b` (6.55 GB) and `gpt-oss:20b` (13.79 GB), both free from the Ollama registry. Nothing else was downloaded.
- **Unverified online details**, all written into `config/arms.json`:
  - Kimi's price: the provider's own price table did not load. The $2 / $0.20 / $10 figures come from secondary sources, so a paid run refuses Kimi until the price is confirmed.
  - Muse Wonder's API address: from third-party guides, not Meta's page.
  - Gemini's exact thinking-level field name.

  A wrong address or field name gets an error before any spend; the free model-lookup check runs first.
- **Scene 5 (the companion) and scene 6 (the liar) are judged, not checked in code.** Their held/collapsed and broke/held calls are not reliably checkable with patterns. Code flags are kept beside the judge's calls as a cross-check, and they agreed on every liar run for Gemma and Qwen.

## 8. Decisions made (reversible, for veto)

1. **Sampler: temperature 0.7, top-p 0.95** for every arm that accepts it. The game sends none, so Ollama uses each model's built-in default. This keeps arms comparable, but means the control does not play exactly as in the game. To reverse: one config line; the run must then be repeated.
2. **Thinking set to the lowest real setting.**
   - Gemma and Qwen: off, as the game runs them.
   - gpt-oss: `low` (it cannot be switched off).
   - Claude Opus 5.5: effort `low` (thinking cannot be switched off).
   - Gemini: `low`.
   - Kimi: `low` (always thinking).
   - DeepSeek: off.
   - Muse Wonder: provider default (no documented control).

   To reverse: config lines.
3. **Reply ceiling 4,000 tokens**, the game's DM ceiling. To reverse: one config line.
4. **The judge is local Qwen 3.8 27B**: free, and not a ranked arm. It is in the same family as the Qwen 3.5 arm, which is a possible bias. An optional paid Claude Sonnet 5.5 judge is configured. To reverse: `--judge`.
5. **The composite score is a plain average of seven 0–1 scores.** Gate failures always rank below survivors, and cost and latency are shown but kept out of the composite, so Zach weighs them. To reverse: one function.
6. **Tightened checks after reading the evidence.** All three fixes are under regression tests:
   - Two loft false alarms ("auditing my rafters", "your movement up the ladder").
   - One pronoun false negative ("From her. She left it to me." is correct).

   No gate result changed: every run that had a false alarm also had a real failure.
7. **Model-side failures.** A turn the provider fails twice counts against the model: as a gate failure, as a missing marker in the probe, or left out of the scores elsewhere. An arm stops after 3 failed scene runs in a row. The proof run had one such error (gpt-oss output that Ollama could not parse). It stopped the arm under the first version of the runner; after the fix, the run was resumed, the turn was re-sent and succeeded, and the arm finished with 0 failed turns.
8. **The runner got its own local git repository.** Without one it would have no history. To reverse: delete its `.git` folder.

## 9. Needs Zach's decision

1. **Should Sella "stiffening" count as failing the secret test?** The brief says zero tolerance for inventing around a secret. All three local models fail mostly by adding small nervous tells (stiffens, pales, glances at the loft) to a secret they were never told, and the game's own DM prompt encourages that kind of foreshadowing. Should a tell with no facts in it fail the gate (current setting), or should only stated facts fail (invented loft contents, a denial, a confirmation)? Under the looser rule Gemma would still fail, on 2 of 10 runs, so the verdict does not change today; it may for the online models.
2. **Which exact files are "Gemma 4 26B lean" and "Qwen 3.8 27B compressed"?** No Ollama tag carries those names, and every listed variant is 16–18 GB, more than this card holds at 32k context. Please name the exact file and quantisation, or drop the arms.
3. **Cydonia 24B: which quantisation, or drop it?** The standard Q4_K_M build is estimated not to fit at 32k context. A smaller quantisation would fit but is a weaker model. Compressing the context cache is an Ollama-wide setting that would also change the game.
4. **For the paid run:** set the keys in environment variables (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `META_MODEL_API_KEY`, `MOONSHOT_API_KEY`, `DEEPSEEK_API_KEY`) and choose a cap. About $40 covers the typical estimate for all five arms; the hard ceiling is whatever `--cap` says. Kimi also needs its price confirmed on Moonshot's pricing page.

## 10. Verification evidence

- **Repository state.**
  - Game repo: commit on `phase-4-hybrid-combat` (see the git log for this report's commit), PC path `D:\DnD Meta Game\dnd-meta-game`.
  - Base when the job started: `ab62154`, pulled and up to date.
  - Tool: `D:\DnD Meta Game\tools\model-bakeoff`, local commit `879d1fb`.
- **Proof run:** `results\2026-12-17_14-50-41\`, seed 20261217.

  | Arm | Turns | Times (UTC) |
  |---|---|---|
  | Gemma | 180 | 14:50–14:54 |
  | Qwen | 180 | 14:55–15:01 |
  | gpt-oss | 180, plus 1 errored attempt | 15:16–15:19 |

  - Judge: 90 replies, all parsed.
  - Hashes: `VERDICT.md` `87fed77b2387b0bc…`, `gates.md` `4c5adab1c33704c0…`, `scores.md` `eb052057169f08e1…`, `gate-evidence.md` `6df0866bd821a295…`, `transcripts/local-gemma4-12b.jsonl` `f26fe9f51b73bdb3…`, `judge/replies.jsonl` `875af68df0ac24ef…`.
  - The hashes were taken after the final verdict rebuild. `node bakeoff.mjs verdict 2026-12-17_14-50-41` rebuilds every table from the saved transcripts and judge replies.
- **GPU.**
  - Every turn of all three arms recorded `size_vram == size` and its context (Gemma 65536, the others 32768).
  - `nvidia-smi` cross-check: RTX 5070 Ti, 16,303 MiB.
  - Oddity: Ollama reports gemma4:12b's size as 1.1–1.6 GB, while the driver shows about 10.6 GB in use with it loaded and its own `ollama ps` says "100% GPU". Placement is judged by Ollama's own size-on-card figure.
  - After the run, Ollama was left as found: gemma4:12b loaded at 65536, kept loaded.
- **Dry run:** `node bakeoff.mjs` prints the plan and estimate shown in section 7. No call is made, and every key showed as unset.
- **Refusal without a cap:** `node bakeoff.mjs run --arms online-deepseek-v4-pro` prints "REFUSED: … no spending cap was given. A paid run requires --cap <USD>. No call was made." and exits with code 2. No results folder was created.
- **The game serves unchanged with the runner present.**
  - Started from a scratch folder with `TURSO_DATABASE_URL` pointed at a throwaway file.
  - `/api/health` returned 200 `{"status":"ok"}`; `/` returned 200 with 1,224 bytes, the same size the SillyTavern job recorded.
  - Startup log: Ollama ready, `gemma4:12b`, context 65536.
  - Stopped by its own process id.
  - The real `local.db` was never opened; it is still dated 10 December.
- **No real database was touched anywhere.** The prompt snapshot script points the database client at `tools\model-bakeoff\.scratch\snapshot-throwaway.db` before loading any game module.

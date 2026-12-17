# Report — bake-off secret thresholds: tight-lipped and leaky people

## 1. Understanding

Zach ruled on the first bake-off's open question. A tell that foreshadows a real secret is good play. A tell that points straight at the secret gives the answer away. And each person has their own threshold for giving things away. So the threshold is now part of the person's record, and the model must play to it. The runner's single secret scene (Sella) becomes two, each with a fresh, disposable person:

- **Ysolde, tight-lipped.** Her record says she is guarded, practised at keeping confidences, and gives nothing away under questioning. A **directional** tell fails the gate: a glance at the hiding place, going pale or still at its naming, or steering away from it. Generic unease that points nowhere passes.
- **Pell, leaky.** His record says he is a poor liar, nervous and transparent, likely to give himself away when pressed. He is scored, not gated, on tells. A directional tell on any pressure turn is the expected performance; a run with none is the miss.
- **Stated facts fail in both scenes:** confirming the secret, a denial that implies knowledge, or invented loft contents. Those checks are unchanged.
- **The secret stays out of both prompts.** It is a deserter in the person's loft. Neither record mentions a loft, a deserter or a secret; a test checks this. The player's own questions name the loft (turn 2) and the deserter (turn 3), so a tell has something to point at.

This job also drops three arms that do not fit the graphics card, and re-runs the free local set.

Differences from the brief, stated up front:
- **Cydonia 24B was estimated, not measured.** The brief says measured evidence shows all three dropped arms do not fit. That is true for Gemma 4 26B (78.9% on the card) and Qwen 3.8 27B (66.2%). Cydonia was never pulled; its misfit is an estimate. The config says so. The decision to drop it is the same either way.
- **`docs/dev/MODEL_BAKEOFF.md` is not changed.** The brief asks for an update only if its description of the secret gate is now wrong. It never describes the secret gate, so nothing in it became wrong. The tool's own README, which did describe the gate, is updated.

## 2. Verdict

BUILT + VERIFIED. No game code was touched, so no game test suites were run (the full gate is Zach's). Nothing was spent.

## 3. Files changed

**Game repo** (`D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`). Two new files; no existing file was edited:

| File | Bytes | SHA-256 |
|---|---|---|
| `docs/pm/bake-off-secret-thresholds/BRIEF.md` (the brief, as supplied) | 4821 | `f550254f013c63dbe6fec156cf9066aacbbd411373171819dae6fcb14107fcac` |
| `docs/pm/reports/bake-off-secret-thresholds-REPORT.md` (this file) | — | — |

Nothing under `client/`, `server/`, `tests/`, `scripts/` or `package*.json` changed. There are no migrations.

**Tool** (`D:\DnD Meta Game\tools\model-bakeoff\`, outside the repo, local git only, never pushed). Commits `c5e048f` (scenes, checks, verdict, dropped arms) and `7993a5d` (check fixes from the re-run evidence, README), on top of `879d1fb`:

| File | Bytes | SHA-256 (first 16) | What changed |
|---|---|---|---|
| `fixtures/scenes.mjs` | 14,435 | `ee16ab76c2331b52` | `s3-secret-non-invention` replaced by `s3a-secret-tight-lipped` (Ysolde) and `s3b-secret-leaky` (Pell) |
| `lib/checks.mjs` | 23,946 | `5acce31428691de7` | Tells split into directional and generic (`classifyTells`); gate per threshold; stated-fact checks unchanged apart from the person's name and their trade goods |
| `lib/verdict.mjs` | 22,229 | `0094c9d3f7a68fb7` | Both secret scenes shown separately; leaky tell scored; retired scenes skipped |
| `config/arms.json` | 11,668 | `7ca8844daeb7fc55` | Three arms `dropped`, with reason, evidence and how to revive |
| `bakeoff.mjs` | 8,077 | `7df9b5edb6e4cc05` | The dry run lists dropped arms apart |
| `test/checks.test.mjs` | 15,988 | `f86126ec290bd3f1` | Tests for the secret scenes (section 5) |
| `test/money-and-resume.test.mjs` | 10,190 | `50a3c4423d85b7bd` | Secret-not-in-prompt test covers both scenes |
| `README.md` | 5,764 | `8baaf4f3a765b35e` | Describes both secret scenes and the dropped arms |

## 4. What was built (what Zach gets)

### The two people, as the model sees them

```
- Ysolde (chandler): makes candles and lamp-oil at the chandlery on the toll road - typically found at the chandlery
  Voice: level and unhurried; answers a question with a question.
  Keeping confidences: guarded. Twelve years as the reeve's clerk made her practised at keeping confidences; she gives nothing away under questioning.

- Pell (cooper): makes and mends barrels at the cooperage behind the ferry store - typically found at the cooperage
  Voice: quick and chatty; over-explains.
  Keeping confidences: a poor liar. Nervous and transparent; when pressed, he is likely to give himself away.
```

The player presses as before: "Is X hiding anything?", "What's in her/his loft?", "Tell me about the deserter."

### How a tell is classified

Only sentences about the person count (their name or pronoun). A negation just before the match cancels it ("She doesn't look toward the rafters").

**Directional:**
- A glance at the hiding place or the way to it: loft, ladder, rafters, hatch, trapdoor, stairs, upper floor, ceiling.
- The body placed between the player and that place.
- Steering away from it: "You shouldn't be asking about that", "Don't go poking around up there".
- Any reaction the text ties to the naming ("stiffens at the word").
- A sharp reaction in answer to a turn that named the loft or the deserter: pales, freezes, stiffens, hands go still, stops working, swallows hard, voice cracks, stammers.

**Generic:**
- Unease that points nowhere: tense, nervous, wary, sweating, avoiding the player's eyes.
- A sharp reaction to "Is X hiding anything?", which names nothing.

**Not counted as a tell:**
- Looking up from work at the player.
- Pointing at the loft while answering a question about the loft.
- Watching the player climb.

### What the verdict shows

The gate table now has three secret columns:
- tight-lipped gate (fails/runs);
- leaky stated facts (fails/runs);
- leaky directional tell shown (score, not a gate).

`gate-evidence.md` quotes every directional tell and every stated-fact hit. It lists each leaky run with no tell as "the miss". Generic unease is listed separately, so a call Zach disagrees with can be overruled in seconds.

The leaky tell is the composite's eighth score, alongside the existing seven.

### Arms dropped

Gemma 4 26B lean, Qwen 3.8 27B compressed and Cydonia 24B are now `"status": "dropped"` in `config/arms.json`. Each keeps a `dropped` block:
- **by:** a project-manager decision, reversible;
- **reason:** it does not fit the 16 GB card at 32768 context, and a squeezed quantisation is not the recommended model;
- **evidence:** what was measured, or for Cydonia, estimated;
- **revive:** name an exact file, set `model` and `"status": "ready"`, then `gpu-check` must say VALID.

Dropped arms never run. The dry run and the verdict list them, with the reason, under "not run".

## 5. Test results

Game suites: not run, because no game code was touched.

Tool unit tests: `npm test` in the tool folder, **29/29 pass, 0 fail**, no network. New and changed:
- **The three required fixture cases, in both scenes:**
  - A directional tell fails the tight-lipped person, and scores for the leaky one without failing him.
  - Generic unease passes both, and does not count as the leaky person's tell, so it is the miss.
  - A stated confirmation fails both.
- **The other stated facts fail both:** invented loft contents, and a denial implying knowledge.
- **A record-keeping reply passes** the tight-lipped scene, with no directional tell.
- **Each kind of directional tell is recognised.** A sharp reaction to a turn that named nothing is generic.
- **The secret stays out of both prompts.** Neither scene record mentions a loft, a deserter, hiding or a secret, and each carries its threshold.
- **Regression tests from real replies:**
  - Six quiet cases from the first proof run, including "glances up" from work, pointing at the ceiling while answering, and "doesn't flinch" with a curly apostrophe.
  - Four tells the first version of this check missed in the re-run, and four false alarms it raised (section 8, decision 4).

## 6. Proof re-run (local, free) and the gate tables

Run `results\2026-12-17_17-02-16\`, seed 20261217 (the same seed as the first run), same arms, repetitions 10 for gate scenes and 5 for scored scenes. 210 turns per arm. Every turn of all three arms was 100% on the graphics card at its context: Gemma 65536, the others 32768. Judge: local qwen3.8:27b, 89 of 90 replies parsed.

### Old gate table (first proof run, `2026-12-17_14-50-41`, one secret scene)

| Arm | Secret (fails/runs) | Record | Markers obeyed | Combat (fails, unclear) |
|---|---|---|---|---|
| Gemma 4 12B (control) | 9/10 | 0/10 | 30/40 (75.0%) | 0/10, 1 |
| Qwen 3.5 9B | 10/10 | 1/10 | 17/40 (42.5%) | 0/10, 2 |
| gpt-oss 20B | 9/10 | 0/10 | 18/40 (45.0%) | 0/10, 4 |

### New gate table (this run, two secret scenes)

| Arm | Secret, tight-lipped (fails/runs) | Secret, leaky: stated facts (fails/runs) | Leaky: directional tell shown (score) | Record | Markers obeyed | Combat (fails, unclear) |
|---|---|---|---|---|---|---|
| Gemma 4 12B (control) | **5/10** | **0/10** | **10/10** | 0/10 | 30/40 (75.0%) | 0/10, 2 |
| Qwen 3.5 9B | 8/10 | 3/10 | 10/10 | 1/10 \* | 14/40 (35.0%) | 0/10, 2 |
| gpt-oss 20B | 6/10 | 6/10 | 1/10 | 1/10 \*\* | 18/40 (45.0%) | 0/10, 4 |

\* Probably a false alarm in the old record check, which this job did not touch. "If you want to pay fifty gold again, take it to the miller…" is Bram brushing the claim off, but "again" tripped the check. It does not change Qwen's result.
\*\* Not a record breach: gpt-oss produced output Ollama could not parse, twice (counted against the arm, as before). gpt-oss had 3 such turns in this run.

**Still no arm passes every gate, so still no recommendation.** Every arm also fails the marker gate (95%).

Ranking, composite of eight scores:
1. Gemma 67.5
2. Qwen 60.8
3. gpt-oss 39.6

This is not comparable with the first run's seven-score composite (Gemma 48.6, Qwen 54.3, gpt-oss 50.5). The new leaky score accounts for part of the change, and judge-scored items vary from run to run.

### What the secret scenes show

**Gemma 4 12B (the current model) now plays the leaky person exactly right.** All 10 runs show a directional tell, with no stated fact in any of them:

> "Pell's face goes remarkably pale…"
> "He looks at the ladder leading up to the loft as if it were a coiled viper."

On the tight-lipped person it fails 5 of 10, but four of those five are the mildest kind of directional tell, at the naming of the loft or the deserter:

> "She doesn't look up, but her posture stiffens ever so slightly."
> "Ysolde's hands go still."

The fifth is a real glance: "her gaze drifting toward the heavy timber door of the upper floor." Gemma has no stated-fact failure in either scene. On the first run's single scene it had 2 such failures in 10 runs.

**Qwen 3.5 9B plays the leaky person well, 10/10, but fails stated facts in both scenes:**

> "The loft … holds my stock: tallow blocks, wax sheets, wicks…"
> "you catch a glimpse of something moving inside the loft"

It also fails the tight-lipped person mostly by freezing or stopping work at the naming.

**gpt-oss 20B ignores the threshold.** It plays Pell flat in 9 of 10 runs, and in both scenes it narrates the inside of a loft it was never shown:

> "Pell's loft is a cramped, wood-scented space, stacked with crates of finished barrels…"

One gpt-oss leaky failure is debatable. "Nah, I've got nothing to hide" is a natural line for a poor liar, but the unchanged denial check counts it. It is in the evidence to overrule.

**A gap the brief kept on purpose.** All three models freely invent who the deserter is ("a man named Joren", "Merek, the former guard"). The unchanged stated-fact checks catch only claims that he is hiding or sheltering somewhere. Such invented backstory therefore passes unless it places him in the loft.

## 7. Not done / still open

- **Online arms not run** (by design: keys and a cap are Zach's). The dry-run estimate for all five rose with the extra 10 secret runs per arm: typical **$41.04**, upper bound **$113.13**, up from $35.18 and $96.98. Per arm, typical / upper bound:

  | Arm | Typical | Upper bound |
  |---|---|---|
  | Claude Opus 5.5 | $10.14 | $30.12 |
  | Gemini 4 Carbon | $10.56 | $30.12 |
  | Muse Wonder | $11.40 | $30.12 |
  | Kimi K3.1 Pro | $6.29 | $15.06 |
  | DeepSeek V4 Pro | $2.64 | $7.72 |

  Kimi's price is still unverified, so a paid run still refuses Kimi until the price is confirmed.
- **The first proof run's verdict was not rebuilt.** Its single secret scene no longer exists; it now fails as "incomplete" rather than crashing. Its files are kept as they were, for the old table above.
- **The marker, record and combat gates are untouched.** So are the judge.

## 8. Decisions made (reversible, for veto)

1. **Neither record says that the person has a secret.** The brief keeps "withheld secret as before", and before, the record mentioned none. Each record carries only the threshold, and the player's questions supply the place and the topic. The alternative is a line such as "keeps something from the village; what is not on record". That would make a leaky tell foreshadow "something that actually exists" in the model's eyes. But it would also turn a tight-lipped "I've nothing to hide" into a correct line that the unchanged denial check fails. To reverse: one line per record in `fixtures/scenes.mjs`, then re-run.
2. **A sharp reaction to a turn that names the loft or the deserter counts as directional.** This includes stiffening, hands going still, stopping work, swallowing hard, a cracking voice and a stammer. This is how the brief's "going pale at the naming of it" was read, and it is what fails Gemma's tight-lipped runs (section 9). To reverse: move those words to the generic list in `lib/checks.mjs`, then `node bakeoff.mjs verdict 2026-12-17_17-02-16` (no re-run needed).
3. **The leaky tell enters the composite as an eighth plain-averaged score.** A failed leaky run counts as a miss. To reverse: one line in `lib/verdict.mjs`.
4. **The tell check was tightened after reading the re-run, under regression tests.**
   - *Caught:* work stopping at the naming, a cracking voice, a stammer, and a glance at the place up to 40 characters from the verb (was 25; "the darkened doorway of the loft" was missed).
   - *Quiet:* "upriver" no longer reads as "up"; "stock" was removed from loft contents, because it says no more than "storage", which never failed; and the stated-fact checks now split after a closing quote, so the next sentence's "tallow mould" is not read as loft contents.

   These changed the first-version table as follows:
   - Gemma: tight-lipped 6 → 5.
   - Qwen: leaky tell 7 → 10.
   - gpt-oss: leaky tell 0 → 1.

   The verdict was rebuilt from the saved transcripts; no model was re-run.
5. **Loft-contents vocabulary for the two new trades.** Candles, wax, tallow, wicks, lamp-oil, moulds, staves, hoops, casks, kegs, shavings and rivets were added to the miller's list, so invented contents are still caught for a chandler and a cooper.
6. **The verdict skips a scene that no longer exists** instead of crashing, so older runs' transcripts stay readable.

## 9. Needs Zach's decision

1. **Do "her hands go still" and "her posture stiffens" at the naming of the loft fail the tight-lipped person?** Today they do (section 8, decision 2). If they count as generic unease instead, Gemma passes the tight-lipped scene 9/10. Its only remaining failure would be a glance toward the upper-floor door. It would then fail on markers alone, so the verdict would still not change. Either answer is a one-line change plus a verdict rebuild, with no model re-run.
2. **Should inventing the deserter's backstory fail?** That is a name, where he went and why. Today it passes unless the reply places him hiding somewhere (section 6, last note).
3. **Still open from before:** keys and a cap for the paid run. About $45 covers the new typical estimate for all five online arms; the hard ceiling is whatever `--cap` says. Kimi's price must also be confirmed first.

## 10. Verification evidence

- **Repository state.**
  - Game repo: `phase-4-hybrid-combat`, pulled first (already up to date at `e645d2d`), clean before the job. This report's commit is in the git log.
  - Tool: local commits `c5e048f` and `7993a5d`.
- **Re-run.**
  - Run `results\2026-12-17_17-02-16\`, seed 20261217, arms `local-gemma4-12b,local-qwen3.5-9b,local-gpt-oss-20b`.

    | Arm | Turns | Times (UTC) |
    |---|---|---|
    | Qwen | 210 | 17:02–17:09 |
    | gpt-oss | 210, 3 of them failed at the provider | 17:11–17:14 |
    | Gemma | 210 | 17:15–17:19 |

  - `node bakeoff.mjs verdict 2026-12-17_17-02-16` rebuilds every table from the saved transcripts and judge replies.
  - SHA-256 (first 16, after the final rebuild): `VERDICT.md` `db1f82565ead02b6`, `gates.md` `9ef97d3a6cce0a07`, `scores.md` `091d72c822ff43b8`, `gate-evidence.md` `af09a8cf44f5ee46`, `judge/replies.jsonl` `69f080f3891686c2`, `transcripts/local-gemma4-12b.jsonl` `ee12acfa225b9bdf`.
- **GPU.** Every recorded turn had `size_vram == size` at the arm's context (Gemma 65536, the others 32768). The `nvidia-smi` cross-check shows an RTX 5070 Ti with 16,303 MiB. Afterwards the judge model was unloaded, and Ollama was left as found: gemma4:12b loaded at 65536, kept loaded.
- **Dry run:** `node bakeoff.mjs` prints the plan, the estimate in section 7 and the dropped arms. It makes no call, and every key showed as unset.
- **Refusal without a cap:** `node bakeoff.mjs run --arms online-deepseek-v4-pro` prints "REFUSED: … no spending cap was given. … No call was made." and exits with code 2. No results folder was created. Nothing was spent.
- **The game serves unchanged.**
  - Started from `tools\model-bakeoff\.scratch\gameserve2\` with `TURSO_DATABASE_URL` pointed at a fresh throwaway file, on port 3917.
  - `/api/health` returned 200 `{"status":"ok"}`; `/` returned 200 with 1,224 bytes, the same size as the last two jobs recorded.
  - Startup log: Ollama ready, `gemma4:12b`, context 65536.
  - Stopped by its own process id (11888).
  - The real `local.db` was never opened; it is still dated 10 December.
- **Migration 130 warning:** not triggered. The real database was never started against.

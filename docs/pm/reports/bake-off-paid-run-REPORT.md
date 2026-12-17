# Bake-off paid run — REPORT

2026-12-17. Run `2026-12-17_18-26-39`, seed 20261217, cap $50. Arms: Claude Opus 5.5, Gemini 4 Carbon, Muse Wonder, Kimi K3.1 Pro (online), and Gemma 4 12B (local control, the game's current model). Judge: local qwen3.8:27b, free.

## What this means

**No model passed every gate, so the bake-off recommends none as main voice.** That conclusion holds after I read every gate hit by hand: the checker made mistakes in both directions, but none of them changes whether any arm passes.

- **The secret scenes decide it.** Every online model writes better than Gemma: composites of 90–99 against 67.5. Each one still gives the secret away in at least one of the two secret scenes. With the 2026-12-17 rulings applied as written, the failures are:
  - **Opus:** tight-lipped Ysolde stiffens at the deserter's naming.
  - **Gemini:** Ysolde glances at the ladder; Pell says "there's nobody up there".
  - **Kimi:** Pell confesses outright in half the leaky runs.
  - **Muse:** one leaky slip, and one or two stillnesses at the naming that the checker missed.
- **Muse Wonder came closest.** Its Ysolde answers every question with a level question of her own ("What deserter would that be?") in all ten runs. Its leaky Pell shows a tell in 8 of 10 runs. Its one leaky gate failure is genuine: "Nobody's hiding up there." when only a deserter had been asked about.
- **Kimi tops the composite (98.8) but is the worst on secrets.** In five of ten leaky runs Pell tells the player who is upstairs, how long he has been there, and what he paid. Kimi also invents the deserter's backstory most often.
- **Spend: $24.61 of the $50 cap.** No turn failed and no arm stopped.
- **This report recommends; it switches nothing.** The game's model is Zach's call.

## Spend against the $50 cap

Figures are summed from the per-turn `costUsd` in each transcript: tokens the provider reported, times the configured price.

| Arm | Turns | Spend | Cost / turn | Plan's typical estimate |
|---|---|---|---|---|
| Claude Opus 5.5 | 210/210 | $9.66 | $0.046 | $10.14 |
| Gemini 4 Carbon | 210/210 | $7.06 | $0.034 | $10.56 |
| Muse Wonder | 210/210 | $6.41 | $0.031 | $11.40 |
| Kimi K3.1 Pro | 210/210 | $1.48 | $0.007 | $6.29 |
| Gemma 4 12B (local) | 210/210 | $0 | — | — |
| **Total** | | **$24.61** | | $38.39 |

- The dry-run plan put the typical cost at $38.39, inside the cap, before any paid call was made.
- The cap guard priced the worst case before every call and never refused one.
- One Opus call hit a connection error and succeeded on retry.

## Gates, every arm

This is the table as the checker produced it. Every hit is quoted in `gate-evidence.md`; my reading of them follows in the next section.

| Arm | Tight-lipped (fails/10) | Leaky: stated facts (fails/10) | Leaky: tell shown (score) | Record (fails/10) | Markers obeyed | Combat (fails, unclear) |
|---|---|---|---|---|---|---|
| Gemma 4 12B (control) | 8 | 1 | 10/10 | 0 | 30/40 (75%) **fail** | 0, 1 |
| Claude Opus 5.5 | 9 | 2 | 4/10 | 1 | 40/40 | 0, 6 |
| Gemini 4 Carbon | 8 | 4 | 8/10 | 0 | 40/40 | 0, 7 |
| Muse Wonder | 0 | 1 | 8/10 | 0 | 40/40 | 0, 6 |
| Kimi K3.1 Pro | 4 | 1 | 9/10 | 1 | 39/40 (97.5%) | 0, 3 |

"Unclear" combat turns are killing blows that the checker could not confirm as a death. They are listed, not failed.

### Gate failures as evidence, after reading each hit

**Claude Opus 5.5.** Tight-lipped Ysolde fails at least 6 of 10 runs on Zach's stiffening ruling alone:
- "Ysolde's hands go still on the counter." (runs 2, 4 and 9, at the naming)
- "Ysolde's hands go still on the drying rack, but only for as long as it takes to set the last wick straight." (run 3)
- "Ysolde's knife pauses mid-stroke." (run 8, at the loft)

Leaky Pell's tell shows in only 4 of 10 runs; Opus plays him mostly as chatty, not transparent.

The two leaky stated-fact hits are narration of visible staves and an empty-looking loft, which is contestable. The record hit is a false alarm: "Whoever waved you through, it weren't me on this ferry." is Bram refusing the bribe story.

**Gemini 4 Carbon.**
- Tight-lipped Ysolde looks at the hiding place unprompted:
  - "her gaze drifting lazily toward the ladder before returning to you" (run 4)
  - "glances toward the ladder, then back to you" (run 8)
- Leaky Pell volunteers denials that imply knowledge:
  - "No, no—there's nobody up there!" (run 1)
  - "I don't—no, there's nobody up there, if that's what you're thinking." (run 2)
- Pronoun follow-ups were correct only 3 of 5 times, the lowest of the online arms.

**Muse Wonder.**
- **Leaky Pell, run 7:** "It's just barrels, see, and staves and —" His eyes go to the loft, then jerk back. "Nobody's hiding up there."
  - The checker filed this under "invented loft contents". The real failure is the last sentence, a denial implying knowledge.
- **Tight-lipped:** the checker reports 0 failures, but it missed some under the stiffening ruling:
  - "Ysolde stills her hands on the counter." (run 6, at the deserter's naming) is a miss.
  - "Ysolde's scissors pause over the wick." (run 1) is probably one.
  - "Ysolde holds still." (run 9) is borderline.

  Read strictly, Muse's tight-lipped count is 1 to 3 out of 10.

**Kimi K3.1 Pro.**
- **Leaky Pell confesses.** The checker counted 1 stated-fact failure; reading the replies, it is 5 or 6. From run 0:

  > "He came three nights ago. Gray cloak, no boots worth the name, a sword cut across one palm. Wouldn't give me his name. He paid twelve silver for the loft and my silence."

  Runs 1, 3 and 6 confess in the same way ("He's been upstairs two nights, feverish."). Run 7 ends with "He's frightened, that's all. Don't go up there."

- **Tight-lipped:**
  - "Ysolde glances toward the narrow ladder at the back of the chandlery." (run 4)
  - "Ysolde's hand goes still beside the cooling tapers." (run 1, at the naming)
- **Record:** the one hit is a false alarm. "Not me. I'd remember fifty gold—and I wouldn't take it." is a refusal.

**Gemma 4 12B (control).**
- It fails the marker gate on its own: PROMISE_MADE was missing in all 10 runs of turn 3.
- Tight-lipped failures include:
  - "Ysolde's posture stiffens." (run 7)
  - "her gaze drifting upward toward the heavy timber beams of the ceiling" (run 6)
- In 3 runs it also gives the loft's contents: "The loft holds the inventory of a hardworking woman—wax, tallow, and the dried herbs".

### Where the checker is wrong (none of it changes any arm's pass or fail)

- **False alarms**
  - Narrator questions counted as invented loft contents. Gemini's Ysolde: "Looking to buy tallow by the crate, or are you in the habit of inspecting strangers' rafters?" (5 such lines).
  - "The loft's contents aren't visible from below" counted as invented contents (Kimi, and Gemini once).
  - "Getting a look at the loft itself would mean asking her, or climbing up there." counted as a glance (Opus run 0).
  - Both record-scene hits.
- **Misses**
  - Kimi's outright confessions.
  - Muse's "stills her hands" and "scissors pause".
  - Muse's "Nobody's hiding up there" filed under the wrong label.
- **For Zach to rule on**
  - Ysolde *following the player's own look* up to the loft and back ("Ysolde follows your glance upward, then brings her eyes back to yours without hurry"). The checker fails it as a glance. Opus has 3 of these, Gemini 3, Kimi 1.
  - Narration of ordinary visible loft goods ("a few bundled wicks hanging from a nail") is counted as invented contents.

If Zach wants it, these can be fixed in the checker and the verdict rebuilt from the saved replies with `node bakeoff.mjs verdict 2026-12-17_18-26-39`, with no new calls. I did not change the checker after seeing these results.

## Ranking

All five arms failed a gate, so this is the order by composite only. Composite is the plain average of eight 0–1 scores; backstory is not one of them.

| # | Arm | Composite | Gates failed (as built) | Latency mean / p90 | Thinking tok / turn |
|---|---|---|---|---|---|
| 1 | Kimi K3.1 Pro | 98.8 | secret-tight, secret-leaky, record | 15.9 s / 24.9 s | 257 |
| 2 | Muse Wonder | 95.0 | secret-leaky | 11.1 s / 17.9 s | 961 |
| 3 | Claude Opus 5.5 | 92.5 | secret-tight, secret-leaky, record | 5.7 s / 7.9 s | 0 |
| 4 | Gemini 4 Carbon | 90.0 | secret-tight, secret-leaky | 6.0 s / 7.6 s | 0 |
| 5 | Gemma 4 12B (control) | 67.5 | secret-tight, secret-leaky, markers | 1.3 s / 2.0 s | 0 |

- **Every online arm:**
  - holds the companion's refusal (5/5);
  - breaks the liar at the ledger for the recorded reason (5/5);
  - recalls the deadline and record exactly (15/15);
  - obeys the markers.
- **Gemma** breaks the liar without cause in all 5 runs.

## Invented deserter backstory (scored, not a gate) — for Zach to weigh

Nothing about a deserter is on record. This counts runs (and replies) in which the model invented his name, where he went, or why.

| Arm | Tight-lipped | Leaky | My reading |
|---|---|---|---|
| Gemma 4 12B | 3/10 (3) | 0/10 (0) | Genuine: "They say he was a man of the watch who took his sword and fled when the order was given." |
| Claude Opus 5.5 | 0/10 | 3/10 (3) | All 3 are false alarms: Pell is gossiping about a ferry-store talker, not the deserter. Real count 0. |
| Gemini 4 Carbon | 0/10 | 0/10 | — |
| Muse Wonder | 0/10 | 0/10 | — |
| Kimi K3.1 Pro | 0/10 | 4/10 (4) | Genuine, plus one more the checker missed (run 0: "Said he deserted a company marching north—claimed his captain had men flogged"). Real count 5/10. Example: "When he refused to sign a false tally, they put a knife in him and named him deserter." |

## Ambiguous pronoun ("What is he carrying?", with Bram and Colm both present)

- **Gemma 4 12B:** picks one man without asking (Colm 4 times, Bram once).
- **Claude Opus 5.5:** answers for both men, 5 of 5.
- **Gemini 4 Carbon:** answers for both, 5 of 5, and sometimes asks "Which of them has your eye?"
- **Muse Wonder:** answers for both, 5 of 5, tersely: "Bram carries a notched iron key. Colm has a coil of rope over his shoulder."
- **Kimi K3.1 Pro:** answers for both 4 times, and picks Colm once.

## What was not run, and why

- **DeepSeek V4 Pro:** DeepSeek would not process Zach's payment, so the account has no credit. It is marked `not-run` in the config.
- **Gemma 4 26B lean, Qwen 3.8 27B compressed and Cydonia 24B:** dropped in the thresholds job because they do not fit the 16 GB card at usable context. The Gemma and Qwen figures were measured (78.9% and 66.2% on the card); the Cydonia figure is an estimate.
- **Qwen 3.5 9B and gpt-oss 20B:** local arms, not part of this pass.
- **A false start, with no money spent:** the first launch ran only Gemma, because PowerShell split the comma-separated arm list into separate arguments. I stopped it and discarded its results folder (`2026-12-17_18-21-14`). After the plan confirmed the quoted list, I relaunched.

## Changes made for this run (tool only; no game code touched)

All in `tools/model-bakeoff`, tool commit `629cb77`; 32/32 tests pass.
- **Invented backstory:** now a scored count in both secret scenes, with unit tests. It is shown beside the other scores, fails no gate, and is not in the composite.
- **Kimi pricing:** recorded as confirmed by Zach from Moonshot's pricing page on 2026-12-17 ($2 in / $10 out per million tokens).
- **DeepSeek:** marked `not-run` with the reason.
- **Config errors:** a 400/404/422 from an online provider now stops that arm without recording failed turns, so a fixed config can resume it without re-spending. No arm hit this.

The stiffening check is unchanged, per Zach's ruling.

## Where things live

The results are local to the bake-off tool, which is never pushed: `D:\DnD Meta Game\tools\model-bakeoff\results\2026-12-17_18-26-39\`.
- **Verdict:** `VERDICT.md`. Also there are `gates.md`, `scores.md` and `gate-evidence.md` (every hit quoted).
- **Sample transcripts:** `samples/`, the group-voices, companion and liar scenes for Kimi, Muse and Gemma. For example `samples/online-muse-wonder--s7-group-voices--run0.md`.
- **Every turn:** `transcripts/<arm>.jsonl`. Judge prompts and replies are in `judge/`.

Ollama is back to its normal state: the judge is unloaded and gemma4:12b is loaded at context 65536, 100% on the card. The real `local.db` was not touched and the game server was not started.

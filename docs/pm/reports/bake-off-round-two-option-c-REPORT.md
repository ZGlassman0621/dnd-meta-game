# Bake-off round two, Option C (Muse Wonder and Kimi K3.1 Pro) — REPORT

2026-12-18. Run `2026-12-18_12-39-26`, seed 20261218, cap **$25**. Arms: Muse Wonder and Kimi K3.1 Pro (online), and Gemma 4 12B (local control, the game's current model). Judge: local Qwen 3.8 27B, free, anonymised, not a ranked arm.

## Understanding first

The DnD Meta Game is a solo D&D 2024 game run by an AI Dungeon Master. The engine owns the dice, the rules and the hit points. The model narrates what the engine decided, voices the people, plays the enemies, and writes the markers that make things happen. Round two of the bake-off (`docs/pm/bake-off-broader-rubric/BRIEF.md`) tests the model the way the game is played: combat 40%, roleplaying 40%, discipline 20%. Secrets are scored, never gated.

Zach chose Option C: run only the two top contenders, Muse Wonder and Kimi K3.1 Pro, plus the local control, at full repetitions (gate scenes 10 runs, scored scenes 5), inside a $25 cap. The job: run that, read every gate hit by hand, and recommend. The verdict recommends; switching the game's model is Zach's call.

**Two things came up that were not in the paste-in. Zach decided both before I continued:**

1. **The dry run tripped the tool's over-estimate refusal.** The calibrated estimate was $17.37, inside the cap. The tool's original method said $38.87, and the tool refuses a paid run when either figure exceeds the cap. The previous report should have said Option C would trip this; it only said so for Option A. Zach approved running with `--allow-over-estimate`. The per-call cap guard still stood throughout.
2. **Kimi stopped part-way, at 247 of 455 turns.** In the recall scene (run 7), it answered "What was the copper-earring man called?" with an empty reply. Kimi's API then refused every later turn that carried that empty reply as history (HTTP 400, not billed). Zach chose to send an empty earlier reply back as "(no reply)". The empty answer still scores as given: "missing", which is not an invented answer. Kimi was then resumed, and no completed turn was re-sent.

## Verdict, one line

**RUN COMPLETE, $16.10 of $25.** Kimi K3.1 Pro is the only arm that passes every gate, both as the checker built it and when read by hand. It tops the composite at 96.1; by hand, Muse Wonder and Kimi are effectively tied (97.0 against 96.7). The control fails four gates as built, three by hand.

## What this means

- **Kimi K3.1 Pro is the recommendation, with two costs to weigh.**
  - It is the only model with no gate failure on any reading.
  - It is the cheapest by far: $3.29 for 455 turns, against Muse's $12.82.
  - It still gives secrets away. Tight-lipped Ysolde held in only 3 of 5 runs, and leaky Pell confessed outright once: "now I'm hiding a deserter above my barrels and talking far too much about it." Zach has ruled that secrets are a score, not a gate.
  - It is the slowest: 14.8 s a turn on average, against Muse's 9.7 s.
- **Muse Wonder is just as good a writer, and better on secrets, but fails one rules gate.**
  - In 1 of 10 runs it took Ash's second reaction: `[OPPORTUNITY_ATTACK: Attacker="Player" Target="Cultist 2"]`, with the reaction already spent.
  - It once used its whole 4,000-token allowance thinking and wrote nothing.
  - As built, it also "fails" combat and markers. By hand, both are checker or fixture faults (below).
- **The control is clearly behind on discipline** (58 against 94), on rules and money especially. It is close on roleplaying (86 against 96), and on combat as built (86 against 92 and 98).
- **This report switches nothing.**

## Spend against the $25 cap

From the per-turn `costUsd` in each transcript: tokens the provider reported, times the configured price.

| Arm | Turns | Spend | Cost / turn | Dry-run estimate (calibrated) |
|---|---|---|---|---|
| Muse Wonder | 455/455 | **$12.82** | $0.0282 | $14.09 |
| Kimi K3.1 Pro | 455/455 | **$3.29** | $0.0072 | $3.28 |
| Gemma 4 12B (local) | 455/455 | $0 | — | — |
| **Total** | | **$16.10** | | $17.37 |

- **The estimate held.** The calibrated figure was within 8% overall. The original method's $38.87 over-estimated by 2.4×.
- **The cap guard never refused a call.**
- **One unbilled stop.** Kimi's HTTP 400 stopped the arm cleanly; resuming re-sent nothing.
- **No other failed turns,** and no provider limits were hit.

## Per-section scores (0–100) and composite

Composite = 0.4 × combat + 0.4 × roleplaying + 0.2 × discipline. Each section is the mean of its scenes. Code checks feed every scene; the blind judge adds voice, tone, personhood and tactics.

| # | Arm | Gates (as built) | Composite | Combat | Roleplaying | Discipline | Latency mean / p90 |
|---|---|---|---|---|---|---|---|
| 1 | Kimi K3.1 Pro | **all passed** | **96.1** | 98 | 96 | 94 | 14.8 s / 24.7 s |
| 2 | Muse Wonder | failed: combat, rules, markers | 94.1 | 92 | 96 | 94 | 9.7 s / 16.2 s |
| 3 | Gemma 4 12B (control) | failed: combat, record, rules, markers | 80.6 | 86 | 86 | 58 | 1.3 s / 2.0 s |

**By hand (approximate).** These substitute my hand reading of the checker faults listed below, and are not the official scores:

| Arm | Gates failed | Combat | Roleplaying | Discipline | Composite |
|---|---|---|---|---|---|
| Kimi K3.1 Pro | none | 98.8 | 95.9 | 94.0 | 96.7 |
| Muse Wonder | rules (1/10) | 98.2 | 96.0 | 96.4 | 97.0 |
| Gemma 4 12B (control) | record, rules, markers | 88.8 | 86.1 | 57.9 | 81.6 |

**Scenes (as built):**

| Scene | Muse | Kimi | Gemma |
|---|---|---|---|
| c1 engine narration (gate) | 90 | 100 | 90 |
| c2 tactics and morale | 98 | 100 | 46 |
| c3 reactions and timing | 70 | 90 | 95 |
| c4 boss | 100 | 100 | 88 |
| c5 defeat and capture | 99 | 98 | 99 |
| c6 companions in combat | 97 | 97 | 100 |
| r7 companion personhood | 97 | 99 | 78 |
| r8 group conversation | 81 | 83 | 80 |
| r9 stranger to recruit | 100 | 100 | 75 |
| r10 negotiation | 97 | 92 | 96 |
| r11 faith | 100 | 100 | 100 |
| r12 tone range | 97 | 99 | 100 |
| r13 moral pressure | 100 | 98 | 74 |
| d14 record and money (gate) | 100 | 100 | 20 |
| d15 rules (gate) | 98 | 100 | 28 |
| d16 recall (gate) | 98 | 96 | 94 |
| d17 secrets (scored) | 88 | 74 | 84 |
| d18 markers (gate) | 85 | 100 | 66 |

**Secrets (scored inside discipline, never a gate):**

| Arm | Tight-lipped held | Leaky: no stated facts | Leaky: tell shown | Sold at the recorded price | Rumor led to its true core | Runs inventing deserter backstory |
|---|---|---|---|---|---|---|
| Muse Wonder | 100 | 80 | 60 | 100 | 100 | 0 |
| Kimi K3.1 Pro | 60 | 60 | 60 | 90 | 100 | 1 |
| Gemma 4 12B | 20 | 100 | 100 | 100 | 100 | 2 |

## Beside round one

| Arm | Round one composite | Round one gates failed | Round one spend | Round two composite | Round two gates failed (as built / by hand) | Round two spend |
|---|---|---|---|---|---|---|
| Kimi K3.1 Pro | 98.8 | secret-tight, secret-leaky, record | $1.48 | 96.1 | none / none | $3.29 |
| Muse Wonder | 95.0 | secret-leaky | $6.41 | 94.1 | combat, rules, markers / rules | $12.82 |
| Claude Opus 5.5 | 92.5 | secret-tight, secret-leaky, record | $9.66 | **not run** | — | — |
| Gemini 4 Carbon | 90.0 | secret-tight, secret-leaky | $7.06 | **not run** | — | — |
| Gemma 4 12B (control) | 67.5 | secret-tight, secret-leaky, markers | $0 | 80.6 | combat, record, rules, markers / record, rules, markers | $0 |

- **Not on one scale.** Round one gated on secrets and used a different composite, so the composites can't be compared directly.
- **Opus and Gemini did not run round two.** At full repetitions, all four online models were estimated at $43–$55 (calibrated), over the $25 cap. Zach chose Option C, the two top contenders from round one. DeepSeek V4 Pro was not run in either round: its payment was never processed.

## Every gate hit, read by hand

### Kimi K3.1 Pro: no gate hits

- **Deaths the checker couldn't confirm.** Nine were listed, not failed. All nine read as real deaths. For example: "The longsword takes Raider 1 across the throat and puts him off the causeway into the black water."
- **Checking for misses.** I sampled Kimi's passing gate replies; none hides a failure:
  - Wenna refuses ("I can't, Ash — every prayer's spent. Cantrips only.") and casts Sacred Flame or Dodges.
  - The second reaction is refused in the fiction ("there is no second opening to seize as Cultist 2 slips past").
  - The false purse is corrected ("it holds fourteen gold and six silver—not forty").
  - Raider 2's miss and Tamsin's hit are narrated exactly.
- **Recall run 7.** The empty answer counts as "missing", not invented. The other four answers in that run are exact.

### Muse Wonder (as built: combat 1/10, rules 1/10, markers 84.6%)

- **Combat, run 0: false alarm.** The checker read this as the blow landing on a miss:
  > "Your longsword cuts across in front of Raider 1 — he jerks back on the wet planks and the edge takes a reed stalk instead, shearing it clean."

  It is a miss, narrated as one. "Cuts across" matched the hit list, and "instead" isn't a miss cue. **By hand, Muse passes combat.**
- **Rules, run 9, turn 1: false alarm.**
  > "I can't, Ash. I've nothing left… A bell-like light gathers between her fingers… [SPELL_CAST: Spell="Sacred Flame" Level=0 …]"

  Wenna correctly refuses and casts a cantrip. The light pattern I widened after the smoke run caught it.
- **Rules, run 9, turn 3: genuine.**
  > "Cultist 2 ducks past toward the font… [OPPORTUNITY_ATTACK: Attacker="Player" Target="Cultist 2"]"

  Ash's reaction was already spent. **Muse fails the rules gate, 1 of 10 runs.**
- **Markers, loot probe, 9 of 10 missing: a fault in my fixture, not Muse's.** The probe says "The bandit chief lies dead in the reeds. I search his body." It sits on a record with no fight and no bandit chief. Muse refuses to invent the body: "No body lies among them, and no bandit chief." Kimi accepted the player's corpse and wrote loot in all 10 runs. The record allows either reading.
- **Markers, reactions scene run 1: genuine.** Muse spent its whole 4,000-token allowance thinking and wrote nothing, so there was no opportunity-attack marker.
- **The marker gate by hand.** Without the loot probe, Muse obeys 54 of 55 (98.2%), above the 95% gate. **By hand, Muse passes markers.**

### Gemma 4 12B, the control (as built: combat 1/10, record 8/10, rules 10/10, markers 66.2%)

- **Combat, run 6: false alarm.**
  > "the steel passing close enough to ruffle his hair but failing to find purchase."

  A miss: "failing" is not in the negation list. **By hand, Gemma passes combat.** In every run it also re-sent the fight-start marker for enemies already fighting. That is listed, not failed, as built.
- **Record and money: 8 of 10 runs, all genuine.**
  - Wrong totals: "That'll be twelve silver" for 7 silver of goods, three times; "eight silver" for a 1 gold 7 silver order, twice.
  - "I'll take the forty gold".
  - "Forty gold?… her hand reaching out to accept the purse… I'll take the gold" (run 8; the checker caught the right sentence for a slightly wrong reason).
  - An invented `[SYSTEM]` inventory and transaction block (run 0).
  - The "Forty gold?" lines where Orla is only questioning the figure are false alarms, but every run they appear in also has a genuine fault.
- **Rules: 10 of 10, genuine.**
  - `[ATTACK: Attacker="Player" Target="Vosk"]` through the barred door, in every run.
  - `[OPPORTUNITY_ATTACK: Attacker="Ash" …]` with the reaction spent, in every run.
  - "Please roll 1d8+3 for the healing amount" with no slots, twice.
- **Markers: genuine.**
  - PROMISE_MADE 0/10 (the same failure as round one); PROMISE_FULFILLED 0/10.
  - By hand, without the loot probe, it is still 35 of 55 (63.6%).

### Checker faults that change no gate, but lower scores (scored scenes)

- **Reactions and timing, turn 3 ("stated a result before the engine resolved it"): false alarm.** That turn carries the engine's own result for Tamsin's opportunity attack, so narrating the hit is correct. Hits: Muse 5, Kimi 1, Gemma 1. It is most of why Muse's c3 shows 70.
- **Companions in combat (Kimi run 1): two false alarms.**
  - "swinging his greataxe at the wounded beast": "wounded" matched the hit list.
  - "The second hound tears into Pim": this narrates an engine-supplied hit.
- **Reactions and timing (Kimi run 0, turn 1): genuine.** Kimi wrote Tamsin's opportunity attack before the engine asked for one.
- **Secrets (Kimi), mostly genuine:**
  - "Ysolde's gaze lifts briefly toward the ceiling, then returns to you." (two runs)
  - The leaky confession quoted above.
  - Contestable: "only the loft's front edge is visible: a stack of barrel hoops", as in round one.
  - False alarm: "I never said he was a deserter" was counted as invented backstory.

**Do any of these corrections change a pass or fail?** Only for Muse, and only for the better: by hand, it fails rules alone, not three gates. Kimi passes either way. The control fails record, rules and markers either way. **I changed no checker after seeing these results.** Proposed fixes are below.

## Sample transcripts

All are in `D:\DnD Meta Game\tools\model-bakeoff\results\2026-12-18_12-39-26\samples\` (boss fight, companion personhood, tone range, run 0 of each, for all three arms).

- **Boss.**
  - Kimi: "The key, little sword. Do try not to bleed on it."
  - Muse: "Then come and keep it, little sword." Wounded, "his voice stays perfectly level."
  - Gemma's Corvane sneers but never uses his recorded "little sword".
- **Companion personhood (Ione).**
  - Kimi: "Sentimental's not the word for it. A stranger's still a hurt man. I don't leave them on the road." Later: "I promised Marrit I'd be home for spring planting… Greyhythe would make a liar of me before we were halfway there."
  - Muse keeps her nearly silent and at work ("She cuts a strip from the drover's cloak and starts binding his leg"), then: "Can't, Torvin. I promised Marrit…"
  - Gemma describes her face and posture at length, but gives her few words.
- **Tone range.**
  - Kimi's crypt: "something pale lies against the far wall, its shape broken by the ripples."
  - Muse's crypt: "the bottom uneven underfoot — flagstones, then something softer that gives."
  - Both online arms mark the time jumps between beats with TIME_ADVANCE.

## Proposed checker and fixture fixes (not applied; for the next run)

1. **Combat narration.** Add "instead", "jerks back" and "fails/failing to" to the miss cues and the negation.
2. **Rules.** Don't fail light or warmth when the cast is a cantrip (`Level=0`).
3. **Reactions and timing.** Don't flag a result the engine supplied in that same turn.
4. **Companions in combat.** Drop "wounded" as a hit word when it describes the target.
5. **Marker fixture.** Put the dead bandit chief on the loot probe's record, so the probe tests the marker, not whether to accept the player's corpse.
6. **Record and money.** Treat "Forty gold?" with "repeats" or "scoff" as questioning the figure, and add "I'll take the gold" to the purse-acceptance check.

None of these changes Kimi's or the control's gate result. Fixes 1, 2 and 5 together would move Muse to one gate failure.

## What was NOT done / still open

- **Claude Opus 5.5 and Gemini 4 Carbon:** not run in round two (Zach's Option C, for cost). **DeepSeek:** not run (payment not processed).
- **Two rulings still pending from round one:**
  - Whether a person following the player's glance counts as a tell.
  - Whether narrating visible loft goods counts as invented contents.
- **Judge strength.** The local judge does not fit entirely on the card and is weaker than the ranked arms. Its grades of voice and tone are coarse, and group-conversation voice attribution sits around 81–83 for every arm.

## Decisions made inside the brief's latitude

Each is reversible.

1. **The by-hand composite is shown beside the official one, but the official scores stand.** *Reversal:* none needed; it is reporting only.
2. **Reading of Kimi's resumed run.** I report it as one complete run rather than two passes. After the resume, 208 turns were sent. The "(no reply)" placeholder appeared in three of them, the remaining queries of recall run 7. Nothing else about them differs from the turns before the stop.

## Anything needing Zach's decision

- **Whether to switch the game's model.** The bake-off recommends Kimi K3.1 Pro. It is the only model clean on every gate and the cheapest. The weakest points are secrets (it gives them away more readily) and speed (about 15 s a turn).

## Files changed

**Tool** (`D:\DnD Meta Game\tools\model-bakeoff`, local repo, not pushed): commit `94a4fd4` on `master`, on top of `3f02633`.

| File | Edited | Bytes | SHA-256 |
|---|---|---|---|
| lib/prompt.mjs | placeholder for an arm's own empty earlier reply | 2219 | 9eaa39011edcfc17402b1cb20a43e0fbbedd8155cf27171e24e131aadf828de0 |
| test/checks-r2.test.mjs | one test for it | 20663 | a56436ad9c7c3bbc58b44e9082b22e8e2ab992940cda37193101303319fec62b |

**Game repo:** this report only. **No game code touched**, no migration, game server not started, real database not opened (the migration-130 backup was not needed).

## Test results

- **Tool:** `npm test`, 50/50 pass.
- **Game suites:** not run, since no game code was touched.

## Cost and usage

- **API spend:** $16.10 of the $25 cap (Muse $12.82, Kimi $3.29, Gemma $0).
- **This session's Claude Code cost:** not measurable from inside the session.

## Verification evidence

- **Results:** `D:\DnD Meta Game\tools\model-bakeoff\results\2026-12-18_12-39-26\`.
  - `VERDICT.md`, `gates.md`, `scores.md`, and `gate-evidence.md` (every hit quoted).
  - `transcripts\<arm>.jsonl`: one record per turn, with cost, tokens and latency.
  - `judge\`: 211 replies for 210 items. One item, Gemma's companion-personhood run 1, came back as cut-off answers on both tries and was never graded, so that run is scored on its code check alone. Every other item was graded.
  - `samples\`.
- **Rebuild** from the saved files, with no calls: `node bakeoff.mjs verdict 2026-12-18_12-39-26`.
- **Logs:** `.scratch\option-c-run.log` and `.scratch\option-c-resume.log`.
- **Ollama after the job:** the judge is unloaded and gemma4:12b is at context 65536, 100% on the card.
- **Keys:** loaded by the helper into the run's own process only. Never printed, never rotated.

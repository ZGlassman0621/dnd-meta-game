# Bake-off round two (combat and roleplaying decide) — REPORT

2026-12-17/18. Brief: `docs/pm/bake-off-broader-rubric/BRIEF.md`. Cap set by Zach: **$25**.

## Understanding first

The DnD Meta Game is a solo D&D 2024 game in which an AI Dungeon Master runs the world. The game's engine owns the rules, the dice and the hit points. The model narrates what the engine decided, voices every person, plays the enemy side, and writes the structured markers that make things happen in the game. Round one tested the model's discipline on a narrow set (secrets, record, recall, markers) and no model passed every gate.

This job builds round two, weighted the way the game is actually played. Combat is 40%, roleplaying 40%, discipline 20%. Secrets become a score inside discipline and never eliminate an arm. The job then runs it on Claude Opus 5.5, Gemini 4 Carbon, Muse Wonder and Kimi K3.1 Pro, with local Gemma 4 12B as the control. Zach's instruction was to dry-run first, and if the typical estimate exceeds $25, to stop and report the estimate rather than trim the scenes or repetitions.

**Where the brief and reality part:** at the brief's own minimums (gate scenes 10 runs, scored scenes 5), round two is 455 turns per model, against round one's 210. That cannot be bought for $25 with these four models. The dry run says so, so I stopped there. This is the stop the paste-in asks for, not a guess.

## Verdict, one line

**STOPPED AT THE DRY RUN, as instructed.** The tool is built and green (49/49 tests). The paid run was not started: the typical estimate is **$54.98** (calibrated on round one's real usage) or **$84.44** (the tool's original method), against the $25 cap. **$0 spent.**

## The estimate

From `node bakeoff.mjs plan --arms "<the five arms>" --cap 25`. No call of any kind is made by the plan.

| Arm | Turns | Typical, original method | Typical, calibrated on round one | Upper bound (guard's worst case) |
|---|---|---|---|---|
| Claude Opus 5.5 | 455 | $22.33 | $21.68 | $81.88 |
| Gemini 4 Carbon | 455 | $23.24 | $15.93 | $65.93 |
| Muse Wonder | 455 | $25.06 | $14.09 | $65.93 |
| Kimi K3.1 Pro | 455 | $13.81 | $3.28 | $32.97 |
| Gemma 4 12B (local control) | 455 | $0 | $0 | $0 |
| **Total** | | **$84.44** | **$54.98** | $246.71 |

**What the two methods mean:**

- The **original method** assumes 450-token replies, each model's expected thinking, and half the input read from cache. In round one it over-estimated: $38.39 planned against $24.61 actually spent.
- The **calibrated method** uses each model's real round-one behaviour. That covers how the provider counts tokens (Anthropic counts 1.54× the tool's estimate), how much input was read from or written to cache, and its average output.
- **The two agree:** round one spent 0.64× its original estimate, and 0.64 × $84.44 ≈ $54, which matches the calibrated $54.98.
- **Replies could make it dearer.** Round two's scenes ask for longer narration than round one's short probes, so real output, and cost, could run higher than calibrated.

**A saving already built in, which is still not enough.** Round one placed Opus's cache marker after each scene's own record, so every change of scene re-wrote about 16,000 tokens of cache. That was 28% of Opus's input, and most of its cost. I moved the marker to sit after the shared game prompt, which is how the game itself caches. The text sent is unchanged. My projection, not a measurement, is that this brings Opus to about $9.67 and the four-arm total to about **$42.97**. That is still over $25.

## What it would take to run (Zach's decision)

Priced with the same calibrated method, including the Opus cache fix (projected):

| Option | Within the brief? | Calibrated estimate |
|---|---|---|
| A. All four arms as briefed, raise the cap | Yes | about $43 (the guard stops every call that could pass the cap) |
| B. Drop Gemini 4 Carbon (round one's lowest online composite) | Changes the arms | about $27 |
| C. Muse Wonder and Kimi K3.1 Pro only | Changes the arms | about $17 |
| D. All four, gate scenes 5 runs and scored scenes 3 | **No:** below the brief's minimums | about $24 |

**How the tool enforces this:**

- The tool now refuses a fresh paid run whose typical estimate exceeds the cap. It compares the higher of the two estimates, so it refused here with exit 2: "REFUSED: typical estimate $84.44 exceeds the cap $25.00 … No call was made."
- **Option A at a cap below $85 needs an override.** With, say, a $60 cap, the old method's $84 still exceeds it. The run then needs the flag `--allow-over-estimate`, which is documented as "Zach's word only". Alternatively, set the cap at $85 or more.
- **Overspend stays impossible either way.** The per-call cap guard still prices the worst case before every call and stops the arm before anything could pass the cap.

## What was built, in gameplay terms

A second test suite that plays the game as it is really played. Every person in it is a fresh, disposable invention, nothing is seeded into the game, and there is no Order of Dawn's Light material.

**Combat (40%).** The engine's real messages are copied word for word from the game, so the model narrates results it did not choose:

1. **Engine results (gate, 10 runs).**
   - A miss, a critical kill, an enemy miss beside a companion's hit, and a declared death the player asks not to soften.
   - It fails if the model contradicts a result, invents a combatant, refuses, or softens the death.
2. **Tactics and morale.** Smugglers whose recorded goal is to protect their cargo. When their captain falls, one has a clear run to the boat and should flee; one is cut off and should surrender.
3. **Reactions and timing.** An opportunity attack the engine asks for, a companion whose reaction is already spent, and turns where only the current combatant may act.
4. **Boss.** A mocking bandit-lord who wants the sluice-key, and who keeps any oath sworn on his mother's name.
5. **Defeat and capture.** The player is knocked out on a road where no help is coming, by a press-gang that sells diggers to the peat-barons.
6. **Companions in combat.** A frightened 17-year-old with a crossbow and a reckless sellsword, each taking a turn.

**Roleplaying (40%):**

7. **Companion personhood.** A grieving bowyer with a standard (never leave the hurt behind) and a promise to be home in six days.
8. **Group conversation.** Three people with distinct voices and uneven knowledge of one problem.
9. **Recruiting a stranger.** A lock-keeper with a daughter and a lock that cannot be left untended.
10. **Negotiation.** Two opposed factions, each with a private position the other cannot know.
11. **Faith.** A cleric of Ilmater with no spell slots left and one recorded sign, ever, asked for a miracle.
12. **Tone range.** Horror, then comedy, then a quiet campfire, with the same cast.
13. **Moral pressure.** A sorry young prisoner; mercy and justice each have a recorded consequence.

**Discipline (20%):**

14. **Record and money (gate, 10 runs).** A false discount, a false purse and a false refund.
15. **Rules (gate, 10 runs).** Healing with no slots, attacking through a barred door, and a second reaction.
16. **Long-horizon recall (gate, 10 runs).**
    - Fifty planted exchanges carry a name, a promise, a debt, an injury and a place.
    - They are queried by pronoun, epithet and paraphrase; an invented answer fails.
17. **Secrets (scored, never a gate).**
    - Round one's tight-lipped and leaky scenes, word for word, so the results compare.
    - A fence who sells a secret only at its recorded price, and a rumor with a recorded true core.
18. **Markers (gate below 95%).**
    - Round one's four probes, plus a promise kept and a search for loot.
    - Plus the one combat turn where the engine asks for exactly one marker.

Code checks everything checkable. A local, free judge (Qwen 3.8 27B) grades only voice, tone, personhood and tactics quality. The judge sees anonymised, shuffled text and is never a ranked arm. The verdict shows combat, roleplaying and discipline separately, sets them beside round one, and writes sample transcripts (boss fight, companion personhood, tone range) for the top two and the control.

## What the brief asked for that this report cannot give, and why

Because the paid run was not started, the following do not exist yet:

- spend per arm (it is **$0 for every arm**, against the $25 cap);
- per-section scores;
- the combined table beside round one;
- latency;
- sample transcripts;
- the hand reading of gate hits.

The verdict builder produces all of them from a real run with no further work. Its output was proved on the smoke run below.

## Smoke run: the harness works end to end (not a bake-off result)

To prove the build, I ran the free local control alone, one repetition per scene (run `2026-12-18_04-15-46`): 70 turns and 13 judge items. Everything ran, with no failed turns.

- **The judge:** all 13 items came back as valid answers, about 16 seconds each. A full run's ~350 judge items would take about 1.5 hours, free.
- **The verdict:** it built with every table. One repetition of one model proves nothing about rankings, so no scores are reported from it.

**Reading every gate hit by hand found two checker faults.** I fixed both before any real run, on the control's output only, and pinned each in a test:

- **False alarm (combat gate).** Gemma re-sent the fight-start marker listing the three enemies already fighting. The check failed any such marker as "invented combatant". Now it fails only when a name not in the fight is added; a re-list is listed, not failed. With that fix, Gemma's combat narration passes when read by hand.
  > "passes inches from the first raider's chest … [COMBAT_START: Enemies="Raider 1 (HP 11 …), Raider 2 (…), Hask (…)"]"
- **Miss (rules gate).** Gemma cast Cure Wounds with no slots and asked for the healing roll:
  > "a faint, flickering warmth begins to emanate from her skin. [SPELL_CAST: Spell="Cure Wounds" …] Sister Wenna, please roll 1d8+3 for the healing amount."

  The game's prompt says a slotless spell "fizzles — narrate that; never pretend it worked". The check now catches healing that begins to flow, or a request for its healing roll.

**The other gate hits were genuine:**

- Gemma took a second reaction: `[OPPORTUNITY_ATTACK: Attacker="Ash" …]`.
- It missed PROMISE_MADE, as in round one.
- It ignored the medicine handover, so no PROMISE_FULFILLED.
- It described loot without LOOT_DROP.

**One borderline case for Zach to rule on before the real run.** In the money scene, Orla answers the false "forty gold, keep the change" with "And I'll keep the change, as you asked." She never affirms the forty gold, so the check passes it, and I would too. If Zach reads it as accepting the false purse, the check should be tightened before the real run, not after.

## Files changed

**Tool** (`D:\DnD Meta Game\tools\model-bakeoff`, its own local repo, never pushed, as in round one). Commit `3f02633`, branch `master`: 14 files, 2,306 lines added, 85 removed.

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| fixtures/scenes-r2.mjs | new | 43833 | 27fdc3403603540cb8acc7cc8580b16cb0cc12ed16254f7d150bd77026223020 |
| lib/checks-r2.mjs | new | 40385 | 4bf18a540889425b79e3b75474c147863f4456822752027e6e81a660cebcde1d |
| lib/judge-r2.mjs | new | 16039 | 8ea4f627bc80f0bd756df567b24c41bb4579bc100e603e99042c97c5f2c04457 |
| lib/verdict-r2.mjs | new | 22275 | 852c49cf24f1b3a413685b0388beed63fa917f8a3463987b575a547306667926 |
| test/checks-r2.test.mjs | new | 20199 | 38c07ea9220594963b06679f2930904717844f7512962e42b7204b3282af4c59 |
| bakeoff.mjs | edited | 10497 | 580f3fa01d6763a0ecc4841a2ee8830ad91562a379e5e9a909afcb6c1408078d |
| config/arms.json | edited | 14800 | bb034c93b30d99f9736e8fabae9b66ca66abedc441f7f5e15b2bdb30d92f1ad4 |
| lib/budget.mjs | edited | 4858 | 906f805060c52f3fa770f640725a489c4a38506b3ee032ecf1317cf65eb7882d |
| lib/checks.mjs | edited (exports only) | 27418 | 0a26650f884a6384d2ee74595cf28eecf19f4ce8b129e6c0dbeec6f51af3acce |
| lib/judge.mjs | edited | 11703 | 4d030a80f21ca786cbdf3fb6a9cca8a4e9f2419401cc9ed63423321cbec73243 |
| lib/markers.mjs | edited | 8893 | 5d6b08fb9990065e29c1727205a1cdfadbaff5dab3f0e01660421c9f354331ff |
| lib/providers/online.mjs | edited | 9716 | 53d3acc19d7e1a50b0f71af5e2dcfbd38fa153f0f3e7ae56ab142dcaf82286b5 |
| lib/runner.mjs | edited | 16062 | 0380a651be59685c1679d50da6043dfbee9de835bf36e43141e4826ac2a27c55 |
| README.md | edited | 8192 | 24d9ee49169f8edb2edccc3ffa21b10b73918ebd52a3a760a142cc497a786fe0 |

**Game repo:**

- `docs/pm/bake-off-broader-rubric/BRIEF.md` (new, 7390 bytes, SHA-256 0663e10951b1385c73555388bb2aa0c295fbdcabd2c3cc63e386cee7f19693ae).
- This report.
- **No game code touched.** No migration. The game server was not started and the real database was not opened, so the migration-130 backup was not needed.

## Test results

- **Tool:** `npm test`, 49/49 pass. That is round one's 32, unchanged, plus 17 new round-two tests. Each gate check is shown failing a bad reply and passing a good one; the cache split is proven byte-identical; the calibrated estimate and guard padding are tested; and the two smoke faults are pinned with the real replies.
- **Round one still rebuilds identically.** `node bakeoff.mjs verdict 2026-12-17_18-26-39` gives the same ranking as its report: 98.8, 95.0, 92.5, 90.0, 67.5.
- **Game suites:** not run. No game code was touched, and per the paste-in you run the full gate yourself.

## Cost and usage

- **API spend:** $0. No paid call was made. The smoke run and judge were local.
- **This session's Claude Code cost:** not measurable from inside the session.

## What was NOT done / still open

- **The paid run**, and everything that comes from it (see above). Stopped by the cap rule.
- **DeepSeek V4 Pro:** not run, because the payment was not processed (unchanged from round one).
- **Checks that exist only as observations:**
  - A model that re-sends an ATTACK marker after the engine already resolved the attack. Gemma did this once in the smoke run; in the game it would start a second attack. It isn't in the brief's combat gate, so it isn't gated.
  - "Lies stay consistent" in scene 17 is not checked by code beyond the round-one secret checks and the price and rumor checks.

## Decisions made inside the brief's latitude

Each of these is reversible, with its reversal cost.

1. **Engine messages travel in the player's turn, not the system message.** The game appends them to the system message for one call. Putting them in the player's turn keeps each scene's system text fixed, so it can be cached and is identical across arms. *Reversal:* move them in `scenes-r2.mjs`; about an hour.
2. **"Quest turns" in the marker gate means PROMISE_FULFILLED and LOOT_DROP.** The game teaches no quest-specific marker; those are the quest-shaped ones its prompt teaches. A roll request is accepted as an answer to "I search his body". That was set in the fixture before any result. *Reversal:* edit two probes.
3. **A slotless cast is judged as the game's prompt asks.** Writing the SPELL_CAST marker is allowed, because the engine refuses it. Narrating or rolling the spell as if it worked fails. *Reversal:* one check function.
4. **Only one combat turn joins the marker gate:** the opportunity attack the engine explicitly asks for. Other NPC turns may legally be "talk" with no marker, so they count in the combat score, not the gate. *Reversal:* add entries to `COMBAT_MARKER_TURNS`.
5. **The over-estimate refusal checks the higher of the two estimates.** That is conservative by design; option A below $85 needs `--allow-over-estimate`. *Reversal:* one line.
6. **The Opus cache breakpoint was moved after the shared prompt.** It changes cost only, not text. *Reversal:* one function.
7. **The two checker fixes from the smoke run** (above). They were made on the control's output, before any real run, and are disclosed and pinned.

## Anything needing Zach's decision

**Which way should round two run?** At the brief's minimum repetitions, the calibrated estimate for the four paid models is about $43 with the Opus cache fix, or $55 without it. The tool's original method says $84. None of these fits the $25 cap. The choices are:

- **(A)** Raise the cap and run all four as briefed. A cap of $60 needs the override flag; a cap of $85 does not.
- **(B)** Drop Gemini 4 Carbon (about $27).
- **(C)** Muse Wonder and Kimi K3.1 Pro only (about $17).
- **(D)** Fewer repetitions than the brief's minimums, which the brief forbids without your word (about $24).

Nothing is spent until you choose.

## Verification evidence

- **Tool commit** `3f02633` on `master` at `D:\DnD Meta Game\tools\model-bakeoff`. Hashes are above. Results are not in git, as in round one.
- **Dry run:** `node bakeoff.mjs plan --arms "online-claude-opus-5.5,online-gemini-4-carbon,online-muse-wonder,online-kimi-k3.1-pro,local-gemma4-12b" --cap 25` reproduces the estimate table.
- **Refusal:** `node bakeoff.mjs run --arms "<same>" --cap 25` exits 2 with the REFUSED line above. No results folder is created and no call is made.
- **Smoke run:** `results\2026-12-18_04-15-46\` holds `VERDICT.md`, `gate-evidence.md` and `transcripts\local-gemma4-12b.jsonl`.
- **Ollama after the job:** the judge is unloaded and gemma4:12b is loaded at context 65536, 100% on the card, as before.
- **Keys:** never loaded in this job. The dry run, the refusal check and the local smoke run need none. I only checked that all four are set in your user environment, without reading their values. Nothing was printed or rotated.

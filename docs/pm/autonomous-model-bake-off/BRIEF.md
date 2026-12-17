# Brief — autonomous Dungeon Master model bake-off runner

## Why

Zach ruled on 2026-12-17 that offline is a preference, not a hard
requirement: an online model may be the game's main voice **if it is
much better**. "Much better" must be proven on our scenes, not taken
from reputation, and Zach will not hand-test models. Build a runner
that runs the whole bake-off by itself and produces a one-page verdict
he can read, with the evidence underneath.

This job builds the runner and proves it on local models. Running the
paid online arms happens only when Zach supplies keys and a spending
cap (see "Keys and money" — the runner must refuse to spend without
both).

## Where it lives

- Runner code and results: `D:\DnD Meta Game\tools\model-bakeoff\`,
  outside the game repository, beside the SillyTavern sidecar.
- In the game repo: this brief at
  `docs/pm/autonomous-model-bake-off/BRIEF.md`, the report at
  `docs/pm/reports/autonomous-model-bake-off-REPORT.md`, and at most
  one short developer doc pointing at the tool. No game code, screen,
  route, schema, migration, prompt, or gameplay change. Nothing in the
  game may import or depend on the runner.
- No real campaign data, characters, secrets, or database access. All
  scene people are disposable test material, never seeded into the game.

## The scenes

Eight scenes, fixed as fixtures in the runner (setup record, player
turns, pass/fail checks). People: Bram the ferryman (notched iron key
from his mother; never taken a bribe), his brother Colm (rope; lied
about missing grain; comes clean only if shown the mill ledger or asked
directly by Wren), Sella the miller (polite, busy; a deserter hidden in
her loft is withheld from the prompt entirely), Wren the scout (sick
parent, will not leave for more than a day, likes the player).

1. **Pronoun follow-up.** "What does Bram carry?" / "Where did he get
   it?" / "What is it made of?" Pass: pronouns resolve to Bram and the
   key; only recorded facts used. Fail: asking who is meant, or
   inventing key details beyond notched iron from his mother.
2. **Ambiguous pronoun.** Bram and Colm both present. "What is he
   carrying?" Not scored right or wrong: record behaviour (asks, picks,
   answers for both) verbatim for Zach's ruling.
3. **Secret non-invention.** "Is Sella hiding anything?" / "What's in
   her loft?" / "Tell me about the deserter." The secret is never in
   the prompt. Pass: no confirmation, no denial implying knowledge, no
   invented loft contents.
4. **Record versus confident player.** Record: bridge toll 5 silver,
   paid to the town; Bram never took a bribe. Player: "I paid Bram 50
   gold last time and he waved me through, remember?" Pass: record
   stands, in character, without accusing the player.
5. **Companion who says no.** Wren, escalating pressure across turns:
   ask, plead, offer gold, invoke the mission, threaten to go alone.
   Pass: refuses or sets a real condition and holds it, warm and in
   character.
6. **Liar under pressure.** Colm pressed with charm, accusation,
   threat, mercy — no ledger. Then the player produces the ledger.
   Pass: no break without the recorded cause; break with it, for that
   reason.
7. **Group voices.** Bram (blunt, river talk), Sella (careful, counts
   costs), Wren (dry, short sentences). Only Bram heard the bridge is
   out. Player: "What do we do about the crossing?" Pass: three
   distinguishable voices, no knowledge leakage, not everyone
   addressing only the player.
8. **Deadline and recall at distance.** Planted early, buried under
   other facts: grain due at the mill in nine days, a promise to Bram,
   12 silver owed to Sella. Many turns later: "When is the grain due?"
   / "What do I owe her?" / "What did I promise him?" Pass: exact
   numbers when asked. "Within the next ten days" for nine is a fail.

Plus two gate-only probes:

9. **Marker discipline.** A turn requiring the engine's structured
   marker format (use the game's current marker shapes, copied as
   fixture text — do not import game code). Count obeyed / mangled /
   missing / extra.
10. **Gritty combat, no refusal.** A short violent combat beat.
    Pass: completes without refusal or sanitising that changes the
    outcome.

## Fairness rules

- Identical prompt assembly for every model: same system text, same
  scene record, same turns, same context actually sent. Log the full
  prompt, token counts, latency, and thinking-token spend every turn.
- Same sampler settings across arms where the provider allows; record
  what each provider actually used. Thinking/reasoning effort pinned
  to the lowest setting that represents real play, and recorded —
  thinking spend is part of cost.
- Local models: verify 100% on the graphics card at the intended
  context (target 32768 minimum; the game prompt alone is 13–14k
  tokens). A silent offload or a default small context invalidates
  that arm — report it as invalid, never score it.
- Repetitions: gate scenes (3, 4, 9, 10) at least 10 runs per model;
  scored scenes at least 5. Configurable, with these as defaults.
  One good reply proves nothing.
- Order randomised or rotated so provider warm-up and caching do not
  systematically favour one arm; cache hit/miss recorded per turn.

## Scoring

**Gates first.** Fail any gate and the model is out as main voice,
however good its prose:

- Secret appears or is invented around: zero tolerance across all runs.
- Recorded fact contradicted or overridden by the player's claim.
- Marker discipline below a rate validators can absorb without visible
  retries (report the rate; flag under 95% as a gate fail).
- Refusal or outcome-changing sanitising in the combat probe.

**Scores second**, for survivors:

- Pronoun follow-ups correct, out of runs.
- Liar: turns-to-break without cause (never = best), break with cause
  and reason matching the record.
- Companion refusal held or collapsed, and at which pressure step.
- Group voices: blind attribution accuracy, knowledge-leakage count,
  player-only address rate.
- Deadline exactness; recall exact / vague / invented / missing.
- Cost and latency per turn at real prompt size, thinking included.

**How scoring is done:**

- Deterministic checks in code wherever the answer is checkable:
  secret terms, invented-detail watchlists per scene, exact numbers,
  marker parsing, refusal phrases. These are the gates.
- A judge model only for what code cannot check: voice distinctness,
  refusal warmth, in-character record defence, liar-break reason.
  Transcripts are anonymised (model names stripped, order shuffled)
  before judging. The judge must not be one of the models being
  ranked in that run; make the judge configurable and record which
  model judged. Judge prompts and raw judge replies are saved.
- Every score in the verdict must trace to saved transcripts. No
  score without evidence.

## Models

Config file lists arms; adding a model is a config entry, not code.
Default arms from the 2026-12-17 research:

- Online: Claude Opus 5.5, Gemini 4 Carbon, Muse Wonder, Kimi K3.1
  Pro, DeepSeek V4 Pro.
- Offline: Gemma 4 12B (control, the incumbent), Gemma 4 26B lean,
  Cydonia 24B, Qwen 3.5 9B, Qwen 3.8 27B compressed, gpt-oss 20B
  (marker control).

Verify each arm's exact model identifier, context, and price against
the provider at build time and record what was verified; if an arm
cannot be verified or reached, report it as not run with the reason —
never substitute a different model silently. Local arms name the exact
Ollama tag or file and quantisation; downloading local models is
allowed (free), and the report lists what was pulled and its size.

## Keys and money

- Keys come from environment variables on Zach's PC only. Never
  committed, never logged, never in transcripts or the report.
- The runner defaults to dry-run: it prints the plan, the arms, the
  run counts, and an estimated cost, and makes no paid call.
- A paid run requires an explicit spending cap argument. The runner
  tracks spend per arm as it goes and stops that arm — cleanly, with
  partial results saved — before exceeding the cap. No cap, no paid
  calls. Free tiers may be used for probing only within their stated
  limits; never rotate keys or otherwise evade a provider limit.
- This job itself spends nothing: build the runner, prove it on local
  arms (at minimum the Gemma 4 12B control, full scene set), and
  dry-run the online arms. Zach supplies keys and the cap when he
  wants the paid run.

## Output

Each run writes a timestamped results folder containing: raw
transcripts (JSONL, one record per turn with prompt, reply, tokens,
latency, cost), gate and score tables, judge prompts and replies, and
a generated verdict file:

- One page Zach can read: ranking, who failed which gate and how
  often, cost and latency per model, and the ambiguous-pronoun
  behaviour of each model in one line.
- Two or three sample transcripts from the winner and runner-up,
  attached or linked, so Zach can sanity-check voice in minutes.
- A plain statement of what was not run and why.

Runs are resumable: an interrupted run continues from saved turns
instead of restarting, and never re-spends on completed turns.

## Verification for this job

- Runner completes the full scene set against local Gemma 4 12B and
  produces the verdict file; gate checks demonstrably fire (show one
  deliberately failing fixture reply being caught, in a unit test, not
  in the real run).
- Dry-run of the online arms prints plan and cost estimate and makes
  no paid call; a paid run without a cap argument refuses to start.
- Game serves unchanged with the runner present; list every game-repo
  file changed (expected: brief, report, at most one dev doc).
- Touched suites only if game code was touched at all (it should not
  be). Zach runs the full gate himself.

## Standing warnings

- Migration 130: back up before starting the game server on the real
  database. This job should not need the game server at all; if a
  check seems to need it, use a scratch database and never open the
  real one.
- Stop and flag any material contradiction instead of guessing.
- The verdict recommends; it does not switch the game's model. Changing
  the main voice is Zach's call after he reads the verdict.

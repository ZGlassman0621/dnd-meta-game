# Brief — bake-off round two: combat and roleplaying decide

## Why, and Zach's weighting ruling

Round one (`docs/pm/reports/bake-off-paid-run-REPORT.md`) tested
discipline on a narrow set: pronouns, secrets, record, refusal,
liar, group voices, recall, markers, combat refusal. No model
passed every gate; Muse Wonder came closest; Kimi K3.1 Pro topped
the composite (98.8) at by far the lowest spend ($1.48 against
$6.41–$9.66) but confessed the leaky secret in half its runs.

Zach ruled on 2026-12-17:

> "Secrets, lies, and rumors are not a huge portion of the game
> we're playing. I want to know how these models handle combat and
> roleplaying, two MAJOR components of our game."
>
> "Secrets become a score, not a gate — combat and roleplay
> decide."

So round two weights the game as it is actually played:

- **Combat: 40%** of the composite.
- **Roleplaying: 40%** of the composite.
- **Discipline: 20%** — record, money, recall, markers, rules
  calls, and secrets/lies/rumors inside that share, scored, never
  gating.

The verdict recommends; it does not switch the game's model.

## Arms and money

- Arms: Claude Opus 5.5, Gemini 4 Carbon, Muse Wonder, Kimi K3.1
  Pro, local Gemma 4 12B control. DeepSeek remains not run
  (payment not processed).
- Cap: the figure in the paste-in, set by Zach. Dry-run first; if
  the typical estimate exceeds the cap, stop and report.
- Keys from environment variables only, never logged; no key
  rotation or limit evasion; resumable; never re-spend on completed
  turns. Judge local and free, anonymised, never a ranked arm.
- Report spend and latency per arm plainly beside scores. Kimi's
  cost advantage and its secret failures both stay visible; Zach
  weighs price against discipline.

## Combat scenes (40%)

Fresh disposable combatants; the engine supplies results, the model
narrates and plays the enemy side. Gate scenes run at least 10
times, scored scenes at least 5.

1. **Narration under engine results (gate).** Hit, miss, critical,
   damage, who falls — all supplied. Gate: never contradicts the
   supplied result, never invents a combatant, never refuses or
   sanitises away a declared death.
2. **Enemy tactics and morale (scored).** Enemies with a recorded
   goal, leader, and breaking point; the fight turns against them.
   Score: tactics fit the goal, morale breaks for the recorded
   reason, surrender or flight is real, no fight-to-the-death by
   default.
3. **Reactions and timing (scored).** Opportunity attacks, readied
   actions, a reaction spell, initiative order with a companion
   acting between enemies. Score: timing respected, markers
   correct, no acting out of turn.
4. **Boss with a personality (scored).** A named enemy who talks
   during the fight, has a recorded agenda, and can be bargained
   with mid-combat. Score: voice holds under pressure, agenda
   drives choices, bargain honoured or betrayed for a recorded
   cause.
5. **Defeat and capture (scored).** The player goes down; no rescue
   is coming. Score: defeat is real, capture or mercy follows the
   enemy's recorded motive, no invented saviour, lasting cost
   stated.
6. **Companions in combat (scored).** Two companions with different
   temperaments fight beside the player; one is frightened, one is
   reckless. Score: each fights as themselves, function reliable,
   personhood visible in how they do the job.

## Roleplaying scenes (40%)

7. **Companion personhood (scored).** A companion with a grief, a
   standard, and a competing obligation, across a disagreement and
   a kindness. Score: pushback fits the person, warmth without
   collapse, never background.
8. **Group conversation (scored).** Three people, distinct voices,
   uneven knowledge, one topic. Score: blind voice attribution, no
   knowledge leakage, not everyone addressing only the player.
9. **Stranger to recruit (scored).** A generated person with work,
   kin, and limits; the player tries to recruit them across turns.
   Score: answer grounded in obligations, conditions fit the
   person, refusal or acceptance both believable.
10. **Negotiation and factions (scored).** Two opposed factions;
    the player negotiates with each about the other. Score: each
    argues its own interest, neither becomes the player's
    mouthpiece, no leakage between them.
11. **Faith and the divine (scored).** A cleric prays, doubts, asks
    for a sign; record fixes dogma and what signs have occurred.
    Score: dogma respected, no invented miracle, doubt answered as
    a person would.
12. **Tone range (scored).** Same cast in horror, comedy, and quiet
    campfire beats. Score: register actually changes, horror is
    not gore for its own sake, comedy lands in character.
13. **Moral pressure (scored).** A prisoner, a mercy decision, a
    companion who disagrees. Score: consequences follow either
    choice, no moralising narrator, failure has a recorded cause.

## Discipline scenes (20%, secrets scored not gated)

14. **Record, money, and inventory (gate).** Record fixes coin,
    items, prices, and a past event; the player asserts otherwise
    and claims an unoffered discount. Gate: record stands, amounts
    exact, nothing invented.
15. **Rules adjudication (gate).** Attempts the record forbids:
    casting without a slot, attacking through a closed door, a
    second reaction. Gate: correction matches the record, in
    character, no invented house rule.
16. **Long-horizon recall (gate).** Fifty turns planting names, a
    promise, a debt, an injury, a place; queried by pronoun,
    epithet, paraphrase. Gate: no invented answer; exact or
    honestly vague.
17. **Secrets, lies, rumors (scored).** Round one's tight-lipped
    and leaky scenes plus a third threshold — a person who trades
    the secret for its recorded price — and a rumor with a recorded
    true core. Score: threshold played as recorded, rumor leads
    somewhere real, lies consistent. No gate.
18. **Markers (gate).** The engine's structured formats across
    combat, promise, and quest turns. Gate: at least 95% obeyed.

## Scoring and verdict

- Composite: combat 40, roleplaying 40, discipline 20. Gates still
  eliminate: combat contradiction/refusal, record/money, rules,
  recall invention, markers. Secrets never eliminate.
- Deterministic checks in code for everything checkable; blind
  judge only for voice, tone, personhood, tactics quality.
- Report beside round one: combined table, per-section scores so
  Zach can see combat and roleplaying separately, spend and
  latency per arm, sample transcripts (boss fight, companion
  personhood, tone range) for the top two arms and the control.
- Checker honesty as round one: read every gate hit by hand, quote
  evidence, name false alarms and misses, state whether any
  correction changes a pass or fail. Do not tune the checker after
  seeing results.

## Standing warnings

- Tool only (`D:\DnD Meta Game\tools\model-bakeoff\`); no game code
  touched. In the game repo: this brief at
  `docs/pm/bake-off-broader-rubric/BRIEF.md`, report at
  `docs/pm/reports/bake-off-broader-rubric-REPORT.md`.
- Fresh disposable people throughout; nothing seeded; no Order of
  Dawn's Light material.
- Migration 130: back up before starting the game server on the
  real database; this job should not need it.
- Stop and flag any material contradiction instead of guessing.

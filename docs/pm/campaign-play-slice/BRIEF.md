# BRIEF — Campaign play slice on templates, with defeat outcomes

**Place this brief at:** `docs/pm/campaign-play-slice/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-play-slice-REPORT.md`

## Goal (in play)

A character can start the brewery chapter, play it as real rows in
the world (not text in a file), refuse approaches, lose fights in
more ways than dying, watch the situation clock move the world, and
reach a chapter ending the engine recognizes. No model-written
campaign content yet — templates fill the chapter. The fill job
comes after this proves the loop.

## Background

- Job 1 (skeleton, slot formats, 104 validators, templates) is built
  in `server/services/campaignBuilder/` (commit `7ddca24`). Nothing
  imports it yet. **This job may edit those modules** (the spike's
  read-only fence is lifted).
- The measurement spike (commit `85cfb61`, report
  `campaign-fill-spike-REPORT.md`) proved: schema-forced fills are
  99.3% valid per-slot and 100% per-chapter; a chapter builds in
  under a minute; the only ignored schema keyword is `uniqueItems`.
  Fill is therefore low-risk — which is why this job goes first:
  prove storage, prompt, and chapter advance with zero generation
  risk, then swap template prose for model prose in the next job.
- Six blind reviews of the design (2026-11-29) converged on: play
  slice before filling; secrets never in a prompt before an engine
  reveal; exits must compile to engine predicates; transactional
  seeding; one year source. This brief implements the minimal form
  of each.
- Zach's rulings in force: campaign building lives in the single
  in-game model (later job — not here); *A Most Potent Brew* is the
  MVP starting point; refusal means re-approach (approaches
  replaceable, capped at two fresh approaches per quest); **the
  situation clock is approved** (Zach, 2026-11-29: main thread = a
  situation with engine-rolled clock steps, ticks on in-world time,
  each tick an observable consequence, consequence exit ends the
  chapter through inaction); **defeat outcomes fold into this
  brief** (Zach, 2026-11-29), including building the designed
  low-percentage save; solo danger is a feature — death stays on
  the table; the engine never rolls for the player; nothing
  mechanical is narrative-only.
- The one-shot's text is not in the repo (spike finding). The facts
  below are from Zach's copy. Use only these; do not fetch the
  one-shot from the web.

### The brewery chapter (fixed outline facts)

- Glowkindle, a gnome brewer at the Wizard's Tower Brewing Co.,
  pays 25 gold per party member to clear giant rats from his beer
  cellar. He is the patron and quest giver.
- Five areas: **Beer Cellar** (8 giant rats ambush; survivors flee
  after five are killed), **Mosaic Corridor** (elemental verse
  puzzle; blade trap, Dexterity save, 1d10), **Well Room** (silver
  plates worth ~50 gold; 3 giant centipedes), **The Lab** (a Giant
  Inferno Spider, AC 14, 32 HP, CR 1, Flaming Bite and Burning Web;
  an undamaged spellbook holding Detect Magic, Identify, Arcane
  Lock), **Storeroom** (a rat drinking a potion of enlargement
  transforms in about a minute unless stopped; loot: two Potions of
  Healing, a Potion of Invisibility, a Potion of Vitality).
- Returning to Glowkindle pays out. The one-shot awards 100 XP or
  enough for level 2, whichever is higher — our XP system is
  session-end scoring, so treat the reward as the quest's reward
  tier and gold; do not build a per-quest XP grant.
- Every creature must map to a bestiary entry. Giant rat and giant
  centipede exist. If Giant Inferno Spider has no entry, map to the
  closest entry and state the mapping in the report — do not invent
  a stat block.
- Solo rescaling is a validator concern: the cellar ambush (8 rats)
  exceeds the level-1 single-fight cap (100 XP) and the level-2 cap
  (200). The outline may raise the cap for this fight, or split it
  into waves (the one-shot's own "survivors flee after five" is a
  natural wave break). Your call, stated in the report with its
  reversal cost.

## What to build

### Part 1 — Play slice on templates

1. **Hand-outlined chapter, template-filled, stored as rows.**
   Outline the brewery chapter into job 1's skeleton (reuse the
   spike's outline in `spike/campaign-fill/lib.mjs` as the starting
   point, corrected to the facts above — five named areas, not
   neutral labels). Fill every slot with job 1's templates. Seed
   real rows (people, places, quests, companions if any, chapter)
   through the existing import path's row-seeding that generation
   never used. **Transactional:** all rows or none — a half-seeded
   campaign must never appear playable. Build states at minimum:
   building / ready / failed; a failed build is shown as failed.
2. **Play reads the current chapter only.** The DM prompt gets this
   chapter's quests, people (public facts only), places, and exit
   conditions — from rows, at session start and on chapter advance.
   The old blob stops being read for campaigns built this way. Do
   not break old-blob campaigns that already exist; state in the
   report how the two paths coexist.
3. **Secret quarantine, minimal form.** Agenda tiers roll as job 1
   already does. Secret *content* enters no prompt (DM, NPC, or
   companion) and no player-facing page in this job. The plan page
   must not show secrets. (The mask/payload split and reveal events
   are a later job; here, secrets simply stay out.)
4. **Chapter advance on engine predicates.** Exit conditions compile
   to state the engine already tracks: quest resolved/failed
   (engine quest-state, see 5), place entered, person dead/fled,
   item held, flag set. An exit that cannot compile is rejected at
   build time with a named failure. Advance states: condition met →
   advance available → advanced (on player action or session end —
   your call, stated). Never advance twice; never advance on
   refusal.
5. **Quest state is engine state.** Offered / accepted / refused /
   resolved / failed, tracked in rows, changed by engine events —
   including an **explicit player decline action** for refusal (do
   not infer refusal from prose). Re-approach: a refused approach
   stays on record; a fresh approach slot is added (template-filled
   in this job), capped at two fresh approaches per quest.
6. **Situation clock, minimal form.** The chapter's main thread is a
   situation with clock steps rolled by the skeleton (extend job 1's
   chapter slot if needed). The clock ticks on in-world time events
   the engine already knows (long rest, travel, day passing). Each
   tick writes an observable consequence the DM narrates (a rumor, a
   spoiled batch, a price change — template text is fine). Final
   step = consequence exit: chapter can end through inaction.
7. **One year source in the touched play path.** The campaign's year
   comes from the campaign record everywhere this job touches. Do
   not hunt all six hardcoded 1350 sites unless the play path hits
   them; report which remain.
8. **Failed-generation gate.** Play opens only when a built chapter
   exists. A campaign whose build failed says so — never "loaded."

### Part 2 — Defeat outcomes

Already wired (do not rebuild): win, die (death saves), party
escape, enemy flee (morale), enemy surrender, settle/talked-out, no
unresolved endings, mid-fight joiners, stabilize routes.

Build the theoretical ones as engine decisions. Enemy wants are
rolled by the system per enemy group (kill / loot / capture / drive
off / talk / flee) and drive which outcomes are available. Declared
defeat outcomes live on the dangerous place/quest slots (extend job
1's formats; validate their presence like refusal branches).

1. **Run and fail:** escape attempt resolved by engine rolls
   (pursuit); failure returns the party to combat at a disadvantage
   (state the disadvantage mechanically).
2. **Run and hide:** stealth vs perception; success ends the fight
   hidden, and an ambush can resume it elsewhere with advantage if
   the ambush roll works.
3. **Call for help:** engine roll based on who is actually near
   (companions, allies, factions present); help arrives or doesn't.
   No invented rescuers.
4. **Knockout intent:** a sentient enemy whose rolled want allows it
   may knock out instead of kill; the character is stable at 0 HP
   with a recorded narrative reason (the want that caused it).
5. **Taken prisoner:** a captured state for the player character
   (sentient captors only), with engine-tracked escape/ransom paths
   at minimal depth — enough that play continues, not a prison
   subsystem.
6. **Player surrenders:** an explicit action, distinct from being
   captured after defeat; captor response from rolled wants.
7. **Enemy regroups:** fled enemies may return later in the chapter
   (rejoin via the existing mid-fight merge or a new fight), engine
   decided.
8. **Stalemate:** both sides break off when the engine's stated
   condition is met (your rule, stated — e.g. rounds without damage
   either way); recorded as its own ending.
9. **Driven off / spared and released:** enemy-want outcomes,
   recorded distinctly from party escape and settle.
10. **The low-percentage save (build it):** when the player
    character would die (third failed death save), a system roll at
    **5%** (PM call, vetoable at the gate) — someone saves them.
    The savior must be someone the world actually has (companion,
    patron, nearby ally, or a patron power with a bargain); the
    save always carries a lasting cost the engine picks from
    declared costs (debt, bargain, scar, obligation). Never DM
    discretion, never repeatable within the same fight. If no
    plausible savior exists, the roll does not happen and death
    stands — state how plausibility is decided.
11. **Win the fight, lose the objective:** where a quest declares an
    objective (item, person, alarm), the engine tracks it
    separately from the fight result.

Outcomes that stay narration-only after this job (state them in the
report as known edges, do not fake them): environment ends the
fight, fight transforms into chase/duel, companion hostage-taking,
time-runs-out rituals. Chase remains post-MVP.

## Out of scope

- Model-filled slots (next job). No planner calls in this job.
- Rolling build, seed ingestion pipeline, full knowledge-flag
  matrix, mask/payload secret split (later jobs).
- The creator lock-and-cleanup job (separate, already packaged).
- New UI beyond what the play slice needs to function; the
  MVP-only interface build is a later job.
- DMG budget confirmation (separate input from Zach's book; use
  job 1's numbers as-is and note sensitivity where it bites).

## Acceptance criteria

- A new character can start the brewery chapter, play, leave,
  return, and resume — with the chapter read from rows.
- Refusing an approach (explicit action) records it and adds a fresh
  approach; the third refusal on one quest adds none.
- The situation clock ticks on a long rest and produces a visible
  consequence; exhausting it ends the chapter by consequence.
- Chapter advance fires only on a compiled predicate; an
  uncompilable exit is rejected at build time by name.
- No secret text in any prompt or player-facing page (test asserts
  absence).
- A failed build cannot open Play.
- Each Part 2 outcome has a counted test proving the engine decides
  it (rolls modeled across branches per the handoff rules).
- The low-percentage save: test proves the roll happens only at the
  death point, only with a plausible savior, always with a cost,
  and never twice in one fight.
- Full `npm test` green on your run; suite counts in the report.

## Verification

Run the full `npm test` yourself and iterate to green. The spike
harness (`spike/campaign-fill/`) may be reused for skeleton/outline
work; do not depend on it at runtime. Live-probe the play slice if
the harness allows (the spike's report shows how the model is
called); if not, say so plainly.

## Decisions already made (do not re-decide)

- Situation clock approved (Zach, 2026-11-29) — shape as in Part 1.6.
- Defeat outcomes fold into this brief (Zach, 2026-11-29).
- Low-percentage save exists by design (Zach, 2026-11-29); 5% is a
  PM call, vetoable.
- Re-approach cap: two fresh approaches per quest (from the blind
  reviews; PM call, vetoable).
- Refusal via explicit player action, never prose inference.
- Secrets stay out of all prompts/pages in this job.
- The engine never rolls for the player; death saves and all player
  rolls unchanged.
- Brew facts above are the outline's source; no web fetching.

## Report

Handoff §3 format, plus: how old-blob and row-built campaigns
coexist; which 1350 sites remain; the cellar-ambush rescaling call
and the spider mapping; every Part 2 outcome's wired/narration-only
status after this job; the savior-plausibility rule; builder choices
with reversal costs, flagged for veto.

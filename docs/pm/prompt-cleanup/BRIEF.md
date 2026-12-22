# BRIEF — Clean up contradictions, examples, stale facts (audit step 3)

**Place this brief at:** `docs/pm/prompt-cleanup/BRIEF.md`
**Report to:** `docs/pm/reports/prompt-cleanup-REPORT.md`
**Run on Opus 5.6.**

## Goal (in play)

The DM's instructions stop arguing with themselves. One order per
topic, examples that obey the rules they illustrate, and facts in
the prompt that match the game state — so the DM stops slipping on
rules it was told two ways, and stops naming Waterdeep in −360 DR.

## Background

Audit: `docs/pm/reports/dm-instructions-audit-REPORT.md`, findings
A3, B2, B3, B4. Steps 1 (voices) and 2 (prompt diet) are built,
live-tested, gate green. Do not undo either.

Known contradictions (verify each against the live prompt; the
audit's line numbers may have moved):
- Asking for a roll: "call for it and STOP" vs "You don't need to
  STOP after asking for it."
- Death saves: "The system rolls these" vs "The engine asks the
  player for each death saving throw d20." (Standing rule: the
  player rolls their own dice.)
- Healing spells: HP marker for "every spell of healing received"
  vs never apply healing with HP_CHANGE.
- Naming dice: "never tell the player what dice to roll" vs
  "telling the player exactly what to roll."
- Quests: "Introduce complex subplots" vs "start no other."
- Listening/studying/examining triggers a skill-check instruction;
  looking around the room does not (A3).

Examples breaking rules (B3): overused names Lyra/Marta/Elara used
throughout the prompt; Waterdeep named as an example despite the
era rule — the DM named it in 2 of 15 live runs.

Stale/conflicting facts (B4): current location wrong while chapter
record right; shelter stated both ways; HP stated two ways.

## What to build

1. **One order per topic.** For each contradiction, determine which
   side matches the engine's actual behavior and Zach's standing
   rulings, keep that, remove or rewrite the other. Where the
   engine and the ruling disagree, stop on that item and report —
   do not pick silently. Search the whole prompt for further
   contradictions of the same kind; list every one found, fixed or
   flagged.
2. **Examples obey rules.** Rename example characters off the
   overused list; replace out-of-era place examples with era-true
   or neutral ones. Check every example against the rules around
   it.
3. **Facts match state.** Location, shelter, HP and their kin are
   stated once, from the authoritative record. Find every
   duplicated fact in the prompt and either deduplicate or state
   why both exist and which wins — in the code, not just a note
   telling the DM to prefer one.
4. **A3 settled:** listening, studying, examining, and looking are
   treated consistently — a check is called when the outcome is
   uncertain and consequential, not by verb list alone. State the
   rule you implemented.

## Proof

- Prompt diff reviewable: every changed line listed with reason.
- Live regression with the character-voices harness: town
  questions and leak set, 3 runs, $3 cap. No leak increase, no
  fact changed, answers in character. Plus scripted scenes for
  roll-asking, death saves, and healing showing the single order
  followed.
- Targeted suites plus `vite build`. Zach runs the full gate.

## Fences

- Steps 4–5 untouched. No new DMing guidance; this job removes
  conflict, it does not add advice.
- Rule-shape changes are Zach's: if a contradiction's resolution
  changes what happens in play beyond matching engine/rulings,
  flag it as a question instead of deciding.

## Report

Handoff §3 format, plus: contradiction table (found, kept side,
why), example fixes, duplicated facts resolved, spend, builder
choices with reversal costs.

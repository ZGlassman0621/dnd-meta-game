# BRIEF — Send only what the moment needs (instructions audit, step 2)

**Place this brief at:** `docs/pm/prompt-diet/BRIEF.md`
**Report to:** `docs/pm/reports/prompt-diet-REPORT.md`
**Run on Opus 5.6** — prompt assembly plumbing; removing the wrong
section breaks play silently.

## Goal (in play)

The DM gets a focused brief for the moment it is in, not 82,000
characters of everything. Talking in a shop, it is not carrying
23,000 characters of combat rules and the Artificer class. In a
fight, it has the combat rules and nothing it does not need.

## Background

Audit: `docs/pm/reports/dm-instructions-audit-REPORT.md`, finding
B1. Sample prompt 82,044 characters every turn; combat section
28%, sent regardless; one paragraph over 14,000 characters; class
rules for classes nobody present has; 97 engine commands named,
8 used across 135 live turns. Step 1 (character voices) is built
and leak-tested; do not undo it.

## What to build

1. **Context-shaped prompt.** Sections included by situation:
   combat rules in combat (and when combat is plainly imminent —
   state the trigger), class rules only for classes present in the
   party/scene, commands relevant to the current mode. Everything
   the DM needs for the turn it is taking must still be there;
   when in doubt, include and state why.
2. **No rule changes.** This job moves and gates text; it does not
   rewrite rules. Contradictions, stale facts, and example cleanup
   are step 3 — except a line that must move for gating to work,
   stated in the report.
3. **Measure.** Prompt size by situation before and after
   (exploration, conversation, combat, rest, level-up), using the
   audit's sample method. Cost per turn follows size; state the
   expected saving.
4. **Prove no regression live.** Reuse the character-voices live
   harness: same questions, at least 3 runs, leak set included.
   Plus scripted combat scenes proving the combat section arrives
   when a fight starts and markers still work. Budget cap $3.
   Any leak increase or fact change fails the job.
5. **Fallback safety.** If situation detection is unsure, the full
   prompt goes. A fat prompt is a cost; a missing rule is a break.

## Fences

- Steps 3–5 untouched beyond stated lines.
- Targeted suites plus `vite build`. Zach runs the full gate.

## Acceptance criteria

- Exploration/conversation prompts materially smaller, numbers
  stated; combat prompt complete.
- Live before/after: no leak increase, no fact changed, answers
  still in character.
- Scripted combat proves rules present in fights.
- Touched suites green.

## Report

Handoff §3 format, plus: size table by situation, gating triggers,
spend, builder choices with reversal costs.

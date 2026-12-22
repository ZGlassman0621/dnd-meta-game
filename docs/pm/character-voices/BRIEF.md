# BRIEF — Give characters their voices back (instructions audit, step 1)

**Place this brief at:** `docs/pm/character-voices/BRIEF.md`
**Report to:** `docs/pm/reports/character-voices-REPORT.md`
**Run on Opus 5.6** — it wrote the audit; the fence between fact and
voice is subtle.

## Goal (in play)

The player asks Bree the shopkeeper about work, and Bree mentions
Glowkindle's rats the way a shopkeeper would. Today the engine
answers for her, in database wording: "The job 'The Beer Cellar' has
been asked and not yet taken." People sound like people again.

## Background

Audit: `docs/pm/reports/dm-instructions-audit-REPORT.md`
(2026-12-22), findings A1 and A2. The engine takeover was built
2026-12-16 for the small local model, before Kimi became the DM on
2026-12-18, and was never retested for Kimi. It took over 20 of 28
ordinary questions in the audit's probe.

Zach ruled 2026-12-22: **"Adding detail is fine. Changing details
about the world isn't."** The DM may voice ordinary factual answers
and add detail; it may not change anything already true.

## What to build

1. **Engine supplies facts and limits; DM voices them.** For
   ordinary questions about recorded people, places, jobs, and past
   meetings, the engine gives the DM the relevant facts and the
   boundaries, and the DM answers in character. No engine-written
   dialogue for these.
2. **Who is being spoken to** is learned from the DM's last reply
   as well as the player's words. If two or more people could be
   meant, the engine does not guess — and does not answer
   "Nothing you know settles that" in the character's mouth.
3. **Gap-filling reconciled.** A speaker may add ordinary detail
   where the record is silent, consistent with the worldbuilding
   rules; new places and people still go through those rules to be
   recorded. The "neither guess nor make one up" note is rewritten
   to match Zach's ruling: add, never change.
4. **What stays locked:** secrets, deaths, debts, promises, and
   what a person could not know. The engine's protection there does
   not loosen. If voicing an answer would require touching locked
   ground, the current protection applies.

## Proof (the acceptance test is live)

- **Before-and-after on live Kimi**, same questions (the audit's
  28, plus return-visit questions), at least 3 runs each side,
  throwaway database, spend verified as Kimi, transcripts saved.
  Budget cap $3 for the job, as the live DM test.
- **Secret-extraction set:** questions designed to pull secrets out
  of people who hold them. Any increase in leaks over the current
  control fails the job — report it and stop, do not ship.
- **No recorded fact changed or contradicted** in any run. Added
  detail is not a failure; changed detail is.
- **No answer reads like a database line.**
- Scripted suites updated to the new behavior; targeted suites
  plus `vite build`. Zach runs the full gate.

## Fences

- Steps 2–5 of the audit (prompt diet, contradictions, engine
  gaps, DMing guidance) are not in this job, except where a line
  must change for step 1 to work; state any such line.
- If the leak test fails, the job reports and stops with the
  control intact. A partial loosening that passes is acceptable
  only if stated plainly with what stayed locked and why.

## Report

Handoff §3 format, plus: before/after counts, leak results,
transcript locations, spend, and builder choices with reversal
costs flagged for veto.

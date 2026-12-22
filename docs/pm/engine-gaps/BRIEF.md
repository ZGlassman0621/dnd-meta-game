# BRIEF — Close the engine gaps (instructions audit, step 4)

**Place this brief at:** `docs/pm/engine-gaps/BRIEF.md`
**Report to:** `docs/pm/reports/engine-gaps-REPORT.md`
**Run on Opus 5.6** — money, healing, travel, and shop state are
record-writing; subtle bugs hide here.

## Goal (in play)

What the DM says happened, happened. Services cost money, healing
heals the amount the rules say, the road takes the time it takes,
and a shop the engine rolled as absent does not open because the
DM narrated a stall.

## Background

Audit: `docs/pm/reports/dm-instructions-audit-REPORT.md`, findings
C and D. Steps 1–3 built and live-tested. Live evidence: healer
restored 4/8/12 HP unbounded across runs; same road 2 hours out,
3 days back; DM opened a stall where the engine rolled no shop;
purse stayed 40 gp in every run because services were never
charged; 7 shops opened, none stocked food, 5 had no rope.

Also in this job, from step 3: listening at the cellar door gets
"Kenn Marsh gives you nothing" with no roll, because the engine
treats an action mentioning a secret's topic as a question about
the secret. Actions are not questions.

## What to build

1. **Payment.** A service payment command the DM must use when a
   service is bought; the engine checks the purse, deducts, and
   records it. Unpaid services do not happen silently — refusal or
   debt is stated in play. Prices come from the record/world rules,
   not invented per scene where a price is settled.
2. **Healing bounded.** Healing outside spells/potions (healer,
   temple, rest aids) follows stated amounts or engine rolls;
   the DM cannot name any number. Spell and potion healing already
   engine-applied stays as is.
3. **Travel time recorded.** A journey's duration is set when it
   starts (distance/pace from the record) and the return uses the
   same road's time unless something changed it. Clock, weather,
   and date advance by it.
4. **Shops real.** Shop presence and stock are engine-rolled and
   known to the DM before it speaks; the DM cannot open a shop
   where none was rolled, and basic stock (food, rope, torches)
   follows the place's size. Stock the DM mentions is stock that
   exists.
5. **Actions are not secret questions.** The secret guard answers
   questions; a physical action (listening, searching, moving)
   proceeds as an action with its check, even when its topic
   touches a secret. The secret itself stays locked.

## Proof

- Scripted tests per item, each proven to fail on old code.
- Live before/after on the harness: buy a service, get healed,
  travel out and back, ask for a shop where none exists, listen
  at the cellar door; 3 runs, leak set included, $3 cap. No leak
  increase; purse, HP, and clock match narration.
- Targeted suites plus `vite build`, throwaway databases proven
  before any suite runs. Zach runs the full gate.

## Fences

- Step 5 untouched. Prices/amounts from book or world rules;
  where none exists, state the starting proposal for veto, never
  present it as settled.
- Zach's rulings stand: failure has a reason, forgiving ends at
  level 4, adding detail fine, changing world details is not.

## Report

Handoff §3 format, plus: each gap closed with evidence, starting
proposals for veto, spend, builder choices with reversal costs.

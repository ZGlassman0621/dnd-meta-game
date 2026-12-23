# BRIEF — Remove dead screens (tertiary UI, job 1)

**Place this brief at:** `docs/pm/dead-screens/BRIEF.md`
**Report to:** `docs/pm/reports/dead-screens-REPORT.md`
**Run on Sonnet 5.6** — bounded removal with tests.

## Goal (in play)

Every screen the player can reach belongs to the MVP. Nothing
opens onto a dead feature, a half-built system, or a page from
the old interfaces that the new one replaces.

Zach ruled 2026-12-23: UI work before play, dead screens first —
anything the MVP doesn't touch.

## Background

Codebase audit UI map (2026-12-21): original dark dashboard,
secondary white paper, tertiary design covering roster, header,
sheet, pre-session, play, combat, death saves, level-up, rest,
states. Creator kept as-is. MVP: create, play A Most Potent Brew,
leave, return, loot, XP, level up, quests, companions, roleplay,
combat, memory. Non-MVP UI stripped, backend/data kept (standing
ruling).

Known dead: character-home tile grid, improvised questionnaire,
downtime-detected box, generation controls, meta-game page.
Parked post-MVP surfaces (library import, nicknames, commissions,
downtime/stats, backstory parser, campaign plan, journal, Mythic,
stronghold, Prelude, unreachable original pages) are not MVP.

## What to build

1. **Inventory every reachable screen/route** in the client.
   Classify: MVP (keep), dead (remove), parked post-MVP (remove
   from reach, keep backend/data), unsure (list for Zach, do not
   remove).
2. **Remove dead and parked from reach**: routes, nav entries,
   buttons, tiles. Backend routes and data stay unless a route
   exists only to serve a removed screen and removing it breaks
   nothing — list those, remove only with test proof.
3. **No dangling paths**: every remaining button leads somewhere
   real; no screen references a removed one; two Settings become
   one (keep the tertiary-intended one, state which).
4. **Tests**: client tests click through remaining navigation;
   removed routes proven unreachable; touched suites green,
   `vite build` passes. Throwaway databases proven first.
   Zach runs the full gate.

## Fences

- No redesign in this job; tertiary boards are the next jobs.
- Creator untouched. Play/combat/sheet behavior unchanged.
- Unsure means list, not remove. Zach decides borderline screens.

## Report

Handoff §3 format, plus: screen inventory table with verdicts,
unsure list for Zach, builder choices with reversal costs.

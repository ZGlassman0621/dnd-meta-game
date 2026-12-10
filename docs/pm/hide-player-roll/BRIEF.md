# Brief — Hide in a fight waits for the player's die

## Understanding required
Open the report with an Understanding section: solo D&D 2024 game, one human
player, AI Dungeon Master/companions/enemies, engine does rules math on dice
the player rolls. The engine never rolls for the player.

## Problem
A Hide (Stealth) in a fight, when the Dungeon Master passes no number from
the player, is still rolled by the engine. Same defect class as the Search
fix (search-player-roll, built 2026-12-10, version 1.0.252); reuse its
pending-check pattern.

## Required behavior
- Player Hide with no supplied number: engine asks for the player's d20
  (two dice where disadvantage applies, e.g. dim light sight-based rules as
  applicable to Stealth), waits, decides nothing until the number arrives.
- Order rule: when Hide and an attack arrive in the same message (e.g. rogue
  bonus-action Hide then attack), ask for Stealth FIRST and set up the
  attack only after Hide is settled, so advantage from being hidden is
  decided before the attack is framed. If the attack cannot wait, hold it
  pending the Stealth result; never resolve the attack first.
- Words or impossible dice re-prompt, matching other player checks.
- No difficulty number shown to the player. Math panel shows die + modifiers
  = total and outcome only.
- Companions/enemies: engine still rolls, unchanged.
- A number the Dungeon Master supplies when no Hide is waiting keeps the
  existing trusted route, as with Search.
- While a Hide roll waits, a repeated instruction changes nothing.

## Acceptance
Tests covering: ask with no die rolled; words; impossible die; failed and
successful Hide; natural 20/1; dim-light/disadvantage two-dice case;
Hide-then-attack same message resolving Stealth first with advantage applied
only on success; companion Hide unchanged; no difficulty number in player
text.

## Process
PC working copy at D:\DnD Meta Game\dnd-meta-game. Check out
phase-4-hybrid-combat and pull latest first; confirm pulled version in the
report. Run only touched suites. Report to
docs/pm/reports/hide-player-roll-REPORT.md. Place this brief at
docs/pm/hide-player-roll/BRIEF.md. Commit and push.

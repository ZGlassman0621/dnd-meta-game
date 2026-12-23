# BRIEF — Tertiary UI: the play path (UI job 2)

**Place this brief at:** `docs/pm/tertiary-play/BRIEF.md`
**Report to:** `docs/pm/reports/tertiary-play-REPORT.md`
**Run on Opus 5.6** — the play screen is the game's heart; wiring
bugs here break sessions.

## Goal (in play)

Zach walks roster → character → campaign → pre-session → play in
the tertiary design, start to finish, with no screen changing
look mid-journey and no function lost.

## Background

Design: `DnD Meta Game UI.html` on the PC (boards 1, 3, 4, 5, 5b,
5c, 6, 7, States; board 2 was the creator, kept as-is). Dead
screens removed (v1.0.299–300): four header links, one Settings,
brewery-only New Campaign. Zach's rulings: no Roll d20 button —
the player rolls their own dice, attack/damage boxes keep typed
dice; design text (1492 DR, Waterdeep) is sample text, screens
show the campaign's own date and place; creator untouched.

## What to build, in order

1. **Shell:** header/navigation and roster (boards 1, 3) in
   tertiary look; Settings overlay restyled to match, Delete
   Character kept.
2. **Character sheet** (board 3) and **level-up** (board 6),
   including finish-later if the design shows it.
3. **Pre-session** (board 4): conversation with the DM before
   play, bypassable with "sounds good" per standing design.
4. **Play** (board 5), **combat** (5b), **death saves** (5c),
   **rest** (7), **error/recap states**: story, typed dice boxes,
   party/conditions/inventory/notes panels, shop and haggling,
   recruit box, end-adventure choices, session rewards — gaps
   without boards get the tertiary look applied plainly, stated
   as builder choices for veto.
5. **Campaigns page/form** in tertiary look, brewery-only.

Every existing function on these screens survives the move.
Anything that cannot be carried over is listed, not dropped.

## Proof

- Client tests click the whole path: roster → sheet → campaign →
  pre-session → play → combat controls → rest → level-up.
- Live scene on Kimi: start the brewery, talk, buy rope, fight
  rats, rest — in the new screens, scripted player lines.
  $3 cap, leak set not required (no prompt change; if prompt
  text changes, leak set applies).
- Touched suites plus `vite build`, throwaway databases proven
  first. Zach runs the full gate and the :5173 walk.

## Fences

- Creator untouched. No rule, price, or prompt changes.
- Companions page/sheet redesign is the next job unless trivially
  carried by the shell; state which.

## Report

Handoff §3 format, plus: board-by-board coverage, gap screens and
how each was handled, functions not carried over, spend, builder
choices with reversal costs.

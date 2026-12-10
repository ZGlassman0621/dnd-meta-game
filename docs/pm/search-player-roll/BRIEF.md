# Brief — search-player-roll: a Search in a fight waits for the player's die

## Status
Prepared 2026-12-08. Not queued ahead of the current chain (Zach's full
gate on deity wiring, then the starting-gear component pouch audit, then
deeper deity parts 1 and 2). Release only when the project manager places
it; one job at a time.

## Background
Standing ruling (Zach, 2026-11-23): the engine NEVER rolls for the
player — attack, damage, saves, and checks are all the player's dice;
the engine calculates modifiers, advantage/disadvantage, and outcomes
after the roll. The math panel shows the engine's side, never a hidden
difficulty number.

The light-and-components report found one path that still breaks this:
a Search action in a fight, when no player number is supplied, makes
the engine roll the player's die itself — and in dim light it rolls
two. Found, not fixed, in that job. This brief closes that gap, the
same way the reaction-player-dice job closed reaction damage.

## What to build
1. **Search waits for the player's roll.** When the player character
   takes the Search action in a fight, the engine pauses at the same
   "waiting for your roll" step other player rolls use, takes the
   player's number, and only then resolves the Search. No path may
   substitute an engine-rolled die for the player's.
2. **Light still applies, on the player's dice.** Where dim light
   imposes disadvantage on the sight-based check, the player supplies
   both dice and the lower counts, exactly as the current engine roll
   behaves — only whose hand rolls changes. The room's light level
   stays an objective property of the room; the penalty stays on the
   character's Perception, never on the room.
3. **Follow the existing player-roll pattern** for everything around
   the roll: how the prompt is presented, how an impossible total is
   refused, how words instead of a number bring the prompt back, and
   what a held roll does over time. Do not invent a second pattern,
   and do not show a difficulty number.
4. **Do not touch the Perception bank.** The banked numbers rolled at
   the dungeon door (banked number plus two spares, read at −5 in dim
   light, passive Perception when the bank runs out) are a separate,
   settled system. If the current Search path reads or spends a banked
   number anywhere, name that in the report instead of changing it.
5. **Survey the siblings.** Check for any other in-fight path where
   the engine rolls a die belonging to the player character. Fix a
   same-family gap only if it is the same size as this one; anything
   larger gets named in the report, not built. Companions' dice stay
   engine-rolled; NPCs and enemies stay with the Dungeon Master and
   engine.
6. Change nothing else: no new Search mechanics, no light-model
   changes, no equipment, no deity data.

## Acceptance
- A Search in a fight with no number supplied prompts the player and
  does not resolve until the player's number arrives; no engine roll
  occurs on any branch.
- In dim light the player supplies two dice and the lower counts.
- An impossible total is refused the same way other player rolls
  refuse it; a valid total resolves with no difficulty number shown.
- The Perception bank's behavior is unchanged, or any interaction
  found is named in the report.
- Touched suites green. Tests on this path must model every branch of
  the supplied dice (both dice in dim light, refusal, valid total) —
  no asserting on a single unmodeled outcome.

## Report
Write `docs/pm/reports/search-player-roll-REPORT.md`, opening with an
Understanding section. Name the path that rolled for the player, how
the prompt now works, the dim-light behavior, any Perception-bank
interaction found, and every sibling player-die path checked with its
state. Builder runs only the suites this job touches; Zach runs the
full gate.

## Working copy
Follow the working-copy rule in force when this job starts: the Mac is
the working copy until the desktop returns December 9 (Zach,
2026-12-02); on or after the desktop's return the PC-only rule resumes
unless Zach says otherwise. Either way pull `phase-4-hybrid-combat`
first; main is stale, never use it.

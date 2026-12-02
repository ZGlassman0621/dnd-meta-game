# Reaction player dice — the player rolls reaction damage too

Job slug: `reaction-player-dice`. Source: the ancestry-feat-engine report's "Noticed, not fixed" — for reaction spells the engine rolls the player's damage dice itself (e.g. Hellish Rebuke's 2d10). Standing ruling (Zach, 2026-11-23): the engine NEVER rolls for the player — attack, damage, saves, checks, all of them. This job closes the reaction gap.

## Work

1. **Reaction damage waits for the player's roll.** When a player character's reaction spell or reaction effect deals damage (Hellish Rebuke and every sibling), the engine pauses at a "waiting for your roll" step like other player rolls, takes the player's number, and applies it. The math panel shows the engine's side as usual.
2. **Survey the siblings:** every place the engine rolls a die that belongs to the player character — reactions, opportunity attacks if any, concentration checks, death saves, crafting, cold saves. Fix same-family gaps in this job; anything larger gets named in the report. (Companions' dice stay engine-rolled; NPCs stay DM/engine.)
3. **Timeout behavior matches the existing player-roll pattern** — a held reaction roll behaves like any other held roll (no silent engine substitute).

## Gate

Builder runs only the suites it touches; Zach runs the full gate. Report to `docs/pm/reports/reaction-player-dice-REPORT.md`, opening with an Understanding section, listing every player-die path found and its state.

/**
 * Client-side MVP feature switches.
 *
 * The server has `server/config/featureFlags.js` for subsystems that cost
 * money or mutate the world. This file is the client equivalent for *surfaces*
 * — entry points that are built and working but deliberately not part of the
 * MVP.
 *
 * Same discipline as the server flags and CLAUDE.md rule 4: switched off, not
 * commented out and not deleted. The code behind a false flag still compiles,
 * still has its tests, and comes back by flipping one boolean.
 */

/**
 * The Prelude — a guided origin-story play session (6-step setup wizard →
 * AI-planned arc → DM play loop → handoff into the main creator with
 * race/subrace/theme/ancestry-feat pre-committed).
 *
 * OFF for the MVP. It is a second, longer path to the same destination, and
 * the MVP needs one obvious way to make a character. Nothing about it is
 * broken — it is scope, not quality.
 *
 * The client reads this flag nowhere. Since dead-screens (job 1) no screen
 * leads to the Prelude: the roster leaves out Prelude-phase characters. Its
 * components, `/api/prelude` and the rows are kept for its return.
 */
export const PRELUDE_ENABLED = false;

/**
 * The "AI Behavior" buttons (roster and app bar). A developer
 * diagnostic page, hidden from players (tooltip rewrite A-1 / D-1,
 * 2026-11-30). The page itself is intact.
 */
export const AI_BEHAVIOR_ENABLED = false;

# Report — downtime-wiring-fixes: make the downtime choice at session end actually work

## Understanding

**The project.** The DnD Meta Game is a solo D&D 2024 "forever game". One human player character plays in a persistent Forgotten Realms world, and an AI Dungeon Master (a local model) plays everyone else. The MVP is the core loop: create a character, play, leave, come back, and find that the world kept its state and moved on.

**This job.** When a session ends, the player should be able to choose downtime: say what their people do while they are away, and for how long. The work is scheduled, the clock jumps by that span, and the character is protected. The design existed, but three wires were missing (gaps G-4, G-5, G-6). This job connects them and builds no new downtime system.

**What I found in the live code** (the survey):

- **The flow.** The client's Complete Adventure button posts `/end`. The route calls `endSession`, which runs xp → downtime → domains → digest → sweep. The route then measures the days that passed and stamps the character's date. The short skip moves the clock inside the downtime stage, through `advanceDays`.
- **G-4 confirmed.** The route passed no roster, so the player's words were matched against an empty list.
- **G-5 confirmed.** The full path scheduled work and never called `advanceDays`.
- **G-6 confirmed.** The client posted no body, and `promptDowntimeOptIn` had no caller. The server already expected a shape, `downtimeChoice: { path, text, spanDays }`, so I used it unchanged.
- **What an assignment is.** It is one `entity_schedule` row: entity type, id, name, an activity picked by keyword, start and end day, and details that include `protect_entity_ids`.
- **What consumes it: nothing.** The session-end sweep only picks up companion rows whose details carry a `campaign_id`, and downtime rows carry none. The work exists and covers the right days, but it has no outcome. See "Needs a decision", item 1.
- **Steward.** No steward data exists, so the question says "Your steward asks".

**Where this differs from the brief:**

1. **Wiring G-5 alone would have left a bug.** If no time passed in play, the clock jump made `/end` take the session for a flashback (one dated in the past), so the span never reached the character's date. The short skip already had this bug: with no play time, a 2-day skip moved the character 1 day. I fixed both (fix-as-you-find-it).
2. **A session with nothing played** returns early, before the downtime stage, so a choice there would have been silently lost. It is now honoured.
3. **Roster meaning.** The brief says "their people" and the steward's question says "companions, NPCs, and yourself". Nothing in the repo says which NPCs a player may assign. I wired companions only (decision 2).

## Verdict

**BUILT + GREEN.** 273/273 files, 0 failures. All four named checks pass, and each fails against the pre-fix code.

## Per-item verdicts

| # | Check | Verdict | On pre-fix code |
|---|---|---|---|
| 1 | `[protect] GAP G-4: the player's downtime assignment for TEST_RL_D Mira is scheduled` | Passes | Fails (scheduled 0) |
| 2 | `[protect] GAP G-5: full downtime jumps the clock by its span, 5 days` | Passes | Fails (moved 0) |
| 3 | `[protect] GAP G-6: the client's end-session request can carry the player's downtime choice` | Passes. **Was a source check, now a behavior check** | Fails |
| 4 | `[protect] GAP G-6: the steward's downtime question is put to the player at session end` | Passes. **Was a source check, now a behavior check** | Fails |

G-4 and G-5 were already behavior checks; their assertions are unchanged. I only dropped "the route passes no roster" from G-4's message, because it is no longer true.

The two G-6 checks now run the client's own end-session code, with scripted answers in place of the browser's prompt, against the real route and database. One source check remains beside them: that the Complete Adventure handler calls that code and stops on Cancel. The suite has no way to render the component.

## Files changed

| File | New/Edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/routes/dmSession.js` | Edited | 247,508 | `a94db47d11454180791567cd1f91ab763df65a5b1b7269bfd815285a1f2d7f7c` |
| `server/services/downtimeService.js` | Edited | 6,761 | `4bd0691d20c90998b5283f8fe28a2147d05b1d08eb2091199bc4c215cfe4d6c6` |
| `server/services/sessionEndService.js` | Edited | 13,719 | `fc2f41e2d5e05af79d00804220a51f7aaac60273b53b2e86ea4bf676c40d9f24` |
| `client/src/components/DMSession.jsx` | Edited | 130,416 | `2de3df0f7903971f67f64c7b530ee9d2e8c700607bd71c125fdfc8d5e244e964` |
| `client/src/components/sessionEndDowntime.js` | New | 1,681 | `82034e08486ee08061bc4b2bd2c8519496b5f9cab2b2a7f487ce6e7709c7497a` |
| `tests/return-loop.test.js` | Edited | 53,615 | `75c99bf8c26dba1665befbc9fa2fcaac8bb8b77c8f412db2f34bea8dc272c79e` |
| `package.json` | Edited (1.0.230 → 1.0.231) | 1,398 | `59cf830c2b61a6ebf67c7a8850106594ab99a1dc1853c91c6323c70ad2541005` |
| `client/package.json` | Edited (1.0.230 → 1.0.231) | 427 | `92d818f745a026843951f0d0ea627defb1af2ba8afa08013c16dd4d6454d07f4` |
| `docs/pm/downtime-wiring-fixes/BRIEF.md` | New (the brief as given) | 10,175 | `14871fa5b24ded3d57e1cb052d2205fb7df3e364c4f14236b71a7ae1401321da` |

No migration. No return-summary storage. The places-changing call site is untouched. `HANDOFF.md` in the repo is identical to the one attached.

## What was built (in play)

At **End → Complete Adventure**, the steward now asks: "What should everyone be doing while you're away?" You answer in your own words, then say how many game days you will be gone.

- Each free companion you name has that work scheduled over those days.
- The world clock and your character's date move forward by the span, and the end screen says how many days passed.
- A blank answer or "I'll be right back" is an ordinary end: nothing scheduled, no downtime clock jump.
- **Cancel** at either question takes you back to the session without ending it.
- If the question can't be fetched, nothing is asked and the session ends normally.
- Your character's HP, gold, gear, death saves, conditions and location are untouched.
- A companion still away on unfinished work is not given a second assignment.

**The server refuses a choice it can't honour** (no length, a length that isn't a whole number of days of 1 or more, or an unknown kind of downtime). It answers 400 and leaves the session open, before anything is changed. Before this job, an unknown kind was treated as full downtime.

## Test results

- **Full `npm test` (PC):** Files **273/273 green**, **20,668 passed, 0 failed**. The runner retried `mechanics-hooks-always-prepared.test.js` once after a Windows native crash (the retry passed). It counted `npc-banks`, `roll-request` and `xanathar-names` as `pass*` (exit crash after all assertions passed). These are the known Windows runner cases.
- **`return-loop`:** **112 passed, 0 failed** (was 85 passed / 4 failed of 89).
- **Siblings:** `session-end`, `clock-unification`, `rest-time`, `schedule` (9/9), `session-end-world-tick` (38/38), `rest-consolidation-client` (42/42) and `rest-calls-client` (58/58) are all green. Those without a count print none in the runner's summary line.
- **Client build:** `npx vite build` succeeds. **Lint** on the three server files: 0 errors (27 warnings).

**Pre-fix proof.** I kept the new tests, restored the four source files from `21be7db` and removed the new client file. Result: **90 passed / 22 failed** of 112. The four named checks are among the 22. The other 18 are the new checks:

- the work exists once as asked;
- the work covers the skipped days;
- the route moves the clock by play plus the span;
- an empty answer does not count as a choice;
- four refusals (three of these four failed only because the first bad request had already ended the session; run in that order, they don't independently prove the old behavior);
- no-play-time date, for both full downtime and the short skip;
- nothing-played session;
- the client's answer shape, four no-downtime answers, the offline case, and the button wiring.

The fixed files were then put back. The guards (protection, no double-booking, flashback, refused choice moves nothing, no choice moves no clock) pass on both versions, as guards should. "Not double-booked" passes on old code only because the old code scheduled nothing.

## Cost and usage

Unknown. Not measurable from inside the session.

## Not done / still open

1. **S-1, the return summary:** not built, per the fence.
2. **Names must match in full.** The existing parser looks for the companion's full name. If the companion is "Mira Stoneford", "Mira scouts" schedules nothing, and the player isn't told. I did not change the parser, because short-name matching is a design choice ("Old Tom" would match "the old ford"). See "Needs a decision", item 2.
3. **Assigning yourself or NPCs does nothing.** The steward's question invites both, but the PC is never scheduled (the suite asserts that) and NPCs are not on the roster.
4. **Flashback plus downtime.** If the session was dated in the past, the world clock jumps but the character keeps the flashback's date, and scene evolution is not evaluated for that jump. The short skip already did the same. Left as a rare edge.
5. **A crash in the middle of the downtime stage** (after the jump, before it is recorded), followed by ending the session again, could apply it twice. The short skip has the same exposure. Left as a rare edge.
6. **No cap on the span.** No design names one, so I did not invent one.

## Decisions made (reversible, for veto)

1. **The question uses the browser's own prompt box, twice (words, then days).** It is the smallest change, adds no modal design, and the crafting roll already works this way. It is plain; the interface build replaces it. *Reversal:* one function, `askDowntimeChoice`.
2. **The roster is the character's companions** (active, or away with their work come due). NPCs are left out because the DM controls every NPC. *Reversal:* one query in `downtimeRoster`.
3. **The length is asked separately** rather than read out of the player's sentence. A misread number would jump the clock irreversibly. The second question's wording, "How many days will you be gone, in game time?", is mine. *Reversal:* small.
4. **The short skip is not offered in the question,** because the existing wording doesn't offer it. The server still accepts it. *Reversal:* small.
5. **Work is scheduled first, then the clock jumps,** so the work covers the skipped days. In-flight work that comes due during the span resolves in the same session end, as it already does for the short skip. *Reversal:* swap two lines.
6. **Refuse bad choices with 400.** *Reversal:* one block in the route.
7. **The nothing-played session honours the choice** through the downtime stage only: no XP, no sweep. *Reversal:* one block in the route.

## Needs a decision

None of these block the job. Items 1–3 look like Muse's, unless Muse sends them on to Zach.

1. **Should finished downtime work have an outcome?** Today, a companion who trained for 10 days comes back with nothing: no story, no result, and the schedule row stays "active" though its dates have passed. Checked: adding the campaign id to the row would make the existing session-end sweep resolve it at once, with a model-written outcome and a reunion line. That is a narrative summary on return, which this job's fences exclude, so I did not.
2. **Should a first name be enough to assign a companion, and should the player be told when a name wasn't recognised?** Today it takes the full name, and a miss is silent.
3. **Should downtime count as days without food and water?** Hunger and thirst are worked out from the date, so a character with a recorded last meal is described to the DM as hungry or dehydrated after a long downtime. HP is untouched, and exhaustion from it is off in the MVP (`SURVIVAL_DAY_CHANGE`). If that flag and the living-world tick are both turned on, downtime may cause exhaustion, against "character protected". Found by reading the code; not tested.

**Zach:** only the gate.

## Verification evidence

- **Commit:** `a2c619b` on `phase-4-hybrid-combat`, parent `21be7db`, PC repo `E:\DnD Meta Game\dnd-meta-game`. The report commit follows it. Hashes are in the table above.
- **Gate:** `npm test`. Expect 273/273 green with 0 failed (the passed total drifts a little with `pass*` files).
- **Single suite:** `npm test return-loop`. Expect 112 passed, 0 failed.

**Final-test steps (:5173, when the whole build is ready).** Not run here, per Zach 2026-11-24.

1. Play a session with a companion in the party and note the date. Choose **End → Complete Adventure**. The steward's question appears.
2. Press **Cancel**. You are still in the session and nothing ended.
3. Choose Complete Adventure again. Answer "`<companion's full name>` trains with the guard", then type `5`. The session ends and the summary says the days that passed, including the 5.
4. Return to the character. The date is 5 days later than where play stopped, and HP, gold and gear are as you left them.
5. In another session, answer "I'll be right back". No length is asked, and no downtime days are added.
6. In another session, type `abc` for the length. It asks again.

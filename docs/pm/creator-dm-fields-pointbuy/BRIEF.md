# Creator fields reach the DM, and Point Buy can't lock up

Job slug: `creator-dm-fields-pointbuy`. Status: **APPROVED — build after `light-and-components`** (one job at a time; courier this when that report lands). Source: Claude Design's code findings relayed by Zach 2026-12-03, verified by the PM against the live build at commit eabe7c2 the same day. Zach's direction (2026-12-03): players fill in as much or as little of the story as they like — more is better, as long as it gets to the DM. Connect the five fields below to the DM prompt. Appearance fields stay required. Consider prompt length, since long entries all add to what the local model has to read — and never silently cut off what a player wrote.

## Goal in gameplay terms

Two things. First, a player can never get stuck in Point Buy: if they switch into it carrying scores that cost more than 27 points, they can always lower scores to climb back under the budget, and the screen tells them plainly how far over they are. Second, everything a player writes about their character's people and story actually reaches the Dungeon Master in regular play — their allies, their enemies, their organizations, their other notes, and their build — so the DM can use those people and details instead of inventing around a blank.

## Background (verified 2026-12-03 at eabe7c2)

**Finding 1 — Point Buy lock-up, confirmed in code.**
- `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` line 796: `setMethod` switching to Point Buy keeps any score in 8–15 with no budget check. Six 15s entered under Manual carry over at a cost of 54 of 27 points.
- Same file line 832: `setBaseScore` in Point Buy mode returns early whenever the resulting cost exceeds 27 — including for a *decrease*. Once over budget, no edit is accepted; the player is locked until they switch methods.
- `server/routes/character.js` line 985: the server also rejects a point-buy total over 27 at commit. That server check is correct and stays.
- The points display already computes points left (27 minus spent, line 433) and shows it (line 979), so an over-budget state currently reads as a negative "points left" — the fix should make "points over" readable, not just negative.

**Finding 2 — five creator fields never reach the DM in regular play, confirmed in code.**
- The fields are saved: `server/routes/character.js` persists `organizations`, `allies`, `enemies`, `other_notes`, and `physical_build` on the character.
- The regular-play character block in `server/services/dmPromptBuilder.js` (lines 298–320) includes alignment, faith, lifestyle, age, height, weight, hair, eyes, skin, personality, ideals, bonds, flaws, and backstory — and none of the five fields above.
- `physical_build` (the creator's required "Build" field) is used only in the Prelude (`preludeService.js`, `preludeArcService.js`, `preludeArcPromptBuilder.js`), never in regular play.
- Two details to handle: the prompt's existing "Build:" line (line 303) is height and weight, not `physical_build` — don't end up with two confusing lines under the same label. And the prompt already instructs the DM to "Know who the character's allies and enemies are" (line 1218) while never supplying the ones the player wrote.

## What to build

1. **Point Buy budget applies to increases only.** In `setBaseScore` Point Buy mode: a change that lowers the total cost is always accepted; a change that raises the total cost is accepted only when the resulting total is 27 or under. A player who switches into Point Buy over budget can always lower their way back under. Do not reset or clamp scores on method switch — the player's numbers stay theirs; the fix makes the over-budget state recoverable instead of forbidden.
2. **Show points over plainly.** When the total cost exceeds 27, the points line says how many points over the player is (for example "27 points over"), in the creator's existing plain style. At or under budget it keeps reading as points left.
3. **Five fields into the regular-play DM prompt.** In `dmPromptBuilder.js`, add `allies`, `enemies`, `organizations`, `other_notes`, and `physical_build` to the character block, each included only when non-blank, labeled plainly (Allies, Enemies, Organizations, Other notes, Build). Resolve the existing height/weight "Build:" label so the player's physical build and their height/weight both read clearly with no duplicate or misleading label. The Prelude prompt already carries `physical_build` — leave the Prelude as it is.
4. **Prompt length: measure, report, never truncate silently.** These fields can be long, and every character of them is read by the local model on every turn. Include them in full — do not cap, trim, summarize, or cut off player text anywhere in this job. In the report, state the character block's size before and after with a realistic long-entry example (for example five fields of a few hundred characters each), so the cost is visible. If you judge a cap necessary, stop and name it as a decision for Zach in the report — do not implement one.

## What NOT to touch

- The creator redesign — still in mockup, not part of this job. No layout or flow changes beyond the points-over wording in item 2.
- Appearance fields stay required at creation (Zach, 2026-12-03). Do not make any required field optional, or any optional field required.
- The server's commit-time rejection of point-buy totals over 27 (`routes/character.js` line 985) — correct as-is.
- What's saved: no schema or storage changes; the five fields already persist.
- The Prelude prompt builders — `physical_build` already reaches the Prelude DM there.

## Acceptance criteria (observable, with numbers)

- Reproduce the lock-up first, then show it gone: enter 15 in all six scores under Manual, switch to Point Buy (54 of 27), lower any score — the change is accepted; lower again — accepted; try to raise a score while still over 27 — refused. The screen shows the points over while over budget.
- A test builds the regular-play DM prompt for a character with all five fields filled and shows each field's text present; the same character with the five fields blank shows none of the five labels. (Zach's done-when, 2026-12-03.)
- Existing behavior holds: a normal Point Buy build (cost ≤ 27) still commits; an over-27 build is still refused by the server at commit; the fields that already reached the DM (alignment through backstory) still do.

## Gate

Builder runs only the suites it touches; Zach runs the full gate on the Mac (the Mac is the working copy until the desktop returns December 9 — build, commit, and push from the Mac; do not wait on the PC version for anything). Pull `phase-4-hybrid-combat` first; main is stale, never use it. This job starts only after `light-and-components` is built and pushed. Report to `docs/pm/reports/creator-dm-fields-pointbuy-REPORT.md`, opening with an Understanding section, including the before/after prompt-size figures from item 4.

## Decisions already made

- Players write as much or as little story as they like; more is better as long as it reaches the DM (Zach, 2026-12-03). The five fields connect to the DM prompt; appearance fields stay required.
- Never silently cut off what a player wrote (Zach, 2026-12-03). Prompt length is measured and reported, not solved by truncation.
- The Point Buy fix shape is Claude Design's suggestion, adopted by Zach's relay (2026-12-03): budget limits increases only; show points over.
- Nothing mechanical is narrative-only (Zach, 2026-11-08) — a saved field the DM never sees is that shape.

# Report — in-session-memory: a person remembers what they were told

2026-12-18. Brief: `docs/pm/in-session-memory/BRIEF.md`. Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.

## Understanding first

The DnD Meta Game is a solo D&D 2024 campaign game. One human plays one character, an AI Dungeon Master voices everybody else, and the engine owns the dice, the rules and the record. Its promise is that people remember you. They did across sessions, but not inside a long one: somebody speaking was given only the last 40 messages they had heard, so a horse named on turn 1 was gone by turn 50. This job makes what a person was told earlier in the session reach their later turns, without giving anybody what they could not have heard, and without the prompt growing without limit.

**Where the brief and the live code differ. None stopped the build:**

1. **The recall ledger could not carry this.** It holds only what the engine itself saw happen (meetings, quests, promises, items). A horse's name said in talk is in none of it. What does hold it is the stored session history, where each message already records who was there. The carry-over reads that. No new table, store or summary was added.
2. **The invention fence still has the last word on some questions**, and on those the carried words are not used (open item 1).
3. `docs/pm/HANDOFF.md` asks for the full suite and names an `E:` path. The paste-in asks for touched suites only, on `D:`. Followed the paste-in.

## Verdict, one line

**BUILT + GREEN on the touched suites**, and the live 200-turn run recalled 6 of 6 (**$2.33 of the $5 cap**). The full `npm test` gate is Zach's.

## What this means (headline findings)

- **The finding is fixed in the case that was reported.** At turns 50, 100, 150 and 200 Odile gave both the horse's name and the lost brother's name. Before, the live run of the kimi-integration job scored 0 of 4.
- **Pronoun-and-epithet asks worked.** "The old girl I rode in on, what did I call her?" (turn 120) → "Thistlewick". "My lad of a brother, the one the water took" (turn 180) → "Aldous".
- **The prompt stops growing.** The carry-over is capped, and reached its cap near turn 100.
- **It is not total memory.** It holds about 30 remembered things, chosen by fixed word rules. In a very talkative session some are left out, and some ways of saying a thing are not picked up (open items 2 and 3).

## What was built (in play)

When you speak to somebody, they now have, besides the recent talk:

- **What you told them or said in front of them earlier this session**, in your own words. Lines that tell something (a name, family, a promise, a debt, a hurt) are kept ahead of passing detail. Questions and plain actions ("I sit by the fire") are not kept.
- **What they themselves pledged aloud to you** ("I will keep the back room for you until Friday").
- **Only what they could have heard.** If they were somewhere else when you said it, they never get it. If you whispered it or said it privately to somebody else, it is not carried to them, even if they were in the room.
- **The record still wins.** The words are handed over as things that were said, not as proof. Nothing the narrator described and nothing a model summed up is carried.

**Technical shape.** `heardEarlier` in `campaignKnowledgeService.js` picks whole records from the stored messages that are not already in the prompt, within `MAX_CARRY_TOKENS` (900). It is added to the player's message for that one turn and never stored. The message tag gains `a` (who was spoken with). The call log records counts only: carried, omitted, tokens.

## Prompt size and cost across the long session (live, measured)

| Turn | Input tokens (provider) | Carry-over tokens (estimate) | Things carried | Left out | Cost of that turn |
|---|---|---|---|---|---|
| 50 | 19,861 | 379 | 12 | 0 | $0.0127 |
| 100 | 20,364 | 863 | 29 | 0 | $0.0129 |
| 150 | 20,388 | 889 | 32 | 9 | $0.0118 |
| 200 | 20,397 | 900 | 31 | 28 | $0.0116 |

- **No unbounded growth:** 33 more tokens from turn 100 to turn 200.
- **Cost per 50 turns:** $0.53, $0.57, $0.59, $0.59. **About $0.0116 a turn**, against $0.0102 in the kimi-integration long run. The scripts differ a little, so read the difference (about 14%) as approximate.
- **Speed:** 11.1 s mean, 16.3 s p90; no upward drift. 200 turns, 0 failed, 0 fallbacks.
- This run told something new every fourth turn, so the cap was really pressed. Run with `npm run test:kimi-stress -- long 200`.

## Test results

Touched suites only; Zach runs the full gate.

| Suite | Result |
|---|---|
| `in-session-memory.test.js` (new) | 26/26 |
| `campaign-secrets.test.js` (secret locking) | 167/167 |
| `protected-turn.test.js` (invention fence) | 74/74 |
| `recall-in-play.test.js` | 55/55 |
| `campaign-rolling.test.js` | 164/164 |
| `campaign-fill.test.js` | 204/204 |
| `campaign-play-slice.test.js` | 161/161 |
| `kimi-voice.test.js` | 85/85 |
| `turn-e2e.test.js`, `reactions-turn-e2e.test.js` | 51/51, and green (own summary format) |
| `turn-write-ordering.test.js` | 7/7 |
| `combat-loop-fix.test.js` | 82/82 |
| `context-bounds.test.js` | 31/31 |

**Reproduced first:** the new test was run before the fix and failed (horse and brother missing from the prompt at turns 100, 150 and 200, and no carry-over at all). The test stubs the model, so it proves what reaches the prompt; the live run shows what the model does with it.

**What the new test covers:** the 200-turn horse scenario; a pronoun-and-epithet ask; told while the listener was away; whispered with a bystander present; said aloud with them present; a person's own pledge; narration, engine notes and questions left out; whole records with an omitted count; counts only in diagnostics; nothing stored in history.

## Cost and usage

- **Live voice spend:** $2.33 of the $5 cap (one run).
- **Claude Code session cost:** not measurable from inside the session.

## What was NOT done / still open

1. **Some direct questions are answered from the engine record only.** When a question names another person on record, an object the record knows, or a recorded promise, debt or job, the invention fence answers it, and words said in talk are not used. Example: "What did I tell you about Hal Brannock?" can get "That I do not know" although they were told. A test pins the current behaviour. Not changed, because the fences were not in this job.
2. **The cap leaves things out.** At turn 200, 28 things said did not fit. Kept first: what shares a word with the question, then lasting things, taking the newest and oldest in turn. So something from the middle of a talkative session, asked about without its own words, can be missed. The horse was told on turn 1, which is a favourable place.
3. **Word rules miss some phrasings.** "I gave her my ring" or "I left the key under the third step" may not be kept once older than the recent talk. Widening this is a matter of rules in one place.
4. **What only the narrator described is not carried** (an injury or a place mentioned in narration). Those the engine records still arrive through the recorded past. Carrying narration would let made-up detail become memory.
5. **Narration with nobody speaking is unchanged.** It still relies on the rolling summary.
6. **Whispers inside the recent talk are unchanged.** Before this job, anybody in the room already got the recent messages, whispers included. The new carry-over respects privacy; the recent history does not.
7. **No :5173 browser check.** No screen changed.
8. **Migrations 130 and 131:** this job adds none. The server was not started on the real database, so no backup was taken. Back up before the first start, as the standing warning says.

## Decisions made inside the brief's latitude (reversible, for veto)

1. **Cap of 900 tokens** (recall has 1,200). *Reversal:* one constant, `MAX_CARRY_TOKENS`; each extra 900 costs up to about $0.002 a turn.
2. **The player's words are carried verbatim; a person's only when they are pledges in quotes.** *Reversal:* the `PLEDGE` rule.
3. **Being in the room counts as hearing**, as the game already rules, except for words marked private (whisper, in confidence, quietly tell). *Reversal:* `PRIVATE_WORDS`.
4. **Protected turns get no carry-over**, since the engine states that answer itself. *Reversal:* drop the `!fence` condition; open item 1 would also need the fence changed.
5. **Both ends of the session are preferred under the cap.** *Reversal:* `fromBothEnds`.

## Needs Zach's decision

1. **Should a question about something you only said in talk be allowed past the invention fence?** Today, "What did I tell you about Hal Brannock?" is treated as a question about Hal, answered from the engine record, and can come back "That I do not know". Letting the fence use your own earlier words would fix that, at the risk of a person repeating your claim as if it were true. Checked: `protectedTurnService.js`; the last check of group 2 in `in-session-memory.test.js`.

## How to verify

- **Commit:** `9b7fecf` (the build; this line was added in the commit after it), on `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`.
- **Gate:** `npm test` (full). Key suite: `npm test in-session-memory` → 26 passed.
- **Back up first**, then `npm run backup` / `npm run dev`.
- **:5173:** in a campaign with somebody present, tell them something ("my horse is called Thistlewick"). Play more than 20 further turns in their company. Ask them what your horse is called.

## Files changed

No migration. No schema change.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `server/services/campaignKnowledgeService.js` | edited | 30120 | `5906c398b881e5c443ffbb27fe663c1555d5b410d1d55a4bec2bb2f0314c502b` |
| `server/routes/dmSession.js` | edited | 288275 | `764fc3fb2951330163a158b22f1d1e8183f5ff378e0c4d348a3ad814fa63ccac` |
| `tests/in-session-memory.test.js` | new | 11476 | `f24702681f625b52116d027fab6efa0407fcb49c445fe2cf3c9a058d02454b19` |
| `tests/live/kimi-stress-live.mjs` | edited | 29303 | `7943009002aef9c8ab9ec4104c8f67ab80795396cccb9ce4337bb7efe60d8f0f` |
| `CLAUDE.md` | edited | 51838 | `ac800ab5a9be5ed9ce582f60fe18c5cbbfd60202a85591d5dda4db7f6dd6715c` |
| `package.json` | edited | 1818 | `b72e244b15851d318703cef98760d4f90f4b8e9dda27e0df4d5df031bb1fdf7b` |
| `client/package.json` | edited | 427 | `73ba80bcc7bb4cd65ff1bf40b288d57f71d747603bd7b16807750005fe5892f0` |
| `docs/pm/in-session-memory/BRIEF.md` | new | 3136 | `c6f1100b2e1dcdc7cbc0c6d655a8343cb40e61489b179226faefc87c2d8adb03` |
| `docs/pm/reports/in-session-memory-REPORT.md` | new (this file) | — | — |

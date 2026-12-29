# Report — companions-followup: called away by their own quest, shaded answers, hook fix

## Understanding
A solo D&D game where an AI Dungeon Master (DM) plays everybody except your hero, and an engine keeps the rules and the record. This job settles three things left from the companions review: one exception to how companions leave, how recruiting odds behave, and a crash in the guard that protects the real game files.

Differences from the live code:
- Nothing recorded a quest calling somebody away, so there was nothing to make an exception of.
- The DM could throw the recruiting die when you had not asked and nobody had offered.
- HANDOFF says to push; this job says not to. Nothing is pushed.

## Verdict
**BUILT + GREEN** on the touched suites. Zach's full `npm test` is the gate and is not claimed here.

## What was built (in play)
- **Called away.** When the story means a companion has to go after what they want, no argument keeps them. You see it coming twice first, the second time said aloud. It never happens in a fight. No quarrel is needed. You learn what it is for only if they tell you or you work it out.
- **Coming back.** While the quest is unfinished, asking them back gets "cannot come yet", with no die. Once it is done or has come to nothing, they can be asked as before. A companion you sent away yourself is not held back this way.
- **Shaded answers.** The four answers stay in even quarters. Where the die lands inside a quarter changes how it is said: a low "no" is firm, a high "no" is a near thing. Asked again with nothing changed, they say it the same way. You never see the number.
- **No die unasked.** It is thrown only when you are asking. Somebody who offers themselves and is accepted still joins with no die.
- **Hook.** A command with a lone `[` no longer crashes the file guard. A wildcard such as `local.d[b]` is still refused.

## Test results
The full suite was not run. Each line is one `npm test <name>` run; all passed, none failed.

| Filter | Files | Assertions |
|---|---|---|
| companion | 8/8 | 301 |
| campaign | 12/12 | 2616 |
| marker | 12/12 | 421 |
| integration | 1/1 | 481 |
| turn | 8/8 | 427 |
| loop | 4/4 | 330 |
| prompt | 9/9 | 288 |
| roleplaying | 1/1 | 152 |
| safety-hooks | 1/1 | 129 |
| session | 7/7 | 126 |
| dead-screens | 1/1 | 86 |
| two-requests | 1/1 | 80 |
| revival | 1/1 | 79 |
| migration | 4/4 | 62 |
| dming-guidance | 1/1 | 46 |
| sql-columns | 1/1 | 4 |

Some files match more than one filter, so the rows do not add to a unique total. `npx vite build` passes. ESLint on the company services: 0 errors, 1 warning in a file this job did not change.

**A test that failed at random, fixed.** `companions-systems` group 15 failed about 1 run in 10, also on the untouched previous commit. It called a function that never makes the party's rescue roll, so the companion's own 10% roll was left to luck. It now calls the fight check and confirms the party's roll is made. 25 runs in a row passed.

**Throwaway database.** `local.db` was `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before and after. Migration 150 has not run on the real game; it will when the server next starts.

**Test hook.** It stopped one command of mine, an editing script run through a variable path. Nothing in it ran. I reran it in the form the message prescribes, with the database pointed at a temp file.

## Not done / still open
- **Not played live.** No model was called, so whether the DM uses the call well, and how the shades read, is untested.
- **The DM decides when a quest calls.** The engine does not check the reason against the story; the two signs are the safeguard.
- **The DM decides when it is done.** If it never marks the quest finished, that person cannot be asked back.
- **The "were you asking" check is loose.** It looks for words such as come, join, travel or party in your last three messages. Unusual phrasing is refused, and you would ask again more plainly. Common words can let an unprompted die through.

## Decisions made (reversible, for veto)
| Decision | To reverse |
|---|---|
| A call needs two signs; closeness does not add more | one constant |
| While still with you, a call can only end by being achieved; if you help them finish it before they go, they stay | a few lines |
| No asking them back until the quest is achieved, blocked or outgrown | a few lines |
| Three shades in each quarter | text only |
| An offer throws no die | small change, see below |

## Needs Zach's decision
1. **When a companion or stranger offers to join and you say yes, should any die be thrown?** Your note read "only triggers on recruit attempt or NPC brings up". I read it as: an offer is already a yes, so nothing is rolled, as before. If you meant an offer should also roll, say which answers it can give.

## Cost and usage
No live model calls, $0 in game spend. This session's share of the $30 plan cannot be measured from here.

## How to verify
1. `npm test` in `D:\DnD Meta Game\dnd-meta-game`.
2. `npm run backup`, then `npm run dev`, and open `http://localhost:5173`. Migration 150 runs at this start.
3. In **Play**, ask somebody along, then ask again at once: same answer, said the same way.
4. The quest exception depends on the DM raising it, so it is checked by test group 18 of `companions-systems`.

## Files changed
Branch `phase-4-hybrid-combat`, build commit `20ac8c1d05c213c8688cadc4af38a7d34edc8c74`, version 1.0.326, one migration (150). Start commit `6a5511325816cf2493bcdec1737ee57564d002c2`; `git pull` found nothing newer. This report is in the commit after the build commit. **Not pushed.**

| Path | Bytes | SHA-256 |
|---|---|---|
| `.claude/hooks/protect-files.mjs` | 9253 | `759e544e0634b025606b62547623569d53ad47f5d7dcd4ed5d3262e085d9e24b` |
| `COMPANIONS.md` | 17011 | `dc3d1bdb1a768abfac930bc4556d231b330b52e2d4d304e809753336346b0343` |
| `client/package-lock.json` | 57499 | `21af13cfa7d2629152182157e798962950818abb7d1bf88e22012f67a2133ea9` |
| `client/package.json` | 427 | `10f58b2dea1ae460bebb7ba770c7cafa018a7ae7d66c984cf39b95fb2bc2b45f` |
| `docs/pm/architecture/loop-and-rewards.md` | 13411 | `2c98f40d36a5e323c161f2ccc81df2700782e0ab53eee8b45d25aee015249033` |
| `docs/pm/companions-followup/BRIEF.md` (new) | 385 | `849e8cc1c7cdfb397d04bb3b94ed1f85e885b8028b12e11a686ce96a5a3a9fcb` |
| `package-lock.json` | 124787 | `ecc14f2d5ed33d7153438332461961f6a39e97d45341661aecf89c26c433237f` |
| `package.json` | 1912 | `bc659e6f8e99eadcb18c19a228d4d3907543a141e6c8f176e8fda7a2f28c3f3e` |
| `server/migrations/150_companion_quest_call.js` (new) | 760 | `4c75d99a7c01794693a85496c736fb3657c0b6faedb59702f917d147a6363be9` |
| `server/services/companionGoalService.js` | 12629 | `2777c28599b89f976e603b8153d93837c4d4c144e3f850675b598db0e2be0cf8` |
| `server/services/companionStayService.js` | 33411 | `b0254349c542a90ef95a35699ce33d22ce18289a6557257b844f6e5b8675232b` |
| `server/services/dmPromptBuilder.js` | 237357 | `fe71a47b1a639de0c0018b4cdc17390bf4d2ee3c701ad83ed5d38602ab118364` |
| `server/services/markerSchemas.js` | 94343 | `99c743d064b58d254596ba66eb07933c5c3eee25010d75c984da5ad931ce930b` |
| `server/services/recruitmentService.js` | 29472 | `a7621ffee6afca30a4dec7f57fbfb6c35c0bea982a9cacb228a160594db68a6c` |
| `tests/companions-systems.test.js` | 33430 | `1c7445cdac528294da0fbaf882a7a3e7e7ed076311f86fb60df3f774fc8fb3a0` |
| `tests/safety-hooks.test.js` | 10350 | `8591cadbf3ebe210ee1753784cb0848d459e5e22216e7f472fff363611980398` |

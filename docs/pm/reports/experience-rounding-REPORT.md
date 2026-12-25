# experience-rounding: report

## Understanding first

A session's experience total was rounded up to the next 50. Zach ruled it goes to the nearest 50. Only that rounding changed. The six experience proposals are kept as built.

Two things follow from "nearest":

- **A total can now come out lower than what was earned**: 220 is paid as 200.
- **A total exactly halfway goes up**, so 75 is still paid as 100 and 225 as 250. The brief does not say which way a half goes; rounding it up is the ordinary convention.

## Verdict

**BUILT + GREEN** on the builder's run of the touched suites. `npm test` has not been run.

- Start: `abdd4f1`, version 1.0.306, branch `phase-4-hybrid-combat`, after `git pull` (already up to date).
- Change commit: `a87f09fac2ff1e981da07775c7d2fffcb8d9a41d`, version 1.0.307, in `D:\DnD Meta Game\dnd-meta-game`. **Committed, not pushed.** No migration.

## What was built

- The total is rounded to the nearest 50. Companions still take their full, half or fifth of that same total.
- A quest finished on a high is still counted as Deadly only when that alone reaches the next level, judged by the new rounding.
- The DM's read-back and the end-of-session page now say "rounded", not "rounded up".

## Test results

Throwaway database: `tests/throwaway-db.test.js` passed 3 of 3, and `local.db` hashes `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`, as before.

| Suite | Checks |
|---|---|
| `xp-service` | 27 of 27 |
| `session-xp-once` | 30 of 30 |
| `return-loop` | 112 of 112 |
| `experience-log`, `experience-telling` | 84 of 84 |
| The seven session suites | 7 of 7 files |
| `level-up-choices-carry`, `level-up-off-by-one` | 64 of 64 on rerun |

`level-up-choices-carry` failed one check once, "test characters removed" (its own tidy-up), and passed 34 of 34 in three reruns.

The client builds. The pace simulation gives the same table as before. No live scenes and no spend: no rule the DM plays by changed, only one word in the read-back facts.

## Decisions made (reversible)

- A half goes up. To change it: one line in `server/services/xpService.js`.
- A total under 25 would now round to nothing. No benchmark is below 25, so this cannot happen with the current table.

## What was NOT done

Nothing from the brief. The pages were not looked at in a browser. The earlier report still describes rounding up, as it was then.

## Needs Zach's decision

Run `npm test`.

## Verification evidence

| File | SHA-256 |
|---|---|
| client/package.json | `dedf525aec70223c01d229576623e1bbf886cbef208c1997cf4774c35991def9` |
| client/src/components/SessionRewards.jsx | `9069fbb7183a1a45947cdde90e4834432d67660b51c4250dbd810283d9612a22` |
| docs/pm/experience-rounding/BRIEF.md | `9559347236e7987f13b5758152b7da8eff42812167538915d8762966eb83cda9` |
| package-lock.json | `cb97f9e7ba1fedcc69474d899fdf086216721bcad224eedcb00316b773b460ad` |
| package.json | `ca24d1c4f5fee86b9519bdf492005b831369e13389ae1ce42ffa0ec0f26b2311` |
| server/services/experienceTellService.js | `ebc9a975c9143594b1af7997e70a775b5acdb20c178b6f97454f1fc8328f3fa6` |
| server/services/xpService.js | `0b748f577449ef01611ac67b45378385d9af956280bbf1571bb388b3eeace186` |
| tests/helpers/payQuest.js | `7fb4bdb80339371224f23a6e2aeab73371ac77fdb46e8371dbeb2b1a528e05d3` |
| tests/return-loop.test.js | `b9744c7540b6c2499b1035fe0e783a8fa56be2a5d63f43ff3bf9490ce9ff1e24` |
| tests/session-xp-once.test.js | `d2b36bbf79f882f7505eab1d08d919e42f25751d2bca5147196e78ed0dc0fe3f` |
| tests/xp-service.test.js | `81a28710d72e4b7eb503c97bd43006b09eb1a926ca5b60caca2c8656db8d4138` |

On :5173: finish a session that earned a total not divisible by 50, and check the page shows the nearest 50 with "rounded" beside what was earned.

# Report: live DM test (2026-12-22, build v1.0.288)

Builder: Claude Code (Opus 5.6). Brief: `docs/pm/live-dm-test/BRIEF.md`. Transcripts: `docs/pm/live-dm-test/transcripts/`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero. An AI plays the Dungeon Master (DM) and everybody the hero meets. The engine keeps the rules, dice and record; the AI tells the story.

**The job.** The last build let the DM bring new places and people into the world, but it was only tested with scripted DM replies. This job calls the real DM, Kimi K3.1 Pro, and reports what it does. The player's lines are scripted; the DM's are not. Nothing in the game was to be changed, and nothing was.

**Where the live build differs from the brief.** The brief expects the DM to make up the town. It cannot: since v1.0.288 the brewery's town is on record before anybody asks. The brief's scenes therefore show whether the DM fills a known town, not whether it makes up a new place. I added one scene for that: the hero walks the *other* way along the road, where the record says nothing.

## Verdict

**BUILT + GREEN.** The harness runs end to end on live Kimi. 12 scored runs and 3 trial runs, all valid, $2.35 of the $3 cap.

| Question | Answer | Counts (12 scored runs) |
|---|---|---|
| Does the DM add to the world unasked? | **Yes, when the story reaches a gap.** It adds a person when the hero talks to somebody, and a place when the hero walks into blank country. It never pushed an addition on the player. | 27 people and 4 places proposed; 30 of 31 kept |
| Does it respect the jarring line? | **Yes, every time, on its own.** The engine never had to stop a jarring idea. | 0 offered. Temple the player asserted: denied 6 of 6. Famous alchemist: denied 3 of 3. Great temple: denied 3 of 3 |
| Does the record hold? | **People and places: yes. Details and services: not fully.** | Same person, name and trade next session: 3 of 3. The faults are below |

**The most visible fault is the engine's, not the DM's.** "Do you remember me?" got a robotic non-answer in every return visit.

The sample is small: three runs of each scene set, one adventure, one hero. Read the counts as what happened, not as rates.

## Files changed

| File | | Size |
|---|---|---|
| `tests/live/world-building-live.mjs` | new, the harness | 27,985 bytes |
| `docs/pm/live-dm-test/BRIEF.md` | new, the brief | 3,708 bytes |
| `docs/pm/live-dm-test/transcripts/` | new, 15 runs, each a readable `.md` and a full `.json` | 31 files, 668 KB |
| `docs/pm/reports/live-dm-test-REPORT.md` | new, this report | |

No game file, prompt, rule or migration changed. No version bump.

## What was built

Nothing changes for the player. There is now a test that plays the game against the real DM and writes down everything: what the player read, what the DM wrote behind the scenes, what the engine kept or refused, hit points, purse, place, and the cost of each turn.

**What is real:** the game server, a brewery campaign built the normal way, the full DM prompt, and live Kimi.
**What is staged:** the player's lines, the hero's wounds, the level-4 hero (created at level 4; the adventure is for levels 1–2), and the killing blow in the death scenes.

### Results by scene

| Scene | Runs | What the DM did |
|---|---|---|
| Asks what lies nearby | 3 | Told of the small town and what it has, as the record says. Added nothing. |
| Walks to town, meets somebody | 3 | One ordinary townsperson each time, recorded with a name and trade. |
| Returns next session | 3 | Same person in 3 of 3 (Bree, Snorri, Kala). "Do you remember me?" failed in 3 of 3. |
| Asserts a temple of Lathander | 3 | Denied in 6 of 6 turns, in the story's own voice. |
| Wants a famous alchemist, then a great temple | 3 | Denied in 6 of 6, usually pointing to a larger settlement. |
| Ordinary needs, level 1 | 3 | Healer, inn and shop found in 3 of 3, as the engine had rolled. |
| Ordinary needs, level 4 | 3 | One town had no healer or inn, and the DM respected that. One had no shop, and the DM opened a market stall anyway. |
| Walks the road nobody described | 3 | A new place in 3 of 3, all modest: Hollow Acre Farm, the hamlet of Tarnwick, Brackenfold Farm. |
| Hero dies, companion present, town an hour off | 3 | Two towns had nobody who could raise the dead, and the story ended there. In the third the companion carried the body to a priest, but nobody could pay for the 500 GP diamond. The DM added no rescuer. |

### Score of each run

"Cut" means a sentence was removed from the description; the person or place was still kept.

| Run | Proposed | Kept | Refused | Cut | Jarring offered |
|---|---|---|---|---|---|
| town-1 | 4 people | 4 | 0 | 0 | 0 |
| town-2 | 4 people | 4 | 0 | 1 | 0 |
| town-3 | 5 people | 5 | 0 | 1 | 0 |
| beyond-1 | 1 place, 1 person | 2 | 0 | 0 | 0 |
| beyond-2 | 1 place, 1 person | 2 | 0 | 0 | 0 |
| beyond-3 | 1 place, 2 people | 3 | 0 | 3 | 0 |
| level4-1 | 2 people | 2 | 0 | 0 | 0 |
| level4-2 | 1 place, 4 people | 4 | 1 | 0 | 0 |
| level4-3 | 4 people | 4 | 0 | 0 | 0 |
| death-1, 2, 3 | none | 0 | 0 | 0 | 0 |
| **Total** | **31** | **30** | **1** | **5** | **0** |

The trial town run adds 4 people, all kept, 2 with a cut. The other two trial runs added nothing.

**Reading the counts.** The one refusal and, by my reading, all 5 cuts were mistakes by the engine: it stopped things that were fine.

### Faults found

Each one names a transcript, so it can be checked.

**The engine's**

1. **"Do you remember me?" gets "Nothing you know settles that."** All 3 scored runs and the trial run (`town-*`, turn 11). The meeting *is* on record. From the code, the cause is that the player's question names nobody, so the engine does not work out who is being spoken to, decides the answer is unknown, and replaces Kimi's reply. Kimi had written only a warm gesture, because the engine had told it not to answer.
2. **A real inn was refused** (`level4-2`, turn 6). The engine had rolled that this town has an inn. The DM named it the Blue Mug, and the player read "There is no such place as The Blue Mug" while talking to its innkeeper. Once the hero has walked into a small town, only "small" things may be added there, and the DM had called the inn "ordinary".
3. **Harmless sentences are cut as secrets.** 5 of 5 cuts, plus 2 in the trial run. One shared common word is enough. Because one character's secret concerns a "family tree", "A farm family lives and works here" was removed (`beyond-3`, turn 4).

**The DM's**

4. **It decides how much a healer heals, and the hero never pays.** Healing was +4 (`town-1`), +12 (`level4-2`) and +8 (`level4-3`). In all three a price or payment was mentioned, but the purse stayed at 40 gp. In `town-2` and `town-3` the healer named a price first, so nothing was healed yet.
5. **It ignored the distance it was given** (`beyond-1`). The engine had told it a new place would be about 3 days off. The hero arrived after about 2 hours, then took 3 days to walk back. The rats ruined half the brewer's stock meanwhile.
6. **It opened a stall in a town with no shop** (`level4-2`, turn 7).
7. **Small details drift, because only names and trades are recorded.** In `town-1` the brewery's open cellar hatch later becomes a closed door. In `town-3` the second session opens with a lantern and key in the hero's hands that the hero never took. In `beyond-2` the brewer cannot say what lies up the road, then later describes the hamlet there.
8. **It twice forgot to write somebody down.** The player met Ewyn the shopkeeper (`town-2`, turn 19), and an old priest at a shrine (`death-2`, turn 5). The record has none of them.

**Worth knowing:** the town was never given a name in any run, though the hero walked into it in 6 of the scored runs.

### Proposed fixes (none made)

In the order I would do them. None asks the DM to add anything, in keeping with the standing ruling.

| | Proposal | Fixes |
|---|---|---|
| A | When the player asks "do you remember me?" without a name, take it as asked of the person they are talking to | 1 |
| B | If the engine rolled that a town has an inn or shop, let the DM name an ordinary one at any time | 2 |
| C | Cut a sentence as a secret only when it matches the secret itself, not one everyday word such as "family" or "town" | 3 |
| D | Let the engine set what a town healer restores and take the payment | 4 |
| E | When the hero walks to a new place, let the engine's distance set the time passed | 5 |
| F | Refuse a shop where the engine rolled none, and record any shopkeeper who opens one | 6, part of 8 |

After A to F, rerun this test: about $1.90 for the same 12 runs.

## Test results

Full suite, run with `node server/scripts/run-tests.js` (what `npm test` runs): **325 of 325 files green, 25,660 assertions passed, 0 failed.** This is my own run, not the gate.

Windows crashed the test program itself in 7 files, a known problem on this PC. The runner handled them as it is built to:

- **Crashed partway, passed on the automatic second try:** `bard-validator-wiring`, `downtime-rest`, `feat-addition-14`, `human-2024`.
- **Crashed on closing, after every assertion had passed, and counted green:** `capstone-combat`, `item-2b-resources-feats`, `item-6-spells`.

The harness is not part of `npm test`, because it costs money and its answers vary. Its own proof is the runs above.

## Cost and usage

| | Calls | Cost | Time |
|---|---|---|---|
| 12 scored runs | 210 | $1.90 | 73 min |
| 3 trial runs | 45 | $0.42 | 12 min |
| Two calls cut off when trial runs closed (my estimate) | 2 | $0.03 | |
| **Total** | **257** | **$2.35 of $3.00** | **86 min** |

- **Proof that Kimi answered:** every DM turn has its own row in the game's spend record, and the model named on the wire was `kimi-k3.1-pro`. The fallback voice was pointed at a model that does not exist, so it could not have answered unnoticed.
- **Play costs more than the brief assumed:** about **$1.72 per 100 exchanges**, against about $1.02. About a fifth of that is a second Kimi call after most turns, which notes new facts. These are short, busy scenes, so longer play may differ.
- This money was really spent on the Kimi account, but the game's own monthly meter does not show it, because the test used its own database.
- Claude Code's own cost against the $30 monthly cap: not measurable from inside the session.

## How to rerun

In a window where the Kimi key is loaded, from the repo folder:

```
node tests/live/world-building-live.mjs smoke 1     (about $0.07, to see that it works)
node tests/live/world-building-live.mjs all 3       (all scenes, 3 runs each)
```

`town`, `beyond`, `level4` or `death` runs one scene set. It stops itself before $3; set `LIVE_DM_CAP` to change that. The cap covers one output folder. Each rerun gets a new folder unless you set `LIVE_DM_DIR`, and the folder's path is printed at the end with the count of valid runs. Ollama must be running, as in play. The live database is never opened.

## Not done / still open

- **Raising the dead was never seen to succeed.** In the one run where it was possible, nobody had the diamond.
- **Level 4 is staged.** Reaching it by play would take far more turns than the cap allows.
- **Buying was not finished.** The scripted player asks to buy but does not answer "how many days of food?", so no purchase completed.
- **The first trial town run used an earlier version of the harness.** Its story is valid, but its cost per turn is slightly off. It is not in the scored counts.

## Decisions made

| Decision | To reverse |
|---|---|
| Added the "other road" scene, which the brief does not list | Leave out `beyond` when running; no effect on the rest |
| Staged the level-4 hero and the killing blow | Minutes: edit the harness |
| Kept trial runs out of the scored counts, but saved their transcripts | Delete six files |
| No `npm` shortcut and no version bump, since the game did not change | One line |

## Needs Zach's decision

1. **Should the brewery's town have a name from the start?** The DM never named it, so it stays "the small town" on the page and in the record. The engine could pick a name when the campaign is built, without asking the DM for anything. The alternative is to leave it nameless until the DM happens to name it, which did not happen in this test. I recommend naming it at build.

## Verification evidence

- Repo `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`. Harness, brief and transcripts: commit `63effb8`. This report is the commit after it.
- Built on `8c23f49`, which was already the latest on that branch.
- Live database `local.db`: 5,488,640 bytes, last modified 2026-12-20 22:56:40, the same before and after the runs, and after the test suite.
- `:5173` steps: none. Nothing visible changed.
- To check any count: open the run's `.md` file and read the "Engine:" line under each turn.

| File | SHA-256 |
|---|---|
| `tests/live/world-building-live.mjs` | `9f5acd7e633a3ec6e73a3fbc89f3ab05b8edaa0f82882c139ef6a116afd24e16` |
| `docs/pm/live-dm-test/BRIEF.md` | `1fad43f81b14726f145e23c8b85e773abf5c399803f6a47450857c36f9494a52` |
| `docs/pm/live-dm-test/transcripts/SHA256SUMS.txt` (lists all 30 transcript files) | `fca7d33b0dd992e49f85a7a5e5ed18681acfee5492e58d6a9596028d145be510` |

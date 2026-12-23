# Combat review: what Muse needs to write the brief

**For Muse.** Zach ruled on 2026-12-23 that combat has to be reviewed. This report gives you what the brief needs: what went wrong, the causes I could trace, what has never been tried live, and a proposed scope. Nothing has been fixed.

## Summary

- Two live brewery fights on 2026-12-23 worked mechanically: turn order, typed dice, hits, damage, fleeing and the end of the fight. **What the player reads often disagrees with what the engine did.**
- The worst problem now has a proven cause. **The Dungeon Master is never told how hurt an enemy is, or that it died.** One wrong field name drops that line.
- **My recommendation: one brief, two stages.** Stage 1 fixes the two proven faults in what the Dungeon Master is told (findings 1 and 2). Stage 2 plays a set of scripted fights and reports, without fixing. If stage 1 is skipped, those two faults will muddy every fight in stage 2.
- Zach ruled on morale, wounded enemies and resting on 2026-12-23. **Loot from kills is undecided on purpose**: Zach and Muse will decide it together from what the review finds.

## Where this comes from

Both fights were one level 1 fighter against four giant rats, on the main voice, with scripted player lines, in throwaway databases. I read the full transcripts, the exact text sent to the Dungeon Master on each call, and the code. "Proven" below means I saw it in that text or reproduced it. The scenes are described in `tertiary-play-REPORT.md`.

**Correction to that report:** it says the dead-enemy cause was not traced and probably needs a prompt change. It is now traced, and the fix changes no prompt wording: the sentence already exists and is never sent.

## Findings

### 1. The Dungeon Master is not told that an enemy died. Proven

**What the player sees.** A blow kills a rat. The story says "still on its feet". The player attacks it again, the engine refuses ("no active enemy named Giant Rat 2"), and the turn is lost while the others bite. All four kills that did not end a fight were told as survivors, and three cost a turn. One killing blow that ended a fight was also told as the rat attacking again.

**Cause.** `partyAttackService.js` reads the enemy's remaining hit points as `remainingHp` (lines 1169, 1352, 1366, 1403). The damage function in `enemyCombatService.js` returns `currentHp`; nothing on the server returns `remainingHp`. The value is always empty, so the sentence built from it is dropped.

| | Text sent to the Dungeon Master after the killing blow |
|---|---|
| Now | "…HIT for 9 slashing damage." |
| With the right name | "…HIT for 9 slashing damage. Giant Rat 2 has 0 HP left and is DEAD." |

I ran both against a throwaway database. The fault covers the player's and companions' attacks, and enemies that are only wounded. It is at least as old as 2026-11-11. No test contains "is DEAD" or "HP left", which is why the suite stays green.

### 2. On enemies' turns, the Dungeon Master is sent last turn's facts. Proven

The text for each enemy's turn is built on the previous message's saved instructions, so it still holds the old attack result. Right after the player's damage was settled, all three rats' turns said "HIT. **The player now rolls damage**". A round later they were still sent the first round's hit. Each of those calls also carried two "whose turn is it" notes that disagreed, one naming the player and one the rat.

**Where:** `dmSession.js` line 3388 (`npcBaseRaw`). **Effect:** likely behind the muddled replies in finding 3, but I have not proved that link.

### 3. The turn order sent to the Dungeon Master does not mark the dead. Proven

`formatTurnStateBlock` (`turnLedgerService.js`) lists every name, dead and fled included, with no mark. The player's own turn strip does mark them. In one fight the story ended with "Two rats remain: Giant Rat 3 and the wounded Giant Rat 4" when 4 was dead, 3 had fled and the fight was over.

### 4. The engine's refusals reach the player as technical messages. Seen

In one reply the story had two rats attack during the player's turn, called the target dead before the player had rolled, and tried to end the fight. The engine refused all of it, correctly. But the player read: "Out of turn: it is Tamsin Reed's turn, not Giant Rat 3's — the engine runs Giant Rat 3's turn and will ask for its action then." The untrue story text stayed on the page.

### 5. Every kill silently puts one or two magic items in the pack. Proven

The six rats killed across the two fights gave **ten items**: nine magic trinkets and a Potion of Healing. Among them were a Ruby of the War Mage in each fight, a Hat of Wizardry and a Horn of Silent Alarm. Neither the player nor the Dungeon Master is told. `killLootService.js` deals from one level-based table for any enemy, beasts included, and nothing reads the result. The items are stored as unidentified, but the inventory panel shows the stored name and nothing on the player's pages uses the mark, so the player sees what each one is.

### 6. Morale changes the player's dice without telling them. Proven

When half the enemies are dead, a house rule may make others flee and may give the player's side +1 to attacks for the rest of the fight. In one fight the bonus went from +5 to +6. The Dungeon Master was told and did not mention it, and there was no engine line. The rat that fled got no engine line until the fight ended.

### 7. A full hour's rest with "More are coming". Seen

Straight after "More are coming at Beer Cellar", the player took a short rest there, in both fights. The engine allowed it both times, and in one the hero healed 9 hit points. It may be intended; I found no rule either way.

### 8. Waiting time. Measured

With three enemies left, a round took about 20 seconds: one reply for the player, then one per enemy at 4 to 8 seconds each. Eight enemies would be about a minute between turns. This is an estimate, not a test.

### 9. Smaller

- Nothing in the fight says what a kill was worth in experience. The value is recorded (25 per rat); the hero's experience was still 0 when each scene was paused. I did not end either session, so I do not know if it is paid then.
- After a rest the story had the torch burn out, though torches have no burn time in this game.

## What already works (do not re-review)

In both fights: initiative from the player's die, one turn per enemy, attack then damage as separate rolls, correct sums, refusal of a false ending, enemies fleeing, the fight ending by itself, and Hit Dice on a rest. Earlier jobs built these: `combat-loop-fix`, `combat-resolution`, `mechanical-reactions`, `reaction-player-dice`, `prompt-diet`.

## What has been tried live on the main voice, from earlier reports

- **Rat fights and one on one attacks** (`prompt-diet`), including a fight settled by talking. It noted the Dungeon Master sometimes repeating damage the engine had already applied; the engine refused the repeats.
- **The hero falling and dying, one time** (`kimi-integration`). The death was told correctly and held for six turns.
- **A boss who bargained** (`kimi-integration`). The deal worked. When the player attacked again afterwards, the Dungeon Master opened a new fight with **new numbers for the same boss** (22 hit points instead of 60). I found no later report of a fix, so scene 8 should repeat it.

## What I found no main-voice run of

- recovering from death saves, rather than dying
- a companion fighting, being hurt, falling, or using Revivify (two reports say this choice is untested)
- spells: attack, saving throw, area, concentration, healing
- reactions: Shield, opportunity attacks (the live check ran on the offline model)
- conditions, cover, hiding
- running away, capture, robbery (a surrender was tried once and refused by the enemy)
- more than four enemies, or mixed kinds

## Proposed brief (in the handoff's §2 order)

**Job + goal.** What the story says in a fight always matches what the engine did, and the player always knows who is standing, what just happened and why their numbers changed.

**Background.** The findings above.

**What to build**

- **Stage 1: fix findings 1 and 2.** Mark the dead and fled in the turn order too (finding 3), if the PM is content with that small change to what the Dungeon Master reads. Add tests that a kill in mid-fight reaches the Dungeon Master as a death, for the player and for a companion, and that no enemy's turn carries an old attack result.
- **Stage 2: review, no fixing.** Play each scene below once on the main voice, and again if it goes wrong. Record for each reply what the engine did, what the Dungeon Master was told and what the player read. List every mismatch with its cause, or say it is untraced.

| # | Scene | What it tests |
|---|---|---|
| 1 | Fighter against four rats, repeated | Whether stage 1 worked |
| 2 | Fighter is dropped to 0 | Death saves, recovery above all |
| 3 | Fighter and one companion against three bandits | Companion turns, a companion falling |
| 4 | Wizard against a small group | Attack, save and area spells, concentration, Shield |
| 5 | Cleric with a wounded companion | Healing in a fight, a condition |
| 6 | Rogue who hides and searches | Hide, Search, cover, advantage |
| 7 | Player runs; player surrenders | Escape and defeat outcomes |
| 8 | Bandits talked down, then attacked again | Settling a fight; whether the same enemies keep their numbers |
| 9 | Eight enemies of two kinds | Waiting time, mix-ups over names |
| 10 | Leaving a fight midway and returning | The fight resumes as it was |

**Do not touch.** The creator; Companions pages; Session 0; prices; the rules themselves. Loot from kills stays as it is during the review, which reports on it. Morale, wounded enemies and rest follow Zach's rulings below. No new prompt wording in stage 1 beyond marking the dead.

**Acceptance**

- Stage 1: across scene 1, no killed enemy is told as standing, and no player turn is lost to a dead target.
- Stage 2: every scene has a transcript and a verdict, and every finding has evidence, a severity and a proposed fix with its size.

**Verification.** Throwaway databases, proven first. The combat suites, then the full gate by Zach. The live harness exists in parts: `tests/live/tertiary-play-live.mjs` (real screens), `prompt-diet-live.mjs` (scripted fights) and `reactions-live.mjs` (offline model only). Scenes 3 to 7 need new setups.

**Cost.** The two scenes cost $0.79 for 75 paid calls, about 1 cent each. A four-rat fight took about 20. I estimate $0.20 to $0.60 a scene, so $3 to $6 for all ten. I suggest an $8 cap to leave room for repeats.

**Decisions already made (Zach).** The player rolls their own dice and types them (2026-11-23). There is no Roll d20 button. No model or computing names are shown to the player. Prompt wording changes need the secret-leak check.

**The report must contain.** The §3 format, the scene table with verdicts, and findings ranked by how much they hurt play.

## For Muse to decide

1. **One brief or two?** I suggest one. If you would rather see stage 1 land first, it is small enough to stand alone.
2. **Does stage 1 need the leak check?** It changes no wording except the marks on the dead, but it does change what the Dungeon Master is sent. I would run it once to be safe.

## Zach's rulings (2026-12-23)

1. **Morale: keep it, with the +1 to attack.** Whether the player is told when the +1 applies was not ruled. I recommend saying so in the engine's line.
2. **Wounded enemies: show a word such as "bloodied", no numbers.**
3. **Resting:** in Zach's words, "you can freely rest so long as there are watch shifts, though rest can be interrupted by enemies arriving, and so long as rest makes sense". None of the three conditions is in the engine's rest code today.
4. **A hero alone** can take a long rest somewhere dangerous, "but it'll definitely require planning and risk". What counts as planning, and how big the risk is, are not set. The brief should propose both for Zach.

## Still open: loot from kills

Zach believed loot and magic items were settled. I searched the briefs, reports, archive, code, commit messages and the chat transcripts on this PC. **Parts are settled; whether a kill gives loot is not recorded anywhere I could find.** Muse should check its own notes, which I cannot see.

**Settled:**
- Commons heaviest in loot tiers (Zach, 2026-11-08; quoted in `campaign-skeleton-validators/BRIEF.md`).
- Magic items arrive unidentified: described, never named, until used or studied (rule "R-02", `magicItemDiscoveryService.js`). I found no date or ruling by Zach attached to it.
- What the brewery holds: two Potions of Healing, a Potion of Invisibility and a Potion of Vitality in the storeroom (`campaign-play-slice/BRIEF.md`).

**What kills do instead:**
- Every kill deals one or two items from `EQUIPMENT_BY_LEVEL` (`server/config/rewards.js:285`), a separate list from the weighted catalogue. It dates from the 2026-10-19 combat pipeline, before the ruling.
- **Every item on that list is magic.** Levels 1 to 4 deal only commons, 5 to 9 only uncommons, 10 to 14 rare or better, 15 and up very rare or better. From level 5 that breaks "commons heaviest".
- The Dungeon Master is separately told to give one or two items per significant fight with `LOOT_DROP`, so one fight can pay twice.
- The inventory panel shows the real name, which defeats R-02.

**My recommendation:** remove the automatic loot on each kill. Loot then comes from what the adventure places and what the Dungeon Master gives after a fight, always announced and with commons heaviest.

## What the review should report about loot

Zach (2026-12-23) is undecided on removing the automatic loot on each kill, and will decide with Muse once the review is in. So the review should change nothing about loot, and list for every scripted fight:

- each item gained, its rarity, and which enemy or place it came from
- whether the automatic loot or the Dungeon Master's `LOOT_DROP` gave it, and whether one fight paid twice
- whether the player was told, and whether the real name was showing
- whether the enemy would plausibly have carried it

At least one scene should be at level 5 or above, where the automatic list has no commons.

## Verification

- Repo `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, code as of commit `e19f2d8` (v1.0.301). Line numbers are from that commit. No code changed in this job.
- Finding 1 in one command: `grep -rn "remainingHp" server` shows four reads and nothing that sets it.
- The reproduction used a throwaway database. `local.db` is unchanged (SHA-256 `3417b5bd75d7…` before and after). No live calls were made for this report; it cost $0.
- The transcripts and databases are in my temporary folder, not the repo, and may be cleared. The passages that matter are quoted above.

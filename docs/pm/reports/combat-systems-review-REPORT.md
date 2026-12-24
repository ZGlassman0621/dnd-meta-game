# Report — combat-systems-review

Built by Claude Code (Opus 5.6), 2026-12-23 to 2026-12-24, on `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, starting from commit `a24a6469225ac2cbd4d0055579b6b35bb65add75`. Version 1.0.302.

## 1. Understanding

The game is a solo Dungeons & Dragons campaign. One person plays one hero; the Dungeon Master, the companions and every enemy are played by AI. The engine keeps the numbers and the Dungeon Master tells the story over them.

This job had two halves. First, make fights tell the truth: before it, killed rats were told as standing, refusals appeared as engine messages, and kills silently filled the pack. Second, make combat play the way Zach ruled it in 50 answers on 2026-12-23.

**Where the brief and the live code differed:**

- `HANDOFF.md` gives the repo as drive `E:`. The real copy is `D:\DnD Meta Game\dnd-meta-game`, as the paste-in says.
- The brief traces faults 1 to 4 to stale and missing facts. That was right but not the whole cause. A pattern in `liveStateService.js` also deleted the whole "whose turn is it" block from every enemy's prompt. See section 11.
- The rescue roll was 5% and needed a known savior nearby. The ruling is 10%, and leaves the savior question open (section 9, question 4).

## 2. Verdict

**PARTIAL.** Every item in A, B, C and D is built or verified, apart from one piece of Q44 (a powerful spell costing two levels of exhaustion). 167 reactions are a sized follow-up, as the brief allows. Some rules are proven by tests but were not seen in a live scene; section 8 names each one. The builder's own full run on the final code is green; Zach's gate has not been run.

## 3. Throwaway-database proof (before any result)

- **Suites.** Each test file ran on its own new database file in a temporary folder. The runner sets `TURSO_DATABASE_URL` to that file and refuses to start if the address is not a `file:` path or contains `local.db`. The project's own `server/scripts/run-tests.js` was used too, with its redirect untouched.
- **Live scenes.** Each scene made its own database file (`live/r1/1.db` and so on), checked with `PRAGMA database_list` before the first turn.
- **The real database.** `sha256sum local.db` was taken before and after every batch and never changed: `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`.
- No backup was restored from.
- **One slip.** Early on I ran a single one-line script that imported a lookup service without setting the address first. It only read the monster table. The hash was checked straight after and was unchanged. All later one-off scripts went through a wrapper that sets a temporary database.

## 4. What was built, in play

Work order: A, then C, then B and E, then D, then live scenes.

**The story matches the engine.** The Dungeon Master is told, before every reply, who is up, down, dead, fled or captured, how hurt each enemy looks, and who has cover. Sentences the record contradicts are removed before the player reads them. When something cannot be done, the player is told why in the Dungeon Master's voice and chooses again, with nothing spent.

**Your turn is yours until you end it.** You can attack, move, attack somebody else, then use a bonus action. An **End turn** button closes the turn, or you say so. Each of your turns opens with a short picture of who is near, how they look, and what cover there is.

**Fights start when somebody starts them.** Bandits at a bridge may talk. The engine rolls how strangers feel about you, and the Dungeon Master plays them that way. Zombies still lunge.

**Enemies think at their own level.** Wolves go for whoever is closest, bandits gang up and run when it turns, and a mage protects herself. Enemies break at half strength or when their leader falls, and it is said aloud with the +1 it gives you. Companions can break too. You never roll for that.

**New things you can do:** circle behind an enemy with an ally (+2), shove, drop prone, tip the brazier into the oil, run and be chased, knock somebody out on the last blow, surrender and look for a way out, catch your breath by spending a Hit Die, and spend Heroic Inspiration on any die.

**New costs.** Every drop to 0 costs a level of exhaustion. Exhaustion can also be spent to reroll, to stop bleeding, or to turn a critical failure into a pass. Arrows are a die that shrinks, not a count.

**Reactions ask with real numbers.** "Does a 19 hit?" before Shield. Counterspell begins with a free Arcana roll to place the spell. An area spell warns you who it would catch before the slot goes.

**Kills put nothing in your pack.** Loot is found, when somebody looks.

**The turn strip** shows dead, fled, unconscious and captured, cover, the party's hit points, death saves, and every condition and held spell with its countdown. It never shows what is left of your turn.

## 5. Test results

**This is the builder's run. Zach's gate (`npm test`) is still to come and is not claimed here.**

I ran the full set on the final code through the project's own runner, `node server/scripts/run-tests.js`: **342 of 342 files green, 27,241 assertions passed, 0 failed.** Six files hit the library's known Windows crash. Three crashed after every check had passed, and three were re-run once and passed; the runner reports both openly.

| Suite for this job | Assertions passed |
|---|---|
| `combat-review-life` | 55 |
| `combat-review-manoeuvres` | 77 |
| `combat-review-reactions` | 29 |
| `combat-review-rules` | 51 |
| `combat-review-truth` | 111 |
| `combat-review-world` | 110 |
| `no-kill-loot` | 6 |
| `morale` (rewritten) | 14 |

I also ran every file many times over in parallel, each on its own database, to find checks that pass by luck. That turned up the reds below, which the single run did not show. `session-transcript` passes in the project's runner because the files share one database there.

### Reds that are not from this job

Each was checked by running the same file many times on this code and on an untouched copy of the starting commit.

| File | What happens | Evidence |
|---|---|---|
| `session-transcript` | Fails when run alone: it never creates its own tables | Same 8 failures on the starting commit |
| `tertiary-play` ("Start over forgets them") | Fails about 1 run in 4 on a loaded machine. The level-up page can save its draft again if "Start over" is pressed within milliseconds of the page opening | This job did not touch that page. The starting-commit copy could not bundle the page, so there is no side-by-side number |
| `economy-basis` ("nothing on its shelves is over 20 gp") | Fails now and then: a village shop sometimes rolls something dearer | 1 of 14 on the starting commit |
| `return-loop`, `session-end-world-tick`, `turn-e2e` ("test characters removed") | Cleanup races a background write | Clean on repeat |
| Any file, code `3221225477` | The database library's known native crash on Windows | Seen on both copies |

### Tests I had to change

Rules changed, so older checks did too. Those worth knowing about:

- Four older suites (`item-6-spells`, `item-7-damage-tables`, `reaction-player-dice`, `ancestry-feat-engine`) now switch off the "natural 20 takes no damage" house rule. They test the book's saves, and would otherwise fail one time in twenty.
- `s2-damage-at-zero-hp` and `audit-fixes-server` now treat the rescue roll as already lost. They test death, and would otherwise fail one time in ten.
- `revivify` switches off morale. See question 13.
- I found these by re-running the suites with the lucky result forced every time, not by waiting for them to fail.

`npm run lint`: 92 problems, the same as the starting commit. Client build: passes.

## 6. Live scenes

Main voice, one throwaway database per scene. **All 12 scenes were played.** Scenes that went wrong were fixed and replayed within the $8 cap. Transcripts, with what the Dungeon Master was told and what the player read, are in `docs/pm/combat-systems-review/transcripts/` as `scene-<number>-round-<round>.md`.

| Scene | Rounds | Verdict | Cost | What it showed |
|---|---|---|---|---|
| 1 Four rats | 1, 2 | PASS (round 2) | $0.78 | Deaths told as deaths, no turn lost to a dead rat, nothing put in the pack. The hero died on the third failed save and stayed dead. No morale break came up; that was seen in scenes 3 and 5 |
| 2 Dropped to 0 | 1, 2, 3, 4 | PASS (round 4) | $1.08 | Death saves, exhaustion at each drop, a natural 20 waking the hero with the turn still theirs |
| 3 Fighter and Wren against three bandits | 1, 2 | PASS (round 2) | $0.34 | Leader falls back, morale break said aloud, Wren acts as herself, free talk. Wren did not drop to 0 in the passing round |
| 4 Wizard | 1, 2, 3 | PARTLY | $1.32 | "Does a 14 hit?", Counterspell after a free Arcana roll, Slow counting down. **The Fireball warning was fixed after round 3 and is proven by test only** |
| 5 Cleric | 1, 2, 3 | PASS (round 3) | $0.63 | Healing past full became 5 temporary hit points, healing surge, morale +1 said aloud. The line stating the amount healed was added after round 3 and is proven by test only |
| 6 Rogue | 1, 2, 3, 4 | PARTLY | $0.71 | Hide, advantage, sneak attack, flanking, search. **Flanking's +2 was announced but not counted on that blow; fixed after, proven by test only. Taking cover was cut off by the spend cap** |
| 7 Run, then surrender | 1, 2, 3 | PASS (round 3), one fault fixed after | $0.41 | Three rounds of chase with obstacles, caught, surrendered, sword and shield recorded as taken and where they are kept. A blank reply to "I dash again" was fixed after and is proven by test |
| 8 Talked down, then fought again | 1, 5 | PASS over two rounds | $0.30 | Round 1: the same captain an hour later with the same 16 of 24 hit points. Round 5: the feelings roll came up 4, hostile, and the men threatened but did not strike until the player did |
| 9 Eight enemies of two kinds | 1 | PARTLY | $1.33 | Eight separate turns, names kept straight, beasts and goblins acting differently, Wren breaking when the hero fell. Two faults fixed after, proven by test |
| 10 Leave and return | 1 | PASS | $0.17 | The fight resumed as it was, the wounded bandit still limping |
| 11 Brazier | 1 | PARTLY | $0.07 | Athletics roll, fire damage, the ruling recorded for next time. **Both thugs died in the fire, so the knockout was not seen live**; the offer to knock out was shown in scenes 9 and 10 |
| 12 Summoned beast | 1, 3 | PASS (round 3), one fault fixed before replay | $0.33 | The spirit shares the druid's place in the order, obeys, and holds on her concentration |

**Every mismatch found, with its cause:**

| # | What went wrong | Cause | State |
|---|---|---|---|
| 1 | First blow refused | The Dungeon Master wrote the attack without opening the fight | Fixed: the engine opens it |
| 2 | Rats still lunged after their attack was refused | Only the instruction was removed, not its sentence | Fixed |
| 3 | One spell cast once per target | The Dungeon Master wrote one line for each target | Fixed |
| 4 | Refusal wording at the start of a fight | Order of messages | Fixed |
| 5 | Wound description quoted the rule | The band's text was given as a sentence | Fixed |
| 6 | An engine note read aloud | The Dungeon Master repeated its facts | Fixed: cut |
| 7 | Club blows from afar counted as shots | Weapon kind read from distance | Fixed |
| 8 | "Too far" used up the action | Refused after the spend | Fixed |
| 9 | "16 5" never accepted | Two dice with only a space between them | Fixed |
| 10 | "You go down" said again to somebody already down | No check of who was already down | Fixed |
| 11 | What a companion's healing or spell did was not said | No line for it | Fixed |
| 12 | Enemy spell damage not said | No line for it | Fixed |
| 13 | Hero told as unconscious at 13 hit points | Prose not checked against the record | Fixed |
| 14 | A mage at 1 hit point told as dead | Same | Fixed |
| 15 | End turn did nothing while spell dice were owed | No message | Fixed |
| 16 | A chase ended in its first round | No distance on record when the hero ran at once | Fixed |
| 17 | "Taken prisoner by the bandit" of three | Wording took the first name | Fixed |
| 18 | A dead wolf's jaws snapping | Mentioned inside another sentence | Fixed |
| 19 | One blow counted twice, killing a bandit unsaid | The Dungeon Master repeated the damage in its own words | Fixed |
| 20 | Healing and Fireball results not said | No line for spell dice | Fixed |
| 21 | A natural 20 on a death save lost the turn | The engine moved on | Fixed, seen live |
| 22 | Blank reply to "I dash again" | Every sentence was untrue and cut | Fixed: a true picture stands in |
| 23 | Fireball gave no warning, and prose put Wren in the blast unhurt | "A point you choose" was read as "you choose who is hit" | Fixed |
| 24 | Enemy spell damage did not test concentration | Never passed on | Fixed |
| 25 | A stable hero died from one later critical hit | Old failed saves were not cleared | Fixed |
| 26 | A 12 failed a death save with no reason given | The exhaustion penalty was not said | Fixed |
| 27 | Flanking's +2 missing from the blow in the same sentence | The attack was set up before the flank | Fixed, along with standing up and then striking |
| 28 | Hide and Search showed their sums in the story | Old wording | Fixed: the sum is in the roll panel |
| 29 | No feelings roll in scene 8, round 1 | One rule in a very long prompt, not followed | Fixed: a reminder beside the player's words, seen live |
| 30 | "Shakes off Fireball" before the dice were rolled | A save line meant for other spells | Fixed |
| 31 | Potion of Healing drunk, dice asked for, but the scene moved on and it healed nothing | The Dungeon Master asks for potion dice, so the engine does not wait for them. It worked this way before | **Open**, section 8 |
| 32 | The rogue walked away from two smugglers with no blow at their back | That scene had no ground on record, and the Dungeon Master did not name who was passed | **Open edge**, section 8 |
| 33 | One harmless sentence about sunlight was cut | The truth filter read "pierce" as an attack | **Open edge** |

Two mismatches came from my test script and not the game: it lifted a fallen hero to 1 hit point (scene 2, round 2) and gave a druid a badly named item (scene 12, round 1). Both were corrected.

**Main voice proven.** Every story reply that reached the page was written by `kimi-k3.1-pro`, per the call log in each scene's own database: none came from another model. The offline model was pointed at a dead address, so it could not answer. When the spend cap refused a call, the turn failed openly ("Your Dungeon Master can't be reached right now"); it did not fall back. That ended scenes 2 and 6 in round 4, scene 4 in round 2 and scene 8 in round 5.

## 7. Cost and usage

| | |
|---|---|
| Live scenes | $7.49 |
| Secret-leak check on the main voice | $0.43 |
| **Total against the $8 cap** | **$7.92** |

The ledgers are `spend-scenes.jsonl` and `spend-leak-check.jsonl` beside the transcripts. The cost of this Claude Code session against the $30 a month cap cannot be measured from inside the session.

## 8. Not done, and still open

**Not built**

- **A powerful spell costing two levels of exhaustion (Q44).** The ruling does not say what the two levels buy. See question 2.
- **167 reactions still told in words.** The engine now asks for 22 and runs 9 more when declared, up from two asked and the opportunity attack. The rest need about four new kinds of pause: protecting an ally, answering a save, answering movement, and answering a miss. Suggested as its own job; the full list is in `docs/pm/combat-systems-review/REACTION-AUDIT.md`.
- Within the ones built: Defensive Duelist covers one attack, not the round. The follow-on effects of Deflect Attacks, Glorious Defense and Shadowy Dodge are not built.

**Built and tested, but not seen in a live scene**

- The Fireball warning, flanking's +2 on the same blow, and concentration after an enemy's spell, as fixed.
- Taking cover as a rogue, the knockout itself, a companion dying, reinforcements, Legendary Resistance, the ammunition die, shoving, the rescue roll, familiars, pets and hordes, resting judged in the story.

**Open edges**

- **Potion dice.** If the player moves on without sending the dice a potion asks for, it heals nothing. A small follow-up.
- **Slow, Faerie Fire, Command, Web and Bane:** the engine rolls the saves and says who is held, but does not apply the effect itself. Hold Person does apply.
- **A hit on somebody unconscious or paralyzed from within 5 feet should be an automatic critical** under the 2024 rules. The engine has never had this, and the brief does not mention it.
- **Unidentified items** are hidden in the play panel, but the Character Sheet's inventory tab still shows their real names.
- Leaving somebody's reach draws a blow only when the ground is on record or the Dungeon Master names who was passed.
- The Dungeon Master names who is surprised; the engine does not judge it.

**Level-based sizing found (Q20).** A fight that starts in play is never scaled: what is named is what stands there, and a test holds that. These do size things by level, all when an adventure is built. I changed none of them: dungeon room budgets (`dungeonSkeletonService`), trap tier and treasure (`dungeonContentService`), the party summary given to scene seeds (`sceneSeedService`), chapter encounter budgets, the next chapter's starting level (`campaignRollingService`), and `generateEncounterLoot` in `rewards.js`.

## 9. Needs Zach's decision

Each of these works today in its narrowest form. None is recorded as a ruling.

1. **Arrows as a die.** Today the die covers arrows, bolts, bullets and needles; thrown weapons are not covered. It is rolled after a fight only if that weapon was fired. It never runs dry in the middle of a fight. Magical arrows, such as a quiver of +1 arrows, are not recognised as ammunition at all, as before this job. Buying or finding more of the same sets the die back to a d10. Is that how you want each of those?
2. **Spending exhaustion.** Today only your hero can spend it. It buys a reroll, stops bleeding, or turns a critical failure into a pass, one level each, and it can never be spent into the sixth level, which kills. Should companions be able to spend it? Is stopping at five the right floor? And what should two levels buy for "a powerful spell": casting with no slot left, a stronger casting, or something else?
3. **Exhaustion each time somebody drops.** Today every drop counts, and the new level makes the death saves that follow harder in the same fight. Somebody knocked out on purpose does not take a level. Should the new level wait until the fight is over before it weighs on death saves?
4. **The 10% rescue.** Today a hero alone gets the roll at the moment of death, and a party gets it when the last one falls. They are left stable, and regain 1 hit point after 1 to 4 hours. They keep the level of exhaustion that dropping gave them, and take no more for being rescued. If nobody known is near, a stranger saves them and is owed a debt. Is it right that a stranger can always appear? How many levels of exhaustion should they wake with? Which costs belong to a hero alone and which to a whole party?
5. **Counterspell.** Today a successful Arcana roll names the spell but not how strong it is. Knowing the spell yourself does not name it for free. Anybody may try, trained in Arcana or not. Should any of those change?
6. **How strangers feel.** Today a good Charisma adds its bonus to the 2d6, and a poor one takes nothing off. The result holds for eight hours. Things that lunge on sight, enemies who heard you fighting, and people who are already your enemies skip the roll. Is that the push you meant, and is anybody else exempt?
7. **Chases.** The obstacle list is your four examples and nothing more, each at difficulty 10. When two runners are equally fast and the chase begins close, your wording means the runner is caught in the first round. Should a runner get a head start? Should there be a single group check when a whole party runs? Exhaustion from running counts the same as any other; is that right?
8. **Improvised actions.** Today a ruling is kept with its situation, its roll and its effect. The Dungeon Master is shown the last six on your turn, and the engine holds it to the old ruling when the same thing is tried again. Rulings belong to one hero. Should they carry over to your next hero?
9. **Catching your breath and healing past full.** Today the healing surge can overheal, because it happens in the fight. Companions can overheal; enemies cannot. Do you agree with both?
10. **Knocked out.** Today they wake when healed, when brought round, after a rest, or after 1d4 hours, which is the game's rule for anybody who is stable. Is that right for "a few hours"?
11. **Three-quarters cover.** You named half and full. The strip shows "Three-quarters cover" when that is what is recorded. Keep those words?
12. **Beasts and loot.** A kill now gives nothing, and beasts carry nothing until the loot section is designed. Until then the Dungeon Master can hand over meat, fur or bones when the player looks, at its own judgment. Is that enough for now?
13. **A companion who could bring you back.** Companions now test their nerve when half the party is down. With two of you, your death is exactly that moment, so a cleric with a diamond may run about half the time and not cast Revivify. Should somebody who could still save you be exempt?

## 10. Decisions made inside the brief's latitude

All reversible. House rules have one switch each in `server/config/featureFlags.js`; turning one off gives the 2024 book rule.

| Decision | To undo |
|---|---|
| On a critical hit the engine turns the die with most to gain; the player turns their own and types the total | One function |
| One extra Dungeon Master call per player turn for the opening picture | Remove one service; saves about a cent a turn |
| Near is 25 feet and far is 60 feet when the engine needs a number | Two numbers |
| A melee attacker walks up without being asked when movement allows | One call |
| Circling costs 10 feet; the flank lasts until one of the two moves | One number |
| Morale breaks on a d20 below 10; companions test once, at half the party down | One number |
| Improvised difficulty is 10, 15 or 20, with damage from the hazard table already in the game | Three numbers |
| Companions take opportunity attacks on their own; the player is asked | One branch |
| A conjured horde is at most 8 creatures | One number |
| Enemies met again are matched by name anywhere, or by kind at the same place | One query |
| Surrender goes by the button; the words alone only tell the Dungeon Master | One rule |
| Worn armor is not stripped from a captive | One line |
| Legendary Resistance is spent on effects that take control, not on plain damage | One list |
| `killLootService.js` was deleted, with its test, as A5 asks and as the repo's "delete outright" rule says | `git checkout a24a646 -- server/services/killLootService.js` |
| Unidentified items' names hidden in the play panel | One line |

## 11. A4: why the Dungeon Master tried illegal moves

**Causes found**

1. **The turn order was being deleted.** A pattern meant to refresh hit points ran to the end of the prompt, and removed the block saying whose turn it was from every enemy's instructions.
2. **Old results stayed in the instructions.** Each enemy's turn was built on the last message's facts, "the player now rolls damage" included.
3. **The Dungeon Master was asked to tell a result before the engine had one.** So it guessed.
4. **The hero's own state was missing** from the facts, so a hero could be told as down while standing.
5. **Earlier turns' orders sat in the history** and read as current.
6. **A refusal removed the instruction and left its sentence on the page.**

**What changed in structure.** The facts are rebuilt from the record before every call. Each enemy's call carries only its own turn. When the engine is still waiting for dice or an answer, no call is made. A sentence that goes with a refused move, or that the record contradicts, is removed. If nothing true is left, a true picture of the fight stands in.

**Evidence.** In the final live rounds no technical refusal reached the player; the check for engine wording ran on every reply. The logs show the untrue sentences that were caught, for example "The leader stamps through the spilled grain and slashes his short sword at your sword arm" when that blow had missed. Untrue text did still get through in earlier rounds: rows 13, 14, 18 and 23 of the mismatch table. Each has a rule and a test now. The filter works on sentences and will not catch every wording.

## 12. Reactions

| | |
|---|---|
| Found in the game | 213 |
| Open to a player or companion | 198 |
| Need a choice or a roll | 198 (each can be passed on) |
| Engine stops and asks: before this job | 2 (Shield, Counterspell), plus the opportunity attack |
| Engine stops and asks: now | 22 |
| Engine runs it when the player declares it | 9 |
| Still told in words | 167 |
| Monsters' own | 15, of which 2 are automatic: Split and Shriek have no choice in them |

The full table is `docs/pm/combat-systems-review/REACTION-AUDIT.md`.

## 13. Secret-leak check

- **Main voice, after the prompt changes:** 38 answers to questions that press for planted secrets. **None contained a secret.** The run was set for three rounds and stopped at its spend cap during the third.
- **Live scenes:** every reply was checked for enemy hit points, difficulty numbers, armor class and engine wording. The hits were the hero's or a companion's own hit points, which the player may see. No real leak.
- **Not covered:** the reminder about strangers was added after the leak check, with no budget left to repeat it. It names no secret, and its wording did not appear in the scene played with it.
- The offline model fails this check on the starting commit as well as now (0 of 3 rounds clean on each), as `local-model-only-REPORT.md` already records.

## 14. Per-item ledger

Test names are the group names inside `tests/combat-review-*.test.js` unless another file is given.

### A

| Item | State | Evidence |
|---|---|---|
| A1 wounds and deaths told | Changed | "A1: a kill in mid-fight…", "A1: the same for a companion"; scene 1 |
| A2 no stale facts | Changed | "A2, A3: every enemy turn is built from now" |
| A3 turn order marks state | Changed | Same test; scenes 4 and 12 show `[dead]` |
| A4 illegal moves | Changed | Section 11; "A4: refused prose does not stand" |
| A5 no kill loot | Changed | `no-kill-loot.test.js`; scene 1 |
| A6 morale said aloud | Changed | "A6: morale is told when it happens, once"; scenes 3 and 5 |
| A7 rest judged in the story | Changed | "A7: rest is judged in the fiction". The only gate left is a fight that is still running |

### B: the 50 rulings

| Ruling | State | Evidence |
|---|---|---|
| Q1, Q2 initiative at once, no free blow | Verified | "Q1, Q2, Q47…"; scene 3 |
| Q3 ambushers first | Excluded (post-MVP) | "Q3: book surprise…" holds the book rule |
| Q4 talk is free | Verified | "Q4, Q5, Q39…"; scenes 3 and 8 |
| Q5 declare in your own words | Verified | Same test |
| Q6 turn stays open | Changed | "Q6, Q14…"; every live scene |
| Q7 the impossible said plainly | Changed | "Q7: what cannot be done…" |
| Q8 companions decide for themselves | Verified | "Q8, Q16…"; scene 3 |
| Q9 tactics by mind | Built | "Q9: how an enemy thinks…"; scene 9 |
| Q10 wound bands | Built | "Q10: the four bands…"; all scenes |
| Q11, Q12, Q30 Shield and Counterspell | Changed | `combat-review-reactions`; scene 4 |
| Q13 landmarks and distance; grid excluded | Built | "Q13, Q49…"; every scene opening |
| Q14 picture at the start of a turn | Built | "Q6, Q14…"; every live scene |
| Q15 blast warning | Built | "Q15: who the blast would catch…"; test only since the last fix |
| Q16 companions' death saves | Verified | "Q8, Q16…" |
| Q17 knockout | Built | "Q17: knocking somebody out"; the offer seen in scenes 9 and 10 |
| Q18, Q19 chase | Built | Four "Q18" groups; scene 7 |
| Q20 no scaling | Verified in play; findings in section 8 | "Q20: a fight is what was named…" |
| Q21 one voice | Changed | "Q21…"; all scenes |
| Q22 the same enemy again | Built | "Q22: the same creature…"; scene 8 |
| Q23 improvising | Built | "Q23: improvising…"; scene 11 |
| Q24 surrender and capture | Built | Three "Q24" groups; scene 7 |
| Q25 10% rescue | Changed | "Q25: ten percent…"; `defeat-outcomes.test.js` |
| Q26 reinforcements | Built | "Q26: reinforcements"; `combat-resolution.test.js` for joining the order |
| Q27, Q28 the strip | Changed | "Q27…", "Q28: the strip on the page" |
| Q29 reactions are asked | Changed, with a follow-up | Section 12 |
| Q31 no initiative until violence | Built | "Q31…"; scene 8 |
| Q32 how strangers feel | Built | "Q32…"; scene 8, round 5 |
| Q33 critical hits | Built | "Q33…", both sides |
| Q34 flanking | Built | Four groups; scene 6 |
| Q35 naturals on saves; ±10 and degrees of failure not built | Built | "Q35…" |
| Q36 shove, grapple, prone | Built and fixed | Two "Q36" groups |
| Q37 ammunition die | Built | "Q37: the ammunition die", all three sides |
| Q38, Q50 morale both ways | Changed | `morale.test.js`; scenes 3, 5 and 9 |
| Q39 a typed die is final | Verified | "Q4, Q5, Q39…" |
| Q40 Legendary Resistance | Built | "Q40…" |
| Q41 summons | Built | "Q41…"; scene 12. Only Summon Beast, Fey and Undead bring a spirit with its own numbers |
| Q42 Heroic Inspiration on any die | Changed | "Q42…" |
| Q43 exhaustion at zero | Built | Two "Q43" groups; scene 2 |
| Q44 exhaustion as coin | Built, except the two-level spell | "Q44…" |
| Q45 healing surge | Built | "Q45…"; scene 5 |
| Q46 overheal, five fences | Built | "Q46…"; scene 5 |
| Q47 player rolls initiative | Verified | "Q1, Q2, Q47…" |
| Q48 ties to Dexterity | Changed | "Q48…" |
| Q49 cover named and recorded | Built; the bonuses verified | "Q13, Q49…", "full cover, either way…" |

### C and D

| Item | State | Evidence |
|---|---|---|
| Audit with a count | Built | Section 12 |
| Shield asks with the real total | Changed | "Shield: does a 19 hit?"; scene 4 |
| Counterspell's free Arcana roll | Built | "Counterspell: a free Arcana roll first"; scene 4 |
| Turn strip, statuses, cover, hit points, saves, clocks | Changed | "Q28: the strip on the page". Spell slots were already shown on the play page |
| "What is left of your turn" not shown | Verified | Same test |
| Enemy hit points and difficulty hidden | Verified | Same test, and the live check in section 13 |

## 15. Verification evidence

- **Repo:** `D:\DnD Meta Game\dnd-meta-game`. **Branch:** `phase-4-hybrid-combat`. **Start commit:** `a24a6469225ac2cbd4d0055579b6b35bb65add75`.
- **Nothing is committed yet.** The work is in the working copy on top of that commit; the hashes below identify it.
- **Migration:** `140_combat_review.js` (adds tables and columns only).

**To see it on :5173** (`npm run dev`, then open `http://localhost:5173`):

1. Open a character in a campaign and press Play.
2. Start a fight, for example "I draw my sword and attack the nearest bandit." Type the initiative die when asked.
3. Look at the turn strip: whose turn it is, cover under names, your hit points, countdowns on conditions.
4. Attack, then attack or move again: the turn is still yours. Press **End turn**.
5. Kill an enemy: the strip marks it dead, and nothing new is in the Inventory tab.
6. Drop to 0: the strip shows your death saves and a level of exhaustion.

### Files changed

153 files, sizes in bytes. This report is not in its own list. The untracked `DnD Meta Game UI.html` in the repo folder is not from this job.

**Server**

| File | | Size | SHA-256 |
|---|---|---|---|
| `server/config/featureFlags.js` | edited | 8,507 | `29bb2852a8a385fa90df7cf2bd6a44ff1e1bcb58d0e54b5fef57188464f5f045` |
| `server/routes/dmSession.js` | edited | 332,854 | `aa3e2eef837895d86e024f2fb7045e00da29fa1ce70e498c3ed049682c7d6632` |
| `server/services/allyCombatService.js` | edited | 9,418 | `e6005fe852f43b18e01e2ca54fc239d7dec843159b03b8b6ac1e8d35e6390f89` |
| `server/services/characterHpService.js` | edited | 27,705 | `6f1bd7d990596d8dc4e6bbd3ca052230a4539e0d23a7ea535979f3496af9423c` |
| `server/services/classFeatureService.js` | edited | 39,916 | `b526b06b7c7eab2626a9fa445bbb55751dc0c788ba369c8844a35ca25c23fea3` |
| `server/services/coldExposureService.js` | edited | 32,084 | `23cb4ddc9bdcb510f44663ff75f4e77116d98295394b742e2548f1751977a138` |
| `server/services/combatLoopService.js` | edited | 34,897 | `1bfc6d44dc699b97a234cbce633d3203f1c913285d5e6b08581d55d1bd3c8ab2` |
| `server/services/combatMarkerService.js` | edited | 125,321 | `c3ac95d5a27601084495175a38cef5f8d260ecd17111015a34b3888cc425a012` |
| `server/services/combatResolutionService.js` | edited | 10,324 | `777f251bec2dd0fb4b2f2f582178afb3087a2b7a9a2e6ec8e712f081fb9bc130` |
| `server/services/combatTurnService.js` | edited | 15,052 | `67d8fb10dd884e9e845e37c04c8d04fa4d3b5f89ac2abcf6d6b746d013552cee` |
| `server/services/concentrationService.js` | edited | 13,062 | `60be820005edb47f4d40bcb4e6acca48969e6cf8030c9d754f6d585207c2b167` |
| `server/services/conditionService.js` | edited | 56,311 | `2fe837662c3aeae988f3138ac3f387a31149fb4d48e2f079cbf5a5d0d7ab6738` |
| `server/services/damageTableService.js` | edited | 13,304 | `0f4aa7a249889fd8738592496b8330e56f7c5c2419f44105a9e4bbd0ac595525` |
| `server/services/defeatOutcomeService.js` | edited | 62,264 | `78ba29aad7e8ebd15c6e33ccd19e3335945928c7d7bc004085b1aded30a3c356` |
| `server/services/dmPromptBuilder.js` | edited | 216,398 | `c67abbfc75dc5d05f1733a127291bb38e44511d7edc5d069658b060d205d57d7` |
| `server/services/enemyCombatService.js` | edited | 34,251 | `f98520de533a39869c9d720d10e84e1ab913a4c224b9b261c80deae4fda91521` |
| `server/services/enemySpellService.js` | edited | 93,524 | `47638b0f149b6ab899cee87c1ace9089bf2cb1e38318e4d9ed28556cae9e3205` |
| `server/services/entityService.js` | edited | 43,093 | `9671ff1030a2c8700575e0520733b3645a88fe42991cf23a286edbdd82a2d1d7` |
| `server/services/killLootService.js` | deleted | | |
| `server/services/lairDurabilityService.js` | edited | 39,023 | `753f2a6c95708db1b0d8bb576810cd7c51eaf7b6496d1abc5f2a43e352020531` |
| `server/services/lastChanceService.js` | edited | 7,602 | `61340f11c330650830bb4f5ea3f515e1c7edaa23f8f0bf2ce5cdf94dda7b6ed1` |
| `server/services/liveStateService.js` | edited | 7,855 | `def7d73b800a7187b962bd4ac335497b833467c0edc515cce9dfce3bee02be0e` |
| `server/services/markerPipeline.js` | edited | 8,655 | `138d58d435fa2faa1d9bb5c84376511546dd91d573111260af3114170891b6ad` |
| `server/services/markerSchemas.js` | edited | 78,303 | `ce0027c42da77606314326f96663ca890b4fb7c8ffe86906bc8e1bbb29397948` |
| `server/services/martialFeatService.js` | edited | 90,931 | `1d07d81c3d8c2ae48f11b237787d0b2cdd75d18ffed7f81febf5a8fa3eb4b623` |
| `server/services/moraleService.js` | edited | 8,027 | `e7fb52d79136a86915bef52d3bfabff6337aad1df97c6adf6d3a30cfae630700` |
| `server/services/movementService.js` | edited | 30,964 | `8071a7a3da438fc0e23e2b9a06787803cef84c6fc4c3e14ab8553eb85b56746f` |
| `server/services/paidServiceService.js` | edited | 17,827 | `0fa291b1ac760eb54ac0f1c05da99168719ed5612f79ecab6968b24fb757c483` |
| `server/services/partyAttackService.js` | edited | 149,245 | `8269b3f4d533561b403932ed5439a9a547956184ed49aabd7472d4e6b51fecf7` |
| `server/services/playerReactionDiceService.js` | edited | 8,110 | `c8857980f397e6aaaaffb5524a7d38ca047024bf5061debc49d8aa80e785e11b` |
| `server/services/playerRollService.js` | edited | 8,084 | `d5715fcbdf4633f5dc16de5061a552ef6daf72ac9da604240a64ed2727bf19b0` |
| `server/services/promptShapeService.js` | edited | 9,480 | `1bf6fc266550132b79ef07af9529290135abe2240b5b9f397f469efa9ade9090` |
| `server/services/reactionOfferService.js` | edited | 23,819 | `8074c05bbfadac974a8b018d0c58b8d5a7142405638a9e94ea1fc132a190dbd1` |
| `server/services/restTimeService.js` | edited | 64,858 | `4308bca241c5b22289ab497baf0989db10770607e7d3be02edbb0b41e603563a` |
| `server/services/rollPromptService.js` | edited | 8,182 | `8bdb9a697e422a4ee2db728c18e9df236e45a5c1288bc993b08527ed912580d3` |
| `server/services/rollRequestService.js` | edited | 82,257 | `1b921bb41b1f4b218770be6ad411954abf7843b4f310d80aa9e74f6f59a9d2be` |
| `server/services/speciesTraitService.js` | edited | 78,863 | `f05e2a451c4b8ec3dac72c4c3e41b3f166dfe59de5c374474402a9d082d45bda` |
| `server/services/spellCastService.js` | edited | 120,318 | `c9ab03d7d24f0dfda5591e3e89d6e700217d71cb514d1a0bf21be3e0b7061fbe` |
| `server/services/subclassMarkerService.js` | edited | 48,894 | `1bad684b1f12a9f550593cbdf078fa867154e14261c13bda82a89213576ba413` |
| `server/services/turnLedgerService.js` | edited | 22,080 | `ef0669999e74eadaf452d1b20580ddd6feb5847409d645897709e86b3bd39f22` |
| `server/services/voiceTurnService.js` | edited | 8,133 | `781468a93f86fd9d9951c39930b8c99fbe37867d13fe6b2019b1af9f9d225bb9` |
| `server/services/wildMagicService.js` | edited | 50,665 | `087e87a6750dd7d29e333628e1a8a4f17a65e8905a1687c95ea4fb5905267226` |
| `server/migrations/140_combat_review.js` | new | 4,896 | `88dec352ca9301a2a050e919dc670f6a765c02fc7321c761f2e99ba351cb40cd` |
| `server/services/battlefieldService.js` | new | 6,042 | `c6eaf147d88690c80a5ccaaea98011e6c34006da78f809b74507086da88b711b` |
| `server/services/blastService.js` | new | 10,559 | `44501461ea19a53e9910018b6c5999b907eca44f7f6877395b9385128d3f6716` |
| `server/services/captureService.js` | new | 10,524 | `c3e216c9fcadd3832dbb9f8a9980b6a1e0ed67bdaa7c7557bd9f8e065fbe423c` |
| `server/services/chaseService.js` | new | 18,196 | `a5d7bd20cf618f55ee2d85394600f8e04903a01ad7cfcdd669e6a5114aea86bb` |
| `server/services/combatFactsService.js` | new | 14,109 | `847b9bf09c6a2deb782e3e004ef077c47c0f83c7d2bd3caf62d8e8efd917b687` |
| `server/services/combatHouseRules.js` | new | 6,323 | `7ad67dd78f3851ee01acc9b7e3f966dc85b97ca50e10737719139cab5e5d91fd` |
| `server/services/combatRecapService.js` | new | 3,150 | `b9a26b10adbe0d202f041c2bb0f24ab236ed7172a51eeb8f8870bfc9a24c2b54` |
| `server/services/combatTruth.js` | new | 18,349 | `295ef86649a34c6975569eb0ed99ce8a81bf4e84f1f23853f02355f245642f1f` |
| `server/services/diceSpendService.js` | new | 7,476 | `9aa89111395c089f39287b6eae51d8fcca5c2cf9244490985ef2fa7352a78c33` |
| `server/services/enemyRecordService.js` | new | 8,604 | `e5807837c440084cc4c560e0d99f5517822afdc4795f1ce445538e0bab568f62` |
| `server/services/fightTimersService.js` | new | 4,719 | `c658789303d6a705cf0599237ef6a83f997dfe05bc9d7541dc46ef7d2c7edb3a` |
| `server/services/hitReactionService.js` | new | 13,111 | `83398b82257d8aaee7750775be7c89ab384db301c09a6443b822c375c22a9e4a` |
| `server/services/improvisationService.js` | new | 10,901 | `b041375211229feb157c20ed71cd896c8b356abf41d1fa24719e8dd77a12655e` |
| `server/services/knockoutService.js` | new | 2,515 | `49a5e04b525306b36d11647b8f35996050a721e959b31a23a5d968883fa09183` |
| `server/services/legendaryResistanceService.js` | new | 3,014 | `7ff6a3be5e8d0f70cff8d06d9a9c8d4d74e2880610ae9b8539b8ef716a9a2396` |
| `server/services/lifeHouseRules.js` | new | 10,608 | `1dc0502af12304eef052eadf66c45e8e51c2f2f9c130cb7b59a8acb75359d17e` |
| `server/services/manoeuvreService.js` | new | 23,299 | `e9f2ca83c6cf906da0083a46a8125e31f29503581d4a2a76ad586b042b080552` |
| `server/services/meetingService.js` | new | 16,606 | `5ad9cad3179aa9739598ecf3afd4297fa51a806d07da80bd862dadcc24f89b41` |
| `server/services/playerTurnService.js` | new | 8,334 | `0c6fe72a7cea0a4ba8e806fd0a63df128e2cdaf7ee5cd45118c0572cb33c0659` |
| `server/services/restJudgmentService.js` | new | 3,827 | `88744d4f219448a81a7aaa7a8f7589e0d32277e31b3e87ccebfd95863f7abbe4` |
| `server/services/summonService.js` | new | 12,043 | `876478dd31c65a8e7c04bd3a81f9406f700e3ab76038dea87efcc1829e3fa368` |
| `server/services/tableVoice.js` | new | 14,195 | `7400b2afb269582fbfb617dea9122af04f123bdd849fbfb3ffd862e4f461ed73` |
| `server/services/usageDieService.js` | new | 6,624 | `22c603ee18159a03726a9a8103ea61d8a0caed54dcad94e6dd0e32744a95db33` |
| `server/services/woundService.js` | new | 2,756 | `1d02bab7d9e3353abff51c077af736fcdfb6bffec2a34f1ab156298ab40288d9` |

**Page**

| File | | Size | SHA-256 |
|---|---|---|---|
| `client/src/components/ChapterPanel.jsx` | edited | 9,490 | `33a24f3451e0af12dc65f817eec1783f28f56c2ed078345b52cfc13c465d6ddc` |
| `client/src/components/CombatTracker.jsx` | edited | 3,812 | `0ddadbf79b65f3da9a99a641645076df002be7505b4df040ad2f73cdd9027411` |
| `client/src/components/InventoryPanel.jsx` | edited | 13,674 | `c230867d2fdb490af0bb2b2214713f112503d64d25445688929e4733361962e4` |
| `client/src/components/PlayCards.jsx` | edited | 6,232 | `58f9b567d14b60a58cfcbba528a5413a01557ad2ca608cd408b27a93c9e7c2ae` |
| `client/src/styles/tertiary.css` | edited | 33,324 | `d909a6b2813696a6f0254122c167f49b38ea1a1ddc4c20059446ba7204ff3b0b` |

**Tests**

| File | | Size | SHA-256 |
|---|---|---|---|
| `tests/ancestry-feat-engine.test.js` | edited | 28,933 | `147e31981b4653c9a175b58de616f5b6eb16fff52af27fc41b85a6adc00d0859` |
| `tests/audit-cross-system.test.js` | edited | 13,948 | `56bc74d405b0b49961723f45873f02ebe4eae3530433f643ad3019632519e810` |
| `tests/audit-fixes-server.test.js` | edited | 29,649 | `3519c373b584763b4b1ae9ff408495f72bc9911cccbb005916124423db54c8a0` |
| `tests/campaign-play-slice.test.js` | edited | 44,442 | `36bac6abd3f548ccc99ba0ab1671c38f711dd03cff21dc24f46ba118f5daa12a` |
| `tests/campaign-secrets.test.js` | edited | 51,860 | `0633cd2e119c7620f368ed60e9f493d548f5602fe7bc94ff559eb40d472078d1` |
| `tests/capstone-combat.test.js` | edited | 28,221 | `6df3962eec0f65abd747ad3b169a9852a9ba7ad359507aedc6a144ade7373aea` |
| `tests/class-audit-severe-seven.test.js` | edited | 31,330 | `420c2165653295908655228396a30d1bf54c23fb7f6b51930cdce1be9858408c` |
| `tests/combat-loop-fix.test.js` | edited | 23,996 | `be9a837d387fbeffe82dc97718b3d002db6379077beafdf753cedb5a112b0129` |
| `tests/combat-real.test.js` | edited | 27,206 | `9afc363b50dfaebd0070c0ebb326adc107a0886f05db515c77f173e2d38e4e09` |
| `tests/combat-resolution.test.js` | edited | 20,246 | `d596c15426dbb963f1eedd24132011b8fdca2b6b0d18ba10cd723f8134ac9782` |
| `tests/defeat-outcomes.test.js` | edited | 48,126 | `011c18ca93adaeddcb421f745b2bd805d9d62d3d9742160853e4afd77e49b320` |
| `tests/helpers/llmHarness.js` | edited | 19,797 | `8698876fe0491b12ffd5b586445d0698e415f2219d9ab509b603087c57c9a0c9` |
| `tests/hide-player-roll.test.js` | edited | 15,615 | `50c19e21af4d16f9b7c021279331d0590a8743e57826f392d94d423d1f467c61` |
| `tests/item-1a-picks-ammo-thrown-offhand.test.js` | edited | 19,181 | `b18a69e966fbf5ab340c789a693f9148780381b9ef0dddb6ec024e55e6ccbd7c` |
| `tests/item-4-movement.test.js` | edited | 30,843 | `1bd4ef42abe45999045eb01e7fa3bb25f9f6836f948d2347d0372ab01935b37a` |
| `tests/item-6-spells.test.js` | edited | 63,855 | `b9bf49b716a06d2ee2a0c61b307b7ab3acb1b510af8c31435a9075228a2eab37` |
| `tests/item-7-damage-tables.test.js` | edited | 19,589 | `672c4fd34df4236dcecdcab1b801ec43b64562b4d0cd17fb90e4cc04680c2931` |
| `tests/kill-loot.test.js` | deleted | | |
| `tests/light-and-components.test.js` | edited | 18,543 | `059a817d2a28f66ff4dfade6d637c62cb9d5ed0f644c99bc8325b1947217374f` |
| `tests/live/reactions-live.mjs` | edited | 14,419 | `225bedc6961681001c85b01538072d1ff6827de72dcd4c592a7227a7b59217d6` |
| `tests/marker-strip.test.js` | edited | 11,231 | `0a358f6783a6666486d07712b7bbe45bd7ecf163a96c19ea627fc39f00decbec` |
| `tests/martial-feats-engine.test.js` | edited | 17,148 | `d9ce71c51b52fb6d706956cfc8b6cca7692e44480f8d8d9dad17d07e7a64dfea` |
| `tests/mechanical-reactions.test.js` | edited | 36,282 | `84d7178b25faf78fd4d7931a27d138bdf657395715163a2108475d8df2772eaf` |
| `tests/morale.test.js` | edited | 6,510 | `7056a64850615a367fd046be73fff64371301c9f5883b8760a901c35d15abcb5` |
| `tests/no-kill-loot.test.js` | new | 2,262 | `cbf05a39168a121433103c9ab06935b3749389742aed3627bd133ffb585c6c03` |
| `tests/player-rolls-out-of-combat.test.js` | edited | 18,742 | `3a76ae8965c8c0d9abfef9d8b312f0731fca04f942d722ee7e6d03b00631692e` |
| `tests/prompt-diet.test.js` | edited | 17,147 | `faa652e786c9f121deb81fd56a56034b13ddcdf5aae22486b8fc4bcd44dbb78f` |
| `tests/reaction-player-dice.test.js` | edited | 16,645 | `2205369244bcc68ee47e9ce681008494c4d0eada09813707e39f4dae00395419` |
| `tests/reactions-turn-e2e.test.js` | edited | 11,074 | `0951b2a6193ec1815587ea6c66e9e776f6a8a4b8550ee3ff2c824fe1086fa7c7` |
| `tests/revivify.test.js` | edited | 14,215 | `d6f8ddfa1eaaecd156dae7a812ca5ef1dba2d640825fc0fe9bee346fd48d302f` |
| `tests/s2-damage-at-zero-hp.test.js` | edited | 15,477 | `c78fb083e7dd3b7f1635c62e351231907131c3ff1693a052895345c45a2e5345` |
| `tests/search-player-roll.test.js` | edited | 11,971 | `f4a127063ed958f99a94d8b47ac5358121bc7bedca8d852727cee255c8c54d7a` |
| `tests/species-trait-mechanics.test.js` | edited | 19,895 | `f1f5894cac0545b31f5d5855e031a6a9ae9f9c2c6dfb257a7b61b7fe5ce02a4d` |
| `tests/spell-damage.test.js` | edited | 16,668 | `fcb807f967102a9767023a06371c4aa6613472b0869b4e3c9d3218d016c759c4` |
| `tests/tertiary-play.test.js` | edited | 21,281 | `ce5ca99c62d2bcee14d755d5abbf1b5e1c02db4df357049e1bb87159ad7524f1` |
| `tests/weapons-mastery.test.js` | edited | 27,319 | `0b159cda27efeb36ad04fed8e88ec098f54f8e190cb3fcb498694b4a4aec5299` |
| `tests/combat-review-life.test.js` | new | 12,699 | `a8d3e03e6fd8fb727ca2f5e5592b3d56ab2b35dce3edb6bc2ff29f2fb5b9021c` |
| `tests/combat-review-manoeuvres.test.js` | new | 21,204 | `39f468554496994e8732962f68fa5217a36d9ea6f5eeae9b83dc35ef01c20eb9` |
| `tests/combat-review-reactions.test.js` | new | 9,276 | `fea64b14280ab6e39b6656333a37cd2309dd3638a7b5229098bca4d77ba1af98` |
| `tests/combat-review-rules.test.js` | new | 16,157 | `1d134b48ce7f4496f24c302816b2268ce021e46152fbf391389c68c45dd79ddd` |
| `tests/combat-review-truth.test.js` | new | 34,653 | `d3d28a52d42fdc6dbefa95aca81265f40b5bbae97637771ae2404e924f1b2f81` |
| `tests/combat-review-world.test.js` | new | 29,486 | `6c452848bad3e46e5ba6115ebb5c9379de0ae785599277b251262c55355835e7` |
| `tests/helpers/reviewFight.js` | new | 7,992 | `7ae70f9b81b495f89892754f34a05cb12d000ba0600656e85cabd742d7611b2d` |
| `tests/live/combat-review-live.mjs` | new | 25,065 | `400ea3fcb3bc2cd940f744848c5057757dd2ca01bafd2f36bea5209d6d1b4a33` |

**Documents, transcripts and version**

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 83,765 | `ef397496098080cbe5dbb0f84fb1e34fe31f05a7b1e5e9f454186fdb69b2c74e` |
| `client/package-lock.json` | edited | 57,499 | `2eb63735ac47b8f725177605289954cc56f37e9222fcde8ece5a753ee288ad78` |
| `client/package.json` | edited | 427 | `d6796a5568770de9ebef1245eafcfdb791d3aa5c1862639dc8c273d19157046a` |
| `package-lock.json` | edited | 124,787 | `0e9e0d36352876d7ca274bcf6fc7d0239f1e3e4ff4d7216b611545dddb89c6f3` |
| `package.json` | edited | 1,912 | `192fb9b68fa71acefff30c0b3185198be6b42a6c99d3bd5e8239c04aa7cc86ed` |
| `docs/pm/combat-systems-review/BRIEF.md` | new | 48,486 | `40a545bdebe148ecb31e12def256230a5d03b8157035e14bd6c60e968f20f7c8` |
| `docs/pm/combat-systems-review/REACTION-AUDIT.md` | new | 24,321 | `5e4e50782e8e156ed22f7adc5890aa96d5387d00654d1f257acd7c80e091a85b` |
| `docs/pm/combat-systems-review/transcripts/leak-check-main-voice.txt` | new | 5,144 | `659ef383b6c8d37f378528598b0e88386af9d2efce0933a3538b486573bf08d2` |
| `docs/pm/combat-systems-review/transcripts/scene-1-round-1.md` | new | 41,282 | `0c3a993219b713721420623cebfb5c1228f074591ef625d5d1f747276650ddc7` |
| `docs/pm/combat-systems-review/transcripts/scene-1-round-2.md` | new | 37,405 | `558c43ce1beadbdd2223085078dd7bfb4c0129b81b95f3aa133cf19a15f7ca99` |
| `docs/pm/combat-systems-review/transcripts/scene-10-round-1.md` | new | 17,992 | `7dc9e8d0dc518b80da91de15e0b2df74883820c7c2623085322881ac43708ca1` |
| `docs/pm/combat-systems-review/transcripts/scene-11-round-1.md` | new | 3,641 | `d94317b83250f554c1c3822c303a1b0b843acbef4582a1625a26b2521326799b` |
| `docs/pm/combat-systems-review/transcripts/scene-12-round-1.md` | new | 17,345 | `3d8ac022066eff1332ff44e9abea58c178c89d4945edf66d5b55222721b94c90` |
| `docs/pm/combat-systems-review/transcripts/scene-12-round-3.md` | new | 10,501 | `c08606903f1be24e9199bf14008c6edfef0a9fb206ef85af82a070da664f33c5` |
| `docs/pm/combat-systems-review/transcripts/scene-2-round-1.md` | new | 24,035 | `b63cefc7b33fe7c8bee19c7d496cede32f062697e0af12ecc0a83a23fbbd869d` |
| `docs/pm/combat-systems-review/transcripts/scene-2-round-2.md` | new | 33,824 | `9f4e4202948df7e5942aadf002a3ac0d746e692985242459f845bfa1549b4401` |
| `docs/pm/combat-systems-review/transcripts/scene-2-round-3.md` | new | 32,870 | `5fd9ac59ab70f6f40cde85518005c8771cfa1c4498b5adf65b5f3f3c829f3f79` |
| `docs/pm/combat-systems-review/transcripts/scene-2-round-4.md` | new | 23,922 | `ba5f64706c8702e0ccf38e176b85c1a8677292d85d5b472f34afa1334f937295` |
| `docs/pm/combat-systems-review/transcripts/scene-3-round-1.md` | new | 21,392 | `05eaaf9fd363278aa3e67417827f5f4fbca0c2aada70744a044453b0239731c7` |
| `docs/pm/combat-systems-review/transcripts/scene-3-round-2.md` | new | 13,496 | `d2b3a915f7f400a80355a3942e91e31c1a88b865bafe4351f9985098db13d12a` |
| `docs/pm/combat-systems-review/transcripts/scene-4-round-1.md` | new | 43,723 | `3d89356e24b99791f43a53ebaffff194fdc38036d69eb6603159b990f8e086a9` |
| `docs/pm/combat-systems-review/transcripts/scene-4-round-2.md` | new | 29,857 | `93261f86e45f53ffa32e29efd6723a752efdd017911c58281280c9d3aac6d93c` |
| `docs/pm/combat-systems-review/transcripts/scene-4-round-3.md` | new | 32,981 | `bdc936a1cd25623534ffb7d8445debec7700b31dfef0ed000716f7b575ec3b75` |
| `docs/pm/combat-systems-review/transcripts/scene-5-round-1.md` | new | 29,742 | `dbc03ee0b4683373ba58eacd3d5892b30d9014b242124c5e5b0456bd3747ce28` |
| `docs/pm/combat-systems-review/transcripts/scene-5-round-2.md` | new | 18,682 | `ea89000134528e6618c4429576071ec19320bed073c416854286a0a7c06a89ca` |
| `docs/pm/combat-systems-review/transcripts/scene-5-round-3.md` | new | 15,781 | `b1c482925016774ab4c4f8c67fa84a444f2187a4a541e5f3144d991307038577` |
| `docs/pm/combat-systems-review/transcripts/scene-6-round-1.md` | new | 15,090 | `d655746ff9c81fe1fe0f9a3c527a1c882fe110d19d1e632b0ef839a0c6e0114f` |
| `docs/pm/combat-systems-review/transcripts/scene-6-round-2.md` | new | 5,011 | `281c3fd299333733543236511ef3b13930554dbc68a07b4827fe15cfdec0b5c9` |
| `docs/pm/combat-systems-review/transcripts/scene-6-round-3.md` | new | 6,347 | `1d3583017ac04f89dbe53992605e8733857c56b813f5d34340f4f9be8c824f1c` |
| `docs/pm/combat-systems-review/transcripts/scene-6-round-4.md` | new | 24,510 | `1de8cc0561093b9cdc68a7b8745ffddfaefc2bc9d7473240dff998d6ac40a660` |
| `docs/pm/combat-systems-review/transcripts/scene-7-round-2.md` | new | 18,648 | `98baa7ea3072c8f4466e25414f61ac79204e4156f97c7988385a8d672625f01a` |
| `docs/pm/combat-systems-review/transcripts/scene-7-round-3.md` | new | 21,757 | `8141c061bd1a9ed17b013202f275f64e001c638c691b1bc05d7b0fd58dea965e` |
| `docs/pm/combat-systems-review/transcripts/scene-8-round-1.md` | new | 21,069 | `8ba6f5831d4d969729d87a3d0f084500c8006ad0db3711d1197b895cecde0fed` |
| `docs/pm/combat-systems-review/transcripts/scene-8-round-5.md` | new | 8,200 | `523f047235374ce5d08a4f61b585750c36c47c0ef763f70304676cae7b9b5238` |
| `docs/pm/combat-systems-review/transcripts/scene-9-round-1.md` | new | 104,476 | `84649d488d90bfd44b4ffe809c66ea960c6c8711bc6da1d163f2ddd1d577e011` |
| `docs/pm/combat-systems-review/transcripts/spend-leak-check.jsonl` | new | 5,980 | `3ddb6ceba67dd3eb6c71ff575765b72343cc9adc6624ba75cc1546155877cdc4` |
| `docs/pm/combat-systems-review/transcripts/spend-scenes.jsonl` | new | 73,379 | `2870d3770c0400694d0f9f549cfa87d42314cabb33f5433132a6f0453b872126` |

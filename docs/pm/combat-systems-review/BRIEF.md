# Brief — combat-systems-review: combat that tells the truth and plays the way Zach ruled it

**Run this job on Opus 5.6.** It is plumbing- and audit-heavy, and the subtle bugs are the point.
**Placement:** this file goes in the repo at `docs/pm/combat-systems-review/BRIEF.md`. Your report goes at `docs/pm/reports/combat-systems-review-REPORT.md`.
**Working copy:** `D:\DnD Meta Game` on Zach's PC. Pull the working branch first (`git pull origin phase-4-hybrid-combat`). Never build on main; it is stale.
**Read first:** `docs/pm/HANDOFF.md` (brief format, build rules), then this brief in full. If this brief contradicts the live build, stop and say so in the report — do not guess past it.

## Goal (in play)

In a fight, what the player reads always matches what the engine did. The player always knows who is standing, who is down, fled, unconscious, or captured, what just happened, and why their numbers changed. Combat plays the way Zach ruled it across 50 answers on 2026-12-23: theater-of-the-mind with named landmarks and cover, every individual acting on their own turn, companions who are people with their own judgment, enemies whose tactics match their minds, and a set of house rules (listed below) that are now MVP, not proposals. The player only ever hears the Dungeon Master's voice — but the Dungeon Master hears the engine as absolute fact.

This is one job. You may phase it internally (the suggested phase order is in "What to build"), but you must not drop items. Anything you cannot finish is named in the report as not done, with why — never silently dropped.

## Background

### Where this comes from

On 2026-12-23 Zach ran two live brewery fights (level 1 fighter vs four giant rats, main voice, throwaway databases). Mechanics worked — turn order, typed dice, hits, damage, fleeing, fight ending — but narration often disagreed with engine state. The input report (`combat-review-input-REPORT.md`, evidence as of commit `e19f2d8`, v1.0.301, branch `phase-4-hybrid-combat`) traced the causes. The same day, Zach answered 50 combat questions in the MVP systems review and settled several earlier items. This brief is the product of both. Where the input report says an item was undecided or unruled, Zach's later rulings below govern — the input report is evidence, not instruction.

### Proven faults (from the input report — verify line numbers against live code, they move)

1. **The Dungeon Master is never told how hurt an enemy is, or that it died.** `partyAttackService.js` reads remaining hit points as `remainingHp` (lines 1169, 1352, 1366, 1403 at `e19f2d8`); the damage function in `enemyCombatService.js` returns `currentHp`; nothing returns `remainingHp`. The value is always empty, so the sentence built from it is dropped. Result: all four mid-fight kills were narrated as survivors ("still on its feet"), three cost the player a turn attacking a dead target. Covers player and companion attacks, wounded and dead. No test contains "is DEAD" or "HP left", which is why the suite stayed green.
2. **Enemy turns receive stale facts.** The text for each enemy turn is built on the previous message's saved instructions (`dmSession.js` line 3388, `npcBaseRaw`), so it still holds the old attack result ("HIT. The player now rolls damage" on all three rat turns, a round later still the first round's hit) plus two contradictory "whose turn is it" notes.
3. **Turn order sent to the Dungeon Master does not mark the dead or fled.** `formatTurnStateBlock` (`turnLedgerService.js`) lists every name unmarked. The player's own turn strip does mark them. One fight ended narrated "Two rats remain" when one was dead, one fled, fight over.
4. **Engine refusals reach the player as technical messages, and untrue story text stays.** The engine correctly refused an illegal Dungeon Master move (two rats attacking during the player's turn, target called dead before the player rolled, fight ended early), but the player read the raw refusal ("Out of turn: it is Tamsin Reed's turn, not Giant Rat 3's…") and the false narration remained on the page.
5. **Every kill silently puts one or two magic items in the pack.** Six rats produced ten items (nine magic trinkets, one Potion of Healing; a Ruby of the War Mage in each fight, a Hat of Wizardry, a Horn of Silent Alarm). `killLootService.js` deals from one level-based table (`EQUIPMENT_BY_LEVEL`, `server/config/rewards.js:285`) for any enemy, beasts included; every item on it is magic; neither player nor Dungeon Master is told; items stored unidentified but the inventory panel shows the real name. The Dungeon Master is separately told to give items via `LOOT_DROP`, so one fight can pay twice.
6. **Morale changes dice silently.** At half casualties the +1 to attack rolls applied with no announcement (bonus went +5 to +6 unexplained); a fleeing rat got no announcement until fight end.
7. **Rest allowed immediately after "More are coming"**, with healing, in both fights. No rule either way in the engine's rest code.
8. **Waiting time** measured ~20 seconds per round with three enemies. Zach accepted this (see Decisions) — do not "fix" it by grouping enemies.
9. **Kill experience recorded (25/rat) but not shown**; session-end totaling is settled (see Decisions) — this job does not change experience display beyond not breaking it.

### What already works — verify, do not rebuild

Initiative from the player's die, one turn per enemy, attack then damage as separate typed rolls, correct sums, refusal of a false fight ending, enemies fleeing, fight ending by itself, Hit Dice on rest. Earlier jobs: `combat-loop-fix`, `combat-resolution`, `mechanical-reactions`, `reaction-player-dice`, `prompt-diet`. Also built and to be verified rather than rebuilt where this brief touches them: cover bonuses (half +2, three-quarters +5, full untargetable), Hide/Search with player-rolled Stealth, grapple, prone condition, legendary actions, morale checks, Heroic Inspiration (currently d20-only reroll), conditions/concentration tracking, companion death saves, readied actions/spells, Help.

### Untested or weakly tested live (input report) — the live scenes in Acceptance cover these

Recovering from death saves; companions fighting/falling/Revivify; spells (attack, save, area, concentration, healing); reactions on the main voice (Shield, opportunity attacks — live check ran on the offline model); conditions/cover/hiding; running away/capture/robbery; more than four enemies, mixed kinds; leaving and returning mid-fight; talked-down enemies keeping their numbers if attacked again (a boss previously bargained at 60 HP and reopened at 22 HP; no later fix found).

## What to build

Suggested phase order: **Phase 1** proven faults (A) — these muddy every later test if left. **Phase 2** reaction audit + reaction rules (C), since the audit count may size the work. **Phase 3** the new/changed rules (B, E). **Phase 4** UI (D). **Phase 5** live scenes (Acceptance). You may reorder for sound engineering reasons; state the order you used in the report. Do not drop items to fit a phase.

Throughout: distinguish **already built** (verify with a test or live scene, do not rebuild) from **new/change** (build it). The report must say, per item, which it was.

### A. Proven faults first

**A1. The Dungeon Master is told wounds and deaths.** Fix the `remainingHp`/`currentHp` mismatch at its root — one canonical field, every reader updated (fix-as-you-find-it: check sibling readers of the same result shape). After any party attack (player or companion), the Dungeon Master receives as binding fact: damage dealt, the enemy's wound state in the Q10 bands (below), and death when it dies. Enemy hit-point numbers never reach the player; the Dungeon Master gets facts, the player gets description. Add the tests whose absence let this ship: a mid-fight kill reaches the Dungeon Master as a death, for player and companion attacks; a wounded enemy reaches the Dungeon Master as wounded in the correct band.

**A2. No stale facts on enemy turns.** Each enemy turn's instructions are built from current state: no previous attack result, no "player now rolls damage" after damage settled, exactly one "whose turn" note naming the right combatant. Test: no enemy turn carries an old attack result or a contradictory turn note.

**A3. Turn order marks state.** The turn order sent to the Dungeon Master marks dead and fled (and, per Q28, unconscious, captured, and cover — see D). The player's turn strip and the Dungeon Master's copy must agree.

**A4. Illegal Dungeon Master moves: root cause, not rewording.** Zach's ruling (2026-12-23): the issue is not wording refusals better; the engine/Dungeon Master should not try something wrong in the first place. Thoroughly inspect why illegal moves are attempted (out-of-turn enemy actions, calling a target dead before the roll, ending a fight early, repeating already-applied damage) and change how it works so the attempt is prevented or caught before it reaches the player. Player-facing outcome required regardless of mechanism: no technical refusal text reaches the player, and untrue story text does not stay on the page. The player hears only the Dungeon Master's voice (Q21). Report the root causes you found and what you changed structurally; a wording-only change does not satisfy this item.

**A5. Stop silent kill loot.** Remove/replace the automatic per-kill item grant (`killLootService.js` path) so a kill puts nothing in the pack silently. Zach's loot ruling (2026-12-23): **loot is found, not awarded** — the Dungeon Master announces/searches loot only when the party opts to search; nothing is found merely because it exists in the record; beasts yield body components (a rat yields rat meat, fur, bones — "carries nothing" must not mean clearing rats produces nothing of value); treasure uses Dungeon Master's Guide-style tiers by challenge rating; a hoard about once per tier of play, heists may find more but level-appropriate. **Scope fence:** the full loot system is the next review section. In this job: stop the silent grant, stop double payment (kill grant + `LOOT_DROP`), stop the inventory panel showing real names of unidentified items if that is a one-line sibling fix (otherwise report it), and make sure nothing breaks when a fight ends with no loot event. Do **not** design loot tables, search mechanics, or component harvesting beyond what stopping the silent grant requires; if a minimal placeholder is needed so beasts are not worthless, propose it in the report instead of inventing the system.

**A6. Morale announced in the Dungeon Master's voice.** Keep morale including the party's +1 to attack rolls. When morale breaks, the Dungeon Master announces it at the table in the Dungeon Master's voice and states the +1 — Zach's example shape: "the enemy morale is broken. The archer on your right turns to flee. The party gains a +1 to attack rolls against the enemy now that their morale has been shaken." A fleeing enemy is announced when it happens, not at fight end. No plain engine announcement line (Q21) — the engine gives the Dungeon Master the fact as binding, the Dungeon Master says it.

**A7. Rest judged in the fiction.** No planning checklist, no formula of "alone + no watch + dangerous area = refuse/interrupt." Zach's example: Spira alone in the frozen north finds a cave, checks it, makes a branch wall, places her bedroll at the back out of sight, builds a fire — a Dungeon Master recognizes sensible planning and risk; a checklist would wrongly refuse. Rest can be interrupted by enemies arriving when the fiction says so ("More are coming" then resting in that spot is the fiction judging against the player, not a timer). Implement as Dungeon Master judgment over recorded fiction facts, engine applying the mechanical rest effects only when the rest actually happens. If the current rest code has hard gates that contradict this, remove or soften them and report what you found.

### B. Zach's 50 combat rulings as requirements

All dated 2026-12-23. "Verify" = already built or book behavior; prove it, don't rebuild it. "Build/change" = new work.

**Fight start and turn shape**

- **Q1 (verify):** a fight begins by switching immediately into initiative and turn order. No free opening blow outside turn order.
- **Q2 (verify):** initiative decides — a declared opening blow does not resolve first; an opponent who beats the declarer in initiative acts before that blow lands.
- **Q3 (explicit exclusion):** planned-ambush "ambushers act first" stays **post-MVP**. Book surprise (surprised side rolls initiative with disadvantage) is the MVP base.
- **Q31 (build/change):** nobody rolls initiative until someone commits to violence — MVP. Exceptions where initiative rolls immediately: mindless/hostile monsters that lunge on sight (zombies, oozes, territorial beasts) and enemies already ready for battle who actually heard the party fighting nearby (weapons drawn, attack when the door opens). "Actually heard it" is a recorded fact, not Dungeon Master convenience.
- **Q32 (build/change):** reaction roll — MVP. When meeting someone who could pause, the engine rolls 2d6 for how they feel before anyone commits: 2–5 hostile, 6–8 unsure/open to talk, 9–12 not looking for a fight; a good Charisma modifier can push the roll. The Dungeon Master plays them that way instead of defaulting to harmony or instant attack. (November shape, approved in principle 2026-11-19, now placed in MVP.)
- **Q47 (verify):** the player rolls and types their own initiative die.
- **Q48 (build/change if absent):** initiative ties go to higher Dexterity.
- **Q5 (verify):** the player declares their turn in their own words — movement, attack, bonus action, speech in one message if desired; the game asks for each needed die one at a time; then the Dungeon Master narrates. Confirmed exactly the wanted shape; do not replace it with a step-by-step wizard.
- **Q6 (build/change):** mid-turn adaptation. Play stays with the player for the rest of their turn after each result. Remaining movement can be split/repositioned, extra attacks redirected to another target after moving, unused bonus action remains available (Healing Word, Cunning Action, off-hand attack). A declared plan is communication, not lock-in; the turn ends when the player ends it or resources are spent. The game must hand the turn back after a result rather than executing the declared plan to completion.
- **Q7 (build/change):** impossible declarations (already-dead target, spell with no slot, target out of reach): tell the player plainly why, in the Dungeon Master's voice, and let them choose again — nothing spent, turn not lost. This is the player-facing half of A4.
- **Q4 (verify/build):** talking in combat is free; no parley pause, no action cost; enemies answer or decide on their own turns.
- **Q39 (verify):** a typed die is final input. No correction, no replay, even if mistyped and caught after narration.
- **Q8 (verify):** directing companions — the player shouts orders in character, even naming the exact spell; the companion decides as herself whether/how to follow on her turn. The player never takes a companion's turn or spends her spell slots.
- **Q16 (verify/build):** companions use the same death saves as the player character, visible to all. Death is permanent unless revival reaches them in time (existing revival rules unchanged by this job).

**Enemy behavior, difficulty, persistence**

- **Q9 (build/change — prompt + engine facts):** enemy tactics and ruthlessness match Intelligence, Wisdom, and survival instinct; no metagaming, no fake pulled punches.
  - Low Intelligence 1–5 (beasts, zombies, oozes): instinct/hunger/simple commands; attack closest target; ignore flanking/cover; rarely switch targets unless provoked by massive damage.
  - Average Intelligence 6–11 (goblins, bandits, orcs): basic teamwork and self-preservation; use cover; gang up on isolated targets; flee when the fight turns.
  - High Intelligence 12+ (dragons, liches, veteran commanders): strategic and ruthless; target the healer or squishy wizard; break mage concentration; use terrain to split the party; prepare escape routes.
  - Downed targets: beasts/predators usually drag a downed character away to eat rather than finish them while other threats attack; intelligent enemies focus active threats first, unless the party healer repeatedly revives downed allies (then a smart villain may finish the downed foe or target the healer); mindless/fanatical foes (ghouls, cultists) tear into the downed target regardless of danger.
  - Morale: most creatures do not fight to death — bandits, beasts, mercenaries may run, beg mercy, or offer information at half group down or leader fallen (see Q50). Exceptions that fight until destroyed: constructs, mindless undead, cornered animals, fanatics.
  The Dungeon Master must receive the facts this needs (each enemy's intelligence band, who is down, who has been healing) as binding engine facts, not vibes.
- **Q20 (verify — design constraint):** power fantasy, fixed world. Trivial enemies remain trivial; legendary enemies are a fair fight only for the most experienced adventurers. No scaling encounters to the party. Encounter budgets, where used, are backstage guardrails for generated adventures, never player-facing scaling. If any code scales enemy numbers to party level, report it; do not silently keep it.
- **Q22 (build/change):** persistence. A generated NPC/enemy is the same creature with the same wounds and spent resources when met again. Healing only through time and rest, a healing spell, a healing potion, or proper first aid — a boss talked down and refought an hour later has healed only if, within that hour, they opted to heal somehow. Same rules as player and companions. Once generated, an NPC stays in the world unless killed on-screen or off-screen, recruited as a companion, or otherwise made to leave. The 60→22 HP boss reopening is the defect this kills; scene 8 in Acceptance repeats it.
- **Q26 (build/change):** reinforcements must already exist in the world, must know the fight is happening, the players must know they have been warned, and the players must have had an opportunity to stop the reinforcements from being called. No unannounced second wave because the place plausibly holds more guards. Joiners roll initiative and slot into the running fight (verify that part).

**Battlefield description**

- **Q13 (build/change; grid explicitly post-MVP):** theater-of-the-mind. (1) Establishing shot: big picture (scale/shape) plus 2–3 named tactical landmarks for cover, elevation, hazards. (2) Distance bands in narration, not exact feet: **Engaged** (melee/5 ft; leaving provokes opportunity attacks), **Near** (10–30 ft; reach and attack in one normal turn), **Far** (35+ ft; needs Dash, teleport, or ranged). (3) Enemies described in clusters around landmarks/party members. (4) Turn recap (Q14). (5) Generous measurements: the Dungeon Master tells the player what an area spell can catch (e.g. Fireball behind the frontline catches all three goblins without hitting the Fighter); close movement questions ("can I reach the archer this turn?") default yes unless established far earlier. The player is never punished for misunderstanding a verbal description. The engine may keep exact feet/areas backstage; narration uses landmarks, clusters, bands. A grid/map system is **post-MVP** — do not build it.
- **Q49 (build/change):** cover is named as the type of cover it offers when the scene is described ("overturned oak tables — half cover"). The cover mechanic is already engine-built (half +2, three-quarters +5, full untargetable — verify); this item is scene description naming the type and the engine recording who is behind what. Note Q28's UI wording was "half-cover or full cover"; the book tiers include three-quarters — display the actual recorded tier, do not invent a fourth.
- **Q14 (build/change):** turn recap at the start of the player character's turn **and each companion's turn**: who's up, what's right in front of them, what else is in reach, cover/landmarks relevant to them. For companions the recap is their own picture of layout and options; it creates the opening for player commands and for a companion to ask "[player character], what should I do?" based on her competency or relationship. It is not merely a player reminder.
- **Q15 (build/change):** area spells and friendly fire — before the slot is spent, warn who the blast would catch (all three goblins and the companion, or shifted to two goblins only). The warning gives the player character and companions a chance to adjust; whether they adjust is their choice, including proceeding anyway.
- **Q10 (build/change):** enemy health shown by description only, exact bands: **100–76% unscathed** (dodging, parrying, glancing blows off shields/armor, barely winded); **75–51% winded** (scratches, dented armor, sweating, heavier breathing, losing footing); **50–26% bloodied** (bleeding openly, limping, armor broken, snarling in pain, clearly weakened); **25% or less on death's door** (staggering, barely holding weapon, coughing blood, desperate). Non-bleeding creatures (skeletons, constructs, elementals) swap the wording — cracked, sparking, dimming. No enemy hit-point numbers anywhere player-facing. This supersedes the earlier bruised/bloodied/battered proposal.

**New/changed combat rules (all MVP per Zach)**

- **Q18+Q19 chase (build):** chase rules are MVP combat. Keep initiative order; note starting distance. Free Dash uses = 3 + Constitution modifier; every Dash after that requires a DC 10 Constitution check at end of turn or 1 level of exhaustion. At the end of each participant's turn roll d20; on 1–10 an obstacle appears for the next creature in initiative (toppled cart, crowd, slick cobblestones, low branches) requiring Acrobatics, Athletics, or Perception, or lose movement. Chase ends when a pursuer closes to 5 feet or lands a ranged slow/grapple; then fresh or resumed initiative with runners cornered, possibly winded, forced to fight or surrender. (The best-of-3 group-check shortcut in the supplied text is an alternative, not an addition — build the initiative chase; if you judge the shortcut necessary for some case, propose it in the report.) Hide-to-ambush: break line of sight first (corner, doorway, foliage, darkness, fog), then Stealth vs pursuers' passive Perception unless they actively Search; clever terrain/hazards rewarded (advantage on Stealth or an environmental hazard). Book base: surprised side rolls initiative with disadvantage; a hidden attacker gets advantage on the first attack because unseen. (Supplied text claiming 2024 ambushers gain advantage on initiative is wrong — do not implement it.)
- **Q23 improvisation (build):** formal improvisation/adjudication is MVP. Novel actions (kick over a brazier to ignite oil, cut a chandelier rope, shove a bookcase onto a goblin) are adjudicated mechanically, not shut down or handwaved: the Dungeon Master names the roll and effect, the engine applies real damage/conditions, and the ruling is remembered as precedent for the same situation later.
- **Q33 Perkins critical hits (build):** MVP, applies to **everyone**, enemies critting the party included. Roll all damage dice twice (modifiers once), then turn one die to its highest face.
- **Q34 flanking (build):** narrative flanking, bonus **+2** to attack rolls, not advantage. Spend movement to circle behind an enemy already engaged with an ally; leaving an enemy's reach or crossing past another guard provokes an opportunity attack unless Disengage; no flanking in narrow spaces with no room to circle (5-ft hallway, doorway); no flanking when enemies cover each other's backs shoulder-to-shoulder (e.g. two players vs three goblins in formation). Both flankers must be non-incapacitated. Engine records the declared opposite-sides state; there is no grid geometry.
- **Q35 saving throws (build; ±10 critical saves explicitly rejected):** (1) natural 20 always succeeds and natural 1 always fails on saving throws, damage unchanged by the natural result itself. (2) Cinematic natural 20: on a save-for-half effect, a natural 20 means **zero** damage instead of half; applies to everyone. The ±10 critical-save rule (fail by 10+ = double damage, beat by 10 = no damage) is **rejected — do not implement**. The third option Zach brought (degrees of failure on non-damage saves) was **not adopted — do not implement, do not queue it as post-MVP from this brief**.
- **Q36 grapple/shove/prone (build/fix):** whole cluster MVP. Book shape: unarmed strike choices are damage, shove (prone or back), or grapple; dropping prone is free; standing costs half movement. Known state: grapple real, prone condition real, cover adds to armor class. Missing/wrong: shove has no engine path; cannot choose to drop prone; standing costs nothing; ranged attacks against a prone target wrongly get advantage instead of disadvantage. Fix all four; verify the rest.
- **Q37 ammunition usage die (build):** usage die replaces counting individual arrows, for the player character, companions, **and enemies**. November shape: a full quiver is a d10, rolled after each fight; on 1 or 2 it shrinks a size until dry. Implementation details Zach did not settle are listed in G — do not invent rule shape for them.
- **Q38+Q50 morale both ways (build/change):** companions roll morale and can break/run when half the party is down; the player character never rolls morale. Morale triggers are **both** half casualties **and** leader falling. Announcement per A6. Exceptions that never break per Q9 (constructs, mindless undead, cornered animals, fanatics).
- **Q40 legendary resistance (build):** tracked mechanically for MVP — a real counter (usually 3/day per the stat block), not narration. Ordinary damage resistance/vulnerability/immunity and condition immunities are already tracked (verify); this is only the boss counter. Visibility: always announce when it triggers and share the remaining count ("the dragon fails its save, burns one of its three Legendary Resistances to shrug it off — it has two left"); narrate the spell taking hold for a split second and a finite reserve burning to break free (physical, arcane, or aberrant flavor as fits the creature). Smart bosses save resistances for fight-ending control (Hold Person, Polymorph, Banishment, Stunning Strike), not cantrips or minor damage.
- **Q41 summons/familiars/pets (build/verify per row):** use this table; do not flatten all creature types into one initiative rule.
  - Modern summons (Summon Beast/Fey/Undead, 2024 Conjure Animals/Animate Dead variants): share the summoner's initiative count, act immediately after the summoner; obey verbal commands with no action required from the summoner; with no command, Dodge and move to avoid danger.
  - Familiar (Find Familiar): rolls its own initiative; cannot attack.
  - Subclass pets (Beast Master companion, Steel Defender): act during the summoner's turn; bonus action to attack.
  - 2014 horde spells (Conjure Animals, Animate Dead): own group initiative.
- **Q42 Heroic Inspiration (change):** book version. Spend it **after** seeing the die, on **any** die — attack, save, check, damage, Hit Dice. Must take the new result even if worse. Under advantage/disadvantage, reroll only one of the two dice. One at a time per character; gaining a second passes to an ally who has none or is lost. Sources: Dungeon Master rewards plus built-in sources (Human Resourceful after long rest, Musician origin feat, Champion Heroic Warrior). The reroll must be called immediately after the roll, before the outcome is narrated or the next beat locks. Current build rerolls only a twenty-sided die — that gap closes here. (Who receives it from resting is unchanged: Human-only per book and Zach's 2026-12-02 ruling.)
- **Q43 exhaustion at zero (build):** every drop to 0 hit points gains a level of exhaustion. Yo-yo healing gets more dangerous each time; being brought back is not free. Applies to player character and companions (enemies who die at 0 are dead; knocked-out/stable cases per Q17 — if the interaction is genuinely ambiguous, propose in the report per G rather than inventing).
- **Q44 exhaustion as currency (build):** voluntarily take a level of exhaustion to reroll a failed roll, stop bleeding out, or turn a critical failure into a pass; a powerful spell can cost two. The spend floor and exact menu were not settled — see G; build the settled core, propose the rest.
- **Q45 healing surges (build):** as an action in a fight, spend a Hit Die and heal as if taking a short rest. Paid from the same Hit Die pool resting uses.
- **Q46 overheal (build, exact fences):** healing past maximum becomes temporary hit points, with Zach's five fence rulings:
  1. Healing someone already at full health: **nothing** — overheal only overshoots a real wound.
  2. Cap: **capped at the target's level** (Zach chose this over the PM's half-maximum recommendation — implement level, do not substitute).
  3. Duration: until a short or long rest (overheal temporary hit points only; other sources keep their own durations).
  4. Stacking: book rule — never stacks, take the higher.
  5. Sources: in-play healing only — spells, Lay on Hands, potions, class features; **not** Hit Dice spent resting, **not** regeneration.
  Homebrew provenance applies (HANDOFF §4): own marked module/section, never edited into book tables/validators.
- **Q17 knockout (build/verify):** only melee attacks (weapon or unarmed) can knock out; no need to announce nonlethal intent before rolling — decide on the blow that drops the target to 0. Knocked out = unconscious and stable, no death saves; stays until healed (even 1 HP wakes), revived, or a short/long rest or a few hours pass; questioned later, usually groggy/disoriented at 1 HP. Overkill damage does not prevent knockout; no negative hit-point tracking. Enemies wanting capture declare nonlethal knockouts on dropping blows so the party stabilizes unconscious instead of dying.
- **Q24 surrender/capture (build):** enemy response by kind — bandits/mercenaries/guards accept (prisoners over wounds; order weapons kicked away, bind hands, strip valuables); cultists/slavers accept with worse stakes (ransom, labor, ritual sacrifice at midnight — a ticking clock); beasts/undead/mindless refuse (dropping weapons makes an easier meal; throwing rations/meat as distraction while backing away might work); sworn enemies/cornered fanatics refuse (the chief whose brother the party just killed keeps swinging). Transition: drop out of initiative, narrate clearly; disarm weapons, spellcasting focuses, and component pouches; **record confiscated gear** (weapons, armor if stripped, gold, magic items) **and where it is kept** (supply crate, lockbox, worn by the leader) as a concrete recovery goal; split party — escaped members shift to stealth/rescue, captured members work an inside breakout. After capture, momentum immediately: an active escape problem right away (rusty lock, bored guard, hidden dagger missed in the pat-down, fellow prisoner with a plan), ransom via wealthy allies/patron/town, or rescue. Never leave captured characters helpless for a whole session. False surrender has consequences: word spreads, future enemies will not trust the party's surrenders.
- **Q25 low-percentage save (build):** **10%** rescue roll, for the whole party down **and** for single player character death. Percentile roll when the party drops (true total party kill) or the single player character dies; on success a third party intervenes before the killing blows; the party wakes hours or days later in a safe place (hermit's cabin, roadside temple, rival group's camp) at 1 hit point with levels of exhaustion. Costs keep consequences real: lost gear/gold left behind, debt owed to the savior, world consequences while recovering (villain's plan succeeds, town raided, hostage moved). Divine Intervention is a separate cleric feature as written (level 10+, d100 ≤ cleric level) — do not merge the two. Exact trigger moment, exhaustion amount, which costs apply in which case, and whether a plausible savior is a hard gate were not pinned — see G.
- **Q21 voice (design constraint, verify everywhere):** the player only ever hears the Dungeon Master's voice; no plain engine announcements in the flow. The Dungeon Master hears the engine as absolute fact. Every announcement in this brief (morale, fleeing, legendary resistance, wound bands) is Dungeon Master narration over binding engine facts.

### C. Reactions: audit first, then build to the rule

- **Q29 rule:** a reaction is mechanical (pause and ask) when it requires input or a roll. **Choice to use or pass counts as input.** Automatic effects with no decision and no roll stay automatic/narrated. By that rule nearly all class/feat reactions qualify (Uncanny Dodge has no roll, but the player decides whether the hit is worth the reaction).
- **Audit requirement:** audit the full reaction list in the game (class features, feats, spells, monster reactions that touch the player) against Zach's rule and **report the count** — how many exist, how many require input/roll, how many are already mechanical, how many this job makes mechanical, how many stay automatic and why. No audited count exists on record; do not invent one — produce it. If the audit shows the build is too large for this job, build Shield/Counterspell/opportunity attacks correctly (below) plus as many as fit, and report the remainder as a sized follow-up — do not silently drop them.
- **Q11+Q12+Q30 Shield:** ask "does a **[X]** hit?", where X is that attack's actual total (19 was only Zach's example). The player decides with the real number in hand.
- **Q11+Q12+Q30 Counterspell:** free Arcana roll first (player rolls it; it does not cost the reaction), difficulty **15 + spell level**. Success names the spell; failure means the player may still Counterspell blind or pass. Do not name the spell outright without the check — Zach explicitly corrected that reading. Whether success also reveals slot level, whether knowing the spell makes identification automatic, and any proficiency gate were not settled — see G.

### D. Combat UI (Q27, Q28 — exact list)

Show: turn order with **dead and fled marked**, plus **unconscious** and **captured** statuses and **cover** (half/full per Zach's wording; display the actual recorded tier including three-quarters where it applies) in the turn order list; player character and companion hit points; spell slots; death saves when someone is down; **all conditions and concentration with countdown timers** (Q27: "I want to see all of it with countdown timers. It should be part of the UI").
Do **not** show "what's left of your turn" (no action/bonus/reaction/movement remaining display) — Zach explicitly removed it.
Enemy hit points stay hidden behind the Q10 wound bands. No difficulty numbers in the math panel (standing ruling). No model or computing names player-facing.

### E. Cross-cutting constraints

- The engine never rolls for the player; the player rolls all their own dice (initiative included, Q47) and types them; the engine does the math after. Typed dice are final (Q39).
- Nothing mechanical is narrative-only. If it changes a number, a condition, a resource, or who can act, the engine owns it and the Dungeon Master narrates the engine's fact.
- Companions are people, never background; failure always has a cause already true in the world (standing design commitments — they bound how Q9/Q24/Q25 are implemented).
- Waiting time is accepted: each individual in combat is an individual. Do not group identical enemies, merge turns, or otherwise trade individuality for speed.
- Experience is totaled at session end per convention (settled 2026-12-23); do not add per-kill experience announcements.
- Homebrew rules in this brief (Perkins crit, flanking +2, cinematic natural 20, exhaustion at zero, exhaustion as currency, healing surges, overheal, usage die, reaction roll, nobody-rolls-until-swing, morale +1) carry source tags and live in marked modules/sections per HANDOFF §4; book tables and validators stay pure 2024.

## Out of scope

- **Grid/map combat** (Q13) — post-MVP. Theater-of-the-mind only.
- **Planned-ambush ambushers-first rule** (Q3) — post-MVP. Book surprise stands.
- **±10 critical saves** (Q35) — rejected. Do not implement.
- **Degrees of failure on non-damage saves** (Q35 third option) — not adopted. Do not implement or queue.
- **Full loot system** — next review section. This job only stops silent kill loot (A5); no loot tables, search mechanics, or harvesting design.
- **Experience, gameplay, roleplaying, companions, level up, exploration systems** — later review sections, each with its own brief. Do not redesign them here; combat-adjacent fixes that are strictly necessary are reported, not expanded.
- The creator, Companions pages, Session Zero/Prelude, prices/economy, Manual of Martial Mastery content, tertiary UI beyond the combat screen items in D.
- Grouping enemies or merging turns to save waiting time (Zach accepted the wait).
- Slower revival / companion inventories / test-data purge / feelings decay — separate packaged jobs; do not fold them in. If combat work collides with them, report the collision.
- New prompt wording beyond what this brief's items require. Every prompt change gets the secret-leak check (Verification).

## Acceptance criteria

**In play (live scenes, main voice, throwaway database, spend-verified):** play each scene once; repeat any scene that goes wrong. For each, record what the engine did, what the Dungeon Master was told, and what the player read. List every mismatch with its cause, or state it is untraced. A scene passes when narration and engine state agree throughout and the Zach rulings it exercises hold.

| # | Scene | What it proves |
|---|---|---|
| 1 | Fighter vs four giant rats (repeat of the 2026-12-23 fight) | A1/A2/A3: no killed enemy told as standing, no turn lost to a dead target, wound bands correct, no silent kill loot, morale/fleeing announced in Dungeon Master voice with +1 stated |
| 2 | Fighter dropped to 0, then recovered | Death saves, recovery above all; exhaustion at zero (Q43); companion/player visibility |
| 3 | Fighter + one companion vs three bandits | Companion turns and recap (Q14), orders obeyed-or-refused as a person (Q8), companion falling, companion morale if half the party drops (Q38), talking free mid-fight (Q4) |
| 4 | Wizard vs a small group | Attack/save/area spells, concentration with countdown (D), Shield "does a [X] hit?" (C), area friendly-fire warning (Q15), Counterspell Arcana flow if an enemy caster is present |
| 5 | Cleric with wounded companion | Healing in a fight, overheal fences (Q46), healing surge (Q45), a condition with countdown |
| 6 | Rogue who hides and searches | Hide/Search, cover named in scene and recorded (Q49), advantage, flanking +2 declared and applied (Q34) |
| 7 | Player runs; player surrenders (two beats) | Chase rules (Q18/Q19) or clean escape; surrender/capture transition, confiscated gear recorded with location, immediate escape problem (Q24) |
| 8 | Bandits/boss talked down, then attacked again an hour later | Persistence (Q22): same creature, same wounds/resources unless they healed in the interval; reaction roll and nobody-rolls-until-swing on the first meeting (Q31/Q32) |
| 9 | Eight enemies of two kinds | Individual turns hold, names don't mix up, morale triggers (half + leader, Q50), enemy tactics by intelligence band (Q9) |
| 10 | Leave a fight midway and return | Fight resumes as it was; wounded enemies still wounded |
| 11 | Improvised action + knockout (can fold into 3 or 6) | Improvisation adjudicated mechanically with precedent recorded (Q23); melee knockout decision on the dropping blow (Q17) |
| 12 | Summon/familiar/pet if a setup exists; otherwise scripted test only | Initiative table (Q41) |

**In tests:** a test for each new/changed rule in B and C (chase, improvisation precedent, reaction roll bands, Perkins crit both directions, flanking +2 and its exclusions, natural 20/1 saves, cinematic natural 20 zero damage, shove/drop-prone/stand-cost/ranged-vs-prone, usage die all three sides, companion morale, legendary resistance counter + announcement fact, summon initiative rows, Heroic Inspiration any-die, exhaustion at zero, exhaustion as currency core, healing surge, overheal five fences, initiative tie by Dexterity, morale leader trigger), plus the A1/A2 regression tests named above. Test asserts on system-rolled outcomes model every branch (HANDOFF §4). Named imports static-checked against actual exports.

**Numbers:** reaction audit count reported (C). Live-scene spend reported against the cap below. Suite counts: touched suites green by the builder; full gate is Zach's run.

## Verification

- **Prove a throwaway database before running suites.** On 2026-12-22 suites wrote to the real database; Zach chose the repaired swap and it verified clean. Six test-era backups must never be restored from. State in the report how you proved the throwaway database (path/connection evidence), before any suite or live scene runs.
- Builder runs the touched suites and iterates to green; Zach runs the full gate (`npm test`) himself. Never claim the gate. A report handed over by Zach means his gate came back green; your report must not pre-claim it.
- **Live scenes on the main voice, throwaway database, spend-verified** so a silent fallback to the offline model cannot fake a pass. A storytelling cost line is the tell the main voice is live; include per-scene cost and total. **Cost cap for live scenes: $8.** If you will exceed it, stop and report instead of spending past it.
- **Secret-leak check** for every prompt change: no secret, hidden difficulty, enemy hit-point number, or engine-internal wording reaches player-facing text. Run it and report the result; a leak is a failure, not a footnote.
- `node --check` is syntax only; static-check named imports. Raw test INSERTs list every NOT NULL column with no default.
- Fix-as-you-find-it for sibling defects; do not over-engineer rare edges — name them as known edges in the report.

## Decisions already made

Zach, 2026-12-23, unless noted. Not re-decided by the builder; a proposal in your report is never recorded as his ruling.

- Loot is found, not awarded; Dungeon Master announces/searches only when the party opts to search; beasts yield body components; Dungeon Master's Guide-style treasure tiers by challenge rating; hoard about once per tier, heists may find more but level-appropriate. (Full loot design is the next section.)
- Morale kept, including +1; break announced in the Dungeon Master's voice with the +1 stated; fleeing announced when it happens. Triggers: half casualties and leader falling (Q50). Companions roll morale; player character never does (Q38).
- Rest judged in the fiction, no planning checklist (A7).
- Illegal Dungeon Master moves are root-caused and prevented, not reworded (A4).
- Waiting time accepted — each individual in combat is an individual; no grouping for speed.
- Experience totaled at session end per convention.
- Q1–Q50 as itemized in B/C/D, including explicit exclusions: ambushers-first post-MVP (Q3), grid post-MVP (Q13), ±10 critical saves rejected (Q35), degrees-of-failure not adopted (Q35).
- Player rolls all their own dice and types them; typed dice final (Q39, Q47); engine does math after; no difficulty number in the math panel; no Roll d20 button; no model/computing names player-facing.
- Heroic Inspiration from resting is Human-only (2026-12-02); Q42 changes only how it is spent.
- Overheal cap is **level**, against the PM recommendation of half maximum — implement Zach's number.
- Systems are attempts, not settled best ways (2026-12-18): if play in the live scenes shows a better shape for any rule above, report the evidence honestly; do not quietly substitute your shape for Zach's ruling.

### G. Open implementation details — propose, do not settle

These were not settled by Zach. Build the settled core around them; where a detail blocks building, implement the narrowest reading that does not settle rule shape, flag it, and put the question in the report under "Needs Zach's decision" in full plain terms. Never invent the number and call it the rule.

- **Ammunition usage die (Q37):** which ammunition types it covers (arrows only, or bolts/bullets/thrown), whether it rolls only after fights where a ranged weapon was used, what "empty" means mid-fight, magical ammunition handling, restocking.
- **Exhaustion as currency (Q44):** the spend floor (how high exhaustion can be pushed by spending), exact menu and prices beyond the settled core (reroll / stop bleeding / crit-fail-to-pass; powerful spell two), who may spend (player character only, or companions too).
- **Exhaustion at zero (Q43):** interaction with knockout/stable (Q17), with the 10% save wake-up exhaustion (Q25), and whether the new level applies to the death saves that follow in the same fight.
- **10% save (Q25):** exact trigger moment for the single-player-character version, exact exhaustion amount on waking, which costs apply in which case (party vs single), whether a plausible savior is a hard gate or the roll decides and the fiction supplies the savior.
- **Counterspell (C):** whether Arcana success also reveals slot level, whether knowing the spell makes identification automatic, any proficiency gate on the free Arcana roll.
- **Reaction roll (Q32):** exact Charisma push mechanics if the November shape is ambiguous in code (modifier added, capped, or advantage), and which encounters are exempt beyond Q31's exceptions.
- **Chase (Q18):** obstacle table contents, whether the group-check shortcut is needed for any case, exhaustion interaction with Q43/Q44.
- **Improvisation (Q23):** precedent storage shape and how a precedent is surfaced to the Dungeon Master later.
- **Healing surge (Q45) / overheal (Q46):** whether a healing surge's Hit Die healing counts as in-play healing for overheal (fence 5 excludes Hit Dice spent resting; a surge is mid-fight), and companion/enemy overheal applicability.
- **Knockout (Q17):** exact wake timing beyond healed/revived/rest/few hours.
- **Cover UI (D):** display wording for three-quarters cover given Zach named half/full.

## Report requirements

Report at `docs/pm/reports/combat-systems-review-REPORT.md`, in the HANDOFF §3 order: Understanding; Verdict (one line); Files changed (path + size, new vs edited, migrations numbered); What was built in gameplay terms; Test results (touched suites with counts, exact failures if red); Cost and usage (live-scene spend vs the $8 cap, session cost vs the $30/month Claude Code cap if measurable); Not done / still open (named, with why — nothing silently dropped); Decisions made inside the brief's latitude (each reversible, with reversal cost, for Zach's veto); Needs Zach's decision (full plain-terms questions, one per item — include every G item you encountered); Verification evidence (commit hash + branch + PC repo path; SHA-256 per changed file; test names/counts; exact :5173 steps for visible UI changes).

Job-specific, also required:

1. **Per-item ledger:** every A/B/C/D item marked built / changed / verified-already-built / not done, with evidence. The 50 rulings must each be accounted for.
2. **Root-cause section for A4:** why illegal Dungeon Master moves were attempted, what changed structurally, and evidence no technical refusal or untrue text reaches the player in the live scenes.
3. **Reaction audit table (C):** total reactions, requiring input/roll, already mechanical, made mechanical in this job, staying automatic with reasons.
4. **Live-scene table:** scenes 1–12, transcript location, verdict per scene, every narration/engine mismatch with cause or "untraced", per-scene and total cost, spend-verification evidence.
5. **Throwaway-database proof** stated before suite/scene results.
6. **Secret-leak check result** for all prompt changes.
7. Never report done with red tests, never claim Zach's gate, never credit Zach for code or tests.

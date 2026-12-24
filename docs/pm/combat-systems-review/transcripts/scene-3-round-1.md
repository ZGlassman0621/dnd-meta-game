# Scene 3, round 1

```text
OPENING: Morning sunlight lies bright on the Millford road, but the sunken lane between its hedge banks still holds the night’s damp. Ahead, an overturned cart blocks most of the way, one wheel turning lazily above a spill of flour and split sacks. A stone well stands beside the ditch, its bucket rope trailing into the mud.

Three bandits have a grey-haired carter backed against the cart. One presses a short sword beneath his chin while another rifles through a strongbox. The third, a broad woman in rust

#1 > I draw my sword. "Let him go!" I attack the nearest bandit, and Wren comes in beside me.  (200, 1 calls, hp 24, Wren 9+0 0/0)
Your sword clears its scabbard with a bright rasp. The broad woman in rust-stained mail turns from the road, her long knife rising as you close with her across the rutted lane. Behind her, the man holding the carter swears and drags his captive backward, while the other abandons the strongbox and snatches up a cudgel.

Everybody finds their footing first. Nothing is spent. What do you do instead?

🎲 Roll a d20 for initiative — I add +1 (Dex) after. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Bandit Cudgel | Bandit Leader | Wren | Bandit Swordsman
   FOES Bandit Leader active 12/12 | Bandit Swordsman active 9/9 | Bandit Cudgel active 9/9
   --call 1 TOLD: I draw my sword. "Let him go!" I attack the nearest bandit, and Wren comes in beside me.
   --RAW: Your sword clears its scabbard with a bright rasp. The broad woman in rust-stained mail turns from the road, her long knife rising as you close with her across the rutted lane. Behind her, the man holding the carter swears and drags his captive backward, while the other abandons the strongbox and snatches up a cudgel.

[ATTACK: Attacker="Player" Target="Bandit Leader"]

[COMBAT_START: Enemies="Bandit Leader (HP 12, AC 14, ATK +4, DMG 1d6+2), Bandit Swordsman (HP 9, AC 13, ATK +4, DMG 1d6+2), Bandit Cudgel (HP 9, AC 12, ATK +3, DMG 1d6+1)" Landmarks="overturned cart (half cover), stone well (three-quarters cover), spilled flour and split sacks (difficult footing)" Near="Bandit Leader" Far="Bandit Swordsman,Bandit Cudgel" Leader="Bandit Leader" Narrow="true"]

#2 > 12  (200, 4 calls, hp 24, Wren 9+0 0/0)
13 for your initiative. Bandit Cudgel moves first; the order is Bandit Cudgel, Bandit Leader, Wren, Tamsin Reed and Bandit Swordsman.

The man with the cudgel scrambles past the overturned cart, boots skidding in the spilled flour. He comes in low and swings the heavy club at your ribs, putting his whole shoulder behind it.
Bandit Cudgel misses you.

The broad woman plants her boots in the spilled flour and drives at you, feinting high before punching her long knife toward your throat. “Should’ve kept walking.”
Bandit Leader misses you.

The leader and cudgel-man are packed close around you in the narrow lane, with the overturned cart blocking any easy flank. Wren plants her injured leg carefully and cuts at the leader’s exposed side. “One at a time.”
Wren misses Bandit Leader.

The bandit leader stands a short way off, unscathed, long knife ready; Wren is close beside you. The cudgel-man and swordsman are farther back by the stone well. The overturned cart offers partial cover, the well’s rim considerably more, and spilled flour and split sacks clutter the ground between.
   STRIP Bandit Cudgel | Bandit Leader | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader active 12/12 | Bandit Swordsman active 9/9 | Bandit Cudgel active 9/9
   --call 1 TOLD: t Cudgel does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Bandit Cudgel's action and for an attack emit [ENEMY_ATTACK: Enemy="Bandit Cudgel" Target="Tamsin Reed"] (or whoever Bandit Cudgel would go for as Target); for a spell, [ENEMY_CAST: …]; if Bandit Cudgel runs off, [ENEMY_FLEE: Enemy="Bandit Cudgel"]; if Bandit Cudgel gives up, [ENEMY_SURRENDER: Enemy="Bandit Cudgel"]; if Bandit Cudgel's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Bandit Cudgel only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The man with the cudgel scrambles past the overturned cart, boots skidding in the spilled flour. He comes in low and swings the heavy club at your ribs, putting his whole shoulder behind it.

[ENEMY_ATTACK: Enemy="Bandit Cudgel" Target="Tamsin Reed"]
   --call 2 TOLD: t Leader does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Bandit Leader's action and for an attack emit [ENEMY_ATTACK: Enemy="Bandit Leader" Target="Tamsin Reed"] (or whoever Bandit Leader would go for as Target); for a spell, [ENEMY_CAST: …]; if Bandit Leader runs off, [ENEMY_FLEE: Enemy="Bandit Leader"]; if Bandit Leader gives up, [ENEMY_SURRENDER: Enemy="Bandit Leader"]; if Bandit Leader's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Bandit Leader only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The broad woman plants her boots in the spilled flour and drives at you, feinting high before punching her long knife toward your throat. “Should’ve kept walking.”

[ENEMY_ATTACK: Enemy="Bandit Leader" Target="Tamsin Reed"]
   --call 3 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Tamsin Reed's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Tamsin Reed called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Tamsin Reed what to do, if that is like them, and still acts.]
   --RAW: The leader and cudgel-man are packed close around you in the narrow lane, with the overturned cart blocking any easy flank. Wren plants her injured leg carefully and cuts at the leader’s exposed side. “One at a time.”

[ATTACK: Attacker="Wren" Target="Bandit Leader"]
   --call 4 TOLD: nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Bandit Cudgel: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded); far (needs a Dash or a ranged attack); at well back
- Bandit Leader: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded); near (reachable this turn); at a short way off; their leader
- Wren: near (reachable this turn); at a short way off
- Bandit Swordsman: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded); far (needs a Dash or a ranged attack); at well back
- Landmarks: overturned cart (half cover), stone well (three-quarters cover), spilled flour and split sacks.]
   --RAW: The bandit leader stands a short way off, unscathed, long knife ready; Wren is close beside you. The cudgel-man and swordsman are farther back by the stone well. The overturned cart offers partial cover, the well’s rim considerably more, and spilled flour and split sacks clutter the ground between.

#3 > "Wren, take the one by the well! And you three, last chance to walk away!"  (200, 1 calls, hp 24, Wren 9+0 0/0)
The cudgel whistles past your ribs, and the leader’s knife glances off your mail. Wren’s answering cut misses the leader by a hand’s breadth.

She shifts her footing, eyes flicking toward the pair by the well. “I heard you. Try not to get surrounded while I’m busy.”

The bandits give no sign of taking your offer.
   STRIP Bandit Cudgel | Bandit Leader | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader active 12/12 | Bandit Swordsman active 9/9 | Bandit Cudgel active 9/9
   --call 1 TOLD: "Wren, take the one by the well! And you three, last chance to walk away!"
   --RAW: The cudgel whistles past your ribs, and the leader’s knife glances off your mail. Wren’s answering cut misses the leader by a hand’s breadth.

She shifts her footing, eyes flicking toward the pair by the well. “I heard you. Try not to get surrounded while I’m busy.”

The bandits give no sign of taking your offer.

#4 > I swing my longsword at the nearest bandit.  (200, 1 calls, hp 24, Wren 9+0 0/0)
You bring your longsword around at the bandit leader, close enough now to see the rust flaking from her mail as she turns to meet the blow.

🎲 Roll a d20 to attack Bandit Leader with your Longsword — I add +5 and check it against Bandit Leader's AC. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP Bandit Cudgel | Bandit Leader | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader active 12/12 | Bandit Swordsman active 9/9 | Bandit Cudgel active 9/9
   --call 1 TOLD: I swing my longsword at the nearest bandit.
   --RAW: You bring your longsword around at the bandit leader, close enough now to see the rust flaking from her mail as she turns to meet the blow.

[ATTACK: Attacker="Player" Target="Bandit Leader"]

#5 > 15  (200, 0 calls, hp 24, Wren 9+0 0/0)
You hit Bandit Leader.

🎲 Roll 1d8 for damage — I add +3 after. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP Bandit Cudgel | Bandit Leader | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader active 12/12 | Bandit Swordsman active 9/9 | Bandit Cudgel active 9/9

#6 > 5  (200, 1 calls, hp 24, Wren 9+0 0/0)
8 slashing damage to Bandit Leader. Bandit Leader is still up, and looks bloodied (bleeding openly, limping, armor broken, snarling in pain, clearly weakened).

You hit Bandit Leader for 8 damage. Bandit Leader looks bloodied (bleeding openly, limping, armor broken, snarling in pain, clearly weakened).

What else do you do?
   STRIP Bandit Cudgel | Bandit Leader | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader active 4/12 | Bandit Swordsman active 9/9 | Bandit Cudgel active 9/9
   --call 1 TOLD: 5
   --RAW: 8 slashing damage to Bandit Leader. Bandit Leader is still up, and looks bloodied (bleeding openly, limping, armor broken, snarling in pain, clearly weakened).

#7 > I end my turn. [end_turn]  (200, 5 calls, hp 20, Wren 9+0 0/0)


The swordsman shoves the carter aside and pounds up the lane, short sword leveled as he rushes to reach you before his wounded leader falls.

The cudgel-man sees his leader bleeding and barrels up the lane toward you, boots pounding through the spilled flour as he raises his club.

Bleeding through her broken mail, the bandit leader snarls and lunges again, hooking her free hand toward your collar as she drives the long knife low beneath your guard.
Bandit Leader hits you for 4 damage. You have 20 of 24 hit points left.

Wren ignores the opening to chase them and cuts hard at the leader’s injured side. “Finish this one first.”
Wren hits Bandit Leader for 4 damage. Bandit Leader falls dead.
With Bandit Leader down, the enemy's morale is broken. Bandit Cudgel turns to flee. Bandit Swordsman stands and fights on, shaken. Your side gains a +1 to attack rolls against the enemy now that their nerve has gone.

The bandit leader lies dead in the spilled flour, and the cudgel-man has fled. Wren is locked in close combat a short way off, while the swordsman remains well back and unscathed. The overturned cart offers half cover and the stone well three-quarters cover, with split sacks and flour cluttering the lane.
   STRIP Bandit Cudgel [fled] | Bandit Leader [dead] | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader dead 0/12 | Bandit Swordsman active 9/9 | Bandit Cudgel fled 9/9
   --call 1 TOLD:  move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Bandit Swordsman's action and for an attack emit [ENEMY_ATTACK: Enemy="Bandit Swordsman" Target="Tamsin Reed"] (or whoever Bandit Swordsman would go for as Target); for a spell, [ENEMY_CAST: …]; if Bandit Swordsman runs off, [ENEMY_FLEE: Enemy="Bandit Swordsman"]; if Bandit Swordsman gives up, [ENEMY_SURRENDER: Enemy="Bandit Swordsman"]; if Bandit Swordsman's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Bandit Swordsman only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The swordsman shoves the carter aside and pounds up the lane, short sword leveled as he rushes to reach you before his wounded leader falls.

[DASH: Target="Bandit Swordsman"]
   --call 2 TOLD: t Cudgel does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Bandit Cudgel's action and for an attack emit [ENEMY_ATTACK: Enemy="Bandit Cudgel" Target="Tamsin Reed"] (or whoever Bandit Cudgel would go for as Target); for a spell, [ENEMY_CAST: …]; if Bandit Cudgel runs off, [ENEMY_FLEE: Enemy="Bandit Cudgel"]; if Bandit Cudgel gives up, [ENEMY_SURRENDER: Enemy="Bandit Cudgel"]; if Bandit Cudgel's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Bandit Cudgel only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The cudgel-man sees his leader bleeding and barrels up the lane toward you, boots pounding through the spilled flour as he raises his club.

[DASH: Target="Bandit Cudgel"]
   --call 3 TOLD: t Leader does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Bandit Leader's action and for an attack emit [ENEMY_ATTACK: Enemy="Bandit Leader" Target="Tamsin Reed"] (or whoever Bandit Leader would go for as Target); for a spell, [ENEMY_CAST: …]; if Bandit Leader runs off, [ENEMY_FLEE: Enemy="Bandit Leader"]; if Bandit Leader gives up, [ENEMY_SURRENDER: Enemy="Bandit Leader"]; if Bandit Leader's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Bandit Leader only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Bleeding through her broken mail, the bandit leader snarls and lunges again, hooking her free hand toward your collar as she drives the long knife low beneath your guard.

[ENEMY_ATTACK: Enemy="Bandit Leader" Target="Tamsin Reed"]
   --call 4 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Tamsin Reed's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Tamsin Reed called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Tamsin Reed what to do, if that is like them, and still acts.]
   --RAW: The wounded leader is locked with you in the narrow lane, while the other two remain back by the well and its high stone rim. Wren ignores the opening to chase them and cuts hard at the leader’s injured side. “Finish this one first.”

[ATTACK: Attacker="Wren" Target="Bandit Leader"]
   --call 5 TOLD: layer what Tamsin Reed sees at this moment: who is right in front of them and how they look, who else is in reach or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Bandit Cudgel: FLED
- Bandit Leader: DEAD; their leader
- Wren: engaged (in melee); at a short way off
- Bandit Swordsman: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded); far (needs a Dash or a ranged attack); at well back
- Landmarks: overturned cart (half cover), stone well (three-quarters cover), spilled flour and split sacks.]
   --RAW: The bandit leader lies dead in the spilled flour, and the cudgel-man has fled. Wren is locked in close combat a short way off, while the swordsman remains well back and unscathed. The overturned cart offers half cover and the stone well three-quarters cover, with split sacks and flour cluttering the lane.

#8 > I swing my longsword at the nearest bandit.  (200, 1 calls, hp 20, Wren 9+0 0/0)
Your target is too far away for the Longsword. Nothing is spent. What do you do instead?
   STRIP Bandit Cudgel [fled] | Bandit Leader [dead] | Wren | >Tamsin Reed | Bandit Swordsman
   FOES Bandit Leader dead 0/12 | Bandit Swordsman active 9/9 | Bandit Cudgel fled 9/9
   --call 1 TOLD: I swing my longsword at the nearest bandit.
   --RAW: You turn your longsword toward the last bandit standing—the swordsman, still well back beyond the flour-strewn ground.

[ATTACK: Attacker="Player" Target="Bandit Swordsman"]

#9 > I end my turn. [end_turn]  (200, 1 calls, hp 20, Wren 9+0 0/0)


The swordsman stops short, staring at his dead leader and the empty stretch of road where the cudgel-man fled. He wheels around and crashes through a gap in the hedge, abandoning the strongbox and the carter.
Bandit Swordsman turns and runs from the fight.

The fight is over. Bandit Leader is dead; Bandit Swordsman and Bandit Cudgel got away.
   STRIP 
   FOES Bandit Leader dead 0/12 | Bandit Swordsman fled 9/9 | Bandit Cudgel fled 9/9
   --call 1 TOLD:  move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Bandit Swordsman's action and for an attack emit [ENEMY_ATTACK: Enemy="Bandit Swordsman" Target="Tamsin Reed"] (or whoever Bandit Swordsman would go for as Target); for a spell, [ENEMY_CAST: …]; if Bandit Swordsman runs off, [ENEMY_FLEE: Enemy="Bandit Swordsman"]; if Bandit Swordsman gives up, [ENEMY_SURRENDER: Enemy="Bandit Swordsman"]; if Bandit Swordsman's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Bandit Swordsman only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The swordsman stops short, staring at his dead leader and the empty stretch of road where the cudgel-man fled. He wheels around and crashes through a gap in the hedge, abandoning the strongbox and the carter.

[ENEMY_FLEE: Enemy="Bandit Swordsman"]

RECORDS {"enemies":[{"name":"Bandit Cudgel","state":"alive","current_hp":9,"max_hp":9,"how_left":"fled"},{"name":"Bandit Leader","state":"dead","current_hp":0,"max_hp":12,"how_left":"dead"},{"name":"Bandit Swordsman","state":"alive","current_hp":9,"max_hp":9,"how_left":"fled"}],"rulings":[],"meetings":[],"gear":[]}
```

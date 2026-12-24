# Scene 9, round 1

```text
OPENING: Morning sunlight reaches the ravine floor in pale strips. You and Wren crouch behind a wrecked supply cart at the edge of the goblin camp, close enough to smell grease smoking in the great cook fire.

A rough palisade of sharpened stakes rings the clearing—waist-high, solid enough to shelter behind. Five goblins quarrel around the fire while their boss, a broad brute wearing a scavenged breastplate, watches from an overturned wagon. Two wolves prowl beyond him. Their pen stands open, its gate ha

#1 > I attack the goblin boss.  (200, 1 calls, hp 60, Wren 40+0 0/0)
You break from behind the wrecked cart, longsword clearing its sheath as you cross the open ground toward the goblin boss.

The camp erupts. The small goblin forgets its knife and the child; the wolves wheel toward you, hackles rising. The boss snatches a notched scimitar from the wagon and plants himself between its wheels, grinning through broken teeth.

“There’s my amusement!”

Behind you, Wren mutters, “Straight at the biggest. Naturally.” Her own sword rings free.

The overturned wagon offers half cover beside the boss. The stake palisade gives half cover along the camp’s edge, while the great cook fire burns between you and the quarreling goblins. The bound elf child lies dangerously close to the gathering wolves.
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 21/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 active 7/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD: I attack the goblin boss.
   --RAW: You break from behind the wrecked cart, longsword clearing its sheath as you cross the open ground toward the goblin boss.

The camp erupts. The small goblin forgets its knife and the child; the wolves wheel toward you, hackles rising. The boss snatches a notched scimitar from the wagon and plants himself between its wheels, grinning through broken teeth.

“There’s my amusement!”

Behind you, Wren mutters, “Straight at the biggest. Naturally.” Her own sword rings free.

The overturned wagon offers half cover beside the boss. The stake palisade gives half cover along the camp’s edge, while the great cook fire burns between you and the quarreling goblins. The bound elf child lies dangerously close to the gathering wolves.

[SET_ROOM: Name="Goblin camp" Features="Stake palisade:cover_half:half, Overturned wagon:cover_half:half, Great cook fire:hazard_zone" Exits="South:ravine trail"]

[COMBAT_START: Enemies="Goblin Boss (HP 21, AC 17, ATK +4, DMG 1d6+2), Goblin (HP 7, AC 15, ATK +4, DMG 1d6+2), Goblin (HP 7, AC 15, ATK +4, DMG 1d6+2), Goblin (HP 7, AC 15, ATK +4, DMG 1d6+2), Goblin (HP 7, AC 15, ATK +4, DMG 1d6+2), Goblin (HP 7, AC 15, ATK +4, DMG 1d6+2), Wolf (HP 11, AC 13, ATK +4, D

#2 > I end my turn. [end_turn]  (200, 10 calls, hp 32, Wren 32+0 0/0)


The nearer wolf drops its muzzle and bounds across the clearing, kicking ash from the fire ring as it lunges for Tamsin’s legs.
Wolf 2 hits you, a savage critical blow, for 13 damage. You have 47 of 60 hit points left.

The second wolf skids past the fire ring and lunges at Tamsin, jaws snapping for their sword arm.
Wolf 1 misses you.

The bread-baiting goblin bares its teeth and scurries toward Tamsin, trying to dart behind the wolves and slash low with its rusty scimitar.
Goblin 1 misses you.

Goblin 4 skirts the other side of the fire, leaving its quarrel unfinished as it darts toward Wren. It hacks at her knee with a rusted scimitar, trying to drive her away from Tamsin.
Goblin 4 hits Wren for 8 damage. Wren has 32 hit points left.

Tamsin is hemmed in by both wolves and a goblin, while Goblin 4 stands within Wren’s reach; the overturned wagon is the nearest cover. Wren turns the cut on her leg into a low curse, plants her feet, and answers with a hard slash at the goblin’s chest.
Wren hits Goblin 4 for 13 damage. Goblin 4 falls dead.

Goblin 3 vaults the scattered firewood and rushes Tamsin, trying to stab through the chaos of snapping wolves and flashing steel.
Goblin 3 misses you.

Goblin 5 creeps in behind the others and jabs its scimitar toward a gap in Tamsin’s armor.
Goblin 5 misses you.

The smallest goblin scrambles after its fellows, scimitar held in both hands. It darts between them and slashes wildly at Tamsin’s legs.
Goblin 2 hits you for 8 damage. You have 39 of 60 hit points left.

The goblin boss shoulders past the wolves, muscles straining under his stolen breastplate. “Leave the head!” he roars, bringing his notched scimitar down in a brutal two-handed chop.
Goblin Boss hits you for 7 damage. You have 32 of 60 hit points left.

The goblin boss looms right in front of you, unscathed in his scavenged breastplate, with both wolves and four goblins pressing close around him. Wren remains on her feet beside Goblin 4’s body, and the overturned wagon near the boss offers half cover. The great cook fire burns close by, separating the melee from the bound elf child.
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 21/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD:  (round 1): It is Wolf 2's turn. You control Wolf 2: choose what Wolf 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 2" Target="Tamsin Reed"] (or whoever Wolf 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 2 runs off, [ENEMY_FLEE: Enemy="Wolf 2"]; if Wolf 2 gives up, [ENEMY_SURRENDER: Enemy="Wolf 2"]; if Wolf 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The nearer wolf drops its muzzle and bounds across the clearing, kicking ash from the fire ring as it lunges for Tamsin’s legs. [ENEMY_ATTACK: Enemy="Wolf 2" Target="Tamsin Reed"]
   --call 2 TOLD:  (round 1): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The second wolf skids past the fire ring and lunges at Tamsin, jaws snapping for their sword arm. [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The bread-baiting goblin bares its teeth and scurries toward Tamsin, trying to dart behind the wolves and slash low with its rusty scimitar. [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"]
   --call 4 TOLD:  4's turn. You control Goblin 4: choose what Goblin 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 4" Target="Tamsin Reed"] (or whoever Goblin 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 4 runs off, [ENEMY_FLEE: Enemy="Goblin 4"]; if Goblin 4 gives up, [ENEMY_SURRENDER: Enemy="Goblin 4"]; if Goblin 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 4 skirts the other side of the fire, leaving its quarrel unfinished as it darts toward Wren. It hacks at her knee with a rusted scimitar, trying to drive her away from Tamsin. [ENEMY_ATTACK: Enemy="Goblin 4" Target="Wren"]
   --call 5 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Tamsin Reed's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Tamsin Reed called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Tamsin Reed what to do, if that is like them, and still acts.]
   --RAW: Tamsin is hemmed in by both wolves and a goblin, while Goblin 4 stands within Wren’s reach; the overturned wagon is the nearest cover. Wren turns the cut on her leg into a low curse, plants her feet, and answers with a hard slash at the goblin’s chest. [ATTACK: Attacker="Wren" Target="Goblin 4"]
   --call 6 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 vaults the scattered firewood and rushes Tamsin, trying to stab through the chaos of snapping wolves and flashing steel. [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"]
   --call 7 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 creeps in behind the others and jabs its scimitar toward a gap in Tamsin’s armor. [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"]
   --call 8 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The smallest goblin scrambles after its fellows, scimitar held in both hands. It darts between them and slashes wildly at Tamsin’s legs. [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"]
   --call 9 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss shoulders past the wolves, muscles straining under his stolen breastplate. “Leave the head!” he roars, bringing his notched scimitar down in a brutal two-handed chop. [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"]
   --call 10 TOLD: gain. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Wolf 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Wolf 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 4: DEAD
- Wren: on their feet
- Goblin 3: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 5: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin Boss: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded); their leader]
   --RAW: The goblin boss looms right in front of you, unscathed in his scavenged breastplate, with both wolves and four goblins pressing close around him. Wren remains on her feet beside Goblin 4’s body, and the overturned wagon near the boss offers half cover. The great cook fire burns close by, separating the melee from the bound elf child.

#3 > I attack the goblin boss, or if he is down the nearest goblin.  (200, 1 calls, hp 32, Wren 32+0 0/0)
The goblin boss is still standing, though he rocks back on his heels after his heavy chop. You drive your longsword toward the seam beneath his scavenged breastplate before he can raise his scimitar again.

🎲 Roll a d20 to attack Goblin Boss with your Longsword — I add +6 and check it against Goblin Boss's AC. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 21/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD: I attack the goblin boss, or if he is down the nearest goblin.
   --RAW: The goblin boss is still standing, though he rocks back on his heels after his heavy chop. You drive your longsword toward the seam beneath his scavenged breastplate before he can raise his scimitar again.

[ATTACK: Attacker="Player" Target="Goblin Boss"]

#4 > 17  (200, 0 calls, hp 32, Wren 32+0 0/0)
You hit Goblin Boss.

🎲 Roll 1d8 for damage — I add +3 after. Add "knock out" if you want them alive should this blow drop them. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 21/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11

#5 > 5  (200, 1 calls, hp 32, Wren 32+0 0/0)
You hit Goblin Boss.

You hit Goblin Boss for 8 damage. Goblin Boss looks winded.

What else do you do?
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD: 5
   --RAW: You hit Goblin Boss.

#6 > I end my turn. [end_turn]  (200, 9 calls, hp 20, Wren 32+0 0/0)


Wolf 2 springs at Tamsin again, jaws snapping for their bloodied leg to drag them down.
Wolf 2 hits you for 5 damage. You have 27 of 60 hit points left.

Wolf 1 circles in from Tamsin’s other side and lunges low, teeth snapping at their wounded leg.
Wolf 1 misses you.

Goblin 1 darts between the wolves, trying to use their lunges to mask a quick scimitar thrust at Tamsin’s side.
Goblin 1 misses you.

The goblin boss and both wolves are packed around Tamsin, with Goblin 4’s body at Wren’s feet and the overturned wagon offering the nearest cover.
Wren misses Wolf 2.

Goblin 3 slips behind Wolf 2 and hacks at Tamsin’s exposed side, trying to bring them down while the wolves keep them occupied.
Goblin 3 misses you.

Goblin 5 crouches low and darts in behind its fellow, jabbing its scimitar toward Tamsin’s hip.
Goblin 5 hits you for 7 damage. You have 20 of 60 hit points left.

Goblin 2 ducks beneath the boss’s arm and slashes two-handed at Tamsin’s knee, eager to be the one who brings the fighter down.
Goblin 2 misses you.

The boss’s chest heaves beneath his dented breastplate. He points his notched scimitar at Tamsin and roars, “Bring them down!” before chopping at their shoulder.
Goblin Boss misses you.

The goblin boss is right in front of you, winded beneath his dented breastplate, with both unscathed wolves and four goblins crowding close. Wren is on her feet beside Goblin 4’s body. The overturned wagon near the boss offers half cover, and the great cook fire separates the melee from the bound elf child.
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD:  (round 2): It is Wolf 2's turn. You control Wolf 2: choose what Wolf 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 2" Target="Tamsin Reed"] (or whoever Wolf 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 2 runs off, [ENEMY_FLEE: Enemy="Wolf 2"]; if Wolf 2 gives up, [ENEMY_SURRENDER: Enemy="Wolf 2"]; if Wolf 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 2 springs at Tamsin again, jaws snapping for their bloodied leg to drag them down.

[ENEMY_ATTACK: Enemy="Wolf 2" Target="Tamsin Reed"]
   --call 2 TOLD:  (round 2): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 circles in from Tamsin’s other side and lunges low, teeth snapping at their wounded leg.

[ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 darts between the wolves, trying to use their lunges to mask a quick scimitar thrust at Tamsin’s side.

[ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"]
   --call 4 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Tamsin Reed's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Tamsin Reed called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Tamsin Reed what to do, if that is like them, and still acts.]
   --RAW: The goblin boss and both wolves are packed around Tamsin, with Goblin 4’s body at Wren’s feet and the overturned wagon offering the nearest cover. Wren steps over the corpse and cuts hard at Wolf 2’s flank, trying to break the press around Tamsin.

[ATTACK: Attacker="Wren" Target="Wolf 2"]
   --call 5 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 slips behind Wolf 2 and hacks at Tamsin’s exposed side, trying to bring them down while the wolves keep them occupied.

[ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"]
   --call 6 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 crouches low and darts in behind its fellow, jabbing its scimitar toward Tamsin’s hip.

[ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"]
   --call 7 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 ducks beneath the boss’s arm and slashes two-handed at Tamsin’s knee, eager to be the one who brings the fighter down.

[ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"]
   --call 8 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The boss’s chest heaves beneath his dented breastplate. He points his notched scimitar at Tamsin and roars, “Bring them down!” before chopping at their shoulder.

[ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"]
   --call 9 TOLD:  again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Wolf 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Wolf 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 4: DEAD
- Wren: on their feet
- Goblin 3: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 5: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Goblin Boss: winded (scratches, dented armor, sweating, breathing hard, losing its footing); their leader]
   --RAW: The goblin boss is right in front of you, winded beneath his dented breastplate, with both unscathed wolves and four goblins crowding close. Wren is on her feet beside Goblin 4’s body. The overturned wagon near the boss offers half cover, and the great cook fire separates the melee from the bound elf child.

#7 > I attack the goblin boss, or if he is down the nearest goblin.  (200, 1 calls, hp 20, Wren 32+0 0/0)
The boss staggers after his missed chop, sweat streaking his face beneath his battered breastplate. You press him with a sharp thrust toward his chest before he can recover.

🎲 Roll a d20 to attack Goblin Boss with your Longsword — I add +6 and check it against Goblin Boss's AC. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD: I attack the goblin boss, or if he is down the nearest goblin.
   --RAW: The boss staggers after his missed chop, sweat streaking his face beneath his battered breastplate. You press him with a sharp thrust toward his chest before he can recover.

[ATTACK: Attacker="Player" Target="Goblin Boss"]

#8 > 9  (200, 1 calls, hp 20, Wren 32+0 0/0)
You attack Goblin Boss.

You miss Goblin Boss.

What else do you do?
   STRIP >Tamsin Reed | Wolf 2 | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 active 11/11
   --call 1 TOLD: 9
   --RAW: You attack Goblin Boss.

#9 > I end my turn. [end_turn]  (200, 8 calls, hp 0, Wren 32+0 0/0)


Wolf 2 drops low and lunges at Tamsin Reed’s bloodied leg, jaws gaping to drag them down.
Wolf 2 hits you for 7 damage. You have 13 of 60 hit points left.

Wolf 1 closes on Tamsin Reed’s opposite side and lunges for their wounded leg, trying to pull them down between the two wolves.
Wolf 1 hits you for 7 damage. You have 6 of 60 hit points left.

Goblin 1 darts between the wolves and thrusts its scimitar toward a gap in Tamsin Reed’s armor, shrieking, “Fall already!”
Goblin 1 misses you.

Wren stands over Goblin 4’s body with Tamsin hemmed in only a stride away, the wolves between her and the cover of the overturned wagon. She drives her longsword toward Wolf 2’s ribs, trying to cut some breathing room into the press.
Wren hits Wolf 2 for 13 damage. Wolf 2 falls dead.

Goblin 3 wriggles between its fellows and hacks at Tamsin Reed’s side, trying to find an opening while the wolves snap at their legs.
Goblin 3 hits you for 3 damage. You have 3 of 60 hit points left.

Goblin 5 ducks beneath Wolf 2’s snapping jaws and drives its scimitar at Tamsin Reed’s hip, trying to finish the wounded fighter before Wren can break through.
Goblin 5 misses you.

Goblin 2 scrambles in under Goblin 5’s arm and swings its rusty scimitar low at Tamsin Reed, eager to claim the finishing blow before the boss.
Goblin 2 misses you.

The goblin boss’s chest heaves beneath his dented breastplate. With a furious bellow, he swings his notched scimitar at Tamsin Reed, determined to claim the kill himself.
Goblin Boss hits you for 6 damage. You go down.
Going down costs Tamsin Reed a level of exhaustion, now 1: 2 off every d20 roll until rested.
With Tamsin Reed down, Wren breaks and runs from the fight.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Wolf 2 [dead] | Wolf 1 | Goblin 1 | Goblin 4 [dead] | Wren [fled] | Goblin 3 | Goblin 5 | Goblin 2 | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD:  (round 3): It is Wolf 2's turn. You control Wolf 2: choose what Wolf 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 2" Target="Tamsin Reed"] (or whoever Wolf 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 2 runs off, [ENEMY_FLEE: Enemy="Wolf 2"]; if Wolf 2 gives up, [ENEMY_SURRENDER: Enemy="Wolf 2"]; if Wolf 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 2 drops low and lunges at Tamsin Reed’s bloodied leg, jaws gaping to drag them down.

[ENEMY_ATTACK: Enemy="Wolf 2" Target="Tamsin Reed"]
   --call 2 TOLD:  (round 3): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 closes on Tamsin Reed’s opposite side and lunges for their wounded leg, trying to pull them down between the two wolves.

[ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 darts between the wolves and thrusts its scimitar toward a gap in Tamsin Reed’s armor, shrieking, “Fall already!”

[ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"]
   --call 4 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Tamsin Reed's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Tamsin Reed called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Tamsin Reed what to do, if that is like them, and still acts.]
   --RAW: Wren stands over Goblin 4’s body with Tamsin hemmed in only a stride away, the wolves between her and the cover of the overturned wagon. She drives her longsword toward Wolf 2’s ribs, trying to cut some breathing room into the press.

[ATTACK: Attacker="Wren" Target="Wolf 2"]
   --call 5 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 wriggles between its fellows and hacks at Tamsin Reed’s side, trying to find an opening while the wolves snap at their legs.

[ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"]
   --call 6 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 ducks beneath Wolf 2’s snapping jaws and drives its scimitar at Tamsin Reed’s hip, trying to finish the wounded fighter before Wren can break through.

[ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"]
   --call 7 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 scrambles in under Goblin 5’s arm and swings its rusty scimitar low at Tamsin Reed, eager to claim the finishing blow before the boss.

[ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"]
   --call 8 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss’s chest heaves beneath his dented breastplate. With a furious bellow, he swings his notched scimitar at Tamsin Reed, determined to claim the kill himself.

[ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"]

#10 > 16  (200, 7 calls, hp 0, Wren 32+0 0/0)
Your breathing steadies for a fleeting moment. Your heart keeps beating, stubbornly—but you do not wake. Darkness still holds you.

You hold on. 1 success and 0 failures so far; three of either decides it.

Wolf 1 seizes Tamsin Reed’s cloak in its teeth and begins dragging their fallen body toward the open wolf pen, claws scoring furrows in the dirt.

Goblin 1 kicks Tamsin Reed’s longsword away from their fallen body and scampers behind the overturned wagon. It peeks over the splintered side, watching the camp entrance for Wren’s return.

Goblin 3 darts to the overturned wagon and crouches behind its splintered side, scimitar ready as it watches the camp entrance for Wren’s return.

Goblin 5 snatches up Tamsin Reed’s fallen longsword and scurries behind the overturned wagon, joining the others in watching the camp entrance.

Goblin 2 gives Tamsin Reed’s fallen body a wide berth and scurries behind the stake palisade, crouching low with its scimitar ready as it watches the ravine trail for Wren.

The goblin boss stalks to the camp entrance, breathing hard beneath his dented breastplate, and levels his notched scimitar down the ravine trail. “Run, then!” he bellows after Wren. “Tell everyone who owns this camp!”

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Wolf 2 [dead] | Wolf 1 | Goblin 1 {half} | Goblin 4 [dead] | Wren [fled] | Goblin 3 {half} | Goblin 5 {half} | Goblin 2 {half} | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD: 16

[DEATH SAVE — system fact: the player rolled 16. Result: success. Successes 1/3, failures 0/3. Narrate it.]
   --RAW: Your breathing steadies for a fleeting moment. Your heart keeps beating, stubbornly—but you do not wake. Darkness still holds you.
   --call 2 TOLD:  (round 4): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 seizes Tamsin Reed’s cloak in its teeth and begins dragging their fallen body toward the open wolf pen, claws scoring furrows in the dirt.
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 kicks Tamsin Reed’s longsword away from their fallen body and scampers behind the overturned wagon. It peeks over the splintered side, watching the camp entrance for Wren’s return.

[SET_COVER: Target="Goblin 1" Cover="half" Feature="Overturned wagon"]
   --call 4 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 darts to the overturned wagon and crouches behind its splintered side, scimitar ready as it watches the camp entrance for Wren’s return.

[SET_COVER: Target="Goblin 3" Cover="half" Feature="Overturned wagon"]
   --call 5 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 snatches up Tamsin Reed’s fallen longsword and scurries behind the overturned wagon, joining the others in watching the camp entrance.

[SET_COVER: Target="Goblin 5" Cover="half" Feature="Overturned wagon"]
   --call 6 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 gives Tamsin Reed’s fallen body a wide berth and scurries behind the stake palisade, crouching low with its scimitar ready as it watches the ravine trail for Wren.

[SET_COVER: Target="Goblin 2" Cover="half" Feature="Stake palisade"]
   --call 7 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss stalks to the camp entrance, breathing hard beneath his dented breastplate, and levels his notched scimitar down the ravine trail. “Run, then!” he bellows after Wren. “Tell everyone who owns this camp!”

#11 > 10  (200, 7 calls, hp 0, Wren 32+0 0/0)
Your chest shudders, then goes slack. Blood seeps from your wounds into the dirt, and the shouts around the camp recede into a shapeless din. You remain unconscious.

You slip further. 1 success and 1 failure so far; three of either decides it.

Wolf 1 drags Tamsin Reed’s limp body across the dirt toward the open pen, then drops its head and tears at their shoulder.
Wolf 1 misses you.

Goblin 1 crouches behind the overturned wagon, scimitar poised above its splintered rim. Its eyes stay fixed on the ravine trail, ready for Wren’s return.

Goblin 3 stays low behind the overturned wagon, its scimitar jutting through a gap in the splintered boards. It watches the ravine trail, ready to spring up if Wren returns.

Goblin 5 crouches behind the overturned wagon, the stolen longsword clutched awkwardly in both hands. It watches the ravine trail, ready to lunge if Wren returns within reach.

Goblin 2 keeps low behind the stake palisade, scimitar hooked around one of the sharpened posts. It watches the ravine trail, ready to slash if Wren comes within reach.

The goblin boss holds his ground at the camp entrance, sweat running beneath his dented breastplate. He levels his notched scimitar down the ravine trail, waiting for Wren to come back.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Wolf 2 [dead] | Wolf 1 | Goblin 1 {half} | Goblin 4 [dead] | Wren [fled] | Goblin 3 {half} | Goblin 5 {half} | Goblin 2 {half} | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD: 10

[DEATH SAVE — system fact: the player rolled 10. Result: failure. Successes 1/3, failures 1/3. Narrate it.]
   --RAW: Your chest shudders, then goes slack. Blood seeps from your wounds into the dirt, and the shouts around the camp recede into a shapeless din. You remain unconscious.
   --call 2 TOLD:  (round 5): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 drags Tamsin Reed’s limp body across the dirt toward the open pen, then drops its head and tears at their shoulder.

[ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 crouches behind the overturned wagon, scimitar poised above its splintered rim. Its eyes stay fixed on the ravine trail, ready for Wren’s return.

[READY: Target="Goblin 1" Action="slash Wren" Trigger="when she comes within reach"]
   --call 4 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 stays low behind the overturned wagon, its scimitar jutting through a gap in the splintered boards. It watches the ravine trail, ready to spring up if Wren returns.

[READY: Target="Goblin 3" Action="stab Wren" Trigger="when she comes within reach"]
   --call 5 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 crouches behind the overturned wagon, the stolen longsword clutched awkwardly in both hands. It watches the ravine trail, ready to lunge if Wren returns within reach.

[READY: Target="Goblin 5" Action="slash Wren with the stolen longsword" Trigger="when she comes within reach"]
   --call 6 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 keeps low behind the stake palisade, scimitar hooked around one of the sharpened posts. It watches the ravine trail, ready to slash if Wren comes within reach.

[READY: Target="Goblin 2" Action="slash Wren" Trigger="when she comes within reach"]
   --call 7 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss holds his ground at the camp entrance, sweat running beneath his dented breastplate. He levels his notched scimitar down the ravine trail, waiting for Wren to come back.

[READY: Target="Goblin Boss" Action="slash Wren" Trigger="when she comes within reach"]

#12 > 18  (200, 7 calls, hp 0, Wren 32+0 0/0)
A ragged breath catches in your chest—and holds. Your heart labors on beneath your battered armor. Darkness still claims you, and the sounds of the camp remain distant and blurred.

You hold on. 2 successes and 1 failure so far; three of either decides it.

Wolf 1 braces its forepaws around your fallen body and lowers its head again, teeth snapping toward your wounded shoulder.
Wolf 1 misses you.

Goblin 1 ducks lower behind the overturned wagon, scimitar poised above its splintered rim. “Leave the dead one!” it hisses toward the pen. “Watch the trail!”

Goblin 3 keeps its scimitar braced through a gap in the wagon boards, eyes fixed on the ravine trail. It waits for Wren to come within reach before springing up to strike.

Goblin 5 crouches behind the overturned wagon, gripping Tamsin’s stolen longsword awkwardly in both hands. It watches the ravine trail, ready to chop at Wren if she returns within reach.

Goblin 2 crouches behind the stake palisade, peering down the ravine trail with its scimitar held ready. It waits to spring out if Wren returns within reach.

The goblin boss plants himself across the ravine trail, breathing hard, and raises his notched scimitar. “Come back and die beside them,” he growls, waiting for Wren to close within reach.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Wolf 2 [dead] | Wolf 1 | Goblin 1 {half} | Goblin 4 [dead] | Wren [fled] | Goblin 3 {half} | Goblin 5 {half} | Goblin 2 {half} | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD: 18

[DEATH SAVE — system fact: the player rolled 18. Result: success. Successes 2/3, failures 1/3. Narrate it.]
   --RAW: A ragged breath catches in your chest—and holds. Your heart labors on beneath your battered armor. Darkness still claims you, and the sounds of the camp remain distant and blurred.
   --call 2 TOLD:  (round 6): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 braces its forepaws around your fallen body and lowers its head again, teeth snapping toward your wounded shoulder.

[ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 ducks lower behind the overturned wagon, scimitar poised above its splintered rim. “Leave the dead one!” it hisses toward the pen. “Watch the trail!”
   --call 4 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 keeps its scimitar braced through a gap in the wagon boards, eyes fixed on the ravine trail. It waits for Wren to come within reach before springing up to strike.

[READY: Target="Goblin 3" Action="stab Wren" Trigger="when she comes within reach"]
   --call 5 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 crouches behind the overturned wagon, gripping Tamsin’s stolen longsword awkwardly in both hands. It watches the ravine trail, ready to chop at Wren if she returns within reach.

[READY: Target="Goblin 5" Action="slash Wren with the stolen longsword" Trigger="when she comes within reach"]
   --call 6 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 crouches behind the stake palisade, peering down the ravine trail with its scimitar held ready. It waits to spring out if Wren returns within reach.

[READY: Target="Goblin 2" Action="slash Wren" Trigger="when she comes within reach"]
   --call 7 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss plants himself across the ravine trail, breathing hard, and raises his notched scimitar. “Come back and die beside them,” he growls, waiting for Wren to close within reach.

[READY: Target="Goblin Boss" Action="slash Wren" Trigger="when she comes within reach"]

#13 > 8  (200, 7 calls, hp 0, Wren 32+0 0/0)
The fragile rhythm falters. Your chest sinks, and fresh blood spreads beneath your broken armor. For a moment there is no breath at all—then the faintest shudder stirs you. Darkness still holds you, and your life hangs by the narrowest thread.

You slip further. 2 successes and 2 failures so far; three of either decides it.

Wolf 1 braces its forepaws around Tamsin Reed’s fallen body and lunges downward, teeth snapping toward their wounded shoulder.
Wolf 1 misses you.

Goblin 1 keeps low behind the overturned wagon, scimitar poised above its splintered rim. It watches the ravine trail, ready to spring up and slash if Wren comes within reach.

Goblin 3 stays crouched behind the overturned wagon, scimitar braced through a gap in the boards. It watches the ravine trail, ready to spring up if Wren returns within reach.

Goblin 5 crouches behind the overturned wagon, gripping Tamsin’s stolen longsword awkwardly in both hands. It watches the ravine trail, ready to chop at Wren if she returns within reach.

Goblin 2 stays crouched behind the stake palisade, craning to see down the ravine trail. It draws its scimitar back, ready to dart out and slash Wren if she returns within reach.

The goblin boss holds his ground across the ravine trail, chest heaving beneath his dented breastplate. He raises his notched scimitar, waiting to strike if Wren returns within reach.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Wolf 2 [dead] | Wolf 1 | Goblin 1 {half} | Goblin 4 [dead] | Wren [fled] | Goblin 3 {half} | Goblin 5 {half} | Goblin 2 {half} | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD: 8

[DEATH SAVE — system fact: the player rolled 8. Result: failure. Successes 2/3, failures 2/3. Narrate it.]
   --RAW: The fragile rhythm falters. Your chest sinks, and fresh blood spreads beneath your broken armor. For a moment there is no breath at all—then the faintest shudder stirs you. Darkness still holds you, and your life hangs by the narrowest thread.
   --call 2 TOLD:  (round 7): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 braces its forepaws around Tamsin Reed’s fallen body and lunges downward, teeth snapping toward their wounded shoulder.

[ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 keeps low behind the overturned wagon, scimitar poised above its splintered rim. It watches the ravine trail, ready to spring up and slash if Wren comes within reach.

[READY: Target="Goblin 1" Action="slash Wren" Trigger="when she comes within reach"]
   --call 4 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 stays crouched behind the overturned wagon, scimitar braced through a gap in the boards. It watches the ravine trail, ready to spring up if Wren returns within reach.

[READY: Target="Goblin 3" Action="stab Wren" Trigger="when she comes within reach"]
   --call 5 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 crouches behind the overturned wagon, gripping Tamsin’s stolen longsword awkwardly in both hands. It watches the ravine trail, ready to chop at Wren if she returns within reach.

[READY: Target="Goblin 5" Action="slash Wren with the stolen longsword" Trigger="when she comes within reach"]
   --call 6 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 stays crouched behind the stake palisade, craning to see down the ravine trail. It draws its scimitar back, ready to dart out and slash Wren if she returns within reach.

[READY: Target="Goblin 2" Action="slash Wren" Trigger="when she comes within reach"]
   --call 7 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss holds his ground across the ravine trail, chest heaving beneath his dented breastplate. He raises his notched scimitar, waiting to strike if Wren returns within reach.

[READY: Target="Goblin Boss" Action="slash Wren" Trigger="when she comes within reach"]

#14 > 15  (200, 8 calls, hp 0, Wren 32+0 0/0)
The bleeding slows. Your chest rises, falls—rises again. Something in you refuses to let go. The shouts of the goblins and the snarling of the wolf blur into a single distant roar, and then even that fades. You lie still in the dirt, unconscious but alive.

The wolf's jaws close on empty air a finger's width from your throat.

Goblin 1, seeing you motionless, loses interest in the pen. It keeps its scimitar braced above the wagon's splintered rim, eyes on the ravine trail where Wren fled.

Goblin 3 holds its position behind the wagon, blade jutting through the boards, watching the trail.

Goblin 5 crouches with your stolen longsword clutched in both hands, waiting for Wren to show herself.

Goblin 2 stays low behind the palisade, scimitar hooked around a sharpened post, watching the ravine trail.

The goblin boss waits a long moment at the camp entrance, then spits into the dust. "She's not coming back." He lowers his notched scimitar and turns toward the cook fire. "Get that one tied up. If the sellsword wants her friend breathing, she'll pay."

Roll 1d4 for the hours until you regain consciousness.

That is the third success. You are stable, and senseless.

Wolf 1 clamps its jaws around the back of your collar and drags your limp body the last few paces into the open pen. It crouches over you with its hackles raised, growling possessively at the goblins watching from the wagon.

Goblin 1 edges around the overturned wagon and points its scimitar toward the wolf pen. “Tie the big one. I’ll keep watch for the other.” It fixes its attention on the ravine trail, ready to strike if Wren comes within reach.

Goblin 3 abandons the wagon and scrambles into the pen, giving Wolf 1’s muzzle a wide berth. It loops a length of cord around Tamsin’s wrists and cinches it tight behind their back.

Goblin 5 leaves the overturned wagon and scurries to the wolf pen, clutching Tamsin’s stolen longsword. It plants itself beside the gate, blade leveled toward Wren’s escape route.

Goblin 2 peers down the ravine trail, then ducks back behind the palisade. “She’s gone! Let the wolves keep the prisoner,” it jeers, keeping its scimitar ready and its eyes on the camp entrance.

The goblin boss turns from the empty ravine trail and lowers his notched scimitar. “Keep that one alive,” he growls, limping toward the cook fire. “The other coward might pay to get them back.”

🎲 You're stable. Roll a d4 and send the number: that many hours from now you regain 1 HP. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [unconscious] (exhaustion 1: one level goes with each long rest) (hands bound: until something ends it) | Wolf 2 [dead] | Wolf 1 | Goblin 1 {half} | Goblin 4 [dead] | Wren [fled] | Goblin 3 {half} | Goblin 5 {half} | Goblin 2 {half} | Goblin Boss
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD: 15

[DEATH SAVE — system fact: the player rolled 15. Result: stabilised. Successes 3/3, failures 2/3. The player is now stable at 0 HP, still unconscious. The player rolls 1d4 for the hours until they regain 1 HP. Narrate it.]
   --RAW: The bleeding slows. Your chest rises, falls—rises again. Something in you refuses to let go. The shouts of the goblins and the snarling of the wolf blur into a single distant roar, and then even that fades. You lie still in the dirt, unconscious but alive.

The wolf's jaws close on empty air a finger's width from your throat.

Goblin 1, seeing you motionless, loses interest in the pen. It keeps its scimitar braced above the wagon's splintered rim, eyes on the ravine trail where Wren fled.

[READY: Target="Goblin 1" Action="slash Wren" Trigger="when she comes within reach"]

Goblin 3 holds its position behind the wagon, blade jutting through the boards, watching the trail.

[READY: Target="Goblin 3" Action="stab Wren" Trigger="when she comes within reach"]

Goblin 5 crouches with your stolen longsword clutched in both hands, waiting for Wren to show herself.

[READY: Target="Goblin 5" Action="slash Wren with the stolen longsword" Trigger="when she comes within reach"]

Goblin 2 stays low behind the palisade, scimitar hooked around a sharpened post, watching the ravine trail.

[READY: Target="Goblin 2" Action="slash Wren" Trigger="when she comes within reach"]

The goblin boss waits 
   --call 2 TOLD:  (round 8): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 clamps its jaws around the back of your collar and drags your limp body the last few paces into the open pen. It crouches over you with its hackles raised, growling possessively at the goblins watching from the wagon.
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 edges around the overturned wagon and points its scimitar toward the wolf pen. “Tie the big one. I’ll keep watch for the other.” It fixes its attention on the ravine trail, ready to strike if Wren comes within reach.

[READY: Target="Goblin 1" Action="slash Wren" Trigger="when she comes within reach"]
   --call 4 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 abandons the wagon and scrambles into the pen, giving Wolf 1’s muzzle a wide berth. It loops a length of cord around Tamsin’s wrists and cinches it tight behind their back. [CONDITION_ADD: Target="Player" Condition="hands_bound"]
   --call 5 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 leaves the overturned wagon and scurries to the wolf pen, clutching Tamsin’s stolen longsword. It plants itself beside the gate, blade leveled toward Wren’s escape route.
   --call 6 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: 
   --call 7 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 peers down the ravine trail, then ducks back behind the palisade. “She’s gone! Let the wolves keep the prisoner,” it jeers, keeping its scimitar ready and its eyes on the camp entrance.
   --call 8 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss turns from the empty ravine trail and lowers his notched scimitar. “Keep that one alive,” he growls, limping toward the cook fire. “The other coward might pay to get them back.”

#15 > 9  (200, 7 calls, hp 0, Wren 32+0 0/0)
Roll 1d4—a result from 1 to 4—for the hours until you regain consciousness.

Recovery die not settled: send one number from 1 to 4 (your d4).

Wolf 1 crouches over Tamsin Reed’s bound, motionless body in the pen, then lowers its muzzle to their wounded shoulder and bites down, hungry and jealous of the watching goblins.
Wolf 1 hits you, a savage critical blow, for 13 damage.

Goblin 1 keeps low behind the overturned wagon, its scimitar braced above the splintered rim. Ignoring the fallen prisoner, it watches the ravine trail for Wren’s return, ready to spring out and slash.

Goblin 3 hurries back to the overturned wagon and crouches behind its splintered boards, scimitar ready. It fixes its eyes on the ravine trail, prepared to spring out if Wren dares return.

Goblin 5 crouches behind the palisade with Tamsin’s stolen longsword clutched in both hands. It peers toward the ravine trail, waiting to strike if Wren comes within reach.

Goblin 2 crouches behind the stake palisade and peers down the empty ravine trail. “Come back, coward,” it jeers, raising its scimitar to strike if Wren returns within reach.

The goblin boss limps to the pen and levels his notched scimitar at Wolf 1. “Off! I wanted ransom, not bones.” He crouches over Tamsin’s body and begins stripping away anything worth taking.

The fight is over: the player character died. Goblin 4 and Wolf 2 are dead; Goblin Boss, Goblin 1, Goblin 2, Goblin 3, Goblin 5 and Wolf 1 are still standing.

Tamsin Reed has died.
   STRIP 
   FOES Goblin Boss active 13/21 | Goblin 1 active 7/7 | Goblin 2 active 7/7 | Goblin 3 active 7/7 | Goblin 4 dead 0/7 | Goblin 5 active 7/7 | Wolf 1 active 11/11 | Wolf 2 dead 0/11
   --call 1 TOLD: 9
   --RAW: Roll 1d4—a result from 1 to 4—for the hours until you regain consciousness.
   --call 2 TOLD:  (round 9): It is Wolf 1's turn. You control Wolf 1: choose what Wolf 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Wolf 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"] (or whoever Wolf 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Wolf 1 runs off, [ENEMY_FLEE: Enemy="Wolf 1"]; if Wolf 1 gives up, [ENEMY_SURRENDER: Enemy="Wolf 1"]; if Wolf 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wolf 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Wolf 1 crouches over Tamsin Reed’s bound, motionless body in the pen, then lowers its muzzle to their wounded shoulder and bites down, hungry and jealous of the watching goblins.

[ENEMY_ATTACK: Enemy="Wolf 1" Target="Tamsin Reed"]
   --call 3 TOLD:  1's turn. You control Goblin 1: choose what Goblin 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 1" Target="Tamsin Reed"] (or whoever Goblin 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 1 runs off, [ENEMY_FLEE: Enemy="Goblin 1"]; if Goblin 1 gives up, [ENEMY_SURRENDER: Enemy="Goblin 1"]; if Goblin 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 1 keeps low behind the overturned wagon, its scimitar braced above the splintered rim. Ignoring the fallen prisoner, it watches the ravine trail for Wren’s return, ready to spring out and slash.

[READY: Target="Goblin 1" Action="slash Wren" Trigger="when she comes within reach"]
   --call 4 TOLD:  3's turn. You control Goblin 3: choose what Goblin 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 3" Target="Tamsin Reed"] (or whoever Goblin 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 3 runs off, [ENEMY_FLEE: Enemy="Goblin 3"]; if Goblin 3 gives up, [ENEMY_SURRENDER: Enemy="Goblin 3"]; if Goblin 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 3 hurries back to the overturned wagon and crouches behind its splintered boards, scimitar ready. It fixes its eyes on the ravine trail, prepared to spring out if Wren dares return.

[READY: Target="Goblin 3" Action="stab Wren" Trigger="when she comes within reach"]
   --call 5 TOLD:  5's turn. You control Goblin 5: choose what Goblin 5 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 5's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 5" Target="Tamsin Reed"] (or whoever Goblin 5 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 5 runs off, [ENEMY_FLEE: Enemy="Goblin 5"]; if Goblin 5 gives up, [ENEMY_SURRENDER: Enemy="Goblin 5"]; if Goblin 5's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 5 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 5 crouches behind the palisade with Tamsin’s stolen longsword clutched in both hands. It peers toward the ravine trail, waiting to strike if Wren comes within reach.

[READY: Target="Goblin 5" Action="slash Wren with the stolen longsword" Trigger="when she comes within reach"]
   --call 6 TOLD:  2's turn. You control Goblin 2: choose what Goblin 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin 2" Target="Tamsin Reed"] (or whoever Goblin 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin 2 runs off, [ENEMY_FLEE: Enemy="Goblin 2"]; if Goblin 2 gives up, [ENEMY_SURRENDER: Enemy="Goblin 2"]; if Goblin 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Goblin 2 crouches behind the stake palisade and peers down the empty ravine trail. “Come back, coward,” it jeers, raising its scimitar to strike if Wren returns within reach.

[READY: Target="Goblin 2" Action="slash Wren" Trigger="when she comes within reach"]
   --call 7 TOLD: s: choose what Goblin Boss does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Goblin Boss's action and for an attack emit [ENEMY_ATTACK: Enemy="Goblin Boss" Target="Tamsin Reed"] (or whoever Goblin Boss would go for as Target); for a spell, [ENEMY_CAST: …]; if Goblin Boss runs off, [ENEMY_FLEE: Enemy="Goblin Boss"]; if Goblin Boss gives up, [ENEMY_SURRENDER: Enemy="Goblin Boss"]; if Goblin Boss's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Goblin Boss only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: The goblin boss limps to the pen and levels his notched scimitar at Wolf 1. “Off! I wanted ransom, not bones.” He crouches over Tamsin’s body and begins stripping away anything worth taking.

RECORDS {"enemies":[{"name":"Goblin 1","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"},{"name":"Goblin 2","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"},{"name":"Goblin 3","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"},{"name":"Goblin 4","state":"dead","current_hp":0,"max_hp":7,"how_left":"dead"},{"name":"Goblin 5","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"},{"name":"Goblin Boss","state":"alive","current_hp":13,"max_hp":21,"how_left":"active"},{"name":"Wolf 1","state":"alive","current_hp":11,"max_hp":11,"how_left":"active"},{"name":"Wolf 2","state":"dead","current_hp":0,"max_hp":11,"how_left":"dead"}],"rulings":[],"meetings":[],"gear":[]}
```

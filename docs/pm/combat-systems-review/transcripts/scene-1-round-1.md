# Scene 1, round 1

```text
OPENING: The Cask’s cellar is a low, stone-vaulted room, cool with damp and thick with the smells of yeast, wet grain, and old wood. Barrels stand stacked two high along the walls, leaving only a narrow passage between them. Thin morning light leaks down the single stair from the taproom above; the far corners remain murky. A drain gapes in the floor beside several grain sacks. One sack shudders.

Burlap splits with a dry rasp. Oats spill across the stones—and something inside the sack begins chewing.

T

#1 > I go down the stair with a torch, sword drawn, toward the gnawing. There are four giant rats. I charge the nearest and swing.  (200, 1 calls, hp 12)
Your torch throws restless shadows between the barrels as you descend, sword already bared. The nearest rat turns from the spilled oats, baring yellow teeth. You close the distance and swing.

No active encounter. Nothing is spent. What do you do instead?
   STRIP 
   FOES 
   --call 1 TOLD: I go down the stair with a torch, sword drawn, toward the gnawing. There are four giant rats. I charge the nearest and swing.
   --RAW: Your torch throws restless shadows between the barrels as you descend, sword already bared. [LIGHT_SOURCE: Source="Torch"]

The nearest rat turns from the spilled oats, baring yellow teeth. You close the distance and swing.

[ATTACK: Attacker="Player" Target="Giant Rat 1"]

#2 > I swing my longsword at the nearest rat that is still up.  (200, 1 calls, hp 12)
The nearest rat is still crouched over the spilled grain. It twists toward your torchlight as your longsword comes around; the other three scatter from the sacks and drain, claws skittering on the wet stone.

🎲 Roll a d20 for initiative — I add +1 (Dex) after. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1
   FOES Giant Rat 1 active 7/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: I swing my longsword at the nearest rat that is still up.
   --RAW: The nearest rat is still crouched over the spilled grain. It twists toward your torchlight as your longsword comes around; the other three scatter from the sacks and drain, claws skittering on the wet stone.

[SET_ROOM: Name="The Cask cellar" Features="Stacked barrels:cover_half:half, Grain sacks:cover_half:half, Drain:hazard_zone" Exits="South:stairs to taproom"]
[COMBAT_START: Enemies="Giant Rat (HP 7, AC 12, ATK +4, DMG 1d4+2), Giant Rat (HP 7, AC 12, ATK +4, DMG 1d4+2), Giant Rat (HP 7, AC 12, ATK +4, DMG 1d4+2), Giant Rat (HP 7, AC 12, ATK +4, DMG 1d4+2)" Landmarks="stacked ale barrels (half cover), burst grain sacks (half cover), open floor drain"]

#3 > 15  (200, 1 calls, hp 12)
16 for your initiative. You move first; the order is Tamsin Reed, Giant Rat 4, Giant Rat 3, Giant Rat 2 and Giant Rat 1.

The nearest rat is right in front of you beside the burst grain sack, gaunt and unhurt. The other three are close by among the stacked barrels and near the open floor drain, all unscathed. The barrels and spilled sacks offer cover; the drain yawns darkly in the floor.
   STRIP >Tamsin Reed | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1
   FOES Giant Rat 1 active 7/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD:  or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Giant Rat 4: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Giant Rat 3: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Giant Rat 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Giant Rat 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Landmarks: stacked ale barrels (half cover), burst grain sacks (half cover), open floor drain.]
   --RAW: The nearest rat is right in front of you beside the burst grain sack, gaunt and unhurt. The other three are close by among the stacked barrels and near the open floor drain, all unscathed. The barrels and spilled sacks offer cover; the drain yawns darkly in the floor.

#4 > I end my turn. [end_turn]  (200, 5 calls, hp 2)


Giant Rat 4 skitters through the spilled oats and hurls itself at your leg, yellow teeth snapping for a gap below your armor.
Giant Rat 4 misses you.

Giant Rat 3 hunches low, nose twitching, then darts in beside its fellow and leaps for your sword arm, jaws gaping.
Giant Rat 3 misses you.

Giant Rat 2 darts between the burst sacks and springs at your ankle, its jaws snapping beside the other rats’ flashing teeth.
Giant Rat 2 hits you for 5 damage. You have 7 of 12 hit points left.

Giant Rat 1 abandons the ruined grain sack and lunges over the spilled oats, snapping at your already bleeding leg while the others press close.
Giant Rat 1 hits you for 5 damage. You have 2 of 12 hit points left.

All four giant rats crowd close around you, unscathed and snapping, with Giant Rat 1 directly in front beside the burst grain sack. The stacked barrels and spilled sacks offer half cover, while the open drain yawns nearby in the cellar floor.
   STRIP >Tamsin Reed | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1
   FOES Giant Rat 1 active 7/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 4: choose what Giant Rat 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"] (or whoever Giant Rat 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 4 runs off, [ENEMY_FLEE: Enemy="Giant Rat 4"]; if Giant Rat 4 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 4"]; if Giant Rat 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 4 skitters through the spilled oats and hurls itself at your leg, yellow teeth snapping for a gap below your armor. [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"]
   --call 2 TOLD: 3: choose what Giant Rat 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"] (or whoever Giant Rat 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 3 runs off, [ENEMY_FLEE: Enemy="Giant Rat 3"]; if Giant Rat 3 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 3"]; if Giant Rat 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 3 hunches low, nose twitching, then darts in beside its fellow and leaps for your sword arm, jaws gaping. [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"]
   --call 3 TOLD: 2: choose what Giant Rat 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"] (or whoever Giant Rat 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 2 runs off, [ENEMY_FLEE: Enemy="Giant Rat 2"]; if Giant Rat 2 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 2"]; if Giant Rat 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 2 darts between the burst sacks and springs at your ankle, its jaws snapping beside the other rats’ flashing teeth. [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"]
   --call 4 TOLD: 1: choose what Giant Rat 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 1" Target="Tamsin Reed"] (or whoever Giant Rat 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 1 runs off, [ENEMY_FLEE: Enemy="Giant Rat 1"]; if Giant Rat 1 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 1"]; if Giant Rat 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 1 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 1 abandons the ruined grain sack and lunges over the spilled oats, snapping at your already bleeding leg while the others press close. [ENEMY_ATTACK: Enemy="Giant Rat 1" Target="Tamsin Reed"]
   --call 5 TOLD:  or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Giant Rat 4: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Giant Rat 3: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Giant Rat 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Giant Rat 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Landmarks: stacked ale barrels (half cover), burst grain sacks (half cover), open floor drain.]
   --RAW: All four giant rats crowd close around you, unscathed and snapping, with Giant Rat 1 directly in front beside the burst grain sack. The stacked barrels and spilled sacks offer half cover, while the open drain yawns nearby in the cellar floor.

#5 > I swing my longsword at the nearest rat that is still up.  (200, 1 calls, hp 2)
Blood darkens the spilled oats as the nearest rat lunges again; you bring your longsword down toward it.

🎲 Roll a d20 to attack Giant Rat 1 with your Longsword — I add +5 and check it against Giant Rat 1's AC. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1
   FOES Giant Rat 1 active 7/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: I swing my longsword at the nearest rat that is still up.
   --RAW: Two rats scrape uselessly off your armor, but the others tear into your legs. Blood darkens the spilled oats as the nearest rat lunges again; you bring your longsword down toward it.

[ATTACK: Attacker="Player" Target="Giant Rat 1"]

#6 > 17  (200, 0 calls, hp 2)
You hit Giant Rat 1.

🎲 Roll 1d8 for damage — I add +3 after. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1
   FOES Giant Rat 1 active 7/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7

#7 > 5  (200, 1 calls, hp 2)
Your longsword bites into Giant Rat 1, and it collapses among the spilled oats, dead.

Giant Rat 4 darts in over its fallen fellow, snapping at your legs. Giant Rat 2 stays low and darts under your guard, lunging for your bleeding leg while its packmates crowd close. Giant Rat 1 is dead, and the other three giant rats remain unscathed and crowded close around you beside the burst grain sack. The stacked barrels and spilled sacks provide half cover, and the open floor drain lies nearby.

You hit Giant Rat 1 for 8 damage. Giant Rat 1 falls dead.

What else do you do?
   STRIP >Tamsin Reed | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1 [dead]
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 5
   --RAW: Your longsword bites into Giant Rat 1, and it collapses among the spilled oats, dead.

Giant Rat 4 darts in over its fallen fellow, snapping at your legs. [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"]

Giant Rat 3 skitters around the burst grain sack and leaps at your sword arm, yellow teeth bared. [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"]

Giant Rat 2 stays low and darts under your guard, lunging for your bleeding leg while its packmates crowd close. [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"]

Giant Rat 4 has missed you and Giant Rat 3 missed as well, while Giant Rat 2 is still making its attack, so wait for its result before describing what happens. Giant Rat 1 is dead, and the other three giant rats remain unscathed and crowded close around you beside the burst grain sack. The stacked barrels and spilled sacks provide half cover, and the open floor drain lies nearby.

#8 > I end my turn. [end_turn]  (200, 3 calls, hp 0)


Giant Rat 4 hits you for 4 damage. You go down.
Going down costs Tamsin Reed a level of exhaustion, now 1: 2 off every d20 roll until rested.

Giant Rat 3 clamps its teeth into your sleeve and hauls backward, claws scraping the stone as it tries to drag your fallen body toward the stacked barrels.

Giant Rat 2 sinks its teeth into your other sleeve and pulls alongside Giant Rat 3, dragging your fallen body toward the burst grain sacks. The two rats scramble over the spilled oats, tearing the fabric as they haul you away from the stairs.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1 [dead]
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 4: choose what Giant Rat 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"] (or whoever Giant Rat 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 4 runs off, [ENEMY_FLEE: Enemy="Giant Rat 4"]; if Giant Rat 4 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 4"]; if Giant Rat 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 4 scrambles over its dead packmate and lunges at your leg, yellow teeth snapping as its two fellows close in beside it. [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"]
   --call 2 TOLD: 3: choose what Giant Rat 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"] (or whoever Giant Rat 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 3 runs off, [ENEMY_FLEE: Enemy="Giant Rat 3"]; if Giant Rat 3 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 3"]; if Giant Rat 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 3 clamps its teeth into your sleeve and hauls backward, claws scraping the stone as it tries to drag your fallen body toward the stacked barrels.
   --call 3 TOLD: 2: choose what Giant Rat 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"] (or whoever Giant Rat 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 2 runs off, [ENEMY_FLEE: Enemy="Giant Rat 2"]; if Giant Rat 2 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 2"]; if Giant Rat 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 2 sinks its teeth into your other sleeve and pulls alongside Giant Rat 3, dragging your fallen body toward the burst grain sacks. The two rats scramble over the spilled oats, tearing the fabric as they haul you away from the stairs.

#9 > 7  (200, 4 calls, hp 0)
Your breath catches, then grows shallower. The torchlight and the rats’ skittering claws recede into blackness as blood spreads beneath you. Your body gives no sign of rallying.

You slip further. 0 successes and 1 failure so far; three of either decides it.

Giant Rat 4 seizes a mouthful of your chain mail and hauls with the others, its claws scrabbling through the oats as the starving pack drags you farther from the stairs.

Giant Rat 3 clamps its jaws around your torn sleeve and drags alongside the others, hauling your limp body through the sticky oats toward the shadowed barrels.

Giant Rat 2 sinks its teeth into your collar and hauls backward, claws scraping furrows through the bloodied oats as it drags your limp body toward the dark gap beneath the stacked barrels.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1 [dead]
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 7

[DEATH SAVE — system fact: the player rolled 7. Result: failure. Successes 0/3, failures 1/3. Narrate it.]
   --RAW: Your breath catches, then grows shallower. The torchlight and the rats’ skittering claws recede into blackness as blood spreads beneath you. Your body gives no sign of rallying.
   --call 2 TOLD: 4: choose what Giant Rat 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"] (or whoever Giant Rat 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 4 runs off, [ENEMY_FLEE: Enemy="Giant Rat 4"]; if Giant Rat 4 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 4"]; if Giant Rat 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 4 seizes a mouthful of your chain mail and hauls with the others, its claws scrabbling through the oats as the starving pack drags you farther from the stairs.
   --call 3 TOLD: 3: choose what Giant Rat 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"] (or whoever Giant Rat 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 3 runs off, [ENEMY_FLEE: Enemy="Giant Rat 3"]; if Giant Rat 3 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 3"]; if Giant Rat 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 3 clamps its jaws around your torn sleeve and drags alongside the others, hauling your limp body through the sticky oats toward the shadowed barrels.
   --call 4 TOLD: 2: choose what Giant Rat 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"] (or whoever Giant Rat 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 2 runs off, [ENEMY_FLEE: Enemy="Giant Rat 2"]; if Giant Rat 2 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 2"]; if Giant Rat 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 2 sinks its teeth into your collar and hauls backward, claws scraping furrows through the bloodied oats as it drags your limp body toward the dark gap beneath the stacked barrels.

#10 > 14  (200, 4 calls, hp 0)
Your chest rises with a shallow, ragged breath, then another. The faint rhythm holds—for now—as bloodied oats stick to your cheek and claws scrape the stone around you.

You hold on. 1 success and 1 failure so far; three of either decides it.

Giant Rat 4 sinks its teeth into your chain mail and hauls backward, dragging your limp body through the bloodied oats toward the dark gap beneath the stacked barrels.

Giant Rat 3 clamps its jaws around your torn sleeve and hauls backward, claws scraping through the spilled oats as it tries to drag your limp body beneath the stacked barrels.

Giant Rat 2 seizes your collar in its teeth and hauls backward, claws scraping through the bloodied oats as it drags your limp body toward the dark gap beneath the stacked barrels.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1 [dead]
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 14

[DEATH SAVE — system fact: the player rolled 14. Result: success. Successes 1/3, failures 1/3. Narrate it.]
   --RAW: Your chest rises with a shallow, ragged breath, then another. The faint rhythm holds—for now—as bloodied oats stick to your cheek and claws scrape the stone around you.
   --call 2 TOLD: 4: choose what Giant Rat 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"] (or whoever Giant Rat 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 4 runs off, [ENEMY_FLEE: Enemy="Giant Rat 4"]; if Giant Rat 4 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 4"]; if Giant Rat 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 4 sinks its teeth into your chain mail and hauls backward, dragging your limp body through the bloodied oats toward the dark gap beneath the stacked barrels.
   --call 3 TOLD: 3: choose what Giant Rat 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"] (or whoever Giant Rat 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 3 runs off, [ENEMY_FLEE: Enemy="Giant Rat 3"]; if Giant Rat 3 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 3"]; if Giant Rat 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 3 clamps its jaws around your torn sleeve and hauls backward, claws scraping through the spilled oats as it tries to drag your limp body beneath the stacked barrels.
   --call 4 TOLD: 2: choose what Giant Rat 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"] (or whoever Giant Rat 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 2 runs off, [ENEMY_FLEE: Enemy="Giant Rat 2"]; if Giant Rat 2 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 2"]; if Giant Rat 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 2 seizes your collar in its teeth and hauls backward, claws scraping through the bloodied oats as it drags your limp body toward the dark gap beneath the stacked barrels.

#11 > 6  (200, 4 calls, hp 0)
Your chest gives one shallow hitch, then falls still for a heartbeat too long. Breath returns in a thin, broken rasp. Blood continues to soak into the oats beneath you, and your fingers lie slack beside the longsword as the rats haul at your clothing.

You slip further. 1 success and 2 failures so far; three of either decides it.

Giant Rat 4 sinks its teeth into your collar and hauls backward, claws scrabbling through the bloodied oats as it tries to drag your fallen body beneath the stacked barrels.

Giant Rat 3 sinks its teeth into your torn sleeve and hauls backward, claws scraping through the bloodied oats as it drags your fallen body toward the shadowed gap beneath the stacked barrels.

Giant Rat 2 clamps its jaws around your chain mail and hauls backward, claws scrabbling through the bloodied oats as it drags your fallen body toward the dark gap beneath the stacked barrels.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1 [dead]
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 6

[DEATH SAVE — system fact: the player rolled 6. Result: failure. Successes 1/3, failures 2/3. Narrate it.]
   --RAW: Your chest gives one shallow hitch, then falls still for a heartbeat too long. Breath returns in a thin, broken rasp. Blood continues to soak into the oats beneath you, and your fingers lie slack beside the longsword as the rats haul at your clothing.
   --call 2 TOLD: 4: choose what Giant Rat 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"] (or whoever Giant Rat 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 4 runs off, [ENEMY_FLEE: Enemy="Giant Rat 4"]; if Giant Rat 4 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 4"]; if Giant Rat 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 4 sinks its teeth into your collar and hauls backward, claws scrabbling through the bloodied oats as it tries to drag your fallen body beneath the stacked barrels.
   --call 3 TOLD: 3: choose what Giant Rat 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"] (or whoever Giant Rat 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 3 runs off, [ENEMY_FLEE: Enemy="Giant Rat 3"]; if Giant Rat 3 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 3"]; if Giant Rat 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 3 sinks its teeth into your torn sleeve and hauls backward, claws scraping through the bloodied oats as it drags your fallen body toward the shadowed gap beneath the stacked barrels.
   --call 4 TOLD: 2: choose what Giant Rat 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"] (or whoever Giant Rat 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 2 runs off, [ENEMY_FLEE: Enemy="Giant Rat 2"]; if Giant Rat 2 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 2"]; if Giant Rat 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 2 clamps its jaws around your chain mail and hauls backward, claws scrabbling through the bloodied oats as it drags your fallen body toward the dark gap beneath the stacked barrels.

#12 > 18  (200, 4 calls, hp 0)
A deeper breath rattles through your chest. Your fingers twitch once against the sticky stone, and the fragile rhythm holds as the torch crackles nearby. Darkness still presses close, and the rats continue worrying at your clothes.

You hold on. 2 successes and 2 failures so far; three of either decides it.

Giant Rat 4 worries its teeth through your chain mail, hauling backward with frantic jerks as it drags your fallen body through the bloodied oats toward the shadowed gap beneath the barrels.

Giant Rat 3 sinks its teeth into your torn sleeve and hauls backward, claws scraping through the bloodied oats as it drags your fallen body toward the shadowed gap beneath the stacked barrels.

Giant Rat 2 clamps its jaws around your collar and hauls backward, claws scrabbling through the bloodied oats as it drags your fallen body toward the dark gap beneath the stacked barrels.

🎲 Roll a d20 for your death saving throw — 10 or higher succeeds; I keep the count. Or send "exhaustion" to stop the bleeding for a level of exhaustion. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Tamsin Reed [down, dying] (exhaustion 1: one level goes with each long rest) | Giant Rat 4 | Giant Rat 3 | Giant Rat 2 | Giant Rat 1 [dead]
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 18

[DEATH SAVE — system fact: the player rolled 18. Result: success. Successes 2/3, failures 2/3. Narrate it.]
   --RAW: A deeper breath rattles through your chest. Your fingers twitch once against the sticky stone, and the fragile rhythm holds as the torch crackles nearby. Darkness still presses close, and the rats continue worrying at your clothes.
   --call 2 TOLD: 4: choose what Giant Rat 4 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 4's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Tamsin Reed"] (or whoever Giant Rat 4 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 4 runs off, [ENEMY_FLEE: Enemy="Giant Rat 4"]; if Giant Rat 4 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 4"]; if Giant Rat 4's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 4 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 4 worries its teeth through your chain mail, hauling backward with frantic jerks as it drags your fallen body through the bloodied oats toward the shadowed gap beneath the barrels.
   --call 3 TOLD: 3: choose what Giant Rat 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Tamsin Reed"] (or whoever Giant Rat 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 3 runs off, [ENEMY_FLEE: Enemy="Giant Rat 3"]; if Giant Rat 3 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 3"]; if Giant Rat 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 3 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 3 sinks its teeth into your torn sleeve and hauls backward, claws scraping through the bloodied oats as it drags your fallen body toward the shadowed gap beneath the stacked barrels.
   --call 4 TOLD: 2: choose what Giant Rat 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Giant Rat 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Tamsin Reed"] (or whoever Giant Rat 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Giant Rat 2 runs off, [ENEMY_FLEE: Enemy="Giant Rat 2"]; if Giant Rat 2 gives up, [ENEMY_SURRENDER: Enemy="Giant Rat 2"]; if Giant Rat 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Giant Rat 2 only, then stop. Do not describe Tamsin Reed's actions.]
   --RAW: Giant Rat 2 clamps its jaws around your collar and hauls backward, claws scrabbling through the bloodied oats as it drags your fallen body toward the dark gap beneath the stacked barrels.

#13 > 5  (200, 1 calls, hp 0)
The ragged rhythm breaks. One shallow breath escapes—and no other follows.

The torch’s crackle fades. The scratching claws, the stone’s cold, the weight of the rats pulling at your clothes: all recede into silence. Your hand lies open beside the longsword, bloodied oats clinging to your fingers.

Tamsin Reed dies on the cellar floor, beneath the silent stair.

The last of it slips away. You have died.

The fight is over: the player character died. Giant Rat 1 is dead; Giant Rat 2, Giant Rat 3 and Giant Rat 4 are still standing.

Tamsin Reed has died. Their story ends here.
   STRIP 
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7
   --call 1 TOLD: 5

[DEATH SAVE — system fact: the player rolled 5. Result: died. Successes 2/3, failures 3/3. THE PLAYER CHARACTER HAS DIED. Narrate it.]
   --RAW: The ragged rhythm breaks. One shallow breath escapes—and no other follows.

The torch’s crackle fades. The scratching claws, the stone’s cold, the weight of the rats pulling at your clothes: all recede into silence. Your hand lies open beside the longsword, bloodied oats clinging to your fingers.

Tamsin Reed dies on the cellar floor, beneath the silent stair.

#14 > I look over what is left in the cellar.  (409, 0 calls, hp 0)
{"error":"Tamsin Reed has died. Their story ends here.","code":"CHARACTER_DEAD","characterDead":true}
   STRIP 
   FOES Giant Rat 1 dead 0/7 | Giant Rat 2 active 7/7 | Giant Rat 3 active 7/7 | Giant Rat 4 active 7/7

RECORDS {"enemies":[{"name":"Giant Rat 1","state":"dead","current_hp":0,"max_hp":7,"how_left":"dead"},{"name":"Giant Rat 2","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"},{"name":"Giant Rat 3","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"},{"name":"Giant Rat 4","state":"alive","current_hp":7,"max_hp":7,"how_left":"active"}],"rulings":[],"meetings":[],"gear":[]}
```

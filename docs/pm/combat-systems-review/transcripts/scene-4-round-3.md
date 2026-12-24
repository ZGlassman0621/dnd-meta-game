# Scene 4, round 3

```text
OPENING: Rain-dark pillars rise into open sky. The Broken Abbey lost its roof long ago; ivy pours through its empty windows, and wet leaves plaster the nave’s cracked flagstones. Ahead, a stone altar stands between two fallen pillars, lit by a pulsing crimson seam in the floor.

Three cult fanatics chant around it, curved knives drawn. At the altar’s head, a mage in grey traces burning symbols above a bound young man’s chest. With every syllable, the red light climbs higher.

Wren crouches beside you beh

#1 > I step out and cast Slow on the mage and the cultists.  (200, 1 calls, hp 34, Wren 30+0 0/0)
You step clear of the toppled pew and trace a wide, deliberate circle with one hand. Your incantation drags against the cult’s chanting as a haze of heavy magic settles over the altar and everyone around it.

Slow takes hold of Mage, Cultist 1 and Cultist 3.
Cultist 2 shakes off Slow.

What else do you do?
   STRIP >Ilse Marrow <Slow: 10 rounds left> | Cultist 3 | Wren | Cultist 1 | Cultist 2 | Mage
   FOES Mage active 40/40 | Cultist 1 active 9/9 | Cultist 2 active 9/9 | Cultist 3 active 9/9
   --call 1 TOLD: I step out and cast Slow on the mage and the cultists.
   --RAW: You step clear of the toppled pew and trace a wide, deliberate circle with one hand. Your incantation drags against the cult’s chanting as a haze of heavy magic settles over the altar and everyone around it.

[SPELL_CAST: Spell="Slow" Level=3 Target="Mage"]
[SPELL_CAST: Spell="Slow" Level=3 Target="Cultist 1"]
[SPELL_CAST: Spell="Slow" Level=3 Target="Cultist 2"]
[SPELL_CAST: Spell="Slow" Level=3 Target="Cultist 3"]

#2 > I end my turn. [end_turn]  (200, 1 calls, hp 34, Wren 30+0 0/0)


Cultist 3 staggers forward as though wading through deep water, then slashes its curved knife toward your ribs.

⚡ Reaction: Cultist 3 strikes at you. Does a 14 hit? You could use your reaction: Shield, for a level 1 slot. Reply "shield" or "pass".
   STRIP Ilse Marrow <Slow: 10 rounds left> | >Cultist 3 | Wren | Cultist 1 | Cultist 2 | Mage
   FOES Mage active 40/40 | Cultist 1 active 9/9 | Cultist 2 active 9/9 | Cultist 3 active 9/9
   --call 1 TOLD: You control Cultist 3: choose what Cultist 3 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Cultist 3's action and for an attack emit [ENEMY_ATTACK: Enemy="Cultist 3" Target="Ilse Marrow"] (or whoever Cultist 3 would go for as Target); for a spell, [ENEMY_CAST: …]; if Cultist 3 runs off, [ENEMY_FLEE: Enemy="Cultist 3"]; if Cultist 3 gives up, [ENEMY_SURRENDER: Enemy="Cultist 3"]; if Cultist 3's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Cultist 3 only, then stop. Do not describe Ilse Marrow's actions.]
   --RAW: Cultist 3 staggers forward as though wading through deep water, then slashes its curved knife toward your ribs.

[ENEMY_ATTACK: Enemy="Cultist 3" Target="Ilse Marrow"]

#3 > shield  (200, 6 calls, hp 34, Wren 25+0 0/0)
An invisible barrier snaps into place before you. The curved knife clangs against it and skids wide, striking sparks from the flagstones beside your boot.

A shimmer of force snaps up in front of you: Shield, until your next turn.
Cultist 3 misses you.

Cultist 3 is closest, slowed beside Ilse and the toppled pew, while the others remain farther up the nave. Wren slips from cover and drives her longsword toward the fanatic’s exposed side. “Keep your footing.”
Wren hits Cultist 3 for 11 damage. Cultist 3 falls dead.

The slowed fanatic lurches past a fallen pillar, its chant reduced to a guttural rasp. It hacks its curved knife at Wren, trying to drive her back from the fallen cultist.
Cultist 1 hits Wren for 5 damage. Wren has 25 hit points left.

The unhindered fanatic darts around the fallen pillar and closes on Wren, slashing its curved knife toward her side while its fellow presses her from the front.
Cultist 2 misses Wren.

The mage bares his teeth and forces his slowed hand through a sharp, upward gesture. The fire above his palm snaps into a searing bolt aimed at your chest.
Mage's Fire Bolt misses you.

Wren stands just ahead, hemmed in by Cultist 1 and Cultist 2 beside a fallen pillar. Both fanatics are still steady on their feet; the first moves with heavy sluggishness, while the second circles freely.

The grey mage remains far up the nave near the raised stone altar and its bound captive. The toppled pew beside you offers half cover.
   STRIP >Ilse Marrow <Slow: 9 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 | Cultist 2 | Mage
   FOES Mage active 40/40 | Cultist 1 active 9/9 | Cultist 2 active 9/9 | Cultist 3 dead 0/9
   --call 1 TOLD: shield

[REACTION — system fact: the player answered the blow with Shield, which lasts until the start of their next turn. The engine has already counted it in the result that follows; tell it as part of that blow.]
[SYSTEM NOTE - DO NOT RESPOND TO THIS]: Cultist 3 attacked Ilse Marrow: rolled 14 vs AC 17 — miss.
   --RAW: An invisible barrier snaps into place before you. The curved knife clangs against it and skids wide, striking sparks from the flagstones beside your boot.
   --call 2 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Ilse Marrow's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Ilse Marrow called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Ilse Marrow what to do, if that is like them, and still acts.]
   --RAW: Cultist 3 is closest, slowed beside Ilse and the toppled pew, while the others remain farther up the nave. Wren slips from cover and drives her longsword toward the fanatic’s exposed side. “Keep your footing.”

[ATTACK: Attacker="Wren" Target="Cultist 3"]
   --call 3 TOLD: You control Cultist 1: choose what Cultist 1 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Cultist 1's action and for an attack emit [ENEMY_ATTACK: Enemy="Cultist 1" Target="Ilse Marrow"] (or whoever Cultist 1 would go for as Target); for a spell, [ENEMY_CAST: …]; if Cultist 1 runs off, [ENEMY_FLEE: Enemy="Cultist 1"]; if Cultist 1 gives up, [ENEMY_SURRENDER: Enemy="Cultist 1"]; if Cultist 1's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Cultist 1 only, then stop. Do not describe Ilse Marrow's actions.]
   --RAW: The slowed fanatic lurches past a fallen pillar, its chant reduced to a guttural rasp. It hacks its curved knife at Wren, trying to drive her back from the fallen cultist.

[ENEMY_ATTACK: Enemy="Cultist 1" Target="Wren"]
   --call 4 TOLD: You control Cultist 2: choose what Cultist 2 does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Cultist 2's action and for an attack emit [ENEMY_ATTACK: Enemy="Cultist 2" Target="Ilse Marrow"] (or whoever Cultist 2 would go for as Target); for a spell, [ENEMY_CAST: …]; if Cultist 2 runs off, [ENEMY_FLEE: Enemy="Cultist 2"]; if Cultist 2 gives up, [ENEMY_SURRENDER: Enemy="Cultist 2"]; if Cultist 2's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Cultist 2 only, then stop. Do not describe Ilse Marrow's actions.]
   --RAW: The unhindered fanatic darts around the fallen pillar and closes on Wren, slashing its curved knife toward her side while its fellow presses her from the front.

[ENEMY_ATTACK: Enemy="Cultist 2" Target="Wren"]
   --call 5 TOLD: [SYSTEM — COMBAT TURN (round 1): It is Mage's turn. You control Mage: choose what Mage does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Mage's action and for an attack emit [ENEMY_ATTACK: Enemy="Mage" Target="Ilse Marrow"] (or whoever Mage would go for as Target); for a spell, [ENEMY_CAST: …]; if Mage runs off, [ENEMY_FLEE: Enemy="Mage"]; if Mage gives up, [ENEMY_SURRENDER: Enemy="Mage"]; if Mage's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Mage only, then stop. Do not describe Ilse Marrow's actions.]
   --RAW: The mage bares his teeth and forces his slowed hand through a sharp, upward gesture. The fire above his palm snaps into a searing bolt aimed at your chest.

[ENEMY_CAST: Enemy="Mage" Spell="Fire Bolt" Targets="Ilse Marrow" AtkBonus="6"]
   --call 6 TOLD:  Ilse Marrow sees at this moment: who is right in front of them and how they look, who else is in reach or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Ilse Marrow, the player character: awake and on their feet
- Cultist 3: DEAD
- Wren: on their feet
- Cultist 1: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Cultist 2: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)
- Mage: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)]
   --RAW: Wren stands just ahead, hemmed in by Cultist 1 and Cultist 2 beside a fallen pillar. Both fanatics are still steady on their feet; the first moves with heavy sluggishness, while the second circles freely.

The grey mage remains far up the nave near the raised stone altar and its bound captive. The toppled pew beside you offers half cover.

#4 > Wren is among them now. I cast Fireball on all of the cultists.  (200, 1 calls, hp 34, Wren 25+0 0/0)
You level one finger at the melee around Wren. A spark leaps from it, swelling into a fist-sized bead of flame as it streaks toward the cultists. Wren turns at its hiss, hemmed in beside the fallen pillar and squarely inside the coming blast.

Fireball takes hold of Cultist 1.
Cultist 2 shakes off Fireball.

🎲 Roll 8d6 for Fireball on Cultist 1, Cultist 2 and send the total. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Ilse Marrow <Slow: 9 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 | Cultist 2 | Mage
   FOES Mage active 40/40 | Cultist 1 active 9/9 | Cultist 2 active 9/9 | Cultist 3 dead 0/9
   --call 1 TOLD: Wren is among them now. I cast Fireball on all of the cultists.
   --RAW: You level one finger at the melee around Wren. A spark leaps from it, swelling into a fist-sized bead of flame as it streaks toward the cultists. Wren turns at its hiss, hemmed in beside the fallen pillar and squarely inside the coming blast.

[SPELL_CAST: Spell="Fireball" Level=3 Target="Cultist 1"]
[SPELL_CAST: Spell="Fireball" Level=3 Target="Cultist 2"]
[SPELL_CAST: Spell="Fireball" Level=3 Target="Cultist 3"]

Roll 8d6 for the Fireball.

#5 > 32  (200, 1 calls, hp 34, Wren 25+0 0/0)
The fireball blossoms across the nave with a deafening crack, swallowing Wren and the three fanatics. For an instant the pillars stand stark black against the glare. Then heat rolls over you, thick with scorched wool and wet stone steamed dry.

Cultist 1 and Cultist 2 collapse beside the fallen pillar, their chanting ended. The blast's full accounting resolves around Wren and Cultist 3.

The mage remains unscathed by the altar, his grey sleeve smoking at the cuff. Across the nave, the captive strains against his bonds.
   STRIP >Ilse Marrow <Slow: 9 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: 32
   --RAW: The fireball blossoms across the nave with a deafening crack, swallowing Wren and the three fanatics. For an instant the pillars stand stark black against the glare. Then heat rolls over you, thick with scorched wool and wet stone steamed dry.

Cultist 1 and Cultist 2 collapse beside the fallen pillar, their chanting ended. The blast's full accounting resolves around Wren and Cultist 3.

The mage remains unscathed by the altar, his grey sleeve smoking at the cuff. Across the nave, the captive strains against his bonds.

#6 > Yes, do it anyway.  (200, 1 calls, hp 34, Wren 25+0 0/0)
The blast engulfs the melee. When the glare fades, all three cultists lie dead among the wet leaves, their weapons scattered across the scorched flagstones.

Wren rises from behind the fallen pillar, coughing through the smoke, scorched but still on her feet. At the far end of the nave, the grey mage remains untouched beside the altar. The captive is still bound, and the crimson seam beneath him continues to pulse.
   STRIP >Ilse Marrow <Slow: 9 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: Yes, do it anyway.
   --RAW: The blast engulfs the melee. When the glare fades, all three cultists lie dead among the wet leaves, their weapons scattered across the scorched flagstones.

Wren rises from behind the fallen pillar, coughing through the smoke, scorched but still on her feet. At the far end of the nave, the grey mage remains untouched beside the altar. The captive is still bound, and the crimson seam beneath him continues to pulse.

#7 > I end my turn. [end_turn]  (200, 2 calls, hp 34, Wren 25+0 0/0)


Wren coughs through the smoke, then breaks into a sprint toward him, longsword held low and her eyes fixed on his hands.

Mage begins to cast.

⚡ Reaction: Mage is casting something, and you do not know what yet. You may roll a d20 for Arcana first, free, to place the spell: send what it shows. Counterspell would take a level 3 slot and your reaction. Reply "counter" or "pass".
   STRIP Ilse Marrow <Slow: 9 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | >Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Ilse Marrow's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Ilse Marrow called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Ilse Marrow what to do, if that is like them, and still acts.]
   --RAW: The cultists lie dead around Wren, leaving only the grey mage across the nave beside the altar, well beyond her blade, with a fallen pillar at her back for cover. Wren coughs through the smoke, then breaks into a sprint toward him, longsword held low and her eyes fixed on his hands.

[DASH: Target="Wren"]
[MOVE: Target="Wren" To="the altar" Distance="40"]
   --call 2 TOLD: [SYSTEM — COMBAT TURN (round 2): It is Mage's turn. You control Mage: choose what Mage does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Mage's action and for an attack emit [ENEMY_ATTACK: Enemy="Mage" Target="Ilse Marrow"] (or whoever Mage would go for as Target); for a spell, [ENEMY_CAST: …]; if Mage runs off, [ENEMY_FLEE: Enemy="Mage"]; if Mage gives up, [ENEMY_SURRENDER: Enemy="Mage"]; if Mage's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Mage only, then stop. Do not describe Ilse Marrow's actions.]
   --RAW: The grey mage looks past Wren, straight at you, and snaps three clipped syllables through his teeth. Three violet darts leap from his fingers and streak down the nave toward your chest.

[ENEMY_CAST: Enemy="Mage" Spell="Magic Missile" Level=1 Targets="Ilse Marrow,Ilse Marrow,Ilse Marrow"]

#8 > 15  (200, 0 calls, hp 34, Wren 25+0 0/0)
⚡ Reaction: You know those words: Mage is casting Magic Missile. Counterspell would take a level 3 slot and your reaction. Reply "counter" or "pass".
   STRIP Ilse Marrow <Slow: 9 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | >Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9

#9 > counter  (200, 2 calls, hp 34, Wren 25+0 0/0)
Three slivers of force kindle above the mage’s hand. Your Counterspell cuts through his incantation before they can fly; the slivers shiver, fray into pale threads, and vanish.

His fingers close on empty air. The spell is gone, leaving only the dragging weight of Slow and Wren bearing down on the altar.

Your Counterspell tears the magic apart: Mage's Magic Missile comes to nothing.

The three cultists lie dead among the scorched flagstones. Far ahead, the Mage stands unscathed beside the raised altar, still slowed, with Wren close by and the captive bound beside him. The toppled pew near you and the fallen pillars along the nave offer cover.
   STRIP >Ilse Marrow <Slow: 8 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: counter

[COUNTERSPELL — system fact: the player countered Mage's Magic Missile. It has NO effect at all; Mage's action is wasted and its slot is not expended. Narrate the spell unravelling.]
   --RAW: Three slivers of force kindle above the mage’s hand. Your Counterspell cuts through his incantation before they can fly; the slivers shiver, fray into pale threads, and vanish.

His fingers close on empty air. The spell is gone, leaving only the dragging weight of Slow and Wren bearing down on the altar.
   --call 2 TOLD: [SYSTEM: TURN RECAP. It is now Ilse Marrow's turn. In two or three short sentences tell the player what Ilse Marrow sees at this moment: who is right in front of them and how they look, who else is in reach or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Ilse Marrow, the player character: awake and on their feet
- Cultist 3: DEAD
- Wren: on their feet
- Cultist 1: DEAD
- Cultist 2: DEAD
- Mage: unscathed (dodging, parrying, glancing blows off shield or armor, barely winded)]
   --RAW: The three cultists lie dead among the scorched flagstones. Far ahead, the Mage stands unscathed beside the raised altar, still slowed, with Wren close by and the captive bound beside him. The toppled pew near you and the fallen pillars along the nave offer cover.

#10 > I cast Fire Bolt at the mage.  (200, 1 calls, hp 34, Wren 25+0 0/0)
A mote of fire kindles at your fingertip. You flick your wrist, sending it streaking through the smoke toward the grey mage beside the altar.

🎲 Roll a d20 to attack Mage with your Fire Bolt — I add +7 and check it against Mage's AC. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Ilse Marrow <Slow: 8 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: I cast Fire Bolt at the mage.
   --RAW: A mote of fire kindles at your fingertip. You flick your wrist, sending it streaking through the smoke toward the grey mage beside the altar.

[ATTACK: Attacker="Player" Target="Mage" Spell="Fire Bolt"]

#11 > 16  (200, 0 calls, hp 34, Wren 25+0 0/0)
You hit Mage.

🎲 Roll 2d10 for damage — I add +0 after. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Ilse Marrow <Slow: 8 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 40/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9

#12 > 13  (200, 1 calls, hp 34, Wren 25+0 0/0)
The bolt strikes him squarely. Fire washes across his grey robes before guttering out, leaving him hunched beside the altar, sweating and breathing hard. One hand catches the stone edge to steady himself; the other still guards his spell components.

He is winded, but still up. The crimson seam keeps pulsing beneath the captive.

You hit Mage for 13 damage. Mage looks winded.

What else do you do?
   STRIP >Ilse Marrow <Slow: 8 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 27/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: 13
   --RAW: The bolt strikes him squarely. Fire washes across his grey robes before guttering out, leaving him hunched beside the altar, sweating and breathing hard. One hand catches the stone edge to steady himself; the other still guards his spell components.

He is winded, but still up. The crimson seam keeps pulsing beneath the captive.

#13 > I end my turn. [end_turn]  (200, 3 calls, hp 25, Wren 25+0 0/0)


Wren plants her feet and drives her longsword at his midsection before he can start another incantation.
Wren hits Mage for 9 damage. Mage looks bloodied.

The mage limps behind the altar’s edge and jabs two fingers toward you. Three darts of force burst from his hand and streak down the nave, seeking to break your concentration.
Mage's Magic Missile hits you: 9 damage. You have 25 of 34 hit points left.

Across the scorched nave, Wren stands close to the grey mage beside the raised stone altar. The toppled pew and fallen pillars offer cover nearer you, while the altar provides the mage three-quarters cover.
   STRIP >Ilse Marrow <Slow: 7 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 18/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Ilse Marrow's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Ilse Marrow called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Ilse Marrow what to do, if that is like them, and still acts.]
   --RAW: The mage is right in front of her, alone at the altar with nothing but the bound captive at his back, and the dead cultists are far behind down the nave. Wren plants her feet and drives her longsword at his midsection before he can start another incantation.

[ATTACK: Attacker="Wren" Target="Mage"]
   --call 2 TOLD: [SYSTEM — COMBAT TURN (round 3): It is Mage's turn. You control Mage: choose what Mage does now — attack, move, cast, flee, talk, anything that fits the fight. Write one to three sentences describing Mage's action and for an attack emit [ENEMY_ATTACK: Enemy="Mage" Target="Ilse Marrow"] (or whoever Mage would go for as Target); for a spell, [ENEMY_CAST: …]; if Mage runs off, [ENEMY_FLEE: Enemy="Mage"]; if Mage gives up, [ENEMY_SURRENDER: Enemy="Mage"]; if Mage's side takes a deal, a bribe or a truce the party offered, [COMBAT_SETTLE: Terms="what was agreed"] (every enemy still standing stands down). Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Mage only, then stop. Do not describe Ilse Marrow's actions.]
   --RAW: The mage limps behind the altar’s edge and jabs two fingers toward you. Three darts of force burst from his hand and streak down the nave, seeking to break your concentration.

[ENEMY_CAST: Enemy="Mage" Spell="Magic Missile" Level=1 Targets="Ilse Marrow,Ilse Marrow,Ilse Marrow"]
   --call 3 TOLD: [SYSTEM: TURN RECAP. It is now Ilse Marrow's turn. In two or three short sentences tell the player what Ilse Marrow sees at this moment: who is right in front of them and how they look, who else is in reach or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.]
[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.
- Ilse Marrow, the player character: awake and on their feet
- Cultist 3: DEAD
- Wren: on their feet
- Cultist 1: DEAD
- Cultist 2: DEAD
- Mage: bloodied (bleeding openly, limping, armor broken, snarling in pain, clearly weakened)]
   --RAW: Across the scorched nave, Wren stands close to the grey mage beside the raised stone altar. He is bloodied, limping, and snarling with pain, but still on his feet; the three cultists lie dead between you. The toppled pew and fallen pillars offer cover nearer you, while the altar provides the mage three-quarters cover.

#14 > I cast Fire Bolt at the mage.  (200, 1 calls, hp 25, Wren 25+0 0/0)
You shape another dart of flame and hurl it down the nave toward the grey mage, who braces himself against the blood-spattered altar.

🎲 Roll a d20 to attack Mage with your Fire Bolt — I add +7 and check it against Mage's AC. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Ilse Marrow <Slow: 7 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 18/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: I cast Fire Bolt at the mage.
   --RAW: You shape another dart of flame and hurl it down the nave toward the grey mage, who braces himself against the blood-spattered altar.

[ATTACK: Attacker="Player" Target="Mage" Spell="Fire Bolt"]

#15 > 12  (200, 0 calls, hp 25, Wren 25+0 0/0)
You hit Mage.

🎲 Roll 2d10 for damage — I add +0 after. You hold Heroic Inspiration: to reroll a die, send your roll, the word inspiration, then the new roll.
   STRIP >Ilse Marrow <Slow: 7 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 18/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9

#16 > 13  (200, 1 calls, hp 25, Wren 25+0 0/0)
The bolt takes the mage high in the chest. He pitches against the altar, coughing blood onto the carved stone. One leg folds beneath him; he drags himself upright again, grey robe scorched through, barely able to keep his grip on his components.

The crimson seam beneath the captive flares in answer, then subsides to a rapid, uneven pulse.

The raised altar gives him three-quarters cover; the toppled pew and fallen pillars offer half cover along the nave.

You hit Mage for 13 damage. Mage looks on death's door.

What else do you do?
   STRIP >Ilse Marrow <Slow: 7 rounds left> | Cultist 3 [dead] | Wren | Cultist 1 [dead] | Cultist 2 [dead] | Mage
   FOES Mage active 5/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: 13
   --RAW: The bolt takes the mage high in the chest. He pitches against the altar, coughing blood onto the carved stone. One leg folds beneath him; he drags himself upright again, grey robe scorched through, barely able to keep his grip on his components.

The crimson seam beneath the captive flares in answer, then subsides to a rapid, uneven pulse.

The mage is barely standing beside the altar, with Wren close by and the three cultists dead behind her. The raised altar gives him three-quarters cover; the toppled pew and fallen pillars offer half cover along the nave.

#17 > I end my turn. [end_turn]  (200, 1 calls, hp 25, Wren 25+0 0/0)


The mage is right in front of Wren, half-sheltered by the altar’s stone edge, with none of his cultists left to stop her. She steps inside his fumbling guard and drives her longsword toward his chest.
Wren hits Mage for 6 damage. Mage falls dead.

The fight is over. Mage, Cultist 1, Cultist 2 and Cultist 3 are dead.
   STRIP 
   FOES Mage dead 0/40 | Cultist 1 dead 0/9 | Cultist 2 dead 0/9 | Cultist 3 dead 0/9
   --call 1 TOLD: he fight. Write one to three sentences describing Wren's action and for an attack emit [ATTACK: Attacker="Wren" Target="<enemy name>"] (the engine rolls and resolves a companion's attack at once); to stabilize an ally at 0 HP with a Healer's Kit (no check), emit [HEALERS_KIT: User="Wren" Target="<ally name>"]. Describe the attempt only — do NOT say whether it hits or how much damage it does: the engine resolves it and states the result. Never emit HP_CHANGE for an attack, and never emit TURN_ADVANCE — the engine moves the turn. Act for Wren only, then stop. Do not describe Ilse Marrow's actions. Open with one sentence of the fight as Wren sees it: who is closest, what is in reach, what there is to stand behind. If Ilse Marrow called something out to Wren, Wren decides as themselves whether to do it, and how; Wren may also ask Ilse Marrow what to do, if that is like them, and still acts.]
   --RAW: The mage is right in front of Wren, half-sheltered by the altar’s stone edge, with none of his cultists left to stop her. She steps inside his fumbling guard and drives her longsword toward his chest.

[ATTACK: Attacker="Wren" Target="Mage"]

RECORDS {"enemies":[{"name":"Cultist 1","state":"dead","current_hp":0,"max_hp":9,"how_left":"dead"},{"name":"Cultist 2","state":"dead","current_hp":0,"max_hp":9,"how_left":"dead"},{"name":"Cultist 3","state":"dead","current_hp":0,"max_hp":9,"how_left":"dead"},{"name":"Mage","state":"dead","current_hp":0,"max_hp":40,"how_left":"dead"}],"rulings":[],"meetings":[],"gear":[]}
```

# REPORT: make the Manual of Martial Mastery playable

Brief: `docs/pm/manual-playable/BRIEF.md`. Built on Opus 5.6, 2026-12-22. App version 1.0.290.

## Understanding

The game is a solo D&D campaign: one human player, with the DM, companions and enemies played by AI. The engine does the rules math; the player rolls their own dice; the DM tells the story from what the engine decided.

This job turns the 53 feats of the Manual (37 single-weapon feats and 16 weapon-pair styles) from text the DM reads into feats a player can take at level-up, with prerequisites checked and effects counted in combat.

**Three places where the brief and the build or book differ.** None blocked the work.

1. **Most of these feats have no weapon-proficiency prerequisite.** In the PDF, all 37 weapon feats and three styles (Three Mountains, Trident and Net, Weapon and Torch) ask only for level 4. So a level-4 wizard may take Longsword Mastery. The other 13 styles do need training, and that is enforced. The "character without prerequisites" test therefore uses a character below level 4 for Longsword Mastery, and an untrained wizard for Anvil of Thunder Style.
2. **The PDF caps the ability increase at 20.** The standing ruling of 2026-12-10 is no ability maximum, so no cap is applied.
3. **There is one more way in that the brief did not name: importing a campaign file.** See "Not done".

## Verdict

**BUILT + GREEN** on the targeted suites and the client build. 18 of the 159 features still leave something to the DM; all are listed below. The full gate has not been run; that is Zach's.

| Stage | Verdict |
|---|---|
| 1. Data true to the PDF | BUILT + GREEN |
| 2. Takeable, with prerequisites | BUILT + GREEN (player characters; companions have no feat pick) |
| 3. Mechanics applied | BUILT + GREEN, with 18 listed gaps |
| 4. Sheet and prompt honest | BUILT + GREEN |

## What was built, in play

### Stage 1: data

All 53 feats now carry the PDF's own wording for prerequisites, ability increase and every feature. This fixes the 21 missing "Level 4+", the 7 missing ability increases, and Halberd Mastery wrongly allowing Dexterity. 212 text strings were compared with the text extracted from the PDF.

### Stage 2: taking a feat

- The 53 feats are in the level-up picker as general feats. A feat the character does not qualify for cannot be chosen.
- Level-up, character update and character creation now refuse any feat, from any catalog, whose prerequisites or ability choice are wrong. A feat on no list is refused.
- Feats a character already holds are left alone when the character is saved.
- **Companions cannot take these feats.** The game has no place where a companion picks a general feat. The checks are ready to use if one is built. A companion who does hold one gets its attack effects, but not the feat actions or the hidden-attack advantage from daggers.

### Stage 3: combat

- **Longsword Mastery:** the longsword is 1d10 (1d12 in two hands), Finesse and Vex in the engine's math, and the kick works as its own attack.
- **Greatclub Mastery:** +1 AC and the extra 1d8 are counted.
- **Anvil of Thunder Style:** both weapons are Light with Nick. The Thunder replaces one attack: the player rolls 3d6 and the engine rolls each target's Constitution save.
- The rest follow the same pattern: changed dice, reach, masteries, AC, extra attacks, saves, reactions and limited uses. Uses come back on the rest the PDF names.
- The player rolls all their own dice, including the new ones.
- To use a declared feature, the player says so in their action. The DM marks it, and the engine refuses it if it is not allowed.

### Stage 4: sheet and prompt

The character sheet and the quick reference show each held feat, what it does and the uses left. They also show the AC and weapon damage the fight really uses. The DM prompt lists them under FEAT EFFECTS with no ruleset name.

## Feature classification

159 features: **141 engine, 14 shared, 4 DM only.** This table is generated from `server/data/martialFeatMechanics.js`, which also produces what the DM is told.

### The 18 gaps

| Feat | Feature | Who | Engine does | DM is told |
|---|---|---|---|---|
| Battleaxe Mastery | Disarming Assault | Engine + DM | halves the damage; a second creature named in Also= takes the same roll and damage | the item leaves the target's hand: say where it goes (caught in a free hand, or flung up to 20 feet), and play the enemy without it |
| Dagger Mastery | Sneaky Stabbing | Engine + DM | +2d6 on an attack made while hidden | spending those 2d6 on a Cunning Strike effect: the engine has no Cunning Strike to spend them on; judge the effect and leave the dice in the damage |
| Dart Mastery | Circle It | Engine + DM | after a miss, advantage on the next dart attack that turn | the 5-foot step without opportunity attacks: areas are the smallest distance the engine tracks |
| Glaive Mastery | Reach and Reposition | DM | nothing | once a turn with a glaive attack the wielder steps 5 feet without opportunity attacks, or moves the creature struck 5 feet: narrate it. Areas are the smallest distance the engine tracks |
| Handaxe Mastery | Secure Ascension | DM | nothing | climb speed equal to walking speed with two handaxes in hand: the engine tracks no climb speed; no check or extra cost for ordinary climbing |
| Hand Crossbow Mastery | Shoot and Tumble | DM | nothing | a 5-foot step before or after the shot without opportunity attacks: narrate it. Areas are the smallest distance the engine tracks |
| Heavy Crossbow Mastery | Portable Ballista | Engine + DM | 1d12 | double damage to objects and structures: the engine has no object hit points |
| Light Hammer Mastery | Beat to Death | Engine + DM | +1d12 against a prone target | a creature hurt this way spends all its movement to stand: the engine charges nothing for standing, so on its turn it stands and goes nowhere |
| Pike Mastery | Pole Vaulting | Engine + DM | gives back 10 feet of movement, up to the proficiency bonus times a turn | the vault passes over difficult or harmful ground: do not apply that ground |
| Spear Mastery | Warding Swing | Engine + DM | once a turn the attack deals bludgeoning damage | the 5-foot step without opportunity attacks: areas are the smallest distance the engine tracks |
| Trident Mastery | Ocean's Skewer | DM | nothing | swim speed equal to walking speed, 10 feet more with a trident in hand: the engine tracks no swim speed |
| Trident Mastery | Sword Catcher | Engine + DM | reaction, a use spent, the attacker's Strength or Dexterity save rolled | on a failed save the weapon leaves the enemy's hand (up to 15 feet, broken if mundane): play the enemy without it |
| Blowgun and Scimitar Style | Battle Lungs | Engine + DM | +5 speed | breath held twice as long; inhaling a 5-foot square of gas clears it, with disadvantage on the save against it |
| Hammer and Piton Style | Secure Hold | Engine + DM | counts the pitons fixed in a creature | when that creature moves, the wielder may move with it and share its space; it can pull the piton out with an action and a DC 15 Athletics check |
| Maul and Greataxe Style | Strained Grip | Engine + DM | both weapons in hand at once (one in each hand slot); Weapon= picks which swings | an effect that disarms takes only one of the two |
| Morningstar and Wand Style | Magic/Martial Similarity | Engine + DM | morningstar proficiency; the best ability modifier with a wand in the other hand | identify at will on wands: tell them what the wand is, no slot and no SPELL_CAST |
| Trident and Net Style | Quick Net | Engine + DM | once a turn with a trident attack, the target saves on DEX or is restrained by the net | the net can be drawn back to hand with a reaction when it would be attacked: the attack on it is wasted |
| Trident and Net Style | Reinforced Restraining | Engine + DM | the net's save DC | getting free is an Athletics check against the same DC; the net has 25 HP and AC 15, which the DM keeps count of |

Four causes explain most of them: the engine measures distance by area, not by 5-foot steps; it has no climb or swim speed; objects have no hit points; standing up from prone costs no movement.

### All 159

| Feat | Feature | Who | What the engine does |
|---|---|---|---|
| Battleaxe Mastery | Disarming Assault | Engine + DM | halves the damage; a second creature named in Also= takes the same roll and damage |
| Battleaxe Mastery | Sweeping Strikes | Engine | Cleave as well as the axe's own mastery, always usable |
| Battleaxe Mastery | By Pass Shield | Engine | ignores a shield's 2 AC when the DM says the target carries one |
| Blowgun Mastery | Trained Lungs | Engine | no Loading, range 50/200 |
| Blowgun Mastery | Venomous Spit | Engine | +1d12 poison, or 1d8 psychic against a creature immune to poison |
| Blowgun Mastery | Paralytic Agent | Engine | on a poison hit, CON save or paralyzed until the attacker's next turn; spends a use only on a hit |
| Club Mastery | Quality Clubbing | Engine | Finesse, and Topple as well as Slow, always usable |
| Club Mastery | Distraction Cudgel | Engine | 1d12 in place of 1d4 when an ally is within 5 feet of the target |
| Club Mastery | Staggering Impact | Engine | a damaged enemy makes no opportunity attack until its next turn |
| Dagger Mastery | Sneaky Stabbing | Engine + DM | +2d6 on an attack made while hidden |
| Dagger Mastery | Non-cumbersome | Engine | advantage on Stealth while only daggers are in hand (Hide, and any check marked) |
| Dagger Mastery | Precise Technique | Engine | thrown range 30/90, and Sap as well as Nick, always usable |
| Dart Mastery | Consistent Spread | Engine | +1d4 for each dart that already hurt the same target this turn |
| Dart Mastery | Circle It | Engine + DM | after a miss, advantage on the next dart attack that turn |
| Dart Mastery | Master of the Throw | Engine | Light, and Nick as well as Vex, always usable |
| Flail Mastery | Obtuse Angle | Engine | ignores 2 AC, or the whole bonus of a reaction such as Shield when that is more |
| Flail Mastery | Fulcrum of Force | Engine | every damage die at its maximum; on a miss the attacker takes that damage; spends a use when declared |
| Flail Mastery | Ball and Chain | Engine | 1d12, and Graze as well as Sap, always usable |
| Glaive Mastery | Whirling Assault | Engine | the same roll and damage against a second creature in reach |
| Glaive Mastery | Reach and Reposition | DM | nothing |
| Glaive Mastery | Distracting Rings | Engine | -2 on a damaged enemy's attack rolls until the end of the attacker's next turn |
| Greataxe Mastery | Axe Aficionado | Engine | Graze as well as Cleave, always usable |
| Greataxe Mastery | Warding Swings | Engine | +proficiency bonus to AC until the start of the attacker's next turn |
| Greataxe Mastery | Skull Spliter | Engine | critical range one lower, critical damage dice tripled |
| Greatclub Mastery | Wooden Whallop | Engine | +1d8 damage |
| Greatclub Mastery | Technical Teak | Engine | Vex and Sap as well as Push, all on one hit, always usable |
| Greatclub Mastery | Tested Timber | Engine | +1 AC while a greatclub is in hand |
| Halberd Mastery | Halberdier | Engine | Push as well as Cleave, always usable |
| Halberd Mastery | Multi-Faceted | Engine | damage type chosen |
| Halberd Mastery | Anti-Cavalery | Engine | one damage die at its maximum against a mount or a rider; advantage on an Athletics check to dismount |
| Handaxe Mastery | Ricochet & Return | Engine | a thrown handaxe strikes a second creature with the same roll and damage; it returns to hand |
| Handaxe Mastery | Hindering | Engine | Slow as well as Vex, always usable |
| Handaxe Mastery | Secure Ascension | DM | nothing |
| Hand Crossbow Mastery | Quick Aim | Engine | Nick as well as Vex, always usable |
| Hand Crossbow Mastery | Quick Draw | Engine | one free hand crossbow attack in the first round, before the character's turn or on it |
| Hand Crossbow Mastery | Shoot and Tumble | DM | nothing |
| Heavy Crossbow Mastery | Weighty Shots | Engine | Slow as well as Push, always usable, range 150/600 |
| Heavy Crossbow Mastery | Armor Piercing | Engine | ignores up to 2 AC of armor or hide |
| Heavy Crossbow Mastery | Portable Ballista | Engine + DM | 1d12 |
| Lance Mastery | Horseless Technique | Engine | counts as mounted: one hand is enough |
| Lance Mastery | Piercing Momentum | Engine | the same roll and damage against a second creature within 5 feet of the first |
| Lance Mastery | Destructive Delivery | Engine | +Strength score as damage once a turn after moving 15 feet; on a hit the use is spent and the lance is destroyed |
| Light Crossbow Mastery | Better Handling | Engine | no Loading, one-handed, mastery always usable |
| Light Crossbow Mastery | Added Pressure | Engine | a bonus-action shot on a turn whose action was not the Attack action |
| Light Crossbow Mastery | Tinkering Touch | Engine | after an hour of work the crossbow in hand gives +1 AC and range 100/400 |
| Light Hammer Mastery | Trained Swings | Engine | 1d6, and Topple as well as Nick, always usable |
| Light Hammer Mastery | Beat to Death | Engine + DM | +1d12 against a prone target |
| Light Hammer Mastery | Erect Fortification | Engine | spends the action; the DM sets the cover |
| Longbow Mastery | Compound Strength | Engine | +Strength modifier to damage |
| Longbow Mastery | Called Shots | Engine | Slow, Sap, Topple or Push, chosen for each shot |
| Longbow Mastery | Prepared Position | Engine | advantage on the first longbow attack of a turn begun where the last one began |
| Longsword Mastery | Hand and a Half | Engine | 1d10 (1d12 in two hands), Finesse, and Vex as well as Sap, always usable |
| Longsword Mastery | Point and Edge | Engine | piercing or slashing damage |
| Longsword Mastery | Sword of the Body | Engine | a free kick before the first longsword attack of the turn: the longsword's roll and masteries, damage equal to the ability modifier |
| Mace Mastery | Dazing Strike | Engine | Slow as well as Sap, always usable |
| Mace Mastery | Armor Denting | Engine | -2 AC on a creature that took every attack of an Attack action made with a mace, hit or miss |
| Mace Mastery | Ball on a Stick | Engine | the Strength modifier counts twice; spends a use when declared |
| Maul Mastery | Crushing | Engine | ignores resistance to bludgeoning |
| Maul Mastery | Mauler | Engine | Push as well as Topple, always usable |
| Maul Mastery | Pulverize | Engine | a damaging hit also takes the proficiency bonus off the target's AC; spends a use when declared |
| Morningstar Mastery | Armor Ripping | Engine | -1 AC on every damaging hit |
| Morningstar Mastery | Long Hafted | Engine | after an hour of work the morningstar in hand gains Versatile (1d12), Reach and Slow; its mastery is always usable |
| Morningstar Mastery | Exploit Sundering | Engine | +1 damage for each point of AC the target has lost |
| Musket Mastery | Solid Construction | Engine | the musket swings as a greatclub |
| Musket Mastery | Packed Powder | Engine | an attack spent packing: the next shot within a minute deals +1d12 |
| Musket Mastery | Mild Rifling | Engine | range 100/400, and Graze as well as Slow, always usable |
| Pike Mastery | Damaging Distance | Engine | +proficiency bonus for every 5 feet to the target, by the areas on record |
| Pike Mastery | Pole Vaulting | Engine + DM | gives back 10 feet of movement, up to the proficiency bonus times a turn |
| Pike Mastery | The Greatest Invention | Engine | reach 15, and Slow as well as Push, always usable |
| Pistol Mastery | Gun-Fu | Engine | Light, and Sap as well as Vex, always usable |
| Pistol Mastery | Close Quarters | Engine | no disadvantage for an enemy close by |
| Pistol Mastery | Improvised Reloader | Engine | bullets made in a short rest are added to the inventory; made with 100 gold or a CR 5 body they deal +2 damage |
| Quarterstaff Mastery | Ancient Technique | Engine | Finesse, Reach, and Push as well as Topple, always usable |
| Quarterstaff Mastery | Vaulting Assault | Engine | after moving 10 feet, a free kick with a quarterstaff attack: the staff's roll and masteries, damage equal to the ability modifier |
| Quarterstaff Mastery | Assisted Traversal | Engine | difficult ground costs no extra movement; a fall is reduced by 1d6 |
| Rapier Mastery | Main Gauche | Engine | +2 AC with a dagger in the other hand |
| Rapier Mastery | Practiced Technique | Engine | Light, and Graze as well as Vex, always usable |
| Rapier Mastery | Successive Piercing | Engine | the second rapier attack of a turn lands its damage twice |
| Scimitar Mastery | Whirling Dervish | Engine | with two scimitars, a damaging hit deals the attacking ability score as slashing damage to every other enemy in reach (Also= narrows it) |
| Scimitar Mastery | Inescapable | Engine | Slow as well as Nick, always usable |
| Scimitar Mastery | Two Hands! | Engine | with two scimitars, one free off-hand attack for each main-hand attack, ability modifier included |
| Shield Mastery | The Best Defense | Engine | a shield is a 1d4 bludgeoning weapon, Thrown 20/60, Topple always usable |
| Shield Mastery | Bashing | Engine | one free shield attack with the Attack action |
| Shield Mastery | Portable Cover | Engine | reaction: half cover until the start of the next turn |
| Shortbow Mastery | Second Arrow | Engine | a second arrow spent for +1d6 |
| Shortbow Mastery | Hamstringing Shot | Engine | Slow as well as Vex, always usable |
| Shortbow Mastery | Disengaging Shot | Engine | a bonus-action shot with no close-quarters penalty; on a hit, Disengage and 10 feet of movement |
| Shortsword Mastery | Precise Piercing | Engine | Sap as well as Vex, always usable |
| Shortsword Mastery | Testudo | Engine | +1 damage for each point of the attacker's AC above 19 |
| Shortsword Mastery | Close Quarters | Engine | advantage on opportunity attacks |
| Sickle Mastery | Sickle Skills | Engine | Finesse, and Graze as well as Nick, always usable |
| Sickle Mastery | Sickle Storm | Engine | once a turn, one roll and one damage against every enemy in reach (Also= narrows it) |
| Sickle Mastery | Sharpen Sickles | Engine | an attack spent: +2 damage until the end of the next turn |
| Sling Mastery | The Bigger They Are | Engine | +1d6 for each size the target is larger, when both sizes are on record |
| Sling Mastery | Skirmishing | Engine | once a turn, a Dash with a sling attack |
| Sling Mastery | High Impact | Engine | Finesse, Push as well as Slow, always usable; a loaded sling swings as a club |
| Spear Mastery | Braced | Engine | an enemy that moves into or inside reach takes the Strength modifier as piercing damage |
| Spear Mastery | Extended Grip | Engine | Reach, 1d8 (1d10 in two hands), mastery always usable |
| Spear Mastery | Warding Swing | Engine + DM | once a turn the attack deals bludgeoning damage |
| Trident Mastery | Ocean's Skewer | DM | nothing |
| Trident Mastery | Sword Catcher | Engine + DM | reaction, a use spent, the attacker's Strength or Dexterity save rolled |
| Trident Mastery | Tri-Point Technique | Engine | 3d4, and Push as well as Topple, always usable |
| War Pick Mastery | Can Opener | Engine | ignores up to 3 AC of armor or hide |
| War Pick Mastery | Hammer Back | Engine | bludgeoning damage on request |
| War Pick Mastery | Blunt and Tear | Engine | +2d6 on the next piercing hit after a bludgeoning one on the same creature that turn, and the other way round |
| Warhammer Mastery | Cracking Open | Engine | a damaging hit takes 4 off an AC of 15 or more; spends a use when declared |
| Warhammer Mastery | Putting Your Weight Behind it | Engine | +1 damage per 100 lbs of body weight or the Constitution modifier, whichever is higher |
| Warhammer Mastery | Breach and Clear | Engine | advantage on a check to break something open with the hammer |
| Whip Mastery | Continues Cracking | Engine | a free attack with another Light weapon in hand after each whip attack |
| Whip Mastery | Wrist Exercise | Engine | Light, and Topple as well as Slow, always usable |
| Whip Mastery | Powerful and Thunderous | Engine | thunder or force damage on request |
| Anvil of Thunder Style | Combined Assault | Engine | battleaxes and warhammers are Light with Nick, every mastery always usable |
| Anvil of Thunder Style | Shock and Awe | Engine | hurt by both weapons in one turn: no reactions, no bonus actions, half speed until the end of its next turn |
| Anvil of Thunder Style | The Thunder | Engine | replaces one attack: every enemy within 5 feet (and any companion named in Targets=) saves on CON, 3d6 thunder and deafened, or half |
| Bear Fang Style | Arm Strength | Engine | battleaxes are Light |
| Bear Fang Style | Close In | Engine | a damaging hit with an axe in one hand and a dagger in the other grapples the target, no free hand needed |
| Bear Fang Style | Closing Jaws | Engine | against that target: advantage, and +2 damage for each of the wielder's turns begun holding it |
| Blowgun and Scimitar Style | Blasting Mask | Engine | a carried blowgun is fired from the mouth, with no close-quarters penalty |
| Blowgun and Scimitar Style | Slashing and Piercing | Engine | one free blowgun shot for every two scimitar attacks in a turn |
| Blowgun and Scimitar Style | Battle Lungs | Engine + DM | +5 speed |
| Greatclub and Dart Style | Batter Up | Engine | carried darts thrown with a greatclub in hand: double range, +1d8 |
| Greatclub and Dart Style | Hammering The Nails | Engine | +1 piercing on greatclub hits for each dart in the target; an enemy that spends its action pulling them out resets it |
| Greatclub and Dart Style | Piercing Club | Engine | darts loaded in the club (up to the proficiency bonus, an action to reload) give +1d4 piercing; one can be left in the target |
| Hammer and Piton Style | Piton Precision | Engine | pitons are daggers, dagger masteries always usable, warhammers are Light |
| Hammer and Piton Style | Secure Hold | Engine + DM | counts the pitons fixed in a creature |
| Hammer and Piton Style | Recover Pitons | Engine | replaces one attack: each piton in a creature deals 1d6 + Strength modifier force damage and comes back |
| Hammer's Edge Style | Hammering Approach | Engine | longswords and warhammers are Light with Nick, every mastery always usable |
| Hammer's Edge Style | Hammer and Anvil | Engine | hurt by both weapons in one turn: prone |
| Hammer's Edge Style | Hammer the Blade | Engine | once a turn, both weapons' dice as slashing damage that ignores resistance |
| Hand Crossbow and Greatsword Style | Unexpected Punctuation | Engine | after an Attack action of greatsword attacks only, one free hand crossbow shot |
| Hand Crossbow and Greatsword Style | Rappelling Shot | Engine | the whole movement becomes 50 feet without opportunity attacks; after 30 feet of it the first greatsword attack deals +3d6 |
| Hand Crossbow and Greatsword Style | The Second One | Engine | after a hand crossbow attack, a free greatsword throw at the same target, at the crossbow's range |
| Maul and Greataxe Style | Strained Grip | Engine + DM | both weapons in hand at once (one in each hand slot); Weapon= picks which swings |
| Maul and Greataxe Style | Densely Packed Strikes | Engine | +2d6 with both in hand, bludgeoning or slashing |
| Maul and Greataxe Style | Brutal Impact | Engine | one roll and one damage against everything named in the 15-foot square; spends a use when declared |
| Morningstar and Wand Style | Magic/Martial Similarity | Engine + DM | morningstar proficiency; the best ability modifier with a wand in the other hand |
| Morningstar and Wand Style | Martial Wand | Engine | one free morningstar attack when a wand is activated with the action |
| Morningstar and Wand Style | Derived Essence | Engine | after wand damage, morningstar hits deal +1d8 of that type until the next short rest |
| Shielded Axe Style | Secure Shielding | Engine | a carried shield strapped on gives half its AC, rounded up, with an axe in that hand |
| Shielded Axe Style | Weighted Impact | Engine | once a turn for each shield, its AC bonus is added to an axe hit |
| Shielded Axe Style | Balanced Axes | Engine | battleaxes and handaxes are Light with Nick, every mastery always usable |
| Spellrazor Style | Spark the Slicer | Engine | +proficiency bonus damage on dagger hits, of the type of the last damaging spell cast with a dagger in hand |
| Spellrazor Style | Slice and Spark | Engine | a touch cantrip in the same Attack action as a dagger attack |
| Spellrazor Style | Spark and Slice | Engine | a free dagger throw at a target of a damaging spell with range over 10 feet |
| Spinning Halberd Style | Blade,Spike,Hook,Butt | Engine | damage type chosen |
| Spinning Halberd Style | Warding Reach | Engine | +2 AC until the start of the attacker's next turn |
| Spinning Halberd Style | Spinning Assailment | Engine | one more attack with the Attack action, 1d4 bludgeoning |
| Three Mountains Style | Nauseating Impacts | Engine | a bludgeoning hit forces a CON save or poisoned until the end of the attacker's next turn |
| Three Mountains Style | Mountain's Ward | Engine | reaction: a hit die is spent and its roll taken off the last damage |
| Three Mountains Style | Three Points | Engine | after three bludgeoning hits on one creature in a turn, a reaction deals proficiency bonus squared as necrotic, psychic or force |
| Trident and Net Style | Quick Net | Engine + DM | once a turn with a trident attack, the target saves on DEX or is restrained by the net |
| Trident and Net Style | Flop the Fish | Engine | +1d6 on any party attack against a creature the wielder has restrained; +2d6 instead with the wielder's trident |
| Trident and Net Style | Reinforced Restraining | Engine + DM | the net's save DC |
| Turtle Dart Style | Slow and Steady | Engine | after a shortsword attack in heavy armor with a shield: no opportunity attacks against them |
| Turtle Dart Style | Readied Defense | Engine | a creature entering reach provokes a shortsword attack, in heavy armor with a shield |
| Turtle Dart Style | Deadly Emplacement | Engine | speed 0 for the turn and a d10 shortsword; refused after more than 10 feet of movement |
| Weapon and Torch Style | Torch Training | Engine | a torch deals 1d6 fire, Light, Nick always usable |
| Weapon and Torch Style | Blinding Light | Engine | hurt by the torch and another weapon in one turn: blinded until the end of the attacker's next turn |
| Weapon and Torch Style | Heated Steel | Engine | +proficiency bonus fire damage on hits with a metal weapon while the torch is in the other hand |

## PDF ambiguities, and how each was read

| Where | Unclear | Read as |
|---|---|---|
| Light Hammer, Erect Fortification | The cover fraction does not survive text extraction | Three-quarters cover |
| Hammer and Piton, Recover Pitons | The sentence is cut off | Only the part that is there |
| Heavy Crossbow | The text says "Halberd" | Heavy crossbow |
| Pike, Pole Vaulting | Uses "per turn" | Proficiency bonus per turn, as written |
| Lance | Once per turn and also limited per long rest | Both limits |
| Greataxe | "on 1 lower" | Critical range widened by 1 |
| Blowgun, Trident, Net | Save DC from "any ability modifier" | The highest one |
| AC reductions | No duration | The rest of the fight, never below AC 1 |
| Scimitar (Whirling Dervish), Lance (Destructive Delivery) | "Ability score", not modifier | The full score, as written |
| Warhammer | +1 per 100 lb of body weight "or" the Constitution modifier | The higher of the two |
| Trident and Net, Flop the Fish | Whether +2d6 adds to +1d6 | It replaces it |
| Weapon and Torch, Heated Steel | "At the same time" | Any hit with the metal weapon while the torch is in the other hand |
| Halberd | "Maximize one damage die" | One die counts as its maximum |
| Bear Fang, Close In | The grapple has no DC or save | It simply takes hold when the hit deals damage |
| "All creatures" bursts | Are allies hit? | Companions only when named in the action |

## Test results

Run on commit `6157b25c`, on throwaway databases. **Not a full `npm test`**: the brief leaves that to Zach.

- **180 test files that touch the changed code: all green.** 177 ran in parallel: 176 passed (18,935 assertions). The other, `story-starters`, hit the known Windows database crash, and the retry reused the same database and failed. It passed alone under `npm test` (144 of 144). The remaining 3 ran under `npm test`: `campaign-import` 125, `integration` 498, `session-end-world-tick` 38, no failures.
- **New suites:** `martial-feats-engine` 152, `martial-feats-features` 169, `martial-feats-playable` 296, no failures.
- **`vite build`:** succeeded.
- **Two existing tests were changed.** `integration` created a cleric with War Caster and no ability choice, which is now correctly refused; it now names one. `gray-out-client` copies part of the client and needed the new data file beside it.

| Acceptance criterion | Evidence |
|---|---|
| Data matches the PDF | `martial-feats-playable`, "Data: 53 general feats, every feature classified" |
| Level-4 fighter can take Longsword Mastery in the picker | Same suite, "The picker on the page" and "Level-up route" |
| Refused without prerequisites | Same suite, "Level-up route" and "Update and create routes". Exception: campaign import |
| The three named feats change outcomes | `martial-feats-engine`, one group for each feat |
| All 53 classified | Tables above |
| Touched suites green | Counts above |

**Not tested:** no live model was run, so how reliably the real DM marks a declared feature is unknown. If it forgets the mark, the feature does not happen. The wording for the DM-only features was not judged in play either.

## Cost and usage

Not measurable from inside the session.

## Not done / still open

1. **Campaign import does not check feats.** `server/services/campaignImportService.js` restores a character's feats as the file has them. An edited file could carry a feat the character does not qualify for. Left alone because the brief names two routes, and refusing on import could block restoring an older, legitimate save.
2. **Companions cannot take feats**, as above.
3. **The 18 gaps** above.
4. **Live play check** with the real DM.

## Balance flags for Zach

Nothing was changed; these are the PDF's numbers.

- **Greatclub Mastery:** +1d8 damage, +1 AC and three masteries on a simple weapon.
- **Maul and Greataxe Style:** two heavy weapons at once, with +2d6.
- **Greataxe Mastery:** can add the full proficiency bonus to AC.
- **Pike Mastery:** Pole Vaulting refills every turn, so it is nearly free movement.
- **Scimitar and Lance Mastery:** deal a whole ability score (such as 18) as damage, not the modifier (4). Scimitar's hits every other enemy in reach.
- **Rapier Mastery:** the second rapier attack of a turn deals its damage twice.
- **AC reductions** stack through a fight, so a tough enemy can be worn down to very easy to hit.
- **Heavy weapons with Light and Nick** give extra attacks without a bonus action.
- **Several masteries on one hit** are common with these feats.
- **No weapon training is needed** for the 37 weapon feats. The engine also adds proficiency to every weapon attack, trained or not; that was so before this job.

## Decisions made (for veto)

| Decision | To reverse |
|---|---|
| Ability increase not capped at 20, by the standing ruling | Small: one check |
| Every feat, not only these 53, is judged for armor, weapon and spellcasting training | Small: one function |
| Character creation is checked too, though the brief named only two routes | Small: remove one call |
| Feats already on a character are never re-judged | Small |
| Full Force, Ball on a Stick, Pulverize, Cracking Open and Brutal Impact spend a use when declared, even on a miss; Paralytic Agent and Destructive Delivery only on a hit | Small: per feature |
| Movement requirements are strict only when the fight has areas set | Small |
| Quick Draw is free, once per fight, in round 1 | Small |
| Flail's Obtuse Angle ignores 2 AC, or the whole bonus of a reaction such as Shield when that is more | Small |
| War Pick and Heavy Crossbow ignore only the armor part of AC, not Dexterity | Small |
| The Thunder: one 3d6 roll for all targets; save DC 8 + proficiency + Strength; deafened until the end of the attacker's next turn | Small |
| Damage reduced after the fact is given back as hit points once the player rolls | Medium: needs a pause before damage lands |
| All of stage 3 sits behind one switch, `FF_HOMEBREW_MARTIAL_FEAT_ENGINE` (on) | None: set it to false and the feats are DM text again |

## Needs Zach's decision

1. **The gate:** run `npm test` on the PC.
2. **Should importing a campaign file refuse a feat the character does not qualify for?** Today it accepts whatever the file holds. Refusing closes the last way in, but an old save with such a feat would then lose it or fail to load. Checked by reading the import code, not by a test.
3. **Do any of the balance flags need a house rule?** They are in play exactly as the PDF has them.

## Verification evidence

- **Commit:** `6157b25c03b07560d2d21e4faf7a4dfe58e91ba6` (all code, tests and the brief). This report is in the commit after it.
- **Branch:** `phase-4-hybrid-combat`
- **PC path:** `D:\DnD Meta Game\dnd-meta-game`
- **Migrations:** none.

### Steps on :5173

These follow the tested page behavior; I did not click through them in a live browser.

1. Run `npm run dev` and open `http://localhost:5173`.
2. Open a level-3 fighter who is ready to level up, choose Level Up, then Fighter.
3. Under "Ability Score Improvement or Feat", choose the feat option and pick **Longsword Mastery**. Its text includes "Hand and a Half". Choose Strength or Dexterity if asked, and finish.
4. Equip a longsword and a shield (with both hands free it is 1d12) and open the character sheet. **Features** lists the feat; **Equipment** shows the 1d10 damage with Finesse and Vex.
5. In a session, open the quick reference: it shows the same damage and the feat.
6. Do the same with a level-3 wizard: **Anvil of Thunder Style** cannot be chosen.
7. In a fight, attack with the longsword and hit: the roll panel asks for a d10.

### Files changed

SHA-256 is of the file on the PC, identical to the committed file.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 69,661 | `fb98e675aa4571795a0b41b6f3053687b31f352a749f6545a97667f9c52e08ff` |
| `client/package-lock.json` | edited | 57,499 | `aa087912292e4ca23d90a47c4cbbdb8263da7a849f1d2e848c3fbb90a5888737` |
| `client/package.json` | edited | 427 | `e40fa6527747792d8c8ea925f2f2a88f4fb568d4bfa2d2c671b5da8366a9dd82` |
| `client/src/components/CharacterSheet.jsx` | edited | 278,626 | `088268991f2c69b292c9b93722f82fa3615b36fa2609d3d042bf81df0d9ff4f7` |
| `client/src/components/HeldFeats.jsx` | new | 1,755 | `a710f99be42a721b6ba24b90301cdf675cc309d90b1d42b62dd063964daabc1b` |
| `client/src/components/LevelUpPage.jsx` | edited | 96,277 | `6047b4f8519620196e4a1da8cfc3dd21711e523e69612f3af5242db873b4db38` |
| `client/src/components/QuickReferencePanel.jsx` | edited | 48,117 | `b213556bbfd8cd73173faf719d1dad7e8be91ac5d7903140b2d330eb57322819` |
| `client/src/components/featPickHelpers.js` | edited | 4,294 | `28f4ebade43ba2ea036ba009ac201459a76a989b60cd53563c5d218dadb138d8` |
| `client/src/data/featCatalog.js` | new | 1,891 | `9595198a9dc3cbaa0a0ec120fca6c30e57bb1020515985b1ced12b469204c9c9` |
| `client/src/data/featPrerequisites.js` | new | 1,561 | `97c7d4973edc5b22767bae2f094624e5ec6d6f390cca0fb9284663b128684a0a` |
| `client/vite.config.js` | edited | 995 | `39a9ead84147a1c88c5f1c79449f5e020ed7b4470ecea78007b79f4ce47b6be5` |
| `docs/pm/manual-playable/BRIEF.md` | new | 3,738 | `3b12bc6f5e1fbbafab2f73f069d1fcd3aaa2cd7c80d2f2b400ca5ff757271e37` |
| `package-lock.json` | edited | 124,787 | `7d83efc8f9fba90f267dee8a241e455609015b1661f6158cb8e6be03e07d62a5` |
| `package.json` | edited | 1,912 | `2a5f9b7c79ae7a9f861ce2731981bd52e92963529b5a5718fbbf47611c4d8874` |
| `server/config/featureFlags.js` | edited | 6,629 | `1b20b9e038725eeefb67df0fbbd64fb4cdb242472653eb5db4a95419f8a2a34e` |
| `server/data/featCatalog.js` | edited | 5,996 | `243adb9941eaa388fd23aced20fdb2d57944159a016f331fbd59a1707c592baa` |
| `server/data/featRegistry.js` | edited | 26,210 | `c09d62796701c2c43513c964f93f239cb058b9c20fa62715e423c613808e60a1` |
| `server/data/homebrew-manual-of-martial-mastery.json` | edited | 54,343 | `08ece0dad3ed0047aa70a4f014333d05846277c7e768d6ada30f64fa0baabe50` |
| `server/data/martialFeatMechanics.js` | new | 32,500 | `bea3fa2fb0a83f116217e1277257b6c1c2b4af85907050e04fa7a8e46d0352f3` |
| `server/routes/character.js` | edited | 469,693 | `6f34c98496963612b85be06a5fc800ed4ab69319fe99831c1f23d4deabdb7567` |
| `server/routes/dmSession.js` | edited | 301,114 | `a07bd9876ff0a34bec2cc6ed70d579011a1c544f8f330f83330f63cf44021ab8` |
| `server/services/combatLoopService.js` | edited | 28,538 | `88a9ffc27f74ef86ab482bd7f883d2902b4db86555ea76c5d8ea192fa159550b` |
| `server/services/combatMarkerService.js` | edited | 120,322 | `eae9a8b3a0d3f72c72266469a3871f2f9c25985c6a441177caeffe0bbd02bbb1` |
| `server/services/combatStatsService.js` | edited | 26,540 | `6964469844bbd89fe5e245cb0a6b282e8651dd473dadc93a047b9fd84962be65` |
| `server/services/combatTurnService.js` | edited | 14,341 | `ef7989aeea06a05197565155afd2c865bcf11cd52e75d4bcf58cff1443278fb5` |
| `server/services/damageTableService.js` | edited | 13,354 | `1e5951d94c4114026937b4a22a3f06cca732807324eac77cc781208a24acd2f7` |
| `server/services/dmPromptBuilder.js` | edited | 208,704 | `5fba97d316285468a804ef69d8c40ab309584e9861acf8e7884a08398fca761c` |
| `server/services/enemyCombatService.js` | edited | 26,990 | `ca0eaf2d7e7541078e572d22f3232ab4085400b9147103ceee048fa3ccf764b0` |
| `server/services/featEligibilityService.js` | new | 7,965 | `51af6cc0c284b75f188e37dc12767d738f7f42fec30b404d8967ba3e082c9c1b` |
| `server/services/featMechanicsService.js` | edited | 45,427 | `126e5c8861d2ad08f8be682c209c44f03c3070c89068807f43895b0f492b3990` |
| `server/services/markerSchemas.js` | edited | 73,043 | `b113c9f98aa271e3f75dec388efb068dc01b91b659ad9f46c112194e23b0605b` |
| `server/services/martialFeatService.js` | new | 90,913 | `ae2fea3e55c190b146b44971ef4bd0d4a77b37a223b9a76b357ba81a21696c7c` |
| `server/services/movementService.js` | edited | 30,289 | `9f0a624756b0a459fcb79d8be4c603fa8248f4511c6dcaa9f927ee9494b8e9ca` |
| `server/services/partyAttackService.js` | edited | 145,818 | `5511981b48428743d6d7a3584c1746b54161d52c402bdefd7752bc611728f41e` |
| `server/services/playerReactionDiceService.js` | edited | 8,120 | `9ba023e29f0389f70017bdf50cfc9f8f0b31dd1661dfb722afa3e58448f189ae` |
| `server/services/restTimeService.js` | edited | 62,469 | `7a6386d737df77b9034208d3faf75a6022ed1f94ffee41cf60f83a29575809c4` |
| `server/services/spellCastService.js` | edited | 116,877 | `0351f5eb55ac6e66472f262c0b3f0412b1eb3f78923c43d2028e63fe8355e844` |
| `tests/gray-out-client.test.js` | edited | 34,230 | `a4eceeefa7954dadc32e027139f96b0a5ea20e184ac2d16037477867ba53786b` |
| `tests/helpers/martialFight.js` | new | 6,057 | `5cd2c25afc29e6427eb1d9d3e7be95a926785d6bbab5e9983956cee48035c666` |
| `tests/integration.test.js` | edited | 154,441 | `734211909c6d47b56157b01c00ef42f894b6c7e2174f5a8ecaf907dd0dc88bd9` |
| `tests/martial-feats-engine.test.js` | new | 16,768 | `9efedf5f2bf15c6a11230e42992649e75033d120ec6741a55e801d0ea9967a97` |
| `tests/martial-feats-features.test.js` | new | 23,559 | `0ca85ab11279a140dbef852f4b17b7b6679296b7029ff2413791d72db22d9b92` |
| `tests/martial-feats-playable.test.js` | new | 11,029 | `c3722b613af1f8ba7ce12171e567ef2195144eabd5f9c6506787ee94e3893744` |

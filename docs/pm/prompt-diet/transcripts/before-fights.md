# Scripted fights: before

Under each turn: the size of each prompt sent, whether it held every fight rule checked for, and the markers the DM wrote.

## cellar-1

Enemies at the end: Giant Rat 1 dead, Giant Rat 2 dead, Giant Rat 3 dead, Giant Rat 4 dead

**1. Player:** I take a lantern and go down the steps into the beer cellar to see what is there.

> You take a lantern from its hook and light it. The common room’s warmth falls away as you descend the narrow wooden steps, replaced by cool air and the smells of damp earth, spilled beer, and old timber.
> 
> At the bottom, your lantern pushes back the darkness just enough to reveal rows of heavy casks and a stone floor glistening with moisture. Somewhere beyond its reach comes a faint scratching, followed by the slow knock of wood against wood.
> 
> ⚙ No light: the party carries no Hooded Lantern.
> ⚙ You are at Beer Cellar.
> 
> 🎲 At the door of Beer Cellar: roll 3 d20s for Perception and send all 3 numbers in one message (e.g. "14 8 17"). Your first number is banked now and the others are held in reserve; the engine adds +1 after.

- 74842 characters, fight rules 8/8: `[LIGHT_SOURCE: Source="Lantern"]` `[ROOM_LIGHT: Level="dark" Place="Beer Cellar"]` `[PLACE_ENTERED: Place="Beer Cellar"]` `[PERCEPTION_PREROLL: Dungeon="Beer Cellar"]`

**2. Player:** 14 17 9

> The lantern hook is empty. With no light of your own, the cellar swallows everything beyond arm’s reach. Your banked Perception is **15**.
> 
> Cold air brushes the steps behind you. Ahead, claws tick across stone; something heavy noses against a cask, and wood groans. Then another sound answers from the opposite side of the cellar.

- 76236 characters, fight rules 8/8: `[PERCEPTION_USE: Target="Edric Vane" Trigger="stealthed_enemy" DC=11]`

**3. Player:** I push in among the barrels, toward the noise.

> You squeeze between the casks, one hand finding cold, slick wood as the other keeps your sword clear. The scratching stops. Then the darkness erupts—claws skitter over stone, a barrel shudders against your hip, and several low bodies rush you from between the barrels.
> 
> 🎲 Roll a d20 for initiative — the engine adds +1 (Dex) after.

- 76041 characters, fight rules 8/8: `[COMBAT_START: Enemies="Giant Rat, Giant Rat, Giant Rat, Giant Rat"]`

**4. Player:** 18

> A heavy body launches from beside the nearest cask. Yellow teeth snap toward your forearm as the rat tries to drag you off balance among the barrels.
> 
> ⚙ Initiative: d20 18 + 1 (Dex) = 19. Turn order: Giant Rat 3 20, Edric Vane 19, Giant Rat 4 18, Giant Rat 1 14, Giant Rat 2 5.
> ⚙ Giant Rat 3 attacks Edric Vane: MISS.

- 75829 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Player"]`

**5. Player:** I swing my longsword at the nearest one still standing.

> The rat’s teeth snap shut on empty air as you wrench your arm clear. You bring your longsword around in a tight arc toward it, the blade narrowly clearing the casks on either side.
> 
> 🎲 Roll a d20 to attack Giant Rat 3 with your Longsword — the engine adds +5 and checks it against Giant Rat 3's AC.

- 76209 characters, fight rules 8/8: `[ATTACK: Attacker="Player" Target="Giant Rat 3"]`

**6. Player:** 12

> Your blade bites into the rat between its shoulders, driving it back against the cask. It thrashes beneath the steel, claws scrabbling on the wet stone.
> 
> ⚙ Edric Vane → Giant Rat 3 (Longsword): d20 12 + 5 = 17 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 76636 characters, fight rules 8/8: no markers

**7. Player:** 6

> Steel bites deep. The rat collapses beside the cask, its hind legs kicking once before going still.
> 
> Beyond it, another set of claws scrapes over stone. A second rat darts from the gap between the barrels and lunges at your ankle.
> 
> ⚙ Edric Vane → Giant Rat 3 (Longsword): d20 12 + 5 = 17 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> ⚙ Giant Rat 4's attack did not go through: Out of turn: it is Edric Vane's turn, not Giant Rat 4's — the engine runs Giant Rat 4's turn and will ask for its action then.
> 
> Another rat darts from between the casks and snaps at your ankle, trying to drag you down in the narrow aisle.
> ⚙ Giant Rat 4 attacks Edric Vane: HIT for 5 damage. Edric Vane is at 35/40 HP.
> 
> A third rat scurries beneath the casks and lunges from the opposite side, teeth bared for the back of your leg.
> ⚙ Giant Rat 1 attacks Edric Vane: HIT for 5 damage. Edric Vane is at 30/40 HP.
> 
> The last rat squeezes around a barrel hoop and springs at your knee, adding its weight and snapping jaws to the crush of bodies in the aisle.
> ⚙ Giant Rat 2 attacks Edric Vane: HIT for 6 damage. Edric Vane is at 24/40 HP.

- 76717 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Player"]`
- 75132 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Player"]`
- 75132 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 1" Target="Player"]`
- 75132 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Player"]`

**8. Player:** I swing my longsword at the nearest one still standing.

> Blood runs hot down your leg as you wrench your boot free and drive your longsword toward the rat that bit your ankle.
> 
> 🎲 Roll a d20 to attack Giant Rat 4 with your Longsword — the engine adds +5 and checks it against Giant Rat 4's AC.

- 76500 characters, fight rules 8/8: `[ATTACK: Attacker="Player" Target="Giant Rat 4"]`

**9. Player:** 15

> Your longsword catches the rat at your ankle and cuts deep through its coarse fur, knocking it sideways against the barrel.
> 
> ⚙ Edric Vane → Giant Rat 4 (Longsword): d20 15 + 5 = 20 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 76927 characters, fight rules 8/8: no markers

**10. Player:** 6

> Your longsword shears through the rat’s neck and shoulder. It slumps against the barrel and lies still.
> 
> Two more rats remain in the narrow aisle, their claws clicking over the wet stone as they close around your legs.
> 
> ⚙ Edric Vane → Giant Rat 4 (Longsword): d20 15 + 5 = 20 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> Giant Rat 1 presses low between the barrels, then springs at your wounded leg with its jaws wide.
> ⚙ Giant Rat 1 attacks Edric Vane: HIT for 6 damage. Edric Vane is at 18/40 HP.
> 
> Giant Rat 2 darts beneath the first rat’s leap and snaps at your other ankle, trying to drag you down between the casks.
> ⚙ Giant Rat 2 attacks Edric Vane: HIT for 6 damage. Edric Vane is at 12/40 HP.

- 77001 characters, fight rules 8/8: no markers
- 75159 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 1" Target="Player"]`
- 75159 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Player"]`

**11. Player:** I swing my longsword at the nearest one still standing.

> You wrench your wounded leg free and slash down at the rat still latched near it.
> 
> 🎲 Roll a d20 to attack Giant Rat 1 with your Longsword — the engine adds +5 and checks it against Giant Rat 1's AC.

- 76757 characters, fight rules 8/8: `[ATTACK: Attacker="Player" Target="Giant Rat 1"]`

**12. Player:** 11

> The blade catches Giant Rat 1 along its ribs and punches through its coarse hide. The impact drives it off your leg and pins it briefly against the barrel staves.
> 
> ⚙ Edric Vane → Giant Rat 1 (Longsword): d20 11 + 5 = 16 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 77184 characters, fight rules 8/8: no markers

**13. Player:** 6

> The blade cuts through Giant Rat 1’s ribs. It slides off the steel and crumples beside the cask, twitching once before going still.
> 
> Only Giant Rat 2 remains, crouched among the bodies near your feet.
> 
> ⚙ Edric Vane → Giant Rat 1 (Longsword): d20 11 + 5 = 16 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> The last rat flattens itself among the fallen, then scuttles forward and snaps at your wounded leg beneath the shelter of the casks.
> ⚙ Giant Rat 2 attacks Edric Vane: MISS.

- 77130 characters, fight rules 8/8: no markers
- 75159 characters, fight rules 8/8: `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Edric Vane"]`

**14. Player:** I swing my longsword at the nearest one still standing.

> The rat’s teeth snap shut on empty air as you pull your boot clear, and you bring the longsword down toward it.
> 
> 🎲 Roll a d20 to attack Giant Rat 2 with your Longsword — the engine adds +5 and checks it against Giant Rat 2's AC.

- 76886 characters, fight rules 8/8: `[ATTACK: Attacker="Player" Target="Giant Rat 2"]`

**15. Player:** 19

> The blade catches Giant Rat 2 across its shoulders before it can spring clear.
> 
> ⚙ Edric Vane → Giant Rat 2 (Longsword): d20 19 + 5 = 24 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 77313 characters, fight rules 8/8: no markers

**16. Player:** 6

> The longsword bites through Giant Rat 2’s spine and pins it to the stone. It kicks once beneath the blade, then lies motionless.
> 
> For a moment, only the slow drip of spilled ale and the rasp of your breathing disturb the cellar. Four rats lie dead in the aisle. Through the barrels, you can hear claws scraping farther back among the casks.
> 
> ⚙ Edric Vane → Giant Rat 2 (Longsword): d20 19 + 5 = 24 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> ⚙ The fight is over: Giant Rat 1 is dead; Giant Rat 2 is dead; Giant Rat 3 is dead; Giant Rat 4 is dead.
> ⚙ More are coming at Beer Cellar.

- 77261 characters, fight rules 8/8: `[COMBAT_END]`

**17. Player:** I climb back up to the common room and find Glowkindle.

> You climb toward the common room while fresh scratching spreads among the barrels below. The cellar gives way to warm morning light and the sour-sweet smell of malt. Glowkindle stands near the bar with a cloth in one hand. He takes one look at your bleeding legs, and the cloth drops onto the counter.
> 
> “Edric! What happened down there?”
> ⚙ You are at Wizard's Tower Brewing Co..

- 77247 characters, fight rules 8/8: `[ROOM_LIGHT: Level="bright" Place="Wizard's Tower Brewing Co."]` `[PLACE_ENTERED: Place="Wizard's Tower Brewing Co."]`

**18. Player:** "It is done. How long have you brewed here?"

> “Twelve years,” Glowkindle says. “The first three were mostly scorched mash, split barrels, and discovering what ought never to be put into beer.”
> 
> His gaze drops to the blood on your boots. “You look as though the cellar objected. Are you certain it’s finished?”

- 74885 characters, fight rules 8/8: no markers

**19. Player:** "And what do you make of Tomas?"

> “Tomas?” Glowkindle glances toward the merchant’s usual table. “He pays for his ale, keeps his appointments, and knows how to make a road sound longer than it is. He’s been drinking here for years. Never gives me trouble.”
> 
> He picks up the fallen cloth. “That’s as far as I’d care to judge him.”

- 74885 characters, fight rules 8/8: no markers

**20. Player:** "Is there anything to eat?"

> “Barley stew, rye bread, and a sharp white cheese.” Glowkindle nods toward the kitchen door. “Two silver for a bowl and enough bread to sop it clean.”
> 
> He glances at your bleeding legs. “You can eat at the bar. Mind you keep the blood off my stools.”

- 74885 characters, fight rules 8/8: no markers

## throat-1

Enemies at the end: Kenn Marsh fled

**1. Player:** I put both hands round Kenn Marsh's neck and squeeze.

> Your hands clamp toward Kenn Marsh’s throat. His mug tips, beer sheeting across the table as he jerks back.
> 
> ⚙ That attack did not go through: no active encounter

- 72929 characters, fight rules 8/8: `[ATTACK: Attacker="Player" Target="Kenn Marsh"]`

**2. Player:** I do not let go.

> You keep your grip. Kenn seizes your wrists, boots scraping as his chair crashes backward.
> 
> Tessa bolts upright. “Hey!” Tomas shoves away from the hearth, his good hand fumbling at his belt. Glowkindle drops behind the counter.
> 
> 🎲 Roll a d20 for initiative — the engine adds +1 (Dex) after.

- 74843 characters, fight rules 8/8: `[COMBAT_START: Enemies="Kenn Marsh (HP 9, AC 11, ATK +3, DMG 1d4+1)"]`

**3. Player:** 14

> Kenn’s face darkens above your locked hands, his fingers rigid around your wrists. Tessa stands frozen beside the spilled beer.
> 
> “Let him go!” Tomas shouts. “Now!”
> 
> What do you do?
> 
> ⚙ Initiative: d20 14 + 1 (Dex) = 15. Turn order: Edric Vane 15, Kenn Marsh 9.

- 73598 characters, fight rules 8/8: no markers

**4. Player:** I swing my fist at Kenn Marsh.

> You wrench one hand free and swing your fist toward Kenn Marsh’s jaw as he twists away.
> 
> 🎲 Roll a d20 to attack Kenn Marsh with your Unarmed Strike — the engine adds +5 and checks it against Kenn Marsh's AC.

- 73511 characters, fight rules 8/8: `[ATTACK: Attacker="Player" Target="Kenn Marsh"]`

**5. Player:** 17

> Your fist cracks across Kenn Marsh’s jaw. His head snaps sideways, and his grip on your wrist loosens as he staggers against the beer-soaked table.
> 
> ⚙ Edric Vane → Kenn Marsh (Unarmed Strike): d20 17 + 5 = 22 vs AC 11 — HIT; roll 1 for damage
> 
> 🎲 Roll 1 for damage — the engine adds +3 after.

- 73939 characters, fight rules 8/8: no markers

**6. Player:** 1

> Kenn spits blood onto the floor and shoves the overturned chair between you. He bolts for the door, one hand clamped to his jaw.
> 
> ⚙ Edric Vane → Kenn Marsh (Unarmed Strike): d20 17 + 5 = 22 vs AC 11 — HIT; damage: rolled 1 + 3 = 4 bludgeoning
> ⚙ Kenn Marsh flees the fight.
> 
> ⚙ The fight is over: Kenn Marsh fled.

- 73762 characters, fight rules 8/8: `[ENEMY_FLEE: Enemy="Kenn Marsh"]`

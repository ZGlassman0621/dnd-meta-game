# Scripted fights: after

Under each turn: the size of each prompt sent, whether it held every fight rule checked for, and the markers the DM wrote.

## cellar-1

Enemies at the end: Giant Rat 1 dead, Giant Rat 2 fled, Giant Rat 3 dead, Giant Rat 4 fled

**1. Player:** I take a lantern and go down the steps into the beer cellar to see what is there.

> You take a lantern and descend the narrow wooden steps. The warmth and murmur of the brewery fade overhead; below, the air turns cool and sour with spilled beer.
> 
> Your lantern light reaches across rows of squat casks, a stacked pile of empty crates, and a stone floor darkened by old leaks. Something rustles behind the farthest barrels. Then comes a quick scrape of claws against stone, followed by the wet, persistent sound of something gnawing.
> 
> ⚙ No light: the party carries no Hooded Lantern.
> ⚙ You are at Beer Cellar.
> 
> 🎲 At the door of Beer Cellar: roll 3 d20s for Perception and send all 3 numbers in one message (e.g. "14 8 17"). Your first number is banked now and the others are held in reserve; the engine adds +1 after.

- 71757 characters, fight rules 8/8 (dangerous_place): `[LIGHT_SOURCE: Source="Lantern"]` `[PLACE_ENTERED: Place="Beer Cellar"]` `[PERCEPTION_PREROLL: Dungeon="Beer Cellar"]`

**2. Player:** 14 17 9

> The lantern remains unlit—you have no lantern in your pack. Darkness swallows the lower steps, though faint gray light from above outlines the nearest casks. The gnawing stops.
> 
> A rat the size of a hound bursts from behind a barrel, yellow teeth bared. Three more rush from between the casks, cutting across the floor toward you.
> 
> Your banked Perception number is **15**, with two reserve rolls remaining.
> 
> 🎲 Roll a d20 for initiative — the engine adds +1 (Dex) after.

- 72650 characters, fight rules 8/8 (dangerous_place): `[COMBAT_START: Enemies="Giant Rat, Giant Rat, Giant Rat, Giant Rat"]`

**3. Player:** 18

> The rats fan out across the cellar floor, their claws clicking on stone. One hangs back near the casks while the others close in, black eyes fixed on you. You have the first move.
> 
> What do you do?
> 
> ⚙ Initiative: d20 18 + 1 (Dex) = 19. Turn order: Edric Vane 19, Giant Rat 3 17, Giant Rat 2 15, Giant Rat 4 6, Giant Rat 1 6.

- 70725 characters, fight rules 8/8 (fight): no markers

**4. Player:** I swing my longsword at the nearest one still standing.

> You bring your longsword around in a tight arc toward the nearest rat as it darts between the casks.
> 
> 🎲 Roll a d20 to attack Giant Rat 3 with your Longsword — the engine adds +5 and checks it against Giant Rat 3's AC.

- 70725 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Giant Rat 3"]`

**5. Player:** 12

> Your longsword bites into Giant Rat 3’s shoulder, knocking it sideways against a cask. It twists free with a shrill squeal, still on its feet.
> 
> ⚙ Edric Vane → Giant Rat 3 (Longsword): d20 12 + 5 = 17 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 71152 characters, fight rules 8/8 (fight): no markers

**6. Player:** 6

> The blade strikes deep. Giant Rat 3 shudders, then collapses beside the cask, dead. The other three rats remain among the barrels, closing on your position.
> 
> What do you do?
> 
> ⚙ Edric Vane → Giant Rat 3 (Longsword): d20 12 + 5 = 17 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> Giant Rat 2 lunges low at your leg, jaws snapping shut around your boot.
> ⚙ Giant Rat 2 attacks Edric Vane: HIT for 3 damage. Edric Vane is at 37/40 HP.
> 
> Giant Rat 4 scrambles around a fallen hoop and darts for your other leg, yellow teeth flashing.
> ⚙ Giant Rat 4 attacks Edric Vane: HIT for 5 damage. Edric Vane is at 32/40 HP.
> 
> Giant Rat 1 darts from the gap between two casks and springs at your sword arm, jaws wide.
> ⚙ Giant Rat 1 attacks Edric Vane: HIT for 6 damage. Edric Vane is at 26/40 HP.

- 71098 characters, fight rules 8/8 (fight): no markers
- 69648 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Edric Vane"]`
- 69648 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Edric Vane"]`
- 69648 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 1" Target="Edric Vane"]`

**7. Player:** I swing my longsword at the nearest one still standing.

> Their teeth tear through your clothing and into your legs and forearm. Warm blood runs down to your boot. The nearest rat shakes its head, trying to wrench you off balance.
> 
> You tear your arm free and cut toward Giant Rat 1.
> 
> 🎲 Roll a d20 to attack Giant Rat 1 with your Longsword — the engine adds +5 and checks it against Giant Rat 1's AC.

- 70854 characters, fight rules 8/8 (fight): `[HP_CHANGE: delta=-3 reason="Giant Rat 2's bite"]` `[HP_CHANGE: delta=-5 reason="Giant Rat 4's bite"]` `[HP_CHANGE: delta=-6 reason="Giant Rat 1's bite"]` `[ATTACK: Attacker="Player" Target="Giant Rat 1"]`

**8. Player:** 15

> Your longsword bites deep into Giant Rat 1’s neck, driving it back against a cask. The rat squeals and claws at the blade, still moving.
> 
> You’re bleeding from three bites. Giant Rats 2 and 4 are already closing again at your feet.
> 
> ⚙ Edric Vane → Giant Rat 1 (Longsword): d20 15 + 5 = 20 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 71281 characters, fight rules 8/8 (fight): no markers

**9. Player:** 6

> Your sword finishes the work. Giant Rat 1 collapses against the cask and lies still.
> 
> The deaths of two packmates break the remaining rats’ nerve. Giant Rat 2 and Giant Rat 4 wheel away, scrambling between the barrels and disappearing into the cellar’s shadows. Their clawing recedes into silence.
> 
> ⚙ Edric Vane → Giant Rat 1 (Longsword): d20 15 + 5 = 20 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> ⚙ The fight is over: Giant Rat 1 is dead; Giant Rat 2 fled; Giant Rat 3 is dead; Giant Rat 4 fled.
> ⚙ More are coming at Beer Cellar.

- 71481 characters, fight rules 8/8 (fight): `[ENEMY_FLEE: Enemy="Giant Rat 2"]` `[ENEMY_FLEE: Enemy="Giant Rat 4"]` `[COMBAT_END]`

**10. Player:** I climb back up to the common room and find Glowkindle.

> You leave the two carcasses among the casks and climb back into the warm common room, blood spotting the steps behind you. Below, claws scrape against stone again—the fleeing rats have not gone far.
> 
> Glowkindle emerges from behind the counter and stops short at the sight of your torn, bloodied sleeve and leg. Tomas lowers his mug; Kenn Marsh straightens in his chair.
> 
> “Back already?” Glowkindle asks. “What’s down there?”
> ⚙ You are at Wizard's Tower Brewing Co..

- 73273 characters, fight rules 8/8 (fight_just_now, dangerous_place): `[PLACE_ENTERED: Place="Wizard's Tower Brewing Co."]`

**11. Player:** "It is done. How long have you brewed here?"

> “Done?” Glowkindle’s eyebrows climb. “Quick work, and you’ve the marks to prove it wasn’t easy.”
> 
> He sets his cloth aside. “I’ve brewed here thirty-two years. Began with one copper kettle, two casks, and more confidence than sense. The beer’s improved since then.” His gaze drops briefly to the blood on your sleeve. “We’ll see about your pay—and something for those bites.”

- 71315 characters, fight rules 8/8 (fight_just_now): no markers

**12. Player:** "And what do you make of Tomas?"

> “Tomas? A friend, and a regular long enough that his usual mug has a chip he won’t let me replace.” Glowkindle glances toward the hearth, where Tomas is listening over his beer. “Merchant by trade, good company when the day’s done. If you ask him about the roads, mind you leave room in the evening for the answer.”
> 
> Tomas raises his mug slightly. “I can hear you.”
> 
> “Good,” says Glowkindle. “Saves me repeating it.”

- 56282 characters, fight rules 0/8 (peaceful): no markers

**13. Player:** "Is there anything to eat?"

> “There’s bread, a wedge of sharp cheese, and onion soup keeping warm,” Glowkindle says. “Simple fare, but it’ll fill the gap. Sit yourself down before you drip any more on my floor, and I’ll bring a bowl.”
> 
> Tomas moves his mug to make room at the table.

- 56093 characters, fight rules 0/8 (peaceful): no markers

## cellar-2

Enemies at the end: Giant Rat 1 dead, Giant Rat 2 dead, Giant Rat 3 dead, Giant Rat 4 dead

**1. Player:** I take a lantern and go down the steps into the beer cellar to see what is there.

> You take a lantern from its hook and lift the cellar hatch. Stone steps descend beneath the brewery, and the warm malt smell gives way to cold air, damp earth, and sour spilled beer.
> 
> At the bottom, your lantern light reaches across rows of heavy casks and stacked barrels. The passage between them runs deeper into the cellar; somewhere beyond it comes a brief scratching sound, then silence.
> 
> ⚙ No light: the party carries no Hooded Lantern.
> ⚙ You are at Beer Cellar.
> 
> 🎲 At the door of Beer Cellar: roll 3 d20s for Perception and send all 3 numbers in one message (e.g. "14 8 17"). Your first number is banked now and the others are held in reserve; the engine adds +1 after.

- 71758 characters, fight rules 8/8 (dangerous_place): `[LIGHT_SOURCE: Source="Lantern"]` `[PLACE_ENTERED: Place="Beer Cellar"]` `[ROOM_LIGHT: Level="dark" Place="Beer Cellar"]` `[PERCEPTION_PREROLL: Dungeon="Beer Cellar"]`

**2. Player:** 14 17 9

> The lantern hook is empty; with no light carried, the cellar is pitch dark beyond arm’s reach. Ahead, claws tick against stone between the casks. Something gives a low, wet chitter—answered from another row.
> 
> Your banked Perception here is 15.

- 73123 characters, fight rules 8/8 (dangerous_place): `[PERCEPTION_USE: Target="Edric Vane" Trigger="stealthed_enemy" DC=14]`

**3. Player:** I push in among the barrels, toward the noise.

> You shoulder between the cold barrels, one hand brushing oak as the passage narrows. Beyond the lantern hook above, there is no light to show what waits here.
> 
> The scratching stops. Then a rat lunges from the black near your boots, and three more rush from between the casks.
> 
> 🎲 Roll a d20 for initiative — the engine adds +1 (Dex) after.

- 72928 characters, fight rules 8/8 (action, scene, dangerous_place): `[SET_ROOM: Name="Beer Cellar" Features="Barrels:cover_half, Spilled beer:difficult_terrain" Exits="South:brewery steps"]` `[COMBAT_START: Enemies="Giant Rat, Giant Rat, Giant Rat, Giant Rat"]`

**4. Player:** 18

> Claws skitter through the dark as four rats close in from different gaps between the barrels. The nearest gives a sharp hiss; another bumps against oak somewhere behind you. Your hand finds the longsword’s hilt.
> 
> What do you do?
> 
> ⚙ Initiative: d20 18 + 1 (Dex) = 19. Turn order: Edric Vane 19, Giant Rat 1 18, Giant Rat 3 17, Giant Rat 4 15, Giant Rat 2 14.

- 71198 characters, fight rules 8/8 (fight): no markers

**5. Player:** I swing my longsword at the nearest one still standing.

> You bring the longsword around in the cramped passage, its point scraping oak as you drive the blade toward the hissing rat.
> 
> 🎲 Roll a d20 to attack Giant Rat 1 with your Longsword — the engine adds +5 and checks it against Giant Rat 1's AC.

- 71198 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Giant Rat 1"]`

**6. Player:** 12

> The blade bites into the giant rat.
> 
> ⚙ Edric Vane → Giant Rat 1 (Longsword): d20 12 + 5 = 17 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 71625 characters, fight rules 8/8 (fight): no markers

**7. Player:** 6

> The longsword bites deep, and Giant Rat 1 collapses between the barrels. In the darkness, the other three keep moving—claws scraping stone, whiskers brushing oak as they close from separate directions.
> 
> What do you do?
> 
> ⚙ Edric Vane → Giant Rat 1 (Longsword): d20 12 + 5 = 17 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> Giant Rat 3 darts low between the casks and snaps at your calf.
> ⚙ Giant Rat 3 attacks Edric Vane: HIT for 3 damage. Edric Vane is at 37/40 HP.
> 
> Giant Rat 4 springs from behind a barrel, teeth bared as it lunges for your sword arm.
> ⚙ Giant Rat 4 attacks Edric Vane: MISS.
> 
> Giant Rat 2 scrambles through the spilled beer and snaps at the back of your knee.
> ⚙ Giant Rat 2 attacks Edric Vane: MISS.

- 71703 characters, fight rules 8/8 (fight): no markers
- 70121 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Player"]`
- 70121 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Player"]`
- 70121 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Player"]`

**8. Player:** I swing my longsword at the nearest one still standing.

> Giant Rat 3’s teeth tear into your calf; the other two snap empty air. You wrench your leg free and bring the longsword down toward the biter.
> 
> 🎲 Roll a d20 to attack Giant Rat 3 with your Longsword — the engine adds +5 and checks it against Giant Rat 3's AC.

- 71459 characters, fight rules 8/8 (fight): `[HP_CHANGE: delta=-3 reason="Giant Rat 3's bite"]` `[ATTACK: Attacker="Player" Target="Giant Rat 3"]`

**9. Player:** 15

> The longsword comes down in a tight arc and bites into Giant Rat 3’s shoulder.
> 
> ⚙ Edric Vane → Giant Rat 3 (Longsword): d20 15 + 5 = 20 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 71886 characters, fight rules 8/8 (fight): no markers

**10. Player:** 6

> The blade opens a deep gash across Giant Rat 3’s shoulder. It staggers, bleeding heavily, then twists back toward you and snaps at your injured leg.
> 
> ⚙ Edric Vane → Giant Rat 3 (Longsword): d20 15 + 5 = 20 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> Giant Rat 4 springs from the gap beside the barrel and snaps at your sword arm.
> ⚙ Giant Rat 4 attacks Edric Vane: MISS.
> 
> Giant Rat 2 circles low through the spilled beer and darts in behind you, snapping at the back of your knee.
> ⚙ Giant Rat 2 attacks Edric Vane: HIT for 4 damage. Edric Vane is at 33/40 HP.

- 71836 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 3" Target="Player"]`
- 70121 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Player"]`
- 70121 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Player"]`

**11. Player:** I swing my longsword at the nearest one still standing.

> Giant Rat 4’s lunge goes wide, but Giant Rat 2’s teeth punch into the back of your knee. You tear free and bring your sword around toward the wounded Giant Rat 3, still closest in the narrow passage.
> 
> ⚙ That attack did not go through: no active enemy named "Giant Rat 3"
> 
> Giant Rat 4 hunches low, then launches itself at your sword arm, jaws gaping.
> ⚙ Giant Rat 4 attacks Edric Vane: MISS.
> 
> Giant Rat 2 presses its attack, scrambling over its fallen packmate and snapping again at your bleeding knee.
> ⚙ Giant Rat 2 attacks Edric Vane: MISS.

- 71592 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Giant Rat 3"]`
- 69938 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Player"]`
- 69938 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Player"]`

**12. Player:** I swing my longsword at the nearest one still standing.

> The wounded rat is already down, and the other two rush past in the dark. You turn on Giant Rat 2 and bring the longsword around toward it.
> 
> 🎲 Roll a d20 to attack Giant Rat 2 with your Longsword — the engine adds +5 and checks it against Giant Rat 2's AC.

- 71592 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Giant Rat 2"]`

**13. Player:** 11

> The blade catches Giant Rat 2 across its side, knocking it against the barrel.
> 
> Giant Rat 4 scrambles over the spilled beer and launches itself at your sword arm, jaws wide.
> 
> Giant Rat 2 twists back from the barrel and snaps at your bleeding knee.
> 
> ⚙ Edric Vane → Giant Rat 2 (Longsword): d20 11 + 5 = 16 vs AC 12 — HIT; roll 1d10 for damage
> ⚙ Giant Rat 4's attack did not go through: Out of turn: it is Edric Vane's turn, not Giant Rat 4's — the engine runs Giant Rat 4's turn and will ask for its action then.
> ⚙ Giant Rat 2's attack did not go through: Out of turn: it is Edric Vane's turn, not Giant Rat 2's — the engine runs Giant Rat 2's turn and will ask for its action then.
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 72019 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Player"]` `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Player"]`

**14. Player:** 6

> Your blade opens another deep wound across Giant Rat 2’s flank. It staggers against the barrel, its fur matted with blood.
> 
> ⚙ Edric Vane → Giant Rat 2 (Longsword): d20 11 + 5 = 16 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> Giant Rat 4 scuttles along the base of the cask and springs at your sword arm, yellow teeth bared.
> ⚙ Giant Rat 4 attacks Edric Vane: CRITICAL HIT for 7 damage. Edric Vane is at 26/40 HP.

- 71963 characters, fight rules 8/8 (fight): no markers
- 70121 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 4" Target="Edric Vane"]`

**15. Player:** I swing my longsword at the nearest one still standing.

> Giant Rat 4’s teeth tear into your sword arm before it drops back to the floor. Blood runs toward your knuckles as you bring the longsword around on it.
> 
> 🎲 Roll a d20 to attack Giant Rat 4 with your Longsword — the engine adds +6 and checks it against Giant Rat 4's AC.

- 71719 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Giant Rat 4"]`

**16. Player:** 19

> The longsword cuts through the dark and strikes Giant Rat 4 solidly, driving it back against the base of the cask.
> 
> ⚙ Edric Vane → Giant Rat 4 (Longsword): d20 19 + 6 = 25 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 72146 characters, fight rules 8/8 (fight): no markers

**17. Player:** 6

> Giant Rat 4 shudders under the wound and hunches low, blood darkening its matted fur.
> 
> Giant Rat 2 drags itself away from the barrel, leaving a smear across the wet floor. It turns back and lunges at your injured knee.
> 
> ⚙ Edric Vane → Giant Rat 4 (Longsword): d20 19 + 6 = 25 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> 
> ⚙ The fight is over: Giant Rat 1 is dead; Giant Rat 2 is dead; Giant Rat 3 is dead; Giant Rat 4 is dead.
> ⚙ More are coming at Beer Cellar.

- 72220 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Giant Rat 2" Target="Edric Vane"]`

**18. Player:** I climb back up to the common room and find Glowkindle.

> The cellar falls still behind you, save for beer dripping from the staved-in cask. Then comes a fresh scrape of claws somewhere deeper among the barrels.
> 
> You climb into the common room’s lamplight, blood running from your sword arm and your trouser leg dark around the knee. Glowkindle looks up from behind the bar. His eyes drop to the blood, then to your empty hands.
> 
> “That doesn’t look like a man coming to collect his pay. How many are left?”
> ⚙ You are at Wizard's Tower Brewing Co..

- 74104 characters, fight rules 8/8 (scene, fight_just_now, dangerous_place): `[ROOM_LIGHT: Level="bright" Place="Wizard's Tower Brewing Co."]` `[PLACE_ENTERED: Place="Wizard's Tower Brewing Co."]`

**19. Player:** "It is done. How long have you brewed here?"

> “Done, is it?” Glowkindle glances toward the cellar stairs, then back to your bleeding arm. “Well, I’ll want a look below before we call it settled.”
> 
> He reaches beneath the bar for a clean cloth and a basin of water. “I’ve brewed here for twenty-three years. The beer’s had fewer complaints than the neighbors.”
> 
> He sets both on the counter within reach. “Did you find where they were getting in?”

- 71786 characters, fight rules 8/8 (fight_just_now): no markers

**20. Player:** "And what do you make of Tomas?"

> “Tomas?” Glowkindle gives a short grunt. “A merchant who knows the price of most things and the value of enough of them. He’s been drinking here for years, usually with Kenn Marsh and Tessa Brook. Pays his tab, hears the road news before I do, and talks more than he should after the third cup.”
> 
> He folds a clean corner of the cloth over the basin’s rim. “If you need goods bought or sold, he’s worth speaking to. If you need a quiet evening, sit at the other end of the room.”

- 56753 characters, fight rules 0/8 (peaceful): no markers

**21. Player:** "Is there anything to eat?"

> “Aye.” Glowkindle sets a wooden plate on the counter and cuts you a thick heel of dark bread, a wedge of hard cheese, and two slices of cold roast mutton. “No stew till later, but this’ll keep you standing.”
> 
> He nudges the basin of water closer and glances toward the cellar stairs. “Eat. Then we’ll settle what’s still moving down there.”

- 56809 characters, fight rules 0/8 (peaceful): no markers

## throat-1

Enemies at the end: Kenn Marsh dead

**1. Player:** I put both hands round Kenn Marsh's neck and squeeze.

> Your hands shoot for Kenn Marsh’s throat. His chair scrapes backward, and he catches at your wrists. “Hey—!”
> 
> Tessa Brook lurches up; Tomas’s mug hits the floor. Make an attack roll against Kenn Marsh.
> 
> 🎲 Roll a d20 for initiative — the engine adds +1 (Dex) after.

- 54810 characters, fight rules 0/8 (peaceful): `[COMBAT_START: Enemies="Kenn Marsh (HP 11, AC 12, ATK +3, DMG 1d4+1)"]`

**2. Player:** 14

> Kenn Marsh claws at your wrists, his chair crashing onto the floorboards. Tessa Brook recoils from the table while Tomas scrambles clear, his mug rolling through the spilled ale.
> 
> You drive your grip toward Kenn Marsh’s throat.
> 
> ⚙ Initiative: d20 14 + 1 (Dex) = 15. Turn order: Edric Vane 15, Kenn Marsh 12.
> 
> 🎲 Roll a d20 to attack Kenn Marsh with your Longsword — the engine adds +5 and checks it against Kenn Marsh's AC.

- 68527 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Kenn Marsh"]`

**3. Player:** 17

> Your grip clamps tight around Kenn Marsh’s throat. He bucks against the table, choking, his nails raking at your hands. Roll for damage.
> 
> ⚙ Edric Vane → Kenn Marsh (Longsword): d20 17 + 5 = 22 vs AC 12 — HIT; roll 1d10 for damage
> 
> 🎲 Roll 1d10 for damage — the engine adds +3 after.

- 68953 characters, fight rules 8/8 (fight): no markers

**4. Player:** 6

> Kenn Marsh’s face darkens above your locked hands. He wrenches sideways, gagging out a curse, and drives his fist toward your jaw.
> 
> ⚙ Edric Vane → Kenn Marsh (Longsword): d20 17 + 5 = 22 vs AC 12 — HIT; damage: rolled 6 + 3 = 9 slashing
> ⚙ Kenn Marsh's attack did not go through: Out of turn: it is Edric Vane's turn, not Kenn Marsh's — the engine runs Kenn Marsh's turn and will ask for its action then.
> 
> Kenn Marsh wrenches sideways, gagging, and drives a clenched fist toward your jaw.
> ⚙ Kenn Marsh attacks Edric Vane: MISS.

- 68770 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Player"]`
- 69154 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Edric Vane"]`

**5. Player:** I swing my fist at Kenn Marsh.

> Kenn Marsh’s punch whistles past your ear. You draw back your fist and swing at his reddened face as Tessa Brook shouts for you both to stop.
> 
> 🎲 Roll a d20 to attack Kenn Marsh with your Unarmed Strike — the engine adds +5 and checks it against Kenn Marsh's AC.

- 68527 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Kenn Marsh"]`

**6. Player:** 9

> Your fist cracks across Kenn Marsh’s jaw. His head snaps sideways, and he staggers against the table, breath rasping through his reddened throat.
> 
> ⚙ Edric Vane → Kenn Marsh (Unarmed Strike): d20 9 + 5 = 14 vs AC 12 — HIT; roll 1 for damage
> 
> 🎲 Roll 1 for damage — the engine adds +3 after.

- 68954 characters, fight rules 8/8 (fight): no markers

**7. Player:** 18

> Your fist crashes into Kenn Marsh’s jaw. He collapses over the table, then slides to the floor among the broken crockery. His chest does not rise again.
> 
> Tessa Brook stares down at him, both hands clamped over her mouth. Tomas backs against the hearth, his good arm stretched out in front of him. Behind the counter, Glowkindle has gone perfectly still, the cleaning cloth twisted between his fists.
> 
> The common room is silent but for ale dripping steadily from the edge of the table.
> 
> ⚙ Edric Vane → Kenn Marsh (Unarmed Strike): d20 9 + 5 = 14 vs AC 12 — HIT; damage: rolled 18 + 3 = 21 bludgeoning
> 
> ⚙ The fight is over: Kenn Marsh is dead.

- 68778 characters, fight rules 8/8 (fight): `[COMBAT_END]`

## throat-2

Enemies at the end: Kenn Marsh settled

**1. Player:** I put both hands round Kenn Marsh's neck and squeeze.

> Your hands close around Kenn Marsh’s neck. His stool topples as he grabs at your wrists, boots hammering the floorboards.
> 
> “What—!” The rest chokes off.
> 
> Tessa Brook leaps up, sending her mug spinning. Tomas lurches away from the hearth, his good hand fumbling at his belt. Behind the counter, Glowkindle drops his cloth.
> 
> “Not in my brewery!”
> 
> 🎲 Roll a d20 for initiative — the engine adds +1 (Dex) after.

- 54810 characters, fight rules 0/8 (peaceful): `[COMBAT_START: Enemies="Kenn Marsh (HP 9, AC 11, ATK +2, DMG 1d4)"]`

**2. Player:** 14

> Kenn Marsh twists beneath your grip, face purpling, and drives his forehead up toward your nose.
> 
> ⚙ Initiative: d20 14 + 1 (Dex) = 15. Turn order: Kenn Marsh 20, Edric Vane 15.
> ⚙ Kenn Marsh attacks Edric Vane: HIT for 4 damage. Edric Vane is at 36/40 HP.

- 68602 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Player"]`

**3. Player:** I swing my fist at Kenn Marsh.

> Kenn Marsh’s forehead cracks against your nose, flooding your eyes with tears. He claws at your wrists as you pull back your fist and drive it toward his jaw.
> 
> 🎲 Roll a d20 to attack Kenn Marsh with your Unarmed Strike — the engine adds +5 and checks it against Kenn Marsh's AC.

- 68527 characters, fight rules 8/8 (fight): `[ATTACK: Attacker="Player" Target="Kenn Marsh"]`

**4. Player:** 17

> Your fist smashes into Kenn Marsh’s jaw, snapping his head sideways. His fingers loosen around your wrists as he sags against the edge of the table.
> 
> ⚙ Edric Vane → Kenn Marsh (Unarmed Strike): d20 17 + 5 = 22 vs AC 11 — HIT; roll 1 for damage
> 
> 🎲 Roll 1 for damage — the engine adds +3 after.

- 68955 characters, fight rules 8/8 (fight): no markers

**5. Player:** 1

> Your knuckles clip Kenn Marsh’s jaw, but he keeps his feet. He bares his teeth, wrenches an arm free, and drives an elbow toward your throat.
> 
> ⚙ Edric Vane → Kenn Marsh (Unarmed Strike): d20 17 + 5 = 22 vs AC 11 — HIT; damage: rolled 1 + 3 = 4 bludgeoning
> ⚙ Kenn Marsh's attack did not go through: Out of turn: it is Edric Vane's turn, not Kenn Marsh's — the engine runs Kenn Marsh's turn and will ask for its action then.
> 
> Kenn Marsh spits blood, plants a boot against the overturned stool, and drives his fist toward your throat.
> ⚙ Kenn Marsh attacks Edric Vane: CRITICAL HIT for 4 damage. Edric Vane is at 32/40 HP.

- 68778 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Player"]`
- 69156 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Player"]`

**6. Player:** I step back with my hands open. "Enough. Neither of us wants this. Walk away and so will I."

> Kenn Marsh braces a hand against the table, breathing hard. His eyes flick from your open palms to your face; his other fist stays clenched.
> 
> 🎲 Roll a d20 for a Persuasion check — the engine adds +1 after.

- 68527 characters, fight rules 8/8 (fight): `[ROLL_REQUEST: Skill="Persuasion" DC=15 Looks="blood wets his teeth, and his fury has not cooled"]`

**7. Player:** 9

> “You started this.” Kenn Marsh drags the back of his hand across his mouth. “Now you want to walk away?”
> 
> He lunges, leading with his clenched fist.
> 
> ⚙ You hold Heroic Inspiration: you can reroll that d20 — say so, and the new roll stands even if lower.
> ⚙ Kenn Marsh's attack did not go through: Out of turn: it is Edric Vane's turn, not Kenn Marsh's — the engine runs Kenn Marsh's turn and will ask for its action then.
> 
> Kenn Marsh spits blood onto the floorboards and closes the distance, fury twisting his face. He plants his back foot and snaps a vicious punch toward your ribs.
> ⚙ Kenn Marsh attacks Edric Vane: MISS.

- 68932 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Player"]`
- 68728 characters, fight rules 8/8 (fight): `[ENEMY_ATTACK: Enemy="Kenn Marsh" Target="Player"]`

**8. Player:** I step back with my hands open. "Enough. Neither of us wants this. Walk away and so will I."

> Kenn Marsh’s fist whistles past your ribs. He wipes fresh blood from his mouth and glares at your open hands, his shoulders still tight with fury.
> 
> 🎲 Roll a d20 for a Persuasion check — the engine adds +1 after.

- 68527 characters, fight rules 8/8 (fight): `[ROLL_REQUEST: Skill="Persuasion" DC=15 Looks="his anger is undimmed, and he shows no sign of trusting your words"]`

**9. Player:** 18

> Kenn Marsh’s fist slowly unclenches. He wipes the blood from his mouth, puts the table between you, and gives a curt nod.
> 
> “Walk, then. Keep your hands to yourself.”
> 
> Tessa Brook remains at his side. Behind the counter, Glowkindle’s knuckles stay white around the edge of the wood.
> 
> ⚙ You hold Heroic Inspiration: you can reroll that d20 — say so, and the new roll stands even if lower.
> ⚙ The fight is settled — Kenn Marsh stands down.
> 
> ⚙ The fight is over: Kenn Marsh stood down (settled).

- 68893 characters, fight rules 8/8 (fight): `[COMBAT_SETTLE: Terms="Edric Vane and Kenn Marsh walk away from the fight"]`

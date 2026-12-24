# Reaction audit

Built by combat-systems-review, 2026-12-23. Source: every reaction named in the class, subclass, feat, ancestry, species, theme, spell and monster data. Rows that describe the same feature twice are counted once.

**The rule (Q29).** A reaction needs the engine to stop and ask when it takes a roll or a choice. Choosing to use it or pass is a choice.

## Counts

| | Reactions |
|---|---|
| Found, all sources | 213 |
| Open to a player or companion | 198 |
| Of those, need a choice or a roll | 198 (all of them: each can be passed on) |
| The engine stops and asks | 22 |
| The engine runs it once it is declared | 9 |
| Still told in words: the follow-up | 167 |
| Monsters' own | 15 (2 automatic) |

Three reactions belong to everybody and are not in the count: the opportunity attack (the player is asked, everybody else's is worked out), a readied action and a readied spell.

**Before this job** the engine asked about two reactions, Shield and Counterspell, plus the opportunity attack. Hellish Rebuke, Absorb Elements and Backlash worked only if the player thought to declare them. **This job** put every question a hit or a wound raises into one table (`server/services/hitReactionService.js`): 16 that answer a hit before damage, 5 that answer the harm after it. Shield's question now gives the attack's real total, and Counterspell starts with a free Arcana roll. A new row in that table is all a further reaction of either kind needs.

## By where it comes from

| Source | Found | Asked | When declared | In words |
|---|---|---|---|---|
| Class or subclass | 153 | 12 | 3 | 138 |
| Feat | 12 | 1 | 5 | 6 |
| Ancestry feat | 13 | 3 | 1 | 9 |
| Species | 2 | 1 | 0 | 1 |
| Theme | 8 | 0 | 0 | 8 |
| Spell | 10 | 5 | 0 | 5 |
| Monster | 15 | 0 | 0 | the DM's |

## What stays automatic, and why

- **Split** (Black Pudding): no choice in it: the pudding splits when it is cut.
- **Shriek** (Shrieker): no choice in it: light or movement sets it off.

The other monster reactions are choices, but the DM makes them for the monster, so no question goes to the player.

## The follow-up, by what sets it off

Sorted by the words of each feature, so a few sit in a neighbouring group.

| What sets it off | Left to build |
|---|---|
| An attack is made or hits | 57 |
| Somebody is hurt | 29 |
| A save, check or other d20 | 20 |
| Somebody drops or dies | 15 |
| Somebody moves or a turn ends | 14 |
| A spell is cast | 14 |
| Other | 10 |
| An attack misses | 8 |

The first two kinds of pause exist already (an attack hits, somebody is hurt), but only for the player as the target. Features that protect an ally, answer a save or a check, or answer movement need a pause of their own. That is the real size of the follow-up: about four new pauses, then one table row per feature.

Known limits of what is asked now: Defensive Duelist covers the one attack, not the rest of the round. Deflect Attacks' redirected blow, Glorious Defense's counter-attack and Shadowy Dodge's teleport are not built. Song of Defense is left out because the engine does not track a running Bladesong.

## Every reaction

| Reaction | Source | Set off by | Now |
|---|---|---|---|
| Advanced Orders | Class or subclass: Tactician's Presence | Other | Told in words (follow-up) |
| Amethyst Mark | Class or subclass | Somebody is hurt | Told in words (follow-up) |
| Amongst Death | Class or subclass | Somebody drops or dies | Told in words (follow-up) |
| Anthem of the Departed | Class or subclass | Somebody drops or dies | Told in words (follow-up) |
| Arcane Deflection | Class or subclass: War Magic | An attack is made or hits | Told in words (follow-up) |
| Arcane Larceny | Class or subclass: Magic Stealer | A spell is cast | Told in words (follow-up) |
| Arcanine Bite | Class or subclass: Dog & Hound | An attack is made or hits | Told in words (follow-up) |
| Armor of Hexes | Class or subclass: The Hexblade | An attack is made or hits | Told in words (follow-up) |
| Aura of the Guardian | Class or subclass: Oath of Redemption | Somebody is hurt | Told in words (follow-up) |
| Axiomatic Mark | Class or subclass: Lawbringer | Other | Told in words (follow-up) |
| Beguiling Twist | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Beloved's Passion | Class or subclass: Path of Adoration | Somebody drops or dies | Told in words (follow-up) |
| Bend Luck | Class or subclass: Wild Magic | An attack is made or hits | The engine runs it when declared |
| Betrayer's Escape | Class or subclass | Somebody moves or a turn ends | Told in words (follow-up) |
| Blade Flourish | Class or subclass: College of Swords | Other | Told in words (follow-up) |
| Bloodthirst | Class or subclass: Scion of the Three | Somebody is hurt | Told in words (follow-up) |
| Bloody Victory | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Body of the Astral Self | Class or subclass: Way of the Astral Self | An attack is made or hits | Told in words (follow-up) |
| Call Detente | Class or subclass: Diplomat | A save, check or other d20 | Told in words (follow-up) |
| Cauterizing Flames | Class or subclass: Circle of Wildfire | Somebody moves or a turn ends | Told in words (follow-up) |
| Celestial Clockwork Control | Class or subclass: The Sidereal Cabal | An attack is made or hits | Told in words (follow-up) |
| Channel Divinity: Arcane Pursuit | Class or subclass: Oath of the Spellguard | A spell is cast | Told in words (follow-up) |
| Channel Divinity: Rebuke the Violent | Class or subclass: Oath of Redemption | Somebody is hurt | Told in words (follow-up) |
| Channel Divinity: War God's Blessing | Class or subclass: War Domain | An attack is made or hits | Told in words (follow-up) |
| Chilling Retribution | Class or subclass: Winter Walker | An attack is made or hits | Told in words (follow-up) |
| Chronal Shift | Class or subclass: Chronurgy Magic | An attack is made or hits | Told in words (follow-up) |
| Combat Inspiration | Class or subclass: College of Valor | An attack is made or hits | Told in words (follow-up) |
| Convergent Future | Class or subclass: Chronurgy Magic | An attack is made or hits | Told in words (follow-up) |
| Cosmic Omen | Class or subclass: Circle of Stars | An attack is made or hits | Told in words (follow-up) |
| Countercharm | Class or subclass: Bard | A save, check or other d20 | Told in words (follow-up) |
| Cross Counter | Class or subclass: The Sweet Science | Somebody drops or dies | Told in words (follow-up) |
| Current's Pull | Class or subclass: Warrior of Waves | An attack is made or hits | Told in words (follow-up) |
| Cutting Words | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Dampen Elements | Class or subclass: Nature Domain | Other | Told in words (follow-up) |
| Deflect Attacks | Class or subclass: Monk | An attack is made or hits | The engine asks |
| Demoralization Dice | Class or subclass: Dreadlord's Presence | An attack is made or hits | Told in words (follow-up) |
| Diamond Defense | Class or subclass: Stone Singer | An attack is made or hits | The engine asks |
| Direct The Strike | Class or subclass: Tactician | An attack is made or hits | Told in words (follow-up) |
| Dreadful Terror | Class or subclass: Dreadlord's Presence | Other | Told in words (follow-up) |
| Earthen Rebuke | Class or subclass: Stone Domain | Somebody is hurt | Told in words (follow-up) |
| Efficient Casting | Class or subclass | A spell is cast | Told in words (follow-up) |
| Eldritch Reflection | Class or subclass | A spell is cast | Told in words (follow-up) |
| Elegant Exchange | Class or subclass: Dancer's Presence | Somebody is hurt | Told in words (follow-up) |
| Elemental Rebuke | Class or subclass: Oath of the Noble Genies | An attack is made or hits | Told in words (follow-up) |
| Emerald Mark | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Ethereal Watcher | Class or subclass | Other | Told in words (follow-up) |
| Eventide's Splendor | Class or subclass | Other | Told in words (follow-up) |
| Face of Fear | Class or subclass: The Knights Stygian | A save, check or other d20 | Told in words (follow-up) |
| False Body Jutsu | Class or subclass: The Shadow Court | Somebody moves or a turn ends | Told in words (follow-up) |
| Feral Trance | Class or subclass: Bloodwrath Guardian | Somebody moves or a turn ends | Told in words (follow-up) |
| Flash of Genius | Class or subclass: Artificer | A save, check or other d20 | The engine runs it when declared |
| Flash of Genius (Scholar) | Class or subclass: Scholar | A save, check or other d20 | The engine runs it when declared |
| Form of the Beast | Class or subclass: Path of the Beast | An attack is made or hits | Told in words (follow-up) |
| Fungal Infestation | Class or subclass: Circle of Spores | Somebody drops or dies | Told in words (follow-up) |
| Glorious Defense | Class or subclass | An attack misses | The engine asks |
| Guardian Coil | Class or subclass: The Fathomless | Somebody is hurt | Told in words (follow-up) |
| Guardian's Manifest | Class or subclass: Lorewarden | An attack is made or hits | Told in words (follow-up) |
| Halo of Spores | Class or subclass: Circle of Spores | Somebody moves or a turn ends | Told in words (follow-up) |
| Hound's Best Friend | Class or subclass: Dog & Hound | Somebody is hurt | Told in words (follow-up) |
| Illusory Self | Class or subclass | An attack misses | The engine asks |
| Imperative Order | Class or subclass: Noble's Presence | An attack is made or hits | Told in words (follow-up) |
| Infectious Inspiration | Class or subclass: College of Eloquence | An attack is made or hits | Told in words (follow-up) |
| Inscrutable Mind | Class or subclass: Tactician's Presence | A save, check or other d20 | Told in words (follow-up) |
| Inspiring Movement | Class or subclass | Somebody moves or a turn ends | Told in words (follow-up) |
| Instinctive Charm | Class or subclass: School of Enchantment | An attack is made or hits | Told in words (follow-up) |
| Jade Seal | Class or subclass | A spell is cast | Told in words (follow-up) |
| Last Whisper | Class or subclass: Virtuoso | Somebody drops or dies | Told in words (follow-up) |
| Living Legend | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Magic-User's Nemesis | Class or subclass: Monster Slayer | A spell is cast | Told in words (follow-up) |
| Manic Utterings | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Manifest Echo | Class or subclass: Echo Knight | An attack is made or hits | Told in words (follow-up) |
| Mantle of Inspiration | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Mantle of Whispers | Class or subclass | Somebody drops or dies | Told in words (follow-up) |
| Master of the Hearth | Class or subclass: Hedge Mage | Somebody is hurt | Told in words (follow-up) |
| Mean Old Cuss | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Meat Shield | Class or subclass | An attack misses | Told in words (follow-up) |
| Mirror Warrior | Class or subclass: College of Mirrors | An attack misses | Told in words (follow-up) |
| Misdirection | Class or subclass: Mastermind | An attack is made or hits | Told in words (follow-up) |
| Misty Escape | Class or subclass | A spell is cast | Told in words (follow-up) |
| Noble Scion | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Obsidian Seal | Class or subclass | Somebody is hurt | Told in words (follow-up) |
| One with the Word | Class or subclass: Order of Scribes | Somebody is hurt | Told in words (follow-up) |
| Opportunist | Class or subclass: Way of Shadow | An attack is made or hits | Told in words (follow-up) |
| Out of Phase | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Partners through Prejudice | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Perfect Reflection | Class or subclass: College of Mirrors | An attack is made or hits | Told in words (follow-up) |
| Perfected Armor | Class or subclass: Armorer | Somebody moves or a turn ends | Told in words (follow-up) |
| Perfected Bond | Class or subclass: Drakewarden | Somebody is hurt | Told in words (follow-up) |
| Primal Companion | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Projected Ward | Class or subclass: Abjurer | Somebody is hurt | Told in words (follow-up) |
| Protective Bond | Class or subclass: Peace Domain | Somebody is hurt | Told in words (follow-up) |
| Protective Field | Class or subclass: Psi Warrior | Somebody is hurt | The engine asks |
| Raging Storm | Class or subclass: Path of the Storm Herald | An attack is made or hits | Told in words (follow-up) |
| Rallying Surge | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Reactive Strike | Class or subclass | Somebody moves or a turn ends | Told in words (follow-up) |
| Restore Balance | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Retaliation | Class or subclass: Path of the Berserker | Somebody is hurt | The engine asks |
| Riposte | Class or subclass | An attack misses | Told in words (follow-up) |
| Romance | Class or subclass: Keeper | Somebody drops or dies | Told in words (follow-up) |
| Runic Shield | Class or subclass: Rune Knight | An attack is made or hits | Told in words (follow-up) |
| Scales Ascending | Class or subclass: The Ancient Dragon | An attack is made or hits | Told in words (follow-up) |
| Seal Fate | Class or subclass: The Sidereal Cabal | A save, check or other d20 | Told in words (follow-up) |
| Selenite Seal | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Self-Importance | Class or subclass | Somebody moves or a turn ends | Told in words (follow-up) |
| Sentinel at Death's Door | Class or subclass: Grave Domain | Somebody is hurt | Told in words (follow-up) |
| Servant of the Desert | Class or subclass: Circle of Sand | An attack is made or hits | Told in words (follow-up) |
| Shadow Martyr | Class or subclass: Echo Knight | An attack is made or hits | Told in words (follow-up) |
| Shadowy Dodge | Class or subclass | An attack misses | The engine asks |
| Shared Resilience | Class or subclass: Banneret | A save, check or other d20 | Told in words (follow-up) |
| Shroud of Nature | Class or subclass: Packleader's Presence | A spell is cast | Told in words (follow-up) |
| Sigil of Might | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Skirmisher | Class or subclass: Scout | Somebody moves or a turn ends | Told in words (follow-up) |
| Slayer's Counter | Class or subclass: Monster Slayer | An attack is made or hits | Told in words (follow-up) |
| Slayer's Instinct | Class or subclass: Monster Hunter | An attack is made or hits | Told in words (follow-up) |
| Slow Fall | Class or subclass: Monk | Somebody moves or a turn ends | Told in words (follow-up) |
| Smitten Form | Class or subclass: Path of Adoration | Somebody is hurt | Told in words (follow-up) |
| Song of Defense | Class or subclass: Bladesinger | Somebody is hurt | Told in words (follow-up) |
| Soul of Vengeance | Class or subclass: Oath of Vengeance | An attack misses | Told in words (follow-up) |
| Soulblood | Class or subclass: Soulblood Shaman | Somebody is hurt | Told in words (follow-up) |
| Spectral Defense | Class or subclass: Horizon Walker | Somebody is hurt | The engine asks |
| Spell Thief | Class or subclass: Arcane Trickster | A spell is cast | Told in words (follow-up) |
| Spirit of the Party | Class or subclass: Revelry Domain | A save, check or other d20 | Told in words (follow-up) |
| Spirit Shield | Class or subclass: Path of the Ancestral Guardian | Somebody is hurt | Told in words (follow-up) |
| Spirit Totem | Class or subclass | Other | Told in words (follow-up) |
| Spread the Revel | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Steel Defender | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Stilled Summons | Class or subclass: Circle of the Unborn | An attack is made or hits | Told in words (follow-up) |
| Stone's Endurance | Class or subclass: Path of the Mountain | Somebody is hurt | Told in words (follow-up) |
| Storm's Fury | Class or subclass: Storm Sorcery | An attack is made or hits | Told in words (follow-up) |
| Strength Before Death | Class or subclass | Somebody drops or dies | Told in words (follow-up) |
| Student's Eye | Class or subclass | A spell is cast | Told in words (follow-up) |
| Sun Shield | Class or subclass: Way of the Sun Soul | An attack is made or hits | Told in words (follow-up) |
| Superior Hunter's Defense | Class or subclass: Hunter | Somebody is hurt | The engine asks |
| Swarming Dispersal | Class or subclass: Swarmkeeper | Somebody is hurt | Told in words (follow-up) |
| The Verse That Cannot Be Unwritten | Class or subclass: Versebinder | Somebody drops or dies | Told in words (follow-up) |
| Tipsy Sway | Class or subclass: Way of the Drunken Master | An attack misses | Told in words (follow-up) |
| Tokens of the Departed | Class or subclass: Phantom | Somebody drops or dies | Told in words (follow-up) |
| Total Balance | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Tourmaline Mark | Class or subclass | Somebody is hurt | Told in words (follow-up) |
| Twisting Fates | Class or subclass | A save, check or other d20 | Told in words (follow-up) |
| Uncanny Dodge | Class or subclass: Rogue | An attack is made or hits | The engine asks |
| Unstable Backlash | Class or subclass: Path of Wild Magic | Somebody is hurt | Told in words (follow-up) |
| Vigilant Rebuke | Class or subclass: Oath of the Watchers | A save, check or other d20 | Told in words (follow-up) |
| Violent Attraction | Class or subclass: Graviturgy Magic | An attack is made or hits | Told in words (follow-up) |
| Voice of Authority | Class or subclass | A spell is cast | Told in words (follow-up) |
| Vortex | Class or subclass | An attack is made or hits | Told in words (follow-up) |
| Warding Blades | Class or subclass | An attack misses | Told in words (follow-up) |
| Warding Flare | Class or subclass | An attack is made or hits | The engine asks |
| Warding Maneuver | Class or subclass | An attack is made or hits | The engine asks |
| Warrior's Beauty | Class or subclass: Path of Adoration | Somebody is hurt | Told in words (follow-up) |
| Water's Resilience | Class or subclass: Warrior of Waves | Somebody is hurt | Told in words (follow-up) |
| Witch's Bane | Class or subclass: Path of the Witch Hunter | A spell is cast | Told in words (follow-up) |
| Wrath of the Storm | Class or subclass: Tempest Domain | An attack is made or hits | Told in words (follow-up) |
| Boon of Energy Resistance | Feat | Somebody is hurt | Told in words (follow-up) |
| Defensive Duelist | Feat | An attack misses | The engine asks |
| Interception | Feat | Somebody is hurt | Told in words (follow-up) |
| Polearm Master | Feat | Somebody moves or a turn ends | Told in words (follow-up) |
| Protection | Feat | An attack is made or hits | Told in words (follow-up) |
| Shield Master | Feat | A save, check or other d20 | Told in words (follow-up) |
| Shield Mastery | Feat | Other | The engine runs it when declared |
| Three Mountains Style | Feat | Somebody is hurt | The engine runs it when declared |
| Trident and Net Style | Feat | An attack is made or hits | The engine runs it when declared |
| Trident Mastery | Feat | A save, check or other d20 | The engine runs it when declared |
| Turtle Dart Style | Feat | Somebody moves or a turn ends | The engine runs it when declared |
| War Caster | Feat | A spell is cast | Told in words (follow-up) |
| Adaptive Instinct | Ancestry feat: human | Somebody is hurt | Told in words (follow-up) |
| Breath Intensified | Ancestry feat: dragonborn | Somebody is hurt | The engine runs it when declared |
| Forge of Will | Ancestry feat: human | A save, check or other d20 | Told in words (follow-up) |
| Guardian's Mark | Ancestry feat: aasimar protector | Somebody is hurt | Told in words (follow-up) |
| Heavy Plating | Ancestry feat: warforged | Somebody is hurt | The engine asks |
| Illusionist's Misdirection | Ancestry feat: gnome | An attack is made or hits | The engine asks |
| Orc's Ferocity | Ancestry feat: half orc | An attack is made or hits | Told in words (follow-up) |
| Radiant Shield | Ancestry feat: aasimar protector | An attack is made or hits | Told in words (follow-up) |
| Retributive Strike | Ancestry feat: aasimar scourge | An attack is made or hits | Told in words (follow-up) |
| The Perfect Device | Ancestry feat: gnome | Other | Told in words (follow-up) |
| Thick Skin | Ancestry feat: half orc | Other | The engine asks |
| Unexpected Hero | Ancestry feat: halfling | Somebody drops or dies | Told in words (follow-up) |
| Unexpected Step | Ancestry feat: halfling | An attack misses | Told in words (follow-up) |
| Vengeful Assault | Species: Dragonborn | Somebody is hurt | The engine asks |
| Swiftstride | Species: Shifter | Somebody moves or a turn ends | Told in words (follow-up) |
| Battlefield Opportunist | Theme: Mercenary Veteran | An attack misses | Told in words (follow-up) |
| Coordinated Strike | Theme | An attack is made or hits | Told in words (follow-up) |
| Death's Veteran | Theme: Mercenary Veteran | Somebody drops or dies | Told in words (follow-up) |
| Living Library | Theme: Sage | A save, check or other d20 | Told in words (follow-up) |
| Mutual Defense | Theme | An attack is made or hits | Told in words (follow-up) |
| Opportunist Duo | Theme | An attack is made or hits | Told in words (follow-up) |
| Shoulder the Weight | Theme | Somebody drops or dies | Told in words (follow-up) |
| Survivor's Instincts | Theme: Urchin | An attack is made or hits | Told in words (follow-up) |
| Absorb Elements | Spell: level 1 | An attack is made or hits | The engine asks |
| Backlash | Spell: level 4 | Somebody is hurt | The engine asks |
| Counterspell | Spell: level 3 | A spell is cast | The engine asks |
| Feather Fall | Spell: level undefined | Somebody moves or a turn ends | Told in words (follow-up) |
| Gift Of Gab | Spell: level 2 | Other | Told in words (follow-up) |
| Hellish Rebuke | Spell: level undefined | A save, check or other d20 | The engine asks |
| Shield | Spell: level undefined | An attack is made or hits | The engine asks |
| Silvery Barbs | Spell: level 1 | An attack is made or hits | Told in words (follow-up) |
| Soul Cage | Spell: level 6 | Somebody drops or dies | Told in words (follow-up) |
| Temporal Shunt | Spell: level 5 | A spell is cast | Told in words (follow-up) |
| Deflect Missile | Monster: Stone Giant | Somebody drops or dies | The DM decides for the monster |
| Hellish Rebuke | Monster: Fiend Cultist | Somebody is hurt | The DM decides for the monster |
| Ink Cloud | Monster: Giant Octopus | Other | The DM decides for the monster |
| Limited Foresight | Monster: Cyclops Sentry | An attack is made or hits | The DM decides for the monster |
| Magical Backlash | Monster: Cockatrice Regent | Somebody is hurt | The DM decides for the monster |
| Parry | Monster: Hobgoblin Warlord | An attack misses | The DM decides for the monster |
| Parry and Riposte | Monster: Pirate Admiral | An attack misses | The DM decides for the monster |
| Protection | Monster: Shield Guardian | An attack is made or hits | The DM decides for the monster |
| Psionic Defense | Monster: Githzerai Zerth | A spell is cast | The DM decides for the monster |
| Redirect Attack | Monster: Goblin Boss | An attack is made or hits | The DM decides for the monster |
| Shriek | Monster: Shrieker | Other | Automatic |
| Spell Reflection | Monster: Spectator | An attack misses | The DM decides for the monster |
| Split | Monster: Black Pudding | Other | Automatic |
| Sticky Shield | Monster: Kuo-toa | An attack misses | The DM decides for the monster |
| Unnerving Gaze | Monster: Chain Devil | Somebody moves or a turn ends | The DM decides for the monster |

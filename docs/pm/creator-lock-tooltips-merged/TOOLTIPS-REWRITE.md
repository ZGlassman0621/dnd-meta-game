# Tooltip rewrite

Based on your list at v1.0.232 (commit `2d16dd1`). The app itself is unchanged. All 177 entries are below under their original IDs: 2 hide from players, 137 rewrite, 26 keep, 5 code unchanged, 7 remove.

How to read it:

- **Rewrite**: replace the old text with the new.
- **Keep** / **Code unchanged**: leave the code alone. Some pull new wording from an appendix.
- **Remove**: drop the tooltip. It only repeated what is on screen.
- **Hide from players**: a developer control.
- **Needs code**: more than a text swap.

## A · Roster (the first screen)

#### A-1 · “AI Behavior” button

`client/src/components/creator/HomeFlow.jsx:277` · **Hide from players**

Now:

> Phase 4a diagnostic surface — captured prompts, signals, prompt-shape accounting

Developer tool. No wording makes it part of the world. Remove the button from the player’s view.

#### A-2 · “Edit” button on a character card

`client/src/components/creator/HomeScreenV2.jsx:117` · **Rewrite**

Now:

> Edit in creator — definition only; level, XP, inventory, and gold are preserved

New:

> Reshape who this character is. Level, experience, belongings, and gold stay as they are.

## B1 · Creator, Stage 1 — Origin & Identity

#### B1-1 · “Species” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:428` · **Rewrite**

Now:

> Your people: the body, senses, and traits you were born with. Your species sets your starting traits, languages, and speed, and which ancestry feats you can choose.

New:

> Your people, and what you were born with. Your species sets your starting traits, languages, and speed, and which ancestry feats you may choose.

#### B1-2 · Each species chip

`client/src/components/creator-next/Stage1OriginIdentity.jsx:447` · **Rewrite**

Now:

```js
grayed ? grayedNote : (raceId === s.id ? undefined : s.description)
```

New:

```js
grayed ? 'You may meet their kind on your travels, but you cannot yet be one.' : (raceId === s.id ? undefined : s.description)
```

Descriptions: Appendix 1.

#### B1-3 · “Mixed Ancestry” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:459` · **Rewrite**

Now:

> Born of two peoples: choose two parent species and build your heritage from the traits of both. This replaces choosing a single species.

New:

> Born of two peoples: choose two parent species and draw your traits from both. This takes the place of a single species.

#### B1-4 · “Mixed Ancestry” chip

`client/src/components/creator-next/Stage1OriginIdentity.jsx:467` · **Rewrite**

Now:

```js
isHandoff ? 'Your species was fixed by the Prelude.' : undefined
```

New:

```js
isHandoff ? 'Your people were settled in your Prelude.' : undefined
```

#### B1-5 · Each trait in a parent’s trait list

`client/src/components/creator-next/Stage1OriginIdentity.jsx:538` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B1-6 · “Versatile origin feat (Mixed Ancestry trait)” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:610` · **Rewrite**

Now:

> This feat must be different from the one your theme gives you.

New:

> This must be a different feat from the one your theme gives you.

#### B1-7 · The chosen Versatile feat’s effect (Mixed Ancestry)

`client/src/components/creator-next/Stage1OriginIdentity.jsx:635` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B1-8 · Each trait in the chosen species’ list

`client/src/components/creator-next/Stage1OriginIdentity.jsx:662` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B1-9 · “Extra language” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:672` · **Rewrite**

Now:

> Your species lets you learn a language of your choice.

New:

> Your species grants you one more tongue of your choosing.

#### B1-10 · “Size” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:707` · **Rewrite**

Now:

> Your size decides which spaces you can fit through and which creatures you can grapple. It never changes your speed.

New:

> Your size decides which spaces you can squeeze through and which creatures you can grapple. It never changes your speed.

#### B1-11 · “Versatile — an origin feat of your choice” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:729` · **Rewrite**

Now:

> This feat is in addition to the one your theme gives you, and must be different from it.

New:

> A talent beyond the one your theme gives you. The two must be different.

#### B1-12 · The chosen Versatile feat’s effect

`client/src/components/creator-next/Stage1OriginIdentity.jsx:749` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B1-13 · “Spellcasting ability” label (Versatile: Magic Initiate)

`client/src/components/creator-next/Stage1OriginIdentity.jsx:778` · **Keep**

No change.

#### B1-14 · “Cantrips (choose 2)” label (Versatile: Magic Initiate)

`client/src/components/creator-next/Stage1OriginIdentity.jsx:792` · **Rewrite**

Now:

> These come from the feat and don't count against your class's cantrips. Whenever you gain a level, you can replace one of this feat's spells with another of the same level from the same list.

New:

> These cantrips are the feat’s gift and don’t count against your class’s cantrips. Whenever you gain a level, you may trade one of this feat’s spells for another of the same level from the same list.

#### B1-15 · “Variant” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:895` · **Rewrite**

Now:

> A branch of your species, with traits of its own.

New:

> A branch of your people, with traits all its own.

#### B1-16 · Each variant chip

`client/src/components/creator-next/Stage1OriginIdentity.jsx:907` · **Keep**

Descriptions: Appendix 1.

#### B1-17 · Each trait of the chosen variant

`client/src/components/creator-next/Stage1OriginIdentity.jsx:931` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B1-18 · “Where are you from?” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:943` · **Rewrite**

Now:

> The world your character comes from. It stays part of who you are, even in the Forgotten Realms.

New:

> The world that shaped you. It remains part of who you are, however far into the Realms you wander.

#### B1-19 · “Region” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:980` · **Rewrite**

Now:

> Where you grew up or lived.

New:

> The land where you grew up or made your home.

#### B1-20 · “Gender” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:1116` · **Keep**

Original wording stays.

#### B1-21 · “Ancestry feat” label

`client/src/components/creator-next/Stage1OriginIdentity.jsx:1151` · **Keep**

Original wording stays.

#### B1-22 · The chosen ancestry feat’s description

`client/src/components/creator-next/Stage1OriginIdentity.jsx:1202` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B1-23 · Each sub-choice label of an ancestry feat (for example “Choose a skill”)

`client/src/components/creator-next/Stage1OriginIdentity.jsx:1289` · **Rewrite**

Now:

> This choice decides exactly what your ancestry feat gives you.

New:

> This choice shapes exactly what your ancestry feat grants you.

## B2 · Creator, Stage 2 — Class & Calling

#### B2-1 · “Class” label

`client/src/components/creator-next/Stage2ClassCalling.jsx:529` · **Rewrite**

Now:

> Your class decides how you fight, what magic you have, and what you learn as you gain levels. Grayed-out classes can't be chosen yet.

New:

> Your training. Your class decides how you fight, what magic you wield, and what you learn as you grow in level. Dimmed classes are not yet open to you.

#### B2-2 · The end of the class description

`client/src/components/creator-next/Stage2ClassCalling.jsx:541` · **Rewrite**

Now:

```js
factsTip
```

New:

```js
[`Hit Die: d${hitDie}.`, `Saving throws: ${saveNames}.`, `Primary ability: ${abilityNames}.`,
 spellAbilityName ? `Casts spells through ${spellAbilityName}.` : 'No spellcasting.'].join(' ')
```

Needs code: print full ability names, not Str / Dex / Cha. All classes: Appendix 3.

#### B2-3 · “Subclass (calling)” label

`client/src/components/creator-next/Stage2ClassCalling.jsx:547` · **Rewrite**

Now:

> A path within your class, with features of its own.

New:

> Your subclass is the specific calling, discipline, or source of power that shapes how you practice your craft.

#### B2-4 · The chosen subclass’s description

`client/src/components/creator-next/Stage2ClassCalling.jsx:582` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B2-5 · “God” label

`client/src/components/creator-next/Stage2ClassCalling.jsx:590` · **Rewrite**

Now:

> The god you serve, or None. This is the same faith you set at Stage 5, and it changes none of your abilities.

New:

> The god you serve, or none at all. This is the same faith you speak of when you tell your story, and it changes none of your abilities.

#### B2-6 · “Eldritch Invocation” label

`client/src/components/creator-next/Stage2ClassCalling.jsx:613` · **Rewrite**

Now:

> You know one Eldritch Invocation at level 1 and learn more as you gain levels. Some later invocations require a particular Pact.

New:

> A secret of eldritch power. You know one Eldritch Invocation at level 1 and learn more as you grow in level. Some later ones require a particular Pact.

#### B2-7 · The chosen invocation’s description

`client/src/components/creator-next/Stage2ClassCalling.jsx:621` · **Keep**

Code unchanged. The definitions come from the new Appendix 2. Never appears today.

#### B2-8 · “Fighting style” label

`client/src/components/creator-next/Stage2ClassCalling.jsx:631` · **Rewrite**

Now:

> A way of fighting you specialize in. Choose one that suits the weapons and armor you plan to use.

New:

> The way of fighting you have drilled above all others. Choose one that suits the weapons and armor you mean to carry.

#### B2-9 · The chosen fighting style’s effect

`client/src/components/creator-next/Stage2ClassCalling.jsx:647` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B2-10 · Each subclass choice’s label (for example “Land Type”)

`client/src/components/creator-next/Stage2ClassCalling.jsx:661` · **Rewrite**

Now:

```js
subclassChoiceTip(ch)
```

New:

```js
subclassChoiceTip(ch)
// base: 'Your calling asks this of you' + (level ? ` at level ${level}` : '') + '.' + extraRuleSentence
```

Base sentence and all extra rule sentences: Appendix 4.

## B3 · Creator, Stage 3 — Past & Path

#### B3-1 · “Signature skills” label

`client/src/components/creator-next/Stage3PastPath.jsx:336` · **Rewrite**

Now:

> You start proficient in both skills. If your class also offers one of them, you choose a different class skill instead.

New:

> You begin proficient in both. If your class also offers one of them, you choose a different class skill instead.

#### B3-2 · The level-1 theme ability’s text

`client/src/components/creator-next/Stage3PastPath.jsx:347` · **Keep**

Code unchanged. The definitions come from the new Appendix 2. Never appears today.

#### B3-3 · The theme’s origin feat text

`client/src/components/creator-next/Stage3PastPath.jsx:364` · **Keep**

Code unchanged. The definitions come from the new Appendix 2. Never appears today.

#### B3-4 · “Starting gold” label

`client/src/components/creator-next/Stage3PastPath.jsx:394` · **Rewrite**

Now:

> This applies if you take gold instead of your class's gear at Stage 5.

New:

> This applies if you take coin instead of your class’s gear when you outfit yourself.

#### B3-5 · Each level 5, 11 and 17 ability in “Full theme preview — levels 1, 5, 11, and 17”

`client/src/components/creator-next/Stage3PastPath.jsx:416` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B3-6 · The theme’s path-choice label: “Military Rank”, “Chosen Biome”, “Guild Trade”, “Region of Seclusion”, “Home City”, “Order Type” or “Home Region”

`client/src/components/creator-next/Stage3PastPath.jsx:441` · **Rewrite**

Now:

> Where you lived this part of your life, or the order you swore to. It shapes your story; it changes none of your theme's skills, feat, or ability increase.

New:

> A mark of this chapter of your life, such as your rank, trade, home, or order. It shapes your story but changes none of your theme’s skills, feat, or ability increase.

The old sentence spoke only of places and orders, yet also showed for ranks and trades. This one fits every label.

#### B3-7 · The theme’s second-choice label: “Active Duty” (Soldier)

`client/src/components/creator-next/Stage3PastPath.jsx:462` · **Rewrite**

Now:

> Another detail of your past. It shapes your story; it changes none of your theme's skills, feat, or ability increase.

New:

> One more detail of your past. It shapes your story but changes none of your theme’s skills, feat, or ability increase.

#### B3-8 · “Spellcasting ability” label (Magic Initiate)

`client/src/components/creator-next/Stage3PastPath.jsx:494` · **Keep**

No change.

#### B3-9 · “Cantrips (choose 2)” label (Magic Initiate)

`client/src/components/creator-next/Stage3PastPath.jsx:503` · **Rewrite**

Now:

> These come from the feat and don't count against your class's cantrips.

New:

> These cantrips are the feat’s gift and don’t count against your class’s cantrips.

## B4 · Creator, Stage 4 — Abilities, Skills, & Spells

#### B4-1 · “Ability scores” heading

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:915` · **Rewrite**

Now:

> No score can be higher than 18 at level 1.

New:

> At level 1, no score can be higher than 18, or lower than 3.

#### B4-2 · “Generation method” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:920` · **Rewrite**

Now:

> Point Buy: spend 27 points to raise your scores from 8, up to 15. Standard Array: assign 15, 14, 13, 12, 10, and 8. Manual: enter your own scores, from 3 to 18. If you switch, scores the new method doesn't allow are reset.

New:

> Point Buy: spend 27 points to raise your scores from 8, to no more than 15. Standard Array: place 15, 14, 13, 12, 10, and 8 as you see fit. Manual: set your own scores, from 3 to 18, by rolling a d20 once for each ability. A 1 or 2 becomes 3, and a 19 or 20 becomes 18. If you switch methods, any score the new one doesn’t allow is reset.

#### B4-3 · Each ability name in the score table (6 rows)

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:975` · **Code unchanged**

Code unchanged. New descriptions: Appendix 5.

#### B4-4 · “Species choice increases ({n} choice +1s left)” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1049` · **Keep**

No change.

#### B4-5 · “Skills, tools & languages” heading

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1067` · **Rewrite**

Now:

> If two sources give you the same proficiency, you pick a replacement of the same type, never a free expertise.

New:

> Should the same proficiency come to you twice, choose another of the same kind in its place. A repeat never grants expertise.

#### B4-6 · The “Resistances:” line under “Species grants”

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1109` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B4-7 · Each trait under “Species grants”

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1114` · **Keep**

Code unchanged. The definitions come from the new Appendix 2. Never appears today.

#### B4-8 · “Class skills (choose {n})” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1130` · **Rewrite**

Now:

> A skill you already have does not count against the class total: choose another skill instead.

New:

> A skill you already know does not count toward your class’s total. Choose another in its place.

#### B4-9 · “Any skill (replacement picks)” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1160` · **Rewrite**

Now:

> You already have so many of your class's skills that its list can't fill your choices, so you may choose the rest from any skill.

New:

> You already know so many of your class’s skills that its list cannot fill your choices. Take the rest from any skill.

#### B4-10 · “Final lists” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1218` · **Rewrite**

Now:

> Every proficiency you have, from every source, each listed once.

New:

> Every proficiency you possess, whatever its source, each named once.

#### B4-11 · “Spells” heading

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1229` · **Rewrite**

Now:

> You choose cantrips with your class, at Stage 2. Here you choose level-1 spells.

New:

> Cantrips are chosen along with your class. Here you choose your Level 1 spells.

#### B4-12 · “Granted spells” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1259` · **Rewrite**

Now:

> These never count against the spells you choose below.

New:

> These are gifts. They never count against the spells you choose below.

#### B4-13 · “Spellbook (choose 6)” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1292` · **Rewrite**

Now:

> The spells you own. Your book gains 2 more spells each time you gain a Wizard level. In play you can copy other spells into it for 50 GP and 2 hours per spell level. If you lose the book, you can't change your prepared spells until you recover or replace it.

New:

> The spells you own. Your book gains 2 more each time you gain a Wizard level. On your adventures you may copy other spells into it, for 50 gold and 2 hours per spell level. If you lose the book, you cannot change your prepared spells until you recover or replace it.

#### B4-14 · “Spells prepared (choose {n})” label

`client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1346` · **Rewrite**

Now:

```js
`The spells you have ready to cast. You can change them as you play. How many: ${preparedCountRuleText(classId) || 'your spellcasting ability modifier + your character level (minimum 1)'}.${isWizard && knownSpells.length > 0 ? ' A wizard prepares FROM the spellbook above.' : ''}`
```

New:

```js
`The spells you hold ready to cast. You may change them as you adventure. How many: ${preparedCountRuleText(classId) || 'your spellcasting ability modifier + your character level (minimum 1)'}.${isWizard && knownSpells.length > 0 ? ' A wizard prepares them from the spellbook above.' : ''}`
```

## B5 · Creator, Stage 5 — Gear & Story

#### B5-1 · A package choice that has no list

`client/src/components/creator-next/Stage5GearStory.jsx:683` · **Keep**

This should be impossible: every open package choice has a list. If this tooltip ever shows, treat it as a bug. Text left as it was.

#### B5-2 · A package choice with a list, such as “Simple Weapon”, “Musical Instrument”, “Martial Weapons”, “Artisan's Tools” or “Gaming Set”

`client/src/components/creator-next/Stage5GearStory.jsx:702` · **Rewrite**

Now:

> You start with what you choose here. Something you already have can't be chosen again.

New:

> You set out with what you choose here. Anything you already have can’t be chosen again.

#### B5-3 · A package either/or choice, such as “Holy Symbol”, “Weapon”, “Armor”, “Pack” or “Artisan's Tools or Musical Instrument”

`client/src/components/creator-next/Stage5GearStory.jsx:738` · **Rewrite**

Now:

```js
parsed.from.some(alternativeCondition) ? 'You start with only the one you choose. A requirement in parentheses tells you who that choice is meant for.' : 'You start with only the one you choose.'
```

New:

```js
parsed.from.some(alternativeCondition) ? 'You set out with only the one you choose. Words in parentheses tell you whom that choice is meant for.' : 'You set out with only the one you choose.'
```

#### B5-4 · The alignment tag in front of a story starter

`client/src/components/creator-next/Stage5GearStory.jsx:901` · **Rewrite**

Now:

> The alignment this suits best — a guide, not a limit

New:

> The alignment this suits best. A guide, not a limit.

## B6 · Creator, Stage 6 — Review & Commit

#### B6-1 · Each trait in “Species traits”

`client/src/components/creator-next/Stage6ReviewCommit.jsx:856` · **Keep**

Code unchanged. The definitions come from the new Appendix 2.

#### B6-2 · “Languages & proficiencies” section heading

`client/src/components/creator-next/Stage6ReviewCommit.jsx:873` · **Rewrite**

Now:

> Every proficiency you have, from every source, each listed once.

New:

> Every proficiency you possess, whatever its source, each named once.

#### B6-3 · “Spells” section heading

`client/src/components/creator-next/Stage6ReviewCommit.jsx:885` · **Rewrite**

Now:

> Granted cantrips and spells never count against the ones you choose.

New:

> Cantrips and spells granted to you never count against the ones you choose.

#### B6-4 · “Level-1 theme ability” line in “Features”

`client/src/components/creator-next/Stage6ReviewCommit.jsx:929` · **Keep**

Code unchanged. The definitions come from the new Appendix 2. Never appears today.

## C · The Prelude

#### C-1 · “↻ Re-roll” button

`client/src/components/PreludeArcPreview.jsx:566` · **Rewrite**

Now:

> Use it if the arc doesn't land.

New:

> Not the tale you hoped for? Draw a new path.

#### C-2 · “Begin the Prelude →” button

`client/src/components/PreludeArcPreview.jsx:576` · **Rewrite**

Now:

> Opens the first session. The DM writes the opening scene and runs the play.

New:

> Your story opens on its first scene.

#### C-3 · “Lore” button

`client/src/components/PreludeSession.jsx:471` · **Rewrite**

Now:

> Toggle the Lore panel — canon, world events, relationships.

New:

> Show or hide Lore: what is known to be true, events in the world, and your bonds with others.

#### C-4 · “Setup” button

`client/src/components/PreludeSession.jsx:480` · **Rewrite**

Now:

> Toggle the Setup review — character details and emerging values. (Canon lore is in the Lore panel.)

New:

> Show or hide your character’s details and the values taking shape. Knowledge of the world rests under Lore.

#### C-5 · “End” button

`client/src/components/PreludeSession.jsx:490` · **Rewrite**

Now:

> End this play-session and save.

New:

> Rest here for now. Your story is saved.

#### C-6 · “Characters” button

`client/src/components/PreludeSession.jsx:500` · **Rewrite**

Now:

> Back to character list.

New:

> Return to your characters.

## D · App frame (every screen after a character is opened)

#### D-1 · “AI Behavior” button

`client/src/App.jsx:339` · **Hide from players**

Now:

> Phase 4a diagnostic surface — captured prompts, signals, prompt-shape accounting

Same as A-1.

#### D-2 · “Settings” button

`client/src/App.jsx:349` · **Remove**

Now:

> Settings

Repeats the button’s label.

#### D-3 · The AI status pill

`client/src/App.jsx:378` · **Rewrite**

Now:

```js
tooltip
```

New:

```js
aiReady ? 'Your Dungeon Master is ready.' : 'Your Dungeon Master cannot be reached.'
```

Needs code: drop the model name and do not pass the server’s error through. `aiReady` stands for the existing ready check.

#### D-4 · “Play” in the menu

`client/src/components/NavigationMenu.jsx:84` · **Remove**

Now:

```js
lockedPlay ? PLAY_LOCKED_REASON : undefined
```

The same sentence already prints beside it as a link.

## E1 · Character sheet — header, overview and spells

#### E1-1 · “✎ Manage names & nicknames” button

`client/src/components/CharacterSheet.jsx:2001` · **Rewrite**

Now:

> Manage what each NPC calls this character

New:

> How the world knows you, and what those close to you may call you, too

#### E1-2 · “Level Up!” button

`client/src/components/CharacterSheet.jsx:2031` · **Rewrite**

Now:

> Level up your character!

New:

> You have grown stronger. Claim your new level.

#### E1-3 · “Edit Details” button

`client/src/components/CharacterSheet.jsx:2040` · **Rewrite**

Now:

> Edit flavor details like personality, backstory, appearance

New:

> Revise your personality, history, appearance, and other personal details.

#### E1-4 · “Edit in creator” button

`client/src/components/CharacterSheet.jsx:2049` · **Rewrite**

Now:

> Edit in creator — definition only; level, XP, inventory, and gold are preserved

New:

> Reshape who this character is. Level, experience, belongings, and gold stay as they are.

#### E1-5 · “+500 XP” button

`client/src/components/CharacterSheet.jsx:2158` · **Remove**

Now:

> Grant 500 XP

Repeats the button’s label.

#### E1-6 · “Use” button beside a spell-slot level

`client/src/components/CharacterSheet.jsx:2798` · **Rewrite**

Now:

> Use a spell slot

New:

> Spend a spell slot

#### E1-7 · “+1” button beside a spell-slot level

`client/src/components/CharacterSheet.jsx:2809` · **Keep**

No change.

#### E1-8 · “×” beside a prepared spell

`client/src/components/CharacterSheet.jsx:2929` · **Rewrite**

Now:

```js
effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.status === 'lost' ? 'Spellbook is lost — prepared spells cannot be changed' : 'Unprepare spell'
```

New:

```js
effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.status === 'lost' ? 'Your spellbook is lost' : 'Unprepare this spell'
```

The full rule already prints in the section when the book is lost.

#### E1-9 · “Prepare Spells” button

`client/src/components/CharacterSheet.jsx:2943` · **Rewrite**

Now:

```js
effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.status === 'lost' ? 'Spellbook is lost — prepared spells cannot be changed until it is recovered or replaced' : undefined
```

New:

```js
effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.status === 'lost' ? 'Your spellbook is lost' : undefined
```

The full rule already prints in the section.

#### E1-10 · “×” beside a known spell

`client/src/components/CharacterSheet.jsx:3959` · **Rewrite**

Now:

> Forget spell

New:

> Forget this spell

#### E1-11 · “×” beside a cantrip

`client/src/components/CharacterSheet.jsx:4107` · **Rewrite**

Now:

> Remove cantrip

New:

> Forget this cantrip

## E2 · Character sheet — wizard spellbook

#### E2-1 · “Spellbook ({n}/{n} spells)” heading

`client/src/components/CharacterSheet.jsx:3105` · **Rewrite**

Now:

> Your spellbook: the spells you OWN. It starts with 6 first-level spells and grows by 2 every wizard level. You prepare spells FROM this book — the prepare picker above only offers book spells. Copy a new spell into it for 50 gold and 2 hours per spell level, from a spellbook you find in play. If the book is lost, your prepared spells still work, but you cannot change them, copy new spells, or swap one on a short rest until it is recovered or replaced.

New:

> The spells you own. Your book begins with 6 first-level spells and gains 2 with every wizard level. You can prepare only what is written in it. Copy a new spell from a spellbook you come across, for 50 gold and 2 hours per spell level. If the book is lost, your prepared spells still work, but you cannot change them, copy new spells, or swap one on a Short Rest until it is recovered or replaced.

#### E2-2 · “Replace the spellbook” panel title

`client/src/components/CharacterSheet.jsx:3144` · **Rewrite**

Now:

> Your old book is gone. A new book holds only what you transcribe into it: the spells you have PREPARED, at 1 hour and 10 gold per spell level — unprepared spells from the old book are lost. If you kept a backup spellbook, restoring from it costs nothing more (you already paid to copy those spells in) and the new book is the whole backup. You can transcribe a few spells at a time: a spell you transcribe lands in the new book at once, but you still cannot prepare spells or copy new ones in while the book is lost — it becomes usable when every prepared spell is transcribed. The blank book itself costs the price of the materials you pick — standard is 50 gold — charged once on the first transcription. The server takes the gold and moves the clock when you confirm — nothing is charged for looking.

New:

> Your old book is gone. A new one holds only what you write into it: the spells you have prepared, at 1 hour and 10 gold per spell level. Unprepared spells from the old book are lost. If you kept a backup, restoring from it costs nothing more, for that copying is already paid, and the whole backup becomes your new book. You may write a few spells at a time. Each enters the new book at once, but you cannot prepare or copy in spells until every prepared spell is written. The blank book costs the price of its materials (50 gold for a standard one), paid once with the first spell. Gold and time are spent only when you confirm.

#### E2-3 · “From memory — transcribe my prepared spells” option

`client/src/components/CharacterSheet.jsx:3151` · **Rewrite**

Now:

> Transcribe the spells you have prepared into a new book — 1 hour and 10 gold per spell level, per spell. Unprepared spells from the old book are lost.

New:

> Write your prepared spells into a new book, each at 1 hour and 10 gold per spell level. Unprepared spells from the old book are lost.

#### E2-4 · “From my backup spellbook — restore the whole backup” option

`client/src/components/CharacterSheet.jsx:3155` · **Rewrite**

Now:

> Restore the whole backup spellbook as your new book — no gold, no time, the copying was already paid for. Prepared spells that are not in the backup are dropped from your prepared list, and the panel names them before you confirm.

New:

> Make your backup your new spellbook, whole. It costs no gold or time, for the copying is already paid. Any prepared spell missing from the backup leaves your prepared list, and you will see it named before you confirm.

#### E2-5 · “Select all remaining” button

`client/src/components/CharacterSheet.jsx:3181` · **Rewrite**

Now:

> Pick every spell still to transcribe, so one confirm transcribes them all.

New:

> Choose every spell still unwritten, to write them all at once when you confirm.

#### E2-6 · “Clear” button

`client/src/components/CharacterSheet.jsx:3187` · **Rewrite**

Now:

> Clear the picked spells — nothing is transcribed until you confirm.

New:

> Clear your choices. Nothing is written until you confirm.

#### E2-7 · Each spell still to transcribe

`client/src/components/CharacterSheet.jsx:3195` · **Remove**

Now:

```js
`Transcribe ${capitalize(e.name)} into the new book — ${e.gold} gp + ${e.hours} h. It lands in the book at once, but the book stays lost until every prepared spell is transcribed.`
```

The row and the line above it already say all of this.

#### E2-8 · Each spell the sheet can’t price

`client/src/components/CharacterSheet.jsx:3204` · **Rewrite**

Now:

```js
`Transcribe ${capitalize(name)} into the new book — the server prices this one, this sheet cannot. It lands in the book at once, but the book stays lost until every prepared spell is transcribed.`
```

New:

```js
`The cost of writing ${capitalize(name)} is reckoned when you confirm.`
```

The row’s own words, “priced by the server”, also need changing (see page text below).

#### E2-9 · “Blank spellbook:” picker

`client/src/components/CharacterSheet.jsx:3214` · **Rewrite**

Now:

> The blank book itself — pick what it is made of; the price is fixed for the materials. Charged once, on the first transcription into a new book. Standard is 50 gold.

New:

> Choose what your new book is made of. Each material has its price (50 gold for a standard book), paid once, with the first spell you write.

#### E2-10 · “Restore from backup” / “Transcribe selected — {gold} gp + {hours} h” button

`client/src/components/CharacterSheet.jsx:3275` · **Rewrite**

Now:

```js
replaceSource === 'backup' ? 'Restore the whole backup spellbook as your new book — no gold, no time.' : 'Transcribe just the spells you picked into the new book. The panel stays open so the next few can follow.'
```

New:

```js
replaceSource === 'backup' ? undefined : 'Write only the spells you have chosen into the new book.'
```

From the backup, the page already states the cost and result.

#### E2-11 · “Transcribe all remaining — {gold} gp + {hours} h” button

`client/src/components/CharacterSheet.jsx:3286` · **Rewrite**

Now:

> Transcribe every prepared spell still to transcribe at once — the old all-at-once replacement, including any spells this sheet cannot price.

New:

> Write every remaining prepared spell at once, including any whose cost is not yet shown.

#### E2-12 · “Copy a spell” panel title

`client/src/components/CharacterSheet.jsx:3377` · **Rewrite**

Now:

> Copy a spell into your book from a spellbook you find in play or from a spell scroll in your inventory: 50 gold and 2 hours per spell level, taken by the server when you confirm — the gold leaves your purse and the game clock moves. The spell must be on the Wizard list, of a level you can cast, and not already in your book. A scroll copy consumes the scroll — pick a row named Spell Scroll of Fireball below; a scroll named only by its level, like Spell Scroll (1st Level), holds no spell and cannot be copied from. A Hedge Mage keeps the scroll (Nothing to Waste).

New:

> Copy a spell into your book from a spellbook you come across or a spell scroll you carry, for 50 gold and 2 hours per spell level, spent when you confirm. The spell must be a Wizard spell, of a level you can cast, and not already in your book. Copying from a scroll consumes it. Choose a scroll that names its spell, such as Spell Scroll of Fireball; one marked only with a level, such as Spell Scroll (1st Level), holds no spell to copy. A Hedge Mage keeps the scroll (Nothing to Waste).

#### E2-13 · “From a spell scroll in your inventory” label

`client/src/components/CharacterSheet.jsx:3388` · **Rewrite**

Now:

> A scroll copy consumes the scroll — the spell goes into your book at the same 50 gold and 2 hours per spell level. Pick the scroll and the spell is fixed by it; a Hedge Mage keeps the scroll instead (Nothing to Waste).

New:

> Copying from a scroll consumes it. The spell enters your book at the usual 50 gold and 2 hours per spell level. The scroll you choose decides the spell. A Hedge Mage keeps the scroll (Nothing to Waste).

#### E2-14 · “Backup spellbook” label

`client/src/components/CharacterSheet.jsx:3519` · **Rewrite**

Now:

> A second book holding copies of spells from your own book — 1 hour and 10 gold per spell level to copy a spell into it, while your main book is intact. The first copy also pays for the blank backup book itself — the price of the materials you pick, standard is 50 gold. Many wizards keep one: if the main book is lost, restoring from the backup costs nothing more and the new book is the whole backup. The backup itself is never consumed by a restore — you keep it.

New:

> A second book holding copies of your own spells. While your main book is safe, copying a spell into it takes 1 hour and 10 gold per spell level. Your first copy also buys the blank book, priced by its materials (50 gold for a standard one). Should your main book be lost, restoring from the backup costs nothing more, and the whole backup becomes your new book. Restoring never uses up the backup; you keep it.

#### E2-15 · “Blank backup book:” picker

`client/src/components/CharacterSheet.jsx:3549` · **Rewrite**

Now:

> The blank backup book itself — pick what it is made of; the price is fixed for the materials. Charged once, on the first copy into a new backup book. Standard is 50 gold.

New:

> Choose what your backup book is made of. Each material has its price (50 gold for a standard book), paid once, with the first spell you copy.

#### E2-16 · “Copy into backup” picker

`client/src/components/CharacterSheet.jsx:3560` · **Rewrite**

Now:

> A spell from your own book to copy into the backup. It must already be in your main book, and not already in the backup. Copying costs 1 hour and 10 gold per spell level.

New:

> Choose a spell from your main book that your backup lacks. Copying takes 1 hour and 10 gold per spell level.

#### E2-17 · “Copy into backup” button

`client/src/components/CharacterSheet.jsx:3572` · **Rewrite**

Now:

> Copy this spell into the backup spellbook. The server takes the gold and moves the clock when you confirm — 1 hour and 10 gold per spell level, plus the blank backup book on the first copy.

New:

> Gold and time are spent when you confirm. Your first copy also pays for the blank backup book.

Trimmed because the page beside it already says the rest. Check that the page line shows whenever this tooltip does.

#### E2-18 · “Always prepared — Spell Mastery & Signature Spells” label

`client/src/components/CharacterSheet.jsx:3605` · **Rewrite**

Now:

> Two spells each, always prepared, that never count against your prepared limit. Spell Mastery opens at wizard level 18; Signature Spells at level 20. Picks must already be in your spellbook, and a spell cannot be both. They are prepared by the feature — they are not added to your prepared list above.

New:

> Two spells from each feature stay ever ready and never count against your prepared limit. Each must be in your spellbook, and no spell can serve both features. They do not join your prepared list above.

Trimmed because the page beside it already says the rest. Check that the page line shows whenever this tooltip does.

#### E2-19 · “Memorize Spell — bank a Short Rest swap” label

`client/src/components/CharacterSheet.jsx:3676` · **Rewrite**

Now:

> Bank a swap now; it applies at your NEXT short rest in play, when the DM narrates the rest. Banking changes nothing yet — no HP, no slots, no prepared list — and a long rest leaves the bank waiting. The DM's short rest heals only through hit dice (there is no flat half-HP heal any more), and the swap is checked again at the rest, so if the book changed since banking a refused swap simply clears the bank. Always-prepared spells (Spell Mastery / Signature Spells) can never be swapped out. Banking a second swap replaces the first.

New:

> Plan a change of prepared spells ahead of your rest. Spells kept ready by Spell Mastery or Signature Spells can never be traded away. A new choice replaces the old. If your book changes so the trade is no longer allowed, it is dropped when you rest.

Trimmed because the page beside it already says the rest. Check that the page line shows whenever this tooltip does.

#### E2-20 · “Clear bank” button (Memorize Spell)

`client/src/components/CharacterSheet.jsx:3694` · **Rewrite**

Now:

> Clear the banked swap. Nothing changes at your next short rest — your prepared spells stay exactly as they are. You can bank a different swap afterwards.

New:

> Abandon the planned swap. Your prepared spells stay as they are, and you may choose another.

#### E2-21 · “Swap out” picker

`client/src/components/CharacterSheet.jsx:3700` · **Rewrite**

Now:

> The prepared spell to swap out. Always-prepared spells (Spell Mastery / Signature Spells) are never offered here — they cannot be swapped out.

New:

> The prepared spell to give up. Spells kept ready by Spell Mastery or Signature Spells cannot be given up, so they are not listed.

#### E2-22 · “for” picker

`client/src/components/CharacterSheet.jsx:3709` · **Rewrite**

Now:

> The spell from your book to swap in. Only book spells you have not already prepared are offered — a spell already prepared cannot be swapped in, and cantrips cannot be swapped in.

New:

> The spell from your book to ready in its place. Only spells not yet prepared are listed. Cantrips cannot be swapped in.

#### E2-23 · “Bank swap for next short rest” button

`client/src/components/CharacterSheet.jsx:3721` · **Rewrite**

Now:

> Bank this swap. Nothing changes yet — the swap applies at your next short rest in play, when the DM narrates the rest. Banking a second swap replaces the first.

New:

> A new choice replaces any swap already waiting.

Trimmed because the page beside it already says the rest. Check that the page line shows whenever this tooltip does.

#### E2-24 · “Arcane Recovery — recover spent slots on a Short Rest” label

`client/src/components/CharacterSheet.jsx:3747` · **Rewrite**

Now:

> Once per long rest, when you finish a short rest, recover spent spell slots adding up to half your wizard level (rounded up) in combined slot levels — never a slot of 6th level or higher. Bank the pick now; it applies at your NEXT short rest in play, when the DM narrates the rest. Banking changes nothing yet — no HP, no slots, no prepared list — and a long rest leaves the bank waiting while it refreshes the feature for use again. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells. Banking a second recovery replaces the first.

New:

> Once per Long Rest, when you finish a Short Rest, recover spent spell slots whose levels together come to no more than half your wizard level (rounded up). No slot of 6th level or higher can return this way. A new choice replaces the old.

Trimmed because the page beside it already says the rest. Check that the page line shows whenever this tooltip does.

#### E2-25 · The “Arcane Recovery used” line

`client/src/components/CharacterSheet.jsx:3753` · **Rewrite**

Now:

> You already recovered slots on a short rest since your last long rest. The feature comes back after your next long rest — a banked recovery cannot be placed until then.

New:

> You have drawn on this since your last Long Rest. Finish another before planning a new recovery.

#### E2-26 · “Clear bank” button (Arcane Recovery)

`client/src/components/CharacterSheet.jsx:3763` · **Rewrite**

Now:

> Clear the banked recovery. Nothing changes at your next short rest — your spent slots stay spent. You can bank a different recovery afterwards.

New:

> Abandon the planned recovery. Your spent slots stay spent, and you may choose again.

#### E2-27 · “Recover” picker

`client/src/components/CharacterSheet.jsx:3775` · **Rewrite**

Now:

> A spent slot level to recover. Only levels with at least one spent slot are offered — a level with nothing spent has nothing to recover — and 6th-level slots and higher are never offered, because Arcane Recovery cannot recover them. Each pick spends its level from your budget.

New:

> The level of slot to recover. Only levels with a spent slot are listed, never 6th or higher. Each choice counts its level against your allowance.

#### E2-28 · “Add to recovery” button

`client/src/components/CharacterSheet.jsx:3787` · **Rewrite**

Now:

> Add this slot level to the recovery. Each pick spends its level from your budget — a 2nd-level slot spends 2 of it — and a pick that would go over budget is refused, not trimmed.

New:

> Add this slot. It counts its level against your allowance, so a 2nd-level slot counts as 2. A choice beyond your allowance is refused, not trimmed.

#### E2-29 · “Bank recovery for next short rest” button

`client/src/components/CharacterSheet.jsx:3797` · **Rewrite**

Now:

> Bank this recovery. Nothing changes yet — the slots come back at your next short rest in play, when the DM narrates the rest. Banking a second recovery replaces the first.

New:

> A new choice replaces any recovery already waiting.

Trimmed because the page beside it already says the rest. Check that the page line shows whenever this tooltip does.

#### E2-30 · Each picked slot (“× 2nd”)

`client/src/components/CharacterSheet.jsx:3812` · **Rewrite**

Now:

```js
`Remove this ${spellLevelLabel(level)}-level slot from the recovery. Nothing is banked until you press the bank button.`
```

New:

```js
`Remove this ${spellLevelLabel(level)}-level slot from your choice. Nothing is set until you confirm.`
```

#### E2-31 · “DM: spellbook status” label

`client/src/components/CharacterSheet.jsx:3836` · **Rewrite**

Now:

> A DM lever for when the book is stolen, destroyed, or recovered outside the discard flow. This flips the status ONLY — setting it back to intact is a DM override, not the rules flow: it does not transcribe a replacement book. The rules flow is 'Replace the spellbook' above, while the book is lost.

New:

> For a book stolen, destroyed, or found again by other means. This only marks it lost or recovered. Marking it recovered writes no new book and skips the usual cost. To replace a lost book properly, use “Replace the spellbook” above while it is still marked lost.

This is a referee’s override. Its label starts “DM:”. Hide it from players if you can.

## E3 · Character sheet — inventory

#### E3-1 · “−” on an equipped item

`client/src/components/CharacterSheet.jsx:4832` · **Rewrite**

Now:

> Decrease quantity

New:

> Carry one fewer

#### E3-2 · “+” on an equipped item

`client/src/components/CharacterSheet.jsx:4840` · **Rewrite**

Now:

> Increase quantity

New:

> Carry one more

#### E3-3 · “×” on an equipped item

`client/src/components/CharacterSheet.jsx:4853` · **Rewrite**

Now:

> Remove item

New:

> Remove from your belongings

#### E3-4 · “−” on a carried item

`client/src/components/CharacterSheet.jsx:4902` · **Rewrite**

Now:

> Decrease quantity

New:

> Carry one fewer

#### E3-5 · “+” on a carried item

`client/src/components/CharacterSheet.jsx:4910` · **Rewrite**

Now:

> Increase quantity

New:

> Carry one more

#### E3-6 · “×” on a carried item

`client/src/components/CharacterSheet.jsx:4923` · **Rewrite**

Now:

> Remove item

New:

> Remove from your belongings

## F · Level-up

#### F-1 · The Wizard tile under “Multiclass into New Class”

`client/src/components/LevelUpPage.jsx:863` · **Rewrite**

Now:

```js
option.class.toLowerCase() === 'wizard'
? `Start a wizard's spellbook: you will pick ${option.choices.newSpellsKnown} first-level Wizard spells on the next step — a 1st-level wizard's book holds ${option.choices.newSpellsKnown} spells — or start with an empty book and copy spells in from spellbooks you find in play.`
: undefined
```

New:

```js
option.class.toLowerCase() === 'wizard'
  ? `Begin a wizard’s spellbook. Next, choose ${option.choices.newSpellsKnown} first-level Wizard spells, the number a 1st-level wizard’s book holds, or begin with it empty and copy in spells from spellbooks you come across.`
  : undefined
```

#### F-2 · “Start with an empty spellbook — pick no spells now” checkbox

`client/src/components/LevelUpPage.jsx:1497` · **Rewrite**

Now:

> Start with an empty spellbook — pick no spells now. Your wizard cannot prepare wizard spells until spells are copied in from spellbooks you find in play.

New:

> With an empty book, you cannot prepare wizard spells until you copy some in from spellbooks you come across.

## G1 · Companions

#### G1-1 · “+ Create Party Member” button

`client/src/components/CompanionsPage.jsx:148` · **Rewrite**

Now:

```js
!canAddMore ? `Party limit reached (${MAX_PARTY_SIZE})` : ''
```

New:

```js
!canAddMore ? `Your party is full (${MAX_PARTY_SIZE})` : ''
```

#### G1-2 · “+ Recruit NPC” button

`client/src/components/CompanionsPage.jsx:157` · **Rewrite**

Now:

```js
!canAddMore ? `Party limit reached (${MAX_PARTY_SIZE})` : ''
```

New:

```js
!canAddMore ? `Your party is full (${MAX_PARTY_SIZE})` : ''
```

#### G1-3 · “Unequip” button

`client/src/components/CompanionSheet.jsx:483` · **Rewrite**

Now:

> Return to the party pool

New:

> Return it to the party’s shared stores

#### G1-4 · Each active condition

`client/src/components/CompanionSheet.jsx:560` · **Code unchanged**

Code unchanged. New descriptions: Appendix 6.

#### G1-5 · “×” on an active condition

`client/src/components/CompanionSheet.jsx:574` · **Rewrite**

Now:

> Remove condition

New:

> Lift this condition

#### G1-6 · “Roll Death Save (d20)” button

`client/src/components/CompanionSheet.jsx:652` · **Rewrite**

Now:

> Server rolls d20. 10+ = success, 20 = revive at 1 HP, 1 = 2 failures

New:

> Roll a d20. A 10 or higher is a success. A 20 revives them with 1 hit point. A 1 counts as two failures.

#### G1-7 · “Stabilize” button

`client/src/components/CompanionSheet.jsx:658` · **Rewrite**

Now:

> Record a stabilization (e.g., Medicine DC 10 made): stable at 0 HP, regains 1 HP after 1d4 hours

New:

> Mark them stable, for instance after a successful DC 10 Medicine check. They stay at 0 hit points and regain 1 after 1d4 hours.

## G2 · Party builder (creating or recruiting a companion)

#### G2-1 · 🔒 beside “Name *”

`client/src/components/PartyBuilder.jsx:851` · **Rewrite**

Now:

> Locked from NPC profile

New:

> Already part of who they are

#### G2-2 · 🔒 beside “Nickname”

`client/src/components/PartyBuilder.jsx:872` · **Rewrite**

Now:

> Locked from NPC profile

New:

> Already part of who they are

#### G2-3 · 🔒 beside “Race *”

`client/src/components/PartyBuilder.jsx:896` · **Rewrite**

Now:

> Locked from NPC profile

New:

> Already part of who they are

#### G2-4 · 🔒 beside “Gender”

`client/src/components/PartyBuilder.jsx:956` · **Rewrite**

Now:

> Locked from NPC profile

New:

> Already part of who they are

#### G2-5 · 🔒 beside “Age”

`client/src/components/PartyBuilder.jsx:981` · **Rewrite**

Now:

> Locked from NPC profile

New:

> Already part of who they are

#### G2-6 · Each ability button under “Choose {n} ability scores for +1 each”

`client/src/components/PartyBuilder.jsx:1162` · **Rewrite**

Now:

```js
hasFixedBonus ? 'Already has a racial bonus' : ''
```

New:

```js
hasFixedBonus ? 'Their species already raises this' : ''
```

The labels on this screen say “Race”. The rest of the app says “species”.

#### G2-7 · Each cantrip button

`client/src/components/PartyBuilder.jsx:1642` · **Keep**

Spell facts and description, all in-world. The spell descriptions themselves were not in your file, so they are unchecked.

#### G2-8 · Each spell button

`client/src/components/PartyBuilder.jsx:1704` · **Keep**

Spell facts and description, all in-world. The spell descriptions themselves were not in your file, so they are unchecked.

## H · NPC generator

#### H-1 · “Extract from History” button

`client/src/components/NPCGenerator.jsx:543` · **Rewrite**

Now:

> Extract NPCs from past DM sessions

New:

> Recall the people you have met in past adventures

#### H-2 · “Archive” / “Restore” button on an NPC card

`client/src/components/NPCGenerator.jsx:1463` · **Rewrite**

Now:

```js
npc.campaign_availability === 'hidden' ? 'Restore this NPC' : 'Archive this NPC (hides from extraction)'
```

New:

```js
npc.campaign_availability === 'hidden' ? 'Bring this person back' : 'Set this person aside. They will not be recalled from past adventures.'
```

## I1 · Play — session setup

#### I1-1 · “↻” button beside the AI line

`client/src/components/SessionSetup.jsx:97` · **Rewrite**

Now:

> Check the local AI again

New:

> See whether your Dungeon Master is ready

## I2 · Play — the session screen

#### I2-1 · “Character” button

`client/src/components/DMSession.jsx:1702` · **Rewrite**

Now:

> View character sheet, spells, and equipment

New:

> Your abilities, spells, and equipment

#### I2-2 · “Party ({n})” button

`client/src/components/DMSession.jsx:1718` · **Rewrite**

Now:

> View companion info

New:

> Look in on your companions

#### I2-3 · “Notes” button

`client/src/components/DMSession.jsx:1734` · **Rewrite**

Now:

> View campaign notes and session history

New:

> Your notes and the record of past adventures

#### I2-4 · “Inventory” button

`client/src/components/DMSession.jsx:1749` · **Rewrite**

Now:

> View inventory

New:

> See what you carry

#### I2-5 · “Conditions” button

`client/src/components/DMSession.jsx:1765` · **Rewrite**

Now:

> Track conditions and status effects

New:

> The afflictions and effects upon you

#### I2-6 · “Commissions” button

`client/src/components/DMSession.jsx:1799` · **Rewrite**

Now:

> View merchant commissions

New:

> Work you have ordered from merchants

#### I2-7 · “Merchants” button

`client/src/components/DMSession.jsx:1814` · **Rewrite**

Now:

> View merchants you've traded with

New:

> Those you have traded with

#### I2-8 · The HP figure

`client/src/components/DMSession.jsx:1970` · **Remove**

Now:

```js
`HP: ${character.current_hp}/${character.max_hp}`
```

Repeats the numbers already shown.

#### I2-9 · The AC figure

`client/src/components/DMSession.jsx:1980` · **Rewrite**

Now:

> Armor Class

New:

> Armor Class: how hard you are to hit

#### I2-10 · The Gold figure

`client/src/components/DMSession.jsx:1984` · **Remove**

Now:

> Gold

Repeats the label already shown.

#### I2-11 · Each active condition

`client/src/components/DMSession.jsx:1999` · **Rewrite**

Now:

```js
`${cond.name}: ${cond.description} (click to remove)`
```

New:

```js
`${cond.name}: ${cond.description} (Select to lift.)`
```

New descriptions: Appendix 6.

#### I2-12 · The weather icon and temperature

`client/src/components/DMSession.jsx:2022` · **Rewrite**

Now:

```js
`${weatherState.weather?.weather_type || 'clear'} | Wind: ${weatherState.weather?.wind_speed || 'calm'} | Visibility: ${weatherState.weather?.visibility || 'normal'}${weatherState.exposure?.severity ? `\nExposure: ${weatherState.exposure.severity}` : ''}`
```

New:

```js
`${words(weatherState.weather?.weather_type || 'clear')} · Wind: ${words(weatherState.weather?.wind_speed || 'calm')} · Visibility: ${words(weatherState.weather?.visibility || 'normal')}${weatherState.exposure?.severity ? `\nExposure: ${words(weatherState.exposure.severity)}` : ''}`
```

Needs code: turn stored values into plain words, for example `const words = s => s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());`

#### I2-13 · The 🍖 icon

`client/src/components/DMSession.jsx:2051` · **Rewrite**

Now:

```js
`Hunger: ${survivalState.hunger_level || 'fed'} (${survivalState.days_without_food || 0}d without food)`
```

New:

```js
`Hunger: ${words(survivalState.hunger_level || 'fed')} · Days without food: ${survivalState.days_without_food || 0}`
```

Needs code: `words()`, as in I2-12.

#### I2-14 · The 💧 icon

`client/src/components/DMSession.jsx:2060` · **Rewrite**

Now:

```js
`Thirst: ${survivalState.thirst_level || 'hydrated'} (${survivalState.days_without_water || 0}d without water)`
```

New:

```js
`Thirst: ${words(survivalState.thirst_level || 'hydrated')} · Days without water: ${survivalState.days_without_water || 0}`
```

Needs code: `words()`, as in I2-12.

#### I2-15 · Each spell-slot level

`client/src/components/DMSession.jsx:2114` · **Rewrite**

Now:

```js
remaining > 0 ? `Click to use a level ${level} slot` : `No level ${level} slots remaining`
```

New:

```js
remaining > 0 ? `Spend a level ${level} spell slot` : `No level ${level} spell slots remain`
```

#### I2-16 · “Short Rest” button

`client/src/components/DMSession.jsx:2150` · **Rewrite**

Now:

> Ask the DM for a short rest (1 hour) — the DM narrates it and applies it: HP back through hit dice, warlock pact slots restored

New:

> Pause for a Short Rest (1 hour). Spend Hit Dice to regain hit points. Warlocks regain their Pact Magic slots.

#### I2-17 · “Long Rest” button

`client/src/components/DMSession.jsx:2170` · **Rewrite**

Now:

> Ask the DM for a long rest (8 hours) — the DM narrates it and applies it: HP and spell slots restored, all your spent hit dice back, exhaustion down one

New:

> Settle in for a Long Rest (8 hours). Regain your hit points, spell slots, and all spent Hit Dice, and ease exhaustion by one level.

#### I2-18 · “🎲 Your roll (optional):” label

`client/src/components/DMSession.jsx:2981` · **Rewrite**

Now:

> Optional. Roll your own dice; the DM will not re-roll or change these numbers.

New:

> Cast your own dice if you wish. The numbers you give will stand, never rolled again or changed.

#### I2-19 · Each combatant in the turn order

`client/src/components/CombatTracker.jsx:94` · **Remove**

Now:

```js
combatant.out ? `${combatant.name} — ${combatant.out}` : undefined
```

Repeats the words already on the chip.

#### I2-20 · “End Combat” button

`client/src/components/CombatTracker.jsx:134` · **Rewrite**

Now:

> End combat (manual fallback)

New:

> Call an end to the fight

A manual override. Show it only if players need it.

#### I2-21 · “Clear” button on the Roll math panel

`client/src/components/RollMathPanel.jsx:29` · **Rewrite**

Now:

> Clear the math log

New:

> Wipe the record of rolls

#### I2-22 · “▾” / “▸ {n}” button on the Roll math panel

`client/src/components/RollMathPanel.jsx:31` · **Rewrite**

Now:

```js
open ? 'Hide' : 'Show the roll math'
```

New:

```js
open ? 'Hide' : 'See how your rolls add up'
```

## I3 · Play — inventory, conditions, commissions and merchants panels

#### I3-1 · The holder badge on an item

`client/src/components/InventoryPanel.jsx:235` · **Rewrite**

Now:

```js
`Equipped by ${eq.holder} (${eq.slot})`
```

New:

```js
eq.slot === 'armor' ? `Worn by ${eq.holder}` : `In ${eq.holder}’s ${eq.slot === 'offHand' ? 'off hand' : 'main hand'}`
```

Needs code: replaces the stored slot name (mainHand).

#### I3-2 · “×” on an item

`client/src/components/InventoryPanel.jsx:284` · **Rewrite**

Now:

> Discard item

New:

> Discard this item

#### I3-3 · Each condition button

`client/src/components/ConditionPanel.jsx:151` · **Code unchanged**

Code unchanged. New descriptions: Appendix 6.

#### I3-4 · Each Exhaustion level, 1–6

`client/src/components/ConditionPanel.jsx:194` · **Code unchanged**

Code unchanged. New descriptions: Appendix 6.

#### I3-5 · “Cancel (forfeit {amount})” button

`client/src/components/CommissionsPanel.jsx:193` · **Rewrite**

Now:

> Cancel — deposit forfeit

New:

> Call off the order. Your deposit will not be returned.

#### I3-6 · “★” button on a merchant

`client/src/components/MerchantRelationshipsPanel.jsx:117` · **Rewrite**

Now:

```js
rel.favorited ? 'Unfavorite' : 'Favorite this merchant'
```

New:

```js
rel.favorited ? 'Remove from your favorites' : 'Count this merchant among your favorites'
```

## I4 · Play — Stats tab (campaign dashboard)

#### I4-1 · “⚙️” / “▲” button beside “Campaign Time”

`client/src/components/MetaGameDashboard.jsx:220` · **Rewrite**

Now:

> Time settings

New:

> Set how swiftly time passes

#### I4-2 · Each time-flow button

`client/src/components/MetaGameDashboard.jsx:248` · **Code unchanged**

Code unchanged. New descriptions: Appendix 7.

#### I4-3 · “×” on a queued activity

`client/src/components/MetaGameDashboard.jsx:370` · **Rewrite**

Now:

> Remove from queue

New:

> Strike this from your plans

#### I4-4 · Each earned achievement

`client/src/components/MetaGameDashboard.jsx:468` · **Rewrite**

Now:

```js
`${ach.description}${ach.rewards?.xp ? ` (+${ach.rewards.xp} XP)` : ''}${ach.rewards?.gold ? ` (+${ach.rewards.gold} gp)` : ''}`
```

New:

```js
[ach.description, [ach.rewards?.xp && `${ach.rewards.xp} experience`, ach.rewards?.gold && `${ach.rewards.gold} gold`].filter(Boolean).join(' and ')]
  .map((part, i) => part && (i ? `Reward: ${part}.` : part)).filter(Boolean).join(' ')
```

New descriptions: Appendix 8.

## J · Player journal

#### J-1 · “Edit” button on a fact

`client/src/components/PlayerJournalPage.jsx:892` · **Rewrite**

Now:

> Edit this fact

New:

> Correct this entry

## Appendix 1 — Species and variant hover texts

Only the changed texts are listed. Every other description already reads as part of the world and stays word for word. The older built-in fallback list was not in your file, so it is unchecked.

| Species or variant | New hover text |
|---|---|
| Halfling | Small, hardy folk who value home, hearth, and good food above glory. Halflings stand three to four feet tall, move quietly, and take unusual pleasure in the simple things — a warm fire, a full pantry, an evening of song. They endure hardship with a cheerfulness that surprises taller folk. |
| Black Dragonborn | Of chromatic blood. Black dragons are cruel, cunning, and most often wicked, lurking in swamps and marshlands. |
| Blue Dragonborn | Of chromatic blood. Blue dragons are vain, territorial, and most often wicked, ruling desert domains with lightning. |
| Brass Dragonborn | Of metallic blood. Brass dragons are talkative, friendly, and most often good, glad of conversation in desert lands. |
| Bronze Dragonborn | Of metallic blood. Bronze dragons are honorable, just, and most often good, found near coasts where they guard sailors. |
| Copper Dragonborn | Of metallic blood. Copper dragons are pranksters and jesters, most often good, who dwell in rocky hills and mountains. |
| Gold Dragonborn | Of metallic blood. Gold dragons are wise, noble, and most often good, the mightiest and most majestic of their metallic kin. |
| Green Dragonborn | Of chromatic blood. Green dragons are scheming, deceitful, and most often wicked, lurking in ancient forests. |
| Red Dragonborn | Of chromatic blood. Red dragons are proud, greedy, and most often wicked, the most feared of their chromatic kin. |
| Silver Dragonborn | Of metallic blood. Silver dragons are kind, protective, and most often good, often living among other folk in disguise. |
| White Dragonborn | Of chromatic blood. White dragons are savage, bestial, and most often wicked, hunting in frozen wastelands. |
| Human · Mark of Finding | House Tharashk’s mark, carried by humans (and half-orcs). Alone among the dragonmarks, Finding is borne by two peoples. |

## Appendix 2 — Glossary definitions

The weapon rules keep their rules wording; only the framing changed.

| Term | New text |
|---|---|
| Acid | Acid damage: Searing, corrosive liquids and the juices of a beast’s gut. |
| Bludgeoning | Bludgeoning damage: Blunt blows, crushing coils, and falls. |
| Cold | Cold damage: Freezing water and icy blasts. |
| Fire | Fire damage: Flame and unbearable heat. |
| Force | Force damage: Raw magic itself. |
| Lightning | Lightning damage: The searing crack of lightning. |
| Necrotic | Necrotic damage: Power that drains the life away. |
| Piercing | Piercing damage: Fangs, points, and anything that punctures. |
| Poison | Poison damage: Venom and toxic fumes. |
| Psychic | Psychic damage: Power that rends the mind. |
| Radiant | Radiant damage: Holy power and searing light. |
| Slashing | Slashing damage: Claws, blades, and anything that cuts. |
| Thunder | Thunder damage: A shattering blast of sound. |
| Ammunition | Ammunition: Each use spends ammunition. Loading weapons need a free hand to load. A ranged weapon in melee has Disadvantage on attack rolls within 5 ft of a hostile creature that can see you and isn’t Incapacitated. |
| Finesse | Finesse: Strike with Strength or Dexterity, as you choose, for attack and damage rolls. |
| Heavy | Heavy: You have Disadvantage on attack rolls with a Heavy weapon if it is a Melee weapon and your Strength score isn’t at least 13, or if it is a Ranged weapon and your Dexterity score isn’t at least 13. |
| Light | Light: Can be paired with another Light weapon to fight with two weapons. |
| Loading | Loading: You can make only one attack with it per action, Bonus Action, or Reaction, regardless of Extra Attack. |
| Range | Range: Short and long range in feet. Attacks beyond short range, up to long, have Disadvantage. |
| Reach | Reach: Adds 5 feet to your reach with this weapon. |
| Thrown | Thrown: Can be hurled as a ranged attack, using the listed range. |
| Two-handed | Two-handed: Takes both hands to wield. |
| Versatile | Versatile: Wield it in one hand or two. Its Versatile damage applies in two. |

## Appendix 3 — Class facts

| Class | New tooltip |
|---|---|
| Artificer | Hit Die: d8. Saving throws: Constitution, Intelligence. Primary ability: Intelligence. Casts spells through Intelligence. |
| Barbarian | Hit Die: d12. Saving throws: Strength, Constitution. Primary ability: Strength. No spellcasting. |
| Bard | Hit Die: d8. Saving throws: Dexterity, Charisma. Primary ability: Charisma. Casts spells through Charisma. |
| Blood Hunter | Hit Die: d10. Saving throws: Dexterity, Intelligence. Primary ability: Strength, Dexterity, Intelligence. No spellcasting. |
| Cleric | Hit Die: d8. Saving throws: Wisdom, Charisma. Primary ability: Wisdom. Casts spells through Wisdom. |
| Druid | Hit Die: d8. Saving throws: Intelligence, Wisdom. Primary ability: Wisdom. Casts spells through Wisdom. |
| Duelist | Hit Die: d10. Saving throws: Strength, Dexterity. Primary ability: Strength, Dexterity. No spellcasting. |
| Fighter | Hit Die: d10. Saving throws: Strength, Constitution. Primary ability: Strength, Dexterity. No spellcasting. |
| Monk | Hit Die: d8. Saving throws: Strength, Dexterity. Primary ability: Dexterity, Wisdom. No spellcasting. |
| Paladin | Hit Die: d10. Saving throws: Wisdom, Charisma. Primary ability: Strength, Charisma. Casts spells through Charisma. |
| Pugilist | Hit Die: d8. Saving throws: Strength, Constitution. Primary ability: Strength, Constitution. No spellcasting. |
| Ranger | Hit Die: d10. Saving throws: Strength, Dexterity. Primary ability: Dexterity, Wisdom. Casts spells through Wisdom. |
| Rogue | Hit Die: d8. Saving throws: Dexterity, Intelligence. Primary ability: Dexterity. No spellcasting. |
| Sorcerer | Hit Die: d6. Saving throws: Constitution, Charisma. Primary ability: Charisma. Casts spells through Charisma. |
| Spellshot | Hit Die: d8. Saving throws: Dexterity, Intelligence. Primary ability: Dexterity, Intelligence. Casts spells through Intelligence. |
| Warden | Hit Die: d10. Saving throws: Strength, Constitution. Primary ability: Constitution, Strength. No spellcasting. |
| Warlock | Hit Die: d8. Saving throws: Wisdom, Charisma. Primary ability: Charisma. Casts spells through Charisma. |
| Warlord | Hit Die: d8. Saving throws: Wisdom, Charisma. Primary ability: Charisma. No spellcasting. |
| Wizard | Hit Die: d6. Saving throws: Intelligence, Wisdom. Primary ability: Intelligence. Casts spells through Intelligence. |

## Appendix 4 — Subclass choices

| Class | Subclass | Choice | New tooltip |
|---|---|---|---|
| Artificer | Armorer | Armorer Model | Your calling asks this of you at level 3. |
| Barbarian | Path of the Wild Heart | Wild Heart Animal | Your calling asks this of you at level 3. |
| Barbarian | Path of the Wild Heart | Wild Heart Aspect | Your calling asks this of you at level 6. |
| Barbarian | Path of the Wild Heart | Wild Heart Power | Your calling asks this of you at level 14. |
| Barbarian | Path of the Storm Herald | Storm Environment | Your calling asks this of you at level 3. |
| Barbarian | Path of the Mountain | Pilgrimage Mountain | Your calling asks this of you at level 3. |
| Barbarian | Path of Giants | Giant Type | Your calling asks this of you at level 3. |
| Bard | College of Lore | Lore Bonus Skills | Your calling asks this of you. |
| Bard | College of Swords | Swords Fighting Style | Your calling asks this of you at level 3. |
| Bard | College of the Moon | Moon Lore Skill | Your calling asks this of you. |
| Bard | College of the Weaver | Weavers Attire Costume | Your calling asks this of you at level 3. |
| Blood Hunter | Order of the Profane Soul | Patron | Your calling asks this of you at level 3. |
| Cleric | Order Domain | Order Bonus Skill | Your calling asks this of you. |
| Cleric | Revelry Domain | Revel Trait | Your calling asks this of you at level 3. |
| Cleric | Knowledge Domain | Knowledge Skills | Your calling asks this of you. |
| Druid | Circle of the Land | Land Type | Your calling asks this of you. You may change it whenever you finish a Long Rest. |
| Druid | Circle of the Stars | Starry Constellation | Your calling asks this of you. You choose anew each time you take your Starry Form. |
| Druid | Circle of the Shepherd | Spirit Totem | Your calling asks this of you at level 3. |
| Druid | Circle of Sand | Spirit Form | Your calling asks this of you at level 3. |
| Fighter | Champion | Additional Fighting Style | Your calling asks this of you at level 7. |
| Fighter | Battle Master | Battle Master Maneuvers | Your calling asks this of you at level 3. |
| Fighter | Arcane Archer | Arcane Archer Lore Skill | Your calling asks this of you at level 3. |
| Fighter | Arcane Archer | Arcane Archer Lore Cantrip | Your calling asks this of you at level 3. |
| Fighter | Arcane Archer | Arcane Shot Options | Your calling asks this of you at level 3. |
| Fighter | Cavalier | Cavalier Bonus Proficiency | Your calling asks this of you at level 3. |
| Fighter | Samurai | Samurai Bonus Proficiency | Your calling asks this of you at level 3. |
| Fighter | Monster Hunter | Hunter Teachings Skills | Your calling asks this of you at level 3. |
| Fighter | Monster Hunter | Quarry Type | Your calling asks this of you at level 3. |
| Fighter | Monster Hunter | Hunter Exotic Language | Your calling asks this of you at level 3. |
| Fighter | Banneret | Envoy Skill | Your calling asks this of you. |
| Fighter | Islander | Island Dweller Tool | Your calling asks this of you at level 3. |
| Fighter | Islander | Elemental Strength Type | Your calling asks this of you at level 10. |
| Monk | Warrior of the Kensei | Kensei Weapons | Your calling asks this of you. Choose two weapon types, and one more at levels 6, 11, and 17. Each must be a simple or martial weapon without the Heavy or Special property; the longbow is allowed. |
| Paladin | Oath of the Noble Genies | Splendor Skill | Your calling asks this of you. |
| Ranger | Beast Master | Primal Beast Statblock | Your calling asks this of you. |
| Ranger | Fey Wanderer | Otherworldly Glamour Skill | Your calling asks this of you. |
| Ranger | Hunter | Hunters Prey | Your calling asks this of you. You may change it whenever you finish a Short or Long Rest. |
| Ranger | Hunter | Defensive Tactics | Your calling asks this of you. You may change it whenever you finish a Short or Long Rest. |
| Rogue | Mastermind | Mastermind Gaming Set | Your calling asks this of you. Choose one gaming set. |
| Rogue | Mastermind | Mastermind Languages | Your calling asks this of you. Choose two languages. |
| Rogue | Scion of the Three | Dread Allegiance | Your calling asks this of you. You may change it whenever you finish a Long Rest. |
| Sorcerer | Draconic Sorcery | Draconic Affinity | Your calling asks this of you. |
| Sorcerer | Divine Soul | Divine Affinity | Your calling asks this of you. It decides which affinity spell you gain. |
| Sorcerer | Planar Magic | Planar Affinity | Your calling asks this of you at level 3. |
| Warlock | Fiend Patron | Fiendish Resilience Type | Your calling asks this of you. |
| Warlock | The Ancient Dragon | Dragon Patron Type | Your calling asks this of you at level 3. |
| Warlord | Paragon's Presence | Fighting Style | Your calling asks this of you at level 3. |
| Wizard | Diviner | Third Eye Benefit | Your calling asks this of you. |
| Wizard | Bladesinger | Bladesinger Skill | Your calling asks this of you. |
| Wizard | Runecrafter | Runic Empowerment Runes | Your calling asks this of you at level 3. |
| Warden | Grey Watchman | Battle Maneuvers | Your calling asks this of you at level 3. |
| Magus | The Primordial Seal | Elemental Alignment | Your calling asks this of you at level 7. |
| Scholar | Tactician | Tactician Fighting Style | Your calling asks this of you at level 3. |
| Duelist | The Blade | Additional Fighting Style | Your calling asks this of you at level 6. |

## Appendix 5 — Ability scores

| Ability | New text |
|---|---|
| Strength | Raw might: melee attack and damage rolls, how much you can carry, Athletics (climbing, jumping, swimming), and forcing open doors or breaking objects. |
| Dexterity | Agility and aim: ranged attacks, Armor Class in light armor, initiative, Acrobatics, Sleight of Hand, and Stealth. |
| Constitution | Endurance: hit points per level, holding concentration on spells under duress, and resisting poison, disease, and exhaustion. |
| Intelligence | Learning and reason: Wizard and Artificer spellcasting; Arcana, History, Investigation, Nature, and Religion checks. |
| Wisdom | Awareness and instinct: Cleric, Druid, and Ranger spellcasting; Animal Handling, Insight, Medicine, Perception, and Survival. |
| Charisma | Force of presence: Bard, Sorcerer, Warlock, and Paladin spellcasting; Deception, Intimidation, Performance, and Persuasion. |

## Appendix 6 — Conditions

If the AI is also fed these texts from conditions.js, keep its copy as it was or retest it.

| Condition | New text |
|---|---|
| Blinded | The world has gone dark. Cannot see, and fails any check that needs sight. Attacks against have Advantage; attacks made have Disadvantage. |
| Charmed | Under another’s sway. Cannot attack the charmer, who has Advantage on social checks against the charmed. |
| Deafened | The world has gone silent. Cannot hear, and fails any check that needs hearing. |
| Frightened | Gripped by fear. Disadvantage on ability checks and attacks while the source of fear is in line of sight. Cannot willingly move closer to it. |
| Grappled | Held fast. Speed becomes 0. Ends if the grappler is Incapacitated or the two are forced apart. |
| Incapacitated | Unable to act. Cannot take actions or reactions. |
| Invisible | Hidden from every eye. Cannot be seen without magic or a special sense. Attacks made have Advantage; attacks against have Disadvantage. |
| Paralyzed | Locked rigid. Incapacitated, unable to move or speak. Strength and Dexterity saves automatically fail. Attacks against have Advantage, and melee hits are automatically critical. |
| Petrified | Turned to stone. Weighs ten times as much and does not age. Incapacitated and unaware. Resistance to all damage; immune to poison and disease. |
| Poisoned | Sick with venom. Disadvantage on attack rolls and ability checks. |
| Prone | Down on the ground. Disadvantage on attack rolls. Melee attacks against have Advantage; ranged attacks against have Disadvantage. Rising takes half of movement. |
| Restrained | Bound or entangled. Speed becomes 0. Attacks made have Disadvantage; attacks against have Advantage. Disadvantage on Dexterity saves. |
| Stunned | Reeling. Incapacitated, unable to move, and able to speak only falteringly. Strength and Dexterity saves automatically fail. Attacks against have Advantage. |
| Unconscious | Lost to the world. Incapacitated and unaware, unable to move or speak. Drops whatever is held and falls Prone. Strength and Dexterity saves automatically fail. Attacks against have Advantage, and melee hits are automatically critical. |
| Exhaustion 1 | Weary. Disadvantage on ability checks. |
| Exhaustion 2 | Flagging. Speed halved. |
| Exhaustion 3 | Spent. Disadvantage on attack rolls and saving throws. |
| Exhaustion 4 | Failing. Hit point maximum halved. |
| Exhaustion 5 | Unable to go on. Speed reduced to 0. |
| Exhaustion 6 | Death. |

## Appendix 7 — Time flow

| Button | New text |
|---|---|
| Real-Time | For each hour that passes for you, 1 hour passes in the world. |
| Leisurely | For each hour that passes for you, 4 hours pass in the world. |
| Normal | For each hour that passes for you, 8 hours pass in the world. |
| Fast | For each hour that passes for you, 12 hours pass in the world. |
| Montage | For each hour that passes for you, a full day passes in the world. |

## Appendix 8 — Achievements

| Achievement | New text |
|---|---|
| First Blood | See your first fight through to its end. Reward: 50 experience. |
| Battle Hardened | See 10 fights through to their end. Reward: 200 experience and 50 gold. |
| Dragon Slayer | Defeat a dragon in battle. Reward: 500 experience and 200 gold. |
| Survivor | Live through a deadly fight. Reward: 100 experience. |
| Wanderer | Set foot in 5 different places. Reward: 75 experience. |
| Cartographer | Set foot in 10 different places. Reward: 200 experience and 50 gold. |
| Trailblazer | Discover a hidden place. Reward: 100 experience. |
| Diplomat | Earn Friendly standing with 3 different factions. Reward: 150 experience and 100 gold. |
| Silver Tongue | Win anyone over to an Allied disposition. Reward: 100 experience. |
| Faction Champion | Complete a faction’s quest. Reward: 200 experience. |
| First Gold | Gather 100 gold pieces. Reward: 50 experience. |
| Treasure Hunter | Find treasure on 5 adventures. Reward: 150 experience and 75 gold. |
| Chapter One | Carry a quest forward to its next stage. Reward: 75 experience. |
| Hero's Journey | Complete a main quest. Reward: 500 experience and 200 gold. |
| Side Tracked | Complete 3 side quests. Reward: 150 experience and 50 gold. |
| Fellowship | Welcome your first companion. Reward: 75 experience. |
| Band of Brothers | Gather 3 companions. Reward: 200 experience. |
| Loyal Friend | Earn a companion’s Devoted loyalty. Reward: 300 experience. |
| Keeper of Secrets | Uncover a companion’s hidden secret. Reward: 150 experience. |
| First Session | See your first adventure to its close. Reward: 25 experience. |
| Veteran | See 10 adventures to their close. Reward: 300 experience and 100 gold. |
| Rising Power | Gain a level for the first time. Reward: 50 experience. |

## Outside the tooltips: page text that breaks the same rule

Not changed. These are labels and sentences printed on the page.

| Where | Words that break the rule |
|---|---|
| Stage 4 and Stage 6 ledes | “edit mode”, “finals recompute”, “Committing flips this draft” |
| Spellbook, rest and AI status lines | “priced by the server”, “the DM’s short rest … (hit dice only)”, “Local model (Ollama)”, “AI Offline” |
| Creator help lines | “from Eberron”, “not from a fixed list”, “No gold modifier recorded”, “Free text” |
| Party builder | “NPC profile”, and “Race” where the rest of the app says “species” |
| Labels | “DM: spellbook status”, “Bank” and “Clear bank”, “Roll math”, the achievement title “First Session” |

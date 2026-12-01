# Current tooltips

Every tooltip in the app, word for word, as of v1.0.232 (commit `2d16dd1`, 2026-11-29). Nothing in the app was changed to make this list.

## The rewrite standard

The immersion rule, confirmed and scoped by Zach on 2026-11-29: player-facing copy shows the rules the player needs where they are necessary, in full. It never shows provenance, ruleset labels, or computing language.

## Counts

A tooltip is counted once per place in the code, even when it repeats for every item in a list. “No player sees” counts the places that nothing in the game reaches today; each one says why.

| Group | Screen or stage | `?` marks | Hover texts | Glossary marks | Total | No player sees |
|---|---|---|---|---|---|---|
| A | Roster (the first screen) | 0 | 2 | 0 | 2 | 0 |
| B1 | Creator, Stage 1 — Origin & Identity | 14 | 3 | 6 | 23 | 1 |
| B2 | Creator, Stage 2 — Class & Calling | 7 | 0 | 3 | 10 | 1 |
| B3 | Creator, Stage 3 — Past & Path | 6 | 0 | 3 | 9 | 2 |
| B4 | Creator, Stage 4 — Abilities, Skills, & Spells | 12 | 0 | 2 | 14 | 1 |
| B5 | Creator, Stage 5 — Gear & Story | 3 | 1 | 0 | 4 | 1 |
| B6 | Creator, Stage 6 — Review & Commit | 2 | 0 | 2 | 4 | 1 |
| C | The Prelude | 0 | 6 | 0 | 6 | 2 |
| D | App frame (every screen after a character is opened) | 0 | 4 | 0 | 4 | 0 |
| E1 | Character sheet — header, overview and spells | 0 | 11 | 0 | 11 | 0 |
| E2 | Character sheet — wizard spellbook | 9 | 22 | 0 | 31 | 0 |
| E3 | Character sheet — inventory | 0 | 6 | 0 | 6 | 0 |
| F | Level-up | 0 | 2 | 0 | 2 | 0 |
| G1 | Companions | 0 | 7 | 0 | 7 | 0 |
| G2 | Party builder (creating or recruiting a companion) | 0 | 8 | 0 | 8 | 0 |
| H | NPC generator | 0 | 2 | 0 | 2 | 2 |
| I1 | Play — session setup | 0 | 1 | 0 | 1 | 0 |
| I2 | Play — the session screen | 0 | 22 | 0 | 22 | 0 |
| I3 | Play — inventory, conditions, commissions and merchants panels | 0 | 6 | 0 | 6 | 0 |
| I4 | Play — Stats tab (campaign dashboard) | 0 | 4 | 0 | 4 | 0 |
| J | Player journal | 0 | 1 | 0 | 1 | 0 |
| | **Creator (B1–B6)** | 44 | 4 | 16 | 64 | 7 |
| | **Everywhere else** | 9 | 104 | 0 | 113 | 4 |
| | **All** | 53 | 108 | 16 | 177 | 11 |

Groups follow the order a player meets them: roster, creator, Prelude, then the app around a finished character, then play.

## How to read an entry

- **`?` mark**: a round button that shows its text on hover, focus or tap. Screen readers call it “About this choice”.
- **Hover text**: the browser’s own tooltip. It does not show on touch screens.
- **Glossary mark**: a `?` that defines the damage types and weapon properties in the text beside it.
- **Text** is copied by a program from the code. **Text (template)** is the code itself, when the words change with the situation; the variables are named and one example is worked out.
- **Page description beside it**: quoted lines are on the page, checked against the code; `{…}` is a value that changes. Unquoted lines describe what prints there. Rewrites should not repeat either.
- The stage ledes (the paragraph at the top of each creator stage) are page text too:
  - Stage 1: “Who you are and where you are from — one step, because your name, your face, and your people belong together.”
  - Stage 2: “Pick a class. If it chooses a subclass at level 1, you pick that here too — the rest wait until you reach that level. Nothing here is pre-picked: every picker starts empty, so what you see is what you chose.”
  - Stage 3: “Pick a theme — the life your character lived before adventuring. A theme is a fixed package: two signature skills, a level-1 theme ability, one origin feat, a fixed ability-score increase, and a starting-gold modifier. Nothing here is pre-picked: every picker starts empty.”
  - Stage 4: “Set your ability scores, then the skills, tools, languages, and spells that follow from them. Scores are set at creation and editable later in edit mode — finals recompute, and a Constitution change re-runs the hit-point rule. Nothing here is pre-picked: every picker starts empty.”
  - Stage 5: “Choose your starting equipment — your class's gear, or gold to buy your own — and then describe who your character is. Your equipment choice is final once you create your character; what you write about yourself can be changed later. Nothing is chosen for you: every option and every story field starts empty.”
  - Stage 6: “The last look, with nowhere to hide a mistake. Check every section — each one jumps back to the stage that owns it — then commit once.” Then “Committing flips this draft to an active character on the roster.” (when editing: “Editing changes definition only.”)

## A · Roster (the first screen)

The player’s list of characters.

#### A-1 · “AI Behavior” button

- **Where:** `client/src/components/creator/HomeFlow.jsx:277` — hover text
- **Attaches to:** “AI Behavior” button
- **Shows when:** Always
- **Text:**

> Phase 4a diagnostic surface — captured prompts, signals, prompt-shape accounting

- **Page description beside it:** None.

#### A-2 · “Edit” button on a character card

- **Where:** `client/src/components/creator/HomeScreenV2.jsx:117` — hover text
- **Attaches to:** “Edit” button on a character card
- **Shows when:** The character is finished (not a draft)
- **Text:**

> Edit in creator — definition only; level, XP, inventory, and gold are preserved

- **Page description beside it:** None.

## B1 · Creator, Stage 1 — Origin & Identity

#### B1-1 · “Species” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:428` — `?` mark
- **Attaches to:** “Species” label
- **Shows when:** Always
- **Text:**

> Your people: the body, senses, and traits you were born with. Your species sets your starting traits, languages, and speed, and which ancestry feats you can choose.

- **Page description beside it:** Before a pick: none. After: the species’ name and description, then size, speed, languages, ability increases and traits.

#### B1-2 · Each species chip

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:447` — hover text
- **Attaches to:** Each species chip
- **Shows when:** A species that can’t be played: the fixed sentence. Any other: its description, until it is chosen (a chosen chip has no hover text)
- **Text (template):**

```
grayed ? grayedNote : (raceId === s.id ? undefined : s.description)
```

- **Variables:** `grayed` = this species can’t be played; `grayedNote` = the fixed sentence “You can meet this species in the world, but you can't play one yet.”; `s.description` = the species description.
- **Example:**

> (Goblin) You can meet this species in the world, but you can't play one yet.

- **Page description beside it:** None for an unchosen species. Once chosen, the same description prints below the picker.
- **Note:** All 29 texts: Appendix 1.

#### B1-3 · “Mixed Ancestry” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:459` — `?` mark
- **Attaches to:** “Mixed Ancestry” label
- **Shows when:** Mixed Ancestry is off
- **Text:**

> Born of two peoples: choose two parent species and build your heritage from the traits of both. This replaces choosing a single species.

- **Page description beside it:**

  - None while the tooltip shows. Once Mixed Ancestry is on, the tooltip goes away and the page says:
  - “Pick two parent species, then their traits. Your size comes from either parent, your speed is 30 ft unless a trait raises it, and your ancestry feat below comes from either parent's list.”
  - “You have 7 points to spend across both parents' traits. Each trait costs the points shown next to it — stronger traits cost more. You can spend up to 11 if you give up your theme's origin feat (below). Size never changes your speed.”

#### B1-4 · “Mixed Ancestry” chip

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:467` — hover text
- **Attaches to:** “Mixed Ancestry” chip
- **Shows when:** The character came from the Prelude
- **Not reachable today:** No screen opens the creator in this mode today.
- **Text (template):**

```
isHandoff ? 'Your species was fixed by the Prelude.' : undefined
```

- **Variables:** `isHandoff` = the creator was opened to finish a Prelude character.
- **Example:**

> Your species was fixed by the Prelude.

- **Page description beside it:** None.

#### B1-5 · Each trait in a parent’s trait list

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:538` — glossary `?` mark
- **Attaches to:** Each trait in a parent’s trait list
- **Shows when:** Mixed Ancestry is on, two parents are chosen, and the trait names a damage type or weapon property
- **Text (template):**

```
glossaryFor(tr.description)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Dwarven Resilience) Poison damage: Toxic gas, venom.

- **Appears on 2 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** “{trait name} — {cost} powers — {trait description}”

#### B1-6 · “Versatile origin feat (Mixed Ancestry trait)” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:610` — `?` mark
- **Attaches to:** “Versatile origin feat (Mixed Ancestry trait)” label
- **Shows when:** Mixed Ancestry is on and the Human Versatile trait is taken
- **Text:**

> This feat must be different from the one your theme gives you.

- **Page description beside it:**

  - Before a pick: none. After: the feat’s effect. On a clash:
  - “This feat is already your theme's origin feat — the Versatile feat must be a different origin feat. Pick another one above.”

#### B1-7 · The chosen Versatile feat’s effect (Mixed Ancestry)

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:635` — glossary `?` mark
- **Attaches to:** The chosen Versatile feat’s effect (Mixed Ancestry)
- **Shows when:** A feat is chosen whose effect names a term
- **Text (template):**

```
glossaryFor(originFeatByKey(mixedRecord.versatileFeat)?.effect)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Energy Affinity) Psychic damage: Mind-rending energy. Radiant damage: Holy energy, searing radiation. Necrotic damage: Life-draining energy.

- **Appears on 1 text a player can reach:** listed in Appendix 2.
- **Page description beside it:** The feat’s effect.

#### B1-8 · Each trait in the chosen species’ list

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:662` — glossary `?` mark
- **Attaches to:** Each trait in the chosen species’ list
- **Shows when:** A species is chosen and the trait names a term
- **Text (template):**

```
glossaryFor(t)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Tiefling) Fire damage: Flames, unbearable heat.

- **Appears on 4 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** The trait text.

#### B1-9 · “Extra language” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:672` — `?` mark
- **Attaches to:** “Extra language” label
- **Shows when:** The species grants a language of choice
- **Text:**

> Your species lets you learn a language of your choice.

- **Page description beside it:** Before a pick: none. After: the language’s name and description.

#### B1-10 · “Size” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:707` — `?` mark
- **Attaches to:** “Size” label
- **Shows when:** The species offers a choice of size (Human)
- **Text:**

> Your size decides which spaces you can fit through and which creatures you can grapple. It never changes your speed.

- **Page description beside it:**

  - Until a size is picked:
  - “No size picked yet — that is fine for a draft; the species' usual size applies until you pick one.”

#### B1-11 · “Versatile — an origin feat of your choice” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:729` — `?` mark
- **Attaches to:** “Versatile — an origin feat of your choice” label
- **Shows when:** Human, not mixed
- **Text:**

> This feat is in addition to the one your theme gives you, and must be different from it.

- **Page description beside it:**

  - Before a pick: none. After: the feat’s effect. On a clash:
  - “This feat is already your theme's origin feat — the Versatile feat must be a different origin feat. Pick another one above.”

#### B1-12 · The chosen Versatile feat’s effect

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:749` — glossary `?` mark
- **Attaches to:** The chosen Versatile feat’s effect
- **Shows when:** A feat is chosen whose effect names a term
- **Text (template):**

```
glossaryFor(originFeatByKey(versatileFeatKey).effect)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Energy Affinity) Psychic damage: Mind-rending energy. Radiant damage: Holy energy, searing radiation. Necrotic damage: Life-draining energy.

- **Appears on 1 text a player can reach:** listed in Appendix 2.
- **Page description beside it:** The feat’s effect.

#### B1-13 · “Spellcasting ability” label (Versatile: Magic Initiate)

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:778` — `?` mark
- **Attaches to:** “Spellcasting ability” label (Versatile: Magic Initiate)
- **Shows when:** The Versatile feat is Magic Initiate and a spell list is chosen
- **Text:**

> This ability sets the attack bonus and save DC of this feat's spells.

- **Page description beside it:** None at this label. The feat’s effect prints above, under the Versatile picker: see the Magic Initiate text in Appendix 2.

#### B1-14 · “Cantrips (choose 2)” label (Versatile: Magic Initiate)

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:792` — `?` mark
- **Attaches to:** “Cantrips (choose 2)” label (Versatile: Magic Initiate)
- **Shows when:** As above
- **Text:**

> These come from the feat and don't count against your class's cantrips. Whenever you gain a level, you can replace one of this feat's spells with another of the same level from the same list.

- **Page description beside it:** None for the label; each cantrip row prints its own description. The feat’s effect prints above (Appendix 2).

#### B1-15 · “Variant” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:895` — `?` mark
- **Attaches to:** “Variant” label
- **Shows when:** The species has variants
- **Text:**

> A branch of your species, with traits of its own.

- **Page description beside it:**

  - Before a pick: none, except for species with dragonmarks:
  - “The variants named “Mark of …” are dragonmarks, from Eberron: a dragonmark is a magical sigil that appears on the skin of certain bloodlines and grants innate magic. Each one ties you to the dragonmarked house that bears it:”
  - (then the marks and their houses). After a pick: the variant’s description and traits.

#### B1-16 · Each variant chip

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:907` — hover text
- **Attaches to:** Each variant chip
- **Shows when:** The variant is not chosen and its species can be played
- **Text (template):**

```
speciesDeferred || subrace === v.name ? undefined : v.description
```

- **Variables:** `speciesDeferred` = the species can’t be played yet; `v.description` = the variant’s description.
- **Example:**

> (Mountain Dwarf) Strong and hardy warriors who live in mountain strongholds. Known for martial prowess and armor crafting.

- **Page description beside it:** None for an unchosen variant. Once chosen, the same description prints below the picker.
- **Note:** All texts: Appendix 1.

#### B1-17 · Each trait of the chosen variant

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:931` — glossary `?` mark
- **Attaches to:** Each trait of the chosen variant
- **Shows when:** A variant is chosen and the trait names a term
- **Text (template):**

```
glossaryFor(t)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Red Dragonborn) Fire damage: Flames, unbearable heat.

- **Appears on 20 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** The trait text.

#### B1-18 · “Where are you from?” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:943` — `?` mark
- **Attaches to:** “Where are you from?” label
- **Shows when:** Always
- **Text:**

> The world your character comes from. It stays part of who you are, even in the Forgotten Realms.

- **Page description beside it:** Before a pick: none. After: the setting’s description.

#### B1-19 · “Region” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:980` — `?` mark
- **Attaches to:** “Region” label
- **Shows when:** Always
- **Text:**

> Where you grew up or lived.

- **Page description beside it:**

  - One of three help lines:
  - “Pick a region — or Other to type your own.”
  - “Typed exactly as you write it — the DM reads this and treats it as a real place.”
  - “Free text. Examples only, not a list to pick from.”
  - After a pick from the list: the region’s description.

#### B1-20 · “Gender” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:1116` — `?` mark
- **Attaches to:** “Gender” label
- **Shows when:** Always
- **Text:**

> How people in the world refer to you.

- **Page description beside it:** None.

#### B1-21 · “Ancestry feat” label

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:1151` — `?` mark
- **Attaches to:** “Ancestry feat” label
- **Shows when:** Always
- **Text:**

> An ancestry feat is a small talent that comes with your ancestry. Your species decides which ones you can choose.

- **Page description beside it:** Before a pick: none. After: the feat’s description.

#### B1-22 · The chosen ancestry feat’s description

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:1202` — glossary `?` mark
- **Attaches to:** The chosen ancestry feat’s description
- **Shows when:** A feat is chosen whose description names a term
- **Text (template):**

```
glossaryFor(selectedFeat.description || selectedFeat.desc)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Mourner's Gift) Necrotic damage: Life-draining energy.

- **Appears on 4 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** The feat’s description.

#### B1-23 · Each sub-choice label of an ancestry feat (for example “Choose a skill”)

- **Where:** `client/src/components/creator-next/Stage1OriginIdentity.jsx:1289` — `?` mark
- **Attaches to:** Each sub-choice label of an ancestry feat (for example “Choose a skill”)
- **Shows when:** The chosen ancestry feat has a sub-choice
- **Text:**

> This choice decides exactly what your ancestry feat gives you.

- **Page description beside it:**

  - When more than one is picked:
  - “Pick {count} — each one different.”
  - After a pick: the option’s description, when it has one. The feat’s own description prints above.

## B2 · Creator, Stage 2 — Class & Calling

#### B2-1 · “Class” label

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:529` — `?` mark
- **Attaches to:** “Class” label
- **Shows when:** Always
- **Text:**

> Your class decides how you fight, what magic you have, and what you learn as you gain levels. Grayed-out classes can't be chosen yet.

- **Page description beside it:** Before a pick: none. After: the class description.

#### B2-2 · The end of the class description

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:541` — `?` mark
- **Attaches to:** The end of the class description
- **Shows when:** A class is chosen
- **Text (template):**

```
factsTip
```

- **Variables:** `factsTip` joins: “Hit die d{hitDie}.” + “Saving throws: {saves}.” + “Primary ability: {abilities}.” + “Spellcasting ({ability}).” or “No spellcasting.”.
- **Example:**

> (Cleric) Hit die d8. Saving throws: Wis, Cha. Primary ability: Wis. Spellcasting (Wis).

- **Page description beside it:** The class description (Appendix 3 prints it beside the facts).
- **Note:** All classes: Appendix 3.

#### B2-3 · “Subclass (calling)” label

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:547` — `?` mark
- **Attaches to:** “Subclass (calling)” label
- **Shows when:** The subclass picker shows: a level-1 Warlord, or a character being edited who has reached subclass level
- **Text:**

> A path within your class, with features of its own.

- **Page description beside it:** Before a pick: none. After: “{subclass} takes effect at level {level} — {subclass description}”.

#### B2-4 · The chosen subclass’s description

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:582` — glossary `?` mark
- **Attaches to:** The chosen subclass’s description
- **Shows when:** A subclass is chosen whose description names a term
- **Text (template):**

```
glossaryFor(subclassEntry.description)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Forge Domain) Fire damage: Flames, unbearable heat.

- **Appears on 5 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** “{subclass} takes effect at level {level} — {subclass description}”

#### B2-5 · “God” label

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:590` — `?` mark
- **Attaches to:** “God” label
- **Shows when:** Cleric or Paladin
- **Text:**

> The god you serve, or None. This is the same faith you set at Stage 5, and it changes none of your abilities.

- **Page description beside it:** Before a pick: none. After: the god’s description, domain and alignment.

#### B2-6 · “Eldritch Invocation” label

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:613` — `?` mark
- **Attaches to:** “Eldritch Invocation” label
- **Shows when:** Warlock at level 1
- **Text:**

> You know one Eldritch Invocation at level 1 and learn more as you gain levels. Some later invocations require a particular Pact.

- **Page description beside it:** Before a pick: none. After: the invocation’s description.

#### B2-7 · The chosen invocation’s description

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:621` — glossary `?` mark
- **Attaches to:** The chosen invocation’s description
- **Shows when:** An invocation is chosen whose description names a term
- **Never appears today:** no text that reaches this place names a term that needs defining (every entry checked).
- **Text (template):**

```
glossaryFor(selectedPact.description)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Page description beside it:** The invocation’s description.

#### B2-8 · “Fighting style” label

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:631` — `?` mark
- **Attaches to:** “Fighting style” label
- **Shows when:** The character can choose a fighting style
- **Text:**

> A way of fighting you specialize in. Choose one that suits the weapons and armor you plan to use.

- **Page description beside it:** Before a pick: none. After: the style’s effect.

#### B2-9 · The chosen fighting style’s effect

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:647` — glossary `?` mark
- **Attaches to:** The chosen fighting style’s effect
- **Shows when:** A style is chosen whose effect names a term
- **Text (template):**

```
glossaryFor(selectedStyle.effect)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Thrown Weapon Fighting) Thrown: Can be thrown as a ranged attack; uses the listed range.

- **Appears on 4 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** The style’s effect.

#### B2-10 · Each subclass choice’s label (for example “Land Type”)

- **Where:** `client/src/components/creator-next/Stage2ClassCalling.jsx:661` — `?` mark
- **Attaches to:** Each subclass choice’s label (for example “Land Type”)
- **Shows when:** The chosen subclass asks for a choice
- **Text (template):**

```
subclassChoiceTip(ch)
```

- **Variables:** `subclassChoiceTip(ch)` = “Your subclass asks for this choice” + “ at level {level}” when the choice has a level + “.” + one extra rule sentence for nine choices.
- **Example:**

> (Circle of the Land) Your subclass asks for this choice. You can change it whenever you finish a Long Rest.

- **Page description beside it:**

  - None, except for choices without a fixed list:
  - “This choice is recorded in words, not from a fixed list — note it at Review.”
- **Note:** All 54 choices: Appendix 4.

## B3 · Creator, Stage 3 — Past & Path

#### B3-1 · “Signature skills” label

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:336` — `?` mark
- **Attaches to:** “Signature skills” label
- **Shows when:** A theme is chosen
- **Text:**

> You start proficient in both skills. If your class also offers one of them, you choose a different class skill instead.

- **Page description beside it:** The two skill names only.

#### B3-2 · The level-1 theme ability’s text

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:347` — glossary `?` mark
- **Attaches to:** The level-1 theme ability’s text
- **Shows when:** The ability names a term
- **Never appears today:** no text that reaches this place names a term that needs defining (every entry checked).
- **Text (template):**

```
glossaryFor([l1Ability.mechanics, l1Ability.description])
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Page description beside it:** “{ability} — {mechanics}”, then its description.

#### B3-3 · The theme’s origin feat text

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:364` — glossary `?` mark
- **Attaches to:** The theme’s origin feat text
- **Shows when:** The feat’s effect names a term
- **Never appears today:** no text that reaches this place names a term that needs defining (every entry checked).
- **Text (template):**

```
glossaryFor(featEffectOf(theme))
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Page description beside it:** “{feat} — {the feat’s effect}”

#### B3-4 · “Starting gold” label

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:394` — `?` mark
- **Attaches to:** “Starting gold” label
- **Shows when:** A theme is chosen
- **Text:**

> This applies if you take gold instead of your class's gear at Stage 5.

- **Page description beside it:**

  - The theme’s change to starting gold, or:
  - “No gold modifier recorded for this theme.”

#### B3-5 · Each level 5, 11 and 17 ability in “Full theme preview — levels 1, 5, 11, and 17”

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:416` — glossary `?` mark
- **Attaches to:** Each level 5, 11 and 17 ability in “Full theme preview — levels 1, 5, 11, and 17”
- **Shows when:** The preview is open and the ability names a term
- **Text (template):**

```
glossaryFor([ability.mechanics, ability.description])
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Hermit, level 17) Psychic damage: Mind-rending energy.

- **Appears on 5 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:**

  - “Everything this theme grants as you level, so you can plan the build ahead — nothing here is a choice, it all comes with the theme.”
  - “{ability} — {mechanics}”, then its description.

#### B3-6 · The theme’s path-choice label: “Military Rank”, “Chosen Biome”, “Guild Trade”, “Region of Seclusion”, “Home City”, “Order Type” or “Home Region”

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:441` — `?` mark
- **Attaches to:** The theme’s path-choice label: “Military Rank”, “Chosen Biome”, “Guild Trade”, “Region of Seclusion”, “Home City”, “Order Type” or “Home Region”
- **Shows when:** The theme has a path choice (Soldier, Outlander, Guild Artisan, Hermit, City Watch, Knight of the Order, Folk Hero, Urchin)
- **Text:**

> Where you lived this part of your life, or the order you swore to. It shapes your story; it changes none of your theme's skills, feat, or ability increase.

- **Page description beside it:** Before a pick: none. After: the option’s description, when it has one.
- **Note:** The same sentence shows for a rank, a biome, a guild trade, a region, a city and an order.

#### B3-7 · The theme’s second-choice label: “Active Duty” (Soldier)

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:462` — `?` mark
- **Attaches to:** The theme’s second-choice label: “Active Duty” (Soldier)
- **Shows when:** The theme has a second choice
- **Text:**

> Another detail of your past. It shapes your story; it changes none of your theme's skills, feat, or ability increase.

- **Page description beside it:** Before a pick: none. After: the option’s description, when it has one.

#### B3-8 · “Spellcasting ability” label (Magic Initiate)

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:494` — `?` mark
- **Attaches to:** “Spellcasting ability” label (Magic Initiate)
- **Shows when:** The theme’s feat is Magic Initiate
- **Text:**

> This ability sets the attack bonus and save DC of this feat's spells.

- **Page description beside it:**

  - None at this label. Above:
  - “{list} spell list — two cantrips and one level-1 spell, all from this list.”
  - and the feat’s effect under “Origin feat” (Appendix 2).

#### B3-9 · “Cantrips (choose 2)” label (Magic Initiate)

- **Where:** `client/src/components/creator-next/Stage3PastPath.jsx:503` — `?` mark
- **Attaches to:** “Cantrips (choose 2)” label (Magic Initiate)
- **Shows when:** The theme’s feat is Magic Initiate
- **Text:**

> These come from the feat and don't count against your class's cantrips.

- **Page description beside it:** None for the label; each cantrip row prints its own description. Above: the spell-list line and the feat’s effect, as in the entry before this one.

## B4 · Creator, Stage 4 — Abilities, Skills, & Spells

#### B4-1 · “Ability scores” heading

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:915` — `?` mark
- **Attaches to:** “Ability scores” heading
- **Shows when:** Always
- **Text:**

> No score can be higher than 18 at level 1.

- **Page description beside it:** None about the cap until a score goes over 18; a warning then prints.

#### B4-2 · “Generation method” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:920` — `?` mark
- **Attaches to:** “Generation method” label
- **Shows when:** Always
- **Text:**

> Point Buy: spend 27 points to raise your scores from 8, up to 15. Standard Array: assign 15, 14, 13, 12, 10, and 8. Manual: enter your own scores, from 3 to 18. If you switch, scores the new method doesn't allow are reset.

- **Page description beside it:**

  - Point Buy only:
  - “Costs: 8 free, 9 → 1, 10 → 2, 11 → 3, 12 → 4, 13 → 5, 14 → 7, 15 → 9.”
  - Standard Array only:
  - “Unassigned array values: {values}. Each value is used once.”
  - Manual: none.

#### B4-3 · Each ability name in the score table (6 rows)

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:975` — `?` mark
- **Attaches to:** Each ability name in the score table (6 rows)
- **Shows when:** Always
- **Text (template):**

```
ABILITY_SCORES[ab]?.description || ''
```

- **Variables:** `ABILITY_SCORES[ab].description` = the ability’s text in client/src/data/references.js.
- **Example:**

> (Strength) Melee attack and damage rolls, carrying capacity, Athletics (climbing, jumping, swimming), and forcing open doors or breaking objects.

- **Page description beside it:** None in the row. Under the table, once a class is chosen: “★ marks {class}'s primary {ability}.”
- **Note:** All six: Appendix 5.

#### B4-4 · “Species choice increases ({n} choice +1s left)” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1049` — `?` mark
- **Attaches to:** “Species choice increases ({n} choice +1s left)” label
- **Shows when:** The species grants a choice increase
- **Text:**

> Each +1 must go to a different ability.

- **Page description beside it:** None beyond the label.

#### B4-5 · “Skills, tools & languages” heading

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1067` — `?` mark
- **Attaches to:** “Skills, tools & languages” heading
- **Shows when:** Always
- **Text:**

> If two sources give you the same proficiency, you pick a replacement of the same type, never a free expertise.

- **Page description beside it:** None.

#### B4-6 · The “Resistances:” line under “Species grants”

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1109` — glossary `?` mark
- **Attaches to:** The “Resistances:” line under “Species grants”
- **Shows when:** The species grants a resistance
- **Text (template):**

```
glossaryFor(`resistance to ${speciesGrants.resistances.join(', ')}`)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Aasimar) Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation.

- **Appears on 21 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** “Resistances: {list}”

#### B4-7 · Each trait under “Species grants”

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1114` — glossary `?` mark
- **Attaches to:** Each trait under “Species grants”
- **Shows when:** The trait names a term not already defined on the Resistances line
- **Never appears today:** no text that reaches this place names a term that needs defining (every entry checked).
- **Text (template):**

```
glossaryFor(t, `resistance to ${speciesGrants.resistances.join(', ')}`)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Page description beside it:** The trait text.

#### B4-8 · “Class skills (choose {n})” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1130` — `?` mark
- **Attaches to:** “Class skills (choose {n})” label
- **Shows when:** Always
- **Text:**

> A skill you already have does not count against the class total: choose another skill instead.

- **Page description beside it:**

  - “{n} of {n} class skills picked”
  - Each skill prints its own description. No class yet:
  - “Pick a class on Stage 2 first; its skill count and options list here.”

#### B4-9 · “Any skill (replacement picks)” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1160` — `?` mark
- **Attaches to:** “Any skill (replacement picks)” label
- **Shows when:** The class list can’t fill the picks
- **Text:**

> You already have so many of your class's skills that its list can't fill your choices, so you may choose the rest from any skill.

- **Page description beside it:** None for the label; each skill prints its own description.

#### B4-10 · “Final lists” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1218` — `?` mark
- **Attaches to:** “Final lists” label
- **Shows when:** Always
- **Text:**

> Every proficiency you have, from every source, each listed once.

- **Page description beside it:** The Skills, Tools and Languages lists themselves; no sentence about them.

#### B4-11 · “Spells” heading

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1229` — `?` mark
- **Attaches to:** “Spells” heading
- **Shows when:** Always
- **Text:**

> You choose cantrips with your class, at Stage 2. Here you choose level-1 spells.

- **Page description beside it:**

  - None about cantrips. No class yet:
  - “Pick a class on Stage 2 first; its level-1 spells list here.”

#### B4-12 · “Granted spells” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1259` — `?` mark
- **Attaches to:** “Granted spells” label
- **Shows when:** Some spells are granted
- **Text:**

> These never count against the spells you choose below.

- **Page description beside it:** Each line: “{spell} — granted by {source}”.

#### B4-13 · “Spellbook (choose 6)” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1292` — `?` mark
- **Attaches to:** “Spellbook (choose 6)” label
- **Shows when:** Wizard
- **Text:**

> The spells you own. Your book gains 2 more spells each time you gain a Wizard level. In play you can copy other spells into it for 50 GP and 2 hours per spell level. If you lose the book, you can't change your prepared spells until you recover or replace it.

- **Page description beside it:**

  - “{n} of {n} spells in the book — {n} left.”
  - “{n} first-level wizard spells, grouped by school of magic. Open a school to see its spells.”

#### B4-14 · “Spells prepared (choose {n})” label

- **Where:** `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx:1346` — `?` mark
- **Attaches to:** “Spells prepared (choose {n})” label
- **Shows when:** The class prepares spells at level 1
- **Text (template):**

```
`The spells you have ready to cast. You can change them as you play. How many: ${preparedCountRuleText(classId) || 'your spellcasting ability modifier + your character level (minimum 1)'}.${isWizard && knownSpells.length > 0 ? ' A wizard prepares FROM the spellbook above.' : ''}`
```

- **Variables:** `preparedCountRuleText(classId)` = the rule, one of: “your spellcasting ability modifier + half your level, rounded down (minimum 1)” (Artificer); “a number set by your class and level” (Bard, Cleric, Druid, Paladin, Ranger, Sorcerer, Warlock, Wizard). Fallback: “your spellcasting ability modifier + your character level (minimum 1)”. `isWizard && knownSpells.length > 0` = a wizard with at least one book spell.
- **Example:**

> (Wizard with a book spell) The spells you have ready to cast. You can change them as you play. How many: a number set by your class and level. A wizard prepares FROM the spellbook above.

- **Page description beside it:**

  - For some classes: “{ability} {modifier}, level 1 → prepare {n}.” For all:
  - “{n} of {n} prepared spells picked — {n} left.”
  - Wizard with an empty book:
  - “Pick your spellbook above first — prepared spells come from the book, so there is nothing to mark prepared yet.”

## B5 · Creator, Stage 5 — Gear & Story

#### B5-1 · A package choice that has no list

- **Where:** `client/src/components/creator-next/Stage5GearStory.jsx:683` — `?` mark
- **Attaches to:** A package choice that has no list
- **Shows when:** A package leaves something open that the app has no list for
- **Not reachable today:** Every open choice in every class’s package has a list today, so the write-in box never appears.
- **Text:**

> Write in the one you want. You start with what you name here.

- **Page description beside it:** None beyond the heading and the box’s placeholder, “Choose {thing}”.

#### B5-2 · A package choice with a list, such as “Simple Weapon”, “Musical Instrument”, “Martial Weapons”, “Artisan's Tools” or “Gaming Set”

- **Where:** `client/src/components/creator-next/Stage5GearStory.jsx:702` — `?` mark
- **Attaches to:** A package choice with a list, such as “Simple Weapon”, “Musical Instrument”, “Martial Weapons”, “Artisan's Tools” or “Gaming Set”
- **Shows when:** The class’s package leaves the item open
- **Text:**

> You start with what you choose here. Something you already have can't be chosen again.

- **Page description beside it:** None. An option already held reads “{option} — already granted”.

#### B5-3 · A package either/or choice, such as “Holy Symbol”, “Weapon”, “Armor”, “Pack” or “Artisan's Tools or Musical Instrument”

- **Where:** `client/src/components/creator-next/Stage5GearStory.jsx:738` — `?` mark
- **Attaches to:** A package either/or choice, such as “Holy Symbol”, “Weapon”, “Armor”, “Pack” or “Artisan's Tools or Musical Instrument”
- **Shows when:** The class’s package offers alternatives
- **Text (template):**

```
parsed.from.some(alternativeCondition) ? 'You start with only the one you choose. A requirement in parentheses tells you who that choice is meant for.' : 'You start with only the one you choose.'
```

- **Variables:** `parsed.from.some(alternativeCondition)` = at least one alternative prints a requirement in parentheses (Warlord, Warden).
- **Example:**

> (Cleric, Holy Symbol) You start with only the one you choose.

- **Page description beside it:** The options themselves; a requirement prints beside its option, for example “(Proficient with heavy armor)”.

#### B5-4 · The alignment tag in front of a story starter

- **Where:** `client/src/components/creator-next/Stage5GearStory.jsx:901` — hover text
- **Attaches to:** The alignment tag in front of a story starter
- **Shows when:** A starter has an alignment
- **Text:**

> The alignment this suits best — a guide, not a limit

- **Page description beside it:** The tag (an alignment name) only.

## B6 · Creator, Stage 6 — Review & Commit

#### B6-1 · Each trait in “Species traits”

- **Where:** `client/src/components/creator-next/Stage6ReviewCommit.jsx:856` — glossary `?` mark
- **Attaches to:** Each trait in “Species traits”
- **Shows when:** The trait names a term
- **Text (template):**

```
glossaryFor([t.name, t.note])
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Example:**

> (Tiefling) Fire damage: Flames, unbearable heat.

- **Appears on 24 texts a player can reach:** listed in Appendix 2.
- **Page description beside it:** The trait text.

#### B6-2 · “Languages & proficiencies” section heading

- **Where:** `client/src/components/creator-next/Stage6ReviewCommit.jsx:873` — `?` mark
- **Attaches to:** “Languages & proficiencies” section heading
- **Shows when:** Always
- **Text:**

> Every proficiency you have, from every source, each listed once.

- **Page description beside it:** The Languages, Skills and Tools lists themselves; no sentence about them.

#### B6-3 · “Spells” section heading

- **Where:** `client/src/components/creator-next/Stage6ReviewCommit.jsx:885` — `?` mark
- **Attaches to:** “Spells” section heading
- **Shows when:** Always
- **Text:**

> Granted cantrips and spells never count against the ones you choose.

- **Page description beside it:** Labelled lists only (cantrips granted, class cantrips, spells known or spellbook, spells prepared, granted spells). Nothing says what counts against what.

#### B6-4 · “Level-1 theme ability” line in “Features”

- **Where:** `client/src/components/creator-next/Stage6ReviewCommit.jsx:929` — glossary `?` mark
- **Attaches to:** “Level-1 theme ability” line in “Features”
- **Shows when:** The ability names a term
- **Never appears today:** no text that reaches this place names a term that needs defining (every entry checked).
- **Text (template):**

```
glossaryFor(l1Ability.mechanics)
```

- **Variables:** the definitions of every damage type and weapon property the text names, joined by spaces, as “{Type} damage: {definition}” and “{Property}: {definition}” (Appendix 2); nothing when it names none.
- **Page description beside it:** “{ability} — {mechanics}”

## C · The Prelude

Only a character already in a Prelude can resume it.

#### C-1 · “↻ Re-roll” button

- **Where:** `client/src/components/PreludeArcPreview.jsx:566` — hover text
- **Attaches to:** “↻ Re-roll” button
- **Shows when:** The plan can be re-rolled
- **Not reachable today:** Nothing opens this screen (no code sets the route `prelude.arc`).
- **Text:**

> Use it if the arc doesn't land.

- **Page description beside it:** None.

#### C-2 · “Begin the Prelude →” button

- **Where:** `client/src/components/PreludeArcPreview.jsx:576` — hover text
- **Attaches to:** “Begin the Prelude →” button
- **Shows when:** Always
- **Not reachable today:** Nothing opens this screen (no code sets the route `prelude.arc`).
- **Text:**

> Opens the first session. The DM writes the opening scene and runs the play.

- **Page description beside it:** None.

#### C-3 · “Lore” button

- **Where:** `client/src/components/PreludeSession.jsx:471` — hover text
- **Attaches to:** “Lore” button
- **Shows when:** During a Prelude session
- **Text:**

> Toggle the Lore panel — canon, world events, relationships.

- **Page description beside it:** None.

#### C-4 · “Setup” button

- **Where:** `client/src/components/PreludeSession.jsx:480` — hover text
- **Attaches to:** “Setup” button
- **Shows when:** During a Prelude session
- **Text:**

> Toggle the Setup review — character details and emerging values. (Canon lore is in the Lore panel.)

- **Page description beside it:** None.

#### C-5 · “End” button

- **Where:** `client/src/components/PreludeSession.jsx:490` — hover text
- **Attaches to:** “End” button
- **Shows when:** During a Prelude session
- **Text:**

> End this play-session and save.

- **Page description beside it:** None.

#### C-6 · “Characters” button

- **Where:** `client/src/components/PreludeSession.jsx:500` — hover text
- **Attaches to:** “Characters” button
- **Shows when:** During a Prelude session
- **Text:**

> Back to character list.

- **Page description beside it:** None.

## D · App frame (every screen after a character is opened)

#### D-1 · “AI Behavior” button

- **Where:** `client/src/App.jsx:339` — hover text
- **Attaches to:** “AI Behavior” button
- **Shows when:** Always
- **Text:**

> Phase 4a diagnostic surface — captured prompts, signals, prompt-shape accounting

- **Page description beside it:** None.

#### D-2 · “Settings” button

- **Where:** `client/src/App.jsx:349` — hover text
- **Attaches to:** “Settings” button
- **Shows when:** Always
- **Text:**

> Settings

- **Page description beside it:** The button’s own label, the same word: “Settings”.

#### D-3 · The AI status pill

- **Where:** `client/src/App.jsx:378` — hover text
- **Attaches to:** The AI status pill
- **Shows when:** The AI status has loaded
- **Text (template):**

```
tooltip
```

- **Variables:** `tooltip` = when the AI is ready: “Local AI ready (Ollama). DM model: {dmModel, or “unknown”}.”; otherwise the error the server sends, or “Local AI not available. Start Ollama, then reload.”.
- **Example:**

> Local AI ready (Ollama). DM model: gemma4:12b.

- **Page description beside it:** The pill’s label: the model name, “Local AI” or “AI Offline”.
- **Note:** When the server sends its own error, that error is the tooltip. Its wording comes from the server and is not reprinted here.

#### D-4 · “Play” in the menu

- **Where:** `client/src/components/NavigationMenu.jsx:84` — hover text
- **Attaches to:** “Play” in the menu
- **Shows when:** The character has no campaign
- **Text (template):**

```
lockedPlay ? PLAY_LOCKED_REASON : undefined
```

- **Variables:** `PLAY_LOCKED_REASON` = “Create or join a campaign to play”.
- **Example:**

> Create or join a campaign to play

- **Page description beside it:**

  - The same sentence prints beside it as a link:
  - “Create or join a campaign to play”

## E1 · Character sheet — header, overview and spells

#### E1-1 · “✎ Manage names & nicknames” button

- **Where:** `client/src/components/CharacterSheet.jsx:2001` — hover text
- **Attaches to:** “✎ Manage names & nicknames” button
- **Shows when:** Always
- **Text:**

> Manage what each NPC calls this character

- **Page description beside it:** None.

#### E1-2 · “Level Up!” button

- **Where:** `client/src/components/CharacterSheet.jsx:2031` — hover text
- **Attaches to:** “Level Up!” button
- **Shows when:** A level is available
- **Text:**

> Level up your character!

- **Page description beside it:** None.

#### E1-3 · “Edit Details” button

- **Where:** `client/src/components/CharacterSheet.jsx:2040` — hover text
- **Attaches to:** “Edit Details” button
- **Shows when:** Always
- **Text:**

> Edit flavor details like personality, backstory, appearance

- **Page description beside it:** None.

#### E1-4 · “Edit in creator” button

- **Where:** `client/src/components/CharacterSheet.jsx:2049` — hover text
- **Attaches to:** “Edit in creator” button
- **Shows when:** Always
- **Text:**

> Edit in creator — definition only; level, XP, inventory, and gold are preserved

- **Page description beside it:** None.

#### E1-5 · “+500 XP” button

- **Where:** `client/src/components/CharacterSheet.jsx:2158` — hover text
- **Attaches to:** “+500 XP” button
- **Shows when:** Below level 20
- **Text:**

> Grant 500 XP

- **Page description beside it:** The button’s own label, “+500 XP”.

#### E1-6 · “Use” button beside a spell-slot level

- **Where:** `client/src/components/CharacterSheet.jsx:2798` — hover text
- **Attaches to:** “Use” button beside a spell-slot level
- **Shows when:** The character has spell slots
- **Text:**

> Use a spell slot

- **Page description beside it:** None.

#### E1-7 · “+1” button beside a spell-slot level

- **Where:** `client/src/components/CharacterSheet.jsx:2809` — hover text
- **Attaches to:** “+1” button beside a spell-slot level
- **Shows when:** The character has spell slots
- **Text:**

> Restore a spell slot

- **Page description beside it:** None.

#### E1-8 · “×” beside a prepared spell

- **Where:** `client/src/components/CharacterSheet.jsx:2929` — hover text
- **Attaches to:** “×” beside a prepared spell
- **Shows when:** A spell is prepared
- **Text (template):**

```
effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.status === 'lost' ? 'Spellbook is lost — prepared spells cannot be changed' : 'Unprepare spell'
```

- **Variables:** the condition = this is a wizard whose spellbook is lost.
- **Example:**

> Unprepare spell

- **Page description beside it:**

  - Book lost, in the same section:
  - “The spellbook is LOST — your prepared spells still work, but they cannot be changed until it is recovered or replaced.”

#### E1-9 · “Prepare Spells” button

- **Where:** `client/src/components/CharacterSheet.jsx:2943` — hover text
- **Attaches to:** “Prepare Spells” button
- **Shows when:** A wizard’s spellbook is lost
- **Text (template):**

```
effectiveSpellcasting?.spellsKnown === 'Spellbook' && spellbookState.status === 'lost' ? 'Spellbook is lost — prepared spells cannot be changed until it is recovered or replaced' : undefined
```

- **Variables:** the condition = this is a wizard whose spellbook is lost.
- **Example:**

> Spellbook is lost — prepared spells cannot be changed until it is recovered or replaced

- **Page description beside it:**

  - In the same section:
  - “The spellbook is LOST — your prepared spells still work, but they cannot be changed until it is recovered or replaced.”

#### E1-10 · “×” beside a known spell

- **Where:** `client/src/components/CharacterSheet.jsx:3959` — hover text
- **Attaches to:** “×” beside a known spell
- **Shows when:** The class knows spells and one is listed
- **Text:**

> Forget spell

- **Page description beside it:** None. After a click the browser asks “Forget {spell}?”

#### E1-11 · “×” beside a cantrip

- **Where:** `client/src/components/CharacterSheet.jsx:4107` — hover text
- **Attaches to:** “×” beside a cantrip
- **Shows when:** A cantrip is listed
- **Text:**

> Remove cantrip

- **Page description beside it:** None. After a click the browser asks “Remove {cantrip}?”

## E2 · Character sheet — wizard spellbook

Shown on the Spells tab to any character with wizard levels. “Always” below means whenever this section shows.

#### E2-1 · “Spellbook ({n}/{n} spells)” heading

- **Where:** `client/src/components/CharacterSheet.jsx:3105` — `?` mark
- **Attaches to:** “Spellbook ({n}/{n} spells)” heading
- **Shows when:** Always
- **Text:**

> Your spellbook: the spells you OWN. It starts with 6 first-level spells and grows by 2 every wizard level. You prepare spells FROM this book — the prepare picker above only offers book spells. Copy a new spell into it for 50 gold and 2 hours per spell level, from a spellbook you find in play. If the book is lost, your prepared spells still work, but you cannot change them, copy new spells, or swap one on a short rest until it is recovered or replaced.

- **Page description beside it:**

  - Book lost:
  - “Spellbook: LOST.”
  - “Your prepared spells still work — you can cast them — but you cannot change which spells are prepared, copy new spells into the book, or swap a prepared spell on a short rest until the book is recovered or replaced.”
  - Otherwise “Spellbook: intact.” and one of:
  - “A level-{n} wizard's book holds {n} spells — copy more in below.”
  - “The book holds the expected spells for your level.”

#### E2-2 · “Replace the spellbook” panel title

- **Where:** `client/src/components/CharacterSheet.jsx:3144` — `?` mark
- **Attaches to:** “Replace the spellbook” panel title
- **Shows when:** The book is lost and the panel is open
- **Text:**

> Your old book is gone. A new book holds only what you transcribe into it: the spells you have PREPARED, at 1 hour and 10 gold per spell level — unprepared spells from the old book are lost. If you kept a backup spellbook, restoring from it costs nothing more (you already paid to copy those spells in) and the new book is the whole backup. You can transcribe a few spells at a time: a spell you transcribe lands in the new book at once, but you still cannot prepare spells or copy new ones in while the book is lost — it becomes usable when every prepared spell is transcribed. The blank book itself costs the price of the materials you pick — standard is 50 gold — charged once on the first transcription. The server takes the gold and moves the clock when you confirm — nothing is charged for looking.

- **Page description beside it:**

  - “The spells below are from the lost book — they are gone until this replacement brings them back.”
  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-3 · “From memory — transcribe my prepared spells” option

- **Where:** `client/src/components/CharacterSheet.jsx:3151` — hover text
- **Attaches to:** “From memory — transcribe my prepared spells” option
- **Shows when:** The panel is open and a backup exists
- **Text:**

> Transcribe the spells you have prepared into a new book — 1 hour and 10 gold per spell level, per spell. Unprepared spells from the old book are lost.

- **Page description beside it:**

  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-4 · “From my backup spellbook — restore the whole backup” option

- **Where:** `client/src/components/CharacterSheet.jsx:3155` — hover text
- **Attaches to:** “From my backup spellbook — restore the whole backup” option
- **Shows when:** The panel is open and a backup exists
- **Text:**

> Restore the whole backup spellbook as your new book — no gold, no time, the copying was already paid for. Prepared spells that are not in the backup are dropped from your prepared list, and the panel names them before you confirm.

- **Page description beside it:**

  - Once picked:
  - “Restoring from the backup costs 0 gp and 0 hours — the new book is the whole backup:”
  - “These prepared spells are NOT in the backup and will be dropped from your prepared list: {spells}”

#### E2-5 · “Select all remaining” button

- **Where:** `client/src/components/CharacterSheet.jsx:3181` — hover text
- **Attaches to:** “Select all remaining” button
- **Shows when:** Replacing from memory
- **Text:**

> Pick every spell still to transcribe, so one confirm transcribes them all.

- **Page description beside it:**

  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-6 · “Clear” button

- **Where:** `client/src/components/CharacterSheet.jsx:3187` — hover text
- **Attaches to:** “Clear” button
- **Shows when:** Replacing from memory
- **Text:**

> Clear the picked spells — nothing is transcribed until you confirm.

- **Page description beside it:**

  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-7 · Each spell still to transcribe

- **Where:** `client/src/components/CharacterSheet.jsx:3195` — hover text
- **Attaches to:** Each spell still to transcribe
- **Shows when:** Replacing from memory
- **Text (template):**

```
`Transcribe ${capitalize(e.name)} into the new book — ${e.gold} gp + ${e.hours} h. It lands in the book at once, but the book stays lost until every prepared spell is transcribed.`
```

- **Variables:** `e.name`, `e.gold`, `e.hours` = the spell and its cost.
- **Example:**

> Transcribe Fireball into the new book — 30 gp + 3 h. It lands in the book at once, but the book stays lost until every prepared spell is transcribed.

- **Page description beside it:**

  - The row prints the spell, its level and “{gold} gp + {hours} h”. Above:
  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-8 · Each spell the sheet can’t price

- **Where:** `client/src/components/CharacterSheet.jsx:3204` — hover text
- **Attaches to:** Each spell the sheet can’t price
- **Shows when:** Replacing from memory
- **Text (template):**

```
`Transcribe ${capitalize(name)} into the new book — the server prices this one, this sheet cannot. It lands in the book at once, but the book stays lost until every prepared spell is transcribed.`
```

- **Variables:** `name` = the spell.
- **Example:**

> Transcribe Fireball into the new book — the server prices this one, this sheet cannot. It lands in the book at once, but the book stays lost until every prepared spell is transcribed.

- **Page description beside it:**

  - The row prints the spell and:
  - “priced by the server”
  - Above:
  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-9 · “Blank spellbook:” picker

- **Where:** `client/src/components/CharacterSheet.jsx:3214` — hover text
- **Attaches to:** “Blank spellbook:” picker
- **Shows when:** Replacing from memory, first transcription
- **Text:**

> The blank book itself — pick what it is made of; the price is fixed for the materials. Charged once, on the first transcription into a new book. Standard is 50 gold.

- **Page description beside it:** Each option prints “{materials} — {cost} gp”.

#### E2-10 · “Restore from backup” / “Transcribe selected — {gold} gp + {hours} h” button

- **Where:** `client/src/components/CharacterSheet.jsx:3275` — hover text
- **Attaches to:** “Restore from backup” / “Transcribe selected — {gold} gp + {hours} h” button
- **Shows when:** The panel is open
- **Text (template):**

```
replaceSource === 'backup' ? 'Restore the whole backup spellbook as your new book — no gold, no time.' : 'Transcribe just the spells you picked into the new book. The panel stays open so the next few can follow.'
```

- **Variables:** `replaceSource` = restoring from the backup, or from memory.
- **Example:**

> (From memory) Transcribe just the spells you picked into the new book. The panel stays open so the next few can follow.

- **Page description beside it:**

  - From the backup:
  - “Restoring from the backup costs 0 gp and 0 hours — the new book is the whole backup:”
  - From memory:
  - “Pick the spells to transcribe now — the rest can follow. A spell you transcribe lands in the new book at once, but the book stays lost until every prepared spell is transcribed.”

#### E2-11 · “Transcribe all remaining — {gold} gp + {hours} h” button

- **Where:** `client/src/components/CharacterSheet.jsx:3286` — hover text
- **Attaches to:** “Transcribe all remaining — {gold} gp + {hours} h” button
- **Shows when:** Replacing from memory
- **Text:**

> Transcribe every prepared spell still to transcribe at once — the old all-at-once replacement, including any spells this sheet cannot price.

- **Page description beside it:**

  - “Total: {gold} gp + {hours} hours to transcribe all remaining. You have {gold} gp.”

#### E2-12 · “Copy a spell” panel title

- **Where:** `client/src/components/CharacterSheet.jsx:3377` — `?` mark
- **Attaches to:** “Copy a spell” panel title
- **Shows when:** The book is intact and the panel is open
- **Text:**

> Copy a spell into your book from a spellbook you find in play or from a spell scroll in your inventory: 50 gold and 2 hours per spell level, taken by the server when you confirm — the gold leaves your purse and the game clock moves. The spell must be on the Wizard list, of a level you can cast, and not already in your book. A scroll copy consumes the scroll — pick a row named Spell Scroll of Fireball below; a scroll named only by its level, like Spell Scroll (1st Level), holds no spell and cannot be copied from. A Hedge Mage keeps the scroll (Nothing to Waste).

- **Page description beside it:**

  - None at the title. Below it, when there are scrolls but none can be copied:
  - “Your scrolls hold no spell you can copy yet — a scroll named only by its level holds no spell, and a spell already in your book or above a level you can cast is not offered.”

#### E2-13 · “From a spell scroll in your inventory” label

- **Where:** `client/src/components/CharacterSheet.jsx:3388` — `?` mark
- **Attaches to:** “From a spell scroll in your inventory” label
- **Shows when:** The copy panel is open and there is a spell scroll
- **Text:**

> A scroll copy consumes the scroll — the spell goes into your book at the same 50 gold and 2 hours per spell level. Pick the scroll and the spell is fixed by it; a Hedge Mage keeps the scroll instead (Nothing to Waste).

- **Page description beside it:**

  - When none can be copied:
  - “Your scrolls hold no spell you can copy yet — a scroll named only by its level holds no spell, and a spell already in your book or above a level you can cast is not offered.”

#### E2-14 · “Backup spellbook” label

- **Where:** `client/src/components/CharacterSheet.jsx:3519` — `?` mark
- **Attaches to:** “Backup spellbook” label
- **Shows when:** Always
- **Text:**

> A second book holding copies of spells from your own book — 1 hour and 10 gold per spell level to copy a spell into it, while your main book is intact. The first copy also pays for the blank backup book itself — the price of the materials you pick, standard is 50 gold. Many wizards keep one: if the main book is lost, restoring from the backup costs nothing more and the new book is the whole backup. The backup itself is never consumed by a restore — you keep it.

- **Page description beside it:**

  - No backup yet:
  - “No backup spellbook yet — copy spells from your book below to start one.”
  - Book lost:
  - “Copying into the backup is unavailable while the spellbook is lost — you cannot copy from a book you do not have.”
  - A spell selected:
  - “Copying {spell} (level {n}) into the backup costs {gold} gp and {hours} hours”

#### E2-15 · “Blank backup book:” picker

- **Where:** `client/src/components/CharacterSheet.jsx:3549` — hover text
- **Attaches to:** “Blank backup book:” picker
- **Shows when:** First copy into a backup
- **Text:**

> The blank backup book itself — pick what it is made of; the price is fixed for the materials. Charged once, on the first copy into a new backup book. Standard is 50 gold.

- **Page description beside it:** Each option prints “{materials} — {cost} gp”.

#### E2-16 · “Copy into backup” picker

- **Where:** `client/src/components/CharacterSheet.jsx:3560` — hover text
- **Attaches to:** “Copy into backup” picker
- **Shows when:** The book is intact and has a spell not yet backed up
- **Text:**

> A spell from your own book to copy into the backup. It must already be in your main book, and not already in the backup. Copying costs 1 hour and 10 gold per spell level.

- **Page description beside it:** Each option prints “{spell} — level {n} • {gold} gp + {hours} h”.

#### E2-17 · “Copy into backup” button

- **Where:** `client/src/components/CharacterSheet.jsx:3572` — hover text
- **Attaches to:** “Copy into backup” button
- **Shows when:** As above
- **Text:**

> Copy this spell into the backup spellbook. The server takes the gold and moves the clock when you confirm — 1 hour and 10 gold per spell level, plus the blank backup book on the first copy.

- **Page description beside it:**

  - A spell selected:
  - “Copying {spell} (level {n}) into the backup costs {gold} gp and {hours} hours”

#### E2-18 · “Always prepared — Spell Mastery & Signature Spells” label

- **Where:** `client/src/components/CharacterSheet.jsx:3605` — `?` mark
- **Attaches to:** “Always prepared — Spell Mastery & Signature Spells” label
- **Shows when:** Always
- **Text:**

> Two spells each, always prepared, that never count against your prepared limit. Spell Mastery opens at wizard level 18; Signature Spells at level 20. Picks must already be in your spellbook, and a spell cannot be both. They are prepared by the feature — they are not added to your prepared list above.

- **Page description beside it:**

  - Below level 18:
  - “Spell Mastery opens at wizard level {18} (you are wizard level {n}); Signature Spells at level {20}.”
  - From level 18: “Spell Mastery (level 18+, pick up to 2)”; below 20:
  - “Signature Spells open at wizard level {20} (you are wizard level {n}).”

#### E2-19 · “Memorize Spell — bank a Short Rest swap” label

- **Where:** `client/src/components/CharacterSheet.jsx:3676` — `?` mark
- **Attaches to:** “Memorize Spell — bank a Short Rest swap” label
- **Shows when:** Always
- **Text:**

> Bank a swap now; it applies at your NEXT short rest in play, when the DM narrates the rest. Banking changes nothing yet — no HP, no slots, no prepared list — and a long rest leaves the bank waiting. The DM's short rest heals only through hit dice (there is no flat half-HP heal any more), and the swap is checked again at the rest, so if the book changed since banking a refused swap simply clears the bank. Always-prepared spells (Spell Mastery / Signature Spells) can never be swapped out. Banking a second swap replaces the first.

- **Page description beside it:**

  - Below level 5:
  - “Memorize Spell opens at wizard level 5 (you are wizard level {n}).”
  - Book lost:
  - “Unavailable while the spellbook is lost — prepared spells cannot be changed.”
  - Otherwise:
  - “Banking only stores the pick. The swap applies at your next short rest in play — the DM's short rest heals through hit dice only, and a long rest leaves the bank waiting.”

#### E2-20 · “Clear bank” button (Memorize Spell)

- **Where:** `client/src/components/CharacterSheet.jsx:3694` — hover text
- **Attaches to:** “Clear bank” button (Memorize Spell)
- **Shows when:** A swap is banked
- **Text:**

> Clear the banked swap. Nothing changes at your next short rest — your prepared spells stay exactly as they are. You can bank a different swap afterwards.

- **Page description beside it:**

  - “Banked: swap {spell} for {spell} — applies at your next short rest in play.”

#### E2-21 · “Swap out” picker

- **Where:** `client/src/components/CharacterSheet.jsx:3700` — hover text
- **Attaches to:** “Swap out” picker
- **Shows when:** Wizard level 5+, book intact
- **Text:**

> The prepared spell to swap out. Always-prepared spells (Spell Mastery / Signature Spells) are never offered here — they cannot be swapped out.

- **Page description beside it:**

  - Below the pickers:
  - “Banking only stores the pick. The swap applies at your next short rest in play — the DM's short rest heals through hit dice only, and a long rest leaves the bank waiting.”

#### E2-22 · “for” picker

- **Where:** `client/src/components/CharacterSheet.jsx:3709` — hover text
- **Attaches to:** “for” picker
- **Shows when:** Wizard level 5+, book intact
- **Text:**

> The spell from your book to swap in. Only book spells you have not already prepared are offered — a spell already prepared cannot be swapped in, and cantrips cannot be swapped in.

- **Page description beside it:**

  - Below the pickers:
  - “Banking only stores the pick. The swap applies at your next short rest in play — the DM's short rest heals through hit dice only, and a long rest leaves the bank waiting.”

#### E2-23 · “Bank swap for next short rest” button

- **Where:** `client/src/components/CharacterSheet.jsx:3721` — hover text
- **Attaches to:** “Bank swap for next short rest” button
- **Shows when:** Wizard level 5+, book intact
- **Text:**

> Bank this swap. Nothing changes yet — the swap applies at your next short rest in play, when the DM narrates the rest. Banking a second swap replaces the first.

- **Page description beside it:**

  - “Banking only stores the pick. The swap applies at your next short rest in play — the DM's short rest heals through hit dice only, and a long rest leaves the bank waiting.”

#### E2-24 · “Arcane Recovery — recover spent slots on a Short Rest” label

- **Where:** `client/src/components/CharacterSheet.jsx:3747` — `?` mark
- **Attaches to:** “Arcane Recovery — recover spent slots on a Short Rest” label
- **Shows when:** Always
- **Text:**

> Once per long rest, when you finish a short rest, recover spent spell slots adding up to half your wizard level (rounded up) in combined slot levels — never a slot of 6th level or higher. Bank the pick now; it applies at your NEXT short rest in play, when the DM narrates the rest. Banking changes nothing yet — no HP, no slots, no prepared list — and a long rest leaves the bank waiting while it refreshes the feature for use again. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells. Banking a second recovery replaces the first.

- **Page description beside it:**

  - “Recover up to {n} slot level”
  - “Banking only stores the pick. The slots come back at your next short rest in play, and a long rest leaves the bank waiting while it refreshes the feature. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells.”

#### E2-25 · The “Arcane Recovery used” line

- **Where:** `client/src/components/CharacterSheet.jsx:3753` — hover text
- **Attaches to:** The “Arcane Recovery used” line
- **Shows when:** The feature is spent
- **Text:**

> You already recovered slots on a short rest since your last long rest. The feature comes back after your next long rest — a banked recovery cannot be placed until then.

- **Page description beside it:**

  - “Arcane Recovery used — returns after your next long rest.”

#### E2-26 · “Clear bank” button (Arcane Recovery)

- **Where:** `client/src/components/CharacterSheet.jsx:3763` — hover text
- **Attaches to:** “Clear bank” button (Arcane Recovery)
- **Shows when:** A recovery is banked
- **Text:**

> Clear the banked recovery. Nothing changes at your next short rest — your spent slots stay spent. You can bank a different recovery afterwards.

- **Page description beside it:**

  - “Banked: recover slots of levels {levels} — applies at your next short rest in play.”

#### E2-27 · “Recover” picker

- **Where:** `client/src/components/CharacterSheet.jsx:3775` — hover text
- **Attaches to:** “Recover” picker
- **Shows when:** Spell slots have loaded
- **Text:**

> A spent slot level to recover. Only levels with at least one spent slot are offered — a level with nothing spent has nothing to recover — and 6th-level slots and higher are never offered, because Arcane Recovery cannot recover them. Each pick spends its level from your budget.

- **Page description beside it:**

  - Above and below:
  - “Recover up to {n} slot level”
  - “Banking only stores the pick. The slots come back at your next short rest in play, and a long rest leaves the bank waiting while it refreshes the feature. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells.”

#### E2-28 · “Add to recovery” button

- **Where:** `client/src/components/CharacterSheet.jsx:3787` — hover text
- **Attaches to:** “Add to recovery” button
- **Shows when:** Spell slots have loaded
- **Text:**

> Add this slot level to the recovery. Each pick spends its level from your budget — a 2nd-level slot spends 2 of it — and a pick that would go over budget is refused, not trimmed.

- **Page description beside it:**

  - “Recover up to {n} slot level”
  - Once a slot is picked:
  - “Recovering {n} of {n} slot levels:”

#### E2-29 · “Bank recovery for next short rest” button

- **Where:** `client/src/components/CharacterSheet.jsx:3797` — hover text
- **Attaches to:** “Bank recovery for next short rest” button
- **Shows when:** Spell slots have loaded
- **Text:**

> Bank this recovery. Nothing changes yet — the slots come back at your next short rest in play, when the DM narrates the rest. Banking a second recovery replaces the first.

- **Page description beside it:**

  - “Banking only stores the pick. The slots come back at your next short rest in play, and a long rest leaves the bank waiting while it refreshes the feature. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells.”

#### E2-30 · Each picked slot (“× 2nd”)

- **Where:** `client/src/components/CharacterSheet.jsx:3812` — hover text
- **Attaches to:** Each picked slot (“× 2nd”)
- **Shows when:** A slot is picked
- **Text (template):**

```
`Remove this ${spellLevelLabel(level)}-level slot from the recovery. Nothing is banked until you press the bank button.`
```

- **Variables:** `spellLevelLabel(level)` = 1st, 2nd, 3rd ….
- **Example:**

> Remove this 2nd-level slot from the recovery. Nothing is banked until you press the bank button.

- **Page description beside it:**

  - “Recovering {n} of {n} slot levels:”
  - “Banking only stores the pick. The slots come back at your next short rest in play, and a long rest leaves the bank waiting while it refreshes the feature. Losing your spellbook doesn't stop this — it recovers slots you already spent, it doesn't change your prepared spells.”

#### E2-31 · “DM: spellbook status” label

- **Where:** `client/src/components/CharacterSheet.jsx:3836` — `?` mark
- **Attaches to:** “DM: spellbook status” label
- **Shows when:** Always
- **Text:**

> A DM lever for when the book is stolen, destroyed, or recovered outside the discard flow. This flips the status ONLY — setting it back to intact is a DM override, not the rules flow: it does not transcribe a replacement book. The rules flow is 'Replace the spellbook' above, while the book is lost.

- **Page description beside it:** None. The buttons read “Mark book lost” and “Mark book recovered”.

## E3 · Character sheet — inventory

#### E3-1 · “−” on an equipped item

- **Where:** `client/src/components/CharacterSheet.jsx:4832` — hover text
- **Attaches to:** “−” on an equipped item
- **Shows when:** An item is equipped
- **Text:**

> Decrease quantity

- **Page description beside it:** The quantity, between the − and + buttons.

#### E3-2 · “+” on an equipped item

- **Where:** `client/src/components/CharacterSheet.jsx:4840` — hover text
- **Attaches to:** “+” on an equipped item
- **Shows when:** An item is equipped
- **Text:**

> Increase quantity

- **Page description beside it:** The quantity, between the − and + buttons.

#### E3-3 · “×” on an equipped item

- **Where:** `client/src/components/CharacterSheet.jsx:4853` — hover text
- **Attaches to:** “×” on an equipped item
- **Shows when:** An item is equipped
- **Text:**

> Remove item

- **Page description beside it:** None. After a click the browser asks “Remove {item} from inventory?”

#### E3-4 · “−” on a carried item

- **Where:** `client/src/components/CharacterSheet.jsx:4902` — hover text
- **Attaches to:** “−” on a carried item
- **Shows when:** An item is carried
- **Text:**

> Decrease quantity

- **Page description beside it:** The quantity, between the − and + buttons.

#### E3-5 · “+” on a carried item

- **Where:** `client/src/components/CharacterSheet.jsx:4910` — hover text
- **Attaches to:** “+” on a carried item
- **Shows when:** An item is carried
- **Text:**

> Increase quantity

- **Page description beside it:** The quantity, between the − and + buttons.

#### E3-6 · “×” on a carried item

- **Where:** `client/src/components/CharacterSheet.jsx:4923` — hover text
- **Attaches to:** “×” on a carried item
- **Shows when:** An item is carried
- **Text:**

> Remove item

- **Page description beside it:** None. After a click the browser asks “Remove {item} from inventory?”

## F · Level-up

#### F-1 · The Wizard tile under “Multiclass into New Class”

- **Where:** `client/src/components/LevelUpPage.jsx:863` — hover text
- **Attaches to:** The Wizard tile under “Multiclass into New Class”
- **Shows when:** Choosing a class; the Wizard tile only
- **Text (template):**

```
option.class.toLowerCase() === 'wizard'
? `Start a wizard's spellbook: you will pick ${option.choices.newSpellsKnown} first-level Wizard spells on the next step — a 1st-level wizard's book holds ${option.choices.newSpellsKnown} spells — or start with an empty book and copy spells in from spellbooks you find in play.`
: undefined
```

- **Variables:** `option.choices.newSpellsKnown` = how many spells a new wizard’s book starts with (6).
- **Example:**

> Start a wizard's spellbook: you will pick 6 first-level Wizard spells on the next step — a 1st-level wizard's book holds 6 spells — or start with an empty book and copy spells in from spellbooks you find in play.

- **Page description beside it:**

  - “Choose any class to begin multiclassing. Your character will start at level 1 in the new class.”
  - The tile prints the class, hit die and HP only.

#### F-2 · “Start with an empty spellbook — pick no spells now” checkbox

- **Where:** `client/src/components/LevelUpPage.jsx:1497` — hover text
- **Attaches to:** “Start with an empty spellbook — pick no spells now” checkbox
- **Shows when:** Multiclassing into Wizard
- **Text:**

> Start with an empty spellbook — pick no spells now. Your wizard cannot prepare wizard spells until spells are copied in from spellbooks you find in play.

- **Page description beside it:**

  - “Start with an empty spellbook — pick no spells now”
  - Once ticked:
  - “Starting with an empty spellbook — copy spells in from spellbooks you find in play. You cannot prepare wizard spells until the book holds some.”

## G1 · Companions

#### G1-1 · “+ Create Party Member” button

- **Where:** `client/src/components/CompanionsPage.jsx:148` — hover text
- **Attaches to:** “+ Create Party Member” button
- **Shows when:** The party is full (the button is then disabled)
- **Text (template):**

```
!canAddMore ? `Party limit reached (${MAX_PARTY_SIZE})` : ''
```

- **Variables:** `MAX_PARTY_SIZE` = 12.
- **Example:**

> Party limit reached (12)

- **Page description beside it:**

  - “Party Members: {n} / {12}”

#### G1-2 · “+ Recruit NPC” button

- **Where:** `client/src/components/CompanionsPage.jsx:157` — hover text
- **Attaches to:** “+ Recruit NPC” button
- **Shows when:** The party is full (the button is then disabled)
- **Text (template):**

```
!canAddMore ? `Party limit reached (${MAX_PARTY_SIZE})` : ''
```

- **Variables:** `MAX_PARTY_SIZE` = 12.
- **Example:**

> Party limit reached (12)

- **Page description beside it:**

  - “Party Members: {n} / {12}”

#### G1-3 · “Unequip” button

- **Where:** `client/src/components/CompanionSheet.jsx:483` — hover text
- **Attaches to:** “Unequip” button
- **Shows when:** A slot holds an item
- **Text:**

> Return to the party pool

- **Page description beside it:** None.

#### G1-4 · Each active condition

- **Where:** `client/src/components/CompanionSheet.jsx:560` — hover text
- **Attaches to:** Each active condition
- **Shows when:** A condition is active
- **Text (template):**

```
meta.description || ''
```

- **Variables:** `meta.description` = the condition’s text in client/src/data/conditions.js; blank for a condition not in that list.
- **Example:**

> (Poisoned) Disadvantage on attack rolls and ability checks.

- **Page description beside it:** The condition’s name only.
- **Note:** All 20: Appendix 6.

#### G1-5 · “×” on an active condition

- **Where:** `client/src/components/CompanionSheet.jsx:574` — hover text
- **Attaches to:** “×” on an active condition
- **Shows when:** A condition is active
- **Text:**

> Remove condition

- **Page description beside it:** None.

#### G1-6 · “Roll Death Save (d20)” button

- **Where:** `client/src/components/CompanionSheet.jsx:652` — hover text
- **Attaches to:** “Roll Death Save (d20)” button
- **Shows when:** The companion is at 0 HP
- **Text:**

> Server rolls d20. 10+ = success, 20 = revive at 1 HP, 1 = 2 failures

- **Page description beside it:** None beyond the panel title, “Death Saves — At 0 HP”, and the success and failure pips.

#### G1-7 · “Stabilize” button

- **Where:** `client/src/components/CompanionSheet.jsx:658` — hover text
- **Attaches to:** “Stabilize” button
- **Shows when:** The companion is at 0 HP
- **Text:**

> Record a stabilization (e.g., Medicine DC 10 made): stable at 0 HP, regains 1 HP after 1d4 hours

- **Page description beside it:** As above.

## G2 · Party builder (creating or recruiting a companion)

#### G2-1 · 🔒 beside “Name *”

- **Where:** `client/src/components/PartyBuilder.jsx:851` — hover text
- **Attaches to:** 🔒 beside “Name *”
- **Shows when:** Recruiting an NPC
- **Text:**

> Locked from NPC profile

- **Page description beside it:**

  - At the top of the step:
  - “Fields with a lock icon are from their NPC profile and cannot be changed.”

#### G2-2 · 🔒 beside “Nickname”

- **Where:** `client/src/components/PartyBuilder.jsx:872` — hover text
- **Attaches to:** 🔒 beside “Nickname”
- **Shows when:** Recruiting an NPC who has this detail
- **Text:**

> Locked from NPC profile

- **Page description beside it:**

  - At the top of the step:
  - “Fields with a lock icon are from their NPC profile and cannot be changed.”

#### G2-3 · 🔒 beside “Race *”

- **Where:** `client/src/components/PartyBuilder.jsx:896` — hover text
- **Attaches to:** 🔒 beside “Race *”
- **Shows when:** Recruiting an NPC
- **Text:**

> Locked from NPC profile

- **Page description beside it:**

  - At the top of the step:
  - “Fields with a lock icon are from their NPC profile and cannot be changed.”

#### G2-4 · 🔒 beside “Gender”

- **Where:** `client/src/components/PartyBuilder.jsx:956` — hover text
- **Attaches to:** 🔒 beside “Gender”
- **Shows when:** Recruiting an NPC who has this detail
- **Text:**

> Locked from NPC profile

- **Page description beside it:**

  - At the top of the step:
  - “Fields with a lock icon are from their NPC profile and cannot be changed.”

#### G2-5 · 🔒 beside “Age”

- **Where:** `client/src/components/PartyBuilder.jsx:981` — hover text
- **Attaches to:** 🔒 beside “Age”
- **Shows when:** Recruiting an NPC who has this detail
- **Text:**

> Locked from NPC profile

- **Page description beside it:**

  - At the top of the step:
  - “Fields with a lock icon are from their NPC profile and cannot be changed.”

#### G2-6 · Each ability button under “Choose {n} ability scores for +1 each”

- **Where:** `client/src/components/PartyBuilder.jsx:1162` — hover text
- **Attaches to:** Each ability button under “Choose {n} ability scores for +1 each”
- **Shows when:** The race already raises that ability
- **Text (template):**

```
hasFixedBonus ? 'Already has a racial bonus' : ''
```

- **Variables:** `hasFixedBonus` = the race already raises it.
- **Example:**

> Already has a racial bonus

- **Page description beside it:** The race’s fixed bonuses print above, as “{ability}: +{n}”.

#### G2-7 · Each cantrip button

- **Where:** `client/src/components/PartyBuilder.jsx:1642` — hover text
- **Attaches to:** Each cantrip button
- **Shows when:** The companion casts spells
- **Text (template):**

```
`${cantrip.school} | ${cantrip.castingTime} | ${cantrip.range}\n${cantrip.description}`
```

- **Variables:** `cantrip` = the spell’s school, casting time, range and description; `\n` is a line break.
- **Example:**

> Evocation | 1 action | 120 feet
> You hurl a mote of fire with a ranged spell attack, dealing 1d10 fire damage on a hit and igniting flammable objects that are not worn or carried. The damage increases at higher levels.

- **Page description beside it:** The cantrip’s name only.
- **Note:** One per spell. The descriptions are the spell list’s own and are not reprinted here.

#### G2-8 · Each spell button

- **Where:** `client/src/components/PartyBuilder.jsx:1704` — hover text
- **Attaches to:** Each spell button
- **Shows when:** The companion casts spells
- **Text (template):**

```
`${spell.school} | ${spell.castingTime} | ${spell.range}${spell.ritual ? ' | Ritual' : ''}\n${spell.description}`
```

- **Variables:** `spell` = the spell’s school, casting time, range, ritual tag and description; `\n` is a line break.
- **Example:**

> Divination | 1 action | Self | Ritual
> You sense the presence of magic within 30 feet; using an action while it lasts, you can see a faint aura around any creature or object bearing magic and learn its school. Thin barriers block it, and it is often cast as a ritual.

- **Page description beside it:** The spell’s name, and “(R)” for a ritual.
- **Note:** As above.

## H · NPC generator

#### H-1 · “Extract from History” button

- **Where:** `client/src/components/NPCGenerator.jsx:543` — hover text
- **Attaches to:** “Extract from History” button
- **Shows when:** A character is open
- **Not reachable today:** Nothing opens this page (no link in the menu or on the dashboard).
- **Text:**

> Extract NPCs from past DM sessions

- **Page description beside it:** None.

#### H-2 · “Archive” / “Restore” button on an NPC card

- **Where:** `client/src/components/NPCGenerator.jsx:1463` — hover text
- **Attaches to:** “Archive” / “Restore” button on an NPC card
- **Shows when:** Always
- **Not reachable today:** Nothing opens this page (no link in the menu or on the dashboard).
- **Text (template):**

```
npc.campaign_availability === 'hidden' ? 'Restore this NPC' : 'Archive this NPC (hides from extraction)'
```

- **Variables:** `npc.campaign_availability` = whether the NPC is archived.
- **Example:**

> (Not archived) Archive this NPC (hides from extraction)

- **Page description beside it:** None.

## I1 · Play — session setup

#### I1-1 · “↻” button beside the AI line

- **Where:** `client/src/components/SessionSetup.jsx:97` — hover text
- **Attaches to:** “↻” button beside the AI line
- **Shows when:** The AI status has loaded
- **Text:**

> Check the local AI again

- **Page description beside it:**

  - “Local model (Ollama)”
  - or
  - “Local AI not available”

## I2 · Play — the session screen

#### I2-1 · “Character” button

- **Where:** `client/src/components/DMSession.jsx:1702` — hover text
- **Attaches to:** “Character” button
- **Shows when:** Always
- **Text:**

> View character sheet, spells, and equipment

- **Page description beside it:** The button’s own label only.

#### I2-2 · “Party ({n})” button

- **Where:** `client/src/components/DMSession.jsx:1718` — hover text
- **Attaches to:** “Party ({n})” button
- **Shows when:** There are companions
- **Text:**

> View companion info

- **Page description beside it:** The button’s own label only.

#### I2-3 · “Notes” button

- **Where:** `client/src/components/DMSession.jsx:1734` — hover text
- **Attaches to:** “Notes” button
- **Shows when:** Always
- **Text:**

> View campaign notes and session history

- **Page description beside it:** The button’s own label only.

#### I2-4 · “Inventory” button

- **Where:** `client/src/components/DMSession.jsx:1749` — hover text
- **Attaches to:** “Inventory” button
- **Shows when:** Always
- **Text:**

> View inventory

- **Page description beside it:** The button’s own label only.

#### I2-5 · “Conditions” button

- **Where:** `client/src/components/DMSession.jsx:1765` — hover text
- **Attaches to:** “Conditions” button
- **Shows when:** Always
- **Text:**

> Track conditions and status effects

- **Page description beside it:** The button’s own label only.

#### I2-6 · “Commissions” button

- **Where:** `client/src/components/DMSession.jsx:1799` — hover text
- **Attaches to:** “Commissions” button
- **Shows when:** Always
- **Text:**

> View merchant commissions

- **Page description beside it:** The button’s own label only.

#### I2-7 · “Merchants” button

- **Where:** `client/src/components/DMSession.jsx:1814` — hover text
- **Attaches to:** “Merchants” button
- **Shows when:** Always
- **Text:**

> View merchants you've traded with

- **Page description beside it:** The button’s own label only.

#### I2-8 · The HP figure

- **Where:** `client/src/components/DMSession.jsx:1970` — hover text
- **Attaches to:** The HP figure
- **Shows when:** Adventure tab
- **Text (template):**

```
`HP: ${character.current_hp}/${character.max_hp}`
```

- **Variables:** `character.current_hp`, `character.max_hp`.
- **Example:**

> HP: 18/24

- **Page description beside it:** The same numbers: “HP: {n}/{n}”.

#### I2-9 · The AC figure

- **Where:** `client/src/components/DMSession.jsx:1980` — hover text
- **Attaches to:** The AC figure
- **Shows when:** Adventure tab
- **Text:**

> Armor Class

- **Page description beside it:** “AC: {n}”

#### I2-10 · The Gold figure

- **Where:** `client/src/components/DMSession.jsx:1984` — hover text
- **Attaches to:** The Gold figure
- **Shows when:** Adventure tab
- **Text:**

> Gold

- **Page description beside it:** “Gold: {n}gp”

#### I2-11 · Each active condition

- **Where:** `client/src/components/DMSession.jsx:1999` — hover text
- **Attaches to:** Each active condition
- **Shows when:** A condition is active
- **Text (template):**

```
`${cond.name}: ${cond.description} (click to remove)`
```

- **Variables:** `cond.name`, `cond.description` = the condition’s text in client/src/data/conditions.js.
- **Example:**

> Poisoned: Disadvantage on attack rolls and ability checks. (click to remove)

- **Page description beside it:** The condition’s name only.
- **Note:** All 20 condition texts: Appendix 6.

#### I2-12 · The weather icon and temperature

- **Where:** `client/src/components/DMSession.jsx:2022` — hover text
- **Attaches to:** The weather icon and temperature
- **Shows when:** Weather has loaded
- **Text (template):**

```
`${weatherState.weather?.weather_type || 'clear'} | Wind: ${weatherState.weather?.wind_speed || 'calm'} | Visibility: ${weatherState.weather?.visibility || 'normal'}${weatherState.exposure?.severity ? `\nExposure: ${weatherState.exposure.severity}` : ''}`
```

- **Variables:** `weather_type`, `wind_speed`, `visibility`, `exposure.severity` = stored values, printed as stored (for example “heavy_rain”); `\n` is a line break.
- **Example:**

> heavy_rain | Wind: calm | Visibility: normal

- **Page description beside it:** The icon and “{temperature}°F”.

#### I2-13 · The 🍖 icon

- **Where:** `client/src/components/DMSession.jsx:2051` — hover text
- **Attaches to:** The 🍖 icon
- **Shows when:** Survival has loaded
- **Text (template):**

```
`Hunger: ${survivalState.hunger_level || 'fed'} (${survivalState.days_without_food || 0}d without food)`
```

- **Variables:** `hunger_level`, `days_without_food` = stored values.
- **Example:**

> Hunger: fed (0d without food)

- **Page description beside it:** The icon only.

#### I2-14 · The 💧 icon

- **Where:** `client/src/components/DMSession.jsx:2060` — hover text
- **Attaches to:** The 💧 icon
- **Shows when:** Survival has loaded
- **Text (template):**

```
`Thirst: ${survivalState.thirst_level || 'hydrated'} (${survivalState.days_without_water || 0}d without water)`
```

- **Variables:** `thirst_level`, `days_without_water` = stored values.
- **Example:**

> Thirst: hydrated (0d without water)

- **Page description beside it:** The icon only.

#### I2-15 · Each spell-slot level

- **Where:** `client/src/components/DMSession.jsx:2114` — hover text
- **Attaches to:** Each spell-slot level
- **Shows when:** The character has spell slots
- **Text (template):**

```
remaining > 0 ? `Click to use a level ${level} slot` : `No level ${level} slots remaining`
```

- **Variables:** `remaining` = slots left; `level` = slot level.
- **Example:**

> Click to use a level 1 slot

- **Page description beside it:**

  - “Spell Slots:”, then:
  - “(click to use)”
  - then each level as “{level}: {remaining}/{max}”.

#### I2-16 · “Short Rest” button

- **Where:** `client/src/components/DMSession.jsx:2150` — hover text
- **Attaches to:** “Short Rest” button
- **Shows when:** Adventure tab
- **Text:**

> Ask the DM for a short rest (1 hour) — the DM narrates it and applies it: HP back through hit dice, warlock pact slots restored

- **Page description beside it:** None.

#### I2-17 · “Long Rest” button

- **Where:** `client/src/components/DMSession.jsx:2170` — hover text
- **Attaches to:** “Long Rest” button
- **Shows when:** Adventure tab
- **Text:**

> Ask the DM for a long rest (8 hours) — the DM narrates it and applies it: HP and spell slots restored, all your spent hit dice back, exhaustion down one

- **Page description beside it:** None.

#### I2-18 · “🎲 Your roll (optional):” label

- **Where:** `client/src/components/DMSession.jsx:2981` — hover text
- **Attaches to:** “🎲 Your roll (optional):” label
- **Shows when:** Adventure tab
- **Text:**

> Optional. Roll your own dice; the DM will not re-roll or change these numbers.

- **Page description beside it:** The label itself says “optional”; nothing else.

#### I2-19 · Each combatant in the turn order

- **Where:** `client/src/components/CombatTracker.jsx:94` — hover text
- **Attaches to:** Each combatant in the turn order
- **Shows when:** The combatant has left the fight
- **Text (template):**

```
combatant.out ? `${combatant.name} — ${combatant.out}` : undefined
```

- **Variables:** `combatant.name`; `combatant.out` = how they left: fled, surrendered or settled.
- **Example:**

> Goblin 2 — fled

- **Page description beside it:** The same words on the chip: the name, then “fled”, “surrendered” or “settled”.

#### I2-20 · “End Combat” button

- **Where:** `client/src/components/CombatTracker.jsx:134` — hover text
- **Attaches to:** “End Combat” button
- **Shows when:** A fight is running
- **Text:**

> End combat (manual fallback)

- **Page description beside it:** None.

#### I2-21 · “Clear” button on the Roll math panel

- **Where:** `client/src/components/RollMathPanel.jsx:29` — hover text
- **Attaches to:** “Clear” button on the Roll math panel
- **Shows when:** The panel is open
- **Text:**

> Clear the math log

- **Page description beside it:** The panel’s title, “Roll math”, and the button’s label, “Clear”.

#### I2-22 · “▾” / “▸ {n}” button on the Roll math panel

- **Where:** `client/src/components/RollMathPanel.jsx:31` — hover text
- **Attaches to:** “▾” / “▸ {n}” button on the Roll math panel
- **Shows when:** There is a roll to show
- **Text (template):**

```
open ? 'Hide' : 'Show the roll math'
```

- **Variables:** `open` = the panel is open.
- **Example:**

> (Closed) Show the roll math

- **Page description beside it:** The panel’s title, “Roll math”.

## I3 · Play — inventory, conditions, commissions and merchants panels

#### I3-1 · The holder badge on an item

- **Where:** `client/src/components/InventoryPanel.jsx:235` — hover text
- **Attaches to:** The holder badge on an item
- **Shows when:** Someone in the party has the item equipped
- **Text (template):**

```
`Equipped by ${eq.holder} (${eq.slot})`
```

- **Variables:** `eq.holder` = who; `eq.slot` = mainHand, offHand or armor, printed as stored.
- **Example:**

> Equipped by Lyra (mainHand)

- **Page description beside it:** The badge: “Lyra · main”.

#### I3-2 · “×” on an item

- **Where:** `client/src/components/InventoryPanel.jsx:284` — hover text
- **Attaches to:** “×” on an item
- **Shows when:** Always
- **Text:**

> Discard item

- **Page description beside it:** None.

#### I3-3 · Each condition button

- **Where:** `client/src/components/ConditionPanel.jsx:151` — hover text
- **Attaches to:** Each condition button
- **Shows when:** Always
- **Text (template):**

```
cond.description
```

- **Variables:** `cond.description` = the condition’s text in client/src/data/conditions.js.
- **Example:**

> (Prone) Disadvantage on attack rolls. Melee attacks against have advantage, ranged attacks have disadvantage. Must use half movement to stand.

- **Page description beside it:** On hover, the same name and description also print in a box at the bottom of the panel (the uncounted item after these two).
- **Note:** All 20: Appendix 6.

#### I3-4 · Each Exhaustion level, 1–6

- **Where:** `client/src/components/ConditionPanel.jsx:194` — hover text
- **Attaches to:** Each Exhaustion level, 1–6
- **Shows when:** Always
- **Text (template):**

```
cond.description
```

- **Variables:** `cond.description` = the condition’s text in client/src/data/conditions.js.
- **Example:**

> (2) Speed halved.

- **Page description beside it:** On hover, the same name and description also print in a box at the bottom of the panel (the uncounted item after these two).
- **Note:** Appendix 6.

#### (not counted) Hover box at the bottom of the Conditions panel

- **Where:** Conditions panel — `client/src/components/ConditionPanel.jsx:219`. It is page text that appears only on hover, not a tooltip attribute, so neither the tooltip report nor the counts here include it.
- **Attaches to:** whichever condition or Exhaustion level the pointer is on.
- **Text:** the condition’s name, then the same description as the hover text (Appendix 6).
- **Page description beside it:** the two hover texts above say the same thing.

#### I3-5 · “Cancel (forfeit {amount})” button

- **Where:** `client/src/components/CommissionsPanel.jsx:193` — hover text
- **Attaches to:** “Cancel (forfeit {amount})” button
- **Shows when:** The order is pending
- **Text:**

> Cancel — deposit forfeit

- **Page description beside it:**

  - “Cancel (forfeit {amount}”
  - The row also prints “Deposit: {amount}”.

#### I3-6 · “★” button on a merchant

- **Where:** `client/src/components/MerchantRelationshipsPanel.jsx:117` — hover text
- **Attaches to:** “★” button on a merchant
- **Shows when:** Always
- **Text (template):**

```
rel.favorited ? 'Unfavorite' : 'Favorite this merchant'
```

- **Variables:** `rel.favorited` = already a favorite.
- **Example:**

> (Not a favorite) Favorite this merchant

- **Page description beside it:** None.

## I4 · Play — Stats tab (campaign dashboard)

#### I4-1 · “⚙️” / “▲” button beside “Campaign Time”

- **Where:** `client/src/components/MetaGameDashboard.jsx:220` — hover text
- **Attaches to:** “⚙️” / “▲” button beside “Campaign Time”
- **Shows when:** Always
- **Text:**

> Time settings

- **Page description beside it:** None.

#### I4-2 · Each time-flow button

- **Where:** `client/src/components/MetaGameDashboard.jsx:248` — hover text
- **Attaches to:** Each time-flow button
- **Shows when:** Time settings are open
- **Text (template):**

```
info.description
```

- **Variables:** `info.description` = the rate.
- **Example:**

> (Normal) 1 real hour = 8 in-game hours

- **Page description beside it:** The chosen rate’s sentence prints under the buttons; the others’ do not.
- **Note:** All five: Appendix 7.

#### I4-3 · “×” on a queued activity

- **Where:** `client/src/components/MetaGameDashboard.jsx:370` — hover text
- **Attaches to:** “×” on a queued activity
- **Shows when:** The activity is waiting
- **Text:**

> Remove from queue

- **Page description beside it:** None.

#### I4-4 · Each earned achievement

- **Where:** `client/src/components/MetaGameDashboard.jsx:468` — hover text
- **Attaches to:** Each earned achievement
- **Shows when:** An achievement is earned
- **Text (template):**

```
`${ach.description}${ach.rewards?.xp ? ` (+${ach.rewards.xp} XP)` : ''}${ach.rewards?.gold ? ` (+${ach.rewards.gold} gp)` : ''}`
```

- **Variables:** `ach.description`; `ach.rewards.xp`, `ach.rewards.gold` = the reward, when there is one.
- **Example:**

> (First Blood) Complete your first combat encounter. (+50 XP)

- **Page description beside it:** The achievement’s icon and title only.
- **Note:** All 22: Appendix 8.

## J · Player journal

#### J-1 · “Edit” button on a fact

- **Where:** `client/src/components/PlayerJournalPage.jsx:892` — hover text
- **Attaches to:** “Edit” button on a fact
- **Shows when:** Chronicle tab
- **Text:**

> Edit this fact

- **Page description beside it:** None.

## Appendix 1 — Species and variant hover texts (entries B1-2 and B1-16)

A species that can’t be played shows “You can meet this species in the world, but you can't play one yet.” instead of its description; its variants’ hover texts are off. The same description prints on the page once the species or variant is chosen. These are the texts the server serves; if it can’t be reached, the creator shows its built-in list of older species text instead, which is not reprinted here.

### Species that can be played

| Species | Hover text |
|---|---|
| Dragonborn | Proud, draconic humanoids walking upright with scaled hides, clawed hands, and reptilian features. Each dragonborn carries the blood of one of the great dragons; their ancestry grants a breath weapon and colors their outlook — chromatic (often cruel and cunning) or metallic (often honorable and just). |
| Dwarf | Stout, bearded, mountain-bred folk who prize craft, clan, and ancient grudges. Dwarves live well over two centuries, building deep halls of stone and passing down hammer and heirloom across generations. They are slow to anger, slow to trust, and absolutely loyal once won. |
| Elf | Graceful, long-lived inhabitants of the forests, hills, and Underdark. Elves live seven centuries or more and do not sleep — they meditate in a half-dreaming trance for four hours a night. Their patience, keen senses, and fey ancestry lend them an otherworldly distance from shorter-lived kin. |
| Gnome | Small, clever folk who love ingenious devices, hidden magic, and good company. Gnomes are curious, cheerful, and hard to surprise — and their wits have kept them alive in a world of much larger neighbors. |
| Half-Elf | Children of two worlds — human and elf — belonging fully to neither. Half-elves stand on a bridge between short-lived ambition and long-lived grace, often restless wanderers and natural diplomats. Most were raised in one parent's culture and carry a quiet curiosity about the other. |
| Half-Orc | Strong, fierce, and often caught between cultures. Half-orcs carry obvious orcish features — heavy jaw, prominent tusks, greyish or green-tinged skin — and draw stares from both human and orc kin. They feel emotion powerfully: rage, joy, and grief all run close to the surface. |
| Halfling | Small, hardy folk who value home, hearth, and good food above glory. Halflings stand three to four feet tall, move quietly, and take unusual pleasure in the simple things — a warm fire, a full pantry, an evening of song. They endure hardship with a cheerfulness that surprises taller races. |
| Human | The most numerous and widespread of the civilized peoples. Humans lack the long memory of elves or the clannish roots of dwarves, but they compensate with ambition, adaptability, and sheer range — from merchant princes to tundra herders, humans live in nearly every climate and culture. |
| Tiefling | Humans whose bloodline has been touched by the Lower Planes — often an infernal ancestor many generations removed. Tieflings carry visible signs: horns, a barbed tail, unusual eye color, skin in warm hues. They are met with suspicion nearly everywhere, which shapes them: wary, self-reliant, and used to making their own way. |
| Aasimar | Humans touched by the divine — descendants, hosts, or chosen of celestial beings. Aasimar look human with subtle luminous traits: metallic hair, piercing eyes, a faint glow in low light. Their souls answer to a guiding celestial, and the relationship shapes who they become. |
| Warforged | Sentient constructs — walking soldiers of wood, stone, metal, and magical fiber, built to serve in old wars and left behind after. Warforged don't eat, drink, or sleep the way flesh-and-blood folk do; they stand watch through the night and ask, each dawn, what purpose they carry today. |

### Variants of those species

| Species | Variant | Hover text |
|---|---|---|
| Dragonborn | Black Dragonborn | Chromatic dragon ancestry. Black dragons are cruel, cunning, and typically evil, lurking in swamps and marshlands. |
| Dragonborn | Blue Dragonborn | Chromatic dragon ancestry. Blue dragons are vain, territorial, and typically evil, ruling desert domains with lightning. |
| Dragonborn | Brass Dragonborn | Metallic dragon ancestry. Brass dragons are talkative, friendly, and typically good, enjoying conversation in desert climates. |
| Dragonborn | Bronze Dragonborn | Metallic dragon ancestry. Bronze dragons are honorable, just, and typically good, often found near coastlines protecting sailors. |
| Dragonborn | Copper Dragonborn | Metallic dragon ancestry. Copper dragons are pranksters, jokesters, and typically good, dwelling in rocky hills and mountains. |
| Dragonborn | Gold Dragonborn | Metallic dragon ancestry. Gold dragons are wise, noble, and typically good - the most powerful and majestic of metallic dragons. |
| Dragonborn | Green Dragonborn | Chromatic dragon ancestry. Green dragons are manipulative, deceitful, and typically evil, lurking in ancient forests. |
| Dragonborn | Red Dragonborn | Chromatic dragon ancestry. Red dragons are proud, greedy, and typically evil - the most fearsome of the chromatic dragons. |
| Dragonborn | Silver Dragonborn | Metallic dragon ancestry. Silver dragons are kind, protective, and typically good, often living among humanoids in disguise. |
| Dragonborn | White Dragonborn | Chromatic dragon ancestry. White dragons are savage, bestial, and typically evil, hunting in frozen arctic wastelands. |
| Dragonborn | Draconblood | Long-tailed dragonborn of Draconia, once mighty conquerors who remember the days when they ruled the Dreemoth Ravine. Draconbloods possess a knack for social manipulation. |
| Dragonborn | Ravenite | Tailless dragonborn with a hearty physique who remember the days when they were slaves to the draconblood — and the day they overthrew their masters and reclaimed the Dreemoth Ravine. |
| Dwarf | Mountain Dwarf | Strong and hardy warriors who live in mountain strongholds. Known for martial prowess and armor crafting. |
| Dwarf | Hill Dwarf | Wise and resilient dwarves who live in rolling hills. Known for their exceptional toughness and keen intuition. |
| Dwarf | Mark of Warding | House Kundarak's mark. Kundarak's bankers and goldsmiths secure the wealth of Khorvaire — and for clients who can afford it, a system of extradimensional vaults reachable from any enclave. |
| Elf | High Elf | Scholarly and magically inclined elves who value knowledge and arcane mastery above all else. |
| Elf | Wood Elf | Swift and stealthy forest dwellers with keen senses. Masters of archery and woodland survival. |
| Elf | Dark Elf (Drow) | Subterranean elves from the Underdark. Their society is often cruel and matriarchal, ruled by Lolth's priestesses. |
| Elf | Pallid Elf | Mystical, insightful elves with skin as pale as Exandria's largest moon. Pallid elves emerged from the Pallid Grove this century and wander the world with childlike curiosity. |
| Elf | Sea Elf | Reclusive, deeply territorial elves who have as much in common with merfolk as with other elves. Sea elves view even other elves of the Clovis Concord with mistrust. |
| Elf | Mark of Shadow | House Phiarlan's (and Thuranni's) mark, borne by elves. Phiarlan sells entertainment and espionage in the lands west of the Mournland; after the Shadow Schism, Thuranni does the same in the east. |
| Gnome | Forest Gnome | Curious, shy gnomes of the deep woods, at ease with small beasts and minor magic. |
| Gnome | Rock Gnome | Inventive gnomes of hills and workshops, makers of clever devices and keen judges of crafted work. |
| Gnome | Mark of Scribing | House Sivis's mark. Sivis's scribes and message stations are the backbone of long-distance communication in Khorvaire, and the house holds a position of absolute neutrality in all disputes. |
| Half-Elf | Standard Half-Elf | Versatile and charismatic, blending human adaptability with elven grace. Skilled diplomats and jacks-of-all-trades. |
| Half-Elf | High Elf Descent | Inherited the magical aptitude of high elf ancestry. Often scholars or arcanists bridging two worlds. |
| Half-Elf | Wood Elf Descent | Inherited the swiftness and woodland affinity of wood elf ancestry. Natural rangers and scouts. |
| Half-Elf | Drow Descent | Inherited the dark magic of drow ancestry. Often outcasts from both societies, walking between shadow and light. |
| Half-Elf | Mark of Detection | House Medani's mark, borne by half-elves. The Warning Guild specializes in subtle threats and complex mysteries — an inquisitive's dream that sharpens observation and intuition. |
| Half-Elf | Mark of Storm | House Lyrandar's mark, borne by half-elves. The Raincallers' Guild uses it to control weather for clients, and Lyrandar's airships — and the lightning rail's rivals — run on its power. |
| Half-Orc | Mark of Finding | House Tharashk's mark, carried by half-orcs (and humans). The Finder's Guild licenses inquisitives and bounty hunters — and lately dragonshard prospectors, the house's newest source of wealth. |
| Halfling | Lightfoot Halfling | Social and stealthy, blending into crowds with ease. Natural rogues and diplomats who slip through unnoticed. |
| Halfling | Stout Halfling | Hardy and resilient, rumored to have dwarven blood. Tough and dependable companions who endure hardship. |
| Halfling | Lotusden Halfling | A reclusive, insular clan of halflings native to the Lotusden Greenwood. Lotusden halflings live close to the forest's strange magic and are hard to track through it. |
| Halfling | Mark of Healing | House Jorasco's mark. Jorasco's healers are the public face of medicine across Khorvaire — if you can afford their services, they will treat you; the house maintains it's about prosperity, not greed. |
| Halfling | Mark of Hospitality | House Ghallanda's mark. Ghallanda's innkeepers hear everything worth knowing in a community — and they don't sell information, preferring to build friendship and deal in favors. |
| Human | Mark of Finding | House Tharashk's mark, carried by humans (and half-orcs). Alone among the dragonmarks, Finding is carried by two races. |
| Human | Mark of Handling | House Vadalis's mark. Vadalis breeds and trains the animals that feed, carry, and serve Khorvaire — and its most innovative members breed stranger things still. |
| Human | Mark of Making | House Cannith's mark. Cannith dominates all forms of manufacturing, mystical and mundane — and its forgeholds use streamlined production to arm nations, including the makers of the warforged. |
| Human | Mark of Passage | House Orien's mark. Orien has dominated transportation for centuries — caravans, coaches, and the lightning rail — and its heirs can step between places the way others step across a room. |
| Human | Mark of Sentinel | House Deneith's mark. Deneith's Blademarks Guild sells protection across Khorvaire, and its Sentinel Marshals hold the authority to pursue criminals and enforce the law across the length of the continent. |
| Aasimar | Protector Aasimar | Charged by celestial powers to guard the weak and strike at evil. Wings of light manifest their divine mission. |
| Aasimar | Scourge Aasimar | Touched by divine light that burns intensely within. They mask their celestial nature until unleashing devastating radiance. |
| Aasimar | Fallen Aasimar | Their inner light has been touched by shadow. Dark wings and an aura of fear mark their separation from celestial grace. |

### Species that show the fixed sentence

Aarakocra, Firbolg, Genasi, Goblin, Bugbear, Hobgoblin, Kenku, Tabaxi, Tortle, Centaur, Loxodon, Minotaur, Simic Hybrid, Vedalken, Changeling, Kalashtar, Shifter, Orc.

## Appendix 2 — Glossary marks

The `?` beside a text that names a damage type or weapon property. Its screen-reader label is “What these terms mean”.

### Damage types (13)

| Term | Text of the mark |
|---|---|
| Acid | Acid damage: Corrosive liquids, digestive enzymes. |
| Bludgeoning | Bludgeoning damage: Blunt objects, constriction, falling. |
| Cold | Cold damage: Freezing water, icy blasts. |
| Fire | Fire damage: Flames, unbearable heat. |
| Force | Force damage: Pure magical energy. |
| Lightning | Lightning damage: Electricity. |
| Necrotic | Necrotic damage: Life-draining energy. |
| Piercing | Piercing damage: Fangs, puncturing objects. |
| Poison | Poison damage: Toxic gas, venom. |
| Psychic | Psychic damage: Mind-rending energy. |
| Radiant | Radiant damage: Holy energy, searing radiation. |
| Slashing | Slashing damage: Claws, cutting objects. |
| Thunder | Thunder damage: Concussive sound. |

### Weapon properties (10)

| Term | Text of the mark |
|---|---|
| Ammunition | Ammunition: Ammunition is expended on use. Loading weapons need a free hand to load. A ranged weapon in melee has Disadvantage on attack rolls within 5 ft of a hostile creature that can see you and isn't Incapacitated. |
| Finesse | Finesse: Use Strength or Dexterity (your choice) for attack and damage rolls. |
| Heavy | Heavy: You have Disadvantage on attack rolls with a Heavy weapon if it is a Melee weapon and your Strength score isn't at least 13 or if it is a Ranged weapon and your Dexterity score isn't at least 13. |
| Light | Light: Can be used for two-weapon fighting with another Light weapon. |
| Loading | Loading: You can make only one attack with it per action, Bonus Action, or Reaction, regardless of Extra Attack. |
| Range | Range: Short/long range in feet; attacks beyond short range (up to long) have Disadvantage. |
| Reach | Reach: Adds 5 feet to your reach with this weapon. |
| Thrown | Thrown: Can be thrown as a ranged attack; uses the listed range. |
| Two-handed | Two-handed: Requires two hands to use. |
| Versatile | Versatile: Can be used one- or two-handed; the versatile damage applies when wielded in two hands. |

### Where each mark appears today

Only texts a player can reach. Ancestry feats were read from a copy of the game’s database; everything else from the code.

**Mixed Ancestry parent traits** — 2 of 31 texts

| Text it sits beside | Mark text |
|---|---|
| Aasimar (parent): Celestial Resistance — Resistance to Necrotic and Radiant damage | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Dwarf (parent): Dwarven Resilience — Resistance to poison, adv on saves vs poisoned | Poison damage: Toxic gas, venom. |

**Versatile feat effect (both places)** — 1 of 11 texts

| Text it sits beside | Mark text |
|---|---|
| Energy Affinity — Choose one: Mind — psychic resistance + the Mind Sliver cantrip; Soul — radiant resistance + the Sacred Flame cantrip; Death — necrotic resistance + the Toll the Dead cantrip. The cantrip is granted, never counted against cantrips known or prepared | Psychic damage: Mind-rending energy. Radiant damage: Holy energy, searing radiation. Necrotic damage: Life-draining energy. |

**Species traits (also Review, when no variant is chosen)** — 4 of 38 texts

| Text it sits beside | Mark text |
|---|---|
| Dwarf — Dwarven Resilience - Advantage on saving throws against poison, resistance to poison damage | Poison damage: Toxic gas, venom. |
| Tiefling — Hellish Resistance - Resistance to fire damage | Fire damage: Flames, unbearable heat. |
| Aasimar — Celestial Resistance - Resistance to necrotic and radiant damage | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Warforged — Constructed Resilience - Advantage on saves against poison, resistance to poison damage, immune to disease, doesn't need to eat/drink/breathe, doesn't need to sleep | Poison damage: Toxic gas, venom. |

**Variant traits (also Review)** — 20 of 200 texts

| Text it sits beside | Mark text |
|---|---|
| Dragonborn — Black Dragonborn — Breath Weapon - 5 by 30 ft. line (Dex. save), Acid damage | Acid damage: Corrosive liquids, digestive enzymes. |
| Dragonborn — Blue Dragonborn — Breath Weapon - 5 by 30 ft. line (Dex. save), Lightning damage | Lightning damage: Electricity. |
| Dragonborn — Brass Dragonborn — Breath Weapon - 5 by 30 ft. line (Dex. save), Fire damage | Fire damage: Flames, unbearable heat. |
| Dragonborn — Bronze Dragonborn — Breath Weapon - 5 by 30 ft. line (Dex. save), Lightning damage | Lightning damage: Electricity. |
| Dragonborn — Copper Dragonborn — Breath Weapon - 5 by 30 ft. line (Dex. save), Acid damage | Acid damage: Corrosive liquids, digestive enzymes. |
| Dragonborn — Gold Dragonborn — Breath Weapon - 15 ft. cone (Dex. save), Fire damage | Fire damage: Flames, unbearable heat. |
| Dragonborn — Green Dragonborn — Breath Weapon - 15 ft. cone (Con. save), Poison damage | Poison damage: Toxic gas, venom. |
| Dragonborn — Red Dragonborn — Breath Weapon - 15 ft. cone (Dex. save), Fire damage | Fire damage: Flames, unbearable heat. |
| Dragonborn — Silver Dragonborn — Breath Weapon - 15 ft. cone (Con. save), Cold damage | Cold damage: Freezing water, icy blasts. |
| Dragonborn — White Dragonborn — Breath Weapon - 15 ft. cone (Con. save), Cold damage | Cold damage: Freezing water, icy blasts. |
| Dwarf — Mountain Dwarf — Dwarven Resilience - Advantage on saving throws against poison, resistance to poison damage | Poison damage: Toxic gas, venom. |
| Dwarf — Hill Dwarf — Dwarven Resilience - Advantage on saving throws against poison, resistance to poison damage | Poison damage: Toxic gas, venom. |
| Dwarf — Mark of Warding — Dwarven Resilience - Advantage on saving throws against poison, resistance to poison damage | Poison damage: Toxic gas, venom. |
| Halfling — Stout Halfling — Stout Resilience - Advantage on saving throws against poison, resistance to poison damage | Poison damage: Toxic gas, venom. |
| Aasimar — Protector Aasimar — Celestial Resistance - Resistance to necrotic and radiant damage | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Aasimar — Protector Aasimar — Radiant Soul - Once per long rest, unleash divine energy for 1 minute. You can fly with 30 ft speed and deal extra radiant damage equal to your level once per turn | Radiant damage: Holy energy, searing radiation. |
| Aasimar — Scourge Aasimar — Celestial Resistance - Resistance to necrotic and radiant damage | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Aasimar — Scourge Aasimar — Radiant Consumption - Once per long rest, radiate intense light for 1 minute. You deal radiant damage equal to half your level to yourself and enemies within 10 ft at start of your turns | Radiant damage: Holy energy, searing radiation. |
| Aasimar — Fallen Aasimar — Celestial Resistance - Resistance to necrotic and radiant damage | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Aasimar — Fallen Aasimar — Necrotic Shroud - Once per long rest, unleash divine energy for 1 minute. Creatures within 10 ft must make CHA save or be frightened. Deal extra necrotic damage equal to your level once per turn | Necrotic damage: Life-draining energy. |

**Ancestry feats** — 4 of 42 texts

| Text it sits beside | Mark text |
|---|---|
| aasimar_fallen: Shadowed Blood — Your Celestial Resistance becomes asymmetric: you retain resistance to necrotic damage but lose resistance to radiant damage — your corruption refuses the light. In exchange, you gain resistance to psychic damage. | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. Psychic damage: Mind-rending energy. |
| aasimar_fallen: Mourner's Gift — Your Healing Hands heals for half its normal amount but transfers the wound to you as necrotic damage equal to half the healing done. Once started, this effect cannot be refused. | Necrotic damage: Life-draining energy. |
| aasimar_scourge: Burning Presence — When a creature ends its turn within 5 feet of you, you can deal 1d4 radiant damage to it. You can use this ability a number of times equal to your proficiency bonus, regaining all uses on a long rest. | Radiant damage: Holy energy, searing radiation. |
| drow: Lolth's Scion — You gain resistance to poison damage and advantage on saves against being poisoned. By concentrating for 1 minute, you can detect poison in any food, drink, or surface within 10 feet of you. | Poison damage: Toxic gas, venom. |

**Subclass descriptions** — 5 of 163 texts

| Text it sits beside | Mark text |
|---|---|
| artificer: Alchemist — A brewer of experimental elixirs who heals and harms with acid, fire, and poison. You produce random elixirs each morning, add Intelligence to your healing and acid, fire, or poison spells, cast Lesser Restoration for free, and at your peak your spells carry extra force damage while you resist acid and poison. | Force damage: Pure magical energy. |
| artificer: Battle Smith — A smith who fights beside a Steel Defender construct and strikes with Intelligence through magic weapons. You mend and bolster your defender, your strikes and its rend carry extra force damage or healing, and at your peak both grow stronger while attackers who hit your defender take force damage in return. | Force damage: Pure magical energy. |
| blood_hunter: Order of the Mutant — A blood hunter who drinks mutagens to reshape body and mind for the hunt ahead. Each formula trades a gift for a cost, you grow immune to poison, and at your peak you can swap one mutation for another in the heat of battle. | Poison damage: Toxic gas, venom. |
| cleric: Forge Domain — A smith-cleric who blesses metal, crafts it with prayer, and wears it like a second skin. Your weapons and armor gain magic, your strikes burn with fire, and at your peak you are immune to fire and armored against all but magical blows. | Fire damage: Flames, unbearable heat. |
| sorcerer: Storm Sorcery — A sorcerer of wind and thunder who flies on every spell they cast. You speak the storm's tongue, resist lightning and thunder, strike back when hit, and at your peak you are immune to lightning and thunder and fly at will. | Lightning damage: Electricity. Thunder damage: Concussive sound. |

**Level-1 invocations** — 0 of 5 texts (no mark).

**Fighting styles** — 4 of 10 texts

| Text it sits beside | Mark text |
|---|---|
| Great Weapon Fighting — When you roll damage for an attack with a Melee weapon you hold with two hands, treat any 1 or 2 on a damage die as a 3; the weapon must have the Two-Handed or Versatile property | Two-handed: Requires two hands to use. Versatile: Can be used one- or two-handed; the versatile damage applies when wielded in two hands. |
| Thrown Weapon Fighting — +2 to the damage roll when you hit with a ranged attack roll using a weapon that has the Thrown property | Thrown: Can be thrown as a ranged attack; uses the listed range. |
| Two-Weapon Fighting — When you make an extra attack as a result of using a weapon with the Light property, add your ability modifier to that attack's damage if you are not already adding it | Light: Can be used for two-weapon fighting with another Light weapon. |
| Unarmed Fighting — When you hit with an Unarmed Strike and deal damage, deal 1d6 + Strength modifier bludgeoning damage instead, or 1d8 if you are not holding any weapons or a Shield when you make the attack roll; at the start of each of your turns, you can deal 1d4 bludgeoning damage to one creature Grappled by you | Bludgeoning damage: Blunt objects, constriction, falling. |

**Level-1 theme abilities** — 0 of 21 texts (no mark).

**Theme origin feats** — 0 of 21 texts (no mark).

**Theme abilities at 5, 11 and 17** — 5 of 63 texts

| Text it sits beside | Mark text |
|---|---|
| Sailor, level 17: Master of the Deep — Expertise Die d6; cold resistance + 30 min underwater breathing; 1/LR 1-mile underwater recon; Storm's Chosen passive + 1/LR surge. | Cold damage: Freezing water, icy blasts. Thunder damage: Concussive sound. |
| Haunted One, level 17: Gaze into the Abyss — Expertise Die d6; necrotic/psychic resistance; 1/LR confrontation (Banish/Bind/Break on undead/fiend/aberration); 30-ft Aura of Unease. | Necrotic damage: Life-draining energy. Psychic damage: Mind-rending energy. |
| Hermit, level 17: Transcendence — Expertise Die d6; psychic resistance + charm/madness immunity; 1/LR 10-min transcendence (Sight/Projection/Mind); 1/arc Discovery deepens. | Psychic damage: Mind-rending energy. |
| Mercenary Veteran, level 17: Death's Veteran — Expertise Die d6; nonmagical physical resistance; 1/LR drop-to-1-HP reaction; 1/arc 3d6 mercenary force; 1/LR Dead Eye (advantage + max damage on hit, gambled). | Bludgeoning damage: Blunt objects, constriction, falling. Piercing damage: Fangs, puncturing objects. Slashing damage: Claws, cutting objects. |
| Folk Hero, level 11: Legend in the Making — Expertise Die d4; geographic fame tiers; 1/LR 3d6 commoner militia; commoner ally fear save advantage. | Bludgeoning damage: Blunt objects, constriction, falling. Piercing damage: Fangs, puncturing objects. |

**Resistances line** — 21 of 21 texts

| Text it sits beside | Mark text |
|---|---|
| Dragonborn — Black Dragonborn — Resistances: acid | Acid damage: Corrosive liquids, digestive enzymes. |
| Dragonborn — Blue Dragonborn — Resistances: lightning | Lightning damage: Electricity. |
| Dragonborn — Brass Dragonborn — Resistances: fire | Fire damage: Flames, unbearable heat. |
| Dragonborn — Bronze Dragonborn — Resistances: lightning | Lightning damage: Electricity. |
| Dragonborn — Copper Dragonborn — Resistances: acid | Acid damage: Corrosive liquids, digestive enzymes. |
| Dragonborn — Gold Dragonborn — Resistances: fire | Fire damage: Flames, unbearable heat. |
| Dragonborn — Green Dragonborn — Resistances: poison | Poison damage: Toxic gas, venom. |
| Dragonborn — Red Dragonborn — Resistances: fire | Fire damage: Flames, unbearable heat. |
| Dragonborn — Silver Dragonborn — Resistances: cold | Cold damage: Freezing water, icy blasts. |
| Dragonborn — White Dragonborn — Resistances: cold | Cold damage: Freezing water, icy blasts. |
| Dwarf — Resistances: poison | Poison damage: Toxic gas, venom. |
| Dwarf — Mountain Dwarf — Resistances: poison | Poison damage: Toxic gas, venom. |
| Dwarf — Hill Dwarf — Resistances: poison | Poison damage: Toxic gas, venom. |
| Dwarf — Mark of Warding — Resistances: poison | Poison damage: Toxic gas, venom. |
| Halfling — Stout Halfling — Resistances: poison | Poison damage: Toxic gas, venom. |
| Tiefling — Resistances: fire | Fire damage: Flames, unbearable heat. |
| Aasimar — Resistances: necrotic, radiant | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Aasimar — Protector Aasimar — Resistances: necrotic, radiant | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Aasimar — Scourge Aasimar — Resistances: necrotic, radiant | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Aasimar — Fallen Aasimar — Resistances: necrotic, radiant | Necrotic damage: Life-draining energy. Radiant damage: Holy energy, searing radiation. |
| Warforged — Resistances: poison | Poison damage: Toxic gas, venom. |

**Species traits under “Species grants”** — no mark: in every playable species and variant, the Resistances line already defines the terms.

**Level-1 theme ability (Review)** — 0 of 21 texts (no mark).

**Magic Initiate effect** (the page text above entries about its spells, no mark):

> Choose one spell list — Cleric, Druid, or Wizard; learn two cantrips and one level 1 spell from it (Intelligence, Wisdom, or Charisma is your spellcasting ability, chosen when you take the feat); the level 1 spell is always prepared, castable once per Long Rest without a slot and with spell slots thereafter

## Appendix 3 — Class facts (entry B2-2)

| Class | Tooltip | Class description it follows |
|---|---|---|
| Artificer | Hit die d8. Saving throws: Con, Int. Primary ability: Int. Spellcasting (Int). | A master of magical invention, blending magic and craftsmanship into devices no one else could build. You arm your party with infusions and gadgets, and solve problems with a tool you made yourself. |
| Barbarian | Hit die d12. Saving throws: Str, Con. Primary ability: Str. No spellcasting. | A fierce warrior who fights with raw fury, shrugging off blows that would kill anyone else. When you rage, you hit harder, endure longer, and become the wall between your party and everything trying to kill them. |
| Bard | Hit die d8. Saving throws: Dex, Cha. Primary ability: Cha. Spellcasting (Cha). | A performer whose music, stories, and wit carry real magic. You lift your allies, cut your enemies down with a word, and talk your way through doors that swords can't open. |
| Blood Hunter | Hit die d10. Saving throws: Dex, Int. Primary ability: Str, Dex, Int. No spellcasting. | A hunter who turned forbidden blood magic against the monsters it was made to serve. You carve runes into your own flesh to hunt what others fear, and you pay for that power in blood — sometimes yours. |
| Cleric | Hit die d8. Saving throws: Wis, Cha. Primary ability: Wis. Spellcasting (Wis). | You are your god's hand in the world — mending the wounded, turning back the dead, and calling down holy power when the fight turns desperate. Your domain shapes everything: a Life cleric heals, a War cleric leads the charge, a Trickery cleric is never where you think they are. |
| Druid | Hit die d8. Saving throws: Int, Wis. Primary ability: Wis. Spellcasting (Wis). | A priest of the Old Faith, bound to the wild — forests, storms, beasts, and the turning of seasons. You wear animal shapes as easily as your own skin, and call down the fury of nature on anything that threatens the wild. |
| Duelist | Hit die d10. Saving throws: Str, Dex. Primary ability: Str, Dex. No spellcasting. | A swordfighter who wins on nerve and positioning, not brute force. You read your opponent, strike at the perfect moment, and turn their own strength against them — one clean duel at a time. |
| Fighter | Hit die d10. Saving throws: Str, Con. Primary ability: Str, Dex. No spellcasting. | A master of arms who wins fights through skill, discipline, and sheer stubbornness. No tricks, no bargains — just the best-trained sword, bow, or shield on the field, and the grit to keep standing when everyone else falls. |
| Monk | Hit die d8. Saving throws: Str, Dex. Primary ability: Dex, Wis. No spellcasting. | A master of martial arts who turned their own body into a weapon. You move faster than the eye, strike where it hurts most, and need nothing but discipline to do it. |
| Paladin | Hit die d10. Saving throws: Wis, Cha. Primary ability: Str, Cha. Spellcasting (Cha). | A holy warrior bound to a sacred oath — and the oath is the point. You smite evil with divine power, shield your allies with your very presence, and hold the line no matter what it costs. |
| Pugilist | Hit die d8. Saving throws: Str, Con. Primary ability: Str, Con. No spellcasting. | A scrappy brawler who fights with fists, grit, and street smarts. You don't need a sword — you need a barstool, a dirty trick, and the stubbornness to get back up one more time than the other person. |
| Ranger | Hit die d10. Saving throws: Str, Dex. Primary ability: Dex, Wis. Spellcasting (Wis). | A warrior of the wild edges, where civilization ends and the monsters begin. You track, hunt, and endure where others get lost, and your bow — and your nature magic — speak for the frontier. |
| Rogue | Hit die d8. Saving throws: Dex, Int. Primary ability: Dex. No spellcasting. | A scoundrel who wins with stealth, trickery, and a blade in the dark. You pick the lock, spot the trap, and strike where it hurts before anyone knows you were there. |
| Sorcerer | Hit die d6. Saving throws: Con, Cha. Primary ability: Cha. Spellcasting (Cha). | A spellcaster whose magic is in their blood — a gift, a curse, or a bloodline they never asked for. You don't study spells; you are the spell, raw and wild, and your power answers to instinct before it answers to you. |
| Spellshot | Hit die d8. Saving throws: Dex, Int. Primary ability: Dex, Int. Spellcasting (Int). | A gunslinger who channels magic through firearms. You fight in the thick of danger, building power with every shot, and spend it to cast spells and fire shots no ordinary gun could make. |
| Warden | Hit die d10. Saving throws: Str, Con. Primary ability: Con, Str. No spellcasting. | An unyielding sentinel who holds the line so no one else has to. You mark the foes that matter, hold them where they stand, and keep fighting below half health where anyone else would fall. |
| Warlock | Hit die d8. Saving throws: Wis, Cha. Primary ability: Cha. Spellcasting (Cha). | A wielder of magic won by bargain with an extraplanar entity. Your patron gives you power other casters spend a lifetime studying for — and the price of that bargain follows you everywhere. |
| Warlord | Hit die d8. Saving throws: Wis, Cha. Primary ability: Cha. No spellcasting. | A charismatic battlefield leader who wins fights by making everyone around them better. You inspire allies, call the shots, and turn a losing battle with a single command. |
| Wizard | Hit die d6. Saving throws: Int, Wis. Primary ability: Int. Spellcasting (Int). | A scholarly magic-user who bends reality through study, preparation, and a spellbook full of answers. You have a spell for every problem — if you've had time to prepare it. |

Classes that can’t be chosen: Magus, Scholar, Blackguard.

## Appendix 4 — Subclass choices (entry B2-10)

Every choice of every subclass in the registry, including subclasses of classes that can’t be chosen yet. The creator shows a choice’s label as the choice name below.

| Class | Subclass | Choice | Tooltip |
|---|---|---|---|
| Artificer | Armorer | Armorer Model | Your subclass asks for this choice at level 3. |
| Barbarian | Path of the Wild Heart | Wild Heart Animal | Your subclass asks for this choice at level 3. |
| Barbarian | Path of the Wild Heart | Wild Heart Aspect | Your subclass asks for this choice at level 6. |
| Barbarian | Path of the Wild Heart | Wild Heart Power | Your subclass asks for this choice at level 14. |
| Barbarian | Path of the Storm Herald | Storm Environment | Your subclass asks for this choice at level 3. |
| Barbarian | Path of the Mountain | Pilgrimage Mountain | Your subclass asks for this choice at level 3. |
| Barbarian | Path of Giants | Giant Type | Your subclass asks for this choice at level 3. |
| Bard | College of Lore | Lore Bonus Skills | Your subclass asks for this choice. |
| Bard | College of Swords | Swords Fighting Style | Your subclass asks for this choice at level 3. |
| Bard | College of the Moon | Moon Lore Skill | Your subclass asks for this choice. |
| Bard | College of the Weaver | Weavers Attire Costume | Your subclass asks for this choice at level 3. |
| Blood Hunter | Order of the Profane Soul | Patron | Your subclass asks for this choice at level 3. |
| Cleric | Order Domain | Order Bonus Skill | Your subclass asks for this choice. |
| Cleric | Revelry Domain | Revel Trait | Your subclass asks for this choice at level 3. |
| Cleric | Knowledge Domain | Knowledge Skills | Your subclass asks for this choice. |
| Druid | Circle of the Land | Land Type | Your subclass asks for this choice. You can change it whenever you finish a Long Rest. |
| Druid | Circle of the Stars | Starry Constellation | Your subclass asks for this choice. You choose again each time you assume your Starry Form. |
| Druid | Circle of the Shepherd | Spirit Totem | Your subclass asks for this choice at level 3. |
| Druid | Circle of Sand | Spirit Form | Your subclass asks for this choice at level 3. |
| Fighter | Champion | Additional Fighting Style | Your subclass asks for this choice at level 7. |
| Fighter | Battle Master | Battle Master Maneuvers | Your subclass asks for this choice at level 3. |
| Fighter | Arcane Archer | Arcane Archer Lore Skill | Your subclass asks for this choice at level 3. |
| Fighter | Arcane Archer | Arcane Archer Lore Cantrip | Your subclass asks for this choice at level 3. |
| Fighter | Arcane Archer | Arcane Shot Options | Your subclass asks for this choice at level 3. |
| Fighter | Cavalier | Cavalier Bonus Proficiency | Your subclass asks for this choice at level 3. |
| Fighter | Samurai | Samurai Bonus Proficiency | Your subclass asks for this choice at level 3. |
| Fighter | Monster Hunter | Hunter Teachings Skills | Your subclass asks for this choice at level 3. |
| Fighter | Monster Hunter | Quarry Type | Your subclass asks for this choice at level 3. |
| Fighter | Monster Hunter | Hunter Exotic Language | Your subclass asks for this choice at level 3. |
| Fighter | Banneret | Envoy Skill | Your subclass asks for this choice. |
| Fighter | Islander | Island Dweller Tool | Your subclass asks for this choice at level 3. |
| Fighter | Islander | Elemental Strength Type | Your subclass asks for this choice at level 10. |
| Monk | Warrior of the Kensei | Kensei Weapons | Your subclass asks for this choice. You choose two weapon types, and one more at levels 6, 11, and 17. Each must be a simple or martial weapon without the Heavy or Special property; a longbow is allowed. |
| Paladin | Oath of the Noble Genies | Splendor Skill | Your subclass asks for this choice. |
| Ranger | Beast Master | Primal Beast Statblock | Your subclass asks for this choice. |
| Ranger | Fey Wanderer | Otherworldly Glamour Skill | Your subclass asks for this choice. |
| Ranger | Hunter | Hunters Prey | Your subclass asks for this choice. You can change it whenever you finish a Short or Long Rest. |
| Ranger | Hunter | Defensive Tactics | Your subclass asks for this choice. You can change it whenever you finish a Short or Long Rest. |
| Rogue | Mastermind | Mastermind Gaming Set | Your subclass asks for this choice. You choose one gaming set. |
| Rogue | Mastermind | Mastermind Languages | Your subclass asks for this choice. You choose two languages. |
| Rogue | Scion of the Three | Dread Allegiance | Your subclass asks for this choice. You can change it whenever you finish a Long Rest. |
| Sorcerer | Draconic Sorcery | Draconic Affinity | Your subclass asks for this choice. |
| Sorcerer | Divine Soul | Divine Affinity | Your subclass asks for this choice. It decides which affinity spell you gain. |
| Sorcerer | Planar Magic | Planar Affinity | Your subclass asks for this choice at level 3. |
| Warlock | Fiend Patron | Fiendish Resilience Type | Your subclass asks for this choice. |
| Warlock | The Ancient Dragon | Dragon Patron Type | Your subclass asks for this choice at level 3. |
| Warlord | Paragon's Presence | Fighting Style | Your subclass asks for this choice at level 3. |
| Wizard | Diviner | Third Eye Benefit | Your subclass asks for this choice. |
| Wizard | Bladesinger | Bladesinger Skill | Your subclass asks for this choice. |
| Wizard | Runecrafter | Runic Empowerment Runes | Your subclass asks for this choice at level 3. |
| Warden | Grey Watchman | Battle Maneuvers | Your subclass asks for this choice at level 3. |
| Magus | The Primordial Seal | Elemental Alignment | Your subclass asks for this choice at level 7. |
| Scholar | Tactician | Tactician Fighting Style | Your subclass asks for this choice at level 3. |
| Duelist | The Blade | Additional Fighting Style | Your subclass asks for this choice at level 6. |

## Appendix 5 — Ability scores (entry B4-3)

| Ability | Tooltip |
|---|---|
| Strength | Melee attack and damage rolls, carrying capacity, Athletics (climbing, jumping, swimming), and forcing open doors or breaking objects. |
| Dexterity | Ranged attacks, AC in light armor, initiative, Acrobatics, Sleight of Hand, and Stealth. |
| Constitution | Hit points per level, holding concentration on spells under duress, and resisting poison, disease, and exhaustion. |
| Intelligence | Wizard and Artificer spellcasting; Arcana, History, Investigation, Nature, and Religion checks. |
| Wisdom | Cleric, Druid, and Ranger spellcasting; Animal Handling, Insight, Medicine, Perception, and Survival. |
| Charisma | Bard, Sorcerer, Warlock, and Paladin spellcasting; Deception, Intimidation, Performance, and Persuasion. |

## Appendix 6 — Conditions (entries G1, I2 and I3)

The hover text on the session screen adds “{name}: ” in front and “ (click to remove)” after.

| Condition | Text |
|---|---|
| Blinded | Cannot see. Auto-fail checks requiring sight. Attack rolls against have advantage, attacks made have disadvantage. |
| Charmed | Cannot attack the charmer. Charmer has advantage on social checks against you. |
| Deafened | Cannot hear. Auto-fail checks requiring hearing. |
| Frightened | Disadvantage on ability checks and attacks while source of fear is in line of sight. Cannot willingly move closer to fear source. |
| Grappled | Speed becomes 0. Ends if grappler is incapacitated or forced apart. |
| Incapacitated | Cannot take actions or reactions. |
| Invisible | Cannot be seen without magic or special sense. Advantage on attack rolls, attacks against have disadvantage. |
| Paralyzed | Incapacitated, cannot move or speak. Auto-fail STR and DEX saves. Attacks have advantage, melee hits are auto-crits. |
| Petrified | Transformed to stone. Weight x10, no aging. Incapacitated, unaware. Resistance to all damage. Immune to poison and disease. |
| Poisoned | Disadvantage on attack rolls and ability checks. |
| Prone | Disadvantage on attack rolls. Melee attacks against have advantage, ranged attacks have disadvantage. Must use half movement to stand. |
| Restrained | Speed becomes 0. Attacks have disadvantage, attacks against have advantage. Disadvantage on DEX saves. |
| Stunned | Incapacitated, cannot move, can only speak falteringly. Auto-fail STR and DEX saves. Attacks against have advantage. |
| Unconscious | Incapacitated, cannot move or speak, unaware. Drop what held, fall prone. Auto-fail STR/DEX saves. Attacks have advantage, melee auto-crit. |
| Exhaustion 1 | Disadvantage on ability checks. |
| Exhaustion 2 | Speed halved. |
| Exhaustion 3 | Disadvantage on attack rolls and saving throws. |
| Exhaustion 4 | Hit point maximum halved. |
| Exhaustion 5 | Speed reduced to 0. |
| Exhaustion 6 | Death. |

## Appendix 7 — Time flow (Stats tab)

| Button | Text |
|---|---|
| Real-Time | 1 real hour = 1 in-game hour |
| Leisurely | 1 real hour = 4 in-game hours |
| Normal | 1 real hour = 8 in-game hours |
| Fast | 1 real hour = 12 in-game hours |
| Montage | 1 real hour = 1 in-game day |

## Appendix 8 — Achievements (Stats tab)

| Achievement | Hover text |
|---|---|
| First Blood | Complete your first combat encounter. (+50 XP) |
| Battle Hardened | Complete 10 combat encounters. (+200 XP) (+50 gp) |
| Dragon Slayer | Defeat a dragon in combat. (+500 XP) (+200 gp) |
| Survivor | Survive a deadly encounter. (+100 XP) |
| Wanderer | Visit 5 different locations. (+75 XP) |
| Cartographer | Visit 10 different locations. (+200 XP) (+50 gp) |
| Trailblazer | Discover a hidden location. (+100 XP) |
| Diplomat | Reach Friendly standing with 3 different factions. (+150 XP) (+100 gp) |
| Silver Tongue | Reach Allied disposition with any NPC. (+100 XP) |
| Faction Champion | Complete a faction quest. (+200 XP) |
| First Gold | Accumulate 100 gold pieces. (+50 XP) |
| Treasure Hunter | Find loot in 5 adventures. (+150 XP) (+75 gp) |
| Chapter One | Advance a quest to its next stage. (+75 XP) |
| Hero's Journey | Complete a main quest. (+500 XP) (+200 gp) |
| Side Tracked | Complete 3 side quests. (+150 XP) (+50 gp) |
| Fellowship | Recruit your first companion. (+75 XP) |
| Band of Brothers | Recruit 3 companions. (+200 XP) |
| Loyal Friend | Reach Devoted loyalty with a companion. (+300 XP) |
| Keeper of Secrets | Discover a companion's hidden secret. (+150 XP) |
| First Session | Complete your first DM session. (+25 XP) |
| Veteran | Complete 10 DM sessions. (+300 XP) (+100 gp) |
| Rising Power | Level up for the first time. (+50 XP) |

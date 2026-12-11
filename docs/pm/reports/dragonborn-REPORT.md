# Report: Dragonborn in the creator (2026-12-11)

Brief: `docs/pm/dragonborn/BRIEF.md`

## Understanding

A solo D&D game with an AI Dungeon Master. This job fixes the Dragonborn step of the character
creator: describe each dragon type, put traits in one order, make the traits follow the picked type,
show one dragon-type picker, and let Heritage's Gift teach a language the character does not
already have.

**One difference from the brief:** item 3 mentions breath shape and save. Under the 2024 rules in
the game, these are the same for every dragon type (cone or line, chosen at each use; Dexterity
save). Only the damage type changes, so that is what updates. The shape and save are still shown.

## Verdict

**BUILT + GREEN** on the touched suites. The full `npm test` was not run, per the brief.

**Pulled:** `phase-4-hybrid-combat` at `8bda154`, version 1.0.266, up to date with origin.
**Shipped as:** 1.0.267. PC repo: `D:\DnD Meta Game\dnd-meta-game`.

## What the player sees now

1. **A description of each dragon type**, under the picker once a type is chosen. All ten are below.
2. **One trait order for every species:** Languages, then Darkvision (if the species has it), then
   the rest. Dragonborn and Drow were the two out of line.
3. **Traits follow the dragon type.** Draconic Ancestry, Breath Weapon and Damage Resistance name the
   picked dragon and its damage, on the Species view, on Review and on the character sheet. Mixed
   Ancestry traits do the same in the creator. Draconblood and Ravenite are not promised a resistance.
4. **One dragon-type picker**, on the Species view. Choosing a variant afterwards keeps the type.
5. **Heritage's Gift** asks for a skill and then any language. Common and Draconic are grayed out as
   already known. The pick shows on Review and on the sheet, and the character cannot be created
   without it.

## The ten descriptions, for review

These are new writing, drawn from the usual temperament of each dragon color and not checked against
any book.

### Black
Black-scaled dragonborn tend to come from fens, drowned ruins and other places most people leave alone. Their clans are small, private and slow to forgive, and they teach their young to wait until an enemy is at a disadvantage. Outsiders find them grim and sharp-tongued. Those who win their trust find a patient ally who never forgets a kindness either.

### Blue
Blue-scaled dragonborn prize order. Their clans keep clear ranks, and everyone knows whom they answer to and who answers to them. Many grow up in dry, open country where storms can be seen a day away. They are proud, courteous and exacting, quick to take offense at mockery, and they carry out a promise to the letter.

### Brass
Brass-scaled dragonborn love talk. A guest in their camp is fed, given shade and then questioned happily until nightfall, and news is traded as seriously as coin. At home in hot, bare lands, they make natural guides, envoys and storytellers. They dislike giving orders or taking them, and will argue a point for the pleasure of it.

### Bronze
Bronze-scaled dragonborn are drawn to coasts, harbors and any cause worth defending. Their clans study old battles closely and ask who was in the right before asking who won. Disciplined and plain-spoken, they serve well as sailors, soldiers and sworn guards, and they find it very hard to walk past a wrong being done.

### Copper
Copper-scaled dragonborn value a quick wit above almost anything. Their gatherings run on riddles, pranks and long jokes that may take a year to pay off, and an elder who cannot take one in return loses respect. Many settle in rocky hills and work stone. They are lively friends, though careful with their money.

### Gold
Gold-scaled dragonborn are raised to set an example. Their clans stress study, self-command and fairness, and the young often spend years under a mentor before being trusted with a decision that matters. Others see them as dignified and a little distant. They think long before they act, and are very hard to turn once they have.

### Green
Green-scaled dragonborn are at home in deep forest and in any room where a bargain is being struck. Their families teach them to listen more than they speak and to learn what each person wants. Charming and calculating, they make formidable traders and advisers. Their loyalty is real, but it is given to few and seldom announced.

### Red
Red-scaled dragonborn do not like to come second. Their clans, often seated in high or smoking mountains, honor boldness, open challenge and deeds worth boasting of, and they keep careful count of what is owed to them. Hot-tempered and fiercely proud, they make tyrants or champions, and seldom anything quiet in between.

### Silver
Silver-scaled dragonborn seek out company, including that of people unlike themselves. Many leave their mountain homes to live in human towns or dwarf holds, and they collect the songs and customs they find there. Warm, curious and steadfast, they treat friends as kin and will stand in front of them without being asked.

### White
White-scaled dragonborn come from the cold places, where a clan that wastes anything does not last. They are hunters and trackers who judge others by what they can do and say little that they do not mean. Blunt to the point of rudeness, they remember every slight and every debt, and they do not abandon their own in a storm.

## Screenshots

In `docs/pm/dragonborn/screenshots/`:

- `dragon-red.png`: Red picked, traits showing Fire
- `dragon-silver.png`: Silver picked, traits showing Cold
- `variant-no-picker.png`: the Variant view, with no second picker
- `sheet.png`: a saved Silver Dragonborn, with Elvish from Heritage's Gift

## Test results

- Client build passes.
- 43 test files (those that reference a changed file, plus the species, mixed ancestry, ancestry feat
  engine and Stage 4 suites): all pass after one expected update.
- The one update: `species-2024-rebuild` asserted the old Dragonborn trait order (now 110/110).
- New: `tests/dragonborn-creator.test.js`, 24/24.
- In the running app, on a throwaway database: the traits changed as types were picked; the Variant
  view had no picker; the type survived choosing Ravenite; Review listed Common, Draconic, Elvish.
  Through the server, creation was refused without the language, then saved it.

## Not done / noticed

- The Dragonborn summary at the top of the species card still calls chromatic dragonborn "often cruel
  and cunning" and metallic ones "often honorable and just". The new descriptions are less absolute.
  It was outside this job.
- Other species choices (for example an Elf's spellcasting ability) still appear on both the Species
  and Variant views. The brief named only the dragon type.
- The character sheet's trait list has no entry for Draconblood or Ravenite, so it shows the base
  traits and not Forceful Presence or Vengeful Assault. This predates the job.
- Session cost was not measured.

## Decisions made (reversible, for veto)

- The picker stays on **Species**, next to the traits it changes. Moving it is a few lines.
- "One order" means Darkvision first, then each species' own order. A fuller ranking of every trait
  kind would be a larger change.
- An existing character with Heritage's Gift will be asked to pick the new language the next time it
  is saved in the creator.

## How to verify

`npm run dev`, then at :5173 create a character:

1. Pick Dragonborn. Darkvision sits directly under Languages.
2. Choose Red, then Silver, under Dragon type. The description and three traits change.
3. Open Variant. There is no dragon-type picker. Pick Ravenite and go back: the type is still set.
4. Open Ancestry feat, pick Heritage's Gift, choose a skill and a language.
5. Open Review. The language is in the list.

## Files changed

No migrations.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `ANCESTRY_FEATS.md` | edited | 93342 | `c2fc46205030963eeac513d57713496bb42311ee7f874b7c2768ae762f219c3f` |
| `client/package.json` | edited | 427 | `3ec1db8e9cce16b6ea986a290e5a1af9562930f2411aeceadf8c87bfa100557b` |
| `client/src/components/CharacterSheet.jsx` | edited | 278542 | `71509d5bee7c68bc4de9a5daa2c4c5d17b57022de742d7ed43ace1b3d288a528` |
| `client/src/components/creator-next/SpeciesChoicePickers.jsx` | edited | 4157 | `94aa11353cf83ee5a0c9448a5907ad38347a10ce29478033ee903b8efff24613` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | edited | 75248 | `3b45874d1834c841c10086770923e13bf442de3f6b4324e36ad89af72ff85fb6` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 57813 | `af52ffdb9cc0a04e2da129cadfc0bc2b6f00df200f90bb13bd4154fd3d854611` |
| `client/src/data/races.json` | edited | 18426 | `44c28442310a4a98b8e27c365708eb501d85e0502e7f8f5343fdf39fc8f0512d` |
| `client/src/data/traitDetails.js` | edited | 15552 | `a0f09c4fcf36ea7d16140ecbeb4fc79451d383f93b7d824d41bf79e310e60637` |
| `package.json` | edited | 1754 | `d69dfc0c8cf8d35f04f46e1eee2246eb5a511b8955a5c9d15859a280ce92abd7` |
| `server/data/ancestryFeats.js` | edited | 105180 | `c87474e5ec4f5f19e3113718e2189eb202262297770d80d3f71bb8f398395fbf` |
| `server/data/species/base2024.js` | edited | 13309 | `1d1f343bdbaba819528579ab0e10115adb97ce6b9397c36c8962cca037a2b50b` |
| `tests/species-2024-rebuild.test.js` | edited | 16765 | `ee7967286213531715fa7836f85ffd13766fb1190f44b7c6d2bbd9c349cb4ef5` |
| `docs/pm/dragonborn/BRIEF.md` | new | 1644 | `a24b1044cf616df6e2be4adecce515cefb20fef88b28ef476514ded69f96a14f` |
| `docs/pm/dragonborn/screenshots/dragon-red.png` | new | 215008 | `2041505efc23e55b4acc34376a11fe697d9d00708d78db4c2c5cb327cde95ce6` |
| `docs/pm/dragonborn/screenshots/dragon-silver.png` | new | 215765 | `751d88a4cbc575078fa69add66fe30c8095a70a937ae8f45c9c33cf636b4f071` |
| `docs/pm/dragonborn/screenshots/sheet.png` | new | 310105 | `f48baf7a2670a13d4d771357b8c04091a34d55ee9be97f962f1ce9f313f4128b` |
| `docs/pm/dragonborn/screenshots/variant-no-picker.png` | new | 107851 | `d21da0393bd138e128ce8b3bb727ef6ec35899bab224ef1483f8f6de7af1fc80` |
| `tests/dragonborn-creator.test.js` | new | 4613 | `c1960176f10893161b2eceb88e1b3b50b2285f38f4771ff1f72fc3385d1bd0b4` |

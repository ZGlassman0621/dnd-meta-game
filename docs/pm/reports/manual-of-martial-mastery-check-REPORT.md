# Nardo's Manual of Martial Mastery: what is in the game

Checked 2026-12-22 on `phase-4-hybrid-combat` at `e1ab81d` (v1.0.289). No code changed.

## Short answer

**All 53 feats are in the server's registry, but the game gives a player no way to take any of them.** The data is loaded and the DM prompt can describe a held feat. No screen offers one, and the engine applies none of their mechanics. The extracted data also differs from the PDF on prerequisites and ability increases.

The five local characters hold no Manual feat (`local.db`; no Turso URL is set in `.env`). There are no companion rows.

## 1. What is in the registry

37 Weapon Mastery and 16 Fighting Style feats, in `server/data/homebrew-manual-of-martial-mastery.json`, loaded by `server/data/featRegistry.js`. The five-feat subset has been replaced.

**Weapon Mastery (37):** Battleaxe, Blowgun, Club, Dagger, Dart, Flail, Glaive, Greataxe, Greatclub, Halberd, Handaxe, Hand Crossbow, Heavy Crossbow, Lance, Light Crossbow, Light Hammer, Longbow, Longsword, Mace, Maul, Morningstar, Musket, Pike, Pistol, Quarterstaff, Rapier, Scimitar, Shield, Shortbow, Shortsword, Sickle, Sling, Spear, Trident, War Pick, Warhammer, Whip (each "… Mastery").

**Fighting Style (16):** Anvil of Thunder, Bear Fang, Blowgun and Scimitar, Greatclub and Dart, Hammer and Piton, Hammer's Edge, Hand Crossbow and Greatsword, Maul and Greataxe, Morningstar and Wand, Shielded Axe, Spellrazor, Spinning Halberd, Three Mountains, Trident and Net, Turtle Dart, Weapon and Torch (each "… Style").

`npm test feat-registry` passes (22/22). It checks that the feats resolve, not that a player can get them or that the text matches the PDF.

## 2. Where a player can take them

| Place | Offered? | Why |
|---|---|---|
| Creator, origin feat (theme, Human Versatile) | No | Only `origin` category is accepted |
| Creator, fighting style | No | The list is the 10 book styles; the Manual's 16 are not in it |
| Level-up picker | No | It lists `client/src/data/feats.json` (91 entries), which has no Manual feat |
| Warlock origin-feat grant | No | Draws on origin feats only |
| Companions | No | No screen or play path writes a Manual feat to a companion |

**Prerequisites are not enforced for these feats.** This matters only outside the UI:

- The level-up route refuses a feat only if it is in neither the catalog nor the registry. A Manual feat is in the registry, so it is accepted with no checks.
- Tested on a throwaway database: a level-3 Wizard going to 4, Str 8, took **Anvil of Thunder Style** (needs warhammer and battleaxe proficiency) with **+1 Charisma**, and the server answered 200. The PDF allows only Strength or Constitution. **Battleaxe Mastery** with +1 Intelligence was also accepted.
- The character update route also accepts a `feats` list. From reading the code, the names are not checked (not tested).

## 3. What happens if a character has one

**DM prompt text only, for all 53.** No engine code refers to any Manual feat by name.

The DM sees the feat's name and summary under "FEAT EFFECTS", with an instruction that these override standard rules. The engine still judges hits and computes damage and AC without them.

| Feat | The text says | The engine does |
|---|---|---|
| Longsword Mastery | 1d10 damage, Finesse, Vex | Nothing from the feat: the normal longsword profile applies |
| Greatclub Mastery | +1d8 damage, +1 AC | Neither is added |
| Anvil of Thunder Style | Light and Nick on both weapons; a 3d6 thunder burst with a CON save | None of it is applied; there is no feat action for the burst |

A feat's "+1 ability" is applied only if the level-up request names the ability, which the UI never does for these feats.

I did not run a live model, so how the DM narrates these in play is untested. A held feat would show by name in the in-session quick reference; the character sheet's Fighting Style box would not show one added by level-up, since that path stores no category.

## 4. Broken, unreachable or half-wired

1. **Unreachable.** All 53 are absent from every picker.
2. **Unchecked back door.** The level-up route accepts any of them with any prerequisite unmet and a +1 to any ability.
3. **Not engine-enforced.** Numeric effects (damage dice, AC, weapon properties) would not happen in combat.
4. **Extraction errors.** Compared with the text of the PDF in the repo:
   - **21 feats lack the "Level 4+" prerequisite** the PDF gives: Club, Dart, Glaive, Greatclub, Handaxe, Heavy Crossbow, Light Crossbow, Longbow, Mace, Morningstar, Pike, Quarterstaff, Scimitar, Shield, Shortbow, Sickle, Sling, Spear, War Pick and Whip Mastery, and Three Mountains Style.
   - **7 feats lack their ability increase** (Strength or Constitution): Greatclub, Handaxe, Mace, Morningstar, Spear and War Pick Mastery, and Anvil of Thunder Style.
   - **Halberd Mastery** allows Dexterity in the data; the PDF does not.
   - Two of the original five are affected: Shield Mastery (prerequisite) and Anvil of Thunder Style (ability increase).
5. **Feature text is condensed.** The data holds summaries, not the PDF's wording. I spot-checked a few and did **not** verify every feature of all 53.

## If it is to be made playable

A job would need, in order: correct the data against the PDF; decide whether the 16 styles are level-up feats (as the PDF's "General Feat" heading says) or fighting-style choices; add the feats to the level-up catalog with prerequisites enforced, including weapon proficiencies; then decide which mechanics the engine applies and which stay with the DM. The last is by far the largest part.

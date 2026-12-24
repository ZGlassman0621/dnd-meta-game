# Brief — combat-decisions-followup: Zach's thirteen combat decisions applied

**Run on Sonnet** — bounded changes to code built in the previous job.
**Placement:** this file to `docs/pm/combat-decisions-followup/BRIEF.md`; report to `docs/pm/reports/combat-decisions-followup-REPORT.md`.
**Working copy:** `D:\DnD Meta Game` on the PC. Pull `phase-4-hybrid-combat` first; main is stale, never use it.
**Before any suite or live scene:** prove the throwaway database (own file per suite/scene, `PRAGMA database_list` checked, real database hash unchanged before/after — the 2026-12-22 incident: suites wrote to the real database; the six test-era backups must never be restored from).

## Goal (in play)

The combat job built all 50 rulings and left 13 narrowest-form defaults for Zach. He has now ruled on every one (2026-12-24). This job applies those rulings so combat plays exactly as decided — most importantly, dropping to 0 hit points no longer adds exhaustion. Zach reversed that rule the day after approving it: "Exhaustion sounds like something that will really ruin the fun of the game."

## Background

- Previous job: `combat-systems-review` (v1.0.302), report at `docs/pm/reports/combat-systems-review-REPORT.md`, sections 8–9 are the source of every item here.
- All rulings below are Zach's, 2026-12-24, unless marked verify-as-built. None is to be re-decided; where a ruling contradicts what was just built, the ruling wins and the just-built behavior changes.
- House rules ride their existing feature flags in `server/config/featureFlags.js`; keep that pattern.

## What to build

### 1. Ammunition
- Thrown weapons (javelins, handaxes) are physical items, never on the usage die. Verify as built; add a test if none pins it.
- Magical ammunition is counted individually like potions: each shot spends one, its bonus (e.g. +1 arrows) applies to the attack. Today it is not recognised as ammunition at all — fix recognition, counting, bonus, and refusal at zero.
- Restocking: buying or scavenging ammunition during a short rest tops the usage die back to a full d10. (Not any pickup at any time — short-rest top-up.)
- Verify as built, with tests: the die rolls only after a combat encounter in which that weapon was fired; ordinary ammunition never runs out mid-fight.

### 2. Spending exhaustion
- Companions may spend exhaustion, deciding for themselves as people (same menu: reroll, stop bleeding, turn a critical failure into a pass; one level each).
- Floor stands: spending can never take anyone into the sixth level.
- Two levels buy **casting beyond available slots**: cast a spell when no slot of its level remains. Only spell levels the caster actually has slots for — a 5th-level wizard out of 3rd-level slots may cast a 3rd-level spell this way, never a 4th-level one. This is the one unbuilt piece from the previous job; build it for player character and companions.

### 3. Exhaustion reversed and reserved
- **Remove exhaustion on dropping to 0 hit points entirely** — player character, companions, everyone. Death saves that follow carry no new penalty. Update every test that assumed it (including suites that forced the rescue roll lost or switched rules off to cope, where the workaround is now unnecessary).
- Exhaustion is reserved for true survival: forced marches, blizzards, starvation, days without sleep, escaping a collapsing dungeon. The Dungeon Master must not hand it out after ordinary tough fights — adjust prompt wording accordingly, with the secret-leak check on any prompt change.
- Failing forward: the Dungeon Master may decide a failed attempt succeeds at the cost of a level of exhaustion ("you scramble up before the ledge crumbles, but take a level from the strain"). It is the Dungeon Master's decision, **not** an offer the player accepts or refuses. Engine records the level; narration states the cost plainly.
- Recovery: on a short rest, spending 2 Hit Dice clears 1 level of exhaustion. Player character and companions. Long rest still removes one level as built.
- Chase exhaustion stays exactly as built (free dashes 3 + Constitution modifier, then difficulty 10 Constitution check or a level).

### 4. The 10% rescue
- The savior must be someone who could plausibly reach the place — but the list of plausible people is huge, so this is a wide net, not a narrow gate. A stranger may appear only where a stranger could plausibly be.
- Costs are the same for a lone hero and a whole party: lost gear and gold left behind, a debt owed to the savior, and the world moving on while they recover.
- No exhaustion on waking: they were saved and nursed to health. (With item 3, waking carries no rescue exhaustion at all.)

### 5. Counterspell identification
- Successful Arcana names the spell, **not** the slot level it was cast at. Verify as built.
- Knowing the spell yourself gives **advantage** on the Arcana roll to recognise it — not automatic identification; you are distracted in the heat of battle.
- Open to anyone, proficient in Arcana or not. Verify as built.
- Unchanged: free roll before the decision, difficulty 15 + spell level, failure may still counter blind or pass.

### 6. Reaction roll (how strangers feel)
- Good Charisma adds its bonus; poor Charisma subtracts nothing. Verify as built.
- The result **holds until something changes how they feel** — remove the eight-hour expiry. A changed feeling (attacked, helped, betrayed, persuaded) is recorded and supersedes; time alone does not reset it.
- Exemptions — no roll, they act on what they are: hostile beasts; charmed or compelled enemies made to fight without thinking; enemy cultists; anyone with a grudge serious enough to want to attack; enemies who heard the fighting; mindless enemies (zombies, ghouls, skeletons); constructs and oozes; summoned or bound creatures ordered to kill; a paid contract on the party; rabid or maddened beasts; anyone already attacked this encounter.
- **Not exempt:** guards doing their job, territorial animals defending young, rival adventurers, anyone whose orders leave them judgment. Those are who the roll is for.

### 7. Chases
- Initiative order is the head start; no extra gap is granted for breaking away. Verify the built chase reads this way and pin it with a test (equally fast, starting close: order decides).
- When the whole party flees together, use the group check (best-of-three group checks: Athletics/Acrobatics for speed, Constitution for endurance) instead of tracking everyone individually. Individual flight keeps individual tracking.
- Chase exhaustion unchanged (item 3).

### 8. Improvised actions
Damage and shape come from the Dungeon Master's Guide benchmarks Zach supplied (2026-12-24):
- Hazard damage: 1d10 burned by hot coals / falling bookcase / poison needle; 2d10 lightning / fire pit; 4d10 falling rubble / vat of acid; 10d10 compacting walls / whirling blades.
- Tipping, dropping, splashing hazards: Dexterity saving throw, difficulty 8 + proficiency bonus + Strength or Dexterity modifier, or a flat 13 for a standard hazard.
- Actively swinging or hurling an object at one target: improvised weapon attack, d20 + Strength modifier, proficiency only with Tavern Brawler.
- Burning oil: a target covered in oil that takes fire damage takes an extra 5 fire damage. Worked example: kick the brazier, difficulty 13 Dexterity save, 1d10 fire from coals + 5 from igniting oil, possibly a 5-foot square of burning terrain for a round or two.
- Replace the built improvised difficulty/damage defaults (10/15/20 and the existing hazard table) with these benchmarks where they conflict; report any place the old table was better sourced rather than silently keeping both.
- Precedent: rulings are consistent for the campaign and **carry across heroes — same world, same rules**. Move precedent storage from per-hero to per-world. Context still scales the numbers (tabletop lantern 1d4, dungeon brazier 1d10, giant temple cauldron 4d10 and maybe a Strength check to tip it). A ruling that proves broken is adjusted between sessions and stated openly, never nerfed mid-fight; the engine must support superseding a precedent with the adjustment recorded.

### 9. Overheal narrowed
- Overheal is **strictly a player-character rule**: companions no longer overheal; enemies already did not.
- Healing surge excess does **not** become temporary hit points (it spends a Hit Die; the in-play-only fence excludes it).
- The other fences stand: full-health healing gives nothing, cap at level, until short or long rest, take the higher rather than stacking.

### 10. Knockout and cover — verify
- Knocked out wakes when healed, brought round, after a rest, or after 1d4 hours. Verify as built, pin with a test.
- Cover, three tiers named aloud when the scene is set ("those crates are half cover; the murder holes are three-quarters"): half +2, three-quarters +5, total cover cannot be targeted directly. Bonus applies to armor class **and** Dexterity saving throws; cover does not stack, most protective only; a creature gives half cover to attacks passing through it (ranged especially; melee only where a doorway or barricade blocks angles). Area effects: cover protects where the effect must pass through it; total cover blocks a blast originating outside. Keep the words "three-quarters cover" on the turn strip. Build whatever of this is missing (creature-as-cover and Dexterity-save bonus are the likely gaps); verify the rest.

### 11. Morale — no exemption
- A companion who could cast Revivify gets **no exemption** from morale breaking when half the party is down. Zach: "No, it's a risk I run." Verify as built; remove the test workaround in `revivify` suites only if it was masking this — report what you find either way.

### 12. Open edges from the previous report (fix-as-found)
- **Potion dice:** if the player moves on without sending the dice a potion asks for, it currently heals nothing. The engine must wait for potion dice the way it waits for other player dice, or resolve the potion when the dice arrive — never silently heal nothing.
- **Spell effects not applied:** Slow, Faerie Fire, Command, Web, and Bane roll saves and say who is held but do not apply the effect. Apply each effect as Hold Person already does, per the 2024 book text in the game's data; if any spell's effect data is missing, state the gap in the report, do not invent numbers.
- **Automatic critical:** a hit on an unconscious or paralyzed creature from within 5 feet is a critical hit (2024 rules). Build it, both directions (party and enemies), interacting correctly with death-save failure pips and the knockout choice on melee blows.
- **Unidentified items:** the Character Sheet inventory tab shows real names. Hide them there as the play panel already does.

## Out of scope

- **The 167 narration-only reactions.** Separate follow-up job; do not start it here. (Defensive Duelist covering one attack and the Deflect Attacks / Glorious Defense / Shadowy Dodge follow-ons ride with that job too.)
- **Beast components / beast loot.** Folded into the loot section of the systems review, not this job. Kills still give nothing; searching a beast is Dungeon Master judgment until loot is designed.
- Level-based sizing at adventure build (dungeon budgets, trap tier, chapter budgets, `generateEncounterLoot`): noted, unchanged, not this job.
- Leaving reach drawing a blow only when ground is recorded, and the Dungeon Master naming who is surprised: known edges, leave them.
- Grid map, ambushers-first: post-MVP, unchanged.

## Acceptance criteria

Tests, one or more per change, each named for the ruling it pins:
1. Thrown weapon never touches the usage die; magical arrows counted, bonus applied, refused at zero; short-rest top-up restores d10; die rolls only after a fight where fired; never dry mid-fight.
2. Companion spends exhaustion by its own decision; spending stops at five; two levels cast beyond slots at a level the caster has slots for, refused above that level, floor respected.
3. Dropping to 0 adds no exhaustion (player character and companion); death saves unpenalised by the drop; failing-forward cost recorded as Dungeon Master decision with no player offer; short rest 2 Hit Dice clears 1 level; chase exhaustion still accrues.
4. Rescue savior plausibility gate present and wide; same costs solo and party; waking with no added exhaustion.
5. Arcana success names spell, not slot level; knowing the spell rolls with advantage; non-proficient may attempt.
6. Poor Charisma subtracts nothing; reaction result survives past eight hours and changes only when feelings change; each exemption category skips the roll; guards/territorial/rivals do not.
7. Chase head start is initiative order only; whole-party flight uses group check; solo flight does not.
8. Improvised damage follows the benchmarks (brazier-and-oil worked example exact); precedent found by a different hero in the same world; superseded precedent recorded and applied after the session boundary, not mid-fight.
9. Companion healing past full gives no temporary hit points; player-character surge excess gives none; player-character spell overheal still works within its fences.
10. Knockout wakes at 1d4 hours; cover tiers named in scene text, Dexterity-save bonus applied, no stacking, creature gives half cover.
11. Revivify-capable companion can break at half party down.
12. Potion dice waited for and applied; each of Slow/Faerie Fire/Command/Web/Bane applies its effect on a failed save; melee hit on unconscious/paralyzed within 5 feet crits; sheet inventory hides unidentified names.

Live spot-check scenes (main voice, throwaway database per scene, spend-verified so silent fallback cannot fake a pass; cap $3):
- Drop to 0 and be healed back: no exhaustion anywhere in narration or strip.
- Companion spends exhaustion on its own turn; caster casts beyond slots at two levels' cost.
- Meet the same strangers again the next day: same feeling, no new roll, until the party changes it.
- Kick the brazier into oil: benchmark damage, ruling recorded.
Report each scene's verdict, cost, and any mismatch with its cause, as the previous job did. Secret-leak check on any prompt wording changed (exhaustion reservation, failing forward, reaction exemptions).

## Verification

- Throwaway-database proof first (see header). Real database hash unchanged.
- Run touched suites, then the full set through the project's runner; report files green/total and assertions, with pre-existing reds evidenced against the starting commit as before. Zach's `npm test` is the gate; your run is verification, never claimed as the gate.
- `node --check` is syntax only: static-check every named import against actual exports. Raw test INSERTs list every NOT NULL column with no default. Asserts on system-rolled outcomes model every branch (rescue 10%, death saves, crits).
- Small targeted edits; fix sibling defects in the same job and report them; do not over-engineer rare edges.

## Decisions already made

All Zach, 2026-12-24, from the combat report's thirteen questions: thrown weapons physical; magical ammunition counted; short-rest top-up to full d10, die after the encounter, never dry mid-fight; companions spend exhaustion themselves; floor at five; two levels cast beyond slots, only at levels with slots; **exhaustion on dropping to 0 removed** (reversing 2026-12-23); exhaustion reserved for survival, failing-forward cost is the Dungeon Master's decision, 2 Hit Dice on a short rest clears a level, chase exhaustion stays; rescue savior plausibly able to reach (wide list), same costs solo and party, no waking exhaustion; Counterspell Arcana names spell not slot level, knowing it grants advantage, open to anyone; poor Charisma subtracts nothing, reaction holds until feelings change, exemption list as item 6; initiative is the chase head start, group check for whole-party flight; improvisation per Dungeon Master's Guide benchmarks, precedent same world same rules; overheal player-character only, surge excess excluded; knockout 1d4 hours; three cover tiers named in scene; beast components to the loot section; no morale exemption for a Revivify companion.

Anything not settled here that turns out to be rule shape goes in the report as a question with the narrowest form built — not settled by the builder.

## Report

`docs/pm/reports/combat-decisions-followup-REPORT.md`, handoff §3 format: understanding first; verdict one line; throwaway-database proof; files changed with sizes and SHA-256; what was built in gameplay terms; test results (builder's run, gate explicitly not claimed); live spot scenes with verdicts and costs against the $3 cap; cost/usage; not done/still open; reversible decisions with reversal costs; anything needing Zach's decision, one plain question per item; verification evidence (branch, start commit, :5173 steps for visible changes). Per-item ledger accounting for items 1–12 above, each marked changed or verified with its test names. Never credit Zach for code or tests.

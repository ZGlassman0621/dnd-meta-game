# Report — light-and-components: darkness and spell components now count

## Understanding

The game is a solo D&D 2024 campaign with an AI Dungeon Master: one player character, with the Dungeon Master, companions and enemies played by AI, and the engine doing the rules math on dice the player rolls. This job makes two book rules real instead of narrated: darkness makes characters worse at spotting things, according to their own senses, and spellcasting can be stopped by silence, bound or full hands, or having no pouch, focus or material.

Where the live code differed from the brief:

1. **Room light barely existed.** Only generated dungeon rooms stored a light level, and the dungeon summary that mentions it is never called during play, so the Dungeon Master did not see it. Rooms created simply by name carried a "dark" value that nobody had chosen (a database default).
2. **No carried light was tracked at all.** A torch could not fix darkness without recording that it is lit. I added the smallest record that does it: lit or not lit. No burn time, nothing consumed.
3. **Outside a fight, nothing knew which room the party was in** for light purposes.
4. **No "cannot speak" or "hands bound" state was stored.** Only incapacitated blocked casting. The acceptance criteria require refusing silenced and bound casters, so I added two new states, **Silenced** and **Hands Bound**. These are new, and they are engine states, not book conditions.
5. **The pouch or focus possession check did not exist.** A caster with an empty pack could cast any spell with an ordinary material.
6. The handoff file in the repo does not contain the temporary Mac override that the uploaded copy has. I followed the uploaded copy and the brief, and did not edit the repo's handoff.

## Verdict

**BUILT + GREEN on the suites this job touches** (175 of 176 related test files green; the one red file fails the same way without this job's changes). The full gate has not been run. Zach's run is the gate.

## What was built, in play

**Light**
- Each room or place can be bright, dim, pitch dark or magically dark. The level belongs to the room. The Dungeon Master sets it, and the game remembers it when the party returns.
- The game works out what each party member sees from their own senses. A 60-foot Darkvision sees darkness as dim and grey out to 60 feet and nothing beyond. Devil's Sight and the sight ancestry feats work in magical darkness at their own ranges.
- In dim light to their eyes, a sight-based Perception check is at disadvantage and the player rolls both d20s. Sending one die does not settle it; the game asks for both. Passive Perception is 5 lower.
- If a character cannot see at all, the check fails without a roll. Listening and smelling are unaffected.
- Banked dungeon-door numbers read 5 lower in dim light. The stored number is never changed. A bank number is not used up when the character cannot see at all.
- A torch, candle, lamp or lantern the party carries can be lit and put out. The Light, Daylight and Continual Flame spells light the area when cast. A long rest ends everything but Continual Flame.
- The Dungeon Master's instructions for a dark room now state the light level and what each party member can see.

**Spell components**
- A Silenced caster cannot cast spells with a spoken part.
- A caster with Hands Bound cannot cast spells needing gestures or materials.
- A caster with a weapon or shield in both hands cannot cast a gesture spell, unless the spell has an ordinary material and one of those hands holds the focus or material, or the caster has War Caster.
- An ordinary material now requires a component pouch, a focus, or the material itself. Costly and consumed materials work as before.
- A refused spell costs nothing and the player is told why and what to do, for example: "⚙ Fireball was not cast: … Nothing was spent." Refusals for a missing costly material, which used to be silent, now show the same way.

## Per-gate table

| Gate | Built | Tested | Unstored states (gaps) |
|---|---|---|---|
| Verbal | Yes: refused when Silenced or incapacitated | Yes | **Gagged** and **underwater** are not stored. The Silence spell does not apply Silenced by itself; the Dungeon Master is told to apply it. |
| Somatic | Yes: Hands Bound, or both hands full | Yes | **Being a captive** does not record bound hands. Grappled and restrained do not block gestures (book-correct). |
| Focus / pouch | Yes: possession now checked | Yes | None. Spells whose source data lists no material text need a pouch or focus. |
| Dim-light penalty | Yes: disadvantage, passive −5, no roll when unseen, Search in a fight | Yes | Enemies' own sight is not modelled. |
| Bank treatment (Option A) | Yes | Yes, including the worked example | None. |

## Acceptance criteria

All are checked in `tests/light-and-components.test.js` (72 assertions, 72 passed):

| Criterion | Result |
|---|---|
| Passive 16 scout in a pitch-black hallway on Darkvision: 11; with a torch: 16 | Passes |
| 55 ft seen as dim grayscale; 65 ft unseen to 60-ft Darkvision | Passes |
| Sight check in dim light at disadvantage with two player dice; hearing check not | Passes |
| Bank: passive 16, banked 14 gives 11 in the dark and 16 by torchlight | Passes |
| Silenced: spoken spell refused, gesture-only spell casts | Passes |
| Bound: gesture spell refused, spoken-only spell casts | Passes |
| No pouch, focus or material: refused; any one of the three: casts; consumed material spent | Passes |
| Dark-room instructions name the light and each character's sight | Passes (checked on the text sent to the model, with a stand-in model) |

Not checked: how the real local model behaves with the new instructions, and anything in a browser.

## Test results

- Run: every test file related to the areas touched, one at a time with `npm test <file>`. **176 files: 175 green, 1 red.** The runner counted 11,705 assertions passed and 0 failed; some files report no counts. The full `npm test` was not run, per the brief.
- The red file is `session-transcript.test.js` (8 failures, "no such table: dm_sessions"). It fails identically on the unchanged code when run alone, because it never creates the database tables itself and relies on an earlier file in a full run to do it. I did not change it.
- Selected counts: light-and-components 72/72 (new); item-6-spells 148/148; item-3d-action-markers 162/162; spell-materials-phb 77/77; spell-catalog-2024-fixes 439/439; species-2024-rebuild 110/110.
- Existing tests changed: test casters were given a Component Pouch (seven files); two tests that asserted "Fireball needs no carried component" now assert it is refused without a pouch and casts with one; the counts of conditions (20 to 22) and Dungeon Master markers (135 to 137) were updated.
- Client build succeeds. Lint: the new files are clean and the edited server files show no new messages.

## Cost and usage

Not measurable from inside this session.

## Not done / still open

- **Enemy sight is not modelled.** Enemies are not penalised for darkness.
- **Only Perception is affected.** Attacks into darkness do not gain the book's blinded effects.
- **Existing campaign places have no light assigned**, including the brewery chapter's. An unassigned place counts as bright until the Dungeon Master sets it. I did not invent levels.
- **Generated dungeon rooms already had levels** (entrance bright, others mostly dark). These now apply when a fight is linked to such a room.
- **Light sources have no burn time.** The Bullseye Lantern's cone is treated as a circle.
- **Not covered:** Subtle Spell and psionic casting that skips components; temporary night vision from some class features (for example Blood Hunter Nighteye, the Wizard's Third Eye, mythic powers); the sunlight penalty of Dark Sight.
- **Found, not fixed:** when the Dungeon Master runs a Search in a fight without supplying the player's number, the engine rolls the player's die. This predates the job and conflicts with "the engine never rolls for the player". In dim light it now rolls two. Fixing it needs a player prompt for Search.

## Decisions made (for veto)

| # | Decision | Cost to reverse |
|---|---|---|
| 1 | Added the Silenced and Hands Bound states. | Small. Removing them also removes the way to meet two acceptance criteria. |
| 2 | Added a lit-or-not record for carried light. A torch must be in the party's pack (or inside an Explorer's or Burglar's Pack). | Small. |
| 3 | A place with no assigned light counts as bright, so nothing changes until a level is set. | Small. |
| 4 | Any arcane, druidic or holy focus is accepted for any class. Instruments count only for bards, tools only for artificers, the spellbook only for wizards, the astrolabe only for magi. | Small to tighten by class. |
| 5 | Book rule for full hands: a cleric with a mace and shield equipped cannot cast a gesture-only spell without unequipping one on the character sheet, or having War Caster. | Small to drop the full-hands rule. |
| 6 | Companions can use the party's pouch, focus or materials. A companion with none anywhere is now refused material spells. | Small. |
| 7 | Every advantage or disadvantage check the player rolls now needs both dice; one die used to be accepted. | Very small. |
| 8 | Hands Bound survives a companion's long rest; Silenced does not. | Very small. |
| 9 | Species spells cast by non-spellcasters need their material too. | Small. |
| 10 | A cast spell that targets a hidden or distant thing is judged for light only on Perception; the Dungeon Master can pass a distance, otherwise the thing is taken to be within 5 feet. | Small. |

## Needs Zach's decision

**Should any starting equipment gain a Component Pouch?** The starting packages for the full spellcasting classes include a focus or equivalent. The Spellshot, Warden and Blood Hunter packages include nothing the new check recognises, and neither do the Fighter, Rogue or Barbarian packages that a spellcasting subclass or a species spell could build on. Those characters, and any existing character without a pouch or focus, will be refused material spells until they get one. I checked the packages against the new rule; I did not check the source books for whether any of these classes has its own focus the game does not store (the Blood Hunter text mentions a weapon with an active Crimson Rite as a focus, which the game cannot detect). I changed no equipment data.

Apart from that: the gate.

## How to see it at :5173

These steps depend on the local model writing the new markers, which I have not tried live.

1. `git pull origin phase-4-hybrid-combat`, then `npm run dev`, and open a campaign character with Darkvision.
2. Tell the Dungeon Master: "We step into a pitch-black cellar." Then: "I search the floor."
3. Expect a request for two d20s that names disadvantage and dim light. Send one number: expect to be asked for both.
4. With a torch in the pack, say "I light a torch" and search again: expect one d20.
5. With a caster who has no pouch or focus, cast Fireball or Light: expect a "⚙ … was not cast" line and no slot spent.

## Verification evidence

- Code commit `9900fa8c5343888d9dd0580fe0e3b195f749de8e`, branch `phase-4-hybrid-combat`, Mac repo `/Users/zach/Documents/DnD Meta Game`. Built on `832aab1`. Version 1.0.247 to 1.0.248. This report is committed separately, after that commit.
- New database migration: 129 (`129_light.js`).

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 45151 | `0cc11b6146078722fbf16259a7ccf910c8445078ec152614d3ba041d8301265d` |
| `client/package.json` | edited | 427 | `1a5b9ca6fdedcf30ecef9cdf0dd79b72142175a3c00c30cdba7018ecfa5805d4` |
| `client/src/data/conditions.js` | edited | 7072 | `f6a49c576aadaf7382f6a7f629156ee8be504827a546fed24a5e81873546b585` |
| `docs/pm/light-and-components/BRIEF.md` | new | 10132 | `39ea54e41c366d0c29311e7cd76585faa62dfd8ee4d6dfa30becd85f0b4719d5` |
| `package.json` | edited | 1710 | `0a2c7ff92881b43f12646dae1665c3a3fd040221ea907b2ff30bfcce95813941` |
| `server/data/conditions.js` | edited | 3224 | `f3ba9e9c502e6dfe8b493601be05f247f6023d9eca8e20309c658b6f5763dfe5` |
| `server/migrations/129_light.js` | new | 1231 | `1834bb899f56c1d81b7908e64e31b1ded36b481bb825ac806560b847d680f4d4` |
| `server/routes/dmSession.js` | edited | 274945 | `bb98b7b15d90454cdf8fe16500f06f43d43a7fde2257d969f82cf15aa57aa88c` |
| `server/services/ancestryFeatEngineService.js` | edited | 7236 | `106a33db6923eeb9a267c008087fed2a21ce0557d985e2352ccf4cff5a8ea902` |
| `server/services/campaignChapterService.js` | edited | 41866 | `10832cc0323ff17708487c5626f6be0a37f984e7ae431b8ed6c9aebb556b6cab` |
| `server/services/combatMarkerService.js` | edited | 108931 | `42fe604ac2d036f9d3151d01f3e647e125b3feb4679ab21cb88fa040736267ec` |
| `server/services/conditionService.js` | edited | 53132 | `b670c50f9b3e1da34608609dce17b442de55b73d9ab0cecbe3e2df86af8891bf` |
| `server/services/displayService.js` | edited | 32322 | `b4c6bc7d5dc1c29c23bb657dce5d195951fea03b77ab8948297d6e88ed8bcdfb` |
| `server/services/dmPromptBuilder.js` | edited | 203699 | `8d69680b43cb736baf9a1a31c0b97441e72e21396149334865874338cf251740` |
| `server/services/enemySpellService.js` | edited | 91335 | `c310dd2c7a154d4641117e8a3827be51cea6ea70993a02b9cbd74a85568bdf34` |
| `server/services/lightService.js` | new | 20945 | `1db167e960f00e4b551405245c906e528a7c8786d63c5e5ebfdf033aee89665c` |
| `server/services/markerSchemas.js` | edited | 68776 | `a44133c9d02adf0180dba2ea8d0a435b432524d3a4b2a6c0f4373ec07a53afea` |
| `server/services/partyAttackService.js` | edited | 135459 | `829e4eb6bc13d91882d9b557cb0a34ab79d922391eb8c45fdb7ae71d20f3a13e` |
| `server/services/perceptionPreRollService.js` | edited | 32525 | `d8895b5d38de92acccd55e4a94e9e48d91e48d164f6175f1bdfc4e229dd7f7e3` |
| `server/services/reactionOfferService.js` | edited | 20007 | `820455ceb01b20d1b8c13049720edcc0511e45c93fe749553f30356393107468` |
| `server/services/restTimeService.js` | edited | 60597 | `3f81120f0b22ba032759fdb5694a8248e667f66b86758fc1175ee3e676be2274` |
| `server/services/rollRequestService.js` | edited | 78367 | `4686e2dc699d0288f4356785717c7cca04294fea7c93e445b5e68418e7f430d1` |
| `server/services/spellCastService.js` | edited | 113395 | `80d1cdd6a1da6dfe7a0a4bb2221cf05bb4e391e62c637b99c397886100024db7` |
| `server/services/spellComponentService.js` | new | 7525 | `ed87c400e9bb5bf94a5d8e63e1a221d02ce4b65ea637a943c7d2c852124ca859` |
| `tests/audit-cross-system.test.js` | edited | 13890 | `d6d1dea4fd6ddf9792acb3ab39ca239c3d90407036713a8bef42629e3e28a568` |
| `tests/condition-tracking.test.js` | edited | 7325 | `84c05e03cd20a44930c0769fc31a35c3f447d83c36f4b188a0fbfd9163ef9869` |
| `tests/display-casting.test.js` | edited | 23265 | `e62d43cd261395cbe30bd926fad38fafbfde50e07f747291969a52299c3cbeb6` |
| `tests/item-3d-action-markers.test.js` | edited | 65298 | `358825df90839373d5833c9bf78ec14fd2264ff1318fb0702924cabf1d91e43f` |
| `tests/item-6-spells.test.js` | edited | 63613 | `069bcd238ecf1fdd9dbafe0f168b61f4f545a5fef85cbe08fdb66d3ef6f082c3` |
| `tests/light-and-components.test.js` | new | 18543 | `13e64a6db5d1e0dd09c141451ddfa8de80443ae10f856ad73ecf246269645612` |
| `tests/marker-strip.test.js` | edited | 11102 | `3921ae7e1dd008719440fc9cbd32573a8af47d3f5e94ad171af6044c5491b423` |
| `tests/species-2024-rebuild.test.js` | edited | 16765 | `49ceff34ffe5f280fe70e83f40c14d12c895346ed32120ac97ec68dbd03cf694` |
| `tests/spell-catalog-2024-fixes.test.js` | edited | 26862 | `0da7eaff403fee45454b66a03cdc5fae57db92825faeda4c3993ac9966dd93ca` |
| `tests/spell-damage.test.js` | edited | 16538 | `61835fd1acd47187999ee013329ef045deaa1e7726e48f8447b77adfd21f965f` |
| `tests/spell-materials-phb.test.js` | edited | 14547 | `014c06444cec6b32a2b718a72be83720d95e5a71a66e225783adcfc1bd178f6d` |

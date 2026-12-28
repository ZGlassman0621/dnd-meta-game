# arcana-backgrounds: report

## Understanding first

This is a solo D&D 2024 game: one player character, everyone else played by AI, and an engine that keeps the rules and the record. In the creator, a character's past is a **theme** (Soldier, Sage, Hermit and so on). This job adds the ten backgrounds of the Arcana Unleashed book as themes. Nine of them mean "you were taught by" a particular group, and each group has a founding year Zach approved, so a theme is offered only in campaigns where its teachers already exist. Familiar Trainer had no teachers and is always offered.

**Where the brief and the live code differ.** The brief says "conversion is mapping". Most of it was. These parts were not:

| | The 21 older themes | The ten book backgrounds | What was built |
|---|---|---|---|
| Ability scores | One fixed +2 and +1 | Three abilities to spread points over | One fixed +2 and +1, both from the book's three |
| Tool | None | One tool, sometimes the player's choice | The tool, or the question |
| Equipment | None; some change the class's starting gold | A kit with some coin, or 50 GP | The kit or 50 GP, on top of the class's gear |
| Abilities at levels 1, 5, 11, 17 | Four each | None in the book | None. Nothing was invented |

## Verdict

**BUILT + GREEN** on the builder's run. Zach's `npm test` is the gate and has not been run.

- Start commit `3e9b645`, version 1.0.313. Branch `phase-4-hybrid-combat` in `D:\DnD Meta Game\dnd-meta-game`, pulled first and already up to date. New version **1.0.314**. No migration.
- The work is commit `5db2aec2a389f293438c428032a9935a2d274fe0`. This report is the commit after it. Both are pushed.

## The −360 offered list, as built

At −360, from these ten, the creator offers exactly:

1. **Cosmic Dawn Experiment** (teachers founded −1200)
2. **Covenant of the Grave Recruit** (−2400)
3. **Familiar Trainer** (no teachers)
4. **Horizon Weaver Initiate** (−800)

They stand beside the 21 older themes, 25 in all. This was read off the real page in a browser, as well as checked by the tests. At 1501 all ten are offered, 31 in all.

The other six appear from these years: Ward of the Sheltering Hands 820, Agent of the Ninth Quill 940, Crucible Storm Chaser 1150, Bejeweled Conclave Spy 1320, Seer Apprentice 1445, Phantasmic Circus Trouper 1455.

## Files changed

43 files: 8 new, 35 edited. The ones that matter most:

- `server/data/arcanaThemes.js` (new): the ten themes.
- `client/src/data/realmsOrganizations.js` (new): the nine founding years, and who is offered when.
- `client/src/data/themePicks.js` (new): what a theme asks, and what it gives.
- `client/src/data/arcanaThemeStarters.js` (new): the story starters.
- `tests/arcana-backgrounds.test.js` (new).

The full list, with size and SHA-256, is at the end.

## What was built, in play

### The ten themes

| Theme | Scores | Origin feat | Skills | Tool | Kit (or 50 GP instead) |
|---|---|---|---|---|---|
| Agent of the Ninth Quill | +2 Dex, +1 Int | Arcane Infiltrator | Arcana, Sleight of Hand | Thieves' Tools | Dagger, light hammer, thieves' tools, iron spikes, rope, traveler's clothes, 17 GP |
| Bejeweled Conclave Spy | +2 Cha, +1 Wis | Arcane Eloquence | Deception, Perception | Disguise Kit | Disguise kit, fine clothes, perfume, 5 GP |
| Cosmic Dawn Experiment | +2 Con, +1 Str | Transmuted Anatomy | Athletics, Survival | Any one artisan's tools | Those tools, backpack, robe, traveler's clothes, 30 GP |
| Covenant of the Grave Recruit | +2 Int, +1 Wis | Arcane Undertaker | History, Medicine | Herbalism Kit | Dagger, herbalism kit, book on anatomy, shovel, 16 GP |
| Crucible Storm Chaser | +2 Con, +1 Int | Arcane Overload | Athletics, Nature | Glassblower's Tools | Glassblower's tools, backpack, rope, traveler's clothes, 15 GP |
| Familiar Trainer | +2 Int, +1 Wis | Familiar Friend | Animal Handling, Arcana | Any one gaming set | Quarterstaff, that gaming set, bedroll, bell, string, tinderbox, traveler's clothes, waterskin, 44 GP |
| Horizon Weaver Initiate | +2 Dex, +1 Wis | Portal Jumper | Acrobatics, Survival | Weaver's Tools | Shortbow, 20 arrows, weaver's tools, map, quiver, rope, traveler's clothes, 18 GP |
| Phantasmic Circus Trouper | +2 Cha, +1 Dex | Arcane Artist | Deception, Performance | Disguise Kit | Disguise kit, a gaming set, costume, mirror, traveler's clothes, 12 GP |
| Seer Apprentice | +2 Wis, +1 Int | Arcane Omens | History, Insight | Navigator's Tools | Navigator's tools, 8 candles, ink, pen, 9 parchment, pouch, tinderbox, traveler's clothes, 11 GP |
| Ward of the Sheltering Hands | +2 Wis, +1 Con | Arcane Safeguard | Insight, Medicine | Cook's Utensils | Cook's utensils, blanket, healer's kit, lamp, 3 oil, tinderbox, traveler's clothes, waterskin, 40 GP |

**Every feat link was checked.** All ten resolve to an origin feat that both feat catalogs know.

### On the page

- **A theme whose teachers do not exist yet is simply absent.** Nothing is greyed out, and no year is mentioned.
- **The Past page asks what the theme needs:** a craft or a game, the kit or 50 GP, and the feat's own choice (such as its spellcasting ability).
- **Familiar Trainer asks for the familiar's name.** It is required, up to 60 letters, and never cut: a longer one is refused with a reason.
- **Gear & Story and Review** show what comes from the past, and Review names anything still unanswered.
- **Every theme has story starters** like the others: nine personality lines, four each for ideals, bonds and flaws, and eight backstory moments.

### At the table

- **The DM is told** what the character learned and from whom, and that they are not a member. For Familiar Trainer it is also told the familiar's name.
- **The familiar has its name.** When it is summoned it is Pip, even if the DM writes another name.

### On the server

- **A theme whose teachers are not there yet is refused** when a character is started, saved or finished: "No one has heard of the Ninth Quill. Choose another theme."
- **A finished character keeps the theme they have,** whatever the year.
- **The kit is given once.** Finishing twice does not double it, and editing a finished character never touches their belongings.

### The deeper pass

- **Five deliberate breaks, all caught.** The date check, the finishing check, the page's filter, one founding year and the familiar's name were each broken on purpose, one at a time. The new tests failed every time. The files were put back afterwards.
- **The real page was opened in a browser** on a throwaway database: the −360 list was right, and there were no page errors.
- **Named imports were checked** across every changed file: no undefined names. An earlier pass had found one missing import on the Abilities page, which the build does not catch. It is fixed.
- **A gap closed:** the feats these themes give need a choice of their own, and the Past page had no way to ask for one. It asks now.

## Test results

- **Full suite: 356 of 356 files green, 32,408 checks passed, 0 failed,** on the final code. It took 2 minutes 5 seconds.
- **How it was run:** not as one plain `npm test`, but as ten copies of the same runner side by side, each with its own share of the files and its own throwaway database. Zach's plain `npm test` will be the first single run of this version.
- **New suite, `arcana-backgrounds`: 350 checks.** It covers both lists, every founding year and the year before it, the server's refusals, all ten characters created from start to finish, the feat links, the familiar's name, and the creator page itself.
- **The first full run was not clean:** 9 older files were red. Every failure was a test that expected exactly 21 themes, four abilities on every theme, or a certain line in a source file. They now expect the new facts, and the ten new ability splits are pinned with the old ones.
- **Windows crashes:** on the final run, five files hit the known Windows database crash partway and passed on the runner's own retry. Four more crashed on exit after all their checks had passed, and the runner counts those as green.
- The client builds. The linter reports nothing on the new server files. The two errors it reports in `dmPromptBuilder.js` are in code this job did not touch.

**Throwaway proof.** The real database, `local.db`, has the same fingerprint before and after: `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`.

## Cost and usage

No paid model calls were made. The new DM instructions have therefore **not been tried against the live voice**.

## Not done / still open

- **The "Organizations" box** on Gear & Story is free text. A player can still type "member of the Ninth Quill" at −360. See the second decision below.
- **Familiars from other sources** (a wizard's spell, for example) get no naming question. The brief asked only for Familiar Trainer's.
- **A finished character who changes to one of these themes** gets no kit and is not asked about one.
- **Seen but not proven:** with a Mixed Ancestry character who trades away their origin feat, the page may still count the cantrips of the older Magic Initiate themes. It is older than this job and was left alone.

## Decisions made (reversible, for veto)

| Decision | Cost to reverse |
|---|---|
| **Which ability gets +2 and which +1.** The book leaves it to the player; themes fix it. The table above shows each. | One line per theme now. After characters exist, theirs would not change. |
| **The tool and the kit are given, on top of the class's gear.** The older themes give neither, so these ten start a little richer. | Small: remove the kit from the data. |
| **The kit is asked on the Past page,** not on Gear & Story. | Small. |
| **A kit weapon goes in the pack,** not in the hand, so it never replaces the class's weapon. | One line. |
| **The familiar's stored name beats the DM's.** | One line. |
| **The familiar is not named if the feat was traded away,** because there is no familiar then. | One line. |
| **All wording is the builder's:** the ten descriptions, the DM's notes and the story starters. The book's own text was not copied. | Text only. Worth a read. |

## Needs Zach's decision

**1. Should these ten themes get abilities at levels 1, 5, 11 and 17, like the other 21?**
Each older theme gives a small story ability at those four levels. The book gives these ten none, so they have none, and nothing was made up. In play, a Familiar Trainer gains nothing from their theme after level 1, while a Soldier does. They do start with a tool and a kit the Soldier lacks. Leaving it costs nothing. Adding them means 40 new homebrew abilities for Zach to approve.

**2. Should the "Organizations" box be checked against the year too?**
It is where a player writes in their own words which groups the character belongs to. The rule is that nobody can belong to a group that does not exist yet, and today nothing enforces it there. A check would refuse only a name on the list of nine, the way a typed home city is checked now. It is a small job.

## How to verify on :5173

1. Run `npm test`. Expect 356 of 356 files green.
2. Run `npm run dev` and open `http://localhost:5173`.
3. Press **Begin a new character**, then **Past**. Of the ten, only the four listed above should be there.
4. Pick **Familiar Trainer**. It should ask for the familiar's name, the game, the kit or 50 GP, and a spellcasting ability.
5. Go to **Review** with the name left blank. It should say "Answer: Your familiar’s name."
6. Fill everything in and create the character. The kit should be in the pack beside the class's gear.

## Every file, with size and hash

As committed in `5db2aec`. Sizes are in bytes. A Windows checkout may change line endings, so compare with `git show 5db2aec:<path> | sha256sum`.

| File | | Size | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 99104 | `b9eb44daa0f78257146e6a702896ed07aa784679269a490ada894a468d6a0738` |
| `client/package-lock.json` | edited | 57499 | `b60b222be4bb4aab442993bb8deb7256fced5111b3f578ef254e4138721045f0` |
| `client/package.json` | edited | 427 | `742a4130b60a66c9e2ed019eed7ef068aea09b8e74e278298654d9753d2abd62` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | edited | 27961 | `6465ac779e165fcd2d22daec4b431dd763210cbc41f4548bbb3655f12c34b85a` |
| `client/src/components/creator-next/Stage3PastPath.jsx` | edited | 36760 | `9becdb1b92ea093e458aa68c53f1a502ab10c9f075c62a1b7dc608af61a78b93` |
| `client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx` | edited | 68339 | `79569b0fec5b4e43c684fb28728ff2d72e4615a2ec3bc1db885ea411338e1f6e` |
| `client/src/components/creator-next/Stage5GearStory.jsx` | edited | 58018 | `bd4477c8ad92fcbcbeeae2f4d43da2c2f070461352d7d783213b649467139916` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | edited | 63040 | `a354d14b15b23790e64b6f373ffac51519675bb557d0f456c7a6e51c5488d475` |
| `client/src/components/creator-next/ThemePathChoices.jsx` | edited | 4338 | `78e17f1c033c3743d9d0e3b920ec51877171c4012f86b77ff8c31441bb18d556` |
| `client/src/components/creator-next/mixedAncestry.js` | edited | 24005 | `e31433b5cffdf6edff0895e097255a6e06ca4a0df91ea5ba77a001ecf19e51f2` |
| `client/src/components/creator-next/stage1Persistence.js` | edited | 43865 | `3cbe4062e2b2bc1431dd5a111d9d6811abdddf5bd66219df46d525207b5ca770` |
| `client/src/data/arcanaThemeStarters.js` | new | 33574 | `8bedd6740fef1f42e60c77f67722f1e69779962aca9352eff6ebf787056bf3bf` |
| `client/src/data/realmsOrganizations.js` | new | 2146 | `8f3df131b0252e366ff291e8634560ab1cd09778f17e7207048cfeefccfd0689` |
| `client/src/data/themeBackstoryMoments.js` | edited | 22711 | `fdf454223201de6058e3d749ba71f14fbe05e6221a0e9e1607891988918432fd` |
| `client/src/data/themeBondsPrompts.js` | edited | 20502 | `c8f86b50baa085183303ff45f351f346aeca2a2947577fd666dea71cb63ce84a` |
| `client/src/data/themeFlawsPrompts.js` | edited | 17130 | `47f42cf8aaeb0383dbb0aac12b4393cf9f9dbdcf51901c34588e556800b1c7dc` |
| `client/src/data/themeIdealsPrompts.js` | edited | 20294 | `2d0161e415866ff815be59add53b4388ce32d9627d542631c4913ed169e73686` |
| `client/src/data/themePersonalityPrompts.js` | edited | 45251 | `a9d88249788551845906d95727bbe68c680a88d306b710320dd845a36e0cbc92` |
| `client/src/data/themePicks.js` | new | 3998 | `d0de502840d530068fb7e7fe22555e8a9233e6773e7b2293b4a4bf4d9ad687db` |
| `docs/pm/arcana-backgrounds/BRIEF.md` | new | 3495 | `64cde57091d764dc6b8d715278f0b0acbfb093489088ebf890654e93a91e8756` |
| `docs/pm/arcana-backgrounds/batch-02-vestige-wizards-backgrounds-pp14-23.md` | new | 17431 | `1280c36148cc5164609cdd0706f6006a40c3fd043043188e1e0c8c5a15ae6dc0` |
| `docs/pm/arcana-backgrounds/batch-03-backgrounds-feats-pp24-33.md` | new | 11914 | `13f952bc58d49163fbd3e4e9aa35c4b61471073fb5e3ee5b82f8f09a25109c4c` |
| `package-lock.json` | edited | 124787 | `7e7ab60eceb04c4514be6bf2493732c6e26a5c0a53cdb9a1a9833f4601d9a34e` |
| `package.json` | edited | 1912 | `fbce8dcd2570e4cfa825e6155dc9c0bc86a90f3b07050a9df0a2aaa3e03a7455` |
| `server/data/arcanaThemes.js` | new | 14108 | `71f3571a5a41d839049c1cbee358eaeabd290bf9cbaf04ff83725436377f3e3e` |
| `server/data/themes.js` | edited | 98536 | `f5d42d24dd35e1144ef9f20183a96d1f117c4fc41fcd18928466ffa2984f9653` |
| `server/routes/character.js` | edited | 487681 | `63cc3a29bc94992d07b1c96f47f3b5a0f69231c67c72464ee0d32eb1adb2c8de` |
| `server/services/dmPromptBuilder.js` | edited | 229598 | `152426c156ffb4e363e26e1ebf2ceed028eb644f51d76571d62f6280ea5f2fda` |
| `server/services/originPlaceService.js` | edited | 5043 | `a253d38616bacb9ff76c413ba69532556a4f35e52c5b0492a2d199f20d71625d` |
| `server/services/preludeThemeService.js` | edited | 9294 | `a18de8b7f180931c9e6c878d0b387ca879ee7daa0a8559c128bf72e4bd1f3928` |
| `server/services/progressionSeedService.js` | edited | 11487 | `44c5018411c065c06676e7f7906a714418eda6c21d2fec802eba06ba0872e7cd` |
| `server/services/summonService.js` | edited | 25236 | `1cd0015034c6048162bc50a23b51c36754d566d3d8895fd34295043df4835f41` |
| `server/services/themeService.js` | edited | 7832 | `feeabb79043be23f7e470c0ef0b4e16ceda97a968310a40f2287de8b05da1316` |
| `tests/arcana-backgrounds.test.js` | new | 25567 | `ae72b1ec2d22773d38f2e4a60fcee2b5e57a43765834bdc6f65a4a70c2a4cacc` |
| `tests/creator-gaps-batch.test.js` | edited | 61907 | `382428b93605d30754cd3306d0995d465ad176db88314521f29caf73d6052c9d` |
| `tests/creator-next-stage3.test.js` | edited | 48491 | `6cc967ef8ffe0e99b802a2df55b6d53c224537be2249407a71fa5a828c06e2cc` |
| `tests/creator-next-stage5-validation.test.js` | edited | 50870 | `8436eaf0971bdc09fbf617430e38780cfc721c6da29123d61fd1d09bcbf109d1` |
| `tests/creator-test-notes-1-client.test.js` | edited | 21791 | `c08903404825195f306d81da7432c45d696fd3698ea1063e6d0e41a8d36d2188` |
| `tests/creator-test-notes-2-client.test.js` | edited | 39130 | `38f31de1caa0300f84572fbfc3080396d32cf1b693902bef28f27a9f1bb1eb42` |
| `tests/creator-test-notes-2-server.test.js` | edited | 37169 | `6d01b207c1ca3f2e14050d9111f1191b6edb0f9fbc573566efdf661bd5de13fe` |
| `tests/integration.test.js` | edited | 154895 | `5d00292039a1737046f93b74aa458d21dbc4490169f8b14b2c7a1f9e8128ca95` |
| `tests/story-starters.test.js` | edited | 13989 | `74dead0ca00467e3a669fb9a755efa4be92539b40ff626941c309742f44ecf56` |
| `tests/theme-content-data.test.js` | edited | 8348 | `4b68c8db9bebd3f80c1334054b6216ae779a48bac39c408be95f0a516e9f68f2` |

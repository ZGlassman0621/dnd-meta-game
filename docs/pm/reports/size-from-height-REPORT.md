# Report: Size from height (2026-12-10)

## Understanding first

This is a solo D&D 2024 game with an AI Dungeon Master. In character creation the player no longer chooses a size. The height they pick on Gear & Story decides it: 4'0" or shorter is Small, 4'1" or taller is Medium. A species that only comes in one size keeps that size.

**Version pulled:** `phase-4-hybrid-combat` at `6230315` (app version 1.0.260), up to date with origin. This job makes it **1.0.261**.

**One thing the brief did not mention:** Human is not the only species with both sizes. **Aasimar and Tiefling** have the same Medium-or-Small choice, so height decides for them too.

## Verdict

**BUILT + GREEN** on the touched suites. The full `npm test` was not run, per the brief.

## What was built

- The size buttons are gone from Origin, both the ordinary ones and the Mixed Ancestry ones.
- Size follows height, and changes whenever the height changes before the character is created. It is saved on the character.
- The right-hand summary rail shows it. Before a height is picked, Human, Aasimar and Tiefling read "Set by your height".
- Review shows a **Size** line in the "Who is this?" card.
- The species card on Origin now reads "Medium or Small (set by your height)".
- The height list stays the species' own list. Before this job, choosing Small hid that list; it no longer does.
- A one-size species keeps its size. A Dwarf who picks 4'0" (the bottom of the Dwarf list) stays Medium.
- Mixed Ancestry: if the two parents allow both sizes, height decides; if they allow only one, that one.

## Typed heights

Read as feet and inches: `4'1"`, `4'1`, `4 ft 1 in`, `4 feet 1 inch`, `4'`, `4.5 ft`, `50 inches`, including curly quote marks.

**If it cannot be read** (for example "short", "124 cm", "four feet", or a bare "4"), the character gets the species' usual size, which is **Medium** for Human, Aasimar and Tiefling. The player is not told the height wasn't understood. For Mixed Ancestry, which has no single usual size, it is Medium if either parent allows it.

## Test results

All passed, no failures. Each was run with `npm test <name>`.

| Suite | Result |
|---|---|
| **size-from-height** (new) | 50/50 |
| creator-gaps-batch | 642/642 |
| creator-next-stage4 | 654/654 |
| creator-next-stage6-commit | 375/375 |
| creator-next-stage1-origin | 209/209 |
| creator-next-stage5 | 176/176 |
| story-starters | 144/144 |
| creator-next-stage1-mixed-ancestry | 121/121 |
| mixed-ancestry (2 files) | 121/121 |
| creator-test-notes-2-server | 110/110 |
| creator-polish-round-2 | 94/94 |
| unhook-old-creators | 88/88 |
| creation-solidification | 86/86 |
| creation-lock | 59/59 |
| species-registry | 52/52 |
| creator-polish | 50/50 |
| review-text | 20/20 |
| creator-scores-above-18-save | 19/19 |
| creator-next-stage3, creator-next-stage6, creator-round-3, creator-test-notes-1-client, creator-test-notes-2-client, feat-addition-14, fresh-create-blank, human-2024, mvp-species-scope, stage2-validation-wiring, tooltip-rewrite | pass (no assertion count reported) |

The new tests cover 4'0" = Small and 4'1" = Medium on a Human, the same for Aasimar and Tiefling, one-size species, Mixed Ancestry, readable and unreadable typed heights, and the saved value changing with the height.

Four older tests expected the picker or the hidden height list, and were updated: `creator-polish`, `creator-polish-round-2`, `creator-test-notes-2-client`, `story-starters`.

The client build succeeded.

**Checked in a real browser** on a throwaway database, with a new Human:

| Step | Summary rail | Review | Saved in database |
|---|---|---|---|
| No height yet | Set by your height | | |
| Typed 4'0" | Small | Small | Small |
| Changed to 4'1" | Medium | Medium | Medium |

## How to check it on :5173

1. Start a new character and pick **Human**. There are no size buttons, and the rail says "Set by your height".
2. Go to **Gear & Story**, set Height to **Other** and type `4'0"`.
3. Go to **Review** (Size: Small), then **Origin** (rail: Small).
4. Change the height to `4'1"`. Both should say Medium.

## Files changed

Commit `1da8bbf046eb66e199373191f5b5758e33a6c829`. No migrations. No server code changed.

| File | Bytes | SHA-256 |
|---|---|---|
| `client/src/components/creator-next/sizeFromHeight.js` (new) | 3098 | `852ec117dcae23dec1b3fce4720d27d706c07c13caba8b8adbe3ee66b92e92ed` |
| `client/src/components/creator-next/CreatorChrome.jsx` | 10001 | `15d5317f1df1d8a6ea59df373b260bf03b273cdf7ca72793b1892a2fd547f0f8` |
| `client/src/components/creator-next/CreatorNextShell.jsx` | 25648 | `ac6d3eff9ed13a57b7469c1138cffdcc4e17a5b602bd9a962677075d317edea5` |
| `client/src/components/creator-next/Stage1OriginIdentity.jsx` | 74249 | `04416c56b3bd859af1ea84ede12ac459e7979bd714280bcf06a387447530e1c5` |
| `client/src/components/creator-next/Stage6ReviewCommit.jsx` | 57256 | `5dd1152cb002d9fa2bce7477cd1376270635c4fd67b106728afa7ad96d2f0163` |
| `client/src/components/creator-next/mixedAncestry.js` | 23269 | `e2b80b53acb8cd9bd42ee0c81fe1c66c83ec607126fb475f797801f14a2788c9` |
| `client/src/components/creator-next/storyStarters.js` | 7890 | `5de7fa92b4457d09224a101f3a75bbb36a2195e611e22a1828880af17e2ea2cc` |
| `client/src/data/traitDetails.js` | 10492 | `3d50828a072c63dd7908b5f095b076fbee309e6e18f40d8bd68acd4c7b131d01` |
| `tests/size-from-height.test.js` (new) | 5720 | `9066984c8fb959d68e32a14af6e70360a0a1e19a5962e6d92c46d73c9e8488ae` |
| `tests/creator-polish-round-2.test.js` | 25379 | `32a938d77c537efb44a735c07e9af9fbf011a3c49b35d97408d89c3c99a812ef` |
| `tests/creator-polish.test.js` | 11003 | `6b1c8e8f648190b8af5a80e2468ac170fd15f418b9b1e3f9bd50943b581ba2f2` |
| `tests/creator-test-notes-2-client.test.js` | 38530 | `b0d0aa01b7c800e6038def6464a2836afda7a80d86aaf0682d4233d8d19b1ee2` |
| `tests/story-starters.test.js` | 13989 | `0e1260a67aef4b65380c340134835fb1b2e57f174539931a738ae63439bfba9f` |
| `package.json` (version) | 1754 | `5eb9a32f8556a932acdf8e9522a87fb6ace8ccef7c114a9b26ac0bb2add20a11` |
| `client/package.json` (version) | 427 | `e3137ee920c5f820c7efe8665e66fd33e8c27166e25592d46605fbd4d21eb369` |
| `docs/pm/size-from-height/BRIEF.md` (new) | 1278 | `db98b9a8ecebabb8a938df6593a6146781d81b7704f8ea6f8bad7a6bd485c19e` |

## Cost and usage

Not measured; this session cannot see it.

## What was not done / still open

- Full `npm test` not run (brief: touched suites only).
- Weight suggestions are unchanged: a Small Human, Aasimar or Tiefling still types their own weight, because the listed weights are for Medium.

## Decisions made (reversible)

- **Aasimar and Tiefling follow the height rule**, as they have both sizes. Reversal: a few lines.
- **A finished character's size does not change** if their height is edited later; the brief says "before creation". Reversal: one line.
- **Version bumped to 1.0.261.**

## Anything needing Zach's decision

Only the gate. The question about short heights was answered; see below.

## Follow-up: shorter heights (1.0.262)

**Zach's decision (2026-12-10):** add shorter heights for the three species the book lets be Small, down to the book's floors. Human: Small about 2–4 ft, Medium about 4–7 ft. Aasimar: the same. Tiefling: Small about 3–4 ft, Medium about 4–7 ft. The other species stay as they are.

| Species | Height list was | Height list is now |
|---|---|---|
| Human | 4'5" – 6'7" | **2'0"** – 6'7" |
| Aasimar | 4'7" – 6'7" | **2'0"** – 6'7" |
| Tiefling | 4'7" – 6'7" | **3'0"** – 6'7" |

All three can now be Small straight from the list. The top of each list is unchanged. A 4'0" Dwarf is still Medium.

**Tests:** size-from-height 63/63 (13 new: the three new floors, and the other seven lists unchanged), story-starters 144/144, creator-next-stage6-commit 375/375, creator-next-stage5 176/176, creator-polish-round-2 94/94, creator-polish 50/50, review-text 20/20, creator-next-stage6 and creator-test-notes-2-client pass. The client build succeeded. The full `npm test` was not run, and this follow-up was not re-checked in a browser.

Commit `14e127e6a8fddb73227ccc4d67526750fc6ec664`.

| File | Bytes | SHA-256 |
|---|---|---|
| `client/src/data/raceDemographics.js` | 5603 | `60ac4053a6c90af46175475aa04222cfdb78d20749cb7ed3b1940d739c9a4edd` |
| `tests/size-from-height.test.js` | 6591 | `d195a9d5032b692a1bb6adc643b8724d92be4bea3a068d24d1fb92ddaab89cfa` |
| `package.json` (version) | 1754 | `60f83df20addd2f0acdd9d82e47a4cb116fe0530197a98ef4dd3cd53af726754` |
| `client/package.json` (version) | 427 | `d2ca2e298833789610520fa10de623c35461c388b6f68c6975662709ccd4b8b5` |

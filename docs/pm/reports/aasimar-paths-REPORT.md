# Report — aasimar-paths: Fallen, Scourge, Protector as a creation pick

## Understanding
Creating an Aasimar, the player now chooses Protector, Scourge or Fallen. The path fixes the Celestial Revelation form (Protector: Heavenly Wings; Scourge: Inner Radiance; Fallen: Necrotic Shroud) and scopes the ancestry feat list to the path's own list. This is homebrew over the 2024 book, by Zach's ruling of 2026-12-21: it is source-tagged in data and nothing player-facing mentions editions.

The brief matches the live build. I found no contradiction. The 2014-era variants were deliberately removed by species-2024-rebuild, and Zach has now overruled that. One point where I read the brief narrowly is listed under Decisions (item 7).

## Verdict
BUILT + GREEN. The new suite and every touched suite are green, and `vite build` passes. I also ran the full `npm test` once: 319/319 files, 25,370 assertions, 0 failed (output below). That is my run, not the gate; Zach's gate and the browser check are still to come.

## Files changed
Branch `phase-4-hybrid-combat`, PC repo `D:\DnD Meta Game\dnd-meta-game`. SHA-256 is the first 16 hex characters. No migrations. Version 1.0.280 to 1.0.281.

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| server/data/species/aasimarPaths.js | **new** | 3437 | 758c65270d886e5e |
| server/data/species/voloSpecies.js | edited | 2082 | 16cf91fa89d2fc68 |
| server/config/featureFlags.js | edited | 6330 | c6355d7e52506f1a |
| server/services/speciesService.js | edited | 15817 | 53565e1d5b38b29e |
| server/services/speciesTraitService.js | edited | 78750 | 24c141e540493222 |
| server/routes/character.js | edited | 468046 | ae773004198d6ecf |
| server/routes/progression.js | edited (comment) | 7033 | 1dffbea644aa981f |
| server/data/ancestryFeats.js | edited (header comment) | 105392 | 8247771b4d8276d1 |
| client/src/components/creator-next/Stage1OriginIdentity.jsx | edited | 75451 | 6e26a671b72dfeb9 |
| client/src/components/creator-next/stage1Validation.js | edited | 6045 | 8b2b6dfaf9d4271f |
| client/src/components/creator-next/CreatorNextShell.jsx | edited | 25931 | 4e51511cc174a408 |
| client/src/components/creator-next/Stage6ReviewCommit.jsx | edited | 60479 | 5686f07e30bd82ca |
| tests/aasimar-paths.test.js | **new** | 12470 | 34331e7506e8ce39 |
| tests/species-2024-rebuild.test.js, creation-solidification.test.js, creator-polish-round-2.test.js, creator-scores-above-18-save.test.js, review-text.test.js | edited (see Test results) | 16968 / 28281 / 25589 / 9507 / 4792 | 1868ef7051655f5c / a8736b012a0cdfb0 / 4196ba54290f449b / 21291e23ea0f640a / 8c05954e0b076c7e |
| CLAUDE.md | edited (species paragraph) | 61409 | d33dcac8b26415cf |
| package.json / client/package.json | edited | 1888 / 427 | 3741ee37da54319a / b834e44ac74b0ff0 |
| docs/pm/aasimar-paths/BRIEF.md | new (brief placed) | 3204 | ebe492c05e3f1d52 |

## What was built (in play)
- **Creation.** Aasimar shows a required "Celestial Path" pick: Protector, Scourge, Fallen, each with a short description. The Review cannot be finished without one. The path locks with the species after creation, like other variants. No other species changed (the suite asserts every other registry entry is the identical object).
- **Revelation form.** From level 3 a Protector's Celestial Revelation is always Heavenly Wings, a Scourge's is Inner Radiance, and a Fallen's is Necrotic Shroud. Naming another form is ignored; the DM's marker hint tells the DM the one form that path takes. The trait text a player reads names the path's form only.
- **Ancestry feats.** A path holder is offered only that path's list at creation, and level-up tier picks (3/7/13/18) follow the list of the feat they already hold.
- **Review.** Reads "Aasimar (Protector)" and so on.

## Form mapping as recorded
On each path variant in `server/data/species/aasimarPaths.js`: `path: { key, form, formName, listId }`.

| Path | `path.form` (engine key) | formName | `path.listId` |
|---|---|---|---|
| Protector | `wings` | Heavenly Wings | `aasimar_protector` |
| Scourge | `radiance` | Inner Radiance | `aasimar_scourge` |
| Fallen | `shroud` | Necrotic Shroud | `aasimar_fallen` |

The engine reads it through `revelationPathForm(row)` in `speciesTraitService.js`. It is `null` for no path, for Mixed Ancestry, and when the flag is off. `useRevelation` takes that form if present, and otherwise asks for the form as the book does.

## Source tagging and the flag
- Each variant carries `source: 'homebrew'` and `homebrewId: 'HB-AASIMAR-PATHS'`. The module opens with a `// HOMEBREW HB-AASIMAR-PATHS` header. `base2024.js` (the book text) is untouched.
- The served client shape carries neither tag (asserted).
- The path changes book behavior, so it rides its own flag, `FF_HOMEBREW_AASIMAR_PATHS` (default on; getter in `featureFlags.js`). Off: Aasimar is the book's, with no variant, a per-use form choice and all three feat lists. This is asserted both ways.

## Existing Aasimar characters
**Grandfathered; nothing is stripped and nothing is asked of them.**
- An Aasimar saved with no path keeps the book's per-use form choice. They are not asked for a path on Review or when editing (server and client both skip the requirement for a finished Aasimar with no subrace).
- A held feat is never removed. No code deletes or re-validates held feats, and the picker's `?held=` keeps a held feat in its answer.
- Level-up tier picks read the list of the feat the character already holds. An existing Aasimar who holds a Protector feat keeps getting Protector options.
- Old stored strings ("Protector Aasimar", "protector-aasimar") now resolve to the path they name, via `formerNames` and the aliases. Those rows regain their original path.
- A pathless Aasimar cannot add a path later, because species and variants are locked after creation. I did not build a one-time sheet pick like the lineage one (see Needs Zach's decision).

## Drafted description text for wording review
No new text was drafted. The three path descriptions are the earlier Aasimar variants' own text, reused word for word from the data before species-2024-rebuild (git `bb70bb4^`, `voloSpecies.js`):
- Protector: "Charged by celestial powers to guard the weak and strike at evil. Wings of light manifest their divine mission."
- Scourge: "Touched by divine light that burns intensely within. They mask their celestial nature until unleashing devastating radiance."
- Fallen: "Their inner light has been touched by shadow. Dark wings and an aura of fear mark their separation from celestial grace."

The Celestial Revelation text per path is the 2024 book's own wording for that one form (from `base2024.js`) behind a shared lead sentence. The lead sentence is a light edit of the book trait: "...Your form is Heavenly Wings: ...". Flagged for wording review, though the rules content is the book's.

## Test results
- `aasimar-paths` (new): 49 assertions, 0 failed. It covers: registry shape, tags, descriptions and traits; the form mapping; all four revelation cases (fixed form with a mismatched ask, no form named, pathless choice, pathless refusal); flag off and back on; old strings; creation requirement; feat-list refusal across paths; grandfathering at validation level; and the creator validation.
- Existing suites updated for the new behavior (their old assertions encoded "Aasimar has no variants"): `species-2024-rebuild` 109 to 110 green, `creator-polish-round-2` green, `creation-solidification` green, and `creator-scores-above-18-save` (its Aasimar now picks Scourge).
- `review-text` failed because of the previous job (creator-review-fixes) removing "Method:". I had not run that suite then. I rewrote its assertion; it was a stale test, not a regression.
- Full `npm test`, run by me: **319/319 files, 25,370 assertions, 0 failed.** `cd client && npx vite build`: passes.

## Cost and usage
Not measurable from inside this session. Unverified.

## Not done / still open
- **Companions and NPCs.** Companion auto-pick still reads the plain `aasimar` list mapping. Out of scope; no companion changes.
- **Mixed Ancestry** (an Aasimar parent): unchanged. It picks traits, not a path, and keeps the book's per-use form choice and all three feat lists. The brief said Aasimar species only.
- **Sheet pick for existing Aasimar.** Not built; see Needs Zach's decision.
- **Browser check** is Zach's.

## Decisions made (reversible, for veto)
1. **Variant names are "Protector", "Scourge", "Fallen"**, with "Celestial Path" as the label. Reversal: edit the names in `aasimarPaths.js` (stored strings would then need `formerNames`).
2. **A path fixes the form even when the player names another.** The engine takes the path's form silently. Reversal: refuse a mismatched form instead. About 3 lines.
3. **Flag `FF_HOMEBREW_AASIMAR_PATHS`, default on**, per the handoff rule on homebrew that changes book behavior. Reversal: delete the flag and its two read sites.
4. **Existing Aasimar grandfathered with no path**, not flagged for re-pick. Reversal: remove the two `keepsPathless` / `grandfatheredAasimar` conditions and add a sheet pick.
5. **Old "Protector Aasimar" strings regain their path** (aliases now point at the variants). Reversal: point them back to `null` (3 lines).
6. **Path variants grant no ability scores**, like every 2024 species. The old 2014 paths gave +1 each. Reversal: set `resolvedASI` per path.
7. **Narrow read:** "the per-transformation choice comes out for Aasimar" is applied to path holders only. A pathless Aasimar (existing, Mixed Ancestry or flag off) keeps the choice, since taking it from them would leave them with no form.

## Needs Zach's decision
1. **Should an existing Aasimar with no path be offered a one-time pick of a path on their sheet, the way existing elves, gnomes and tieflings can choose a missing lineage?** Today they stay as they are: free choice of form at each use, all three feat lists. Checked: no such sheet pick exists for Aasimar; the lineage pick route is built for different species. It is not needed for anything to work, and it would be a small separate job. Test characters are invented per the handoff, so I assumed few or no real ones exist.

## How to verify
- Gate: `npm test` on the PC.
- Browser, `:5173`, new character: pick Aasimar. (1) A "Celestial Path" pick appears with three described options and Review will not finish without one. (2) Pick Fallen: the trait list names Necrotic Shroud only, and the ancestry feat list shows only Fallen feats (for example Burning Presence belongs to Scourge and must not appear). (3) Change to Scourge: the feat pick clears and the list changes. (4) Finish and play to level 3: using Celestial Revelation gives Necrotic Shroud for a Fallen. (5) An older Aasimar with no path opens and saves in edit mode with no path prompt.

## Commit
Branch `phase-4-hybrid-combat`, commit `787b070` (code, tests, brief and this report), pushed to origin.

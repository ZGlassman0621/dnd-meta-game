# Report — deity-depth-identity-faith-life

## Understanding

The game is a solo D&D 2024 campaign in the Forgotten Realms with an AI Dungeon Master. The first deity job gave the DM a character's god as dogma, holy days, symbol and centers of worship. This job adds what that job left out: who the god is in the wider world (titles, aliases, home domain, superior, allies, foes, worshippers' alignment, follower name, favored weapon), the god's story and character, how the faithful spend their days, which orders serve the faith, and how priests dress. Almost all of it is Faiths & Avatars (1996), which describes the years after the Time of Troubles, so the DM is told it is source-era background and the campaign date wins.

One small fix rides along: the build said Amaunator was dead at the −360 DR start. He is alive then.

Differences from the brief:
1. **The data is stored as a `depth` block on each god, not as new top-level fields.** The brief left the layout open. This keeps one canonical home, leaves every first-job field untouched, and keeps the book provenance beside the text.
2. **Mask and Iyachtu Xvim already had a top-level `favoredWeapon` field** from the first job. It holds the avatar's weapon text (Mask's Stealthwhisper). I left it alone and put the appendix weapon under `depth.favoredWeapon`. **Resolved by Zach's ruling (2026-12-09):** the prompt now labels that first-job line "Avatar's weapon" (Mask's Stealthwhisper, Iyachtu Xvim's Scimitar of Souls), so Mask reads "Avatar's weapon: …Stealthwhisper" and "Favored weapon, Faiths and Pantheons (2002): longsword", and Xvim has only the avatar line. The stored field name is unchanged.
3. **Follower-name provenance** is tagged "Faiths of the Forgotten Realms (Pyromaniac Press), via the registry". Confirmed correct by Zach, 2026-12-09.
4. **Working copy.** The handoff's Mac override ends on 2026-12-09 (today). I had no PC in this session and built on the Mac, as for the previous job. If the PC-only rule is back, pull this commit there.

## Amendment, 2026-12-09

After Zach's rulings: (1) follower-name provenance confirmed, and confirmed DM-only; (2) the first job's `favoredWeapon` text is labelled "Avatar's weapon" in the prompt for Mask and Iyachtu Xvim. Commit `31459d5`. Affected: `deityService.js`, both deity test files, CLAUDE.md, and this report.

## Verdict

**BUILT + GREEN on the suites run.** The full `npm test` gate has not been run; it is Zach's.

## Files changed

Branch `phase-4-hybrid-combat`, Mac copy `/Users/zach/Documents/DnD Meta Game`. Version 1.0.249 → 1.0.250 in `package.json` and `client/package.json`. No migrations.

| File | New/edited | Bytes | SHA-256 |
|---|---|---|---|
| `client/src/data/deities.json` | edited (+`depth` on 55 gods) | 519455 | `dded59a857ddc2a59133e9296e653580e970f6089c604061cf69af3b8888ff85` |
| `server/services/deityService.js` | edited | 7921 | `b8f6117d07bdc9802a36e4c2d72a8e01b08cceda6ada1c75d0baa4140d90a7b6` |
| `tests/deity-registry-wiring.test.js` | edited (avatar-weapon label assertions) | 8830 | `61450d101416caaad4e43495033d2ee542567df4aba7c52a70b11dc594890efc` |
| `tests/deity-depth-identity-faith-life.test.js` | new | 12037 | `21cfe4485da7d70dd672f2552311768bc8d740adfc6a9decba5e74e57c37a45b` |
| `CLAUDE.md` | edited (Gods section) | — | `bba7450d8e6f254b9e38f3882ae1a6d37bba4117dbc58d354bb5e7037b6d300b` |
| `docs/pm/deity-depth-identity-faith-life/BRIEF.md` | new | — | md5 `8c286ba5ef0c3efd684d7c05eee38e24` |
| `package.json`, `client/package.json` | edited (version) | — | — |

The source extract (md5 `0a08790a8d6abb04efbebc0da32d078c`, verified against the brief) was parsed by a throwaway script outside the repo, so the stored text is the extract's wording with markdown emphasis marks removed. I did not add the extract to the repo.

## What was built (in play)

- **Deeper faith lore.** A character or companion whose faith names a registry god now gives the DM that god's deeper lore: pronunciation, titles, aliases, home domain, superior, allies, foes, worshippers' alignment, story and character, day to day, orders, priestly vestments, adventuring garb. It sits after the first job's block, whole, with nothing cut. Fields the extract lacks are left out.
- **Follower name and favored weapon** are shown as plain facts in the first block (the weapon with its book), not under the source-era warning.
- **Source-era framing.** The block opens with this exact line (Lathander at 1492 DR):

  > Deeper lore on Lathander: SOURCE-ERA REFERENCE from Faiths & Avatars (TSR, 1996), pp. 90–92. That book describes the Realms in the years after the Time of Troubles (1358-1369 DR). It is background, not current fact. The campaign date (1492 DR) and what has been established in play come first: a "now dead" remark, an alliance, a feud, a church, an order, a leader or an event below is true only if 1492 DR and play agree, and anything that happens after 1492 DR has not happened yet. Use it to make the faith feel specific; do not state it as fact where it conflicts.

  With no known year it reads "The campaign date and what has been established in play come first…".
- **Example of a source-era claim not overriding the date.** Lathander's stored foes say "Moander (now dead)". At −360 DR the DM still sees that wording, but under the line above ("true only if −360 DR and play agree… has not happened yet"). Bane at −360 DR is a mortal, so he gets no deeper block at all. This is tested.
- **Amaunator** reads alive at −360 DR.
- Blank faith and non-registry faiths (e.g. Bahamut) are unchanged. Piety is untouched (list still 53).

## Era rule, before and after

`godEra` in `server/services/deityService.js`:

Before:
```js
// The registry does not say when Amaunator died, so no year shows him alive.
if (known && year < TROUBLES && key !== 'amaunator') return 'alive';
return 'dead';
```
After:
```js
// Every other disputed god dies at the Time of Troubles; Amaunator fades
// about a thousand years after Netheril fell (see AMAUNATOR_FADES).
if (known && year < (key === 'amaunator' ? AMAUNATOR_FADES : TROUBLES)) return 'alive';
return 'dead';
```
`AMAUNATOR_FADES = 661` is a **derived** year (Netheril's fall plus about a thousand years, per Zach's chronology), not a canon-stated date. It is the first year read as dead, and no death year is written into any DM or player text. The 1385 rebirth and 1491 separate worship were not built; the existing rules still apply (dead before 1485, 5e-era "active" from 1485). Reversal: change one constant.

**Proof test:** `tests/deity-depth-identity-faith-life.test.js`, group "Amaunator: alive at -360 DR (era fix)": `godEra('amaunator', -360) === 'alive'`, the −360 prompt says "Amaunator is alive and answers the faithful." and not "Amaunator is dead", alive at 660 and dead at 661, and 1271/1365/1492/no-year are unchanged. No other god's era changed (Bane, Leira, Moander checked).

## Field counts (all pinned by the test)

| Group | Count |
|---|---|
| Registry gods with `depth` | 55 (none outside the registry) |
| Faiths & Avatars entries with all core identity fields (titles, aliases, domain, superior, allies, foes, alignment, orders) | 46 |
| Pronunciation | 45 (Moander's entry gives none) |
| Description/history | 31 |
| Day to day, vestments, adventuring garb | 13 each |
| Affiliated orders | 46 |
| Follower names | 42 given, 8 explicitly not given, 5 with no follower-name field |
| Favored weapons | 52; Ao, Asmodeus, Iyachtu Xvim blank with a note |
| Nine short profiles | follower name and favored weapon only; nothing else added |

## Fields left absent (the extract does not give them)

- **Description (15):** Auril, Bane, Beshaba, Chauntea, Cyric, Kossuth, Loviatar, Malar, Mask, Sune, Talona, Talos, Tempus, Tymora, Umberlee.
- **Day to day, vestments, adventuring garb (33 Faiths & Avatars gods):** all but Akadi, Amaunator, Ao, Bhaal, Grumbar, Ibrandul, Istishia, Iyachtu Xvim, Lathander, Leira, Moander, Myrkul, Shaundakul.
- **Follower name, no field (5):** Ao, Ibrandul, Iyachtu Xvim, Moander, Shaundakul.
- **Follower name, explicitly not given (8):** Akadi, Asmodeus, Gwaeron Windstrom, Hoar, Kelemvor, Red Knight, Savras, Valkur (stored as `followerNameNotGiven`, not shown to the DM).
- **Pronunciation:** Moander.
- **Favored weapon:** Ao, Asmodeus, Iyachtu Xvim.
- **Everything beyond follower name and favored weapon** for the nine short profiles (Asmodeus, Corellon Larethian, Gwaeron Windstrom, Hoar, Jergal, Moradin, Red Knight, Savras, Valkur).

## Prompt size (characters of the DM system prompt; roughly 4 per token)

| Case | Before | After | Change |
|---|---|---|---|
| Blank faith | 58,583 | 58,583 | 0 |
| Lathander, 1492 DR | 61,185 | 66,198 | +5,013 |
| Lathander, −360 DR | 61,185 | 66,198 | +5,013 |
| Savras (short profile, 1492) | 59,398 | 59,453 | +55 |
| Valkur (short profile, 1492) | 59,514 | 59,570 | +56 |
| Tempus (1492) | 62,713 | 64,268 | +1,555 |
| Waukeen (largest god block, 1492) | 64,547 | 71,390 | +6,843 |
| Amaunator, −360 DR | 61,107 | 68,839 | +7,732 (includes the alive fix) |

A faith block now runs from about 0.2k to 12.8k characters in total (median about 6.8k); Waukeen, Bhaal and Ibrandul are the heaviest. A character with a god and a companion with a different god pay both. No cap was built and nothing is truncated. **I judge none necessary at this size against the 65,536-token context, so none is proposed.**

## Test results (touched suites only; full gate is Zach's)

| Suite | Result |
|---|---|
| `deity-depth-identity-faith-life` (new) | 60 passed, 0 failed |
| `deity-registry-wiring` | 101 passed, 0 failed |
| `progression-prompt` | 43/43 |
| `npc-prompt-handoff` | 38/38 |
| `session-start-route` | 13/13 |
| `gray-out-client` | 35/35 |
| `light-and-components` | 72/72 |
| `starting-package-pouch` | 33/33 |
| `dm-prompt-builder`, `h1-teach-the-markers`, `creator-round-3`, `creator-test-notes-1-client`, `repo-check-fixes-alignment-lifestyle` | pass (these runners print no assertion counts) |
| `cd client && npx vite build` | builds |

Not run: the full `npm test`; other suites that load `deities.json` (e.g. `human-2024`, `mixed-ancestry`, `spellbook-service`) were not run individually. The data change adds a key to each god and changes no existing field, which the new test checks against commit `d5af578`.

## Not done / still open

- Part 2 (church structure, other manifestations, specialty priests, deity spells, avatar statistics) is out of scope.
- No piety, creation, or client display change.
- The 1385 rebirth and 1491 split for Amaunator were not built (brief: not a full chronology).

## Decisions made (reversible, for veto)

1. **`depth` sub-object instead of top-level fields.** Reversal: flatten with a short script; cost low, but the service and test read `depth`.
2. **Follower name and favored weapon shown outside the source-era warning**, since they are not relationship or history claims. Reversal: move two rows in `deityPromptLines`.
3. **Deeper lore is sent in every era except mortal-era**, including for disputed gods whose 5e-era state differs (e.g. Bane at 1492 gets the 1996 orders text, under the framing). Reversal: gate on `era`; small.
4. **`AMAUNATOR_FADES = 661`** (derived). Reversal: one constant.
5. **Ao's introductory-chapter note is appended to his description** as a labelled paragraph; **Tyr's "Tales" misprint note** is stored in `depth.sourceNotes` and kept out of the prompt.
6. **Markdown emphasis marks** (`**`, `*`) stripped from stored text; wording otherwise as in the extract, including trailing periods.

## Needs Zach's decision

None open. Both earlier questions were answered on 2026-12-09 (follower-name book confirmed; avatar weapon relabelled). Follower names and deeper lore are DM-only: the client reads only each god's name, pantheon and short description, and nothing reads `depth`.

## How to verify

`npm test deity` (expect 2/2 files green, 161 assertions). To see the block, start a session as a Cleric with faith "Lathander" and read the `ai_call_log` system prompt for "Deeper lore on Lathander". For the era fix, a campaign dated −360 DR with faith "Amaunator" should show "Amaunator is alive and answers the faithful."

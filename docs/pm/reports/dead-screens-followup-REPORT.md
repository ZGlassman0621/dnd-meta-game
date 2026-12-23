# Report — dead-screens-followup: your rulings on the seven unsure items

## Understanding

The dead-screens job left seven things on screen that I could not classify, and listed them for you. You ruled on all seven. This job applies those rulings and nothing else: what is taken off the player's path keeps its files, server routes and data.

Nothing in the rulings contradicted the live build.

## Verdict

**BUILT + GREEN** — v1.0.300; the touched test files pass on throwaway databases; the client build passes. The full suite was not run (you run that). Not looked at in a real browser.

## What was built (in play)

| # | Your ruling | What the player sees now |
|---|---|---|
| 1 | Keep the downtime question at session end | No change |
| 2 | Park the Merchants panel | No Merchants button in play. The shop and haggling still work |
| 3 | Settings keeps only Delete Character | Clear History, Reset XP and Full Reset are gone. Delete still asks first, and is not offered during play or from the roster |
| 4 | Remove the Combat difficulty dial and "Also planned" | Both gone |
| 5 | Remove the Survival intensity dial | Gone. What it still affects is below |
| 6 | New Campaign offers A Most Potent Brew only | The form names the adventure instead of offering a list. The campaign name is filled in with it |
| 7 | Remove the tagline | "Adventure awaits while you're away" is gone |

Settings is now the storytelling cost section and, on a character's own pages, Delete Character.

## What Survival intensity still affected (item 5)

The setting is still stored on each character, and it still does two things. A new character gets "standard".

1. **The hunger colour on the play screen.** It sets how many days without food before the character counts as starving: 6 (lenient), 3 (standard) or 2 (strict), each plus the Constitution modifier.
2. **What the DM is told on every turn.** The survival block in the DM's instructions carries that number of days, the "starving" rule when it applies, and a "Survival mode" line for any setting other than standard.

It does **not** currently cause exhaustion: that part is switched off (`SURVIVAL_DAY_CHANGE`). It does not affect thirst or cold.

A character already set to something other than standard keeps that effect, and there is now no screen to change it.

## Files changed

Hashes are of the committed content at code commit `4bf5922`. All are edits; no files added or deleted.

| File | Bytes | SHA-256 |
|---|---|---|
| CLAUDE.md | 78717 | `f47a9dfbf45e86e6c7feff2a192e14535515af473fa9be507d76e93e2986d692` |
| client/package-lock.json | 57499 | `a5d13181475198aee839b4e2f5a5fb169b96f0a24ab6c35049935fad35cb510d` |
| client/package.json | 427 | `afd32d16da20d901a5a097bf4c1c1d8c572ed81ee8249218f73a36e55d4aa20f` |
| client/src/App.jsx | 22886 | `ae43e3d1a361d4858ef1f5d28f98c139f7d9e5d31869e39b1eb9f5f520990fb0` |
| client/src/components/CampaignsPage.jsx | 27688 | `623493635e4ceededd2dfc76aeefe93632172ebc8998d41fe1a8120a8e709081` |
| client/src/components/DMSession.jsx | 120295 | `d7173a0f81e0265639068fb8b64ccb0e7ac5b2ec95986f405976de1d0e6c4dd9` |
| client/src/components/creator/HomeFlow.jsx | 12860 | `01146883a2a4fd6ef2b051ac29072766f9f41acbf8d654cb23cf3e3d49f39c79` |
| client/src/components/settings/CharacterActions.jsx | 2193 | `16f18e190f288cec8f54f943f83d9d8f91686ee046dd35012bc11312a2f78391` |
| client/src/components/settings/SettingsOverlay.jsx | 3117 | `728b877e63cffe77431c01671798885261799b4232a781ae58d8d47f12f8630a` |
| client/src/styles/creator-theme.css | 29882 | `3325bdd26acd91c4ce2bd7d68360675e7fbe1c0b7ad3b2f981b6124c8d76a6a4` |
| client/src/styles/shell.css | 4749 | `cb0965943f164c53de89cf1b78b5760b0dad25c362d843736e4408e917448114` |
| package-lock.json | 124787 | `c1e51a097c5bb40a6b4e64f5df4787f68ffb324b1335e15133f49c923b118955` |
| package.json | 1912 | `8c7b5823c78de44d92aa2c5fefef6bb697c9959a520ffbe223389e9eefad4bfa` |
| tests/audit-fixes-client.test.js | 20660 | `d83a9916dca05a842d9177c218596556af6a4f27a4ba92e9417cfbbbf703f8a4` |
| tests/campaign-start-flow.test.js | 15563 | `6cf1b8942db7122237762687e4e481866b570c98ece0f3c25394959664b3980e` |
| tests/dead-screens.test.js | 13132 | `17733690567310d3cac760924f427d003e3b1beaf567f876f03d578d6a02000d` |

Repo on the PC: `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`.

## Test results

Each ruling that removed something has a check in `tests/dead-screens.test.js`, which runs the real pages against a scripted server.

Run one file at a time through `server/scripts/run-tests.js`, which points each at a throwaway database:

- dead-screens 83/83
- campaign-start-flow 38/38
- audit-fixes-client 66/66
- client-load-guard 4/4
- creator-next-stage6-commit 375/375
- return-loop 112/112
- s1-campaign-gate 52/52
- unhook-old-creators 86/86
- martial-feats-playable 296/296
- rest-calls-client 58/58
- rest-consolidation-client 41/41
- creator-next-stage2, creator-next-stage6, fresh-create-blank, tooltip-rewrite, survival-intensity: pass

`npx vite build` passes. The real database `local.db` had the same SHA-256 before and after: `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a`.

## Cost and usage

I can't measure it from inside the session. The tests call no paid model.

## Not done / still open

- Not checked in a real browser.
- Past Adventures (under Play) still has its own **Clear History** button. It is not part of Settings, so I left it.
- The New Campaign form still has Setting, Tone, Time Ratio and Description. They do not choose an adventure, so I left them.

## Decisions made

Each is cheap to reverse.

| Decision | Cost to reverse |
|---|---|
| Removed Starting Location from New Campaign. It only served the other adventure choices; the brewery sets its own | A small edit |
| A campaign left unprepared or failed is now prepared as A Most Potent Brew, whatever was picked before | A small edit |
| The home screen's prompt now says "Set up A Most Potent Brew for <name>" instead of "Choose an adventure" | One line |
| Kept the parked files (Merchants panel, adventure library) and the server routes for the three removed actions | Nothing to reverse; deleting them later is a short job |

## Needs Zach's decision

Nothing blocks. One optional point: any character whose Survival intensity is not "standard" is now stuck that way. All current character data is test data, so I changed nothing. If you want the setting ignored altogether, so that everyone plays as standard, that is a short job.

## How to verify

Start the game (`npm run dev`) and open `http://localhost:5173`.

1. The title has no tagline under it.
2. Pick a character, open **Settings**: storytelling cost and **Delete Character** only. Don't confirm a delete on a character you want to keep.
3. Open **Campaign**, press **+ New**: the adventure reads A Most Potent Brew, with no list to choose from.
4. Open **Play** with a prepared campaign: no **Merchants** button. **End Adventure** still asks the downtime question.

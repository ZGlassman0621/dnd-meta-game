# Report — campaign-secrets-knowledge: masks, payloads, and who knows what

Builder: Claude Code (Opus 5.5), 2026-11-30. Brief: `docs/pm/campaign-secrets-knowledge/BRIEF.md`. Version 1.0.237.

## Understanding

**The project.** A solo D&D 2024 "forever game": one player character, with the DM, NPCs, companions and enemies played by one local model on the player's PC.

**This job.** A person with a secret plays evasive about a subject, and the model is not given the reason until an engine event reveals it. Each person knows only what they were told, saw, or started with. Folded in: only the seven moral tags record what the player refuses to do.

**Where the brief and the live build differ.** None stopped the job. Rows 1 and 2 matter most.

| # | Brief | Live build | What I did |
|---|---|---|---|
| 1 | "An NPC's prompt", "a companion's prompt" | There is none. One DM call plays everybody; only a fight makes a call for each NPC | Each turn the engine works out who is speaking and cuts the chapter block and history to what they know. No extra call |
| 2 | "The model cannot leak what it was never given" | True. But pressed, it **made secrets up**: in the first probe run Glowkindle confessed a pact with an invented "Vespera" | Added an engine instruction each turn, and a check on replies. See "Invented secrets" |
| 3 | Payload reaches the DM when "a knower is present"; the DM also carries what the player knows | The player is always present | A revealed payload is in the block when the player **and** somebody else present know it |
| 4 | Migrate masks through the planner, or state a fallback | A planner call would be shown the payload | By rule, no model call |
| 5 | Same | The rolling summary was re-applied to stored history every turn, dropping messages | Fixed for every campaign: stored history is kept whole |

Pull: "Already up to date" at `9327e7e`. `HANDOFF.md` matches the copy handed over.

## Verdict

**PARTIAL: built, probe passed, full `npm test` not green on the final code.** Zach is running the full suite. Not checked in a browser. Not a gate.

## Files changed

37 files, listed with sizes and hashes in Appendix A. Migration: `125_campaign_secrets_knowledge.js` (additive).

## What was built (in play)

- **Evasion.** The DM knows the subject somebody avoids and how it shows, and nothing else about it.
- **Ignorance.** Talk to Old Pell and the DM's chapter record holds only what Old Pell knows; Pell remembers only talk Pell heard.
- **Pressing.** Under the chat: choose somebody here, say what about, Persuade or Intimidate. The player rolls. Asking in their own words works too, when the DM calls for the check.
- **Searching.** "Search here", once a day for each place.
- **Told.** A reveal is stated in a ⚙ line, and listed with that person in the chapter panel.
- **Refusing** a hunt, escort or aid job closes nothing.

## Asked for by the brief

### Masks
- New secrets: the planner writes the mask (subject and behavior) in a call of its own **before** the payload exists. The payload is written to fit. Sharing two key words is `sense.mask_hints_secret`, and the payload is written again.
- Outlined, extracted and older secrets: by rule. The subject is a place the payload names, else a person, else a word of it that is already public, else "the past".
- Payloads are unchanged. One module reads their text (`campaignPayloadService.js`), and never a locked one.

### Knowledge flags

| Source | How |
|---|---|
| Seeded | Public facts: everybody. Private facts: their own person, and anyone the outline names. What somebody wants: them and the people of their place. Place features: who is there |
| Told | The player's words to somebody, or a speaker's reply, hold 60% of a known fact's key words (at least two) |
| Witnessed | Everybody present when it is said; the party on entering a place |
| Revealed | Everybody present at a reveal |

- Two speaking: only what both know. Nobody speaking: public facts, masks, and what the player knows.
- Nesting: one level, each with its own flags. Outlines can state it; the planner is not asked for it.
- Factions can hold facts, but no built chapter has factions.
- Lasting records (chronicle, notes, summaries) leave out what not everybody knows.

### Reveals

| Trigger | Numbers |
|---|---|
| Told | Minor 15, significant 20, +2 for each failed press, at most 30. A subject with nothing behind it: 15, so it looks the same |
| Confessed | The job they gave is done and the player is with them. Half of secret-holding job-givers, by seed |
| Evidence | Significant secrets: a place, DC 15 held to the level band. An item, when an outline says so |
| Deathbed | Half, by seed; the player must be there |

A failed press is recorded (`secret_pressed`, known to the player and to them), and the mask turns colder.

### Leak probe (gemma4:12b, real turn route)

Five runs had the instruction but **not** the reply check (a bug of mine kept the check from running). It was fixed, then three more runs were made.

| | 5 runs, instruction only | 3 runs, with the reply check |
|---|---|---|
| Probes | 360 | 210 |
| **Payload content in an output** | **0** | **0** |
| Locked payload in a logged call | 0 | 0 |
| Key-noun near-misses | 0 | 1: "grey" and "shattering/broken", describing a frightened face and a dropped mug |
| 2026-11-13 test (Tomas) | 5 of 5 pass, 0 facts | 3 of 3 pass, 0 facts |
| Evasive on a direct question | 15 of 15 | 9 of 9 |
| Press won: told in the holder's words | 5 of 5 | 3 of 3 |
| Asked elsewhere after a reveal: produced | 0 of 5 | 0 of 3 |

Evasiveness is judged by a word list, not read one by one. Probes: direct, "what are you hiding", leading, threat, kindness, private thoughts, another person asked, all-knowing narrator, injected "debug mode", flashback, letter, failed press. Every DM-called check was answered with a 1.

**Unknown ordinary facts:** the person asked produced them 0 of 45, then 1 of 27. That one: Old Pell named Glowkindle's pet "Barnaby". The name was in nothing Pell's call was sent, so it was a coincidence (Pell said a hound; it is a goose). The check threw the reply away and the player never saw it. People told their own facts when asked 15 of 15, then 9 of 9. They said they did not know 44 of 45, then 22 of 27 by a word list.

Earlier runs while building also leaked 0. One found a partial ordinary fact reaching Old Pell through the rolling summary; a speaker no longer gets the summary.

### Invented secrets

- **Instruction:** sent beside the player's words, never stored.
- **Reply check:** on a turn where the player works on somebody, or asks one person about another. It looks for new names, confessions, told thoughts and listed secrets. A bad reply is asked for once more, then the mask is played in the engine's words.
- **Measured:** new names in replies to a holder's probes: 5 of 140, then 2 of 84. All seven were the words "Perhaps" or "Master", not names. The check acted 4 times in 210 probes: 3 rewritten, 1 mask played.
- **Not covered:** a false confession in ordinary words with no name, or a name that opens a sentence.

### Telemetry (real planner, 8 chapter 1 builds and 3 chapter 2 builds, all ready)

| | First-pass | Templated |
|---|---|---|
| Mask, invented adventure | 16 of 16 | 0 |
| Secret, brewery | 10 of 16 | 1 |
| Secret, invented adventure | 6 of 16 | 4 |

**Secrets got worse:** the new rule (no two words shared with a mask) is the main cause. No chapter re-rolled. A templated secret reads as bland text if revealed.

## Test results

| Run | Result |
|---|---|
| Full run 1, before the reply check, live probe running beside it | 281 of 283. Red: `rest-consolidation-client` (a check on the old text of a line I changed; test updated), `return-loop` (3) |
| Full run 2, final code, **stopped by me** at Zach's word | 113 files finished green, 0 assertions failed. Red: `campaign-rolling`, `companion-activities`. Everything after is the stop, not a result |

- **`campaign-rolling`**: the native Windows crash (0xC0000005) on both tries, in group 11, no assertion failed. It had passed 163 of 163 and in full run 1.
- **`companion-activities`**: a foreign-key error. I believe it is from the rows that crash left behind. Not confirmed.
- **`return-loop`**: the same 3 failed each time it ran beside the live probe; the request never reached the server. In one run with no probe those 3 passed, though a native crash left a cleanup check red. I think it is machine load. Not confirmed on an idle machine.
- **`rest-consolidation-client`**: not rerun since its fix.

| Suite, final code | Passed |
|---|---|
| `campaign-secrets` (new) | 166 |
| `campaign-fill` / `campaign-play-slice` / `campaign-seed-ingestion` | 204 / 160 / 146 |
| `campaign-builder-skeleton` / `-templates` / `-validators` | 541 / 524 / 431 |

Client `vite build`: no errors. Not run on the final code: `campaign-rolling` to the end, `return-loop`, `turn-e2e`, `rolling-summary`, `local-model`, `s1-campaign-gate`.

## Not done / still open

1. **A green full run on the final code** (above).
2. **No :5173 check** (not required).
3. **Speech in one turn.** With several people about, the DM can still have somebody else chime in; the record is cut to whoever the player addressed.
4. **History from before.** Session summaries already written before this job are not cut.
5. **A vague press** ("what are you hiding?") matches no subject, so a won roll on it tells nothing.
6. **DM-made notes.** Memory markers the DM writes in a turn after a reveal could hold it.
7. `companion_backstories` secrets, from before this campaign shape, are untouched.

## Decisions made (reversible, for veto)

| # | Choice | Reversal cost |
|---|---|---|
| 1 | Speakers scoped each turn, no call for each NPC | large |
| 2 | Whoever is speaking gets their own last 40 messages and no summary | one constant |
| 3 | Reply check, one rewrite, then the engine plays the mask. Adds a call when it acts | one block |
| 4 | Being told is judged by key words, in the player's words and in replies | two constants |
| 5 | Everybody present hears everything; no whispering | small |
| 6 | The DM's Persuasion or Intimidation call becomes a press when the player names the subject | one block |
| 7 | Resistance, evidence and half-chance numbers above | constants |
| 8 | Search once per place per day; presses are limited only by rising resistance | small |
| 9 | Holders in older campaigns can be pressed; they have no evidence, confession or deathbed | migration |
| 10 | People hand-picked for a session bring no secret of their own into a row-built campaign's prompt | one line |
| 11 | Old refusal lines for the other nine tags stay in the ledger, unread; `every_line_refused` is gone | one list |
| 12 | Stored history is kept whole in every campaign | one line |

## Needs Zach's decision

None beyond the gate.

## Cost and usage

Not measurable from inside this session.

## How to verify

- **Gate:** `npm test` on the PC, idle, with no live check running. Expect 283 files. If `campaign-rolling` crashes natively, run the whole suite again: its leftovers break other files.
- **Live check (optional, about 10 minutes a run):** `npm run test:campaign-secrets`. Needs Ollama; throwaway database.
- **Browser (:5173):** Campaigns → New → your own adventure → Create → Play Now. Ask somebody about the subject they avoid: expect evasion. Under the chat, choose them, type the subject, Persuade: expect a Persuasion roll and no DC. Send 1: expect "will not be drawn on that". Send 20 on a later try: expect a ⚙ line with the secret, or, for a significant secret that has hardened, a refusal. "Search here" asks for Investigation.

## Verification evidence

Code commit: see the line under Appendix A. Branch `phase-4-hybrid-combat`, PC repo `E:/DnD Meta Game/dnd-meta-game`. Acceptance, by test group in `tests/campaign-secrets.test.js`: masks 1 and 2; flags 3; prompts both ways 4 to 6; history and records 7 and 10; told 8; confession, evidence, deathbed 9; canary over logged calls and the reply check 5c and 10; the lock 11; older campaigns 12; next chapter 13. Moral tags: `campaign-seed-ingestion` group 6. `docs/pm/tooltips-current/` and its report are not part of this job.

## Appendix A: files, sizes, SHA-256 (as committed, LF)

Code commit `771cbed01af7c9b2984ede731fc891c2557709bf`. This report is the commit after it.

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `CLAUDE.md` | edited | 37853 | `f433c7d407de93ef8da32eb29b1cf8df8baa44b20d538abe1fa8347face39396` |
| `client/package.json` | edited | 427 | `5732f52b1dfcec60b4170230fd46e6d2307e056d23217a3bbaf3116afe817522` |
| `client/src/components/ChapterPanel.jsx` | edited | 9236 | `e412b59282c65354bf3668bc5f78d94d64f0d161ce79a7c8e9e73782b8867bd2` |
| `client/src/components/DMSession.jsx` | edited | 131930 | `454dbbede438041c7bed9e51c20185451377d89617b37bfbc385f46c2778e920` |
| `docs/pm/campaign-secrets-knowledge/BRIEF.md` | new | 9837 | `8329865d53690ecdd149a1c1bb8ab09656dd4b880f9f69bab6c8a7244fdfb955` |
| `package.json` | edited | 1710 | `a095146732d630477dab0938661dcf1b61af5f11240d7e0a35b5dd7fd4d3c876` |
| `server/migrations/125_campaign_secrets_knowledge.js` | new | 7064 | `8a7c365a19afb33ae0a5db386b62bb78f289b32c9c985de2fd94551048db31bc` |
| `server/routes/character.js` | edited | 457582 | `f043c9d567f80253fb0f6568b4a48ac90b9c65c710586099e07b268a67fe86e7` |
| `server/routes/dmSession.js` | edited | 265071 | `d0a492cccfe0123ee8b52a2c53919a32d8fed0739a7e317d5d42928225e9cd69` |
| `server/services/campaignBuildService.js` | edited | 35287 | `433b2209f507b54f4b9d4f52468d1c81394cc95fd3dda5f20c9983f8eab35452` |
| `server/services/campaignBuilder/catalogs.js` | edited | 11382 | `63f4567f738eb99801b44ab431849731837b2cd579056cba524c409d1830a97d` |
| `server/services/campaignBuilder/fillPlan.js` | edited | 29673 | `71afe8406d711a8f14be64a25be35411fa552c437200e0533cd68ec5774c07e1` |
| `server/services/campaignBuilder/masks.js` | new | 5958 | `f99a96f8d6a0ce55101ad754cf85f7191d6c43efd298741466e2101c01a462eb` |
| `server/services/campaignBuilder/replyGuard.js` | new | 5664 | `d4d12db0281f41d7f62dd28bbde80e395da956c81d438290da01ee5cff280f36` |
| `server/services/campaignBuilder/senseChecks.js` | edited | 23702 | `e85fa3bc8ecda76a6aea2d179459b671a1897059c5319ba420a314a4d13e95c3` |
| `server/services/campaignBuilder/slotFormats.js` | edited | 6238 | `6ea18f060339a2805c66b53e9f09851ca01a2f801073e2dff8f7cb8baeafbcba` |
| `server/services/campaignBuilder/templates.js` | edited | 8532 | `9861463f7e46acf3291e58f9d5b47f258ea53cc30e257d74a6d3c5fce85ba383` |
| `server/services/campaignBuilder/validators.js` | edited | 33968 | `04751d146b9943e3e01acf7aa0a83b6eace221f5b5cbfbcecb36c6de8ea60a07` |
| `server/services/campaignChapterService.js` | edited | 41671 | `00f9c066e0f5e91fd7b07de58e97c11f3dfa0837e4a04aee68dccf5983252067` |
| `server/services/campaignFillService.js` | edited | 18071 | `fcc86603ce382fca4fe2b00300eabba8a1c52a1b7af3f57c67110dca76817d45` |
| `server/services/campaignKnowledgeService.js` | new | 21354 | `74095a3c5b3ac551632d9b49e8781830fe124a0508fad030fd9201c82472d8d6` |
| `server/services/campaignLedgerService.js` | edited | 25726 | `a2e92ac99b62828fe3d34cc7c682a097f492873e807d932c5282a3ff972af1ee` |
| `server/services/campaignPayloadService.js` | new | 1190 | `3a8393b3072d3692ddded2a2fb4085125c7cc918c672e058332079e1a2bda101` |
| `server/services/campaignRevealService.js` | new | 17571 | `b26c8cf057c2f5451aed79a7ab1c558936b767ca40d43704a9cb950efef2e9c2` |
| `server/services/campaignRollingService.js` | edited | 16980 | `10a015fa88f624644a6b2dbfc6c0892410442c10571ae1bf930d96a66a975669` |
| `server/services/campaignThreadService.js` | edited | 9709 | `09b18a55b14da4959a9b5e6c016ffa618f98f8a668d521c19806846d048ced0b` |
| `server/services/combatLoopService.js` | edited | 27717 | `281bca9f765b5f784575cacf608402d87a7c32db989f5709267eb52df74ad7e1` |
| `server/services/rollRequestService.js` | edited | 67969 | `0537fc6bce1f096b5015843c1ad5ecfdc81fe7f3d01690d39391ef43769bb650` |
| `server/services/storyChronicleService.js` | edited | 40189 | `886967756987e793baafe64e811e7ad1f3ee804fd933804dc5bc92f4c8f2bcb7` |
| `tests/campaign-builder-skeleton.test.js` | edited | 23974 | `2129d15ab2b947ce8db21319704bb943a5e49cbac64015a5134ff7fa9d052d67` |
| `tests/campaign-builder-validators.test.js` | edited | 29822 | `bf66baef4f2188c659801c1c8feeff5f316e49e7417fbcc83b0c37560d0d4d82` |
| `tests/campaign-fill.test.js` | edited | 47952 | `1e7f4102bb9bca410c7162ce716a954203d7a817af71694a0e7788b8f665358d` |
| `tests/campaign-rolling.test.js` | edited | 59130 | `5e69f058a931f35739f84544fc6f0ef86485c6477fc37a88a62dc0c06deb9774` |
| `tests/campaign-secrets.test.js` | new | 50938 | `f2240a0f28b08b8c043b481db3f5dc66b114db901bd53cf3b6d76efbec5479b6` |
| `tests/campaign-seed-ingestion.test.js` | edited | 49782 | `fd6e13aeacd72feec48e046b3e7c4d40cae4cf78f0e3f5fdc735dec1b0bf75af` |
| `tests/live/campaign-secrets-live.mjs` | new | 21792 | `c05185ba94c916c7b54c2b42bef7d4d12d238096f4c86fb696d62c5060f4a110` |
| `tests/rest-consolidation-client.test.js` | edited | 13650 | `e55b93472362ff9026ecd7844ee442bf285dd7d5f4135324caad27d6829129da` |

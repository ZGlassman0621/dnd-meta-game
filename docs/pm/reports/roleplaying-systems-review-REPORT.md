# roleplaying-systems-review: report

## Understanding first

This is a solo D&D 2024 game: one player character, with the Dungeon Master (DM), companions and everybody else played by AI, and an engine that keeps the rules and the record. This job is about talk. What the player says should matter, failing should change something, companions should speak for themselves, a secret should be earned, and what was said should be remembered as what it was: a promise, a plan, an opinion, and never as fact.

Three places where the brief and the live code differed:

- **No October near-miss fudge was left to remove.** I looked in code and prompt and found none. A near miss was a plain failure. What was missing was a price or a counter-offer.
- **The paid second chance (HB-FAIL-FORWARD, exhaustion for a failed check) is Zach's ruling and stays.** It no longer applies to a social roll, because that failure now has its own cost and the player would have paid twice.
- **HANDOFF step 4 says the builder does not run the full suite.** I read that late, after running every suite twice in my own parallel copies. Those runs are not the gate and I do not claim it.

## Verdict

**BUILT + GREEN** on the builder's run of the touched suites. Zach's full `npm test` is the gate and is not claimed here.

- Start commit `84e0e01` (v1.0.322). Branch `phase-4-hybrid-combat`, in `D:\DnD Meta Game\dnd-meta-game`. New version **1.0.324**. One migration: **148**.
- **Two builds, both committed locally:** `5e0d06cedefa886f52c6ed4d6772039e5cfd7526` (v1.0.323, the brief) and `0d53f5f2c959bc3e53cfb8957956c9e90a900841` (v1.0.324, Zach's two rulings; see "Follow-up"). This report is in the commits after each. **Not pushed** at the time of writing.

## Throwaway-database proof

- `local.db` hashed `3417b5bd75d7e31e3898b0d5452bfb1e32b2a439a52f383261203c4af6103b5a` before the work, and hashes the same after the last suite and the last live scene. Migration 148 has therefore not run on the real game; it will when the server next starts.
- Suites ran through `run-tests.js`, or through copies of the repo that hold no `local.db` and no `.env`, each with its own database.
- Each live scene ran on its own new file. The script asks the open database for its file name and stops unless it is in the throwaway folder.
- Nothing was restored from the six test-era backups. No player data was changed or purged.

## Follow-up: Zach's two rulings (v1.0.324)

**1. A near miss outside talk: "Just an ordinary failure, except when a success is necessary for advancement."**

- A search, lock, climb or the like that misses by one or two is an ordinary failure.
- When the main job cannot go on without it, one or two short **works and costs something**: a hurt, time or trouble the DM puts on record, or, if it records none, an hour.
- The DM settles which it is before the die, and the engine accepts it only while the job the chapter turns on is still open. It covers the player and companions, not bystanders. Never in a fight, and never for saves; talk keeps its own rule.
- Missing by three or more, or a natural 1, still fails. The DM then has to leave another way on.

**2. Paid ahead and never done: "it should result in a reputation loss or relationship loss with that person, their faction, the town, etc."**

- The person who paid thinks a named step less of the player and loses 20 trust. Any faction they belong to drops 10 standing, 15 if they lead it. Everybody else in the town drops 5 regard.
- It happens once for each job, when the job ends undone: failed, refused, or left until the chapter runs out. The DM is told of it wherever it is known.
- Companions do not count as the town. Nothing is held against the player if whoever paid is dead, or if the job was tried and what it was about was lost. Handing the coin back first avoids it.

**Playing it live found two defects that the suite had passed.**

1. *The DM never said a check was needed*, even with the only key down a well and one door in. The exception existed and never applied. Every check now has to answer the question, and the engine names the main job each turn. It was declared in all five replays after that, and the ordinary Stealth check before each one stayed ordinary.
2. *A success at a cost was told as a failure* in one of the first two replays. The DM was shown "13 vs DC 15" and wrote the lock holding. It is no longer shown that sum. The next three replays all opened the lock, for 1 hit point, an hour, and 2 hit points, each on the record.

| Live scene | What happened |
|---|---|
| Only way in, missed by 2 | "The rusted mechanism fights you for the better part of an hour... the final pin yields and the lock turns with a grating clunk." |
| Paid ten ahead, job never done | Ilsa: "I paid you ten gold toward clearing the cellar, and the job was never done... I've no more work for you. Not until we've settled the matter of that ten gold." Bram, asked for a cart: "You'll understand if your word needs a little weighing." |

**Checks:** 75 touched suites green, 6,075 assertions, none failed; `roleplaying` has since gained 2 more and holds 152, green. The client builds. ESLint shows four errors in the changed files, all there before this job. Eight more live scenes, 37 calls, all on the main voice, $0.75. No prompt held a locked secret. `local.db` is unchanged.

## Audit: how conversation worked before this job

Line numbers are in the start commit.

| # | Question | What was found | State |
|---|---|---|---|
| 1 | Does the argument matter? | No. The DM named one difficulty; nothing recorded what the player had offered or whether it counted. The prompt said only that social checks "usually only involve the speaker" (`dmPromptBuilder.js:1065`). | Absent |
| 2 | When does talk become a roll? | The DM decided, with no rule for an impossible ask or one the person already wants. **A difficulty number did reach the page**: the settled roll was sent whole (`dmSession.js:4448`), the shop's haggle sent its margin (`merchant.js:193`), and `GET /:sessionId` sent the stored session, pending number included (`dmSession.js:605`). It was in the data, not on the screen. | Partly present; leaks closed |
| 3 | What does failure cost? | Nothing. Nothing was recorded and the same ask could be rolled again. The shop page said the merchant thought less of you; the server never applied it. | Absent |
| 4 | Is anything fudged? | **No path was found that fudged a player's roll**, passed a near miss quietly, or forced an outcome. | Already correct on fudging; near miss absent |
| 5 | Do companions get turns? Does anybody speak for the player? | One person held the floor (`dmPromptBuilder.js:2860`, "MODE: SPOTLIGHT") and companions spoke when addressed. **Yes, the DM could speak for the player**: the only guard was a line in the prompt, and nothing checked the reply. | Partly present |
| 6 | What does Insight reveal? | It had no rule at all. **Nothing stopped the DM from handing over the truth**, and honest and lying people could sound different on a low roll. | Absent |
| 7 | Can one roll take a secret? | **Yes.** One Persuasion or Intimidation roll of 15 (minor) or 20 (significant) took any secret from anybody (`masks.js:86`). No friendship, pressure or time was involved. A main-plot secret could have a single route to it. | Defect |
| 8 | What does talk leave behind? | What was heard was kept, with no kinds. **A person's word could be stored as fact**: a promise somebody offered was written to the fact record before the player agreed (`consequenceService.js:984`), and the chronicle had no rule separating word from fact. Weather was one row, overwritten, wrong across New Year. There was no summary of feelings. | Partly present, with defects |
| 9 | A pronoun that could mean two people | Everybody who could be meant is kept, the prompt is cut to what all of them know, and the DM is told: "whom the player means is not plain, so let the scene settle it, or have somebody ask" (`campaignKnowledgeService.js:409`). Said privately, nobody is taken to have been told. | **Reported only; unchanged** |
| 10 | Two requests in one message | Held: greeting plus question, two people asked, greet then ask. No "That I do not know" remainder. One gap: a second question to another named person that leaned on the first ("and you, Bram, what of it?") was merged into the first, so one guarded answer could swallow both. | Already correct, one gap fixed |

## What was built, in play

- **What you say moves the number.** The DM names what the bare ask would take and, if you gave a real reason, a lower number with your own words copied as the ground for it. The engine checks that those words are yours. Your modifier is never touched. Length and fine phrases earn nothing.
- **The sheet says how it is said.** A clumsy line from somebody with Charisma lands well, at the ordinary number. A strong argument from somebody without it is carried by the argument.
- **No roll where none belongs.** The impossible is refused in character. What the person already wants, they agree to.
- **Failing changes things, and it is written down.** Persuasion: a price or a favor, or the door closes for the day. Deception: awkward questions and a watchful eye, or caught, trust gone, guards if they are the sort who would call them. Intimidation: the bluff is called, or weapons, flight or a scream. The same ask, unchanged, is not rolled again.
- **One or two short is never a pass.** They name a condition, or meet you halfway. Meet it and it is done without another roll.
- **Companions take turns.** After whoever you spoke to, up to two companions speak as themselves, the longest silent first.
- **Nobody speaks for you.** Each reply is checked for words, agreement, feelings or decisions you did not write. It is asked for again, and anything left is cut.
- **Insight shows; it does not tell.** Just enough: a tell. Five or more over: the feeling underneath. An honest person read well seems sincere. A low roll reads, for everybody: "Ilsa Venn is hard to read. You get no clear sense of them, one way or the other."
- **Secrets have keys: trust, pressure or time.** Without the key there is no roll at all, however good your Persuasion. With it the talk opens, and is still played and rolled.
- **The main story never hangs on one person.** Every secret it leans on has two traces in the world from the day the campaign is built.
- **Talk is kept as what it was.** Promises, plans, secrets shared, pasts and opinions, each with who said it and who heard. Jokes and drinks leave nothing. Weather belongs to its day.
- **The meeting before play** says how your companions seem to feel. "Sounds good" skips it.
- **Part of a job's pay can come early.** If you talk somebody into an advance, the coin is in your purse and comes off the final pay.

## Per ruling

| Ruling | State | Notes |
|---|---|---|
| RQ1 scope fence | Built to | Recruitment, loyalty, level-up and exploration untouched. |
| RQ2 argument and difficulty | Built | Live both ways, plus both no-roll cases. |
| RQ3 failure moves things | Built | All six outcomes in the suite. Live: a minor Persuasion and a major Intimidation. |
| RQ4 companions' turns | Built | Live with three companions. |
| RQ5 Insight | Built | All five readings live. |
| RQ6 keys and backup clues | Built | Live: refused, opened by trust, and an unearned one found by its second trace. Pressure and time keys are in the suite only. |
| RQ7 what talk leaves | Built | Live. |
| RQ8 only the player speaks | Built | Checked on every live turn. |
| RQ9 no quiet fudge | Built | In talk, a near miss costs something. Elsewhere it is an ordinary failure unless the main job waits on it (ruled 2026-12-28; see Follow-up). |

| Section A | State |
|---|---|
| 1 own system | Built to: nothing joined to recruitment or loyalty |
| 2 people are people; failure has a cause | Built: every cost must come from who they already are |
| 3 authority on themselves; 6 rumors | Verified already, unchanged |
| 4 word, not fact | Built (audit 8) |
| 5 knowledge per person | Built: kept talk reaches only those who heard it |
| 7 tells and thresholds | Built: the system sets each threshold; the DM is told none |
| 8 player's dice; Inspiration | Verified already; award machinery untouched |
| 9 Session 0 and the meeting | Built: feelings added to the meeting; no Prelude work |
| 10 accents | Not built, as ruled |
| 11 one record | Built: live, the pay agreed in talk is the pay on record |
| 12 immersion | Built (audit 2) |

## Deeper pass: what else was wrong, and is fixed

**Difficulty numbers reaching the page.** Hunted across every route that returns a roll.
1. The haggle sent its margin.
2. The raw session endpoint sent pending numbers, whether somebody was lying, and the stored prompt.

**The page trusted over the record.**
3. The sale took its discount from the page, so an edited page could name its own price. It now reads the record.
4. The number of tries came from the page too.
5. The merchant was looked up by a loose name across campaigns.
6. The lost regard shown on the page was never applied.

**Things found only by playing it live.**
7. A secret whose key had turned was still shut: an older guard on questions answered first, so doing somebody a favor changed nothing.
8. "I want to read them" was treated as questioning them, so they gave their cover story instead of an Insight roll.
9. A person's refusal line was printed twice.
10. **A won roll was taken back.** Ilsa agreed to an advance; the engine refused the coin because of how the DM wrote it, and the second telling invented a locked coin box. What a roll wins now stands, and the advance is real coin.
11. A charismatic character's line was told as "halting".
12. A strong reading went on to say the person was not inventing anything, which clears them.

**Word and fact.**
13. A promise somebody offers no longer becomes a fact before the player agrees.
14. The chronicle now separates what was said from what is so.
15. The new talk records are covered when a session is deleted: they stay, as facts do, and no longer point at a session that is gone.

**Others.**
16. Weather arithmetic broke at New Year.
17. A failed social roll could be bought back with exhaustion on top of its own cost.
18. Questions to two named people could be merged (audit 10).

## Test results

These are the v1.0.323 results. The later run is under Follow-up.

**49 touched suites, all green: 4,983 assertions, none failed.** The final code was in place for this run. Eight of them print their totals in a form the runner does not add up, so their checks are not in that figure. **The full suite is Zach's gate.** Of my two parallel runs of every suite, the first had 3 red files, since fixed; the second (362 files, 33,798 assertions, all green) came before the last small change, to how a line's delivery is described.

| Suite | Assertions | Suite | Assertions |
|---|---|---|---|
| roleplaying (new) | 122 | campaign-secrets | 177 |
| protected-turn | 154 | two-requests | 80 |
| self-knowledge | 122 | knowledge-scoping | 47 |
| loot-dealings | 146 | loot-found | 117 |
| campaign-builder-skeleton | 555 | campaign-builder-templates | 524 |
| campaign-builder-validators | 431 | campaign-fill | 204 |
| campaign-rolling | 164 | campaign-play-slice | 162 |
| campaign-seed-ingestion | 146 | campaign-import | 125 |
| campaign-act | 38 | campaign-start-flow | 38 |
| s1-campaign-gate | 52 | integration | 499 |
| weather | 270 | gameplay-loop | 109 |
| gameplay-loop-client | 21 | session-end-world-tick | 39 |
| economy-basis | 69 | sc6-4b-merchant-schemas | 47 |
| fact-intake-build | 69 | chronicle-rollup | 51 |
| prompt-diet | 98 | prompt-cleanup | 38 |
| dming-guidance | 46 | npc-prompt-handoff | 38 |
| faction-standing-prompt-snapshot | 38 | companion-loyalty-prompt | 33 |
| companion-mood-decay | 45 | migration-049, 050 | 19, 5 |
| migration-atomicity | 14 | migration-schema-contract | 24 |
| sql-columns | 4 | throwaway-db | 3 |

Green, not in the total: marker-strip, companion-activities, companion-engine, companion-sheet, companion-skill-checks, consequence, dm-prompt-builder, fact-intake.

`session-end-world-tick` had begun to fail now and then because weather is now rolled for each day. Its witness was made fixed. The client builds.

## Live scenes

For v1.0.323: 18 scenes, 94 logged calls, all on the main voice (`kimi-k3.1-pro`), $1.60. **With the follow-up: 26 scenes, 131 calls, $2.36 of the $3 cap.** The script plays the player and types dice chosen to land where the scene needs them.

| Scene | What happened |
|---|---|
| Strong argument, Charisma 8 | "Let me keep half" got a flat no. With the rusted hasp pointed out, a mend, a watch and thirty gold as surety, the number went 15 to 10, on Tessa's own words. Rolled, won by 1. |
| Clumsy line, Charisma 18 | "Could it be, like... more? Forty?" stayed at the bare number. Won: "The words may arrive crookedly, but they land with surprising weight." The job's pay on record went 25 to 40. |
| Impossible ask | "Sign the whole brewery over to me." No roll. "No. The brewery belongs to Glowkindle." |
| Airtight ask | No roll. She hands over the key. |
| Minor failure | Missed by 3. "Thirty for the rats, and you mend this door properly." Asked again unchanged: "No... Take it or leave it." |
| Major failure | A threat missed by 8. Bram draws a knife; his regard drops a step, on record. |
| Near miss | Missed by 1. She wants the spoiled timber hauled away as well. Agreed: 35 on record, no second roll. |
| Round the table | Three companions, three opinions. Nothing said for Tessa. |
| Insight | Liar, narrow: his thumb stops on the bottle at the word *family*. Liar, strong: "grief held down hard—and a fierce need to keep that door shut." Honest, high: "she seems entirely sincere." Low: the same sentence for both. |
| Trust key | Asked cold: nothing, and no roll. Tessa carries in every barrel; the DM records it. Asked again: a roll, then Corin tells. |
| Unearned secret | Refused, no roll. A search of the brewhouse finds a sealed paper in his coat, the second trace. |
| What talk leaves | The duck-and-bishop joke left nothing. The plan, the broken bell, the distrust of Corin and Bram's word were kept, the quiet ones only with Bram. Two days on, Bram remembers that night's thunderstorm, as the calendar has it, and says the plan back. The meeting opens on it. |

Some early scenes proved nothing, because the DM rightly answered without dice. They were rewritten and replayed.

**Secret-leak check: no leak.** I searched every prompt sent in all 18 scenes for the secret. None held it while it was locked. The two that held it came after it had come out in play. No reply held a difficulty number or engine wording. The suite checks the same on every changed surface. Leaks found and closed are items 1 and 2 of the deeper pass.

## Cost and usage

Live scenes $2.36 in all. This session's own cost, and what remains of the $30 a month, cannot be measured from here.

## Not done, and known edges

- **Pronouns that could mean two people: open, not pressed.** Behavior is as in audit 9.
- **Places and misspellings: open, not pressed.**
- **The bare number wanders.** The same clumsy ask was 15 in one run and 18 in another. The DM sets it; nothing holds it steady.
- **Pressure and time keys, and failed Deception, were not played live.** The suite covers them.
- **Difficulty numbers for downtime and party-base projects still show** (`client/src/components/Downtime.jsx:659`, `client/src/components/PartyBasePage.jsx:1330` and `1359`). Both are after the MVP and are not talk, so I left them.
- **Which checks the story waits on is the DM's judgment.** The engine confirms only that the main job is open. If the DM wrongly says "no", that near miss is an ordinary failure.
- **The camp-and-town search button is not covered** by the needed-check rule. It can be tried again each day.
- **Factions losing standing, coin handed back, and a needed check made by a companion were not played live.** The suite covers them.
- **Older campaigns** get a key for each secret, worked out from its own row, but no second trace.
- **A safety hook crashed once.** `protect-files.mjs` reads a `[` in a `sed` command as a file wildcard and fails (`globRegex`, line 36), refusing the command. Nothing protected was involved: the command would have edited a throwaway script of mine. I did not change the hook; I dropped that step. The bare-test hook also refuses any database path held in a variable, so I wrote paths out in full. The first is worth a small fix.

## Decisions made inside the brief's latitude

Each is a default awaiting Zach. Unless noted, reversing one is a changed constant or a few lines.

1. An argument moves the number by at most 10 and never below 5. Above 30 there is no roll.
2. Closed doors last until the next day; suspicion lasts two days.
3. A bad failure drops regard one named step. A called bluff costs 5 regard; being caught lying costs 20 trust.
4. Up to two companions speak after each exchange.
5. Insight is rolled against 10 plus the person's Deception, for honest and lying alike. The same person can be read on the same subject once a day.
6. Keys needed, minor then significant: trust 1, 2; pressure 1, 1; time 2, 3. A turned key takes 5 off the number, and 2 more for each thing beyond what was needed.
7. Haggling: once a day with each merchant until used. A near miss is 5% off when buying two or more things.
8. An advance can be any part of a job's pay, never more than the pay. Reversing this also means dropping a column.
9. The DM is given up to eight remembered lines of talk, and the last ten days of weather.
10. "Presence" starts at Charisma 14.
11. A success at a cost takes one hour when the DM records no other price.
12. The sizes of the losses for a job paid ahead and never done: one named step and 20 trust, 10 standing (15 for a leader), 5 regard in the town.
13. Those losses apply only when coin was handed over early. A job dropped with nothing paid costs what it did before.
14. There is no special way to make it up afterward. Regard can be earned back in play as usual.

## Section G: proposals for Zach

These are proposals, not rulings. What was built is a first **attempt** in each case, and can be changed.

1. **Judging the argument.** *Built:* the DM gives both numbers and copies the player's words; the engine checks the words are real and holds the bounds. *Examples:* Charisma 8 with a real offer, 15 down to 10. Charisma 18 with "um, it's right", stays at 15. *Considered:* a table of bonuses (it becomes the rule), or a second AI judge (slower, costs more, no steadier). *Recommend:* keep, and watch how often the number moves.
2. **Choosing the failure.** *Built:* the skill and the size of the miss pick the kind; the person's nature picks how it looks (a soldier draws, a clerk screams). *Reopened by:* new terms, proof, a hold over them, or another day. *Recommend:* keep.
3. **Near-miss cost.** *Built:* somebody friendly says yes with a string attached; anybody else makes a counter-offer. The DM may correct a number it set too high once a session, with a reason, and it is logged. *Recommend:* if that fires more than about one session in five, the numbers are being set wrongly.
4. **Turn order.** *Built:* the person addressed, then the two longest silent, each named as they speak. *Considered:* everybody every time (a queue of speeches), or a die (arbitrary). *Recommend:* keep two.
5. **Insight wording.** *Built:* one fixed line for a low roll; tells written by the DM to fit the person. *Considered:* a contested roll (a swing in the result hints at a lie). *Recommend:* passive Deception.
6. **Keys and backup clues.** *Built:* dealt with the campaign; seven times in ten the key usual for that sort of person. *Trust:* Corin, after the barrels. *Pressure:* a frightened merchant, once safety is offered and believed. *Time:* a guide who opens after evenings of company. Both traces are placed before play starts. *Recommend:* keep.
7. **Keeping talk.** *Built:* the reader that already notes what was heard also names promises, plans, secrets, pasts and opinions, one line each, with who heard. Everything else is dropped. *Considered:* a second reader (double the cost). *Recommend:* keep.
8. **Weather.** *Built:* one row for each day, read back by date. *Recommend:* nothing more.

## Needs Zach's decision

Nothing blocks this job. The two questions asked here were answered on 2026-12-28 and are built (see Follow-up). The defaults above still await Zach.

## How to verify

Gate: `npm test`. Then at :5173, in a campaign with a chapter record:

1. Ask somebody for something hard with no reason, then again with a real offer. The second should be easier to win. No number is ever shown to beat.
2. Fail, then ask the same again word for word. You should get no second roll.
3. Miss by one or two. They should name a condition.
4. Say "I watch Bram closely. Are they being straight with me?" You should be asked for Insight. Roll low on two people: the sentence should be the same.
5. Press a stranger about what they avoid. No roll. Do them a real favor, ask again: a roll.
6. With two companions along, say something to the table. Both should speak, and nobody should speak for you.
7. Make a plan and tell a joke, end the session, and open the next. The meeting should know the plan and not the joke.
8. Haggle with a merchant and buy something. The price should match what was agreed.
9. Talk somebody into paying part of a job early, then never do it. When the chapter ends, they and their town should be cooler, and say why.
10. Miss by one or two on the only way forward in the main job. It should work, and cost you something you can see. The same miss on an ordinary check should simply fail.

## Files changed

### v1.0.324 (`0d53f5f`): 21 files, no migration

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `client/package-lock.json` | edited | 57499 | `316c45c967ea05e1234ed104e3e15400d0dd878c6a590f4dc4ee38a299a861ca` |
| `client/package.json` | edited | 427 | `01a8d76398cca1cfc7dec1568131060d0e817b9360f79e1154798b66007f520c` |
| `docs/pm/architecture/loop-and-rewards.md` | edited | 9865 | `51d2369e4b8b86384e6f91b9c45a7a09c18b20c951112b80bef756841291b388` |
| `docs/pm/architecture/turn-and-session.md` | edited | 27708 | `91a38153c5eea5013eedc3f7bfacff3e0de37648e23425c91136a4391b0ec331` |
| `package-lock.json` | edited | 124787 | `045be5ba095568e99ce209dcf9b0a3d97764702f5d804f8beb0dd745f6139a44` |
| `package.json` | edited | 1912 | `4f7c1d5110b31e72e193d702f7d3c6b43cd2cfea6a8bc7861be7bc96410eefa3` |
| `server/routes/dmSession.js` | edited | 358241 | `e6c8a6f8179895af1e84ae16f6265e25a95840c1f3982ae483344c130ce06ad0` |
| `server/services/campaignChapterService.js` | edited | 53017 | `7aea1ccb28bce5aebe8b1ab3dc968898d4251ca56d44b1c685ceb19c1b0a81ff` |
| `server/services/campaignLedgerService.js` | edited | 33142 | `2f8dd1365234269dea0d06234b75165ade6c9bd596e9e0a88702d3eaf0b35cc9` |
| `server/services/campaignRevealService.js` | edited | 23735 | `c7c7c8f6f11d01a65114b9097765a0036a29fd65de845719b15e4635a117f859` |
| `server/services/dmPromptBuilder.js` | edited | 234380 | `6f6edb0962b2c590f43922b1073152894b329ae425d1be420e025f22d6daf73f` |
| `server/services/keptPayService.js` | new | 5177 | `9debb76bd3befbdaca44c968e181e7064844e1a1b2816d46a355526cd2e992f6` |
| `server/services/lifeHouseRules.js` | edited | 22949 | `eefea3d19115304374b25223f355900fb1ac66a13219245698685af41a5f05eb` |
| `server/services/lootPartyService.js` | edited | 17055 | `0b02094aa9d31b187b7e5174948a97224c62be145a3c39b1c9fffdd1110f792b` |
| `server/services/markerSchemas.js` | edited | 90111 | `77c9af78f4f295742e844d28709b034e41d47e75ea97dcda82e1c3ebc1654cf4` |
| `server/services/neededCheckService.js` | new | 4523 | `9895cebad725b00a8a4e091082f5100d3dd5923d6252e3d04b97c1b1937334fa` |
| `server/services/playLoopService.js` | edited | 2862 | `ecf260f2a3270ce7ba01ea595c86cc6cd756adb36ad6c6f5c6b0e520b8175555` |
| `server/services/rollRequestService.js` | edited | 100296 | `eaa2dece5d268240635fe146390b95531eb2b67c0b90588ade24a4e65cd733c9` |
| `server/services/socialCheckService.js` | edited | 36486 | `726cbad67096a7ab89e3ac38b4e46404e04edae546cf937348e513034851a9e2` |
| `tests/helpers/liveTalk.js` | edited | 21141 | `30e01d5e66843ad31acace6716a22427d94d47b9092d1b2bc07ba68c3a503655` |
| `tests/roleplaying.test.js` | edited (2 checks added in the commit after) | 55708 | `d57ec908260943f96d385b5c3e0f874c904843bcdcdb543eb254169fb63ec31c` |

### v1.0.323 (`5e0d06c`): 55 files

Sizes and hashes are as of that commit. Migration 148 adds four tables (`social_attempts`, `person_bonds`, `conversation_log`, `weather_days`), four columns on `campaign_secrets` and one on `chapter_quests`; it changes no existing row. `DnD Meta Game UI.html`, untracked in the repo, is not mine and was left alone.

| File | | Bytes | SHA-256 |
|---|---|---|---|
| `client/package-lock.json` | edited | 57499 | `be00be2b086cd896cea537afbdd531389d6ddde3a25a7a08002ebd93ec9e964b` |
| `client/package.json` | edited | 427 | `53cad5faf5d055a27699251b44c9223cdf4243c4a81ecacb4c3e08c8cdc0a473` |
| `client/src/components/DMSession.jsx` | edited | 109291 | `574d795403a8cc33aa4e7819c5a4048baf5c23af74e8ed662252f0255ce4a664` |
| `client/src/hooks/useMerchantShop.js` | edited | 3260 | `c9c313b4d029f713cb4a1099158ce1fc3b36a0ccd8417f2c2f0c4caa42a4462f` |
| `docs/pm/architecture/campaigns.md` | edited | 26270 | `cd02d0d1e89989ac5c357739d73850d808e244a4972ec1657f241e104579e67a` |
| `docs/pm/architecture/loop-and-rewards.md` | edited | 9305 | `40049917bf6fe9954af4f09cf2bd8bb6bde80bc1ecf2613c9ef8a638a7da78bc` |
| `docs/pm/architecture/turn-and-session.md` | edited | 26928 | `a5813ecbec6a623920824c8e897f20c710862c449bc877a8da8ab034ffb02b50` |
| `docs/pm/roleplaying-systems-review/BRIEF.md` | new | 46287 | `bde6d7ed1fc4f28ac0fa686df2ff597520d5390fb6b80b896c779cc4802cbc2b` |
| `package-lock.json` | edited | 124787 | `58af8c6f091d795e730bc3fd49921fa67d7cd3f0efeb69fc59dbd98580a01ef4` |
| `package.json` | edited | 1912 | `89ea37e5cb3a549dd0ffe2b1d40b54a26336dc782ef9709211df1e8eb5544a32` |
| `server/migrations/148_roleplaying.js` | new | 4503 | `60da5cef703ec0ed35c066d2cace00dfc74e9a795448135e49793bac224a0523` |
| `server/routes/dmSession.js` | edited | 357261 | `ee9dce8973d1dd7747d095c1ab16f1ad583ebcfb13e6beddd8f02fe9f371bc7a` |
| `server/routes/merchant.js` | edited | 12332 | `c9169a646a0e480a9ca00e9369b59e5a247229fd2e5df4574c6a446a20d29291` |
| `server/services/bargainingService.js` | edited | 4639 | `8ec29909629a315bde9cd6a1bf0d594f09192aff044dcd2117fa8da74b279e4c` |
| `server/services/campaignBuildService.js` | edited | 36362 | `fcd197a949cbe2257c95ba984ef5cc01af1c030e9274c49dbd722a7ddbd8e028` |
| `server/services/campaignBuilder/masks.js` | edited | 6998 | `1eacbee11eca64f199d1c65236747c880ab470f948668a89ba232deb113e9d2b` |
| `server/services/campaignBuilder/requests.js` | edited | 15518 | `f596d841ca37b7116d96099aad73fad94227f8ace42378a0115ed337f9018410` |
| `server/services/campaignBuilder/secretKeys.js` | new | 2237 | `0203ef3e4bad2d860b0c4851b8d5cc21735348a3fd30162df88d3dc5e848ddac` |
| `server/services/campaignKnowledgeService.js` | edited | 45580 | `f3b5bb4e761e21c787703f439c46e51ef844e397e36950397502a8c219e2fdc2` |
| `server/services/campaignLedgerService.js` | edited | 32915 | `847b83744a4d6b46dbf92b1db62072e30f42bfe7cffc10f7fe7bb132b7cd84c6` |
| `server/services/campaignRevealService.js` | edited | 23555 | `cd956288fb372bb364a658af22ed12271182908263c33dcea1a4a125a7810ccd` |
| `server/services/campaignService.js` | edited | 8592 | `752a8648803bf9d0a096f8d107a925749191b7fefa0ad68397cd1c849cf7da6d` |
| `server/services/companionFloorService.js` | new | 5170 | `303c3f2fc78860ce3daadd1f59fcb022f2b2947f69508fcb68f4f67d76c8d7fb` |
| `server/services/consequenceService.js` | edited | 42453 | `3a9b7e2b8e93c3eb2fda510ab129b1e89782eec07704ccf052515cb0ceddb8d7` |
| `server/services/conversationLogService.js` | new | 11308 | `7a0071d742370586726e5f9159bfef45b69abad879f7c82b40cbee3b791c66ba` |
| `server/services/dmPromptBuilder.js` | edited | 233776 | `92697e762dc2a2b9b2145b0b18a17de33d51a67a7c4c8ece49d1ca701d99494f` |
| `server/services/dmSessionService.js` | edited | 31843 | `ffa4b19759a321be2688ead75bf5f374206a03480be66de045a087453ebb044c` |
| `server/services/factIntakeService.js` | edited | 44657 | `db306be9b8066c000dcf2b453ddb9fb10360ef4d2f33816467cc57c0b10a6edd` |
| `server/services/haggleRecordService.js` | new | 5074 | `6b405e26036a1894ae714c08f085b8a6a4a910b3f30e409026f834b14d574b53` |
| `server/services/lifeHouseRules.js` | edited | 22539 | `4b61387caaf20d2c69ee3bef8f09339e3fa23c09a057fd0d3f525d1f70a71dc2` |
| `server/services/liveStateService.js` | edited | 10124 | `df0d0d3cfd04ce77ea9afa5c02a1045a2b79f49e18acbfdbc3d1edc160feb1b7` |
| `server/services/lootPartyService.js` | edited | 16000 | `549ce8fa8a580df49564eab905c21e3a7d74ce4de1aec7e88a54c05e853df189` |
| `server/services/markerSchemas.js` | edited | 89967 | `600e969dbf0734d69ac932c80ec70beb433d6f48078865b5196f40b204522ac9` |
| `server/services/playLoopService.js` | edited | 2709 | `5ae3d62ea4030738399c48ed2d0040cc15550ab7604aa849532e6878c3e9cd8f` |
| `server/services/playerVoiceGuard.js` | new | 5006 | `0bfbaf295c0a14fc7e9a96f287c598c335fd7461300762a2e60b6c00ce1b289e` |
| `server/services/protectedTurnService.js` | edited | 66414 | `e5b4c2ea21f5271d87bd9a63a8dab3b73bbb32e51a37c606bd24b5244c2a83e2` |
| `server/services/rollRequestService.js` | edited | 98838 | `affb6044208e40ad4ff8deb119ddbeb0defd1d8c2b18524aae90953cd5ec3b8a` |
| `server/services/scheduleService.js` | edited | 12981 | `9dc699c458cc70954b589abeb029d32eac18657ad8609837781d86ebeaddb83e` |
| `server/services/secretKeyService.js` | new | 4798 | `8992904e0d0cbf3f38085a79db29102c4a9e853af9677cd984cb5b2408a9d17a` |
| `server/services/sessionDeletionService.js` | edited | 2270 | `adeadfe14d6e6c5e276772f6e8e972890bb93c68f2c2672e1a424462e1aaf847` |
| `server/services/socialCheckService.js` | new | 36292 | `544cefc2c2d51527e8fc9c9c719796f7d7eacdd5e9d5d44844dc4af705cc5e74` |
| `server/services/storyChronicleService.js` | edited | 40983 | `70bdf7b72cfe6fe76fe09c1d46af2e5c66df32b31bd0aee206a146da70acb9af` |
| `server/services/tableTalkService.js` | edited | 32051 | `83a94a6a3a068395539cb0af3d009778ba179e09a86ae15cf7c9c8ea3f423ef4` |
| `server/services/tellFindsService.js` | edited | 10223 | `688189edf0df86b6f7fe06b40544b395359a5ba7aa401b9529df8e785b64a509` |
| `server/services/weatherService.js` | edited | 25941 | `f5f5c4ef8a84f2e2eb8015bb8d143c427541ff369ef4612c4779a89657add308` |
| `tests/campaign-builder-skeleton.test.js` | edited | 24091 | `63919b7a6f6c9892ffbb00aee144b8f6728fa3c1bfd972025e55afff3bfde56d` |
| `tests/campaign-rolling.test.js` | edited | 59344 | `89643a12882d3142d5e34b6146d59b01719556ba02771d02683d6901f6009cf3` |
| `tests/campaign-secrets.test.js` | edited | 55960 | `1f85002ed0eb03c404941a0376879256b384516d72c7b4e421fcbcfaa451996c` |
| `tests/economy-basis.test.js` | edited | 24796 | `95331d0a3bcfb9c7cef8519286467c45faa9b7318748928ee64d7c86f48bd159` |
| `tests/helpers/liveTalk.js` | new | 18334 | `5b0316f1672f4164b0adb812cf133b775f8da5c3e0bd5c3e58223823a6f00cda` |
| `tests/integration.test.js` | edited | 155364 | `c23b5e7e112e5b6f9a8f3fa2699a23c6b7fb929f5eec1c63c064a13fb5c3780d` |
| `tests/loot-dealings.test.js` | edited | 44817 | `063e950489ace66dbe32b66959ef8ffb3f1160422f8a5c01dc16439adc677629` |
| `tests/marker-strip.test.js` | edited | 11913 | `5d6f92f3e474c5f06705d560252793ca1249c198c9a6bca7ebcf83a2c4324372` |
| `tests/roleplaying.test.js` | new | 44529 | `9e8d8d8b1fb7663e00537a3c9691845b9790b919ff22e7aca801e859d221e1a2` |
| `tests/session-end-world-tick.test.js` | edited | 17371 | `fb5cea0fd99bff5ad4691615c23d3544174f933ea66b0d5c17db954961b308c8` |

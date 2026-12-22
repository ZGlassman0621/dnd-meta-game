# Build report: dm-worldbuilding (2026-12-22, v1.0.288)

Builder: Claude Code (Opus 5.6). Brief: `docs/pm/dm-worldbuilding/BRIEF.md`. Findings that led here: `docs/pm/reports/dm-worldbuilding-REPORT.md`.

## Understanding

**The project.** A solo D&D 2024 game. One person plays one hero; an AI plays the Dungeon Master (DM), the townsfolk, the companions and the monsters. The engine keeps the rules, dice, items and record; the AI tells the story.

**The job.** Until now the DM was told to use only the places and people already written down, and anything it made up anyway was forgotten. Now the DM may bring in a place or a person. The engine checks it, limits it and writes it down, and from then on it is real. The DM decides that a place exists; the engine decides what it can offer. Generous at levels 1 to 3, a sharp change at 4. Nothing jarring. The DM is never asked to add anything.

**Brief against the live build.** Nothing contradicted. The brief's header names the findings report as the place to report; the job message named this file, so this file was used and the findings report is untouched.

## Verdict

**BUILT + GREEN on the suites run.** The full gate was not run; Zach runs it. No live AI model was called, so **whether the DM adds things on its own, and how well, is not known yet.** That needs play.

## Files changed

22 files, listed with size, new or edited, and SHA-256 at the end, plus this report. Database change: **migration 137** (what a place is and offers, and a log of every addition).

## What was built

**A place or a person the DM brings in is real from that moment.** The demonstration, run through the real turn code with scripted DM replies:

1. The hero asks what lies down the road. The DM says "Millbrook". It is on record at once, and "Go to Millbrook" appears on the page.
2. The hero walks there and meets Mother Hesna, the shrine keeper. She is on record, living at Millbrook, before the session ends. A promise to her is taken like any other.
3. Next session: the same town, the same woman. When the scripted DM calls Millbrook a great walled city and Hesna an archmage, the record does not change.
4. Next chapter: both are still there. The chapter builder is told what play has added.

**The brewery's town.** The adventure mentions "a small town a mile or two" away. It is now on record from the start, without a name. The first time the DM names or describes it, that settles it. Its size and what it offers were decided when the campaign was built.

**What the player sees.** When an addition is fine, nothing but the story. When one is refused because it would be jarring or untrue, a short line such as "⚙ There is no such place as Temple of Lathander", so the page and the record never disagree. The DM is told why.

**What is refused or cut**

- Zach's two examples are refused: a major temple in a small village, and a famous alchemist at a roadside inn. A herb woman, a small shrine and a shrine keeper pass.
- "I go to the temple" creates no temple, however often it is said.
- A new main villain, a person who is dead on record, and a place that was destroyed are refused.
- Treasure, magic, services, secrets and jobs are cut out of a description. The rest of it stands.

**The forbidding rules.** "Use only these people, places and quests" is gone from the chapter notes. Scene integrity now separates contradicting the record (never) from adding where it is silent (the DM's work). It no longer clashes with the list of names offered for new people. Strangers still may not turn up to solve the problem.

**After a death.** Companions may head for a place the story mentioned, or one the DM adds in that scene. The "invent no healer, temple or hope" line is gone. Whether anybody there can raise the dead is the engine's roll. If nobody can, the hero stays dead. A priest may still refuse.

**Provenance.** Every proposal, kept or refused, is logged with the session, day, level, scene, the player's words, and whether it came at need or in passing.

## The numbers

All are starting proposals. **To change any of them: edit one line in `server/services/campaignBuilder/worldRules.js`** (minutes of work). A changed number affects new places only; a place already rolled keeps what it has.

**Distance and need**

| | Levels 1–3 | Level 4+ |
|---|---|---|
| Chance a new place is near (within a day) | 80% | 25% |
| Near means | 1–8 hours | 5–12 hours |
| Far means | 2–3 days | 2–7 days |
| Something new may be found at the moment of need | always | 40% |
| Offers of a place found at need | normal | every chance halved |

A new city is never closer than 4 days, and never turns up at need. Something on the road nearby is 6 hours off at most. The brewery's town is 1 hour.

**What a place has** (levels 1–3 / level 4+, in percent)

| | Inn | Healer | Shop | Can raise the dead |
|---|---|---|---|---|
| Hamlet | 25 / 10 | 30 / 10 | 10 / 5 | 0 / 0 |
| Village | 75 / 50 | 60 / 25 | 50 / 30 | 0 / 0 |
| Small town | 100 / 80 | 100 / 60 | 100 / 80 | 35 / 5 |
| Town | 100 / 95 | 100 / 80 | 100 / 95 | 50 / 15 |
| City | 100 / 100 | 100 / 100 | 100 / 100 | 95 / 80 |
| Temple standing alone | – | 90 / 60 | – | 25 / 5 |
| Shrine | – | 40 / 15 | – | 0 / 0 |

**Price of raising the dead.** The chance that such help is paid in favors or debts more than gold is 60% at levels 1–3 and 10% at 4+. Where it is, a priest asks at most 10% of the usual gold (200 GP instead of 2,000 for Raise Dead), and lends the 500 GP diamond as a debt if the party cannot pay. Elsewhere the slower-revival prices stand. *(The 10% is `FAVOR_SHARE` in `slowRevivalService.js`.)*

**What the DM is shown.** Up to 8 added places in full, nearest first, and up to 20 more by name. The chapter builder gets up to 16 lines about additions.

## The jarring test: engine or DM?

The test is Zach's: if this had always been here, would we have heard of it already?

| Held by the engine | Left to the DM |
|---|---|
| Size limits: the largest temple, shop or inn, and the most famous person, each size of place can hold | Whether something fits the mood, the region and the year (Forgotten Realms names included) |
| What defines a place settles when it is first described; after that, only ordinary additions | Whether an ordinary thing still feels too convenient |
| Rare crafts (alchemist, wizard, sage) do not appear in anything smaller than a small town just when needed | Whether two additions sit oddly together |
| Only the player said it: refused | |

**Weak spot:** the engine recognizes grandness, treasure, services and player claims by lists of words. Unusual wording can slip past, and now and then an innocent sentence will be cut. The log shows both.

## Test results

60 suites, 5,572 checks passed, 0 failed. `vite build` is clean. Lint reports 3 errors in the files touched, all in lines this job did not change.

| Suite | Passed | Failed |
|---|---|---|
| audit-fixes-client.test.js | 65 | 0 |
| audit-fixes-server.test.js | 70 | 0 |
| campaign-act.test.js | 38 | 0 |
| campaign-builder-skeleton.test.js | 547 | 0 |
| campaign-builder-templates.test.js | 524 | 0 |
| campaign-builder-validators.test.js | 431 | 0 |
| campaign-fill.test.js | 204 | 0 |
| campaign-import.test.js | 125 | 0 |
| campaign-play-slice.test.js | 161 | 0 |
| campaign-rolling.test.js | 164 | 0 |
| campaign-secrets.test.js | 167 | 0 |
| campaign-seed-ingestion.test.js | 146 | 0 |
| campaign-start-flow.test.js | 38 | 0 |
| companion-skill-checks.test.js | 72 | 0 |
| consequence.test.js | 123 | 0 |
| creator-test-notes-20-snake-case-skills.test.js | 27 | 0 |
| defeat-outcomes.test.js | 183 | 0 |
| dm-prompt-builder.test.js | 66 | 0 |
| dm-worldbuilding.test.js | 50 | 0 |
| fact-intake-build.test.js | 69 | 0 |
| feat-addition-14.test.js | 142 | 0 |
| fiction-marker-reconciliation.test.js | 9 | 0 |
| h1-teach-the-markers.test.js | 123 | 0 |
| in-session-memory.test.js | 26 | 0 |
| item-3b-turn-ledger.test.js | 56 | 0 |
| kill-loot.test.js | 4 | 0 |
| kimi-voice.test.js | 85 | 0 |
| knowledge-scoping.test.js | 47 | 0 |
| life-fact-changes.test.js | 98 | 0 |
| light-and-components.test.js | 72 | 0 |
| marker-correction-retry.test.js | 25 | 0 |
| marker-detection.test.js | 58 | 0 |
| marker-pipeline.test.js | 44 | 0 |
| marker-schemas.test.js | 49 | 0 |
| marker-strip.test.js | 63 | 0 |
| moral-diversity.test.js | 59 | 0 |
| npc-absence-cluster.test.js | 50 | 0 |
| npc-aging.test.js | 31 | 0 |
| npc-bank-wiring.test.js | 74 | 0 |
| npc-banks.test.js | 17 | 0 |
| npc-complexity.test.js | 66 | 0 |
| npc-disposition-trust.test.js | 48 | 0 |
| npc-lifecycle.test.js | 31 | 0 |
| npc-mail.test.js | 27 | 0 |
| npc-prompt-handoff.test.js | 38 | 0 |
| npc-relationships.test.js | 38 | 0 |
| open-turn-news.test.js | 46 | 0 |
| per-knower-replacement.test.js | 71 | 0 |
| prelude-marker-schemas.test.js | 74 | 0 |
| protected-turn.test.js | 154 | 0 |
| reactions-turn-e2e.test.js | 22 | 0 |
| recall-in-play.test.js | 55 | 0 |
| return-loop.test.js | 112 | 0 |
| s1-campaign-gate.test.js | 52 | 0 |
| self-knowledge.test.js | 122 | 0 |
| slower-revival.test.js | 79 | 0 |
| test-cleanup.test.js | 30 | 0 |
| turn-e2e.test.js | 51 | 0 |
| turn-write-ordering.test.js | 7 | 0 |
| xanathar-names.test.js | 47 | 0 |

**Crashes, stated plainly.** In the last run of all 60, three files (`campaign-act`, `knowledge-scoping`, `open-turn-news`) stopped with the known Windows database crash (`0xC0000005`). No check in them had failed. Each passed complete when run again; the counts above are from that. Other files hit the same crash in earlier runs and passed later.

Four existing suites were updated because the facts they check changed: the brewery has seven places instead of six, there are two new DM markers, there is one new builder module, and the no-help test now sets the town to raise nobody.

## Cost and usage

No paid model calls. $0. No subagents.

## Not done / still open

- **Live DM behavior is unverified**, as the brief ordered. Nobody has clicked through this in a browser with a live DM; the page test used the real chapter panel with a scripted server.
- **Campaigns that already exist do not get the brewery's town.** It is put in when a campaign is built. The DM can still add places to them.
- **Travel time.** The "Go to" button takes the road's hours. When the DM narrates the journey itself, time moves only if the DM marks it, as before.
- **Shops.** A place the engine says has no shop is described that way, but the shop screen itself does not check it.
- Only the brewery lists its mentioned places. Other adventures, and text the chapter builder writes, do not yet.
- Small jobs from new people: not in this job, by the brief.

## Decisions made (for veto)

Each can be reversed in under an hour unless noted.

1. **The first town the DM names, if a small town or a town, is taken to be the one the adventure mentioned.** Otherwise the brewery would have two. It keeps its recorded size. So at the brewery, a DM who meant a second town gets the first one named instead.
2. **The player is told when something is refused**, in one ⚙ line. The other way is to tell only the DM, and the player would have read about a place that is not there.
3. **"Found when needed" at 4+ is rolled before anybody asks**, once per day until used, so asking again the same day does not help.
4. **Temples and towns the adventure itself built keep the slower-revival rule** (their type decides). Only added and mentioned places use the new rolls.
5. **A temple inside a town adds no second chance to raise the dead.** The town's own roll speaks for everybody in it.
6. **Additions made for a refused idea are not saved for later.** The DM may propose it again under better conditions.
7. **Going by button takes the road's hours**, and days on the road move the chapter's situation clock like any other days.
8. **Additions carry into every later chapter**, shown in full only when near. Undoing this later would lose places players know.

## Needs Zach's decision

None blocks play. Two to watch while playing:

1. **Is a 35% chance that the brewery's town can raise the dead right?** It is rolled once per campaign. About two heroes in three who die there still have nobody in that town to turn to.
2. **Does the DM add anything unasked?** Zach wanted to see. The log answers it.

## Verification evidence

- Code commit `ebedb142a70dddda52d4671a955352c6d759708b` on `phase-4-hybrid-combat`; this report is the commit after it. PC repo: `D:\DnD Meta Game\dnd-meta-game`.
- New suite: `npm test dm-worldbuilding` (50 checks, 9 groups; the acceptance criteria are groups 1 to 5 and 7).
- `package-lock.json` had uncommitted changes before this job. They were left alone and are not in the commit.

**Steps at http://localhost:5173** (restart the server first, so the database updates)

1. Make a new character and start a new campaign with *A Most Potent Brew*. An existing campaign will not have the town.
2. In play, ask somebody what lies nearby, or whether there is a town. If the DM names one, open Quests: a "Go to" button with that name should be there.
3. Go there and talk to somebody. End the session, start another, and go back. The town and the person should be the same.
4. Type "I walk into the great temple" where no temple has been mentioned. If the DM writes one in, a ⚙ line should say there is no such place.
5. The DM may add nothing at all. That is allowed, and worth noting down.

**Files** (size in bytes and SHA-256 as committed)

| File | | Size | SHA-256 |
|---|---|---|---|
| CLAUDE.md | edited | 67686 | `c21300b392f087fa4db255bff502959307c1ab8e0e81614cf983fd93f92c9d95` |
| client/package.json | edited | 427 | `3149aa3c57cfd543cfe1af8c975b83d08603976d234141524eeed135c75112f6` |
| docs/pm/dm-worldbuilding/BRIEF.md | new | 6216 | `1f9e130363ad242079079c6e2a57bec48b6f93f3552ee6c3b457857cc388031c` |
| package.json | edited | 1912 | `3e3319b2d1747ec91a45a5a0ff721d7c29936e50bd924c109b5de361eb96a765` |
| server/data/campaignOutlines/brewery.js | edited | 6416 | `18490a75bb328eb853d37c5235544082f0b41042a065297a74bf5ba62bb61471` |
| server/migrations/137_world_additions.js | new | 3336 | `cf611ce097b3398af21a4c108d50e1e08b2b0d5a86b2bf8776414cc3ca998ce2` |
| server/routes/dmSession.js | edited | 300762 | `384fd0a8730a43388b97308a1de60300a3d32d82bcb9edd99babcb4e14e17633` |
| server/services/campaignBuildService.js | edited | 36220 | `31d0c9b7f42c632390431d5586b7eb7d7eeb42180fe3b489a01799010624bb20` |
| server/services/campaignBuilder/worldRules.js | new | 17042 | `1ce1a63e53a069250bafffca5cc2912c578e75361895240d3cfca19e1b5e88ba` |
| server/services/campaignChapterService.js | edited | 46720 | `e35f8882d9ac0114993403d0ffd53cf474fd2f6fed0d50225a5fcb391e74ff39` |
| server/services/campaignRollingService.js | edited | 17631 | `04991aa2cf05fa5fb5cf534be6fc238f75b93ea2e3901d7be3e40ff10f35ee2a` |
| server/services/campaignService.js | edited | 8392 | `dae7425757ae2f143a5c082918baa876290bea3ef9633c9bdfafbeed008cabf4` |
| server/services/dmPromptBuilder.js | edited | 208505 | `61ad6d6f8061dec37ffa2cc04744d304f7038d83984caed490c123cbf0201cf6` |
| server/services/dmSessionService.js | edited | 34037 | `4789aede54fcaa5350a7bc3d8fe6069c5c0d7e0c9ccf58540e06ccdc34c0bdcc` |
| server/services/markerSchemas.js | edited | 72291 | `f82b3b2d62b459a88119a5e51d191a94d495554e6550bfae35c07177b4bca2bc` |
| server/services/slowRevivalService.js | edited | 37618 | `6d1d864c604689241c5541ce5c4fcf08478840f6b086e9ef0cb0112fefe4d255` |
| server/services/worldAdditionService.js | new | 30776 | `e7a5a729d69755e212b5bd01c981076b7270c68db6d80a770ffd8ec079ae59f2` |
| tests/campaign-builder-skeleton.test.js | edited | 23975 | `fb46dc7c203aa1e2409941c21ce3880c38687e4f16704624eea39f38c44471a0` |
| tests/campaign-play-slice.test.js | edited | 44509 | `a77988915b4dc4392bcfb4084cc9ae68c0702f470fa477e859ca020e884b5fa3` |
| tests/dm-worldbuilding.test.js | new | 21597 | `415ad10ab96edd072288f79dfc603d05b9bf909b1d3b1315cd1027abdb49066f` |
| tests/marker-strip.test.js | edited | 11159 | `1ef0c0701f5f6726808fafa63d7283767cbe3db6d315b1ddb38daef4f1926199` |
| tests/slower-revival.test.js | edited | 35835 | `21cfed675e27509eb6e08bbde51bdaacdbee6db1061b5a19814cdeff71bc1602` |

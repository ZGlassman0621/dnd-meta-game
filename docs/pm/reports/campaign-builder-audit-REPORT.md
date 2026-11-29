# Report — campaign-builder-audit: the original campaign-building system, in full

Builder: Claude Code (Opus 5.5). Brief: `docs/pm/campaign-builder-audit/BRIEF.md` (2026-11-29).
**Audited:** branch `phase-4-hybrid-combat`, PC repo `E:\DnD Meta Game\dnd-meta-game`, head `2d16dd1b45d040737e628fa01ba8f3638b8aa5d6`, version 1.0.232. `git pull` said "Already up to date".
Audit only: no version bump, and no product code, prompt, schema or test changed.

Evidence marks: **[code]** read at file:line. **[ran]** I executed it. **[prior]** taken from the 2026-11-15 live-check report. A "[ran]" result comes from a scratch script that copied the live functions out of the source text and ran them with no database and no model. The script is not in the repo.

## Understanding

**The project in play terms.** A solo D&D 2024 "forever game": one player character, with the Dungeon Master, non-player characters, companions and enemies all played by one local model (gemma4:12b, offline).

**The job in play terms.** The game must one day build its own campaigns inside that one model. Before anyone redesigns that, this job reports what today's builder does: what goes in, what comes out, what the Dungeon Master reads during play, and where it falls short.

**The short answer.** Today's builder is **one large request and one large reply**. The player fills in a short form. The model writes the whole campaign in one go (about 5,000 tokens, about 40 seconds), and the code stores it with almost no checking. Play then reads about **a third of what was written** (5,473 of 15,539 characters for Plan A), and never reads the companions, places, factions or later acts at all. Nothing in the app moves the story past Act 1.

**Where the live code disagrees with the brief or the PM's notes:**

| # | The note | What the code says |
|---|---|---|
| 1 | "The parser never fails" | **Wrong as stated.** It throws on an empty reply, prose, a fully truncated reply, or a list section that arrives as the wrong shape. It **never fails on a missing section**: `{}` is accepted, stored and returned as a success titled "Untitled Quest". See item 4. [ran] |
| 2 | "Play is gated on a campaign existing" | True, but the gate checks the campaign **row**, not a **plan** (`server/utils/campaignGate.js:31-40`; used at `server/routes/dmSession.js:565-568`). If generation fails, the character has already joined the campaign, so Play opens with no plan. The screen still says "Campaign Plan Loaded". See item 6. [code] |
| 3 | "Hardcodes 1350 DR" | Confirmed, and wider than noted: it is in **six places**, and the session itself usually starts in **1492**. See item 2. [code] |
| 4 | "Continuity slips", "undefined places and people", "stock names", "near-identical trios", "no level guidance", "invented `generated_at`" | All **confirmed**. I recomputed the cross-references from both stored plans. See item 10. |
| 5 | "Import default year is 1350" | Confirmed (`server/services/campaignImportService.js:327`). It applies to the imported **character**, not to the campaign. |
| 6 | Report's claim "nothing was truncated" (live check) | Not contradicted, but the service **does not know**: a truncated reply only prints a server warning (`server/services/llm.js:273-275`). |

## Verdict

**BUILT + GREEN** (audit delivered, full suite green on my run; see Test results). Not a gate.

## Files changed

| File | New / edited | Bytes | SHA-256 |
|---|---|---|---|
| `docs/pm/campaign-builder-audit/BRIEF.md` | new (the brief, verbatim) | 10,008 | `53bd6fe2eb4959cadfdaad126f0fde90951ef762ff46a01529726a6f056a9de8` |
| `docs/pm/reports/campaign-builder-audit-REPORT.md` | new (this file) | see the commit | a file cannot carry its own hash; see Verification evidence |

No migrations. No other file touched. Two untracked items that predate this session (`docs/pm/reports/tooltips-current-REPORT.md`, `docs/pm/tooltips-current/`) were left alone and not committed.

## What was built (in play)

Nothing changes for the player. The twelve answers follow.

---

## 1. The call chain, end to end

### Entry points a player can reach
| Entry | Where | What it does |
|---|---|---|
| **New Campaign form** (the normal path) | `client/src/components/CampaignsPage.jsx:148-219` | create → join → read backstory → generate. A new character lands here straight from the creator (`client/src/App.jsx:218-227`). |
| **Retry** after a failed setup | `CampaignsPage.jsx:571-588` | Re-sends only the generate call. It does not redo a failed join. |
| **Generate / Regenerate** | `client/src/components/CampaignPlanPage.jsx:349-372` (button `:418-423`; regenerate `:1054-1072`) | Same generate call. The page opens from a dashboard tile (`App.jsx:624`). |
| **Import** | `CampaignsPage.jsx:238-291` → `POST /api/campaign/import` (`server/routes/campaign.js:88`) | Loads a campaign from a JSON file. No model call. |

Comments in `client/src/components/NavigationMenu.jsx:24-25` and `:32` say the plan page is "not browsable" and that `showGeneration` "runs automatically via the campaign plan". **Both are wrong:** the tile exists, and `campaignPlanService.js` imports none of the other generators (its imports are lines 9-13).

### The chain
```
CampaignsPage.handleCreateCampaign                       CampaignsPage.jsx:148
 1 POST /api/campaign                                    routes/campaign.js:63 → campaignService.createCampaign :10
 2 POST /api/campaign/:id/assign-character               routes/campaign.js:145      (character is now IN the campaign)
 3 POST /api/character/:id/parsed-backstory/parse        routes/character.js:8695 → backstoryParserService.parseBackstory :19
      model call 1: role 'extraction'                    backstoryParserService.js:313-318   (failure is swallowed, CampaignsPage.jsx:196)
 4 POST /api/campaign/:id/plan/generate {character_id}   routes/campaign.js:192
      generateCampaignPlan                               campaignPlanService.js:21
        imported plan? return it unchanged               :28-38
        load character, parsed backstory, companions     :40-54
        buildSystemPrompt + buildPlanningPrompt          :262, :290
        model call 2: loggedChat                         :60-69
          role 'generation' → gemma4:12b                 localModels.js:41, :56-72
          num_ctx 65,536 / num_predict 16,000            llm.js:231-234, localModels.js:52
          think off, stream, keep_alive 30m              llm.js:225-230
          raw reply; 3 attempts, CONNECTION errors only  llm.js:237-290
        parseAIResponse → extractLLMJson                 :540 → utils/llmJson.js:113 (exported function)
        UPDATE campaigns SET campaign_plan = JSON        :74-77
        createMerchantsFromPlan                          :81 → merchantService.js:15  (failure logged, ignored)

PLAY — POST /api/dm-session/start                        routes/dmSession.js:500
   campaignForCharacter (gate)                           :565
   getPlanSummaryForSession                              :741 → campaignPlanService.js:692   (failure logged; plan = null)
   createDMSystemPrompt → formatCampaignPlan             :1100 → dmPromptBuilder.js:2748 → :1422
   stored in dm_sessions.messages[0]; reused every turn  :2197
```

**Parameters worth knowing.** The call sends **no temperature, no seed, no `format: json` and no schema** (`llm.js:225-235`, the whole body). gemma's output is free text that happens to be JSON. The reply ceiling is 16,000 tokens (`campaignPlanService.js:67`), while the prompt tells the model to fit 12,000 (`:512`).

### Built but not called by the app
Search: `fetch(` with `/plan`, `/act`, `plan/` in `client/src`, and the function names in `server/`, `client/src/`, `scripts/`, `tests/`.

| Route / function | Callers found |
|---|---|
| `POST /:id/act/advance`, `PUT /:id/act`, `GET /:id/act` (`routes/campaign.js:218-252`) | **No client or server caller.** Tests call the service functions (`tests/campaign-act.test.js`). **So no player action can leave Act 1.** |
| `PUT /:id/plan/:section`, `POST /plan/world-event`, `POST /plan/npc`, `GET /plan/summary` (`:208`, `:255-286`) | No client caller. No test of the two add routes or of `updatePlanSection`. |

### Other generators that sit beside the plan (they are not part of it)
`questGenerator`, `locationGenerator` and `livingWorldGenerator` have routes (`routes/quest.js:335-479`, `routes/location.js:232-363`, `routes/livingWorld.js:21`), and `GenerationControlsPage` calls them. That page still renders (`App.jsx:561`), but a search of `client/src` for `showGeneration` finds **no link to it**. `livingWorldService` also uses `questGenerator`, behind the living-world tick, which is off. None of them read or write `campaign_plan`.

---

## 2. Inputs

**There is no seed and no "build me a campaign" text box.** The generator takes a campaign row and a character row. The only required request field is `character_id` (`routes/campaign.js:196`). It does not check that the character belongs to the campaign (`campaignPlanService.js:40`).

| Input | Required? | Default | Where |
|---|---|---|---|
| Campaign name | yes | none | form `CampaignsPage.jsx:419-427`; route `routes/campaign.js:67` |
| Campaign description ("#1 priority") | no | `'A new adventure in Faerun'` | `campaignPlanService.js:302` |
| Setting (free text) | no | `'Forgotten Realms'` | client `CampaignsPage.jsx:56`; `campaignService.js:14`; DB `001_initial_schema.js:411`; prompt `:305` |
| Tone (8-item list) | no | `'heroic fantasy'` | `CampaignsPage.jsx:9`, `:57`; `campaignService.js:15`; prompt `:307` |
| Starting location | no | `'To be determined based on character backstory'` | prompt `:308`; the picker stores the display name (`CampaignsPage.jsx:153-160`) |
| Time ratio | no | `'normal'` | stored, **not in the prompt** |
| Character name, race, class, background | no | none: a missing one prints the word `undefined` | prompt `:314-317` [ran] |
| Character level | no | `1` | prompt `:318` |
| Backstory | no | `'No backstory provided'` | prompt `:321` |
| Parsed backstory (people, places, factions, hooks) | no | `[]` each | `:292-295`. `events` is parsed but never used. |
| Active companions | no | none | `:51-54`, prompt `:343-346` |

**Two input bugs found:**
- **Recruited companions reach the prompt as garbage.** The query is `SELECT * FROM companions` (`:51-54`), but the companion's name, race and occupation live in `npcs`, and `personality_traits` is a `characters` column (`001_initial_schema.js:303-346`, `:90`; later migrations add none of them to `companions`). The line comes out as `- undefined: undefined undefined - undefined`. [ran]
- **The starting-location auto-fill cannot fire on real data.** The form reads `parsed.locations` (`CampaignsPage.jsx:69`). The parser stores `parsed.elements.locations` (`backstoryParserService.js:343-349`).

### Hardcoded era, region and faction context, verbatim
| Where | Text |
|---|---|
| `campaignPlanService.js:6` (comment) | `and long-term narrative arcs set in Faerun circa 1350 DR.` |
| `:263` system prompt | `You are creating a comprehensive campaign plan for the Forgotten Realms setting, specifically in the year 1350 DR (the Time of Troubles is still 8 years away).` |
| `:297` | `Create a comprehensive campaign plan for a D&D 5e campaign in the Forgotten Realms.` (printed even if the form's setting says something else) |
| `:306` | `Year: 1350 DR (Dale Reckoning)` |
| `:348-356` | the block below |
| `campaignImportService.js:327` | `c.game_year \|\| 1350,` |
| `CampaignPlanPage.jsx:587` | `World State - Faerun, 1350 DR` (also shown over imported plans of any year) |

```
HISTORICAL CONTEXT FOR 1350 DR:
- The Harpers are active but secretive
- Zhentarim influence is growing in the Moonsea region
- Thay's Red Wizards are expanding their trade enclaves
- The Sword Coast is relatively stable but threatened by orcish tribes
- Waterdeep is ruled by the Lords of Waterdeep
- Baldur's Gate is a major trading hub
- Cult of the Dragon seeks to create dracoliches
- Cormyr is strong under King Azoun IV
```

**The plan's year and the session's year do not agree.** A generated plan is written for 1350. The form has no year, the `campaigns` table has no year column, and the plan schema has no year field. At session start the year comes from the chosen era, else the plan's `campaign_metadata.year` (imported plans only), else a non-1492 character year, else **1492** (`dmSession.js:1210-1224`). The era picker is **hidden** for any character in a campaign (`SessionSetup.jsx:288`), so a fresh generated campaign starts in 1492. The Dungeon Master's prompt then carries no year rule at all (`dmPromptBuilder.js:2444-2450`, `:2465`), and neither sample plan's play text mentions a year [ran].

**The starting place can also be lost.** Session start matches the campaign's starting location against a fixed list (`DMSession.jsx:234-242`). A custom place has no match, so the session opens in "the Forgotten Realms" (`dmSession.js:1139`) and is titled "Unknown Location" (`:1184`). Meanwhile the plan tells the Dungeon Master to open at "the character's STARTING LOCATION (see WORLD SETTING above)", a line that is then blank.

---

## 3. The prompt, verbatim

Full text in **Appendix A** (one assembled example) and **Appendix B** (the source pieces). Two pieces: a system prompt (`campaignPlanService.js:262-284`) and one user message (`:290-534`).

- **Size, assembled from the live code with Run A's inputs:** system 1,842 characters, user 10,685, total **12,527**. [ran]
- **Tokens for the same inputs:** 3,157 in, 5,141 out (Run B: 3,176 / 5,247). [prior; the service file has not changed since, `git log a04d39f..HEAD` on it is empty]
- **Context it assumes:** Forgotten Realms, 1350 DR, "D&D 5e" (not 2024), one primary character, a backstory worth using.
- Rule 12 is printed before rule 11 (`:515`, `:526`).
- The prompt **contradicts itself on length**: "summary: 2-3 paragraph overview" (`:365`) against "1-3 sentences max" (`:279`, `:512`).
- It is given **no name list**. The system-dealt Xanathar names (`dmSession.js:710`) reach only the Dungeon Master's play prompt, which also tells the DM to avoid "Elara" and "Thorne" (`dmPromptBuilder.js:2328`). Plan A named a companion "Elara Shadowstep" and an alchemist "Mistress Thorne".

---

## 4. The output format

Who fills it: **M** = model, **C** = code, **D** = code default when the section is missing. "Checked" means any code looks at the value.

| Section | Fields asked for | Filled by | Checked? |
|---|---|---|---|
| `version` | number | M, D `1` (`:557`) | no |
| `generated_at` | ISO time | **M** (kept as written), D server time (`:558`) | no. Both samples carry an invented 2024 date. |
| `last_modified` | | C (`:559`) | n/a |
| `main_quest` | title, summary, hook, stakes, acts[act_number, title, summary, key_locations, key_npcs, potential_outcomes] | M, D "Untitled Quest" (`:561`) | no, not even that it is an object |
| `world_state` | political_situation, major_threats, faction_tensions[factions, nature, current_state], regional_news | M, D empty (`:562`) | no |
| `world_timeline` | description, events[id, title, description, timing, visibility, affected_locations, affected_factions, player_can_influence, consequences_if_ignored] | M; missing ids C | ids only |
| `npcs` | id, name, role, alignment, from_backstory, description, motivation, secrets, location, faction_affiliations, relationship_to_player | M; ids C | ids only |
| `potential_companions` | id, name, race, class, alignment, personality, motivation, connection_to_main_quest, recruitment_location, personal_quest_hook | M; ids C | ids only |
| `locations` | id, name, type, region, description, importance_to_plot, notable_features, dangers, opportunities | M; ids C | ids only |
| `merchants` | id, name, type, location, specialty, personality, prosperity_level | M; ids C | `type` and `prosperity` fall back when seeding (`merchantService.js:30-32`) |
| `factions` | id, name, type, alignment_tendency, description, goals, resources, relationship_to_party, key_members | M; ids C | ids only |
| `side_quests` | id, title, type, description, quest_giver, location, rewards, connection_to_main_quest | M; ids C | ids only |
| `themes` | list | M, D `[]` | no |
| `dm_notes` | session_zero_topics, potential_twists, backup_hooks, tone_guidance | M, D `{}` | no |

**There are no chapters, scenes, encounters, level bands, experience values, check difficulties, quest stages or refusal branches.** "Acts" (three at most) are the only structure. Every cross-reference is a free-text name, not an id. Any extra section the model adds is dropped, because the parser returns a fixed list (`:556-575`).

### Parser behavior on malformed output [ran]
| Reply | Result |
|---|---|
| empty / plain prose / `{"main_quest":…,"npcs":[{…` cut off | **throws**; player sees "Failed to generate campaign plan" (`utils/errorHandler.js:39-42`). The real reason, such as Ollama being down, goes only to the server log. |
| `npcs` is an object, or contains `null` | throws |
| `{}` | **accepted** as "Untitled Quest", everything empty |
| right content wrapped one level down (`{"campaign_plan":{…}}`) | **accepted as "Untitled Quest"; the real plan is thrown away** |
| keys renamed (`main_story`, `characters`) | **accepted as "Untitled Quest"; content lost.** The importer maps these names (`campaignImportService.js:33-52`); the generator does not. |
| a small complete object, then a truncated plan | **accepted as "Untitled Quest"** |
| two plans in a row | second silently overrides the first (`llmJson.js`, `Object.assign`) |
| one good object and one broken one | broken one silently dropped |
| `npcs: ["Bob"]` | accepted as `{"0":"B","1":"o","2":"b",id}` |
| `themes`, `major_threats`, `potential_twists` or an NPC's `secrets` as plain text | **accepted and stored, then every session start fails**: the prompt builder calls `.join` on text, outside any guard (`dmPromptBuilder.js:1237`, `:1532`, `:1608`, `:1616`; call at `dmSession.js:1100`; caught only by the route's 500 at `:1317`) |
| `{"title":"a ,} b"}` | stored as `a } b`: the trailing-comma repair also edits text inside strings |

Every silent fallback, quoted:
```js
version: parsed.version || 1,
generated_at: parsed.generated_at || new Date().toISOString(),
main_quest: parsed.main_quest || { title: 'Untitled Quest', summary: '', hook: '', stakes: '', acts: [] },
world_state: parsed.world_state || { political_situation: '', major_threats: [], faction_tensions: [], regional_news: [] },
description: parsed.world_timeline?.description || '',
return (items || []).map(item => ({ ...item, id: item.id || randomUUID() }));   // every list section
themes: parsed.themes || [],
dm_notes: parsed.dm_notes || {}
```
(`campaignPlanService.js:549-574`; the `map` line is condensed, the rest verbatim.)

**There is no second attempt.** `maxRetries` covers connection errors only. A bad plan is never sent back to the model.

---

## 5. Storage and import

| | Generated plan | Imported plan |
|---|---|---|
| `campaigns.campaign_plan` (TEXT, migration 001 `:422`) | whole plan as one JSON blob | same, plus `imported: true` (`campaignImportService.js:199-209`) |
| `campaigns.current_act_index` (migration 062 `:29-30`) | untouched (0) | untouched (0) |
| `merchant_inventories` (migration 001 `:937`) | **yes** | **yes** |
| `npcs` | **no** | yes (`:571-614`), first secret only (`:600`) |
| `locations` | **no** | yes (`:538-569`) |
| `factions` | **no** | yes (`:504-535`) |
| `quests` | **no** | yes, only if a character is in the file (`:417-452`); side quests start **active** at once |
| `companions` | **no** | only from a separate `companions` section, not from `potential_companions` (`:356-415`) |
| `world_events`, `faction_goals` | **no** | **no** |

Evidence: every `INSERT INTO` those tables in `server/` was listed. The only inserts reached from `generateCampaignPlan` are in `merchantService.js:35`.

**So a generated campaign's people, places, factions and quests are text only.** The Quests and Locations pages, faction standing and the journal have nothing from it. A person becomes a row only if they come up in play and a later step extracts them (`dmSession.js:2599`, `:4866`, `:4985`; `dmSessionService.js:751`), and that extraction does not look at the plan.

**Merchants.** Stock is system-rolled from the loot tables, which is good, but always for **level 1** (`merchantService.js:32`). Gold comes from the prosperity table.

**Re-generation** (`:73-84`): replaces the whole blob, hand-added entries included. It keeps the act pointer, so regenerating in Act 2 lands on Act 2 of a different story (clamped, `:604-615`). Merchants from the old plan stay in the shop table; a same-named merchant keeps its old stock and location (`merchantService.js:20-28`). Nothing about what was already played is fed in. An imported plan is returned unchanged with a 200, so "Regenerate" on an imported campaign appears to work and does nothing (`:28-34`).

**Re-import:** always makes a new campaign (`campaignImportService.js:181`). A non-player character whose name exists **in any campaign** is skipped (`:576-580`; no `campaign_id` column was found on `npcs`).

**Editing.** `updatePlanSection` merges with `{ ...plan[section], ...updates }` (`:160`), which turns a list section into an object. After that the plan summary throws, session start swallows it (`dmSession.js:742`), and play runs with no plan [ran]. No client caller today, so this is latent.

---

## 6. What play actually reads

**One reader on the play path:** `getPlanSummaryForSession` (`campaignPlanService.js:692-772`) → `formatCampaignPlan` (`dmPromptBuilder.js:1422-1677`), **once, at session start**. The text is frozen into the session's system message and reused every turn. Regenerating, or moving the act, has no effect until the next session. Neither the per-turn suffix nor the lean transform touches it (`dmSession.js:1978-1981`; `dmPromptBuilder.js:3029-3065`).

Other readers: `GET /campaign-context` uses the title and themes for the setup screen (`dmSession.js:398-403`); the journal uses only the **count** of plan people (`routes/character.js:8814`); the plan page shows everything.

Measured by rendering both stored plans through the live functions [ran]:

| | Plan A | Plan B |
|---|---|---|
| Stored plan, characters | 15,539 | 16,158 |
| Reaches the Dungeon Master, characters (headers and rules included) | 5,473 | 5,627 |
| Non-player character secrets | 4 of 4 | 5 of 5 |
| Twists | 2 of 2 | 3 of 3 |
| Merchants (name, type, place, personality) | 8 of 8 | 5 of 5 |
| World event titles | 3 of 5 | 3 of 5 |
| Side quests (title + one line) | 3 of 4 | 3 of 4 |
| **Companions by name** | **0 of 3** | **0 of 3** |
| **Place descriptions** | **0 of 5** | **0 of 5** |
| **Faction descriptions** | **0 of 3** | **0 of 3** |
| **Later act titles** | **0 of 2** | **0 of 2** |
| **Event descriptions / regional news / faction tensions** | 0 / 0 / 0 | 0 / 0 / 0 |
| **Quest rewards / act outcomes** | 0 / 0 | 0 / 0 |
| **Non-player character looks, alignment, tie to the player** | 0 / 0 / 0 | 0 / 0 / 0 |

**Reaches play:** main quest title, summary, hook, stakes; the **current act's** title and summary (Act 1, see item 1); political situation and threats; every non-player character's name, role, motivation, place and up to three secrets (`:1229-1240`); the first three events (title, timing, visibility); merchants; the first three side quests (title, description); themes; tone; up to three twists and three backup hooks.

**Never reaches play (generated plans):** `potential_companions`; `locations`; `factions`; `faction_tensions`; `regional_news`; events 4 on; event descriptions and consequences; acts other than the current one; an act's key places, key people and outcomes; a person's alignment, description, affiliations and tie to the player (several of these are copied into the summary at `:759-770` and then not printed); quest giver, place, rewards and main-quest link; merchant specialty; `session_zero_topics`; description of the timeline.

**What follows from that:**
- **The model is told to write 3-4 companions and the DM never learns they exist.** Plan A's first side quest is "Help Elara recover a stolen heirloom", and Elara appears nowhere else in the DM's text.
- **"World events will unfold according to the timeline" (`:1673`) is an instruction, not a system.** Events never become `world_events` rows and have no clock. The same first three are listed forever.
- **A campaign with no plan shows as having one.** `campaign-context` returns a plan object for any campaign (`dmSession.js:391-397`), so the setup screen says "Campaign Plan Loaded … World, NPCs, factions, and quest arc will be loaded from your campaign plan" (`SessionSetup.jsx:262-278`), hides the location, era and hook pickers (`:288`), and lets play start (`:448`). `tests/integration.test.js:413` pins the non-null object.
- **An "Untitled Quest" plan orders the DM not to invent a story.** Its text reads `MAIN QUEST: Untitled Quest` followed by "DO NOT invent your own BBEG, story arc, or quest" [ran].
- Standing in the DM's memory order: the plan is tier 5 of 6, "scaffolding" (`dmPromptBuilder.js:2087`).

---

## 7. Level and difficulty

**Absent from generation.** The only level in the prompt is `- Level: ${character.level || 1}` (`campaignPlanService.js:318`).

Search: `level|difficulty|encounter|challenge|\bCR\b|xp|budget` (case-insensitive) in `campaignPlanService.js`. Apart from that line, the hits are not about difficulty (`prosperity_level`, the token-budget comment, `exploration` and similar). The same difficulty terms in `campaignImportService.js`: no hits; its only level fields are the character's, the companion's, and pass-through `danger_level || 1` and `power_level || 5` (`:521`, `:555`).

Not taken from the player: no level range on the form (`CampaignsPage.jsx:53-60`). In the live check the range had to be written into the description. Plan A sends a level-1 character at an "Orc War-Chief".

**It does exist elsewhere, unconnected:** the dungeon generator budgets encounters per room by party level (`dungeonSkeletonService.js:46-71`) and tiers traps by level (`dungeonContentService.js:164`).

---

## 8. Companions and non-player characters

- **Companions: entirely model-written** from a prose instruction (`:426-439`, rule 7 at `:511`). No template, no roll. The near-identical trios are confirmed: Rogue / Cleric / Barbarian, chaotic neutral / lawful neutral / neutral good, in both plans, "Thokk" in both. **Likely cause:** rule 7 itself gives "rogue … chaotic neutral" and "cleric … lawful neutral" as its examples.
- **They are never recruited from the plan.** No row, not in the DM's text. A companion joins only if the DM emits `[NPC_WANTS_TO_JOIN]` for someone met in play (`dmPromptBuilder.js:2306-2315`; `dmSession.js:2585-2620`).
- **Non-player characters: model-written.** Alignment spread is asked for in prose (`:515-525`) and not checked. Backstory people are asked for, not enforced.
- **Hidden agendas: not attached.** The system that rolls them (`npcComplexityService.rollComplexityTier`, d100: 20% significant, 60% minor, 20% surface) is called at session start only for custom non-player characters and companions with a row (`dmSession.js:1024-1040`). Plan people have no rows. The custom-NPC picker is also hidden for anyone in a campaign (`SessionSetup.jsx:403`).
- **Voice palettes: not attached.** `npcVoiceService.js:62` tests `is_campaign_plan_npc` / `campaign_plan_id`, and a search of `server`, `client/src` and `tests` finds no writer of either. That branch never fires.
- **Knowledge flags: none.** Search `knowledge_flag|knowledgeFlag|reveal_budget|revealBudget|knows_secret` across `server`, `client/src`, `tests`: **no hits**. The local-model-only report says the same (`local-model-only-REPORT.md:24`).
- **Reveal budget: none.** Every secret is printed to the model in full from turn one as `DM-ONLY secrets:`, plus every listed twist. The rule "DM-ONLY secrets must NEVER be revealed…" prints **only for imported plans** (`dmPromptBuilder.js:1675`). A generated plan gets just the label. For context, the separate leak test on this model failed 0 of 3 (`local-model-only-REPORT.md:20`).
- **The player can read every secret** with one click: `CampaignPlanPage.jsx:710-734` ("Role & Secrets") and `:986-995` (twists).

---

## 9. History

| Date | Commit | What changed |
|---|---|---|
| 2026-02-06 | `a2f2230` | **The original.** Built for Claude Opus 4.5. The same one-call design, the same JSON shape (no merchants, no alignment), 1350 DR and the same historical block, a plan page, and a smaller play slice (title, summary, **Act 1 always**, world state, backstory people only, 3 events, themes). Six rules. |
| 02-07 | `a926d0c` | "Campaign vision is #1 priority"; concise rules; count limits; 16,000-token ceiling; raw reply; spoiler covers on the page; companion query corrected to `recruited_by_character_id`. |
| 02-07 | `8b08649` | Debug file dump removed. |
| 02-08 | `ef8b317` | Play also gets hook, stakes, other people, 3 side quests, DM notes (twists read from a key, `planned_twists`, the schema never had). |
| 02-09 | `ce9cac0` | Merchants: schema, rule 11, shop rows. |
| 02-10 | `e1c36ac` | Model name text. |
| 02-11 | `5884da3` | Moral-diversity rule 12; alignment fields. |
| 02-21 | `98b7ed3` | **Campaign import added.** Imported plans protected; parse guards; extended sections; detailed people with secrets; twists key fixed. |
| 04-24 | `b23e981` | Ad-hoc parser replaced by `extractLLMJson`. |
| 06-04 | `3ba39b7` | Call goes through the AI call log. |
| 08-10 | `a55e984` | Act pointer: play can follow acts 2 and 3 (nothing in the app moves it). |
| 08-11 | `e141054` | Nav pruned; the plan page keeps only its dashboard tile. |
| **11-14** | **`a04d39f`** | **The local-model port.** |
| 11-14 | `df61df0` | Live check and its script. No product change. |
| 11-17 | `ee70403` | Play gated on a campaign. |

**What the port did.** Two server edits: removed the `isClaudeAvailable()` check, and changed the role from `'opus'` to `'generation'`. Plus wording ("Claude Opus" → "the local AI"). **Kept:** the prompt, the schema, the limits, the parser, storage, the play slice, all of it. **Dropped:** the hard error without Claude. **Altered:** which model. So a prompt shaped for a much larger cloud model now runs unmodified on a 12B local one.

Since the port, `git log a04d39f..HEAD` on the plan service, plan page, import service, merchant service, campaign route, `CampaignsPage`, `llmJson` and `llm.js` is **empty**. The only hits in the searched set are a one-line change in `localModels.js` (`f7a0324`) and the new `campaignGate.js` (`ee70403`).

---

## 10. Tests and prior evidence

| File | What it actually proves | What it does not |
|---|---|---|
| `tests/campaign-import.test.js` (125 assertions) | Import validation, defaults, name mapping, plan stored and read back, extended sections reach the summary | Nothing about generation |
| `tests/campaign-act.test.js` (38) | Act pointer clamps, advances, stops, reaches the summary | That anything in the app advances it |
| `tests/moral-diversity.test.js` Test 3 (`:170-206`) | Certain **words are in the source file** | That the model obeys them. No behavior. |
| `tests/integration.test.js:413-415` | `campaign-context` returns a non-null plan object, name and location | It pins the "no plan, but looks loaded" behavior (item 6) |
| `dm-prompt-builder`, `human-2024`, `h1-teach-the-markers`, `spellbook-service`, `perception-pre-roll`, others | They pass a stub or null plan as a fixture | Not plan tests |
| `tests/live/campaign-plan-live.mjs` (`npm run test:campaign-plan`) | Real route, real model; counts and structure recorded; a person judges quality | Not run by `npm test`; not a pass/fail test |

Search `parseAIResponse|buildPlanningPrompt|generateCampaignPlan|plan/generate|createMerchantsFromPlan` in `tests/`, `server/tests/`, `scripts/`, `server/scripts/`: **the only hits are two lines of the live script.** No counted test covers the generator, its prompt, its parser, its seeding or regeneration.

**The live-check report:** `docs/pm/reports/campaign-plan-live-check-REPORT.md` (58,353 bytes, SHA-256 `e35542af335e82f72d671ddb934bf49ea4b079c1667528c7cbb5daef7fff64f4`, commit `df61df0` and a follow-up). **Plan A in full: lines 49-632. Plan B in full: lines 633-1221.** They are too long to repeat here (about 1,170 lines).

**I did not run a new generation.** No numbered question needed one.

**Cross-references recomputed from the two stored plans** [ran]:

| Check | Plan A | Plan B |
|---|---|---|
| Act places not in the plan | Shadowed Creek; The Broken Carriage | Oakhaven Mine; The Moonsea Shore |
| Act people with no exact match | "Tavin (as a target/rumor)" | "The Shadowy Buyer (Proxy)" |
| Quest givers with no entry at all | none | "Ysolde's Patron" |
| People whose place is not in the plan | none | Osric Fenn @ "Zhentil Keep (Prison)"; The Shadowy Buyer @ "Unknown" |
| Event places not in the plan | Moonsea Region; Nearby Village; Ruined Tower | Hillsfar; Anauroch |
| Event factions with no exact match | 5 of 5 | 5 of 5 |
| Non-player characters (asked 6-8) | 4 | 5 |
| Companions, places, factions, side quests | 3, 5, 3, 4 (in range) | 3, 5, 3, 4 (in range) |
| Merchants | 8 | 5 |

Some faction mismatches are only wording ("Zhentarim" for "The Zhentarim"): the plan stores names, not ids, so code cannot tell a slip from a synonym. Not exercised by anyone yet: generation with Ollama down, or with a real malformed reply from the model.

---

## 11. Gap assessment against the 2026-11-29 requirement

| Element | Mark | Evidence |
|---|---|---|
| **(a) System-rolled skeleton** (chapters, level bands, budgets, quest slots decided by code) | **Absent** | One model call decides everything (`campaignPlanService.js:60-71`). Counts are prose requests (`:513-514`, `:526-533`) that nothing enforces; both samples missed the people count. No chapters, bands or budgets in the schema (items 4, 7). No dice or `rng` import in the service (`:9-13`). |
| **(b) Slot-by-slot filling in small calls** | **Absent** | A single 16,000-token-ceiling call (`:60-69`). The only other call in the pipeline is the backstory parse (item 1). |
| **(c) Validators with a repair loop** | **Absent overall**, part by part: | |
| – names and places must exist | absent | No cross-check in `parseAIResponse` (`:540-575`); item 10 shows the misses |
| – monsters, spells, items from catalogs | **partial** | Merchant **stock** comes from the loot tables (`merchantService.js:32`). Monsters, spells and quest rewards are free text. |
| – checks in band | absent | No checks or difficulties in the schema |
| – quests with beginning, middle, end and a refusal branch | absent | Side quest = title, type, description, giver, place, rewards, link (`:481-492`). Acts have `potential_outcomes`, which play never reads. |
| – secrets with knowledge flags and a reveal budget | absent | Item 8 |
| – repair loop | absent | JSON trailing-comma repair only (`utils/llmJson.js`, `repairCommonIssues`); no re-ask |
| **(d) Rolling generation** (next chapter from what happened) | **Absent** | All acts are written up front. Regeneration reads no chronicle, canon or session data (`:21-57`). The act pointer exists and works (`:604-685`), with no caller in the app. |
| **(e) Era and region from the campaign, never hardcoded** | **Partial** | Region: the starting location and description come from the campaign (`:302`, `:308`). Era: hardcoded (item 2), with no campaign field to take it from. Region flavor is also hardcoded (`:348-356`). |

---

## 12. Reuse candidates

| Candidate | Evidence | Known limits |
|---|---|---|
| The player flow (form → join → backstory → generate → Play) | `CampaignsPage.jsx:148-219` | Joins before generating, so a failure leaves a joined, plan-less character; Retry does not redo a failed join |
| Backstory parser | `backstoryParserService.js:19-40`, `:322-352` | Its place list is misread by the form; `events` unused by the plan |
| Role-based local call with logging | `localModels.js:67`, `llm.js:213`, `aiCallLogger.js:539` | No temperature, seed or schema option passed; truncation is only a warning |
| `extractLLMJson` | `utils/llmJson.js` | Merges multiple objects silently; comma repair edits string text; checks no shape |
| `campaign_plan` blob plus a separate act pointer | migrations 001 `:422`, 062 `:29` | Names, not ids; the pointer outlives the plan it pointed into |
| `resolveCurrentAct` (clamped) and its tests | `campaignPlanService.js:604`; 38 assertions | No trigger in the app |
| Merchant seeding from loot tables | `merchantService.js:15-54` | Level 1 always; old merchants linger after a regenerate |
| Import's row seeding and name mapping | `campaignImportService.js:29-106`, `:498-619` | Not used by generation; people not scoped to a campaign; only the first secret kept; side quests start active |
| Plan-to-DM formatter, including `dm_directives` and the timeline rule | `dmPromptBuilder.js:1422-1677` | No type guards; drops most of the plan; secrets printed in full; timeline and secrecy rules print only for imported plans |
| Rule 12, moral diversity wording | `campaignPlanService.js:515-525` | Prose only; unenforced |
| Live-check script | `tests/live/campaign-plan-live.mjs` | Records; does not judge; two fixed seeds |
| *Beside the original, not in it:* dungeon skeleton + validator + budgets | `dungeonSkeletonService.js:46-71`, `:85`, `:224`, `:277`; live import `dmSession.js:60` | Rooms only. It is the repo's working example of (a) and (c). |
| *Beside it:* complexity-tier roller; Xanathar name dealer; bestiary (356 stat blocks) and spell catalog | `npcComplexityService.js:37`; `xanatharNameService.js:181`; `server/data/bestiaryData.js`; `spellCatalogData.js` | None is connected to plan generation |

---

## Test results

Full `npm test` on the PC: **Files 274/274 green, assertions 20,666 passed, 0 failed.** The brief was in place for the run; this report file was being written while it ran, and only documents changed afterward. Windows runner notes from this run: `blackguard-validator-wiring` and `feat-addition-14` were each retried once after a native crash mid-run and passed; `lair-durability` counted `pass*` (native exit crash after all its assertions passed). Related suites: `campaign-import` 125/125, `campaign-act` 38/38.

Nothing in the app changed, so green was expected. No test that reads a file under `docs/pm/` was found (search: `docs/pm` with `readFile|existsSync|readdir` in `tests/*.js`, no hits), so no test pins a document path this job adds. Touched suites: none.

## Cost and usage

Not measurable from inside the session. No model generation was run.

## Not done / still open

- **No new live generation** (the brief said not to unless needed).
- **No :5173 click-through.** Screen behavior is read from code; this session has no browser.
- **Unverified, stated as such:** how often gemma4:12b actually sends a wrong-shaped or truncated plan (two samples, both well-formed); whether rule 7's examples cause the repeated trio (likely, not tested).
- **Fixes:** none made, per the brief.

## Findings the PM may want first

1. **Act 1 forever:** nothing in the app advances the act (item 1).
2. **A failed generation still opens Play** and says "Campaign Plan Loaded" (item 6).
3. **Written for 1350, played in 1492** (item 2).
4. **Companions, places and factions never reach the Dungeon Master** (item 6).
5. **A plan with one list sent as plain text is stored and then blocks every session start** (item 4).
6. **All secrets are in the prompt from turn one, with no secrecy rule for generated plans**, and readable by the player on the plan page (item 8).
7. **Wrapped or renamed replies become "Untitled Quest"** and report success (item 4).
8. **Recruited companions enter the planning prompt as "undefined"**, and the starting-place auto-fill never fires (item 2).
9. **No counted test covers generation** (item 10).
10. Comments that are wrong: `NavigationMenu.jsx:24-25`, `:32`; `campaignPlanService.js:593` (says migration 055; it is 062) and `:676` (says `/advance-act`; it is `/act/advance`). Left alone: the brief rules out product code changes.

## Decisions made (reversible, for veto)

1. **Executed the live functions in a scratch script** (parser, prompt, play slice) instead of only reading them. It opened no database, called no model and added nothing to the repo. Reversal: none needed.
2. **Pointed to the two sample plans by line range and hash** rather than repeating them. Reversal cost: paste them in.
3. **Listed neighboring systems under Reuse**, marked as not part of the original. Reversal: ignore those two rows.
4. **Reported wrong comments instead of fixing them**, though CLAUDE.md says fix them in the same change, because this brief forbids product code edits. Reversal: one small edit in a later job.

## Needs Zach's decision

Nothing blocks. Redesign choices are the PM's from this report.

## Verification evidence

- Branch `phase-4-hybrid-combat`, PC repo `E:\DnD Meta Game\dnd-meta-game`, audited head `2d16dd1`.
- Report and brief commit: **6c0ffcf4c1944cbc607fddec6f133cce9ad227ee** (a follow-up commit adds this line).
- Audited service file: `server/services/campaignPlanService.js`, SHA-256 `3faebae926b382fccdbb0d2a8122d32ca5e63cf426dd1d594eef92c653906a4a`.
- Gate: `npm test` on the PC. Zach's run is the gate; not claimed here.
- To see it at :5173: `npm run dev`, pick a character in a campaign, dashboard → "Campaign Plan". Regenerate, then "Role & Secrets" on any person shows item 8.

---

## Appendix A — one fully assembled prompt (Run A's inputs, live code, verbatim)

### System message (1,842 characters)
~~~~text
You are a master Dungeon Master and world-builder for Dungeons & Dragons campaigns. You are creating a comprehensive campaign plan for the Forgotten Realms setting, specifically in the year 1350 DR (the Time of Troubles is still 8 years away).

THE MOST IMPORTANT RULE: The CAMPAIGN DESCRIPTION provided by the user defines the main quest's tone, premise, and central conflict. The main quest MUST directly fulfill the vision described in the campaign description. The character's backstory is secondary - backstory characters should be woven INTO the campaign description's vision as supporting elements, personal connections, and emotional stakes. Do NOT replace the campaign's central premise with a storyline derived purely from the backstory.

Your goal is to create a LIVING WORLD that:
1. Fulfills the campaign description's vision as its PRIMARY narrative
2. Feels real and dynamic - events happen regardless of player actions
3. Weaves the player's backstory characters into the campaign as important NPCs
4. Has political intrigue, faction conflicts, and world-changing events
5. Provides a main quest arc but allows for player agency
6. Includes NPCs with their own motivations and agendas

CRITICAL: You must use the characters, mentors, and NPCs from the player's backstory. Do NOT invent generic NPCs (like "Brother Aldous" or "Old Man Jenkins") when backstory characters exist. But their roles must serve the CAMPAIGN DESCRIPTION's vision, not replace it.

IMPORTANT FORMATTING RULES:
- Return ONLY valid JSON, no explanation or markdown code fences.
- Be CONCISE. Each description field should be 1-3 sentences max.
- NPC descriptions: 1-2 sentences for appearance/personality.
- Motivations, secrets, summaries: 1-2 sentences each.
- Act summaries: 2-3 sentences max.
- Keep the total response compact. Quality over quantity.
~~~~

### User message (10,685 characters)
Blank runs are real: each empty backstory block leaves its blank lines behind.
~~~~text
Create a comprehensive campaign plan for a D&D 5e campaign in the Forgotten Realms.

=== CAMPAIGN VISION (THIS IS THE #1 PRIORITY) ===
The following campaign description defines the MAIN QUEST's tone, premise, and central narrative. Everything you generate must serve this vision:

"A Sword Coast campaign for levels 1-5. A caravan road between Waterdeep and Baldur's Gate has gone quiet, and the party is hired to find out why."

Campaign Name: TEST_PLAN A — The Ember Road
Setting: Forgotten Realms
Year: 1350 DR (Dale Reckoning)
Tone: heroic fantasy
Starting Location: Waterdeep

The main quest title, summary, hook, stakes, and acts MUST directly reflect the campaign vision above. The character's backstory elements should be woven into this vision as personal stakes and emotional connections - NOT replace it with their own storyline.
=== END CAMPAIGN VISION ===

PRIMARY CHARACTER:
- Name: Brannoch Vael
- Race: Human
- Class: Fighter
- Background: Soldier
- Level: 1

CHARACTER BACKSTORY:
Brannoch served three years in the Waterdeep city guard under Captain Ilsa Dornwright, who vouched for him when he left. His younger brother Tavin, a caravan driver, stopped writing two months ago.











HISTORICAL CONTEXT FOR 1350 DR:
- The Harpers are active but secretive
- Zhentarim influence is growing in the Moonsea region
- Thay's Red Wizards are expanding their trade enclaves
- The Sword Coast is relatively stable but threatened by orcish tribes
- Waterdeep is ruled by the Lords of Waterdeep
- Baldur's Gate is a major trading hub
- Cult of the Dragon seeks to create dracoliches
- Cormyr is strong under King Azoun IV

Generate a campaign plan with this EXACT JSON structure:
{
  "version": 1,
  "generated_at": "ISO timestamp",

  "main_quest": {
    "title": "Epic title for the main quest",
    "summary": "2-3 paragraph overview of the main quest arc",
    "hook": "How the character gets drawn into this quest (MUST use backstory elements)",
    "stakes": "What happens if the heroes fail",
    "acts": [
      {
        "act_number": 1,
        "title": "Act title",
        "summary": "What happens in this act",
        "key_locations": ["Location names"],
        "key_npcs": ["NPC names from this plan"],
        "potential_outcomes": ["Possible ways this act could resolve"]
      }
    ]
  },

  "world_state": {
    "political_situation": "Current political tensions in the region",
    "major_threats": ["Active threats in the world"],
    "faction_tensions": [
      {
        "factions": ["Faction A", "Faction B"],
        "nature": "What they're fighting about",
        "current_state": "How this affects the region"
      }
    ],
    "regional_news": ["Recent events commoners would know about"]
  },

  "world_timeline": {
    "description": "Events that will happen regardless of player intervention",
    "events": [
      {
        "id": "unique_id",
        "title": "Event title",
        "description": "What happens",
        "timing": "When this occurs (e.g., '2 weeks from campaign start', 'End of Act 1')",
        "visibility": "public|rumored|secret",
        "affected_locations": ["Location names"],
        "affected_factions": ["Faction names"],
        "player_can_influence": true,
        "consequences_if_ignored": "What happens if players don't intervene"
      }
    ]
  },

  "npcs": [
    {
      "id": "unique_id",
      "name": "NPC name",
      "role": "ally|enemy|neutral|patron|rival|mentor",
      "alignment": "lawful_good|neutral_good|chaotic_good|lawful_neutral|true_neutral|chaotic_neutral|lawful_evil|neutral_evil|chaotic_evil",
      "from_backstory": true,
      "description": "Physical description and personality",
      "motivation": "What drives this NPC — selfish, altruistic, pragmatic, fearful, ambitious, etc.",
      "secrets": ["Things they're hiding"],
      "location": "Where they can typically be found",
      "faction_affiliations": ["Factions they belong to"],
      "relationship_to_player": "How they connect to the PC"
    }
  ],

  "potential_companions": [
    {
      "id": "unique_id",
      "name": "Companion name",
      "race": "Race",
      "class": "Class suggestion",
      "alignment": "Their actual moral alignment — NOT always good. Companions should span the alignment spectrum.",
      "personality": "Brief personality WITH FLAWS — include what makes them difficult, not just what makes them likeable",
      "motivation": "Why they would join — can be selfish (payment, protection, revenge, escape) not just altruistic",
      "connection_to_main_quest": "How they tie into the story",
      "recruitment_location": "Where they can be found",
      "personal_quest_hook": "Potential personal storyline"
    }
  ],

  "locations": [
    {
      "id": "unique_id",
      "name": "Location name",
      "type": "city|town|village|dungeon|wilderness|landmark",
      "region": "Geographic region in Faerun",
      "description": "What makes this place notable",
      "importance_to_plot": "Why this location matters",
      "notable_features": ["Key features or landmarks"],
      "dangers": ["Threats in this location"],
      "opportunities": ["What players can gain here"]
    }
  ],

  "merchants": [
    {
      "id": "unique_id",
      "name": "Merchant name (a named character)",
      "type": "general|blacksmith|alchemist|magic|jeweler|tanner|tailor",
      "location": "Which plan location they operate in",
      "specialty": "What they're known for (e.g., 'exotic weapons from Calimshan')",
      "personality": "Brief personality — include moral disposition, not just demeanor (e.g., 'shrewd and stingy, known to shortchange distracted buyers' NOT just 'friendly shopkeeper')",
      "prosperity_level": "poor|modest|comfortable|wealthy|aristocratic"
    }
  ],

  "factions": [
    {
      "id": "unique_id",
      "name": "Faction name",
      "type": "guild|religious|criminal|political|military|arcane",
      "alignment_tendency": "general alignment",
      "description": "What this faction is about",
      "goals": ["What they're trying to achieve"],
      "resources": ["What they have at their disposal"],
      "relationship_to_party": "ally|enemy|neutral|potential",
      "key_members": ["Important NPCs in this faction"]
    }
  ],

  "side_quests": [
    {
      "id": "unique_id",
      "title": "Quest title",
      "type": "personal|faction|exploration|mystery|combat",
      "description": "Brief quest description",
      "quest_giver": "NPC who gives this quest",
      "location": "Where this quest takes place",
      "rewards": "What players can gain",
      "connection_to_main_quest": "How it ties in (if at all)"
    }
  ],

  "themes": ["Major themes to explore in this campaign"],

  "dm_notes": {
    "session_zero_topics": ["Things to discuss with players"],
    "potential_twists": ["Surprising developments to consider"],
    "backup_hooks": ["Alternative ways to engage players if they go off-track"],
    "tone_guidance": "How to maintain the campaign's tone"
  }
}

IMPORTANT RULES:
1. The MAIN QUEST must directly fulfill the CAMPAIGN VISION above - it is the #1 priority. Do NOT generate a main quest based solely on the backstory if the campaign description tells a different story.
2. MUST use NPCs from the character's backstory - they should appear in the npcs array with from_backstory: true. Their roles should serve the campaign vision.
3. The hook for the main quest should connect to the character's personal history while serving the campaign vision
4. World events should feel consequential - not everything revolves around the player
5. Include at least 5 world timeline events that happen independently
6. Factions should have their own agendas that create opportunities and complications
7. Potential companions should have their own stories, not just be sidekicks. Companions should SPAN ALIGNMENTS — not all good. A rogue companion might be chaotic neutral (in it for the gold). A cleric companion might be lawful neutral (cares about doctrine, not the player's feelings). Include companions who will DISAGREE with the player and have moral friction. Give each companion real flaws: cowardice, greed, arrogance, distrust, impulsiveness, zealotry. Their motivations for joining can be selfish — payment, revenge, protection, escape — not just "believes in the cause."
8. BE CONCISE - keep descriptions to 1-3 sentences. Keep secrets to short phrases. The entire JSON must fit within 12000 tokens.
9. Limit to 6-8 NPCs, 3-4 companions, 5-6 locations, 3-4 factions, 4-5 side quests
10. 3 acts maximum for the main quest
12. NPC MORAL DIVERSITY — CRITICAL:
    - DO NOT make every NPC good-natured, selfless, or heroic. The world should feel REAL, not idealized.
    - Most people are NEUTRAL — they care about themselves, their families, their livelihoods. They help when it's convenient, not out of altruism.
    - An ally can still be greedy, cowardly, prejudiced, or self-serving. Being an "ally" means shared interests, not shared morals.
    - A patron can be manipulative, exploitative, or willing to sacrifice the player for their goals.
    - A mentor can be flawed — bitter, secretive, morally compromised, or holding the player to unfair standards.
    - Neutral NPCs should have a range: indifferent, suspicious, opportunistic, weary, resentful, territorial.
    - Even kind NPCs should have limits — they won't risk their family for a stranger, they charge fair prices not charity prices, they have biases.
    - Aim for alignment spread: at most 2-3 good-aligned NPCs out of 6-8. The rest should be neutral or evil.
    - Merchants care about profit. Guards care about order (and bribes). Innkeepers care about not having their furniture smashed. Officials care about power.
    - Evil doesn't mean mustache-twirling. Lawful evil means ruthlessly self-interested within the rules. Neutral evil means willing to betray when it benefits them. These are common, realistic people.
11. Generate merchants scaled by settlement size. For each location in the plan:
    - City: 5-8 merchants (diverse types — blacksmith, alchemist, magic shop, jeweler, tailor, general stores, etc.)
    - Town: 3-4 merchants (common types — general, blacksmith, alchemist, maybe one specialty)
    - Village: 1-2 merchants (general store, maybe a blacksmith)
    - Also include 1-2 traveling merchants not tied to a specific location
    - Prosperity should match the settlement's wealth (poor village = poor merchants, wealthy city district = wealthy shops)
    - Each merchant type should fit their location naturally
    - Skip dungeon/wilderness/landmark locations (no merchants there unless it makes narrative sense)
~~~~

## Appendix B — the source pieces, verbatim (`server/services/campaignPlanService.js:262-345` at `2d16dd1`)

Everything from line 348 on is fixed text and appears in full in Appendix A. The lines below show the variable parts.
~~~~js
function buildSystemPrompt() {
  return `You are a master Dungeon Master and world-builder for Dungeons & Dragons campaigns. You are creating a comprehensive campaign plan for the Forgotten Realms setting, specifically in the year 1350 DR (the Time of Troubles is still 8 years away).

THE MOST IMPORTANT RULE: The CAMPAIGN DESCRIPTION provided by the user defines the main quest's tone, premise, and central conflict. The main quest MUST directly fulfill the vision described in the campaign description. The character's backstory is secondary - backstory characters should be woven INTO the campaign description's vision as supporting elements, personal connections, and emotional stakes. Do NOT replace the campaign's central premise with a storyline derived purely from the backstory.

Your goal is to create a LIVING WORLD that:
1. Fulfills the campaign description's vision as its PRIMARY narrative
2. Feels real and dynamic - events happen regardless of player actions
3. Weaves the player's backstory characters into the campaign as important NPCs
4. Has political intrigue, faction conflicts, and world-changing events
5. Provides a main quest arc but allows for player agency
6. Includes NPCs with their own motivations and agendas

CRITICAL: You must use the characters, mentors, and NPCs from the player's backstory. Do NOT invent generic NPCs (like "Brother Aldous" or "Old Man Jenkins") when backstory characters exist. But their roles must serve the CAMPAIGN DESCRIPTION's vision, not replace it.

IMPORTANT FORMATTING RULES:
- Return ONLY valid JSON, no explanation or markdown code fences.
- Be CONCISE. Each description field should be 1-3 sentences max.
- NPC descriptions: 1-2 sentences for appearance/personality.
- Motivations, secrets, summaries: 1-2 sentences each.
- Act summaries: 2-3 sentences max.
- Keep the total response compact. Quality over quantity.`;
}

// ============================================================
// PROMPT BUILDER
// ============================================================

function buildPlanningPrompt(campaign, character, parsedBackstory, companions) {
  // Extract backstory characters for emphasis
  const backstoryCharacters = parsedBackstory?.elements?.characters || [];
  const backstoryLocations = parsedBackstory?.elements?.locations || [];
  const backstoryFactions = parsedBackstory?.elements?.factions || [];
  const backstoryHooks = parsedBackstory?.elements?.story_hooks || [];

  return `Create a comprehensive campaign plan for a D&D 5e campaign in the Forgotten Realms.

=== CAMPAIGN VISION (THIS IS THE #1 PRIORITY) ===
The following campaign description defines the MAIN QUEST's tone, premise, and central narrative. Everything you generate must serve this vision:

"${campaign.description || 'A new adventure in Faerun'}"

Campaign Name: ${campaign.name}
Setting: ${campaign.setting || 'Forgotten Realms'}
Year: 1350 DR (Dale Reckoning)
Tone: ${campaign.tone || 'heroic fantasy'}
Starting Location: ${campaign.starting_location || 'To be determined based on character backstory'}

The main quest title, summary, hook, stakes, and acts MUST directly reflect the campaign vision above. The character's backstory elements should be woven into this vision as personal stakes and emotional connections - NOT replace it with their own storyline.
=== END CAMPAIGN VISION ===

PRIMARY CHARACTER:
- Name: ${character.name}
- Race: ${character.race}
- Class: ${character.class}
- Background: ${character.background}
- Level: ${character.level || 1}

CHARACTER BACKSTORY:
${character.backstory || 'No backstory provided'}

${backstoryCharacters.length > 0 ? `
BACKSTORY CHARACTERS (MUST USE THESE - DO NOT INVENT REPLACEMENTS):
${backstoryCharacters.map(c => `- ${c.name}: ${c.relationship} - ${c.description} (Status: ${c.status})`).join('\n')}
` : ''}

${backstoryLocations.length > 0 ? `
BACKSTORY LOCATIONS:
${backstoryLocations.map(l => `- ${l.name}: ${l.type} - ${l.description}`).join('\n')}
` : ''}

${backstoryFactions.length > 0 ? `
BACKSTORY FACTIONS:
${backstoryFactions.map(f => `- ${f.name}: ${f.relationship} - ${f.description}`).join('\n')}
` : ''}

${backstoryHooks.length > 0 ? `
STORY HOOKS FROM BACKSTORY:
${backstoryHooks.map(h => `- ${h.title}: ${h.description} (Category: ${h.category})`).join('\n')}
` : ''}

${companions.length > 0 ? `
CURRENT COMPANIONS:
${companions.map(c => `- ${c.name}: ${c.race} ${c.occupation} - ${c.personality_traits}`).join('\n')}
~~~~

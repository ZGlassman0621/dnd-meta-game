# Companions — Design

Companions are NPCs who travel with the player character. Mechanically, they are full 5e D&D mirrors of the PC: every system that exists for the player exists for them too. Narratively, they are the characters who *should* outlive any single quest, accumulating opinions, mood, secrets, and a personal arc that intersects with the campaign rather than orbiting it.

This doc explains the design intent. For engineering detail (file paths, schema, marker syntax), see `docs/pm/architecture/` and the linked services.

---

## Design principles

**A companion is a fellow protagonist, not a tool.** They have their own goals, their own backstory, their own moods, and their own opinions about what the party is doing. The AI DM is told to play them as people — disagreeing, getting tired, asking for time off, refusing tasks that violate their values, sometimes leaving.

**Mechanical parity with PCs.** A companion has class levels (including multiclass), ability scores, AC, HP, hit dice, spell slots, conditions, death saves, themes, ancestry feats, and progression. The player should never feel like they brought a paper doll along. If a feature exists on the character sheet, it exists on the companion sheet.

**Narrative parity is the harder problem.** The mechanical mirror was built first. The harder ongoing work is making the AI DM *use* the companion's voice, mannerism, motivation, ideals, bonds, flaws, and current mood when generating dialogue and reactions. Companions accumulate enrichment over sessions (voice, personality, mannerism filled-not-overwrite), so the longer they travel with you, the more specific they get.

**They grow by their own choice** (Zach, 2026-12-28). The player picks for their own character only. A companion picks for themselves, and the player's character may say in talk what they would do in their place. There is no level-up menu for companions; what they chose, and why, is told in play.

**What is theirs is theirs.** The party's purse and pack are shared, and a companion's own arms, armor, coin and belongings are their own: they take them when they leave, and leave them to somebody when they die.

---

## Lifecycle

### Recruitment
Anybody can be asked, in talk, and can say no. What holds them where they are and what they would want are settled before anybody knows the answer. Then the engine rolls one of four: no, not unless, yes on a condition, yes. A no is never for ever, and never a die to throw again: asked again, they answer the same until something on record has changed. A condition is kept on record, and keeping it, breaking it or letting it lapse has consequences. **There is no party cap.** People may also offer of their own accord.

Whoever joins is the person who was met: the class their trade makes them, one level behind the party.

### Status states

| Status | Meaning |
|---|---|
| `active` | Traveling with the party, present in sessions |
| `away` | Off on an errand or an activity |
| `absent` | Of the company, but stayed behind; the reason is on record |
| `departed` | Left, or was sent, or turned on the party. A person in the world, who may be met and asked again (`dismissed` on older rows) |
| `deceased` | Dead. The same word whatever killed them |

### Leaving
Nobody walks out of nowhere. What goes wrong is written down with its cause, and shows, as the person they are: one says it to your face, another goes quiet. Only with cause enough, seen often enough, do they go, and never in the middle of a fight. Somebody close stays longer and shows more. Talk can mend it. Running from a fight in fear is not leaving.

The one exception is a quest of their own. When the story calls somebody away after what they want, no talk turns it. You still see it coming, it still never happens in a fight, and they can come back once it is seen to.

### Death
A companion dies by the hero's own rules and has the hero's own protections: death saves, the one last chance, the revival spells, the slower road to a temple. Their body and belongings lie where they fell until somebody sees to them. Those bound to them grieve, inherit, and remember.

---

## Companion identity layers

The companion's "self" is composed from several persistent layers, loaded into every DM prompt:

### Sheet (mechanical)
The base companion record (`companions` table) plus per-table extensions for theme, ancestry feat, multiclass, spell slots, hit dice, conditions, and death saves. This is the literal D&D character sheet. See migrations 028–031 for the progression schema.

### What they want
Every companion has a goal of their own, on record from the day they join, and it moves them whether or not the player knows it. The player learns it as one does with people: told in confidence, seen in what they do, worked out and put to them, or by what comes of it. Until then it is on no screen, in no summary and in no narration.

### Whom they are bound to
Attraction, courting, partners, betrothal, marriage, kin and children: with the hero, with one another, or with somebody in the world. Both have to be willing, and either may refuse. Who knows is on record too. Households and the raising of families as something to manage are post-MVP.

### Loyalty (relationship score)
A 0 to 100 score per companion, labeled in the prompt so the DM can register what it means. It opens nothing by itself: a secret opens by trust earned (`campaigns.md`), a goal by being learned.

### Mood (short-term emotional state)
A short-lived layer that shapes *how* a companion roleplays right now, not who they are. Ten valid moods (`content`, `anxious`, `angry`, `sad`, `fearful`, `excited`, `conflicted`, `grateful`, `resentful`, `exhausted`) each carry RP guidance ("anxious → nervous, second-guessing, seeking reassurance"). Mood has an intensity (1–5) and a cause string. Intensity decays by 1 per 2 game days and resets to `content` at zero. Activities, deaths, and dramatic events `setMood`; everyday play eventually melts it back.

### Personality enrichment (filled-not-overwrite)
NPC voice / personality / mannerism / motivation / appearance / age description are accumulated over sessions via the same chronicle-extraction path that fills out static NPCs. The first time a companion travels with you, they may have only a handful of fields. Twenty sessions later, they have a fully realized voice. Once a field is set, it isn't overwritten — only filled if blank.

---

## Companion Activities (off-screen lives)

A companion does not have to be on-screen at all times. The Activities system lets the player send an active companion away on an independent task: `training`, `scouting`, `personal_quest`, `guarding`, `researching`, `shopping`, `socializing`, or `resting`. The companion's status flips to `away`, an `companion_activities` row tracks the assignment, and the world tick checks for completion based on game-day elapsed.

When the activity resolves, the AI generates a structured outcome (the local model's generation role, in `companionActivityService.js`, with non-AI fallback outcomes if Ollama is unreachable) — success level, story summary, reunion narrative, mood change, loyalty change, XP, items found, injuries, story development. Personality is fed in: a cautious companion may succeed at scouting but fumble at socializing; a brave one may take risks during training. A meaningful reunion narrative is queued for the next session, so the companion comes back with a story.

The player can `recall` an activity early (partial outcomes scaled by completion ratio) or `cancel` it (companion returns clean, no outcomes). Activities below 20% completion auto-cancel rather than partially resolve.

**Off for the MVP** (`DEFERRED_RESOLUTION_ACTIONS`). An errand (`errandService.js`) is what sends somebody away in play today.

---

## Companion choice in synergies and tactics

> **Status (2026-11-13): unbuilt as an AI behavior.** Party Synergies' AI integration doesn't exist. Team tactics are seeded into the database (`progressionSeedService.js`), but nothing puts them, or Theme × Theme synergies, into the DM prompt, so nothing below "fires" in play today. The one synergy the DM prompt does show is the separate Subclass × Theme resonant synergy. This section is the design intent. Party Synergies is a post-MVP system (`PARTY_SYNERGIES.md`).

Synergies (Theme × Theme combos) and Team Tactics are designed to fire automatically when narrative conditions are met — both characters attacking the same target, both succeeding on the same skill check, both engaging in the same conversation. Crucially, a companion *chooses* whether to engage in the qualifying action based on their personality:

- A loyal cleric companion with the Acolyte theme will reliably set up Soldier-Cleric coordinated attacks
- A reckless barbarian companion with the Soldier theme might never play into flanking synergies because they prefer to charge alone
- A scholarly companion will reliably engage Sage-pair research synergies, while a pragmatist might find them tedious

**This is the design lever that makes companion personality mechanically consequential.** The player learns over time which companions reliably play into which synergies, and absences hurt more because losing a synergy partner removes options the party had become accustomed to. See PARTY_SYNERGIES.md for the synergy mechanics this rides on.

---

## Growing

Between sessions, once the experience is theirs, a companion takes a level: the way of their class, the ability they work on, now and then another trade. They choose it from who they are, and from what the player's character told them in talk, which weighs with them as much as the player does. The choice and the reason are on record, told in play at the start of the next session, and then on their sheet.

- **Theme tiers** (L1/L5/L11/L17) and **ancestry feats** (L1/L3/L7/L13/L18) are chosen by the engine from voice, motivation, ideals, bonds, flaws and alignment.

---

## Companions in combat and rest

**Initiative.** Companions roll initiative alongside the player and enemies. The combat tracker shows them as purple chips (player = blue, enemies = red). Their DEX modifier is taken from `companion_ability_scores`.

**HP, conditions, death saves.** Persistent across sessions. A companion who took poison damage and was knocked unconscious last session is still poisoned and still has those death-save successes / failures when the next session opens — until rest mechanics or HP recovery clear them per 5e rules.

**Rest.** Long rests restore HP, spell slots, and most conditions; reduce exhaustion by 1; clear death saves. Short rests allow hit-dice spending. Companions are part of the party's rest ledger, not a side calculation.

**Combat safety.** Migration 030 specifically added persistent condition + death-save tracking to companions because the previous session-only state was being lost between play sessions — a companion was effectively immune to lasting consequences. Now they aren't.

---

## Garrison & base roles

> **Post-MVP: part of the fortress/domain system** (Zach, 2026-11-11). The code below exists, but bases and garrisons aren't in MVP scope.

Once a party has a base (`partyBaseService.js`), companions can be assigned to officer roles in the `base_officers` table. A companion stationed at a base contributes to the base's `defense_rating` based on their level, class, and assigned role. They're not "with the party" while assigned, but they're not on an Activity either — they're stationed, available for raid defense, contributing income or upkeep relief, and visible on the base management screen.

This is the third lifecycle channel for a companion (active / away / stationed) and lets the player keep recruited NPCs alive in the world without dragging them through every adventure.

---

## Crafting recipe gifts

The `[RECIPE_GIFT]` marker fires when a companion (or NPC) gifts the player a recipe based on shared experience — an old soldier teaches a martial recipe after a campaign together, a druid companion teaches a salve after the party survived something nasty. The recipe is generated as `is_radiant=1` with the giver attributed. This is one of the strongest mechanical expressions of "the companion is teaching you something they know."

---

## What companions are NOT

- **Not a clone of the player, and not run by them.** The player drives the trip; whether a companion comes, stays, grows one way or another, or loves anybody is their own.
- **Not infinite.** A companion can die, leave, or be dismissed. Loss is part of the design — the world remembers, and the next companion isn't the same one with a different name.
- **Not an entitlement.** Promises can break, and a companion who is let down can leave. The system is built to let the relationship deteriorate, not just deepen.

---

## Open / deferred design

- **Companion-driven downtime requests.** Designed in DOWNTIME_DESIGN.md (lines 382–399): the companion's downtime activity selection is AI-driven from personality data, with surfaced requests the player can approve, modify, or override. The full Downtime Planning screen is a multi-week build — currently parked.
- **Personal-quest companion arcs as session episodes.** A companion's goal moves them in play; a whole session led by it (companion-led, not party-led) is not built.
- **Companion mail / correspondence.** Away companions writing back, exchanged letters with absent companions (analog of the existing NPC mail system) — not yet built.

- **The companion "wound" problem (central open design work).** *Folded in from `Claude PM Review Docs/COMPANIONS_REVIEW.md` (merge-and-archive job, 2026-11-14); that review is not archived and was not edited.* The quality benchmark Zach named is BioWare-tier companions, and the review's central finding is that every memorable one is recognizable by a wound (Cullen's lyrium addiction, Carth's mentor's betrayal, Varric's Bianca, Dorian's family and country, Jolee's rejection of the Jedi code, Solas's divinity). The infrastructure above (voice, mood, goals, ties, filled-not-overwrite enrichment) can describe a companion who reacts well; it cannot yet produce one who is *constantly haunted*. Three open pieces:
  1. **No `core_wound` field.** The nearest concept, `formative_event`, is a discrete past fact that nothing writes any more. The review's options (a design conversation, nothing decided): **A** add a `core_wound` paragraph to `companion_backstories` ("what shaped this person and still shapes them daily"; the most rigorous); **B** no schema change, but have recruit-time generation give every companion a specific haunting and fill the voice, mannerism and motivation fields with wound-shaped content; **C** leave the data model alone and rewrite the generation prompt to produce wound-shaped output.
  2. **The backstory generator is gone** (companions-systems-review, 2026-12-28): nothing in play read what it wrote. If recruit-time writing comes back, it needs principles first, for example "every companion has a contradiction at their core" and "the formative event is the thing they don't talk about, not the thing on their CV".
  3. **No mechanism for "the wound surfaces."** Goals move people and mood follows events, but nothing tells the DM to write a silence or a flinch because of something years old. Possibly addressable in the DM prompt (occasionally surface wound-shaped reactions in low-stakes moments).

  Related, from the same review: filled-not-overwrite enrichment is only as good as the fill (generic "speaks plainly, dry humor" gives stock characters; specific "evasive about her sister, sharp when she's been drinking" gives people), so chronicle extraction needs the same specificity principle; and the model behavior described in `PROLOGUE_DESIGN.md` (sheltering and smoothing) may also soften companions' edges, while memorable companions have unlikeable moments.

---

## File pointers

Implementation lives across:

- The company section of `docs/pm/architecture/loop-and-rewards.md` — joining, leaving, goals, ties, growing; `combat.md` — death
- `server/services/companionBackstoryService.js` — loyalty and mood
- `server/services/companionActivityService.js` — Activities lifecycle + AI outcome generation (local model; non-AI fallback if Ollama is unreachable)
- `server/services/progressionCompanionService.js` — auto theme + ancestry feat selection
- `server/migrations/001` (companions, companion_backstories), `004` (mood), `006` (activities), `028` (theme + ancestry feat), `029` (rest + spell slots), `030` (combat safety), `031` (multiclass), `032` (party inventory merge), `149` (asks, terms, strains, signs, ties, children, goals, growth, deaths)
- `client/src/components/CompanionsPanel.jsx` — in-session companion overlay

For DM-prompt formatting of companion data, see `formatCompanions` and related helpers in `server/services/dmPromptBuilder.js`.

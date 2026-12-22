# Report — dm-worldbuilding (2026-12-21): the AI DM cannot build the world

Builder: Claude Code (Opus 5.6). Asked for by Zach, for Muse to review. **Findings and recommendations only. Nothing was built and no game code was changed.**

## In short

**The AI DM can describe new places, people and jobs, but the game does not keep them as part of the world.** In a chapter campaign (the kind new players get) the DM is also told not to add any. Zach calls this a major error, and the code supports that.

**My recommendation:** let the DM propose additions to the world, and let the engine check, limit and record them. The game already does this for facts about a person's life. Extend it to places first, then people, then small jobs, and be more generous at levels 1–3 than after.

## Zach's direction

Zach's points from 2026-12-21, in summary:

- A good DM has to be able to build the world. If something stops that, the world dies, and so does the game.
- A human DM who knows of the nearby town can invent what low-level players need there. The AI DM should be able to as well.
- This is **not** permission to create whatever the player and companions need. It has to be measured: options to build, without handing over the solution to every problem.
- More forgiving at levels 1–3, less forgiving from there on.
- It goes through Muse before anything is built.

**Zach's rulings on this report (2026-12-22)**

1. **"Forgiving" ends sharply at level 4.** Levels 1–3 are the tutorial section, and level 4 is where it ends.
2. **The DM may add a place at the moment it is needed, but it can't be jarring.** Jarring means adding something that would have been obvious, or part of the worldbuilding, before. Zach's examples: a small village can't suddenly have a major temple, because that landmark would have defined the village from the start; a roadside inn can't suddenly house a renowned alchemist because the players need one.
3. **Zach is not playing until this is figured out.** This job therefore blocks play testing.

## How it came up

The slower-revival job lets companions carry a dead hero to help, but only to a place on record. I reported that the brewery chapter has no temple or town. Zach pointed out that the adventure text does mention a town, and wanted to see whether the AI would create what low-level adventurers need. I checked whether it could. It cannot.

The brewery is described to the DM as "a mile or two outside a small town". That phrase is all there is: the town has no name, no entry and no people.

## What happens today: a demonstration

I built a fresh brewery campaign on a throwaway database and scripted one DM reply. The player walks to the town. The DM answers:

> You walk two miles to Millbrook, a small town. Mother Hesna keeps the shrine there, and asks you to find her lost bell.

| | Result |
|---|---|
| What the player reads | The whole reply, as if it were real |
| Places on record | 6 before, 6 after. No Millbrook. |
| People on record | 5 before, 5 after. No Mother Hesna. |
| Jobs on record | 1 before, 1 after. No lost bell. |
| Where the engine says the party is | Still at the brewery |
| What the DM is told afterwards | "Millbrook" is not a place in this chapter |
| Mother Hesna, once the session-end step saves her name | Stored in a general list of people, but not tied to this campaign's chapter and absent from the DM's next chapter notes |

So the player sees one world and the game keeps another. The DM may remember Millbrook while the conversation is fresh. After that, nothing makes sure it stays the same town, or exists at all.

This shows what the engine does with a DM's invention. It does **not** show how often the live AI invents, because the reply was scripted.

## What the DM can and cannot create in play

| The DM wants to add | Today |
|---|---|
| A town, shop, temple or road | **No.** Nothing lets it record a place. |
| A person met on the way | **Barely.** Only the name and a short description are saved, when the session ends. |
| A person who joins the party | **Yes** |
| A small job from somebody new | **No.** Jobs come only from the chapter. |
| A shop to buy from | **Partly.** The shop and its stock are created and kept, but not the town around it. |
| A dungeon | **Partly.** It is built and stored, but it is not one of the chapter's places. |
| A fact about a person's own life | **Yes.** The DM proposes, the engine checks, and it becomes true. |
| A promise to somebody just met | **No.** It is dropped, because the person is not on record yet. |

## Why

**1. The DM is told not to.** The chapter notes end with "Use only these people, places and quests for the story." A general rule for every campaign adds that a new character should not be "invented mid-response to serve a narrative need".

**2. The instructions contradict each other.** The same prompt gives the DM a list of "names available for new NPCs". It is offered names for people it is told not to add.

**3. Even if it ignores the rules, places have nowhere to go.** This matters most: **removing the rule alone would make things worse.** The DM would invent more, and the game would lose all of it.

**4. My last job added another limit.** When no help is on record after a death, slower revival tells the DM to "invent no healer, temple or hope". That was my choice, made to stop a false rescue. It has the same fault.

**Where the main rule came from.** It arrived with the first version of chapter campaigns (`campaign-play-slice`, 2026-11-29). That brief asked for the DM to be *given* the chapter's people and places. I found nothing in the brief asking to forbid others, and no report listing the rule as a decision. It looks like a builder's choice that nobody was asked about.

**The limits were not pointless.** Earlier tests showed the AI inventing false details about things already on record, such as a sword's history. Zach's rulings against that should stand. The mistake is treating two different things as one:

- **Contradicting the record** is wrong, and should stay blocked.
- **Adding where the record is silent** is what a DM is for.

## Recommendations

### The principle

**The DM proposes. The engine checks, limits and records. Then it is true for good.** Zach already approved this pattern for people's own lives (self-knowledge, 2026-12-20), and it works there.

### Two rules that keep it measured

**1. The DM decides that a place exists. The engine decides what it can offer.** The DM may say there is a small town down the road. It may not say the town has a priest who raises the dead for free. What is available comes from the size of the place, the book and a dice roll. This is the main protection against a world that solves every problem.

**2. The place comes before the need.** A place the story has already mentioned counts fully. One that first appears at the moment it is needed is allowed (Zach, 2026-12-22), but it must not be jarring. The test, from Zach's definition: **if this had always been here, would we have heard of it already?** If yes, it is too late to add it. A village can turn out to have a woman who knows herbs. It cannot turn out to have a major temple.

How the engine can help with that test (my suggestion):

- **What defines a place is settled once,** when the place is first described in any detail: its size, its landmarks and anybody famous there. After that, only ordinary things can be added.
- **Size sets a ceiling.** A village or an inn never gets a major temple or a renowned expert, whenever it is described.
- **A place only mentioned in passing is still open.** The brewery's "small town" has no details yet, so the DM may still decide what it is known for, within what a small town can have. The brewery's town passes, because the adventure mentions it from the start.

### Forgiving at low levels, less so later

The sharp change at level 4 is Zach's ruling. The numbers are my starting proposals, not book rules, for Muse and Zach to change.

| | Levels 1–3 | Level 4 and up |
|---|---|---|
| How far | Usually within a day | Often days away |
| Basic help (healer, inn, simple shop) | Expected in any town | Depends on the size of the place |
| Rare help (raising the dead, strong magic) | Possible in a town, on a good roll | Rarer, and mainly in cities |
| Price | Often a favor or a debt instead of gold | Full price is normal |
| A place first mentioned when it is needed | Allowed if it is not jarring | Allowed if it is not jarring, but rarer and with less to offer |

"Forgiving" here means **the world has more to offer**. It should not mean softer dice or canceled deaths. Help can still refuse, cost something or be too far away.

### What the DM must never add

- Anything that contradicts what is on record.
- A secret, or an answer to one.
- A new main villain or a replacement for the main job.
- Treasure, magic items or gold as part of a place.
- Anything only because the player says it is there. "I go to the temple" does not create a temple.

### Suggested order of work

| Step | What it gives | Size |
|---|---|---|
| **1. Places** | The DM can add a place and the party can go there. It is on record, stays the same and is remembered. The "use only these" rule is rewritten in the same step. | Medium |
| **2. Slower revival uses it** | After a death, companions may head for a place the story has already mentioned. | Small, after step 1 |
| **3. People** | Somebody met on the way is kept from that moment, belongs to a place and can be found again. | Medium |
| **4. Small jobs** | A new person can offer a minor job. It never replaces the main one. | Large |

**How serious is this?** Zach asked. I agree that it is major, and I would put it ahead of any new feature. The brewery's own job can be played as written. But the moment the player does something the chapter did not plan for, the DM either has to hold them back or describe a world the game forgets. Doing the unplanned is the point of having a DM. The other side of the picture is that the limits kept the AI from contradicting the record, so they need replacing with better ones, not just removing.

**Before play resumes, I recommend steps 1 to 3.** Places alone would give towns with nobody lasting in them, and a test of that would not tell Zach much. Small jobs can wait. Muse has the final word on the order.

**A cheap check first.** Before step 1, play about 20 scripted scenes with the real DM model, once with today's rule and once with a looser one. That shows whether the model holds back because of the rule or by habit, and whether it invents too much once allowed. With the paid voice this costs money, so it needs an agreed limit.

### Options I considered

| Option | For | Against |
|---|---|---|
| Add the town to the brewery chapter by hand | Smallest; fixes this one case | The DM still cannot build. The next gap needs another hand fix. |
| Only remove the rule | One line | The DM invents and the game forgets. Worse than today. |
| **DM proposes, engine records (recommended)** | Fixes the cause, uses a pattern that already works | More work, and the limits need tuning through play |

## Risks

- **Too generous.** The AI may offer help whenever asked. The limits and the engine's control over services are the answer. The numbers will need play to get right.
- **Clutter.** Many shallow places could pile up. Only nearby or relevant ones should be shown to the DM, and a count per chapter can be added if play shows it is needed.
- **Conflict with later chapters.** An added town could clash with one a later chapter brings in. The chapter builder would have to read what play has added.
- **Longer instructions.** More places mean more for the DM to read each turn. Only nearby or relevant ones should be included.

## Questions for Muse

1. Is "DM proposes, engine records" the right shape, or do you see a simpler one?
2. Do you agree that places and people should both be in before Zach plays again?
3. Are the limits in the level table sensible starting points?
4. Should the DM ever be *prompted* to add something, or only do so on its own? Zach wants to see whether it does so unasked. Prompting would hide the answer.
5. Is the live check worth its cost before the build, or should it be part of the gate? With play stopped, it is the only way to see the real DM before the build.
6. Is the "would we have heard of it already?" test clear enough to build from? The engine can check size and what is already settled. The rest is the DM model's judgment, and should be tested with scenes like Zach's two examples.
7. Is a count needed, meaning how many times per chapter the DM may add something at the moment of need? I suggest none to begin with: Zach's test and the engine's control over services should do the work. Record each one, and add a count only if play shows too many.

## Needs Zach's decision

Nothing is open right now. The three questions first asked here are answered under "Zach's direction".

Slower revival stays as it is for now, since nobody is playing. Until this job is built, a hero who dies in the brewery chapter will normally stay dead, whatever the DM would have done.

## Not checked

- How the live AI behaves. No model was called.
- Whether players have met this in real play. The copy of the live database I looked at holds no chapter campaign, so there was no played story to read.
- The Prelude, which has its own way of recording places and was not part of this.

## Evidence

- **Repo:** `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, read at `78e7d53` (v1.0.287).
- **The main rule:** last line of `chapterPromptBlock` in `server/services/campaignChapterService.js`; added in commit `176584f`.
- **The general rule on new characters:** "Scene integrity" in `server/services/dmPromptBuilder.js`. The list of new names is `formatAvailableNames` in the same file.
- **Moving only between the chapter's places:** `enterPlace` in `campaignChapterService.js`.
- **People saved at session end:** `saveExtractedNpcs` in `server/services/dmSessionService.js`.
- **People who join, and shops:** `server/routes/dmSession.js`; `createMerchantOnTheFly` in `server/services/merchantService.js`.
- **Promises to unknown people dropped:** the `PROMISE_MADE` handler in `server/services/consequenceService.js`.
- **The pattern to copy:** `server/services/selfKnowledgeService.js` and `lifeEventService.js`.
- **Slower revival's limit:** `openStage` in `server/services/slowRevivalService.js`.
- **The demonstration** ran once, on a throwaway database, through the real turn route with a scripted DM reply. It is not a stored test. The live database was not touched.
- **Cost:** no paid model calls. Session cost is not measurable from here.

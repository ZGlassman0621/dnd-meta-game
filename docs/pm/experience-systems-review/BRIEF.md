# Brief — experience-systems-review: experience is earned in play, totaled at session end, paid once

**Run this job on Opus 5.6.** The rules Zach settled are simple; the risk is in the existing payment paths — encounter values are recorded in the engine and nobody has verified whether they are paid, session-end scoring exists from October, and a double-pay or a silent per-kill payment would undo the design. Audit plus prompt truth plus payment plumbing is Opus work, not a bounded fix.
**Placement:** this file goes in the repo at `docs/pm/experience-systems-review/BRIEF.md`. Your report goes at `docs/pm/reports/experience-systems-review-REPORT.md`.
**Working copy:** `D:\DnD Meta Game` on Zach's PC. Pull the working branch first (`git pull origin phase-4-hybrid-combat`). Never build on main; it is stale. Combat and loot jobs are committed (loot death-tax follow-up built 2026-12-24, version 1.0.305 per its report) — verify you are on top of them before starting, and say the start commit in the report.
**Read first:** `docs/pm/HANDOFF.md` (brief format, build rules), then this brief in full. If this brief contradicts the live build, stop and say so in the report — do not guess past it.

## Goal (in play)

Experience represents lived experience, not kills. Sneaking past the goblins, bribing the guard, talking the captain into surrender, finding the hidden shrine, surviving the blizzard — all earn. During the session the engine keeps a log of what the party accomplished, each entry valued by how hard it was for their level. At session end the log is read back with explanations and the total paid once, to the player character and each companion in full. Leveling happens between games. A failed session still pays for what was survived and learned; it misses the quest-completion bonus. Heroic Inspiration is awarded on the spot for great play.

This is one job. You may phase it internally, but you must not drop items. Anything you cannot finish is named in the report as not done, with why — never silently dropped. Where this brief says a number is Zach's, it is not yours to change. Where it says propose, propose in the report and build the narrowest safe default only if the brief says to.

## Background

### Where this comes from

MVP systems review, experience section, 2026-12-24: Zach answered EQ1–EQ8 below, several by supplying research he had gathered and endorsing it. Earlier settled ground is restated in section A and is not re-opened. Combat and loot are built; this brief builds on them, it does not redo them. Level-up choices themselves belong to the later level-up section — this job pays experience and records that a level is owed; it does not build the level-up flow.

### The tension this section settled

Two settled pieces pointed in different directions: October's pure session-end scoring across categories (combat, exploration, quests, discovery, social), with no per-kill experience and no challenge-rating table feeding the award; and the convention Zach quoted 2026-12-23, where the math is done per encounter and totaled at session end. EQ1 resolves it: **per-accomplishment benchmark values, logged during play, totaled and read back at session end.** The October categories survive as the kinds of accomplishment the log records, not as a separate scoring formula. If the live build still contains an October category-scoring path, audit it (below) and reconcile it to this shape — do not leave two systems paying.

### Known unknowns — audit first, verify current state, do not assume

Your first phase is an audit that states, with evidence, how experience is paid in the live build today:

1. **Are recorded encounter values paid?** Encounter values exist in the engine (25 per rat in the combat scenes). State whether any path pays them — per kill, per encounter, at session end, or never. Per-kill payment, if it exists, is a fault: kills give no experience by themselves; defeating, bypassing, or talking past an encounter is the accomplishment.
2. **Double-pay.** November's return-loop fixes reportedly made the session-end award the only payment for the player character, companions paid once, failed score retried at next session start without blocking play. Verify each claim in live code. Any second path (session-end list applied on top of in-play grants, Dungeon Master narration granting experience, quest hand-in plus session log both paying the same accomplishment) pays once after this job.
3. **October category scoring.** Does a session-end scorer across combat/exploration/quests/discovery/social still exist, with not-applicable categories and a breadth bonus? State what it computes and whether it pays. Reconcile to EQ1's benchmark log; if removing it loses the breadth idea, report that as a proposal (section G), do not silently keep both.
4. **Companion rates.** Present full, away on a task half, absent one-fifth (settled, section A). Verify the engine actually distinguishes present/away/absent, and that a companion joining mid-session or leaving early is handled by a stated rule, not an accident.
5. **Inspiration.** Heroic Inspiration spending was ruled in combat (any die after rolling, must take the reroll, one held, overflow pass-along, immediate call). Audit how it is earned today — if the Dungeon Master never awards it, or awards it by narration only, that is the gap EQ7 closes.

Report the audit per item: still present / already correct (cite commit or code) / partially present. Fix what is present. Root-cause, do not reword: if the engine or the Dungeon Master attempts a payment it should not attempt, find why it attempted it.

## What to build

Suggested phases: (1) payment audit + single-payment guarantee; (2) session log and benchmark valuation; (3) session-end read-back and award; (4) companion rates and joining level; (5) inspiration awards; (6) prompts/UI truth pass.

### A. Settled ground (restated — build to it)

1. **Totaled at session end; leveling between games** (Zach, 2026-12-23). No mid-session level-up, no per-encounter payout screen interrupting play.
2. **No experience for time played by itself** (Zach, 2026-10-18): a short session fighting a god can out-earn a long ruin crawl.
3. **Companion rates:** present earns the full award; away on a task, half; absent, one-fifth.
4. **Paid once.** The session-end award is the only experience payment. A failed scoring/award step is retried at the next session start without blocking play, and the retry cannot double-pay.
5. **Pace check, not a formula** (October): levels 1–3 in 1–2 sessions, 4–7 in 2–3, 8–10 in 3–4, 11–14 in 5–7, 15–25 in 8–12, 26–50 in 13–15. EQ8's numbers (below) run slower than this at mid levels; Zach accepted the benchmark shape knowing that. Do not bend benchmark values to hit the October pace. Report a pace simulation (section G) so the gap is visible, not hidden.

### B. Zach's experience rulings as requirements (2026-12-24)

**EQ1 — Benchmark log, totaled at session end.** Non-combat solutions earn equally with combat: sneaking past, bribing, surrender talked out of a captain all pay what killing would have paid. Valuation uses Dungeon Master's Guide encounter-difficulty benchmarks for the party's level (Easy / Medium / Hard / Deadly) as the ruler — no invented numbers:
- Bypassed combat (stealth, bribe, surrender): the same experience as defeating those monsters.
- Social encounters and negotiations (magistrate, guild boss, hostile tribe): Medium or Hard for their level.
- Exploration, traps, discovery (disarming a lethal trap, surviving a storm, uncovering a major lore secret): Easy or Medium.
- Quest completion (major arc or contract finished): a Hard or Deadly bonus, on top of what the doing earned.
During the session the engine keeps a **session experience log**: one entry per accomplishment ("Ambush on the road — 3 bandits", "Convinced the guard captain to waive the inheritance tax", "Found the hidden smuggler's cove", "Survived the mountain blizzard"), each with its difficulty call and value. The log is engine record, written when the accomplishment happens, not reconstructed from narration at session end. The Dungeon Master proposes entries and difficulty through the engine's markers; the engine validates and records. An accomplishment pays once — the same ambush cannot be logged twice under two descriptions.

Per-character benchmark cheat sheet Zach supplied (levels 1–20). **Verify every value against the Dungeon Master's Guide encounter thresholds before wiring; if the book differs, the book wins and the difference is reported.** Values are per character (EQ8).

| Level | Easy | Medium | Hard | Deadly |
|---|---|---|---|---|
| 1 | 25 | 50 | 75 | 100 |
| 2 | 50 | 100 | 150 | 200 |
| 3 | 75 | 150 | 225 | 400 |
| 4 | 125 | 250 | 375 | 500 |
| 5 | 250 | 500 | 750 | 1,100 |
| 6 | 300 | 600 | 900 | 1,400 |
| 7 | 350 | 750 | 1,100 | 1,700 |
| 8 | 450 | 900 | 1,400 | 2,100 |
| 9 | 550 | 1,100 | 1,600 | 2,400 |
| 10 | 600 | 1,200 | 1,900 | 2,800 |
| 11 | 800 | 1,600 | 2,400 | 3,600 |
| 12 | 1,000 | 2,000 | 3,000 | 4,500 |
| 13 | 1,100 | 2,200 | 3,400 | 5,100 |
| 14 | 1,250 | 2,500 | 3,800 | 5,700 |
| 15 | 1,400 | 2,800 | 4,300 | 6,400 |
| 16 | 1,600 | 3,200 | 4,800 | 7,200 |
| 17 | 2,000 | 3,900 | 5,900 | 8,800 |
| 18 | 2,100 | 4,200 | 6,300 | 9,500 |
| 19 | 2,400 | 4,900 | 7,300 | 10,900 |
| 20 | 2,800 | 5,700 | 8,500 | 12,700 |

Guidance from the supplied material: Easy = minor discovery, simple trap/hazard; Medium = solid social win, dangerous hazard/trap; Hard = major negotiation/diplomacy, multi-step or planar puzzle; Deadly = quest/arc finale, life-or-death survival, kingdom-level crisis. Difficulty is judged for the party's level: the same ambush is worth less to a stronger party, and the benchmark row follows the character receiving the award where levels differ (companions one level behind use their own row — verify this reading in the report if the engine instead uses party level; do not silently pick).

**EQ2 — Failure still earns.** A failed session pays in full for everything survived, overcome, or learned: enemies defeated or driven off, obstacles and traps overcome, exploration earned before things went sideways. Surviving a retreat or capture is itself an accomplishment (Easy or Medium). What failure misses: the quest-completion bonus (hostage died, dungeon abandoned — and likely the client's gold, which is loot's record, not this job's), and unfinished fights pay nothing until finished — monsters fled from grant no combat experience, but the party can earn it later by returning and finishing the job. The log shows this honestly: entries for what was earned, no entry for what was not, and the read-back can say so in the Dungeon Master's voice.

**EQ3 — Companion joining level.** A new companion joins **one level behind the party** (at party level for a 1st-level party). Their experience total is set to that level's floor; from there they earn by the section A rates. No catch-up multiplier was ruled — do not invent one. Heir starting level is a different question, deferred to the level-up section; do not settle it here.

**EQ4 — The log is shown, with explanations.** At session end the player sees the log read back: each accomplishment, why it earned, its value, and the total — a mini-recap of what they did, in the Dungeon Master's voice over engine truth. Not a bare number. Companion awards (full/half/one-fifth and why) are part of the account. If a level is now owed, the read-back says so; the level-up itself happens between games (section A) and its choices are the level-up section's job.

**EQ5 — No-danger sessions earn a small social payout.** A beach episode, wedding, or shopping session earns **one Easy or Medium encounter's worth** of experience (EQ5b: Zach picked this route over inspiration-instead or setup-experience-next-session). Zero risk does not yield dragon-slaying rewards, and roleplay does not earn zero. The log entry names what moved the campaign forward (alliances forged, rumors gathered, plans made). This is a floor for a session that happened, not farmable: repeated pure-shopping sessions with no stakes, checks, or movement are the Dungeon Master's call to log at Easy or not at all — propose the guardrail in section G, build the narrowest safe default.

**EQ6 — Level 20 is the MVP cap.** Zach: "For MVP, I'd be amazed if we manage to get past level 5. It isn't intended to go further than that. Let's list Level 20 as the cap for MVP." Experience past the level-20 threshold is recorded (the forever game may lift the cap later) but grants no level above 20 in MVP, and nothing breaks at the cap: log, award, and read-back all still work.

**EQ7 — Heroic Inspiration is awarded on the spot.** The Dungeon Master awards it for great roleplaying (playing to flaws and ideals, a suboptimal choice that fits the character), heroic risk-taking and self-sacrifice, and creative problem-solving (the kicked brazier). Awarded when the moment happens, in the Dungeon Master's voice, engine-recorded — not banked to session end, not narration-only. Species/feat automatic grants (2024 Human, Musician) work as written. Spending stays as ruled in combat: any die after rolling, must take the reroll, one held at a time, overflow passes to a teammate, called immediately. Companions can hold and spend it as people. The award must be selective enough to mean something; if the engine needs a cadence guardrail, propose it (section G) rather than inventing a quota as the rule.

**EQ8 — Full award to everyone, no division.** The benchmark value is per character: the player character and each present companion receive the full total; it is not split among the party. Numbers checked with Zach 2026-12-24: at roughly three Medium accomplishments a session, full award gives level 1→2 in 2 sessions, 2→3 in 2, then about 5 sessions per level; split four ways would give 8 sessions early and about 20 per level later. Away/absent companion rates (section A) still apply on top of the full award.

### C. Cross-cutting constraints

- **One authoritative record.** Every log entry, difficulty call, value, award, and inspiration grant exists once in the record. Narration uses only what exists. No double-pay, no silent grants, no experience from a sentence.
- **Player hears only the Dungeon Master's voice**; the Dungeon Master hears the engine as absolute fact. The read-back is Dungeon Master voice over the log; no engine announcement lines, no hidden difficulty numbers beyond what the log itself shows the player.
- **Nothing mechanical is narration-only.** Log entries, awards, companion rates, joining level, cap, inspiration — engine-applied or not claimed.
- **Failure always has a reason already true in the world** (the missed bonus, the unfinished fight) — EQ2's honesty is part of the design, not a consolation message.
- **Homebrew separate from 2024 rules with source tags**; 2024 wins except where Zach's rulings say otherwise (benchmark-log valuation and full-award-no-division are tagged house rules).
- **Fix-as-you-find-it:** same defect in a sibling path gets fixed in this job and reported. Do not over-engineer rare edges; name known edges in the report.
- **Adventure independence holds:** experience rewards what the party did, never steers what the adventure is about. The log must not become a checklist the Dungeon Master plays toward.

## Out of scope

- Level-up flow and choices (level-up section). This job records that a level is owed.
- Heir starting level (level-up section). EQ3 is companion joining level only.
- True crafting, full downtime, Bastions (post-MVP, loot rulings).
- Grid/map (post-MVP, combat ruling).
- The 167 narration-only reactions (their own job). Do not fold them in.
- Spare the Dying engine effect, Bane player d4 ask, Slow leftovers (combat follow-up open edges) — not experience; leave for their job unless an experience path directly collides, and say so if it does.
- Test-data purge, feelings decay, creator fence, slower revival, client audit fixes — wider queue, not this job.
- Item experience / dynamic item growth: dropped in favor of loot's story-beat upgrading (Zach kept that default 2026-12-24). If any item-XP path exists, report it; do not wire it.

## Acceptance criteria

In play, on a throwaway database, each demonstrable:

1. Fight won, session ends: log shows the ambush entry with difficulty and value; total paid once to player character and each present companion in full; no experience arrived during the fight or per kill.
2. Same encounter bypassed by stealth, bribe, or surrender: same value as defeating it.
3. Social win and discovery logged at Medium/Hard and Easy/Medium shapes; quest completion adds its Hard/Deadly bonus entry; hand-in does not pay the bonus a second time.
4. Failed session: survived/overcome entries pay in full, retreat/capture entry present, no quest bonus, unfinished fight unpaid — and paid later when the party returns and finishes it.
5. Session-end award retried after a forced failure: paid once, not twice, play not blocked.
6. Companion away on a task receives half; absent receives one-fifth; read-back explains each.
7. New companion joins a level-5 party at level 4 (level-1 party: level 1), experience at that level's floor, then earns normally.
8. No-danger session earns one Easy/Medium social entry with a named reason; it does not earn more.
9. Character at level 20 earns and records experience past the cap; no level 21, nothing breaks.
10. Heroic Inspiration awarded on the spot for a qualifying moment, engine-recorded, spendable per combat ruling, overflow pass-along works; automatic species/feat grants work.
11. Read-back shows every entry with explanation and value, companion accounts, total, and level-owed notice where true — Dungeon Master voice, numbers matching the record exactly.
12. Benchmark values in code match the verified Dungeon Master's Guide thresholds; any difference from Zach's supplied table is reported with the book value used.

## Verification

- **Prove a throwaway database before running any suite or live scene.** On 2026-12-22 suites wrote to the real database. Six test-era backups must never be restored from. State the proof in the report.
- Run touched suites to green yourself; Zach runs the full gate — never claim it. New/changed behavior gets tests; test asserts on rolled or judged outcomes model every branch (failure, retreat, retry, cap). Static-check named imports against actual exports; `node --check` proves syntax only.
- **Live scenes on the main voice, throwaway database, spend-verified** so a silent offline fallback cannot fake a pass. **Cost cap $2**; stop and report rather than spend past it. Cover at minimum: a session with a fight plus a non-combat accomplishment through to the read-back; a failure/retreat session end; an inspiration award in play. State spend against cap in the report.
- **Secret-leak check every prompt change** — no secret, hidden difficulty, unlogged value, or engine-internal wording reaches the player; the log the player sees is the log that pays. Report the result.
- Audit section first in the report: the five audit items, each with current-state evidence, before build results.

## Decisions already made

All of sections A and B. In particular, do not re-open: session-end totaling; benchmark-log valuation over category scoring; non-combat equal to combat; failure earns, bonus missed; companion joining one level behind; log shown with explanations; no-danger social payout; level-20 MVP cap; inspiration on the spot; full award, no division.

### G. Open implementation details — propose, do not settle

Propose these in the report with a recommendation; build only the narrowest safe default where stated, and label it a default awaiting Zach:

1. **Pace simulation.** Using the verified benchmarks, simulate sessions-per-level at plausible accomplishment mixes (e.g. three Mediums; two Mediums + one Hard + quest bonus) for levels 1–10, against the October pace table. Report the gap; do not bend values to close it.
2. **Breadth bonus.** October rewarded sessions touching more kinds of play. Does the benchmark log need it, or does logging every kind already do the work? Recommend; build nothing unless it already exists and would otherwise double-pay.
3. **No-danger guardrail.** What stops farming Easy social payouts by staying in town? Narrowest safe default only.
4. **Inspiration cadence.** Any guardrail against awarding it every scene or never? Recommend; the Dungeon Master's judgment is the rule, a quota is not.
5. **Difficulty-call disputes.** The log is shown with explanations — can the player question a difficulty call in the pre-session meeting, and does the record ever change after payment? Recommend; build no post-payment editing without Zach's word.
6. **Mid-session join/leave rates.** Companion present for part of a session: full, half, or pro-rated by entries present for? State what the audit found and recommend.

## Report requirements

`docs/pm/reports/experience-systems-review-REPORT.md`, HANDOFF §3 format, plus:

- Start commit, branch, version; throwaway-database proof.
- Payment audit (five items, evidence each) before build results — including plainly whether encounter values were being paid, and by which path.
- Per-ruling table: EQ1–EQ8 and section A items — built / verified already / partial / not done, with why.
- Benchmark verification: table as wired vs Dungeon Master's Guide, differences named.
- Suite results (files/assertions), live scenes with transcripts or summaries, spend vs $2 cap, secret-leak check result.
- Section G proposals, clearly labeled proposals for Zach, never as his rulings.
- Known edges left, named plainly.
- Whether anything is committed/pushed — state it; do not assume.

## Addendum 2026-12-24 (Zach)
Levels 1-2 quick 1-2 sessions, level2 after first, level3 after 1-2 more; levels3-5 3-5 sessions. Round totals clean; bump quest bonus if just shy on dramatic high. Governs over October pace.

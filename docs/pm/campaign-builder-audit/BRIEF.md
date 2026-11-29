# Brief — campaign-builder-audit: pull the original campaign-building system, in full

## Understanding (required in your report, §3 format)

State what this job is in play terms before you start: the game must one
day build its own campaigns from inside the single local model, and before
anyone redesigns that system, this job pulls everything the original
campaign-building system actually does today — what goes in, what comes
out, what the Dungeon Master reads in play, and where it falls short — so
the redesign starts from evidence, not memory. Name anything in the live
code that disagrees with this brief.

## Goal (in play)

No player-facing change. The deliverable is a complete, evidence-backed
picture of the original campaign-building system, so Zach and the PM can
design a much better one on top of what already works. Zach's words
2026-11-29: "This is how we did it initially and it was *fine*, but it
could have been better. Let's have Claude Code go into the system files
and pull what we did originally for this system and we'll try to build
something much better this time."

## Background

Settled decisions this job works under — do not re-decide them:

- **Campaign building must live in the single in-game model** (Zach,
  2026-11-29). The game cannot rely on an outside model building
  campaigns and handing them to the AI Dungeon Master. For the MVP,
  constraints or an outline are acceptable scaffolding; the end state is
  the AI Dungeon Master building a structured campaign on its own.
- **Claude is out of the game entirely** (Zach, 2026-11-13). No part of
  the game calls Claude or needs an Anthropic key. The model is
  gemma4:12b, offline on the PC. Claude Code is builder only.
- **Campaign-plan generation is a normal player path and must work**
  (Zach, 2026-11-13, corrected answer).
- **Build a DM system; don't ask the AI to be a DM** (Zach, 2026-10-19).
  System-rolled outcomes over model vibes. Catalogs over invention.
  Validators over hope. The redesign will follow this principle; this
  audit measures the original system against it.
- **The MVP campaign vehicle is under reconsideration.** Embervale was
  the MVP campaign; on 2026-11-29 Zach proposed using the pre-written
  one-shot *A Most Potent Brew* as the starting point instead. Not
  decided. This audit must not assume either campaign's content.

What the PM's notes say exists — verify every line against the live
code; where the notes are wrong, the code wins and the report says so:

- A campaign-plan service (named in earlier briefs as
  `campaignPlanService.js`) ported to the local model in the
  local-model-only job, with a route and a client page
  (`CampaignPlanPage.jsx` in earlier briefs).
- A live check (2026-11-15) generated two plans end to end on
  gemma4:12b through the real route. Its findings, from the PM's state
  note: usable skeleton; continuity slips; cross-references to
  undefined places and people; stock names; near-identical companion
  trios; no level or difficulty guidance; the parser never fails (a
  silent "Untitled Quest" fallback); the planning prompt hardcodes
  "Year: 1350 DR" and the import default year is 1350; the model
  invented a `generated_at` date. Confirm, correct, or refute each one
  from the live code and the live-check report in the repo.
- Play is gated on a campaign existing (the campaign-at-creation fix):
  the Dungeon Master does not spin up a campaign mid-play.

## What to pull (audit only — no product code changes)

Work on the live branch. Confirm it first and state it in the report:
branch name, head commit, and the version at head. `main` is stale —
never audit it.

Search contents, not filenames. For every claim, give the file and
line. Name the search patterns and directories you covered, including
searches that came up empty — "no imports of X found on branch Y" is a
finding; "X is dormant" is a conclusion you have not earned.

Pull all of the following:

1. **The call chain, end to end.** Every entry point a player or the
   game can reach: client page or component → route → service → model
   call (which role, which model, what parameters) → parser → storage
   → import/seeding → what the Dungeon Master prompt reads in play.
   Follow imports and callers; a service with no caller on the live
   path is built but not shipped, which is a different fact from
   broken. Draw the chain in text in the report.
2. **Inputs.** Exactly what the generator takes: a seed, a form, a
   campaign row, a character, free text? What is required, what has
   defaults, and where each default lives (file:line). Include the
   hardcoded year and any other hardcoded era, region, or faction
   context, quoted verbatim.
3. **The prompt, verbatim.** The full planning prompt as the code
   assembles it, in an appendix. If it is built from pieces, show the
   pieces and one fully assembled example. Note its size (characters
   or tokens, as measurable) and what context it assumes.
4. **The output format.** The schema or shape the model is asked for,
   field by field: chapters, scenes, quests, non-player characters,
   companions, places, hooks — whatever exists. For each field: who
   fills it (model, code, or default), and whether anything validates
   it. Include the parser's behavior on malformed output, including
   every silent fallback, quoted.
5. **Storage and import.** Tables, migrations, and columns the plan
   lands in; how a plan becomes a playable campaign (what rows get
   seeded — merchants, non-player characters, quests, places — and
   what does not); what happens on re-generation or re-import.
6. **What play actually reads.** Which parts of a generated plan reach
   the Dungeon Master prompt during a session, and in what slice (the
   whole plan, the current chapter, a summary?). What never reaches
   play at all. File:line for each reader.
7. **Level and difficulty.** Any level banding, encounter budgeting,
   experience guidance, or difficulty scaling in generation — or its
   confirmed absence, with the searches that establish it.
8. **Companions and non-player characters.** How generated companions
   and non-player characters are produced (model-written, template,
   system-rolled), whether hidden agendas or knowledge flags are
   attached to generated people, and whether generated secrets carry
   any reveal budget. Evidence per claim.
9. **History.** `git log` for the files above: when the system was
   first built, what the local-model port changed, and what has
   changed since. One short timeline, commit hashes included. This is
   the "what we did originally" Zach asked for — original shape first,
   then what the port kept, dropped, or altered.
10. **Tests and prior evidence.** Every test and live script covering
    this system, what each actually proves, and the live-check report
    in the repo (`docs/pm/reports/` — find its exact path): its two
    sample plans in full, or a precise pointer (path + hash) if they
    are too long for the report body. Do not run a new live generation
    unless a named question below cannot be answered without one; if
    you run one, report it verbatim with input, latency, and token
    counts.
11. **Gap assessment against the 2026-11-29 requirement.** For each
    element of the target shape, mark present / partial / absent, with
    evidence: (a) a system-rolled skeleton (chapters, level bands,
    budgets, quest slots decided by code); (b) slot-by-slot filling in
    small calls; (c) validators with a repair loop (names and places
    must exist, monsters/spells/items from catalogs, checks in band,
    quests with beginning/middle/end and a refusal branch, secrets
    with knowledge flags and a reveal budget); (d) rolling generation
    (next chapter built from what actually happened); (e) era/region
    taken from the campaign, never hardcoded. This section names gaps
    only — it does not design the replacement.
12. **Reuse candidates.** What parts of the original system are worth
    keeping as-is in a redesign, each with its evidence and its known
    limits. One line per candidate. No redesign proposals beyond this
    list.

## Out of scope

- No product code, prompt, schema, or test changes. No migrations.
- No redesign, no new brief for the replacement system, no fixes —
  including for the hardcoded year. Findings only; fixes ride in
  later jobs the PM briefs from this report.
- No changes to campaign content (Embervale, *A Most Potent Brew*, or
  any other). This job audits machinery, not story.
- The knowledge-flag / secret-holding build is a separate queued job.
  Report whether generated content touches it; do not build it here.

## Acceptance criteria

- Every numbered item above answered with file:line evidence, or
  reported as not found with the search patterns and scope that
  establish it.
- The prompt appendix is verbatim from the live code at the audited
  head commit.
- The gap assessment covers all five elements (a)–(e), each marked
  present / partial / absent with evidence.
- Full `npm test` run by you on the PC and reported. Nothing in the
  app changes in this job, so green is expected; any red is reported
  exactly, with what it means.

## Verification

Run the full `npm test` yourself. Report files green/total and
assertions passed/failed. If a test pins a document path this job
adds, say so in the report. Never claim a gate — only Zach's run
gates.

## Report

`docs/pm/reports/campaign-builder-audit-REPORT.md`, in the §3 format
from `docs/pm/HANDOFF.md`, plus the job-specific sections above (call
chain, prompt appendix, gap assessment, reuse candidates). Place this
brief at `docs/pm/campaign-builder-audit/BRIEF.md`. Push both to
GitHub on `phase-4-hybrid-combat` and cite the commit hash in the
report. Every claim carries its evidence (file:line, hash, or test
count); a claim without evidence is reported as unverified, not as
done. Never credit Zach for code or tests.

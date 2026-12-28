# Brief — claude-md-audit: audit the builder instructions file for cutting

**Run on Opus 5.6.** This is judgment work: telling load-bearing
instructions from stale, duplicated, and merely historical text, where
a wrong cut changes how every future build behaves.

## Why

`CLAUDE.md` is 102,492 bytes (measured 2026-12-28, three-safety-hooks
report). It loads into builder sessions and costs context before any
work starts, on every job. Two audits on 2026-12-28 (Claude Code Setup
plugin, run by Zach) flagged it. It also does not mention the three
safety hooks installed the same day. Zach approved a one-time audit
focused on cutting.

**This job is report-only. Edit nothing.** No changes to `CLAUDE.md`,
no other file changes, no plugin installs. The output is a report
Zach and the PM use to decide cuts; a later job makes approved edits.

## What the audit must produce

1. **Full inventory.** Every top-level section of `CLAUDE.md`, with
   its size in bytes. The section sizes must sum to the file size;
   state the file size and hash you audited.
2. **Classification of every section**, one of:
   - **Keep as-is** — load-bearing for builder behavior.
   - **Compress** — needed, but sayable in far fewer words. Give the
     estimated size after compression and what wording carries the
     load.
   - **Move out** — reference material that does not need to load
     every session. Name where it should live (an existing doc under
     `docs/pm/` or a new one) and the one-line pointer that stays.
   - **Cut** — stale, superseded, duplicated elsewhere, or historical
     narrative with no builder-behavior effect. Cite the evidence:
     the live code, doc, or later instruction that supersedes it.
   - **Stale or wrong** — text that contradicts the live build.
     Quote it, state what is true now, cite the source. The missing
     safety-hooks mention is one known instance; find the rest.
3. **Duplication map.** Where `CLAUDE.md` repeats `docs/pm/HANDOFF.md`,
   briefs, or itself, name both locations and say which copy should
   be the surviving one and why.
4. **Load-bearing list.** The instructions that must survive any cut
   because removing them changes builder behavior on safety, data,
   spend, or process. For each, one line on what breaks without it.
   Expect this to include database safety, test-running rules, the
   gate, model/spend rules, and report conventions — verify against
   the file rather than assuming.
5. **Proposed slim outline.** The section list of a cut-down
   `CLAUDE.md`, with estimated size per section and a total. State
   the saving against 102,492 bytes in bytes and percent, and what
   the saving is worth per session in rough token terms, labelled
   as an estimate.
6. **Risks of cutting.** For each proposed cut or move above a
   trivial size, what could go wrong and how the PM would notice.
   No cut is recommended without its risk stated.
7. **Questions for Zach.** Anything whose keep/cut call is his —
   rule-shape, process, or preference — listed as plain questions,
   separate from recommendations. Do not decide these in the report.

## Method fences

- Read the live build before calling anything stale. A claim of
  "superseded" needs the superseding source named; a claim of
  "duplicated" needs both locations named. No classification from
  memory of how the project used to work.
- **Deeper pass (standing rule, Zach 2026-12-26):** when the first
  pass finds stale or duplicated material, run a deeper pass for
  more of the same kind before reporting. The report states what
  the deeper pass covered.
- Do not recommend adding new instruction text except the safety-
  hooks mention and pointers replacing moved material. This audit
  cuts; it does not grow the file.
- Do not install the claude-md-management plugin or any other
  plugin for this job. Audit directly.
- Targeted reading only; no test runs are needed for a report-only
  job, and no version bump.
- If the brief contradicts the live build, stop and report the
  contradiction instead of working around it.

## Acceptance

- Report at `docs/pm/reports/claude-md-audit-REPORT.md`, pushed to
  the live branch.
- Every section of `CLAUDE.md` appears in the inventory with a size
  and a classification; sizes sum to the audited file size.
- Every cut, move, and stale claim cites its evidence.
- Load-bearing list, slim outline with totals, per-cut risks, and
  Zach's questions are all present.
- `CLAUDE.md` and every other file are byte-identical before and
  after; the report states the hash proving it.
- The report file is the report. Chat gets a short summary and the
  report path.

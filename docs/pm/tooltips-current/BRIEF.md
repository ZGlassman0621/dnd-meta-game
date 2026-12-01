# Brief — Current tooltips document (extraction only)

## Understanding (required in your report, §3 format)

State what this job is in play terms before you start: one document holding every tooltip a player can currently meet in the app, word for word, so an external rewrite pass can work from it. Name anything in the live code that disagrees with this brief.

## Goal

Produce a single document listing **every tooltip that currently exists in the app**, extracted from the live code at head (v1.0.232). No tooltip text is changed, nothing is removed, no code is edited — this job only reads and writes the document.

## Scope

- **Creator:** the 44 kept tooltips and 4 hover texts from the tooltip rewrite, plus the glossary marks (damage types and weapon properties) where they appear.
- **Everywhere else:** the 113 non-creator tooltips from the tooltip report's inventory (`docs/pm/reports/tooltip-rewrite-REPORT.md`, section "Non-creator tooltips (item 5 — surveyed, not changed)").
- Extract from the live code, not from the report. Use the report as a cross-check and flag every difference (a tooltip in the report but not in code, in code but not in the report, or with different text).

## For each tooltip, record

- Where it appears: screen or creator stage, and the component file.
- What it attaches to: the label or element the player hovers or taps.
- The current text **exactly as written**. For dynamic text (templates with variables), give the template with its variables named, plus one rendered example.
- Where the tooltip sits beside a page description, include that description too, so a rewrite does not duplicate it.

Group the document by screen/stage in the order a player meets them. Open the document with a short header: the counts per group, and the rewrite standard — the immersion rule confirmed and scoped by Zach 2026-11-29 (player-facing copy shows the rules the player needs where they are necessary, in full; it never shows provenance, ruleset labels, or computing language).

## Deliverables

- `docs/pm/tooltips-current/TOOLTIPS.md` — the document itself.
- `docs/pm/reports/tooltips-current-REPORT.md` — a short report: method, counts per group, anything that could not be extracted verbatim and why, and every difference from the tooltip report's inventory.

## Fences

- Extraction only. No tooltip text changed, nothing removed, no code edits beyond the two documents above.
- Gate: full `npm test` green expected (nothing in the app changes; if a test pins document paths, say so in the report).

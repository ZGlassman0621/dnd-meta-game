# Brief — Character creator interface redesign

## Understanding required
Open the report with an Understanding section: solo D&D 2024 game, one human
player, AI Dungeon Master/companions/enemies. This job restyles and reflows
the character creator to Zach's chosen design; it changes no rules, data, or
mechanics.

## Source design
`creator-redesign-2026-12-10.html` (md5 b948cdec0d61d4ebf5b07fdac1a7f86c),
Zach's pick from Claude Design's options, couriered with this brief. Seven
sections: 1 Origin, 2 Class, 3 Past, 4 Abilities and skills, 5 Spells,
6 Gear and story, 7 Review. Match its layout, flow, spacing, color, and
what-stays-visible/what-folds behavior. Where the design and the live
creator disagree on content, live content wins and the design governs
presentation; list every such conflict in the report.

## Hard rules
- Presentation only: no rule, catalog, validation, or data change. Every
  existing field, picker, gray-out, and refusal keeps working exactly as now.
- Immersion: player-facing copy shows rules in full where necessary; never
  ruleset labels, provenance, or computing language.
- Descriptors sit directly under each heading/question; tooltips only for
  gameplay effects and rules.
- Never silently truncate player-written text.
- Grayed-out options stay visible and disabled, never hidden.
- Allies, Enemies, Organizations, Other notes, Build, and appearance fields
  remain, with appearance required.

## Acceptance
Existing creator suites green; a field-by-field checklist in the report
proving nothing was dropped; screenshots or a description per section
against the design; any design/live conflict named with the resolution.

## Process
PC working copy at D:\DnD Meta Game\dnd-meta-game. Check out
phase-4-hybrid-combat and pull latest first; confirm pulled version in the
report. Run only touched suites. Report to
docs/pm/reports/creator-interface-redesign-REPORT.md. Place this brief at
docs/pm/creator-interface-redesign/BRIEF.md. Commit and push.

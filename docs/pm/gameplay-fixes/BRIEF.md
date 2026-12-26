# Gameplay fixes — brief
Run on Opus 5.6. Pull phase-4-hybrid-combat.
1. Remove Prelude from MVP (Zach 2026-12-26): disable/remove player-facing Prelude flow, keep Session 0, calendar 1 Hammer -360. Keep data/backend harmlessly if removal risks breakage, report.
2. Player dice: another deeper pass, find every place game rolls for player character (only hidden Perception bank allowed), close all.
3. Two requests one message getting "That I do not know" older guard: find all such guards, close them so multi-request handled.
Standing rule: when pass finds obvious errors corrected, run deeper pass find additional and fix.
Throwaway DB, touched suites, live cap $3, leak check. Report docs/pm/reports/gameplay-fixes-REPORT.md commit not push.

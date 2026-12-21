# BRIEF — Campaign start flow: from finished character to playing

**Place this brief at:** `docs/pm/campaign-start-flow/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-start-flow-REPORT.md`
**Run on Opus** — flow, session start, and a server error; the seams are where this breaks.

## Goal (in play)

You finish your character and the game takes you into play. No dead
end, no "no campaign plan yet," no old interface from another era of
the build. A new player who has never seen the game reaches the
first scene without asking anybody how.

## Background

Zach's first play test, 2026-12-20:

- After finishing a character he was dumped to the pick-your-character
  screen with no flow showing where to go next. Clicking Play said
  "no campaign plan yet" — not descriptive of how to move forward.
  Old UI comes through throughout this path.
- Errors on campaign creation: `net::ERR_EMPTY_RESPONSE` on
  `/api/character/44/parsed-backstory/parse`; "Backstory parsing
  failed, continuing: TypeError: Failed to fetch" in
  `CampaignsPage.jsx` `handleCreateCampaign`.
- The DM session starts into the old UI in 1492 DR. Fine for testing,
  must be fixed before this is officially an MVP: the MVP starts at
  A Most Potent Brew in its era, in the current interface.
- Kimi timeouts when the player doesn't reply in a fixed time:
  main voice attempt 1/2 and 2/2 `KIMI_TIMEOUT: no reply within
  120000 ms`, then fallback unreachable. A player thinking, reading,
  or away from the keyboard must not break the session.

## What to do

1. **The path from finished character to first scene.** Finished
   character → campaign start → pre-session meeting → play, in the
   current interface, with every step's next action obvious.
   "No campaign plan yet" and any sibling dead-end message either
   becomes impossible on this path or says plainly what to do.
   State what the path is now, step by step, in the report.
2. **Backstory parse error.** Diagnose the empty response on the
   parse route (server crash? timeout? unhandled throw?) and fix
   the cause. Campaign creation must not depend on a parse that can
   silently fail; if parsing is optional, its failure must be
   invisible to the player and logged for us.
3. **Session start era and interface.** A new MVP campaign starts at
   A Most Potent Brew in its designed era, in the current session
   interface — not the old UI in 1492 DR. If the old path is a
   fallback other campaign types still use, name it and fence the
   MVP path from it rather than deleting blindly.
4. **Idle player, no timeout breakage.** Diagnose why an idle player
   produces 120-second Kimi timeouts (what call is running while
   nobody is waiting on it?). No model call should burn two minutes
   and a fallback attempt because the player stepped away. The
   session must simply wait.

## Fences

- This is the MVP start path only; post-MVP campaign types and the
  old interface's other uses are named, not redesigned.
- Immersion rule on every player-facing string touched.
- Targeted suites plus `vite build`; live probe only if a fix needs
  one, capped, throwaway databases. Zach runs the full gate and the
  browser check — his walk from creator to first scene is the real
  acceptance test.

## Acceptance criteria

- A fresh character reaches the first scene by following only what
  the screens say; no dead-end message on the path.
- Campaign creation completes with no console error; backstory parse
  failure, if it can still occur, is invisible to the player.
- New MVP session opens at A Most Potent Brew, correct era, current
  interface.
- Leaving the session idle produces no timeout errors and no model
  spend.
- Touched suites green.

## Report

Handoff §3 format, plus: the start path step by step as built; the
parse error's cause; what was calling Kimi while idle; what old-UI
paths remain and who uses them; builder choices with reversal
costs, flagged for veto.

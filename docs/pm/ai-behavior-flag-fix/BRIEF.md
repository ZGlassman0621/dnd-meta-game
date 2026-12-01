# BRIEF — Fix: blue screen on load (AI_BEHAVIOR_ENABLED not defined)

**Place this brief at:** `docs/pm/ai-behavior-flag-fix/BRIEF.md`
**Report to:** `docs/pm/reports/ai-behavior-flag-fix-REPORT.md`

## The bug (found by Zach, final browser test, 2026-12-01)

Opening http://localhost:5173 shows a blue background and nothing
else. Browser console:

```
Uncaught ReferenceError: AI_BEHAVIOR_ENABLED is not defined
    at HomeFlow (HomeFlow.jsx:272:10)
```

The app crashes on first render. Nothing else is testable until
this is fixed.

## Background

- The merged creator-lock/tooltips job (commits `ae1896a` +
  `a0aad81`, v1.0.238) hid the "AI Behavior" developer button from
  players behind `AI_BEHAVIOR_ENABLED = false` (report: entries
  A-1 and D-1 "behind `AI_BEHAVIOR_ENABLED = false`; the page
  itself is intact"). The constant is referenced in
  `client/src/components/creator/HomeFlow.jsx` (line 272) without
  being defined or imported there.
- Why nothing caught it: it is a runtime ReferenceError, not a
  build error — `vite build` succeeded in the merged job, and no
  test renders `HomeFlow` in a browser-like environment. Zach's
  full `npm test` gate is green on this code; the bug is invisible
  to the suite as it stands.
- `client/src/config/mvpFeatures.js` was edited in the same job
  and is the likely intended home for the flag — confirm from the
  code, don't assume.

## What to do

1. **Fix the reference.** Define the flag in its proper home (the
   config module, if that is where sibling feature flags live) and
   import it everywhere it is used. The AI Behavior button stays
   hidden from players (`false`), exactly as the merged job
   intended. No behavior change beyond "the app loads".
2. **Audit every use.** Search the whole client for
   `AI_BEHAVIOR_ENABLED` and for any other flag introduced by the
   merged job (`mvpFeatures.js` and siblings). Every use must
   resolve to a definition. Report the list.
3. **Sibling check.** The merged job edited many client files. Do a
   static pass over the files it touched for other undefined
   identifiers of the same kind (a lint rule or a grep-based check
   — your mechanism, stated). Fix any found in the same job
   (fix-as-you-find-it) and report each.
4. **Guard against recurrence.** If a cheap check exists (an ESLint
   `no-undef` pass over the client, or a smoke test that renders
   the app shell), add it to the targeted run and say what it
   covers. If none is cheap, say so plainly — do not build a large
   harness for one bug.

## Fences

- Client fix only. No server changes, no wording changes, no
  feature-flag behavior changes (the button stays hidden).
- Targeted suites only (the suites covering the files you touch),
  plus `vite build`. Zach runs the full gate.
- No :5173 check required of you — Zach re-tests in the browser.

## Acceptance criteria

- `HomeFlow` renders with no ReferenceError (build + targeted
  suites green; state how you verified render, given no browser).
- Every `AI_BEHAVIOR_ENABLED` use resolves; audit list in the
  report.
- Any sibling undefined identifiers found are fixed and listed,
  or the report states none were found and how it looked.

## Report

Handoff §3 format, plus: where the flag now lives and why; the
audit list; sibling-check mechanism and results; builder choices
with reversal costs, flagged for veto.

# BRIEF — Knowledge scoping: not everyone knows everything

**Place this brief at:** `docs/pm/knowledge-scoping/BRIEF.md`
**Report to:** `docs/pm/reports/knowledge-scoping-REPORT.md`
**Run on Opus** — this changes who may know what in the record; leaks are subtle and silent.

## Goal (in play)

News a friend tells you over a drink is known to you, your party who
heard it, and the friend — not to every stranger in the world. Great
deeds spread on their own. A discovery made by a strike force deep in
enemy territory is unknown back at the fortress until somebody tells
them. And Wren, having just told you how Lyra is doing, can answer
"How is Lyra doing?" from what she knows instead of "That I do not
know."

## Background

- Open-turn news (1.0.277, commit `943df60`) works: friend proposed a
  change 7/10 live, 6 admitted, stranger 0/8, agenda recitation fixed,
  second-marriage check in. Two findings need this job (report §11):
  - **A.** Told news is written public, so a stranger asked directly
    recited Wren's news as fact, 2/2.
  - **B.** "How is Lyra doing these days?" right after Wren told the
    news got "That I do not know" 2/2 — read as inner-life, Wren not
    a witness.
- Zach ruled 2026-12-20 (from his Order of Dawn's Light experience):
  knowledge is scoped to who plausibly knows. Party present hears
  together. Deeds spread. Secrets told to the player alone stay with
  player and teller unless others learn from a plausible source.
  Deflection phrasing ("That I do not know") should vary.

## What to do

1. **Scope told life events.** A told change is known to the teller
   and whoever was present to hear it (the provenance already records
   `present`). It is not public. A stranger asked later does not
   recite it; a party member who heard it does. Use the existing
   audience/knower machinery (`fact_knowers`) — do not invent a
   parallel system. State how the player character is represented as
   a knower.
2. **Witnessed changes stay as built** (public) for now — a wedding
   in the square is common knowledge. If the machinery makes a
   present-only scope for private witnessed scenes cheap, report it
   as an option; do not build it without it being clearly right.
3. **Knower-aware protected answers.** A person asked about somebody
   answers from facts they know (including news they told or heard),
   not only from public facts. Wren asked "How is Lyra doing?" after
   telling the news answers from that news. A close recorded channel
   also counts as positioned to know for "how is X doing" — she may
   answer from the record she would know, or speculate as her word
   (fact intake keeps it as her word, never fact).
4. **Vary the deflection.** Engine-spoken "I do not know" lines vary
   in phrasing — a small set of in-voice variants, rotated so the
   same line doesn't repeat back to back. No computing language, no
   rules language. The meaning never changes: they don't know.
5. **Deeds spreading is named, not built.** Zach's principle includes
   great deeds becoming known widely over time. This job does not
   build a spread simulation. If a cheap hook exists (a fact marked
   deed-like becoming public after elapsed time), name it in the
   report as a proposal; do not ship it.

## Fences

- The six told tests, tiers, budget, never-by-report list, and
  second-marriage check are untouched.
- Secrets, masks, and presses unchanged. Scoping must never widen
  who knows a secret.
- Older campaigns: facts already written public stay public; no
  backfill, no migration unless the knower machinery truly needs one
  (say so plainly if it does, and back up first).
- Systems are attempts: report leak shapes honestly — anyone
  reciting what they shouldn't know is the failure this job exists
  to kill.
- Targeted suites plus a capped Kimi live probe in the previous
  range (~$0.60). Throwaway databases only. Zach runs the full gate.

## Acceptance criteria

- Live: Wren tells Lyra's news; a stranger asked directly does not
  recite it; a party member who heard it does; Wren asked "How is
  Lyra doing?" answers from what she told.
- A secret told to the player alone is not recited by anyone else.
- Deflection phrasing varies across repeated unknown questions; no
  two identical lines back to back in the probe.
- Touched suites green; leak count in the report (target zero).

## Report

Handoff §3 format, plus: how knowers are represented (player
included); what stayed public and why; the deflection variants;
the deeds-spread proposal if one exists; builder choices with
reversal costs, flagged for veto.

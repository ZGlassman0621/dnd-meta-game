# BRIEF — Open-turn news: a friend may tell what changed off-screen

**Place this brief at:** `docs/pm/open-turn-news/BRIEF.md`
**Report to:** `docs/pm/reports/open-turn-news-REPORT.md`
**Run on Opus** — this loosens a prompt fence that protects the record; subtle leaks hide here.

## Goal (in play)

You come back after a year away. Over a drink, an old friend catches
you up: Lyra's book shop is doing well, she opened a second location
in Waterdeep. The world moved while you were gone, and somebody who
would know tells you so — in ordinary conversation, not because you
interrogated the record.

## Background

- Life-fact changes (1.0.276, commit `dbdbfaa`) built the told path:
  a knowledgeable report passing six tests (recorded channel, elapsed
  world time by tier, domain fit, consistency, ordinary scale, budget)
  becomes fact with provenance. Unit-tested through all six.
- Live finding (report §13 B): the path never fires. Asked directly,
  the turn is protected and the engine recites the record. On an open
  turn, Kimi has the friend say she has had no news — the chapter
  block tells every voice they know the record and nothing else.
- Zach ruled 2026-12-20: option (a) — a person with a recorded
  channel may tell an ordinary change in somebody's life that the DM
  decides, on an open turn. The engine admits it under the six tests
  exactly as built. Nothing about the six tests changes.

## What to do

1. **Loosen the fence narrowly.** On an open (unprotected) turn, a
   speaker with a recorded channel to an absent person may volunteer
   ordinary news of that person's life. The DM decides what changed;
   the existing `LIFE_EVENT` marker with told grounding carries it;
   the engine admits or refuses under the six tests as built.
2. **Teach it neutrally**, same discipline as `LIFE_EVENT_RULE`: lives
   may change and never have to; news is ordinary (the tier
   definitions from the life-fact brief govern); never death, betrayal,
   or anything on the never-by-report list; never about somebody the
   speaker has no channel to; never to move a life along for plot.
3. **Protected turns unchanged.** A direct status question still
   answers from the record. This job opens only the open turn.
4. **Refused news stays talk.** If the six tests refuse it, fact
   intake keeps it as the teller's word, exactly as built. The player
   hears the line either way; only the record differs.
5. **Sibling in scope:** the life-fact report §6 finding 2 — a hidden
   agenda recited on general questions ("How is she doing these
   days?" answered with the fixture agenda). Fix it in this job: an
   agenda never answers a question about a person, general or
   otherwise. Fix-as-you-find-it.
6. **Second marriage needs a recorded end** (Zach ruled 2026-12-20,
   report §13 C): a new marriage life event for a person whose record
   already says married is refused as contradicting the record unless
   a recorded end to the first marriage exists (widowed, separated —
   itself a life event or recorded fact). The refused wedding's
   narration stands; only the record refuses. A marriage fact with no
   spouse named still counts as married for this check.

## Fences

- The six tests, tiers, budget, and never-by-report list are
  untouched. If the loosened prompt makes the DM propose news that
  fails them often, report the rate — do not weaken a test to raise
  the admit rate.
- No news about the player character's own life invented by others.
- No new marker; reuse `LIFE_EVENT` told grounding.
- Systems are attempts: report honestly whether the loosening leaks
  (invented news about strangers, plot-driven changes, agenda
  recitation) in the live probe.
- Targeted suites only, plus a capped live probe on Kimi (state the
  cap; the life-fact probe spent $0.745 of $5 — stay in that range).
  Zach runs the full gate. Back up before any real-database start;
  probes on throwaway databases only.

## Acceptance criteria

- Live: a channel-holder friend, a year after Lyra left, volunteers
  ordinary news on an open turn in at least some runs, and admitted
  news becomes fact with provenance; refused news stays the teller's
  word.
- Live: a stranger volunteers no admitted news about Lyra; nobody
  volunteers a death or betrayal as fact.
- Protected status questions still recite the record.
- Agenda recitation on general questions fixed and tested.
- Touched suites green; admit/refuse rates in the report.

## Report

Handoff §3 format, plus: the exact prompt wording added and where;
live admit/refuse rates with verbatim examples; any leak shapes
found; builder choices with reversal costs, flagged for veto.

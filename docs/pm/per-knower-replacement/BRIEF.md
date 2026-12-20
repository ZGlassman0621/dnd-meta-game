# BRIEF — Per-knower replacement: people answer from what they know, even when it's out of date

**Place this brief at:** `docs/pm/per-knower-replacement/BRIEF.md`
**Report to:** `docs/pm/reports/per-knower-replacement-REPORT.md`
**Run on Opus** — this touches every place facts are read; a wrong read leaks or erases knowledge silently.

## Goal (in play)

Lyra moved. Wren told you. Tam Reed, who knew her old lodging but
never heard she moved, still gives the old address when asked — he's
wrong, the way a real person would be wrong. Somebody who only knows
her usual hangouts gives those. Somebody who knows nothing of Lyra
has nothing to give. Nobody's knowledge is erased by news they never
heard.

## Background

- Knowledge scoping (1.0.278, commit `194faa7`) scoped told news to
  subject, teller, and hearers; 0 leaks in 48 live turns.
- Its one named edge (report §11): when told news replaces an older
  public fact, a stranger who never heard the news can no longer give
  the old version either — asked where Lyra lives, he says he doesn't
  know instead of naming her old lodging. Nothing leaks; knowledge is
  erased instead.
- Zach ruled 2026-12-20: a person answers from what they actually
  know. Old address if they knew it and don't know she moved. Usual
  hangouts if that's what they know. Nothing if they know nothing.
- Builder's shape and estimate: read replacement per knower — somebody
  who does not know the new fact still knows the old one — touching
  every place facts are read (prompt, protected answers, history).
  About half a day plus tests.

## What to do

1. **Supersession becomes per-knower on read.** The record keeps one
   current truth and its history as built. What a given person may
   answer from is: the newest fact on a topic *that they know*. If
   they don't know the replacement, the older fact they do know is
   still theirs to give.
2. **Every read path honours it:** protected answers, the prompt's
   people/record sections, history answers ("when we met" / "back
   then" still work per knower), and open-talk grounding. Survey the
   read paths and list them in the report; a path missed is a leak or
   an erasure.
3. **Learning updates the knower.** When somebody hears the new fact
   (told in their presence, whispered to them, witnessed), they know
   the new version from then on and stop giving the old one.
4. **Public facts:** a public replacement (witnessed change) is known
   to everyone as built — per-knower reading must not resurrect an
   old version for somebody after a public change. Scoped replacement
   of a public fact is the case that creates outdated knowers.
5. **No lying machinery.** An outdated answer is the person honestly
   giving what they know. It is not recorded as a lie, and fact
   intake treats it as their word as usual.

## Fences

- The six told tests, scoping rules, secret machinery, and
  second-marriage check are untouched.
- No backfill; older facts keep their recorded knowers.
- Systems are attempts: report any read path where per-knower
  replacement couldn't be honoured cleanly, rather than forcing it.
- Targeted suites plus a capped Kimi live probe in the previous
  range. Throwaway databases only. Zach runs the full gate.

## Acceptance criteria

- Live: Wren tells the player Lyra moved; Tam, who knew the old
  lodging, still gives the old address; Garrick, who heard the news,
  gives the new one; a stranger who knows nothing of Lyra gives
  nothing.
- After Tam is told, Tam gives the new address.
- A public witnessed change leaves nobody answering the old version.
- History answers still correct per knower.
- Touched suites green; leak and erasure counts in the report
  (target zero of each).

## Report

Handoff §3 format, plus: every read path surveyed and how each
honours per-knower replacement; any path left unhonoured and why;
builder choices with reversal costs, flagged for veto.

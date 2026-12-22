# BRIEF — Slower revival: companions carry the body to help

**Place this brief at:** `docs/pm/slower-revival/BRIEF.md`
**Report to:** `docs/pm/reports/slower-revival-REPORT.md`
**Run on Opus 5.6** — death-state plumbing, DM decision points, and
time passing are exactly where subtle bugs hide.

## Goal (in play)

Revivify's minute passes and nobody casts it. The hero is dead — but
the story is not necessarily over. Companions who would not leave
the body can carry it to help: a temple, a priest, anyone who can
cast Raise Dead within its ten days, or stronger magic within its
window. Whether they try, whether they make it, and whether the
casting succeeds are all played, never guaranteed. If nobody can or
will, the death stands and the story ends as it does now.

Zach ruled 2026-12-21: build this.

## Background

- Audit fixes (1.0.284–286) built the death ending and companion
  Revivify: DM decides in play, no player button, nothing on screen
  says it was possible. Slower spells do nothing on the hero today.
- Standing principles that govern here: companions are people —
  they can refuse, grieve, leave; failure always has a cause already
  true in the world; the engine owns mechanics, the DM operates
  people; risk stays real, death stays on the table.
- Known pre-existing fault found in audit fixes: Revivify on a dead
  companion spends slot and diamond and does nothing. Fix it in
  this job — revival magic works the same on companions as on the
  hero, slower spells included where the rules allow.

## Shape to build

1. **The decision is the companions'.** After the Revivify window
   closes, companions present decide — as themselves, through the
   DM — whether to attempt slower revival. Loyalty, relationship,
   faith, fear, cost, and distance all bear. A companion who walks
   away is a valid outcome, played in the story, with its reason.
2. **The journey is played, briefly.** Carrying the body to help
   takes in-world time and can meet obstacles already true in the
   world (distance, weather, danger, no temple within the window,
   no diamond, no priest who will cast). The player watches the
   story of the attempt; they do not steer it. Keep it tight — this
   is an epilogue that might not be one, not a second campaign.
   State in the report how time and obstacles are decided (engine
   rolls vs DM), and flag it for veto.
3. **The casting follows the book.** Raise Dead: within 10 days,
   500 GP diamond, returns at 1 HP with the book's penalties.
   Resurrection and True Resurrection within their windows and
   costs where a caster plausibly exists. A temple's price for the
   casting itself is the world's to set — donation, debt, or
   service are all fair; state what you built.
4. **Failure is final and explained.** Window missed, body lost,
   casting refused, soul unwilling where the book allows — the
   story says why, then the death ending stands. No retry loop.
5. **Success returns the hero to play** with the book's penalties,
   the costs paid from party resources, and the world remembering:
   companions who carried the body know they did; the fact is
   recorded like any other.
6. **No companions, no attempt.** A hero who dies alone, or whose
   companions all refuse or fall, gets the current ending. Nothing
   on screen promises rescue before it happens.

## Fences

- No player button, no menu of revival options, no screen text
  announcing the possibility — same as Revivify.
- Do not soften death elsewhere: death saves, the 5% save, and the
  Revivify minute stay as built.
- Targeted suites plus `vite build`. Zach runs the full gate
  (`npm install` first if not done).

## Acceptance criteria

- Hero dies, Revivify window passes, a loyal companion with a
  reachable temple attempts Raise Dead inside ten days: played,
  costs paid, hero returns with book penalties, fact recorded.
- Companion refuses, or help is unreachable in the window: death
  ending stands, reason in the story.
- Revivify and slower spells work on dead companions.
- Tests fail without the fix; client behavior tested on the page,
  not by grepping source.
- Touched suites green.

## Report

Handoff §3 format, plus: how time/obstacles/cost are decided, every
builder choice with reversal cost flagged for veto, and what play
looks like minute by minute while the hero is dead.

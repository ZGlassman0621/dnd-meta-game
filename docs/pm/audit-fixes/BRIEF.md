# BRIEF — Audit fixes: what breaks in play, and the worst silent wrongs

**Place this brief at:** `docs/pm/audit-fixes/BRIEF.md`
**Report to:** `docs/pm/reports/audit-fixes-REPORT.md`
**Run on Opus 5.6** — several fixes touch session/turn plumbing
where subtle bugs hide; it also wrote the audit.

## Goal (in play)

The Opus 5.6 codebase audit (report:
`docs/pm/reports/codebase-audit-REPORT.md`, 2026-12-21) reproduced
twelve ways play breaks and ten ways it goes wrong silently. This
job fixes the play-breakers and the worst silent wrongs, each with a
test that would have caught it.

## Fix list

**Breaks play (audit B1–B10; B11/B12 are post-MVP, leave them):**

1. **B1 — Returning to a session shows the DM's hidden notes**,
   secret DCs included, and the opening instruction as player speech.
   The return path must show the same cleaned text as live play;
   pending roll prompt and fight tracker restored.
2. **B2 — Short rest never heals a new character.** Creator writes
   `hit_dice`; existing characters missing it are repaired or read
   correctly.
3. **B3 — New characters start with no weapon in hand.** Starting
   package equips the weapon; the suite asserting main hand unset
   is corrected — it protected the fault.
4. **B4 — Deleting a played campaign destroys it, then fails.**
   Transactional, complete table list; failure leaves it intact.
5. **B5 — A failed turn loses the player's typed words** (and on
   two error codes, hides the previous DM reply). Words restored on
   every failure, as the message already promises.
6. **B6 — Server stop mid-build strands the campaign** with no
   rebuild offered. Offer it, as the next-chapter path does.
7. **B7 — Clear History / Abort Adventure fail after real play.**
   Both work or say why not; client surfaces failure.
8. **B8 — A failed backup shuts the server down.** Backup failure
   logs and continues; never exits the game process.
9. **B9 — Rest buttons open a downtime box whose Start always
   fails.** Rest is not a downtime activity; no box.
10. **B10 — New Campaign retry can hang** when the first step
    failed. Retry completes or errors visibly.

**Worst silent wrongs:**

11. **W1 — Session end can add loot and charge gold a second time.**
    What already changed hands in play is never re-applied.
12. **W2 — Story loot swapped for a similar-named shop item**
    ("Silver Locket" → Lock). No partial-match substitution; an
    unmatched item stays itself.
13. **W5 — Death has no ending.** The player is told, plainly, and
    cannot keep playing the dead character as if nothing happened.
    Minimal honest ending; the full death flow is a design question
    for Zach — flag what you built for his veto.
14. **W7 — Haggling rolls the player's d20.** Zach's rule: the
    player rolls their own dice. Haggling asks for the number.

**Cosmetic, fix while here:** C1 sheet "0/0 XP, NaN%"; C2 "+500 XP"
button on player sheets (remove — it is a dev control); C3 roster
"-1 days ago".

## Fences

- Fix as listed; sibling defects of the same kind fixed in-job and
  reported. No UI redesign — tertiary UI jobs come separately; do
  not restyle screens here.
- W3/W4/W6/W8/W9/W10 and theoreticals stay for a later job unless
  one is a one-line sibling of a fix above; state any taken.
- Each fix gets a test that fails without it. Client behavior tests
  must exercise behavior, not grep source.
- Targeted suites plus `vite build`. Zach runs the full gate.

## Acceptance criteria

- Every item above behaves as stated, evidenced in the report with
  the test that proves it.
- No held data destroyed by any fix; existing characters repaired,
  not reset.
- Touched suites green.

## Report

Handoff §3 format, item by item against the audit numbers, plus
builder choices with reversal costs flagged for veto — W5's ending
especially.

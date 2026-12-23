# BRIEF — Prices from data, not invention (economy basis)

**Place this brief at:** `docs/pm/economy-basis/BRIEF.md`
**Report to:** `docs/pm/reports/economy-basis-REPORT.md`
**Run on Opus 5.6.**

## Goal (in play)

Every price the player meets traces to a source: the 2024 books
first, the Forgotten Realms' own catalogue second, wage math
third. The DM names a price from nothing only when all three are
silent, and then it is logged as the exception it is.

Zach's rulings (2026-12-22): the economy matters; do not invent
where data exists; extrapolation from a standard basis is fine;
spellcasting at 2024 book prices.

## The basis hierarchy

1. **2024 book price** where one exists: items, food, drink,
   lodging, travel, hirelings, lifestyle, spellcasting services
   (cantrip 30gp, 1st 50, 2nd 200, 3rd 300 town/city, 4th–5th
   2,000 town/city, 6th–8th 20,000 city, 9th 100,000 city, plus
   expensive components; cantrip–2nd available village and up).
   Verify every figure against the books/SRD in the repo's data;
   where repo data and book disagree, book wins and the fix is
   listed.
2. **Aurora's Whole Realms Catalogue** for FR mundane goods and
   services the books lack. Use what is reachable (repo holdings
   first); extract a priced registry with source tags. If the
   catalogue is not reachable in full, extract what is and state
   the gap plainly — do not fill it by invention.
3. **Wage extrapolation** for unlisted labor/services: skilled
   2gp/day, untrained 2sp/day, prorated by time, experts more.
   Healer's tending stays 2gp for 1d6+2 once daily (wage-anchored).
4. **Settlement caps govern availability** (2024 DMG): village
   ≤500 people, dearest item 20gp; town 501–5,000, 2,000gp; city
   5,001+, 200,000gp. Shop presence from the DMG random-shops
   table and size, replacing invented percentages. Basic stock
   amounts may stay as starting proposals, labeled as such.
5. **DM-named price** only when 1–3 are silent: charged, recorded,
   settled for that place, and flagged in the provenance log as
   unbased.

## What to build

- Audit `serviceRules.js` and every price source in the game
  against the hierarchy; replace invented figures with based
  ones; list every change with its source.
- Spellcasting services at book prices with availability by
  settlement size; hired caster bonus derived from the table's
  implied caster (state the derivation) or flagged if underivable.
- Settlement size drives max item value and shop presence.
- Price provenance: every charged price knows its basis
  (book / catalogue / wage / unbased) in the log.

## Proof

- Scripted tests: cure wounds hired in a village costs 50gp;
  3rd-level spell unavailable in a village; a 25gp item not for
  sale in a village; unlisted labor priced by wage; unbased price
  flagged.
- Live scenes: hire healing, buy supplies in village and town,
  ask for something beyond the place; 3 runs, leak set, $3 cap.
- Targeted suites plus `vite build`, throwaway databases proven
  first. Zach runs the full gate.

## Fences

- No price changes beyond basis alignment; balance flags for
  Zach, not silent fixes.
- Step 5 (DMing guidance) untouched; this job goes before it.

## Report

Handoff §3 format, plus: price-change table with sources,
catalogue extraction scope and gaps, spend, builder choices.

## Zach's rulings folded in (2026-12-22, after first packaging)

- Stable prices across eras; era shows in availability, not price.
  Inflation is post-MVP, not this job.
- Aurora's Emporium opens 1358 DR: before that, Aurora's Catalogue
  is price reference only, never a shop in play. Pre-400 DR trade
  hubs: Myth Drannor Westfields (261 DR), Calimport markets,
  Shoon Imperium cities, Deepwater Harbor trademoots. The full
  catalogue PDF is held by the PM (162 pages, ~1,600 prices);
  extraction scope stated in report.
- Skilled service base price: 2gp per HOUR (Zach's ruling; book
  hireling wage is per day — service pricing uses the hourly base).
- Thieves Guild equipment list is a cross-check jumping-off point;
  Aurora's wins discrepancies. Its low/high bands are a formula
  (80%/200%), not data — do not use them.

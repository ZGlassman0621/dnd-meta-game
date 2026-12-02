# Ancestry feat refit — dispositions after the species 2024 rebuild

Job slug: `ancestry-feat-refit`. Sequenced after the species-2024-rebuild gate. Source: decision 4 of the species-2024-rebuild report; dispositions below are PM decisions (vetoable at Zach's gate), 2026-12-02. Apply them exactly; where a disposition says "flag," report it, don't invent a fix.

## Standing rules for this job

- A feat is never offered to a character for whom it does nothing.
- An overlapping feat stays, but its description must state what it adds over the base trait, in plain words.
- No silent nerfs beyond the one named below.

## Dispositions

**Dead or near-dead — restrict or park:**
- Tiefling *Hellish Wrath*: offer to Infernal tieflings only (it keys off Hellish Rebuke). Flag for a later rework that serves all three legacies; do not redesign it here.
- Gnome *Tinkerer's Hands*: offer to Forest Gnomes only (Rock Gnomes already know Mending).
- Gnome *Wary Mind*: park it — remove from the gnome list (Gnomish Cunning already covers the saves it targets). Keep the data row; flag for rework.

**Stronger than designed — one named change:**
- Dragonborn *Breath Practiced*: regains **one** Breath Weapon use on a short rest, not all uses. (Full refresh on top of Proficiency-Bonus uses and d10 scaling breaks the trait's economy.)

**Names pointing at removed traits — rename and re-point:**
- Dwarf *Stonecunning Adept*: rename to fit the new Stonecunning and re-point its benefit at the tremorsense (longer duration or an extra use — pick the smaller change and state it).
- Aasimar *Radiant Consumption Expanded*: rename *Inner Radiance Expanded*; its benefit is the longer duration (the self-damage half is gone with the old trait).

**Drawback harsher than designed:**
- Drow *Dark Sight*: the sunlight penalty comes out (it used to worsen Sunlight Sensitivity; that trait is gone, so the penalty is now a new cost the feat never carried). If removing it makes the feat too strong for its tier, flag it in the report — do not invent a replacement cost.

**Overlaps — keep, state the margin in the description:**
- Dwarf *Deep Sight* (magical darkness is the gain), *Underfoot* (what it adds over tremorsense), Dragonborn *Draconic Eyes* (+30 feet), *Partial Wings* / *Full Wings* (what they add over Draconic Flight's 10 minutes), *Breath Intensified* (d10 to d12), *Elder's Breath* (recharge), Aasimar *Healing Hands Expanded* (its margin over the base heal), Halfling *The Scout's Eye* (its margin over Naturally Stealthy).
- Aasimar *Necrotic Shroud Expanded*: remove the sentence that repeats the base save DC; keep the rest.
- Aasimar feats naming a Revelation form work only while that form is chosen — say so in the description.

## Also in this job (PM decisions from the same report, questions 1–3)

1. **Variant ability scores come out.** Pallid Elf, Sea Elf, the five dragonmarks named in the report, Lotusden Halfling, Draconblood, Ravenite: remove the species ability bonuses. Themes carry the +2/+1; no variant stacks extra points over the book species.
2. **Ravenite and Draconblood keep** Darkvision 60 and Draconic Flight from the new base. No code change; record as decided.
3. **One-time lineage pick** for saved elves and gnomes with no lineage (and mixed-ancestry characters holding a lineage power with no pick): allow the pick once on a finished character, then it locks like the other species picks.

## Gate

Builder runs only the suites it touches; Zach runs the full gate. Report to `docs/pm/reports/ancestry-feat-refit-REPORT.md`, opening with an Understanding section, with a per-feat before/after table.

## Added 2026-12-02 (from the species-trait-mechanics report — PM decisions, vetoable)

4. **Heroic Inspiration from resting is human-only.** The book gives it on a long rest only to humans (Resourceful); everyone else earns it in play. Change the long-rest refill so non-humans don't get it automatically. Inspiration from other sources (DM awards, features) is untouched.
5. **Warforged Armor Class is +1** (Integrated Protection, as now built). Fix the creator's species text in `races.json` ("base AC 11 + Dex") to say +1 to Armor Class.
6. **Mixed Drow darkvision stands:** 120 feet only with the Darkvision power; none without it. No code change; record as decided.
7. **Halfling Luck becomes optional.** The book says the halfling *can* reroll a 1; the mechanics job built it compulsory per the brief's wording. Add the "keep the 1" answer to the held roll so the player chooses.

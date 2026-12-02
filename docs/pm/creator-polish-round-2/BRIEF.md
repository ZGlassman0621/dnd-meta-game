# Creator polish round 2 — trait descriptions, missing choices, variant presentation

Job slug: `creator-polish-round-2`. Sequenced AFTER creator polish round 1 (`docs/pm/creator-polish/BRIEF.md`) — one job at a time; do not start until round 1's report is in. Source: Zach's creator test notes, 2026-12-02. Standing rules apply: player-facing copy shows the rules the player needs in full where necessary; never provenance, ruleset labels, or computing language; "Proficiency Bonus" spelled out in full, never "prof." Descriptions come from held book sources (2024 PHB species chapter transcription in `docs/pm/repo-check-fixes-spells/` companions and the species data already in the repo) — where a trait's book text is not held, write the description from the trait's existing registry text and flag it in the report; never invent mechanics.

## A. Mixed Ancestry

1. **Parent dropdown = MVP-available species only, sourced from the registry.** Goliath and Orc currently appear (grayed) — remove them from the dropdown entirely. Draw the list from the same registry flag the species picker uses, so the two can't drift again. (Recorded trade-off, Zach's note: with Orc out, the builder can't make a half-orc that isn't half human. Accepted.)
2. **Every power gets a real description** — what it does, its limits, and when any choice inside it is made. Zach's flagged lines, each must be fixed:
   - Damage Resistance — the dragon/ancestry type must be choosable (see B.3).
   - Elven Lineage — "other trait" is undefined; say what improves and when the cantrip and level 3/5 spells are chosen.
   - Gnomish Lineage — same: name what is gained and when choices happen.
   - Halfling Nimbleness — say what moving through a larger creature's space means in play.
   - Otherworldly Presence, Light Bearer — attach the Thaumaturgy / Light cantrip description (see B.2).
   - Breath Weapon — "Proficiency Bonus" in full; shape, uses, and scaling stated plainly.
   - Stonecunning — describe what it is and does (tremorsense through stone, duration, uses).
   - Luck — state the Halfling rule plainly: reroll a 1 on a d20 Test, must use the new roll, no per-rest limit. Do not confuse it with the Lucky feat's Luck Points (the powers list has both shapes; keep names distinct).
   - Fiendish Legacy — name the resistance, cantrip, and spells, or make them a shown choice.
   - Skillful — say when the skill is chosen.
   - Celestial Revelation — say what it is and does, not just "transformation + extra damage".
   - Healing Hands — plain wording: roll a number of d4s equal to your Proficiency Bonus and heal that total, once per long rest.
3. **Size options = the union of the two parents' sizes**, each labeled with where it comes from. Fix the root contradiction too: the Human entry says "Size: Medium" in one place and offers Medium-or-Small in another — make it "Medium or Small (your choice)" everywhere (2024 book). A mixed character of two Medium-only parents is Medium, full stop.

## B. Variant presentation (every species)

1. **Variants list only what they add.** Never restate base traits under a variant heading (Aasimar Fallen/Protector/Scourge currently repeat Darkvision, Celestial Resistance, Healing Hands, Light Bearer — each variant adds exactly one ability; list only that). Apply to all species (Dwarf, Elf, and the rest have the same repetition).
2. **Every granted cantrip or spell carries its description** where the trait is shown (inline or expandable — builder's call, consistent everywhere). Flagged: Dancing Lights, Faerie Fire, Darkness, Minor Illusion, Invisibility, Light, Sleep, Message, Comprehend Languages, Magic Mouth, Hunter's Mark, Locate Object, Druidcraft, Entangle, Spike Growth, Cure Wounds, Lesser Restoration, Prestidigitation, Purify Food and Drink, Unseen Servant, Mending, Magic Weapon, Misty Step, Shield, Thaumaturgy. Descriptions from the spell catalog already in the repo — reuse, don't rewrite.
3. **Every choice inside a trait is actually choosable, and the page says where and when.** Flagged: dragon type (Dragonborn Ravenite/Draconblood "Draconic Ancestry"; Mixed Ancestry Damage Resistance), Dwarf artisan's tool, High Elf wizard cantrip and extra language, Fiendish Legacy picks. A trait that says "choose" with nowhere to choose is a bug.
4. **Required variants say so; a single variant is not a choice.** Where picking a variant is required, label it required. Half-Orc has one variant — apply it, don't present it as a required pick.
5. **Dragonmark explainer moves to a sidebar.** The "Mark of …" paragraph currently sits in the species flow for every species. Move it to a sidebar/panel shown when a Mark variant is selected or hovered — out of the main flow. (Zach asked; PM position: yes, sidebar.)

## C. Species specifics

- **Aasimar:** base traits listed once; variants add only their unique ability (Necrotic Shroud for Fallen, etc.).
- **Dragonborn:** Ravenite/Draconblood dragon type choosable (B.3).
- **Dwarf:** artisan's tool choosable (B.3); variant dedup (B.1).
- **Elf / Half-Elf:** B.2 descriptions throughout; High Elf cantrip + language choices shown with when/where.
- **Gnome:** Natural Illusionist and Scribe's Insight get B.2 descriptions. Tinker gets a real description: what can be built and where a player learns more (book text).
- **Half-Orc:** B.2 descriptions; single variant applied, not "required" (B.4).
- **Halfling:** B.2 descriptions (Child of the Wood, Healing Touch, Innkeeper's Magic).
- **Human:** size wording consistent (A.3); Versatile loses "(Skilled is recommended)" — no recommendations, the player chooses; the Versatile origin-feat pick must be visible as its own choice with when it's made (it does not change the Ancestry Feat list — different slot — and the page should not imply otherwise); dragonmark text to sidebar (B.5); B.2 descriptions (Finder's Magic, Spellsmith, Magical Passage, Guardian's Shield).
- **Warforged:** Sentry's Rest states the mechanical difference: 6 hours inactive counts as a long rest (others need 8 hours of sleep), and the warforged remains aware.

## D. Half-Elf and Half-Orc vs Mixed Ancestry (PM decision, vetoable at the gate)

Half-Elf and Half-Orc are pre-built mixes with their own fixed trait sets. They stay as their own species and do NOT pass through the Mixed Ancestry builder. Mixed Ancestry is the custom builder for other pairings. Implement that; if Zach vetoes at the gate, the fallback is letting them into the builder as parents — no other change.

## Gate

Builder runs only the suites it touches; Zach runs the full gate. Report to `docs/pm/reports/creator-polish-round-2-REPORT.md`, opening with an Understanding section. Flag in the report: any trait whose book text was not held (description written from registry text), and any choice from B.3 that needs data the repo doesn't have yet.

# Light penalties and spell-component gates — approved to build now (Zach, 2026-12-03); Perception bank reads at −5 in dim light (Option A, Zach, 2026-12-03)

Job slug: `light-and-components`. Status: **APPROVED — build now.** Zach picked "Build both gaps as one job now" in the main chat on 2026-12-03 (16:52 UTC), after the two reel findings were checked that morning (Loreify on Darkvision — "This is how it should work"; Will on spell components). The Perception bank treatment is also decided (Zach, 2026-12-03): **Option A — banked numbers read at −5 in dim light**, the book's passive-Perception conversion applied at read time (item 3). The alternatives — rolling the bank at disadvantage at the door, or exempting the bank from light entirely — were considered and not picked.

## Goal in gameplay terms

Two book rules the engine currently leaves to narration become real. First, darkness matters: a character scouting by Darkvision alone sees a pitch-black hallway only as dim light, in grayscale, and is genuinely worse at spotting things there — a pressure plate can be missed because the numbers say so, not because the Dungeon Master felt like it. A torch fixes it. Second, spellcasting can be stopped the way the book says: silence a caster and their verbal spells fail, bind their hands and their somatic spells fail, take their focus and ordinary materials stop being covered. Material components are already enforced; this job closes the verbal and somatic halves and makes light cost what the book says it costs.

## Background (checked 2026-12-03, main chat)

- Rooms already carry a light level as Dungeon-Master-facing data, but the engine applies no dim-light penalty and the Dungeon Master prompt never mentions Darkvision. The penalty exists only if the model narrates it.
- Light model (Zach, 2026-12-03): a room's light level is assigned to the room as an objective property, regardless of any character. A character's senses (Darkvision and the like) merely modify their ability to see in that light — in one dark hallway, an elf sees dimly at a penalty and a human sees nothing: same room, same light, two different sets of eyes. The penalty lands on the character's Perception, never on the room. Word and build it that way: room light is assigned to the room; each character's sight in it is worked out from their own senses.
- Material components are engine-enforced: a costly or consumed material must be in party inventory or the cast is refused; a consumed one is spent after the cast; ordinary materials are covered by a pouch or focus.
- Verbal and somatic components are not gated: nothing blocks casting when silenced, gagged, or hands bound. Only incapacitated blocks casting. A verbal cast does end hidden/invisibility (already live — keep it).
- Standing rule (Zach, 2026-11-08, enforced as minimum-viable-product-blocking on 2026-12-02): nothing mechanical is narrative-only. These two gaps are that shape.
- The Perception bank (Zach, 2026-11-05; spares settled 2026-11-23): the player rolls 3 Perception numbers at the dungeon door, the Dungeon Master reads them in secret, take the higher of the banked roll or passive Perception, refill at the next door, fall back to passive when out. **Bank treatment decided (Zach, 2026-12-03, Option A): banked numbers read at −5 in dim light** — the same conversion the book applies to passive Perception. The rolled number itself never changes; the light modifies what the character can see with it, room by room. See item 3.

## What to build

1. **Each character's sight in the room's assigned light.** The room's light level is the room's own property and does not change per character. For each character in a place, work out what they actually see in that light from their own senses: Darkvision within its range lets them treat darkness as dim light and dim light as bright light for their own sight (grayscale, hard stop at the range — 60 feet means 65 feet is unseen), and any carried light the game already tracks counts as the brief's existing rules say. Magical darkness is not improved by ordinary Darkvision; traits that explicitly see in magical darkness (for example the Dark Sight ancestry feat's 60 feet, Devil's Sight) keep working exactly as they already do.
2. **The dim-light penalty, engine-applied.** Sight-based Perception checks in dim light (including darkness seen through Darkvision) take disadvantage, and passive Perception takes −5. Hearing- and smell-based checks are untouched. The engine decides the numbers; the Dungeon Master prompt gains each character's effective sight and the room's light so narration matches the math instead of inventing it.
3. **Perception bank treatment (decided: Option A).** When a banked number is read for a sight-based check in dim light (including darkness seen through Darkvision), it reads at −5 — the book's passive-Perception conversion applied at read time. The stored number never changes; the −5 is the light modifying what the character can see with it. Passive Perception in the same light also reads at −5, and the usual take-the-higher rule applies to the two reduced numbers. In bright light both read at full value. Worked example (must hold in tests): passive 16, banked 14, pitch-black hallway, Darkvision alone → banked reads 9, passive reads 11, take 11; with a lit torch covering the same ground → 14 and 16, take 16.
4. **Verbal gate.** A spell with a verbal component is refused, with a plain reason the player can act on, when the caster cannot speak — silenced, gagged, underwater, or any equivalent state the game already stores. Survey the stored conditions first: gate on every "cannot speak" state that exists, and name any that don't exist yet (for example gagged or underwater, if unstored) in the report instead of inventing storage silently.
5. **Somatic gate.** A spell with a somatic component is refused, with a plain reason, when the caster has no free hand — hands bound, or both hands occupied under the book's rule (the hand used for a material component or focus can be the same hand). Same survey rule as item 4: gate on stored states, name unstored ones.
6. **Focus and pouch possession check.** Verify whether "covered by a pouch or focus" currently checks that the caster actually carries one. If it doesn't, close it: with no pouch, no focus, and no individual material carried, an ordinary-material spell is refused with a plain reason. Costly and consumed materials keep working exactly as they do now (regression-test them).

## What NOT to touch

- The Perception bank's settled shape (3 numbers, refill at the next door, passive fallback, never ask mid-dungeon) — only the dim-light treatment in item 3 is in scope, and only as picked.
- Player-rolls-all-dice: the engine still never rolls for the player. Disadvantage on a player-rolled check is shown in the math panel as usual; the player rolls both dice.
- No new light-source inventory simulation beyond light the game already tracks. No changes to spell data itself.
- Nothing post-minimum-viable-product: no downtime, fortress, or legacy rolls.

## Acceptance criteria (observable, with numbers)

- A scout with passive Perception 16 in a pitch-black hallway, seeing by Darkvision alone, has effective passive Perception 11 there; with a lit torch covering the same ground, 16 again.
- Darkvision stops at its range: a target 65 feet away is unseen to 60-foot Darkvision in darkness; the same target at 55 feet is seen as dim light, grayscale.
- A sight-based Perception check in dim light is rolled at disadvantage (player rolls both dice); a hearing-based check in the same room is not.
- Banked Perception numbers read at −5 in dim light (Option A), proven by a test with the worked example: passive 16 and banked 14 in a pitch-black hallway with Darkvision alone resolve to 11; the same numbers under a lit torch resolve to 16.
- A silenced caster's verbal spell is refused with a plain reason; their somatic-only spell still casts. A bound caster's somatic spell is refused; their verbal-only spell still casts.
- A caster with no pouch, no focus, and no material carried is refused an ordinary-material spell; with any one of the three, it casts. A consumed costly material is still spent after the cast.
- The Dungeon Master prompt for a dark room names the light level and each character's effective sight, so a dark room is never narrated as bright.

## Gate

Builder runs only the suites it touches; Zach runs the full gate on the Mac (the Mac is the working copy until the desktop returns December 9 — build, commit, and push from the Mac; do not wait on the PC version for anything). Pull `phase-4-hybrid-combat` first; main is stale, never use it. Report to `docs/pm/reports/light-and-components-REPORT.md`, opening with an Understanding section, with a per-gate table (verbal, somatic, focus/pouch, dim-light penalty, bank treatment): built, tested, or named as an unstored-state gap.

## Decisions already made

- Book-strict Darkvision is how it should work (Zach, 2026-12-03): darkness improves one step to dim light only, grayscale, hard range cutoff, dim-light consequence applies.
- Light model (Zach, 2026-12-03): room light is assigned to the room regardless of any character; senses modify a character's ability to see in it; the penalty lands on the character's Perception, never on the room.
- Nothing mechanical is narrative-only (Zach, 2026-11-08).
- The engine never rolls for the player (Zach, 2026-11-23).
- Ancestry feat numbers are Zach's authoring (2026-12-02) — Dark Sight's restored numbers (240 feet, 60 feet of magical-darkness sight, sunlight penalty) are not re-decided here; this job only makes light and penalties real underneath them.
- Placement is decided: build now, as one combined job (Zach, 2026-12-03). Perception bank treatment is decided: Option A — banked numbers read at −5 in dim light (Zach, 2026-12-03, after the project manager's recommendation; the alternatives were rolling the bank at disadvantage at the door, or exempting the bank from light entirely).

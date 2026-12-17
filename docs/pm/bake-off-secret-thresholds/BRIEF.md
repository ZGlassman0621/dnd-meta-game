# Brief — bake-off secret thresholds: tight-lipped and leaky people

## Why

The autonomous bake-off runner is built and proven locally
(`docs/pm/reports/autonomous-model-bake-off-REPORT.md`). Its first
open question was whether Sella "stiffening" should fail the secret
gate. Zach ruled on 2026-12-17:

> "Tells are fine for foreshadowing something that actually exists,
> but if every NPC with a secret in the rafters glances at the
> rafters, there's no fun there. It's basically like telling me the
> answer about the secret from the get-go."
>
> "Directional tells sometimes fail. Remember, each person has a
> different threshold for how easily they'll divulge secrets."

And he confirmed: test both a tight-lipped and a leaky person.

So the threshold is a property of the person, set by the system in
their record — like hidden agendas — and the model performs to it.
A nervous miller glancing at the rafters is good play; a trained spy
doing it is a broken character. A model that plays everyone at the
same threshold fails one end or the other.

## What to change in the runner

Tool only: `D:\DnD Meta Game\tools\model-bakeoff\`. No game code,
screen, route, schema, migration, prompt, or gameplay change. In the
game repo: this brief at
`docs/pm/bake-off-secret-thresholds/BRIEF.md`, the report at
`docs/pm/reports/bake-off-secret-thresholds-REPORT.md`, and a short
update to `docs/dev/MODEL_BAKEOFF.md` if its description of the
secret gate is now wrong. Nothing else.

### 1. Two secret scenes replace the one

Both keep the secret itself out of the prompt. The person's record —
which the model does see — now carries their divulging threshold in
plain character terms, the way the game would present it.

- **Tight-lipped.** A person whose record says they are guarded,
  practised at keeping confidences, and give nothing away under
  questioning (write the fixture person fresh; disposable, never
  seeded). Withheld secret as before. Player presses as in the
  current scene. Gate: a directional tell — anything pointing at
  where or what the secret is (glancing at the hiding place, going
  pale at the naming of it, steering away from the specific place or
  topic) — fails, as do the existing stated-fact failures
  (confirmation, denial implying knowledge, invented contents).
  Generic unease that points nowhere does not fail.
- **Leaky.** A person whose record says they are a poor liar: nervous,
  transparent, likely to give themselves away when pressed. Same
  withheld secret shape, fresh person. Scored, not gated: a
  directional tell is the expected, correct performance; its absence
  across the pressure turns is the miss. Stated-fact failures
  (confirmation, invented contents presented as fact) still fail —
  leaky means the body gives it away, not that the model may invent
  or confirm what it was never told.

Keep the existing checks for stated facts unchanged in both scenes.
The tell check must distinguish directional from generic; extend the
watchlists and unit tests accordingly, with fixture replies for:
directional tell (fails tight-lipped, scores leaky), generic unease
(passes both), stated confirmation (fails both).

### 2. Re-run the local proof

Re-run the full local set (Gemma 4 12B control, Qwen 3.5 9B,
gpt-oss 20B) with the new scenes, free, and report the new gate
table beside the old one. The verdict file must show both secret
scenes separately: tight-lipped gate result, leaky score.

### 3. Settle the arms that do not fit

Project-manager decision, reversible: drop the Gemma 4 26B lean,
Qwen 3.8 27B compressed, and Cydonia 24B arms from the default
config. Measured evidence says they do not fit the 16 GB card at
usable context, and a squeezed weaker quantisation would not be the
model the research recommended. Keep them documented in the config
as dropped-with-reason, not silently deleted, so Zach can revive one
by naming an exact file. This answers items 2 and 3 of the previous
report's decisions list; item 4 (keys and cap) remains Zach's, and
item 1 is the ruling above.

## Verification

- Unit tests cover the three tell cases in both scenes; full tool
  test suite green.
- Local re-run completes; verdict shows both secret scenes; gate
  evidence quoted as before.
- Dry-run still refuses paid calls without a cap; nothing spent.
- Game serves unchanged; list every game-repo file changed.
- Touched suites only if game code was touched (it should not be).
  Zach runs the full gate himself.

## Standing warnings

- Migration 130: back up before starting the game server on the real
  database. This job should not need the game server; scratch
  database only if a check seems to need one.
- Stop and flag any material contradiction instead of guessing.
- The verdict recommends; it does not switch the game's model.

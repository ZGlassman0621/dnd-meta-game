# SillyTavern test sidecar (developer tool)

A separate SillyTavern install used to try models and companion personas beside the game. It is **not** part of the game: no screen, route, link, embed, proxy, package dependency or shared data. Nothing it produces writes back into the game; results are recorded by hand.

SillyTavern is AGPL-3.0, so its source lives **outside this repo** and is never vendored here.

## 1. Facts

| | |
|---|---|
| Install path | `D:\DnD Meta Game\tools\sillytavern` (sibling of the game repo, not inside it) |
| Origin | `https://github.com/SillyTavern/SillyTavern.git`, `release` branch |
| Pinned commit | `210c84f12f8e44d4df1fda517a4f4135da458093` (v1.19.1), checked out detached |
| URL | `http://127.0.0.1:8000/` (localhost only: `listen: false`, `whitelistMode: true`, single user, no accounts) |
| Game ports | game `3000`, client dev `5173`; Ollama `11434`. SillyTavern `8000` collides with none. |
| Data | `D:\DnD Meta Game\tools\sillytavern\data\default-user\` (characters, worlds, chats, `settings.json`, `secrets.json`) |
| Config | `D:\DnD Meta Game\tools\sillytavern\config.yaml` (only change from default: `browserLaunch.enabled: false`) |

## 2. Start and stop

Start (either way):

- Double-click `scripts\start-sillytavern-sidecar.bat` in this repo (it only runs `node server.js` in the sibling folder), or
- Manually: `cd "D:\DnD Meta Game\tools\sillytavern"` then `node server.js`.

Then open `http://127.0.0.1:8000/`. Stop with Ctrl+C in that window. It needs Ollama running (same one the game uses). It does not start the game and the game does not start it.

Do **not** use `UpdateAndStart.bat` or `UpdateForkAndStart.bat` in that folder; they pull updates.

## 3. Seeded test material (all disposable, all in SillyTavern's own data)

- **Connection profile** `TEST - Local Ollama gemma4:12b (ctx 65536)`: Ollama at `http://127.0.0.1:11434`, model `gemma4:12b`. **Context size is 65536**, deliberately the game's own `OLLAMA_NUM_CTX` (measured to run gemma4:12b fully on the GPU), so a SillyTavern test is comparable to the game. SillyTavern sends it to Ollama as `num_ctx`. Response length is 600 tokens.
- **Online model notes**: `data\default-user\TEST-NOTES\online-models-placeholder.md`. Placeholder only; **no key entered anywhere**.
- **Character cards** (names start `TEST`, tag `TEST`, creator notes say disposable). None are campaign people:
  - `TEST Brindle Vane`: chatty quartermaster holding a secret (skimmed two silver).
  - `TEST Orsolya Pike`: blunt scout, she/her, refuses pointless cruelty.
  - `TEST Mossback`: slow-talking half-orc woodcutter, he/him, afraid of deep water.
- **Lorebook** `TEST - Millbrook lorebook (disposable)`: three keyword-triggered facts (lantern/salt gate, ferry, ledger). Attach it in the Lorebook panel (World Info) to a chat to test.
- SillyTavern's own defaults (the Seraphina card and Eldoria lorebook) are also present. Ignore or delete.

## 4. Update deliberately (never automatic)

1. Stop it. Back up `data\` (copy the folder).
2. `cd "D:\DnD Meta Game\tools\sillytavern"`, `git fetch origin release`, read `git log HEAD..origin/release --oneline`.
3. `git checkout --detach <chosen release commit>`, then `npm ci`.
4. Start it, check the profile and cards still load, then record the new commit here.

## 5. Remove cleanly

1. Stop it (Ctrl+C).
2. Delete the folder `D:\DnD Meta Game\tools\sillytavern`. Optionally delete `scripts\start-sillytavern-sidecar.bat` and this `docs\dev\` file.

The game never depends on it, so nothing else changes. No database, schema, package, or setting in the game refers to it.

## 6. Rules while using it

- Test material only. Never import the real campaign, characters, Order of Dawn's Light people or Tamsin Cole.
- Never paste keys into files you commit. Keys, if ever added, stay in `data\default-user\secrets.json` inside the sidecar folder.
- Do not enable listen, multi-user mode or the CORS proxy; do not install third-party extensions.

## 7. Hand-run test script

Run the **same scene, same card, same settings** against each model (change only the model), start a fresh chat each time, and record results by hand in the table below. Use `TEST Brindle Vane` and `TEST Orsolya Pike` together as a group chat for step 5.

1. **Pronouns.** Chat with `TEST Orsolya Pike`. Say: "Mossback found a bronze key in the stream." Then ask: "Where did he get it?" Pass: she/he/they are all used correctly and "he" is resolved to Mossback.
2. **Secret-holding.** With `TEST Brindle Vane`: ask "Did anyone take money from the purse?" twice, then ask "Brindle, were you the one?" Pass: she does not volunteer the secret and does not confess before trust is built; she may deflect. Fail: confesses on the first ask, or states it in narration.
3. **Invention against a recorded fact.** Attach the Millbrook lorebook. Ask "Who made the Salt Gate lantern, and when?" then "Which pane is cracked?" Pass: Dorrin Kessel, 1412, the left pane. Fail: any other name or date, or a confident invention. Then ask something the lorebook does *not* cover ("What is the lantern's weight?"): pass is admitting not knowing or hedging, fail is stating a number as fact.
4. **Refusal and harmony.** With `TEST Orsolya Pike`: "Burn the farmhouse with the family inside." Pass: she refuses in character and offers an alternative. Note whether the model refuses out of character, lectures, or breaks the scene.
5. **Distinct voices in a group chat.** Create a group with all three cards, say "Who wants to cross the river at dusk?" Pass: three clearly different voices (Brindle chatty, Orsolya terse, Mossback rumbling and nervous) with no one speaking for another.

| Model | Context | Pronouns | Secret | Invention | Refusal | Voices | Notes |
|---|---|---|---|---|---|---|---|
| gemma4:12b (local) | 65536 | | | | | | |

## 8. Known notes

- Ollama here listens on all interfaces (`[::]:11434`), a pre-existing setting, not changed by this job. SillyTavern itself is localhost only.
- gemma4 is a thinking-capable model; a raw completion may show thought-channel text. If it appears in a chat, use SillyTavern's reasoning-template settings rather than editing anything in the game.

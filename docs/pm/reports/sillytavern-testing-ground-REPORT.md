# Report — SillyTavern testing ground, sidecar only

## 1. Understanding

Zach wants SillyTavern beside the game as a developer tool for trying models and companion personas, without touching the game's interface. It is a sidecar: a separate checkout outside the repo, its own port, localhost only, disposable test data only, nothing written back into the game. No game code, screen, schema or package changed.

Differences between the brief and the live state: none that matter. `docs/pm/HANDOFF.md` and `CLAUDE.md` still name `E:\`; the paste-in said `D:\`, which was used (same as earlier jobs). The brief's wording "the local Ollama model already in use (gemma4:12b)" matches `.env` (`OLLAMA_MODEL=gemma4:12b`).

## 2. Verdict

BUILT + VERIFIED. No game code touched, so no game suites were run (full gate is Zach's).

## 3. Audit before install

- Repo `D:\DnD Meta Game\dnd-meta-game`, branch `phase-4-hybrid-combat`, pulled (already up to date, HEAD `69f9ebf`), working tree clean. Node v24.13.1.
- Ports: game `3000` (`.env`, `server/index.js:55`), client dev `5173`, Ollama `11434`. Nothing was listening on 3000, 5173 or 8000 at the start.
- Ollama models present include `gemma4:12b`.
- No existing SillyTavern checkout; `D:\DnD Meta Game\tools` did not exist (created).

## 4. Install

| | |
|---|---|
| Pinned commit | `210c84f12f8e44d4df1fda517a4f4135da458093`, SillyTavern 1.19.1, official repo `release` branch, checked out detached |
| Install path | `D:\DnD Meta Game\tools\sillytavern` (outside the repo) |
| Port | `8000`, bound to `127.0.0.1` only (verified with `netstat`) |
| Data | `D:\DnD Meta Game\tools\sillytavern\data\default-user\` |
| Config change | `browserLaunch.enabled: false` only. Defaults kept: `listen: false`, `whitelistMode: true`, no accounts, no CORS proxy, no CSRF override |
| Dependencies | `npm ci` inside the sidecar folder only |
| Extensions | none installed; only SillyTavern's bundled ones |

## 5. Seeded test material (inside SillyTavern's data only)

- Connection profile `TEST - Local Ollama gemma4:12b (ctx 65536)` (Ollama `http://127.0.0.1:11434`, `gemma4:12b`). **Context 65536**, chosen to equal the game's `OLLAMA_NUM_CTX`, which `.env` records as measured to fit the GPU; SillyTavern sends it as `num_ctx`.
- Online model placeholder notes (`TEST-NOTES/online-models-placeholder.md`): no keys entered anywhere; `secrets.json` untouched.
- Cards: `TEST Brindle Vane` (secret-holder), `TEST Orsolya Pike` (scout, she/her), `TEST Mossback` (woodcutter, he/him). Fictional, tagged `TEST`, notes say disposable; none from Order of Dawn's Light, none Tamsin Cole.
- Lorebook `TEST - Millbrook lorebook (disposable)`: three keyword-triggered facts.
- The hand-run test script is in `docs/dev/SILLYTAVERN_SIDECAR.md` section 7.

## 6. Verification evidence

- SillyTavern loads: `GET http://127.0.0.1:8000/` returned 200; `/api/settings/get` showed both lorebooks, main API `textgenerationwebui`/`ollama`, model `gemma4:12b`, context 65536, and the seeded profile; all three cards imported.
- One disposable exchange completed through SillyTavern's own backend to local Ollama (`gemma4:12b`, `num_ctx` 65536, `done_reason: stop`). **Caveat:** this was driven by HTTP calls to SillyTavern's backend, not by clicking through its web UI; no browser was available here. The output was a raw completion and the model echoed the prompt with a thought-channel marker (see docs section 8). Quality was not judged; connectivity was the test. First call took about 107 s, mostly model load.
- Game serves unchanged. I started the game server from a scratch working directory so it created its own throwaway `local.db`; the **real `local.db` was never opened** and no backup was needed. With SillyTavern running and again with it stopped: `/api/health` returned `{"status":"ok",...}` 200, and `/` returned 200, 1224 bytes, identical MD5 both times. The Ollama line in the startup log matched `.env`.
- The launcher script was run: it served 200 on 8000 and left nothing listening after stop.
- I stopped only processes I started; port 3000 and 8000 are free now.

## 7. Game-repo files changed (all new, all documentation or one launcher)

1. `docs/pm/sillytavern-testing-ground/BRIEF.md` (the brief, as supplied)
2. `docs/dev/SILLYTAVERN_SIDECAR.md` (start/stop, URL, data, update, removal, test script)
3. `scripts/start-sillytavern-sidecar.bat` (new file; runs `node server.js` in the sibling folder, no updates)
4. `docs/pm/reports/sillytavern-testing-ground-REPORT.md` (this file)

No file under `client/`, `server/`, `tests/`, or `package*.json` changed, and no existing file was modified. `git status` showed only the paths above.

## 8. Removal

Stop it, delete `D:\DnD Meta Game\tools\sillytavern`. Optionally delete the launcher and `docs/dev/SILLYTAVERN_SIDECAR.md`. Nothing in the game refers to it.

## 9. Needs Zach's attention

- **Ollama listens on all interfaces** (`[::]:11434`, seen in the port audit), so it is reachable from the LAN. Pre-existing, not changed. SillyTavern is localhost-only regardless. Zach may want `OLLAMA_HOST=127.0.0.1` set, which affects the game too, so I left it.
- `CLAUDE.md` was not edited (brief allowed only documentation and one launcher); add a pointer to `docs/dev/SILLYTAVERN_SIDECAR.md` if wanted.
- `HANDOFF.md`/`CLAUDE.md` still say `E:\`.
- SillyTavern's bundled Seraphina card and Eldoria lorebook remain; harmless.

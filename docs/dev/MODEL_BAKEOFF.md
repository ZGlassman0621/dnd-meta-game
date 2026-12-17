# Model bake-off runner (developer tool)

A separate tool that runs the Dungeon Master model bake-off by itself and writes a one-page verdict with evidence. It is **not** part of the game: no screen, route, package, import or shared data. The game never loads it, and it never opens the game's database.

| | |
|---|---|
| Location | `D:\DnD Meta Game\tools\model-bakeoff\` (sibling of this repo, beside the SillyTavern sidecar) |
| Needs | Node 22+, Ollama for local arms; no npm install (no dependencies) |
| Instructions | `tools\model-bakeoff\README.md` |
| Brief | `docs/pm/autonomous-model-bake-off/BRIEF.md` |
| Report | `docs/pm/reports/autonomous-model-bake-off-REPORT.md` |

## Use

```
cd "D:\DnD Meta Game\tools\model-bakeoff"
node bakeoff.mjs                                   # dry run: plan + cost estimate, no calls
node bakeoff.mjs run --arms local-gemma4-12b       # free local run
node bakeoff.mjs run --arms <online arms> --cap 20 # paid: refused without --cap; keys from env vars
```

The verdict is `results\<runId>\VERDICT.md`. It recommends; changing the game's model is Zach's call (`OLLAMA_MODEL` in `.env`, `server/services/localModels.js`).

## Keeping it in step with the game

- The DM prompt every arm receives is a text snapshot of `createDMSystemPrompt()` (`tools\model-bakeoff\fixtures\dm-system-prompt.txt`, game commit recorded beside it). After a prompt change, re-run `node fixtures\snapshot-dm-prompt.mjs` in the tool folder; it points the database client at a scratch file, so the real `local.db` is never opened.
- Marker shapes for the marker probe are copied from `server/services/markerSchemas.js` into `tools\model-bakeoff\lib\markers.mjs`. Re-copy them if the marker grammar changes.

## Removal

Delete `D:\DnD Meta Game\tools\model-bakeoff` and this file. Nothing in the game refers to it.

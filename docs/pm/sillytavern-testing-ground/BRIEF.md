# Brief — SillyTavern testing ground, sidecar only

## Understanding

Zach wants SillyTavern installed as a model and companion testing ground
beside the game, without disturbing the current game interface. This is a
developer tool, not a game feature and not a replacement frontend.

## Hard boundaries

- Do not change any existing game screen, route, navigation, component,
  styling, database schema, migration, save format, or gameplay behaviour.
- Do not embed SillyTavern in the game, iframe it, proxy it through the game
  server, or add a player-facing link to it.
- Do not vendor SillyTavern source into the game repository. It is AGPL-3.0;
  keep it as a separate checkout outside the repo.
- Do not connect it to the real game database, real campaign data, player
  characters, secrets, or API keys. No keys in files, commits, or the report.
- Do not install third-party SillyTavern extensions.
- Localhost only. Do not expose it to the LAN or internet, enable multi-user
  mode, or weaken its default security settings.
- Migration 130 warning still stands: `npm run backup` before starting the
  game server on the real database. This job should not need the real
  database at all.

## Install shape

1. Audit first: confirm the game repo path, current branch, Node version,
   ports already used by the game and Ollama, and whether a SillyTavern
   checkout already exists. Report what you found before installing.
2. Install SillyTavern from its official repository, release branch, pinned
   to the exact commit installed, into a sibling folder outside the game
   repo: `D:\DnD Meta Game\tools\sillytavern`. If that path is unsuitable,
   stop and flag it rather than choosing a path inside the repo.
3. It runs on its own port (default 8000) beside the game. Verify the game
   still starts and serves exactly as before with SillyTavern both stopped
   and running.
4. In the game repo, add only developer documentation and, if it can be done
   without touching game code, a clearly named launcher script that starts
   the sidecar from its sibling folder. No package.json dependency on
   SillyTavern, no build step, no runtime import. If a launcher would
   require touching game code or scripts Zach relies on, skip it and
   document the manual start instead.
5. Document: how to start/stop it, its URL, where its data lives, how to
   update it deliberately (never auto-update), and how to remove it cleanly
   without affecting the game.

## Test setup to seed

Seed only disposable test material inside SillyTavern's own data folder:

- A connection profile for the local Ollama model already in use
  (gemma4:12b), with context size set deliberately and recorded.
- Placeholder connection notes for online models (no keys entered).
- Two or three disposable character cards for companion testing, clearly
  marked as test material. Do not seed Order of Dawn's Light people, Tamsin
  Cole, or any real campaign person.
- One small disposable lorebook showing keyword-triggered facts.
- A short test script in the documentation: the same scene run across
  models, checking pronouns ("Where did he get it?"), secret-holding,
  invention against a recorded fact, refusal/harmony, and distinct voices
  in a group chat. Results are recorded by hand; nothing writes back into
  the game.

## Verification

- Game interface unchanged: no diffs under the game's client/UI paths.
  List every file changed in the game repo; it should be documentation
  and at most one launcher script.
- SillyTavern loads at its localhost URL, connects to local Ollama, and
  completes one disposable test exchange.
- Game starts and serves normally afterwards.
- Touched suites only if any game code was touched at all (it should not
  be). Zach runs the full gate himself.
- Report opens with Understanding, then: pinned SillyTavern commit, install
  path, port, data location, seeded test material, verification evidence,
  removal instructions, and anything that needs Zach's decision.

## Out of scope

Model bake-off results, online API keys or spending, migrating any game
feature into SillyTavern, character-card formats in the game, lorebooks in
the game, and every queued MVP job (feelings and plans, pronouns, creator
player-message fence, recruitment, conversation, companion and failure
systems). Stop and flag any material contradiction instead of guessing.

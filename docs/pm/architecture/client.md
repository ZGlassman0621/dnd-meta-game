# Client

Which screens exist and how they are styled.

Moved word for word from `CLAUDE.md` on 2026-12-28 (`docs/pm/reports/claude-md-slim-REPORT.md`). Rules and traps are in `CLAUDE.md`; system detail is added here, not there.

## Which screens exist (dead-screens, 2026-12-23)

The player reaches the roster, the creator, and four screens: Character Sheet, Companions, Campaigns, Play (plus level up and the one Settings overlay). The other components in `client/src/components/` are **post-MVP and deliberately not imported** (the old journal and Prelude screens, downtime, stronghold, Mythic, nicknames, commissions, library import and so on): their server routes and data are kept. The Merchants panel in play is parked the same way, the one Settings overlay holds storytelling cost and Delete Character only, and New Campaign makes *A Most Potent Brew* and nothing else (Zach, 2026-12-23). Don't wire any of it back without a ruling. `tests/dead-screens.test.js` holds this, the import part from the bundler's graph.

## The tertiary look (tertiary-play, 2026-12-23)

Everything outside the creator sits in one `.tt` root (`components/shell/TertiaryRoot.jsx`), and `styles/tertiary.css` holds its tokens and every screen's rules. Light or dark is the creator's own stored choice. A page picks its paper by class: `.tone-play` in play, `.tone-table` for talk outside the story, the shell's otherwise. **Colour comes from tokens, never a raw value**: a raw one is wrong in light or dark. Companions and the AI Behavior panel still wear `.legacy-dark` until their own job.

Play (`DMSession.jsx`, cards in `PlayCards.jsx`) is three columns: where you are, the story, and one side panel with tabs. A waiting roll is read off the DM's last message (`waitingOn`) and shown as a card with a **typed box: no button rolls a d20**. A level begun and left is kept in the browser (`level-up:<id>:<level>`) and nothing is written until the last press. `tests/tertiary-play.test.js` clicks the whole path; `node tests/live/tertiary-play-live.mjs look` drives the real server in headless Chrome with recorded replies and takes a picture of every screen, free, and `live` plays it on the main voice.

# Brief — in-session memory: a person remembers what they were told

## The finding

From the Kimi integration stress tests
(`docs/pm/reports/kimi-integration-REPORT.md`): within one long
session, a person forgets what they were told about 20 turns
earlier. At turns 50, 100, 150 and 200, Odile could not recall the
horse's name told to her on turn 1. The facts were not in the
prompt: while a person speaks, the engine sends only the last 40
messages they heard (`MAX_HEARD = 40`,
`server/services/campaignKnowledgeService.js`), the rolling summary
is not used for a speaker, and it did not keep the facts anyway.
Kimi correctly said it did not know rather than inventing. Across
sessions, memory works.

This is an engine limit, not a model limit, and it breaks the
people-and-memory promise inside the session where the player
actually feels it.

## What to build

A speaker's prompt must carry what that person was told earlier in
the session, beyond the last 40 heard messages, without breaking
knowledge scoping:

1. **Heard-facts carry-over.** Facts stated in a person's hearing
   earlier in the session (names, promises, debts, injuries,
   places, decisions) reach their later turns in compact recorded
   form. Reuse the recall ledger and recorded-past machinery where
   it fits; do not build a parallel memory system if the existing
   one can carry it.
2. **Knowledge scoping unchanged.** A person only ever receives
   what they heard or could know. Secrets stay locked to those who
   know them; nothing leaks through the carry-over. The
   secret-locking tests must still pass.
3. **Bounded size.** The carry-over is capped like the recall
   section (whole records, omitted count reported in diagnostics,
   never secret text). Prompt cost per turn must not grow without
   bound across a 200-turn session; report the measured prompt
   size at turns 50/100/150/200.
4. **No invention surface.** The carry-over is recorded material,
   not a model-written summary promoted to fact. If a summary is
   used at all, recorded fact overrides it, exactly as recall
   already rules.

## Tests

- Reproduce the finding first: the 200-turn scenario, horse's name
  told on turn 1, queried at 50/100/150/200 — fails before, passes
  after. Live probes inside $5; fixtures for the rest.
- Knowledge scoping: a secret told to one person never reaches
  another through carry-over; a fact told while a person was
  absent never reaches them.
- Pronoun and epithet queries against carried facts.
- Prompt size and cost measured across the long session; no
  unbounded growth.
- Existing recall, invention-fence, and secret-locking suites
  still green.

## Standing warnings

- Migrations 130 and 131: back up before starting the server on
  the real database. Disposable test data only; nothing seeded;
  no Order of Dawn's Light material.
- No player-facing model or provider names; no computing language
  in player-facing copy.
- Report Understanding-first at
  `docs/pm/reports/in-session-memory-REPORT.md`; brief at
  `docs/pm/in-session-memory/BRIEF.md`.
- Stop and flag any material contradiction instead of guessing.

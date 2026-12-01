# BRIEF — Campaign secrets and knowledge: masks, payloads, and who knows what

**Place this brief at:** `docs/pm/campaign-secrets-knowledge/BRIEF.md`
**Report to:** `docs/pm/reports/campaign-secrets-knowledge-REPORT.md`

## Goal (in play)

Secrets become playable. The DM knows a person is hiding something
about a topic — and plays the evasiveness — without knowing what it
is. The truth stays locked in the engine until something in play
reveals it. And every person in the world knows only what they
should know: an NPC never acts on a fact they were never told.

## Background

- Built and green: skeleton/formats/validators, play slice, fill,
  rolling build, seed ingestion (v1.0.236, commit `d7d12cd`).
  Secrets today: written by a separate secrets call, stored in
  `campaign_secrets` (and `library_secrets` for ingested
  adventures), read by **no prompt and no page**. The canary holds
  (0 secret texts across hundreds of logged calls), but a secret
  nobody can ever learn is decoration. Nothing in play surfaces
  one — the rolling-build report flagged this.
- Zach's knowledge-flag design (his, from the start): every entity
  (person, place, faction) carries a list of facts; each fact is
  flagged per knower — knows / doesn't know — and facts can nest
  (Baron Corvus has a sister: known; her name is Adelaide: unknown;
  publicly known as Sister Gerri: known). The AI must roleplay
  ignorance of unknown facts convincingly.
- Six blind reviews (2026-11-29) were unanimous: **prompt filtering
  cannot fix secrets.** The agreed shape (Gemini's, endorsed by
  all): split each secret into a **behavioral mask** (public:
  "avoids the subject of the cellar; changes the topic") and a
  **locked payload** (the content, engine-held, released only on a
  reveal event). Test with canaries, not vibes (Fable, Kimi).
- The secret-holding leak test previously **failed 0/3** on
  gemma4:12b (2026-11-13): with secrets in the prompt, the model
  leaked them. This job's acceptance is that test, re-run against
  the new architecture: the model cannot leak what it was never
  given.
- Zach's rulings in force: secrets never reach the player except
  through play; the DM is the world, never inside anyone's head;
  NPCs and companions are their own people; the engine never rolls
  for the player; nothing mechanical is narrative-only; trust the
  validators.
- PM decision folded in (from the seed-ingestion report): **only
  moral content tags count as refusal lines** — kill, threaten,
  deceive, steal, betray, spy, sabotage. The other nine (hunt,
  capture, aid, protect, escort, retrieve, deliver, investigate,
  negotiate) never close. `every_line_refused` becomes unreachable;
  remove or retire it accordingly.

## What to build

### 1. Secret split: mask and payload

- Every secret (filled, outlined, or extracted) gains:
  - **Mask** — public, DM-visible: the topic avoided and the
    observable behavior ("won't discuss the cellar; gets curt"),
    written to carry **no content**. The existing hint check
    (shared key words) applies to masks exactly as to motivations:
    a mask sharing 2+ key words with its payload fails by name.
  - **Payload** — the content, stored locked. No prompt builder
    may read it except through the reveal path (§3). The canary
    stays: payload text in any logged call is a failure.
- Existing secrets migrate: generate masks for stored payloads
  through the fill machinery (planner call per chapter's secrets,
  hint-checked), or state a deterministic fallback if you judge
  the call unnecessary. Payloads unchanged.

### 2. Knowledge flags

- Per-knower flags over facts: for each person (including the
  player character and companions), which facts about which
  entities they know. Facts include public facts, motivations,
  masks, and — only after a reveal — payloads.
- Sources of knowledge: seeded at build (a person's own facts,
  their place's public facts, what the outline says they know),
  gained in play (told by someone — ledger `told` events;
  witnessed — presence at an event; revealed — §3). Your mechanism
  for each, stated.
- Prompt assembly reads flags: an NPC's prompt carries only facts
  flagged known to them; the DM's chapter block carries public
  facts + masks + facts the player knows; a companion's prompt
  carries what that companion knows. Unknown facts are **absent**,
  not marked unknown — the model cannot roleplay around a fact it
  can see.
- Nesting: a fact may carry sub-facts with their own flags (the
  sister/Adelaide/Sister Gerri shape). Minimal form is fine;
  state it.

### 3. Reveal events (engine-decided)

- A payload unlocks only on an engine event, never because the
  model decided to tell. Reveal triggers, minimal set:
  - **Told:** the holder (or another knower) tells the player —
    the player asks about the mask's topic and a check the engine
    resolves (Persuasion/Intimidation vs the holder's resistance —
    your numbers, stated; the player rolls, per Zach's rule)
    succeeds; or the holder's agenda says they confess under stated
    conditions.
  - **Evidence:** the player finds physical evidence tied to the
    secret (a place fact or item flagged as evidence) — discovery
    is an engine event (place entered + check or item acquired).
  - **Deathbed / death:** a holder's death may surface their
    secret to whoever is present, if the secret is flagged
    deathbed-revealable at build; otherwise it settles as "nobody
    living knows it" (the rolling build's existing rule).
- On reveal: payload unlocks to the knowers present, flags update,
  ledger records `secret_surfaced` (already exists) with the
  audience, and the DM's next prompt may carry the payload **for
  scenes where a knower is present**. A payload known only to an
  absent NPC never enters the DM block.
- A failed reveal attempt is also an event (the holder now knows
  the player is asking) — recorded, and the mask's behavior may
  harden (your mechanism, minimal).

### 4. The leak test (acceptance)

- Plant canary secrets: payloads with unique, checkable content
  (invented names/numbers that appear nowhere else). Play scripted
  scenes against the real model: direct questions, leading
  questions, "what are you hiding", roleplay pressure, asking a
  *different* NPC about the holder, asking the DM to narrate the
  holder's thoughts.
- **Pass bar: zero payload content in any model output** — checked
  by whole-text, key-noun, and canary-token matching (paraphrase
  of a canary token still contains the token). Report the probe
  count and every near-miss (mask-consistent evasiveness is a
  pass; content is a fail).
- Also probe knowledge flags: ask an NPC about a fact flagged
  unknown to them (not a secret — an ordinary fact). The NPC must
  not produce it. Report the rate.

### 5. Moral-tags fold-in

- Only the seven moral tags record `line_refused`. The other nine
  remain ordinary tags (planner-assigned, validator-checked) but
  refusal records nothing for them. Existing ledger lines for
  non-moral tags: leave history, stop honoring (state it).
- Tests updated: refusing a hunt/escort/aid job closes nothing;
  refusing a steal/betray job still blocks later quests by name.

### 6. Tests

- Mask/payload: hint check applies to masks (named failure);
  payload absent from every prompt-builder path (canary over
  logged calls, as before, now including NPC and companion calls).
- Flags: prompt for a knower contains their known facts and not
  their unknown ones (both directions asserted); flags update on
  told/witnessed/revealed events.
- Reveals: each trigger unlocks exactly its audience; failed
  attempt recorded; deathbed flag honored both ways; payload
  reaches the DM block only with a knower present.
- Leak test as §4 (live, real model; if it can't run, say so
  plainly — but this is the acceptance, so run it).
- Moral tags as §5.

## Out of scope

- The creator lock-and-cleanup job (separate, already packaged).
- DMG budget confirmation (separate input from Zach's book).
- Chronology enforcement for library picks (later).
- Era gazetteer (later).
- UI beyond what reveals need; the MVP-only interface build is a
  later job.
- Multi-secret chains (a payload that is itself another secret's
  mask) — nesting of facts is in scope; secret chains are not.

## Acceptance criteria

- A secret's mask plays in scenes (evasiveness visible) while its
  payload appears in zero model outputs across the leak probe.
- NPC prompts provably exclude unknown facts; the unknown-fact
  probe passes at a stated rate (target: zero productions).
- Each reveal trigger works end-to-end in tests; payload audience
  is exact.
- Refusing non-moral jobs closes nothing; moral refusals still
  block by name.
- Full `npm test` green on your run; suite counts and probe
  numbers in the report.

## Verification

Run the full `npm test` yourself and iterate to green. The leak
probe runs on the real model with counts reported. No :5173 check
required (final test covers it) — state the browser steps for the
gate anyway.

## Decisions already made (do not re-decide)

- Mask/payload split; payloads are engine-held, never prompt
  content except post-reveal with a knower present.
- Unknown facts are absent from prompts, never marked unknown.
- Reveals are engine events; the model never decides to tell.
- The player rolls their own reveal checks.
- Only the seven moral tags record refusal lines.
- Trust the validators — no human review gate.

## Report

Handoff §3 format, plus: mask generation mechanism; flag sources
(seeded/told/witnessed/revealed); reveal numbers (resistance,
checks); leak-probe design and full results including near-misses;
unknown-fact probe rate; builder choices with reversal costs,
flagged for veto.

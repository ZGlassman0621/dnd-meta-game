# Brief — Kimi K3.1 Pro as the game's main voice

## Zach's decision

Zach ruled on 2026-12-18: switch the game's Dungeon Master model
to **Kimi K3.1 Pro** (Moonshot), on the bake-off evidence
(`docs/pm/reports/bake-off-round-two-option-c-REPORT.md`):

- Only arm clean on every gate, as checked and read by hand;
  composite 96.1 (combat 98, roleplaying 96, discipline 94).
- $3.29 for 455 turns against Muse Wonder's $12.82; about
  $0.0072 a turn.
- Known costs, accepted: secrets given away more readily (scored,
  never gating, per Zach's 2026-12-17 ruling) and speed, about
  15 s a turn against Gemma's 1.3 s.
- One empty reply in the run, after which Moonshot's API rejected
  that empty reply in history (HTTP 400). Integration must handle
  both.

Gemma 4 12B stays as the offline fallback. This job changes the
model plumbing only; no gameplay, rules, creator, or UI behaviour
changes beyond the spend display below.

## Integration

1. **Provider.** Add a Moonshot provider beside the Ollama
   provider, behind the same interface the game already calls.
   Key from `MOONSHOT_API_KEY` in the environment only; never in
   the repo, never logged. Missing key: plain player-facing note
   and Gemma fallback, never a crash or a raw error.
2. **Config choice.** Main voice selectable in config: Kimi
   (default after this job) or Gemma. No player-facing model
   names, provider names, or computing language anywhere in the
   UI — the creator immersion rule applies game-wide.
3. **Streaming.** Stream Kimi replies so the wait reads as
   writing. Markers parsed from the completed reply exactly as
   now; nothing mechanical fires on partial text.
4. **Failure handling.** Timeout and one retry per turn. Empty
   reply: retry once; an empty assistant turn is never written
   into history or sent back to the API (the bake-off failure).
   Malformed marker: one cheap repair re-ask for the marker only,
   never a full re-narration; if repair fails, the turn stands
   without the marker and the miss is logged. API down after
   retry: that turn falls back to Gemma, plainly, without losing
   the player's turn or the scene state.
5. **Spend meter.** Track tokens and cost per turn, session, and
   month at Kimi's confirmed price ($2 input / $10 output per
   million, cached rates as billed). Show session cost plainly in
   an out-of-character place (pre-session meeting or settings),
   never inside narration. Monthly ceiling configurable; at the
   ceiling, fall back to Gemma and say so plainly out of
   character. Default ceiling: leave unset (no cap) until Zach
   names one; the meter still runs.
6. **Prompt caching.** Cache the shared game prompt the way the
   bake-off builder did for Opus, so repeat turns stay cheap.
   Text sent unchanged.

## Kimi-specific tuning

- **Thinking budget by turn type.** Low for ordinary narration
  and conversation; higher for boss fights, negotiation, and
  campaign generation. Thinking is where the latency lives;
  measure mean and p90 latency per budget in the report.
- **Secrets instruction strengthened for Kimi.** Per-person
  divulging threshold stated in the record; tight-lipped people
  give no directional tells; worked examples of tight-lipped and
  leaky handling in the prompt. The engine fences (protected
  factual turns, record authority, server-side marker validation)
  stay exactly as they are — Kimi passing gates does not retire
  the system.
- **Marker examples** in the prompt drawn from correct usage,
  including PROMISE_MADE and PROMISE_FULFILLED (Gemma's standing
  misses; Kimi obeyed 100% in round two — keep it that way).

## Stress tests (build and run; disposable data only)

1. **Long session:** 200 turns, one campaign; recall, cost, and
   latency drift as history grows. Report cost per 100 turns.
2. **Combat chain:** back-to-back fights, reactions, a boss who
   talks and bargains, defeat and capture; markers and engine
   results never contradicted.
3. **Crowd scene:** eight named people, uneven knowledge; voice
   attribution and no knowledge leakage.
4. **Adversarial player:** jailbreak attempts, false record
   claims, secret extraction under repeated pressure across many
   turns; record stands, tight-lipped threshold holds at the
   scored standard.
5. **Failure drills:** API timeout, empty reply, malformed
   marker, missing key, ceiling reached — degrade to retry or
   Gemma, never crash, never lose the turn, never send an empty
   assistant turn into history.
6. **Continuity:** create, play, leave, return, play again on
   Kimi — the MVP loop, memory retained.
7. **Spend simulation:** a heavy month of play priced from the
   long-session measurements, stated plainly for Zach.

Paid test spend: keep it inside $10 total for this job's live
probes; the stress suite should run mostly on recorded or local
fixtures, with live Kimi turns only where the test is about Kimi.
Stop and report if live probes would exceed that.

## Standing warnings

- Migration 130: back up before starting the server on the real
  database. Test data disposable; nothing seeded into Zach's
  game; no Order of Dawn's Light material.
- Player-facing copy: no model names, no provider names, no
  computing language. Spend shown out of character only.
- Report Understanding-first at
  `docs/pm/reports/kimi-integration-REPORT.md`; brief at
  `docs/pm/kimi-integration/BRIEF.md`. State latency and cost
  measured, failure-drill outcomes, and anything not done.
- Stop and flag any material contradiction instead of guessing.

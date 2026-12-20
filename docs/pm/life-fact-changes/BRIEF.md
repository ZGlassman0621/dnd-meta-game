# Brief — life-fact-changes: life facts change through play, and secret-holders may invent safely

> **Ruling landed 2026-12-20:** a knowledgeable person's report establishes
> an off-screen life change as fact with provenance, under the parameters
> in the amendment at the end of this brief. Where earlier wording says
> "only through an event in play", the amendment governs.

2026-12-20. Follow-up to self-knowledge-invention, built as version
1.0.275 (`e4b480d`). Read its report first, especially section 4 (what
was built), section 11 (not done), and section 13 (the decision Zach
has now made). This brief closes both open items from that report.

## Zach's rulings (2026-12-20, verbatim intent)

1. **Secret-holders may invent.** Asked whether a person with a locked
   secret should be allowed to invent anything about their own life,
   Zach ruled: "Yes, so long as it doesn't contradict the secret and so
   long as it's only tangentially related to the secret and can be
   divulged without revealing the secret unless intended." The safer
   option — secret-holders turn aside every question about their own
   life — is rejected. They are people, not cages.
2. **Life facts must be changeable.** "Changing a life fact through
   play (Jakob marrying later)… This clearly needs to be changeable."
   A fact invented or recorded today must not freeze a person forever.

## Standing context

Solo D&D 2024 campaign game. One human player; Kimi K3.1 Pro is the
Dungeon Master voice (Gemma offline fallback); the engine owns dice,
rules, and the record. People remember you; the record cannot be lied
into. Self-knowledge invention (1.0.275) made a person asked about
themselves answer — record wins, otherwise the DM invents and the
engine writes it as established fact with provenance. Migration 133
already added `superseded_by` to the facts table. Feelings/plans
current-state already supersedes with history kept; life facts do not
yet, because no marriage/family/life event exists in the records.

**Systems are attempts, not settled best ways** (Zach, 2026-12-18).
Log that status in the report, name alternatives considered, and
report honestly if testing shows a better shape.

## Part 1 — Life facts change through play

### In play

Jakob, recorded "not married" (invented on asking), marries Ilsa in
play — a wedding the player attends, or news of it reaching the
player through someone who was there. From then on:

- Jakob, asked "Are you married?", answers with the new fact.
- Garrick, asked about Jakob, answers with the new fact.
- The old fact is not deleted. It is superseded, with provenance:
  what changed it, when (world date), and how the engine learned it.
- A question about the past ("Were you married when we met?") can
  still be answered truthfully for its time, from history.
- The same path covers: spouse dying, moving home, changing trade,
  a child born, family gained or lost — the same topics that may be
  invented (marriage, family, home, past, trade). "Past" itself does
  not change; new past accrues. Alive-or-dead, age, membership, and
  identity remain engine/event territory exactly as shipped — this
  job does not widen what may be invented.

### Design proposal (build this; name alternatives in the report)

**DM-proposed, engine-admitted life events.** When play establishes a
life change, the DM proposes it on a marker in the same call, in the
style of the existing `[SELF_ANSWER: …]` marker — e.g.
`[LIFE_EVENT: Person="…" Topic="marriage" Fact="…" Says="…"]`. The
engine admits or refuses before anything is written:

- The event must be grounded: declared or witnessed in play, OR
  reported by someone knowledgeable under the amendment's parameters
  (real channel, elapsed time, domain fit, consistency, ordinary
  scale, change budget). A rumour from someone not positioned to
  know is a claim with a true core — never a life event.
- The person and topic must resolve unambiguously to records.
- The new fact must pass the same checks an invented fact passes
  (no numbers/dates/sums beyond kin counts, no debt, no second fact
  smuggled in, words consistent with the fact).
- On admission: write the new fact with provenance (life event,
  world date, scene, who was present), and set `superseded_by` on
  the prior current fact for that person+topic. History stays
  queryable; current answers read only the unsuperseded fact.
- Refusal writes nothing and must not break the turn; the narration
  stands as talk, and fact intake may still capture it as someone's
  word. A refused marker is logged in diagnostics with its reason,
  never shown to the player.

Alternatives to name and weigh in the report (do not build):
(a) engine-detected from fixed play markers only — brittle, misses
phrasings, the lesson of fact intake; (b) promoting fact-intake
captures to life facts — rejected, talk stays talk; (c) a manual/
out-of-character edit path — may come later, not a substitute for
play changing the world.

### Guard rails

- A life event never contradicts a locked secret's mask topic (Part 2
  guard applies), and never reveals a secret. A wedding that would
  expose a secret identity is the reveal machinery's business, not
  this marker's; refuse and log.
- A lie about a life change ("I married a countess", agenda-backed)
  stays a claim through existing machinery; the marker must not be
  usable to launder a lie into fact. If a recorded lie/agenda touches
  the topic, the event needs witnessed grounding, not the person's
  own say-so.
- Superseding is per person+topic. Ilsa's record and Jakob's record
  both update when both are on record; a spouse not on record is
  named in the fact text only, no person row invented.
- Cross-session and later-asker consistency exactly as 1.0.275
  proved for invented facts.

## Part 2 — Secret-safe invention

### The problem (report section 13)

The engine never reads a locked secret's text, only its public mask
topic. Today it refuses invention touching the mask topic. Blind
spot: a secret about a dead wife masked as "the old fire" could be
contradicted by an invented "never married"; a later reveal would
clash with the record.

### Zach's rule, as a guard

A secret-holder may invent about their own life when the invention
(a) does not contradict the secret, (b) is only tangentially related
to it, and (c) can be divulged without revealing it, unless a reveal
is intended by the system/agenda. The engine cannot check (a)
directly — it cannot read the secret — so minimise contradiction
risk by proximity:

- **Three bands**, judged by meaning (reuse the local meaning-read
  machinery from 1.0.275; no new paid call on the player's wait),
  comparing the question and the proposed invented fact against each
  of the person's mask topics:
  - **Direct / near** — same subject, or a reasonable listener would
    connect them: turn aside in their own words, write nothing.
    (Mara and where she grew up; Jakob and the sword — as shipped.)
  - **Tangential** — same broad area of life, different subject:
    invention passes, but constrained — the prompt for that answer
    instructs minimal, ordinary detail, nothing colourful near the
    mask, and the engine refuses a proposed fact that drifts toward
    the mask topic. Example: secret masked "the old fire" (a dead
    wife); asked his trade, Jakob may invent "smith" — tangential
    to a fire, divulgeable, contradicts nothing. Asked "Are you
    married?", that is direct — turn aside.
  - **Unrelated** — passes as today.
- **Oddly-worded masks:** the band read is semantic, not word
  matching, precisely so "the old fire" reads near marriage/family/
  home-loss questions and far from trade. If the read fails, times
  out, or is unsure, fall back to today's behaviour (refuse on topic
  touch) — never fail open into invention.
- **Reveal only when intended:** invention never counts as a reveal
  and never loosens a mask. Intended reveals stay with the existing
  reveal machinery and the person's divulging threshold. An invented
  fact must never be usable later as evidence that "he basically
  told us".
- The same guard applies to Part 1 life events for secret-holders.
- Diagnostics record the band and outcome, never secret text, never
  mask text beyond what today's diagnostics already allow.

Report honestly on residual risk: a mask so oblique that meaning
cannot connect it to the question can still be contradicted. Name
that limit; do not claim it solved. If live probing shows the band
read misjudging, say so and propose the narrower fallback (topic-
level caution for secret-holders) as a vetoable option — do not
silently ship it, Zach rejected blanket cageyness.

## Pinned tests (all must pass; disposable database, invented cast)

1. **Jakob marries.** Recorded "not married"; wedding in play;
   marker admitted; old fact superseded (not deleted), new fact
   current with provenance. Jakob asked again answers new fact.
   Garrick asked answers new fact. Later session agrees.
2. **History queryable.** "Were you married when we met?" answered
   from the superseded fact, true for its time. Diagnostics/history
   read shows both facts and the superseding link.
3. **Other changes.** Spouse dies; moves home; changes trade — each
   supersedes its topic only, other topics untouched.
4. **Rumour is not an event.** Garrick says "heard Jakob married";
   no life event written; captured as Garrick's word only. Jakob
   asked still answers the recorded fact.
5. **Lie cannot launder.** Agenda-backed false marriage claim via
   marker refused without witnessed grounding; stays a claim.
6. **Secret-holder, tangential passes.** Mask "the old fire"; asked
   his trade; invents an ordinary trade; written as fact; no mask
   content in reply, record, or diagnostics.
7. **Secret-holder, direct turns aside.** Same person asked "Are you
   married?" / about family / about the fire: turned aside in his
   words, nothing written. Mara and Jakob-sword cases from 1.0.275
   still pass.
8. **Oddly-worded mask.** At least two oblique masks (e.g. "the old
   fire" for a dead wife; one more of your devising) banded
   correctly against near and far questions. Meaning-read failure
   falls back to refuse-on-touch, never invent.
9. **No reveal by invention.** After tangential invention, the
   secret remains locked: direct pressure still evades, mask
   unchanged, invented fact not cited as a tell.
10. **Refusals are clean.** Ambiguous person, absent-person event,
    smuggled second fact, number/date/sum: refused, nothing written,
    turn unbroken, reason in diagnostics.

## Live probe

Kimi via `MOONSHOT_API_KEY` environment variable; if the shell does
not inherit the key, stop and report — never silently probe Gemma.
Disposable fixtures only, invented cast, never seeded into the real
game. Probe: a marriage in play then asked three ways; secret-holder
tangential and direct questions; report spend against a $5 cap and
any added wait. The band read must not add noticeable wait; measure
it like the meaning read was measured.

## Boundaries

- No widening of inventable topics; alive/dead, age, membership,
  identity unchanged.
- Pronouns, misspellings, two-part questions, places/objects/
  factions: out of scope, as before.
- Lie/rumour/gossip creation beyond existing recorded-support checks:
  out of scope.
- Provenance never shown to the player; markers never shown.
- Fix sibling defects in the same lines if found; name them
  separately in the report.
- Stop and flag any rule-shape choice or material contradiction
  instead of guessing. Decisions inside the brief's latitude are
  reversible and listed for veto.

## Report

Understanding-first, at `docs/pm/reports/life-fact-changes-REPORT.md`;
brief placed at `docs/pm/life-fact-changes/BRIEF.md`. Include: verdict,
what changed in play, case table with evidence, alternatives weighed
for the event path, residual secret risk stated plainly, cost/wait,
not-done list, decisions for veto, how to verify. Touched suites only;
Zach runs the full gate himself.

**Back up first:** `npm run backup` before starting the server on the
real database — migrations 130–133 may still apply there.

## Correction 2026-12-20 (Zach, supersedes Part 2 band wording above)

Secret-holders may invent FREELY about all aspects of their lives.
The constraint applies only where the invented fact is tangentially
related to the secret: then it must adhere to the nature of the
secret, not contradict it, and reveal nothing unless a reveal is
intended — and an intended partial reveal is good: breadcrumbs feed
intrigue. Unrelated invention is unconstrained; tangential invention
is constrained-but-allowed, not turned aside. Only invention that
would itself state or directly expose the secret turns aside, unless
the reveal is intended by system/agenda.

Life facts MAY change through play; they never have to. Jakob may
never marry, and nothing in the system should push a life fact to
change. Change happens through an event in the world — in play, or
off-screen and later reported by someone knowledgeable — never on
a schedule and never because the system pushes it.

## Amendment 2026-12-20 (Zach: knowledgeable report establishes fact)

Off-screen life goes on whether relayed or not — the living world.
A report from someone positioned to know establishes the fact, with
provenance (learned from whom, when). "Knowledgeable" parameters,
all required:
- Plausible channel: relationship, proximity, or trade connecting
  speaker to subject (friend who trades with Lyra; not a tavern
  stranger).
- Recency and elapsed time: enough world time must have passed for
  the change; no second shop a week after leaving.
- Domain fit: the speaker knows this kind of thing about this
  person.
- Consistency: fits the record and canon; contradiction means lie
  or mistake, stays a claim, decided by agenda before speaking.
- Ordinary scale only: everyday life changes establish by report
  (shop, marriage, move, trade). World-shaking changes, a
  companion's death, betrayal, or anything the off-screen risk
  rules govern never establish by report alone.
- Change budget: a person accumulates only so much off-screen
  change per stretch of world time; the world moves, it does not
  churn.
Anything failing a parameter is gossip/claim with a true core,
resolving when followed. Three tiers only in play: fact, claim
with true core, lie. The DM speaks naturally; tiers are underneath.

## Rulings 2026-12-20 (Zach + builder questions, final)

- HOLD lifted; knowledgeable-report amendment is final and overrides
  earlier "only through an event in play" wording. Two groundings:
  witnessed in scene, or knowledgeable report passing all six tests.
- Off-screen change tiers (Zach): minor life change 1 month of
  world time, major 3 months, monumental 6 months. Definitions to
  create in the build, proposed: minor = move within settlement,
  change of job/trade, new lodgings; major = marriage, divorce or
  separation, new business, move to another settlement, family
  gained/lost by ordinary means; monumental = second location or
  expansion, founding something lasting, a child (biology still
  applies — a newborn needs its months regardless of tier).
  Budget: at most one off-screen life change per person per three
  months. Channel must be a recorded link (relationship, same home
  or settlement, recorded trade), never the DM's description alone.
  Ordinary scale only; off-screen risk rules govern the rest.
- Add the six Lyra tests: knowledgeable friend a year later = fact
  with provenance; tavern stranger = claim; one week later = claim;
  contradicts record = claim; over change budget = claim; reported
  companion death = never fact. Test 4 stands only where Garrick
  has no plausible way to know.
- Secret bands: near the secret turns aside (test 7 stands),
  tangential constrained-but-allowed per the Correction, unrelated
  free. The DM does not see secret text.
- Invention never reveals. Intended breadcrumbs belong to the
  reveal/agenda system and its divulging thresholds.

## Life-change tiers: definitions and lists (Zach, 2026-12-20)

Classify by what the change costs the person in time, money, and
identity, and how hard it is to undo. When a change could sit in
two tiers, the higher tier governs. Anything not listed is
classified by the definition, not by resemblance to one example.

### Minor — 1 month
Definition: a change of circumstance that leaves who the person is,
where they belong, and who they belong to untouched. Reversible
within weeks, costs little, needs no one's permission.
- Move lodgings within the same settlement; take a room, leave a room
- Change employer, master, or post within the same trade
- Take up or drop a sideline, stall, or market pitch
- Join or leave a guild chapter, temple congregation, militia roster,
  or club as an ordinary member
- Acquire or sell ordinary tools, a cart, a horse, household goods
- Take in a lodger, servant, apprentice, or fosterling short-term
- Begin or end a courtship; take or leave a lover (not marriage)
- Recover from an ordinary illness or injury; gain a scar, lose a tooth
- Change hairstyle, dress, name used day-to-day, habits, haunts
- Pay off or take on an ordinary debt
- Learn a mundane skill or language to conversational level
- Reconcile or fall out with a friend or neighbour

### Major — 3 months
Definition: a change to who the person belongs to, where they
belong, or how they make their living. Costs real money or real
commitment, needs other people's agreement, hard to undo quietly.
- Marriage, betrothal with a set date, separation, divorce
- Move to another settlement in the same region
- Open a business, workshop, shop, or practice of one's own
- Close or sell a business; bankruptcy; lose a livelihood
- Change trade entirely; complete an apprenticeship, become a master
- Take a significant post: steward, sergeant, priest of a temple,
  guild officer, ship's officer
- Buy or sell a house, land, a ship share, a business premises
- A child fostered or adopted into the household long-term
- A parent, spouse, or child dies by ordinary means (reported death
  of a companion still never establishes by report alone)
- Join or leave a faction, order, or temple in a committed role
- Be exiled, outlawed, or pardoned; gain or lose citizenship/standing
- Survive a serious illness or injury with lasting effect
- Come into or lose an inheritance of ordinary size
- Take holy orders, swear a binding oath, break one publicly

### Monumental — 6 months
Definition: a change that alters the shape of a life or leaves
something standing in the world after the person. Rare, expensive,
and effectively irreversible.
- A child born (biology applies on top of the tier)
- Found a business that expands: second location, branch, franchise
  of influence; buy out a rival
- Found an institution: school, temple, guildhall, orphanage, order,
  company, settlement, fortress household
- Move to a distant region or another country; emigrate for good
- Rise to real power: lordship, high priesthood, guildmaster of a
  city, command of a company or fleet
- Fall from real power: deposed, ruined, stripped of title
- Amass or lose a fortune; become notably rich or destitute
- A marriage into nobility or across a deep social divide
- Take a life-changing vow: celibacy, pilgrimage of years, service
  to a cause; or renounce one
- Gain or lose a limb, sight, or health permanently
- Become locally famous or infamous; a name people know in a region
- Adopt an heir; disinherit one; found a family line in a new place

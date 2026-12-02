# BRIEF — Creator polish: Zach's final-test notes

**Place this brief at:** `docs/pm/creator-polish/BRIEF.md`
**Report to:** `docs/pm/reports/creator-polish-REPORT.md`

## Goal (in play)

The character creator explains itself. Every choice shows what it
is and what it does, in the world, before the player picks it —
and a new character can always be finished.

## Background

- These are Zach's notes from his final browser test (2026-12-01),
  testing the creator at v1.0.238. One item is a hard blocker
  (item 8); the rest are presentation and clarity. Nothing here
  changes mechanics except where stated.
- Standing rules: the immersion rule (rules in full where
  necessary; never provenance, ruleset labels, or computing
  language); the lock on species/class/subclass after creation
  (built in the merged job — do not weaken it); grayed-out options
  are shown disabled, never hidden (proficiency dedup rule);
  fix-as-you-find-it for siblings.
- Zach's tooltip principle (new, 2026-12-01): **each heading or
  question carries its description directly under it.** Tooltips
  are for showing how a choice affects gameplay and for explaining
  rules (e.g. what Radiant or Necrotic damage is) — not for
  describing the question itself.

## Items

### 1. Species picker: two banks

Split into two lists, each alphabetical: available species first,
then unavailable ("coming soon") species. No mixing. Grayed-out
presentation for the unavailable bank stays as built.

### 2. Mixed Ancestry descriptors

- "Heal Prof. Bonus number d4s once per long rest" — spell out
  "proficiency" in full. Survey for other abbreviations in
  trait/feat text and expand them the same way.
- "Forgo the theme origin feat for +4 power budget" — this needs
  an explanation where it appears: what the theme origin feat is,
  where it is chosen (Stage 3, Past and Path), and what giving it
  up buys. Player-facing words; the mechanics don't change.

### 3. Size description

Size currently has no description of what it does. Add one where
Size is chosen: what Small vs Medium actually affects in play
(space, squeezing, carrying, weapon handling — whatever the engine
actually implements; describe only what is true in this game, and
say so in the report if size is mostly descriptive today).

### 4. Tooltip principle applied (creator)

- Where a tooltip merely describes its own heading/question (e.g.
  "Where are you from?"), move that text to a descriptor line
  directly under the heading and remove the tooltip.
- Tooltips that explain gameplay effects or rules stay as tooltips.
- Apply across the creator stages; report every tooltip moved,
  kept, or removed. The banned-phrase sweep from the merged job
  must stay green.

### 5. Ancestry feats: visible selection + random option

- Replace the dropdown with a selectable list: every feat visible
  at once with its name and description, so the player can compare
  before choosing.
- Add a **randomize** option: the player may let the game choose
  (roleplaying stance: ancestry isn't chosen). The random pick is
  shown before commit and can be re-rolled or replaced by a manual
  pick — your mechanism, stated.
- Where a feat grants a choice of skill or language proficiency
  (e.g. Relentless Drive), each option carries a short in-game
  description of what proficiency in it looks like. Source the
  descriptions from existing skill/language text where it exists;
  do not invent rules.

### 6. Class and Calling: two lists

Same shape as species: available classes alphabetical, then
"coming soon" classes alphabetical. Gray-out rules unchanged
(Magus, Blackguard, Scholar, Warrior of Waves).

### 7. Past and Path: order, sections, sub-choices, caps

- Options alphabetical, same presentation family as species.
- **Skills and tools in separate sections.** Every option carries
  a description (e.g. Navigator's Tools — what it is, what it's
  for). A player must be able to tell what they're choosing.
- **Sub-choices appear:** picking "Musical Instrument" (and any
  sibling with variants — gaming sets, artisan's tools, etc.)
  offers the specific choice. Survey the list for all such cases.
- **Cap behavior:** when the pick limit (3) is reached, remaining
  options gray out until one is unselected. (The dedup rule's
  grayed-not-hidden presentation applies.)

### 8. Abilities, Skills, and Spells

- **BLOCKER — Common language:** saving fails with "languages:
  must include the species language (Common)" because Common is
  never granted by default. Zach's call: keep the requirement;
  **grant Common automatically to every character** at creation.
  The grant must be visible on the sheet like any other language,
  and the error must become unreachable for this cause.
- **Manual score entry:** typing clamps per keystroke (typing "1"
  becomes 3, then "11" becomes 18). Fix so a player can type
  naturally: either dropdowns from 3 to 18, or free typing with
  clamping only when the field is left (blur) — your call, stated.
  The 3–18 range itself does not change.
- **"Final lists" heading:** rename to something a player
  understands (your wording, reported).
- **Scholar access text:** "Scholar access for the Scholar class
  itself comes via the Seal Agreement erudite application
  (Diplomat), not via this classes array" — this reads like an
  internal note. Rewrite in player-facing words that say what it
  means for choosing spells, or remove it if the page already says
  it. Survey spell descriptions for siblings of the same kind.

## Fences

- Presentation and the one auto-grant only. No mechanics changes:
  feat effects, budgets, caps, and the lock are untouched.
- No new tooltips beyond item 4's moves; descriptions come from
  existing game text where it exists — never invent rules text.
- The 2024 book wins on conflict.
- Targeted suites only (creator suites + any suite covering files
  touched) plus `vite build`. Zach runs the full gate.

## Acceptance criteria

- A new character can be created start to finish with no language
  error; Common appears on the sheet.
- Species and class pickers show two alphabetical banks; Past and
  Path is alphabetical with skills/tools split, described, with
  sub-choices and cap gray-out.
- Ancestry feats are a visible comparable list with a working
  randomize option.
- Manual scores can be entered naturally (test the typing path).
- Tooltip sweep green; moved/kept/removed list in the report.
- Targeted suites green; suite counts in the report.

## Report

Handoff §3 format, plus: every tooltip moved/kept/removed; the
size description and what size actually does in the engine today;
the randomize mechanism; the manual-entry fix chosen; any sibling
fixes; builder choices with reversal costs, flagged for veto.

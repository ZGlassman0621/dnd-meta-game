# Brief — loot-systems-review: loot is found in the world, never awarded for a kill

**Run this job on Opus 5.6.** It is large: audit, engine, prompts, economy, inventory, and UI all touch it, and the subtle double-pay and silent-grant bugs are the point.
**Placement:** this file goes in the repo at `docs/pm/loot-systems-review/BRIEF.md`. Your report goes at `docs/pm/reports/loot-systems-review-REPORT.md`.
**Working copy:** `D:\DnD Meta Game` on Zach's PC. Pull the working branch first (`git pull origin phase-4-hybrid-combat`). Never build on main; it is stale. Both combat jobs were committed and pushed by Zach on 2026-12-24 — verify you are on top of them before starting, and say the start commit in the report.
**Read first:** `docs/pm/HANDOFF.md` (brief format, build rules), then this brief in full. If this brief contradicts the live build, stop and say so in the report — do not guess past it.

## Goal (in play)

Loot lives where it plausibly lives. A rat carries nothing; a hat of wizardry is in the nest, the storeroom, the dead wizard's pack. Nothing is announced until the party searches. Big treasure is planned into the world; pocket loot is rolled when an unplanned body is searched. Magic items are found unidentified, identified by spell or study, attuned up to three, sold or traded through people who actually deal in them, and never tailored to the party. Companions divide loot as people in conversation, not by an automatic split. Searching takes time on the clock. Gear wears, can be stolen only fairly, and passes to an heir only if it is recovered or banked.

This is one job. You may phase it internally (suggested order in "What to build"), but you must not drop items. Anything you cannot finish is named in the report as not done, with why — never silently dropped. Where this brief says a number is Zach's, it is not yours to change. Where it says propose, propose in the report and build the narrowest safe default only if the brief says to.

## Background

### Where this comes from

MVP systems review, loot section, 2026-12-24: Zach answered 23 loot questions (LQ1–LQ23 below), several by supplying research he had gathered and endorsing it. Earlier settled ground (2026-12-23) is restated in section A and is not re-opened. Combat is built and committed; this brief builds on it, it does not redo it.

### Known faults — audit first, verify current state, do not assume

These were proven on 2026-12-23. The combat jobs may have touched some of them; the notes do **not** confirm per-kill magic loot was removed. Your first phase is an audit that states, with evidence, which of these still exist in the live build:

1. **Every kill silently put 1–2 magic items in the pack**, unannounced, with real names despite the unidentified rule. If any per-kill grant path still exists, remove it: kills give nothing; loot is found by searching a plausible source.
2. **Dungeon Master loot could pay twice** — the same find granted by both engine and narration paths. One authoritative record; a find pays once.
3. **No commons from level 5** — rarity dealing skipped common items above low levels. Commons are the heaviest tier at low levels and remain possible above them.
4. **Unidentified items named on the Character Sheet inventory tab** (open edge carried from the combat follow-up report). An unidentified item shows its sensory description everywhere, never its real name — sheet, prompts, narration, logs the player can see.

Report the audit result per fault: still present / already fixed (cite the commit or code) / partially present. Fix what is present. Root-cause, do not reword: if the engine or the Dungeon Master attempts a grant it should not attempt, find why it attempted it.

### What already works — verify, do not rebuild

- Magic-item discovery states (unidentified → partial → identified) and dealing without replacement were built in November; cursed path engine-ready but dormant (no catalog item flagged cursed). Verify against live code; extend, don't duplicate.
- Economy basis (2026-12-22): prices from data, 2024 book first, Aurora's Catalogue as price reference only, skilled services 2 gp/hour. Loot pricing uses it; do not invent a second price system.
- Companion inventories were ruled 2026-12-23 (a companion casting Revivify must actually carry the costly material). If companion inventories are not yet built, loot division in this brief still records ownership per person; flag the dependency in the report rather than building a throwaway inventory.

## What to build

Suggested phases: (1) fault audit + removal of per-kill grants and double-pay; (2) sources and tiers; (3) identification, attunement, curses; (4) division, selling, buying, commissions, upgrading; (5) beast components, durability, theft, inheritance; (6) prompts/UI truth pass. Phase internally as you like; drop nothing.

### A. Settled ground (2026-12-23, restated — build to it)

1. **Found, not awarded.** Loot is found where it plausibly lives, never awarded per kill. The engine deals only from a source that could plausibly hold it. The Dungeon Master does not announce searching or finds until the party opts to search.
2. **Beasts yield body components** (rat: meat, fur, bones) — detail in LQ19 and section C.
3. **Four treasure tiers** by challenge rating / party level, endorsed by Zach:
   - Tier 1 (party 1–4, CR 0–4): copper/silver/small gold, 10–50 gp gems, 25 gp art, Common and Uncommon magic.
   - Tier 2 (5–10): hundreds of silver/gold, 50–100 gp gems, 25–250 gp art, Uncommon and Rare.
   - Tier 3 (11–16): thousands of gold/platinum, 500–1,000 gp gems, 250–750 gp art, Rare and Very Rare.
   - Tier 4 (17–20): tens of thousands, 1,000–5,000 gp gems, 2,500–7,500 gp art, Very Rare and Legendary.
   Commons heaviest at low tiers. **Hoards roughly once per tier of play**; extra vaults from heists or an occasional extra hoard are fine if level-appropriate.
4. **Rarity chart** (Zach supplied 2026-12-24, recorded as useful): Common 1st+ ~100 gp; Uncommon 1st+ (mostly 3–4) ~400 gp; Rare 5th+ ~4,000 gp; Very Rare 11th+ ~40,000 gp; Legendary 17th+ ~200,000 gp (2024 base values; 2014 ranges Common 50–100, Uncommon 101–500, Rare 501–5,000, Very Rare 5,001–50,000, Legendary 50,001+). Use for pricing where item data has no price; book/data price wins where it exists.
5. **Loot plan (2026-11-07/08), still standing:** one loot pool, order doesn't matter; whimsical tone fine; cursed items keep; giant items stay giant, no resizing; firearms allowed but genuinely rare (scarcity, not rarity); one registry entry per magic item, no duplicates; commons heaviest tier. Dynamic item growth (item XP, thresholds 50/150/300) is recorded from that plan — verify whether it is wired; if it conflicts with LQ12 upgrading, report the conflict, do not silently pick one.

### B. Zach's 23 loot rulings as requirements (2026-12-24)

**LQ1 — Planned big loot, rolled pocket loot.** Major treasure is planned ahead: bosses, chests, dungeon hoards, quest rewards, dealt from the tier tables at adventure/room build time. Magic items in enemy hands are used in the fight (the captain drinks his potion, swings his +1 longsword — and may drink the second potion if you don't drop him). Unplanned NPCs (killed guard, tavern patron, random traveler) roll pocket loot at search time by social tier:
- Peasant/commoner: 1d6 copper (maybe 1–2 silver), pocketknife, bread crusts, lucky charm.
- Guard/bandit/soldier: 2d6 silver and 1d4 gold, waterskin, dice, ration pack.
- Merchant/noble/guild agent: 2d10 gold, signet ring, fine cloak, or a plot hook (coded letter, IOU, bounty notice).
Visible gear is lootable as seen; enemy armor is battered/bloodstained/sized wrong and sells for half price at best. No check to search obvious pockets (10 seconds, automatic); Intelligence (Investigation) only for hidden things (false boot heel, sewn-in vial, secret compartment).

**LQ2 — Floating loot.** 2–3 minor rewards held behind the scenes; if the party skips the room they were meant for, they surface in the next chest or enemy actually found. Player never sees the mechanism. Floating items obey tier and plausibility — a floating reward never lands on a rat.

**LQ3 — Identification.** Seeing an item used in a fight does not identify it unless it had an obvious visual tell (flaming blade: seen; plain +1 longsword: just a fine sword that hit hard). Handling a magic item senses something extraordinary (impossibly balanced, never rusts, faint hum) without revealing properties. Two routes to full identification: Identify spell (slot, or 10-minute ritual) or a short rest spent focusing on one item, no check. Identifying and attuning cannot share the same short rest — one rest each. Identification reveals properties, use, and whether attunement is required.

**LQ4 — Curses.** Rare nasty surprise, not a regular tax on finding things. Curse stays hidden from Identify and short-rest study unless the item's own text says otherwise. "Can't let go" is only one curse type — do not assume it for all cursed items; curse behavior comes from the item's data. Wire the dormant cursed path to real catalog flags for a small, rare set; report how many items you flagged and why those.

**LQ5 — Attunement limit three.** Book shape. Engine enforces; a fourth attunement requires ending one first.

**LQ6 — Selling magic items: all four routes exist in the world.**
1. Hub broker / traveling collector (noble collector, retired archmage's curio shop, thieves' guild fence, extraplanar merchant): buys common/uncommon on the spot at about 50% of base value, in major cities or as a recurring road contact.
2. Barter magic for magic: two unwanted items toward one wanted item of similar rarity, or discount on stronger.
3. Factions, temples, guilds: temples trade potions/scrolls/resurrection services for relics and enchanted weapons; academies and nobles trade favors, deeds, strongholds, influence for rare artifacts.
4. Downtime sale (Xanathar's shape): one workweek and 25 gp spreading word, one Charisma (Persuasion) check, offer 50–150% of base price; low roll can bring a shady or rival buyer (a hook, not a punishment). Full downtime system is post-MVP — implement this as the between-sessions/session-start single roll it is described as, not a downtime framework.
Gems and art sell at full value; weapons/armor at half (battered enemy armor half at best, per LQ1). A small-town blacksmith does not have 500 gp for a +1 longsword — buyer wealth is real.

**LQ7 — Coin weight: middle ground plus bag of holding early.** Ignore coin weight under 1,000 coins (20 lb). Massive hoards (20,000 copper = 400 lb; 10,000 gold = 200 lb) make hauling part of the puzzle: wagon and mules, guards, converting to platinum/gems, or leaving some behind. A bag of holding (500 lb capacity, 15 lb satchel) is placed early, around level 3–4, through planned/floating loot — not guaranteed by a timer the player can see. General encumbrance otherwise only for the obviously absurd (iron statue, three suits of plate).

**LQ8 — Division by conversation.** No formal shares, no rotating first pick. Companions ask for what they want as people; the player decides in conversation. Engine records who owns/carries what after the conversation; it never auto-splits.

**LQ9 — Coin division is also conversation.** No default party purse split. A Session-Zero-type conversation with companions — every few sessions, and when a new companion joins — covers loot and gold agreements; agreements reached are recorded and honored until renegotiated. If no agreement exists, coin found stays undivided (recorded as party-held) until they talk; the engine does not invent a split.

**LQ10 — Consumables are supplies, stronger is scarce.** Basic Potions of Healing (50 gp) and cantrip/1st-level scrolls are common goods. Shop stock by settlement: hamlet/village 1–2 potions, no scrolls (maybe one at a shrine); market town 2–5 potions, 1d4 random utility scrolls; major city 5–10+ potions plus 1–2 greater, dedicated magic shop with curated list. Greater/Superior/Supreme potions: dungeon treasure, quest rewards, or commissioned alchemist in a major city (days, 100–5,000+ gp). Scrolls: cantrip/1st common ~25–75 gp at wizard towers/temples/magic shops; 2nd–3rd uncommon ~150–500 gp, 1–2 random in a city shop; 4th+ rare+, almost never sold openly — ancient libraries, lich lairs, major favors. **Scroll house rule (LQ10b):** anyone may attempt a scroll with an Arcana check, DC 10 + spell level — not only classes with the spell on their list. Zach: "it'll create more fun moments." Failure behavior follows the book's scroll rules where they exist; if the book is silent for this house-rule path, propose in the report.

**LQ11 — Commissions MVP, true crafting post-MVP.** Recorded design for later: tool proficiency (+ Arcana for magic), mundane at half price in materials, 50 gp progress per workweek / 10 gp per day (2024), magic crafting cost/time/exotic-ingredient CR by rarity (Common 50 gp/1 workweek/CR 1–3; Uncommon 200/2/CR 4–8; Rare 2,000/10/CR 9–12; Very Rare 20,000/25/CR 13–18; Legendary 100,000/50/CR 19+; consumables half), formula/blueprint required, tool mapping (smith's, leatherworker's, woodcarver's/tinker's, herbalism, alchemist's, calligrapher's). Do not build player crafting now. **Commissions are MVP:** a craftsman makes it for pay — price from economy data and the rarity/crafting table as the cost basis, time passes in the world, exotic ingredient may be required as a quest-shaped input (that is how beast components matter). Learning a tool proficiency by training (10 workweeks minus Intelligence modifier, 25 gp/week) is downtime — post-MVP with crafting; record, don't build.

**LQ12 — Upgrading: both routes, available to Dungeon Master and player.**
1. Pay-the-difference commission: +1 (Uncommon, 200 gp craft cost) to +2 (Rare, 2,000) costs the 1,800 gp difference and the time difference (8 workweeks), done by a master runesmith while the party adventures; thematic special ingredient required (dragon's blood quench, elemental forge, star-metal).
2. Evolving/vestige items: dormant (+1) → awakened (+2 plus minor property) → exalted (+3 plus signature ability) on story beats — deeds of valor, absorbing power, personal arc resolution. The engine tracks item tier and the trigger that advanced it; the Dungeon Master proposes the beat, the record is engine truth.
A small flavor perk on upgrade, tied to how it was upgraded (dragon-fire: dim light on command or +1d4 fire once per turn; temple-blessed: counts as silvered, glows near undead/fiends; storm-tempered: Thunderwave or Misty Step once per long rest). Perks are real mechanics, engine-applied, never narration-only.

**LQ13 — Quest rewards set before the quest begins; haggling allowed.** The reward exists in the record before acceptance. The party may negotiate it up in conversation before accepting; a changed reward updates the record. No reward invented at hand-in that was not set or negotiated.

**LQ14 — Searching advances the clock.** Pocket search is seconds; room search and harvesting are minutes, and the clock moves in a way the player can feel when something is coming. Time costs are recorded consistently (propose the minute values per search type in the report if none exist; do not present invented values as Zach's).

**LQ15 — Trapped loot somewhat rare.** Locked and trapped containers exist; banked Perception may spot the trap, thieves' tools open locks. A trap is a memorable event, not a tax on every chest.

**LQ16 — Named items are unique forever.** One registry entry per magic item, dealt without replacement, never repeats in the same world — including across heroes and campaigns (same world, same rules). Generic items (+1 sword) may repeat.

**LQ17 — Loot is not tailored.** Adventure independence holds for loot: a cleric finds a wizard's spellbook; maybe a wizard companion uses it, maybe it is held until a wizard is met, maybe it is trade goods. No class-fit weighting in dealing.

**LQ18 — Inheritance by physical and legal logic.** Gear and carried gold stay on the body; recover the body and the party may hand signature gear and coin to the heir/friend; body lost in a dragon's lair means retrieval is the adventure. Banked wealth and property pass to named next-of-kin/will executor (a ~10% death tax/legal fee is in the supplied material as an option — propose, don't settle). Bastion: heir claims the deed and keeps paying staff, or after weeks equal to the dead character's level without orders, hirelings abandon and loot it (Bastions themselves are post-MVP; record the succession rule, build only the asset/ownership record it needs). Heir inherits titles, debts, faction allies — and enemies. Every character sheet carries a next-of-kin/beneficiary note. Avoid double wealth: heir does not combine full new-character wealth with recovered gear. Heir starting level is deferred to the level-up section — do not settle it here.

**LQ19 — Beast components and harvest.** Yield: pelts, hides, feathers, teeth, claws, antlers, raw meat (replaces rations); alchemical parts — venom glands, thick hides, giant eagle feathers, and kin. Harvest check Wisdom (Survival) or Nature, DC 10–15 by rarity/delicacy. **Failure ruins the component; no failure cost except on a natural 1** (cost shape from the fiction — propose examples in the report). Components are real inventory with uses: food, sale, commission ingredients (LQ11), upgrade ingredients (LQ12).

**LQ20 — Loot hooks planted consciously, regularly.** The Dungeon Master plants loot hooks as a major component of the game — coded letters, maps, signet rings, IOUs — done consciously, not as random noise. A hook, once found, resolves to something real in the record (a place, person, debt, or recorded falsehood); never narrate a hook the engine cannot resolve. At most one strange/story find per looting scene alongside normal loot (standing intake judgment), and it arrives through search like everything else.

**LQ21 — Magic is shopped for.** Specialty shops sell magic items; a master blacksmith sells very expensive, very high quality, potentially even legendary items. Stock is curated and finite (LQ10 settlement shapes), prices from data/rarity chart, and a legendary on a shelf has a name, a history, and a price that reflects both. Buying is conversation with a person, not a vending menu.

**LQ22 — Durability MVP ("Notched & Dented").** Mundane weapons, shields, armor: 3 notches before broken. Magic items: 5+ notches, never permanently destroyed, only dulled until repaired.
- Damage: natural 1 on a weapon attack → weapon gains 1 notch. Critical hit taken → armor or shield gains 1 notch (player chooses which if carrying a shield; companions/enemies by their own logic). Acid/fire/corrosive monsters (rust monster, black pudding, massive acid trap) inflict 1 notch on hit.
- Effect: 1 notch worn, no penalty (warning). 2 notches damaged, −1 to attack/damage (weapon) or −1 AC (armor/shield). 3 notches broken, unusable until reforged by a smith.
- Repair: long-rest camp maintenance (proficient tools or whetstone/maintenance kit, 1 hour, removes 1 notch from up to two items); Mending removes 1 notch from a mundane item, cannot restore broken without materials and a forge; town blacksmith restores all notches for 10% of base cost.
- Notches are visible in UI/inventory and stated in narration when they change. Backup weapons matter — drawing one mid-fight is a real moment, engine-supported.

**LQ23 — Theft is fair or it doesn't happen.** Thief rolls Dexterity (Sleight of Hand) against passive Wisdom (Perception), or active Perception if on high alert. Never steal core gear silently: no prized sword or spellbook vanishing off-screen without a fair chance to notice and react. Theft becomes an immediate mini-chase: a tug at the belt, the thief spotted darting into the alley — an encounter, not a punishment. Attuned items are worn securely, nearly impossible to lift in a crowd; loose pouches, keys, letters are the realistic targets. This applies to companions with sticky fingers too — as people, with reasons already true in the world.

### C. Cross-cutting constraints

- **One authoritative record.** Every item, coin amount, owner, location, identification state, attunement, notch count, and hook exists once in the record. Narration uses only what exists. No double-pay, no silent grants, no item in two packs.
- **Player hears only the Dungeon Master's voice**; the Dungeon Master hears the engine as absolute fact. No engine announcement lines, no real names of unidentified items, no hidden DCs in any player-facing text.
- **Nothing mechanical is narration-only.** Identification, attunement, curses, perks, notches, theft checks, harvest checks, haggling outcomes — engine-applied or not claimed.
- **Failure always has a reason already true in the world** (no buyer, ruined gland, stolen pouch, abandoned bastion).
- **Homebrew separate from 2024 rules with source tags**; 2024 wins except where Zach's rulings above say otherwise (scroll house rule, durability, floating loot are tagged house rules).
- **Fix-as-you-find-it:** same defect in a sibling path gets fixed in this job and reported. Do not over-engineer rare edges; name known edges in the report.

## Out of scope

- True player crafting and tool-proficiency training (post-MVP, LQ11). Commissions only.
- Full downtime system (post-MVP). The LQ6 downtime sale is the single-roll shape only.
- Bastions as a system (post-MVP). LQ18 records succession/assets only.
- Heir starting level (level-up section). Do not settle.
- Grid/map (post-MVP, combat ruling). Search areas stay theater-of-the-mind.
- The 167 narration-only reactions (their own job). Do not fold them in.
- Spare the Dying engine effect, Bane player d4 ask, Slow leftovers (combat follow-up open edges) — not loot; leave for their job unless a loot path directly collides, and say so if it does.
- Test-data purge, feelings decay, creator fence, slower revival, client audit fixes — wider queue, not this job.

## Acceptance criteria

In play, on a throwaway database, each demonstrable:

1. Kill a creature, do not search: nothing enters any pack, nothing is announced. Search a plausible source: finds appear once, recorded, announced in Dungeon Master voice.
2. Unplanned NPC body searched: pocket loot by social tier within LQ1 ranges; visible gear as seen; hidden item requires Investigation.
3. Planned boss/chest loot matches its tier; a skipped room's floating reward surfaces at the next plausible find, never on an implausible source.
4. Enemy uses a magic item in the fight; taken afterward it is unidentified (sensory description only, including on the sheet) until Identify or short-rest study; attunement needs its own rest; fourth attunement refused until one ends.
5. A cursed item (rare) does not reveal its curse to Identify or study; curse behavior matches its data, not a generic can't-let-go.
6. Division conversation: companion asks, player decides, ownership recorded per person; coin stays party-held until an agreement exists; a Session-Zero-type agreement is recorded and honored next find.
7. Selling: broker buys uncommon at ~50%; barter and temple/guild trade paths resolve; downtime sale single roll 50–150%; small-town smith cannot buy what he cannot afford. Buying: specialty shop stock finite and priced; master smith's legendary is named, historic, expensive.
8. Consumables: settlement stock shapes hold; anyone attempting a scroll rolls Arcana DC 10 + level.
9. Commission and both upgrade routes resolve with cost, time, ingredient, and (for vestige) recorded story trigger; flavor perk applies mechanically.
10. Quest reward exists before acceptance; haggling changes the record; hand-in pays the recorded amount once.
11. Searching advances the clock visibly; trapped container is rare, spot-able by banked Perception, openable with thieves' tools.
12. Named item never dealt twice in the world; loot not tailored to party class.
13. Beast harvest: success yields components; failure ruins; natural 1 carries a cost; meat can replace rations.
14. Durability: natural 1 notches the weapon; critical hit notches armor/shield by choice; 2 notches −1; 3 broken; camp/Mending/blacksmith repair shapes work; magic item dulls, never permanently destroyed.
15. Theft: Sleight of Hand vs passive Perception; core/attuned gear never silently taken; a lift becomes a noticed mini-chase.
16. Inheritance records: gear on body, banked assets to next-of-kin, debts/enemies/titles transfer, next-of-kin note on sheet, no double wealth.
17. Hoard over 1,000 coins triggers hauling as a problem; bag of holding placed around level 3–4 through play, capacity enforced.

## Verification

- **Prove a throwaway database before running any suite or live scene.** On 2026-12-22 suites wrote to the real database. Six test-era backups must never be restored from. State the proof in the report.
- Run touched suites to green yourself; Zach runs the full gate — never claim it. New/changed behavior gets tests; test asserts on rolled outcomes model every branch (natural 1s, crits, curse triggers). Static-check named imports against actual exports; `node --check` proves syntax only.
- **Live scenes on the main voice, throwaway database, spend-verified** so a silent offline fallback cannot fake a pass. **Cost cap $3**; stop and report rather than spend past it. Cover at minimum: search-and-find with no per-kill grant, unidentified item through identification, division conversation, a sale or commission, harvest or durability in play. State spend against cap in the report.
- **Secret-leak check every prompt change** — no secret, hidden difficulty, unidentified item's real name, floating-loot mechanism, or engine-internal wording reaches the player. Report the result.
- Audit section first in the report: the four known faults, each with current-state evidence.

## Decisions already made

All of sections A and B. In particular, do not re-open: found-not-awarded; tiers and hoard frequency; floating loot behind the scenes; attunement three; all four selling routes; commissions now, crafting later; both upgrade routes; named items unique; loot untailored; durability MVP; theft fairness.

### G. Open implementation details — propose, do not settle

Propose these in the report with a recommendation; build only the narrowest safe default where stated, and label it a default awaiting Zach:

1. Search/harvest minute values per type (LQ14).
2. Death tax percentage, if any (LQ18).
3. Natural-1 harvest cost shapes (LQ19).
4. Scroll house-rule failure behavior where the book is silent (LQ10b).
5. Which catalog items carry curse flags, and how rare "rare" is as a dealing weight (LQ4) — build the mechanism and a small flagged set; the weight is a proposal.
6. Dynamic item growth (item XP 50/150/300) vs LQ12 vestige tiers — conflict or complement? Report what is wired.
7. Broker/collector identity and placement cadence (LQ6/LQ21) — people in the world, not a menu; propose how they are generated and persist.

## Report requirements

`docs/pm/reports/loot-systems-review-REPORT.md`, HANDOFF §3 format, plus:

- Start commit, branch, version; throwaway-database proof.
- Fault audit (four known faults, evidence each) before build results.
- Per-ruling table: LQ1–LQ23 and section A items — built / verified already / partial / not done, with why.
- Suite results (files/assertions), live scenes with transcripts or summaries, spend vs $3 cap, secret-leak check result.
- Section G proposals, clearly labeled proposals for Zach, never as his rulings.
- Known edges left, named plainly.
- Whether anything is committed/pushed — state it; do not assume.

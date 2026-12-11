# Report: Homeland copy, in-universe only (2026-12-10)

## Verdict

**BUILT + GREEN** on the touched suites. The full `npm test` was not run, per the brief.

**Version pulled:** `phase-4-hybrid-combat` at `8a6fe15` (app version 1.0.263), up to date with origin. This job made it **1.0.264**, and the follow-up below **1.0.265**.

## What changed

All 14 world descriptions in the creator's Homeland step are rewritten. Each now describes only the place: its lands, peoples, gods or powers, and what life is like there. Genre and tone labels are gone, and so is every mention of D&D, Critical Role and "the game itself is set here".

Two Spelljammer **region** lines also named sourcebooks, so they are fixed too:

| Region | Before | After |
|---|---|---|
| Greyspace | Oerth’s crystal sphere — the world of Greyhawk and its moons, where the spelljammers trade. | Oerth’s crystal sphere — Oerth and its moons, where the spelljammers trade. |
| Krynnspace | Krynn’s crystal sphere — the world of Dragonlance and its three moons, where the gods watch. | Krynn’s crystal sphere — Krynn and its three moons, where the gods watch. |

Copy only. No layout, rules or data changes. The new descriptions are mostly a little longer than the old ones (about 260 to 360 characters).

## Every world, new description in full

### Birthright
Cerilia, where the old gods died in a single great battle and their power passed into mortal blood. Those who carry it rule, and a monarch’s strength is bound to the land. Humans, elves and dwarves live among its rival realms, and some heirs of the blood have become monsters.

### Dark Sun
Athas, a desert under a swollen red sun, where careless magic has drained the soil to ash and no gods answer. Sorcerer-kings rule the walled city-states through templars and slave labor. Elf nomads, halfling hunters of the mountain forests and insectlike thri-kreen live by water, wits and the powers of the mind.

### Dragonlance
Krynn, under three moons that govern its magic. The gods once hurled a mountain of fire at the world, and the continent of Ansalon still bears the scars. Knights of Solamnia, robed wizards, elves, dwarves and light-fingered kender share its lands, while the god Paladine and the Dragon Queen Takhisis contend for the world.

### Eberron
A world where magic is a trade: lightning rails cross the continent of Khorvaire, airships fill its skies, and dragonmarked families run its great businesses. A long war among its nations left one of them dead under grey mist, and the warforged, living soldiers built to fight in it, are free people. Many pray to the Sovereign Host or the Silver Flame.

### Exandria
A world the gods once nearly destroyed in a war among themselves, before sealing themselves away behind a divine gate. People still pray to them and build among the ruins of that age. On Tal’Dorei, a republic neighbors elven, dwarven and independent cities; on Wildemount, a stern human empire and a dynasty of dark elves watch each other across the mountains.

### Forgotten Realms
The continent of Faerûn on the world of Toril: walled cities and farming dales, ancient elven forests, dwarf holds under the mountains, and drow cities in the lightless Underdark. Its many gods are close at hand, and the ruins of fallen empires lie everywhere.

### Greyhawk
The Flanaess, eastern lands of the world of Oerth, where the remains of a great kingdom have broken into quarreling realms. Merchants, sellswords and wizards crowd the Free City of Greyhawk, the faithful call on Pelor, St. Cuthbert and Heironeous, and in the north the demigod Iuz rules a cruel realm of his own.

### Mystara
A world watched over by the Immortals, mortals who rose to godhood. The legions of Thyatis, the wizard-princes of Glantri, the dwarf clans of Rockhome and the halfling farmers of the Five Shires live side by side, with wild frontiers and far older mysteries beyond their borders.

### Planescape
Sigil, the City of Doors, a ring-shaped city where a doorway may open onto any plane for whoever carries the right key. Fiends, celestials and mortals share its crowded streets, factions quarrel over the meaning of existence, and the silent Lady of Pain rules, letting no god enter.

### Ravenloft
The Domains of Dread, lands adrift in an endless Mist, each ruled by a Darklord who is also its prisoner. Villagers bar their doors at night, distrust strangers and speak carefully of the gods, who seem very far away. The wandering Vistani are among the few who can travel the Mists.

### Ravnica
One city that covers an entire world, its towers built on the bones of older districts. Ten guilds run its courts, markets, armies, temples and sewers, and an old pact holds the uneasy peace between them. Humans, elves, goblins, vedalken and many others make their living in a guild’s service or in the cracks between.

### Spelljammer
Wildspace, the airless dark between worlds, crossed by ships that a spellcaster steers from an enchanted helm. Traders, pirates and navies of every people meet in asteroid ports, from hippo-headed giff to spiderlike neogi slavers, and each sailor brings along the gods of home.

### Strixhaven
Arcavios, a world where magic is studied in earnest and its greatest school is Strixhaven, founded by five elder dragons. Students come from every land to join the colleges of Lorehold, Prismari, Quandrix, Silverquill and Witherbloom, living among vast libraries, dueling grounds and old, unruly magic.

### Theros
A land of sunlit city-states, wine-dark seas and wild mountains, where the gods walk among mortals and their deeds shine in the night sky. Heliod, Thassa, Erebos and their kin reward devotion and punish pride. Humans share the world with leonin, satyrs, centaurs, minotaurs and tritons.

## Left alone, for you to decide

- **The names on the cards.** Several are product titles rather than names anyone in that world would use: Birthright, Dark Sun, Dragonlance, Planescape, Ravenloft, Spelljammer. The in-world names would be roughly Cerilia, Athas, Krynn, the Planes (or Sigil), the Domains of Dread and Wildspace. The names are stored on characters, so this was outside a copy-only job.
- **"Another setting…"** and its "Which setting?" box still use the word "setting".
- **Region descriptions** (apart from the two above) were not rewritten. A few read as story pitches, for example Savage Coast ("the adventurers seek their fortunes"), Xen'drik ("full of treasure and danger") and Precinct Ten ("fresh opportunity").

## Follow-up (1.0.265): timeless wording and a web check

- Eberron said "A century of war has just ended", which pins the player to a date. It came from Eberron's Last War, about a century long, which ends shortly before the books' usual starting year. Eberron, Dragonlance and Greyhawk no longer describe a current moment.
- Exandria now says Tal'Dorei has a republic. Dark Sun now calls the elves nomads and puts the halflings in the mountain forests.
- The descriptions above are the current ones.

## Accuracy

The lore was first written from memory, then checked by web search. The sources were mostly fan wikis, with some official Wizards of the Coast pages, and not the books themselves. The searches did not cover every detail: some color (for example how Ravenloft villagers regard the gods, or Strixhaven's dueling grounds) is still unconfirmed.

## Test results

All passed, no failures. Each was run with `npm test <name>`.

| Suite | Result |
|---|---|
| creator-next-stage1-origin | 209/209 |
| creator-test-notes-2-client | 1476/1476 |
| creator-polish | 50/50 |
| creator-polish-round-2 | 94/94 |

The creator was not opened in a browser, so the longer cards have not been checked visually.

## Files

- `client/src/data/originSettings.js`: the descriptions
- `package.json`, `client/package.json`: version 1.0.265
- `docs/pm/homeland-copy/BRIEF.md`: the brief

// The listed places of the Forgotten Realms, by when they stood: every region
// and home city the creator offers, under the name it carried at the time
// (creator-era-gating, 2026-12-27). The creator and the server both read this
// file, so what is offered and what a commit accepts cannot drift apart.
//
// A place has a stable `id` and one or more spans. A span is
//   { from, to, name, description, unsettled? }
// in DR years: from the first year it is true, up to but not including `to`.
// null is open: no known beginning, or still so. Between two spans a place is
// not offered at all. Two spans may share a name when only what can be said of
// the place changed.
//
// WHERE THE DATES COME FROM: Zach's era table (docs/pm/creator-era-gating/
// BRIEF.md) and, for Mulhorand, Unther, Evermeet and the cities added since,
// the sources listed in docs/pm/reports/creator-regions-cities-REPORT.md.
// Never add a remembered date. Where neither settles a boundary, `unsettled` says so and what was chosen.
// Three rules made the choices:
//   - A range ("10th to 11th century", "926/937") starts at its END: a place is
//     offered once it is certain to be there.
//   - A nation starts at its founding, not at the first settlement there.
//   - Text that names something the table does not date starts at LATER_AGE.
//
// Descriptions are player-facing: in-universe only, never a year, never talk of
// eras, and nothing that is not yet there. `unsettled` is never shown.
//
// Dependency-free on purpose: the server imports it too.

// The year a new campaign opens in when it has recorded none. The brewery
// chapter's own year (server/data/campaignOutlines/brewery.js); a test pins them.
export const DEFAULT_CAMPAIGN_YEAR = -360

// The descriptions this file inherited were written when campaigns opened in
// 1492 DR. What they say about rulers and recent events belongs to that age.
const LATER_AGE = 1492

const undated = (what) => `The table gives no year for ${what}; the older description starts at 1492.`

// A city's `regions` are the region ids it is listed under for someone from there.
export const REALMS_REGIONS = [
  { id: 'aglarond', spans: [
    { from: 1065, to: LATER_AGE, name: 'Aglarond', description: 'A forested peninsula kingdom of half-elves on the Sea of Fallen Stars.' },
    { from: LATER_AGE, to: null, name: 'Aglarond', description: 'A forested peninsula kingdom of half-elves on the Sea of Fallen Stars, ruled by the Simbul — a powerful sorcerer-queen — and long at war with Thay.', unsettled: undated('the Simbul’s rule') },
  ] },
  { id: 'amn', spans: [
    { from: 460, to: LATER_AGE, name: 'Amn', description: 'A merchant nation south of the Sword Coast, where gold matters more than gods or kings.' },
    { from: LATER_AGE, to: null, name: 'Amn', description: 'A wealthy merchant nation south of the Sword Coast, ruled by the Council of Six, where gold matters more than gods or kings.', unsettled: undated('the Council of Six') },
  ] },
  { id: 'anauroch', spans: [
    { from: null, to: -339, name: 'Netheril', description: 'An empire of archwizards, whose cities ride the air above a land slowly turning to desert. No realm holds more magic, or trusts it more.', unsettled: 'The table gives Netheril’s end but no founding: its start is left open.' },
    { from: 10, to: LATER_AGE, name: 'Anauroch', description: 'The Great Desert — the buried ruins of fallen Netheril under endless sand.', unsettled: 'Between Netheril’s end (-339) and the name Anauroch (10) the table gives the land no name: nothing is offered.' },
    { from: LATER_AGE, to: null, name: 'Anauroch', description: 'The Great Desert — the buried ruins of fallen Netheril under endless sand, haunted by phaerimm and the returned City of Shade.', unsettled: undated('the return of the City of Shade') },
  ] },
  { id: 'border-kingdoms', spans: [
    { from: 1400, to: null, name: 'Border Kingdoms', description: 'A patchwork of petty realms between the big powers, where a sword and a charter can make you a king — briefly.', unsettled: 'The table says "mostly 1300s/undated": the end of that century is used.' },
  ] },
  { id: 'calimshan', spans: [
    { from: -7800, to: null, name: 'Calimshan', description: 'An ancient desert empire of genies, assassins, and merchant princes on the southern coast, rich and decadent.', unsettled: 'The table gives three years (-7800/-6060/-5005) without saying which one the name dates from: the earliest is used, the same as Calimport’s.' },
  ] },
  { id: 'chult', spans: [
    { from: -3000, to: null, name: 'Chult', description: 'A jungle peninsula of dinosaurs, yuan-ti, and lost cities — deadly, wild, and full of ruins no one has mapped.', unsettled: 'The settlement year is approximate (c. -3000); Mezro follows in -2637.' },
  ] },
  { id: 'cormanthor', spans: [
    { from: -4000, to: 261, name: 'Cormanthor', description: 'The great elven empire of the eastern forest, ruled by its Coronal from a shining capital grown among the trees. Few who are not elves are welcome there.' },
    { from: 261, to: 714, name: 'Cormanthor', description: 'The ancient elven forest, and in it Myth Drannor — the greatest elven city ever built.' },
    { from: 714, to: LATER_AGE, name: 'Cormanthor', description: 'The ancient elven forest, and in it the broken towers of Myth Drannor — once the greatest elven city ever built.' },
    { from: LATER_AGE, to: null, name: 'Cormanthor', description: 'The ancient elven forest, home to the ruins of Myth Drannor — the greatest elven city ever built, and its most haunted.', unsettled: undated('the fall of Myth Drannor') },
  ] },
  { id: 'cormyr', spans: [
    { from: 26, to: LATER_AGE, name: 'Cormyr', description: 'The Forest Kingdom — a land of deep woods and sworn knights, loyal to its crown.' },
    { from: LATER_AGE, to: null, name: 'Cormyr', description: 'The Forest Kingdom — a strong, well-ruled land of knights, Purple Dragons, and War Wizards, and the heart of the Dalelands’ trade.', unsettled: undated('the Purple Dragons or the War Wizards') },
  ] },
  { id: 'dalelands', spans: [
    { from: 1, to: 348, name: 'Dalelands', description: 'A loose confederation of farming dales at the forest’s edge — peaceful villages, old woods, and trouble from every direction.' },
    { from: 348, to: null, name: 'Dalelands', description: 'A loose confederation of farming dales between Cormyr and the Moonsea — peaceful villages, old forests, and trouble from every direction.' },
  ] },
  { id: 'damara', spans: [
    { from: 1075, to: LATER_AGE, name: 'Damara', description: 'A cold northern kingdom on the frontier of the Great Glacier — hard people, harder winters.' },
    { from: LATER_AGE, to: null, name: 'Damara', description: 'A cold northern kingdom on the frontier of the Great Glacier, rebuilt after the Witch-King’s fall — hard people, harder winters.', unsettled: undated('the Witch-King’s fall') },
  ] },
  { id: 'dragon-coast', spans: [
    { from: -349, to: null, name: 'Dragon Coast', description: 'A stretch of lawless port towns on the Sea of Fallen Stars, run by merchant lords, pirates, and thieves’ guilds.', unsettled: 'The table gives its first two towns (Westgate -349, Starmantle -29) and no year for the coast’s name: Westgate’s is used.' },
  ] },
  { id: 'evermeet', spans: [
    { from: -9000, to: 1385, name: 'Evermeet', description: 'A green island far out in the western ocean, the refuge and crown of the elves, where few who are not their kin are ever welcomed.', unsettled: 'Sources disagree on when elves settled the island (-9800, -9000) and put its making earlier still: -9000 is used.' },
    { from: 1487, to: null, name: 'Evermeet', description: 'A green island far out in the western ocean, the refuge and crown of the elves, lately returned to the world.', unsettled: 'Out of the world from 1385; the 1487 return rests on one source.' },
  ] },
  { id: 'great-dale', spans: [
    { from: -255, to: null, name: 'Great Dale', description: 'A vast, sparsely settled land of nomads and forest tribes east of the Moonsea, where the old ways still hold.' },
  ] },
  { id: 'great-glacier', spans: [
    { from: -2550, to: null, name: 'Great Glacier', description: 'A frozen waste at the top of the world, home to frost giants, remorhaz, and the lost cities of the ice.' },
  ] },
  { id: 'halruaa', spans: [
    { from: -259, to: null, name: 'Halruaa', description: 'A hidden magocracy of wizards in the southern mountains, where magic is a craft and the land is kept secret by illusions.', unsettled: 'Settled -339, but the name came somewhere in -292 to -259: the end of that range is used, and nothing is offered before it.' },
  ] },
  { id: 'high-forest', spans: [
    { from: null, to: -4700, name: 'High Forest', description: 'One of Faerûn’s oldest forests — trees past counting, and the treants and fey who tend them.' },
    { from: -4700, to: 882, name: 'High Forest', description: 'One of Faerûn’s oldest forests — treants and fey beneath its great trees, and the old elven realm of Eaerlann along its rivers.' },
    { from: 882, to: LATER_AGE, name: 'High Forest', description: 'One of Faerûn’s oldest forests — ancient elven ruins, treants, and fey.' },
    { from: LATER_AGE, to: null, name: 'High Forest', description: 'One of Faerûn’s oldest forests — ancient elven ruins, treants, and fey, and the home of the Emerald Enclave’s druids.', unsettled: undated('the Emerald Enclave') },
  ] },
  { id: 'hordelands', spans: [
    { from: null, to: -150, name: 'Raumathar', description: 'An empire of battle-wizards and horse soldiers on the great eastern steppe, and the bitter rival of Narfell.', unsettled: 'The table gives Raumathar’s end but no founding: its start is left open.' },
    { from: -150, to: null, name: 'Hordelands', description: 'The Endless Wastes — the great steppe of horse-nomads east of the Moonsea, where tribes ride and khans rule.', unsettled: 'The table gives no year for the name Hordelands: it is used from Raumathar’s end.' },
  ] },
  { id: 'icewind-dale', spans: [
    { from: 1100, to: null, name: 'Icewind Dale', description: 'A frozen frontier of Ten-Towns on the edge of the Spine of the World — barbarians, fishermen, and things under the ice.', unsettled: 'The table says "Ten-Towns 1000s": the end of that century is used.' },
  ] },
  { id: 'impiltur', spans: [
    { from: -74, to: LATER_AGE, name: 'Impiltur', description: 'A proud kingdom on the Easting Reach, whose knights hold the line against the wild lands around it.' },
    { from: LATER_AGE, to: null, name: 'Impiltur', description: 'A proud old kingdom on the Easting Reach, battered by demons and hobgoblins, whose paladins still hold the line.', unsettled: undated('Impiltur’s wars with demons') },
  ] },
  { id: 'kara-tur', spans: [
    { from: -1029, to: LATER_AGE, name: 'Kara-Tur', description: 'The far east of Toril — the great empire of the Shou and the lands around it, with their own gods, spirits, and ways of war.', unsettled: 'A land older than its nations, but the only year in the table is the Shou empire’s: that is used.' },
    { from: LATER_AGE, to: null, name: 'Kara-Tur', description: 'The far east of Toril — empires like Shou Lung and Kozakura, with their own gods, spirits, and ways of war.', unsettled: undated('Kozakura') },
  ] },
  { id: 'lake-of-steam', spans: [
    { from: -5000, to: null, name: 'Lake of Steam', description: 'A volcanic region of hot springs and geysers south of Calimshan, where fire giants and azer work the forges.' },
  ] },
  { id: 'lantan', spans: [
    { from: null, to: LATER_AGE, name: 'Lantan', description: 'An island of gnomish inventors, where strange machines are made — and kept secret from the mainland.', unsettled: 'Settled early, with no founding year in the table: its start is left open.' },
    { from: LATER_AGE, to: null, name: 'Lantan', description: 'An island of gnomish inventors, where strange machines and smokepowder are made — and kept secret from the mainland.', unsettled: undated('smokepowder') },
  ] },
  { id: 'maztica', spans: [
    { from: null, to: null, name: 'Maztica', description: 'A distant continent across the western sea — jungles, feathered warriors, and gods who demand blood.', unsettled: 'Offered as ancient land. The table’s Golden Age (400 to 1000) changes neither name nor description.' },
  ] },
  { id: 'moonsea', spans: [
    { from: 348, to: LATER_AGE, name: 'Moonsea', description: 'A hard, cold land around a black lake, where a handful of rough towns answer to no one.' },
    { from: LATER_AGE, to: null, name: 'Moonsea', description: 'A hard, cold land around a black lake — Zhentil Keep, the Zhentarim’s home, and a dozen rough towns that answer to no one.', unsettled: undated('Zhentil Keep or the Zhentarim') },
  ] },
  { id: 'moonshae-isles', spans: [
    { from: -11000, to: -9800, name: 'Moonshae Isles', description: 'Foggy islands off the Sword Coast, sacred to the Earthmother, where the fey of Sarifal keep the old woods.', unsettled: 'Sarifal’s year is approximate (c. -11000).' },
    { from: -9800, to: LATER_AGE, name: 'Moonshae Isles', description: 'Foggy islands off the Sword Coast, sacred to the Earthmother, where the fey of Sarifal and the elves of Synnoria keep the old woods.', unsettled: 'Synnoria’s year is approximate (c. -9800).' },
    { from: LATER_AGE, to: null, name: 'Moonshae Isles', description: 'Foggy islands off the Sword Coast where the Earthmother is worshipped, the Ffolk live simply, and the Northmen raid.', unsettled: undated('the coming of the Ffolk and the Northmen') },
  ] },
  { id: 'mulhorand', spans: [
    { from: -2135, to: 1385, name: 'Mulhorand', description: 'An old kingdom of river fields and desert on the eastern shore of the Alamber Sea, where god-kings walk among their people and priests govern beneath them.' },
    { from: 1487, to: null, name: 'Mulhorand', description: 'A kingdom beside the Alamber Sea, won back by its own people, where the old gods are honored openly and no one may be held as a slave.' },
  ] },
  { id: 'narfell', spans: [
    { from: -970, to: -150, name: 'Narfell', description: 'A cold eastern empire of demon-summoners, feared by all its neighbors, and the bitter rival of Raumathar.' },
    { from: -150, to: null, name: 'Narfell', description: 'A cold, broken land of ruins and tribes — once the empire of demon-summoning rivals to Raumathar, now little more than its bones.' },
  ] },
  { id: 'nelanther-isles', spans: [
    { from: -54, to: null, name: 'Nelanther Isles', description: 'A pirate-haunted archipelago off the Sword Coast, where every island has a captain and every captain has a price.' },
  ] },
  { id: 'north', spans: [
    { from: null, to: null, name: 'North', description: 'The wild north of Faerûn — frontier towns, barbarian tribes, dwarf holds, and ruins, from the Sword Coast to the Spine of the World.' },
  ] },
  { id: 'rashemen', spans: [
    { from: -4963, to: -150, name: 'Rashemen', description: 'A cold, wild land caught between warring empires, where berserkers guard the passes, spirits walk, and the land itself is sacred.' },
    { from: -150, to: null, name: 'Rashemen', description: 'A cold, spiritual land of witches (the Wychlaran) and berserkers, where spirits walk and the land itself is sacred.', unsettled: 'The table gives no year for the witches: the older description starts when the empires on either side (Narfell, Raumathar) end.' },
  ] },
  { id: 'ride', spans: [
    { from: null, to: LATER_AGE, name: 'Ride', description: 'The open plains of the Ride, where horse tribes follow their herds and answer to no one.', unsettled: 'The table calls its tribes undated: its start is left open.' },
    { from: LATER_AGE, to: null, name: 'Ride', description: 'The open plains of the Ride — horse tribes and the fortress-city of Glister, on the road between the Moonsea and the east.', unsettled: undated('Glister') },
  ] },
  { id: 'sembia', spans: [
    { from: 913, to: null, name: 'Sembia', description: 'A merchant kingdom of caravan lords and counting-houses between Cormyr and the Moonsea, where everything is for sale.', unsettled: 'The table gives 885/913: the later year is used.' },
  ] },
  { id: 'shaar', spans: [
    { from: null, to: null, name: 'Shaar', description: 'A vast southern grassland of nomadic tribes, where horses are wealth and the wind never stops.' },
  ] },
  { id: 'silver-marches', spans: [
    { from: 1371, to: null, name: 'Silver Marches', description: 'A confederation of free cities in the North — Silverymoon, Mithral Hall, Everlund — built to hold back orcs and worse.', unsettled: 'The table gives the founding and no end: it stays open.' },
  ] },
  { id: 'spine-of-the-world', spans: [
    { from: null, to: null, name: 'Spine of the World', description: 'The great mountain wall of the North — orc tribes, frost giants, dwarf delvings, and passes no one crosses lightly.' },
  ] },
  { id: 'sword-coast', spans: [
    { from: null, to: 1100, name: 'Sword Coast', description: 'The long, wild coast of the west — sea cliffs, fishing villages and small towns, and deep woods where the elves still live.' },
    { from: 1100, to: null, name: 'Sword Coast', description: 'The famous coast of the west — Waterdeep, Baldur’s Gate, Neverwinter, and the wild lands between them.', unsettled: 'The older description names Baldur’s Gate, so it starts when that city is offered.' },
  ] },
  { id: 'tashalar', spans: [
    { from: -553, to: null, name: 'Tashalar', description: 'A hot, jungle coast south of the Shaar, where yuan-ti and lizardfolk rule the ruins and the air is thick with snakes.', unsettled: 'The table gives -583/-553: the later year is used.' },
  ] },
  { id: 'tethyr', spans: [
    { from: -212, to: LATER_AGE, name: 'Tethyr', description: 'A kingdom of forests and plains in the southwest, home to the great Forest of Tethir.' },
    { from: LATER_AGE, to: null, name: 'Tethyr', description: 'A young kingdom of forests and plains south of Amn, rebuilt after civil war — and home to the Forest of Tethir.', unsettled: undated('Tethyr’s civil war') },
  ] },
  { id: 'thar', spans: [
    { from: 322, to: null, name: 'Thar', description: 'A badlands of ogres and orcs north of the Moonsea, where the ogre kingdom of Thar still threatens the civilized lands.', unsettled: 'The ogre kingdom is older than its only hard year, 322: that year is used.' },
  ] },
  { id: 'thay', spans: [
    { from: 922, to: LATER_AGE, name: 'Thay', description: 'A magocracy of Red Wizards — slavers and schemers — ruling from behind its plateau.' },
    { from: LATER_AGE, to: null, name: 'Thay', description: 'A magocracy of Red Wizards — necromancers, slavers, and schemers — ruled by the lich Szass Tam from behind its plateau.', unsettled: undated('Szass Tam’s rule') },
  ] },
  { id: 'thesk', spans: [
    { from: 937, to: null, name: 'Thesk', description: 'A merchant crossroads east of the Moonsea, where caravan towns grow rich on the Golden Way between Faerûn and Kara-Tur.', unsettled: 'The table gives 926/937: the later year is used.' },
  ] },
  { id: 'thindol', spans: [
    { from: null, to: 1, name: 'Thinguth', description: 'A jungle peninsula of lizardfolk and yuan-ti, south of Tashalar — wild, wet, and barely explored.', unsettled: 'The table says only "Thinguth pre-0": its start is left open and the name changes to Thindol at 1.' },
    { from: 1, to: null, name: 'Thindol', description: 'A jungle peninsula of lizardfolk and yuan-ti, south of Tashalar — wild, wet, and barely explored.' },
  ] },
  { id: 'underdark', spans: [
    { from: null, to: null, name: 'Underdark', description: 'The lightless world below — drow cities, duergar holds, mind flayers, and caverns so deep no map reaches them.' },
  ] },
  { id: 'unther', spans: [
    { from: -2087, to: 1385, name: 'Unther', description: 'A proud old kingdom of walled cities and watered fields on the shores of the Alamber Sea, ruled by god-kings and their priests.' },
    { from: 1487, to: null, name: 'Unther', description: 'A kingdom of walled cities on the shores of the Alamber Sea, lately come home and fighting to hold what was once its own.', unsettled: 'The 1487 return rests on one source dating it to the last days of 1486.' },
  ] },
  { id: 'vaasa', spans: [
    { from: 1038, to: LATER_AGE, name: 'Vaasa', description: 'A cold, grim land of monsters under the edge of the Great Glacier.', unsettled: 'The year the ice drew back is approximate (c. 1038).' },
    { from: LATER_AGE, to: null, name: 'Vaasa', description: 'A cold, grim land of ruins and monsters north of Damara, where the Witch-King’s shadow still lies heavy.', unsettled: undated('the Witch-King') },
  ] },
  { id: 'vast', spans: [
    { from: -1535, to: -722, name: 'Yrlaphon', description: 'A rugged realm on the eastern shore of the Dragon Reach.' },
    { from: -722, to: LATER_AGE, name: 'Vast', description: 'A rugged frontier of hills and old ruins on the eastern shore of the Dragon Reach.', unsettled: 'The table gives no year for the name the Vast: it is used from Yrlaphon’s end.' },
    { from: LATER_AGE, to: null, name: 'Vast', description: 'A rugged land of frontier towns and old ruins on the eastern shore of the Dragon Reach, between the Moonsea and the sea.', unsettled: undated('the towns of the Vast') },
  ] },
  { id: 'vilhon-reach', spans: [
    { from: -5800, to: -255, name: 'Jhaamdath', description: 'An old empire of twelve cities on the southern arm of the Sea of Fallen Stars, known for its swords and for rulers who command by strength of mind alone.' },
    { from: -255, to: LATER_AGE, name: 'Vilhon Reach', description: 'A region of ports and river towns around the Vilhon Reach, where trade and intrigue run deep.' },
    { from: LATER_AGE, to: null, name: 'Vilhon Reach', description: 'A region of merchant cities and old Chondathan kingdoms around the Vilhon Reach, where trade and intrigue run deep.', unsettled: undated('the Chondathan kingdoms') },
  ] },
  { id: 'western-heartlands', spans: [
    { from: null, to: 1100, name: 'Western Heartlands', description: 'The rolling grasslands and wild hills inland of the Sword Coast — scattered steadings, old trails, and older ruins.' },
    { from: 1100, to: null, name: 'Western Heartlands', description: 'The rolling farmlands and wild hills between the Sword Coast and Cormyr — small towns, old roads, and older ruins.', unsettled: 'The table puts its caravan cities in the 6th to 11th centuries: the end of that range is used.' },
  ] },
  { id: 'zakhara', spans: [
    { from: null, to: 388, name: 'Zakhara', description: 'A desert continent of genies and wandering tribes, far across the southern sea.', unsettled: 'Offered as ancient land; its kingdoms begin in 388.' },
    { from: 388, to: null, name: 'Zakhara', description: 'The Land of Fate — a desert continent of genies, holy warriors, and merchant princes, far across the southern sea.' },
  ] },
]

// Home cities, for a past in a city's watch or on its streets.
export const REALMS_CITIES = [
  { id: 'waterdeep', regions: ['sword-coast', 'north'], spans: [
    { from: 882, to: 1032, name: 'Nimoar\'s Hold', description: 'A timber hold above a fine deep harbor, held by Nimoar’s people against everything that wants it. Its watch is whoever is awake with a spear, and you learned young which noises in the dark matter.' },
    { from: 1032, to: null, name: 'Waterdeep', description: 'The City of Splendors — cosmopolitan, wealthy, and layered with political intrigue. The Waterdhavian Watch is disciplined, heavily regulated, and famous for its uniformed patrols through districts whose laws each twist a little differently.' },
  ] },
  { id: 'baldurs-gate', regions: ['western-heartlands', 'sword-coast'], spans: [
    { from: 1100, to: LATER_AGE, name: 'Baldur\'s Gate', description: 'A sprawling port city divided between the wealthy Upper City and the rougher Lower City below, where a harsh, pragmatic peace is kept among dockhands, sellswords, and traders.', unsettled: 'The table says c. 9th to 11th century: the end of that range is used. Gray Harbor, the village before it, has no years at all and is never offered.' },
    { from: LATER_AGE, to: null, name: 'Baldur\'s Gate', description: 'A sprawling port city divided between the wealthy Upper City and the rougher Lower City below. The Flaming Fist — mercenary company and de facto law — keeps a harsh, pragmatic peace among dockhands, sellswords, and Gondian priests.', unsettled: undated('the Flaming Fist') },
  ] },
  { id: 'neverwinter', regions: ['sword-coast', 'north'], spans: [
    { from: 87, to: LATER_AGE, name: 'Neverwinter', description: 'The jewel of the Sword Coast, a port kept warm by hot springs through the worst of the northern winter. Its guard walks well-kept streets and knows the craftsfolk by name.' },
    { from: LATER_AGE, to: null, name: 'Neverwinter', description: 'Rebuilt jewel of the Sword Coast, warmed by hot springs and scarred by cataclysm. The Neverwinter Guard walks streets still pocked with old damage, and half the city remembers when there was no law at all.', unsettled: undated('Neverwinter’s cataclysm') },
  ] },
  { id: 'luskan', regions: ['sword-coast', 'north'], spans: [
    { from: -2103, to: 1302, name: 'Illusk', description: 'An old walled port at the mouth of a cold northern river, with little but wilderness for neighbors. Its folk are fishers, traders, and stubborn survivors, and those who keep the peace watch the wilds beyond the wall as closely as the streets within. You learned early to listen for the warning bell.' },
    { from: 1302, to: null, name: 'Luskan', description: 'A lawless northern pirate haven run by the five High Captains. "Watch" here is whatever a High Captain says it is — their thugs in surcoats, more protection racket than peacekeeping. You survived by knowing which crew to never cross.' },
  ] },
  { id: 'silverymoon', regions: ['north', 'silver-marches'], spans: [
    { from: 637, to: null, name: 'Silverymoon', description: 'The Gem of the North — a city of scholars, bards, and diverse kin walking one peaceful street. The Knights in Silver guard Silverymoon with courtesy and blade alike, and their watchposts double as study halls.' },
  ] },
  { id: 'mithral-hall', regions: ['north', 'spine-of-the-world'], spans: [
    { from: null, to: null, name: 'Mithral Hall', description: 'The great dwarven hold under the Spine of the World. Its watch is a clan-warrior rotation — axe and shield, stone-trained ears, and a keen sense for which disturbance is a drunk cousin and which is something worse coming up from below.', unsettled: 'No founding year, and none for its abandonment after Shimmergloom (only the reclaiming, 1356): it is offered in every year until the abandonment is dated.' },
  ] },
  { id: 'candlekeep', regions: ['sword-coast', 'western-heartlands'], spans: [
    { from: -200, to: null, name: 'Candlekeep', description: 'The fortified library-city atop the cliffs of the Sea of Swords. The Watchers who guard it are part librarian, part warrior-monk — the rules are strict, the books irreplaceable, and every visitor is scrutinized.', unsettled: 'The founding year is approximate (c. -200).' },
  ] },
  { id: 'menzoberranzan', regions: ['underdark'], spans: [
    { from: -3917, to: null, name: 'Menzoberranzan', description: 'The great drow city deep in the Underdark. House-bound patrols keep a brittle, cruel peace under Lolth\'s priestesses; "law" bends to whichever noble is rising. You learned to read politics before you learned to walk.' },
  ] },
  { id: 'calimport', regions: ['calimshan'], spans: [
    { from: -7800, to: null, name: 'Calimport', description: 'Sun-baked jewel of the southern coast — merchant palaces and labyrinthine slums side by side. The Pasha\'s watch is bought and sold like any other commodity; enforcement depends entirely on who you offended and how wealthy their family is.' },
  ] },
  { id: 'athkatla', regions: ['amn'], spans: [
    { from: 100, to: LATER_AGE, name: 'Athkatla', description: 'The City of Coin, a busy port where everything has its price and crime is only one more thing to be taxed. You learned that gold rewrites most laws before sunrise.', unsettled: 'The founding year is approximate (c. 100).' },
    { from: LATER_AGE, to: null, name: 'Athkatla', description: 'The City of Coin, heart of Amn. Every guard wears a Cowled Wizard\'s invisible leash — magic is licensed, crime is taxed, and the Council of Six hears all. You learned that gold rewrites most laws before sunrise.', unsettled: undated('the Cowled Wizards or the Council of Six') },
  ] },
  { id: 'xinlenal', regions: ['anauroch'], spans: [
    { from: -2954, to: -339, name: 'Xinlenal', description: 'The first of Netheril’s cities to rise into the sky: towers and workshops on an upturned mountain, where the arcanists’ art is oldest.', unsettled: 'Sources give -2993 and -2954: the later is used.' },
  ] },
  { id: 'thultanthar', regions: ['anauroch'], spans: [
    { from: -1471, to: -339, name: 'Thultanthar', description: 'A flying city of Netheril, its towers set on an upturned mountain, home to proud arcanists who study the magic of shadow.', unsettled: 'One source gives the founding, -1471; others are vaguer.' },
    { from: 1372, to: 1487, name: 'Shade', description: 'A city of shadow-touched Netherese on its upturned mountain, come back to the world from the plane of shadow.' },
  ] },
  { id: 'eileanar', regions: ['anauroch'], spans: [
    { from: -674, to: -339, name: 'Eileanar', description: 'The flying city of the archwizard Karsus, full of laboratories, great libraries and a museum of magic.', unsettled: 'One source gives -674; Karsus’s birth year is itself disputed.' },
  ] },
  { id: 'seventon', regions: ['anauroch'], spans: [
    { from: -3859, to: -339, name: 'Seventon', description: 'One of Netheril’s oldest towns, where the first alliance of villages was struck, and a quieter place than the cities that fly.', unsettled: 'The town’s later fate is stated nowhere found. Ends with Netheril (-339).' },
  ] },
  { id: 'citadel-adbar', regions: ['north'], spans: [
    { from: -370, to: -272, name: 'Citadel Adbar', description: 'A dwarven citadel still being raised among the northern mountains, its halls and forges spreading as the diggers work.' },
    { from: -272, to: null, name: 'Citadel Adbar', description: 'The great citadel of the dwarves in the far north, ringed with defenses, its forges never cold.' },
  ] },
  { id: 'naarkolyth', regions: ['vilhon-reach'], spans: [
    { from: -5750, to: -255, name: 'Naarkolyth', description: 'The capital of Jhaamdath, first of its sword cities, where disciplines of the mind are prized as highly as the blade.' },
  ] },
  { id: 'myth-drannor', regions: ['cormanthor'], spans: [
    { from: -3983, to: 261, name: 'Cormanthor', description: 'The shining heart of the elven empire, a city of great trees and graceful spires where the Coronal holds court. Others come only by leave.' },
    { from: 261, to: 714, name: 'Myth Drannor', description: 'The City of Song, wrapped in a great mythal, where elves, humans, dwarves and others live and study side by side.' },
    { from: 1374, to: 1487, name: 'Myth Drannor', description: 'The City of Song, retaken by the elves and slowly rising again among its own ruins, under watchful guard.', unsettled: 'Ruin from 714 until retaken in 1374; devastated again in 1487.' },
  ] },
  { id: 'memnon', regions: ['calimshan'], spans: [
    { from: -360, to: null, name: 'Memnon', description: 'A great walled city of Calimshan, named for an efreeti lord of old, crowded with traders and caravans.', unsettled: 'Ancient, but no source gives the city’s founding year. Offered from -360, the year the brief lists it.' },
  ] },
  { id: 'tashluta', regions: ['tashalar'], spans: [
    { from: -553, to: null, name: 'Tashluta', description: 'The chief port of the Tashalar, hot and crowded, where merchant families deal in wine and spice.', unsettled: 'Sources give -583 and -553: the later is used.' },
  ] },
  { id: 'mezro', regions: ['chult'], spans: [
    { from: -2637, to: 1385, name: 'Mezro', description: 'The holy city of the jungle god Ubtao, deep in Chult, watched over by his chosen guardians.', unsettled: 'Hidden from outsiders from about 863, still lived in; gone in 1385.' },
  ] },
  { id: 'skuld', regions: ['mulhorand'], spans: [
    { from: -2135, to: 1385, name: 'Skuld', description: 'The capital of Mulhorand, a city of temples, monuments and the palaces of its god-king.' },
  ] },
  { id: 'gheldaneth', regions: ['mulhorand'], spans: [
    { from: -2130, to: 1385, name: 'Gheldaneth', description: 'A great Mulhorandi port of temples and palaces, sacred to Thoth and full of scholars and scribes.', unsettled: 'One campaign guide gives the founding, -2130.' },
    { from: 1385, to: null, name: 'Gheldaneth', description: 'An old port whose palaces and temples lie half drowned, picked over by treasure hunters.' },
  ] },
  { id: 'delhumide', regions: ['mulhorand'], spans: [
    { from: -360, to: 922, name: 'Delhumide', description: 'The chief city of Mulhorand’s northern province, set among cold highlands beside a great lake.', unsettled: 'Sources conflict on the founding (about -1500, about -1000, -97). Offered from -360, the year the brief lists it. Ends with the Red Wizards’ rising (922).' },
  ] },
  { id: 'unthalass', regions: ['unther'], spans: [
    { from: -2087, to: 1385, name: 'Unthalass', description: 'The capital of Unther, a sprawling city of stepped temples and crowded streets on the Alamber Sea.' },
  ] },
  { id: 'bildoobaris', regions: ['narfell'], spans: [
    { from: -970, to: -150, name: 'Bildoobaris', description: 'A gathering place of the Nar beneath Mount Nar, where the tribes come to feast, trade and settle quarrels.', unsettled: 'No source gives its founding: it follows Narfell, as the brief says.' },
  ] },
  { id: 'winterkeep', regions: ['hordelands'], spans: [
    { from: -900, to: -150, name: 'Winterkeep', description: 'The capital of Raumathar, a fortified city of battle-wizards out on the cold eastern steppe.' },
  ] },
  { id: 'ched-nasad', regions: ['underdark'], spans: [
    { from: -3843, to: 1372, name: 'Ched Nasad', description: 'A drow city hung on great webs across a deep chasm, ruled by feuding noble houses.', unsettled: 'Partly resettled after its fall in 1372, with no year given: not offered again.' },
  ] },
  { id: 'gracklstugh', regions: ['underdark'], spans: [
    { from: -3717, to: null, name: 'Gracklstugh', description: 'The City of Blades, a duergar city of forges on the shore of the Darklake, where the hammering never stops.' },
  ] },
  { id: 'leuthilspar', regions: ['evermeet'], spans: [
    { from: -360, to: 1385, name: 'Leuthilspar', description: 'The capital of Evermeet, a city of graceful spires and gardens, the heart of elven life on the island.', unsettled: 'No source gives a founding year. Offered from -360, the year the brief lists it.' },
    { from: 1487, to: null, name: 'Leuthilspar', description: 'The capital of Evermeet, a city of graceful spires and gardens, the heart of elven life on the island.', unsettled: 'Out of the world from 1385; the 1487 return rests on one source.' },
  ] },
  { id: 'sambar', regions: ['lantan'], spans: [
    { from: -360, to: 1385, name: 'Sambar', description: 'The chief city of Lantan, a busy island port of workshops and tinkerers on a narrow strait.', unsettled: 'No source gives a founding year. Offered from -360, the year the brief lists it.' },
    { from: 1487, to: null, name: 'Sambar', description: 'The chief city of Lantan, a busy island port of workshops and tinkerers on a narrow strait.', unsettled: 'Lost to the world from 1385; the 1487 return is read from the island’s, on one source.' },
  ] },
]

const PLACES = { region: REALMS_REGIONS, city: REALMS_CITIES }
const ALL_PLACES = [...REALMS_REGIONS, ...REALMS_CITIES]

const inSpan = (span, year) => (span.from == null || year >= span.from) && (span.to == null || year < span.to)

// The places of one kind ('region' or 'city') that stand in a year, under the
// names they carry then: [{ id, name, description }] (cities also `regions`), alphabetical.
export function placesIn(kind, year = DEFAULT_CAMPAIGN_YEAR) {
  return (PLACES[kind] || [])
    .map(place => ({ id: place.id, regions: place.regions, span: place.spans.find(s => inSpan(s, year)) }))
    .filter(p => p.span)
    .map(({ id, regions, span }) => ({ id, name: span.name, description: span.description, ...(regions ? { regions } : {}) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

const plain = (text) => String(text ?? '').replace(/[‘’]/g, "'").trim()
const key = (text) => plain(text).toLowerCase().replace(/^the\s+/, '').replace(/\s+/g, ' ')

// The listed place a whole answer names in a year, or null: { id, name, description }.
export function placeNamed(text, year = DEFAULT_CAMPAIGN_YEAR) {
  const wanted = key(text)
  if (!wanted) return null
  return [...placesIn('region', year), ...placesIn('city', year)].find(p => key(p.name) === wanted) || null
}

// The listed place an answer names that has no such name in that year, or ''.
// "Waterdeep" and "the docks of Waterdeep" both name Waterdeep. Inside a longer
// answer only the capitalized name counts, so "a great dale" names nothing.
export function placeNotThere(text, year = DEFAULT_CAMPAIGN_YEAR) {
  const said = plain(text)
  if (!said || placeNamed(said, year)) return ''
  const there = new Set([...placesIn('region', year), ...placesIn('city', year)].map(p => p.name))
  const names = [...new Set(ALL_PLACES.flatMap(p => p.spans.map(s => s.name)))].filter(n => !there.has(n))
  return names.find(n => key(n) === key(said)
    || new RegExp(`(^|[^\\p{L}\\p{N}])${n}($|[^\\p{L}\\p{N}])`, 'u').test(said)) || ''
}

// The listed place that carries a name in any year, or null. No two places of one
// kind ever share a name, so a name and a kind give the lasting identity: Illusk
// and Luskan are both 'luskan'. Cormanthor is both a region and a city, so say
// which is meant; with no kind, the region answers first.
export function placeOnceNamed(text, kind) {
  const wanted = key(text)
  if (!wanted) return null
  for (const place of PLACES[kind] || ALL_PLACES) {
    const span = place.spans.find(s => key(s.name) === wanted)
    if (span) return { id: place.id, name: span.name, description: span.description }
  }
  return null
}

// The cities of a year with those of one region (by the name the player picked)
// set first: { near, far }.
export function citiesByRegion(year, regionName) {
  const id = placeOnceNamed(regionName, 'region')?.id
  const cities = placesIn('city', year)
  return { near: cities.filter(c => c.regions?.includes(id)), far: cities.filter(c => !c.regions?.includes(id)) }
}

// The plain words for a place nobody has heard of.
export const unheardOf = (name) => `No one has heard of a place called ${name}. Choose a home from the list, or describe yours another way.`

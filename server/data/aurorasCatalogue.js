/**
 * Aurora's Whole Realms Catalogue (TSR, 1992): what Realms goods cost where the 2024 books are
 * silent (docs/pm/economy-basis, 2026-12-22). Second in the price order, after the book.
 *
 * Copied from the printed pages, each line: name | price as printed | what that buys (blank:
 * one) | `service` when it is work. Names are shortened; prices are never adjusted, printing
 * oddities included. Nothing may be added here that is not in the catalogue. Left out:
 * enchanted things, gems, coins and metal bars the 2024 books value, things those books sell under another
 * name (spyglass, magnifying glass, two-person tent), and whatever is printed as a range or
 * with no price (docs/pm/reports/economy-basis-REPORT.md).
 *
 * It is a price reference only. Aurora's Emporium opens in 1358 DR: before that nobody in
 * play can shop there, and a price is the same in every era (Zach, 2026-12-22).
 */
const PAGES = `
p. 7
axe, woodsman's | 3 gp
hatchet | 2 gp
body sleigh | 8 gp
cage, fowler's bamboo | 8 gp
cage, brass | 12 gp
p. 8
cording mallet | 10 gp
equipment frame | 10 gp
canvas fly for equipment frame | 3 sp
p. 9
fishing tackle | 10 gp | kit
lobster trap | 5 gp
eel trap | 3 gp
fowler's snare, small-bird | 1 gp
fowler's snare, large-bird | 3 gp
hunting knives | 12 gp | pack
p. 10
live trap, rabbit | 4 gp
live trap, boar | 7 gp
live trap, bear | 12 gp
lethal trap | 10 gp
leash and collar, common cat | 2 sp
leash and collar, small dog | 4 sp
leash and collar, common dog | 5 sp
leash and collar, wolf | 6 gp
leash and collar, dire wolf | 8 sp
provision bag | 3 gp
rope ladder | 1 sp | 4 ft
p. 11
target, linen and straw | 1 sp
target, cork | 3 sp
target, pivoting | 5 gp | pair
tree bed | 8 gp
tree bed roof | 2 gp
p. 12
tree seat | 15 gp
animal call | 1 gp
p. 13
mini-blade | 1 sp
powder vial | 5 cp
rosin cube | 1 sp
wired cane, ivory | 10 gp
wired cane, bronze | 5 gp
wired cane, oak | 3 gp
p. 14
garotte | 3 sp
glass cutter | 2 gp
hacksaw, common | 5 gp
hacksaw, superior | 20 gp
hinge-removing set | 30 gp
keymaking set | 40 gp
p. 15
sleep gas, small | 5 gp | flask
sleep gas, man-size | 10 gp | flask
sleep gas, large | 20 gp | flask
bamsmack | 5 gp
p. 16
gigwhorl | 3 gp
thieves' cloak, small | 10 gp
thieves' cloak, large | 12 gp
silent shoes | 10 gp | pair
silk bodysuit | 10 gp
gnomish tar makeup | 3 gp | jar
weapon-black | 3 gp | vial
p. 17
thieving helmet | 10 gp
clamp gauntlets | 25 gp | pair
climbing rope set | 40 gp
p. 18
bladeboots | 15 gp | pair
earblade | 1 sp
p. 19
caltrops | 2 gp | bag of 100
marbles, spoiler | 8 sp | bag of 100
aniseed | 1 gp | vial
snaptraps | 5 gp | bag of 100
p. 20
disappearing ink | 5 gp
disguise pack | 20 gp
marked card deck | 3 gp
weighted dice | 5 gp
pebble and shells | 3 gp
p. 21
bandore | 65 gp
cittern | 65 gp
dulcimer, full-size | 60 gp
dulcimer, half-size | 45 gp
lute, chitarrone | 50 gp
lute, theorbo | 45 gp
lute, mandora | 40 gp
lute, common | 35 gp
p. 22
mandolin | 40 gp
psaltery, triangular | 65 gp
psaltery, square | 60 gp
yarting | 40 gp
zither | 65 gp
harp, full-scale wood | 75 gp
harp, half-scale wood | 50 gp
harp, half-scale silver | 120 gp
harp, quarter-scale wood | 30 gp
harp, quarter-scale silver | 75 gp
lyre | 40 gp
p. 23
violin | 65 gp
rebec | 55 gp
viol | 70 gp
birdpipe | 20 gp
p. 24
fanfare horn | 35 gp
trumpet, common | 40 gp
glaur, silver | 120 gp
glaur, electrum | 250 gp
glaur, brass | 75 gp
hunting horn, wood | 20 gp
hunting horn, brass | 35 gp
hunting horn, shell | 35 gp
hunting horn, horn | 30 gp
longhorn, treble | 15 gp
longhorn, brass | 15 gp
longhorn, silver | 35 gp
longhorn, wood | 10 gp
longhorn, bamboo | 15 gp
sackbut | 45 gp
p. 25
shawm | 22 gp
shorthorn | 15 gp
songhorn | 15 gp
zulkoon | 95 gp
whistlecane | 6 gp
whistlecanes, set | 25 gp
p. 26
chimes, full rack | 75 gp
chimes, hand-held | 5 gp
hand-drum | 20 gp
rattle, small | 5 gp
rattle, moderate | 7 gp
rattle, large | 10 gp
tocken | 25 gp
p. 27
smoker | 3 gp
bladders | 1 gp | 5
ladder of Elminster, 5-foot | 5 sp
ladder of Elminster, 8-foot | 7 gp
ladder of Elminster, 10-foot | 8 gp
jester's hat | 3 gp
jester's collar | 1 gp
jester's shirt, satin | 10 gp
jester's gloves | 7 sp
jester's pantaloons | 8 gp
jester's stockings | 8 sp
jester's shoes | 12 gp
p. 28
jester clothing, set | 25 gp
juggling balls, leather | 5 sp | 3
juggling bean-bags | 7 cp | 3
juggling clubs | 1 gp | 3
juggling knives | 7 cp | 3
juggling plates, wood | 4 sp | 3
juggling stars, brass | 2 gp | 3
mask, comedy | 5 gp
mask, tragedy | 5 gp
mask, pantomime | 1 gp
p. 29
plate-spinning pin | 3 cp
spinning plate | 2 sp
plate spinner stand | 1 sp
puppet | 7 gp
dragon puppet, silk | 15 gp
marked cards | 3 gp
cards, strung together | 4 gp
hollow-topped hat | 3 gp
pocketed scarf | 1 gp
foldable cane | 4 gp
flowering rod | 4 gp
retractable knife | 3 gp
speaking horn, birchwood | 3 gp
speaking horn, leather | 5 gp
stilts, 1 ft | 2 gp
stilts, 2 ft | 3 gp
stilts, 4 ft | 4 gp
stilts, 8 ft | 6 gp
stilts, 12 ft | 8 gp
stilts, 20 ft | 12 gp
p. 30
tightrope | 6 gp
walking wheel | 4 gp
walking ball | 7 gp
p. 31
altar cloth, linen | 15 gp
altar cloth, velvet | 30 gp
altar cloth, silk | 35 gp
altar cloth, gold brocade | 40 gp
altar case cloth | 3 gp
altar case, spruce | 15 gp
altar case, granite | 40 gp
aspergill, gold | 45 gp
aspergill, silver | 20 gp
p. 32
brazier, large gold | 110 gp
brazier, large silver | 70 gp
brazier, large bronze | 30 gp
brazier, medium gold | 70 gp
brazier, medium silver | 30 gp
brazier, medium bronze | 17 gp
brazier, field silver | 15 gp
brazier, field bronze | 4 gp
altar candle | 4 gp | foot
candle, 8-hour vigil | 10 gp
candle, 12-hour | 4 sp
candlestick, gold | 20 gp
candlestick, silver | 12 gp
candelabra, 6-candle gold | 35 gp
candelabra, 6-candle silver | 20 gp
candelabra, 12-candle gold | 45 gp
candelabra, 12-candle silver | 25 gp
candlestick, hand-held gold | 3 gp
candlestick, hand-held silver | 5 sp
candlestick, glass-hooded gold | 7 gp
candlestick, glass-hooded silver | 1 gp
p. 33
censer, gold | 5 gp
censer, silver | 3 gp
censer, brass | 1 gp
holy symbol, gold | 10 gp
holy symbol, silver | 4 gp
holy symbol, bronze | 1 gp
p. 34
razor and cap, tonsure | 4 gp
snuffing bell | 6 gp
p. 36
brass cylinder | 5 sp | 6 oz
brass dust | 3 sp | 4 oz
bronze die | 6 sp | 3 oz
gold bell | 5 gp | 3 oz
gold caltrops | 3 gp | 2 oz
gold chunk | 5 gp | 1 oz
gold dust | 2 sp | 2 oz
gold tissue | 10 gp | 5 in sq
gold wire | 3 gp | 1 ft
graphite chunk | 3 cp | 3 oz
graphite powder | 2 cp | 3 oz
iron chunk | 5 cp | 5 oz
iron coin | 5 cp | 1
iron cube | 5 cp | 1 in
iron strip | 3 cp | 5 sq in
lead ball | 6 cp | 1 in
lead chunk | 8 cp | 5 oz
mercury | 1 sp | 1 oz
platinum chunk | 15 gp | 1 oz
platinum die | 35 gp | 1/2 in
platinum mirror | 40 gp | 3 in sq
platinum tissue | 10 gp | 1 in sq
platinum wire | 8 gp | 1 ft
silver chunk | 3 sp | 1 oz
silver die | 6 sp | 1/2 in
silver mirror | 3 gp | 2 in sq
silver wire | 4 sp | 1 ft
steel chunk | 1 sp | 1 oz
steel cube | 3 sp | 1 in
steel sheet | 1 gp | 1 ft sq
alcohol | 1 gp | 6 oz
hickory oil | 1 gp | 1 gal
ink, black | 5 sp | 4 oz
molasses | 1 sp | 12 oz
rainwater | 3 cp | 12 oz
walnut oil | 1 gp | 1 gal
charcoal | 1 gp | 1 lb
clay | 1 sp | 1 lb
p. 37
feldspar chunk, aventurine | 1 gp | 1 oz
feldspar chunk, common | 2 sp | 1 oz
glass beads | 2 cp | 1 oz
glass marbles | 2 cp | 1/2 in
lodestone | 5 sp | 1 oz
marble chunk, black | 5 sp | 1 oz
marble chunk, purbeck | 8 sp | 1 oz
mortar powder | 5 sp | 1 lb
obsidian chunk | 3 sp | 1 oz
obsidian cylinder | 5 sp | 1 x 1 in
obsidian sphere | 5 sp | 1 in
phosphorus | 1 gp | 3 oz
quartz, clear chunk | 1 sp | 1 ct
quartz, other chunk | 5 cp | 1 ct
quartz powder | 3 cp | 1 oz
salt, block | 1 sp | 1 lb
salt, granular | 5 sp | 5 lb
stalactite shards | 4 cp | 1 lb
stalactite, tiny | 1 sp | 1/2 lb
sulfur | 8 cp | 6 oz
volcanic ash | 5 cp | 6 oz
bees' wings | 3 cp | 6 pairs
bladder balloon | 5 cp | 1
child's hair | 5 cp | 20 strands
eelskin | 2 sp | 4 in sq
eggshell shards | 3 cp | 1 oz
eggshell, whole empty | 3 cp | 1
fat, bovine | 4 sp | 1 lb
feathers, chicken tail | 3 cp | 6
feathers, eagle | 1 gp | 2
feathers, hawk | 1 gp | 4
feathers, vulture tail | 5 sp | 3
fleece | 3 cp | 4 in sq
fish scale | 2 cp | 1 in sq
frog's leg, dried | 4 cp | 1
leather thong | 5 cp | 5 in
lime | 1 sp | 12 oz
mouse whisker | 3 cp | 12 small
octopus tentacle, dried | 4 gp | 12 small
ox sinew | 2 sp | 6 oz
rat whisker | 5 cp | 12 medium
seashell shards | 5 cp | 6 oz
seashell, whole | 2 sp | 1 medium
skunk hair | 5 cp | 1 oz
skunk pelt | 2 gp | 1
snake scales | 6 cp | 1 oz
snake skin | 4 cp | 1 in sq
vellum | 5 gp | 5 in sq
wax, common | 3 gp | 1 lb
wax, white | 4 gp | 1/2 lb
acorns | 3 cp | 10 large
amaryllis blossom, dry | 1 sp | 1 medium
amaryllis bulb, common | 5 cp | 1 large
amaryllis bulb, hypoxis | 3 sp | 1 large
amaryllis stalks, dry | 3 sp | 12
apple blossom petal | 3 cp | 12
aster seed | 5 cp | 1 oz
camphor resin | 1 sp | 6 oz
coffee beans | 5 gp | 1 lb
cork balls | 1 sp | 5 small
p. 38
corn | 1 sp | 1 lb
cotton mesh, coarse | 2 sp | 5 in sq
cotton mesh, fine | 4 sp | 5 in sq
felt, white | 1 sp | 5 in sq
foxfire fungus | 2 sp | 3 oz
garlic bud | 5 cp | 1 large
holly berries | 1 sp | 25
holly sprig | 3 cp | 1 medium
leaves, ash | 3 cp | 25
leaves, oak | 2 cp | 25
leaves, raspberry | 7 cp | 25
leaves, shamrock | 2 cp | 30
leaves, stinging nettle | 3 cp | 12
leaves, sumac | 3 cp | 25
leaves, yew | 4 cp | 25
leek, crushed | 7 cp | 4 oz
linen cloth | 1 cp | 5 in sq
linen cloth, gold wefted | 10 gp | 5 in sq
lotus blossom | 4 sp | 1 large
marigold flowers, dry crushed | 7 cp | 2 oz
mayz | 2 gp | 1 lb
moonseed | 1 gp | 2 oz
nut shells | 2 cp | 1/2 lb
oak bark | 3 cp | 12 oz
oat grain | 7 cp | 1 lb
pepper | 2 sp | 4 oz
pillow ticking | 1 sp | 6 oz
pine bark | 3 cp | 12 oz
pine cones | 5 cp | 6 large
pine needles | 4 cp | 1/2 lb
pine sprig | 2 cp | 12
rose leaf | 3 cp | 12
rose petals | 1 sp | 24
sugar, cube | 2 gp | 25
sugar, granular | 6 gp | 1/2 lb
thistledown | 1 cp | 2 oz
thorns | 2 cp | 5 sprigs
tree sap | 1 gp | 6 oz
willow bark | 3 cp | 12 oz
aloeswood chips | 1 gp | 6 oz
ambergris | 1 gp | 6 oz
basil | 7 gp | 4 oz
benzoin | 1 gp | 4 oz
betony | 3 gp | 4 oz
calamus | 1 gp | 2 oz
camphor | 8 sp | 4 oz
cassia | 1 gp | 4 oz
citronella | 7 sp | 1 lb
civet | 10 gp | 1 oz
clove | 1 sp | 4 oz
elemi | 2 gp | 6 oz
frankincense | 10 gp | 1 oz
galbanum | 3 gp | 2 oz
jasmine oil | 3 gp | 2 oz
lavender buds | 1 gp | 4 small
magnolia, dry | 1 gp | 4 medium
musk | 4 gp | 2 oz
myrrh | 10 gp | 1 oz
onycha | 3 gp | 1 oz
orchid, dry | 3 gp | 4 medium
patchouli, dry | 1 sp | 2 oz
putchuk | 1 gp | 1 oz
rosewater | 1 gp | 6 oz
sandalwood oil, red | 5 gp | 2 oz
sandalwood oil, white | 3 gp | 2 oz
storax | 1 gp | 4 oz
p. 39
alembic | 10 gp
apron, clay-steeped canvas | 4 gp
apron, leather | 10 gp
astrolabe, bronze | 8 gp
armillary sphere | 60 gp
p. 40
laboratory bag, tea | 1 cp
laboratory bag, hand | 3 cp
laboratory bag, loaf | 6 cp
laboratory bag, flour | 8 cp
laboratory bag, grain | 1 sp
balance, laboratory | 30 gp
vial | 1 sp
beaker, small | 5 sp
beaker, medium | 1 gp
beaker, large | 3 gp
glass tubing | 2 sp | 2 ft
distilling coil | 5 gp
cork stopper | 5 cp
cork stopper, drilled | 8 cp
cork, connecting | 1 sp
laboratory bellows, small | 5 gp
laboratory bellows, large | 10 gp
laboratory brazier, small bronze | 5 gp
laboratory burner | 5 sp
p. 41
burette | 15 gp
laboratory cabinet | 50 gp
shelf braces | 2 gp | pair
hardwood planking | 1 sp | board foot
laboratory table | 50 gp
candle, timekeeping | 1 gp
candle, incense | 1 gp
vial heater | 1 sp
taper | 1 sp
p. 42
centrifuge | 25 gp
laboratory clay | 1 gp | 1 lb
dissection kit | 10 gp
easel | 40 gp
files, set | 10 gp
p. 43
filter, gauze | 1 sp | sq ft
filter, straw mesh | 1 sp | sq ft
filter, linen screen | 1 sp | sq ft
filter, silken screen | 1 gp | sq ft
gloves, clay-steeped canvas | 2 gp
gloves, steel-reinforced leather | 5 gp
heat mat | 5 cp
heat pad, fibrous white crystalline | 5 gp
time glass, half minute | 5 gp
time glass, minute | 3 gp
time glass, five minute | 7 gp
time glass, ten minute | 10 gp
time glass, hour | 7 gp
time glass, two hour | 15 gp
ice chest | 35 gp
ice | 1 gp | 1 lb
p. 44
laboratory jar, six ounce ceramic | 8 cp
laboratory jar, twelve ounce ceramic | 1 sp
laboratory jar, quart ceramic | 2 sp
laboratory jar, half-gallon ceramic | 3 sp
laboratory jar, gallon ceramic | 5 sp
laboratory jar, two gallon ceramic | 1 gp
laboratory jar, five gallon ceramic | 2 gp
laboratory jar, ten gallon ceramic | 3 gp
magnet, 1 x 1 | 5 sp
magnet, 2 x 2 | 1 gp
magnet, 3 x 3 | 3 gp
monocle | 4 gp
spectacles | 8 gp
laboratory oven | 60 gp
kiln | 120 gp
p. 45
papyrus pad | 15 gp | 25 sheets
pestle and mortar, 4 oz | 3 gp
pestle and mortar, 6 oz | 6 gp
quern | 20 gp
vial rack | 1 gp
beaker stand | 3 gp
heating stand | 3 gp
p. 46
retort, 3 ounce | 1 sp
retort, 5 ounce | 5 sp
retort, 12 ounce | 1 gp
retort, quart | 5 gp
glass stirring rod, small | 3 sp
glass stirring rod, medium-length | 4 sp
glass stirring rod, large | 8 sp
lap slate | 10 gp
wall slate | 30 gp
chalk, stick | 1 cp
chalk, bundle | 1 sp | 12
chalk, red or yellow stick | 3 cp
chalk, red or yellow bundle | 2 sp | 12
sparker | 5 sp
laboratory sponge, small | 3 sp
laboratory sponge, medium | 6 sp
laboratory sponge, large | 1 gp
string, white | 3 sp | 50 ft
string, flaxen | 2 sp | 50 ft
p. 47
laboratory tongs, small | 1 gp
laboratory tongs, large | 3 gp
laboratory vent | 30 gp
water reservoir, 20 gallon | 20 gp
water reservoir, 25 gallon | 27 gp
water reservoir, 50 gallon | 37 gp
p. 48
bronze disk | 5 sp | 2 oz
copper square | 2 cp | 2 in
copper wire | 1 sp | 1 ft
gold needles | 15 gp | 5
gold powder | 1 gp | 1 oz
iron chunk | 5 cp | 1 cu in
iron powder | 2 sp | 6 oz
iron rod | 3 sp | 1 ft
lead chunk | 6 cp | 1 cu in
mercury | 1 sp | 1 oz
mica, chipped | 1 sp | 1 oz
mica, ground | 8 cp | 1 oz
silver pin | 5 sp | 5
silver powder | 1 sp | 1 oz
silver wire | 4 sp | 1 ft
steel sheet | 1 gp | 1 ft sq
tin square | 5 cp | 1 in
zinc square | 1 sp | 1 in
laboratory acid | 1 gp | 6 oz
alcohol | 1 sp | 12 oz
attar of roses | 200 gp | 2 oz
molasses | 1 sp | 12 oz
laboratory oil, flammable | 6 sp | 1 gal
laboratory oil, nonflammable | 6 sp | 1 gal
laboratory oil, spiced | 1 gp | 1 gal
laboratory oil, sweet | 7 sp | 1 gal
vinegar | 5 sp | 12 oz
water, distilled | 1 sp | 1 gal
agate | 1 gp | 1 ct
alkaline salt | 1 sp | 12 oz
alum | 5 cp | 6 oz
amber block | 8 sp | 1 cu in
amber powder | 1 gp | 12 oz
amber rod | 10 gp | 6 in
bitumen | 1 gp | 12 oz
blue vitriol | 2 sp | 6 oz
borax paste | 1 sp | 6 oz
borax stone | 1 sp | 6 oz
bromine salt | 1 gp | 12 oz
carbon, amorphous | 1 gp | 6 oz
carbon, graphitic | 3 gp | 6 oz
chalk | 1 cp | 1 oz
clay, fired spheres | 1 cp | 1 in
clay, raw | 1 sp | 1 lb
coal, anthracite chunk | 1 gp | 1 lb
coal, anthracite dust | 8 sp | 1 lb
crystal bead or marble | 7 gp | 10
crystal rod | 15 gp | 1 ft
crystal square | 3 gp | 1 in
crystal sphere | 20 gp | 6 in
flint | 1 sp | 12 oz
glass bead | 1 gp | 10
glass cone | 5 gp | 10
glass rod | 5 gp | 1 ft
glass sheet | 2 gp | 1 ft sq
glass sphere | 5 gp | 6 in
p. 49
granite block | 2 gp | 1 cu in
granite dust | 1 gp | 6 oz
gypsum | 1 sp | 8 oz
iron pyrite | 1 gp | 6 oz
lime powder | 2 sp | 12 oz
litharge | 3 sp | 12 oz
mineral spheres | 10 gp | 4 in
mineral prisms | 7 gp | 3 in
nitre | 3 sp | 6 oz
nitre salt | 3 sp | 3 oz
phosphorous | 1 gp | 3 oz
pitch | 5 cp | 1 qt
quartz, clear rough | 1 sp | 1 ct
quartz, other rough | 5 cp | 1 ct
salt, block | 1 sp | 1 lb
salt, granular | 5 sp | 5 lb
sand, fine | 1 sp | 10 lb
soot | 2 cp | 1 lb
sulfur | 1 gp | 1 lb
talc | 7 sp | 1 lb
turquoise, polished | 5 gp | 1 oz
turquoise, unpolished | 1 sp | 1 oz
bat fur | 30 gp | 5
bat guano | 2 gp | 1 lb
beeswax | 1 sp | 1 lb
bone, bovine powdered | 1 sp | 8 oz
bone, bovine chunks | 15 sp | 1 lb
blood, bovine | 1 sp | 1 qt
cocoon, butterfly | 5 sp | 10
cocoon, moth | 3 cp | 10
cocoon, wasp | 4 cp | 10
coral chunk | 1 sp | 8 oz
feather, eagle | 10 gp | 10
feather, owl | 10 gp | 10
feather, white | 1 sp | 1 lb
feather, wing | 5 sp | 10
firefly, dead | 1 sp | 20
fleece | 5 cp | 6 in sq
glowworm tails | 1 sp | 5
glowworm, whole dead | 1 sp | 5
hair, ape | 3 gp | 20 strands
hair, bear | 1 gp | 20 strands
hair, camel | 5 gp | 1 in sq
hair, draft horse | 3 gp | 1 in sq
hair, ox | 1 sp | 1 in sq
hair, war horse | 10 sp | 1 in sq
honeycomb | 1 gp | 6 in sq
insectoid legs, centipede | 5 cp | 42
insectoid legs, grasshopper hind | 1 sp | 10
insectoid legs, millipede | 5 cp | 52
insectoid legs, spider | 2 cp | 16
milk fat, solid | 1 sp | 1 lb
musk | 4 sp | 1 oz
ox hoof powder | 5 sp | 6 oz
leather strips | 7 cp | 6 in sq
pork rind | 3 cp | 6 in sq
python bile | 3 gp | 6 oz
silkworm eggs | 5 gp | 2 oz
snake scale | 2 sp | 1 in sq
sponge | 1 sp | 6 oz
tallow | 3 sp | 1 lb
tortoise shell | 7 sp | 1 large
wax | 2 sp | 1 lb
wool | 5 sp | 1 sq yd
asafoetida | 5 sp | 3 oz
arsenic | 3 sp | 8 oz
bark, apple | 6 cp | 6 oz
bark, ash | 7 cp | 6 oz
bark, beech | 6 cp | 6 oz
p. 50
bark, cherry | 7 cp | 6 oz
bark, elm | 4 cp | 6 oz
bark, maple | 3 cp | 6 oz
bark, oak | 4 cp | 6 oz
bark, pine | 3 cp | 6 oz
bark, spruce | 5 cp | 6 oz
bark, sumac | 3 cp | 6 oz
bark, walnut | 8 cp | 6 oz
burrs | 2 cp | 4 oz
cardamom | 1 gp | 1 oz
carrot, dried | 2 cp | 1 large
cassia bark | 6 sp | 6 oz
cassia buds | 2 sp | 2 sprigs
castor beans | 8 cp | 8 oz
citric acid | 8 cp | 6 oz
corn extract, powder | 2 sp | 1 lb
fern frond | 2 cp | 1 large
laboratory flower | 1 sp | 1 lb
galbanum | 5 sp | 1 oz
garlic clove | 3 cp | 1 large
ginger | 1 sp | 4 oz
ginseng | 3 sp | 4 oz
gum arabic | 5 sp | 6 oz
incense stick | 5 sp | 1 large
leeks, ground | 2 sp | 6 oz
legume seeds | 6 cp | 6 oz
licorice root | 5 sp | 1 large
moss, green | 2 cp | 6 oz
moss, phosphorescent | 5 sp | 6 oz
mushroom spores | 1 gp | 4 oz
mushroom, whole | 5 cp | 12 large
nutmeg | 3 sp | 4 oz
peas, dried | 6 cp | 6 oz
peas, powdered | 7 cp | 6 oz
pine tar | 1 sp | 1 lb
leaves, poison ivy | 2 cp | 6 large
leaves, poison oak | 3 cp | 6 large
leaves, poison sumac | 3 cp | 6 large
leaves, rose | 4 cp | 15 medium
leaves, rhubarb | 3 cp | 1 medium
leaves, skunk cabbage | 3 cp | 1 head
licorice root | 3 sp | 1 large
lotus flower | 4 cp | 1 medium
lotus root | 3 sp | 1 large
peach pits | 3 cp | 3 large
realgar | 2 sp | 6 oz
reed stalks | 5 cp | 20
resin | 4 cp | 6 oz
rose petals | 5 cp | 20
rhubarb leaf | 2 cp | 1 large
rhubarb root | 8 cp | 1 large
saffron, ground | 4 gp | 4 oz
seaweed, dry | 2 sp | 8 oz
sesame seeds | 3 sp | 1 lb
shallot bulb | 5 cp | 6 large
soda ash | 3 sp | 1 lb
stargrass | 5 cp | 8 oz
straw | 3 cp | 1 lb
tacamahac | 1 sp | 1 oz
tumeric | 1 sp | 1 oz
vermilion | 1 sp | 4 oz
wolfsbane | 3 sp | 6 oz
wynchwood | 1 sp | 1 lb
yam | 8 cp | 4 lb
zedoary | 3 sp | 1 oz
p. 51
newfangled yoke, one ox | 15 gp
newfangled yoke, two oxen | 20 gp
billhook | 5 gp
carriage harness, one horse | 2 gp
carriage harness, two horses | 3 gp
carriage harness, four horses | 5 gp
plow harness, one horse | 5 gp
plow harness, two horses | 7 gp
yoke, one ox | 8 gp
yoke, two oxen | 11 gp
hoe, iron | 3 gp
hoe, steel | 5 gp
p. 52
mallet, 20 pound | 5 gp
mallet, 30-pound | 9 gp
farmer's pick | 9 gp
pitchfork, maple | 2 gp
pitchfork, steel | 9 gp
plow, small | 8 gp
plow, large | 15 gp
rake, bamboo | 3 gp
rake, twig | 2 sp
p. 53
reaver | 5 gp
scythe | 8 gp
scythe blade | 5 gp
scythe handle | 4 gp
seed pouch, leather | 2 gp
seed basket, woven | 5 gp
shovel, gardening | 3 gp
shovel, coal | 2 gp
postholer | 4 gp
snowshovel | 3 gp
hand spade | 2 sp
p. 54
sickle | 6 sp
sieve | 5 gp
sieve screen | 2 gp
weeding claw | 7 sp
claw pole | 6 sp
wheelbarrow | 15 gp
winnowing flail | 6 gp
p. 55
awl | 2 sp
auger | 5 sp
bow drill | 3 gp
drill bit, needle | 1 sp
drill bit, nail | 7 cp
drill bit, spike | 3 sp
drill bit, peg | 5 sp
bow drill with bits | 4 gp
chisels, wood | 12 gp | set of 12
chisels, stone mithral | 120 gp | set of 12
p. 56
building pitch | 1 sp | 1 lb
clamp, 4 in | 2 gp
clamp, 8 in | 5 gp
clamp, 16 in | 10 gp
vice, table-mounted | 20 gp
wood glue | 3 gp | 1 lb
mortar, dry | 5 cp | 1 lb
nails, finishing | 2 sp | 1 lb
nails, joiners' | 1 sp | 1 lb
spikes, 6 in | 3 gp | dozen
spikes, 1 ft | 5 gp | dozen
fastening bolts | 3 gp | 1 lb
nuts for bolts | 2 gp | 1 lb
peg stock, 1/2 in | 5 cp | 1 ft
peg stock, 1 in | 1 sp | 1 ft
peg stock, 2 in | 3 sp | 1 ft
hammer, nail | 3 gp
hammer, spike | 5 gp
hammer, chisel | 4 gp
peg-setting mallet | 8 gp
tone-setting mallet | 10 gp
hinge, jewelry-box | 5 cp
hinge, cabinet | 7 cp
hinge, door | 2 sp
hinge, barn | 3 sp
p. 57
hinge, gate | 4 sp
hinge, massive door | 5 gp
ladder, 2-foot | 7 sp
ladder, 6-foot | 3 gp
ladder, 10-foot | 5 gp
ladder, 20-foot | 10 gp
lathe | 20 gp
lathe bits, wood | 5 gp
lathe bits, stone | 15 gp
saw, common crosscut | 3 gp
saw, two-person ripsaw | 7 gp
saw, framed jigsaw | 8 gp
saw, two-person logging | 15 gp
saw, stone hacksaw | 15 gp
trowel, 5 in | 2 gp
trowel, 7 in | 4 gp
trowel, 10 in | 5 gp
p. 58
anvil, 70 lb | 45 gp
anvil, 160 lb | 95 gp
armor care kit | 7 gp
smithing bellows, small | 5 gp
smithing bellows, large | 10 gp
coal, anthracite | 1 gp | 1 lb
coal, bituminous | 1 gp | 20 lb
forge, small | 50 gp
forge, full | 120 gp
p. 59
smithing fat | 5 cp | 1 lb
smithing wax | 5 sp | 1 lb
grindstone | 20 gp
whetstone | 2 cp
leather strop | 2 cp
smithing hammer | 7 gp
p. 60
brass bar | 1 sp | 1 lb
brass ingot | 3 sp | 5 lb
brass sheet | 1 sp | 1 ft sq
brass strip | 3 cp | 6 x 1 in
brass wire | 4 cp | 1 ft
bronze bar | 7 cp | 1 lb
bronze ingot | 2 sp | 5 lb
bronze sheet | 1 sp | 16 in sq
bronze strip | 2 cp | 4 x 2 in
bronze wire | 3 cp | 1 ft
copper sheet | 1 sp | 16 in sq
copper strip | 3 cp | 8 x 1 in
copper wire | 3 cp | 1 ft
gold sheet | 9 gp | 8 in sq
gold strip | 4 gp | 4 x 1 in
gold wire | 1 gp | 1 ft
iron sheet | 5 cp | 1 ft sq
iron strip | 4 cp | 10 x 1 in
iron wire | 5 cp | 1 ft
lead bar | 7 cp | 2 lb
lead ingot | 5 sp | 10 lb
lead sheet | 4 cp | 5 in sq
lead strip | 3 cp | 4 x 1 in
lead wire | 4 cp | 1 ft
mithral bar | 10 gp | 1/4 lb
mithral ingot | 35 gp | 2 lb
mithral sheet | 6 gp | 3 in sq
mithral strip | 4 gp | 2 x 1 in
mithral wire | 7 gp | 1 ft
platinum sheet | 15 gp | 2 in sq
platinum strip | 10 gp | 2 x 1 in
platinum wire | 5 gp | 1 ft
silver sheet | 9 gp | 5 in sq
silver strip | 3 gp | 6 x 1 in
silver wire | 2 gp | 1 ft
steel bar | 3 sp | 1 lb
steel ingot | 8 sp | 5 lb
steel sheet | 3 sp | 1 ft sq
steel strip | 5 cp | 6 x 1 in
steel wire | 3 cp | 1 ft
tin bar | 2 sp | 1 lb
tin ingot | 5 sp | 5 lb
tin sheet | 2 sp | 1 ft sq
tin strip | 3 cp | 6 x 1 in
tin wire | 1 cp | 1 ft
p. 61
mold, arrow head | 1 sp
mold, axe head | 4 gp
mold, band mail | 4 sp
mold, prying bar | 3 sp
mold, bit | 2 sp
mold, breastplate | 9 gp
mold, buckler | 8 gp
mold, belt buckle | 4 sp
mold, pack buckle | 2 sp
mold, saddle buckle | 7 gp
mold, narrow bracelet, small | 5 sp
mold, narrow bracelet, medium | 5 sp
mold, narrow bracelet, large | 6 sp
mold, wide bracelet, small | 7 sp
mold, wide bracelet, medium | 7 sp
mold, wide bracelet, large | 8 sp
mold, dagger | 2 gp
mold, flail rod | 2 sp
mold, joiner hammerhead | 7 sp
mold, smithing hammerhead | 12 sp
mold, hoe | 5 sp
mold, billhook | 7 sp
mold, meat hook | 4 sp
mold, draft horseshoe | 2 sp
mold, pony horseshoe | 4 sp
mold, riding horseshoe | 3 sp
mold, war horseshoe | 5 sp
mold, butcher knife | 6 sp
mold, carving knife | 4 sp
mold, cleaver knife | 7 sp
mold, hunting knife | 5 sp
mold, mace ball | 6 sp
mold, mace cylinder | 4 sp
mold, military pick | 7 sp
mold, mining pick | 1 gp
mold, pitchfork head | 5 sp
mold, pliers | 3 sp
mold, quarrel | 2 sp
mold, rake | 5 sp
mold, narrow ring, small | 2 sp
mold, narrow ring, medium | 2 sp
mold, narrow ring, large | 2 sp
mold, wide ring, small | 3 sp
mold, wide ring, medium | 4 sp
mold, wide ring, large | 4 sp
mold, scale mail | 3 sp
mold, scythe | 5 sp
mold, branch shears | 9 sp
mold, cloth shears | 3 sp
mold, paper shears | 2 sp
mold, shield | 10 gp
mold, shovel | 2 gp
mold, sickle | 2 sp
p. 62
mold, coal spade | 7 sp
mold, planting spade | 6 sp
mold, trowel spade | 4 sp
mold, spear head | 4 sp
mold, splint mail | 4 sp
mold, spur | 6 sp
mold, bastard sword, one hand | 15 gp
mold, bastard sword, two hand | 20 gp
mold, broad sword | 10 gp
mold, cutlass | 14 gp
mold, long sword | 17 gp
mold, rapier | 15 gp
mold, sabre | 17 gp
mold, scimitar | 25 gp
mold, short sword | 10 gp
mold, two-handed sword | 30 gp
mold, tongs | 6 gp
smithing reservoir | 50 gp
smithing tongs, long-handle | 5 gp
smithing tongs, short-handle | 3 gp
pliers, bending | 2 gp
pliers, tooling | 4 gp
beehive | 10 gp
p. 63
beekeeper's hat, netting | 4 gp
branding iron | 8 gp
branding iron crest | 5 gp
butchering mallet | 8 gp
butchering hooks | 5 gp | set of 8
butchering long-razor | 7 gp
skinning knife | 5 gp
trail knife | 1 gp
folding knife | 4 gp
p. 64
shepherd's crook | 10 gp
shearing pack | 15 gp
trident, fishing | 17 gp
p. 65
blanket, single flannel | 1 gp
blanket, single wool | 2 gp
blanket, double flannel | 15 sp
blanket, double wool | 26 sp
comforter, down | 7 gp
comforter, flannel | 4 gp
comforter, rag | 2 gp
comforter, wool | 5 gp
coverlet | 2 gp
mattress, single feather | 15 gp
mattress, single rag | 4 gp
mattress, single straw | 8 gp
mattress, double feather | 22 gp
mattress, double rag | 7 gp
mattress, double straw | 13 gp
pillow, feather | 4 gp
pillow, rag | 5 cp
pillow, straw | 2 sp
quilt | 5 gp
sheet, single | 5 sp
sheet, double | 8 sp
bowl, porcelain boning | 3 sp
bowl, porcelain mixing | 5 sp
bowl, porcelain serving | 7 sp
bowl, porcelain soup | 2 sp
bowl, wood boning | 1 sp
bowl, wood mixing | 3 sp
bowl, wood serving | 5 sp
bowl, wood soup | 8 cp
canister, birchbark 10 oz | 7 sp
canister, birchbark 12 oz | 9 sp
canister, birchbark 16 oz | 13 sp
cauldron and tripod, 10 gal | 10 gp
cauldron and tripod, 30 gal | 22 gp
cauldron and tripod, 50 gal | 32 gp
chopping table | 7 gp
corkscrew | 3 sp
crock, stoneware 8 oz | 2 gp
crock, stoneware 10 oz | 3 gp
crock, stoneware 12 oz | 37 sp
crock, stoneware 16 oz | 43 sp
crock, stoneware 20 oz | 5 sp
cutting board | 1 gp
drinking horn, common | 2 sp
drinking horn, fine | 1 gp
fork, dinner brass | 4 cp
fork, dinner silver | 8 sp
fork, roast | 1 sp
icepick | 4 cp
jug, wood | 4 cp
kitchen knife, boning | 4 sp
kitchen knife, cleaver | 8 sp
p. 66
dinner knife, brass | 4 cp
dinner knife, silver | 8 sp
kitchen knife, paring | 3 sp
kitchen knife, peeling | 2 sp
kitchen knife, steak | 1 sp
mug, brass | 8 cp
mug, glass | 9 cp
mug, pewter | 8 sp
pan, bread | 6 sp
pan, cake | 5 sp
pan, pie | 7 sp
pitcher, porcelain | 6 sp
pitcher, stoneware | 4 sp
pitcher, wood | 3 sp
plate, porcelain | 5 sp
plate, stoneware | 35 cp
plate, wood | 1 sp
platter, porcelain | 8 sp
platter, stoneware | 6 sp
platter, wood | 2 sp
roasting spit | 4 cp
spoon, dinner brass | 4 cp
spoon, dinner silver | 8 sp
spoon, ladle | 5 sp
spoon, soup brass | 5 cp
spoon, soup silver | 9 sp
spoon, stirring wood | 2 sp
stein, brass | 1 sp
stein, pewter | 5 sp
stein, silver | 2 gp
stein, stoneware | 15 sp
tankard, brass | 9 cp
tankard, pewter | 45 cp
tankard, silver | 15 sp
tea pot | 3 sp
whetstone | 2 sp
wine glass, common | 8 cp
wine glass, crystal | 9 sp
bucket, 5 gal bronze | 3 sp
bucket, 5 gal iron | 4 sp
bucket, 5 gal leather | 7 sp
bucket, 5 gal steel | 6 sp
bucket, 5 gal wood | 5 sp
broom | 1 sp
feather duster | 3 sp
mop | 8 cp
soap, bar | 8 cp
washboard | 2 sp
p. 67
blank book, regular 25 pages | 50 gp
blank book, tome 25 pages | 75 gp
blank book, regular 50 pages | 90 gp
blank book, tome 50 pages | 135 gp
blank book, regular 75 pages | 125 gp
blank book, tome 75 pages | 180 gp
blank book, regular 100 pages | 175 gp
blank book, tome 100 pages | 250 gp
blank book, regular 200 pages | 300 gp
blank book, tome 200 pages | 450 gp
blank book, regular 500 pages | 725 gp
blank book, tome 500 pages | 1000 gp
book lock, fair | 65 gp
book lock, good | 100 gp
book lock, excellent | 200 gp
book strap, steel link | 35 gp
p. 68
book case, cherrywood | 275 gp
ink, colored vial | 8 gp
ink, colored case | 175 gp | 24 vials
p. 69
map-making kit | 35 gp
gridded parchment | 45 gp | 50 sheets
map charcoal | 2 gp
mapcase | 15 gp
mapcase, oak | 4 gp
quill pens | 2 gp | case of 50
metal nibs | 12 gp | set of 5
metal nib kit, deluxe | 70 gp | 32 nibs
p. 70
scrollcase | 5 gp
writing case, oak | 3 gp
chalk sticks | 7 cp | 10
inkstand | 4 sp
inkwell | 2 sp
lead pencil | 3 sp | 10
paint brush, small | 3 sp
paint brush, medium | 4 sp
quill | 2 sp
sealing wax | 3 sp | 5 oz
slate pencil | 4 sp | 10
signet stamp | 1 gp
paint, blue Calam. | 3 gp | 12 oz
paint, blue copper | 7 sp | 12 oz
paint, green copper | 7 sp | 12 oz
paint, ocher | 1 gp | 8 oz
paint, purple | 3 gp | 6 oz
paint, red iron | 3 sp | 12 oz
paint, red lead | 3 sp | 12 oz
paint, yellow sulfur | 1 sp | 10 oz
paint, vermilion | 1 gp | 8 oz
paint, white lead | 3 gp | 10 oz
writing sheet, bamboo | 1 gp
writing sheet, paper | 2 gp
writing sheet, papyrus | 8 sp
writing sheet, parchment | 1 gp
writing sheet, rice paper | 1 gp
blank scroll | 5 gp | 8 ft
writing slate | 5 gp | 5 in sq
writing sheet, vellum | 1 gp
p. 71
barrel, 30 gal | 2 gp
barrel, 40 gal | 4 gp
barrel, 50 gal | 5 gp
barrel, 60 gal | 6 gp
basket, baby | 7 sp
basket, bread | 1 sp
basket, bushel | 2 sp
basket, dog | 8 cp
basket, egg | 5 cp
basket, laundry | 5 sp
basket, peck | 1 sp
basket, picking | 1 sp
basket, seed | 1 sp
basket, snake | 3 sp
box, bread | 5 sp
box, jewelry gold | 25 gp
box, jewelry silver | 10 gp
box, jewelry wood | 3 gp
box, prayer | 1 gp
box, snuff | 3 sp
box, strong | 120 gp
box, tinder | 7 sp
bucket, 10 gal bronze | 5 sp
bucket, 10 gal iron | 6 sp
bucket, 10 gal leather | 9 sp
bucket, 10 gal steel | 8 sp
bucket, 10 gal wood | 7 sp
casket, dwarf | 5 gp
casket, elf | 7 gp
casket, gnome | 4 gp
casket, halfling | 4 gp
casket, half-orc | 8 gp
casket, human | 8 gp
casket, infant | 4 gp
crate, small | 2 sp
crate, medium | 5 sp
crate, large | 8 sp
crate, extra large | 1 gp
chest, boot | 2 gp
chest, cedar | 15 gp
chest, clothing | 4 gp
chest, traveling | 5 gp
chest, treasure | 200 gp
drum, 100 gal | 10 gp
drum, 200 gal | 15 gp
jar, ceramic 2 oz | 3 cp
jar, ceramic 4 oz | 4 cp
jar, ceramic 6 oz | 5 cp
jar, ceramic 8 oz | 6 cp
jar, ceramic 10 oz | 7 cp
jar, ceramic 12 oz | 8 cp
jar, ceramic 14 oz | 9 cp
jar, ceramic 16 oz | 1 sp
jar, ceramic 20 oz | 13 cp
jar, ceramic 24 oz | 15 cp
jar, ceramic 32 oz | 2 sp
jar, ceramic 64 oz | 5 sp
jar, ceramic 128 oz | 1 gp
p. 72
jar, glass 2 oz | 4 cp
jar, glass 4 oz | 5 cp
jar, glass 6 oz | 6 cp
jar, glass 8 oz | 7 cp
jar, glass 10 oz | 8 cp
jar, glass 12 oz | 9 cp
jar, glass 14 oz | 1 sp
jar, glass 16 oz | 13 cp
jar, glass 20 oz | 17 cp
jar, glass 24 oz | 25 cp
jar, glass 32 oz | 3 sp
jar, glass 64 oz | 7 sp
jar, glass 128 oz | 2 gp
keg, 5 gal | 1 gp
keg, 10 gal | 15 sp
keg, 20 gal | 2 gp
keg, 30 gal | 3 gp
sack, flour | 2 sp
sack, ditty | 3 cp
sack, duffle | 7 cp
sack, knap | 4 cp
sack, leather pouch | 5 sp
sack, purse | 5 sp
sack, saddle | 5 sp
sack, tubor | 7 cp
skin, oil | 5 sp
skin, water | 1 gp
skin, wine | 1 gp
p. 73
block and tackle, 100-lb | 3 gp
block and tackle, 200-lb | 7 gp
block and tackle, 500-lb | 15 gp
block and tackle, 1000-lb | 25 gp
block and tackle, two-pulley ton | 35 gp
iron chain, 1/8 in | 6 sp | 25 ft
iron chain, 1/4 in | 2 gp | 25 ft
iron chain, 1/2 in | 5 gp | 25 ft
iron chain, 3/4 in | 9 gp | 25 ft
iron chain, 1 in | 17 gp | 25 ft
iron chain, 2 in | 25 gp | 25 ft
iron chain, 3 in | 35 gp | 25 ft
iron chain, 4 in | 60 gp | 25 ft
lock, good | 100 gp
lock, excellent | 200 gp
paintbrush, 4-inch | 4 gp
paintbrush, 1-inch | 5 gp
paintbrush, hairline | 3 gp
p. 74
hemp rope, 1/16 in | 5 cp | 50 ft
hemp rope, 1/4 in | 2 sp | 50 ft
hemp rope, 1/2 in | 5 sp | 50 ft
hemp rope, 3/4 in | 1 gp | 50 ft
hemp rope, 1 in | 2 gp | 50 ft
hemp rope, 2 in | 7 gp | 50 ft
hemp rope, 3 in | 16 gp | 50 ft
hemp rope, 4 in | 28 gp | 50 ft
silk rope, 1/8 in | 2 gp | 50 ft
silk rope, 1/4 in | 4 gp | 50 ft
silk rope, 1/2 in | 10 gp | 50 ft
silk rope, 3/4 in | 23 gp | 50 ft
silk rope, 1 in | 50 gp | 50 ft
head and hand stocks, single | 6 gp
head and hand stocks, double | 10 gp
ankle stocks, single | 3 gp
ankle stocks, double | 7 gp
stocks bench, sharpened | 8 gp
shackles | 10 gp | set
tally stick | 10 gp
p. 75
canvas cloth | 1 sp | sq yd
flannel cloth, light wool | 8 cp | sq yd
flannel cloth, medium wool | 1 sp | sq yd
flannel cloth, heavy wool | 12 cp | sq yd
homespun cloth | 5 cp | sq yd
lace | 5 gp | sq yd
linen cloth, Daerlunian | 8 sp | sq yd
linen cloth, Maztican white light | 1 gp | sq yd
linen cloth, Maztican white medium | 15 sp | sq yd
linen cloth, Maztican white heavy | 2 gp | sq yd
raw wool | 2 cp | 1 lb
sailcloth | 1 sp | sq yd
silk cloth | 7 gp | sq yd
ticking, mattress | 1 gp | sq yd
ticking, pillow | 8 sp | sq yd
velvet cloth | 3 gp | sq yd
wool cloth, Daerlunian light | 9 sp | sq yd
wool cloth, Daerlunian medium | 14 sp | sq yd
wool cloth, Daerlunian heavy | 2 gp | sq yd
hide, bear | 5 gp
hide, deer | 4 gp
hide, red fox | 14 gp
hide, white fox | 17 gp
horsehide | 3 gp | 1 hide
hide, jaguar | 25 gp
hide, leather | 2 gp
hide, leopard | 22 gp
hide, lion | 24 gp
hide, marten | 8 gp
hide, mink | 12 gp
hide, panther | 15 gp
hide, raccoon | 2 gp
hide, black sable | 11 gp
hide, shark | 15 gp
hide, sheep | 6 gp
hide, squirrel | 2 gp
hide, tiger | 25 gp
hide, wolf | 8 gp
sewing basket | 7 sp
sewing beads, glass | 8 cp | 10
sewing beads, gold | 8 gp | 10
sewing beads, ivory | 4 gp | 10
sewing beads, oak | 6 cp | 10
sewing beads, pine | 5 cp | 10
bootlaces, 1 ft | 2 cp | 2
bootlaces, 2 ft | 3 cp | 2
buttons, small | 5 cp | 10
buttons, medium | 6 cp | 10
buttons, large | 7 cp | 10
distaff | 4 gp
flax, raw | 3 cp | 1 lb
grommet | 5 cp
hemp | 1 cp | 1 ft
hook & eye | 3 cp | pair
loom, 2 foot | 8 gp
loom, 4 foot | 12 gp
loom, 8 foot | 18 gp
needles | 4 cp | 10
needle case | 1 sp
pattern, apron | 5 cp
pattern, bandolier | 6 cp
p. 76
pattern, breeches | 1 sp
pattern, chemise | 1 sp
pattern, cloak | 12 cp
pattern, coif | 6 cp
pattern, doublet | 1 gp
pattern, gorget | 1 sp
pattern, hood | 5 cp
pattern, hose | 8 cp
pattern, pantaloon | 1 sp
pattern, safety belt | 8 cp
pattern, shirt | 1 sp
pattern, stocking | 3 cp
pattern, surcoat | 1 gp
pattern, tabard | 1 sp
pattern, tunic | 1 gp
pins | 3 cp | 10
thimble | 4 cp
thread, darning | 4 cp | 100 ft
thread, embroidery | 8 cp | 100 ft
thread, sewing | 6 cp | 100 ft
scissors | 2 sp
scissor case | 1 sp
scissor sheath | 7 cp
spinning wheel | 12 gp
wool carders | 8 cp
yarn | 1 sp | 100 ft
feathers, eagle | 5 cp | 10
feathers, hawk | 4 cp | 10
feathers, ostrich | 5 sp | 1
feathers, parrot | 3 sp | 1
feathers, peacock | 1 gp | 1
feathers, pheasant | 3 sp | 5
dye, blue Calimshan | 33 sp | 8 oz
dye, blue copper | 9 sp | 8 oz
dye, blue ultramarine | 1 gp | 8 oz
dye, green mollusk | 9 sp | 8 oz
dye, indigo | 3 gp | 8 oz
dye, ocher | 12 sp | 8 oz
dye, purple | 33 sp | 8 oz
dye, red cochineal | 4 sp | 8 oz
dye, red iron | 5 sp | 8 oz
dye, red mollusk | 5 sp | 8 oz
dye, safflower | 4 sp | 8 oz
dye, yellow sulfur | 3 sp | 8 oz
dye, vermilion | 44 sp | 8 oz
p. 77
bustle, side | 5 gp
bustle, rear | 9 gp
fullcloth, gnome | 1 gp
fullcloth, halfling | 3 gp
fullcloth, elf | 5 gp
fullcloth, human | 8 gp
p. 78
hosiery, gnome | 2 sp
hosiery, halfling | 4 sp
hosiery, elf | 5 gp
hosiery, human | 6 gp
hose supporters | 2 gp
loincloth, gnome | 3 sp
loincloth, halfling | 4 sp
loincloth, elf | 5 sp
loincloth, human | 6 sp
lounging robe, demihuman | 5 gp
lounging robe, human | 8 gp
nightshirt, demihuman | 4 gp
nightshirt, human | 6 gp
p. 79
money belt | 4 gp
stockings, demihuman | 1 gp | pair
stockings, human | 2 gp | pair
breeches, sack cloth | 5 sp
breeches, linen | 1 gp
breeches, woolen | 2 gp
breeches, velvet | 4 gp
breeches, silk | 8 gp
cannons, velvet gnome | 5 gp
cannons, velvet halfling | 6 gp
cannons, velvet elf | 8 gp
cannons, velvet human | 10 gp
p. 80
chemise, sackcloth | 8 sp
chemise, linen | 2 gp
chemise, Maztican cotton | 3 gp
chemise, silk | 6 gp
codpiece, flat | 1 sp
codpiece, bag | 1 gp
cote, linen gnome | 3 gp
cote, linen halfling | 4 sp
cote, linen elf | 6 gp
cote, linen human | 7 gp
doublet, linen gnome | 3 sp
doublet, linen halfling | 4 sp
doublet, linen elf | 6 sp
doublet, linen human | 1 gp
p. 81
dress, common gnome | 7 cp
dress, common halfling | 8 cp
dress, common elf | 1 sp
dress, common human | 2 sp
gown, silk gnome | 5 gp
gown, silk halfling | 7 gp
gown, silk elf | 10 gp
gown, silk human | 15 gp
girdle | 6 gp
belt, leather weapon | 7 sp
belt, gold-braid waist | 25 gp
belt, canvas | 2 sp
belt, leather | 3 sp
p. 82
belt, tool | 5 gp
belt, harvesting | 3 sp
half-cape | 4 sp
full-cape | 7 sp
hat | 1 sp
cap | 1 sp
turban | 3 sp
beret | 3 sp
cloak, cold weather | 2 gp
cloak, fur | 50 gp
p. 83
gloves, fine linen | 5 gp
gloves, silk | 15 gp
gloves, working | 1 gp
gauntlets | 2 gp
gloves, fur-lined leather | 4 gp
mittens | 3 gp
gloves, Evermeet | 75 gp
hood, wool | 2 sp
hood, linen | 2 sp
hood, fur | 1 gp
jerkin, linen | 8 sp
p. 84
jerkin, quilted wool | 1 gp
hidden pouch | 5 gp
jerkin, silk | 80 gp
jerkin, leather | 10 gp
jerkin, Maztican cotton | 30 gp
purse, linen | 3 sp
purse, leather | 2 gp
robe, linen | 9 sp
robe, wool | 9 sp
robe, silk | 95 sp
sash, wool | 1 sp
sash, linen | 2 sp
sash, silk | 10 gp
p. 85
peltcote | 20 gp
scarf | 1 sp
scarf, print silk | 10 gp
muffler, wool | 1 sp
muffler, linen | 2 sp
surcoat, linen | 6 sp
surcoat, quilted | 2 gp
suspenders, canvas | 3 sp
suspenders, leather | 5 sp
tabard | 6 sp
p. 86
toga, wool | 8 cp
toga, linen | 3 sp
dancing slippers, silk | 15 sp | pair
minstrel dancing shoes | 35 gp | pair
p. 87
dwarf boots | 45 gp | pair
elf shoes | 45 gp | pair
high boots, hard | 3 gp | pair
high boots, soft | 1 gp | pair
high boots, sheepskin | 4 gp | pair
dagger sheath for boots | 1 gp
hip boots | 15 gp | pair
retarring of waders | 3 sp |  | service
p. 88
low boots, hard | 2 gp | pair
low boots, soft | 15 sp | pair
low boots, animal skin | 3 gp | pair
moccasins | 2 gp | pair
orc-spiker boots | 5 gp | pair
orc-spiker boot attachments | 3 gp | pair
riding boots | 7 gp | pair
sandals | 2 gp | pair
p. 89
slippers, quilted linen | 15 sp | pair
slippers, quilted silk | 35 gp | pair
slippers, wool | 10 sp | pair
snowshoes | 20 gp | pair
tabi, wool | 45 gp | pair
tabi, silk | 100 gp | pair
p. 90
broadbelt | 6 gp
bustenhalt, leather | 2 gp
bustenhalt, studded leather | 5 gp
bustenhalt, bear fur | 10 gp
bustenhalt, chain mail | 15 gp
bustenhalt, scale mail | 17 gp
bustenhalt, bronze plate | 25 gp
bustenhalt, iron plate | 33 gp
bustenhalt, steel plate | 40 gp
bustenhalt, silver plate | 65 gp
bustenhalt, gold plate | 85 gp
bustier, bronze | 30 gp
p. 91
bustier, iron | 40 gp
bustier, steel | 50 gp
bustier, silver | 75 gp
bustier, gold | 95 gp
armored chemise, leather | 7 gp
armored chemise, chain mail | 45 gp
armored chemise, lace mail | 60 gp
armored corset, leather | 5 gp
armored corset, chain mail | 25 gp
armored corset, scale mail | 45 gp
p. 92
armored leggings, full chain mail | 35 gp
armored leggings, partial | 33 gp
armored loincloth, stiff leather | 2 gp
armored loincloth, supple leather | 5 gp
armored loincloth, wolf fur | 9 gp
armored loincloth, bear fur | 12 gp
armored loincloth, chain mail | 20 gp
armored loincloth, scale mail | 23 gp
armored loincloth, plate mail | 35 gp
loin guard, bronze | 5 gp
loin guard, iron | 3 gp
loin guard, steel | 6 gp
loin guard, silver | 30 gp
loin guard, gold | 60 gp
shoulder plates, bronze | 3 gp | pair
shoulder plates, steel | 5 gp | pair
shoulder plates, silver | 20 gp | pair
shoulder plates, gold | 40 gp | pair
p. 93
armored skirt, leather | 10 gp
armored skirt, chain mail | 40 gp
spiked footings | 10 gp | pair
drow swimwear | 15 gp
p. 94
amber necklace, single strand | 45 gp
amber necklace, double strand | 90 gp
amber earrings | 50 gp | pair
amber hair comb | 25 gp
amber hair combs | 45 gp | pair
arm bands, garnets | 35 gp | pair
glass beads, bag | 25 sp
carved stone bead necklace | 40 gp
carved stone bead belt | 40 gp
p. 95
gold bracelet, semi-precious stones | 25 gp
gold cuff, semi-precious stones | 35 gp
silver bracelet, semi-precious stones | 10 gp
silver cuff, semi-precious stones | 20 gp
silver brooch | 25 gp
gold brooch | 45 gp
gorget, pearls | 50 gp
dove earrings | 35 gp | pair
p. 96
men's headband | 25 gp
women's headband | 40 gp
pendant | 45 gp
locket | 25 gp
torc, silver | 50 gp
fillet | 60 gp
silver ring, engraved | 35 gp
p. 97
decorative box, sandalwood | 5 gp
decorative box, silk | 5 gp
decorative box, lacquer | 8 gp
decorative candles, beeswax | 2 sp | dozen
decorative candles, tallow | 1 sp | dozen
dinner bell, silver | 1 gp
dinner bell, brass | 1 ep
door knocker | 10 gp
p. 98
wall mirror, 3 ft | 15 gp
wall mirror, 5 ft | 25 gp
hand mirror | 15 gp
bell pull | 6 gp
garden statue | 2 gp
p. 99
sundial, bronze | 25 gp
sundial, marble | 35 gp
water clock | 20 gp
p. 100
bath oil | 1 gp | 1 pint
brush and comb, gold | 12 gp
brush and comb, silver | 2 gp
brush and comb, tortoise shell | 1 gp
brush and comb, hardwood | 1 sp
handkerchief, silk | 5 sp
handkerchief, linen | 2 sp
handkerchief, cotton | 2 sp
razor strap, leather | 1 sp
perfume, simple | 1 gp | vial
perfume, fine | 3 gp | vial
perfume, very fine | 5 gp | vial
perfume, peerless | 10 gp | vial
body powder | 5 sp | 1 oz
p. 101
razor kit | 5 gp
sachet | 3 gp
snuff box, hardwood | 3 gp
snuff box, steel | 3 gp
snuff box, silver | 7 gp
snuff box, gold | 12 gp
soap, lye | 1 cp | 4 oz bar
soap, mild | 1 sp | 4 oz bar
soap, scented | 1 gp | 4 oz bar
fingernail scissors | 4 gp
towel, linen hand | 2 sp
towel, woolen bath | 5 sp
towel, Maztican cotton bath | 10 sp
washcloth | 1 sp
wig | 1 gp
p. 102
Calishite lamp, brass | 1 gp
Calishite lamp, copper | 5 gp
Calishite lamp, silver | 15 gp
Calishite lamp, gold | 50 gp
chime lamp | 20 gp
p. 103
firefly lamp | 9 sp
hurricane lamp, brass | 1 gp
hurricane lamp, copper | 4 gp
hurricane lamp, silver | 12 gp
oil lamp, carved onyx | 9 sp
oil lamp, worked brass | 5 sp
oil lamp, glazed pottery | 1 sp
warming lamp | 8 sp
bullseye lantern | 12 gp
p. 104
fog-cutter lantern | 15 gp
hooded lantern | 7 gp
p. 105
self-dousing lantern | 6 sp
spelunker's lantern | 20 gp
beeswax, natural | 1 gp | 1 lb
beeswax, colored | 11 sp | 1 lb
p. 106
beeswax, scented | 14 sp | 1 lb
brazier, tripod bronze | 5 gp
candle molds | 12 sp
candle, tallow | 1 cp
candle, beeswax | 5 cp
p. 107
tinderbox | 15 sp
flint and steel | 5 sp
candlesticks, carved wood | 4 sp | pair
candlesticks, brass | 6 sp | pair
candlesticks, copper | 8 sp | pair
candlesticks, carved onyx, carnelian or soapstone | 1 gp | pair
candlesticks, glazed pottery | 3 sp | pair
candlesticks, large wrought iron | 3 gp | pair
lamp oil | 6 cp | 1 pint
lamp oil, scented | 4 sp | 2 pints
torch | 1 cp
wick, thin | 1 cp | 1 yd
wick, thick | 1 cp | 2 ft
p. 108
animal model | 1 gp
leather ball, 2 in | 1 sp
leather ball, 4 in | 2 sp
leather ball, 12 in | 2 gp
p. 109
play bow and arrow set | 2 gp
clockwork toy | 2 gp
clockwork toys | 15 gp | 10
fabric doll | 3 sp
p. 110
porcelain doll | 2 gp
kaleidoscope | 50 gp
nesting dolls, races set | 2 gp
nesting dolls, adventurer's set | 2 gp
marbles, toy stone | 2 gp | bag of 20
p. 111
toy puppets | 5 gp | 3
nesting dolls, avatar set | 2 gp
nesting dolls, heroes and rulers set | 2 gp
nesting dolls, famous wizards set | 2 gp
toy puppet | 2 gp
rocking mount | 4 gp
p. 112
top | 5 sp
tops | 2 gp | 5
chess set, standard | 20 gp
chess set, avatar | 15 gp
chess set, horde | 25 gp
p. 113
dice, six-sided ivory | 3 sp | 4 with cup
dice, assortment ivory | 4 sp | 5 with cup
draughts set | 5 gp
fighting dolls | 7 gp | set of 2
p. 114
old men's bones | 2 sp
old men's bones, dragon | 4 gp
table dice set | 5 gp
talis deck | 3 sp
p. 115
angelica | 5 cp | 1 oz
anise | 3 cp | 1 oz
basil | 1 sp | 1 oz
bergamot | 3 cp | 1 oz
borage | 2 cp | 1 oz
calendula | 5 cp | 1 oz
caraway | 2 cp | 1 oz
chervil | 5 cp | 1 oz
chives | 2 cp | 1 oz
clary | 8 cp | 1 oz
coriander | 1 sp | 1 oz
costmary | 3 cp | 1 oz
cumin | 2 sp | 1 oz
dillweed | 3 cp | 1 oz
faggot of sweet herbs | 1 sp | 1 oz
fennel seed | 1 sp | 1 oz
fenugreek | 3 sp | 1 oz
garlic | 1 cp | 1 oz
horehound | 4 cp | 1 oz
horseradish | 1 cp | 1 oz
hyssop | 5 cp | 1 oz
juniper | 3 sp | 1 oz
laurel | 4 gp | 1 oz
lemon balm | 2 sp | 1 oz
liquorice root | 4 sp | 1 oz
lovage | 1 sp | 1 oz
marigold | 5 cp | 1 oz
marjoram | 5 cp | 1 oz
mint | 3 cp | 1 oz
mustard seed | 5 cp | 1 oz
oregano | 2 sp | 1 oz
parsley | 4 cp | 1 oz
poppy seed | 8 gp | 1 oz
rose hips | 5 gp | 1 oz
rosemary | 5 sp | 1 oz
sage | 1 sp | 1 oz
salt | 1 cp | 1 oz
savory, winter | 3 cp | 1 oz
savory, summer | 4 cp | 1 oz
sweet cicely | 1 sp | 1 oz
tarragon | 1 gp | 1 oz
thyme | 1 sp | 1 oz
woodruff | 1 sp | 1 oz
barley | 1 gp | 1 lb
buckwheat | 5 sp | 1 lb
chick peas | 3 gp | 1 lb
lentils | 2 gp | 1 lb
millet | 7 sp | 1 lb
oats | 7 sp | 1 lb
rice | 5 gp | 1 lb
rye | 7 sp | 1 lb
wheat berries | 2 gp | 1 lb
flour, barley | 2 gp | 1 lb
flour, buckwheat | 1 gp | 1 lb
flour, rye | 15 sp | 1 lb
flour, wheat | 3 gp | 1 lb
p. 116
dried apples | 1 gp | 1 lb
dried apricots | 15 gp | 1 lb
dried broad beans | 2 gp | 1 lb
dried carrots | 1 gp | 1 oz
dried cherries | 5 sp | 1 oz
dried currants | 1 sp | 1 oz
dates, common | 5 gp | 1 oz
dates, Imnescarian | 20 gp | 1 oz
dried elderberries | 1 sp | 1 oz
figs, black Thayvian | 25 gp | 1 oz
figs, Chessentan | 7 gp | 1 oz
dried green beans | 2 sp | 1 oz
dried green peas | 2 gp | 1 lb
mushrooms of Brost | 5 gp | 1 oz
dried onion rings | 5 sp | 1 oz
palintrike of Calimshan | 30 gp | 1 oz
dried peaches | 15 gp | 1 lb
dried pears | 5 gp | 1 lb
prunes | 3 gp | 1 lb
raisins, black Selgauntan | 5 sp | 1 lb
raisins, Saerloonas | 1 gp | 1 lb
raisins, Berdusk golden | 5 gp | 1 lb
beetroot relish | 5 sp | 1 pint
brandied cherries | 2 gp | 1 pint
brandied Imnescar grapes | 5 gp | 1 pint
brandied mixed fruits | 1 gp | 1 pint
brandied raspberries | 3 gp | 1 pint
brandied spiced pears | 4 gp | 1 pint
brandied spiced plums | 3 gp | 1 pint
brandied strawberries | 2 gp | 1 pint
candied angelica | 1 gp | 1 oz
candied apricots | 5 gp | 1 oz
candied carrots | 5 sp | 1 oz
candied cherries | 5 sp | 1 oz
candied citron from Thay | 10 gp | 1 oz
candied Crimmor pears | 8 gp | 1 oz
candied honeyed ginger | 50 gp | 1 oz
candied mint | 7 sp | 1 oz
candied orange peel | 5 gp | 1 oz
candied sugar-frosted rosemary | 10 gp | 1 oz
crystallized Marsember rose petals | 10 gp | 1 oz
crystallized grapes | 5 gp | 1 oz
crystallized violets | 15 gp | 1 oz
crystallized holly leaves | 20 gp | 1 oz
Moonshae chestnuts in syrup | 5 gp | 1 oz
mustard | 5 sp | 1 oz
olives, Chessentan | 3 gp | 1 lb
olives, Shaarite green | 10 gp | 1 lb
pickled beets | 4 sp | 1 qt
pickled cherries | 1 gp | 1 qt
pickled capers | 50 gp | 1 qt
pickled cornichons | 7 sp | 1 qt
pickled eggs | 1 gp | 1 qt
pickled garlic | 5 sp | 1 qt
p. 117
pickled gherkins | 6 sp | 1 qt
pickled green beans | 3 sp | 1 qt
pickled mushrooms | 5 sp | 1 qt
pickled nasturtium seeds | 30 gp | 1 qt
pickled plums | 1 gp | 1 qt
pickled spiced pears | 5 gp | 1 qt
pickled sweet onions | 1 gp | 1 qt
pickled walnuts | 20 gp | 1 qt
sauerkraut | 5 sp | 1 lb
scented water, jasmine | 35 sp | 1 oz
scented water, lavender | 20 sp | 1 oz
scented water, orange | 30 sp | 1 oz
scented water, rose | 15 sp | 1 oz
vinegar, aged | 1 gp | 1 qt
vinegar, blackberry | 5 sp | 1 qt
vinegar, cider | 1 sp | 1 qt
vinegar, malt | 3 sp | 1 qt
vinegar, rose petal | 3 gp | 1 qt
vinegar, wine | 5 sp | 1 qt
almonds | 3 gp | 1 lb
cashews | 20 gp | 1 lb
chestnuts | 1 gp | 1 lb
hazelnuts | 5 sp | 1 lb
pine nuts | 10 gp | 1 lb
pistachios | 15 gp | 1 lb
walnuts | 3 sp | 1 lb
cannella | 5 gp | 1 oz
cardamon | 1 gp | 1 oz
cinnamon | 20 gp | 1 oz
cloves | 35 gp | 1 oz
cubeb | 15 gp | 1 oz
galingale | 5 gp | 1 oz
ginger, colombine | 10 gp | 1 oz
ginger, string | 6 gp | 1 oz
mace spice | 25 gp | 1 oz
nutmeg | 30 gp | 1 oz
pepper, Marsembian | 15 gp | 1 oz
pepper, Durparian black | 30 gp | 1 oz
pepper, Malatran | 40 gp | 1 oz
saffron | 45 gp | 1 oz
turmeric | 25 gp | 1 oz
zedoary | 20 gp | 1 oz
olive oil | 5 gp | 1 gal
almond oil | 10 gp | 1 gal
walnut oil | 2 gp | 1 gal
hazelnut oil | 3 gp | 1 gal
sesame oil | 10 gp | 1 gal
mixed herb oil | 5 sp | 1 gal
sunflower oil | 3 sp | 1 gal
safflower oil | 2 sp | 1 gal
rapeseed oil | 1 sp | 1 gal
honey, Neverwinter | 1 sp | 1 pint
honey, rose petal | 5 sp | 1 pint
honey, parsley | 3 sp | 1 pint
honey, Sembian lavender | 1 gp | 1 pint
marzipan | 20 gp | 1 oz
molasses | 5 sp | 1 pint
sorghum | 3 sp | 1 pint
sugar, brown | 1 gp | 1 lb
sugar, lavender | 10 gp | 1 lb
sugar, loaf | 3 gp | 1 lb
sugar, lemon | 15 gp | 1 lb
sugar, mace | 35 gp | 1 lb
sugar, orange | 15 gp | 1 lb
p. 118
sugar, powdered | 5 gp | 1 lb
sugar, raw | 5 sp | 1 lb
sugar, rose | 7 gp | 1 lb
sugar, violet | 8 gp | 1 lb
fruit butter, apple | 5 sp | 1 pint
fruit butter, blackberry | 7 sp | 1 pint
fruit butter, pear | 6 sp | 1 pint
fruit butter, quince | 6 sp | 1 pint
fruit butter, rhubarb | 3 sp | 1 pint
fruit butter, spiced crabapple | 6 sp | 1 pint
curd, blackberry | 1 gp | 1 pint
curd, honey | 2 gp | 1 pint
curd, lemon | 10 gp | 1 pint
curd, orange | 10 gp | 1 pint
fruit cheese, apple | 1 sp | 1 pint
fruit cheese, blackberry | 1 gp | 1 pint
fruit cheese, damson plum | 5 sp | 1 pint
fruit cheese, gooseberry | 6 sp | 1 pint
jam, apricot and almond | 20 gp | 1 pint
jam, bramble | 2 sp | 1 pint
jam, barberry | 5 sp | 1 pint
jam, elderberry | 7 sp | 1 pint
jam, gooseberry and elderflower | 1 gp | 1 pint
jam, greengage plum | 5 sp | 1 pint
jam, lingonberry | 7 sp | 1 pint
jam, rose petal | 1 gp | 1 pint
jam, strawberry | 3 sp | 1 pint
jelly, basil | 5 sp | 1 pint
jelly, brambleberry | 4 sp | 1 pint
jelly, crabapple | 3 sp | 1 pint
jelly, lemon | 5 gp | 1 pint
jelly, medlar | 4 sp | 1 pint
jelly, mint | 2 sp | 1 pint
jelly, rosemary | 5 sp | 1 pint
jelly, sage | 4 sp | 1 pint
jelly, wine | 1 gp | 1 pint
marmalade, ginger | 20 gp | 1 pint
marmalade, orange | 15 gp | 1 pint
marmalade, quince | 1 gp | 1 pint
preserves, cherry | 4 sp | 1 pint
preserves, raspberry | 5 sp | 1 pint
preserves, strawberry | 5 sp | 1 pint
beef, corned | 3 gp | 1 lb
beef, dried | 5 gp | 1 lb
beef, jerked | 7 gp | 1 lb
beef, sausage | 2 gp | 1 lb
beef, smoked | 4 gp | 1 lb
buffalo, Maztican dried | 30 gp | 1 lb
buffalo, Maztican jerked | 42 gp | 1 lb
cod, salted | 5 gp | 1 lb
cod, smoked | 7 gp | 1 lb
herring, pickled | 3 gp | 1 lb
herring, salted | 5 gp | 1 lb
pork, bacon | 4 gp | 1 lb
pork, ham | 5 gp | 1 lb
pork, salted | 3 gp | 1 lb
pork, sausage | 1 gp | 1 lb
salmon, Damarite salted | 10 gp | 1 lb
salmon, Damarite smoked | 15 gp | 1 lb
sardines | 4 gp | 1 lb
sardines, Tadjani | 100 gp | 1 lb
Tantran finefish | 7 gp | 1 lb
p. 119
blackbread | 10 sp | 4 loaves
herb crackers | 5 sp | 3 dozen
elven bread | 2 gp | loaf
p. 120
fruitcake | 10 gp
gingerbread | 1 gp
hard-tack | 10 cp | dozen
p. 121
noodles | 15 gp | 1 lb
sourdough | 15 sp | 2-lb loaf
tarts | 15 sp | dozen
tortillas | 25 gp | 2 dozen
p. 122
Arabellan cheddar, wheel | 4 sp | 1 lb
Arabellan cheddar, whey | 35 gp | 100 lb
Chessentan lotus cheese, wheel | 6 sp | 1 lb
Chessentan lotus cheese, whey | 55 gp
death cheese | 5 gp | 1 lb
p. 123
Damarite red cheese, wheel | 5 sp | 1 lb
Damarite red cheese, whey | 20 gp | 50 lb
Elturian grey cheese | 6 sp | 1 lb
farmer's cheese | 3 sp | 1 lb
green Calishite cheese | 4 sp | 1/2 lb
p. 124
mist cheese | 2 gp | 1 lb
nut cheese, wheel | 1 gp | 2 lb
nut cheese, whey | 50 gp | 100 lb
pepper cheese, loaf | 5 sp | 1 lb
pepper cheese, whey | 45 gp | 100 lb
p. 125
Turmish brick cheese, loaf | 4 sp | 1 lb
Turmish brick cheese, whey | 35 gp
Vilhon blanc cheese | 6 sp | 1 lb
Waterdhavian cheese, wheel | 4 sp | 1 lb
Waterdhavian cheese, whey | 35 gp | 100 lb
yak butter, container | 4 sp | 1 lb
yak butter, tub | 35 gp | 100 lb
p. 127
bitter black stout, hand keg | 3 sp
bitter black stout, cask | 2 gp
bitter black stout, barrel | 5 gp
bitter black stout, butt | 15 gp
bitter black stout, tun | 30 gp
dragon's breath beer, hand keg | 12 cp
dragon's breath beer, cask | 6 sp
dragon's breath beer, barrel | 2 gp
dragon's breath beer, butt | 6 gp
dragon's breath beer, tun | 10 gp
Elminster's choice beer, hand keg | 14 cp
Elminster's choice beer, cask | 8 sp
Elminster's choice beer, barrel | 2 gp
Elminster's choice beer, butt | 7 gp
Elminster's choice beer, tun | 15 gp
golden sands beer, hand keg | 2 sp
golden sands beer, cask | 1 gp
golden sands beer, barrel | 25 sp
golden sands beer, butt | 8 gp
golden sands beer, tun | 16 gp
p. 128
Iriaeboran north brew, hand keg | 9 cp
Iriaeboran north brew, cask | 5 sp
Iriaeboran north brew, barrel | 12 sp
Iriaeboran north brew, butt | 4 gp
Iriaeboran north brew, tun | 8 gp
Luiren's best, hand keg | 3 sp
Luiren's best, cask | 2 gp
Luiren's best, barrel | 5 gp
Luiren's best, butt | 15 gp
Luiren's best, tun | 30 gp
old one eye, hand keg | 15 cp
old one eye, cask | 1 gp
old one eye, barrel | 3 gp
old one eye, butt | 7 gp
old one eye, tun | 15 gp
Shadowdark ale, hand keg | 17 cp
Shadowdark ale, cask | 1 gp
Shadowdark ale, barrel | 35 sp
Shadowdark ale, butt | 9 gp
Shadowdark ale, tun | 18 gp
Suzale, hand keg | 3 sp
Suzale, cask | 2 gp
Suzale, barrel | 5 gp
Suzale, butt | 15 gp
Suzale, tun | 30 gp
p. 129
Tanagyr's stout, hand keg | 35 cp
Tanagyr's stout, cask | 25 sp
Tanagyr's stout, barrel | 6 gp
Tanagyr's stout, butt | 20 gp
Tanagyr's stout, tun | 50 gp
knee-cracker cider, hand keg | 1 sp
knee-cracker cider, cask | 4 sp
knee-cracker cider, barrel | 1 gp
knee-cracker cider, butt | 35 sp
knee-cracker cider, tun | 8 gp
purple hill cider, hand keg | 4 sp
purple hill cider, cask | 2 gp
purple hill cider, barrel | 5 gp
purple hill cider, butt | 15 gp
purple hill cider, tun | 30 gp
Vilhon cider, hand keg | 5 sp
Vilhon cider, cask | 25 sp
Vilhon cider, barrel | 7 gp
Vilhon cider, butt | 20 gp
Vilhon cider, tun | 40 gp
Arabellan dry wine, cask | 25 sp
Arabellan dry wine, barrel | 6 gp
Arabellan dry wine, butt | 20 gp
Arabellan dry wine, tun | 48 gp
Berduskan dark wine, hand keg | 14 gp
Berduskan dark wine, cask | 24 sp
Berduskan dark wine, barrel | 60 gp
Berduskan dark wine, bottle | 12 gp
p. 130
blood wine, hand keg | 15 sp
blood wine, cask | 4 gp
blood wine, barrel | 10 gp
blood wine, butt | 30 gp
blood wine, tun | 70 gp
clarry wine, hand keg | 4 sp
clarry wine, cask | 2 gp
clarry wine, barrel | 5 gp
clarry wine, butt | 14 gp
clarry wine, tun | 35 gp
evermead, hand keg | 50 gp
evermead, bottle | 30 gp
fire wine, hand keg | 38 cp
fire wine, cask | 18 sp
fire wine, barrel | 46 sp
fire wine, butt | 15 gp
fire wine, tun | 38 gp
mead, hand keg | 25 sp
mead, cask | 6 gp
mead, barrel | 20 gp
mead, butt | 48 gp
Saerloonian special vat wine, hand keg | 6 sp
Saerloonian special vat wine, cask | 28 sp
Saerloonian special vat wine, barrel | 8 gp
Saerloonian special vat wine, butt | 23 gp
Saerloonian special vat wine, tun | 56 gp
Saerloonian glowfire wine, hand keg | 5 sp
Saerloonian glowfire wine, cask | 26 sp
Saerloonian glowfire wine, barrel | 7 gp
Saerloonian glowfire wine, butt | 22 gp
Saerloonian glowfire wine, tun | 54 gp
Saerloonian topaz wine, hand keg | 48 cp
Saerloonian topaz wine, cask | 2 gp
Saerloonian topaz wine, barrel | 5 gp
Saerloonian topaz wine, butt | 17 gp
Saerloonian topaz wine, tun | 42 gp
p. 131
Undermountain alurlyath wine, hand keg | 30 sp
Undermountain alurlyath wine, cask | 8 gp
Undermountain alurlyath wine, bottle | 5 sp
Westgate ruby wine, hand keg | 3 sp
Westgate ruby wine, cask | 13 sp
Westgate ruby wine, barrel | 3 gp
Westgate ruby wine, butt | 10 gp
Westgate ruby wine, tun | 25 gp
spiced wine, raisin, fennel or cinnamon, hand keg | 4 sp
spiced wine, raisin, fennel or cinnamon, cask | 2 gp
spiced wine, raisin, fennel or cinnamon, barrel | 5 gp
spiced wine, anise or nutmeg, hand keg | 5 sp
spiced wine, anise or nutmeg, cask | 25 sp
spiced wine, anise or nutmeg, barrel | 6 gp
spiced wine, clove, hand keg | 6 sp
spiced wine, clove, cask | 3 gp
spiced wine, clove, barrel | 7 gp
table wine, hand keg | 3 sp
table wine, cask | 12 sp
table wine, barrel | 25 sp
table wine, butt | 8 gp
table wine, tun | 20 gp
winter wine, hand keg | 7 sp
winter wine, cask | 33 sp
winter wine, barrel | 8 gp
winter wine, butt | 26 gp
winter wine, tun | 65 gp
p. 132
cigar | 10 gp
cocoa | 100 gp | 1 lb
coffee | 50 gp | 1 lb
chilis, whole | 100 gp | 1 lb
chilis, ground | 20 gp | 1 oz
fagara | 100 gp | 1 lb
p. 133
ketjap | 20 gp | 1 pint
litchi fruit, preserved | 10 gp | 1 pint
long beans, pickled | 10 gp | 1 qt
potato rootstock | 20 gp | 1 lb
rice candies | 100 gp | 100 pieces
garum | 10 gp | 1 gal
litchi fruit, dried | 50 gp | 1 lb
long beans, dried | 100 gp | 1 lb
soya sauce | 15 gp | 1 qt
p. 134
tabacco | 100 gp | 1 lb
tea, Pale Jade | 20 gp | 1 lb
tea, Earth Dragon's Eye | 50 gp | 1 lb
dried tomato | 10 gp | 1 pint
vanilla | 100 gp | bean
black walnuts | 100 gp | 1 lb
butternuts | 200 gp | 1 lb
coconut, dried | 50 gp | 1 lb
coconut, fresh | 10 gp | 1
ground artichokes | 200 gp | 1 lb
groundnuts | 30 gp | 1 lb
hickory nuts | 200 gp | 1 lb
jujubes | 30 gp | 1 lb
long pepper | 100 gp | 1 oz
lotus fruit, dried | 70 gp | 1 lb
manioc flour | 250 gp | 1 lb
maple sugar | 75 gp | 1 lb
myrobalans | 50 gp | 1 lb
paprika | 30 gp | 1 oz
pecans | 150 gp | 1 lb
pimento | 40 gp | 1 oz
pineapple, dried | 300 gp | 1 lb
pumpkin seeds | 20 gp | 1 oz
sasparilla | 10 gp | 1 oz
scented geranium | 50 gp | 1 oz
tamarind pulp | 100 gp | 1 oz
p. 135
ascender | 15 gp
bedroll, wool | 20 gp
bedroll, thinner | 17 gp
waterskin, one gallon | 8 sp
waterskin, three gallon | 2 gp
canteen | 5 gp
p. 136
carabinier | 10 gp
descender | 15 gp
climbing harness | 20 gp | set
ice axe | 10 gp
climbing pulley | 15 gp
firegrate | 3 gp
hammock | 5 gp
p. 137
signal horn | 4 gp
insect netting, silk | 300 gp
mess kit | 8 gp
collapsible poles | 20 gp | set of 6
ration pack | 10 gp | week
repellent candles | 3 gp | dozen
repellent oil | 5 gp | flask
p. 138
rucksack, leather | 1 gp
steel stakes | 30 gp | set of 8
leather straps, short | 7 sp | dozen
leather straps, medium | 12 sp | dozen
leather straps, long | 1 gp | dozen
strap kit | 2 gp
tent, six-man | 20 gp
fire starters | 3 gp | dozen
walking stick | 3 sp
carved ash staff | 8 gp
p. 139
bridle, without bit | 13 sp
bridle, with bit | 15 sp
blinder bridle and bit | 2 gp
team harness, single | 3 gp
team harness, double | 5 gp
team harness, four | 9 gp
team harness, six | 15 gp
team harness, eight | 22 gp
horse blanket and hood | 3 gp
fly net | 2 gp
oar, 5 ft | 1 gp
oar, 8 ft | 2 gp
oarlocks | 1 gp | pair
p. 140
sail canvas, double-thick | 1 gp | sq yd
riding saddle | 10 gp
saddleblanket | 2 sp
saddlebag | 2 gp
sleigh, two-person | 200 gp
sleigh, four-person | 300 gp
skates, strap-on | 3 gp | pair
p. 141
skates, gnome | 7 gp | pair
skates, halfling | 8 gp | pair
skates, elf | 9 gp | pair
skates, human | 10 gp | pair
snowskis | 15 gp | pair
snowskis with poles | 20 gp | set
cart | 30 gp
wagon | 80 gp
p. 142
wood alcohol | 7 cp | 5 oz vial
bandages, gauze squares | 2 sp | 100
bandages, gauze roll | 1 gp | 50 yd
balm case | 10 gp
crutch, demihuman | 4 gp
crutch, human | 6 gp
crutch armpit rest | 1 gp
p. 143
cranial drill | 10 gp
herbal medications | 10 gp | case
hook hand, demihuman steel | 3 sp
hook hand, demihuman brass | 9 sp
hook hand, demihuman silver | 9 gp
hook hand, demihuman gold | 95 gp
peg leg, demihuman wood | 7 cp
peg leg, demihuman steel | 7 sp
peg leg, demihuman ivory | 2 gp
peg leg, demihuman brass | 18 sp
peg leg, demihuman silver | 18 gp
peg leg, demihuman gold | 170 gp
p. 144
surgeon's knife kit | 10 gp
leeches | 10 gp
limb rod | 8 gp
amputation saw, fingers | 3 gp
amputation saw, arms | 5 gp
amputation saw, legs | 10 gp
amputation saw, trunk | 13 gp
p. 145
joint cutters | 7 gp
surgical snips | 5 gp
splint set | 4 gp
trail boots for the lame | 5 gp | pair
tooth wrench | 5 gp
p. 146
tourniquet | 1 sp
theriaca | 5 gp | 8 oz flask
wound packing | 1 sp | 4 oz
p. 148
furnace wagon | 150 gp
p. 149
mechanical drum | 40 gp
mechanical drum cylinder | 8 gp
mechanical violin | 95 gp
mechanical violin crank | 20 gp
yeomans fiddle | 75 gp
yeomans fiddle wheel | 15 gp
p. 150
light splitter | 25 gp
p. 151
air screw | 75 gp
p. 152
two-man flier | 95 gp
p. 153
heartland flier | 45 gp
p. 154
architectural sketch | 1 gp
portrait | 30 gp
sketch page | 4 gp
p. 155
great crossbow | 1250 gp
p. 156
casement sweeping machine | 300 gp
ladder tipping machine | 250 gp
hurler | 15 gp
missile throwers | 180 gp | 8
p. 157
scythe wagon, front blades | 75 gp
scythe wagon, back blades | 60 gp
p. 158
flail wagon | 90 gp
armored wagon | 250 gp
p. 159
aqualker | 8 gp
diving hood | 25 gp
water screw | 75 gp
`;

const COIN = { gp: 100, ep: 50, sp: 10, cp: 1 };

/** Every row: { name, costCp, unit (null: one), page, kind: 'goods' | 'service' }. */
export const AURORAS_CATALOGUE = [];
let page = null;
for (const line of PAGES.trim().split('\n')) {
  const head = line.match(/^p\. (\d+)$/);
  if (head) { page = Number(head[1]); continue; }
  const [name, price, unit, kind] = line.split('|').map((s) => s.trim());
  const [amount, coin] = price.split(' ');
  AURORAS_CATALOGUE.push({ name, costCp: Number(amount) * COIN[coin], unit: unit || null, page, kind: kind || 'goods' });
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'some', 'of', 'and', 'or', 'for']);
/** A name as its words, in no order and one of each: "a Fur Cloak" and "cloak, fur" are the same thing. */
export const nameWords = (name) => [...new Set(String(name || '').toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/)
  .filter((w) => w && !SMALL_WORDS.has(w)).map((w) => (w.length > 3 ? w.replace(/([^s])s$/, '$1') : w)))].sort().join(' ');

const BY_WORDS = new Map();
for (const row of AURORAS_CATALOGUE) BY_WORDS.set(nameWords(row.name), [...(BY_WORDS.get(nameWords(row.name)) || []), row]);

/** The catalogue's row for a thing, by the same words (one of it before a set); null when it has none, or two that disagree. */
export function catalogueEntry(name) {
  const all = BY_WORDS.get(nameWords(name)) || [];
  const single = all.filter((r) => !r.unit);
  const rows = single.length ? single : all;
  return rows.length && rows.every((r) => r.costCp === rows[0].costCp && r.unit === rows[0].unit) ? rows[0] : null;
}
export const catalogueSource = (row) => `Aurora's Whole Realms Catalogue p. ${row.page}${row.unit ? ` (per ${row.unit})` : ''}`;

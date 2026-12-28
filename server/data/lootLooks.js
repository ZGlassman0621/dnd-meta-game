/**
 * What a thing looks like to somebody who does not know what it is (LQ3). Pure.
 * An arm or armor keeps its plain kind in the words, so it can be drawn and worn; nothing of
 * the true name that would give it away is ever in them.
 */
const TOUCH = ['that sits in the hand as if it were made for it', 'without a speck of rust or wear', 'that hums faintly when it is held', 'that is warmer than it should be', 'that weighs less than it looks', 'cold to the touch however long it is held'];
const LOOKS = {
  ring: ['plain dark ring', 'ring of twisted silver', 'heavy ring with a clouded stone', 'thin ring of pale metal'],
  cloak: ['cloak of grey weave', 'dark cloak with a high collar', 'travel cloak with a strange sheen'],
  boots: ['pair of soft worn boots', 'pair of boots that make little sound'],
  gloves: ['pair of supple gloves', 'pair of banded gauntlets'],
  belt: ['broad belt with an old buckle'], hat: ['well-kept old hat'], amulet: ['amulet on a fine chain', 'dull pendant on a cord'],
  wand: ['slim wand of pale wood', 'wand of dark bone'], staff: ['staff carved with small marks'], rod: ['short metal rod'],
  bag: ['plain leather satchel'], potion: ['stoppered vial of cloudy liquid', 'small flask of red liquid that catches the light', 'vial of thick blue liquid', 'flask of something that will not settle', 'squat bottle of green liquid', 'thin vial of silver liquid', 'waxed bottle that smells of smoke', 'flask of clear liquid with one dark bubble'],
  scroll: ['rolled parchment in a cramped hand', 'brittle scroll sealed with grey wax', 'scroll of fine vellum, tied with thread'], dust: ['small packet of fine dust'], book: ['old book with a stiff clasp'], lens: ['set of clear lenses'], rope: ['coil of fine rope'], carpet: ['rolled rug with a worn border'], lamp: ['old brass lantern'], bottle: ['stoppered bottle of old glass'], stone: ['smooth polished stone', 'cut stone with a light deep in it'], figure: ['small carved figurine'], horn: ['old instrument with worn fittings'], iron: ['curious piece of ironwork'], deck: ['small deck of painted cards'],
  other: ['curious piece of old workmanship', 'small thing of strange make', 'oddly well-made trinket'],
};
const KINDS = [['ring', /\bring\b/i], ['cloak', /cloak|cape|mantle|robe/i], ['boots', /boots|slippers/i], ['gloves', /glove|gauntlet|bracer/i], ['belt', /belt|girdle/i], ['hat', /\bhat\b|helm|cap\b|circlet|headband|crown/i],
  ['amulet', /amulet|necklace|medallion|periapt|scarab|brooch|talisman|pendant|stone of/i], ['wand', /wand/i], ['staff', /staff/i], ['rod', /\brod\b/i], ['bag', /bag|haversack|satchel|sack|quiver/i],
  ['potion', /potion|elixir|oil of|philter|perfume/i], ['scroll', /scroll/i], ['dust', /dust|powder/i], ['book', /tome|manual|book|spellbook/i], ['lens', /eyes|goggles|lens|spectacles/i], ['deck', /deck|cards/i], ['rope', /\brope\b/i], ['carpet', /carpet/i], ['lamp', /lantern|globe|lamp|candle/i], ['bottle', /bottle|flask|decanter|tankard|\bpot\b|pouch/i], ['figure', /figurine|doll/i], ['horn', /\bhorn\b|pipes?\b|instrument/i], ['iron', /\bkey\b|\block\b|fortress|apparatus|clockwork/i], ['stone', /stone|gem\b|orb\b|pearl|ruby|crystal|\beye\b|bead|sphere/i]];
/** Plain arms and armor, longest first, so "Longsword" is not read as a sword of another kind. */
const ARMS = ['Hand Crossbow', 'Light Crossbow', 'Heavy Crossbow', 'Studded Leather', 'Chain Shirt', 'Chain Mail', 'Scale Mail', 'Ring Mail', 'Half Plate', 'Breastplate', 'Splint', 'Plate', 'Padded', 'Leather Armor', 'Leather', 'Hide', 'Greatsword', 'Longsword', 'Shortsword',
  'Greataxe', 'Battleaxe', 'Handaxe', 'Warhammer', 'Light Hammer', 'Greatclub', 'Quarterstaff', 'Morningstar', 'War Pick', 'Longbow', 'Shortbow', 'Scimitar', 'Rapier', 'Halberd', 'Glaive', 'Trident', 'Javelin', 'Dagger', 'Whip', 'Flail', 'Maul', 'Mace', 'Spear', 'Lance', 'Pike', 'Sickle', 'Sling', 'Club', 'Shield'];
const IMPLIED = [[/^(?:dissuader|diamond staff|staff of the lost)$/i, 'Quarterstaff'], [/^grave reaper$/i, 'Sickle'], [/^(?:mage breaker|namer's needle)$/i, 'Dagger'], [/^tramontane armor$/i, 'Leather Armor'], [/oathbow/i, 'Longbow'], [/elven chain/i, 'Chain Shirt'], [/dragon scale/i, 'Scale Mail'], [/adamantine armor|armor of|plate armor/i, 'Plate'], [/\b(?:sword|blade|avenger|defender|flame tongue|frost brand|nine lives stealer|dragon slayer|giant slayer|vicious weapon|weapon of warning)\b/i, 'Longsword'], [/\bbow\b/i, 'Longbow'], [/\baxe\b/i, 'Battleaxe'], [/\bhammer\b/i, 'Warhammer'], [/\barmor\b/i, 'Chain Mail']];
const ARMOR = new Set(['Studded Leather', 'Chain Shirt', 'Chain Mail', 'Scale Mail', 'Ring Mail', 'Half Plate', 'Breastplate', 'Splint', 'Plate', 'Padded', 'Leather Armor', 'Leather', 'Hide']);
const word = (w) => new RegExp(`\\b${w}\\b`, 'i');

/** The plain weapon, armor or shield under a name, or null: "+1 Longsword" is a Longsword. */
export function baseOf(name) {
  const s = String(name || '');
  if (KINDS.some(([k, re]) => k !== 'staff' && re.test(s)) && !ARMS.some((a) => a !== 'Hide' && word(a).test(s))) return null;
  return ARMS.find((a) => word(a).test(s)) || IMPLIED.find(([re]) => re.test(s))?.[1] || null;
}
const TOUCHED = new RegExp(` (?:${TOUCH.join('|')})(?: \\(\\d+\\))?$`, 'i');
/** The plain thing a fight can use, from a look, a +N name or a name in the catalogue of arms: null for anything else. */
export function plainOf(name) {
  const s = String(name || '').trim();
  const bare = s.replace(TOUCHED, '');
  if (bare !== s) return baseOf(bare);
  const plus = s.replace(/^\+[1-3]\s+|\s+\+[1-3]$|,\s*\+[1-3]$/g, '');
  return plus !== s ? ARMS.find((a) => a.toLowerCase() === plus.toLowerCase()) || null : null;
}
export const isArmorBase = (base) => ARMOR.has(base);
export const plusOf = (name) => Number(/(?:^|\s)\+([1-3])(?:\s|$|,)/.exec(String(name || ''))?.[1]) || 0;
/** Seen for what it is the moment it is used (LQ3): fire, light, wings. */
export const TELL = /flam|fire|frost|light(?!ning)|sun|radian|glow|lightning|thunder|smoke|flying|invisib|dancing/i;

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const an = (s) => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`;
/** Its look in a few words, unlike any name already in `taken`. */
export function lookOf(item, taken = []) {
  const name = String(item?.appears_as || item?.name || '');
  const used = new Set(taken.map((t) => String(t || '').toLowerCase()));
  // A scroll is a scroll, whatever its spell is called.
  const base = /scroll/i.test(name) ? null : item?.base || baseOf(name);
  const kind = KINDS.find(([, re]) => re.test(name))?.[0] || (item?.category === 'potion' ? 'potion' : 'other');
  const pool = base ? TOUCH.map((t) => `${base} ${t}`) : LOOKS[kind].flatMap((l) => (kind === 'potion' || kind === 'scroll' ? [l] : [l, ...TOUCH.slice(1, 4).map((t) => `${l} ${t}`)]));
  const at = hash(name) % pool.length;
  for (let i = 0; i < pool.length; i++) { const look = pool[(at + i) % pool.length]; const said = look[0].toUpperCase() + look.slice(1); if (!used.has(said.toLowerCase())) return said; }
  const said = pool[at][0].toUpperCase() + pool[at].slice(1);
  let n = 2; while (used.has(`${said} (${n})`.toLowerCase())) n += 1;
  return `${said} (${n})`;
}
export const inWords = (look) => an(String(look)[0].toLowerCase() + String(look).slice(1));

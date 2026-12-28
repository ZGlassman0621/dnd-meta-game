/**
 * What the 2024 Dungeon Master's Guide says of the magic items in the catalogue that the
 * engine applies: who must attune, the bonus and extra dice of an arm, and what each curse
 * does. A name that is not here has no such effect in the engine. Curses: the thing's own
 * text in merchantLootTables.js, never a general "cannot let go" (LQ4).
 */
import { catalogueItems, lookupItemByName } from './merchantLootTables.js';
import { baseOf, plusOf } from './lootLooks.js';
import { arcanaItem, isArtifact } from './arcanaItems.js';

const ATTUNED = new Set(`Weapon of Warning|Trident of Fish Command|Flame Tongue|Frost Brand|Sun Blade|Mace of Disruption|Mace of Terror|Sword of Life Stealing|Sword of Wounding|Dancing Sword|Scimitar of Speed|Nine Lives Stealer|Oathbow|Vorpal Sword|Holy Avenger|Defender|Luck Blade|Berserker Axe|Sword of Vengeance
Armor of Resistance|Animated Shield|Spellguard Shield|Armor of Invulnerability|Plate Armor of Etherealness|Armor of Vulnerability|Shield of Missile Attraction|Hat of Wizardry|Ruby of the War Mage|Dark Shard Amulet|Ersatz Eye
Cloak of Protection|Amulet of Proof Against Detection|Pearl of Power|Bracers of Archery|Eyes of Charming|Gauntlets of Ogre Power|Gloves of Missile Snaring|Hat of Disguise|Headband of Intellect|Medallion of Thoughts|Necklace of Adaptation|Stone of Good Luck|Winged Boots|Slippers of Spider Climbing|Periapt of Wound Closure|Wand of Web|Ring of Jumping|Ring of Mind Shielding|Ring of Warmth
Ring of Protection|Amulet of Health|Belt of Dwarvenkind|Belt of Giant Strength (Hill)|Belt of Giant Strength (Fire)|Belt of Giant Strength (Frost)|Boots of Speed|Cloak of Displacement|Cloak of the Bat|Cloak of Elvenkind|Gem of Seeing|Helm of Telepathy|Wings of Flying|Ioun Stone of Protection|Ioun Stone of Mastery|Wand of Fireballs|Wand of Lightning Bolts|Wand of Binding|Rod of the Pact Keeper +2|Ring of Evasion|Ring of Free Action|Ring of Spell Storing|Ring of the Ram|Ring of X-Ray Vision
Amulet of the Planes|Cloak of Arachnida|Crystal Ball|Robe of Stars|Ring of Regeneration|Ring of Telekinesis|Staff of Fire|Staff of Frost|Staff of Power|Wand of Polymorph|Rod of Absorption|Cloak of Invisibility|Talisman of Pure Good|Ring of Djinni Summoning|Ring of Spell Turning|Robe of the Archmagi|Rod of Lordly Might|Staff of the Magi|Cloak of Poisonousness|Ring of Clumsiness|Medallion of Thought Projection`.split(/[|\n]/).map((s) => s.toLowerCase()));
export const needsAttunement = (name) => ATTUNED.has(String(name || '').toLowerCase()) || !!arcanaItem(name)?.attune;
export { isArtifact };

/** plus: attack and damage, or Armor Class; hit: extra dice on every hit; ac: worn, not carried. */
const EFFECTS = {
  'sun blade': { plus: 2 }, 'dragon slayer': { plus: 1 }, 'giant slayer': { plus: 1 }, 'mace of smiting': { plus: 1 }, 'dagger of venom': { plus: 1 }, 'scimitar of speed': { plus: 2 }, 'nine lives stealer': { plus: 2 }, 'vorpal sword': { plus: 3 }, 'holy avenger': { plus: 3 },
  defender: { plus: 3 }, 'luck blade': { plus: 1 }, 'berserker axe': { plus: 1 }, 'sword of vengeance': { plus: 1 }, 'elven chain': { plus: 1 }, 'flame tongue': { hit: { dice: '2d6', type: 'fire' } }, 'frost brand': { hit: { dice: '1d6', type: 'cold' } }, 'vicious weapon': { hit: { dice: '2d6', type: 'weapon' } },
};
export const effectOf = (name) => { const e = EFFECTS[String(name || '').toLowerCase()] || arcanaItem(name); const plus = e?.plus ?? plusOf(name); return { plus, hit: e?.hit || null }; };

/**
 * The curses that may be dealt as treasure: the five whose text the engine carries out.
 * `on`: when it bites. The nine other cursed things in the catalogue stay in it, undealt: some kill
 * outright, some have nothing for the engine to do, and some (Berserker Axe, Sword of Vengeance, Cloak of
 * Poisonousness) would be half told and half played.
 */
export const CURSES = {
  'Potion of Poison': { on: 'drink', save: ['Constitution', 13], damage: '3d6', type: 'poison', condition: 'poisoned' },
  'Bag of Devouring': { on: 'store', eats: true },
  'Armor of Vulnerability': { on: 'attune', keeps: true, vulnerable: true },
  'Ring of Clumsiness': { on: 'attune', keeps: true, clumsy: true },
  // Arcana Unleashed (2026): it passes for itself, a good staff; what it costs shows when it is attuned to.
  'Staff of the Lost': { on: 'attune', keeps: true, lost: true },
};

const USED_UP = /potion|elixir|oil of|philter|scroll|ammunition|arrow|bead|dust|perfume|candle|lucky foot|fertilizer/i;
/** May be found more than once in the world: what is used up, plain +N arms, and the Bag of Holding each hero is meant to meet (LQ7). */
export const isGeneric = (item) => USED_UP.test(item.name) || item.category === 'potion' || item.category === 'scroll' || plusOf(item.name) > 0 && /^\+\d|\(any\)/.test(item.name) || item.name === 'Bag of Holding';
export const isMagicName = (name) => !!lookupItemByName(name)?.magic || isArtifact(name) || (plusOf(name) > 0 && !!baseOf(name));
export const magicCatalogue = () => catalogueItems().filter((i) => i.magic);

/**
 * Where treasure lies before anybody looks (LQ1, LQ2, LQ7, LQ15, LQ20; section A3).
 *
 * A chapter's treasure is dealt once, when it is built or first walked into: what its worst
 * danger keeps, a chest or two, a hoard about once per tier of play, a few small rewards held
 * back for whoever skipped the room they were meant for, and one clue that leads to something real.
 * The DM is told that a chest stands there. What is in it, nobody is told until it is opened.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick, roll } from '../utils/rng.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { monsterByKey } from './campaignBuilder/catalogs.js';
import { lookupItemByName } from '../data/merchantLootTables.js';
import { baseOf, isArmorBase } from '../data/lootLooks.js';
import { ARTIFACT_PLACES, artifactFor, artifactNamed, artifactRow } from '../data/arcanaItems.js';
import { addItem, addSource, chance, claimUnique, COIN_CP, companionsOf, dealMagic, lootRow, norm, packOf, rollSpec, sceneOf } from './lootLedgerService.js';
import { BAG, LOCKED, NO_POCKETS, PLANNED, TIERS, tierOf, TRAPPED } from '../data/lootRules.js';

const SITES = new Set(['dungeon', 'ruins', 'cave', 'fortress']);
/** Lines of a place that say what is lying about in it. They are for the record, never for the prompt: a DM who reads them gives them away. */
const TREASURE_LINE = /^To be found:|\bworth about \d+ gold|\bspellbook holding\b|\bPotions? of\b/i;
export const isTreasureLine = (text) => TREASURE_LINE.test(String(text || ''));

const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
/** "Two Potions of Healing, a Potion of Invisibility" as things: [{ name, count, gold, holds }]. */
export function thingsIn(line) {
  const text = String(line).replace(/^To be found:\s*/i, '').replace(/\.$/, '');
  const gold = Number(/worth about (\d+) gold/i.exec(text)?.[1]) || null;
  const book = /spellbook/i.exec(text);
  if (book) return [{ name: 'Spellbook', count: 1, gold: 50, holds: (/holding ([^)]+)/i.exec(text)?.[1] || '').replace(/\band\b/g, ',').split(',').map((s) => s.trim()).filter(Boolean) }];
  if (gold) return [{ name: text.replace(/\s*\(?worth about.*$/i, '').replace(/^\d+ x /i, '').trim(), count: 1, gold }];
  return text.split(/,\s*|\s+and\s+/).filter(Boolean).map((part) => {
    const m = /^(?:(\d+) x |(a|an|one|two|three|four|five|six)\s+)?(.+)$/i.exec(part.trim());
    // "2 x two Potions of Healing": the outline counted them already.
    const name = m[3].replace(/^(?:a|an|one|two|three|four|five|six)\s+/i, '').replace(/^Potions of/i, 'Potion of').trim();
    return { name, count: Number(m[1]) || COUNT[norm(m[2])] || 1, gold: null };
  });
}

const within = ([lo, hi]) => (lo === hi ? lo : lo + (roll(Math.round((hi - lo) / 5) + 1, 1, { reason: 'what it is worth' }).total - 1) * 5);
const GEMS = { 1: ['Agate', 'Turquoise', 'Lapis Lazuli', 'Moonstone', 'Onyx'], 2: ['Moonstone', 'Quartz', 'Jade', 'Pearl', 'Garnet', 'Amber'], 3: ['Topaz', 'Star Ruby', 'Sapphire', 'Black Opal'], 4: ['Star Sapphire', 'Black Opal', 'Jacinth', 'Flawless Diamond'] };
const ART = { 1: ['Silver Ewer', 'Carved Bone Statuette', 'Small Gold Bracelet', 'Cloth-of-Gold Vestments'], 2: ['Gold Ring Set with Bloodstones', 'Carved Ivory Statuette', 'Silver Necklace with a Gemstone Pendant', 'Tapestry of a Forgotten Battle'], 3: ['Silver Chalice Set with Moonstones', 'Harp of Exotic Wood', 'Gold Dragon Comb with Red Eyes', 'Ceremonial Sword with a Jewelled Pommel'], 4: ['Embroidered Mantle Set with Moonstones', 'Jewelled Gold Crown', 'Gold Music Box', 'Painted Gold War Mask'] };
/** Coin, gems, art and magic of one planned find, by its kind and tier. */
async function fill(kind, base, { tier, level, magicFits = null }) {
  const plan = PLANNED[kind];
  const [d1, c1, d2, c2] = plan.coin[tier];
  const coins = { [c1]: rollSpec(d1, 'coin in a planned find') };
  coins[c2] = (coins[c2] || 0) + rollSpec(d2, 'coin in a planned find');
  await addItem({ ...base, kind: 'coin', item: { name: Object.entries(coins).map(([c, n]) => `${n} ${c}`).join(', '), value_cp: Object.entries(coins).reduce((n, [c, k]) => n + k * COIN_CP[c], 0) }, data: { coins } });
  if (chance(plan.gems, 'are there gems')) {
    const name = pick(GEMS[tier], 'which gem');
    const book = lookupItemByName(name); const [lo, hi] = TIERS[tier].gems;
    await addItem({ ...base, kind: 'gem', item: { name, value_cp: Math.min(hi, Math.max(lo, book?.price_gp || lo)) * 100 }, quantity: 1 + (kind === 'hoard' ? roll(6, 1, { reason: 'how many gems' }).total : 0) });
  }
  if (chance(plan.art, 'is there art')) await addItem({ ...base, kind: 'art', item: { name: pick(ART[tier], 'which art object'), value_cp: within(TIERS[tier].art) * 100 } });
  for (let i = 0; i < Math.floor(plan.magic) + (chance(plan.magic % 1, 'is there magic') ? 1 : 0); i++) {
    const item = await dealMagic({ tier, level, campaignId: base.campaignId, ...(i === 0 && magicFits ? { fits: magicFits } : {}), how: kind });
    if (item) await addItem({ ...base, kind: 'magic', item });
  }
}

const HAS_HANDS = /humanoid|giant|fiend|celestial|undead|fey/i;
/** What a creature with hands would have and use in the fight: a weapon or a potion (LQ1). */
const usedInFight = (i) => i.category === 'potion' ? /healing/i.test(i.name) : i.category === 'weapon' && !!baseOf(i.name) && !isArmorBase(baseOf(i.name)) || /\+\d weapon/i.test(i.name);
const CHESTS = ['an iron-bound chest', 'a wooden strongbox', 'a dusty coffer', 'a locked cabinet', 'a stone niche behind a loose slab'];

/** A clue that leads somewhere true (LQ20): a place, a person or a debt already on record. */
async function plantHook(base, chapter, place) {
  const elsewhere = (await dbAll('SELECT * FROM chapter_places WHERE chapter_id = ? AND id != ? AND entered = 0 ORDER BY id', [chapter.id, place.id]));
  const people = await dbAll('SELECT * FROM chapter_people WHERE chapter_id = ? AND fled = 0 ORDER BY id', [chapter.id]);
  const to = elsewhere.length && (!people.length || chance(0.5, 'place or person')) ? { kind: 'place', row: pick(elsewhere, 'where the clue leads') } : people.length ? { kind: chance(0.3, 'a debt') ? 'debt' : 'person', row: pick(people, 'whom the clue names') } : null;
  if (!to) return null;
  const owed = `${5 * roll(6, 1, { reason: 'what is owed' }).total} gold`;
  const says = {
    place: [['Hand-Drawn Map', `a rough map with ${to.row.name} marked on it, and a cross beside the mark`], ['Coded Letter', `a letter in a simple code that speaks of ${to.row.name} as the place to leave a parcel`]],
    person: [['Signet Ring', `a signet ring wrapped in a scrap of paper with the name ${to.row.name} on it`], ['Folded Letter', `an unsent letter addressed to ${to.row.name}, asking to meet and not saying why`]],
    debt: [['Signed IOU', `a signed note promising ${owed} to ${to.row.name}, never paid`]],
  }[to.kind];
  const [form, text] = pick(says, 'the shape of the clue');
  const id = await addItem({ ...base, kind: 'hook', item: { name: form, value_cp: 0 }, data: { says: text } });
  await dbRun('INSERT INTO loot_hooks (campaign_id, loot_item_id, form, says, points_kind, points_id, points_name) VALUES (?, ?, ?, ?, ?, ?, ?)', [base.campaignId, id, form, text, to.kind, to.kind === 'place' ? to.row.id : to.row.npc_id, to.row.name]);
  return id;
}

/** Deal the current chapter's treasure, once. Safe to call at any time. */
export async function planLoot(characterId, { artifacts = ARTIFACT_PLACES } = {}) {
  const scene = await sceneOf(characterId);
  if (!scene?.chapter || Number(scene.chapter.loot_planned)) return false;
  const { chapter, campaignId, level, day, year } = scene;
  const claim = await dbRun('UPDATE campaign_chapters SET loot_planned = 1 WHERE id = ? AND loot_planned = 0', [chapter.id]);
  if (!Number(claim.changes)) return false;
  const tier = tierOf(Math.max(level, Number(chapter.level_min) || 1));
  const at = { campaignId, characterId };
  const places = await dbAll('SELECT * FROM chapter_places WHERE chapter_id = ? ORDER BY id', [chapter.id]);
  const main = await dbGet("SELECT place_id FROM chapter_quests WHERE chapter_id = ? AND kind = 'main' ORDER BY id LIMIT 1", [chapter.id]);
  let hooked = false;
  for (const p of places) {
    // An artifact lies where it was put, for a party that is ready for it, and is there once in all the world.
    const put = artifactFor({ place: p.name, year, level }, artifacts);
    if (put && await claimUnique(put.item, campaignId, `lying in ${p.name}`)) {
      const sourceId = await addSource({ ...at, place: p, kind: 'room', name: `what was laid up in ${p.name}`, planned: true, tier, day });
      await addItem({ ...at, sourceId, kind: 'magic', item: artifactRow(put.item) });
    }
    const dangers = safeParse(p.dangers_json, []).map((d) => ({ ...d, block: monsterByKey(d.monster) })).filter((d) => d.block);
    const written = safeParse(p.features_json, []).filter(isTreasureLine).flatMap(thingsIn).filter((t) => !artifactNamed(t.name));
    if (written.length) {
      // The adventure says what lies here: that, and no chest of ours beside it.
      const sourceId = await addSource({ ...at, place: p, kind: 'room', name: `what lies in ${p.name}`, planned: true, tier, day });
      for (const t of written) {
        const known = lookupItemByName(t.name);
        await addItem({ ...at, sourceId, kind: known?.magic || /^Potion of/i.test(t.name) ? 'magic' : t.gold && !known ? 'art' : 'gear', item: known ? { ...known, name: known.name } : { name: t.name, rarity: /^Potion of/i.test(t.name) ? 'uncommon' : undefined, value_cp: (t.gold || (/^Potion of/i.test(t.name) ? 200 : 0)) * 100 }, quantity: t.count, data: t.holds?.length ? { holds: t.holds } : {} });
      }
      continue;
    }
    if (!dangers.length || !(SITES.has(p.type) || Number(main?.place_id) === Number(p.id))) continue;
    const worst = dangers.reduce((a, b) => ((b.block.xp || 0) > (a.block.xp || 0) ? b : a));
    const quest = Number(main?.place_id) === Number(p.id);
    const called = safeParse(p.aliases_json, {})?.[worst.monster] || worst.monster;
    if (quest) {
      const hands = HAS_HANDS.test(worst.block.type || '') && !NO_POCKETS.test(worst.block.type || '');
      const sourceId = await addSource({ ...at, place: p, kind: hands ? 'boss' : 'lair', name: hands ? `the ${called}` : `the lair of the ${called}`, carrier: hands ? worst.monster : null, planned: true, tier, day });
      await fill('boss', { ...at, sourceId }, { tier, level, magicFits: hands ? usedInFight : null });
      hooked = !!(await plantHook({ ...at, sourceId }, chapter, p));
      if (await hoardDue(characterId, tier, chapter)) {
        const hoard = await addSource({ ...at, place: p, kind: 'hoard', name: 'a great heap of treasure', planned: true, tier, day });
        await fill('hoard', { ...at, sourceId: hoard }, { tier, level });
      }
    } else if (chance(0.6, 'does the place hold a chest')) {
      const trap = chance(TRAPPED, 'is the chest trapped') ? { dc: { 1: 13, 2: 14, 3: 16, 4: 18 }[tier], dice: { 1: '1d10', 2: '2d10', 3: '4d10', 4: '6d10' }[tier], type: pick(['poison', 'piercing', 'fire'], 'the trap') } : null;
      const sourceId = await addSource({ ...at, place: p, kind: 'container', name: pick(CHESTS, 'what holds it'), planned: true, tier, detail: { ...(chance(LOCKED, 'is it locked') ? { locked: true } : {}), ...(trap ? { trap } : {}) }, day });
      await fill('chest', { ...at, sourceId }, { tier, level });
      if (!hooked) hooked = !!(await plantHook({ ...at, sourceId }, chapter, p));
    }
  }
  const { claimRewards } = await import('./lootPartyService.js');
  await claimRewards(chapter, level);
  await holdBack(scene, places.filter((p) => safeParse(p.dangers_json, []).length || SITES.has(p.type)), tier);
  return true;
}

/**
 * A room of a generated dungeon the party is in: what was rolled for it becomes a find like any
 * other, once. Its magic slot is filled now, by what kind of thing it was to be.
 */
export async function roomSource(sessionId, characterId) {
  const link = sessionId && await dbGet('SELECT * FROM encounter_scene_rooms WHERE session_id = ? ORDER BY encounter_seq DESC LIMIT 1', [sessionId]);
  const room = link && await dbGet('SELECT treasure_json FROM scene_rooms WHERE scene_id = ? AND room_key = ?', [link.scene_id, link.room_key]);
  const t = safeParse(room?.treasure_json, null);
  if (!t) return null;
  const carrier = `room:${link.scene_id}:${link.room_key}`;
  const had = await dbGet('SELECT * FROM loot_sources WHERE carrier = ?', [carrier]);
  if (had) return had;
  const scene = await sceneOf(characterId);
  const at = { campaignId: scene.campaignId, characterId };
  const tier = tierOf(scene.level);
  const sourceId = await addSource({ ...at, place: scene.place || { name: scene.placeName, id: null }, kind: 'room', name: 'what lies in this room', carrier, planned: true, tier, day: scene.day });
  const coins = Object.fromEntries(Object.entries(t.coins || {}).filter(([, n]) => n > 0));
  if (Object.keys(coins).length) await addItem({ ...at, sourceId, kind: 'coin', item: { name: Object.entries(coins).map(([c, n]) => `${n} ${c}`).join(', '), value_cp: Object.entries(coins).reduce((n, [c, k]) => n + k * COIN_CP[c], 0) }, data: { coins } });
  for (const v of t.valuables || []) await addItem({ ...at, sourceId, kind: 'art', item: { name: v.name, value_cp: Math.round((v.valueGp || 0) * 100) } });
  for (const g of t.gear || []) await addItem({ ...at, sourceId, kind: 'gear', item: { name: g.name, value_cp: Math.round((g.valueGp || 0) * 100) } });
  for (const s of t.magicSlots || []) {
    const fits = { weapon: (i) => { const b = baseOf(i.name); return i.category === 'weapon' || (b && !isArmorBase(b) && b !== 'Shield'); }, armor: (i) => i.category === 'armor' || isArmorBase(baseOf(i.name)), potion: (i) => i.category === 'potion', scroll: (i) => i.category === 'scroll' }[s.type];
    const item = (fits && await dealMagic({ tier, level: scene.level, campaignId: scene.campaignId, fits })) || await dealMagic({ tier, level: scene.level, campaignId: scene.campaignId });
    if (item) await addItem({ ...at, sourceId, kind: 'magic', item });
  }
  return dbGet('SELECT * FROM loot_sources WHERE id = ?', [sourceId]);
}

/** About one hoard in each tier of play: in its later half, and only the first time. */
async function hoardDue(characterId, tier, chapter) {
  const [lo, hi] = TIERS[tier].levels;
  if (Number(chapter.level_max) < Math.ceil((lo + hi) / 2)) return false;
  return !(await dbGet("SELECT 1 AS ok FROM loot_sources WHERE character_id = ? AND kind = 'hoard' AND tier = ?", [characterId, tier]));
}

/** Two or three small rewards behind the scenes (house rule LQ2), and at level 3 or 4 a bag of holding among them (LQ7). */
async function holdBack(scene, places, tier) {
  if (!FEATURE_FLAGS.HOMEBREW_FLOATING_LOOT) return;
  const { campaignId, level, pc } = scene;
  const base = { campaignId, characterId: pc.id };
  const loose = await dbAll("SELECT * FROM loot_items WHERE character_id = ? AND state = 'floating'", [pc.id]);
  const meantFor = () => (places.length ? pick(places, 'the room it was meant for').id : null);
  for (let n = loose.length; n < 2 + (chance(0.5, 'a third small reward') ? 1 : 0); n++) {
    const item = await dealMagic({ tier, level, campaignId, rarity: chance(0.7, 'how rare') ? 'common' : 'uncommon', cursed: false, how: 'small reward' });
    if (item) await addItem({ ...base, kind: 'magic', item, state: 'floating', data: { meant: meantFor() } });
  }
  const top = Math.max(level, Number(scene.chapter.level_max) || level);
  if (top >= BAG.levels[0] && !loose.some((l) => l.name === BAG.name) && !(await packOf(pc.id)).some((i) => i.name === BAG.name) && !(await dbGet('SELECT 1 AS ok FROM loot_items WHERE character_id = ? AND name = ?', [pc.id, BAG.name]))) {
    await addItem({ ...base, kind: 'magic', item: lookupItemByName(BAG.name), state: 'floating', data: { from: BAG.levels[0] } });
  }
}

/**
 * The one small reward that turns up here, or null: one whose room was gone past, and
 * never more than the find it joins could hold. The caller has already asked whether this
 * is a place such a thing could be.
 */
export async function surfaceFloating(scene, sourceId) {
  const rows = await dbAll("SELECT * FROM loot_items WHERE character_id = ? AND state = 'floating' ORDER BY id", [scene.pc.id]);
  for (const r of rows) {
    const d = safeParse(r.data_json, {});
    if (d.from && scene.level < d.from) continue;
    if (d.meant && Number(d.meant) !== Number(scene.place?.id)) {
      const room = await dbGet('SELECT p.entered, c.status FROM chapter_places p JOIN campaign_chapters c ON c.id = p.chapter_id WHERE p.id = ?', [d.meant]);
      if (room && !Number(room.entered) && room.status !== 'advanced') continue;
    }
    const moved = await dbRun("UPDATE loot_items SET state = 'placed', source_id = ? WHERE id = ? AND state = 'floating'", [sourceId, r.id]);
    if (Number(moved.changes)) return lootRow(r.id);
  }
  return null;
}

/**
 * The fight begins: whoever the treasure was dealt to has it on them and uses it. The planned
 * weapon adds its bonus to their blows; a healing draught waits for when they need it.
 */
export async function armEnemies(sessionId, seq, characterId) {
  const scene = await sceneOf(characterId);
  if (!scene?.place) return [];
  await planLoot(characterId);
  const source = await dbGet("SELECT * FROM loot_sources WHERE character_id = ? AND place_id = ? AND kind = 'boss' AND state = 'unsearched' AND carrier NOT LIKE 'enemy:%' LIMIT 1", [characterId, scene.place.id]);
  if (!source) return [];
  const aliases = safeParse(scene.place.aliases_json, {}) || {};
  const called = [source.carrier, aliases[source.carrier]].filter(Boolean).map(norm);
  const foes = await dbAll("SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active' ORDER BY max_hp DESC, id", [sessionId, seq]);
  const foe = foes.find((e) => called.includes(norm(e.name).replace(/\s+\d+$/, '')) || called.includes(norm(safeParse(e.stats_json, {})?.name)));
  if (!foe) return [];
  const items = await dbAll("SELECT * FROM loot_items WHERE source_id = ? AND kind = 'magic' AND state = 'placed'", [source.id]);
  const gear = [];
  for (const it of items) {
    const base = baseOf(it.name);
    const plus = Number(/\+([1-3])/.exec(it.name)?.[1]) || 0;
    if (base && plus && (isArmorBase(base) || base === 'Shield')) {
      // A better shield or suit is on them, and turns blows for them.
      gear.push({ id: it.id, use: 'worn', look: it.look, base, plus });
      await dbRun('UPDATE combat_enemies SET armor_class = armor_class + ? WHERE id = ?', [plus, foe.id]);
    } else if (base && !isArmorBase(base) && base !== 'Shield') {
      gear.push({ id: it.id, use: 'weapon', look: it.look, base, plus });
    } else if (/potion of .*healing/i.test(it.name)) gear.push({ id: it.id, use: 'potion', look: it.look });
  }
  await dbRun('UPDATE loot_sources SET carrier = ? WHERE id = ?', [`enemy:${foe.id}`, source.id]);
  if (gear.length) await dbRun('UPDATE combat_enemies SET gear_json = ? WHERE id = ?', [JSON.stringify(gear), foe.id]);
  return gear.map((g) => ({ enemy: foe.name, ...g }));
}
/** Steel that was blessed in the making glows near the undead and fiends (LQ12): who carries it, for the DM. */
export async function glowing(sessionId, seq, characterId) {
  const foes = await dbAll("SELECT stats_json FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active'", [sessionId, seq]);
  if (!foes.some((e) => /undead|fiend/i.test(safeParse(e.stats_json, {})?.type || ''))) return [];
  const { gearOf } = await import('./durabilityService.js');
  return [...new Set((await gearOf(characterId)).filter((i) => i.identified !== false && i.perks?.includes('temple')).map((i) => i.name))];
}
/** What the weapon in its hand adds to a blow. */
export const gearPlus = (enemy) => Number(safeParse(enemy?.gear_json, [])?.find((g) => g.use === 'weapon')?.plus) || 0;
/** At half its hit points or less, whoever holds a healing draught drinks it. What is drunk is not there to be found. */
export async function drinkIfHurt(enemyId) {
  const e = await dbGet("SELECT * FROM combat_enemies WHERE id = ? AND status = 'active'", [enemyId]);
  const gear = safeParse(e?.gear_json, []);
  const p = gear.find((g) => g.use === 'potion');
  if (!p || e.current_hp > e.max_hp / 2) return null;
  const row = await lootRow(p.id);
  if (!row || row.state !== 'placed') return null;
  const dice = /supreme/i.test(row.name) ? [10, 4, 20] : /superior/i.test(row.name) ? [8, 4, 8] : /greater/i.test(row.name) ? [4, 4, 4] : [2, 4, 2];
  const healed = Math.min(e.max_hp - e.current_hp, roll(dice[1], dice[0], { reason: `${e.name} drinks a potion` }).total + dice[2]);
  await dbRun('UPDATE combat_enemies SET current_hp = current_hp + ?, gear_json = ? WHERE id = ?', [healed, JSON.stringify(gear.filter((g) => g !== p)), enemyId]);
  if (row.quantity > 1) await dbRun('UPDATE loot_items SET quantity = quantity - 1 WHERE id = ?', [row.id]);
  else await dbRun("UPDATE loot_items SET state = 'used' WHERE id = ?", [row.id]);
  return { enemy: e.name, healed, line: `${e.name} drains a small flask and stands straighter.` };
}

/** A clue found leads on: resolved when the party gets where it points. */
export async function hookNews(characterId) {
  const scene = await sceneOf(characterId);
  if (!scene?.campaignId) return [];
  const open = await dbAll("SELECT * FROM loot_hooks WHERE campaign_id = ? AND state != 'planted' ORDER BY id", [scene.campaignId]);
  const out = [];
  for (const h of open) {
    const here = h.points_kind === 'place' ? Number(scene.place?.id) === Number(h.points_id)
      : !!(await dbGet('SELECT 1 AS ok FROM chapter_people WHERE npc_id = ? AND place_id = ?', [h.points_id, scene.place?.id ?? -1]));
    // They are where it leads: it has done its work, and is not spoken of again once they go on.
    if (here && h.state === 'found') await dbRun("UPDATE loot_hooks SET state = 'resolved' WHERE id = ?", [h.id]);
    if (here || h.state === 'found') out.push({ ...h, here });
  }
  return out;
}
export { companionsOf };
export default { planLoot, surfaceFloating, armEnemies, drinkIfHurt, hookNews, thingsIn, isTreasureLine };

/**
 * The shops a place really has (docs/pm/engine-gaps, 2026-12-22). Row-built campaigns.
 *
 * Whether a place has a shop was rolled when the place went on record (rollOffers). Which
 * shops, and what is on their shelves, is rolled here the first time the DM is told of the
 * place, so the DM knows both before it speaks. The DM names who keeps a shop; it never
 * opens one, and never fills a shelf.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { generateInventory, lookupItemByName, PROSPERITY_CONFIG, rebased } from '../data/merchantLootTables.js';
import { basicsFor, coinWords, HERBALIST_SELLS, highestSpell, itemCp, maxItemCp, PROSPERITY_BY_SIZE, rollShops, stockLimits } from './campaignBuilder/serviceRules.js';
import { rankOf } from './campaignBuilder/worldRules.js';
import { placeNow } from './worldAdditionService.js';

/** Stock from before economy-basis is read at today's prices, without what a place this size never had. */
const shelf = (row) => safeParse(row.inventory, []).filter((i) => i.basis || row.place_location_id == null || itemCp(rebased(i)) <= maxItemCp(row.place_size)).map(rebased);
const parsed = (row) => row && { ...row, id: Number(row.id), inventory: shelf(row) };
const TYPE_WORDS = { general: 'general shop', blacksmith: 'smithy', alchemist: "alchemist's shop", magic: 'magic shop', jeweler: "jeweler's shop", tanner: "tanner's shop", tailor: "tailor's shop" };
/** One that keeps no shelf in a place this small is still a trade there. */
const TRADE_WORDS = { alchemist: 'apothecary', blacksmith: 'smith' };
const typeWords = (type) => TYPE_WORDS[type] || `${type} shop`;

/** The shelves with the size's basic stock on them, at the book's price. */
export function withBasics(inventory, size) {
  const basics = Object.entries(basicsFor(size)).map(([name, quantity]) => {
    const { price_gp = 0, price_sp = 0, price_cp = 0, category = 'adventuring_gear', description = '', rarity = 'common', basis, source } = lookupItemByName(name) || {};
    return { name, price_gp, price_sp, price_cp, category, description, quantity, rarity, basis, source };
  });
  const isBasic = (i) => basics.some((b) => b.name.toLowerCase() === String(i.name).toLowerCase());
  return [...basics, ...inventory.filter((i) => !isBasic(i))];
}

/** False when a place this size has nothing such a shop could sell. */
async function openShop(campaignId, holder, type, level, sole = false) {
  const size = rankOf(holder);
  const prosperity = PROSPERITY_BY_SIZE[size] || 'modest';
  const rolled = generateInventory(type, prosperity, level, stockLimits(size, type));
  if (type !== 'general' && !rolled.length) return false;
  // loot-systems-review LQ10, LQ21: potions, scrolls and magic by the size of the place, and a named thing only once in the world.
  const { magicShelf } = await import('./lootTradeService.js');
  const stock = await magicShelf(rolled, { type, size, campaignId, sole });
  await dbRun(`INSERT INTO merchant_inventories (campaign_id, merchant_name, merchant_type, location, prosperity, inventory, gold_gp, last_restocked, place_location_id, place_size, keeper_named)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
  [campaignId, `The ${typeWords(type)} in ${holder.name}`, type, holder.name, prosperity, JSON.stringify(type === 'general' ? withBasics(stock, size) : stock), PROSPERITY_CONFIG[prosperity].goldPurse, new Date().toISOString(), holder.location_id, size]);
  return true;
}

const shopRows = async (campaignId, holder) => (await dbAll('SELECT * FROM merchant_inventories WHERE campaign_id = ? AND place_location_id = ? ORDER BY id', [campaignId, holder.location_id])).map(parsed);

/** The shops of a place, rolled the first time and kept. [] where the engine rolled none. */
export async function shopsAt(campaignId, holder, level = 1) {
  if (!holder?.offers?.shop) return [];
  const rows = await shopRows(campaignId, holder);
  if (rows.length) return rows;
  const { types, trades } = rollShops(rankOf(holder));
  for (const type of types) if (!(await openShop(campaignId, holder, type, level, !types.includes('alchemist')))) trades.push(TRADE_WORDS[type] || type);
  await dbRun("UPDATE merchant_inventories SET trades_json = ? WHERE campaign_id = ? AND place_location_id = ? AND merchant_type = 'general'", [JSON.stringify(trades), campaignId, holder.location_id]);
  return shopRows(campaignId, holder);
}

const shopName = (s) => (s.keeper_named ? `${s.merchant_name} (${typeWords(s.merchant_type)})` : `a ${typeWords(s.merchant_type)}, whose keeper nobody has named`);
/** One shelf in words. A cursed thing is told as it looks: what it is, only when the shop is opened. */
const stockWords = (s) => (s.inventory.length ? s.inventory.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''} ${coinWords(itemCp(i))}`).join('; ') : 'the shelves are empty');

/**
 * The shop a player means, where the party stands. Null: this campaign keeps no such record.
 * { shop, note? } or { refused: true, reason, line }.
 */
export async function shopFor(campaignId, { name, type }) {
  const at = await placeNow(campaignId);
  if (!at) return null;
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const kept = parsed(await dbGet('SELECT * FROM merchant_inventories WHERE campaign_id = ? AND LOWER(merchant_name) = LOWER(?)', [campaignId, String(name || '').trim()]));
  // Opened under the older rules, before shops were tied to a place: it stays open.
  if (kept && kept.place_location_id == null) return { shop: kept };
  const where = at.holder?.name || 'the road';
  const shops = at.holder ? await shopsAt(campaignId, at.holder, at.level) : [];
  if (!shops.length) return { refused: true, reason: `there is no shop at ${where}: the engine rolled none, and nobody there sells goods from a stall, cart or counter`, line: `There is no shop at ${where}.` };
  const byName = shops.find((s) => s.keeper_named && same(s.merchant_name, name));
  if (byName) return { shop: byName };
  if (kept) return { refused: true, reason: `${kept.merchant_name} keeps shop at ${kept.location}, and the party is at ${where}`, line: `${kept.merchant_name}'s shop is not here.` };
  if (!type) return { refused: true, reason: `${name} keeps no shop on record at ${where}. It has: ${shops.map(shopName).join(', ')}. The shop is opened first, with MERCHANT_SHOP`, line: null };
  const byType = shops.find((s) => s.merchant_type === type);
  if (!byType) return { refused: true, reason: `${where} has no ${typeWords(type)}. It has: ${shops.map(shopName).join(', ')}`, line: `There is no ${typeWords(type)} at ${where}.` };
  if (byType.keeper_named) return { shop: byType, note: `The ${typeWords(byType.merchant_type)} at ${where} is kept by ${byType.merchant_name}, nobody else.` };
  await dbRun('UPDATE merchant_inventories SET merchant_name = ?, keeper_named = 1 WHERE id = ? AND keeper_named = 0', [String(name).trim(), byType.id]);
  return { shop: { ...byType, merchant_name: String(name).trim(), keeper_named: 1 } };
}

const singular = (s) => String(s || '').trim().toLowerCase().replace(/^(?:an?|the|some) /, '').replace(/(?<=ch|sh|x)es$|(?<!s)s$/, '');
/**
 * Something on a shelf the player can reach: { shop, item }, or null. Where shops are rolled, any
 * of this place's, the named keeper's first; in an older campaign, the named merchant's.
 */
export async function onShelf(campaignId, seller, what) {
  const at = await placeNow(campaignId);
  const same = (s) => String(s.merchant_name).toLowerCase() === String(seller || '').trim().toLowerCase();
  const shops = at
    ? (at.holder ? await shopsAt(campaignId, at.holder, at.level) : []).sort((a, b) => same(b) - same(a))
    : (await dbAll('SELECT * FROM merchant_inventories WHERE campaign_id = ? AND LOWER(merchant_name) = LOWER(?)', [campaignId, String(seller || '').trim()])).map(parsed);
  for (const shop of shops) {
    const item = shop.inventory.find((i) => singular(i.name) === singular(what) && (i.quantity ?? 1) > 0);
    if (item) return { shop, item };
  }
  return null;
}

/** Off the shelf and into the pack, once it is paid for. */
export async function handOver(characterId, { shop, item }, count, paidCp) {
  const left = shop.inventory.map((i) => (i === item ? { ...i, quantity: (i.quantity ?? 1) - count } : i)).filter((i) => (i.quantity ?? 1) > 0);
  await dbRun('UPDATE merchant_inventories SET inventory = ?, gold_gp = COALESCE(gold_gp, 0) + ?, inventory_version = COALESCE(inventory_version, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [JSON.stringify(left), Math.floor(paidCp / 100), shop.id]);
  const { bring } = await import('./lootTradeService.js');
  const { sceneOf } = await import('./lootLedgerService.js');
  await bring(await sceneOf(characterId), item, count);
}

/** Does this shop, wherever it stands, have this? For somebody who sends the player on. */
export async function shopHas(campaignId, name, item) {
  if (!(await placeNow(campaignId))) return null;
  const shop = parsed(await dbGet('SELECT * FROM merchant_inventories WHERE campaign_id = ? AND LOWER(merchant_name) = LOWER(?)', [campaignId, String(name || '').trim()]));
  if (!shop) return { known: false };
  return { known: true, has: shop.inventory.some((i) => String(i.name).toLowerCase() === String(item || '').trim().toLowerCase() && (i.quantity ?? 1) > 0) };
}

/** Shops and stock for the chapter block: here in full, elsewhere what kinds there are. */
export async function shopLines(campaignId, shown) {
  const at = await placeNow(campaignId);
  if (!at) return [];
  const out = [];
  const here = at.holder ? await shopsAt(campaignId, at.holder, at.level) : [];
  if (at.holder) {
    out.push(here.length
      ? `SHOPS HERE, in ${at.holder.name} (the engine's record: these and no others, and this is all they have):`
      : `NO SHOP HERE: nobody at ${at.holder.name} sells goods, from a counter, a stall or a cart. If the player looks for one, they find none.`);
    for (const s of here) out.push(`- ${shopName(s)}. Stock: ${stockWords(s)}.`);
    const trades = safeParse(here.find((s) => s.merchant_type === 'general')?.trades_json, []);
    if (trades.length) out.push(`- Also at work there, with no shelf to open: ${trades.join(', ')}. Work asked of one of them is a SERVICE_BOUGHT.`);
    const spell = highestSpell(at.rank);
    const over = here.some((s) => s.inventory.some((i) => i.name === HERBALIST_SELLS && itemCp(i) > maxItemCp(at.rank)));
    out.push(`A PLACE THIS SIZE: nothing dearer than ${coinWords(maxItemCp(at.rank))} is for sale${over ? `, but for the ${HERBALIST_SELLS} on the shelf above` : ''}, and nobody casts a spell above level ${spell} for pay${spell < 9 ? `; for more, the party must go to ${spell < 5 ? 'a town or a city' : 'a city'}` : ''}.`);
  }
  for (const p of at.places) {
    if (p.inside || p.id === at.holder?.id || !shown.some((x) => Number(x.id) === p.id) || !p.offers?.shop) continue;
    const shops = await shopsAt(campaignId, p, at.level);
    out.push(`- Shops in ${p.name}: ${shops.map(shopName).join(', ')}. The general shop keeps ${Object.keys(basicsFor(rankOf(p))).join(', ')}; the rest of the stock is told on arrival.`);
  }
  return out;
}

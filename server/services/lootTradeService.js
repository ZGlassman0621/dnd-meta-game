/**
 * Who deals in magic, and on what terms (LQ6, LQ10, LQ11, LQ12, LQ21; loot-systems-review).
 *
 * The people who buy and sell magic are on record, each with a purse and a few things of their own.
 * [MAGIC_SALE] sells, barters or trades with them; [MAGIC_BUY] buys what they have; [MAGIC_ORDER] sets
 * a craftsman to make a thing or better one, and fetches it when its days are up. ITEM_AWAKEN is how a
 * thing grows by deeds. A dealer who cannot pay does not buy.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick, roll } from '../utils/rng.js';
import { registerHandler } from './markerPipeline.js';
import { calculateBuybackPrice, lookupItemByName } from '../data/merchantLootTables.js';
import { SPELL_CATALOG } from '../data/spellCatalog.js';
import { CURSES, isGeneric } from '../data/magicItemFacts.js';
import { plusOf } from '../data/lootLooks.js';
import { artifactNamed, isArtifact } from '../data/arcanaItems.js';
import { kindUnder, isMagicGear } from '../data/gearMarks.js';
import { BROKER_SHARE, craftOf, perkFor, PERKS, PLUS_RARITY, PURSES, RARITIES, RARITY_FROM, SALE, saleOffer, SHADY_AT, tierOf, upgradeCost, VESTIGE, worthCp } from '../data/lootRules.js';
import { addItem, blankScroll, calledBy, chance, claimUnique, dealMagic, itemNamed, lootRow, meant, moveCoin, norm, packOf, receiveCoin, removeFromPack, saveData, sceneOf, scrollOf, settleKind, takeRows, truthOf } from './lootLedgerService.js';
import { check, fighting, no, settles } from './lootRollService.js';
import { coinWords, HERBALIST_SELLS } from './campaignBuilder/serviceRules.js';

const ok = (o) => ({ type: 'loot', success: true, house: true, ...o });

// ── The dealers ────────────────────────────────────────────────────────────
const FIRST = ['Ysolde', 'Corvane', 'Tamrin', 'Oswick', 'Belisar', 'Merrit', 'Dovane', 'Quillan', 'Sabeth', 'Hadrec', 'Imra', 'Vessel'];
const LAST = ['Ambercourt', 'Thrane', 'Vell', 'Harrowgate', 'Sundermoor', 'Pike', 'Lanternrest', 'Oake', 'Morcant', 'Feld'];
/** Who they are, and what they deal in. */
export const DEALERS = {
  broker: { says: 'a retired archmage who keeps a curio shop', rarities: ['common', 'uncommon'], stock: ['common', 'common', 'uncommon', 'uncommon', 'rare'] },
  fence: { says: "a fence for the thieves' guild", rarities: ['common', 'uncommon'], stock: ['common', 'uncommon'] },
  collector: { says: 'a noble collector who travels with guards', rarities: ['common', 'uncommon', 'rare'], stock: ['common', 'uncommon', 'uncommon'] },
  planar: { says: 'a merchant from another plane', rarities: ['common', 'uncommon', 'rare', 'very_rare'], stock: ['uncommon', 'rare', 'rare', 'very_rare'] },
  temple: { says: 'the keeper of a temple treasury', rarities: ['common', 'uncommon', 'rare', 'very_rare'], stock: [] },
  faction: { says: 'an envoy who speaks for an academy and its patrons', rarities: ['rare', 'very_rare', 'legendary'], stock: [] },
};
/** PROPOSAL (section G7): the travelling collector is where the party is one week in three. */
const collectorHere = (scene) => Math.floor(scene.day / 7 + (scene.pc.id % 3)) % 3 === 0;
async function whereabouts(scene) {
  const { placeNow } = await import('./worldAdditionService.js');
  const at = await placeNow(scene.campaignId);
  return at ? { place: at.holder?.name || null, placeId: at.holder?.id ?? null, rank: at.rank, offers: at.offers, rolled: true } : { place: scene.placeName, placeId: null, rank: null, offers: {}, rolled: false };
}
/** Which kinds of dealer can be met where the party stands. An older campaign keeps no map of itself: the DM says who is there. */
function kindsAt(scene, at) {
  if (!at.rolled) return Object.keys(DEALERS);
  return [...(at.rank === 'city' ? ['broker', 'fence', 'faction', ...(tierOf(scene.level) >= 3 ? ['planar'] : [])] : []),
    ...(['city', 'town'].includes(at.rank) || at.offers.healer ? ['temple'] : []), ...(collectorHere(scene) ? ['collector'] : [])];
}
/** What is settled about a thing on a shelf, kept with it so that it is the same thing when it is handed over. */
const kindOf = (item) => ({ ...(item.spell ? { spell: item.spell } : {}), ...(item.bases && item.base ? { base: item.base } : {}) });
/** Something a dealer takes, as it goes on their shelf. */
const shelved = (l) => ({ name: l.entry.name, rarity: l.truth.rarity, value_cp: l.truth.value_cp, quantity: 1, ...kindOf({ ...l.truth.cat, base: l.truth.row?.data?.base, spell: l.truth.row?.data?.spell }) });
async function dealerOf(scene, at, kind) {
  // The one who travels is one person, wherever they are met.
  const roams = kind === 'collector' || kind === 'planar';
  const row = await dbGet(`SELECT * FROM magic_dealers WHERE campaign_id IS ? AND kind = ? ${roams ? '' : 'AND COALESCE(place, \'\') = COALESCE(?, \'\')'} ORDER BY id LIMIT 1`, roams ? [scene.campaignId, kind] : [scene.campaignId, kind, at.place]);
  if (row) return { ...row, stock: safeParse(row.stock_json, []) };
  const taken = new Set((await dbAll('SELECT name FROM magic_dealers WHERE campaign_id IS ?', [scene.campaignId])).map((r) => r.name));
  let name; do { name = `${pick(FIRST, 'a dealer')} ${pick(LAST, 'a dealer')}`; } while (taken.has(name) && taken.size < 100);
  const stock = [];
  for (const rarity of DEALERS[kind].stock) {
    const dealt = await dealMagic({ tier: tierOf(scene.level), level: 20, campaignId: scene.campaignId, rarity, fits: (i) => !stock.some((s) => s.name === i.name), how: `kept by ${name}` });
    // They know what they have: which spell a scroll holds is settled as it goes on the shelf, not as it is paid for.
    const item = dealt && settleKind(dealt);
    if (item) stock.push({ name: item.cursed ? item.appears_as : calledBy(item), ...(item.cursed ? { true_name: item.name } : {}), ...kindOf(item), rarity, value_cp: worthCp(item), quantity: 1 });
  }
  const r = await dbRun('INSERT INTO magic_dealers (campaign_id, kind, name, place, place_id, purse_cp, stock_json, met_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [scene.campaignId, kind, name, roams ? null : at.place, roams ? null : at.placeId, PURSES[kind] * 100, JSON.stringify(stock), scene.day]);
  return dbGet('SELECT * FROM magic_dealers WHERE id = ?', [Number(r.lastInsertRowid)]).then((d) => ({ ...d, stock }));
}
const setStock = (d) => dbRun('UPDATE magic_dealers SET stock_json = ? WHERE id = ?', [JSON.stringify(d.stock), d.id]);
const pays = async (d, cp) => Number((await dbRun('UPDATE magic_dealers SET purse_cp = purse_cp - ? WHERE id = ? AND purse_cp >= ?', [cp, d.id, cp])).changes) > 0;
const earns = (d, cp) => dbRun('UPDATE magic_dealers SET purse_cp = purse_cp + ? WHERE id = ?', [cp, d.id]);

/** For the live block: who deals in magic here, and what they have. [] in the wild. */
/** What they would give for what the party has to sell, so that nobody is told another price first. */
async function bids(characterId, d) {
  const out = [];
  for (const e of await packOf(characterId)) {
    if (e.identified === false || (e.owner && norm(e.owner) !== 'player') || !isMagicGear(e) && !e.loot_id) continue;
    const t = await truthOf(e);
    const cp = Math.floor(t.value_cp * BROKER_SHARE);
    if (t.magic && !t.row?.data?.curseKnown && DEALERS[d.kind].rarities.includes(t.rarity) && cp > 0) out.push(`${e.name}, ${cp <= Number(d.purse_cp) ? coinWords(cp) : 'more than they have to spend'}`);
  }
  return out.slice(0, 6);
}
/** What a made-to-order thing costs where the party stands. */
function makerLine(scene, at) {
  if (!['city', 'town', 'small town'].includes(at.rank)) return null;
  const can = RARITIES.filter((r) => scene.level >= RARITY_FROM[r] && r !== 'artifact' && craftOf(r) && (at.rank === 'city' || craftOf(r).gp <= 200));
  return `Magic made to order by a craftsman here, all of it paid in advance: ${can.map((r) => `${r.replace('_', ' ')}, ${craftOf(r).gp} gp and ${craftOf(r).days} days`).join('; ')} (potions and scrolls half). No other price, part payment or time is theirs to offer`;
}
export async function dealerLines(characterId) {
  const scene = await sceneOf(characterId);
  if (!scene?.campaignId) return [];
  const at = await whereabouts(scene);
  if (!at.rolled || at.rank === 'site') return [];
  const out = [];
  for (const kind of kindsAt(scene, at)) {
    const d = await dealerOf(scene, at, kind);
    const pays = PAYS_COIN.has(kind) ? await bids(characterId, d) : [];
    out.push(`${d.name}, ${DEALERS[kind].says}${pays.length ? `, who gives half of what a thing is worth and not a coin more: ${pays.join('; ')}` : ''}${d.stock.length ? `, and has: ${d.stock.map((s) => `${s.name}${s.base ? ` (${s.base})` : ''}, ${coinWords(s.value_cp)}`).join('; ')}` : ''}`);
  }
  const made = makerLine(scene, at);
  if (made) out.push(made);
  return out;
}
const PAYS_COIN = new Set(['broker', 'collector', 'planar', 'fence']);

// ── What a thing fetches ───────────────────────────────────────────────────
/** In copper, across an ordinary counter: gems and art whole, the rest half. What nobody has named is priced as the plain thing it looks like. */
export async function counterPrice(entry) {
  if (!entry) return 0;
  const row = await lootRow(entry.loot_id);
  if (row && ['gem', 'art'].includes(row.kind)) return row.value_cp;
  if (row?.kind === 'harvest') return Math.floor(row.value_cp / 2);
  if (row?.kind === 'hook') return 0;
  const name = isMagicGear(entry) ? entry.identified === false ? kindUnder(entry) : entry.name : entry.name;
  if (entry.identified !== false && isMagicGear(entry)) return Math.floor((await truthOf(entry)).value_cp / 2);
  const p = calculateBuybackPrice(name || '');
  return p.sell_price_gp * 100 + p.sell_price_sp * 10 + p.sell_price_cp;
}
/** The whole pack as the counter would price it, for the shop window. */
export async function counterList(characterId) {
  const out = [];
  for (const i of await packOf(characterId)) {
    if (i.owner && norm(i.owner) !== 'player') continue;
    const cp = await counterPrice(i);
    out.push({ name: i.name, sell_price_gp: Math.floor(cp / 100), sell_price_sp: Math.floor((cp % 100) / 10), sell_price_cp: cp % 10 });
  }
  return out;
}
const several = (s) => String(s || '').split(/\s*(?:\+(?!\d)|;|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean);
/** What they mean to part with, all of it there, known, theirs to sell: { list: [{ entry, truth }] } or { why }. */
async function offered(characterId, said) {
  const pack = await packOf(characterId);
  // Two things in one breath, unless the "and" is in the name of one.
  const parts = several(said);
  const left = [...pack];
  const each = parts.length > 1 && parts.every((s) => { const e = meant(left, s); if (e) left.splice(left.indexOf(e), 1); return !!e; });
  const list = [];
  for (const s of each || !meant(pack, said) ? parts : [said]) {
    const entry = meant(pack.filter((i) => !list.some((l) => l.entry === i)), s);
    if (!entry) return { why: `the party is not carrying ${s}` };
    if (entry.identified === false) return { why: `nobody will set a price on ${entry.name.toLowerCase()} until it is known what it is` };
    if (entry.owner && norm(entry.owner) !== 'player') return { why: `the ${entry.name} is ${entry.owner}'s, and theirs to sell or keep` };
    const truth = await truthOf(entry);
    if (isArtifact(truth.row?.name || entry.name)) return { why: `there is no price for the ${entry.name}: nobody deals in an artifact, and whoever hears of one tells others` };
    if (!truth.magic) return { why: `the ${entry.name} is not magic: an ordinary shop buys that` };
    if (truth.row?.data?.curseKnown) return { why: `everybody in the trade knows a cursed thing when they are told of one, and nobody wants the ${entry.name}` };
    list.push({ entry, truth, worth: truth.value_cp });
  }
  return list.length ? { list } : { why: 'nothing was named to sell' };
}
/** Coin for a thing: to whoever owns it, or the party's by their terms. */
async function paidTo(characterId, entries, cp) {
  if (entries.every((e) => norm(e.owner) === 'player')) { await moveCoin('characters', characterId, cp); return ', to the player'; }
  const s = await receiveCoin(characterId, cp);
  return s.held ? `, and it is the party's until it is agreed how to split it (${s.why})` : s.to.length > 1 ? `, shared as agreed: ${s.to.map((t) => `${coinWords(t.cp)} to ${t.name === 'player' ? 'the player' : t.name}`).join(', ')}` : ', to the player';
}
const TEMPLE_GOODS = /potion|scroll|elixir/i;
const WHICH_SPELL = 'a scroll holds one spell, and nobody has said which; once the spell is named it can be done, and nothing has changed hands yet';
const FAVORS = { deed: 'property', stronghold: 'property', house: 'property', land: 'property', influence: 'ally', favor: 'ally', favour: 'ally', title: 'title' };

registerHandler('MAGIC_SALE', async (parsed, context) => {
  if (!context?.characterId) return null;
  if (await fighting(context)) return no('a fight is running');
  const scene = await sceneOf(context.characterId);
  // "Close" with nobody's offer on the table is a plain sale to whoever they stand before.
  if (parsed.How === 'close') {
    if (await dbGet("SELECT 1 AS ok FROM magic_dealers WHERE campaign_id IS ? AND kind = 'buyer'", [scene.campaignId])) return closeSale(scene, context, parsed);
    parsed = { ...parsed, How: 'broker' };
  }
  const o = await offered(context.characterId, parsed.Item);
  if (o.why) return no(o.why);
  const at = await whereabouts(scene);
  const worth = o.list.reduce((n, l) => n + l.worth, 0);
  const names = o.list.map((l) => l.entry.name).join(' and ');
  const gone = async (state) => { for (const l of o.list) await removeFromPack(context.characterId, l.entry.name, 1, state); };
  if (parsed.How === 'spread_word') return spreadWord(scene, context, o.list[0], at);
  const kinds = kindsAt(scene, at);
  const want = parsed.How === 'broker' || parsed.How === 'barter' ? ['broker', 'collector', 'planar', 'fence'] : [parsed.How];
  const open = want.filter((k) => kinds.includes(k));
  const met = [];
  for (const k of at.rolled ? open : open.slice(0, 1)) met.push(await dealerOf(scene, at, k));
  const said = norm(parsed.To);
  const d = met.find((x) => said && norm(x.name).split(' ').some((w) => said.includes(w))) || met.find((x) => o.list.every((l) => DEALERS[x.kind].rarities.includes(l.truth.rarity))) || met[0];
  if (!d) return no(`nobody ${at.place ? `in ${at.place}` : 'here'} deals in magic ${parsed.How === 'temple' ? 'for a temple' : parsed.How === 'faction' ? 'on behalf of an academy or a great house' : 'things'}; ${at.rank === 'city' ? 'not this week' : 'a city is where such people are'}`);
  const dear = o.list.find((l) => !DEALERS[d.kind].rarities.includes(l.truth.rarity));
  if (dear) return no(`${d.name} does not deal in anything like the ${dear.entry.name}: it is ${RARITIES.indexOf(dear.truth.rarity) > RARITIES.indexOf(DEALERS[d.kind].rarities[0]) ? 'too rare a thing for what they can pay' : 'too small a thing for their time'}`);
  const credit = Math.floor(worth * BROKER_SHARE);

  if (parsed.How === 'broker') {
    if (!(await pays(d, credit))) return no(`${d.name} would want it, and has not ${coinWords(credit)} to give for it`);
    await gone('sold');
    d.stock.push(...o.list.map(shelved)); await setStock(d);
    const to = await paidTo(context.characterId, o.list.map((l) => l.entry), credit);
    return ok({ soldCp: credit, dealer: d.name, fact: `${d.name}, ${DEALERS[d.kind].says}, buys the ${names} for ${coinWords(credit)}, paid on the spot${to}. It is half what such a thing is worth, as such people pay.` });
  }
  if (parsed.How === 'barter') {
    const w = meant(d.stock, parsed.For);
    if (!w) return no(`${d.name} has no ${parsed.For || 'such thing'}. They have: ${d.stock.map((s) => `${s.name} (${s.rarity.replace('_', ' ')})`).join(', ') || 'nothing to swap'}`);
    const even = o.list.length >= 2 && o.list.every((l) => RARITIES.indexOf(l.truth.rarity) >= RARITIES.indexOf(w.rarity));
    const more = even ? 0 : Math.max(0, w.value_cp - credit);
    if (more && !(await moveCoin('characters', context.characterId, -more))) return no(`${d.name} would take the ${names} and ${coinWords(more)} besides for the ${w.name}, and the player does not have it`);
    await gone('sold');
    d.stock = [...d.stock.filter((s) => s !== w), ...o.list.map(shelved)];
    await setStock(d); if (more) await earns(d, more);
    const [got] = await bring(scene, w);
    return ok({ got: got.name, paidCp: more, dealer: d.name, fact: `${d.name} takes the ${names}${more ? ` and ${coinWords(more)}, paid already,` : ''} and gives the ${got.name} for ${o.list.length > 1 ? 'them' : 'it'}. It is in the pack.` });
  }
  if (parsed.How === 'temple') {
    if (/rais|resurrect|life|dead/i.test(parsed.For || '')) {
      await gone('sold');
      const f = `${d.name} takes the ${names} for the temple. The temple owes them a life: one raising of the dead, when they ask for it.`;
      await asset(scene, 'ally', `${at.place || 'The'} temple: one raising of the dead, owed for the ${names}`, credit);
      return ok({ dealer: d.name, fact: f });
    }
    const item = itemNamed(parsed.For);
    if (!item || !TEMPLE_GOODS.test(item.name)) return no('a temple gives potions, scrolls or the raising of the dead for such things, and nothing else');
    if (blankScroll(item)) return no(WHICH_SPELL);
    const each = worthCp(item);
    const n = Math.floor(credit / each);
    if (!n) return no(`the ${names} would not cover a ${item.name}`);
    if (n > 10) return no(`the ${names} ${o.list.length > 1 ? 'are' : 'is'} worth far more than any count of ${item.name} a temple could spare; something greater would be a fair trade for ${o.list.length > 1 ? 'them' : 'it'}, or the raising of the dead`);
    const count = n;
    await gone('sold');
    const id = await addItem({ campaignId: scene.campaignId, characterId: context.characterId, kind: 'magic', item, quantity: count, data: item.spell ? { spell: item.spell } : {} });
    await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]);
    const [got] = await takeRows(context.characterId, [id]);
    return ok({ got: got.name, count, dealer: d.name, fact: `The temple takes the ${names}, and gives ${count} × ${got.name} for ${o.list.length > 1 ? 'them' : 'it'}. In the pack already.` });
  }
  const kind = Object.entries(FAVORS).find(([w]) => norm(parsed.For).includes(w))?.[1];
  if (!kind) return no('an academy or a great house gives a favor, a deed, a stronghold, a title or its influence for such a thing: which of them, and it is written down');
  await gone('sold');
  await asset(scene, kind, `${parsed.For} from ${d.name}, for the ${names}`, credit);
  return ok({ dealer: d.name, fact: `${d.name} takes the ${names}. In return: ${parsed.For}. It is on record as theirs, and holds.` });
});
async function asset(scene, kind, name, value) {
  await dbRun('INSERT INTO estate_assets (campaign_id, character_id, kind, name, value_cp, since_day) VALUES (?, ?, ?, ?, ?, ?)', [scene.campaignId, scene.pc.id, kind, name, value, scene.day]);
}
/** A thing off a shelf or a dealer's table and into the pack, known for what it is sold as; whatever else it is goes on record. */
export async function bring(scene, shelfItem, count = 1) {
  const real = (shelfItem.spell && scrollOf(shelfItem.spell)) || lookupItemByName(shelfItem.true_name || shelfItem.name) || { name: shelfItem.name };
  const cursed = !!shelfItem.true_name;
  const id = await addItem({ campaignId: scene.campaignId, characterId: scene.pc.id, kind: real.magic || shelfItem.rarity && shelfItem.value_cp || plusOf(real.name) ? 'magic' : 'gear', quantity: count,
    item: { ...real, name: cursed || shelfItem.spell ? real.name : shelfItem.name, rarity: real.rarity || shelfItem.rarity, ...(cursed ? { cursed: true, appears_as: shelfItem.name } : {}), value_cp: shelfItem.value_cp || worthCp(real) }, data: { ...(shelfItem.story ? { story: shelfItem.story } : {}), ...(shelfItem.spell ? { spell: shelfItem.spell } : {}), ...(real.bases && shelfItem.base ? { base: shelfItem.base } : {}) } });
  await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]);
  return takeRows(scene.pc.id, [id]);
}

/** Xanathar's Guide, Selling a Magic Item, cut to the one roll it needs: five days, 25 gp, Persuasion. */
async function spreadWord(scene, context, { entry, worth }, at) {
  if (at.rolled && at.rank === 'site') return no('there is nobody out here to spread word among');
  if (!(await moveCoin('characters', context.characterId, -SALE.gp * 100))) return no(`it takes ${SALE.gp} gp to spread the word, and the player does not have it`);
  const { advanceTimeForSession } = await import('./restTimeService.js');
  await advanceTimeForSession({ sessionId: context.sessionId ?? null, characterId: context.characterId, hours: SALE.days * 24, reason: `finding a buyer for the ${entry.name}` });
  return check(context, { player: true, id: context.characterId, name: scene.pc.name }, { name: 'Persuasion', dc: SHADY_AT + 1, effect: { kind: 'sale', item: entry.name, worth }, why: `${SALE.days} days and ${SALE.gp} gp have gone into finding a buyer for the ${entry.name}` });
}
settles('sale', async ({ context, effect, total }) => {
  const scene = await sceneOf(context.characterId);
  const cp = Math.round(effect.worth * saleOffer(total));
  const shady = total <= SHADY_AT;
  const name = `${pick(FIRST, 'a buyer')} ${pick(LAST, 'a buyer')}`;
  await dbRun("DELETE FROM magic_dealers WHERE campaign_id IS ? AND kind = 'buyer'", [scene.campaignId]);
  await dbRun("INSERT INTO magic_dealers (campaign_id, kind, name, place, purse_cp, stock_json, met_day) VALUES (?, 'buyer', ?, ?, ?, ?, ?)", [scene.campaignId, name, scene.placeName, cp, JSON.stringify([{ offer: effect.item, cp, shady }]), scene.day]);
  if (shady && scene.campaignId) await asset(scene, 'enemy', `${name}, who came asking after the ${effect.item}`, 0);
  const f = `A buyer has come forward for the ${effect.item}: ${name}, who offers ${coinWords(cp)}. ${shady ? 'There is something wrong about this buyer: they ask where it was found and who else knows of it. ' : ''}Nothing is sold until the player says yes (MAGIC_SALE How="close").`;
  return { offerCp: cp, shady, fact: f, tell: { what: f, plain: `A buyer comes forward: ${name}, who offers ${coinWords(cp)} for the ${effect.item}.` } };
});
async function closeSale(scene, context, parsed) {
  const d = await dbGet("SELECT * FROM magic_dealers WHERE campaign_id IS ? AND kind = 'buyer' ORDER BY id DESC LIMIT 1", [scene.campaignId]);
  const offer = safeParse(d?.stock_json, [])[0];
  if (!offer) return no('nobody has made an offer');
  const o = await offered(context.characterId, offer.offer);
  if (o.why) return no(o.why);
  if (!Number((await dbRun('DELETE FROM magic_dealers WHERE id = ?', [d.id])).changes)) return no('that sale is done already');
  await removeFromPack(context.characterId, o.list[0].entry.name, 1, 'sold');
  const to = await paidTo(context.characterId, [o.list[0].entry], offer.cp);
  return ok({ soldCp: offer.cp, dealer: d.name, fact: `${d.name} pays ${coinWords(offer.cp)} for the ${offer.offer} and takes it away${to}.` });
}

registerHandler('MAGIC_BUY', async (parsed, context) => {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  const at = await whereabouts(scene);
  for (const kind of kindsAt(scene, at).filter((k) => DEALERS[k].stock.length)) {
    const d = await dealerOf(scene, at, kind);
    const it = meant(d.stock, parsed.Item);
    if (!it) continue;
    if (!(await moveCoin('characters', context.characterId, -it.value_cp))) return no(`${d.name} asks ${coinWords(it.value_cp)} for the ${it.name}, and the player does not have it`);
    d.stock = d.stock.filter((s) => s !== it); await setStock(d); await earns(d, it.value_cp);
    const [got] = await bring(scene, it);
    return ok({ got: got.name, paidCp: it.value_cp, dealer: d.name, fact: `${d.name} sells the ${got.name} for ${coinWords(it.value_cp)}, paid already. It is in the pack.` });
  }
  return no(`nobody here who deals in magic has a ${parsed.Item}; what a shop has on its shelves is bought at the shop`);
});

// ── Craftsmen (LQ11, LQ12) ─────────────────────────────────────────────────
const CONSUMABLE = /potion|elixir|scroll|oil of|philter/i;
/** An ingredient that has to be brought: taken from the pack, or the reason it cannot be. */
async function takeIngredient(characterId, said, need) {
  if (!said) return { why: `it cannot be made without something out of the ordinary to make it with: ${need}` };
  const it = meant(await packOf(characterId), said);
  if (!it) return { why: `the party has no ${said}` };
  const row = await lootRow(it.loot_id);
  if (row?.kind !== 'harvest' && !perkFor(it.name) && !/blood|scale|heart|ember|star-?metal|essence|water|shard|horn|gland|feather/i.test(it.name)) return { why: `${it.name} is nothing a craftsman could work into it: ${need}` };
  return { name: it.name, beast: row?.data?.beast || '' };
}
registerHandler('MAGIC_ORDER', async (parsed, context) => {
  if (!context?.characterId) return null;
  const scene = await sceneOf(context.characterId);
  const at = await whereabouts(scene);
  if (parsed.Do === 'collect') return collect(scene, context, parsed, at);
  if (at.rolled && at.rank === 'site') return no('no craftsman works out here');
  const maker = String(parsed.Maker || '').trim() || (parsed.Do === 'upgrade' ? 'the runesmith' : 'the craftsman');
  if (parsed.Do === 'upgrade') {
    const entry = meant(await packOf(context.characterId), parsed.Item);
    if (!entry) return no(`the party is not carrying ${parsed.Item}`);
    if (entry.identified === false) return no('nobody betters a thing before it is known what it is');
    const base = kindUnder(entry) || (lookupItemByName(entry.name)?.category === 'weapon' || lookupItemByName(entry.name)?.category === 'armor' ? entry.name : null);
    if (!base) return no(`${entry.name} is no weapon, armor or shield to be bettered`);
    const from = Number(entry.plus) || plusOf(entry.name) || 0;
    if (isMagicGear(entry) && !plusOf(entry.name)) return no(`${entry.name} is one of a kind, and no smith living could better it; such things grow by what is done with them`);
    const cost = upgradeCost(from, from + 1);
    if (!cost) return no(`nobody can make it better than it is`);
    if (at.rolled && at.rank !== 'city' && cost.rarity !== 'uncommon') return no('that is work for a master runesmith, and those are in cities');
    if (scene.level < RARITY_FROM[cost.rarity]) return no('no master will take on such work for people nobody has heard of; their name has to be greater first');
    const ing = await takeIngredient(context.characterId, parsed.Ingredient, "a dragon's blood to quench it, a temple's blessing on the steel, metal from a fallen star");
    if (ing.why) return no(ing.why);
    if (!(await moveCoin('characters', context.characterId, -cost.gp * 100))) return no(`${maker} asks ${cost.gp} gp for the work, and the player does not have it`);
    await removeFromPack(context.characterId, ing.name, 1, 'used');
    await removeFromPack(context.characterId, entry.name, 1, 'used');
    const perks = [...new Set([...(entry.perks || []), perkFor(`${ing.name} ${ing.beast}`)].filter(Boolean))];
    await order(scene, at, { kind: 'upgrade', what: `+${from + 1} ${base}`, maker, price: cost.gp * 100, ingredient: ing.name, days: cost.days, data: { perks, rarity: cost.rarity, owner: entry.owner || null } });
    return ok({ days: cost.days, paidCp: cost.gp * 100, fact: `${maker} takes the ${entry.name}, the ${ing.name} and ${cost.gp} gp, paid already. It will be a +${from + 1} ${base} in ${cost.days} days, and is not theirs to use until then.` });
  }
  const known = itemNamed(parsed.Item);
  const plus = plusOf(parsed.Item);
  const made = known || (plus && kindUnder({ name: parsed.Item }) ? { name: `+${plus} ${kindUnder({ name: parsed.Item })}`, magic: true, rarity: PLUS_RARITY[plus] } : null);
  if (blankScroll(made)) return no(WHICH_SPELL);
  const item = made && settleKind(made);
  if (!item?.magic || item.cursed) return no(item ? 'an ordinary thing is ordered at its shop (MERCHANT_COMMISSION)' : `no craftsman has a formula for ${parsed.Item}`);
  const c = craftOf(item.rarity, CONSUMABLE.test(item.name));
  if (at.rolled && at.rank !== 'city' && (c.gp > 200 || item.rarity === 'rare')) return no('nobody in a place this size can make that; a master in a city could');
  if (at.rolled && !['city', 'town', 'small town'].includes(at.rank)) return no('nobody in a place this size makes magic things');
  if (scene.level < RARITY_FROM[item.rarity] && !CONSUMABLE.test(item.name)) return no('no master will take on such work for people nobody has heard of; their name has to be greater first');
  if (!isGeneric(item) && await dbGet('SELECT 1 AS ok FROM loot_uniques WHERE name_key = ?', [norm(item.name)])) return no(`there is only one ${item.name} in the world, and somebody has it`);
  let ing = null;
  if (RARITIES.indexOf(item.rarity) >= 2 && !CONSUMABLE.test(item.name)) {
    ing = await takeIngredient(context.characterId, parsed.Ingredient, `the blood, scale or gland of something dangerous (a beast of challenge ${c.cr[0]} to ${c.cr[1]} or so)`);
    if (ing.why) return no(ing.why);
  }
  if (!(await moveCoin('characters', context.characterId, -c.gp * 100))) return no(`${maker} asks ${c.gp} gp, and the player does not have it`);
  if (!isGeneric(item)) await claimUnique(item.name, scene.campaignId, `made by ${maker}`);
  if (ing) await removeFromPack(context.characterId, ing.name, 1, 'used');
  await order(scene, at, { kind: 'commission', what: item.name, maker, price: c.gp * 100, ingredient: ing?.name || null, days: c.days, data: { rarity: item.rarity, ...kindOf(item) } });
  return ok({ days: c.days, paidCp: c.gp * 100, fact: `${maker} will make it: ${item.spell ? `a scroll of ${item.spell}` : item.name}${item.bases ? ` (${item.base})` : ''}, for ${c.gp} gp, paid already${ing ? `, with the ${ing.name} they brought` : ''}. It will be ready in ${c.days} days.` });
});
const order = (scene, at, o) => dbRun('INSERT INTO loot_orders (campaign_id, character_id, kind, what, maker, place, price_cp, ingredient, days, ready_day, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  [scene.campaignId, scene.pc.id, o.kind, o.what, o.maker, at.place, o.price, o.ingredient, o.days, scene.day + o.days, JSON.stringify(o.data)]);
/** What is on order, by the name the player ordered it under. */
const orderName = (o) => calledBy({ name: o.what, spell: safeParse(o.data_json, {})?.spell });
async function collect(scene, context, parsed, at) {
  const rows = await dbAll("SELECT * FROM loot_orders WHERE character_id = ? AND state = 'making' ORDER BY ready_day", [scene.pc.id]);
  const o = meant(rows.map((r) => ({ ...r, name: orderName(r) })), parsed.Item) || (rows.length === 1 ? rows[0] : null);
  if (!o) return no(`no ${parsed.Item} is on order`);
  if (at.rolled && o.place && norm(o.place) !== norm(at.place)) return no(`it is being made in ${o.place}, and they are not there`);
  if (scene.day < o.ready_day) return no(`it is not finished: ${o.ready_day - scene.day} more days`);
  if (!Number((await dbRun("UPDATE loot_orders SET state = 'collected' WHERE id = ? AND state = 'making'", [o.id])).changes)) return no('it has been fetched already');
  const d = safeParse(o.data_json, {});
  const known = lookupItemByName(o.what) || { name: o.what, magic: true };
  const id = await addItem({ campaignId: scene.campaignId, characterId: scene.pc.id, kind: 'magic', item: { ...known, name: o.what, rarity: d.rarity, value_cp: worthCp({ magic: true, rarity: d.rarity }) }, data: { ...(d.perks?.length ? { perks: d.perks } : {}), ...(d.spell ? { spell: d.spell } : {}), ...(d.base ? { base: d.base } : {}) } });
  await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]);
  const [got] = await takeRows(scene.pc.id, [id], { owner: d.owner || null });
  const marks = (d.perks || []).map((p) => PERKS[p].says);
  return ok({ got: got.name, fact: `${o.maker} hands over the ${got.name}, finished.${marks.length ? ` How it was made has left its mark on it: ${marks.join('; ')}.` : ''} It is in the pack.` });
}

/**
 * A thing that grows by deeds (LQ12): dormant, awakened, exalted. The DM proposes the beat; the
 * record keeps which it is, what was done and when. One step in a chapter.
 */
export async function awaken(parsed, context) {
  const pack = await packOf(context.characterId);
  const entry = meant(pack, parsed.Item);
  if (!entry) return null;
  const row = await lootRow(entry.loot_id);
  if (!row || entry.identified === false || !kindUnder(entry) || row.data.cursed) return no(`${entry.name} is not a thing that can grow: it has to be a magic arm, armor or shield that is known`);
  const scene = await sceneOf(context.characterId);
  const now = row.data.vestige?.tier || 'dormant';
  const next = VESTIGE[now].next;
  if (!next) return no(`${entry.name} is all it can ever be`);
  if (parsed.NewState && parsed.NewState !== next && parsed.NewState !== 'mythic') return no(`${entry.name} is ${now}, and becomes ${next} first`);
  if (!String(parsed.Deed || '').trim()) return no('it answers to a deed: say which (Deed=)');
  if (scene.level < RARITY_FROM[PLUS_RARITY[VESTIGE[next].plus]]) return no('it stirs, and no more: whoever carries it has further to go first');
  const last = row.data.vestige?.beats?.at(-1);
  if (last && (last.chapter === (scene.chapter?.id ?? null) && last.chapter != null || last.day === scene.day)) return no('it has changed too lately to change again');
  const perks = row.data.perks || [];
  const gain = [perkFor(parsed.Deed), 'dragonfire', 'temple', 'storm'].find((p) => p && !perks.includes(p) && (next !== 'exalted' || p !== 'temple' || perks.length > 1));
  row.data.vestige = { tier: next, beats: [...(row.data.vestige?.beats || []), { to: next, deed: parsed.Deed, day: scene.day, chapter: scene.chapter?.id ?? null }] };
  row.data.plus = Math.max(VESTIGE[next].plus, Number(entry.plus) || 0);
  if (gain) row.data.perks = [...perks, gain];
  await saveData(row);
  const { changeGear } = await import('./lootLedgerService.js');
  await changeGear(context.characterId, entry.name, (i) => { i.plus = row.data.plus; if (row.data.perks) i.perks = row.data.perks; });
  return ok({ type: 'loot', item: entry.name, state: next, fact: `${entry.name} is ${next} now, for this: ${parsed.Deed}. It is +${row.data.plus} to what it does${gain ? `, and more: ${PERKS[gain].says}` : ''}.` });
}
/** An item's own powers, or the storm in one that has awakened, once between long rests. */
export async function usePower(context, who, parsed) {
  const arcana = await (await import('./arcanaItemService.js')).useItem(context, who, parsed);
  if (arcana) return arcana;
  const { Item: said, Spell: spell } = parsed;
  const { carriedBy } = await import('./lootLedgerService.js');
  const entry = meant(await carriedBy(context.characterId), said);
  const row = await lootRow(entry?.loot_id);
  if (!row?.data?.perks?.includes('storm')) return no(`${entry?.name || said} has no such power`);
  if (row.data.spent) return no(`${entry.name} has given what it had until the next long rest`);
  const name = PERKS.storm.spells.find((s) => norm(s) === norm(spell)) || PERKS.storm.spells[0];
  row.data.spent = true; await saveData(row);
  const { castSpell } = await import('./spellCastService.js');
  const level = SPELL_CATALOG[norm(name)]?.level || 1;
  const cast = await castSpell(context.characterId, name, level, { sessionId: context.sessionId, skipSlotSpend: true, skipMaterials: true, ...(who.player ? {} : { caster: who.name }) });
  return ok({ item: entry.name, spell: name, cast: cast?.success !== false, fact: `${who.name} calls ${name} out of the ${entry.name}; no slot is spent, and it will not answer again before a long rest.` });
}
export async function restPowers(characterId, sessionId = null) {
  await (await import('./arcanaItemService.js')).restItems(characterId, sessionId);
  const { carriedBy } = await import('./lootLedgerService.js');
  for (const i of await carriedBy(characterId)) { const row = await lootRow(i.loot_id); if (row?.data?.spent) { delete row.data.spent; await saveData(row); } }
}

// ── Shelves (LQ10, LQ16, LQ21) ─────────────────────────────────────────────
const d = (n, s, reason) => roll(s, n, { reason }).total;
const onSale = (item, quantity, more = {}) => ({ name: item.name, price_gp: item.price_gp || 0, price_sp: item.price_sp || 0, price_cp: item.price_cp || 0, basis: item.basis, source: item.source, category: item.category, description: item.description || '', quantity, rarity: item.rarity, ...more });
/** A shop knows which spell its scroll holds, and says so. */
const named = (i) => { const it = settleKind(i); return { ...it, name: calledBy(it) }; };
/** A named thing is on one shelf in the world or on none. */
export async function onlyOnce(inventory, campaignId, held = []) {
  const out = [];
  for (const on of inventory) {
    const i = blankScroll(on) ? named(on) : on;
    const item = lookupItemByName(i.true_name || i.name);
    if (i.cursed && !CURSES[i.true_name]) continue;
    if (!item?.magic || isGeneric(item) || held.some((h) => norm(h.name) === norm(i.name))) { out.push(i); continue; }
    if (await claimUnique(item.name, campaignId, 'on a shop shelf')) out.push({ ...i, quantity: 1 });
  }
  return out;
}
const UTILITY = ['Detect Magic', 'Identify', 'Comprehend Languages', 'Feather Fall', 'Light', 'Mending', 'Mage Hand', 'Message', 'Alarm', 'Find Familiar', 'Disguise Self', 'Longstrider', 'Jump', 'Purify Food and Drink', 'Unseen Servant', 'Shield'];
const SMITHS = [['Dawn-Oath', 'forged for a queen who held a bridge alone, and lost to her house in the war that followed'], ['Widowmaker', 'carried by three captains of the same company, each of whom died with it drawn'], ['The Last Word', 'made to end a feud between two great houses, and kept by neither'], ['Kingsfall', 'taken from a tyrant on his own stair and never sold since'], ['Grey Mercy', 'borne by an order of knights that is gone now, and laid on every one of their graves in turn']];
/** What a rolled shop has of potions, scrolls and magic, by the size of the place. In place of whatever of those the shelf had. */
export async function magicShelf(inventory, { type, size, campaignId, sole = false }) {
  const plain = inventory.filter((i) => { const k = lookupItemByName(i.true_name || i.name); return !(k?.magic || /^potion|scroll/i.test(i.name)); });
  const out = [];
  const potions = (n) => { if (n > 0) out.push(onSale(lookupItemByName(HERBALIST_SELLS), n)); };
  const scrolls = (n, levels) => { for (let i = 0; i < n; i++) { const spell = pick(UTILITY.filter((s) => levels.includes(SPELL_CATALOG[norm(s)]?.level) && !out.some((o) => o.spell === s)), 'which scroll'); const it = spell && scrollOf(spell); if (it) out.push(onSale({ ...it, name: `Scroll of ${spell}` }, 1, { spell })); } };
  const city = size === 'city'; const town = ['town', 'small town'].includes(size);
  const druggist = type === 'alchemist' || (sole && type === 'general');
  if (druggist) potions(city ? 4 + d(1, 6, 'potions in stock') : town ? 1 + d(1, 4, 'potions in stock') : d(1, 2, 'potions in stock'));
  if (city && type === 'alchemist') out.push(onSale(lookupItemByName('Potion of Greater Healing'), d(1, 2, 'greater potions')));
  if (town && druggist) scrolls(d(1, 4, 'scrolls in stock'), [0, 1]);
  if (type === 'magic') {
    scrolls(d(1, 4, 'scrolls in stock'), [0, 1]);
    const lv = Object.keys(SPELL_CATALOG).filter((k) => [2, 3].includes(SPELL_CATALOG[k].level)).sort();
    for (let i = 0; i < d(1, 2, 'stronger scrolls'); i++) { const s = pick(lv, 'which scroll').replace(/(^|[\s/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()); const it = scrollOf(s); if (it) out.push(onSale({ ...it, name: `Scroll of ${s}` }, 1, { spell: s })); }
    for (const rarity of ['common', 'common', 'uncommon', 'uncommon', 'rare']) {
      const it = await dealMagic({ tier: 2, level: 20, campaignId, rarity, fits: (i) => !/potion|scroll/i.test(i.name) && !out.some((o) => o.name === i.name), how: 'in a magic shop' });
      if (it) out.push(onSale({ ...it, name: it.cursed ? it.appears_as : it.name, ...(it.price_gp ? {} : { price_gp: worthCp(it) / 100 }) }, 1, it.cursed ? { cursed: true, true_name: it.name } : {}));
    }
  }
  if (type === 'blacksmith' && city) {
    const it = await dealMagic({ tier: 4, level: 20, campaignId, rarity: chance(0.5, "the master's best piece") ? 'legendary' : 'very_rare', cursed: false, fits: (i) => !!kindUnder(i) && !plusOf(i.name), how: "a master smith's" });
    if (it) { const [title, past] = pick(SMITHS, 'its history'); out.push(onSale(it, 1, { story: `${title}, ${past}`, description: `${title}, ${past}. ${it.description || ''}`.trim() })); }
  }
  return [...plain, ...out];
}

/** For the live block: work in hand, and an offer waiting. */
export async function orderLines(characterId) {
  const scene = await sceneOf(characterId);
  const out = [];
  for (const o of await dbAll("SELECT * FROM loot_orders WHERE character_id = ? AND state = 'making' ORDER BY ready_day", [characterId])) out.push(`${o.maker}${o.place ? ` in ${o.place}` : ''} is making ${/^[+\d]|^Spell Scroll/.test(o.what) ? 'a ' : ''}${orderName(o)}: ${scene.day >= o.ready_day ? 'ready to be fetched (MAGIC_ORDER Do="collect")' : `ready in ${o.ready_day - scene.day} days`}.`);
  const b = scene.campaignId && await dbGet("SELECT * FROM magic_dealers WHERE campaign_id = ? AND kind = 'buyer' ORDER BY id DESC LIMIT 1", [scene.campaignId]);
  const offer = safeParse(b?.stock_json, [])[0];
  if (offer) out.push(`${b.name} offers ${coinWords(offer.cp)} for the ${offer.offer}, and waits for an answer.`);
  return out;
}
export default { counterPrice, dealerLines, orderLines, awaken, usePower, restPowers, magicShelf, onlyOnce, bring };

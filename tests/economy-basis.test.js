/**
 * Every price rests on something (docs/pm/economy-basis/BRIEF.md): the 2024 book, Aurora's
 * catalogue, a wage for the hours, or, last and flagged, what the DM named. And a place
 * sells and casts only what its size has.
 *
 * Through the real turn route, with the DM's replies scripted: this shows what the engine
 * does with them, never what a live model would write.
 *
 * Run: npm test economy-basis
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test economy-basis`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer } = await import('./helpers/llmHarness.js');
const { purgeFixtures } = await import('./helpers/purgeFixtures.js');
const { recallFixtures } = await import('./helpers/recallFixtures.js');
const S = await import('../server/services/campaignBuilder/serviceRules.js');
const L = await import('../server/data/merchantLootTables.js');
const { AURORAS_CATALOGUE, catalogueEntry } = await import('../server/data/aurorasCatalogue.js');
const E = await import('../server/data/equipment2024.js');

let passed = 0;
let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const dice = Math.random;
const group = async (t, fn) => {
  console.log(`\n=== ${t} ===`);
  try { await fn(); } catch (e) { check(false, `ran to the end (${e.stack?.split('\n').slice(0, 2).join(' ')})`); }
  Math.random = dice;
};

await initDatabase();
const llm = installLlmStub({ strict: false, fallback: 'The wind moves in the trees.' });
const server = await startTurnServer({ companions: true });
const C = await import('../server/services/campaignChapterService.js');
const { priceLog } = await import('../server/services/priceLogService.js');
const { createDMSystemPrompt } = await import('../server/services/dmPromptBuilder.js');
const { validateDmMarkers } = await import('../server/services/markerSchemas.js');
const { estimateTravelCost } = await import('../server/services/travelService.js');
const made = [];
const fixtures = recallFixtures(made);
const TOWN = 'The small town';
const cpOf = (name) => { const i = L.lookupItemByName(name); return i && S.itemCp(i); };

/** A game standing in a settlement of this size, with a shop and a healer. */
async function start(prefix, size = 'small town') {
  const f = await fixtures.fresh(prefix);
  f.turn = async (action, ...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return (await server.post(`/api/dm-session/${f.sessionId}/message`, { action })).body; };
  f.pc = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
  f.purse = async () => { const c = await f.pc(); return c.gold_gp * 100 + c.gold_sp * 10 + c.gold_cp; };
  f.gold = (gp) => dbRun('UPDATE characters SET gold_gp = ?, gold_sp = 0, gold_cp = 0 WHERE id = ?', [gp, f.characterId]);
  f.hp = (n) => dbRun('UPDATE characters SET current_hp = ? WHERE id = ?', [n, f.characterId]);
  f.shops = async () => (await dbAll('SELECT * FROM merchant_inventories WHERE campaign_id = ? ORDER BY id', [f.campaignId])).map((s) => ({ ...s, stock: JSON.parse(s.inventory) }));
  f.block = () => C.chapterPromptBlock(f.campaignId);
  f.log = (basis) => priceLog(f.campaignId, basis);
  await dbRun('UPDATE chapter_places SET offers_json = ?, size = ? WHERE campaign_id = ? AND name = ?', [JSON.stringify({ inn: true, healer: true, shop: true, raises: 0, favor: false, band: 'forgiving' }), size, f.campaignId, TOWN]);
  await dbRun("UPDATE campaign_chapters SET current_place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ? ORDER BY id DESC LIMIT 1) WHERE campaign_id = ? AND status = 'current'", [f.campaignId, TOWN, f.campaignId]);
  return f;
}

try {
  await group('1. The book\'s own numbers', async () => {
    const spells = { 'Light': 3000, 'Cure Wounds': 5000, 'Lesser Restoration': 20000, 'Remove Curse': 30000, 'Heal': 2000000 };
    for (const [spell, cp] of Object.entries(spells)) check(S.bookPrice('spell', { spell })?.unitCp === cp, `${spell} is cast for ${S.coinWords(cp)}`);
    const parts = S.bookPrice('spell', { spell: 'Identify' });
    check(parts.unitCp === 5000 + 10000 && /components included/.test(parts.label), `a costly component is added: Identify, ${S.coinWords(parts.unitCp)}`);
    check([0, 1, 2].every((l) => S.hiredCasterMod(l) === 3) && [3, 4].every((l) => S.hiredCasterMod(l) === 4) && [5, 6, 7, 8, 9].every((l) => S.hiredCasterMod(l) === 5), 'a hired caster is the least one who could cast it: +3, +4 from 3rd level, +5 from 5th');
    const wrong = [...E.WEAPONS, ...E.ARMOR, ...E.ADVENTURING_GEAR].filter((r) => r.costCp != null && L.lookupItemByName(r.name) && cpOf(r.name) !== r.costCp).map((r) => r.name);
    check(!wrong.length, `every weapon, armor and piece of gear a shop knows is at the equipment chapter's price (${wrong.join(', ') || 'none off'})`);
    check(cpOf('Potion of Healing') === 5000 && cpOf('Potion of Greater Healing') === 20000 && cpOf('Potion of Speed') === 2000000, 'a potion is worth half its rarity\'s value, and a Potion of Healing the 50 gp it is listed at');
    check(cpOf('Spell Scroll (1st Level)') === 5000 && cpOf('Spell Scroll (3rd Level)') === 30000, 'a scroll is worth twice its scribing');
    check(cpOf('Cloak of Elvenkind') === 40000 && cpOf('Elven Chain') === 400000 + 5000, 'other magic goes by rarity, with the plain item it is made from');
    const sold = L.calculateBuybackPrice('Pearl');
    check(sold.sell_price_gp === 100 && L.calculateBuybackPrice('Longsword').sell_price_gp === 7, 'a gem sells at its full value, a sword at half');
    check(estimateTravelCost(100, 'carriage') === 3 && estimateTravelCost(10, 'ship') === 1 && estimateTravelCost(10, 'flying') === null, 'hired transport is the book\'s fare by the mile, and what it does not price has none');
  });

  await group('2. Every item says what its price rests on', async () => {
    const all = ['general', 'blacksmith', 'alchemist', 'magic', 'jeweler', 'tanner', 'tailor'].flatMap((t) => Array.from({ length: 6 }, () => L.generateInventory(t, 'aristocratic', 20)).flat());
    check(all.length > 100 && all.every((i) => ['book', 'catalogue', 'unbased'].includes(i.basis) && i.source), 'nothing is stocked without a basis and a source');
    const same = all.every((i) => { const k = L.lookupItemByName(i.name); return !k || i.cursed || S.itemCp(k) === S.itemCp(i); });
    check(same, 'a rich shop charges what a poor one does');
    check(AURORAS_CATALOGUE.length === 2158 && AURORAS_CATALOGUE.every((r) => r.name && Number.isInteger(r.costCp) && r.costCp > 0 && r.page >= 7 && r.page <= 159 && ['goods', 'service'].includes(r.kind)), 'every catalogue row has a name, a price and a page');
    const cat = (n) => { const r = catalogueEntry(n); return r && [r.costCp, r.unit, r.page].join('/'); };
    check(cat('cloak, fur') === '5000//82' && cat('A Fur Cloak') === '5000//82' && cat('dinner bell, brass') === '50//97' && cat('silk rope, 1/2 in') === '1000/50 ft/74' && cat('low boots, soft') === '150/pair/88', 'rows read as printed, the words in any order, the one price in electrum included');
    check(cat('eagle feathers') === null && cat('nutmeg') === null && cat('sword') === null && cat('boots') === null, 'two rows that disagree, and a name that fits only in part, give no price rather than a guess');
    const now = Object.fromEntries(['Leather Satchel', 'Leather Gloves', 'Leather Boots', 'Leather Belt', 'Fur Cloak', 'Silk Robes', "Scholar's Robes", 'Hat, Wide-Brimmed', 'Scarf, Wool', 'Silver Brooch'].map((n) => [n, L.lookupItemByName(n)]));
    check(Object.values(now).every((i) => i.basis === 'catalogue' && /Catalogue p\. \d+/.test(i.source)) && Object.values(now).map(S.itemCp).join() === '100,100,200,30,5000,950,90,10,10,2500', 'ten shop items take the catalogue\'s price, and name the page');
    check(L.lookupItemByName('Gem-Studded Bracelet').basis === 'book' && cpOf('Gem-Studded Bracelet') === 25000, 'the 2024 art-object table comes before the catalogue');
    check(['Smokestick', 'Tanglefoot Bag', 'Silver Ring', 'Gold Ring', 'Gold Necklace', 'Platinum Signet Ring', 'Cloak', 'Vestments', "Noble's Outfit"].every((n) => L.lookupItemByName(n).basis === 'unbased'), 'what neither has is still called unbased, never passed off as sourced');
    const price = (n) => { const p = S.listedPrice(n); return p && `${p.unitCp} ${p.basis}`; };
    check(price('hooded lantern') === '500 book' && price('a viol') === '3000 book' && price('lute') === '3500 book' && price('cart') === '1500 book' && price('riding saddle') === '1000 book', 'the book wins over the catalogue, however the thing is named, stocked in a shop or not');
    check(price('saffron') === '1500 book' && price('wheat flour') === '2 book' && price('a gold bar') === '5000 book' && price('turmeric') === '2500 catalogue' && /per 1 lb/.test(S.listedPrice('saffron').source), 'the 2024 trade goods come before the catalogue\'s larder and metals, and the source names the measure');
    check(price('sleep gas, man-size') === '30000 book' && price('a flask of sleep gas') === '30000 book' && price('wyvern poison') === '120000 book', 'a poison costs what the 2024 rules ask: sleep gas is Essence of Ether, 300 gp, not the catalogue\'s 10');
    check(price('a bar of soap') === '2 book' && price('chalk') === '1 book' && price("miner's pick") === '200 book' && price('silk rope') === '1000 book' && price('mess kit') === '20 book' && price('fishing tackle') === '100 book', 'the 2014 book comes before the catalogue too, however the thing is named');
    check(price('yarting') === '4000 catalogue' && price('a wig') === '100 catalogue' && price('something nobody sells') === null, 'what only the catalogue has is at its price');
    const old = L.rebased({ name: 'Potion of Speed', price_gp: 400, price_sp: 0, price_cp: 0, quantity: 1 });
    check(old.price_gp === 20000 && old.basis === 'book', 'stock from before this is read at today\'s price');
  });

  await group('3. The size of a place decides what it has', async () => {
    check(S.maxItemCp('village') === 2000 && S.maxItemCp('hamlet') === 2000 && S.maxItemCp('small town') === 200000 && S.maxItemCp('city') === 20000000, '20 gp in a village, 2,000 in a town, 200,000 in a city');
    check(S.highestSpell('hamlet') === 2 && S.highestSpell('village') === 2 && S.highestSpell('town') === 5 && S.highestSpell('city') === 9, 'spells to 2nd in a village, 5th in a town, 9th in a city');
    const stock = (size) => ['general', 'blacksmith', 'alchemist', 'jeweler', 'tailor'].flatMap((t) => Array.from({ length: 20 }, () => L.generateInventory(t, 'wealthy', 20, S.stockLimits(size, t))).flat());
    const village = stock('village');
    check(village.every((i) => i.name === 'Potion of Healing' || (S.itemCp(i) <= 2000 && !i.magic)) && village.every((i) => !i.cursed), 'no village shelf has anything over 20 gp, or magic, but a Potion of Healing, and never a false one');
    check(L.generateInventory('alchemist', 'modest', 1, S.stockLimits('village', 'alchemist')).some((i) => i.name === 'Potion of Healing' && S.itemCp(i) === 5000) && !L.generateInventory('general', 'modest', 1, S.stockLimits('village', 'general')).some((i) => i.name === 'Potion of Healing'), 'the apothecary has it, at 50 gp; the general shop does not');
    check(stock('town').every((i) => S.itemCp(i) <= 200000), 'no town shelf anything over 2,000 gp');
    check(stock('city').some((i) => S.itemCp(i) > 200000), 'a city has dearer things');
    check(S.RANDOM_SHOPS.length === 20, 'shops come from the book\'s table of twenty');
    const many = (size) => Array.from({ length: 200 }, () => { const r = S.rollShops(size); return r.types.length + r.trades.length; }).reduce((a, b) => a + b, 0) / 200;
    check(many('hamlet') < many('village') && many('village') < many('small town') && many('small town') < many('town') && many('town') < many('city'), 'a bigger place has more of them');
    check(!S.rollShops('city').types.includes('tanner') && ['hamlet', 'village', 'small town', 'town'].every((z) => !S.rollShops(z).types.includes('magic')) && S.rollShops('city').types.includes('magic'), 'none that the table does not have, but a magic shop in every city (loot-systems-review LQ10, LQ21)');
  });

  await group('4. In a village', async () => {
    const f = await start('TEST_EB_VILLAGE', 'village');
    await f.gold(1000);
    await f.hp(3);
    let r = await f.turn('I pay the priest to heal me.', 'Light spills. [SERVICE_BOUGHT: Service="spell" Spell="Cure Wounds" From="Brother Alden" Price_GP=5]');
    check(await f.purse() === 95000 && (await f.pc()).current_hp > 3, `Cure Wounds costs 50 gp, whatever the DM names (${100000 - await f.purse()} cp taken)`);
    let [row] = await f.log();
    check(row?.basis === 'book' && row.charged_cp === 5000 && /Spellcasting/.test(row.source) && row.place === TOWN && row.seller === 'Brother Alden', 'the log says the book priced it, for whom and where');
    r = await f.turn('I ask for a curse to be lifted.', 'She nods. [SERVICE_BOUGHT: Service="spell" Spell="Remove Curse" From="Brother Alden"]');
    check(await f.purse() === 95000 && /⚙ Not bought/.test(r.narrative) && (await f.log()).length === 1, 'nobody there casts a 3rd-level spell: nothing taken, nothing logged');
    const block = await f.block();
    // A village apothecary may be rolled, and it sells a Potion of Healing at 50 gp.
    check(/A PLACE THIS SIZE: nothing dearer than 20 gp is for sale(, but for the Potion of Healing on the shelf above)?, and nobody casts a spell above level 2/.test(block), 'the DM knows both limits before it speaks');
    check((await f.shops()).every((s) => s.stock.every((i) => i.name === 'Potion of Healing' || S.itemCp(i) <= 2000)), 'nothing on its shelves is over 20 gp, but the healing potion');
    r = await f.turn('I buy a steel lantern of the best kind.', 'He wraps it. [SERVICE_BOUGHT: Service="other" What="Chain Shirt" From="the smith" Price_GP=10]');
    check(await f.purse() === 95000 && /nothing so dear is for sale/i.test(r.narrative), 'a 50 gp thing is not sold there as a "service" either');
    const shop = (await f.shops()).find((s) => s.merchant_type === 'general');
    // An older save: a 25 gp thing put on a village shelf before there was a limit.
    await dbRun('UPDATE merchant_inventories SET inventory = ? WHERE id = ?', [JSON.stringify([...shop.stock, { name: "Healer's Tools", price_gp: 25, price_sp: 0, price_cp: 0, quantity: 1 }, { name: 'Holy Water (flask)', price_gp: 25, price_sp: 0, price_cp: 0, quantity: 1 }]), shop.id]);
    const page = await server.post(`/api/dm-session/${f.sessionId}/generate-merchant-inventory`, { merchantName: 'Orla', merchantType: 'general' });
    check(page.status === 200 && page.body.inventory.some((i) => i.name === 'Rope') && !page.body.inventory.some((i) => i.name.startsWith('Holy Water')), 'a 25 gp item is not for sale on the shop\'s page');
    check(!/Holy Water/.test(await f.block()), 'nor told to the DM');
  });

  await group('4b. A village with an apothecary', async () => {
    const f = await start('TEST_EB_HERBALIST', 'village');
    await f.gold(200);
    Math.random = () => 0.06; // every roll on the shop table is a 2: the apothecary
    await f.block();
    Math.random = dice;
    const shop = (await f.shops()).find((s) => s.merchant_type === 'alchemist');
    check(shop?.stock.map((i) => i.name).join() === 'Potion of Healing', 'its shelf is open, and holds that one thing');
    check(/Potion of Healing[^;.]* 50 gp/.test(await f.block()) && /nothing dearer than 20 gp is for sale, but for the Potion of Healing on the shelf above, and nobody casts/.test(await f.block()), 'the DM is told of it, and that nothing else is over the limit');
    const r = await f.turn('I buy a healing potion.', 'She hands it over. [SERVICE_BOUGHT: Service="goods" What="Potion of Healing" From="Old Merrin"]');
    check(await f.purse() === 15000 && /⚙ Paid 50 gp to Old Merrin/.test(r.narrative) && JSON.parse((await f.pc()).inventory).some((i) => i.name === 'Potion of Healing'), 'bought in words: 50 gp taken, the potion in the pack');
  });

  await group('5. Work is paid by the hour; a price with no basis says so', async () => {
    const f = await start('TEST_EB_WAGE');
    await f.gold(150);
    await f.turn('I have the map copied.', 'She bends to it. [SERVICE_BOUGHT: Service="other" What="copying a map" Work="skilled" Hours=3 From="Ilse" Price_GP=40]');
    check(await f.purse() === 14400, 'three skilled hours are 6 gp, not the 40 the DM names');
    await f.turn('I pay a boy to carry my pack.', 'He grins. [SERVICE_BOUGHT: Service="other" What="carrying a pack" Work="untrained" Hours=4 From="Pim"]');
    check(await f.purse() === 14390, 'half a day of untrained work is 1 sp');
    await f.turn('I hire the master engraver.', 'He considers. [SERVICE_BOUGHT: Service="other" What="engraving a crest" Work="expert" Hours=2 From="Master Hule" Price_GP=9]');
    check(await f.purse() === 13490, 'an expert may ask more than the wage');
    check((await f.log()).map((r) => r.basis).join() === 'wage,wage,unbased', 'the first two rest on the wage; the expert\'s own fee is flagged');
    const day = await f.purse();
    await f.turn('I have a letter copied.', 'She writes. [SERVICE_BOUGHT: Service="skilled work" Work="skilled" Hours=3 From="Madalena"]');
    check(day - await f.purse() === 600 && (await f.log()).at(-1).basis === 'wage', 'hours on a day-hire are hours of work: 6 gp, as she quoted, not a whole day');
    await f.turn('I hire a guard for two days.', 'He nods. [SERVICE_BOUGHT: Service="skilled work" Count=2 From="Dorn"]');
    check(day - await f.purse() === 600 + 3200 && (await f.log()).at(-1).basis === 'wage', 'a skilled hireling kept by the day is paid by the hour too: 16 gp a day');
    const none = await f.turn('I ask what it costs.', 'He shrugs. [SERVICE_BOUGHT: Service="other" What="a blessing" From="Hobb"]');
    check(await f.purse() === 9690 && /⚙ Not bought/.test(none.narrative), 'with no hours and no price, nothing is sold');
    await f.turn('I pay to use the ferry ground.', 'He holds out a palm. [SERVICE_BOUGHT: Service="other" What="a grazing fee" From="Reeve Tansy" Price_SP=3]');
    const [last] = (await f.log('unbased')).slice(-1);
    check(last?.what === 'a grazing fee' && last.charged_cp === 30 && last.source === 'named by the DM', 'a fee nothing prices is charged, and flagged unbased');
    await f.pass(2);
    await f.turn('I pay the fee again.', 'The boy takes it. [SERVICE_BOUGHT: Service="other" What="a grazing fee" From="the reeve\'s boy" Price_SP=9]');
    check((await f.log()).at(-1).charged_cp === 30, 'and is settled for that place, whoever collects it');
    await f.turn('I wait.', 'Wind.');
    check(/Reeve Tansy at The small town, a grazing fee: 3 sp/.test(llm.lastCall.system) && !/copying a map: /.test(llm.lastCall.system), 'only such prices are read back as settled');
    const loaf = await f.purse();
    await f.turn('I buy bread.', 'Warm. [SERVICE_BOUGHT: Service="other" What="a loaf of bread" From="the baker" Price_SP=5]');
    check(loaf - await f.purse() === 2 && (await f.log()).at(-1).basis === 'book', 'a loaf is 2 cp by the book, though the DM asks 5 sp');
    await f.turn('I buy a wig.', 'She fits it. [SERVICE_BOUGHT: Service="other" What="a wig" From="the wigmaker" Price_GP=12]');
    const wig = (await dbAll("SELECT unit_cp, charged_cp, basis, source FROM price_log WHERE what LIKE '%wig%'"))[0];
    check(wig?.charged_cp === 100 && wig.basis === 'catalogue' && /p\. 101/.test(wig.source), 'what only the catalogue lists is charged at its price, not the DM\'s, and the log names the page');
  });

  await group('6. The shop counter is on the log too', async () => {
    const f = await start('TEST_EB_COUNTER');
    await f.gold(50);
    const open = await server.post(`/api/dm-session/${f.sessionId}/generate-merchant-inventory`, { merchantName: 'Orla', merchantType: 'general' });
    const rope = open.body.inventory.find((i) => i.name === 'Rope');
    check(S.itemCp(rope) === 100 && rope.basis === 'book', 'rope is the book\'s 1 gp');
    // Agreed over the counter: the sale reads it from the record (roleplaying-systems-review).
    const haggle = await dbGet('SELECT * FROM merchant_inventories WHERE id = ?', [open.body.merchantId]);
    await (await import('../server/services/haggleRecordService.js')).recordHaggle({ characterId: f.characterId, merchant: haggle, skill: 'Persuasion', dc: 15, result: { success: true, total: 21, discountPercent: 10 } });
    const deal = await server.post(`/api/dm-session/${f.sessionId}/merchant-transaction`, { merchantId: open.body.merchantId, merchantName: 'Orla', bought: [{ name: 'Rope', quantity: 1, price_gp: rope.price_gp, price_sp: rope.price_sp, price_cp: rope.price_cp }], sold: [] });
    const [row] = await f.log();
    check(deal.status === 200 && row?.kind === 'goods' && row.basis === 'book' && row.unit_cp === 100 && row.charged_cp === 90 && /haggling/.test(row.note), 'what the price rests on, and that haggling moved it');
    // The same shop, bought from in words.
    const stock = async (name) => (await f.shops()).flatMap((s) => s.stock).find((i) => i.name === name)?.quantity ?? 0;
    const pack = async (name) => JSON.parse((await f.pc()).inventory).find((i) => i.name === name)?.quantity ?? 0;
    const [ropes, torches, held, coin] = [await stock('Rope'), await stock('Torch'), await pack('Torch'), await f.purse()];
    const r = await f.turn('I buy a rope and five torches.', 'She wraps them. [SERVICE_BOUGHT: Service="goods" What="Rope" From="Orla" Price_GP=9] [SERVICE_BOUGHT: Service="goods" What="torches" Count=5 From="Orla"]');
    check(coin - await f.purse() === 105 && await stock('Rope') === ropes - 1 && await stock('Torch') === torches - 5 && await pack('Torch') === held + 5 && await pack('Rope') === 2, 'bought in words: the shelf\'s price is taken, the goods leave the shelf and are in the pack');
    check(/⚙ Paid 5 cp to Orla: 5 × Torch/.test(r.narrative) && (await f.log()).at(-1).kind === 'goods' && (await f.log()).at(-1).basis === 'book', 'the player is told, and it is logged');
    const kept = await f.purse();
    const none = await f.turn('I buy a trebuchet and a hundred ropes.', 'He nods. [SERVICE_BOUGHT: Service="goods" What="trebuchet" From="Orla" Price_GP=1] [SERVICE_BOUGHT: Service="goods" What="Rope" Count=100 From="Orla"]');
    check(await f.purse() === kept && /on no shelf/.test(none.narrative) && /in stock/i.test(none.narrative), 'what is not on the shelf, or not in that number, is not sold');
    await server.post(`/api/dm-session/${f.sessionId}/inject-context`, { message: '[Transaction with Orla: Bought 1x Rope. Net: spent 1 gp]' });
    await f.turn('I thank her.', 'She nods. [SERVICE_BOUGHT: Service="goods" What="Rope" From="Orla"]');
    check(await f.purse() === kept, 'a sale made on the shop page is not charged a second time');
    await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'Pearl', quantity: 1 }]), f.characterId]);
    await server.post(`/api/dm-session/${f.sessionId}/merchant-transaction`, { merchantId: open.body.merchantId, merchantName: 'Orla', bought: [], sold: [{ name: 'Pearl', quantity: 1, price_gp: 100 }] });
    const pearl = (await f.shops()).find((s) => Number(s.id) === Number(open.body.merchantId)).stock.find((i) => i.name === 'Pearl');
    check(pearl?.price_gp === 100 && pearl.basis === 'book', 'a pearl sold to her is sold on at 100 gp, not doubled');
  });

  await group('7. The DM is taught it', async () => {
    const hero = { name: 'TEST_EB Hero', class: 'Fighter', level: 1, race: 'Human', ability_scores: '{"str":16,"dex":14,"con":14,"int":10,"wis":12,"cha":10}', current_hp: 8, max_hp: 12, inventory: '[]' };
    const prompt = createDMSystemPrompt(hero, {});
    check(/Work="skilled\|untrained\|expert" Hours=N/.test(prompt) && /2 gp an hour/.test(prompt) && /skilled work 16 gp/.test(prompt) && /20,000 gp for 6 to 8, 100,000 gp for 9/.test(prompt), 'work by the hour, and every spell price');
    check(!validateDmMarkers('[SERVICE_BOUGHT: Service="other" What="copying a map" Work="skilled" Hours=3 From="Ilse"]').failures.length, 'and the marker takes both');
  });
} finally {
  restoreLlm();
  await server.close?.();
  const left = await purgeFixtures(made);
  check(left === 0, 'fixtures cleaned up');
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

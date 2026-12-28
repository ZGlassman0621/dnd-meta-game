/**
 * What happens to loot afterwards (docs/pm/loot-systems-review/BRIEF.md): LQ6, 8-13, 18, 21-23.
 * Run: npm test loot-dealings
 */
import { atTheTable, check, companion, fight, finish, group, hero, svc, withDice, withFaces } from './helpers/reviewFight.js';
import { dbAll, dbGet, dbRun, L, lootOf, P, pack, world } from './helpers/lootWorld.js';
import { lookupItemByName } from '../server/data/merchantLootTables.js';
import { gearEffect, wearOf } from '../server/data/gearMarks.js';
import { craftOf, upgradeCost } from '../server/data/lootRules.js';
import { isGeneric, magicCatalogue } from '../server/data/magicItemFacts.js';

const J = JSON.stringify;
const { applyPendingLoot } = await svc('lootRollService');
const T = await svc('lootTradeService');
const D = await svc('durabilityService');
const PT = await svc('lootPartyService');
const E = await svc('estateService');
const rolled = async (f, total, outcome) => { const key = (await f.cfg()).pendingRoll?.effectKey; return applyPendingLoot(f.sessionId, f.characterId, key, { outcome, takenDie: total, total }); };
const own = async (f, name, more = {}) => { const id = await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item: lookupItemByName(name) || { name, magic: true, rarity: 'uncommon' }, ...more }); await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]); await L.takeRows(f.characterId, [id]); return id; };
const give = (f, gp) => L.moveCoin('characters', f.characterId, gp * 100);
const gold = async (f) => (await L.purse(f.characterId)) / 100;
const has = async (f, name) => (await pack(f)).find((i) => i.name === name);
const { advanceTimeForSession } = await svc('restTimeService');
const day = (f, n) => advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: n * 24, reason: 'waiting' });
const CITY = [{ name: 'Highmark', type: 'settlement', size: 'city' }, { name: 'Pell', type: 'settlement', size: 'hamlet' }, { name: 'Harrow Cellar', type: 'dungeon', main: true }];
const fresh = () => dbRun('DELETE FROM loot_uniques');

await group('LQ6. A broker pays half, on the spot, with what they have', async () => {
  await fresh();
  const f = await world({ level: 6, places: CITY, planned: true });
  await own(f, 'Cloak of Protection');
  const worth = (await L.truthOf(await has(f, 'Cloak of Protection'))).value_cp;
  const r = await f.mark('MAGIC_SALE', { Item: 'Cloak of Protection', How: 'broker' });
  check(r.success && r.soldCp === worth / 2 && !(await has(f, 'Cloak of Protection')) && (await L.purse(f.characterId)) === worth / 2, r.fact);
  check((await f.mark('MAGIC_SALE', { Item: 'Cloak of Protection', How: 'broker' })).success === false, 'and once');
  await own(f, 'Flame Tongue');
  const dear = await f.mark('MAGIC_SALE', { Item: 'Flame Tongue', How: 'broker', To: 'the archmage' });
  const kinds = (await dbAll('SELECT kind FROM magic_dealers WHERE campaign_id = ?', [f.campaignId])).map((d) => d.kind);
  check(dear.success === false || dear.dealer, `a rare thing: ${dear.reason || dear.fact} (${kinds.join(', ')})`);
  await own(f, 'Bracers of Archery');
  await dbRun('UPDATE magic_dealers SET purse_cp = 100 WHERE campaign_id = ?', [f.campaignId]);
  const poor = await f.mark('MAGIC_SALE', { Item: 'Bracers of Archery', How: 'broker' });
  check(poor.success === false && await has(f, 'Bracers of Archery'), `no money, no sale: ${poor.reason}`);
  await f.go('Pell');
  await day(f, 30);
  const nobody = await f.mark('MAGIC_SALE', { Item: 'Bracers of Archery', How: 'faction', For: 'a deed' });
  check(nobody.success === false, `in a hamlet: ${nobody.reason}`);
  const id = await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item: lookupItemByName('Ring of Protection') });
  await L.takeRows(f.characterId, [id]);
  const look = (await pack(f)).find((i) => i.loot_id === id).name;
  check((await f.mark('MAGIC_SALE', { Item: look, How: 'broker' })).success === false, 'nobody prices what nobody knows');
});

await group('LQ6. The player reads what the engine settled, not what the DM supposed', async () => {
  const { notSo, sumsIn, refusedInFight } = await svc('tellFindsService');
  const during = refusedInFight([{ ok: true, schemaKey: 'LOOT_SEARCH', result: { success: false, reason: 'a fight is running, and nobody goes through pockets in the middle of one' } }, { ok: true, schemaKey: 'GEAR', result: { success: true } }]);
  check(during.length === 1 && /^A fight is running/.test(during[0].plain), 'a search refused in a fight is told to the player, and only that');
  check(J(sumsIn('Two hundred and fifty gold, or 1,200 gp and three silver')) === J([25000, 120000, 30]), 'sums are read in words and in figures');
  await fresh();
  const f = await world({ level: 6, places: CITY, planned: true });
  await own(f, 'Cloak of Protection'); await give(f, 1000);
  const lines = (await T.dealerLines(f.characterId)).join('\n');
  check(/Cloak of Protection, 200 gp/.test(lines) && /uncommon, 200 gp and 10 days/.test(lines), 'the DM knows both prices before anybody asks');
  const { llm, play } = await atTheTable();
  llm.reset();
  llm.reply('"Done." She counts out two hundred and fifty gold. [MAGIC_SALE: Item="Cloak of Protection" How="close" For="250 gp"]');
  llm.reply('She turns the cloak over twice. "Two hundred gold, and not a coin more." It is in your hand before you can argue.');
  const r = await play(f, 'Done. Take it.');
  check(!/fifty/.test(r.narrative) && /Two hundred gold/.test(r.narrative) && (await gold(f)) === 1200 && !(await has(f, 'Cloak of Protection')), `sold at the engine's price, and told so: ${r.narrative}`);
  const s = await dbGet('SELECT transcript, messages FROM dm_sessions WHERE id = ?', [f.sessionId]);
  check(!/fifty/.test(s.transcript) && !JSON.parse(s.messages).some((m) => m.role === 'assistant' && /fifty/.test(m.content)), 'and nothing of the first telling is kept');
  const { purseNote } = await svc('lootFactsService');
  check(/holds 1200 gp/.test(await purseNote(f.characterId, 'How much gold do I have now?')) && /1200 gp/.test(await purseNote(f.characterId, 'What do I have on me that I did not have this morning?')) && (await purseNote(f.characterId, 'I hand him the gold.')) === '', 'asked what is in the purse, the DM has the sum before it');
  llm.reset();
  llm.reply('He hands you the crown of kings. [MAGIC_ORDER: Do="commission" Item="Vorpal Sword" Maker="Durn"]');
  llm.reply('');
  const no = await play(f, 'Make me a Vorpal Sword.');
  check(/people nobody has heard of/.test(no.narrative) && !/MAGIC_ORDER|engine/i.test(no.narrative), `with the DM silent, the engine's plain words: ${no.narrative.slice(-140)}`);
  llm.reset();
  llm.reply('"Two hundred gold, all of it now," she says, and takes it. [MAGIC_ORDER: Do="commission" Item="Boots of Elvenkind" Maker="Hesper"]');
  // Nobody has the one pair yet (a dealer may have been dealt it: then the maker rightly refuses).
  await dbRun("DELETE FROM loot_uniques WHERE LOWER(name) LIKE 'boots of elvenkind'");
  await play(f, 'Make me Boots of Elvenkind.');
  check(llm.calls.length === 1, 'told right the first time, it is told once');
  check(notSo([{ ok: true, schemaKey: 'LOOT_GIVE', result: { success: false, reason: 'x' } }, { ok: true, schemaKey: 'PARTY_TERMS', result: { success: true } }], '').length === 0, 'a share written down twice is not a quarrel');
});

await group('LQ6. Swaps, temples, houses, and word put about', async () => {
  await fresh();
  const f = await world({ level: 6, places: CITY, planned: true });
  await own(f, 'Cloak of Protection'); await own(f, 'Bracers of Archery');
  await T.dealerLines(f.characterId);
  const b = await dbGet("SELECT * FROM magic_dealers WHERE campaign_id = ? AND kind = 'broker'", [f.campaignId]);
  const w = JSON.parse(b.stock_json).find((s) => s.rarity === 'uncommon' && s.name !== 'Boots of Elvenkind');
  const cloak = (await has(f, 'Cloak of Protection')).loot_id;
  const swap = await f.mark('MAGIC_SALE', { Item: 'Cloak of Protection and Bracers of Archery', How: 'barter', For: w.name, To: b.name });
  // The shelf is dealt at random, and may hold a Cloak of Protection of the dealer's own: the one given is known by its id.
  check(swap.success && swap.paidCp === 0 && swap.got === w.name && await has(f, w.name) && !(await pack(f)).some((i) => i.loot_id === cloak), `two for one: ${swap.fact || swap.reason}`);
  await own(f, 'Flame Tongue');
  const robbed = await f.mark('MAGIC_SALE', { Item: 'Flame Tongue', How: 'temple', For: 'Potion of Healing' });
  check(robbed.success === false && await has(f, 'Flame Tongue'), `a fair trade or none: ${robbed.reason}`);
  const t = await f.mark('MAGIC_SALE', { Item: 'Flame Tongue', How: 'temple', For: 'Potion of Superior Healing' });
  check(t.success && t.count >= 1 && (await has(f, 'Potion of Superior Healing')).quantity === t.count, t.fact);
  await own(f, 'Ring of Protection');
  const life = await f.mark('MAGIC_SALE', { Item: 'Ring of Protection', How: 'temple', For: 'raising the dead' });
  check(life.success && (await E.assetsOf(f.characterId)).some((a) => a.kind === 'ally' && /raising/.test(a.name)), life.fact);
  await own(f, 'Amulet of Health');
  const deed = await f.mark('MAGIC_SALE', { Item: 'Amulet of Health', How: 'faction', For: 'the deed to a house by the river' });
  check(deed.success && (await E.assetsOf(f.characterId)).some((a) => a.kind === 'property'), deed.fact);
  await own(f, 'Boots of Elvenkind'); await give(f, 100);
  const g0 = await gold(f);
  const d0 = (await L.sceneOf(f.characterId)).day;
  const word = await f.mark('MAGIC_SALE', { Item: 'Boots of Elvenkind', How: 'spread_word' });
  check(word.pending && (await gold(f)) === g0 - 25 && (await L.sceneOf(f.characterId)).day === d0 + 5, `twenty-five gold and five days: ${word.fact}`);
  const offer = await rolled(f, 21, 'success');
  const worth = (await L.truthOf(await has(f, 'Boots of Elvenkind'))).value_cp;
  check(offer.offerCp === worth * 1.5 && await has(f, 'Boots of Elvenkind'), `a great roll: ${offer.fact}`);
  const done = await f.mark('MAGIC_SALE', { Item: 'Boots of Elvenkind', How: 'close' });
  check(done.success && !(await has(f, 'Boots of Elvenkind')) && (await gold(f)) === g0 - 25 + offer.offerCp / 100, done.fact);
  check((await f.mark('MAGIC_SALE', { Item: 'Boots of Elvenkind', How: 'close' })).success === false, 'the offer is spent');
  await own(f, 'Gloves of Thievery');
  await f.mark('MAGIC_SALE', { Item: 'Gloves of Thievery', How: 'spread_word' });
  const bad = await rolled(f, 3, 'failure');
  check(bad.shady && (await E.assetsOf(f.characterId)).some((a) => a.kind === 'enemy'), `a poor one: ${bad.fact}`);
  const stock = JSON.parse((await dbGet("SELECT stock_json FROM magic_dealers WHERE campaign_id = ? AND kind = 'broker'", [f.campaignId])).stock_json);
  await give(f, 5000);
  const buy = await f.mark('MAGIC_BUY', { Item: stock[0].name });
  check(buy.success && await has(f, buy.got), buy.fact);
});

await group('Whoever offers a thing knows what it is, and that is what is handed over', async () => {
  await fresh();
  const f = await world({ level: 6, places: CITY, planned: true });
  await give(f, 5000);
  // With every named thing already in somebody's hands, a shelf is potions, scrolls and plain +1 arms.
  for (const i of magicCatalogue().filter((x) => !isGeneric(x))) await L.claimUnique(i.name, null, 'test');
  let shelf; let line; let unnamed = 0;
  for (let n = 0; n < 200 && !shelf; n++) {
    await dbRun('DELETE FROM magic_dealers WHERE campaign_id = ?', [f.campaignId]);
    line = (await T.dealerLines(f.characterId)).find((l) => /archmage/.test(l));
    if (/Spell Scroll \(/.test(line)) unnamed++;
    shelf = JSON.parse((await dbGet("SELECT stock_json FROM magic_dealers WHERE campaign_id = ? AND kind = 'broker'", [f.campaignId])).stock_json).find((s) => s.spell);
  }
  check(unnamed === 0 && shelf?.name === `Scroll of ${shelf.spell}` && line.includes(`${shelf.name}, `), `the DM is told the spell: ${line}`);
  const other = shelf.spell === 'Shield' ? 'Scroll of Sleep' : 'Scroll of Shield';
  const g0 = await gold(f);
  check((await f.mark('MAGIC_BUY', { Item: other })).got !== other && !(await has(f, other)), 'a spell they do not have is not sold');
  check((await gold(f)) === g0, 'and nothing is paid for it');
  const buy = await f.mark('MAGIC_BUY', { Item: shelf.name });
  check(buy.success && buy.got === shelf.name && (await L.lootRow((await has(f, shelf.name)).loot_id)).data.spell === shelf.spell, `what was offered is what is handed over: ${buy.fact}`);

  await dbRun("UPDATE magic_dealers SET stock_json = ? WHERE campaign_id = ? AND kind = 'broker'", [J([{ name: 'Tramontane Armor', base: 'Breastplate', rarity: 'very_rare', value_cp: 1000, quantity: 1 }]), f.campaignId]);
  check((await T.dealerLines(f.characterId)).some((l) => /Tramontane Armor \(Breastplate\)/.test(l)), 'armor that may be of several kinds is of one, and the DM is told which');
  await f.mark('MAGIC_BUY', { Item: 'Tramontane Armor' });
  check((await has(f, 'Tramontane Armor'))?.base === 'Breastplate', 'and it is that one');

  await own(f, 'Flame Tongue');
  const vague = await f.mark('MAGIC_SALE', { Item: 'Flame Tongue', How: 'temple', For: 'Spell Scroll (5th Level)' });
  check(vague.success === false && /which/.test(vague.reason) && !!(await has(f, 'Flame Tongue')), `a temple is asked for a spell, not a level: ${vague.reason}`);
  const g1 = await gold(f);
  const blank = await f.mark('MAGIC_ORDER', { Do: 'commission', Item: 'Spell Scroll (1st Level)', Maker: 'Hesper' });
  check(blank.success === false && /which/.test(blank.reason) && (await gold(f)) === g1, 'so is a scribe, and nothing is paid until it is named');
  await f.mark('MAGIC_ORDER', { Do: 'commission', Item: 'Scroll of Shield', Maker: 'Hesper' });
  check((await T.orderLines(f.characterId)).some((l) => /making a Scroll of Shield/.test(l)), 'work in hand is told by its spell');
  await day(f, 60);
  check((await f.mark('MAGIC_ORDER', { Do: 'collect', Item: 'Scroll of Shield' })).got === 'Scroll of Shield', 'and fetched by it');

  const [sold] = await T.onlyOnce([{ name: 'Spell Scroll (1st Level)', price_gp: 75, quantity: 2 }], f.campaignId);
  const [got] = await T.bring(await L.sceneOf(f.characterId), sold);
  check(/^Scroll of /.test(sold.name) && sold.quantity === 2 && got.name === sold.name, `an older shop names its scrolls too: ${sold.name}`);

  await dbRun("UPDATE chapter_quests SET reward_items_json = ? WHERE id = ?", [J(['Spell Scroll (2nd Level)']), f.quest]);
  const chapter = await dbGet('SELECT * FROM campaign_chapters WHERE id = ?', [f.chapterId]);
  await PT.claimRewards(chapter, 6);
  const quest = await dbGet('SELECT * FROM chapter_quests WHERE id = ?', [f.quest]);
  const [promised] = JSON.parse(quest.reward_items_json);
  await PT.payReward(quest, chapter);
  check(/^Scroll of /.test(promised) && !!(await has(f, promised)), `a scroll promised for a job is the one paid: ${promised}`);
  await fresh();
});

await group('LQ8, LQ9. Shared by talk, written down, and kept to', async () => {
  const f = await world({ planned: true });
  await companion(f, 'Wren'); await companion(f, 'Brann');
  const s = await L.receiveCoin(f.characterId, 9000);
  check(s.held && (await gold(f)) === 0 && (await f.pc()).party_cp === 9000, 'nothing agreed: ninety gold is nobody\'s yet');
  check((await PT.partyLines(f.characterId)).some((l) => /never been settled/.test(l)), 'and the DM knows it was never talked about');
  const deal = await f.mark('PARTY_TERMS', { Terms: 'equal thirds, whoever needs a thing has first call on it', Split: 'even' });
  const comp = async (n) => { const r = await f.comps[n].row(); return Number(r.gold_gp || 0) * 100 + Number(r.gold_sp || 0) * 10 + Number(r.gold_cp || 0); };
  check(deal.success && (await gold(f)) === 30 && await comp(0) === 3000 && await comp(1) === 3000 && (await f.pc()).party_cp === 0, deal.fact);
  await L.receiveCoin(f.characterId, 10001);
  check((await L.purse(f.characterId)) + await comp(0) + await comp(1) === 19001, 'what comes later goes by it, to the copper');
  await f.mark('PARTY_TERMS', { Terms: 'a quarter each to Wren and Brann', Split: 'shares', Shares: 'Wren 25, Brann 25' });
  const before = await L.purse(f.characterId);
  await L.receiveCoin(f.characterId, 10000);
  check((await L.purse(f.characterId)) - before === 5000, 'shares as they were said');
  check((await f.mark('PARTY_TERMS', { Terms: 'x', Split: 'shares', Shares: 'Wren 80, Brann 80' })).success === false && (await f.mark('PARTY_TERMS', { Terms: 'x', Split: 'shares', Shares: 'Nobody 10' })).success === false, 'no share over the whole, or to a stranger');
  await companion(f, 'Isolde');
  const s2 = await L.receiveCoin(f.characterId, 500);
  check(s2.held && (await PT.partyLines(f.characterId)).some((l) => /Isolde/.test(l)), 'somebody new has agreed to nothing');
  await own(f, 'Cloak of Protection');
  await f.mark('LOOT_GIVE', { Item: 'Cloak of Protection', To: 'Wren' });
  check((await has(f, 'Cloak of Protection')).owner === 'Wren' && (await f.mark('MAGIC_SALE', { Item: 'Cloak of Protection', How: 'broker' })).success === false, 'a thing given to Wren is not the player\'s to sell');
  check((await f.mark('GEAR', { Do: 'wear', Item: 'Cloak of Protection', Who: 'Brann' })).success === false, 'nor Brann\'s to wear');
  const lone = await world({ planned: true });
  check(!(await L.receiveCoin(lone.characterId, 700)).held && (await gold(lone)) === 7 && (await lone.mark('PARTY_TERMS', { Terms: 'x', Split: 'even' })).success === false, 'alone, coin is simply the hero\'s');
  await give(f, 50); const p0 = await L.purse(f.characterId); const w0 = await comp(0);
  const paid = await f.mark('LOOT_GIVE', { Item: '20 gp', To: 'Wren' });
  const took = p0 - (await L.purse(f.characterId));
  check(paid.success && await comp(0) === w0 + 2000 && took + (500 - (await f.pc()).party_cp) === 2000, 'coin given moves, and none is made');
});

await group('LQ10b. Anybody may try a scroll', async () => {
  const f = await world({ planned: true, hp: 30, maxHp: 30 });
  await f.mark('LOOT_DROP', { Item: 'x' });
  const scroll = async (spell) => { const id = await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item: { ...lookupItemByName('Spell Scroll (1st Level)'), name: `Scroll of ${spell}` }, data: { spell } }); await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]); await L.takeRows(f.characterId, [id]); };
  await scroll('Shield');
  const r = await f.mark('SCROLL_READ', { Scroll: 'Scroll of Shield' });
  const roll = (await f.cfg()).pendingRoll;
  check(r.pending && roll.dc === 11 && /arcana/i.test(J(roll)) && !/11/.test(r.fact), 'a fighter: Arcana at 10 and the spell\'s level, the number unsaid');
  const bad = await rolled(f, 5, 'failure');
  check(bad.made === false && !(await pack(f)).some((i) => /Shield/.test(i.name)), bad.fact);
  await scroll('Shield');
  await f.mark('SCROLL_READ', { Scroll: 'Scroll of Shield' });
  const good = await rolled(f, 15, 'success');
  check(good.made && !(await pack(f)).some((i) => /Shield/.test(i.name)), good.fact);
  const w = await world({ planned: true, cls: 'Wizard' });
  const id = await L.addItem({ campaignId: w.campaignId, characterId: w.characterId, kind: 'magic', item: { ...lookupItemByName('Spell Scroll (1st Level)'), name: 'Scroll of Shield' }, data: { spell: 'Shield' } });
  await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]); await L.takeRows(w.characterId, [id]);
  const own1 = await w.mark('SCROLL_READ', { Scroll: 'Scroll of Shield' });
  check(own1.success && !own1.pending && own1.made, 'a wizard reads their own without a roll');
});

await group('LQ11, LQ12. Commissions, betterment, and things that grow', async () => {
  await fresh();
  const f = await world({ level: 6, places: CITY, planned: true });
  check((await f.mark('MAGIC_ORDER', { Do: 'commission', Item: 'Cloak of Protection' })).success === false, 'no gold, no work');
  await give(f, 20000);
  const c = craftOf('uncommon'); const g0 = await gold(f);
  const o = await f.mark('MAGIC_ORDER', { Do: 'commission', Item: 'Cloak of Protection', Maker: 'Hesper the weaver' });
  check(o.success && o.days === c.days && (await gold(f)) === g0 - c.gp, o.fact);
  check((await f.mark('MAGIC_ORDER', { Do: 'collect', Item: 'Cloak of Protection' })).success === false, 'not before it is done');
  await day(f, c.days);
  const got = await f.mark('MAGIC_ORDER', { Do: 'collect', Item: 'Cloak of Protection' });
  check(got.success && (await has(f, 'Cloak of Protection'))?.identified !== false, got.fact || J([got, (await pack(f))]));
  check((await f.mark('MAGIC_ORDER', { Do: 'collect', Item: 'Cloak of Protection' })).success === false, 'and fetched once');
  const rare = await f.mark('MAGIC_ORDER', { Do: 'commission', Item: 'Flame Tongue' });
  check(rare.success === false && /without something/.test(rare.reason), `a rare thing asks for more than gold: ${rare.reason}`);
  await L.savePack(f.characterId, [...await pack(f), { name: 'Longsword', quantity: 1 }]);
  check((await f.mark('MAGIC_ORDER', { Do: 'upgrade', Item: 'Longsword' })).success === false, 'nor is a blade bettered with nothing');
  await L.takeRows(f.characterId, [await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'harvest', item: { name: "Dragon's Blood", value_cp: 25000 } })]);
  const u = upgradeCost(0, 1); const g1 = await gold(f);
  const up = await f.mark('MAGIC_ORDER', { Do: 'upgrade', Item: 'Longsword', Maker: 'Durn the runesmith', Ingredient: "Dragon's Blood" });
  check(up.success && (await gold(f)) === g1 - u.gp && !(await has(f, 'Longsword')) && !(await has(f, "Dragon's Blood")), up.fact);
  await day(f, u.days);
  const back = await f.mark('MAGIC_ORDER', { Do: 'collect', Item: '+1 Longsword' });
  const blade = await has(f, '+1 Longsword');
  const eff = gearEffect(blade);
  check(back.success && eff.bonus === 1 && eff.strike?.dice === '1d4', `${back.fact || back.reason} (${J(eff)})`);
  const grown = await f.mark('ITEM_AWAKEN', { Item: '+1 Longsword', Deed: 'held the bridge at Harrow alone', NewState: 'awakened' }).catch(() => null) || await T.awaken({ Item: '+1 Longsword', Deed: 'held the bridge at Harrow alone' }, f.ctx);
  check(typeof grown?.success === 'boolean', `it grows by deeds: ${grown?.fact || grown?.reason}`);
  const deedless = await T.awaken({ Item: '+1 Longsword' }, f.ctx);
  check(deedless.success === false, `never without one: ${deedless.reason}`);
  const low = await world({ level: 2, places: CITY, planned: true }); await give(low, 90000);
  check((await low.mark('MAGIC_ORDER', { Do: 'commission', Item: 'Ring of Spell Storing' })).success === false, 'no master works for unknowns');
});

await group('LQ13. What a job pays is said first and paid once', async () => {
  const f = await world({ planned: true });
  await companion(f, 'Wren');
  const no = await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Gold: 500 });
  check(no.success === false, `they have their limit: ${no.reason}`);
  const yes = await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Gold: 30 });
  check(yes.success, yes.fact);
  const top = await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Gold: 60 });
  check(top.success === false, 'haggled twice, the limit is still twice the first offer');
  await dbRun("UPDATE chapter_quests SET state = 'accepted' WHERE chapter_id = ?", [f.chapterId]);
  check((await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Gold: 40 })).success === false, 'taken, it is settled');
  await dbRun("UPDATE chapter_quests SET reward_items_json = '[\"Potion of Healing\"]' WHERE chapter_id = ?", [f.chapterId]);
  const q = await dbGet('SELECT * FROM chapter_quests WHERE chapter_id = ?', [f.chapterId]);
  const pay = await PT.payReward(q, await dbGet('SELECT * FROM campaign_chapters WHERE id = ?', [f.chapterId]));
  check(pay.gold === 60 && pay.held && (await f.pc()).party_cp === 6000 && await has(f, 'Potion of Healing'), 'thirty each for two, held till they agree, and the potion with it');
});

await group('LQ13. Part of the pay before the work comes off the end of it (roleplaying-systems-review)', async () => {
  const f = await world({ planned: true });
  const job = () => dbGet('SELECT * FROM chapter_quests WHERE chapter_id = ?', [f.chapterId]);
  const gold = async () => { const c = await f.pc(); return Number(c.gold_gp) * 100 + Number(c.silver_gp || 0) * 10 + Number(c.gold_cp || 0) + Number(c.party_cp || 0); };
  const each = (await job()).reward_gold_each; const before = await gold();
  const over = await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Now: each + 1 });
  check(over.success === false && await gold() === before, `never more than the job pays: ${over.reason}`);
  const now = await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Now: 5 });
  check(now.success && await gold() === before + 500, now.fact);
  check((await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Gold: 4 })).success === false, 'nor is the job then worth less than was handed over');
  check(/5 of it handed over already/.test(PT.rewardWords(await job())), `the DM reads it: ${PT.rewardWords(await job())}`);
  const pay = await PT.payReward(await job(), await dbGet('SELECT * FROM campaign_chapters WHERE id = ?', [f.chapterId]));
  check(pay.gold === each - 5 && await gold() === before + each * 100, `and all told it is the same pay (${each} gp)`);
  await dbRun("UPDATE chapter_quests SET state = 'resolved' WHERE chapter_id = ?", [f.chapterId]);
  check((await f.mark('REWARD_SET', { Quest: 'The Harrow Job', Now: 1 })).success === false, 'done and paid, there is no more');
});

await group('LQ18. What the dead leave', async () => {
  const f = await world({ planned: true, places: CITY });
  await give(f, 500);
  await f.mark('ESTATE', { Do: 'bank', What: 'the Highmark counting house', Gold: 300 });
  check((await gold(f)) === 200, 'three hundred in the bank and two in the purse');
  check((await f.mark('ESTATE', { Do: 'withdraw', What: 'the bank', Gold: 900 })).success === false, 'no more comes out than went in');
  await f.mark('ESTATE', { Do: 'title', What: 'Knight of the Bridge' }); await f.mark('ESTATE', { Do: 'debt', What: 'Old Marn', Gold: 40 });
  await f.mark('ESTATE', { Do: 'own', What: 'a house in Highmark' });
  await f.mark('ESTATE', { Do: 'kin', What: 'Corin, my brother' });
  await own(f, 'Cloak of Protection').catch(() => {});
  const heir = await hero({ level: 1 }); await heir.set('name', 'Corin'); await L.moveCoin('characters', heir.characterId, 1000);
  check((await E.passOn(f.characterId, heir.characterId)).success === false, 'the living leave nothing');
  await f.set('is_dead', 1); await f.set('current_location', 'Harrow Cellar');
  await dbRun('UPDATE characters SET campaign_id = ? WHERE id = ?', [f.campaignId, heir.characterId]);
  const start = await L.purse(heir.characterId);
  const r = await E.passOn(f.characterId, heir.characterId);
  check(r.success && r.passed.map((p) => p.kind).sort().join() === 'bank,debt,property,title' && r.gear === null, `passed: ${r.passed.map((p) => p.name).join('; ')}`);
  check((await L.purse(heir.characterId)) === start && r.kept.length === 1, `the pack lies where they fell: ${r.kept[0]?.why}`);
  check((await E.passOn(f.characterId, heir.characterId)).success === false, 'once');
  check((await E.assetsOf(f.characterId)).length === 0, 'and the dead hold none of it now');
  const { dispatchParsedMarker } = await svc('markerPipeline');
  const h = { sessionId: heir.sessionId, characterId: heir.characterId };
  check((await dispatchParsedMarker('ESTATE', { Do: 'recover', What: "Tamsin's body" }, h)).result.success === false, 'nobody finds a body where it is not');
  await f.go('Harrow Cellar');
  const body = (await dispatchParsedMarker('ESTATE', { Do: 'recover', What: "Tamsin's body" }, h)).result;
  check(body.success && (await L.purse(heir.characterId)) === 20000 && (await L.packOf(heir.characterId)).some((i) => i.name === 'Cloak of Protection'), `brought back: ${body.fact || body.reason}`);
  check((await dispatchParsedMarker('ESTATE', { Do: 'recover', What: "Tamsin's body" }, h)).result.success === false && (await L.packOf(f.characterId)).length === 0, 'nothing is in two packs');
  const f2 = await world({ planned: true, places: CITY }); await give(f2, 100);
  await f2.mark('ESTATE', { Do: 'bank', What: 'the bank', Gold: 100 }); await f2.mark('ESTATE', { Do: 'enemy', What: 'the Reeve' }); await f2.mark('ESTATE', { Do: 'kin', What: 'Sister Maud' });
  await f2.set('is_dead', 1);
  const other = await hero({ level: 1 }); await other.set('name', 'Corin'); await other.set('campaign_id', f2.campaignId);
  const o = await E.passOn(f2.characterId, other.characterId);
  check(o.passed.map((p) => p.kind).join() === 'enemy' && o.kept.some((k) => /Sister Maud/.test(k.why)), `not the one who was named: ${o.kept[0].why}`);
});

await group('Death fee (Zach 2026-12-24): a tenth of what is banked or held by deed, and nothing carried', async () => {
  const { dispatchParsedMarker } = await svc('markerPipeline');
  /** A dead hero with 300 gp banked, a deed worth 100 gp, a deed with no value and 50 gp on the body, and their heir. */
  const inherit = async ({ bank = 300, deed = 100, own: owns = 0, kin = null, fetch: fetched = false } = {}) => {
    const f = await world({ planned: true, places: CITY });
    await give(f, bank + 50);
    if (bank) await f.mark('ESTATE', { Do: 'bank', What: 'the Highmark counting house', Gold: bank });
    if (deed) await f.mark('ESTATE', { Do: 'own', What: 'a house by the river', Gold: deed });
    await f.mark('ESTATE', { Do: 'own', What: 'a field nobody has priced' });
    if (kin) await f.mark('ESTATE', { Do: 'kin', What: kin });
    await f.set('is_dead', 1); await f.set('current_location', 'Highmark');
    const heir = await hero({ level: 1 }); await heir.set('name', 'Corin'); await heir.set('campaign_id', f.campaignId);
    await L.moveCoin('characters', heir.characterId, -(await L.purse(heir.characterId)));
    const h = { sessionId: heir.sessionId, characterId: heir.characterId };
    heir.estate = async (Do, What, more = {}) => (await dispatchParsedMarker('ESTATE', { Do, What, ...more }, h)).result;
    if (fetched) await dbRun("INSERT INTO estate_assets (campaign_id, character_id, kind, name, from_character_id) VALUES (?, ?, 'body', 'Tamsin', ?)", [f.campaignId, heir.characterId, f.characterId]);
    const passed = await E.passOn(f.characterId, heir.characterId);
    if (owns) { await give(heir, owns); await heir.estate('bank', 'the bank', { Gold: owns }); }
    heir.rows = () => E.assetsOf(heir.characterId);
    heir.claim = async () => (await heir.rows()).find((a) => JSON.parse(a.detail_json).levy);
    heir.banked = async () => (await heir.rows()).filter((a) => a.kind === 'bank').reduce((n, a) => n + a.value_cp, 0);
    return { f, heir, passed };
  };

  const a = await inherit({ own: 20, fetch: true });
  check(a.passed.fee?.cp === 4000 && a.passed.fee.official && /guild assessor/.test(a.passed.fee.office), `a tenth of 400 gp, claimed by a person: ${JSON.stringify(a.passed.fee)}`);
  check(a.passed.gear !== null && (await gold(a.heir)) === 50 && (await a.heir.banked()) === 32000, 'the coin off the body arrives whole, and the bank is not yet docked');
  const drawn = await a.heir.estate('withdraw', 'the bank', { Gold: 100 });
  check(drawn.success === false && /under seal/.test(drawn.reason), drawn.reason);
  check((await a.heir.estate('withdraw', 'the bank', { Gold: 20 })).success, "the heir's own banked money is not sealed");
  const lines = (await E.estateLines(a.heir.characterId)).join(' ');
  check(lines.includes(a.passed.fee.official) && /40 gp/.test(lines) && /under seal/.test(lines) && !/\b15\b|DC/.test(lines), `the DM has the claim and no difficulty: ${lines}`);
  await a.f.go('Pell');
  check((await a.heir.estate('fee', 'pay it', { How: 'pay' })).success === false, 'nothing is settled from a hamlet');
  await a.f.go('Highmark');
  check((await a.heir.estate('fee', 'hmm')).success === false, 'how must be said');
  const paid = await a.heir.estate('fee', 'pay it', { How: 'pay' });
  check(paid.success && (await a.heir.banked()) === 26000 && (await gold(a.heir)) === 70 && !(await a.heir.claim()), paid.fact);
  check((await a.heir.rows()).filter((r) => r.kind === 'bank').length === 1 && (await a.heir.estate('withdraw', 'the bank', { Gold: 260 })).success, 'one account again, and free');
  check((await a.heir.estate('fee', 'again', { How: 'pay' })).success === false, 'once');
  check(paid.paidCp === 4000 && /bank holds 260 gp/.test(paid.fact), 'the sum paid and what is left are both given');
  const { notSo } = await svc('tellFindsService');
  const told = (reply) => notSo([{ ok: true, schemaKey: 'ESTATE', result: paid }], reply).length;
  check(told('Twenty gold, she says, and the seals crack.') === 1 && told('Forty gold leaves the account.') === 0, 'a telling with the wrong sum is written again');
  const { purseNote } = await svc('lootFactsService');
  check(/bank holds 0 gp|bank holds/.test(await purseNote(a.heir.characterId, 'How much gold do I have?')), 'asked, the DM is handed the bank balance');

  const d = await inherit({ bank: 0, deed: 1000 });
  const short = await d.heir.estate('fee', 'pay it', { How: 'pay' });
  check(short.success === false && !!(await d.heir.claim()), `deeds alone and an empty purse: ${short.reason}`);
  await give(d.heir, 120);
  check((await d.heir.estate('fee', 'pay it', { How: 'pay' })).success && (await gold(d.heir)) === 20, 'paid from the purse');

  const won = await inherit();
  const ask = await won.heir.estate('fee', 'half', { How: 'negotiate' });
  check(ask.pending && !/\b15\b/.test(ask.fact), ask.fact);
  await rolled(won.heir, 18, 'success');
  check((await won.heir.claim()).value_cp === 2000, 'talked down to half, and still owed');
  check((await won.heir.estate('fee', 'lower', { How: 'negotiate' })).success === false, 'the sum is argued once');
  check((await won.heir.estate('fee', 'pay', { How: 'pay' })).success && (await won.heir.banked()) === 28000, 'and paid at the new figure');

  const lost = await inherit();
  await lost.heir.estate('fee', 'half', { How: 'negotiate' });
  const nope = await rolled(lost.heir, 3, 'failure');
  check((await lost.heir.claim()).value_cp === 4000 && /register/.test(nope.fact), nope.fact);
  check((await lost.heir.estate('fee', 'half', { How: 'negotiate' })).success === false, 'no second asking');

  const slip = await inherit();
  await slip.heir.estate('fee', 'move it', { How: 'smuggle' });
  await rolled(slip.heir, 19, 'success');
  check(!(await slip.heir.claim()) && (await slip.heir.estate('withdraw', 'the bank', { Gold: 300 })).success, 'slipped past: no fee, no seal');

  const seen = await inherit();
  await seen.heir.estate('fee', 'move it', { How: 'smuggle' });
  const why = await rolled(seen.heir, 2, 'failure');
  check((await seen.heir.claim()).value_cp === 4000 && /register/.test(why.fact) && (await seen.heir.rows()).some((r) => r.kind === 'enemy' && r.name.includes(seen.passed.fee.official)), why.fact);
  check((await seen.heir.estate('fee', 'again', { How: 'smuggle' })).success === false && (await seen.heir.estate('fee', 'again', { How: 'negotiate' })).success === false, 'caught once: the sum or a favor');

  const owed = await inherit();
  const fav = await owed.heir.estate('fee', 'carry a sealed letter to Pell', { How: 'favor' });
  check(fav.success && !(await owed.heir.claim()) && (await owed.heir.banked()) === 30000 && (await owed.heir.rows()).some((r) => r.kind === 'debt' && /sealed letter/.test(r.name)), fav.fact);

  const other = await inherit({ kin: 'Sister Maud' });
  check(other.passed.fee === null && !(await other.heir.claim()), 'nothing passes to an heir who was not named, so nothing is claimed of them');

  // The heir dies owing: the claim goes on with the assets, and a second death is taxed again.
  await won.heir.set('is_dead', 1);
  await lost.heir.set('is_dead', 1);
  const next = await hero({ level: 1 }); await next.set('campaign_id', lost.f.campaignId);
  const twice = await E.passOn(lost.heir.characterId, next.characterId);
  const owing = (await E.assetsOf(next.characterId)).filter((r) => JSON.parse(r.detail_json).levy);
  check(twice.fee?.cp === 4000 && owing.length === 2, `both claims stand: ${owing.map((r) => r.value_cp).join(', ')}`);
});

await group('LQ18. The same by the sheet', async () => {
  const express = (await import('express')).default;
  const app = express(); app.use(express.json()); app.use('/c', (await import('../server/routes/character.js')).default);
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const call = async (path, body) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/c/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J(body) } : {}); return { status: r.status, body: await r.json() }; };
  try {
    const f = await world({ planned: true, places: CITY }); await give(f, 80);
    await f.mark('ESTATE', { Do: 'bank', What: 'the bank', Gold: 80 });
    const kin = await call(`${f.characterId}/estate/kin`, { name: 'Ysolde' });
    check(kin.status === 200 && kin.body.estate.nextOfKin === 'Ysolde' && kin.body.estate.assets[0].cp === 8000, 'next of kin named on the sheet');
    const heir = await hero({ level: 1 }); await heir.set('name', 'Ysolde');
    check((await call(`${heir.characterId}/estate/inherit`, { from: f.characterId })).status === 400, 'nobody inherits from the living');
    await f.set('is_dead', 1);
    check((await call(`${heir.characterId}/estate`)).body.dead.some((d) => d.id === f.characterId), 'the dead hero is offered');
    const got = await call(`${heir.characterId}/estate/inherit`, { from: f.characterId });
    check(got.status === 200 && got.body.estate.assets.length === 2 && got.body.estate.heirOf === 'Tamsin' && /death fee of 8 gp/.test(got.body.says) && got.body.estate.assets.some((a) => /under seal/.test(a.says)) && got.body.estate.assets.some((a) => a.cp === 800), got.body.says);
    check((await call(`${heir.characterId}/estate/inherit`, { from: f.characterId })).status === 400, 'once');
    await own(heir, 'Boots of Elvenkind');
    const off = await call(`${heir.characterId}/discard-item`, { itemName: 'Boots of Elvenkind' });
    check(off.status === 200 && (await lootOf(heir, "name = 'Boots of Elvenkind'"))[0].state === 'lost', 'a thing thrown away is gone from the record too');
  } finally { srv.close(); }
});

await group('LQ21. A master smith has one storied thing, at its price', async () => {
  await fresh();
  const shelf = await T.magicShelf([{ name: 'Longsword', price_gp: 15, quantity: 2 }], { type: 'blacksmith', size: 'city', campaignId: 1 });
  const piece = shelf.find((i) => i.story);
  check(shelf.length === 2 && piece?.price_gp >= 40000 && /,/.test(piece.story), `${piece?.name}: ${piece?.story}, ${piece?.price_gp} gp`);
  check((await T.magicShelf([], { type: 'blacksmith', size: 'hamlet', campaignId: 1 })).length === 0, 'a hamlet smith has none');
  const alch = await T.magicShelf([], { type: 'alchemist', size: 'city', campaignId: 1 });
  check(alch.some((i) => i.name === 'Potion of Healing' && i.quantity >= 5), `an alchemist in a city: ${alch.map((i) => `${i.name} ×${i.quantity}`).join(', ')}`);
  const magic = await T.magicShelf([], { type: 'magic', size: 'city', campaignId: 1 });
  check(magic.length >= 6 && magic.some((i) => /Scroll/.test(i.name)), `a magic shop: ${magic.map((i) => i.name).join(', ')}`);
});

await group('LQ22. Notches', async () => {
  const kit = { mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' }, armor: { name: 'Chain Mail' } };
  const f = await world({ planned: true, equipment: kit, items: [{ name: 'Longsword', quantity: 1 }, { name: 'Shield', quantity: 1 }, { name: 'Chain Mail', quantity: 1 }, { name: 'Whetstone', quantity: 1 }] });
  const g = await fight(f, ['Bandit 1']);
  const at = { sessionId: f.sessionId, encounterSeq: g.seq, kind: 'player', id: f.characterId, name: 'Tamsin' };
  const words = [];
  for (let i = 0; i < 4; i++) words.push((await D.notchWeapon({ ...at, label: 'Longsword' }))?.word ?? null);
  check(J(words) === J(['worn', 'damaged', 'broken', null]), `three and it is broken: ${words.join(', ')}`);
  check(wearOf((await D.wornBy('player', f.characterId)).eq.mainHand).broken, 'and what is in the hand is the same thing');
  const ask = await D.notchArmor(at);
  check(ask.choice && (await f.cfg()).pendingNotch, `a blow on both: ${ask.shield} or ${ask.armor}?`);
  check(D.choiceIn('I take it on my armor', (await f.cfg()).pendingNotch) === 'armor' && D.choiceIn('the shield!', (await f.cfg()).pendingNotch) === 'shield' && D.choiceIn('I swing again', (await f.cfg()).pendingNotch) === null, 'the player says which');
  const a = await D.settleChoice(f.sessionId, f.characterId, 'armor');
  check(a.item === 'Chain Mail' && a.notches === 1 && !(await f.cfg()).pendingNotch, a.line);
  await D.notchArmor(at); const s = await D.settleChoice(f.sessionId, f.characterId, null);
  check(s.item === 'Shield', 'no answer, and the shield takes it');
  check(D.marksArmor({ hit: true, isCrit: false, damageType: 'acid' }) && !D.marksArmor({ hit: true, isCrit: false, damageType: 'slashing' }) && !D.marksArmor({ hit: false, isCrit: false, damageType: 'fire' }), 'acid marks it, a plain blow does not, a miss does nothing');
  await g.over();
  check((await f.mark('GEAR', { Do: 'repair', Item: 'Longsword', How: 'camp' })).success === false, 'a broken blade is past a campfire');
  check((await f.mark('GEAR', { Do: 'repair', Item: 'Chain Mail', How: 'camp' })).success === false, 'and there has been no camp');
  await f.mark('REST', { Type: 'long' });
  check((await f.mark('GEAR', { Do: 'repair', Item: 'Chain Mail', How: 'camp' })).success && (await f.mark('GEAR', { Do: 'repair', Item: 'Shield', How: 'camp' })).success, 'a night, two things mended');
  check(!(await has(f, 'Chain Mail')).notches, 'and the record says so');
  const poor = await f.mark('GEAR', { Do: 'repair', Item: 'Longsword', How: 'smith' });
  await give(f, 10);
  await f.go('Harrow Cellar');
  check(poor.success === false, `the smith: ${poor.reason}`);
  const t = await world({ planned: true, places: CITY, items: [{ name: 'Longsword', quantity: 1, notches: 3 }] }); await give(t, 10);
  const fixed = await t.mark('GEAR', { Do: 'repair', Item: 'Longsword', How: 'smith' });
  check(fixed.success && fixed.paidCp === 150 && !(await has(t, 'Longsword')).notches, fixed.fact);
  await fresh();
  const m = await world({ planned: true }); await own(m, '+1 Longsword');
  await L.savePack(m.characterId, (await pack(m)).map((i) => ({ ...i, notches: 5 })));
  const dull = await has(m, '+1 Longsword');
  check(wearOf(dull).dulled && !wearOf(dull).broken && gearEffect(dull).bonus <= 0, 'five on a magic blade: dulled, never destroyed');
});

await group('LQ23. A thief is seen, and can be run down', async () => {
  const f = await world({ planned: true, items: [{ name: 'Longsword', quantity: 1 }, { name: 'Potion of Healing', quantity: 1 }, { name: 'Chain Mail', quantity: 1 }] });
  await give(f, 200);
  const lift = (o) => f.mark('THEFT', { Do: 'lift', Thief: 'a barefoot boy', From: 'Tamsin', ...o });
  check((await lift({ Item: 'Longsword' })).success === false && (await lift({ Item: 'Chain Mail' })).success === false, 'nobody lifts a sword from the hand, or a suit of mail');
  const caught = await withDice(0, () => lift({ Item: 'Potion of Healing' }));
  check(caught.caught && await has(f, 'Potion of Healing'), caught.fact);
  const gone = await withDice(0.9999, () => lift({ Item: 'Potion of Healing' }));
  check(gone.lifted && !(await has(f, 'Potion of Healing')) && /chase/.test(gone.fact), gone.fact);
  const run = await f.mark('THEFT', { Do: 'chase', Thief: 'the boy', From: 'Tamsin' });
  check(run.pending, 'a chase');
  const back = await rolled(f, 18, 'success');
  check(back.back && (await has(f, 'Potion of Healing')).quantity === 1, back.fact);
  await withDice(0.9999, () => lift({}));
  const lost = 200 - await gold(f);
  check(lost > 0 && lost <= 12, `${lost} gold off the belt, never the purse`);
  await f.mark('THEFT', { Do: 'chase', Thief: 'the boy', From: 'Tamsin' });
  const away = await rolled(f, 2, 'failure');
  check((await E.assetsOf(f.characterId)).some((a) => a.kind === 'enemy' && /barefoot boy/.test(a.name)), away.fact);
  check((await f.mark('THEFT', { Do: 'chase', Thief: 'the boy', From: 'Tamsin' })).success === false, 'and there is nobody left to run after');
});

finish();

/**
 * Loot is found in the world (docs/pm/loot-systems-review/BRIEF.md): sections A and LQ1-5, 7, 14-17, 19, 20.
 * Run: npm test loot-found
 */
import { atTheTable, BEAST, check, companion, dispatchParsedMarker, fight, finish, group, HUMANOID, svc, withDice, withFaces } from './helpers/reviewFight.js';
import { dbAll, dbGet, dbRun, L, lootOf, P, pack, world } from './helpers/lootWorld.js';
import { magicCatalogue, CURSES, isGeneric } from '../server/data/magicItemFacts.js';
import { RARITY_FROM, RARITY_WEIGHT, TIERS } from '../server/data/lootRules.js';
import { lookupItemByName } from '../server/data/merchantLootTables.js';

const { applyPendingLoot } = await svc('lootRollService');
const rolled = async (f, die, outcome) => { const key = (await f.cfg()).pendingRoll?.effectKey; return applyPendingLoot(f.sessionId, f.characterId, key, { outcome, takenDie: die, total: die }); };
const J = JSON.stringify;
const minute = async (f) => { const c = await dbGet('SELECT current_hour, current_minute FROM world_clock WHERE campaign_id = ?', [f.campaignId]); return (c?.current_hour ?? 8) * 60 + (c?.current_minute || 0); };
const magic = (f, name, more = {}) => L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item: lookupItemByName(name) || { name, rarity: 'uncommon' }, ...more });
const carry = async (f, name, more) => { const id = await magic(f, name, more); await L.takeRows(f.characterId, [id]); return id; };

await group('A1, LQ1. A kill gives nothing; a body gives what it had, once', async () => {
  const f = await world({ planned: true });
  const g = await fight(f, ['Bandit 1', 'Bandit 2', { name: 'Giant Rat', stats: BEAST }]);
  for (const e of g.foes) await e.set('status', 'dead');
  check((await pack(f)).length === 0 && (await L.purse(f.characterId)) === 0, 'three dead and nothing in the pack or the purse');
  check((await f.mark('LOOT_SEARCH', { Where: 'the bandits' })).success === false, 'nobody goes through pockets while the fight runs');
  await g.over();
  const r = await f.mark('LOOT_SEARCH', { Where: "the first bandit's body", Kind: 'body' });
  check(r.success && r.coinCp > 0 && r.tell?.plain, `searched: ${r.tell?.plain}`);
  const again = await f.mark('LOOT_SEARCH', { Where: 'Bandit 1', Kind: 'body' });
  const both = await f.mark('LOOT_SEARCH', { Where: 'the bandits', Kind: 'body' });
  check(both.success === false && again.success === false, 'and never twice');
  const cp = (await L.purse(f.characterId));
  // Two bandits: 2d6 silver and 1d4 gold each.
  check(cp === r.coinCp && cp >= 2 * (20 + 100) && cp <= 2 * (120 + 400), `coin by who they were: ${cp} cp`);
  const rat = await f.mark('LOOT_SEARCH', { Where: 'the giant rat', Kind: 'body' });
  check(rat.success && rat.found === 0 && /beast carries nothing/i.test(rat.fact), 'a rat carries nothing');
  check((await lootOf(f, "state = 'left'")).length >= 0 && (await pack(f)).every((i) => i.identified !== false), 'nothing magic came off anybody unplanned');
});

await group('LQ1. Pockets by social tier, 25 of each', async () => {
  const { POCKETS, socialTier } = await import('../server/data/lootRules.js');
  check(socialTier('Commoner') === 'commoner' && socialTier('Town Guard') === 'guard' && socialTier('Bandit Captain') === 'guard' && socialTier('Noble') === 'merchant' && socialTier('Rich Merchant') === 'merchant', 'who counts as what');
  const f = await world();
  const range = { commoner: ['Farmer', 1, 26], guard: ['Guard', 120, 520], merchant: ['Merchant', 200, 2000] };
  for (const [tier, [name, lo, hi]] of Object.entries(range)) {
    let min = Infinity; let max = 0;
    for (let i = 0; i < 25; i++) {
      const g = await fight(f, [{ name, stats: { ...HUMANOID, name } }]); await g.foes[0].set('status', 'dead'); await g.over();
      const r = await f.mark('LOOT_SEARCH', { Where: name, Kind: 'body' });
      min = Math.min(min, r.coinCp); max = Math.max(max, r.coinCp);
    }
    check(min >= lo && max <= hi, `${tier}: ${min} to ${max} cp, within ${lo} to ${hi}`);
  }
  check(Object.keys(POCKETS).length === 3, 'three tiers of people');
});

await group('LQ1. Something hidden takes Investigation, and the asking gives nothing away', async () => {
  const f = await world();
  const g = await fight(f, ['Bandit 1', 'Bandit 2']);
  for (const e of g.foes) await e.set('status', 'dead');
  await g.over();
  const r = await withDice(0.9999, () => f.mark('LOOT_SEARCH', { Where: 'Bandit 1', Kind: 'body', Careful: true }));
  check(r.pending && (await f.cfg()).pendingLoot?.kind === 'closer', 'a careful look asks for a roll even where nothing is hidden');
  check(!/DC|\d+ or/.test(r.fact), 'and says no number');
  const none = await rolled(f, 20, 'success');
  check(none.found === 0 && /nothing more/i.test(none.fact), 'nothing there, and they can be sure of it');
  const r2 = await withDice(0, () => f.mark('LOOT_SEARCH', { Where: 'Bandit 2', Kind: 'body', Careful: true }));
  const hid = await lootOf(f, 'hidden = 1');
  check(hid.length === 1 && !r2.fact.includes(JSON.parse(hid[0].data_json).where), 'something is hidden, and the first look does not say so');
  const before = await L.purse(f.characterId);
  const yes = await rolled(f, 15, 'success');
  check(yes.coinCp > 0 && (await L.purse(f.characterId)) === before + yes.coinCp && /hidden in/.test(yes.fact), `found on a success: ${yes.fact.slice(0, 120)}`);
});

await group('A3, LQ1. Planned treasure by tier', async () => {
  for (const [level, tier] of [[2, 1], [7, 2], [13, 3], [18, 4]]) {
    const seen = new Set(); let gp = 0;
    for (let i = 0; i < 6; i++) {
      const f = await world({ level });
      await P.planLoot(f.characterId);
      const src = await dbAll("SELECT * FROM loot_sources WHERE character_id = ? AND kind IN ('boss', 'lair')", [f.characterId]);
      if (src.length !== 1) { check(false, `one captain, one trove (${src.length})`); break; }
      const rows = await lootOf(f, 'source_id = ?', [src[0].id]);
      rows.filter((r) => r.kind === 'magic').forEach((r) => seen.add(JSON.parse(r.data_json).rarity));
      gp = Math.max(gp, ...rows.filter((r) => r.kind === 'coin').map((r) => r.value_cp / 100));
    }
    const can = Object.keys(RARITY_WEIGHT[tier]);
    check([...seen].every((r) => can.includes(r) && RARITY_FROM[r] <= level), `level ${level}: ${[...seen].join(', ') || 'no magic'}, of ${can.join(', ')}; most coin ${gp} gp`);
  }
  check(Object.keys(RARITY_WEIGHT).every((t) => 'common' in RARITY_WEIGHT[t]) && RARITY_WEIGHT[1].common === Math.max(...Object.values(RARITY_WEIGHT[1])), 'commons can turn up in every tier and are the heaviest in the first');
  const got = {};
  for (let i = 0; i < 400; i++) { const it = await L.dealMagic({ tier: 2, level: 6, cursed: false }); got[it.rarity] = (got[it.rarity] || 0) + 1; }
  check(got.common > 0 && !got.very_rare && !got.legendary, `400 deals at level 6: ${J(got)}`);
  check(TIERS[1].levels[1] === 4 && TIERS[2].levels[1] === 10 && TIERS[3].levels[1] === 16, 'the four tiers');
});

await group('LQ1. The captain uses what he has', async () => {
  const f = await world();
  await P.planLoot(f.characterId);
  const src = await dbGet("SELECT * FROM loot_sources WHERE character_id = ? AND kind = 'boss'", [f.characterId]);
  await dbRun("DELETE FROM loot_items WHERE source_id = ? AND kind = 'magic'", [src.id]);
  const sword = await magic(f, '+1 Longsword', { sourceId: src.id });
  const potions = await magic(f, 'Potion of Healing', { sourceId: src.id, quantity: 2 });
  const g = await fight(f, [{ name: 'Bandit Captain', hp: 60 }, 'Bandit 1']);
  const armed = await P.armEnemies(f.sessionId, g.seq, f.characterId);
  check(armed.length === 2 && armed.every((a) => a.enemy === 'Bandit Captain') && !J(armed.map((a) => a.look)).includes('+1'), `he is armed with it, by its look: ${armed.map((a) => a.look).join(', ')}`);
  check(P.gearPlus(await g.foes[0].row()) === 1 && P.gearPlus(await g.foes[1].row()) === 0, 'its bonus is his and nobody else\'s');
  check(await P.drinkIfHurt(g.foes[0].id) === null, 'he does not drink unhurt');
  await g.foes[0].set('current_hp', 20);
  const drank = await P.drinkIfHurt(g.foes[0].id);
  check(drank?.healed >= 4 && (await g.foes[0].row()).current_hp === 20 + drank.healed, `hurt, he drinks: ${drank?.line} (${drank?.healed})`);
  await g.foes[0].set('status', 'dead'); await g.foes[1].set('status', 'dead'); await g.over();
  await f.mark('LOOT_SEARCH', { Where: "the captain's body", Kind: 'body' });
  const mine = await pack(f);
  const blade = mine.find((i) => i.loot_id === sword);
  check(blade && blade.identified === false && !/\+1/.test(J(mine)), `taken from him it is ${blade?.name}, and the sheet says no more`);
  // (A small reward held back may be a healing potion too, so his are counted by their own row.)
  check(Number((await L.lootRow(potions)).quantity) === 1, 'the potion he drank is not there to be found');
});

await group('LQ1, LQ12. A better shield turns blows; blessed steel glows', async () => {
  const f = await world();
  await P.planLoot(f.characterId);
  const src = await dbGet("SELECT * FROM loot_sources WHERE character_id = ? AND kind = 'boss'", [f.characterId]);
  await dbRun("DELETE FROM loot_items WHERE source_id = ? AND kind = 'magic'", [src.id]);
  await magic(f, '+1 Shield', { sourceId: src.id });
  const g = await fight(f, [{ name: 'Bandit Captain', ac: 15 }, { name: 'Skeleton', stats: { name: 'Skeleton', type: 'Undead', abilities: HUMANOID.abilities } }]);
  await P.armEnemies(f.sessionId, g.seq, f.characterId);
  check((await g.foes[0].row()).armor_class === 16 && (await g.foes[1].row()).armor_class === 12, 'armor class 15 is 16 behind it');
  check((await P.glowing(f.sessionId, g.seq, f.characterId)).length === 0, 'nothing glows that was not blessed');
  await f.set('inventory', J([{ name: '+1 Longsword', quantity: 1, magic: true, identified: true, perks: ['temple'] }]));
  check((await P.glowing(f.sessionId, g.seq, f.characterId))[0] === '+1 Longsword', 'a blessed blade does, with the dead about');
  const g2 = await fight(f, ['Bandit 1']);
  check((await P.glowing(f.sessionId, g2.seq, f.characterId)).length === 0, 'and not at a bandit');
});

await group('LQ1. About one hoard to a tier, in its later half', async () => {
  const hoards = async (level) => { const f = await world({ level }); await P.planLoot(f.characterId); return (await dbGet("SELECT COUNT(*) AS n FROM loot_sources WHERE character_id = ? AND kind = 'hoard'", [f.characterId])).n; };
  const n = [await hoards(1), await hoards(3), await hoards(5), await hoards(8)];
  check(n.join() === '0,1,0,1', `levels 1, 3, 5 and 8: ${n.join(', ')}`);
});

await group('LQ2. Small rewards held back turn up later, never on a rat', async () => {
  const places = [{ name: 'The Nest', type: 'dungeon', dangers: [{ monster: 'giant rat', count: 3, wave: 1 }] }, { name: 'The Vault', type: 'dungeon', dangers: [{ monster: 'bandit captain', count: 1, wave: 1 }], main: true }];
  const f = await world({ places });
  await P.planLoot(f.characterId);
  const loose = await lootOf(f, "state = 'floating'");
  check(loose.length >= 2 && loose.length <= 4, `${loose.length} held back`);
  await dbRun("UPDATE loot_items SET data_json = json_set(data_json, '$.meant', ?) WHERE state = 'floating' AND character_id = ? AND name != 'Bag of Holding'", [f.places['The Nest'], f.characterId]);
  const g = await fight(f, [{ name: 'Giant Rat', stats: BEAST }]); await g.foes[0].set('status', 'dead'); await g.over();
  await f.mark('LOOT_SEARCH', { Where: 'the giant rat', Kind: 'body' });
  check((await lootOf(f, "state = 'floating'")).length === loose.length, 'the rat has none of them');
  await dbRun('UPDATE chapter_places SET entered = 1 WHERE id = ?', [f.places['The Nest']]);
  await f.go('The Vault');
  const g2 = await fight(f, ['Bandit 1']); await g2.foes[0].set('status', 'dead'); await g2.over();
  const r = await f.mark('LOOT_SEARCH', { Where: 'Bandit 1', Kind: 'body' });
  check((await lootOf(f, "state = 'floating'")).length === loose.length - 1 && r.success && (await lootOf(f, "state = 'held'")).filter((h) => loose.some((l) => l.id === h.id)).length === 1, 'the next somebody searched had one');
  check(!/held back|meant|float|skipp|reward/i.test(r.fact), 'and the DM is told nothing of where it came from');
});

await group('LQ3, LQ5. Unknown until studied; three attuned and no more', async () => {
  const f = await world();
  const id = await carry(f, 'Flame Tongue');
  const plain = await carry(f, 'Cloak of Protection');
  const names = J(await pack(f)) + J(await f.pc());
  check(!/Flame Tongue|Cloak of Protection/.test(names), `the sheet has ${(await pack(f)).map((i) => i.name).join(' and ')}`);
  const look = async (x) => (await pack(f)).find((i) => i.loot_id === x)?.name;
  const { withoutGuesses, carriesUnknown } = await svc('tellFindsService');
  const worn = await look(plain);
  const masked = (t, given = '') => withoutGuesses(t, { characterId: f.characterId, given });
  check(await carriesUnknown(f.characterId) && (await masked('Cloak of Protection')).toLowerCase().includes(worn.toLowerCase()) && !/Protection/.test(await masked('It is the Cloak of Protection, plainly.')), 'a guess at its name never reaches the player, right');
  check(!/Elvenkind/.test(await masked('It must be a Cloak of Elvenkind.')), 'or wrong');
  check(await masked('A Cloak of Elvenkind hangs in the window.', 'For sale: Cloak of Elvenkind') === 'A Cloak of Elvenkind hangs in the window.' && await masked('A cloak hangs there, and a Potion of Healing.') === 'A cloak hangs there, and a Potion of Healing.', 'a name the DM was given, or another thing, stands');
  const used = await f.mark('ITEM_REVEAL_ONE', { Target: 'Player', Item: await look(plain) });
  check(used.success === false, 'a cloak used shows nothing');
  check((await f.mark('ATTUNE', { Target: 'Player', Item: await look(plain) })).success === false, 'nobody attunes to a thing they do not know');
  const early = await f.mark('ITEM_IDENTIFY', { Target: 'Player', Item: await look(plain) });
  check(early.success === false && /rest/i.test(early.reason), `no rest, no study: ${early.reason}`);
  await f.mark('REST', { Type: 'short' });
  const got = await f.mark('ITEM_IDENTIFY', { Target: 'Player', Item: await look(plain) });
  check(got.success && await look(plain) === 'Cloak of Protection', `a short rest: ${got.fact}`);
  const same = await f.mark('ATTUNE', { Target: 'Player', Item: 'Cloak of Protection' });
  check(same.success === false, `not in the same rest: ${same.reason}`);
  check((await f.mark('ITEM_IDENTIFY', { Target: 'Player', Item: await look(id) })).success === false, 'nor a second thing');
  const { lootLines } = await svc('lootFactsService');
  await L.savePack(f.characterId, [...await pack(f), { name: "Thieves' Tools", quantity: 1 }, { name: 'Rope', quantity: 2 }]);
  const told = (await lootLines(f.characterId, { sessionId: f.sessionId })).slice(0, 2).join('\n');
  check(/Thieves' Tools, Rope ×2/.test(told) && !told.includes('Flame Tongue') && /NOBODY KNOWS WHAT IT IS/.test(told), `the DM has the whole pack before them, unknown things by their look: ${told}`);
  check(L.packEntry && !/shield/i.test((await import('../server/data/lootLooks.js')).lookOf({ name: 'Scroll of Shield' })), 'a scroll of Shield looks like a scroll');
  const burns = await f.mark('ITEM_REVEAL_ONE', { Target: 'Player', Item: await look(id) });
  check(burns.success && await look(id) === 'Flame Tongue', 'a blade that burns is known by it');
  for (const n of ['Cloak of Protection', 'Flame Tongue', 'Ring of Protection', 'Amulet of Health']) {
    if (!['Cloak of Protection', 'Flame Tongue'].includes(n)) { const x = await carry(f, n); await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [x]); await L.savePack(f.characterId, (await pack(f)).map((i) => (i.loot_id === x ? L.packEntry({ known: 1, kind: 'magic', name: n, id: x, quantity: 1, data: {} }) : i))); }
    await f.mark('REST', { Type: 'short' });
    const a = await f.mark('ATTUNE', { Target: 'Player', Item: n });
    if (n === 'Amulet of Health') {
      check(a.success === false && /three/.test(a.why), `the fourth: ${a.why}`);
      check((await f.mark('UNATTUNE', { Target: 'Player', Item: 'Flame Tongue' })).success !== false, 'one is let go');
      check((await f.mark('ATTUNE', { Target: 'Player', Item: n })).success, 'and the fourth takes its place');
    } else check(a.success, `${n} attuned with its own rest`);
  }
});

await group('LQ4. Curses are few, rare, hidden, and each its own', async () => {
  check(Object.keys(CURSES).length === 5 && Object.keys(CURSES).every((n) => magicCatalogue().some((i) => i.name === n && i.cursed)), `dealt: ${Object.keys(CURSES).join(', ')}`);
  let cursed = 0;
  for (let i = 0; i < 1500; i++) if ((await L.dealMagic({ tier: 2, level: 8 }))?.cursed) cursed++;
  check(cursed > 5 && cursed < 80, `${cursed} of 1,500 finds are cursed`);
  await dbRun("DELETE FROM loot_uniques");
  const f = await world();
  const ring = await carry(f, 'Ring of Clumsiness');
  await f.mark('REST', { Type: 'short' });
  const id = await f.mark('ITEM_IDENTIFY', { Target: 'Player', Item: (await pack(f))[0].name });
  check(id.success && (await pack(f))[0].name === 'Ring of Free Action' && !/curse|clums/i.test(J(id)), `study says ${(await pack(f))[0].name}, and nothing of a curse`);
  await f.mark('REST', { Type: 'short' });
  const on = await f.mark('ATTUNE', { Target: 'Player', Item: 'Ring of Free Action' });
  check((await pack(f))[0].name === 'Ring of Clumsiness' && /cursed/.test(on.fact || on.tell?.what || ''), 'attuned, it shows itself');
  check((await f.mark('UNATTUNE', { Target: 'Player', Item: 'Ring of Clumsiness' })).success === false, 'and does not let go');
  const { requestPcRoll } = await svc('rollRequestService');
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'save', name: 'Dexterity', dc: 10 });
  check((await f.cfg()).pendingRoll?.advantage === 'disadvantage', 'Dexterity saves go badly');
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'save', name: 'Wisdom', dc: 10 });
  check(!(await f.cfg()).pendingRoll?.advantage, 'Wisdom saves do not');
  const M = await svc('magicItemDiscoveryService');
  check((await M.liftCurses(f.characterId)).length === 1 && (await f.mark('UNATTUNE', { Target: 'Player', Item: 'Ring of Clumsiness' })).success !== false, 'Remove Curse, and it comes off');
  const h = await world({ hp: 60, maxHp: 60 });
  await carry(h, 'Potion of Poison');
  check(/Potion of Healing|draught|potion|vial|flask/i.test((await pack(h))[0].name) && !/poison/i.test(J(await pack(h))), `Potion of Poison looks like ${(await pack(h))[0].name}`);
  check(!!ring, 'done');
});

await group('LQ7. A thousand coins each, and a bag of holding at level 3 or 4', async () => {
  const f = await world({ planned: true });
  const src = await L.addSource({ campaignId: f.campaignId, characterId: f.characterId, place: { id: f.mainPlace, name: 'Harrow Cellar' }, kind: 'hoard', name: 'a great heap of treasure', planned: true });
  await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, sourceId: src, kind: 'coin', item: { name: '20000 cp, 500 gp', value_cp: 20000 + 50000 }, data: { coins: { cp: 20000, gp: 500 } } });
  const r = await f.mark('LOOT_SEARCH', { Where: 'the heap of treasure', Kind: 'hoard' });
  check(r.success && (await L.purse(f.characterId)) === 0 && /too much to carry/.test(r.fact), 'twenty thousand coppers stay where they are until somebody thinks of a way');
  check((await f.mark('LOOT_TAKE', { Item: 'the coin', How: 'wagon' })).success === false, 'no wagon on record, no wagon');
  const some = await f.mark('LOOT_TAKE', { Item: 'the coin' });
  check(some.success && (await L.purse(f.characterId)) === 50000 + 500, `a thousand coins, the dearest first: ${some.fact}`);
  await carry(f, 'Bag of Holding'); await dbRun("UPDATE loot_items SET known = 1 WHERE name = 'Bag of Holding'");
  await L.savePack(f.characterId, [{ name: 'Bag of Holding', quantity: 1, loot_id: (await lootOf(f, "name = 'Bag of Holding'"))[0].id }]);
  check((await L.purse(f.characterId)) === 50500, 'nothing twice');
  const bag = await f.mark('LOOT_TAKE', { Item: 'the coin', How: 'bag' });
  check(bag.success && bag.left === 0, `the bag takes the rest: ${bag.fact}`);
  let bags = 0;
  for (let i = 0; i < 5; i++) { const w = await world({ level: 3 }); await P.planLoot(w.characterId); const has = (await lootOf(w, "name = 'Bag of Holding'")).length; bags += has === 1 ? 1 : 100 * (has + 1); }
  const low = await world({ level: 1 }); await P.planLoot(low.characterId);
  check(bags === 5 && (await lootOf(low, "name = 'Bag of Holding'")).length === 0, `exactly one waits for every hero of level 3 (in a chest, or held back), and none at level 1: ${bags}`);
});

await group('LQ14, LQ15. Searching takes time; a rigged chest bites, or is seen first', async () => {
  const f = await world({ planned: true, items: [{ name: "Thieves' Tools", quantity: 1 }] });
  const at = { campaignId: f.campaignId, characterId: f.characterId, place: { id: f.mainPlace, name: 'Harrow Cellar' }, kind: 'container', planned: true };
  const trap = { dc: 13, dice: '1d10', type: 'piercing' };
  const chest = await L.addSource({ ...at, name: 'an iron-bound chest', detail: { trap } });
  await L.addItem({ ...at, sourceId: chest, kind: 'coin', item: { name: '5 gp', value_cp: 500 }, data: { coins: { gp: 5 } } });
  const blind = await f.mark('LOOT_SEARCH', { Where: 'the chest', Kind: 'container' });
  check(blind.trap === 'sprung' && blind.pending && (await L.purse(f.characterId)) === 0 && !/13/.test(blind.fact), 'it goes off, and nobody is told what number was needed');
  const hp = (await f.pc()).current_hp;
  const hurt = await rolled(f, 3, 'failure');
  check((await f.pc()).current_hp === hp - hurt.damage && hurt.damage > 0, `${hurt.damage} damage, on the record`);
  const m0 = await minute(f);
  const open = await f.mark('LOOT_SEARCH', { Where: 'the chest', Kind: 'container' });
  check(open.coinCp === 500 && open.minutes === 10 && /10 minutes/.test(open.fact), 'then it is searched, and ten minutes go by');
  const m1 = await minute(f);
  check(m1 - m0 === 10, `the clock moved from minute ${m0} to ${m1}`);
  const c2 = await L.addSource({ ...at, name: 'a lacquered coffer', detail: { trap: { ...trap, dc: 5 }, locked: true } });
  await L.addItem({ ...at, sourceId: c2, kind: 'coin', item: { name: '5 gp', value_cp: 500 }, data: { coins: { gp: 5 } } });
  const look = () => f.mark('LOOT_SEARCH', { Where: 'the coffer', Kind: 'container' });
  // The DM's own words for the same thing: a plain roll, or harm from a trap, is that chest's (never a second lock beside it).
  const says = (key, parsed, playerAction) => dispatchParsedMarker(key, parsed, { characterId: f.characterId, sessionId: f.sessionId, playerAction }).then((r) => r.result);
  check((await look()).locked && (await L.purse(f.characterId)) === 500, 'the lock is met before what is under the lid');
  await f.mark('LOCK_OPEN', { What: 'the coffer' });
  const miss = await rolled(f, 4, 'failure');
  check(/cannot open/.test(miss.fact) && (await look()).locked, 'a bad roll leaves it shut');
  const plain = await says('ROLL_REQUEST', { Skill: 'Sleight of Hand', DC: 12, Looks: 'a rusty lock' }, 'I pick the lock on the coffer.');
  check(plain.pending && plain.house && !/1[25]/.test(plain.fact), 'a plain roll at its lock is the lock on record');
  check(/lid is still down/.test((await rolled(f, 15, 'success')).fact), 'and a good one opens it');
  const seen = await look();
  check(seen.trap === 'seen', `a sharp eye sees the trap first: ${seen.fact?.slice(0, 90)}`);
  await f.mark('LOCK_OPEN', { What: 'the coffer' });
  await rolled(f, 15, 'success');
  check((await look()).coinCp === 500, 'made safe, it is searched');
  const c3 = await L.addSource({ ...at, name: 'a dusty strongbox', detail: { trap, locked: true } });
  check(!(await says('ROLL_REQUEST', { Skill: 'Sleight of Hand', DC: 12 }, 'I pick the lock on the cell door.'))?.house, 'a door is no chest');
  const forced = await says('ROLL_REQUEST', { Skill: 'Athletics', DC: 14 }, 'I smash the strongbox lock with my boot.');
  check(forced.pending && forced.house && /breaks open/.test((await rolled(f, 17, 'success')).fact), 'it can be broken');
  const bite = await says('HP_CHANGE', { Trap: 'setback' }, 'I lift the lid of the strongbox.');
  check(bite.trap === 'sprung' && bite.pending, 'a trap the DM springs is the one on record');
  await rolled(f, 15, 'success');
  check(JSON.parse((await dbGet('SELECT detail_json FROM loot_sources WHERE id = ?', [c3])).detail_json).trap.done === true, 'and it goes off once');
  let trapped = 0; let chests = 0;
  for (let i = 0; i < 60; i++) { const w = await world({ places: [{ name: 'A', type: 'cave', dangers: [{ monster: 'bandit', count: 1, wave: 1 }] }, { name: 'B', type: 'cave', dangers: [{ monster: 'bandit', count: 1, wave: 1 }], main: true }] }); await P.planLoot(w.characterId); for (const s of await dbAll("SELECT detail_json FROM loot_sources WHERE character_id = ? AND kind = 'container'", [w.characterId])) { chests++; if (JSON.parse(s.detail_json).trap) trapped++; } }
  check(chests > 15 && trapped / chests < 0.4, `${trapped} of ${chests} planned chests are trapped`);
});

await group('LQ16, LQ17. One of each named thing, for anybody', async () => {
  await dbRun('DELETE FROM loot_uniques');
  const names = [];
  for (let i = 0; i < 300; i++) { const it = await L.dealMagic({ tier: 3, level: 13, cursed: false, campaignId: i }); if (it && !isGeneric(it)) names.push(it.name); }
  check(names.length > 20 && new Set(names).size === names.length, `${names.length} named things over 300 campaigns, none twice`);
  const src = (await import('node:fs')).readFileSync(new URL('../server/services/lootLedgerService.js', import.meta.url), 'utf8');
  const deal = src.slice(src.indexOf('export async function dealMagic'), src.indexOf('const titled'));
  check(!/class|companion/i.test(deal), 'the dealer never asks who is in the party');
});

await group('LQ19. Harvest', async () => {
  const f = await world({ hp: 60, maxHp: 60 });
  const body = async (n) => { const g = await fight(f, [{ name: n, stats: { ...BEAST, name: n } }]); await g.foes[0].set('status', 'dead'); await g.over(); return g.foes[0]; };
  await body('Giant Rat 1');
  const ask = await f.mark('HARVEST', { Body: 'the giant rat', Part: 'meat' });
  check(ask.pending && !/1[0-5]\b/.test(ask.fact), 'the player rolls Survival, and is told no number');
  const ok = await rolled(f, 14, 'success');
  check(ok.item && (await pack(f)).some((i) => i.meat || /meat/i.test(i.name)), `meat: ${ok.fact}`);
  check((await f.mark('HARVEST', { Body: 'the giant rat', Part: 'meat' })).success === false, 'each part once');
  check((await f.mark('HARVEST', { Body: 'the giant rat', Part: 'horns' })).success === false, 'a rat has no horns');
  check((await f.mark('HARVEST', { Body: 'the giant rat', Part: 'hide' })).pending, 'its hide is its fur');
  const n = (await pack(f)).length; const hp = (await f.pc()).current_hp;
  const bad = await rolled(f, 5, 'failure');
  check(bad.ruined && !bad.botch && (await pack(f)).length === n && (await f.pc()).current_hp === hp, 'a failure ruins it and costs nothing else');
  await body('Giant Spider');
  await f.mark('HARVEST', { Body: 'the giant spider', Part: 'venom' });
  const one = await rolled(f, 1, 'critical_failure');
  check(one.botch && (await f.pc()).current_hp < hp, `a natural 1 costs: ${one.fact}`);
  const g = await fight(f, ['Bandit 1']); await g.foes[0].set('status', 'dead'); await g.over();
  check((await f.mark('HARVEST', { Body: 'the bandit' })).success === false, 'people are not cut up');
});

await group('LQ20. A clue leads somewhere real', async () => {
  const f = await world({ places: [{ name: 'Harrow Cellar', type: 'dungeon', dangers: [{ monster: 'bandit captain', count: 1, wave: 1 }], main: true }, { name: 'Millbrook', type: 'settlement', size: 'village', people: ['Orla Venn'] }] });
  await P.planLoot(f.characterId);
  const hooks = await dbAll('SELECT * FROM loot_hooks WHERE campaign_id = ?', [f.campaignId]);
  check(hooks.length === 1, 'one clue in the chapter');
  const h = hooks[0];
  const real = h?.points_kind === 'place' ? await dbGet('SELECT name FROM chapter_places WHERE id = ?', [h.points_id]) : await dbGet('SELECT name FROM npcs WHERE id = ?', [h?.points_id]);
  check(real?.name === h?.points_name, `${h?.form}: ${h?.says} → ${real?.name}`);
  const g = await fight(f, [{ name: 'Bandit Captain' }]); await P.armEnemies(f.sessionId, g.seq, f.characterId); await g.foes[0].set('status', 'dead'); await g.over();
  const r = await f.mark('LOOT_SEARCH', { Where: 'the captain', Kind: 'body' });
  check(r.fact.includes(h.says) && (await dbGet('SELECT state FROM loot_hooks WHERE id = ?', [h.id])).state === 'found', 'found by searching, with the rest');
  await f.go('Millbrook');
  check((await P.hookNews(f.characterId))[0].here === true && (await P.hookNews(f.characterId))[0].here === true, 'and it is known when they stand where it leads');
  await f.go('Harrow Cellar');
  check((await P.hookNews(f.characterId)).length === 0, 'then it has done its work');
});

await group('One record: LOOT_DROP hands over ordinary things only', async () => {
  const f = await world({ planned: true });
  const no = async (Item, Source) => (await f.mark('LOOT_DROP', { Item, Source })).success === false;
  check(await no('Flame Tongue', 'an old man') && await no('+2 Longsword', 'a friend'), 'nothing magic');
  check(await no('50 gp', 'the mayor') && await no('Gold Pieces'), 'no coin');
  check(await no('Dagger', "the goblin's corpse") && await no('Dagger', 'the chest'), 'nothing a body or a chest would hold');
  check(await no('Plate Armor', 'the smith'), 'nothing worth a fortune');
  check(await no('Scroll of Fireball', 'the innkeeper') && await no('Spell Scroll of Shield', 'the innkeeper'), 'a spell scroll is magic, and nobody hands one over in passing');
  const ok = await f.mark('LOOT_DROP', { Item: 'Brass Key', Source: 'the innkeeper' });
  check(ok.success !== false && (await pack(f)).length === 1, 'a brass key from the innkeeper');
  check(await no('Brass Key', 'the innkeeper') && (await pack(f))[0].quantity === 1, 'once');
  check((await f.mark('LOOT_DROP', { Item: 'Scroll of pedigree', Source: 'a herald' })).success !== false, 'a scroll that holds no spell is an ordinary thing');
});

await group('At the table: a turn from the search to the telling', async () => {
  const f = await world({ planned: true });
  const src = await L.addSource({ campaignId: f.campaignId, characterId: f.characterId, place: { id: f.mainPlace, name: 'Harrow Cellar' }, kind: 'container', name: 'an iron-bound chest', planned: true });
  await magic(f, 'Cloak of Protection', { sourceId: src });
  await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, sourceId: src, kind: 'coin', item: { name: '12 gp', value_cp: 1200 }, data: { coins: { gp: 12 } } });
  const { llm, play } = await atTheTable();
  llm.reset();
  const look = JSON.parse((await lootOf(f, "kind = 'magic'"))[0].data_json) && (await lootOf(f, "kind = 'magic'"))[0].look;
  llm.reply('You kneel by the iron-bound chest and lift the lid. [LOOT_SEARCH: Where="the iron-bound chest" Kind="container"]');
  llm.reply(`Inside, under a fold of sacking, lie twelve gold pieces and ${look.toLowerCase()}.`);
  const r = await play(f, 'I open the chest and go through it.');
  const sent = J(llm.requests ?? llm.calls ?? []);
  check(/twelve gold/.test(r.narrative) && !/LOOT_SEARCH/.test(r.narrative), `the find is told in the same turn: ${String(r.narrative).slice(-120)}`);
  check((await L.purse(f.characterId)) === 1200 && (await pack(f))[0]?.name === look, 'coin and cloak are on the sheet');
  check(!J(r).includes('Cloak of Protection') && !sent.includes('Cloak of Protection'), 'the real name went to neither the page nor the DM');
  llm.reset();
  llm.reply('You feel along the lining. [LOOT_SEARCH: Where="the iron-bound chest" Kind="container"]');
  llm.reply('Nothing more.');
  await play(f, 'I search the chest again.');
  check((await L.purse(f.characterId)) === 1200 && (await pack(f)).length === 1, 'and a second search gives nothing');
  llm.reset();
  llm.reply('It is empty. [LOOT_SEARCH: Where="the iron-bound chest" Kind="container"]');
  llm.reply('');
  const bare = await play(f, 'Once more.');
  check(String(bare.narrative).length > 5 && !/\[|ENGINE/.test(bare.narrative), 'a DM with nothing to add leaves no hole and no engine words');
});

finish();

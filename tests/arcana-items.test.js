// arcana-items-creatures (Zach 2026-12-27): the 47 items of Arcana Unleashed, where they are dealt,
// what each does when it is used, and the two artifacts nobody can buy, order or be dealt.
import { check, companion, fight, finish, group, svc, withDice, withFaces } from './helpers/reviewFight.js';
import { dbAll, dbGet, dbRun, L, lootOf, P, pack, world } from './helpers/lootWorld.js';

const { ARCANA_ITEMS, ARTIFACTS, arcanaItem, powersOf } = await import('../server/data/arcanaItems.js');
const T = await import('../server/data/merchantLootTables.js');
const { CURSES, magicCatalogue } = await import('../server/data/magicItemFacts.js');
const { worthCp } = await import('../server/data/lootRules.js');
const { lookupSpell } = await import('../server/data/spellCatalog.js');
const I = await svc('arcanaItemService');
const Facts = await svc('lootFactsService');
const A = await svc('activeSpellService');
const { settleReactionDie, currentReactionDie } = await svc('playerReactionDiceService');
const { spendOnDice, spendHint } = await svc('diceSpendService');
const { advanceTimeForSession } = await svc('restTimeService');
const { requestPcRoll, rollForNpc } = await svc('rollRequestService');
const { getConditions, addCondition } = await svc('conditionService');
const { checkSpellComponents } = await svc('spellComponentService');
const { startCompanionConcentration, checkCompanionConcentration } = await svc('concentrationService');
for (const s of ['summonService', 'combatMarkerService', 'artificerService', 'lifeHouseRules']) await svc(s);
const J = JSON.stringify;

/** The item is theirs, known, and (when it asks) attuned to `who`. */
async function own(f, name, { who = null, attune = true, owner = null } = {}) {
  const item = T.lookupItemByName(name) || { ...arcanaItem(name), magic: true, value_cp: 0 };
  const id = await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item });
  await dbRun('UPDATE loot_items SET known = 1 WHERE id = ?', [id]);
  await L.takeRows(f.characterId, [id]);
  if (owner) { const p = await pack(f); p.find((i) => i.name === name).owner = owner; await L.savePack(f.characterId, p); }
  if (arcanaItem(name)?.attune && attune) {
    const { loadAttunementState, saveAttunementState } = await svc('attunementService');
    const [k, i] = who ? ['companion', who.id] : ['player', f.characterId];
    const st = await loadAttunementState(k, i);
    st.items.push(name); await saveAttunementState(k, i, st);
  }
  return id;
}
const arcOf = async (id) => (await L.lootRow(id)).data.arc || {};
const setArc = async (id, o) => { const r = await L.lootRow(id); r.data.arc = { used: {}, ...(r.data.arc || {}), ...o }; await L.saveData(r); };
const use = (f, Item, Use, more = {}) => f.mark('GEAR', { Do: 'power', Item, ...(Use ? { Use } : {}), ...more });
const has = async (f, name) => (await pack(f)).some((i) => i.name === name);
const conds = (who) => getConditions('enemy', who.id);
const dawn = (f, days = 1) => advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 24 * days, reason: 'waiting' });
/** The die the engine is asking for, and the answer. */
const answer = (f, total) => settleReactionDie(f.sessionId, total);
const WIZ = { cls: 'Wizard', level: 9, scores: { int: 18 } };

await group('The list: 47 items, in the pools the rulings name', async () => {
  const stones = ARCANA_ITEMS.filter((i) => i.stone);
  check(ARCANA_ITEMS.length === 49 && stones.length === 5 && ARCANA_ITEMS.length - 4 + ARTIFACTS.length === 47, '44 items, a necklace in five stones, two artifacts: 47');
  const count = (r) => ARCANA_ITEMS.filter((i) => i.rarity === r).length;
  check(J([count('common'), count('uncommon'), count('rare'), count('very_rare'), count('legendary')]) === '[9,15,17,4,4]', 'the rarities are the printed table\'s');
  const all = magicCatalogue().map((i) => i.name);
  check(ARCANA_ITEMS.every((i) => all.includes(i.name)), 'every one of them can be dealt and sold');
  check(ARCANA_ITEMS.every((i) => all.filter((n) => n === i.name).length === 1), 'and each is defined once');
  check(ARCANA_ITEMS.every((i) => worthCp(T.lookupItemByName(i.name)) > 0), 'each has a price from the rarity table');
  const casts = [...ARCANA_ITEMS, ...ARTIFACTS].flatMap(powersOf).filter((p) => p.cast);
  check(casts.every((p) => lookupSpell(p.cast)), 'every spell an item casts is in the spell list');
  check([...ARCANA_ITEMS, ...ARTIFACTS].flatMap((i) => [...powersOf(i), ...(i.always || [])]).every((p) => ['engine', 'part', 'dm'].includes(p.runs) && (p.runs === 'engine' || p.gap)), 'whatever the engine does not run says so in words');
});

await group('Artifacts: in no shop, no order, no reward, no random find', async () => {
  const all = magicCatalogue().map((i) => i.name);
  for (const a of ARTIFACTS) {
    check(!all.includes(a.name) && !T.lookupItemByName(a.name), `${a.name} is in no table`);
    const f = await world({ level: 20, planned: true });
    const drop = await f.mark('LOOT_DROP', { Item: a.name, Source: 'a stranger' });
    check(drop.success === false && /an artifact is nowhere but/.test(drop.reason) && !(await has(f, a.name)), `nobody hands it over: ${drop.reason}`);
    const M = await svc('merchantService');
    check(await M.ensureItemAtMerchant(f.campaignId, 'Any', a.name, 'wondrous') === null, 'no shop is sent it');
    check((await (await svc('merchantOrderService')).placeCommission({ merchantId: 1, characterId: f.characterId, itemName: a.name, quotedPriceCp: 100, depositCp: 0, leadTimeDays: 3 })).ok === false, 'nobody makes it to order');
    await own(f, a.name, { attune: false });
    const sale = await f.mark('MAGIC_SALE', { Item: a.name, How: 'broker' });
    check(sale.success === false && await has(f, a.name), `nobody buys it: ${sale.reason}`);
  }
  let seen = 0;
  for (let i = 0; i < 400; i++) { const it = await L.dealMagic({ tier: 4, level: 20, campaignId: null, how: 'test' }); if (it && ARTIFACTS.some((a) => a.name === it.name)) seen++; }
  check(seen === 0, '400 finds at the highest tier hold none');
  await dbRun('DELETE FROM loot_uniques');
});

/** The world as it was before anybody found, or heard of, either of them. */
const noneClaimed = async () => { await dbRun('DELETE FROM loot_uniques'); await dbRun('DELETE FROM loot_items WHERE name IN (?, ?)', ARTIFACTS.map((a) => a.name)); };
// The campaign's clock is there from the first time it is read.
const inYear = async (f, year) => { await L.sceneOf(f.characterId); for (const [t, c, w] of [['campaigns', 'year', 'id'], ['world_clock', 'current_year', 'campaign_id'], ['characters', 'game_year', 'campaign_id']]) await dbRun(`UPDATE ${t} SET ${c} = ? WHERE ${w} = ?`, [year, f.campaignId]); return f; };
const TOWN = { name: 'Harrow', type: 'town', main: true };
const VAULT = { name: 'Old Vault', type: 'ruins', dangers: [{ monster: 'bandit captain', count: 1, wave: 1 }] };
const later = async (more, year = 1450) => inYear(await world({ level: 18, places: [TOWN, VAULT], ...more }), year);
const laid = async (f) => (await lootOf(f)).filter((r) => ARTIFACTS.some((x) => x.name === r.name));
// Every chance comes up, and the first of whatever is picked.
const lucky = (fn) => withDice(0, fn);

await group('Artifacts: the engine lays them, from 600 DR on and for level 17 and up', async () => {
  for (const [level, year, there] of [[17, 600, true], [20, 1490, true], [16, 1490, false], [20, 599, false], [20, -360, false]]) {
    await noneClaimed();
    const f = await later({ level }, year);
    check((await L.sceneOf(f.characterId)).year === year, `it is ${year} DR`);
    await lucky(() => P.planLoot(f.characterId));
    check((await laid(f)).length === (there ? 1 : 0), `level ${level} in ${year} DR: ${there ? 'one lies here' : 'none'}`);
  }
  await noneClaimed();
  const f = await later({ places: [TOWN, { ...VAULT, name: 'Quiet Ruin', dangers: [] }, VAULT, { name: 'Dark Wood', type: 'forest', dangers: VAULT.dangers }] });
  await lucky(() => P.planLoot(f.characterId));
  const at = await dbGet('SELECT s.place_id, s.state FROM loot_items i JOIN loot_sources s ON s.id = i.source_id WHERE i.id = ?', [(await laid(f))[0].id]);
  check(Number(at.place_id) === Number(f.places['Old Vault']) && at.state === 'unsearched', 'in the one guarded ruin: not the town, not the empty ruin, not the wood');
  await noneClaimed();
  const unlucky = await later();
  await withDice(0.9999, () => P.planLoot(unlucky.characterId));
  check((await laid(unlucky)).length === 0 && !(await dbGet('SELECT 1 AS ok FROM loot_uniques WHERE how LIKE ?', ['legend:%'])), 'most chapters have neither one nor a legend of one');
  const been = await later();
  await dbRun('UPDATE chapter_places SET entered = 1 WHERE id = ?', [been.places['Old Vault']]);
  await lucky(() => P.planLoot(been.characterId));
  check((await laid(been)).length === 0, 'never where somebody has already been');
  await noneClaimed();
  let n = 0;
  for (let i = 0; i < 60; i++) { const g = await later(); await P.planLoot(g.characterId); n += (await laid(g)).length; await noneClaimed(); }
  check(n < 25, `rare: ${n} chapters in 60`);
});

await group('Artifacts: one of each in the world, and found by whoever gets there', async () => {
  await noneClaimed();
  const [f, g, h] = [await later(), await later(), await later()];
  for (const x of [f, g, h]) await lucky(() => P.planLoot(x.characterId));
  const names = [...(await laid(f)), ...(await laid(g))].map((r) => r.name);
  check(new Set(names).size === 2 && (await laid(h)).length === 0, `${names.join(', ')}; then no more`);
  await f.go('Harrow');
  const heard = (await Facts.lootLines(f.characterId)).filter((l) => l.includes(names[0]));
  check(heard.length === 1 && /old legend/.test(heard[0]) && !/Vault/.test(heard[0]), 'the DM is not told that it is there, even when it has the legend');
  await dbRun("UPDATE loot_items SET state = 'held' WHERE id = ?", [(await laid(f))[0].id]);
  check(!(await Facts.lootLines(f.characterId)).some((l) => /old legend/.test(l)), 'nor is the legend told on once somebody has the thing');
  await dbRun("UPDATE loot_items SET state = 'placed' WHERE id = ?", [(await laid(f))[0].id]);
  // The first hero's chapter is over and nobody went there: it was never spoken of, and may lie elsewhere.
  await dbRun("UPDATE campaign_chapters SET status = 'advanced' WHERE id = ?", [f.chapterId]);
  const next = await later();
  await lucky(() => P.planLoot(next.characterId));
  check((await laid(next))[0]?.name === names[0] && (await laid(f)).length === 0, 'one that was gone past unfound lies somewhere else');
  await next.go('Old Vault');
  const got = await withDice(0.5, () => next.mark('LOOT_SEARCH', { Where: 'the vault' }));
  const row = (await laid(next))[0];
  check(got.success && row.state !== 'placed' && !got.tell.plain.includes(row.name), `searched for and found, its name not known: ${got.tell?.plain}`);
  await dbRun("UPDATE campaign_chapters SET status = 'advanced' WHERE id = ?", [next.chapterId]);
  const last = await later();
  await lucky(() => P.planLoot(last.characterId));
  check((await laid(last)).length === 0, 'one that was found is found for good');
  const written = await later({ places: [{ name: 'Old Vault', type: 'dungeon', main: true, features: ['To be found: a Universal Pantograph, two Potions of Healing.'] }] });
  await P.planLoot(written.characterId);
  check(!(await laid(written)).length && (await lootOf(written)).some((r) => /Healing/.test(r.name)), 'an adventure that writes one in does not put it there');
  await noneClaimed();
});

await group('Artifacts: a legend may be heard before, once, and never as a common thing', async () => {
  await noneClaimed();
  const young = { level: 3 };
  const f = await later(young);
  const told = async (x) => (await Facts.lootLines(x.characterId)).filter((l) => /old legend/.test(l));
  await lucky(() => P.planLoot(f.characterId));
  const [line, ...more] = await told(f);
  check(line && !more.length && (await laid(f)).length === 0, line);
  check(/Nobody has seen it/.test(line) && /most doubt/.test(line) && !/Vault|Harrow/.test(line), 'a tale that few believe, and no place in it');
  await f.go('Old Vault');
  check((await told(f)).length === 0, 'nobody tells tales in a ruin');
  await f.go('Harrow');
  const say = (role, content) => dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [J([{ role, content }]), f.sessionId]);
  await say('user', line);
  check((await told(f)).length === 1, 'what the DM was told is not yet what it said');
  await say('assistant', 'The old woman lowers her voice. "Queen Ehlissa had a golden bird, once."');
  check((await told(f)).length === 0 && (await told(f)).length === 0, 'told once, it is not told again');
  const g = await later(young); await lucky(() => P.planLoot(g.characterId));
  check(/Pantograph/.test((await told(g))[0]), 'the next is the other one');
  // Nobody told it, and that chapter is over.
  await dbRun("UPDATE campaign_chapters SET status = 'advanced' WHERE id = ?", [g.chapterId]);
  const { insert } = await import('./helpers/lootWorld.js');
  const two = await insert('campaign_chapters', { campaign_id: g.campaignId, character_id: g.characterId, number: 2, slot_id: 'c2', title: 'On', summary: 's', level_min: 3, level_max: 4, status: 'current', exit_json: '{}', situation: 's', consequence_exit: 'c', clock_steps_json: '[]', loot_planned: 0 });
  await withDice(0.9999, () => P.planLoot(g.characterId));
  check(two && (await dbAll("SELECT * FROM loot_uniques WHERE name_key LIKE 'the legend of%'")).length === 1, 'an untold one is let go with its chapter; the told one stays told');
  const early = await later(young, 599); await lucky(() => P.planLoot(early.characterId));
  check((await told(early)).length === 0, 'and nobody has heard of either before 600 DR');
  await noneClaimed();
  const owner = await later(young);
  await own(owner, ARTIFACTS[0].name, { attune: false });
  await lucky(() => P.planLoot(owner.characterId));
  check(/Pantograph/.test((await told(owner))[0]), 'one that somebody has found is no legend any more');
  await noneClaimed();
});

await group('The cursed pool: Staff of the Lost', async () => {
  check(!!CURSES['Staff of the Lost'] && Object.keys(CURSES).length === 5, 'it is the fifth curse dealt');
  const f = await world({ planned: true, ...WIZ });
  const id = await own(f, 'Staff of the Lost', { attune: false });
  await f.mark('REST', { Type: 'short' });
  const on = await f.mark('ATTUNE', { Target: 'Player', Item: 'Staff of the Lost' });
  check(on.success && (await L.lootRow(id)).data.curseKnown, `attuned, it shows itself: ${on.fact || on.reason}`);
  const lost = await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Survival', dc: 12, looks: 'to find the way north through the wood' });
  check(lost.pending.advantage === 'disadvantage', 'Disadvantage on Survival to find the way');
  const track = await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Survival', dc: 12, looks: 'to skin the deer' });
  check(!track.pending.advantage, 'and on no other use of it');
  const h = await world({ planned: true });
  const mira = await companion(h, 'Mira');
  const hers = await own(h, 'Staff of the Lost', { who: mira });
  await dbRun("UPDATE loot_items SET data_json = json_set(data_json, '$.curseKnown', 1) WHERE id = ?", [hers]);
  const way = (looks) => withFaces([[18, 20], [3, 20]], () => rollForNpc({ sessionId: h.sessionId, characterId: h.characterId, actorName: 'Mira', kind: 'skill', name: 'Survival', dc: 10, looks }));
  check((await way('to find the path back')).takenDie === 3 && (await way('to set a snare')).takenDie === 18, 'a companion who carries it is as lost');
  const { heldFast } = await svc('magicItemDiscoveryService');
  check(await heldFast(f.characterId, 'Staff of the Lost'), 'it will not leave the hand');
});
for (const [roll, minotaurs] of [[7, 0], [1, 3]]) {
  await group(`Staff of the Lost: a charge, and the player's d20 shows ${roll}`, async () => {
    const f = await world({ planned: true, ...WIZ });
    const id = await own(f, 'Staff of the Lost');
    const r = await use(f, 'Staff of the Lost', 'teleport');
    check(r.success && r.spell === 'Teleport' && (await arcOf(id)).left === 2, r.fact);
    const ask = await currentReactionDie(f.sessionId);
    check(ask?.dice === '1d20' && ask.kind === 'item_die', 'the engine asks for the d20 and rolls nothing');
    const said = await withFaces([[3, 4]], () => answer(f, roll));
    const foes = await dbAll("SELECT * FROM combat_enemies WHERE session_id = ? AND name LIKE 'Minotaur%'", [f.sessionId]);
    check(foes.length === minotaurs, `${foes.length} minotaurs: ${said.line}`);
    if (minotaurs) check(foes.every((e) => e.max_hp > 50 && e.stats_json && JSON.parse(e.stats_json).name === 'Minotaur'), 'each with the Minotaur\'s own block');
  });
}
await group('Staff of the Lost: the last charge', async () => {
  const f = await world({ planned: true, ...WIZ });
  const id = await own(f, 'Staff of the Lost'); await setArc(id, { left: 1 });
  const r = await use(f, 'Staff of the Lost', 'teleport');
  check(!(await has(f, 'Staff of the Lost')) && await has(f, 'Quarterstaff') && /ordinary Quarterstaff/.test(r.fact), 'an ordinary Quarterstaff, and the curse is over');
  check(!J(await f.pc()).includes('"Staff of the Lost"]'), 'nobody is attuned to it any more');
});

await group('Charges, dawn and the player\'s own dice', async () => {
  const f = await world({ planned: true, cls: 'Fighter' });
  const id = await own(f, 'Wand of Teeth');
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }, { name: 'Rat', hp: 60 }]);
  const r = await withDice(0.01, () => use(f, 'Wand of Teeth', 'teeth', { Targets: 'Ghoul, Rat', Charges: '3' }));
  check(r.success && (await arcOf(id)).left === 7, `3 of 10 charges gone: ${r.fact}`);
  check((await conds(g.foes[0])).includes('poisoned') && (await currentReactionDie(f.sessionId)).dice === '3d8', 'both failed: Poisoned, and the player is asked for 3d8');
  await answer(f, 12);
  check((await g.foes[0].row()).current_hp === 48 && (await g.foes[1].row()).current_hp === 48, 'each takes the 12');
  const again = await use(f, 'Wand of Teeth', 'teeth', { Targets: 'Rat' });
  check(again.success === false && (await arcOf(id)).left === 7, `the action is spent: ${again.reason}`);
  await g.next();
  check(!(await conds(g.foes[0])).includes('poisoned'), 'the poison is over at the start of the ghoul\'s turn');
  await g.over();
  await dawn(f);
  await use(f, 'Wand of Teeth', 'teeth', { Targets: 'Nobody' });
  const ask = await currentReactionDie(f.sessionId);
  check(ask?.dice === '1d10', 'at dawn the player rolls the 1d10');
  await answer(f, 2);
  check((await arcOf(id)).left === 9, 'and two charges come back');
  await setArc(id, { left: 9 }); await dawn(f);
  await use(f, 'Wand of Teeth', 'teeth', { Targets: 'Nobody' });
  check((await arcOf(id)).left === 10 && !(await currentReactionDie(f.sessionId)), 'no die is asked for when any number would fill it');
});
await group('A save made: half, and no poison', async () => {
  const f = await world({ planned: true });
  await own(f, 'Wand of Teeth');
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
  await withDice(0.9, () => use(f, 'Wand of Teeth', 'teeth', { Target: 'Ghoul' }));
  await answer(f, 7);
  check((await g.foes[0].row()).current_hp === 57 && !(await conds(g.foes[0])).includes('poisoned'), 'half of 7 is 3');
});
for (const [roll, left] of [[1, false], [2, true]]) {
  await group(`The last charge of a wand, and a ${roll}`, async () => {
    const f = await world({ planned: true });
    const id = await own(f, 'Wand of Slumber'); await setArc(id, { left: 1 });
    const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
    const r = await use(f, 'Wand of Slumber', 'sleep', { Target: 'Ghoul' });
    check(r.success && r.spell === 'Sleep', r.fact || r.reason);
    await answer(f, roll);
    check(await has(f, 'Wand of Slumber') === left, left ? 'it holds, empty' : 'it is sand');
    void g;
  });
}

await group('A spell out of an item: its own DC, no slot, no pouch, by anybody', async () => {
  const f = await world({ planned: true, cls: 'Fighter' });
  await own(f, 'Bellows of Strangulation');
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
  const said = await f.say('[GEAR: Do="power" Item="Bellows of Strangulation" Use="cloudkill" Targets="Ghoul"]');
  const cast = said.handlerResults.find((h) => h.schemaKey === 'SPELL_CAST')?.result;
  check(cast?.success && cast.spellSave?.dc === 17 && !cast.slotConsumed, `a fighter casts Cloudkill at DC ${cast?.spellSave?.dc}`);
  check(said.handlerResults.length === 2 && !('also' in said.handlerResults[0].result), 'the cast stands among the results as any cast does');
  check((await f.cfg()).pendingSpellEffect?.spell === 'Cloudkill', 'and the player rolls its damage');
  void g;
  const w = await world({ planned: true, ...WIZ, spell_slots_used: '{}' });
  await own(w, 'Diamond Staff');
  await fight(w, [{ name: 'Ghoul', hp: 60 }]);
  const m = await use(w, 'Diamond Staff', 'maze', { Target: 'Ghoul' });
  check(m.success && (await w.pc()).spell_slots_used === '{}', m.fact);
  const z = await world({ planned: true, ...WIZ, spell_slots_used: '{"1":1}' });
  await own(z, 'Wand of Slumber'); await fight(z, [{ name: 'Ghoul', hp: 60 }]);
  check((await use(z, 'Wand of Slumber', 'sleep', { Target: 'Ghoul' })).success && (await z.pc()).spell_slots_used === '{"1":1}', 'nor does a level 1 spell, for a wizard with slots to spend');
  const c = await world({ planned: true });
  const mira = await companion(c, 'Mira', { cls: 'Rogue' });
  await own(c, "Arcanist's Bestiary", { who: mira });
  const h = await fight(c, [{ name: 'Bandit', hp: 60 }, { name: 'Ghoul', hp: 60, stats: { name: 'Ghoul', type: 'Undead', abilities: { wis: 10 } } }], { first: 'player' });
  await h.next();
  const charm = await withFaces([[18, 20], [2, 20]], () => use(c, "Arcanist's Bestiary", 'charm monster', { Who: 'Mira', Target: 'Ghoul' }));
  check(charm.success && (await conds(h.foes[1])).includes('charmed'), 'not a Humanoid: two dice, and the lower one counts');
  const twice = await use(c, "Arcanist's Bestiary", 'charm monster', { Who: 'Mira', Target: 'Bandit' });
  check(twice.success === false && /next dawn/.test(twice.reason), twice.reason);
});
await group('A refused cast spends nothing', async () => {
  const f = await world({ planned: true });
  const id = await own(f, 'Wand of Slumber');
  await fight(f, [{ name: 'Ghoul' }], { first: 'enemy' });
  const r = await use(f, 'Wand of Slumber', 'sleep', { Target: 'Ghoul' });
  check(r.success === false && ((await arcOf(id)).left ?? 7) === 7, r.reason);
});

await group('Attunement: who may, and that nothing works without it', async () => {
  const f = await world({ planned: true, cls: 'Fighter' });
  await own(f, 'Diamond Staff', { attune: false });
  const r = await use(f, 'Diamond Staff', 'light');
  check(r.success === false && /not attuned/.test(r.reason), r.reason);
  await f.setCfg({ shortRestFree: true });
  const no = await f.mark('ATTUNE', { Target: 'Player', Item: 'Diamond Staff' });
  check(no.success === false && /Sorcerer, a Warlock or a Wizard/.test(no.reason), no.reason);
  check((await I.mayAttune({ kind: 'player', id: f.characterId, name: 'Tamsin' }, 'Prismatic Rune')) !== null, 'a fighter is no spellcaster');
  const w = await world({ planned: true, ...WIZ });
  check(await I.mayAttune({ kind: 'player', id: w.characterId, name: 'Tamsin' }, 'Diamond Staff') === null, 'a wizard may');
  const mira = await companion(w, 'Mira', { cls: 'Cleric' });
  await own(w, "Mage's Manacle"); await own(w, 'Ring of Dedicated Focus', { attune: false });
  const got = await w.mark('ATTUNE', { Target: 'Mira', Item: 'Ring of Dedicated Focus' });
  check(got && (got.success || /rest/.test(got.reason)), `a companion can be asked to attune: ${got?.reason || got?.fact}`);
  void mira;
});

await group('What a hit can carry', async () => {
  const f = await world({ planned: true, equipment: { mainHand: { name: 'Shortbow' } }, items: [{ name: 'Arrows', quantity: 20 }] });
  await own(f, 'Goading Ammunition'); await own(f, 'Dispelling Ammunition');
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
  const early = await use(f, 'Goading Ammunition', 'strike');
  check(early.success === false, `nothing before a hit: ${early.reason}`);
  const hit = (more = {}) => I.noteHit(f.sessionId, g.seq, { by: { kind: 'player', id: f.characterId, name: 'Tamsin' }, target: { id: g.foes[0].id, name: 'Ghoul' }, characterId: f.characterId, dice: '1d6', outcome: { hit: true, damage: 5, weapon: 'Shortbow', ranged: true, damageType: 'piercing', ...more } });
  await hit();
  const goad = await withDice(0.01, () => use(f, 'Goading Ammunition', 'strike'));
  const { hasReactionAvailable } = await svc('reactionService');
  check(goad.success && !(await hasReactionAvailable(f.sessionId, g.seq, 'Ghoul')) && !(await has(f, 'Goading Ammunition')), goad.fact);
  await (await svc('enemySpellService')).applySpellCondition(f.sessionId, g.seq, { kind: 'enemy', id: g.foes[0].id, name: 'Ghoul' }, 'Hold Person', { kind: 'player', id: f.characterId, name: 'Tamsin' }, { condition: 'paralyzed', saveAbility: 'wis', saveDc: 13 });
  check((await use(f, 'Dispelling Ammunition', 'strike')).success === false, 'one shot is one piece of ammunition');
  await hit();
  const gone = await use(f, 'Dispelling Ammunition', 'strike');
  check(gone.success && !(await conds(g.foes[0])).includes('paralyzed'), gone.fact || J(gone));
  await I.itemTurnBoundary(f.sessionId, g.seq, null, { kind: 'enemy', id: g.foes[0].id });
  check(await hasReactionAvailable(f.sessionId, g.seq, 'Ghoul'), 'its next turn begins, and it can react again');
});
await group('Goading Ammunition, the save made', async () => {
  const f = await world({ planned: true });
  await own(f, 'Goading Ammunition');
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
  await I.noteHit(f.sessionId, g.seq, { by: { kind: 'player', id: f.characterId, name: 'Tamsin' }, target: { id: g.foes[0].id, name: 'Ghoul' }, characterId: f.characterId, outcome: { hit: true, damage: 5, weapon: 'Shortbow', ranged: true } });
  const r = await withDice(0.95, () => use(f, 'Goading Ammunition', 'strike'));
  check(/keeps their temper/.test(r.fact) && !(await has(f, 'Goading Ammunition')), r.fact);
});
await group("Namer's Needle, through a real attack", async () => {
  const f = await world({ planned: true });
  const mira = await companion(f, 'Mira', { cls: 'Rogue', level: 1, progression_type: 'class_based', equipment: J({ mainHand: { name: "Namer's Needle", base: 'Dagger', magic: true, plus: 1 } }) });
  const id = await own(f, "Namer's Needle", { owner: 'Mira' });
  const g = await fight(f, [{ name: 'Ghoul', hp: 60, ac: 5, stats: { name: 'Bandit', type: 'Humanoid', cr: '1/8', languages: 'Common', abilities: { wis: 10 } } }]);
  await g.next();
  const a = await withDice(0.6, () => f.mark('ATTACK', { Attacker: 'Mira', Target: 'Ghoul' }));
  check(a.hit && /Namer/.test(a.weapon), `Mira hits with ${a.weapon}`);
  const before = (await g.foes[0].row()).current_hp;
  const named = await use(f, "Namer's Needle", 'named', { Who: 'Mira', Choice: 'Orsk' });
  check(named.success && (await g.foes[0].row()).current_hp < before && /Critical/.test(named.fact), named.fact || named.reason);
  check((await use(f, "Namer's Needle", 'named', { Who: 'Mira', Choice: 'Orsk' })).success === false, 'once until the next dawn');
  const kept = await withDice(0.95, () => use(f, "Namer's Needle", 'identify', { Who: 'Mira' }));
  check(kept.success && (await arcOf(id)).immune, kept.fact || kept.reason);
  void mira;
});
await group('Blood Amulet, Mage Breaker, Stunning Hit, a trip', async () => {
  const f = await world({ planned: true, ...WIZ });
  const id = await own(f, 'Blood Amulet');
  const g = await fight(f, [{ name: 'Ghoul', hp: 80 }]);
  const none = await use(f, 'Blood Amulet', 'bleed', { Target: 'Ghoul' });
  check(none.success === false, none.reason);
  const { applyPartyDamageToEnemy } = await svc('enemyCombatService');
  await applyPartyDamageToEnemy(f.sessionId, g.seq, 'Ghoul', 5, f.characterId, { damageType: 'fire', attacker: { kind: 'player', id: f.characterId, name: 'Tamsin' } });
  const bled = await withDice(0.01, () => use(f, 'Blood Amulet', 'bleed', { Target: 'Ghoul' }));
  check((await conds(g.foes[0])).includes('exhaustion_1') && (await arcOf(id)).left === 2, bled.fact);
  await answer(f, 11);
  check((await g.foes[0].row()).current_hp === 64, '5 and then 11 Necrotic');
  check((await use(f, 'Blood Amulet', 'bleed', { Target: 'Ghoul' })).success === false, 'one wound is answered once');
  await g.foes[0].set('concentrating_on', 'Hold Person');
  const mb = await withFaces([[19, 20], [2, 20]], () => applyPartyDamageToEnemy(f.sessionId, g.seq, 'Ghoul', 4, f.characterId, { weapon: 'Mage Breaker' }));
  check(mb.concentrationCheck.roll === 2 && mb.concentrationCheck.broken, 'Mage Breaker: the lower of two');
  await own(f, 'Diamond Staff');
  const hit = (weapon) => I.noteHit(f.sessionId, g.seq, { by: { kind: 'player', id: f.characterId, name: 'Tamsin' }, target: { id: g.foes[0].id, name: 'Ghoul' }, characterId: f.characterId, outcome: { hit: true, damage: 5, weapon } });
  await hit('Longsword');
  check((await use(f, 'Diamond Staff', 'stunning hit')).success === false, 'a hit with something else does not count');
  await hit('Diamond Staff');
  const stun = await withDice(0.01, () => use(f, 'Diamond Staff', 'stunning hit'));
  check(stun.success && (await conds(g.foes[0])).includes('stunned'), stun.fact);
  await g.next(); await g.next();
  check((await conds(g.foes[0])).includes('stunned'), 'still, when the user\'s next turn begins');
  await g.next();
  check(!(await conds(g.foes[0])).includes('stunned'), 'and over when it ends');
});
for (const [face, prone] of [[0.01, true], [0.95, false]]) {
  await group(`Martialist's Quarterstaff: a trip, the save ${prone ? 'failed' : 'made'}`, async () => {
    const f = await world({ planned: true });
    const id = await own(f, "Martialist's Quarterstaff");
    const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
    await use(f, "Martialist's Quarterstaff", 'trip');
    check((await arcOf(id)).left === 3 && (await use(f, "Martialist's Quarterstaff", 'trip')).success === false, 'a charge, and one at a time');
    check(await I.tripNow(f.sessionId, 'player', f.characterId, { label: "Martialist's Quarterstaff" }) && !(await I.tripNow(f.sessionId, 'player', f.characterId, { label: "Martialist's Quarterstaff" })), 'Advantage on the next attack, and only that');
    const said = await withDice(face, () => I.noteHit(f.sessionId, g.seq, { by: { kind: 'player', id: f.characterId, name: 'Tamsin' }, target: { id: g.foes[0].id, name: 'Ghoul' }, characterId: f.characterId, outcome: { hit: true, damage: 5, weapon: "Martialist's Quarterstaff" } }));
    check((await conds(g.foes[0])).includes('prone') === prone, said.join(' '));
  });
}

await group('What runs for a minute: Dissuader, Tramontane Armor, Workshop Wrecker', async () => {
  const f = await world({ planned: true, level: 9 });
  await own(f, 'Dissuader'); await own(f, 'Tramontane Armor'); await own(f, 'Workshop Wrecker');
  const g = await fight(f, [{ name: 'Ghoul', hp: 90 }]);
  check((await use(f, 'Dissuader', 'unrest', { Target: 'Ghoul' })).success === false, 'no unrest before the aura');
  await use(f, 'Dissuader', 'aura');
  const u = await withDice(0.01, () => use(f, 'Dissuader', 'unrest', { Target: 'Ghoul' }));
  check((await conds(g.foes[0])).includes('frightened'), u.fact);
  await g.next();
  check(!(await conds(g.foes[0])).includes('frightened'), 'until the start of its turn');
  await g.next();
  check((await use(f, 'Tramontane Armor', 'tendrils')).success, 'the tendrils wake');
  const pull = await withDice(0.01, () => use(f, 'Tramontane Armor', 'grasp', { Target: 'Ghoul' }));
  check((await conds(g.foes[0])).includes('grappled'), pull.fact);
  await g.next(); await g.next();
  check((await use(f, 'Tramontane Armor', 'still')).success && (await use(f, 'Tramontane Armor', 'grasp', { Target: 'Ghoul' })).success === false, 'stilled, they grasp nobody');
  await g.next(); await g.next();
  await withDice(0.01, () => use(f, 'Workshop Wrecker', 'wreck', { Choice: '30', Targets: 'Ghoul' }));
  check((await currentReactionDie(f.sessionId)).dice === '4d6', 'a 30-foot room: 4d6');
  await answer(f, 10);
  check((await g.foes[0].row()).current_hp === 76, 'and 4 on top');
  await withDice(0.95, () => use(f, 'Workshop Wrecker', 'bounce', { Targets: 'Ghoul' }));
  if (await currentReactionDie(f.sessionId)) await answer(f, 10);
  check((await g.foes[0].row()).current_hp === 76, 'a save made is no damage at all');
  check((await use(f, 'Workshop Wrecker', 'stop')).success && (await use(f, 'Workshop Wrecker', 'wreck', { Choice: '15', Targets: 'Ghoul' })).success === false, 'stopped, and not again before dawn');
});

await group("Mage's Manacle", async () => {
  const f = await world({ planned: true });
  await own(f, "Mage's Manacle");
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
  check((await use(f, "Mage's Manacle", 'bind', { Target: 'Ghoul' })).success === false, 'somebody free is not bound');
  await addCondition('enemy', g.foes[0].id, 'incapacitated');
  const r = await withDice(0.01, () => use(f, "Mage's Manacle", 'bind', { Target: 'Ghoul' }));
  check((await conds(g.foes[0])).includes('restrained'), r.fact || r.reason);
  await use(f, "Mage's Manacle", 'release');
  check(!(await conds(g.foes[0])).includes('restrained'), 'let go');
});

await group("The player's word beside a die", async () => {
  const f = await world({ planned: true, hit_dice_used: 0 }).catch(() => world({ planned: true }));
  await own(f, 'Lucky Foot');
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Stealth', dc: 12 });
  check(/lucky foot/i.test(await spendHint(f.sessionId)), 'the hint is there');
  const r = await spendOnDice(f.sessionId, f.characterId, '4, lucky foot 15');
  check(r.action === '15' && !(await has(f, 'Lucky Foot')), r.line);
  await own(f, 'Ring of Dedicated Focus'); await own(f, "Scholar's Anchoring Bangle");
  await f.setCfg({ pendingRoll: null, pendingConcentration: { characterId: f.characterId, dcs: [12], conMod: 2, penalty: 0 } });
  const enough = await spendOnDice(f.sessionId, f.characterId, '15, focus 5');
  check(enough.action === '15' && !(await f.cfg()).pendingConcentration.extra, enough.line);
  const focus = await spendOnDice(f.sessionId, f.characterId, '6, focus 5 and 3');
  check((await f.cfg()).pendingConcentration.extra === 8, focus.line || focus.prompt);
  await f.setCfg({ pendingConcentration: { characterId: f.characterId, dcs: [25], conMod: 2, penalty: 0 } });
  const anchor = await spendOnDice(f.sessionId, f.characterId, '6, anchor');
  check((await f.cfg()).pendingConcentration.forcedPass === true, anchor.line);
  const twice = await spendOnDice(f.sessionId, f.characterId, '6, anchor');
  check(/once since dawn/.test(twice.line), twice.line);
});
await group('Dream Weaver', async () => {
  const f = await world({ planned: true });
  const id = await own(f, 'Dream Weaver');
  check((await use(f, 'Dream Weaver', 'dream wisdom')).success === false, 'nothing before a long rest');
  await I.restItems(f.characterId, f.sessionId);
  await use(f, 'Dream Weaver', 'dream wisdom');
  await answer(f, 17);
  check((await arcOf(id)).dream === 17, 'the player\'s own d20 is kept');
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Stealth', dc: 12 });
  const r = await spendOnDice(f.sessionId, f.characterId, 'dream wisdom');
  check(r.action === '17' && !(await arcOf(id)).dream, r.line);
  check((await spendOnDice(f.sessionId, f.characterId, 'dream wisdom')).hold, 'once');
});
await group('A companion keeps their mind on it', async () => {
  const f = await world({ planned: true });
  const mira = await companion(f, 'Mira', { cls: 'Cleric', level: 5, scores: { con: 10 } });
  await own(f, "Scholar's Anchoring Bangle", { who: mira });
  await startCompanionConcentration(mira.id, 'Bless');
  const a = await withDice(0.01, () => checkCompanionConcentration(mira.id, 5));
  check(a.success, 'the bangle holds them once');
  await own(f, 'Ring of Dedicated Focus', { who: mira });
  await startCompanionConcentration(mira.id, 'Bless');
  const b = await withFaces([[6, 20], [5, 8], [4, 8]], () => checkCompanionConcentration(mira.id, 5));
  check(b.success && b.total === 15, `6 and two Hit Point Dice: ${b.total}`);
});

await group('What is worn: checks, components, bands, a thimble', async () => {
  const f = await world({ planned: true, ...WIZ, scores: { int: 18, cha: 14 }, skills: J(['Arcana']) });
  await own(f, 'Diamond Staff'); await own(f, "Thespian's Playbill"); await own(f, "Scholar's Anchoring Bangle");
  const r = await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Arcana', dc: 15 });
  check(r.pending.advantage === 'advantage' && r.pending.featBonus === 2 && r.pending.dieFloor === 10, 'Arcana: Advantage, the Charisma modifier, and no die under 10');
  const s = await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Stealth', dc: 15 });
  check(!s.pending.advantage && !s.pending.featBonus && !s.pending.dieFloor, 'and nothing on Stealth');
  const b = await world({ planned: true });
  const id = await own(b, "Arcanist's Bestiary");
  const before = await requestPcRoll({ sessionId: b.sessionId, characterId: b.characterId, kind: 'skill', name: 'Nature', dc: 15 });
  await use(b, "Arcanist's Bestiary", 'study', { Choice: 'Nature' });
  const after = await requestPcRoll({ sessionId: b.sessionId, characterId: b.characterId, kind: 'skill', name: 'Nature', dc: 15 });
  check(after.pending.modifier === before.pending.modifier + 2 && (await use(b, "Arcanist's Bestiary", 'study', { Choice: 'Arcana' })).success === false, 'proficient in Nature, until a long rest');
  void id;
  const w = await world({ planned: true, ...WIZ, equipment: { mainHand: { name: 'Dagger' }, offHand: { name: 'Dagger' } } });
  check(!(await checkSpellComponents(w.characterId, 'Fireball', { level: 3 })).ok, 'two full hands and no pouch: no Fireball');
  await own(w, "Spell Duelist's Trophy"); const ring = await own(w, 'Spell Component Ring');
  check((await use(w, 'Spell Component Ring', 'store', { Spell: 'Revivify' })).success === false, 'a costly component does not fit');
  await use(w, 'Spell Component Ring', 'store', { Spell: 'Fireball' });
  check((await arcOf(ring)).spell === 'Fireball' && (await checkSpellComponents(w.characterId, 'Fireball', { level: 3 })).ok, 'the trophy and the ring between them see to it');
  await addCondition('player', w.characterId, 'silenced');
  check(!(await checkSpellComponents(w.characterId, 'Fireball', { level: 3 })).ok, 'but not to the voice');
  await own(w, "Spell-Slinger's Puppet"); await use(w, "Spell-Slinger's Puppet", 'hover');
  check((await checkSpellComponents(w.characterId, 'Fireball', { level: 3 })).ok, 'the puppet speaks for them');
  const t = await world({ planned: true });
  const thimble = await own(t, "Thief's Thimble");
  const one = await I.trapShield('player', t.characterId, 20);
  check(one.left === 0 && (await arcOf(thimble)).hp === 10, one.line);
  const two = await I.trapShield('player', t.characterId, 25);
  check(two.left === 15 && !(await has(t, "Thief's Thimble")), two.line);
});
await group("Boon Companions' Bands", async () => {
  const f = await world({ planned: true, ...WIZ });
  const mira = await companion(f, 'Mira', { hp: 40, max: 40 });
  await own(f, "Boon Companions' Bands");
  const me = { kind: 'player', id: f.characterId }; const her = { kind: 'companion', id: mira.id };
  check(!(await I.bandSpares(f.characterId, me, her)), 'in the box they do nothing');
  await use(f, "Boon Companions' Bands", 'share', { Target: 'Mira' });
  check(await I.bandSpares(f.characterId, me, her), 'she is spared');
  check(!(await I.bandSpares(f.characterId, me, her)), 'once');
  await dawn(f);
  check(await I.bandSpares(f.characterId, her, me), 'and from the next dawn again, whichever of them casts');
});

await group('Necklace: the familiar as a beast', async () => {
  const f = await world({ planned: true, ...WIZ, level: 12 });
  await own(f, 'Necklace of the Beastly Familiar (Topaz)');
  check((await f.mark('SUMMON', { Kind: 'familiar', Creature: 'Owl' })).success === false, 'no familiar without the spell');
  const cast = await use(f, 'Necklace of the Beastly Familiar (Topaz)', 'find familiar');
  check(cast.success, cast.fact || cast.reason);
  const owl = await f.mark('SUMMON', { Kind: 'familiar', Creature: 'Owl', Name: 'Pip' });
  check(owl.success, owl.fact || owl.reason);
  const t = await use(f, 'Necklace of the Beastly Familiar (Topaz)', 'transform');
  const { BESTIARY_ENTRIES } = await import('../server/data/bestiaryData.js');
  const row = async () => dbGet("SELECT * FROM combat_allies WHERE session_id = ? AND name = 'Pip'", [f.sessionId]);
  const m = BESTIARY_ENTRIES.mammoth;
  check((await row()).temp_hp === m.hp && (await row()).armor_class === m.ac && (await row()).current_hp < 5, t.fact || t.reason);
  await (await svc('summonService')).passSummonTime(f.sessionId, 10);
  check((await row()).armor_class !== m.ac && (await row()).temp_hp === 0, 'ten minutes, and it is an owl');
});

await group("Queen Ehlissa's Marvelous Nightingale", async () => {
  const N = ARTIFACTS[0].name;
  const f = await world({ planned: true, ...WIZ, level: 18 });
  const id = await own(f, N);
  const g = await fight(f, [{ name: 'Ghoul', hp: 90 }]);
  check((await use(f, N, 'slow', { Target: 'Ghoul' })).success === false, 'it casts nothing while it is a machine');
  await use(f, N, 'sing');
  const slow = await withDice(0.01, () => use(f, N, 'slow', { Target: 'Ghoul' }));
  check(slow.success && (await arcOf(id)).left === 4, `a bonus action beside the song: ${slow.fact || slow.reason}`);
  const truth = await withDice(0.01, () => use(f, N, 'truth', { Target: 'Ghoul' }));
  check(/cannot speak a deliberate lie/.test(truth.fact), truth.fact);
  const ctx = { ...f.ctx };
  const { dispatchParsedMarker } = await svc('markerPipeline');
  const arm = (await dispatchParsedMarker('GEAR', { Do: 'power', Item: N, Use: 'counterspell' }, ctx)).result;
  check(arm.success && ctx.armedCounterspells?.[0]?.dc === 18 && !(await arcOf(id)).used.counterspell, 'Counterspell is held ready at DC 18 and not yet spent');
  const fired = await (await svc('enemySpellService')).firePartyCounter(ctx, ctx.armedCounterspells[0]);
  check(fired.fired && !fired.slotConsumed && (await arcOf(id)).used.counterspell, 'it fires, and is spent then');
  await g.next(); await g.next();
  await use(f, N, 'rest');
  await g.next(); await g.next();
  check(/an hour/.test((await use(f, N, 'sing')).reason), 'a machine again for an hour');
});
await group("The Nightingale's four properties, and how each artifact came there: the DM's", async () => {
  const N = ARTIFACTS[0].name;
  const f = await world({ planned: true, ...WIZ, level: 18 });
  await own(f, N); await own(f, 'Universal Pantograph');
  const line = async () => (await I.itemLines(f.characterId)).join(' ');
  check(/properties/.test(await line()) && (await line()).split('who brought it there, and why, is yours to settle').length === 3, 'the DM is told that both are its own to settle');
  check((await use(f, N, 'properties')).success === false, 'it has to say which');
  const four = 'it hums near water; its holder never sleeps ill; +1 to Charisma, to 24; its holder weeps at dawn';
  const set = await use(f, N, 'properties', { Choice: four });
  check(set.success && set.fact.includes(four) && !set.line, 'kept, and nothing said to the player');
  const now = await line();
  check(now.includes(four) && !/write down its four|once somebody is attuned/.test(now), 'from then on they stand before the DM, and it is not asked again');
  const again = await use(f, N, 'properties', { Choice: 'four others' });
  check(again.success === false && (await line()).includes(four), `settled once: ${again.reason}`);
});
await group('Universal Pantograph, as written', async () => {
  const U = 'Universal Pantograph';
  const f = await world({ planned: true, ...WIZ, level: 18, items: [{ name: 'Rope', quantity: 1 }, { name: 'Diamond Dust', quantity: 1, value_gp: 100, price_gp: 100 }] });
  const id = await own(f, U);
  const copy = await use(f, U, 'duplicate', { Choice: 'Rope' });
  check((await pack(f)).find((i) => i.name === 'Rope').quantity === 2, copy.fact);
  await own(f, 'Lucky Foot');
  check((await use(f, U, 'duplicate', { Choice: 'Lucky Foot' })).success === false, 'nothing magical is copied');
  check((await use(f, U, 'clone', { Target: 'Player' })).success === false, 'nobody fits in it yet');
  await use(f, U, 'grow');
  const c = await use(f, U, 'clone', { Target: 'Player' });
  check(c.success && (await arcOf(id)).lid > 0, c.fact || c.reason);
  check(/120 days/.test((await use(f, U, 'duplicate', { Choice: 'Rope' })).reason || ''), 'the lid stays shut for 120 days');
  await dawn(f, 121);
  check((await use(f, U, 'duplicate', { Choice: 'Rope' })).success, 'and then opens');
  check((await I.itemLines(f.characterId)).join(' ').includes('get noticed'), 'the world may notice the copies: the DM is told of them');
});

await group('The small things', async () => {
  const f = await world({ planned: true, items: [{ name: 'Parchment', quantity: 2 }, { name: 'Ink', quantity: 1 }] });
  const names = ["Conjurer's Canopy", 'Dictation Quill', "Elocutionist's Lexicon", 'Ensorcelled Missive', 'Evergreen Fertilizer', 'Homeward Compass', 'Sweeping Broom', "Secret Keeper's Circlet", 'Prismatic Rune', 'Wand of Freshness', 'Arcane Chatelaine', "Traveler's Pearl", 'Orb of Sorcery', 'Potion of Tirelessness', "Potion of Dragon's Breath", 'Grave Reaper'];
  for (const n of names) await own(f, n);
  await f.set('current_location', 'Highmark');
  const can = await use(f, "Conjurer's Canopy"); await answer(f, 6);
  check(can.success && (await use(f, "Conjurer's Canopy")).success === false, can.fact);
  for (const [n, u, more] of [['Dictation Quill', 'dictate'], ["Elocutionist's Lexicon", 'word'], ['Ensorcelled Missive', 'seal', { Choice: 'moonrise' }], ['Evergreen Fertilizer', 'sprinkle'], ['Homeward Compass', 'orient'], ['Sweeping Broom', 'sweep'], ["Secret Keeper's Circlet", 'trigger', { Choice: 'after I leave the temple' }], ["Secret Keeper's Circlet", 'forget'], ['Wand of Freshness', 'purify'], ["Traveler's Pearl", 'teleport']]) {
    const r = await use(f, n, u, more); check(r.success, r.fact || r.reason);
  }
  check(!(await has(f, 'Evergreen Fertilizer')), 'the powder is gone');
  check((await I.itemLines(f.characterId)).join(' ').includes('points to Highmark'), 'the DM is told where the needle points');
  const id = (await lootOf(f, "name = 'Arcane Chatelaine'"))[0].id; await setArc(id, { left: 1 });
  const key = await use(f, 'Arcane Chatelaine', 'lock', { Target: 'the door' });
  check(key.success && !(await has(f, 'Arcane Chatelaine')), key.fact || key.reason);
  const drunk = await f.mark('POTION', { Potion: 'Potion of Tirelessness' });
  check(drunk.success && !(await has(f, 'Potion of Tirelessness')), drunk.fact || drunk.reason);
  const g = await fight(f, [{ name: 'Ghoul', hp: 60 }]);
  await f.mark('POTION', { Potion: "Potion of Dragon's Breath" });
  const breath = await withDice(0.01, () => use(f, "Potion of Dragon's Breath", 'breathe', { Target: 'Ghoul' }));
  await answer(f, 9);
  check((await g.foes[0].row()).current_hp === 51, breath.fact || breath.reason);
  const s = await world({ planned: true, cls: 'Sorcerer', level: 5, class_resources_json: J({ used: { sorcery: 3 } }) });
  await own(s, 'Orb of Sorcery');
  const orb = await use(s, 'Orb of Sorcery');
  check(JSON.parse((await s.pc()).class_resources_json).used.sorcery === 1, orb.fact || orb.reason);
  await own(s, 'Prismatic Rune');
  await I.restItems(s.characterId, s.sessionId);
  await use(s, 'Prismatic Rune', 'imbue', { Choice: 'Cold' });
  await s.setCfg({ pendingSpellEffect: { spell: 'Fireball', kind: 'damage', damageType: 'fire', spec: '8d6', targets: [] } });
  const rune = await use(s, 'Prismatic Rune', 'change');
  check((await s.cfg()).pendingSpellEffect.damageType === 'cold', rune.fact || rune.reason);
  const v = await world({ planned: true, ...WIZ });
  await own(v, 'Grave Reaper');
  const lamp = await use(v, 'Grave Reaper', 'soul lantern');
  const run = (await A.runningSpells(v.sessionId)).find((a) => a.spell === 'spirit lantern');
  check(run?.mod === 5 && run.dc === 17, lamp.fact || lamp.reason);
  await own(v, 'Diamond Staff');
  await use(v, 'Diamond Staff', 'dazzling light');
  const lit = await dbGet('SELECT * FROM characters WHERE id = ?', [v.characterId]);
  check(J(lit).includes('diamond_staff') || J(await v.cfg()).includes('diamond'), 'the staff is a light like any other');
  await use(v, 'Diamond Staff', 'dazzling light');
  check(!(await I.itemRunning(v.sessionId, 'Diamond Staff', 'dazzling light')), 'and goes out at a word');
});

await group('What the DM is told', async () => {
  const f = await world({ planned: true });
  await own(f, 'Wand of Teeth');
  const id = await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item: T.lookupItemByName('Blood Amulet') });
  await L.takeRows(f.characterId, [id]);
  const lines = (await (await svc('lootFactsService')).lootLines(f.characterId, { sessionId: f.sessionId })).join('\n');
  check(/Wand of Teeth \(10 of 10 charges\)/.test(lines) && /Use="teeth/.test(lines), 'the charges and the powers, by name');
  check(!/Blood Amulet/.test(lines), 'and never the name of what nobody has learned');
  const r = await use(f, (await L.lootRow(id)).look, 'bleed', { Target: 'Ghoul' });
  check(r.success === false && /nobody knows yet/.test(r.reason) && !/Blood/.test(r.reason), r.reason);
  const armor = await L.addItem({ campaignId: f.campaignId, characterId: f.characterId, kind: 'magic', item: T.lookupItemByName('Tramontane Armor') });
  check(!!(await L.lootRow(armor)).data.base, `the armor is one kind of armor: ${(await L.lootRow(armor)).data.base}`);
});
finish();

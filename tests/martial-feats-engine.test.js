// tests/martial-feats-engine.test.js — manual-playable stage 3: the weapon and
// weapon-pair feats change what the engine does. The rest of the features are
// in martial-feats-features.test.js.
import {
  svc, eq, ok, group, engineDice, insertRow, SCORES, fight, finish, dbRun, pas, tl, mv, fm, dice,
  processResponseMarkers, calculateCombatStats, FEATURES, MARTIAL_FEAT_DATA, martialPromptLines, martialDefense,
} from './helpers/martialFight.js';

const LS = ['longsword_mastery'];

await group('Longsword Mastery: damage profile, type, masteries, the kick', async () => {
  const plain = await (await fight({ main: 'Longsword' })).attack();
  const p = await (await fight({ feats: LS, main: 'Longsword' })).attack();
  eq([plain.damageDice, p.damageDice], ['1d10', '1d12'], 'two hands: 1d10 becomes 1d12');
  const f = await fight({ feats: LS, main: 'Longsword', off: 'Shield' });
  const one = await f.swing({ Type: 'piercing' }, 15, 5);
  eq([one.asked, one.damage, one.damageType], ['1d10', 8, 'piercing'], 'one hand 1d10, +3, piercing on request');
  ok(one.vexGained && one.sappedTarget, 'Vex and Sap on one hit, with no mastery pick');
  const bad = await (await fight({ feats: LS, main: 'Longsword' })).attack({ Type: 'fire' });
  eq(bad.success, false, 'a type the feat does not give is refused');
  const k = await fight({ feats: LS, main: 'Longsword' });
  const kick = await k.swing({ Use: 'Sword of the Body' });
  eq([kick.damage, await k.lost()], [3, 3], 'the kick deals the modifier, no dice asked');
  ok((await k.swing()).success, 'the kick took no attack');
  eq((await k.attack({ Use: 'Sword of the Body' })).success, false, 'no kick after the longsword attack');
  const dex = await (await fight({ feats: LS, main: 'Longsword', scores: { ...SCORES, dex: 20 } })).attack();
  eq(dex.damageModifier, 5, 'Finesse uses Dexterity');
  process.env.FF_HOMEBREW_MARTIAL_FEAT_ENGINE = 'false';
  eq((await (await fight({ feats: LS, main: 'Longsword' })).attack()).damageDice, '1d10', 'the flag switches it off');
  delete process.env.FF_HOMEBREW_MARTIAL_FEAT_ENGINE;
});

await group('Greatclub Mastery: AC, damage, three masteries', async () => {
  const actor = (feats) => ({ ability_scores: JSON.stringify(SCORES), equipment: JSON.stringify({ mainHand: { name: 'Greatclub' } }), level: 4, feats: JSON.stringify(feats) });
  eq(calculateCombatStats(actor(['Greatclub Mastery'])).ac - calculateCombatStats(actor([])).ac, 1, '+1 AC with it in hand');
  const f = await fight({ feats: ['greatclub_mastery'], main: 'Greatclub' });
  const r = await f.swing({}, 15, 9);
  eq([r.asked, r.damage, await f.lost()], ['1d8 + 1d8', 12, 12], '2d8 + 3');
  ok(/Push/.test(r.masteryNote) && r.vexGained && r.sappedTarget, 'Push, Vex and Sap on one hit');
  eq((await (await fight({ main: 'Greatclub' })).swing({}, 15, 5)).asked, '1d8', 'no feat, one die');
});

await group('Anvil of Thunder Style: The Thunder, Shock and Awe', async () => {
  const f = await fight({ feats: ['anvil_of_thunder_style'], main: 'Battleaxe', off: 'Warhammer', enemies: 2 });
  const t = await f.use('Anvil of Thunder Style', 'The Thunder');
  ok(t.success, `The Thunder: ${t.reason || ''}`);
  const ask = await dice.currentReactionDie(f.sid);
  eq(ask.dice, '3d6', 'the player is asked for 3d6');
  eq(ask.dc, 13, 'DC 8 + PB 2 + Str 3');
  ok(!/\bDC\b|13/.test(dice.reactionDiePrompt(ask)), 'the player sees no DC');
  engineDice(0); // every save rolls 1
  const done = await f.answer(11);
  eq([await f.lost(0), await f.lost(1)], [11, 11], 'both fail and take it all');
  ok((await f.conds(0)).includes('deafened'), 'deafened on a failure');
  ok(done.endsTurn, 'then the turn is done');
  eq((await f.attack()).success, false, 'it replaced the only attack');
  engineDice(0.9); // 19
  const g = await fight({ feats: ['anvil_of_thunder_style'], main: 'Battleaxe', off: 'Warhammer' });
  await g.use('Anvil of Thunder Style', 'The Thunder');
  await g.answer(11);
  eq([await g.lost(), (await g.conds()).includes('deafened')], [5, false], 'a save: half, not deafened');
  engineDice(0.999); // a natural 20 (combat-systems-review Q35)
  const g20 = await fight({ feats: ['anvil_of_thunder_style'], main: 'Battleaxe', off: 'Warhammer' });
  await g20.use('Anvil of Thunder Style', 'The Thunder');
  await g20.answer(11);
  eq([await g20.lost(), (await g20.conds()).includes('deafened')], [0, false], 'a natural 20 on the save: no damage at all');
  await f.myTurn(); await f.myTurn();
  ok(!(await f.conds(0)).includes('deafened'), 'deafness ends');
  const one = await fight({ feats: ['anvil_of_thunder_style'], main: 'Battleaxe' });
  eq((await one.use('Anvil of Thunder Style', 'The Thunder')).success, false, 'both weapons are needed');

  const s = await fight({ feats: ['anvil_of_thunder_style'], main: 'Battleaxe', off: 'Warhammer' });
  await s.swing();
  const second = await s.swing({ Hand: 'off' });
  ok(second.martialNotes.some((n) => n.startsWith('Shock and Awe')), 'hurt by both weapons');
  eq(await mv.speedFor(s.sid, 'enemy', s.foes[0].id), 15, 'half speed');
  await s.nextTurn();
  const { hasReactionAvailable } = await svc('server/services/reactionService.js');
  eq(await hasReactionAvailable(s.sid, 1, 'Ogre1'), false, 'no reaction on its own turn');
  eq((await tl.getBudget(s.sid, 1, `combat:${s.sid}:1:${s.foes[0].id}`)).bonusSpent, true, 'no bonus action');
  await s.nextTurn();
  eq(await mv.speedFor(s.sid, 'enemy', s.foes[0].id), 30, 'over after its turn');
});

await group('Armor Class set aside or worn down', async () => {
  // d20 4 + PB 2 + mod 3 = 9... each pair straddles the target's AC.
  const at = async (o, d20, use = {}) => (await (await fight(o)).swing(use, d20, 3)).hit;
  eq([await at({ main: 'Flail', ac: 17 }, 10), await at({ main: 'Flail', feats: ['flail_mastery'], ac: 17 }, 10)], [false, true], 'Obtuse Angle: 2 AC');
  eq([await at({ main: 'War Pick', ac: 18, feats: ['war_pick_mastery'] }, 10), await at({ main: 'War Pick', ac: 19, feats: ['war_pick_mastery'] }, 10)], [true, false], 'Can Opener: 3 AC and no more');
  const m = await fight({ main: 'Mace', feats: ['mace_mastery'], ac: 14 });
  await m.swing({}, 2, 0);
  eq((await m.enemy()).armor_class, 12, 'Armor Denting, on a miss too');
  const st = await fight({ main: 'Morningstar', feats: ['morningstar_mastery'], ac: 14 });
  await st.swing();
  eq((await st.enemy()).armor_class, 13, 'Armor Ripping');
  await st.myTurn();
  eq((await st.swing({}, 15, 5)).damage, 9, 'Exploit Sundering: +1 for the point lost');
  const w = await fight({ main: 'Warhammer', feats: ['warhammer_mastery'], ac: 16 });
  await w.swing({ Use: 'Cracking Open' });
  eq((await w.enemy()).armor_class, 12, 'Cracking Open takes 4 off 16');
  await w.myTurn(); await w.swing({ Use: 'Cracking Open' });
  eq([(await w.enemy()).armor_class, (await w.attack({ Use: 'Cracking Open' })).success], [12, false], 'not under 15; and the uses (PB 2) are gone');
  await fm.resetFeatUses(w.pcId, 'short');
  await w.myTurn();
  eq((await w.attack({ Use: 'Cracking Open' })).pending, true, 'uses return');
});

await group('Dice, criticals and halves', async () => {
  const x = await (await fight({ main: 'Greataxe', feats: ['greataxe_mastery'] })).swing({}, 19, 12);
  eq([x.critical, x.asked], ['hit', '3d12'], 'crits on 19, dice tripled');
  const both = await (await fight({ main: 'Greataxe', off: 'Maul', feats: ['maul_and_greataxe_style'] })).swing({ Type: 'bludgeoning' }, 15, 10);
  eq([both.asked, both.damageType], ['1d12 + 2d6', 'bludgeoning'], 'Densely Packed Strikes');
  const ff = await fight({ main: 'Flail', feats: ['flail_mastery'] });
  const hit = await ff.swing({ Use: 'Full Force' });
  eq([hit.damage, hit.awaitingDamage], [15, undefined], 'Full Force: 12 + 3, no dice asked');
  await ff.myTurn(); await ff.swing({ Use: 'Full Force' }, 2);
  eq((await ff.pc()).current_hp, 25, 'a miss lands it on the attacker');
  const half = await fight({ main: 'Battleaxe', feats: ['battleaxe_mastery'], enemies: 2 });
  const d = await half.swing({ Use: 'Disarming Assault', Also: 'Ogre2' }, 15, 7);
  eq([d.damage, await half.lost(0), await half.lost(1)], [5, 5, 5], 'Disarming Assault halves, for both');
  const kick = await (await fight({ main: 'Halberd', feats: ['halberd_mastery'] })).swing({ Use: 'Anti-Cavalery' });
  eq(kick.damage, 13, 'Anti-Cavalery: the d10 at its highest, +3');
  const d1 = await fight({ main: 'Dart', feats: ['dart_mastery'], inventory: [{ name: 'Dart', quantity: 20 }], level: 11 });
  await d1.swing({ Thrown: 'true' }); const d2 = await d1.swing({ Thrown: 'true' }); const d3 = await d1.swing({ Thrown: 'true' });
  eq([d2.asked, d3.asked], ['1d4 + 1d4', '1d4 + 2d4'], 'Consistent Spread grows');
  const r = await fight({ main: 'Rapier', feats: ['rapier_mastery'], level: 5 });
  await r.swing({}, 15, 5); await r.swing({}, 15, 5);
  eq(await r.lost(), 24, 'Successive Piercing: the second hit twice');
  const resist = await fight({ main: 'Maul', feats: ['maul_mastery'], stats: { resistances: ['bludgeoning'] } });
  await resist.swing({}, 15, 7);
  const resisted = await fight({ main: 'Maul', stats: { resistances: ['bludgeoning'] } });
  await resisted.swing({}, 15, 7);
  eq([await resist.lost(), await resisted.lost()], [10, 5], 'Crushing ignores resistance');
});

await group('One roll, several creatures', async () => {
  const s = await fight({ main: 'Sickle', feats: ['sickle_mastery'], enemies: 3 });
  await s.swing({ Use: 'Sickle Storm' }, 15, 4);
  eq([await s.lost(0), await s.lost(1), await s.lost(2)], [7, 7, 7], 'Sickle Storm: all three');
  const g = await fight({ main: 'Glaive', feats: ['glaive_mastery'], enemies: 2, mastered: ['Glaive'] });
  await dbRun('UPDATE combat_enemies SET armor_class = 30 WHERE id = ?', [g.foes[0].id]);
  const r = await g.swing({ Also: 'Ogre2' }, 15, 6);
  eq([await g.lost(0) > 0, await g.lost(1), r.target], [true, 9, 'Ogre2'], 'missing the first still hits the second, and Graze bites the first');
  const d = await martialDefense(g.sid, 1, await g.enemy(1), { type: 'player', id: g.pcId });
  eq(d.penalty, -2, 'Distracting Rings');
  const w = await fight({ main: 'Scimitar', off: 'Scimitar', feats: ['scimitar_mastery'], enemies: 2 });
  await w.swing({}, 15, 4);
  eq([await w.lost(0), await w.lost(1)], [7, 16], 'Whirling Dervish deals the ability score');
  ok((await w.swing({ Hand: 'off' })).success, 'Two Hands!: a free off-hand attack');
  eq((await w.attack({ Hand: 'off' })).success, false, 'one for one');
  eq((await (await fight({ main: 'Longsword', enemies: 2 })).attack({ Also: 'Ogre2' })).success, false, 'Also= without such a feat is refused');
});

await group('Damage of another type, asked for as its own dice', async () => {
  const b = await fight({ main: 'Blowgun', feats: ['blowgun_mastery'], inventory: [{ name: 'Needles', quantity: 50 }] });
  await b.swing({ Use: 'Paralytic Agent' }, 15, 1);
  const before = await b.lost();
  eq((await dice.currentReactionDie(b.sid)).dice, '1d12', 'Venomous Spit asks 1d12');
  await b.answer(8);
  eq(await b.lost() - before, 8, 'and it lands');
  const p = await fight({ main: 'Blowgun', feats: ['blowgun_mastery'], inventory: [{ name: 'Needles', quantity: 50 }] });
  engineDice(0);
  await p.swing({ Use: 'Paralytic Agent' }, 15, 1);
  ok((await p.conds()).includes('paralyzed'), 'a failed save paralyzes');
  await p.myTurn();
  ok(!(await p.conds()).includes('paralyzed'), 'until the start of the next turn');
  const t = await fight({ main: 'Handaxe', off: 'Torch', feats: ['weapon_and_torch_style'] });
  await t.swing({}, 15, 3);
  eq(await t.lost(), 8, 'Heated Steel: +PB fire');
  const lit = await t.swing({ Hand: 'off' }, 15, 3);
  ok((await t.conds()).includes('blinded'), `Blinding Light (${lit.reason || 'hit'})`);
});

await group('Free attacks come only when earned', async () => {
  const w = await fight({ main: 'Whip', off: 'Dagger', feats: ['whip_mastery'] });
  eq((await w.attack({ Use: 'Continues Cracking', Weapon: 'Dagger' })).success, false, 'not before the whip');
  await w.swing();
  ok((await w.swing({ Use: 'Continues Cracking', Weapon: 'Dagger' })).success, 'after it');
  eq((await w.attack({ Use: 'Continues Cracking', Weapon: 'Dagger' })).success, false, 'once each');
  const s = await fight({ main: 'Longsword', off: 'Shield', feats: ['shield_mastery'] });
  const b = await s.swing({ Use: 'Bashing' }, 15, 2);
  eq([b.damage, b.damageType], [5, 'bludgeoning'], 'Bashing with the shield');
  ok((await s.swing()).success, 'and the Attack action is still there');
  eq((await s.attack({ Use: 'Hammer the Blade' })).success, false, 'a feature of a feat not held is refused');
});

await group('Reactions and actions', async () => {
  const s = await fight({ main: 'Longsword', off: 'Shield', feats: ['shield_mastery'] });
  ok((await s.use('Shield Mastery', 'Portable Cover')).success, 'Portable Cover');
  const target = { type: 'player', id: s.pcId };
  eq((await martialDefense(s.sid, 1, await s.enemy(), target)).ac, 2, '+2 AC');
  eq((await s.use('Shield Mastery', 'Portable Cover')).success, false, 'one reaction');
  await s.myTurn();
  eq((await martialDefense(s.sid, 1, await s.enemy(), target)).ac, 0, 'over at the next turn');

  const m = await fight({ main: 'Quarterstaff', feats: ['three_mountains_style'] });
  const { recordDamage } = await svc('server/services/lastDamageService.js');
  await dbRun('UPDATE characters SET current_hp = 28 WHERE id = ?', [m.pcId]);
  await recordDamage(m.sid, 'player', m.pcId, { amount: 12, type: 'slashing', encounterSeq: 1 });
  const w = await m.use('Three Mountains Style', "Mountain's Ward");
  ok(w.success, `Mountain's Ward: ${w.reason || ''}`);
  await m.answer(7);
  const pc = await m.pc();
  eq([pc.current_hp, JSON.parse(pc.hit_dice_used)], [35, { d10: 1 }], 'the die comes off the damage and a Hit Die is spent');

  const club = await fight({ main: 'Musket', feats: ['musket_mastery'], inventory: [{ name: 'Bullets', quantity: 10 }] });
  ok((await club.use('Musket Mastery', 'Packed Powder')).success, 'Packed Powder');
  await club.myTurn();
  eq((await club.swing({}, 15, 9)).asked, '1d12 + 1d12', 'the packed shot');
  const plain = await club.use('Musket Mastery', 'Nonsense');
  ok(!plain.success && /Nothing was spent/.test(plain.line), 'an unknown feature is refused out loud');
});

await group('Movement', async () => {
  const q = await fight({ main: 'Quarterstaff', feats: ['quarterstaff_mastery'] });
  const run = (text) => processResponseMarkers(text, { sessionId: q.sid, characterId: q.pcId });
  await run('[ZONES: Zones="door,mire" Edges="door-mire:20:difficult" Places="Brannoc:door,Ogre1:mire"]');
  eq((await q.mark('MOVE', { Target: 'Brannoc', To: 'mire' })).feet, 20, 'difficult ground at no extra cost');
  const sp = await fight({ main: 'Spear', feats: ['spear_mastery'] });
  await processResponseMarkers('[ZONES: Zones="door,hall" Edges="door-hall:20" Places="Brannoc:door,Ogre1:hall"]', { sessionId: sp.sid, characterId: sp.pcId });
  const mvd = await sp.mark('MOVE', { Target: 'Ogre1', To: 'door' });
  eq([mvd.braced?.length, await sp.lost()], [1, 3], 'Braced: the Strength modifier');
  const c = await fight({ main: 'Club', feats: ['club_mastery'] });
  await c.swing();
  const oa = await c.mark('OPPORTUNITY_ATTACK', { Attacker: 'Ogre1', Target: 'Brannoc' });
  eq([oa.success, oa.reactionConsumed], [false, false], 'Staggering Impact: no opportunity attack');
  const bl = await fight({ main: 'Scimitar', feats: ['blowgun_and_scimitar_style'] });
  eq(await mv.speedFor(bl.sid, 'player', bl.pcId), 35, 'Battle Lungs +5');
});

await group('A companion who holds one gets it too', async () => {
  const f = await fight({ main: 'Longsword' });
  const npc = await insertRow('npcs', { name: 'Ysolde' });
  await insertRow('companions', { npc_id: npc, recruited_by_character_id: f.pcId, status: 'active', progression_type: 'class_based', companion_class: 'Fighter', companion_level: 4, companion_ability_scores: JSON.stringify(SCORES), companion_current_hp: 30, companion_max_hp: 30, armor_class: 14, companion_feats: JSON.stringify(['Greatclub Mastery']), equipment: JSON.stringify({ mainHand: { name: 'Greatclub' } }) });
  await dbRun('DELETE FROM combat_turn_state WHERE session_id = ?', [f.sid]);
  engineDice(0.8); // d20 17, d8 7
  const r = await f.mark('ATTACK', { Attacker: 'Ysolde', Target: 'Ogre1' });
  eq([r.hit, r.damage], [true, 17], '2d8 (7 + 7) + 3');
});

await group('What the DM is told', async () => {
  for (const [key, f] of MARTIAL_FEAT_DATA) {
    const lines = martialPromptLines([{ key, name: f.name }]).join('\n');
    ok(lines.startsWith(f.name), `${f.name} has a line`);
    for (const [name, x] of Object.entries(FEATURES[key])) if (x.run !== 'engine') ok(x.dm && lines.includes(x.dm), `${f.name}: the DM is told what to run for ${name}`);
  }
  ok(/Use="Sword of the Body"/.test(fm.featActionDirective([{ key: 'longsword_mastery', name: 'Longsword Mastery' }], 'I use Sword of the Body')), 'a feature the player names is marked');
  eq(fm.featActionDirective([], 'I use Sword of the Body'), '', 'not for one they do not hold');
});

finish();

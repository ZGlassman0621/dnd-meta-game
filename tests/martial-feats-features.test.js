// tests/martial-feats-features.test.js — manual-playable stage 3: the features
// martial-feats-engine.test.js does not reach, one by one.
import { svc, eq, ok, group, engineDice, SCORES, fight, finish, dbGet, dbRun, tl, mv, fm, dice, processResponseMarkers, martialDefense } from './helpers/martialFight.js';

const acNow = async (f) => (await martialDefense(f.sid, 1, await f.enemy(), { type: 'player', id: f.pcId })).ac;
const arrows = [{ name: 'Arrows', quantity: 40 }];
const bolts = [{ name: 'Bolts', quantity: 40 }];
const bullets = [{ name: 'Bullets', quantity: 40 }, { name: 'Sling Bullets', quantity: 40 }];
const needles = [{ name: 'Needles', quantity: 40 }];
/** Twenty feet between them, so a shot is not made with an enemy close by. */
const apart = (f) => processResponseMarkers('[ZONES: Zones="a,b" Edges="a-b:20" Places="Brannoc:a,Ogre1:b"]', { sessionId: f.sid, characterId: f.pcId });
const said = (r, start) => (r?.martialNotes || []).some((n) => n.startsWith(start));
const good = (r, msg) => ok(r?.success, `${msg}${r?.success ? '' : `: ${r?.reason}`}`);

await group('Profiles: dice, reach, range, properties, masteries', async () => {
  const want = [
    ['blowgun_mastery', 'Blowgun', { range: '50/200' }, needles], ['club_mastery', 'Club', { masteries: ['slow', 'topple'] }],
    ['dart_mastery', 'Dart', { masteries: ['nick', 'vex'] }], ['flail_mastery', 'Flail', { damageDice: '1d12', masteries: ['graze', 'sap'] }],
    ['greataxe_mastery', 'Greataxe', { masteries: ['cleave', 'graze'] }], ['halberd_mastery', 'Halberd', { masteries: ['cleave', 'push'] }],
    ['handaxe_mastery', 'Handaxe', { masteries: ['slow', 'vex'] }], ['hand_crossbow_mastery', 'Hand Crossbow', { masteries: ['nick', 'vex'] }, bolts],
    ['heavy_crossbow_mastery', 'Heavy Crossbow', { damageDice: '1d12', range: '150/600', masteries: ['push', 'slow'] }, bolts],
    ['light_hammer_mastery', 'Light Hammer', { damageDice: '1d6', masteries: ['nick', 'topple'] }], ['mace_mastery', 'Mace', { masteries: ['sap', 'slow'] }],
    ['maul_mastery', 'Maul', { masteries: ['push', 'topple'] }], ['musket_mastery', 'Musket', { range: '100/400', masteries: ['graze', 'slow'] }, bullets],
    ['pike_mastery', 'Pike', { masteries: ['push', 'slow'], reachBonus: 5 }], ['pistol_mastery', 'Pistol', { masteries: ['sap', 'vex'] }, bullets],
    ['quarterstaff_mastery', 'Quarterstaff', { masteries: ['push', 'topple'] }], ['rapier_mastery', 'Rapier', { masteries: ['graze', 'vex'] }],
    ['scimitar_mastery', 'Scimitar', { masteries: ['nick', 'slow'] }], ['shortbow_mastery', 'Shortbow', { masteries: ['slow', 'vex'] }, arrows],
    ['shortsword_mastery', 'Shortsword', { masteries: ['sap', 'vex'] }], ['sickle_mastery', 'Sickle', { masteries: ['graze', 'nick'] }],
    ['sling_mastery', 'Sling', { masteries: ['push', 'slow'] }, bullets], ['spear_mastery', 'Spear', { damageDice: '1d10' }],
    ['trident_mastery', 'Trident', { damageDice: '3d4', masteries: ['push', 'topple'] }], ['whip_mastery', 'Whip', { masteries: ['slow', 'topple'] }],
  ];
  for (const [feat, main, w, inventory = []] of want) {
    const p = await (await fight({ feats: [feat], main, inventory })).attack();
    ok(p?.pending, `${feat}: ${p?.reason || 'attacks'}`);
    for (const [k, v] of Object.entries(w)) {
      // Nick belongs to the off hand: it is live, but not spent on this hit.
      const got = k === 'masteries' ? [...(p.masteries || [])].sort() : k === 'reachBonus' || k === 'range' ? (await fight({ feats: [feat], main })) && (await svc('server/services/combatStatsService.js')).calculateCombatStats(await (await fight({ feats: [feat], main })).pc()).weapon[k] : p[k];
      eq(got, v, `${feat} ${k}`);
    }
  }
  const lc = async (feats) => { const f = await fight({ feats, main: 'Light Crossbow', inventory: bolts, level: 5 }); await f.swing(); return (await f.attack()).pending || false; };
  eq([await lc([]), await lc(['light_crossbow_mastery'])], [false, true], 'no Loading: the second shot of Extra Attack');
  const d = await fight({ feats: ['dagger_mastery'], main: 'Dagger' });
  await processResponseMarkers('[ZONES: Zones="a,b" Edges="a-b:30" Places="Brannoc:a,Ogre1:b"]', { sessionId: d.sid, characterId: d.pcId });
  eq((await d.attack({ Thrown: 'true' })).mode, null, 'a dagger thrown 30 feet is in short range');
  const s = await fight({ feats: ['spear_mastery'], main: 'Spear' });
  await processResponseMarkers('[ZONES: Zones="a,b" Edges="a-b:10" Places="Brannoc:a,Ogre1:b"]', { sessionId: s.sid, characterId: s.pcId });
  ok((await s.attack()).pending, 'a spear reaches 10 feet');
});

await group('Armor Class in hand', async () => {
  const { calculateCombatStats } = await svc('server/services/combatStatsService.js');
  const ac = (feats, equipment) => { const a = { ability_scores: JSON.stringify(SCORES), equipment: JSON.stringify(equipment), level: 4 }; return calculateCombatStats({ ...a, feats: JSON.stringify(feats) }).ac - calculateCombatStats({ ...a, feats: '[]' }).ac; };
  eq(ac(['Rapier Mastery'], { mainHand: { name: 'Rapier' }, offHand: { name: 'Dagger' } }), 2, 'Main Gauche');
  eq(ac(['Rapier Mastery'], { mainHand: { name: 'Rapier' } }), 0, 'not without the dagger');
  eq(ac(['Light Crossbow Mastery'], { mainHand: { name: 'Light Crossbow', tinkered: true } }), 1, 'Tinkering Touch');
  eq(ac(['Shielded Axe Style'], { mainHand: { name: 'Battleaxe' }, strappedShield: { name: 'Shield', acBonus: 3 } }), 2, 'half a shield, rounded up');
});

await group('Hidden, checks, critical riders', async () => {
  const d = await fight({ feats: ['dagger_mastery'], main: 'Dagger' });
  const { setField } = await svc('server/services/actionStateService.js');
  await setField(d.sid, 1, d.pcKey, 'hidden', { total: 20 });
  eq((await d.swing({}, 15, 9)).asked, '1d4 + 2d6', 'Sneaky Stabbing');
  eq((await fm.judgeFeatRider(d.pcId, 'Dagger stealth', 'skill', 'Stealth', true)).applies, true, 'Stealth with only daggers');
  const l = await fight({ feats: ['dagger_mastery'], main: 'Longsword' });
  eq((await fm.judgeFeatRider(l.pcId, 'Dagger stealth', 'skill', 'Stealth', true)).applies, false, 'not with a longsword');
  const h = await fight({ feats: ['halberd_mastery'], main: 'Halberd' });
  eq((await fm.judgeFeatRider(h.pcId, 'Halberd dismount', 'skill', 'Athletics', true)).applies, true, 'dismounting');
  const w = await fight({ feats: ['warhammer_mastery'], main: 'Warhammer' });
  eq((await fm.judgeFeatRider(w.pcId, 'Warhammer breach', 'ability', 'Strength', true)).applies, true, 'breaching');
  await d.myTurn();
  await d.mark('HIDE', { Target: 'Brannoc' });
  const cfg = JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [d.sid])).session_config);
  eq(cfg.pendingRoll?.advantage, 'advantage', 'Hide with daggers asks for two dice');
});

await group('Single-weapon features', async () => {
  let f = await fight({ feats: ['club_mastery'], main: 'Club' });
  eq((await f.swing({ Ally: 'true' })).asked, '1d12', 'Distraction Cudgel');
  f = await fight({ feats: ['dart_mastery'], main: 'Dart', inventory: [{ name: 'Dart', quantity: 9 }], level: 5 });
  await apart(f);
  await f.swing({ Thrown: 'true' }, 2);
  eq((await f.attack({ Thrown: 'true' })).mode, 'advantage', 'Circle It');
  f = await fight({ feats: ['greataxe_mastery'], main: 'Greataxe' });
  await f.swing();
  eq(await acNow(f), 2, 'Warding Swings');
  f = await fight({ feats: ['handaxe_mastery'], main: 'Handaxe', enemies: 2 });
  await f.swing({ Thrown: 'true', Also: 'Ogre2' });
  eq([await f.lost(0), await f.lost(1)], [8, 8], 'Ricochet');
  f = await fight({ feats: ['hand_crossbow_mastery'], main: 'Hand Crossbow', inventory: bolts });
  good(await f.swing({ Use: 'Quick Draw' }), 'Quick Draw');
  good(await f.swing(), 'and the Attack action after it');
  eq((await f.attack({ Use: 'Quick Draw' })).success, false, 'once a fight');
  f = await fight({ feats: ['heavy_crossbow_mastery'], main: 'Heavy Crossbow', inventory: bolts, ac: 16 });
  eq((await f.swing({}, 10)).hit, true, 'Armor Piercing: 14 against 16');
  f = await fight({ feats: ['lance_mastery'], main: 'Lance', enemies: 2 });
  const lance = await f.swing({ Use: 'Destructive Delivery', Also: 'Ogre2' }, 15, 6);
  eq([lance.damage, await f.lost(1), JSON.parse((await f.pc()).equipment).mainHand], [25, 25, undefined], 'Destructive Delivery: 6 + 3 + 16, to both, and the lance is gone');
  f = await fight({ feats: ['light_crossbow_mastery'], main: 'Light Crossbow', inventory: bolts });
  good(await f.swing({ Use: 'Added Pressure' }), 'Added Pressure');
  await f.myTurn(); await f.swing();
  eq((await f.attack({ Use: 'Added Pressure' })).success, false, 'not after the Attack action');
  f = await fight({ feats: ['light_hammer_mastery'], main: 'Light Hammer' });
  await dbRun("UPDATE combat_enemies SET active_conditions = '[\"prone\"]' WHERE id = ?", [f.foes[0].id]);
  eq((await f.swing()).asked, '1d6 + 1d12', 'Beat to Death');
  good(await (await fight({ feats: ['light_hammer_mastery'], main: 'Light Hammer' })).use('Light Hammer Mastery', 'Erect Fortification'), 'Erect Fortification');
  f = await fight({ feats: ['longbow_mastery'], main: 'Longbow', inventory: arrows });
  await apart(f);
  const lb = await f.swing({ Mastery: 'sap', Use: 'Prepared Position' });
  eq([lb.damage, lb.mode, !!lb.sappedTarget], [10, 'advantage', true], 'Longbow: 5 + 2 + 3, advantage, a called Sap');
  f = await fight({ feats: ['mace_mastery'], main: 'Mace' });
  eq((await f.swing({ Use: 'Ball on a Stick' })).damage, 11, 'Ball on a Stick: 5 + 3 + 3');
  f = await fight({ feats: ['maul_mastery'], main: 'Maul', ac: 14 });
  await f.swing({ Use: 'Pulverize' });
  eq((await f.enemy()).armor_class, 12, 'Pulverize');
  f = await fight({ feats: ['musket_mastery'], main: 'Musket', inventory: bullets });
  const butt = await f.swing({ Use: 'Solid Construction' });
  eq([butt.asked, butt.damageType, butt.damage], ['1d8', 'bludgeoning', 8], 'Solid Construction');
  f = await fight({ feats: ['pike_mastery'], main: 'Pike' });
  await processResponseMarkers('[ZONES: Zones="a,b" Edges="a-b:15" Places="Brannoc:a,Ogre1:b"]', { sessionId: f.sid, characterId: f.pcId });
  eq((await f.swing()).damage, 14, 'Damaging Distance at 15 feet: 5 + 3 + 6');
  good(await f.use('Pike Mastery', 'Pole Vaulting'), 'Pole Vaulting');
  eq((await mv.moveBudget(f.sid, 1, f.pcKey)).spent, -10, 'ten feet given back');
  f = await fight({ feats: ['pistol_mastery'], main: 'Pistol', inventory: [{ name: 'Bullets', quantity: 5, fine: 5 }] });
  const shot = await f.swing();
  eq([shot.damage, shot.mode, JSON.parse((await f.pc()).inventory)[0].fine], [9, null, 4], 'crafted bullets, and no close-quarters penalty');
  f = await fight({ feats: ['quarterstaff_mastery'], main: 'Quarterstaff' });
  eq((await f.swing({ Use: 'Vaulting Assault' })).damage, 3, 'Vaulting Assault');
  f = await fight({ feats: ['shortbow_mastery'], main: 'Shortbow', inventory: arrows });
  eq((await f.swing({ Use: 'Second Arrow' })).asked, '1d6 + 1d6', 'Second Arrow');
  good(await f.swing({ Use: 'Disengaging Shot' }), 'Disengaging Shot on the bonus action');
  f = await fight({ feats: ['shortsword_mastery'], main: 'Shortsword', off: 'Shield', equipment: { armor: { name: 'Plate' } } });
  eq((await f.swing()).damage, 9, 'Testudo: AC 20, +1');
  await f.nextTurn();
  eq((await f.mark('OPPORTUNITY_ATTACK', { Attacker: 'Brannoc', Target: 'Ogre1' })).pendingAttack?.mode, 'advantage', 'Close Quarters');
  f = await fight({ feats: ['sickle_mastery'], main: 'Sickle' });
  good(await f.use('Sickle Mastery', 'Sharpen Sickles'), 'Sharpen Sickles');
  await f.myTurn();
  eq((await f.swing()).damage, 10, '+2 next turn');
  f = await fight({ feats: ['sling_mastery'], main: 'Sling', inventory: bullets, stats: { size: 'Huge' } });
  eq((await f.swing({ Use: 'Skirmishing' })).asked, '1d4 + 2d6', 'The Bigger They Are: Medium against Huge');
  eq((await mv.moveBudget(f.sid, 1, f.pcKey)).dashed, true, 'Skirmishing dashes');
  f = await fight({ feats: ['sling_mastery'], main: 'Sling', inventory: bullets });
  eq((await f.swing({ Use: 'High Impact' })).asked, '1d4', 'High Impact');
  f = await fight({ feats: ['spear_mastery'], main: 'Spear' });
  eq((await f.swing({ Use: 'Warding Swing' })).damageType, 'bludgeoning', 'Warding Swing');
  f = await fight({ feats: ['trident_mastery'], main: 'Trident' });
  engineDice(0);
  good(await f.use('Trident Mastery', 'Sword Catcher', { Target: 'Ogre1', Type: 'strength' }), 'Sword Catcher');
  f = await fight({ feats: ['war_pick_mastery'], main: 'War Pick', off: 'Shield', level: 5 });
  await f.swing({ Type: 'bludgeoning' });
  eq((await f.swing()).asked, '1d8 + 2d6', 'Blunt and Tear');
  f = await fight({ feats: ['warhammer_mastery'], main: 'Warhammer' });
  eq((await f.swing()).damage, 10, 'weight behind it: 5 + 3 + Con 2');
  eq((await (await fight({ feats: ['whip_mastery'], main: 'Whip' })).swing({ Type: 'thunder' })).damageType, 'thunder', 'a thunder whip');
});

await group('Weapons made ready out of a fight', async () => {
  const gear = async (o, feat, opt, more) => { const f = await fight(o); await dbRun("UPDATE combat_enemies SET status = 'dead' WHERE session_id = ?", [f.sid]); const r = await f.use(feat, opt, more); return [r, JSON.parse((await f.pc()).equipment), JSON.parse((await f.pc()).inventory), f]; };
  let [r, eqp, inv, f] = await gear({ feats: ['light_crossbow_mastery'], main: 'Light Crossbow' }, 'Light Crossbow Mastery', 'Tinkering Touch');
  good(r, 'Tinkering Touch'); eq(eqp.mainHand.tinkered, true, 'recorded on the crossbow');
  [r, eqp, inv, f] = await gear({ feats: ['morningstar_mastery'], main: 'Morningstar' }, 'Morningstar Mastery', 'Long Hafted');
  good(r, 'Long Hafted');
  const { calculateCombatStats } = await svc('server/services/combatStatsService.js');
  const w = calculateCombatStats(await f.pc()).weapon;
  eq([w.damageDice, w.properties.includes('reach')], ['1d12', true], '1d12 in two hands, with reach');
  [r, eqp, inv] = await gear({ feats: ['shielded_axe_style'], main: 'Battleaxe', inventory: [{ name: 'Shield' }] }, 'Shielded Axe Style', 'Strap Shield');
  good(r, 'Strap Shield'); eq([eqp.strappedShield.name, inv.length], ['Shield', 0], 'from the pack to the arm');
  [r, eqp, inv] = await gear({ feats: ['pistol_mastery'], main: 'Pistol' }, 'Pistol Mastery', 'Improvised Reloader');
  good(r, 'Improvised Reloader'); eq(inv[0].quantity, 20, 'PB x 10 bullets');
  [r, eqp, inv, f] = await gear({ feats: ['morningstar_and_wand_style'], main: 'Morningstar', off: 'Wand of Magic Missiles' }, 'Morningstar and Wand Style', 'Derived Essence', { Type: 'force' });
  good(r, 'Derived Essence');
  eq(JSON.parse((await f.pc()).feats)[0].essence, 'force', 'held');
  await fm.resetFeatUses(f.pcId, 'short');
  eq(JSON.parse((await f.pc()).feats)[0].essence, undefined, 'until a short rest');
});

await group('Weapon-pair styles', async () => {
  let f = await fight({ feats: ['bear_fang_style'], main: 'Battleaxe', off: 'Dagger' });
  ok(said(await f.swing({ Use: 'Close In' }), 'Close In'), 'grapples');
  await f.myTurn();
  const jaws = await f.swing();
  eq([jaws.mode, jaws.damage], ['advantage', 10], 'Closing Jaws: advantage, and +2 after one turn');
  f = await fight({ feats: ['blowgun_and_scimitar_style'], main: 'Scimitar', off: 'Scimitar', inventory: [{ name: 'Blowgun' }, ...needles], level: 5 });
  await f.swing();
  eq((await f.attack({ Use: 'Slashing and Piercing' })).success, false, 'not after one scimitar attack');
  await f.swing();
  good(await f.swing({ Use: 'Slashing and Piercing' }, 15, 1), 'after two');
  f = await fight({ feats: ['greatclub_and_dart_style'], main: 'Greatclub', inventory: [{ name: 'Darts', quantity: 10 }], level: 5 });
  const dart = await f.swing({ Weapon: 'Dart', Thrown: 'true' });
  eq(dart.asked, '1d4 + 1d8', 'Batter Up');
  const nail = await f.swing();
  ok(said(nail, 'Hammering The Nails: 1'), 'Hammering The Nails');
  await f.myTurn();
  good(await f.use('Greatclub and Dart Style', 'Reload Darts'), 'Reload Darts');
  await f.myTurn();
  ok(said(await f.swing({ Use: 'Piercing Club' }), 'Piercing Club'), 'Piercing Club asks 1d4');
  f = await fight({ feats: ['hammer_and_piton_style'], main: 'Warhammer', inventory: [{ name: 'Piton', quantity: 10 }], level: 5 });
  ok(said(await f.swing({ Use: 'Secure Hold', Weapon: 'Piton' }), 'a piton is fixed'), 'Secure Hold');
  const had = await f.lost();
  good(await f.use('Hammer and Piton Style', 'Recover Pitons'), 'Recover Pitons');
  await f.answer(4);
  eq(await f.lost() - had, 7, '1d6 + 3 force');
  f = await fight({ feats: ["hammer's_edge_style"], main: 'Longsword', off: 'Warhammer', stats: { resistances: ['slashing'] } });
  const both = await f.swing({ Use: 'Hammer the Blade' }, 15, 9);
  eq([both.asked, both.damageType, await f.lost()], ['1d8 + 1d8', 'slashing', 12], 'Hammer the Blade ignores resistance');
  f = await fight({ feats: ["hammer's_edge_style"], main: 'Longsword', off: 'Warhammer' });
  await f.swing(); await f.swing({ Hand: 'off' });
  ok((await f.conds()).includes('prone'), 'Hammer and Anvil');
  f = await fight({ feats: ['hand_crossbow_and_greatsword_style'], main: 'Greatsword', inventory: [{ name: 'Hand Crossbow' }, ...bolts] });
  good(await f.use('Hand Crossbow and Greatsword Style', 'Rappelling Shot'), 'Rappelling Shot');
  await f.mark('MOVE', { Target: 'Brannoc', To: 'far side', Distance: '35' });
  await processResponseMarkers('[ZONES: Zones="far side" Places="Brannoc:far side,Ogre1:far side"]', { sessionId: f.sid, characterId: f.pcId });
  eq((await f.swing()).asked, '2d6 + 3d6', 'after 30 feet, +3d6');
  good(await f.swing({ Use: 'Unexpected Punctuation' }), 'Unexpected Punctuation');
  f = await fight({ feats: ['hand_crossbow_and_greatsword_style'], main: 'Hand Crossbow', off: 'Greatsword', inventory: bolts });
  await f.swing();
  good(await f.swing({ Use: 'The Second One' }), 'The Second One');
  f = await fight({ feats: ['maul_and_greataxe_style'], main: 'Greataxe', off: 'Maul', enemies: 3 });
  const brutal = await f.swing({ Use: 'Brutal Impact', Also: 'Ogre2, Ogre3', Weapon: 'Maul' }, 15, 10);
  eq([brutal.asked, await f.lost(0), await f.lost(1), await f.lost(2)], ['2d6 + 2d6', 13, 13, 13], 'Brutal Impact');
  f = await fight({ feats: ['morningstar_and_wand_style'], main: 'Morningstar', off: 'Wand of Magic Missiles', scores: { ...SCORES, int: 20 } });
  eq((await f.swing({ Use: 'Martial Wand' })).damage, 10, 'Martial Wand, with Intelligence');
  good(await f.swing(), 'and it was free');
  f = await fight({ feats: ['shielded_axe_style'], main: 'Battleaxe', off: 'Shield' });
  eq((await f.swing()).damage, 10, 'Weighted Impact: +2');
  f = await fight({ feats: ['spinning_halberd_style'], main: 'Halberd' });
  await f.swing();
  eq(await acNow(f), 2, 'Warding Reach');
  eq((await f.swing({ Use: 'Spinning Assailment' }, 15, 2)).asked, '1d4', 'Spinning Assailment');
  f = await fight({ feats: ['three_mountains_style'], main: 'Quarterstaff', level: 11 });
  engineDice(0);
  for (let i = 0; i < 3; i++) await f.swing();
  ok((await f.conds()).includes('poisoned'), 'Nauseating Impacts');
  const lost = await f.lost();
  good(await f.use('Three Mountains Style', 'Three Points', { Type: 'force' }), 'Three Points');
  eq(await f.lost() - lost, 16, 'proficiency bonus squared');
  f = await fight({ feats: ['trident_and_net_style'], main: 'Trident', off: 'Net' });
  engineDice(0);
  await f.swing({ Use: 'Quick Net' });
  ok((await f.conds()).includes('restrained'), 'Quick Net');
  await f.myTurn();
  ok(/2d6/.test((await f.swing()).asked), 'Flop the Fish');
  f = await fight({ feats: ['turtle_dart_style'], main: 'Shortsword', off: 'Shield', equipment: { armor: { name: 'Plate' } } });
  good(await f.use('Turtle Dart Style', 'Deadly Emplacement'), 'Deadly Emplacement');
  eq([(await f.swing()).asked, await mv.speedFor(f.sid, 'player', f.pcId)], ['1d10', 0], 'd10, and no moving');
  const st = await (await svc('server/services/actionStateService.js')).getEntry(f.sid, 1, f.pcKey);
  ok(st.disengage, 'Slow and Steady');
  await processResponseMarkers('[ZONES: Zones="a,b" Edges="a-b:20" Places="Brannoc:a,Ogre1:b"]', { sessionId: f.sid, characterId: f.pcId });
  await f.nextTurn();
  eq((await f.mark('MOVE', { Target: 'Ogre1', To: 'a' })).provoked, ['Brannoc'], 'Readied Defense');
});

await group('Spellrazor', async () => {
  const f = await fight({ feats: ['spellrazor_style'], main: 'Dagger' });
  await dbRun("UPDATE characters SET class = 'Wizard', known_cantrips = '[\"Shocking Grasp\",\"Fire Bolt\"]', inventory = '[{\"name\":\"Component Pouch\"}]' WHERE id = ?", [f.pcId]);
  await f.swing();
  const c = await f.mark('SPELL_CAST', { Spell: 'Shocking Grasp', Level: 0, Target: 'Ogre1' });
  good(c, 'Slice and Spark: a touch cantrip inside the Attack action');
  eq((await f.mark('SPELL_CAST', { Spell: 'Shocking Grasp', Level: 0, Target: 'Ogre1' })).success, false, 'one');
  await f.myTurn();
  const r = await f.swing();
  ok(said(r, 'Spark the Slicer: 2 lightning'), `Spark the Slicer (${r.martialNotes})`);
  await f.myTurn();
  good(await f.mark('SPELL_CAST', { Spell: 'Fire Bolt', Level: 0, Target: 'Ogre1' }), 'Fire Bolt');
  good(await f.swing({ Use: 'Spark and Slice' }), 'Spark and Slice');
});

await group('The rest', async () => {
  let f = await fight({ feats: ['quarterstaff_mastery'], main: 'Quarterstaff' });
  const { applyTableDamageToParty } = await svc('server/services/damageTableService.js');
  engineDice(0.5); // 2d6 = 8
  await applyTableDamageToParty(f.sid, 1, { kind: 'player', id: f.pcId, name: 'Brannoc' }, { kind: 'fall', feet: 20, dice: '2d6', type: 'bludgeoning' }, f.pcId);
  const after = (await f.pc()).current_hp;
  await f.answer(5);
  eq([after, (await f.pc()).current_hp], [32, 37], 'Assisted Traversal: the player rolls 1d6 off the fall');
  f = await fight({ feats: ['morningstar_and_wand_style'], main: 'Morningstar', off: 'Wand of Magic Missiles' });
  good(await f.use('Morningstar and Wand Style', 'Derived Essence', { Type: 'force' }), 'Derived Essence in a fight');
  await f.swing();
  const before = await f.lost();
  await f.answer(6);
  eq(await f.lost() - before, 6, '+1d8 of the wand\'s type');
  for (const feat of ['halberd_mastery', 'spinning_halberd_style']) eq((await (await fight({ feats: [feat], main: 'Halberd' })).swing({ Type: 'piercing' })).damageType, 'piercing', `${feat}: the type chosen`);
  const one = await fight({ feats: ['lance_mastery'], main: 'Lance', off: 'Shield' });
  ok((await one.attack()).pending, 'Horseless Technique: a lance and a shield');
  for (const [feat, a, b] of [['shielded_axe_style', 'Battleaxe', 'Handaxe'], ['anvil_of_thunder_style', 'Battleaxe', 'Warhammer'], ["hammer's_edge_style", 'Longsword', 'Warhammer'], ['bear_fang_style', 'Battleaxe', 'Dagger']]) {
    const g = await fight({ feats: [feat], main: a, off: b });
    await g.swing();
    good(await g.swing({ Hand: 'off' }), `${feat}: ${a} and ${b} are both Light`);
    const bonus = (await tl.getBudget(g.sid, 1, g.pcKey))?.bonusSpent;
    if (feat !== 'bear_fang_style') ok(!bonus, `${feat}: with Nick, no bonus action`);
  }
  const no = await fight({ main: 'Battleaxe', off: 'Warhammer' });
  await no.swing();
  eq((await no.attack({ Hand: 'off' })).success, false, 'without the style they are not Light');
  const s = await fight({ feats: ['shield_mastery'], main: 'Longsword', off: 'Shield' });
  eq((await s.swing({ Weapon: 'Shield', Thrown: 'true' }, 15, 2)).damage, 5, 'The Best Defense: a thrown shield');
});

finish();

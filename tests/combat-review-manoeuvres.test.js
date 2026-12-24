/**
 * combat-systems-review: what bodies do in a fight (Zach, 2026-12-23).
 * Q34 flanking, Q36 grapple / shove / prone, Q17 knockout, Q37 the ammunition die,
 * Q40 Legendary Resistance, Q41 summons, and leaving somebody's reach.
 *
 * Run: npm test combat-review-manoeuvres
 */
import { atTheTable, check, companion, dbAll, dbGet, dbRun, facts, fight, finish, group, hero, safeParse, svc, withDice, withFaces, D, BEAST, HUMANOID } from './helpers/reviewFight.js';

await svc('combatMarkerService'); await svc('manoeuvreService'); await svc('summonService'); await svc('spellCastService'); await svc('partyAttackService');
const { flankBonus } = await svc('manoeuvreService');
const { getConditions, addCondition } = await svc('conditionService');
const { conditionDefenseEffects } = await svc('conditionService');
const { usageDieAfter } = await svc('combatHouseRules');
const { dieFor } = await svc('usageDieService');
const { settleOutOfCombatRoll } = await svc('playerRollService');
const { parseKnockout, takeKnockout } = await svc('knockoutService');
const { rollEnemySave } = await svc('enemySpellService');
const { moveBudget } = await svc('movementService');
const { getOffer } = await svc('reactionOfferService');
const { resolveEnemyAttack } = await svc('enemyCombatService');
const spent = async (f, x, key = x.me.key) => (await moveBudget(f.sessionId, x.seq, key))?.spent;

await group('Q34: flanking', async () => {
  const f = await hero(); await companion(f, 'Ulf');
  const x = await fight(f, ['Bandit A', 'Bandit B', 'Bandit C']);
  const [a, b] = x.foes;
  const r = await f.mark('FLANK', { Attacker: 'Player', Target: 'Bandit A', With: 'Ulf' });
  check(r.success && /\+2/.test(r.line), 'the hero circles behind a bandit Ulf is fighting');
  check(await flankBonus(f.sessionId, x.seq, x.me.key, a.key) === 2 && await flankBonus(f.sessionId, x.seq, x.comps[0].key, a.key) === 2, '+2 to both');
  check(await flankBonus(f.sessionId, x.seq, x.me.key, a.key, { ranged: true }) === 0, 'melee only');
  check(await flankBonus(f.sessionId, x.seq, x.me.key, b.key) === 0, 'against that bandit only');
  check(await spent(f, x) === 10, 'it is paid for in movement');
  await f.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit A' });
  const p = (await f.cfg()).pendingAttack;
  check(p.attackBonus === 7 && p.flank === 2 && p.mode !== 'advantage', 'the attack is +5 and 2 for the flank, and not advantage');
  await f.comps[0].set('active_conditions', '["stunned"]');
  check(await flankBonus(f.sessionId, x.seq, x.me.key, a.key) === 0, 'a stunned partner flanks nobody');
  await f.comps[0].set('active_conditions', '[]');
  await f.mark('MOVE', { Target: 'Player', To: 'the door', Distance: 10 });
  check(await flankBonus(f.sessionId, x.seq, x.comps[0].key, a.key) === 0, 'and it ends when one of them walks off');
});

await group('live scene 6: circling, or getting up, and striking in one breath', async () => {
  const { processResponseMarkers } = await svc('markerPipeline');
  const f = await hero(); await companion(f, 'Ulf');
  await fight(f, ['Bandit A']);
  await processResponseMarkers('You slip behind him and strike. [FLANK: Attacker="Player" Target="Bandit A" With="Ulf"] [ATTACK: Attacker="Player" Target="Bandit A"]', { sessionId: f.sessionId, characterId: f.characterId });
  const p = (await f.cfg()).pendingAttack;
  check(p?.flank === 2 && p.attackBonus === 7, `the flank counts for that very blow (${p?.attackBonus})`);
  const g = await hero(); await fight(g, ['Bandit A']);
  await g.set('active_conditions', '["prone"]');
  await processResponseMarkers('Up, and at him. [ATTACK: Attacker="Player" Target="Bandit A"] [STAND: Target="Player"]', { sessionId: g.sessionId, characterId: g.characterId });
  check((await g.cfg()).pendingAttack?.mode === null && !/prone/.test((await g.pc()).active_conditions), 'on their feet before they swing: no disadvantage');
});

await group('Q34: where there is no flanking', async () => {
  const f = await hero(); await companion(f, 'Ulf');
  const x = await fight(f, ['Bandit A', 'Bandit B', 'Bandit C']);
  const go = () => f.mark('FLANK', { Attacker: 'Player', Target: 'Bandit A', With: 'Ulf' });
  await facts.changeFacts(f.sessionId, x.seq, (k) => { k.narrow = true; });
  check((await go()).success === false, 'a passage with no room to circle');
  await facts.changeFacts(f.sessionId, x.seq, (k) => { k.narrow = false; });
  await f.mark('FORMATION', { Members: 'Bandit A, Bandit B, Bandit C' });
  check(/cover each other/.test((await go()).reason), 'enemies back to back');
  await x.foes[1].set('current_hp', 0); await x.foes[1].set('status', 'dead'); await x.foes[2].set('status', 'dead'); await x.foes[2].set('current_hp', 0);
  check((await go()).success, 'one left standing has nobody at its back');
  check((await f.mark('FLANK', { Attacker: 'Player', Target: 'Bandit A', With: 'Bandit B' })).success === false, 'nobody flanks with an enemy');
});

await group('Q34: brushing past a guard costs a blow, and enemies flank too', async () => {
  const f = await hero({ hp: 40, maxHp: 40 }); await companion(f, 'Ulf');
  const x = await fight(f, ['Bandit A', 'Bandit B']);
  const r = await withDice(0.5, () => f.mark('FLANK', { Attacker: 'Player', Target: 'Bandit A', With: 'Ulf', Past: 'Bandit B' }));
  check(r.success && r.opportunities.length === 1 && r.opportunities[0].result.attack?.type === 'enemy_attack', 'the guard strikes at the opening');
  const g = await hero(); const y = await fight(g, ['Bandit A', 'Bandit B'], { first: 'foes' });
  const e = await g.mark('FLANK', { Attacker: 'Bandit A', Target: 'Player', With: 'Bandit B' });
  check(e.success && /between/.test(e.line), 'two bandits get the hero between them');
  const hit = await withFaces([[10, 20], [3, 6]], () => resolveEnemyAttack(g.sessionId, y.seq, 'Bandit A', { type: 'player', id: g.characterId, name: 'Player', armorClass: 12 }, {}));
  check(hit.totalToHit === 10 + 4 + 2, 'their attack carries +2');
});

await group('Leaving reach: enemies strike, the player is asked, a companion strikes', async () => {
  const f = await hero({ hp: 40, maxHp: 40 });
  const x = await fight(f, ['Bandit A']);
  await f.mark('ZONES', { Zones: 'hall,yard', Edges: 'hall-yard:20' });
  const r = await withDice(0.5, () => f.mark('MOVE', { Target: 'Player', To: 'yard' }));
  check(r.success && r.opportunities.length === 1, 'the hero walks away from a bandit: one blow');
  const again = await hero({ hp: 40, maxHp: 40 }); await fight(again, ['Bandit A']);
  await again.mark('ZONES', { Zones: 'hall,yard', Edges: 'hall-yard:20' });
  await again.mark('DISENGAGE', { Target: 'Player' });
  check((await again.mark('MOVE', { Target: 'Player', To: 'yard' })).opportunities.length === 0, 'Disengaged: none');
  const g = await hero(); await companion(g, 'Ulf');
  const y = await fight(g, ['Bandit A'], { first: 'foes' });
  await g.mark('ZONES', { Zones: 'hall,yard', Edges: 'hall-yard:20' });
  const m = await withDice(0.5, () => g.mark('MOVE', { Target: 'Bandit A', To: 'yard' }));
  const offer = await getOffer(g.sessionId);
  check(offer?.kind === 'replay' && /OPPORTUNITY_ATTACK/.test(offer.marker), 'the enemy leaves: the player is asked whether to strike');
  check(m.opportunities.length === 1 && m.opportunities[0].result.attack?.attackerKind === 'companion', 'and Ulf strikes');
  check(y.foes.length === 1, 'one enemy');
});

await group('Q36: shove, grapple, drop prone, stand up', async () => {
  const f = await hero();
  const x = await fight(f, ['Bandit', { name: 'Ogre King', stats: { ...HUMANOID, size: 'Huge' } }]);
  const [b] = x.foes;
  let r = await withFaces([[2, 20]], () => f.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Bandit', Choice: 'prone' }));
  check(r.success && r.landed && (await getConditions('enemy', b.id)).includes('prone'), 'shoved off their feet (DC 13, rolled 2)');
  check((await f.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Bandit', Choice: 'grapple' })).success === false, 'it took the one attack of the turn');
  const g = await hero(); const y = await fight(g, ['Bandit', { name: 'Ogre King', stats: { ...HUMANOID, size: 'Huge' } }]);
  r = await withFaces([[20, 20]], () => g.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Bandit', Choice: 'grapple' }));
  check(r.success && r.landed === false, 'a natural 20 on the save holds');
  const h = await hero({ level: 5 }); await fight(h, ['Bandit', { name: 'Ogre King', stats: { ...HUMANOID, size: 'Huge' } }]);
  check(/too big/.test((await h.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Ogre King', Choice: 'push' })).reason), 'not two sizes up');
  await h.set('equipment', JSON.stringify({ mainHand: { name: 'Longsword' }, offHand: { name: 'Shield' } }));
  check(/no hand free/.test((await h.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Bandit', Choice: 'grapple' })).reason), 'a grapple needs a free hand');
  await withFaces([[2, 20]], () => h.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Bandit', Choice: 'push' }));
  check((await h.mark('UNARMED_STRIKE', { Attacker: 'Player', Target: 'Bandit', Choice: 'prone' })).success, 'level 5: two attacks, two shoves');
  check((await h.mark('DROP_PRONE', { Target: 'Player' })).success && (await getConditions('player', h.characterId)).includes('prone'), 'dropping flat is free');
  const seq = (await dbGet('SELECT MAX(encounter_seq) AS m FROM combat_turn_state WHERE session_id = ?', [h.sessionId])).m;
  const key = (await svc('turnLedgerService')).ledgerKeyForPlayer;
  check((await moveBudget(h.sessionId, seq, await key(h.characterId))).spent === 0, 'and costs no movement');
  check((await h.mark('STAND', { Target: 'Player' })).feet === 15 && !(await getConditions('player', h.characterId)).includes('prone'), 'standing costs half: 15 of 30');
  await h.mark('DROP_PRONE', { Target: 'Player' });
  await h.mark('CONDITION_REMOVE', { Target: 'Player', Condition: 'prone' });
  check((await moveBudget(h.sessionId, seq, await key(h.characterId))).spent === 30, 'getting up by CONDITION_REMOVE costs the same');
  await h.mark('DROP_PRONE', { Target: 'Player' });
  check(/movement/.test((await h.mark('STAND', { Target: 'Player' })).reason), 'and with nothing left they stay down');
  check(conditionDefenseEffects(['prone'], { ranged: true }).attackerDisadvantage && conditionDefenseEffects(['prone'], { ranged: false }).attackerAdvantage, 'prone: harder to hit from range, easier up close');
  check(y.foes.length === 2, 'fixture');
});

await group('Q36: an enemy shoves the player, who rolls', async () => {
  const t = await atTheTable();
  const f = await hero({ hp: 30, maxHp: 30 }); const x = await fight(f, ['Bandit'], { first: 'foes' });
  const r = await f.mark('UNARMED_STRIKE', { Attacker: 'Bandit', Target: 'Player', Choice: 'prone' });
  check(r.pending && /Strength/.test((await f.cfg()).pendingRoll?.name || ''), 'the better of the two saves is asked for, theirs to roll');
  await x.next();
  const body = await t.play(f, '1');
  check((await getConditions('player', f.characterId)).includes('prone'), 'a natural 1: down');
  check(/off your feet/.test(body.narrative) && !/DC|\bAC\b/.test(body.narrative), 'said plainly, with no number to beat');
});

await group('Q17: knocking somebody out', async () => {
  check(parseKnockout('8, knock out').wanted && parseKnockout('8 and knock him out').rest === '8' && parseKnockout('12, nonlethal').wanted, 'said with the damage');
  check(!parseKnockout('I knock out the guard').wanted && !parseKnockout('8').wanted, 'words alone are an action, a number alone is a number');
  const t = await atTheTable();
  const f = await hero(); const x = await fight(f, [{ name: 'Bandit', hp: 4 }, 'Thug', 'Cutter']);
  await f.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit' });
  let body = await t.play(f, '18');
  check(body.rollPrompts.some((p) => /knock out/i.test(p)), 'offered on a hit against somebody with a mind');
  body = await t.play(f, '8, knock out');
  const b = await x.foes[0].row();
  check(b.status === 'settled' && b.out_reason === 'unconscious' && b.current_hp === 0, 'alive, out cold, however far the damage overshoots');
  check(/out cold/.test(body.narrative) && !/falls dead/.test(body.narrative), 'and told so');
  check(!(await dbGet('SELECT 1 AS ok FROM combat_death_events WHERE enemy_id = ?', [b.id])), 'no death on record');
  check((await facts.markedTurnState(f.sessionId, x.seq))?.turnOrder.find((c) => c.name === 'Bandit').out === 'unconscious', 'the turn order says unconscious');
  const g = await hero({ equipment: { mainHand: { name: 'Shortbow' } }, items: [{ name: 'Arrows', quantity: 20 }] });
  const y = await fight(g, [{ name: 'Bandit', hp: 2 }, 'Thug']);
  await g.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit' });
  await t.play(g, '18'); await t.play(g, '6, knock out');
  check((await y.foes[0].row()).status === 'dead', 'an arrow kills whatever is said');
});

await group('Q17: enemies who want prisoners', async () => {
  const f = await hero({ hp: 3 }); const u = await companion(f, 'Ulf', { hp: 3 });
  const x = await fight(f, ['Bandit'], { first: 'foes', want: 'capture' });
  const blow = (target, opts = {}) => withFaces([[19, 20], [6, 6]], () => resolveEnemyAttack(f.sessionId, x.seq, 'Bandit', target, opts));
  await blow({ type: 'companion', id: u.id, name: 'Ulf', armorClass: 10 });
  const row = await u.row();
  check(row.companion_current_hp === 0 && row.death_save_successes === 3, 'Ulf is knocked out and stable, not dying');
});

await group('Q37: the ammunition die', async () => {
  check(usageDieAfter(10, 2) === 8 && usageDieAfter(10, 3) === 10 && usageDieAfter(4, 1) === 0, 'd10 shrinks on 1 or 2; past the d4 it is dry');
  const bow = { equipment: { mainHand: { name: 'Shortbow' } }, items: [{ name: 'Arrows', quantity: 20 }] };
  const f = await hero(bow);
  const u = await companion(f, 'Ulf', { progression_type: 'class_based', equipment: JSON.stringify({ mainHand: { name: 'Light Crossbow' } }), inventory: JSON.stringify([{ name: 'Bolts', quantity: 20 }]) });
  const x = await fight(f, [{ name: 'Bandit', hp: 60, stats: { ...HUMANOID, actions: [{ name: 'Light Crossbow', kind: 'ranged', attackBonus: 3, damage: [{ dice: '1d8+1' }] }] } }]);
  await f.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit' });
  check(safeParse((await f.pc()).inventory, [])[0].quantity === 20, 'arrows are not counted');
  await x.next(); const shot = await withDice(0.5, () => f.mark('ATTACK', { Attacker: 'Ulf', Target: 'Bandit' })); if (!shot.success) console.log(shot.reason);
  await x.next(); await withDice(0.5, () => f.mark('ENEMY_ATTACK', { Enemy: 'Bandit', Target: 'Player' }));
  check((await x.facts()).shot.length === 3, 'all three sides shot');
  await x.foes[0].set('status', 'fled');
  await f.setCfg({ pendingAttack: null, pendingRoll: null });
  const end = await withDice(0, () => D.finishFight(f.sessionId, x.seq));
  check(end.lines.some((l) => /Ulf's bolts are getting low/.test(l)) && safeParse((await u.row()).ammo_dice_json, {}).bolts.die === 8, 'Ulf rolls a 1: his bolts are at a d8');
  check(safeParse((await x.foes[0].row()).ammo_json, {}).bolts === 8, 'the bandit who got away is lower too');
  check((await f.cfg()).pendingUsageDice?.[0]?.die === 10, 'the player is asked for a d10');
  check((await settleOutOfCombatRoll(f.sessionId, '11')).error, 'an 11 is no d10');
  const r = await settleOutOfCombatRoll(f.sessionId, '2');
  check(/getting low/.test(r.line) && !(await f.cfg()).pendingUsageDice, 'a 2: getting low');
  const row = await f.pc();
  check(dieFor(row, 'arrows', 20) === 8 && dieFor(row, 'arrows', 40) === 8, 'a d8 now, and picking up more does not fill the quiver by itself');
  await f.set('ammo_dice_json', JSON.stringify({ arrows: { die: 4, qty: 20 } }));
  await f.setCfg({ pendingUsageDice: [{ characterId: f.characterId, type: 'arrows', die: 4 }] });
  check(/out of arrows/.test((await settleOutOfCombatRoll(f.sessionId, '1')).line), 'past the d4: dry');
  await fight(f, ['Thug']);
  check(/out of arrows/.test((await f.mark('ATTACK', { Attacker: 'Player', Target: 'Thug' })).reason), 'and a dry quiver shoots nothing');
  const y = await fight(await hero(), [{ name: 'Archer', stats: { ...HUMANOID, actions: [{ name: 'Longbow', kind: 'ranged', attackBonus: 3, damage: [{ dice: '1d8' }] }] } }], { first: 'foes' });
  await y.foes[0].set('ammo_json', '{"arrows":0}');
  const s = (await y.foes[0].row()).session_id;
  check(/out of arrows/.test((await resolveEnemyAttack(s, y.seq, 'Archer', { type: 'player', id: 1, name: 'Player', armorClass: 12 }, {})).reason), 'an enemy with none left cannot shoot');
});

await group('Q40: Legendary Resistance', async () => {
  const dragon = { name: 'Old Dragon', type: 'Dragon', cr: '17', abilities: { str: 20, dex: 10, con: 20, int: 16, wis: 10, cha: 18 }, traits: [{ name: 'Legendary Resistance (3/Day)', text: '' }] };
  const f = await hero(); const x = await fight(f, [{ name: 'Old Dragon', stats: dragon, hp: 200 }]);
  const save = (spell) => withFaces([[2, 20]], async () => rollEnemySave(f.sessionId, x.seq, await x.foes[0].row(), 'wis', 15, spell));
  check(!(await save('Frostbite')).success, 'it lets a small thing land');
  const r = await save('Hold Monster');
  check(r.success && r.legendary, 'what would finish it, it shrugs off');
  const tell = await facts.takeAnnouncements(f.sessionId, x.seq);
  check(/fails its save/.test(tell[0]?.say) && /two left/.test(tell[0].say) && !/\d/.test(tell[0].say), 'announced, with two left');
  await save('Banishment'); await save('Polymorph');
  check(!(await save('Hold Monster')).success, 'after three it has none');
  check(safeParse((await x.foes[0].row()).spent_json, {}).legendaryResistance === 3, 'counted on the creature');
});

await group('Q41: summons, familiars, pets, hordes', async () => {
  const { resolvePlayerInitiative } = await svc('combatLoopService');
  const f = await hero({ cls: 'Wizard', scores: { int: 16 }, known_spells: JSON.stringify(['Find Familiar', 'Animate Dead', 'Summon Beast']) });
  const { summonSpirit } = await svc('summonService');
  const x = await fight(f, ['Bandit']);
  const r = await summonSpirit(f.ctx, { spell: 'Summon Beast', caster: 'Player', level: 2, choice: 'land' });
  let order = (await x.turn()).turnOrder;
  check(r.success && order[1].name === 'Bestial Spirit' && order[1].initiative === order[0].initiative, 'a summoned spirit follows its summoner, on the same count');
  const a = await dbGet("SELECT * FROM combat_allies WHERE session_id = ? AND name = 'Bestial Spirit'", [f.sessionId]);
  check(a.armor_class === 13 && a.max_hp === 30 && a.damage_dice === '1d8+6' && a.attack_bonus === 5, 'the 2024 block at level 2');
  const fam = await withFaces([[4, 20]], () => f.mark('SUMMON', { Summoner: 'Player', Creature: 'Owl', Kind: 'familiar' }));
  order = (await x.turn()).turnOrder;
  check(fam.success && order.find((c) => c.name === 'Owl').initiative !== 20, 'a familiar rolls its own');
  check(/cannot attack/.test((await f.mark('ATTACK', { Attacker: 'Owl', Target: 'Bandit' })).reason), 'and cannot attack');
  await f.mark('SUMMON', { Summoner: 'Player', Creature: 'Skeleton', Kind: 'horde', Count: 3 });
  const bones = (await x.turn()).turnOrder.filter((c) => /Skeleton/.test(c.name));
  check(bones.length === 3 && new Set(bones.map((c) => c.initiative)).size === 1, 'three skeletons, one roll');
  await dbRun("UPDATE characters SET concentrating_on = 'Summon Beast' WHERE id = ?", [f.characterId]).catch(() => {});
  await (await svc('concentrationService')).breakConcentration(f.characterId);
  check((await dbGet('SELECT status FROM combat_allies WHERE id = ?', [a.id])).status === 'dismissed', 'the spirit goes when the concentration does');
  const { sortOrder } = await svc('combatLoopService');
  const s = sortOrder([{ name: 'Rat', type: 'enemy', initiative: 12 }, { name: 'Spirit', type: 'ally', after: { kind: 'player', name: 'Tamsin' } }, { name: 'Tamsin', type: 'player', initiative: 14 }]);
  check(s.map((c) => c.name).join() === 'Tamsin,Spirit,Rat', 'a spirit already there when the fight starts falls in behind too');
  check(typeof resolvePlayerInitiative === 'function', 'fixture');
  const g = await hero({ cls: 'Ranger', subclass: 'Beast Master', scores: { wis: 16 } }); const y = await fight(g, [{ name: 'Bandit', hp: 60 }]);
  const pet = await g.mark('SUMMON', { Summoner: 'Player', Creature: 'Beast of the Land', Kind: 'pet', Name: 'Fang' });
  check(pet.success && !(await y.turn()).turnOrder.some((c) => c.name === 'Fang'), 'a pet has no turn of its own');
  const bite = await withDice(0.9, () => g.mark('ATTACK', { Attacker: 'Fang', Target: 'Bandit' }));
  check(bite.success && bite.hit && bite.damage > 0, 'it bites on the ranger\'s turn');
  check(/bonus action/.test((await g.mark('ATTACK', { Attacker: 'Fang', Target: 'Bandit' })).reason), 'for the bonus action, once');
  await y.next();
  check(/only during/.test((await g.mark('ATTACK', { Attacker: 'Fang', Target: 'Bandit' })).reason), 'and on nobody else\'s');
  check((await f.mark('SUMMON', { Summoner: 'Player', Creature: 'Wolf', Kind: 'pet' })).success === false, 'a wizard has no such beast');
});

finish();

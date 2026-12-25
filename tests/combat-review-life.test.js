/**
 * combat-systems-review: the life-and-death house rules (Zach, 2026-12-23).
 * Q44 exhaustion as coin, Q45 healing surge, Q46
 * overheal and its five fences, Q25 the 10% save, Q42 Heroic Inspiration on any die.
 *
 * Run: npm test combat-review-life
 */
import { atTheTable, check, companion, dbAll, dbGet, dbRun, facts, fight, finish, group, hero, safeParse, svc, withDice, D } from './helpers/reviewFight.js';

const { applyHpChange, applyCompanionDamage, rollDeathSave } = await svc('characterHpService');
const { exhaustionLevel, getConditions, addCondition } = await svc('conditionService');
const { applyHealing } = await svc('spellCastService');
const { applyRest } = await svc('restTimeService');
const { parseSpend, spendOnDice } = await svc('diceSpendService');
const { grantHeroicInspiration, hasHeroicInspiration, requestPcRoll, resolveReportedRoll } = await svc('rollRequestService');
const life = await svc('lifeHouseRules');
const tired = async (kind, id) => exhaustionLevel(await getConditions(kind, id));

await group('Q46: overheal, five fences', async () => {
  const f = await hero({ level: 3, hp: 18 }); const c = await companion(f, 'Ulf', { hp: 15, level: 5 });
  const me = { kind: 'player', id: f.characterId, name: 'Tamsin' };
  await applyHealing(me, 9, 'Cure Wounds');
  let row = await f.pc();
  check(row.current_hp === 20 && row.temp_hp === 3, '1+2: 18 of 20 healed for 9: full, and 7 over is capped at level 3');
  await f.set('temp_hp', 0);
  await applyHealing(me, 9, 'Cure Wounds');
  check((await f.pc()).temp_hp === 0, '1: at full health it does nothing');
  await f.set('current_hp', 19); await f.set('temp_hp', 8);
  await applyHealing(me, 9, 'Cure Wounds');
  check((await f.pc()).temp_hp === 8, '4: never stacks, the higher stands');
  await applyHealing({ kind: 'companion', id: c.id, name: 'Ulf' }, 20, 'Cure Wounds');
  check(!(await c.row()).companion_temp_hp, 'the hero\'s alone: a companion keeps none');
  await f.set('current_hp', 19); await f.set('temp_hp', 0);
  await applyHpChange(f.characterId, 6, 'Potion of Healing', { over: true });
  check((await f.pc()).temp_hp === 3, '5: a potion counts');
  await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'short', dice: 0 });
  check((await f.pc()).temp_hp === 0 && (await c.row()).companion_temp_hp === 0, '3: a short rest ends it');
  await f.set('temp_hp', 8); await f.set('overheal_hp', 0);
  await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'short', dice: 0 });
  check((await f.pc()).temp_hp === 8, '3: temporary hit points from elsewhere keep their own time');
  await f.set('current_hp', 19); await f.set('temp_hp', 0);
  await applyHpChange(f.characterId, 10, 'regeneration');
  check((await f.pc()).temp_hp === 0, '5: regeneration does not');
  await c.set('companion_current_hp', 19); await c.set('companion_temp_hp', 0);
  await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'short', actor: 'Ulf', dice: 2 });
  check((await c.row()).companion_temp_hp === 0, '5: nor do Hit Dice spent resting');
});

await group('Q45: healing surge', async () => {
  const f = await hero({ hp: 6 }); const c = await companion(f, 'Ulf', { hp: 5 }); const x = await fight(f, ['Bandit']);
  const r = await f.mark('HEALING_SURGE', { Target: 'Player' });
  check(r.success && r.pending && r.dice === '1d10' && (await f.cfg()).pendingHeal?.least === 1, 'the player rolls their own Hit Die');
  check(Object.values(safeParse((await f.pc()).hit_dice_used, {}))[0] === 1, 'from the same pool resting uses');
  const { resolvePendingHeal } = await svc('combatLoopService');
  await resolvePendingHeal(f.sessionId, 7);
  check((await f.pc()).current_hp === 15, '7 + 2 Constitution');
  check(/action/.test((await f.mark('HEALING_SURGE', { Target: 'Player' })).reason), 'it cost the action: no second one');
  const shot = await f.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit' });
  check(shot.success === false && /surge/.test(shot.reason), 'and no attack after it');
  await x.next();
  const u = await withDice(0, () => f.mark('HEALING_SURGE', { Target: 'Ulf' }));
  check(u.success && (await c.row()).companion_current_hp === 7 && /Ulf/.test(u.line), 'a companion on their own turn: engine-rolled (1 + 1)');
  await x.over();
  check((await f.mark('HEALING_SURGE', { Target: 'Player' })).success === false, 'not outside a fight');
});

await group('Q42: Heroic Inspiration, any die, before anything is made of it', async () => {
  check(JSON.stringify(parseSpend('4, inspiration 15')) === '{"numbers":[4],"how":"inspiration","again":15}', 'read');
  check(parseSpend('14 and 8 inspiration 12')?.numbers.length === 2 && parseSpend('I draw inspiration from the stars') === null && parseSpend('12') === null, 'and nothing else is');
  const f = await hero({ held: true });
  check(await spendOnDice(f.sessionId, f.characterId, '4, inspiration 15') === null, 'no roll waiting: it is just words');
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Athletics', dc: 12 });
  let r = await spendOnDice(f.sessionId, f.characterId, '14, inspiration 3');
  check(r.action === '3' && !(await hasHeroicInspiration('player', f.characterId)).held, 'a check: the new die stands even when worse, and it is spent');
  r = await spendOnDice(f.sessionId, f.characterId, '4, inspiration 15');
  check(r.action === '4' && /hold no/.test(r.line), 'none held: the first die stands');
  await grantHeroicInspiration('player', f.characterId);
  r = await spendOnDice(f.sessionId, f.characterId, '14 and 8, inspiration 11');
  check(r.action === '14 and 11', 'one die of a pair, not both');
  for (const slot of ['pendingAttack', 'pendingDamage', 'pendingHeal', 'pendingDeathSave', 'pendingInitiative', 'pendingHitDice']) {
    await grantHeroicInspiration('player', f.characterId);
    await f.setCfg({ pendingRoll: null, [slot]: { attackerKind: 'player' } });
    check((await spendOnDice(f.sessionId, f.characterId, '2, inspiration 9'))?.action === '9', `${slot}: any die`);
    await f.setCfg({ [slot]: null });
  }
  const c = await companion(f, 'Ulf', { class_resources_json: '{"used":{"heroicInspiration":1}}' });
  await grantHeroicInspiration('player', f.characterId);
  const a = await f.mark('INSPIRATION_AWARD', { Target: 'Player', For: 'a brave stand' });
  check(a.passedTo === 'Ulf' && (await hasHeroicInspiration('companion', c.id)).held, 'a second goes to an ally who has none');
  check((await f.mark('INSPIRATION_AWARD', { Target: 'Player', For: 'spoke up for the stable boy' })).line === null, 'or is lost');
  await c.set('class_resources_json', '{"used":{"heroicInspiration":1}}');
  await f.set('feats', JSON.stringify([{ name: 'Musician' }]));
  await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'short', dice: 0 });
  check((await hasHeroicInspiration('companion', c.id)).held, 'a Musician\'s song after a rest inspires the others');
});

await group('Q44: exhaustion as coin, the settled core', async () => {
  const f = await hero();
  const ask = (dc) => requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'save', name: 'Dexterity', dc });
  await ask(15);
  check((await spendOnDice(f.sessionId, f.characterId, '18, exhaustion 4')).action === '18' && await tired('player', f.characterId) === 0, 'a roll that passes costs nothing');
  let r = await spendOnDice(f.sessionId, f.characterId, '4, exhaustion 16');
  check(r.action === '16' && await tired('player', f.characterId) === 1, 'a failed one is rolled again for a level');
  check((await spendOnDice(f.sessionId, f.characterId, '4, exhaustion')).hold === true, 'only a natural 1 is bought outright');
  r = await spendOnDice(f.sessionId, f.characterId, '1, exhaustion');
  const out = await resolveReportedRoll(f.sessionId, [Number(r.action)]);
  check(out.outcome === 'success' && await tired('player', f.characterId) === 2, 'the 1 becomes a pass');
  await addCondition('player', f.characterId, 'exhaustion_5');
  await ask(15);
  check(/kill you/.test((await spendOnDice(f.sessionId, f.characterId, '4, exhaustion 16')).line), 'never the level that kills');
  const g = await hero(); await fight(g, ['Bandit']);
  await applyHpChange(g.characterId, -20, 'a blow');
  await g.setCfg({ pendingDeathSave: { characterId: g.characterId } });
  r = await spendOnDice(g.sessionId, g.characterId, 'exhaustion');
  const row = await g.pc();
  check(r.stable && row.death_save_successes === 3 && row.current_hp === 0 && !(await g.cfg()).pendingDeathSave && await tired('player', g.characterId) === 1, 'bleeding out stops: stable at 0');
});

await group('Q25: ten percent, for a whole party too', async () => {
  for (const [face, saved] of [[0.099, true], [0.1, false]]) {
    const f = await hero(); const c = await companion(f, 'Ulf'); const x = await fight(f, ['Bandit']);
    await applyHpChange(f.characterId, -20, 'a blow');
    check((await withDice(0, () => D.checkRunningFight(f.sessionId, f.characterId))).ending !== 'saved', 'one of them still stands: no roll yet');
    await applyCompanionDamage(c.id, 20, { sessionId: f.sessionId });
    const r = await withDice(face, () => D.checkRunningFight(f.sessionId, f.characterId));
    const rolls = await dbAll('SELECT * FROM last_chance_rolls WHERE session_id = ?', [f.sessionId]);
    check(rolls.length === 1 && (r.ending === 'saved') === saved, `all down: rolled ${rolls[0]?.roll}, ${saved ? 'saved' : 'not saved'}`);
    if (saved) {
      check((await f.pc()).death_save_successes === 3 && (await c.row()).death_save_successes === 3 && r.detail.cost, 'everybody stable, and it costs something');
    } else check((await withDice(0, () => D.checkRunningFight(f.sessionId, f.characterId))).ending !== 'saved', 'rolled once a fight');
    void x;
  }
});

await group('at the table', async () => {
  const { play, llm } = await atTheTable();
  const f = await hero({ held: true }); await fight(f, [{ name: 'Bandit', ac: 15 }]);
  llm.reply('You raise your blade. [ATTACK: Attacker="Player" Target="Bandit"]');
  const ask = await play(f, 'I attack the bandit');
  check(/word inspiration/.test((ask.rollPrompts || []).join(' ')), 'the ask says inspiration can be spent');
  const r = await play(f, '3, inspiration 18');
  check(/Inspiration is spent: the 3 becomes 18/.test(r.narrative) && /damage/i.test((r.rollPrompts || []).join(' ')), 'the new die is the one that hits');
  const g = await hero({ hp: 0 }); await fight(g, ['Bandit']);
  await g.setCfg({ pendingDeathSave: { characterId: g.characterId } });
  const e = await play(g, 'exhaustion');
  check(/force the bleeding to stop/.test(e.narrative) && (await g.pc()).death_save_successes === 3, 'and exhaustion stops the bleeding');
  check(!/⚙/.test(e.narrative + r.narrative), 'no gear lines');
  await dbGet('SELECT 1'); await dbRun('SELECT 1').catch(() => {}); void life;
});

finish();

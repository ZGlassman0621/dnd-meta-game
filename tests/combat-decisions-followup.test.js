/**
 * combat-decisions-followup: Zach's thirteen decisions on the combat review
 * (2026-12-24). One group per brief item, named for the ruling.
 *
 * Run: npm test combat-decisions-followup
 */
import { check, atTheTable, companion, dbRun, fight, finish, group, hero, safeParse, svc, withDice, withFaces, D } from './helpers/reviewFight.js';
import { mountClient } from './helpers/clientHarness.js';

await svc('combatMarkerService');
const { applyHpChange, applyCompanionDamage } = await svc('characterHpService');
const { exhaustionLevel, getConditions, addCondition, banePenalty, conditionDefenseEffects } = await svc('conditionService');
await svc('restTimeService');
const { spendSpellSlot } = await svc('spellCastService');
const { dieFor, refillQuivers, rollAfterFight } = await svc('usageDieService');
const { spendAmmo, magicAmmoBonus } = await svc('partyAttackService');
const life = await svc('lifeHouseRules');
const M = await svc('meetingService');
const B = await svc('battlefieldService');
const I = await svc('improvisationService');
const LC = await svc('lastChanceService');
const morale = await svc('moraleService');
const reactions = await svc('reactionOfferService');
const { speedFor } = await svc('movementService');
const { lookupSpell } = await import('../server/data/spellCatalog.js');

const tired = async (kind, id) => exhaustionLevel(await getConditions(kind, id));

await group('ammunition: magic ammo is counted one by one and adds its bonus; a dry quiver refuses', async () => {
  const f = await hero({ items: [{ name: 'Arrows', quantity: 20 }, { name: '+1 Arrows', quantity: 2 }] });
  check(magicAmmoBonus('+1 Arrows', 'arrows') === 1 && magicAmmoBonus('Arrows', 'arrows') === 0, 'the bonus is read from the name');
  const bow = () => ({ label: 'Longbow', properties: ['ammunition'], attackBonus: 5, damageModifier: 2 });
  const count = async (name) => safeParse((await f.pc()).inventory, []).find((i) => i.name === name)?.quantity ?? 0;
  const shot = bow();
  check((await spendAmmo('player', f.characterId, shot, '+1 Arrows')).ok && shot.attackBonus === 6 && shot.damageModifier === 3, 'to hit and damage both get the +1');
  check(await count('+1 Arrows') === 1 && await count('Arrows') === 20, 'that one arrow is gone, the plain ones are not counted');
  await spendAmmo('player', f.characterId, bow(), '+1 Arrows');
  check(!(await spendAmmo('player', f.characterId, bow(), '+1 Arrows')).ok, 'none left: refused');
});

await group('ammunition: a quiver restocks only at a short rest, thrown weapons have no die, no shot means no die', async () => {
  const f = await hero({ items: [{ name: 'Arrows', quantity: 20 }], ammo_dice_json: JSON.stringify({ arrows: { die: 4, qty: 10 } }) });
  check(dieFor(await f.pc(), 'arrows', 20) === 4, 'picking arrows up does not refill the quiver');
  await refillQuivers('player', f.characterId);
  check(dieFor(await f.pc(), 'arrows', 20) > 4, 'the rest does');
  const thrown = await spendAmmo('player', f.characterId, { label: 'Handaxe', properties: ['thrown'], attackBonus: 5 });
  check(thrown.ok && !thrown.ammo, 'a thrown weapon is not ammunition');
  const x = await fight(f, ['Bandit']);
  check((await rollAfterFight(f.sessionId, x.seq, f.characterId)).length === 0 && !(await f.cfg()).pendingUsageDice, 'nobody shot: no die');
});

await group('exhaustion: companions spend it, never to the sixth level; casting beyond slots costs two', async () => {
  const f = await hero(); const c = await companion(f, 'Ulf', { cls: 'Cleric' });
  await life.resolveToPush(f.sessionId, c.id, 'pass');
  check(await life.companionPush(c.id, { takenDie: 1, failed: true }) === 'pass' && await tired('companion', c.id) === 1, 'a natural 1 becomes a pass for a level');
  await life.resolveToPush(f.sessionId, c.id, 'reroll');
  check(await life.companionPush(c.id, { takenDie: 7, failed: true }) === null && await tired('companion', c.id) === 1, 'once between long rests: the second is refused');
  check((await f.mark('SPEND_EXHAUSTION', { Who: 'Ulf', For: 'reroll' })).success === false, 'and the DM is told so');
  const { applyRest } = await svc('restTimeService');
  await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'short' });
  check(!await life.companionCanSpend(c.id), 'a short rest does not give it back');
  await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' });
  check(await life.companionCanSpend(c.id), 'a long rest does');
  await life.resolveToPush(f.sessionId, c.id, 'reroll');
  check(await life.companionPush(c.id, { takenDie: 7, failed: true }) === 'reroll', 'a reroll for a level');
  await dbRun('UPDATE companions SET exhaustion_spent = 0 WHERE id = ?', [c.id]);
  await addCondition('companion', c.id, 'exhaustion_5');
  await life.resolveToPush(f.sessionId, c.id, 'reroll');
  check(await life.companionPush(c.id, { takenDie: 3, failed: true }) === null && await tired('companion', c.id) === 5, 'never to the sixth');
  const d = await companion(f, 'Brenna', { cls: 'Cleric' });
  await d.set('companion_spell_slots_used', JSON.stringify({ 1: 4 }));
  check(!(await spendSpellSlot(f.characterId, 'Brenna', false, d.id, 1)).ok, 'no slot left');
  const past = await spendSpellSlot(f.characterId, 'Brenna', false, d.id, 1, { exhaustion: true });
  check(past.ok && past.beyond === 2 && await tired('companion', d.id) === 2, 'cast anyway: two levels');
  check(!(await spendSpellSlot(f.characterId, 'Brenna', false, d.id, 5, { exhaustion: true })).ok, 'a spell level she has no slots for stays out of reach');
});

await group('exhaustion: none for dropping to 0; a short rest with two Hit Dice clears a level; failing forward answers a failed roll only', async () => {
  const f = await hero({ hp: 10 }); const c = await companion(f, 'Ulf'); await fight(f, ['Bandit']);
  await applyHpChange(f.characterId, -25, 'a blow'); await applyCompanionDamage(c.id, 30, { sessionId: f.sessionId });
  await applyHpChange(f.characterId, 5, 'healing: Cure Wounds');
  check(await tired('player', f.characterId) === 0 && await tired('companion', c.id) === 0, 'down and up again: no exhaustion for anybody');
  await addCondition('player', f.characterId, 'exhaustion_2');
  check(await life.easeByHitDice('player', f.characterId, 1) === null, 'one die is not enough');
  check(await life.easeByHitDice('player', f.characterId, 2) === 1 && await tired('player', f.characterId) === 1, 'two clear one level');
  const g = await hero();
  check((await g.mark('FAIL_FORWARD', { Who: 'Tamsin' })).success === false, 'nothing has failed: refused');
  await dbRun("INSERT INTO roll_log (session_id, character_id, actor_type, actor_name, check_kind, check_name, taken_die, modifier, total, outcome) VALUES (?, ?, 'pc', 'Tamsin', 'skill', 'Athletics', 4, 3, 7, 'failure')", [g.sessionId, g.characterId]);
  const turned = await g.mark('FAIL_FORWARD', { Who: 'Tamsin' });
  check(turned.success && await tired('player', g.characterId) === 1, 'the failed attempt comes off, for a level');
  check((await g.mark('FAIL_FORWARD', { Who: 'Tamsin' })).success === false, 'once');
});

await group('rescue: only somebody who could reach the place; the same cost alone or in company; no exhaustion', async () => {
  const f = await hero({ items: [{ name: 'Dagger', quantity: 1 }, { name: 'Rations', quantity: 3 }], gold_gp: 30 });
  check((await LC.plausibleSavior(f.characterId))?.kind === 'stranger', 'with nobody on record, a stranger where one could be');
  const got = await withDice(0.01, () => LC.rollLastChance(f.characterId, f.sessionId));
  const row = await f.pc();
  check(got.cost === 'debt' && /day passes/.test(got.price) && /Left behind/.test(got.price), 'a debt, a day, and the gear left behind');
  check(safeParse(row.inventory, []).map((i) => i.name).join() === 'Rations' && !safeParse(row.equipment, {}).mainHand && Number(row.gold_gp) === 0 && await tired('player', f.characterId) === 0, 'weapons and purse stay where you fell, and nobody wakes tired');
});

await group('counterspell: a spell the character knows gives the Arcana check two dice', async () => {
  const offer = { kind: 'counterspell', spell: 'Fireball' };
  const two = reactions.parseOfferAnswer('7 and 16', offer);
  check(two.d20 === 7 && two.second === 16, 'both numbers are taken');
  check(/two d20|both/i.test(reactions.offerPrompt({ kind: 'counterspell', level: 3, enemyName: 'Mage', spell: 'Fireball' })), 'and the ask says so');
});

await group('reaction: the result holds until feelings change, and those who act on what they are are not rolled', async () => {
  const f = await hero();
  const gate = (more) => M.gateFightStart({ sessionId: f.sessionId, characterId: f.characterId, enemies: 'Bandit', action: 'I walk in', ...more });
  const first = await withFaces([[5, 6], [5, 6]], () => M.rollReaction(f.sessionId, f.characterId, 'Bandits'));
  await dbRun('UPDATE reaction_rolls SET hour = hour - 48 WHERE character_id = ?', [f.characterId]);
  const next = await M.rollReaction(f.sessionId, f.characterId, 'bandits');
  check(next.already && next.attitude === first.attitude, 'met the next day: the same feeling, no new roll');
  await f.mark('ATTITUDE_CHANGE', { Who: 'bandits', Now: 'hostile', Why: 'insulted' });
  check((await M.rollReaction(f.sessionId, f.characterId, 'bandits')).attitude === 'hostile', 'until something changes it');
  check((await gate({ noRoll: 'charmed' })).ok && /exempt/.test((await gate({ noRoll: 'charmed' })).why), 'the charmed are not rolled for');
  check((await M.gateFightStart({ sessionId: f.sessionId, characterId: f.characterId, enemies: 'Cultist', action: 'I walk in' })).why === 'cultist', 'nor cultists');
  const g = await hero();
  const boar = await withFaces([[5, 6], [5, 6]], () => M.gateFightStart({ sessionId: g.sessionId, characterId: g.characterId, enemies: 'Boar', action: 'I walk in', defending: 'young' }));
  check(boar.hold, 'an animal guarding its young is rolled for');
});

await group('chases: a whole party gets away on the best of three group checks', async () => {
  const f = await hero(); await companion(f, 'Ulf'); await fight(f, ['Bandit'], { want: 'kill' });
  await withDice(0.01, () => D.handleIntent(f.sessionId, f.characterId, 'run'));
  const flight = (await f.cfg()).pendingIntent;
  check(flight?.kind === 'group_flight', 'the party flees together');
  const leg = async () => withDice(0.95, async () => D.settleIntentRoll(f.sessionId, f.characterId, (await f.cfg()).pendingIntent.key, { outcome: 'success', total: 25 }));
  const one = await leg();
  check(one.keepsTurn && !one.ending, 'one leg does not settle it');
  check((await leg()).ending === 'escaped', 'two of the three, and they all get away');
});

await group('improvised: the damage tiers, a flat 13 or the one who set it moving, oil burns hotter, and a ruling is the world\'s', async () => {
  // Rulings are the world's: one left by a run that libSQL's native crash cut short would count here.
  await dbRun('DELETE FROM world_rulings');
  const f = await hero(); const x = await fight(f, ['Bandit 1'], { hp: 40 });
  check(await I.hazardDc({ kind: 'player', id: f.characterId }, null) === 13, 'the standard 13');
  check(await I.hazardDc({ kind: 'player', id: f.characterId }, 'str') === 13 && await I.hazardDc({ kind: 'player', id: f.characterId }, 'dex') === 12, '8 + proficiency + the ability');
  const kicked = await withDice(0.05, () => f.mark('IMPROVISE', { Actor: 'Player', What: 'kick the brazier into the oil', Shape: 'hazard', Target: 'Bandit 1', Damage: 'fire', Severity: 'minor', Oiled: 'Bandit 1' }));
  check(kicked.success && (await x.foes[0].row()).current_hp === 40 && /Roll 1d10/.test((await f.cfg()).pendingReactionDice?.[0]?.prompt || ''), 'it comes off, and the player is asked for the damage');
  const { settleReactionDie } = await import('../server/services/playerReactionDiceService.js');
  await withDice(0.05, () => settleReactionDie(f.sessionId, 1));
  const after = (await x.foes[0].row()).current_hp;
  check(after === 40 - (1 + 5), `the player's 1 on a failed save, and 5 more on the oil (took ${40 - after})`);
  const other = await hero();
  const before = await I.precedentFor(other.sessionId, 'kick another brazier into oil');
  check(!!before && safeParse(before.effect_json, {}).severity === 'minor', 'another hero finds it already ruled on');
  const mid = await f.mark('RULING_ADJUST', { What: 'kick the brazier into the oil', Why: 'too strong', Severity: 'small' });
  check(mid.success === false, 'never changed in the middle of a fight');
  await x.over();
  const later = await f.mark('RULING_ADJUST', { What: 'kick the brazier into the oil', Why: 'too strong', Severity: 'small' });
  check(later.success && /next session/.test(later.line), 'changed openly, from the next session');
});

await group('overheal is the player character\'s alone', async () => {
  const f = await hero(); const c = await companion(f, 'Ulf', { hp: 15 });
  const got = await life.healCompanion(c.id, 30);
  check(got.applied === 5 && !(await c.row()).companion_temp_hp, 'a companion keeps nothing over full');
  check(await life.keepOverheal('player', f.characterId, { hpBefore: 18, hpMax: 20, healed: 9 }) === 3, 'the hero does, up to their level');
});

await group('knockout: whoever is knocked out wakes when healed, or by the recovery die', async () => {
  const f = await hero({ hp: 0, maxHp: 20 }); await fight(f, ['Bandit'], { want: 'capture' });
  await dbRun('UPDATE characters SET is_unconscious = 1, death_save_successes = 3 WHERE id = ?', [f.characterId]);
  const { startStableRecovery } = await svc('healersKitService');
  const asked = await startStableRecovery({ kind: 'player', id: f.characterId, sessionId: f.sessionId });
  check(asked.pendingPlayerDie && (await f.cfg()).pendingRecoveryDie, 'the 1d4 hours are the player\'s die');
  await applyHpChange(f.characterId, 4, 'healing: Cure Wounds');
  check(!(await f.pc()).is_unconscious && (await f.pc()).current_hp === 4, 'healing wakes them at once');
});

await group('cover: half +2, three-quarters +5, no stacking; a creature in the way is half cover', async () => {
  check(B.coverBonus('half') === 2 && B.coverBonus('three-quarters') === 5 && B.coverBonus(null) === 0, 'the two tiers');
  const f = await hero(); const x = await fight(f, ['Bandit']);
  check(await B.throughCreature(f.sessionId, x.seq, 'three-quarters', x.me.key, x.foes[0].key) === 'three-quarters', 'the better cover stands alone');
  check(await B.throughCreature(f.sessionId, x.seq, null, x.me.key, x.foes[0].key) === 'half', 'somebody in the way');
});

await group('morale: a companion who could cast Revivify can still break', async () => {
  const f = await hero(); const c = await companion(f, 'Lyra', { cls: 'Cleric', level: 5 });
  const x = await fight(f, ['Bandit']);
  await dbRun("UPDATE characters SET current_hp = 0, is_unconscious = 1 WHERE id = ?", [f.characterId]);
  const r = await withDice(0, () => morale.checkPartyMorale(f.sessionId, x.seq, f.characterId));
  check(r?.checks?.some((b) => b.name === c.name && b.outcome === 'fled'), 'no exemption: she rolls, and can run');
});

await group('potions: the dice are waited for; a companion\'s are rolled', async () => {
  const f = await hero({ hp: 5, items: [{ name: 'Potion of Healing', quantity: 1 }] }); const c = await companion(f, 'Ulf', { hp: 5 });
  const r = await f.mark('POTION', { Target: 'Player', Potion: 'Potion of Healing' });
  check(/2d4/.test(r.fact) && /Potion of Healing/.test(JSON.stringify(await f.cfg())) && (await f.pc()).current_hp === 5, 'asked, and nothing healed until the number is in');
  check(safeParse((await f.pc()).inventory, []).length === 0, 'the bottle is used');
  const u = await withDice(0.5, () => f.mark('POTION', { Target: 'Ulf', Potion: 'Potion of Healing' }));
  check(u.success && (await c.row()).companion_current_hp > 5, 'a companion is healed at once');
});

await group('spells on a failed save: Slow, Faerie Fire, Bane, Command and Web each leave their mark', async () => {
  for (const [spell, condition] of [['slow', 'slowed'], ['faerie fire', 'outlined'], ['bane', 'baned'], ['command', 'commanded'], ['web', 'restrained']]) {
    check(lookupSpell(spell)?.appliesCondition === condition, `${spell}: ${condition}`);
  }
  const f = await hero(); const x = await fight(f, ['Bandit']);
  const id = x.foes[0].id;
  check(conditionDefenseEffects(['outlined']).attackerAdvantage, 'attacks on the outlined have advantage');
  check(await withDice(0.5, () => banePenalty(['baned'])) === -3 && banePenalty([]) === 0, 'Bane takes a d4');
  const { applySpellCondition } = await svc('enemySpellService');
  const turns = await svc('turnLedgerService');
  for (const bonusFirst of [true, false]) {
    const g = await hero(); const y = await fight(g, ['Bandit']);
    await applySpellCondition(g.sessionId, y.seq, { kind: 'player', id: g.characterId, name: 'Tamsin' }, 'Slow', { kind: 'enemy', name: 'Bandit' }, { condition: 'slowed', saveAbility: 'wis', saveDc: 13 });
    if (bonusFirst) {
      await turns.spendBonus(g.sessionId, y.seq, y.me.key, 'Second Wind');
      check(!(await turns.takeAction(g.sessionId, y.seq, y.me.key, 'a shove')).allowed, 'slowed: a bonus action, then no action');
      check(!(await turns.checkSpellEconomy(g.sessionId, y.seq, y.me.key, { castTime: '1 action' })).allowed, 'and no spell either');
    } else {
      await turns.takeAction(g.sessionId, y.seq, y.me.key, 'a shove');
      check(!(await turns.checkBonus(g.sessionId, y.seq, y.me.key)).allowed, 'an action, then no bonus action');
    }
  }
  const { conditionRollEffects, slowAcPenalty } = await svc('conditionService');
  check(conditionRollEffects(['slowed'], 'save', 'dexterity').penalty === -2 && conditionRollEffects(['slowed'], 'save', 'wisdom').penalty === 0, 'Slow takes 2 off a Dexterity save and no other');
  check(await slowAcPenalty('enemy', id) === 0, 'armour class is whole before the slowing');
  const full = await speedFor(f.sessionId, 'enemy', id);
  await addCondition('enemy', id, 'slowed');
  check(await speedFor(f.sessionId, 'enemy', id) === Math.floor(full / 2), 'Slow halves speed');
  check(await slowAcPenalty('enemy', id) === -2, 'and takes 2 off armour class');
  const hitAc = async (slow) => {
    const s = await hero(); await fight(s, ['Bandit'], { first: 'enemy' });
    if (slow) await addCondition('player', s.characterId, 'slowed');
    return (await s.mark('ENEMY_ATTACK', { Enemy: 'Bandit', Target: 'Tamsin' }))?.targetAc;
  };
  const before = await hitAc(false);
  const slowed = await hitAc(true);
  check(Number.isInteger(before) && slowed === before - 2, `an attack on a slowed hero is judged 2 lower (${before} then ${slowed})`);
});

await group('a hit on somebody unconscious or paralyzed from within 5 feet is a critical hit', async () => {
  const f = await hero(); const x = await fight(f, ['Bandit']);
  const blow = (conds, more) => B.helplessBlow(f.sessionId, x.seq, x.me.key, x.foes[0].key, conds, more);
  check(await blow(['paralyzed']) && await blow(['unconscious']) && await blow([], { downed: true }), 'up close it is');
  check(!(await blow(['prone'])) && !(await blow(['paralyzed'], { ranged: true })), 'not for the merely prone, nor from a bow');
});

await group('the sheet does not name what nobody has identified', async () => {
  const character = { id: 1, name: 'Tamsin', class: 'Fighter', level: 3, ability_scores: '{}', current_hp: 20, max_hp: 20, armor_class: 12,
    inventory: JSON.stringify([{ name: 'Ring of Protection', quantity: 1, identified: false }, { name: 'Sword of Sharpness', quantity: 1, identified: false, equipped: true }, { name: 'Rope', quantity: 1 }]) };
  const page = await mountClient('components/CharacterSheet.jsx', { character, onBack() {} }, async () => ({ status: 404, body: {} }));
  await page.click('Inventory');
  check(await page.sees('Rope') && await page.sees('Something unidentified'), 'the known by name, the unknown not');
  check(!/Ring of Protection|Sword of Sharpness/.test(page.text()), 'neither carried nor worn');
  page.close();
});

await group('spending is heard before the blow it is for, and an improvised kick is not also an attack', async () => {
  const f = await hero(); await companion(f, 'Ulf'); await fight(f, ['Bandit']);
  const out = await f.say('[ATTACK: Attacker="Ulf" Target="Bandit"] [SPEND_EXHAUSTION: Who="Ulf" For="reroll"]');
  const order = out.handlerResults.map((h) => h.schemaKey);
  check(order.indexOf('SPEND_EXHAUSTION') < order.indexOf('ATTACK'), 'the choice is made before the die');
  const t = await atTheTable();
  const g = await hero({ hp: 30, maxHp: 30 }); await fight(g, ['Rusk', 'Dob'], { hp: 30 });
  t.llm.reply('You boot the brazier. [IMPROVISE: Actor="Player" What="boot the coal stove at the pair" Shape="hazard" Target="Dob,Rusk" Damage="fire" Severity="minor"]');
  const r = await t.play(g, 'I kick the stove over onto them.');
  check(!/Nothing is spent/.test(r.narrative), 'the word "kick" opens no second action');
});

// A ruling is the world's: take these back so the suites sharing this database start clean.
await dbRun('DELETE FROM world_rulings');
finish();

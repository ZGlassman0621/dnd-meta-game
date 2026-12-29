/**
 * Every die of the player's is the player's (docs/pm/gameplay-fixes/BRIEF.md, item 2): the places
 * where the engine still rolled one, or took one from the DM, and now asks. Only the hidden
 * Perception bank is exempt. Played over the real route where a die is asked for and sent.
 *
 * Run: npm test player-dice-closed
 */
import { atTheTable, check, companion, D, dbGet, dbRun, fight, finish, group, hero, svc, withDice } from './helpers/reviewFight.js';

const C = await svc('conditionService');
const RR = await svc('rollRequestService');
const P = await svc('playerReactionDiceService');
const PA = await svc('partyAttackService');
const asks = async (f) => ((await f.cfg()).pendingReactionDice || []).map((a) => a.prompt).join(' | ');
/** Any engine die thrown while this runs is an error: these are the player's. */
const noEngineDice = async (fn) => { const real = Math.random; const seen = []; Math.random = () => { seen.push(new Error().stack); return real(); }; try { return { r: await fn(), dice: seen.filter((s) => /rng\.js|rollD20|rollDie/.test(s)).length }; } finally { Math.random = real; } };

await group('1. Bane takes the player\'s own d4 off a save, an attack and a concentration save', async () => {
  const f = await hero();
  await C.addCondition('player', f.characterId, 'baned');
  const { dice } = await noEngineDice(() => RR.requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'save', name: 'Wisdom', dc: 12 }));
  check(dice === 0 && /Roll 1d4 for Bane.*comes off your Wisdom saving throw/.test(await asks(f)), `the d4 is asked for, not rolled (${await asks(f)})`);
  const { llm, play } = await atTheTable();
  const before = llm.calls.length;
  const r = await play(f, '3');
  check((await f.cfg()).pendingRoll?.bendLuck === -3 && /d20/.test(JSON.stringify(r.rollPrompts)) && llm.calls.filter((x) => !x.body.format).length === before, 'it joins that save, the d20 is asked for next, and the DM is not called for it');
  const bad = await hero(); await C.addCondition('player', bad.characterId, 'baned');
  await RR.requestPcRoll({ sessionId: bad.sessionId, characterId: bad.characterId, kind: 'save', name: 'Wisdom', dc: 12 });
  await play(bad, '9');
  check((await asks(bad)).includes('1d4') && !(await bad.cfg()).pendingRoll?.bendLuck, 'a 9 is not on a d4: still asked for');

  const g = await hero(); const x = await fight(g, ['Bandit']);
  await C.addCondition('player', g.characterId, 'baned');
  const a = await noEngineDice(async () => PA.createPcPendingAttack(g.sessionId, g.characterId, await g.pc(), await x.foes[0].row(), {}));
  check(a.dice === 0 && /Roll 1d4 for Bane.*attack on Bandit/.test(await asks(g)), 'the attack: asked for');
  const bonus = Number((await g.cfg()).pendingAttack.attackBonus);
  await P.settleReactionDie(g.sessionId, 2);
  check((await g.cfg()).pendingAttack.attackBonus === bonus - 2, `and comes off its bonus (${bonus} to ${(await g.cfg()).pendingAttack.attackBonus})`);
});

await group('2. Bardic Inspiration is a die the player rolls', async () => {
  const f = await hero();
  const hold = () => dbRun("UPDATE characters SET class_resources_json = json_set(COALESCE(class_resources_json, '{}'), '$.bardicHeld', json('{\"die\":\"d6\",\"from\":\"Lute\"}')) WHERE id = ?", [f.characterId]);
  await hold();
  const { vitalsBlock } = await svc('liveStateService');
  check(/holds a Bardic Inspiration die \(d6, from Lute\)/.test(await vitalsBlock(f.characterId)), 'the DM is told they hold it');
  const none = await f.mark('INSPIRATION', { Target: 'Player', Spend: 'true' });
  check(none.success === false && JSON.parse((await f.pc()).class_resources_json).bardicHeld, 'with no roll to add it to, the die is kept');
  await RR.requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'Athletics', dc: 15 });
  const { r, dice } = await noEngineDice(() => f.mark('INSPIRATION', { Target: 'Player', Spend: 'true' }));
  check(r?.success && r.pending && dice === 0 && /Roll 1d6 for Bardic Inspiration/.test(await asks(f)), `asked for beside the waiting check (${await asks(f)}${r?.success ? '' : r?.reason})`);
  await P.settleReactionDie(f.sessionId, 5);
  check((await f.cfg()).pendingRoll.bendLuck === 5, 'and added to it');
});

await group('3. The engine\'s dice for others refuse the player\'s name, nickname included', async () => {
  const f = await hero({ nickname: 'Tam' });
  for (const name of ['Tamsin', 'Tam', 'Player']) {
    const threw = await RR.rollForNpc({ sessionId: f.sessionId, characterId: f.characterId, actorName: name, kind: 'skill', name: 'Stealth', dc: 10 }).then(() => false, () => true);
    check(threw, `no d20 is thrown for "${name}"`);
  }
  const { r, dice } = await noEngineDice(() => f.mark('ROLL_REQUEST', { Actor: 'Tam', Skill: 'Stealth', DC: 12 }));
  check(dice === 0 && !!(await f.cfg()).pendingRoll, `a check asked of them by nickname waits for their die (${r?.type})`);
  await companion(f, 'Ulf');
  const ulf = await RR.rollForNpc({ sessionId: f.sessionId, characterId: f.characterId, actorName: 'Ulf', kind: 'skill', name: 'Stealth', dc: 10 });
  check(Number.isInteger(ulf.takenDie), 'a companion is still rolled for');
});

await group('4. A reaction written for the player by any of their names is theirs to choose', async () => {
  const RO = await svc('reactionOfferService');
  for (const name of ['Player', 'Tam', 'Tamsin']) {
    const f = await hero({ nickname: 'Tam' }); const x = await fight(f, ['Bandit'], { first: 'enemy' });
    const ex = await RO.extractPlayerReactions(f.sessionId, x.seq, f.characterId, `He turns his back. [OPPORTUNITY_ATTACK: Attacker="${name}" Target="Bandit"]`);
    check(!/OPPORTUNITY_ATTACK/.test(ex.text), `taken out of the reply and asked about: ${name}`);
  }
});

await group('5. The damage of an improvised blow is the player\'s to roll', async () => {
  const f = await hero(); const x = await fight(f, ['Bandit'], { hp: 30 });
  await f.mark('IMPROVISE', { Actor: 'Tamsin', What: 'swing the chandelier into him', Check: 'Athletics', Difficulty: 'medium', Target: 'Bandit', Damage: 'bludgeoning', Severity: 'minor' });
  const key = (await f.cfg()).pendingIntent.key;
  const { dice } = await noEngineDice(() => D.settleIntentRoll(f.sessionId, f.characterId, key, { outcome: 'success', total: 17 }));
  check(dice === 0 && (await x.foes[0].row()).current_hp === 30 && /Roll 1d10 for the damage to Bandit/.test(await asks(f)), 'asked for, and nothing hurt yet');
  await P.settleReactionDie(f.sessionId, 7);
  check((await x.foes[0].row()).current_hp === 23, 'the total they send is what lands');
});

await group('6. A number the DM made up is not the player\'s', async () => {
  const { playerSaid } = await import('../server/utils/playerSaid.js');
  const f = await hero();
  await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'user', content: 'I rolled 17' }, { role: 'assistant', content: 'You slip by on a 12.' }, { role: 'user', content: '[SYSTEM NOTE] 19' }]), f.sessionId]);
  const at = (playerAction) => ({ sessionId: f.sessionId, playerAction });
  check(await playerSaid(at('18 on the die'), [18]) && await playerSaid(at('and 4'), [17, 4]), 'what they typed now or just before counts');
  check(!(await playerSaid(at('I hide'), [12])) && !(await playerSaid(at('I hide'), [19])), 'what the DM or the engine wrote does not');
});

await group('7. A level\'s hit die, and a night\'s cards, are never rolled behind the player\'s back', async () => {
  const express = (await import('express')).default;
  const app = express(); app.use(express.json());
  app.use('/api/character', (await import('../server/routes/character.js')).default);
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const f = await hero({ level: 3, experience: 2700 });
  await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE id = ?", [f.sessionId]); // levels are taken between sessions
  const { r, dice } = await noEngineDice(async () => { const x = await fetch(`http://127.0.0.1:${server.address().port}/api/character/level-up/${f.characterId}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}) }); return { status: x.status, body: await x.text() }; });
  check(r.status === 400 && dice === 0 && Number((await f.pc()).level) === 3, `"roll" with no number is refused (${r.status}: ${r.body.slice(0, 120)})`);
  server.close();
});

await group('8. What was the engine\'s stays the engine\'s', async () => {
  const f = await hero(); const c = await companion(f, 'Ulf');
  await C.addCondition('companion', c.id, 'baned');
  const r = await withDice(0.5, () => RR.rollForNpc({ sessionId: f.sessionId, characterId: f.characterId, actorName: 'Ulf', kind: 'save', name: 'Wisdom', dc: 10 }));
  check(Number.isInteger(r.total) && !(await asks(f)), 'a companion under Bane is rolled for, and the player is asked nothing');
  check((await dbGet('SELECT COUNT(*) AS n FROM characters')).n > 0, 'on a throwaway database');
});

finish();

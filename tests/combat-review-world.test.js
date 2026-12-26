// combat-systems-review: how a fight starts, who joins it, who is remembered, running, giving up,
// improvising, and resting (Q13, Q18, Q19, Q22, Q23, Q24, Q26, Q31, Q32, Q49, A7).
import { atTheTable, BEAST, check, companion, dbAll, dbGet, dbRun, fight, facts, finish, group, hero, HUMANOID, safeParse, svc, withDice, withFaces, D } from './helpers/reviewFight.js';

await svc('combatMarkerService');
const M = await svc('meetingService');
const B = await svc('battlefieldService');
const C = await svc('chaseService');
const I = await svc('improvisationService');
const R = await svc('restJudgmentService');
const { readZones } = await svc('movementService');
await svc('enemyRecordService'); await svc('captureService'); await svc('restTimeService'); await svc('spellCastService');
const { intentInWords } = await svc('playerTurnService');
const ZOMBIE = { name: 'Zombie', type: 'Undead', abilities: { str: 13, dex: 6, con: 16, int: 3, wis: 6, cha: 5 } };
const enemies = (f) => dbAll('SELECT * FROM combat_enemies WHERE session_id = ? ORDER BY id', [f.sessionId]);

await group('Q13, Q49: landmarks with their cover, and how far off', async () => {
  const marks = B.parseLandmarks('overturned oak tables (half cover), stone pillar (three-quarters), icy stairs (slippery), the vault door (full cover), a fifth thing');
  check(marks['overturned oak tables'].cover === 'half' && marks['stone pillar'].cover === 'three-quarters' && marks['the vault door'].cover === 'full', 'each landmark keeps the cover it was named with');
  check(marks['icy stairs'].note === 'slippery' && !marks['icy stairs'].cover, 'a hazard is a note, not cover');
  check(Object.keys(marks).length === 4, 'at most four are kept');
  const f = await hero();
  await f.say('[COMBAT_START: Enemies="Bandit, Bandit, Scout" Leader="Scout" Far="Scout" Near="Bandit 2" Landmarks="oak tables (half cover)" Narrow="true"]');
  const seq = 1;
  const fx = await facts.readFacts(f.sessionId, seq);
  const rows = await enemies(f);
  check(fx.leader === rows.find((r) => r.name === 'Scout').id && fx.narrow === true, 'who leads and that there is no room are on record');
  const { ledgerKeyForPlayer } = await svc('turnLedgerService');
  const pic = await facts.pictureFor(f.sessionId, seq, rows[0] && `combat:${f.sessionId}:${seq}:${rows[0].id}`);
  check(pic.others.find((c) => c.name === 'Scout').band === 'far' && pic.others.find((c) => c.name === 'Bandit 2').band === 'near', 'far and near are what the table hears');
  check(pic.landmarks['oak tables'].cover === 'half', 'the landmark is in the picture');
  const key = await ledgerKeyForPlayer(f.characterId);
  const block = await facts.fightFactsBlock(f.sessionId, seq, rows[0] && `combat:${f.sessionId}:${seq}:${rows[0].id}`);
  check(/oak tables \(half cover\)/.test(block) && /their leader/.test(block) && !/\b(?:25|60) ?(?:ft|feet)\b/.test(block), 'the DM is given the cover by name and no feet');
  void key;
});

await group('Q13: the steps to somebody near are taken, not asked about', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 50 });
  await B.layOut(f.sessionId, g.seq, { Near: 'Bandit 2' });
  const r = await f.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit 2' });
  const zones = await readZones(f.sessionId, g.seq);
  check(r.success === false && /turning your back on Bandit 1/.test(r.reason), 'with somebody at hand who would strike, it is theirs to choose');
  await f.mark('DISENGAGE', { Target: 'Player' });
  void zones;
  const f2 = await hero();
  const g2 = await fight(f2, ['Bandit 1'], { hp: 50 });
  await B.layOut(f2.sessionId, g2.seq, { Near: 'Bandit 1' });
  const ok = await f2.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit 1' });
  check(ok.success !== false, 'alone with them, the player walks up and strikes');
  const f3 = await hero();
  const g3 = await fight(f3, ['Bandit 1'], { hp: 50 });
  await B.layOut(f3.sessionId, g3.seq, { Far: 'Bandit 1' });
  const no = await f3.mark('ATTACK', { Attacker: 'Player', Target: 'Bandit 1' });
  check(no.success === false && /beyond/.test(no.reason), 'somebody established far off is out of reach');
});

await group('Q31: nobody rolls initiative until somebody commits', async () => {
  check(M.commitsViolence('I draw my sword and attack the guard') && !M.commitsViolence('"Attack me and see," I say') && !M.commitsViolence('I don\'t attack him'), 'the player\'s own violence is read from what they do, not what they say');
  const f = await hero();
  const gate = (e, action, more) => M.gateFightStart({ sessionId: f.sessionId, characterId: f.characterId, enemies: e, action, ...more });
  check((await gate('Zombie, Zombie', 'I open the door')).why === 'lunges', 'the mindless come on sight');
  check((await gate('Giant Rat, Giant Rat', 'I look around')).why === 'lunges', 'and hungry beasts');
  check((await gate('Bandit', 'I attack the bandit')).why === 'player', 'the player may always start it');
  const calm = await hero(); // the one above has been attacked: that is how those bandits feel now
  const gateCalm = (e, action) => M.gateFightStart({ sessionId: calm.sessionId, characterId: calm.characterId, enemies: e, action });
  const held = await withFaces([[3, 6], [4, 6]], () => gateCalm('Bandit, Bandit', 'I walk in'));
  check(held.hold && held.attitude === 'unsure' && !/\b7\b/.test(held.note), 'people who could talk are rolled for, and the number is not in the note');
  check((await gateCalm('Bandit', 'I spit at his feet')).why === 'unsure, and it went badly', 'wary people who have been talked with may draw after all');
  const g = await hero();
  check((await withFaces([[1, 6], [2, 6]], () => M.gateFightStart({ sessionId: g.sessionId, characterId: g.characterId, enemies: 'Bandit', action: 'I walk in' }))).why === 'hostile', 'a hostile roll lets the fight begin');
  const h = await hero();
  await M.noteFightNoise(h.sessionId, h.characterId);
  check((await M.gateFightStart({ sessionId: h.sessionId, characterId: h.characterId, enemies: 'Bandit', action: 'I open the door' })).why === 'heard', 'whoever heard the fight close by is ready for one: it is on record');
});

await group('Q32: 2d6 for how they take to the party', async () => {
  for (const [a, b, want] of [[1, 1, 'hostile'], [2, 3, 'hostile'], [3, 3, 'unsure'], [4, 4, 'unsure'], [4, 5, 'peaceful'], [6, 6, 'peaceful']]) {
    const f = await hero();
    const r = await withFaces([[a, 6], [b, 6]], () => M.rollReaction(f.sessionId, f.characterId, 'the bandits'));
    check(r.attitude === want, `${a + b}: ${want}`);
  }
  const f = await hero({ scores: { cha: 16 } });
  const r = await withFaces([[3, 6], [3, 6]], () => M.rollReaction(f.sessionId, f.characterId, 'Bandits'));
  check(r.total === 9 && r.attitude === 'peaceful', 'a good Charisma pushes the roll');
  const again = await M.rollReaction(f.sessionId, f.characterId, 'a bandit');
  check(again.already && again.attitude === 'peaceful', 'the same meeting is rolled once');
  const v = await hero();
  await M.rollReaction(v.sessionId, v.characterId, 'Vosk and the bandit at the toll bridge');
  check((await M.rollReaction(v.sessionId, v.characterId, 'Captain Vosk')).already && !(await M.rollReaction(v.sessionId, v.characterId, 'the miller')).already, 'Vosk is Captain Vosk; the miller is somebody else');
  const g = await hero({ scores: { cha: 6 } });
  check((await withFaces([[3, 6], [3, 6]], () => M.rollReaction(g.sessionId, g.characterId, 'Bandits'))).total === 6, 'a poor one takes nothing off');
});

await group('Q31, Q32 at the table: the fight is held back and the moment told again', async () => {
  const t = await atTheTable();
  const f = await hero();
  t.llm.reply('Two bandits step out and draw steel. "Die!" [COMBAT_START: Enemies="Bandit, Bandit"]');
  t.llm.reply('Two bandits step out, hands near their hilts. "Who goes there?"');
  const r = await withFaces([[4, 6], [3, 6]], () => t.play(f, 'I walk down the road.'));
  check(/Who goes there/.test(r.narrative) && !/Die!/.test(r.narrative), 'the player reads only what is so');
  check((await enemies(f)).length === 0 && !r.rollPrompts?.length, 'no fight, no initiative');
  const g = await hero();
  t.llm.reply('A hooded man looks up from his fire. [MEETING: Who="hooded man"]');
  t.llm.reply('He waves you over. "Sit."');
  const m = await withFaces([[6, 6], [5, 6]], () => t.play(g, 'I step into the clearing.'));
  check(/hooded man looks up/.test(m.narrative) && /waves you over/.test(m.narrative), 'a meeting goes on from the roll in the same reply');
  check(/NOT LOOKING FOR A FIGHT/.test(JSON.stringify(t.llm.calls.at(-1))), 'the DM is told how they feel');
});

await group('live scene 8: the DM is reminded of the roll when armed strangers stand there', async () => {
  const t = await atTheTable();
  const f = await hero();
  t.llm.reply('Two men sit by a fire on the bridge, a greatsword across the elder\'s knees. He names a toll.');
  let r = await t.play(f, 'I walk on along the road.');
  t.llm.reply('You cross the bridge with your hands empty. [MEETING: Who="the two men"]');
  t.llm.reply('The elder nods you over.');
  r = await withFaces([[5, 6], [5, 6]], () => t.play(f, 'I walk up to them and wish them good evening.'));
  const asked = JSON.stringify(t.llm.calls.at(-2));
  check(/the dice have not said how they take to it/.test(asked), 'the reminder stands beside the player\'s words');
  check((await dbAll('SELECT * FROM reaction_rolls WHERE session_id = ?', [f.sessionId])).length === 1 && /nods you over/.test(r.narrative) && !/SYSTEM|MEETING|dice have/.test(r.narrative), 'the roll is made, and the player reads none of it');
  t.llm.reply('He pours you a cup, his crossbow in his lap.');
  await t.play(f, 'I sit down.');
  t.llm.reply('He talks of the road.');
  await t.play(f, 'I ask about the road.');
  check(!/the dice have not said/.test(JSON.stringify(t.llm.calls.at(-1))), 'once rolled, it is not asked again, nor kept in the history');
  const g = await hero();
  t.llm.reply('The baker waves from her door.');
  await t.play(g, 'I walk into the village.');
  t.llm.reply('"Fresh bread!"');
  await t.play(g, 'I say hello.');
  check(!/the dice have not said/.test(JSON.stringify(t.llm.calls.at(-1))), 'a baker brings no reminder');
});

await group('Q26: reinforcements', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2']);
  const none = await f.mark('COMBAT_START', { Enemies: 'Scout' });
  check(none.refusedJoin?.[0] === 'Scout' && (await enemies(f)).length === 2, 'nobody walks in unannounced');
  check((await f.mark('ALARM_RAISED', { By: 'Bandit 1', Who: 'the scouts' })).success === false, 'nobody can be called who was never told of');
  await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'assistant', content: 'Scouts camp on the ridge above.' }, { role: 'assistant', content: 'They attack! [COMBAT_START: Enemies="Bandit"]' }]), f.sessionId]);
  const call = await f.mark('ALARM_RAISED', { By: 'Bandit 1', Who: 'the scouts' });
  check(call.success && (await facts.readFacts(f.sessionId, g.seq)).tell.some((a) => /calling for the scouts/.test(a.say)), 'the call is made where the player hears it');
  check((await f.mark('COMBAT_START', { Enemies: 'Scout' })).refusedJoin, 'and nobody comes before they have had a turn');
  await M.settleAlarm(f.sessionId, g.seq);
  const came = await withDice(0.5, () => f.mark('COMBAT_START', { Enemies: 'Scout' }));
  check(came.joined?.[0] === 'Scout', 'nobody stopped it: they come');
  const order = (await g.turn()).turnOrder;
  check(order.some((c) => c.name === 'Scout' && c.roll), 'with initiative of their own, in the running order');
  check((await f.mark('COMBAT_START', { Enemies: 'Thug' })).refusedJoin, 'one call brings them once');
  const f2 = await hero();
  const g2 = await fight(f2, ['Bandit 1', 'Bandit 2']);
  await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'assistant', content: 'Scouts camp on the ridge above.' }]), f2.sessionId]);
  await f2.mark('ALARM_RAISED', { By: 'Bandit 1', Who: 'scouts' });
  await g2.foes[0].set('status', 'dead');
  const stopped = await M.settleAlarm(f2.sessionId, g2.seq);
  check(stopped.stopped && (await f2.mark('COMBAT_START', { Enemies: 'Scout' })).refusedJoin, 'cut the caller down and nobody comes');
});

await group('Q22: the same creature, with the same wounds', async () => {
  const f = await hero({ current_location: 'Old Mill' });
  const g = await fight(f, [{ name: 'Captain Vosk', hp: 60 }, 'Bandit 1', 'Bandit 2']);
  await g.foes[0].set('current_hp', 22); await g.foes[0].set('status', 'settled'); await g.foes[0].set('spent_json', '{"legendaryResistance":2}');
  await g.foes[1].set('current_hp', 7); await g.foes[1].set('status', 'fled');
  await g.foes[2].set('current_hp', 0); await g.foes[2].set('status', 'dead');
  await D.finishFight(f.sessionId, g.seq, {}); await g.over();
  await f.say('[COMBAT_START: Enemies="Captain Vosk (HP 60, AC 15, ATK +5, DMG 1d8+3, DEX 1), Bandit"]');
  let rows = (await enemies(f)).slice(3);
  check(rows[0].current_hp === 22 && rows[0].max_hp === 60, 'talked down at 22, he is met again at 22, whatever was written');
  check(safeParse(rows[0].spent_json, {}).legendaryResistance === 2, 'and what he had spent is still spent');
  check(rows[1].current_hp === 7, 'the bandit who ran is that bandit, at the place it happened');
  await dbRun("UPDATE combat_enemies SET status = 'fled' WHERE session_id = ? AND encounter_seq = 2", [f.sessionId]);
  await D.finishFight(f.sessionId, 2, {}); await dbRun('DELETE FROM combat_turn_state WHERE session_id = ?', [f.sessionId]);
  const heal = await f.mark('ENEMY_HEALED', { Enemy: 'Captain Vosk', How: 'potion' });
  check(heal.success && !('amount' in heal), 'a potion drunk in between is rolled by the engine');
  const rec = await dbGet("SELECT * FROM enemy_records WHERE character_id = ? AND name = 'Captain Vosk'", [f.characterId]);
  check(rec.current_hp >= 26 && rec.current_hp <= 32, `2d4+2 more: ${rec.current_hp}`);
  check((await f.mark('ENEMY_HEALED', { Enemy: 'Captain Vosk', How: 'potion' })).success === false, 'once');
  check((await f.mark('ENEMY_HEALED', { Enemy: 'Captain Vosk', How: 'short rest' })).success === false, 'no hour has passed for a rest');
  await dbRun('UPDATE enemy_records SET seen_hour = seen_hour - 9 WHERE character_id = ?', [f.characterId]);
  await f.say('[COMBAT_START: Enemies="Captain Vosk"]');
  rows = (await enemies(f)).filter((e) => e.encounter_seq === 3);
  check(rows[0].current_hp === 60, 'a long rest\'s hours mend him, as they do the party');
  await dbRun("UPDATE combat_enemies SET status = 'dead', current_hp = 0 WHERE id = ?", [rows[0].id]);
  await D.finishFight(f.sessionId, 3, {}); await dbRun('DELETE FROM combat_turn_state WHERE session_id = ?', [f.sessionId]);
  const dead = await f.mark('COMBAT_START', { Enemies: 'Captain Vosk' });
  check(dead.combatStart === null && /dead on record/.test(dead.systemNote), 'the dead do not come back');
});

await group('Q23: improvising, and the ruling kept', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 30 });
  const tried = await f.mark('IMPROVISE', { Actor: 'Player', What: 'kick the brazier over into the spilled oil', Check: 'Athletics', Difficulty: 'medium', Target: 'Bandit 1, Bandit 2', Damage: 'fire', Severity: 'minor', Condition: 'prone' });
  check(tried.success && tried.asked === 'Athletics', 'the player is asked for the roll');
  const cfg = await f.cfg();
  check(cfg.pendingIntent.dc === 15 && cfg.pendingRoll, 'medium is the book\'s 15');
  const done = await withDice(0.5, () => D.settleIntentRoll(f.sessionId, f.characterId, cfg.pendingIntent.key, { outcome: 'success', total: 17 }));
  check(done.keepsTurn && (await g.foes[0].row()).current_hp === 30, 'nothing is hurt until the player rolls the damage');
  const { settleReactionDie } = await import('../server/services/playerReactionDiceService.js');
  await settleReactionDie(f.sessionId, 6);
  check((await g.foes[0].row()).current_hp === 24 && (await g.foes[1].row()).current_hp === 24, 'the fire burns them both, 1d10 from the improvised-damage table');
  check(safeParse((await g.foes[0].row()).active_conditions, []).includes('prone'), 'and puts them on the ground');
  await g.next(); await g.next(); await g.next();
  const twice = await f.mark('IMPROVISE', { Actor: 'Player', What: 'kick over another brazier into oil', Check: 'Acrobatics', Difficulty: 'hard', Target: 'Bandit 1', Damage: 'fire', Severity: 'major' });
  const cfg2 = await f.cfg();
  check(twice.precedent && twice.asked === 'Athletics' && cfg2.pendingIntent.dc === 15, 'the same thing again is judged the same way, whatever is written');
  const miss = await D.settleIntentRoll(f.sessionId, f.characterId, cfg2.pendingIntent.key, { outcome: 'failure', total: 9 });
  check(!miss.success && /FAILED/.test(miss.facts[0]) && (await g.foes[0].row()).current_hp === 24, 'a failure does nothing');
  check(/kick the brazier/.test(await I.rulingsLine(f.sessionId)), 'the DM is shown what was ruled');
  check((await f.mark('IMPROVISE', { Actor: 'Player', What: 'cut the chandelier rope', Check: 'Athletics', Difficulty: 'easy' })).success === false, 'it costs the action');
  check(!I.sameSituation('cut the chandelier rope', 'kick the brazier into the oil'), 'different things are different rulings');
});

await group('Q18: the chase', async () => {
  const f = await hero({ scores: { con: 10 } });
  const g = await fight(f, ['Bandit 1'], { hp: 30 });
  await B.layOut(f.sessionId, g.seq, { Near: 'Bandit 1' });
  let r = await D.handleIntent(f.sessionId, f.characterId, 'run');
  check(r.success && r.speaks && (await C.chaseNow(f.sessionId, g.seq)).runs === 'party', 'running starts a chase in the same turn order');
  let ch = await C.chaseNow(f.sessionId, g.seq);
  check(ch.pos[g.me.key] === 60 && ch.pos[g.foes[0].key] === -25, 'from the distance they really were apart, a move and a Dash');
  for (let i = 0; i < 2; i++) await D.handleIntent(f.sessionId, f.characterId, 'run');
  check(!(await f.cfg()).pendingIntent, 'three Dashes are free with an ordinary Constitution');
  r = await D.handleIntent(f.sessionId, f.characterId, 'run');
  let cfg = await f.cfg();
  check(r.asked && cfg.pendingIntent.kind === 'chase_dash' && cfg.pendingIntent.dc === 10, 'the fourth asks for a Constitution check, DC 10');
  await D.settleIntentRoll(f.sessionId, f.characterId, cfg.pendingIntent.key, { outcome: 'failure', total: 6 });
  check(safeParse((await f.pc()).active_conditions, []).includes('exhaustion_1'), 'failed, it costs a level of exhaustion');
  await facts.changeFacts(f.sessionId, g.seq, (x) => { x.chase.obstacle = { key: g.me.key, what: 'the ground goes slick', skills: ['Acrobatics'] }; });
  cfg = await f.cfg(); delete cfg.pendingRoll; await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify(cfg), f.sessionId]);
  r = await D.handleIntent(f.sessionId, f.characterId, 'run');
  cfg = await f.cfg();
  check(r.asked && cfg.pendingIntent.kind === 'chase_obstacle', 'what is in the way is the player\'s to roll past');
  ch = await C.chaseNow(f.sessionId, g.seq);
  const was = ch.pos[g.me.key];
  await D.settleIntentRoll(f.sessionId, f.characterId, cfg.pendingIntent.key, { outcome: 'failure', total: 3 });
  ch = await C.chaseNow(f.sessionId, g.seq);
  check(ch.pos[g.me.key] === was + 25, 'failed, the movement is lost and only the Dash is left (25 with one level of exhaustion)');
});

await group('Q18: obstacles, being caught, and slipping away', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1'], { hp: 30 });
  await C.startChase(f.sessionId, g.seq, f.characterId, 'party');
  await withFaces([[10, 20], [1, 4]], () => C.chaseTurnEnds(f.sessionId, g.seq));
  check((await C.chaseNow(f.sessionId, g.seq)).obstacle?.key === g.foes[0].key, 'a 10 at the end of a turn puts something in the next one\'s way');
  await facts.changeFacts(f.sessionId, g.seq, (x) => { x.chase.obstacle = null; });
  await withFaces([[11, 20]], () => C.chaseTurnEnds(f.sessionId, g.seq));
  check(!(await C.chaseNow(f.sessionId, g.seq)).obstacle, 'an 11 does not');
  await facts.changeFacts(f.sessionId, g.seq, (x) => { x.chase.pos[g.me.key] = 0; });
  const got = await C.chaseTurn(f.sessionId, g.seq, { key: g.foes[0].key, name: 'Bandit 1' }, f.characterId);
  check(/runs you down/.test(got.say) && !got.spent, 'caught with ground to spare, and it still has its blow');
  check(!(await C.chaseNow(f.sessionId, g.seq)) && (await g.turn()).turnOrder.length === 2, 'the chase is over and the fight goes on in the same order');
  await C.startChase(f.sessionId, g.seq, f.characterId, 'party');
  await facts.changeFacts(f.sessionId, g.seq, (x) => { x.chase.pos[g.me.key] = 80; });
  const open = await D.handleIntent(f.sessionId, f.characterId, 'hide', 'I hide');
  check(open.success === false && /still see you/.test(open.lines[0]), 'nobody hides in plain sight');
  const hid = await D.handleIntent(f.sessionId, f.characterId, 'hide', 'I duck around the corner into the fog');
  const cfg = await f.cfg();
  check(hid.asked && cfg.pendingIntent.dc === 10 && cfg.pendingRoll.advantage === 'advantage', 'out of sight it is Stealth against their passive Perception, with an edge for a clever place');
  const away = await D.settleIntentRoll(f.sessionId, f.characterId, cfg.pendingIntent.key, { outcome: 'success', total: 15 });
  check(away.ending === 'hidden', 'and the chase is lost to them');
});

await group('Q18: somebody who breaks can be run down', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 30 });
  await f.mark('ENEMY_FLEE', { Enemy: 'Bandit 2' });
  const r = await D.handleIntent(f.sessionId, f.characterId, 'chase');
  const ch = await C.chaseNow(f.sessionId, g.seq);
  check(r.success && ch?.runs === 'enemies' || /run them down/.test(r.lines[0]), 'the player goes after the one who ran');
  check((await g.foes[1].row()).status === 'active' && (!ch || ch.pos[g.foes[0].key] === undefined), 'who is in the fight again; the one standing takes no part');
  check(intentInWords('I run for it!') === 'run' && intentInWords('I chase after him') === 'chase' && intentInWords('I throw down my sword') === 'surrender', 'the words are the same as the button');
  check(intentInWords('I run over and stab him') === null && intentInWords('Should we run away?') === null && intentInWords('"Run away!" I shout') === null, 'and other words are not');
});

await group('Q18 at the table: a chase turn makes no DM call for running', async () => {
  const t = await atTheTable();
  const f = await hero();
  const g = await fight(f, ['Bandit 1'], { hp: 30 });
  await B.layOut(f.sessionId, g.seq, { Near: 'Bandit 1' });
  const before = t.llm.calls.length;
  const r = await withDice(0.95, () => t.play(f, 'I run for it!'));
  check(/You run\./.test(r.narrative) && /Bandit 1/.test(r.narrative), 'the player runs and hears who comes after');
  check(t.llm.calls.length === before, 'the running itself asked nobody anything');
  check((await g.turn()).currentTurn.type === 'player' && !/⚙|SYSTEM/.test(r.narrative), 'and it is the player\'s move again, in the DM\'s voice');
});

await group('Q24: who takes a surrender', async () => {
  const { answerTo } = await svc('captureService');
  const row = (name, stats = HUMANOID) => [{ id: 1, name, stats_json: JSON.stringify({ ...stats, name }) }];
  check(answerTo(row('Bandit')).takes && !answerTo(row('Bandit')).worse, 'bandits do');
  check(answerTo(row('Cultist')).worse, 'cultists do, for something worse');
  check(answerTo(row('Wolf', BEAST), { sentient: false }).why === 'mindless' && answerTo(row('Zombie', ZOMBIE)).why === 'mindless', 'beasts and the mindless do not know what it is');
  check(answerTo(row('Bandit'), { sworn: [1] }).why === 'sworn' && answerTo(row('Cult Fanatic')).why === 'fanatic', 'sworn enemies and fanatics refuse');
  check(answerTo(row('Bandit'), { falseSurrenders: 1 }).why === 'known liar', 'so does anybody who has heard of a false one');
});

await group('Q24: taken, stripped, and a way out at once', async () => {
  const f = await hero({ items: [{ name: 'Dagger', quantity: 2 }, { name: 'Rations', quantity: 3 }, { name: 'Component Pouch' }, { name: 'Wand of Magic Missiles', rarity: 'uncommon', identified: false }], gold_gp: 40 });
  await fight(f, ['Bandit 1', 'Bandit 2'], { want: 'kill' });
  const r = await withDice(0, () => D.handleIntent(f.sessionId, f.characterId, 'surrender'));
  check(r.accepted && r.ending === 'surrendered_captured', 'bandits who meant to kill still take the prisoner');
  const pc = await f.pc();
  const inv = safeParse(pc.inventory, []);
  check(!safeParse(pc.equipment, {}).mainHand && inv.some((i) => i.name === 'Rations') && !inv.some((i) => /Pouch|Wand/.test(i.name)) && pc.gold_gp === 0, 'weapon, pouch, magic and coin are gone; the food is not');
  const kept = await dbGet('SELECT * FROM confiscated_gear WHERE character_id = ?', [f.characterId]);
  check(kept && kept.kept_at && safeParse(kept.equipment_json, {}).mainHand?.name === 'Longsword', 'what was taken is on record with where it is kept');
  check(r.lines[0].includes(kept.kept_at) && !/Wand of Magic Missiles/.test(r.lines[0]), 'the player saw where it went, and an unidentified thing stays unnamed');
  const held = safeParse(pc.captive_json, null);
  check(held.opening?.what && /way out right now/.test(r.facts[0]), 'there is something to work with from the first moment');
  check((await f.mark('GEAR_RECOVERED', {})).success === false, 'nothing is got back while they are held');
  const esc = await D.handleIntent(f.sessionId, f.characterId, 'escape_captivity');
  check(esc.success === false || (await f.cfg()).pendingRoll?.advantage === 'advantage', 'the first try has that opening');
  await f.set('captive_json', null);
  const back = await f.mark('GEAR_RECOVERED', { From: 'crate' });
  const pc2 = await f.pc();
  check(back.success && safeParse(pc2.equipment, {}).mainHand?.name === 'Longsword' && pc2.gold_gp === 40, 'found again, everything goes back');
});

await group('Q24: a false surrender is remembered', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1']);
  await D.handleIntent(f.sessionId, f.characterId, 'surrender');
  await D.finishFight(f.sessionId, g.seq, { ending: 'surrendered_captured' }); await g.over();
  await f.say('[COMBAT_START: Enemies="Bandit"]');
  check((await f.pc()).false_surrenders === 1 && !(await f.pc()).captive_json, 'drawing on them within the hour is on record');
  const c = await hero();
  await fight(c, [{ name: 'Cultist', stats: { ...HUMANOID, name: 'Cultist' } }]);
  const t = await D.handleIntent(c.sessionId, c.characterId, 'surrender');
  check(t.accepted && /midnight/.test(t.facts[0]), 'cultists put a clock on it');
});

await group('A7: rest is judged in the fiction', async () => {
  const f = await hero({ current_location: 'a cave in the far north' });
  check(R.meansToRest('I roll out my bedroll at the back of the cave') && !R.meansToRest('I ask "where do you sleep?"'), 'the player means to rest, or only talks of it');
  const d = await R.restDirective(f.sessionId, f.characterId, 'I make camp');
  check(/you judge it/.test(d) && /alone is no reason by itself/.test(d) && /nobody to share a watch/.test(d), 'the DM judges over the facts; being alone settles nothing');
  const w = await companion(f, 'Wren');
  check(/Wren could keep watch/.test((await R.restFacts(f.sessionId, f.characterId)).join()), 'companions who could watch are named');
  void w;
  const g = await fight(f, ['Bandit 1']);
  check((await f.mark('REST', { Type: 'short' })).success === false, 'nobody rests in a running fight');
  await g.foes[0].set('status', 'fled'); await D.finishFight(f.sessionId, g.seq, {}); await g.over();
  check(/Bandit 1, who ran/.test((await R.restFacts(f.sessionId, f.characterId)).join()), 'whoever ran is known to be about');
  await f.set('current_hp', 5);
  check((await f.mark('REST', { Type: 'long' })).success === true, 'no gate stands in the way of a rest that happens');
});

await group('live scene 7: running before anybody has closed', async () => {
  const f = await hero({ scores: { con: 10 } });
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 30 });
  await dbRun('UPDATE combat_turn_state SET zones_json = ? WHERE session_id = ?', ['{}', f.sessionId]);
  await D.handleIntent(f.sessionId, f.characterId, 'run');
  check((await C.chaseNow(f.sessionId, g.seq)).pos[g.foes[0].key] === -25, 'with no ground on record nobody starts within reach in the first round');
  await C.chaseTurn(f.sessionId, g.seq, { key: g.foes[0].key, name: 'Bandit 1' }, f.characterId);
  check(!!(await C.chaseNow(f.sessionId, g.seq)), 'so the first one after them does not end it at once');
});

await group('live scene 7: who took them, in good English', async () => {
  check(['bandit', 'wolf', 'watchman', 'cultist', 'human', 'thugs'].map(D.manyOf).join() === 'bandits,wolves,watchmen,cultists,humans,thugs', 'more than one of them');
});

await group('live scene 2: a death save and a killing blow say why', async () => {
  const { deathSaveSaid, enemyAttackSaid } = await svc('tableVoice');
  check(/your 12 counts as 8/.test(deathSaveSaid({ roll: 12, penalty: -4, outcome: 'failure', successes: 0, failures: 2 })), 'a 12 that failed says what wore it down');
  check(!/counts as/.test(deathSaveSaid({ roll: 7, penalty: -4, outcome: 'failure', successes: 0, failures: 2 })), 'a 7 needs no such word');
  check(/You are dead\./.test(enemyAttackSaid({ type: 'enemy_attack', attackRoll: 15, hit: true, enemyName: 'Bandit', targetType: 'player', damage: 3, hpResult: { died: true, deathSaveFailuresAdded: 1, currentHp: 0 } }, 'Tamsin')), 'the blow that kills says so');
});

finish();

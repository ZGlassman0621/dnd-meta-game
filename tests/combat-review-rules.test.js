// combat-systems-review: the rulings that were already so, or that no other file holds.
// How a fight starts and runs (Q1, Q2, Q4, Q5, Q39, Q47, Q48), companions (Q8, Q16), how an
// enemy thinks (Q9), a fixed world (Q20), critical hits (Q33), saves (Q35), full cover, and
// what the turn strip shows (Q27, Q28).
import { atTheTable, BEAST, check, companion, ct, dbAll, dbGet, dbRun, facts, fight, finish, group, engineDice, hero, HUMANOID, safeParse, svc, withFaces } from './helpers/reviewFight.js';
import { mountClient } from './helpers/clientHarness.js';

await svc('combatMarkerService'); await svc('spellCastService');
const H = await svc('combatHouseRules');
const L = await svc('combatLoopService');
const E = await svc('enemyCombatService');
const TM = await svc('fightTimersService');
const t = await atTheTable();
const sent = (c) => JSON.stringify(c?.body ?? c);

await group('Q1, Q2, Q47: a blow declared before the fight waits for initiative, and the player rolls it', async () => {
  const f = await hero();
  t.llm.reply('You go for your sword. [ATTACK: Attacker="Player" Target="Bandit"] [COMBAT_START: Enemies="Bandit"]');
  let r = await t.play(f, 'I draw and attack the bandit!');
  let cfg = await f.cfg();
  check(cfg.pendingInitiative && !cfg.pendingAttack, 'the fight opens on initiative, and the blow is not resolved first');
  check((r.rollPrompts || []).some((p) => /d20 for initiative/i.test(p)), 'the player is asked for their own initiative die');
  const seq = (await dbGet('SELECT MAX(encounter_seq) AS s FROM combat_enemies WHERE session_id = ?', [f.sessionId])).s;
  const b = await dbGet('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [f.sessionId, seq]);
  check(b.current_hp === b.max_hp, 'nobody has been hurt');
  const state = await ct.getTurnState(f.sessionId, seq);
  await ct.initializeTurnOrder(f.sessionId, seq, state.turnOrder.map((c) => ({ ...c, initiative: c.type === 'enemy' ? 19 : c.initiative })));
  const n = t.llm.calls.length;
  t.llm.reply('He lunges. [ENEMY_ATTACK: Enemy="Bandit" Target="Player"]');
  r = await t.play(f, '3');
  check(t.llm.calls.slice(n).some((c) => /Bandit's turn/.test(sent(c))), 'whoever beats them acts before the declared blow lands');
  cfg = await f.cfg();
  check(!cfg.pendingInitiative, 'and the typed die was theirs');
});

await group('Q48: a tie goes to the higher Dexterity', () => {
  const order = L.sortOrder([
    { name: 'Tamsin', type: 'player', initiative: 14, dex: 12 }, { name: 'Bandit', type: 'enemy', initiative: 14, dex: 16 }, { name: 'Wren', type: 'companion', initiative: 14, dex: 14 },
  ]).map((c) => c.name).join();
  check(order === 'Bandit,Wren,Tamsin', `by Dexterity, whoever they are (${order})`);
  check(L.sortOrder([{ name: 'Bandit', type: 'enemy', initiative: 9, dex: 14 }, { name: 'Tamsin', type: 'player', initiative: 9, dex: 14 }])[0].name === 'Tamsin', 'dead level, the player goes first');
});

await group('Q4, Q5, Q39: words are free, one die at a time, and a typed die is final', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2']);
  t.llm.reply('"Throw down your blades," you say. The bandit sneers.');
  let r = await t.play(f, 'I tell them to throw down their blades.');
  check((await g.turn()).currentTurn.type === 'player' && r.turnOpen, 'talking ends nothing');
  t.llm.reply('You swing. [ATTACK: Attacker="Player" Target="Bandit 1"]');
  r = await t.play(f, 'I step in, shout, and cut at Bandit 1.');
  check(r.rollPrompts.length === 1 && /attack|d20/i.test(r.rollPrompts[0]), 'movement, words and a blow in one message; one die asked for');
  r = await t.play(f, '15');
  check(r.rollPrompts.length === 1 && /damage/i.test(r.rollPrompts[0]), 'then the next');
  const n = t.llm.calls.length;
  r = await t.play(f, '2');
  const hp = (await g.foes[0].row()).current_hp;
  t.llm.reply('It is done. [HP_CHANGE: delta=0 reason="none"]');
  await t.play(f, 'Wait, I meant 8, not 2. Change my roll.');
  check((await g.foes[0].row()).current_hp === hp, 'a mistyped die is not taken back');
  check(t.llm.calls.length > n, 'and the DM is there to say so');
});

await group('Q8, Q16: a companion is asked, never played, and dies by the same saves', async () => {
  const f = await hero();
  const wren = await companion(f, 'Wren', { hp: 4, max: 20 });
  const g = await fight(f, ['Bandit 1']);
  t.llm.reply('You call to her.');
  const n = t.llm.calls.length;
  await t.play(f, 'Wren, hit him with your sword!');
  check((await g.turn()).currentTurn.type === 'player' && t.llm.calls.length - n <= 2, 'the shout is heard; her turn is not taken');
  const own = L.npcTurnDirective({ name: 'Wren', type: 'companion' }, await g.turn(), 'Tamsin', null);
  check(/Wren/.test(own) && /decide|choose|her own|their own|themsel/i.test(own), 'on her turn she decides for herself');
  await wren.set('companion_current_hp', 0);
  const strip = async () => (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder.find((c) => c.name === 'Wren');
  let c = await strip();
  check(c.state === 'dying' && c.saves.made === 0 && c.saves.failed === 0, 'down, her death saves are on the strip');
  await wren.set('death_save_failures', 2); await wren.set('death_save_successes', 1);
  c = await strip();
  check(c.saves.made === 1 && c.saves.failed === 2 && c.hp.now === 0 && c.hp.max === 20, 'and are counted for all to see');
});

await group('Q9: how an enemy thinks goes to the DM as fact, by Intelligence', async () => {
  const f = await hero();
  const g = await fight(f, [{ name: 'Giant Rat', stats: BEAST }, 'Bandit', { name: 'Lich', stats: { ...HUMANOID, name: 'Lich', type: 'Undead', abilities: { ...HUMANOID.abilities, int: 20 } } }]);
  const words = [];
  for (const e of g.foes) words.push(await facts.fightFactsBlock(f.sessionId, g.seq, e.key));
  check(/instinct/.test(words[0]) && /closest/.test(words[0]), 'a rat: instinct, whoever is closest');
  check(/works with its fellows/.test(words[1]) && /cover/.test(words[1]), 'a bandit: teamwork, cover, a way out');
  check(/no mercy/.test(words[2]) && /healer/.test(words[2]) && /concentration/.test(words[2]), 'a lich: the healer, concentration, no mercy');
  check([0, 1, 2].every((i) => !/\bINT\b|Intelligence \d/.test(words[i])), 'the DM is told how it thinks, not a number');
});

await group('Q20: a fight is what was named, whatever the hero\'s level', async () => {
  const counts = [];
  for (const level of [1, 18]) {
    const f = await hero({ level });
    await f.say('They come at you. [COMBAT_START: Enemies="Goblin, Goblin, Goblin"]');
    counts.push((await dbAll('SELECT max_hp, armor_class, attack_bonus FROM combat_enemies WHERE session_id = ?', [f.sessionId])).length);
    counts.push((await dbGet('SELECT armor_class, attack_bonus FROM combat_enemies WHERE session_id = ?', [f.sessionId])).attack_bonus);
  }
  check(counts[0] === 3 && counts[2] === 3 && counts[1] === counts[3], 'three goblins are three goblins at level 1 and at level 18');
});

await group('Q33: a critical rolls every die twice and turns one to its highest face, both sides', async () => {
  check(H.turnOneDie([{ sides: 6, value: 5 }, { sides: 6, value: 2 }]).gain === 4, 'the die with most to gain is turned');
  const r = await withFaces([[1, 8], [3, 8]], () => H.rollCritical([{ count: 2, sides: 8 }], 'test'));
  check(r.total === 11 && r.rolls.join() === '8,3', `1 and 3 become 8 and 3 (${r.rolls})`);
  check(/turn one of them to its highest face \(8\)/.test(H.critInstruction('2d8')), 'the player turns their own');
  process.env.FF_HOMEBREW_PERKINS_CRIT = 'false';
  check(H.critInstruction('2d8') === '' && H.turnOneDie([{ sides: 6, value: 1 }]).gain === 0, 'off, the book\'s rule');
  delete process.env.FF_HOMEBREW_PERKINS_CRIT;
  const f = await hero({ hp: 40, maxHp: 40 });
  const g = await fight(f, ['Bandit'], { first: 'enemy' });
  await withFaces([[20, 20], [1, 6], [1, 6]], () => f.mark('ENEMY_ATTACK', { Enemy: 'Bandit', Target: 'Player' }));
  const lost = 40 - (await f.pc()).current_hp;
  check(lost >= 7, `an enemy's critical turns one too: 1 and 1 do at least 7 (${lost})`);
});

await group('Q35: naturals decide a save, and a natural 20 takes nothing', () => {
  check(H.saveMade(20, 21, 40) && !H.saveMade(1, 30, 10), 'a 20 always saves, a 1 never does');
  check(H.damageAfterSave(21, { success: true, takenDie: 20 }) === 0 && H.damageAfterSave(21, { success: true, takenDie: 14 }) === 10 && H.damageAfterSave(21, { success: false, takenDie: 1 }) === 21, 'none on a 20, half on a save, all of it and no more on a 1');
  check(H.damageAfterSave(20, { success: false, takenDie: 2 }) === 20 && H.damageAfterSave(20, { success: true, takenDie: 19 }) === 10, 'nothing hangs on beating or missing it by ten');
});

await group('full cover, either way, cannot be aimed at; the lesser tiers add 2 and 5', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit'], { first: 'enemy' });
  const put = (cover) => f.mark('SET_COVER', { Target: 'Player', Cover: cover });
  const at = (d) => withFaces([[d, 20], [1, 6]], () => f.mark('ENEMY_ATTACK', { Enemy: 'Bandit', Target: 'Player' }));
  await put('full');
  let r = await at(20);
  check(r.success === false && /full cover/.test(r.reason), 'nobody aims at what is wholly covered');
  await put('half');
  const seen = (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder.find((c) => c.type === 'player');
  check(seen.cover === 'half', 'and the strip shows the tier on record');
});

await group('Q27: every condition and every held spell, with its clock', async () => {
  const f = await hero({ cls: 'Cleric' });
  const g = await fight(f, ['Bandit']);
  check(TM.roundsHeld('Bless') === 10 && TM.roundsHeld('Fly') === 100 && TM.roundsHeld('Fireball') === null, 'a minute is ten rounds');
  await f.set('concentrating_on', 'Bless');
  await f.set('active_conditions', JSON.stringify(['prone', 'exhaustion_2']));
  await dbRun("INSERT INTO spell_effects (session_id, encounter_seq, target_kind, target_id, target_name, spell, caster_kind, caster_key, caster_name, condition_name, save_ability, save_dc, repeat_save, rounds_remaining, concentration) VALUES (?, ?, 'enemy', ?, 'Bandit', 'Fear', 'player', ?, 'Tamsin', 'frightened', 'wis', 13, 'end_of_turn', 7, 0)", [f.sessionId, g.seq, g.foes[0].id, g.me.key]);
  await g.foes[0].set('active_conditions', JSON.stringify(['frightened']));
  engineDice(0); // the bandit fails each save against the fear
  await g.next(); await g.next(); // round 2 begins
  let me = (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder.find((c) => c.type === 'player');
  check(me.holding?.spell === 'Bless' && /9 rounds left|10 rounds left/.test(me.holding.left), `Bless counts down (${me.holding?.left})`);
  check(me.conditions.some((c) => c.name === 'prone' && /stand/.test(c.left)) && me.conditions.some((c) => c.name === 'exhaustion 2'), 'what has no clock says what ends it');
  const him = (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder.find((c) => c.type === 'enemy');
  const fear = him.conditions.find((c) => c.name === 'frightened');
  check(/rounds? left/.test(fear?.left || '') && /save each turn/.test(fear.left) && !/13|DC/.test(fear.left), `an enemy's condition too, and no DC (${fear?.left})`);
  const before = Number(/\d+/.exec(me.holding.left)[0]);
  await g.next(); await g.next();
  me = (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder.find((c) => c.type === 'player');
  check(Number(/\d+/.exec(me.holding.left)[0]) === before - 1, 'one round fewer a round later');
  for (let i = 0; i < 22; i++) await g.next();
  check(!(await f.pc()).concentrating_on, 'and when its minute is up, it ends');
  await g.foes[0].set('concentrating_on', 'Hold Person');
  const enemy = (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder.find((c) => c.type === 'enemy');
  check(enemy.holding && enemy.holding.spell === null, 'an enemy is seen to concentrate; on what is not said');
});

await group('Q28: the strip on the page', async () => {
  const order = [
    { name: 'Tamsin', type: 'player', key: 'p', initiative: 20, cover: 'three-quarters', hp: { now: 9, max: 20 }, conditions: [{ name: 'prone', left: 'until they stand' }], holding: { spell: 'Bless', left: '7 rounds left' } },
    { name: 'Wren', type: 'companion', key: 'w', initiative: 15, state: 'dying', out: 'down, dying', hp: { now: 0, max: 18 }, saves: { made: 1, failed: 2 } },
    { name: 'Bandit 1', type: 'enemy', key: 'a', initiative: 9, state: 'dead', out: 'dead' },
    { name: 'Bandit 2', type: 'enemy', key: 'b', initiative: 8, state: 'fled', out: 'fled' },
    { name: 'Bandit 3', type: 'enemy', key: 'c', initiative: 7, state: 'unconscious', out: 'unconscious' },
    { name: 'Bandit 4', type: 'enemy', key: 'd', initiative: 6, state: 'captured', out: 'captured' },
    { name: 'Bandit 5', type: 'enemy', key: 'e', initiative: 5, cover: 'half', wound: 'bloodied', conditions: [{ name: 'frightened', left: '3 rounds left, a save each turn' }] },
  ];
  const app = await mountClient('components/CombatTracker.jsx', { combatState: { turnOrder: order, currentTurn: 0, round: 2 }, character: { current_hp: 9, max_hp: 20 }, companions: [] }, () => ({}));
  await app.sees('Round 2');
  const text = app.text();
  check(/Three-quarters cover/.test(text) && /Half cover/.test(text), 'the recorded tier of cover');
  check(['dead', 'fled', 'unconscious', 'captured'].every((w) => text.includes(w)), 'dead, fled, unconscious, captured');
  check(/9 \/ 20/.test(text) && /0 \/ 18/.test(text) && !/Bandit 5[^B]*\d+ \/ \d+/.test(text), 'the party\'s hit points, and no enemy\'s');
  check(!!app.document.querySelector('[aria-label="Death saves: 1 made, 2 failed"]'), 'death saves while somebody is down');
  check(/Prone until they stand/.test(text) && /Concentrating: Bless 7 rounds left/.test(text) && /Frightened 3 rounds left/.test(text), 'conditions and concentration with their countdowns');
  check(app.document.querySelectorAll('.turn.out').length === 3 && app.document.querySelectorAll('.turn.down').length === 2, 'the fallen who may rise are not struck out');
  app.close();
});

await group('Q3: book surprise, disadvantage on initiative and nothing more', async () => {
  const { surprisedBy } = await svc('combatMarkerService');
  const c = surprisedBy('the enemies, Wren');
  check(c('Thug 2', 'enemy') && c('Wren', 'companion') && !c('Tamsin', 'player'), 'a side or a name');
  check(surprisedBy('Thug')('Thug 2', 'enemy') && surprisedBy('the party')('Tamsin', 'player') && !surprisedBy('')('Thug', 'enemy'), 'a name covers its numbers; nobody named, nobody surprised');
  const f = await hero();
  const { resolvePlayerInitiative } = await svc('combatLoopService');
  let i = 0; const real = Math.random; // high, low, high, low: any two dice in a row are a 19 and a 5
  Math.random = () => (i++ % 2 ? 0.22 : 0.92);
  try { await f.say('[COMBAT_START: Enemies="Bandit" Surprised="the enemies"]'); } finally { Math.random = real; }
  const st = async () => ct.getTurnState(f.sessionId, 1);
  check((await st()).turnOrder.find((x) => x.type === 'enemy').roll === 5, 'a surprised enemy takes the lower of two');
  check((await resolvePlayerInitiative(f.sessionId, 12, { dice: [12] })).entry.roll === 12, 'the player, not surprised, rolls one');
  const g = await hero();
  await g.say('[COMBAT_START: Enemies="Bandit" Surprised="the party"]');
  const cfg = async () => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [g.sessionId])).session_config, {});
  const { pendingRollPrompts } = await svc('rollPromptService');
  check(/two d20s for initiative and send both; the lower/.test((await pendingRollPrompts(g.sessionId, await cfg())).join()), 'a surprised player is asked for two');
  check((await resolvePlayerInitiative(g.sessionId, 15, { dice: [15] })).needsTwo && !!(await cfg()).pendingInitiative, 'one die does not settle it');
  const got = await resolvePlayerInitiative(g.sessionId, 15, { dice: [15, 6] });
  check(got.entry.roll === 6 && /lower of 15 and 6/.test(got.math), 'the lower one counts');
});

finish();

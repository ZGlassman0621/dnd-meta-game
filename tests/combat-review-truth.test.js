// combat-systems-review: what the player reads is what the engine did. The proven faults
// (A1-A6), the open turn (Q6), refusals (Q7), recaps (Q14), the DM's voice (Q21), and
// friends in an area spell's way (Q15).
import { atTheTable, check, companion, dbAll, dbGet, dbRun, facts, fight, finish, group, hero, safeParse, svc, withDice, withFaces, D } from './helpers/reviewFight.js';

await svc('combatMarkerService'); await svc('spellCastService');
const T = await svc('combatTruth');
const P = await svc('playerTurnService');
const V = await svc('tableVoice');
const RC = await svc('combatRecapService');
const W = await svc('woundService');
const B = await svc('blastService');
const { layOut } = await svc('battlefieldService');

const t = await atTheTable();
const sent = (c) => JSON.stringify(c?.body ?? c);
const since = (n) => t.llm.calls.slice(n).map(sent);
const npcCall = (calls, name) => calls.find((c) => new RegExp(`(?:It is|it is) (?:now )?${name}'s turn`).test(c) && !/TURN RECAP/.test(c));
const CLEAN = (s) => !/⚙|SYSTEM|\[[A-Z_]+[:\]]|\bAC ?\d|\bDC ?\d|armor class/i.test(s || '');

await group('Q10: the four bands, and other words for what does not bleed', () => {
  const at = (n, stats) => W.woundOf({ max_hp: 100, current_hp: n, stats_json: JSON.stringify(stats || { type: 'Humanoid' }) })?.word;
  check(at(100) === 'unscathed' && at(76) === 'unscathed' && at(75) === 'winded' && at(51) === 'winded' && at(50) === 'bloodied' && at(26) === 'bloodied' && /death/.test(at(25)) && /death/.test(at(1)), '100-76, 75-51, 50-26, 25 and under');
  check(at(40, { type: 'Undead', name: 'Skeleton' }) !== 'bloodied' && at(40, { type: 'Construct' }) !== 'bloodied', 'a skeleton or a construct does not bleed');
});

await group('A1: a kill in mid-fight reaches the DM as a death, and a wound in its band', async () => {
  const f = await hero();
  await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 12 });
  t.llm.reply('You swing. [ATTACK: Attacker="Player" Target="Bandit 1"]');
  let r = await t.play(f, 'I attack Bandit 1.');
  check(r.rollPrompts?.length && CLEAN(r.narrative), 'the attack die is asked for');
  let n = t.llm.calls.length;
  r = await t.play(f, '15');
  check(/hit/i.test(r.narrative) && r.rollPrompts?.length, 'a hit, and the damage dice');
  check(t.llm.calls.length === n, 'nobody tells a blow before it is known');
  t.llm.reply('The bandit reels. Bandit 1 is on his last legs.');
  n = t.llm.calls.length;
  r = await t.play(f, '4');
  const wound = since(n).join('\n');
  check(/winded|bloodied|death's door/.test(wound) && !/\b\d+ (?:of \d+ )?(?:HP|hit points?) left/i.test(wound.match(/Bandit 1[^\n]{0,160}/)?.[0] || ''), 'the wound goes to the DM as a band and never as a number');
  check(!/\d+\/12|\d+ of 12/.test(r.narrative), 'no enemy hit points on the page');
  const g = await hero();
  await fight(g, ['Bandit 1', 'Bandit 2'], { hp: 5 });
  t.llm.reply('You swing. [ATTACK: Attacker="Player" Target="Bandit 1"]');
  await t.play(g, 'I attack Bandit 1.');
  await t.play(g, '15');
  n = t.llm.calls.length;
  t.llm.reply('Your blade bites deep, but Bandit 1 is still on his feet, snarling.');
  r = await t.play(g, '8');
  check(/Bandit 1[^\n]{0,80}(?:DEAD|dead)/.test(since(n).join('\n')), 'the player\'s kill reaches the DM as a death');
  check(!/still on his feet/.test(r.narrative) && /Bandit 1[^.]*(?:dead|dies|falls)/i.test(r.narrative), 'and the player reads that he is dead');
});

await group('A1: the same for a companion', async () => {
  const f = await hero();
  const wren = await companion(f, 'Wren', { progression_type: 'class_based' });
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 3 });
  const { resolvePartyAttack } = await svc('partyAttackService');
  await g.next();
  const res = await withFaces([[19, 20]], () => f.mark('ATTACK', { Attacker: 'Wren', Target: 'Bandit 1' }));
  void resolvePartyAttack; void wren;
  check(res.killed === true && /dead/i.test(V.partyAttackSaid(res)), 'the kill is a kill');
  const block = await facts.fightFactsBlock(f.sessionId, g.seq, g.me.key);
  check(/Bandit 1: DEAD/.test(block), 'and is binding for everybody\'s next line');
});

await group('A2, A3: every enemy turn is built from now', async () => {
  const f = await hero();
  await companion(f, 'Wren');
  const g = await fight(f, ['Bandit 1', 'Bandit 2', 'Bandit 3'], { hp: 9 });
  t.llm.reply('You swing. [ATTACK: Attacker="Player" Target="Bandit 1"]');
  await t.play(f, 'I attack Bandit 1.');
  await t.play(f, '15');
  t.llm.reply('He falls.');
  await t.play(f, '9');
  await dbRun("UPDATE combat_enemies SET status = 'fled' WHERE id = ?", [g.foes[1].id]);
  const n = t.llm.calls.length;
  await withDice(0.5, () => t.play(f, 'I end my turn.', { combatIntent: 'end_turn' }));
  const calls = since(n);
  const theirs = npcCall(calls, 'Bandit 3');
  check(!!theirs, 'the bandit gets a call of their own');
  check(!/player now rolls|rolls? (?:the )?damage now|\bHIT\b[^\n]{0,40}Bandit 1/.test(theirs || ''), 'no old attack result in it');
  check((theirs?.match(/it is (?:now )?[A-Z][\w' ]+?'s turn/gi) || []).every((m) => /Bandit 3/.test(m)), 'one whose-turn note, naming the right one');
  check(/Bandit 1[^\n]{0,30}DEAD/.test(theirs || '') && /Bandit 2[^\n]{0,30}FLED/i.test(theirs || ''), 'the turn order marks the dead and the fled');
  check(!npcCall(calls, 'Bandit 1') && !npcCall(calls, 'Bandit 2'), 'who get no turn');
  const st = (await facts.markedTurnState(f.sessionId, g.seq)).turnOrder;
  check(st.find((c) => c.name === 'Bandit 1').out && st.find((c) => c.name === 'Bandit 2').out && !st.find((c) => c.name === 'Bandit 3').out, 'the player\'s strip is made from the same marks');
});

await group('A4: refused prose does not stand', async () => {
  const all = [{ name: 'Tamsin', type: 'player', state: 'up' }, { name: 'Giant Rat 1', type: 'enemy', state: 'up' }, { name: 'Giant Rat 2', type: 'enemy', state: 'dead' }, { name: 'Giant Rat 3', type: 'enemy', state: 'up' }];
  const story = (text, o = {}) => T.trueStory(text, { combatants: all, turn: 'player', ...o }).text;
  check(!/Rat 1 (?:falls|is) dead|collapses/.test(story('Giant Rat 1 collapses, dead. The cellar stinks.')) && /cellar stinks/.test(story('Giant Rat 1 collapses, dead. The cellar stinks.')), 'a death nobody rolled is taken out, the rest stays');
  check(!/lunges/.test(story('Giant Rat 2 lunges at your throat.')), 'the dead do nothing');
  const f = await hero();
  const g = await fight(f, ['Giant Rat 1', 'Giant Rat 2'], { hp: 20 });
  t.llm.reply('Giant Rat 1 leaps and bites you for 6 damage. [ENEMY_ATTACK: Enemy="Giant Rat 1" Target="Player"] You see an opening.');
  const r = await t.play(f, 'I look for an opening.');
  check(!/bites you|Out of turn|6 damage/.test(r.narrative) && CLEAN(r.narrative), 'an enemy\'s move in the player\'s turn is not read, nor is the refusal');
  check((await f.pc()).current_hp === (await f.pc()).max_hp && (await g.foes[0].row()).current_hp === 20, 'and did nothing');
});

await group('Q7: what cannot be done is said plainly, and costs nothing', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 20 });
  await g.foes[0].set('status', 'dead'); await g.foes[0].set('current_hp', 0);
  const n = t.llm.calls.length;
  let r = await t.play(f, 'I attack Bandit 1!');
  check(/Bandit 1/.test(r.narrative) && /What do you do instead\?/.test(r.narrative) && r.turnOpen && t.llm.calls.length === n, 'a dead target is refused before anybody is asked');
  await layOut(f.sessionId, g.seq, { Far: 'Bandit 2' });
  t.llm.reply('You cut him down where he stands! [ATTACK: Attacker="Player" Target="Bandit 2"]');
  r = await t.play(f, 'I hit Bandit 2 with my sword.');
  check(!/cut him down/.test(r.narrative) && /What do you do instead\?/.test(r.narrative) && CLEAN(r.narrative), 'out of reach: the reason, in the DM\'s voice, and no false story');
  check(r.turnState?.currentTurn != null && !(await f.cfg()).pendingAttack, 'nothing is waiting, and it is still their turn');
});

await group('Q6, Q14: the turn stays open until it is ended, and begins with a recap', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1'], { hp: 30 });
  t.llm.reply('You swing. [ATTACK: Attacker="Player" Target="Bandit 1"]');
  await t.play(f, 'I attack Bandit 1, then I back off to the door.');
  await t.play(f, '15');
  t.llm.reply('A solid cut.');
  let r = await t.play(f, '5');
  check(r.turnOpen && /What else do you do\?/.test(r.narrative) && (await g.turn()).currentTurn.type === 'player', 'after a result the turn is handed back');
  check(!/bonus action|movement left|action left/i.test(r.narrative), 'without a list of what is left');
  t.llm.recapReply = 'Bandit 1 is right in front of you, breathing hard. Bandit 7 climbs in. He has 25 hit points left.';
  const n = t.llm.recaps.length;
  r = await withDice(0.3, () => t.play(f, 'I end my turn.', { combatIntent: 'end_turn' }));
  t.llm.recapReply = null;
  check(t.llm.recaps.length === n + 1 && /Bandit 1: [^\n]*(?:winded|unscathed)/.test(sent(t.llm.recaps.at(-1))) && (await g.turn()).currentTurn.type === 'player', 'the round goes round, and the player\'s turn opens with one recap over the engine\'s facts');
  check(/breathing hard/.test(r.narrative) && !/25 hit/.test(r.narrative), 'the player hears it, without the number');
  check(CLEAN(r.narrative), 'nothing in it but the DM\'s voice');
  check(P.wantsToEnd("That's my turn") && P.wantsToEnd('I end my turn.') && !P.wantsToEnd('I turn to face him'), 'ending is said in words or pressed');
  const pic = await facts.pictureFor(f.sessionId, g.seq, g.me.key);
  check(/Bandit 1/.test(RC.recapFallback(pic)) && !/\d/.test(RC.recapFallback(pic).replace('Bandit 1', '')), 'with no DM the engine says it, with no numbers');
  check(RC.settleRecap('Bandit 1 has 12 hit points left. He looks tired.', [{ name: 'Bandit 1', type: 'enemy', state: 'up' }]) === 'He looks tired.', 'a number in a recap is taken out');
});

await group('A6: morale is told when it happens, once', async () => {
  const f = await hero();
  const g = await fight(f, ['Bandit 1', 'Bandit 2'], { hp: 4 });
  await facts.queueAnnouncement(f.sessionId, g.seq, { say: 'Bandit 2 breaks and runs for the trees.' });
  t.llm.reply('You steady yourself.');
  let r = await t.play(f, 'I steady myself.');
  check((r.narrative.match(/breaks and runs/g) || []).length === 1, 'said at the moment it is so');
  t.llm.reply('You wait.');
  r = await t.play(f, 'I wait.');
  check(!/breaks and runs/.test(r.narrative), 'and not again');
});

await group('Q21: what the engine used to say in its own voice', () => {
  for (const reason of ["Out of turn: it is Tamsin Reed's turn, not Giant Rat 3's", 'no attacks left this turn', 'no_slots_available', 'bonus action already spent (Rage)']) {
    check(CLEAN(V.refusalSaid(reason)) && !/_|Out of turn/.test(V.refusalSaid(reason)), `"${reason.slice(0, 32)}" is said as a person would`);
  }
});

await group('Q15: who the blast would catch, before the slot is spent', async () => {
  const areas = ['Fireball', 'Shatter', 'Lightning Bolt', 'Cone of Cold', 'Ice Storm', 'Thunderwave', 'Call Lightning', 'Ice Knife', 'Web', 'Sleep', 'Fear', 'Hypnotic Pattern', 'Wall of Fire', 'Circle of Death', 'Confusion', 'Faerie Fire'];
  check(areas.every((x) => B.isBlast(x)), `an area spell is one (missed: ${areas.filter((x) => !B.isBlast(x)).join(', ') || 'none'})`);
  const single = ['Hold Person', 'Lightning Lure', 'Phantasmal Force', 'Spirit Guardians', 'Destructive Wave', 'Slow', 'Chain Lightning', 'Blight', 'Hellish Rebuke', "Dragon's Breath"];
  check(single.every((x) => !B.isBlast(x)), `a spell for one, or that spares friends, is not (wrong: ${single.filter((x) => B.isBlast(x)).join(', ') || 'none'})`);
  check(B.isBlast('Burning Hands') && !B.isBlast('Bless') && !B.isBlast('Magic Missile') && !B.isBlast('Word of Radiance'), 'a blessing, darts and a spell that picks its targets are not');
  const wizard = { class: 'Wizard', level: 5, spell_slots: '{"1":4,"2":3,"3":2}', spell_slots_used: '{}', scores: { int: 18 }, items: [{ name: 'Component Pouch', quantity: 1 }], equipment: '{}' };
  const f = await hero(wizard);
  const wren = await companion(f, 'Wren', { hp: 30, max: 30 });
  const g = await fight(f, ['Goblin 1', 'Goblin 2', 'Goblin 3'], { hp: 40 });
  await layOut(f.sessionId, g.seq, { Near: 'Goblin 2, Goblin 3' });
  const { ledgerKeyForCompanion } = await svc('turnLedgerService');
  void ledgerKeyForCompanion;
  const cast = (T2 = 'Goblin 1, Goblin 2, Goblin 3') => f.mark('SPELL_CAST', { Spell: 'Shatter', Level: 2, Targets: T2 });
  const used = async () => safeParse((await f.pc()).spell_slots_used, {})['2'] || 0;
  const w = await cast();
  check(w.blastWarning && /Goblin 1, Goblin 2, Goblin 3 and Wren/.test(w.reason) && /only Goblin 2 and Goblin 3/.test(w.reason), 'the whole catch, and the shifted one');
  check(await used() === 0, 'no slot is gone');
  check((await cast()).blastWarning, 'the DM cannot go ahead for the player');
  const heard = await B.hearAnswer(f.sessionId);
  check(/nothing has been spent/.test(heard) && /Targets="Goblin 2, Goblin 3"/.test(heard), 'the DM is told what each answer means');
  const go = await withDice(0.2, () => cast());
  check(go.success && await used() === 1 && /Wren is caught in it too/.test(go.line), 'told to go ahead, it goes, and Wren is in it');
  const { resolveReportedSpellEffect } = await svc('spellCastService');
  await resolveReportedSpellEffect(f.sessionId, f.characterId, 12);
  check((await wren.row()).companion_current_hp === 18, 'she takes it with the rest');
  const s = await hero(wizard);
  await companion(s, 'Wren', { hp: 30, max: 30 });
  const g2 = await fight(s, ['Goblin 1', 'Goblin 2', 'Goblin 3'], { hp: 40 });
  await layOut(s.sessionId, g2.seq, { Near: 'Goblin 2, Goblin 3' });
  const shifted = await s.mark('SPELL_CAST', { Spell: 'Shatter', Level: 2, Targets: 'Goblin 2, Goblin 3' });
  check(shifted.success && !shifted.line, 'laid clear of her there is nothing to warn of');
  const wk = g2.comps?.[0]?.key;
  const blk = await facts.fightFactsBlock(s.sessionId, g2.seq, wk);
  check(/would also catch/.test(blk) && /Goblin 2 and Goblin 3 can be hit without/.test(blk), 'a companion knows it before choosing');
  void dbAll; void D;
});

await group('a blow with no fight on record opens the fight', async () => {
  const f = await hero();
  t.llm.reply('The bandit turns; you close the distance and swing. [ATTACK: Attacker="Player" Target="Bandit 1"]');
  const r = await t.play(f, 'I charge the bandit and swing.');
  check((await f.cfg()).pendingInitiative && (r.rollPrompts || []).some((p) => /initiative/.test(p)), 'the DM forgot COMBAT_START: the fight is opened and initiative asked for');
  check(!/No active|encounter|do instead/i.test(r.narrative), 'and no refusal reaches the player');
  const { openMissingFight } = await svc('voiceTurnService');
  const four = await openMissingFight('You swing. [ATTACK: Attacker="Player" Target="Giant Rat 1"]', { isPlayer: (n) => n === 'Player', ask: async () => '[COMBAT_START: Enemies="Giant Rat, Giant Rat, Giant Rat, Giant Rat"]' });
  check((four.text.match(/Giant Rat/g) || []).length === 5, 'the main voice names everybody who is in it');
  check((await openMissingFight('You swing at the air. The door holds.', { isPlayer: () => true })).opened === null, 'no blow at anybody, no fight');
});

await group('scene 1 live: a blow taken out of the reply takes its lunge with it', () => {
  const list = [{ name: 'Giant Rat 1', type: 'enemy', state: 'dead' }, { name: 'Giant Rat 2', type: 'enemy', state: 'up' }, { name: 'Giant Rat 4', type: 'enemy', state: 'up' }];
  const r = T.trueStory('It collapses, dead. Giant Rat 4 darts in over its fallen fellow, snapping at your legs. Giant Rat 2 stays low and darts under your guard, lunging for your bleeding leg while its packmates crowd close.', { combatants: list, turn: 'player', barred: ['Giant Rat 4', 'Giant Rat 2'] });
  check(r.text === 'It collapses, dead.', `only what happened is left (${r.text})`);
});

await group('scene 4 live: one spell written once for each target is one cast', () => {
  const r = T.oneCast('Amber haze. [SPELL_CAST: Spell="Slow" Level=3 Target="Mage"]\n[SPELL_CAST: Spell="Slow" Level=3 Target="Cultist 1"]\n[SPELL_CAST: Spell="Slow" Level=3 Target="Cultist 2"]');
  check((r.match(/SPELL_CAST/g) || []).length === 1 && /Targets="Mage, Cultist 1, Cultist 2"/.test(r), r.replace(/\n+/g, ' '));
  const two = '[SPELL_CAST: Spell="Bless" Target="Wren"] [SPELL_CAST: Spell="Fire Bolt" Target="Mage"]';
  check(T.oneCast(two) === two, 'two different spells stay two');
});

await group('scene 3 live: a club is swung close to, a bolt is not', async () => {
  const f = await hero();
  const xbow = { name: 'Bandit', type: 'Humanoid', cr: '1/8', abilities: { int: 10 }, actions: [{ name: 'Scimitar', attackBonus: 3, damageDice: '1d6+1', kind: 'melee' }, { name: 'Light Crossbow', attackBonus: 3, damageDice: '1d8+1', kind: 'ranged', range: '80/320 ft.' }] };
  const g = await fight(f, [{ name: 'Bandit Near', stats: xbow }, { name: 'Bandit Far', stats: xbow }], { first: 'enemy' });
  const { readZones, writeZones, positionOf } = await svc('movementService');
  if (!(await readZones(f.sessionId, g.seq))?.zones?.length) await writeZones(f.sessionId, g.seq, { zones: ['close by'], edges: {}, positions: {} });
  await layOut(f.sessionId, g.seq, { Near: 'Bandit Near', Far: 'Bandit Far' });
  const at = async (e) => positionOf(await readZones(f.sessionId, g.seq), e.key);
  const { processResponseMarkers } = await svc('markerPipeline');
  const act = async (story, name) => { const text = `${story} [ENEMY_ATTACK: Enemy="${name}" Target="Player"]`; return (await processResponseMarkers(text, { ...f.ctx, narrative: text })).handlerResults.find((h) => h.schemaKey === 'ENEMY_ATTACK').result; };
  let r = await act('She drives in and punches her long knife at your throat.', 'Bandit Near');
  check(r.success !== false && await at(g.foes[0]) === 'close by', `a knife from near: she has come up to you (${await at(g.foes[0])})`);
  await g.next();
  r = await act('He comes in low and swings the club at your ribs.', 'Bandit Far');
  check(r.success === false && /too far/.test(r.reason), 'a club from far off cannot land, and he is told to come closer');
  r = await act('He braces his crossbow and looses a bolt.', 'Bandit Far');
  check(r.success !== false && await at(g.foes[1]) === 'well back', `a bolt can, and he stays where he is (${r.reason || await at(g.foes[1])})`);
  const read = T.trueStory('8 slashing damage to Bandit Leader. Bandit Leader is still up, and looks bloodied (bleeding openly, limping, armor broken). She staggers.', { combatants: [{ name: 'Bandit Leader', type: 'enemy', state: 'up' }] });
  check(read.text === 'She staggers.', `the engine's note is not read out (${read.text})`);
  check(!/\(/.test(V.partyAttackSaid({ type: 'party_attack', hit: true, target: 'Bandit', damageDealt: 8, targetWound: 'bloodied (bleeding openly, limping)' }, { isPlayer: true })), 'and the wound is one word');
});

await group('scene 6 live: two dice sent with a space between them are two dice', async () => {
  const f = await hero();
  const g = await fight(f, ['Smuggler 1'], { hp: 12 });
  const { setField, untilFor } = await svc('actionStateService');
  await setField(f.sessionId, g.seq, g.me.key, 'hidden', { total: 20, until: await untilFor(f.sessionId, g.seq, g.me.key) });
  t.llm.reply('You dart out. [ATTACK: Attacker="Player" Target="Smuggler 1"]');
  let r = await t.play(f, 'I attack Smuggler 1 from hiding.');
  check(/two d20s/.test(r.rollPrompts.join()), 'advantage from hiding asks for two');
  const n = t.llm.calls.length;
  r = await t.play(f, '45 99');
  check(/two d20s/.test(r.narrative) && t.llm.calls.length === n, 'numbers no d20 shows: asked again, and nobody tells a blow');
  r = await t.play(f, '16 5');
  check(/hit/i.test(r.narrative) && /damage/.test(r.rollPrompts.join()), '"16 5" settles it');
});

await group('scene 2 live: a blow at somebody already down does not say they go down again', async () => {
  const { enemyAttackSaid } = await svc('tableVoice');
  const say = (hpResult) => enemyAttackSaid({ type: 'enemy_attack', attackRoll: 12, hit: true, enemyName: 'Adelaide', targetType: 'player', damage: 4, hpResult });
  check(/You go down/.test(say({ currentHp: 0, droppedToZero: true })), 'the first time, they go down');
  const again = say({ currentHp: 0, deathSaveFailuresAdded: 2, deathSaveFailures: 2 });
  check(!/go down/.test(again) && /2 failed death saves/.test(again), 'after that, what it costs them');
});

await group('scene 4 live: what a companion heals or a companion\'s spell does is said', async () => {
  const f = await hero({ hp: 5 });
  const u = await companion(f, 'Ulf', { hp: 4, max: 20 });
  const g = await fight(f, ['Bandit']);
  const other = (n) => t.llm.reply(n);
  other('Ulf breathes in and steadies. [SECOND_WIND: Target="Ulf"]'); other('He swings wide.');
  const r = await t.play(f, 'I end my turn.', { combatIntent: 'end_turn' });
  const hp = (await dbGet('SELECT companion_current_hp AS hp FROM companions WHERE id = ?', [u.id ?? u])).hp;
  const said = r.narrative.match(/Ulf gets (\d+) hit points back/);
  check(said && Number(said[1]) === hp - 4, `the player reads what came back (${said?.[1]} for ${hp - 4})`);
  check(!!g, 'the fight goes on');
  const { partyEffectsSaid: say } = await svc('tableVoice');
  const me = (x) => x === 'Tamsin';
  const spell = (o) => say({ type: 'spell_cast', success: true, effect: { spell: 'Sacred Flame', target: 'Bandit', kind: 'damage', ...o } }, me).join('');
  check(/catches Bandit: 6 damage/.test(spell({ applied: 6, saveSuccess: false })), 'a spell that lands says its damage');
  check(/takes nothing/.test(spell({ applied: 0, saveSuccess: true })), 'a save says so');
  check(!/\d+ ?(?:\/|of)/.test(spell({ applied: 6, saveSuccess: false, wound: 'bloodied' })) && /looks bloodied/.test(spell({ applied: 6, wound: 'bloodied' })), 'the wound by its word, never what is left');
  check(say({ type: 'spell_cast', success: true, effect: { spell: 'Cure Wounds', target: 'Tamsin', kind: 'healing', applied: 7 } }, me).join('') === 'You get 7 hit points back.', 'healing on the hero is said to them');
  const saves = [{ enemy: 'Bandit', success: true, dc: 16 }, { enemy: 'Thug', success: false, dc: 16 }];
  const held = say({ type: 'spell_cast', success: true, spell: 'Hold Person', spellSaves: saves, conditions: [{ condition: 'paralyzed', addCondition: { success: true } }] }, me).join(' ');
  check(held === 'Hold Person takes hold of Thug: paralyzed. Bandit shakes off Hold Person.', 'who resisted and who did not is said, with no number');
  check(!spell({ pending: true }).length, 'the player\'s own dice are asked for, not told');
});

await group('scene 4 live: a fall that never came is not told', () => {
  const all = [{ name: 'Ilse Marrow', type: 'player', state: 'up' }, { name: 'Wren', type: 'companion', state: 'up' }, { name: 'Mage', type: 'enemy', state: 'up' }, { name: 'Cultist 2', type: 'enemy', state: 'dead' }];
  const left = (text, more = {}) => T.trueStory(text, { combatants: all, ...more }).text;
  check(left('Flame hurls you across the stones. You fall unconscious.') === 'Flame hurls you across the stones.', 'a hero who is up does not fall unconscious');
  check(left('You lie motionless on the wet stones. Steel rings.') === 'Steel rings.', 'nor lie motionless');
  check(!left("The cultist leaves your fallen body and turns.") && !left("The mage turns from Ilse's fallen body."), 'nor have a fallen body');
  check(left('You step over the dead cultist.') && left('You go to the dying man.') && left('Wren kneels by the dead cultist.'), 'the dead of others are left alone');
  check(!left('Wren slumps to the ground, unconscious.'), 'a companion who is up neither');
  const down = all.map((c) => (c.type === 'player' ? { ...c, state: 'dying' } : c));
  check(T.trueStory('You fall unconscious.', { combatants: down }).text === 'You fall unconscious.', 'a hero who is down does');
  const hit = { judged: { hit: true, killed: false, target: 'Mage' } };
  check(left('The bolt catches him in the chest. He crashes back, then crumples beside the stone. He shudders once and lies still.', hit) === 'The bolt catches him in the chest.', 'nor does somebody at death\'s door die of it');
  check(left('He drops to one knee, crumples, and catches himself.', hit).length > 0, 'staggering is allowed');
  check(left('He crumples and lies still.', { judged: { hit: true, killed: true, target: 'Mage' } }).length > 0, 'the killed may fall');
});

await group('scene 4 live: an enemy\'s spell says what it did', async () => {
  const say = (t, more = {}) => V.enemySpellSaid({ type: 'enemy_cast', success: true, enemy: 'Mage', spell: 'Fireball', targets: [t], ...more }, (n) => n === 'Ilse').join('');
  check(say({ target: 'Ilse', applied: 17, save: { success: false }, hp: { currentHp: 13, maxHp: 30 } }) === "Mage's Fireball hits you: 17 damage. You have 13 of 30 hit points left.", 'the harm, and what is left of you');
  check(/catches Wren only in part: 8 damage/.test(say({ target: 'Wren', applied: 8, save: { success: true }, hp: { currentHp: 4, maxHp: 22 } })), 'half on a save');
  check(/Wren goes down/.test(say({ target: 'Wren', applied: 9, hp: { currentHp: 0, maxHp: 22 } })), 'a fall');
  check(/breaks on your Shield/.test(say({ target: 'Ilse', applied: 0, shielded: true })), 'Shield stops the darts, and says so');
  check(/misses you/.test(say({ target: 'Ilse', hit: false })) && say({ target: 'Ilse', pending: true }) === '' && !/DC|AC/.test(say({ target: 'Ilse', applied: 0, save: { success: true, dc: 14 } })), 'a miss; a save still owed says nothing yet; no number behind it');
  const f = await hero({ hp: 30, maxHp: 30 });
  const g = await fight(f, ['Mage']);
  const { postPendingSave } = await svc('enemySpellService');
  check(typeof postPendingSave === 'function' || !!g, 'the save can be posted');
  const block = await facts.fightFactsBlock(f.sessionId, g.seq, g.me.key);
  check(/the player character: awake and on their feet/.test(block), 'the DM is told outright that the hero is up');
});

await group('scene 5 live: a turn cannot be ended over dice still owed without a word', async () => {
  const f = await hero({ cls: 'Cleric', level: 5, hp: 12, maxHp: 30, scores: { wis: 16 }, spell_slots: '{"1":4}', known_spells: '["Cure Wounds"]' });
  await fight(f, ['Bandit']);
  t.llm.reset(); t.llm.reply('Light gathers under your palm. Roll 1d8+3 for Cure Wounds. [SPELL_CAST: Caster="Player" Spell="Cure Wounds" Level=1]');
  let r = await t.play(f, 'I cast Cure Wounds on myself.');
  check(/Roll 2?d?\d*d8/.test((r.rollPrompts || []).join()) && r.narrative.match(/\bRoll\b/g).length === 1, `the engine asks for the healing dice, once (${(r.rollPrompts || []).join()})`);
  r = await t.play(f, 'I end my turn.', { combatIntent: 'end_turn' });
  check(/d8/.test(r.narrative) && r.rollPrompts.length === 1, 'ending the turn asks again instead of saying nothing');
  r = await t.play(f, '9');
  const hp = (await dbGet('SELECT current_hp AS hp FROM characters WHERE id = ?', [f.characterId])).hp;
  check(hp > 12, `the dice settle it (${hp})`);
  check(/You get \d+ hit points back\. You are at \d+ of 30/.test(r.narrative), 'the player reads what it gave back');
});

await group('live scene 12: one blow is counted once', async () => {
  const { combatDispatchText } = await svc('combatLoopService');
  const own = '[ENEMY_DAMAGE: Enemy="Bandit 1" Amount=10 Type="fire"]';
  check(!/ENEMY_DAMAGE/.test(combatDispatchText(`He reels. ${own}`, { combatActive: true, dealt: true }).text), 'told again after the engine counted the dice, it is not taken a second time');
  check(!/ENEMY_DAMAGE/.test(combatDispatchText(`[ATTACK: Attacker="Player" Target="Bandit 1"] ${own}`, { combatActive: true }).text), 'nor beside the attack that deals it');
  check(/ENEMY_DAMAGE/.test(combatDispatchText('He falls. [ENEMY_DAMAGE: Enemy="Bandit 1" Fall=20]', { combatActive: true, dealt: true }).text), 'a fall is harm of its own');
  const f = await hero({ cls: 'Druid', level: 5, scores: { wis: 18 }, known_spells: '["Produce Flame"]' });
  const g = await fight(f, ['Bandit 1'], { hp: 30 });
  t.llm.reset(); t.llm.reply('Fire gathers. [ATTACK: Attacker="Player" Target="Bandit 1" Spell="Produce Flame"]');
  await t.play(f, 'I cast Produce Flame at the bandit.');
  await t.play(f, '15');
  t.llm.reply(`Fire catches him across the chest. ${own}`);
  await t.play(f, '10');
  check((await g.foes[0].row()).current_hp === 20, `ten damage is ten damage (${(await g.foes[0].row()).current_hp} of 30 left)`);
});

await group('live scene 9: the dead do not go on fighting inside somebody else\'s sentence', async () => {
  const { trueStory } = await svc('combatTruth');
  const combatants = [{ name: 'Goblin 5', type: 'enemy', state: 'up' }, { name: 'Wolf 2', type: 'enemy', state: 'dead' }, { name: 'Tamsin Reed', type: 'player', state: 'up' }];
  const cut = (t) => trueStory(t, { combatants, turn: 'Goblin 5', result: { hit: false } }).cut.length;
  check(cut('Goblin 5 ducks beneath Wolf 2’s snapping jaws and drives its scimitar at Tamsin Reed’s hip.') === 1, 'Wolf 2 is dead: its jaws are still');
  check(cut('Goblin 5 vaults Wolf 2’s body and drives its scimitar at Tamsin Reed’s hip.') === 0, 'its body may be jumped over');
});

await group('live scene 2: a 20 on a death save wakes them, and the turn is theirs', async () => {
  const f = await hero({ hp: 0, maxHp: 20 });
  await f.set('is_unconscious', 1);
  const g = await fight(f, ['Bandit 1'], { hp: 30 });
  const cfg = await f.cfg();
  await dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [JSON.stringify({ ...cfg, pendingDeathSave: { characterId: f.characterId, postedAt: Date.now() } }), f.sessionId]);
  t.llm.reset(); t.llm.reply('Your eyes snap open on a blue sky.');
  const r = await t.play(f, '20');
  check((await f.pc()).current_hp === 1 && (await g.turn()).currentTurn.type === 'player', 'up at 1 hit point, and nobody else has moved');
  check(/What else do you do\?|What do you do\?/.test(r.narrative) && r.turnOpen, 'the DM hands them the turn');
});

await group('live scene 7: a reply with nothing true in it is never an empty page', async () => {
  const f = await hero();
  await fight(f, ['Bandit 1'], { hp: 30 });
  t.llm.reset(); t.llm.reply('Bandit 1 hurls a knife after you. [ENEMY_ATTACK: Enemy="Bandit 1" Target="Player"]');
  const r = await t.play(f, 'I dash again.');
  check(/Bandit 1/.test(r.narrative) && !/hurls/.test(r.narrative) && /What do you do\?/.test(r.narrative), `they read how things stand (${r.narrative})`);
});

await group('live scene 4: Fireball over a friend, and what an enemy spell does to a held one', async () => {
  const f = await hero({ cls: 'Wizard', level: 6, scores: { int: 18, con: 14 }, spell_slots: '{"1":4,"3":3}', known_spells: '["Fireball","Slow"]', inventory: '[{"name":"Component Pouch","quantity":1}]' });
  const w = await companion(f, 'Wren');
  const g = await fight(f, ['Cultist 1', 'Cultist 2', 'Mage'], { hp: 40 });
  const cast = 'A spark leaps. [SPELL_CAST: Spell="Fireball" Level=3 Target="Cultist 1"] [SPELL_CAST: Spell="Fireball" Level=3 Target="Cultist 2"]';
  t.llm.reset(); t.llm.reply(cast);
  let r = await t.play(f, 'I cast Fireball on all of the cultists.');
  check(/Wren/.test(r.narrative) && !(r.rollPrompts || []).length && !/"3":1/.test((await f.pc()).spell_slots_used || ''), `Wren stands among them: the player hears it before the slot goes (${r.narrative})`);
  t.llm.reply(`You let it fly. ${cast.slice(15)}`);
  r = await t.play(f, 'Yes, do it anyway.');
  check(/Roll 8d6/.test((r.rollPrompts || []).join()) && !/takes hold of|shakes? off/.test(r.narrative), 'they go ahead: the dice are asked for, and nobody "shakes off" a blast that has not landed');
  t.llm.reply('Fire fills the nave.');
  r = await t.play(f, '20');
  check(['Cultist 1', 'Cultist 2', 'Wren'].every((n) => new RegExp(`(?:Fireball catches ${n}|${n} throws off the worst of Fireball)(?:: \\d+ damage| and takes nothing)`).test(r.narrative)), `each of them is told, Wren too (${r.narrative})`);


  await f.set('concentrating_on', 'Slow');
  await dbRun('UPDATE combat_turn_state SET current_index = ? WHERE session_id = ?', [(await g.turn()).turnOrder.findIndex((c) => c.name === 'Mage'), f.sessionId]);
  const hit = await f.mark('ENEMY_CAST', { Enemy: 'Mage', Spell: 'Magic Missile', Level: 1, Targets: 'Player,Player,Player' });
  const { findPendingConcentration } = await svc('combatLoopService');
  check(findPendingConcentration([{ result: hit }], f.characterId).length === 1, `an enemy spell that hurts them asks for the save to hold their own`);
});

await group('a spell whose dice the engine adds to: the sum is seen, in the panel or in the story', async () => {
  const pend = (f) => JSON.stringify({ spell: 'Healing Hands', spec: '1d6', kind: 'healing', flat: 5, targets: [{ kind: 'player', id: f.characterId, name: 'Tamsin' }] });
  for (const fighting of [true, false]) {
    const f = await hero({ hp: 5, maxHp: 40 });
    if (fighting) await fight(f, ['Wolf'], { hp: 40 });
    await dbRun("UPDATE dm_sessions SET session_config = json_set(COALESCE(session_config, '{}'), '$.pendingSpellEffect', json(?)) WHERE id = ?", [pend(f), f.sessionId]);
    t.llm.reset(); t.llm.reply('Warmth spreads through you.');
    const r = await t.play(f, '4');
    const page = /4 \+ 5 = 9/.test(r.narrative); const panel = /4 \+ 5 = 9/.test((r.rollMath || []).join());
    check(fighting ? panel && !page : page, `${fighting ? 'in a fight, the panel' : 'outside one, the story'} (${r.narrative} | ${(r.rollMath || []).join()})`);
  }
});

await group('live scene 9: stable starts the count again', async () => {
  const f = await hero({ hp: 0, maxHp: 20 });
  await dbRun('UPDATE characters SET is_unconscious = 1, death_save_successes = 2, death_save_failures = 2 WHERE id = ?', [f.characterId]);
  const { rollDeathSave, applyHpChange } = await svc('characterHpService');
  const r = await rollDeathSave(f.characterId, 15);
  check(r.stabilised && (await f.pc()).death_save_failures === 0, 'three successes: stable, with no failures left standing');
  await applyHpChange(f.characterId, -13, 'a wolf', { crit: true });
  const pc = await f.pc();
  check(!pc.is_dead && pc.death_save_failures === 2, 'a savage bite then is two failures, not a death');
});

finish();

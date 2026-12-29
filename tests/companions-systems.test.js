/**
 * companions-systems-review (docs/pm/companions-systems-review/BRIEF.md, Zach 2026-12-28), part one: who joins,
 * who stays, who goes, and who dies. Every band, refusal, way out and death branch is forced: nothing rests on
 * luck. Ties, goals, growth and the markers are in companions-lives.test.js.
 *
 * Run: npm test companions-systems
 */
import { D, check, companion, dbAll, dbGet, dbRun, facts, fight, finish, group, safeParse, svc, withFaces } from './helpers/reviewFight.js';
import { MARET, inn, mark, pass, said } from './helpers/companyWorld.js';
import { world } from './helpers/lootWorld.js';

const R = await svc('recruitmentService');
const S = await svc('companionStayService');
const G = await svc('companionGoalService');
const T = await svc('tieService');
const B = await svc('companionBodyService');
const Dth = await svc('companionDeathService');
const Rec = await svc('companyRecordService');
const View = await svc('companionViewService');
const { companyLines } = await svc('companyLinesService');
const { packOf } = await svc('lootLedgerService');
const { adjustDisposition } = await svc('npcRelationshipService');
const { applyCompanionDamage } = await svc('characterHpService');

const ask = (f, faces, extra = {}) => withFaces(faces, () => mark(f, 'RECRUIT_ASK',
  { Person: MARET, Holds: 'the inn her mother left her', Wants: 'the smugglers gone from the cellar', ...extra },
  { action: 'Maret, will you travel with us?' }));

await group('1. The chart: four answers by their bands, thrown again when one cannot be so', async () => {
  check([[1, 'no'], [25, 'no'], [26, 'no_unless'], [50, 'no_unless'], [51, 'yes_if'], [75, 'yes_if'], [76, 'yes'], [100, 'yes']].every(([d, a]) => R.bandAt(d) === a), 'every edge of every band');
  const rolls = [90, 60, 10];
  const t = R.throwChart(['yes', 'yes_if'], () => rolls.shift());
  check(t.answer === 'no' && t.thrown.join() === '90,60,10', 'an answer that cannot be so is thrown again until one can');
  check(R.impossible({ regard: 'hostile' }).join() === 'yes,yes_if' && R.impossible({ regard: 'unfriendly' }).join() === 'yes' && R.impossible({ regard: 'friendly' }).length === 0, 'an enemy does not say yes; somebody cool does not say it freely');
  check(R.impossible({ regard: 'hostile', met: true }).join() === 'no,no_unless', 'somebody whose own condition was met does not say no');
  check(R.throwChart(['no', 'no_unless', 'yes_if', 'yes'], () => 1).thrown.length === 40, 'and it always ends');
});

await group('2. No: on record, with why, and not to be tried again the same day', async () => {
  const f = await inn(); const id = await f.npc(MARET);
  const no = await ask(f, [[10, 100]]);
  check(no.answer === 'no' && !no.joined && /says no/.test(no.tell.plain), 'she says no, and it is told after the asking');
  const row = await dbGet('SELECT * FROM recruitment_asks WHERE npc_id = ?', [id]);
  check(row.answer === 'no' && row.roll === 10 && row.reason === 'the inn her mother left her' && safeParse(row.snapshot_json).regard === 'neutral' && row.words.includes('travel with us'), 'the answer, the die, the reason, the words and how things stood are on record');
  check(!(await dbGet('SELECT 1 FROM companions WHERE npc_id = ?', [id])), 'nobody joined');
  const again = await ask(f, [[100, 100]]);
  check(again.answer === 'unchanged' && !again.joined && (await dbAll('SELECT 1 FROM recruitment_asks WHERE npc_id = ?', [id])).length === 1, 'asked again the same day: the same no, no die, nothing written');
  const directive = await R.askDirective({ ...f.ctx, action: 'Maret, come travel with us', scene: { voices: [id], here: { people: [{ npcId: id, name: MARET }] } } });
  check(/was asked already/.test(directive) && !directive.includes('RECRUIT_ASK'), 'and the DM is told so before a word is spoken');
  check((await R.askLines(f.characterId)).some((l) => l.includes(MARET) && l.includes('the inn her mother left her')), 'the refusal stands before the DM, with its reason');
});

await group('3. What reopens the asking', async () => {
  const was = { regard: 'neutral', trust: 0, deeds: 0, ties: 0, dead: 0, trade: 'innkeeper', home: null, life: 'alive', learned: 0, strains: 1 };
  const count = (now, o) => R.changedSince(was, { ...was, ...now }, o).length;
  check(count({}) === 0, 'nothing changed is nothing');
  check([{ regard: 'friendly' }, { trust: 10 }, { deeds: 1 }, { ties: 1 }, { dead: 1 }, { trade: 'widow' }, { learned: 1 }, { strains: 0 }].every((n) => count(n) === 1) && count({}, { met: true }) === 1, 'regard, trust, deeds, ties, a death, a trade, a truth learned, a quarrel mended, a condition met');
  check(count({ regard: 'unfriendly' }) === 0 && count({ trust: 9 }) === 0 && count({ strains: 2 }) === 0, 'worse, or hardly better, does not');
  const f = await inn(); const id = await f.npc(MARET);
  await ask(f, [[10, 100]]);
  await adjustDisposition(f.characterId, id, 60, 'the cellar cleared');
  const yes = await ask(f, [[80, 100]]);
  check(yes.answer === 'yes' && yes.joined && yes.changed.length > 0, `asked again when she thinks better of them, she may say yes (${yes.changed?.join('; ')})`);
  check((await dbAll('SELECT state FROM recruitment_asks WHERE npc_id = ? ORDER BY id', [id])).map((r) => r.state).join() === 'past,joined', 'the old answer is past, the new one stands');
});

await group('4. Conditions: kept, broken, run out', async () => {
  const f = await inn(); const id = await f.npc(MARET);
  const no = await ask(f, [[30, 100]]);
  const term = await dbGet('SELECT * FROM companion_terms WHERE npc_id = ?', [id]);
  check(no.answer === 'no_unless' && term.side === 'before' && term.state === 'open' && !no.joined, 'no, unless: the condition is on record and open');
  check(!(await R.mayAsk(f.characterId, id)).open, 'and while it is not met she is not asked again');
  await mark(f, 'COMPANION_TERMS', { Who: MARET, Id: term.id, How: 'kept', Why: 'the cellar is clear' });
  const yes = await ask(f, [[10, 100], [40, 100], [60, 100]], { Wants: 'a fair share, agreed before', Days: 10 });
  check(yes.answer === 'yes_if' && yes.joined, 'once it is met, no is not among the answers');
  const after = await dbGet("SELECT * FROM companion_terms WHERE npc_id = ? AND side = 'after'", [id]);
  check(after?.state === 'open' && after.due_day != null, 'the condition of the yes is on record, with its day');
  check((await S.standingLines(f.characterId)).some((l) => l.includes('came on a condition') && l.includes(`Id=${after.id}`)), 'and stands before the DM');
  await mark(f, 'COMPANION_TERMS', { Who: MARET, Id: after.id, How: 'broken', Why: 'they kept it all' });
  const s = await S.standingOf(f.characterId, id);
  check(s.strains.length === 1 && s.strains[0].kind === 'terms' && s.strains[0].weight === 2, 'broken, it is a cause between them');
  const next = await mark(f, 'COMPANION_TERMS', { Who: MARET, Terms: 'word sent to her sister', Days: 3 });
  await dbRun('UPDATE companion_terms SET due_day = -5 WHERE id = ?', [next.id]);
  check(await S.lapseTerms(f.characterId) === 1 && (await S.standingOf(f.characterId, id)).strains.length === 2 && await S.lapseTerms(f.characterId) === 0, 'a day that passes breaks it too, once');
  const { trust } = await Rec.regardOf(f.characterId, id);
  const kept = await mark(f, 'COMPANION_TERMS', { Who: MARET, Terms: 'a letter carried' });
  await mark(f, 'COMPANION_TERMS', { Who: MARET, Id: kept.id, How: 'kept' });
  check((await Rec.regardOf(f.characterId, id)).trust === trust + 5, 'kept, it is worth something');
});

await group('5. Whoever joins is the person who was met', async () => {
  const f = await inn({ level: 4 }); const id = await f.npc(MARET);
  await dbRun("UPDATE npcs SET occupation = 'guard', personality_trait_1 = 'blunt and warm', motivation = 'to find out who burned the mill at Harrow' WHERE id = ?", [id]);
  const yes = await ask(f, [[99, 100]]);
  const c = await dbGet('SELECT * FROM companions WHERE npc_id = ?', [id]);
  check(yes.joined && c.status === 'active' && c.progression_type === 'class_based' && !!c.companion_class, `she has the class her trade makes her (${c.companion_class} ${c.companion_level})`);
  check(c.companion_level < 3 || !!c.companion_subclass, `and a way of her own, at a level that has one (${c.companion_subclass})`);
  check((await G.goalOf(f.characterId, id)).goal === 'to find out who burned the mill at Harrow', 'her goal is the one she had');
  check((await ask(f, [[99, 100]])).success === false, 'she is not asked again while she is with them');
  check((await companyLines(f.characterId, { sessionId: f.sessionId })).some((l) => l.includes(`${MARET} joined the company this session`)), 'the DM knows her at once');
  const busy = await inn(); await fight(busy, ['Bandit']);
  check((await ask(busy, [[99, 100]])).success === false, 'nobody is recruited in a fight');
  const dead = await inn(); await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [await dead.npc(MARET)]);
  check((await ask(dead, [[99, 100]])).success === false, 'nor the dead');
});

await group('6. An offer brings nobody along until the player answers', async () => {
  const f = await inn(); const id = await f.npc(MARET);
  const o = await mark(f, 'NPC_WANTS_TO_JOIN', { Name: MARET, Reason: 'nothing holds her here now' });
  check(o.success && !(await dbGet('SELECT 1 FROM companions WHERE npc_id = ?', [id])), 'an offer is on record, and she is not in the company');
  check((await mark(f, 'NPC_WANTS_TO_JOIN', { Name: MARET, Reason: 'still nothing' })).success === false, 'offered once');
  const yes = await ask(f, []);
  check(yes.joined && yes.answer === 'yes' && (await dbGet('SELECT roll FROM recruitment_asks WHERE npc_id = ? ORDER BY id DESC', [id])).roll === null, 'the player takes it up: no die');
});

await group('7. No cap', async () => {
  const names = Array.from({ length: 16 }, (_, i) => `Mate${String.fromCharCode(65 + i)} Vale`);
  const f = await world({ places: [{ name: 'The Muster', type: 'town', people: names, main: true }] });
  for (const n of names) await withFaces([[99, 100]], () => mark(f, 'RECRUIT_ASK', { Person: n, Holds: 'little', Wants: 'a share' }, { action: `${n}, join us.` }));
  check((await Rec.companyOf(f.characterId, ['active'])).length === 16, 'sixteen are asked, sixteen travel');
  check((await View.companyForPlayer(f.characterId)).length === 16, 'and every one is on the page');
  const lines = await companyLines(f.characterId, { sessionId: f.sessionId });
  check(names.every((n) => lines.some((l) => l.includes(n))), 'and before the DM');
  check(new Set((await dbAll('SELECT goal FROM companion_goals WHERE character_id = ?', [f.characterId])).map((r) => r.goal)).size === 16, 'no two of them want the same thing');
});

const SHOWN = 'Wren sits apart from the fire and answers you in one word, eyes on the road.';
const sign = (f) => mark(f, 'COMPANION_SIGN', { Who: 'Wren', What: 'sits apart from the fire and answers in one word' }, { narrative: SHOWN });

await group('8. Leaving: cause, signs the player was shown, and never in a fight', async () => {
  const f = await inn(); const w = await companion(f, 'Wren'); await said(f, 'We burn it all.');
  const go = (how = 'leaves', o = {}) => mark(f, 'COMPANION_LEAVES', { Who: 'Wren', How: how, Why: 'she has had enough of it', ...o });
  check(/no cause on record/.test((await go()).reason), 'nobody goes for no reason');
  check((await sign(f)).success === false, 'and a sign of nothing is not a sign');
  const burned = { Who: 'Wren', Cause: 'the player burned the granary with people inside', Kind: 'values', Weight: 'grave' };
  await mark(f, 'COMPANION_STRAIN', burned);
  check((await mark(f, 'COMPANION_STRAIN', { ...burned, Cause: 'the player burned the granary with the people inside' })).success === false, 'one cause is written once');
  check(/not yet enough/.test((await go()).reason), 'one thing, however grave, is not enough by itself');
  await mark(f, 'COMPANION_STRAIN', { Who: 'Wren', Cause: 'the player lied to Wren about the ransom letter', Kind: 'treatment', Weight: 'serious' });
  check(/not been shown enough.*0 of 2/.test((await go()).reason), 'cause enough and nothing shown: she stays');
  check(/COMPANION_SIGN/.test(await S.signDirective(f.characterId, f.sessionId)), 'and the DM is told what of it to show');
  check((await mark(f, 'COMPANION_SIGN', { Who: 'Wren', What: 'throws her cup into the flames' }, { narrative: SHOWN })).success === false, 'a sign the player did not read does not count');
  const seen = await S.signDirective(f.characterId, f.sessionId, [999999]);
  check(/COMPANION_SIGN/.test(seen) && !/granary|ransom/.test(seen), "on somebody else's turn it can be seen on her, and why is not on the page");
  check((await mark(f, 'COMPANION_SIGN', { Who: 'Wren', What: 'kept a cold distance by the fire all evening' }, { narrative: SHOWN })).shown === 1, "the first counts, when the engine asked for one, in the DM's own summing up");
  check((await sign(f)).success === false && await S.signDirective(f.characterId, f.sessionId) === '', 'the same evening is one sign, however often told');
  await pass(f);
  check((await go()).success === false, 'one sign is not enough');
  check((await sign(f)).shown === 2, 'later, a second');
  const b = await fight(f, ['Bandit']);
  check(/a fight is on/.test((await go()).reason) && /a fight is on/.test((await go('betrays')).reason) && (await go('sent', { Because: 'burn it all' })).success === false, 'in a fight nobody leaves, turns, or is sent');
  check(await S.signDirective(f.characterId, f.sessionId) === '', 'and nothing of it is brought up there');
  await b.over(); await dbRun("UPDATE combat_enemies SET status = 'dead' WHERE session_id = ?", [f.sessionId]);
  const gone = await go('leaves', { Where: 'Harrow Cellar' });
  check(gone.success && (await w.row()).status === 'departed' && (await w.row()).whereabouts === 'Harrow Cellar', 'then she goes, and the record says where');
  check(Number((await dbGet('SELECT place_id FROM chapter_people WHERE npc_id = ?', [w.npc]))?.place_id) === Number(f.places['Harrow Cellar']?.id ?? f.places['Harrow Cellar']), 'a person of the chapter, to be found there');
  check((await S.standingLines(f.characterId)).some((l) => /Wren travelled with the player and has left/.test(l)), 'and the DM does not forget her');
  check((await R.mayAsk(f.characterId, w.npc)).open, 'she can be asked back');
  await w.set('gold_gp', 7);
  const r = await withFaces([[99, 100], [60, 100]], () => R.settleAsk({ ...f.ctx, npcId: w.npc, name: 'Wren', holds: 'her pride', wants: 'the truth from now on' }));
  check(r.joined && r.answer === 'yes_if' && (await w.row()).status === 'active' && (await w.row()).gold_gp === 7 && (await dbAll('SELECT 1 FROM companions WHERE npc_id = ?', [w.npc])).length === 1, 'and comes back as the same companion, but not freely');
});

await group('9. Closer is slower; talking it through takes it away', async () => {
  const f = await inn(); const w = await companion(f, 'Wren');
  const need = async () => { const s = await S.standingOf(f.characterId, w.npc); return `${s.needWeight}/${s.needSigns}`; };
  const plain = await need();
  await adjustDisposition(f.characterId, w.npc, 40, 'x'); const friend = await need();
  await adjustDisposition(f.characterId, w.npc, 60, 'x'); const devoted = await need();
  check(plain === '4/2' && friend === '5/3' && devoted === '6/4', `a friend needs more cause and more warning, the devoted more still (${plain}, ${friend}, ${devoted})`);
  const id = await S.addStrain({ characterId: f.characterId, npcId: w.npc, kind: 'treatment', cause: 'the player laughed at her brother', weight: 2 });
  await said(f, 'Wren'); await sign(f);
  await said(f, 'I am sorry I laughed at your brother, Wren. It was cruel.');
  check((await mark(f, 'COMPANION_STRAIN', { Who: 'Wren', Do: 'eased', Id: id, How: 'she just feels better about everything' })).success === false, "it is not put right by the DM's good will");
  check((await mark(f, 'COMPANION_STRAIN', { Who: 'Wren', Do: 'eased', Id: id, How: 'sorry I laughed at your brother' })).eased, 'it is by what the player said');
  await mark(f, 'COMPANION_STRAIN', { Who: 'Wren', Cause: 'the player laughed about her brother before the whole inn', Kind: 'treatment', Weight: 'light' });
  check((await mark(f, 'COMPANION_STRAIN', { Who: 'Wren', Do: 'eased', How: 'apologized sincerely for having laughed about her brother' })).eased, "or by the DM's account of it, when it is about the same thing");
  check((await dbGet('SELECT state FROM companion_signs WHERE npc_id = ?', [w.npc])).state === 'past', 'and the count of signs begins again');
  for (const [trait, kind] of [['blunt as a hammer', 'blunt'], ['proud', 'proud'], ['nervous', 'frightened'], ['quiet', 'quiet'], ['', 'quiet']]) check(Rec.kindOf({ personality_trait_1: trait }) === kind && S.signFor(kind, 0, 2) !== S.signFor(kind, 1, 2), `${trait || 'nothing said'}: ${kind}, and plainer the second time`);
});

await group('10. Betrayal, being sent away, a promise broken', async () => {
  const f = await inn(); const w = await companion(f, 'Wren'); await said(f, 'hm');
  const betray = () => mark(f, 'COMPANION_LEAVES', { Who: 'Wren', How: 'betrays', Why: 'the Guild called' });
  check(/no such purpose/.test((await betray()).reason), 'nobody turns traitor out of nowhere');
  await dbRun("UPDATE npcs SET complexity_tier = 'deep', hidden_agenda = ? WHERE id = ?", [JSON.stringify({ description: 'She reports to the smugglers.' }), w.npc]);
  check(/has been there for the player to see/.test((await betray()).reason), 'and not with nothing to have noticed');
  const told = await companyLines(f.characterId, { sessionId: f.sessionId });
  check(/Wren has a purpose of their own/.test(told) && !/smugglers/i.test(told), 'the DM is told there is a purpose, and never what it is');
  check((await sign(f)).about === 'agenda' && (await S.standingOf(f.characterId, w.npc)).signs.length === 0, 'something of it is shown, which is no step towards her walking out');
  check((await betray()).success, 'then it can come');
  const x = await inn(); const o = await companion(x, 'Oren'); await said(x, 'hm');
  const send = () => mark(x, 'COMPANION_LEAVES', { Who: 'Oren', How: 'sent', Because: 'Go home, Oren' });
  check(/has not told Oren to go/.test((await send()).reason), 'nobody is sent away by words the player did not say');
  await said(x, 'Go home, Oren. This is no road for you.');
  check((await send()).success && (await o.row()).status === 'departed', "by the player's own words, at once");
  check(Number((await dbGet('SELECT place_id FROM chapter_people WHERE npc_id = ?', [o.npc])).place_id) === Number((await dbGet('SELECT current_place_id AS p FROM campaign_chapters WHERE id = ?', [x.chapterId])).p), 'with nowhere named, he is where the party left him');
  const p = await inn(); const q = await companion(p, 'Quill');
  await S.strainFromPromise(p.characterId, q.npc, 'to carry the letter', 'major');
  check((await S.standingOf(p.characterId, q.npc)).strains[0].weight === 3 && await S.strainFromPromise(p.characterId, await p.npc(MARET), 'to fix the door') === null, 'a promise broken to one of them is a cause; to somebody else, their own affair');
});

await group('11. What the DM writes of a departure, before the player reads it', async () => {
  const f = await inn(); await companion(f, 'Wren'); await said(f, 'hm');
  const read = (reply) => S.departureRefused({ ...f.ctx, reply, action: 'hm' });
  check(/no cause on record/.test(await read('Wren shoulders her pack and leaves the party for good.')), 'told as gone, with nothing behind it: written again');
  check(/no cause on record/.test(await read('Wren nods. [COMPANION_LEAVES: Who="Wren" How="leaves" Why="bored"]')), 'by a marker too');
  check(await read('Wren leaves the table to fetch water, and is back in a moment.') === null, 'leaving the table is not leaving');
  check(S.withoutDepartures('The arrow strikes. Wren abandons the party. The bandit grins.', [{ name: 'Wren' }]) === 'The arrow strikes. The bandit grins.', 'in a fight the sentence is taken out');
});

await group('12. Running from a fight is not leaving', async () => {
  const f = await inn(); const w = await companion(f, 'Wren'); const b = await fight(f, ['Bandit']);
  await facts.changeFacts(f.sessionId, b.seq, (x) => { x.left = { ...(x.left || {}), Wren: 'fled' }; });
  check((await w.row()).status === 'active' && !(await dbGet('SELECT 1 FROM companion_strains WHERE npc_id = ?', [w.npc])), 'she broke and ran: of the company still, and no grievance written');
  check((await facts.combatants(f.sessionId, b.seq)).find((c) => c.name === 'Wren')?.state === 'fled', 'and is out of this fight');
});

await group('13. Dying: every face of the die', async () => {
  const f = await inn();
  const save = async (die, cols = {}) => {
    const c = await companion(f, `Bram${f.comps.length}`, { hp: 0, death_save_successes: 0, death_save_failures: 0, ...cols });
    return { r: await Dth.rollCompanionDeathSave(c.id, { sessionId: f.sessionId, die }), row: await c.row(), c };
  };
  const twenty = await save(20, { death_save_failures: 2 });
  check(twenty.r.outcome === 'revived' && twenty.row.companion_current_hp === 1 && twenty.row.death_save_failures === 0 && !twenty.row.exhaustion_level, 'a 20: awake with 1 hit point, and not exhausted for it');
  const one = await save(1);
  check(one.r.outcome === 'critical_failure' && one.row.death_save_failures === 2, 'a 1 counts twice');
  check((await save(10)).row.death_save_successes === 1 && (await save(9)).row.death_save_failures === 1, '10 holds, 9 does not');
  const third = await save(15, { death_save_successes: 2 });
  check(third.r.stabilised && third.row.death_save_successes === 3 && third.row.stable_recover_at != null, 'three made: stable, and coming round in hours');
  check(await Dth.rollCompanionDeathSave(third.c.id, { die: 1 }) === null, 'the stable roll no more');
  check(await Dth.rollCompanionDeathSave((await companion(f, 'Well')).id, { die: 1 }) === null, 'nor the hale');
});

await group('14. The one roll between a companion and death', async () => {
  const f = await inn();
  const last = async (die, faces, cols = {}) => {
    const c = await companion(f, `Ivo${f.comps.length}`, { hp: 0, death_save_successes: 0, death_save_failures: 2, gold_gp: 9, equipment: JSON.stringify({ mainHand: { name: 'Longsword' }, armor: { name: 'Leather Armor' } }), ...cols });
    const r = await withFaces(faces, () => Dth.rollCompanionDeathSave(c.id, { sessionId: f.sessionId, die }));
    return { c, r, row: await c.row() };
  };
  const saved = await last(5, [[10, 100]]);
  check(saved.r.outcome === 'saved' && saved.r.savedFromDeath.savior.name === (await f.pc()).name && saved.row.status === 'active', '10 in 100: the hero, on their feet, gets there');
  check(saved.row.companion_current_hp === 0 && saved.row.death_save_successes === 3 && saved.row.death_save_failures === 0 && !saved.row.exhaustion_level, 'alive at 0 hit points, no exhaustion');
  check(saved.row.gold_gp === 0 && !safeParse(saved.row.equipment).mainHand && safeParse(saved.row.equipment).armor.name === 'Leather Armor', 'arms and coin stay where they fell; the armor on their back does not');
  check((await B.deathLines(f.characterId)).some((l) => /owes .* their life/.test(l)), 'and a life is owed');
  check(await Dth.companionLastChance(saved.c.id, f.sessionId) === null, 'one roll each, each fight');
  const lost = await last(5, [[11, 100]]);
  check(lost.r.died && lost.row.status === 'deceased' && !!lost.row.death_stamp, '11 in 100: dead, and on record');
  check((await last(1, [[100, 100]], { death_save_failures: 1 })).r.died, 'a 1 on the second failure is the third');
  await dbRun('UPDATE characters SET current_hp = 0 WHERE id = ?', [f.characterId]);
  const alone = await last(5, [[1, 100], [1, 100], [1, 100]]);
  check(alone.r.savedFromDeath ? alone.r.savedFromDeath.savior.kind !== 'hero' : alone.r.died, `with the hero down it is somebody who could be there, or nobody (${alone.r.savedFromDeath?.savior.name || 'nobody'})`);
});

await group('15. A blow at 0, and the whole party down', async () => {
  const downed = async (name) => { const f = await inn(); const c = await companion(f, name, { hp: 0, death_save_successes: 0, death_save_failures: 2 }); await fight(f, ['Bandit']); return { f, c }; };
  const { c } = await downed('Bram');
  const blow = await withFaces([[100, 100]], () => applyCompanionDamage(c.id, 3, { source: 'a blow' }));
  check(!blow.savedFromDeath && (await c.row()).status === 'deceased', 'a blow at 0 is a failure, and the third one kills when nobody comes');
  const { c: d } = await downed('Dara');
  const kept = await withFaces([[1, 100]], () => applyCompanionDamage(d.id, 3, { source: 'a blow' }));
  check(!!kept.savedFromDeath && (await d.row()).status === 'active', 'and does not when somebody does');
  const { f: h, c: e } = await downed('Edda');
  const gone = await companion(h, 'Gone', { hp: 0, death_save_failures: 3, status: 'deceased' });
  await dbRun('UPDATE characters SET current_hp = 0 WHERE id = ?', [h.characterId]);
  await withFaces(Array(6).fill([100, 100]), () => D.checkRunningFight(h.sessionId, h.characterId));
  check((await dbGet('SELECT COUNT(*) AS n FROM last_chance_rolls WHERE session_id = ?', [h.sessionId])).n === 1, "with the whole party down, the party's one roll is made");
  check(await Dth.companionLastChance(e.id, h.sessionId) === null, "when the party's own roll was made for them there is no second");
  check((await gone.row()).status === 'deceased', 'and it calls nobody back who was dead already');
});

await group('16. The body, their things, who they go to, who grieves', async () => {
  const f = await inn(); const w = await companion(f, 'Wren', { inventory: JSON.stringify([{ name: 'Lute', quantity: 1 }]) }); await companion(f, 'Osk');
  await dbRun("UPDATE characters SET current_location = 'The Tilted Cup', inventory = '[]' WHERE id = ?", [f.characterId]);
  await mark(f, 'TIE', { Who: 'Wren', With: MARET, Kind: 'married', Do: 'begins', Why: 'wed last spring' });
  await S.addTerm({ characterId: f.characterId, npcId: w.npc, side: 'after', text: 'a share of it all' });
  await dbRun('UPDATE companions SET companion_current_hp = 0, death_save_failures = 3 WHERE id = ?', [w.id]);
  await Dth.stampCompanionDeath(w.id, { cause: 'a crossbow bolt' });
  await Dth.stampCompanionDeath(w.id, { cause: 'again' });
  const rows = await dbAll('SELECT * FROM companion_deaths WHERE companion_id = ?', [w.id]);
  check(rows.length === 1 && rows[0].cause === 'a crossbow bolt' && rows[0].place === 'The Tilted Cup' && rows[0].body === 'where they fell', 'one death, one record: how, where, and where the body lies');
  const grievers = safeParse(rows[0].grievers_json, []).map((g) => g.name);
  check(rows[0].heir === MARET && grievers.includes(MARET) && grievers.includes('Osk'), `her things go to the one she married, and those who grieve are named (${grievers.join(', ')})`);
  check((await dbGet('SELECT lifecycle_status AS s FROM npcs WHERE id = ?', [w.npc])).s === 'deceased', 'dead everywhere');
  check((await T.tiesOf(f.characterId, w.npc)).length === 0 && (await dbGet('SELECT state FROM companion_terms WHERE npc_id = ?', [w.npc])).state === 'past', 'what stood between them has ended');
  const has = async () => (await packOf(f.characterId)).some((i) => i.name === 'Lute');
  const body = (o) => mark(f, 'BODY', { Who: 'Wren', ...o });
  check((await body({ Do: 'take' })).success && await has(), 'the player takes her things up');
  check((await body({ Do: 'take' })).success === false, 'once');
  check((await body({ Do: 'pass' })).to === MARET && !await has(), 'and hands them to whoever they go to');
  await body({ Do: 'carry' });
  check((await B.deathLines(f.characterId)).some((l) => l.includes('carries the body')), 'the body travels with them');
  check((await body({ Do: 'bury', Where: 'under the ash tree' })).place === 'under the ash tree', 'and can be buried');
  check((await mark(f, 'BODY', { Who: 'Osk', Do: 'bury' })).success === false, 'the living cannot');
});

await group('17. Raising a companion is asked, paid for, and possible only where somebody can', async () => {
  const f = await inn(); const w = await companion(f, 'Wren', { hp: 0, death_save_failures: 3 });
  await dbRun("UPDATE characters SET inventory = '[]', gold_gp = 0 WHERE id = ?", [f.characterId]);
  await said(f, 'Please, raise her. I will pay what you ask.');
  await Dth.stampCompanionDeath(w.id, { cause: 'a fall' });
  await mark(f, 'BODY', { Who: 'Wren', Do: 'carry' });
  const raise = (o = {}) => mark(f, 'RAISE_THE_DEAD', { Who: 'Wren', Choice: 'cast', Payment: 'gold', Gold: 100, Because: 'I will pay what you ask', ...o });
  const no = await raise();
  check(no.success === false && (await w.row()).status === 'deceased', `with nobody able, no diamond and no coin it is not done (${no.reason})`);
  check((await raise({ Because: 'I give you my soul' })).success === false, 'nor on words the player did not say');
});

await group('18. Called away by their own quest: shown first, not talked out of, never in a fight, and back after', async () => {
  const f = await inn(); const id = await f.npc(MARET);
  await dbRun("UPDATE npcs SET motivation = 'to find out who burned the mill at Harrow' WHERE id = ?", [id]);
  await ask(f, [[99, 100]]); await said(f, 'We go on.');
  const goal = (o) => mark(f, 'COMPANION_GOAL', { Who: MARET, ...o });
  const go = () => mark(f, 'COMPANION_LEAVES', { Who: MARET, How: 'quest' });
  check(/nothing on record is calling/.test((await go()).reason), 'nothing calls her until the story does');
  check((await goal({ Do: 'calls', Why: 'word came that the burner is at Nashkel' })).success, 'the call is on record');
  check((await goal({ Do: 'outgrown', Why: 'the player talked her round' })).success === false && (await goal({ Do: 'blocked', Why: 'the player asked her to stay' })).success === false, 'talk does not turn it');
  check(/0 of 2/.test((await go()).reason), 'nothing shown yet: she stays');
  const due = await S.signDirective(f.characterId, f.sessionId);
  check(/calling them away/.test(due) && /not named here/.test(due), 'the DM is told to show it, without naming what for');
  const SEEN = 'Maret Holt checks her pack straps and asks how far Nashkel lies.';
  const show = () => mark(f, 'COMPANION_SIGN', { Who: MARET, What: 'checks her pack straps and asks how far Nashkel lies' }, { narrative: SEEN });
  check((await show()).about === 'quest' && (await show()).success === false, 'one sign, and the same moment is not two');
  await pass(f);
  check((await show()).shown === 2, 'later, a second');
  const busy = await fight(f, ['Bandit']);
  check(/fight is on/.test((await go()).reason), 'never in the middle of a fight');
  await busy.over();
  check((await S.standingLines(f.characterId)).some((l) => l.includes('How="quest"')), 'the DM is told she may go');
  const gone = await go();
  check(gone.success && gone.how === 'quest', 'and she goes, with no grievance at all');
  const row = await dbGet('SELECT * FROM companions WHERE npc_id = ?', [id]);
  check(row.status === 'departed' && row.dismissed_reason === 'left to see to something of their own', 'what calls her is not written where the player reads');
  const early = await ask(f, [[99, 100]]);
  check(!early.joined && /cannot come yet/.test(early.tell.plain), 'she cannot be had back before it is seen to');
  check((await S.standingLines(f.characterId)).some((l) => l.includes('can come back once it is done')), 'and the DM knows how that ends');
  check((await goal({ Do: 'achieved', Why: 'the burner answered for it at Nashkel' })).success, 'it is seen to, away from the party');
  const back = await ask(f, [[99, 100]]);
  check(back.joined && (await dbGet('SELECT status FROM companions WHERE npc_id = ?', [id])).status === 'active', 'and she can come back');
  await goal({ Do: 'calls', Why: 'her sister wrote from Beregost' }); await said(f, 'Go home, Maret.');
  await mark(f, 'COMPANION_LEAVES', { Who: MARET, How: 'sent', Because: 'Go home, Maret' });
  check((await R.mayAsk(f.characterId, id)).open, 'sent away by the player is not gone on her own quest: she can be asked');
});

await group('19. Where the die falls shades the answer, and no die is thrown unasked', async () => {
  for (const a of ['no', 'no_unless', 'yes_if', 'yes']) {
    const top = R.BANDS.find(([, x]) => x === a)[0];
    check(new Set([top - 24, top - 12, top].map((d) => R.shadeOf(d, a))).size === 3, `three ways of saying ${a}`);
  }
  check(R.shadeOf(null, 'yes') === '' && R.shadeOf(90, 'no') === '', 'no die, or one that does not match, shades nothing');
  const f = await inn(); const id = await f.npc(MARET);
  const unasked = await mark(f, 'RECRUIT_ASK', { Person: MARET, Holds: 'the inn', Wants: 'a share' }, { action: 'What do you have to drink?' });
  check(unasked.success === false && !(await dbGet('SELECT 1 FROM recruitment_asks WHERE npc_id = ?', [id])), 'nobody asked and nobody offered: nothing is rolled');
  const hard = await ask(f, [[1, 100]]);
  check(/firmly/.test(hard.tell.what) && !/firmly|\d/.test(hard.tell.plain), 'the DM is told how; the player is not told the die');
  check(/firmly/.test((await ask(f, [])).tell.what), 'and asked again, it is said the same way');
});

finish();

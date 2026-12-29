/**
 * companions-systems-review (docs/pm/companions-systems-review/BRIEF.md, Zach 2026-12-28), part two: love and
 * family, what they want for themselves, how they grow, and the markers. Joining, leaving and dying are in
 * companions-systems.test.js.
 *
 * Run: npm test companions-lives
 */
import express from 'express';
import { check, companion, dbAll, dbGet, dbRun, finish, group, safeParse, svc } from './helpers/reviewFight.js';
import { MARET, inn, mark, said } from './helpers/companyWorld.js';

const T = await svc('tieService');
const G = await svc('companionGoalService');
const V = await svc('companionLevelService');
const View = await svc('companionViewService');
const { adjustDisposition } = await svc('npcRelationshipService');
for (const s of ['recruitmentService', 'companionStayService', 'companionBodyService']) await svc(s);

await group('1. Love: both willing, one marriage at a time, on record with who knows', async () => {
  const f = await inn(); const w = await companion(f, 'Wren'); const o = await companion(f, 'Osk');
  await said(f, 'Wren, would you walk out with me tonight?');
  const tie = (parsed) => mark(f, 'TIE', parsed);
  check((await tie({ Who: 'Wren', With: 'Player', Kind: 'attraction', Do: 'begins' })).success, 'somebody can be drawn to the hero');
  check((await T.tieLines(f.characterId)).some((l) => l.includes('THE PLAYER DOES NOT KNOW THIS')) && (await T.tiesKnownToPlayer(f.characterId)).length === 0, 'and the player is not told');
  check((await tie({ Who: 'Player', With: 'Wren', Kind: 'courting', Do: 'begins', Because: 'I love you, Wren' })).success === false, 'nobody says it for the player');
  check((await tie({ Who: 'Player', With: 'Wren', Kind: 'courting', Do: 'begins', Because: 'walk out with me tonight', Private: true })).success, "the player's own words, and she is willing");
  check((await dbGet("SELECT state FROM relationship_ties WHERE kind = 'attraction' AND character_id = ?", [f.characterId])).state !== 'open', 'the one became the other');
  check((await T.tiesKnownToPlayer(f.characterId)).length === 1 && (await T.tieLines(f.characterId)).some((l) => l.includes('nobody else knows')), 'known to the two of them');
  check((await T.tieLines(f.characterId, { voices: [o.npc] })).every((l) => !l.includes('courting')) && (await T.tieLines(f.characterId, { voices: [w.npc] })).some((l) => l.includes('courting')), 'and what is between two is not on a third one\'s page');
  await tie({ Who: 'Player', With: 'Osk', Kind: 'courting', Do: 'refused', Why: 'he loves somebody at home' });
  check((await T.tieLines(f.characterId)).some((l) => l.includes('refused')), 'a refusal stands');
  await adjustDisposition(f.characterId, o.npc, -90, 'x');
  check((await tie({ Who: 'Player', With: 'Osk', Kind: 'partners', Do: 'begins', Because: 'walk out with me tonight' })).success === false, 'nobody who hates them is theirs');
  await said(f, 'Marry me, Wren.');
  check((await tie({ Who: 'Player', With: 'Wren', Kind: 'married', Do: 'begins', Because: 'Marry me, Wren' })).success && (await f.pc()).next_of_kin === 'Wren', 'a marriage, and next of kin');
  await said(f, 'Marry me, Maret.');
  const wed = () => tie({ Who: 'Player', With: MARET, Kind: 'married', Do: 'begins', Because: 'Marry me, Maret' });
  const second = await wed();
  check(second.success === false && /married to Wren/.test(second.reason), 'no second while the first stands');
  await tie({ Who: 'Player', With: 'Wren', Kind: 'married', Do: 'ends', Why: 'they parted in Harrow' });
  check(!(await f.pc()).next_of_kin, 'an end, on record, and no longer next of kin');
  check((await wed()).success, 'then a second can be');
  const kid = await companion(f, 'Pip'); await dbRun("UPDATE npcs SET age = '15' WHERE id = ?", [kid.npc]);
  check(/not grown/.test((await tie({ Who: 'Wren', With: 'Pip', Kind: 'attraction', Do: 'begins' })).reason), 'never with a child, by anybody');
  check((await tie({ Who: 'Pip', With: 'Osk', Kind: 'kin', Detail: 'brothers', Do: 'begins' })).success, 'kin are kin at any age');
  check((await tie({ Who: 'Wren', With: 'Osk', Kind: 'partners', Do: 'begins' })).success, 'and two of the company can find each other');
  void w;
});

await group('2. Children: expected, born, taken in, raised', async () => {
  const f = await inn(); await companion(f, 'Wren'); await said(f, 'I want this child with you, Wren.');
  const child = (p) => mark(f, 'CHILD', p);
  check((await child({ Do: 'born', Parent: 'Wren', Name: 'Tam' })).success === false, 'no birth without a child expected');
  check((await child({ Do: 'expected', Parent: 'Wren', Other: 'Player', Because: 'surprise' })).success === false, "the hero is a parent by the player's word");
  check((await child({ Do: 'expected', Parent: 'Wren', Other: 'Player', Because: 'I want this child with you' })).success, 'expected, with its day');
  check((await child({ Do: 'born', Parent: 'Wren', Name: 'Tam' })).success === false, 'not born next week');
  await dbRun('UPDATE children SET due_day = -1 WHERE character_id = ?', [f.characterId]);
  check((await child({ Do: 'born', Parent: 'Wren', Name: 'Tam', Raised_By: "Wren's mother" })).success, 'born when it is time');
  const row = await dbGet('SELECT * FROM children WHERE character_id = ?', [f.characterId]);
  check(row.state === 'living' && !!row.npc_id && (await T.tiesOf(f.characterId, row.npc_id)).length === 2, 'a person on record, kin to both');
  check((await T.tieLines(f.characterId)).some((l) => l.includes("Wren's mother")), 'and somebody raises them');
  await said(f, 'We will take the boy in.');
  check((await child({ Do: 'adopted', Parent: 'Player', Name: 'Jory', Because: 'take the boy in' })).success && (await T.childrenOf(f.characterId, 'pc')).length === 2, 'taken in');
});

await group('3. What they want: theirs, and learned only in play', async () => {
  const f = await inn(); const w = await companion(f, 'Wren');
  await dbRun("UPDATE npcs SET motivation = 'to bring her brother home from the salt mines' WHERE id = ?", [w.npc]);
  const g = await G.ensureGoal(f.characterId, w.npc);
  check(g.goal.includes('salt mines') && (await G.ensureGoal(f.characterId, w.npc)).id === g.id, 'one goal, their own where the record has it');
  check((await G.goalLines(f.characterId))[0].includes('THE PLAYER DOES NOT KNOW THIS') && (await G.goalsKnownToPlayer(f.characterId)).length === 0, 'the DM plays it; the player is not told');
  const page = await View.companionForPlayer(w.id);
  check(!page.goal && !JSON.stringify(page).includes('salt mines') && !['motivation', 'fear', 'secret', 'personal_goals', 'background_notes'].some((k) => k in page), 'nor is it on any page');
  const goal = (o, narrative = '', action = '') => mark(f, 'COMPANION_GOAL', { Who: 'Wren', ...o }, { narrative, action });
  check((await goal({ Do: 'told', What: 'my brother is in the salt mines' }, 'Wren shrugs.')).success === false, 'a marker alone teaches nobody');
  const leak = await G.readForGoals(f.characterId, 'Wren stares north. She means to bring her brother home from the salt mines.');
  check(leak.leaks.length === 1 && leak.confided.length === 0, 'narration that tells it is a leak');
  check(!/salt mines/.test(G.withoutGoals('Wren stares north. She means to bring her brother home from the salt mines. The wind rises.', leak.leaks)), 'and is taken out if it must be');
  check((await G.readForGoals(f.characterId, 'Wren walks ahead, quicker than she needs to.')).leaks.length === 0, 'what she does is no leak');
  check((await G.readForGoals(f.characterId, 'Wren is out of earshot. "She wants to bring her brother home from the salt mines," says Maret.')).leaks.length === 1, 'nobody else can say what they were never told');
  const osk = await companion(f, 'Osk');
  check((await G.goalLines(f.characterId, { voices: [osk.npc] })).every((l) => !l.includes('salt mines')) && (await G.goalLines(f.characterId, { voices: [w.npc] })).some((l) => l.includes('salt mines')), "on somebody else's turn it is not on the page, and on hers it is");
  const told = await G.readForGoals(f.characterId, 'Wren looks at the fire. "My brother is in the salt mines. I mean to bring him home."');
  check(told.leaks.length === 0 && told.confided.length === 1, 'said aloud by her it is a confidence');
  await G.noteConfided(f.characterId, told.confided);
  check((await G.goalsKnownToPlayer(f.characterId)).length === 1 && (await View.companionForPlayer(w.id)).goal === g.goal, 'known from then on, and on her page');
  check((await G.goalLines(f.characterId))[0].includes('The player knows it'), 'and it can be talked of');
  check((await goal({ Do: 'blocked', Why: 'the pass is snowed in' })).success && (await G.goalLines(f.characterId))[0].includes('snowed in'), 'blocked, and still wanted');
  check((await goal({ Do: 'achieved', Why: 'he is home', New: 'to open a school with him' })).success, 'got');
  const next = await G.goalOf(f.characterId, w.npc);
  check(next.goal === 'to open a school with him' && !G.knownBy(next), 'and wants something new, which nobody knows');
});

await group('4. How they grow: by their own choice, and why', async () => {
  const options = [{ name: 'Champion', description: 'raw strength and steel' }, { name: 'Battle Master', description: 'tactics, maneuvers and study of war' }];
  const person = { occupation: 'student of war and tactics' }; const draw = (l) => l[0];
  const own = V.chooseSubclass({ options, person, advice: 'be a champion', regard: 'neutral', draw });
  check(own.subclass === 'Battle Master' && own.advised && !own.heeded, "a stranger's word does not outweigh who they are");
  check(V.chooseSubclass({ options, person, advice: 'be a champion', regard: 'devoted', draw }).heeded, 'somebody devoted takes it');
  const scores = { str: 16, dex: 14, con: 15, int: 8, wis: 10, cha: 10 }; const priorities = ['str', 'con', 'dex', 'wis', 'cha', 'int'];
  check(V.chooseAbility({ scores, priorities, advice: '', regard: 'neutral' }).increases.str === 2, 'their own strength, when nobody has said a word');
  check(V.chooseAbility({ scores, priorities, advice: 'work on your toughness', regard: 'friendly' }).heeded, 'sensible advice is taken');
  check(V.chooseClass({ own: 'Fighter', scores, advice: 'learn to be a rogue', regard: 'allied' }).className === 'Rogue' && V.chooseClass({ own: 'Fighter', scores, advice: 'learn to be a rogue', regard: 'neutral' }).className === 'Fighter' && !V.chooseClass({ own: 'Fighter', scores, advice: 'learn to be a wizard', regard: 'devoted' }).heeded, 'another trade only from somebody they listen to, and with the gift for it');

  const f = await inn({ level: 4 }); const w = await companion(f, 'Wren', { level: 2, hp: 18, max: 18, progression_type: 'class_based', companion_experience: 2700 });
  await adjustDisposition(f.characterId, w.npc, 90, 'x');
  const advise = (action) => mark(f, 'COMPANION_ADVICE', { Who: 'Wren', Advice: 'work on your toughness' }, { action });
  check((await advise('hello')).success === false, 'advice is what the player said');
  check((await advise('Wren, if I were you I would work on your toughness.')).success, 'and is written down');
  check(V.adviceIn('"If I were you, Bram, I would work on being quicker on your feet. That is what will keep you alive."') && !V.adviceIn('I train with the sword until noon.') && !V.adviceIn('"You should come and eat, Bram."'), 'advice on growing is told from other talk');
  const o = await companion(f, 'Osk');
  const kept = await V.adviceUnmarked({ characterId: f.characterId, sessionId: f.sessionId, action: '"Osk, you should learn to pick a lock," I say.', handlerResults: [] });
  check(kept?.person === 'Osk' && !!(await dbGet("SELECT 1 AS ok FROM companion_advice WHERE npc_id = ? AND state = 'open'", [o.npc])), 'and is kept when the DM wrote nothing down');
  check(await V.adviceUnmarked({ characterId: f.characterId, sessionId: f.sessionId, action: 'You should learn to pick a lock.', handlerResults: [] }) === null, 'said to nobody in particular it is for nobody');
  const took = await V.settleCompanionLevels(f.characterId, {});
  const row = await w.row();
  check(took.length === 2 && row.companion_level === 4 && !!row.companion_subclass && row.companion_max_hp > 18, `two levels owed, two taken (${row.companion_subclass})`);
  check(safeParse(row.companion_ability_scores).con > 12, 'toughness, as she was told');
  const choice = await dbGet('SELECT * FROM companion_level_choices WHERE companion_id = ? ORDER BY id DESC', [w.id]);
  check(choice.heeded === 1 && /toughness/.test(choice.reason), 'with the reason, which names the advice');
  check((await V.settleCompanionLevels(f.characterId, {})).length === 0, 'and nothing is taken twice');
  check((await V.choicesTold(f.characterId, w.id)).length === 0, 'the page waits for the telling');
  check(/Wren/.test(await V.levelDirective(f.characterId, f.sessionId)), 'the DM is asked to tell it');
  await V.noteLevelTold(f.characterId, f.sessionId, 'Rain.');
  check((await V.choicesTold(f.characterId, w.id)).length === 0, 'a reply without her did not');
  await V.levelDirective(f.characterId, f.sessionId);
  await V.noteLevelTold(f.characterId, f.sessionId, 'Wren hefts the shield. "I took your word."');
  check((await View.companionForPlayer(w.id)).choices.length > 0, 'told, it is on her page');
});

await group('5. The account after the session: what the player saw and was told, and nothing else', async () => {
  const f = await inn(); const w = await companion(f, 'Wren'); const o = await companion(f, 'Osk');
  await dbRun("UPDATE npcs SET motivation = 'to bring her brother home from the salt mines' WHERE id = ?", [w.npc]);
  await dbRun("UPDATE npcs SET motivation = 'to find the captain who sold his crew' WHERE id = ?", [o.npc]);
  const g = await G.ensureGoal(f.characterId, w.npc); await G.ensureGoal(f.characterId, o.npc);
  await dbRun("UPDATE dm_sessions SET status = 'completed', start_time = datetime('now', '-1 hour'), end_time = datetime('now', '+1 hour') WHERE id = ?", [f.sessionId]);
  await dbRun('UPDATE companions SET recruited_session_id = ? WHERE id = ?', [f.sessionId, w.id]);
  await mark(f, 'TIE', { Who: 'Osk', With: 'Player', Kind: 'attraction', Do: 'begins' });
  await G.learnGoal(g, ['pc'], 'told in confidence');
  const { partWays } = await svc('companionStayService');
  await partWays({ characterId: f.characterId, companion: await dbGet('SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [o.id]), why: 'he went after the captain who sold his crew' });
  const { afterSession } = await svc('afterSessionService');
  const page = await afterSession(f.sessionId);
  check(page.company.joined.map((x) => x.name).join() === 'Wren' && page.company.left.map((x) => x.name).join() === 'Osk', 'who came and who went');
  check(page.company.learned.length === 1 && page.company.learned[0].goal.includes('salt mines'), 'what was confided');
  check(!/captain|sold his crew|drawn/i.test(JSON.stringify(page.company)), 'and neither the goal nor the feeling nobody told them of');
});

await group('6. Every marker has a schema and is never read by the player', async () => {
  const { MARKER_SCHEMAS } = await svc('markerSchemas'); const { stripMarkers } = await svc('markerStrip');
  const mine = ['RECRUIT_ASK', 'NPC_WANTS_TO_JOIN', 'COMPANION_TERMS', 'COMPANION_STRAIN', 'COMPANION_SIGN', 'COMPANION_LEAVES', 'COMPANION_GOAL', 'COMPANION_ADVICE', 'TIE', 'CHILD', 'BODY', 'RAISE_THE_DEAD'];
  check(mine.every((k) => MARKER_SCHEMAS[k]), 'a schema for each');
  check(mine.every((k) => stripMarkers(`Hm. [${k}: Who="Wren"]`).trim() === 'Hm.'), 'and each is stripped');
  check((await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('recruitment_asks','companion_terms','companion_strains','companion_signs','relationship_ties','children','companion_goals','companion_advice','companion_level_choices','companion_last_chances','companion_deaths')")).length === 11, 'and migration 149 made every table');
});

await group('7. Nothing unearned on any page, in the meeting, or in what is asked of a model for the player', async () => {
  const f = await inn(); const w = await companion(f, 'Wren'); await companion(f, 'Osk');
  await dbRun("UPDATE npcs SET motivation = 'to relight the lighthouse at Vorrun', secret = 'she let Vorrun burn', fear = 'the Vorrun tide', complexity_tier = 'deep', hidden_agenda = '{\"description\":\"Sells the road to the Blackwater men.\"}' WHERE id = ?", [w.npc]);
  await G.ensureGoal(f.characterId, w.npc);
  await adjustDisposition(f.characterId, w.npc, 20, 'x');
  await mark(f, 'TIE', { Who: 'Wren', With: 'Osk', Kind: 'courting', Do: 'begins', Why: 'a kiss behind the granary', Private: true });
  await dbRun("UPDATE relationship_ties SET known_json = json_array(a_who, b_who) WHERE character_id = ?", [f.characterId]);
  const S = await svc('companionStayService');
  await S.addStrain({ characterId: f.characterId, npcId: w.npc, kind: 'goal', cause: 'the party keeps going away from Vorrun', weight: 3 });
  const CANARY = /Vorrun|Blackwater|granary|courting/i;
  check(CANARY.test(await (await svc('companyLinesService')).companyLines(f.characterId, { sessionId: f.sessionId })), 'the DM has it, so there is something to find');
  check(!/Blackwater/.test(await (await svc('companyLinesService')).companyLines(f.characterId, { sessionId: f.sessionId })), 'but never what the agenda is');

  const app = express(); app.use(express.json());
  for (const [path, file] of [['companion', 'companion'], ['npc-relationship', 'npcRelationship'], ['npc', 'npc'], ['character', 'character'], ['table', 'tableTalk'], ['narrative-queue', 'narrativeQueue'], ['chronicle', 'chronicle']]) app.use(`/api/${path}`, (await import(`../server/routes/${file}.js`)).default);
  const server = await new Promise((r) => { const l = app.listen(0, '127.0.0.1', () => r(l)); });
  const c = f.characterId;
  for (const p of [`companion/character/${c}`, `companion/${w.id}`, `companion/${w.id}/progression`, `companion/${w.id}/conditions`, `companion/${w.id}/death-saves`, `companion/character/${c}/away`, 'npc/available/campaign',
    `npc-relationship/character/${c}`, `npc-relationship/character/${c}/with-npcs`, `npc-relationship/character/${c}/summary`, `npc-relationship/character/${c}/promises`, `character/${c}`, `character/${c}/campaign-notes`, `character/${c}/journal`, `table/${c}`, `narrative-queue/${c}`, `narrative-queue/${c}/history`, `chronicle/timeline/${c}?campaignId=${f.campaignId}`, `chronicle/campaign/${f.campaignId}`]) {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/${p}`); const body = await r.text();
    check(r.status === 200 && !CANARY.test(body), `${p.replace(/\d+/g, ':id')} (${r.status})`);
  }
  await new Promise((r) => server.close(r));
  const { tableFacts } = await svc('tableTalkService');
  check(!CANARY.test(await tableFacts(await f.pc(), f.campaignId)), 'the meeting before play');
  await dbRun("UPDATE dm_sessions SET status = 'completed', start_time = datetime('now', '-1 hour'), end_time = datetime('now', '+1 hour') WHERE id = ?", [f.sessionId]);
  const { afterSession } = await svc('afterSessionService');
  check(!CANARY.test(JSON.stringify(await afterSession(f.sessionId))), 'and the account after it');
});

finish();

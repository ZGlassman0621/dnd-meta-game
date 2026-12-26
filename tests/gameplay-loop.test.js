/**
 * The loop (docs/pm/gameplay-systems-review/BRIEF.md): Session 0, the Prelude, the meeting before
 * play, errands, roads of days, one long rest in 24 hours, jobs that do not wait, the page after a
 * session, the journal, and the past left as it was played.
 *
 * The DM's words are scripted: this shows what the engine does with them.
 *
 * Run: npm test gameplay-loop
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test gameplay-loop`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer } = await import('./helpers/llmHarness.js');
const { purgeFixtures } = await import('./helpers/purgeFixtures.js');
const { recallFixtures, HOME } = await import('./helpers/recallFixtures.js');
const { sideQuest, farPlace } = await import('./helpers/loopFixtures.js');

let passed = 0;
let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const group = async (t, fn) => {
  console.log(`\n=== ${t} ===`);
  try { await fn(); } catch (e) { check(false, `ran to the end (${e.stack?.split('\n').slice(0, 3).join(' ')})`); }
};

await initDatabase();
const llm = installLlmStub({ strict: false, fallback: 'The wind moves in the trees.' });
const server = await startTurnServer({ companions: true });
const C = await import('../server/services/campaignChapterService.js');
const L = await import('../server/services/campaignLedgerService.js');
const H = await import('../server/services/hookLifeService.js');
const E = await import('../server/services/errandService.js');
const J = await import('../server/services/journeyService.js');
const R = await import('../server/services/restTimeService.js');
const S = await import('../server/services/heroStoryService.js');
const T = await import('../server/services/tableTalkService.js');
const P = await import('../server/services/playedPreludeService.js');
const { advanceDays } = await import('../server/services/scheduleService.js');
const { fit } = await import('../server/services/outOfStoryVoice.js');
const made = [];
const fixtures = recallFixtures(made);
const TOWN = 'The small town';

async function start(prefix) {
  const f = await fixtures.fresh(prefix);
  f.turn = async (action, ...replies) => { llm.reset(); replies.forEach((r) => llm.reply(r)); return (await server.post(`/api/dm-session/${f.sessionId}/message`, { action })).body; };
  f.pc = () => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
  f.pack = async () => JSON.parse((await f.pc()).inventory || '[]');
  f.purse = async () => { const c = await f.pc(); return c.gold_gp * 100 + c.gold_sp * 10 + c.gold_cp; };
  f.hours = async () => { const c = await dbGet('SELECT current_day AS d, current_hour AS h FROM world_clock WHERE campaign_id = ?', [f.campaignId]); return c.d * 24 + c.h; };
  f.place = (name) => dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND name = ? ORDER BY id DESC', [f.campaignId, name]);
  f.at = async (name) => dbRun("UPDATE campaign_chapters SET current_place_id = ? WHERE campaign_id = ? AND status = 'current'", [(await f.place(name)).id, f.campaignId]);
  f.life = (id) => dbGet('SELECT * FROM hook_lives WHERE chapter_quest_id = ?', [id]);
  f.sent = () => llm.lastCall.messages.map((m) => m.content).join('\n');
  // Room for many days: only the group about the chapter's own trouble lets it run out.
  const steps = JSON.parse((await C.currentChapter(f.campaignId)).clock_steps_json);
  await dbRun('UPDATE campaign_chapters SET clock_steps_json = ? WHERE campaign_id = ?', [JSON.stringify([...steps, ...Array.from({ length: 80 }, () => steps.at(-1))]), f.campaignId]);
  await dbRun('UPDATE chapter_places SET offers_json = ? WHERE campaign_id = ? AND name = ?', [JSON.stringify({ inn: true, healer: true, shop: true, raises: 0, favor: false, band: 'forgiving' }), f.campaignId, TOWN]);
  return f;
}
/** No session yet: the character as they come from the creator. */
const unplayed = async (f) => { await dbRun('DELETE FROM dm_sessions WHERE character_id = ?', [f.characterId]); f.sessionId = null; };
const CHILD = { title: 'The missing child', beginning: 'Ilsa Venn\'s boy went into the woods and has not come back.' };
const JUDGED = (days, ...endings) => `[HOOK: Nature="urgent" Days=${days}]\n${endings.join('\n')}`;
const DIED = '[ENDING: Kind="expired" Chance="likely" What="The boy was found cold under the old oak, two nights too late."]';
const GUILD = '[ENDING: Kind="done_by_others" Chance="possible" Band="The Grey Lanterns" Band_Kind="guild" Known_For="finding people who are lost" What="The Grey Lanterns searched the woods and carried the boy home alive."]';
const STANDS = '[ENDING: Kind="stays_open" Chance="unlikely" What="The search still stands open, and Ilsa thinks bitterly of whoever promised and did not come."]';

try {
  await group('1. A job does not wait: expired, done by others, or still open', async () => {
    const f = await start('TEST_GL_HOOK');
    const q = await sideQuest(f, { ...CHILD, giver: 'Ilsa Venn', place: 'Beer Cellar' });
    await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
    await H.noteHooks(f.campaignId);
    check(!(await f.life(q)), 'a job nobody has spoken of yet has no life to run out');
    await L.syncLedger(f.campaignId);
    await H.noteHooks(f.campaignId);
    check((await f.life(q))?.ruled_by === 'judgment' && (await dbGet("SELECT ruled_by FROM hook_lives h JOIN chapter_quests q ON q.id = h.chapter_quest_id WHERE h.campaign_id = ? AND q.kind = 'main'", [f.campaignId]))?.ruled_by === 'chapter', 'once whoever asks has been met it has; the main job stays with the chapter\'s own trouble');
    let asked = '';
    await H.judgeHooks(f.campaignId, { ask: async (_, p) => { asked = p; return JUDGED(2, DIED, GUILD, STANDS); } });
    const life = await f.life(q);
    check(Number(life.next_day) === Number(life.offered_day) + 2 && life.nature === 'urgent', 'how long is the judgment\'s, for this job');
    check(!/They look into it|It is settled|difficulty|DC/.test(asked), 'the judgment is asked over what was said aloud, not over how the job was written to end');
    const band = await dbGet('SELECT * FROM other_bands WHERE campaign_id = ?', [f.campaignId]);
    check(band?.name === 'The Grey Lanterns' && band.kind === 'guild' && Number(band.since_day) === Number(life.offered_day), 'who else might do it is on record before they do anything');
    await advanceDays(1, { campaignId: f.campaignId });
    check((await f.life(q)).fate === 'open', 'before that day nothing has come of it');

    await dbRun('UPDATE hook_lives SET judged_json = ? WHERE id = ?', [JSON.stringify({ nature: 'urgent', days: 2, endings: JSON.parse(life.judged_json).endings.filter((e) => e.kind === 'expired') }), life.id]);
    await f.at(TOWN); await f.move(['Bram Teller'], 'Beer Cellar'); await f.move(['Corin Ashby'], 'Beer Cellar');
    await advanceDays(3, { campaignId: f.campaignId });
    const over = await f.life(q);
    check(over.fate === 'expired' && Number(over.fate_day) === Number(life.next_day) && over.untold === over.consequence, 'then it comes to its end, dated the day it came, and is kept');
    check(!(await L.readLedger(f.campaignId, { reader: 'pc' })).some((e) => e.type === 'hook_ended') && (await L.readLedger(f.campaignId, { engine: true })).some((e) => e.type === 'hook_ended'), 'on record, and secret');
    await f.turn('I look round the market.', 'Stalls and shouting.');
    check(!/found cold/.test(f.sent()) && !/found cold/.test(llm.lastCall.system), 'away from anybody who knows, not even the DM is told');
    const view = JSON.stringify(await C.chapterView(f.campaignId));
    check(!/found cold|expired/.test(view) && (await H.openHooks(f.campaignId)).some((h) => h.title === CHILD.title), 'and the player\'s page still has it as they knew it');
    await f.at(HOME);
    let r = await f.turn('I greet Ilsa.', 'She will not look up from the counter.');
    check(/WORD THAT CAN REACH THEM NOW/.test(f.sent()) && /found cold under the old oak/.test(f.sent()), 'with her who asked, the DM is given it');
    check((await f.life(q)).untold !== null && !/⚙/.test(r.narrative) && !/found cold/.test(r.narrative), 'a reply that does not say it has not told it, and the engine announces nothing');
    r = await f.turn('What is wrong?', '"They found my boy," Ilsa says. "Cold, under the old oak. Two nights too late."');
    check((await f.life(q)).untold === null && (await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [q])).state === 'refused', 'said by her, it is known, and the job is closed');
    check((await L.readLedger(f.campaignId, { reader: 'pc' })).some((e) => e.type === 'word_reached' && /found cold/.test(e.detail.what)), 'the player\'s own record has it now');
    check(!(await C.acceptQuest(f.campaignId, q)).success, 'and it cannot be taken up');
  });

  await group('2. Done by others, and kept waiting', async () => {
    const f = await start('TEST_GL_OTHERS');
    const q = await sideQuest(f, { ...CHILD, giver: 'Ilsa Venn', place: 'Beer Cellar' });
    const w = await sideQuest(f, { title: 'The lord\'s ear', beginning: 'Bram Teller wants a petition carried to the lord.', giver: 'Bram Teller', place: 'Beer Cellar', slot: 'side-2' });
    await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
    await L.syncLedger(f.campaignId);
    await H.noteHooks(f.campaignId);
    await H.judgeHooks(f.campaignId, { ask: async (_, p) => (/missing child/.test(p) ? JUDGED(3, GUILD) : '[HOOK: Nature="patient" Days=4]\n[ENDING: Kind="stays_open" Chance="likely" What="The petition still lies there, and Bram has stopped expecting much of the player."]') });
    await C.acceptQuest(f.campaignId, q);
    const before = (await dbGet('SELECT disposition FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [f.characterId, f.npc['Bram Teller']]))?.disposition ?? 0;
    await advanceDays(9, { campaignId: f.campaignId });
    const done = await f.life(q);
    check(done.fate === 'done_by_others' && !!done.band_id, 'a guild on record saw to it');
    const waiting = await f.life(w);
    check(waiting.fate === 'open' && waiting.soured === 2 && Number(waiting.next_day) === Number(waiting.offered_day) + 12, 'a patient one stands, and its asker has been let down twice');
    const after = (await dbGet('SELECT disposition FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [f.characterId, f.npc['Bram Teller']])).disposition;
    check(after - before === 2 * H.SOURING, `and thinks less of the player for it (${before} to ${after})`);
    await dbRun("UPDATE chapter_quests SET resolution_json = '[]' WHERE id = ?", [q]);
    await C.evaluateChapter(f.campaignId);
    check((await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [q])).state === 'accepted', 'what others finished is not finished again by the player, nor paid for');
    await f.turn('I look about.', 'Ilsa is beaming. "The Grey Lanterns searched the woods and carried my boy home alive!"');
    check(/KEPT WAITING: Bram Teller/.test(f.sent()), 'the DM is told how he has come to feel');
    check((await dbGet('SELECT state FROM chapter_quests WHERE id = ?', [q])).state === 'failed', 'heard of, a job that was taken is lost');
    await C.closeQuest(w);
    // At the end of a chapter nothing is dropped without an ending.
    const x = await sideQuest(f, { title: 'The old fence', beginning: 'Corin Ashby wants a fence mended.', giver: 'Corin Ashby', place: 'Beer Cellar', slot: 'side-3', refused: 'The fence came down in the wind.' });
    await H.noteHooks(f.campaignId);
    await H.endHooks((await C.currentChapter(f.campaignId)).id);
    check((await f.life(x)).fate === 'expired' && /came down in the wind/.test((await f.life(x)).consequence), 'one never judged ends as it was written to if nobody came');
  });

  await group('3. A judgment that does not hold is not used', async () => {
    check(H.readJudgment('It will go badly.') === null && H.readJudgment(JUDGED(0, DIED)) === null, 'no days, no judgment');
    check(H.readJudgment(JUDGED(3, '[ENDING: Kind="expired" Chance="likely" What="Bram Teller was killed on the road that night."]'), ['Bram Teller']) === null, 'nobody on record dies of a judgment');
    check(H.readJudgment(JUDGED(3, '[ENDING: Kind="expired" Chance="likely" What="After three days a woodcutter finds the boy dead, and Ilsa Venn is left to bury her son."]'), ['Ilsa Venn'])?.endings.length === 1, 'but somebody on record may be left to mourn');
    const f = await start('TEST_GL_NOMODEL');
    const q = await sideQuest(f, { ...CHILD, giver: 'Ilsa Venn', place: 'Beer Cellar' });
    await L.syncLedger(f.campaignId); await H.noteHooks(f.campaignId);
    for (let i = 0; i < 5; i++) await H.judgeHooks(f.campaignId, { ask: async () => 'I would rather not say.' });
    await advanceDays(40, { campaignId: f.campaignId });
    check((await f.life(q)).fate === 'open' && (await f.life(q)).judge_tries === 3, 'with no judgment to be had, it stands open; it is never thrown away');
  });

  await group('4. The chapter\'s trouble is heard of, not announced', async () => {
    const f = await start('TEST_GL_CLOCK');
    await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], 'Beer Cellar');
    await f.at(HOME);
    await advanceDays(1, { campaignId: f.campaignId });
    const chapter = await C.currentChapter(f.campaignId);
    const step = JSON.parse(chapter.clock_steps_json)[0].consequence;
    let r = await f.turn('I wait.', 'Nothing stirs.');
    check(!r.narrative.includes(step) && !f.sent().includes(step) && !llm.lastCall.system.includes(step), 'with nobody to tell it, nobody tells it');
    const view = await C.chapterView(f.campaignId);
    check(view.chapter.clock.total === undefined && view.chapter.clock.done === undefined && view.chapter.clock.consequences.length === 0, 'the page has no count, and nothing they have not heard');
    await f.move(['Ilsa Venn'], HOME);
    r = await f.turn('I ask Ilsa for news.', `Ilsa sighs. "${step}"`);
    check((await C.currentChapter(f.campaignId)).clock_told === 1 && !/⚙/.test(r.narrative), 'she says it, and it is known');
    check((await C.chapterView(f.campaignId)).chapter.clock.consequences[0] === step, 'and stands on the page');
  });

  await group('5. Errands', async () => {
    const f = await start('TEST_GL_ERRAND');
    await f.at(TOWN);
    await f.join('Bram Teller');
    const { shopsAt } = await import('../server/services/placeShopService.js');
    await shopsAt(f.campaignId, { ...(await f.place(TOWN)), offers: { shop: true } }, 1);
    const shop = await dbGet("SELECT * FROM merchant_inventories WHERE campaign_id = ? AND merchant_type = 'general'", [f.campaignId]);
    await dbRun('UPDATE merchant_inventories SET inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'Rope, hempen (50 feet)', price_gp: 1, quantity: 2, basis: 'book', category: 'adventuring_gear' }]), shop.id]);
    await f.turn('Bram, buy us some rope while I look about.', 'Bram takes the coin and is gone. [ERRAND: Who="Bram Teller" Task="buy rope" Fetch="rope" Coin_GP=3]');
    const e = (await E.errandsOut(f.campaignId))[0];
    check(e?.who === 'Bram Teller' && Number(e.coin_cp) === 300 && Number(e.due_hour) === Number(e.left_hour) + 1 && await f.purse() === 200, 'on record as he leaves: who, what, the coin in his hand, the hour he is due');
    check((await dbGet('SELECT status FROM companions WHERE id = ?', [e.companion_id])).status === 'absent', 'and he is not here');
    await f.turn('I browse.', 'Copper pans.');
    check(/OUT ON AN ERRAND.*Bram Teller/.test(llm.lastCall.system) && (await E.errandsOut(f.campaignId)).length === 1, 'the day goes on without him');
    await R.advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 1 });
    await f.turn('I browse some more.', 'A fiddler plays.');
    check(/BACK FROM AN ERRAND.*Bram Teller/s.test(f.sent()) && (await f.pack()).some((i) => /rope/i.test(i.name)) && await f.purse() === 400, `an hour on he is back, the rope in the pack and the change in the purse (${await f.purse()} cp)`);
    check((await dbGet('SELECT told FROM errands WHERE id = ?', [e.id])).told === 0, 'a reply without him has not brought him back');
    await f.turn('And now?', 'Bram drops a coil of rope at your feet.');
    check((await dbGet('SELECT told, state FROM errands WHERE id = ?', [e.id])).told === 1 && (await dbGet('SELECT status FROM companions WHERE id = ?', [e.companion_id])).status === 'active', 'and then one has');

    await f.turn('Fetch a lantern, Bram.', 'He nods. [ERRAND: Who="Bram Teller" Task="buy a spyglass" Fetch="spyglass" Coin_GP=1]');
    await R.advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 2 });
    await f.turn('I wait.', 'Bram comes back with empty hands.');
    let row = await dbGet('SELECT * FROM errands WHERE campaign_id = ? ORDER BY id DESC LIMIT 1', [f.campaignId]);
    check(row.state === 'failed' && /no spyglass to be had/.test(row.outcome) && await f.purse() === 400, 'a failure has its cause in the world, and the coin comes back');
    await f.turn('Rope again, Bram.', 'He goes. [ERRAND: Who="Bram Teller" Task="buy rope" Fetch="rope" Coin_SP=4]');
    await R.advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 2 });
    await E.settleErrands(f.campaignId, { sessionId: f.sessionId });
    row = await dbGet('SELECT * FROM errands WHERE campaign_id = ? ORDER BY id DESC LIMIT 1', [f.campaignId]);
    check(row.state === 'failed' && /costs 1 gp.*only 4 sp/.test(row.outcome), 'too little coin is a cause too');
    let r = await f.turn('Take my whole fortune.', 'He goes. [ERRAND: Who="Old Wat" Task="buy a horse" Coin_GP=500]', 'You turn out your purse: four gold. Nobody goes for a horse with that.');
    check(!(await E.errandsOut(f.campaignId)).length && !/He goes/.test(r.narrative), 'coin that is not there sends nobody, and the reply is told again');
    await f.turn('Run to the brewery, boy.', 'Off he goes. [ERRAND: Who="the stable boy" Task="carry word to Ilsa Venn" Where="Wizard\'s Tower Brewing Co." Coin_CP=2]');
    const far = (await E.errandsOut(f.campaignId))[0];
    check(Number(far.due_hour) - Number(far.left_hour) === 3, 'the road there and back is counted from the record');
  });

  await group('6. A road of days is lived a day at a time', async () => {
    const f = await start('TEST_GL_ROAD');
    await farPlace(f, TOWN, 72);
    await f.at(HOME);
    const h0 = await f.hours();
    let r = await f.turn('We set out for the small town.', 'You arrive at the gates by dusk. [PLACE_ENTERED: Place="The small town"]', 'The brewery drops behind you. By noon the road is empty, and an old man sits by a broken cart.');
    let at = await J.roadState(f.campaignId);
    check(at?.day === 1 && at.days === 3 && await f.hours() === h0 && !/arrive at the gates/.test(r.narrative), 'three days off: they are on the road, not there, and the reply is told again');
    check((await C.chapterView(f.campaignId)).chapter.here === `the road from ${HOME} to ${TOWN}`, 'and the page says so');
    await f.turn('I help him with the wheel.', 'It takes some hours. [TIME_ADVANCE: Hours=48 Reason="riding on to the small town"]');
    check(await f.hours() - h0 === 24, `a reply moves them a day at most (${await f.hours() - h0} hours)`);
    check(/ON THE ROAD from .* day 2 of 3/.test(await C.chapterPromptBlock(f.campaignId)), 'the DM knows which day it is');
    await f.turn('We make camp.', 'The fire burns low. [REST: Type=long]');
    at = await J.roadState(f.campaignId);
    check(await f.hours() - h0 === 48 && at.day === 3, 'a night in camp closes the day');
    r = await f.turn('We go on.', 'The gates at last. [PLACE_ENTERED: Place="The small town"]');
    check(await f.hours() - h0 === 72 && !(await J.roadState(f.campaignId)) && /gates at last/.test(r.narrative) && (await C.chapterView(f.campaignId)).chapter.here === TOWN, 'on the third day they are there, seventy-two hours after they left');

    const h1 = await f.hours();
    await f.turn('Back to the brewery. Let us hurry past the uneventful days.', 'Three quiet days, and there it stands. [PLACE_ENTERED: Place="Wizard\'s Tower Brewing Co."]');
    const now = await J.roadState(f.campaignId);
    check(now ? await f.hours() - h1 > 0 : await f.hours() - h1 === 72, 'asked to, the days pass, each on the clock');
    if (now) await C.goTo(f.campaignId, (await f.place(HOME)).id, { whole: true });
    await f.turn('Off again.', 'You set out. [PLACE_ENTERED: Place="The small town"]', 'The road runs on under a wide sky. A rider waves.');
    await R.advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 10 });
    const h2 = await f.hours();
    await f.turn('No. We turn back.', 'The tower again. [PLACE_ENTERED: Place="Wizard\'s Tower Brewing Co."]');
    check(await f.hours() - h2 === 10 && (await C.chapterView(f.campaignId)).chapter.here === HOME, 'turning back takes as long as they had come');
  });

  await group('7. One long rest in twenty-four hours', async () => {
    const f = await start('TEST_GL_REST');
    await f.at(HOME);
    await dbRun('UPDATE characters SET current_hp = 5 WHERE id = ?', [f.characterId]);
    await f.turn('I sleep.', 'Night falls. [REST: Type=long]');
    const h0 = await f.hours();
    check((await f.pc()).current_hp === 30, 'the first does what the book says');
    await dbRun('UPDATE characters SET current_hp = 7 WHERE id = ?', [f.characterId]);
    let r = await f.turn('I sleep again.', 'You sleep like a stone. [REST: Type=long]', 'You lie there, wide awake, and the light does not change.');
    check((await f.pc()).current_hp === 7 && await f.hours() === h0 && /wide awake/.test(r.narrative) && !/like a stone/.test(r.narrative), 'a second at once is refused, no night passes, and the reply is told again');
    check(/another long rest would do them no good for about 16 hours/.test(f.sent()) || /no good for about 16 hours/.test(JSON.stringify(llm.calls)), 'and the DM had been told before it spoke');
    await f.turn('A short rest, then.', 'You sit a while. [REST: Type=short]');
    check(await f.hours() === h0 + 1, 'a short rest is there all the same');
    await R.advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 14 });
    check((await R.applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' })).success === false, 'fifteen hours on, not yet');
    await R.advanceTimeForSession({ sessionId: f.sessionId, characterId: f.characterId, hours: 1 });
    check((await R.applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' })).success === true, 'sixteen hours on, yes');
  });

  await group('8. Session 0 and the Prelude', async () => {
    const f = await start('TEST_GL_ZERO');
    await unplayed(f);
    await dbRun("UPDATE characters SET backstory = 'Raised by a bellfounder in Easting.', name = 'Tessa Marr', nickname = NULL WHERE id = ?", [f.characterId]);
    let g = await server.get(`/api/table/${f.characterId}`);
    check(g.body.next === 'session_zero', 'a new character begins with Session 0');
    llm.reset(); llm.reply('So, Tessa. A bellfounder raised you. What was that house like of an evening?');
    let o = await server.post(`/api/table/${f.characterId}/open`);
    check(o.body.talk.kind === 'session_zero' && /Raised by a bellfounder/.test(llm.lastCall.system) && /Do not ask for it again/.test(llm.lastCall.system), 'the DM has what the creator asked for, and does not ask it twice');
    const secret = JSON.parse((await f.secret('Corin Ashby')).payload_json).secret?.text || 'heir to the bellfounder';
    const adventure = (await dbGet("SELECT title FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId])).title;
    check(!llm.lastCall.system.includes(secret) && !llm.lastCall.system.includes(adventure) && !/Beer Cellar/.test(llm.lastCall.system), 'and nothing of the adventure');
    llm.reset(); llm.reply('And Orla, does she know that you are leaving?');
    const id = o.body.talk.id;
    await server.post(`/api/table/talk/${id}/say`, { words: 'Orla the bellfounder taught me to listen to metal. I left after we quarrelled over the cracked bell.' });
    llm.reset(); llm.reply(['[LIFE: Kind="person" Name="Orla" Words="Orla the bellfounder taught her to listen to metal."]', '[LIFE: Kind="thread" Words="She left after they quarrelled over the cracked bell."]', '[LIFE: Kind="event" Words="Her father was secretly a dragon who burned the capital."]'].join('\n'));
    let c = await server.post(`/api/table/talk/${id}/close`);
    let story = await S.storyOf(f.characterId, f.campaignId);
    check(story.length === 2 && story.some((s) => s.kind === 'thread' && s.state === 'seeded') && !story.some((s) => /dragon/.test(s.words)), 'what the player said is on record; what nobody said is not');
    check(c.body.next === 'prelude', 'and the Prelude is next');

    const h0 = await f.hours();
    llm.reset(); llm.reply('Orla wipes her hands. "Listen to it," she says, and strikes the bell.');
    o = await server.post(`/api/table/${f.characterId}/open`);
    const pid = o.body.prelude.id;
    check(/Orla the bellfounder taught her/.test(llm.lastCall.system) && !llm.lastCall.system.includes(adventure) && !llm.lastCall.system.includes(secret), 'played from their own story, with nothing of the adventure in it');
    llm.reset(); llm.reply('She waits for your answer. [ROLL: Kind="skill" Name="Perception" DC=13]');
    let p = (await server.post(`/api/table/prelude/${pid}/play`, { words: 'I listen for the flaw.' })).body;
    check(/Roll a d20 for Perception/.test(p.ask) && !/13/.test(JSON.stringify(p)), 'a die is asked for, and no number to beat is shown');
    p = (await server.post(`/api/table/prelude/${pid}/play`, { words: 'I hear it' })).body;
    check(/from 1 to 20/.test(p.refused), 'it is the player\'s die: nothing else will do');
    llm.reset(); llm.reply('There: a hair of a crack. Orla smiles, and presses a small bronze tuning fork into your palm.');
    await server.post(`/api/table/prelude/${pid}/play`, { words: '17' });
    check(/Perception roll succeeds/.test(f.sent()), 'the DM is told how it came out');
    llm.reset();
    llm.reply('You take the road at first light, and do not look back. [PRELUDE_ENDS]');
    llm.reply('[LIFE: Kind="keepsake" Name="bronze tuning fork" Words="A small bronze tuning fork Orla pressed into her palm."]');
    p = (await server.post(`/api/table/prelude/${pid}/play`, { words: 'I go.' })).body;
    check(p.state === 'done' && (await f.pack()).some((i) => i.name === 'Bronze tuning fork' && i.category === 'keepsake'), 'it ends as they set out, and what they were given is in the pack');
    check(await f.hours() === h0, 'the campaign\'s clock has not moved');
    check((await server.get(`/api/table/${f.characterId}`)).body.next === 'before_play', 'then the meeting, and the adventure');
    llm.reset(); llm.reply('We left you on the road from Orla\'s foundry with her tuning fork in your pocket. Shall we begin at the brewery door? [PICK_UP: Where="where we left off" Moment="You come to the brewery at noon."]');
    o = await server.post(`/api/table/${f.characterId}/open`);
    check(/THE PRELUDE, as it was played/.test(llm.lastCall.system) && /tuning fork/.test(o.body.talk.messages[0].content), 'which opens by recalling the Prelude');
    check(!llm.lastCall.system.includes(secret) && !/Beer Cellar/.test(llm.lastCall.system), 'and is told nothing the player does not know');
    await server.post(`/api/table/talk/${o.body.talk.id}/close`);
    llm.reset(); llm.reply('The brewery stands before you.');
    const st = await server.post('/api/dm-session/start', { characterId: f.characterId });
    f.sessionId = st.body.sessionId;
    const opening = llm.calls.find((x) => /You come to the brewery at noon/.test(x.messages.map((m) => m.content).join('\n')));
    check(!!opening && /THE LIFE BEFORE/.test(opening.system) && /tuning fork/.test(opening.system), 'play opens there, and the DM has their life before it');
    check(!/quarrelled over the cracked bell/.test(opening?.system || ''), 'what was left unresolved is held back in the first session');
    check(!/PERSONAL THREAD/.test(opening?.system || ''), 'and nothing personal is pushed into it');
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE id = ?", [f.sessionId]);
    check(/cracked bell/.test(await S.hookLine(f.characterId, f.campaignId)), 'from the second session one may surface');
  });

  await group('9. The meeting before play', async () => {
    const f = await start('TEST_GL_MEET');
    await f.at(HOME);
    await f.turn('I ask Ilsa about the ale.', 'Ilsa wipes the counter. "It has a kick," she says. [ROLL_REQUEST: Check="Insight" DC=14]');
    await dbRun("UPDATE dm_sessions SET last_played_at = datetime('now', '-3 days') WHERE id = ?", [f.sessionId]);
    let g = await server.get(`/api/table/${f.characterId}`);
    check(g.body.session?.away === true, 'left open for days, a session is come back to through the meeting');
    const h0 = await f.hours();
    llm.reset(); llm.reply('You were asking Ilsa about the ale. The DC was 14. Shall we pick up right there?\n[PICK_UP: Where="where we left off" Moment="You are at the counter with Ilsa."]');
    let o = await server.post(`/api/table/${f.characterId}/open`);
    const secret = JSON.parse((await f.secret('Corin Ashby')).payload_json).secret?.text || 'heir to the bellfounder';
    check((await dbGet('SELECT status FROM dm_sessions WHERE id = ?', [f.sessionId])).status === 'paused' && o.body.talk.resuming, 'it is laid down while they talk');
    check(!/14/.test(o.body.talk.messages[0].content) && !/ROLL_REQUEST|DC ?14/.test(llm.lastCall.system), 'no difficulty reaches the recap, or whoever writes it');
    check(!llm.lastCall.system.includes(secret) && !/CURRENT CHAPTER|Waiting here|their family/.test(llm.lastCall.system), 'nor what the player does not know');
    check(/kick/.test(llm.lastCall.system) && await f.hours() === h0, 'the last session is there as they saw it; three days away moved nothing');
    let c = await server.post(`/api/table/talk/${o.body.talk.id}/close`);
    check(c.body.agreed.where === 'where we left off', '"sounds good" is enough');
    llm.reset();
    let r = await server.post(`/api/dm-session/${f.sessionId}/resume`);
    check(r.body.success && !r.body.opening && llm.calls.length === 0 && await f.hours() === h0, 'and play goes on where it was, with not a word asked for');

    await dbRun("UPDATE dm_sessions SET status = 'paused' WHERE id = ?", [f.sessionId]);
    llm.reset(); llm.reply('You were at the counter. Shall we go on? [PICK_UP: Where="where we left off" Moment="The counter."] [AGREED: Kind="ruling" What="Nothing the player said yet."]');
    o = await server.post(`/api/table/${f.characterId}/open`);
    check(!o.body.talk.agreed.length, 'nothing is agreed before the player has spoken');
    llm.reset(); llm.reply('I like that. It holds from here on; the fight you had stays as it was.\n[AGREED: Kind="system" What="Tessa may brew a trap from ale and lamp oil once a day." In_Story="Ilsa showed her how."]\n[TIME_AWAY: Days=2 Doing="Tessa practises brewing"]\n[PICK_UP: Where="The small town" Moment="Market morning in the town."]');
    await dbRun('UPDATE chapter_places SET entered = 1 WHERE campaign_id = ? AND name = ?', [f.campaignId, TOWN]);
    const ledger = Number((await dbGet('SELECT COUNT(*) AS n FROM campaign_events WHERE campaign_id = ?', [f.campaignId])).n);
    const played = (await dbGet('SELECT play_log FROM dm_sessions WHERE id = ?', [f.sessionId])).play_log;
    const s = (await server.post(`/api/table/talk/${o.body.talk.id}/say`, { words: 'Could Tessa brew a trap from ale and lamp oil once a day? And let two days go by while she practises. Then the town.' })).body;
    check(s.agreed.length === 1 && s.pickUp.daysAway === 2 && s.pickUp.where === TOWN, 'a system they made up is written down; days and place are proposed');
    check(await f.hours() === h0, 'and nothing has happened yet');
    await server.post(`/api/table/talk/${o.body.talk.id}/close`);
    check(await f.hours() - h0 === 49, `two days pass as agreed, and the hour's road (${await f.hours() - h0} hours)`);
    check((await dbGet('SELECT play_log FROM dm_sessions WHERE id = ?', [f.sessionId])).play_log === played, 'the story as it was played is untouched');
    llm.reset(); llm.reply('Market morning: a hen loose under the stalls, and Bram laughing at it.');
    r = await server.post(`/api/dm-session/${f.sessionId}/resume`);
    check(/hen loose/.test(r.body.opening) && /2 days have passed/.test(f.sent()), 'somewhere else, the DM sets the scene');
    await f.turn('I look at the stalls.', 'Turnips.');
    check(/AGREED WITH THE PLAYER OUTSIDE THE STORY.*ale and lamp oil once a day/s.test(llm.lastCall.system), 'and what was agreed holds in play');
    check(Number((await dbGet('SELECT COUNT(*) AS n FROM campaign_events WHERE campaign_id = ?', [f.campaignId])).n) >= ledger, 'the record only grew');

    // In the middle of a fight.
    await dbRun("INSERT INTO combat_turn_state (session_id, encounter_seq, turn_order, round, active_index) VALUES (?, 1, '[]', 1, 0)", [f.sessionId]).catch(async () => {
      const cols = (await dbAll('PRAGMA table_info(combat_turn_state)')).filter((x) => x.notnull && x.dflt_value == null && !x.pk).map((x) => x.name);
      await dbRun(`INSERT INTO combat_turn_state (${cols.join(', ')}) VALUES (${cols.map((x) => (x === 'session_id' ? f.sessionId : /json|order/.test(x) ? "'[]'" : 1)).join(', ')})`);
    });
    await dbRun("UPDATE dm_sessions SET status = 'paused' WHERE id = ?", [f.sessionId]);
    llm.reset(); llm.reply('Blades are out. We go on from there.');
    o = await server.post(`/api/table/${f.characterId}/open`);
    llm.reset(); llm.reply('Of course. [TIME_AWAY: Days=5 Doing="rest"] [PICK_UP: Where="The small town" Moment="x"]');
    const m = (await server.post(`/api/table/talk/${o.body.talk.id}/say`, { words: 'Can five days pass first?' })).body;
    check(m.pickUp.daysAway === 0 && m.pickUp.where === 'where we left off', 'nobody talks their way out of the middle of a fight');
    llm.reset();
    const plain = await fit('The engine says DC 15. You need a 12 or higher. All is well. [SECRET_MARK: a="b"]');
    check(plain === 'All is well.', 'what is said at the table has no machinery in it');
  });

  await group('10. After the session, and the journal', async () => {
    const f = await start('TEST_GL_AFTER');
    await f.at(HOME);
    await sideQuest(f, { ...CHILD, giver: 'Ilsa Venn', place: 'Beer Cellar' });
    await dbRun('UPDATE dm_sessions SET start_time = datetime(\'now\') WHERE id = ?', [f.sessionId]);
    await f.turn('I talk with Ilsa.', 'She tells you of her boy.');
    await dbRun('UPDATE characters SET inventory = ?, gold_gp = 9 WHERE id = ?', [JSON.stringify([{ name: 'Lantern', quantity: 1 }]), f.characterId]);
    llm.reset();
    const end = await server.post(`/api/dm-session/${f.sessionId}/end`, { downtimeChoice: { path: 'clean' } });
    check(end.body.success === true, 'the session ends');
    let a = (await server.get(`/api/table/session/${f.sessionId}/account`)).body;
    check(a.loot.found.some((i) => i.name === 'Lantern') && /^\d+ gp/.test(a.loot.coinIn), 'loot is read from what came and went');
    check(a.quests.open.some((q) => q.title === CHILD.title && q.giver === 'Ilsa Venn'), 'open jobs as the player knows them');
    check(a.experience.account !== undefined && a.level && a.journal === null && a.timeAway === null, 'experience, level, and two questions not answered yet');
    const words = '  Ilsa frightens me a little.\n\nI think Corin is [lying]; I will watch him.  ';
    const kept = (await server.post(`/api/table/session/${f.sessionId}/journal`, { words })).body;
    check((await dbGet('SELECT words FROM journal_entries WHERE id = ?', [kept.journal.id])).words === words, 'the journal is kept to the letter');
    check((await server.post(`/api/table/session/${f.sessionId}/journal`, { words: '   ' })).status === 400, 'an empty page is not an entry');
    const h0 = await f.hours();
    const t = await server.post(`/api/table/session/${f.sessionId}/time-away`, { days: 3, doing: 'Tessa mends her boots' });
    check(t.body.success && await f.hours() - h0 === 72, 'three days away, because the player said so');
    check((await server.post(`/api/table/session/${f.sessionId}/time-away`, { days: 3 })).status === 409 && await f.hours() - h0 === 72, 'and only once');
    await dbRun('UPDATE dm_sessions SET rewards_claimed = 1 WHERE id = ?', [f.sessionId]);
    llm.reset(); llm.reply('Last time you heard about the boy. Shall we go on? [PICK_UP: Where="where we left off" Moment="Evening at the brewery."]');
    const o = await server.post(`/api/table/${f.characterId}/open`);
    check(/Ilsa frightens me a little/.test(llm.lastCall.system) && /It is a view and not a fact/.test(llm.lastCall.system), 'the DM reads the journal before the next session, as a view and not a fact');
    check(/SINCE THEN 3 days/.test(llm.lastCall.system), 'and knows the days that went by');
    await server.post(`/api/table/talk/${o.body.talk.id}/close`);
    llm.reset(); llm.reply('Evening at the brewery.');
    const s2 = await server.post('/api/dm-session/start', { characterId: f.characterId });
    check(s2.body.sessionId && llm.calls.some((x) => /Ilsa frightens me a little/.test(x.system)), 'and in play');
    f.sessionId = s2.body.sessionId;
    // Skipped: nothing is blocked.
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE id = ?", [f.sessionId]);
    llm.reset(); llm.reply('Shall we? [PICK_UP: Where="where we left off" Moment="Night."]');
    check((await server.post(`/api/table/${f.characterId}/open`)).body.talk?.kind === 'before_play', 'with no entry written, the next session opens all the same');
  });

  await group('11. What was played stands', async () => {
    const f = await start('TEST_GL_PAST');
    await f.at(HOME);
    await f.turn('I sit down.', 'The bench creaks.');
    let r = await server.post(`/api/dm-session/${f.sessionId}/abort`);
    check(r.status === 409 && !!(await dbGet('SELECT id FROM dm_sessions WHERE id = ?', [f.sessionId])), 'a session that was played cannot be made never to have been');
    r = await server.post(`/api/dm-session/${f.sessionId}/adjust-date`, { daysToAdd: -2 });
    check(r.status === 409, 'and time does not run backwards');
    r = await server.del(`/api/dm-session/${f.sessionId}`);
    check(r.status === 409 && !!(await dbGet('SELECT id FROM dm_sessions WHERE id = ?', [f.sessionId])), 'nor can it be deleted outright');
    const g = await start('TEST_GL_UNPLAYED');
    const talk = Number((await dbRun("INSERT INTO table_talks (character_id, campaign_id, kind, session_id, state, closed_by) VALUES (?, ?, 'before_play', ?, 'closed', 'talked')", [g.characterId, g.campaignId, g.sessionId])).lastInsertRowid);
    check((await server.post(`/api/dm-session/${g.sessionId}/abort`)).body.success === true, 'one nobody has spoken in can be put away');
    check((await T.agreedFor(g.characterId))?.id === talk, 'and what was agreed before it still stands for the next');
  });

  await group('12. Nothing is announced in play, and a moment that has gone asks for no roll', async () => {
    const f = await start('TEST_GL_QUIET');
    await farPlace(f, TOWN, 1);
    await f.at(HOME);
    let r = await f.turn('I walk to the small town.', 'The street is busy. [PLACE_ENTERED: Place="The small town"]');
    check(!r.narrative.includes('⚙') && r.chapter.chapter.here === TOWN, 'arriving is told by the DM alone; the page shows where they are');
    await f.turn('I look about.', 'Stalls and smoke.');
    check(/The party is at The small town\. The road took 1 hour\./.test(f.sent()), 'the DM has it as fact');
    r = await f.turn('I climb the wall.', 'It is slick with frost. [ROLL_REQUEST: Skill="Athletics" DC=12 Looks="a hard climb"]');
    const asked = async () => !!JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config).pendingRoll;
    check(await asked(), 'a check is asked for');
    await f.turn('Wait, how high is it?', 'Twice your height.');
    check(await asked(), 'a question does not answer it: it is still waiting');
    r = await f.turn('I leave it and go to bed at the inn.', 'You sleep until morning. [REST: Type=long]');
    check(!(await asked()) && !/Athletics/.test(r.narrative), 'the night is slept: nobody asks for that climb again');
  });

  await group('13. The player rolls their own dice for long work', async () => {
    const f = await start('TEST_GL_WORK');
    const W = await import('../server/services/longTermProjectService.js');
    const { id } = await W.createProject(f.characterId, f.campaignId, { name: 'A bell', project_type: 'research', skill_used: 'Athletics', dc: 10, total_segments: 6 });
    const work = (dice) => W.workOnProject(id, 4, 0, dice).then((r) => r, (e) => e.message);
    check(/2 d20/.test(await work()), 'no dice, no work: two are asked for');
    check(/2 d20/.test(await work([21, 3])) && /2 d20/.test(await work([18])), 'a number no d20 shows, or one too few, is not taken');
    check(typeof await work([18, 3]) === 'object', 'theirs are used');
  });
} finally {
  restoreLlm();
  await server.close();
  await purgeFixtures(made).catch((e) => console.error('cleanup:', e.message));
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

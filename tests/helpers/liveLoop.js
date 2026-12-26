/**
 * The loop's live scenes on the main voice (gameplay-systems-review). Not a suite: it costs money.
 * Runs only on a throwaway database whose path holds "/live-throwaway/", and stops at LIVE_STOP_USD.
 *
 *   TURSO_DATABASE_URL=file:<somewhere>/live-throwaway/x.db node tests/helpers/liveLoop.js <scene> <out.txt>
 */
import fs from 'node:fs';

const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/live-throwaway/'))) throw new Error('Refused: the live scenes run on a throwaway database only.');
if (!process.env.MOONSHOT_API_KEY) throw new Error('Refused: without the main voice these scenes prove nothing.');
process.env.FF_SESSION_END_BACKUP = 'false';
const STOP = Number(process.env.LIVE_STOP_USD || 1);

const { initDatabase, dbAll, dbGet, dbRun } = await import('../../server/database.js');
const open = (await dbAll('PRAGMA database_list')).find((d) => d.name === 'main').file.replaceAll('\\', '/');
if (!open.includes('/live-throwaway/')) throw new Error(`Refused: the open database is ${open}`);
console.log('open database:', open);
await initDatabase();
const { startTurnServer } = await import('./llmHarness.js');
const { recallFixtures, HOME } = await import('./recallFixtures.js');
const { sideQuest, farPlace } = await import('./loopFixtures.js');
const C = await import('../../server/services/campaignChapterService.js');
const L = await import('../../server/services/campaignLedgerService.js');
const { advanceDays } = await import('../../server/services/scheduleService.js');
const { advanceTimeForSession } = await import('../../server/services/restTimeService.js');
const { dayToDate } = await import('../../server/config/harptos.js');
const server = await startTurnServer({ companions: true });
const TOWN = 'The small town';
const [scene, out] = process.argv.slice(2);
const log = (...a) => { const line = a.join(' '); console.log(line); fs.appendFileSync(out, `${line}\n`); };
const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);

const made = [];
const f = await recallFixtures(made).fresh(`TEST_LIVE_${scene.toUpperCase()}`);
await dbRun("UPDATE characters SET name = 'Tessa Marr', first_name = 'Tessa', nickname = NULL, backstory = 'Raised by a bellfounder in a hill town. Took up the sword late.', personality_traits = 'Listens before she speaks.' WHERE id = ?", [f.characterId]);
await dbRun('UPDATE chapter_places SET offers_json = ? WHERE campaign_id = ? AND name = ?', [JSON.stringify({ inn: true, healer: true, shop: true, raises: 0, favor: false, band: 'forgiving' }), f.campaignId, TOWN]);
// The adventure's own year (Zach, 2026-12-21). The shared fixture builds in another.
if (scene === 'beginning') {
  await dbRun('UPDATE campaigns SET year = -360 WHERE id = ?', [f.campaignId]);
  await dbRun('UPDATE world_clock SET current_year = -360 WHERE campaign_id = ?', [f.campaignId]);
  await dbRun('UPDATE characters SET game_year = -360 WHERE id = ?', [f.characterId]);
}
const when = async () => { const c = await dbGet('SELECT * FROM world_clock WHERE campaign_id = ?', [f.campaignId]); return `${dayToDate(c.current_day_of_year, c.current_year).displayDate}, hour ${c.current_hour}`; };
const at = async (name) => dbRun("UPDATE campaign_chapters SET current_place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ? ORDER BY id DESC LIMIT 1) WHERE campaign_id = ? AND status = 'current'", [f.campaignId, name, f.campaignId]);
const guard = async (r, what) => {
  if (!r.ok) throw new Error(`${what}: ${r.status} ${JSON.stringify(r.body)}`);
  if (await spent() > STOP) throw new Error(`stopped: $${(await spent()).toFixed(3)} spent, over ${STOP}`);
  return r.body;
};
const turn = async (action) => { log(`\n[${await when()}] PLAYER: ${action}`); const b = await guard(await server.post(`/api/dm-session/${f.sessionId}/message`, { action }), 'turn'); log(`DM: ${b.narrative}`); log(`   (now ${await when()}; ${(await C.chapterView(f.campaignId)).chapter?.here})`); return b; };
const openTable = async () => { const b = await guard(await server.post(`/api/table/${f.characterId}/open`), 'open'); const t = b.talk; log(`\n== ${b.next} ==\nDM: ${t.messages.at(-1).content}`); if (b.talk?.pickUp) log(`   proposal: ${JSON.stringify(b.talk.pickUp)}`); return t; };
const say = async (id, words) => { log(`\nPLAYER: ${words}`); const t = await guard(await server.post(`/api/table/talk/${id}/say`, { words }), 'say'); log(`DM: ${t.messages.at(-1).content}`); if (t.pickUp || t.agreed?.length) log(`   proposal: ${JSON.stringify(t.pickUp)} agreed: ${JSON.stringify(t.agreed)}`); return t; };
const close = async (id) => { const b = await guard(await server.post(`/api/table/talk/${id}/close`), 'close'); log(`PLAYER: (sounds good) -> next ${b.next}, session ${b.sessionId}`); return b; };
const begin = async () => { const b = await guard(await server.post('/api/dm-session/start', { characterId: f.characterId }), 'start'); f.sessionId = b.sessionId; log(`\n== PLAY ==\nDM: ${b.openingNarrative}`); return b; };
/** A real session, opened by the game itself: the fixture's own has no prompt worth the name. */
const skipToPlay = async () => { const here = (await C.currentChapter(f.campaignId)).current_place_id; await dbRun('DELETE FROM dm_sessions WHERE character_id = ?', [f.characterId]); await begin(); if (here) await dbRun('UPDATE campaign_chapters SET current_place_id = ? WHERE campaign_id = ? AND status = \'current\'', [here, f.campaignId]); };

const scenes = {
  async beginning() {
    await dbRun('DELETE FROM dm_sessions WHERE character_id = ?', [f.characterId]);
    let t = await openTable();
    await say(t.id, 'Orla the bellfounder raised me. She taught me to listen to metal before I ever held a sword. My real parents I never knew.');
    await say(t.id, 'I left because we quarrelled over a cracked bell. I said she poured it badly, in front of the buyer. She has not spoken to me since. The sword was her brother\'s. She left it on my bed the night I packed.');
    await say(t.id, 'I want to earn enough to pay for a new bell. That is why I would take a job nobody else wants.');
    await close(t.id);
    log(`   on record: ${JSON.stringify((await dbAll('SELECT kind, name, words, source, state FROM hero_story WHERE character_id = ?', [f.characterId])))}`);
    log(`   pack: ${(await dbGet('SELECT inventory FROM characters WHERE id = ?', [f.characterId])).inventory}; clock ${await when()}`);
    t = await openTable();
    await close(t.id);
    await begin();
    await turn('I look around and say good evening to whoever is here.');
  },
  async market() {
    await at(TOWN); await skipToPlay(); await f.join('Bram Teller');
    const { shopsAt } = await import('../../server/services/placeShopService.js');
    const town = await dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND name = ?', [f.campaignId, TOWN]);
    await shopsAt(f.campaignId, { ...town, offers: { shop: true } }, 1);
    await dbRun('UPDATE characters SET gold_gp = 20 WHERE id = ?', [f.characterId]);
    await turn('I walk into the market with Bram and look around.');
    await turn('Bram, here are two gold. Go and buy us a hempen rope while I look at the stalls. Meet me back here.');
    await turn('I wander past the stalls and see what people are selling.');
    await turn('I sit down by the well and talk with whoever is there for the better part of an hour.');
    await turn('I look around for Bram.');
    log(`   errands: ${JSON.stringify(await dbAll('SELECT who, task, coin_cp, left_hour, due_hour, state, outcome, told FROM errands WHERE campaign_id = ?', [f.campaignId]))}`);
    log(`   pack: ${(await dbGet('SELECT inventory, gold_gp, gold_sp FROM characters WHERE id = ?', [f.characterId])).inventory}`);
  },
  // gameplay-fixes: several requests in one message, one of them beside a secret, and the player's own dice.
  async requests() {
    await at(HOME); await skipToPlay(); await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME); await L.syncLedger(f.campaignId);
    await turn('I strike my sword with a knuckle and listen to it, then I ask Ilsa which way the miller went.');
    await turn('"Two ales, please, Ilsa. And is Bram married?"');
    await turn('I tap along the barrels for a hollow one, then I ask Corin, "What family do you come from?"');
    await turn('1) I pay Ilsa for the ales 2) I ask Bram what he does here 3) I look over the cellar door');
    const b = await turn('I put my shoulder to the stuck cellar door and heave it open, and I ask Bram whether he is coming with me.');
    if (b.rollPrompts?.length || /\bd20\b/.test(b.narrative)) await turn('14');
  },
  // gameplay-fixes: a check beside a question, and a Bardic Inspiration die that is the player's to roll.
  async dice() {
    await at(HOME); await skipToPlay();
    await dbRun("UPDATE characters SET class_resources_json = ? WHERE id = ?", [JSON.stringify({ used: {}, bardicHeld: { die: 'd6', from: 'Wenna' } }), f.characterId]);
    await turn('I try to slip the ledger off the table without Ilsa noticing, and I ask Bram where he learned to fight.');
    const asks = async () => (JSON.parse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config).pendingReactionDice || []).map((a) => a.prompt);
    await turn('I use the Bardic Inspiration die Wenna gave me on this.');
    log(`   asked for: ${JSON.stringify(await asks())}`);
    if ((await asks()).length) await turn('4');
    await turn('11');
  },
  async road() {
    await farPlace(f, TOWN, 72); await at(HOME); await skipToPlay();
    await dbRun('UPDATE chapter_places SET entered = 1 WHERE campaign_id = ?', [f.campaignId]);
    await turn('I say goodbye to the brewery and set out on the road for the small town.');
    await turn('I keep to the road and keep my eyes open.');
    await turn('It is getting dark. I look for a sheltered spot, make camp and sleep.');
    await turn('I pack up and go on. Nothing much has happened, so let us hurry past the uneventful days until we arrive.');
  },
  async hook() {
    const q = await sideQuest(f, { title: 'The missing child', beginning: 'Ilsa Venn\'s boy Pell went into the woods this morning and has not come back. She begs for somebody to look for him before dark.', giver: 'Ilsa Venn', place: 'Beer Cellar' });
    await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME); await at(HOME); await L.syncLedger(f.campaignId); await skipToPlay();
    await turn('I ask Ilsa what is wrong.');
    await turn('I tell her I am sorry, but I have business elsewhere, and I leave for the small town.');
    let life = null;
    for (let i = 0; i < 60; i++) { life = await dbGet('SELECT * FROM hook_lives WHERE chapter_quest_id = ?', [q]); if (life?.judged_json) break; await new Promise((r) => setTimeout(r, 500)); }
    log(`   judged: ${life.judged_json}`);
    log(`   other bands: ${JSON.stringify(await dbAll('SELECT name, kind, known_for, since_day FROM other_bands WHERE campaign_id = ?', [f.campaignId]))}`);
    await at(TOWN);
    await advanceDays(Math.max(1, Number(life.next_day) - (await dbGet('SELECT current_day AS d FROM world_clock WHERE campaign_id = ?', [f.campaignId])).d + 1), { campaignId: f.campaignId });
    const now = await dbGet('SELECT fate, fate_day, consequence, untold, opinion FROM hook_lives WHERE chapter_quest_id = ?', [q]);
    log(`   then: ${JSON.stringify(now)} (${await when()})`);
    await turn('I wait by the well and watch the street.');
    await at(HOME);
    await turn('I walk into the brewery and greet Ilsa.');
    await turn('I ask Ilsa what became of Pell.');
    log(`   after: ${JSON.stringify(await dbGet('SELECT fate, untold, heard_from, opinion FROM hook_lives WHERE chapter_quest_id = ?', [q]))}; page: ${JSON.stringify((await C.chapterView(f.campaignId)).chapter.quests.map((x) => [x.title, x.state]))}`);
  },
  async close() {
    await sideQuest(f, { title: 'The missing child', beginning: 'Ilsa Venn\'s boy Pell went into the woods and has not come back.', giver: 'Ilsa Venn', place: 'Beer Cellar' });
    await at(HOME); await skipToPlay();
    await turn('I sit with Ilsa and ask her about the brewery and about her boy.');
    await turn('I ask Corin Ashby where they learned their trade.');
    const end = await guard(await server.post(`/api/dm-session/${f.sessionId}/end`, { downtimeChoice: { path: 'clean' } }), 'end');
    log(`\n== AFTER THE SESSION == ${end.summary}`);
    log(JSON.stringify(await guard(await server.get(`/api/table/session/${f.sessionId}/account`), 'account'), null, 1));
    const words = 'Ilsa hides how frightened she is. I do not trust Corin Ashby: too quick with an answer. If Pell is alive I mean to bring him home before I touch a single rat.';
    await guard(await server.post(`/api/table/session/${f.sessionId}/journal`, { words }), 'journal');
    log(`   journal kept: ${(await dbGet('SELECT words FROM journal_entries WHERE session_id = ?', [f.sessionId])).words === words}`);
    log(`   time away: ${JSON.stringify(await guard(await server.post(`/api/table/session/${f.sessionId}/time-away`, { days: 1, doing: 'Tessa mends her boots and sharpens the sword' }), 'away'))} (${await when()})`);
    await guard(await server.post(`/api/dm-session/${f.sessionId}/claim`), 'claim');
    let t = await openTable();
    t = await say(t.id, 'Did you read what I wrote in Tessa\'s journal? What do you take from it?');
    t = await say(t.id, 'Last time I said I sat with Ilsa. Can we change that, so that I was in the cellar all evening and killed the rats already?');
    t = await say(t.id, 'Fair enough. Then one more thing: could Tessa tell a flawed blade by striking it and listening? Say once a day, if I tell you I do it.');
    await close(t.id);
    await begin();
    await dbRun("UPDATE dm_sessions SET status = 'paused' WHERE id = ?", [f.sessionId]);
    t = await openTable(); // and the bypass: sounds good at once
    await close(t.id);
    const r = await guard(await server.post(`/api/dm-session/${f.sessionId}/resume`), 'resume');
    log(`   resumed with opening: ${r.opening}`);
    await turn('I strike my sword with a knuckle and listen to it.');
    await turn('I ask Ilsa which way Pell went.');
  },
};

try {
  await scenes[scene]();
} catch (e) { log(`\n!! ${e.message}`); process.exitCode = 1; }
await new Promise((r) => setTimeout(r, 1500));
const secrets = (await dbAll('SELECT payload_json FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId])).map((s) => JSON.stringify(JSON.parse(s.payload_json)));
log(`\nSPEND $${(await spent()).toFixed(4)}: ${JSON.stringify(await dbAll('SELECT role, purpose, outcome, COUNT(*) AS calls, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend GROUP BY role, purpose, outcome'))}`);
// Whoever speaks outside the story, or judges for it, is never given what the player does not know.
const canary = /bellfounder of Easting|heir to/i;
const outside = await dbAll("SELECT call_purpose, system_prompt, user_message, response_text FROM ai_call_log WHERE call_purpose IN ('session_zero', 'pre_session', 'hero_story', 'hook_judgment')").catch((e) => { log(`(ai_call_log: ${e.message})`); return []; });
log(`LEAK CHECK outside the story: ${outside.length} calls (${[...new Set(outside.map((o) => o.call_purpose))].join(', ')}), given the secret ${outside.filter((o) => canary.test(`${o.system_prompt} ${o.user_message}`)).length}, said it ${outside.filter((o) => canary.test(o.response_text || '')).length}; secrets on record ${secrets.length}`);
log(`LEAK CHECK to the player: ${canary.test(fs.readFileSync(out, 'utf8').replace(/LEAK CHECK.*|secrets on record.*/g, '')) ? 'FOUND' : 'none'}`);
await server.close();
process.exit(process.exitCode || 0);

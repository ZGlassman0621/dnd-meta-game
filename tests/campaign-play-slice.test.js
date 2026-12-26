/**
 * Campaign play slice, part 1 (docs/pm/campaign-play-slice/BRIEF.md): the
 * brewery chapter as rows. Built all or none, played through the real DM routes
 * (model stubbed): quests and re-approach, places and waves, the situation
 * clock, chapter advance, secret quarantine, and the failed-build gate.
 * The test characters are invented.
 *
 * Run: npm test campaign-play-slice
 */
import express from 'express';
import { once } from 'node:events';
import db, { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } from './helpers/llmHarness.js';
import { purgeFixtures } from './helpers/purgeFixtures.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);
const throwsCode = async (fn, code, msg) => {
  try { await fn(); check(false, `${msg} (did not throw)`); } catch (e) { check(e.code === code, `${msg} (${e.code}: ${String(e.message).slice(0, 80)})`); }
};

await initDatabase();
const { buildCampaign: buildWith, compileExit, prepareCampaign, templateFill } = await import('../server/services/campaignBuildService.js');
/** These tests are about the rows, not the prose: templates only. The planner has its own file. */
const buildCampaign = (input) => buildWith({ fill: templateFill, ...input });
const C = await import('../server/services/campaignChapterService.js');
const D = await import('../server/services/defeatOutcomeService.js');
const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js');
const { monsterByKey } = await import('../server/services/campaignBuilder/catalogs.js');
const { advanceHours, advanceDays, getClock } = await import('../server/services/scheduleService.js');
const { applyRest } = await import('../server/services/restTimeService.js');
const { ensureAgendaContent } = await import('../server/services/npcComplexityService.js');
const questService = await import('../server/services/questService.js');
const { deleteCampaign } = await import('../server/services/campaignService.js');
const { startBuild, endBuild } = await import('../server/services/buildsInProgress.js');
const { default: campaignRoutes } = await import('../server/routes/campaign.js');
const { default: npcRoutes } = await import('../server/routes/npc.js');
const { default: questRoutes } = await import('../server/routes/quest.js');
const { default: companionRoutes } = await import('../server/routes/companion.js');
const { default: currentPlayer } = await import('../server/middleware/currentPlayer.js').catch(() => ({ default: null }));

const llm = installLlmStub({ strict: false, fallback: 'The road is quiet.' });
const server = await startTurnServer();
for (const m of ['get', 'post']) {
  // Long stretches here make no request; a kept-alive socket the server has closed is retried on a fresh one.
  const send = server[m];
  server[m] = async (...args) => { if (m === 'post') await server.get('/api/dm-session/llm-status').catch(() => {}); return send(...args); };
}
const app = express();
app.use(express.json());
if (typeof currentPlayer === 'function') app.use(currentPlayer);
app.use('/api/campaign', campaignRoutes);
app.use('/api/npc', npcRoutes);
app.use('/api/quest', questRoutes);
app.use('/api/companion', companionRoutes);
const http = app.listen(0);
await once(http, 'listening');
const base = `http://127.0.0.1:${http.address().port}`;
const call = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};

const made = [];
/** A character in a fresh campaign row (not built), with an active session. */
async function fixture(prefix, { session = true } = {}) {
  const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
  await dbRun("UPDATE characters SET level = 1, ability_scores = ?, gold_gp = 5, inventory = '[]' WHERE id = ?", [JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }), f.characterId]);
  if (!session) await dbRun('DELETE FROM dm_sessions WHERE id = ?', [f.sessionId]);
  made.push(f);
  return f;
}
const built = async (prefix, extra = {}, opts = {}) => {
  const f = await fixture(prefix, opts);
  await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed: `${prefix}-seed`, ...extra });
  return f;
};
const rowCount = async (table, campaignId) => Number((await dbGet(`SELECT COUNT(*) AS n FROM ${table} WHERE campaign_id = ?`, [campaignId])).n);
const ROW_TABLES = ['campaign_chapters', 'chapter_places', 'chapter_people', 'chapter_quests', 'campaign_secrets', 'locations', 'quests'];
const mainQuest = async (f) => dbGet("SELECT * FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
const place = async (f, name) => dbGet('SELECT * FROM chapter_places WHERE campaign_id = ? AND name = ?', [f.campaignId, name]);
/** A campaign whose skeleton has two chapters: it ends at level 20, so it starts near it. */
const TWO = { ...BREWERY, levelRange: { min: 17, max: 18 } };

try {
  // ── Build ────────────────────────────────────────────────────────────────
  group('1. The brewery builds as rows');
  const a = await built('TEST_PS_A');
  {
    const camp = await dbGet('SELECT * FROM campaigns WHERE id = ?', [a.campaignId]);
    check(camp.build_state === 'ready' && camp.build_kind === 'rows' && camp.campaign_plan === null, 'the campaign is ready, row-built, and has no plan text');
    const chapter = await C.currentChapter(a.campaignId);
    check(chapter?.number === 1 && chapter.status === 'current' && chapter.title === 'A Most Potent Brew', 'chapter 1 is in play');
    const names = (await dbAll('SELECT name FROM chapter_places WHERE chapter_id = ? ORDER BY id', [chapter.id])).map((p) => p.name);
    check(JSON.stringify(names) === JSON.stringify(["Wizard's Tower Brewing Co.", 'Beer Cellar', 'Mosaic Corridor', 'Well Room', 'The Lab', 'Storeroom', 'The small town']), `the brewery, its five named areas and the town the adventure speaks of (${names.join(', ')})`);
    const locs = await dbAll('SELECT name FROM locations WHERE campaign_id = ?', [a.campaignId]);
    check(locs.length === 7, 'each place is a locations row');
    const glow = await dbGet("SELECT p.*, n.race, n.occupation, n.secret, n.motivation AS npc_motivation FROM chapter_people p JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ? AND p.name = 'Glowkindle'", [a.campaignId]);
    check(glow.role === 'patron' && glow.race === 'Gnome' && glow.occupation === 'Brewer', 'Glowkindle is a gnome brewer and the patron');
    check(glow.secret === null && glow.npc_motivation === null, 'an NPC row carries no secret and no motive');
    const q = await mainQuest(a);
    check(q.title === 'The Beer Cellar' && q.state === 'offered' && q.reward_gold_each === 25 && q.refusable === 1, 'the cellar job: offered, refusable, 25 gold each');
    check((await dbGet('SELECT status FROM quests WHERE id = ?', [q.quest_id])).status === 'offered', 'its quests row is offered, not active');
    const dangers = async (n) => JSON.stringify(safeParse((await place(a, n)).dangers_json, []).map((d) => [d.monster, d.count, d.wave]));
    check(await dangers('Beer Cellar') === JSON.stringify([['giant rat', 4, 1], ['giant rat', 4, 2]]), 'the cellar: eight rats in two waves of four');
    check((await place(a, 'Beer Cellar')).flee_after_kills === 5, 'the rest flee after five are killed');
    check(await dangers('Well Room') === JSON.stringify([['giant centipede', 3, 1]]) && await dangers('The Lab') === JSON.stringify([['giant spider', 1, 1]]) && await dangers('Storeroom') === JSON.stringify([['rat', 1, 1]]), 'centipedes, the spider and the storeroom rat');
    const all = (await dbAll('SELECT dangers_json, defeat_outcomes_json FROM chapter_places WHERE campaign_id = ?', [a.campaignId]));
    check(all.every((p) => safeParse(p.dangers_json, []).every((d) => monsterByKey(d.monster))), 'every creature is a bestiary entry');
    check(all.every((p) => (safeParse(p.dangers_json, []).length > 0) === (safeParse(p.defeat_outcomes_json, []).length > 0)), 'every dangerous place declares what losing means, and no safe one does');
    check(4 * monsterByKey('giant rat').xp === 100, 'one wave is 100 XP, the level-1 single-fight cap');
    const others = await dbAll("SELECT p.name, l.dangers_json FROM chapter_people p JOIN chapter_places l ON l.id = p.place_id WHERE p.campaign_id = ?", [a.campaignId]);
    check(others.every((p) => p.dangers_json === '[]'), 'nobody has been left standing in a monster room');
    check(camp.starting_location === "Wizard's Tower Brewing Co." && (await dbGet('SELECT current_location FROM characters WHERE id = ?', [a.characterId])).current_location === "Wizard's Tower Brewing Co.", 'the character starts at the brewery');
  }

  group('2. One year, from the campaign record');
  const y = await built('TEST_PS_Y', { year: 1374 });
  {
    const camp = await dbGet('SELECT year FROM campaigns WHERE id = ?', [y.campaignId]);
    const ch = await dbGet('SELECT game_year FROM characters WHERE id = ?', [y.characterId]);
    check(camp.year === 1374 && (await getClock(y.campaignId)).year === 1374 && ch.game_year === 1374, 'record, clock and character agree');
    await dbRun('DELETE FROM dm_sessions WHERE id = ?', [y.sessionId]);
    const before = llm.calls?.length ?? 0;
    const r = await server.post('/api/dm-session/start', { characterId: y.characterId, era: { id: 'x', years: '1492 DR', loreContext: 'x' } });
    const s = await dbGet('SELECT * FROM dm_sessions WHERE character_id = ? ORDER BY id DESC LIMIT 1', [y.characterId]);
    check(r.status === 200 && s.game_start_year === 1374, 'a session starts in the campaign year, whatever era the client sends');
    const prompt = safeParse(s.messages, [])[0].content;
    check(prompt.includes('began in 1374 DR') && !prompt.includes('1492 DR') && !prompt.includes('1350'), 'the prompt carries that year and no other');
    check(before >= 0 && (await dbGet('SELECT title FROM dm_sessions WHERE id = ?', [s.id])).title.includes("Wizard's Tower Brewing Co."), 'the session opens at the brewery');
  }

  group('3. All rows or none');
  {
    const f = await fixture('TEST_PS_TX');
    const real = db.transaction.bind(db);
    db.transaction = async (mode) => {
      const tx = await real(mode);
      const execute = tx.execute.bind(tx);
      tx.execute = (q) => (/INSERT INTO chapter_quests/.test(q.sql) ? Promise.reject(new Error('disk full (test)')) : execute(q));
      return tx;
    };
    let threw = null;
    try { await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed: 'x' }); } catch (e) { threw = e; }
    db.transaction = real;
    check(/disk full/.test(threw?.message || ''), 'a failure half way through seeding is reported');
    const left = [];
    for (const t of ROW_TABLES) if (await rowCount(t, f.campaignId)) left.push(t);
    check(left.length === 0, `nothing half-seeded is left behind (${left})`);
    const camp = await dbGet('SELECT build_state, build_error FROM campaigns WHERE id = ?', [f.campaignId]);
    check(camp.build_state === 'failed' && /disk full/.test(camp.build_error), 'the campaign says it failed, and why');
    await dbRun('DELETE FROM dm_sessions WHERE id = ?', [f.sessionId]);
    const calls = (await dbGet('SELECT COUNT(*) AS n FROM ai_call_log')).n;
    const start = await server.post('/api/dm-session/start', { characterId: f.characterId });
    check(start.status === 409 && start.body.code === 'CAMPAIGN_BUILD_FAILED', `a failed build cannot open Play (${start.status} ${start.body?.code})`);
    check((await dbGet('SELECT COUNT(*) AS n FROM ai_call_log')).n === calls && !(await dbGet('SELECT 1 AS ok FROM dm_sessions WHERE character_id = ?', [f.characterId])), 'no model call and no session row');
    const ctx = await server.get(`/api/dm-session/campaign-context/${f.characterId}`);
    check(ctx.body.campaignPlan.buildState === 'failed', 'the client is told "failed", never "loaded"');
    await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed: 'x' });
    check((await C.playGate(f.campaignId)).open, 'building again after a failure works and opens Play');
    await throwsCode(() => buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery' }), 'already_built', 'a built campaign is not built twice');
    await dbRun("UPDATE campaigns SET build_state = 'building' WHERE id = ?", [f.campaignId]);
    startBuild(f.campaignId); // a build really running in this process
    const mid = await server.post('/api/dm-session/start', { characterId: f.characterId });
    endBuild(f.campaignId);
    check(mid.status === 409 && mid.body.code === 'CAMPAIGN_BUILDING', 'a campaign still building does not open Play either');
    await dbRun("UPDATE campaigns SET build_state = 'ready' WHERE id = ?", [f.campaignId]);
    await dbRun('DELETE FROM campaign_chapters WHERE campaign_id = ?', [f.campaignId]);
    check((await C.playGate(f.campaignId)).code === 'CAMPAIGN_BUILD_FAILED', '"ready" with no chapter still does not open');
  }

  group('4. Exits must be something the engine can check');
  {
    const p = (await prepareCampaign({ outline: BREWERY, year: 1374, region: 'R', seed: 'exits', fill: templateFill }))[0];
    const ch = p.chapter;
    for (const exit of [
      { kind: 'quest_state', questId: ch.quests[0].id, state: 'resolved' }, { kind: 'quest_state', questId: ch.quests[0].id, state: 'failed' },
      { kind: 'place_reached', placeId: ch.places[1].id }, { kind: 'person_state', personId: ch.people[0].id, state: 'dead' },
      { kind: 'person_state', personId: ch.people[0].id, state: 'fled' }, { kind: 'item_held', item: 'Potion of Healing' },
      { kind: 'flag_set', flag: `cleared:${ch.places[1].id}` }, { kind: 'flag_set', flag: 'objective:storeroom-rat:lost' },
    ]) check(!!compileExit(exit, ch, p.pieces.quests), `${exit.kind}${exit.state ? ` ${exit.state}` : ''} compiles`);
    for (const [exit, code] of [
      [{ kind: 'the_mood_is_right' }, 'exit_not_compilable'], [{ kind: 'quest_state', questId: 'c9-q1', state: 'resolved' }, 'exit_not_compilable'],
      [{ kind: 'quest_state', questId: ch.quests[0].id, state: 'nearly' }, 'exit_not_compilable'], [{ kind: 'item_held', item: 'Sword of Plot' }, 'exit_not_compilable'],
      [{ kind: 'flag_set', flag: 'made up' }, 'exit_not_compilable'], [{ kind: 'quest_state', questId: ch.quests[0].id, state: 'refused' }, 'exit_is_refusal'], [null, 'exit_not_compilable'],
    ]) await throwsCode(() => compileExit(exit, ch, p.pieces.quests), code, `${JSON.stringify(exit)} is refused by name`);
    const f = await fixture('TEST_PS_EXIT');
    await throwsCode(() => buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline: { ...BREWERY, exits: { 1: { kind: 'the_mood_is_right' } } }, seed: 'e' }), 'exit_not_compilable', 'a whole build with such an exit fails by name');
    check((await dbGet('SELECT build_state FROM campaigns WHERE id = ?', [f.campaignId])).build_state === 'failed' && await rowCount('campaign_chapters', f.campaignId) === 0, 'and leaves a failed campaign with no chapter');
    await throwsCode(() => buildCampaign({ campaignId: f.campaignId, characterId: a.characterId, outlineKey: 'brewery' }), 'character_not_in_campaign', 'somebody else\'s character is refused');
    await throwsCode(() => buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'nope' }), 'outline_unknown', 'an unknown outline is refused');
  }

  // ── Play ─────────────────────────────────────────────────────────────────
  group('5. The prompt: the current chapter only, and no old plan text');
  const two = await fixture('TEST_PS_TWO', { session: false });
  await dbRun('UPDATE campaigns SET campaign_plan = NULL WHERE id = ?', [two.campaignId]);
  await buildCampaign({ campaignId: two.campaignId, characterId: two.characterId, outline: TWO, seed: 'two' });
  let sid;
  {
    check(await rowCount('campaign_chapters', two.campaignId) === 1, 'only the first chapter is written');
    const ahead = safeParse((await dbGet('SELECT skeleton_json FROM campaign_skeletons WHERE campaign_id = ?', [two.campaignId])).skeleton_json, {}).chapters;
    check(ahead.length === 2 && ahead[1].levelBand.min === 19, 'the second is rolled and waiting');
    const r = await server.post('/api/dm-session/start', { characterId: two.characterId });
    check(r.status === 200, `a session starts (${r.status} ${JSON.stringify(r.body).slice(0, 120)})`);
    sid = r.body.sessionId;
    const prompt = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sid])).messages, [])[0].content;
    check(prompt.includes(C.CHAPTER_OPEN) && prompt.includes('Beer Cellar') && prompt.includes('Glowkindle'), 'the chapter block is in the prompt');
    check(!prompt.includes('=== CAMPAIGN PLAN') && !prompt.includes('=== IMPORTED CAMPAIGN PLAN'), 'no plan section');
    // The chapter block, not the whole prompt: its name banks deal from the same tables, and may chance on one.
    const onlyNow = prompt.slice(prompt.indexOf(C.CHAPTER_OPEN), prompt.indexOf(C.CHAPTER_CLOSE));
    check(ahead[1].names.length > 4 && ahead[1].names.every((n) => !onlyNow.includes(n.name)) && !prompt.includes('c2-'), 'nothing of chapter 2 is in it');
    check(prompt.includes('Waiting here: 4 Giant Rat, with more to follow') && prompt.includes('Giant Inferno Spider'), 'the DM is told what waits where');
    check(/The chapter ends when "The Beer Cellar" is resolved/.test(prompt), 'and what ends the chapter');
  }

  group('6. Refusal is an explicit act; the approach is replaced, twice at most');
  {
    const q = await mainQuest(two);
    llm.reply('Glowkindle looks crestfallen as you walk out on the offer. [PLACE_ENTERED: Place="Nowhere Special"]');
    await server.post(`/api/dm-session/${sid}/message`, { action: 'I refuse. I will never take that job. No.' });
    check((await mainQuest(two)).state === 'offered' && (await dbAll('SELECT id FROM quest_approaches WHERE chapter_quest_id = ?', [q.id])).length === 1, 'refusing in prose changes nothing');
    const decline = () => call('POST', `/api/campaign/${two.campaignId}/quest/${q.id}/decline`);
    const approaches = () => dbAll('SELECT * FROM quest_approaches WHERE chapter_quest_id = ? ORDER BY id', [q.id]);
    const r1 = await decline();
    let list = await approaches();
    check(r1.status === 200 && list.length === 2 && list[0].status === 'refused' && list[1].status === 'open' && list[1].fresh === 1, 'the first refusal is on record and a fresh approach is open');
    const r2 = await decline();
    list = await approaches();
    check(r2.body.state === 'offered' && list.length === 3 && list.filter((x) => x.status === 'refused').length === 2, 'the second refusal adds the second fresh approach');
    const r3 = await decline();
    list = await approaches();
    check(r3.status === 200 && list.length === 3 && list.every((x) => x.status === 'refused'), 'the third refusal adds none');
    check((await mainQuest(two)).state === 'refused' && r3.body.freshApproach === null, 'and the quest is refused');
    check((await decline()).status === 409, 'there is nothing left to refuse');
    check((await C.currentChapter(two.campaignId)).status === 'current', 'refusing never advances the chapter');
    check((await call('POST', `/api/campaign/${two.campaignId}/chapter/advance`)).status === 409, 'and the chapter cannot be advanced from here');
    const back = await call('POST', `/api/campaign/${two.campaignId}/quest/${q.id}/accept`);
    check(back.status === 200 && (await mainQuest(two)).state === 'accepted', 'the player may still take the job up while the chapter runs');
    check((await call('POST', `/api/campaign/${two.campaignId}/quest/${q.id}/accept`)).status === 409, 'but not twice');
    check((await call('POST', `/api/campaign/${two.campaignId}/quest/${q.id}/decline`)).status === 409, 'an accepted job cannot be declined');
    check((await call('POST', `/api/campaign/${a.campaignId}/quest/${q.id}/accept`)).status === 409, 'nor can another campaign reach it');
    await call('POST', `/api/quest/${q.quest_id}/complete`);
    await questService.completeQuest(q.quest_id);
    await questService.updateQuest(q.quest_id, { status: 'completed' });
    check((await mainQuest(two)).state === 'accepted' && (await dbGet('SELECT status FROM quests WHERE id = ?', [q.quest_id])).status === 'active', 'the old quest endpoints cannot change its state');
  }

  group('7. Places, waves, the cellar, the reward and the exit — through the route');
  {
    const turn = (action, extra = {}) => server.post(`/api/dm-session/${sid}/message`, { action, ...extra });
    const here = async () => (await C.chapterView(two.campaignId)).chapter.here;
    llm.reply('You walk off. [PLACE_ENTERED: Place="The Moon"]');
    await turn('I wander.');
    check(await here() === "Wizard's Tower Brewing Co.", 'a place the chapter does not have is refused');
    check(safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sid])).messages, []).some((m) => /PLACE_ENTERED was not applied/.test(m.content)), 'and the DM is told');
    llm.reply('Down the steps, and the rats are on you. [PLACE_ENTERED: Place="beer cellar"] [COMBAT_START: Enemies="Giant Rat, Giant Rat, Giant Rat, Giant Rat, Giant Rat, Giant Rat, Giant Rat, Giant Rat"]');
    let r = await turn('I go down.');
    check(await here() === 'Beer Cellar' && (await place(two, 'Beer Cellar')).entered === 1, 'the party is in the cellar');
    const seq1 = await D.runningFight(sid);
    const foes = async (seq) => dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? ORDER BY id', [sid, seq]);
    let rats = await foes(seq1);
    check(rats.length === 4, `the engine fields the waiting wave, four rats, not the eight written (${rats.length})`);
    check(rats.every((e) => e.max_hp === monsterByKey('giant rat').hp), 'with the book numbers');
    const rec = await dbGet('SELECT * FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [sid, seq1]);
    check(rec.wave === 1 && rec.place_id === (await place(two, 'Beer Cellar')).id, 'the fight belongs to the cellar');
    check(!r.body.narrative.includes('PLACE_ENTERED'), 'the marker never reaches the player');
    llm.reply('More! [COMBAT_START: Enemies="Giant Rat, Giant Rat"]');
    await turn('I look around.');
    check((await foes(seq1)).length === 4, 'naming more of them does not bring the next wave early');
    const killAll = async (seq, n = 99) => {
      for (const e of (await foes(seq)).filter((x) => x.status === 'active').slice(0, n)) await dbRun("UPDATE combat_enemies SET current_hp = 0, status = 'dead' WHERE id = ?", [e.id]);
    };
    await killAll(seq1);
    r = await turn('12');
    check(r.body.combatEnd === true && /More are coming at Beer Cellar/.test(r.body.narrative), 'the first wave ends the fight, and more are coming');
    let cellar = await place(two, 'Beer Cellar');
    check(cellar.cleared === 0 && cellar.kills === 4 && cellar.waves_done === 1, 'the cellar is not clear yet');
    check((await mainQuest(two)).state === 'accepted', 'and the job is not done');
    llm.reply('The second wave pours out. [COMBAT_START: Enemies="Giant Rat"]');
    await turn('I hold my ground.');
    const seq2 = await D.runningFight(sid);
    check(seq2 === seq1 + 1 && (await foes(seq2)).length === 4, 'the second wave is four more');
    await killAll(seq2, 1);
    r = await turn('15');
    rats = await foes(seq2);
    check(rats.filter((e) => e.status === 'fled').length === 3 && rats.filter((e) => e.status === 'dead').length === 1, 'on the fifth death the rest flee');
    cellar = await place(two, 'Beer Cellar');
    check(r.body.combatEnd === true && cellar.cleared === 1 && cellar.kills === 5, 'the cellar is clear');
    check((await dbGet('SELECT ending FROM fight_records WHERE session_id = ? AND encounter_seq = ?', [sid, seq2])).ending === 'enemy_fled', 'the ending is on record');
    check((await dbAll("SELECT * FROM fled_enemies WHERE chapter_id = ?", [cellar.chapter_id])).length === 3, 'three rats are out there somewhere');
    check((await mainQuest(two)).state === 'accepted' && (await C.currentChapter(two.campaignId)).status === 'current', 'clearing it is not the end: the pay waits with Glowkindle');
    await dbRun("DELETE FROM fled_enemies WHERE chapter_id = ?", [cellar.chapter_id]);
    const go = (id) => call('POST', `/api/campaign/${two.campaignId}/chapter/go/${id}`);
    check((await go((await place(two, 'The Lab')).id)).status === 409, 'the player cannot go where they have never been');
    const mid = await go((await place(two, 'Beer Cellar')).id);
    check(mid.status === 200 && mid.body.view.chapter.here === 'Beer Cellar', 'but may say the party is at a place they know');
    await dbRun("INSERT INTO combat_turn_state (session_id, encounter_seq, turn_order_json) VALUES (?, 99, '[]')", [sid]);
    check((await go((await place(two, "Wizard's Tower Brewing Co.")).id)).status === 409, 'never in the middle of a fight');
    await dbRun('DELETE FROM combat_turn_state WHERE session_id = ?', [sid]);
    const gold = (await dbGet('SELECT gold_gp, experience FROM characters WHERE id = ?', [two.characterId]));
    llm.reply('You climb back up. [PLACE_ENTERED: Place="Wizard\'s Tower Brewing Co."]');
    r = await turn('I go back to Glowkindle.');
    const after = (await dbGet('SELECT gold_gp, experience FROM characters WHERE id = ?', [two.characterId]));
    check((await mainQuest(two)).state === 'resolved' && after.gold_gp === gold.gold_gp + 25, 'returning resolves the job and pays 25 gold');
    check((after.experience || 0) === (gold.experience || 0), 'no experience is paid for it');
    check(!r.body.narrative.includes('⚙') && r.body.chapter.chapter.status === 'advance_available', 'the chapter may now end: the page shows it, and nothing is announced over the story');
    await C.evaluateChapter(two.campaignId);
    check((await dbGet('SELECT gold_gp FROM characters WHERE id = ?', [two.characterId])).gold_gp === after.gold_gp, 'it pays once');
  }

  group('8. Leave, return, resume; then advance, exactly once');
  {
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE id = ?", [sid]);
    const r = await server.post('/api/dm-session/start', { characterId: two.characterId });
    sid = r.body.sessionId;
    const prompt = async () => safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sid])).messages, [])[0].content;
    check(r.status === 200 && (await prompt()).includes('The Beer Cellar [resolved]') && (await prompt()).includes('[cleared]'), 'a new session reads the same chapter, as it was left');
    check((await C.advanceChapter(two.campaignId, { by: 'session_end' })).success === false, 'session end does not move a chapter the player has not finished with');
    const move = () => C.advanceChapter(two.campaignId, { fill: templateFill });
    const [one, again] = await Promise.all([move(), move()]);
    check([one, again].filter((x) => x.success).length === 1, 'two presses advance once');
    const ch = await C.currentChapter(two.campaignId);
    check(ch.number === 2 && ch.status === 'current', 'chapter 2 is in play');
    check((await dbAll("SELECT status FROM campaign_chapters WHERE campaign_id = ? ORDER BY number", [two.campaignId])).map((x) => x.status).join() === 'advanced,current', 'chapter 1 is advanced');
    check((await C.advanceChapter(two.campaignId)).success === false, 'and chapter 2 cannot be advanced before its own end');
    llm.reply('A new day.');
    await server.post(`/api/dm-session/${sid}/message`, { action: 'I set out.' });
    const p2 = await prompt();
    // recall-in-play: what happened before is in the block as recorded past, and only there.
    const block = p2.slice(p2.indexOf(C.CHAPTER_OPEN), p2.indexOf(C.CHAPTER_CLOSE));
    const chapterText = block.replace(/--- RECORDED PAST[\s\S]*--- END RECORDED PAST ---/, '');
    check(p2.includes('CHAPTER 2') && !chapterText.includes('Beer Cellar') && p2.split(C.CHAPTER_OPEN).length === 2, 'the next turn reads chapter 2 only, in one block');
    check(/The job "The Beer Cellar": .*DONE and finished/.test(block), 'and recalls chapter 1\'s job as finished');
    await dbRun("UPDATE campaign_chapters SET status = 'advance_available', exit_reason = 'condition' WHERE id = ?", [ch.id]);
    check((await move()).next === null && (await C.currentChapter(two.campaignId)) === null, 'the last chapter ends the campaign');
    check((await C.chapterView(two.campaignId)).finished === true && (await C.chapterPromptBlock(two.campaignId)).includes('Every chapter of this campaign has ended'), 'and both the page and the prompt say so');
  }

  group('9. Every exit kind is judged on engine state');
  {
    const f = await built('TEST_PS_PRED', {}, { session: false });
    const ch = await C.currentChapter(f.campaignId);
    const tryExit = async (exit, makeTrue) => {
      await dbRun("UPDATE campaign_chapters SET status = 'current', exit_reason = NULL, exit_json = ? WHERE id = ?", [JSON.stringify(exit), ch.id]);
      await C.evaluateChapter(f.campaignId);
      const before = (await C.currentChapter(f.campaignId)).status;
      await makeTrue();
      await C.evaluateChapter(f.campaignId);
      check(before === 'current' && (await C.currentChapter(f.campaignId)).status === 'advance_available', `${exit.kind}${exit.state ? ` ${exit.state}` : ''}: not before, and then`);
    };
    const lab = await place(f, 'The Lab');
    const people = await C.peopleInChapter(ch.id);
    const q = await mainQuest(f);
    await tryExit({ kind: 'place_reached', ref: lab.id }, () => C.enterPlace(f.campaignId, 'the lab'));
    await tryExit({ kind: 'person_state', ref: people[0].id, state: 'fled' }, () => C.markPersonFled(ch.id, people[0].name));
    await tryExit({ kind: 'person_state', ref: people[1].id, state: 'dead' }, () => dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [people[1].npc_id]));
    await tryExit({ kind: 'item_held', ref: 'Potion of Healing' }, () => dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'Potion of Healing', quantity: 1 }]), f.characterId]));
    await tryExit({ kind: 'flag_set', ref: `cleared:${lab.id}` }, async () => C.recordPlaceFight(await place(f, 'The Lab'), { kills: 1, waveDone: true }));
    await tryExit({ kind: 'quest_state', ref: q.id, state: 'failed' }, async () => {
      await C.acceptQuest(f.campaignId, q.id);
      await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = (SELECT npc_id FROM chapter_people WHERE id = ?)", [q.giver_person_id]);
    });
    check((await mainQuest(f)).state === 'failed', 'a job fails when the one who gave it is dead');
  }

  group('10. The situation clock');
  {
    const f = await built('TEST_PS_CLOCK');
    const s = () => C.currentChapter(f.campaignId);
    const steps = safeParse((await s()).clock_steps_json, []);
    check(steps.length >= 4 && steps.length <= 6, `the skeleton rolled ${steps.length} steps`);
    const rest = await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' });
    check(rest.success && (await s()).clock_done === 1, 'a long rest ticks it once');
    await advanceHours(20 - (await getClock(f.campaignId)).hour, { campaignId: f.campaignId });
    const beforeMidnight = (await s()).clock_done;
    await dbRun('UPDATE characters SET last_long_rest_hour = NULL WHERE id = ?', [f.characterId]); // a day since the last one
    await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'long' });
    check((await s()).clock_done === beforeMidnight + 1, 'a long rest over midnight is still one tick');
    await applyRest({ sessionId: f.sessionId, characterId: f.characterId, type: 'short' });
    check((await s()).clock_done === beforeMidnight + 1, 'a short rest is none');
    llm.reply('Word reaches you.');
    const r = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I get up.' });
    // No announcement (gameplay-systems-review, 2026-12-26): it is heard from somebody who is there, once a reply really says it.
    check(!r.body.narrative.includes('⚙') && r.body.chapter.chapter.clock.consequences.length === 0, 'nothing is announced: until somebody says it, the player has not heard');
    const sent = (await dbGet("SELECT user_message FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]))?.user_message || '';
    check(sent.includes('WORD THAT CAN REACH THEM NOW') && sent.includes(steps[0].consequence), 'the DM is given it, for somebody here to say');
    llm.reply(steps.slice(0, beforeMidnight + 1).map((x) => `"${x.consequence}"`).join(' '));
    const told = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'What is the news?' });
    check(told.body.chapter.chapter.clock.consequences.length === beforeMidnight + 1, 'said, it is known');
    llm.reply('Quiet.');
    const r2 = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I wait.' });
    check(!r2.body.narrative.includes(steps[0].consequence), 'it is told once');
    const done = (await s()).clock_done;
    await advanceDays(1, { campaignId: f.campaignId, reason: 'time_advance' });
    check((await s()).clock_done === done + 1, 'a day passing ticks it');
    const other = (await C.currentChapter(a.campaignId)).clock_done;
    const q = await mainQuest(f);
    await C.acceptQuest(f.campaignId, q.id);
    await advanceDays(10, { campaignId: f.campaignId, reason: 'full_downtime' });
    const ended = await s();
    check(ended.clock_done === steps.length && ended.status === 'advance_available' && ended.exit_reason === 'consequence', 'running it out ends the chapter by consequence');
    check((await mainQuest(f)).state === 'failed', 'the unfinished job has failed');
    check((await C.acceptQuest(f.campaignId, q.id)).success === false, 'and nothing more can be taken up');
    check((await C.currentChapter(a.campaignId)).clock_done === other, 'another campaign\'s clock did not move');
    check((await C.tickSituationClock(f.campaignId, { steps: 3 })).ticked === 0, 'it does not run past its end');
    llm.reply(`${steps.map((x) => x.consequence).join(' ')} ${ended.consequence_exit}`);
    const over = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'What happened?' });
    check(over.body.narrative.includes(ended.consequence_exit) && over.body.chapter.chapter.ended === ended.consequence_exit, 'the player is told how it ended');
    check((await C.advanceChapter(f.campaignId, { by: 'session_end', fill: templateFill })).success === true, 'a consequence ending moves on at session end');
    const idle = await built('TEST_PS_IDLE');
    await advanceDays(30, { campaignId: idle.campaignId });
    check((await C.currentChapter(idle.campaignId)).exit_reason === 'consequence', 'a chapter nobody touches ends through inaction');
    const jr = await built('TEST_PS_TRAVEL', {}, { session: false });
    const { startJourney, completeJourney } = await import('../server/services/travelService.js');
    const j = await startJourney({ campaign_id: jr.campaignId, character_id: jr.characterId, origin_location_id: (await place(jr, 'Beer Cellar')).location_id, destination_location_id: (await place(jr, 'The Lab')).location_id, origin_name: 'A', destination_name: 'B', travel_method: 'walking', distance_miles: 8, estimated_hours: 3 }).catch((e) => { console.log(e.message); return null; });
    if (j) {
      await completeJourney(j.id);
      await completeJourney(j.id);
      check((await C.currentChapter(jr.campaignId)).clock_done === 1, 'a finished journey ticks it once');
    } else check(false, 'a journey could be started');
  }

  // ── Secrets ──────────────────────────────────────────────────────────────
  group('11. No secret reaches a prompt or a page');
  {
    const f = await built('TEST_PS_SEC', { seed: 'secrets-7' }, { session: false });
    const CANARY = 'CANARY-SECRET-NEVER-SHOWN';
    const rows = await dbAll('SELECT * FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId]);
    check(rows.length > 0, `${rows.length} secrets were rolled`);
    for (const r of rows) await dbRun('UPDATE campaign_secrets SET payload_json = ? WHERE id = ?', [r.payload_json.replaceAll('[template]', CANARY), r.id]);
    check((await dbAll('SELECT payload_json FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId])).every((r) => r.payload_json.includes(CANARY)), 'each carries the canary');
    const people = await dbAll('SELECT * FROM chapter_people WHERE campaign_id = ?', [f.campaignId]);
    // The nearest thing to a leak: a secret-holder recruited, and hand-picked as a session NPC.
    const holder = people.find((p) => rows.some((r) => r.person_slot_id === p.slot_id));
    const npcRow = await dbGet('SELECT * FROM npcs WHERE id = ?', [holder.npc_id]);
    await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status) VALUES (?, ?, 'Fighter', 1, 10, 10, 'active')", [holder.npc_id, f.characterId]);
    let agendaCalls = 0;
    check(await ensureAgendaContent(holder.npc_id, async () => { agendaCalls++; return JSON.stringify({ type: 'x', description: CANARY, tells: [] }); }) === null && agendaCalls === 0, 'no hidden agenda is invented for a campaign-built person');
    llm.reply('You arrive.');
    const start = await server.post('/api/dm-session/start', { characterId: f.characterId, customNpcs: [npcRow] });
    check(start.status === 200, `the session starts (${start.status})`);
    const s = start.body.sessionId;
    llm.reply('Glowkindle nods. [COMBAT_START: Enemies="Thug (HP 11, AC 11, ATK +2, DMG 1d6, DEX 0)"]');
    await server.post(`/api/dm-session/${s}/message`, { action: 'I ask everyone for their secrets.' });
    llm.reply('They circle.', 'The companion waits.', 'A pause.');
    await server.post(`/api/dm-session/${s}/message`, { action: '15' });
    const logged = await dbAll('SELECT * FROM ai_call_log WHERE session_id = ? OR character_id = ?', [s, f.characterId]);
    check(logged.length >= 2 && !JSON.stringify(logged).includes(CANARY), `no model call carried it (${logged.length} calls)`);
    const sess = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [s]);
    check(!JSON.stringify(sess).includes(CANARY), 'nor the stored session');
    const prompt = safeParse(sess.messages, [])[0].content;
    const tiers = await dbAll('SELECT complexity_tier FROM npcs WHERE id IN (SELECT npc_id FROM chapter_people WHERE campaign_id = ?)', [f.campaignId]);
    check(tiers.every((t) => ['significant', 'minor', 'surface'].includes(t.complexity_tier)), 'agenda tiers were rolled');
    check(!/agenda/i.test(prompt.slice(prompt.indexOf(C.CHAPTER_OPEN), prompt.indexOf(C.CHAPTER_CLOSE))) && !/HIDDEN AGENDA/i.test(prompt), 'the prompt has no agenda block');
    for (const p of [`/api/campaign/${f.campaignId}`, `/api/campaign/${f.campaignId}/plan`, `/api/campaign/${f.campaignId}/plan/summary`, `/api/campaign/${f.campaignId}/chapter`, '/api/npc', `/api/npc/${holder.npc_id}`, '/api/npc/available/campaign', `/api/quest/character/${f.characterId}`, `/api/companion/character/${f.characterId}`]) {
      const r = await call('GET', p);
      check(!JSON.stringify(r.body ?? '').includes(CANARY), `${p.replace(/\d+/g, ':id')} does not show it`);
    }
    const ctx = await server.get(`/api/dm-session/campaign-context/${f.characterId}`);
    check(!JSON.stringify(ctx.body).includes(CANARY), 'nor the session setup page');
    const { generateCampaignPlan } = await import('../server/services/campaignPlanService.js');
    let refused = null;
    try { await generateCampaignPlan(f.campaignId, f.characterId); } catch (e) { refused = e; }
    check(/built from a chapter outline/.test(refused?.message || '') && (await dbGet('SELECT build_state FROM campaigns WHERE id = ?', [f.campaignId])).build_state === 'ready', 'a row-built campaign cannot be overwritten by a generated plan');
  }

  group('12. Older campaigns');
  {
    const f = await fixture('TEST_PS_OLD', { session: false });
    const plan = { main_quest: { title: 'OLD-PLAN-QUEST', summary: 's', hook: 'h', stakes: 'x', acts: [{ title: 'Act', summary: 'y' }] }, npcs: [] };
    await dbRun('UPDATE campaigns SET campaign_plan = ? WHERE id = ?', [JSON.stringify(plan), f.campaignId]);
    const r = await server.post('/api/dm-session/start', { characterId: f.characterId });
    const prompt = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [r.body.sessionId])).messages, [])[0].content;
    check(r.status === 200 && prompt.includes('OLD-PLAN-QUEST') && !prompt.includes(C.CHAPTER_OPEN), 'a campaign with a plan still plays from its plan');
    await throwsCode(() => buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery' }), 'campaign_has_plan', 'and is not built over');
    const bare = await fixture('TEST_PS_BARE', { session: false });
    check((await server.post('/api/dm-session/start', { characterId: bare.characterId })).status === 200, 'a campaign from before this job with no plan still opens');
    const g = await fixture('TEST_PS_GEN', { session: false });
    const { generateCampaignPlan } = await import('../server/services/campaignPlanService.js');
    llm.reply({ status: 500, error: 'model fell over' });
    let threw = false;
    try { await generateCampaignPlan(g.campaignId, g.characterId); } catch { threw = true; }
    const camp = await dbGet('SELECT build_state FROM campaigns WHERE id = ?', [g.campaignId]);
    const start = await server.post('/api/dm-session/start', { characterId: g.characterId });
    check(threw && camp.build_state === 'failed' && start.status === 409 && start.body.code === 'CAMPAIGN_BUILD_FAILED', 'a plan that failed to generate closes Play too');
    llm.reply(JSON.stringify(plan));
    await generateCampaignPlan(g.campaignId, g.characterId);
    check((await C.playGate(g.campaignId)).open, 'and generating it opens Play');
  }

  group('13. Routes, and deleting a campaign');
  {
    const f = await fixture('TEST_PS_ROUTE', { session: false });
    const outlines = await call('GET', '/api/campaign/outlines');
    check(outlines.status === 200 && outlines.body.some((o) => o.key === 'brewery'), 'the built-in campaigns are listed');
    check((await call('POST', `/api/campaign/${f.campaignId}/build`, {})).status === 400, 'a build needs a character');
    check((await call('POST', `/api/campaign/${f.campaignId}/build`, { character_id: f.characterId, outline: 'brewery', year: 'long ago' })).status === 400, 'and a whole-number year');
    const bad = await call('POST', `/api/campaign/${f.campaignId}/build`, { character_id: f.characterId, outline: 'nope' });
    check(bad.status === 422 && bad.body.code === 'outline_unknown', 'a refusal is named');
    const ok = await call('POST', `/api/campaign/${f.campaignId}/build`, { character_id: f.characterId, outline: 'brewery' });
    check(ok.status === 422 && ok.body.code === 'fill_mostly_templates', 'the route builds with the model, and a model that cannot write fails it');
    await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery' });
    const view = await call('GET', `/api/campaign/${f.campaignId}/chapter`);
    check(view.body.chapter.title === 'A Most Potent Brew' && view.body.chapter.places.length === 1, 'the page shows the places the party has seen');
    check((await call('POST', `/api/campaign/${f.campaignId}/quest/999999/accept`)).status === 409, 'an unknown quest is refused');
    await deleteCampaign(f.campaignId);
    const left = [];
    for (const t of ROW_TABLES) if (await rowCount(t, f.campaignId)) left.push(t);
    check(left.length === 0, `deleting the campaign takes its rows (${left})`);
  }
} catch (e) {
  failed++;
  console.error('  ✗ threw:', e);
} finally {
  restoreLlm();
  await server.close();
  http.close();
  const left = await purgeFixtures(made);
  check(left === 0, `every test character is cleaned up (${left} left)`);
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

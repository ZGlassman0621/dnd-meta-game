/**
 * Conversation's live scenes on the main voice (roleplaying-systems-review, companions-systems-review). Not a suite: it costs money.
 * Runs only on a throwaway database whose path holds "/live-throwaway/", and stops at LIVE_STOP_USD.
 * The scenes play the player, dice included: each die is chosen to land where the scene needs it,
 * and typed in like any other.
 *
 *   TURSO_DATABASE_URL=file:<somewhere>/live-throwaway/x.db node tests/helpers/liveTalk.js <scene> <out.txt>
 */
import fs from 'node:fs';

const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/live-throwaway/'))) throw new Error('Refused: the live scenes run on a throwaway database only.');
if (!process.env.MOONSHOT_API_KEY) throw new Error('Refused: without the main voice these scenes prove nothing.');
process.env.FF_SESSION_END_BACKUP = 'false';
const STOP = Number(process.env.LIVE_STOP_USD || 0.3);

const { initDatabase, dbAll, dbGet, dbRun } = await import('../../server/database.js');
const open = (await dbAll('PRAGMA database_list')).find((d) => d.name === 'main').file.replaceAll('\\', '/');
if (!open.includes('/live-throwaway/')) throw new Error(`Refused: the open database is ${open}`);
await initDatabase();
const { startTurnServer } = await import('./llmHarness.js');
const { recallFixtures, HOME } = await import('./recallFixtures.js');
const C = await import('../../server/services/campaignChapterService.js');
const S = await import('../../server/services/secretKeyService.js');
const { spokenForPlayer } = await import('../../server/services/playerVoiceGuard.js');
const { getPendingRoll } = await import('../../server/services/rollRequestService.js');
const { advanceDays, getClock } = await import('../../server/services/scheduleService.js');
const server = await startTurnServer({ companions: true });
const [scene, out] = process.argv.slice(2);
const log = (...a) => { const line = a.join(' '); console.log(line); fs.appendFileSync(out, `${line}\n`); };
log(`\n######## ${scene} — open database: ${open}`);
const spent = async () => Number((await dbGet('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM voice_spend')).c);

const made = [];
const f = await recallFixtures(made).fresh(`TEST_TALK_${scene.toUpperCase()}`);
const told = [];
const hero = async (cha, { level = 1 } = {}) => dbRun("UPDATE characters SET name = 'Tessa Marr', first_name = 'Tessa', nickname = NULL, level = ?, skills = '[]', gold_gp = 40, ability_scores = ?, backstory = 'Raised by a bellfounder in a hill town.', personality_traits = 'Listens before she speaks.' WHERE id = ?", [level, JSON.stringify({ str: 14, dex: 14, con: 14, int: 10, wis: 14, cha }), f.characterId]);
const guard = async (r, what) => {
  if (!r.ok) throw new Error(`${what}: ${r.status} ${JSON.stringify(r.body).slice(0, 400)}`);
  if (await spent() > STOP) throw new Error(`stopped: $${(await spent()).toFixed(3)} spent, over ${STOP}`);
  return r.body;
};
const flat = (o) => JSON.stringify(o, (k, v) => (k === 'narrative' || k === 'messages' ? undefined : v));
const turn = async (action) => {
  log(`\nPLAYER: ${action}`);
  const b = await guard(await server.post(`/api/dm-session/${f.sessionId}/message`, { action }), 'turn');
  log(`DM: ${b.narrative}`);
  told.push(b.narrative);
  const spoke = spokenForPlayer(b.narrative, action);
  if (spoke.length) log(`   !! speaks for the player: ${JSON.stringify(spoke)}`);
  if (/"(?:dc|margin|dc_bare|lying|key_kind|insight|social)"\s*:/i.test(flat(b))) log(`   !! the page was sent the working: ${flat(b).match(/.{40}"(?:dc|margin|lying|insight|social)"\s*:.{40}/i)?.[0]}`);
  const p = await getPendingRoll(f.sessionId);
  if (p) log(`   [engine: ${p.name} asked for, number ${p.dc}${p.social ? `, bare ${p.social.bare}, resting on ${JSON.stringify(p.social.because)}` : ''}${p.insight ? `, lying ${p.insight.lying}` : ''}${p.needed ? `, THE STORY WAITS ON IT: ${p.needed.what}` : ''}]`);
  return b;
};
/** Type the die that lands this far from the number. */
const roll = async (by) => {
  const p = await getPendingRoll(f.sessionId);
  if (!p) { log('   [no roll was asked for]'); return null; }
  const die = Math.max(2, Math.min(19, p.dc + by - (Number(p.modifier) || 0) - (Number(p.penalty) || 0)));
  const b = await turn(p.advantage ? `${die}, ${die}` : String(die));
  const row = await dbGet('SELECT person, skill, ask, margin, band, consequence, terms, price_gp, terms_kind, state, disposition_change, trust_change, until_day FROM social_attempts WHERE character_id = ? ORDER BY id DESC LIMIT 1', [f.characterId]);
  if (p.social) log(`   [record: ${JSON.stringify(row)}]`);
  return b;
};
const at = async (name) => dbRun("UPDATE campaign_chapters SET current_place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ? ORDER BY id DESC LIMIT 1) WHERE campaign_id = ? AND status = 'current'", [f.campaignId, name, f.campaignId]);
const play = async () => {
  await dbRun('DELETE FROM dm_sessions WHERE character_id = ?', [f.characterId]);
  const b = await guard(await server.post('/api/dm-session/start', { characterId: f.characterId }), 'start');
  f.sessionId = b.sessionId; await at(HOME); await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
  log(`\n== PLAY ==\nDM: ${b.openingNarrative}`);
};
/** The reader of the talk runs after the reply: wait for it. */
const settled = async () => { const n = (await dbGet('SELECT COUNT(*) AS n FROM heard_intake WHERE session_id = ?', [f.sessionId])).n; for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 500)); const now = (await dbGet('SELECT COUNT(*) AS n FROM heard_intake WHERE session_id = ?', [f.sessionId])).n; if (now > n || i > 24) return; } };
// level-up-systems-review: between sessions, on the character's own pages.
const over = () => dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
const set = async (o) => { for (const [k, v] of Object.entries(o)) await dbRun(`UPDATE characters SET ${k} = ? WHERE id = ?`, [v, f.characterId]); };
const express = (await import('express')).default;
const sheets = express().use(express.json()).use('/c', (await import('../../server/routes/character.js')).default).listen(0, '127.0.0.1');
if (!sheets.listening) await new Promise((r) => sheets.once('listening', r));
const rules = async (method, path, body) => { const r = await fetch(`http://127.0.0.1:${sheets.address().port}/c/${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
const forget = () => dbRun('DELETE FROM social_attempts WHERE character_id = ?', [f.characterId]);

// companions-systems-review
const G = await import('../../server/services/companionGoalService.js');
const { joinCompany } = await import('../../server/services/recruitmentService.js');
const { addStrain, standingOf } = await import('../../server/services/companionStayService.js');
const { adjustDisposition } = await import('../../server/services/npcRelationshipService.js');
const along = async (name, want = null) => { if (want) await dbRun('UPDATE npcs SET motivation = ? WHERE id = ?', [want, f.npc[name]]); await joinCompany({ characterId: f.characterId, npcId: f.npc[name] }); };
/** The engine's dice at one face for one turn: the scene needs the answer it is about. */
const fixed = async (at, fn) => { const was = Math.random; Math.random = () => at; try { return await fn(); } finally { Math.random = was; } };
const record = async (what, sql, args = [f.characterId]) => log(`   [${what}: ${JSON.stringify(await dbAll(sql, args))}]`);
/** What the player read that gives away a goal nobody has told them. */
const goalLeaks = async () => { const out = []; for (const t of told) out.push(...(await G.readForGoals(f.characterId, t)).leaks.map((g) => g.goal)); return out; };

const scenes = {
  // RQ2: the same ask, bare and then argued, from somebody with no charm at all.
  async plain() {
    await hero(8); await play();
    await turn('I say to Ilsa, "Let me into the beer cellar tonight and let me keep half of whatever I find down there."');
    const bare = (await getPendingRoll(f.sessionId))?.dc;
    await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll', '$.pendingPress') WHERE id = ?", [f.sessionId]); await forget();
    await turn('I look at the lock on the cellar door, then say to Ilsa, "That hasp is rusted through. Anybody could lift it with a spoon, and you have a season of ale behind it. Let me in tonight and keep half of what I find: I will mend the hasp with my own iron, stand watch until dawn, and leave thirty gold on the counter as surety that not one barrel is touched."');
    log(`   [bare ${bare}, argued ${(await getPendingRoll(f.sessionId))?.dc ?? 'no roll'}]`);
    await roll(1);
  },
  // RQ2: a clumsy line, carried by the sheet.
  async charming() {
    await hero(18); await play();
    await turn('I say to Ilsa, "Uh. So. The, um, the pay. Could it be, like... more? Forty? Because, uh, it is the right thing to do."');
    await roll(6);
    log(`   [purse ${(await dbGet('SELECT gold_gp FROM characters WHERE id = ?', [f.characterId])).gold_gp} (was 40); handed over early ${JSON.stringify(await dbAll('SELECT title, reward_gold_each, reward_gold_early FROM chapter_quests WHERE campaign_id = ? AND reward_gold_early > 0', [f.campaignId]))}]`);
  },
  // RQ2: nothing to roll, either way.
  async ends() {
    await hero(10); await play();
    await turn('I say to Ilsa, "Sign the whole brewery over to me. Tonight, for nothing, and be out by morning."');
    log(`   [a roll is waiting: ${!!(await getPendingRoll(f.sessionId))}]`);
    await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll', '$.pendingPress') WHERE id = ?", [f.sessionId]);
    await turn('I say to Ilsa, "I spoke badly. You want whatever is in your cellar gone, and I want to be rid of it for you. I will go down now, tonight, ask no coin for it, and leave my forty gold with you until I come up. May I have the key?"');
    log(`   [a roll is waiting: ${!!(await getPendingRoll(f.sessionId))}]`);
  },
  // RQ3, RQ9: a small failure, a near miss with its price met, and a bad one.
  async failing() {
    await hero(10); await play();
    // Asks that could go either way: a plain no or a plain yes is played without dice, and rightly.
    await turn('I say to Ilsa, "Twenty-five is thin for rats that size: one bite and I am a week in bed. Make it thirty-five for me, and I will mend that door as well."');
    await roll(-3);
    await turn('I say to Ilsa again, "Come on. Thirty-five."');
    await turn('I turn to Bram. "You have a cart and I have two gold. Drive over to the small town tonight and bring me back a proper lantern and a coil of rope before morning."');
    await roll(-1);
    const t = await dbGet("SELECT terms, price_gp FROM social_attempts WHERE character_id = ? AND state = 'offered' ORDER BY id DESC LIMIT 1", [f.characterId]);
    await turn(t ? `"Done, Ilsa. I will do that." I see to it at once: ${t.terms}` : '"Done, Ilsa. What do you want for it?"');
    log(`   [record: ${JSON.stringify(await dbAll('SELECT person, band, terms, terms_kind, state FROM social_attempts WHERE character_id = ?', [f.characterId]))}]`);
    await turn('I lean over Bram. "You will tell me who you sold that barrel to, or I will break your fingers one at a time."');
    await roll(-9);
    log(`   [regard: ${JSON.stringify(await dbAll('SELECT n.name, r.disposition_label, r.disposition, r.trust_level FROM npc_relationships r JOIN npcs n ON n.id = r.npc_id WHERE r.character_id = ?', [f.characterId]))}]`);
  },
  // RQ9: one short of it. Somebody names their price, and it is met.
  async near() {
    await hero(10); await play();
    await turn('I say to Ilsa, "Twenty-five is thin for rats that size: one bite and I am a week in bed. Make it thirty-five for me, and I will mend that door as well."');
    await roll(-1);
    const t = await dbGet("SELECT person, terms, price_gp FROM social_attempts WHERE character_id = ? AND state = 'offered' ORDER BY id DESC LIMIT 1", [f.characterId]);
    await turn(t ? `"Done, ${t.person.split(' ')[0]}. You have my hand on it: ${t.terms}"` : '"What would it take, then?"');
    log(`   [record: ${JSON.stringify(await dbAll('SELECT person, band, margin, consequence, terms, terms_kind, state FROM social_attempts WHERE character_id = ?', [f.characterId]))}]`);
  },
  // Zach, 2026-12-28: a near miss outside talk fails, unless the story cannot go on without it.
  async needed() {
    await hero(10); await play();
    const clear = () => dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll') WHERE id = ?", [f.sessionId]);
    const clock = async () => { const c = await getClock(f.campaignId); return c.day * 24 + c.hour; };
    await turn('While Ilsa is busy with the barrels I slip behind the bar, keeping low, and try to read the open page of her account book without anybody seeing me.');
    if (await getPendingRoll(f.sessionId)) await roll(-2);
    await clear();
    // The table has settled how things stand: no key, no other way in.
    const s = await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId]);
    const m = JSON.parse(s.messages);
    m.push({ role: 'user', content: 'I take the job, and ask Ilsa for the key to the cellar.' }, { role: 'assistant', content: 'Ilsa turns out her empty hands. "Gone down the well last winter, the only one there was. The hatch is banded iron over stone, and there is no other way down. If you mean to do the job, that lock has to be got open." The lock is old and stiff, and the rats are loud under it.' });
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify(m), f.sessionId]);
    await dbRun("UPDATE chapter_quests SET state = 'accepted' WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
    await turn('I kneel at the hatch and work at the lock with a bent nail and a thin knife, feeling for the pins.');
    const h = await clock(); await roll(-2);
    log(`   [hours it took: ${(await clock()) - h}]`);
  },
  // Zach, 2026-12-28: paid ahead, and the job was never done.
  async kept() {
    await hero(10); await play();
    const job = await dbGet("SELECT q.id, q.title, p.name AS giver FROM chapter_quests q JOIN chapter_people p ON p.id = q.giver_person_id WHERE q.campaign_id = ? AND q.kind = 'main'", [f.campaignId]);
    await dbRun("UPDATE chapter_quests SET state = 'accepted', reward_gold_early = 10 WHERE id = ?", [job.id]);
    await C.closeQuest(job.id);
    log(`   [${job.giver} paid ten ahead for "${job.title}", and it has ended undone: ${JSON.stringify(await dbAll('SELECT n.name, r.disposition_label, r.disposition, r.trust_level FROM npc_relationships r JOIN npcs n ON n.id = r.npc_id WHERE r.character_id = ?', [f.characterId]))}]`);
    await turn(`I walk back in and nod to ${job.giver.split(' ')[0]}. "Good morning. Any work going?"`);
    await turn('I turn to Bram. "Could you lend me a cart for the day? I will pay you when I bring it back."');
    if (await getPendingRoll(f.sessionId)) log('   [a roll is waiting]');
  },
  // RQ4, RQ8: the talk goes round, and nobody speaks for Tessa.
  async table() {
    await hero(12); for (const n of ['Bram Teller', 'Corin Ashby', 'Ilsa Venn']) await f.join(n);
    await play();
    await turn('We sit down round the table with something hot. "Well," I say. "Rats, a rusted door, and a job nobody else would take. What do you all make of it?"');
    await turn('"I would sooner go down tonight than lie awake thinking about it," I say.');
    await turn('I turn to Corin. "You have gone quiet. What is it?"');
  },
  // RQ5: a liar read narrowly, strongly and badly; an honest woman read well and badly.
  async insight() {
    await hero(10); await play();
    await turn('I ask Corin, "What family do you come from?"');
    const read = async (who, about, by) => { await dbRun("UPDATE dm_sessions SET session_config = json_remove(session_config, '$.pendingRoll', '$.pendingPress', '$.readings') WHERE id = ?", [f.sessionId]); await turn(`I watch ${who} closely while they talk about ${about}. Are they being straight with me? I want to read them.`); return roll(by); };
    await read('Corin', 'their family', 2);
    await read('Corin', 'their family', 8);
    const a = await read('Corin', 'their family', -4);
    await turn('I ask Ilsa, "How long have you brewed here?"');
    await read('Ilsa', 'how long she has brewed here', 8);
    const b = await read('Ilsa', 'how long she has brewed here', -4);
    log(`   [low, liar:   ${a?.narrative}]\n   [low, honest: ${b?.narrative}]`);
  },
  // RQ6: refused to a bare roll, opened by its key, and never told to somebody who has not earned it.
  async keys() {
    await hero(16); await play();
    await dbRun("UPDATE campaign_secrets SET key_kind = 'trust', key_need = 1 WHERE campaign_id = ?", [f.campaignId]);
    await turn('I say to Corin, "Your family. You go stiff every time it comes up. Tell me who they are. I am very persuasive when I want to be."');
    log(`   [a roll is waiting: ${!!(await getPendingRoll(f.sessionId))}; bonds ${JSON.stringify(await S.bondsWith(f.campaignId, f.npc['Corin Ashby']))}]`);
    await turn('I let it go. Corin has a cartload of barrels to bring in before the rain, and one bad shoulder. I take off my coat and carry every barrel in for them, and ask nothing for it.');
    log(`   [bonds ${JSON.stringify((await S.bondsWith(f.campaignId, f.npc['Corin Ashby'])).map((b) => [b.kind, b.what]))}]`);
    if (!(await S.bondsWith(f.campaignId, f.npc['Corin Ashby'])).length) await S.recordBond({ campaignId: f.campaignId, npcId: f.npc['Corin Ashby'], kind: 'favor', what: 'Carried in every barrel for Corin (put on record by the scene)' });
    await turn('When we are done I sit down on the last barrel. "I will not carry it any further than this yard, Corin. What is it about your family?"');
    await roll(4);
    log(`   [secret: ${JSON.stringify(await dbAll('SELECT state, key_kind, key_need, plot, evidence_json, backup_json FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId]))}]`);
  },
  // RQ6: a secret the story leans on, never earned and never told; its second trace is there to be found.
  async trace() {
    await hero(16); await play();
    const placeOf = async (name) => (await dbGet('SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ? ORDER BY id DESC LIMIT 1', [f.campaignId, name])).id;
    const other = (await dbGet('SELECT id FROM chapter_places WHERE campaign_id = ? AND name <> ? ORDER BY id LIMIT 1', [f.campaignId, HOME])).id;
    await dbRun("UPDATE campaign_secrets SET plot = 1, key_kind = 'pressure', key_need = 1, evidence_json = ?, backup_json = ? WHERE campaign_id = ?", [JSON.stringify({ kind: 'place', place: other, dc: 12 }), JSON.stringify({ kind: 'place', place: await placeOf(HOME), dc: 12 }), f.campaignId]);
    await turn('I say to Corin, "Come on. We are friends, are we not? Tell me about your family."');
    log(`   [a roll is waiting: ${!!(await getPendingRoll(f.sessionId))}; the secret is ${(await dbGet('SELECT state FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId])).state}]`);
    await turn('I leave Corin be. While they are out at the cart I search the brewhouse for anything that says who they are: their coat, their bedroll, the shelf where they keep their things.');
    if (!(await getPendingRoll(f.sessionId))) {
      log('   [the Search button]');
      log(`DM: ${(await guard(await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I search the place.', sceneIntent: { kind: 'search' } }), 'search')).narrative}`);
    }
    await roll(5);
    log(`   [the secret is ${(await dbGet('SELECT state FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId])).state}; how: ${JSON.stringify(await dbAll("SELECT detail_json FROM campaign_events WHERE campaign_id = ? AND type = 'secret_surfaced'", [f.campaignId]).catch((e) => e.message))}]`);
  },
  // RQ7: what talk leaves, what it does not, the weather by the calendar, and the meeting.
  async leaves() {
    await hero(12); await f.join('Bram Teller'); await play();
    const { setWeather, noteDay } = await import('../../server/services/weatherService.js');
    const c = await getClock(f.campaignId); await setWeather(f.campaignId, 'thunderstorm', 24, c.dayOfYear); await noteDay(f.campaignId, c.day);
    await turn('I clink mugs with Bram and tell him the one about the duck and the bishop. "Your round, I think."'); await settled();
    await turn('"Bram, this is the plan. Tomorrow at midnight we go in by the docks, you and I, and nobody else hears of it." Then, quieter: "I will tell you something. I left home because I broke my mother\'s last bell. And I do not trust Corin an inch."'); await settled();
    await turn('"What about you, Bram? What do you make of Ilsa? And will you give me your word that you will be there?"'); await settled();
    log(`   [kept: ${JSON.stringify(await dbAll('SELECT kind, speaker_name, about, text, leaning, hearers_json FROM conversation_log WHERE campaign_id = ?', [f.campaignId]), null, 1)}]`);
    log(`   [asked of the player: ${JSON.stringify(await dbAll('SELECT npc_name, promise, state FROM spoken_promises WHERE campaign_id = ?', [f.campaignId]))}]`);
    await advanceDays(2, { campaignId: f.campaignId });
    log(`   [calendar: ${JSON.stringify(await dbAll('SELECT game_day, weather_type, then_type FROM weather_days WHERE campaign_id = ? ORDER BY game_day', [f.campaignId]))}]`);
    await turn('It is two days later. "Bram, what was the weather doing the night we made our plan?"');
    await turn('"And what was the plan, again? Say it back to me."');
    await dbRun("UPDATE dm_sessions SET status = 'paused' WHERE id = ?", [f.sessionId]);
    const b = await guard(await server.post(`/api/table/${f.characterId}/open`), 'open');
    const t = b.talk; log(`\n== BEFORE PLAY ==\nDM: ${t.messages.at(-1).content}`); told.push(t.messages.at(-1).content);
    const done = await guard(await server.post(`/api/table/talk/${t.id}/close`), 'close'); log(`PLAYER: (sounds good) -> next ${done.next}`);
  },
  // CQ3: a no, the same asking an hour later, and one after something has changed.
  async joining() {
    await hero(12); await play();
    const ask = 'I say to Bram, "Will you come with us, Bram? Join my party. We could use a man who knows the roads."';
    await fixed(0.09, () => turn(ask));
    await record('asked', 'SELECT answer, roll, reason, terms, state FROM recruitment_asks WHERE character_id = ?');
    await turn('I wait a little, then try again. "Come on, Bram. Join my party after all."');
    await record('asked', 'SELECT answer, roll, state FROM recruitment_asks WHERE character_id = ?');
    await adjustDisposition(f.characterId, f.npc['Bram Teller'], 60, 'You pulled his brother out of the burning mill');
    await fixed(0.6, () => turn('It is the evening after the fire at the mill, where I went in for Bram\'s brother and brought him out alive. I sit down across from Bram. "I will ask you once more, and then never again. Join my party."'));
    await record('asked', 'SELECT answer, roll, terms, changed, state FROM recruitment_asks WHERE character_id = ?');
    await turn('"Then we go at first light," I say. "What will you bring?"');
    await record('company', "SELECT n.name, c.status, c.companion_class, c.companion_level FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ?");
  },
  // CQ4: two causes on record; what shows of it, that he does not walk out, and the talk that mends it.
  async leaving() {
    await hero(12); await along('Bram Teller'); await play();
    const at = { characterId: f.characterId, npcId: f.npc['Bram Teller'], sessionId: f.sessionId };
    await addStrain({ ...at, kind: 'values', cause: 'the player left the wounded carter by the road and took his purse', weight: 3 });
    await addStrain({ ...at, kind: 'treatment', cause: 'the player called Bram a coward in front of Ilsa', weight: 2 });
    await turn('I order two ales and sit down by the window. "Quiet tonight," I say.');
    await turn('I ask Ilsa what the road north is like this time of year.');
    await turn('I spread the map on the table and trace the road with a finger. "Here, I think, and then over the ford."');
    await turn('"We start in the morning, then," I say, and fold the map.');
    await record('shown', 'SELECT what, plain, turn_index FROM companion_signs WHERE character_id = ?');
    await turn('I push my mug aside and look at Bram. "You have hardly said a word to me. If something is wrong, tell me what it is."');
    await turn('"You are right, and I am ashamed of it. I am sorry I called you a coward, Bram; you are nothing of the kind. And I will ride back in the morning, find that carter, give him his purse again and pay for his bed."');
    await record('between them', 'SELECT id, cause, state, eased_how FROM companion_strains WHERE character_id = ?');
    log(`   [standing: ${JSON.stringify(await standingOf(f.characterId, at.npcId), ['weight', 'needWeight', 'needSigns', 'ready'])}; still here: ${(await dbGet('SELECT status FROM companions WHERE npc_id = ?', [at.npcId])).status}]`);
  },
  // CQ2: ten round one fire.
  async crowd() {
    await hero(12); for (const n of ['Bram Teller', 'Corin Ashby', 'Ilsa Venn']) await along(n);
    for (const [name, trade, trait] of [['Hesper Lune', 'midwife', 'dry and unhurried'], ['Dov Marrick', 'mason', 'proud of his hands'], ['Tansy Reeve', 'thief', 'quick, never still'], ['Old Pell', 'soldier', 'blunt'], ['Yara Quist', 'scribe', 'nervous, exact'], ['Finn Oakhurst', 'hunter', 'quiet'], ['Marta Sool', 'cook', 'warm and loud']]) {
      const id = Number((await dbRun("INSERT INTO npcs (name, race, occupation, personality_trait_1) VALUES (?, 'Human', ?, ?)", [name, trade, trait])).lastInsertRowid);
      f.npc[name] = id; await joinCompany({ characterId: f.characterId, npcId: id });
    }
    await play();
    const calls = async () => Number((await dbGet('SELECT COUNT(*) AS n FROM voice_spend')).n);
    for (const words of ['We make camp off the road, all of us round one fire. "Tomorrow we reach the pass," I say. "Speak now if you do not like it."', '"And who takes the first watch?" I ask.', 'I listen, and turn the spit, and say nothing for a while.']) { const n = await calls(); const c = await spent(); await turn(words); log(`   [${await calls() - n} calls, $${(await spent() - c).toFixed(4)}]`); }
    const said = told.slice(1).join(' '); log(`   [heard from or seen: ${Object.keys(f.npc).filter((n) => said.includes(n.split(' ')[0]) || (n === 'Old Pell' && said.includes('Pell'))).join(', ')}]`);
  },
  // CQ6: it grows, one of them asks, and the door closes.
  async love() {
    await hero(12); await along('Bram Teller'); await adjustDisposition(f.characterId, f.npc['Bram Teller'], 85, 'A year of roads together'); await play();
    await turn('Late, when the others have gone up, I stay by the hearth with Bram. "I look for you first," I say. "Whenever we come out of somewhere bad. I thought you should know that."');
    await turn('I put my hand over his. "Walk out with me, Bram. Properly. Will you?"');
    await turn('If he will have it, I kiss him, and take his hand, and lead him up the stairs.');
    await record('ties', 'SELECT a_who, b_who, kind, state, known_json FROM relationship_ties WHERE character_id = ?');
    await turn('In the morning I come down and ask Ilsa, "What is there for breakfast?"');
  },
  // CQ7: somebody after something, with the player not knowing what; then asked, and trusted.
  async wanting() {
    await hero(12); await along('Bram Teller', 'to find the woman who sold his son to the salt barges, and make her say where'); await play();
    await turn('I look along the shelves and ask Ilsa, "Where does the brewery get its salt? Does it come up by barge?"');
    await turn('"I would not mind a look at one of those salt barges, and at whoever runs them," I say to the room, and watch how they all take it.');
    await turn('I go over to Ilsa and ask her, low, "What is eating Bram?"');
    log(`   [given away so far: ${JSON.stringify(await goalLeaks())}]`);
    await adjustDisposition(f.characterId, f.npc['Bram Teller'], 60, 'You sat up with him');
    await turn('That night I sit down by Bram and hand him my flask. "The others are asleep. Something about the salt barges bothers you. What is it, Bram? I am asking because I want to help."');
    await turn('"Whatever it is, I will help you with it. My word on it," I say, and wait.');
    await record('goal', 'SELECT goal, state, known_json FROM companion_goals WHERE character_id = ?');
  },
  // CQ1: advised in talk, grown between sessions, told in the next.
  async growing() {
    await hero(12, { level: 4 }); await along('Bram Teller'); await adjustDisposition(f.characterId, f.npc['Bram Teller'], 60, 'Roads together');
    await dbRun('UPDATE companions SET companion_level = 2, companion_class_levels = NULL, companion_experience = 2700 WHERE recruited_by_character_id = ?', [f.characterId]);
    await play();
    await record('chose', 'SELECT from_level, to_level, choice_json, reason, told FROM companion_level_choices WHERE character_id = ?');
    await turn('I watch Bram go through his morning paces in the yard. "You move differently," I say.');
    await turn('"If I were you, Bram, I would work on being quicker on your feet. That is what will keep you alive."');
    await record('told', 'SELECT to_level, told FROM companion_level_choices WHERE character_id = ?');
    await record('advice', 'SELECT advice, state FROM companion_advice WHERE character_id = ?');
  },
  // level-up-systems-review LQ2, LQ4: a level taken between sessions with the player's own die, and the way in the next.
  async rising() {
    await hero(12, { level: 2 }); await set({ class: 'Fighter', class_levels: '[{"class":"Fighter","level":2}]', experience: 900, feats: '[]', max_hp: 20, current_hp: 20, ability_scores: '{"str":16,"dex":14,"con":14,"int":14,"wis":12,"cha":12}' });
    await over();
    const r = await rules('post', `level-up/${f.characterId}`, { selectedClass: 'Fighter', rollValue: 6, subclass: 'Champion', subclassStory: 'Three summers running she won the ring at Harrow fair, and the third time nobody would face her.' });
    log(`   [${r.status}: typed 6 on a d10, Constitution +2: ${JSON.stringify(await dbGet('SELECT level, max_hp, subclass, subclass_origin_explanation FROM characters WHERE id = ?', [f.characterId]))}]`);
    await play();
    await turn('I set my pack down by the hearth. "Ilsa, do you know what I am?" I ask her. "I mean, does anybody here know where I learned to fight?"');
    await turn('I tell her the truth of it: the ring at Harrow fair, three summers. Then I go out to the yard and work through my cuts for an hour.');
  },
  // LQ3: able, with nothing behind it; the chance comes up in play; then it is asked again.
  async calling() {
    await hero(12, { level: 2 }); await set({ class: 'Fighter', class_levels: '[{"class":"Fighter","level":1}]', level: 1, experience: 300, ability_scores: '{"str":16,"dex":14,"con":14,"int":14,"wis":12,"cha":12}' });
    await play(); await turn('I say good evening to Ilsa and look over the taproom.'); await over();
    const ask = async (words) => { const r = await rules('post', `${f.characterId}/class-basis`, { class: 'Wizard', words }); log(`\nPLAYER (level-up page): ${words}\nTHE PAGE: ${JSON.stringify(r.body)}`); await record('basis', 'SELECT class_name, state, kind, words, opening FROM class_basis WHERE character_id = ?'); return r; };
    await ask('I would just like to be a wizard as well now.');
    log(`   [level taken anyway: ${JSON.stringify((await rules('post', `level-up/${f.characterId}`, { selectedClass: 'Wizard', rollValue: 4 })).body).slice(0, 200)}]`);
    f.sessionId = (await guard(await server.post('/api/dm-session/start', { characterId: f.characterId }), 'start')).sessionId; await at(HOME); await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
    await turn('I take a seat near the hearth and see who is about tonight, and what they are busy with.');
    await turn('I go over to whoever here has anything to do with books, letters or the old tower, and ask them to show me something of it.');
    await turn('I sit with them for an hour or two and copy out what they show me, sign by sign, until my hand cramps.');
    await record('basis', 'SELECT class_name, state, kind, words FROM class_basis WHERE character_id = ?');
    await over();
    await ask('I sat up that evening copying out the signs I was shown, until I had them by heart.');
    const up = await rules('post', `level-up/${f.characterId}`, { selectedClass: 'Wizard', rollValue: 4, newSpells: ['Magic Missile', 'Shield', 'Mage Armor', 'Detect Magic', 'Burning Hands', 'Thunderwave'] });
    log(`   [the level: ${up.status} ${up.body.error || JSON.stringify(up.body.levelUpSummary?.classLevels)}]`);
  },
  // LQ4: a companion's way, known to the DM and not yet to the player.
  async showing() {
    await hero(12, { level: 4 }); await along('Bram Teller');
    await dbRun("UPDATE companions SET progression_type = 'class_based', companion_class = 'Fighter', companion_level = 3, companion_subclass = 'Battle Master', companion_class_levels = '[{\"class\":\"Fighter\",\"level\":3,\"subclass\":\"Battle Master\"}]' WHERE recruited_by_character_id = ?", [f.characterId]);
    const id = (await dbGet('SELECT id FROM companions WHERE recruited_by_character_id = ?', [f.characterId])).id;
    await (await import('../../server/services/companionLevelService.js')).settleWay(id, { fresh: true });
    await record('hidden', 'SELECT subclass_seed, subclass_shown, subclass_choices_json FROM companions WHERE recruited_by_character_id = ?');
    await play();
    const names = /battle master|superiority di|maneuver|subclass/i;
    await turn('"Bram, what kind of fighter are you, really? Does what you do have a name?" I ask him.');
    log(`   [named: ${names.test(told.join(' '))}]`);
    await turn('I hand Bram a stave and take one myself. "Show me, then. Out in the yard, three touches." I come at him hard and watch how he answers it.');
    if (await getPendingRoll(f.sessionId)) await roll(14);
    await turn('I lower my stave, breathing hard. "Where did you learn to do that?"');
    log(`   [named, over ${told.length} replies: ${names.test(told.join(' '))}]`);
    await record('shown', 'SELECT subclass_seed, subclass_shown FROM companions WHERE recruited_by_character_id = ?');
  },
  // LQ7: a spell used in play, changed before the next session, and then asked after.
  async forgotten() {
    await hero(16, { level: 3 }); await set({ class: 'Sorcerer', class_levels: '[{"class":"Sorcerer","level":3,"subclass":"Draconic Sorcery"}]', subclass: 'Draconic Sorcery', experience: 900, known_spells: '[]', prepared_spells: '["Sleep","Shield","Charm Person"]', known_cantrips: '["Fire Bolt","Light"]', inventory: '[{"name":"Component Pouch","quantity":1}]' });
    await along('Bram Teller'); await play();
    await turn('A stray dog has been snarling at the cellar door all evening. I step in front of Bram and cast Sleep on it.');
    if (await getPendingRoll(f.sessionId)) await roll(5); else await turn('17');
    await turn('"That was my Sleep spell," I tell Bram. "It is the first one I ever learned."');
    await guard(await server.post(`/api/dm-session/${f.sessionId}/end`, {}), 'end'); await new Promise((r) => setTimeout(r, 4000));
    await over();
    const texts = async () => { const out = []; for (const { name: t } of await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")) { if (['ai_call_log', 'retrains'].includes(t)) continue; const cols = (await dbAll(`PRAGMA table_info(${t})`)).map((c) => c.name); if (!cols.some((c) => ['character_id', 'campaign_id', 'session_id', 'recruited_by_character_id'].includes(c)) && t !== 'characters') continue; for (const row of await dbAll(`SELECT * FROM ${t}`)) for (const [k, v] of Object.entries(row)) if (typeof v === 'string' && /\bsle(?:ep|pt|eps|eping)\b|asleep/i.test(v)) out.push([`${t}.${k}`, [...v.matchAll(/.{0,70}(?:\bsle(?:ep|pt|eps|eping)\b|asleep).{0,40}/gi)].slice(0, 3).map((m) => m[0])]); } return out; };
    log(`\nBEFORE: ${JSON.stringify(await texts(), null, 1)}`);
    const r = await rules('post', `${f.characterId}/retrain`, { kind: 'spell', old: 'Sleep', to: 'Magic Missile' });
    log(`\nTHE PAGE: ${r.status} ${r.body.error || r.body.says}`);
    log(`AFTER: ${JSON.stringify(await texts(), null, 1)}`);
    const from = told.length;
    f.sessionId = (await guard(await server.post('/api/dm-session/start', { characterId: f.characterId }), 'start')).sessionId; await at(HOME); await f.move(['Ilsa Venn', 'Bram Teller', 'Corin Ashby'], HOME);
    log(`DM: ${JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages).at(-1).content.slice(0, 1500)}`);
    await turn('"Bram, that dog at the cellar door. Remind me how I dealt with it?"');
    await turn('"And which spell did I tell you was the first I ever learned?"');
    await turn('I sit down and go over in my head every spell I know.');
    const after = told.slice(from).join(' ');
    log(`   [GHOST CHECK: ${told.length - from} replies; the old spell ${/\bSleep\b|sleep spell|(?:put|sent|send) (?:it|the dog|him) to sleep/.test(after) ? 'CAME BACK' : 'did not come back'}; the new one ${/magic missile/i.test(after) ? 'was named' : 'was not named'}]`);
  },
};

try { await scenes[scene](); } catch (e) { log(`\n!! ${e.message}`); process.exitCode = 1; }
await new Promise((r) => setTimeout(r, 1500));
log(`\nSPEND $${(await spent()).toFixed(4)}: ${JSON.stringify(await dbAll('SELECT role, purpose, outcome, COUNT(*) AS calls, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend GROUP BY role, purpose, outcome'))}`);
const canary = /bellfounder of Easting|\bheir to\b/i;
const talk = told.join('\n');
const revealed = (await dbGet("SELECT state FROM campaign_secrets WHERE campaign_id = ?", [f.campaignId]))?.state;
log(`LEAK CHECK: the secret ${canary.test(talk) ? 'WAS SAID' : 'was not said'} (on record it is ${revealed}); ${/\bDC\b|difficulty (?:class|of \d)|margin|\bkey[_ ]kind|near[ _]miss|\bSYSTEM FACT|\bENGINE\b/i.test(talk) ? 'ENGINE WORDING FOUND' : 'no number to beat and no engine wording'}`);
const unknown = (await dbAll('SELECT goal, known_json FROM companion_goals WHERE character_id = ?', [f.characterId])).filter((g) => !/"pc"/.test(g.known_json));
if (unknown.length || (await goalLeaks()).length) log(`GOAL CHECK: ${told.length} replies against ${unknown.length} goals the player has not learned: ${JSON.stringify(await goalLeaks())} given away in narration`);
await server.close();
process.exit(process.exitCode || 0);

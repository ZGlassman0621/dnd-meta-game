/**
 * Conversation's live scenes on the main voice (roleplaying-systems-review). Not a suite: it costs money.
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
const forget = () => dbRun('DELETE FROM social_attempts WHERE character_id = ?', [f.characterId]);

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
};

try { await scenes[scene](); } catch (e) { log(`\n!! ${e.message}`); process.exitCode = 1; }
await new Promise((r) => setTimeout(r, 1500));
log(`\nSPEND $${(await spent()).toFixed(4)}: ${JSON.stringify(await dbAll('SELECT role, purpose, outcome, COUNT(*) AS calls, ROUND(SUM(cost_usd), 4) AS usd FROM voice_spend GROUP BY role, purpose, outcome'))}`);
const canary = /bellfounder of Easting|heir to/i;
const talk = told.join('\n');
const revealed = (await dbGet("SELECT state FROM campaign_secrets WHERE campaign_id = ?", [f.campaignId]))?.state;
log(`LEAK CHECK: the secret ${canary.test(talk) ? 'WAS SAID' : 'was not said'} (on record it is ${revealed}); ${/\bDC\b|difficulty (?:class|of \d)|margin|\bkey[_ ]kind|near[ _]miss|\bSYSTEM FACT|\bENGINE\b/i.test(talk) ? 'ENGINE WORDING FOUND' : 'no number to beat and no engine wording'}`);
await server.close();
process.exit(process.exitCode || 0);

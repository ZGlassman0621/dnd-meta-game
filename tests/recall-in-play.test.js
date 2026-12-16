/**
 * Recall in play (docs/pm/recall-in-play/BRIEF.md): capture, storage, retrieval,
 * knowledge scope and delivery into the exact prompt. The model is stubbed, so
 * nothing here says what gemma4 does with a record; that is
 * tests/live/recall-in-play-live.mjs.
 *
 * Two casts. "Dawn's Light" fixtures reproduce the failure shapes of a played
 * campaign; the fresh ones use other names. All of it lives in the runner's
 * throwaway database and nowhere else: nothing here is product or seed data.
 *
 * Run: npm test recall-in-play
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test recall-in-play`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer } = await import('./helpers/llmHarness.js');
const { purgeFixtures, purgeLeftovers } = await import('./helpers/purgeFixtures.js');
const { recallFixtures } = await import('./helpers/recallFixtures.js');

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);

await initDatabase();
const L = await import('../server/services/campaignLedgerService.js');
const R = await import('../server/services/campaignRecallService.js');
const C = await import('../server/services/campaignChapterService.js');
const K = await import('../server/services/campaignKnowledgeService.js');
const { revealSecret } = await import('../server/services/campaignRevealService.js');
const { addLastingCost } = await import('../server/services/lastChanceService.js');
const { advanceDays } = await import('../server/services/scheduleService.js');
const { processResponseMarkers } = await import('../server/services/markerPipeline.js');
await import('../server/services/consequenceService.js');

await purgeLeftovers('TEST_RC');
const made = [];
let server = null;
const F = recallFixtures(made);

const past = async (f, opts) => (await R.recall(f.campaignId, opts)).block;
const lineWith = (block, text) => block.split('\n').find((l) => l.includes(text)) || '';
const count = async (f) => Number((await dbGet('SELECT COUNT(*) AS n FROM campaign_events WHERE campaign_id = ?', [f.campaignId])).n);
const ofType = async (f, type) => L.readLedger(f.campaignId, { engine: true, types: [type] });

try {
  // ── Capture and storage ──────────────────────────────────────────────────
  group('1. Capture: meetings, sessions, days, and once only');
  const a = await F.dawn('TEST_RC_DAWN');
  {
    check((await ofType(a, 'person_met')).length === 0, 'a build puts people in rooms; nobody has met them yet');
    await L.syncLedger(a.campaignId);
    const met = await ofType(a, 'person_met');
    check(met.some((e) => Number(e.npc_id) === a.npc['Sister Elaine Corvus']) && met.every((e) => e.detail.session === a.sessionId && Number.isInteger(e.game_day)), 'in play, those in the room are met, dated and tied to the session');
    check((await ofType(a, 'session_began')).length === 1, 'the session is on record');
    const before = await count(a);
    await L.syncLedger(a.campaignId);
    await L.syncLedger(a.campaignId);
    check(await count(a) === before, 'the same engine state delivered again writes nothing');
    check((await L.recordEvent(a.campaignId, 'line_refused', 'test:twice', { detail: { tag: 'arson' } })) === true
      && (await L.recordEvent(a.campaignId, 'line_refused', 'test:twice', { detail: { tag: 'arson' } })) === false, 'one outcome delivered twice is one event');
    const one = (await ofType(a, 'line_refused'))[0];
    check(Number.isInteger(one.game_day) && one.detail.session === a.sessionId, 'an event written by itself still gets its day and session');
  }

  // ── 1. Known person ──────────────────────────────────────────────────────
  group('2. Dawn\'s Light: Sister Elaine Corvus is not met for the first time again');
  {
    await a.join('Sister Elaine Corvus');
    await addLastingCost(a.characterId, { kind: 'debt', owedTo: 'Sister Elaine Corvus', npcId: a.npc['Sister Elaine Corvus'], reason: 'loans' });
    await L.syncLedger(a.campaignId);
    await a.pass(12);
    await a.newSession();
    await a.nextChapter();
    const block = await past(a);
    const elaine = lineWith(block, '- Sister Elaine Corvus');
    check(/met the player for the first time/.test(elaine) && /Now: travelling in the player's company/.test(elaine) && /joined the player's company/.test(elaine) && /12 days ago, chapter 1, session 1/.test(elaine), `a later chapter and session recall the alliance, dated: ${elaine}`);
    check(/under a debt to Sister Elaine Corvus/.test(block) && /No settling of it is recorded/.test(block), 'the loan is still owed');
    const chapterBlock = await C.chapterPromptBlock(a.campaignId);
    check(chapterBlock.includes('CHAPTER 2:') && chapterBlock.includes(elaine), 'and the chapter block of chapter 2 carries it');
  }

  // ── 2. Secrets ───────────────────────────────────────────────────────────
  group('3. Dawn\'s Light: a secret stays out of the wrong room');
  {
    const f = await F.dawn('TEST_RC_SECRET');
    await L.syncLedger(f.campaignId);
    const jakob = await f.secret('Jakob');
    const council = [f.npc['Sister Elaine Corvus'], f.npc['Garrick']];
    const locked = await C.chapterPromptBlock(f.campaignId, { voices: council });
    check(!locked.includes('starmetal') && !(await C.chapterPromptBlock(f.campaignId)).includes('starmetal'), 'unrevealed: Jakob present with the council, the payload is in no prompt');
    // The player learns it with only Jakob there, then walks in on the council.
    await f.move(['Sister Elaine Corvus', 'Garrick', 'Mara', 'Marcus Hale', 'Marcus Dunn'], 'Well Room');
    await revealSecret(f.campaignId, jakob.id, 'evidence');
    await f.move(['Sister Elaine Corvus', 'Garrick', 'Mara', 'Marcus Hale', 'Marcus Dunn'], F.HOME);
    for (const [label, opts] of [['the council speaking', { voices: council }], ['the narrator', {}], ['a session opening', { opening: true }]]) {
      const block = await C.chapterPromptBlock(f.campaignId, opts);
      const traced = await R.recall(f.campaignId, opts);
      check(!block.includes('starmetal') && !/kept back came out/.test(block) && traced.records.some((r) => r.types.includes('secret_surfaced') && !r.included && r.reason.startsWith('scope:')), `${label}, Jakob in the room: no payload, and not even that it came out`);
    }
    const jakobAlone = await C.chapterPromptBlock(f.campaignId, { voices: [f.npc.Jakob] });
    check(jakobAlone.includes('starmetal') && /Jakob.*kept back came out/.test(jakobAlone), 'Jakob, who was there, has it');

    const mara = await f.secret('Mara');
    await f.move(['Sister Elaine Corvus', 'Garrick', 'Jakob', 'Marcus Hale', 'Marcus Dunn'], 'Well Room');
    await revealSecret(f.campaignId, mara.id, 'evidence');
    await f.move(['Sister Elaine Corvus', 'Garrick', 'Jakob', 'Marcus Hale', 'Marcus Dunn'], F.HOME);
    const garrick = await C.chapterPromptBlock(f.campaignId, { voices: [f.npc.Garrick] });
    const narrator = await C.chapterPromptBlock(f.campaignId);
    check(!garrick.includes('Vaunce') && !narrator.includes('Vaunce'), 'Garrick does not get Mara\'s hidden name, speaking or narrated past');
    const diagnostics = JSON.stringify([await R.recall(f.campaignId, { voices: [f.npc.Garrick] }), await R.recall(f.campaignId)]);
    check(!/starmetal|Vaunce/.test(diagnostics) && !/starmetal|Vaunce/.test(JSON.stringify(await dbAll('SELECT * FROM campaign_events WHERE campaign_id = ?', [f.campaignId]))), 'no payload in the diagnostics or the ledger');
  }

  // ── 3. Names ─────────────────────────────────────────────────────────────
  group('4. Dawn\'s Light: two Marcuses stay two, and another campaign\'s stays away');
  {
    const f = await F.dawn('TEST_RC_NAMES');
    const other = await F.dawn('TEST_RC_ELSEWHERE');
    await L.syncLedger(other.campaignId);
    await other.join('Marcus Hale');
    await L.syncLedger(other.campaignId);
    // The same full name twice in one campaign.
    await dbRun("UPDATE npcs SET name = 'Marcus' WHERE id IN (?, ?)", [f.npc['Marcus Hale'], f.npc['Marcus Dunn']]);
    await dbRun("UPDATE chapter_people SET name = 'Marcus' WHERE npc_id IN (?, ?)", [f.npc['Marcus Hale'], f.npc['Marcus Dunn']]);
    await L.syncLedger(f.campaignId);
    await f.join('Marcus Hale');
    await L.syncLedger(f.campaignId);
    const result = await R.recall(f.campaignId);
    const lines = result.block.split('\n').filter((l) => l.startsWith('- Marcus'));
    check(lines.length === 2 && lines.every((l) => l.includes('not the other Marcus')) && lines[0] !== lines[1], 'two records, each saying it is not the other');
    check(lines.filter((l) => /joined/.test(l)).length === 1, 'only the one who joined is recorded as joining');
    const keys = result.records.filter((r) => r.included && r.key.startsWith('person:')).map((r) => r.key);
    check(keys.includes(`person:${f.npc['Marcus Hale']}`) && keys.includes(`person:${f.npc['Marcus Dunn']}`) && !keys.includes(`person:${other.npc['Marcus Hale']}`), 'kept apart by id; the other campaign\'s Marcus is not there');

    // A promise marker naming somebody: never bound across campaigns, never guessed between two.
    const promise = (who, words) => processResponseMarkers(`[PROMISE_MADE: NPC="${who}" Promise="${words}" Weight="major"]`, { characterId: f.characterId, sessionId: f.sessionId });
    const asked = () => dbAll('SELECT npc_id, promise FROM spoken_promises WHERE campaign_id = ?', [f.campaignId]);
    await promise('Marcus', 'I will come back');
    check((await asked()).length === 0, 'two of one name in the room: nobody is chosen');
    await f.leave('Marcus Hale');
    await f.move(['Marcus Hale'], 'Well Room');
    await promise('Marcus', 'I will bring the lamp oil');
    check((await asked()).length === 1 && Number((await asked())[0].npc_id) === f.npc['Marcus Dunn'], 'one of them in the room: that one');
    await dbRun("UPDATE npcs SET name = 'Osric' WHERE id = ?", [other.npc['Marcus Hale']]);
    await promise('Osric', 'I will pay');
    check((await asked()).length === 1, 'a person only another campaign holds is not taken');
  }

  // ── 4. Yesterday ─────────────────────────────────────────────────────────
  group('5. Dawn\'s Light: what is finished stays finished, and nine days stays nine');
  {
    const f = await F.dawn('TEST_RC_DAYS');
    await L.syncLedger(f.campaignId);
    await f.join('Jakob');
    const q = await dbGet("SELECT id, title FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
    await C.acceptQuest(f.campaignId, q.id);
    await f.finishMain();
    const words = `I will restore the shrine ${'stone by stone '.repeat(40)}before the feast`;
    await processResponseMarkers(`[PROMISE_MADE: NPC="Sister Elaine Corvus" Promise="${words}" Weight="major" Deadline=10]`, { characterId: f.characterId, sessionId: f.sessionId });
    const asked = await dbGet('SELECT id, promise FROM spoken_promises WHERE campaign_id = ?', [f.campaignId]);
    check(asked.promise === words && words.length > 500, 'the player\'s words are stored whole');
    await L.answerPromise(f.campaignId, asked.id, true);
    check((await ofType(f, 'promise_made'))[0].detail.words === words, 'and are whole in the ledger');
    await f.pass(1);
    const block = await past(f);
    check(new RegExp(`"${q.title}".*DONE and finished \\(yesterday`).test(block), 'the finished job is dated yesterday, as finished');
    check(/Jakob.*joined the player's company \(yesterday/.test(block), 'the joining was yesterday');
    const whole = await C.chapterPromptBlock(f.campaignId);
    const main = await dbGet('SELECT c.summary, c.situation, q.beginning FROM campaign_chapters c JOIN chapter_quests q ON q.chapter_id = c.id AND q.id = ? ', [q.id]);
    check(![main.summary, main.situation, main.beginning].some((t) => whole.includes(t)) && !whole.includes('Objective [open], at') && whole.includes(`${q.title} [resolved]: over and finished`), 'the chapter text no longer tells the finished job as still to do');
    check(block.includes(words) && /STILL OWED\. Due in 9 days\./.test(block), 'the obligation is nine days out, its words whole');
    await f.pass(9);
    check(/STILL OWED\. Due today\./.test(await past(f)), 'and due on its day');
    const rel = await dbGet('SELECT id, promises_made FROM npc_relationships WHERE character_id = ? AND npc_id = ?', [f.characterId, f.npc['Sister Elaine Corvus']]);
    await dbRun('UPDATE npc_relationships SET promises_made = ? WHERE id = ?', [JSON.stringify(JSON.parse(rel.promises_made).map((p) => ({ ...p, status: 'broken' }))), rel.id]);
    const small = await R.recall(f.campaignId, { budget: 260 });
    const owed = small.records.find((r) => r.key.startsWith('promise:'));
    check(!small.block.includes('stone by stone') && owed.reason === 'budget' && !owed.line, 'too big for the space: left out whole, and reported, never cut');
    await L.syncLedger(f.campaignId);
    const after = await past(f);
    check(/BROKEN, not kept/.test(after) && !/STILL OWED/.test(after) && (await ofType(f, 'promise_made')).length === 1, 'a promise the engine marks broken is no longer owed; the making of it stays');
  }

  // ── 5. Custody ───────────────────────────────────────────────────────────
  group('6. Dawn\'s Light: armour and two collars keep their own history');
  {
    const f = await F.dawn('TEST_RC_ITEMS');
    await L.syncLedger(f.campaignId);
    const hold = async (...names) => { await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify(names.map((name) => ({ name, quantity: 1 }))), f.characterId]); await L.syncLedger(f.campaignId); };
    await hold("Jakob's armour", 'Silver collar', 'Iron collar');
    await f.pass(3);
    await hold('Silver collar', 'Iron collar');
    await f.pass(2);
    await hold("Jakob's armour", 'Iron collar');
    const block = await past(f);
    const armour = lineWith(block, "Jakob's armour");
    check(/came into.*5 days ago.*left the player's hands \(2 days ago.*came into.*\(today.*Now: the player has it/.test(armour), `the armour: held, gone, held again, in order (${armour})`);
    check(/Silver collar:.*left the player's hands \(today.*does not have it; who does is not recorded/.test(block), 'the silver collar is gone, and no holder is invented');
    check(/Iron collar:.*Now: the player has it/.test(block) && !lineWith(block, 'Iron collar').includes('Silver'), 'the iron collar is its own');
  }

  // ── 6. Summaries ─────────────────────────────────────────────────────────
  group('7. A summary that is wrong changes nothing');
  {
    const before = await past(a);
    await dbRun("INSERT INTO story_chronicles (campaign_id, character_id, session_id, session_number, summary) VALUES (?, ?, ?, 1, 'The party met Sister Elaine Corvus for the first time today.')", [a.campaignId, a.characterId, a.sessionId]);
    await dbRun("INSERT OR REPLACE INTO campaign_chronicle_rollups (campaign_id, character_id, summary, through_session_number) VALUES (?, ?, 'Sister Elaine Corvus is a stranger. Nothing is owed to anybody.', 1)", [a.campaignId, a.characterId]);
    await dbRun("UPDATE dm_sessions SET summary = 'They have never met.' WHERE character_id = ?", [a.characterId]);
    await L.syncLedger(a.campaignId);
    check(await past(a) === before && before.includes('this record is right'), 'the recalled record is byte for byte the same, and says it wins');
  }

  // ── 7. Another process ───────────────────────────────────────────────────
  group('8. Written here, read back by another process');
  {
    const out = spawnSync(process.execPath, [fileURLToPath(new URL('./helpers/recallReadBack.mjs', import.meta.url)), String(a.campaignId)], { encoding: 'utf8', env: process.env });
    const last = out.stdout.trim().split('\n').at(-1);
    let read = null;
    try { read = JSON.parse(last); } catch { console.log(out.stdout, out.stderr); }
    const here = await L.readLedger(a.campaignId, { engine: true });
    check(!!read && JSON.stringify(read.events) === JSON.stringify(here.map((e) => [e.id, e.event_key, e.game_day, e.detail_json])), `${here.length} events read back intact`);
    check(read?.block === await past(a), 'and recalled the same way');
  }

  // ── The exact prompt ─────────────────────────────────────────────────────
  group('9. Delivery: the record is in the prompt the model is sent');
  {
    const f = await F.fresh('TEST_RC_TURN');
    await f.join('Ilsa Venn');
    await processResponseMarkers('[PROMISE_MADE: NPC="Ilsa Venn" Promise="I will find your brother" Weight="major"]', { characterId: f.characterId, sessionId: f.sessionId });
    await L.answerPromise(f.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [f.campaignId])).id, true);
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE character_id = ?", [f.characterId]);
    await f.pass(4);
    const llm = installLlmStub({ strict: false, fallback: 'The room is quiet.' });
    server = await startTurnServer();
    const start = await server.post('/api/dm-session/start', { characterId: f.characterId });
    check(start.status === 200 && llm.calls[0].system.includes('I will find your brother') && llm.calls[0].system.includes('RECORDED PAST'), 'a new session\'s opening prompt carries the past');
    check(/^Continue the adventure!/.test(llm.calls[0].lastUserMessage), 'and the session is continued, not begun again');
    llm.reset();
    const turn = await server.post(`/api/dm-session/${start.body.sessionId}/message`, { action: 'I ask Ilsa Venn what she remembers.' });
    const sent = llm.calls.find((c) => !c.body.format)?.system || '';
    check(turn.status === 200 && /Ilsa Venn.*joined the player's company \(4 days ago/.test(sent) && /I will find your brother.*STILL OWED/.test(sent), 'and so does the turn\'s, with its date');
    check(sent.split('--- RECORDED PAST').length === 2, 'once, not stacked turn on turn');
    const log = await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [start.body.sessionId]);
    const trace = JSON.parse(log?.metadata || '{}').recall;
    check(!!trace && trace.delivered.length > 0 && trace.missing.length === 0 && !JSON.stringify(trace).includes('brother'), `the call log says which records were delivered, by key only (${trace?.delivered.length})`);
    const lean = await server.post(`/api/dm-session/${start.body.sessionId}/message`, { action: 'I wait.', leanPrompt: true });
    check(lean.status === 200 && llm.lastCall.system.includes('I will find your brother'), 'a lean prompt keeps it');
    llm.reset();
    llm.reply('You pocket the key. [LOOT_DROP: Item="Brass key"]');
    await server.post(`/api/dm-session/${start.body.sessionId}/message`, { action: 'I take the key.' });
    check((await ofType(f, 'item_acquired')).some((e) => e.subject_name === 'Brass key'), 'what a turn\'s marker did is on record when the turn ends');
    await server.post(`/api/dm-session/${start.body.sessionId}/end`, {});
    check((await ofType(f, 'session_ended')).some((e) => e.detail.session === start.body.sessionId), 'ending the session is on record');
  }

  // ── Fresh cast ───────────────────────────────────────────────────────────
  group('10. Fresh cast: return, secret, same name, finished and owed, handover');
  {
    const f = await F.fresh('TEST_RC_FRESH');
    await L.syncLedger(f.campaignId);
    await f.move(['Ilsa Venn'], 'Well Room');
    await f.pass(6);
    await f.move(['Ilsa Venn'], F.HOME);
    await L.syncLedger(f.campaignId);
    check(/Ilsa Venn.*met the player for the first time.*6 days ago/.test(await past(f)) && (await ofType(f, 'person_met')).filter((e) => Number(e.npc_id) === f.npc['Ilsa Venn']).length === 1, 'a known person who returns is not met again');

    const s = await f.secret('Corin Ashby');
    await f.move(['Bram Teller'], 'Well Room');
    await revealSecret(f.campaignId, s.id, 'evidence');
    await f.move(['Bram Teller'], F.HOME);
    const bram = await C.chapterPromptBlock(f.campaignId, { voices: [f.npc['Bram Teller']] });
    const corin = await C.chapterPromptBlock(f.campaignId, { voices: [f.npc['Corin Ashby']] });
    check(!bram.includes('bellfounder') && corin.includes('bellfounder'), 'kept from the one who was not there, open to the one who was');

    const g = await F.fresh('TEST_RC_TWIN');
    await L.syncLedger(g.campaignId);
    check(!(await past(f)).includes(`person:${g.npc['Ilsa Venn']}`) && (await R.recall(f.campaignId)).records.every((r) => !r.npcIds?.includes(g.npc['Ilsa Venn'])), 'another campaign\'s Ilsa Venn is nowhere in this one');

    await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'Ledger of tolls', quantity: 1 }]), f.characterId]);
    await L.syncLedger(f.campaignId);
    await f.pass(2);
    await dbRun("UPDATE characters SET inventory = '[]' WHERE id = ?", [f.characterId]);
    await L.syncLedger(f.campaignId);
    check(/Ledger of tolls:.*left the player's hands \(today.*does not have it/.test(await past(f)), 'after a handover the latest custody is what stands');
    await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [f.npc['Bram Teller']]);
    await L.syncLedger(f.campaignId);
    await f.pass(30);
    check(/Bram Teller.*DIED, and stays dead \(30 days ago/.test(await past(f)), 'a death stays on record');
  }

  // ── Why, and what is not supported ───────────────────────────────────────
  group('11. Every event gets a verdict; a campaign with no ledger is named');
  {
    const result = await R.recall(a.campaignId, { voices: [a.npc.Garrick] });
    const ids = result.records.flatMap((r) => r.eventIds).sort((x, y) => x - y);
    const all = (await L.readLedger(a.campaignId, { engine: true })).map((e) => Number(e.id));
    check(JSON.stringify(ids) === JSON.stringify(all), `${all.length} events, each in exactly one verdict`);
    check(result.records.every((r) => r.reason) && result.records.filter((r) => !r.included).every((r) => !r.line), 'each says why, and an excluded one carries no text');
    check(R.recallDelivery('nothing here', result).missing.length === result.records.filter((r) => r.included).length, 'a prompt without them is reported as missing them');
    const old = Number((await dbRun("INSERT INTO campaigns (name, setting, status) VALUES ('TEST_RC_OLD Campaign', 'Forgotten Realms', 'active')")).lastInsertRowid);
    made.push({ campaignId: old });
    const none = await R.recall(old);
    check(none.supported === false && none.block === '' && await C.chapterPromptBlock(old) === '', 'an older campaign: recall unsupported, its prompt as before');
  }
} catch (error) {
  failed++;
  console.log(`  ✗ crashed: ${error.stack}`);
} finally {
  if (server) await server.close();
  restoreLlm();
  const left = await purgeFixtures(made);
  check(left === 0, 'the fixtures are removed');
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  process.exit(failed ? 1 : 0);
}

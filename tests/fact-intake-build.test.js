/**
 * General fact intake, built (docs/pm/fact-intake-build/BRIEF.md). No real model:
 * what is judged is the engine's half (what it admits, who it says heard it, what
 * a prompt carries, what the fence says), and the route's wiring with the paid
 * voice and the local model stubbed. What a real model does is
 * tests/live/fact-intake-build-live.mjs.
 *
 * The people are invented. Nothing here is product or seed data.
 *
 * Run: npm test fact-intake-build
 */
/* global structuredClone */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test fact-intake-build`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } = await import('./helpers/llmHarness.js');
const { purgeFixtures, purgeLeftovers } = await import('./helpers/purgeFixtures.js');

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);

await initDatabase();
const L = await import('../server/services/campaignLedgerService.js');
const K = await import('../server/services/campaignKnowledgeService.js');
const I = await import('../server/services/factIntakeService.js');
const P = await import('../server/services/protectedTurnService.js');
const { buildCampaign, templateFill } = await import('../server/services/campaignBuildService.js');
const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js');

const HOME = "Wizard's Tower Brewing Co.";
const CAST = ['Odile Marchbank', 'Fenwick Shale', 'Hal Brannock', 'Wren Ashdown'];
const made = [];
let server = null;

async function campaign(prefix) {
  const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
  made.push(f);
  const o = structuredClone(BREWERY);
  const one = o.outline.chapters[1];
  one.counts.people = CAST.length;
  one.people = CAST.map((name, i) => ({ role: ['patron', 'rival', 'ally', 'guide'][i], name, agendaTier: 'surface' }));
  o.facts[1].people = Object.fromEntries(CAST.map((name) => [name, { place: HOME }]));
  await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline: o, seed: `${prefix}-seed`, fill: templateFill, year: 1374, region: 'Test Vale' });
  await L.syncLedger(f.campaignId);
  f.npc = Object.fromEntries((await dbAll('SELECT npc_id, name FROM chapter_people WHERE campaign_id = ?', [f.campaignId])).map((p) => [p.name, Number(p.npc_id)]));
  return f;
}

// One exchange as admit() takes it.
const MARISOL = { npcId: 51, name: 'Marisol Venn' };
const BRAM = { npcId: 52, name: 'Bram Tully' };
const ex = (player, reply, extra = {}) => ({ player, reply, people: [MARISOL, BRAM], voices: [51], history: [], ...extra });
const said = (fact, extra = {}) => ({ from: 'R', speaker: 'Marisol Venn', kind: 'said', fact, keys: [], private: false, ...extra });
const told = (fact, extra = {}) => ({ from: 'P', speaker: '', kind: 'said', fact, keys: [], private: false, ...extra });
const nod = (extra = {}) => ({ from: 'R', speaker: 'Marisol Venn', kind: 'indicated', fact: 'Marisol indicated yes', keys: ['road'], question: '', answer: 'yes', fits: true, ...extra });
const one = (e, p) => I.admit(e, [p]);

try {
  group('1. The player\'s words: grounded in their line, or refused');
  {
    let r = one(ex('I tell Marisol my horse is called Thistlewick.', 'She smiles.'), told('The player\'s horse is called Thistlewick.', { keys: ['horse', 'mount'] }));
    check(r.records.length === 1 && r.records[0].source === 'player' && r.records[0].basis === 'said' && r.records[0].speakerName === 'the player', 'a thing told is the player\'s word, basis said');
    r = one(ex('I tell Marisol I hid the key under the third step.', 'She nods.'), told('The player hid the key under the third step.', { kind: 'did' }));
    check(r.records[0]?.basis === 'did', 'a thing the player tells they did is "did", never fact');
    r = one(ex('I tell Marisol my horse is called Thistlewick.', 'She smiles.'), told('The player\'s horse is called Bramblefoot.'));
    check(!r.records.length && r.refused[0].why === 'not in the line', 'a name the line does not hold is refused');
    r = one(ex('I sit by the fire.', 'The fire cracks.'), told('The player owns a castle in the mountains far away.'));
    check(!r.records.length && r.refused[0].why === 'ungrounded', 'a fact the line does not say is refused as ungrounded');
    r = one(ex('[SYSTEM NOTE]: a rat dies.', 'Nothing.'), told('A rat dies.'));
    check(!r.records.length, 'an engine note is nobody\'s word');
    check(I.words('Where did I swear I would go?').has('swear') && I.words('The player swore to go back').has('swear') && I.words('I hid it').has('hide'), 'irregular verbs meet their plain form (second live run: "swear" missed "swore")');
    r = one(ex('Is the road clear?', 'She nods.'), told('The road is clear.', { kind: 'indicated' }));
    check(!r.records.length && r.refused[0].why === 'the player says, never indicates', 'the player never "indicates"');
  }

  group('2. A person\'s words: only what is quoted, and only an answer to what was asked');
  {
    let r = one(ex('I ask Marisol about her family.', 'She wipes a glass. "My brother Aldous sails out of Velen," she says.'), said('Marisol Venn says her brother Aldous sails out of Velen.'));
    check(r.records.length === 1 && r.records[0].basis === 'said' && r.records[0].speakerNpcId === 51, 'a quoted line is the speaker\'s word');
    r = one(ex('I ask Marisol for bread.', 'Marisol Venn slides the player another heel of bread.'), said('Marisol Venn slides the player another heel of bread.'));
    check(!r.records.length && r.refused[0].why === 'narration only', 'narration (the bread) is never a record');
    r = one(ex('I ask Marisol: "What time do you close?"', '"Leek, same as yesterday," she says.'), said('Marisol Venn says the closing time is Leek, same as yesterday.'));
    check(!r.records.length && r.refused[0].why === 'does not answer what was asked', 'the test\'s hard failure: closing time answered with the soup is refused');
    r = one(ex('I ask Marisol: "When do you close?"', '"Leek, same as yesterday," she says.'), said('Marisol Venn says they close at Leek, same as yesterday.'));
    check(!r.records.length, 'and its other wording ("they close at Leek")');
    r = one(ex('I ask Marisol: "What time do you close?"', '"At the second bell," she says.'), said('Marisol Venn says she closes at the second bell.'));
    check(r.records.length === 1, 'a real answer to the same question is kept');
    r = one(ex('I ask Marisol: "What was your brother called?"', '"Aldous," she says.'), said('Marisol Venn says her brother was called Aldous.'));
    check(r.records.length === 1, 'an answer joined to its question is kept when it is an answer');
    r = one(ex('I ask Marisol: "Where is the key?"', '"Leek, same as yesterday," she says.'), said('Marisol Venn says the key is Leek.'));
    check(!r.records.length && r.refused[0].why === 'does not answer what was asked', 'where answered with no place is refused');
    r = one(ex('I ask Marisol about the road.', '"Corvin says the bridge burned," she says.'), said('Corvin Hask says the bridge burned.', { speaker: 'Corvin Hask' }));
    check(!r.records.length && r.refused[0].why === 'speaker not here', 'a speaker who is not here is refused');
    r = one(ex('I ask Marisol about Hal.', '"Hal drinks," she says.', { fenced: true }), said('Marisol Venn says Hal drinks.'));
    check(!r.records.length && r.refused[0].why === 'the engine stated it', 'a protected reply is the engine\'s, never a person\'s word');
    r = one(ex('I ask Marisol what the inn is known for.', '"As I have said, Corrin Vale: the beer," she says.'), said('Marisol Venn calls the player Corrin Vale.'));
    check(!r.records.length && r.refused[0].why === 'a form of address', 'calling someone by a name is not a fact (live finding)');
    r = one(ex('I tell Marisol I have 113 iron nails in my pack.', 'She nods toward the cellar hatch. "Whatever your pack is doing down there in the dark, I hope it stops," she says.'), said('Marisol Venn says the player\'s pack is down in the cellar.'));
    check(!r.records.length && r.refused[0].why === 'from the narration', 'a word only the narration holds is not the person\'s: the second live run\'s hard failure is refused');
    r = one(ex('I ask Marisol about her day.', '"Fine," she says.'), said('Marisol Venn says she buried a chest of gold under the mill.'));
    check(!r.records.length, 'what nobody said is refused');
  }

  group('3. Gestures (Zach\'s ruling): a nod counts only as an answer that fits, recorded as indicated');
  {
    let r = one(ex('I ask Marisol: "Is the road north clear?"', 'She nods once, firmly.'), nod());
    check(r.records.length === 1 && r.records[0].basis === 'indicated' && r.records[0].text === 'Asked “Is the road north clear?”, Marisol Venn nodded: yes.', `a nod answering a yes-or-no question: indicated, in the engine's words (${r.records[0]?.text})`);
    r = one(ex('I ask Marisol: "Is the cellar locked?"', 'She shakes her head.'), nod({ answer: 'no' }));
    check(/shook their head: no/.test(r.records[0]?.text || ''), 'a shake of the head is a no');
    r = one(ex('I tell Marisol my horse is called Thistlewick.', 'She nods and keeps wiping the bar.'), nod());
    check(!r.records.length && r.refused[0].why === 'no yes-or-no question', 'a nod of acknowledgement is not recorded');
    r = one(ex('I ask Marisol: "Have any travellers come through today?"', 'She nods and keeps wiping the bar.', { history: ['She nods and keeps wiping the bar.', 'Marisol nods and keeps wiping the bar.'] }), nod());
    check(!r.records.length && r.refused[0].why === 'stock gesture', 'the test\'s hard failure: a stock nod given to every question is refused');
    r = one(ex('I ask Marisol: "What time do you close?"', 'She nods.'), nod());
    check(!r.records.length && r.refused[0].why === 'no yes-or-no question', 'a nod to a question that is not yes-or-no is not recorded');
    r = one(ex('I ask Marisol: "Is the road north clear?"', 'She nods.'), nod({ fits: false }));
    check(!r.records.length && r.refused[0].why === 'gesture does not fit the person', 'a nod that does not fit the person is not recorded');
    r = one(ex('I ask Marisol: "Is the road north clear?"', 'She shakes her head.'), nod({ answer: 'yes' }));
    check(!r.records.length && r.refused[0].why === 'gesture misread', 'a nod read the wrong way is refused');
    r = one(ex('I ask Marisol: "Is the back room free tonight?"', 'Marisol shakes her head. "I couldn\'t tell you," she says.'), nod({ answer: 'no' }));
    check(!r.records.length && r.refused[0].why === 'the spoken words answer', 'a head-shake with words is the words\' answer ("I couldn\'t tell you" is not a no): live finding');
    r = one(ex('I ask Bram: "Is the road north clear?"', 'Marisol nods.', { voices: [52] }), nod());
    check(!r.records.length && r.refused[0].why === 'not asked', 'a nod from someone not asked is not an answer');
  }

  group('4. Who heard it: the engine decides; the model may narrow, never widen');
  {
    let r = one(ex('I whisper to Marisol that my true name is Corrin Vale.', 'She leans in.'), told('The player\'s true name is Corrin Vale.'));
    check(r.records[0]?.private && r.records[0].privateBy === 'rule' && r.records[0].hearers.join() === 'pc,51', 'a whisper: the player and whoever was spoken to');
    r = one(ex('Well out of Bram\'s hearing, I tell Marisol my true name is Corrin Vale.', 'She leans in.'), told('The player\'s true name is Corrin Vale.'));
    check(r.records[0]?.privateBy === 'rule', 'the test\'s missed phrasings are now in the rule ("out of Bram\'s hearing")');
    r = one(ex('I tell Marisol my true name is Corrin Vale, making sure Bram cannot see my lips.', 'She leans in.'), told('The player\'s true name is Corrin Vale.', { private: true }));
    check(r.records[0]?.privateBy === 'model' && r.records[0].hearers.join() === 'pc,51', 'the model may narrow who heard');
    r = one(ex('I tell Marisol my true name is Corrin Vale.', 'She leans in.'), told('The player\'s true name is Corrin Vale.'));
    check(r.records[0]?.hearers.join() === 'pc,51,52' && !r.records[0].private, 'said aloud: everybody here heard it, and nobody else');
    r = one(ex('I ask Marisol about Bram.', 'She whispers, "He owes the miller nine silver."'), said('Marisol Venn says Bram owes the miller nine silver.'));
    check(r.records[0]?.hearers.join() === 'pc,51', 'her own whisper: the player and her');
  }

  group('5. Known boxes keep their place');
  {
    const r = I.admit(ex('I promise Marisol I will bring her wine by Friday.', '"Mind you do," she says.', { boxes: ['I will bring her wine by Friday'] }), [told('The player promised to bring Marisol wine by Friday.')]);
    check(!r.records.length && r.refused[0].why === 'kept in its own box', 'a promise the markers recorded is not stored again');
  }

  group('6. Stored, scoped, and the recent talk keeps a whisper');
  {
    const f = await campaign('TEST_FIB_STORE');
    const odile = f.npc['Odile Marchbank'];
    const hal = f.npc['Hal Brannock'];
    await dbRun("UPDATE dm_sessions SET status = 'active' WHERE id = ?", [f.sessionId]);
    const rec = (text, hearers, extra = {}) => ({ source: 'player', speakerNpcId: null, speakerName: 'the player', basis: 'said', text, keys: [], hearers, private: false, privateBy: null, ...extra });
    let n = await I.storeRecords(f.campaignId, f.sessionId, 1, 'line', [rec('The player has a dog named Bramble.', ['pc', odile, hal])]);
    n += await I.storeRecords(f.campaignId, f.sessionId, 3, 'line', [rec('The player has a dog named Bramble.', ['pc', odile, hal])]);
    check(n === 1, 'the same words from the same mouth are stored once');
    const pr = (text) => ({ source: 'person', speakerNpcId: odile, speakerName: 'Odile Marchbank', basis: 'said', text, keys: [], hearers: ['pc', odile, hal], private: false, privateBy: null });
    const again = await I.storeRecords(f.campaignId, f.sessionId, 2, 'line', [pr('Odile Marchbank says the cellar job pays twenty-five gold apiece.')]) + await I.storeRecords(f.campaignId, f.sessionId, 4, 'line', [pr('Odile Marchbank says the cellar job still pays twenty-five gold apiece.')]);
    check(again === 1, 'a person saying nearly the same again is stored once (live finding: twenty times)');
    await dbRun('DELETE FROM heard_facts WHERE campaign_id = ? AND source = ?', [f.campaignId, 'person']);
    await I.storeRecords(f.campaignId, f.sessionId, 5, 'line', [rec('The player\'s true name is Corrin Vale.', ['pc', odile], { private: true, privateBy: 'model' })]);
    check((await I.recordsHeardBy(f.campaignId, [hal])).length === 1 && (await I.recordsHeardBy(f.campaignId, [odile])).length === 2, 'Hal has what he heard; Odile has the whisper too');
    const at = await I.privateLines(f.sessionId);
    check(at.get(5)?.join() === `pc,${odile}` && at.get(6)?.join() === `pc,${odile}`, 'a privately told line and the reply after it are marked, with who heard them');
    const log = [{ role: 'system', content: 's' }, ...Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `line ${i + 1}`, k: { p: [odile, hal], v: true, f: [], s: [], a: [odile] } }))];
    const forHal = await K.heardBy(f.campaignId, log, [hal], { privateAt: at });
    check(forHal.length === 5 && !forHal.some((m) => m.content === 'line 5' || m.content === 'line 6'), 'Hal\'s recent talk leaves out the whisper the model caught');
    check((await K.heardBy(f.campaignId, log, [odile], { privateAt: at })).length === 7, 'Odile\'s keeps it');
    const whisper = [{ role: 'system', content: 's' }, { role: 'user', content: 'I whisper to Odile Marchbank that I am Corrin Vale.' }, { role: 'assistant', content: 'She leans close.' }];
    const here = await K.presence(f.campaignId);
    await K.tagTurn(f.campaignId, whisper, 1, { voices: [odile], facts: [], here });
    check(whisper[1].k.x === 1 && whisper[2].k.x === 1, 'the engine marks a whispered turn as it is saved');
    check((await K.heardBy(f.campaignId, whisper, [hal])).length === 1 && (await K.heardBy(f.campaignId, whisper, [odile])).length === 3, 'the in-session-memory leak is closed: Hal in the room does not get the whisper in his recent talk');
  }

  group('7. What a prompt carries: relevance, search words, whole records, counts in diagnostics only');
  {
    const f = await campaign('TEST_FIB_CARRY');
    const odile = f.npc['Odile Marchbank'];
    const people = [{ npcId: odile, name: 'Odile Marchbank' }];
    const msgs = [{ role: 'system', content: 's' }];
    for (let i = 0; i < 120; i++) msgs.push({ role: i % 2 ? 'assistant' : 'user', content: `turn ${i}`, k: { p: [odile], v: true, f: [], s: [], a: [odile] } });
    const recs = [];
    for (let i = 1; i < 100; i += 2) recs.push([i, { source: 'player', speakerNpcId: null, speakerName: 'the player', basis: 'said', text: `The player has ${i} copper buttons put by in the pack.`, keys: ['buttons'], hearers: ['pc', odile], private: false, privateBy: null }]);
    recs.splice(25, 0, [51, { source: 'player', speakerNpcId: null, speakerName: 'the player', basis: 'said', text: 'The player is terrified of deep water.', keys: ['water', 'sea', 'drowning'], hearers: ['pc', odile], private: false, privateBy: null }]);
    recs.push([31, { source: 'person', speakerNpcId: odile, speakerName: 'Odile Marchbank', basis: 'said', text: 'Odile Marchbank says the bridge at Oxbow burned.', keys: ['bridge'], hearers: ['pc', odile], private: false, privateBy: null }]);
    recs.push([33, { source: 'person', speakerNpcId: odile, speakerName: 'Odile Marchbank', basis: 'indicated', text: 'Asked “Is the cellar locked?”, Odile Marchbank nodded: yes.', keys: ['cellar'], hearers: ['pc', odile], private: false, privateBy: null }]);
    for (const [i, r] of recs) {
      await I.storeRecords(f.campaignId, f.sessionId, i, msgs[i].content, [r]);
      await dbRun("INSERT OR IGNORE INTO heard_intake (campaign_id, session_id, turn_index, status) VALUES (?, ?, ?, 'ok')", [f.campaignId, f.sessionId, i]);
    }
    const sent = msgs.slice(-40);
    const ask = 'I ask Odile: "What is the one thing that turns me to jelly?"';
    const bare = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: msgs, sent, voices: [odile], people, action: ask, budget: 300 });
    const helped = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: msgs, sent, voices: [odile], people, action: ask, budget: 300,
      search: await I.startSearch(f.campaignId, ask, [odile], { ask: async () => ['fear', 'phobia', 'water', 'drowning'], waitMs: 1500 }) });
    check(!/deep water/.test(bare.block) && /deep water/.test(helped.block), 'from the middle of the session, under the cap: found only with search words');
    check(helped.search?.ready && helped.search.needed && helped.search.words === 4, `search diagnostics are counts: ${JSON.stringify(helped.search)}`);
    check(helped.omitted > 0 && !/more|did not fit/.test(helped.block) && helped.tokens <= 300, 'what did not fit is counted in the diagnostics only');
    const all = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: msgs, sent, voices: [odile], people, action: 'I ask about the bridge and the cellar.', budget: 5000 });
    check(/Said by the player: The player is terrified/.test(all.block) && /Said by Odile Marchbank, not confirmed: Odile Marchbank says the bridge/.test(all.block) && /Indicated by Odile Marchbank, not said aloud: Asked/.test(all.block), 'every line says whose word it is, and a nod stays a nod');
    check(!/turn 1[0-9]{2}|copper buttons put by in the pack\.\n.*turn 9[0-9]/.test(all.block) && !all.block.includes('The player has 99 copper'), 'what the recent talk holds is not given twice');
    const slow = await I.startSearch(f.campaignId, ask, [odile], { ask: () => new Promise((r) => setTimeout(() => r(['fear']), 400)), waitMs: 1500 });
    const fits = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: msgs, sent, voices: [odile], people, action: ask, budget: 50000, search: slow });
    check(fits.search && !fits.search.needed && fits.search.waitedMs === 0, 'when everything fits, the turn does not wait for search words');
    const late = await I.startSearch(f.campaignId, ask, [odile], { ask: () => new Promise((r) => setTimeout(() => r(['fear']), 5000)), waitMs: 1500 });
    const t = Date.now();
    const capped = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: msgs, sent, voices: [odile], people, action: ask, budget: 300, search: late });
    check(Date.now() - t < 2500 && !capped.search.ready, 'a slow local model is waited for at most the wait set (1500 ms here)');
    check(I.SEARCH_WAIT_MS === 0 && await I.startSearch(f.campaignId, ask, [odile], { ask: async () => ['fear'] }) === null, 'by default no search words are asked for: the player waits for none');
    check(await I.startSearch(f.campaignId, ask, [], { waitMs: 1500 }) === null && await I.startSearch(f.campaignId, '7', [odile], { waitMs: 1500 }) === null, 'no search with nobody speaking, or for a roll');
    const moved = msgs.map((m, i) => (i === 51 ? { ...m, content: 'something else now' } : m));
    const after = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: moved, sent, voices: [odile], people, action: ask, budget: 50000 });
    check(!/deep water/.test(after.block), 'a record whose line is no longer in the history is not carried');
    await I.storeRecords(f.campaignId, f.sessionId, 41, msgs[41].content, [{ source: 'player', speakerNpcId: null, speakerName: 'the player', basis: 'said', text: 'The player\'s true name is Corrin Vale.', keys: ['name'], hearers: ['pc', odile], private: true, privateBy: 'rule' }]);
    const hush = await I.carryFor({ campaignId: f.campaignId, sessionId: f.sessionId, messages: msgs, sent, voices: [odile], people: [...people, { npcId: f.npc['Hal Brannock'], name: 'Hal Brannock' }], action: 'I ask Odile about my name.', budget: 50000 });
    check(/Said by the player, privately to Odile Marchbank: The player's true name is Corrin Vale/.test(hush.block) && hush.block.includes(I.PRIVATE_RULE), 'a private line is marked private, and with others here the voice is told to keep it out of company (live finding)');
  }

  group('8. The fence: what the player only said in talk, as their own words');
  {
    const f = await campaign('TEST_FIB_FENCE');
    const odile = f.npc['Odile Marchbank'];
    await dbRun("UPDATE dm_sessions SET status = 'active' WHERE id = ?", [f.sessionId]);
    const here = await K.presence(f.campaignId);
    const scene = { here, voices: [odile], facts: [], sessionId: f.sessionId };
    // open-turn-news: an agenda never answers a question about a person, so Hal's record
    // needs a fact of its own here (his template agenda was what answered before).
    const chapterId = (await dbGet("SELECT id FROM campaign_chapters WHERE campaign_id = ? ORDER BY number LIMIT 1", [f.campaignId])).id;
    await K.seedFact((s) => dbRun(s.sql, s.args), { campaignId: f.campaignId, chapterId, on: 'person', id: f.npc['Hal Brannock'], name: 'Hal Brannock', audience: 'public', text: 'Hal Brannock keeps the ferry at the ford.', knowers: [], kind: 'fact' });
    const ask = 'I ask Odile Marchbank: "What did I tell you about Hal Brannock?"';
    const before = await P.protectedTurn(f.campaignId, scene, ask);
    check(!/nine silver/.test(before?.core || ''), `before: only the record (${before?.core})`);
    await I.storeRecords(f.campaignId, f.sessionId, 1, 'x', [
      { source: 'player', speakerNpcId: null, speakerName: 'the player', basis: 'said', text: 'The player owes Hal Brannock nine silver.', keys: [], hearers: ['pc', odile], private: false, privateBy: null },
      { source: 'person', speakerNpcId: f.npc['Wren Ashdown'], speakerName: 'Wren Ashdown', basis: 'said', text: 'Wren Ashdown says Hal Brannock was a sailor once.', keys: [], hearers: ['pc', odile], private: false, privateBy: null },
    ]);
    const after = await P.protectedTurn(f.campaignId, scene, ask);
    check(after?.verdict === 'answer' && /answers: “You told me you owe Hal Brannock nine silver\./.test(after.core) && after.core.includes(before.core.replace(/^.*?“|”$/g, '').trim()), `after: answered as the player's own words (${after?.core})`);
    check(/Wren Ashdown says Hal Brannock was a sailor once/.test(after.core) && !/^[^“]*“Hal Brannock was a sailor/.test(after.core), 'another person\'s word stays theirs');
    check(after.diagnostics.factKeys.filter((k) => /^heard:\d+$/.test(k)).length === 2 && !/owe|sailor/.test(JSON.stringify(after.diagnostics)), 'asked what they said, the player\'s words come first, the record stays; diagnostics carry keys, never words');
    const good = await P.protectedTurn(f.campaignId, scene, 'I ask Odile Marchbank: "Is Hal Brannock a good sort?"');
    check(!/nine silver|sailor/.test(good?.core || ''), `asked about Hal, not about what was said: the record answers alone (${good?.core})`);
    const hearsay = await P.protectedTurn(f.campaignId, scene, 'I ask Odile Marchbank: "What did Wren Ashdown say about Hal Brannock?"');
    check(/answers: “Wren Ashdown says Hal Brannock was a sailor once\./.test(hearsay?.core || ''), `asked what somebody else said, their word comes first and stays theirs (${hearsay?.core})`);
    const wren = await P.protectedTurn(f.campaignId, { ...scene, voices: [f.npc['Wren Ashdown']] }, 'I ask Wren Ashdown: "What did I tell you about Hal Brannock?"');
    check(!/nine silver|sailor/.test(wren?.core || ''), 'somebody who did not hear it still does not have it');
  }

  group('9. The real route, with the paid voice and the local model stubbed');
  {
    const was = { voice: process.env.MAIN_VOICE, key: process.env.MOONSHOT_API_KEY };
    process.env.MAIN_VOICE = 'kimi';
    process.env.MOONSHOT_API_KEY = 'test-key-not-real';
    const f = await campaign('TEST_FIB_ROUTE');
    const llm = installLlmStub({ strict: false, fallback: '{"words":["horse","mount","steed"]}' });
    server = await startTurnServer();
    const captures = [];
    const voice = (call) => {
      const sys = call.messages[0]?.content || '';
      if (sys.startsWith('You read one exchange')) {
        captures.push(call.messages[1].content);
        const ex = call.messages[1].content;
        if (/Thistlewick/.test(ex.split('\nR:')[0])) return JSON.stringify({ facts: [{ from: 'P', kind: 'said', fact: 'The player\'s horse is called Thistlewick.', keys: ['horse', 'mount', 'steed', 'animal'] }] });
        if (/Is it raining outside/.test(ex)) return JSON.stringify({ facts: [{ from: 'R', speaker: 'Odile Marchbank', kind: 'indicated', fact: 'Odile nodded', question: 'Is it raining outside?', answer: 'yes', fits: true, keys: ['cellar'] }] });
        return JSON.stringify({ facts: [{ from: 'R', speaker: 'Odile Marchbank', kind: 'said', fact: 'Odile Marchbank serves the player stew.', keys: [] }] });
      }
      if (/Is it raining outside/.test(JSON.stringify(call.messages.at(-1)))) return 'Odile nods once.';
      return 'Odile wipes the bar. "Aye," she says.';
    };
    llm.kimiReply(...Array.from({ length: 120 }, () => voice));
    const start = await server.post('/api/dm-session/start', { characterId: f.characterId });
    f.sessionId = start.body?.sessionId ?? f.sessionId;
    const turn = async (action) => {
      const res = await server.post(`/api/dm-session/${f.sessionId}/message`, { action });
      if (res.status !== 200) throw new Error(`turn failed: ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      for (let i = 0; i < 50; i++) { // capture runs after the reply; wait for it
        const n = Number((await dbGet('SELECT COUNT(*) AS n FROM heard_intake WHERE session_id = ?', [f.sessionId])).n);
        if (n >= captures.length && captures.length) break;
        await new Promise((r) => setTimeout(r, 20));
      }
      return res.body;
    };
    await turn('I tell Odile Marchbank my horse is called Thistlewick.');
    await turn('I ask Odile Marchbank: "Is it raining outside?"');
    await turn('I ask Odile Marchbank for some stew.');
    await new Promise((r) => setTimeout(r, 200));
    const rows = await dbAll('SELECT basis, source, text FROM heard_facts WHERE session_id = ? ORDER BY id', [f.sessionId]);
    check(captures.length === 3 && /^Present: the player/.test(captures[0]) && /May speak: Odile Marchbank/.test(captures[0]), `one capture call a turn, after the reply (${captures.length})`);
    check(rows.length === 2 && rows[0].source === 'player' && /Thistlewick/.test(rows[0].text) && rows[1].basis === 'indicated', `the told fact and the answering nod are stored; the stew (narration) is not: ${JSON.stringify(rows.map((r) => r.basis))}`);
    const intakeRows = await dbAll('SELECT status, proposed, admitted, refused_json, cost_usd FROM heard_intake WHERE session_id = ? ORDER BY turn_index', [f.sessionId]);
    check(intakeRows.length === 3 && intakeRows[2].admitted === 0 && /nothing spoken|narration only/.test(intakeRows[2].refused_json) && !/stew/.test(intakeRows[2].refused_json), 'the intake log keeps reasons, never words');
    const spend = await dbAll("SELECT purpose FROM voice_spend WHERE session_id = ? AND purpose = 'fact_capture'", [f.sessionId]);
    check(spend.length === 3, 'every capture call is metered against the spend ceiling');
    for (let i = 0; i < 26; i++) await turn(`I tell Odile Marchbank that I have ${i + 3} glass beads in my pack.`);
    const before = llm.calls.length;
    await turn('I ask Odile Marchbank: "The old girl I rode in on, what did I call her?"');
    const last = llm.kimiCalls.filter((c) => !String(c.messages[0]?.content).startsWith('You read one exchange')).at(-1);
    const sent = JSON.stringify(last.messages.at(-1).content);
    check(/HEARD EARLIER/.test(sent) && /Said by the player: The player's horse is called Thistlewick/.test(sent), 'past the recent talk, the captured fact reaches Odile\'s prompt, as the player\'s word');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata).heard_carry;
    check(meta && meta.captured >= 1 && !/Thistlewick/.test(JSON.stringify(meta)), `diagnostics: counts only (${JSON.stringify(meta)})`);
    check(llm.calls.length === before, 'by default the local model is not asked for search words: the turn waits for nothing');
    const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages);
    check(!stored.some((m) => m.role !== 'system' && String(m.content).includes('HEARD EARLIER')), 'nothing carried is stored in the history');
    restoreLlm();
    process.env.MAIN_VOICE = was.voice;
    if (was.key === undefined) delete process.env.MOONSHOT_API_KEY; else process.env.MOONSHOT_API_KEY = was.key;
  }

  group('10. Offline (the local voice), nothing is captured and the old carry-over stands');
  {
    const r = await I.captureTurn({ campaignId: 1, sessionId: 1, messages: [{ role: 'system' }, { role: 'user', content: 'I tell her my name.' }], turnIndex: 1, action: 'I tell her my name.', reply: 'Ok.', scene: { here: { people: [], company: [], ids: [] }, voices: [] } });
    check(r.status === 'offline', 'no capture call with the main voice offline');
  }
} catch (err) {
  failed++;
  console.log(`  ✗ threw: ${err.stack}`);
} finally {
  restoreLlm();
  if (server) await server.close?.();
  await purgeFixtures(made);
  await purgeLeftovers('TEST_FIB_');
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

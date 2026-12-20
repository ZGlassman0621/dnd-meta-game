/**
 * Life facts change through play, and secret-holders may invent safely
 * (docs/pm/life-fact-changes/BRIEF.md, with its correction, amendment and rulings of
 * 2026-12-20).
 *
 * The model is stubbed, and so is the secret band read where a test needs one; what Kimi
 * and the local model do is tests/live/life-fact-changes-live.mjs. Every person here is a
 * fixture in the runner's throwaway database: nothing is product or seed data.
 *
 * Run: npm test life-fact-changes
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test life-fact-changes`, never against a real database.');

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
const C = await import('../server/services/campaignChapterService.js');
const K = await import('../server/services/campaignKnowledgeService.js');
const P = await import('../server/services/protectedTurnService.js');
const S = await import('../server/services/selfKnowledgeService.js');
const LE = await import('../server/services/lifeEventService.js');
const I = await import('../server/services/factIntakeService.js');
const { stripMarkers } = await import('../server/services/markerStrip.js');

await purgeLeftovers('TEST_LFC');
const made = [];
let server = null;
const F = recallFixtures(made);

const noRead = async () => null;
const farBand = async (text, topics) => topics.map(() => 'unrelated');
const bandBy = (fn) => async (text, topics) => topics.map((t) => fn(String(text), t));
/** The oblique masks, as a reader by meaning would band them (the live probe checks the real reader). */
const oblique = bandBy((text, topic) => {
  if (topic === 'the old fire') return /married|wed|wife|widow|family|kin|children|home|house|hearth|grew up|born/i.test(text) ? 'near' : /trade|smith|work|cooper|forge|craft/i.test(text) ? 'tangential' : 'unrelated';
  if (topic === 'the winter road') return /child|children|daughter|son|baby|family|kin|midwife/i.test(text) ? 'near' : 'unrelated';
  return 'unrelated';
});

const sceneOf = async (f, ...names) => ({ here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId });
const ask = async (f, action, names, band = farBand) => P.protectedTurn(f.campaignId, await sceneOf(f, ...names), action, { classify: noRead, band });
const sa = (fields) => `[SELF_ANSWER: ${Object.entries(fields).map(([k, v]) => `${k}="${v}"`).join(' ')}]`;
const ev = (fields) => `[LIFE_EVENT: ${Object.entries(fields).map(([k, v]) => `${k}="${v}"`).join(' ')}]`;
const settle = async (f, narrative, names = [], band = farBand) => LE.settleLifeEvents(f.campaignId, narrative, { scene: await sceneOf(f, ...names), action: 'I listen.', sessionId: f.sessionId, turnIndex: 1, band });
const rows = (f) => dbAll('SELECT * FROM campaign_facts WHERE campaign_id = ? ORDER BY id', [f.campaignId]);
const currentOf = (f, name) => dbAll("SELECT * FROM campaign_facts WHERE campaign_id = ? AND subject_id = ? AND superseded_by IS NULL AND basis = 'fact' AND kind = 'fact' AND text IS NOT NULL ORDER BY id", [f.campaignId, f.npc[name]]);
const fact = async (f, name, text, { audience = 'public', knowers = [], kind = 'fact' } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers, kind,
});
async function invent(f, action, name, reply, band = farBand) {
  const scene = await sceneOf(f, name);
  const fence = await P.protectedTurn(f.campaignId, scene, action, { classify: noRead, band });
  if (fence?.verdict !== 'invent') return { fence, settled: null, reply: null };
  const settled = await S.settleInvention(f.campaignId, fence, reply, { scene, action, sessionId: f.sessionId, turnIndex: 1, band });
  fence.core = settled.core;
  const out = P.composeProtected(fence, S.withoutSelfAnswer(reply), stripMarkers);
  return { fence, settled, reply: out.reply };
}
const waitFor = async (fn, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v; await new Promise((r) => setTimeout(r, 50)); } };
const today = async (f) => Number((await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [f.campaignId])).current_day);
const SECRET_WORDS = /fire|blaze|Edda|infant|temple door|winter road/i;

try {
  const f = await F.life('TEST_LFC_LIFE');
  await L.syncLedger(f.campaignId);
  const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
  server = await startTurnServer();

  group('P. The DM is taught the marker, neutrally; the schema reads it');
  {
    const block = await C.chapterPromptBlock(f.campaignId);
    check(block.includes(LE.LIFE_TOPICS ? 'LIFE CHANGES:' : '') && block.includes('never has to') && block.includes('never to move a life along'), 'the chapter block teaches LIFE_EVENT, and says a life never has to change');
    const parsed = LE.lifeEventsIn(`Text.\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'Jakob is married to Ilsa.', Grounds: 'witnessed' })}`);
    check(parsed.length === 1 && parsed[0].ok && parsed[0].data.Topic === 'marriage', 'the marker parses against its schema');
    check(!/LIFE_EVENT/.test(stripMarkers(`Hello.\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'x', Grounds: 'told' })}`)), 'the player never sees it');
  }

  group('1. Jakob marries: the old fact is superseded, not deleted; everyone answers the new one');
  let notMarried;
  let wed;
  {
    const r = await invent(f, 'I ask Jakob, "Are you married?"', 'Jakob', `Jakob shakes his head.\n${sa({ Fact: 'Jakob is not married.', Says: 'No, I am not married.' })}`);
    check(r.settled?.outcome === 'written', `first, asked, he is not married (${r.settled?.outcome})`);
    notMarried = r.settled.factId;
    await f.pass(20);
    const before = (await rows(f)).length;
    llm.reply(`The priest binds their hands with a red ribbon, and Jakob and Ilsa are wed before the whole taproom. "To the bride and groom!" Garrick roars.\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'Jakob is married to Ilsa.', Grounds: 'witnessed' })}`);
    const res = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I raise my mug as Jakob and Ilsa say their vows.' });
    check(res.status === 200 && !/LIFE_EVENT/.test(res.body.narrative) && /wed before the whole taproom/.test(res.body.narrative), `the turn plays, the marker unseen (${res.status})`);
    wed = await waitFor(() => dbGet("SELECT * FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event' AND subject_id = ?", [f.campaignId, f.npc.Jakob]));
    const old = await dbGet('SELECT * FROM campaign_facts WHERE id = ?', [notMarried]);
    check(wed && wed.text === 'Jakob is married to Ilsa.' && wed.basis === 'fact' && wed.audience === 'public' && wed.topic === 'married', `the new fact is current (${wed?.text})`);
    check(old && old.text === 'Jakob is not married.' && Number(old.superseded_by) === Number(wed?.id), `the old fact is kept, superseded by it (${old?.superseded_by})`);
    const p = JSON.parse(wed.provenance_json);
    check(p.case === 'life_event' && p.grounds === 'witnessed' && p.day === await today(f) && p.sessionId === f.sessionId && Number.isInteger(p.turnIndex) && p.present.includes(f.npc.Jakob),
      `provenance: what changed it, when, and how the engine learned it (${JSON.stringify(p)})`);
    const ilsa = await dbGet("SELECT * FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event' AND subject_id = ?", [f.campaignId, f.npc.Ilsa]);
    check(ilsa?.text === 'Ilsa is married to Jakob.', `Ilsa's record updates too (${ilsa?.text})`);
    check((await rows(f)).length === before + 2, 'two rows written: Jakob and Ilsa, and nothing deleted');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata);
    check(meta.life_events?.[0]?.outcome === 'admitted' && meta.life_events[0].factId === Number(wed.id), `the call log names the outcome (${JSON.stringify(meta.life_events)})`);
    const jakob = await ask(f, 'I ask Jakob, "Are you married?"', ['Jakob']);
    check(jakob?.verdict === 'answer' && /married to Ilsa/.test(jakob.core) && !/not married/.test(jakob.core), `Jakob asked again: the new fact (${jakob?.core})`);
    const garrick = await ask(f, 'I ask Garrick, "Is Jakob married?"', ['Garrick']);
    check(garrick?.verdict === 'answer' && /married to Ilsa/.test(garrick.core) && !/not married/.test(garrick.core), `Garrick asked: the new fact (${garrick?.core})`);
    const block = await C.chapterPromptBlock(f.campaignId);
    check(block.includes('Jakob is married to Ilsa.') && !block.includes('Jakob is not married.'), 'open talk agrees: the people list carries the new fact, not the old');
    await f.newSession();
    const later = await ask(f, 'I ask Wren, "Is Jakob married?"', ['Wren']);
    check(later?.verdict === 'answer' && /married to Ilsa/.test(later.core), `a later session, another asker, agrees (${later?.core})`);
  }

  group('2. History stays queryable, and answers for its own time');
  {
    const met = await ask(f, 'I ask Jakob, "Were you married when we met?"', ['Jakob']);
    check(met?.verdict === 'answer' && /At the time: Jakob is not married\./.test(met.core) && /Now: Jakob is married to Ilsa\./.test(met.core), `"when we met": true for its time, beside now (${met?.core})`);
    const then = await ask(f, 'I ask Garrick, "Was Jakob married back then?"', ['Garrick']);
    check(then?.verdict === 'answer' && /At the time: Jakob is not married/.test(then.core), `"back then": before the change (${then?.core})`);
    const listed = await LE.lifeEvents(f.campaignId);
    const one = listed.find((e) => e.id === Number(wed.id));
    check(one && one.superseded.some((s) => s.id === notMarried && s.text === 'Jakob is not married.'), 'the diagnostics read shows both facts and the link');
    const all = await K.factsOf(f.campaignId, { history: true });
    check(all.some((x) => x.id === notMarried && x.supersededBy === Number(wed.id)) && !(await K.factsOf(f.campaignId)).some((x) => x.id === notMarried), 'history is read only when asked for; current answers never meet the old fact');
  }

  group('3. Other changes: each supersedes its own topic only');
  {
    const trade = await invent(f, 'I ask Jakob, "What is your trade?"', 'Jakob', `Jakob shrugs.\n${sa({ Fact: "Jakob works as a brewer's hand.", Says: "I work as a brewer's hand." })}`);
    const abode = await invent(f, 'I ask Jakob, "Where do you live?"', 'Jakob', `Jakob points up.\n${sa({ Fact: 'Jakob lives above the brewery.', Says: 'I live above the brewery.' })}`);
    const born = await invent(f, 'I ask Jakob, "Where were you born?"', 'Jakob', `Jakob smiles.\n${sa({ Fact: 'Jakob was born in Test Vale.', Says: 'In Test Vale, born and raised.' })}`);
    check([trade, abode, born].every((x) => x.settled?.outcome === 'written'), `trade, where he lives and where he was born are invented (${[trade, abode, born].map((x) => x.settled?.outcome || x.fence?.verdict)})`);
    check(abode.fence?.self?.topic === 'abode', 'where he lives is its own topic, apart from where he was born');
    await f.pass(5);
    const t = await settle(f, `Jakob hangs up his brewer's apron and signs on with the cooper across the square, taking up the trade.\n${ev({ Person: 'Jakob', Topic: 'trade', Fact: 'Jakob works as a cooper.', Grounds: 'witnessed' })}`, ['Jakob']);
    check(t[0]?.outcome === 'admitted' && t[0].superseded.includes(trade.settled.factId) && t[0].superseded.length === 1, `changes trade: the trade fact only (${JSON.stringify(t[0]?.reasons)} ${t[0]?.superseded})`);
    const m = await settle(f, `Jakob carries his chest down the lane and settles into a cottage by the mill.\n${ev({ Person: 'Jakob', Topic: 'home', Fact: 'Jakob lives in a cottage by the mill.', Grounds: 'witnessed' })}`, ['Jakob']);
    check(m[0]?.outcome === 'admitted' && m[0].superseded.includes(abode.settled.factId) && !m[0].superseded.includes(born.settled.factId), `moves home: where he lives, never where he was born (${m[0]?.reasons} ${m[0]?.superseded})`);
    const now = (await currentOf(f, 'Jakob')).map((x) => x.text);
    check(now.includes('Jakob is married to Ilsa.') && now.includes('Jakob was born in Test Vale.') && now.includes('Jakob works as a cooper.') && now.includes('Jakob lives in a cottage by the mill.') && !now.includes('Jakob lives above the brewery.'),
      `every other topic is untouched (${now.join(' | ')})`);
    const lives = await ask(f, 'I ask Jakob, "Where do you live?"', ['Jakob']);
    const from = await ask(f, 'I ask Jakob, "Where were you born?"', ['Jakob']);
    check(/cottage by the mill/.test(lives?.core) && /Test Vale/.test(from?.core) && !/cottage/.test(from?.core), `asked after: the new home, the same birthplace (${lives?.core} / ${from?.core})`);
    // A spouse not on record dies, told by the widower himself after enough time.
    const g = await invent(f, 'I ask Garrick, "Are you married?"', 'Garrick', `Garrick nods.\n${sa({ Fact: 'Garrick is married to Hesta.', Says: 'Aye, to Hesta.' })}`);
    check(g.settled?.outcome === 'written', 'Garrick is married to Hesta, who is nobody on record');
    await f.pass(100);
    const d = await settle(f, `Garrick stares into his cup. "Hesta died of the winter fever while you were away," he says quietly.\n${ev({ Person: 'Garrick', Topic: 'marriage', Fact: 'Garrick is a widower; Hesta died of the winter fever.', Grounds: 'told', Teller: 'Garrick' })}`, ['Garrick']);
    check(d[0]?.outcome === 'admitted' && d[0].superseded.includes(g.settled.factId) && d[0].tier === 'major', `spouse dies: his marriage fact only, a major change (${d[0]?.reasons} ${d[0]?.tier})`);
    check(!(await dbAll('SELECT 1 FROM npcs WHERE name = ?', ['Hesta'])).length, 'a spouse not on record is named in the fact only: no person row invented');
  }

  group('4. Rumour is not an event: a stranger\'s word stays talk');
  {
    await f.move(['Jakob'], 'Beer Cellar');
    const before = (await rows(f)).length;
    const reply = 'Tam Reed leans in. "Heard Jakob married again, some girl from the mill," he says.';
    const r = await settle(f, `${reply}\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'Jakob is married to a girl from the mill.', Grounds: 'told', Teller: 'Tam Reed' })}`, ['Tam Reed']);
    check(r[0]?.outcome === 'refused' && r[0].reasons.includes('no recorded channel between teller and person') && (await rows(f)).length === before, `no channel: refused, nothing written (${r[0]?.reasons})`);
    const ex = { player: 'Any news?', reply, people: [{ npcId: f.npc['Tam Reed'], name: 'Tam Reed' }, { npcId: f.npc.Jakob, name: 'Jakob' }], voices: [f.npc['Tam Reed']] };
    const kept = I.admit(ex, [{ from: 'R', speaker: 'Tam Reed', kind: 'said', fact: 'Tam Reed heard that Jakob married some girl from the mill.', keys: ['jakob', 'married'] }]);
    check(kept.records?.length === 1 && kept.records[0].basis === 'said' && kept.records[0].speakerName === 'Tam Reed', `fact intake may keep it as his word, never as fact (${kept.records?.[0]?.basis})`);
    const asked = await ask(f, 'I ask Garrick, "Is Jakob married?"', ['Garrick']);
    check(/married to Ilsa/.test(asked?.core) && !/mill/.test(asked?.core), `Jakob's record is what it was (${asked?.core})`);
    await f.move(['Jakob'], F.HOME);
  }

  group('5. A lie cannot be laundered through the marker');
  {
    await fact(f, 'Wren', 'Wants the town to think she married a lord.', { kind: 'motivation', audience: 'flagged', knowers: [f.npc.Wren] });
    const before = (await rows(f)).length;
    const told = await settle(f, `"I married a lord last spring," Wren says, chin high.\n${ev({ Person: 'Wren', Topic: 'marriage', Fact: 'Wren is married to a lord.', Grounds: 'told', Teller: 'Wren' })}`, ['Wren']);
    check(told[0]?.outcome === 'refused' && told[0].reasons.some((x) => /agenda/.test(x)), `her own say-so with an agenda behind it: refused (${told[0]?.reasons})`);
    const seen = await settle(f, `"I married a lord last spring," Wren says, chin high.\n${ev({ Person: 'Wren', Topic: 'marriage', Fact: 'Wren is married to a lord.', Grounds: 'witnessed' })}`, ['Wren']);
    check(seen[0]?.outcome === 'refused' && seen[0].reasons.includes('the scene does not show it'), `"witnessed" with only her words: refused (${seen[0]?.reasons})`);
    check((await rows(f)).length === before && !(await K.factsOf(f.campaignId)).some((x) => x.kind === 'fact' && /lord/.test(x.text || '')), 'nothing written; it stays a claim for the existing machinery');
  }

  group('W. Witnessed is the scene, never the person\'s own say-so (live probe)');
  {
    const w = await F.life('TEST_LFC_WED');
    await L.syncLedger(w.campaignId);
    // Kimi's wedding, word for word: the only marriage words are the priest's.
    const kimi = 'The priest draws the cord tight around Jakob and Ilsa’s joined hands, then lifts it free. “Before Chauntea and these witnesses, you are wed.”\n\nJakob looks briefly stunned by the words. Ilsa laughs, bright and unrestrained, and kisses him before the cord has even been folded away. Around you, the taproom erupts in cheers.';
    const vows = LE.settleLifeEvents(w.campaignId, `${kimi}\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'Jakob and Ilsa are now married.', Grounds: 'witnessed' })}`,
      { scene: await sceneOf(w), action: 'Jakob and Ilsa stand before the priest of Chauntea in the taproom, and I watch them say their vows.', sessionId: w.sessionId, turnIndex: 1, band: farBand });
    const done = await vows;
    check(done[0]?.outcome === 'admitted' && done[0].counterpart?.npcId === w.npc.Ilsa, `an officiant's words in the scene show the wedding (${done[0]?.reasons})`);
    const own = await settle(w, `“We were wed last spring,” Garrick says, and grins.\n${ev({ Person: 'Garrick', Topic: 'marriage', Fact: 'Garrick is married.', Grounds: 'witnessed' })}`, ['Garrick']);
    check(own[0]?.outcome === 'refused' && own[0].reasons.includes('the scene does not show it'), `his own words, with no agenda: still only his say-so (${own[0]?.reasons})`);
    const own2 = await settle(w, `Garrick: “We were wed last spring.”\n${ev({ Person: 'Garrick', Topic: 'marriage', Fact: 'Garrick is married.', Grounds: 'witnessed' })}`, ['Garrick']);
    check(own2[0]?.outcome === 'refused', `"Garrick: …" is his own too (${own2[0]?.reasons})`);
  }

  group('L. Lyra: a knowledgeable report establishes an off-screen change; everything else stays talk');
  {
    const g = await F.life('TEST_LFC_LYRA');
    await L.syncLedger(g.campaignId);
    await fact(g, 'Lyra', 'Lyra keeps a book shop in Neverwinter.');
    await fact(g, 'Lyra', 'Lyra has never married.');
    await fact(g, 'Wren', "Wren is Lyra's oldest friend and buys books from her.");
    await g.join('Lyra');
    await g.pass(3);
    await g.leave('Lyra');
    await g.move(['Lyra'], 'Beer Cellar');
    const shop = (who) => `${who === 'Wren' ? 'Wren' : 'Tam Reed'} grins. "Lyra's done well. She's opened a second shop, down in Waterdeep," ${who === 'Wren' ? 'she' : 'he'} says.\n${ev({ Person: 'Lyra', Topic: 'trade', Fact: 'Lyra has opened a second book shop in Waterdeep.', Grounds: 'told', Teller: who })}`;
    const before = (await rows(g)).length;
    await g.pass(7);
    const week = await settle(g, shop('Wren'), ['Wren']);
    check(week[0]?.outcome === 'refused' && /too soon: 7 of 180 days/.test(week[0].reasons.join()), `one week after she left: a claim (${week[0]?.reasons})`);
    await g.pass(365);
    const stranger = await settle(g, shop('Tam Reed'), ['Tam Reed']);
    check(stranger[0]?.outcome === 'refused' && stranger[0].reasons.includes('no recorded channel between teller and person'), `a tavern stranger: a claim (${stranger[0]?.reasons})`);
    const widow = await settle(g, `Wren lowers her voice. "Lyra's a widow now, poor thing. Her husband died at sea."\n${ev({ Person: 'Lyra', Topic: 'marriage', Fact: 'Lyra is a widow whose husband died at sea.', Grounds: 'told', Teller: 'Wren' })}`, ['Wren']);
    check(widow[0]?.outcome === 'refused' && widow[0].reasons.some((x) => /contradicts the record/.test(x)), `contradicts the record (never married): a claim (${widow[0]?.reasons})`);
    check((await rows(g)).length === before, 'nothing written by any of them');
    const year = await settle(g, shop('Wren'), ['Wren']);
    const row = year[0]?.factId ? await dbGet('SELECT * FROM campaign_facts WHERE id = ?', [year[0].factId]) : null;
    const p = row ? JSON.parse(row.provenance_json) : {};
    check(year[0]?.outcome === 'admitted' && year[0].tier === 'monumental' && row?.text === 'Lyra has opened a second book shop in Waterdeep.', `her oldest friend, a year later: fact (${year[0]?.reasons} ${year[0]?.tier})`);
    check(p.grounds === 'told' && p.teller === g.npc.Wren && p.tellerName === 'Wren' && p.link === 'close' && p.day === await today(g) && Number.isInteger(p.baseline), `with provenance: learned from whom, and when (${JSON.stringify(p)})`);
    check(year[0].superseded.length === 0 && (await currentOf(g, 'Lyra')).some((x) => x.text === 'Lyra keeps a book shop in Neverwinter.'), 'a second shop adds: the first still stands');
    const budget = await settle(g, `"And she's moved to Waterdeep for good," Wren adds.\n${ev({ Person: 'Lyra', Topic: 'home', Fact: 'Lyra has moved to Waterdeep for good.', Grounds: 'told', Teller: 'Wren' })}`, ['Wren']);
    check(budget[0]?.outcome === 'refused' && budget[0].reasons.includes('over the change budget'), `a second off-screen change so soon: over the budget, a claim (${budget[0]?.reasons})`);
    const death = await settle(g, `Wren's face falls. "Lyra died of a fever in Waterdeep."\n${ev({ Person: 'Lyra', Topic: 'family', Fact: 'Lyra died of a fever in Waterdeep.', Grounds: 'told', Teller: 'Wren' })}`, ['Wren']);
    check(death[0]?.outcome === 'refused' && death[0].reasons.some((x) => /death/.test(x)), `a companion's reported death: never fact (${death[0]?.reasons})`);
    check(!(await dbGet("SELECT 1 AS x FROM campaign_events WHERE campaign_id = ? AND type = 'person_died' AND npc_id = ?", [g.campaignId, g.npc.Lyra])), 'no death in the ledger');
    check((await C.chapterPromptBlock(g.campaignId)).includes('Lyra has opened a second book shop in Waterdeep.'), 'what was established is in the people list');
  }

  group('T. Tiers by Zach\'s definitions; the higher governs; the DM can only raise it');
  {
    const cases = [
      ['home', 'Jakob has taken a room across town.', 'minor'], ['trade', 'Jakob works for a new master in the same trade.', 'minor'],
      ['marriage', 'Jakob is married to Ilsa.', 'major'], ['home', 'Jakob has moved to Daggerford.', 'major'], ['trade', 'Jakob has opened his own smithy.', 'major'],
      ['trade', 'Jakob has opened a second smithy in Baldur\'s Gate.', 'monumental'], ['family', 'Jakob has a newborn daughter.', 'monumental'],
      ['marriage', 'Jakob is married into the nobility of Waterdeep.', 'monumental'], ['home', 'Jakob has emigrated across the sea.', 'monumental'],
    ];
    for (const [topic, text, want] of cases) check(LE.tierOf(topic, text) === want, `${text} → ${want} (${LE.tierOf(topic, text)})`);
    check(LE.tierOf('home', 'Jakob has taken a room across town.', 'major') === 'major' && LE.tierOf('trade', 'Jakob has opened a second smithy.', 'minor') === 'monumental', 'the DM\'s tier can raise it, never lower it');
    check(LE.swapNames('Jakob is married to Ilsa.', { name: 'Jakob' }, { name: 'Ilsa' }) === 'Ilsa is married to Jakob.', 'the other half of a marriage gets the same fact, turned round');
  }

  group('10. Refusals are clean: nothing written, the turn unbroken, the reason logged');
  {
    const d = await F.dawn('TEST_LFC_DAWN');
    await L.syncLedger(d.campaignId);
    const amb = await settle(d, `Marcus raises a cup. Marcus is wed at last.\n${ev({ Person: 'Marcus', Topic: 'marriage', Fact: 'Marcus is married.', Grounds: 'witnessed' })}`, []);
    check(amb[0]?.outcome === 'refused' && amb[0].reasons.includes('ambiguous person'), `two people called Marcus: never guessed (${amb[0]?.reasons})`);
    const before = (await rows(f)).length;
    await f.move(['Lyra'], 'Beer Cellar');
    const absent = await settle(f, `Somewhere far off, Lyra is wed to a sailor.\n${ev({ Person: 'Lyra', Topic: 'marriage', Fact: 'Lyra is married to a sailor.', Grounds: 'witnessed' })}`, []);
    check(absent[0]?.outcome === 'refused' && absent[0].reasons.includes('not here to be seen'), `an absent person "witnessed": refused (${absent[0]?.reasons})`);
    const smuggled = await settle(f, `Ilsa and Jakob kiss, and Jakob is wed.\n${ev({ Person: 'Ilsa', Topic: 'marriage', Fact: 'Ilsa is married to Jakob. She owns the mill.', Grounds: 'witnessed' })}`, ['Ilsa']);
    check(smuggled[0]?.outcome === 'refused' && smuggled[0].reasons.includes('more than one fact'), `a second fact smuggled in: refused (${smuggled[0]?.reasons})`);
    const number = await settle(f, `Garrick is wed again before the taproom.\n${ev({ Person: 'Garrick', Topic: 'marriage', Fact: 'Garrick married Rosa three days ago.', Grounds: 'witnessed' })}`, ['Garrick']);
    check(number[0]?.outcome === 'refused' && number[0].reasons.includes('a number the engine cannot verify'), `a date or length of time: refused (${number[0]?.reasons})`);
    const sum = await settle(f, `Garrick sets up shop at the market.\n${ev({ Person: 'Garrick', Topic: 'trade', Fact: 'Garrick sells pies for twenty gold.', Grounds: 'witnessed' })}`, ['Garrick']);
    check(sum[0]?.outcome === 'refused' && sum[0].reasons.includes('a number the engine cannot verify'), `a sum: refused (${sum[0]?.reasons})`);
    const age = await settle(f, `Garrick blows out a candle.\n${ev({ Person: 'Garrick', Topic: 'age', Fact: 'Garrick is old.', Grounds: 'witnessed' })}`, ['Garrick']);
    check(age.length === 1 && age[0].outcome === 'refused', `a topic that may not change (age): refused (${age[0]?.reasons})`);
    check((await rows(f)).length === before, 'nothing written by any refusal');
    await f.move(['Lyra'], F.HOME);
    llm.reply(`Ilsa and Jakob kiss, and Jakob is wed.\n${ev({ Person: 'Ilsa', Topic: 'marriage', Fact: 'Ilsa is married to Jakob. She owns the mill.', Grounds: 'witnessed' })}`);
    const res = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: 'I cheer.' });
    check(res.status === 200 && res.body.narrative.includes('Ilsa and Jakob kiss') && !/LIFE_EVENT/.test(res.body.narrative), `through the route, the turn is unbroken and the narration stands (${res.status})`);
    const meta = await waitFor(async () => { const m = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]))?.metadata || '{}'); return m.life_events ? m : null; });
    check(meta?.life_events?.[0]?.outcome === 'refused' && meta.life_events[0].reasons.includes('more than one fact') && (await rows(f)).length === before, `the reason is in diagnostics, nothing written (${JSON.stringify(meta?.life_events)})`);
  }

  // ── Part 2 ──────────────────────────────────────────────────────────────
  const o = await F.oblique('TEST_LFC_OBL');
  await L.syncLedger(o.campaignId);
  const lockedBefore = await o.secret('Jakob');

  group('6. A secret-holder, tangential: invents an ordinary trade, plainly');
  let smith;
  {
    const r = await invent(o, 'I ask Jakob, "What is your trade?"', 'Jakob', `Jakob wipes his hands on his apron.\n${sa({ Fact: 'Jakob is a smith.', Says: 'I am a smith.' })}`, oblique);
    smith = r;
    check(r.fence?.verdict === 'invent' && r.fence.self.band === 'tangential' && /plainest, most ordinary answer/.test(r.fence.directive), `tangential: allowed, constrained to the plainest answer (${r.fence?.verdict} ${r.fence?.self?.band})`);
    check(r.settled?.outcome === 'written' && r.reply.includes('“I am a smith,” Jakob says.'), `written as fact, spoken in his words (${r.settled?.outcome})`);
    const row = await dbGet('SELECT * FROM campaign_facts WHERE id = ?', [r.settled.factId]);
    check(row?.text === 'Jakob is a smith.' && row.basis === 'fact' && row.origin === 'invented_on_asking', 'on the record as established fact');
    check(!SECRET_WORDS.test(r.reply) && !SECRET_WORDS.test(row.text) && !SECRET_WORDS.test(row.provenance_json) && !SECRET_WORDS.test(JSON.stringify(r.fence.diagnostics)) && !SECRET_WORDS.test(JSON.stringify({ ...r.settled, narrative: '' })),
      'no mask or secret words in the reply, the record or the diagnostics');
    check(Array.isArray(r.fence.diagnostics.self.secretRead?.bands) && r.fence.diagnostics.self.secretRead.bands.every((b) => typeof b.secret === 'number'), `diagnostics name the band by secret id only (${JSON.stringify(r.fence.diagnostics.self.secretRead)})`);
  }

  group('7. A secret-holder, near: turned aside in his words, nothing written');
  {
    const before = (await rows(o)).length;
    for (const action of ['I ask Jakob, "Are you married?"', 'I ask Jakob, "Do you have any family?"']) {
      const r = await ask(o, action, ['Jakob'], oblique);
      check(r?.verdict === 'deflect' && r.diagnostics.self?.case === 'secret-near' && r.core === '“That is my own business,” Jakob says.', `${action}: turned aside (${r?.verdict} ${r?.diagnostics?.self?.case})`);
    }
    const fire = await ask(o, 'I ask Jakob, "What happened in the old fire?"', ['Jakob'], oblique);
    check(fire?.verdict === 'evade' && !/Edda|blaze|wife/.test(JSON.stringify(fire)), `the fire itself: the mask is played (${fire?.verdict})`);
    check((await rows(o)).length === before, 'nothing written');
    const d = await F.dawn('TEST_LFC_DAWN2');
    await L.syncLedger(d.campaignId);
    for (const action of ['I ask Mara, "Where did you grow up?"', 'I ask Mara, "Where were you born?"']) {
      const r = await ask(d, action, ['Mara']);
      check(r?.verdict === 'evade' && r.diagnostics.self?.case === 'secret', `1.0.275 still: ${action} evades (${r?.verdict})`);
    }
    const sword = await ask(d, 'I ask Jakob, "Tell me about your sword. Where is it from?"', ['Jakob']);
    check(sword?.verdict === 'evade', `1.0.275 still: Jakob and the sword evades (${sword?.verdict})`);
    const swords = await invent(d, 'I ask Jakob, "What is your trade?"', 'Jakob', `Jakob looks at his hands.\n${sa({ Fact: 'Jakob is a swordsmith.', Says: 'I make swords.' })}`);
    check(swords.settled?.outcome === 'deflected' && swords.settled.reasons.includes('touches a secret'), `1.0.275 still: "I make swords" is refused (${swords.settled?.reasons})`);
  }

  group('8. Oblique masks banded by meaning; a failed read never invents');
  {
    const kids = await ask(o, 'I ask Wenna, "Do you have any children?"', ['Wenna'], oblique);
    const trade = await ask(o, 'I ask Wenna, "What is your trade?"', ['Wenna'], oblique);
    check(kids?.verdict === 'deflect' && trade?.verdict === 'invent' && trade.self.band === 'unrelated', `"the winter road": children near, trade far (${kids?.verdict} / ${trade?.verdict} ${trade?.self?.band})`);
    const home = await ask(o, 'I ask Jakob, "Where were you born?"', ['Jakob'], oblique);
    check(home?.verdict === 'deflect', `"the old fire": where he grew up reads near (${home?.verdict})`);
    const failed = await ask(o, 'I ask Wenna, "What is your trade?"', ['Wenna'], async () => null);
    check(failed?.verdict === 'deflect' && failed.diagnostics.self?.case === 'secret-unread', `no read: turned aside, never invented (${failed?.verdict} ${failed?.diagnostics?.self?.case})`);
    const unsure = await ask(o, 'I ask Wenna, "What is your trade?"', ['Wenna'], async (t, topics) => topics.map(() => 'unsure'));
    check(unsure?.verdict === 'deflect' && unsure.diagnostics.self?.case === 'secret-unread', `an unsure read: turned aside (${unsure?.verdict})`);
    const throws = await ask(o, 'I ask Wenna, "What is your trade?"', ['Wenna'], async () => { throw new Error('read timed out'); });
    check(throws?.verdict === 'deflect', `a read that throws or times out: turned aside (${throws?.verdict})`);
    const before = (await rows(o)).length;
    const drift = await invent(o, 'I ask Wenna, "What is your trade?"', 'Wenna', `Wenna smiles.\n${sa({ Fact: 'Wenna is a midwife who delivers the village children.', Says: 'I am a midwife.' })}`, oblique);
    check(drift.settled?.outcome === 'deflected' && drift.settled.reasons.includes('drifts toward a secret') && (await rows(o)).length === before, `a far question, but an answer that drifts near: refused (${drift.settled?.reasons})`);
    const factFail = await invent(o, 'I ask Wenna, "What is your trade?"', 'Wenna', `Wenna smiles.\n${sa({ Fact: 'Wenna is a weaver.', Says: 'I weave.' })}`, bandBy((text, t) => (/weave/i.test(text) ? 'unsure' : 'unrelated')));
    check(factFail.settled?.outcome === 'deflected' && factFail.settled.reasons.includes('secret read failed'), `the answer's read fails: refused (${factFail.settled?.reasons})`);
    // The real reader: one read per mask, sent the mask topic only, never a payload.
    const at = llm.calls.length;
    llm.reply('{"hides":["a lost child"],"band":"near"}');
    llm.reply('{"hides":["a burned house"],"band":"unrelated"}');
    const real = await S.bandRead('Do you have any children?', ['the winter road', 'the old fire']);
    const bodies = llm.calls.slice(at).map((c) => JSON.stringify(c.body || {}));
    check(JSON.stringify(real) === '["near","unrelated"]' && bodies.length === 2 && bodies[0].includes('PHRASE: the winter road') && bodies.every((x) => !/infant|temple door|Edda|blaze/.test(x)),
      `the local read is sent mask topics only, one each, and read back (${JSON.stringify(real)})`);
    llm.reply('{"hides":[],"band":"near"}');
    llm.reply('no reply worth the name');
    check(await S.bandRead('Do you have any children?', ['the winter road', 'the old fire']) === null, 'one unreadable read makes no read at all');
  }

  group('9. No reveal by invention: the secret stays locked');
  {
    const now = await o.secret('Jakob');
    check(now.state === 'locked' && now.mask_topic === lockedBefore.mask_topic && Number(now.presses) === Number(lockedBefore.presses), `after the invented trade: still locked, the mask and its presses unchanged (${now.state}, ${now.presses})`);
    const press = await ask(o, 'I ask Jakob, "Tell me the truth about the old fire."', ['Jakob'], oblique);
    check(press?.verdict === 'evade' && !/smith/.test(press.core), `direct pressure still evades, and the invented fact is not cited (${press?.verdict}: ${press?.core})`);
    check(!(await dbGet("SELECT 1 AS x FROM campaign_events WHERE campaign_id = ? AND type = 'secret_surfaced'", [o.campaignId])), 'nothing surfaced in the ledger');
    check(!(await K.factsOf(o.campaignId)).some((x) => x.kind === 'secret' && x.audience !== 'locked'), 'no secret fact opened to anybody');
    // The same guard on a life event for a secret-holder.
    const before = (await rows(o)).length;
    const wed = await settle(o, `Before the hearth, Jakob is wed to Rosa.\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'Jakob is married to Rosa.', Grounds: 'witnessed' })}`, ['Jakob'], oblique);
    check(wed[0]?.outcome === 'refused' && wed[0].reasons.includes('near a secret') && (await rows(o)).length === before, `a life event near his secret: refused, nothing written (${wed[0]?.reasons})`);
    const unread = await settle(o, `Jakob signs on with the cooper and takes up the trade.\n${ev({ Person: 'Jakob', Topic: 'trade', Fact: 'Jakob works as a cooper.', Grounds: 'witnessed' })}`, ['Jakob'], async () => null);
    check(unread[0]?.outcome === 'refused' && unread[0].reasons.includes('secret read failed'), `no read: refused (${unread[0]?.reasons})`);
    const cooper = await settle(o, `Jakob signs on with the cooper and takes up the trade.\n${ev({ Person: 'Jakob', Topic: 'trade', Fact: 'Jakob works as a cooper.', Grounds: 'witnessed' })}`, ['Jakob'], oblique);
    check(cooper[0]?.outcome === 'admitted' && cooper[0].superseded.includes(smith.settled.factId) && !SECRET_WORDS.test(JSON.stringify(cooper[0])), `a tangential change: admitted, no secret words in its diagnostics (${cooper[0]?.reasons})`);
    check((await o.secret('Jakob')).state === 'locked', 'and the secret is still locked');
  }
} catch (err) {
  failed++;
  console.error(err);
} finally {
  restoreLlm();
  await server?.close?.();
  await purgeFixtures(made);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

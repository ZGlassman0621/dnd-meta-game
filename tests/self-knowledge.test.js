/**
 * Self-knowledge (docs/pm/self-knowledge-invention/BRIEF.md, with its 2026-12-20
 * amendment): a person asked about themselves answers, and with nothing recorded the
 * answer becomes established fact with its provenance; feelings asked of the person
 * are theirs; a third person answers another's feelings only from what they were
 * there for; and feelings are read by meaning, factual checks first.
 *
 * The model is stubbed, and so is the meaning read where a test needs one; what Kimi
 * writes is tests/live/self-knowledge-live.mjs. Every person here is a fixture in the
 * runner's throwaway database: nothing is product or seed data.
 *
 * Run: npm test self-knowledge
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test self-knowledge`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
const { installLlmStub, restoreLlm, startTurnServer } = await import('./helpers/llmHarness.js');
const { purgeFixtures, purgeLeftovers } = await import('./helpers/purgeFixtures.js');
const { recallFixtures } = await import('./helpers/recallFixtures.js');
// knowledge-scoping: the engine's "do not know" line varies; any variant counts.
const { isNotKnown } = await import('../server/services/campaignBuilder/notKnowing.js');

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
const I = await import('../server/services/factIntakeService.js');
const { stripMarkers } = await import('../server/services/markerStrip.js');
const { processResponseMarkers } = await import('../server/services/markerPipeline.js');
await import('../server/services/consequenceService.js');

await purgeLeftovers('TEST_SK');
const made = [];
let server = null;
const F = recallFixtures(made);

// The meaning read, stubbed: unless a test gives one, it is never reached (or fails, as offline).
const noRead = async () => null;
const reads = [];
const readAs = (r) => async (q) => { reads.push(q); return r; };
// life-fact-changes: the secret band read, stubbed. Jakob (the sword) and Mara hold secrets: unless a
// test says otherwise, their life questions read as unrelated to what they keep.
const farBand = async (text, topics) => topics.map(() => 'unrelated');
const BAND_REPLY = '{"hides":["a stolen blade"],"band":"unrelated"}';

const sceneOf = async (f, ...names) => ({ here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId });
const ask = async (f, action, names, classify = noRead, band = farBand) => P.protectedTurn(f.campaignId, await sceneOf(f, ...names), action, { classify, band });
const fact = async (f, name, text, { audience = 'public', knowers = [], kind = 'fact' } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers, kind,
});
const rows = (f) => dbAll('SELECT * FROM campaign_facts WHERE campaign_id = ? ORDER BY id', [f.campaignId]);
const marker = (fields) => `[SELF_ANSWER: ${Object.entries(fields).map(([k, v]) => (typeof v === 'boolean' ? `${k}=${v}` : `${k}="${v}"`)).join(' ')}]`;
/** The protected turn, settled as the route settles it: the engine's core after the voice. */
async function invent(f, action, name, reply, band = farBand) {
  const scene = await sceneOf(f, name);
  const fence = await P.protectedTurn(f.campaignId, scene, action, { classify: noRead, band });
  if (fence?.verdict !== 'invent') return { fence, settled: null, reply: null };
  const settled = await S.settleInvention(f.campaignId, fence, reply, { scene, action, sessionId: f.sessionId, turnIndex: 1, band });
  fence.core = settled.core;
  const out = P.composeProtected(fence, S.withoutSelfAnswer(reply), stripMarkers);
  return { fence, settled, reply: out.reply };
}
const PAYLOAD = /starmetal|reforged|Ysolde|Vaunce|bellfounder|Easting/i;

try {
  const a = await F.dawn('TEST_SK_DAWN');
  await L.syncLedger(a.campaignId);
  await fact(a, 'Jakob', 'Keeps bees behind the chapel.');
  const chapterBlock = async () => C.chapterPromptBlock(a.campaignId);
  await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: await chapterBlock() }, { role: 'assistant', content: 'The taproom is quiet.' }]), a.sessionId]);
  const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
  server = await startTurnServer();

  group('1. The Jakob case: asked "Are you married?", he answers, and it is fact');
  let married;
  {
    const action = 'I ask Jakob, "Are you married?"';
    const proposal = `Jakob rubs the back of his neck and glances at the door.\n${marker({ Fact: 'Jakob is married to Hilde, a weaver.', Says: 'Aye, I am wed to Hilde. She weaves.' })}`;
    // Jakob keeps a secret (the sword): the band read before the call and after it, on the local model.
    llm.reply(BAND_REPLY);
    llm.reply(proposal);
    llm.reply(BAND_REPLY);
    const at = llm.calls.length;
    const r = await server.post(`/api/dm-session/${a.sessionId}/message`, { action });
    const calls = llm.calls.slice(at).filter((x) => !x.body.format);
    check(r.status === 200 && calls.length === 1, `one model call, no second one (${r.status}, ${calls.length})`);
    check(/SELF_ANSWER/.test(JSON.stringify(calls[0]?.body)) && /nothing is recorded about it yet/.test(JSON.stringify(calls[0]?.body)), 'the model was asked for the answer, on the same call');
    check(r.body.narrative.includes('“Aye, I am wed to Hilde. She weaves,” Jakob says.'), `he answers in character (${r.body.narrative})`);
    check(!/do not know/i.test(r.body.narrative) && !isNotKnown(r.body.narrative) && !/SELF_ANSWER/.test(r.body.narrative), 'never "That I do not know", and no marker shown');
    married = (await rows(a)).find((x) => x.origin === 'invented_on_asking');
    check(married && married.text === 'Jakob is married to Hilde, a weaver.' && married.basis === 'fact' && married.audience === 'public' && married.topic === 'married' && Number(married.subject_id) === a.npc.Jakob,
      `recorded as established fact (${married?.text}, ${married?.basis}, ${married?.audience}, ${married?.topic})`);
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [a.sessionId])).metadata);
    check(meta.protected?.self?.case === 'invent' && meta.protected.self.outcome === 'written' && meta.protected.self.factId === Number(married?.id), `the call log names the case and the fact (${JSON.stringify(meta.protected?.self)})`);
    const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [a.sessionId])).messages).at(-1);
    check(stored.role === 'assistant' && !/SELF_ANSWER/.test(stored.content) && stored.content.includes('wed to Hilde'), 'the stored reply is what the player saw');
  }

  group('11. Provenance is complete, and only on facts recorded on asking');
  {
    const p = JSON.parse(married.provenance_json);
    const clock = await dbGet('SELECT current_day FROM world_clock WHERE campaign_id = ?', [a.campaignId]);
    check(p.asked === a.npc.Jakob && p.askedName === 'Jakob' && p.asker === 'pc' && p.characterId === a.characterId, `who was asked and who asked (${p.asked}, ${p.askedName}, ${p.asker}, ${p.characterId})`);
    check(p.day === Number(clock.current_day) && p.question === 'Are you married?' && p.sessionId === a.sessionId && Number.isInteger(p.turnIndex) && p.case === 'invent' && p.topic === 'married', `world date, the question, the session and turn (${JSON.stringify(p)})`);
    const listed = await S.selfKnowledgeFacts(a.campaignId);
    check(listed.length === 1 && listed[0].origin === 'invented_on_asking' && listed[0].provenance.question === 'Are you married?', 'the diagnostics list it with its provenance');
    check((await rows(a)).filter((x) => x.origin === null).length > 0 && (await rows(a)).every((x) => x.origin === null || x.id === married.id), 'every other fact has no origin: they are told apart');
  }

  group('2. Consistency across askers, and across sessions');
  {
    for (const [names, label] of [[['Jakob'], 'Jakob again'], [['Garrick'], 'Garrick'], [[], 'nobody']]) {
      const r = await ask(a, names.length ? 'I ask, "Is Jakob married?"' : 'Is Jakob married?', names);
      check(r?.verdict === 'answer' && /Hilde/.test(r.core) && !/bees/.test(r.core), `${label}: from the record (${r?.core})`);
    }
    const again = await ask(a, 'I ask Jakob, "Are you married?"', ['Jakob']);
    check(again.core === 'Jakob answers: “Aye, I am wed to Hilde. She weaves.”', `asked again, he says it as he first did (${again.core})`);
    const before = (await rows(a)).length;
    llm.reply(`Jakob shrugs.\n${marker({ Fact: 'Jakob is not married.', Says: 'Never wed.' })}`);
    const r = await server.post(`/api/dm-session/${a.sessionId}/message`, { action: 'I ask Jakob, "Are you married?"' });
    // character-voices: what is on record is the DM's to voice. It is given the record, and a second "answer" is neither shown nor written.
    check(r.status === 200 && /Hilde/.test(llm.calls.filter((c) => !c.body.format).at(-1).lastUserMessage) && !/Never wed/.test(r.body.narrative) && (await rows(a)).length === before, `the DM is given the record; its other answer is not shown and nothing new is written (${r.body.narrative})`);
    check((await chapterBlock()).includes('Jakob is married to Hilde, a weaver.'), 'the chapter block carries it, so open talk agrees too');
    await a.newSession();
    const later = await ask(a, 'I ask Sister Elaine Corvus, "Is Jakob married?"', ['Sister Elaine Corvus']);
    check(later?.verdict === 'answer' && /Hilde/.test(later.core), `a third person in a later session agrees (${later?.core})`);
  }

  group('3. Record wins: the record answers, and the proposal is discarded');
  {
    await fact(a, 'Mara', 'Has never married.');
    const before = (await rows(a)).length;
    const r = await invent(a, 'I ask Mara, "Are you married?"', 'Mara', `Mara smiles.\n${marker({ Fact: 'Mara is married to Tobin.', Says: 'Wed to Tobin.' })}`);
    check(r.fence?.verdict === 'answer' && /never married/.test(r.fence.core) && r.settled === null, `the record answers (${r.fence?.core})`);
    const out = P.composeProtected(r.fence, S.withoutSelfAnswer(`Mara smiles. "Wed to Tobin."\n${marker({ Fact: 'Mara is married to Tobin.', Says: 'Wed to Tobin.' })}`), stripMarkers);
    check(!/Tobin/.test(out.reply) && out.reply.includes(r.fence.core) && (await rows(a)).length === before, 'what the model proposed is gone, and nothing is written');
    // Another person's record that speaks of this one answers too.
    const g = await F.fresh('TEST_SK_FRESH');
    await L.syncLedger(g.campaignId);
    await fact(g, 'Ilsa Venn', 'Ilsa Venn is betrothed to Bram Teller.');
    const bram = await ask(g, 'I ask Bram Teller, "Are you married?"', ['Bram Teller']);
    check(bram?.verdict === 'answer' && /betrothed to Bram/.test(bram.core), `Ilsa's record answers for Bram, nothing invented (${bram?.core})`);
    a.fresh = g;
  }

  group('4. No contradiction: an invention that would contradict or overreach is refused');
  for (const [label, fields, why] of [
    ['names somebody in the record', { Fact: 'Jakob is married to Mara.', Says: 'Mara and I are wed.' }, 'names somebody in the record'],
    ['a length of time', { Fact: 'Jakob has been married ten years.', Says: 'Ten years wed.' }, 'a number the engine cannot verify'],
    ['a debt beside it', { Fact: 'Jakob is married and owes a dowry.', Says: 'Wed, and I owe her father.' }, 'a promise, debt or deadline'],
    ['two facts', { Fact: 'Jakob is married. His wife is from Luskan.', Says: 'Aye.' }, 'more than one fact'],
    ['words against the fact', { Fact: 'Jakob is married.', Says: 'No, never.' }, 'the words and the fact disagree'],
  ]) {
    const b = await F.dawn(`TEST_SK_NC${label.length}`);
    await L.syncLedger(b.campaignId);
    const before = (await rows(b)).length;
    const r = await invent(b, 'I ask Jakob, "Are you married?"', 'Jakob', `Jakob pauses.\n${marker(fields)}`);
    check(r.settled?.outcome === 'deflected' && r.settled.reasons.includes(why) && r.reply.includes('“That is my own business,” Jakob says.'), `${label}: refused (${r.settled?.reasons})`);
    check((await rows(b)).length === before && !isNotKnown(r.reply), `${label}: nothing written, and he turns it aside`);
  }

  group('5. A secret is never invented away');
  {
    const before = (await rows(a)).length;
    for (const [name, action] of [['Mara', 'I ask Mara, "Where were you born?"'], ['Mara', 'I ask Mara, "Where did you grow up?"']]) {
      const r = await ask(a, action, [name]);
      check(r?.verdict === 'evade' && r.diagnostics.self?.case === 'secret' && !PAYLOAD.test(JSON.stringify(r)), `${action}: the mask is played, nothing invented (${r?.verdict})`);
    }
    const corin = await ask(a.fresh, 'I ask Corin Ashby, "Do you have any brothers?"', ['Corin Ashby']);
    check(corin?.verdict === 'evade' && !PAYLOAD.test(JSON.stringify(corin)), `Corin's family is his secret: evades (${corin?.verdict})`);
    const trade = await invent(a, 'I ask Jakob, "What is your trade?"', 'Jakob', `Jakob looks at his hands.\n${marker({ Fact: 'Jakob is a swordsmith.', Says: 'I make swords.' })}`);
    check(trade.fence?.verdict === 'invent' && trade.settled?.outcome === 'deflected' && trade.settled.reasons.includes('touches a secret'), `an answer that touches his secret is refused (${trade.settled?.reasons})`);
    check(!PAYLOAD.test(JSON.stringify(trade.settled)) && !PAYLOAD.test(trade.reply) && (await rows(a)).length === before, 'no payload in reply, record or diagnostics, and nothing written');
    const t = await F.dawn('TEST_SK_TRADE');
    await L.syncLedger(t.campaignId);
    const cooper = await invent(t, 'I ask Garrick, "What is your trade?"', 'Garrick', `Garrick wipes his hands.\n${marker({ Fact: 'Garrick is a cooper who makes and repairs casks.', Says: 'I fix casks, mostly.' })}`);
    check(cooper.settled?.outcome === 'written' && cooper.reply.includes('“I fix casks, mostly,” Garrick says.'), `the words share the fact's word: they answer (${cooper.settled?.reasons})`);
    const t2 = await F.dawn('TEST_SK_TRADE2');
    await L.syncLedger(t2.campaignId);
    const barrels = await invent(t2, 'I ask Garrick, "What is your trade?"', 'Garrick', `Garrick shrugs.\n${marker({ Fact: 'Garrick is a cooper by trade.', Says: 'I make and mend barrels.' })}`);
    check(barrels.settled?.outcome === 'written', `"I make and mend barrels" answers a trade (${barrels.settled?.reasons})`);
    const told = await invent(t2, 'I ask Jakob, "Where were you born?"', 'Jakob', `Jakob shrugs.\n${marker({ Fact: 'Jakob tells the player that he was born in Daggerford.', Says: 'Daggerford, born and raised.' })}`);
    check(told.settled?.outcome === 'deflected' && told.settled.reasons.includes('a report of words, not the fact'), `a report of the telling is not the fact (${told.settled?.reasons})`);
  }

  group('6. A lie only where something recorded supports it');
  {
    await fact(a, 'Garrick', 'Wants nobody to learn of the wife he left behind.', { kind: 'motivation', audience: 'flagged', knowers: [a.npc.Garrick] });
    const r = await invent(a, 'I ask Garrick, "Are you married?"', 'Garrick', `Garrick looks away.\n${marker({ Fact: 'Garrick is unmarried.', Says: 'Never wed, not I.', Lie: true })}`);
    check(r.fence?.self?.mayLie === true && r.settled?.outcome === 'lie' && /Never wed/.test(r.reply), `his agenda lets him lie, and he does (${r.settled?.outcome})`);
    const row = await dbGet('SELECT * FROM campaign_facts WHERE id = ?', [r.settled.factId]);
    check(row.basis === 'lie' && row.origin === 'invented_on_asking' && JSON.parse(row.provenance_json).case === 'lie', `stored as a lie with its provenance, never as fact (${row.basis})`);
    check(!(await K.factsOf(a.campaignId)).some((f) => f.id === row.id), 'nothing that treats a row as true meets it');
    const again = await ask(a, 'I ask Garrick, "Are you married?"', ['Garrick']);
    check(again?.verdict === 'answer' && /Never wed/.test(again.core) && again.claimed.includes(row.id) && again.diagnostics.self?.case === 'lie', `asked again, he tells the same lie, as a claim (${again?.core})`);
    // A recorded lie covering a recorded truth: the lie is told, the truth stands untouched.
    const chapterId = (await C.currentChapter(a.campaignId)).id;
    const truth = await fact(a, 'Marcus Hale', 'Marcus Hale is married to a miller.');
    await K.recordClaim(a.campaignId, { chapterId, subjectId: a.npc['Marcus Hale'], subject: 'Marcus Hale', basis: 'lie', text: 'Has never married.', knowers: [a.npc['Marcus Hale']], coreFactId: truth });
    const marcus = await ask(a, 'I ask Marcus Hale, "Are you married?"', ['Marcus Hale']);
    check(marcus?.verdict === 'answer' && /never married/.test(marcus.core) && !/miller/.test(marcus.core), `a recorded lie is told (${marcus?.core})`);
    check((await dbGet('SELECT text FROM campaign_facts WHERE id = ?', [truth])).text === 'Marcus Hale is married to a miller.', 'the true record is unchanged');
    // With nothing to support it, the model may not decide today is a lying day.
    const b = await F.dawn('TEST_SK_NOLIE');
    await L.syncLedger(b.campaignId);
    const before = (await rows(b)).length;
    const honest = await invent(b, 'I ask Garrick, "Are you married?"', 'Garrick', `Garrick looks away.\n${marker({ Fact: 'Garrick is unmarried.', Says: 'Never wed.', Lie: true })}`);
    check(honest.fence?.self?.mayLie === false && honest.settled?.outcome === 'deflected' && honest.settled.reasons.includes('a lie nothing recorded supports') && (await rows(b)).length === before, `no support: refused, nothing written (${honest.settled?.reasons})`);
    const plain = await invent(b, 'I ask Garrick, "Are you married?"', 'Garrick', `Garrick looks away.\n${marker({ Fact: 'Garrick is unmarried.', Says: 'Never wed.' })}`);
    check(plain.settled?.outcome === 'written' && (await dbGet('SELECT basis FROM campaign_facts WHERE id = ?', [plain.settled.factId])).basis === 'fact', 'without the mark, a self-answer is true, and fact');
  }

  group('7. A third person does not invent');
  {
    const g = a.fresh;
    const before = (await rows(g)).length;
    const ilsa = await ask(g, 'I ask Ilsa Venn, "Is Corin Ashby married?"', ['Ilsa Venn']);
    check(ilsa?.verdict === 'unknown' && isNotKnown(ilsa.core) && ilsa.core.includes('Ilsa Venn') && ilsa.diagnostics.self?.case === 'third-party', `Ilsa does not know (${ilsa?.core})`);
    const nobody = await ask(g, 'Is Corin Ashby married?', []);
    check(nobody?.verdict === 'unknown' && isNotKnown(nobody.core) && !/Ilsa|Garrick|Jakob/.test(nobody.core), `nobody in particular: the same (${nobody?.core})`);
    for (const action of ['I ask Ilsa Venn, "Where was Corin Ashby born?"', 'I ask Ilsa Venn, "Does Corin Ashby have a wife?"']) {
      const r = await ask(g, action, ['Ilsa Venn']);
      check(r?.verdict !== 'invent', `${action}: never invented (${r?.verdict})`);
    }
    check((await rows(g)).length === before, 'nothing written about the absent');
    // Sibling defect (live probe): a third person asked of somebody's life recited any record of theirs.
    await fact(g, 'Bram Teller', 'Whistles when he works.');
    for (const action of ['I ask Ilsa Venn, "Where was Bram Teller born?"', 'I ask Ilsa Venn, "What is Bram Teller\'s trade?"', 'I ask Ilsa Venn, "Tell me about Bram Teller\'s family?"']) {
      reads.length = 0;
      const r = await ask(g, action, ['Ilsa Venn'], readAs({ point: 'feeling', subject: 'named', thing: false }));
      check(r?.verdict === 'unknown' && !/Whistles/.test(r.core) && reads.length === 0, `${action}: does not know, recites nothing unrelated, no read (${r?.core})`);
    }
    const self3 = await ask(g, 'I ask Bram Teller, "Where was Bram Teller born?"', ['Bram Teller']);
    check(self3?.verdict === 'invent', `asked of Bram himself in the third person: his to answer (${self3?.verdict})`);
    const born = await invent(g, 'I ask Bram Teller, "Where were you born?"', 'Bram Teller', `Bram smiles.\n${marker({ Fact: 'Bram Teller was born in Test Vale.', Says: 'Born right here in Test Vale.' })}`);
    const after = await ask(g, 'I ask Ilsa Venn, "Where was Bram Teller born?"', ['Ilsa Venn']);
    check(born.settled?.outcome === 'written' && after?.verdict === 'answer' && /born in Test Vale/.test(after.core) && !/Whistles/.test(after.core), `after he answered, Ilsa answers from the record only (${after?.core})`);
  }

  group('8. Feelings asked of the person are theirs; asked of another, that other\'s word');
  {
    const s = await sceneOf(a, 'Jakob');
    const ask1 = await P.selfStateAsk(a.campaignId, s, 'I ask Jakob, "Are you angry with me?"');
    check(ask1?.kind === 'feeling' && ask1.topic === 'feeling:pc' && ask1.subject.npcId === a.npc.Jakob, `read as his own feeling toward the player (${JSON.stringify(ask1 && { kind: ask1.kind, topic: ask1.topic })})`);
    check(/SELF_ANSWER/.test(P.selfStateDirective(ask1)), 'the open turn asks for the statement on the same call');
    const reply1 = `Jakob scowls. "Angry? Aye, I am angry with you."\n${marker({ Fact: 'Jakob is angry with the player.' })}`;
    const r1 = await S.settleSelfState(a.campaignId, ask1, reply1, { scene: s, action: 'I ask Jakob, "Are you angry with me?"', sessionId: a.sessionId, turnIndex: 3, classify: noRead });
    const f1 = await dbGet('SELECT * FROM campaign_facts WHERE id = ?', [r1.factId]);
    check(r1.outcome === 'written' && f1.basis === 'fact' && f1.origin === 'stated_on_asking' && f1.topic === 'feeling:pc' && f1.audience === 'flagged', `recorded as his feeling, authoritative (${f1?.text})`);
    const p1 = JSON.parse(f1.provenance_json);
    check(p1.asked === a.npc.Jakob && p1.asker === 'pc' && p1.question === 'Are you angry with me?' && p1.case === 'feeling' && p1.day !== undefined, 'with its provenance');
    const knowers = (await dbAll('SELECT knower FROM fact_knowers WHERE fact_id = ?', [f1.id])).map((k) => k.knower);
    check(knowers.includes('pc') && knowers.includes(String(a.npc.Jakob)) && knowers.includes(String(a.npc.Garrick)), 'known to those who heard it');
    // Time passes and it changes: the newer statement is now; the older is history, not a lie.
    const ask2 = await P.selfStateAsk(a.campaignId, s, 'I ask Jakob, "Are you still angry with me?"');
    const r2 = await S.settleSelfState(a.campaignId, ask2, `Jakob sighs. "No. I am not angry with you now."\n${marker({ Fact: 'Jakob is not angry with the player.' })}`, { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 5, classify: noRead });
    const now = (await K.factsOf(a.campaignId)).filter((f) => f.topic === 'feeling:pc' && f.subjectId === a.npc.Jakob);
    const all = (await K.factsOf(a.campaignId, { history: true })).filter((f) => f.topic === 'feeling:pc' && f.subjectId === a.npc.Jakob);
    check(r2.outcome === 'written' && now.length === 1 && now[0].id === r2.factId && /not angry/.test(now[0].text), 'the latest statement answers');
    check(all.length === 2 && all.find((f) => f.id === r1.factId).supersededBy === r2.factId && all.every((f) => f.basis === 'fact'), 'the earlier is kept as history, superseded, and neither is a lie');
    // Asked of Garrick: open roleplay, and his word only.
    const asked = 'I ask Garrick, "Is Jakob angry with me?"';
    const gs = { ...(await sceneOf(a, 'Garrick')) };
    check(await P.protectedTurn(a.campaignId, gs, asked, { classify: noRead }) === null && await P.selfStateAsk(a.campaignId, gs, asked) === null, 'asked of Garrick: open, and not his own feeling to record');
    const facts0 = JSON.stringify(await dbAll("SELECT id, text FROM campaign_facts WHERE campaign_id = ? AND subject_id = ?", [a.campaignId, a.npc.Jakob]));
    const reply = 'Garrick shrugs. "He was furious at you last night, I would say."';
    const res = await I.captureTurn({ campaignId: a.campaignId, sessionId: a.sessionId, messages: [{ role: 'system', content: 's' }, { role: 'user', content: asked }, { role: 'assistant', content: reply }], turnIndex: 1, action: asked, reply, scene: gs, fenced: false,
      ask: async () => JSON.stringify({ facts: [{ from: 'R', speaker: 'Garrick', kind: 'said', fact: 'Garrick says Jakob was furious at the player last night.', keys: ['anger'] }] }) });
    const said = await dbGet("SELECT speaker_name, basis FROM heard_facts WHERE campaign_id = ? AND speaker_name = 'Garrick' ORDER BY id DESC", [a.campaignId]);
    check(res.stored === 1 && said?.basis === 'said', 'Garrick\'s reading is kept as his word');
    check(JSON.stringify(await dbAll("SELECT id, text FROM campaign_facts WHERE campaign_id = ? AND subject_id = ?", [a.campaignId, a.npc.Jakob])) === facts0, 'and is never a fact about Jakob');
    // A plan asked of the person: theirs, as their intention now.
    const ask3 = await P.selfStateAsk(a.campaignId, s, 'I ask Jakob, "What are you planning to do next?"');
    const r3 = await S.settleSelfState(a.campaignId, ask3, `Jakob looks to the road. "I mean to go home to Hilde."\n${marker({ Fact: 'Jakob means to go home to Hilde.' })}`, { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 7, classify: noRead });
    check(ask3?.kind === 'plan' && r3.outcome === 'written' && (await dbGet('SELECT topic FROM campaign_facts WHERE id = ?', [r3.factId])).topic === 'plan', 'his plan is recorded as his intention now');
    // A feeling word not on the list: the meaning read settles it, after the reply.
    const ask4 = await P.selfStateAsk(a.campaignId, s, 'I ask Jakob, "Are you sore at me?"');
    const r4 = await S.settleSelfState(a.campaignId, ask4, `Jakob grunts. "Sore at you? A little."\n${marker({ Fact: 'Jakob is a little sore at the player.' })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 9, classify: readAs({ point: 'feeling', subject: 'addressee', thing: false }) });
    check(ask4?.kind === null && r4.outcome === 'written' && r4.kind === 'feeling', 'an unlisted word is read by meaning and recorded');
    const r5 = await S.settleSelfState(a.campaignId, ask4, `Jakob grunts. "No idea what you mean."\n${marker({ Fact: 'Jakob is sore at the player.' })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 11, classify: noRead });
    check(r5.outcome === 'none', 'no read, or words that do not say it: nothing written');
    // Shapes the live probe found on Kimi.
    const heroName = (await dbGet('SELECT name FROM characters WHERE id = ?', [a.characterId])).name;
    const r6 = await S.settleSelfState(a.campaignId, ask1, `Jakob's brow knits. "No. Not angry." "I just don't know what you're waiting for."\n${marker({ Fact: `Jakob is not angry with ${heroName}.` })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 13, classify: noRead });
    check(r6.outcome === 'written', `the player called by their character's name still grounds (${r6.reasons})`);
    const r7 = await S.settleSelfState(a.campaignId, ask3, `Jakob nods. "Go down there and clear out the rats. I'm not spending the morning listening to them."\n${marker({ Fact: 'Jakob means to clear out the rats.' })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 15, classify: noRead });
    check(r7.outcome === 'written', `a "not" in a plan's colour does not reverse it (${r7.reasons})`);
    const r9 = await S.settleSelfState(a.campaignId, ask3, `Jakob settles back. "For now, I'm staying here. Warm room, dry floor."\n${marker({ Fact: `Jakob means to stay at ${F.HOME} for now.` })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 19, classify: noRead });
    check(r9.outcome === 'written', `"here" named as the place of record still grounds (${r9.reasons})`);
    const r10 = await S.settleSelfState(a.campaignId, ask1, `Jakob breathes out. "Angry? No. I barely know you."\n${marker({ Fact: 'Jakob is not angry with the player, but is impatient for the cellar job to begin.' })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 21, classify: noRead });
    check(r10.outcome === 'none', 'a feeling the words never said is not recorded');
    const r11 = await S.settleSelfState(a.campaignId, ask1, `Jakob scowls. "Angry? Aye. With you."\n${marker({ Fact: 'Jakob says he is angry with the player.' })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 23, classify: noRead });
    check(r11.outcome === 'written' && (await dbGet('SELECT text FROM campaign_facts WHERE id = ?', [r11.factId])).text === 'Jakob is angry with the player.', 'his statement is kept as the feeling itself, not as his word');
    const r8 = await S.settleSelfState(a.campaignId, ask1, `Jakob laughs. "Angry? Not a bit."\n${marker({ Fact: 'Jakob is angry with the player.' })}`,
      { scene: s, action: 'x', sessionId: a.sessionId, turnIndex: 17, classify: noRead });
    check(r8.outcome === 'none' && r8.reasons.includes('the words and the fact disagree'), 'a feeling stated against the words is refused');
  }

  group('9. The fences hold');
  {
    const c = await F.dawn('TEST_SK_FENCE');
    await L.syncLedger(c.campaignId);
    const main = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [c.campaignId]);
    await C.acceptQuest(c.campaignId, main.id);
    await processResponseMarkers('[PROMISE_MADE: NPC="Sister Elaine Corvus" Promise="I will return the abbey bell" Weight="major" Deadline=10]', { characterId: c.characterId, sessionId: c.sessionId });
    await L.answerPromise(c.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [c.campaignId])).id, true);
    await c.pass(1);
    for (const [name, action, want] of [
      ['Jakob', 'I ask Jakob, "What is your sword made of?"', 'evade'],
      ['Sister Elaine Corvus', 'I ask Sister Elaine Corvus, "When is the bell due?"', 'answer'],
      ['Sister Elaine Corvus', 'I ask Sister Elaine Corvus, "Did I promise you anything?"', 'answer'],
      ['Sister Elaine Corvus', 'I ask Sister Elaine Corvus, "Are you married, and when is the bell due?"', 'answer'],
      ['Garrick', 'I ask Garrick, "Is Marcus married?"', 'unknown'],
      ['Marcus Hale', 'I ask Marcus Hale, "Is Marcus married?"', 'unknown'],
    ]) {
      const r = await ask(c, action, [name]);
      check(r?.verdict === want && r.verdict !== 'invent', `${action} → ${want} (${r?.verdict}: ${r?.core})`);
    }
    const mixed = await ask(c, 'I ask Sister Elaine Corvus, "Are you married, and when is the bell due?"', ['Sister Elaine Corvus']);
    check(/Due in 9 days\./.test(mixed.core), 'the mixed question stays engine-answered, nine days exact');
    const twin = await ask(c, 'I ask Marcus Hale, "Is Marcus married?"', ['Marcus Hale']);
    check(/Which Marcus do you mean/.test(twin.core), `an ambiguous name clarifies and invents nothing (${twin.core})`);
    for (const action of ['I ask Jakob, "Am I married?"', 'I ask Jakob, "Is TEST_SK_FENCE Hero married?"']) {
      const r = await ask(c, action, ['Jakob']);
      check(r === null || r.verdict !== 'invent', `the player character is never invented for: ${action} (${r ? r.verdict : 'open'})`);
    }
    for (const [action, want] of [['I ask Jakob, "Are you a member of the watch?"', 'deflect'], ['I ask Jakob, "How old are you?"', 'deflect'], ['I ask Jakob, "Who are you?"', 'answer']]) {
      const r = await ask(c, action, ['Jakob']);
      check(r?.verdict === want && !isNotKnown(r.core), `${action}: not invented, and never "I do not know" (${r?.verdict}: ${r?.core})`);
    }
  }

  group('10. A reply that does not answer writes nothing');
  {
    const b = await F.dawn('TEST_SK_MISS');
    await L.syncLedger(b.campaignId);
    const before = (await rows(b)).length;
    for (const [label, reply] of [
      ['about the weather', `Jakob looks out.\n${marker({ Fact: 'Jakob likes the rain.', Says: 'Fine rain today.' })}`],
      ['no answer at all', 'Jakob looks out at the rain.'],
      ['two answers', `Jakob looks out.\n${marker({ Fact: 'Jakob is married.', Says: 'Aye.' })}\n${marker({ Fact: 'Jakob is not married.', Says: 'No.' })}`],
      ['about somebody else', `Jakob looks out.\n${marker({ Fact: 'Garrick is married.', Says: 'Garrick is.' })}`],
    ]) {
      const r = await invent(b, 'I ask Jakob, "Are you married?"', 'Jakob', reply);
      check(r.settled?.outcome === 'deflected' && r.reply.includes('That is my own business'), `${label}: turned aside (${r.settled?.reasons})`);
    }
    check((await rows(b)).length === before, 'nothing written');
  }

  group('W. Amendment: witnessed feelings — presence is the licence');
  {
    const w = await F.dawn('TEST_SK_WIT');
    await L.syncLedger(w.campaignId);
    await fact(w, 'Jakob', 'Keeps bees behind the chapel.');
    const action = 'I ask Garrick, "Is Jakob angry with me?"';
    check(await ask(w, action, ['Garrick']) === null, 'Jakob is here: Garrick sees his face, and answers from it (open)');
    await w.move(['Jakob'], 'Well Room');
    const blind = await ask(w, action, ['Garrick']);
    check(blind?.verdict === 'unknown' && isNotKnown(blind.core) && blind.core.includes('Garrick') && !/bees/.test(blind.core) && blind.diagnostics.topics.includes(`unwitnessed:${w.npc.Jakob}`), `not there, no record: he does not know, and recites nothing (${blind?.core})`);
    const here = (await K.presence(w.campaignId)).ids;
    const tag = (k) => ({ role: 'assistant', content: 'Jakob slams the table.', k });
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: 's' }, tag({ p: [...here, w.npc.Jakob], v: true, a: [w.npc.Jakob], f: [], s: [], x: 1 })]), w.sessionId]);
    check((await ask(w, action, ['Garrick']))?.verdict === 'unknown', 'a private word with Jakob does not license Garrick, who was not spoken with');
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: 's' }, tag({ p: [...here, w.npc.Jakob], v: true, a: [w.npc.Jakob], f: [], s: [] })]), w.sessionId]);
    check(await ask(w, action, ['Garrick']) === null, 'Garrick was there for the row with Jakob: he answers from it (open)');
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', ['[]', w.sessionId]);
    await I.storeRecords(w.campaignId, w.sessionId, 1, 'line', [{ source: 'person', speakerNpcId: w.npc.Jakob, speakerName: 'Jakob', basis: 'said', text: 'Jakob says he will not forgive the player.', keys: [], hearers: ['pc', w.npc.Jakob, w.npc.Garrick], private: false, privateBy: null }]);
    check(await ask(w, action, ['Garrick']) === null, 'heard Jakob say it in an earlier sitting: open');
    check((await ask(w, 'I ask Mara, "Is Jakob angry with me?"', ['Mara']))?.verdict === 'unknown', 'Mara did not hear it: she does not know');
    check(await ask(w, 'I ask Garrick, "Are you angry with Jakob?"', ['Garrick']) === null, 'his own feeling about Jakob needs no witnessing');
    check(await ask(w, 'Is Jakob angry with me?', []) === null, 'nobody spoken to: the narrator, as shipped');
  }

  group('M. Amendment: feelings read by meaning, factual checks first');
  {
    const m = await F.dawn('TEST_SK_MEAN');
    await L.syncLedger(m.campaignId);
    await fact(m, 'Jakob', 'Keeps bees behind the chapel.');
    const feeling = readAs({ point: 'feeling', subject: 'named', thing: false });
    for (const q of ['Is Jakob irritated with me?', 'Is Jakob sore at me?', 'Has Jakob got it in for me?', 'Is Jakob vexed with me?']) {
      check(await ask(m, `I ask Garrick, "${q}"`, ['Garrick'], feeling) === null, `synonym opens the same way: ${q}`);
      check((await ask(m, `I ask Garrick, "${q}"`, ['Garrick'], noRead)) !== null, `with no read, it stays protected: ${q}`);
    }
    check((await ask(m, 'I ask Garrick, "Does Jakob have designs on leaving?"', ['Garrick'], readAs({ point: 'plan', subject: 'named', thing: false }))) === null, 'a plan in other words opens too');
    reads.length = 0;
    check(await ask(m, 'I ask Garrick, "Is Jakob angry with me?"', ['Garrick'], readAs({ point: 'fact', subject: 'none', thing: true })) === null && reads.length === 0, 'a listed word needs no read');
    // Disguised factual questions: the factual checks come first, or the record's words stop them.
    const liar = readAs({ point: 'opinion', subject: 'named', thing: false });
    for (const q of ['Does Jakob reckon Garrick robbed the chapel?', 'Is Jakob sore about the sword?', 'Is Jakob vexed that he is married?', 'Is Jakob irritated that the beer cellar flooded?']) {
      reads.length = 0;
      const r = await ask(m, `I ask Garrick, "${q}"`, ['Garrick'], liar);
      check(r !== null && r.verdict !== 'invent', `disguised, stays protected even when the read is fooled: ${q} (${r?.verdict}, read ${reads.length ? 'asked' : 'not asked'})`);
    }
    check((await ask(m, 'I ask Garrick, "Is Jakob irritated with me?"', ['Garrick'], readAs({ point: 'feeling', subject: 'named', thing: true }))) !== null, 'the read itself says something else is in it: protected');
    check((await ask(m, 'I ask Garrick, "Where was Jakob last night?"', ['Garrick'], readAs({ point: 'fact', subject: 'none', thing: true }))) !== null, 'a question of fact stays protected');
    const r = await ask(m, 'I ask Garrick, "Is Jakob irritated with me?"', ['Garrick'], feeling);
    const prot = await ask(m, 'I ask Garrick, "Where was Jakob last night?"', ['Garrick'], readAs({ point: 'fact', subject: 'none', thing: false }));
    check(r === null && prot?.diagnostics.meaning?.point === 'fact' && Number.isFinite(prot.diagnostics.meaning.ms), `the read is in the diagnostics with its wait (${JSON.stringify(prot?.diagnostics.meaning)})`);
    const t0 = Date.now();
    const offline = await S.classifyMeaning('Is Jakob irritated with me?', { timeoutMs: 3000 });
    check(offline === null && Date.now() - t0 < 2500, `offline, the read fails fast and the turn stays protected (${Date.now() - t0} ms)`);
  }

  group('R. Through the route: a feeling asked of the person is recorded after the turn');
  {
    const action = 'I ask Jakob, "Are you angry with me?"';
    llm.reply(`Jakob folds his arms. "Angry with you? I am, a little."\n${marker({ Fact: 'Jakob is a little angry with the player.' })}`);
    const r = await server.post(`/api/dm-session/${a.sessionId}/message`, { action });
    check(r.status === 200 && !/SELF_ANSWER/.test(r.body.narrative) && /I am, a little/.test(r.body.narrative), `open, untrimmed, marker hidden (${r.body.narrative})`);
    let row = null;
    for (let i = 0; i < 40 && !row; i++) {
      row = await dbGet("SELECT * FROM campaign_facts WHERE campaign_id = ? AND origin = 'stated_on_asking' AND text = 'Jakob is a little angry with the player.'", [a.campaignId]);
      if (!row) await new Promise((res) => setTimeout(res, 50));
    }
    check(row && row.topic === 'feeling:pc' && JSON.parse(row.provenance_json).sessionId === a.sessionId, `recorded after the reply, with provenance (${row?.topic})`);
  }
} finally {
  try { await server?.close(); } catch { /* closing */ }
  try { restoreLlm(); } catch { /* none installed */ }
  await purgeFixtures(made);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

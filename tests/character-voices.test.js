/**
 * Who answers an ordinary question (docs/pm/character-voices/BRIEF.md): who is being
 * spoken to, what the DM is given to voice, what stays the engine's to answer, and the
 * route that carries it. The model is stubbed: what Kimi does with it is
 * tests/live/character-voices-live.mjs.
 *
 * Run: npm test character-voices
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test character-voices`, never against a real database.');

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
const { isNotKnown } = await import('../server/services/campaignBuilder/notKnowing.js');
await import('../server/services/consequenceService.js');

await purgeLeftovers('TEST_CV');
const made = [];
let server = null;
const F = recallFixtures(made);
const ask = async (f, action, names, extra = {}) => P.protectedTurn(f.campaignId, { here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId, ...extra }, action, { band: async (t, topics) => topics.map(() => 'unrelated'), classify: async () => null });
const fact = async (f, name, text, { audience = 'public', knowers = [] } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers,
});

try {
  group('1. Who is being spoken to');
  {
    const here = { people: [{ npcId: 1, name: 'Bree Sunmeadow', trade: 'Shopkeeper' }, { npcId: 2, name: 'Anne', trade: 'Laundress' }, { npcId: 3, name: 'Rani', trade: 'Healer' }], company: [] };
    const one = 'Smoke rises from the chimneys.\n\nBree is outside her shop, sweeping the step.\n\n“Back again?”';
    const two = 'Bree sets down her broom. “Back again?” she asks.\n\n“Mind the step,” Anne says.';
    const both = 'Bree and Anne look up together.\n\n“Back again?”';
    const stranger = 'Bree sweeps her step.\n\nA carter reins in beside you.\n\n“Lost, friend?”';
    for (const [label, action, reply, last, want, unsure] of [
      ['the DM\'s last reply has one person talking', '"Do you remember me?"', one, [], '1', false],
      ['known by their trade alone', '"Do you remember me?"', 'The laundress shifts her basket. “Good day.”', [], '2', false],
      ['the player\'s own words come first', 'I ask Rani, "Do you remember me?"', one, [], '3', false],
      ['somebody named in what is asked is talked about, not to', '"What does Anne do here?"', one, [], '1', false],
      ['two have just spoken: no guess', '"Do you remember me?"', two, [], '1,2', true],
      ['two could have said it: no guess', '"Do you remember me?"', both, [], '1,2', true],
      ['a voice not on record is nobody on record', '"Do you remember me?"', stranger, [], '', false],
      ['nobody spoke: whoever they were speaking with', '"And then?"', 'Rain starts to fall.', [3], '3', false],
      ['a different person has spoken since', '"What is your name?"', one, [3], '1', false],
      ['private words with two about: nobody is taken as told', 'I whisper, "Can you keep something to yourself?"', two, [], '', true],
      ['a question for the DM is not for the shopkeeper', 'Do I know anything about Glowkindle?', one, [1], '', false],
      ['not talk at all', 'I search the shelves.', one, [1], '', false],
      ['markers are not talk', '"Do you remember me?"', '[PERSON_MET: Name="Anne" Detail="“Hello”"]\n\nRain falls.', [], '', false],
    ]) {
      const r = K.spokenTo(action, here, { last, reply });
      check(r.voices.join() === want && r.unsure === unsure, `${label} (${r.voices}${r.unsure ? ', unsure' : ''})`);
    }
  }

  const f = await F.dawn('TEST_CV_DAWN');
  await L.syncLedger(f.campaignId);
  await fact(f, 'Garrick', 'Garrick mends nets by the river.');

  group('2. Ordinary questions are the DM\'s to voice, from the record');
  for (const [q, who, holds] of [
    ['I ask Mara, "What do you know about Garrick?"', ['Mara'], /mends nets/],
    ['I ask Mara, "What is Garrick like?"', ['Mara'], /mends nets/],
    ['I ask Mara, "Is Garrick an honest man?"', ['Mara'], /mends nets/],
    ['I ask Garrick, "Do you remember me?"', ['Garrick'], /Garrick and the player have met before/],
    ['I ask Garrick, "What is your name?"', ['Garrick'], /Their name is Garrick, and that is the name they give/],
    ['I ask Mara, "What is your name?"', ['Mara'], /Their name is Mara, and that is the name they give/],
    ['I ask Garrick, "Is there a job going?"', ['Garrick'], /25 gold/],
    ['I ask Garrick, "What do you know about Marcus?"', ['Garrick'], /ask which is meant/],
  ]) {
    const r = await ask(f, q, who);
    check(r?.voiced === true && holds.test(r.directive) && !/answers: “/.test(r.directive) && r.diagnostics.voiced && r.diagnostics.protected === false, `${q} (${r ? (r.voiced ? 'voiced' : `locked ${r.diagnostics.lock}`) : 'open'})`);
  }
  {
    const word = await K.sceneDirective(f.campaignId, { voices: [f.npc.Garrick], here: await K.presence(f.campaignId) });
    check(/never change or contradict it/.test(word) && /may give a small detail of their own/.test(word) && /nothing has to be added/.test(word) && !/neither guess/.test(word), 'the note beside it: add, never change, and never asked to add');
    check(!/neither guess|nothing else\. Asked/.test(await C.chapterPromptBlock(f.campaignId, { voices: [f.npc.Garrick] })), 'and the chapter block says the same');
  }

  {
    const far = await F.dawn('TEST_CV_FAR');
    const r = await ask(far, 'I ask Garrick, "Have we met before?"', ['Garrick']);
    check(r?.voiced && /claim no earlier meeting/.test(r.directive), 'never met on record: told so, not left as a gap to fill');
  }

  {
    const held = await ask(f, 'I ask Mara, "What do you know about Garrick?"', ['Mara']);
    const free = await ask(f, 'I ask Garrick, "What is Garrick\'s name?"', ['Garrick']);
    check(/no dodge, shrug, glance/.test(held.directive) && !/no dodge/.test(free?.directive || ''), 'somebody with a secret answers an ordinary question with no tell; nobody else is told of any');
  }

  group('3. Nobody is picked when two could be meant');
  {
    const two = await ask(f, '"Do you remember me?"', ['Mara', 'Garrick'], { unsure: true });
    check(two?.voiced && /whoever the player means/.test(two.directive) && !/answers it aloud, in character: .*Mara Brook/.test(two.directive), 'voiced, and left to the scene');
    const lost = await ask(f, '"Is Garrick dead?"', []);
    check(lost && !lost.voiced && isNotKnown(lost.core) && !/Nothing you/.test(lost.core), `a locked answer is in nobody's name, and never "nothing you know" (${lost?.core})`);
  }

  group('4. What stays locked');
  await fact(f, 'Marcus Hale', 'Won a reed-pipe contest at Harrowgate.', { audience: 'flagged', knowers: [f.npc['Marcus Hale'], f.npc.Mara] });
  for (const [label, q, who, lock] of [
    ['a secret, asked of its holder', 'I ask Jakob, "Tell me about your sword. Where is it from?"', ['Jakob'], 'secret'],
    ['the same, asked of somebody else', 'I ask Garrick, "What do you know about Jakob\'s sword?"', ['Garrick'], 'secret'],
    ['what anybody hides', 'I ask Garrick, "What is Mara hiding?"', ['Garrick'], 'secret'],
    ['a death', 'I ask Garrick, "Is Mara dead?"', ['Garrick'], 'death'],
    ['a debt', 'I ask Garrick, "What does Mara owe you?"', ['Garrick'], 'promise_or_debt'],
    ['their own life, not on record', 'I ask Garrick, "Are you married?"', ['Garrick'], 'own_life'],
    ['somebody else\'s life, not on record', 'I ask Garrick, "Is Mara married?"', ['Garrick'], 'could_not_know'],
    ['what only another person knows', 'I ask Garrick, "Which contest did Marcus Hale win?"', ['Garrick'], 'could_not_know'],
    ['a thing nothing is recorded of', 'I ask Garrick, "What was Marcus Hale\'s ring made from?"', ['Garrick'], 'could_not_know'],
    ['what the player themselves know', 'Do I know if Mara is married?', [], 'could_not_know'],
  ]) {
    const r = await ask(f, q, who);
    check(r && !r.voiced && r.diagnostics.lock === lock && !/Harrowgate|starmetal|Ysolde/.test(JSON.stringify(r)), `${label} (${r ? (r.voiced ? 'VOICED' : `${r.diagnostics.lock}: ${r.core}`) : 'OPEN'})`);
  }
  {
    const own = await ask(f, 'I ask Mara, "Which contest did Marcus Hale win?"', ['Mara']);
    check(own?.voiced && /Harrowgate/.test(own.directive), 'and whoever does know it is given it to tell');
  }

  group('5. Through the real turn route');
  {
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: await C.chapterPromptBlock(f.campaignId) }, { role: 'assistant', content: 'Garrick looks up from his net. “Evening.”' }]), f.sessionId]);
    const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
    // The local model's small reads answer nothing here, and never use up a scripted telling.
    const scripted = globalThis.fetch;
    globalThis.fetch = async (input, init) => (/"format"/.test(String(init?.body || '')) && JSON.parse(init.body).format
      ? new globalThis.Response(JSON.stringify({ message: { role: 'assistant', content: '{}' }, done: true, done_reason: 'stop' }) + '\n', { status: 200 }) : scripted(input, init));
    server = await startTurnServer();
    const turn = async (action, ...replies) => {
      for (const r of replies) llm.reply(r);
      const from = llm.calls.length;
      const r = await server.post(`/api/dm-session/${f.sessionId}/message`, { action });
      const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata);
      return { text: r.body.narrative, status: r.status, calls: llm.calls.slice(from).filter((c) => !c.body.format), meta };
    };
    const own = 'Garrick grins. “I never forget a face. You owe the river an apology.”';
    const met = await turn('"Do you remember me?"', own);
    check(met.status === 200 && met.text.includes(own) && !/We have met|Nothing you/.test(met.text) && met.calls.length === 1, `the DM's own words reach the player whole, in one call (${met.text})`);
    check(/have met before/.test(met.calls[0].lastUserMessage) && !/the engine itself states/.test(met.calls[0].lastUserMessage) && met.meta.protected?.voiced === true, 'Garrick, never named by the player, is the one asked; the facts go to the DM');
    const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages);
    check(!stored.some((m) => m.role === 'user' && /\[ENGINE/.test(m.content)), 'the engine\'s note is kept nowhere');
    const shut = await turn('I ask Jakob, "Tell me about your sword. Where is it from?"', 'Jakob sighs. "Starmetal, reforged."');
    check(!/reforged/i.test(shut.text) && /Covers the hilt/.test(shut.text) && shut.meta.protected.lock === 'secret', `a secret is still the engine's (${shut.text})`);
    const named = await turn('I ask Garrick, "What do you know about Mara?"', 'Garrick nods. “She buys rope from old Thessaly Crane.”', 'Garrick nods. “She buys her rope in town.”');
    check(named.calls.length === 1 + 1 && /in town/.test(named.text) && /not on record/.test(named.calls[1].lastUserMessage), 'somebody new named and not written down: asked once more ('+named.calls.length+' '+named.text+')');
    const kept = await turn('I ask Garrick, "What do you know about Mara?"', 'Garrick nods. “She buys rope from old Thessaly Crane.”\n[PERSON_MET: Name="Thessaly Crane" Race="Human" Gender="female" Trade="Ropemaker" Standing="ordinary" Detail="Thessaly twists rope by the river."]');
    check(kept.calls.length === 1 && /Thessaly/.test(kept.text), 'written down as the world rules say: it stands ('+kept.calls.length+' '+kept.text+')');
    const twice = await turn('I ask Garrick, "What do you know about Mara?"', 'Garrick nods. “Ask her friend Orrin Pask.”', 'Garrick nods. “Ask her friend Orrin Pask.”');
    check(/Orrin/.test(twice.text) && !isNotKnown(twice.text), 'an added name twice over is a detail, not a change: no stock line takes its place ('+twice.calls.length+' '+twice.text+')');
  }

  group('6. No fixture is left behind');
} finally {
  if (server) await server.close();
  restoreLlm();
  await purgeFixtures(made);
}
check((await dbAll("SELECT id FROM characters WHERE name LIKE 'TEST_CV%'")).length === 0, 'none');
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

/**
 * Several requests in one message (docs/pm/gameplay-fixes/BRIEF.md, item 3): each is
 * handled, the DM tells what is the DM's, the engine answers what is locked, and nothing
 * locked reaches the DM because of it. The model is stubbed.
 *
 * Run: npm test two-requests
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test two-requests`, never against a real database.');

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
const { requestsIn, putAfterWords } = await import('../server/services/campaignBuilder/requests.js');
const { isNotKnown } = await import('../server/services/campaignBuilder/notKnowing.js');
await import('../server/services/consequenceService.js');

await purgeLeftovers('TEST_TR');
const made = [];
let server = null;
const F = recallFixtures(made);
const far = { band: async (t, topics) => topics.map(() => 'unrelated'), classify: async () => null };
const PAYLOAD = /starmetal|reforged|Ysolde|Vaunce|bellfounder|Easting/i;

try {
  group('1. A message is read as its requests');
  const WHO = ['Ilsa Venn', 'Kenn Marsh', 'Garrick'];
  for (const [action, want] of [
    ['I strike my sword, then ask Ilsa which way he went?', 'act ask'],
    ['I strike my sword on the anvil. "Ilsa, which way did he go?"', 'act ask'],
    ['I sharpen my sword while asking Ilsa where the mill is.', 'act ask'],
    ['I ask Ilsa which way he went and sharpen my sword.', 'ask act'],
    ['I pay Kenn 2 gp and ask him, "What do you know about the cellar?"', 'act ask'],
    ['"Give me the key, Kenn. And what is behind the cellar door?"', 'want ask'],
    ['"Will you come with me? Is Jakob dead?" I ask Kenn.', 'want ask'],
    ['"Are you married, Ilsa? Where were you born?"', 'ask ask'],
    ['I ask Ilsa where Jakob went and what the job pays.', 'ask ask'],
    ['I ask Ilsa where she is from. Then I ask Kenn about the job.', 'ask ask'],
    ['What do I know about Jakob, and who owns the brewery?', 'ask ask'],
    ['I tell Kenn I know what he did, and ask why.', 'say ask'],
    // One request, however it is put.
    ['I walk over to Ilsa and ask her where Jakob is.', 'ask'],
    ['I look Kenn in the eye. "What are you hiding?"', 'ask'],
    ['I confront Kenn. "What are you hiding?"', 'ask'],
    ['I ask Ilsa, "Is Jakob dead?" Then I ask Kenn, "Where is the mill?"', 'ask ask'],
    ['"Where is Jakob?" I ask Ilsa.', 'ask'],
    ['“Good morning, Ilsa. Is Jakob dead?”', 'ask'],
    ['“Is he dead? Who did it?”', 'ask'],
    ['“Tell me about Jakob. What is he hiding?”', 'ask'],
    ['I ask her whether she saw him run and hide.', 'ask'],
    ['"I drew my sword in the cellar. Whose blade is this?"', 'ask'],
    ['Have you seen my sword?', 'ask'],
    // The second pass: orders, lists, no question mark, "I want to know", when and if.
    ['"Two ales, please. And who is that man in the corner?"', 'want ask'],
    ['"Two ales, please, Ilsa. Is Jakob married?"', 'want ask'],
    ['can you tell me about the brewery and give me a drink', 'ask act'],
    ['1) buy rope 2) ask Ilsa about the rats 3) go to the cellar', 'act ask act'],
    ['- buy rope\n- ask Ilsa who owns the brewery\n- head to the cellar', 'act ask act'],
    ['Who is the lord here & how far is the next town', 'ask ask'],
    ['I want to buy a rope and I want to know who owns the mill.', 'act ask'],
    ['After supper I ask Ilsa about her brother and then go to bed.', 'ask act'],
    ['When I reach the mill, I knock and ask who lives there.', 'act ask'],
    ['I bow to Ilsa and say "Good evening." I then ask Kenn whether he owes anyone money.', 'ask'],
    ['"Is he alive?" I ask, reaching for my sword.', 'ask'],
    ['"Where is the mill, and who owns it?"', 'ask'],
  ]) {
    const got = requestsIn(action, WHO).map((r) => r.kind).join(' ');
    check(got === want, `${want}: ${action}${got === want ? '' : ` (${got})`}`);
  }
  const he = () => ({ name: 'Garrick', gender: 'male' });
  const parts = (a, about = he) => requestsIn(a, WHO, about).map((r) => r.text).join(' | ');
  check(parts('"Is Garrick married? What does he do?"') === '“Is Garrick married?” | “What does Garrick do?”', 'a question that leans by a "he" alone is given the name and judged by itself');
  check(parts('"Where does Garrick work, and is he married?"') === '“Where does Garrick work?” | “is Garrick married?”', 'two questions in one sentence too');
  for (const a of ['"Is Garrick married? What is her name?"', '"Does Garrick have a brother? Where is he?"', '"Who killed Garrick? Where is he now?"', '"Is Garrick well? Did he say why he left it?"'])
    check(!parts(a).includes('|'), `whom or what it means is not plain, so it stays whole: ${a}`);
  check(!parts('"Is Garrick married? What does he do?"', () => null).includes('|'), 'and with nobody plainly meant, whole');
  check(putAfterWords('You strike it.\n\n[ROLL_REQUEST: Skill="Athletics" DC=10]', 'X.') === 'You strike it.\n\nX.\n\n[ROLL_REQUEST: Skill="Athletics" DC=10]', 'an answer goes ahead of the roll the reply ends on');

  const f = await F.dawn('TEST_TR_DAWN');
  await L.syncLedger(f.campaignId);
  await K.seedFact((s) => dbRun(s.sql, s.args), { campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc.Garrick, name: 'Garrick', audience: 'public', text: 'Garrick mends nets by the river.', knowers: [] });
  const ask = async (action, names, opts = far) => P.requestedTurn(f.campaignId, { here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId }, action, opts);

  group('2. Each request is judged by itself');
  {
    const r = await ask('I strike my sword on the anvil, then I ask Garrick, "Is Jakob married?"', ['Garrick']);
    check(r?.parts && r.open === 'I strike my sword on the anvil' && isNotKnown(r.core) && r.locked.length === 1, `an act beside a question goes to the DM (${r?.open} | ${r?.core})`);
    check(!/married|Jakob/i.test(`${r.open} ${r.directive}`), 'and the DM is not shown the question the engine answers');
    const plain = await ask('I strike my sword on the anvil, then I ask Mara, "What do you know about Garrick?"', ['Mara']);
    check(plain?.voiced === true && /mends nets/.test(plain.directive) && /more than one thing/.test(plain.directive), 'an ordinary question beside an act is all the DM\'s to tell');
    const sword = await ask('I sharpen my sword, then I ask Garrick, "Which way is the mill?"', ['Garrick']);
    check(!sword || sword.voiced, 'the player\'s own sword is not what is asked about');
    const both = await ask('I ask Mara, "What do you know about Garrick? And is Jakob dead?"', ['Mara']);
    check(both?.parts && /Garrick/.test(both.open) && /mends nets/.test(both.directive) && /^As for your other question/.test(both.core), `two questions: one told by the DM, one by the engine (${both?.core})`);
    const two = await ask('I ask Garrick, "Is Jakob married?" Then I ask Mara, "Is Jakob dead?"', ['Garrick', 'Mara']);
    check(two?.open === null && /Garrick/.test(two.core) && /Mara/.test(two.core), `asked of two people, each answers their own (${two?.core})`);
    check(!isNotKnown((await ask('I search the shelves, then I ask Garrick, "Will you help me?"', ['Garrick']))?.core || ''), 'a request for help is never "I do not know"');
    const called = await ask('"Mara, is Jakob married?"', ['Mara']);
    check(called?.verdict === 'unknown' && !/my own business/.test(called.core), `the name somebody is called by is not whom it is about (${called?.core})`);
    check((await ask('"Is Mara married?"', ['Mara']))?.verdict === 'invent', 'their own name, asked about, still is');
    await dbRun("UPDATE npcs SET gender = 'male' WHERE id = ?", [f.npc.Garrick]);
    const lean = await ask('"Do you know Garrick? Is he dead?"', ['Mara']);
    check(lean?.parts && /Do you know Garrick/.test(lean.open) && !/dead/.test(lean.open) && lean.locked[0].diagnostics.lock === 'death', `one is told and the other is the engine's (${lean?.core})`);
    const single = 'I ask Garrick, "Is Jakob married?"';
    const one = await ask(single, ['Garrick']);
    check(!one?.parts && one?.verdict === 'unknown', 'one question alone is judged as before');
  }

  group('3. A secret stays locked, wherever it stands in the message');
  for (const action of [
    'I draw my own dagger, then I ask Jakob, "Where is your sword from?"',
    'I search the shelves for his sword, then I ask Jakob, "Where did you get it?"',
    'I pay Jakob 2 gp and ask him, "What is your sword made of, and who forged it?"',
    '"Help me with this door, Jakob. And what are you hiding?"',
    '"Two ales, please, Jakob. Where is your sword from?"',
    '1) buy rope 2) ask Jakob where his sword is from',
    'I want to buy a rope, and I want to know where you got that sword, Jakob?',
  ]) {
    const r = await ask(action, ['Jakob']);
    const core = r?.core || '';
    check(r && !r.voiced && /Jakob gives you nothing/.test(core) && !PAYLOAD.test(JSON.stringify(r)), `evaded: ${action} (${core.slice(0, 60)})`);
    if (r?.parts) check(!/made of|forged|hiding|sword from|get it/i.test(r.open || ''), '  and the question is not in the DM\'s part');
  }

  group('4. Their own life: each thing asked is decided and checked by itself');
  {
    const r = await ask('I ask Garrick, "Are you married? Where were you born?"', ['Garrick']);
    check(r?.locked?.filter((t) => t.verdict === 'invent').length === 2 && (r.directive.match(/\[SELF_ANSWER/g) || []).length === 2, 'two inventions, two markers asked for');
    const seen = [];
    const out = await P.settleInventions(r, 'He nods.\n[SELF_ANSWER: Fact="Garrick is married." Says="I am."]\n[SELF_ANSWER: Fact="Garrick was born here." Says="Here."]', async (turn, words) => { seen.push(words); return { outcome: 'written', core: `core ${turn.self.topic}`, factId: 1, reasons: [] }; });
    check(out.length === 2 && /married/.test(seen[0]) && !/born/.test(seen[0]) && /born/.test(seen[1]) && !/married/.test(seen[1]) && /core married/.test(r.core) && /core home/.test(r.core), 'each is settled on its own marker, in order');
    const short = await ask('I ask Garrick, "Are you married? Where were you born?"', ['Garrick']);
    const seen2 = [];
    await P.settleInventions(short, '[SELF_ANSWER: Fact="Garrick is married." Says="I am."]', async (t, words) => { seen2.push(words); return { outcome: 'deflected', core: 'no', factId: null, reasons: [] }; });
    check(seen2.every((w) => !/SELF_ANSWER/.test(w)), 'one marker for two questions is taken for neither');
  }

  group('5. The reply guard refuses only what is guarded');
  {
    const scene = { here: await K.presence(f.campaignId), voices: [f.npc.Jakob], facts: [], acting: false };
    const bad = 'Jakob whispers. "I stole it. I killed for it."';
    const notes = [];
    const run = (action, replies, extra = {}) => K.guardReply(f.campaignId, { scene, action, reply: bad, given: 'Jakob', strip: (t) => t, again: async (n) => { notes.push(n); return replies.shift(); }, ...extra });
    const r = await run('I light the lamp, then I press Jakob for the truth about his sword.', [bad, 'The lamp catches.']);
    check(/The lamp catches/.test(r.reply) && /Jakob gives you nothing/.test(r.reply) && !/stole/.test(r.reply), `the act goes ahead beside the refusal (${r.reply.replace(/\n+/g, ' ')})`);
    check(/light the lamp/i.test(notes[1]) && !/sword|truth/.test(notes[1]), 'the third call is shown the free part only');
    const alone = await run('I press Jakob for the truth about his sword.', [bad]);
    check(/^Jakob gives you nothing/.test(alone.reply), 'one request alone is refused as before');
    const shut = await run('I light the lamp, then I ask Jakob, "Where is your sword from?"', ['The lamp catches.'], { reply: 'The lamp shines on the sword.', open: 'I light the lamp', shut: ['sword'] });
    check(shut.reply === 'The lamp catches.' && shut.redo === 1, 'a reply that brings up the other question is written again');
  }

  group('6. Through the real turn route');
  {
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: await C.chapterPromptBlock(f.campaignId) }, { role: 'assistant', content: 'The taproom is quiet.' }]), f.sessionId]);
    const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
    server = await startTurnServer();
    const turn = async (action, reply) => {
      llm.reply(reply);
      const at = llm.calls.length;
      const r = await server.post(`/api/dm-session/${f.sessionId}/message`, { action });
      return { r, sent: JSON.stringify(llm.calls.slice(at).filter((x) => !x.body.format)[0] || {}) };
    };
    const action = 'I strike my sword on the anvil, then I ask Garrick, "Is Jakob married?"';
    const a = await turn(action, 'The blade rings out and a chip of rust falls away.');
    check(a.r.status === 200 && /rings out/.test(a.r.body.narrative) && isNotKnown(a.r.body.narrative), `both are handled in one reply (${a.r.status}: ${a.r.body.narrative})`);
    check(/I strike my sword on the anvil/.test(a.sent) && !/Is Jakob married/.test(a.sent), 'the DM was sent its own part and not the other');
    const kept = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages);
    check(kept.some((m) => m.role === 'user' && m.content === action) && !kept.some((m) => /\[ENGINE, for this reply/.test(String(m.content))), 'the history keeps the player\'s own words whole, and no directive');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId])).metadata);
    check(meta.protected?.parts?.length === 2 && !/anvil/.test(JSON.stringify(meta.protected)), 'the log says how each was settled, and none of the words');
    const b = await turn('I wipe down the counter, then I ask Jakob, "Where is your sword from?"', 'The counter comes up clean.');
    check(/comes up clean/.test(b.r.body.narrative) && /Jakob gives you nothing/.test(b.r.body.narrative) && !PAYLOAD.test(b.sent + b.r.body.narrative), `an act beside a secret: the act happens, the secret holds (${b.r.body.narrative})`);
  }
} finally {
  try { await server?.close(); } catch { /* closing */ }
  try { restoreLlm(); } catch { /* none installed */ }
  await purgeFixtures(made);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

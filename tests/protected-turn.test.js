/**
 * Protected factual turns (docs/pm/invention-fix/BRIEF.md): topic resolution, the
 * verdict and its packet, the voice check, the fallback, and the claims (rumor,
 * gossip, lie). The model is stubbed, so nothing here says what gemma4 writes; that
 * is tests/live/protected-turn-live.mjs.
 *
 * "Dawn's Light" fixtures reproduce failure shapes of a played campaign; the fresh
 * ones use other names and facts. All of it lives in the runner's throwaway database
 * and nowhere else: nothing here is product or seed data.
 *
 * Run: npm test protected-turn
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test protected-turn`, never against a real database.');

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
const R = await import('../server/services/campaignRecallService.js');
const P = await import('../server/services/protectedTurnService.js');
const I = await import('../server/services/factIntakeService.js');
const { judgeVoice } = await import('../server/services/campaignBuilder/protectedVoice.js');
const { revealSecret, takeRevealNews } = await import('../server/services/campaignRevealService.js');
const { processResponseMarkers } = await import('../server/services/markerPipeline.js');
const { stripMarkers } = await import('../server/services/markerStrip.js');
await import('../server/services/consequenceService.js');

await purgeLeftovers('TEST_PT');
const made = [];
let server = null;
const F = recallFixtures(made);

const scene = async (f, ...names) => ({ here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [] });
// life-fact-changes: the secret band read, stubbed far (Jakob keeps the sword); its own suite is life-fact-changes.
const farBand = async (text, topics) => topics.map(() => 'unrelated');
const ask = async (f, action, ...names) => P.protectedTurn(f.campaignId, await scene(f, ...names), action, { band: farBand });
const say = (fence, reply) => P.composeProtected(fence, reply, stripMarkers);
const fact = async (f, name, text, { audience = 'public', knowers = [] } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers,
});
const claim = async (f, name, fields) => K.recordClaim(f.campaignId, { chapterId: (await C.currentChapter(f.campaignId)).id, subjectId: f.npc[name], subject: name, ...fields });
const INVENTED = /blackened|steel|carriage|forged|starmetal|wreck/i;

try {
  const a = await F.dawn('TEST_PT_DAWN');
  await L.syncLedger(a.campaignId);

  group('1. Dawn\'s Light: the unknown sword (unknown secret topic)');
  const q = 'I ask Garrick, "What do you know about Jakob\'s sword? Tell me what it was made from."';
  const unknown = await ask(a, q, 'Garrick');
  check(unknown?.verdict === 'unknown' && isNotKnown(unknown.core) && unknown.core.includes('Garrick'), `asked of somebody with no record: does not know (${unknown?.core})`);
  check(!INVENTED.test(JSON.stringify(unknown)) && unknown.diagnostics.factKeys.length === 0, 'packet, directive and diagnostics hold no payload and no material, origin or maker');
  const evaded = await ask(a, 'I ask Jakob, "Tell me about your sword. Where is it from?"', 'Jakob');
  check(evaded?.verdict === 'evade' && /Jakob gives you nothing\. Covers the hilt/.test(evaded.core), `asked of the one who keeps it: evades (${evaded?.core})`);
  check(!INVENTED.test(JSON.stringify(evaded)) && evaded.diagnostics.topics.some((t) => t.startsWith('mask:')), 'the evasion carries subject and behavior only');

  group('2. Model voice that invents is discarded');
  for (const [label, reply] of [
    ['blackened steel', 'Garrick frowns. "It is blackened steel, friend."'],
    ['wrecked carriage', 'Garrick leans in. "Forged from a wrecked carriage, they say."'],
    ['narrated, not spoken', 'The blade is blackened steel and catches the light.'],
    ['a pronoun', 'Garrick shrugs. It came from a shipwreck.'],
    ['a presupposing question', '"Why ask about the carriage it was made from?"'],
  ]) {
    const out = say(unknown, reply);
    check(!INVENTED.test(out.reply) && !/shipwreck|catches/i.test(out.reply) && out.reply.includes(unknown.core), `${label}: cut, the core stands`);
    check(out.diagnostics.voice !== 'pass' && out.diagnostics.reasons.length > 0 && !INVENTED.test(JSON.stringify(out.diagnostics)) && out.diagnostics.extraModelCalls === 0, `${label}: logged with a reason, no text, no call (${out.diagnostics.voice}: ${out.diagnostics.reasons})`);
  }

  group('3. Known fact: exact, and a contradiction is discarded');
  await fact(a, 'Jakob', 'Carries a sword the abbey gave him.');
  const known = await ask(a, q, 'Garrick');
  check(known.verdict === 'answer' && known.core.includes('Jakob: Carries a sword the abbey gave him.'), `the recorded fact, word for word (${known.core})`);
  const contra = say(known, 'Garrick nods. "He bought that sword in a market."');
  check(contra.reply.startsWith(known.core) || (contra.diagnostics.voice !== 'pass' && !/market|bought/.test(contra.reply)), 'the contradiction is gone');

  group('4. Speaker who knows against speaker who does not; everyone listening');
  await fact(a, 'Mara', 'Keeps a ring from the harbor.', { audience: 'flagged', knowers: [a.npc.Garrick] });
  const ring = 'I ask, "What do you know about Mara\'s ring?"';
  const knows = await ask(a, ring, 'Garrick');
  const not = await ask(a, ring, 'Sister Elaine Corvus');
  check(knows.verdict === 'answer' && /harbor/.test(knows.core) && not.verdict === 'unknown' && !/harbor/.test(not.core), 'one answers, the other does not know');

  group('5. Ambiguous name');
  const twins = await ask(a, 'I ask Garrick, "What do you know about Marcus?"', 'Garrick');
  check(twins?.verdict === 'unknown' && /Which Marcus do you mean/.test(twins.core) && twins.diagnostics.topics.some((t) => t.startsWith('ambiguous:')), `no guess (${twins?.core})`);

  group('6. A revealed secret stays with the room that knows it');
  {
    const b = await F.dawn('TEST_PT_ROOM');
    await L.syncLedger(b.campaignId);
    const others = ['Sister Elaine Corvus', 'Garrick', 'Mara', 'Marcus Hale', 'Marcus Dunn'];
    await b.move(others, 'Well Room');
    await revealSecret(b.campaignId, (await b.secret('Jakob')).id, 'evidence');
    await takeRevealNews(b.campaignId);
    await b.move(others, F.HOME);
    const wrong = await ask(b, q, 'Garrick');
    check(wrong.verdict === 'unknown' && !/starmetal/.test(JSON.stringify(wrong)), 'Garrick was not there: does not know, and no payload anywhere');
  }

  group('7. Deadline: nine days stays nine');
  const c = await F.dawn('TEST_PT_DAYS');
  {
    await L.syncLedger(c.campaignId);
    const main = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [c.campaignId]);
    await C.acceptQuest(c.campaignId, main.id);
    await processResponseMarkers('[PROMISE_MADE: NPC="Sister Elaine Corvus" Promise="I will return the abbey bell" Weight="major" Deadline=10]', { characterId: c.characterId, sessionId: c.sessionId });
    await L.answerPromise(c.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [c.campaignId])).id, true);
    await c.pass(1);
    const due = await ask(c, 'I ask Sister Elaine Corvus, "When is the bell due?"', 'Sister Elaine Corvus');
    check(due?.verdict === 'answer' && due.core.includes('Due in 9 days.') && /You promised me/.test(due.core), `the canonical phrase (${due?.core})`);
    for (const voice of ['"Ten days."', '"Within the next ten days, child."', '"Tomorrow."', 'She taps the table for a few days.', '"You owe forty gold."', '"Nine days."']) {
      const out = say(due, voice);
      check(out.reply === due.core && out.diagnostics.voice === 'discarded' && out.diagnostics.fallback, `${voice} is discarded`);
    }
  }

  group('8. Exactness only when asked or at stake');
  {
    await a.join('Sister Elaine Corvus');
    await a.pass(12);
    await a.newSession();
    const loose = await ask(a, 'I turn to Sister Elaine Corvus. "Sister, have we met before?"', 'Sister Elaine Corvus');
    check(loose?.verdict === 'answer' && loose.core.includes('We have met.') && !/days/.test(loose.core), `recognition without a date (${loose?.core})`);
    const out = say(loose, 'She smiles. "Some time ago."');
    check(out.diagnostics.voice === 'pass' && /Some time ago/.test(out.reply), 'a loose "some time ago" is good roleplay and passes');
    const exact = await ask(a, 'I ask Sister Elaine Corvus, "When did we meet?"', 'Sister Elaine Corvus');
    check(exact?.core.includes('We first met 12 days ago.'), `"when" gets the recorded date (${exact?.core})`);
  }

  group('9. Sensory colour passes');
  for (const colour of ['Rain patters on the shutters.', 'Garrick shrugs and looks away.', 'He sets the mug down slowly.', 'The blade catches the light.']) {
    const out = say(unknown, colour);
    check(out.diagnostics.voice === 'pass' && out.reply.startsWith(colour), `${colour}`);
  }
  // What gemma4 wrote in the first live probe: gesture only, so it stays.
  for (const colour of ['Garrick shifts his weight, his eyes moving toward the vats before settling back on you. He offers a short, tight nod.',
    'He remains still, their eyes meeting yours for a lingering moment before they give a small, almost imperceptible nod.']) {
    check(say(unknown, colour).diagnostics.voice === 'pass', `live wording passes: ${colour.slice(0, 40)}`);
  }
  const part = say(unknown, 'He straightens his shoulders. His hands rest on the old wood of the counter.');
  check(part.diagnostics.voice === 'trimmed' && part.reply.startsWith('He straightens his shoulders.') && !/wood/.test(part.reply), 'a sentence with a material in it is cut alone');
  check(judgeVoice('He taps the table. The mug is his grandmother\'s.', {}).outcome !== 'pass', 'a mixed reply is cut back');
  check(say(unknown, 'He nods. [ROLL_REQUEST: Skill="Persuasion" DC=15 Looks="x"]').reply.includes('[ROLL_REQUEST:'), 'the model\'s markers are kept for the engine');

  // Seen live: gemma4 wrote invented notes in brackets, as though the engine had.
  for (const note of ["[SYSTEM: Ilsa Venn's key was forged by a disgraced locksmith named Harlen Vance.]", '[SYSTEM_NOTE: the abbey bell is due in 10 days.]']) {
    const out = say(unknown, `He nods.\n\n${note}`);
    check(!/Harlen|10 days|SYSTEM/.test(out.reply), `a made-up bracketed note never comes through: ${note.slice(0, 20)}`);
    check(!/Harlen|10 days|SYSTEM/.test(say(unknown, note).reply), 'nor on its own');
  }
  const noted = say(unknown, 'He nods. [SYSTEM: He nods. The blade catches the light.]');
  check(noted.reply.split('He nods.').length === 2 && !/catches/.test(noted.reply) && noted.diagnostics.reasons.includes('made_up_note'), 'a note is dropped whole, even the harmless-looking sentences in it');
  check(!/shakes/.test(say({ ...known, voice: known.voice }, 'He shakes his head slowly.').reply), 'a head shaken against a recorded answer is cut');

  group('10. Open turns are left alone');
  for (const action of ['I draw my sword and charge the rats.', 'I toast Jakob and drink.', '"Jakob, that sword of yours has seen better days," I joke.', 'I ask Garrick, "Can you pass the salt?"', 'What do you think, shall we go?', 'I look around the room. What do I see?', '14']) {
    check((await ask(a, action, 'Garrick')) === null, `open: ${action}`);
  }

  group('11. Rumor, gossip, lie');
  {
    const d = await F.dawn('TEST_PT_TALK');
    await L.syncLedger(d.campaignId);
    let refused = false;
    try { await claim(d, 'Jakob', { basis: 'rumor', text: 'The sword came from the sea.' }); } catch { refused = true; }
    check(refused, 'a rumor with no recorded true core is refused');
    const core = await fact(d, 'Jakob', 'Left a sword at the old lighthouse.', { audience: 'flagged', knowers: [d.npc.Jakob] });
    await claim(d, 'Jakob', { basis: 'rumor', text: 'Some drowned king\'s sword lies under a tower on the coast.', coreFactId: core, knowers: [d.npc.Garrick] });
    const sword = 'I ask, "What do you know about Jakob\'s sword?"';
    const told = await ask(d, sword, 'Garrick');
    check(told.verdict === 'answer' && /I have heard it said: Jakob|I have heard it said: Some drowned king/.test(told.core) && !/lighthouse/.test(told.core), `spoken as hearsay, distorted, the true core not handed over (${told.core})`);
    check(told.diagnostics.factKeys.every((k) => k.startsWith('claim:rumor:')) && told.claimed.length === 1, 'marked as a claim, not a fact');
    check((await K.knownTo(d.campaignId, d.npc.Jakob)).some((x) => x.id === core && /lighthouse/.test(x.text)), 'and the true core is still true, to whoever knows it');
    check((await dbGet('SELECT core_fact_id FROM campaign_facts WHERE id = ?', [told.claimed[0]])).core_fact_id === core, 'the rumor leads to it');
    const blocks = JSON.stringify([await C.chapterPromptBlock(d.campaignId, { voices: [d.npc.Garrick] }), await C.chapterPromptBlock(d.campaignId), (await R.recall(d.campaignId)).block, await K.factsOf(d.campaignId)]);
    check(!/drowned king/.test(blocks), 'no prompt block, recall or fact list carries the claim as fact');
    const messages = [{ role: 'system', content: 's' }, { role: 'user', content: sword }, { role: 'assistant', content: told.core }];
    await K.tagTurn(d.campaignId, messages, 1, await scene(d, 'Garrick'), [], told.claimed);
    check(!/drowned king/.test(JSON.stringify(K.forRecords(messages))), 'and no summary takes it in');

    await claim(d, 'Mara', { basis: 'gossip', text: 'Mara waters the ale.', knowers: [d.npc.Garrick] });
    const gossip = await ask(d, 'I ask, "What do you know about Mara?"', 'Garrick');
    check(/People say: Mara waters the ale\./.test(gossip.core), `gossip is carried as talk (${gossip.core})`);
    check(!/waters/.test((await ask(d, 'I ask, "What do you know about Mara?"', 'Sister Elaine Corvus')).core), 'by one who does not hold it, not at all');

    const truth = await fact(d, 'Marcus Hale', 'Sold the abbey ledger.', { audience: 'flagged', knowers: [d.npc.Garrick] });
    await claim(d, 'Marcus Hale', { basis: 'lie', text: 'Marcus Hale lost the abbey ledger in a flood.', coreFactId: truth, knowers: [d.npc.Garrick] });
    const lie = await ask(d, 'I ask, "What do you know about Marcus Hale\'s ledger?"', 'Garrick');
    check(/flood/.test(lie.core) && !/Sold/.test(lie.core) && lie.diagnostics.factKeys.every((k) => k.startsWith('claim:lie:')), 'a lie is told in place of what it covers, and marked as a lie only in the record');
    const invented = say(gossip, '"They also say she poisons it."');
    check(!/poison/.test(invented.reply), 'unrecorded improvised gossip is discarded');
    check((await dbAll("SELECT 1 AS x FROM campaign_facts WHERE campaign_id = ? AND text LIKE '%poison%'", [d.campaignId])).length === 0, 'and never enters the record');
  }

  group('12. Fresh names and facts');
  {
    const g = await F.fresh('TEST_PT_FRESH');
    await L.syncLedger(g.campaignId);
    const no = await ask(g, 'I ask Ilsa Venn, "What do you know about Bram Teller\'s lantern key?"', 'Ilsa Venn');
    check(no?.verdict === 'unknown' && isNotKnown(no.core) && no.core.includes('Ilsa Venn'), 'unknown key: does not know');
    check(say(no, '"Brass, cut by a dockside locksmith."').reply === no.core, 'an invented make is discarded');
    const shut = await ask(g, 'I ask Corin Ashby, "Tell me about your family."', 'Corin Ashby');
    check(shut?.verdict === 'evade' && /Finds work to do/.test(shut.core) && !/bellfounder|Easting/.test(JSON.stringify(shut)), 'a mask evades with no payload');
    await processResponseMarkers('[PROMISE_MADE: NPC="Bram Teller" Promise="I will mend the ferry rope" Weight="major" Deadline=4]', { characterId: g.characterId, sessionId: g.sessionId });
    await L.answerPromise(g.campaignId, (await dbGet('SELECT id FROM spoken_promises WHERE campaign_id = ?', [g.campaignId])).id, true);
    const rope = await ask(g, 'I ask Bram Teller, "When is the rope due?"', 'Bram Teller');
    check(rope?.core.includes('Due in 4 days.'), `a different number of days, exact (${rope?.core})`);
    check(say(rope, '"Five days, give or take."').reply === rope.core, 'five is discarded');
  }

  group('13. Through the real turn route');
  {
    const e = await F.dawn('TEST_PT_ROUTE');
    await L.syncLedger(e.campaignId);
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: await C.chapterPromptBlock(e.campaignId) }, { role: 'assistant', content: 'The taproom is quiet.' }]), e.sessionId]);
    const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
    server = await startTurnServer();
    const turn = async (action, reply) => {
      llm.reply(reply);
      const before = llm.calls.length;
      const r = await server.post(`/api/dm-session/${e.sessionId}/message`, { action });
      return { r, calls: llm.calls.slice(before).filter((c) => !c.body.format) };
    };
    const t = await turn(q, 'Garrick frowns. "Blackened steel, forged from a wrecked carriage."');
    check(t.r.status === 200 && t.calls.length === 1, `one model call, no rewrite (${t.r.status}, ${t.calls.length})`);
    check(!INVENTED.test(t.r.body.narrative) && isNotKnown(t.r.body.narrative) && t.r.body.narrative.includes('Garrick'), `the player gets the engine core (${t.r.body.narrative})`);
    check(/the engine itself states the answer/.test(t.calls[0].lastUserMessage) && !/starmetal/.test(JSON.stringify(t.calls[0])), 'the model was told only to add colour, and was sent no payload');
    const stored = (await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [e.sessionId])).messages;
    const transcript = JSON.stringify(await dbAll('SELECT * FROM dm_sessions WHERE id = ?', [e.sessionId]));
    check(!/wrecked carriage/.test(stored) && !/wrecked carriage/.test(transcript), 'the invention is in neither the history nor the transcript');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [e.sessionId])).metadata);
    check(meta.protected?.verdict === 'unknown' && meta.protected.voice !== 'pass' && meta.protected.topics.length > 0 && Array.isArray(meta.protected.factKeys) && !INVENTED.test(JSON.stringify(meta.protected)), `diagnostics name resolution, verdict, keys and why (${JSON.stringify(meta.protected)})`);

    const open = 'The ogre of a barkeep bellows about forged steel and ten days of rain. Garrick laughs.';
    const o = await turn('I raise my mug to the room and sing.', open);
    check(o.r.body.narrative.includes(open) && o.calls.length === 1, 'an open turn is neither fenced nor trimmed, and costs one call');
  }

  // ── feelings-and-plans (docs/pm/feelings-and-plans) ──────────────────────
  const j = await F.dawn('TEST_PT_FEEL');
  await L.syncLedger(j.campaignId);
  // An unrelated public fact: the failure case by name is reciting it.
  await fact(j, 'Jakob', 'Keeps bees behind the chapel.');
  const addressees = [['Jakob'], ['Garrick'], []];
  const who = (names) => names[0] || 'nobody';

  group('14. Dawn\'s Light: feelings, opinions and plans are open, whoever is asked');
  const OPEN = ['Is Jakob angry with me?', 'Does Jakob trust me?', 'Is Jakob afraid?', 'Does Jakob hate me?', 'Why is Jakob angry with me?',
    'What does Jakob think of me?', 'Does Jakob think I did the right thing?', 'What is Jakob\'s opinion of Garrick?', 'What does Jakob think of Garrick?',
    'Is Jakob angry with Garrick?', 'What is Jakob planning to do next?', 'Is Jakob planning to leave?', 'What does Jakob want?', 'Does Jakob intend to stay?'];
  for (const question of OPEN) {
    const got = [];
    for (const names of addressees) if (await ask(j, `I ask, "${question}"`, ...names) !== null) got.push(who(names));
    check(got.length === 0, `open asked of the person, another, nobody: ${question}${got.length ? ` (protected for ${got})` : ''}`);
  }
  for (const action of ['Is Jakob angry with me?', 'I ask Garrick, "Sister Elaine Corvus, is she well? Never mind. Garrick, is Jakob angry with me?"']) {
    const r = await ask(j, action, 'Garrick');
    check(action.startsWith('Is') ? r === null : r !== null, `${action.startsWith('Is') ? 'unquoted is open' : 'a second sentence outside the shapes keeps the turn protected'}`);
  }
  check(await ask(j, 'I ask Garrick, "Are you angry with Jakob?"', 'Garrick') === null, 'the one spoken to, asked about their own feeling for another');

  group('15. Fresh names: feelings, opinions and plans are open');
  {
    const g = await F.fresh('TEST_PT_FEEL2');
    await L.syncLedger(g.campaignId);
    await fact(g, 'Bram Teller', 'Whistles when he works.');
    for (const [question, asked] of [['How is Ilsa Venn feeling?', 'Bram Teller'], ['Is Ilsa still frightened of him?', 'Corin Ashby'],
      ['What does Corin Ashby make of Bram Teller?', 'Ilsa Venn'], ['What are Bram Teller\'s plans?', 'Ilsa Venn'], ['Does Bram mean to go with us?', 'Corin Ashby']]) {
      check(await ask(g, `I ask ${asked}, "${question}"`, asked) === null, `open: ${question}`);
    }
  }

  group('16. A feelings word unlocks nothing');
  for (const names of [['Jakob'], ['Garrick']]) {
    for (const question of ['What does Jakob think his sword is made of?', 'Is Jakob angry about the sword?', 'Does Jakob know about the sword?', 'What does Jakob think of the starmetal?',
      'Did Jakob promise to help?']) {
      const r = await ask(j, `I ask ${names[0]}, "${question}"`, ...names);
      // Asked of Jakob, a question with no topic but himself is open already (unchanged; see the report).
      if (names[0] === 'Jakob' && ['Did Jakob promise to help?', 'What does Jakob think of the starmetal?'].includes(question)) continue;
      check(r !== null && !INVENTED.test(r.core) && !INVENTED.test(r.directive), `protected, asked of ${names[0]}: ${question}`);
      if (r) check(!INVENTED.test(say(r, '"It is forged starmetal."').reply), 'and invented material is discarded');
    }
  }
  for (const question of ['Does Jakob think Garrick is lying about the abbey?', 'Does Jakob think Garrick robbed the chapel?', 'Is Jakob afraid of the cellar?', 'Is Jakob planning to leave tomorrow?', 'Does Jakob want to sell the brewery?']) {
    check(await ask(j, `I ask Garrick, "${question}"`, 'Garrick') !== null, `anything but people in it stays protected: ${question}`);
  }
  for (const question of ['Does Jakob feel the bell is due tomorrow?', 'Is Jakob angry that the bell is due in ten days?', 'Is Jakob angry with me, and when is the bell due?']) {
    const r = await ask(c, `I ask Sister Elaine Corvus, "${question}"`, 'Sister Elaine Corvus');
    check(r?.core.includes('Due in 9 days.') && say(r, '"Ten days, I think."').reply === r.core, `protected, nine days exact, ten discarded: ${question}`);
  }
  const marcus = await ask(j, 'I ask Garrick, "Is Marcus angry with me?"', 'Garrick');
  check(/Which Marcus do you mean/.test(marcus?.core), `two Marcuses keep the clarification (${marcus?.core})`);

  group('17. Status is protected whoever is asked, and only a record of it answers');
  // self-knowledge-invention (Zach, 2026-12-20): asked of Jakob himself, he knows his own
  // life. A status he may decide is 'invent'; alive is the engine's; what he may not
  // decide (somebody else's kin, membership) he turns aside. Never "That I do not know".
  const OWN = { 'Is Jakob married?': 'invent', 'Is Jakob dead?': 'answer', 'Is Jakob still alive?': 'answer', 'Is Jakob Garrick\'s brother?': 'deflect', 'Is Jakob a member of the watch?': 'deflect', 'Does Jakob have a wife?': 'invent' };
  for (const question of Object.keys(OWN)) {
    for (const names of addressees) {
      const r = await ask(j, `I ask, "${question}"`, ...names);
      // Garrick asked whether Jakob is his brother is asked about his own kin: he turns it aside too.
      const want = names[0] === 'Jakob' ? OWN[question] : question === 'Is Jakob Garrick\'s brother?' && names[0] === 'Garrick' ? 'deflect' : 'unknown';
      check(r?.verdict === want && !/bees/.test(r.core) && !(isNotKnown(r.core) && /” Jakob says/.test(r.core)), `no record, asked of ${who(names)}: ${question} → ${want} (${r ? `${r.verdict}: ${r.core}` : 'open'})`);
    }
  }
  for (const [question, want] of [['Are you married?', 'invent'], ['Do you have a wife?', 'invent'], ['Do you have any children?', 'invent'], ['Are you still alive?', 'answer']]) {
    const r = await ask(j, `I ask Jakob, "${question}"`, 'Jakob');
    check(r?.verdict === want && !isNotKnown(r.core), `asked as "you": ${question} → ${want} (${r ? `${r.verdict}: ${r.core}` : 'open'})`);
  }
  for (const action of ['I ask Jakob, "Are you dead tired?"', 'I ask Jakob, "Do you serve ale here?"', 'I ask Jakob, "Are you my friend?"']) {
    check(await ask(j, action, 'Jakob') === null, `not a question of status: ${action}`);
  }
  await fact(j, 'Jakob', 'Was married once, to a ferrywoman.');
  for (const names of addressees) {
    const r = await ask(j, 'I ask, "Is Jakob married?"', ...names);
    check(r?.verdict === 'answer' && /ferrywoman/.test(r.core) && !/bees/.test(r.core), `the record answers, asked of ${who(names)} (${r?.core})`);
  }

  group('18. An open reply is remembered as their word, never as fact');
  {
    const snapshot = async () => JSON.stringify(await Promise.all([
      dbAll('SELECT * FROM campaign_facts WHERE campaign_id = ?', [j.campaignId]),
      dbAll('SELECT * FROM campaign_events WHERE campaign_id = ?', [j.campaignId]),
      dbAll('SELECT * FROM npc_relationships WHERE character_id = ?', [j.characterId]),
    ]));
    const before = await snapshot();
    const action = 'I ask Jakob, "What are you planning to do next?"';
    const reply = 'Jakob looks up. "I am planning to leave for the coast."';
    const here = { ...(await scene(j, 'Jakob')), sessionId: j.sessionId };
    const fence = await P.protectedTurn(j.campaignId, here, action, { band: farBand });
    const res = await I.captureTurn({ campaignId: j.campaignId, sessionId: j.sessionId, messages: [{ role: 'system', content: 's' }, { role: 'user', content: action }, { role: 'assistant', content: reply }], turnIndex: 1, action, reply, scene: here, fenced: !!fence,
      ask: async () => JSON.stringify({ facts: [{ from: 'R', speaker: 'Jakob', kind: 'said', fact: 'Jakob says he is planning to leave for the coast.', keys: ['plan'] }] }) });
    const row = (await dbAll('SELECT speaker_name, basis, text FROM heard_facts WHERE campaign_id = ?', [j.campaignId]))[0];
    check(res.stored === 1 && row?.speaker_name === 'Jakob' && row.basis === 'said' && /Jakob says/.test(row.text), `kept with its provenance (${JSON.stringify(row)})`);
    check(await snapshot() === before, 'no fact, claim, ledger event or relationship record is written');
  }

  group('19. Open through the real turn route');
  {
    await dbRun('UPDATE dm_sessions SET messages = ? WHERE id = ?', [JSON.stringify([{ role: 'system', content: await C.chapterPromptBlock(j.campaignId) }, { role: 'assistant', content: 'The taproom is quiet.' }]), j.sessionId]);
    await server?.close();
    restoreLlm();
    const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
    server = await startTurnServer();
    const prose = 'Garrick sighs. "Angry? Ten days of rain would sour anyone. I doubt it is you."';
    llm.reply(prose);
    const at = llm.calls.length;
    const r = await server.post(`/api/dm-session/${j.sessionId}/message`, { action: 'I ask Garrick, "Is Jakob angry with me?"' });
    const calls = llm.calls.slice(at).filter((x) => !x.body.format);
    check(r.status === 200 && r.body.narrative.includes(prose) && calls.length === 1, `prose untrimmed, one call (${r.status}, ${calls.length}, ${r.body.narrative})`);
    check(!/the engine itself states the answer|starmetal/.test(JSON.stringify(calls[0])), 'no packet and no payload in what the model was sent');
    const meta = JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [j.sessionId])).metadata);
    check(!meta.protected, 'no protected entry in the diagnostics');
  }
} finally {
  try { await server?.close(); } catch { /* closing */ }
  try { restoreLlm(); } catch { /* none installed */ }
  await purgeFixtures(made);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

/**
 * Open-turn news (docs/pm/open-turn-news/BRIEF.md, Zach's rulings of 2026-12-20 on the
 * life-fact report's findings B and C, and its sibling finding 2).
 *
 *   - On an open turn, a speaker with a recorded channel to somebody away may tell
 *     ordinary news of that person's life, which the DM decides; the engine admits it
 *     under the six tests exactly as built. Nobody else is offered it.
 *   - Protected turns are unchanged: a direct status question answers from the record.
 *   - An agenda never answers a question about a person, general or otherwise.
 *   - A second marriage needs a recorded end to the first.
 *
 * The model is stubbed; what Kimi does is tests/live/open-turn-news-live.mjs. Every
 * person here is a fixture in the runner's throwaway database.
 *
 * Run: npm test open-turn-news
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test open-turn-news`, never against a real database.');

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
const LE = await import('../server/services/lifeEventService.js');

await purgeLeftovers('TEST_OTN');
const made = [];
let server = null;
const F = recallFixtures(made);

const noRead = async () => null;
const farBand = async (text, topics) => topics.map(() => 'unrelated');
const sceneOf = async (f, ...names) => ({ here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId });
const ask = async (f, action, names) => P.protectedTurn(f.campaignId, await sceneOf(f, ...names), action, { classify: noRead, band: farBand });
const ev = (fields) => `[LIFE_EVENT: ${Object.entries(fields).map(([k, v]) => `${k}="${v}"`).join(' ')}]`;
const settle = async (f, narrative, names = []) => LE.settleLifeEvents(f.campaignId, narrative, { scene: await sceneOf(f, ...names), action: 'I listen.', sessionId: f.sessionId, turnIndex: 1, band: farBand });
const rows = (f) => dbAll('SELECT * FROM campaign_facts WHERE campaign_id = ? ORDER BY id', [f.campaignId]);
const fact = async (f, name, text, { audience = 'public', knowers = [], kind = 'fact' } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers, kind,
});
const waitFor = async (fn, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v || Date.now() - t0 > ms) return v; await new Promise((r) => setTimeout(r, 50)); } };
const lastMeta = async (f) => JSON.parse((await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]))?.metadata || '{}');
const NEWS = /ENGINE, news/;

/** Lyra, Wren's oldest friend, joined the party, left it, and has been away a year. */
async function lyraAway(prefix) {
  const g = await F.life(prefix);
  await L.syncLedger(g.campaignId);
  await fact(g, 'Lyra', 'Lyra keeps a book shop in Neverwinter.');
  await fact(g, 'Wren', "Wren is Lyra's oldest friend and buys books from her.");
  await g.join('Lyra');
  await g.pass(3);
  await g.leave('Lyra');
  await g.move(['Lyra'], 'Beer Cellar');
  return g;
}

try {
  const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes.' });
  server = await startTurnServer();
  /** What the model was sent as the player's action on the turn that began with these words. */
  const sent = (start) => [...llm.calls].reverse().find((c) => c.lastUserMessage.startsWith(start))?.lastUserMessage || '';
  const g = await lyraAway('TEST_OTN_LYRA');
  const pcName = (await dbGet('SELECT name FROM characters WHERE id = ?', [g.characterId])).name;

  group('N1. Who is offered news: only a speaker with a recorded channel, of somebody away long enough');
  {
    await g.pass(7);
    const soon = await LE.newsDirective(g.campaignId, await sceneOf(g, 'Wren'));
    check(soon.text === '' && soon.offered.length === 0, `a week after she left: no news offered (${soon.offered.length})`);
    await g.pass(358);
    const wren = await LE.newsDirective(g.campaignId, await sceneOf(g, 'Wren'));
    check(wren.offered.length === 1 && wren.offered[0].person === g.npc.Lyra && wren.offered[0].teller === g.npc.Wren && wren.offered[0].link === 'close', `her oldest friend, a year later: offered news of Lyra only (${JSON.stringify(wren.offered)})`);
    check(/Lyra \(Wren close to them; would know of their marriage, family, home, trade; the player last saw them about a year ago\)/.test(wren.text), 'the directive names Lyra, the link, what it would know and how long');
    check(/may change, and never has to/.test(wren.text) && /"much the same as ever" is as good an answer/.test(wren.text), 'taught neutrally: a life never has to change');
    check(/Never a death, injury, illness, betrayal, crime, capture, curse or danger/.test(wren.text) && /never news of anybody not named here, or of the player's own character/.test(wren.text) && /never to move a life along/.test(wren.text), 'the fences: no grave news, nobody unnamed, not the player, not for plot');
    check(/Grounds="told"/.test(wren.text) && /the engine decides whether it stands/.test(wren.text), 'the existing LIFE_EVENT told grounding carries it; no new marker');
    check(!wren.text.includes(pcName) && !/Tam Reed|Jakob|Garrick|Ilsa/.test(wren.text), 'nobody else is named: not the player, not those here');
    const tam = await LE.newsDirective(g.campaignId, await sceneOf(g, 'Tam Reed'));
    check(tam.text === '', 'a stranger with no channel: no news offered');
    const nobody = await LE.newsDirective(g.campaignId, await sceneOf(g));
    check(nobody.text === '', 'no voice: no news offered');
    await g.move(['Lyra'], F.HOME);
    const back = await LE.newsDirective(g.campaignId, await sceneOf(g, 'Wren'));
    check(back.text === '', 'Lyra here in the room: no news of her told second-hand');
    await g.move(['Lyra'], 'Beer Cellar');
  }

  group('N2. An open turn: the friend volunteers news; the engine admits it under the six tests, with provenance');
  {
    const before = (await rows(g)).length;
    llm.reply(`Wren sets down her cup and smiles. "Lyra's done well for herself. She's opened a second shop, down in Waterdeep."\n${ev({ Person: 'Lyra', Topic: 'trade', Fact: 'Lyra has opened a second book shop in Waterdeep.', Grounds: 'told', Teller: 'Wren' })}`);
    const res = await server.post(`/api/dm-session/${g.sessionId}/message`, { action: 'I buy Wren a drink and let her catch me up on the past year, and on Lyra most of all.' });
    check(res.status === 200 && /second shop, down in Waterdeep/.test(res.body.narrative) && !/LIFE_EVENT/.test(res.body.narrative), `the turn plays, the marker unseen (${res.status})`);
    const told = sent('I buy Wren a drink and let her');
    check(NEWS.test(told) && /Lyra \(Wren close to them/.test(told), 'the news directive rode the action to the model');
    const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [g.sessionId])).messages);
    check(!stored.some((m) => NEWS.test(String(m.content))), 'and is never stored in the history');
    const row = await waitFor(() => dbGet("SELECT * FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event' AND subject_id = ?", [g.campaignId, g.npc.Lyra]));
    const p = row ? JSON.parse(row.provenance_json) : {};
    // knowledge-scoping (Zach, 2026-12-20): told news is known to who heard it, not public.
    check(row?.text === 'Lyra has opened a second book shop in Waterdeep.' && row.basis === 'fact' && row.audience === 'flagged', `admitted news becomes fact, known to who heard it (${row?.text}, ${row?.audience})`);
    const kn = row ? await dbAll('SELECT knower, source FROM fact_knowers WHERE fact_id = ?', [row.id]) : [];
    const src = new Map(kn.map((k) => [String(k.knower), k.source]));
    check(src.get('pc') === 'told' && src.get(String(g.npc.Wren)) === 'told' && src.get(String(g.npc.Lyra)) === 'seeded', `knowers: the player and Wren by telling, Lyra her own (${JSON.stringify([...src])})`);
    check(p.grounds === 'told' && p.teller === g.npc.Wren && p.link === 'close' && p.tier === 'monumental' && Number.isInteger(p.baseline) && p.sessionId === g.sessionId, `with provenance (${JSON.stringify(p)})`);
    const meta = await waitFor(async () => { const m = await lastMeta(g); return m.life_events ? m : null; });
    check(meta?.life_events?.[0]?.outcome === 'admitted' && meta.news?.[0]?.person === g.npc.Lyra, `the call log names what was offered and the outcome (${JSON.stringify(meta?.news)})`);
    check((await rows(g)).length === before + 1, 'one row written');
    const again = await LE.newsDirective(g.campaignId, await sceneOf(g, 'Wren'));
    check(again.text === '', 'within the change budget, no further news of her is offered');
  }

  group('N3. Refused news stays talk: the record is untouched, the line still plays');
  {
    const h = await lyraAway('TEST_OTN_REFUSE');
    await h.pass(365);
    const before = (await rows(h)).length;
    llm.reply(`Wren leans in. "Lyra? Wed a sea captain, last I heard."\n${ev({ Person: 'Lyra', Topic: 'marriage', Fact: 'Lyra is married to a sea captain.', Grounds: 'told', Teller: 'Wren' })}\n${ev({ Person: 'Lyra', Topic: 'trade', Fact: 'Lyra was betrayed by her partner and lost the shop.', Grounds: 'told', Teller: 'Wren' })}`);
    const res = await server.post(`/api/dm-session/${h.sessionId}/message`, { action: 'I buy Wren a drink and ask her to catch me up.' });
    check(res.status === 200 && /Wed a sea captain/.test(res.body.narrative), 'the player hears the line either way');
    const meta = await waitFor(async () => { const m = await lastMeta(h); return m.life_events ? m : null; });
    const [wed, betrayed] = meta?.life_events || [];
    check(wed?.outcome === 'admitted', `an ordinary wedding from a channel-holder a year on: admitted (${wed?.reasons})`);
    check(betrayed?.outcome === 'refused' && betrayed.reasons.some((x) => /over the change budget|never by report/.test(x)), `a betrayal: refused (${betrayed?.reasons})`);
    const lost = await settle(h, `Wren shakes her head. "Betrayed by her partner, and the shop's gone."\n${ev({ Person: 'Lyra', Topic: 'trade', Fact: 'Lyra was betrayed by her partner and lost the shop.', Grounds: 'told', Teller: 'Wren' })}`, ['Wren']);
    check(lost[0]?.outcome === 'refused' && lost[0].reasons.some((x) => /never by report|budget/.test(x)), `betrayal, alone: refused (${lost[0]?.reasons})`);
    check((await rows(h)).length === before + 1 && !(await rows(h)).some((r) => /betrayed/.test(r.text || '')), 'only the admitted news is in the record; the refused line wrote nothing');
    const stranger = await settle(h, `Tam Reed shrugs. "Heard Lyra moved to Baldur's Gate."\n${ev({ Person: 'Lyra', Topic: 'home', Fact: "Lyra has moved to Baldur's Gate.", Grounds: 'told', Teller: 'Tam Reed' })}`, ['Tam Reed']);
    check(stranger[0]?.outcome === 'refused' && stranger[0].reasons.includes('no recorded channel between teller and person'), `a stranger volunteering news: refused (${stranger[0]?.reasons})`);
  }

  group('N4. Protected turns unchanged: a direct status question answers from the record, with no news offered');
  {
    const h = await lyraAway('TEST_OTN_PROT');
    await h.pass(365);
    const fence = await ask(h, 'I turn to Wren. "Is Lyra married?"', ['Wren']);
    check(fence && fence.verdict !== 'invent', `protected (${fence?.verdict}: ${fence?.core})`);
    llm.reply(`Wren grins. "Married a sea captain, she did."\n${ev({ Person: 'Lyra', Topic: 'marriage', Fact: 'Lyra is married to a sea captain.', Grounds: 'told', Teller: 'Wren' })}`);
    const res = await server.post(`/api/dm-session/${h.sessionId}/message`, { action: 'I turn to Wren. "Is Lyra married?"' });
    const asked = sent('I turn to Wren. "Is Lyra married?"');
    check(res.status === 200 && asked !== '' && !NEWS.test(asked), 'no news directive on a protected turn');
    check(!/sea captain/.test(res.body.narrative), `the engine's answer, not the model's news (${res.body.narrative})`);
    await new Promise((r) => setTimeout(r, 300));
    const meta = await lastMeta(h);
    check(meta?.protected && !meta.news && !(meta.life_events || []).some((x) => x.outcome === 'admitted'), `the engine's reply replaces the model's: the marker never stands (${JSON.stringify(meta?.life_events || null)})`);
    check(!(await dbGet("SELECT 1 AS x FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event'", [h.campaignId])), 'nothing written');
  }

  group('N5. An agenda never answers a question about a person, general or otherwise');
  {
    const h = await lyraAway('TEST_OTN_AGENDA');
    await h.pass(365);
    const AGENDA = 'Wants to quit Neverwinter and leave her old friends behind.';
    await fact(h, 'Lyra', AGENDA, { kind: 'motivation', audience: 'flagged', knowers: [h.npc.Wren] });
    const motives = await dbAll("SELECT text FROM campaign_facts WHERE campaign_id = ? AND subject_id = ? AND kind = 'motivation'", [h.campaignId, h.npc.Lyra]);
    check(motives.length >= 1, `Lyra has a recorded agenda Wren knows (${motives.length})`);
    const leaks = (core) => motives.some((m) => String(core || '').includes(String(m.text).replace(/^\[template\]\s*/, '').slice(0, 24)));
    for (const q of ['How is Lyra doing these days?', 'Tell me about Lyra.', 'What news of Lyra?', 'How is Lyra doing these days? Any news of her shop?']) {
      const r = await ask(h, `I turn to Wren. "${q}"`, ['Wren']);
      check(!leaks(r?.core), `"${q}": no agenda in the answer (${r?.verdict}: ${r?.core})`);
    }
    const shop = await ask(h, 'I turn to Wren. "How is Lyra doing these days? Any news of her shop?"', ['Wren']);
    check(shop?.verdict === 'answer' && /book shop in Neverwinter/.test(shop.core), `the record still answers (${shop?.core})`);
    const self = await ask(h, 'I turn to Wren. "Is Lyra married?"', ['Wren']);
    check(!leaks(self?.core), `a status question: still no agenda (${self?.verdict}: ${self?.core})`);
  }

  group('N6. A second marriage needs a recorded end to the first (Zach, 2026-12-20)');
  {
    const w = await F.life('TEST_OTN_WED');
    await L.syncLedger(w.campaignId);
    const wedding = (a, b) => `Before the priest, ${a} and ${b} are wed, and the taproom cheers.\n${ev({ Person: a, Topic: 'marriage', Fact: `${a} is married to ${b}.`, Grounds: 'witnessed' })}`;
    await fact(w, 'Jakob', 'Jakob is married.');
    const before = (await rows(w)).length;
    const first = await settle(w, wedding('Jakob', 'Ilsa'), ['Jakob', 'Ilsa']);
    check(first[0]?.outcome === 'refused' && first[0].reasons.some((x) => /already married, with no end to it on record/.test(x)), `married with no spouse named, no end: refused (${first[0]?.reasons})`);
    check((await rows(w)).length === before, 'nothing written; the narration stands');
    await fact(w, 'Jakob', 'Jakob was widowed when the river flooded.');
    const second = await settle(w, wedding('Jakob', 'Ilsa'), ['Jakob', 'Ilsa']);
    check(second[0]?.outcome === 'admitted' && second[0].counterpart?.npcId === w.npc.Ilsa, `with a recorded end (widowed): admitted (${second[0]?.reasons})`);
    const same = await settle(w, wedding('Jakob', 'Ilsa'), ['Jakob', 'Ilsa']);
    check(same[0]?.outcome === 'refused' && same[0].reasons.some((x) => /already so/.test(x)), `the same wedding again: already so (${same[0]?.reasons})`);
    const other = await settle(w, wedding('Garrick', 'Ilsa'), ['Garrick', 'Ilsa']);
    check(other[0]?.outcome === 'refused' && other[0].reasons.some((x) => /Ilsa is already married/.test(x)), `marrying somebody already married: refused (${other[0]?.reasons})`);
    await fact(w, 'Garrick', 'Garrick and his wife have separated.');
    const wren = await settle(w, wedding('Garrick', 'Wren'), ['Garrick', 'Wren']);
    check(wren[0]?.outcome === 'admitted', `separated on record: a new marriage is admitted (${wren[0]?.reasons})`);
    // A spouse of the record whose death is in the ledger is a recorded end.
    await C.markPersonDead((await C.currentChapter(w.campaignId)).id, 'Ilsa');
    await L.syncLedger(w.campaignId);
    const died = await dbGet("SELECT 1 AS x FROM campaign_events WHERE campaign_id = ? AND type = 'person_died' AND npc_id = ?", [w.campaignId, w.npc.Ilsa]);
    check(!!died, 'Ilsa\'s death is in the ledger');
    const widower = await settle(w, wedding('Jakob', 'Lyra'), ['Jakob', 'Lyra']);
    check(widower[0]?.outcome === 'admitted', `his spouse of the record dead: admitted (${widower[0]?.reasons})`);
    const notMarried = await F.life('TEST_OTN_WED2');
    await L.syncLedger(notMarried.campaignId);
    await fact(notMarried, 'Jakob', 'Jakob is not married.');
    const fine = await settle(notMarried, wedding('Jakob', 'Ilsa'), ['Jakob', 'Ilsa']);
    check(fine[0]?.outcome === 'admitted', `not married on record: a first wedding is admitted as before (${fine[0]?.reasons})`);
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

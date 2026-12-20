/**
 * Per-knower replacement (docs/pm/per-knower-replacement/BRIEF.md, Zach's ruling of
 * 2026-12-20 on the knowledge-scoping report's open question).
 *
 *   - A person answers from what they actually know, even when it is out of date: the
 *     newest fact on a topic THAT THEY KNOW. Tam, who knew Lyra's old lodging and never
 *     heard she moved, still gives it; Garrick, who heard, gives the new one; somebody
 *     who knows only her haunts gives those; somebody who knows nothing gives nothing.
 *   - Hearing the new fact (told, whispered to them, retold in their hearing, witnessed)
 *     updates them. A public replacement leaves nobody with the old version.
 *   - History ("back then") is read per knower. An outdated answer is honest, never a lie.
 *
 * The model is stubbed; what Kimi does is tests/live/per-knower-replacement-live.mjs.
 * Every person here is a fixture in the runner's throwaway database.
 *
 * Run: npm test per-knower-replacement
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test per-knower-replacement`, never against a real database.');

const { initDatabase, dbAll, dbGet, dbRun } = await import('../server/database.js');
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
const N = await import('../server/services/campaignBuilder/notKnowing.js');

await purgeLeftovers('TEST_PKR');
const made = [];
const F = recallFixtures(made);

const farBand = async (text, topics) => topics.map(() => 'unrelated');
const noRead = async () => null;
const sceneOf = async (f, ...names) => ({ here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId });
const ask = async (f, action, names) => P.protectedTurn(f.campaignId, await sceneOf(f, ...names), action, { classify: noRead, band: farBand });
const ev = (fields) => `[LIFE_EVENT: ${Object.entries(fields).map(([k, v]) => `${k}="${v}"`).join(' ')}]`;
const fact = async (f, name, text, { audience = 'public', knowers = [] } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers,
});
const knowersOf = async (id) => new Map((await dbAll('SELECT knower, source FROM fact_knowers WHERE fact_id = ?', [id])).map((k) => [String(k.knower), k.source]));

const OLD = 'Lyra lodges above the Beer Cellar.';
const OLD_RE = /above the Beer Cellar/;
// Six key words, so the engine's word match can see it said again (one key word never can: SAID_MIN).
const ROOM = 'Lyra has rented a room above the cooper\'s yard on Tanner Street.';
const NEWS = /cooper's yard/;
const HAUNT = 'Lyra drinks most evenings at the Copper Kettle.';
const HAUNT_RE = /Copper Kettle/;
const told = (action = 'I buy Wren a drink and let her catch me up.') => ({
  narrative: `Wren smiles over her cup. "Lyra rented a room above the cooper's yard on Tanner Street. Suits her."\n${ev({ Person: 'Lyra', Topic: 'home', Fact: ROOM, Grounds: 'told', Teller: 'Wren' })}`,
  action,
});
const settleNews = async (g, { narrative, action }) => LE.settleLifeEvents(g.campaignId, narrative, { scene: await sceneOf(g, 'Wren'), action, sessionId: g.sessionId, turnIndex: 1, band: farBand });

/**
 * Lyra, Wren's oldest friend, travelled with the party, left, and has been away a year.
 * Her lodging is known to Wren, Tam Reed, Garrick, the player and herself; her evenings at
 * the Copper Kettle only to Ilsa; Jakob knows nothing of her. `oldAudience` 'public' makes
 * the lodging everybody's instead.
 */
async function lyraAway(prefix, { oldAudience = 'flagged' } = {}) {
  const g = await F.life(prefix);
  await L.syncLedger(g.campaignId);
  g.old = await fact(g, 'Lyra', OLD, { audience: oldAudience, knowers: oldAudience === 'public' ? [] : ['pc', g.npc.Lyra, g.npc.Wren, g.npc['Tam Reed'], g.npc.Garrick] });
  // A public fact is also on the person's built row, as the build writes it (campaignBuildService.seedChapter).
  if (oldAudience === 'public') await dbRun("UPDATE chapter_people SET public_facts_json = json_insert(COALESCE(public_facts_json, '[]'), '$[#]', ?) WHERE campaign_id = ? AND npc_id = ?", [OLD, g.campaignId, g.npc.Lyra]);
  g.haunt = await fact(g, 'Lyra', HAUNT, { audience: 'flagged', knowers: [g.npc.Lyra, g.npc.Ilsa] });
  await fact(g, 'Wren', "Wren is Lyra's oldest friend and buys books from her.");
  await g.join('Lyra');
  await g.pass(3);
  await g.leave('Lyra');
  await g.move(['Lyra'], 'Beer Cellar');
  await g.join('Garrick');
  await g.pass(365);
  return g;
}

/** Wren tells the news with Tam Reed, Ilsa and Jakob out of the room; they come back after. */
async function tellNews(g, action) {
  await g.move(['Tam Reed', 'Ilsa', 'Jakob'], 'Beer Cellar');
  const out = await settleNews(g, told(action));
  await g.move(['Tam Reed', 'Ilsa', 'Jakob'], F.HOME);
  g.news = out[0]?.factId ?? null;
  return out;
}

const WHERE = (who) => `I turn to ${who}. "Where does Lyra live these days?"`;
const FIND = (who) => `I turn to ${who}. "Where can I find Lyra?"`;
const tally = { leaks: 0, erasures: 0 };
/** A leak: somebody gives what they do not know. An erasure: somebody who knows something gives nothing. */
const leakIf = (cond) => { if (cond) tally.leaks++; return !cond; };
const eraseIf = (cond) => { if (cond) tally.erasures++; return !cond; };

try {
  group('R1. The rule itself, on plain facts: the newest version each person knows');
  {
    const mk = (id, audience, knowers, supersededBy = null) => ({ id, parentId: null, audience, knowers: new Map(knowers.map((k) => [k, 'told'])), supersededBy, text: `f${id}` });
    const facts = [mk(1, 'public', [], 2), mk(2, 'flagged', [10, 'pc'], 3), mk(3, 'flagged', ['pc'])];
    check(K.knows(facts[0], 20, facts) && !K.knows(facts[1], 20, facts), 'heard nothing since: the oldest (public) version is still theirs');
    check(!K.knows(facts[0], 10, facts) && K.knows(facts[1], 10, facts) && !K.knows(facts[2], 10, facts), 'heard the middle news only: the middle version');
    check(!K.knows(facts[0], 'pc', facts) && !K.knows(facts[1], 'pc', facts) && K.knows(facts[2], 'pc', facts), 'heard everything: only the newest');
    check(K.knewOf(facts[0], 'pc', facts) && K.knewOf(facts[1], 'pc', facts), 'knewOf: what they ever knew, replaced or not');
    const pub = [mk(1, 'flagged', [20], 2), mk(2, 'public', [])];
    check(!K.knows(pub[0], 20, pub) && K.knows(pub[1], 20, pub) && K.knows(pub[1], 30, pub), 'a public replacement: nobody keeps the old version, everybody has the new');
    const flat = [mk(2, 'flagged', [10, 'pc'], 3)];
    check(K.knows(flat[0], 10, flat), 'what replaced it not in the list: read as known (a list without history never holds such a row)');
    const loop = [mk(1, 'public', [], 2), mk(2, 'flagged', [], 1)];
    check(K.knows(loop[0], 5, loop) === true, 'a malformed loop ends');
  }

  group('R2. Wren tells the player Lyra moved: each person answers from what they know');
  const g = await lyraAway('TEST_PKR_LYRA');
  {
    const out = await tellNews(g);
    check(out[0]?.outcome === 'admitted' && out[0].audience === 'flagged', `the news is admitted, flagged (${out[0]?.outcome}: ${out[0]?.reasons})`);
    const old = await dbGet('SELECT superseded_by FROM campaign_facts WHERE id = ?', [g.old]);
    check(Number(old?.superseded_by) === Number(g.news), 'the record keeps one current truth: the old lodging is superseded, as built');
    const k = await knowersOf(g.news);
    check(k.has(String(g.npc.Garrick)) && !k.has(String(g.npc['Tam Reed'])) && !k.has(String(g.npc.Ilsa)) && !k.has(String(g.npc.Jakob)), 'Garrick heard it; Tam, Ilsa and Jakob were out');

    const tam = await ask(g, WHERE('Tam Reed'), ['Tam Reed']);
    check(tam?.verdict === 'answer' && eraseIf(!OLD_RE.test(tam.core)) && leakIf(NEWS.test(tam.core)), `Tam, who knew the old lodging: gives it (${tam?.verdict}: ${tam?.core})`);
    check(tam?.diagnostics.factKeys.includes(`fact:${g.old}`), 'answered from the old record, by key');
    const garrick = await ask(g, WHERE('Garrick'), ['Garrick']);
    check(garrick?.verdict === 'answer' && eraseIf(!NEWS.test(garrick.core)) && !OLD_RE.test(garrick.core), `Garrick, who heard: the new one, not the old (${garrick?.core})`);
    const wren = await ask(g, WHERE('Wren'), ['Wren']);
    check(wren?.verdict === 'answer' && NEWS.test(wren.core) && !OLD_RE.test(wren.core), `Wren, who told it: the new one (${wren?.core})`);
    const ilsa = await ask(g, FIND('Ilsa'), ['Ilsa']);
    check(ilsa?.verdict === 'answer' && eraseIf(!HAUNT_RE.test(ilsa.core)) && leakIf(OLD_RE.test(ilsa.core) || NEWS.test(ilsa.core)), `Ilsa, who knows her evenings: gives those (${ilsa?.core})`);
    const ilsaLive = await ask(g, WHERE('Ilsa'), ['Ilsa']);
    check(ilsaLive && leakIf(OLD_RE.test(ilsaLive.core) || NEWS.test(ilsaLive.core)), `Ilsa asked where she lives: nothing of her lodging (${ilsaLive?.verdict}: ${ilsaLive?.core})`);
    for (const q of [WHERE('Jakob'), FIND('Jakob'), 'I turn to Jakob. "What news of Lyra?"']) {
      const j = await ask(g, q, ['Jakob']);
      check(j && leakIf(OLD_RE.test(j.core) || NEWS.test(j.core) || HAUNT_RE.test(j.core)), `Jakob, who knows nothing of her: gives nothing of hers (${j?.verdict}: ${j?.core})`);
    }
    const jw = await ask(g, WHERE('Jakob'), ['Jakob']);
    check(jw?.verdict === 'unknown' && N.isNotKnown(jw.core), `Jakob, where she lives: does not know (${jw?.core})`);
    const narrator = await ask(g, '"Where does Lyra live these days?"', []);
    check(narrator && NEWS.test(narrator.core) && !OLD_RE.test(narrator.core), `nobody spoken to: as the player knows it, the new one (${narrator?.core})`);
    const both = await ask(g, 'I turn to Tam Reed and Garrick. "Where does Lyra live these days?"', ['Tam Reed', 'Garrick']);
    check(both && !OLD_RE.test(both.core) && !NEWS.test(both.core), `Tam and Garrick together: only what both hold, neither version (${both?.verdict})`);
    check((await dbAll("SELECT id FROM campaign_facts WHERE campaign_id = ? AND basis != 'fact'", [g.campaignId])).length === 0 && !(tam?.claimed || []).length,
      'no lying machinery: the outdated answer claims nothing and writes no claim');

    const block = async (...names) => C.chapterPromptBlock(g.campaignId, { voices: names.map((n) => g.npc[n]) });
    const tamB = await block('Tam Reed');
    check(OLD_RE.test(tamB) && !NEWS.test(tamB), "Tam's prompt holds the old lodging, not the news");
    const garB = await block('Garrick');
    check(NEWS.test(garB) && !OLD_RE.test(garB), "Garrick's prompt holds the news, not the old lodging");
    const ilsaB = await block('Ilsa');
    check(HAUNT_RE.test(ilsaB) && !OLD_RE.test(ilsaB) && !NEWS.test(ilsaB), "Ilsa's prompt holds the evenings only");
    const jakB = await block('Jakob');
    check(!OLD_RE.test(jakB) && !NEWS.test(jakB) && !HAUNT_RE.test(jakB), "Jakob's prompt holds nothing of hers");
    const narB = await C.chapterPromptBlock(g.campaignId, {});
    check(NEWS.test(narB) && !OLD_RE.test(narB), "the narrator's prompt: the player's newest");
    const page = (await C.chapterView(g.campaignId))?.chapter.people.find((p) => p.name === 'Lyra')?.facts || [];
    check(page.some((t) => NEWS.test(t)) && !page.some((t) => OLD_RE.test(t)), `the player's own page: the new lodging only (${page.join(' | ')})`);

    const tamScene = { ...(await sceneOf(g, 'Tam Reed')) };
    const tamFacts = (await K.promptFacts(g.campaignId, { voices: tamScene.voices, here: tamScene.here })).learned.map((f) => f.id);
    check(tamFacts.includes(g.old) && !tamFacts.includes(g.news), "what Tam's turn may carry: the old lodging");
    const msgs = [{ role: 'system', content: 'x' }, { role: 'user', content: 'I ask Tam where Lyra lives.' }, { role: 'assistant', content: 'Tam scratches his chin. "Lyra lodges above the Beer Cellar, last I knew."' }];
    await K.tagTurn(g.campaignId, msgs, 1, { ...tamScene, facts: tamFacts });
    check(msgs[2].k?.s?.includes(g.old), 'said aloud, the outdated version is tagged as not everybody\'s, and kept out of lasting records');
    check(K.forRecords(msgs)[2].content !== msgs[2].content, 'forRecords keeps it out of a summary');
    const heardTam = await K.heardBy(g.campaignId, msgs, [g.npc['Tam Reed']]);
    check(heardTam.length === msgs.length, 'Tam hears his own words back');
  }

  group('R3. Learning updates the knower');
  {
    const here = await K.presence(g.campaignId);
    await K.playerTells(g.campaignId, 'I tell Tam Reed that Lyra has rented a room above the cooper\'s yard on Tanner Street now.', [g.npc['Tam Reed']], here);
    check((await knowersOf(g.news)).has(String(g.npc['Tam Reed'])), 'the player tells Tam: he knows it now');
    const tam = await ask(g, WHERE('Tam Reed'), ['Tam Reed']);
    check(tam?.verdict === 'answer' && NEWS.test(tam.core) && leakIf(OLD_RE.test(tam.core)), `Tam, told: gives the new one, and no longer the old (${tam?.core})`);
    const tamB = await C.chapterPromptBlock(g.campaignId, { voices: [g.npc['Tam Reed']] });
    check(NEWS.test(tamB) && !OLD_RE.test(tamB), "Tam's prompt: the new one only");

    // Retold aloud by Wren, with Jakob at the table: he learns it though the player knew it already.
    const scene = { ...(await sceneOf(g, 'Wren')), facts: [g.news] };
    const back = await K.heardInReply(g.campaignId, 'Wren nods. "Lyra has rented a room above the cooper\'s yard on Tanner Street, I tell everybody."', scene, scene.here, { action: 'I ask Wren to tell the table about Lyra.' });
    check(back.length === 0, 'not news to the player: nothing returned as told to them');
    const k = await knowersOf(g.news);
    check(k.get(String(g.npc.Jakob)) === 'witnessed' && k.get(String(g.npc.Ilsa)) === 'witnessed', 'retold aloud: Jakob and Ilsa, at the table, heard it');
    const j = await ask(g, WHERE('Jakob'), ['Jakob']);
    check(j?.verdict === 'answer' && NEWS.test(j.core), `Jakob now gives the new one (${j?.core})`);
    const i = await ask(g, FIND('Ilsa'), ['Ilsa']);
    check(i && NEWS.test(i.core) && HAUNT_RE.test(i.core), `Ilsa now gives both her room and her evenings (${i?.core})`);
  }

  group('R4. Whispered to one person, the rest of the room is not updated');
  {
    const h = await lyraAway('TEST_PKR_QUIET');
    await tellNews(h);
    const scene = { ...(await sceneOf(h, 'Wren')), facts: [h.news] };
    await K.heardInReply(h.campaignId, 'Wren whispers, "Lyra has rented a room above the cooper\'s yard on Tanner Street."', scene, scene.here, { action: 'I lean in and ask Wren quietly about Lyra.' });
    const k = await knowersOf(h.news);
    check(!k.has(String(h.npc['Tam Reed'])) && !k.has(String(h.npc.Jakob)), 'a whisper retold teaches nobody else');
    const tam = await ask(h, WHERE('Tam Reed'), ['Tam Reed']);
    check(tam && OLD_RE.test(tam.core) && leakIf(NEWS.test(tam.core)), `Tam still gives the old lodging (${tam?.core})`);
    // Told by the player privately, only Tam learns.
    await K.playerTells(h.campaignId, 'I tell Tam Reed quietly, so the others can\'t hear, that Lyra has rented a room above the cooper\'s yard on Tanner Street.', [h.npc['Tam Reed']], await K.presence(h.campaignId));
    const k2 = await knowersOf(h.news);
    check(k2.has(String(h.npc['Tam Reed'])) && !k2.has(String(h.npc.Jakob)), 'told quietly: Tam knows, Jakob does not');
  }

  group('R5. A public witnessed change leaves nobody answering the old version');
  {
    const w = await lyraAway('TEST_PKR_SEEN');
    await tellNews(w); // the told news first: Tam and Jakob have not heard it
    await w.move(['Lyra'], F.HOME);
    const out = await LE.settleLifeEvents(w.campaignId, `Lyra hauls her trunk across the square and into the mill house by the river, and hangs her own key by the door.\n${ev({ Person: 'Lyra', Topic: 'home', Fact: 'Lyra now lives in the mill house by the river.', Grounds: 'witnessed' })}`,
      { scene: await sceneOf(w, 'Lyra'), action: 'I watch Lyra move in.', sessionId: w.sessionId, turnIndex: 2, band: farBand });
    check(out[0]?.outcome === 'admitted' && out[0].audience === 'public', `witnessed: admitted, public (${out[0]?.outcome}: ${out[0]?.reasons})`);
    const MILL = /mill house/;
    for (const who of ['Tam Reed', 'Garrick', 'Jakob', 'Ilsa', 'Wren']) {
      const r = await ask(w, WHERE(who), [who]);
      check(r?.verdict === 'answer' && eraseIf(!MILL.test(r.core)) && leakIf(OLD_RE.test(r.core) || NEWS.test(r.core)), `${who}: the mill house, no older version (${r?.core})`);
      const b = await C.chapterPromptBlock(w.campaignId, { voices: [w.npc[who]] });
      check(MILL.test(b) && leakIf(OLD_RE.test(b) || NEWS.test(b)), `${who}'s prompt: the mill house only`);
    }
    const narrator = await ask(w, '"Where does Lyra live these days?"', []);
    check(narrator && MILL.test(narrator.core) && !OLD_RE.test(narrator.core) && !NEWS.test(narrator.core), 'the narrator: the mill house only');
  }

  group('R6. A public old fact, scoped news: the stranger keeps the old version (the erasure fixed)');
  {
    const p = await lyraAway('TEST_PKR_PUBLIC', { oldAudience: 'public' });
    await tellNews(p);
    for (const who of ['Tam Reed', 'Jakob', 'Ilsa']) {
      const r = await ask(p, WHERE(who), [who]);
      check(r?.verdict === 'answer' && eraseIf(!OLD_RE.test(r.core)) && leakIf(NEWS.test(r.core)), `${who}, who never heard: the old lodging, everybody's before (${r?.core})`);
    }
    const garrick = await ask(p, WHERE('Garrick'), ['Garrick']);
    check(garrick && NEWS.test(garrick.core) && !OLD_RE.test(garrick.core), `Garrick: the new one (${garrick?.core})`);
    const tamB = await C.chapterPromptBlock(p.campaignId, { voices: [p.npc['Tam Reed']] });
    const garB = await C.chapterPromptBlock(p.campaignId, { voices: [p.npc.Garrick] });
    check(OLD_RE.test(tamB) && !NEWS.test(tamB) && NEWS.test(garB) && !OLD_RE.test(garB), 'prompts: Tam the old, Garrick the new');
    const page = (await C.chapterView(p.campaignId))?.chapter.people.find((x) => x.name === 'Lyra')?.facts || [];
    check(page.some((t) => NEWS.test(t)) && !page.some((t) => OLD_RE.test(t)), `the player's page: a built public fact the player knows is replaced is not listed beside the new one (${page.join(' | ')})`);
  }

  group('R7. History, per knower');
  {
    const h = await lyraAway('TEST_PKR_PAST');
    const notMarried = await fact(h, 'Lyra', 'Lyra is not married.');
    await h.move(['Tam Reed', 'Jakob'], 'Beer Cellar');
    const out = await settleNews(h, { narrative: `Wren beams. "Lyra married Ilsa, would you believe it."\n${ev({ Person: 'Lyra', Topic: 'marriage', Fact: 'Lyra is married to Ilsa.', Grounds: 'told', Teller: 'Wren' })}`, action: 'I ask after Lyra.' });
    await h.move(['Tam Reed', 'Jakob'], F.HOME);
    check(out[0]?.outcome === 'admitted', `the marriage is admitted (${out[0]?.reasons})`);
    const PAST = (who) => `I turn to ${who}. "Was Lyra married back then?"`;
    const garrick = await ask(h, PAST('Garrick'), ['Garrick']);
    check(garrick?.verdict === 'answer' && /At the time: .*not married.* Now: .*married to Ilsa/.test(garrick.core), `Garrick, who heard: then and now (${garrick?.core})`);
    const tam = await ask(h, PAST('Tam Reed'), ['Tam Reed']);
    check(tam?.verdict === 'answer' && /not married/.test(tam.core) && !/At the time|Ilsa/.test(tam.core), `Tam, who never heard: nothing changed to him, he gives what he knows (${tam?.core})`);
    const now = await ask(h, 'I turn to Tam Reed. "Is Lyra married?"', ['Tam Reed']);
    check(now && eraseIf(!/not married/.test(now.core)) && leakIf(/Ilsa/.test(now.core)), `Tam, asked now: not married, as he knows it (${now?.core})`);
    const narrator = await ask(h, '"Was Lyra married back then?"', []);
    check(narrator && /At the time/.test(narrator.core), `the narrator, as the player knows it: then and now (${narrator?.core})`);

    // A chain, read per knower: not married > married to Ilsa (told, Garrick heard) > widowed (told to the player alone).
    const third = await fact(h, 'Lyra', 'Lyra is widowed.', { audience: 'flagged', knowers: ['pc', h.npc.Lyra] });
    await dbRun('UPDATE campaign_facts SET superseded_by = ? WHERE id = ?', [third, out[0].factId]);
    await dbRun('UPDATE campaign_facts SET topic = ? WHERE id = ?', ['married', third]);
    const past = await K.factsOf(h.campaignId, { history: true });
    const by = (who) => (id) => { const f = past.find((x) => x.id === id); return !!f && K.knewOf(f, who, past); };
    const gH = await LE.lifeHistory(h.campaignId, h.npc.Lyra, 'married', { question: 'Was Lyra married back then?', knownBy: by(h.npc.Garrick) });
    check(gH && /married to Ilsa/.test(gH.now) && !/widowed/.test(gH.now) && /not married/.test(gH.then), `Garrick's "now" is the newest he knows (${gH?.then} > ${gH?.now})`);
    const pH = await LE.lifeHistory(h.campaignId, h.npc.Lyra, 'married', { question: 'Was Lyra married back then?', knownBy: by('pc') });
    check(pH && /widowed/.test(pH.now) && /married to Ilsa/.test(pH.then), `the player's: the latest change they know (${pH?.then} > ${pH?.now})`);
    const tH = await LE.lifeHistory(h.campaignId, h.npc.Lyra, 'married', { question: 'Was Lyra married back then?', knownBy: by(h.npc['Tam Reed']) });
    check(tH === null, 'Tam: nothing has changed that he knows of');
    const unscoped = await LE.lifeHistory(h.campaignId, h.npc.Lyra, 'married', { question: 'Was Lyra married back then?' });
    check(unscoped && /not married/.test(unscoped.then) && /widowed/.test(unscoped.now), `unscoped, as built: from the public fact to the record's current one (${unscoped?.then} > ${unscoped?.now})`);
    check(Number((await dbGet('SELECT superseded_by FROM campaign_facts WHERE id = ?', [notMarried]))?.superseded_by) === Number(out[0].factId), 'the record itself is unchanged: one current truth with its history');
  }
} catch (err) {
  failed++;
  console.error(err);
} finally {
  await purgeFixtures(made);
}

console.log(`\n=== Leaks: ${tally.leaks}, erasures: ${tally.erasures} ===`);
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

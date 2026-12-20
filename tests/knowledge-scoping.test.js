/**
 * Knowledge scoping (docs/pm/knowledge-scoping/BRIEF.md, Zach's ruling of 2026-12-20 on
 * the open-turn-news report's findings A and B).
 *
 *   - Told news is known to the person it is about, the teller and whoever heard it
 *     (the player as 'pc'), not to the world. Said privately, only to the player and the
 *     teller. A change seen in play stays public.
 *   - Asked about somebody, a person answers from what they know, news they told or heard
 *     included; "how is X doing?" asked of one who knows news of X answers from it, and of
 *     a close recorded link is left open (their guess stays their word).
 *   - The engine's "do not know" lines vary, never the same line twice running.
 *
 * The model is stubbed; what Kimi does is tests/live/knowledge-scoping-live.mjs. Every
 * person here is a fixture in the runner's throwaway database.
 *
 * Run: npm test knowledge-scoping
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test knowledge-scoping`, never against a real database.');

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
const { plainReply } = await import('../server/services/campaignBuilder/replyGuard.js');

await purgeLeftovers('TEST_KS');
const made = [];
const F = recallFixtures(made);

const farBand = async (text, topics) => topics.map(() => 'unrelated');
/** A meaning read that calls the question one about how somebody feels (the live read of "How is Lyra doing?"). */
const feeling = async () => ({ point: 'feeling', subject: 'named', thing: false });
const noRead = async () => null;
const sceneOf = async (f, ...names) => ({ here: await K.presence(f.campaignId), voices: names.map((n) => f.npc[n]), facts: [], sessionId: f.sessionId });
const ask = async (f, action, names, classify = noRead) => P.protectedTurn(f.campaignId, await sceneOf(f, ...names), action, { classify, band: farBand });
const ev = (fields) => `[LIFE_EVENT: ${Object.entries(fields).map(([k, v]) => `${k}="${v}"`).join(' ')}]`;
const fact = async (f, name, text, { audience = 'public', knowers = [], kind = 'fact' } = {}) => K.seedFact((s) => dbRun(s.sql, s.args), {
  campaignId: f.campaignId, chapterId: (await C.currentChapter(f.campaignId)).id, on: 'person', id: f.npc[name], name, audience, text, knowers, kind,
});
const knowersOf = async (id) => new Map((await dbAll('SELECT knower, source FROM fact_knowers WHERE fact_id = ?', [id])).map((k) => [String(k.knower), k.source]));
const ROOM = 'Lyra has taken a small room of her own.';
const NEWS = /small room of her own/;
const told = (action = 'I buy Wren a drink and let her catch me up.') => ({
  narrative: `Wren smiles over her cup. "Lyra took a small room of her own, near the north road. Suits her."\n${ev({ Person: 'Lyra', Topic: 'home', Fact: ROOM, Grounds: 'told', Teller: 'Wren' })}`,
  action,
});

/** Lyra, Wren's oldest friend, travelled with the party, left, and has been away a year. Garrick travels with the party. */
async function lyraAway(prefix) {
  const g = await F.life(prefix);
  await L.syncLedger(g.campaignId);
  await fact(g, 'Lyra', 'Lyra keeps a book shop in Neverwinter.');
  await fact(g, 'Lyra', 'Lyra lodges above the Beer Cellar.');
  await fact(g, 'Wren', "Wren is Lyra's oldest friend and buys books from her.");
  await g.join('Lyra');
  await g.pass(3);
  await g.leave('Lyra');
  await g.move(['Lyra'], 'Beer Cellar');
  await g.join('Garrick');
  await g.pass(365);
  return g;
}
const settleNews = async (g, { narrative, action }) => LE.settleLifeEvents(g.campaignId, narrative, { scene: await sceneOf(g, 'Wren'), action, sessionId: g.sessionId, turnIndex: 1, band: farBand });

try {
  group('K1. Told news is known to the teller and whoever heard it, not to the world');
  const g = await lyraAway('TEST_KS_LYRA');
  {
    await g.move(['Tam Reed'], 'Beer Cellar'); // the stranger is not in the room when it is told
    const out = await settleNews(g, told());
    check(out[0]?.outcome === 'admitted' && out[0].audience === 'flagged', `admitted, flagged (${out[0]?.outcome}: ${out[0]?.reasons}; ${out[0]?.audience})`);
    const row = await dbGet("SELECT * FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event'", [g.campaignId]);
    check(row?.audience === 'flagged' && row.text === ROOM, `written flagged, not public (${row?.audience})`);
    const k = await knowersOf(row.id);
    check(k.get('pc') === 'told' && k.get(String(g.npc.Wren)) === 'told', `the player and Wren know it by the telling (${JSON.stringify([...k])})`);
    check(k.get(String(g.npc.Lyra)) === 'seeded', 'Lyra knows her own life');
    check(k.get(String(g.npc.Garrick)) === 'witnessed' && k.get(String(g.npc.Jakob)) === 'witnessed', 'Garrick (with the party) and Jakob (in the room) heard it');
    check(!k.has(String(g.npc['Tam Reed'])), 'Tam Reed, not there, does not know it');
    const prov = JSON.parse(row.provenance_json);
    check(prov.grounds === 'told' && prov.teller === g.npc.Wren && Array.isArray(prov.present), 'provenance as before: told, teller, who was present');
    const old = await dbGet("SELECT superseded_by FROM campaign_facts WHERE campaign_id = ? AND text = 'Lyra lodges above the Beer Cellar.'", [g.campaignId]);
    check(Number(old?.superseded_by) === Number(row.id), 'the old lodging is superseded, as before');
    await g.move(['Tam Reed'], F.HOME);
  }

  group('K2. Asked later: a stranger does not recite it; who heard it does; Wren answers "how is she" from it');
  {
    for (const q of ['Where does Lyra live these days?', 'Does Lyra have a room of her own?', 'What news of Lyra?', 'Tell me about Lyra.']) {
      const tam = await ask(g, `I turn to Tam Reed. "${q}"`, ['Tam Reed']);
      check(tam && !NEWS.test(tam.core), `stranger, "${q}": not recited (${tam?.verdict}: ${tam?.core})`);
    }
    const heard = await ask(g, 'I turn to Garrick. "Where does Lyra live these days?"', ['Garrick']);
    check(heard?.verdict === 'answer' && NEWS.test(heard.core), `Garrick, who heard it: recites it (${heard?.core})`);
    const wrenWhere = await ask(g, 'I turn to Wren. "Where does Lyra live these days?"', ['Wren']);
    check(wrenWhere?.verdict === 'answer' && NEWS.test(wrenWhere.core), `Wren, who told it (${wrenWhere?.core})`);
    const how = await ask(g, 'I turn to Wren. "How is Lyra doing?"', ['Wren'], feeling);
    check(how?.verdict === 'answer' && NEWS.test(how.core) && !N.isNotKnown(how.core), `Wren asked "How is Lyra doing?": answers from what she told (${how?.verdict}: ${how?.core})`);
    check(how?.core.indexOf('small room') < (how?.core.indexOf('book shop') ?? -1) || !/book shop/.test(how?.core || ''), 'the news comes first');
    check(how?.diagnostics.topics.includes(`positioned:${g.npc.Lyra}:record`) && !how.diagnostics.topics.some((t) => t.startsWith('unwitnessed')), 'diagnostics: positioned by the record, not unwitnessed');
    const tamHow = await ask(g, 'I turn to Tam Reed. "How is Lyra doing?"', ['Tam Reed'], feeling);
    check(tamHow?.verdict === 'unknown' && N.isNotKnown(tamHow.core) && !NEWS.test(tamHow.core), `Tam asked how she is: does not know (${tamHow?.core})`);
    const narrator = await ask(g, '"Where does Lyra live these days?"', []);
    check(narrator && NEWS.test(narrator.core), `nobody spoken to: the player knows it, so the narrator may say it (${narrator?.verdict}: ${narrator?.core})`);

    const tamBlock = await C.chapterPromptBlock(g.campaignId, { voices: [g.npc['Tam Reed']] });
    const wrenBlock = await C.chapterPromptBlock(g.campaignId, { voices: [g.npc.Wren] });
    check(!NEWS.test(tamBlock), "the stranger's prompt does not hold it");
    check(NEWS.test(wrenBlock) && /WHAT WREN ALSO KNOW/.test(wrenBlock), "Wren's prompt holds it, as what she knows");
    const state = await C.chapterView(g.campaignId);
    check(!!state?.chapter && state.chapter.people.find((p) => p.name === 'Lyra')?.facts.some((t) => NEWS.test(t)), "the player's own page shows it");
  }

  group('K3. Told to the player alone, it stays with the player and the teller');
  {
    const h = await lyraAway('TEST_KS_QUIET');
    const out = await settleNews(h, told('I lean in and ask Wren quietly, so the others can\'t hear, how Lyra is.'));
    check(out[0]?.outcome === 'admitted', `admitted (${out[0]?.reasons})`);
    const row = await dbGet("SELECT id FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event'", [h.campaignId]);
    const k = await knowersOf(row.id);
    check(k.has('pc') && k.has(String(h.npc.Wren)) && k.has(String(h.npc.Lyra)) && k.size === 3, `only the player, Wren and Lyra (${JSON.stringify([...k])})`);
    for (const who of ['Garrick', 'Jakob', 'Tam Reed']) {
      const r = await ask(h, `I turn to ${who}. "Where does Lyra live these days?"`, [who]);
      check(r && !NEWS.test(r.core), `${who}, there but not told: not recited (${r?.verdict}: ${r?.core})`);
    }
    // The same for a fact somebody tells the player in a whisper (heardInReply, fix-as-you-find).
    const secretish = await fact(h, 'Wren', 'Wren owes the brewer for a broken cask.', { audience: 'flagged', knowers: [h.npc.Wren] });
    const scene = { ...(await sceneOf(h, 'Wren')), facts: [secretish] };
    await K.heardInReply(h.campaignId, 'Wren whispers, "I owe the brewer for a broken cask, you know."', scene, scene.here, { action: 'I ask Wren quietly what troubles her.' });
    const k2 = await knowersOf(secretish);
    check(k2.has('pc') && !k2.has(String(h.npc.Garrick)) && !k2.has(String(h.npc.Jakob)), `whispered to the player: the player learns it, nobody else in the room (${JSON.stringify([...k2])})`);
    const loud = await fact(h, 'Wren', 'Wren once sailed with the Kraken Fleet.', { audience: 'flagged', knowers: [h.npc.Wren] });
    const scene2 = { ...(await sceneOf(h, 'Wren')), facts: [loud] };
    await K.heardInReply(h.campaignId, 'Wren laughs. "I once sailed with the Kraken Fleet, you know."', scene2, scene2.here, { action: 'I ask Wren about her past.' });
    const k3 = await knowersOf(loud);
    check(k3.has('pc') && k3.has(String(h.npc.Garrick)), 'said aloud: everybody there heard it, as before');
  }

  group('K4. A close recorded link, with no news: the turn is open (her guess is her word); a stranger does not know');
  {
    const h = await lyraAway('TEST_KS_LINK');
    const wren = await ask(h, 'I turn to Wren. "How is Lyra doing?"', ['Wren'], feeling);
    check(wren === null, `Wren, Lyra's oldest friend: open, hers to speak (${wren?.verdict}: ${wren?.core})`);
    const tam = await ask(h, 'I turn to Tam Reed. "How is Lyra doing?"', ['Tam Reed'], feeling);
    check(tam?.verdict === 'unknown' && N.isNotKnown(tam.core), `Tam: does not know (${tam?.core})`);
    const garrick = await ask(h, 'I turn to Garrick. "How is Lyra doing?"', ['Garrick'], feeling);
    check(garrick === null || garrick.verdict === 'unknown', `Garrick, who travelled with her: as before (${garrick?.verdict ?? 'open'})`);
  }

  group('K5. A change seen in play stays public, as built');
  {
    const w = await F.life('TEST_KS_WED');
    await L.syncLedger(w.campaignId);
    await fact(w, 'Jakob', 'Jakob is not married.');
    const out = await LE.settleLifeEvents(w.campaignId, `Before the priest, Jakob and Ilsa are wed, and the taproom cheers.\n${ev({ Person: 'Jakob', Topic: 'marriage', Fact: 'Jakob is married to Ilsa.', Grounds: 'witnessed' })}`,
      { scene: await sceneOf(w, 'Jakob'), action: 'I watch.', sessionId: w.sessionId, turnIndex: 1, band: farBand });
    check(out[0]?.outcome === 'admitted' && out[0].audience === 'public', `witnessed: public (${out[0]?.audience})`);
    const rowsW = await dbAll("SELECT audience FROM campaign_facts WHERE campaign_id = ? AND origin = 'life_event'", [w.campaignId]);
    check(rowsW.length === 2 && rowsW.every((r) => r.audience === 'public'), 'both halves public');
  }

  group('K6. Told marriage: both halves flagged; each spouse knows both; history asked of a stranger stays silent');
  {
    const h = await lyraAway('TEST_KS_MARRY');
    await fact(h, 'Lyra', 'Lyra is not married.');
    const out = await settleNews(h, { narrative: `Wren beams. "Lyra married Ilsa, would you believe it."\n${ev({ Person: 'Lyra', Topic: 'marriage', Fact: 'Lyra is married to Ilsa.', Grounds: 'told', Teller: 'Wren' })}`, action: 'I ask after Lyra.' });
    check(out[0]?.outcome === 'admitted', `admitted (${out[0]?.reasons})`);
    if (out[0]?.outcome === 'admitted') {
      const a = await knowersOf(out[0].factId);
      const b = await knowersOf(out[0].counterpart.id);
      check(a.has(String(h.npc.Ilsa)) && b.has(String(h.npc.Lyra)) && b.has('pc') && b.has(String(h.npc.Wren)), 'each half known to both spouses, the player and Wren');
      await h.move(['Tam Reed'], 'Beer Cellar');
    }
    const past = await LE.lifeHistory(h.campaignId, h.npc.Lyra, 'married', { question: 'Was Lyra married when we met?' });
    check(past && /not married/.test(past.then), `history, unscoped: still there for whoever knows (${past?.then} > ${past?.now})`);
    const scoped = await LE.lifeHistory(h.campaignId, h.npc.Lyra, 'married', { question: 'Was Lyra married when we met?', knownBy: (id) => id !== out[0]?.factId });
    check(scoped === null, 'history for somebody who does not know the change: nothing');
  }

  group('K7. "Do not know" varies: in voice, never the same twice running, the meaning the same');
  {
    N.resetNotKnown();
    const lines = Array.from({ length: 12 }, () => N.notKnown('Tam Reed', 'k7'));
    check(lines.every((l, i) => i === 0 || l !== lines[i - 1]), 'never the same line back to back');
    check(new Set(lines).size === N.SPOKEN.length && N.SPOKEN.length >= 4, `every variant used (${new Set(lines).size})`);
    const all = [...N.SPOKEN, ...N.NARRATED, ...N.GUARDED].join(' ');
    check(!/\b(?:record|engine|rule|rules|data|game|system|database|model|AI)\b/i.test(all), 'no computing or rules language');
    check(N.SPOKEN.every((l) => /know|tell you/i.test(l)) && N.NARRATED.every((l) => /know|seen or heard/i.test(l)) && N.GUARDED.every((l) => /know/i.test(l)), 'every line still says they do not know');
    check(lines.every(N.isNotKnown) && N.isNotKnown('Nothing you know settles that.') && !N.isNotKnown('Wren answers: "Lyra keeps a shop."'), 'isNotKnown reads any variant, and nothing else');
    const narr = [N.notKnown('', 'k7n'), N.notKnown('', 'k7n'), N.notKnown('', 'k7n')];
    check(new Set(narr).size === 3, `narrated lines vary too (${narr.join(' | ')})`);
    const g1 = plainReply({ names: 'Wren', masks: [], speaking: true, key: 'k7g' });
    const g2 = plainReply({ names: 'Wren', masks: [], speaking: true, key: 'k7g' });
    check(g1 !== g2 && N.isNotKnown(g1) && N.isNotKnown(g2), `the reply guard's line varies (${g1} | ${g2})`);
    const h = await F.life('TEST_KS_VARY');
    const r1 = await ask(h, 'I turn to Tam Reed. "Where does Garrick live?"', ['Tam Reed']);
    const r2 = await ask(h, 'I turn to Tam Reed. "Where does Garrick live?"', ['Tam Reed']);
    check(r1?.verdict === 'unknown' && r2?.verdict === 'unknown' && r1.core !== r2.core && N.isNotKnown(r1.core) && N.isNotKnown(r2.core), `protected turns: the same question twice, two lines (${r1?.core} | ${r2?.core})`);
  }

  group('K8. Older campaigns: news already written public stays public');
  {
    const h = await lyraAway('TEST_KS_OLD');
    const chapterId = (await C.currentChapter(h.campaignId)).id;
    await dbRun(`INSERT INTO campaign_facts (campaign_id, chapter_id, subject_kind, subject_id, subject_name, kind, audience, text, basis, origin, topic, provenance_json)
      VALUES (?, ?, 'person', ?, 'Lyra', 'fact', 'public', ?, 'fact', 'life_event', 'abode', ?)`, [h.campaignId, chapterId, h.npc.Lyra, ROOM, JSON.stringify({ case: 'life_event', grounds: 'told', day: 1 })]);
    const tam = await ask(h, 'I turn to Tam Reed. "Where does Lyra live these days?"', ['Tam Reed']);
    check(tam && NEWS.test(tam.core), `a row written public before this build is still everybody's (${tam?.core})`);
  }
} catch (err) {
  failed++;
  console.error(err);
} finally {
  await purgeFixtures(made);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

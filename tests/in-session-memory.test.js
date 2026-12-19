/**
 * In-session memory (docs/pm/in-session-memory/BRIEF.md): what a person was told
 * earlier in a session reaches their later turns, past the 40 messages their
 * prompt carries. The real turn route on a row-built campaign, with the model
 * stubbed: what is judged is what reached the prompt. What a real model does
 * with it is tests/live/kimi-stress-live.mjs (long).
 *
 * The people are invented. Nothing here is product or seed data.
 *
 * Run: npm test in-session-memory
 */
/* global structuredClone */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test in-session-memory`, never against a real database.');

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
const { buildCampaign, templateFill } = await import('../server/services/campaignBuildService.js');
const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js');
const { estimateTokens } = await import('../server/utils/contextManager.js');

const HOME = "Wizard's Tower Brewing Co.";
const CAST = ['Odile Marchbank', 'Fenwick Shale', 'Hal Brannock', 'Wren Ashdown'];
const OPEN = '--- HEARD EARLIER';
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
  f.move = async (name, place) => {
    await dbRun('UPDATE chapter_people SET place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = ?) WHERE campaign_id = ? AND name = ?', [f.campaignId, place, f.campaignId, name]);
  };
  f.away = (await dbGet('SELECT name FROM chapter_places WHERE campaign_id = ? AND name != ? LIMIT 1', [f.campaignId, HOME])).name;
  return f;
}

const llm = installLlmStub({ strict: false, fallback: 'The room goes on around you.' });

/** One turn. Returns everything the model was given for it. */
async function turn(f, action) {
  const from = llm.calls.length;
  const res = await server.post(`/api/dm-session/${f.sessionId}/message`, { action });
  if (res.status !== 200) throw new Error(`turn failed: ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  const call = llm.calls.slice(from).find((c) => c.lastUserMessage.startsWith(action));
  if (!call) throw new Error(`no model call for: ${action}`);
  const all = [call.system, ...call.messages.map((m) => m.content)].join('\n');
  const last = call.lastUserMessage;
  const at = last.indexOf(OPEN);
  return {
    all, last,
    carried: at < 0 ? '' : last.slice(at, last.indexOf('--- END HEARD EARLIER ---', at)),
    tokens: call.system.length / 4 + call.messages.reduce((a, m) => a + estimateTokens(m.content), 0),
    history: call.messages.length,
  };
}

const IDLE = [
  'I look around the room and listen to the talk.',
  'I ask Odile Marchbank how long she has run the place.',
  'I order a mug of the house ale and pay for it.',
  'I step outside and take a look at the street.',
  'I come back in and sit by the fire.',
  'I ask Wren Ashdown if she has heard any news from the road.',
  'I check my gear and count my coins.',
  'I ask Hal Brannock what he does for work.',
];
/** Turns that fill the window. Every third one also tells something new, to press the cap. */
const filler = (i) => (i % 3 === 0 ? `I tell Odile Marchbank that I have ${i + 3} copper buttons sewn into my coat.` : IDLE[i % IDLE.length]);

try {
  await purgeLeftovers('TEST_ISM');
  server = await startTurnServer();

  group('1. The finding: a horse named on turn 1, asked for across 200 turns');
  {
    const f = await campaign('TEST_ISM_LONG');
    await turn(f, 'I tell Odile Marchbank my horse is called Thistlewick, and that my brother Aldous was lost at sea off Velen.');
    let n = 1;
    const sizes = {};
    for (const at of [50, 100, 150, 200]) {
      while (n < at - 1) await turn(f, filler(n++));
      const r = await turn(f, 'I ask Odile: "Remind me what I told you, what is my horse called, and who did I lose at sea?"');
      n++;
      check(/Thistlewick/.test(r.all) && /Aldous/.test(r.all), `turn ${at}: the horse and the brother are in her prompt`);
      sizes[at] = { prompt: Math.round(r.tokens), carried: estimateTokens(r.carried), history: r.history };
    }
    console.log(`  sizes (estimated tokens): ${JSON.stringify(sizes)}`);
    check(Object.values(sizes).every((s) => s.history <= 41), 'the history sent stays at 40 heard messages and the new one');
    check(Object.values(sizes).every((s) => s.carried > 0 && s.carried <= K.MAX_CARRY_TOKENS + 200), 'the carry-over stays inside its cap, heading included');
    check(sizes[200].prompt - sizes[100].prompt < 300, `the prompt does not grow without bound (turn 100 ${sizes[100].prompt}, turn 200 ${sizes[200].prompt})`);

    const late = await turn(f, 'I ask Odile: "What did I call her, the old girl I rode in on?"');
    check(/Thistlewick/.test(late.carried), 'a pronoun and an epithet for the horse: what was said is still there to read it by');
    // fact-intake-build: what did not fit is counted in the diagnostics only, never in the prompt.
    check(!/\(\d+ more|did not fit/.test(late.carried), 'what did not fit is not counted in the prompt');
    check(!/how long she has run|sit by the fire|count my coins/.test(late.carried), 'asking and doing are not carried, only telling');
    check(!/The room goes on around you/.test(late.carried), 'nothing the model narrated is carried');
    const stored = JSON.parse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f.sessionId])).messages);
    check(!stored.some((m) => m.role !== 'system' && m.content.includes(OPEN)), 'the carry-over is never stored in the history');
    const log = await dbGet("SELECT metadata FROM ai_call_log WHERE session_id = ? AND call_purpose = 'gameplay_turn' ORDER BY id DESC LIMIT 1", [f.sessionId]);
    const d = JSON.parse(log.metadata).heard_carry;
    check(d && d.carried > 0 && d.omitted > 0 && d.tokens <= K.MAX_CARRY_TOKENS && !/Thistlewick|buttons/.test(JSON.stringify(d)), `diagnostics give counts and no words: ${JSON.stringify(d)}`);
  }

  group('2. Knowledge scoping: only what was in their hearing');
  {
    const f = await campaign('TEST_ISM_SCOPE');
    await f.move('Hal Brannock', f.away);
    await turn(f, 'I tell Odile Marchbank my strongbox is buried under the Saltmarsh mill.');
    await f.move('Hal Brannock', HOME);
    await turn(f, 'I whisper to Odile Marchbank that my true name is Corrin Vale.');
    await turn(f, 'I tell Odile Marchbank that I owe the ferryman at Oxbow seven silver.');
    for (let i = 1; i <= 45; i++) await turn(f, `I tell Hal Brannock and Odile Marchbank that I counted ${i + 10} crows today.`);
    const hal = await turn(f, 'I ask Hal Brannock: "What have I told you about myself?"');
    check(!/Saltmarsh/.test(hal.all), 'told while Hal was away: never theirs');
    check(!/Corrin/.test(hal.all), 'whispered to Odile with Hal in the room: not carried to Hal');
    check(/Oxbow/.test(hal.carried), 'said aloud with Hal in the room: carried to them');
    const odile = await turn(f, 'I ask Odile Marchbank: "What have I told you about myself?"');
    check(/Saltmarsh/.test(odile.carried) && /Corrin/.test(odile.carried), 'and Odile has both');
    const dm = await turn(f, 'I look about the yard.');
    check(dm.carried === '', 'with nobody speaking there is no personal carry-over');
    // The invention fence is unchanged: a question of fact that names somebody on record is the engine's to answer.
    const fenced = await turn(f, 'I ask Odile Marchbank: "What did I tell you about Hal Brannock?"');
    check(fenced.carried === '' && /states the answer to what was asked/.test(fenced.last), 'a protected question is still answered from the record alone');
  }

  group('3. Selection: whole records, promises a person made, and the record first');
  {
    const me = 7;
    const said = (content, extra = {}) => ({ role: 'user', content, k: { p: [me, 8], v: true, f: [], s: [], a: [me], ...extra } });
    const reply = (content, extra = {}) => ({ role: 'assistant', content, k: { p: [me, 8], v: true, f: [], s: [], a: [me], ...extra } });
    const messages = [
      said('I tell her my knee was broken at Phandalin.'),
      reply('She nods. "I will keep the back room for you until Friday," she says. "Fine weather." The fire cracks.'),
      reply('"I will pay you nine gold," says the other one.', { a: [8] }),
      said('[SYSTEM NOTE - DO NOT RESPOND TO THIS]: the rat is dead.'),
      said('I ask what her mother is called.'),
      { role: 'user', content: 'I tell nobody in particular my old name is Petra.' },
    ];
    const r = K.heardEarlier(messages, [me], { names: 'Odile' });
    check(/knee was broken/.test(r.block) && /back room for you until Friday/.test(r.block), 'the player\'s injury and her own promise are carried');
    check(!/Fine weather|fire cracks|nine gold|rat is dead|mother is called|Petra/.test(r.block), 'not narration, not another\'s words, not engine notes, questions or untagged lines');
    check(/the record is right/.test(r.block) && /not proof/.test(r.block), 'it is framed as what was said, under the record');
    check(K.heardEarlier(messages, [me], { sent: messages }).block === '', 'what the prompt already holds is not told twice');
    check(K.heardEarlier(messages, [me, 9]).block === '', 'everybody speaking must have heard it');
    const long = [said(`I have a great many things to say, ${'and more '.repeat(600)}today.`), said('I have a dog called Bramble.')];
    const cut = K.heardEarlier(long, [me]);
    check(!/great many/.test(cut.block) && /Bramble/.test(cut.block) && cut.omitted === 1 && !/more thing|did not fit/.test(cut.block), 'a record too big is left out whole, and counted for the diagnostics only');
    const many = Array.from({ length: 200 }, (_, i) => said(`I have ${i} brass tokens in pouch number ${i}.`));
    many.splice(100, 0, said('My sister is called Ysolde.'));
    check(/Ysolde/.test(K.heardEarlier(many, [me], { action: 'What is my sister called?' }).block), 'what the question names goes in first');
  }
} finally {
  if (server) await server.close();
  restoreLlm();
  await purgeFixtures(made);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

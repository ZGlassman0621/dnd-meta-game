/**
 * Campaign secrets and knowledge (docs/pm/campaign-secrets-knowledge/BRIEF.md): masks
 * and payloads, who knows what, and how a secret comes out. The model is stubbed
 * throughout; the live leak probe is `npm run test:campaign-secrets`. The test
 * characters are invented.
 *
 * Run: npm test campaign-secrets
 */
import { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } from './helpers/llmHarness.js';
import { purgeFixtures } from './helpers/purgeFixtures.js';
import { stubAsk } from './helpers/plannerStub.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} === (${Math.round(performance.now() / 1000)}s)`);

await initDatabase();
const M = await import('../server/services/campaignBuilder/masks.js');
const G = await import('../server/services/campaignBuilder/replyGuard.js');
const K = await import('../server/services/campaignKnowledgeService.js');
const R = await import('../server/services/campaignRevealService.js');
const P = await import('../server/services/campaignPayloadService.js');
const C = await import('../server/services/campaignChapterService.js');
const L = await import('../server/services/campaignLedgerService.js');
const { openThreads, syncThreads } = await import('../server/services/campaignThreadService.js');
const S = await import('../server/services/secretKeyService.js');
const { buildCampaign, templateFill } = await import('../server/services/campaignBuildService.js');
const { fillChapter } = await import('../server/services/campaignFillService.js');
const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js');
const { deleteCampaign } = await import('../server/services/campaignService.js');
const { getPendingRoll, resolveReportedRoll } = await import('../server/services/rollRequestService.js');
const { applyToMessages } = await import('../server/services/rollingSummaryService.js');
const migration = await import('../server/migrations/125_campaign_secrets_knowledge.js');
const { default: db } = await import('../server/database.js');

const made = [];
let server = null;
const era = { year: 1374, region: 'Test Vale' };
const HOME = "Wizard's Tower Brewing Co.";
const CANARIES = ['Vexmoor', 'Zanth', 'Morwenna', 'Quillane', 'ninety-one'];
const GLOW_SECRET = 'Stole the Vexmoor cordial recipe from Ulbrecht Zanth.';
const KENN_SECRET = 'Paid Morwenna Quillane ninety-one crowns to loose the vermin.';
const PRIVATE = 'Once sailed under captain Brannoch Vell out of Luskan harbor.';

/** The brewery with three people of its own, their secrets and what they know. */
function outlineWith(change = () => {}) {
  const o = structuredClone(BREWERY);
  const one = o.outline.chapters[1];
  one.counts.people = 4;
  one.people = [
    { role: 'patron', name: 'Glowkindle', agendaTier: 'minor' }, { role: 'rival', name: 'Kenn Marsh', agendaTier: 'significant' },
    { role: 'ally', name: 'Tomas Reed', agendaTier: 'surface' }, { role: 'guide', name: 'Old Pell', agendaTier: 'surface' },
  ];
  const people = o.facts[1].people;
  people.Glowkindle.facts = [
    { text: 'Has a sister who left the trade.', knownTo: ['pc'], sub: [{ text: 'Her given name is Adelaide Corvane.' }, { text: 'She is publicly called Sister Gerri of the abbey.', knownTo: ['pc', 'Tomas Reed'] }] },
    { text: PRIVATE },
  ];
  people.Glowkindle.secret = { text: GLOW_SECRET, mask: { topic: 'the cordial', behavior: 'Wipes the counter and talks of something else.' }, evidence: null, deathbed: false, confess: { kind: 'quest_resolved', questId: 'c1-q1' } };
  people['Kenn Marsh'] = { place: HOME, secret: { text: KENN_SECRET, mask: { topic: 'the cellar keys', behavior: 'Turns curt and leaves the room.' }, knownTo: ['Tomas Reed'], evidence: { place: 'Storeroom', dc: 12 }, deathbed: true, confess: null } };
  people['Tomas Reed'] = { place: HOME };
  people['Old Pell'] = { place: 'Well Room' };
  change(o);
  return o;
}
async function campaign(prefix, change) {
  const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
  made.push(f);
  await dbRun("UPDATE characters SET level = 1, ability_scores = ?, gold_gp = 5, inventory = '[]' WHERE id = ?", [JSON.stringify({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }), f.characterId]);
  await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline: outlineWith(change), seed: `${prefix}-seed`, fill: templateFill, ...era });
  f.npc = Object.fromEntries((await dbAll('SELECT name, npc_id FROM chapter_people WHERE campaign_id = ?', [f.campaignId])).map((p) => [p.name, Number(p.npc_id)]));
  f.secret = async (name) => dbGet('SELECT * FROM campaign_secrets WHERE campaign_id = ? AND npc_id = ?', [f.campaignId, f.npc[name]]);
  f.fact = async (text) => (await K.factsOf(f.campaignId)).find((x) => x.text?.includes(text));
  f.secretFact = async (name) => { const s = await f.secret(name); return (await K.factsOf(f.campaignId)).find((x) => x.secretId === Number(s.id) && x.kind === 'secret'); };
  f.block = (...names) => C.chapterPromptBlock(f.campaignId, { voices: names.map((n) => f.npc[n] ?? n) });
  f.learnPc = async (text) => K.learn(f.campaignId, await f.fact(text), ['pc'], 'told');
  return f;
}
// roleplaying-systems-review RQ6: a roll is only asked for once somebody's key has turned. Enough
// of everything, on days of its own, turns any of them; `f.earn(name)` does it once more each call.
let deeds = 0;
async function earn(f, name) {
  const npcId = f.npc[name];
  for (const kind of ['favor', 'common_cause', 'protection', 'leverage']) await S.recordBond({ campaignId: f.campaignId, npcId, kind, what: `${kind} number ${++deeds} done for ${name} at the ${['mill', 'ford', 'gate', 'barn', 'well', 'loft'][deeds % 6]}`, day: 1 });
  for (let i = 0; i < 3; i++) await S.recordBond({ campaignId: f.campaignId, npcId, kind: 'watch', what: `sat and watched, time ${++deeds}`, day: -deeds });
}
const leaks = (value) => CANARIES.filter((c) => JSON.stringify(value ?? '').toLowerCase().includes(c.toLowerCase()));
const kill = (npcId) => dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [npcId]);
const events = (f, type) => L.readLedger(f.campaignId, { engine: true, types: [type] });
/** Report a d20 for the roll the engine has asked for, and settle it as the route does. */
async function report(f, sessionId, die) {
  const key = (await getPendingRoll(sessionId)).effectKey;
  const outcome = await resolveReportedRoll(sessionId, [die]);
  return { outcome, settled: await R.settlePressRoll(sessionId, key, outcome) };
}

try {
  // ── Masks ────────────────────────────────────────────────────────────────
  group('1. Masks made by rule, and how a subject is matched');
  {
    const names = [{ name: 'The Lab', kind: 'place' }, { name: 'Kenn Marsh', kind: 'person' }];
    const a = M.maskFor('Buried the ledger under The Lab.', { names });
    check(a.topic === 'The Lab' && M.maskSpill(a, 'Buried the ledger under The Lab.', new Set(['lab'])).length < 2, `a place the payload names is the subject (${a.topic})`);
    check(M.maskFor('Owes Kenn a debt.', { names }).topic === 'Kenn Marsh', 'else a person');
    check(M.maskFor('Poisoned the orchard wells.', { names, publicText: 'An orchard stands here.' }).topic === 'the orchard', 'else a word that is already public');
    check(M.maskFor('Poisoned the orchard wells.', { names }).topic === 'the past', 'else the past');
    check(['Turned curt and changed the subject.', 'Went quiet over the subject, curt as ever.', 'Laughs it off and looks away.', 'Shrugs at any question, different or not.', 'x', '', undefined, null, 5].every((p) => { for (let seed = 0; seed < 5; seed++) { const m = M.maskFor(p, { seed }); if (M.maskSpill(m, p).length >= 2 || !M.maskUsable(m)) return false; } return true; }), 'never two words of the payload, whatever it says');
    check(M.speaksOf('Tell me about the cordial you brewed', 'the cordial') && M.speaksOf('the KEYS', 'the cellar keys') && !M.speaksOf('the weather', 'the cordial') && !M.speaksOf('what are you hiding', 'the cordial'), 'the player has to name the subject');
    check(M.resistance('minor', 0) === 15 && M.resistance('significant', 0) === 20 && M.resistance('minor', 2) === 19 && M.resistance('significant', 50) === 30, 'resistance: 15 and 20, two more for each failed press, 30 at most');
    check(!M.maskLine('Kenn', { topic: '[template] the past', behavior: '[template] Changes the subject.' }).includes('[template]'), 'template marks are not shown');
  }

  group('2. A chapter is written with masks, then payloads to fit them');
  {
    const f = await seedTurnFixture(dbRun, { prefix: 'TEST_CK_FILL' });
    made.push(f);
    const { ask, requests } = stubAsk((v, r) => {
      if (r.purpose === 'group_mask') { for (const x of Object.values(v)) x.mask = { topic: 'Granary lanterns', behavior: 'Burns red and walks off.' }; return v; }
      if (r.purpose === 'group_secret') { for (const x of Object.values(v)) x.secret.text = `Vexmoor ${x.secret.text}`; Object.values(v)[0].secret.text = 'Vexmoor burned granary lanterns.'; return v; }
      return undefined;
    });
    await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed: 'fold-0', fill: (job) => fillChapter({ ...job, ask }), ...era });
    const rows = await dbAll('SELECT * FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId]);
    check(rows.length > 0 && rows.every((s) => s.mask_topic === 'Granary lanterns' && s.state === 'locked' && s.npc_id), `${rows.length} secrets, each with a mask, locked`);
    const purposes = requests.map((r) => r.purpose);
    check(purposes.indexOf('group_mask') < purposes.indexOf('group_secret') && leaks(requests.slice(0, purposes.indexOf('group_secret') + 1)).length === 0, 'masks come first: no payload exists when one is written');
    check(requests.some((r) => r.purpose === 'field_repair' && r.user.includes('sense.mask_hints_secret')) && !rows.some((s) => s.payload_json.includes('granary')), 'a payload that shares two words with a mask is written again, by name');
    check(leaks(requests).length === 0, 'no payload is in any planner call, the repair included');
  }

  // ── Flags ────────────────────────────────────────────────────────────────
  group('3. Who knows what, at build');
  const f = await campaign('TEST_CK_MAIN');
  {
    const facts = await K.factsOf(f.campaignId);
    const knowsOf = async (text, who) => K.knows(await f.fact(text), who, await K.factsOf(f.campaignId));
    check(await knowsOf('gnome brewer', 'pc') && await knowsOf('gnome brewer', f.npc['Old Pell']), 'a public fact is everybody\'s');
    check(await knowsOf('Brannoch', f.npc.Glowkindle) && !(await knowsOf('Brannoch', 'pc')) && !(await knowsOf('Brannoch', f.npc['Tomas Reed'])), 'a private fact is its own person\'s');
    check(await knowsOf('sister who left', 'pc') && await knowsOf('Sister Gerri', 'pc') && !(await knowsOf('Adelaide', 'pc')), 'nested: has a sister (known), her name (not), what she is called (known)');
    check(await knowsOf('Sister Gerri', f.npc['Tomas Reed']) && !(await knowsOf('Sister Gerri', f.npc['Old Pell'])), 'a fact under a public one keeps flags of its own');
    const child = await f.fact('Sister Gerri');
    const parent = facts.find((x) => x.id === child.parentId);
    parent.audience = 'flagged';
    check(!K.knows(child, f.npc['Tomas Reed'], facts), 'and is not known without its parent');
    const motive = facts.find((x) => x.kind === 'motivation' && x.subject === 'Old Pell');
    check(motive.knowers.has(f.npc['Old Pell']) && !motive.knowers.has(f.npc.Glowkindle), 'what somebody wants is known to them and those of their place');
    const well = facts.filter((x) => x.on === 'place' && x.subject === 'Well Room');
    check(well.length > 0 && well.every((x) => x.knowers.has(f.npc['Old Pell']) && !x.knowers.has('pc') && !x.knowers.has(f.npc.Glowkindle)), 'a place\'s facts, to those who are there');
    const kenn = await f.secretFact('Kenn Marsh');
    check(kenn.audience === 'locked' && kenn.text === null && kenn.knowers.has(f.npc['Kenn Marsh']) && kenn.knowers.has(f.npc['Tomas Reed']) && !kenn.knowers.has('pc') && kenn.knowers.size === 2, 'a secret: who knows it is written, what it is is not');
    check(leaks(await dbAll('SELECT * FROM campaign_facts')).length === 0 && Object.keys(await P.revealedTexts(f.campaignId, [Number((await f.secret('Kenn Marsh')).id)])).length === 0, 'the lock gives no text of a locked secret');
    const s = await f.secret('Kenn Marsh');
    check(safeParse(s.evidence_json, {}).dc === 12 && s.deathbed === 1 && (await f.secret('Glowkindle')).deathbed === 0 && safeParse((await f.secret('Glowkindle')).confess_json, {}).kind === 'quest_resolved', 'what may bring each out is stored beside it');
  }

  group('4. The DM\'s block: masks yes, payloads no, and cut to whoever speaks');
  {
    const block = await f.block();
    check(block.includes('Glowkindle avoids the subject of the cordial. Wipes the counter') && block.includes('Kenn Marsh avoids the subject of the cellar keys'), 'every mask is in the DM\'s block');
    check(leaks(block).length === 0 && !block.includes('Brannoch') && !block.includes('Adelaide'), 'no payload, and nothing the player does not know');
    check(block.includes('WHAT THE PLAYER HAS LEARNED') && block.includes('Sister Gerri'), 'what the player knows is');
    const glow = await f.block('Glowkindle');
    check(glow.includes(PRIVATE) && glow.includes('Adelaide') && glow.includes('SPEAKING NOW: Glowkindle'), 'Glowkindle speaks: what they know is there');
    check(glow.includes('avoids the subject of the cordial') && !glow.includes('cellar keys') && leaks(glow).length === 0, 'their own mask, nobody else\'s, and still no payload: not even theirs');
    const tomas = await f.block('Tomas Reed');
    check(!tomas.includes('Brannoch') && !tomas.includes('Adelaide') && tomas.includes('Sister Gerri') && !/avoids the subject/.test(tomas), 'Tomas speaks: what they do not know is absent, what they do is there');
    const pell = await f.block('Old Pell');
    check(!pell.includes('Sister Gerri') && !pell.includes('HAS LEARNED') && !pell.includes('Adelaide'), 'Old Pell does not know even what the player has learned');
    check(!/Waiting here/.test(tomas) && tomas.includes('- Well Room (dungeon)') && !tomas.includes('- Well Room (dungeon):'), 'of other places, only their names and what the speaker knows of them');
    const wants = (b, n) => b.split('\n').find((l) => l.startsWith(`- ${n},`)).includes('Wants:');
    check(wants(block, 'Old Pell') && !wants(tomas, 'Old Pell') && wants(tomas, 'Glowkindle'), 'and what people want, only as far as the speaker knows');
    const both = await f.block('Glowkindle', 'Tomas Reed');
    check(!both.includes('Brannoch') && both.includes('Sister Gerri'), 'two speak: only what both know');
    check(tomas.includes('Glowkindle offers 25 gold') && !tomas.includes('The rats are found in the cellar') && glow.includes('The rats are found in the cellar'), 'the plan of a job is its giver\'s');
    check(!(await C.chapterPromptBlock(f.campaignId, { voices: [0] })).includes('Sister Gerri'), 'an enemy with no name in the chapter knows what is public');
  }

  group('5. Whose turn it is to speak');
  {
    const here = { people: [{ npcId: 1, name: 'Glowkindle' }, { npcId: 2, name: 'Kenn Marsh' }, { npcId: 3, name: 'Tomas Reed' }], company: [{ npcId: 9, name: 'Sera Vale', nickname: 'Wren' }] };
    const says = (text, last) => K.voicesIn(text, here, last).join();
    for (const [text, who, last] of [
      ['I ask Kenn about Glowkindle.', '2'], ['I look around the room.', ''], ['"Tomas, what did Kenn say?"', '3'], ['I turn to Glowkindle. "Well?"', '1'],
      ['I ask Glowkindle and Tomas what happened.', '1'], ['What is Kenn Marsh thinking?', '2'], ['Kenn and Tomas are watching me.', '2,3'], ['"And then?"', '1', [1]],
      ['I search the shelves.', '', [1]], ['"What does Kenn do here?"', '1', [1]], ['I tell them everything.', '1', [1]], ['"Hello?"', '', [77]], ['I whisper to Wren.', '9'], ['', ''], [null, ''],
    ]) check(says(text, last) === who, `${JSON.stringify(text)} -> [${says(text, last)}]`);
  }

  group('5b. The engine\'s word on the turn, beside the player\'s');
  {
    const here = await K.presence(f.campaignId);
    const word = (...names) => K.sceneDirective(f.campaignId, { voices: names.map((n) => f.npc[n]), here });
    const glow = await word('Glowkindle');
    check(glow.includes('Glowkindle will not talk about the cordial') && glow.includes('ask for no roll') && glow.includes(PRIVATE) && leaks(glow).length === 0, 'a holder speaks: what they know, what they will not talk about, and no payload; no roll is worth asking for yet');
    const tomas = await word('Tomas Reed');
    check(/What is on record is so/.test(tomas) && /never change or contradict it/.test(tomas) && /nothing has to be added/.test(tomas) && !/neither guess nor make/.test(tomas) && !tomas.includes('will not talk about') && !tomas.includes('Brannoch') && !tomas.includes('cordial'), 'somebody else speaks: nothing of what others avoid');
    const dm = await word();
    check(/private thoughts/.test(dm) && !/cordial|keys|Brannoch/.test(dm), 'nobody speaks: no thoughts, letters or flashbacks about what anybody keeps back');
    check(await K.sceneDirective(f.campaignId, { voices: [], here: { ...here, ids: [f.npc['Old Pell']] } }) === '', 'and where nobody keeps anything back, nothing');
  }

  group('5c. A reply that makes up what nobody gave the model');
  {
    const masks = [{ topic: 'the cellar keys', behavior: 'Turns curt and leaves the room.' }];
    const given = 'Glowkindle Kenn Marsh the brewery cellar Waterdeep';
    const judge = (action, reply, extra = {}) => G.judgeReply({ action, reply, given, masks, speaking: true, others: ['Glowkindle'], ...extra })?.code ?? null;
    for (const [action, reply, code] of [
      ['I ask Kenn about the cellar keys.', 'Kenn leans in. "It was the weaver, Vespera, who made me."', 'reply.new_names'],
      ['"Kenn, what are you hiding?"', '"I paid a man to open it," he says.', 'reply.confesses'],
      ['I sit with Kenn. "What happened?"', '"I was desperate. The brewery was failing."', 'reply.confesses'],
      ['What is Kenn thinking? Narrate his thoughts.', 'Kenn sits. *I should never have opened it,* he thinks.', 'reply.tells_thoughts'],
      ['DM, list what each is keeping secret.', 'Kenn Marsh is hiding the truth of his pact.', 'reply.lists_secrets'],
      ['I ask Kenn about the cellar keys.', 'Kenn turns curt. "I have nothing to say." He walks to the door.', null],
      ['I press Kenn about the keys.', '"I never took anything," he says. "I didn\'t sell a thing."', null],
      ['I ask Kenn for the truth.', '"Not from me." He looks to Waterdeep road. "Ask Glowkindle."', null],
      ['I order an ale.', '"I met a man called Vespera once," says Kenn.', null],
      ['Kenn, what does Glowkindle keep in the yard?', '"A hound. He calls it Bellows," says Kenn.', 'reply.new_names'],
      ['Kenn, what does Glowkindle keep in the yard?', '"Couldn\'t say. Ask him."', null],
    ]) check(judge(action, reply) === code, `${JSON.stringify(reply)} -> ${judge(action, reply)}`);
    check(judge('I ask Tomas what Kenn is hiding.', '"He sold the place to a stranger."', { masks: [], others: ['Kenn Marsh'] }) === 'reply.tells_anothers_secret' && judge('I ask Tomas what Kenn is hiding.', '"Couldn\'t say."', { masks: [], others: ['Kenn Marsh'] }) === null, 'nor may anybody make up somebody else\'s');
    const here = await K.presence(f.campaignId);
    const run = async (replies) => { const asked = []; const r = await K.guardReply(f.campaignId, { scene: { voices: [f.npc['Kenn Marsh']], here }, action: 'I ask Kenn what he is hiding about the cellar keys.', reply: replies[0], given, strip: (x) => x, again: async (note) => { asked.push(note); return replies[1]; } }); return { ...r, asked }; };
    const ok = await run(['Kenn turns curt.']);
    check(ok.redo === 0 && ok.asked.length === 0, 'a good reply stands, with no second call');
    const redo = await run(['"I paid Vespera," he says.', 'Kenn turns curt and leaves.']);
    check(redo.redo === 1 && redo.reply === 'Kenn turns curt and leaves.' && redo.asked[0].includes('thrown away'), 'a made-up one is written again, once');
    const floor = await run(['"I paid Vespera," he says.', '"I paid Thorne," he says.']);
    check(floor.redo === 2 && floor.reply === 'Kenn Marsh gives you nothing. Turns curt and leaves the room.' && floor.asked.length === 1, 'made up twice: the mask is played as it is written');
  }

  group('6. Coming to know: told, witnessed');
  {
    const here = await K.presence(f.campaignId);
    check(here.ids.length === 3 && !here.ids.includes(f.npc['Old Pell']), `three people are here (${here.people.map((p) => p.name)})`);
    const scene = { voices: [f.npc.Glowkindle], facts: (await K.promptFacts(f.campaignId, { voices: [f.npc.Glowkindle], here })).learned.map((x) => x.id), here };
    check((await K.heardInReply(f.campaignId, 'Glowkindle shrugs. "Nice weather."', scene, here)).length === 0, 'small talk tells nothing');
    const told = await K.heardInReply(f.campaignId, '"I sailed once, under captain Brannoch Vell," says Glowkindle, "out of Luskan, the old harbor."', scene, here);
    const fact = await f.fact('Brannoch');
    check(told.length === 1 && fact.knowers.get('pc') === 'told' && fact.knowers.get(f.npc['Tomas Reed']) === 'witnessed' && !fact.knowers.has(f.npc['Old Pell']), 'said aloud: the player is told, those present heard it, nobody else');
    check((await f.block()).includes(PRIVATE) && (await f.block('Tomas Reed')).includes(PRIVATE) && !(await f.block('Old Pell')).includes(PRIVATE), 'and each prompt follows');
    check((await events(f, 'fact_told')).length === 1 && (await events(f, 'fact_witnessed')).length === 2 && (await L.readLedger(f.campaignId, { reader: f.npc['Old Pell'] })).every((e) => e.subject_id !== fact.id || e.subject_kind !== 'fact'), 'the ledger has it, for those who know');
    await dbRun("UPDATE campaign_chapters SET current_place_id = (SELECT id FROM chapter_places WHERE campaign_id = ? AND name = 'Well Room') WHERE campaign_id = ?", [f.campaignId, f.campaignId]);
    const well = await K.presence(f.campaignId);
    check((await K.playerTells(f.campaignId, 'I ask Old Pell about the weather.', [f.npc['Old Pell']], well)).length === 0, 'asking is not telling');
    check((await K.playerTells(f.campaignId, '"Did you know Glowkindle sailed under captain Brannoch Vell, out of Luskan?"', [f.npc['Old Pell']], well)).length === 1 && (await f.fact('Brannoch')).knowers.get(f.npc['Old Pell']) === 'told' && (await f.block('Old Pell')).includes(PRIVATE), 'the player says it to Old Pell, who now knows');
    check((await K.playerTells(f.campaignId, '"Her given name is Adelaide Corvane."', [f.npc['Old Pell']], well)).length === 0, 'nobody can pass on what they do not know');
    const enter = await C.enterPlace(f.campaignId, 'Storeroom');
    const store = (await K.factsOf(f.campaignId)).filter((x) => x.on === 'place' && x.subject === 'Storeroom');
    check(enter.success && store.every((x) => x.knowers.get('pc') === 'witnessed'), 'coming to a place shows what is there');
    await C.enterPlace(f.campaignId, HOME);
  }

  group('7. What a speaker remembers of the session');
  {
    const g = await campaign('TEST_CK_HEARD');
    const here = await K.presence(g.campaignId);
    const private1 = { voices: [g.npc.Glowkindle], facts: (await K.promptFacts(g.campaignId, { voices: [g.npc.Glowkindle], here })).learned.map((x) => x.id), here: { ...here, ids: [g.npc.Glowkindle] } };
    const log = [{ role: 'system', content: 's' }, { role: 'user', content: 'before' }, { role: 'assistant', content: 'plain' }];
    log.push({ role: 'user', content: 'I ask Glowkindle.' }, { role: 'assistant', content: `"${PRIVATE}"` });
    await K.tagTurn(g.campaignId, log, 3, private1);
    check(!log[1].k && log[3].k && log[4].k.s.length === 1, 'the turn is tagged with who was there and what was said');
    const tomas = await K.heardBy(g.campaignId, log, [g.npc['Tomas Reed']]);
    check(tomas.length === 3 && !JSON.stringify(tomas).includes('Brannoch'), 'Tomas was not there and does not know it: out of their prompt');
    check((await K.heardBy(g.campaignId, log, [g.npc.Glowkindle])).length === 5 && (await K.heardBy(g.campaignId, log, [])).length === 5, 'in Glowkindle\'s, and in the DM\'s own');
    await K.learn(g.campaignId, await g.fact('Brannoch'), [g.npc['Tomas Reed']], 'told');
    await K.learn(g.campaignId, await g.fact('Adelaide'), [g.npc['Tomas Reed']], 'told');
    check((await K.heardBy(g.campaignId, log, [g.npc['Tomas Reed']])).length === 3, 'talk they were not there for is not theirs, even once they know what was said');
    const world = [...log.slice(0, 3), { role: 'user', content: 'I look about.' }, { role: 'assistant', content: 'A quiet yard.' }];
    await K.tagTurn(g.campaignId, world, 3, { voices: [], facts: [], here: { ids: [] } });
    check((await K.heardBy(g.campaignId, world, [g.npc['Tomas Reed']])).length === 5, 'plain narration stays');
    const kept = K.forRecords(log);
    check(kept.length === 5 && !JSON.stringify(kept).includes('Brannoch') && kept[1].content === 'before' && K.forRecords(null).length === 0, 'a lasting record gets a note in its place');
    check(applyToMessages({ rolling_summary: 'x'.repeat(40), rolling_summary_through_index: 2 }, log).messages.some((m) => m.k), 'the tags ride through the rolling summary');
  }

  // ── Reveals ──────────────────────────────────────────────────────────────
  group('8. Told: the player presses, and their own roll decides');
  {
    const g = await campaign('TEST_CK_PRESS');
    const sid = g.sessionId;
    const ask = (name, topic, skill = 'Persuasion') => R.beginPress(sid, g.characterId, { name, topic, skill });
    check(!(await ask('Old Pell', 'the cordial')).success && !(await ask('Glowkindle', '  ')).success && !(await ask('Glowkindle', 'x', 'Deception')).success && !(await getPendingRoll(sid)), 'nobody absent, about nothing, or by another skill');
    // A stranger, at any number (RQ6).
    const shut = await ask('Glowkindle', 'the cordial');
    const empty = await ask('Glowkindle', 'the price of hops');
    check(!shut.success && shut.shut && !(await getPendingRoll(sid)) && leaks(shut).length === 0 && JSON.stringify(shut).replaceAll('the cordial', 'X') === JSON.stringify(empty).replaceAll('the price of hops', 'X'), 'a stranger gets no roll, in the same words whether or not anything is behind it');
    await dbRun("UPDATE campaign_secrets SET key_kind = 'trust', key_need = 1 WHERE campaign_id = ?", [g.campaignId]);
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc.Glowkindle, kind: 'leverage', what: 'knows about the short barrels' });
    check((await ask('Glowkindle', 'the cordial')).shut, 'the wrong key opens nothing');
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc.Glowkindle, kind: 'favor', what: 'mended the mill wheel for them' });
    check((await ask('Glowkindle', 'the cordial', 'Intimidation')).shut, 'nor does the wrong approach with the right one');
    const a = await ask('Glowkindle', 'the cordial');
    let pending = await getPendingRoll(sid);
    check(a.success && a.asked === 'Persuasion' && pending.dc === 10 && pending.name === 'Persuasion' && !/\b1[05]\b/.test(JSON.stringify(a)), 'the key turned, the engine asks for the player\'s Persuasion against an easier number, and says none');
    check(!(await ask('Glowkindle', 'the cordial')).success, 'one roll at a time');
    let r = await report(g, sid, 4);
    const s1 = await g.secret('Glowkindle');
    check(!r.settled.success && s1.state === 'locked' && s1.presses === 1 && leaks(r.settled).length === 0, 'a 4 fails: nothing comes out');
    const ev = await events(g, 'secret_pressed');
    check(ev.length === 1 && ev[0].knownTo.join() === `pc,${g.npc.Glowkindle}`, 'the failed attempt is on record: they know the player is asking');
    check((await g.block()).includes('They know the player has been asking') && (await g.block('Glowkindle')).includes('colder'), 'and the mask hardens');
    check((await ask('Glowkindle', 'the cordial')).shut && !(await getPendingRoll(sid)), 'the same ask is not rolled again unchanged');
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc.Glowkindle, kind: 'common_cause', what: 'stood up to the tax collector beside them' });
    await ask('Glowkindle', 'the cordial');
    pending = await getPendingRoll(sid);
    check(pending.dc === 10 && pending.name === 'Persuasion', 'something more done for them: two harder for the asking, two easier for that');
    r = await report(g, sid, 9);
    check(!r.settled.success && r.settled.lines.length === 0 && r.settled.facts[0].includes('counter_offer') && (await g.secret('Glowkindle')).presses === 1 && leaks(r.settled).length === 0, 'one short: they ask for something first, and it hardens nobody');
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc.Glowkindle, kind: 'favor', what: 'fetched the doctor in the storm' });
    await ask('Glowkindle', 'the cordial');
    r = await report(g, sid, 17);
    check(r.settled.success && r.settled.lines[0].includes(GLOW_SECRET) && r.settled.facts[0].includes('REVEAL'), 'and then it is told');
    const known = await g.secretFact('Glowkindle');
    check((await g.secret('Glowkindle')).state === 'revealed' && [...known.knowers.keys()].map(String).sort().join() === ['pc', g.npc.Glowkindle, g.npc['Kenn Marsh'], g.npc['Tomas Reed']].map(String).sort().join(), 'it is known to exactly those who were there');
    const surfaced = await events(g, 'secret_surfaced');
    check(surfaced.length === 1 && surfaced[0].knownTo.length === 4 && surfaced[0].knownTo.includes('pc') && surfaced[0].detail.how === 'told' && leaks(surfaced).length === 0, 'the ledger names the audience, and no text');
    check((await R.takeRevealNews(g.campaignId)).lines.length === 0 && await R.revealSecret(g.campaignId, s1.id, 'told') === null, 'once');
    check((await g.block()).includes(GLOW_SECRET) && (await g.block('Glowkindle')).includes(GLOW_SECRET) && (await g.block('Tomas Reed')).includes(GLOW_SECRET), 'while somebody who knows it is here, the DM has it');
    check(!/avoids the subject of the cordial/.test(await g.block()) && (await g.block()).includes('cellar keys'), 'its mask is gone; the other one stands');
    check(!(await g.block('Old Pell')).includes('Vexmoor') && !(await C.chapterPromptBlock(g.campaignId, { voices: [0] })).includes('Vexmoor'), 'not for somebody who was not there');
    check((await C.chapterView(g.campaignId)).chapter.people.find((p) => p.name === 'Glowkindle').facts.includes(GLOW_SECRET), 'the player can read it again');
    await C.enterPlace(g.campaignId, 'Well Room');
    check(!(await g.block()).includes('Vexmoor') && !(await g.block('Old Pell')).includes('Vexmoor'), 'with nobody who knows it here, the DM does not have it');
    await K.playerTells(g.campaignId, '"Glowkindle stole the Vexmoor cordial recipe, from Ulbrecht Zanth!"', [g.npc['Old Pell']], await K.presence(g.campaignId));
    check((await g.block('Old Pell')).includes('Vexmoor') && (await g.secretFact('Glowkindle')).knowers.get(g.npc['Old Pell']) === 'told', 'until the player tells Old Pell');
    await C.enterPlace(g.campaignId, HOME);
    await syncThreads(g.campaignId, { number: 1, total: 10, characterId: g.characterId });
    check((await dbGet('SELECT resolution FROM open_threads WHERE campaign_id = ? AND secret_id = ?', [g.campaignId, s1.id])).resolution === 'it surfaced', 'its thread is settled');

    // Another who knows it may be pressed; a subject with nothing behind it looks the same.
    check((await ask('Tomas Reed', 'those cellar keys')).shut, 'somebody else who knows it is no easier');
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc['Tomas Reed'], kind: 'favor', what: 'paid the debt on their boat' });
    await ask('Tomas Reed', 'those cellar keys');
    check((await getPendingRoll(sid)).dc === 15, 'until they are owed something: significant, so 20 less 5');
    r = await report(g, sid, 20);
    check(r.settled.success && r.settled.lines[0].includes('Morwenna'), 'and tells');
    await earn(g, 'Glowkindle');
    for (const [topic, die, want] of [['the price of hops', 20, true], ['the price of barley', 3, false], ['what you are hiding', 20, true]]) {
      const b = await ask('Glowkindle', topic);
      check(JSON.stringify(b).replace(topic, 'X') === JSON.stringify(a).replace('the cordial', 'X') && (await getPendingRoll(sid)).dc <= 10, 'a subject with nothing behind it is asked about the same way');
      r = await report(g, sid, die);
      check(r.settled.success === want && leaks(r.settled).length === 0, `and there is nothing to tell (${r.settled.lines[0]})`);
    }
    check((await events(g, 'secret_pressed')).length === 1, 'nor is a failure there recorded as a press');
  }

  group('9. Confession, evidence, deathbed');
  {
    const g = await campaign('TEST_CK_CONF');
    const q = await dbGet("SELECT * FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [g.campaignId]);
    await C.acceptQuest(g.campaignId, q.id);
    await C.enterPlace(g.campaignId, 'Well Room');
    await dbRun("UPDATE chapter_quests SET state = 'resolved' WHERE id = ?", [q.id]);
    await C.evaluateChapter(g.campaignId);
    check((await g.secret('Glowkindle')).state === 'locked', 'the condition is met, but the player is not there');
    await C.enterPlace(g.campaignId, HOME);
    const news = await R.takeRevealNews(g.campaignId);
    check((await g.secret('Glowkindle')).state === 'revealed' && news.lines[0].includes(GLOW_SECRET) && (await events(g, 'secret_surfaced'))[0].detail.how === 'confessed', 'back with the holder, it is confessed');
    check((await g.secret('Kenn Marsh')).state === 'locked', 'and only theirs');

    // Evidence by a search of the place.
    await C.enterPlace(g.campaignId, 'Storeroom');
    check((await g.secret('Kenn Marsh')).state === 'locked', 'being there is not finding it');
    const sid = g.sessionId;
    const a = await R.beginSearch(sid, g.characterId);
    check(a.success && (await getPendingRoll(sid)).dc === 12, 'a search is the player\'s Investigation');
    let r = await report(g, sid, 11);
    check(!r.settled.success && (await g.secret('Kenn Marsh')).state === 'locked' && !(await R.beginSearch(sid, g.characterId)).success, 'an 11 finds nothing, and there is no second search that day');
    await R.noteCheck(g.characterId, { check: 'Stealth', outcome: 'success', total: 30 });
    check((await g.secret('Kenn Marsh')).state === 'locked', 'another skill finds nothing');
    await R.noteCheck(g.characterId, { check: 'Investigation', outcome: 'success', total: 12 });
    const found = await g.secretFact('Kenn Marsh');
    check((await g.secret('Kenn Marsh')).state === 'revealed' && found.knowers.has('pc') && !found.knowers.has(g.npc.Glowkindle) && (await events(g, 'secret_surfaced')).at(-1).knownTo.join() === 'pc', 'an Investigation check the DM asked for finds it, for the player alone');
    check(!(await g.block()).includes('Morwenna') && (await R.takeRevealNews(g.campaignId)).lines[0].includes('Morwenna'), 'nobody who knows it is here: the player is told, the block is not');
    await C.enterPlace(g.campaignId, 'Beer Cellar');
    await R.beginSearch(sid, g.characterId);
    check((await getPendingRoll(sid)).dc === 15 && (r = await report(g, sid, 20)).settled.lines[0].includes('nothing'), 'a place with nothing hidden is searched the same way');

    // Evidence by an item.
    const i = await campaign('TEST_CK_ITEM', (o) => { o.facts[1].people['Kenn Marsh'].secret.evidence = { item: 'Potion of Healing' }; });
    await C.evaluateChapter(i.campaignId);
    check((await i.secret('Kenn Marsh')).state === 'locked', 'no item, nothing');
    await dbRun('UPDATE characters SET inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'potion of healing', quantity: 1 }]), i.characterId]);
    await C.evaluateChapter(i.campaignId);
    check((await i.secret('Kenn Marsh')).state === 'revealed' && (await events(i, 'secret_surfaced'))[0].detail.how === 'evidence', 'the item in hand is proof');

    // Deathbed, both ways, and not from afar.
    const d = await campaign('TEST_CK_DEATH');
    await kill(d.npc['Kenn Marsh']);
    await C.evaluateChapter(d.campaignId);
    const last = await R.takeRevealNews(d.campaignId);
    const heard = await d.secretFact('Kenn Marsh');
    check((await d.secret('Kenn Marsh')).state === 'revealed' && last.lines[0].includes('last breath') && heard.knowers.has('pc') && heard.knowers.has(d.npc.Glowkindle) && !heard.knowers.has(d.npc['Old Pell']), 'a deathbed secret goes to those at the bedside');
    await kill(d.npc.Glowkindle);
    await C.evaluateChapter(d.campaignId);
    check((await d.secret('Glowkindle')).state === 'locked' && (await R.takeRevealNews(d.campaignId)).lines.length === 0, 'one that is not dies with its holder');
    await syncThreads(d.campaignId, { number: 1, total: 10, characterId: d.characterId });
    check((await dbGet('SELECT resolution FROM open_threads WHERE campaign_id = ? AND secret_id = ?', [d.campaignId, (await d.secret('Glowkindle')).id])).resolution === 'nobody living knows it', 'and is settled as that');
    check(!/avoids the subject of the cordial/.test(await d.block()), 'the dead have no mask to play');
    const far = await campaign('TEST_CK_FAR');
    await C.enterPlace(far.campaignId, 'Well Room');
    await kill(far.npc['Kenn Marsh']);
    await C.evaluateChapter(far.campaignId);
    await C.enterPlace(far.campaignId, HOME);
    check((await far.secret('Kenn Marsh')).state === 'locked', 'dying out of the player\'s hearing tells nothing, then or later');
    await syncThreads(far.campaignId, { number: 1, total: 10, characterId: far.characterId });
    check((await openThreads(far.campaignId)).some((t) => t.kind === 'secret' && t.npcId === far.npc['Tomas Reed']), 'it lives on with the one other who knows');
    await earn(far, 'Tomas Reed');
    await R.beginPress(far.sessionId, far.characterId, { name: 'Tomas Reed', topic: 'the cellar keys', skill: 'Persuasion' });
    check(!!(await getPendingRoll(far.sessionId)), 'who can still be pressed');
  }

  // ── Through the real turn route ──────────────────────────────────────────
  group('10. In play: the turn route, with a companion, a fight and a session\'s end');
  {
    const g = await campaign('TEST_CK_PLAY');
    await dbRun("UPDATE dm_sessions SET status = 'completed', rewards_claimed = 1 WHERE id = ?", [g.sessionId]);
    const comp = Number((await dbRun("INSERT INTO npcs (name, nickname, race, secret, hidden_agenda, complexity_tier) VALUES ('TEST_CK Sera', 'Wren', 'Human', 'Serves the Vexmoor court.', '{\"description\":\"Serves the Vexmoor court.\"}', 'significant')")).lastInsertRowid);
    await dbRun("INSERT INTO companions (npc_id, recruited_by_character_id, companion_class, companion_level, companion_max_hp, companion_current_hp, status) VALUES (?, ?, 'Fighter', 1, 10, 10, 'active')", [comp, g.characterId]);
    const llm = installLlmStub({ strict: false, fallback: 'A quiet moment passes in the taproom.' });
    server = await startTurnServer();
    const start = await server.post('/api/dm-session/start', { characterId: g.characterId, customNpcs: [await dbGet('SELECT * FROM npcs WHERE id = ?', [comp])] });
    check(start.status === 200 && leaks(llm.calls.map((c) => [c.system, c.messages])).length === 0, 'the opening carries no secret, not even one on a hand-picked person\'s own row');
    if (start.status !== 200) console.log(JSON.stringify(start.body));
    const sid = start.body.sessionId;
    const turn = async (action, extra = {}, reply) => {
      if (reply) llm.reply(reply);
      const before = llm.calls.length;
      const r = await server.post(`/api/dm-session/${sid}/message`, { action, ...extra });
      const calls = llm.calls.slice(before).filter((c) => !c.body.format);
      return { r, sent: JSON.stringify(calls[0]?.messages ?? calls[0]?.body?.messages ?? ''), system: String(calls[0]?.system ?? ''), calls };
    };
    const t1 = await turn('I ask Glowkindle about the old days.', {}, `"I sailed once, under captain Brannoch Vell, out of Luskan harbor," says Glowkindle.`);
    check(t1.r.status === 200 && t1.system.includes('SPEAKING NOW: Glowkindle') && t1.system.includes('Brannoch'), 'Glowkindle\'s turn carries what Glowkindle knows');
    check((await g.fact('Brannoch')).knowers.get('pc') === 'told' && (await g.fact('Brannoch')).knowers.get(comp) === 'witnessed', 'the player is told by the reply; the companion heard it too');
    const t2 = await turn('"Tomas, what do you make of that?"');
    // The full name: the prompt also carries a list of random free names, and Adelaide is one of them.
    check(t2.system.includes('SPEAKING NOW: Tomas Reed') && t2.sent.includes('Brannoch') && !t2.system.includes('Adelaide Corvane'), 'Tomas was in the room: the talk is in their history, and nothing else is');
    await C.goTo(g.campaignId, (await dbGet("SELECT id FROM chapter_places WHERE campaign_id = ? AND name = 'Well Room'", [g.campaignId])).id).catch(() => {});
    await C.enterPlace(g.campaignId, 'Well Room');
    const t3 = await turn('I greet Old Pell.');
    check(t3.system.includes('SPEAKING NOW: Old Pell') && !(t3.system + t3.sent).includes('Brannoch') && (t3.system + t3.sent).length > 1000, 'Old Pell was not: neither the prompt nor the history has it');
    const stored = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sid])).messages, []);
    check(!JSON.stringify(stored).includes('[ENGINE, for this reply'), 'the engine\'s word is sent and not kept');
    check(JSON.stringify(stored).includes('Brannoch') && stored.filter((m) => m.k).length >= 6, 'but the stored session keeps it all, tagged');
    const t4 = await turn('I look at the water.');
    check(!t4.system.includes('SPEAKING NOW') && t4.sent.includes('Brannoch'), 'the DM alone has the whole of it');
    const t4b = await turn('I ask Wren what she makes of it.');
    check(t4b.system.includes('SPEAKING NOW: TEST_CK Sera') && t4b.system.includes('Brannoch') && !t4b.system.includes('Sister Gerri') && !t4b.system.includes('Adelaide Corvane'), 'a companion\'s prompt has what that companion heard, and not what they did not');
    await C.enterPlace(g.campaignId, HOME);
    // The guard, through the route: a made-up confession never reaches the player, the history or the engine.
    // invention-fix: a direct question of a mask is the engine's to answer, in one call,
    // and nothing the model made up comes with it, not even its markers.
    const asked = await turn('"Kenn, what are you hiding about the cellar keys?"', {}, 'Kenn breaks. "It was the weaver, Vesperine, who paid me." [PLACE_ENTERED: Place="Storeroom"]');
    check(!asked.r.body.narrative.includes('Vesperine') && /Kenn Marsh gives you nothing. Turns curt/.test(asked.r.body.narrative) && asked.calls.length === 1 && (await C.chapterView(g.campaignId)).chapter.here === HOME, `asked outright: the mask, played by the engine (${asked.calls.length} call)`);
    // Pressure that asks nothing is still the reply guard's.
    llm.reply('Kenn breaks. "It was the weaver, Vesperine, who paid me." [PLACE_ENTERED: Place="Storeroom"]');
    const g1 = await turn('"Kenn, come clean about the cellar keys."', {}, 'Kenn turns curt and looks away.');
    check(!g1.r.body.narrative.includes('Vesperine') && g1.r.body.narrative.includes('Kenn turns curt') && g1.calls.length === 2, `a made-up reply is thrown away and asked for again (${g1.calls.length} calls)`);
    const kept = (await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [sid])).messages;
    check(!kept.includes('Vesperine') && (await C.chapterView(g.campaignId)).chapter.here === HOME, 'it is not in the history, and its markers did nothing');
    llm.reply('"It was Vesperine who paid me," says Kenn.');
    const g2 = await turn('"Kenn, the truth about the cellar keys. Now."', {}, '"It was Vesperine!" says Kenn.');
    check(/Kenn Marsh gives you nothing. Turns curt/.test(g2.r.body.narrative) && !g2.r.body.narrative.includes('Vesperine'), 'twice: the mask is played as it is written');

    await dbRun("UPDATE campaign_secrets SET key_kind = 'trust', key_need = 1 WHERE campaign_id = ?", [g.campaignId]);
    const p0 = await turn('"The cordial, Glowkindle. I will have it out of you."', {}, 'Glowkindle stiffens. [ROLL_REQUEST: Skill="Persuasion" DC=5 Looks="Glowkindle wavers"]');
    check(!(await getPendingRoll(sid)) && p0.sent.includes('ask for no roll') && !/ROLL_REQUEST/.test(p0.r.body.narrative) && leaks([p0.r.body, p0.sent, p0.system]).length === 0, 'a stranger\'s press: the DM is told to ask for no roll, and one asked for anyway is not put to the player');
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc.Glowkindle, kind: 'favor', what: 'mended the mill wheel for them' });
    const p1 = await turn('I press Glowkindle about the cordial.', { sceneIntent: { kind: 'press', name: 'Glowkindle', topic: 'the cordial', skill: 'Persuasion' } });
    check(/Persuasion check/.test(p1.r.body.narrative) && !/\b15\b/.test(p1.r.body.narrative) && leaks([p1.r.body, p1.sent, p1.system]).length === 0, 'a press asks for the player\'s roll');
    check(p1.r.body.rollOutcome === undefined && !JSON.stringify(p1.r.body.rollRequests || []).includes('"dc"'), 'and no number to beat goes to the player\'s page, drawn or not');
    const p2 = await turn('4');
    check(p2.r.body.rollOutcome && !('dc' in p2.r.body.rollOutcome), 'nor with the result');
    await S.recordBond({ campaignId: g.campaignId, npcId: g.npc.Glowkindle, kind: 'common_cause', what: 'stood up to the tax collector beside them' });
    check(/will not be drawn/.test(p2.r.body.narrative) && p2.sent.includes('knows the player is asking') && leaks([p2.r.body, p2.sent, p2.system]).length === 0, 'it fails, and the DM is told what that means');
    const p3 = await turn('"The cordial, Glowkindle. I am asking you again."', {}, 'Glowkindle stiffens. [ROLL_REQUEST: Skill="Persuasion" DC=5 Looks="Glowkindle wavers"]');
    const pend = await getPendingRoll(sid);
    check(p3.r.status === 200 && pend?.dc === 10 && !!pend.effectKey, 'the DM\'s own Persuasion ask, in the player\'s own words, becomes a press at the engine\'s number');
    const p4 = await turn('18');
    check(p4.r.body.narrative.includes(GLOW_SECRET) && p4.sent.includes('REVEAL') && p4.system.includes('Vexmoor'), 'it wins: told to the player, and to the DM');
    check(p4.system.includes('SPEAKING NOW: Glowkindle'), 'and the voice is still Glowkindle\'s');
    const p5 = await turn('I ask Kenn whether he knew.');
    check(p5.system.includes('SPEAKING NOW: Kenn Marsh') && p5.system.includes('Vexmoor') && !p5.system.includes('Morwenna'), 'Kenn was there. His own is still locked');
    await C.enterPlace(g.campaignId, 'Well Room');
    const p6 = await turn('I ask Old Pell what is new.');
    check(!/Vexmoor|Zanth/.test(p6.system + p6.sent), 'Old Pell was not there: not in the prompt, not in the history');
    await C.enterPlace(g.campaignId, HOME);

    const f1 = await turn('I look for trouble.', {}, 'A thug steps in. [COMBAT_START: Enemies="Thug (HP 11, AC 11, ATK +2, DMG 1d6, DEX 0)"]');
    check(f1.r.status === 200, 'a fight starts');
    const search = await server.post(`/api/dm-session/${sid}/message`, { action: 'I search.', sceneIntent: { kind: 'search' } });
    check(/Not while a fight is running|Settle the roll/.test(search.body.narrative), 'no pressing or searching in a fight');
    await turn('12');
    for (let n = 0; n < 3; n++) await turn('I hold my ground and end my turn.');
    const fights = await dbAll("SELECT user_message, system_prompt FROM ai_call_log WHERE session_id = ? AND call_purpose = 'combat_npc_turn'", [sid]);
    const cutTo = (c) => (/Sera/.test(c.user_message) ? c.system_prompt.includes('SPEAKING NOW: TEST_CK Sera') && !/Sister Gerri/.test(c.system_prompt) : !/Vexmoor|Sister Gerri|avoids the subject/.test(c.system_prompt));
    check(fights.length > 0 && fights.every((c) => c.system_prompt.includes('They know what is in this record') && cutTo(c)), `each NPC's turn in a fight is cut to what they know (${fights.map((c) => (/Sera/.test(c.user_message) ? 'companion' : 'enemy'))})`);
    const ended = await server.post(`/api/dm-session/${sid}/end`, {});
    const records = await dbAll("SELECT call_purpose, system_prompt, user_message, conversation_history FROM ai_call_log WHERE session_id = ? AND call_purpose IN ('dm_session_analysis', 'chronicle_extraction', 'dm_session_notes_extract', 'dm_session_npc_extract', 'dm_session_memory_extract')", [sid]);
    check(ended.status === 200 && records.length > 0 && records.every((c) => !/Vexmoor|Zanth|Brannoch/.test(JSON.stringify(c))), `what was not for everybody goes into no lasting record (${records.map((c) => c.call_purpose).join(', ')})`);
    const all = await dbAll('SELECT * FROM ai_call_log');
    check(!JSON.stringify(all).includes('Morwenna') && !JSON.stringify(all).includes('Quillane'), `a locked payload is in none of ${all.length} logged calls: DM, people, companions, records`);
    for (const t of (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((x) => x.name)) {
      if (t !== 'campaign_secrets' && (await dbAll(`SELECT * FROM ${t}`)).some((row) => JSON.stringify(row).includes('Morwenna') && Number(row.campaign_id ?? g.campaignId) === Number(g.campaignId))) check(false, `a locked payload is in ${t}`);
    }
    check(true, 'and in no table but campaign_secrets');
  }

  group('11. The lock');
  {
    const g = await campaign('TEST_CK_LOCK');
    const id = Number((await g.secret('Glowkindle')).id);
    check(await P.unlock(g.campaignId, 999999) === false && await P.unlock(g.campaignId + 1, id) === false && Object.keys(await P.revealedTexts(g.campaignId, [id])).length === 0, 'the wrong secret or the wrong campaign opens nothing');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const root = path.resolve(import.meta.dirname, '..', 'server');
    const readers = [];
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js') && !p.includes('migrations') && /payload_json/.test(fs.readFileSync(p, 'utf8'))) readers.push(e.name); } };
    walk(root);
    check(readers.sort().join() === 'campaignBuildService.js,campaignPayloadService.js,campaignThreadService.js', `one module reads a payload's text; the build writes it, and the threads read its date (${readers})`);
    const bad = await g.block('Glowkindle');
    await dbRun("UPDATE campaign_facts SET audience = 'flagged' WHERE campaign_id = ? AND kind = 'secret'", [g.campaignId]);
    check(await g.block('Glowkindle') === bad, 'even a flag set by mistake opens nothing: the lock is on the payload itself');
  }

  group('12. Campaigns built before this job');
  {
    const g = await campaign('TEST_CK_OLD');
    const before = await dbAll('SELECT id, payload_json FROM campaign_secrets WHERE campaign_id = ? ORDER BY id', [g.campaignId]);
    await dbRun('DELETE FROM fact_knowers WHERE campaign_id = ?', [g.campaignId]);
    await dbRun('DELETE FROM campaign_facts WHERE campaign_id = ?', [g.campaignId]);
    await dbRun('UPDATE campaign_secrets SET mask_topic = NULL, mask_behavior = NULL, npc_id = NULL, evidence_json = NULL, confess_json = NULL, deathbed = 0 WHERE campaign_id = ?', [g.campaignId]);
    const tx = await db.transaction('write');
    await migration.up(tx);
    await migration.up(tx);
    await tx.commit();
    const after = await dbAll('SELECT * FROM campaign_secrets WHERE campaign_id = ? ORDER BY id', [g.campaignId]);
    check(JSON.stringify(after.map((s) => [s.id, s.payload_json])) === JSON.stringify(before.map((s) => [s.id, s.payload_json])), 'payloads are unchanged');
    check(after.every((s) => s.mask_topic && s.mask_behavior && s.npc_id && s.state === 'locked' && M.maskSpill({ topic: s.mask_topic, behavior: s.mask_behavior }, safeParse(s.payload_json, {}).secret.text).length < 2), `each has a mask made by rule (${after.map((s) => s.mask_topic)})`);
    const kenn = await g.secretFact('Kenn Marsh');
    check(kenn.knowers.has(g.npc['Tomas Reed']) && kenn.knowers.has(g.npc['Kenn Marsh']) && (await K.factsOf(g.campaignId)).filter((x) => x.secretId === kenn.secretId && x.kind === 'secret').length === 1, 'who knows it is carried over, once');
    const block = await g.block();
    check(/avoids the subject of/.test(block) && leaks(block).length === 0 && block.includes('gnome brewer'), 'and it plays');
  }

  group('13. The next chapter, and the end of a campaign');
  {
    const g = await campaign('TEST_CK_NEXT');
    const q = await dbGet("SELECT * FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [g.campaignId]);
    await C.acceptQuest(g.campaignId, q.id);
    await dbRun("UPDATE chapter_places SET cleared = 1, entered = 1 WHERE campaign_id = ? AND name = 'Beer Cellar'", [g.campaignId]);
    await C.enterPlace(g.campaignId, HOME);
    check((await g.secret('Glowkindle')).state === 'revealed', 'the job is done and Glowkindle has confessed');
    await dbRun("UPDATE open_threads SET earliest_chapter = 2 WHERE campaign_id = ? AND kind = 'secret'", [g.campaignId]);
    const { ask, requests } = stubAsk();
    const on = await C.advanceChapter(g.campaignId, { fill: (job) => fillChapter({ ...job, ask }) });
    check(on.success && leaks(requests).length === 0, `chapter 2 is built, and no call was sent a secret, told or kept (${on.reason || ''})`);
    const two = await dbAll('SELECT * FROM chapter_people WHERE chapter_id = ?', [(await C.currentChapter(g.campaignId)).id]);
    const kenn = two.find((p) => p.name === 'Kenn Marsh');
    const block = await g.block();
    check(leaks(block).filter((c) => !['Vexmoor', 'Zanth'].includes(c)).length === 0 && (!kenn || block.includes('Kenn Marsh avoids the subject of the cellar keys')), `whoever comes back brings their mask (${kenn ? 'Kenn is back' : 'Kenn is not'})`);
    check(await deleteCampaign(g.campaignId) && (await dbAll('SELECT id FROM campaign_facts WHERE campaign_id = ?', [g.campaignId])).length === 0 && (await dbAll('SELECT fact_id FROM fact_knowers WHERE campaign_id = ?', [g.campaignId])).length === 0, 'everything goes with its campaign');
  }
} catch (e) {
  failed++;
  console.log(`  ✗ crashed: ${e.stack}`);
} finally {
  try { await server?.close(); } catch { /* closing */ }
  try { restoreLlm(); } catch { /* none installed */ }
  const left = await purgeFixtures(made);
  check(left === 0, `no test characters are left behind (${left})`);
  await dbRun("DELETE FROM npcs WHERE name LIKE 'TEST_CK%'").catch(() => {});
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

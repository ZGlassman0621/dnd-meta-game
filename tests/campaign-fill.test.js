/**
 * Campaign fill (docs/pm/campaign-fill/BRIEF.md): the planner model writes a
 * chapter's pieces. Every sense failure by name, the repair policy, the circuit
 * breaker, the telemetry, and secrets kept out of every prompt, page and log.
 * The model is stubbed throughout; the live check is `npm run test:campaign-fill`.
 * The test characters are invented.
 *
 * Run: npm test campaign-fill
 */
import fs from 'node:fs';
import express from 'express';
import { once } from 'node:events';
import { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture } from './helpers/llmHarness.js';
import { purgeFixtures } from './helpers/purgeFixtures.js';

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);

await initDatabase();
const { rollCampaignSkeleton } = await import('../server/services/campaignBuilder/skeleton.js');
const { templateChapterPieces } = await import('../server/services/campaignBuilder/templates.js');
const { validateChapter } = await import('../server/services/campaignBuilder/validators.js');
const Sense = await import('../server/services/campaignBuilder/senseChecks.js');
const Plan = await import('../server/services/campaignBuilder/fillPlan.js');
const { APPROACH_METHODS, CHECK_NAMES, monsterByKey } = await import('../server/services/campaignBuilder/catalogs.js');
const { BREAKER_SHARE, TEMPERATURE, fillChapter, fillSummary } = await import('../server/services/campaignFillService.js');
const { buildCampaign, prepareCampaign, templateFill, tripped } = await import('../server/services/campaignBuildService.js');
const C = await import('../server/services/campaignChapterService.js');
const { BREWERY } = await import('../server/data/campaignOutlines/brewery.js');
const { VISION_KEY, visionOutline } = await import('../server/data/campaignOutlines/vision.js');
const { getAllCampaigns, deleteCampaign } = await import('../server/services/campaignService.js');
const { default: campaignRoutes } = await import('../server/routes/campaign.js');
const { default: currentPlayer } = await import('../server/middleware/currentPlayer.js');

// ── A model that always answers the schema it was given ────────────────────
let counter = 0;
/** A word nobody else has used: no two answers share one. */
function word() {
  let n = ++counter * 7919;
  let s = 'q';
  for (let i = 0; i < 5; i++) { s += 'bcdfghjkmn'[n % 10] + 'aiou'[n % 4]; n = Math.floor(n / 7) + 13 * i; }
  return `${s}${'abcdefghij'[counter % 10]}${'klmnopqrst'[Math.floor(counter / 10) % 10]}${'bdfhjlnprt'[Math.floor(counter / 100) % 10]}`;
}
function answer(schema, key = '') {
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'integer') return schema.minimum ?? 1;
  if (schema.type === 'array') return Array.from({ length: schema.minItems || 0 }, () => answer(schema.items, key));
  if (schema.type === 'object') return Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, answer(v, k.startsWith('about ') ? k : key)]));
  const about = key.startsWith('about ') && key !== 'about themself' ? `${key.slice(6)} ` : '';
  return `${about}${word()} ${word()}.`;
}
/** A stub planner. `edit(value, request, n)` may change the nth reply; `raw` replaces its text. */
function stubAsk(edit = () => undefined) {
  const requests = [];
  const ask = async (request) => {
    requests.push(request);
    const value = answer(request.schema);
    const changed = edit(value, request, requests.length);
    return { text: typeof changed === 'string' ? changed : JSON.stringify(changed ?? value), ms: 5, promptTokens: 10, outputTokens: 20, stop: 'stop' };
  };
  return { ask, requests };
}

const base = { levelRange: { min: 1, max: 2 }, year: 1374, region: 'Test Vale' };
const OUTLINE = {
  chapters: {
    1: {
      counts: { sideQuests: 1, people: 4, places: 4 },
      people: [{ role: 'patron', agendaTier: 'minor' }, { role: 'rival', agendaTier: 'surface' }, { role: 'guide', agendaTier: 'significant' }, { role: 'merchant', agendaTier: 'surface' }],
      places: [{ type: 'town' }, { type: 'dungeon' }, { type: 'inn' }, { type: 'cave' }],
    },
  },
};
const STYLE = { tone: 'mysterious', premise: 'A bell rings under the lake.', pinnedFacts: [] };
function fresh(seed = 'fill-1') {
  const skeleton = rollCampaignSkeleton({ ...base, seed, partySize: 1, outline: OUTLINE });
  const chapter = skeleton.chapters[0];
  const ctx = { skeleton, chapter: 1, campaign: base };
  const pieces = templateChapterPieces(ctx);
  return { skeleton, chapter, ctx, pieces, startId: chapter.places[0].id, style: STYLE, seed };
}
async function run(edit, seed) {
  const job = fresh(seed);
  const { ask, requests } = stubAsk(edit);
  const out = await fillChapter({ ...job, ask });
  return { ...job, out, requests, stat: (type, id) => out.fills.find((f) => f.slotType === type && f.slotId === id) };
}
const repairsOf = (requests, field) => requests.filter((r) => r.purpose === 'field_repair' && (!field || r.schema.properties[field]));
const codesOf = (r) => [...new Set(r.failures.map((f) => f.code))];

const made = [];
let server = null;
let http = null;
try {
  // ── Sense checks ─────────────────────────────────────────────────────────
  group('1. Purpose matches check');
  {
    const bad = (check_, purpose) => Sense.purposeProblem({ check: check_, purpose, dc: 10 });
    for (const [c, p, should] of [
      ['Acrobatics', 'Perception', 'Perception'], ['Investigation', 'Perception to notice the tripwires', 'Perception'],
      ['Insight', 'An Athletics check to hold the door', 'Athletics'], ['Arcana', 'to climb the slick wall', 'Athletics'],
      ['History', 'Sneak past the sentry', 'Stealth'], ['Perception', 'Approach the bandit without being noticed', 'Stealth'],
      ['Athletics', 'Convince Glowkindle to pay more', 'Persuasion'], ['Stealth', 'to tell whether the guide is lying', 'Insight'],
      ['Persuasion', 'Intimidate the foreman', 'Intimidation'], ['Perception', 'Insight', 'Insight'],
    ]) check(bad(c, p)?.should === should, `"${p}" rolled as ${c} is a mismatch (wants ${should})`);
    for (const [c, p] of [
      ['Perception', 'Perception to notice the tripwires'], ['Wisdom', 'Perception'], ['Athletics', 'Strength'], ['Athletics', 'to climb the slick wall'],
      ['Strength', 'Force open the gate'], ['Medicine', 'Treat exhaustion from the high-altitude climb'], ['Survival', 'Navigate the ledge path'],
      ['History', 'Recall an old legend of the nature of the ruins'], ['Stealth', 'to bypass the sentries without alerting them'], ['Arcana', 'understand the glow'],
      ['Nature', 'Nature to name the fungus'], ['Athletics', 'to climb the wall without being seen'],
    ]) check(bad(c, p) === null, `"${p}" rolled as ${c} agrees`);
    check(CHECK_NAMES.every((n) => bad(n, n) === null), 'every check agrees with its own name');
    for (const junk of [null, undefined, 5, {}, { purpose: 3, check: 'x' }, { purpose: '', check: 'Arcana' }]) check(Sense.purposeProblem(junk) === null, `junk does not throw: ${JSON.stringify(junk)}`);

    // The spike's recorded replies. Its real failures were 4, all one kind (danger
    // over the cap); for checks they carry plenty of real bare-label mistakes.
    const fills = JSON.parse(fs.readFileSync(new URL('../spike/campaign-fill/fixtures/fills.json', import.meta.url), 'utf8'));
    const checks = fills.filter((f) => f.arm === 'C' || f.arm === 'B').flatMap((f) => {
      const found = [];
      try { JSON.parse(f.text, (k, v) => { if (k === 'checks' && Array.isArray(v)) found.push(...v); return v; }); } catch { /* some fixtures hold no JSON */ }
      return found;
    });
    const flagged = checks.filter((c) => Sense.purposeProblem(c));
    check(checks.length >= 40 && flagged.length > 0 && flagged.length < checks.length / 2, `recorded spike checks: ${flagged.length} of ${checks.length} contradict themselves`);
    check(flagged.every((c) => Sense.purposeProblem({ ...c, check: Sense.purposeProblem(c).should }) === null), 'the check each calls for agrees with its purpose');
  }

  /** A chapter the stub model wrote, valid and sensible, to break one thing in. */
  const good = await run();
  const sense = (pieces) => Sense.senseCheckChapter(pieces, { ...good.ctx, premise: STYLE.premise });
  const broken = (change) => { const p = structuredClone(good.pieces); change(p); return p; };
  const only = (pieces, code, msg) => check(codesOf(sense(pieces)).join() === code, `${msg} (${codesOf(sense(pieces))})`);
  group('2. The other sense failures, each by name');
  {
    check(sense(good.pieces).pass && validateChapter(good.pieces.chapter, good.ctx, good.pieces).pass, 'the stub chapter passes every check, old and new');
    const [patron, rival, guide, merchant] = good.chapter.people;
    const holder = good.pieces.people.find((p) => p.slotId === patron.id);
    only(broken((p) => { p.places[0].checks = [{ check: 'Arcana', purpose: 'Perception', dc: 10 }]; }), 'sense.purpose_mismatch', 'a check at cross purposes');
    only(broken((p) => { p.people[0].secret.text = 'Burned the granary ledger.'; p.people[0].motivation = 'Wants the granary ledger back.'; }), 'sense.public_hints_secret', 'a motivation sharing the secret\'s words');
    only(broken((p) => { p.people[0].secret.text = 'Burned the granary ledger.'; p.places[1].description = 'A granary where a ledger lies open.'; }), 'sense.public_hints_secret', 'any public field of the chapter counts');
    check(sense(broken((p) => { p.people[0].secret.text = 'Burned the granary ledger.'; p.people[1].motivation = 'Owns a granary.'; })).pass, `one shared word is not a hint (threshold ${Sense.HINT_WORDS})`);
    check(sense(broken((p) => { const n = good.chapter.names.slice(0, 3).map((x) => x.name).join(' '); p.people[0].secret.text = `Owes money to ${n}.`; p.people[1].motivation = `Likes ${n}.`; })).pass, 'names of the chapter do not count');
    check(sense(broken((p) => { p.people[0].secret.text = '[template] Burned the granary ledger.'; p.people[0].motivation = 'Wants the granary ledger back.'; })).pass, 'a template secret says nothing to hint at');
    only(broken((p) => { p.people[0].secret.text = 'Burned the granary ledger.'; p.people[0].mask = { topic: 'the granary', behavior: 'Burns red at the ledger.' }; }), 'sense.mask_hints_secret', 'a mask sharing two words with its payload');
    check(sense(broken((p) => { p.people[0].secret.text = 'Burned the granary ledger.'; p.people[0].mask = { topic: 'the granary', behavior: 'Looks away.' }; })).pass, 'a mask may share one: its subject');
    for (const text of ['Only Glowkindle knows why.', 'Keeps a secret from the town.', 'Is hiding from the law.', 'Pretends to be poor.', 'Nobody knows what drives them.', 'Secretly wants out.']) {
      only(broken((p) => { p.people[1].motivation = text; }), 'sense.public_hints_secret', `"${text}" in a motivation`);
    }
    only(broken((p) => { p.people[3].facts[0].text += ' They keep a dark secret, people say: a secretive sort.'; }), 'sense.public_hints_secret', 'a fact that says they have a secret');
    only(broken((p) => { p.people[3].facts[0].text += ' Carries a heavy blade and a heavier secret.'; }), 'sense.public_hints_secret', 'however it is put (seen live)');
    check(sense(broken((p) => { p.people[3].facts[0].text += ' The mill has a secret door that hides the stairs.'; })).pass, 'a fact may mention a secret door');
    const r = sense(broken((p) => { p.people[0].secret.text = 'Burned the granary ledger with lamp oil.'; p.people[0].motivation = 'Wants the granary ledger back.'; }));
    const f = r.failures[0];
    check(f.repair.slotId === holder.slotId && f.repair.field === 'secret' && f.path === 'motivation', 'it names the public field, and asks for the secret to be written again');
    check(!f.message.includes('lamp') && !f.message.includes('Burned') && f.words.length === 2, 'and tells only the words the public field already uses');

    only(broken((p) => { p.people[2].motivation = 'Wants to reopen the flooded silver mine before winter comes.'; p.people[3].motivation = 'Hopes the flooded silver mine will reopen before winter.'; p.people[2].facts.forEach((x) => { x.text = x.text.split(' ').slice(0, -2).join(' ') || 'Known.'; }); p.people[3].facts.forEach((x) => { x.text = x.text.split(' ').slice(0, -2).join(' ') || 'Known.'; }); }), 'sense.people_too_similar', 'two people who want the same thing');
    check(sense(broken((p) => { p.people[2].motivation = p.people[3].motivation = '[template] Looks after their own interests.'; })).pass, 'two template motivations are not called similar');
    only(broken((p) => { p.quests[1].approaches[1].method = p.quests[1].approaches[0].method; }), 'sense.approach_methods_repeat', 'two approaches by the same method');
    check(APPROACH_METHODS.join() === 'violence,deceit,stealth,negotiation,trade,investigation,magic,aid', 'the eight methods');

    const strip = (p, name) => JSON.parse(JSON.stringify(p).replaceAll(name, 'somebody'));
    const nameOf = (slot) => good.chapter.names.find((n) => n.id === slot.nameId).name;
    const lonely = [patron, rival, guide, merchant].find((s) => !good.pieces.quests.some((q) => q.giverId === s.id));
    const noName = strip(good.pieces, nameOf(lonely));
    check(sense(noName).failures.some((x) => x.code === 'sense.dead_slot' && x.slotId === lonely.id), 'a person nobody mentions is a dead slot');
    const spare = good.chapter.places.find((l) => !good.pieces.people.some((p) => p.placeId === l.id) && !good.pieces.quests.some((q) => q.placeId === l.id));
    check(!!spare && sense(strip(good.pieces, nameOf(spare))).failures.some((x) => x.code === 'sense.dead_slot' && x.slotId === spare.id), 'so is a place');
    only(broken((p) => { p.quests[1].giverId = 'nobody'; }), 'sense.dead_slot', 'so is a side quest nobody gives');
    check(sense(broken((p) => { p.quests[1].giverId = 'nobody'; p.people[0].facts[0].text += ` Talks of ${p.quests[1].title}`; })).pass, 'unless somebody speaks of it');
    check(!sense(broken((p) => { p.people.forEach((x) => { x.facts = []; }); p.quests.forEach((q) => { q.giverId = patron.id; }); })).pass, 'the chapter\'s own id lists save nobody');

    const late = (text) => Sense.senseCheckChapter(broken((p) => { p.places[0].description = text; }), { ...good.ctx, premise: STYLE.premise, dead: ['Marta Vell'] });
    check(codesOf(late('Marta Vell keeps the gate here.')).join() === 'sense.dead_as_living' && codesOf(late('Marta keeps the gate here.')).join() === 'sense.dead_as_living', 'a dead person spoken of as living, by whole or first name');
    check(late('The grave of Marta Vell is here.').pass && late('Everybody mourns Marta.').pass && late('A smartart of a place.').pass, 'but the dead may be mourned, and a longer word is not a name');
    check(Sense.senseCheckChapter(broken((p) => { p.places[0].description = 'Marta Vell keeps the gate here.'; }), { ...good.ctx, premise: STYLE.premise }).pass, 'and with nobody dead it says nothing');
    const prose = Sense.proseHashes('A long low room of black oak standing on forty pilings above the fen.');
    const worded = (text) => Sense.senseCheckChapter(broken((p) => { p.places[0].description = text; }), { ...good.ctx, premise: STYLE.premise, prose });
    check(codesOf(worded('It is a long, low room of black oak standing on forty piling.')).join() === 'sense.document_prose' && worded('A black oak room on pilings.').pass, 'eight words in a row of the source document are its wording; fewer are not');

    const made_ = new Set(['sense.purpose_mismatch', 'sense.public_hints_secret', 'sense.people_too_similar', 'sense.approach_methods_repeat', 'sense.dead_slot', 'sense.document_prose', 'sense.dead_as_living', 'sense.mask_hints_secret']);
    check(Object.keys(Sense.SENSE_FAILURES).every((c) => made_.has(c)) && made_.size === Object.keys(Sense.SENSE_FAILURES).length, `all ${made_.size} sense failures are produced here`);
    for (const junk of [null, undefined, {}, { people: 5, quests: 'x', places: [null] }, { people: [null, {}], quests: [{}], places: [{}], chapter: 3 }]) {
      let r2 = null;
      try { r2 = Sense.senseCheckChapter(junk, good.ctx); } catch (e) { console.log(e.message); }
      check(r2 && !r2.pass, `junk pieces fail without throwing: ${JSON.stringify(junk)}`);
    }
    check(!Sense.senseCheckChapter(good.pieces, {}).pass, 'no skeleton, no pass');
  }

  // ── The calls ────────────────────────────────────────────────────────────
  group('3. Grouped calls, and what they carry');
  {
    const { requests, out, chapter, pieces } = good;
    check(requests.map((r) => r.purpose).join() === 'group_chapter,group_place,group_person,group_quest,group_mask,group_secret', `six grouped calls in order (${requests.length})`);
    check(out.fills.every((f) => f.source === 'model' && !f.templated.length) && out.templatedShare === 0 && !out.leftover.length, 'nothing fell back to a template');
    check(!JSON.stringify(pieces).includes('[template]') && pieces.people.every((p) => p.template === undefined), 'and no template text or flag is left');
    const props = JSON.stringify(requests.map((r) => r.schema));
    for (const field of ['agendaTier', 'nameId', 'reward', 'tier', 'refusable', 'year', 'region', 'levelBand', 'earliestChapter', 'knowledgeFlags', 'resolution', 'defeatOutcomes', 'slotId', 'secretSlotId', 'goldEach', 'exit']) {
      check(!props.includes(`"${field}":`), `the model is never asked for ${field}`);
    }
    const [c, l, p, q, m, s] = requests;
    check(requests.every((r) => r.user.includes(STYLE.premise) && r.user.includes('Test Vale') && r.user.includes('1374') && r.user.includes('NAMES IN USE')), 'every call carries the style card');
    const people = chapter.people.map((x) => ({ slot: x, name: chapter.names.find((n) => n.id === x.nameId).name }));
    check(people.every(({ slot, name }) => p.user.split('\n').some((line) => line.includes(name) && line.includes(slot.gender === 'female' ? 'she/her' : 'he/him') && line.includes(slot.role))), 'each person comes with species, pronouns and role');
    check(requests.slice(0, 4).every((r) => !/secret|agenda|significant/i.test(r.user + r.system)), 'no call before the last says anyone has a secret');
    check(Object.keys(m.schema.properties).length === chapter.secrets.length && !/secret|agenda|significant/i.test(m.user + m.system), 'masks are asked for after everything else public, before any secret exists');
    check(chapter.secrets.every((x) => s.user.includes(pieces.people.find((z) => z.slotId === x.holderId).mask.topic)), 'each secret is written to fit its mask');
    check(JSON.stringify(s.schema).includes('knownTo') && Object.keys(s.schema.properties).length === chapter.secrets.length, 'secrets are asked for last, alone, for their holders only');
    check(!c.user.includes('[template]') && !q.user.includes('[template]'), 'template text is never shown to the model');
    check(q.user.includes(pieces.people[0].motivation.slice(0, 20)) && !q.user.includes(pieces.people[0].facts[0].text), 'a written sibling is one clause, not its record');
    check(pieces.places.filter((x) => x.dangers.length).every((x) => q.user.includes(x.dangers.map((d) => `${d.count} ${d.monster}`).join(', '))), 'whoever writes a quest is told what waits at its place');
    check(requests.every((r) => Number.isInteger(r.seed)) && new Set(requests.map((r) => r.seed)).size === 6, 'each call has its own seed');
    check((await run()).requests.map((r) => r.seed).join() === requests.map((r) => r.seed).join(), 'the same build seed gives the same call seeds');
    check((await run(undefined, 'fill-2')).requests[0].seed !== requests[0].seed, 'and another gives others');
    const start = chapter.places[0].id;
    check(!l.schema.properties[start].properties.dangers && l.schema.properties[chapter.places[1].id].properties.dangers.minItems === 1, 'no monsters where the party starts; a dungeon must have some');
    const mainId = chapter.quests[0].id;
    check(q.schema.properties[mainId].properties.placeId.enum.every((id) => ['dungeon', 'cave'].includes(chapter.places.find((x) => x.id === id).type)), 'the main quest is at a dangerous place');
    check(!q.schema.properties[chapter.quests[1].id].properties.placeId.enum.includes(start), 'no quest is where the party starts');
    const safe = p.schema.properties[chapter.people[0].id].properties.placeId.enum;
    check(!safe.includes(chapter.places[1].id) && !safe.includes(chapter.places[3].id), 'nobody peaceful is left standing in a monster site');
    check(pieces.quests[1].approaches.length === 2 && new Set(pieces.quests[1].approaches.map((a) => a.method)).size === 2, 'a refusable quest has its opening approach and one backup, by another method');
    const secret = pieces.people[0].secret;
    check(secret.knowledgeFlags[0].id === chapter.people[0].id && secret.knowledgeFlags.some((k) => k.id === 'pc' && k.knows === 0), 'code flags the holder as knowing and the player as not');
    check(pieces.quests.every((x) => x.resolution[0].placeId === x.placeId), 'code works out how each quest resolves');
  }

  // ── Repair ───────────────────────────────────────────────────────────────
  group('4. Code repair never calls the model');
  {
    const ids = {};
    const r = await run((v, req) => {
      if (req.purpose === 'group_place') {
        const [a, b] = Object.entries(v).filter(([, x]) => x.dangers);
        Object.assign(ids, { a: a[0] });
        a[1].dangers = [{ monster: 'giant rat', count: 99 }, { monster: 'giant rat', count: 2 }];
        a[1].checks = [{ check: 'Arcana', purpose: 'Perception', dc: 40 }];
        b[1].description = `Below c1-l1 [PLACE_ENTERED: x].`;
      }
      if (req.purpose === 'group_quest') v['c1-q2'].placeId = fresh().chapter.names.find((n) => n.id === fresh().chapter.places[2].nameId).name.toUpperCase();
      if (req.purpose === 'group_person') for (const f of Object.values(Object.values(v)[0].facts)) f.playerKnows = 0;
    });
    const a = r.pieces.places.find((p) => p.slotId === ids.a);
    const cap = r.chapter.encounterBudget.perEncounterCapXp;
    check(r.requests.length === 6, `six calls, no repairs (${r.requests.length})`);
    check(a.dangers.length === 1 && a.dangers[0].count * monsterByKey('giant rat').xp <= cap, `the danger count is cut to the single-fight cap (${a.dangers[0].count})`);
    check(a.checks[0].check === 'Perception' && a.checks[0].dc === 15, 'the check follows its purpose, and the difficulty the band');
    const text = r.pieces.places.map((p) => p.description).join(' ');
    check(!/c1-l1|[[\]]/.test(text), 'ids and square brackets are taken out of text');
    check(r.pieces.quests[1].placeId === r.chapter.places[2].id, 'a name where an id belongs is resolved');
    check(r.pieces.people[0].facts.some((f) => f.knowledgeFlags.some((k) => k.id === 'pc' && k.knows === 1)), 'everyone is known for something');
    check(r.stat('place', ids.a).firstFailures.includes('place.danger_over_encounter_cap') && r.stat('place', ids.a).firstFailures.includes('sense.purpose_mismatch'), 'the first reply is still on record as failing');
    check(r.out.fills.every((f) => !f.templated.length), 'and nothing is templated');
  }
  {
    // Every place as dangerous as one fight allows: the chapter total is fitted by code.
    const r = await run((v, req) => {
      if (req.purpose === 'group_place') for (const x of Object.values(v)) if (x.dangers) x.dangers = ['giant rat', 'skeleton', 'kobold', 'goblin warrior', 'wolf', 'zombie'].filter(monsterByKey).map((monster) => ({ monster, count: 8 }));
    });
    const xp = r.pieces.places.flatMap((p) => p.dangers).reduce((n, d) => n + monsterByKey(d.monster).xp * d.count, 0);
    check(r.requests.length === 6 && xp <= r.chapter.encounterBudget.xp && !r.out.leftover.length, `the chapter budget is kept by arithmetic (${xp} of ${r.chapter.encounterBudget.xp} XP)`);
    check(r.pieces.places.filter((p) => ['dungeon', 'cave'].includes(r.chapter.places.find((s) => s.id === p.slotId).type)).every((p) => p.dangers.length), 'and no dungeon is emptied by it');
  }

  group('5. Field repair: one field, two tries, then the template for that field');
  const dupe = (a) => { a.second.method = a.first.method; return a; };
  {
    const r = await run((v, req) => { if (req.purpose === 'group_quest') dupe(v['c1-q2'].approaches); });
    const [fixReq, ...more] = repairsOf(r.requests);
    check(!more.length && Object.keys(fixReq.schema.properties).join() === 'approaches', 'one repair call, for the failing field only');
    check(fixReq.user.includes('sense.approach_methods_repeat') && fixReq.user.includes('frozen'), 'the failure is named and the rest is frozen');
    const s = r.stat('quest', 'c1-q2');
    check(s.source === 'model' && s.attempts === 2 && s.repairs.length === 1 && s.repairs[0].fixed, 'fixed on the first try');
    check(r.pieces.quests[1].title && !r.pieces.quests[1].template, 'the passing fields stand');
  }
  {
    const r = await run((v, req) => {
      if (req.purpose === 'group_quest') dupe(v['c1-q2'].approaches);
      if (req.purpose === 'field_repair') return JSON.stringify({ approaches: dupe(v.approaches) });
      return undefined;
    });
    const s = r.stat('quest', 'c1-q2');
    check(repairsOf(r.requests).length === 1, `the same failure twice in a row stops early (${repairsOf(r.requests).length} repair)`);
    check(s.templated.join() === 'approaches' && s.source === 'template' && !s.repairs[0].fixed, 'and the template takes that field');
    check(r.pieces.quests[1].approaches[0].description.startsWith('[template]') && !r.pieces.quests[1].title.startsWith('[template]'), 'that field only');
    check(r.pieces.quests[1].template === true && !r.out.leftover.length && validateChapter(r.pieces.chapter, r.ctx, r.pieces).pass, 'the piece says so, and still passes');
  }
  {
    let n = 0;
    const r = await run((v, req) => {
      if (req.purpose === 'group_quest') dupe(v['c1-q2'].approaches);
      if (req.purpose === 'field_repair') return JSON.stringify(++n === 1 ? { approaches: [] } : { approaches: dupe(v.approaches) });
      return undefined;
    });
    const s = r.stat('quest', 'c1-q2');
    check(repairsOf(r.requests).length === 2 && s.attempts === 3 && s.templated.join() === 'approaches', `different failures get both tries and no third (${repairsOf(r.requests).length})`);
    check(s.repairs.every((x) => !x.fixed), 'neither counts as fixed');
  }
  {
    const r = await run((v, req) => (req.purpose === 'group_quest' ? JSON.stringify({ 'c1-q1': v['c1-q1'] }) : undefined));
    check(r.out.fills.find((f) => f.slotId === 'c1-q2').firstFailures.includes('quest.missing_field') && r.stat('quest', 'c1-q1').firstFailures.length === 0, 'a slot left out of a reply is repaired, field by field; its neighbour is untouched');
    check(repairsOf(r.requests).length > 3 && !r.out.leftover.length && r.out.templatedShare === 0, `and comes back whole (${repairsOf(r.requests).length} repairs)`);
  }
  {
    const r = await run((v, req) => (req.purpose === 'group_place' ? 'not json {' : undefined));
    const asked = r.requests.filter((x) => x.purpose === 'group_place').length;
    check(asked === 2 && r.out.fills.filter((f) => f.slotType === 'place').every((f) => f.source === 'template' && f.failures.includes('fill.reply_unreadable')), `a reply that cannot be read is asked for once more, then templated (${asked})`);
    check(r.pieces.people[0].motivation && !r.pieces.people[0].motivation.startsWith('[template]'), 'the other groups are unaffected');
  }
  {
    const r = await run(() => 'not json {');
    check(!r.out.leftover.length && r.out.fills.every((f) => f.source === 'template') && r.out.mainQuestTemplated, 'a model that never answers leaves a whole template chapter, which is still valid');
  }
  {
    let first = true;
    const r = await run((v, req) => { if (req.purpose === 'group_place' && first) { first = false; return 'not json {'; } return undefined; });
    check(r.out.templatedShare === 0 && r.stat('place', 'c1-l1').attempts === 2, 'a second reply that reads is used');
  }
  {
    const name = (id) => Plan.slotName(fresh().chapter, id);
    let target = null;
    const r = await run((v, req) => {
      if (req.purpose !== 'group_person') return;
      // The writer asked to name the cave leaves it out.
      for (const x of Object.values(v)) for (const [k, f] of Object.entries(x.facts)) if (k === `about ${name('c1-l4')}`) { f.text = 'Says little.'; target = k; }
    });
    const reqs = repairsOf(r.requests, 'facts');
    check(target && reqs.length === 1 && reqs[0].user.includes(`nobody else mentions ${name('c1-l4')}`), 'a dead slot is put right by whoever was asked to name it');
    check(!r.out.leftover.length && r.pieces.people.some((p) => p.facts.some((f) => f.text.includes(name('c1-l4')))), 'and is alive again');
    const worse = await run((v, req) => {
      const mute = (facts) => { for (const [k, f] of Object.entries(facts)) if (k === `about ${name('c1-l4')}`) f.text = 'Says little.'; };
      if (req.purpose === 'group_person') Object.values(v).forEach((x) => mute(x.facts));
      if (req.purpose === 'field_repair' && v.facts) mute(v.facts);
      return undefined;
    });
    const mutes = worse.out.fills.filter((f) => f.templated.includes('facts'));
    check(mutes.length === 1 && !worse.out.leftover.length && worse.pieces.people.find((p) => p.slotId === mutes[0].slotId).facts[0].text.includes(name('c1-l4')), 'a writer who never does gets the template, which names it');
  }
  {
    const r = await run((v, req) => {
      if (req.purpose === 'group_person') { v['c1-p3'].motivation = 'Wants to reopen the flooded silver mine before winter.'; v['c1-p4'].motivation = 'Wants to reopen the flooded silver mine before winter.'; for (const id of ['c1-p3', 'c1-p4']) for (const [k, f] of Object.entries(v[id].facts)) f.text = `${k.slice(6)}.`; }
    });
    const reqs = repairsOf(r.requests, 'motivation');
    check(reqs.length === 1 && reqs[0].user.includes('too close to c1-p3') && !r.out.leftover.length, 'the second of two twins is written again');
  }
  {
    const SECRET = 'Burned the granary ledger with lamp oil at midnight.';
    const r = await run((v, req) => {
      if (req.purpose === 'group_person') v['c1-p1'].motivation = 'Wants the granary ledger found.';
      if (req.purpose === 'group_secret') v['c1-p1'].secret.text = SECRET;
    });
    const reqs = repairsOf(r.requests, 'secret');
    check(reqs.length === 1 && r.pieces.people[0].secret.text !== SECRET && r.pieces.people[0].motivation === 'Wants the granary ledger found.', 'a secret that overlaps public text is the one rewritten');
    check(r.requests.every((x) => !/midnight|lamp oil|Burned/.test(x.user + x.system)), 'and its text is in no prompt, not even its own repair');
  }
  {
    const r = await run((v, req) => { if (req.purpose === 'group_person') v['c1-p1'].motivation = 'Only Marta knows what they want.'; });
    const reqs = repairsOf(r.requests, 'motivation');
    check(reqs.length === 1 && !reqs[0].user.includes('agendaTier') && !r.out.leftover.length, 'a motivation that hints is rewritten, by a call that does not know who holds a secret');
  }
  {
    const s = fillSummary(good.out.fills, good.out.calls);
    check(s.types.person.slots === 4 && s.types.person.firstPass === 4 && s.types.place.templated === 0 && s.calls === 6 && s.ms === 30 && s.outputTokens === 120, 'the telemetry adds up');
  }

  // ── Outlines ─────────────────────────────────────────────────────────────
  group('6. What an outline fixes is left alone');
  {
    const { ask, requests } = stubAsk();
    const [p] = await prepareCampaign({ outline: BREWERY, year: 1374, region: 'R', seed: 'out', fill: (job) => fillChapter({ ...job, ask }) });
    const [plain] = await prepareCampaign({ outline: BREWERY, year: 1374, region: 'R', seed: 'out', fill: templateFill });
    check(!requests.some((r) => r.purpose === 'group_place'), 'the brewery\'s places are not asked for');
    check(JSON.stringify(p.pieces.places) === JSON.stringify(plain.pieces.places), 'nor changed');
    const main = p.pieces.quests[0];
    check(main.title === 'The Beer Cellar' && main.reward.goldEach === 25 && main.resolution.length === 2 && main.beginning.startsWith('Glowkindle offers 25 gold'), 'the cellar job is the outline\'s');
    check(!main.refusalBranch.startsWith('[template]') && main.approaches.length === 2, 'what the outline left to a template, the model writes');
    const glow = p.pieces.people.find((x) => x.slotId === p.chapter.people[0].id);
    check(glow.facts[0].text.startsWith('A gnome brewer') && !glow.motivation.startsWith('[template]'), 'Glowkindle keeps his facts and gains a motivation');
    check(p.pieces.chapter.title === 'A Most Potent Brew' && !p.pieces.chapter.clock.steps[0].consequence.startsWith('[template]'), 'the clock\'s consequences are written');
    check(requests.some((r) => r.user.includes('ALREADY FIXED') && r.user.includes('25 gold')) && requests.every((r) => r.user.includes('gnome') || r.purpose === 'group_place'), 'the model is told what is fixed, and that he is a gnome');
    const v = visionOutline({ name: 'N', description: 'x'.repeat(3000), starting_location: 'Waterdeep' }, { level: 20 });
    check(v.levelRange.min === 20 && v.levelRange.max === 20 && v.premise.length < 1700 && v.premise.includes('Waterdeep'), 'a from-the-description outline: capped, and one chapter');
    check(visionOutline({ name: 'N' }, {}).levelRange.min === 1 && visionOutline({ name: 'N' }, {}).premise.includes('"N"'), 'with nothing written it still has a premise');
  }

  // ── The build ────────────────────────────────────────────────────────────
  async function fixture(prefix) {
    const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
    await dbRun("UPDATE characters SET level = 1, ability_scores = ?, inventory = '[]' WHERE id = ?", [JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }), f.characterId]);
    await dbRun('DELETE FROM dm_sessions WHERE id = ?', [f.sessionId]);
    made.push(f);
    return f;
  }
  const build = (f, extra) => buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed: `${f.campaignId}-s`, ...extra });
  const rows = async (t, f) => Number((await dbGet(`SELECT COUNT(*) AS n FROM ${t} WHERE campaign_id = ?`, [f.campaignId])).n);
  const caught = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
  const state = (f) => dbGet('SELECT * FROM campaigns WHERE id = ?', [f.campaignId]);
  // The outlined main quest has three open fields; making approaches fail forever templates it.
  const spoil = (when) => {
    let round = 0;
    return async (job) => {
      round++;
      const { ask } = stubAsk((v, req) => {
        if (!when(round)) return undefined;
        if (req.purpose === 'group_quest') for (const q of Object.values(v)) dupe(q.approaches);
        if (req.purpose === 'field_repair' && v.approaches) return JSON.stringify({ approaches: dupe(v.approaches) });
        return undefined;
      });
      return fillChapter({ ...job, ask });
    };
  };

  group('7. The circuit breaker');
  {
    const f = await fixture('TEST_CF_ONCE');
    await build(f, { fill: spoil((n) => n === 1) });
    const c = await state(f);
    check(c.build_state === 'ready' && c.build_seed === `${f.campaignId}-s-r2`, 'a templated main quest re-rolls the chapter once, with a new seed');
    check(new Set((await dbAll('SELECT build_seed FROM campaign_fill_log WHERE campaign_id = ?', [f.campaignId])).map((r) => r.build_seed)).size === 2, 'both rolls are in the telemetry');
    check(await rows('campaign_chapters', f) === 1, 'only the second is seeded');

    const g = await fixture('TEST_CF_TWICE');
    const e = await caught(() => build(g, { fill: spoil(() => true) }));
    const gc = await state(g);
    check(e?.code === 'fill_mostly_templates' && gc.build_state === 'failed' && /fell back to templates, twice/.test(gc.build_error), 'a second time, the build fails loud');
    check(await rows('campaign_chapters', g) === 0 && await rows('campaign_secrets', g) === 0 && !(await C.playGate(g.campaignId)).open, 'nothing is seeded and Play stays shut');
    check(await rows('campaign_fill_log', g) > 0, 'its telemetry is kept');

    check(tripped({ templatedShare: BREAKER_SHARE + 0.01, mainQuestTemplated: false }) && !tripped({ templatedShare: BREAKER_SHARE, mainQuestTemplated: false }), 'more than 20% of slots trips it; exactly 20% does not');
    check(tripped({ templatedShare: 0.01, mainQuestTemplated: true }) && !tripped(null), 'a templated main quest trips it on its own');
    const many = await run((v, req) => (req.purpose === 'group_place' ? 'nope' : undefined));
    check(many.out.templatedShare > BREAKER_SHARE && tripped(many.out) && !many.out.mainQuestTemplated, `a whole group on templates trips it (${many.out.templatedShare.toFixed(2)})`);

    const h = await fixture('TEST_CF_SENSE');
    const bad = await caught(() => build(h, { fill: async (job) => {
      const out = await fillChapter({ ...job, ask: stubAsk().ask });
      job.pieces.people[1].motivation = 'Only Marta knows their secret.';
      return out;
    } }));
    check(bad?.code === 'chapter_senseless' && (await state(h)).build_state === 'failed' && await rows('campaign_chapters', h) === 0, 'a chapter that fails a sense check is never seeded');
  }

  group('8. The real planner call, through the real route');
  const llm = installLlmStub({ strict: false, fallback: 'The road is quiet.' });
  server = await startTurnServer();
  const app = express();
  app.use(express.json());
  app.use(currentPlayer);
  app.use('/api/campaign', campaignRoutes);
  http = app.listen(0);
  await once(http, 'listening');
  const baseUrl = `http://127.0.0.1:${http.address().port}`;
  const call = async (method, path, body) => {
    const r = await fetch(baseUrl + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const CANARY = 'CANARYSECRET';
  const planner = (c) => {
    if (!c.body.format) return 'The road is quiet.';
    const v = answer(c.body.format);
    JSON.stringify(v, (k, x) => { if (k === 'secret' && x?.text) x.text = `${CANARY} ${x.text}`; return x; });
    return JSON.stringify(v);
  };
  const script = (n) => { for (let i = 0; i < n; i++) llm.reply(planner); };
  {
    const choices = (await call('GET', '/api/campaign/outlines')).body;
    check(choices.some((o) => o.key === 'brewery') && choices.some((o) => o.key === VISION_KEY), 'New Campaign offers the brewery and the player\'s own description');
    for (const [prefix, outline] of [['TEST_CF_BREW', 'brewery'], ['TEST_CF_VISION', VISION_KEY]]) {
      const f = await fixture(prefix);
      await dbRun("UPDATE campaigns SET description = 'A lighthouse has gone dark and the keeper is missing.', tone = 'gritty', region = 'Sword Coast' WHERE id = ?", [f.campaignId]);
      const before = llm.calls.length;
      script(outline === 'brewery' ? 5 : 6);
      const r = await call('POST', `/api/campaign/${f.campaignId}/build`, { character_id: f.characterId, outline });
      const calls = llm.calls.slice(before);
      check(r.status === 201 && (await state(f)).build_state === 'ready' && (await C.playGate(f.campaignId)).open, `${outline}: builds, seeds and opens Play (${r.status} ${r.body?.error || ''})`);
      check(calls.length === (outline === 'brewery' ? 5 : 6) && calls.every((c) => c.body.format && c.body.think === false && c.body.options.num_ctx === 65536 && c.body.options.temperature === TEMPERATURE && Number.isInteger(c.body.options.seed) && c.body.options.num_predict > 0), 'every call: schema, thinking off, context size, temperature, seed');
      if (outline === VISION_KEY) check(calls.every((c) => c.lastUserMessage.includes('lighthouse has gone dark') && c.lastUserMessage.includes('gritty')), 'the description and the tone are in every call');
      const log = await dbAll('SELECT * FROM campaign_fill_log WHERE campaign_id = ?', [f.campaignId]);
      const callRows = log.filter((x) => x.kind === 'call');
      check(callRows.length === calls.length && callRows.every((x) => x.seed && x.temperature === TEMPERATURE && x.num_ctx === 65536 && x.model && x.ms !== null && x.prompt_tokens === 100), 'each call is in the telemetry with its settings');
      check(log.some((x) => x.kind === 'fill' && x.slot_type === 'person' && x.source === 'model' && x.attempts === 1), 'and each slot with its attempts and source');
      const secrets = await dbAll('SELECT payload_json FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId]);
      check(secrets.length > 0 && secrets.every((x) => x.payload_json.includes(CANARY)), `${secrets.length} secrets are stored, each with the canary`);
      const aiLog = await dbAll('SELECT * FROM ai_call_log WHERE campaign_id = ?', [f.campaignId]);
      check(aiLog.length === calls.length && aiLog.every((x) => x.call_purpose === 'campaign_fill' && safeParse(x.metadata, {}).role === 'planner' && x.response_text === '[reply withheld: campaign fill]'), 'the AI call log has the prompts, the planner role, and no reply');
      for (const t of (await dbAll("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((x) => x.name)) {
        if (t !== 'campaign_secrets' && JSON.stringify(await dbAll(`SELECT * FROM ${t}`)).includes(CANARY)) check(false, `the canary is in ${t}`);
      }
      check(!JSON.stringify(calls.map((c) => [c.system, c.messages])).includes(CANARY), 'the canary is in no prompt, and in no table but campaign_secrets');
      const people = await dbAll('SELECT p.*, n.motivation AS npc_motivation, n.secret FROM chapter_people p JOIN npcs n ON n.id = p.npc_id WHERE p.campaign_id = ?', [f.campaignId]);
      const holders = new Set((await dbAll('SELECT person_slot_id AS id FROM campaign_secrets WHERE campaign_id = ?', [f.campaignId])).map((x) => x.id));
      check(people.every((p) => p.npc_motivation === null && p.secret === null && !!p.motivation) && people.some((p) => holders.has(p.slot_id)) && secrets.every((x) => Object.keys(safeParse(x.payload_json, {})).join() === 'secret'), 'no NPC row has a motive; everybody\'s motivation is on their chapter row, and only the secret is in quarantine');

      // Play it.
      const s = await server.post('/api/dm-session/start', { characterId: f.characterId });
      await server.post(`/api/dm-session/${s.body.sessionId}/message`, { action: 'I look around.' });
      const sess = await dbGet('SELECT * FROM dm_sessions WHERE id = ?', [s.body.sessionId]);
      const prompt = safeParse(sess.messages, [])[0].content;
      const fact = safeParse(people.find((p) => safeParse(p.public_facts_json, []).some((x) => !x.startsWith('A gnome') && !x.startsWith('He pays')))?.public_facts_json, [])[0];
      check(s.status === 200 && fact && prompt.includes(fact), 'what people are known for reaches the DM');
      check(people.every((p) => prompt.includes(`Wants: ${p.motivation}`)), 'and what every one of them wants, secret or no secret');
      check(!prompt.slice(prompt.indexOf(C.CHAPTER_OPEN), prompt.indexOf(C.CHAPTER_CLOSE)).includes('[template]'), 'and the chapter block holds no template text');
      check(!JSON.stringify(sess).includes(CANARY) && !JSON.stringify(llm.calls.map((c) => [c.system, c.messages])).includes(CANARY), 'the canary is in no session and no DM call');
      const view = await call('GET', `/api/campaign/${f.campaignId}/chapter`);
      check(view.status === 200 && !JSON.stringify(view.body).includes(CANARY), 'nor on the chapter page');

      const q = await dbGet('SELECT * FROM chapter_quests WHERE campaign_id = ? AND refusable = 1 ORDER BY id LIMIT 1', [f.campaignId]);
      if (q) {
        const ways = (await dbAll('SELECT * FROM quest_approaches WHERE chapter_quest_id = ? ORDER BY id', [q.id]));
        check(ways.length === 2 && new Set(ways.map((w) => w.method)).size === 2, 'a refusable quest is seeded with two written approaches');
        const before2 = llm.calls.length;
        const d1 = await C.declineQuest(f.campaignId, q.id);
        check(d1.freshApproach === ways[1].description && llm.calls.length === before2, 'refusing it brings the written backup at once, with no call');
        script(1);
        const d2 = await C.declineQuest(f.campaignId, q.id);
        const third = (await dbAll('SELECT * FROM quest_approaches WHERE chapter_quest_id = ? ORDER BY id', [q.id]))[2];
        check(llm.calls.length === before2 + 1 && third.description === d2.freshApproach && !ways.some((w) => w.method === third.method) && !third.description.startsWith('[template]'), 'the second refusal has a third written by the planner, by a method not yet refused');
        const d3 = await C.declineQuest(f.campaignId, q.id);
        check(d3.state === 'refused' && d3.freshApproach === null && Number((await dbGet('SELECT COUNT(*) AS n FROM quest_approaches WHERE chapter_quest_id = ?', [q.id])).n) === 3, 'the third refusal is still the last');
      } else check(true, 'no refusable quest was rolled');
    }
  }

  group('9. A model that cannot be reached fails the build; it is never a template');
  {
    restoreLlm();
    installLlmStub({ ollamaDown: true });
    const f = await fixture('TEST_CF_DOWN');
    const r = await call('POST', `/api/campaign/${f.campaignId}/build`, { character_id: f.characterId, outline: 'brewery' });
    const c = await state(f);
    check(r.status === 503 && r.body.code === 'LOCAL_MODEL_UNAVAILABLE' && /can't be reached/.test(r.body.error) && !/ollama/i.test(r.body.error), `the player is told plainly that the Dungeon Master can't be reached (${r.status})`);
    check(c.build_state === 'failed' && await rows('campaign_chapters', f) === 0, 'and the build is failed, with no chapter');
    restoreLlm();
    installLlmStub({ strict: false, fallback: 'The road is quiet.' });
    const again = await fillChapter({ ...fresh(), ask: stubAsk().ask });
    check(again.templatedShare === 0, 'building again later works');
    const gone = made.find((m) => m.campaignId === f.campaignId);
    await dbRun("INSERT INTO campaign_fill_log (campaign_id, build_seed, chapter, kind, slot_type) VALUES (?, 's', 1, 'fill', 'place')", [gone.campaignId]);
    check(await deleteCampaign(gone.campaignId) && await rows('campaign_fill_log', f) === 0, 'deleting a campaign takes its telemetry with it');
    check(Array.isArray(await getAllCampaigns(null)), 'campaign listing still answers');
  }
} catch (e) {
  failed++;
  console.log(`  ✗ threw: ${e.stack}`);
} finally {
  restoreLlm();
  if (server) await server.close();
  if (http) await new Promise((r) => { http.close(r); http.closeAllConnections?.(); });
  const left = await purgeFixtures(made);
  check(left === 0, `every test character is removed (${left} left)`);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

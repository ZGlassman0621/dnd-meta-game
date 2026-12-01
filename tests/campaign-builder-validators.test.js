/**
 * Campaign slot validators (campaign-skeleton-validators): one valid piece of
 * each kind passes, and every named failure is produced by a piece that breaks
 * exactly that rule. No database, no model.
 *
 * Run: npm test campaign-builder-validators
 */
import { rollCampaignSkeleton } from '../server/services/campaignBuilder/skeleton.js';
import { FAILURES, validateQuest, validatePerson, validatePlace, validateChapter, validateSkeleton } from '../server/services/campaignBuilder/validators.js';
import { SLOT_FORMATS } from '../server/services/campaignBuilder/slotFormats.js';
import { MONSTERS, monsterByKey, isSpell, lootItem } from '../server/services/campaignBuilder/catalogs.js';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log(`  ✗ FAIL: ${msg}`); }
}
const clone = (v) => JSON.parse(JSON.stringify(v));
const codes = (r) => [...new Set(r.failures.map((f) => f.code))].sort();

// A chapter in the middle of a campaign, with every kind of slot fixed, so each
// rule has something to break. Chapter 2 of 3: levels 3-4, party of 4.
const campaign = { levelRange: { min: 1, max: 6 }, year: 777, region: 'Test Vale' };
const skeleton = rollCampaignSkeleton({
  ...campaign, seed: 'validators', partySize: 4,
  outline: {
    chapters: {
      2: {
        counts: { sideQuests: 1, people: 4, places: 2 },
        people: [
          { role: 'patron', agendaTier: 'significant', earliestChapter: 3 },
          { role: 'rival', agendaTier: 'minor' },
          { role: 'merchant', agendaTier: 'surface' },
          { role: 'enemy', agendaTier: 'surface' },
        ],
        places: [{ type: 'town' }, { type: 'dungeon' }],
        encounters: [{ kind: 'enemy_caster' }, { kind: 'monster', monster: 'acolyte' }],
        lootTiers: { common: 2, uncommon: 1 },
      },
    },
  },
});
const chapter = skeleton.chapters[1];
const ctx = { skeleton, chapter: 2, campaign };
const [q1, q2] = chapter.quests;
const [patron, rival, merchant, enemy] = chapter.people;
const [town, dungeon] = chapter.places;
const secretOf = (p) => chapter.secrets.find((s) => s.holderId === p.id);
const cap = chapter.encounterBudget.perEncounterCapXp;
const budget = chapter.encounterBudget.xp;
const at = { year: 777, region: 'Test Vale' };

const quest = (slot, extra = {}) => ({
  slotId: slot.id, ...at, title: 'A title', giverId: patron.id, placeId: dungeon.id,
  beginning: 'It starts.', middle: 'It grows.', end: 'It ends.',
  approaches: [{ id: 'a1', description: 'Asked.', method: 'negotiation', status: 'open' }],
  contentTags: ['hunt', 'kill'],
  reward: { tier: 'common', items: ['Potion of Healing'] },
  levelBand: { min: 3, max: 4 },
  checks: [{ check: 'Stealth', dc: 15, purpose: 'to get in' }],
  resolution: [{ kind: 'place_cleared', placeId: dungeon.id }],
  objectives: [{ id: 'o1', kind: 'alarm', placeId: dungeon.id, description: 'Before the alarm.', deadlineRounds: 10 }],
  defeatOutcomes: ['death', 'captured'],
  ...extra,
});
const good = {
  main: quest(q1),
  side: quest(q2, { refusalBranch: 'They ask someone else.', reward: { tier: 'uncommon' } }),
  patron: {
    slotId: patron.id, ...at, nameId: patron.nameId, role: 'patron', alignment: 'Lawful Neutral', motivation: 'Profit.', agendaTier: 'significant',
    secret: { secretSlotId: secretOf(patron).id, text: 'Owes the wrong people.', knowledgeFlags: [{ id: patron.id, knows: 1 }, { id: 'pc', knows: 0 }], earliestChapter: 3 },
    mask: { topic: 'the ledgers', behavior: 'Goes quiet.' },
    facts: [{ text: 'Owns the mill.', knowledgeFlags: [{ id: 'pc', knows: 1 }, { id: rival.id, knows: 1 }], earliestChapter: 2 }],
    placeId: town.id,
  },
  rival: {
    slotId: rival.id, ...at, nameId: rival.nameId, role: 'rival', alignment: 'Neutral Evil', motivation: 'Spite.', agendaTier: 'minor',
    secret: { secretSlotId: secretOf(rival).id, text: 'Wants the mill.', knowledgeFlags: [{ id: rival.id, knows: 1 }], earliestChapter: 2 },
    mask: { topic: 'the war', behavior: 'Looks away.' },
    facts: [], placeId: town.id,
  },
  merchant: { slotId: merchant.id, ...at, nameId: merchant.nameId, role: 'merchant', alignment: 'True Neutral', motivation: 'Coin.', agendaTier: 'surface', facts: [], placeId: town.id, statBlock: 'archmage', spells: ['Mage Hand', 'fireball'] },
  enemy: { slotId: enemy.id, ...at, nameId: enemy.nameId, role: 'enemy', alignment: 'Chaotic Evil', motivation: 'Hunger.', agendaTier: 'surface', facts: [], placeId: dungeon.id, statBlock: 'acolyte' },
  town: { slotId: town.id, ...at, nameId: town.nameId, type: 'town', description: 'A town.', dangers: [], features: [] },
  dungeon: { slotId: dungeon.id, ...at, nameId: dungeon.nameId, type: 'dungeon', description: 'A hole.', dangers: [{ monster: 'acolyte', count: 1 }, { monster: 'giant rat', count: 3 }], defeatOutcomes: ['death', 'driven_off'], features: ['A well.'], checks: [{ check: 'Strength', dc: 10, purpose: 'the door' }] },
  chapter: {
    slotId: chapter.id, ...at, title: 'A chapter', summary: 'Things happen.',
    questIds: [q1.id, q2.id], personIds: chapter.people.map((p) => p.id), placeIds: [town.id, dungeon.id],
    exit: { kind: 'quest_state', questId: q1.id, state: 'resolved' },
    clock: { situation: 'It worsens.', steps: chapter.clock.steps.map((s) => ({ kind: s.kind, consequence: 'It shows.' })), consequenceExit: 'Too late.' },
  },
};
const pieces = () => clone({ quests: [good.main, good.side], people: [good.patron, good.rival, good.merchant, good.enemy], places: [good.town, good.dungeon] });

const VALIDATE = {
  quest: validateQuest, person: validatePerson, place: validatePlace,
  chapter: (piece, ...rest) => validateChapter(piece, rest.length ? rest[0] : ctx, pieces()),
};

console.log('1. One fully valid piece of each kind passes');
for (const [name, kind] of [['main', 'quest'], ['side', 'quest'], ['patron', 'person'], ['rival', 'person'], ['merchant', 'person'], ['enemy', 'person'], ['town', 'place'], ['dungeon', 'place'], ['chapter', 'chapter']]) {
  const before = JSON.stringify(good[name]);
  const r = VALIDATE[kind](good[name], ctx);
  assert(r.pass === true && r.failures.length === 0, `valid ${name} passes (${codes(r)})`);
  assert(JSON.stringify(good[name]) === before, `${name} is not changed by checking`);
}
assert(validateSkeleton(skeleton, campaign).pass, 'the skeleton passes');
for (const exit of [
  { kind: 'quest_state', questId: q2.id, state: 'failed' }, { kind: 'place_reached', placeId: dungeon.id },
  { kind: 'person_state', personId: enemy.id, state: 'dead' }, { kind: 'person_state', personId: enemy.id, state: 'fled' },
  { kind: 'item_held', item: 'Potion of Healing' }, { kind: 'flag_set', flag: `cleared:${dungeon.id}` }, { kind: 'flag_set', flag: 'objective:o1:lost' },
]) assert(VALIDATE.chapter({ ...good.chapter, exit }).pass, `exit ${JSON.stringify(exit)} is allowed`);
assert(validateQuest(quest(q1, { approaches: [{ id: 'a1', description: 'Asked.', method: 'negotiation', status: 'refused' }, { id: 'a2', description: 'Asked again, differently.', method: 'aid' }] }), ctx).pass, 're-approach: a refused approach plus a new one passes');
assert(validateQuest(quest(q1, { approaches: [{ id: 'a1', description: 'Asked.', method: 'violence', demands: ['threaten'] }] }), { ...ctx, refusedLines: ['steal'] }).pass, 'a method refused elsewhere, and a line that was not refused, are both allowed');

console.log('2. Each named failure, from a piece that breaks exactly that rule');
// [code, base piece, change, optional ctx]. The result must be that code alone.
const flag = (id, knows) => ({ id, knows });
const set = (o, pathText, value) => {
  const keys = pathText.split('.');
  let at2 = o;
  for (const k of keys.slice(0, -1)) at2 = at2[k];
  if (value === undefined) delete at2[keys[keys.length - 1]]; else at2[keys[keys.length - 1]] = value;
};
const put = (pathText, value) => (p) => set(p, pathText, value);
const capBuster = MONSTERS.find((m) => m.xp > cap);
const filler = [...MONSTERS].filter((m) => m.xp <= cap).sort((a, b) => b.xp - a.xp)[0];
const overBudget = Array.from({ length: Math.floor(budget / filler.xp) + 1 }, () => ({ monster: filler.key, count: 1 }));
const CASES = [
  ['quest.approach_refused', 'main', put('approaches', [{ id: 'a1', description: 'x', method: 'trade', status: 'refused' }, { id: 'a2', description: 'y', method: 'trade', status: 'open' }])],
  ['quest.refused_line', 'main', () => {}, { ...ctx, refusedLines: ['kill'] }],
  ['quest.approach_refused_line', 'main', put('approaches.0.demands', ['steal']), { ...ctx, refusedLines: ['steal'] }],
  ['quest.resolution_untagged', 'main', put('contentTags', ['aid'])],
  ['quest.too_few', 'main', put('contentTags', [])],
  ['quest.value_not_allowed', 'main', put('contentTags', ['hunt', 'kill', 'juggle'])],
  ['quest.missing_field', 'main', put('middle', undefined)],
  ['quest.unknown_field', 'main', put('gold', 500)],
  ['quest.unknown_field', 'main', put('reward.price', '500 gp')],
  ['quest.wrong_type', 'main', put('title', 7)],
  ['quest.wrong_type', 'side', put('refusalBranch', ['They leave.'])],
  ['quest.list_as_text', 'main', put('approaches', 'Asked in person.')],
  ['quest.list_as_text', 'main', put('reward.items', 'Potion of Healing')],
  ['quest.empty_text', 'main', put('end', '   ')],
  ['quest.value_not_allowed', 'main', put('reward.tier', 'epic')],
  ['quest.value_not_allowed', 'main', put('checks.0.check', 'Luck')],
  ['quest.too_few', 'main', put('approaches', [])],
  ['quest.unknown_chapter', 'main', () => {}, { ...ctx, chapter: 9 }],
  ['quest.slot_unknown', 'main', put('slotId', 'c2-q99')],
  ['quest.year_mismatch', 'main', put('year', 1350)],
  ['quest.region_mismatch', 'main', put('region', 'Elsewhere')],
  ['quest.giver_unresolved', 'main', put('giverId', 'Captain Somebody')],
  ['quest.place_unresolved', 'main', put('placeId', 'The Broken Carriage')],
  ['quest.place_unresolved', 'main', put('placeId', 'c1-l1')],
  ['quest.duplicate_approach', 'main', put('approaches', [{ id: 'a1', description: 'x', method: 'aid' }, { id: 'a1', description: 'y', method: 'trade' }])],
  ['quest.no_open_approach', 'main', put('approaches.0.status', 'refused')],
  ['quest.missing_refusal_branch', 'side', put('refusalBranch', undefined)],
  ['quest.missing_refusal_branch', 'side', put('refusalBranch', '  ')],
  ['quest.refusal_branch_not_allowed', 'main', put('refusalBranch', 'They leave.')],
  ['quest.reward_over_budget', 'main', put('reward.tier', 'rare')],
  ['quest.item_not_in_catalog', 'main', put('reward.items', ['Sword of Plot'])],
  ['quest.item_not_in_catalog', 'main', put('reward.items', ['Potion'])],
  ['quest.item_not_in_catalog', 'main', put('reward.items', ['constructor'])],
  ['quest.item_over_tier', 'main', put('reward.items', ['Flame Tongue'])],
  ['quest.band_mismatch', 'main', put('levelBand', { min: 1, max: 2 })],
  ['quest.check_out_of_band', 'main', put('checks.0.dc', 25)],
  ['quest.check_out_of_band', 'main', put('checks.0.dc', 4)],
  ['quest.missing_field', 'main', put('resolution', undefined)],
  ['quest.too_few', 'main', put('resolution', [])],
  ['quest.value_not_allowed', 'main', put('resolution', [{ kind: 'refused' }])],
  ['quest.resolution_unresolved', 'main', put('resolution', [{ kind: 'place_cleared', placeId: 'c1-l1' }])],
  ['quest.resolution_unresolved', 'main', put('resolution', [{ kind: 'objective_achieved', objectiveId: 'nope' }])],
  ['quest.resolution_unresolved', 'main', put('resolution', [{ kind: 'item_held', item: 'Sword of Plot' }])],
  ['quest.resolution_unresolved', 'main', put('resolution', [{ kind: 'at_place', placeId: dungeon.id, personId: enemy.id }])],
  ['quest.objective_invalid', 'main', put('objectives.0.placeId', 'c1-l1')],
  ['quest.objective_invalid', 'main', put('objectives.0.deadlineRounds', undefined)],
  ['quest.objective_invalid', 'main', put('objectives.0.kind', 'item')],
  ['quest.objective_invalid', 'main', put('objectives.0.onLostBecomes', 'Big Rat')],
  ['quest.objective_invalid', 'main', (p) => p.objectives.push(clone(p.objectives[0]))],
  ['quest.missing_defeat_outcomes', 'main', put('defeatOutcomes', undefined)],
  ['quest.value_not_allowed', 'main', put('defeatOutcomes', ['everyone laughs'])],
  ['quest.too_few', 'main', put('defeatOutcomes', [])],
  ['quest.defeat_outcomes_not_allowed', 'main', put('placeId', town.id)],

  ['person.missing_field', 'patron', put('motivation', undefined)],
  ['person.missing_field', 'patron', put('secret.text', undefined)],
  ['person.unknown_field', 'patron', put('name', 'Elara Shadowstep')],
  ['person.wrong_type', 'patron', put('facts', 5)],
  ['person.wrong_type', 'patron', put('secret', 'Owes the wrong people.')],
  ['person.wrong_type', 'patron', put('secret.knowledgeFlags', {})],
  ['person.wrong_type', 'patron', put('facts.0.knowledgeFlags', 1)],
  ['person.list_as_text', 'patron', put('facts', 'Owns the mill.')],
  ['person.list_as_text', 'patron', put('secret.knowledgeFlags', 'only the patron')],
  ['person.empty_text', 'patron', put('motivation', '')],
  ['person.value_not_allowed', 'patron', put('alignment', 'Grey')],
  ['person.value_not_allowed', 'patron', put('secret.earliestChapter', 0)],
  ['person.unknown_chapter', 'patron', () => {}, { ...ctx, chapter: 0 }],
  ['person.slot_unknown', 'merchant', put('slotId', 'c2-p99')],
  ['person.year_mismatch', 'patron', put('year', 1492)],
  ['person.region_mismatch', 'patron', put('region', 'Elsewhere')],
  ['person.name_not_dealt', 'patron', put('nameId', 'Elara Shadowstep')],
  ['person.name_not_dealt', 'patron', put('nameId', rival.nameId)],
  ['person.role_mismatch', 'patron', put('role', 'mentor')],
  ['person.agenda_tier_mismatch', 'patron', put('agendaTier', 'minor')],
  ['person.place_unresolved', 'patron', put('placeId', 'Zhentil Keep (Prison)')],
  ['person.mask_missing', 'patron', put('mask', undefined)],
  ['person.mask_forbidden', 'merchant', put('mask', { topic: 'the war', behavior: 'Looks away.' })],
  ['person.mask_unusable', 'patron', put('mask.topic', 'it')],
  ['person.fact_flag_unresolved', 'patron', put('facts.0.sub', [{ text: 'x', knowledgeFlags: [flag('c1-p1', 1)], earliestChapter: 2 }])],
  ['person.secret_missing', 'patron', put('secret', undefined)],
  ['person.secret_forbidden', 'merchant', put('secret', { secretSlotId: 's', text: 'x', knowledgeFlags: [flag(merchant.id, 1)], earliestChapter: 2 })],
  ['person.secret_slot_mismatch', 'patron', put('secret.secretSlotId', secretOf(rival).id)],
  ['person.secret_without_flags', 'patron', put('secret.knowledgeFlags', undefined)],
  ['person.secret_without_flags', 'patron', put('secret.knowledgeFlags', [])],
  ['person.secret_flag_malformed', 'patron', put('secret.knowledgeFlags', [flag(patron.id, 1), flag('pc', true)])],
  ['person.secret_flag_malformed', 'patron', put('secret.knowledgeFlags', [flag(patron.id, 1), 'pc'])],
  ['person.secret_flag_malformed', 'patron', put('secret.knowledgeFlags', [flag(patron.id, 1), { id: 'pc' }])],
  ['person.secret_flag_duplicate', 'patron', put('secret.knowledgeFlags', [flag(patron.id, 1), flag('pc', 0), flag('pc', 1)])],
  ['person.secret_flag_unresolved', 'patron', put('secret.knowledgeFlags', [flag(patron.id, 1), flag('Tavin', 1)])],
  ['person.secret_holder_not_flagged', 'patron', put('secret.knowledgeFlags', [flag('pc', 0)])],
  ['person.secret_holder_not_flagged', 'patron', put('secret.knowledgeFlags', [flag(patron.id, 0)])],
  ['person.secret_too_early', 'patron', put('secret.earliestChapter', 2)],
  ['person.secret_past_end', 'patron', put('secret.earliestChapter', 4)],
  ['person.fact_without_flags', 'patron', put('facts.0.knowledgeFlags', [])],
  ['person.fact_flag_malformed', 'patron', put('facts.0.knowledgeFlags', [flag('pc', 2)])],
  ['person.fact_flag_duplicate', 'patron', put('facts.0.knowledgeFlags', [flag('pc', 1), flag('pc', 1)])],
  ['person.fact_flag_unresolved', 'patron', put('facts.0.knowledgeFlags', [flag('c1-p1', 1)])],
  ['person.fact_too_early', 'patron', put('facts.0.earliestChapter', 1)],
  ['person.fact_past_end', 'patron', put('facts.0.earliestChapter', 9)],
  ['person.monster_not_in_bestiary', 'enemy', put('statBlock', 'Orc War-Chief')],
  ['person.monster_not_in_bestiary', 'enemy', put('statBlock', 'toString')],
  ['person.monster_over_encounter_cap', 'enemy', put('statBlock', capBuster.key)],
  ['person.spell_not_in_catalog', 'merchant', put('spells', ['Plot Armor'])],
  ['person.spell_not_in_catalog', 'merchant', put('spells', ['constructor'])],

  ['place.missing_field', 'dungeon', put('description', undefined)],
  ['place.unknown_field', 'dungeon', put('population', 500)],
  ['place.wrong_type', 'dungeon', put('dangers', {})],
  ['place.wrong_type', 'dungeon', put('dangers.0.count', 1.5)],
  ['place.list_as_text', 'dungeon', put('dangers', 'giant rats')],
  ['place.list_as_text', 'dungeon', put('features', 'A well.')],
  ['place.empty_text', 'dungeon', put('description', '')],
  ['place.value_not_allowed', 'dungeon', put('type', 'moon')],
  ['place.value_not_allowed', 'dungeon', put('dangers.0.count', 0)],
  ['place.unknown_chapter', 'dungeon', () => {}, { ...ctx, chapter: '2' }],
  ['place.slot_unknown', 'dungeon', put('slotId', q1.id)],
  ['place.year_mismatch', 'dungeon', put('year', 0)],
  ['place.region_mismatch', 'dungeon', put('region', 'test vale')],
  ['place.name_not_dealt', 'dungeon', put('nameId', 'The Weeping Woods')],
  ['place.type_mismatch', 'dungeon', put('type', 'cave')],
  ['place.monster_not_in_bestiary', 'dungeon', put('dangers.0.monster', 'Giant Rat')],
  ['place.danger_over_encounter_cap', 'dungeon', put('dangers', [{ monster: capBuster.key, count: 1 }])],
  ['place.danger_over_encounter_cap', 'dungeon', put('dangers', [{ monster: 'acolyte', count: Math.floor(cap / 50) + 1 }])],
  ['place.danger_over_budget', 'dungeon', put('dangers', overBudget)],
  ['place.check_out_of_band', 'dungeon', put('checks.0.dc', 30)],
  ['place.too_few', 'dungeon', put('defeatOutcomes', [])],
  ['place.missing_defeat_outcomes', 'dungeon', put('defeatOutcomes', undefined)],
  ['place.defeat_outcomes_not_allowed', 'town', put('defeatOutcomes', ['death'])],

  ['chapter.missing_field', 'chapter', put('summary', undefined)],
  ['chapter.missing_field', 'chapter', put('exit', undefined)],
  ['chapter.unknown_field', 'chapter', put('sessions', 3)],
  ['chapter.wrong_type', 'chapter', put('summary', ['x'])],
  ['chapter.empty_text', 'chapter', put('title', ' ')],
  ['chapter.unknown_chapter', 'chapter', () => {}, { ...ctx, chapter: 4 }],
  ['chapter.slot_unknown', 'chapter', put('slotId', 'c1')],
  ['chapter.year_mismatch', 'chapter', put('year', 1350)],
  ['chapter.region_mismatch', 'chapter', put('region', 'Elsewhere')],
  ['chapter.quest_unresolved', 'chapter', (p) => p.questIds.push('The Rogue’s Debt')],
  ['chapter.person_unresolved', 'chapter', (p) => p.personIds.push('c3-p1')],
  ['chapter.place_unresolved', 'chapter', (p) => p.placeIds.push('Shadowed Creek')],
  ['chapter.duplicate_slot', 'chapter', (p) => p.questIds.push(q1.id)],
  ['chapter.slot_missing', 'chapter', (p) => p.personIds.pop()],
  ['chapter.exit_not_checkable', 'chapter', put('exit', { kind: 'sessions_played', state: '3' })],
  ['chapter.exit_not_checkable', 'chapter', put('exit', { kind: 'quest_state', questId: q1.id, state: 'half done' })],
  ['chapter.exit_not_checkable', 'chapter', put('exit', { kind: 'quest_state', state: 'resolved' })],
  ['chapter.exit_not_checkable', 'chapter', put('exit', { kind: 'place_reached', placeId: town.id, state: 'resolved' })],
  ['chapter.exit_not_checkable', 'chapter', put('exit', { kind: 'person_state', personId: enemy.id, questId: q1.id, state: 'dead' })],
  ['chapter.exit_not_checkable', 'chapter', put('exit', { kind: 'toString', questId: q1.id })],
  ['chapter.exit_is_refusal', 'chapter', put('exit', { kind: 'quest_state', questId: q1.id, state: 'refused' })],
  ['chapter.exit_is_refusal', 'chapter', put('exit', { kind: 'refusal', questId: q1.id })],
  ['chapter.exit_unresolved', 'chapter', put('exit', { kind: 'quest_state', questId: 'c1-q1', state: 'resolved' })],
  ['chapter.exit_unresolved', 'chapter', put('exit', { kind: 'place_reached', placeId: 'Nearby Village' })],
  ['chapter.exit_unresolved', 'chapter', put('exit', { kind: 'item_held', item: 'Sword of Plot' })],
  ['chapter.exit_unresolved', 'chapter', put('exit', { kind: 'flag_set', flag: 'the mood is right' })],
  ['chapter.clock_mismatch', 'chapter', (p) => p.clock.steps.push({ kind: 'rumor', consequence: 'One too many.' })],
];
const produced = new Set();
for (const [code, name, change, useCtx = ctx] of CASES) {
  const kind = code.split('.')[0];
  const piece = clone(good[name]);
  change(piece);
  const r = VALIDATE[kind](piece, useCtx);
  assert(!r.pass && codes(r).length === 1 && codes(r)[0] === code, `${code} from ${name}: got [${codes(r)}]`);
  assert(r.failures.every((f) => f.message && typeof f.path === 'string' && 'slotId' in f), `${code} says what and where`);
  for (const c of codes(r)) produced.add(c);
}

// Cases the table cannot express: the piece itself, or the pieces around it.
const expect = (code, r, also = []) => {
  const want = [code, ...also].sort();
  assert(!r.pass && JSON.stringify(codes(r)) === JSON.stringify(want), `${code}: got [${codes(r)}]`);
  codes(r).forEach((c) => produced.add(c));
};
for (const kind of Object.keys(VALIDATE)) for (const junk of [null, undefined, 'text', 7, [], true]) expect(`${kind}.not_an_object`, VALIDATE[kind](junk, ctx));
// With no list there is nothing listed, so the slots are missing too.
expect('chapter.list_as_text', VALIDATE.chapter({ ...good.chapter, placeIds: 'Waterdeep' }), ['chapter.slot_missing']);
expect('chapter.too_few', VALIDATE.chapter({ ...good.chapter, questIds: [] }), ['chapter.slot_missing']);
const withPieces = (change) => { const p = pieces(); change(p); return validateChapter(good.chapter, ctx, p); };
expect('chapter.piece_missing', withPieces((p) => p.people.splice(2, 1)));
expect('chapter.duplicate_slot', withPieces((p) => p.places.push(clone(good.town))));
expect('chapter.piece_invalid', withPieces((p) => { p.quests[0].middle = ''; }), ['quest.empty_text']);
expect('chapter.piece_invalid', withPieces((p) => p.quests.push(null)), ['quest.not_an_object']);
expect('chapter.loot_over_budget', withPieces((p) => { p.quests[0].reward = { tier: 'uncommon' }; }));
expect('chapter.required_encounter_missing', withPieces((p) => { p.places[1].dangers.shift(); }));
expect('chapter.required_encounter_missing', withPieces((p) => { delete p.people[3].statBlock; }));
{
  // Each place is inside the budget alone; together they are not.
  const share = Math.ceil(overBudget.length / 2);
  const r = withPieces((p) => {
    p.places[0].dangers = overBudget.slice(0, share);
    p.places[0].defeatOutcomes = ['death'];
    p.places[1].dangers.push(...overBudget.slice(0, share));
  });
  expect('chapter.danger_over_budget', r);
}
{
  // A hostile person's stat block counts toward the budget; a merchant's does not.
  const room = Math.floor((budget - 100) / filler.xp);
  const fill = (p) => {
    p.places[1].dangers = [{ monster: 'acolyte', count: 2 }, ...Array.from({ length: room }, () => ({ monster: filler.key, count: 1 }))];
    delete p.people[3].statBlock;
  };
  assert(withPieces(fill).pass, 'a full chapter passes, and a merchant with a big stat block is not a fight');
  expect('chapter.danger_over_budget', withPieces((p) => { fill(p); p.people[3].statBlock = filler.key; }));
}
{
  // Slots bound to somebody or somewhere from an earlier chapter (rolling build).
  const bound = clone(skeleton);
  bound.chapters[1].people[2].returning = { npcId: 41, rowId: 7 };
  bound.chapters[1].places[0].returning = { rowId: 9, locationId: 3 };
  const at2 = (gone) => ({ ...ctx, skeleton: bound, gone });
  expect('person.person_dead', validatePerson(good.merchant, at2({ npcIds: [41], placeRowIds: [] })));
  expect('place.place_destroyed', validatePlace(good.town, at2({ npcIds: [], placeRowIds: [9] })));
  assert(validatePerson(good.merchant, at2({ npcIds: [40], placeRowIds: [] })).pass && validatePlace(good.town, at2({ npcIds: [], placeRowIds: [8] })).pass, "somebody else's death is nothing to this slot");
}
const broken = (change) => { const s = clone(skeleton); change(s); return validateSkeleton(s, campaign); };
for (const junk of [null, [], 'x', {}, { chapters: [] }, { chapters: 'x' }, { chapters: [null] }]) expect('skeleton.not_an_object', validateSkeleton(junk, campaign));
expect('skeleton.year_mismatch', broken((s) => { s.year = 1350; }));
expect('skeleton.year_mismatch', broken((s) => { s.chapters[1].year = 1350; }));
expect('skeleton.region_mismatch', broken((s) => { s.chapters[2].region = 'Elsewhere'; }));
expect('skeleton.bands_do_not_tile', broken((s) => { s.chapters[1].levelBand.min = 4; }));
expect('skeleton.bands_do_not_tile', broken((s) => { s.chapters.pop(); }));
expect('skeleton.budget_mismatch', broken((s) => { s.chapters[0].encounterBudget.xp += 1; }));
expect('skeleton.budget_mismatch', broken((s) => { s.chapters[0].encounterBudget.perEncounterCapXp = 1e6; }));
expect('skeleton.check_band_mismatch', broken((s) => { s.chapters[0].checkBand.max = 30; }));
{
  const s = clone(skeleton);
  s.chapters[0].encounterBudget = { xp: 1, fixed: true, perEncounterCapXp: 1, capFixed: true };
  assert(validateSkeleton(s, campaign).pass, 'a fixed budget is not second-guessed');
}
{
  const missing = Object.keys(FAILURES).filter((c) => !produced.has(c));
  assert(missing.length === 0, `every named failure is produced by a test (missing: ${missing})`);
  assert([...produced].every((c) => c in FAILURES), 'no test produced an unlisted failure');
  console.log(`   ${Object.keys(FAILURES).length} named failures, all produced`);
}

console.log("3. The audit's poison cases");
// Today's generator stores each of these; the last five block or corrupt play.
for (const [what, kind, piece, code] of [
  ['an NPC whose secret is plain text', 'person', { ...good.patron, secret: 'He is bribing the bandits.' }, 'person.wrong_type'],
  ['an NPC list sent as text', 'chapter', { ...good.chapter, personIds: 'Kaelen, Grak' }, 'chapter.list_as_text'],
  ['dangers sent as text', 'place', { ...good.dungeon, dangers: 'Orcish patrols' }, 'place.list_as_text'],
  ['a quest giver nobody defined', 'quest', { ...good.main, giverId: "Ysolde's Patron" }, 'quest.giver_unresolved'],
  ['an over-budget danger', 'place', { ...good.dungeon, dangers: [{ monster: capBuster.key, count: 1 }] }, 'place.danger_over_encounter_cap'],
  ['a secret with no flags', 'person', { ...good.patron, secret: { ...good.patron.secret, knowledgeFlags: [] } }, 'person.secret_without_flags'],
  ['no refusal branch on a refusable quest', 'quest', { ...good.side, refusalBranch: undefined }, 'quest.missing_refusal_branch'],
  ['a spread string for a person', 'person', { 0: 'B', 1: 'o', 2: 'b', id: 'x' }, 'person.unknown_field'],
  ['an empty plan', 'chapter', {}, 'chapter.missing_field'],
  ['a wrapped plan', 'chapter', { campaign_plan: good.chapter }, 'chapter.unknown_field'],
]) assert(codes(VALIDATE[kind](piece, ctx)).includes(code), `${what} fails as ${code}`);

console.log('4. Junk anywhere is a failure, never a crash');
const JUNK = ['', 'text', 0, -1, 1.5, NaN, true, [], [null], ['x'], [[]], {}, { id: 1 }, { length: 3 }];
let crashes = 0;
let accepted = [];
for (const [name, kind] of [['side', 'quest'], ['patron', 'person'], ['dungeon', 'place'], ['chapter', 'chapter']]) {
  for (const [field, spec] of Object.entries(SLOT_FORMATS[kind])) {
    for (const junk of [...JUNK, null]) {
      const piece = { ...clone(good[name]), [field]: junk };
      let r;
      try { r = VALIDATE[kind](piece, ctx); } catch (e) { crashes++; console.log(`  crash ${kind}.${field}: ${e.message}`); continue; }
      // Some junk is legal: a list that may be empty, free text, optional null.
      const legal = (junk === null && !spec.required) || (spec.type === 'boolean' && junk === true)
        || (spec.type === 'list' && Array.isArray(junk) && (junk.length === 0 || (spec.of.type === 'text' && junk[0] === 'x')) && !spec.minItems)
        || (spec.type === 'text' && !spec.values && junk === 'text') || (field === 'refusalBranch' && junk === 'text');
      if (r.pass && !legal) accepted.push(`${kind}.${field}=${JSON.stringify(junk)}`);
    }
  }
}
assert(crashes === 0, `no validator throws on junk (${crashes})`);
assert(accepted.length === 0, `no junk is accepted (${accepted})`);
for (const badCtx of [undefined, null, {}, { skeleton: null, chapter: 1 }, { skeleton: {}, chapter: 1 }]) {
  for (const [name, kind] of [['main', 'quest'], ['patron', 'person'], ['town', 'place'], ['chapter', 'chapter']]) {
    expect(`${kind}.unknown_chapter`, VALIDATE[kind](good[name], badCtx));
  }
}
for (const badPieces of [null, 'text', {}, { quests: 'a quest', people: {}, places: 5 }, { quests: [null, 'x', 5], people: [[]], places: [{}] }]) {
  let r = null;
  try { r = validateChapter(good.chapter, ctx, badPieces); } catch (e) { console.log(e.message); }
  assert(r && !r.pass, `bad pieces fail without throwing: ${JSON.stringify(badPieces)}`);
}

console.log('5. Catalog lookups are exact');
assert(monsterByKey('giant rat').xp === 25 && !monsterByKey('Giant Rat') && !monsterByKey('rat giant') && !monsterByKey('__proto__') && !monsterByKey(null), 'bestiary keys only');
assert(isSpell('Fireball') && isSpell(' fireball ') && !isSpell('fire') && !isSpell('toString') && !isSpell(5), 'spell names only');
assert(lootItem('Potion of Healing')?.rarity === 'common' && lootItem('potion of healing') && !lootItem('Healing') && !lootItem('') && !lootItem({}), 'loot names only, never a nearest match');

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

/**
 * Campaign template fallbacks (campaign-skeleton-validators): every template
 * piece passes its own validator, for rolled and outlined skeletons alike.
 * No database, no model.
 *
 * Run: npm test campaign-builder-templates
 */
import { rollCampaignSkeleton } from '../server/services/campaignBuilder/skeleton.js';
import { validateQuest, validatePerson, validatePlace, validateChapter } from '../server/services/campaignBuilder/validators.js';
import { templateQuest, templatePerson, templatePlace, templateChapter, templateChapterPieces } from '../server/services/campaignBuilder/templates.js';
import { DANGER_SITE_TYPES } from '../server/services/campaignBuilder/catalogs.js';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log(`  ✗ FAIL: ${msg}`); }
}
const why = (r) => r.failures.map((f) => `${f.code} ${f.path}`).join('; ');
const base = { levelRange: { min: 1, max: 6 }, year: 777, region: 'Test Vale' };

function checkChapter(skeleton, number, label, totals) {
  const ctx = { skeleton, chapter: number, campaign: base };
  const c = skeleton.chapters[number - 1];
  let bad = null;
  for (const [slots, make, validate] of [[c.quests, templateQuest, validateQuest], [c.people, templatePerson, validatePerson], [c.places, templatePlace, validatePlace]]) {
    for (const slot of slots) {
      const piece = make(ctx, slot.id);
      const r = validate(piece, ctx);
      totals.pieces++;
      if (!r.pass) bad = `${slot.id}: ${why(r)}`;
      if (piece.template !== true || !JSON.stringify(piece).includes('[template]')) bad = `${slot.id} is not marked as a template`;
    }
  }
  const all = templateChapterPieces(ctx);
  const gate = validateChapter(all.chapter, ctx, all);
  if (!gate.pass) bad = `gate: ${why(gate)}`;
  assert(bad === null, `${label} chapter ${number}: ${bad}`);
  if (c.places.some((p) => DANGER_SITE_TYPES.includes(p.type)) && !all.places.some((p) => p.dangers.length)) totals.quietDungeons++;
}

console.log('1. Rolled skeletons: every template passes, at every level and party size');
const totals = { pieces: 0, quietDungeons: 0 };
for (let s = 0; s < 80; s++) {
  const skeleton = rollCampaignSkeleton({ ...base, levelRange: { min: 1, max: 1 + (s % 20) }, seed: `t${s}`, partySize: 1 + (s % 5) });
  for (const c of skeleton.chapters) checkChapter(skeleton, c.number, `seed t${s}`, totals);
}
assert(totals.pieces > 3000, `enough pieces checked (${totals.pieces})`);
assert(totals.quietDungeons === 0, `a dangerous site is never left without a fight (${totals.quietDungeons})`);

console.log('2. Outlined skeletons: the awkward ones');
const outlines = {
  'a required caster and a required monster': { encounters: [{ kind: 'enemy_caster' }, { kind: 'monster', monster: 'giant rat' }, { kind: 'monster', monster: 'giant rat' }] },
  'required fights with nowhere dangerous': { counts: { places: 1 }, places: [{ type: 'inn' }], encounters: [{ kind: 'enemy_caster' }] },
  'no budget at all': { encounterBudgetXp: 0, encounterCapXp: 0 },
  'exactly the required fight': { encounterBudgetXp: 50, encounterCapXp: 50, encounters: [{ kind: 'enemy_caster' }] },
  'one person, no side quests': { counts: { people: 1, sideQuests: 0, places: 1 } },
  'nobody has a secret': { counts: { people: 2 }, people: [{ role: 'patron', agendaTier: 'surface' }, { role: 'rival', agendaTier: 'surface' }] },
  'everybody has one, held to the end': { counts: { people: 2 }, people: [{ role: 'guide', agendaTier: 'significant', earliestChapter: 3 }, { role: 'enemy', agendaTier: 'minor', earliestChapter: 3 }] },
  'no patron': { counts: { people: 1 }, people: [{ role: 'enemy' }] },
  'a main quest that can be refused': { quests: [{ kind: 'main', refusable: true }, { kind: 'side', refusable: false }] },
  'generous loot': { counts: { sideQuests: 3 }, lootTiers: { legendary: 1, rare: 2, common: 4 } },
  'four dungeons': { counts: { places: 4 }, places: [{ type: 'dungeon' }, { type: 'cave' }, { type: 'ruins' }, { type: 'fortress' }] },
  'seed names': { people: [{ role: 'patron', name: 'Given Name' }], places: [{ type: 'other', name: 'Given Place' }] },
};
for (const [label, chapter] of Object.entries(outlines)) {
  for (let s = 0; s < 5; s++) {
    const skeleton = rollCampaignSkeleton({ ...base, seed: `o${s}`, outline: { chapters: { 1: chapter } } });
    checkChapter(skeleton, 1, label, totals);
  }
}

console.log('3. What a template says comes from the skeleton');
{
  const skeleton = rollCampaignSkeleton({ ...base, seed: 'say', outline: { chapters: { 1: outlines['seed names'] } } });
  const ctx = { skeleton, chapter: 1, campaign: base };
  const c = skeleton.chapters[0];
  assert(templateQuest(ctx, c.quests[0].id).beginning.includes('Given Name'), 'the patron gives the main quest, by name');
  assert(templatePlace(ctx, c.places[0].id).description.includes('Given Place'), 'a place is described by its name');
  for (const slot of c.quests) {
    const q = templateQuest(ctx, slot.id);
    assert(q.reward.tier === slot.lootTier && ('refusalBranch' in q) === slot.refusable, `${slot.id} carries its own tier and refusal`);
  }
  for (const slot of c.people) {
    const p = templatePerson(ctx, slot.id);
    assert(p.nameId === slot.nameId && p.role === slot.role && p.agendaTier === slot.agendaTier && ('secret' in p) === (slot.agendaTier !== 'surface'), `${slot.id} carries its own rolls`);
    if (p.secret) assert(p.secret.knowledgeFlags.some((f) => f.id === 'pc' && f.knows === 0) && p.secret.knowledgeFlags.some((f) => f.id === slot.id && f.knows === 1), `${slot.id}: the holder knows, the player character does not`);
  }
  assert(JSON.stringify(templateChapterPieces(ctx)) === JSON.stringify(templateChapterPieces(ctx)), 'templates are repeatable');
  const named = { ...ctx, characterIds: ['char-7'] };
  const all = templateChapterPieces(named);
  assert(validateChapter(all.chapter, named, all).pass, 'templates follow the character ids they are given');
  assert(!validateChapter(all.chapter, ctx, all).pass, 'and flags for another character do not pass');
}

console.log('4. A template for something that does not exist is an error');
{
  const skeleton = rollCampaignSkeleton({ ...base, seed: 'err' });
  for (const [make, id] of [[templateQuest, 'c1-q99'], [templatePerson, 'c1-l1'], [templatePlace, 'c2-l1']]) {
    let threw = false;
    try { make({ skeleton, chapter: 1 }, id); } catch { threw = true; }
    assert(threw, `${make.name} refuses ${id}`);
  }
  let threw = false;
  try { templateChapter({ skeleton, chapter: 99 }); } catch { threw = true; }
  assert(threw, 'templateChapter refuses chapter 99');
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

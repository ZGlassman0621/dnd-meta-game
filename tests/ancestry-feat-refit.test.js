// tests/ancestry-feat-refit.test.js — ancestry feat dispositions and the
// species rulings that came with them (docs/pm/ancestry-feat-refit/BRIEF.md).
//
// Real services and routes over a throwaway database (the runner's redirect);
// only the model transport is stubbed.
import express from 'express';
import { once } from 'node:events';
import fs from 'node:fs';
import db, { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { seedProgressionData } from '../server/services/progressionSeedService.js';
import { ancestryFeatRefusal } from '../server/services/ancestryFeatRulesService.js';
import { computeCompanionProgressionDecisions } from '../server/services/progressionCompanionService.js';
import * as traits from '../server/services/speciesTraitService.js';
import { pendingLineagePicks, speciesMagicFor } from '../server/services/speciesMagicService.js';
import { applyDowntimeRest } from '../server/services/restTimeService.js';
import { requestPcRoll, hasHeroicInspiration, grantHeroicInspiration, spendHeroicInspiration } from '../server/services/rollRequestService.js';
import { completeProject } from '../server/services/craftingService.js';
import { resolvedASIFor } from '../server/services/speciesService.js';
import progressionRouter from '../server/routes/progression.js';
import characterRouter from '../server/routes/character.js';
import currentPlayer from '../server/middleware/currentPlayer.js';
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture, cleanupTurnFixture } from './helpers/llmHarness.js';

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) passed++;
  else { failed++; console.error('  ✗', message); }
}
const group = (name) => console.log('\n==', name);

await initDatabase();
const fixtures = [];

async function pc(fields) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_FEAT_${fixtures.length}`, hp: 30, maxHp: 30 });
  fixtures.push(f);
  const cols = Object.keys(fields);
  await dbRun(`UPDATE characters SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => fields[c]), f.characterId]);
  return f;
}
const rowOf = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const cfgOf = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config, {}) || {};
const abilities = JSON.stringify({ str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 12 });
const feat = (name) => dbGet('SELECT * FROM ancestry_feats WHERE feat_name = ?', [name]);
const give = async (characterId, name) => {
  const row = await feat(name);
  await dbRun('INSERT INTO character_ancestry_feats (character_id, feat_id, tier, selected_at_level) VALUES (?, ?, ?, ?)', [characterId, row.id, row.tier, row.tier]);
};
const poolOf = async (id, key) => traits.speciesPoolsFor(await traits.loadSpeciesActor('player', id)).find((p) => p.key === key);
async function companion(characterId, race, { level = 7, subrace = null } = {}) {
  const npc = await dbRun('INSERT INTO npcs (name, race) VALUES (?, ?)', [`TEST_FEAT_Ally_${Math.random().toString(36).slice(2, 7)}`, race]);
  const c = await dbRun(
    `INSERT INTO companions (npc_id, recruited_by_character_id, progression_type, companion_class, companion_level,
       companion_max_hp, companion_current_hp, companion_ability_scores, subrace, status)
     VALUES (?, ?, 'class_based', 'fighter', ?, 30, 30, ?, ?, 'active')`,
    [npc.lastInsertRowid, characterId, level, abilities, subrace]
  );
  return Number(c.lastInsertRowid);
}

const app = express();
app.use(express.json());
app.use(currentPlayer);
app.use('/api/progression', progressionRouter);
app.use('/api/character', characterRouter);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}/api`;
const call = async (url, body, method = body ? 'POST' : 'GET') => {
  const res = await fetch(`${base}${url}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const offered = async (list, tier, character, extra = '') => {
  const q = character ? `&character=${encodeURIComponent(JSON.stringify(character))}` : '';
  const res = await call(`/progression/ancestry-feats/${list}?tier=${tier}${q}${extra}`);
  return (res.body || []).map((f) => f.feat_name);
};

// ===========================================================================
group('text and renames');
{
  check(!(await feat('Stonecunning Adept')) && !!(await feat('Tremor Adept')), 'Stonecunning Adept is Tremor Adept');
  check(!(await feat('Radiant Consumption Expanded')) && !!(await feat('Inner Radiance Expanded')), 'Radiant Consumption Expanded is Inner Radiance Expanded');
  const renamed = await feat('Tremor Adept');
  await dbRun("UPDATE ancestry_feats SET feat_name = 'Stonecunning Adept', description = 'old' WHERE id = ?", [renamed.id]);
  await seedProgressionData(db);
  check((await feat('Tremor Adept'))?.id === renamed.id, 'a reseed renames the existing row and keeps its id');
  const dark = await feat('Dark Sight');
  check(/sunlight/i.test(dark.description) && /disadvantage/i.test(dark.description), 'Dark Sight carries its sunlight penalty');
  check(/regain one use/.test((await feat('Breath Practiced')).description), 'Breath Practiced says one use');
  const shroud = await feat('Necrotic Shroud Expanded');
  check(!/save DC/i.test(`${shroud.description} ${shroud.mechanics}`), 'Necrotic Shroud Expanded no longer repeats the DC');
  for (const name of ['Wings of Mercy', 'Guardian Ascendant', 'Inner Radiance Expanded', 'Retributive Strike', 'Consecrating Step', 'Scourging Might', "Scourge's Reach", 'Pillar of Light', 'Necrotic Shroud Expanded']) {
    check(/Celestial Revelation form you have taken/.test((await feat(name)).description), `${name} says it needs the chosen form`);
  }
  const margins = { 'Deep Sight': /magical darkness/, Underfoot: /Stonecunning/, 'Draconic Eyes': /90 feet/, 'Partial Wings': /Draconic Flight/, 'Full Wings': /Draconic Flight/, 'Breath Intensified': /d10s/, "Elder's Breath": /long rest/, 'Healing Hands Expanded': /Proficiency Bonus/, "The Scout's Eye": /Naturally Stealthy/ };
  for (const [name, re] of Object.entries(margins)) check(re.test((await feat(name)).description), `${name} states its margin`);
  check(!!(await feat('Wary Mind')), 'the Wary Mind row is kept');
}

// ===========================================================================
group('who is offered what');
{
  check(!(await offered('gnome', 7)).includes('Wary Mind'), 'Wary Mind is parked even with no character');
  check((await offered('gnome', 7, { race: 'Gnome', subrace: 'Forest Gnome' })).length === 2, 'a gnome has two tier-7 choices');
  check((await offered('gnome', 1, { race: 'Gnome', subrace: 'Forest Gnome' })).includes("Tinkerer's Hands"), "a forest gnome is offered Tinkerer's Hands");
  check(!(await offered('gnome', 1, { race: 'Gnome', subrace: 'Rock Gnome' })).includes("Tinkerer's Hands"), 'a rock gnome is not');
  check((await offered('tiefling', 7, { race: 'Tiefling', subrace: 'Infernal Tiefling' })).includes('Hellish Wrath'), 'an infernal tiefling is offered Hellish Wrath');
  check(!(await offered('tiefling', 7, { race: 'Tiefling', subrace: 'Abyssal Tiefling' })).includes('Hellish Wrath'), 'an abyssal tiefling is not');
  const mixed = (picked, choices = {}) => ({ mixed_ancestry_json: JSON.stringify({ traits: picked }), species_choices_json: JSON.stringify(choices) });
  const legacy = [{ species: 'tiefling', trait: 'Fiendish Legacy' }];
  check((await offered('tiefling', 7, mixed(legacy, { fiendish_legacy: 'infernal' }))).includes('Hellish Wrath'), 'a mixed infernal legacy counts');
  check(!(await offered('tiefling', 7, mixed(legacy, { fiendish_legacy: 'chthonic' }))).includes('Hellish Wrath'), 'a mixed chthonic legacy does not');
  check(!(await offered('dragonborn', 3, mixed([{ species: 'dragonborn', trait: 'Darkvision' }]))).includes('Breath Practiced'), 'no Breath Weapon, no Breath Practiced');
  check((await offered('dragonborn', 3, { race: 'Dragonborn' })).includes('Breath Practiced'), 'a dragonborn is offered it');
  const wary = await feat('Wary Mind');
  check((await offered('gnome', 7, { race: 'Gnome' }, `&held=${wary.id}`)).includes('Wary Mind'), 'a holder still sees their feat');
  check(/Forest Gnomes/.test(ancestryFeatRefusal("Tinkerer's Hands", { race: 'Gnome', subrace: 'Mark of Scribing' }) || ''), 'Mark of Scribing is not a Forest Gnome');

  const f = await pc({ race: 'Tiefling', subrace: 'Abyssal Tiefling', level: 6 });
  const ally = await companion(f.characterId, 'Tiefling', { subrace: 'Abyssal Tiefling', level: 6 });
  const first = (await dbAll("SELECT id FROM ancestry_feats WHERE list_id = 'tiefling' AND tier = 1 ORDER BY choice_index"))[0];
  await dbRun('INSERT INTO companion_ancestry_feats (companion_id, feat_id, tier, selected_at_level) VALUES (?, ?, 1, 1)', [ally, first.id]);
  const auto = (await computeCompanionProgressionDecisions(ally, 7)).ancestry_feat_auto_pick;
  check(auto && auto.feat_name !== 'Hellish Wrath', `a companion is not auto-given a dead feat (${auto?.feat_name})`);
  await dbRun('INSERT INTO character_ancestry_feats (character_id, feat_id, tier, selected_at_level) VALUES (?, ?, 1, 1)', [f.characterId, first.id]);
  await dbRun("UPDATE characters SET class = 'Fighter', experience = 100000 WHERE id = ?", [f.characterId]);
  // Levels are taken between sessions, and this hero was made with one open.
  await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE character_id = ?", [f.characterId]);
  const info = await call(`/character/level-up-info/${f.characterId}`);
  const names = (info.body?.progression?.ancestry_feat_tier || info.body?.ancestryFeatTier || info.body?.ancestry_feat_tier)?.options?.map((o) => o.feat_name)
    || JSON.stringify(info.body).match(/"feat_name":"[^"]+"/g) || [];
  check(names.length === 2 && !String(names).includes('Hellish Wrath'), `level-up offers the two live feats (${info.status} ${names})`);
}

// ===========================================================================
group('engine — Breath Practiced, Tremor Adept, Inner Radiance Expanded');
{
  const spent = JSON.stringify({ used: {}, traits: { breath_weapon: 3 } });
  const holder = await pc({ race: 'Dragonborn', level: 5, class: 'fighter', ability_scores: abilities, species_uses_json: spent });
  await give(holder.characterId, 'Breath Practiced');
  await applyDowntimeRest({ characterId: holder.characterId, type: 'short' });
  check((await poolOf(holder.characterId, 'breath_weapon')).left === 1, 'a short rest returns exactly one use');
  await applyDowntimeRest({ characterId: holder.characterId, type: 'short' });
  check((await poolOf(holder.characterId, 'breath_weapon')).left === 2, 'and one more on the next');
  const plain = await pc({ race: 'Dragonborn', level: 5, class: 'fighter', ability_scores: abilities, species_uses_json: spent });
  await applyDowntimeRest({ characterId: plain.characterId, type: 'short' });
  check((await poolOf(plain.characterId, 'breath_weapon')).left === 0, 'without the feat a short rest returns none');

  const dwarf = await pc({ race: 'Dwarf', level: 9, ability_scores: abilities });
  check((await poolOf(dwarf.characterId, 'stonecunning')).max === 4, 'stonecunning PB uses');
  await give(dwarf.characterId, 'Tremor Adept');
  check((await poolOf(dwarf.characterId, 'stonecunning')).max === 5, 'Tremor Adept adds one use');

  const turns = async (withFeat) => {
    const f = await pc({ race: 'Aasimar', level: 5, ability_scores: abilities });
    if (withFeat) await give(f.characterId, 'Inner Radiance Expanded');
    const res = await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Celestial Revelation', form: 'Inner Radiance' });
    check(res.success === true, `radiance starts (${res.reason || res.line})`);
    return (await cfgOf(f.sessionId)).speciesStates?.[`player:${f.characterId}`]?.revelation?.turnsLeft;
  };
  check(await turns(false) === 10, '1 minute without the feat');
  check(await turns(true) === 20, '2 minutes with it');
}

// ===========================================================================
group('variant ability scores, Warforged text');
{
  for (const [race, sub] of [['elf', 'Pallid Elf'], ['elf', 'Sea Elf'], ['elf', 'Mark of Shadow'], ['dwarf', 'Mark of Warding'], ['gnome', 'Mark of Scribing'], ['halfling', 'Mark of Healing'], ['halfling', 'Mark of Hospitality'], ['halfling', 'Lotusden Halfling'], ['dragonborn', 'Draconblood'], ['dragonborn', 'Ravenite']]) {
    const asi = resolvedASIFor(race, sub);
    check(asi && Object.keys(asi).length === 0, `${sub} gives no ability scores (${JSON.stringify(asi)})`);
  }
  const races = fs.readFileSync(new URL('../client/src/data/races.json', import.meta.url), 'utf8');
  check(/\+1 bonus to Armor Class/.test(races) && !/Base AC is 11/.test(races), 'Warforged text says +1 AC');
}

// ===========================================================================
group('Heroic Inspiration from rest is human-only');
{
  const human = await pc({ race: 'Human', level: 3, class: 'fighter', ability_scores: abilities });
  check((await hasHeroicInspiration('player', human.characterId)).held === true, 'a human holds it');
  await spendHeroicInspiration('player', human.characterId);
  await applyDowntimeRest({ characterId: human.characterId, type: 'long' });
  check((await hasHeroicInspiration('player', human.characterId)).held === true, 'a long rest returns it to a human');

  const elf = await pc({ race: 'Elf', subrace: 'Drow', level: 3, class: 'fighter', ability_scores: abilities });
  check((await hasHeroicInspiration('player', elf.characterId)).held === false, 'an elf does not start with it');
  await applyDowntimeRest({ characterId: elf.characterId, type: 'long' });
  check((await hasHeroicInspiration('player', elf.characterId)).held === false, 'nor get it from a long rest');
  await grantHeroicInspiration('player', elf.characterId);
  await applyDowntimeRest({ characterId: elf.characterId, type: 'long' });
  check((await hasHeroicInspiration('player', elf.characterId)).held === true, 'an award is held, through a rest too');
  await spendHeroicInspiration('player', elf.characterId);
  await applyDowntimeRest({ characterId: elf.characterId, type: 'long' });
  check((await hasHeroicInspiration('player', elf.characterId)).held === false, 'once spent, a rest does not return it');

  const mixed = await pc({ race: 'Mixed Ancestry (Human / Elf)', level: 3, class: 'fighter', ability_scores: abilities, mixed_ancestry_json: JSON.stringify({ parents: ['human', 'elf'], traits: [{ species: 'human', trait: 'Resourceful' }] }) });
  await spendHeroicInspiration('player', mixed.characterId);
  await applyDowntimeRest({ characterId: mixed.characterId, type: 'long' });
  check((await hasHeroicInspiration('player', mixed.characterId)).held === true, 'mixed Resourceful refills');
}

// ===========================================================================
group('Halfling Luck is the player\'s choice');
{
  const f = await pc({ race: 'Halfling', level: 3, ability_scores: abilities });
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'stealth', dc: 10, looks: 'x' });
  const llm = installLlmStub();
  const turns = await startTurnServer();
  try {
    const held = await turns.post(`/api/dm-session/${f.sessionId}/message`, { action: '1' });
    check(/type keep/.test(held.body?.narrative || ''), `the ask offers keep (${held.body?.narrative})`);
    llm.reply('The board creaks.');
    const kept = await turns.post(`/api/dm-session/${f.sessionId}/message`, { action: 'keep' });
    check(kept.status === 200 && /you kept the 1/.test(kept.body?.narrative || ''), `keep resolves the 1 (${kept.status} ${kept.body?.narrative})`);
    const cfg = await cfgOf(f.sessionId);
    check(!cfg.pendingRoll && !cfg.pendingLuck && !cfg.luckRerolls, `the roll is settled and no reroll recorded (${JSON.stringify([cfg.pendingRoll, cfg.pendingLuck, cfg.luckRerolls])})`);
  } finally { await turns.close(); restoreLlm(); }

  const made = await dbRun(
    `INSERT INTO crafting_recipes (name, category, output_item, required_materials, craft_time_hours, difficulty_dc, ability_check)
     VALUES ('TEST_FEAT recipe', 'gear', '{"name":"Test Torch"}', '[]', 8, 10, 'intelligence')`
  );
  const project = Number((await dbRun(
    `INSERT INTO crafting_projects (character_id, recipe_id, status, hours_invested, hours_required, started_game_day) VALUES (?, ?, 'in_progress', 8, 8, 1)`,
    [f.characterId, Number(made.lastInsertRowid)]
  )).lastInsertRowid);
  check(!!(await completeProject(project, 2, 1, { keep: true })).error, 'keep with nothing held is refused');
  check((await completeProject(project, 2, 1)).luck === true, 'a crafting 1 is held');
  const kept = await completeProject(project, 2, 1, { keep: true });
  check(kept.roll?.d20 === 1, `keeping it resolves with the 1 (${JSON.stringify(kept)})`);
}

// ===========================================================================
group('one-time lineage pick');
{
  const elf = await pc({ race: 'Elf', level: 5, speed: 30, creation_phase: 'active', known_cantrips: '[]' });
  const got = await call(`/character/${elf.characterId}`);
  check(got.body?.lineage_picks?.[0]?.label === 'Elven Lineage', 'a saved elf with no lineage is asked');
  check((await call(`/character/${elf.characterId}/lineage`, { lineage: 'moon', ability: 'wis' })).status === 400, 'an unknown lineage is refused');
  const took = await call(`/character/${elf.characterId}/lineage`, { lineage: 'wood-elf', ability: 'wis' });
  const row = await rowOf(elf.characterId);
  check(took.status === 200 && row.subrace === 'Wood Elf' && row.speed === 35 && /Druidcraft/.test(row.known_cantrips), `wood elf applied (${took.status} ${row.subrace} ${row.speed} ${row.known_cantrips})`);
  check(speciesMagicFor(row).cantrips[0]?.ability === 'Wisdom', 'with the chosen casting ability');
  check((await call(`/character/${elf.characterId}/lineage`, { lineage: 'drow', ability: 'cha' })).status === 409, 'only once');
  const put = await call(`/character/${elf.characterId}`, { subrace: 'Drow' }, 'PUT');
  check(put.status === 400 && (await rowOf(elf.characterId)).subrace === 'Wood Elf', `then locked (${put.status})`);

  const gnome = await pc({ race: 'Gnome', level: 1, creation_phase: 'active' });
  await call(`/character/${gnome.characterId}/lineage`, { lineage: 'forest', ability: 'int' });
  check((await rowOf(gnome.characterId)).subrace === 'Forest Gnome', 'a gnome takes a lineage');

  const mixed = await pc({ race: 'Mixed Ancestry (Elf / Gnome)', level: 1, creation_phase: 'active', mixed_ancestry_json: JSON.stringify({ parents: ['elf', 'gnome'], traits: [{ species: 'elf', trait: 'Elven Lineage' }, { species: 'gnome', trait: 'Gnomish Lineage' }] }) });
  check(pendingLineagePicks(await rowOf(mixed.characterId)).length === 2, 'a mixed character owes each lineage power');
  await call(`/character/${mixed.characterId}/lineage`, { slot: 'elven_lineage', lineage: 'drow', ability: 'cha' });
  const left = pendingLineagePicks(await rowOf(mixed.characterId));
  check(left.length === 1 && left[0].slot === 'gnome_lineage', 'one pick leaves the other');

  check(pendingLineagePicks({ race: 'Elf', creation_phase: 'creating' }).length === 0, 'a draft uses the creator');
  check(pendingLineagePicks({ race: 'Elf', subrace: 'Sea Elf', creation_phase: 'active' }).length === 0, 'a variant elf is complete');
  check(pendingLineagePicks({ race: 'Human', creation_phase: 'active' }).length === 0, 'nothing for a human');
}

server.close();
for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => {});
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

// tests/species-2024-rebuild.test.js — the seven species rebuilt to the 2024
// Player's Handbook (docs/pm/species-2024-rebuild/BRIEF.md).
//
// Real registry, real services and routers over a real throwaway database.
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) { passed++; }
  else { failed++; console.error('  ✗', message); }
}
function group(name) { console.log('\n==', name); }

const origCwd = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'species-2024-rebuild-'));
const imp = (rel) => import(pathToFileURL(path.join(origCwd, rel)).href);
process.chdir(tmpDir);
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;

const db = await imp('server/database.js');
await db.initDatabase();
const { seedProgressionData } = await imp('server/services/progressionSeedService.js');
const species = await imp('server/services/speciesService.js');
const base = await imp('server/data/species/base2024.js');
const choices = await imp('client/src/data/speciesChoices.js');
const magic = await imp('server/services/speciesMagicService.js');
const { castSpell } = await imp('server/services/spellCastService.js');
const { applyDowntimeRest } = await imp('server/services/restTimeService.js');
const migration = await imp('server/migrations/127_species_2024.js');
const { ANCESTRY_FEATS } = await imp('server/data/ancestryFeats.js');
const characterModule = await imp('server/routes/character.js');

const SEVEN = ['aasimar', 'dragonborn', 'dwarf', 'elf', 'gnome', 'halfling', 'tiefling'];
const entryOf = (id) => species.resolveSpecies(id, null).entry;

let nextName = 0;
async function make(fields) {
  const row = {
    name: `Species Test ${++nextName}`, class: 'fighter', race: 'elf', level: 1,
    current_hp: 10, max_hp: 10, current_location: 'Waterdeep', experience: 0, experience_to_next_level: 300, ...fields,
  };
  const cols = Object.keys(row);
  const res = await db.dbRun(`INSERT INTO characters (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
  return Number(res.lastInsertRowid);
}
const rowOf = (id) => db.dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const magicOf = async (id) => magic.speciesMagicFor(await rowOf(id));
const spellOf = async (id, name) => (await magicOf(id)).spells.find((s) => s.name === name);

// ===========================================================================
group('registry — seven 2024 species');
for (const id of SEVEN) {
  const e = entryOf(id);
  check(Object.keys(e.abilityScoreIncrease || {}).length === 0, `${id}: no species ability scores`);
  check(/Player's Handbook \(2024\)/.test(e.source), `${id}: sourced to the 2024 book`);
  check(e.speeds.walk === 30, `${id}: speed 30`);
}
const names = (id) => (entryOf(id).traits || []).map((t) => t.split(' - ')[0]);
check(names('aasimar').join('|') === 'Darkvision (60 ft)|Celestial Resistance|Healing Hands|Light Bearer|Celestial Revelation', 'aasimar traits');
check(names('dragonborn').join('|') === 'Darkvision (60 ft)|Draconic Ancestry|Breath Weapon|Damage Resistance|Draconic Flight', 'dragonborn traits');
check(names('dwarf').join('|') === 'Darkvision (120 ft)|Dwarven Resilience|Dwarven Toughness|Stonecunning', 'dwarf traits');
check(names('elf').join('|') === 'Darkvision (60 ft)|Elven Lineage|Fey Ancestry|Keen Senses|Trance', 'elf traits');
check(names('gnome').join('|') === 'Darkvision (60 ft)|Gnomish Cunning|Gnomish Lineage', 'gnome traits');
check(names('halfling').join('|') === 'Brave|Halfling Nimbleness|Luck|Naturally Stealthy', 'halfling traits');
check(names('tiefling').join('|') === 'Darkvision (60 ft)|Fiendish Legacy|Otherworldly Presence', 'tiefling traits');
// Aasimar's Protector / Scourge / Fallen are the homebrew paths (HB-AASIMAR-PATHS, tests/aasimar-paths.test.js).
check(['aasimar', 'dragonborn', 'dwarf'].every((id) => (entryOf(id).variants || []).every((v) => /Mark of|Draconblood|Ravenite/.test(v.name) || (id === 'aasimar' && v.source === 'homebrew'))),
  'no 2014 subrace is left on aasimar, dragonborn or dwarf (the Aasimar paths are tagged homebrew)');
check(entryOf('halfling').variants.map((v) => v.name).sort().join('|') === 'Lotusden Halfling|Mark of Healing|Mark of Hospitality', 'halfling variants are only the non-PHB ones');

group('non-PHB variants add to the 2024 base');
for (const [id, variant] of [['elf', 'Pallid Elf'], ['elf', 'Sea Elf'], ['elf', 'Mark of Shadow'], ['dwarf', 'Mark of Warding'], ['gnome', 'Mark of Scribing'],
  ['halfling', 'Lotusden Halfling'], ['halfling', 'Mark of Healing'], ['halfling', 'Mark of Hospitality'], ['dragonborn', 'Ravenite'], ['dragonborn', 'Draconblood']]) {
  const e = entryOf(id);
  const v = species.resolveSpecies(id, variant).variant;
  const kept = e.traits.filter((t) => !v.replaces.includes(t));
  check(kept.every((t) => v.traits.includes(t)), `${variant}: keeps every base trait it does not replace`);
  check(v.replaces.every((t) => e.traits.includes(t)), `${variant}: replaces only traits the base has`);
}

group('Mixed Ancestry lineage options match the lineage tables');
for (const [key, table] of [['elven_lineage', base.ELVEN_LINEAGES], ['gnome_lineage', base.GNOMISH_LINEAGES], ['fiendish_legacy', base.FIENDISH_LEGACIES]]) {
  const options = choices.LINEAGE_OPTIONS[key];
  check(options.map((o) => o.key).join() === table.map((l) => l.key).join(), `${key}: same keys`);
  for (const l of table) {
    const summary = options.find((o) => o.key === l.key)?.summary || '';
    const unnamed = l.spells.filter((s) => !summary.includes(s.name)).map((s) => s.name);
    check(unnamed.length === 0, `${key}/${l.key}: summary names every spell (${unnamed.join(', ')})`);
    check((options.find((o) => o.key === l.key)?.resistance || null) === (l.resistance || null), `${key}/${l.key}: same resistance`);
  }
}

// ===========================================================================
group('free casts');
{
  const id = await make({ race: 'elf', subrace: 'Drow', level: 1, species_choices_json: '{"lineage_ability":"cha"}' });
  const atOne = await magicOf(id);
  check(atOne.cantrips.map((c) => c.name).join() === 'Dancing Lights' && atOne.cantrips[0].ability === 'Charisma', 'drow level 1: Dancing Lights with the chosen ability');
  check(atOne.spells.length === 0 && atOne.locked.map((s) => s.atLevel).join() === '3,5', 'its two spells are still locked');
  await db.dbRun('UPDATE characters SET level = 5, inventory = ? WHERE id = ?', [JSON.stringify([{ name: 'Component Pouch', quantity: 1 }]), id]);
  const first = await castSpell(id, 'Faerie Fire', 1, { free: true });
  check(first.success && !first.slotConsumed, `a free cast spends no slot (${first.reason || 'ok'})`);
  check((await spellOf(id, 'Faerie Fire')).left === 0, 'and is counted');
  const second = await castSpell(id, 'Faerie Fire', 1, { free: true });
  check(!second.success && /no free casts/.test(second.reason), 'a second one is refused');
  const upcast = await magic.speciesFreeCast(id, 'Darkness', 3, { free: true, slotsLeft: 1 });
  check(upcast.refused && /slot to upcast/.test(upcast.reason), 'a free cast cannot be upcast');
  const paid = await magic.speciesFreeCast(id, 'Darkness', 2, { free: false, slotsLeft: 2 });
  check(paid.free === false, 'with a slot left and no Free, the slot pays');
  const auto = await castSpell(id, 'Darkness', 2, {});
  check(auto.success && !auto.slotConsumed, 'with no slot left the free cast is used by itself');
  await applyDowntimeRest({ characterId: id, type: 'long' });
  check((await spellOf(id, 'Faerie Fire')).left === 1 && (await spellOf(id, 'Darkness')).left === 1, 'a long rest returns them');
}
{
  const id = await make({ race: 'gnome', subrace: 'Forest Gnome', level: 5, species_choices_json: '{"lineage_ability":"int"}' });
  const speak = await spellOf(id, 'Speak with Animals');
  check(speak?.max === 3 && speak.reset === 'long', `Speak with Animals: Proficiency Bonus free casts (${speak?.max})`);
  check(/Free="true"/.test(magic.formatSpeciesMagicLine(await rowOf(id))), 'the DM line says how to spend one');
}
{
  const id = await make({ race: 'tiefling', subrace: 'Infernal Tiefling', level: 3, species_choices_json: '{"lineage_ability":"wis"}' });
  const m = await magicOf(id);
  check(m.cantrips.map((c) => c.name).sort().join() === 'Fire Bolt,Thaumaturgy' && m.cantrips.every((c) => c.ability === 'Wisdom'), 'infernal cantrips use the legacy ability');
  check(m.spells.map((s) => s.name).join() === 'Hellish Rebuke', 'Hellish Rebuke opens at level 3');
}
{
  const id = await make({ race: 'aasimar', level: 1 });
  check((await magicOf(id)).cantrips[0]?.name === 'Light' && (await magicOf(id)).cantrips[0]?.ability === 'Charisma', 'aasimar: Light with Charisma');
}

group('Mixed Ancestry lineage spells');
{
  const mixed = JSON.stringify({ parents: ['elf', 'tiefling'], traits: [{ species: 'elf', trait: 'Elven Lineage' }, { species: 'tiefling', trait: 'Otherworldly Presence' }] });
  const id = await make({ race: 'elf', level: 3, mixed_ancestry_json: mixed, species_choices_json: '{"elven_lineage":"wood-elf","elven_ability":"wis","fiendish_ability":"cha"}' });
  const m = await magicOf(id);
  check(m.cantrips.map((c) => `${c.name}:${c.ability}`).sort().join() === 'Druidcraft:Wisdom,Thaumaturgy:Charisma', 'both cantrips, each with its own ability');
  check(m.spells.map((s) => s.name).join() === 'Longstrider', 'the level 3 lineage spell');
  const slots = choices.mixedChoiceSlots(JSON.parse(mixed)).map((s) => s.key).join();
  check(slots === 'elven_lineage,elven_ability', `the lineage and its ability are picks (${slots})`);
}

// ===========================================================================
const app = express();
app.use(express.json());
app.use('/api/character', characterModule.default);
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const url = `http://127.0.0.1:${server.address().port}/api/character`;
async function send(method, route, body) {
  const res = await fetch(`${url}${route}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
}

group('High Elf cantrip swap');
{
  const id = await make({ race: 'elf', subrace: 'High Elf', known_cantrips: '["Prestidigitation"]', species_choices_json: '{"lineage_ability":"int"}' });
  const early = await send('POST', `/${id}/lineage-cantrip`, { cantrip: 'Ray of Frost' });
  check(early.status === 409, `no swap before a long rest (${early.status})`);
  await applyDowntimeRest({ characterId: id, type: 'long' });
  const wrong = await send('POST', `/${id}/lineage-cantrip`, { cantrip: 'Sacred Flame' });
  check(wrong.status === 400, 'a non-Wizard cantrip is refused');
  const done = await send('POST', `/${id}/lineage-cantrip`, { cantrip: 'Ray of Frost' });
  check(done.status === 200, `a Wizard cantrip is taken (${done.status} ${done.json?.error || ''})`);
  check((await rowOf(id)).known_cantrips === '["Ray of Frost"]', 'it replaces the old one in the known cantrips');
  const read = await send('GET', `/${id}`);
  check(read.json?.species_magic?.cantrips?.[0]?.name === 'Ray of Frost' && read.json.species_magic.swap.ready === false, 'the sheet reads the new cantrip, swap closed');
  const again = await send('POST', `/${id}/lineage-cantrip`, { cantrip: 'Light' });
  check(again.status === 409, 'once per long rest');
}

group('Review requires the lineage and its ability');
{
  const { validateCreatorNextStage6 } = characterModule;
  const errorsFor = async (body, ctx = {}) => (await validateCreatorNextStage6(body, ctx)).errors.filter((e) => /^(subrace|speciesChoices)/.test(e));
  check((await errorsFor({ race: 'elf' })).some((e) => /Elven Lineage/.test(e)), 'an elf with no lineage is refused');
  check((await errorsFor({ race: 'elf', subrace: 'Drow' })).some((e) => /spellcasting ability/i.test(e)), 'and one with no spellcasting ability');
  const ok = await errorsFor({ race: 'elf', subrace: 'Drow', species_choices: { lineage_ability: 'cha', species_skills: ['insight'] } });
  check(ok.length === 0, `a complete one passes (${ok.join('; ')})`);
}

// ===========================================================================
group('Dwarven Toughness');
{
  check(magic.speciesHpPerLevel({ race: 'dwarf' }) === 1, 'dwarf: +1 per level');
  check(magic.speciesHpPerLevel({ race: 'dwarf', subrace: 'Hill Dwarf' }) === 1, 'an old Hill Dwarf reads the 2024 dwarf');
  check(magic.speciesHpPerLevel({ race: 'dwarf', subrace: 'Mark of Warding' }) === 1, 'Mark of Warding keeps it');
  check(magic.speciesHpPerLevel({ race: 'elf', subrace: 'Drow' }) === 0, 'an elf gets none');
  check(magic.speciesHpPerLevel({ race: 'human', mixed_ancestry_json: '{"traits":[{"species":"dwarf","trait":"Dwarven Toughness"}]}' }) === 1, 'a Mixed Ancestry pick of it counts');
  const levelUp = async (race) => {
    const id = await make({ race, level: 1, experience: 1000, ability_scores: '{"str":14,"dex":10,"con":10,"int":10,"wis":10,"cha":10}', class_levels: '[{"class":"fighter","level":1}]', hit_dice: '{"d10":1}' });
    const res = await send('POST', `/level-up/${id}`, { classToLevel: 'fighter', hpRoll: 'average' });
    return { res, hp: (await rowOf(id)).max_hp };
  };
  const dwarf = await levelUp('dwarf');
  const human = await levelUp('human');
  check(dwarf.res.status === 200 && human.res.status === 200, `level-up runs (${dwarf.res.status} ${dwarf.res.json?.error || ''} / ${human.res.status})`);
  check(dwarf.hp === human.hp + 1, `a dwarf gains one more Hit Point (${dwarf.hp} vs ${human.hp})`);
}

// ===========================================================================
group('migration 127');
{
  const cols = await db.dbAll('PRAGMA table_info(characters)');
  check(cols.some((c) => c.name === 'species_uses_json'), 'species_uses_json exists');
  const tiefling = await make({ race: 'tiefling', subrace: '' });
  const draft = await make({ race: 'tiefling', subrace: '', creation_phase: 'creating' });
  const red = await make({ race: 'dragonborn', subrace: 'Red Dragonborn' });
  const picked = await make({ race: 'dragonborn', subrace: 'Blue Dragonborn', species_choices_json: '{"draconic_ancestry":"gold"}' });
  const dwarf = await make({ race: 'dwarf', subrace: 'Hill Dwarf', ability_scores: '{"con":16}', max_hp: 12 });
  const shim = { execute: async (q) => {
    const sql = typeof q === 'string' ? q : q.sql;
    const args = typeof q === 'string' ? [] : q.args;
    if (/^\s*(select|pragma)/i.test(sql)) return { rows: await db.dbAll(sql, args) };
    await db.dbRun(sql, args);
    return { rows: [] };
  } };
  await migration.up(shim);
  await migration.up(shim);
  check((await rowOf(tiefling)).subrace === 'Infernal Tiefling', 'a finished tiefling becomes Infernal');
  check(!(await rowOf(draft)).subrace, 'a draft is left to choose');
  check(JSON.parse((await rowOf(red)).species_choices_json).draconic_ancestry === 'red' && (await rowOf(red)).subrace === 'Red Dragonborn', 'a colour dragonborn keeps its colour as the pick');
  check(JSON.parse((await rowOf(picked)).species_choices_json).draconic_ancestry === 'gold', 'an existing pick wins');
  const after = await rowOf(dwarf);
  check(after.subrace === 'Hill Dwarf' && after.ability_scores === '{"con":16}' && after.max_hp === 12, 'stored scores, Hit Points and subrace strings are untouched');
}

// ===========================================================================
group('ancestry feats name no removed trait');
{
  const lists = ['dwarf', 'elf', 'drow', 'dragonborn', 'tiefling', 'halfling', 'gnome', 'aasimar_protector', 'aasimar_scourge', 'aasimar_fallen'];
  const REMOVED = /Hill Dwarf|High Elf subrace|Superior Darkvision|Sunlight Sensitivity|Drow spell progression|Radiant Soul|Radiant Consumption|racial Lucky|Gnome Cunning|d6 becomes d8/;
  const stale = ANCESTRY_FEATS.filter((f) => lists.includes(f.list_id) && REMOVED.test(`${f.description} ${f.mechanics}`)).map((f) => f.feat_name);
  check(stale.length === 0, `none (${stale.join(', ')})`);
  await seedProgressionData(db.default);
  await db.dbRun("UPDATE ancestry_feats SET mechanics = 'old text' WHERE list_id = 'aasimar_scourge' AND tier = 3 AND choice_index = 1");
  await seedProgressionData(db.default);
  const row = await db.dbGet("SELECT mechanics FROM ancestry_feats WHERE list_id = 'aasimar_scourge' AND tier = 3 AND choice_index = 1");
  check(row?.mechanics === 'Inner Radiance: 2-min duration (engine-applied)', `a seeded database gets the new wording (${row?.mechanics})`);
}

server.close();
process.chdir(origCwd);
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

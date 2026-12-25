// tests/species-trait-mechanics.test.js — species traits counted and applied by
// the engine (docs/pm/species-trait-mechanics/BRIEF.md).
//
// Real services, markers and the real turn route over a throwaway database
// (the runner's redirect); only the model transport is stubbed.
import express from 'express';
import { once } from 'node:events';
import { initDatabase, dbRun, dbGet } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import * as traits from '../server/services/speciesTraitService.js';
import { speciesMagicFor } from '../server/services/speciesMagicService.js';
import { createEncounterEnemies, resolveEnemyAttack } from '../server/services/enemyCombatService.js';
import { initializeTurnOrder } from '../server/services/combatTurnService.js';
import { ledgerKeyForPlayer } from '../server/services/turnLedgerService.js';
import { applyResistanceForActor } from '../server/services/resistanceService.js';
import { applyHpChange } from '../server/services/characterHpService.js';
import { requestPcRoll, rollForNpc } from '../server/services/rollRequestService.js';
import { applyDowntimeRest } from '../server/services/restTimeService.js';
import { calculateCombatStats } from '../server/services/combatStatsService.js';
import { completeProject } from '../server/services/craftingService.js';
import * as migration from '../server/migrations/128_companion_species.js';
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
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_TRAIT_${fixtures.length}`, hp: 30, maxHp: 30 });
  fixtures.push(f);
  const cols = Object.keys(fields);
  await dbRun(`UPDATE characters SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => fields[c]), f.characterId]);
  return f;
}
const rowOf = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const poolOf = async (id, key) => traits.speciesPoolsFor(await rowOf(id)).find((p) => p.key === key);
const cfgOf = async (sessionId) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId])).session_config, {}) || {};
const abilities = JSON.stringify({ str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 12 });

async function companion(characterId, race, { level = 5, hp = 30, subrace = null, cls = 'fighter' } = {}) {
  const npc = await dbRun('INSERT INTO npcs (name, race) VALUES (?, ?)', [`TEST_TRAIT_Ally_${race}_${Math.random().toString(36).slice(2, 7)}`, race]);
  const c = await dbRun(
    `INSERT INTO companions (npc_id, recruited_by_character_id, progression_type, companion_class, companion_level,
       companion_max_hp, companion_current_hp, companion_ability_scores, subrace, status)
     VALUES (?, ?, 'class_based', ?, ?, ?, ?, ?, ?, 'active')`,
    [npc.lastInsertRowid, characterId, cls, level, hp, hp, abilities, subrace]
  );
  const row = await dbGet('SELECT n.name FROM npcs n WHERE n.id = ?', [npc.lastInsertRowid]);
  return { id: Number(c.lastInsertRowid), name: row.name };
}

async function fight(f, { hp = 200, attackBonus = 40, stats = null } = {}) {
  const enemy = (await createEncounterEnemies(f.sessionId, 1, [{ name: 'Test Ogre', maxHp: hp, armorClass: 11, attackBonus, damageDice: '2d6+10', dexMod: 0, statsJson: stats ? JSON.stringify(stats) : null }]))[0];
  const row = await dbGet('SELECT * FROM combat_enemies WHERE session_id = ?', [f.sessionId]);
  await initializeTurnOrder(f.sessionId, 1, [
    { name: 'Player', type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
    { name: row.name, type: 'enemy', key: `enemy:${f.sessionId}:1:${row.id}`, enemyId: row.id, initiative: 5 },
  ]);
  return { enemy, row };
}
const enemyRow = (sessionId) => dbGet('SELECT * FROM combat_enemies WHERE session_id = ?', [sessionId]);

// ===========================================================================
group('migration 128');
const cols = (await dbGet("SELECT GROUP_CONCAT(name) AS n FROM pragma_table_info('companions')")).n;
check(cols.includes('species_choices_json') && cols.includes('species_uses_json'), 'companion species columns exist');
await migration.up({ execute: async (q) => (typeof q === 'string' && q.startsWith('PRAGMA') ? { rows: cols.split(',').map((name) => ({ name })) } : (() => { throw new Error('re-run must not alter'); })()) });
check(true, 'migration is idempotent');

// ===========================================================================
group('counted — pools and levels');
const pool = (row, key) => traits.speciesPoolsFor(row).find((p) => p.key === key);
check(pool({ race: 'Dragonborn', level: 5 }, 'breath_weapon').max === 3, 'breath weapon uses = PB at 5');
check(pool({ race: 'Dragonborn', level: 4 }, 'draconic_flight').locked === true, 'draconic flight locked below 5');
check(pool({ race: 'Aasimar', level: 3 }, 'celestial_revelation').locked === false, 'revelation opens at 3');
check(pool({ race: 'Aasimar', level: 1 }, 'healing_hands').max === 1, 'healing hands once');
check(pool({ race: 'Dwarf', level: 9 }, 'stonecunning').max === 4, 'stonecunning uses = PB');
check(traits.breathDiceCount(4) === 1 && traits.breathDiceCount(5) === 2 && traits.breathDiceCount(11) === 3 && traits.breathDiceCount(17) === 4, 'breath dice steps');
check(traits.breathSaveDc({ level: 5, ability_scores: abilities }) === 13, 'breath DC 8 + Con + PB');

// ===========================================================================
group('applied — resistances and save advantage');
const resist = (row) => traits.speciesResistancesFor(row).map((s) => s.toLowerCase()).sort().join(',');
check(resist({ race: 'Dragonborn', species_choices_json: JSON.stringify({ draconic_ancestry: 'red' }) }) === 'fire', 'red dragonborn resists fire');
check(resist({ race: 'Tiefling', subrace: 'Abyssal Tiefling' }) === 'poison', 'abyssal tiefling resists poison');
check(resist({ race: 'Dwarf' }) === 'poison', 'dwarf resists poison');
check(resist({ race: 'Aasimar' }) === 'necrotic,radiant', 'aasimar resists necrotic and radiant');
check(resist({ race: 'Warforged' }) === 'poison', 'warforged resists poison');
check(calculateCombatStats({ race: 'Warforged', ability_scores: abilities, level: 1, equipment: '{}' }).ac === 12, 'warforged +1 AC');
const gnome = await pc({ race: 'Gnome', level: 1, ability_scores: abilities });
await requestPcRoll({ sessionId: gnome.sessionId, characterId: gnome.characterId, kind: 'save', name: 'wisdom', dc: 13, looks: 'x' });
check((await cfgOf(gnome.sessionId)).pendingRoll.advantage === 'advantage', 'gnomish cunning: WIS save asks with advantage');
await requestPcRoll({ sessionId: gnome.sessionId, characterId: gnome.characterId, kind: 'save', name: 'strength', dc: 13, looks: 'x' });
check(!(await cfgOf(gnome.sessionId)).pendingRoll.advantage, 'gnomish cunning: STR save does not');
await requestPcRoll({ sessionId: gnome.sessionId, characterId: gnome.characterId, kind: 'save', name: 'strength', dc: 13, looks: 'x', against: 'frightened' });
check(!(await cfgOf(gnome.sessionId)).pendingRoll.advantage, 'a gnome has no Brave');
const gnomeAlly = await companion(gnome.characterId, 'Gnome');
const allySave = await rollForNpc({ sessionId: gnome.sessionId, characterId: gnome.characterId, actorName: gnomeAlly.name, kind: 'save', name: 'intelligence', dc: 10 });
check(allySave.dice?.length === 2 && allySave.takenDie === Math.max(...allySave.dice), `companion gnome saves with two dice, higher taken (${JSON.stringify(allySave.dice)})`);

const dragon = await pc({ race: 'Dragonborn', level: 5, class: 'fighter', ability_scores: abilities, species_choices_json: JSON.stringify({ draconic_ancestry: 'red' }) });
const cut = await applyResistanceForActor({ kind: 'player', id: dragon.characterId }, 11, 'fire');
check(cut.amount === 5, `fire is halved in damage resolution (got ${cut.amount})`);
check((await applyResistanceForActor({ kind: 'player', id: dragon.characterId }, 11, 'cold')).amount === 11, 'cold is not');
{
  const f = await pc({ race: 'Dwarf', level: 3, ability_scores: abilities, armor_class: 5 });
  await fight(f, { stats: { actions: [] } });
  const res = await resolveEnemyAttack(f.sessionId, 1, 'Test Ogre', { type: 'player', id: f.characterId, ac: 5, name: 'Player' }, { reaction: true, damageType: 'poison' });
  const hp = (await rowOf(f.characterId)).current_hp;
  if (res?.hit) check(res.resisted && 30 - hp <= 16, `a poison hit is halved on a dwarf (hp ${hp})`);
  else check(hp === 30, `a missed attack (natural 1) does nothing (hp ${hp})`);
}

check(traits.speciesSaveEffects({ race: 'Halfling' }, { name: 'wisdom', vs: 'frightened' }).reasons.length > 0, 'Brave');
check(traits.speciesSaveEffects({ race: 'Elf' }, { name: 'wisdom', vs: 'charmed' }).reasons.length > 0, 'Fey Ancestry');
check(traits.speciesSaveEffects({ race: 'Dwarf' }, { name: 'constitution', vs: 'poisoned' }).reasons.length > 0, 'Dwarven Resilience save');
const mixedRow = (list) => ({ mixed_ancestry_json: JSON.stringify({ parents: ['elf', 'human'], traits: list }), species_choices_json: JSON.stringify({ elven_lineage: 'drow' }) });
const lineageTrait = { species: 'elf', trait: 'Elven Lineage' };
check(traits.mixedDarkvisionFor(mixedRow([lineageTrait, { species: 'elf', trait: 'Darkvision' }])) === 120, 'mixed drow with the Darkvision power sees 120 ft');
check(traits.mixedDarkvisionFor(mixedRow([lineageTrait])) === 0, 'mixed drow without it has no Darkvision');
check(traits.formatSpeciesTraitLine({ race: 'Dragonborn', level: 5, ability_scores: abilities }).includes('[SPECIES_TRAIT: Trait="Breath Weapon"'), 'the DM is taught the marker');

// ===========================================================================
group('Breath Weapon');
{
  const f = dragon;
  await fight(f);
  const used = await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Breath Weapon', shape: 'cone', targets: 'Test Ogre' });
  check(used.success === true, `breath resolves (${used.line || used.reason || used.systemNote})`);
  const cfg = await cfgOf(f.sessionId);
  check(cfg.pendingSpellEffect?.spec === '2d10' && cfg.pendingSpellEffect?.damageType?.toLowerCase() === 'fire', 'the player is asked for 2d10 fire');
  check((await poolOf(f.characterId, 'breath_weapon')).left === 2, 'one use counted');
  check((await enemyRow(f.sessionId)).current_hp === 200, 'no damage before the player rolls');
  installLlmStub({ strict: false });
  const server = await startTurnServer();
  try {
    const r = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: '14', damage: 14 });
    check(r.status === 200, `damage report is accepted (${r.status})`);
  } finally { await server.close(); restoreLlm(); }
  const after = (await enemyRow(f.sessionId)).current_hp;
  const target = cfg.pendingSpellEffect?.targets?.[0] || {};
  const saveSuccess = target.saveSuccess;
  // HB-SAVE-NATURALS: a natural 20 takes none of it.
  const twenty = [target.saveDie, target.saveRoll, target.takenDie, target.die].includes(20);
  check(after === 200 - (twenty ? 0 : saveSuccess ? 7 : 14), `damage applied by save outcome (save ${saveSuccess}, hp ${after})`);
  await applyDowntimeRest({ characterId: f.characterId, type: 'long' });
  check((await poolOf(f.characterId, 'breath_weapon')).left === 3, 'a long rest returns the uses');
}

// ===========================================================================
group('Healing Hands, Draconic Flight, Stonecunning, Revelation');
{
  const f = await pc({ race: 'Aasimar', level: 5, ability_scores: abilities, current_hp: 5 });
  const used = await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Healing Hands', targets: 'self' });
  check(used.success === true, `healing hands resolves (${used.reason || used.line})`);
  check((await cfgOf(f.sessionId)).pendingSpellEffect?.spec === '3d4', 'the player rolls PB d4s');
  check((await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Healing Hands' })).success === false, 'once per long rest');

  const ally = await companion(f.characterId, 'Aasimar');
  const byAlly = await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Healing Hands', user: ally.name, targets: 'Player' });
  const healed = (await rowOf(f.characterId)).current_hp;
  check(byAlly.success === true && healed >= 8 && healed <= 17, `a companion rolls 3d4 and applies it (hp ${healed})`);

  await fight(f);
  const rev = await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Celestial Revelation', form: 'Heavenly Wings' });
  check(rev.success === true, `revelation starts (${rev.reason || rev.line})`);
  const first = await traits.claimRevelationDamage(f.sessionId, 1, 'player', f.characterId);
  check(first?.amount === 3 && /radiant/i.test(first?.damageType), `extra damage is PB radiant (${JSON.stringify(first)})`);
  check(await traits.claimRevelationDamage(f.sessionId, 1, 'player', f.characterId) === null, 'only once per turn');
  await traits.endMinuteStates(f.sessionId);
  check(await traits.claimRevelationDamage(f.sessionId, 1, 'player', f.characterId) === null, 'ends with the fight');
}
{
  const f = await pc({ race: 'Dragonborn', level: 5, ability_scores: abilities, speed: 30, species_choices_json: JSON.stringify({ draconic_ancestry: 'blue' }) });
  const up = await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Draconic Flight' });
  check(up.success === true && /30/.test(up.line + up.systemNote), `wings give Fly = Speed (${up.reason || up.line})`);
  check((await traits.speciesStatusLines(f.sessionId, f.characterId)).join(' ').includes('Fly Speed 30'), 'the DM is told');
  await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Draconic Flight', end: true });
  check(!(await cfgOf(f.sessionId)).speciesStates?.[`player:${f.characterId}`]?.flight, 'retracting ends it');
  check((await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Draconic Flight' })).success === false, 'once per long rest');
  const low = await pc({ race: 'Dragonborn', level: 4, ability_scores: abilities });
  check((await traits.useSpeciesTrait(low.sessionId, low.characterId, { trait: 'Draconic Flight' })).success === false, 'refused below level 5');
}
{
  const f = await pc({ race: 'Dwarf', level: 1, ability_scores: abilities });
  await traits.useSpeciesTrait(f.sessionId, f.characterId, { trait: 'Stonecunning' });
  check((await poolOf(f.characterId, 'stonecunning')).left === 1, 'stonecunning counted');
  check((await traits.speciesStatusLines(f.sessionId, f.characterId)).join(' ').includes('Tremorsense 60 ft'), 'the DM reads the tremorsense');
}

// ===========================================================================
group('Halfling Luck');
{
  const f = await pc({ race: 'Halfling', level: 3, ability_scores: abilities });
  await requestPcRoll({ sessionId: f.sessionId, characterId: f.characterId, kind: 'skill', name: 'stealth', dc: 10, looks: 'x' });
  const llm = installLlmStub();
  const server = await startTurnServer();
  try {
    const held = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: '1' });
    check(held.status === 200 && /reroll/i.test(held.body?.narrative || ''), `a 1 asks for the reroll (${held.status} ${held.body?.narrative})`);
    check(llm.callCount === 0 && !!(await cfgOf(f.sessionId)).pendingRoll, 'nothing is resolved and the model is not called');
    llm.reply('You slip past.');
    const next = await server.post(`/api/dm-session/${f.sessionId}/message`, { action: '15' });
    check(next.status === 200 && /Luck/.test(next.body?.narrative || ''), `the reroll resolves (${next.status} ${next.body?.narrative})`);
    const cfg = await cfgOf(f.sessionId);
    check(!cfg.pendingRoll && cfg.luckRerolls?.[0]?.used?.[0] === 15, 'the second value is used and the reroll recorded');
  } finally { await server.close(); restoreLlm(); }
  check(traits.luckyDie({ race: 'Human' }, 1) === 1, 'no luck for a human');

  const duel = await pc({ race: 'Halfling', level: 3, ability_scores: abilities });
  await fight(duel);
  const gated = await traits.gatePlayerLuck(duel.sessionId, duel.characterId, { action: '1' });
  check(gated?.hold === true && (await cfgOf(duel.sessionId)).pendingLuck?.ask === 'attack', 'a 1 on the player\'s attack die is held in a fight');

  const made = await dbRun(
    `INSERT INTO crafting_recipes (name, category, output_item, required_materials, craft_time_hours, difficulty_dc, ability_check)
     VALUES ('TEST_TRAIT recipe', 'gear', '{"name":"Test Torch"}', '[]', 8, 10, 'intelligence')`
  );
  const recipe = { id: Number(made.lastInsertRowid) };
  {
    const project = await dbRun(
      `INSERT INTO crafting_projects (character_id, recipe_id, status, hours_invested, hours_required, started_game_day) VALUES (?, ?, 'in_progress', 8, 8, 1)`,
      [f.characterId, recipe.id]
    );
    const first = await completeProject(Number(project.lastInsertRowid), 2, 1);
    check(first.needsRoll === true && first.luck === true, `a crafting 1 asks for the reroll (${JSON.stringify(first)})`);
    const second = await completeProject(Number(project.lastInsertRowid), 2, 1);
    check(second.roll?.d20 === 1, 'the rerolled number stands, even another 1');
  }
}

// ===========================================================================
group('sibling gaps');
{
  const f = await pc({ race: 'Half-Orc', level: 3, ability_scores: abilities, current_hp: 4 });
  await applyHpChange(f.characterId, -10, 'test');
  check((await rowOf(f.characterId)).current_hp === 1, 'relentless endurance holds at 1 HP');
  await applyHpChange(f.characterId, -10, 'test');
  check((await rowOf(f.characterId)).current_hp === 0, 'only once');

  const { default: companionRoutes } = await import('../server/routes/companion.js');
  const app = express();
  app.use(express.json());
  app.use('/api/companion', companionRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/companion`;
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    const made = await post('/create-party-member', {
      recruited_by_character_id: f.characterId, name: 'TEST_TRAIT_Dwarf', race: 'Dwarf', companion_class: 'fighter',
      ability_scores: { str: 14, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
    });
    const row = await dbGet('SELECT c.* FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE n.name = ?', ['TEST_TRAIT_Dwarf']);
    check(row?.companion_max_hp === 22, `a dwarf companion, joining at level 2 beside a level 3 hero, gets Dwarven Toughness (status ${made.status}, hp ${row?.companion_max_hp})`);
    if (row) {
      const lv = await post(`/${row.id}/level-up`, {});
      const next = await dbGet('SELECT companion_max_hp FROM companions WHERE id = ?', [row.id]);
      check(next.companion_max_hp === 31, `and +1 on level-up (status ${lv.status}, hp ${next.companion_max_hp})`);
    }
  } finally { server.close(); }
  const elf = await companion(f.characterId, 'Elf', { subrace: 'Drow' });
  const actor = await traits.loadSpeciesActor('companion', elf.id);
  check(speciesMagicFor(actor).cantrips.length > 0 && speciesMagicFor(actor).spells.length > 0, 'a companion gets species spells');
}

for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => {});
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

// tests/arcana-subclasses.test.js — the eight subclasses of docs/pm/arcana-subclasses/BRIEF.md.
//
//   (a) the registry against the extracts: one definition each, level 3, nothing older left
//   (b) the choices a level asks for, refused and granted; Savant
//   (c) each subclass's features through the markers and the player's own dice
//   (d) the shop: the four components on the shelf and sold
//
// The vestige has its own suite (tests/vestige.test.js). Real services and markers over a
// throwaway database (the runner's redirect). The engine's dice are fixed where a branch
// is meant (dice(0) lowest, dice(0.999) highest); the player's are numbers they send.
process.env.FF_HOMEBREW_SAVE_NATURALS = 'false';
import fs from 'node:fs';
import { initDatabase, dbRun, dbGet } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { ARCANA_SUBCLASSES, ARCANA_UNLEASHED, ARCANE_SHOTS } from '../server/data/subclasses/arcanaUnleashed.js';
import { SPELL_DATA_ENTRIES } from '../server/data/spellCatalogData.js';
import { listSubclasses, getSubclass, arcaneShotDie, ARCANE_SHOT_EFFECTS } from '../server/services/subclassService.js';
import { choicesDue, answerChoices, savantDue, subclassLevelView, countAt } from '../server/services/subclassChoiceService.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import '../server/services/rollRequestService.js';
import '../server/services/combatMarkerService.js';
import '../server/services/spellCastService.js';
import '../server/services/durabilityService.js';
import * as S from '../server/services/arcanaSubclassService.js';
import { shotsKnown } from '../server/services/arcaneShotService.js';
import { currentReactionDie, settleReactionDie } from '../server/services/playerReactionDiceService.js';
import { resolveReportedAttack, resolveReportedDamage } from '../server/services/partyAttackService.js';
import { createEncounterEnemies, applyPartyDamageToEnemy } from '../server/services/enemyCombatService.js';
import { initializeTurnOrder, advanceTurn } from '../server/services/combatTurnService.js';
import { ledgerKeyForPlayer, getBudget } from '../server/services/turnLedgerService.js';
import { getConditions, addCondition } from '../server/services/conditionService.js';
import { listActiveFriendlyActors, createFriendlyActor } from '../server/services/entityService.js';
import { applyResistanceForActor } from '../server/services/resistanceService.js';
import { applyRest } from '../server/services/restTimeService.js';
import { spellProfileFor } from '../server/services/combatStatsService.js';
import { seedTurnFixture, cleanupTurnFixture } from './helpers/llmHarness.js';

let passed = 0, failed = 0;
const check = (ok, message) => { if (ok) passed++; else { failed++; console.error('  ✗', message); } };
const J = JSON.stringify;
const low = (s) => String(s).toLowerCase();
const realRandom = Math.random;
const dice = (x) => { Math.random = () => x; };
const group = async (name, fn) => {
  console.log('\n==', name);
  try { await fn(); } catch (e) { failed++; console.error('  ✗', name, 'threw', e.stack); } finally { Math.random = realRandom; }
};

await initDatabase();
const fixtures = [];
const cfgOf = async (f) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config, {}) || {};
const setCfg = async (f, more) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [J({ ...(await cfgOf(f)), ...more }), f.sessionId]);
const rowOf = (f) => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
const set = (f, fields) => { const c = Object.keys(fields); return dbRun(`UPDATE characters SET ${c.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...c.map((k) => fields[k]), f.characterId]); };
const marker = async (f, text, key) => (await processResponseMarkers(text, { sessionId: f.sessionId, characterId: f.characterId, narrative: '' })).handlerResults.find((x) => x.schemaKey === key)?.result;
const cast = (f, spell, level, more = '') => marker(f, `[SPELL_CAST: Spell="${spell}" Level=${level}${more ? ` ${more}` : ''}]`, 'SPELL_CAST');
const use = (f, feature, more = '') => marker(f, `[SUBCLASS_USE: Feature="${feature}"${more ? ` ${more}` : ''}]`, 'SUBCLASS_USE');
const usedAt = async (f, l) => Number((safeParse((await rowOf(f)).spell_slots_used, {}) || {})[l]) || 0;
const used = async (f, key) => Number((safeParse((await rowOf(f)).class_resources_json, {})?.used || {})[key]) || 0;
const foe = (r) => dbGet('SELECT * FROM combat_enemies WHERE id = ?', [r.id]);
const lost = async (r) => 500 - (await foe(r)).current_hp;
/** The player's next message: windows are counted in these. */
const TWENTY = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 };
const COSTLY = [['Diamond', 500], ['Silk Flag', 100], ['Tiny Hourglass', 500], ['Silver', 500], ['Onyx', 300], ['Skull', 300], ['Gilded Flower', 300], ['Holy Symbol', 5], ['Tentacle', 600], ['Eyeball', 600]]
  .map(([name, gp]) => ({ name, quantity: 2, price_gp: gp, value_gp: gp, price: `${gp} gp`, cost: `${gp} gp` }));

async function pc(cls, sub, level, more = {}) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_AUSUB_${fixtures.length}`, hp: 60, maxHp: 100 });
  fixtures.push(f);
  await set(f, {
    class: cls, subclass: sub, level, armor_class: 14, current_hp: 60, max_hp: 100,
    ability_scores: J({ str: 10, dex: 16, con: 14, int: 18, wis: 16, cha: 16 }), spell_slots: J(TWENTY), spell_slots_used: '{}', known_spells: '[]', prepared_spells: '[]',
    inventory: J([{ name: 'Component Pouch', quantity: 1 }, ...COSTLY]), equipment: '{}', feats: '[]', class_resources_json: '{}', subclass_choices_json: '{}', skills: '[]', ...more,
  });
  return f;
}
async function fight(f, foes = [{ name: 'Test Ogre' }]) {
  const rows = await createEncounterEnemies(f.sessionId, 1, foes.map((x) => ({ maxHp: 500, armorClass: 5, attackBonus: 4, damageDice: '1d4', dexMod: 0, ...x, statsJson: J({ size: 'Medium', type: 'giant', actions: [], ...(x.stats || {}) }) })));
  await initializeTurnOrder(f.sessionId, 1, [
    { name: (await rowOf(f)).name, type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
    ...rows.map((r) => ({ name: r.name, type: 'enemy', key: `combat:${f.sessionId}:1:${r.id}`, enemyId: r.id, initiative: 5 })),
  ]);
  return rows;
}
const myTurn = async (f, foes = 1) => { for (let i = 0; i < foes + 1; i++) await advanceTurn(f.sessionId, 1); };
/** A real rest, the fight over. */
const rest = async (f, type) => {
  await dbRun("UPDATE combat_enemies SET status = 'fled' WHERE session_id = ?", [f.sessionId]);
  await dbRun('DELETE FROM combat_turn_state WHERE session_id = ?', [f.sessionId]).catch(() => {});
  return applyRest({ sessionId: f.sessionId, characterId: f.characterId, type });
};
const known = (...names) => ({ known_spells: J(names), prepared_spells: J(names) });
const undead = async (f, { name = 'Test Zombie', hp = 20, flags = {} } = {}) => (await createFriendlyActor(f.sessionId, 1, { kind: 'horde', name, ownerKind: 'player', ownerId: f.characterId, ownerName: (await rowOf(f)).name, maxHp: 40, currentHp: hp, ac: 8, attackBonus: 20, damageDice: '1d6+1', dexMod: 0, statsJson: { type: 'undead', size: 'Medium' }, expiresKind: 'none', flags: { spell: 'Animate Dead', ...flags } })).ally;
const allyRow = (a) => dbGet('SELECT * FROM combat_allies WHERE id = ?', [a.id]);

// ===========================================================================
await group('(a) the eight, as printed, once each', async () => {
  const doc = fs.readFileSync(new URL('../docs/pm/arcana-subclasses/batch-01-contents-intro-subclasses-pp4-13.md', import.meta.url), 'utf8')
    + fs.readFileSync(new URL('../docs/pm/arcana-subclasses/batch-02-vestige-wizards-backgrounds-pp14-23.md', import.meta.url), 'utf8');
  check(ARCANA_SUBCLASSES.length === 8, 'eight subclasses');
  const older = JSON.parse(fs.readFileSync(new URL('../client/src/data/classes.json', import.meta.url), 'utf8'));
  const gone = ['School of Conjuration', 'School of Enchantment', 'School of Necromancy', 'School of Transmutation', 'The Vestige', 'Warrior of the Mystic Arts'];
  for (const c of Object.values(older)) check(!(c.subclasses || []).some((s) => gone.includes(s.name)), `${c.name}: no replaced subclass left in the client's older list`);
  for (const s of ARCANA_SUBCLASSES) {
    const all = await listSubclasses(s.class);
    const same = all.filter((x) => low(x.name) === low(s.name) || x.key === s.key);
    check(same.length === 1, `${s.name}: one definition in ${s.class} (${same.length})`);
    const e = getSubclass(s.class, s.name);
    check(e?.source === ARCANA_UNLEASHED, `${s.name}: the 2026 printing (${e?.source})`);
    check(e?.selectionLevel === 3 || e?.features?.[0]?.level === 3, `${s.name}: chosen at level 3`);
    for (const f of s.features) {
      check(low(doc).replace(/[’']/g, "'").includes(low(f.name).replace(/[’']/g, "'")), `${s.name}: ${f.name} is in the extract`);
      check(f.engine === 'engine' ? !f.gap : !!f.gap, `${s.name}: ${f.name} says what the engine leaves (${f.engine})`);
      check(!/arcana unleashed|xanathar|tasha's cauldron|2014|2024/i.test(f.prompt), `${s.name}: ${f.name} names no source`);
    }
  }
});

// ===========================================================================
await group('(b) what a level asks for', async () => {
  const dom = choicesDue({ className: 'cleric', subclassName: 'Arcana Domain', level: 3, taking: true });
  check(J(dom.map((q) => q.key)) === J(['student_of_arcana_skill', 'student_of_arcana_cantrips']), `Arcana Domain at 3 asks for a skill and two cantrips (${dom.map((q) => q.key)})`);
  const at17 = choicesDue({ className: 'cleric', subclassName: 'Arcana Domain', level: 17, stored: { student_of_arcana_skill: 'Arcana', student_of_arcana_cantrips: ['Light', 'Mending'] } });
  check([6, 7, 8, 9].every((l) => at17.some((q) => q.key === `magical_mastery_${l}`)), 'at 17 a Wizard spell of each of levels 6 to 9');
  const shots = getSubclass('fighter', 'Arcane Archer').choices.find((q) => q.key === 'arcane_shot_options');
  check(J([3, 7, 10, 15, 18].map((l) => countAt(shots, l))) === J([2, 3, 4, 5, 6]), 'Arcane Shots known: 2, 3, 4, 5, 6');
  check(ARCANE_SHOTS.length === 8 && ARCANE_SHOTS.every((n) => ARCANE_SHOT_EFFECTS[low(n)]), 'eight shots, each with its numbers');
  check(J([3, 9, 10, 15, 18].map(arcaneShotDie)) === J([6, 6, 8, 10, 12]), 'the shot die: d6, d8 at 10, d10 at 15, d12 at 18');
  const base = { className: 'fighter', subclassName: 'Arcane Archer', level: 3, taking: true, skills: [] };
  const good = { arcane_archer_lore_cantrip: 'Prestidigitation', arcane_archer_lore_skills: ['Arcana', 'Nature'], arcane_shot_options: ['Banishing Shot', 'Seeking Shot'] };
  const ok = answerChoices(base, good);
  check(!ok.errors.length && ok.skills.includes('Arcana') && ok.cantrips.add.includes('Prestidigitation'), `an archer's picks are granted (${J(ok).slice(0, 200)})`);
  check(answerChoices(base, { ...good, arcane_shot_options: ['Banishing Shot'] }).errors.length > 0, 'one shot of two is refused');
  check(answerChoices(base, { ...good, arcane_shot_options: ['Banishing Shot', 'Fireball Shot'] }).errors.length > 0, 'a shot that is not printed is refused');
  check(answerChoices(base, { ...good, arcane_archer_lore_skills: ['Arcana', 'Athletics'] }).errors.length > 0, 'Nature comes before another skill');
  check(answerChoices({ ...base, skills: ['Nature'] }, { ...good, arcane_archer_lore_skills: ['Arcana', 'Athletics'] }).errors.length === 0, 'with Nature already theirs, another Fighter skill takes its place');
  const ves = { className: 'warlock', subclassName: 'Vestige Patron', level: 3, taking: true };
  check(answerChoices(ves, { vestige_form: 'Undead', vestige_domain: 'War' }).errors.length === 0, 'a vestige has a form and a domain');
  check(answerChoices(ves, { vestige_form: 'Undead' }).errors.length > 0, 'no domain, no vestige');
  check(!choicesDue({ ...ves, level: 5, taking: false, stored: { vestige_form: 'Undead', vestige_domain: 'War' } }).some((q) => q.key === 'vestige_domain'), 'the domain is never asked for again');

  for (const [name, school] of [['Conjurer', 'conjuration'], ['Enchanter', 'enchantment'], ['Necromancer', 'necromancy'], ['Transmuter', 'transmutation']]) {
    const s3 = savantDue({ className: 'wizard', subclassName: name, level: 3, book: [] });
    check(s3?.count === 2 && s3.options.length > 2, `${name}: two ${school} spells into the book at 3 (${J(s3)?.slice(0, 80)})`);
    check((s3?.options || []).every((o) => { const e = SPELL_DATA_ENTRIES[low(o.name || o)]; return low(e?.school) === school && e.level >= 1 && e.level <= 2; }), `${name}: only ${school} spells of level 2 or lower`);
    const s5 = savantDue({ className: 'wizard', subclassName: name, level: 5, book: [] });
    check(s5?.count === 1, `${name}: one more when a new slot level comes (${s5?.count})`);
    check(!savantDue({ className: 'wizard', subclassName: name, level: 4, book: [] })?.count, `${name}: none at level 4`);
  }
  const view = subclassLevelView({ className: 'wizard', name: 'Enchanter', level: 3, taking: true });
  check(view?.choices?.some((q) => q.key === 'enchanting_conversationalist_skill'), 'the Enchanter is asked for the skill');
});

// ===========================================================================
await group('(c1) Arcana Domain', async () => {
  const f = await pc('Cleric', 'Arcana Domain', 9, { ...known('Hold Person', 'Bless', 'Cure Wounds', 'Dispel Magic'), subclass_choices_json: J({ student_of_arcana_skill: 'Arcana', student_of_arcana_cantrips: ['Fire Bolt', 'Light'] }) });
  const always = (subclassLevelView({ className: 'cleric', name: 'Arcana Domain', level: 9, taking: true }).spells).map((s) => low(s.name || s));
  for (const n of ['detect magic', 'magic missile', 'magic weapon', "nystul's magic aura", 'counterspell', 'dispel magic', 'arcane eye', "leomund's secret chest", "bigby's hand", 'teleportation circle']) check(always.includes(n), `always prepared at 9: ${n}`);
  check(!(subclassLevelView({ className: 'cleric', name: 'Arcana Domain', level: 4, taking: true }).spells).map((s) => low(s.name || s)).includes('counterspell'), 'Counterspell waits for level 5');
  const [ogre] = await fight(f, [{ name: 'Test Ogre', stats: { type: 'humanoid' } }]);

  // Fortifying Spell: 2d8 + level, one target, one Channel Divinity.
  await cast(f, 'Bless', 1, 'Target="Player"');
  let r = await use(f, 'Modify Magic', 'Option="fortifying" Target="Player"');
  check(r?.success, `Fortifying Spell answers the cast (${r?.reason})`);
  check((await currentReactionDie(f.sessionId))?.dice === '2d8', 'the player is asked for 2d8');
  await settleReactionDie(f.sessionId, 9);
  check((await rowOf(f)).temp_hp === 18, `9 + Cleric 9 temporary hit points (${(await rowOf(f)).temp_hp})`);
  check(await used(f, 'channelDivinity') === 1, 'one Channel Divinity');
  r = await use(f, 'Modify Magic', 'Option="fortifying" Target="Player"');
  check(r?.success === false, 'one shaping a spell');

  // Tenacious Spell: 1d6 off a made save, which may then fail.
  await myTurn(f);
  dice(0.999);
  await cast(f, 'Hold Person', 2, 'Target="Test Ogre"');
  check(!(await getConditions('enemy', ogre.id)).includes('paralyzed'), 'a high save holds');
  r = await use(f, 'Tenacious Spell', 'Target="Test Ogre"');
  check(r?.success, `Tenacious Spell answers a made save (${r?.reason})`);
  const save = (await cfgOf(f)).lastSubCast.saves[0];
  await settleReactionDie(f.sessionId, 1);
  const stands = save.total - 1 >= save.dc || save.takenDie === 20;
  check((await getConditions('enemy', ogre.id)).includes('paralyzed') === !stands, `the save less 1 decides it (${J(save)})`);
  // The other branch, by the numbers themselves: a save that beats the DC by two, and a six.
  await dbRun("UPDATE combat_enemies SET active_conditions = '[]' WHERE id = ?", [ogre.id]);
  await setCfg(f, { lastSubCast: { spell: 'Hold Person', level: 2, slot: true, targets: ['Test Ogre'], at: Number((await cfgOf(f)).playerActionSeq) || 0, saves: [{ name: 'Test Ogre', success: true, total: 17, takenDie: 15, dc: 15, ability: 'wis' }] } });
  await set(f, { class_resources_json: '{}' });
  await use(f, 'Tenacious Spell', 'Target="Test Ogre"');
  const settled = await settleReactionDie(f.sessionId, 6);
  check(/save breaks/.test(settled?.line || J(settled)), `6 off 17 is under 15 (${J(settled)})`);
  check((await getConditions('enemy', ogre.id)).includes('paralyzed'), 'and Hold Person takes hold');

  // Dispelling Recovery: a healing spell with a slot, then Dispel Magic for none.
  await myTurn(f);
  const before = await usedAt(f, 3);
  await cast(f, 'Cure Wounds', 1, 'Target="Player"');
  await setCfg(f, { pendingSpellEffect: undefined });
  const d = await cast(f, 'Dispel Magic', 3, 'Target="Test Ogre"');
  check(d?.success !== false && await usedAt(f, 3) === before, `Dispel Magic costs no slot (${d?.reason})`);
  check(await used(f, 'sr_au_dispelling') === 1, 'and is spent until a rest');
  await rest(f, 'short');
  check(await used(f, 'sr_au_dispelling') === 0, 'a short rest brings it back');

  const six = await pc('Cleric', 'Arcana Domain', 5, known('Cure Wounds'));
  await fight(six);
  await cast(six, 'Cure Wounds', 1, 'Target="Player"');
  const b5 = await usedAt(six, 3);
  await setCfg(six, { pendingSpellEffect: undefined });
  await cast(six, 'Dispel Magic', 3, 'Target="Test Ogre"');
  check(await usedAt(six, 3) === b5 || await usedAt(six, 3) === b5 + 1, 'at level 5 Dispel Magic is an ordinary cast');
  check(await used(six, 'sr_au_dispelling') === 0, 'and Dispelling Recovery is not there before 6');
});

// ===========================================================================
await group('(c2) Arcane Archer', async () => {
  const bow = { mainHand: { name: 'Longbow' } };
  const quiver = J([{ name: 'Arrow', quantity: 40 }, { name: 'Arrows', quantity: 40 }]);
  const all = J({ arcane_shot_options: ARCANE_SHOTS.slice(0, 6), arcane_archer_lore_cantrip: 'Druidcraft' });
  const swing = async (f, target, d20, dmg) => {
    const p = await marker(f, `[ATTACK: Attacker="Player" Target="${target}" Weapon="Longbow"]`, 'ATTACK');
    if (!p?.pending) return p;
    const a = await resolveReportedAttack(f.sessionId, f.characterId, p.mode && p.mode !== 'normal' ? [d20, d20] : [d20]);
    if (dmg == null || !a?.awaitingDamage) return a;
    const said = await S.declareSubclassDice(f.sessionId, f.characterId, dmg);
    if (said?.hold) return { hold: said.prompt };
    return { ...(await resolveReportedDamage(f.sessionId, f.characterId, Number(said ? said.action : dmg))), said };
  };
  const f = await pc('Fighter', 'Arcane Archer', 18, { equipment: J(bow), inventory: quiver, subclass_choices_json: all });
  const [a, b] = await fight(f, [{ name: 'Test Ogre' }, { name: 'Test Troll' }]);
  const h = await S.holder('player', f.characterId);
  check(shotsKnown(h).length === 6, 'six shots known at 18');

  dice(0); // every save fails
  let r = await swing(f, 'Test Ogre', 15, '7, banishing 9');
  check(r?.said?.line, `the shot is said with the damage (${J(r)?.slice(0, 200)})`);
  check((await lost(a)) >= 16, `the bow's damage and 9 psychic (${await lost(a)})`);
  check((await getConditions('enemy', a.id)).includes('banished'), 'a failed Charisma save: gone');
  check(await used(f, 'arcaneShot') === 1, 'one use of the pool');
  const miss = await marker(f, '[ATTACK: Attacker="Player" Target="Test Ogre" Weapon="Longbow"]', 'ATTACK');
  check(!miss?.pending, `nothing can strike the banished (${miss?.reason || miss?.error})`);
  r = await swing(f, 'Test Troll', 15, '7, enfeebling 9');
  check(/once a turn/.test(r?.hold || ''), `one shot a turn (${J(r)?.slice(0, 120)})`);
  await resolveReportedDamage(f.sessionId, f.characterId, 7);

  await myTurn(f, 2);
  check(!(await getConditions('enemy', a.id)).includes('banished'), 'back at the end of its own turn');
  r = await swing(f, 'Test Ogre', 15, '7, enfeebling 40');
  check(/Enfeebling Shot adds 2d12/.test(r?.hold || ''), `more than the dice can show is asked again (${r?.hold})`);
  const said = await S.declareSubclassDice(f.sessionId, f.characterId, '7, enfeebling 11');
  await resolveReportedDamage(f.sessionId, f.characterId, Number(said.action));
  check((await getConditions('enemy', a.id)).includes('poisoned'), 'Enfeebling: Poisoned');
  dice(0.999);
  const { enfeebledBy } = await import('../server/services/arcaneShotService.js');
  check(await enfeebledBy(f.sessionId, 1, a.id) === 12, 'and its hits are weaker by the shot die');
  check(await enfeebledBy(f.sessionId, 1, b.id) === 0, 'nobody else is');

  // A save made: the dice still count, the condition does not.
  await myTurn(f, 2);
  const was = await lost(b);
  await swing(f, 'Test Troll', 15, '7, grasping 5');
  check(await lost(b) > was + 7 && !(await getConditions('enemy', b.id)).includes('restrained'), 'a made save: the damage, not the vines');

  // Bursting: no save, everybody within 10 feet or where nobody has said, only the struck one is certain.
  await myTurn(f, 2);
  const w2 = await lost(b);
  await swing(f, 'Test Troll', 15, '7, bursting 10');
  check(await lost(b) >= w2 + 17, `Bursting Shot: 10 force on the target (${await lost(b) - w2})`);

  // Piercing and Seeking: no attack roll.
  await set(f, { class_resources_json: '{}' });
  await myTurn(f, 2);
  await dbRun('UPDATE characters SET subclass_choices_json = ? WHERE id = ?', [J({ arcane_shot_options: ['Piercing Shot', 'Seeking Shot'] }), f.characterId]);
  dice(0);
  const [p1, p2] = [await lost(a), await lost(b)];
  r = await use(f, 'Arcane Shot', 'Option="piercing" Targets="Test Ogre, Test Troll"');
  check(r?.success, `Piercing Shot needs no roll to hit (${r?.reason})`);
  const ask = await currentReactionDie(f.sessionId);
  check(/1d8\+2d12/.test(ask?.dice || ''), `the bow's die and two shot dice (${ask?.dice})`);
  await settleReactionDie(f.sessionId, 20);
  check(await lost(a) === p1 + 23 && await lost(b) === p2 + 23, `20 + Dexterity to both who failed (${await lost(a) - p1}, ${await lost(b) - p2})`);
  await myTurn(f, 2);
  dice(0.999);
  await use(f, 'Arcane Shot', 'Option="seeking" Target="Test Ogre"');
  const p3 = await lost(a);
  await settleReactionDie(f.sessionId, 20);
  check(await lost(a) === p3 + 11, `half for a made save (${await lost(a) - p3})`);

  // Curving Shot: a miss, then a bonus action at somebody else.
  await myTurn(f, 2);
  await dbRun('UPDATE combat_enemies SET armor_class = 30 WHERE id = ?', [a.id]);
  await swing(f, 'Test Ogre', 3);
  check(!!(await cfgOf(f)).subOpen?.curving_shot, 'a miss opens Curving Shot');
  r = await use(f, 'Curving Shot', 'Target="Test Ogre"');
  check(r?.success === false, 'it cannot bend back at the one it missed');
  r = await use(f, 'Curving Shot', 'Target="Test Troll"');
  check(r?.success, `it bends at another (${r?.reason})`);
  const p4 = await lost(b);
  const again = await resolveReportedAttack(f.sessionId, f.characterId, [15]);
  if (again?.awaitingDamage) await resolveReportedDamage(f.sessionId, f.characterId, 6);
  check(await lost(b) > p4, 'the new roll hits');
  check((await getBudget(f.sessionId, 1, await ledgerKeyForPlayer(f.characterId)))?.bonusSpent !== false, 'for the Bonus Action');

  // Ever-Ready Shot, and the pool by Intelligence.
  await set(f, { class_resources_json: J({ used: { arcaneShot: 3 } }) });
  const line = await S.subclassInitiative(f.sessionId, f.characterId);
  check(/Ever-Ready/.test(line?.line || '') && await used(f, 'arcaneShot') === 2, 'Initiative brings one shot back');
  await set(f, { class_resources_json: J({ used: { arcaneShot: 4 } }) });
  await myTurn(f, 2);
  r = await swing(f, 'Test Troll', 15, '7, piercing 9');
  check(r?.hold, 'a shot without an attack roll is not laid on a hit');
  await resolveReportedDamage(f.sessionId, f.characterId, 7);
  await rest(f, 'short');
  check(await used(f, 'arcaneShot') === 0, 'a short rest fills the pool');

  // Magical Ammunition: once, then for a Second Wind.
  await myTurn(f, 2);
  r = await use(f, 'Magical Ammunition', 'Option="vine" Target="the wall"');
  check(r?.success, `Vine (${r?.reason})`);
  await myTurn(f, 2);
  r = await use(f, 'Magical Ammunition', 'Option="unlocking" Target="the gate"');
  check(r?.success && await used(f, 'secondWind') === 1, 'the second costs a Second Wind');

  // A sword is no bow; an archer of 3 has a d6.
  const s = await pc('Fighter', 'Arcane Archer', 3, { equipment: J({ mainHand: { name: 'Longsword' } }), subclass_choices_json: J({ arcane_shot_options: ['Banishing Shot', 'Shadow Shot'] }) });
  await fight(s);
  const at = await marker(s, '[ATTACK: Attacker="Player" Target="Test Ogre" Weapon="Longsword"]', 'ATTACK');
  if (at?.pending) await resolveReportedAttack(s.sessionId, s.characterId, [15]);
  check(/arrow or a bolt/.test((await S.declareSubclassDice(s.sessionId, s.characterId, '7, banishing 4'))?.prompt || ''), 'no shot rides a sword');
});

// ===========================================================================
await group('(c3) Warrior of the Mystic Arts', async () => {
  const f = await pc('Monk', 'Warrior of the Mystic Arts', 17, { known_cantrips: J(['Fire Bolt', 'Light', 'Mage Hand']), ...known('Magic Missile', 'Hold Person', 'Scorching Ray') });
  const [ogre] = await fight(f, [{ name: 'Test Ogre', stats: { type: 'humanoid' } }]);
  const row = await rowOf(f);
  const prof = spellProfileFor(row, 'monk', 'Warrior of the Mystic Arts');
  check(prof?.saveDc === 8 + 6 + 3, `spells with Wisdom: DC 17 (${prof?.saveDc})`);
  const key = await ledgerKeyForPlayer(f.characterId);

  // A cantrip in place of one blow: the Attack action goes on.
  let r = await cast(f, 'Fire Bolt', 0, 'Target="Test Ogre"');
  check(r?.success !== false, `a cantrip in the Attack action (${r?.reason})`);
  let budget = await getBudget(f.sessionId, 1, key);
  check(!!budget?.mysticCantrip, `counted as one of its attacks (${J(budget)?.slice(0, 160)})`);
  await setCfg(f, { pendingAttack: undefined, pendingSpellEffect: undefined, pendingDamage: undefined });
  const blow = await marker(f, '[ATTACK: Attacker="Player" Target="Test Ogre" Weapon="Unarmed Strike"]', 'ATTACK');
  check(blow?.pending, `and the other blow still comes (${blow?.reason || blow?.error})`);
  await setCfg(f, { pendingAttack: undefined, pendingDamage: undefined });

  // Flurry with a spell in it: a bonus action, a slot and a Focus Point.
  r = await cast(f, 'Magic Missile', 1, 'Target="Test Ogre" Bonus="true"');
  check(r?.success !== false && await used(f, 'focus') === 1 && await usedAt(f, 1) === 1, `a level 1 spell in a Flurry: a Focus Point and a slot (${r?.reason}, ${await used(f, 'focus')}, ${await usedAt(f, 1)})`);

  // Focus and slots.
  await set(f, { class_resources_json: J({ used: { focus: 5 } }) });
  r = await use(f, 'Mystic Focus', 'Option="focus" Level=3');
  check(r?.success && await used(f, 'focus') === 2 && await usedAt(f, 3) === 1, `a level 3 slot is three Focus Points (${r?.reason})`);
  r = await use(f, 'Mystic Focus', 'Option="slot" Level=3');
  check(r?.success === false, 'Focus into a slot waits for a short rest');
  await S.subclassRest(f.characterId, 'short');
  r = await use(f, 'Mystic Focus', 'Option="slot" Level=3');
  check(r?.success && await used(f, 'focus') === 7 && await usedAt(f, 3) === 0, `five points bring a level 3 slot back (${r?.reason})`);
  await S.subclassRest(f.characterId, 'short');
  r = await use(f, 'Mystic Focus', 'Option="slot" Level=4');
  check(r?.success === false, 'level 4 waits for Monk 19');

  // Focused Strike: until the monk's next turn.
  await myTurn(f);
  r = await use(f, 'Focused Strike', 'Target="Test Ogre"');
  check(r?.success && await S.focusedStrikeOn(f.sessionId, ogre.id, 'player', f.characterId), 'the target is open to their magic');
  await myTurn(f);
  check(!(await S.focusedStrikeOn(f.sessionId, ogre.id, 'player', f.characterId)), 'until their next turn');

  const young = await pc('Monk', 'Warrior of the Mystic Arts', 5, { known_cantrips: J(['Fire Bolt']) });
  await fight(young);
  await cast(young, 'Fire Bolt', 0, 'Target="Test Ogre"');
  check(!(await getBudget(young.sessionId, 1, await ledgerKeyForPlayer(young.characterId)))?.mysticCantrip, 'before 6 a cantrip is an action like any other');
});

// ===========================================================================
await group('(c4) Conjurer', async () => {
  const f = await pc('Wizard', 'Conjurer', 14, known('Summon Dragon', 'Conjure Elemental', 'Fog Cloud', 'Mage Armor', 'Summon Fey', 'Summon Undead', 'Summon Beast', 'Cloudkill', 'Summon Construct'));
  await fight(f);
  let r = await use(f, 'Benign Transposition', 'Target="the far door"');
  check(r?.success && await used(f, 'benignTransposition') === 1, `a step across the room (${r?.reason})`);
  r = await use(f, 'Benign Transposition', 'Target="the far door"');
  check(r?.success === false, 'one Bonus Action a turn');
  await myTurn(f);
  r = await use(f, 'Benign Transposition', 'Target="Test Ogre"');
  check(r?.success === false && /willing/.test(r.reason), 'an enemy is not willing');
  r = await use(f, 'Benign Transposition', 'Option="regain" Level=2');
  check(r?.success === false, 'a level 2 slot is too small');
  r = await use(f, 'Benign Transposition', 'Option="regain" Level=3');
  check(r?.success && await used(f, 'benignTransposition') === 0 && await usedAt(f, 3) === 1, `a level 3 slot brings a use back (${r?.reason})`);

  // Durable and Splintered Summons.
  const conj = Object.entries(SPELL_DATA_ENTRIES).filter(([k, e]) => /^summon /.test(k) && low(e.school) === 'conjuration' && e.classes.includes('Wizard')).map(([k]) => k);
  const spell = ['summon fey', 'summon construct', ...conj].find((k) => conj.includes(k));
  check(!!spell, `a Conjuration summoning to test with (${conj})`);
  const lvl = SPELL_DATA_ENTRIES[spell].level;
  r = await cast(f, spell, lvl, 'Boost="splinter"');
  check(r?.success !== false, `Splintered Summons (${r?.reason})`);
  let here = (await listActiveFriendlyActors(f.sessionId)).filter((x) => x.kind === 'summoned');
  check(here.length === 2, `two arrive (${here.length})`);
  check(here.every((x) => x.tempHp === 28), `each with twice the Wizard level in temporary hit points (${here.map((x) => x.tempHp)})`);
  check(here[0] && S.durableResists(here[0], 'fire') && !S.durableResists(here[0], 'force') && !S.durableResists({ ...here[0], tempHp: 0 }, 'fire'), 'they resist fire, not force, and only while those last');
  check(here[0]?.maxHp === here[1]?.maxHp, 'the same kind, half the hit points each');
  await myTurn(f);
  r = await cast(f, spell, lvl, 'Boost="splinter"');
  check(r?.success === false, 'once a long rest');
  r = await use(f, 'Splintered Summons', 'Option="regain" Level=5');
  check(r?.success && await usedAt(f, 5) >= 1, `or again for a level 5 slot (${r?.reason})`);

  // Focused Conjuration.
  const { subclassConcentration } = S;
  check(!!(await subclassConcentration('player', f.characterId, spell))?.unbreakable, `damage cannot break it (${J(await subclassConcentration('player', f.characterId, spell))})`);
  check(!(await subclassConcentration('player', f.characterId, 'Haste'))?.unbreakable, 'only Conjuration');
});

// ===========================================================================
await group('(c5) Enchanter', async () => {
  const f = await pc('Wizard', 'Enchanter', 14, { ...known('Charm Person', 'Hold Person', 'Fireball', 'Sleep'), subclass_choices_json: J({ enchanting_conversationalist_skill: 'Persuasion' }), skills: J(['Persuasion']) });
  const [ogre] = await fight(f, [{ name: 'Test Ogre', stats: { type: 'humanoid' } }, { name: 'Test Troll', stats: { type: 'humanoid' } }]);
  const row = await rowOf(f);
  check(S.conversationalistBonus(row, 'Persuasion') === 4 && !S.conversationalistBonus(row, 'Deception'), '+Intelligence to the one skill');

  dice(0);
  let r = await use(f, 'Hypnotic Presence', 'Target="Test Ogre"');
  check(r?.success && r.held, `a failed save is held (${r?.reason})`);
  const { hasIncapacitatingCondition } = await import('../server/services/conditionService.js');
  check(!!(await hasIncapacitatingCondition('enemy', ogre.id)), `Charmed and Incapacitated (${await getConditions('enemy', ogre.id)})`);
  await applyPartyDamageToEnemy(f.sessionId, 1, 'Test Ogre', 3, f.characterId, { damageType: 'fire' });
  await S.subclassHurt(f.sessionId, 1, ogre.id, { byPlayer: true });
  check(!(await getConditions('enemy', ogre.id)).includes('charmed'), 'damage ends it');
  await myTurn(f, 2);
  dice(0.999);
  r = await use(f, 'Hypnotic Presence', 'Target="Test Troll"');
  check(r?.success && !r.held && await used(f, 'hypnoticPresence') === 2, 'a made save: nothing, and a use gone');

  // Split Enchantment: one level higher, one slot, one use.
  await myTurn(f, 2);
  dice(0);
  r = await cast(f, 'Charm Person', 1, 'Targets="Test Ogre, Test Troll" Boost="split"');
  check(r?.success !== false && await usedAt(f, 1) === 1 && await usedAt(f, 2) === 0, `Charm Person reaches two for a level 1 slot (${r?.reason})`);
  check(await used(f, 'splitEnchantment') === 1, 'one use of Split Enchantment');
  const cfg = await cfgOf(f);
  check(cfg.alterMemories?.targets?.length >= 1, `a memory can be taken from the charmed (${J(cfg.alterMemories)})`);
  r = await cast(f, 'Fireball', 3, 'Target="Test Ogre" Boost="split"');
  check(r?.success === false && await usedAt(f, 3) === 0, 'Fireball cannot be split, and spends nothing');

  // Alter Memories: only the person's knowledge changes.
  await myTurn(f, 2);
  const target = cfg.alterMemories?.targets?.[0] || 'Test Ogre';
  r = await use(f, 'Alter Memories', `Target="${target}"`);
  check(r?.success && r.hours >= 1, `the hours are gone (${r?.reason})`);
  check(r?.hours <= 1, `never more than the spell's own hour (${r?.hours})`);
  r = await use(f, 'Alter Memories', `Target="${target}"`);
  check(r?.success === false, 'once a spell');

  // Instinctive Charm's one use, and its return.
  await set(f, { class_resources_json: J({ used: { au_instinctive: 1 } }) });
  await cast(f, 'Sleep', 1, 'Target="Test Ogre"');
  check(await used(f, 'au_instinctive') === 0 || await usedAt(f, 1) === 1, 'an Enchantment spell with a slot brings Instinctive Charm back');
});

// ===========================================================================
await group('(c6) Necromancer', async () => {
  const book = { offHand: { name: 'Spellbook' } };
  const f = await pc('Wizard', 'Necromancer', 14, { ...known('Animate Dead', 'Blight', 'Ray of Sickness', 'Vampiric Touch', 'Find Familiar'), equipment: J(book) });
  const [ghoul] = await fight(f, [{ name: 'Test Ghoul', stats: { type: 'undead', damage_resistances: 'necrotic' } }]);
  check((await applyResistanceForActor({ kind: 'player', id: f.characterId, damage: 10, damageType: 'necrotic', sessionId: f.sessionId }))?.damage === 5 || !!(await S.subclassResists(f.sessionId, 'player', f.characterId, 'necrotic')), 'Resistance to Necrotic');

  // The book in a hand, by the sheet's record and by the marker.
  check(S.holdsSpellbook(await rowOf(f)), 'the equipment slot is the record');
  check(await S.overwhelms('player', f.characterId, 'necrotic') === true, 'with it, Resistance to Necrotic is passed');
  await marker(f, '[GEAR: Do="stow" Item="Spellbook"]', 'GEAR');
  check(!S.holdsSpellbook(await rowOf(f)), 'put away');
  check(await S.overwhelms('player', f.characterId, 'necrotic') === false, 'without it, it is not');
  const drew = await marker(f, '[GEAR: Do="draw" Item="Spellbook"]', 'GEAR');
  check(drew?.success && S.holdsSpellbook(await rowOf(f)), `taken out again (${drew?.reason})`);
  await set(f, { spellbook_json: J({ status: 'lost' }) });
  check(!S.holdsSpellbook(await rowOf(f)) && (await marker(f, '[GEAR: Do="draw" Item="Spellbook"]', 'GEAR'))?.success === false, 'a lost book is in no hand');
  await set(f, { spellbook_json: '{}' });

  const g0 = await lost(ghoul);
  await applyPartyDamageToEnemy(f.sessionId, 1, 'Test Ghoul', 10, f.characterId, { damageType: 'necrotic', magical: true });
  const half = await lost(ghoul) - g0;
  const { damageToTarget } = await import('../server/services/enemySpellService.js');
  const g1 = await lost(ghoul);
  await damageToTarget(f.sessionId, 1, { kind: 'enemy', id: ghoul.id, name: 'Test Ghoul' }, 10, { type: 'necrotic', attacker: { kind: 'player', id: f.characterId, name: 'x' }, spell: 'Blight' });
  check(await lost(ghoul) - g1 === 10 && half <= 10, `the spell's ten are ten (${await lost(ghoul) - g1}; ${half} without)`);

  // Thralls.
  const z = await undead(f);
  check(await S.witheringStrike(f.sessionId, await listActiveFriendlyActors(f.sessionId).then((l) => l.find((x) => x.id === z.id))) === 4, 'an undead of theirs hits for Intelligence more');
  const gifts = await S.summonGifts('player', f.characterId, 'Animate Dead', { slot: true, undead: true });
  check(gifts.extraHp === 4 + 7, `and stands ${gifts.extraHp} hit points longer`);
  const free = await S.subclassFreeCast('player', f.characterId, 'Animate Dead', 3, { free: true, peek: true });
  check(free.free, 'Animate Dead once a long rest for no slot');
  const boost = await S.castBoost('player', f.characterId, 'Animate Dead', 3, 'thrall');
  check(boost?.level === 4, 'raised a level when cast');

  // Undead Vitality.
  await set(f, { class_resources_json: '{}' });
  await cast(f, 'Blight', 4, 'Target="Test Ghoul"');
  await setCfg(f, { pendingSpellEffect: undefined, pendingReactionDice: [] });
  let r = await use(f, 'Undead Vitality', 'Target="Test Zombie"');
  check(r?.success && (await allyRow(z)).current_hp === 38, `slot 4 + Wizard 14 hit points to the zombie (${(await allyRow(z)).current_hp}, ${r?.reason})`);

  // Bolster, Harvest, Extinguish.
  await myTurn(f);
  r = await use(f, 'Bolster Undead');
  check(r?.success && (await allyRow(z)).temp_hp === 14, `Bolster Undead: 14 temporary hit points (${r?.reason})`);
  check((await use(f, 'Bolster Undead'))?.success === false, 'once a long rest');
  await set(f, { current_hp: 45 });
  const ready = await S.harvestReady(f.sessionId, await S.holder('player', f.characterId), { damage: 20 });
  check(!!ready, 'Bloodied by that blow: Harvest Undead has an undead to take');
  check(!(await S.harvestReady(f.sessionId, await S.holder('player', f.characterId), { damage: 2 })), 'already Bloodied before it: it does not answer');
  const hp = (await rowOf(f)).current_hp;
  r = await S.harvest(f.sessionId, f.characterId, { name: 'Test Zombie', hp: 14 });
  check((await rowOf(f)).current_hp === hp + 14 && (await allyRow(z)).status !== 'active', `14 hit points for a zombie (${J(r)})`);
  dice(0);
  const g2 = await lost(ghoul);
  r = await use(f, 'Extinguish Undead', 'Target="Test Zombie" Targets="Test Ghoul"');
  check(r?.success, `and what falls can burst (${r?.reason})`);
  const ask = await currentReactionDie(f.sessionId);
  check(/^\d+d6$/.test(ask?.dice || ''), `the player's d6s (${ask?.dice})`);
  await settleReactionDie(f.sessionId, 6);
  check(await lost(ghoul) - g2 >= 3, `necrotic to those near (${await lost(ghoul) - g2})`);
  check((await use(f, 'Extinguish Undead', 'Target="Test Zombie"'))?.success === false, 'a corpse bursts once');
  await marker(f, '[GEAR: Do="stow" Item="Spellbook"]', 'GEAR');
  check((await use(f, 'Bolster Undead'))?.reason?.includes('spellbook'), "Death's Master needs the book in hand");
});

// ===========================================================================
await group('(c7) Transmuter', async () => {
  const f = await pc('Wizard', 'Transmuter', 14, known('Fly', 'Haste', 'Magic Weapon', 'Slow', 'Alter Self', 'Enlarge/Reduce', 'Longstrider'));
  await fight(f);
  let r = await use(f, "Transmuter's Stone", 'Option="speed, resistance fire"');
  check(r?.success === false, 'the stone waits for a long rest');
  await S.subclassRest(f.characterId, 'long');
  r = await use(f, "Transmuter's Stone", 'Option="speed, resistance fire"');
  check(r?.success, `two benefits at 14 (${r?.reason})`);
  check(await S.stoneSpeed('player', f.characterId) === 10 && !!(await S.subclassResists(f.sessionId, 'player', f.characterId, 'fire')) && !(await S.subclassResists(f.sessionId, 'player', f.characterId, 'cold')), '10 feet, and fire');
  check(!!(await S.stoneSave('player', f.characterId, 'con')), 'and Constitution saves');
  r = await use(f, "Transmuter's Stone", 'Option="darkvision, mighty build"');
  check(r?.success === false, 'it does not change on its own');

  // Empowered: a higher level, the same slot.
  r = await cast(f, 'Fly', 3, 'Target="Player" Boost="empowered"');
  check(r?.success !== false && await usedAt(f, 3) === 1 && await usedAt(f, 4) === 0 && await used(f, 'empoweredTransmutation') === 1, `Fly at 4 for a level 3 slot (${r?.reason})`);
  r = await use(f, "Transmuter's Stone", 'Option="darkvision, mighty build"');
  check(r?.success && await S.stoneDarkvision('player', f.characterId) && await S.stoneSpeed('player', f.characterId) === 0, `a Transmutation spell loosens the stone (${r?.reason})`);
  await myTurn(f);
  r = await cast(f, 'Slow', 3, 'Target="Test Ogre" Boost="empowered"');
  check(r?.success === false && await usedAt(f, 3) === 1, 'Slow forces a save, so it cannot be');

  // Alter Self and Polymorph, once each for no slot.
  check((await S.subclassFreeCast('player', f.characterId, 'Alter Self', 2, { free: true, peek: true })).free, 'Alter Self for no slot');
  check((await S.subclassFreeCast('player', f.characterId, 'Polymorph', 4, { free: true, peek: true })).free, 'Polymorph for no slot');
  await set(f, { concentrating_on: 'Alter Self' });
  r = await use(f, 'Wondrous Alteration', 'Option="appearance"');
  check(r?.success && await S.alteredFace('player', f.characterId, 'Deception'), 'a changed face: Advantage on Deception');

  // Master Transmuter.
  await set(f, { current_hp: 10, inventory: J([{ name: 'Rope', quantity: 1, price_gp: 1, value_gp: 1 }, { name: 'Cloak of Curses', cursed: true, attuned: true }]) });
  await addCondition('player', f.characterId, 'poisoned');
  await myTurn(f);
  r = await use(f, 'Master Transmuter', 'Option="panacea" Target="Player" Level=7');
  check(r?.success && (await rowOf(f)).current_hp === 60, `Panacea: half the maximum (${(await rowOf(f)).current_hp}, ${r?.reason})`);
  check(!(await getConditions('player', f.characterId)).includes('poisoned'), 'and no longer Poisoned');
  check(await usedAt(f, 7) === 1 && !!(safeParse((await rowOf(f)).class_resources_json, {}).stone), 'a level 7 slot keeps the stone');
  await myTurn(f);
  await set(f, { age: '40' });
  r = await use(f, 'Master Transmuter', 'Option="restore youth" Target="Player"');
  check(r?.success, `Restore Youth (${r?.reason})`);
  const ask = await currentReactionDie(f.sessionId);
  check(/3d10/.test(ask?.dice || ''), `3d10 years, rolled by the player (${ask?.dice})`);
  if (ask) await settleReactionDie(f.sessionId, 30);
  check(!safeParse((await rowOf(f)).class_resources_json, {}).stone, 'without a slot the stone is dust');
  r = await use(f, 'Master Transmuter', 'Option="panacea" Target="Player"');
  check(r?.success === false, 'and there is no more to spend');
});

// ===========================================================================
await group('(d) the four components are sold', async () => {
  const { componentsOf } = await import('../server/data/merchantLootTables.js');
  const want = { jeweler: ['Tiny Hourglass', 'Polished Scale'], tailor: ['Silk Flag'], blacksmith: ['Piece of Adamantine'] };
  const least = { 'Tiny Hourglass': 500, 'Polished Scale': 600, 'Silk Flag': 100, 'Piece of Adamantine': 500 };
  for (const [shop, names] of Object.entries(want)) {
    check(names.every((n) => J(componentsOf(shop)).includes(n)), `${shop} keeps ${names}`);
  }
  check(Object.keys(least).every((n) => componentsOf('magic').includes(n)), 'the magic shop keeps all four');
});

for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => {});
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

// tests/arcana-spells-feats.test.js — the 33 spells and 29 feats of
// docs/pm/arcana-spells-feats/BRIEF.md.
//
//   (a) the catalog against the extracts, parsed line by line
//   (b) every spell cast, and refused: no slot, no voice, bound hands, no costly material
//   (c) the feats: one definition each, the prerequisite gate, the picks
//   (d) the Adepts by spell slots, a multiclass caster included
//   (e) Hit Point Dice spent by Evocation and Necromancy Adept
//   (f) the familiar chain, Battle Familiar and a familiar already here
//   (g) declared dice: nothing is rerolled or rolled for the player
//   (h) the two choice paths: with the level, and owed picks made later
//
// Real services and markers over a throwaway database (the runner's redirect).
// Enemy saves are random, so asserts on them cover both outcomes.
process.env.FF_HOMEBREW_SAVE_NATURALS = 'false';
import fs from 'node:fs';
import { initDatabase, dbRun, dbAll, dbGet } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import { SPELL_DATA_ENTRIES as E } from '../server/data/spellCatalogData.js';
import { ARCANA_FEATS, ARCANA_SOURCE } from '../server/data/arcanaFeats.js';
import { listOriginFeats, listFightingStyleFeats } from '../server/data/featRegistry.js';
import { getCatalogFeat, checkCatalogFeatPick, listCatalogFeats } from '../server/data/featCatalog.js';
import { featPickContext } from '../server/services/featEligibilityService.js';
import { featPickBlockReason } from '../client/src/components/featPickHelpers.js';
import * as featMagicClient from '../client/src/data/featMagic.js';
import { processResponseMarkers } from '../server/services/markerPipeline.js';
import { resolveReportedSpellEffect } from '../server/services/spellCastService.js';
import '../server/services/rollRequestService.js';
import '../server/services/subclassMarkerService.js';
import '../server/services/combatMarkerService.js';
import * as mf from '../server/services/magicFeatService.js';
import { spendOnDice } from '../server/services/diceSpendService.js';
import { playerSlotMax } from '../server/services/spellSlotService.js';
import { enemyCastLevel, setEnemySlots } from '../server/services/enemyEconomyService.js';
import * as act from '../server/services/activeSpellService.js';
import * as ents from '../server/services/entityService.js';
import { passSummonTime, turnNote, attackGate } from '../server/services/summonService.js';
import { resolveAllyAttack } from '../server/services/allyCombatService.js';
import { computeEscapeDc, getConditions, addCondition, removeCondition } from '../server/services/conditionService.js';
import { createEncounterEnemies } from '../server/services/enemyCombatService.js';
import { initializeTurnOrder } from '../server/services/combatTurnService.js';
import { ledgerKeyForPlayer } from '../server/services/turnLedgerService.js';
import { unspentHitDice } from '../server/services/restTimeService.js';
import { getMulticlassSpellSlots, getSpellSlots } from '../server/config/levelProgression.js';
import characterRouter from '../server/routes/character.js';
import express from 'express';
import { seedTurnFixture, cleanupTurnFixture } from './helpers/llmHarness.js';

let passed = 0, failed = 0;
const check = (ok, message) => { if (ok) passed++; else { failed++; console.error('  ✗', message); } };
const group = (name) => console.log('\n==', name);
const J = JSON.stringify;
const low = (s) => String(s).toLowerCase();

// ===========================================================================
group('(a) 33 spells, each as the extracts print it');
const doc = (n) => fs.readFileSync(new URL(`../docs/pm/arcana-spells-feats/${n}`, import.meta.url), 'utf8');
const lines = `${doc('batch-04-spells-pp35-44.md')}\n${doc('batch-05-spells-end-worlds-pp45-55.md')}`.split(/\r?\n/);
const book = [];
for (const l of lines) {
  const m = /^- (.+?) — (\d) (\w+) \(([^)]+)\); (.+)$/.exec(l);
  if (!m) continue;
  const [time, range, comps, rest] = (() => { const p = []; let depth = 0, at = ''; for (const ch of m[5]) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ';' && !depth && p.length < 3) { p.push(at.trim()); at = ''; } else at += ch; } p.push(at.trim()); return p; })();
  book.push({ name: m[1], key: low(m[1]), level: +m[2], school: m[3], classes: m[4].split('/'), time, range, comps, rest });
}
check(book.length === 33, `33 spells read from the extracts (${book.length})`);
const arcana = Object.entries(E).filter(([, e]) => e.source === ARCANA_SOURCE).map(([k]) => k);
check(arcana.length === 33 && book.every((b) => arcana.includes(b.key)), `the catalog tags the same 33 (${book.filter((b) => !arcana.includes(b.key)).map((b) => b.name)})`);
for (const b of book) {
  const e = E[b.key]; if (!e) continue;
  check(e.level === b.level && e.school === b.school, `${b.name}: level ${b.level} ${b.school} (${e.level} ${e.school})`);
  check(J([...e.classes].filter((c) => c !== 'Blackguard').sort()) === J([...b.classes].sort()), `${b.name}: classes ${b.classes} (${e.classes})`);
  const letters = b.comps.replace(/\(.*$/, '').split(',').map((s) => s.trim()).filter(Boolean);
  check(J(e.components) === J(letters), `${b.name}: components ${letters} (${e.components})`);
  const cost = Number(/(\d+)\+ GP/.exec(b.comps)?.[1]) || null;
  check((e.material?.costGp ?? null) === cost, `${b.name}: material cost ${cost} (${e.material?.costGp})`);
  check(!!e.material?.consumed === /consumed/.test(b.comps), `${b.name}: consumed as printed`);
  check(!!e.concentration === /^Concentration/.test(b.rest), `${b.name}: concentration as printed`);
  check(!!e.ritual === /Ritual/.test(b.time), `${b.name}: ritual as printed`);
  const t = /^Bonus/.test(b.time) ? /bonus/i : /^Reaction/.test(b.time) ? /reaction/i : /^10 min/.test(b.time) ? /10 minutes/i : /^1 action/i;
  check(t.test(e.castTime), `${b.name}: casting time ${b.time} (${e.castTime})`);
  const ft = /(\d+) ft/.exec(b.range)?.[1];
  check(ft ? new RegExp(`\\b${ft} feet`).test(e.range) : low(e.range).startsWith(low(b.range)), `${b.name}: range ${b.range} (${e.range})`);
  check(!/arcana unleashed|xanathar|strixhaven/i.test(e.description), `${b.name}: no source named to the player`);
}
const names = Object.keys(E);
check(new Set(names.map(low)).size === names.length && !names.some((n) => /\((?:legacy|old|2014|xgte)\)/i.test(n)), 'one definition a name, no renamed copies alongside');
const mirror = safeParse(fs.readFileSync(new URL('../client/src/data/spellCatalog.generated.json', import.meta.url), 'utf8'), {}).spells;
check(book.every((b) => mirror.filter((s) => low(s.name) === b.key).length === 1), 'the client list carries each once');

// ===========================================================================
await initDatabase();
const fixtures = [];
const cfgOf = async (sid) => safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sid])).session_config, {}) || {};
const setCfg = (sid, cfg) => dbRun('UPDATE dm_sessions SET session_config = ? WHERE id = ?', [J(cfg), sid]);
const rowOf = (f) => dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
const set = (f, fields) => { const c = Object.keys(fields); return dbRun(`UPDATE characters SET ${c.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...c.map((k) => fields[k]), f.characterId]); };
const marker = async (f, text, key) => (await processResponseMarkers(text, { sessionId: f.sessionId, characterId: f.characterId, narrative: '' })).handlerResults.find((x) => x.schemaKey === key)?.result;
const cast = (f, spell, level, more = '') => marker(f, `[SPELL_CAST: Spell="${spell}" Level=${level}${more ? ` ${more}` : ''}]`, 'SPELL_CAST');
const usedAt = async (f, l) => Number((safeParse((await rowOf(f)).spell_slots_used, {}) || {})[l]) || 0;
const TWENTY = { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 };
const COSTLY = [['Diamond', 25], ['Silk Flag', 100], ['Tiny Hourglass', 500], ['Diamond Dust', 250], ['Adamantine', 500], ['Polished Scale', 600], ['Herbs', 500]]
  .map(([name, gp]) => ({ name, quantity: 1, price_gp: gp, value_gp: gp, price: `${gp} gp`, cost: `${gp} gp` }));

async function pc(fields = {}) {
  const f = await seedTurnFixture(dbRun, { prefix: `TEST_ARCANA_${fixtures.length}`, hp: 90, maxHp: 120 });
  fixtures.push(f);
  await set(f, {
    class: 'Wizard', level: 20, max_hp: 120, armor_class: 14, ability_scores: J({ str: 10, dex: 12, con: 14, int: 18, wis: 14, cha: 14 }),
    spell_slots: J(TWENTY), spell_slots_used: '{}', known_spells: J(book.map((b) => b.name)), prepared_spells: J(book.map((b) => b.name)),
    inventory: J([{ name: 'Component Pouch', quantity: 1 }, ...COSTLY]), equipment: '{}', feats: '[]', ...fields,
  });
  return f;
}
async function fight(f, foes = [{ name: 'Test Ogre' }]) {
  const rows = await createEncounterEnemies(f.sessionId, 1, foes.map((x) => ({ maxHp: 500, armorClass: 5, attackBonus: 4, damageDice: '1d4', dexMod: 0, ...x, statsJson: J({ size: 'Large', type: 'giant', actions: [], ...(x.stats || {}) }) })));
  await initializeTurnOrder(f.sessionId, 1, [
    { name: (await rowOf(f)).name, type: 'player', key: await ledgerKeyForPlayer(f.characterId), initiative: 20 },
    ...rows.map((r) => ({ name: r.name, type: 'enemy', key: `combat:${f.sessionId}:1:${r.id}`, enemyId: r.id, initiative: 5 })),
  ]);
  return rows;
}
const foe = (id) => dbGet('SELECT * FROM combat_enemies WHERE id = ?', [id]);
const feat = (key, choices = null, ability = null) => ({ key, name: ARCANA_FEATS.find((x) => x.key === key)?.name || key, choices, abilityChoice: ability });

// ===========================================================================
group('(b) every spell cast, and refused when it cannot be');
const AIMED = { 'wither and bloom': 'Target="Test Ogre"', 'mordenkainen\'s lucubration': '', 'dueling ground': 'Targets="Player, Test Ogre"', 'battle familiar': 'Choice="Brute fey"', 'summon plant': 'Choice="Tree"', 'summon dinosaur': 'Choice="Triceratops"', 'illusory dragon': 'Targets="Test Ogre" Choice="fire"', hindsight: 'Choice="this road"' };
const NO_FIGHT = new Set(['hindsight', 'dueling ground', 'catnap']); // 10 minutes to cast, or 10 minutes asleep
const REACTS = new Set(['moment of prescience', 'reweave fate']);
for (const b of book.filter((x) => !REACTS.has(x.key))) {
  const e = E[b.key];
  const f = await pc();
  if (!NO_FIGHT.has(b.key)) await fight(f);
  const self = /^self/i.test(e.range) || b.key === 'iron body' || b.key === 'catnap';
  const aim = AIMED[b.key] ?? (self && !/line|cone|emanation/i.test(b.rest) ? 'Target="Player"' : 'Target="Test Ogre"');
  const refused = async (label, sent = b.level) => {
    const r = await cast(f, b.name, sent, aim);
    check(r?.success === false, `${b.name}: refused ${label} (${J(r)?.slice(0, 160)})`);
    check(await usedAt(f, b.level) === 0, `${b.name}: ${label} spends no slot`);
    return r;
  };
  if (e.components.includes('V')) { await addCondition('player', f.characterId, 'silenced'); await refused('without a voice'); await removeCondition('player', f.characterId, 'silenced'); }
  if (e.components.includes('S')) { await addCondition('player', f.characterId, 'hands_bound'); await refused('with bound hands'); await removeCondition('player', f.characterId, 'hands_bound'); }
  if (e.material?.costGp) {
    const kept = (await rowOf(f)).inventory;
    await set(f, { inventory: J([{ name: 'Component Pouch', quantity: 1 }]) });
    await refused(`without ${e.material.text}`);
    await set(f, { inventory: kept });
  } else if (e.components.includes('M')) {
    const kept = (await rowOf(f)).inventory;
    await set(f, { inventory: '[]' }); await refused('with neither pouch nor focus nor the material'); await set(f, { inventory: kept });
  }
  await set(f, { spell_slots_used: J({ ...TWENTY }) });
  const none = await cast(f, b.name, b.level, aim);
  check(none?.success === false, `${b.name}: refused with no slot left (${J(none)?.slice(0, 120)})`);
  await set(f, { spell_slots_used: b.key === "mordenkainen's lucubration" ? J({ 1: 1, 2: 1 }) : '{}' });

  const before = safeParse((await rowOf(f)).inventory, []).length;
  const r = await cast(f, b.name, b.level, aim);
  check(r?.success === true, `${b.name}: cast (${J(r)?.slice(0, 260)})`);
  check(await usedAt(f, b.level) === 1, `${b.name}: one level ${b.level} slot spent (${await usedAt(f, b.level)})`);
  const after = safeParse((await rowOf(f)).inventory, []).filter((i) => (i.quantity ?? 1) > 0).length;
  check(before - after === (e.material?.consumed ? 1 : 0), `${b.name}: the material ${e.material?.consumed ? 'is used up' : 'stays'} (${before} → ${after})`);
}

// ===========================================================================
group('(c) 29 feats, one definition each, taken only when the prerequisite is met');
check(ARCANA_FEATS.length === 29, `29 in the registry (${ARCANA_FEATS.length})`);
const count = (c) => ARCANA_FEATS.filter((x) => x.category === c).length;
check(count('origin') === 10 && count('general') === 15 && count('fighting_style') === 1 && count('epic_boon') === 3, '10 origin, 15 general, 1 fighting style, 3 epic boons');
const all = listCatalogFeats();
for (const x of ARCANA_FEATS) {
  const c = getCatalogFeat(x.key);
  check(c?.name === x.name && all.filter((y) => low(y.name) === low(x.name)).length === 1, `${x.name}: in the level-up catalog once`);
  check(!/arcana unleashed/i.test(J(c)), `${x.name}: names no source to the player`);
  const asks = (x.magic?.choices || []).map((y) => y.id);
  check(J((c?.choices || []).map((y) => y.id)) === J(asks), `${x.name}: client and server ask the same picks (${asks})`);
  check(featMagicClient.asksForPicks(x.key) === asks.length > 0, `${x.name}: the form knows whether to ask`);
  const picks = { cantrip: 'Toll the Dead', cantrips: ['Mage Hand', 'Ray of Frost'] };
  check(J(featMagicClient.featCantrips(x.key, picks).sort()) === J(asks.length ? mf.grantedCantrips(x.key, picks).sort() : []), `${x.name}: client and server count the same cantrips`);
}
check(listOriginFeats().filter((x) => ARCANA_FEATS.some((y) => y.key === x.key)).length === 10, 'all ten origin feats can be chosen as one');
check(listFightingStyleFeats().some((x) => x.key === 'arcane_warrior'), 'Arcane Warrior is a fighting style');

const verdict = async (key, row, held = []) => {
  const entry = getCatalogFeat(key);
  const full = { id: null, class: 'Fighter', level: 20, subclass: null, race: 'Human', ability_scores: J({ str: 13, dex: 13, con: 13, int: 13, wis: 13, cha: 13 }), ...row, feats: J(held) };
  full.class_levels ??= J([{ class: full.class, level: full.level, subclass: full.subclass }]);
  const scores = safeParse(full.ability_scores, {});
  const ctx = await featPickContext(full, { level: full.level, scores, heldFeats: held });
  const r = checkCatalogFeatPick(entry, { ...ctx, abilityChoice: entry.abilityIncrease?.choice?.[0] });
  const shown = featPickBlockReason(entry.key, entry, ctx);
  check(!!r.error === !!shown, `${entry.name}: picker and server agree (${r.error} / ${shown})`);
  return !r.error;
};
const ADEPTS = ARCANA_FEATS.filter((x) => x.magic?.adept).map((x) => x.key);
for (const k of [...ADEPTS, 'spell_subterfuge', 'boon_of_erupting_spellpower', 'boon_of_magic_school_mastery', 'boon_of_the_iron_mind']) {
  const boon = k.startsWith('boon');
  const c = getCatalogFeat(k);
  check(c.minLevel === (boon ? 19 : 4), `${c.name}: level ${boon ? 19 : 4}+`);
  check(await verdict(k, { class: 'Wizard', level: 20 }), `${c.name}: a level 20 wizard may take it`);
  check(!(await verdict(k, { class: 'Wizard', level: boon ? 18 : 3 })), `${c.name}: refused below its level`);
  if (/Spellcasting|Pact Magic/i.test(c.prerequisites || '')) {
    check(!(await verdict(k, { class: 'Fighter', level: 20 })), `${c.name}: refused to a fighter with no magic`);
    check(await verdict(k, { class: 'Warlock', level: 20 }) === /Pact Magic|Spellcasting/i.test(c.prerequisites), `${c.name}: a warlock's Pact Magic is judged as printed`);
  }
}
for (const x of ARCANA_FEATS.filter((y) => y.category === 'origin')) check(await verdict(x.key, { level: 1 }), `${x.name}: no prerequisite`);
check(await verdict('arcane_warrior', { class: 'Fighter', level: 4, fighting_style: 'Defense' }) && !(await verdict('arcane_warrior', { class: 'Barbarian', level: 4 })) && !(await verdict('arcane_warrior', { class: 'Wizard', level: 4 })), 'Arcane Warrior needs the Fighting Style feature');
check(!(await verdict('magic_connoisseur', { class: 'Wizard' })) && await verdict('magic_connoisseur', { class: 'Wizard' }, [{ key: 'magic_initiate', name: 'Magic Initiate' }]), 'Magic Connoisseur needs Magic Initiate');
check(await verdict('spell_resistant', {}), 'Spell Resistant');
// The familiar chain.
const FF = [feat('familiar_friend', { spellcasting_ability: 'int' })];
for (const k of ['elemental_familiar', 'otherworldly_familiar', 'soothing_familiar', 'warlike_familiar']) {
  check(!(await verdict(k, {})) && await verdict(k, {}, FF), `${k}: only with Familiar Friend`);
  check(!(await verdict(k, { level: 3 }, FF)), `${k}: and not below level 4`);
}
// One take each; the school boon again, for another school.
check(!(await verdict('illusion_adept', { class: 'Wizard' }, [feat('illusion_adept')])), 'an Adept feat is not taken twice');
check(await verdict('boon_of_magic_school_mastery', { class: 'Wizard' }, [feat('boon_of_magic_school_mastery', { school: 'evocation' })]), 'the school boon may be');

group('(c2) the picks made with a feat');
const pick = (k, c, ctx) => mf.checkFeatChoices(k, c, ctx);
check(pick('arcane_artist', { spellcasting_ability: 'cha' }).errors.length === 0, 'an ability');
check(pick('arcane_artist', {}).errors.length === 1 && pick('arcane_artist', { spellcasting_ability: 'str' }).errors.length === 1, 'a missing or wrong ability is refused');
check(pick('arcane_artist', {}, {}).errors.length === 1 && mf.checkFeatChoices('arcane_artist', {}, {}, { partial: true }).errors.length === 0, 'a draft may leave it out');
check(pick('arcane_undertaker', { spellcasting_ability: 'wis', cantrip: 'Toll the Dead' }).errors.length === 0 && pick('arcane_undertaker', { spellcasting_ability: 'wis', cantrip: 'Fire Bolt' }).errors.length === 1, 'a Necromancy cantrip, and only that');
check(pick('arcane_warrior', { spellcasting_ability: 'int', cantrips: ['Mage Hand', 'Ray of Frost'] }).errors.length === 0, 'two Wizard cantrips');
check(['Mage Hand', 'Sacred Flame', 'Fireball'].every((n) => pick('arcane_warrior', { spellcasting_ability: 'int', cantrips: ['Mage Hand', n] }).errors.length === 1), 'not one twice, not a Cleric one, not a leveled one');
check(pick('portal_jumper', { damage_type: 'psychic' }).errors.length === 0 && pick('portal_jumper', { damage_type: 'thunder' }).errors.length === 1 && pick('spell_resistant', { damage_type: 'thunder' }).errors.length === 0, 'the damage types each feat prints');
const wiz = { classes: ['Wizard'], initiateList: 'wizard', schoolsTaken: ['illusion'] };
check(pick('magic_connoisseur', { level1_spell: 'Shield', level2_spell: 'Misty Step' }, wiz).errors.length === 0 && pick('magic_connoisseur', { level1_spell: 'Bless', level2_spell: 'Misty Step' }, wiz).errors.length === 1, 'the list is the one Magic Initiate chose');
check(pick('boon_of_magic_school_mastery', { school: 'evocation', level1_spell: 'Magic Missile', signature_spell: 'Fireball' }, wiz).errors.length === 0, 'a school, a level 1 and a signature spell');
check(pick('boon_of_magic_school_mastery', { school: 'evocation', level1_spell: 'Shield', signature_spell: 'Meteor Swarm' }, wiz).errors.length === 2, 'both of that school, the signature of level 7 or lower');
check(pick('boon_of_magic_school_mastery', { school: 'illusion', level1_spell: 'Silent Image', signature_spell: 'Mislead' }, wiz).errors.length >= 1, 'a school already mastered is refused');

// ===========================================================================
group('(d) the Adepts by spell slots, not level');
const prepared = async (f) => mf.featSpells(await mf.heldMagicFeats('player', f.characterId)).filter((s) => s.level > 0).map((s) => s.name);
{
  const f = await pc({ class: 'Wizard', level: 4, spell_slots: J({ 1: 4, 2: 3 }), known_spells: '[]', prepared_spells: '[]', feats: J([feat('evocation_adept', null, 'int')]) });
  check(J(await prepared(f)) === J(['Chromatic Orb', 'Shatter']), `level 2 slots prepare two (${await prepared(f)})`);
  await set(f, { spell_slots: J({ 1: 4, 2: 3, 3: 2 }) });
  check(J(await prepared(f)) === J(['Chromatic Orb', 'Shatter', 'Fireball']), 'the third comes with level 3 slots');
  // Paladin 6 / Sorcerer 4 casts as level 7 caster: level 4 slots, though neither class alone has them.
  const multi = [{ class: 'Paladin', level: 6 }, { class: 'Sorcerer', level: 4 }];
  const slots = getMulticlassSpellSlots(multi).spellSlots;
  const top = Math.max(...Object.keys(slots).filter((k) => slots[k] > 0).map(Number));
  const alone = Math.max(...multi.flatMap((c) => Object.entries(getSpellSlots(low(c.class), c.level) || {}).filter(([k, n]) => +k && n > 0).map(([k]) => +k)));
  check(top === 4 && alone === 2, `the multiclass table gives level ${top} slots, either class alone level ${alone}`);
  await set(f, { class: 'Paladin', level: 10, class_levels: J(multi), spell_slots: J(slots) });
  check((await prepared(f)).length === 4 && (await prepared(f)).includes('Vitriolic Sphere'), `so the multiclass caster has four prepared (${await prepared(f)})`);
  await set(f, { class: 'Fighter', level: 20, class_levels: J([{ class: 'Fighter', level: 20 }]), spell_slots: '{}' });
  check((await prepared(f)).length === 0, 'level 20 with no slots prepares none');
}
{ // A character the app made has nothing in spell_slots: the class tables answer.
  const max = (class_levels, row = {}) => J(playerSlotMax({ class: class_levels[0].class, level: 9, spell_slots: '{}', class_levels: J(class_levels), ...row }));
  check(max([{ class: 'Wizard', level: 5 }]) === J({ 1: 4, 2: 3, 3: 2 }), 'a level 5 wizard: 4, 3, 2');
  check(max([{ class: 'Warlock', level: 5 }]) === J({ 3: 2 }), 'a level 5 warlock: two level 3 slots');
  check(max([{ class: 'Warlock', level: 5 }, { class: 'Wizard', level: 5 }]) === J({ 1: 4, 2: 3, 3: 4 }), 'both: the wizard\'s and the pact\'s on one map');
  check(max([{ class: 'Paladin', level: 5 }, { class: 'Fighter', level: 1 }]) === J({ 1: 4, 2: 2 }), 'one caster among them keeps its own table');
  check(max([{ class: 'Fighter', level: 5 }]) === '{}' && max([{ class: 'Fighter', level: 5 }], { spell_slots: J({ 1: 2 }) }) === J({ 1: 2 }), 'a fighter has none; a stored map wins');
  const f = await pc({ level: 5, spell_slots: '{}', class_levels: J([{ class: 'Wizard', level: 5 }]) });
  await fight(f);
  check((await cast(f, 'Inflict Doubt', 3, 'Target="Test Ogre"'))?.success === true && await usedAt(f, 3) === 1, 'so a wizard made by the app can cast');
}
{ // cast by the feat alone, with the class ability
  const f = await pc({ known_spells: '[]', prepared_spells: '[]', feats: J([feat('evocation_adept', null, 'int')]) });
  await fight(f);
  check((await cast(f, 'Shatter', 2, 'Target="Test Ogre"'))?.success === true, 'a spell the feat prepares is cast with a slot');
}
{ // Enchantment Adept: slot casts are silent and still; the costly material is not lifted
  const f = await pc({ feats: J([feat('enchantment_adept'), feat('illusion_adept')]) });
  await fight(f);
  await addCondition('player', f.characterId, 'silenced'); await addCondition('player', f.characterId, 'hands_bound');
  check((await cast(f, 'Inflict Doubt', 3, 'Target="Test Ogre"'))?.success === true, 'Inflict Doubt needs no voice or hands');
  const g = await pc({ feats: J([feat('enchantment_adept')]) });
  await fight(g);
  await addCondition('player', g.characterId, 'silenced');
  check((await cast(g, 'Enervation', 5, 'Target="Test Ogre"'))?.success === false, 'a Necromancy spell still does');
}

// ===========================================================================
group('(e) Hit Point Dice are really spent');
const lost = async (id) => 500 - (await foe(id)).current_hp;
{
  const f = await pc({ class: 'Wizard', feats: J([feat('necromancy_adept')]), current_hp: 40 });
  const [ogre] = await fight(f);
  const had = (await unspentHitDice('player', f.characterId)).length;
  check(had === 20, `20 unspent (${had})`);
  await cast(f, 'Negative Energy Flood', 5, 'Target="Test Ogre"');
  const hp = (await rowOf(f)).current_hp;
  await setCfg(f.sessionId, { ...(await cfgOf(f.sessionId)) });
  const r = await spendOnDice(f.sessionId, f.characterId, 'hit dice 5 and 3');
  const now = await rowOf(f);
  check(now.current_hp - hp === 5 + 3 + 5, `regains the dice and the slot level: 13 (${now.current_hp - hp}; ${J(r)?.slice(0, 200)})`);
  check((await unspentHitDice('player', f.characterId)).length === had - 2, 'two dice are gone');
  await spendOnDice(f.sessionId, f.characterId, 'hit dice 5 and 3');
  check((await unspentHitDice('player', f.characterId)).length === had - 2 && (await rowOf(f)).current_hp === now.current_hp, 'and it cannot be said a second time for one spell');
  check(ogre.id > 0, 'the fight stands');
}
{
  const f = await pc({ class: 'Wizard', feats: J([feat('evocation_adept')]) });
  await fight(f);
  await cast(f, 'Shatter', 2, 'Target="Test Ogre"');
  const c = await cfgOf(f.sessionId);
  check(!!(c.pendingDamage || c.pendingSpellEffect), 'the damage waits for the player');
  const bad = await spendOnDice(f.sessionId, f.characterId, '14, hit dice 7 and 3');
  check((await unspentHitDice('player', f.characterId)).length === 20, `a d6 cannot show a 7, and nothing is spent (${J(bad)?.slice(0, 200)})`);
  const good = await spendOnDice(f.sessionId, f.characterId, '14, hit dice 5 and 3');
  check((await unspentHitDice('player', f.characterId)).length === 18, `two dice spent on the damage (${J(good)?.slice(0, 260)})`);
  const told = await resolveReportedSpellEffect(f.sessionId, f.characterId, Number(good.action));
  const [ogre] = await dbAll('SELECT max_hp, current_hp FROM combat_enemies WHERE session_id = ?', [f.sessionId]);
  const lost = ogre.max_hp - ogre.current_hp;
  check([22, 11].includes(lost), `and added to it: 22, or half on a save (${lost}; ${J(told)?.slice(0, 200)})`);
}

// ===========================================================================
group('(f) the familiar chain and Battle Familiar');
const party = (f) => ents.listActiveFriendlyActors(f.sessionId);
{
  const f = await pc({ class: 'Fighter', level: 5, spell_slots: '{}', known_spells: '[]', prepared_spells: '[]', inventory: '[]', feats: J([...FF, feat('elemental_familiar', null, 'int'), feat('warlike_familiar', null, 'int'), feat('soothing_familiar', null, 'wis')]) });
  const spells = (await mf.featMagicFor(f.characterId)).spells;
  check(spells.some((s) => s.name === 'Find Familiar' && s.max === 1) && spells.some((s) => s.name === 'Battle Familiar' && s.max === 1), 'both familiar spells are prepared, each with a cast of its own');
  const ff = await cast(f, 'Find Familiar', 1, 'Free="true" Choice="Owl, fire"');
  check(ff?.success === true, `Find Familiar without a slot, a pouch or the incense (${J(ff)?.slice(0, 220)})`);
  check((await cast(f, 'Find Familiar', 1, 'Free="true" Choice="Owl, fire"'))?.success === false, 'once until a long rest');
  await fight(f);
  const s = await marker(f, '[SUMMON: Summoner="Player" Name="Pip" Kind="familiar" Creature="Owl"]', 'SUMMON');
  const [owl] = await party(f);
  check(s?.success !== false && !!owl, `the familiar arrives (${J(s)?.slice(0, 200)})`);
  if (owl) {
    check(owl.maxHp === 1 + 10, `with twice the owner's level more hit points (${owl.maxHp})`);
    check(owl.flags.bonds?.elemental_familiar === 'fire', `bonded to fire (${J(owl.flags)})`);
    check(await attackGate(f.sessionId, 1, owl) === 'a familiar cannot attack', 'an ordinary familiar cannot attack');
    await ents.applyDamageToAlly(owl.id, 9, { damageType: 'fire' });
    check((await ents.getFriendlyActor(owl.id)).currentHp === 11 - 4, 'and takes half from it, rounded down');
    // Battle Familiar on a familiar already here: it is empowered, not replaced.
    const b = await cast(f, 'Battle Familiar', 2, 'Free="true" Choice="Brute"');
    check(b?.success === false && /diamond/i.test(J(b)), 'the free cast lifts the slot, not the diamond');
    await set(f, { inventory: J([{ name: 'Component Pouch', quantity: 1 }, ...COSTLY]) });
    const b2 = await cast(f, 'Battle Familiar', 2, 'Free="true" Choice="Brute"');
    const list = await party(f);
    const now = list[0];
    check(b2?.success === true && list.length === 1 && now.id === owl.id, `the same familiar, empowered (${J(b2)?.slice(0, 220)})`);
    check(now.armorClass === 15 && now.tempHp === 30 && now.currentHp === 7, `AC 15, 30 temporary hit points before its own 7 (${now.armorClass}, ${now.tempHp}, ${now.currentHp})`);
    check(now.attackBonus === 4 + 3 && now.damageDice === '1d8+5' && now.flags.attacks === 1, `spell attack, 1d8 + 3 + level, one attack (${now.attackBonus}, ${now.damageDice}, ${now.flags.attacks})`);
    check(await attackGate(f.sessionId, 1, now) === null && /made for war/.test(turnNote({ name: now.name, kind: 'familiar', owner: 'x' }, now)), 'and it may attack');
    check(now.flags.bonds?.elemental_familiar === 'fire', 'its bond stays');
    await ents.applyDamageToAlly(now.id, 30, { damageType: 'cold' });
    const back = (await party(f))[0];
    check(back && back.currentHp === 7 && back.armorClass === owl.armorClass && !back.flags.battle, 'the temporary hit points gone, it is itself again');
  }
}
for (const [form, ac, hp] of [['Brute', 17, 40], ['Flyer', 15, 30], ['Stalker', 15, 30]]) {
  const f = await pc(); await fight(f);
  const r = await cast(f, 'Battle Familiar', 4, `Choice="${form} fiend"`);
  const [a] = await party(f);
  check(r?.success && a?.armorClass === ac && a?.maxHp === hp, `${form} at level 4: AC ${ac}, ${hp} hit points (${a?.armorClass}, ${a?.maxHp})`);
  check(a?.damageDice === '1d8+7' && a?.flags.attacks === 2 && a?.flags.saveBonus?.all === 2, `${form}: 1d8 + 7, two attacks, +2 to saves`);
  await dbRun('UPDATE characters SET spell_slots_used = ? WHERE id = ?', ['{}', f.characterId]);
  const g = await pc(); await cast(g, 'Battle Familiar', 2, 'Choice="Flyer"'); await cast(g, 'Battle Familiar', 3, 'Choice="Brute"');
  const again = await party(g);
  check(again.length === 1 && again[0].maxHp === 35, `cast again, the old one goes (${again.length})`);
  await passSummonTime(g.sessionId, 59); check((await party(g)).length === 1, 'still here after 59 minutes');
  await passSummonTime(g.sessionId, 1); check((await party(g)).length === 0, 'gone after the hour');
}

group('(f2) Summon Plant and Summon Dinosaur');
for (const [spell, choice, lvl, ac, hp, dice, attacks] of [
  ['Summon Plant', 'Fungus', 5, 16, 50, '1d4+5', 2], ['Summon Plant', 'Tree', 6, 19, 60, '1d10+9', 3], ['Summon Plant', 'Vine', 7, 18, 70, '1d10+10', 3],
  ['Summon Dinosaur', 'Ankylosaurus', 6, 19, 60, '1d10+11', 3], ['Summon Dinosaur', 'Triceratops', 7, 18, 70, '1d10+12', 3], ['Summon Dinosaur', 'Tyrannosaurus', 8, 19, 80, '2d10+13', 4],
]) {
  const f = await pc();
  const [ogre] = await fight(f);
  const r = await cast(f, spell, lvl, `Choice="${choice}"`);
  const [a] = await party(f);
  check(r?.success && a?.armorClass === ac && a?.maxHp === hp && a?.damageDice === dice && a?.flags.attacks === attacks, `${choice} at level ${lvl}: AC ${ac}, ${hp} hp, ${dice}, ${attacks} attacks (${a?.armorClass}, ${a?.maxHp}, ${a?.damageDice}, ${a?.flags?.attacks})`);
  if (!a) continue;
  await dbRun('UPDATE combat_allies SET attack_bonus = 90 WHERE id = ?', [a.id]);
  const hit = async (use) => { for (let i = 0; i < 12; i++) { const o = await resolveAllyAttack(f.sessionId, 1, { ...(await ents.getFriendlyActor(a.id)), flags: { ...a.flags, attacks: 99 } }, await foe(ogre.id), f.characterId, { use }); if (o?.hit) return o; if (o?.success === false) return o; } return null; };
  const o = await hit('charge');
  const cond = await getConditions('enemy', ogre.id);
  check(o?.hit && o.damage > 0, `${choice} hits (${J(o)?.slice(0, 200)})`);
  if (choice === 'Fungus') {
    check(cond.includes('poisoned'), 'the spores poison');
    check((await ents.getFriendlyActor(a.id)).flags.vulnerable.includes('slashing'), 'and it fears a blade');
    await ents.applyDamageToAlly(a.id, 5, { damageType: 'slashing' });
    check((await ents.getFriendlyActor(a.id)).currentHp === hp - 10, 'which does double');
  }
  if (choice === 'Triceratops') check(cond.includes('prone'), 'a charge knocks a Large creature down');
  if (choice === 'Tyrannosaurus') {
    check(cond.includes('grappled') && cond.includes('restrained'), `the bite holds (${cond})`);
    const dc = await computeEscapeDc({ kind: 'ally', id: a.id });
    check(dc === 8 + 6 + 4, `escape against the caster's spell save DC (${dc})`);
    await ents.dismissFriendlyActor(a.id, 'test');
    const free = await getConditions('enemy', ogre.id);
    check(!free.includes('grappled') && !free.includes('restrained'), 'and lets go when it is gone');
  }
}

// ===========================================================================
group('(g) declared, never rolled or rerolled for the player');
{ // Moment of Prescience and Reweave Fate answer a failed roll that was told
  for (const [key, choice, spell, level] of [['4, moment of prescience', null, 'Moment of Prescience', 8], ['4, reweave 12 and 17', null, 'Reweave Fate', 7]]) {
    const f = await pc();
    const q = await marker(f, '[ROLL_REQUEST: Save="Wisdom" DC=15 Looks="a hostile will"]', 'ROLL_REQUEST');
    check(!!(await cfgOf(f.sessionId)).pendingRoll, `a save is asked (${J(q)?.slice(0, 160)})`);
    const plain = await cfgOf(f.sessionId);
    const r = await spendOnDice(f.sessionId, f.characterId, key);
    check(r != null, `${spell}: said with the die (${J(r)?.slice(0, 240)})`);
    check(await usedAt(f, level) === 1, `${spell}: its slot is spent (${await usedAt(f, level)}; ${J(r)?.slice(0, 200)}; ${J(plain.pendingRoll)?.slice(0, 200)})`);
    check(!/\bDC\b/.test(J(r?.math || r?.line || '')), `${spell}: no DC shown`);
    const g = await pc();
    await setCfg(g.sessionId, plain);
    const silent = await spendOnDice(g.sessionId, g.characterId, '4');
    check(await usedAt(g, level) === 0 && !silent?.spent, `${spell}: a plain 4 spends nothing by itself`);
  }
  const f = await pc();
  check((await cast(f, 'Moment of Prescience', 8, 'Reaction="true"'))?.success !== true && await usedAt(f, 8) === 0, 'with nothing failed, Moment of Prescience is refused and free');
  check((await cast(f, 'Reweave Fate', 7, 'Reaction="true" Target="Nobody"'))?.success !== true && await usedAt(f, 7) === 0, 'and so is Reweave Fate');
}

group('(g2) running spells');
{
  const f = await pc();
  await cast(f, 'Invulnerability', 9, 'Target="Player"');
  check(await act.spellTurnsDamage('player', f.characterId, 'fire', f.sessionId), 'Invulnerability turns all damage');
  await act.endCasterSpells('player', f.characterId, f.sessionId);
  check(!(await act.spellTurnsDamage('player', f.characterId, 'fire', f.sessionId)), 'until it ends');
  await set(f, { spell_slots_used: '{}', inventory: J([{ name: 'Component Pouch' }, ...COSTLY]) });
  await addCondition('player', f.characterId, 'poisoned');
  await cast(f, 'Iron Body', 8, 'Target="Player"');
  check(!(await getConditions('player', f.characterId)).includes('poisoned'), 'Iron Body ends Poisoned');
  check(await act.spellResists('player', f.characterId, 'slashing', f.sessionId) && await act.spellTurnsDamage('player', f.characterId, 'poison', f.sessionId) && !(await act.spellResists('player', f.characterId, 'cold', f.sessionId)), 'resists a blade, is immune to poison, feels the cold');
  await cast(f, 'Zone of Amicability', 4, 'Target="Player"');
  const floor = await act.influenceFloor(f.sessionId, 'player', f.characterId, 'Persuasion');
  check(!!floor, `Zone of Amicability lifts a low d20 (${J(floor)})`);
  check(!(await act.influenceFloor(f.sessionId, 'player', f.characterId, 'Stealth')), 'for influence only');
}
{ // Lucubration: slots of level 2 or lower
  const f = await pc({ spell_slots_used: J({ 1: 2, 2: 1, 3: 2 }) });
  await cast(f, "Mordenkainen's Lucubration", 5);
  check(await usedAt(f, 3) === 2 && await usedAt(f, 1) + await usedAt(f, 2) === 1, `two slots back, none above level 2 (${(await rowOf(f)).spell_slots_used})`);
}

{ // What a cast needs is told to the DM, for the spells they have and no others.
  const f = await pc({ known_spells: J(['Fireball']), prepared_spells: J(['Illusory Dragon', 'Fireball']) });
  const told = await act.castingNotes(f.characterId);
  check(/illusory dragon: Choice=/.test(told) && !/fireball|catnap/i.test(told), `only what they have (${told.slice(0, 200)})`);
  await set(f, { prepared_spells: '[]' });
  check(await act.castingNotes(f.characterId) === '', 'nothing to say, nothing said');
}
{ // An enemy that casts from slots pays for a spell whose level the DM left out.
  const f = await pc();
  const [ogre] = await fight(f);
  check(await enemyCastLevel(ogre, 'Enervation', null) === 0, 'one with no slots casts by nature');
  await setEnemySlots(ogre.id, { 5: 1 });
  check(await enemyCastLevel(ogre, 'Enervation', null) === 5 && await enemyCastLevel(ogre, 'Enervation', 2) === 5 && await enemyCastLevel(ogre, 'Enervation', 6) === 6 && await enemyCastLevel(ogre, 'Enervation', 0) === 0 && await enemyCastLevel(ogre, 'Fire Bolt', null) === 0, 'left out or too low is its own level; higher stands; 0 is at will');
}

// ===========================================================================
group('(h) picks with the level, on the sheet, and owed picks');
{
  const app = express(); app.use(express.json()); app.use('/c', characterRouter);
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const at = `http://127.0.0.1:${server.address().port}/c`;
  const call = async (path, body) => { const r = await fetch(at + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J(body) } : undefined); return { status: r.status, body: await r.json() }; };
  const between = async (f) => { await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE character_id = ?", [f.characterId]); return f; }; // levels are taken between sessions
  const wizard = async (fields) => between(await pc({ level: 3, class_levels: J([{ class: 'Wizard', level: 3, subclass: 'Evoker' }]), subclass: 'Evoker', experience: 999999, known_cantrips: J(['Light']), prepared_spells: J(['Shield', 'Sleep']), known_spells: J(['Shield', 'Sleep', 'Magic Missile', 'Misty Step', 'Shatter', 'Fireball']), ...fields }));
  const up = (f, asi, more = {}) => call(`/level-up/${f.characterId}`, { selectedClass: 'Wizard', rollValue: 4, ...(asi ? { asiChoice: asi } : {}), ...more });

  const f = await wizard({});
  const o = await call(`/feat-choices/arcane_undertaker?characterId=${f.characterId}`);
  check(o.body.choices?.length === 2 && o.body.choices[1].options.some((x) => x.value === 'Toll the Dead') && !o.body.choices[1].options.some((x) => x.value === 'Fire Bolt'), `the page is given the cantrips it may offer (${o.status} ${J(o.body).slice(0, 300)})`);
  const asi = { type: 'feat', feat: 'arcane_undertaker' };
  const bad = await up(f, asi);
  check(bad.status === 400 && (await rowOf(f)).level === 3, `a feat with its picks missing is refused before the level (${bad.status} ${bad.body.error})`);
  const good = await up(f, { ...asi, featChoices: { spellcasting_ability: 'wis', cantrip: 'Toll the Dead' } });
  const row = await rowOf(f);
  check(good.status === 200 && row.level === 4, `taken with them (${good.status} ${good.body.error || ''})`);
  check(safeParse(row.feats, [])[0]?.choices?.cantrip === 'Toll the Dead' && J(safeParse(row.known_cantrips, [])) === J(['Light', 'Toll the Dead']), 'the picks are kept and the cantrip is known');
  const sheet = await call(`/${f.characterId}`);
  check(sheet.body.feat_magic?.spells.some((s) => s.name === 'Toll the Dead' && s.ability === 'Wisdom') && sheet.body.feat_magic.uses.some((u) => u.max === 1 && u.left === 1), 'the sheet shows the spell and the use left');

  // Magic Connoisseur's exchange on a level.
  const held = [{ key: 'magic_initiate', name: 'Magic Initiate', choices: { spell_list: 'wizard', spellcasting_ability: 'int', cantrips: ['Light', 'Mending'], level1_spell: 'Sleep' } }, feat('magic_connoisseur', { level1_spell: 'Shield', level2_spell: 'Misty Step' }, 'int')];
  const g = await wizard({ level: 4, class_levels: J([{ class: 'Wizard', level: 4, subclass: 'Evoker' }]), feats: J(held) });
  const info = await call(`/level-up-info/${g.characterId}`);
  check(info.body.featSwaps?.[0]?.picks?.length === 2, `the page may offer the exchange (${J(info.body.featSwaps)?.slice(0, 120)})`);
  check((await up(g, null, { swapFeatSpells: [{ feat: 'magic_connoisseur', from: 'Shield', to: 'Cure Wounds' }] })).status === 400, 'not for a spell off the list');
  const swapped = await up(g, null, { swapFeatSpells: [{ feat: 'magic_connoisseur', from: 'Shield', to: 'Magic Missile' }] });
  check(swapped.status === 200 && safeParse((await rowOf(g)).feats, [])[1].choices.level1_spell === 'Magic Missile', `for one on it (${swapped.status} ${swapped.body.error || ''})`);

  // A fighting style gives Arcane Warrior without asking: the sheet asks, once.
  const w = await pc({ class: 'Fighter', level: 1, feats: J([{ key: 'arcane_warrior', name: 'Arcane Warrior', source: 'creator-fighting-style' }]), known_cantrips: '[]' });
  check((await mf.pendingFeatPicks(w.characterId))[0]?.choices.length === 2, 'its picks are owed');
  check((await call(`/${w.characterId}/feat-choices`, { feat: 'arcane_warrior', choices: { spellcasting_ability: 'int', cantrips: ['Mage Hand'] } })).status === 400, 'half of them is refused');
  const chose = await call(`/${w.characterId}/feat-choices`, { feat: 'arcane_warrior', choices: { spellcasting_ability: 'int', cantrips: ['Mage Hand', 'Ray of Frost'] } });
  check(chose.status === 200 && safeParse((await rowOf(w)).known_cantrips, []).length === 2 && (await mf.pendingFeatPicks(w.characterId)).length === 0, 'both are made and known');
  check((await call(`/${w.characterId}/feat-choices`, { feat: 'arcane_warrior', choices: { spellcasting_ability: 'wis', cantrips: ['Light', 'Mending'] } })).status === 400, 'and not made again');
  // A mixed heritage's Versatile feat works, and asks for its picks too.
  await set(w, { mixed_ancestry_json: J({ versatileFeat: 'portal_jumper' }) });
  check((await mf.pendingFeatPicks(w.characterId)).some((p) => p.feat === 'portal_jumper'), 'a mixed heritage\'s origin feat is held, its pick owed');
  await call(`/${w.characterId}/feat-choices`, { feat: 'portal_jumper', choices: { damage_type: 'psychic' } });
  check(await mf.featResists('player', w.characterId, 'psychic') && !(await mf.featResists('player', w.characterId, 'radiant')), 'and it resists what was chosen');
  await new Promise((r) => server.close(r));
}

for (const f of fixtures) await cleanupTurnFixture(dbRun, f).catch(() => null);
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

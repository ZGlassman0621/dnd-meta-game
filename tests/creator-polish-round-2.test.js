// tests/creator-polish-round-2.test.js — creator polish, second round
// (docs/pm/creator-polish-round-2/BRIEF.md).
//
// Real validators, real routers over real HTTP and a real throwaway DB for the
// stored picks; the pure client modules are imported for real; JSX is checked
// against its source, because the repo has no DOM test runner.
import assert from 'node:assert';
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
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-polish-round-2-'));
const imp = (rel) => import(pathToFileURL(path.join(origCwd, rel)).href);
const readSrc = (f) => fs.readFileSync(path.join(origCwd, 'client/src/components/creator-next', f), 'utf8').replace(/\r\n/g, '\n');
process.chdir(tmpDir);
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;

const db = await imp('server/database.js');
await db.initDatabase();
const characterModule = await imp('server/routes/character.js');
const species = await imp('server/services/speciesService.js');
const { traitTableFor } = await imp('server/services/mixedAncestryService.js');
const { resolveTheme } = await imp('server/services/themeService.js');
const picks = await imp('server/services/speciesChoicesService.js');
const choices = await imp('client/src/data/speciesChoices.js');
const details = await imp('client/src/data/traitDetails.js');
const mixedClient = await imp('client/src/components/creator-next/mixedAncestry.js');
const { validateStage1 } = await imp('client/src/components/creator-next/stage1Validation.js');
const { blankStage1State, buildStage1ProgressBody, rehydrateStateFromServerRow } = await imp('client/src/components/creator-next/stage1Persistence.js');

const shape = (id) => species.toClientShape(species.resolveSpecies(id, null).entry);
const ALL_SPECIES = species.listSpecies().map((s) => shape(s.id));
const CREATABLE = ALL_SPECIES.filter((s) => s.pcCreatable);
const slotsOf = (id, subrace = '') => choices.speciesChoiceSlots(shape(id), subrace);
const slotKeys = (id, subrace = '') => slotsOf(id, subrace).map((s) => s.key).sort().join(',');

// ===========================================================================
group('B.3 — every trait that says choose has a slot');
{
  check(slotKeys('dragonborn') === 'draconic_ancestry', 'dragonborn: dragon type');
  check(slotKeys('dragonborn', 'Ravenite') === 'draconic_ancestry' && slotKeys('dragonborn', 'Draconblood') === 'draconic_ancestry', 'Ravenite and Draconblood: dragon type');
  check(slotKeys('dragonborn', 'Red Dragonborn') === 'draconic_ancestry', 'a stored colour string has no variant any more, so the dragon slot stays open');
  check(choices.DRAGON_TYPES.length === 10, 'ten dragon types');
  check(slotKeys('dwarf') === '' && slotKeys('dwarf', 'Hill Dwarf') === '', 'the 2024 dwarf has nothing to choose');
  check(slotKeys('elf', 'Wood Elf') === 'lineage_ability,species_skills', 'elf lineage: Keen Senses skill and casting ability');
  check(slotKeys('tiefling', 'Infernal Tiefling') === 'lineage_ability' && slotKeys('gnome', 'Rock Gnome') === 'lineage_ability', 'legacy and gnome lineage: casting ability');
  check(slotsOf('warforged').some((s) => s.from === 'any_tool'), 'warforged: any tool');
  check(slotsOf('half-elf')[0]?.count === 2, 'half-elf: two skills');
  check(slotKeys('human') === 'species_skills', 'human: Skillful');
  check(slotKeys('warforged') === 'species_skills,species_tools', 'warforged: a skill and a tool');
  const narrowed = slotsOf('kenku')[0];
  check(Array.isArray(narrowed?.from) && narrowed.from.length === 4, 'a narrowed skill list stays narrowed');
  // Structural sweep: no creatable species or variant has a skill or tool
  // choice in its grants without a slot for it.
  const missing = [];
  for (const entry of CREATABLE) {
    for (const v of [null, ...(entry.variants || [])]) {
      const grants = (v ? v.grants : entry.grants) || {};
      const keys = choices.speciesChoiceSlots(entry, v?.name || '').map((s) => s.key);
      if (grants.castingAbility && !keys.includes('lineage_ability')) missing.push(`${entry.id}/${v?.name || '-'}: casting ability`);
      for (const [kind, list] of Object.entries(grants)) {
        if (!Array.isArray(list)) continue;
        if (!list.some((g) => g && typeof g === 'object' && g.choose)) continue;
        const want = kind === 'skills' ? 'species_skills' : kind === 'tools' ? 'species_tools' : null;
        if (!want || !keys.includes(want)) missing.push(`${entry.id}/${v?.name || '-'}: ${kind}`);
      }
    }
  }
  check(missing.length === 0, `no creatable species has an unchoosable grant (${missing.join('; ')})`);

  check(choices.speciesLanguageSlotCount(shape('elf'), 'High Elf') === 0 && choices.speciesLanguageSlotCount(shape('elf'), 'Wood Elf') === 0,
    'the 2024 elf lineages grant no extra language');
  check(choices.speciesLanguageSlotCount(shape('human'), '') === 1, 'human: one extra language, counted once');
  const highElfDescent = shape('half-elf').variants.find((v) => v.name === 'High Elf Descent');
  check((highElfDescent?.innateSpells || []).some((s) => s.choose === 1 && s.class === 'wizard' && s.level === 0), 'High Elf Descent: the promised wizard cantrip is choosable');

  const mixed = {
    parents: ['dragonborn', 'human'],
    traits: [{ species: 'dragonborn', trait: 'Damage Resistance' }, { species: 'human', trait: 'Skillful' }],
  };
  check(choices.mixedChoiceSlots(mixed).map((s) => s.key).join(',') === 'draconic_ancestry,skillful', 'mixed: dragon type and Skillful');
  const keen = choices.mixedChoiceSlots({ traits: [{ species: 'elf', trait: 'Keen Senses' }] })[0];
  check(keen?.from?.join(',') === 'insight,perception,survival', 'mixed Keen Senses: one of three skills');

  const grants = choices.chosenGrants({ draconic_ancestry: 'silver' }, slotsOf('dragonborn'));
  check(grants.resistances.join() === 'cold', 'the dragon pick gives its resistance');
  check(choices.chosenGrants({ species_skills: ['stealth'] }, slotsOf('dragonborn')).skills.length === 0, 'a pick for a slot no longer offered gives nothing');
}

// ===========================================================================
group('A.1 / A.3 / D — mixed parents and size');
{
  const tables = CREATABLE.map((s) => s.id);
  check(!tables.includes('goliath') && !tables.includes('orc'), 'Goliath and Orc are not creatable species');
  const goliath = species.resolveSpecies('goliath', null);
  check(!goliath || species.toClientShape(goliath.entry).pcCreatable === false, 'the same registry flag marks them');
  const stage1 = readSrc('Stage1OriginIdentity.jsx');
  check(stage1.includes('mixedTableList.filter(t => t.available !== false)'), 'the parent list is built from available tables only');
  check(!traitTableFor('half-elf') && !traitTableFor('half-orc'), 'Half-Elf and Half-Orc are not Mixed Ancestry parents');

  const sources = mixedClient.sizeSourcesForParents(['human', 'halfling'], ALL_SPECIES);
  const small = sources.find((r) => r.size === 'Small');
  const medium = sources.find((r) => r.size === 'Medium');
  check(small?.from.includes('Human') && small.from.includes('Halfling'), 'Small is offered and names both parents that give it');
  check(medium?.from.join() === 'Human', 'Medium names its one parent');
  const two = mixedClient.sizeSourcesForParents(['elf', 'dwarf'], ALL_SPECIES);
  check(two.length === 1 && two[0].size === 'Medium', 'two Medium-only parents give Medium');
  check(details.sizeText(shape('human')) === 'Medium or Small (your choice)', 'human size reads as a choice');
  check(details.sizeText(shape('dwarf')) === 'Medium', 'a one-size species reads as its size');
}

// ===========================================================================
group('B.1 / B.4 — variants list what they add');
{
  const elf = shape('elf');
  const high = elf.variants.find((v) => v.name === 'High Elf');
  const split = details.splitVariantTraits(elf, high);
  check(split.added.length > 0 && split.added.every((t) => !elf.traits.includes(t)), 'added traits are only the new ones');
  check([...split.kept, ...split.dropped].length === elf.traits.length, 'every base trait is either kept or replaced');
  check(details.splitVariantTraits(elf, null).kept.length === elf.traits.length, 'no variant: every base trait kept');

  const stage1 = readSrc('Stage1OriginIdentity.jsx');
  check(stage1.includes("variantRequired ? `${variantLabel} (required)` : 'Variant (optional)'"), 'required and optional variants are labelled');
  check(/'Your variant’s feat — an origin feat of your choice'/.test(stage1), 'a human mark names the feat picker after its own trait, not Versatile');
  check(/under Your variant’s feat/.test(details.traitNote('Feat - You gain one feat of your choice')), 'and its note points there');
  check(shape('half-orc').variants.length === 1, 'Half-Orc still has one variant (a dragonmark)');
  const base = { ...blankStage1State(), race: 'elf' };
  check(validateStage1(base, { speciesEntry: shape('elf') }).needed.includes('Elven Lineage'), 'elf: the lineage is required');
  check(shape('aasimar').variants.length === 0, 'aasimar has no variants to require');
  const halfOrc = { ...blankStage1State(), race: 'half-orc' };
  check(!validateStage1(halfOrc, { speciesEntry: shape('half-orc') }).needed.includes('Variant'), 'half-orc: the single variant is not demanded');
}

// ===========================================================================
group('A.2 / B.2 / C — descriptions');
{
  const FLAGGED = ['Dancing Lights', 'Faerie Fire', 'Darkness', 'Minor Illusion', 'Invisibility', 'Light', 'Sleep', 'Message',
    'Comprehend Languages', 'Magic Mouth', "Hunter's Mark", 'Locate Object', 'Druidcraft', 'Entangle', 'Spike Growth', 'Cure Wounds',
    'Lesser Restoration', 'Prestidigitation', 'Purify Food and Drink', 'Unseen Servant', 'Mending', 'Magic Weapon', 'Misty Step',
    'Shield', 'Thaumaturgy'];
  const undescribed = FLAGGED.filter((n) => !details.spellNote(n)?.description);
  check(undescribed.length === 0, `every flagged spell has its catalog description (${undescribed.join(', ')})`);

  // Every flagged spell a creatable species names in a trait gets its text there.
  const silent = [];
  for (const entry of CREATABLE) {
    for (const v of [null, ...(entry.variants || [])]) {
      const innate = details.innateFor(entry, v);
      for (const t of [...(entry.traits || []), ...(v?.traits || [])]) {
        const shown = details.traitSpells(t, innate).map((s) => s.name);
        for (const n of FLAGGED) {
          // "See Invisibility" is its own spell, not Invisibility.
          if (new RegExp(`\\b${n}\\b`).test(t.replaceAll('See Invisibility', '')) && !shown.includes(n)) silent.push(`${entry.id}/${v?.name || '-'}: ${n}`);
        }
      }
    }
  }
  check(silent.length === 0, `no trait names a flagged spell without describing it (${[...new Set(silent)].join('; ')})`);

  const mixedMissing = [];
  const mixedTexts = [];
  for (const entry of CREATABLE) {
    const table = traitTableFor(entry.id);
    for (const tr of table?.traits || []) {
      const name = tr.name || tr.trait;
      const text = details.mixedTraitText(entry.id, name, '');
      if (!text) mixedMissing.push(`${entry.id}: ${name}`);
      else mixedTexts.push(text);
    }
  }
  check(mixedTexts.length > 20, `mixed traits were found to check (${mixedTexts.length})`);
  check(mixedMissing.length === 0, `every available mixed trait has a description (${mixedMissing.join('; ')})`);
  check(mixedTexts.every((t) => !/\bProf\b|registry|ruleset|\b2014\b|\b2024\b/i.test(t)), 'no abbreviation or provenance in the descriptions');
  check(/Proficiency Bonus/.test(details.mixedTraitText('aasimar', 'Healing Hands')) && /d4/.test(details.mixedTraitText('aasimar', 'Healing Hands')), 'Healing Hands: d4s equal to Proficiency Bonus');
  check(/must use the new roll/.test(details.mixedTraitText('halfling', 'Luck')), 'Luck: must use the new roll');
  check(details.mixedTraitSpells('aasimar', 'Light Bearer')[0]?.name === 'Light', 'Light Bearer carries the Light cantrip');
  check(details.mixedTraitSpells('tiefling', 'Otherworldly Presence')[0]?.name === 'Thaumaturgy', 'Otherworldly Presence carries Thaumaturgy');
  check(details.traitSpells('Armor - You have light armor training', [{ name: 'Light' }]).length === 0, '"light armor" is not the Light cantrip');

  const allTraits = ALL_SPECIES.flatMap((e) => [...(e.traits || []), ...(e.variants || []).flatMap((v) => v.traits || [])]);
  check(!allTraits.some((t) => /Skilled is recommended/.test(t)), 'no trait recommends Skilled');
  check(!allTraits.some((t) => /^Lucky - /.test(t)) && allTraits.some((t) => /^Luck - .*must|^Luck - .*use the new roll/.test(t)), 'the halfling trait is Luck, distinct from the Lucky feat');
  check(shape('warforged').traits.some((t) => /^Sentry's Rest - 6 hours spent inactive counts as a long rest/.test(t) && /aware/.test(t)), "Sentry's Rest says what it does");
  const stage1 = readSrc('Stage1OriginIdentity.jsx');
  check(/<TraitNotes/.test(stage1) && /<TraitNotes/.test(readSrc('Stage4AbilitiesSkillsSpells.jsx')), 'Stages 1 and 4 show trait notes and spell text');
}

// ===========================================================================
group('server validation of the stored picks');
{
  const lists = {
    skills: ['Insight', 'Perception', 'Stealth', 'Animal Handling'],
    tools: ["Smith's Tools", 'Lute'],
  };
  const v = (value, sp) => picks.validateSpeciesChoices(value, sp, lists);
  check(v(null, { race: 'warforged' }).ok, 'nothing sent is fine');
  check(v({ species_tools: ["smith's tools"] }, { race: 'warforged' }).normalized?.species_tools?.[0] === "Smith's Tools", 'a tool is stored by its proper name');
  check(!v({ species_tools: ['Spoon'] }, { race: 'warforged' }).ok, 'something that is not a tool is refused');
  check(!v({ draconic_ancestry: 'purple' }, { race: 'dragonborn' }).ok, 'an unknown dragon is refused');
  check(!v({ species_skills: ['insight', 'insight'] }, { race: 'half-elf' }).ok, 'the same skill twice is refused');
  check(!v({ species_skills: ['insight', 'stealth'] }, { race: 'human' }).ok, 'too many picks are refused');
  check(v({ species_skills: ['Animal Handling'] }, { race: 'human' }).normalized?.species_skills?.[0] === 'animal_handling', 'a skill is stored by its key');
  check(v({ species_tools: ["Smith's Tools"] }, { race: 'tiefling' }).normalized === null, 'a pick for a slot the species lacks is dropped');
  check(v({ species_tools: ["Smith's Tools"] }, { race: 'dwarf' }).normalized === null, 'the 2024 dwarf has no tool to store');
  check(!v('nonsense', { race: 'dwarf' }).ok, 'a non-object is refused');
  check(/Dragon type: Red — resistance to Fire damage/.test(picks.formatDragonLine('{"draconic_ancestry":"red"}')), 'the DM line names the dragon and resistance');
  check(picks.formatDragonLine(null) === '', 'no pick, no DM line');
  const { createDMSystemPrompt } = await imp('server/services/dmPromptBuilder.js');
  const prompt = createDMSystemPrompt(
    { name: 'Ash', race: 'dragonborn', class: 'fighter', level: 1, species_choices_json: '{"draconic_ancestry":"gold"}' }, {});
  check(/- Dragon type: Gold — resistance to Fire damage/.test(prompt), 'the DM prompt carries the dragon line');
}

// ===========================================================================
group('client draft: needed, saved, restored, reviewed');
{
  const dragonborn = { ...blankStage1State(), race: 'dragonborn' };
  const need = validateStage1(dragonborn, { speciesEntry: shape('dragonborn') }).needed;
  check(need.includes('Dragon type'), 'an unmade dragon pick is listed as needed');
  const done = { ...dragonborn, speciesChoices: { draconic_ancestry: 'gold' } };
  check(!validateStage1(done, { speciesEntry: shape('dragonborn') }).needed.includes('Dragon type'), 'a made pick is not');
  const body = buildStage1ProgressBody(done);
  const sent = typeof body.species_choices === 'string' ? JSON.parse(body.species_choices) : body.species_choices;
  check(sent?.draconic_ancestry === 'gold', 'the draft save sends the picks');
  const back = rehydrateStateFromServerRow({ race: 'dragonborn', species_choices_json: '{"draconic_ancestry":"gold"}' }, null, ALL_SPECIES);
  check(back?.speciesChoices?.draconic_ancestry === 'gold' || back?.patch?.speciesChoices?.draconic_ancestry === 'gold', 'a resumed draft restores them');

  check(/Your theme already gives you/.test(readSrc('Stage6ReviewCommit.jsx')), 'Review refuses a species skill the theme already gives');
}

// ===========================================================================
group('a human names the granted feat before Review');
{
  const human = { ...blankStage1State(), race: 'human' };
  const needs = (state, id) => validateStage1(state, { speciesEntry: shape(id) }).needed;
  check(needs(human, 'human').includes('Human origin feat'), 'an unpicked human feat is listed as needed');
  check(!needs({ ...human, versatileFeat: 'alert' }, 'human').includes('Human origin feat'), 'a picked one is not');
  check(!needs({ ...human, race: 'dwarf' }, 'dwarf').includes('Human origin feat'), 'nothing is asked of a dwarf');
  const mixedState = { ...blankStage1State(), mixedAncestry: { parents: ['human', 'elf'], traits: [{ species: 'human', trait: 'Versatile', cost: 4 }], versatileFeat: '' } };
  check(validateStage1(mixedState, {}).needed.includes('Versatile origin feat'), 'a mixed character who took Versatile is asked too');
  // 2026-12-10 redesign: the human feat picker is a card list, not a dropdown.
  const featPicker = readSrc('Stage1OriginIdentity.jsx').split('ariaLabel="Origin feats"')[1];
  check(!!featPicker && !/\(optional\)/.test(featPicker.slice(0, 600)), 'the picker no longer calls itself optional');
  const { validateCreatorNextStage6 } = characterModule;
  if (validateCreatorNextStage6) {
    const run = async (body, ctx = {}) => (await validateCreatorNextStage6(body, ctx)).errors.filter((e) => /versatileFeat/.test(e));
    check((await run({ race: 'human' })).some((e) => /required at Review/.test(e)), 'commit validation refuses a human without it');
    check((await run({ race: 'human', versatile_feat: 'alert' })).length === 0, 'and accepts one with it');
    check((await run({ race: 'dwarf' })).length === 0, 'a dwarf is not asked');
    const rec = { parents: ['human', 'elf'], traits: [{ species: 'human', trait: 'Versatile' }] };
    check((await run({ race: 'human' }, { mixedAncestry: rec })).some((e) => /mixedAncestry\.versatileFeat/.test(e)), 'a mixed Versatile pick is required');
    check((await run({ race: 'human' }, { mixedAncestry: { ...rec, versatileFeat: 'alert' } })).length === 0, 'and accepted once made');
  } else {
    check(false, 'the commit validator is exported');
  }
}

// ===========================================================================
group('HTTP — picks persist, validate, count as grants and lock');
const app = express();
app.use(express.json());
app.use('/api/character', characterModule.default);
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const base = `http://127.0.0.1:${server.address().port}/api/character`;
const J = (v) => JSON.stringify(v);
const WIRE = ['ability_scores', 'skills', 'languages', 'known_cantrips', 'prepared_spells'];
const wire = (b) => {
  const out = { ...b };
  for (const f of WIRE) if (out[f] != null && typeof out[f] !== 'string') out[f] = J(out[f]);
  return out;
};
async function send(method, url, body) {
  const res = await fetch(`${base}${url}`, { method, headers: { 'Content-Type': 'application/json' }, body: J(wire(body)) });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, json, error: json?.error || J(json) };
}
const row = (id) => db.dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const stored = async (id) => JSON.parse((await row(id)).species_choices_json || 'null');

const cols = await db.dbAll('PRAGMA table_info(characters)');
check(cols.some((c) => c.name === 'species_choices_json'), 'migration 126 added the column');

const feat = await db.dbGet("SELECT id FROM ancestry_feats WHERE list_id = 'dragonborn' AND feat_name = 'Scaled Hide' AND tier = 1");
assert(feat?.id, 'fixture feat resolves');
const theme = resolveTheme('soldier');
const BASE = { str: 12, dex: 10, con: 13, int: 8, wis: 15, cha: 14 };
const finals = Object.fromEntries(Object.keys(BASE).map((k) => [k,
  BASE[k] + (Number(theme.ability_score_increase?.[k]) || 0)]));
const sigs = [theme.signature_skill_1, theme.signature_skill_2];
const classSkill = ['History', 'Insight', 'Medicine', 'Persuasion', 'Religion'].find((s) => !sigs.includes(s));
const draft = {
  creator: 'creator-next', creation_phase: 'creating',
  name: 'Pick Keeper', first_name: 'Pick', gender: 'Female',
  race: 'dragonborn', subrace: '',
  origin_setting: 'Forgotten Realms', origin_region: 'Sword Coast', origin_explanation: 'Born there.',
  class: 'cleric', theme_id: 'soldier', theme_path_choice: 'sergeant', theme_path_data: { active_duty: 'veteran' },
  origin_feat: 'savage_attacker',
  generation_method: 'point_buy', base_scores: BASE, ability_scores: finals,
  skills: [...sigs, classSkill], languages: ['Common', 'Draconic'],
  prepared_spells: ['bless', 'cure wounds', 'guiding bolt', 'shield of faith'],
  known_cantrips: ['Guidance', 'Sacred Flame', 'Thaumaturgy'],
  ancestry_feat_id: feat.id,
  alignment: 'Lawful Good', faith: 'Moradin', lifestyle: 'Modest', age: '58', height: "4'3\"", weight: '180 lb',
  eye_color: 'Brown', hair_color: 'Black', skin_color: 'Tan', physical_build: 'Sturdy',
  gear_choice: 'packages', package_id: 'A', package_picks: J({ holy: { alternative: 0 } }),
  current_hp: 1, max_hp: 1, current_location: 'Waterdeep', level: 1, experience: 0,
};

const bad = await send('POST', '', { ...draft, species_choices: { draconic_ancestry: 'purple' } });
check(bad.status === 400 && /speciesChoices/.test(bad.error), `POST refuses a bad pick, naming the field (${bad.status}: ${bad.error})`);

const made = await send('POST', '', { ...draft, species_choices: { draconic_ancestry: 'gold' } });
check(made.status === 201 || made.status === 200, `POST accepts a good pick (${made.status}: ${made.error})`);
const id = made.json?.id;
check((await stored(id))?.draconic_ancestry === 'gold', 'POST stores it');

const changed = await send('PUT', `/${id}`, { creator: 'creator-next', species_choices: { draconic_ancestry: 'silver' } });
check(changed.status === 200 && (await stored(id))?.draconic_ancestry === 'silver', `a draft may change its pick (${changed.status}: ${changed.error})`);
await send('PUT', `/${id}`, { creator: 'creator-next', first_name: 'Pick' });
check((await stored(id))?.draconic_ancestry === 'silver', 'a save that omits the picks keeps them');
const badPut = await send('PUT', `/${id}`, { creator: 'creator-next', species_choices: { draconic_ancestry: 'plaid' } });
check(badPut.status === 400 && /speciesChoices/.test(badPut.error), 'PUT refuses a bad pick');

const committed = await send('POST', `/${id}/commit`, { ...draft, creation_phase: undefined });
check(committed.status === 200, `commit succeeds with the stored pick (${committed.status}: ${committed.error})`);
check((await stored(id))?.draconic_ancestry === 'silver', 'commit keeps it');

const lockedPut = await send('PUT', `/${id}`, { creator: 'creator-next', species_choices: { draconic_ancestry: 'gold' } });
check(lockedPut.status === 400 && /species/.test(lockedPut.error), `a finished character cannot change a pick (${lockedPut.status}: ${lockedPut.error})`);
const lockedCommit = await send('POST', `/${id}/commit`, { ...draft, creation_phase: undefined, species_choices: { draconic_ancestry: 'gold' } });
check(lockedCommit.status === 400, 'nor through commit');
check((await stored(id))?.draconic_ancestry === 'silver', 'and nothing was written');
const resent = await send('PUT', `/${id}`, { creator: 'creator-next', species_choices: { draconic_ancestry: 'silver' } });
check(resent.status === 200, `re-sending the same pick is no change (${resent.status}: ${resent.error})`);

await db.dbRun('UPDATE characters SET species_choices_json = NULL WHERE id = ?', [id]);
const late = await send('PUT', `/${id}`, { creator: 'creator-next', species_choices: { draconic_ancestry: 'gold' } });
check(late.status === 200 && (await stored(id))?.draconic_ancestry === 'gold', 'an older character with no pick may still make it');

// Stage 4: a species skill pick is a grant, not one of the class picks.
{
  const { validateCreatorNextStage4 } = characterModule;
  const body = {
    creator: 'creator-next', race: 'human', class: 'cleric', theme_id: 'soldier',
    skills: J([...sigs, classSkill, 'History', 'Stealth'].filter((s, i, a) => a.indexOf(s) === i)),
  };
  const history = classSkill === 'History' ? 'Religion' : 'History';
  body.skills = J([...sigs, classSkill, history, 'Stealth']);
  const skillErrors = (r) => (r?.errors || []).filter((e) => /^(skills|classSkillPicks)/.test(e));
  const withPick = skillErrors(validateCreatorNextStage4({ ...body, species_choices: { species_skills: ['stealth'] } }, {}));
  const without = skillErrors(validateCreatorNextStage4(body, {}));
  check(withPick.length === 0, `the species skill is accepted beside the class picks (${withPick.join('; ')})`);
  check(without.length > 0, 'without the species pick the same list is too many');
}

server.close();
process.chdir(origCwd);
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

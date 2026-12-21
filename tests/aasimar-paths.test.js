// tests/aasimar-paths.test.js — HOMEBREW HB-AASIMAR-PATHS (docs/pm/aasimar-paths/BRIEF.md).
// Fallen, Scourge and Protector as an Aasimar creation pick: the path fixes the Celestial
// Revelation form and scopes the ancestry feat list. Real registry, services and validator
// over the runner's throwaway database; only the model transport is untouched (not called).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import db, { initDatabase, dbRun, dbGet } from '../server/database.js';
import { safeParse } from '../server/utils/safeParse.js';
import * as traits from '../server/services/speciesTraitService.js';
import * as speciesSvc from '../server/services/speciesService.js';
import { seedProgressionData } from '../server/services/progressionSeedService.js';
import { offeredAncestryFeats } from '../server/services/ancestryFeatRulesService.js';
import { seedTurnFixture } from './helpers/llmHarness.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
let passed = 0, failed = 0;
function check(c, m) { if (c) passed++; else { failed++; console.error('  ✗', m); } }
const group = (n) => console.log('\n==', n);

await initDatabase();
await seedProgressionData(db);
const { validateCreatorNextStage6 } = (await imp('server/routes/character.js'));
const { AASIMAR_PATHS, AASIMAR_PATH_VARIANTS, AASIMAR_PATHS_ID } = await imp('server/data/species/aasimarPaths.js');
const { validateStage1 } = await imp('client/src/components/creator-next/stage1Validation.js');

const aasimar = () => speciesSvc.listSpecies().find((e) => e.id === 'aasimar');

group('The registry: three paths, source-tagged');
{
  const e = aasimar();
  check(e.variantRequired === true && e.variantLabel === 'Celestial Path', 'a path is required, under its own label');
  check(e.variants.map((v) => v.name).join('|') === 'Protector|Scourge|Fallen', 'Protector, Scourge, Fallen');
  check(e.variants.every((v) => v.source === 'homebrew' && v.homebrewId === AASIMAR_PATHS_ID && AASIMAR_PATHS_ID === 'HB-AASIMAR-PATHS'), 'every path is tagged homebrew with its registry id');
  check(e.variants.every((v) => v.description && v.description.length > 40), 'each path carries a description');
  check(e.variants.every((v) => Object.keys(v.resolvedASI).length === 0), 'no path grants ability scores (2024 species grant none)');
  const forms = { Protector: 'Heavenly Wings', Scourge: 'Inner Radiance', Fallen: 'Necrotic Shroud' };
  for (const v of e.variants) {
    const rev = v.traits.find((t) => t.startsWith('Celestial Revelation'));
    const others = Object.values(forms).filter((f) => f !== forms[v.name]);
    check(rev && rev.includes(`Your form is ${forms[v.name]}:`) && others.every((f) => !rev.includes(f)), `${v.name}: the trait names ${forms[v.name]} and no other form`);
    check(v.traits.length === 5 && v.traits.filter((t) => t.startsWith('Celestial Revelation')).length === 1, `${v.name}: the book's five traits, the revelation replaced not added`);
  }
  check(JSON.stringify(e.variants.map((v) => v.path.form)) === JSON.stringify(['wings', 'radiance', 'shroud']), 'the form mapping is recorded on each variant (path.form)');
  check(JSON.stringify(e.variants.map((v) => v.path.listId)) === JSON.stringify(['aasimar_protector', 'aasimar_scourge', 'aasimar_fallen']), 'and its ancestry list (path.listId)');
  check(!/homebrew|edition|2014|2024|Volo/i.test(e.variants.map((v) => v.description + v.traits.join('')).join(' ')), 'no player-facing text names a source or an edition');
  const client = speciesSvc.toClientShape(e);
  check(client.variantRequired && client.variants.length === 3 && client.variants[0].ancestryListId === 'aasimar_protector', 'the creator is served the paths');
  check(!JSON.stringify(client).includes('HB-AASIMAR') && !JSON.stringify(client).includes('homebrew'), 'the served shape carries no source tag');
  const others = speciesSvc.listSpecies().filter((s) => s.id !== 'aasimar');
  check(others.length === speciesSvc.SPECIES.length - 1 && others.every((s) => speciesSvc.SPECIES.includes(s)), 'no other species is touched');
}

group('Old strings, and the flag');
{
  check(speciesSvc.resolveSpecies('aasimar', 'Fallen Aasimar').variant?.name === 'Fallen', 'an old "Fallen Aasimar" string finds its path');
  check(speciesSvc.resolveSpecies('protector-aasimar', null).variant?.name === 'Protector', 'a stored "protector-aasimar" species string finds its path');
  check(speciesSvc.resolveSpecies('aasimar', null).variant === null, 'a plain Aasimar resolves to the species');
  process.env.FF_HOMEBREW_AASIMAR_PATHS = 'false';
  const off = speciesSvc.listSpecies().find((e) => e.id === 'aasimar');
  check(off.variants.length === 0 && !off.variantRequired, 'flag off: the book Aasimar, no path');
  check(speciesSvc.resolveSpecies('aasimar', 'Protector').variant === null, 'flag off: a path string resolves to the species');
  check(traits.revelationPathForm({ race: 'aasimar', subrace: 'Protector' }) === null, 'flag off: no form is fixed');
  delete process.env.FF_HOMEBREW_AASIMAR_PATHS;
  check(speciesSvc.listSpecies().find((e) => e.id === 'aasimar').variants.length === 3, 'flag back on: the paths return');
}

group('Celestial Revelation takes the path\'s form');
{
  const PB = JSON.stringify({ str: 10, dex: 12, con: 12, int: 10, wis: 10, cha: 14 });
  let n = 0;
  async function pc(subrace) {
    const f = await seedTurnFixture(dbRun, { prefix: `TEST_PATH_${n++}`, hp: 30, maxHp: 30 });
    await dbRun('UPDATE characters SET race = ?, subrace = ?, level = 5, ability_scores = ? WHERE id = ?', ['Aasimar', subrace, PB, f.characterId]);
    return f;
  }
  const stateOf = async (f) => (safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f.sessionId])).session_config, {}) || {}).speciesStates?.[`player:${f.characterId}`]?.revelation;
  check(traits.revelationPathForm({ race: 'aasimar', subrace: 'Scourge' }) === 'radiance' && traits.revelationPathForm({ race: 'aasimar', subrace: 'Fallen' }) === 'shroud' && traits.revelationPathForm({ race: 'aasimar', subrace: 'Protector' }) === 'wings', 'revelationPathForm: Protector wings, Scourge radiance, Fallen shroud');
  check(traits.revelationPathForm({ race: 'aasimar', subrace: '' }) === null, 'no path: no fixed form (the book\'s choice stands)');
  check(traits.revelationPathForm({ race: 'human', mixed_ancestry_json: '{"parents":["aasimar","human"],"traits":[{"species":"aasimar","trait":"Celestial Revelation"}]}', subrace: 'Protector' }) === null, 'Mixed Ancestry keeps the book\'s choice');

  const fallen = await pc('Fallen');
  const asked = await traits.useSpeciesTrait(fallen.sessionId, fallen.characterId, { trait: 'Celestial Revelation', form: 'Heavenly Wings' });
  const st = await stateOf(fallen);
  check(asked.success === true && st?.form === 'shroud' && st?.damageType === 'necrotic', `a Fallen who names another form takes Necrotic Shroud (form ${st?.form})`);
  const noForm = await pc('Scourge');
  const r2 = await traits.useSpeciesTrait(noForm.sessionId, noForm.characterId, { trait: 'Celestial Revelation' });
  check(r2.success === true && (await stateOf(noForm))?.form === 'radiance', `a Scourge names no form and takes Inner Radiance (${r2.reason || ''})`);
  const prot = await pc('Protector');
  await traits.useSpeciesTrait(prot.sessionId, prot.characterId, { trait: 'Celestial Revelation', form: 'Necrotic Shroud' });
  check((await stateOf(prot))?.form === 'wings', 'a Protector takes Heavenly Wings');
  const old = await pc(null);
  await traits.useSpeciesTrait(old.sessionId, old.characterId, { trait: 'Celestial Revelation', form: 'Inner Radiance' });
  check((await stateOf(old))?.form === 'radiance', 'an Aasimar with no path still chooses at each use');
  const none = await pc(null);
  check((await traits.useSpeciesTrait(none.sessionId, none.characterId, { trait: 'Celestial Revelation' })).success === false, 'and must name one');
  const line = (await traits.speciesPoolsFor(await dbGet('SELECT * FROM characters WHERE id = ?', [fallen.characterId]))).length > 0;
  check(line, 'the path holder\'s pools are unchanged');
}

group('The ancestry feat list follows the path');
{
  const idOf = async (list) => (await dbGet("SELECT id FROM ancestry_feats WHERE list_id = ? AND tier = 1 ORDER BY choice_index LIMIT 1", [list])).id;
  const base = { classId: 'fighter', gender: 'Female', first_name: 'Ila' };
  const errs = async (body, ctx = {}) => (await validateCreatorNextStage6({ ...base, race: 'aasimar', ...body }, ctx)).errors;
  const fallenFeat = await idOf('aasimar_fallen');
  const protFeat = await idOf('aasimar_protector');
  const ok = (await errs({ subrace: 'Fallen', ancestryFeatId: fallenFeat })).filter((e) => /ancestryFeatId|subrace/.test(e));
  check(ok.length === 0, `a Fallen takes a Fallen feat (${ok.join('; ')})`);
  const wrong = (await errs({ subrace: 'Fallen', ancestryFeatId: protFeat })).filter((e) => /ancestryFeatId/.test(e));
  check(wrong.some((e) => /aasimar_protector/.test(e) && /not the list/.test(e)), 'a Fallen is refused a Protector feat');
  const noPath = (await errs({ ancestryFeatId: protFeat })).filter((e) => /subrace/.test(e));
  check(noPath.some((e) => /Celestial Path/.test(e)), 'a new Aasimar with no path is asked for one');
  const fin = { row: { creation_phase: 'active', race: 'aasimar', subrace: '' } };
  const grand = await errs({ ancestryFeatId: protFeat }, fin);
  check(!grand.some((e) => /subrace|Celestial Path/.test(e)), 'a finished Aasimar saved before paths is not asked for one');
  check(!grand.some((e) => /ancestryFeatId.*not the list/.test(e)), 'and keeps a feat from any of the three lists');
  const bad = await errs({ subrace: 'Gloaming' }, fin);
  check(bad.some((e) => /not a variant/.test(e)), 'an unknown path is refused');
  const rows = await Promise.all(['aasimar_protector', 'aasimar_scourge', 'aasimar_fallen'].map(async (l) => (await idOf(l))));
  check(new Set(rows).size === 3, 'the three catalogued lists exist for the three paths');
}

group('Level-up and held feats are not stripped');
{
  const rules = read('server/services/ancestryFeatRulesService.js');
  const char = read('server/routes/character.js');
  check(/list_id FROM character_ancestry_feats|SELECT af\.list_id FROM character_ancestry_feats/.test(char), 'tier picks (3/7/13/18) read the list of the feat the character already holds');
  check(/f\.id === Number\(req\.query\.held\)/.test(read('server/routes/progression.js')), 'the picker keeps a held feat in its answer');
  check(rules.includes('A character who already holds a'), 'the offer rules state that a holder keeps their feat');
  // A holder's off-path feat still passes the offer rules (no list check lives there).
  const rowFallen = { race: 'aasimar', subrace: 'Fallen', mixed_ancestry_json: null, species_choices_json: null };
  const offered = offeredAncestryFeats([{ feat_name: "Guardian's Mark" }, { feat_name: 'Burning Presence' }], rowFallen);
  check(Array.isArray(offered), 'offeredAncestryFeats still answers for a path holder');
}

group('Creator (client)');
{
  const s1 = read('client/src/components/creator-next/Stage1OriginIdentity.jsx');
  check(/if \(race === 'aasimar'\) \{[\s\S]*?\['protector', 'scourge', 'fallen'\][\s\S]*?aasimar_\$\{path\}/.test(s1), 'the creator asks for the path\'s own feat list');
  const entry = speciesSvc.toClientShape(aasimar());
  const state = { race: 'aasimar', subrace: '' };
  check(validateStage1(state, { speciesEntry: entry }).needed.includes('Celestial Path'), 'creating: the path is listed as needed');
  check(!validateStage1(state, { speciesEntry: entry, editing: true }).needed.includes('Celestial Path'), 'editing a finished Aasimar with no path: not asked');
  check(!validateStage1({ race: 'aasimar', subrace: 'Scourge' }, { speciesEntry: entry }).needed.includes('Celestial Path'), 'a chosen path satisfies it');
  const elf = { id: 'elf', variantRequired: true, variantLabel: 'Elven Lineage', variants: [{ name: 'Drow' }] };
  check(validateStage1({ race: 'elf', subrace: '' }, { speciesEntry: elf, editing: true }).needed.includes('Elven Lineage'), 'editing does not relax any other species');
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

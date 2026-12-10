// tests/creator-polish.test.js — creator polish (docs/pm/creator-polish/BRIEF.md,
// Zach's final-test notes, 2026-12-01). Items 1-7 and the player-facing text of 8.
// (The Common grant and manual score typing are in creator-next-stage4.test.js,
// groups (m) and (n), beside the validator and HTTP harness they need.)
//
// Pure client helpers are imported for real; JSX is checked against its source,
// because the repo has no DOM test runner and the esbuild bundle route is already
// covered by the stage suites.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(REPO, 'client/src/components/creator-next');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');
const imp = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  ✗', m); } }
function group(n) { console.log('\n==', n); }

const stage1 = read('Stage1OriginIdentity.jsx');
const stage2 = read('Stage2ClassCalling.jsx');
const stage3 = read('Stage3PastPath.jsx');
const stage4 = read('Stage4AbilitiesSkillsSpells.jsx');

group('Item 1 + 6 — two alphabetical banks');
{
  ok(stage1.includes("sortedSpecies.filter(x => x.pcCreatable !== false)") && stage1.includes("sortedSpecies.filter(x => x.pcCreatable === false)"),
    'species: an available bank and a coming-soon bank, each filtered from the one alphabetical list');
  ok(stage1.indexOf("pcCreatable !== false)") < stage1.indexOf("pcCreatable === false)"), 'species: available bank renders first');
  // 2026-12-10 redesign: the class picker is two banks of tiles, not a dropdown.
  ok(/classList\.filter\(c => c\.pcCreatable !== false\)[\s\S]*<div className="cr-bank-heading">Coming soon<\/div>[\s\S]*classList\.filter\(c => c\.pcCreatable === false\)/.test(stage2), 'classes: available bank, then Coming soon bank');
  ok(/classList\.filter\(c => c\.pcCreatable !== false\)/.test(stage2) && /classList\.filter\(c => c\.pcCreatable === false\)/.test(stage2),
    'classes: both lists come from the one alphabetical classList');
  ok(/disabled=\{c\.pcCreatable === false\} onClick=\{\(\) => pickClass\(c\.id\)\}/.test(stage2), 'classes: the coming-soon bank is shown disabled, never hidden');
}

group('Item 2 — Mixed Ancestry wording');
{
  const { spellOut } = await imp('client/src/components/creator-next/spellOut.js');
  ok(spellOut('Heal Prof. Bonus number d4s once per long rest') === 'Heal a number of d4s equal to your proficiency bonus, once per long rest',
    'the reported line spells proficiency out in full');
  ok(!/\bProf\b/.test(spellOut('AOE (line/cone), Prof times per long rest, damage scales with lvl')), 'Prof times per long rest is spelled out');
  ok(spellOut('Adv on Int, Wis, and Cha saving throws') === 'Advantage on Intelligence, Wisdom, and Charisma saving throws', 'ability names and Adv are spelled out');
  ok(spellOut('60ft tremorsense through stone, 10 min') === '60 feet tremorsense through stone, 10 minutes', 'ft and min are spelled out');
  ok(spellOut('Drop to 1 HP instead of 0') === 'Drop to 1 hit point instead of 0', 'HP becomes hit points, singular for one');
  ok(spellOut('Your shell gives AC 17') === 'Your shell gives AC 17', 'AC is left as the game writes it');
  ok(spellOut('Resistance to Necrotic and Radiant damage') === 'Resistance to Necrotic and Radiant damage', 'text with no shorthand is unchanged');
  // Every mixed-ancestry trait description reads without the shorthand once shown.
  const { MIXED_ANCESTRY_TABLES } = await imp('server/data/mixedAncestry.js').catch(() => ({}));
  const tables = MIXED_ANCESTRY_TABLES || Object.values(await imp('server/data/mixedAncestry.js')).find(v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 5) || {};
  const descriptions = [];
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.description === 'string' && 'cost' in v) descriptions.push(v.description); Object.values(v).forEach(walk); } };
  walk(tables);
  ok(descriptions.length > 30, `the sweep reads the real trait tables (${descriptions.length} traits)`);
  const shorthand = /\b(Prof|lvl|AOE|Adv|adv|temp|hp|HP|Int|Wis|Cha|Dex|Str|Con)\b|\dft\b|\d min\b/;
  const left = descriptions.map(spellOut).filter(d => shorthand.test(d));
  ok(left.length === 0, `no trait description still shows shorthand (${left.join(' | ') || 'none'})`);
  ok(stage1.includes('spellOut(tr.description)'), 'Stage 1 shows the spelled-out trait text');
  ok(stage1.includes('Your theme, chosen in Stage 3 (Past and Path), normally grants you an origin feat'), 'the forgo-origin-feat trade is explained where it appears');
  ok(/11 in all instead of 7/.test(stage1), 'the explanation states what giving it up buys (7 + 4 = 11)');
}

group('Item 3 — Size description');
{
  ok(/label="Size"\s+help="How large you stand in the world/.test(stage1), 'Size carries a descriptor line under its heading');
  ok(stage1.includes('It changes no number on your sheet'), 'the description says what is true: size changes no sheet number');
  ok(!/squeeze through and which creatures you can grapple/.test(stage1), 'the old tooltip claiming grapple/squeeze effects is gone');
}

group('Item 4 — tooltip principle');
{
  const helpOf = (src, label) => new RegExp(`label="${label}"\\s+help=["{]`).test(src);
  for (const l of ['Species', 'Extra language', 'Size', 'Where are you from\\?', 'Region', 'Gender', 'Ancestry feat', 'Mixed Ancestry']) {
    ok(helpOf(stage1, l), `Stage 1 ${l.replace('\\', '')}: description sits under the heading`);
  }
  ok(/label=\{variantRequired \? `\$\{variantLabel\} \(required\)` : 'Variant \(optional\)'\}\s+help=\{/.test(stage1), 'Stage 1 Variant: labelled required or optional, description under the heading');
  ok(/Your training\. Your class decides/.test(stage2) && !/<Tip text="Your training/.test(stage2), 'Stage 2 class description moved under its heading');
  ok(!/<Tip text="The god you serve/.test(stage2) && /The god you serve, or none at all/.test(stage2), 'Stage 2 god description moved');
  ok(!/<Tip text="Cantrips are chosen along/.test(stage4) && /Cantrips are chosen along with your class/.test(stage4), 'Stage 4 spells description moved');
  // Rule-explaining tooltips stay.
  ok(stage4.includes('At level 1, no score can be higher than 18'), 'rule tooltips stay (score limits)');
  ok(stage4.includes('Should the same proficiency come to you twice'), 'rule tooltips stay (duplicate proficiency)');
  ok(stage1.includes('<Tip text="This ability sets the attack bonus and save DC'), 'rule tooltips stay (spell ability)');
}

group('Item 5 — ancestry feats: visible list, randomize, option descriptions');
{
  ok(stage1.includes('<OptionCardList') && stage1.includes('ariaLabel="Ancestry feats"'), 'ancestry feats render as a visible list');
  ok(!/className="select"\s+value=\{featId\}/.test(stage1), 'the ancestry-feat dropdown is gone');
  ok(stage1.includes('Let fate choose') && stage1.includes('Roll again') && stage1.includes('Chosen by fate'), 'a randomize control with re-roll and a visible tag');
  ok(stage1.includes('feats.filter(x => x.id !== featId)'), 're-roll draws a different feat when more than one exists');
  ok(stage1.includes('setFateFeatId(null)'), 'picking any feat by hand replaces the random pick');
  const { resolveChoiceOptions } = await imp('client/src/components/creator-next/choiceOptions.js');
  const skills = resolveChoiceOptions({ options: 'any_skill' });
  ok(skills.length === 18 && skills.every(o => o.description), 'every skill option carries its description');
  const langs = resolveChoiceOptions({ options: 'any_language' });
  ok(langs.length > 10 && langs.every(o => o.description), `every language option carries its description (${langs.length})`);
  const fixed = resolveChoiceOptions({ options: ['Insight', 'Perception'] });
  ok(fixed.every(o => o.description), 'a fixed skill list (e.g. Relentless Drive) carries descriptions too');
  ok(skills.find(o => o.value === 'Athletics').description.startsWith('Climb cliffs'), 'descriptions come from the existing skill text, unchanged');
  ok(stage1.includes('const listed = Array.isArray(options)'), 'sub-choices with described options render as a comparable list');
}

group('Item 7 — Past and Path');
{
  ok(stage3.includes('FEAT_PICK_LIMIT = 3'), 'the pick limit is 3');
  ok(stage3.includes('disabled: full && !held.includes(o.value)'), 'at the limit every unpicked option is disabled, picked ones stay clickable');
  const card = read('OptionCardList.jsx');
  ok(card.includes('const disabled = !!item.disabled && !on'), 'a picked option can always be unpicked');
  ok(card.includes('opacity: disabled ? 0.5 : 1'), 'disabled options are shown grayed, never hidden');
  ok(stage3.includes('ariaLabel="Skills"') && stage3.includes('<strong style={{ fontFamily: \'var(--serif)\', fontSize: 15 }}>Tools</strong>'), 'Skilled has separate Skills and Tools sections');
  ok(stage3.includes('sortedByLabel('), 'options are alphabetical');
  ok(stage3.includes("key: 'Gaming Set'") && stage3.includes("key: 'Musical Instrument'"), 'Gaming Set and Musical Instrument offer their variants');
  const { resolveChoiceOptions } = await imp('client/src/components/creator-next/choiceOptions.js');
  const { toolDescription } = await imp('client/src/data/references.js');
  const artisan = resolveChoiceOptions({ options: 'any_artisan_tool' });
  const kits = resolveChoiceOptions({ options: 'any_tool_kit' });
  const sets = resolveChoiceOptions({ options: 'any_gaming_set' });
  const instruments = resolveChoiceOptions({ options: 'any_instrument' });
  ok([...artisan, ...kits, ...instruments].every(o => o.description), 'every tool and instrument option carries a description');
  ok(kits.some(o => o.value === "Navigator's Tools" && /course|map|sea/i.test(o.description)), "Navigator's Tools says what it is for");
  // The stored pick must be a name the server accepts. Mirror the server's frozen list.
  const serverSrc = fs.readFileSync(path.join(REPO, 'server/routes/character.js'), 'utf8');
  const toolsBlock = serverSrc.match(/const STAGE4_TOOLS = \[([\s\S]*?)\];/)[1];
  const serverTools = new Set([...toolsBlock.matchAll(/"([^"]*)"|'([^']*)'/g)].map(m => m[1] ?? m[2]));
  const gamingName = { Dice: 'Dice Set', Dragonchess: 'Dragonchess Set', 'Playing Cards': 'Playing Card Set', 'Three-Dragon Ante': 'Three-Dragon Ante Set' };
  const stored = [...artisan.map(o => o.value), ...kits.map(o => o.value), ...sets.map(o => gamingName[o.value]), ...instruments.map(o => o.value)];
  const rejected = stored.filter(n => !serverTools.has(n));
  ok(rejected.length === 0, `every pick the screen can store is accepted by the server (${rejected.join(', ') || 'none rejected'})`);
  ok(sets.every(o => toolDescription(gamingName[o.value])), 'each gaming set has its description');
  ok(!serverTools.has('Gaming Set') && !serverTools.has('Musical Instrument'), 'the generic family names are NOT storable, so the sub-choice is required');
}

group('Item 8 — player-facing text');
{
  ok(!stage4.includes('>Final lists<'), 'the "Final lists" heading is renamed');
  ok(stage4.includes('What your character knows and can do'), 'new heading names what the list is');
  const server = fs.readFileSync(path.join(REPO, 'server/data/spellCatalogData.js'), 'utf8');
  const client = fs.readFileSync(path.join(REPO, 'client/src/data/spellCatalog.generated.json'), 'utf8');
  for (const [name, src] of [['server catalog', server], ['client catalog', client]]) {
    ok(!/classes array|erudite application|Seal Agreement/.test(src), `${name}: the Scholar access note is gone`);
    ok(!/build step must re-read|interleaved in the extract/.test(src), `${name}: the sibling builder note is gone`);
  }
  ok(!/Oath-Sealing Covenant/i.test('') && /"oath-sealing covenant"/.test(server), 'the spell itself is still in the catalog');
}

console.log(`=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

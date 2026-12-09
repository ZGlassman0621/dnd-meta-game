// deity-depth-church-manifestations: the registry's church structure, other
// manifestations, specialty-priest summaries, deity-specific spell names and
// Lathander's avatar source detail (part 2) are stored on each god's `depth`,
// and the DM prompt carries the playable parts as fenced, source-era reference.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createDMSystemPrompt } = await import('../server/services/dmPromptBuilder.js');
const { deityPromptLines } = await import('../server/services/deityService.js');
const { PIETY_DEITIES } = await import('../server/config/mythicProgression.js');

let passed = 0, failed = 0;
const ok = (cond, label) => { if (cond) passed++; else { failed++; console.log(`  ✗ ${label}`); } };
const group = (name) => console.log(`\n${name}`);

const deities = JSON.parse(fs.readFileSync(path.join(REPO, 'client/src/data/deities.json'), 'utf8'));
const OUTSIDE = ['atheist', 'agnostic', 'bahamut', 'tiamat', 'gruumsh', 'lolth', 'sehanine', 'yondalla', 'avandra',
  'erathis', 'ioun', 'kord', 'melora', 'pelor', 'raven_queen', 'torog', 'vecna', 'zehir'];
const PROFILE_ONLY = ['asmodeus', 'corellon', 'gwaeron_windstrom', 'hoar', 'jergal', 'moradin', 'red_knight', 'savras', 'valkur'];
const registry = Object.keys(deities).filter((k) => !OUTSIDE.includes(k));
const FULL = registry.filter((k) => !PROFILE_ONLY.includes(k));
const has = (keys, f) => keys.filter((k) => f(deities[k].depth));

group('Data: field counts');
ok(FULL.length === 46, '46 Faiths & Avatars gods');
const manif = has(FULL, (d) => d.manifestations);
ok(manif.length === 45 && has(FULL, (d) => d.manifestationsNotGiven).join() === 'ao', 'manifestations: 45 with text, Ao stated as "not given" (46 entries)');
ok(has(FULL, (d) => d.church).length === 13, 'church structure for 13');
ok(has(FULL, (d) => d.specialtyPriests).length === 12 && has(FULL, (d) => d.specialtyPriestsNone).join() === 'ao', 'specialty priests: 12 summaries, Ao stated as none (13 entries)');
ok(has(FULL, (d) => d.spells).length === 41 && has(FULL, (d) => d.spells?.names.length > 0).length === 39, 'spell-name lines for 41 (39 name spells; Oghma and Ao state none)');
ok(has(FULL, (d) => d.spells && d.spells.names.length === 0).sort().join() === 'ao,oghma', 'Oghma and Ao: explicit none, no names');
ok(has(registry, (d) => d.avatarSource).join() === 'lathander', 'avatar source detail on Lathander only');
ok(deities.lathander.depth.avatarSource.text.includes('Fighter 36, Cleric 25') && deities.lathander.depth.avatarSource.text.includes('Dawnspeaker has been known to be loaned'), 'Lathander: avatar statistics and the Dawnspeaker loan kept');

group('Data: the nine short profiles gain nothing');
const PART2 = ['manifestations', 'manifestationsNotGiven', 'church', 'specialtyPriests', 'specialtyPriestsNone', 'spells', 'avatarSource'];
ok(PROFILE_ONLY.every((k) => PART2.every((f) => !(f in deities[k].depth)) && !deities[k].depth.provenance.manifestations), 'none of the nine has a part 2 field');
ok(OUTSIDE.every((k) => !deities[k].depth), 'no god outside the registry gets depth');

group('Data: provenance and rules status');
const withProv = (f) => FULL.filter((k) => deities[k].depth[f] !== undefined);
ok(['manifestations', 'church', 'specialtyPriests', 'spells'].every((f) => withProv(f).every((k) => {
  const pv = deities[k].depth.provenance[f];
  return pv?.book === 'Faiths & Avatars (TSR, 1996)' && /^pp?\. /.test(pv.pages);
})), 'every part 2 block names its book and a page reference');
ok(deities.lathander.depth.provenance.church.pages === 'pp. 90–92' && deities.ao.depth.provenance.spells.pages === 'p. 30; intro pp. 15–16', 'page references carried exactly');
ok(deities.lathander.depth.provenance.avatarSource.pages === 'pp. 90–92', 'avatar source detail has provenance');
ok(FULL.filter((k) => deities[k].depth.specialtyPriests).every((k) => /not active 2024 rules/.test(deities[k].depth.specialtyPriests.status)) && /not active 2024 rules/.test(deities.lathander.depth.avatarSource.status), 'second-edition mechanics labelled source reference only');
ok(deities.lathander.depth.specialtyPriests.name === 'Morninglords' && deities.akadi.depth.specialtyPriests.name === 'Airwalkers' && deities.amaunator.depth.specialtyPriests.name === 'Sunlords/Sunladies', 'specialist priest names');
ok(deities.lathander.depth.church.includes('Ranks in ascending order: Dawngreeter, Dawnlord') && deities.lathander.depth.spells.names.length === 7, 'Lathander wording and spell names preserved');
ok(Array.isArray(deities.bhaal.depth.manifestations) && deities.bhaal.depth.manifestations.length === 2, 'Bhaal: two manifestation paragraphs kept in order');
ok(deities.myrkul.depth.spells.names.includes('quench the spirit') && deities.torm.depth.spells.names.includes("Lion's Roar (quest spell)"), 'spell names follow the entry (Myrkul, Torm)');

group('Data: nothing existing changed');
let before = null;
try { before = JSON.parse(execFileSync('git', ['show', '794a3bf:client/src/data/deities.json'], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 })); } catch { /* a shallow clone */ }
if (before) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(Object.entries(before).every(([k, d]) => Object.entries(d).every(([f, v]) => f === 'depth' || same(deities[k][f], v))), 'every pre-existing top-level field of every god is identical');
  ok(Object.entries(before).every(([k, d]) => !d.depth || Object.entries(d.depth).every(([f, v]) => f === 'provenance' || same(deities[k].depth[f], v))), 'every earlier depth field is identical');
  ok(Object.entries(before).every(([k, d]) => !d.depth || Object.entries(d.depth.provenance).every(([f, v]) => same(deities[k].depth.provenance[f], v))), 'every earlier provenance entry is identical');
} else console.log('  (old file not in this clone: comparison skipped)');
ok(Object.keys(PIETY_DEITIES).length === 53, 'piety list unchanged at 53');

group('Prompt: Lathander');
const CHAR = { name: 'Garrick', race: 'Human', class: 'Cleric', level: 3, current_hp: 20, max_hp: 20, faith: 'Lathander' };
const build = (character, extra = {}) => createDMSystemPrompt(character, { companions: [], sessionYear: 1492, ...extra });
const p = build(CHAR);
const L = deities.lathander.depth;
ok(p.includes(`Manifestations and signs: ${L.manifestations}`), 'other manifestations, whole');
ok(p.includes(`Church structure: ${L.church}`), 'church structure and ranks, whole');
ok(p.includes('Specialist priests: the books call Lathander\'s specialist priests "Morninglords"'), 'Morninglord identity');
ok(p.includes('Rosemantle, Rosetouch, Sunrise, Boon of Lathander, Shield of Lathander, False Dawn, Greater Shield of Lathander.'), 'named Lathanderian spells');
ok(!/Rosemantle \(1st\)|Full spell text/.test(p), 'spell levels and the transcription note stay out');
for (const bit of ['Wisdom 14, Charisma 12', 'prime requisites', 'major spheres', 'false dawn once a day at 9th', '+10% bonus', 'Fighter 36', 'HP 234', 'MR 80%', 'Spells P: 11/11', 'Dawnspeaker has been known']) {
  ok(!p.includes(bit), `prompt has no specialty-priest mechanics or avatar statistics: "${bit}"`);
}
ok(p.includes('SIGNS AND OMENS, source-era reference from Faiths & Avatars (TSR, 1996), pp. 90–92') && p.includes('those are NOT rules in this game') && p.includes('never change HP, conditions or abilities because of it'), 'manifestation mechanics fenced');
ok(p.includes('Church of Lathander: SOURCE-ERA REFERENCE') && p.includes('The campaign date (1492 DR) and what has been established in play come first') && p.includes('whether Lathander is alive are true only if 1492 DR and play agree'), 'church framed by era');
ok(p.includes('Deeper lore on Lathander') && p.includes('Dogma:') && p.includes('Favored weapon, Faiths and Pantheons (2002): light or heavy mace'), 'earlier deity fields still there');

group('Prompt: a god with no church structure or specialist priests (Tempus)');
const t = deityPromptLines('Tempus', 1492).join('\n');
ok(t.includes('Manifestations and signs: Sometimes manifests before a battle') && t.includes('Holy Flail, Reveal.'), 'manifestations and spells');
ok(!t.includes('Church of Tempus') && !t.includes('Church structure') && !t.includes('Specialist priests'), 'no invented church or specialist material');
const shar = deityPromptLines('Shar', 1492).join('\n');
ok(shar.includes('Manifestations and signs:') && !shar.includes('Spells the books name'), 'Shar: manifestations, no spell line (the entry names none)');
const oghma = deityPromptLines('Oghma', 1492).join('\n');
ok(oghma.includes('Manifestations and signs:') && !oghma.includes('Spells the books name'), 'Oghma: explicit none sends no spell line');
const ao = deityPromptLines('Ao', 1492).join('\n');
ok(!ao.includes('Manifestations and signs') && !ao.includes('Spells the books name') && ao.includes('Church structure: Clergy: ministers'), 'Ao: church only, no manifestations');
const valkur = deityPromptLines('Valkur', 1492).join('\n');
ok(!valkur.includes('Manifestations') && !valkur.includes('Church of') && !valkur.includes('Spells the books name'), 'a short profile: nothing lengthened');
ok(deityPromptLines('Akadi', 1492).join('\n').includes('"Airwalkers"'), 'Akadi: Airwalkers');

group('Prompt: blank, non-registry, companions, eras');
const blank = build({ ...CHAR, faith: '' });
ok(!blank.includes('Manifestations and signs') && !blank.includes('Church of') && !blank.includes('What the faith of'), 'blank faith: no deeper block');
const bahamut = build({ ...CHAR, faith: 'Bahamut' });
ok(bahamut.includes('- Faith: Bahamut') && !bahamut.includes('Manifestations and signs') && !bahamut.includes('What the faith of'), 'non-registry faith: unchanged');
const party = build({ ...CHAR, faith: '' }, { companions: [{ name: 'Toma', race: 'Human', faith: 'Tempus', progression_type: 'npc_stats' }] });
ok(party.includes('    Manifestations and signs: Sometimes manifests before a battle') && party.includes('    Spells the books name'), "a companion's god carries the part 2 lines, indented");
ok(deityPromptLines('Bane', -360).join('\n').includes('still a mortal') && !deityPromptLines('Bane', -360).join('\n').includes('Church of'), '-360: Bane is a mortal, so no church is told');
ok(deityPromptLines('Bhaal', -360).join('\n').includes('still a mortal') && !deityPromptLines('Myrkul', -360).join('\n').includes('Manifestations'), '-360: Bhaal and Myrkul likewise');
ok(deityPromptLines('Grumbar', -360).join('\n').includes('true only if -360 DR and play agree'), '-360: church framed against the campaign date');
ok(deityPromptLines('Bane', null).join('\n').includes('The campaign date'), 'no year: framed against "the campaign date"');

group('Prompt size (reported)');
const chars = (faith, year = 1492) => build({ ...CHAR, faith }, { sessionYear: year }).length;
console.log(`  blank ${chars('')}; Lathander ${chars('Lathander')}; Tempus ${chars('Tempus')}; Savras (short) ${chars('Savras')}`);
const sizes = registry.map((k) => [k, chars(deities[k].name) - chars('')]).sort((a, b) => b[1] - a[1]);
console.log(`  largest: ${sizes.slice(0, 3).map(([k, n]) => `${k} +${n}`).join(', ')}; median +${sizes[Math.floor(sizes.length / 2)][1]}; smallest +${sizes[sizes.length - 1][1]}`);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

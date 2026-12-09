// deity-registry-wiring: the registry's god text is in deities.json, and the
// regular-play DM prompt carries the god a character or companion follows.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createDMSystemPrompt } = await import('../server/services/dmPromptBuilder.js');
const { findRegistryDeity, deityPromptLines, godEra, sessionYear } = await import('../server/services/deityService.js');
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

group('Data: 55 registry deities');
ok(registry.length === 55, `55 registry deities (got ${registry.length})`);
ok(FULL.length === 46, `46 full entries (got ${FULL.length})`);
for (const k of FULL) {
  const d = deities[k];
  ok(['symbol', 'dogma', 'holyDays', 'centersOfWorship', 'avatar'].every((f) => d[f]), `${k}: symbol, dogma, holy days, centers, avatar`);
}
for (const k of PROFILE_ONLY) {
  const d = deities[k];
  ok(d.supplement && !d.dogma && !d.symbol && !d.avatar, `${k}: short profile only, nothing added to it`);
}
ok(JSON.stringify(registry.filter((k) => deities[k].favoredWeapon).sort()) === '["iyachtu_xvim","mask"]', 'a favored weapon only where the registry names one');
ok(registry.filter((k) => deities[k].supplement?.storyOptions).length === 49, '49 gods carry background story options');

group('Data: everything outside the registry, and every old field, unchanged');
let before = null;
try { before = JSON.parse(execFileSync('git', ['show', '8b9526a:client/src/data/deities.json'], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { /* a shallow clone */ }
if (before) {
  ok(OUTSIDE.every((k) => JSON.stringify(deities[k]) === JSON.stringify(before[k])), 'the 16 non-registry gods, Atheist and Agnostic are identical');
  ok(Object.entries(before).every(([k, d]) => Object.entries(d).every(([f, v]) => deities[k][f] === v)), 'no existing field changed');
} else console.log('  (old file not in this clone: comparison skipped)');
ok(OUTSIDE.every((k) => findRegistryDeity(deities[k].name) === null), 'none of them gets a god block');
ok(Object.keys(PIETY_DEITIES).length === 53, 'piety list unchanged at 53');

group('Prompt: Lathander, and blank faith');
const CHAR = { name: 'Garrick', race: 'Human', class: 'Cleric', level: 3, current_hp: 20, max_hp: 20, faith: 'Lathander' };
const build = (character, extra = {}) => createDMSystemPrompt(character, { companions: [], sessionYear: 1492, ...extra });
const withGod = build(CHAR);
const L = deities.lathander;
ok(withGod.includes('- Faith: Lathander'), 'the faith line is there');
ok(withGod.includes(`Dogma: ${L.dogma}`), 'dogma, whole');
ok(withGod.includes(`Holy days: ${L.holyDays}`) && withGod.includes('Song of Dawn'), 'holy days, whole');
ok(withGod.includes(`Symbol: ${L.symbol}`), 'symbol');
ok(withGod.includes(`Major centers of worship: ${L.centersOfWorship}`), 'major centers of worship');
ok(!withGod.includes("Avatar's weapon:"), 'no avatar weapon line for Lathander');
const blank = build({ ...CHAR, faith: '' });
ok(!blank.includes('What the faith of') && !blank.includes('- Faith:'), 'blank faith: no god block');
ok(build({ ...CHAR, faith: 'Mask' }).includes("Avatar's weapon: A long sword +4 named Stealthwhisper"), "a named avatar weapon reaches the DM, labelled as the avatar's");
const bahamut = build({ ...CHAR, faith: 'Bahamut' });
ok(bahamut.includes('- Faith: Bahamut') && !bahamut.includes('What the faith of'), 'non-registry god: the faith line only');
ok(findRegistryDeity('Selûne') && findRegistryDeity('selune') && findRegistryDeity('Red Knight'), 'names and keys both resolve');

group('Prompt: companions');
const companion = { name: 'Toma', race: 'Human', faith: 'Tempus', progression_type: 'npc_stats' };
const party = build({ ...CHAR, faith: '' }, { companions: [companion] });
ok(party.includes('Faith/Deity: Tempus') && party.includes(`    Dogma: ${deities.tempus.dogma}`), 'a companion\'s god is carried');
ok(!build({ ...CHAR, faith: '' }, { companions: [{ ...companion, faith: null }] }).includes('What the faith of'), 'a companion with no faith adds nothing');

group('Disagreements: both versions stored, the year picks');
for (const k of ['bane', 'leira', 'myrkul', 'amaunator', 'bhaal']) {
  const d = deities[k].bookDisagreement;
  ok(d?.faiths_and_avatars?.status === 'dead' && d?.faiths_of_the_forgotten_realms?.status === 'active', `${k}: both tagged versions`);
}
ok(Object.values(deities).filter((d) => d.bookDisagreement).length === 6, 'six disagreements, no more');
ok(!deities.mystra.bookDisagreement && !deities.kossuth.bookDisagreement, 'Mystra and Kossuth are not disagreements');
const bane = (year) => deityPromptLines('Bane', year).join('\n');
ok(bane(1492).includes('resurrected, active faith') && !bane(1492).includes('He was destroyed'), '1492: active');
ok(bane(1492).includes('Midwinter') && !bane(1492).includes('Black Lord\'s Cloak'), '1492: holy days and temples from the 5e-era book only');
ok(bane(1365).includes('He was destroyed') && bane(1365).includes('Black Lord\'s Cloak'), '1365: dead, 1996 book');
ok(bane(1400) .includes('He was destroyed'), '1400 (neither book): 1996 default');
ok(bane(null).includes('He was destroyed'), 'no year: 1996 default');
ok(bane(1271).includes('is alive') && !bane(1271).includes('He was destroyed'), '1271: alive');
ok(bane(-360).includes('still a mortal') && !bane(-360).includes('Dogma:'), '-360: a mortal, no church');
ok(godEra('myrkul', -357) === 'alive' && godEra('bhaal', -358) === 'mortal', 'the Dead Three ascend in -357');
ok(godEra('leira', -360) === 'alive' && godEra('amaunator', 1271) === 'dead', 'Leira alive early; Amaunator takes the default');
const gondDays = deities.gond.bookDisagreement;
ok(gondDays.faiths_and_avatars.festival.includes('following') && gondDays.faiths_of_the_forgotten_realms.festival.includes('preceding'), 'Gond: both festival dates stored');
for (const year of [1271, 1365, 1492]) {
  const text = deityPromptLines('Gond', year).join('\n');
  ok(text.includes('following Greengrass') && !text.includes('preceding Greengrass'), `Gond ${year}: after Greengrass`);
}
ok(!deityPromptLines('Moander', 1271).join('\n').includes('was slain') && deityPromptLines('Moander', 1492).join('\n').includes('was slain'), 'a death is not told before the Time of Troubles');

group('Session year');
ok(sessionYear({ rowBuilt: true, clockYear: -360, eraYears: '1492 DR' }) === -360, 'a built campaign reads its clock');
ok(sessionYear({ clockYear: 1492, eraYears: '1350-1370 DR' }) === 1350, 'then the chosen era');
ok(sessionYear({ clockYear: 1492, planYear: 1491 }) === 1491, 'then the imported plan');
ok(sessionYear({ clockYear: 1492, characterYear: 1271 }) === 1271, 'then the character\'s own year');
ok(sessionYear({ clockYear: 1493, characterYear: 1492 }) === 1493, 'else the world clock');

group('Prompt size (reported)');
const chars = (faith) => build({ ...CHAR, faith }).length;
const sizes = Object.fromEntries(registry.map((k) => [k, chars(deities[k].name) - chars('')]));
const ranked = Object.entries(sizes).sort((a, b) => b[1] - a[1]);
console.log(`  prompt with no faith: ${chars('')} chars; Lathander adds ${sizes.lathander}; Tempus adds ${sizes.tempus}`);
console.log(`  largest: ${ranked.slice(0, 3).map(([k, n]) => `${k} ${n}`).join(', ')}; smallest: ${ranked.slice(-2).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`  median: ${ranked[Math.floor(ranked.length / 2)][1]}`);

// A realistic table: a Lathander cleric with a Tempus companion.
const strip = (c) => deityPromptLines(c, 1492).join('\n').length;
const after = build(CHAR, { companions: [companion] }).length;
const added = strip('Lathander') + strip('Tempus');
console.log(`  cleric of Lathander + Tempus companion: before about ${after - added} chars, after ${after} chars`);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

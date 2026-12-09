// deity-depth-identity-faith-life: the registry's identity, relationships and
// faith-life text (part 1) is stored on each god as `depth`, and the DM prompt
// carries it as source-era reference. Also the Amaunator era fix.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createDMSystemPrompt } = await import('../server/services/dmPromptBuilder.js');
const { deityPromptLines, godEra, AMAUNATOR_FADES } = await import('../server/services/deityService.js');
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
const count = (keys, f) => keys.filter((k) => f(deities[k].depth)).length;

group('Data: 55 gods, field counts');
ok(registry.length === 55 && registry.every((k) => deities[k].depth), 'all 55 registry gods carry depth');
ok(OUTSIDE.every((k) => !deities[k].depth), 'no god outside the registry gets depth');
const CORE = ['titles', 'aliases', 'domainName', 'superior', 'allies', 'foes', 'worshippersAlignment', 'orders'];
ok(FULL.length === 46 && FULL.every((k) => CORE.every((f) => deities[k].depth[f])), '46 gods with every core identity field');
ok(count(FULL, (d) => d.pronunciation) === 45 && !deities.moander.depth.pronunciation, 'pronunciation for 45 (Moander gives none)');
ok(count(registry, (d) => d.description) === 31, 'description/history for 31');
ok(count(registry, (d) => d.dayToDay) === 13 && count(registry, (d) => d.vestments) === 13 && count(registry, (d) => d.adventuringGarb) === 13, 'day to day, vestments, adventuring garb for 13 each');
ok(count(registry, (d) => d.orders) === 46, 'affiliated orders for 46');
ok(count(registry, (d) => d.followerName) === 42 && count(registry, (d) => d.followerNameNotGiven) === 8, 'follower names: 42 given, 8 explicitly not given');
ok(['ao', 'ibrandul', 'iyachtu_xvim', 'moander', 'shaundakul'].every((k) => !deities[k].depth.followerName && !deities[k].depth.followerNameNotGiven), 'the 5 gods with no follower-name field have none');
ok(count(registry, (d) => d.favoredWeapon?.weapon) === 52, 'favored weapons for 52');
ok(['ao', 'asmodeus', 'iyachtu_xvim'].every((k) => deities[k].depth.favoredWeapon.weapon === null && deities[k].depth.favoredWeapon.note), 'Ao, Asmodeus and Iyachtu Xvim blank, with a note');
ok(deities.lathander.depth.favoredWeapon.weapon === 'light or heavy mace' && deities.amaunator.depth.favoredWeapon.source === 'Lost Empires of Faerûn', 'weapon and its source book kept together');

group('Data: the nine short profiles gain nothing invented');
const SHORT_OK = ['provenance', 'followerName', 'followerNameNotGiven', 'favoredWeapon'];
for (const k of PROFILE_ONLY) {
  const f = Object.keys(deities[k].depth);
  ok(f.every((x) => SHORT_OK.includes(x)) && !deities[k].depth.provenance.lore, `${k}: follower name and favored weapon only`);
}

group('Data: provenance and wording');
ok(FULL.every((k) => deities[k].depth.provenance.lore?.book === 'Faiths & Avatars (TSR, 1996)' && /^p/.test(deities[k].depth.provenance.lore.pages)), 'every deeper block: book and page reference');
ok(deities.lathander.depth.provenance.lore.pages === 'pp. 90–92' && deities.ao.depth.provenance.lore.pages === 'p. 30; intro pp. 15–16', 'page references carried exactly');
ok(registry.every((k) => deities[k].depth.favoredWeapon && deities[k].depth.provenance.favoredWeapon?.book), 'every favored weapon names its book');
ok(registry.filter((k) => deities[k].depth.followerName || deities[k].depth.followerNameNotGiven).every((k) => deities[k].depth.provenance.followerName?.book), 'follower names name their book');
ok(deities.lathander.depth.foes.includes('Moander (now dead)'), '"now dead" kept in stored data');
ok(deities.lathander.depth.vestments.includes('"sun robes"') && deities.lathander.depth.orders.startsWith('The Order of the Aster'), 'wording preserved (Lathander)');
ok(deities.tyr.depth.orders.includes('Hammers of Grimjaws') && deities.tyr.depth.sourceNotes[0].includes('Tales'), 'Tyr: orders and the Tales misprint note');
ok(deities.waukeen.depth.description.length === 3 && deities.bhaal.depth.dayToDay.length === 2, 'multi-paragraph text kept in order');
const maskLines = deityPromptLines('Mask', 1492).join('\n');
ok(maskLines.includes("Avatar's weapon: A long sword +4 named Stealthwhisper") && maskLines.includes('Favored weapon, Faiths and Pantheons (2002): longsword') && !maskLines.includes('Favored weapon: '), "Mask: Stealthwhisper labelled the avatar's weapon, longsword the favored weapon");
const xvimLines = deityPromptLines('Iyachtu Xvim', 1492).join('\n');
ok(xvimLines.includes("Avatar's weapon: The Scimitar of Souls") && !xvimLines.includes('Favored weapon'), "Xvim: Scimitar of Souls labelled the avatar's weapon, no favored weapon line");
ok(deities.mask.favoredWeapon.includes('Stealthwhisper') && deities.mask.depth.favoredWeapon.weapon === 'longsword', 'avatar weapon text and favored weapon stay separate fields');

group('Data: nothing existing changed');
let before = null;
try { before = JSON.parse(execFileSync('git', ['show', 'd5af578:client/src/data/deities.json'], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 })); } catch { /* a shallow clone */ }
if (before) {
  ok(Object.entries(before).every(([k, d]) => Object.entries(d).every(([f, v]) => JSON.stringify(deities[k][f]) === JSON.stringify(v))), 'every existing field of every god is identical');
} else console.log('  (old file not in this clone: comparison skipped)');
ok(Object.keys(PIETY_DEITIES).length === 53, 'piety list unchanged at 53');

group('Prompt: Lathander');
const CHAR = { name: 'Garrick', race: 'Human', class: 'Cleric', level: 3, current_hp: 20, max_hp: 20, faith: 'Lathander' };
const build = (character, extra = {}) => createDMSystemPrompt(character, { companions: [], sessionYear: 1492, ...extra });
const p = build(CHAR);
const D = deities.lathander.depth;
ok(p.includes(`Titles: ${D.titles}`) && p.includes(`Also known as: ${D.aliases}`), 'titles and aliases');
ok(p.includes(`Home domain: ${D.domainName}`) && p.includes(`Answers to: ${D.superior}`), 'domain name and superior');
ok(p.includes(`Allies: ${D.allies}`) && p.includes(`Foes: ${D.foes}`), 'allies and foes');
ok(p.includes(`Worshippers' alignment: ${D.worshippersAlignment}`) && p.includes('Followers are called: Lathanderian / Lathanderite'), "worshippers' alignment and follower name");
ok(p.includes('Favored weapon, Faiths and Pantheons (2002): light or heavy mace'), 'favored weapon with its source');
ok(p.includes(`Character and story: ${D.description[0]}`), 'description, whole');
ok(p.includes(`Day to day: ${D.dayToDay[0]}`) && p.includes(`Affiliated orders: ${D.orders}`), 'day to day and orders');
ok(p.includes(`Priestly vestments: ${D.vestments}`) && p.includes(`Adventuring garb: ${D.adventuringGarb}`), 'vestments and adventuring garb');
ok(p.includes('Deeper lore on Lathander: SOURCE-ERA REFERENCE from Faiths & Avatars (TSR, 1996), pp. 90–92.') && p.includes('The campaign date (1492 DR) and what has been established in play come first'), 'source-era framing, with the campaign date');
ok(p.includes('Dogma:') && p.includes('Holy days:') && p.includes('Major centers of worship:'), 'first job fields still there');

group('Prompt: blank, non-registry, companions, short profiles');
const blank = build({ ...CHAR, faith: '' });
ok(!blank.includes('Deeper lore') && !blank.includes('What the faith of'), 'blank faith: no deeper block');
const bahamut = build({ ...CHAR, faith: 'Bahamut' });
ok(bahamut.includes('- Faith: Bahamut') && !bahamut.includes('Deeper lore') && !bahamut.includes('What the faith of'), 'non-registry faith: unchanged');
const companion = { name: 'Toma', race: 'Human', faith: 'Tempus', progression_type: 'npc_stats' };
const party = build({ ...CHAR, faith: '' }, { companions: [companion] });
ok(party.includes('    Deeper lore on Tempus:') && party.includes(`    Affiliated orders: ${deities.tempus.depth.orders}`), 'a companion\'s god carries the deeper block, indented');
const valkur = deityPromptLines('Valkur', 1492).join('\n');
ok(!valkur.includes('Deeper lore') && valkur.includes('Favored weapon, Faiths and Pantheons (2002): cutlass') && !valkur.includes('Followers are called'), 'a short profile: favored weapon only, nothing lengthened');
ok(!deityPromptLines('Ao', 1492).join('\n').includes('Favored weapon, '), 'Ao: no favored weapon line');
ok(!deityPromptLines('Tyr', 1492).join('\n').includes('Tales'), 'the Tales misprint note stays out of the prompt');

group('Source-era claims do not override the campaign date');
const lath = deityPromptLines('Lathander', -360).join('\n');
ok(lath.includes('Foes: Cyric, Talos, Shar, Moander (now dead)') && lath.includes('is true only if -360 DR and play agree') && lath.includes('has not happened yet'), '-360: "now dead" is kept but framed as not binding');
const bane = deityPromptLines('Bane', -360).join('\n');
ok(bane.includes('still a mortal') && !bane.includes('Deeper lore') && !bane.includes('Titles:'), '-360: Bane is a mortal, so no deeper lore is told');
ok(deityPromptLines('Bane', null).join('\n').includes('The campaign date and what has been established in play come first'), 'no year: framed against "the campaign date"');

group('Amaunator: alive at -360 DR (era fix)');
ok(godEra('amaunator', -360) === 'alive', 'godEra reads Amaunator alive at -360');
ok(godEra('amaunator', AMAUNATOR_FADES - 1) === 'alive' && godEra('amaunator', AMAUNATOR_FADES) === 'dead', 'alive up to the derived boundary, then dead');
ok(godEra('amaunator', 1271) === 'dead' && godEra('amaunator', 1365) === 'dead' && godEra('amaunator', 1492) === 'active' && godEra('amaunator', null) === 'dead', 'later eras unchanged: 1271, 1365 dead; 1492 active; no year dead');
const am = deityPromptLines('Amaunator', -360).join('\n');
ok(am.includes('Status: Amaunator is alive and answers the faithful.') && !am.includes('Amaunator is dead'), '-360 prompt: alive, not dead');
ok(!/66[01]|death year|died in/i.test(am.split('Deeper lore')[0].split('Status:')[1].split('\n')[0]), 'no death year is told in the status line');
ok(deityPromptLines('Amaunator', 1271).join('\n').includes('Amaunator is dead.'), '1271 prompt: dead, as before');
ok(godEra('bane', -360) === 'mortal' && godEra('bane', 1300) === 'alive' && godEra('bane', 1365) === 'dead' && godEra('leira', -360) === 'alive' && godEra('moander', 1365) === 'dead', 'no other god changed');

group('Prompt size (reported)');
const chars = (faith, year = 1492) => build({ ...CHAR, faith }, { sessionYear: year }).length;
console.log(`  blank ${chars('')}; Lathander ${chars('Lathander')}; Savras (short) ${chars('Savras')}; Waukeen ${chars('Waukeen')}; Tempus ${chars('Tempus')}; Amaunator -360 ${chars('Amaunator', -360)}`);
const sizes = registry.map((k) => [k, chars(deities[k].name) - chars('')]).sort((a, b) => b[1] - a[1]);
console.log(`  largest: ${sizes.slice(0, 3).map(([k, n]) => `${k} +${n}`).join(', ')}; median +${sizes[Math.floor(sizes.length / 2)][1]}; smallest +${sizes[sizes.length - 1][1]}`);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

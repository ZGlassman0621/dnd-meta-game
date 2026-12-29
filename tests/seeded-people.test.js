/**
 * The people seeded into the world (docs/pm/seeded-people/BRIEF.md): who they are and when, that they may be
 * met and never have to be, that a build seats one like anybody else, what they are when they join, the two
 * animals, and that a purge of play leaves them. Models are stubbed or not called.
 *
 * Run: npm test seeded-people
 */
import { readFileSync } from 'node:fs';
import db from '../server/database.js';
import { check, dbAll, dbGet, dbRun, fight, finish, group, hero, safeParse, svc, withDice, withFaces } from './helpers/reviewFight.js';
import { stubAsk } from './helpers/plannerStub.js';
import { restoreLlm } from './helpers/llmHarness.js';

process.env.FF_SEEDED_PEOPLE = 'true'; // the runner has it off for the suites that count a chapter's people

const { DEALT_AGENDAS, SEEDED_PEOPLE, seededPerson } = await import('../server/data/seededPeople.js');
const { REALMS_REGIONS, placesIn } = await import('../client/src/data/realmsPlaces.js');
const { findArmor, findGear, findTool, findWeapon } = await import('../server/data/equipment2024.js');
const { lookupSpell } = await import('../server/data/spellCatalog.js');
const { seedPeople } = await svc('seededPeopleSeed');
const S = await svc('seededPeopleService');
const { createRoller } = await svc('campaignBuilder/seededRoller');
const { buildCampaign, templateFill } = await svc('campaignBuildService');
const { fillChapter } = await svc('campaignFillService');
const C = await svc('campaignChapterService');
const { openThreads } = await svc('campaignThreadService');
const { resolveSpecies } = await svc('speciesService');
const { settleAsk } = await svc('recruitmentService');
const { ensureGoal } = await svc('companionGoalService');
const { companyLines } = await svc('companyLinesService');

await svc('summonService'); await svc('partyAttackService'); // their handlers, as the server loads them

const run = (q) => db.execute(q);
const rowOf = (key) => dbGet('SELECT * FROM seeded_people WHERE key = ?', [key]);
/** A build seed whose die for this chapter says somebody is there. */
const luckySeed = (word, number = 1, want = true) => { for (let i = 0; ; i++) if ((createRoller(`${word}${i}|seeded-people|${number}`).die('turns up', 100) <= S.TURNS_UP) === want) return `${word}${i}`; };
/** A character with a campaign of their own, ready to be built. */
async function player(level = 1) {
  const f = await hero({ level });
  if (!(await f.pc()).campaign_id) throw new Error('the fixture has no campaign');
  f.campaignId = Number((await f.pc()).campaign_id);
  return f;
}
const build = (f, { seed, year = -360, region = 'The Sword Coast' }) => buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outlineKey: 'brewery', seed, year, region, fill: templateFill });
/** Puts one of them in this campaign's chapter by hand, through the real seating. */
async function seat(f, key) {
  const person = seededPerson(key);
  const chapter = await dbGet('SELECT * FROM campaign_chapters WHERE campaign_id = ? ORDER BY number DESC LIMIT 1', [f.campaignId]);
  const region = placesIn('region', person.from).find((r) => r.id === person.home).name;
  for (let i = 0; i < 4000; i++) {
    const seed = `${key}-${i}`;
    if (createRoller(`${seed}|seeded-people|1`).die('turns up', 100) > S.TURNS_UP) continue;
    const could = await S.livingIn(run, { year: person.from, region });
    if (createRoller(`${seed}|seeded-people|1`).pick('who', could)?.person.key !== key) continue;
    await S.seatSomebody(run, { campaignId: f.campaignId, chapterId: Number(chapter.id), number: 1, year: person.from, region, seed });
    return Number((await rowOf(key)).npc_id);
  }
  throw new Error(`${key} was never seated`);
}

await group('1. Who they are: twenty-four, one to a generation, true to their era', async () => {
  const rows = await dbAll('SELECT * FROM seeded_people');
  check(SEEDED_PEOPLE.length === 24 && rows.length === 24, `twenty-four people are in the world at boot (${rows.length})`);
  const before = JSON.stringify(rows);
  await seedPeople(db);
  check(JSON.stringify(await dbAll('SELECT * FROM seeded_people')) === before, 'a second boot changes nothing: a life is rolled once');
  const gaps = SEEDED_PEOPLE.slice(1).map((p, i) => p.from - SEEDED_PEOPLE[i].from);
  check(SEEDED_PEOPLE[0].from === -360 && SEEDED_PEOPLE.at(-1).from === 1490 && gaps.every((g) => g >= 35 && g <= 90), `from -360 to 1490, never crowded and never empty (gaps ${Math.min(...gaps)} to ${Math.max(...gaps)} years)`);
  const kin = (s) => SEEDED_PEOPLE.filter((p) => p.species === s);
  check(kin('Dragonborn').length === 3 && kin('Dragonborn').every((p) => p.from - p.age >= 1385), 'the three dragonborn are born after 1385');
  check(kin('Tabaxi').length === 1 && kin('Tabaxi')[0].from > 1361, 'the tabaxi comes after 1361');
  check(!SEEDED_PEOPLE.some((p) => /tiefling|shifter/i.test(p.species)) && !SEEDED_PEOPLE.some((p) => p.subclass === 'Brute'), 'no tieflings, no shifters, no Brute');
  const words = JSON.stringify(SEEDED_PEOPLE);
  check(!/Galadriel|Gardner|Daenerys|Elbereth|Bolger|the Traveler/i.test(words), 'none of the borrowed names is left anywhere');
  check(!/\bhorns? (?:mark|and tail)|\btails\b|tiefling|shifter/i.test(words), 'and nothing of the peoples they no longer are');
  check(SEEDED_PEOPLE.every((p) => [p.home, ...p.roams].every((id) => REALMS_REGIONS.some((r) => r.id === id) && placesIn('region', p.from).some((r) => r.id === id))), 'every home and every road stands in their year');
  check(SEEDED_PEOPLE.every((p) => resolveSpecies(p.species)?.entry), 'every people is one the game has');
  const odd = SEEDED_PEOPLE.flatMap((p) => [...Object.values(p.gear).filter((g) => g !== 'Shield' && !findArmor(g) && !findWeapon(g)), ...p.pack.filter((g) => g !== 'Spellbook' && !findWeapon(g) && !findTool(g) && !findGear(g)), ...[...p.cantrips, ...p.spells].filter((x) => !lookupSpell(x))]);
  check(!odd.length, `gear and spells are on the game's lists (${odd})`);
  check(SEEDED_PEOPLE.filter(S.waits).map((p) => p.key).sort().join() === 'aoife,aurelius,dradara,rosfira', 'four wait for their subclass');
  check(S.wayOf(seededPerson('kaelen')) === 'Beast Master' && S.wayOf(seededPerson('rosemary')) === 'Battle Master', 'Kaelen has a stand-in, Rosemary is a Battle Master');
  check(rows.every((r) => { const p = seededPerson(r.key); return r.dies_year >= p.from + 10 && r.dies_year - (p.from - p.age) <= Math.max(p.span * 1.11, p.age + 10); }), 'every life ends within what their kind lives');
  check(rows.every((r) => (r.agenda_tier === 'surface') === (r.agenda_key === null) && (r.agenda_key === null || DEALT_AGENDAS.find((a) => a.key === r.agenda_key).tier === r.agenda_tier)), 'what each hides was dealt by the system, at the tier it rolled');
});

await group('2. Meeting is possible and never promised', async () => {
  const at = async (year, region) => (await S.livingIn(run, { year, region })).map((x) => x.person.key);
  check((await at(-360, 'The Sword Coast')).join() === 'barbeau', 'on the Sword Coast in -360 it could be Barbeau');
  check(!(await at(-361, 'The Sword Coast')).length && !(await at(-360, 'Kara-Tur')).length && !(await at(-360, 'Nowhere Vale')).length, 'nobody before their year, nor far from where they live');
  check(!(await at(-185, 'Western Heartlands')).includes('dradara'), 'somebody who waits is not met');
  await dbRun("UPDATE seeded_people SET dies_year = -340 WHERE key = 'barbeau'");
  check(!(await at(-339, 'Sword Coast')).length && (await at(-340, 'Sword Coast')).length === 1, 'nor anybody whose years are over');
  await dbRun("UPDATE seeded_people SET dies_year = 50 WHERE key = 'barbeau'");
  let there = 0;
  for (let i = 0; i < 1000; i++) if (createRoller(`s${i}|seeded-people|1`).die('turns up', 100) <= S.TURNS_UP) there++;
  check(there > 150 && there < 250, `about one chapter in five has somebody (${there} of 1000)`);
  const p = seededPerson('barbeau');
  check(S.levelJoining(p, { age: 330, usual: 1 }) === 3 && S.levelJoining(p, { age: 330, usual: 9 }) === 9 && S.levelJoining(p, { age: 700, usual: 9 }) === 8 && S.levelJoining(p, { age: 700, usual: 2, before: 6 }) === 6, 'level: never under 3, the usual one after that, one less when old, never less than they had');
});

let first;
await group('3. A campaign is built, and Barbeau is staying in town', async () => {
  const none = await player();
  await build(none, { seed: luckySeed('quiet', 1, false) });
  check(!(await dbAll("SELECT 1 FROM chapter_people WHERE campaign_id = ? AND origin = 'seeded'", [none.campaignId])).length && !(await rowOf('barbeau')).npc_id, 'most campaigns have nobody, and no record of anybody');
  const off = await player();
  process.env.FF_SEEDED_PEOPLE = 'false';
  await build(off, { seed: luckySeed('off') });
  process.env.FF_SEEDED_PEOPLE = 'true';
  check(!(await dbAll("SELECT 1 FROM chapter_people WHERE campaign_id = ? AND origin = 'seeded'", [off.campaignId])).length, 'with the flag off, nobody');

  await dbRun("UPDATE seeded_people SET agenda_tier = 'significant', agenda_key = 'parcel' WHERE key = 'barbeau'");
  first = await player();
  await build(first, { seed: luckySeed('lucky') });
  const [them] = await dbAll("SELECT p.*, l.size, l.name AS town FROM chapter_people p JOIN chapter_places l ON l.id = p.place_id WHERE p.campaign_id = ? AND p.origin = 'seeded'", [first.campaignId]);
  check(them?.name === 'Barbeau of the Bay' && /town/.test(them.size), `he is on the chapter's record, at ${them?.town}`);
  const npc = await dbGet('SELECT * FROM npcs WHERE id = ?', [them.npc_id]);
  check(npc.race === 'Sea Elf' && npc.age === '327' && JSON.parse(npc.ability_scores).dex === 16 && !npc.motivation && !npc.secret && !npc.hidden_agenda && !/feywild/i.test(npc.background_notes || ''), 'his row holds who he is, and neither what he wants nor what he hides');
  const facts = await dbAll('SELECT * FROM campaign_facts WHERE campaign_id = ? AND subject_id = ? AND subject_kind = ?', [first.campaignId, them.npc_id, 'person']);
  check(facts.filter((f) => f.audience === 'public').length === 2 && !/Feywild/.test(facts.filter((f) => f.audience === 'public').map((f) => f.text).join()), 'what anybody can see is public; his life is not');
  check(facts.filter((f) => f.audience === 'flagged' && f.kind === 'fact').length === seededPerson('barbeau').life.length, 'his life is on record, known to him');
  const secret = await dbGet('SELECT * FROM campaign_secrets WHERE campaign_id = ? AND npc_id = ?', [first.campaignId, them.npc_id]);
  check(secret.state === 'locked' && secret.tier === 'significant' && secret.key_kind && secret.evidence_json && facts.some((f) => f.kind === 'secret' && f.audience === 'locked' && f.text === null), 'what the system dealt him is locked, with a key and a trace to find');
  const threads = await openThreads(first.campaignId);
  check(threads.length > 0 && !threads.some((t) => Number(t.npcId) === Number(them.npc_id)), 'and no story thread hangs from it: no chapter needs him');
  const block = await C.chapterPromptBlock(first.campaignId, {});
  check(!/stolen from a temple/.test(block) && !/seeded|One of Each|sourcebook/i.test(block), 'the DM is not told what he hides, nor where he comes from as data');
  const his = await C.chapterPromptBlock(first.campaignId, { voices: [Number(them.npc_id)] });
  check(/Feywild/.test(his) && !/stolen from a temple/.test(his), 'when he speaks, his own life is there to speak from');
});

await group('4. The next chapter, and another campaign', async () => {
  const npcId = Number((await rowOf('barbeau')).npc_id);
  await dbRun("UPDATE campaign_chapters SET status = 'advance_available' WHERE campaign_id = ?", [first.campaignId]);
  const { ask } = stubAsk();
  await C.advanceChapter(first.campaignId, { fill: (job) => fillChapter({ ...job, ask }) });
  const chapters = await dbAll("SELECT c.number, COUNT(p.id) AS n FROM campaign_chapters c LEFT JOIN chapter_people p ON p.chapter_id = c.id AND p.npc_id = ? WHERE c.campaign_id = ? GROUP BY c.id ORDER BY c.number", [npcId, first.campaignId]);
  check(chapters.length === 2 && chapters.every((c) => Number(c.n) === 1), 'he goes on into chapter 2 with the rest, once');
  const second = await player();
  await build(second, { seed: luckySeed('second'), year: -350 });
  const again = await dbGet("SELECT npc_id FROM chapter_people WHERE campaign_id = ? AND origin = 'seeded'", [second.campaignId]);
  check(Number(again?.npc_id) === npcId && (await dbGet('SELECT age FROM npcs WHERE id = ?', [npcId])).age === '337', 'ten years on in another campaign he is the same man, ten years older');
  check(Number((await dbGet("SELECT COUNT(*) AS n FROM npcs WHERE name = 'Barbeau of the Bay'")).n) === 1, 'there is one of him in the world');
  await dbRun("UPDATE npcs SET lifecycle_status = 'deceased' WHERE id = ?", [npcId]);
  check(!(await S.livingIn(run, { year: -340, region: 'Sword Coast' })).length, 'once dead he is met no more, by anybody');
  await dbRun("UPDATE npcs SET lifecycle_status = 'alive' WHERE id = ?", [npcId]);
});

await group('5. Asked along like anybody else', async () => {
  const f = first;
  const npcId = Number((await rowOf('barbeau')).npc_id);
  const ask = (die, id = npcId, who = 'Barbeau of the Bay') => withFaces([[die, 100]], () => settleAsk({ characterId: f.characterId, sessionId: null, npcId: id, name: who, holds: 'a hull half mended', wants: 'a good story by the end' }));
  const no = await ask(10);
  check(no.answer === 'no' && !no.joined, 'he can say no');
  await dbRun("UPDATE recruitment_asks SET state = 'past' WHERE npc_id = ?", [npcId]);
  const yes = await ask(90);
  check(yes.answer === 'yes' && yes.joined, 'or yes, by the same chart');
  const c = await dbGet('SELECT * FROM companions WHERE npc_id = ?', [npcId]);
  check(c.companion_class === 'Rogue' && c.companion_subclass === 'Swashbuckler' && c.companion_level === 3 && c.companion_max_hp === 21, `he comes as written: a level 3 Swashbuckler with 21 hit points (${c.companion_class}, ${c.companion_subclass}, ${c.companion_level}, ${c.companion_max_hp})`);
  check(JSON.parse(c.companion_ability_scores).dex === 16 && JSON.parse(c.skill_proficiencies).includes('Sleight of Hand') && JSON.parse(c.equipment).mainHand.name === 'Rapier', 'his own scores, skills and gear');
  check(!Number(c.subclass_shown), 'and the way he fights is his to show, as with anybody');
  const goal = await ensureGoal(f.characterId, npcId);
  check(/good story/.test(JSON.stringify(goal)), 'what he wants is what the book says he wants');
  check(!(await S.livingIn(run, { year: -340, region: 'Sword Coast' })).length, 'while he travels with one hero no other campaign crosses him');

  const kid = await seat(f, 'kerrec');
  const k = await dbGet('SELECT * FROM npcs WHERE id = ?', [kid]);
  const { isChild } = await svc('companyRecordService');
  check(k.age === '13' && isChild(k), 'Kerrec is thirteen, and the record knows her for a child');
  const came = await ask(90, kid, "Kerrec Cric'ci");
  const kc = await dbGet('SELECT * FROM companions WHERE npc_id = ?', [kid]);
  check(came.joined && kc.companion_class === 'Bard' && kc.companion_subclass === 'College of Whispers' && JSON.parse(kc.spells_known).includes('Dissonant Whispers'), 'she can be asked and can come, by the same rules');
});

await group('6. Ravroth and Aerrax: somebody each, on the book\'s numbers', async () => {
  const f = await player(4);
  await build(f, { seed: luckySeed('pets', 1, false) });
  const sylvaris = await seat(f, 'sylvaris'); const kaelen = await seat(f, 'kaelen');
  const join = async (npcId) => { const { joinCompany } = await svc('recruitmentService'); await joinCompany({ characterId: f.characterId, npcId, sessionId: f.sessionId }); return dbGet('SELECT * FROM companions WHERE npc_id = ?', [npcId]); };
  const s = await join(sylvaris); const k = await join(kaelen);
  check(s.companion_subclass === 'Beast Master' && k.companion_subclass === 'Beast Master', 'both rangers are Beast Masters in the game');
  f.comps.push({ id: s.id, npc: sylvaris, name: 'Sylvaris Thornwhisper' }, { id: k.id, npc: kaelen, name: "Kaelen d'Belindo" });
  const lines = (await companyLines(f.characterId, { sessionId: f.sessionId })).join('\n');
  check(/Ravroth, a panther, is bound to Sylvaris/.test(lines) && /Aerrax, a copper drake, is bound to Kaelen/.test(lines), 'the DM knows each animal as somebody bound to their ranger');
  const x = await fight(f, [{ name: 'Bandit', hp: 200 }]);
  const cat = await f.mark('SUMMON', { Summoner: 'Sylvaris Thornwhisper', Creature: 'land', Kind: 'pet', Name: 'Ravroth' });
  const beast = () => dbGet("SELECT * FROM combat_allies WHERE session_id = ? AND name = 'Ravroth' AND status = 'active'", [f.sessionId]);
  check(cat.success && (await beast()).armor_class === 16 && (await beast()).max_hp === 20 && (await beast()).damage_dice === '1d8+5' && (await beast()).attack_bonus === 5, 'Ravroth at level 3: AC 16, 20 hit points, +5 for 1d8+5');
  await f.mark('SUMMON', { Summoner: "Kaelen d'Belindo", Creature: 'drake, acid', Kind: 'pet', Name: 'Aerrax' });
  const drake = () => dbGet("SELECT * FROM combat_allies WHERE session_id = ? AND name = 'Aerrax' AND status = 'active'", [f.sessionId]);
  const d = await drake();
  check(d.armor_class === 16 && d.max_hp === 20 && d.damage_dice === '1d6+2' && d.attack_bonus === 5, 'Aerrax at level 3: AC 16, 20 hit points, +5 for 1d6+2 (not the image\'s 17 and 28)');
  check(!(await x.turn()).turnOrder.some((c) => ['Ravroth', 'Aerrax'].includes(c.name)), 'each acts in their ranger\'s turn');
  const { applyDamageToAlly } = await svc('entityService');
  check((await applyDamageToAlly(d.id, 12, { damageType: 'acid' })).damageDealt === 0 && (await applyDamageToAlly(d.id, 3, { damageType: 'fire' })).damageDealt === 3, 'he is immune to his own essence and to nothing else');
  const lent = await f.mark('ATTACK', { Attacker: 'Aerrax', Target: 'Bandit', Use: 'infuse' });
  check(lent.success && lent.damage >= 1 && lent.damage <= 6 && lent.damageType === 'acid', 'he lends his essence to somebody else\'s blow');
  check((await f.mark('ATTACK', { Attacker: 'Aerrax', Target: 'Bandit', Use: 'infuse' })).success === false, 'once a round');
  await x.next(); await x.next();
  const bite = await withDice(0.9, () => f.mark('ATTACK', { Attacker: 'Aerrax', Target: 'Bandit' }));
  check(bite.success && bite.hit && !bite.essence, `on Kaelen's turn he bites, plainly at level 3 (${bite.reason || 'hit'})`);

  const { drakeCompanionNumbers } = await svc('subclassService');
  const seven = drakeCompanionNumbers(7, 3); const fifteen = drakeCompanionNumbers(15, 5);
  check(seven.ac === 17 && seven.hp === 40 && seven.flies && seven.essenceDice === '1d6' && seven.size === 'Medium' && fifteen.hp === 80 && fifteen.essenceDice === '2d6' && fifteen.size === 'Large', 'and he grows: wings and a burning bite at 7, Large at 15');
  await dbRun('UPDATE companions SET companion_level = 7 WHERE id = ?', [k.id]);
  await dbRun("UPDATE combat_allies SET status = 'dismissed' WHERE id = ?", [d.id]);
  await f.mark('SUMMON', { Summoner: "Kaelen d'Belindo", Creature: 'cold drake', Kind: 'pet' });
  const grown = safeParse((await drake()).flags_json, {});
  check((await drake()).max_hp === 40 && grown.essence === 'cold' && grown.essenceDice === '1d6' && grown.fly, 'called again at level 7 he has the level\'s numbers and the essence asked for');
  const { resolveAllyAttack } = await svc('allyCombatService'); const { getFriendlyActor } = await svc('entityService');
  for (let i = 0; i < 6; i++) await x.next();
  let bitten = null;
  for (let i = 0; i < 8 && !bitten?.success; i++) { bitten = await withDice(0.9, async () => resolveAllyAttack(f.sessionId, x.seq, await getFriendlyActor((await drake()).id), await x.foes[0].row(), f.characterId)); if (!bitten.success) await x.next(); }
  check(bitten.hit && bitten.essence?.type === 'cold' && bitten.essence.damage >= 1, 'and his bite carries it');
});

await group('7. A purge of play is not a purge of the world', async () => {
  const source = readFileSync(new URL('../server/scripts/purge-gameplay-state.js', import.meta.url), 'utf8');
  check(/PRESERVE = new Set\(\[[^\]]*'seeded_people'/.test(source), 'the purge keeps the people');
  const met = Number((await rowOf('barbeau')).npc_id);
  await dbRun('DELETE FROM companions WHERE npc_id = ?', [met]);
  await dbRun('UPDATE npcs SET name = ? WHERE id = ?', ['Somebody Else', met]); // the row of play is gone, or is another's now
  check((await S.livingIn(run, { year: -340, region: 'Sword Coast' }))[0]?.row.own_npc === null && await S.whoIs(met) === null, 'with play emptied he is unmet again, and nobody else is taken for him');
  check(Number((await dbGet('SELECT COUNT(*) AS n FROM seeded_people')).n) === 24, 'all twenty-four are still there');
});

restoreLlm();
finish();

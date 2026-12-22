/**
 * One order per topic, facts from their record (docs/pm/prompt-cleanup/BRIEF.md): the DM's
 * instructions hold one order on each of the topics that used to hold two, their examples
 * obey them, and what changes in play is told live and once.
 *
 * Run: npm test prompt-cleanup
 */
const url = (process.env.TURSO_DATABASE_URL || '').replaceAll('\\', '/');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/'))) throw new Error('Refused: run this with `npm test prompt-cleanup`, never against a real database.');

const { initDatabase, dbGet, dbRun } = await import('../server/database.js');
const { purgeFixtures, purgeLeftovers } = await import('./helpers/purgeFixtures.js');
const { recallFixtures } = await import('./helpers/recallFixtures.js');

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); }
}
const group = (t) => console.log(`\n=== ${t} ===`);
const count = (text, part) => text.split(part).length - 1;

await initDatabase();
const B = await import('../server/services/dmPromptBuilder.js');
const S = await import('../server/services/liveStateService.js');
const { shapePrompt } = await import('../server/services/promptShapeService.js');
const { validateDmMarkers } = await import('../server/services/markerSchemas.js');
const { verifyHardStops } = await import('../server/services/ruleVerifiers.js');
const { hasShelter } = await import('../server/services/weatherService.js');
const { getRelevantContext } = await import('../server/services/storyChronicleService.js');

await purgeLeftovers('TEST_PC');
const made = [];
const F = recallFixtures(made);

const hero = { name: 'TEST_PC Hero', first_name: 'TEST_PC', gender: 'male', race: 'Human', class: 'Fighter', level: 1, current_hp: 8, max_hp: 12, current_location: 'The Old Mill', current_quest: 'Find the miller', ability_scores: '{"str":16,"dex":12,"con":14,"int":10,"wis":12,"cha":13}', inventory: '[]', skills: '[]' };
const companion = { name: 'Nurkara', race: 'dwarf', gender: 'female', progression_type: 'class_based', companion_class: 'cleric', companion_level: 1, companion_current_hp: 5, companion_max_hp: 9, companion_ability_scores: '{"str":10,"dex":10,"con":10,"int":10,"wis":16,"cha":10}', skill_proficiencies: '["Insight"]', active_conditions: '["poisoned"]' };
const BLOCK = '=== CURRENT CHAPTER (engine record) ===\nThe party is at The Old Mill.\n=== END CURRENT CHAPTER ===';
const context = (o = {}) => ({ companions: [companion], startingLocation: { name: 'The Old Mill', description: 'A mill.', region: 'The Sword Coast' }, era: { years: '-360 DR', loreContext: 'Old days.' }, worldState: { npcRelationships: [{ npc_name: 'Bram', disposition: 10, trust_level: 5 }] }, weatherContext: 'W', survivalContext: 'S', ...o });
const saved = process.env.MAIN_VOICE;
process.env.MAIN_VOICE = 'kimi';
const chapter = B.createDMSystemPrompt(hero, context({ chapterBlock: BLOCK }));
const plain = B.createDMSystemPrompt(hero, context());
if (saved === undefined) delete process.env.MAIN_VOICE; else process.env.MAIN_VOICE = saved;

try {
  group('1. One order per topic');
  for (const [prompt, kind] of [[chapter, 'chapter campaign'], [plain, 'other campaign']]) {
    check(!/don't need to STOP|middle of a paragraph|you may continue narrating/i.test(prompt) && prompt.includes('A roll request ends your response.'), `${kind}: a roll request ends the reply, and nothing says otherwise`);
    check(!/system rolls these/i.test(prompt) && prompt.includes('The PLAYER rolls each one: the engine asks them for the d20'), `${kind}: the player rolls death saves, the engine asks`);
    check(!/on EVERY hit|every spell of healing/i.test(prompt) && prompt.includes('any spell a party member casts, healing included'), `${kind}: HP_CHANGE is for what no other marker carries`);
    check(!prompt.includes('PLAYER controls companion combat actions'), `${kind}: the DM runs companions in a fight`);
    check(!prompt.includes("You decide the companion's result"), `${kind}: the engine rolls a companion's check`);
    check(count(prompt, 'never the player\'s verb') === 1 && !/OBSERVATION = ALWAYS/i.test(prompt), `${kind}: one rule for when a check is called, by stakes and not by verb`);
  }
  check(B.detectObservationVerbs === undefined && B.OBSERVATION_AS_CHECK_BLOCK === undefined, 'the verb trigger is gone');
  check(!/Introduce complex subplots/.test(chapter) && /Introduce complex subplots/.test(plain), 'new plots are invited only where no record says what the quests are');
  check(/never a secret \(the engine reveals those\)/.test(chapter) && /High = secrets and favors/.test(plain), 'trust opens no secret the engine holds');
  check(!/don't need to STOP/.test(B.applyLeanTransforms(chapter)), 'the lean prompt holds the same order');

  group('2. Examples obey the rules');
  {
    const banned = plain.match(/Avoid overused: ([^.]+)\./)[1].split(', ');
    for (const prompt of [chapter, plain]) {
      const rest = prompt.replace(/Avoid overused:[^\n]+/, '');
      check(banned.length === 18 && !banned.some((n) => new RegExp(`\\b${n}\\b`).test(rest)), `no name on the overused list is used anywhere else (${banned.filter((n) => new RegExp(`\\b${n}\\b`).test(rest))})`);
      check(!/Waterdeep|Phandalin|Sunless Citadel|Neverwinter|Thorn's Hold/.test(rest), 'no example names a real place that may not exist yet');
    }
    const right = plain.slice(plain.indexOf('EXAMPLE — RIGHT (the player'), plain.indexOf('EXAMPLE — WRONG (goes on'));
    check(/\[ROLL_REQUEST:[^\]]+\]\s*$/.test(right.trim()) && validateDmMarkers(right).failures.length === 0 && verifyHardStops(right).ok, 'the RIGHT roll example is valid, and the request is its last word');
    check(chapter.includes('campaign year is -360 DR') && chapter.includes('AFTER -360 DR (the Time of Troubles'), 'a year before the calendar keeps its minus');
    const late = B.createDMSystemPrompt(hero, context({ era: { years: '1492 DR', loreContext: 'x' } }));
    check(late.includes('AFTER 1492 DR\n') && !late.includes('1358'), 'the Time of Troubles is not called the future once it has happened');
  }

  group('3. Facts from their record, once');
  check(!/HP: \d/.test(chapter) && !/HP: \d/.test(plain), 'the prompt written at the start holds no hit points');
  check(count(chapter, 'The Old Mill') === 1 && !chapter.includes('Current Quest'), 'a chapter campaign states the place once, in the record');
  check(plain.includes('Current Location: The Old Mill') && plain.includes('STARTING LOCATION RULE'), 'a campaign with no record keeps its own');
  check(!B.createDMSystemPrompt(hero, context({ previousSessionSummaries: [{ title: 'One', summary: 'x' }] })).includes('STARTING LOCATION RULE'), 'the rule for a first session is not sent to a later one');
  check(chapter.match(/^.*Insight \+\d.*$/gm).length === 1 && !chapter.includes("Active conditions:"), 'a companion\'s skills once, their conditions not frozen');

  const f = await F.fresh('TEST_PC');
  await dbRun("UPDATE characters SET current_hp = 7, max_hp = 12, current_location = 'The open moor', inventory = '[]' WHERE id = ?", [f.characterId]);
  let row = await dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
  const { getWeather } = await import('../server/services/weatherService.js');
  const weather = await getWeather(f.campaignId);
  const prompt = `HEAD\n${await S.weatherBlock(row, weather)}\nTAIL`;
  check(count(prompt, 'Shelter:') === 1, 'shelter is said once');
  await dbRun("UPDATE characters SET current_location = 'The Prancing Goat Inn', shelter_type = 'tent' WHERE id = ?", [f.characterId]);
  row = await dbGet('SELECT * FROM characters WHERE id = ?', [f.characterId]);
  const moved = await S.refreshWeather(prompt, f.characterId);
  check(moved !== prompt && count(moved, 'Shelter:') === 1 && moved.startsWith('HEAD\n') && moved.endsWith('\nTAIL'), 'the party moves indoors: the block is replaced in place');
  check(hasShelter(row.current_location, row.inventory) === 'building' && !/tent/i.test(moved), 'and it is the shelter cold and rest go by, not the last SHELTER_FOUND');
  check(await S.refreshWeather('no block', f.characterId) === 'no block', 'a prompt from before the change is left alone');

  const one = await S.refreshVitals('HEAD', f.characterId);
  check(one.includes('Hit points: 7/12') && count(one, 'CURRENT VITALS') === 1, 'hit points come live');
  await dbRun('UPDATE characters SET current_hp = 0, is_unconscious = 1, death_save_successes = 1, death_save_failures = 2 WHERE id = ?', [f.characterId]);
  const two = await S.refreshVitals(`${one}\n\n══════════════════════════════════════════════════════════════\nLIGHT HERE\nx`, f.characterId);
  check(two.includes('Hit points: 0/12') && !two.includes('7/12') && count(two, 'CURRENT VITALS') === 1 && two.includes('LIGHT HERE\nx'), 'a blow later the block is replaced, the blocks after it kept');
  check(two.includes('1 success(es), 2 failure(s). The player rolls each one'), 'a dying player rolls their own saves');
  check(two.replace(S.TURN_SUFFIX_RE, '') === 'HEAD', 'and the next turn cuts it all away');

  for (const importance of ['critical', 'major']) await dbRun("INSERT INTO canon_facts (campaign_id, character_id, category, subject, fact, importance) VALUES (?, ?, 'location', 'Mill', 'The mill burned.', ?)", [f.campaignId, f.characterId, importance]);
  const { context: told } = await getRelevantContext(f.characterId, f.campaignId, { location: 'Mill' });
  check(count(told, 'The mill burned.') === 1, 'a remembered fact is told once, in the first list that has it');

  group('4. The rules are still cut where a moment has no use for them');
  const peace = shapePrompt(chapter, { fightRules: false, peaceRules: true, classes: [] });
  check(peace.length < chapter.length - 5000 && !peace.includes('Per-turn flow — the ENGINE'), 'fight rules leave a peaceful prompt whole');
} finally {
  await purgeFixtures(made).catch((e) => console.log('purge', e.message));
}
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

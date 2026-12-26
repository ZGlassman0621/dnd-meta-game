/**
 * What a deed is worth and what a session pays (experience-systems-review, 2026-12-24).
 * Pure rules first, then the payment itself on the throwaway database.
 */
import { initDatabase, dbAll, dbGet, dbRun } from '../server/database.js';
import { DIFFICULTIES, ENCOUNTER_XP_THRESHOLDS, benchmark, encounterMultiplier, fightDifficulty } from '../server/config/experienceBenchmarks.js';
import { CLEAN_STEP, LEVEL_CAP, cleanTotal, earnedLevel, levelOwed, payExperience, payFor, questToRaise, takenLevel } from '../server/services/xpService.js';
import { logQuest } from '../server/services/experienceLogService.js';
import { getXPForLevel } from '../server/config/levelProgression.js';

let passed = 0; let failed = 0;
const check = (cond, msg) => { if (cond) { passed++; console.log(`  ✓ ${msg}`); } else { failed++; console.log(`  ✗ ${msg}`); } };
const group = (t) => console.log(`\n=== ${t} ===\n`);

group('The benchmark table: 2014 DMG p. 82, every value');
{
  // Written out again from the free Basic Rules, not read from the code.
  const BOOK = `1 25 50 75 100|2 50 100 150 200|3 75 150 225 400|4 125 250 375 500|5 250 500 750 1100|6 300 600 900 1400|7 350 750 1100 1700|8 450 900 1400 2100|9 550 1100 1600 2400|10 600 1200 1900 2800|11 800 1600 2400 3600|12 1000 2000 3000 4500|13 1100 2200 3400 5100|14 1250 2500 3800 5700|15 1400 2800 4300 6400|16 1600 3200 4800 7200|17 2000 3900 5900 8800|18 2100 4200 6300 9500|19 2400 4900 7300 10900|20 2800 5700 8500 12700`
    .split('|').map((r) => r.split(' ').map(Number));
  const wrong = BOOK.flatMap(([l, ...v]) => v.map((x, i) => (benchmark(l, DIFFICULTIES[i]) === x ? null : `${l} ${DIFFICULTIES[i]}`))).filter(Boolean);
  check(BOOK.length === 20 && wrong.length === 0, `all eighty values are the book's (${wrong.join(', ') || 'none wrong'})`);
  check(Object.keys(ENCOUNTER_XP_THRESHOLDS).length === 20, 'and there are twenty levels, no more');
  check([1, 2, 3, 6, 7, 10, 11, 14, 15].map((n) => encounterMultiplier(n, 4)).join() === '1,1.5,2,2,2.5,2.5,3,3,4', 'numbers count as the book counts them');
  check(encounterMultiplier(1, 2) === 1.5 && encounterMultiplier(1, 6) === 0.5, 'fewer than three stand one step worse, six or more one step better');
}

group('How hard a fight was');
{
  check(fightDifficulty([25], [1, 1, 1]) === null, 'one bandit against three is below Easy: no value');
  check(fightDifficulty([200], [1]) === 'Deadly', 'a creature worth 200 against one level 1 hero is Deadly');
  check(fightDifficulty([50, 50, 50, 50], [3, 3, 3]) === 'Easy' || fightDifficulty([50, 50, 50, 50], [3, 3, 3]) === 'Medium', `four worth 50 against three at level 3 is a real fight (${fightDifficulty([50, 50, 50, 50], [3, 3, 3])})`);
}

group('Clean totals, the cap and what is owed');
{
  check(CLEAN_STEP === 50 && cleanTotal(0) === 0 && cleanTotal(25) === 50 && cleanTotal(75) === 100 && cleanTotal(250) === 250 && cleanTotal(220) === 220 && cleanTotal(225) === 250 && cleanTotal(249) === 250 && cleanTotal(274) === 274 && cleanTotal(275) === 300, 'a total goes up to the next 50 only when that is nearest, never below what was earned');
  check(LEVEL_CAP === 20 && earnedLevel(355000) === 20 && earnedLevel(9999999) === 20, 'no level past 20 is ever earned');
  check(levelOwed(1, 299) === null && levelOwed(1, 300) === 2 && levelOwed(1, 900) === 3 && levelOwed(20, 9999999) === null, 'a level is owed exactly when the experience for it is there');
  check(takenLevel({ class_levels: '[{"class":"Fighter","level":2},{"class":"Rogue","level":1}]', level: 9 }) === 3 && takenLevel({ class_levels: null, level: 4 }) === 4, 'the level taken is what the classes add up to, else the sheet');
  const s = (full, rate) => ({ full, rate });
  check(payFor([s(225, 1)]) === 250 && payFor([s(225, 0.5)]) === 125 && payFor([s(225, 0.2)]) === 50, 'full, half and a fifth are taken of the same clean total');
  check(payFor([s(100, 1), s(100, 0.5)]) === 150, 'there for one deed and away for another: the two shares together');
}

group('A quest finished on a high, just short of a level');
{
  const quest = { kind: 'quest', difficulty: 'Hard', level: 1, value: 75 }; const fight = { kind: 'fight', difficulty: 'Deadly', level: 1, value: 125 };
  check(questToRaise([fight, quest], { taken: 1, xp: 60 }) === quest, '200 leaves them 40 short of level 2, and 225 rounds to 250: the quest counts as Deadly');
  check(questToRaise([fight, quest], { taken: 1, xp: 0 }) === null, 'far short: nothing is raised');
  check(questToRaise([fight, quest], { taken: 1, xp: 100 }) === null, 'already there: nothing is raised');
  check(questToRaise([fight], { taken: 1, xp: 160 }) === null, 'a session with no quest finished is never raised');
  check(questToRaise([fight, quest], { taken: 20, xp: 0 }) === null, 'nor is anybody at the cap');
}

await initDatabase();
const url = String(process.env.TURSO_DATABASE_URL || '');
if (!(url.startsWith('file:') && url.includes('/.test-tmp/')) && !url.includes('\\.test-tmp\\')) throw new Error('Refused: run this with `npm test xp-service`.');
const hero = async (name, level, experience) => Number((await dbRun("INSERT INTO characters (name, class, race, level, current_hp, max_hp, current_location, experience, experience_to_next_level) VALUES (?, 'Fighter', 'Human', ?, 20, 20, 'Keep', ?, 0)", [name, level, experience])).lastInsertRowid);
const played = async (id) => Number((await dbRun("INSERT INTO dm_sessions (character_id, title, status, messages) VALUES (?, 'S', 'active', '[]')", [id])).lastInsertRowid);

group('The payment');
{
  const id = await hero('TEST_XPS Bump', 1, 60); const s = await played(id);
  await logQuest({ characterId: id, source: 'a', title: 'The mill', won: true });
  await dbRun("INSERT INTO session_accomplishments (character_id, session_id, source_key, kind, title, why, difficulty, level, value, companions_json, detail_json, state) VALUES (?, ?, 'f1', 'fight', 'Beat the ogre', 'It could have killed you.', 'Deadly', 1, 100, '[]', '{}', 'earned'), (?, ?, 'f2', 'fight', 'Beat the wolves', 'Hard.', 'Easy', 1, 25, '[]', '{}', 'earned')", [id, s, id, s]);
  const a = await payExperience(id, s);
  check(a.earned === 225 && a.total === 250 && a.levelOwed === 2, `the finished quest is lifted to reach level 2 (${a.earned} → ${a.total})`);
  check(a.entries.find((e) => e.kind === 'quest').difficulty === 'Deadly' && a.entries.find((e) => e.kind === 'quest').raised, 'and the account says so');
  check((await dbGet("SELECT raised_from FROM session_accomplishments WHERE character_id = ? AND kind = 'quest'", [id])).raised_from === 'Hard', 'and the log keeps what it was before');
  const row = await dbGet('SELECT level, experience FROM characters WHERE id = ?', [id]);
  check(row.level === 1 && row.experience === 310, 'the experience is on the sheet and the level is not raised');
  const again = await payExperience(id, s);
  check(again.again && (await dbGet('SELECT experience FROM characters WHERE id = ?', [id])).experience === 310, 'paying the same session again pays nothing');
  check((await dbAll("SELECT state FROM session_accomplishments WHERE character_id = ? AND state <> 'paid'", [id])).length === 0, 'every row is marked paid');
}
{
  const id = await hero('TEST_XPS Top', 20, 355000); const s = await played(id);
  await logQuest({ characterId: id, source: 'a', title: 'The last dragon', won: true });
  const a = await payExperience(id, s);
  const row = await dbGet('SELECT level, experience FROM characters WHERE id = ?', [id]);
  check(a.atCap && a.levelOwed === null && row.level === 20 && row.experience === 355000 + 8500, `at level 20 the experience is kept and no level 21 is owed (${row.experience})`);
}
{
  const id = await hero('TEST_XPS Made', 5, 0); const s = await played(id);
  await logQuest({ characterId: id, source: 'a', title: 'The road', won: true });
  const a = await payExperience(id, s);
  check(a.experience === getXPForLevel(5) + 750 && a.levelOwed === null, 'a hero made at level 5 with no experience starts from what level 5 took');
}
{
  const id = await hero('TEST_XPS Lost', 2, 300); const s = await played(id);
  await logQuest({ characterId: id, source: 'a', title: 'Save the mill', won: false });
  const a = await payExperience(id, s);
  check(a.total === 0 && a.missed.length === 1 && /not brought to its end/.test(a.missed[0].why), 'a quest lost pays no bonus and is told as missed');
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed ? 1 : 0);

// tests/achievement-words.test.js — reworded achievement titles and
// descriptions reach a database that was seeded before the rewording
// (docs/pm/creator-lock-tooltips-merged/BRIEF.md item 4, Appendix 8).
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

const origCwd = process.cwd();
const fromRepo = (rel) => pathToFileURL(path.join(origCwd, rel)).href;
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'achievement-words-test-')));
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;

const db = await import(fromRepo('server/database.js'));
await db.initDatabase();
const { seedAchievements } = await import(fromRepo('server/services/achievementService.js'));
const { ACHIEVEMENTS } = await import(fromRepo('server/config/achievements.js'));

await seedAchievements();
const read = () => db.dbGet("SELECT * FROM achievements WHERE key = 'first_session'");
const seeded = await read();
await db.dbRun("UPDATE achievements SET title = 'First Session', description = 'Old words', rewards = ? WHERE id = ?",
  [JSON.stringify({ xp: 1 }), seeded.id]);
await seedAchievements();
const after = await read();
check(after.id === seeded.id, 'the same row is kept, so earned achievements stay linked');
check(after.title === 'First Adventure' && after.description === 'See your first adventure to its close.',
  `an old row takes the new words (got ${after.title}: ${after.description})`);
check(after.rewards === JSON.stringify({ xp: 1 }), 'nothing but the words is touched');
const count = await db.dbGet('SELECT COUNT(*) AS n FROM achievements');
check(Number(count.n) === ACHIEVEMENTS.length, `no row is duplicated (got ${count.n} of ${ACHIEVEMENTS.length})`);
check(ACHIEVEMENTS.every((a) => !/\bsession|encounter\b/i.test(`${a.title} ${a.description}`)),
  'no achievement speaks of sessions or encounters');

console.log(`=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

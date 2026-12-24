// The suites run on a database made for them and nothing else (loot-systems-review: prove it before anything runs).
import path from 'node:path';
import { dbAll, initDatabase } from '../server/database.js';
const url = String(process.env.TURSO_DATABASE_URL || '');
let passed = 0; let failed = 0;
const check = (c, m) => { if (c) passed++; else failed++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
check(/^file:.*[\\/]\.test-tmp[\\/]test\.db$/.test(url), `the runner points the engine at ${url || 'nothing'}`);
check(!process.env.MOONSHOT_API_KEY, 'no key for the paid voice');
await initDatabase();
const file = (await dbAll('PRAGMA database_list')).find((r) => r.name === 'main').file;
check(path.basename(file) === 'test.db' && path.basename(path.dirname(file)) === '.test-tmp', `the file SQLite itself has open is ${file}`);
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

// Every fixed SQL statement in the server, planned against the migrated schema (arcana-items-creatures,
// 2026-12-27). A column that does not exist fails only when the line runs, and most such lines sit
// inside a catch: six had been failing in silence. Statements built with ${...} are not covered.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, companion, finish, group, hero, svc } from './helpers/reviewFight.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { default: db } = await import('../server/database.js');
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  if (e.isDirectory()) return ['migrations', 'node_modules'].includes(e.name) ? [] : walk(join(d, e.name));
  return e.name.endsWith('.js') ? [join(d, e.name)] : [];
});

await group('No statement names a column or a table that is not there', async () => {
  let n = 0;
  const bad = [];
  for (const f of walk(join(ROOT, 'server'))) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(['"`])(\s*(?:SELECT|UPDATE|INSERT|DELETE)\b(?:\\.|(?!\1)[\s\S])*?)\1/g)) {
      const sql = m[2].replace(/\\(['"`])/g, '$1').replace(/\\n/g, ' ');
      if (sql.includes('${') || !/\b(FROM|INTO|SET)\b/.test(sql)) continue;
      n += 1;
      try { await db.execute({ sql: `EXPLAIN ${sql}`, args: Array((sql.match(/\?/g) || []).length).fill(null) }); } catch (e) {
        if (/no such (?:column|table)/i.test(e.message)) bad.push(`${relative(ROOT, f)}:${src.slice(0, m.index).split('\n').length} ${e.message}`);
      }
    }
  }
  check(n > 2500, `${n} statements read`);
  check(!bad.length, `none fails: ${bad.join('; ') || 'none'}`);
});

await group('What two of them had been keeping quiet', async () => {
  const f = await hero({});
  const mira = await companion(f, 'Mira', { level: 5, scores: { str: 16 } });
  const { computeEscapeDc } = await svc('conditionService');
  check(await computeEscapeDc({ kind: 'companion', id: mira.id }) === 14, 'a companion\'s hold has an escape DC: 8, Strength and proficiency');
  await mira.set('spells_known', JSON.stringify(['Wither and Bloom']));
  const { castingNotes } = await svc('activeSpellService');
  check(/wither and bloom/i.test(await castingNotes(f.characterId)), 'the DM is told how a companion\'s spell is cast');
});
finish();

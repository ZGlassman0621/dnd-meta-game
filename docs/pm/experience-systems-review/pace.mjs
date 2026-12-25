// Sessions to each level at the wired benchmark values: node docs/pm/experience-systems-review/pace.mjs
// Three sorts of session, the same at every level. A quest is finished every second session.
// Uses the game's own payment rules (clean total, the quest lifted when that reaches a level).
import { benchmark } from '../../../server/config/experienceBenchmarks.js';
import { cleanTotal, questToRaise } from '../../../server/services/xpService.js';
import { getXPForLevel } from '../../../server/config/levelProgression.js';

const MIXES = {
  'three Medium deeds (EQ8)': { every: ['Medium', 'Medium', 'Medium'], quest: false },
  'light: Medium fight, Medium talk, Easy find': { every: ['Medium', 'Medium', 'Easy'], quest: true },
  'full: Deadly or Hard fight, 2 Medium, Easy find': { every: ['Hard', 'Medium', 'Medium', 'Easy'], first: ['Deadly', 'Medium', 'Medium'], quest: true },
};
for (const [name, mix] of Object.entries(MIXES)) {
  let xp = 0; let level = 1; let sessions = 0; let since = 0; const took = [];
  while (level < 11) {
    sessions++; since++;
    const rows = (sessions === 1 && mix.first ? mix.first : mix.every).map((d) => ({ kind: 'fight', difficulty: d, level, value: benchmark(level, d) }));
    if (mix.quest && sessions % 2 === 1) rows.push({ kind: 'quest', difficulty: 'Hard', level, value: benchmark(level, 'Hard') });
    const lift = questToRaise(rows, { taken: level, xp });
    if (lift) lift.value = benchmark(level, 'Deadly');
    xp += cleanTotal(rows.reduce((n, r) => n + r.value, 0));
    if (xp >= getXPForLevel(level + 1)) { took.push(`${level}→${level + 1}: ${since}`); level++; since = 0; }
  }
  console.log(`${name}\n  ${took.join('  ')}  (${sessions} sessions to level 11)`);
}

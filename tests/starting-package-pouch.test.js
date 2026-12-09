// tests/starting-package-pouch.test.js — component-pouch-starting-equipment.
// Every starting package of a class that casts material spells, under EVERY
// pick combination, carries something the possession check in
// spellComponentService.isFocusOrPouch recognises (a Component Pouch, a
// focus, or the class's own substitute). Real data, real resolver, real check.
//
// Not covered on purpose (Zach, 2026-12-07): Barbarian/Fighter/Rogue do not
// cast; Spellshot, Warden and Blood Hunter are not in the game right now.
// Runner contract: prints "=== Results: N passed, M failed ===".
import { STARTING_PACKAGES } from '../server/data/startingPackages.js';
import { resolvePackage, categoryMembers } from '../server/services/packageResolutionService.js';
import { isFocusOrPouch } from '../server/services/spellComponentService.js';

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) passed++;
  else { failed++; console.error('  ✗', message); }
}

// Every pick combination of an option's choice tree.
function* combos(entries, picks = {}) {
  if (!entries.length) { yield picks; return; }
  const [e, ...rest] = entries;
  if (!e.key) { yield* combos(rest, picks); return; }
  if (typeof e.from === 'string') {
    const names = categoryMembers(e.from).map((x) => x.name || x);
    if (e.count === 1) for (const n of names) yield* combos(rest, { ...picks, [e.key]: [n] });
    else yield* combos(rest, { ...picks, [e.key]: names.slice(0, e.count) });
    return;
  }
  for (let i = 0; i < e.from.length; i++) {
    const alt = e.from[i];
    const sub = Array.isArray(alt) ? alt : (alt.items || []);
    yield* combos([...sub.filter((s) => s.key), ...rest], { ...picks, [e.key]: { alternative: i } });
  }
}

// Classes in the game that cast material spells at level 1 or by class.
const CASTERS = ['artificer', 'bard', 'blackguard', 'cleric', 'druid', 'magus', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];

for (const cls of CASTERS) {
  const pkg = STARTING_PACKAGES[cls];
  check(!!pkg, `${cls} has a starting package`);
  for (const opt of pkg?.options || []) {
    let n = 0;
    for (const picks of combos(opt.items)) {
      const r = resolvePackage(cls, opt.id, picks);
      if (!r.ok) { check(false, `${cls} ${opt.id} resolves: ${JSON.stringify(r.errors)}`); continue; }
      n++;
      if (!r.items.some((i) => isFocusOrPouch(i, cls))) {
        check(false, `${cls} ${opt.id} has no pouch/focus with picks ${JSON.stringify(picks)}: ${r.items.map((i) => i.name).join(', ')}`);
      }
    }
    check(n > 0, `${cls} ${opt.id} enumerated at least one combination`);
    passed++;
  }
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed ? 1 : 0);

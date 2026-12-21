// creator-review-fixes (2026-12-20): the review-screen and tooltip fixes from the first play test.
// Static source checks plus the pure spell lookup; the server side of item 4 (armor and shield
// written to the equipment slots at creation) is covered by creator-next-stage5-validation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0, failed = 0;
function check(c, m) { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}`); } }

console.log('Item 2 — tooltip text is readable in both themes');
const tip = read('client/src/components/creator-next/Tooltip.jsx');
const css = read('client/src/styles/creator-redesign.css');
check(!/color: '#f5f5f5'/.test(tip) && tip.includes("var(--tip-ink"), 'Tip text colour comes from --tip-ink, not a fixed light grey');
const blocks = css.split(/\n(?=[^\n{]*\{)/);
const dark = css.match(/--tip-bg: #2c383e;\s*--tip-ink: (#[0-9a-f]{6})/i);
const light = css.match(/--tip-bg: #fffdf8;\s*--tip-ink: (#[0-9a-f]{6})/i);
check(!!dark && !!light && dark[1] !== light[1], 'dark and light themes each define --tip-ink, and they differ');
const lum = (h) => { const n = parseInt(h.slice(1), 16); const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
check(ratio(dark[1], '#2c383e') >= 4.5, `dark tooltip contrast ${ratio(dark[1], '#2c383e').toFixed(1)}:1 (>= 4.5)`);
check(ratio(light[1], '#fffdf8') >= 4.5, `light tooltip contrast ${ratio(light[1], '#fffdf8').toFixed(1)}:1 (>= 4.5)`);
const stage4 = read('client/src/components/creator-next/Stage4AbilitiesSkillsSpells.jsx');
check((stage4.match(/A skill you already know does not count/g) || []).length === 1 && (stage4.match(/Should the same proficiency come to you twice/g) || []).length === 1,
  'the skill count carries one tooltip holding both rules');

console.log('Item 6 — spell lookup for the review screen');
const blurb = await import(pathToFileURL(path.join(root, 'client/src/components/creator-next/spellBlurb.js')).href);
const spells = JSON.parse(read('client/src/data/spells.json'));
const generated = JSON.parse(read('client/src/data/spellCatalog.generated.json'));
const mm = blurb.reviewSpellRow(spells, generated.spells, 'magic_missile');
check(mm.name === 'Magic Missile' && /1d4/.test(mm.description), 'a stored key finds its spell and its dice text');
const lev = blurb.reviewSpellRow(spells, generated.spells, 'Levitate');
check(lev.name === 'Levitate' && !!lev.description, 'a spell the pickers do not list is found in the bundled catalog');
const none = blurb.reviewSpellRow(spells, generated.spells, 'Not A Real Spell');
check(none.description === undefined, 'a spell in neither catalog gets no description (nothing invented)');

console.log(`creator-review-fixes: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

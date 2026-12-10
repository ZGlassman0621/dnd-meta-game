// tests/tooltip-rewrite.test.js — the creator tooltip rule
// (docs/pm/tooltip-rewrite/BRIEF.md). A static sweep over every tooltip in
// creator-next: no text repeated from the page around it, no provenance,
// ruleset label or computing language, and a pinned inventory so a new
// tooltip has to be added here on purpose. Not a screen check.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);
const DIR = path.join(REPO, 'client/src/components/creator-next');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');

let passed = 0, failed = 0;
function group(n) { console.log('== ' + n + ' =='); }
function ok(c, m) { try { assert(c, m); passed++; console.log('  ✓ ' + m); } catch (e) { failed++; console.error('FAIL:', m); } }

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.jsx') && f !== 'Tooltip.jsx');
// accept="image/*" is not a comment opener.
const stripComments = (s) => s.split('image/*').join('image').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const norm = (s) => s.replace(/&apos;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/\s+/g, ' ').toLowerCase();

// Every tooltip: <Tip text=…>, Section tip="…", and native title= on an element.
function tooltipsIn(src) {
  const out = [];
  for (const m of src.matchAll(/<Tip text=([\s\S]*?) (?:label="[^"]*" )?\/>/g)) out.push({ kind: 'tip', raw: m[1], at: m.index, end: m.index + m[0].length });
  for (const m of src.matchAll(/\n\s+tip=("[^"]*"|\{[^\n]*\})/g)) out.push({ kind: 'section', raw: m[1], at: m.index, end: m.index + m[0].length });
  for (const m of src.matchAll(/(?<=[\s])title=(\{[^\n]*?\}|"[^"]*")(?=[\s>])/g)) {
    if (/<Section\s+$/.test(src.slice(Math.max(0, m.index - 30), m.index))) continue; // a heading, not a tooltip
    out.push({ kind: 'title', raw: m[1], at: m.index, end: m.index + m[0].length });
  }
  return out;
}
// Literal sentences inside a tooltip value.
const sentencesOf = (raw) => [...raw.matchAll(/"([^"]{12,})"|'((?:[^'\\]|\\.){12,})'|`([^`]{12,})`/g)]
  .map((m) => (m[1] || m[2] || m[3]).replace(/\\'/g, "'").replace(/\$\{[^}]*\}/g, ' '))
  .flatMap((s) => s.split(/(?<=[.!?])\s+/)).map((s) => s.trim()).filter((s) => s.length >= 12);

const BANNED = /\b(server|computer|computing|client|AI|submit(?:ted|s)?|submission|database|migration|json|registry|prompt|draft|dedup\w*|handoff|MVP|homebrew|sourcebook|20[12]4|PHB|SRD|Xanathar|book prints|its book|the book leaves|book offers|consolidation|edit mode|in edit)\b/i;

// creator-polish (2026-12-01, Zach's tooltip principle): a heading's own description
// sits in a line under it, so 11 + 5 + 2 + 2 tooltips that only described their
// heading moved out of Stage 1 / 2 / 3 / 4. Tooltips that state a rule stay.
// ---------------------------------------------------------------------------
group('Inventory — every tooltip is accounted for');
{
  const expected = {
    // creator-polish-round-2: the species and variant trait lists share one
    // line renderer, so their two glossary tips are now one.
    'Stage1OriginIdentity.jsx': { tip: 3, glossary: 5, section: 0, title: 4 }, // + the coming-later species buttons
    'Stage2ClassCalling.jsx': { tip: 2, glossary: 3, section: 0, title: 0 },
    'Stage3PastPath.jsx': { tip: 4, glossary: 3, section: 0, title: 0 },
    'Stage4AbilitiesSkillsSpells.jsx': { tip: 10, glossary: 0, section: 0, title: 1 }, // skill cards: hover shows what the skill does
    'Stage5GearStory.jsx': { tip: 3, glossary: 0, section: 0, title: 1 },
    'Stage6ReviewCommit.jsx': { tip: 1, glossary: 2, section: 2, title: 0 }, // tip: the Section component itself
    'SpellPickRow.jsx': { tip: 0, glossary: 0, section: 0, title: 0 },
    'OptionCardList.jsx': { tip: 0, glossary: 0, section: 0, title: 0 },
    'SpeciesChoicePickers.jsx': { tip: 0, glossary: 0, section: 0, title: 0 },
    'TraitNotes.jsx': { tip: 0, glossary: 0, section: 0, title: 0 },
    'CreatorNextShell.jsx': { tip: 0, glossary: 0, section: 0, title: 0 },
    'CreatorChrome.jsx': { tip: 0, glossary: 0, section: 0, title: 0 }, // 2026-12-10 redesign frame
    'ThemePathChoices.jsx': { tip: 0, glossary: 0, section: 0, title: 0 },
  };
  ok(files.slice().sort().join() === Object.keys(expected).sort().join(), 'the sweep covers every creator component');
  for (const f of files) {
    const t = tooltipsIn(stripComments(read(f)));
    const got = {
      tip: t.filter((x) => x.kind === 'tip' && !x.raw.includes('glossaryFor(')).length,
      glossary: t.filter((x) => x.raw.includes('glossaryFor(')).length,
      section: t.filter((x) => x.kind === 'section').length,
      title: t.filter((x) => x.kind === 'title').length,
    };
    ok(JSON.stringify(got) === JSON.stringify(expected[f]), `${f}: ${JSON.stringify(got)}`);
  }
}

// ---------------------------------------------------------------------------
group('Immersion — no provenance, ruleset label or computing language');
const tipTexts = [];
for (const f of files) {
  const src = stripComments(read(f));
  for (const t of tooltipsIn(src)) tipTexts.push(...sentencesOf(t.raw).map((s) => ({ f, s })));
}
{
  const leaks = tipTexts.filter(({ s }) => BANNED.test(s));
  ok(tipTexts.length > 35, `the sweep reads real tooltip sentences (${tipTexts.length})`);
  ok(leaks.length === 0, `every written tooltip is player-facing (${leaks.map((l) => `${l.f}: ${l.s}`).join(' | ') || 'clean'})`);
  ok(BANNED.test('the server resolves it into your inventory at submit') && BANNED.test('the book offers them as alternatives'),
    'mutation: the two sentences Zach named would fail this check');
}

// ---------------------------------------------------------------------------
group('No tooltip repeats the page around it');
{
  // Neighbourhood: 2,500 characters either side, all other tooltips removed.
  const repeats = [];
  const check = (f, src) => {
    const tips = tooltipsIn(src);
    for (const t of tips) {
      let around = '';
      const from = Math.max(0, t.at - 2500), to = Math.min(src.length, t.end + 2500);
      let i = from;
      for (const o of tips.slice().sort((a, b) => a.at - b.at)) {
        if (o.end <= from || o.at >= to) continue;
        around += src.slice(i, Math.max(i, o.at)); i = Math.max(i, o.end);
      }
      around = norm(around + src.slice(i, to));
      for (const s of sentencesOf(t.raw)) {
        if (around.includes(norm(s).replace(/[.!?]$/, ''))) repeats.push(`${f}: ${s}`);
      }
    }
  };
  for (const f of files) check(f, stripComments(read(f)));
  ok(repeats.length === 0, `no tooltip sentence is also printed beside it (${repeats.join(' | ') || 'clean'})`);
  const before = repeats.length;
  check('mutation', '<Tip text="Proficiency in three skills of your choice." /><div>Proficiency in three skills of your choice.</div>');
  ok(repeats.length === before + 1, 'mutation: a repeated sentence is caught');
  // Facts stated by a description, not word for word: the removed tooltips stay gone.
  const all = Object.fromEntries(files.map((f) => [f, read(f)]));
  const gone = [
    ['Stage3PastPath.jsx', ['One fixed origin feat', 'A fixed +2 to one ability', 'Three musical instruments you gain', 'draws all its spells from ONE list']],
    ['Stage4AbilitiesSkillsSpells.jsx', ['The two skills your theme trained', 'What your species grants', "Your class's skill picks"]],
    ['Stage1OriginIdentity.jsx', ['A trade, not a bonus', 'Order is display order only', 'Required. This is the name']],
    ['Stage2ClassCalling.jsx', ['Cantrips you are GRANTED', 'A permanent combat style']],
    ['Stage5GearStory.jsx', ['the server resolves it into your inventory', 'straight from its book', 'the book offers them']],
    ['Stage6ReviewCommit.jsx', ['resolved by the server at submit from the picks', 'never trusts these numbers']],
  ];
  for (const [f, list] of gone) ok(list.every((s) => !all[f].includes(s)), `${f}: the tooltips a description replaces are gone`);
  // A chosen chip's description shows below the picker, so its hover text stops.
  ok(/raceId === s\.id \? undefined : s\.description/.test(all['Stage1OriginIdentity.jsx']), 'a chosen species chip has no hover text');
  ok(/subrace === v\.name \? undefined : v\.description/.test(all['Stage1OriginIdentity.jsx']), 'a chosen variant chip has no hover text');
}

// ---------------------------------------------------------------------------
group('Tooltips built at run time (bundled and called)');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tooltip-rewrite-'));
  const out = path.join(tmp, 'b.mjs');
  const entry = path.join(tmp, 'entry.js');
  const p = (rel) => JSON.stringify(path.join(REPO, rel));
  fs.writeFileSync(entry, `export { subclassChoiceTip } from ${p('client/src/components/creator-next/Stage2ClassCalling.jsx')}\nexport { glossaryFor } from ${p('client/src/components/creator-next/glossary.js')}\nexport { preparedCountRuleText } from ${p('client/src/components/creator-next/spellCatalogFallback.js')}\n`);
  const esbuild = path.join(REPO, 'client/node_modules/esbuild/bin/esbuild');
  // esbuild's bin is a node wrapper on some installs (Windows) and the native
  // binary itself on others (macOS/Linux, where node cannot run it).
  const head = fs.readFileSync(esbuild).subarray(0, 64).toString('latin1');
  const viaNode = head.startsWith('#!') && /node/.test(head.split('\n')[0]);
  const r = spawnSync(viaNode ? process.execPath : esbuild, [...(viaNode ? [esbuild] : []), entry, '--bundle', '--format=esm', '--platform=node', '--jsx=automatic', '--loader:.js=jsx', `--outfile=${out}`,
    '--external:react', '--external:react/jsx-runtime'], { encoding: 'utf8', env: { ...process.env, NODE_PATH: path.join(REPO, 'client/node_modules') } });
  ok(r.status === 0, `bundle builds (${(r.stderr || '').slice(0, 200)})`);
  // The externals are only needed to render; stub them so the module loads.
  let code = fs.readFileSync(out, 'utf8');
  code = code.replace(/import \{([^}]*)\} from "react(?:\/jsx-runtime)?";/g, (_, names) => names.split(',').map((n) => `const ${n.trim().replace(/^.* as /, '')} = () => {};`).join(' '));
  fs.writeFileSync(out, code);
  const { subclassChoiceTip, glossaryFor, preparedCountRuleText } = await import(pathToFileURL(out).href);

  const { SUBCLASSES } = await (async () => {
    const dir = path.join(REPO, 'server/data/subclasses');
    const list = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      const walk = (v, seen = new Set()) => {
        if (!v || typeof v !== 'object' || seen.has(v)) return;
        seen.add(v);
        if (Array.isArray(v.choices)) list.push(...v.choices);
        for (const x of Object.values(v)) walk(x, seen);
      };
      walk({ ...(await imp(`server/data/subclasses/${f}`)) });
    }
    return { SUBCLASSES: list.filter((c) => c && c.key) };
  })();
  ok(SUBCLASSES.length >= 40, `every registry subclass choice is checked (${SUBCLASSES.length})`);
  const dirty = SUBCLASSES.map(subclassChoiceTip).filter((t) => BANNED.test(t) || /stored|validate/i.test(t));
  ok(dirty.length === 0, `no subclass-choice tooltip leaks a registry note (${dirty[0] || 'clean'})`);
  ok(subclassChoiceTip({ key: 'land_type', note: 'stored in migration 103' }) === 'Your calling asks this of you. You may change it whenever you finish a Long Rest.', 'a choice that can change says when');
  ok(subclassChoiceTip({ key: 'x', level: 3 }) === 'Your calling asks this of you at level 3.', 'a choice with no rule states its level');
  for (const c of ['wizard', 'artificer', 'bard']) ok(preparedCountRuleText(c) && !BANNED.test(preparedCountRuleText(c)) && !/class table/.test(preparedCountRuleText(c)), `${c}: the prepared-count rule is player-facing`);

  const classes = JSON.parse(fs.readFileSync(path.join(REPO, 'client/src/data/classes.json'), 'utf8'));
  ok(Object.keys(classes).length > 10 && !/Cantrips known here|granted cantrips in the section/.test(read('Stage2ClassCalling.jsx')), 'class facts no longer repeat the cantrip section');

  group('Glossary — book definitions, only where a term is named');
  const { DAMAGE_TYPES, WEAPON_PROPERTIES } = await imp('client/src/data/references.js');
  // 2026-11-30: the glossary wording is Appendix 2 of the approved rewrite,
  // which keeps the rules and changes the framing.
  const { WEAPON_PROPERTY_RULES } = await imp('server/data/equipment2024.js');
  const appendix2 = fs.readFileSync(path.join(REPO, 'docs/pm/creator-lock-tooltips-merged/TOOLTIPS-REWRITE.md'), 'utf8')
    .replace(/\r/g, '').split('## Appendix 2 —')[1].split('\n## ')[0].split('\n').filter((l) => l.startsWith('| ')).slice(1)
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const shown = (term) => (DAMAGE_TYPES[term] ? `${term[0].toUpperCase() + term.slice(1)} damage: ${DAMAGE_TYPES[term]}` : `${term[0].toUpperCase() + term.slice(1)}: ${WEAPON_PROPERTIES[term]}`);
  ok(appendix2.length === 23 && appendix2.every(([term, text]) => shown(term.toLowerCase()) === text), 'every glossary definition is Appendix 2 word for word');
  ok(Object.keys(WEAPON_PROPERTIES).sort().join() === Object.keys(WEAPON_PROPERTY_RULES).sort().join()
    && Object.keys(WEAPON_PROPERTIES).every((k) => (WEAPON_PROPERTY_RULES[k].replace(/ \(Book recovery rule NOT used here[^)]*\)/, '').match(/\d+/g) || []).join() === (WEAPON_PROPERTIES[k].match(/\d+/g) || []).join()),
    'the same weapon properties as the server rules, with the same numbers');
  ok(Object.keys(DAMAGE_TYPES).length === 13, 'all 13 damage types are defined');
  ok(![...Object.values(DAMAGE_TYPES), ...Object.values(WEAPON_PROPERTIES)].some((d) => BANNED.test(d) || /\bbook\b/i.test(d)), 'definitions name no source');
  ok(glossaryFor('Hellish Resistance - Resistance to fire damage') === 'Fire damage: Flame and unbearable heat.', 'a damage type is defined once');
  ok(glossaryFor('resistance to necrotic, radiant') === 'Necrotic damage: Power that drains the life away. Radiant damage: Holy power and searing light.', 'a list of types defines each');
  ok(glossaryFor('psychic resistance + the Mind Sliver cantrip').startsWith('Psychic damage:'), '"psychic resistance" counts');
  ok(glossaryFor('takes 2d6 acid on a hit').startsWith('Acid damage:'), 'dice followed by a type count');
  ok(glossaryFor('a weapon with the Two-Handed or Versatile property').includes('Two-handed: Takes both hands to wield.') && glossaryFor('a weapon with the Two-Handed or Versatile property').includes('Versatile: '), 'weapon properties are defined');
  ok(glossaryFor('a Heavy weapon').startsWith('Heavy: You have Disadvantage'), 'Heavy uses the 2024 rule');
  for (const s of ['You light a fire in the cold', 'force a save', 'Versatile — gain an origin feat', 'light armor', 'within reach', undefined, '']) ok(glossaryFor(s) === '', `no false match: ${JSON.stringify(s)}`);
  ok(glossaryFor('resistance to fire damage', 'resistance to fire') === '', 'a term defined beside it is not repeated');
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
group('On-page text — the creator speaks to the player (2026-11-30)');
{
  // Pinned phrases that broke the immersion rule on the page. Comments are
  // stripped first; code identifiers do not match these.
  const PHRASES = [
    /Server-derived/i, /\bthe server\b/i, /server (served|recomputes|refuses|is back|is unreachable)/i,
    /No starting-gold value/i, /not (2024 )?book text/i, /as written in the book/i, /the registry entry/i,
    /registry (subclasses|does not|human)/i, /species registry/i, /in 2024\b/i, /2024 (origin feat|Versatile)/i,
    /Coming after the MVP/i, /Stages 1–6 built/i, /at submit\b/i, /by the server/i, /edit mode —|Edit mode:|in edit mode/,
    /finals recompute/i, /Committing flips/i, /before committing/i, /Commit character/, /from Eberron/i,
    /not from a fixed list/i, /No gold modifier recorded/i, /Free text\./, /this browser/i, /check your connection/i,
    /spell catalog\./i, /goliath lands/i, /Editing changes definition/i, /no second character is created/i,
  ];
  const sources = fs.readdirSync(DIR).filter((f) => /\.jsx?$/.test(f))
    .map((f) => [f, stripComments(read(f)).replace(/(^|\s)\/\/ [^\n]*/g, '$1').replace(/\s+/g, ' ')]);
  const hits = (list) => list.flatMap(([f, s]) => PHRASES.filter((p) => p.test(s)).map((p) => `${f}: ${p}`));
  const found = hits(sources);
  ok(sources.length > 10, `the on-page sweep reads every creator file (${sources.length})`);
  ok(found.length === 0, `no provenance, ruleset or computing phrase on a creator page (${found.join(' | ') || 'clean'})`);
  ok(hits([['mutation', '<div className="help">Server-derived at save: worked out by the server at submit.</div>']]).length >= 3, 'mutation: the removed Stage 5 and Stage 6 lines would fail this check');
  const s5 = read('Stage5GearStory.jsx');
  const seven = ['age', 'height', 'weight', 'physical_build', 'eye_color', 'hair_color', 'skin_color'];
  const optional = (src) => seven.filter((k) => new RegExp(`starterField\\('${k}'[^\\n]*Optional`).test(src));
  ok(optional(s5).length === 0, 'Stage 5 calls none of the seven fields Review requires optional');
  ok(optional("{starterField('age', 'Age', 'How old you are. Optional; you can change it later.')}").length === 1, 'mutation: an "Optional" age field would fail this check');
}

// ---------------------------------------------------------------------------
group('No bare choice — labelled choices with neither description nor tooltip');
{
  // The report lists these by name. A new one must be added here on purpose.
  const bare = [];
  for (const f of files) {
    const src = stripComments(read(f));
    for (const m of src.matchAll(/<label style=\{labelStyle\} htmlFor="([^"]+)">([\s\S]*?)<\/label>/g)) {
      const after = src.slice(m.index + m[0].length, m.index + m[0].length + 1600);
      if (!/<Tip /.test(m[2]) && !/className="help"/.test(after)) bare.push(m[1]);
    }
  }
  ok(bare.length === 0, `every labelled picker has a tooltip or a description (${bare.join(', ') || 'none bare'})`);
}

console.log(`\ntooltip-rewrite: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

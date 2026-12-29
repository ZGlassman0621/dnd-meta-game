/**
 * What a subclass asks the player to choose on a level, and whether an answer holds
 * (arcana-subclasses, 2026-12-27). Pure: the level-up routes read the character and
 * write the result.
 *
 * The questions are the registry entry's own `choices` (see arcanaUnleashed.js for
 * the fields the newer entries add). The answer is the WHOLE list as it stands after
 * the level, so an exchange needs no field of its own: what is gone was given up.
 *
 * An older entry's choices are offered at the level they belong to and may be left
 * for later; an entry marked `required` holds the level until it is answered.
 */
import { getSubclass, listSubclasses, validateChoiceList, parseSubclassChoices, featuresAtLevel, featureSpellsAtLevel, isSubclassPcCreatable, MVP_DEFERRED_SUBCLASS_NOTE } from './subclassService.js';
import { getCantripsKnown } from '../config/levelProgression.js';
import { savantFreeCountAtLevelUp, savantFreeMaxSpellLevel, savantSchoolForSubclass } from './spellbookService.js';
import { canonicalizeSpellName } from './spellSelectionService.js';
import { learnedBy } from './levelChoiceService.js';
import { CLASS_CHASSIS } from '../data/classChassis.js';
import { SPELL_DATA_ENTRIES } from '../data/spellCatalogData.js';
import { lookupSpell } from '../data/spellCatalog.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();
const has = (list, v) => (list || []).some((x) => norm(x?.name ?? x) === norm(v));
const asList = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v]);

/** Asked each time it is used, or on a rest: not a level-up question. */
const PER_USE = /per-activation|Long Rest/i;

/** The level a choice belongs to: its own, its feature's, or the level the subclass is taken. */
const levelOf = (choice, entry = null) => Number(choice.level) || Number((entry?.features || []).find((f) => f.mechanics?.choiceKey === choice.key)?.level) || 3;

const SKILLS = new Set(Object.values(CLASS_CHASSIS).flatMap((c) => c.skillOptions || []).map(norm));
/** What a pick gives. An older entry does not say, but a list of nothing but skills is a proficiency. */
const grantOf = (choice) => choice.grants || (choice.options.every((o) => SKILLS.has(norm(o))) ? 'skill' : null);

/** How many a choice holds at a class level. */
export function countAt(choice, level, entry = null) {
  if (level < levelOf(choice, entry)) return 0;
  if (!choice.countAt) return Number(choice.maxCount) || 1;
  return Object.entries(choice.countAt).reduce((n, [l, c]) => (level >= Number(l) ? Math.max(n, c) : n), 0);
}

/** One or many: what is stored for a choice, always read as a list. */
export const pickedList = (choices, key) => asList(parseSubclassChoices(choices)[key]);

/**
 * The questions of one class level.
 * @param {{ className, subclassName, level, stored, skills, cantrips, taking }} o
 *   `taking`: the subclass is chosen on this very level.
 */
export function choicesDue({ className, subclassName, level, stored = null, skills = [], cantrips = [], taking = false }) {
  const entry = getSubclass(className, subclassName);
  const out = [];
  for (const c of entry?.choices || []) {
    if (!Array.isArray(c.options) || !c.options.length || (c.note && PER_USE.test(c.note))) continue;
    const count = countAt(c, level, entry);
    const grants = grantOf(c);
    if (!count) continue;
    const held = pickedList(stored, c.key);
    const grows = held.length < count;
    const swaps = held.length > 0 && !c.fixed && (c.swap === true || (c.swap === 'new' && grows));
    // An older entry's question belongs to its own level only; a required one is caught up whenever it is missing.
    if (!swaps && !(grows && (c.required || taking || c.countAt?.[level] || level === levelOf(c, entry)))) continue;
    // A proficiency or cantrip already had is no gain, unless the text allows it.
    const taken = (o) => !has(held, o) && ((grants === 'skill' && !c.heldIsFine && has(skills, o)) || (grants === 'cantrip' && has(cantrips, o)));
    out.push({
      key: c.key,
      label: c.label || c.key.replace(/_/g, ' ').replace(/^./, (m) => m.toUpperCase()),
      level: levelOf(c, entry), count, held, required: c.required === true && grows, fixed: c.fixed === true,
      swap: swaps ? (c.swapGroup || c.key) : null,
      first: (c.first || []).filter((o) => !taken(o)),
      options: c.options.filter((o) => !taken(o)).map((o) => {
        const spell = c.grants === 'cantrip' || /^magical_mastery/.test(c.key) ? lookupSpell(o) : null;
        return { name: o, note: c.notes?.[o] || spell?.description || null };
      }),
    });
  }
  return out;
}

/**
 * Judge the answers of one level.
 * @returns {{ errors: string[], next: object, skills: string[], cantrips: { add: string[], drop: string[] }, changed: boolean }}
 */
export function answerChoices(o, answers) {
  const { className, subclassName, stored = null } = o;
  const due = choicesDue(o);
  const next = { ...parseSubclassChoices(stored) };
  const errors = [];
  const skills = [];
  const cantrips = { add: [], drop: [] };
  const given = answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {};
  const entry = getSubclass(className, subclassName);
  const swapped = new Map();

  for (const key of Object.keys(given)) {
    if (!due.some((d) => d.key === key)) errors.push(`${key} is not a choice this level brings`);
  }
  for (const q of due) {
    const def = entry.choices.find((c) => c.key === q.key);
    if (!Object.hasOwn(given, q.key)) {
      if (q.required) errors.push(`${q.label}: choose ${q.count - q.held.length}`);
      continue;
    }
    const v = validateChoiceList(className, subclassName, q.key, asList(given[q.key]));
    if (!v.valid) { errors.push(`${q.label}: ${v.reason}`); continue; }
    const list = v.values;
    if (list.length > q.count || (q.required && list.length < q.count)) { errors.push(`${q.label}: ${q.count} to know at this level, got ${list.length}`); continue; }
    const added = list.filter((x) => !has(q.held, x));
    const dropped = q.held.filter((x) => !has(list, x));
    const barred = added.find((x) => !q.options.some((opt) => norm(opt.name) === norm(x)));
    if (barred) { errors.push(`${q.label}: you already have ${barred}`); continue; }
    if (dropped.length) {
      const group = q.swap;
      const n = (swapped.get(group) || 0) + dropped.length;
      if (!group) { errors.push(`${q.label}: ${dropped[0]} is kept`); continue; }
      if (n > 1) { errors.push(`${q.label}: only one can be exchanged on a level`); continue; }
      if (list.length < q.held.length) { errors.push(`${q.label}: an exchange needs a new one`); continue; }
      swapped.set(group, n);
    }
    const owed = q.first.find((f) => !has(list, f));
    if (owed && added.some((x) => !has(q.first, x))) { errors.push(`${q.label}: ${owed} comes first; another skill only replaces one you already have`); continue; }
    if (grantOf(def) === 'skill') skills.push(...added);
    if (def.grants === 'cantrip') { cantrips.add.push(...added); cantrips.drop.push(...dropped); }
    next[q.key] = def.maxCount > 1 ? list : (list[0] ?? null);
  }
  return { errors, next, skills, cantrips, changed: JSON.stringify(next) !== JSON.stringify(parseSubclassChoices(stored)) };
}

/** The free school spells a wizard may add on this level, or null. */
export function savantDue({ className, subclassName, level, book = [] }) {
  if (norm(className) !== 'wizard') return null;
  const school = savantSchoolForSubclass(subclassName);
  const count = school ? savantFreeCountAtLevelUp(level) : 0;
  if (!count) return null;
  const max = savantFreeMaxSpellLevel(level);
  const held = new Set((book || []).map((s) => canonicalizeSpellName(s)));
  const options = Object.entries(SPELL_DATA_ENTRIES)
    .filter(([key, s]) => s.school === school && s.level >= 1 && s.level <= max && s.classes?.includes('Wizard') && !held.has(key))
    .map(([key, s]) => ({ name: key.replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()), level: s.level, description: s.description || '' }))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  return { school, count, maxLevel: max, options };
}

/** What a level-up page needs to know about one subclass at one level. */
export function subclassLevelView({ className, name, level, stored = null, skills = [], cantrips = [], book = [], taking = false }) {
  const entry = getSubclass(className, name);
  if (!entry) return null;
  const upTo = featuresAtLevel(className, name, level);
  const table = upTo.flatMap((f) => Object.entries(f.mechanics?.alwaysPreparedByLevel || {}))
    .filter(([l]) => (taking ? Number(l) <= level : Number(l) === level)).flatMap(([, s]) => s);
  const own = upTo.filter((f) => taking || f.level === level).flatMap((f) => f.mechanics?.alwaysPrepared || []);
  const before = taking ? 0 : getCantripsKnown(className, level - 1, name);
  return {
    name: entry.name, description: entry.description || '', source: entry.source || null,
    pcCreatable: isSubclassPcCreatable(className, entry.name),
    pcCreatableNote: isSubclassPcCreatable(className, entry.name) ? null : MVP_DEFERRED_SUBCLASS_NOTE,
    features: (entry.features || []).filter((f) => (taking ? f.level <= level : f.level === level)).map((f) => ({ name: f.name, description: f.prompt || '' })),
    spells: [...new Set([...table, ...own])],
    choices: choicesDue({ className, subclassName: name, level, stored, skills, cantrips, taking }),
    savant: savantDue({ className, subclassName: name, level, book }),
    newSpells: Math.max(0, learnedBy(className, level, name) - learnedBy(className, level - 1, taking ? null : name)),
    newCantrips: Math.max(0, getCantripsKnown(className, level, name) - Math.max(before, taking ? getCantripsKnown(className, level - 1, null) : 0)),
  };
}

export const subclassLevelOptions = (className, level, held = {}) =>
  listSubclasses(className).map((s) => subclassLevelView({ className, name: s.name, level, taking: true, ...held })).filter(Boolean);

/**
 * One subclass as the sheet shows it: its features by level and the spells it keeps
 * always prepared by level (the vestige's domain and Magical Mastery included).
 */
export function subclassSheetView(className, name, stored = null) {
  const entry = getSubclass(className, name);
  if (!entry) return null;
  const featuresByLevel = {};
  const domainSpells = {};
  const add = (l, spells) => { if (spells?.length) domainSpells[l] = [...new Set([...(domainSpells[l] || []), ...spells])]; };
  for (const f of entry.features || []) {
    (featuresByLevel[f.level] ||= []).push({ name: f.name, description: f.prompt || '' });
    for (const [l, spells] of Object.entries(f.mechanics?.alwaysPreparedByLevel || {})) add(l, spells);
  }
  // A feature that names its spells itself: what each level adds to the last.
  let before = new Set();
  for (let l = 1; l <= 20; l++) {
    const now = featureSpellsAtLevel(className, name, l, stored);
    add(l, now.filter((s) => !before.has(s)));
    before = new Set(now);
  }
  const picked = parseSubclassChoices(stored);
  return {
    name: entry.name, description: entry.description || '', source: entry.source || null, featuresByLevel,
    ...(Object.keys(domainSpells).length ? { domainSpells } : {}),
    picks: (entry.choices || []).map((c) => ({ label: c.label || c.key.replace(/_/g, ' ').replace(/^./, (m) => m.toUpperCase()), values: asList(picked[c.key]) })).filter((c) => c.values.length),
  };
}

export default { countAt, pickedList, choicesDue, answerChoices, savantDue, subclassLevelView, subclassLevelOptions, subclassSheetView };

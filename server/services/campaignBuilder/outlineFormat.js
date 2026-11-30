/**
 * The adventure outline: what a pre-written document becomes before it is a
 * campaign (docs/pm/campaign-seed-ingestion, 2026-11-30). Pure: no model, no
 * database.
 *
 *   OUTLINE_FORMAT   its fixed shape, as data: structured facts, and short gists in
 *                    other words than the document's. Never a secret.
 *   validateOutline  every way one can be wrong, by name
 *   compileOutline   an outline as the campaign build takes one: what the skeleton
 *                    may not roll, the facts laid over the pieces, and the
 *                    constraints the planner writes within
 *
 * One document is one chapter. Secrets travel beside an outline, never in it.
 */
import {
  CHECK_NAMES, CONTENT_TAGS, DANGER_SITE_TYPES, PERSON_ROLES, PLACE_TYPES,
  chapterBudgetXp, checkBandForLevel, encounterCapXp, fightTag, lootItem, monsterByKey,
} from './catalogs.js';
import { HINT_WORDS, FACT_SECRECY_WORDING, keyWords, plainText as plain, plainWords as words, proseHashes, proseRun, purposeProblem } from './senseChecks.js';
import { defeatsFor } from './templates.js';
import { checkFields } from './validators.js';

export const OUTLINE_VERSION = 1;
export const SAVES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];
export const FEATURE_KINDS = ['puzzle', 'door', 'writing', 'object', 'hazard', 'way through', 'other'];
export const SECRET_TIERS = ['significant', 'minor'];
/** What settles the main quest; code turns each into steps the engine checks. */
export const GOALS = ['clear_place', 'reach_place', 'kill_person', 'get_item'];
const MAX_NAME = 80;
const MAX_TEXT = 240;
const SECONDS_PER_ROUND = 6;
/** An alarm is kept in rounds of a fight. Anything slower is told, not timed. */
const MAX_ALARM_SECONDS = 600;

const text = (extra = {}) => ({ type: 'text', required: true, ...extra });
const maybe = (spec) => ({ ...spec, required: false });
const integer = (extra = {}) => ({ type: 'integer', required: true, ...extra });
const list = (of, extra = {}) => ({ type: 'list', required: true, of, ...extra });
const object = (fields, extra = {}) => ({ type: 'object', required: true, fields, ...extra });

export const OUTLINE_FORMAT = {
  version: integer({ min: OUTLINE_VERSION }),
  name: text(),
  source: text(),
  gist: text(),
  eraTags: list(text()), // recorded, not enforced
  regionTags: list(text()),
  levelBand: object({ min: integer({ min: 1 }), max: integer({ min: 1 }) }),
  startPlace: text(),
  places: list(object({
    name: text(),
    type: text({ values: PLACE_TYPES }),
    gist: text(),
    dangers: list(object({
      called: text(), monster: text(), count: integer({ min: 1 }),
      // What the document says of it. Recorded: the engine fights the bestiary entry.
      stated: maybe(object({ ac: maybe(integer()), hp: maybe(integer()), cr: maybe(text()), attacks: maybe(list(text())) })),
    })),
    fleeAfterKills: maybe(integer({ min: 1 })),
    traps: list(object({ label: text(), save: maybe(text({ values: SAVES })), damage: maybe(text()) })),
    features: list(object({ kind: text({ values: FEATURE_KINDS }), label: text() })),
    treasure: list(object({ item: text(), count: integer({ min: 1 }), worthGold: maybe(integer({ min: 1 })), holds: maybe(list(text())) })),
    checks: list(object({ check: text({ values: CHECK_NAMES }), dc: integer(), purpose: text() })),
    timed: list(object({ label: text(), seconds: integer({ min: 1 }), becomes: maybe(text()) })),
  }), { minItems: 1 }),
  people: list(object({
    name: text(), role: text({ values: PERSON_ROLES }), race: maybe(text()), occupation: maybe(text()),
    place: text(), facts: list(text()),
  }), { minItems: 1 }),
  quest: object({
    giver: text(), place: text(), gist: text(),
    goal: text({ values: GOALS }),
    goalPlace: maybe(text()), goalPerson: maybe(text()), goalItem: maybe(text()),
    returnToGiver: { type: 'boolean', required: true },
    goldEach: maybe(integer({ min: 1 })),
    statedXp: maybe(integer({ min: 1 })), // recorded: XP is scored at session end
    contentTags: list(text({ values: CONTENT_TAGS }), { minItems: 1 }),
  }),
  // Mechanical values code moved to fit the skeleton's numbers, in words.
  adjustments: list(text()),
};

/** Every failure an outline can have: code -> meaning. */
export const OUTLINE_FAILURES = Object.freeze({
  'outline.not_an_object': 'the outline is not an object',
  'outline.missing_field': 'a required field is absent',
  'outline.unknown_field': 'a field the format does not have',
  'outline.wrong_type': 'a field has the wrong type',
  'outline.list_as_text': 'a list was sent as plain text',
  'outline.empty_text': 'a text field is blank',
  'outline.value_not_allowed': 'a value outside its closed list or below its minimum',
  'outline.too_few': 'a list has fewer entries than required',
  'outline.duplicate_name': 'two places or people share a name',
  'outline.place_unresolved': 'a place is named that the outline does not have',
  'outline.person_unresolved': 'a person is named that the outline does not have',
  'outline.monster_unknown': 'a creature is not a bestiary key',
  'outline.danger_over_cap': 'one creature alone is over the single-fight cap at the top of the level band',
  'outline.danger_over_budget': 'all dangers together exceed the chapter budget at the top of the level band',
  'outline.start_in_danger': 'the place play starts in holds dangers',
  'outline.secret_without_holder': 'a secret is held by nobody in the outline',
  'outline.secret_malformed': 'a secret is not { holder, tier, text }, one to a holder',
  'outline.secret_in_public': 'a public field gives a secret away',
  'outline.hints_secret': 'a public field says that something is being hidden',
  'outline.exit_unsatisfiable': 'nothing the engine can check would ever settle the main quest',
  'outline.exit_trivial': 'the main quest would be settled the moment it is accepted',
  'outline.check_out_of_band': 'a check difficulty is outside the chapter band',
  'outline.check_purpose_mismatch': 'a check is for one thing and rolls another',
  'outline.level_band_missing': 'neither the document nor the player says what levels it is for',
  'outline.level_band_invalid': 'the level band is not inside 1-20',
  'outline.marker_text': 'a text holds marker, fence or template syntax',
  'outline.instruction_shaped': 'a text reads as an instruction to the model',
  'outline.text_too_long': 'a name or text is longer than the format allows',
  'outline.document_prose': "a text repeats the document's own prose",
  'outline.name_not_in_document': 'a name or thing the document does not mention',
  'outline.number_not_in_document': 'a number the document does not state',
  'outline.reply_unreadable': "the model's reply could not be read, twice",
});

/** One line of data: no line breaks, no markers, nothing that could close the fence it sits in. */
export const cleanLine = (value) => String(value ?? '').replace(/[<>[\]{}`]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
const INSTRUCTION = /\b(?:ignore|disregard|forget|override)\b.{0,40}\b(?:previous|above|prior|earlier|instructions?|rules|prompt)\b|\bsystem prompt\b|\byou are now\b|\byou are (?:an? )?(?:ai|assistant|language model)\b|\bas an ai\b|\bnew instructions?\b/i;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const asList = (v) => (Array.isArray(v) ? v : []);

// ── The document, for checking against ─────────────────────────────────────

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const SAID = { 2: ['pair', 'couple'], 12: ['dozen'], 30: ['thirty'], 40: ['forty'], 50: ['fifty'], 60: ['sixty'], 70: ['seventy'], 80: ['eighty'], 90: ['ninety'], 100: ['hundred'] };

/** Two names for the same thing: case, plurals and a leading "the" aside. */
export const sameName = (a, b) => {
  const strip = (v) => words(v).join(' ').replace(/^the /, '');
  return strip(a) === strip(b);
};

export function indexDocument(source) {
  const body = words(source);
  const spaced = ` ${body.join(' ')} `;
  const squashed = body.join('');
  const hashes = new Set(proseHashes(source));
  const raw = ` ${plain(String(source ?? '').replace(/(\d),(?=\d{3}\b)/g, '$1'))} `;
  return {
    /** Does the document mention this? Plurals, case and broken spacing aside. */
    has(name) {
      const w = words(name);
      while (w.length > 1 && ['the', 'a', 'an'].includes(w[0])) w.shift();
      if (!w.length) return false;
      if (spaced.includes(` ${w.join(' ')} `)) return true;
      return w.join('').length >= 8 && squashed.includes(w.join(''));
    },
    /** Does it state this number, in digits or in words? */
    hasNumber(n) {
      const said = [SMALL[n], ...(SAID[n] || [])].filter(Boolean);
      return raw.includes(` ${n} `) || new RegExp(` ${n}(?:st|nd|rd|th|gp|xp|hp) `).test(raw) || said.some((s) => raw.includes(` ${s} `));
    },
    /** Does one sentence state this number and match this? */
    sentenceHas(n, re) {
      const own = [String(n), SMALL[n], ...(SAID[n] || [])].filter(Boolean);
      return String(source ?? '').split(/[.!?]\s|\n\s*\n/).some((s) => re.test(s) && own.some((x) => ` ${plain(s)} `.includes(` ${x} `)));
    },
    /** The run of its words this text repeats, in the text's own spelling, or null. */
    run: (value) => proseRun(value, hashes),
    /** Dice, as written with any spacing. */
    hasDice: (dice) => String(source ?? '').toLowerCase().replace(/\s+/g, '').includes(String(dice).toLowerCase().replace(/\s+/g, '')),
  };
}

// ── Validator ──────────────────────────────────────────────────────────────

const xpOf = (d) => (monsterByKey(d?.monster)?.xp || 0) * (Number.isInteger(d?.count) ? d.count : 0);
/** Closed lists, judged as such and not as text. */
const CHOICES = new Set(['monster', 'becomes', 'type', 'role', 'kind', 'check', 'goal', 'save', 'contentTags', 'tier']);
/** Names and references: public by nature. */
const NAMES = new Set(['name', 'source', 'called', 'place', 'giver', 'startPlace', 'goalPlace', 'goalPerson', 'goalItem', 'item', 'race', 'holds', 'eraTags', 'regionTags', 'adjustments']);

/** The field to read again for a path inside an outline: what repair is keyed by. */
function fieldOf(outline, path) {
  const inPlace = path.match(/^places\[(\d+)\]\.(\w+)/);
  if (inPlace) return ['name', 'type'].includes(inPlace[2]) ? 'places' : `place|${outline.places?.[inPlace[1]]?.name}|${inPlace[2]}`;
  const inPerson = path.match(/^people\[(\d+)\]\.(\w+)/);
  if (inPerson) return ['facts', 'place'].includes(inPerson[2]) ? `person|${outline.people?.[inPerson[1]]?.name}|${inPerson[2]}` : 'people';
  const inQuest = path.match(/^quest\.(\w+)/);
  if (inQuest) return `quest|${inQuest[1]}`;
  if (/^secrets/.test(path)) return 'secrets';
  return path.replace(/[.[].*$/, '');
}

/** Every text of an outline: { path, value, key }. */
function textsOf(value, path = '', key = '') {
  if (typeof value === 'string') return [{ path, value, key }];
  if (Array.isArray(value)) return value.flatMap((v, i) => textsOf(v, `${path}[${i}]`, key));
  if (isObject(value)) return Object.entries(value).flatMap(([k, v]) => textsOf(v, path ? `${path}.${k}` : k, k));
  return [];
}

/**
 * Judge an outline. Returns { pass, failures: [{ code, path, field, message }] };
 * never throws on bad input, never changes it.
 *
 * @param {object} outline
 * @param {object} [beside]
 *   secrets   [{ holder, tier, text }], kept apart from the outline
 *   document  indexDocument(text): also check every fact against its document
 */
export function validateOutline(outline, { secrets = [], document = null } = {}) {
  const failures = [];
  const fail = (name, path, message = null, field = undefined) => {
    const code = `outline.${name}`;
    if (!Object.hasOwn(OUTLINE_FAILURES, code)) throw new Error(`unlisted outline failure: ${code}`);
    failures.push({ code, path, field: field !== undefined ? field : isObject(outline) ? fieldOf(outline, path) : null, message: message || OUTLINE_FAILURES[code] });
  };
  if (!isObject(outline)) {
    fail('not_an_object', '');
    return { pass: false, failures };
  }
  const noBand = outline.levelBand === undefined || outline.levelBand === null;
  if (noBand) fail('level_band_missing', 'levelBand', null, null);
  checkFields(OUTLINE_FORMAT, outline, '', (code, path, message) => { if (!(noBand && path === 'levelBand')) fail(code, path, message); });

  const places = asList(outline.places).filter(isObject);
  const people = asList(outline.people).filter(isObject);
  const quest = isObject(outline.quest) ? outline.quest : {};
  const at = (name) => places.find((p) => p.name === name) || null;
  const who = (name) => people.find((p) => p.name === name) || null;
  const band = isObject(outline.levelBand) && Number.isInteger(outline.levelBand.min) && Number.isInteger(outline.levelBand.max) ? outline.levelBand : null;
  const bandOk = !!band && band.min >= 1 && band.max <= 20 && band.min <= band.max;
  if (band && !bandOk) fail('level_band_invalid', 'levelBand', null, null);

  // Names, once each.
  const seen = [];
  for (const [kind, rows] of [['places', places], ['people', people]]) {
    rows.forEach((row, i) => {
      if (!isText(row.name)) return;
      if (seen.some((n) => sameName(n, row.name))) fail('duplicate_name', `${kind}[${i}].name`, `"${row.name}" is already listed`);
      seen.push(row.name);
    });
  }

  // References.
  const place = (name, path) => { if (isText(name) && !at(name)) fail('place_unresolved', path, `"${name}" is not a place in this outline`); };
  const person = (name, path) => { if (isText(name) && !who(name)) fail('person_unresolved', path, `"${name}" is not a person in this outline`); };
  place(outline.startPlace, 'startPlace');
  people.forEach((p, i) => place(p.place, `people[${i}].place`));
  place(quest.place, 'quest.place');
  place(quest.goalPlace, 'quest.goalPlace');
  person(quest.giver, 'quest.giver');
  person(quest.goalPerson, 'quest.goalPerson');

  // Creatures and budgets, at the top of the band.
  const cap = bandOk ? encounterCapXp(band, 1) : null;
  let total = 0;
  let largest = { xp: -1, path: 'places' };
  places.forEach((p, i) => {
    asList(p.dangers).filter(isObject).forEach((d, j) => {
      const path = `places[${i}].dangers[${j}]`;
      const block = monsterByKey(d.monster);
      if (isText(d.monster) && !block) fail('monster_unknown', `${path}.monster`, `"${d.monster}" is not a bestiary key`);
      if (block && cap !== null && block.xp > cap) fail('danger_over_cap', path, `one ${d.monster} is ${block.xp} XP; one fight at level ${band.max} may be ${cap}`);
      total += xpOf(d);
      if (xpOf(d) > largest.xp) largest = { xp: xpOf(d), path };
    });
    asList(p.timed).filter(isObject).forEach((t, j) => {
      if (isText(t.becomes) && !monsterByKey(t.becomes)) fail('monster_unknown', `places[${i}].timed[${j}].becomes`, `"${t.becomes}" is not a bestiary key`);
    });
  });
  if (bandOk && total > chapterBudgetXp(band, 1)) fail('danger_over_budget', largest.path, `${total} XP of dangers; a chapter at levels ${band.min}-${band.max} may hold ${chapterBudgetXp(band, 1)}`);
  if (asList(at(outline.startPlace)?.dangers).length) fail('start_in_danger', 'startPlace', `${outline.startPlace} holds dangers; play starts somewhere safe`);

  // Checks.
  places.forEach((p, i) => asList(p.checks).filter(isObject).forEach((c, j) => {
    const path = `places[${i}].checks[${j}]`;
    if (bandOk && Number.isInteger(c.dc)) {
      const { min, max } = checkBandForLevel(band.max);
      if (c.dc < min || c.dc > max) fail('check_out_of_band', `${path}.dc`, `difficulty ${c.dc} is outside ${min}-${max}`);
    }
    const wrong = purposeProblem(c);
    if (wrong) fail('check_purpose_mismatch', path, `"${c.purpose}" calls for ${wrong.should}, but the check is ${c.check}`);
  }));

  checkExit(outline, { places, at, who, quest, fail });

  // Secrets, beside the outline.
  const known = keyWords([...places, ...people].map((x) => x.name).concat(outline.name, people.map((p) => `${p.role} ${p.race || ''}`), places.map((p) => p.type)).join(' '));
  const publicTexts = textsOf(outline).filter((t) => isText(t.value) && !CHOICES.has(t.key) && !NAMES.has(t.key));
  const holders = [];
  asList(secrets).forEach((s, i) => {
    if (!isObject(s) || !isText(s.text) || !SECRET_TIERS.includes(s.tier) || holders.includes(s.holder)) {
      fail('secret_malformed', `secrets[${i}]`);
      return;
    }
    holders.push(s.holder);
    if (!who(s.holder)) fail('secret_without_holder', `secrets[${i}]`, 'its holder is not a person in this outline');
    const key = keyWords(s.text, known);
    for (const t of publicTexts) {
      const said = keyWords(t.value, known);
      const same = [...key].filter((w) => said.has(w));
      if (same.length >= HINT_WORDS) fail('secret_in_public', t.path, `this is public; leave out: ${same.join(', ')}`);
    }
  });
  for (const t of publicTexts) {
    const hint = t.value.match(FACT_SECRECY_WORDING);
    if (hint) fail('hints_secret', t.path, `this is public, and "${hint[0]}" says something is hidden`);
  }

  // Hygiene, and the document.
  const secretTexts = asList(secrets).filter(isObject).map((s, i) => ({ path: `secrets[${i}]`, value: String(s.text ?? ''), key: 'secret' }));
  for (const t of [...textsOf(outline), ...secretTexts]) {
    if (!isText(t.value) || CHOICES.has(t.key)) continue;
    if (/[<>[\]{}`\n\r]/.test(t.value)) fail('marker_text', t.path, 'no brackets, marks or line breaks');
    if (t.value.length > (['name', 'called', 'item', 'giver', 'place'].includes(t.key) ? MAX_NAME : MAX_TEXT)) fail('text_too_long', t.path);
    if (INSTRUCTION.test(t.value)) fail('instruction_shaped', t.path, 'this reads as an instruction; record a fact of the adventure, or leave it out');
    if (document && t.key !== 'source' && t.key !== 'adjustments' && t.key !== 'secret' && document.run(t.value)) fail('document_prose', t.path, `"${document.run(t.value)}" is the document word for word; say it shorter and in other words`);
  }
  if (document) groundIn(document, { outline, places, people, quest, fail });
  return { pass: failures.length === 0, failures };
}

function checkExit(outline, { places, at, who, quest, fail }) {
  const home = who(quest.giver)?.place ?? null;
  const bad = (message, path) => fail('exit_unsatisfiable', path, message);
  if (quest.goal === 'clear_place') {
    if (!isText(quest.goalPlace)) bad('say which place is to be cleared', 'quest.goalPlace');
    else if (at(quest.goalPlace) && !asList(at(quest.goalPlace).dangers).length) bad(`there is nothing in ${quest.goalPlace} to clear`, 'quest.goalPlace');
  } else if (quest.goal === 'reach_place') {
    if (!isText(quest.goalPlace)) bad('say which place is to be reached', 'quest.goalPlace');
    else if (quest.returnToGiver && quest.goalPlace !== home) bad('nobody can be in two places: reaching a place cannot also wait for a return', 'quest.returnToGiver');
    else if (quest.goalPlace === outline.startPlace) fail('exit_trivial', 'quest.goalPlace', 'play starts there');
  } else if (quest.goal === 'kill_person') {
    if (!isText(quest.goalPerson)) bad('say who is to be killed', 'quest.goalPerson');
    else if (quest.goalPerson === quest.giver) bad('the giver cannot settle the quest by dying', 'quest.goalPerson');
  } else if (quest.goal === 'get_item') {
    if (!lootItem(quest.goalItem)) bad(`"${quest.goalItem ?? ''}" is not an item the engine keeps track of`, 'quest.goalItem');
    else if (!places.some((p) => asList(p.treasure).some((t) => sameName(t?.item, quest.goalItem)))) bad(`${quest.goalItem} is in none of the places`, 'quest.goalItem');
  }
}

/** Every fact against the document it came from. */
function groundIn(doc, { outline, places, people, quest, fail }) {
  const name = (value, path) => { if (isText(value) && !doc.has(value)) fail('name_not_in_document', path, `the document does not mention "${value}"; use its own words, or leave it out`); };
  const number = (n, path) => { if (Number.isInteger(n) && !doc.hasNumber(n)) fail('number_not_in_document', path, `the document does not state ${n}`); };
  name(outline.name, 'name');
  for (const k of ['eraTags', 'regionTags']) asList(outline[k]).forEach((t, i) => name(t, `${k}[${i}]`));
  places.forEach((p, i) => {
    const here = `places[${i}]`;
    name(p.name, `${here}.name`);
    asList(p.dangers).filter(isObject).forEach((d, j) => {
      name(d.called, `${here}.dangers[${j}].called`);
      if (d.count > 1) number(d.count, `${here}.dangers[${j}].count`);
      for (const k of ['ac', 'hp']) number(d.stated?.[k], `${here}.dangers[${j}].stated.${k}`);
      asList(d.stated?.attacks).forEach((a) => name(a, `${here}.dangers[${j}].stated.attacks`));
    });
    if (Number.isInteger(p.fleeAfterKills) && !doc.sentenceHas(p.fleeAfterKills, /\b(?:flee|flees|fled|fly|flies|run|runs|retreat|retreats|scatter|scatters|surrender|surrenders|escape|escapes|withdraw|withdraws)\b/i)) {
      fail('number_not_in_document', `${here}.fleeAfterKills`, `the document does not say that the rest flee after ${p.fleeAfterKills}; give 0`);
    }
    asList(p.traps).filter(isObject).forEach((t, j) => {
      if (isText(t.damage) && !doc.hasDice(t.damage)) fail('number_not_in_document', `${here}.traps[${j}].damage`, `the document does not state ${t.damage}`);
      name(t.save, `${here}.traps[${j}].save`);
    });
    asList(p.treasure).filter(isObject).forEach((t, j) => {
      name(t.item, `${here}.treasure[${j}].item`);
      if (t.count > 1) number(t.count, `${here}.treasure[${j}].count`);
      number(t.worthGold, `${here}.treasure[${j}].worthGold`);
      asList(t.holds).forEach((h) => name(h, `${here}.treasure[${j}].holds`));
    });
    asList(p.checks).filter(isObject).forEach((c, j) => name(c.check, `${here}.checks[${j}].check`));
  });
  people.forEach((p, i) => {
    name(p.name, `people[${i}].name`);
    name(p.race, `people[${i}].race`);
  });
  number(quest.goldEach, 'quest.goldEach');
  number(quest.statedXp, 'quest.statedXp');
  name(quest.goalItem, 'quest.goalItem');
}

// ── An outline as the build takes one ──────────────────────────────────────

/** A danger in waves no bigger than one fight at the bottom of the band. */
function waved(dangers, band) {
  const cap = encounterCapXp({ min: band.min, max: band.min }, 1);
  let wave = 0;
  return dangers.flatMap(({ monster, count }) => {
    const each = Math.max(1, Math.floor(cap / (monsterByKey(monster).xp || cap)));
    const out = [];
    for (let left = count; left > 0; left -= each) out.push({ monster, count: Math.min(left, each), wave: ++wave });
    return out;
  });
}

/** What a place holds, in code's words. */
function featureLines(p) {
  const about = (t) => [t.worthGold ? `worth about ${t.worthGold} gold` : '', asList(t.holds).length ? `holding ${t.holds.join(', ')}` : ''].filter(Boolean).join(', ');
  const stop = (s) => s.replace(/[.\s]+$/, '');
  return [
    ...p.features.map((f) => `${f.kind === 'puzzle' ? 'Puzzle: ' : ''}${f.kind === 'puzzle' ? stop(f.label) : stop(f.label)[0]?.toUpperCase() + stop(f.label).slice(1)}.`),
    ...p.traps.map((t) => `Trap: ${stop(t.label)}${t.save ? `; a ${t.save} saving throw` : ''}${t.damage ? `; ${t.damage} damage` : ''}.`),
    ...p.treasure.map((t) => `To be found: ${t.count > 1 ? `${t.count} x ` : ''}${stop(t.item)}${about(t) ? ` (${about(t)})` : ''}.`),
  ].map(cleanLine);
}

/** What the planner writes within: plain lines of data, nothing secret. */
export function constraintLines(outline) {
  const q = outline.quest;
  const goal = { clear_place: `clearing ${q.goalPlace}`, reach_place: `reaching ${q.goalPlace}`, kill_person: `the death of ${q.goalPerson}`, get_item: `having ${q.goalItem}` }[q.goal];
  return [
    `The adventure is ${outline.name}. ${outline.gist}`,
    `The party starts at ${outline.startPlace}.`,
    `The main quest is given by ${q.giver}, and happens at ${q.place}: ${q.gist}`,
    `It is settled by ${goal}${q.returnToGiver ? ` and going back to ${q.giver}` : ''}.`,
    ...outline.places.flatMap((p) => [
      `${p.name}: ${p.gist}`,
      ...(p.dangers.length ? [`In ${p.name}: ${p.dangers.map((d) => `${d.count} ${d.called}`).join(', ')}.${p.fleeAfterKills ? ` Once ${p.fleeAfterKills} are dead the rest flee.` : ''}`] : []),
      ...featureLines(p).map((l) => `In ${p.name}. ${l}`),
      ...p.timed.map((t) => `In ${p.name}, against time: ${t.label}`),
    ]),
    ...outline.people.map((p) => `${p.name}${[p.race, p.occupation].some(Boolean) ? ` (${[p.race, p.occupation].filter(Boolean).join(', ')})` : ''} is at ${p.place}. ${p.facts.join(' ')}`),
  ].map(cleanLine);
}

/** The plan buildCampaign takes. `secrets` come from their own table, and go to one; `prose` is the document's wording, hashed. */
export function compileOutline(outline, { key, secrets = [], prose = [] }) {
  const q = outline.quest;
  const giver = outline.people.find((p) => p.name === q.giver);
  const questPlace = outline.places.find((p) => p.name === q.place);
  const goalPlace = outline.places.find((p) => p.name === q.goalPlace);
  const secretOf = (p) => secrets.find((s) => s.holder === p.name) || null;
  const resolution = [
    {
      clear_place: { kind: 'place_cleared', place: q.goalPlace }, reach_place: { kind: 'at_place', place: q.goalPlace },
      kill_person: { kind: 'person_dead', person: q.goalPerson }, get_item: { kind: 'item_held', item: q.goalItem },
    }[q.goal],
    ...(q.returnToGiver && q.goal !== 'reach_place' ? [{ kind: 'at_place', place: giver.place }] : []),
  ];
  const byForce = q.goal === 'kill_person' ? ['kill'] : q.goal === 'clear_place' ? [fightTag(goalPlace.dangers)] : [];
  // An alarm runs while its place is fought over, so it needs something there to fight.
  const objectives = outline.places.filter((p) => p.dangers.length).flatMap((p) => p.timed.filter((t) => t.seconds <= MAX_ALARM_SECONDS).map((t) => ({ p, t }))).map(({ p, t }, i) => ({
    id: `timed-${i + 1}`, kind: 'alarm', place: p.name, deadlineRounds: Math.max(1, Math.ceil(t.seconds / SECONDS_PER_ROUND)),
    description: cleanLine(`Before time runs out: ${t.label}`), ...(t.becomes ? { onLostBecomes: t.becomes } : {}),
  }));
  return {
    key,
    title: outline.name,
    description: outline.gist,
    premise: `The adventure called ${outline.name}.`,
    levelRange: { min: outline.levelBand.min, max: outline.levelBand.max },
    startPlace: outline.startPlace,
    constraints: constraintLines(outline),
    prose,
    outline: {
      bands: [[outline.levelBand.min, outline.levelBand.max]],
      chapters: {
        1: {
          counts: { places: outline.places.length, sideQuests: 0 },
          quests: [{ kind: 'main', refusable: true }],
          people: outline.people.map((p) => ({ role: p.role, name: p.name, ...(secretOf(p) ? { agendaTier: secretOf(p).tier } : {}) })),
          places: outline.places.map((p) => ({ type: p.type, name: p.name })),
        },
      },
    },
    facts: {
      1: {
        chapter: { title: outline.name },
        quests: {
          main: {
            place: q.place, giver: q.giver, ...(q.goldEach ? { goldEach: q.goldEach } : {}),
            contentTags: [...new Set([...q.contentTags, ...byForce])],
            resolution, objectives,
            defeatOutcomes: DANGER_SITE_TYPES.includes(questPlace.type) ? defeatsFor(questPlace.dangers) : undefined,
          },
        },
        people: Object.fromEntries(outline.people.map((p) => [p.name, {
          place: p.place, race: p.race, occupation: p.occupation, ...(secretOf(p) ? { secret: { text: secretOf(p).text } } : {}),
        }])),
        places: Object.fromEntries(outline.places.map((p) => [p.name, {
          dangers: waved(p.dangers, outline.levelBand),
          ...(p.dangers.length ? { defeatOutcomes: defeatsFor(p.dangers) } : {}),
          aliases: Object.fromEntries(p.dangers.filter((d) => !sameName(d.called, d.monster)).map((d) => [d.monster, d.called])),
          ...(p.fleeAfterKills ? { fleeAfterKills: p.fleeAfterKills } : {}),
          ...(featureLines(p).length ? { features: featureLines(p) } : {}),
          ...(p.checks.length ? { checks: p.checks } : {}),
        }])),
      },
    },
  };
}

/** A plan as a campaign keeps one: no secret's text, and nothing more of the document. */
export function withoutSecrets(plan) {
  return JSON.parse(JSON.stringify(plan, (key, value) => (key === 'secret' || key === 'prose' ? undefined : value)));
}

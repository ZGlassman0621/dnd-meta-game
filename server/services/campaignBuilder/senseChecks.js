/**
 * Sense checks: what the shape validators cannot see (campaign-fill brief,
 * 2026-11-30). The spike showed a piece can pass every shape rule and still
 * roll the wrong skill, hint at a secret, or repeat its neighbour.
 *
 * Pure. Nothing is changed and nothing throws on bad input. A failure is
 * { code, slotId, path, message, repair? }; `repair` names the field to write
 * again when it is not the one at `path`.
 *
 * No message ever carries a secret's text. A word it names is always one the
 * PUBLIC field already uses.
 */
import { CHECK_NAMES } from './catalogs.js';
import { chapterOf } from './skeleton.js';

export const SENSE_FAILURES = Object.freeze({
  'sense.purpose_mismatch': 'a check is for one thing and rolls another',
  'sense.public_hints_secret': 'a public field hints at a secret',
  'sense.mask_hints_secret': 'the mask over a secret gives some of it away',
  'sense.people_too_similar': 'two people in the chapter are nearly the same',
  'sense.approach_methods_repeat': 'two approaches of one quest go about it the same way',
  'sense.dead_slot': 'nothing else in the chapter refers to this slot',
  'sense.dead_as_living': 'a public field speaks of somebody dead as if they lived',
  'sense.document_prose': "a public field repeats the wording of the document the chapter came from",
});

// ── Thresholds (builder's call; spike numbers in the job report) ───────────
/** Key words one public field may share with a secret before it counts as a hint. */
export const HINT_WORDS = 2;
/** Share of the shorter person's key words that also appear in the other's. */
export const SIMILAR_SHARE = 0.35;
export const SIMILAR_MIN_WORDS = 3;

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const asList = (v) => (Array.isArray(v) ? v : []);
const isTemplate = (text) => String(text).startsWith('[template]');

// ── Words ──────────────────────────────────────────────────────────────────
const STOP = new Set(`about above across after again against almost along already also although always among another anyone anything
around away back because been before behind being believe believes below between beyond both came cannot come comes could days does
doing done down during each either else enough even ever every everyone everything far feel feels find finds first from full further
gave gets give gives given goes going good great hard have having help helps here hers herself high himself hold holds hope hopes
however into itself just keep keeps kind knew know known knows large last late later least leave leaves left less like likely little
local long look looks made main make makes many matter might more most much must near nearly need needs never next none nothing often
once only onto other others ought over part past people person place plan plans purely rather real really right same seek seeks seem
seems seen several shall shortly should since small some someone something soon still such sure take takes taken tell tells than that
their them themselves then there these they thing things think this those though through time told toward towards true truly trying
under until upon used uses using very want wants wanted wants well went were what when where whether which while whom whose will wish
wishes with within without work works would year years your`.split(/\s+/));

const stem = (word) => {
  const base = word.replace(/'s?$/, '').replace(/ies$/, 'y').replace(/(?:ings?|ed|es|s|ly|er|e)$/, '');
  return base.length >= 3 ? base : word;
};

/** Key words of a text: four letters or more, not filler, without endings. */
export function keyWords(text, drop = new Set()) {
  const words = String(text ?? '').toLowerCase().match(/[a-z][a-z']{3,}/g) || [];
  return new Set(words.filter((w) => !STOP.has(w)).map(stem).filter((w) => !drop.has(w)));
}

const shared = (a, b) => [...a].filter((w) => b.has(w));

// ── A document's own wording ───────────────────────────────────────────────
/** This many of a document's words in a row is its prose. */
export const PROSE_RUN = 8;

const singular = (w) => {
  if (w.length <= 3) return w;
  if (w.endsWith('ves')) return `${w.slice(0, -3)}f`;
  const one = w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  return one.endsWith('y') ? `${one.slice(0, -1)}ie` : one;
};
/** A text as bare lower-case words: no case, accents, apostrophes or punctuation. */
export const plainText = (value) => String(value ?? '').normalize('NFKD').toLowerCase().replace(/[\p{M}\p{Pi}\p{Pf}']/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** ... as a list, plurals taken off. */
export const plainWords = (value) => plainText(value).split(' ').filter(Boolean).map(singular);

/** One way only (FNV-1a): wording can be recognized from its hash, never read back. */
function runHash(run) {
  let h = 0x811c9dc5;
  for (let i = 0; i < run.length; i++) h = Math.imul(h ^ run.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
const runsOf = (w) => Array.from({ length: Math.max(0, w.length - PROSE_RUN + 1) }, (_, i) => w.slice(i, i + PROSE_RUN).join(' '));

/** The hash of every run of words in a document. */
export const proseHashes = (source) => [...new Set(runsOf(plainWords(source)).map(runHash))];

/** The words of this text that repeat a run among those hashes, as the text has them; or null. */
export function proseRun(text, hashes) {
  const at = runsOf(plainWords(text)).findIndex((run) => hashes.has(runHash(run)));
  return at < 0 ? null : plainText(text).split(' ').slice(at, at + PROSE_RUN).join(' ');
}

/** Words every piece of the chapter may use freely: names, roles, place types, region and the premise. */
export function commonWords(chapter, premise = '') {
  return keyWords([
    chapter.region, premise, 'secret',
    ...chapter.names.map((n) => n.name),
    ...chapter.people.map((p) => `${p.role.replace('_', ' ')} ${p.species || ''}`),
    ...chapter.places.map((p) => p.type),
  ].join(' '));
}

// ── Purpose matches check ──────────────────────────────────────────────────
const ABILITY_OF = {
  Acrobatics: 'Dexterity', 'Animal Handling': 'Wisdom', Arcana: 'Intelligence', Athletics: 'Strength', Deception: 'Charisma',
  History: 'Intelligence', Insight: 'Wisdom', Intimidation: 'Charisma', Investigation: 'Intelligence', Medicine: 'Wisdom',
  Nature: 'Intelligence', Perception: 'Wisdom', Performance: 'Charisma', Persuasion: 'Charisma', Religion: 'Intelligence',
  'Sleight of Hand': 'Dexterity', Stealth: 'Dexterity', Survival: 'Wisdom',
};

/**
 * Plain words for what a check is for, and the checks that can do it (best
 * first). Judged on the opening words only, where the verb is: "the climb" at the
 * end of a purpose is not a climb check.
 */
const CUES = [
  [/\b(climb|lift|shove|push|pull|swim|jump|leap|haul|drag|pry|wrestle|grapple|heave)\w*\b|\bforc(e|ing) (it )?open\b|\bbreak(ing)? (down|open|through)\b|\bbash\w*\b/i, ['Athletics', 'Acrobatics', 'Strength']],
  [/\b(balanc|tumbl|dodg)\w*\b|\bkeep (your|their|one's) footing\b/i, ['Acrobatics', 'Athletics', 'Dexterity']],
  [/\b(sneak|creep)\w*\b|\bquietly\b/i, ['Stealth', 'Dexterity', 'Sleight of Hand']],
  [/\b(pickpocket|palm)\w*\b|\bpick(ing)? (the|a) (lock|pocket)\b|\bdisarm\w*\b/i, ['Sleight of Hand', 'Dexterity', 'Investigation']],
  [/\b(persuad|convinc|negotiat|bargain|haggl|reassur|comfort)\w*\b|\bcalm(ing)? (him|her|them|the (crowd|people|villagers|workers|owner))\b/i, ['Persuasion', 'Charisma', 'Deception', 'Intimidation', 'Performance', 'Insight', 'Animal Handling']],
  [/\b(deceiv|bluff|disguis|trick)\w*\b|\blie to\b/i, ['Deception', 'Charisma', 'Performance', 'Persuasion']],
  [/\b(intimidat|threaten|frighten|menac)\w*\b/i, ['Intimidation', 'Charisma', 'Strength']],
  [/\bdiscern\w*\b|\bsens(e|ing) (the |his |her |their )?(motive|intent|emotion|mood|unease|fear)\w*\b|\bread(ing)? (the |his |her |their )?(intent|mood|expression|face)\w*\b/i, ['Insight', 'Wisdom', 'Perception', 'Investigation']],
  [/\b(search|examin|deduc|decipher|inspect|analy[sz])\w*\b|\bpiec(e|ing) together\b|\bsolv(e|ing)\b|\bfigure out\b/i, ['Investigation', 'Intelligence', 'Perception', 'Arcana', 'History', 'Nature', 'Religion', 'Medicine', 'Survival', 'Insight']],
  [/\b(notic|spot|hear|listen|overhear)\w*\b|\bdetect\w*\b/i, ['Perception', 'Wisdom', 'Investigation', 'Insight', 'Survival', 'Arcana', 'Nature']],
  [/\b(stabili[sz]|diagnos)\w*\b|\btreat(ing)? (the |a |his |her |their )?(wound|injur|sick|ill)\w*\b|\bcause of death\b/i, ['Medicine', 'Wisdom', 'Nature', 'Investigation']],
  [/\b(forag|navigat)\w*\b|\b(follow|find|read)(ing)? (the |a |any )?(tracks?|trail|footprints)\b|\btrack(ing)? (the|a|down)\b/i, ['Survival', 'Wisdom', 'Perception', 'Investigation', 'Nature']],
  [/\b(sooth|tam)(e|ing)\b|\bcalm(ing)? (the |a )?(animal|beast|horse|mule|dog|hound)\w*\b/i, ['Animal Handling', 'Wisdom', 'Nature']],
];

const UNSEEN = /\b(unseen|unnoticed|undetected|unheard)\b|\bwithout (being |getting )?(noticed|seen|spotted|heard|detected|caught)\b|\bwithout (alerting|waking)\b/i;
const LYING = /\b(is|are|was) (lying|telling the truth|honest|being truthful)\b/i;
const OPENING_WORDS = 4;
const opening = (purpose) => purpose.replace(/^to /i, '').split(/\s+/).slice(0, OPENING_WORDS).join(' ');

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MENTIONS = CHECK_NAMES.map((name) => ({
  name,
  bare: new RegExp(`^${escape(name)}\\W*$`, 'i'),
  lead: new RegExp(`^(an? |the )?${escape(name)} (check|roll|test|to|for)\\b`, 'i'),
  spoken: new RegExp(`\\b${escape(name)} (check|roll|test)\\b`, 'i'),
  inside: new RegExp(`\\S\\s+\\(?${escape(name)}\\b`),
}));

const fits = (named, check) => named === check || ABILITY_OF[named] === check || ABILITY_OF[check] === named;

/**
 * Does a check's purpose agree with what it rolls? null when it does;
 * otherwise { should }: the check the purpose calls for.
 */
export function purposeProblem(entry) {
  const purpose = isText(entry?.purpose) ? entry.purpose.trim() : '';
  const check = entry?.check;
  if (!purpose || !CHECK_NAMES.includes(check)) return null;
  const named = MENTIONS.filter((m) => m.bare.test(purpose) || m.lead.test(purpose) || m.spoken.test(purpose) || m.inside.test(purpose)).map((m) => m.name);
  if (named.length) return named.some((n) => fits(n, check)) ? null : { should: named[0] };
  const start = opening(purpose);
  const cues = CUES.filter(([re]) => re.test(start)).map(([, allowed]) => allowed);
  if (UNSEEN.test(purpose)) cues.push(['Stealth', 'Dexterity', 'Sleight of Hand']);
  if (LYING.test(purpose)) cues.push(['Insight', 'Wisdom', 'Perception', 'Investigation']);
  if (!cues.length || cues.some((allowed) => allowed.some((a) => a === check || ABILITY_OF[a] === check))) return null;
  return { should: cues[0][0] };
}

// ── Public text ────────────────────────────────────────────────────────────

/** Every public text of a chapter: { slotId, path, text }. Secrets are not here. */
export function publicTexts(pieces) {
  const out = [];
  const add = (piece, path, text) => { if (isText(text)) out.push({ slotId: piece.slotId, path, text }); };
  const c = pieces?.chapter;
  if (c) {
    for (const f of ['title', 'summary']) add(c, f, c[f]);
    for (const f of ['situation', 'consequenceExit']) add(c, `clock.${f}`, c.clock?.[f]);
    asList(c.clock?.steps).forEach((s, i) => add(c, `clock.steps[${i}].consequence`, s?.consequence));
  }
  for (const q of asList(pieces?.quests).filter(Boolean)) {
    for (const f of ['title', 'beginning', 'middle', 'end', 'refusalBranch']) add(q, f, q[f]);
    asList(q.approaches).forEach((a, i) => add(q, `approaches[${i}].description`, a?.description));
    asList(q.objectives).forEach((o, i) => add(q, `objectives[${i}].description`, o?.description));
    asList(q.checks).forEach((k, i) => add(q, `checks[${i}].purpose`, k?.purpose));
  }
  for (const p of asList(pieces?.people).filter(Boolean)) {
    add(p, 'motivation', p.motivation);
    asList(p.facts).forEach((f, i) => add(p, `facts[${i}].text`, f?.text));
  }
  for (const l of asList(pieces?.places).filter(Boolean)) {
    add(l, 'description', l.description);
    asList(l.features).forEach((f, i) => add(l, `features[${i}]`, f));
    asList(l.checks).forEach((k, i) => add(l, `checks[${i}].purpose`, k?.purpose));
  }
  for (const p of asList(pieces?.people).filter((x) => x?.mask)) for (const f of ['topic', 'behavior']) add(p, `mask.${f}`, p.mask[f]);
  return out;
}

/** Wording that says somebody has something to hide. A fact may still mention a hidden door. */
export const SECRECY_WORDING = /\bsecre(?:t|ts|tly|tive|cy)\b|\bonly [A-Z][\w'-]+(?: [A-Z][\w'-]+)? knows?\b|\b(?:no one|nobody)(?: else)? knows\b|\bconceal(?:s|ed|ing)?\b|\b(?:hides|hiding|covers up|covering up)\b|\bhidden (?:agenda|motive|past|identity|purpose|truth)\b|\bpretend(?:s|ing)?\b|\bulterior\b/i;
export const FACT_SECRECY_WORDING = /\bsecret(?:s|ly|ive)?\b(?! (?:door|passage|tunnel|room|entrance|way|stair|path))|\b[Oo]nly [A-Z][\w'-]+(?: [A-Z][\w'-]+)? knows?\b|\b(?:[Nn]o one|[Nn]obody)(?: else)? knows\b|\bhidden (?:agenda|motive|past|identity|purpose)\b|\bpretend(?:s|ing)? to\b|\bulterior\b/;

function hintFailures(pieces, drop) {
  const failures = [];
  const texts = publicTexts(pieces).filter((t) => !isTemplate(t.text));
  const masks = asList(pieces?.people).filter((p) => p?.mask && !isTemplate(p.mask.topic))
    .map((p) => ({ slotId: p.slotId, path: 'mask', text: `${p.mask.topic ?? ''} ${p.mask.behavior ?? ''}` }));
  const people = new Set(asList(pieces?.people).map((p) => p?.slotId));
  for (const t of texts) {
    const word = people.has(t.slotId) && t.text.match(t.path === 'motivation' ? SECRECY_WORDING : FACT_SECRECY_WORDING);
    if (word) failures.push({ code: 'sense.public_hints_secret', slotId: t.slotId, path: t.path, message: `this is public, and "${word[0]}" tells the reader something is being hidden` });
  }
  for (const holder of asList(pieces?.people)) {
    const text = holder?.secret?.text;
    if (!isText(text) || isTemplate(text)) continue;
    const key = keyWords(text, drop);
    for (const t of texts.filter((x) => !x.path.startsWith('mask'))) {
      const same = shared(key, keyWords(t.text, drop));
      if (same.length < HINT_WORDS) continue;
      // The secret is written last, from public text alone, so the secret is
      // what gets written again. The public field names the shared words.
      failures.push({
        code: 'sense.public_hints_secret', slotId: t.slotId, path: t.path, words: same,
        message: `${t.path} of ${t.slotId} already uses these words in public: ${same.join(', ')}`,
        repair: { slotId: holder.slotId, field: 'secret' },
      });
    }
    // The mask was written before the payload and without it, so the payload moves away.
    for (const m of masks) {
      const same = shared(key, keyWords(m.text, drop));
      if (same.length < HINT_WORDS) continue;
      failures.push({
        code: 'sense.mask_hints_secret', slotId: m.slotId, path: 'mask', words: same,
        message: `the mask of ${m.slotId} already uses these words in public: ${same.join(', ')}`,
        repair: { slotId: holder.slotId, field: 'secret' },
      });
    }
  }
  return failures;
}

// ── People too alike ───────────────────────────────────────────────────────

function similarityFailures(pieces, drop) {
  const failures = [];
  const people = asList(pieces?.people).filter(Boolean).map((p) => {
    const motivation = isText(p.motivation) && !isTemplate(p.motivation) ? p.motivation : '';
    const facts = asList(p.facts).map((f) => f?.text).filter((t) => isText(t) && !isTemplate(t)).join(' ');
    return { p, motivation: keyWords(motivation, drop), facts: keyWords(facts, drop), all: keyWords(`${motivation} ${facts}`, drop) };
  });
  for (let j = 1; j < people.length; j++) {
    for (let i = 0; i < j; i++) {
      const [a, b] = [people[i], people[j]];
      const same = shared(a.all, b.all);
      const share = same.length / Math.max(1, Math.min(a.all.size, b.all.size));
      if (same.length < SIMILAR_MIN_WORDS || share < SIMILAR_SHARE) continue;
      const inMotivation = same.filter((w) => b.motivation.has(w)).length;
      const inFacts = same.filter((w) => b.facts.has(w)).length;
      failures.push({
        code: 'sense.people_too_similar', slotId: b.p.slotId, path: inMotivation >= inFacts ? 'motivation' : 'facts', other: a.p.slotId,
        message: `too close to ${a.p.slotId}; both use: ${same.join(', ')}`,
      });
      break;
    }
  }
  return failures;
}

// ── Approaches ─────────────────────────────────────────────────────────────

function approachFailures(pieces) {
  return asList(pieces?.quests).filter(Boolean).flatMap((q) => {
    const methods = asList(q.approaches).map((a) => a?.method).filter(isText);
    const twice = methods.find((m, i) => methods.indexOf(m) !== i);
    return twice ? [{ code: 'sense.approach_methods_repeat', slotId: q.slotId, path: 'approaches', message: `two approaches use "${twice}"; every approach needs a different method` }] : [];
  });
}

// ── Dead slots ─────────────────────────────────────────────────────────────

/** Is this name spoken in the text? A person's first name counts when nobody else in the chapter has it. */
export function namesIn(text, name, chapter, kind) {
  const has = (n) => new RegExp(`(?<![\\w'])${escape(n)}(?![\\w])`, 'i').test(text);
  if (has(name)) return true;
  if (kind === 'place') return /^the /i.test(name) && has(name.slice(4));
  const first = name.split(/\s+/)[0];
  const unique = chapter.names.filter((n) => n.name.split(/\s+/)[0].toLowerCase() === first.toLowerCase()).length === 1;
  return unique && first.length >= 3 && has(first);
}

/**
 * Slots nothing else points at. A person is pointed at by a quest, the exit, or
 * another slot's text that names them; a place by who stands there, a quest, the
 * exit, or text; a quest by the exit, by a giver who is in the chapter (the
 * link is kept on the quest), or by text that names its title. The chapter's
 * own id lists do not count: they list everything.
 */
export function deadSlots(pieces, chapter) {
  const texts = publicTexts(pieces);
  const quests = asList(pieces?.quests).filter(Boolean);
  const people = asList(pieces?.people).filter(Boolean);
  const exit = pieces?.chapter?.exit || {};
  const nameOf = (slot) => chapter.names.find((n) => n.id === slot.nameId)?.name || '';
  const spoken = (slot, name, kind) => isText(name) && texts.some((t) => t.slotId !== slot.id && namesIn(t.text, name, chapter, kind));
  const links = (field) => new Set(quests.flatMap((q) => [...asList(q.resolution), ...asList(q.objectives)].map((x) => x?.[field])));
  const [personLinks, placeLinks] = [links('personId'), links('placeId')];
  const dead = [];
  for (const slot of chapter.people) {
    if (quests.some((q) => q.giverId === slot.id) || personLinks.has(slot.id) || exit.personId === slot.id) continue;
    if (!spoken(slot, nameOf(slot), 'person')) dead.push(slot.id);
  }
  for (const slot of chapter.places) {
    if (people.some((p) => p.placeId === slot.id) || quests.some((q) => q.placeId === slot.id) || placeLinks.has(slot.id)) continue;
    if (exit.placeId === slot.id || exit.flag === `cleared:${slot.id}`) continue;
    if (!spoken(slot, nameOf(slot), 'place')) dead.push(slot.id);
  }
  for (const slot of chapter.quests) {
    const piece = quests.find((q) => q.slotId === slot.id);
    if (exit.questId === slot.id || chapter.people.some((p) => p.id === piece?.giverId)) continue;
    if (!spoken(slot, piece?.title, 'quest')) dead.push(slot.id);
  }
  return dead;
}

// ── The dead stay dead ─────────────────────────────────────────────────────

/** Words that show a text knows somebody is dead. */
const DEATH_WORDS = /\b(?:dead|deaths?|died|dies|dying|killed|killing|slain|murder(?:ed|er|s)?|late|fallen|buried|burial|grave|funeral|mourn\w*|corpse|remains|widow\w*|aveng\w*|vengeance|ghost|legacy|memory)\b/i;

/** The name, of these dead, a text speaks of without knowing they are dead; null when it does not. */
export function deadAsLiving(text, names, chapter) {
  if (DEATH_WORDS.test(text)) return null;
  const inUse = new Set(chapter.names.flatMap((n) => n.name.toLowerCase().split(/\s+/)));
  return names.find((name) => {
    const first = String(name).split(/\s+/)[0];
    // A first name alone counts when it is nobody else's here.
    return [name, ...(first.length >= 4 && !inUse.has(first.toLowerCase()) ? [first] : [])]
      .some((n) => new RegExp(`(?<![\\w'])${escape(n)}(?![\\w])`, 'i').test(text));
  }) || null;
}

function deadFailures(pieces, chapter, dead) {
  return publicTexts(pieces).filter((t) => !isTemplate(t.text)).flatMap((t) => {
    const name = deadAsLiving(t.text, dead, chapter);
    return name ? [{ code: 'sense.dead_as_living', slotId: t.slotId, path: t.path, message: `${name} is dead: say so, or leave them out` }] : [];
  });
}

// ── The whole chapter ──────────────────────────────────────────────────────

/** Every sense failure of a filled chapter. ctx: { skeleton, chapter, premise?, dead?, prose? } (dead: names; prose: proseHashes of the source document) */
export function senseCheckChapter(pieces, ctx) {
  const chapter = chapterOf(ctx?.skeleton, ctx?.chapter);
  if (!chapter) return { pass: false, failures: [{ code: 'sense.dead_slot', slotId: null, path: '', message: 'the chapter is not in the skeleton' }] };
  const drop = commonWords(chapter, ctx.premise);
  const failures = [];
  for (const piece of [...asList(pieces?.quests), ...asList(pieces?.places)].filter(Boolean)) {
    asList(piece.checks).forEach((entry, i) => {
      const wrong = purposeProblem(entry);
      if (wrong) failures.push({ code: 'sense.purpose_mismatch', slotId: piece.slotId, path: `checks[${i}]`, message: `"${entry.purpose}" calls for ${wrong.should}, but the check rolled is ${entry.check}` });
    });
  }
  failures.push(...hintFailures(pieces, drop), ...similarityFailures(pieces, drop), ...approachFailures(pieces), ...deadFailures(pieces, chapter, asList(ctx.dead)));
  const hashes = new Set(asList(ctx.prose));
  if (hashes.size) {
    for (const t of publicTexts(pieces).filter((x) => !isTemplate(x.text))) {
      const run = proseRun(t.text, hashes);
      if (run) failures.push({ code: 'sense.document_prose', slotId: t.slotId, path: t.path, message: `"${run}" is not your own wording: say it differently` });
    }
  }
  for (const slotId of deadSlots(pieces, chapter)) failures.push({ code: 'sense.dead_slot', slotId, path: '', message: SENSE_FAILURES['sense.dead_slot'] });
  return { pass: failures.length === 0, failures };
}

/**
 * Changing a choice after it was made (level-up-systems-review LQ7, Zach 2026-12-29). Only before a session.
 *
 *   levels 1 to 4   the grace: spells, cantrips, feats, fighting styles and the subclass change freely, and
 *                   levels can be taken back and taken again. Who they are (people, background, first class) stays
 *   level 5 and up  one spell, cantrip, invocation or fighting style for each level gained; anything picked on
 *                   a level nobody has played with yet; the subclass after a long rest in a town, or at a moment
 *                   in the story that turned them
 *
 * What it was before is taken out of everything the game remembers (retconService). `retrains` is the builder's
 * trail of it: no prompt and no page reads the names in it.
 *
 * Companions change by the same rules and their own choice: the player's character may talk to them about it.
 */
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { SUBCLASS_LEVELS, getCantripsKnown, getHitDiceBreakdown, getTotalLevel, getXPToNextLevel } from '../config/levelProgression.js';
import { classKey, prerequisiteGaps } from '../config/multiclassRules.js';
import { daysBetween } from '../config/harptos.js';
import { getSubclass, listSubclasses } from './subclassService.js';
import { answerChoices, savantDue, subclassLevelView } from './subclassChoiceService.js';
import { validateSavantSpells } from './spellbookService.js';
import { canLearnSpell, canonicalizeSpellName } from './spellSelectionService.js';
import { parseInvocations, pactFromInvocations, validateReplacement, describeInvocations } from './warlockInvocationService.js';
import { grantedCantrips, withCantrips } from './magicFeatService.js';
import { getCatalogFeat } from '../data/featCatalog.js';
import { lookupSpell } from '../data/spellCatalog.js';
import { BETWEEN_SESSIONS, learnedBy, learnerOf, learnsByLevel, makeAbilityChoice, sessionInHand, spellRefusal, styleFeat } from './levelChoiceService.js';
import { erase } from './retconService.js';
import { groundedIn, plain } from './heroStoryService.js';
import { commandsIn } from './outOfStoryVoice.js';
import { loggedChat } from './aiCallLogger.js';

export const GRACE_LEVEL = 4;
const LISTS = ['feats', 'known_spells', 'known_cantrips', 'skills', 'invocations'];
const PICKED = [...LISTS, 'prepared_spells']; // what is remembered as picked on a level
const WHOLE = ['class', 'subclass', 'fighting_style', 'pact', 'subclass_choices_json', 'subclass_origin_explanation', 'prepared_spells', 'level_up_pending_choices'];
const mod = (n) => Math.floor((Number(n) - 10) / 2);
const list = (v) => { const x = safeParse(v, []); return Array.isArray(x) ? x : []; };
const nameOf = (x) => String(x?.name ?? x?.key ?? x ?? '');
const same = (a, b) => canonicalizeSpellName(nameOf(a)) === canonicalizeSpellName(nameOf(b));
/** One thing among its like: a feat's uses or a spell's spelling may have moved on since it was written down. */
const mark = (x) => (x && typeof x === 'object' ? `${x.key || x.name}|${x.choice ?? ''}`.toLowerCase() : canonicalizeSpellName(String(x)));
const isCantrip = (n) => Number(lookupSpell(n)?.level) === 0;
const minus = (a, b) => { const gone = b.map(mark); return a.filter((x) => { const i = gone.indexOf(mark(x)); if (i < 0) return true; gone.splice(i, 1); return false; }); };
const lastSession = async (characterId) => Number((await dbGet('SELECT MAX(id) AS id FROM dm_sessions WHERE character_id = ?', [characterId]))?.id) || 0;
export const levelsOf = (c) => { const l = safeParse(c.class_levels, null); return Array.isArray(l) && l.length ? l : [{ class: c.class, level: Number(c.level) || 1, subclass: c.subclass || null }]; };
const heroById = (id) => dbGet('SELECT * FROM characters WHERE id = ?', [id]);
const no = (error, more = {}) => ({ error, ...more });

// ── What a level brought ───────────────────────────────────────────────────
/** Inside the level's own transaction: what it added, so that it can be taken back exactly. */
export async function keepPicks(tx, { before, level, rolled, die, className, asi = null }) {
  const after = (await tx.execute({ sql: 'SELECT * FROM characters WHERE id = ?', args: [before.id] })).rows[0];
  const was = safeParse(before.ability_scores, {}) || {}; const now = safeParse(after.ability_scores, {}) || {};
  const picks = {
    className, rolled, die, asi, hp: Number(after.max_hp) - Number(before.max_hp), levels: levelsOf(before),
    whole: Object.fromEntries(WHOLE.map((k) => [k, before[k] ?? null])),
    scores: Object.fromEntries(Object.keys(now).filter((a) => Number(now[a]) !== Number(was[a])).map((a) => [a, Number(now[a]) - (Number(was[a]) || 10)])),
    added: Object.fromEntries(PICKED.map((k) => [k, minus(list(after[k]), list(before[k]))])),
    removed: Object.fromEntries(LISTS.map((k) => [k, minus(list(before[k]), list(after[k]))])),
    subclass: levelsOf(after).find((c) => classKey(c.class) === classKey(className))?.subclass || null,
  };
  const last = (await tx.execute({ sql: 'SELECT MAX(id) AS id FROM dm_sessions WHERE character_id = ?', args: [before.id] })).rows[0];
  await tx.execute({ sql: 'INSERT OR REPLACE INTO level_picks (character_id, level, picks_json, after_session_id) VALUES (?, ?, ?, ?)', args: [before.id, level, JSON.stringify(picks), Number(last?.id) || 0] });
}
const picksOf = async (characterId) => (await dbAll('SELECT * FROM level_picks WHERE character_id = ? ORDER BY level DESC', [characterId])).map((r) => ({ level: Number(r.level), after: Number(r.after_session_id) || 0, ...(safeParse(r.picks_json, {}) || {}) }));

// ── The fences ─────────────────────────────────────────────────────────────
const TOWNS = /\b(?:town|city)\b/i;
/** A town or a city, by the record of the place itself. */
async function inTown(character) {
  const here = String(character.current_location || '').trim();
  if (!here) return false;
  const p = await dbGet('SELECT size FROM chapter_places WHERE campaign_id = ? AND LOWER(name) = LOWER(?) AND size IS NOT NULL ORDER BY id DESC LIMIT 1', [character.campaign_id, here]);
  if (p) return TOWNS.test(p.size);
  const l = await dbGet('SELECT location_type FROM locations WHERE campaign_id = ? AND LOWER(name) = LOWER(?) LIMIT 1', [character.campaign_id, here]);
  return TOWNS.test(l?.location_type || '');
}
async function restedInTown(character, restHour) {
  const s = await dbGet('SELECT game_start_day AS d, game_start_year AS y FROM dm_sessions WHERE character_id = ? AND game_start_day IS NOT NULL ORDER BY id DESC LIMIT 1', [character.id]);
  return restHour != null && !!s && Number(restHour) >= daysBetween(1, 1, Number(s.d), Number(s.y)) * 24 && await inTown(character);
}
/** Did something in the story turn them? Read once from the record: true words and nothing else. */
async function turned(character, who, words) {
  const said = plain(words).slice(0, 600);
  if (said.length < 8) return null;
  const told = (await dbAll('SELECT summary FROM dm_sessions WHERE character_id = ? AND summary IS NOT NULL ORDER BY id DESC LIMIT 6', [character.id])).map((s) => s.summary).join('\n\n');
  if (!told) return null;
  const prompt = `THE RECORD
${told}

---
The player says ${who} was changed by a moment in the story: "${said}"
Did that happen in the record, and could it turn somebody toward another way of doing what they do? Be generous about what it means to them, and strict about whether it happened. One line, nothing else:
[TURN: Happened="yes|no" What="one plain sentence, in the record's own words"]`;
  const reply = await loggedChat({ call_purpose: 'class_basis', prompt_builder: 'retrainService', character_id: character.id, campaign_id: character.campaign_id }, 'You are the Dungeon Master of a tabletop game with one player, looking over the record between sessions. You never invent.', [{ role: 'user', content: prompt }], 2, 'dm', 400, false, { purpose: 'class_basis', effort: 'low' }).catch(() => '');
  const f = commandsIn(reply, ['TURN'])[0]?.fields;
  return /^y/i.test(f?.happened || '') && groundedIn(plain(f.what), told) >= 0.5 ? plain(f.what) : null;
}
const spent = (characterId, npcId, level) => dbGet("SELECT 1 AS ok FROM retrains WHERE character_id = ? AND COALESCE(npc_id, 0) = ? AND level = ? AND fence = 'level'", [characterId, Number(npcId) || 0, level]);

/** May this one thing change now, and by which rule? { fence } or { error }. */
async function fenceFor({ character, npcId = null, name, level, restHour, kind, fresh, moment }) {
  if (level <= GRACE_LEVEL) return { fence: 'grace' };
  if (fresh) return { fence: 'new' };
  if (kind === 'subclass') {
    if (await restedInTown(character, restHour)) return { fence: 'town' };
    if (moment && await turned(character, name, moment)) return { fence: 'moment' };
    return no(`From level 5 on, ${name} turns to another way after a long rest in a town, or when something in the story changes them. ${moment ? 'Nothing on record bears that out yet.' : 'If something did, say what it was.'}`);
  }
  if (kind === 'feat') return no(`From level 5 on a feat stands once it has been played with.`);
  if (await spent(character.id, npcId, level)) return no(`${name} has changed one thing at level ${level} already. The next level brings another.`);
  return { fence: 'level' };
}

// ── The hero ───────────────────────────────────────────────────────────────
const holdsClass = (levels, spell) => levels.find((c) => canLearnSpell({ classId: classKey(c.class), level: Number(c.level), spellName: spell, subclass: c.subclass }).ok);
/** Something given by a feat goes with the feat, not by itself. */
const givenByFeat = (feats, name) => feats.find((f) => f?.choices && JSON.stringify(f.choices).toLowerCase().includes(JSON.stringify(String(name)).toLowerCase()));
const swapIn = (l, a, b) => l.map((x) => (same(x, a) ? (typeof x === 'string' ? b : { ...x, name: b }) : x));

function swapSpell(character, { kind, old, to }) {
  const cantrip = kind === 'cantrip';
  const levels = levelsOf(character);
  const known = list(character[cantrip ? 'known_cantrips' : 'known_spells']); const prepared = list(character.prepared_spells);
  const what = cantrip ? 'cantrip' : 'spell';
  const learner = cantrip ? null : learnerOf(levels);
  if (learner && !known.some((x) => same(x, old))) {
    const had = prepared.find((x) => same(x, old));
    if (!had) return no(`${old} is not a spell they know.`);
    if (!to || prepared.some((x) => same(x, to))) return no(to ? `They know ${to} already.` : 'Say which spell comes in its place.');
    const refusal = spellRefusal({ className: classKey(learner.class), classLevel: Number(learner.level), subclass: learner.subclass, name: to });
    if (refusal || isCantrip(to)) return no(`${to}: ${refusal || 'that is a cantrip'}`);
    return { set: { prepared_spells: JSON.stringify(swapIn(prepared, old, to)) }, pairs: [[nameOf(had), to]], from: nameOf(had), to };
  }
  if (!known.some((x) => same(x, old))) return no(!cantrip && prepared.some((x) => same(x, old)) ? `${old} is prepared, not learned: what is prepared changes with any long rest, on the sheet.` : `${old} is not a ${what} they know.`);
  const feat = givenByFeat(list(character.feats), old);
  if (feat) return no(`${old} came with ${nameOf(feat)}, and changes only with it.`);
  if (!to || known.some((x) => same(x, to))) return no(to ? `They know ${to} already.` : `Say which ${what} comes in its place.`);
  const from = holdsClass(levels, old) || levels[0];
  const refusal = spellRefusal({ className: classKey(from.class), classLevel: Number(from.level), subclass: from.subclass, name: to });
  if (refusal) return no(`${to}: ${refusal}`);
  if (isCantrip(to) !== cantrip) return no(`${to} is not a ${what}.`);
  return { set: { [cantrip ? 'known_cantrips' : 'known_spells']: JSON.stringify(swapIn(known, old, to)), ...(cantrip ? {} : { prepared_spells: JSON.stringify(swapIn(prepared, old, to)) }) }, pairs: [[nameOf(known.find((x) => same(x, old))), to]], from: nameOf(known.find((x) => same(x, old))), to };
}
function swapStyle(character, { old, to }) {
  const feats = list(character.feats);
  const at = feats.findIndex((f) => (f?.category === 'fighting_style' || getCatalogFeat(f?.key || f?.name)?.category === 'Fighting Style') && [f.key, f.name].some((n) => String(n || '').toLowerCase() === String(old).toLowerCase()));
  if (at < 0) return no(`${old} is not a Fighting Style they have.`);
  const picked = styleFeat(to, feats);
  if (picked.error) return picked;
  const had = nameOf(feats[at]);
  const { choices: _gone, ...rest } = feats[at];
  return { set: { feats: JSON.stringify(feats.map((f, i) => (i === at ? { ...rest, ...picked } : f))), ...(String(character.fighting_style || '').trim() ? { fighting_style: picked.name } : {}) }, pairs: [[had, picked.name]], from: had, to: picked.name };
}
function swapInvocation(character, { old, to }) {
  const held = parseInvocations(character.invocations);
  const warlock = levelsOf(character).find((c) => classKey(c.class) === 'warlock');
  if (!warlock) return no('Only a warlock has invocations.');
  const r = validateReplacement(old, to, { warlockLevel: Number(warlock.level), knownCantrips: character.known_cantrips, held });
  if (!r.ok) return no(`${r.errors[0][0].toUpperCase()}${r.errors[0].slice(1)}.`);
  const called = (i) => describeInvocations([i])[0]?.name || i.key;
  return { set: { invocations: JSON.stringify(r.next), pact: pactFromInvocations(r.next) ?? null }, pairs: [[called(r.removed), called(r.added)]], from: called(r.removed), to: called(r.added) };
}
/** Everything left able to hold every class it holds: an ability let go must not undo a second class. */
const stillAble = (levels, scores) => levels.length < 2 || levels.every((c) => !prerequisiteGaps({ scores, held: levels.filter((x) => x !== c), newClass: classKey(c.class) }).length);
/** The ability increase or feat of one level, made again. */
async function swapFeat(character, { level, choice, picks }) {
  const at = Number(level); const levels = levelsOf(character); const total = getTotalLevel(levels);
  const feats = list(character.feats);
  const row = picks.find((p) => p.level === at);
  const feat = feats.find((f) => Number(f?.acquiredAtLevel) === at && f.category !== 'fighting_style');
  const asi = feat ? null : row?.asi;
  if (!feat && !asi) return no(`There is no feat or ability increase on record from level ${at}.`);
  const scores = { ...(safeParse(character.ability_scores, {}) || {}) };
  const undo = feat ? (feat.abilityChoice ? { [feat.abilityChoice]: 1 } : {}) : asi;
  const conBefore = mod(scores.con);
  for (const [a, n] of Object.entries(undo)) scores[a] = Number(scores[a]) - Number(n);
  const kept = feats.filter((f) => f !== feat);
  const cantrips = feat ? list(character.known_cantrips).filter((c) => !grantedCantrips(feat.key, feat.choices).some((g) => same(g, c))) : list(character.known_cantrips);
  const bare = { ...character, ability_scores: JSON.stringify(scores), feats: JSON.stringify(kept), known_cantrips: JSON.stringify(cantrips) };
  const made = await makeAbilityChoice({ character: bare, classLevels: levels, choice, level: total, acquiredAt: at });
  if (made.error) return made;
  if (!stillAble(levels, made.scores)) return no('One of their classes asks for an ability this would take away.');
  const hp = (mod(scores.con) - conBefore) * total + made.hp;
  const say = (inc) => `work on ${Object.keys(inc).map((a) => ({ str: 'strength', dex: 'agility', con: 'toughness', int: 'learning', wis: 'judgment', cha: 'presence' }[a])).join(' and ')}`;
  const from = feat ? nameOf(feat) : say(asi); const to = made.feat || say(choice.increases);
  if (from === to && JSON.stringify(feat?.choices || null) === JSON.stringify(made.feats?.at(-1)?.choices || null) && (feat?.abilityChoice || null) === (made.feats?.at(-1)?.abilityChoice || null)) return no('That is what they have already.');
  const gone = feat ? grantedCantrips(feat.key, feat.choices).filter((c) => !cantrips.some((x) => same(x, c))) : [];
  return {
    set: { ability_scores: JSON.stringify(made.scores), feats: JSON.stringify(made.feats || kept), known_cantrips: JSON.stringify(withCantrips(cantrips, made.cantrips)), max_hp: Number(character.max_hp) + hp, current_hp: Math.max(1, Math.min(Number(character.current_hp) + hp, Number(character.max_hp) + hp)) },
    pairs: [...(feat ? [[from, to]] : []), ...pairUp(gone, made.cantrips, cantrips)], from, to, pick: { level: at, asi: choice.type === 'asi' ? choice.increases : null },
  };
}

/** Old names against new ones, in order; when the new run out, something else they really have. */
function pairUp(gone, come, held = [], last = 'their own skill') {
  const spare = [...come, ...held].map(nameOf).filter(Boolean);
  return gone.map((g, i) => [nameOf(g), nameOf(come[i] ?? spare[i % Math.max(1, spare.length)] ?? last)]).filter(([a, b]) => a && a !== b);
}
/** Everything that has the name of a way in it: itself, its features, what it always has ready, what it asked. */
function namesOfWay(className, name, level, stored) {
  const view = subclassLevelView({ className: classKey(className), name, level, stored, taking: true });
  const entry = getSubclass(classKey(className), name);
  const answers = Object.values(safeParse(stored, {}) || {}).flat().filter((x) => typeof x === 'string' && x.length > 2);
  return { features: (entry?.features || []).filter((f) => f.level <= level).map((f) => f.name), spells: view?.spells || [], answers };
}
function pairWays({ className, level, old, oldStored, to, toStored, held }) {
  const a = namesOfWay(className, old, level, oldStored); const b = namesOfWay(className, to, level, toStored);
  const left = (x, y) => x.filter((n) => !y.some((m) => same(m, n)));
  return [[old, to], ...pairUp(left(a.features, b.features), left(b.features, a.features), b.features), ...pairUp(left(a.spells, [...b.spells, ...held]), left(b.spells, a.spells), [...b.spells, ...held], 'magic'), ...pairUp(left(a.answers, b.answers), left(b.answers, a.answers), b.answers)];
}
const VESTIGE = /vestige/i;
/** What another way would leave of what is known, and what it teaches on top. */
function teaches(character, levels, className, name) {
  const key = classKey(className); const feats = list(character.feats);
  const after = levels.map((c) => (classKey(c.class) === key ? { ...c, subclass: name } : c));
  const level = Number(after.find((c) => classKey(c.class) === key).level);
  const old = getSubclass(key, levels.find((c) => classKey(c.class) === key).subclass);
  const stored = safeParse(character.subclass_choices_json, {}) || {};
  const gave = (grant) => (old?.choices || []).filter((c) => c.grants === grant).flatMap((c) => [stored[c.key]].flat().filter(Boolean));
  const learns = (n) => givenByFeat(feats, nameOf(n)) || after.some((c) => canLearnSpell({ classId: classKey(c.class), level: Number(c.level), spellName: nameOf(n), subclass: c.subclass }).ok);
  const cantrips = minus(list(character.known_cantrips), gave('cantrip')).filter(learns);
  const spells = key === 'wizard' ? list(character.known_spells) : list(character.known_spells).filter(learns);
  const prepared = list(character.prepared_spells).filter(learns);
  const held = learnsByLevel(key, name);
  const mine = (l) => l.filter((n) => !givenByFeat(feats, nameOf(n)) && canLearnSpell({ classId: key, level, spellName: nameOf(n), subclass: name }).ok).length;
  // Only a way that casts where the class alone does not brings any of its own.
  const owes = (fn, l) => ((fn(key, level, name) ?? 0) > (fn(key, level, null) ?? 0) ? Math.max(0, fn(key, level, name) - mine(l)) : 0);
  return { level, old, stored, gave, cantrips, spells, prepared, held, owed: { cantrips: owes(getCantripsKnown, cantrips), spells: key === 'wizard' ? 0 : owes(learnedBy, held ? prepared : spells) } };
}
/** Another way in the same class, with everything it asks. */
function swapSubclass(character, { className, to, answers, newCantrips, newSpells, savantSpells, story }) {
  const levels = levelsOf(character).map((c) => ({ ...c }));
  const own = levels.find((c) => classKey(c.class) === classKey(className || character.class));
  if (!own?.subclass) return no('They have not chosen a subclass there yet.');
  const key = classKey(own.class); const level = Number(own.level);
  const entry = getSubclass(key, to);
  const view = entry && subclassLevelView({ className: key, name: entry.name, level, taking: true });
  if (!entry || !view?.pcCreatable) return no(`${to || 'That'} is not a way open to a ${own.class}.`);
  if (entry.name === own.subclass) return no('That is their way already.');
  if (VESTIGE.test(entry.name) || VESTIGE.test(own.subclass)) return no('A vestige is somebody, and is not traded away. Take the levels back instead.');
  // What the old way gave goes with it.
  const { old, stored, gave, cantrips, spells, prepared, held, owed } = teaches(character, levels, own.class, entry.name);
  const skills = minus(list(character.skills), gave('skill')); const oldKeys = new Set((old?.choices || []).map((c) => c.key));
  own.subclass = entry.name;
  const wizard = key === 'wizard';
  const answered = answerChoices({ className: key, subclassName: entry.name, level, stored: null, skills, cantrips, taking: true }, answers);
  if (answered.errors.length) return no(answered.errors.join('; '), { asks: view });
  const taken = { cantrips: [].concat(newCantrips || []), spells: [].concat(newSpells || []) };
  for (const k of ['cantrips', 'spells']) {
    if (taken[k].length !== owed[k]) return no(`${entry.name} teaches ${owed[k]} new ${k}: choose ${owed[k] ? 'them' : 'none'}.`, { asks: view, owed });
    for (const n of taken[k]) { const r = spellRefusal({ className: key, classLevel: level, subclass: entry.name, name: n }); if (r) return no(`${n}: ${r}`); }
  }
  let free = [];
  const savant = wizard ? savantDue({ className: key, subclassName: entry.name, level: SUBCLASS_LEVELS[key] || 3, book: spells }) : null;
  if (savant && savantSpells?.length) {
    const r = validateSavantSpells({ spells: savantSpells, newClassLevel: SUBCLASS_LEVELS[key] || 3, subclass: entry.name, bookList: spells });
    if (!r.ok) return no(r.errors.join('; '));
    free = savantSpells;
  }
  const choices = { ...Object.fromEntries(Object.entries(stored).filter(([k]) => !oldKeys.has(k))), ...answered.next };
  const main = classKey(character.class) === key;
  const lines = String(character.subclass_origin_explanation || '').split('\n').filter((l) => l && !l.startsWith(`${old?.name || ''}: `));
  const words = plain(story).slice(0, 600);
  const nowCantrips = withCantrips(cantrips, [...answered.cantrips.add, ...taken.cantrips]);
  const nowSpells = [...spells, ...(held ? [] : taken.spells), ...free];
  const nowPrepared = [...prepared.filter((p) => !wizard || nowSpells.some((k) => same(k, p))), ...(held ? taken.spells : [])];
  const gone = (a, b) => a.filter((x) => !b.some((y) => same(x, y)));
  return {
    set: {
      class_levels: JSON.stringify(levels), ...(main ? { subclass: entry.name } : {}), subclass_choices_json: Object.keys(choices).length ? JSON.stringify(choices) : null, skills: JSON.stringify([...new Set([...skills, ...answered.skills])]),
      known_cantrips: JSON.stringify(nowCantrips), known_spells: JSON.stringify(nowSpells), prepared_spells: JSON.stringify(nowPrepared),
      subclass_origin_explanation: [...lines, words ? `${entry.name}: ${words}` : ''].filter(Boolean).join('\n') || null,
    },
    pairs: [...pairWays({ className: key, level, old: old?.name || '', oldStored: character.subclass_choices_json, to: entry.name, toStored: JSON.stringify(answered.next), held: [...nowSpells, ...nowPrepared] }),
      ...pairUp(gone([...list(character.known_spells), ...list(character.prepared_spells)], [...nowSpells, ...nowPrepared]), taken.spells, [...nowSpells, ...nowPrepared], 'magic'), ...pairUp(gone(list(character.known_cantrips), nowCantrips), taken.cantrips, nowCantrips, 'magic')],
    from: old?.name, to: entry.name,
  };
}

/** Everybody else who has the same thing, and keeps it. */
async function othersWith(characterId, pairs, but = null) {
  const out = [];
  const has = (row) => pairs.some(([a]) => JSON.stringify(row).toLowerCase().includes(a.toLowerCase()));
  for (const c of await dbAll('SELECT n.name, c.npc_id, c.companion_subclass, c.companion_class_levels, c.companion_feats, c.cantrips, c.spells_known, c.subclass_choices_json, c.companion_class FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ?', [characterId])) if (Number(c.npc_id) !== Number(but) && has(c)) out.push(c.name);
  if (but != null) { const h = await dbGet('SELECT name, nickname, class_levels, subclass, feats, known_spells, prepared_spells, known_cantrips, subclass_choices_json FROM characters WHERE id = ?', [characterId]); if (has(h)) out.push(h.name, ...(h.nickname ? [h.nickname] : [])); }
  return out;
}
const selves = (c) => [...new Set([c.name, c.nickname, c.first_name].filter(Boolean))];

/** Write the change and take the old out of everything, or neither. */
async function settle({ character, table = 'characters', rowId = character.id, set, pairs, kind, from, to, fence, level, npcId = null, self, isPlayer, also = null }) {
  const others = await othersWith(character.id, pairs, npcId);
  const tx = await db.transaction('write');
  try {
    const keys = Object.keys(set);
    await tx.execute({ sql: `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, args: [...keys.map((k) => set[k]), rowId] });
    if (also) await also(tx);
    const surfaces = await erase(tx, { characterId: character.id, campaignId: character.campaign_id, pairs, self, isPlayer, others });
    await tx.execute({ sql: 'INSERT INTO retrains (character_id, npc_id, kind, old_name, new_name, level, fence, surfaces_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: [character.id, npcId, kind, String(from), String(to), level, fence, JSON.stringify(surfaces)] });
    await tx.commit();
    return surfaces;
  } catch (e) { await tx.rollback(); throw e; }
}

/** What a pick was made of, kept in step with a change to it. */
async function pickFollows(characterId, picks, pairs, pick) {
  for (const p of picks) {
    let touched = false;
    const follow = (l) => (l || []).map((x) => { const to = typeof x === 'string' && pairs.find(([a]) => same(x, a)); if (!to) return x; touched = true; return to[1]; });
    for (const k of PICKED) { p.added[k] = follow(p.added?.[k]); if (p.removed?.[k]) p.removed[k] = follow(p.removed[k]); }
    // How they stood before that level is what taking it back returns to: the old choice is not kept there either.
    if (p.whole?.prepared_spells) p.whole.prepared_spells = JSON.stringify(follow(list(p.whole.prepared_spells)));
    if (pairs.some(([a]) => a === p.whole?.fighting_style)) { p.whole.fighting_style = pairs.find(([a]) => a === p.whole.fighting_style)[1]; touched = true; }
    const [was, is] = pairs[0] || [];
    if (was && p.levels?.some((c) => c.subclass === was)) {
      for (const c of p.levels) if (c.subclass === was) c.subclass = is;
      if (p.whole.subclass === was) p.whole.subclass = is;
      const now = await dbGet('SELECT subclass_choices_json, subclass_origin_explanation FROM characters WHERE id = ?', [characterId]);
      Object.assign(p.whole, now); touched = true;
    }
    if (was && p.subclass === was) { p.subclass = is; touched = true; }
    if (pick && p.level === pick.level) { p.asi = pick.asi; touched = true; }
    const { level, after: _a, ...rest } = p;
    if (touched) await dbRun('UPDATE level_picks SET picks_json = ? WHERE character_id = ? AND level = ?', [JSON.stringify(rest), characterId, level]);
  }
}

/**
 * One thing changed for another.
 * @param {object} ask { kind: 'spell'|'cantrip'|'style'|'invocation'|'subclass'|'feat', old, to, level?, choice?, class?, answers?, story?, moment? }
 */
export async function retrain(characterId, ask = {}) {
  const character = await heroById(characterId);
  if (!character) return no('There is no such hero.');
  if (character.is_dead) return no('The dead do not change.');
  if (await sessionInHand(characterId)) return no(BETWEEN_SESSIONS, { status: 409 });
  if (await openRebuild(characterId)) return no('Take the levels you took back first.', { status: 409 });
  const picks = await picksOf(characterId); const last = await lastSession(characterId);
  const { kind } = ask;
  const made = kind === 'spell' || kind === 'cantrip' ? swapSpell(character, ask)
    : kind === 'style' ? swapStyle(character, ask) : kind === 'invocation' ? swapInvocation(character, ask)
      : kind === 'feat' ? await swapFeat(character, { ...ask, picks }) : kind === 'subclass' ? swapSubclass(character, { ...ask, className: ask.class })
        : no('That is not something that can be changed.');
  if (made.error) return made;
  const level = getTotalLevel(levelsOf(character));
  const fresh = picks.some((p) => p.after === last && (kind === 'feat' ? p.level === Number(ask.level) : kind === 'subclass' ? p.subclass === made.from && !p.levels.some((c) => c.subclass === made.from) : PICKED.some((k) => (p.added?.[k] || []).some((x) => same(x, made.from) || same(x?.key ?? x, ask.old?.key ?? ask.old)))));
  const gate = await fenceFor({ character, name: character.nickname || character.name, level, restHour: character.last_long_rest_hour, kind, fresh, moment: ask.moment });
  if (gate.error) return gate;
  await settle({ character, ...made, kind, fence: gate.fence, level, self: selves(character), isPlayer: true });
  await pickFollows(characterId, picks, made.pairs, made.pick);
  return { character: await heroById(characterId), says: `${character.nickname || character.name} has ${made.to} now, and always did.` };
}

// ── Levels taken back ──────────────────────────────────────────────────────
export const openRebuild = async (characterId) => {
  const row = await dbGet("SELECT * FROM retrains WHERE character_id = ? AND state = 'open' ORDER BY id DESC LIMIT 1", [characterId]);
  return row ? { ...row, detail: safeParse(row.detail_json, {}) || {} } : null;
};
/** The die already rolled for a level that is being taken again, or null. */
export async function keptRoll(characterId, level, die) {
  const kept = (await openRebuild(characterId))?.detail.rolls?.[level];
  return kept && Number(kept.die) === Number(die) ? Number(kept.rolled) : null;
}
/** How far back they may go: { lowest, why }. */
async function howFar(character, picks, last) {
  const total = getTotalLevel(levelsOf(character));
  let lowest = total;
  for (const p of picks) {
    if (p.level !== lowest || !(total <= GRACE_LEVEL || p.after === last)) break;
    lowest = p.level - 1;
  }
  return lowest;
}
/** Take levels back to `to`. They are taken again on the level-up page before play goes on. */
export async function takeBack(characterId, to) {
  const character = await heroById(characterId);
  if (!character) return no('There is no such hero.');
  if (character.is_dead) return no('The dead do not change.');
  if (await sessionInHand(characterId)) return no(BETWEEN_SESSIONS, { status: 409 });
  if (await openRebuild(characterId)) return no('Those levels are being taken again already.', { status: 409 });
  const picks = await picksOf(characterId); const total = getTotalLevel(levelsOf(character));
  const lowest = await howFar(character, picks, await lastSession(characterId));
  if (!Number.isInteger(to) || to < 1 || to >= total) return no('Say which level to go back to.');
  if (to < lowest) return no(lowest === total ? (total > GRACE_LEVEL ? 'From level 5 on, only a level nobody has played with yet can be taken again.' : 'What was chosen on that level was not written down, so it cannot be taken again. One thing at a time can still change.') : `They can go back to level ${lowest}, and no further.`);
  const undone = picks.filter((p) => p.level > to); // newest first
  const row = { ...character };
  const gone = { subclass: [], feat: [], spell: [], cantrip: [], invocation: [], class: [] };
  const scores = safeParse(character.ability_scores, {}) || {};
  let hp = 0;
  for (const p of undone) {
    for (const k of LISTS) row[k] = JSON.stringify([...minus(list(row[k]), p.added[k] || []), ...(p.removed[k] || [])]);
    for (const [a, n] of Object.entries(p.scores)) scores[a] = Number(scores[a]) - Number(n);
    Object.assign(row, p.whole); row.class_levels = JSON.stringify(p.levels); hp += p.hp;
    gone.feat.push(...(p.added.feats || []).map(nameOf)); gone.spell.push(...[...(p.added.known_spells || []), ...(p.added.prepared_spells || [])].map(nameOf)); gone.cantrip.push(...(p.added.known_cantrips || []).map(nameOf));
    gone.invocation.push(...describeInvocations(p.added.invocations || []).map((i) => i.name));
    if (p.subclass && !p.levels.some((c) => c.subclass === p.subclass)) gone.subclass.push({ className: p.className, name: p.subclass, stored: character.subclass_choices_json, level: Number(levelsOf(character).find((c) => c.subclass === p.subclass)?.level) || 3 });
    if (!p.levels.some((c) => classKey(c.class) === classKey(p.className))) gone.class.push(p.className);
  }
  const levels = safeParse(row.class_levels, []);
  const detail = { back: total, rolls: Object.fromEntries(undone.map((p) => [p.level, { rolled: p.rolled, die: p.die }])), gone };
  const maxHp = Math.max(1, Number(character.max_hp) - hp);
  const tx = await db.transaction('write');
  try {
    const set = { ...Object.fromEntries([...LISTS, ...WHOLE, 'class_levels'].map((k) => [k, row[k] ?? null])), ability_scores: JSON.stringify(scores), level: to, max_hp: maxHp, current_hp: Math.min(Number(character.current_hp), maxHp), hit_dice: JSON.stringify(getHitDiceBreakdown(levels)), experience_to_next_level: getXPToNextLevel(to) };
    const keys = Object.keys(set);
    await tx.execute({ sql: `UPDATE characters SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, args: [...keys.map((k) => set[k]), characterId] });
    await tx.execute({ sql: 'DELETE FROM character_ancestry_feats WHERE character_id = ? AND selected_at_level > ?', args: [characterId, to] });
    await tx.execute({ sql: 'DELETE FROM character_theme_unlocks WHERE character_id = ? AND unlocked_at_level > ?', args: [characterId, to] });
    if (gone.subclass.some((s) => VESTIGE.test(s.name))) await tx.execute({ sql: 'DELETE FROM vestiges WHERE character_id = ?', args: [characterId] });
    // The reason stands with the class: a second one taken back can be taken again.
    for (const c of gone.class) await tx.execute({ sql: "UPDATE class_basis SET state = 'ready' WHERE character_id = ? AND npc_id IS NULL AND class_name = ? AND state = 'taken'", args: [characterId, classKey(c)] });
    await tx.execute({ sql: 'DELETE FROM level_picks WHERE character_id = ? AND level > ?', args: [characterId, to] });
    await tx.execute({ sql: "INSERT INTO retrains (character_id, kind, old_name, new_name, level, fence, state, detail_json) VALUES (?, 'levels', ?, ?, ?, ?, 'open', ?)", args: [characterId, `level ${total}`, `level ${to}`, total, total <= GRACE_LEVEL ? 'grace' : 'new', JSON.stringify(detail)] });
    await tx.commit();
  } catch (e) { await tx.rollback(); throw e; }
  return { character: await heroById(characterId), says: `${character.nickname || character.name} is level ${to} again. Take ${total - to === 1 ? 'that level' : 'those levels'} again before you play; the dice you rolled stand.` };
}
/** The levels are back where they were: the old choices go out of everything, each for what stands in its place. */
export async function finishRebuild(characterId) {
  const open = await openRebuild(characterId);
  if (!open) return null;
  const c = await heroById(characterId); const levels = levelsOf(c);
  if (getTotalLevel(levels) < Number(open.detail.back)) return null;
  const { gone } = open.detail;
  const picks = (await picksOf(characterId)).filter((p) => p.level <= open.detail.back).reverse();
  const come = (k) => picks.flatMap((p) => p.added[k] || []).map(nameOf);
  const left = (names, now) => names.filter((n) => !now.some((m) => same(n, m)));
  const now = { feat: list(c.feats).map(nameOf), spell: [...list(c.known_spells), ...list(c.prepared_spells)].map(nameOf), cantrip: list(c.known_cantrips).map(nameOf), inv: describeInvocations(parseInvocations(c.invocations)).map((i) => i.name) };
  const pairs = [
    ...gone.subclass.flatMap((s) => { const n = levels.find((x) => classKey(x.class) === classKey(s.className)) || levels[0]; return s.name === n.subclass ? [] : n.subclass ? pairWays({ className: s.className, level: s.level, old: s.name, oldStored: s.stored, to: n.subclass, toStored: c.subclass_choices_json, held: now.spell }) : [[s.name, n.class]]; }),
    ...gone.class.filter((x) => !levels.some((l) => classKey(l.class) === classKey(x))).map((x) => [x[0].toUpperCase() + x.slice(1).replace(/_/g, ' '), levels[0].class]),
    ...pairUp(left(gone.feat, now.feat), left(come('feats'), gone.feat), [], 'hard practice'),
    ...pairUp(left(gone.spell, now.spell), left([...come('known_spells'), ...come('prepared_spells')], gone.spell), now.spell, 'magic'),
    ...pairUp(left(gone.cantrip, now.cantrip), left(come('known_cantrips'), gone.cantrip), [...now.cantrip, ...now.spell], 'magic'),
    ...pairUp(left(gone.invocation, now.inv), left(now.inv, gone.invocation), now.inv, 'their pact'),
  ].filter(([a, b]) => a && b && a !== b);
  const others = await othersWith(characterId, pairs);
  const tx = await db.transaction('write');
  try {
    const surfaces = pairs.length ? await erase(tx, { characterId, campaignId: c.campaign_id, pairs, self: selves(c), isPlayer: true, others }) : {};
    await tx.execute({ sql: "UPDATE retrains SET state = 'done', surfaces_json = ?, detail_json = ? WHERE id = ?", args: [JSON.stringify(surfaces), JSON.stringify({ ...open.detail, pairs }), open.id] });
    await tx.commit();
    return { pairs, ...surfaces };
  } catch (e) { await tx.rollback(); throw e; }
}

// ── What stands between a hero and play ────────────────────────────────────
/** Levels that have to be taken before the next session: a rebuild not finished, or an heir not grown yet. null when none. */
export async function levelsOwed(characterId) {
  const c = await dbGet('SELECT id, name, nickname, level, class, class_levels, subclass, heir_level FROM characters WHERE id = ?', [characterId]);
  if (!c) return null;
  const at = getTotalLevel(levelsOf(c));
  const to = Math.max(Number((await openRebuild(characterId))?.detail.back) || 0, await lastSession(characterId) ? 0 : Number(c.heir_level) || 0);
  return at < to ? { at, to, says: `${c.nickname || c.name} is level ${at} and begins at level ${to}. Take ${to - at === 1 ? 'that level' : `those ${to - at} levels`} first.` } : null;
}

/** For the page before a session: what could change now, and by which rule. */
export async function retrainView(characterId) {
  const c = await heroById(characterId);
  if (!c) return null;
  const levels = levelsOf(c); const total = getTotalLevel(levels);
  const picks = await picksOf(characterId); const last = await lastSession(characterId);
  const feats = list(c.feats);
  const grace = total <= GRACE_LEVEL;
  const fresh = (name) => picks.some((p) => p.after === last && PICKED.some((k) => (p.added?.[k] || []).some((x) => same(x, name))));
  const minor = !grace && !(await spent(characterId, null, total));
  const may = (name) => grace || minor || fresh(name);
  const spellOwner = (n) => holdsClass(levels, n);
  const learned = (names, kind) => names.filter((n) => !givenByFeat(feats, n) && spellOwner(n)).map((n) => ({ kind, name: nameOf(n), may: may(n), class: classKey(spellOwner(n).class), classLevel: Number(spellOwner(n).level), subclass: spellOwner(n).subclass || null }));
  const styles = feats.filter((f) => f?.category === 'fighting_style' || getCatalogFeat(f?.key || f?.name)?.category === 'Fighting Style').map((f) => ({ kind: 'style', name: nameOf(f), may: may(f) }));
  const atLevel = [...new Set([...feats.filter((f) => f?.category !== 'fighting_style' && Number(f?.acquiredAtLevel) >= 1 && getCatalogFeat(f.key || f.name)?.category !== 'Fighting Style').map((f) => Number(f.acquiredAtLevel)), ...picks.filter((p) => p.asi).map((p) => p.level)])].sort((a, b) => a - b);
  return {
    open: !(await sessionInHand(characterId)), grace, level: total, minor, owed: await levelsOwed(characterId),
    rule: grace ? 'Until level 5 you can change what you have chosen: it will be as if it had always been so.' : minor ? `One spell, cantrip, invocation or fighting style can change at level ${total}. Anything you picked and have not played with yet can change too.` : `One thing has changed at level ${total} already. The next level brings another. Anything you picked and have not played with yet can still change.`,
    back: await howFar(c, picks, last) < total ? { from: total, to: await howFar(c, picks, last) } : null,
    things: [...learned(list(c.known_spells), 'spell'), ...(learnerOf(levels) ? list(c.prepared_spells).filter((n) => !list(c.known_spells).some((k) => same(k, n))).map((n) => { const o = learnerOf(levels); return { kind: 'spell', name: nameOf(n), may: may(n), class: classKey(o.class), classLevel: Number(o.level), subclass: o.subclass || null }; }) : []), ...learned(list(c.known_cantrips), 'cantrip'), ...styles, ...describeInvocations(parseInvocations(c.invocations)).map((i) => ({ kind: 'invocation', name: i.name, key: i.key, choice: i.choice ?? null, may: may(i.key) }))],
    feats: atLevel.map((l) => ({ level: l, name: nameOf(feats.find((f) => Number(f?.acquiredAtLevel) === l && f.category !== 'fighting_style')) || 'Ability increase', may: grace || picks.some((p) => p.level === l && p.after === last) })),
    subclasses: levels.filter((x) => x.subclass && !VESTIGE.test(x.subclass)).map((x) => ({
      class: x.class, classLevel: Number(x.level), name: x.subclass, may: grace || unplayedWay(picks, last, x.subclass), needsMoment: !grace && !unplayedWay(picks, last, x.subclass),
      options: listSubclasses(classKey(x.class)).filter((s) => s.pcCreatable && s.name !== x.subclass && !VESTIGE.test(s.name)).map((s) => ({ ...subclassLevelView({ className: classKey(x.class), name: s.name, level: Number(x.level), taking: true }), teaches: teaches(c, levels, x.class, s.name).owed })),
    })),
  };
}
const unplayedWay = (picks, last, name) => picks.some((p) => p.after === last && p.subclass === name && !p.levels.some((c) => c.subclass === name));

// ── A companion, by their own choice ───────────────────────────────────────
/**
 * The player's character talks to one of them about changing something. They decide: one question to the DM, in
 * their shoes. What they decide is judged by the same rules as the hero's.
 */
export async function companionRetrain(characterId, companionId, words) {
  const hero = await heroById(characterId);
  const c = await dbGet("SELECT c.*, n.name, n.nickname, n.occupation, n.personality_trait_1, n.personality_trait_2 FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ? AND c.recruited_by_character_id = ? AND c.status = 'active'", [companionId, characterId]);
  if (!hero || !c) return no('They are not in your company.');
  if (await sessionInHand(characterId)) return no(BETWEEN_SESSIONS, { status: 409 });
  const said = plain(words).slice(0, 600);
  if (said.length < 8) return no(`Say what you would tell ${c.name}.`);
  const levels = safeParse(c.companion_class_levels, null) || [{ class: c.companion_class, level: c.companion_level, subclass: c.companion_subclass }];
  const own = levels[0]; const key = classKey(own.class); const level = getTotalLevel(levels);
  const cantrips = list(c.cantrips); const spells = list(c.spells_known);
  const ways = listSubclasses(key).filter((s) => s.pcCreatable && !VESTIGE.test(s.name) && s.name !== own.subclass).map((s) => s.name);
  const shown = !!c.subclass_shown;
  const prompt = `${c.name}, a ${own.class}, travels with ${hero.name}. ${[c.occupation && `Before the road: ${c.occupation}.`, c.personality_trait_1, c.personality_trait_2, c.subclass_seed && `What their way grew out of: ${c.subclass_seed}.`].filter(Boolean).join(' ')}
Their way: ${own.subclass || 'none yet'}. Spells: ${spells.map(nameOf).join(', ') || 'none'}. Cantrips: ${cantrips.map(nameOf).join(', ') || 'none'}.
Other ways open to a ${own.class}: ${ways.join(', ')}.

Between sessions ${hero.name} says to them: "${said}"

Decide AS ${c.name}, from who they are. They may agree, choose something else, or stay as they are; it is their life and nobody else's. Change one thing at most, and only something in the lists above. One line, nothing else:
[RETHINK: Kind="way|spell|cantrip|nothing" Old="the thing let go" New="the thing instead" Why="one sentence, from their own life, naming neither a level nor a rule"]`;
  const reply = await loggedChat({ call_purpose: 'companion_retrain', prompt_builder: 'retrainService', character_id: characterId, campaign_id: hero.campaign_id }, 'You are the Dungeon Master of a tabletop game with one player. Between sessions you decide for the people who travel with the player\'s character, each as themselves.', [{ role: 'user', content: prompt }], 2, 'dm', 500, false, { purpose: 'companion_retrain', effort: 'low' });
  const f = commandsIn(reply, ['RETHINK'])[0]?.fields || {};
  const stays = { changed: false, says: `${c.name} thinks about it, and stays as they are.` };
  const why = plain(f.why);
  const kind = { way: 'subclass', spell: 'spell', cantrip: 'cantrip' }[String(f.kind || '').toLowerCase()];
  if (!kind) return { ...stays, says: `${stays.says}${why && !hiddenIn(why, own.subclass, shown) ? ` ${why}` : ''}` };
  let set; let pairs; let from; let to;
  if (kind === 'subclass') {
    to = ways.find((w) => w.toLowerCase() === String(f.new || '').toLowerCase()); from = own.subclass;
    if (!to || !from) return stays;
    const { answerForThem } = await import('./companionLevelService.js');
    const stored = safeParse(c.subclass_choices_json, {}) || {}; const old = getSubclass(key, from);
    const gave = (g) => (old?.choices || []).filter((q) => q.grants === g).flatMap((q) => [stored[q.key]].flat().filter(Boolean));
    const skills = minus(list(c.skill_proficiencies), gave('skill')); const left = minus(cantrips, gave('cantrip'));
    const got = answerForThem({ className: own.class, subclassName: to, level: Number(own.level), skills, cantrips: left, person: c });
    own.subclass = to;
    set = { companion_subclass: to, companion_class_levels: JSON.stringify(levels), subclass_choices_json: Object.keys(got.choices).length ? JSON.stringify(got.choices) : null, skill_proficiencies: JSON.stringify([...skills, ...got.skills]), cantrips: JSON.stringify([...left, ...got.cantrips]) };
    pairs = pairWays({ className: key, level: Number(own.level), old: from, oldStored: c.subclass_choices_json, to, toStored: JSON.stringify(got.choices), held: spells });
  } else {
    const l = kind === 'cantrip' ? cantrips : spells;
    const had = l.find((x) => same(x, f.old));
    const r = f.new && canLearnSpell({ classId: key, level: Number(own.level), spellName: f.new, subclass: own.subclass });
    if (!had || !r?.ok || l.some((x) => same(x, f.new)) || isCantrip(f.new) !== (kind === 'cantrip')) return stays;
    from = nameOf(had); to = String(f.new).trim();
    set = { [kind === 'cantrip' ? 'cantrips' : 'spells_known']: JSON.stringify(swapIn(l, from, to)) }; pairs = [[from, to]];
  }
  const gate = await fenceFor({ character: hero, npcId: c.npc_id, name: c.name, level, restHour: c.last_long_rest_hour, kind, fresh: false, moment: kind === 'subclass' ? said : null });
  if (gate.error) return { changed: false, says: kind === 'subclass' && !shown ? `${c.name} is of a mind to change something, and it will have to wait: for a long rest in a town, or for something that changes them.` : gate.error };
  await settle({ character: hero, table: 'companions', rowId: c.id, set, pairs, kind, from, to, fence: gate.fence, level, npcId: Number(c.npc_id), self: selves(c), isPlayer: false });
  // What the player has not seen yet stays unseen: their page, and this answer, name nothing.
  const names = kind !== 'subclass' || shown;
  return { changed: true, says: names ? `${c.name} listens, and it is ${to} from now on, and always was.${why && !why.toLowerCase().includes(from.toLowerCase()) ? ` ${why}` : ''}` : `${c.name} listens, and something settles in them. You will see it when it matters.` };
}
const hiddenIn = (text, way, shown) => !shown && !!way && text.toLowerCase().includes(way.toLowerCase());

export default { retrain, takeBack, finishRebuild, keepPicks, keptRoll, levelsOwed, retrainView, companionRetrain };

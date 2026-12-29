/**
 * How somebody in the company grows (companions-systems-review CQ1, Zach 2026-12-28): by their own choice.
 * Nobody picks for them. The player's character may say in talk what they would do in their place; it is
 * written down as said, and weighs with somebody as much as the player does. They may do otherwise.
 *
 *   When     between sessions, once the experience is theirs (EQ3), one level at a time
 *   What     the subclass and what it asks, the ability or a feat (never both), now and then another trade, by the
 *            same two rules as the player's: the abilities for it, and something in their story that leads there.
 *            Hit points are the book's fixed number: no die is rolled for anybody
 *   Their way  a subclass grows out of what is on record of them (`subclass_seed`). The player sees it in play
 *            before any page says it (level-up-systems-review LQ4): `subclass_shown`
 *   Why      a reason of theirs, on record beside the choice, that names the advice they took or left
 *   Telling  the DM tells it in play, in their own voice, once. After that their sheet says it too
 *
 * The weight of advice is a DEFAULT AWAITING ZACH. How a level works is levelProgression's, as it was.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { pick } from '../utils/rng.js';
import { registerHandler } from './markerPipeline.js';
import { ASI_LEVELS, HIT_DICE, SUBCLASS_LEVELS, getTotalLevel, getXPForLevel } from '../config/levelProgression.js';
import { getArchetype } from '../data/companionArchetypes.js';
import { getSubclass, listSubclasses } from './subclassService.js';
import { PERSON_ROLES } from './campaignBuilder/catalogs.js';
import { abilityPriorities, generateAbilityScores, isFlatSheet } from './companionSheetService.js';
import { computeCompanionProgressionDecisions, ensureCompanionProgressionInitialized } from './progressionCompanionService.js';
import { loadSpeciesActor } from './speciesTraitService.js';
import { speciesHpPerLevel } from './speciesMagicService.js';
import { earnedLevel } from './xpService.js';
import { stripMarkers } from './markerStrip.js';
import { restsOn } from './socialCheckService.js';
import { groundedIn } from './heroStoryService.js';
import { classKey, prerequisiteGaps } from '../config/multiclassRules.js';
import { basisOf, basisTaken, teacherFor, writeBasis } from './classBasisService.js';
import { choicesDue } from './subclassChoiceService.js';
import { checkCatalogFeatPick, listCatalogFeats } from '../data/featCatalog.js';
import { asksForPicks } from './magicFeatService.js';
import { words } from './factIntakeService.js';
import { cfgOf, clean, companyOf, heroOf, no, personNamed, regardOf, saidLately, setCfg, today } from './companyRecordService.js';

/** What the player's word is worth to somebody, against their own bent (0 to 3). */
export const WEIGHT = { devoted: 5, allied: 4, friendly: 3, neutral: 1, unfriendly: 0, hostile: 0, nemesis: 0 };
const mod = (n) => Math.floor((Number(n) - 10) / 2);
const ABILITY = { str: 'strength', dex: 'quickness', con: 'toughness', int: 'learning', wis: 'judgment', cha: 'presence' };
const SKILL_NAMES = new Set(['acrobatics', 'animal handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight of hand', 'stealth', 'survival']);
const MEANS = {
  str: /\b(?:strength|stronger|strong|muscle|lift|hit harder)\b/i, dex: /\b(?:dexterity|quick\w*|agil\w+|nimble|faster|reflex\w*|aim)\b/i, con: /\b(?:constitution|tough\w*|endur\w+|stamina|hardy|sturd\w+)\b/i,
  int: /\b(?:intelligence|stud(?:y|ies|ying)|learn(?:ing)?|books?|clever\w*|scholar\w*)\b/i, wis: /\b(?:wisdom|judgment|judgement|watchful|perceptive|instinct\w*|faith)\b/i, cha: /\b(?:charisma|presence|charm|persua\w+|leadership|speak(?:ing)?)\b/i,
};

export const classLevelsOf = (c) => {
  const own = safeParse(c.companion_class_levels, null);
  if (Array.isArray(own) && own.length) return own.map((x) => ({ ...x }));
  return c.companion_class ? [{ class: c.companion_class, level: Number(c.companion_level) || 1, subclass: c.companion_subclass || null }] : [];
};
/** How many of the words of a name and its description a text has. */
const speaksOf = (text, option) => { const t = words(text); return [...words(option.name)].filter((w) => t.has(w)).length * 3 + [...words(option.description || '')].filter((w) => t.has(w)).length; };

/** Which way they go: { subclass, advised, heeded, bent }. Pure but for the draw between equals. */
export function chooseSubclass({ options, person, advice, regard, draw = (list) => pick(list, 'which way they go') }) {
  if (!options.length) return null;
  const about = [person.occupation, person.personality_trait_1, person.personality_trait_2, person.goal].filter(Boolean).join(' ');
  const top = Math.max(...options.map((o) => speaksOf(about, o)));
  const said = advice ? Math.max(...options.map((o) => speaksOf(advice, o))) : 0;
  const scored = options.map((o) => ({ o, bent: top ? Math.round((speaksOf(about, o) / top) * 3) : 0, advised: said >= 2 && speaksOf(advice, o) === said }));
  const worth = (s) => s.bent + (s.advised ? WEIGHT[regard] ?? 1 : 0);
  const best = Math.max(...scored.map(worth));
  const one = draw(scored.filter((s) => worth(s) === best));
  return { subclass: one.o.name, advised: scored.some((s) => s.advised), heeded: one.advised, bent: one.bent };
}
/** What they work at: { increases, ability, advised, heeded }. Pure. */
export function chooseAbility({ scores, priorities, advice, regard }) {
  const named = advice ? priorities.find((a) => MEANS[a].test(advice)) : null;
  const own = priorities[0];
  const heeded = !!named && (named === own || (WEIGHT[regard] ?? 1) > priorities.indexOf(named));
  const ability = heeded ? named : own;
  // Two odd scores among what matters to them both come up; else all of it goes into one.
  const second = priorities.slice(0, 3).find((a) => a !== ability && Number(scores[a]) % 2 === 1);
  return { ability, advised: !!named, heeded, increases: Number(scores[ability]) % 2 === 1 && second ? { [ability]: 1, [second]: 1 } : { [ability]: 2 } };
}
/** Another trade beside their own: only when it was put to them by somebody they listen to, and they have the gift for it. Pure. */
export function chooseClass({ own, scores, advice, regard, held = [] }) {
  const named = advice ? Object.keys(HIT_DICE).find((k) => k !== String(own).toLowerCase() && new RegExp(`\\b${k}s?\\b`, 'i').test(advice)) : null;
  if (!named) return { className: own, advised: false, heeded: false };
  // The book's own rule, the same as the player's: the new class and every one they have (LQ3).
  const heeded = (WEIGHT[regard] ?? 1) >= WEIGHT.friendly && !prerequisiteGaps({ scores, held: held.length ? held : [own], newClass: named }).length;
  return { className: heeded ? named[0].toUpperCase() + named.slice(1) : own, advised: true, heeded };
}
/** A feat in place of the ability: only one put to them by name, that they may take and that asks nothing further. Pure. */
export function chooseFeat({ advice, regard, scores, level, held = [] }) {
  const text = String(advice || '').toLowerCase();
  const named = text && listCatalogFeats().find((f) => f.name.length > 4 && f.key !== 'ability_score_improvement' && new RegExp(`\\b${f.name.toLowerCase().replace(/[^a-z0-9 ]/g, '.')}\\b`).test(text) && /\bfeat|learn|train|practi[sc]e|take up|study|work on/.test(text));
  if (!named || (WEIGHT[regard] ?? 1) < WEIGHT.friendly || asksForPicks(named.key) || named.category === 'Fighting Style') return null;
  const own = Object.keys(scores).sort((a, b) => scores[b] - scores[a]);
  const from = [named.abilityIncrease?.choice, named.abilityIncrease?.ability].flat().filter(Boolean);
  const verdict = checkCatalogFeatPick(named, { level, scores, heldFeats: held, abilityChoice: from.length > 1 ? own.find((a) => from.includes(a)) : undefined });
  return verdict.error ? null : { feat: named.name, ability: verdict.abilityChoice };
}
/** What their way asks of them, answered as they would: { choices, skills, cantrips }. What speaks of them first. */
export function answerForThem({ className, subclassName, level, stored = null, skills = [], cantrips = [], person = {}, draw = (list) => pick(list, 'what their way asks of them') }) {
  let choices = safeParse(stored, {}) || {};
  const gained = { skills: [], cantrips: [] };
  const about = [person.occupation, person.personality_trait_1, person.personality_trait_2, person.goal].filter(Boolean).join(' ');
  for (let l = 1; l <= level; l++) {
    for (const q of choicesDue({ className, subclassName, level: l, stored: JSON.stringify(choices), skills: [...skills, ...gained.skills], cantrips: [...cantrips, ...gained.cantrips], taking: l === (SUBCLASS_LEVELS[classKey(className)] || 3) })) {
      const picks = [...q.held];
      while (picks.length < q.count) {
        const left = q.options.filter((o) => !picks.includes(o.name));
        if (!left.length) break;
        const first = left.filter((o) => q.first.includes(o.name));
        const pool = first.length ? first : left;
        const top = Math.max(...pool.map((o) => speaksOf(about, { name: o.name, description: o.note })));
        picks.push(draw(pool.filter((o) => speaksOf(about, { name: o.name, description: o.note }) === top)).name);
      }
      const fresh = picks.filter((x) => !q.held.includes(x));
      const def = getSubclass(className, subclassName)?.choices?.find((c) => c.key === q.key);
      if (def?.grants === 'cantrip') gained.cantrips.push(...fresh);
      else if (def?.grants === 'skill' || fresh.every((x) => SKILL_NAMES.has(x.toLowerCase()))) gained.skills.push(...fresh);
      choices = { ...choices, [q.key]: q.count > 1 ? picks : picks[0] ?? null };
    }
  }
  return { choices, ...gained };
}

async function apply(id, c, { classLevels, scores, hpGain, level }) {
  const primary = classLevels[0];
  await dbRun(`UPDATE companions SET companion_class = ?, companion_subclass = ?, companion_class_levels = ?, companion_level = ?, companion_max_hp = companion_max_hp + ?,
      companion_current_hp = CASE WHEN companion_current_hp > 0 THEN companion_current_hp + ? ELSE companion_current_hp END, companion_ability_scores = ? WHERE id = ?`,
  [primary.class, primary.subclass || null, JSON.stringify(classLevels), level, hpGain, hpGain, JSON.stringify(scores), id]);
  await ensureCompanionProgressionInitialized(id);
  const next = await computeCompanionProgressionDecisions(id, level);
  if (next.theme_tier_unlock) {
    const u = next.theme_tier_unlock;
    await dbRun('INSERT OR REPLACE INTO companion_theme_unlocks (companion_id, theme_id, tier, tier_ability_id, unlocked_at_level, narrative_delivery) VALUES (?, ?, ?, ?, ?, ?)', [id, u.theme_id, u.tier, u.tier_ability_id, level, 'Came with the level they took.']);
  }
  if (next.ancestry_feat_auto_pick) {
    const f = next.ancestry_feat_auto_pick;
    await dbRun('INSERT OR REPLACE INTO companion_ancestry_feats (companion_id, feat_id, tier, selected_at_level, narrative_delivery) VALUES (?, ?, ?, ?, ?)', [id, f.feat_id, f.tier, level, 'Came with the level they took.']);
  }
  return next;
}

/** Somebody who has travelled without a class takes up the one their trade makes them, at the level that is theirs. */
export async function takeUpClass(companionId) {
  const c = await dbGet('SELECT * FROM companions WHERE id = ?', [companionId]);
  if (!c || c.progression_type === 'class_based') return null;
  const npc = await dbGet('SELECT * FROM npcs WHERE id = ?', [c.npc_id]);
  const { classFor } = await import('./recruitmentService.js');
  const { joiningLevel } = await import('./experienceLogService.js');
  const className = await classFor(npc);
  const own = safeParse(npc.ability_scores, null);
  const scores = own && !isFlatSheet(own) ? own : generateAbilityScores(className, getArchetype(className, npc.archetype_key));
  const hero = await heroOf(c.recruited_by_character_id);
  const level = Number(c.companion_experience) > 0 ? earnedLevel(c.companion_experience) : joiningLevel(hero?.level);
  const die = HIT_DICE[className.toLowerCase()] || 8;
  const hp = Math.max(1, die + mod(scores.con) + (level - 1) * (Math.floor(die / 2) + 1 + mod(scores.con))) + speciesHpPerLevel(await loadSpeciesActor('companion', companionId)) * level;
  await dbRun(`UPDATE companions SET progression_type = 'class_based', companion_class = ?, companion_level = ?, companion_max_hp = ?, companion_current_hp = ?, companion_ability_scores = ?, companion_class_levels = ?,
      companion_experience = MAX(COALESCE(companion_experience, 0), ?) WHERE id = ?`, [className, level, hp, hp, JSON.stringify(scores), JSON.stringify([{ class: className, level, subclass: null }]), getXPForLevel(level), companionId]);
  return className;
}

/** What somebody did for a living. A part in the chapter ("rival", "guide") is not a living. */
const tradeOf = (p) => (p.occupation && !PERSON_ROLES.includes(String(p.occupation).trim().toLowerCase().replace(/\s+/g, '_')) ? clean(p.occupation, 60).toLowerCase() : '');
const optionsFor = (className) => listSubclasses(className).filter((s) => s.pcCreatable);
const reasonFor = ({ heeded, advised, advice, person, what }) => {
  const trait = clean(person.personality_trait_1, 60).toLowerCase();
  const own = tradeOf(person) ? `it follows from what they were before the road: ${tradeOf(person)}` : trait ? `it is how they are made: ${trait}` : 'it is what the road has been making of them';
  if (heeded) return `the player told them "${clean(advice, 140)}", and it stayed with them`;
  return advised ? `they thought about what the player said ("${clean(advice, 140)}") and went their own way, because ${own}` : `${what ? `${what}: ` : ''}${own}`;
};

/** One level, chosen by them. Returns the row on record, or null. */
export async function takeLevel(companionId, { sessionId = null, draw } = {}) {
  const c = await dbGet('SELECT c.*, n.name, n.occupation, n.personality_trait_1, n.personality_trait_2 FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]);
  if (!c || c.progression_type !== 'class_based') return null;
  const classLevels = classLevelsOf(c);
  const from = getTotalLevel(classLevels);
  if (!classLevels.length || from >= 20 || earnedLevel(c.companion_experience) <= from) return null;
  const heroId = Number(c.recruited_by_character_id); const npcId = Number(c.npc_id);
  const said = await dbAll("SELECT id, advice FROM companion_advice WHERE character_id = ? AND npc_id = ? AND state = 'open' ORDER BY id DESC", [heroId, npcId]);
  const advice = said.map((s) => s.advice).join('. ');
  const regard = (await regardOf(heroId, npcId)).label;
  const goal = (await dbGet("SELECT goal FROM companion_goals WHERE character_id = ? AND npc_id = ? AND state IN ('open', 'blocked') ORDER BY id DESC LIMIT 1", [heroId, npcId]))?.goal;
  const person = { ...c, goal };
  let scores = safeParse(c.companion_ability_scores, null);
  if (!scores || isFlatSheet(scores)) scores = generateAbilityScores(c.companion_class, getArchetype(c.companion_class, c.archetype_key));
  const waited = await dbGet("SELECT class_name FROM class_basis WHERE character_id = ? AND npc_id = ? AND state = 'ready' ORDER BY id LIMIT 1", [heroId, npcId]);
  const trade = waited && !prerequisiteGaps({ scores, held: classLevels, newClass: waited.class_name }).length && !classLevels.some((x) => classKey(x.class) === waited.class_name)
    ? { className: waited.class_name[0].toUpperCase() + waited.class_name.slice(1), advised: true, heeded: true } : chooseClass({ own: classLevels[0].class, scores, advice, regard, held: classLevels });
  // Willing and able is not enough: something in their story has to lead there. If nothing does, it waits, and a chance comes up in play.
  if (trade.heeded && !(await leadsThere(heroId, c, trade.className, said[0]?.advice))) { trade.className = classLevels[0].class; trade.advised = false; trade.heeded = false; }
  let entry = classLevels.find((x) => x.class.toLowerCase() === trade.className.toLowerCase());
  if (!entry) { entry = { class: trade.className, level: 0, subclass: null }; classLevels.push(entry); }
  entry.level += 1;
  const key = entry.class.toLowerCase();
  const choice = { class: entry.class, classLevel: entry.level };
  let heeded = trade.advised ? trade.heeded : null;
  let what = '';
  if (!entry.subclass && entry.level >= (SUBCLASS_LEVELS[key] || 3)) {
    const way = chooseSubclass({ options: optionsFor(key), person, advice, regard, ...(draw ? { draw } : {}) });
    if (way) { entry.subclass = way.subclass; choice.subclass = way.subclass; what = way.subclass; if (way.advised) heeded = way.heeded; }
  }
  if (entry.level === 1 && classLevels.length > 1) await basisTaken(heroId, entry.class, npcId);
  const die = HIT_DICE[key] || 8;
  let hpGain = Math.max(1, Math.floor(die / 2) + 1 + mod(scores.con)) + speciesHpPerLevel(await loadSpeciesActor('companion', companionId));
  if ((ASI_LEVELS[key] || ASI_LEVELS.default || [4, 8, 12, 16, 19]).includes(entry.level)) {
    const heldFeats = safeParse(c.companion_feats, []) || [];
    const feat = chooseFeat({ advice, regard, scores, level: from + 1, held: heldFeats });
    const work = feat ? { increases: feat.ability ? { [feat.ability]: 1 } : {}, advised: true, heeded: true } : chooseAbility({ scores, priorities: abilityPriorities(entry.class, getArchetype(entry.class, c.archetype_key)), advice, regard });
    const before = mod(scores.con);
    for (const [a, n] of Object.entries(work.increases)) scores[a] = (Number(scores[a]) || 10) + n;
    // Toughness counts for every level they have.
    hpGain += (mod(scores.con) - before) * (from + 1);
    if (feat) {
      choice.feat = feat.feat;
      await dbRun('UPDATE companions SET companion_feats = ? WHERE id = ?', [JSON.stringify([...heldFeats, feat.feat]), companionId]);
    } else choice.abilities = Object.keys(work.increases).map((a) => ABILITY[a]);
    choice.increases = work.increases;
    if (work.advised) heeded = work.heeded;
    what ||= choice.feat || choice.abilities.join(' and ');
  }
  const next = await apply(companionId, c, { classLevels, scores, hpGain, level: from + 1 });
  if (classLevels[0].subclass) await settleWay(companionId, { fresh: choice.subclass === classLevels[0].subclass });
  if (next.theme_tier_unlock) choice.gained = [next.theme_tier_unlock.ability_name];
  if (next.ancestry_feat_auto_pick) choice.gained = [...(choice.gained || []), next.ancestry_feat_auto_pick.feat_name];
  const reason = reasonFor({ heeded: !!heeded, advised: heeded !== null, advice: said[0]?.advice, person, what });
  const id = Number((await dbRun(`INSERT INTO companion_level_choices (campaign_id, character_id, companion_id, npc_id, from_level, to_level, choice_json, reason, advice, heeded, session_id, game_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [(await heroOf(heroId))?.campaign_id ?? null, heroId, companionId, npcId, from, from + 1, JSON.stringify(choice), reason, advice || null, heeded === null ? null : heeded ? 1 : 0, sessionId, await today((await heroOf(heroId))?.campaign_id)])).lastInsertRowid);
  // It was about this, or about nothing that came up yet: what was weighed is done with.
  if (heeded !== null) await dbRun("UPDATE companion_advice SET state = 'weighed' WHERE character_id = ? AND npc_id = ? AND state = 'open'", [heroId, npcId]);
  return { id, companionId, npcId, name: c.name, from, to: from + 1, choice, reason, heeded, hpGain };
}

/** A way of their own for somebody whose level has one and who has none yet: when they join above it. */
export async function settleSubclass(companionId) {
  const c = await dbGet('SELECT c.*, n.occupation, n.personality_trait_1, n.personality_trait_2 FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]);
  const levels = classLevelsOf(c || {});
  if (!levels.length || levels[0].subclass || levels[0].level < (SUBCLASS_LEVELS[levels[0].class.toLowerCase()] || 3)) return null;
  const way = chooseSubclass({ options: optionsFor(levels[0].class), person: c, advice: '', regard: 'neutral' });
  if (!way) return null;
  levels[0].subclass = way.subclass;
  await dbRun('UPDATE companions SET companion_subclass = ?, companion_class_levels = ? WHERE id = ?', [way.subclass, JSON.stringify(levels), companionId]);
  await settleWay(companionId, { fresh: true });
  return way.subclass;
}

/** What of their life their way grows out of, from the record and nowhere else. Never the player's to read. */
async function seedOf(c) {
  const story = await dbGet('SELECT origin_location, formative_event FROM companion_backstories WHERE companion_id = ?', [c.id]).catch(() => null);
  const trait = clean(c.personality_trait_1, 80);
  return [story?.formative_event && clean(story.formative_event, 200), tradeOf(c) && `what they were before the road: ${tradeOf(c)}`, !story?.formative_event && trait && `how they are made: ${trait}`].filter(Boolean).slice(0, 2).join('; ') || 'what the road has been making of them';
}
/** Their way, made to act: what it asks is answered and written where the engine reads it, and what it grows from is kept. */
export async function settleWay(companionId, { fresh = false } = {}) {
  const c = await dbGet('SELECT c.*, n.occupation, n.personality_trait_1, n.personality_trait_2 FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?', [companionId]);
  const [own] = classLevelsOf(c || {});
  if (!own?.subclass) return null;
  const skills = safeParse(c.skill_proficiencies, []) || []; const cantrips = safeParse(c.cantrips, []) || [];
  let stored = safeParse(c.subclass_choices_json, {}) || {};
  if (fresh) { // what another way asked of them went with it
    const keys = (name) => (getSubclass(own.class, name)?.choices || []).map((x) => x.key);
    const mine = new Set(keys(own.subclass)); const others = new Set(listSubclasses(own.class).flatMap((s) => keys(s.name)).filter((k) => !mine.has(k)));
    stored = Object.fromEntries(Object.entries(stored).filter(([k]) => !others.has(k)));
  }
  const got = answerForThem({ className: own.class, subclassName: own.subclass, level: own.level, stored: JSON.stringify(stored), skills, cantrips, person: c });
  await dbRun(`UPDATE companions SET subclass_choices_json = ?, skill_proficiencies = ?, cantrips = ?, subclass_seed = COALESCE(subclass_seed, ?)${fresh ? ', subclass_shown = 0' : ''} WHERE id = ?`,
    [Object.keys(got.choices).length ? JSON.stringify(got.choices) : null, JSON.stringify([...skills, ...got.skills]), JSON.stringify([...cantrips, ...got.cantrips]), await seedOf(c), companionId]);
  return got.choices;
}
/** Is there something in their story that leads to this class? What there is goes on record; otherwise it waits for a chance in play. */
async function leadsThere(heroId, c, className, advice) {
  const npcId = Number(c.npc_id);
  const had = await basisOf(heroId, className, npcId);
  if (had && had.state !== 'waiting') return true;
  const hero = await dbGet('SELECT name, class, class_levels FROM characters WHERE id = ?', [heroId]);
  const heroHas = [hero.class, ...(safeParse(hero.class_levels, []) || []).map((x) => x.class)].some((x) => classKey(x) === classKey(className));
  const mate = heroHas ? null : await teacherFor(heroId, className, npcId);
  const put = (state, kind, words, opening = null) => writeBasis({ characterId: heroId, npcId, className, state, kind, words, opening });
  if (heroHas || mate) { await put('ready', 'teacher', `${(mate || hero).name} has been showing them the ways of a ${className.toLowerCase()}`); return true; }
  if (new RegExp(`\\b${classKey(className).replace(/_/g, ' ')}s?\\b`, 'i').test([c.occupation, c.notes, c.what_they_know].filter(Boolean).join(' '))) { await put('ready', 'lived', `they were something of the kind before the road: ${clean(c.occupation, 60).toLowerCase()}`); return true; }
  await put('waiting', null, advice ? clean(advice, 200) : null, `somebody who knows the ways of a ${className.toLowerCase()}, with a little time for ${c.name}`);
  return false;
}

/** Between sessions: every level that is owed, for everybody. */
export async function settleCompanionLevels(characterId, { sessionId = null } = {}) {
  const out = [];
  for (const c of await companyOf(characterId)) {
    if (c.progression_type !== 'class_based') await takeUpClass(c.id);
    for (let i = 0; i < 20; i++) {
      const took = await takeLevel(c.id, { sessionId });
      if (!took) break;
      out.push(took);
    }
    // Somebody whose way was settled before what it asks was: their features act from now on.
    if (c.progression_type === 'class_based' && c.companion_subclass && !c.subclass_choices_json) await settleWay(c.id);
  }
  return out;
}

/** [COMPANION_ADVICE: Who= Advice="what the player said they should do"]: the player's words, written down as said. */
registerHandler('COMPANION_ADVICE', async (parsed, context) => {
  if (!context?.characterId) return null;
  const type = 'companion_advice';
  const p = await personNamed(context.characterId, parsed.Who);
  if (!p?.companion) return no(type, `nobody in the company is called ${clean(parsed.Who, 60)}`);
  const advice = clean(parsed.Advice, 240);
  if (!restsOn(advice, await saidLately(context.sessionId, context.playerAction || ''))) return no(type, 'Advice= has to be what the player said themselves');
  if (await dbGet("SELECT 1 AS ok FROM companion_advice WHERE character_id = ? AND npc_id = ? AND state = 'open' AND LOWER(advice) = LOWER(?)", [context.characterId, p.npcId, advice])) return no(type, 'that is written down already');
  await writeAdvice(context.characterId, p.npcId, advice, context.sessionId);
  return { type, success: true, house: true, person: p.name };
});
async function writeAdvice(characterId, npcId, advice, sessionId) {
  const hero = await heroOf(characterId);
  await dbRun('INSERT INTO companion_advice (campaign_id, character_id, npc_id, advice, session_id, game_day) VALUES (?, ?, ?, ?, ?, ?)', [hero?.campaign_id ?? null, characterId, npcId, advice, sessionId ?? null, await today(hero?.campaign_id)]);
}

const ADVISES = /\b(?:if I were you|were I you|in your (?:place|shoes|boots)|you (?:should|ought to|might want to|could do with)|why (?:don't|not) you|my advice)\b/i;
const TO_GROW = /\b(?:work(?:ing)? on|learn|train|study|practi[sc]e|take up|(?:be|being|become|get|getting|grow) (?:a )?(?:better|stronger|quicker|faster|tougher|wiser|harder))\b/i;
/** The sentence in which the player tells somebody how they should grow, or null. Pure. */
export function adviceIn(action) {
  const text = String(action || '');
  if (!ADVISES.test(text) || !TO_GROW.test(text)) return null;
  return clean((text.match(/[^.!?"“”]+/g) || []).find((s) => TO_GROW.test(s)) || '', 240) || null;
}
/** The player said it and the reply wrote nothing down: it is kept all the same, in the player's own words. */
export async function adviceUnmarked({ characterId, sessionId, action, handlerResults, voices = null }) {
  const advice = adviceIn(action);
  if (!advice || (handlerResults || []).some((r) => r?.schemaKey === 'COMPANION_ADVICE' && r.result?.success)) return null;
  const company = await companyOf(characterId, ['active']);
  const said = ` ${String(action).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const named = company.filter((c) => said.includes(` ${c.name.split(/\s+/)[0].toLowerCase()} `));
  const to = named.length ? named : company.filter((c) => voices?.some((v) => String(v) === String(c.npc_id)));
  if (to.length !== 1) return null;
  await writeAdvice(characterId, to[0].npc_id, advice, sessionId);
  return { person: to[0].name, advice };
}

/** `shown`: the player has seen which way they went. Until then a level says nothing of it. */
const saidOf = (r, shown = false) => {
  const c = safeParse(r.choice_json, {}) || {};
  return [c.classLevel === 1 ? `has taken up something new, the ways of a ${c.class.toLowerCase()}` : null, c.subclass && shown ? `has gone the way of the ${c.subclass}` : null, c.feat ? `has been learning something new (${c.feat})` : null, c.abilities ? `has been working at ${c.abilities.join(' and ')}` : null].filter(Boolean).join(', and ') || `has got better at what they do as a ${String(c.class || 'traveller').toLowerCase()}`;
};
const untold = (characterId) => dbAll("SELECT l.*, n.name FROM companion_level_choices l JOIN companions c ON c.id = l.companion_id JOIN npcs n ON n.id = l.npc_id WHERE l.character_id = ? AND l.told = 0 AND c.status = 'active' ORDER BY l.id", [characterId]);

/** A reason names what was chosen first when it was a way: that half waits with the way. */
const reasonSafe = (r, shown = false) => {
  const way = (safeParse(r.choice_json, {}) || {}).subclass;
  if (!way || shown) return r.reason;
  const rest = r.reason.replace(`${way}: `, '');
  return rest.toLowerCase().includes(way.toLowerCase()) ? 'something of their own, which they will show in time' : rest;
};

// ── Their way, seen in play before it is on any page ───────────────────────
/** For the DM: whose way the player has not seen yet, and what it grows out of. */
async function wayLines(characterId, voices = null) {
  const hidden = (await companyOf(characterId, ['active'])).filter((c) => c.companion_subclass && !c.subclass_shown && (!voices?.length || voices.some((v) => String(v) === String(c.npc_id))));
  return hidden.map((c) => `${c.name} has a way of their own, and the player has not seen it: ${c.companion_subclass}, grown out of ${c.subclass_seed || 'their life'}. Never say its name, and never tell the player there is something to learn. Let it show in what ${c.name} does when it matters, a little at a time, and let the reason come from their own life. The reply in which the player sees ${c.name} do it, or hears ${c.name} tell of it, ends with [COMPANION_PATH: Who="${c.name}" Shown="one sentence: what the player saw or heard"]: without it the game goes on hiding from the player what they have already seen.`);
}
const showWay = (companionId) => dbRun('UPDATE companions SET subclass_shown = 1 WHERE id = ? AND subclass_shown = 0', [companionId]);
registerHandler('COMPANION_PATH', async (parsed, context) => {
  if (!context?.characterId) return null;
  const type = 'companion_path';
  const p = await personNamed(context.characterId, parsed.Who);
  if (!p?.companion) return no(type, `nobody in the company is called ${clean(parsed.Who, 60)}`);
  if (!p.companion.companion_subclass || p.companion.subclass_shown) return no(type, 'there is nothing of theirs left to show');
  const reply = stripMarkers(context.narrative || '');
  if (!reply.toLowerCase().includes(p.name.split(/\s+/)[0].toLowerCase()) || groundedIn(clean(parsed.Shown, 240), reply) < 0.4) return no(type, 'Shown= has to be something the player just saw or heard');
  await showWay(p.companion.id);
  return { type, success: true, house: true, person: p.name };
});

/** For this turn: one of them has grown and the player has not heard it. '' otherwise. */
export async function levelDirective(characterId, sessionId) {
  const [first] = await untold(characterId);
  if (!first) return '';
  const all = (await untold(characterId)).filter((r) => Number(r.companion_id) === Number(first.companion_id));
  await setCfg(sessionId, '$.levelDue', { companionId: Number(first.companion_id), name: first.name });
  return `[ENGINE: ${first.name} has grown since the last session, by their own choice: ${[...new Set(all.map((r) => saidOf(r)))].join('; ')}. Why: ${[...new Set(all.map(reasonSafe))].join('; ')}. Where it fits this turn, let it be seen or let ${first.name} say it, in their own words and as life, with the reason in it. No level, number or name of a rule. Nobody asks the player to choose anything.]`;
}
/** The player asks somebody what they are, where it was learned, or to be shown. */
const ASKS_THEIR_WAY = /\bwhat (?:kind|sort|manner) of (?:a |an )?[\w-]+ (?:are|were) you\b|\b(?:where|how|when) did you (?:ever )?(?:learn|train|pick (?:that|it) up|come by)\b|\bwho (?:taught|trained|showed) you\b|\b(?:show|teach) me (?:how you|what you|that|then|your)\b|\bwhat (?:was|is|do you call) (?:that|it|what you)\b/i;
/** Asked and answered this often in one session, it has been told, a little at a time. */
const WAY_TOLD_AFTER = 2;
/** Their way has been seen when it is on the page by name, or by the name of what it does; or the player has asked after it and been answered. */
async function noteWaySeen(characterId, sessionId, page, action) {
  const has = (text, name) => new RegExp(`(?<![\\p{L}])${String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(text);
  const company = (await companyOf(characterId, ['active'])).map((c) => ({ ...c, first: c.name.split(/\s+/)[0] }));
  const here = company.filter((c) => has(page, c.first));
  const meant = company.filter((c) => has(action, c.first));
  for (const c of here.filter((x) => x.companion_subclass && !x.subclass_shown)) {
    // A name of one word (Thief, Champion) is any thief or champion.
    const named = [c.companion_subclass, ...(getSubclass(c.companion_class, c.companion_subclass)?.features || []).map((f) => f.name)].filter((n) => /\s/.test(n || ''));
    if (named.some((n) => has(page, n))) { await showWay(c.id); continue; }
    if (!ASKS_THEIR_WAY.test(action) || !(meant.length ? meant.some((m) => m.id === c.id) : here.length === 1)) continue;
    const times = Number((await cfgOf(sessionId)).waysAsked?.[c.id] || 0) + 1;
    await setCfg(sessionId, '$.waysAsked', { ...((await cfgOf(sessionId)).waysAsked || {}), [c.id]: times });
    if (times >= WAY_TOLD_AFTER) await showWay(c.id);
  }
}
/** The reply told it, when it had them in it at all. */
export async function noteLevelTold(characterId, sessionId, reply, action = '') {
  const page = stripMarkers(reply || '');
  await noteWaySeen(characterId, sessionId, page, String(action || ''));
  const due = (await cfgOf(sessionId)).levelDue;
  if (!due) return false;
  await setCfg(sessionId, '$.levelDue', null);
  if (!page.toLowerCase().includes(due.name.split(/\s+/)[0].toLowerCase())) return false;
  await dbRun('UPDATE companion_level_choices SET told = 1 WHERE character_id = ? AND companion_id = ? AND told = 0', [characterId, due.companionId]);
  return true;
}

/** For the DM: who is near a step of their own and could ask what the player thinks. */
export async function levelLines(characterId, { voices = null } = {}) {
  const ways = await wayLines(characterId, voices);
  const near = [];
  for (const c of await companyOf(characterId, ['active'])) {
    const level = Number(c.companion_level) || 0;
    if (c.progression_type !== 'class_based' || !level || level >= 20) continue;
    const lo = getXPForLevel(level); const hi = getXPForLevel(level + 1);
    if ((Number(c.companion_experience) - lo) / (hi - lo) < 0.7) continue;
    if (await dbGet("SELECT 1 AS ok FROM companion_advice WHERE character_id = ? AND npc_id = ? AND state = 'open'", [characterId, c.npc_id])) continue;
    near.push(c.name);
  }
  return near.length ? [...ways, `${near.join(', ')}: thinking about what to make of themselves next. In a quiet moment one of them may ask the player what they would do in their place. Whatever the player says about how one of them should grow: [COMPANION_ADVICE: Who="..." Advice="the player's words"]. The choice stays theirs.`] : ways;
}
/** What they chose and why, once it has been told: theirs to see on the sheet. */
export async function choicesTold(characterId, companionId = null) {
  return (await dbAll(`SELECT l.*, n.name, c.subclass_shown FROM companion_level_choices l JOIN npcs n ON n.id = l.npc_id LEFT JOIN companions c ON c.id = l.companion_id WHERE l.character_id = ? AND l.told = 1${companionId ? ' AND l.companion_id = ?' : ''} ORDER BY l.id DESC`, companionId ? [characterId, companionId] : [characterId]))
    .map((r) => ({ companionId: Number(r.companion_id), name: r.name, level: r.to_level, choice: { ...safeParse(r.choice_json, {}), ...(r.subclass_shown ? {} : { subclass: undefined }) }, says: `${r.name} ${saidOf(r, !!r.subclass_shown)}`, reason: reasonSafe(r, !!r.subclass_shown).replace(/\bthe player told them\b/, 'you told them').replace(/\bwhat the player said\b/, 'what you said'), sessionId: r.session_id }));
}
export default { settleCompanionLevels, takeLevel, levelDirective, noteLevelTold, levelLines, choicesTold };

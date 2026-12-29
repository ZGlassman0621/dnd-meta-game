/**
 * How somebody in the company grows (companions-systems-review CQ1, Zach 2026-12-28): by their own choice.
 * Nobody picks for them. The player's character may say in talk what they would do in their place; it is
 * written down as said, and weighs with somebody as much as the player does. They may do otherwise.
 *
 *   When     between sessions, once the experience is theirs (EQ3), one level at a time
 *   What     the subclass, the ability, now and then another trade. Hit points are the book's fixed number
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
import { listSubclasses } from './subclassService.js';
import { abilityPriorities, generateAbilityScores, isFlatSheet } from './companionSheetService.js';
import { computeCompanionProgressionDecisions, ensureCompanionProgressionInitialized } from './progressionCompanionService.js';
import { loadSpeciesActor } from './speciesTraitService.js';
import { speciesHpPerLevel } from './speciesMagicService.js';
import { earnedLevel } from './xpService.js';
import { stripMarkers } from './markerStrip.js';
import { restsOn } from './socialCheckService.js';
import { words } from './factIntakeService.js';
import { cfgOf, clean, companyOf, heroOf, no, personNamed, regardOf, saidLately, setCfg, today } from './companyRecordService.js';

/** What the player's word is worth to somebody, against their own bent (0 to 3). */
export const WEIGHT = { devoted: 5, allied: 4, friendly: 3, neutral: 1, unfriendly: 0, hostile: 0, nemesis: 0 };
const mod = (n) => Math.floor((Number(n) - 10) / 2);
const ABILITY = { str: 'strength', dex: 'quickness', con: 'toughness', int: 'learning', wis: 'judgment', cha: 'presence' };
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
export function chooseClass({ own, scores, advice, regard }) {
  const named = advice ? Object.keys(HIT_DICE).find((k) => k !== String(own).toLowerCase() && new RegExp(`\\b${k}s?\\b`, 'i').test(advice)) : null;
  if (!named) return { className: own, advised: false, heeded: false };
  const heeded = (WEIGHT[regard] ?? 1) >= WEIGHT.friendly && Number(scores[abilityPriorities(named)[0]]) >= 13;
  return { className: heeded ? named[0].toUpperCase() + named.slice(1) : own, advised: true, heeded };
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

const optionsFor = (className) => listSubclasses(className).filter((s) => s.pcCreatable);
const reasonFor = ({ heeded, advised, advice, person, what }) => {
  const trait = clean(person.personality_trait_1, 60).toLowerCase();
  const own = person.occupation ? `it follows from what they were before the road: ${clean(person.occupation, 60).toLowerCase()}` : trait ? `it is how they are made: ${trait}` : 'it is what the road has been making of them';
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
  const trade = chooseClass({ own: classLevels[0].class, scores, advice, regard });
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
  const die = HIT_DICE[key] || 8;
  let hpGain = Math.max(1, Math.floor(die / 2) + 1 + mod(scores.con)) + speciesHpPerLevel(await loadSpeciesActor('companion', companionId));
  if ((ASI_LEVELS[key] || ASI_LEVELS.default || [4, 8, 12, 16, 19]).includes(entry.level)) {
    const work = chooseAbility({ scores, priorities: abilityPriorities(entry.class, getArchetype(entry.class, c.archetype_key)), advice, regard });
    const before = mod(scores.con);
    for (const [a, n] of Object.entries(work.increases)) scores[a] = (Number(scores[a]) || 10) + n;
    // Toughness counts for every level they have.
    hpGain += (mod(scores.con) - before) * (from + 1);
    choice.abilities = Object.keys(work.increases).map((a) => ABILITY[a]);
    choice.increases = work.increases;
    if (work.advised) heeded = work.heeded;
    what ||= choice.abilities.join(' and ');
  }
  const next = await apply(companionId, c, { classLevels, scores, hpGain, level: from + 1 });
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
  return way.subclass;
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

const saidOf = (r) => {
  const c = safeParse(r.choice_json, {}) || {};
  return [c.classLevel === 1 ? `has taken up something new, the ways of a ${c.class.toLowerCase()}` : null, c.subclass ? `has gone the way of the ${c.subclass}` : null, c.abilities ? `has been working at ${c.abilities.join(' and ')}` : null].filter(Boolean).join(', and ') || `has got better at what they do as a ${String(c.class || 'traveller').toLowerCase()}`;
};
const untold = (characterId) => dbAll("SELECT l.*, n.name FROM companion_level_choices l JOIN companions c ON c.id = l.companion_id JOIN npcs n ON n.id = l.npc_id WHERE l.character_id = ? AND l.told = 0 AND c.status = 'active' ORDER BY l.id", [characterId]);

/** For this turn: one of them has grown and the player has not heard it. '' otherwise. */
export async function levelDirective(characterId, sessionId) {
  const [first] = await untold(characterId);
  if (!first) return '';
  const all = (await untold(characterId)).filter((r) => Number(r.companion_id) === Number(first.companion_id));
  await setCfg(sessionId, '$.levelDue', { companionId: Number(first.companion_id), name: first.name });
  return `[ENGINE: ${first.name} has grown since the last session, by their own choice: ${[...new Set(all.map(saidOf))].join('; ')}. Why: ${[...new Set(all.map((r) => r.reason))].join('; ')}. Where it fits this turn, let it be seen or let ${first.name} say it, in their own words and as life, with the reason in it. No level, number or name of a rule. Nobody asks the player to choose anything.]`;
}
/** The reply told it, when it had them in it at all. */
export async function noteLevelTold(characterId, sessionId, reply) {
  const due = (await cfgOf(sessionId)).levelDue;
  if (!due) return false;
  await setCfg(sessionId, '$.levelDue', null);
  if (!stripMarkers(reply || '').toLowerCase().includes(due.name.split(/\s+/)[0].toLowerCase())) return false;
  await dbRun('UPDATE companion_level_choices SET told = 1 WHERE character_id = ? AND companion_id = ? AND told = 0', [characterId, due.companionId]);
  return true;
}

/** For the DM: who is near a step of their own and could ask what the player thinks. */
export async function levelLines(characterId) {
  const near = [];
  for (const c of await companyOf(characterId, ['active'])) {
    const level = Number(c.companion_level) || 0;
    if (c.progression_type !== 'class_based' || !level || level >= 20) continue;
    const lo = getXPForLevel(level); const hi = getXPForLevel(level + 1);
    if ((Number(c.companion_experience) - lo) / (hi - lo) < 0.7) continue;
    if (await dbGet("SELECT 1 AS ok FROM companion_advice WHERE character_id = ? AND npc_id = ? AND state = 'open'", [characterId, c.npc_id])) continue;
    near.push(c.name);
  }
  return near.length ? [`${near.join(', ')}: thinking about what to make of themselves next. In a quiet moment one of them may ask the player what they would do in their place. Whatever the player says about how one of them should grow: [COMPANION_ADVICE: Who="..." Advice="the player's words"]. The choice stays theirs.`] : [];
}
/** What they chose and why, once it has been told: theirs to see on the sheet. */
export async function choicesTold(characterId, companionId = null) {
  return (await dbAll(`SELECT l.*, n.name FROM companion_level_choices l JOIN npcs n ON n.id = l.npc_id WHERE l.character_id = ? AND l.told = 1${companionId ? ' AND l.companion_id = ?' : ''} ORDER BY l.id DESC`, companionId ? [characterId, companionId] : [characterId]))
    .map((r) => ({ companionId: Number(r.companion_id), name: r.name, level: r.to_level, choice: safeParse(r.choice_json, {}), says: `${r.name} ${saidOf(r)}`, reason: r.reason.replace(/\bthe player told them\b/, 'you told them').replace(/\bwhat the player said\b/, 'what you said'), sessionId: r.session_id }));
}
export default { settleCompanionLevels, takeLevel, levelDirective, noteLevelTold, levelLines, choicesTold };

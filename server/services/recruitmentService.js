/**
 * Asking somebody to come along (companions-systems-review CQ3; Zach 2026-12-28).
 *
 * Anybody can be asked, and can say no. No "no" is for ever, and no "no" is a die to be thrown again the
 * same afternoon. The DM names what holds this person here and what they would want, before anybody knows
 * the answer: both were true already. Then the engine rolls the chart, once:
 *
 *    1-25   no                       51-75   yes, on a condition
 *   26-50   not unless               76-100  yes
 *
 * An answer that cannot be so for this person is rolled again (an enemy does not simply say yes; somebody
 * whose own condition has been met does not say no). The answer, the reason and how things stood are written
 * down. Asked again, the engine looks at what has CHANGED since: a condition met, how they feel about the
 * hero, what the hero has done, their own situation. Nothing changed: they say no again, no die is thrown.
 *
 * Whoever comes is the person they were met as: the class their trade makes them, one level behind the party.
 * Somebody seeded into the world comes as they are written there (seededPeopleService.joinsAs).
 * Whoever left and comes back is the same companion, with their gear and their level.
 *
 * The four answers and their equal quarters are Zach's (2026-12-28). Where the die lands inside a quarter
 * shades how the answer is given, and changes nothing else. The chart is thrown only when somebody is being
 * asked along: an offer of their own throws nothing.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { roll } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { registerHandler } from './markerPipeline.js';
import { canRecruit } from './npcLifecycleService.js';
import { runningFight } from './companionDeathService.js';
import { COLD, TOGETHER, clean, companyOf, forVoices, heroOf, no, personNamed, regardOf, saidLately, setCfg, cfgOf, today, turnOf } from './companyRecordService.js';
import { QUEST_REASON, addTerm, callOf } from './companionStayService.js';

export const BANDS = [[25, 'no'], [50, 'no_unless'], [75, 'yes_if'], [100, 'yes']];
export const bandAt = (d100) => BANDS.find(([top]) => d100 <= top)[1];
const YES = ['yes', 'yes_if', 'offered'];
/** How much more they must trust the hero for it to count as a change. A default. */
const TRUST_MOVED = 10;

/** What cannot be the answer of this person as things stand. Pure. */
export function impossible({ regard, met = false }) {
  if (met) return ['no', 'no_unless'];
  if (COLD.includes(regard)) return ['yes', 'yes_if'];
  if (regard === 'unfriendly') return ['yes'];
  return [];
}
/** The chart, thrown again while it says what cannot be so. { roll, answer, thrown } */
export function throwChart(not = [], die = () => roll(100, 1, { reason: 'will they come along' }).total) {
  const thrown = [];
  for (let i = 0; i < 40; i++) {
    const d = die();
    thrown.push(d);
    if (!not.includes(bandAt(d))) return { roll: d, answer: bandAt(d), thrown };
  }
  const answer = BANDS.map(([, a]) => a).find((a) => !not.includes(a)) || 'no';
  return { roll: thrown.at(-1), answer, thrown };
}

const SHADES = {
  no: ['firmly, leaving no door open', 'plainly, without heat', 'with real regret: it was a near thing'],
  no_unless: ['grudgingly, not expecting it ever to be done', 'matter-of-factly', 'hoping openly that it will be done'],
  yes_if: ['warily, and means to hold the player to it', 'matter-of-factly', 'gladly: the condition is something they need, not a doubt about the player'],
  yes: ['with some misgiving still', 'plainly and without fuss', 'eagerly'],
};
/** How the answer is given, from where in its quarter the die fell: low, middle or high. '' with no die. Pure. */
export function shadeOf(d100, answer) {
  if (!d100 || bandAt(d100) !== answer) return '';
  const at = (d100 - 1) % 25;
  return SHADES[answer][at < 8 ? 0 : at < 17 ? 1 : 2];
}
const inThatWay = (d100, answer) => { const s = shadeOf(d100, answer); return s ? ` They give the answer ${s}.` : ''; };

// ── How things stand ───────────────────────────────────────────────────────
/** Everything whose changing would make it worth asking again, as it is now. */
export async function circumstances(characterId, npcId) {
  const hero = await heroOf(characterId);
  const regard = await regardOf(characterId, npcId);
  const one = async (sql, args) => Number((await dbGet(sql, args))?.n) || 0;
  const c = hero.campaign_id ?? -1;
  const n = await dbGet("SELECT COALESCE(lifecycle_status, 'alive') AS life, occupation, current_location FROM npcs WHERE id = ?", [npcId]);
  return {
    day: await today(hero.campaign_id), regard: regard.label, score: regard.score, trust: regard.trust, life: n?.life, trade: n?.occupation || null, home: n?.current_location || null,
    deeds: await one("SELECT COUNT(*) AS n FROM campaign_events WHERE campaign_id = ? AND type IN ('quest_resolved', 'place_cleared', 'chapter_advanced', 'hero_returned')", [c]),
    // A truth brought to them. What they merely hear in talk does not count, or talk alone would open the chart again.
    learned: await one("SELECT COUNT(*) AS n FROM fact_knowers k JOIN campaign_facts f ON f.id = k.fact_id WHERE f.campaign_id = ? AND k.knower = ? AND k.source = 'revealed'", [c, String(npcId)]),
    ties: await one("SELECT COUNT(*) AS n FROM relationship_ties WHERE character_id = ? AND state = 'open' AND (a_who = ? OR b_who = ?)", [characterId, String(npcId), String(npcId)]),
    dead: await one("SELECT COUNT(*) AS n FROM relationship_ties WHERE character_id = ? AND state = 'ended' AND (a_who = ? OR b_who = ?)", [characterId, String(npcId), String(npcId)]),
    strains: await one("SELECT COUNT(*) AS n FROM companion_strains WHERE character_id = ? AND npc_id = ? AND state = 'open'", [characterId, npcId]),
  };
}
const RANK = ['nemesis', 'hostile', 'unfriendly', 'neutral', 'friendly', 'allied', 'devoted'];
/** What has changed since they were last asked, in words, for better and by the record alone. Days passing is not a change. Pure. */
export function changedSince(was, now, { met = false } = {}) {
  const out = [];
  if (met) out.push('what they said it would take has been done');
  if (RANK.indexOf(now.regard) > RANK.indexOf(was.regard)) out.push('they think better of the player than they did');
  else if (now.trust >= (was.trust || 0) + TRUST_MOVED) out.push('they have come to trust the player more');
  if (now.deeds > (was.deeds || 0)) out.push('the player has shown what they can do since');
  if (now.ties !== was.ties || now.dead !== was.dead) out.push('their own life has changed: who they are bound to');
  if (now.trade !== was.trade || now.home !== was.home || now.life !== was.life) out.push('their own situation has changed');
  if (now.learned > (was.learned || 0)) out.push('they have learned something they did not know then');
  if (now.strains < (was.strains || 0)) out.push('what stood between them has been put right');
  return out;
}

export const lastAsk = async (characterId, npcId) => {
  const r = await dbGet("SELECT * FROM recruitment_asks WHERE character_id = ? AND npc_id = ? AND state != 'past' ORDER BY id DESC LIMIT 1", [characterId, npcId]);
  return r && { ...r, snapshot: safeParse(r.snapshot_json, {}) || {} };
};

/**
 * May they be asked now? { open: true, changed, met } or { open: false, last } when nothing has changed,
 * or { open: false, never } when they cannot be asked at all. Reads only.
 */
export async function mayAsk(characterId, npcId) {
  if (!(await canRecruit(npcId))) return { open: false, never: 'they are dead, or held, or nobody knows where they are' };
  // Gone on their own quest: not to be asked back until it is seen to.
  if (await dbGet("SELECT 1 AS ok FROM companions WHERE npc_id = ? AND recruited_by_character_id = ? AND status = 'departed' AND dismissed_reason = ?", [npcId, characterId, QUEST_REASON])
      && await callOf(characterId, npcId)) return { open: false, away: true };
  const last = await lastAsk(characterId, npcId);
  if (!last || last.state === 'joined') {
    // They travelled together and it ended. What ended it is what has to have changed.
    const left = await dbGet("SELECT dismissed_reason FROM companions WHERE npc_id = ? AND recruited_by_character_id = ? AND status = 'departed' ORDER BY id DESC LIMIT 1", [npcId, characterId]);
    const open = left ? await dbGet("SELECT COUNT(*) AS n FROM companion_strains WHERE character_id = ? AND npc_id = ? AND state = 'open'", [characterId, npcId]) : null;
    return { open: true, changed: [], met: false, last: null, left: left ? { why: left.dismissed_reason, unsettled: Number(open?.n) || 0 } : null };
  }
  if (last.answer === 'offered') return { open: true, changed: [], met: true, offered: true, last };
  const met = !!(await dbGet("SELECT 1 AS ok FROM companion_terms WHERE ask_id = ? AND state = 'kept'", [last.id]));
  const changed = changedSince(last.snapshot, await circumstances(characterId, npcId), { met });
  return changed.length ? { open: true, changed, met, last } : { open: false, last };
}

const today_ = async (characterId) => today((await heroOf(characterId))?.campaign_id);
async function writeAsk({ characterId, npcId, sessionId, answer, die = null, reason = null, terms = null, said = null, changed = [], state = 'standing' }) {
  const hero = await heroOf(characterId);
  await dbRun("UPDATE recruitment_asks SET state = 'past' WHERE character_id = ? AND npc_id = ? AND state != 'past'", [characterId, npcId]);
  return Number((await dbRun(`INSERT INTO recruitment_asks (campaign_id, character_id, npc_id, session_id, game_day, roll, answer, reason, terms, words, changed, state, snapshot_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [hero.campaign_id ?? null, characterId, npcId, sessionId ?? null, await today_(characterId), die, answer, reason, terms, said, changed.join('; ') || null, state,
    JSON.stringify(await circumstances(characterId, npcId))])).lastInsertRowid);
}

// ── Joining ────────────────────────────────────────────────────────────────
/** What somebody's trade makes them on the road. A person of no fighting trade is a Fighter or a Rogue by their build. */
export async function classFor(npc) {
  const { professionForOccupation, findProfessionByKey } = await import('../data/professions.js');
  const { ensureNpcProfession } = await import('./npcProfessionService.js');
  const packet = await ensureNpcProfession(npc.id).catch(() => null);
  const entry = (packet?.professionKey && findProfessionByKey(packet.professionKey)) || professionForOccupation(npc.occupation, npc.occupation_category);
  const { HIT_DICE } = await import('../config/levelProgression.js');
  const known = (entry?.affinities || []).find((a) => HIT_DICE[String(a).toLowerCase()]);
  if (known) return known[0].toUpperCase() + known.slice(1);
  const s = safeParse(npc.ability_scores, {}) || {};
  return Number(s.dex) > Number(s.str) ? 'Rogue' : 'Fighter';
}

/**
 * They come along: { companion, returned }. The only way anybody joins in play. A person who was
 * of the company before takes up again as they were.
 */
export async function joinCompany({ characterId, npcId, sessionId = null, className = null, subclass = null, progression = 'class_based', notes = null }) {
  const levels = await import('../config/levelProgression.js');
  const { joiningLevel } = await import('./experienceLogService.js');
  const npc = await dbGet('SELECT * FROM npcs WHERE id = ?', [npcId]);
  const hero = await dbGet('SELECT * FROM characters WHERE id = ?', [characterId]);
  const before = await dbGet("SELECT * FROM companions WHERE npc_id = ? AND recruited_by_character_id = ? AND status IN ('departed', 'dismissed') ORDER BY id DESC LIMIT 1", [npcId, characterId]);
  let id = before ? Number(before.id) : null;
  const { joinsAs } = await import('./seededPeopleService.js');
  const self = progression === 'class_based' ? await joinsAs(npcId, joiningLevel(hero.level)) : null;
  if (before) {
    await dbRun("UPDATE companions SET status = 'active', dismissed_at = NULL, dismissed_reason = NULL, whereabouts = NULL, absent_why = NULL, recruited_session_id = ? WHERE id = ?", [sessionId, id]);
  } else {
    const asClass = progression === 'class_based' ? className || self?.className || await classFor(npc) : null;
    const own = self?.className === asClass ? self : null;
    id = await newCompanion({ npc: await dbGet('SELECT * FROM npcs WHERE id = ?', [npcId]), hero, sessionId, asClass, subclass: subclass || own?.subclass || null, progression, notes, levels, level: own?.level ?? joiningLevel(hero.level), own });
  }
  const companion = await dbGet(`SELECT c.*, n.name, n.nickname, n.race, n.gender, n.occupation, n.avatar, n.background_notes, n.personality_trait_1, n.personality_trait_2, n.motivation
    FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?`, [id]);
  const { autoAssignCompanionTheme, autoSeedCompanionAncestryFeatTier1 } = await import('./progressionCompanionService.js');
  if (!before) {
    await autoAssignCompanionTheme(id, companion.companion_class, companion.companion_level || 1);
    await autoSeedCompanionAncestryFeatTier1(id, companion.race, companion.companion_level || 1);
    const { enrichNewCompanion } = await import('./companionInitiativeService.js');
    await enrichNewCompanion(id, { background: companion.background_notes || '' }).catch((e) => console.error('[company] the new companion was not filled in (non-fatal):', e.message));
  }
  const { settleSubclass, settleWay } = await import('./companionLevelService.js');
  // Whoever comes with a way of their own has what it asks of them answered; anybody else finds one.
  if (!before) await (companion.companion_subclass ? settleWay(id) : settleSubclass(id)).catch((e) => console.error('[company] no way of their own was settled (non-fatal):', e.message));
  const { ensureGoal } = await import('./companionGoalService.js');
  await ensureGoal(characterId, npcId, { wants: self?.want }).catch((e) => console.error('[company] no goal was dealt (non-fatal):', e.message));
  await dbRun("UPDATE recruitment_asks SET state = 'joined' WHERE character_id = ? AND npc_id = ? AND state = 'standing'", [characterId, npcId]);
  if (!before) {
    const { emit, GAME_EVENTS } = await import('./eventEmitter.js');
    await Promise.resolve(emit(GAME_EVENTS.COMPANION_RECRUITED, { character_id: characterId, companion_id: id, companion_name: companion.name, companion_race: companion.race, companion_class: companion.companion_class })).catch((e) => console.error('[company] the joining was not passed on (non-fatal):', e.message));
  }
  return { companion, returned: !!before };
}

async function newCompanion({ npc, hero, sessionId, asClass, subclass, progression, notes, levels, level, own: written = null }) {
  const { generateAbilityScores, defaultSkillProficiencies, isFlatSheet } = await import('./companionSheetService.js');
  const { getArchetype } = await import('../data/companionArchetypes.js');
  const { companionSpeciesRow } = await import('./speciesTraitService.js');
  const { speciesHpPerLevel } = await import('./speciesMagicService.js');
  let scores = null; let hp = null; let arch = null;
  if (asClass) {
    // The person who was met is the person who joins: their own build where they have one.
    arch = getArchetype(asClass, npc.archetype_key);
    const own = npc.ability_scores ? safeParse(npc.ability_scores, null) : null;
    scores = own && !isFlatSheet(own) ? own : generateAbilityScores(asClass, arch);
    const die = levels.HIT_DICE[asClass.toLowerCase()] || 8;
    const con = Math.floor((scores.con - 10) / 2);
    hp = Math.max(1, die + con + (level - 1) * (Math.floor(die / 2) + 1 + con)) + speciesHpPerLevel(companionSpeciesRow({ npc_race: npc.race })) * level;
  }
  const snapshot = JSON.stringify({ name: npc.name, stat_block: npc.stat_block, cr: npc.cr, ac: npc.ac, hp: npc.hp, speed: npc.speed, ability_scores: npc.ability_scores, skills: npc.skills });
  return Number((await dbRun(`INSERT INTO companions (npc_id, recruited_by_character_id, recruited_session_id, progression_type, original_stats_snapshot, companion_class, companion_subclass, companion_level,
      companion_max_hp, companion_current_hp, companion_ability_scores, skill_proficiencies, companion_class_levels, notes, status, archetype_key, companion_experience, equipment, inventory, cantrips, spells_known)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`, [npc.id, hero.id, sessionId, progression, snapshot, asClass, subclass, asClass ? level : null, hp, hp, scores && JSON.stringify(scores),
    asClass ? JSON.stringify(written?.skills || defaultSkillProficiencies(asClass, arch)) : '[]', asClass ? JSON.stringify([{ class: asClass, level, subclass: subclass || null }]) : null, notes, npc.archetype_key || null, levels.getXPForLevel(level),
    JSON.stringify(written?.equipment || {}), JSON.stringify(written?.inventory || []), JSON.stringify(written?.cantrips || []), JSON.stringify(written?.spells || [])])).lastInsertRowid);
}

// ── In play ────────────────────────────────────────────────────────────────
const ASKS = /\b(?:join (?:me|us|my|our)\b|(?:come|travel|ride|journey|adventure|go) (?:along )?with (?:me|us)\b|be (?:one|part) of (?:us|our)|throw in with (?:me|us)|join (?:the|this|our) (?:party|company|group|band)|travel together|come along with (?:me|us)|part of (?:the|our|my) (?:party|company|crew|band))/i;
const PLAIN = /\b(?:join (?:me|us|my (?:party|company|crew|band)|our (?:party|company|crew|band)|the (?:party|company))|travel (?:along )?with (?:me|us)|adventure with (?:me|us)|throw in with (?:me|us)|be (?:one|part) of (?:us|our (?:party|company|band))|part of (?:the|our|my) (?:party|company|crew|band))\b/i;
/** Do these words ask somebody to come along? 'plain', 'maybe' or null. Pure. */
export const asksToJoin = (action) => (PLAIN.test(String(action || '')) ? 'plain' : ASKS.test(String(action || '')) ? 'maybe' : null);

const SAY = { no: 'no', no_unless: 'not unless', yes_if: 'yes, on a condition', yes: 'yes' };
/** What the DM is told of somebody asked again with nothing changed. */
const heldTo = (name, last) => `${name} was asked already${last.game_day != null ? ` (day ${last.game_day} of the calendar)` : ''} and said ${SAY[last.answer]}${last.reason ? `, because ${last.reason}` : ''}${last.terms ? `. What they said it would take: ${last.terms}` : ''}. Nothing on record has changed since, so nothing is rolled: ${name} says no again, in character, for the same reason, and not unkindly unless they are unkind. It is not for ever, and what would change it can be heard in how they say it. Nobody speaks of when to ask again.`;

const stillAway = (name) => `${name} left to see to something of their own, and it is not finished. They say, in character and warmly if they are warm, that they cannot come yet. Nothing is rolled.`;

/** For this turn, when the player's words ask somebody along: who, and what to do about it. '' otherwise. */
export async function askDirective({ characterId, sessionId, action, scene = null }) {
  const how = asksToJoin(action);
  if (!how || (sessionId && await runningFight(sessionId))) return '';
  const mates = new Set((await companyOf(characterId)).map((c) => Number(c.npc_id)));
  const people = (scene?.here?.people || []).filter((p) => scene.voices.includes(p.npcId) && !mates.has(p.npcId));
  if (scene && !people.length) return '';
  const one = people.length === 1 ? people[0] : null;
  if (one) {
    const may = await mayAsk(characterId, one.npcId);
    if (may.away) return `[ENGINE, asked along again: if the player is asking ${one.name} to travel with them: ${stillAway(one.name)}]`;
    if (!may.open && may.last) return `[ENGINE, asked along again: if the player is asking ${one.name} to travel with them: ${heldTo(one.name, may.last)}]`;
    if (how === 'plain') await setCfg(sessionId, '$.joinAsked', { npcId: one.npcId, name: one.name, turn: await turnOf(sessionId) });
  }
  return `[ENGINE, asked along: ${how === 'plain' ? 'the player asks' : 'it may be that the player asks'} ${one ? one.name : 'somebody'} to travel with them. If so, neither you nor the player says how it comes out: tell how ${one ? one.name : 'they'} take${one ? 's' : ''} the asking, up to the moment before the answer, write [RECRUIT_ASK: Person="${one ? one.name : '...'}" Holds="what holds them here, true already" Wants="the one thing they would want for it"] last, and stop. The engine says what the answer is, and you tell it then.]`;
}

/** The engine's answer as the DM is to tell it. */
function answerTold({ name, answer, reason, terms, changed, returned, die }) {
  const how = inThatWay(die, answer);
  const since = changed.length ? ` What has changed since they were last asked: ${changed.join('; ')}.` : '';
  if (answer === 'no') return { what: `${name} says no. The reason: ${reason}.${since} They say it as themselves. They are not coming, and nobody presses them.${how}`, plain: `${name} says no: ${reason}.` };
  if (answer === 'no_unless') return { what: `${name} says no, as things are: ${reason}. They say what would change it: ${terms}.${since} They are not coming now.${how}`, plain: `${name} will not come as things are. What would change it: ${terms}.` };
  const back = returned ? ` They have travelled with the player before, and neither has forgotten how it ended.` : '';
  if (answer === 'yes_if') return { what: `${name} says yes, on a condition they mean: ${terms}. What it costs them to go: ${reason}.${since}${back} They are of the company from now.${how}`, plain: `${name} comes with you, on a condition: ${terms}.` };
  return { what: `${name} says yes, and is of the company from now. What they leave behind to do it: ${reason}.${since}${back}${how}`, plain: `${name} comes with you.` };
}

/** Somebody is asked, for good and all. */
export async function settleAsk({ characterId, sessionId = null, npcId, name, holds, wants, days = null, said = '' }) {
  const type = 'recruit_ask';
  if ((await companyOf(characterId)).some((c) => Number(c.npc_id) === Number(npcId))) return no(type, `${name} travels with the player already`);
  const may = await mayAsk(characterId, npcId);
  if (may.never) return no(type, `${name} cannot be asked: ${may.never}`);
  if (may.away) return { type, success: true, house: true, person: name, answer: 'unchanged', joined: false, tell: { what: stillAway(name), plain: `${name} cannot come yet.` } };
  if (!may.open) {
    const what = `${heldTo(name, may.last)}${inThatWay(may.last.roll, may.last.answer)}`;
    return { type, success: true, house: true, person: name, answer: 'unchanged', joined: false, tell: { what, plain: `${name}'s answer is still no.` } };
  }
  const npc = await dbGet('SELECT occupation, background_notes FROM npcs WHERE id = ?', [npcId]);
  const reason = clean(holds, 240) || (npc?.occupation ? `their work here as ${npc.occupation}` : 'the life they have here');
  const terms = clean(wants, 240) || 'a fair share of whatever comes of it, agreed before they set out';
  const regard = (await regardOf(characterId, npcId)).label;
  const chart = may.offered ? { roll: null, answer: 'yes' } : throwChart([...impossible({ regard, met: may.met }), ...(may.left?.unsettled ? ['yes'] : [])]);
  const { answer } = chart;
  const conditional = ['no_unless', 'yes_if'].includes(answer);
  const askId = await writeAsk({ characterId, npcId, sessionId, answer, die: chart.roll, reason, terms: conditional ? terms : null, said: clean(said, 400) || null, changed: may.changed });
  // What they wanted before is answered or overtaken by this.
  await dbRun("UPDATE companion_terms SET state = 'past' WHERE character_id = ? AND npc_id = ? AND side = 'before' AND state = 'open'", [characterId, npcId]);
  if (conditional) await addTerm({ characterId, npcId, askId, side: answer === 'yes_if' ? 'after' : 'before', text: terms, days });
  const joined = YES.includes(answer);
  let returned = false;
  if (joined) ({ returned } = await joinCompany({ characterId, npcId, sessionId }));
  return { type, success: true, house: true, person: name, answer, joined, changed: may.changed, askId, tell: answerTold({ name, answer, reason, terms, changed: may.changed, returned, die: chart.roll }) };
}

/** Words that could be asking somebody along. Wide on purpose: it stops a die nobody asked for, not an asking. */
const SEEKS = /\b(?:join\w*|come|comes|coming|travel\w*|ride|journey|along|with (?:me|us)|party|company|crew|band|partners?|recruit|hire|(?:need|use) (?:you|someone|somebody))\b/i;

registerHandler('RECRUIT_ASK', async (parsed, context) => {
  if (!context?.characterId) return null;
  if (context.sessionId && await runningFight(context.sessionId)) return no('recruit_ask', 'a fight is on, and nobody settles that now');
  const p = await personNamed(context.characterId, parsed.Person);
  if (!p?.npcId) return no('recruit_ask', `nobody called ${clean(parsed.Person, 60)} is on record; put them on record first (PERSON_MET)`);
  if (context.sessionId) await setCfg(context.sessionId, '$.joinAsked', null);
  // Thrown only when the player is asking, or they brought it up themselves and the offer stands.
  if ((await lastAsk(context.characterId, p.npcId))?.answer !== 'offered' && !SEEKS.test(await saidLately(context.sessionId, context.playerAction || ''))) {
    return no('recruit_ask', `the player has not asked ${p.name} along, and ${p.name} has not offered`);
  }
  return settleAsk({ characterId: context.characterId, sessionId: context.sessionId ?? null, npcId: p.npcId, name: p.name, holds: parsed.Holds, wants: parsed.Wants, days: parsed.Days, said: context.playerAction });
});

/** The player plainly asked, and the reply neither played it nor marked it: the engine settles it from the record. */
export async function askUnanswered({ characterId, sessionId, handlerResults, action }) {
  const due = (await cfgOf(sessionId)).joinAsked;
  if (!due) return null;
  await setCfg(sessionId, '$.joinAsked', null);
  if ((handlerResults || []).some((hr) => ['RECRUIT_ASK', 'NPC_WANTS_TO_JOIN'].includes(hr?.schemaKey)) || asksToJoin(action) !== 'plain') return null;
  return { ok: true, schemaKey: 'RECRUIT_ASK', result: await settleAsk({ characterId, sessionId, npcId: due.npcId, name: due.name, said: action }) };
}

/**
 * [NPC_WANTS_TO_JOIN: Name= Reason= ...]: somebody offers of their own accord. An offer brings nobody along:
 * the player answers it in play, and saying yes is RECRUIT_ASK, with no chart to throw.
 */
registerHandler('NPC_WANTS_TO_JOIN', async (parsed, context) => {
  if (!context?.characterId) return null;
  const type = 'join_offer';
  const p = await personNamed(context.characterId, parsed.Name);
  if (p?.companion) return no(type, `${p.name} travels with the player already`);
  let npcId = p?.npcId;
  if (!npcId) {
    const hero = await heroOf(context.characterId);
    if (hero?.campaign_id && (await dbGet('SELECT build_kind FROM campaigns WHERE id = ?', [hero.campaign_id]))?.build_kind === 'rows') return no(type, `nobody called ${clean(parsed.Name, 60)} is on record; put them on record first (PERSON_MET)`);
    const traits = clean(parsed.Personality, 200).split(',').map((t) => t.trim());
    npcId = Number((await dbRun(`INSERT INTO npcs (name, race, gender, occupation, personality_trait_1, personality_trait_2, relationship_to_party, campaign_availability, background_notes)
      VALUES (?, ?, ?, ?, ?, ?, 'ally', 'companion', ?)`, [clean(parsed.Name, 80), clean(parsed.Race, 40) || 'Human', clean(parsed.Gender, 20) || null, clean(parsed.Occupation, 80) || null, traits[0] || null, traits[1] || null, 'Met on the road.'])).lastInsertRowid);
    await import('./worldIdService.js').then((m) => m.assignWorldId('npcs', npcId)).catch((e) => console.error('[company] world ID assignment failed:', e.message));
  }
  if (!(await canRecruit(npcId))) return no(type, `${clean(parsed.Name, 60)} is in no state to come along`);
  if ((await lastAsk(context.characterId, npcId))?.answer === 'offered') return no(type, 'they have offered already, and it stands');
  await writeAsk({ characterId: context.characterId, npcId, sessionId: context.sessionId, answer: 'offered', reason: clean(parsed.Reason, 240) });
  return { type, success: true, house: true, person: clean(parsed.Name, 80), npcId };
});

/** Standing facts for the DM: who said what, and what it would take. */
export async function askLines(characterId, { voices = null } = {}) {
  const rows = await dbAll(`SELECT a.*, n.name FROM recruitment_asks a JOIN npcs n ON n.id = a.npc_id WHERE a.character_id = ? AND a.state = 'standing' AND COALESCE(n.lifecycle_status, 'alive') = 'alive'
    AND NOT EXISTS (SELECT 1 FROM companions c WHERE c.npc_id = a.npc_id AND c.recruited_by_character_id = a.character_id AND c.status IN (${TOGETHER.map(() => '?').join(', ')})) ORDER BY a.id DESC LIMIT 6`, [characterId, ...TOGETHER]);
  const out = [];
  for (const r of rows.filter((x) => forVoices(voices, [x.npc_id]))) {
    if (r.answer === 'offered') { out.push(`${r.name} has offered to travel with the player (${r.reason}). If the player says yes: [RECRUIT_ASK: Person="${r.name}" Holds="..." Wants="..."].`); continue; }
    const term = await dbGet("SELECT id, text, state FROM companion_terms WHERE ask_id = ? AND side = 'before' ORDER BY id DESC LIMIT 1", [r.id]);
    out.push(`${r.name} was asked to travel with the player and said ${SAY[r.answer]}: ${r.reason}.${term ? (term.state === 'open' ? ` It would take: ${term.text}. When that is so: [COMPANION_TERMS: Who="${r.name}" Id=${term.id} How="kept"].` : term.state === 'kept' ? ' What they wanted has been done: they would hear it differently now, and it may show.' : '') : ''}`);
  }
  return out;
}

export default { mayAsk, settleAsk, joinCompany, askDirective, askUnanswered, askLines, throwChart, changedSince };

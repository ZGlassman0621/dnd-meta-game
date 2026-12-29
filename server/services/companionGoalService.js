/**
 * What a companion wants for themselves (companions-systems-review CQ7; Zach 2026-12-28).
 *
 * The goal is on record so that it moves them, all the time, whether or not the player knows it. The player
 * comes to know it as one does with people: told in confidence, seen in what they do, worked out and put to
 * them, or by what comes of it. Who knows, and how they learned, is written down. Until then it is on no
 * screen, in no summary and in no sentence of narration.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { pick } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { GOALS } from '../data/companionGoals.js';
import { registerHandler } from './markerPipeline.js';
import { PC, presence } from './campaignKnowledgeService.js';
import { stripMarkers } from './markerStrip.js';
import { words } from './factIntakeService.js';
import { WARM, clean, companyOf, forVoices, heroOf, no, overlapOf, personNamed, regardOf, saidLately, today } from './companyRecordService.js';

const FILLER = /^(?:prove themselves to the party|unspoken history\b.*)$/i;
const HOW = { told: 'told in confidence', shown: 'seen in what they did', guessed: 'worked out and put to them', came_out: 'come out by what it led to' };

const rowOf = (g) => g && { ...g, known: safeParse(g.known_json, []) || [], callSigns: safeParse(g.call_signs, []) || [] };
export const goalOf = async (characterId, npcId) => rowOf(await dbGet("SELECT * FROM companion_goals WHERE character_id = ? AND npc_id = ? AND state IN ('open', 'blocked') ORDER BY id DESC LIMIT 1", [characterId, npcId]));
export const knownBy = (goal, who = PC) => goal.known.some((k) => String(k.who) === String(who));

async function write(characterId, npcId, g, source) {
  const hero = await heroOf(characterId);
  await dbRun('INSERT INTO companion_goals (campaign_id, character_id, npc_id, goal, why, shows, source, game_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [hero?.campaign_id ?? null, characterId, npcId, clean(g.goal, 240).replace(/[.]+$/, ''), g.why ? clean(g.why, 200) : null, g.shows ? clean(g.shows, 240) : null, source, await today(hero?.campaign_id)]);
}
async function deal(characterId) {
  const used = new Set((await dbAll('SELECT goal FROM companion_goals WHERE character_id = ?', [characterId])).map((r) => r.goal));
  const left = GOALS.filter((g) => !used.has(g.goal));
  return pick(left.length ? left : GOALS, 'what a companion wants for themselves');
}
/** One goal on record for them: their own where the record has it, else dealt, and never one another of them was dealt. */
export async function ensureGoal(characterId, npcId, { wants = null } = {}) {
  const has = await goalOf(characterId, npcId);
  if (has) return has;
  const own = clean(wants || (await dbGet('SELECT motivation FROM npcs WHERE id = ?', [npcId]))?.motivation, 240);
  if (own.length > 11 && !FILLER.test(own)) await write(characterId, npcId, { goal: own }, 'their own');
  else await write(characterId, npcId, await deal(characterId), 'rolled');
  return goalOf(characterId, npcId);
}

/** Somebody has come to know it. */
export async function learnGoal(goal, whos, how) {
  const day = await today(goal.campaign_id);
  const known = [...goal.known];
  for (const w of whos) if (!known.some((k) => String(k.who) === String(w))) known.push({ who: String(w), how, day, at: new Date().toISOString() });
  await dbRun('UPDATE companion_goals SET known_json = ? WHERE id = ?', [JSON.stringify(known), goal.id]);
  return known.length > goal.known.length;
}
/** Whoever is here to see or hear it. */
async function around(characterId, npcId, privately) {
  if (privately) return [PC];
  const hero = await heroOf(characterId);
  const chapter = hero?.campaign_id ? await presence(hero.campaign_id) : null;
  const mates = chapter?.chapter ? chapter.company.map((c) => c.npcId) : (await companyOf(characterId, ['active'])).map((c) => Number(c.npc_id));
  return [PC, ...mates.filter((id) => Number(id) !== Number(npcId))];
}

/**
 * [COMPANION_GOAL: Who= Do="told|shown|guessed|came_out" What="the words that gave it away" Private=]
 * and Do="achieved|blocked|outgrown" Why= New=: how it stands with it now.
 * Do="calls" Why=: it takes them away, and no talk will turn it (companionStayService).
 */
registerHandler('COMPANION_GOAL', async (parsed, context) => {
  if (!context?.characterId) return null;
  const type = 'companion_goal';
  // Somebody who left to see to it is still spoken of by name, wherever they are now.
  const p = await personNamed(context.characterId, parsed.Who) || await goneNamed(context.characterId, parsed.Who);
  if (!p?.npcId) return no(type, `nobody called ${clean(parsed.Who, 60)} is on record`);
  const goal = await goalOf(context.characterId, p.npcId);
  if (!goal) return no(type, `nothing of what ${p.name} wants is on record`);
  const what = clean(parsed.What, 300);
  if (HOW[parsed.Do]) {
    if (knownBy(goal)) return no(type, 'the player knows it already');
    const told = stripMarkers(context.narrative || '');
    const said = parsed.Do === 'guessed' ? `${await saidLately(context.sessionId, context.playerAction || '')}\n${told}` : told;
    // What the player read is what they know. A marker alone teaches them nothing.
    if (overlapOf(what, told) < 0.5 || overlapOf(goal.goal, said) < 0.3) return no(type, 'the player has not been told or shown that');
    await learnGoal(goal, await around(context.characterId, p.npcId, parsed.Private === true), HOW[parsed.Do]);
    return { type, success: true, house: true, person: p.name, known: true, how: HOW[parsed.Do] };
  }
  const why = clean(parsed.Why || what, 240);
  if (why.length < 6) return no(type, 'say in Why= what has changed');
  if (parsed.Do === 'calls') {
    if (!p.companion) return no(type, `${p.name} does not travel with the player`);
    if (goal.call_why) return no(type, 'it is calling them already');
    await dbRun("UPDATE companion_goals SET call_why = ?, call_day = ?, call_signs = '[]' WHERE id = ?", [why, await today(goal.campaign_id), goal.id]);
    return { type, success: true, house: true, person: p.name, state: 'calls' };
  }
  // While they are still here, a call is not something to be talked out of. Gone, any end to it closes it.
  if (goal.call_why && p.companion && parsed.Do !== 'achieved') return no(type, `it is calling ${p.name} away, and nothing said turns that`);
  if (goal.call_why && parsed.Do === 'blocked') await dbRun('UPDATE companion_goals SET call_why = NULL, call_day = NULL WHERE id = ?', [goal.id]);
  await dbRun('UPDATE companion_goals SET state = ?, moved = ?, moved_day = ? WHERE id = ?', [parsed.Do, why, await today(goal.campaign_id), goal.id]);
  // Got, or grown out of: people go on wanting something.
  if (parsed.Do !== 'blocked') {
    const next = clean(parsed.New, 240);
    await write(context.characterId, p.npcId, next.length > 8 ? { goal: next } : await deal(context.characterId), next.length > 8 ? 'came of play' : 'rolled');
  }
  return { type, success: true, house: true, person: p.name, state: parsed.Do };
});

/** Somebody who has left the company, by name. */
async function goneNamed(characterId, said) {
  const want = clean(said).toLowerCase();
  if (!want) return null;
  const rows = await dbAll("SELECT n.id, n.name, n.nickname FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ? AND c.status = 'departed'", [characterId]);
  const p = rows.find((r) => [r.name, r.nickname, r.name.split(/\s+/)[0]].some((n) => n?.toLowerCase() === want));
  return p ? { who: String(p.id), npcId: Number(p.id), name: p.name } : null;
}

const QUOTED = /["“][^"”]*["”]?/g;
/** Does this text give the goal away: at least three of its words, and most of them? Pure. */
export function givesAway(goal, text) {
  const g = [...words(goal)]; const t = words(text);
  const hit = g.filter((w) => t.has(w)).length;
  return hit >= 3 && hit / g.length >= 0.6;
}
/**
 * Read a reply before the player does. { leaks: [{ name }], confided: [goal] }: what narration hands them
 * unearned, and what the companion said aloud themselves, which is how one comes to know it.
 */
export async function readForGoals(characterId, reply, { action = '' } = {}) {
  const leaks = []; const confided = [];
  const paras = stripMarkers(String(reply || '')).split(/\n\s*\n/);
  for (const c of await companyOf(characterId)) {
    const goal = await goalOf(characterId, c.npc_id);
    if (!goal || knownBy(goal) || givesAway(goal.goal, action)) continue;
    const first = c.name.split(/\s+/)[0].toLowerCase();
    let theirs = false;
    for (const para of paras) {
      const told = para.replace(QUOTED, ' ');
      // A paragraph that names nobody goes on about whoever the last one was about.
      if (told.toLowerCase().includes(first)) theirs = true;
      else if (/\b(?!I\b|The\b|You\b|It\b|He\b|She\b|They\b|A\b|An\b|In\b|On\b|At\b)[A-Z][a-z]{2,}\b/.test(told.trim())) theirs = false;
      if (!theirs) continue;
      if (givesAway(goal.goal, told)) leaks.push({ name: c.name, goal });
      else {
        const aloud = (para.match(QUOTED) || []).join(' ');
        if (!givesAway(goal.goal, aloud)) continue;
        // Their own words, or somebody's who was told. From anybody else it is the DM talking.
        if (/\b(?:I|me|my|mine|I'm|I've|I'll|I'd|we|our)\b/.test(aloud) || goal.known.length) confided.push(goal);
        else leaks.push({ name: c.name, goal });
      }
    }
  }
  return { leaks, confided };
}
export const LEAK_NOTE = (names) => `[SYSTEM: What you just wrote is thrown away: your own narration told the player what ${names.join(' and ')} want${names.length > 1 ? '' : 's'}. The player does not know it, and nobody has told them. Tell this moment again without it: only what can be seen and heard. What moves somebody is never explained.]`;
/** The sentences of narration that give a goal away, taken out: the last resort when a second telling did it too. */
export function withoutGoals(reply, leaks) {
  let out = String(reply || '');
  for (const s of out.match(/[^.!?\n]+[.!?]+["”]?/g) || []) if (leaks.some((l) => givesAway(l.goal.goal, s.replace(QUOTED, ' ')))) out = out.replace(s, '');
  return out.replace(/ {2,}/g, ' ').trim();
}
/** Said aloud by the companion themselves: the player knows it now, and so does whoever heard. */
export async function noteConfided(characterId, goals) {
  for (const g of goals) await learnGoal(g, await around(characterId, g.npc_id, false), HOW.told);
}

/** Somebody who trusts the player can tell it themselves, once they are asked, or there is a quiet hour for it. */
async function wouldTell(characterId, c) {
  if (!WARM.includes((await regardOf(characterId, c.npc_id)).label)) return ` ${c.name} does not tell it either: they do not know the player well enough.`;
  return ` ${c.name} trusts the player enough to tell it themselves, aloud and in their own words, when the player asks what is on their mind or offers help and nobody else is listening. When they do: [COMPANION_GOAL: Who="${c.name}" Do="told" What="the words that gave it away"].`;
}
/** For the DM: what moves each of them, and whether the player knows it. */
export async function goalLines(characterId, { voices = null } = {}) {
  const out = [];
  for (const c of await companyOf(characterId, ['active'])) {
    const g = await goalOf(characterId, c.npc_id);
    if (!g || !forVoices(voices, [c.npc_id, ...g.known.map((k) => k.who)])) continue;
    const blocked = g.state === 'blocked' ? ` Just now they cannot get at it: ${g.moved}.` : '';
    out.push(knownBy(g)
      ? `${c.name}'s own goal: ${g.goal}. The player knows it (${g.known.find((k) => k.who === PC).how}): it can be talked of, helped, opposed or bargained over.${blocked}`
      : `${c.name}'s own goal: ${g.goal}${g.why ? ` (${g.why})` : ''}. THE PLAYER DOES NOT KNOW THIS: your narration never names, hints at or explains it.${await wouldTell(characterId, c)} It moves what ${c.name} does and chooses, even against the plan${g.shows ? `, and this much shows: ${g.shows}` : ''}.${blocked}`);
  }
  return out;
}
/** Goals the player has learned, for what they may read: never another. */
export async function goalsKnownToPlayer(characterId) {
  const out = [];
  for (const c of await companyOf(characterId)) {
    const g = await goalOf(characterId, c.npc_id);
    if (g && knownBy(g)) out.push({ npcId: Number(c.npc_id), name: c.name, goal: g.goal, how: g.known.find((k) => k.who === PC).how, at: g.known.find((k) => k.who === PC).at || null });
  }
  return out;
}
export default { ensureGoal, goalOf, goalLines, readForGoals, noteConfided };

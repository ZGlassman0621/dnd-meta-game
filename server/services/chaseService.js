/**
 * HOMEBREW HB-CHASE (Q18, Q19; combat-systems-review, 2026-12-23): somebody runs,
 * somebody follows, and the fight's own turn order goes on.
 *
 * Everybody has a place along one road, in feet, from how far apart they were
 * when it began. A turn is a move and a Dash. The first Dashes are free (three
 * and the Constitution modifier); each after that is a DC 10 Constitution check
 * or a level of exhaustion. At the end of every turn a d20 decides whether
 * something gets in the next one's way: a check, or their movement is lost.
 *
 * It ends when a pursuer is within 5 feet, when a runner slips out of sight, or
 * when nobody is left to follow. The player's own checks are theirs to roll.
 * State: combat_turn_state.facts_json.chase. The distances are kept in the
 * fight's areas too, so reach and range go by them.
 */
import FEATURE_FLAGS from '../config/featureFlags.js';

import { rollD20, pick } from '../utils/rng.js';
import { CHASE } from './combatHouseRules.js';
import { changeFacts, combatants, readFacts, statsOf } from './combatFactsService.js';
import { edgeKey, geometricDistance, readZones, speedFor, writeZones } from './movementService.js';
import { addCondition, exhaustionLevel, exhaustionPenalty, getConditions } from './conditionService.js';
import { conModifier } from './restTimeService.js';
import { getTurnState } from './combatTurnService.js';
import { START_FEET } from './battlefieldService.js';
import { getEntry } from './actionStateService.js';
import { takeOpportunities } from './manoeuvreService.js';
import { getNpcCheckModifier, getPcPassive } from './rollRequestService.js';
import { abilityMod } from './bestiaryLookupService.js';
import { nameList } from './tableVoice.js';

export const chaseOn = () => FEATURE_FLAGS.HOMEBREW_CHASE;

/** What can get in the way, wherever the road leads, and what gets somebody past it. Zach's four, said for any place. */
const OBSTACLES = [
  { what: 'something heavy topples across the way', skills: ['Athletics', 'Acrobatics'] },
  { what: 'the way is choked with bodies and clutter', skills: ['Acrobatics', 'Athletics'] },
  { what: 'the ground goes slick and treacherous underfoot', skills: ['Acrobatics'] },
  { what: 'something hangs low, right at head height', skills: ['Perception', 'Acrobatics'] },
];
/** What it takes to get past one. Zach names no number; this is the Dash check's. */
export const OBSTACLE_DC = 10;
export const DASH_DC = CHASE.dashDc;
/** A runner this far ahead may try to vanish. Builder's number, for runners the engine plays. */
const VANISH_FEET = 60;
const sideOf = (c) => (c.type === 'enemy' ? 'enemies' : 'party');
const kindOf = (c) => (c.type === 'enemy' ? 'enemy' : c.type);
const isUp = (c) => c.state === 'up';

export const chaseNow = async (sessionId, seq) => (await readFacts(sessionId, seq)).chase || null;

async function inChase(sessionId, seq, chase) {
  const all = (await combatants(sessionId, seq)).filter((c) => chase.pos[c.key] != null);
  return { all, runners: all.filter((c) => sideOf(c) === chase.runs && isUp(c)), after: all.filter((c) => sideOf(c) !== chase.runs && isUp(c)) };
}

/** How far the nearest pursuer is behind the hindmost runner. */
function gapOf(chase, runners, after) {
  let best = null;
  for (const p of after) for (const r of runners) {
    const feet = Math.max(0, chase.pos[r.key] - chase.pos[p.key]);
    if (!best || feet < best.feet) best = { feet, pursuer: p, runner: r };
  }
  return best;
}

/** The distances, as the areas of the fight. Whoever is caught stands where the runners were run down. */
async function drawRoad(sessionId, seq, chase, { over = false } = {}) {
  const { all, runners, after } = await inChase(sessionId, seq, chase);
  const lead = over ? 'where the chase ended' : 'on the run';
  const zones = [lead]; const edges = {}; const positions = {};
  for (const r of runners) positions[r.key] = lead;
  const groups = {};
  for (const p of after) {
    const feet = Math.min(...runners.map((r) => Math.max(0, chase.pos[r.key] - chase.pos[p.key])), 1000);
    if (feet <= CHASE.caughtAt) { positions[p.key] = lead; continue; }
    const name = feet <= 30 ? 'close behind' : 'some way behind';
    groups[name] = Math.min(groups[name] ?? Infinity, feet);
    positions[p.key] = name;
  }
  for (const [name, feet] of Object.entries(groups)) { zones.push(name); edges[edgeKey(lead, name)] = { feet, difficult: false }; }
  for (const c of all) positions[c.key] ??= lead;
  await writeZones(sessionId, seq, { zones, edges, positions, landmarks: {} });
}

/**
 * Begin. runs: 'party' or 'enemies'; `enemies` names those of them who take part. With the ground on record the distances
 * come from it.
 */
export async function startChase(sessionId, seq, characterId, runs, enemies = null) {
  const zones = await readZones(sessionId, seq);
  // No ground on record: in the first round nobody has closed yet; after that they are taken to be hand to hand.
  const unknown = (await getTurnState(sessionId, seq))?.round > 1 ? CHASE.caughtAt : START_FEET.near;
  // Whoever does not care to follow, or is not the one running, stays out of it.
  const all = (await combatants(sessionId, seq)).filter((c) => isUp(c) && (c.type !== 'enemy' || !enemies || enemies.includes(c.name)));
  const runners = all.filter((c) => sideOf(c) === runs);
  const after = all.filter((c) => sideOf(c) !== runs);
  if (!runners.length || !after.length) return null;
  const pos = {};
  for (const r of runners) pos[r.key] = 0;
  for (const p of after) {
    const feet = zones?.zones?.length ? Math.min(...runners.map((r) => geometricDistance(zones, p.key, r.key).feet ?? 30)) : unknown;
    pos[p.key] = -Math.max(CHASE.caughtAt, feet);
  }
  const chase = { runs, pos, dashes: {}, obstacle: null };
  await changeFacts(sessionId, seq, (f) => { f.chase = chase; });
  return chase;
}

const endChase = (sessionId, seq) => changeFacts(sessionId, seq, (f) => { delete f.chase; });

/** Dashes made, Dashes free. */
async function dashState(chase, c) {
  const con = c.type === 'enemy' ? abilityMod(Number(statsOf(c.row)?.abilities?.con) || 10) : c.type === 'ally' ? 0 : await conModifier(c.type, c.id);
  return { made: chase.dashes[c.key] || 0, free: Math.max(1, CHASE.freeDashes + con), con };
}

/** One participant's move. Returns { feet, dashed, tiring, caught } and writes the road. */
async function go(sessionId, seq, c, { stopped = false, dash = true }) {
  const speed = c.type === 'ally' ? 30 : Number(await speedFor(sessionId, kindOf(c), c.id)) || 0;
  let feet = stopped ? 0 : speed;
  let tiring = null; let caught = null; let dashed = false; let gap = null;
  const chase = (await changeFacts(sessionId, seq, async (f) => {
    const ch = f.chase;
    const toward = sideOf(c) !== ch.runs;
    const { runners, after } = await inChase(sessionId, seq, ch);
    const need = () => gapOf(ch, toward ? runners : [c], toward ? [c] : after)?.feet ?? 0;
    const worn = c.type === 'ally' ? 0 : exhaustionLevel(await getConditions(kindOf(c), c.id));
    // A pursuer who gets there on foot alone still has an action.
    const wants = dash && worn < 5 && (!toward || need() - feet >= CHASE.caughtAt);
    if (wants) {
      const d = await dashState(ch, c);
      ch.dashes[c.key] = d.made + 1;
      dashed = true;
      feet += speed;
      if (d.made + 1 > d.free) tiring = d;
    }
    // Nobody runs past the one they are after.
    ch.pos[c.key] += toward ? Math.min(feet, Math.max(0, need())) : feet;
    if (ch.obstacle?.key === c.key) ch.obstacle = null;
    const g = gapOf(ch, runners, after);
    gap = g?.feet ?? null;
    // Initiative order is the head start (Zach 2026-12-24): a pursuer who only draws level with the
    // gap they started at has not caught anybody; they must get inside it.
    if (toward && need() < CHASE.caughtAt) caught = c;
  })).chase;
  await drawRoad(sessionId, seq, chase, { over: !!caught });
  if (caught) await endChase(sessionId, seq);
  return { feet, dashed, tiring, caught, gap };
}

/** A Dash past the free ones, for somebody the engine rolls for. */
async function tire(sessionId, c, con) {
  const conds = await getConditions(kindOf(c), c.id);
  if (rollD20(`chase, out of breath: ${c.name}`) + con + exhaustionPenalty(conds) >= CHASE.dashDc) return false;
  await addCondition(kindOf(c), c.id, `exhaustion_${Math.min(5, exhaustionLevel(conds) + 1)}`);
  return true;
}

async function npcPastIt(c, obstacle, characterId) {
  let best = null;
  for (const s of obstacle.skills) {
    const stats = c.type === 'enemy' ? statsOf(c.row) : null;
    const ability = { Athletics: 'str', Acrobatics: 'dex', Perception: 'wis' }[s];
    const mod = stats ? stats.skills?.[s.toLowerCase()] ?? abilityMod(Number(stats.abilities?.[ability]) || 10) : (await getNpcCheckModifier(c.name, 'skill', s, characterId))?.modifier ?? 0;
    if (best == null || mod > best) best = mod;
  }
  return rollD20(`chase, an obstacle: ${c.name}`) + best >= OBSTACLE_DC;
}

const farWords = (feet) => (feet <= 30 ? 'close behind' : feet <= 60 ? 'a good stretch behind' : 'far behind');

/**
 * Somebody the engine moves has their turn in a chase. Null with none running, or
 * when they are not in it. { say, note, spent }: spent means the turn is used and
 * nothing is left to ask the DM; otherwise they are there and may still strike.
 */
export async function chaseTurn(sessionId, seq, entry, characterId) {
  const chase = await chaseNow(sessionId, seq);
  if (!chase || chase.pos[entry.key] == null) return null;
  const { all, runners, after } = await inChase(sessionId, seq, chase);
  const me = all.find((c) => c.key === entry.key);
  if (!me || !isUp(me)) return null;
  if (!runners.length || !after.length) { await endChase(sessionId, seq); return null; }
  const running = sideOf(me) === chase.runs;
  const bits = [];
  const ob = chase.obstacle?.key === me.key ? chase.obstacle : null;
  const stopped = ob ? !await npcPastIt(me, ob, characterId) : false;
  if (ob) bits.push(stopped ? `${ob.what}, and ${me.name} loses ground to it` : `${ob.what}, and ${me.name} gets past`);
  // Somebody with a bow shoots when running would not close the distance.
  const before = gapOf(chase, running ? [me] : runners, running ? after : [me])?.feet ?? 0;
  const speed = me.type === 'ally' ? 30 : Number(await speedFor(sessionId, kindOf(me), me.id)) || 30;
  const shoots = !running && !stopped && me.type === 'enemy' && before - 2 * speed > CHASE.caughtAt
    && (statsOf(me.row)?.actions || []).some((a) => /ranged/i.test(a.kind || '') && (parseInt(String(a.range), 10) || 0) >= before - speed);
  const r = await go(sessionId, seq, me, { stopped, dash: !shoots });
  if (r.tiring && await tire(sessionId, me, r.tiring.con)) bits.push(`${me.name} is running out of breath`);
  if (r.caught) {
    bits.push(`${me.name} runs ${runners.some((c) => c.type === 'player') ? 'you' : nameList(runners.map((c) => c.name))} down; the chase is over`);
    return { spent: r.dashed, say: sentence(bits), note: `[SYSTEM FACT: the chase is over. ${me.name} caught up. The fight goes on where the runners were cornered, in the same turn order.]` };
  }
  if (running && r.gap >= VANISH_FEET && me.type === 'enemy') {
    const seen = await sharpestEye(after, characterId);
    if (rollD20(`${me.name} slips out of sight`) + (statsOf(me.row)?.skills?.stealth ?? (Number(me.row.dex_mod) || 0)) >= seen) {
      const { setEnemyStatus } = await import('./combatResolutionService.js');
      await setEnemyStatus(sessionId, seq, me.id, 'fled');
      if (runners.length === 1) await endChase(sessionId, seq);
      bits.push(`${me.name} slips out of sight and is gone`);
      return { spent: true, say: sentence(bits), note: null };
    }
  }
  if (shoots) return { spent: false, say: bits.length ? sentence(bits) : '', note: `[SYSTEM FACT: ${me.name} is running and still ${farWords(r.gap)}, and may loose one ranged attack this turn. It cannot reach anybody hand to hand.]` };
  bits.push(running ? `${me.name} runs on${after.length ? `, ${nameList(after.map((c) => (c.type === 'player' ? 'you' : c.name)))} ${farWords(r.gap)}` : ''}` : `${me.name} comes on at a run, ${farWords(r.gap)}`);
  return { spent: true, say: sentence(bits), note: null };
}
const sentence = (bits) => bits.map((b) => `${b.replace(/^./, (ch) => ch.toUpperCase())}.`).join(' ');

/** At the end of every turn: does something get in the next one's way? */
export async function chaseTurnEnds(sessionId, seq) {
  const chase = await chaseNow(sessionId, seq);
  if (!chase) return null;
  const state = await getTurnState(sessionId, seq);
  const { runners, after } = await inChase(sessionId, seq, chase);
  if (!runners.length || !after.length) { await endChase(sessionId, seq); return null; }
  const up = new Set([...runners, ...after].map((c) => c.key));
  let next = null;
  for (let i = 1; i <= state.turnOrder.length && !next; i++) {
    const c = state.turnOrder[(state.currentIndex + i) % state.turnOrder.length];
    if (up.has(c.key)) next = c;
  }
  if (!next || rollD20('chase: does something get in the way') > CHASE.obstacleUpTo) return null;
  const ob = { ...pick(OBSTACLES), key: next.key };
  await changeFacts(sessionId, seq, (f) => { if (f.chase) f.chase.obstacle = ob; });
  return ob;
}

/** The best watch among whoever is following: what a hiding runner has to beat. */
async function sharpestEye(after, characterId) {
  let best = 10;
  for (const p of after) {
    const v = p.type === 'player' ? await getPcPassive(characterId, 'Perception')
      : p.type === 'enemy' ? 10 + (statsOf(p.row)?.skills?.perception ?? abilityMod(Number(statsOf(p.row)?.abilities?.wis) || 10))
        : 10 + ((await getNpcCheckModifier(p.name, 'skill', 'Perception', characterId))?.modifier ?? 0);
    if (v > best) best = v;
  }
  return best;
}

// ---------------------------------------------------------------------------
// The player's own turn in it
// ---------------------------------------------------------------------------
/** What the player's running comes up against first: { obstacle } to roll for, or nothing. */
export async function playerObstacle(sessionId, seq, key) {
  const ob = (await chaseNow(sessionId, seq))?.obstacle;
  return ob?.key === key ? ob : null;
}

/** The player leaves off fighting and runs (or runs after somebody). Whoever has them in reach may strike first. */
export async function playerBreaksAway(context, seq, key) {
  const zones = await readZones(context.sessionId, seq);
  if (!zones?.zones?.length) return [];
  const entry = await getEntry(context.sessionId, seq, key).catch(() => ({}));
  if (entry.disengage || entry.hidden) return [];
  const guards = (await combatants(context.sessionId, seq)).filter((c) => c.type === 'enemy' && isUp(c) && (geometricDistance(zones, key, c.key).feet ?? 99) <= CHASE.caughtAt);
  return takeOpportunities(context, guards.map((g) => ({ key: g.key, name: g.name })), 'Player', seq);
}

/** The player's run itself. { line, fact, caught, tiring: { con } when the Dash has to be paid for }. */
export async function playerRuns(sessionId, seq, key, { stopped = false } = {}) {
  const chase = await chaseNow(sessionId, seq);
  const { all } = await inChase(sessionId, seq, chase);
  const me = all.find((c) => c.key === key);
  const running = chase.runs === 'party';
  const r = await go(sessionId, seq, me, { stopped });
  const lost = stopped ? 'You lose precious ground. ' : '';
  if (r.caught) return { caught: true, line: `${lost}You run them down. They are cornered, and the fight is on again.`, fact: '[SYSTEM FACT: the player ran the runner down. The chase is over and the fight goes on in the same turn order; the runner is cornered.]' };
  const where = running ? `They are ${farWords(r.gap)}.` : `They are still ahead of you, ${r.gap <= 30 ? 'almost within reach' : r.gap <= 60 ? 'a good stretch on' : 'far off'}.`;
  return { line: `${lost}You run. ${where}`, tiring: r.dashed ? r.tiring : null, gap: r.gap,
    fact: `[SYSTEM FACT: a chase. The player ran this turn. ${where} Nobody is caught yet.]` };
}

/** The Constitution check the player owes for running on was failed. */
export async function playerTires(characterId) {
  const level = exhaustionLevel(await getConditions('player', characterId)) + 1;
  if (level > 5) return 5;
  await addCondition('player', characterId, `exhaustion_${level}`);
  return level;
}

const COVER_WORDS = /\b(?:corner|door(?:way)?|alley|stair\w*|archway|gate|foliage|bush\w*|trees?|thicket|undergrowth|hedge|fog|mist|smoke|dark\w*|shadows?|crowd|stall|cart|wagon|barrel\w*|crates?|rocks?|boulder\w*|wall|curtain|water|reeds|corn|rubble|pillar\w*|statue|window|cellar|loft|ditch)\b/i;
/** To hide in a chase something has to come between: { ok, clever } or { reason }. */
export async function outOfSight(sessionId, seq, action) {
  const chase = await chaseNow(sessionId, seq);
  if (!chase || chase.runs !== 'party') return null;
  const m = String(action || '').match(COVER_WORDS);
  if (!m) return { reason: 'They can still see you. Say what you put between you and them, a corner, a doorway, trees, the dark, and then hide.' };
  const { after } = await inChase(sessionId, seq, chase);
  const gap = gapOf(chase, (await inChase(sessionId, seq, chase)).runners, after);
  if (gap && gap.feet <= CHASE.caughtAt) return { reason: 'They are right on top of you. Get some distance first.' };
  return { ok: true, dc: await sharpestEye(after, null), clever: /\b(?:fog|mist|smoke|crowd|dark\w*)\b/i.test(action) };
}

/** What the DM is told of a chase, for the facts of a turn. */
export async function chaseLine(sessionId, seq) {
  const chase = await chaseNow(sessionId, seq);
  if (!chase) return null;
  const { runners, after } = await inChase(sessionId, seq, chase);
  const g = gapOf(chase, runners, after);
  if (!g) return null;
  return `A CHASE is on: ${nameList(runners.map((c) => c.name))} run, ${nameList(after.map((c) => c.name))} follow${after.length === 1 ? 's' : ''}, the nearest ${farWords(g.feet)}. The engine moves everybody; nobody gets away, is caught or drops out of it unless the engine says so.${chase.obstacle ? ` In the next one's way: ${chase.obstacle.what}.` : ''}`;
}


export default { chaseOn, chaseNow, startChase, chaseTurn, chaseTurnEnds, playerRuns, playerObstacle, playerTires, playerBreaksAway, outOfSight, chaseLine };

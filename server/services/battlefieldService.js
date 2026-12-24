/**
 * The ground a fight is on (Q13, Q49; combat-systems-review, 2026-12-23).
 *
 * Theater of the mind: a handful of named landmarks, the cover each gives, and
 * how far off somebody starts. The feet stay here; the table hears engaged,
 * near and far. There is no grid.
 *
 * COMBAT_START carries it (Landmarks=, Near=, Far=, Narrow=, Leader=, Sworn=)
 * and it is written on the fight's own record. `closeIn` walks somebody up to
 * whoever they strike when their movement allows it: a player is never refused
 * a blow because nobody spelled out the steps.
 */
import { dbAll } from '../database.js';
import { changeFacts, queueAnnouncement, readFacts } from './combatFactsService.js';
import { getPartyCover } from './combatTurnService.js';
import { dispatchParsedMarker } from './markerPipeline.js';
import { combatFallbackId } from './worldIdService.js';
import { edgeKey, geometricDistance, moveBudget, moveCost, positionOf, provokedByMove, readZones, speedFor, writeZones } from './movementService.js';
import { getEntry } from './actionStateService.js';

/** Where somebody told of as near or far stands, in feet. Builder's numbers, inside Zach's bands (10-30, 35+). */
export const START_FEET = { near: 25, far: 60 };
const AREA = { near: 'a short way off', far: 'well back' };
const TIERS = [[/three[\s-]?quarter|3\/4/i, 'three-quarters'], [/\bfull|\btotal/i, 'full'], [/\bhalf/i, 'half']];
export const coverTier = (text) => TIERS.find(([re]) => re.test(String(text || '')))?.[1] || null;

/** "overturned oak tables (half cover), icy stairs (slippery)" → { name: { cover, note } }. At most four are kept. */
export function parseLandmarks(text) {
  const out = {};
  for (const m of String(text || '').matchAll(/([^,(]+?)\s*(?:\(([^)]*)\))?\s*(?:,|$)/g)) {
    const name = m[1].trim().toLowerCase();
    if (!name || Object.keys(out).length >= 4) continue;
    const cover = coverTier(m[2]);
    out[name] = { ...(cover ? { cover } : {}), ...(m[2] && !cover ? { note: m[2].trim().slice(0, 60) } : {}) };
  }
  return out;
}

const listed = (text) => String(text || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const base = (n) => String(n).toLowerCase().replace(/\s+\d+$/, '');
/** Whoever a list names: "Bandit 2" is that one, "Bandits" all of them. */
const isNamed = (list, name) => list.some((l) => l === String(name).toLowerCase() || base(l) === base(name) && l === base(name) || l === `${base(name)}s`);

/** Write what COMBAT_START says of the ground on this fight's record. */
export async function layOut(sessionId, encounterSeq, parsed) {
  const landmarks = parseLandmarks(parsed?.Landmarks);
  const near = listed(parsed?.Near); const far = listed(parsed?.Far);
  const enemies = await dbAll("SELECT id, name FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? AND status = 'active'", [sessionId, encounterSeq]);
  const leader = parsed?.Leader ? enemies.find((e) => e.name.toLowerCase() === String(parsed.Leader).trim().toLowerCase()) : null;
  const sworn = listed(parsed?.Sworn);
  if (leader || parsed?.Narrow || sworn.length) {
    await changeFacts(sessionId, encounterSeq, (f) => {
      if (leader) f.leader = leader.id;
      if (parsed?.Narrow) f.narrow = true;
      if (sworn.length) f.sworn = [...new Set([...(f.sworn || []), ...enemies.filter((e) => isNamed(sworn, e.name)).map((e) => e.id)])];
    });
  }
  const zones = await readZones(sessionId, encounterSeq);
  if (!zones) return null;
  const placed = {};
  for (const e of enemies) {
    const band = isNamed(far, e.name) ? 'far' : isNamed(near, e.name) ? 'near' : null;
    if (band) placed[combatFallbackId(sessionId, encounterSeq, e.id)] = band;
  }
  const next = { ...zones, landmarks: { ...zones.landmarks, ...landmarks } };
  if (Object.keys(placed).length) {
    const here = zones.zones[0] || 'close by';
    next.zones = [...new Set([here, ...zones.zones, ...Object.values(placed).map((b) => AREA[b])])];
    next.edges = { ...zones.edges };
    for (const band of new Set(Object.values(placed))) next.edges[edgeKey(here, AREA[band])] = { feet: START_FEET[band], difficult: false };
    next.positions = { ...zones.positions, ...Object.fromEntries(Object.entries(placed).map(([k, b]) => [k, AREA[b]])) };
  }
  if (Object.keys(landmarks).length || Object.keys(placed).length) await writeZones(sessionId, encounterSeq, next);
  // The tier is said aloud when the scene is set, so nobody has to guess what a table is worth.
  for (const [name, { cover }] of Object.entries(landmarks)) {
    if (!cover) continue;
    const word = cover === 'full' ? 'total' : cover;
    await queueAnnouncement(sessionId, encounterSeq, { key: `cover:${name}`, say: `The ${name}: ${word} cover.`, need: [`${word.replace('-', '.')}.cover`] });
  }
  return { landmarks: next.landmarks, placed };
}

/**
 * Somebody strikes hand to hand at a target out of reach. When what is left of
 * their movement covers it they walk there through the ordinary MOVE, and null
 * comes back. Otherwise the reason they cannot: out of reach, or a road that
 * means turning their back on somebody, which is theirs to choose.
 */
export async function closeIn(context, encounterSeq, mover, targetKey, tooFar) {
  const { sessionId } = context;
  const zones = await readZones(sessionId, encounterSeq);
  if (!zones?.zones?.length || geometricDistance(zones, mover.key, targetKey).feet == null) return tooFar;
  const to = positionOf(zones, targetKey);
  const road = moveCost(zones, positionOf(zones, mover.key), to);
  const cost = road?.cost;
  const budget = await moveBudget(sessionId, encounterSeq, mover.key);
  if (cost == null || !budget) return tooFar;
  const speed = Number(await speedFor(sessionId, mover.kind, mover.id)) || 0;
  if (cost > speed * (budget.dashed ? 2 : 1) - budget.spent) return tooFar;
  const entry = await getEntry(sessionId, encounterSeq, mover.key).catch(() => ({}));
  const blows = await provokedByMove(sessionId, encounterSeq, mover.key, mover.kind === 'enemy' ? 'enemy' : 'party', road.path, !!entry.hidden, !!entry.disengage).catch(() => []);
  if (blows.length) return `getting there means turning your back on ${blows.map((p) => p.name).join(' and ')}, who would get a blow at you: say you go anyway, or slip away from them first`;
  const r = await dispatchParsedMarker('MOVE', { Target: mover.kind === 'player' ? 'Player' : mover.name, To: to }, context);
  return r?.result?.success ? null : tooFar;
}

// Cover (2024 book; Zach 2026-12-24): half +2 and three-quarters +5, to AC and to Dexterity saves,
// the most protective only; total cover cannot be targeted.
export const coverBonus = (cover) => (cover === 'half' ? 2 : cover === 'three-quarters' ? 5 : 0);

/** A blow that has to pass another creature: half cover. At arm's length only where the ground is narrow. */
export async function throughCreature(sessionId, encounterSeq, cover, attackerKey, targetKey) {
  if (cover && cover !== 'none') return cover; // cover does not stack
  const zones = await readZones(sessionId, encounterSeq);
  const feet = zones?.zones?.length ? geometricDistance(zones, attackerKey, targetKey).feet : null;
  if (feet != null && feet <= 5 && !(await readFacts(sessionId, encounterSeq)).narrow) return cover;
  return 'half';
}

/**
 * Is this a blow on somebody who cannot stir, struck from within 5 feet? Such a hit is a
 * critical one (2024 book). With no ground on record, a hand-to-hand attack is close enough.
 */
export async function helplessBlow(sessionId, encounterSeq, attackerKey, targetKey, conditions, { ranged = false, downed = false } = {}) {
  if (!downed && !(conditions || []).some((c) => c === 'unconscious' || c === 'paralyzed')) return false;
  const zones = await readZones(sessionId, encounterSeq);
  const feet = zones?.zones?.length ? geometricDistance(zones, attackerKey, targetKey).feet : null;
  return feet != null ? feet <= 5 : !ranged;
}

/** What a party member's cover adds to their Dexterity save, while a fight is running. */
export async function partySaveCover(sessionId, name) {
  if (!sessionId || !name) return 0;
  const { getCurrentEncounterSeq } = await import('./enemyCombatService.js');
  const seq = await getCurrentEncounterSeq(sessionId);
  return seq ? coverBonus(await getPartyCover(sessionId, seq, name)) : 0;
}

export default { layOut, parseLandmarks, coverTier, closeIn, START_FEET };

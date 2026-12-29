/**
 * The fight as it stands, in one place (combat-systems-review, 2026-12-23).
 *
 * Who is up, down, fled, unconscious or taken; how hurt each enemy looks; what
 * cover they have, how far off they are and how they think. The DM's turn
 * order, the player's strip and every enemy's instructions are read from here,
 * so they cannot disagree. Nothing here holds an enemy's hit points as a
 * number: only the wound band leaves the engine.
 *
 * What no other record keeps goes in combat_turn_state.facts_json: who has been
 * bringing the fallen back up, who flanks whom, the leader, a chase, which
 * morale tests have been made. The row dies with the fight.
 */
import { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { getTurnState } from './combatTurnService.js';
import { woundFact, woundOf } from './woundService.js';
import { readZones, geometricDistance, positionOf } from './movementService.js';
import { isDeadCompanion } from './companionDeathService.js';

// ---------------------------------------------------------------------------
// facts_json
// ---------------------------------------------------------------------------
export async function readFacts(sessionId, encounterSeq) {
  const row = await dbGet('SELECT facts_json FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]);
  return safeParse(row?.facts_json, {}) || {};
}

/** Change the facts: fn receives them and mutates them. Returns what was written, or null with no fight. */
export async function changeFacts(sessionId, encounterSeq, fn) {
  const row = await dbGet('SELECT facts_json FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]);
  if (!row) return null;
  const facts = safeParse(row.facts_json, {}) || {};
  await fn(facts);
  await dbRun('UPDATE combat_turn_state SET facts_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify(facts), sessionId, encounterSeq]);
  return facts;
}

/** Somebody brought a fallen ally back up. A clever enemy notices (Q9). */
/**
 * Something the table must hear (morale gone, a resistance burned): { key, say,
 * need }. It waits on the fight's own record, whatever path caused it, until the
 * turn route takes it, gives it to the DM as fact and sees that it is said.
 */
export const queueAnnouncement = (sessionId, encounterSeq, entry) => changeFacts(sessionId, encounterSeq, (f) => { f.tell = [...(f.tell || []), entry]; });
export async function takeAnnouncements(sessionId, encounterSeq) {
  const tell = encounterSeq ? (await readFacts(sessionId, encounterSeq)).tell || [] : [];
  if (tell.length) await changeFacts(sessionId, encounterSeq, (f) => { delete f.tell; });
  return tell;
}

export async function noteRevival(sessionId, encounterSeq, healerName) {
  if (!healerName) return null;
  return changeFacts(sessionId, encounterSeq, (f) => { f.revived = { ...(f.revived || {}), [healerName]: (f.revived?.[healerName] || 0) + 1 }; });
}

// ---------------------------------------------------------------------------
// How an enemy thinks (Q9): its Intelligence decides its tactics
// ---------------------------------------------------------------------------
const FEARLESS_TYPES = /construct|ooze/i;
const MINDLESS_UNDEAD = /zombie|skeleton|ghoul|shambl/i;
const FANATIC = /fanatic|cultist|zealot|berserker/i;
export const statsOf = (enemy) => (typeof enemy?.stats_json === 'string' ? safeParse(enemy.stats_json, null) : enemy?.stats_json) || null;

/** 'low' (1-5), 'average' (6-11), 'high' (12+), or null when no score is on record. */
export function mindOf(enemy) {
  const n = Number(statsOf(enemy)?.abilities?.int);
  if (!(n > 0)) return /beast|ooze/i.test(statsOf(enemy)?.type || '') ? 'low' : null;
  return n <= 5 ? 'low' : n <= 11 ? 'average' : 'high';
}

/** Does it fight until destroyed? Constructs, mindless undead, fanatics; an animal with no way out. */
export function neverBreaks(enemy, { cornered = false } = {}) {
  const type = String(statsOf(enemy)?.type || '');
  const name = `${enemy?.name || ''} ${statsOf(enemy)?.name || ''}`;
  if (FEARLESS_TYPES.test(type)) return 'it knows no fear';
  if (MINDLESS_UNDEAD.test(name) || (/undead/i.test(type) && mindOf(enemy) === 'low')) return 'it is mindless and dead already';
  if (FANATIC.test(name)) return 'a fanatic does not break';
  if (cornered && /beast/i.test(type)) return 'a cornered animal fights on';
  return null;
}

const TACTICS = {
  low: 'thinks by instinct: goes for whoever is closest, pays no heed to flanking or cover, changes target only when badly hurt by somebody. It drags a fallen body off to eat rather than finish it while others still fight.',
  average: 'has ordinary sense: works with its fellows, uses cover, gangs up on whoever is alone, and looks for a way out when the fight turns. It leaves the fallen and fights those still standing.',
  high: 'thinks ahead and shows no mercy: goes for the healer or the lightly armored caster, breaks concentration, splits the party with the ground, keeps a way out. It leaves the fallen, unless somebody keeps bringing them back up: then it finishes the fallen or goes for the healer.',
};

// ---------------------------------------------------------------------------
// Everybody in the fight
// ---------------------------------------------------------------------------
const OUT_WORDS = { dead: 'dead', fled: 'fled', surrendered: 'surrendered', settled: 'stood down', unconscious: 'unconscious', captured: 'captured', dying: 'down, dying', 'carried clear': 'carried clear of the fight' };
export const outWord = (state) => OUT_WORDS[state] || null;

const personState = (hp, saves, dead) => (dead ? 'dead' : Number(hp) > 0 || hp == null ? 'up' : Number(saves) >= 3 ? 'unconscious' : 'dying');

/** Each combatant in turn order, with the record's own state for them. */
export async function combatants(sessionId, encounterSeq) {
  const state = await getTurnState(sessionId, encounterSeq);
  if (!state) return [];
  const facts = await readFacts(sessionId, encounterSeq);
  const rowsById = new Map((await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq])).map((r) => [r.id, r]));
  const cover = safeParse((await dbGet('SELECT party_cover_json FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]))?.party_cover_json, {}) || {};
  const session = await dbGet('SELECT character_id FROM dm_sessions WHERE id = ?', [sessionId]);
  const pc = session ? await dbGet('SELECT * FROM characters WHERE id = ?', [session.character_id]) : null;
  const comps = session ? await dbAll('SELECT c.*, n.name FROM companions c JOIN npcs n ON n.id = c.npc_id WHERE c.recruited_by_character_id = ?', [session.character_id]) : [];
  const zones = await readZones(sessionId, encounterSeq);
  const tier = (v) => (v && v !== 'none' ? String(v).replace('_', '-') : null);
  const conds = (v) => (safeParse(v, []) || []).filter((c) => typeof c === 'string').map((c) => c.replace(/_/g, ' '));

  return state.turnOrder.map((entry, index) => {
    const who = { ...entry, index, acting: index === state.currentIndex, state: 'up', cover: null, conditions: [], place: zones?.zones?.length ? positionOf(zones, entry.key) : null };
    if (entry.type === 'enemy') {
      const row = rowsById.get(Number(String(entry.key || '').match(/:(\d+)$/)?.[1]));
      if (!row) return who;
      const gone = row.status !== 'active' ? (row.out_reason || row.status) : Number(row.current_hp) <= 0 ? 'dead' : 'up';
      return { ...who, id: row.id, row, state: gone, cover: tier(row.cover), conditions: conds(row.active_conditions), wound: woundOf(row)?.word || null,
        woundFact: woundFact(row), mind: mindOf(row), leader: facts.leader === row.id };
    }
    if (entry.type === 'player') {
      const st = !pc ? 'up' : pc.captive_json ? 'captured' : personState(pc.current_hp, pc.death_save_successes, pc.is_dead);
      return { ...who, id: pc?.id, state: st, cover: tier(cover.player), conditions: conds(pc?.active_conditions || pc?.conditions),
        hp: pc && { now: pc.current_hp, max: pc.max_hp, temp: pc.temp_hp || 0 }, saves: st === 'up' || !pc ? null : { made: pc.death_save_successes || 0, failed: pc.death_save_failures || 0 } };
    }
    const comp = comps.find((c) => String(c.name).toLowerCase() === String(entry.name).toLowerCase());
    if (!comp) return who;
    const left = facts.left?.[comp.name];
    return { ...who, id: comp.id, state: isDeadCompanion(comp) ? 'dead' : left || personState(comp.companion_current_hp, comp.death_save_successes, false),
      cover: tier(cover[String(comp.name).toLowerCase()]), conditions: conds(comp.active_conditions),
      hp: { now: comp.companion_current_hp, max: comp.companion_max_hp, temp: comp.companion_temp_hp || 0 },
      saves: Number(comp.companion_current_hp) > 0 ? null : { made: comp.death_save_successes || 0, failed: comp.death_save_failures || 0 } };
  });
}

/**
 * The turn state with everybody marked: `state`, `out` (the word for somebody
 * no longer fighting) and `cover`. The DM's order and the player's strip are
 * both made from this.
 */
export async function markedTurnState(sessionId, encounterSeq) {
  const state = await getTurnState(sessionId, encounterSeq);
  if (!state) return null;
  const all = await combatants(sessionId, encounterSeq);
  const { timersFor } = await import('./fightTimersService.js');
  const timers = await timersFor(sessionId, encounterSeq, state.round, all).catch((e) => { console.error('[combat facts] timers failed:', e.message); return {}; });
  const turnOrder = state.turnOrder.map((c, i) => ({ ...c, ...(timers[c.key] || {}), ...(all[i].hp ? { hp: all[i].hp } : {}), ...(all[i].saves ? { saves: all[i].saves } : {}), state: all[i].state, out: outWord(all[i].state), cover: all[i].cover, ...(all[i].wound ? { wound: all[i].wound } : {}) }));
  return { ...state, turnOrder, currentTurn: turnOrder[state.currentIndex] || null };
}

// ---------------------------------------------------------------------------
// Distance in the words the table uses (Q13)
// ---------------------------------------------------------------------------
export function distanceBand(feet) {
  if (feet == null) return null;
  return feet <= 5 ? 'engaged' : feet <= 30 ? 'near' : 'far';
}
const BAND_MEANS = { engaged: 'engaged (in melee)', near: 'near (reachable this turn)', far: 'far (needs a Dash or a ranged attack)' };

/** What one combatant sees: whoever is right in front of them, who else, cover. For their own turn. */
export async function pictureFor(sessionId, encounterSeq, key) {
  const all = await combatants(sessionId, encounterSeq);
  const me = all.find((c) => c.key === key);
  if (!me) return null;
  const zones = await readZones(sessionId, encounterSeq);
  const mapped = !!zones?.zones?.length;
  const others = all.filter((c) => c.key !== key).map((c) => ({ ...c, band: mapped ? distanceBand(geometricDistance(zones, key, c.key).feet) : null }));
  return { me, others, landmarks: zones?.landmarks || {}, places: zones?.zones || [], mapped };
}

function describe(c) {
  const bits = [];
  const out = outWord(c.state);
  if (out) bits.push(out.toUpperCase());
  else {
    if (c.type === 'enemy') bits.push(c.woundFact || 'unscathed');
    if (c.band) bits.push(BAND_MEANS[c.band]);
    if (c.place) bits.push(`at ${c.place}`);
    if (c.cover) bits.push(`behind ${c.cover} cover`);
  }
  if (c.conditions?.length && !out) bits.push(c.conditions.join(', '));
  if (c.leader) bits.push('their leader');
  return `${c.name}: ${bits.join('; ') || 'on their feet'}`;
}

/**
 * The binding facts for one combatant's turn, or '' with no fight. For an enemy
 * it says how that enemy thinks and what it would know (Q9).
 */
export async function fightFactsBlock(sessionId, encounterSeq, key) {
  const pic = await pictureFor(sessionId, encounterSeq, key);
  if (!pic) return '';
  const { me, others } = pic;
  const lines = others.map((c) => `- ${describe(c)}`);
  const marks = Object.entries(pic.landmarks).map(([name, l]) => `${name}${l.cover ? ` (${l.cover} cover)` : ''}`);
  if (marks.length) lines.push(`- Landmarks: ${marks.join(', ')}.`);
  const { chaseLine } = await import('./chaseService.js');
  const road = await chaseLine(sessionId, encounterSeq);
  if (road) lines.push(`- ${road}`);
  // How the hero stands, said outright: left out, the DM told a fall that never came (scene 4 live).
  const down = outWord(me.state);
  if (me.type !== 'enemy') lines.unshift(`- ${me.name}${me.type === 'player' ? ', the player character' : ''}: ${down ? down.toUpperCase() : `awake and on their feet${me.cover ? `, behind ${me.cover} cover` : ''}`}`);
  if (me.type === 'player') {
    const { rulingsLine } = await import('./improvisationService.js');
    const rulings = await rulingsLine(sessionId);
    if (rulings) lines.push(`- ${rulings}`);
  }
  if (me.type === 'companion') {
    const { blastFact } = await import('./blastService.js');
    const blast = await blastFact(sessionId, encounterSeq, key);
    if (blast) lines.push(`- ${blast}`);
    // HB-EXHAUSTION-COIN: the companion's own choice, so it is put to the one playing them.
    const { exhaustionLevel, getConditions } = await import('./conditionService.js');
    const worn = exhaustionLevel(await getConditions('companion', me.id));
    const { companionCanSpend } = await import('./lifeHouseRules.js');
    if (worn < 5 && await companionCanSpend(me.id)) lines.push(`- ${me.name} may push past their limits, once between long rests, if it matters to them (exhaustion now ${worn}): [SPEND_EXHAUSTION: Who="${me.name}" For="reroll|pass|stable"] (reroll covers a miss; pass only a natural 1).`);
  }
  if (me.type === 'enemy') {
    lines.push(`- ${me.name} itself is ${me.woundFact || 'unscathed'}${me.cover ? `, behind ${me.cover} cover` : ''}. It ${TACTICS[me.mind] || 'acts as such a creature would, no cleverer and no kinder.'}`);
    const fearless = neverBreaks(me.row);
    if (fearless) lines.push(`- ${me.name} never runs and never yields: ${fearless}.`);
    const facts = await readFacts(sessionId, encounterSeq);
    const healers = Object.entries(facts.revived || {});
    if (healers.length && me.mind !== 'low') lines.push(`- ${healers.map(([n, t]) => `${n} has brought a fallen ally back up ${t === 1 ? 'once' : `${t} times`}`).join('; ')}.`);
  }
  return `[THE FIGHT NOW: engine facts, binding. Anybody marked DEAD, FLED, SURRENDERED, UNCONSCIOUS or CAPTURED does nothing.\n${lines.join('\n')}]`;
}

export default { readFacts, changeFacts, noteRevival, mindOf, neverBreaks, combatants, markedTurnState, distanceBand, pictureFor, fightFactsBlock, outWord, statsOf };

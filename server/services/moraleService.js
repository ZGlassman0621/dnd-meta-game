/**
 * HOMEBREW HB-MORALE (Zach, 2026-12-23; Q38, Q50, A6). D&D 2024 has no morale
 * rule. Flag: HOMEBREW_MORALE.
 *
 *   - Two things test the enemy's nerve, once each a fight: half of them down,
 *     and their leader falling.
 *   - Each enemy still up rolls a d20 against DC 10, a little harder the more
 *     of them are down (the engine's own rule since the first build). Under it,
 *     they run.
 *   - When anybody breaks, the party has +1 to attack rolls for the rest of the
 *     fight, and the DM says so at the table.
 *   - Constructs, mindless undead and fanatics never break.
 *   - The other way: when half the party is down each companion still up rolls,
 *     once, and may run. The player's own character never rolls.
 */
import { dbAll, dbRun, dbGet } from '../database.js';
import { rollD20 } from '../utils/rng.js';
import { safeParse } from '../utils/safeParse.js';
import { FEATURE_FLAGS } from '../config/featureFlags.js';
import { MORALE } from './combatHouseRules.js';
import { moraleSaid, nameList } from './tableVoice.js';

const downed = (e) => e.status === 'dead' || Number(e.current_hp) <= 0 || ['unconscious', 'captured'].includes(e.out_reason);

/** The enemy whose fall tests the rest: named by the DM, else plainly the strongest, else one called chief. */
export function leaderOf(enemies, named = null) {
  if (named) {
    const want = String(named).trim().toLowerCase();
    const hit = enemies.find((e) => e.name.toLowerCase() === want) || enemies.find((e) => e.name.toLowerCase().includes(want));
    if (hit) return hit.id;
  }
  if (enemies.length < 2) return null;
  const chief = enemies.filter((e) => /\b(?:chief\w*|captain|boss|leader|king|queen|lord|lady|warlord|commander|sergeant|matriarch|patriarch|alpha|shaman|master)\b/i.test(e.name));
  if (chief.length === 1) return chief[0].id;
  const cr = (e) => { const v = String(safeParse(e.stats_json, null)?.cr ?? ''); const [a, b] = v.split('/').map(Number); return b ? a / b : Number(v) || 0; };
  const byCr = [...enemies].sort((a, b) => cr(b) - cr(a));
  return cr(byCr[0]) > cr(byCr[1]) ? byCr[0].id : null;
}

/**
 * Test the enemy's nerve after one of them went down. Returns
 * { type, triggered, why, breakChecks, bonus, announce, systemNote }.
 */
export async function checkMorale(sessionId, encounterSeq) {
  if (!sessionId || !encounterSeq) return null;
  const { readFacts, changeFacts, neverBreaks } = await import('./combatFactsService.js');
  const enemies = await dbAll('SELECT * FROM combat_enemies WHERE session_id = ? AND encounter_seq = ? ORDER BY id', [sessionId, encounterSeq]);
  const none = { type: 'morale_check', triggered: false, breakChecks: [] };
  if (!enemies.length) return { ...none, reason: 'no_combatants' };
  if (!FEATURE_FLAGS.HOMEBREW_MORALE) return none;
  const up = enemies.filter((e) => e.status === 'active' && Number(e.current_hp) > 0);
  const rate = enemies.filter(downed).length / enemies.length;
  const facts = await readFacts(sessionId, encounterSeq);
  const tested = facts.moraleTested || {};
  const leader = enemies.find((e) => e.id === (facts.leader ?? leaderOf(enemies)));
  const leaderDown = !!leader && downed(leader) && !tested.leader;
  const halfDown = rate >= MORALE.casualties && !tested.half;
  if (!up.length || (!leaderDown && !halfDown)) return none;

  await changeFacts(sessionId, encounterSeq, (f) => { f.moraleTested = { ...tested, ...(leaderDown ? { leader: true } : {}), ...(halfDown ? { half: true } : {}) }; });
  const dc = MORALE.breakDc + Math.floor(Math.max(0, rate - MORALE.casualties) * 8);
  const breakChecks = [];
  for (const e of up) {
    const fearless = neverBreaks(e);
    if (fearless) { breakChecks.push({ name: e.name, outcome: 'never_breaks', reason: fearless }); continue; }
    const die = rollD20(`morale: ${e.name}`);
    const ran = die < dc;
    if (ran) {
      const { setEnemyStatus } = await import('./combatResolutionService.js');
      await setEnemyStatus(sessionId, encounterSeq, e.id, 'fled');
    }
    breakChecks.push({ name: e.name, roll: die, dc, outcome: ran ? 'fled' : 'held' });
  }
  const names = (o) => breakChecks.filter((c) => c.outcome === o).map((c) => c.name);
  const fled = names('fled');
  const out = { type: 'morale_check', triggered: true, why: leaderDown ? 'leader' : 'half', leader: leaderDown ? leader.name : null, breakChecks };
  if (!fled.length) return out;
  const already = await getMoraleBuff(sessionId, encounterSeq, 'friendlies');
  if (!already) await setMoraleBuff(sessionId, encounterSeq, 'friendlies', MORALE.bonus);
  const held = [...names('held'), ...names('never_breaks')];
  const say = moraleSaid({ fled, held, leader: out.leader, bonus: already ? 0 : MORALE.bonus });
  const announce = [{ key: 'morale', say, need: already ? [fled[0]] : ['morale|nerve', '\\+ ?1\\b', fled[0]] }];
  const { queueAnnouncement } = await import('./combatFactsService.js');
  await queueAnnouncement(sessionId, encounterSeq, announce[0]);
  return {
    ...out, bonus: MORALE.bonus, announce,
    systemNote: `[SYSTEM NOTE - DO NOT RESPOND TO THIS]: ${say} Say this at the table in your own words, the +1 included.`,
  };
}

/** The party's own nerve: companions only, once, when half the party is down. */
export async function checkPartyMorale(sessionId, encounterSeq) {
  if (!FEATURE_FLAGS.HOMEBREW_MORALE || !sessionId || !encounterSeq) return null;
  const { combatants, readFacts, changeFacts } = await import('./combatFactsService.js');
  const party = (await combatants(sessionId, encounterSeq)).filter((c) => c.type === 'player' || c.type === 'companion');
  const facts = await readFacts(sessionId, encounterSeq);
  if (facts.moraleTested?.party || party.length < 2) return null;
  const down = party.filter((c) => c.state !== 'up');
  const up = party.filter((c) => c.type === 'companion' && c.state === 'up');
  if (down.length / party.length < MORALE.casualties || !up.length) return null;
  const checks = up.map((c) => { const die = rollD20(`morale: ${c.name}`); return { name: c.name, roll: die, dc: MORALE.breakDc, outcome: die < MORALE.breakDc ? 'fled' : 'held' }; });
  const fled = checks.filter((c) => c.outcome === 'fled').map((c) => c.name);
  await changeFacts(sessionId, encounterSeq, (f) => {
    f.moraleTested = { ...(f.moraleTested || {}), party: true };
    if (fled.length) f.left = { ...(f.left || {}), ...Object.fromEntries(fled.map((n) => [n, 'fled'])) };
  });
  if (!fled.length) return { type: 'party_morale', triggered: true, checks };
  const say = `With ${nameList(down.map((c) => c.name))} down, ${nameList(fled)} break${fled.length === 1 ? 's' : ''} and run${fled.length === 1 ? 's' : ''} from the fight.`;
  const announce = [{ key: 'party-morale', say, need: [fled[0], 'break|run|flee|bolt'] }];
  const { queueAnnouncement } = await import('./combatFactsService.js');
  await queueAnnouncement(sessionId, encounterSeq, announce[0]);
  return { type: 'party_morale', triggered: true, checks, fled, announce };
}

/** Set morale buff for a side. Stored in combat_turn_state. */
export async function setMoraleBuff(sessionId, encounterSeq, side, bonus) {
  const state = await dbGet('SELECT morale_buff_json FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]);
  if (!state) return;
  const buffs = safeParse(state.morale_buff_json, {}) || {};
  buffs[side] = bonus;
  await dbRun('UPDATE combat_turn_state SET morale_buff_json = ? WHERE session_id = ? AND encounter_seq = ?', [JSON.stringify(buffs), sessionId, encounterSeq]);
}

/** Get morale buff for a side (applied to attack rolls). */
export async function getMoraleBuff(sessionId, encounterSeq, side) {
  const state = await dbGet('SELECT morale_buff_json FROM combat_turn_state WHERE session_id = ? AND encounter_seq = ?', [sessionId, encounterSeq]).catch(() => null);
  return Number((safeParse(state?.morale_buff_json, {}) || {})[side]) || 0;
}

export default { checkMorale, checkPartyMorale, leaderOf, setMoraleBuff, getMoraleBuff };
